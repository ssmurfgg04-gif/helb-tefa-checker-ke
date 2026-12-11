/* Core logic for the HELB Batch + TEFA Transition Checker (Kenya).
 * Pure functions, shared by the browser app (app.js) and Node tests.
 * No network calls: everything runs locally in the user's browser.
 *
 * Sources (checked 11 Dec 2026):
 * - Citizen Digital, 8 Dec 2026: HELB warns against KSh 500 "fast track" SMS scam;
 *   all HELB verification/disbursement services are entirely free.
 * - The Kenya Times, 1 Dec 2026: HELB deficit KSh 86.7bn, 380,000+ students
 *   without expected 2026/27 loans; TUK notice dated 30 Nov 2026 — balances
 *   after 4 Dec mean deferral, exams 11-23 Jan 2027.
 * - allAfrica, 9 Dec 2026: TEFA Act signed; succeeds HELB, Universities Fund
 *   Board and TVET Funding Board; interest capped at 4%/yr; grace extended
 *   to 24 months; employer deductions capped at 15%.
 * - People Daily, 5 Dec 2026 (Bill stage): Clause 49(4) reported a 25%
 *   salary-deduction cap and a 1-year grace period. These figures CONFLICT
 *   with the signed-Act summaries and are shown side-by-side in the UI
 *   until TEFA regulations are gazetted.
 * - HELB via StreamlineFeed, 10 Dec 2026: delays linked to expired/completed
 *   approved funding periods and unconfirmed institutional enrolment; nine
 *   batches reported processed/disbursed as at 4 Dec 2026 (7215, 7259, 7286,
 *   7288, 7290-7294). Secondary reports disagree on one batch (7286 vs 7289),
 *   which the checker flags explicitly. StreamlineFeed batch coverage:
 *   https://streamlinefeed.co.ke/news/helb-clears-nine-student-loan-batches-for-december-disbursement
 */


  var CONFIG = {
    // Owner: set ONE of these to enable real purchases.
    // (a) checkoutUrl: Lemon Squeezy / Paystack checkout URL, or
    // (b) whatsappNumber: your WhatsApp number in international format, digits
    //     only (e.g. "254712345678"). Buyers are sent to wa.me with a prefilled
    //     message; you arrange M-Pesa payment and deliver the license key.
    // While both are empty the Buy button honestly says payments are opening soon.
    checkoutUrl: "",
    whatsappNumber: "",
    // Phase-2 automation (Supabase Edge Functions in a NEW isolated project).
    // Set these to the deployed function URLs once the owner has created the
    // project and set PAYSTACK_SECRET_KEY via `supabase secrets set`
    // (never commit the secret itself anywhere).
    paystackInitUrl: "https://zjhdgumfeakcfodqcqzx.supabase.co/functions/v1/paystack-init",
    paystackRetrieveUrl: "https://zjhdgumfeakcfodqcqzx.supabase.co/functions/v1/paystack-retrieve",
    // Optional public support email shown to buyers. Leave empty until set.
    supportEmail: "",
    priceKes: 50,
    wasPriceKes: 99,
    packName: "Comrade Funding Pack",
    canonicalUrl: "https://ssmurfgg04-gif.github.io/helb-tefa-checker-ke/"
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
      group: "named",
      code: "funding-period-expired",
      title: "Your approved funding period may have expired",
      body: "HELB said on 10 Dec 2026 that some delays come from approved funding periods that have expired or been completed. If you are past your approved duration, funds are not released until your status is regularised."
    },
    {
      group: "named",
      code: "enrolment-unconfirmed",
      title: "Your institution may not have confirmed your enrolment",
      body: "HELB also cited unconfirmed institutional enrolment. When a batch is silent, the highest-value step is asking your institution's finance/registrar office to confirm that your enrolment was submitted and accepted."
    },
    {
      group: "other",
      code: "released-not-received",
      title: "Also check: released does not always mean received",
      body: "This one is from student reports, not HELB. Check your portal loan report and dial *642# before assuming payment failed. If the portal shows paid but your bank/M-Pesa has nothing after the institution's normal clearing window, take a screenshot to the finance office."
    }
  ];

  function normalizeBatch(input) {
    // Trim ends and internal whitespace only; letters stay so validation can reject them.
    return String(input == null ? "" : input).trim().replace(/\s+/g, "");
  }

  function lookupBatch(input) {
    var batch = normalizeBatch(input);
    if (!batch) {
      return { batch: "", found: false, error: "Enter a batch number (4 digits, e.g. 7291)." };
    }
    if (/\D/.test(batch)) {
      return { batch: batch, found: false, error: "Batch numbers are digits only — check the number on your portal loan report and try again." };
    }
    if (batch.length !== 4) {
      return { batch: batch, found: false, error: "HELB batch numbers in the December lists are 4 digits. Your entry has " + batch.length + " — check your portal loan report." };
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
  var PAY_ACTION_RE = /(pay|send|deposit|tuma|lipia|changia|click|dial|500|paybill)/i;
  var SCAM_RULES = [
    {
      id: "pay-to-expedite",
      pattern: /(pay|send|deposit|tuma|lipia|changia)[^.\n]{0,60}(ksh|kes|shillings?|sh)?\s?500(\s?bob)?|(ksh|kes|sh)\s?[\d,]+[^.\n]{0,60}(expedite|fast|hurry|haraka|unlock|release|verify|verification|process|fee|loan)|(500\s?bob)[^.\n]{0,60}(haraka|quick|fast|unlock|loan|upewe|release)/i,
      label: "Asks for KSh 500 to release/fast-track funds",
      advice: "HELB states all verification and disbursement services are entirely free (Citizen, 8 Dec 2026). Do not pay."
    },
    {
      id: "pay-to-verify",
      pattern: /(pay|send|tuma|lipia)[^.\n]{0,60}(verify|verification|confirm|unlock)[^.\n]{0,60}(helb|loan|account|funds)|(verify|unlock)[^.\n]{0,60}(helb|loan|account|funds)[^.\n]{0,60}(pay|send|tuma|lipia|500)/i,
      label: "Asks you to pay for 'verification' or to 'unlock' your loan",
      advice: "HELB never charges for verification or unlocking. Treat any pay-to-verify message as a scam."
    },
    {
      id: "paybill-request",
      pattern: /(paybill|till number|account number)[^.\n]{0,80}(\d{5,})/i,
      label: "Directs payment to a paybill/till number",
      advice: "HELB does not collect fees through paybill messages from unknown senders. Stop and verify on the official portal first."
    },
    {
      id: "urgency",
      urgencyOnly: true,
      pattern: /(haraka|last chance|act now|within \d+ hours?|today only|expire[s]? (today|now|in \d+))/i,
      label: "Uses urgency pressure together with a payment/action request",
      advice: "Scams rush you so you do not think. Screenshot the message and check with HELB through official channels before doing anything."
    },
    {
      id: "unofficial-sender-hint",
      pattern: /(from|sender)[^.\n]{0,30}(unknown|unrecognised|unrecognized|\d{9,})/i,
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
    var hasPayContext = PAY_ACTION_RE.test(message);
    SCAM_RULES.forEach(function (rule) {
      if (rule.urgencyOnly && !hasPayContext) return;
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
            : "No known patterns from the documented December scams were found. That is NOT a clearance — still verify on the official HELB portal before paying anyone anything."
    };
  }

  var TEFA_BRANCHES = {
    continuing: {
      title: "Continuing student",
      points: [
        "Your existing HELB loan is not cancelled: signed-Act summaries report that TEFA takes over outstanding HELB balances and recovery (allAfrica, 9 Dec 2026 summary). TEFA regulations are still pending, so confirm details with your institution.",
        "Continuing students are reported not to reapply mid-stream for second-semester funding. Disbursement still depends on confirmed enrolment and an active approved funding period — the two delay causes HELB named on 10 Dec.",
        "If your batch is silent, work the delay checklist below before assuming TEFA changes anything for you this semester."
      ]
    },
    new: {
      title: "New entrant (2026/27)",
      points: [
        "New university/TVET funding now runs through the TEFA framework signed into law on 9 Dec 2026, replacing HELB, the Universities Fund and the TVET Funding Board (allAfrica summary).",
        "Placement into public tertiary institutions is reported to remain with KUCCPS under the signed framework summaries; regulations are still pending.",
        "The KSh 86.7bn HELB deficit (380,000+ students, Kenya Times 1 Dec) shows why approvals are not the same as disbursement — keep enrolment confirmations and loan reports saved."
      ]
    },
    graduate: {
      title: "Graduate / in repayment",
      points: [
        "Interest is capped at 4% per year under the signed-Act summaries (allAfrica, 9 Dec 2026).",
        "Signed-Act summaries report a 24-month grace period and employer deductions capped at 15% of salary. Bill-stage reporting (People Daily, 5 Dec) said 1 year and 25%. TEFA regulations have not been gazetted yet, so treat the higher figure as your planning worst case until the regulations publish.",
        "Your old HELB debt is not cancelled; TEFA succeeds HELB for recovery (summaries, 9 Dec 2026)."
      ]
    },
    tvet: {
      title: "TVET student",
      points: [
        "The TVET Funding Board is succeeded by TEFA under the 9 Dec 2026 signing (allAfrica summary).",
        "Keep your institution's enrolment confirmation current — unconfirmed enrolment is a named cause of disbursement delays (HELB, 10 Dec 2026).",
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
      // Collapse ALL whitespace (incl. newlines) so a field value cannot forge extra paragraphs.
      var s = String(v == null ? "" : v).replace(/\s+/g, " ").trim();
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

  /* ---- TEFA transition calculator (arithmetic on user inputs + labelled
   * assumptions from the disputed summaries; verify against the gazetted
   * Act/regulations before relying on any figure). ---- */

  function addMonthsLabel(yearMonth, months) {
    var m = /^(\d{4})-(\d{2})$/.exec(String(yearMonth || ""));
    if (!m) return "";
    var y = parseInt(m[1], 10);
    var mo = parseInt(m[2], 10) - 1 + months;
    y += Math.floor(mo / 12);
    mo = ((mo % 12) + 12) % 12;
    var names = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];
    return names[mo] + " " + y;
  }

  function graceEnds(yearMonth) {
    if (!addMonthsLabel(yearMonth, 0)) return null;
    return {
      signed24: addMonthsLabel(yearMonth, 24),
      bill12: addMonthsLabel(yearMonth, 12)
    };
  }

  function deductionCaps(grossMonthly, allowancesMonthly) {
    var g = Math.max(0, Number(grossMonthly) || 0);
    var a = Math.max(0, Number(allowancesMonthly) || 0);
    function cap(base, pct) { return Math.round(base * pct / 100); }
    return {
      cap15Gross: cap(g, 15),
      cap15WithAllowances: cap(g + a, 15),
      cap25Gross: cap(g, 25)
    };
  }

  // Single shared rule for which cap drives the months-to-clear estimate,
  // used by BOTH the free calculator screen and the paid printable report
  // (they must never disagree). Gross-only cap preferred; allowances-inclusive
  // cap only when there is no salary; zero when not employed.
  function monthsBaseFor(caps, employed) {
    if (!caps) return 0;
    if (caps.cap15Gross > 0) return caps.cap15Gross;
    return employed === "no" ? 0 : caps.cap15WithAllowances;
  }

  function monthsToClear(balance, monthlyAmount) {
    var b = Math.max(0, Number(balance) || 0);
    var m = Number(monthlyAmount) || 0;
    if (b === 0) return 0;
    if (m <= 0) return null;
    return Math.ceil(b / m);
  }

  function annualInterest(balance, ratePct) {
    var b = Math.max(0, Number(balance) || 0);
    var r = Math.max(0, Number(ratePct) || 0);
    return Math.round(b * r / 100);
  }

  function buildTefaReport(input) {
    var inp = input || {};
    var grace = graceEnds(inp.completionMonth);
    var caps = deductionCaps(inp.grossMonthly, inp.allowancesMonthly);
    var balance = Math.max(0, Number(inp.balance) || 0);
    var months15 = monthsToClear(balance, monthsBaseFor(caps, inp.employed));
    var interest4 = annualInterest(balance, 4);
    var lines = [
      "TEFA TRANSITION REPORT — " + (inp.generatedDate || "[date]"),
      "Independent estimate. Not HELB, TEFA or financial advice. Verify every rule against the gazetted Act and TEFA regulations.",
      "",
      "Your inputs:",
      "- Course completion: " + (inp.completionMonth || "[month year]"),
      "- HELB balance: " + formatKes(balance),
      "- Monthly gross salary: " + formatKes(inp.grossMonthly || 0) + (Number(inp.allowancesMonthly) > 0 ? " (+ " + formatKes(inp.allowancesMonthly) + " allowances)" : ""),
      "",
      "Grace period (when repayment starts):",
      grace ? "- Signed-Act summary (24 months): " + grace.signed24 : "- Completion month needed to calculate",
      grace ? "- Bill-stage figure (12 months): " + grace.bill12 : "",
      "The two published figures conflict. Until regulations gazette, plan using the earlier (12-month) date.",
      "",
      "Monthly employer deduction caps:",
      "- 15% of gross: " + formatKes(caps.cap15Gross) + "/month",
      "- 15% of gross + allowances (if allowances count in the base): " + formatKes(caps.cap15WithAllowances) + "/month",
      "- 25% of gross (Bill-stage figure, worst case): " + formatKes(caps.cap25Gross) + "/month",
      "",
      "At the cap rate, interest at 4%/yr on KSh " + balance.toLocaleString("en-KE") + " is about " + formatKes(interest4) + " per year while the balance stays constant (simple estimate, excludes compounding and salary growth).",
      months15 !== null ? "Ignoring interest, clearing " + formatKes(balance) + " at the 15% cap takes about " + months15 + " months of deductions." : "Enter a salary to estimate months to clear.",
      "",
      "Checklist:",
      "1. Get your HELB statement and check the balance before TEFA recovery starts.",
      "2. Confirm your completion date with your institution (it drives the grace clock).",
      "3. If your balance looks wrong, dispute it with HELB now while records exist.",
      "4. Ignore any message asking you to pay to fast-track or verify — HELB services are free.",
      "5. Keep this report with your loan reports; re-check when TEFA regulations gazette."
    ];
    return lines.filter(function (l) { return l !== ""; }).join("\n");
  }

  function formatKes(n) {
    var v = Math.round(Number(n) || 0);
    return "KSh " + v.toString().replace(/\B(?=(\d{3})+(?!\d))/g, ",");
  }

  // License keys for the paid pack are minted by scripts/make-key.js (Node only —
  // the minting function is deliberately NOT exported to the browser).
  // IMPORTANT, disclosed in the UI: this is honour-system gating, not DRM.
  // Anyone who reads the page source can reconstruct the checksum, and keys
  // are shareable by design (campus group pass). Price and copy reflect that.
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


  var FUNDING_FACTS = {
    lastVerified: "2026-12-11",
    deficit: "KSh 86.7bn",
    studentsAffected: "380,000+",
    tefaSigned: "9 Dec 2026",
    batchesAsAt: "4 Dec 2026"
  };

  var SOURCES = [
    { publisher: "Citizen Digital", date: "8 Dec 2026", url: "https://citizen.digital/article/helb-warns-students-against-ksh500-scam-promising-faster-loan-disbursement-n395282", note: "HELB warns against the KSh 500 fast-track SMS scam; all services free." },
    { publisher: "The Kenya Times", date: "1 Dec 2026", url: "https://thekenyatimes.com/education/kenyan-universities-issue-fee-ultimatums-as-students-face-deferment-ahead-of-exams", note: "KSh 86.7bn deficit, 380,000+ students, TUK 30 Nov notice / 4 Dec ultimatum for 11-23 Jan exams." },
    { publisher: "allAfrica", date: "9 Dec 2026", url: "https://allafrica.com/stories/202612090252.html", note: "TEFA signed; succeeds HELB/UF/TVET Board; 4% interest cap; 24-month grace; 15% deduction cap." },
    { publisher: "People Daily", date: "5 Dec 2026", url: "https://peopledaily.digital/news/tefa-replaces-helb-what-graduates-need-to-know-about-the-new-25-salary-deduction-rule", note: "Bill-stage figures: 25% cap, 1-year grace. Shown as a conflict until regulations gazette." },
    { publisher: "StreamlineFeed (reporting HELB)", date: "10 Dec 2026", url: "https://streamlinefeed.co.ke/news/helb-clears-nine-student-loan-batches-for-december-disbursement", note: "Nine batches processed/disbursed as at 4 Dec; delay causes (expired funding periods, unconfirmed enrolment). Reports disagree on batch 7286 vs 7289." }
  ];

var FAQS = [
  {
    q: "Is HELB batch 7291 (and 7215, 7259, 7288, 7290-7294) disbursed?",
    a: "Secondary reports list batches 7215, 7259, 7288 and 7290-7294 as processed/disbursed as at 4 Dec 2026, with 7286 vs 7289 disputed between reports. Listed does not always mean received: confirm on your HELB portal loan report or dial *642#, then check with your institution's finance office."
  },
  {
    q: "HELB is asking me to pay KSh 500 to fast-track my loan. Is that legit?",
    a: "No. On 8 Dec 2026 HELB warned (via Citizen Digital) that scammers are sending SMS messages demanding KSh 500 to fast-track disbursement. HELB states all verification and disbursement services are entirely free. Never pay."
  },
  {
    q: "What is TEFA, and does it cancel my HELB loan?",
    a: "TEFA was created by law signed on 9 Dec 2026 and, under the signed framework summaries, succeeds HELB, the Universities Fund Board and the TVET Funding Board. Existing HELB debt is not cancelled; summaries report TEFA takes over outstanding balances and recovery. TEFA regulations are still pending publication."
  },
  {
    q: "Under TEFA, when do I start repaying and how much can be deducted from salary?",
    a: "Signed-Act summaries report a 24-month grace period, interest capped at 4% per year, and employer deductions capped at 15% of salary. Bill-stage reporting (5 Dec 2026) said 1 year and 25%. Until regulations gazette, plan using the higher figure (25%, 1 year) as your worst case."
  },
  {
    q: "How is my TEFA grace-period end date calculated?",
    a: "Add the grace period to your course completion month: 12 months using Bill-stage figures, or 24 months using signed-Act summaries. The two published figures conflict and TEFA regulations are not yet gazetted, so plan using the earlier date. Your exact completion month from your institution drives the clock — confirm it with the registrar."
  },
  {
    q: "My batch is not in the 4 Dec list. Why is my HELB disbursement delayed?",
    a: "On 10 Dec 2026 HELB attributed delays to expired approved funding periods and unconfirmed institutional enrolment. The highest-value step is asking your institution's finance or registrar office to confirm your enrolment was submitted and accepted, then checking your portal loan report."
  }
];

export {
  CONFIG, BATCHES, DELAY_REASONS, TEFA_BRANCHES, FUNDING_FACTS, SOURCES, FAQS,
  normalizeBatch, lookupBatch, checkScam, tefaBranch, buildAppealLetter,
  formatKes, validateLicenseKey, mintLicenseKey,
  addMonthsLabel, graceEnds, deductionCaps, monthsBaseFor, monthsToClear, annualInterest, buildTefaReport
};
