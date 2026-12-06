// Identity resolution: five passes, strongest signal first.
//
//   Pass 1  exact normalised email                        -> link (high, automatic)
//   Pass 2  no email, exact normalised phone, 1 contact   -> link (high, automatic)
//   Pass 3  same phone, different emails, same first name -> merge + flag (medium)
//           same phone, different first names             -> review, NO merge
//   Pass 4  no email/phone in common, same name + city    -> review queue, NO merge
//   Pass 5  nothing matched                               -> its own contact, counted
//
// Rules: a row resolved in an earlier pass is never reconsidered; every
// resolution produces a link with its pass, method and score; the function is
// pure (no database), so it can be tested offline and the database layer only
// writes what it returns. Rows already linked in the database are skipped,
// which makes the routine idempotent.
import type { NormRow, SourceName } from "./sources";

export interface ExistingContact { id: number; mergedInto: number | null }
export interface ExistingLink { contactId: number; source: SourceName; rowId: string }

export interface PlannedContact {
  key: string; email: string | null; phone: string | null;
  firstName: string | null; lastName: string | null; display: string | null; city: string | null;
}
export interface PlannedLink {
  contactKey: string; row: NormRow; pass: 1 | 2 | 3 | 4 | 5;
  method: string; score: number; flagged: boolean;
}
export interface PlannedMerge { winnerKey: string; loserKey: string; pass: 3; reason: string; score: number }
export interface PlannedReview {
  pass: 3 | 4; reason: string; source: SourceName | null; rowId: string | null;
  provisionalKey: string | null; candidateKey: string | null;
}
export interface ResolveCounts {
  source_rows_received: number;
  exact_duplicates_dropped: number;
  conflicting_duplicate_ids: number;
  already_linked_skipped: number;
  rows_to_resolve: number;
  pass1_email_rows: number;
  pass1_new_contacts: number;
  pass2_phone_rows: number;
  pass3_contacts_merged: number;
  pass3_rows_moved_by_merge: number;
  pass3_rows_linked_after_merge: number;
  pass3_shared_phone_sent_to_review: number;
  pass4_rows_queued_for_review: number;
  pass4_provisional_contacts: number;
  pass5_rows_new_contact: number;
  pass5_new_contacts: number;
  rows_without_parseable_date: number;
}
export interface ResolvePlan {
  newContacts: PlannedContact[];
  links: PlannedLink[];
  merges: PlannedMerge[];
  reviews: PlannedReview[];
  counts: ResolveCounts;
}

interface C {
  key: string; isNew: boolean; order: number; mergedInto: string | null;
  emails: Set<string>; phones: Set<string>; firstNames: Set<string>; rows: NormRow[];
}

const rowKey = (r: { source: string; rowId: string }) => `${r.source}|${r.rowId}`;
const fullName = (n: string | null) => (n && n.includes(" ") ? n : null);

