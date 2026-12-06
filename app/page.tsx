import Link from "next/link";
import { supabaseAdmin } from "@/lib/supabase-admin";
import { Card, PageTitle, Stat } from "./components/ui";
import { pct } from "@/lib/crm";

export const dynamic = "force-dynamic";

export default async function Overview() {
  const db = supabaseAdmin();
  const stageCount = (s: string) =>
    db.from("contact_profile").select("*", { count: "exact", head: true }).eq("lifecycle_stage", s);
  const [sp, sc, sr, sl] = await Promise.all(["prospect", "customer", "repeat", "lapsed"].map(stageCount));
  const [{ count: total }, { count: emailOk }, { count: rawWeb }, { count: rawPop }, { count: rawQuiz }] =
    await Promise.all([
      db.from("contact_profile").select("*", { count: "exact", head: true }),
      db.from("contact_profile").select("*", { count: "exact", head: true }).eq("email_reachable", true),
      db.from("source_web_orders").select("*", { count: "exact", head: true }),
      db.from("source_popup_sales").select("*", { count: "exact", head: true }),
      db.from("source_skin_quiz").select("*", { count: "exact", head: true }),
    ]);
  const byStage = { prospect: sp.count ?? 0, customer: sc.count ?? 0, repeat: sr.count ?? 0, lapsed: sl.count ?? 0 };
  const rawTotal = (rawWeb ?? 0) + (rawPop ?? 0) + (rawQuiz ?? 0);
  const people = total ?? 0;

  return (
    <div className="space-y-8">
      <PageTitle
        title="One customer, one record"
        subtitle="Lumora Skin is a small, fictional online skincare brand from Madrid. This CRM unifies its three customer sources under one identifier minted by the CRM."
      />

      <Card title="Why Lumora needs a single source of truth">
        <p className="max-w-3xl text-sm leading-6 text-stone-700">
          Lumora sells serums, cleansers and sunscreen that run out every 40 to 90 days, so its whole business is the
          second, third and fourth order. But its customers arrive through three systems that do not talk to each
          other: the <b>web shop</b> knows emails, the <b>pop-up stands</b> at markets only take a phone number, and the
          <b> skin quiz</b> collects emails from people who have not bought yet. Today Lumora counts{" "}
          <b>{rawTotal.toLocaleString()}</b> &quot;customer rows&quot;, but they are really <b>{people}</b> people.
          It cannot tell when a customer&apos;s serum is about to run out, cannot see that the woman who bought at the
          Malasaña market is the same one who orders online, and cannot say how many people it may legally email.
          Without that, every campaign is either a blast to everyone or a guess.
        </p>
      </Card>

      <div className="grid grid-cols-2 gap-3 md:grid-cols-4">
        <Stat label="Raw source rows" value={rawTotal.toLocaleString()} sub={`${rawWeb} web · ${rawPop} pop-up · ${rawQuiz} quiz`} />
        <Stat label="Unique people" value={people} sub="after identity resolution" />
        <Stat label="May be emailed" value={emailOk ?? 0} sub={`${pct(emailOk ?? 0, people)} of people`} />
        <Stat label="Repeat customers" value={byStage.repeat} sub={`${pct(byStage.repeat, people)} of people`} />
      </div>

      <Card title="Lifecycle (computed from purchases, never typed in)">
        <div className="grid grid-cols-2 gap-3 md:grid-cols-4">
          <Stat label="Prospect" value={byStage.prospect} sub="no purchase yet" />
          <Stat label="Customer" value={byStage.customer} sub="1 purchase, last 12 months" />
          <Stat label="Repeat" value={byStage.repeat} sub="2+ purchases, last 12 months" />
          <Stat label="Lapsed" value={byStage.lapsed} sub="no purchase in 12 months" />
        </div>
      </Card>

      <div className="grid gap-4 md:grid-cols-3">
        <Link href="/contacts" className="rounded-lg border border-stone-200 bg-white p-5 hover:border-stone-400">
          <div className="font-semibold">Contacts →</div>
          <p className="mt-1 text-sm text-stone-600">Search people and open one to see all three sources joined.</p>
        </Link>
        <Link href="/segments" className="rounded-lg border border-stone-200 bg-white p-5 hover:border-stone-400">
          <div className="font-semibold">Segments →</div>
          <p className="mt-1 text-sm text-stone-600">Rules with a live count. Consent is enforced on every one.</p>
        </Link>
        <Link href="/identity" className="rounded-lg border border-stone-200 bg-white p-5 hover:border-stone-400">
          <div className="font-semibold">Identity rule →</div>
          <p className="mt-1 text-sm text-stone-600">The five passes that decide when two rows are one person.</p>
        </Link>
      </div>
    </div>
  );
}
