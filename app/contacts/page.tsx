import Link from "next/link";
import { supabaseAdmin } from "@/lib/supabase-admin";
import { type Profile, fmtDate, fmtEur, SOURCE_LABEL } from "@/lib/crm";
import { ConsentBadge, Flag, PageTitle, StageBadge, td, th } from "../components/ui";

export const dynamic = "force-dynamic";
const PAGE_SIZE = 25;

export default async function ContactsPage({
  searchParams,
}: {
  searchParams: Promise<{ q?: string; page?: string; stage?: string }>;
}) {
  const sp = await searchParams;
  const q = (sp.q ?? "").trim();
  const stage = sp.stage ?? "";
  const page = Math.max(1, Number(sp.page) || 1);

  let query = supabaseAdmin()
    .from("contact_profile")
    .select("*", { count: "exact" })
    .order("contact_id")
    .range((page - 1) * PAGE_SIZE, page * PAGE_SIZE - 1);
  if (q) {
    // strip characters that have a meaning in PostgREST filter syntax
    const safe = q.replace(/[,()*%]/g, " ").trim();
    const digits = safe.replace(/\D/g, "");
    const ors = [`display_name.ilike.*${safe}*`, `email_norm.ilike.*${safe.toLowerCase()}*`];
    if (digits.length >= 3) ors.push(`phone_norm.ilike.*${digits}*`);
    if (/^\d+$/.test(safe)) ors.push(`contact_id.eq.${safe}`);
    query = query.or(ors.join(","));
  }
  if (["prospect", "customer", "repeat", "lapsed"].includes(stage)) query = query.eq("lifecycle_stage", stage);

  const { data, count, error } = await query;
  if (error) throw new Error(error.message);
  const rows = (data ?? []) as Profile[];
  const pages = Math.max(1, Math.ceil((count ?? 0) / PAGE_SIZE));
  const href = (p: number) => `/contacts?${new URLSearchParams({ q, stage, page: String(p) })}`;

  return (
    <div>
      <PageTitle
        title="Contacts"
        subtitle="Customers and prospects live in the same table, told apart by lifecycle stage. Merged records are hidden: they live on inside the contact that survived."
      />

      <form className="mb-4 flex flex-wrap gap-2" action="/contacts">
        <input
          name="q"
          defaultValue={q}
          placeholder="Search name, email, phone or ID"
          className="w-72 rounded-md border border-stone-300 bg-white px-3 py-2 text-sm"
        />
        <select name="stage" defaultValue={stage} className="rounded-md border border-stone-300 bg-white px-3 py-2 text-sm">
          <option value="">All stages</option>
          <option value="prospect">Prospect</option>
          <option value="customer">Customer</option>
          <option value="repeat">Repeat</option>
          <option value="lapsed">Lapsed</option>
        </select>
        <button className="rounded-md bg-stone-900 px-4 py-2 text-sm font-medium text-white">Search</button>
        <span className="self-center text-sm text-stone-500">{count ?? 0} people</span>
      </form>

      <div className="overflow-x-auto rounded-lg border border-stone-200 bg-white">
        <table className="min-w-full divide-y divide-stone-200">
          <thead className="bg-stone-50">
            <tr>
              <th className={th}>ID</th>
              <th className={th}>Name</th>
              <th className={th}>Email / phone</th>
              <th className={th}>Stage</th>
              <th className={th}>Consent</th>
              <th className={th}>Sources</th>
              <th className={`${th} text-right`}>Orders</th>
              <th className={`${th} text-right`}>Spend</th>
              <th className={th}>Last purchase</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-stone-100">
            {rows.map((c) => (
              <tr key={c.contact_id} className="hover:bg-stone-50">
                <td className={`${td} tabular-nums text-stone-500`}>#{c.contact_id}</td>
                <td className={td}>
                  <Link href={`/contacts/${c.contact_id}`} className="font-medium text-stone-900 underline-offset-2 hover:underline">
                    {c.display_name ?? <span className="italic text-stone-400">no name</span>}
                  </Link>
                  {c.needs_review && <span className="ml-2"><Flag>review</Flag></span>}
                </td>
                <td className={`${td} text-xs`}>
                  <div>{c.email_norm ?? <span className="text-stone-400">no email</span>}</div>
                  <div className="text-stone-500">{c.phone_norm ?? "no phone"}</div>
                </td>
                <td className={td}><StageBadge stage={c.lifecycle_stage} /></td>
                <td className={`${td} space-x-1 whitespace-nowrap`}>
                  <ConsentBadge channel="email" ok={c.consent_email} reachable={c.email_reachable} />
                  <ConsentBadge channel="sms" ok={c.consent_sms} reachable={c.sms_reachable} />
                </td>
                <td className={`${td} text-xs text-stone-600`}>{c.sources.map((s) => SOURCE_LABEL[s] ?? s).join(", ")}</td>
                <td className={`${td} text-right tabular-nums`}>{c.orders_count}</td>
                <td className={`${td} text-right tabular-nums`}>{fmtEur(c.total_spend)}</td>
                <td className={`${td} whitespace-nowrap`}>{fmtDate(c.last_purchase_at)}</td>
              </tr>
            ))}
            {rows.length === 0 && (
              <tr><td className={td} colSpan={9}>No contacts match.</td></tr>
            )}
          </tbody>
        </table>
      </div>

      <div className="mt-4 flex items-center gap-3 text-sm">
        {page > 1 && <Link className="rounded border border-stone-300 bg-white px-3 py-1.5" href={href(page - 1)}>← Previous</Link>}
        <span className="text-stone-600">Page {page} of {pages}</span>
        {page < pages && <Link className="rounded border border-stone-300 bg-white px-3 py-1.5" href={href(page + 1)}>Next →</Link>}
      </div>
    </div>
  );
}
