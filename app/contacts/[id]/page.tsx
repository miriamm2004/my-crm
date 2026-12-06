import Link from "next/link";
import { notFound, redirect } from "next/navigation";
import { supabaseAdmin } from "@/lib/supabase-admin";
import { type Profile, fmtDate, fmtEur, SOURCE_LABEL } from "@/lib/crm";
import { Card, ConsentBadge, Flag, PageTitle, StageBadge, td, th } from "../../components/ui";

export const dynamic = "force-dynamic";

interface Link_ { contact_id: number; source_name: string; source_row_id: string; match_pass: number; match_method: string; match_score: number; flagged: boolean }
interface Interaction { interaction_id: number; contact_id: number; occurred_at: string; type: string; sku: string | null; amount_eur: number | null; channel: string; detail: string | null; source_name: string; source_row_id: string }
interface Consent { channel: string; granted: boolean; captured_at: string; source_name: string; source_row_id: string }
interface Merge { winner_id: number; loser_id: number; reason: string; match_score: number; merged_at: string }
interface Review { review_id: number; match_pass: number; reason: string; source_row_id: string | null; provisional_contact: number | null; candidate_contact: number | null; status: string }

const TYPE_LABEL: Record<string, string> = {
  online_order: "Online order", popup_purchase: "Pop-up purchase", skin_quiz: "Skin quiz",
};
const RAW: Record<string, { table: string; id: string; name: string; email: string | null; phone: string | null; date: string }> = {
  web_orders: { table: "source_web_orders", id: "order_id", name: "customer_name", email: "email", phone: "phone", date: "ordered_at" },
  popup_sales: { table: "source_popup_sales", id: "sale_id", name: "buyer_name", email: null, phone: "phone", date: "sold_at" },
  skin_quiz: { table: "source_skin_quiz", id: "quiz_id", name: "name", email: "email", phone: null, date: "completed_at" },
};

