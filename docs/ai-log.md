# AI log

**Tool used:** Claude (Anthropic), for generating the synthetic data, the SQL schema, the TypeScript code and first drafts of the documentation. **Decisions that were mine:** the business (an online skincare brand, chosen because consumables make replenishment the core use case), the three sources, the five-pass rule and its refusal to merge on names, and which segments to build. *(Before handing in: re-read this page and rewrite it in your own words, adding anything you fixed yourself.)*

## What I asked for and got straight away

- A data generator with a fixed random seed and a written list of every defect it injected (duplicates, two emails per phone, mixed date formats, phones in the name field, missing emails). The list in `data/DEFECTS.md` became my ground truth.
- Normalisation functions with unit tests that return `null` instead of guessing (`npm run test`, 15 tests).
- The four screens, once the schema and the data were in place.

## What it got confidently wrong, and how I noticed

1. **The expected number of contacts.** The generator's own report said a correct run would produce 416 contacts. The resolution produced 419. Rather than accept either number, I ran `npm run dry-run`, which compares every contact with `ground_truth.csv`. It showed 0 wrong merges but 3 more split people than predicted. Tracing them: these customers placed one web order with a phone and no email, and other orders with an email and no phone (twice because the phone had been typed into the name field). Two defects that are harmless alone combine into a split that no shared email or phone can repair; pass 4 caught one of the three by name + city, the other two stay split. The prediction was wrong, not the rule, and I documented the gap instead of "fixing" the rule to hit the number.
2. **Counts that would silently stop at 1,000.** The first version of the Identity rule page counted passes by downloading every link row (`range(0, 9999)`). Supabase caps any response at 1,000 rows by default, so with more data the per-pass counts would have stopped growing at 1,000 with no error. Replaced with one `count` query per pass, done in the database.
3. **Saving a segment.** The first version redirected from inside the server action and caught the redirect as if it were an error. Changed it so the action returns the new id and the page navigates.
4. **A segment too small to show anything.** "Replenishment due in the next 14 days" returned 4 people. I checked 14, 21 and 30 days against the data and settled on 30 (12 people), which matches how far ahead a reminder email is actually useful.

## What I wrote or fixed myself

*(Fill in: e.g. the business paragraph, your own changes to the screens, anything you debugged during deployment such as environment variables in Vercel.)*

## One thing I now understand that I did not before

*(Fill in, in your own words. Suggestion: why the link table matters. Without it, "why are these two rows the same person?" has no answer six weeks later, and a merge cannot be undone.)*
