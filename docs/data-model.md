# Data model · Lumora Skin CRM

## What a customer is

**A customer is one human being**, whether or not they have bought yet. Prospects (quiz takers who never ordered) and buyers live in the same `contact` table, told apart by a lifecycle stage that is computed from their purchases. Lumora sells to individuals, not companies or households, so there is no account level above the person.

## Diagram

```mermaid
erDiagram
  CONTACT {
    bigint contact_id PK "minted by the CRM, never changes"
    text email_norm UK "matching key, not the identity"
    text phone_norm "matching key"
    text display_name
    text city
    bigint merged_into FK "dead id points at survivor"
  }
  CONTACT_SOURCE_LINK {
    bigint link_id PK
    bigint contact_id FK
    text source_name "web_orders | popup_sales | skin_quiz"
    text source_row_id "order_id | sale_id | quiz_id"
    int match_pass "1-5"
    text match_method
    numeric match_score
    bool flagged
  }
  INTERACTION {
    bigint interaction_id PK
    bigint contact_id FK
    timestamptz occurred_at
    text type "online_order | popup_purchase | skin_quiz"
    text sku FK
    numeric amount_eur
  }
  CONSENT_EVENT {
    bigint consent_id PK
    bigint contact_id FK
    text channel "email | sms"
    bool granted
    timestamptz captured_at
  }
  CONTACT_MERGE { bigint winner_id FK  bigint loser_id FK  text reason }
  REVIEW_QUEUE { bigint provisional_contact FK  bigint candidate_contact FK  text reason  text status }
  SEGMENT { bigint segment_id PK  jsonb criteria "the rule, not the rows" }
  PRODUCT { text sku PK  int replenish_days }
  SOURCE_WEB_ORDERS { text order_id  text email  text phone }
  SOURCE_POPUP_SALES { text sale_id  text phone }
  SOURCE_SKIN_QUIZ { text quiz_id  text email }

  CONTACT ||--o{ CONTACT_SOURCE_LINK : "resolved from"
  CONTACT ||--o{ INTERACTION : "has"
  CONTACT ||--o{ CONSENT_EVENT : "has"
  CONTACT |o--o{ CONTACT : "merged_into"
  CONTACT ||--o{ CONTACT_MERGE : "winner / loser"
  CONTACT ||--o{ REVIEW_QUEUE : "provisional / candidate"
  CONTACT_SOURCE_LINK }o--|| SOURCE_WEB_ORDERS : "source_row_id"
  CONTACT_SOURCE_LINK }o--|| SOURCE_POPUP_SALES : "source_row_id"
  CONTACT_SOURCE_LINK }o--|| SOURCE_SKIN_QUIZ : "source_row_id"
  INTERACTION }o--o| PRODUCT : "sku"
```

## Tables, keys and cardinality

| Table | One row is | Key | Relationships |
|---|---|---|---|
| `source_web_orders` | one web order as exported | `raw_id` (load row); `order_id` is **not** unique on purpose, because the export has duplicates | joined to people only through the link table |
| `source_popup_sales` | one pop-up sale (no email) | `raw_id`; `sale_id` | same |
| `source_skin_quiz` | one quiz answer (no phone) | `raw_id`; `quiz_id` | same |
| `contact` | one person, customer or prospect | `contact_id`, minted by the CRM | 1 contact → many links, interactions, consent events |
| `contact_source_link` | one source row resolved into one person | unique (`source_name`, `source_row_id`) | each source row → **at most one** contact |
| `interaction` | one thing that happened, dated | unique (`source_name`, `source_row_id`) | each interaction → **exactly one** contact |
| `consent_event` | one yes/no statement for a channel | | latest statement per channel wins |
| `contact_merge` | one merge decision | | winner and loser are both contacts |
| `review_queue` | one possible duplicate the rule refused to merge | | provisional contact + candidate contact |
| `product` | one catalogue item and how many days it lasts | `sku` | business layer for replenishment |
| `segment` | one saved audience **rule** (JSON) | `segment_id` | the rows are recomputed on every read |

Raw sources are never cleaned in place: every column is text, exactly as it arrived. Normalised values (`email_norm`, `phone_norm`) live only in the golden record, so the app can always show both what arrived and what we made of it.

**Derived, never typed:** lifecycle stage, recency, frequency, total spend, acquisition source, skin type, consent status and the date a product runs out are all computed by the view `contact_profile` from interactions, consent events and the catalogue.

## The identifier

`contact_id` is a number the CRM generates when a person first appears. It belongs to no source system and never changes. Email and phone are **matching keys**, not the identity: people change emails, families share a phone, and pop-up sales carry no email at all. When two contacts turn out to be one person, the loser is kept with `merged_into` pointing at the winner, so anything that still uses the old number resolves (the app redirects `/contacts/2` to `/contacts/1`), and the merge can be undone by clearing one field.

## The identity rule and its counts

| Pass | Rule | Confidence | Action | Result |
|---|---|---|---|---|
| — | Exact duplicate rows (same id, identical content) | — | dropped before matching | 15 rows |
| 1 | Exact normalised email | High | link automatically | 540 rows → 347 contacts |
| 2 | No email, normalised phone matches exactly one contact | High | link automatically | 77 rows |
| 3 | Same phone, different emails, same first name | Medium | merge + flag | 12 merges (13 rows moved) |
| 3 | Same phone, different first names | — | review, no merge | 4 households |
| 4 | No email/phone in common, same full name + city | Low | **no merge**, provisional contact + review | 21 rows, 17 provisional contacts |
| 5 | Nothing matched | — | new contact | 82 rows → 67 contacts |

720 rows resolved → **419 contacts**. Every resolution has a row in `contact_source_link` with its pass, method and score. Running the routine again resolves 0 rows: it is idempotent.

## Checked against ground truth

The data was generated with a known answer (`data/ground_truth.csv`): 402 real people. `npm run dry-run` compares the result with it.

| Check | Result |
|---|---|
| Wrong merges (two real people in one contact) | **0** |
| People split across two contacts | 17 |
| …of which are in the review queue | 15 (10 quiz + pop-up people with only name + city in common, 4 pop-up sales with no phone, 1 web customer explained below) |
| …of which the rule cannot see | 2 |
| Pass 4 suggestions that were right | 17 of 21 (the 4 wrong ones are 2 homonyms: different people, same name and city) |

The generator predicted 416 contacts; the app produced 419. The 3 extra are web customers whose order **without** an email carried a phone, while their orders **with** an email carried **no** phone (in two cases because the phone had been typed into the name field). Nothing links the two halves, so pass 2 finds no contact with that phone. Pass 4 caught one of them by name + city and queued it; the other two had no usable name on the email side, so they stay split. This is the cost of refusing to guess, and it is the right cost: the 4 wrong suggestions from the 2 homonyms show what automatic name matching would have done.
