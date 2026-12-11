/* Core logic for the HELB Batch + TEFA Transition Checker (Kenya).
 * Pure functions, shared by the browser app (app.js) and Node tests.
 * No network calls: everything runs locally in the user's browser.
 *
 * Sources (checked 11 Dec 2026):
 * - Citizen Digital, 8 Dec 2026: HELB warns against KSh 500 "fast track" SMS scam;
 *   all HELB verification/disbursement services are entirely free.
 * - The Kenya Times, 1 Dec 2026: HELB deficit KSh 86.7bn, 380,000+ students
 *   without expected 2026/27 loans; TUK fees ultimatum 4 Dec for 11-23 Jan exams.
 * - allAfrica, 9 Dec 2026: TEFA Act signed; succeeds HELB, Universities Fund
 *   Board and TVET Funding Board; interest capped at 4%/yr; grace extended
 *   to 24 months; employer deductions capped at 15%.
 * - People Daily, 5 Dec 2026 (Bill stage): Clause 49(4) reported a 25%
 *   salary-deduction cap and a 1-year grace period. These figures CONFLICT
 *   with the signed-Act summaries and are shown side-by-side in the UI
 *   until TEFA regulations are gazetted.
 * - HELB (10 Dec 2026, via StreamlineFeed): delays linked to expired approved
 *   funding periods and unconfirmed institutional enrolment; nine batches
 *   reported processed/disbursed as at 4 Dec: 7215, 7259, 7286, 7288,
 *   7290-7294. Secondary reports disagree on one batch (7286 vs 7289),
 *   which the checker flags explicitly.
 */
