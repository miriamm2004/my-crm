// Turns a resolution plan into plain rows for the database. No I/O here:
// the scripts decide how to send them.
import type { ResolvePlan } from "./resolve";

export function buildWrites(plan: ResolvePlan, maxContactId: number, knownSkus: Set<string>) {
  const ids = new Map<string, number>();
  let next = maxContactId;
  for (const c of plan.newContacts) ids.set(c.key, ++next); // CRM mints the id
  const id = (key: string | null) =>
    key == null ? null : key.startsWith("e:") ? Number(key.slice(2)) : ids.get(key)!;

  const mergedNew = new Map<string, string>();
  for (const m of plan.merges) mergedNew.set(m.loserKey, m.winnerKey);

  const contacts = plan.newContacts.map((c) => ({
    contact_id: id(c.key)!,
    email_norm: c.email,
    phone_norm: c.phone,
    first_name: c.firstName,
    last_name: c.lastName,
    display_name: c.display,
    city: c.city,
    merged_into: mergedNew.has(c.key) ? id(mergedNew.get(c.key)!) : null,
  }));
  const existingMergeUpdates = plan.merges
    .filter((m) => m.loserKey.startsWith("e:"))
    .map((m) => ({ contact_id: id(m.loserKey)!, merged_into: id(m.winnerKey)! }));

  const links = plan.links.map((l) => ({
    contact_id: id(l.contactKey)!,
    source_name: l.row.source,
    source_row_id: l.row.rowId,
    match_pass: l.pass,
    match_method: l.method,
    match_score: l.score,
    flagged: l.flagged,
  }));

  const typeOf = { web_orders: "online_order", popup_sales: "popup_purchase", skin_quiz: "skin_quiz" } as const;
  const channelOf = { web_orders: "web", popup_sales: "popup", skin_quiz: "web" } as const;
  const interactions = plan.links
    .filter((l) => l.row.occurredAt)
    .map((l) => ({
      contact_id: id(l.contactKey)!,
      occurred_at: l.row.occurredAt!,
      type: typeOf[l.row.source],
      sku: l.row.sku && knownSkus.has(l.row.sku) ? l.row.sku : null,
      amount_eur: l.row.amount,
      channel: channelOf[l.row.source],
      detail: l.row.detail,
      source_name: l.row.source,
      source_row_id: l.row.rowId,
    }));

  // Only explicit statements become consent events. Empty = unknown = no event.
  const consents = plan.links
    .filter((l) => l.row.consent !== null && l.row.occurredAt)
    .map((l) => ({
      contact_id: id(l.contactKey)!,
      channel: l.row.consentChannel,
      granted: l.row.consent!,
      captured_at: l.row.occurredAt!,
      source_name: l.row.source,
      source_row_id: l.row.rowId,
    }));

  const merges = plan.merges.map((m) => ({
    winner_id: id(m.winnerKey)!, loser_id: id(m.loserKey)!,
    match_pass: m.pass, reason: m.reason, match_score: m.score,
  }));

  const reviews = plan.reviews.map((r) => ({
    match_pass: r.pass, reason: r.reason, source_name: r.source, source_row_id: r.rowId,
    provisional_contact: id(r.provisionalKey), candidate_contact: id(r.candidateKey),
  }));

  return { contacts, existingMergeUpdates, links, interactions, consents, merges, reviews };
}
