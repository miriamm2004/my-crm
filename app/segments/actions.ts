"use server";

import { supabaseAdmin } from "@/lib/supabase-admin";
import { cleanCriteria } from "@/lib/crm";

/** Live count for the builder. Runs the same database function as the export,
 *  so consent filtering is identical. */
export async function countSegment(input: unknown): Promise<{ count: number; control: number }> {
  const criteria = cleanCriteria(input);
  const db = supabaseAdmin();
  const { data, error } = await db.rpc("segment_count", { criteria });
  if (error) throw new Error(error.message);
  let control = 0;
  if (criteria.exclude_control_group) {
    const withControl = await db.rpc("segment_count", { criteria: { ...criteria, exclude_control_group: false } });
    control = Number(withControl.data ?? 0) - Number(data ?? 0);
  }
  return { count: Number(data ?? 0), control };
}

/** Saves the DEFINITION of the segment, never its rows. */
export async function saveSegment(input: { name: string; description: string; activation_use: string; criteria: unknown }) {
  const name = (input.name ?? "").trim().slice(0, 120);
  if (!name) throw new Error("A segment needs a name.");
  const { data, error } = await supabaseAdmin()
    .from("segment")
    .insert({
      name,
      description: (input.description ?? "").trim().slice(0, 500) || null,
      activation_use: (input.activation_use ?? "").trim().slice(0, 120) || null,
      criteria: cleanCriteria(input.criteria),
    })
    .select("segment_id")
    .single();
  if (error) throw new Error(error.message);
  return { segmentId: Number(data.segment_id) };
}
