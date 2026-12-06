// Runs identity resolution against the database.
//   npm run resolve            (idempotent: only rows not yet linked are resolved)
//   npm run resolve -- --reset (wipes contacts, links, interactions, consent,
//                               merges and review queue, then rebuilds from the
//                               untouched source tables)
import "./env";
import type { SupabaseClient } from "@supabase/supabase-js";
import { supabaseAdmin } from "../lib/supabase-admin";
import { normaliseRow, SOURCE_TABLE, type RawRow, type SourceName } from "../lib/identity/sources";
import { resolveIdentities, type ExistingLink } from "../lib/identity/resolve";
import { buildWrites } from "../lib/identity/writes";

async function fetchAll<T>(db: SupabaseClient, table: string, columns = "*"): Promise<T[]> {
  const out: T[] = [];
  for (let from = 0; ; from += 1000) {
    const { data, error } = await db.from(table).select(columns).order(table.startsWith("source_") ? "raw_id" : columns.split(",")[0])
      .range(from, from + 999);
    if (error) throw error;
    out.push(...((data ?? []) as T[]));
    if (!data || data.length < 1000) return out;
  }
}

async function insertAll(db: SupabaseClient, table: string, rows: object[]) {
  for (let i = 0; i < rows.length; i += 500) {
    const { error } = await db.from(table).insert(rows.slice(i, i + 500));
    if (error) throw new Error(`${table}: ${error.message}`);
  }
}

async function main() {
  const db = supabaseAdmin();

  if (process.argv.includes("--reset")) {
    const pk: Record<string, string> = {
      review_queue: "review_id", consent_event: "consent_id", interaction: "interaction_id",
      contact_merge: "merge_id", contact_source_link: "link_id",
    };
    for (const [table, key] of Object.entries(pk)) {
      const { error } = await db.from(table).delete().gte(key, 0);
      if (error) throw error;
    }
    const { error: u } = await db.from("contact").update({ merged_into: null }).not("merged_into", "is", null);
    if (u) throw u;
    const { error: d } = await db.from("contact").delete().gte("contact_id", 0);
    if (d) throw d;
    console.log("Reset done: derived tables emptied, source tables untouched.");
  }

  const rows = [];
  for (const source of Object.keys(SOURCE_TABLE) as SourceName[]) {
    const raw = await fetchAll<RawRow>(db, SOURCE_TABLE[source]);
    rows.push(...raw.map((r) => normaliseRow(source, r)));
  }
  const contacts = await fetchAll<{ contact_id: number; merged_into: number | null }>(
    db, "contact", "contact_id,merged_into");
  const links = await fetchAll<{ contact_id: number; source_name: SourceName; source_row_id: string }>(
    db, "contact_source_link", "link_id,contact_id,source_name,source_row_id");
  const skus = await fetchAll<{ sku: string }>(db, "product", "sku");

  const plan = resolveIdentities(
    rows,
    contacts.map((c) => ({ id: c.contact_id, mergedInto: c.merged_into })),
    links.map((l): ExistingLink => ({ contactId: l.contact_id, source: l.source_name, rowId: l.source_row_id })),
  );
  const maxId = contacts.reduce((m, c) => Math.max(m, c.contact_id), 0);
  const w = buildWrites(plan, maxId, new Set(skus.map((s) => s.sku)));

  await insertAll(db, "contact", w.contacts);
  for (const u of w.existingMergeUpdates) {
    const { error } = await db.from("contact").update({ merged_into: u.merged_into }).eq("contact_id", u.contact_id);
    if (error) throw error;
  }
  await insertAll(db, "contact_source_link", w.links);
  await insertAll(db, "interaction", w.interactions);
  await insertAll(db, "consent_event", w.consents);
  await insertAll(db, "contact_merge", w.merges);
  await insertAll(db, "review_queue", w.reviews);
  await insertAll(db, "resolution_run", [{ counts: plan.counts }]);

  console.table(plan.counts);
  if (plan.counts.rows_to_resolve === 0) console.log("Nothing new to resolve: the run was a no-op (idempotent).");
}

main().catch((e) => { console.error(e); process.exit(1); });
