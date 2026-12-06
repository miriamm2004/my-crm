# Video script · 3 minutes

Screen: the live Vercel URL. Rehearse once with a timer.

**0:00–0:20 · The business and the problem** (screen: Overview)
"Lumora Skin is a small online skincare brand. Its products run out every 40 to 90 days, so it lives on repeat orders. But customers arrive through three systems: the web shop, pop-up stands that only take a phone number, and a skin quiz. 735 rows, about 420 real people, and no way to tell when someone's serum is running out or who it may email."

**0:20–1:00 · One person, three sources** (screen: Contacts → a contact with web + quiz + pop-up, e.g. #265)
"This is one person. CRM ID 265, minted by the CRM, not by any source. Here are the rows that were resolved into her: a quiz answer and web orders linked by email in pass 1, and a pop-up sale with no email, linked by phone in pass 2. You can see each row exactly as it arrived, with its pass and score. Below, her whole timeline from the three sources, and her consent history: the latest statement wins."
Optional 10 seconds: open `/contacts/2` → "contact 2 was merged into contact 1; the old ID still works."

**1:00–2:00 · The identity rule, from memory** (screen: Identity rule; then close it and talk)
"Five passes, strongest first. One: same email after trimming and lowercasing. Two: no email, same phone in +34 format, and only if it points to exactly one person. Three: same phone with two emails is merged only if the first name matches, because a family can share a phone; with different names it goes to review. Four: if all we have in common is name and city, we do not merge. We keep a separate contact and send it to a review queue. Five: anything else is a new person, and we count it.
What it refuses to do: merge on names. In this data there are two pairs of different people with the same name in the same city. Automatic name matching would have mixed their purchases and their consent. A duplicate waiting in a queue costs little; a wrong merge sends the wrong person's data to the wrong person.
Result: zero wrong merges against the ground truth, 21 rows waiting for review."

**2:00–2:40 · One quality number and what to do** (screen: Data quality)
"Of 419 people, only 203, 48%, can legally be emailed, and 76 pop-up buyers have no email at all. The business should offer a free sample at the stand in exchange for an email with consent. That is cheaper than any ad."

**2:40–3:00 · Segments** (screen: Segments → replenishment)
"A segment is a rule, not a list. Saved as JSON, recomputed every time: today 12 people whose serum or sunscreen runs out in the next 30 days. Consent is enforced inside the database, so nobody can include people who said no. The export only carries ID, first name, email and the product to reorder."
