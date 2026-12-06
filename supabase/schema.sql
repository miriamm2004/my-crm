-- =====================================================================
-- Lumora Skin CRM · schema
-- Run this whole file once in Supabase → SQL Editor → New query → Run.
-- It is safe to re-run: it drops and recreates everything.
-- =====================================================================

drop view if exists data_quality cascade;
drop function if exists segment_members(jsonb) cascade;
drop function if exists segment_count(jsonb) cascade;
drop view if exists contact_profile cascade;
drop view if exists contact_golden cascade;
drop table if exists segment, resolution_run, review_queue, consent_event, interaction,
  contact_merge, contact_source_link, contact, source_web_orders, source_popup_sales,
  source_skin_quiz, product cascade;

-- ---------------------------------------------------------------------
-- 1. Raw sources: exactly as they arrived. Every column is text, nothing
--    is cleaned in place. raw_id is only a load-row number; the business
--    id (order_id, sale_id, quiz_id) is NOT unique on purpose, because the
--    web export contains exact duplicate rows and we want to see them.
-- ---------------------------------------------------------------------
create table source_web_orders (
  raw_id          bigserial primary key,
  order_id        text not null,
  customer_name   text,
  email           text,
  phone           text,
  shipping_city   text,
  ordered_at      text,
  sku             text,
  product_name    text,
  amount_eur      text,
  marketing_optin text,
  loaded_at       timestamptz not null default now()
);

create table source_popup_sales (
  raw_id       bigserial primary key,
  sale_id      text not null,
  buyer_name   text,
  phone        text,
  city         text,
  sold_at      text,
  event        text,
  sku          text,
  product_name text,
  amount_eur   text,
  sms_optin    text,
  loaded_at    timestamptz not null default now()
);

create table source_skin_quiz (
  raw_id             bigserial primary key,
  quiz_id            text not null,
  name               text,
  email              text,
  city               text,
  skin_type          text,
  main_concern       text,
  completed_at       text,
  newsletter_consent text,
  loaded_at          timestamptz not null default now()
);

-- Business layer: the catalogue, with how long each product lasts.
create table product (
  sku            text primary key,
  product_name   text not null,
  category       text not null,
  list_price_eur numeric(8,2) not null,
  replenish_days int            -- null = not a consumable
);

-- ---------------------------------------------------------------------
-- 2. The person. One row per human, customer or prospect.
--    contact_id is minted here and belongs to no source system.
--    Email and phone are attributes used for matching, never the key.
-- ---------------------------------------------------------------------
create table contact (
  contact_id   bigserial primary key,
  email_norm   text unique,           -- normalised email (trim + lowercase)
  phone_norm   text,                  -- normalised phone (+34XXXXXXXXX)
  first_name   text,
  last_name    text,
  display_name text,                  -- as typed, best version, for screens
  city         text,
  merged_into  bigint references contact(contact_id),  -- dead id points at survivor
  created_at   timestamptz not null default now()
);
create index on contact (phone_norm);
create index on contact (merged_into);

-- ---------------------------------------------------------------------
-- 3. The link table: which source row became which person, and why.
--    Source tables never point at a contact directly.
-- ---------------------------------------------------------------------
create table contact_source_link (
  link_id       bigserial primary key,
  contact_id    bigint not null references contact(contact_id),
  source_name   text not null check (source_name in ('web_orders','popup_sales','skin_quiz')),
  source_row_id text not null,                 -- order_id / sale_id / quiz_id
  match_pass    int  not null check (match_pass between 1 and 5),
  match_method  text not null,                 -- email_exact, phone_exact, new_contact...
  match_score   numeric(3,2) not null,
  flagged       boolean not null default false,
  created_at    timestamptz not null default now(),
  unique (source_name, source_row_id)          -- one source row -> at most one person
);
create index on contact_source_link (contact_id);

-- Merges between two contacts (pass 3). Reversible: set merged_into back to null.
create table contact_merge (
  merge_id    bigserial primary key,
  winner_id   bigint not null references contact(contact_id),
  loser_id    bigint not null references contact(contact_id),
  match_pass  int not null,
  reason      text not null,
  match_score numeric(3,2) not null,
  merged_at   timestamptz not null default now()
);

