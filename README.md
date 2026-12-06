# Lumora Skin · CRM

**Live app:** https://my-crm-seven-jade.vercel.app · **Data model:** [docs/data-model.md](docs/data-model.md) · **Activation plan:** [docs/activation-plan.md](docs/activation-plan.md) · **AI log:** [docs/ai-log.md](docs/ai-log.md)

> Lumora Skin is a fictional business. Every name, email and phone number in this repository is invented.

## The business and the problem

Lumora Skin is a small online skincare brand from Madrid. It sells serums, cleansers and sunscreen that run out every 40 to 90 days, so it makes its money on the second, third and fourth order, not the first. Its customers arrive through three systems that do not talk to each other: the **web shop** (email), **pop-up stands** at markets (phone only, no email), and an online **skin quiz** (email, mostly people who have not bought yet).

Lumora counts 735 "customer rows", but they are really about 420 people. It cannot tell when someone's serum is about to run out, cannot see that a market buyer also orders online, and cannot say how many people it may legally email. **This CRM gives every person one ID, joins their history from all three sources, and turns that into audiences Lumora is allowed to contact.**

## The model in one picture

```mermaid
erDiagram
  CONTACT ||--o{ CONTACT_SOURCE_LINK : "resolved from"
  CONTACT ||--o{ INTERACTION : "did"
  CONTACT ||--o{ CONSENT_EVENT : "said yes/no"
  CONTACT |o--o{ CONTACT : "merged_into"
  CONTACT_SOURCE_LINK }o--|| SOURCE_WEB_ORDERS : "order_id"
  CONTACT_SOURCE_LINK }o--|| SOURCE_POPUP_SALES : "sale_id"
  CONTACT_SOURCE_LINK }o--|| SOURCE_SKIN_QUIZ : "quiz_id"
  INTERACTION }o--o| PRODUCT : "sku"
```

## The identity rule in five lines

1. **Same email** (trimmed, lowercased) → same person, linked automatically.
2. **No email, same phone** (normalised to +34) → same person, linked automatically.
3. **Same phone, two emails, same first name** → merged and flagged. Different first names (a family sharing a phone) → review, never merged.
4. **Only name + city in common** → **not merged**: kept separate and sent to a review queue.
5. **Nothing matched** → a new person, and counted.

Result on the current data: 735 rows → 15 exact duplicates dropped → **540 linked by email, 77 by phone, 12 contacts merged in pass 3, 21 rows queued for review, 82 rows became new contacts → 419 people.** The data was generated with 402 real people. The 17-person gap is 15 duplicates waiting in the review queue plus 2 the rule cannot see (explained in the data model). The rule made **zero wrong merges**.

## The six quality numbers (live in the app)

| Number | Value | Share |
|---|---|---|
| Contacts with a usable email | 335 of 419 | 80.0% |
| Contacts we may legally email | 203 of 419 | 48.4% |
| Source rows that were someone we already knew | 316 of 735 | 43.0% |
| Source rows waiting in the review queue | 21 of 720 | 2.9% |
| Contacts with no interaction in 24 months | 94 of 419 | 22.4% |
| Contacts reachable on no channel | 190 of 419 | 45.3% |

*Values as of 6 Dec 2026. Numbers that depend on today's date move every day.*

**The one to act on:** fewer than half of the people Lumora knows can be emailed, and 76 pop-up buyers have no email at all. Offering a free sample at the stand in exchange for an email (with consent) is the cheapest way to grow the list.

## Activation

Two working segments (replenishment reminder, quiz prospects to convert) and one journey trigger (onboarding after a first order, with a 10% control group). Consent is enforced inside the database for every segment and cannot be switched off from the screen. See [docs/activation-plan.md](docs/activation-plan.md).

## What I would build next

- A screen for the review queue to accept or reject a suggested merge, writing the decision to the link table.
- Consent per email address rather than per person.
- An identity-capture offer at pop-ups to turn phone-only buyers into reachable customers.

## How to run it

Stack: Next.js + TypeScript + Tailwind, Supabase (Postgres), hosted on Vercel.

```bash
npm install
npm run test       # unit tests for normalisation
npm run dry-run    # resolution in memory + comparison with ground truth, no database needed
npm run load       # load the three CSVs into the raw source tables
npm run resolve    # run the five passes (idempotent; --reset rebuilds from scratch)
npm run dev
```

Needs `.env.local` with `SUPABASE_URL` and `SUPABASE_SERVICE_ROLE_KEY` (see `.env.example`). The schema is in `supabase/schema.sql`. Synthetic data and the list of injected defects are in `data/`.
