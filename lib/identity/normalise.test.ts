// Run with: npm run test
import { test } from "node:test";
import assert from "node:assert/strict";
import {
  normaliseEmail, normalisePhone, normaliseName, displayName,
  parseDate, parseOptIn, parseAmount,
} from "./normalise";

test("email: trims and lowercases", () => {
  assert.equal(normaliseEmail("  Ana.Lopez@Example.COM  "), "ana.lopez@example.com");
});
test("email: rejects missing domain ending instead of guessing", () => {
  assert.equal(normaliseEmail("ana.lopez@example"), null);
});
test("email: empty and null are null", () => {
  assert.equal(normaliseEmail(""), null);
  assert.equal(normaliseEmail("   "), null);
  assert.equal(normaliseEmail(null), null);
});
test("email: keeps dots (no Gmail-style stripping)", () => {
  assert.notEqual(normaliseEmail("a.b@example.com"), normaliseEmail("ab@example.com"));
});

test("phone: all Spanish formats give the same value", () => {
  const want = "+34612345678";
  for (const raw of ["612345678", "+34 612 345 678", "612-345-678", "0034612345678",
    "(+34) 612 34 56 78", "612 34 56 78", "34612345678"]) {
    assert.equal(normalisePhone(raw), want, raw);
  }
});
test("phone: too short / letters / empty -> null", () => {
  assert.equal(normalisePhone("61234567"), null);
  assert.equal(normalisePhone("call me"), null);
  assert.equal(normalisePhone(""), null);
});
test("phone: foreign number is not forced into +34", () => {
  assert.equal(normalisePhone("+44 7700 900123"), null);
});

test("name: case, accents and spaces do not matter for comparison", () => {
  assert.equal(normaliseName("MARÍA LÓPEZ"), "maria lopez");
  assert.equal(normaliseName("  María   López "), "maria lopez");
  assert.equal(normaliseName("maria lopez"), "maria lopez");
});
test("name: a phone typed into the name field is null, not a name", () => {
  assert.equal(normaliseName("+34 612 345 678"), null);
  assert.equal(normaliseName("612345678"), null);
});
test("displayName: title-cases shouting, keeps accents", () => {
  assert.equal(displayName("MARÍA  LÓPEZ"), "María López");
  assert.equal(displayName("Ana de la Fuente"), "Ana de la Fuente");
});

test("dates: both formats give the same day", () => {
  assert.equal(parseDate("2025-03-08"), parseDate("08/03/2025"));
  assert.equal(parseDate("2025-03-08"), "2025-03-08T00:00:00.000Z");
});
test("dates: ISO timestamp keeps the time", () => {
  assert.equal(parseDate("2026-01-09T11:14:00"), "2026-01-09T11:14:00.000Z");
});
test("dates: impossible or ambiguous dates are null", () => {
  assert.equal(parseDate("31/02/2025"), null);
  assert.equal(parseDate("2025/03/08"), null);
  assert.equal(parseDate("8/3/25"), null);
  assert.equal(parseDate(""), null);
});

test("opt-in: many spellings, empty is unknown", () => {
  for (const y of ["yes", "Y", "1", "true", "Yes"]) assert.equal(parseOptIn(y), true, y);
  for (const n of ["no", "N", "0", "false"]) assert.equal(parseOptIn(n), false, n);
  assert.equal(parseOptIn(""), null);
  assert.equal(parseOptIn("maybe"), null);
});

test("amount: dot or comma decimals, junk is null", () => {
  assert.equal(parseAmount("24.90"), 24.9);
  assert.equal(parseAmount("24,90"), 24.9);
  assert.equal(parseAmount("24.90€"), null);
});
