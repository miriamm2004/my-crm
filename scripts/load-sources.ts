// Loads the three CSV files, untouched, into the raw source tables.
//   npm run load            (refuses if the tables already hold rows)
//   npm run load -- --force (empties the source tables first)
import "./env";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { parseCsv } from "../lib/identity/csv";
import { SOURCE_COLUMNS, SOURCE_TABLE, type SourceName } from "../lib/identity/sources";
import { supabaseAdmin } from "../lib/supabase-admin";

const FILES: Record<SourceName, string> = {
  web_orders: "web_orders.csv", popup_sales: "popup_sales.csv", skin_quiz: "skin_quiz.csv",
};

async function main() {
  const db = supabaseAdmin();
  const force = process.argv.includes("--force");
  for (const source of Object.keys(FILES) as SourceName[]) {
    const table = SOURCE_TABLE[source];
    const { count, error: cErr, status } = await db.from(table).select("raw_id", { count: "exact" }).limit(1);
    if (cErr) {
      throw new Error(`Could not read ${table} (HTTP ${status}): ${cErr.message || cErr.code || "no message"} ${cErr.hint ?? ""}`);
    }
    if ((count ?? 0) > 0 && !force) {
      console.log(`${table}: already has ${count} rows, skipped (use --force to reload).`);
      continue;
    }
    if (force) {
      const { error } = await db.from(table).delete().gte("raw_id", 0);
      if (error) throw error;
    }
    const rows = parseCsv(readFileSync(join(process.cwd(), "data", FILES[source]), "utf8"))
      .map((r) => Object.fromEntries(SOURCE_COLUMNS[source].map((c) => [c, r[c] ?? null])));
    for (let i = 0; i < rows.length; i += 500) {
      const { error } = await db.from(table).insert(rows.slice(i, i + 500));
      if (error) throw error;
    }
    console.log(`${table}: loaded ${rows.length} rows from data/${FILES[source]}`);
  }
}

main().catch((e) => { console.error(e); process.exit(1); });