export function resolveIdentities(
  rows: NormRow[],
  existingContacts: ExistingContact[] = [],
  existingLinks: ExistingLink[] = [],
): ResolvePlan {
  const counts: ResolveCounts = {
    source_rows_received: rows.length, exact_duplicates_dropped: 0, conflicting_duplicate_ids: 0,
    already_linked_skipped: 0, rows_to_resolve: 0, pass1_email_rows: 0, pass1_new_contacts: 0,
    pass2_phone_rows: 0, pass3_contacts_merged: 0, pass3_rows_moved_by_merge: 0,
    pass3_rows_linked_after_merge: 0, pass3_shared_phone_sent_to_review: 0,
    pass4_rows_queued_for_review: 0, pass4_provisional_contacts: 0,
    pass5_rows_new_contact: 0, pass5_new_contacts: 0, rows_without_parseable_date: 0,
  };

  // ---------------------------------------------------------- state
  const contacts = new Map<string, C>();
  let order = 0;
  let tmp = 0;
  const emailIdx = new Map<string, string>();
  const phoneIdx = new Map<string, Set<string>>();
  const nameCityIdx = new Map<string, Set<string>>();
  const add = (m: Map<string, Set<string>>, k: string, v: string) => {
    if (!m.has(k)) m.set(k, new Set());
    m.get(k)!.add(v);
  };
  const golden = (key: string): string => {
    let k = key;
    while (contacts.get(k)!.mergedInto) k = contacts.get(k)!.mergedInto!;
    return k;
  };
  const goldenSet = (keys: Iterable<string> | undefined) =>
    new Set([...(keys ?? [])].map(golden));
  const attach = (key: string, r: NormRow) => {
    const c = contacts.get(key)!;
    c.rows.push(r);
    if (r.email) { c.emails.add(r.email); if (!emailIdx.has(r.email)) emailIdx.set(r.email, key); }
    if (r.phone) { c.phones.add(r.phone); add(phoneIdx, r.phone, key); }
    if (r.firstNameNorm) c.firstNames.add(r.firstNameNorm);
  };
  const indexNameCity = (key: string, r: NormRow) => {
    const n = fullName(r.nameNorm);
    if (n && r.cityNorm) add(nameCityIdx, `${n}|${r.cityNorm}`, key);
  };
  const newContact = (): string => {
    const key = `n:${++tmp}`;
    contacts.set(key, { key, isNew: true, order: order++, mergedInto: null,
      emails: new Set(), phones: new Set(), firstNames: new Set(), rows: [] });
    return key;
  };

  // -------------------------------------------- existing database state
  for (const ec of [...existingContacts].sort((a, b) => a.id - b.id)) {
    contacts.set(`e:${ec.id}`, { key: `e:${ec.id}`, isNew: false, order: order++,
      mergedInto: ec.mergedInto ? `e:${ec.mergedInto}` : null,
      emails: new Set(), phones: new Set(), firstNames: new Set(), rows: [] });
  }
  const linked = new Map<string, string>();
  for (const l of existingLinks) linked.set(rowKey(l), `e:${l.contactId}`);

  // ------------------------------------------- drop exact duplicates
  const seen = new Map<string, string>();
  const unique: NormRow[] = [];
  for (const r of rows) {
    const k = rowKey(r);
    if (seen.has(k)) {
      if (seen.get(k) === r.fingerprint) counts.exact_duplicates_dropped++;
      else counts.conflicting_duplicate_ids++; // same id, different content: keep the first
      continue;
    }
    seen.set(k, r.fingerprint);
    unique.push(r);
  }

  const pending: NormRow[] = [];
  for (const r of unique) {
    const ck = linked.get(rowKey(r));
    if (ck && contacts.has(ck)) {
      attach(ck, r);
      indexNameCity(ck, r);
      counts.already_linked_skipped++;
    } else pending.push(r);
  }
  counts.rows_to_resolve = pending.length;

  const links: PlannedLink[] = [];
  const merges: PlannedMerge[] = [];
  const reviews: PlannedReview[] = [];
  const done = new Set<string>();
  const link = (key: string, r: NormRow, pass: PlannedLink["pass"], method: string,
    score: number, flagged = false) => {
    links.push({ contactKey: key, row: r, pass, method, score, flagged });
    attach(key, r);
    done.add(rowKey(r));
  };

  // ------------------------------------------------- pass 1: email
  for (const r of pending.filter((x) => x.email)) {
    let key = emailIdx.get(r.email!);
    if (key) key = golden(key);
    else { key = newContact(); counts.pass1_new_contacts++; }
    link(key, r, 1, "email_exact", 1.0);
    counts.pass1_email_rows++;
  }
  for (const l of links) indexNameCity(l.contactKey, l.row);

  // -------------------------------------- pass 2: phone, no email
  const deferred: NormRow[] = [];
  for (const r of pending.filter((x) => !x.email && x.phone && !done.has(rowKey(x)))) {
    const cands = goldenSet(phoneIdx.get(r.phone!));
    if (cands.size === 1) {
      link([...cands][0], r, 2, "phone_exact", 0.95);
      counts.pass2_phone_rows++;
    } else if (cands.size > 1) deferred.push(r);
  }

  // ------------- pass 3: same phone, different emails (contact level)
  const touchedPhones = new Set(pending.map((r) => r.phone).filter(Boolean) as string[]);
  for (const phone of touchedPhones) {
    const group = [...goldenSet(phoneIdx.get(phone))]
      .map((k) => contacts.get(k)!)
      .filter((c) => c.emails.size > 0)
      .sort((a, b) => (a.isNew === b.isNew ? a.order - b.order : a.isNew ? 1 : -1));
    if (group.length < 2) continue;
    // cluster contacts whose first names agree
    const clusters: C[][] = [];
    for (const c of group) {
      const home = clusters.find((cl) =>
        c.firstNames.size > 0 && cl.some((o) => [...c.firstNames].some((f) => o.firstNames.has(f))));
      if (home) home.push(c); else clusters.push([c]);
    }
    for (const cl of clusters) {
      const [winner, ...losers] = cl;
      for (const loser of losers) {
        loser.mergedInto = winner.key;
        merges.push({ winnerKey: winner.key, loserKey: loser.key, pass: 3,
          reason: "same_phone_different_email_same_first_name", score: 0.8 });
        counts.pass3_contacts_merged++;
        counts.pass3_rows_moved_by_merge += loser.rows.length;
        for (const r of loser.rows) attach(winner.key, r);
      }
    }
    for (const other of clusters.slice(1)) {
      reviews.push({ pass: 3, reason: "same_phone_different_first_name", source: null, rowId: null,
        provisionalKey: other[0].key, candidateKey: clusters[0][0].key });
      counts.pass3_shared_phone_sent_to_review++;
    }
  }
  const stillAmbiguous = new Map<string, Set<string>>();
  for (const r of deferred) {
    const cands = goldenSet(phoneIdx.get(r.phone!));
    if (cands.size === 1) {
      link([...cands][0], r, 3, "phone_exact_after_merge", 0.8, true);
      counts.pass3_rows_linked_after_merge++;
    } else stillAmbiguous.set(rowKey(r), cands);
  }

  // --------------- pass 4 (review) and pass 5 (own contact), by group
  const rest = pending.filter((r) => !done.has(rowKey(r)));
  const groups = new Map<string, NormRow[]>();
  for (const r of rest) {
    const g = r.phone ? `phone:${r.phone}` : `row:${rowKey(r)}`;
    if (!groups.has(g)) groups.set(g, []);
    groups.get(g)!.push(r);
  }
  for (const [g, grp] of groups) {
    const cands = new Set<string>();
    const reasons = new Map<string, string>();
    for (const r of grp) {
      for (const k of stillAmbiguous.get(rowKey(r)) ?? []) { cands.add(k); reasons.set(k, "phone_matches_several_contacts"); }
      const n = fullName(r.nameNorm);
      if (n && r.cityNorm) {
        for (const k of goldenSet(nameCityIdx.get(`${n}|${r.cityNorm}`))) {
          cands.add(k); if (!reasons.has(k)) reasons.set(k, "same_name_and_city");
        }
      }
    }
    const key = newContact();
    if (cands.size > 0) {
      counts.pass4_provisional_contacts++;
      for (const r of grp) {
        link(key, r, 4, "provisional_pending_review", 0.5, true);
        counts.pass4_rows_queued_for_review++;
        for (const c of cands) {
          reviews.push({ pass: 4, reason: reasons.get(c)!, source: r.source, rowId: r.rowId,
            provisionalKey: key, candidateKey: c });
        }
      }
    } else {
      counts.pass5_new_contacts++;
      for (const r of grp) {
        link(key, r, 5, g.startsWith("phone:") ? "new_contact_by_phone" : "new_contact_no_identifier", 1.0);
        counts.pass5_rows_new_contact++;
      }
    }
  }

  // ------------------------------- golden record for new contacts
  const newContacts: PlannedContact[] = [];
  for (const c of contacts.values()) {
    if (!c.isNew) continue;
    const own = links.filter((l) => l.contactKey === c.key).map((l) => l.row);
    const all = [...c.rows].sort((a, b) => (a.occurredAt ?? "").localeCompare(b.occurredAt ?? ""));
    const latest = <T>(f: (r: NormRow) => T | null) =>
      [...all].reverse().map(f).find((v) => v != null) ?? null;
    const mixed = [...all].reverse().map((r) => r.display)
      .find((d) => d && d !== d.toUpperCase() && d.includes(" "));
    const display = mixed ?? latest((r) => r.display);
    const [first, ...last] = (display ?? "").split(" ");
    newContacts.push({
      key: c.key,
      email: own.find((r) => r.email)?.email ?? null,
      phone: latest((r) => r.phone),
      firstName: first || null,
      lastName: last.join(" ") || null,
      display,
      city: latest((r) => r.city),
    });
  }
  counts.rows_without_parseable_date = links.filter((l) => !l.row.occurredAt).length;

  return { newContacts, links, merges, reviews, counts };
}
