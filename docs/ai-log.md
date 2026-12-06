# AI log

**Tool used:** Claude (Anthropic). The code, the synthetic data and the documentation were written together with Claude: I set the goal of each step, Claude generated the code and the drafts, and I ran them, checked the results against the data and decided what to keep or change. I also used it as a step-by-step guide for setting up and deploying the project (Supabase, GitHub and Vercel).

**Decisions that were mine:** the business (an online skincare brand, chosen because its products run out and need replacing, so repeat orders are the whole business), the three sources, keeping the five-pass rule's refusal to merge on names, and which segments to build.

## What I asked for and got straight away

- A data generator with a fixed random seed and a written list of every defect it injected (duplicates, two emails per phone, mixed date formats, phones typed in the name field, missing emails). The list in `data/DEFECTS.md` became my ground truth.
- Normalisation functions with unit tests that return `null` instead of guessing (`npm run test`, 15 tests, all passing on my machine).
- The five screens, once the schema and the data were in place. The first build passed with no errors.

## What it got confidently wrong, and how I noticed

1. **The expected number of contacts.** The generator's own report said a correct run would produce 416 contacts. The resolution produced 419. Instead of accepting either number, I ran `npm run dry-run`, which compares every contact with `ground_truth.csv`. It showed 0 wrong merges but 3 more split people than predicted. These were customers who placed one web order with a phone and no email, and other orders with an email and no phone (twice because the phone had been typed into the name field). Two defects that are harmless alone combine into a split that no shared email or phone can repair; pass 4 caught one of the three by name + city, the other two stay split. The prediction was wrong, not the rule, so I documented the gap instead of changing the rule to hit the number.
2. **It wrote code for a different version of Next.js.** The code was written assuming the usual Next.js defaults. My project was created with Next.js 16.5, whose recommended settings switch on "Cache Components". With that on, the way the pages asked for live data is no longer supported. It was caught by checking my project's actual configuration and the documentation shipped inside it before deploying, and fixed by turning that option off so every page reads the database on each visit.
3. **Counts that would silently stop at 1,000.** The first version of the Identity rule page counted passes by downloading every link row. Supabase caps any response at 1,000 rows by default, so with more data the counts would have stopped growing with no error. Replaced with one `count` query per pass, done in the database.
4. **A segment too small to show anything.** "Replenishment due in the next 14 days" returned 4 people. We checked 14, 21 and 30 days against the data and settled on 30 (12 people).

## What went wrong during setup, and what I fixed myself

- **Supabase's safety check misread the schema.** When running `schema.sql`, Supabase offered "Run and enable RLS". That option failed with `relation "people" does not exist`: its checker had read a comment in the file ("One row per human, customer or prospect") as if it were a table. The schema already enables Row Level Security on every table itself, so I ran it as written and it succeeded.
- **The 401 "Invalid API key" error.** Loading the data failed three times. The error only said the key was invalid, which suggested the wrong key. A small diagnostic script (`scripts/check-env.ts`, which shows how the key starts and how long it is without printing it) showed the real cause: my `.env.local` file still contained the placeholder `PEGA_AQUI`, because my edits in Notepad had never been saved to that file. I wrote the key into the file from PowerShell instead, and the load worked: 435, 150 and 150 rows.
- **I leaked my own key.** While asking for help I pasted a secret key in the chat and showed another one in screenshots. The key never reached GitHub (`.env.local` is in `.gitignore`, and I checked with `git status` before every push), but anyone who saw those images could have read or deleted the whole database. I created a new secret key, updated it on my computer and in Vercel, redeployed, deleted the exposed keys and disabled the legacy `anon` / `service_role` keys. The live site kept working, which proved it was using the new key.
- **Deployment.** I set up the Supabase project, the GitHub repository and the Vercel project with the AI's help, connected Vercel to GitHub, set the environment variables and checked the live site.

## One thing I now understand that I did not before

Why the link table matters. Without `contact_source_link`, the database would only say that Alba Navarro is contact #1. With it, it says *which* two web orders became her, that one arrived with an email in capitals and extra spaces, and that a second contact (#2) was merged into her because they shared a phone and a first name. That is what lets anyone answer "why do you think these two rows are the same person?" weeks later, and it is what makes the merge reversible: #2 still exists, points at #1, and can be separated again by clearing one field.

I also learned, the hard way, that a secret key is like a password to the whole database: the right place for it is a file that is never committed and the hosting provider's environment variables, never a chat or a screenshot.
