// CSV export of the CURRENT members of a segment, with the minimum fields a
// campaign needs: who (id, first name), where to send (one address for the
// segment's channel) and one personalisation field. No spend, no history,
// no city, no skin data: a campaign tool does not need them.
import { supabaseAdmin } from "@/lib/supabase-admin";
import { type Profile, cleanCriteria } from "@/lib/crm";

export const dynamic = "force-dynamic";

const cell = (v: unknown) => {
  const s = v == null ? "" : String(v);
  return /[",\n]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
};

export async function GET(_req: Request, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const db = supabaseAdmin();
  const { data: seg } = await db.from("segment").select("*").eq("segment_id", Number(id) || 0).maybeSingle();
  if (!seg) return new Response("Segment not found", { status: 404 });
  const criteria = cleanCriteria(seg.criteria);

  const { data, error } = await db.rpc("segment_members", { criteria });
  if (error) return new Response(error.message, { status: 500 });
  const rows = (data ?? []) as Profile[];

  const address = criteria.channel === "sms" ? "phone" : "email";
  const lines = [["contact_id", "first_name", address, "product_to_replenish"].join(",")];
  for (const r of rows) {
    lines.push([
      r.contact_id, r.first_name, criteria.channel === "sms" ? r.phone_norm : r.email_norm, r.replenish_product,
    ].map(cell).join(","));
  }
  const slug = String(seg.name).toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/(^-|-$)/g, "");
  const today = new Date().toISOString().slice(0, 10);
  return new Response(lines.join("\n") + "\n", {
    headers: {
      "Content-Type": "text/csv; charset=utf-8",
      "Content-Disposition": `attachment; filename="segment-${seg.segment_id}-${slug}-${today}.csv"`,
    },
  });
}
