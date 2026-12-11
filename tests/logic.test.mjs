import { test } from "node:test";
import assert from "node:assert/strict";
import * as L from "../src/lib/logic.js";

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

test("lookupBatch: unknown 4-digit batch returns guidance branch", () => {
  const r = L.lookupBatch("7000");
  assert.equal(r.found, false);
  assert.equal(r.status, "not-listed");
  assert.match(r.headline, /not in the 4 Dec/);
});

test("lookupBatch: strict format — letters and wrong lengths are errors, not results", () => {
  assert.equal(L.lookupBatch(" 7291 ").batch, "7291");
  assert.equal(L.lookupBatch("72 91").batch, "7291");
  assert.ok(L.lookupBatch("7291abc").error);
  assert.ok(L.lookupBatch("123").error);
  assert.ok(L.lookupBatch("12345").error);
  assert.ok(L.lookupBatch("").error);
});

test("checkScam: catches the documented KSh 500 fast-track scam", () => {
  const r = L.checkScam("Dear student, pay KSh 500 to fast track your HELB funds. Send to paybill 123456 today only!");
  assert.equal(r.verdict, "likely-scam");
  assert.ok(r.hits.some((h) => h.id === "pay-to-expedite"));
  assert.ok(r.hits.some((h) => h.id === "paybill-request"));
});

test("checkScam regression: pay 500 to unlock (amount-first, no currency token)", () => {
  const r = L.checkScam("HELB loan: pay 500 to unlock your account");
  assert.notEqual(r.verdict, "no-signals");
  assert.ok(r.hits.some((h) => h.id === "pay-to-expedite" || h.id === "pay-to-verify"));
});

test("checkScam regression: Sheng lipia 500 bob haraka", () => {
  const r = L.checkScam("Lipia 500 bob kwa haraka upewe loan");
  assert.ok(r.hits.some((h) => h.id === "pay-to-expedite"), JSON.stringify(r.hits));
});

test("checkScam regression: legitimate funding-period expiry is NOT flagged", () => {
  const r = L.checkScam("Your approved funding period expires this month. Check portal.");
  assert.equal(r.verdict, "no-signals");
  assert.match(r.headline, /does not prove/i);
});

