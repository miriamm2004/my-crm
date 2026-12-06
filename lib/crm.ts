// Shared types and small helpers for the screens. Server-side only.
export interface Profile {
  contact_id: number;
  display_name: string | null;
  first_name: string | null;
  last_name: string | null;
  email_norm: string | null;
  phone_norm: string | null;
  city: string | null;
  sources: string[];
  acquisition_source: string | null;
  skin_type: string | null;
  first_seen_at: string | null;
  last_interaction_at: string | null;
  orders_count: number;
  total_spend: number;
  first_purchase_at: string | null;
  last_purchase_at: string | null;
  days_since_last_purchase: number | null;
  days_since_first_purchase: number | null;
  lifecycle_stage: "prospect" | "customer" | "repeat" | "lapsed";
  next_replenish_due: string | null;
  replenish_product: string | null;
  consent_email: boolean;
  consent_email_at: string | null;
  consent_email_source: string | null;
  consent_sms: boolean;
  consent_sms_at: string | null;
  consent_sms_source: string | null;
  email_reachable: boolean;
  sms_reachable: boolean;
  needs_review: boolean;
}

export interface Criteria {
  channel: "email" | "sms";
  lifecycle?: string[];
  last_purchase_within_days?: number;
  no_purchase_for_days?: number;
  first_purchase_min_days_ago?: number;
  first_purchase_max_days_ago?: number;
  min_orders?: number;
  max_orders?: number;
  min_total_spend?: number;
  acquisition_source?: string;
  skin_type?: string;
  replenish_due_within_days?: number;
  exclude_control_group?: boolean;
}

const NUM_KEYS = [
  "last_purchase_within_days", "no_purchase_for_days", "first_purchase_min_days_ago",
  "first_purchase_max_days_ago", "min_orders", "max_orders", "min_total_spend",
  "replenish_due_within_days",
] as const;
const LIFECYCLES = ["prospect", "customer", "repeat", "lapsed"];
const SOURCES = ["web_orders", "popup_sales", "skin_quiz"];
const SKINS = ["dry", "oily", "combination", "sensitive", "normal"];

/** Whitelists what a segment may contain. Note: there is no consent key at
 *  all; consent is enforced inside the database function for every segment. */
export function cleanCriteria(input: unknown): Criteria {
  const raw = (input && typeof input === "object" ? input : {}) as Record<string, unknown>;
  const out: Criteria = { channel: raw.channel === "sms" ? "sms" : "email" };
  for (const k of NUM_KEYS) {
    const v = raw[k];
    if (v === "" || v == null) continue;
    const n = Number(v);
    if (Number.isFinite(n) && n >= 0) out[k] = Math.round(n * 100) / 100;
  }
  if (Array.isArray(raw.lifecycle)) {
    const l = raw.lifecycle.filter((x): x is string => typeof x === "string" && LIFECYCLES.includes(x));
    if (l.length) out.lifecycle = l;
  }
  if (typeof raw.acquisition_source === "string" && SOURCES.includes(raw.acquisition_source)) {
    out.acquisition_source = raw.acquisition_source;
  }
  if (typeof raw.skin_type === "string" && SKINS.includes(raw.skin_type)) out.skin_type = raw.skin_type;
  if (raw.exclude_control_group === true) out.exclude_control_group = true;
  return out;
}

export function describeCriteria(c: Criteria): string[] {
  const d: string[] = [`Channel: ${c.channel} (only people with consent on this channel)`];
  if (c.lifecycle) d.push(`Lifecycle is ${c.lifecycle.join(" or ")}`);
  if (c.last_purchase_within_days != null) d.push(`Last purchase within ${c.last_purchase_within_days} days`);
  if (c.no_purchase_for_days != null) d.push(`No purchase for more than ${c.no_purchase_for_days} days`);
  if (c.first_purchase_min_days_ago != null) d.push(`First purchase at least ${c.first_purchase_min_days_ago} days ago`);
  if (c.first_purchase_max_days_ago != null) d.push(`First purchase at most ${c.first_purchase_max_days_ago} days ago`);
  if (c.min_orders != null) d.push(`At least ${c.min_orders} orders`);
  if (c.max_orders != null) d.push(`At most ${c.max_orders} orders`);
  if (c.min_total_spend != null) d.push(`Total spend at least €${c.min_total_spend}`);
  if (c.acquisition_source) d.push(`Acquired through ${SOURCE_LABEL[c.acquisition_source] ?? c.acquisition_source}`);
  if (c.skin_type) d.push(`Skin type: ${c.skin_type}`);
  if (c.replenish_due_within_days != null) d.push(`Consumable runs out between 7 days ago and ${c.replenish_due_within_days} days from today`);
  if (c.exclude_control_group) d.push("10% control group held out (contact_id ending in 0)");
  return d;
}

export const SOURCE_LABEL: Record<string, string> = {
  web_orders: "Web shop",
  popup_sales: "Pop-up stand",
  skin_quiz: "Skin quiz",
};

export const fmtDate = (s: string | null) =>
  s ? new Date(s).toLocaleDateString("en-GB", { day: "2-digit", month: "short", year: "numeric" }) : "—";
export const fmtEur = (n: number | null) =>
  n == null ? "—" : `€${Number(n).toLocaleString("en-GB", { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;
export const pct = (v: number, d: number) => (d ? `${((100 * v) / d).toFixed(1)}%` : "—");