-- ---------------------------------------------------------------------
-- 4. The things that happen. Many per person, each with a date.
-- ---------------------------------------------------------------------
create table interaction (
  interaction_id bigserial primary key,
  contact_id     bigint not null references contact(contact_id),
  occurred_at    timestamptz not null,
  type           text not null check (type in ('online_order','popup_purchase','skin_quiz')),
  sku            text references product(sku),
  amount_eur     numeric(8,2),
  channel        text not null,               -- web / popup
  detail         text,                        -- event name, quiz concern...
  source_name    text not null,
  source_row_id  text not null,
  unique (source_name, source_row_id)
);
create index on interaction (contact_id, occurred_at);

-- Consent is a history of statements, not a checkbox: the latest one wins.
create table consent_event (
  consent_id    bigserial primary key,
  contact_id    bigint not null references contact(contact_id),
  channel       text not null check (channel in ('email','sms')),
  granted       boolean not null,
  captured_at   timestamptz not null,
  source_name   text not null,
  source_row_id text not null,
  unique (source_name, source_row_id, channel)
);
create index on consent_event (contact_id, channel, captured_at);

-- Pass 4 (and pass 3 safeguards) write here instead of merging.
create table review_queue (
  review_id            bigserial primary key,
  match_pass           int not null,
  reason               text not null,
  source_name          text,
  source_row_id        text,
  provisional_contact  bigint references contact(contact_id),
  candidate_contact    bigint references contact(contact_id),
  status               text not null default 'open' check (status in ('open','merged','rejected')),
  created_at           timestamptz not null default now()
);

-- Per-run counts, so the numbers on screen trace back to a run.
create table resolution_run (
  run_id  bigserial primary key,
  ran_at  timestamptz not null default now(),
  counts  jsonb not null
);

-- Segments: the DEFINITION is saved, never the rows.
create table segment (
  segment_id     bigserial primary key,
  name           text not null,
  description    text,
  activation_use text,
  criteria       jsonb not null,
  created_at     timestamptz not null default now(),
  updated_at     timestamptz not null default now()
);

-- =====================================================================
-- VIEWS · everything derived is computed, never typed in
-- =====================================================================

-- Any contact id (alive or merged) -> the surviving golden id.
create view contact_golden with (security_invoker = true) as
with recursive chain as (
  select contact_id, contact_id as golden_id, merged_into
  from contact
  union all
  select ch.contact_id, c.contact_id, c.merged_into
  from chain ch join contact c on c.contact_id = ch.merged_into
)
select contact_id, golden_id from chain where merged_into is null;

create view contact_profile with (security_invoker = true) as
with ix as (
  select g.golden_id, i.*
  from interaction i join contact_golden g on g.contact_id = i.contact_id
),
agg as (
  select golden_id,
    min(occurred_at)                                              as first_seen_at,
    max(occurred_at)                                              as last_interaction_at,
    count(*) filter (where type <> 'skin_quiz')                   as orders_count,
    coalesce(sum(amount_eur) filter (where type <> 'skin_quiz'),0) as total_spend,
    min(occurred_at) filter (where type <> 'skin_quiz')           as first_purchase_at,
    max(occurred_at) filter (where type <> 'skin_quiz')           as last_purchase_at,
    array_agg(distinct source_name)                               as sources
  from ix group by golden_id
),
acq as (
  select distinct on (golden_id) golden_id, source_name as acquisition_source
  from ix order by golden_id, occurred_at, interaction_id
),
repl as (   -- latest purchase of a consumable -> when it runs out
  select distinct on (ix.golden_id) ix.golden_id,
    (ix.occurred_at + make_interval(days => p.replenish_days))::date as next_replenish_due,
    p.product_name as replenish_product
  from ix join product p on p.sku = ix.sku
  where ix.type <> 'skin_quiz' and p.replenish_days is not null
  order by ix.golden_id, ix.occurred_at desc
),
skin as (
  select distinct on (g.golden_id) g.golden_id, q.skin_type
  from contact_source_link l
  join contact_golden g on g.contact_id = l.contact_id
  join source_skin_quiz q on q.quiz_id = l.source_row_id and l.source_name = 'skin_quiz'
  order by g.golden_id, q.completed_at desc
),
cons as (
  select distinct on (g.golden_id, e.channel) g.golden_id, e.channel, e.granted, e.captured_at,
         e.source_name || ':' || e.source_row_id as consent_source
  from consent_event e join contact_golden g on g.contact_id = e.contact_id
  order by g.golden_id, e.channel, e.captured_at desc, e.consent_id desc
),
rev as (
  select distinct g.golden_id
  from review_queue r join contact_golden g on g.contact_id = r.provisional_contact
  where r.status = 'open'
)
select
  c.contact_id, c.display_name, c.first_name, c.last_name, c.email_norm, c.phone_norm, c.city,
  coalesce(a.sources, '{}')       as sources,
  acq.acquisition_source,
  skin.skin_type,
  a.first_seen_at, a.last_interaction_at,
  coalesce(a.orders_count, 0)     as orders_count,
  coalesce(a.total_spend, 0)      as total_spend,
  a.first_purchase_at, a.last_purchase_at,
  (current_date - a.last_purchase_at::date)  as days_since_last_purchase,
  (current_date - a.first_purchase_at::date) as days_since_first_purchase,
  case
    when coalesce(a.orders_count,0) = 0                      then 'prospect'
    when a.last_purchase_at < now() - interval '365 days'    then 'lapsed'
    when a.orders_count >= 2                                 then 'repeat'
    else 'customer'
  end as lifecycle_stage,
  repl.next_replenish_due, repl.replenish_product,
  coalesce(ce.granted, false) as consent_email, ce.captured_at as consent_email_at, ce.consent_source as consent_email_source,
  coalesce(cs.granted, false) as consent_sms,   cs.captured_at as consent_sms_at,   cs.consent_source as consent_sms_source,
  (c.email_norm is not null and coalesce(ce.granted,false)) as email_reachable,
  (c.phone_norm is not null and coalesce(cs.granted,false)) as sms_reachable,
  (rev.golden_id is not null) as needs_review
