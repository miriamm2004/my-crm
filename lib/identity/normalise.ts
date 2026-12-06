// Normalisation: raw value in, clean comparable value out.
// Every function is pure and returns null when the input is unusable.
// Nothing is ever "corrected" by guessing: if we cannot parse it, it is null,
// and the nulls are counted as findings.

/** Trim + lowercase. No Gmail dot/+tag stripping: on most domains dots matter,
 *  and removing them would be a guess. Requires something@domain.tld. */
export function normaliseEmail(raw: string | null | undefined): string | null {
  if (raw == null) return null;
  const e = raw.trim().toLowerCase();
  if (e === "") return null;
  if (!/^[^\s@]+@[^\s@]+\.[a-z]{2,}$/.test(e)) return null;
  return e;
}

/** Spanish mobiles/landlines to +34XXXXXXXXX. Accepts spaces, dashes, dots,
 *  brackets and the prefixes +34 / 0034 / 34. Anything else -> null. */
export function normalisePhone(raw: string | null | undefined): string | null {
  if (raw == null) return null;
  const trimmed = raw.trim();
  if (trimmed === "") return null;
  if (/[a-z]/i.test(trimmed)) return null; // letters: not a phone
  let d = trimmed.replace(/[\s\-().]/g, "");
  if (d.startsWith("+34")) d = d.slice(3);
  else if (d.startsWith("0034")) d = d.slice(4);
  else if (d.length === 11 && d.startsWith("34")) d = d.slice(2);
  if (!/^[6789]\d{8}$/.test(d)) return null;
  return "+34" + d;
}

/** For comparison only: trim, collapse spaces, lowercase, strip accents.
 *  Returns null if the field holds digits (e.g. a phone typed in the name). */
export function normaliseName(raw: string | null | undefined): string | null {
  if (raw == null) return null;
  const s = raw.trim().replace(/\s+/g, " ");
  if (s === "" || /\d/.test(s) || !/\p{L}/u.test(s)) return null;
  return s
    .normalize("NFD")
    .replace(/[̀-ͯ]/g, "")
    .toLowerCase();
}

/** For display: trim and collapse spaces, keep accents. ALL CAPS or all lower
 *  becomes Title Case so screens read well. Null if not a name. */
export function displayName(raw: string | null | undefined): string | null {
  if (normaliseName(raw) == null) return null;
  const s = raw!.trim().replace(/\s+/g, " ");
  if (s === s.toUpperCase() || s === s.toLowerCase()) {
    return s
      .toLowerCase()
      .split(" ")
      .map((w) => w.charAt(0).toUpperCase() + w.slice(1))
      .join(" ");
  }
  return s;
}

/** Parses yyyy-mm-dd, dd/mm/yyyy and yyyy-mm-ddTHH:MM[:SS] into an ISO
 *  timestamp string (UTC). Rejects impossible dates such as 31/02/2025. */
export function parseDate(raw: string | null | undefined): string | null {
  if (raw == null) return null;
  const s = raw.trim();
  let y: number, m: number, d: number, hh = 0, mm = 0, ss = 0;
  let match = s.match(/^(\d{4})-(\d{2})-(\d{2})(?:[T ](\d{2}):(\d{2})(?::(\d{2}))?)?$/);
  if (match) {
    [y, m, d] = [Number(match[1]), Number(match[2]), Number(match[3])];
    if (match[4]) [hh, mm, ss] = [Number(match[4]), Number(match[5]), Number(match[6] ?? 0)];
  } else {
    match = s.match(/^(\d{2})\/(\d{2})\/(\d{4})$/);
    if (!match) return null;
    [d, m, y] = [Number(match[1]), Number(match[2]), Number(match[3])];
  }
  const dt = new Date(Date.UTC(y, m - 1, d, hh, mm, ss));
  if (dt.getUTCFullYear() !== y || dt.getUTCMonth() !== m - 1 || dt.getUTCDate() !== d) return null;
  if (hh > 23 || mm > 59 || ss > 59) return null;
  return dt.toISOString();
}

/** Opt-in fields arrive as yes/Y/1/true/sí or no/N/0/false. Empty or anything
 *  else is null = unknown, which the CRM treats as NO consent. */
export function parseOptIn(raw: string | null | undefined): boolean | null {
  if (raw == null) return null;
  const s = raw.trim().toLowerCase();
  if (["yes", "y", "1", "true", "si", "sí"].includes(s)) return true;
  if (["no", "n", "0", "false"].includes(s)) return false;
  return null;
}

/** "24.90" or "24,90" -> 24.9. Anything else -> null. */
export function parseAmount(raw: string | null | undefined): number | null {
  if (raw == null) return null;
  const s = raw.trim().replace(",", ".");
  if (!/^\d+(\.\d{1,2})?$/.test(s)) return null;
  return Number(s);
}

/** City for comparison: same treatment as names. */
export function normaliseCity(raw: string | null | undefined): string | null {
  return normaliseName(raw);
}
