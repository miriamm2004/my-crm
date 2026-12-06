// Turns a raw source row into one comparable shape. Reads only; never writes
// anything back to the source.
import {
  normaliseEmail, normalisePhone, normaliseName, normaliseCity, displayName,
  parseDate, parseOptIn, parseAmount,
} from "./normalise";

export type SourceName = "web_orders" | "popup_sales" | "skin_quiz";

export type RawRow = Record<string, string | number | null>;

export interface NormRow {
  source: SourceName;
  rowId: string;              // order_id / sale_id / quiz_id
  fingerprint: string;        // the whole raw row, to detect exact duplicates
  email: string | null;
  phone: string | null;
  nameNorm: string | null;    // for comparison
  firstNameNorm: string | null;
  display: string | null;     // for screens
  cityNorm: string | null;
  city: string | null;
  occurredAt: string | null;
  sku: string | null;
  amount: number | null;
  consentChannel: "email" | "sms";
  consent: boolean | null;
  detail: string | null;
}

const s = (v: string | number | null | undefined): string | null =>
  v == null ? null : String(v);

const RAW_COLUMNS: Record<SourceName, string[]> = {
  web_orders: ["order_id", "customer_name", "email", "phone", "shipping_city", "ordered_at",
    "sku", "product_name", "amount_eur", "marketing_optin"],
  popup_sales: ["sale_id", "buyer_name", "phone", "city", "sold_at", "event", "sku",
    "product_name", "amount_eur", "sms_optin"],
  skin_quiz: ["quiz_id", "name", "email", "city", "skin_type", "main_concern", "completed_at",
    "newsletter_consent"],
};
export const SOURCE_COLUMNS = RAW_COLUMNS;
export const SOURCE_TABLE: Record<SourceName, string> = {
  web_orders: "source_web_orders",
  popup_sales: "source_popup_sales",
  skin_quiz: "source_skin_quiz",
};
export const SOURCE_ID: Record<SourceName, string> = {
  web_orders: "order_id",
  popup_sales: "sale_id",
  skin_quiz: "quiz_id",
};

function base(source: SourceName, r: RawRow, nameRaw: string | null, cityRaw: string | null) {
  const nameNorm = normaliseName(nameRaw);
  return {
    source,
    fingerprint: RAW_COLUMNS[source].map((c) => s(r[c]) ?? "").join("\u0001"),
    nameNorm,
    firstNameNorm: nameNorm ? nameNorm.split(" ")[0] : null,
    display: displayName(nameRaw),
    cityNorm: normaliseCity(cityRaw),
    city: cityRaw ? cityRaw.trim() : null,
  };
}

export function normaliseRow(source: SourceName, r: RawRow): NormRow {
  if (source === "web_orders") {
    return {
      ...base(source, r, s(r.customer_name), s(r.shipping_city)),
      rowId: String(r.order_id),
      email: normaliseEmail(s(r.email)),
      phone: normalisePhone(s(r.phone)),
      occurredAt: parseDate(s(r.ordered_at)),
      sku: s(r.sku),
      amount: parseAmount(s(r.amount_eur)),
      consentChannel: "email",
      consent: parseOptIn(s(r.marketing_optin)),
      detail: s(r.product_name),
    };
  }
  if (source === "popup_sales") {
    return {
      ...base(source, r, s(r.buyer_name), s(r.city)),
      rowId: String(r.sale_id),
      email: null,
      phone: normalisePhone(s(r.phone)),
      occurredAt: parseDate(s(r.sold_at)),
      sku: s(r.sku),
      amount: parseAmount(s(r.amount_eur)),
      consentChannel: "sms",
      consent: parseOptIn(s(r.sms_optin)),
      detail: s(r.event),
    };
  }
  return {
    ...base(source, r, s(r.name), s(r.city)),
    rowId: String(r.quiz_id),
    email: normaliseEmail(s(r.email)),
    phone: null,
    occurredAt: parseDate(s(r.completed_at)),
    sku: null,
    amount: null,
    consentChannel: "email",
    consent: parseOptIn(s(r.newsletter_consent)),
    detail: [s(r.skin_type), s(r.main_concern)].filter(Boolean).join(" · ") || null,
  };
}

/** Null counts per field: these are findings, not errors. */
export function nullReport(raw: Record<SourceName, RawRow[]>) {
  const out: Record<string, Record<string, number>> = {};
  for (const source of Object.keys(raw) as SourceName[]) {
    const rows = raw[source].map((r) => normaliseRow(source, r));
    out[source] = {
      rows: rows.length,
      email_null: rows.filter((r) => r.email == null).length,
      phone_null: rows.filter((r) => r.phone == null).length,
      name_null: rows.filter((r) => r.nameNorm == null).length,
      date_null: rows.filter((r) => r.occurredAt == null).length,
      consent_unknown: rows.filter((r) => r.consent == null).length,
    };
  }
  return out;
}