from contact c
left join agg  a   on a.golden_id = c.contact_id
left join acq      on acq.golden_id = c.contact_id
left join repl     on repl.golden_id = c.contact_id
left join skin     on skin.golden_id = c.contact_id
left join cons ce  on ce.golden_id = c.contact_id and ce.channel = 'email'
left join cons cs  on cs.golden_id = c.contact_id and cs.channel = 'sms'
left join rev      on rev.golden_id = c.contact_id
where c.merged_into is null;

-- =====================================================================
-- SEGMENTS · a segment is a rule that returns a live list.
-- Consent is enforced HERE, at the bottom of the query, for every
-- segment. There is no parameter that switches it off.
-- =====================================================================
create function segment_members(criteria jsonb)
returns setof contact_profile
language sql stable as $$
  select p.* from contact_profile p
  where
    -- optional criteria (ignored when absent)
        (criteria->'lifecycle' is null or jsonb_array_length(criteria->'lifecycle') = 0
           or p.lifecycle_stage in (select jsonb_array_elements_text(criteria->'lifecycle')))
    and (criteria->>'last_purchase_within_days' is null
           or p.last_purchase_at >= now() - make_interval(days => (criteria->>'last_purchase_within_days')::int))
    and (criteria->>'no_purchase_for_days' is null
           or p.last_purchase_at < now() - make_interval(days => (criteria->>'no_purchase_for_days')::int))
    and (criteria->>'first_purchase_min_days_ago' is null
           or p.days_since_first_purchase >= (criteria->>'first_purchase_min_days_ago')::int)
    and (criteria->>'first_purchase_max_days_ago' is null
           or p.days_since_first_purchase <= (criteria->>'first_purchase_max_days_ago')::int)
    and (criteria->>'min_orders' is null or p.orders_count >= (criteria->>'min_orders')::int)
    and (criteria->>'max_orders' is null or p.orders_count <= (criteria->>'max_orders')::int)
    and (criteria->>'min_total_spend' is null or p.total_spend >= (criteria->>'min_total_spend')::numeric)
    and (criteria->>'acquisition_source' is null or p.acquisition_source = criteria->>'acquisition_source')
    and (criteria->>'skin_type' is null or p.skin_type = criteria->>'skin_type')
    and (criteria->>'replenish_due_within_days' is null
           or p.next_replenish_due between current_date - 7
              and current_date + (criteria->>'replenish_due_within_days')::int)
    and (coalesce((criteria->>'exclude_control_group')::boolean, false) = false
           or p.contact_id % 10 <> 0)       -- 10% holdout, stable by id
    -- MANDATORY: only people we are allowed to contact on this channel
    and case coalesce(criteria->>'channel', 'email')
          when 'sms' then p.sms_reachable
          else p.email_reachable
        end
  order by p.contact_id;
$$;