test("checkScam: clean official-style text passes with caveat", () => {
  const r = L.checkScam("HELB: Your loan report is available on the portal. All services are free. Dial *642# for updates.");
  assert.equal(r.verdict, "no-signals");
  assert.match(r.headline, /check the official/i);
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

test("buildAppealLetter: newlines in fields cannot forge extra paragraphs", () => {
  const letter = L.buildAppealLetter({ name: "Amina\nI hereby resign", regNumber: "R1", institution: "X", batch: "7291" });
  assert.ok(!letter.includes("Amina\nI hereby resign"));
  assert.match(letter, /Amina I hereby resign/);
});

test("license keys: minted keys validate, tampered keys fail (Node mint only)", () => {
  assert.equal(typeof L.mintLicenseKey, "function");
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

test("checkScam regression 2: KSh 1,000 verification fee via paybill is not cleared", () => {
  const r = L.checkScam("Pay KSh 1,000 verification fee via paybill 123456 to unlock your HELB loan");
  assert.notEqual(r.verdict, "no-signals");
  assert.ok(r.hits.length >= 2, JSON.stringify(r.hits));
});

test("calculator: grace ends show both disputed figures", () => {
  const g = L.graceEnds("2026-06");
  assert.equal(g.bill12, "Jun 2027");
  assert.equal(g.signed24, "Jun 2028");
  assert.equal(L.graceEnds(""), null);
  assert.equal(L.addMonthsLabel("2026-12", 1), "Jan 2027");
});

test("calculator: deduction caps at 15% and 25%, allowances variant", () => {
  const c = L.deductionCaps(100000, 20000);
  assert.equal(c.cap15Gross, 15000);
  assert.equal(c.cap15WithAllowances, 18000);
  assert.equal(c.cap25Gross, 25000);
  assert.equal(L.deductionCaps(0, 0).cap15Gross, 0);
});

test("calculator: months to clear and interest", () => {
  assert.equal(L.monthsToClear(300000, 15000), 20);
  assert.equal(L.monthsToClear(300000, 0), null);
  assert.equal(L.annualInterest(200000, 4), 8000);
});

test("calculator: report contains both grace dates, caps, dispute warning, disclaimer", () => {
  const report = L.buildTefaReport({
    completionMonth: "2026-06", balance: 300000, grossMonthly: 100000,
    allowancesMonthly: 20000, generatedDate: "11 Dec 2026"
  });
  assert.match(report, /Jun 2028/);
  assert.match(report, /Jun 2027/);
  assert.match(report, /KSh 15,000|15,000/);
  assert.match(report, /Not HELB, TEFA or financial advice/);
  assert.match(report, /HELB is free/);
});

test("delay reasons: two HELB-named causes grouped separately from student-reported check", () => {
  const named = L.DELAY_REASONS.filter((r) => r.group === "named").map((r) => r.code);
  const other = L.DELAY_REASONS.filter((r) => r.group === "other").map((r) => r.code);
  assert.deepEqual(named.sort(), ["enrolment-unconfirmed", "funding-period-expired"]);
  assert.deepEqual(other, ["released-not-received"]);
});

test("calculator consistency: free screen and paid report share monthsBaseFor (20 months case)", () => {
  const caps = L.deductionCaps(100000, 20000);
  assert.equal(L.monthsBaseFor(caps, "yes"), 15000);
  assert.equal(L.monthsBaseFor(caps, "no"), 15000); // salary present wins regardless of status flag
  assert.equal(L.monthsBaseFor(L.deductionCaps(0, 20000), "no"), 0);
  assert.equal(L.monthsBaseFor(L.deductionCaps(0, 20000), "self"), 3000);
  const report = L.buildTefaReport({ completionMonth: "2026-06", balance: 300000, grossMonthly: 100000, allowancesMonthly: 20000, employed: "yes", generatedDate: "11 Dec 2026" });
  assert.match(report, /about 20 months/);
});

test("decodeMessage: funding period and enrolment errors explained", () => {
  const a = L.decodeMessage("Your approved funding period has expired");
  assert.ok(a.some((h) => h.id === "funding-period-ended"), JSON.stringify(a));
  const b = L.decodeMessage("Enrolment not confirmed by institution");
  assert.ok(b.some((h) => h.id === "enrolment-not-confirmed"), JSON.stringify(b));
});

test("decodeMessage: no batch, wrong amount, clean text", () => {
  assert.ok(L.decodeMessage("Batch not yet assigned, disbursement pending").some((h) => h.id === "no-batch-yet"));
  assert.ok(L.decodeMessage("Loan report amount looks wrong: KES 0").some((h) => h.id === "amount-looks-wrong"));
  assert.deepEqual(L.decodeMessage("Hello, see you at the meeting tomorrow"), []);
  assert.deepEqual(L.decodeMessage(""), []);
});

test("checklists: every situation has plain starter items", () => {
  for (const key of ["first_university", "first_tvet", "continuing", "appeal"]) {
    const list = L.checklistFor(key);
    assert.ok(list && list.items.length >= 4, key);
    assert.ok(list.items.every((i) => i.length > 3 && !i.includes("—")), key);
  }
  assert.equal(L.checklistFor("nope"), null);
});

test("googleCalendarUrl: all-day template link, exclusive end, encoding, bad dates", () => {
  const url = L.googleCalendarUrl({ title: "Pay fees, finance office", date: "2027-01-11" });
  assert.ok(url.startsWith("https://calendar.google.com/calendar/render?action=TEMPLATE&"));
  assert.match(url, /dates=20270111\/20270112/);
  assert.match(url, /text=Pay%20fees%2C%20finance%20office/);
  const rollover = L.googleCalendarUrl({ title: "Exam", date: "2027-01-31" });
  assert.match(rollover, /dates=20270131\/20270201/);
  assert.equal(L.googleCalendarUrl({ title: "X", date: "soon" }), "");
  assert.equal(L.googleCalendarUrl(null), "");
});


test("decodeMessage: inactive, first-time, household and repayment entries", () => {
  assert.ok(L.decodeMessage("You are no longer actively enrolled").some((h) => h.id === "inactive-status"));
  assert.ok(L.decodeMessage("Do I apply again for semester 2?").some((h) => h.id === "first-time-vs-continuing"));
  assert.ok(L.decodeMessage("Mbona dashboard inaonyesha household fee?").some((h) => h.id === "household-amount"));
  assert.ok(L.decodeMessage("HELB started deducting before I finished campus, will I be on CRB?").some((h) => h.id === "repayment-and-crb"));
});

test("checklists: exam clearance list exists", () => {
  const list = L.checklistFor("exam_lock");
  assert.ok(list && list.items.length >= 4);
  assert.match(list.items.join(" "), /nominal roll/i);
});

test("decodeMessage negatives: loose phrasings do not over-fire", () => {
  assert.ok(!L.decodeMessage("Your loan has been finalised").some((h) => h.id === "inactive-status"));
  assert.ok(!L.decodeMessage("Dashboard shows batch pending disbursement").some((h) => h.id === "household-amount"));
  assert.ok(!L.decodeMessage("late payment penalty").some((h) => h.id === "repayment-and-crb"));
  assert.ok(!L.decodeMessage("Semester 2 fee balance is KES 40,000").some((h) => h.id === "first-time-vs-continuing"));
  // intended hits still work after tightening
  assert.ok(L.decodeMessage("finalising student confirmation needed").some((h) => h.id === "inactive-status"));
});
