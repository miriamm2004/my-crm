import Link from "next/link";
import { notFound } from "next/navigation";
import { supabaseAdmin } from "@/lib/supabase-admin";
import { type Profile, cleanCriteria, describeCriteria, fmtDate, fmtEur } from "@/lib/crm";
import { Card, PageTitle, Stat, StageBadge, td, th } from "../../components/ui";

export const dynamic = "force-dynamic";

export default async function SegmentDetail({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const db = supabaseAdmin();
  const { data: seg } = await db.from("segment").select("*").eq("segment_id", Number(id) || 0).maybeSingle();
  if (!seg) notFound();
  const criteria = cleanCriteria(seg.criteria);

  const [{ data: members, error }, { data: withControl }] = await Promise.all([
    db.rpc("segment_members", { criteria }),
    db.rpc("segment_count", { criteria: { ...criteria, exclude_control_group: false } }),
  ]);
  if (error) throw new Error(error.message);
  const rows = (members ?? []) as Profile[];
  const control = criteria.exclude_control_group ? Number(withControl ?? 0) - rows.length : 0;

  return (
    <div className="space-y-6">
      <Link href="/segments" className="text-sm text-stone-500 hover:underline">← All segments</Link>
      <PageTitle title={seg.name} subtitle={seg.description ?? undefined} />

      <div className="grid gap-3 md:grid-cols-3">
        <Stat label="People in segment now" value={rows.length} sub="recomputed on every visit" />
        {criteria.exclude_control_group && <Stat label="Control group held out" value={control} sub="same rule, contact_id ending in 0" />}
        <div className="flex items-center rounded-lg border border-stone-200 bg-white p-4">
          <a
            href={`/segments/${seg.segment_id}/export`}
            className="w-full rounded-md bg-stone-900 px-4 py-2.5 text-center text-sm font-medium text-white"
          >
            Download CSV ({rows.length} rows)
          </a>
        </div>
      </div>

      <Card title="Saved definition (this is what is stored)">
        <ul className="mb-3 list-disc pl-5 text-sm text-stone-700">
          {describeCriteria(criteria).map((d) => <li key={d}>{d}</li>)}
        </ul>
        <pre className="overflow-x-auto rounded bg-stone-100 p-3 text-xs">{JSON.stringify(criteria, null, 2)}</pre>
      </Card>

      <Card title={`Members (${rows.length})`}>
        <div className="overflow-x-auto">
          <table className="min-w-full divide-y divide-stone-200">
            <thead><tr>
              <th className={th}>ID</th><th className={th}>Name</th><th className={th}>Stage</th>
              <th className={`${th} text-right`}>Orders</th><th className={`${th} text-right`}>Spend</th>
              <th className={th}>Last purchase</th><th className={th}>Runs out</th>
            </tr></thead>
            <tbody className="divide-y divide-stone-100">
              {rows.slice(0, 100).map((c) => (
                <tr key={c.contact_id}>
                  <td className={`${td} text-stone-500`}>#{c.contact_id}</td>
                  <td className={td}><Link className="hover:underline" href={`/contacts/${c.contact_id}`}>{c.display_name ?? "—"}</Link></td>
                  <td className={td}><StageBadge stage={c.lifecycle_stage} /></td>
                  <td className={`${td} text-right tabular-nums`}>{c.orders_count}</td>
                  <td className={`${td} text-right tabular-nums`}>{fmtEur(c.total_spend)}</td>
                  <td className={td}>{fmtDate(c.last_purchase_at)}</td>
                  <td className={td}>{c.next_replenish_due ? `${c.replenish_product} · ${fmtDate(c.next_replenish_due)}` : "—"}</td>
                </tr>
              ))}
            </tbody>
          </table>
          {rows.length > 100 && <p className="mt-2 text-xs text-stone-500">Showing the first 100. The CSV has all {rows.length}.</p>}
        </div>
      </Card>
    </div>
  );
}
