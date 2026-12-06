// Offline check, no database needed:
//   npm run dry-run
// Reads the three CSVs, normalises, runs the five passes in memory, prints the
// counts per pass, and compares the result with data/ground_truth.csv
// (the list of which invented person is behind each row).
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { parseCsv } from "../lib/identity/csv";
import { normaliseRow, nullReport, type SourceName } from "../lib/identity/sources";
import { resolveIdentities } from "../lib/identity/resolve";

const dir = join(process.cwd(), "data");
const files: Record<SourceName, string> = {
  web_orders: "web_orders.csv", popup_sales: "popup_sales.csv", skin_quiz: "skin_quiz.csv",
};
const raw = Object.fromEntries(
  (Object.keys(files) as SourceName[]).map((s) => [s, parseCsv(readFileSync(join(dir, files[s]), "utf8"))]),
) as Record<SourceName, Record<string, string>[]>;

console.log("\nNulls after normalisation (findings, not errors):");
console.table(nullReport(raw));

const rows = (Object.keys(raw) as SourceName[]).flatMap((s) => raw[s].map((r) => normaliseRow(s, r)));
const plan = resolveIdentities(rows);
console.log("\nCounts per pass:");
console.table(plan.counts);

// ---- compare with ground truth
const truth = new Map<string, string>();
for (const t of parseCsv(readFileSync(join(dir, "ground_truth.csv"), "utf8"))) {
  truth.set(`${t.source_name}|${t.source_row_id}`, t.true_person_id);
}
const mergedInto = new Map(plan.merges.map((m) => [m.loserKey, m.winnerKey]));
const golden = (k: string): string => (mergedInto.has(k) ? golden(mergedInto.get(k)!) : k);
const personToContacts = new Map<string, Set<string>>();
const contactToPersons = new Map<string, Set<string>>();
for (const l of plan.links) {
  const p = truth.get(`${l.row.source}|${l.row.rowId}`)!;
  const c = golden(l.contactKey);
  if (!personToContacts.has(p)) personToContacts.set(p, new Set());
  personToContacts.get(p)!.add(c);
  if (!contactToPersons.has(c)) contactToPersons.set(c, new Set());
  contactToPersons.get(c)!.add(p);
}
const activeContacts = plan.newContacts.filter((c) => !mergedInto.has(c.key)).length;
const wrongMerges = [...contactToPersons.values()].filter((s) => s.size > 1).length;
const splitPeople = [...personToContacts.values()].filter((s) => s.size > 1).length;
const extra = [...personToContacts.values()].reduce((a, s) => a + s.size - 1, 0);
const reviewRows = new Set(plan.reviews.filter((r) => r.rowId).map((r) => `${r.source}|${r.rowId}`));
const reviewTrue = plan.reviews.filter((r) => r.pass === 4 && r.candidateKey && r.provisionalKey).filter((r) => {
  const p = truth.get(`${r.source}|${r.rowId}`);
  return contactToPersons.get(golden(r.candidateKey!))?.has(p!);
}).length;

console.log("\nAgainst ground truth:");
console.table({
  true_people: new Set(truth.values()).size,
  active_contacts_created: activeContacts,
  wrong_merges_two_people_in_one_contact: wrongMerges,
  people_split_across_contacts: splitPeople,
  extra_contacts_from_splits: extra,
  rows_in_review_queue: reviewRows.size,
  pass4_suggestions: plan.reviews.filter((r) => r.pass === 4).length,
  pass4_suggestions_that_are_right: reviewTrue,
  pass3_household_reviews: plan.reviews.filter((r) => r.pass === 3).length,
});
