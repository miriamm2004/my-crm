import Link from "next/link";
import { supabaseAdmin } from "@/lib/supabase-admin";
import { SOURCE_LABEL } from "@/lib/crm";
import { Card, PageTitle, td, th } from "../components/ui";

export const dynamic = "force-dynamic";

const PASSES = [
  { n: 1, rule: "Exact match on normalised email (trimmed, lowercased)", conf: "High", action: "Link automatically" },
  { n: 2, rule: "No email; exact match on normalised phone (+34XXXXXXXXX) to exactly one person", conf: "High", action: "Link automatically" },
  { n: 3, rule: "Same phone, different emails, and the same first name", conf: "Medium", action: "Merge and flag. Different first names: review, never merge" },
  { n: 4, rule: "No email or phone in common, but same full name and same city", conf: "Low", action: "Do NOT merge. Keep as provisional contact and queue for review" },
  { n: 5, rule: "Nothing matched", conf: "—", action: "Becomes its own contact, and is counted" },
];

interface Review { review_id: number; match_pass: number; reason: string; source_name: string | null; source_row_id: string | null; provisional_contact: number; candidate_contact: number; status: string }

export default async function IdentityPage() {
  const db = supabaseAdmin();
  const passCount = (n: number) =>
    db.from("contact_source_link").select("*", { count: "exact", head: true }).eq("match_pass", n);
  const [c1, c2, c3, c4, c5, { count: merges }, { data: reviews }, { data: runs }] = await Promise.all([
    passCount(1), passCount(2), passCount(3), passCount(4), passCount(5),
    db.from("contact_merge").select("*", { count: "exact", head: true }),
    db.from("review_queue").select("*").eq("status", "open").order("review_id"),
    db.from("resolution_run").select("*").order("run_id", { ascending: false }).limit(1),
  ]);
  const byPass: Record<number, number> = {
    1: c1.count ?? 0, 2: c2.count ?? 0, 3: c3.count ?? 0, 4: c4.count ?? 0, 5: c5.count ?? 0,
  };
  const total = Object.values(byPass).reduce((a, b) => a + b, 0);
  const R = (reviews ?? []) as Review[];
  const lastRun = (runs ?? [])[0] as { ran_at: string; counts: Record<string, number> } | undefined;

  return (
    <div className="space-y-6">
      <PageTitle
        title="Identity rule"
        subtitle="How the CRM decides that two rows are the same person. Strongest signal first; a row resolved in one pass is never reconsidered; every decision is written to contact_source_link with its pass, method and score."
      />

      <Card title="The five passes">
        <table className="min-w-full divide-y divide-stone-200">
          <thead><tr>
            <th className={th}>Pass</th><th className={th}>Rule</th><th className={th}>Confidence</th>
            <th className={th}>What happens</th><th className={`${th} text-right`}>Source rows</th>
          </tr></thead>
          <tbody className="divide-y divide-stone-100">
            {PASSES.map((p) => (
              <tr key={p.n}>
                <td className={`${td} font-semibold`}>{p.n}</td>
                <td className={td}>{p.rule}</td>
                <td className={td}>{p.conf}</td>
                <td className={td}>{p.action}</td>
                <td className={`${td} text-right text-lg font-semibold tabular-nums`}>
                  {p.n === 3 ? `${merges ?? 0} merges${byPass[3] ? ` + ${byPass[3]} rows` : ""}` : byPass[p.n]}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
        <p className="mt-4 text-sm text-stone-700">
          <b>{total}</b> source rows resolved, after dropping exact duplicate rows
          {lastRun ? <> (last run dropped <b>{lastRun.counts.exact_duplicates_dropped}</b>)</> : null}.
          Pass 3 works on contacts, not rows: it merges two contacts that pass 1 created from two emails sharing one phone.
          The losing ID is kept and points to the winner, so links to the old number still resolve and the merge can be reversed.
        </p>
        <p className="mt-2 text-sm text-stone-700">
          <b>What it refuses to do:</b> merge on names. Two different people can share a name and a city, and a family
          can share a phone. A wrong merge mixes two people&apos;s purchases and consent, and is far more expensive than a
          duplicate waiting in a queue.
        </p>
      </Card>

      <Card title={`Review queue (${R.length} open)`}>
        <p className="mb-3 text-sm text-stone-600">Possible duplicates the rule would not guess about. A person decides.</p>
        <div className="overflow-x-auto">
          <table className="min-w-full divide-y divide-stone-200">
            <thead><tr>
              <th className={th}>Pass</th><th className={th}>Reason</th><th className={th}>Source row</th>
              <th className={th}>Kept as</th><th className={th}>Might be</th>
            </tr></thead>
            <tbody className="divide-y divide-stone-100">
              {R.map((r) => (
                <tr key={r.review_id}>
                  <td className={td}>{r.match_pass}</td>
                  <td className={td}>{r.reason.replaceAll("_", " ")}</td>
                  <td className={`${td} font-mono text-xs`}>{r.source_name ? `${SOURCE_LABEL[r.source_name]} ${r.source_row_id}` : "two contacts"}</td>
                  <td className={td}><Link className="underline" href={`/contacts/${r.provisional_contact}`}>#{r.provisional_contact}</Link></td>
                  <td className={td}><Link className="underline" href={`/contacts/${r.candidate_contact}`}>#{r.candidate_contact}</Link></td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </Card>
    </div>
  );
}
