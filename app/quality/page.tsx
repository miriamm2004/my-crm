import { supabaseAdmin } from "@/lib/supabase-admin";
import { pct } from "@/lib/crm";
import { Card, PageTitle } from "../components/ui";

export const dynamic = "force-dynamic";

interface Metric { ord: number; metric_key: string; label: string; value: number; denominator: number; note: string }

const ACTION: Record<string, string> = {
  usable_email: "Every pop-up buyer without an email is invisible to email. Offer something at the stand (a sample, a skin check) in exchange for the address.",
  email_consent: "This is the true size of the email list. Grow it at checkout and in the quiz, never by adding people without consent.",
  duplicates_merged: "This is what unifying the data bought on day one: Lumora was counting the same people again and again.",
  unresolved: "Someone should spend 20 minutes on the review queue. Each one is a possible duplicate the rule refused to guess about.",
  stale_24m: "Candidates for a re-permission email or for deletion under the data-retention policy.",
  unreachable: "Stored but unusable. Mostly pop-up buyers without SMS consent and quiz takers who said no.",
};

export default async function QualityPage() {
  const db = supabaseAdmin();
  const { data, error } = await db.from("data_quality").select("*").order("ord");
  if (error) throw new Error(error.message);
  const metrics = (data ?? []) as Metric[];

  return (
    <div className="space-y-6">
      <PageTitle
        title="Data quality"
        subtitle="Six numbers, each computed live from the data by the view data_quality (supabase/schema.sql). Each one is shown as a figure and as a share of its denominator."
      />
      <div className="grid gap-4 md:grid-cols-2">
        {metrics.map((m) => (
          <Card key={m.metric_key}>
            <div className="text-xs font-medium uppercase tracking-wide text-stone-500">{m.label}</div>
            <div className="mt-2 flex items-baseline gap-3">
              <span className="text-3xl font-semibold tabular-nums">{Number(m.value)}</span>
              <span className="text-sm text-stone-500">of {Number(m.denominator)}</span>
              <span className="ml-auto text-xl font-semibold tabular-nums text-stone-700">{pct(Number(m.value), Number(m.denominator))}</span>
            </div>
            <div className="mt-3 h-2 rounded-full bg-stone-100">
              <div className="h-2 rounded-full bg-stone-700" style={{ width: pct(Number(m.value), Number(m.denominator)) }} />
            </div>
            <p className="mt-3 text-xs text-stone-500">{m.note}</p>
            <p className="mt-2 text-sm text-stone-700"><b>What to do:</b> {ACTION[m.metric_key]}</p>
          </Card>
        ))}
      </div>
    </div>
  );
}
