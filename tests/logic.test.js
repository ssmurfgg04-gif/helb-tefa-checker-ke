const { test } = require("node:test");
const assert = require("node:assert/strict");
const L = require("../logic.js");

test("lookupBatch: known disbursed batch", () => {
  const r = L.lookupBatch("7291");
  assert.equal(r.found, true);
  assert.equal(r.status, "disbursed");
  assert.equal(r.asAt, "4 Dec 2026");
});

test("lookupBatch: disputed batch is flagged, not asserted", () => {
  for (const b of ["7286", "7289"]) {
    const r = L.lookupBatch(b);
    assert.equal(r.found, true);
    assert.equal(r.status, "disputed");
    assert.match(r.note, /verify/i);
  }
});

test("lookupBatch: unknown batch returns guidance branch", () => {
  const r = L.lookupBatch("7000");
  assert.equal(r.found, false);
  assert.equal(r.status, "not-listed");
  assert.match(r.headline, /not in the 4 Dec/);
});

test("lookupBatch: normalizes spaces and rejects junk", () => {
  assert.equal(L.lookupBatch(" 7291 ").batch, "7291");
  assert.equal(L.lookupBatch("").error.length > 0, true);
  assert.equal(L.lookupBatch("ab").found, false);
});

test("checkScam: catches the documented KSh 500 fast-track scam", () => {
  const r = L.checkScam("Dear student, pay KSh 500 to fast track your HELB funds. Send to paybill 123456 today only!");
  assert.equal(r.verdict, "likely-scam");
  assert.ok(r.hits.some((h) => h.id === "pay-to-expedite"));
  assert.ok(r.hits.some((h) => h.id === "paybill-request"));
});

test("checkScam: clean official-style text passes with caveat", () => {
  const r = L.checkScam("HELB: Your loan report is available on the portal. All services are free. Dial *642# for updates.");
  assert.equal(r.verdict, "no-signals");
  assert.match(r.headline, /verify on the official/i);
});

test("checkScam: empty input", () => {
  assert.equal(L.checkScam("  ").verdict, "empty");
});

test("tefaBranch: all personas resolve, unknown returns null", () => {
  for (const k of ["continuing", "new", "graduate", "tvet"]) {
    assert.ok(L.tefaBranch(k).points.length >= 3, k);
  }
  assert.equal(L.tefaBranch("nope"), null);
  assert.match(L.tefaBranch("graduate").points.join(" "), /25%/);
  assert.match(L.tefaBranch("graduate").points.join(" "), /15%/);
});

test("buildAppealLetter: includes identity, batch and free-services line", () => {
  const letter = L.buildAppealLetter({
    name: "Amina Otieno", regNumber: "SCI/2023/001", institution: "Chuka University",
    batch: "7291", phone: "0712000000", email: "amina@example.com", date: "11 Dec 2026"
  });
  assert.match(letter, /AMINA OTIENO \(SCI\/2023\/001\)/);
  assert.match(letter, /7291/);
  assert.match(letter, /services are free/);
  assert.match(letter, /funding period is still active/);
});

test("license keys: minted keys validate, tampered keys fail", () => {
  const key = L.mintLicenseKey("buyer-amina-2026");
  assert.equal(L.validateLicenseKey(key), true);
  assert.equal(L.validateLicenseKey(key.toLowerCase()), true);
  const tampered = key.slice(0, -1) + (key.endsWith("0") ? "1" : "0");
  assert.equal(L.validateLicenseKey(tampered), false);
  assert.equal(L.validateLicenseKey("KEF-XXXXXX-XXXXXX"), false);
  assert.equal(L.validateLicenseKey("random"), false);
});

test("formatKes groups thousands", () => {
  assert.equal(L.formatKes(499), "KSh 499");
  assert.equal(L.formatKes(86700000000), "KSh 86,700,000,000");
});

test("delay reasons cover the two HELB-stated causes", () => {
  const codes = L.DELAY_REASONS.map((r) => r.code);
  assert.ok(codes.includes("funding-period-expired"));
  assert.ok(codes.includes("enrolment-unconfirmed"));
});
