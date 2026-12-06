import Link from "next/link";
import { supabaseAdmin } from "@/lib/supabase-admin";
import { cleanCriteria, describeCriteria } from "@/lib/crm";
import { Card, PageTitle } from "../components/ui";
import SegmentBuilder from "./SegmentBuilder";

export const dynamic = "force-dynamic";

interface Segment { segment_id: number; name: string; description: string | null; activation_use: string | null; criteria: unknown; updated_at: string }

export default async function SegmentsPage() {
  const db = supabaseAdmin();
  const { data, error } = await db.from("segment").select("*").order("segment_id");
  if (error) throw new Error(error.message);
  const segments = (data ?? []) as Segment[];
  const counts = await Promise.all(
    segments.map(async (s) => {
      const { data: n } = await db.rpc("segment_count", { criteria: cleanCriteria(s.criteria) });
      return Number(n ?? 0);
    }),
  );

  return (
    <div className="space-y-8">
      <PageTitle
        title="Segments"
        subtitle="A segment is a rule, not a list. Each count below was computed just now, when this page loaded."
      />

      <div className="overflow-x-auto rounded-lg border border-stone-200 bg-white">
        <table className="min-w-full divide-y divide-stone-200 text-sm">
          <thead className="bg-stone-50 text-left text-xs uppercase tracking-wide text-stone-500">
            <tr><th className="px-4 py-2">Segment</th><th className="px-4 py-2">Use</th><th className="px-4 py-2">Rule</th><th className="px-4 py-2 text-right">Live count</th></tr>
          </thead>
          <tbody className="divide-y divide-stone-100">
            {segments.map((s, i) => (
              <tr key={s.segment_id} className="align-top hover:bg-stone-50">
                <td className="px-4 py-3">
                  <Link href={`/segments/${s.segment_id}`} className="font-medium underline-offset-2 hover:underline">{s.name}</Link>
                </td>
                <td className="px-4 py-3 text-stone-600">{s.activation_use ?? "—"}</td>
                <td className="px-4 py-3 text-xs text-stone-600">{describeCriteria(cleanCriteria(s.criteria)).join(" · ")}</td>
                <td className="px-4 py-3 text-right text-lg font-semibold tabular-nums">{counts[i]}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>

      <Card title="Build a new segment">
        <SegmentBuilder />
      </Card>
    </div>
  );
}