export default async function ContactDetail({
  params,
  searchParams,
}: {
  params: Promise<{ id: string }>;
  searchParams: Promise<{ from?: string }>;
}) {
  const { id: idParam } = await params;
  const { from } = await searchParams;
  const id = Number(idParam);
  if (!Number.isInteger(id) || id <= 0) notFound();
  const db = supabaseAdmin();

  // A dead (merged) identifier still resolves: send the visitor to the survivor.
  const { data: golden } = await db.from("contact_golden").select("golden_id").eq("contact_id", id).maybeSingle();
  if (!golden) notFound();
  if (golden.golden_id !== id) redirect(`/contacts/${golden.golden_id}?from=${id}`);

  const { data: profile } = await db.from("contact_profile").select("*").eq("contact_id", id).maybeSingle();
  if (!profile) notFound();
  const p = profile as Profile;

  const { data: family } = await db.from("contact_golden").select("contact_id").eq("golden_id", id);
  const ids = ((family ?? []) as { contact_id: number }[]).map((f) => f.contact_id);

  const [{ data: links }, { data: ints }, { data: cons }, { data: merges }, { data: reviews }] = await Promise.all([
    db.from("contact_source_link").select("*").in("contact_id", ids).order("match_pass"),
    db.from("interaction").select("*").in("contact_id", ids).order("occurred_at", { ascending: false }),
    db.from("consent_event").select("*").in("contact_id", ids).order("captured_at", { ascending: false }),
    db.from("contact_merge").select("*").eq("winner_id", id),
    db.from("review_queue").select("*").or(`provisional_contact.in.(${ids.join(",")}),candidate_contact.in.(${ids.join(",")})`).eq("status", "open"),
  ]);
  const L = (links ?? []) as Link_[];
  const I = (ints ?? []) as Interaction[];
  const C = (cons ?? []) as Consent[];
  const M = (merges ?? []) as Merge[];
  const R = (reviews ?? []) as Review[];

  // Fetch the source rows exactly as they arrived.
  const rawRows = new Map<string, Record<string, string | null>>();
  for (const [source, cfg] of Object.entries(RAW)) {
    const rowIds = L.filter((l) => l.source_name === source).map((l) => l.source_row_id);
    if (!rowIds.length) continue;
    const { data } = await db.from(cfg.table).select("*").in(cfg.id, rowIds).order("raw_id");
    for (const r of (data ?? []) as Record<string, string | null>[]) {
      const k = `${source}|${r[cfg.id]}`;
      if (!rawRows.has(k)) rawRows.set(k, r);
    }
  }

  return (
    <div className="space-y-6">
      <Link href="/contacts" className="text-sm text-stone-500 hover:underline">← All contacts</Link>
      {from && (
        <div className="rounded-md border border-amber-200 bg-amber-50 px-4 py-2 text-sm text-amber-900">
          Contact #{from} was merged into this one. The old ID still works and points here.
        </div>
      )}
      <PageTitle
        title={p.display_name ?? "Unnamed contact"}
        subtitle={<>CRM ID <b>#{p.contact_id}</b> · minted by the CRM, owned by no source system</>}
      />

      <div className="grid gap-4 md:grid-cols-3">
        <Card title="Golden record">
          <dl className="space-y-1.5 text-sm">
            <Row k="Email (normalised)" v={p.email_norm ?? "—"} />
            <Row k="Phone (normalised)" v={p.phone_norm ?? "—"} />
            <Row k="City" v={p.city ?? "—"} />
            <Row k="Skin type (quiz)" v={p.skin_type ?? "—"} />
            <Row k="Acquired through" v={p.acquisition_source ? SOURCE_LABEL[p.acquisition_source] : "—"} />
            <Row k="Stage" v={<StageBadge stage={p.lifecycle_stage} />} />
          </dl>
          {p.needs_review && <p className="mt-3"><Flag>Possible duplicate waiting for review</Flag></p>}
        </Card>

        <Card title="Derived attributes">
          <dl className="space-y-1.5 text-sm">
            <Row k="Orders (frequency)" v={p.orders_count} />
            <Row k="Total spend (value)" v={fmtEur(p.total_spend)} />
            <Row k="Last purchase (recency)" v={p.last_purchase_at ? `${fmtDate(p.last_purchase_at)} · ${p.days_since_last_purchase} days ago` : "never"} />
            <Row k="First purchase" v={fmtDate(p.first_purchase_at)} />
            <Row k="Runs out of" v={p.replenish_product ?? "—"} />
            <Row k="Expected run-out date" v={fmtDate(p.next_replenish_due)} />
          </dl>
          <p className="mt-3 text-xs text-stone-500">Computed from interactions on every page load. Nothing here is typed by hand.</p>
        </Card>

        <Card title="Consent & reachability">
          <div className="mb-3 space-x-1">
            <ConsentBadge channel="email" ok={p.consent_email} reachable={p.email_reachable} />
            <ConsentBadge channel="sms" ok={p.consent_sms} reachable={p.sms_reachable} />
          </div>
          <p className="mb-2 text-xs text-stone-500">Latest statement per channel wins. No statement means no consent.</p>
          <ul className="space-y-1 text-xs">
            {C.map((c, i) => (
              <li key={i} className={i > 0 ? "text-stone-500" : ""}>
                {fmtDate(c.captured_at)} · {c.channel} · <b>{c.granted ? "granted" : "refused"}</b> · {SOURCE_LABEL[c.source_name]} {c.source_row_id}
              </li>
            ))}
            {C.length === 0 && <li className="text-stone-500">No consent statement in any source.</li>}
          </ul>
        </Card>
      </div>

      <Card title={`Sources resolved into this contact (${L.length} rows)`}>
        <div className="overflow-x-auto">
          <table className="min-w-full divide-y divide-stone-200">
            <thead>
              <tr>
                <th className={th}>Source</th><th className={th}>Row</th><th className={th}>As it arrived</th>
                <th className={th}>Pass</th><th className={th}>Method</th><th className={`${th} text-right`}>Score</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-stone-100">
              {L.map((l) => {
                const cfg = RAW[l.source_name];
                const raw = rawRows.get(`${l.source_name}|${l.source_row_id}`);
                return (
                  <tr key={`${l.source_name}${l.source_row_id}`}>
                    <td className={td}>{SOURCE_LABEL[l.source_name]}</td>
                    <td className={`${td} font-mono text-xs`}>
                      {l.source_row_id}
                      {l.contact_id !== id && <div className="text-stone-400">via merged #{l.contact_id}</div>}
                    </td>
                    <td className={`${td} font-mono text-xs`}>
                      <span className="whitespace-pre">&quot;{raw?.[cfg.name] ?? ""}&quot;</span>
                      {cfg.email && <> · <span className="whitespace-pre">&quot;{raw?.[cfg.email] ?? ""}&quot;</span></>}
                      {cfg.phone && <> · &quot;{raw?.[cfg.phone] ?? ""}&quot;</>}
                      {" "}· {raw?.[cfg.date]}
                    </td>
                    <td className={td}>{l.match_pass}</td>
                    <td className={td}>{l.match_method}{l.flagged && <span className="ml-1"><Flag>flagged</Flag></span>}</td>
                    <td className={`${td} text-right tabular-nums`}>{Number(l.match_score).toFixed(2)}</td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
        {M.length > 0 && (
          <div className="mt-4 rounded-md bg-amber-50 p-3 text-sm text-amber-900">
            {M.map((m) => (
              <div key={m.loser_id}>
                Pass 3 merge: contact <Link className="underline" href={`/contacts/${m.loser_id}`}>#{m.loser_id}</Link> merged
                into this one ({m.reason.replaceAll("_", " ")}, score {Number(m.match_score).toFixed(2)}). The old ID is kept and points here, so the merge can be undone.
              </div>
            ))}
          </div>
        )}
        {R.length > 0 && (
          <div className="mt-4 rounded-md bg-amber-50 p-3 text-sm text-amber-900">
            {R.map((r) => {
              const other = ids.includes(r.provisional_contact ?? -1) ? r.candidate_contact : r.provisional_contact;
              return (
                <div key={r.review_id}>
                  Review (pass {r.match_pass}, {r.reason.replaceAll("_", " ")}): may be the same person as{" "}
                  <Link className="underline" href={`/contacts/${other}`}>#{other}</Link>. Not merged automatically.
                </div>
              );
            })}
          </div>
        )}
      </Card>

      <Card title={`Timeline · every interaction from every source (${I.length})`}>
        <ol className="relative space-y-3 border-l border-stone-200 pl-5">
          {I.map((i) => (
            <li key={i.interaction_id} className="relative text-sm">
              <span className="absolute -left-[26px] top-1.5 h-3 w-3 rounded-full border-2 border-white bg-stone-400" />
              <div className="flex flex-wrap items-baseline gap-x-3">
                <span className="w-28 tabular-nums text-stone-500">{fmtDate(i.occurred_at)}</span>
                <span className="font-medium">{TYPE_LABEL[i.type] ?? i.type}</span>
                {i.amount_eur != null && <span className="tabular-nums">{fmtEur(i.amount_eur)}</span>}
                <span className="text-stone-600">{i.detail}</span>
                <span className="text-xs text-stone-400">{SOURCE_LABEL[i.source_name]} · {i.source_row_id}</span>
              </div>
            </li>
          ))}
        </ol>
      </Card>
    </div>
  );
}

function Row({ k, v }: { k: string; v: React.ReactNode }) {
  return (
    <div className="flex justify-between gap-3">
      <dt className="text-stone-500">{k}</dt>
      <dd className="text-right font-medium text-stone-900">{v}</dd>
    </div>
  );
}