(function (root, factory) {
  var api = factory();
  if (typeof module !== "undefined" && module.exports) module.exports = api;
  root.HelbLogic = api;
})(typeof self !== "undefined" ? self : this, function () {
  "use strict";

  var CONFIG = {
    // TODO(owner): paste your Lemon Squeezy / Paystack checkout URL here.
    // Until then the Buy button shows the waitlist dialog instead of a dead link.
    checkoutUrl: "",
    priceKes: 499,
    packName: "Comrade Funding Pack",
    freeBatchLimitNote:
      "Batch information is free forever. The paid pack adds printable appeal letters, checklists and the exam-risk pack."
  };

  // Batches reported processed/disbursed as at 4 Dec 2026.
  // status: "disbursed" = listed in secondary reports; disputed batches flagged.
  var BATCHES = {
    "7215": { status: "disbursed", asAt: "4 Dec 2026" },
    "7259": { status: "disbursed", asAt: "4 Dec 2026" },
    "7286": { status: "disputed", asAt: "4 Dec 2026", note: "Some reports list 7289 instead of 7286. Treat both as unconfirmed and verify on the portal." },
    "7288": { status: "disbursed", asAt: "4 Dec 2026" },
    "7289": { status: "disputed", asAt: "4 Dec 2026", note: "Some reports list 7289 instead of 7286. Treat both as unconfirmed and verify on the portal." },
    "7290": { status: "disbursed", asAt: "4 Dec 2026" },
    "7291": { status: "disbursed", asAt: "4 Dec 2026" },
    "7292": { status: "disbursed", asAt: "4 Dec 2026" },
    "7293": { status: "disbursed", asAt: "4 Dec 2026" },
    "7294": { status: "disbursed", asAt: "4 Dec 2026" }
  };

  var DELAY_REASONS = [
    {
      code: "funding-period-expired",
      title: "Your approved funding period may have expired",
      body: "HELB said on 10 Dec 2026 that some delays come from approved funding periods that have expired or been completed. If you are past your approved duration, funds are not released until your status is regularised."
    },
    {
      code: "enrolment-unconfirmed",
      title: "Your institution may not have confirmed your enrolment",
      body: "HELB also cited unconfirmed institutional enrolment. When a batch is silent, the highest-value step is asking your institution's finance/registrar office to confirm that your enrolment was submitted and accepted."
    },
    {
      code: "released-not-received",
      title: "Released does not always mean received",
      body: "Check your HELB portal loan report and dial *642# before assuming payment failed. If the portal shows paid but your bank/M-Pesa has nothing after the institution's normal clearing window, take a screenshot to the finance office."
    }
  ];

  function normalizeBatch(input) {
    var digits = String(input == null ? "" : input).replace(/\D/g, "");
    return digits;
  }

  function lookupBatch(input) {
    var batch = normalizeBatch(input);
    if (!batch) {
      return { batch: "", found: false, error: "Enter a batch number (digits only, e.g. 7291)." };
    }
    if (batch.length < 3 || batch.length > 6) {
      return { batch: batch, found: false, error: "That does not look like a HELB batch number. Check your portal loan report and try again." };
    }
    var hit = BATCHES[batch];
    if (hit) {
      return {
        batch: batch,
        found: true,
        status: hit.status,
        asAt: hit.asAt,
        note: hit.note || "",
        headline:
          hit.status === "disputed"
            ? "Batch " + batch + " is disputed in reports — verify before you rely on it"
            : "Batch " + batch + " was listed as processed/disbursed as at " + hit.asAt
      };
    }
    return {
      batch: batch,
      found: false,
      status: "not-listed",
      headline: "Batch " + batch + " is not in the 4 Dec disbursement list we can verify"
    };
  }

  // Rule-based SMS scam screen. The pasted text never leaves the browser.
  var SCAM_RULES = [
    {
      id: "pay-to-expedite",
      pattern: /(pay|send|deposit|tuma|lipia)[^\n.]{0,60}(ksh|kes|sh)\s?500|ksh\s?500[^\n.]{0,60}(expedite|fast|hurry|release|unlock|process)/i,
      label: "Asks for KSh 500 to release/fast-track funds",
      advice: "HELB states all verification and disbursement services are entirely free (Citizen, 8 Dec 2026). Do not pay."
    },
    {
      id: "pay-to-verify",
      pattern: /(pay|send)[^\n.]{0,60}(verify|verification|confirm)[^\n.]{0,60}(helb|loan|account)/i,
      label: "Asks you to pay for 'verification'",
      advice: "HELB never charges for verification. Treat any pay-to-verify message as a scam."
    },
    {
      id: "paybill-request",
      pattern: /(paybill|till number|account number)[^\n.]{0,80}(\d{5,})/i,
      label: "Directs payment to a paybill/till number",
      advice: "HELB does not collect fees through paybill messages from unknown senders. Stop and verify on the official portal first."
    },
    {
      id: "urgency",
      pattern: /(expire|haraka|last chance|act now|within \d+ hours?|today only|deadline.*now)/i,
      label: "Uses urgency pressure",
      advice: "Scams rush you so you do not think. Screenshot the message and check with HELB through official channels before doing anything."
    },
    {
      id: "unofficial-sender-hint",
      pattern: /(from|sender)[^\n.]{0,30}(unknown|unrecognised|unrecognized|\d{9,})/i,
      label: "Sender looks unofficial",
      advice: "The December scam used unrecognised numbers. Ignore unsolicited HELB payment requests and report the sender."
    }
  ];

  function checkScam(text) {
    var message = String(text == null ? "" : text);
    if (!message.trim()) {
      return { verdict: "empty", score: 0, hits: [], headline: "Paste the message first — nothing has been checked yet." };
    }
    var hits = [];
    SCAM_RULES.forEach(function (rule) {
      if (rule.pattern.test(message)) {
        hits.push({ id: rule.id, label: rule.label, advice: rule.advice });
      }
    });
    var verdict = hits.length === 0 ? "no-signals" : hits.length === 1 ? "suspicious" : "likely-scam";
    return {
      verdict: verdict,
      score: hits.length,
      hits: hits,
      headline:
        verdict === "likely-scam"
          ? "This message matches multiple HELB scam patterns — do not pay."
          : verdict === "suspicious"
            ? "This message matches a known HELB scam pattern — verify before acting."
            : "No known December-scam patterns found in this text. Still verify on the official HELB portal — this checker only knows the documented patterns."
    };
  }

  var TEFA_BRANCHES = {
    continuing: {
      title: "Continuing student",
      points: [
        "Your existing HELB loan is not cancelled. TEFA takes over outstanding HELB balances and recovery.",
        "You generally do not reapply for second-semester funding mid-stream; disbursement still depends on confirmed enrolment and an active approved funding period.",
        "If your batch is silent, work the delay checklist below before assuming TEFA changes anything for you this semester."
      ]
    },
    new: {
      title: "New entrant (2026/27)",
      points: [
        "New university/TVET funding now runs through the TEFA framework signed into law on 9 Dec 2026, replacing HELB, the Universities Fund and the TVET Funding Board.",
        "Placement into public tertiary institutions still runs through KUCCPS.",
        "The KSh 86.7bn HELB deficit (380,000+ students) shows why approvals are not the same as disbursement — keep your enrolment confirmation and loan reports saved."
      ]
    },
    graduate: {
      title: "Graduate / in repayment",
      points: [
        "Interest is capped at 4% per year under the signed TEFA summaries.",
        "Signed-Act summaries report a 24-month grace period and employer deductions capped at 15% of salary. Bill-stage reporting (5 Dec) said 1 year and 25%. TEFA regulations have not been gazetted yet, so treat the higher figure as your planning worst case until the regulations publish.",
        "Your old HELB debt is not cancelled; TEFA succeeds HELB for recovery."
      ]
    },
    tvet: {
      title: "TVET student",
      points: [
        "The TVET Funding Board is succeeded by TEFA under the 9 Dec 2026 signing.",
        "Keep your institution's enrolment confirmation current — unconfirmed enrolment is a named cause of disbursement delays.",
        "For TVET-specific deadlines, your institution's finance office notice beats national summaries every time."
      ]
    }
  };

  function tefaBranch(key) {
    return TEFA_BRANCHES[key] || null;
  }

  function buildAppealLetter(fields) {
    var f = fields || {};
    function clean(v, fallback) {
      var s = String(v == null ? "" : v).trim();
      return s ? s : fallback;
    }
    var name = clean(f.name, "[Your full name]");
    var reg = clean(f.regNumber, "[Registration number]");
    var institution = clean(f.institution, "[Your institution]");
    var batch = clean(f.batch, "[Batch number]");
    var issue = clean(f.issue, "my disbursement remains pending and no reason has been shown on my loan report");
    var lines = [
      clean(f.date, "[Date]"),
      "",
      "The Loans Manager",
      "Higher Education Loans Board (HELB)",
      "Nairobi, Kenya",
      "",
      "RE: REQUEST FOR CLARIFICATION AND REGULARISATION OF DISBURSEMENT — " + name.toUpperCase() + " (" + reg + ")",
      "",
      "Dear Sir/Madam,",
      "",
      "I am " + name + ", registration number " + reg + ", a student at " + institution + ".",
      "My loan batch is " + batch + ". The issue I am writing about is that " + issue + ".",
      "",
      "Kindly confirm in writing:",
      "1. Whether my approved funding period is still active;",
      "2. Whether my institution has confirmed my enrolment for this semester;",
      "3. The expected disbursement date, or the exact requirement I must meet first.",
      "",
      "I have attached copies of my loan report and any enrolment confirmation issued by my institution. I have not paid any fee for this clarification, as I understand HELB services are free.",
      "",
      "Thank you for your assistance.",
      "",
      "Yours faithfully,",
      name,
      reg + " · " + institution,
      clean(f.phone, "[Phone number]"),
      clean(f.email, "[Email address]")
    ];
    return lines.join("\n");
  }

  function formatKes(n) {
    var v = Math.round(Number(n) || 0);
    return "KSh " + v.toString().replace(/\B(?=(\d{3})+(?!\d))/g, ",");
  }

  // License keys for the paid pack are minted by scripts/make-key.js using
  // this checksum, so buyers get individually-keyed copies without a server.
  var LICENSE_RE = /^KEF-[A-Z0-9]{6}-[A-Z0-9]{6}$/;
  function licenseChecksum(body) {
    var sum = 0;
    for (var i = 0; i < body.length; i++) sum += body.charCodeAt(i) * (i + 1);
    var chars = "0123456789ABCDEFGHIJKLMNOPQRSTUVWXYZ";
    return chars[sum % 36];
  }
  function validateLicenseKey(key) {
    var k = String(key == null ? "" : key).trim().toUpperCase();
    if (!LICENSE_RE.test(k)) return false;
    var body = k.substring(4, 10) + k.substring(11, 17);
    return licenseChecksum(body.substring(0, 11)) === body.charAt(11);
  }
  function mintLicenseKey(seedBody) {
    var body = String(seedBody || "")
      .toUpperCase()
      .replace(/[^A-Z0-9]/g, "");
    while (body.length < 11) body += "K3NYA2026";
    body = body.substring(0, 11);
    return "KEF-" + body.substring(0, 6) + "-" + body.substring(6, 11) + licenseChecksum(body);
  }

  return {
    CONFIG: CONFIG,
    BATCHES: BATCHES,
    DELAY_REASONS: DELAY_REASONS,
    TEFA_BRANCHES: TEFA_BRANCHES,
    normalizeBatch: normalizeBatch,
    lookupBatch: lookupBatch,
    checkScam: checkScam,
    tefaBranch: tefaBranch,
    buildAppealLetter: buildAppealLetter,
    formatKes: formatKes,
    validateLicenseKey: validateLicenseKey,
    mintLicenseKey: mintLicenseKey
  };
});
