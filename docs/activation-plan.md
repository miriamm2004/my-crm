# Activation plan · Lumora Skin

Each segment is stored as a rule (JSON in the `segment` table) and recomputed every time it is opened. The counts below are from 6 December 2026; they move every day because "runs out within 30 days" and "first order 21–40 days ago" depend on today's date.

**Consent rule for every audience:** the database function `segment_members` only returns people who have a usable address for the chosen channel **and** whose latest consent statement on that channel is a yes. Unknown (empty opt-in field) counts as no. The filter is inside the function, not in the screen, so no user can tick a box to include non-consented people, and the CSV export uses the same function.

**Export fields:** `contact_id`, `first_name`, one address (email or phone, depending on the channel) and `product_to_replenish`. Spend, order history, city and skin type are left out: the email tool only needs to know who to send to and how to greet them, and every extra field is a field that can leak.

---

## Segment 1 · Replenishment reminder (working)

| | |
|---|---|
| Activation row | *Bought a product with a known replacement cycle* |
| Rule | channel = email · lifecycle = customer or repeat · last consumable runs out between 7 days ago and 30 days from today |
| How "runs out" is computed | date of the latest purchase of a consumable + that product's `replenish_days` (serum 45, SPF 40, cleanser 60, moisturiser 60, mask 90) |
| Count | **12** people |
| Message | "Your Vitamin C Serum is probably running low", with a one-click reorder of the same product. No discount. |
| How we know it worked | reorder rate of the same SKU within 21 days, compared with the same metric before the reminder existed |

## Segment 2 · Convert quiz prospects (working)

| | |
|---|---|
| Activation row | *Prospect with consent who never bought* |
| Rule | channel = email · lifecycle = prospect · acquired through the skin quiz |
| Count | **45** people (of 80 quiz prospects; the other 35 have no consent or no usable email) |
| Message | a 3-email sequence built from their skin type and concern, with a first-order discount on the last email. This is the only audience where a discount is justified, because there is no margin to protect yet. |
| How we know it worked | share of the segment who place a first order within 30 days |

## Trigger · Onboarding after the first order (specified, audience built)

| | |
|---|---|
| Activation row | *First purchase 30 days ago, no second* |
| Trigger event | a contact's first order reaches 21 days ago without a second order (checked daily) |
| Who enters | orders = 1 and first order 21–40 days ago, with email consent and a usable email |
| Who is excluded | anyone who places a second order (exit immediately), anyone without email consent (enforced by the database), the control group |
| Control group | 10% of entrants held out, chosen by `contact_id` ending in 0. Stable: the same person is always in or out, so they cannot be counted in both groups |
| Messages | day 21: how to use the product + routine tip for their skin type · day 30: "what to pair it with" based on what people who bought the same product bought next |
| Success metric | second-order rate within 60 days of entry, treatment vs control |
| Count today | **15** in the journey + **1** held out (24 people qualify; 16 can be emailed) |

The control group is only 1 person today because Lumora is small. The holdout is still worth keeping: the test is read after 3 months of entrants, not after one day.

---

## Next candidates from the activation menu

- **Identity capture** at pop-ups: 76 pop-up buyers have no email. Offer a sample in exchange for an email with consent.
- **Re-permission**: contacts whose last email consent is more than 24 months old.
- **Top decile by value**: early access to new launches instead of discounts.