create function segment_count(criteria jsonb)
returns bigint language sql stable as $$
  select count(*) from segment_members(criteria);
$$;

-- =====================================================================
-- DATA QUALITY · six numbers, each with its denominator
-- =====================================================================
create view data_quality with (security_invoker = true) as
with p as (select * from contact_profile),
tot as (select count(*)::numeric n from p),
raw as (
  select (select count(*) from source_web_orders)
       + (select count(*) from source_popup_sales)
       + (select count(*) from source_skin_quiz) as n
),
linked as (select count(*) n from contact_source_link)
select 1 as ord, 'usable_email' as metric_key, 'Contacts with a usable email' as label,
       (select count(*) from p where email_norm is not null)::numeric as value, (select n from tot) as denominator,
       'Caps every email audience we will ever build.' as note
union all
select 2, 'email_consent', 'Contacts we may legally email (usable email + consent)',
       (select count(*) from p where email_reachable), (select n from tot),
       'The real ceiling of any email campaign.'
union all
select 3, 'duplicates_merged', 'Source rows that were someone we already knew',
       (select n from raw) - (select n from tot), (select n from raw),
       'Raw rows collapsed into people: exact duplicates, repeat purchases and cross-source matches.'
union all
select 4, 'unresolved', 'Source rows waiting in the review queue',
       (select count(*) from review_queue where status = 'open' and source_row_id is not null),
       (select n from linked),
       'Kept as provisional contacts until a human decides. Not merged automatically.'
union all
select 5, 'stale_24m', 'Contacts with no interaction in 24 months',
       (select count(*) from p where last_interaction_at is null or last_interaction_at < now() - interval '24 months'),
       (select n from tot), 'The stale base.'
union all
select 6, 'unreachable', 'Contacts reachable on no channel',
       (select count(*) from p where not email_reachable and not sms_reachable), (select n from tot),
       'No email with consent and no phone with SMS consent: we store them but cannot use them.';

-- =====================================================================
-- Security. The app reads and writes only from server code with the
-- service role key, which bypasses RLS. RLS on with no policies means the
-- public anon key can read nothing.
-- =====================================================================
alter table source_web_orders   enable row level security;
alter table source_popup_sales  enable row level security;
alter table source_skin_quiz    enable row level security;
alter table product             enable row level security;
alter table contact             enable row level security;
alter table contact_source_link enable row level security;
alter table contact_merge       enable row level security;
alter table interaction         enable row level security;
alter table consent_event       enable row level security;
alter table review_queue        enable row level security;
alter table resolution_run      enable row level security;
alter table segment             enable row level security;

-- Saved segments: the activation plan (definitions only).
insert into segment (name, description, activation_use, criteria) values
('Replenishment due in the next 30 days',
 'Active customers whose last consumable runs out between 7 days ago and 30 days from today. Email.',
 'Replenishment reminder',
 '{"channel":"email","replenish_due_within_days":30,"lifecycle":["customer","repeat"]}'),
('Quiz prospects who never bought',
 'Took the skin quiz, gave email consent, zero purchases. The only audience where a first-order discount is justified.',
 'Conversion sequence',
 '{"channel":"email","lifecycle":["prospect"],"acquisition_source":"skin_quiz"}'),
('Onboarding trigger: first order 21-40 days ago, no second',
 'Journey trigger. Entry: first order 21-40 days ago and exactly one order. Exit: second order. Control: 10% holdout by contact_id.',
 'Onboarding journey (trigger)',
 '{"channel":"email","min_orders":1,"max_orders":1,"first_purchase_min_days_ago":21,"first_purchase_max_days_ago":40,"exclude_control_group":true}');

-- The catalogue (reference data, invented).
insert into product (sku, product_name, category, list_price_eur, replenish_days) values
('CLN-01','Gentle Gel Cleanser 150ml','cleanser',19.90,60),
('SER-01','Vitamin C Serum 30ml','serum',34.90,45),
('SER-02','Niacinamide 10% Serum 30ml','serum',29.90,45),
('MOI-01','Barrier Repair Moisturiser 50ml','moisturiser',27.90,60),
('SPF-01','Daily Fluid SPF50 50ml','sunscreen',22.90,40),
('MSK-01','Green Clay Mask 75ml','mask',24.90,90),
('KIT-01','Discovery Kit (5 minis)','kit',39.00,null),
('ACC-01','Konjac Sponge','accessory',8.50,null);
