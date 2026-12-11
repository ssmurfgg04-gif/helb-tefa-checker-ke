/* Core logic for the HELB Batch + TEFA Transition Checker (Kenya).
 * Pure functions, shared by the browser app (app.js) and Node tests.
 * No network calls: everything runs locally in the user's browser.
 *
 * Sources (checked 11 Dec 2026):
 * - Citizen Digital, 8 Dec 2026: HELB warns about fake SMS messages that ask students to pay;
 *   all HELB verification/disbursement services are entirely free.
 * - The Kenya Times, 1 Dec 2026: HELB deficit KSh 86.7bn, 380,000+ students
 *   without expected 2026/27 loans; TUK notice dated 30 Nov 2026: balances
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
    paystackVerifyUrl: "https://zjhdgumfeakcfodqcqzx.supabase.co/functions/v1/paystack-verify",
    // Optional public support email shown to buyers. Leave empty until set.
    supportEmail: "",
    priceKes: 50,
    wasPriceKes: 499,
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
      body: "HELB said on 10 Dec 2026 that some delays happen because your approved funding period has ended. If you are past your approved time, money will not be released until your record is fixed."
    },
    {
      group: "named",
      code: "enrolment-unconfirmed",
      title: "Your institution may not have confirmed your enrolment",
      body: "HELB also said some delays happen because your institution has not confirmed that you are still studying there. If your batch is silent, ask the finance or registrar office to confirm that they sent your enrolment and HELB accepted it."
    },
    {
      group: "other",
      code: "released-not-received",
      title: "Also check: released does not always mean received",
      body: "Students report this one. It is not from HELB. Check your loan report on the portal and dial *642#. If the portal says paid but your bank or M-Pesa has nothing, take a screenshot to the finance office."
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
      return { batch: batch, found: false, error: "Batch numbers are digits only: check the number on your portal loan report and try again." };
    }
    if (batch.length !== 4) {
      return { batch: batch, found: false, error: "HELB batch numbers in the December lists are 4 digits. Your entry has " + batch.length + ": check your portal loan report." };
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
            ? "Batch " + batch + " is disputed in reports: verify before you rely on it"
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
      label: "Asks you to pay money to get your loan faster",
      advice: "HELB services are free. HELB warned about these messages on 8 Dec 2026. Do not pay."
    },
    {
      id: "pay-to-verify",
      pattern: /(pay|send|tuma|lipia)[^.\n]{0,60}(verify|verification|confirm|unlock)[^.\n]{0,60}(helb|loan|account|funds)|(verify|unlock)[^.\n]{0,60}(helb|loan|account|funds)[^.\n]{0,60}(pay|send|tuma|lipia|500)/i,
      label: "Asks you to pay to verify or unlock your loan",
      advice: "HELB never charges for verification or unlocking. Do not pay."
    },
    {
      id: "paybill-request",
      pattern: /(paybill|till number|account number)[^.\n]{0,80}(\d{5,})/i,
      label: "Tells you to pay a paybill or till number",
      advice: "HELB does not collect money through messages from unknown senders. Stop. Check the official portal first."
    },
    {
      id: "urgency",
      urgencyOnly: true,
      pattern: /(haraka|last chance|act now|within \d+ hours?|today only|expire[s]? (today|now|in \d+))/i,
      label: "Pressures you to act fast and pay",
      advice: "Fake messages rush you so you do not think. Take a screenshot. Check with HELB on the official portal first."
    },
    {
      id: "unofficial-sender-hint",
      pattern: /(from|sender)[^.\n]{0,30}(unknown|unrecognised|unrecognized|\d{9,})/i,
      label: "Sender looks unofficial",
      advice: "Fake messages often come from unknown numbers. Ignore them and report the sender."
    }
  ];

  function checkScam(text) {
    var message = String(text == null ? "" : text);
    if (!message.trim()) {
      return { verdict: "empty", score: 0, hits: [], headline: "Paste the message first: nothing has been checked yet." };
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
          ? "This message looks fake. Do not pay."
          : verdict === "suspicious"
            ? "This message looks suspicious. Check the portal before you act."
            : "We found no known fake-message patterns. That does not prove it is real. Still check the official HELB portal before you pay anyone."
    };
  }

  var TEFA_BRANCHES = {
    continuing: {
      title: "Continuing student",
      points: [
        "Your HELB loan is not cancelled. Reports say TEFA will take over old HELB loans and repayments. The final rules are not published yet. Confirm details with your institution.",
        "You do not reapply midway for second semester money. Payment still depends on two things: your institution confirms you are studying there, and your approved funding period is still open.",
        "If your batch is silent, use the checklist below first. TEFA does not fix a silent batch this semester."
      ]
    },
    new: {
      title: "New entrant (2026/27)",
      points: [
        "New funding for university and TVET now runs through TEFA. The law was signed on 9 Dec 2026. It replaces HELB, the Universities Fund and the TVET Funding Board.",
        "Reports say KUCCPS will still place students into public universities and TVET colleges. Check the KUCCPS portal for placement dates and course codes. Final rules are still pending.",
        "Approval is not the same as payment. HELB owes students over KSh 86bn, and more than 380,000 students are still waiting (Kenya Times, 1 Dec). Keep your enrolment confirmation and loan reports safe."
      ]
    },
    graduate: {
      title: "Graduate / in repayment",
      points: [
        "Interest is capped at 4% per year, reports say. Source: allAfrica summary, 9 Dec 2026.",
        "Reports disagree. Signed summaries say a 24 month grace period and deductions capped at 15% of salary. Older Bill reports say 1 year and 25%. Until final rules are published, plan with the higher figure. That is 25% and 1 year.",
        "Your old HELB debt is not cancelled. TEFA will handle repayment of old loans."
      ]
    },
    tvet: {
      title: "TVET student",
      points: [
        "TEFA now covers TVET funding. It replaces the TVET Funding Board under the law signed on 9 Dec 2026.",
        "Keep your institution's enrolment confirmation current: unconfirmed enrolment is a named cause of disbursement delays (HELB, 10 Dec 2026).",
        "For TVET dates, trust your institution's finance office notice most."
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
      "RE: REQUEST FOR CLARIFICATION AND REGULARISATION OF DISBURSEMENT: " + name.toUpperCase() + " (" + reg + ")",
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
      "TEFA TRANSITION REPORT: " + (inp.generatedDate || "[date]"),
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
      "4. Ignore messages that ask you to pay for your loan. HELB is free.",
      "5. Keep this report with your loan reports; re-check when TEFA regulations gazette."
    ];
    return lines.filter(function (l) { return l !== ""; }).join("\n");
  }

  function formatKes(n) {
    var v = Math.round(Number(n) || 0);
    return "KSh " + v.toString().replace(/\B(?=(\d{3})+(?!\d))/g, ",");
  }

  // License keys for the paid pack are minted by scripts/make-key.js (Node only,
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
    { publisher: "Citizen Digital", date: "8 Dec 2026", url: "https://citizen.digital/article/helb-warns-students-against-ksh500-scam-promising-faster-loan-disbursement-n395282", note: "HELB warns about fake messages that ask students to pay. All HELB services are free." },
    { publisher: "The Kenya Times", date: "1 Dec 2026", url: "https://thekenyatimes.com/education/kenyan-universities-issue-fee-ultimatums-as-students-face-deferment-ahead-of-exams", note: "HELB is short by KSh 86.7bn. Over 380,000 students are waiting. TUK gave a 4 Dec deadline for January exams." },
    { publisher: "allAfrica", date: "9 Dec 2026", url: "https://allafrica.com/stories/202612090252.html", note: "TEFA law signed. It replaces HELB and two other funds. Interest capped at 4%. Grace 24 months. Deductions capped at 15%." },
    { publisher: "People Daily", date: "5 Dec 2026", url: "https://peopledaily.digital/news/tefa-replaces-helb-what-graduates-need-to-know-about-the-new-25-salary-deduction-rule", note: "Older Bill figures: 25% cap and 1 year grace. We show both until final rules are published." },
    { publisher: "StreamlineFeed (reporting HELB)", date: "10 Dec 2026", url: "https://streamlinefeed.co.ke/news/helb-clears-nine-student-loan-batches-for-december-disbursement", note: "Nine batches sent out by 4 Dec. HELB named two delay causes. Reports disagree on batch 7286 and 7289." },
    { publisher: "Capital FM", date: "9 Dec 2026", url: "https://capitalfm.africa/new-tefa-agency-to-take-over-helb-universities-fund-and-tvet-fund/", note: "TEFA law signed. Interest capped at 4%. Grace 24 months in signed summaries. Deductions capped at 15%." },
    { publisher: "Kenyans.co.ke (reporting HELB)", date: "Nov 2026", url: "https://www.kenyans.co.ke/news/129069-helb-sets-january-timeline-semester-2-disbursement-cautions-students-against-re", note: "Semester 2 money comes in January. No new application is needed. You apply once per academic year." },
    { publisher: "Kenyans.co.ke (reporting HELB)", date: "24 Nov 2026", url: "https://www.kenyans.co.ke/news/129648-helb-suspends-upkeep-payments-students-reported-inactive-universities", note: "HELB held upkeep for students marked inactive. A Dean letter helped. Ask your institution to confirm you are in session." },
    { publisher: "The Daily Whistle", date: "6 Sep 2026, updated 5 Dec", url: "https://thedailywhistle.co.ke/opinion/helb-bombshell-students-shocked-as-new-household-fee-appears-on-dashboard-youll-pay-more-than-your-loan", note: "Students were confused by the new household amount on the dashboard. Reports say appeals open within 14 days. Confirm on the portal." }
  ];

var FAQS = [
  {
    q: "Is HELB batch 7291 disbursed?",
    a: "News reports list batches 7215, 7259, 7288 and 7290 to 7294 as sent out by 4 Dec 2026. Reports disagree on 7286 and 7289. Listed does not always mean the money has arrived. Check your portal loan report or dial *642#. Then ask your finance office if the money is still not there."
  },
  {
    q: "A message asks me to pay for my HELB loan. Is that real?",
    a: "No. On 8 Dec 2026 HELB warned students about fake messages that ask for payment to release a loan faster. HELB services are free. Do not pay anyone. Check the message with the checker above, then check the official portal."
  },
  {
    q: "What is TEFA? Does it cancel my HELB loan?",
    a: "TEFA is the new body created by the law signed on 9 Dec 2026. It replaces HELB, the Universities Fund and the TVET Funding Board. Your HELB loan is not cancelled. TEFA will handle old loans and repayments. Final rules are not published yet."
  },
  {
    q: "When do I start repaying TEFA loans? How much can they take from salary?",
    a: "Reports disagree. Signed summaries say: 24 months grace period, deductions capped at 15% of salary, interest capped at 4% per year. Older Bill reports say: 1 year grace, 25% cap. Until final rules are published, plan with the higher figure."
  },
  {
    q: "How is my grace period end date worked out?",
    a: "Add the grace period to your completion month. That is 12 months in the old Bill, or 24 months in the signed summaries. We cannot be sure which one will apply until final rules are published. Plan with the earlier date. Confirm your exact completion month with your registrar."
  },
  {
    q: "Does KUCCPS still place students under TEFA?",
    a: "Reports say KUCCPS will still place students into public universities and TVET colleges under the new TEFA law signed on 9 Dec 2026. Final rules are not published yet. Check the KUCCPS portal for placement dates and course codes."
  },
  {
    q: "My batch is not in the 4 Dec list. Why is my money delayed?",
    a: "On 10 Dec 2026 HELB gave two reasons. One: your approved funding period has ended. Two: your institution has not confirmed you are still studying there. The most useful step is to ask your institution to confirm your enrolment. Then check your loan report."
  }
];


  /* ---- Error message decoder (SmartVAT-style error dictionary) ---- */
  var ERROR_GLOSSARY = [
    {
      id: "funding-period-ended",
      pattern: /(funding period|approved period)[^\n.]{0,50}(expir|ended|complete|elapsed|past)|expir[^\n.]{0,40}(funding|approved)/i,
      title: "Your approved funding period has ended",
      meaning: "HELB approved your loan for a set time. That time is over, so new money cannot be released until your record is fixed.",
      next: "Ask HELB in writing whether your funding period is still open. If it has ended, ask what you must do to regularise it. Source: HELB, 10 Dec 2026."
    },
    {
      id: "enrolment-not-confirmed",
      pattern: /(enrol|enroll)[^\n.]{0,60}(not confirmed|unconfirmed|pending confirmation|not submitted|missing)|confirmation[^\n.]{0,40}(enrol|enroll|institution)/i,
      title: "Your institution has not confirmed you",
      meaning: "HELB needs your university or college to confirm that you are really studying there this semester. Without that, money stays on hold.",
      next: "Go to the finance or registrar office. Ask them to confirm that your enrolment was sent to HELB and accepted. Get the confirmation in writing. Source: HELB, 10 Dec 2026."
    },
    {
      id: "amount-looks-wrong",
      pattern: /(amount|figure|balance)[^\n.]{0,50}(wrong|error|incorrect|too (little|small|low))|(8 bob|kes 0|sh\.? ?0\b)/i,
      title: "The amount on your report looks wrong",
      meaning: "A very small or zero figure usually means your loan report has not been updated yet, or it has an error. Do not plan with that figure.",
      next: "Screenshot the full loan report. Ask HELB to confirm the correct amount in writing before you spend or promise anyone money."
    },
    {
      id: "no-batch-yet",
      pattern: /(no batch|batch (is )?(blank|empty|missing|not (yet )?(assigned|generated|reflected))|no column|batch silent|disbursement pending|not yet paid|pending disbursement)/i,
      title: "No batch yet means no payment started",
      meaning: "Batches are groups HELB pays in turns. No batch number usually means your payment has not started processing yet. It does not always mean you were rejected.",
      next: "Check two things: has your institution confirmed your enrolment, and is your funding period still open? Then ask the finance office to check your status."
    },
    {
      id: "name-mismatch",
      pattern: /(name (does not )?match|mismatch|details (do|does) not match|wrong (name|id|pin))/i,
      title: "Your details may not match across systems",
      meaning: "HELB, KUCCPS and your institution must all have the same name, ID number and KRA PIN for you. One letter wrong can stop your money.",
      next: "Compare your ID, KRA PIN record and admission letter word by word. Fix the wrong record first, then ask HELB to confirm the change."
    },
    {
      id: "kuccps-placement",
      pattern: /(kuccps|placement|course (not found|not available|full)|programme (not|closed)|cut[- ]?off)/i,
      title: "This is about course placement",
      meaning: "This message is likely from KUCCPS placement, not from HELB payment. Check that the application window is open and that you typed the course code correctly.",
      next: "Confirm on the KUCCPS portal: window dates, course code and cut-off points. Then check payment issues separately on the HELB portal."
    },
    {
      id: "inactive-status",
      pattern: /(no longer actively enrolled|marked inactive|inactive student|deferr|repeat|course limit|years exhausted|not in session|finalising student|finalizing student)/i,
      title: "You may be marked as not actively studying",
      meaning: "HELB can hold upkeep money when a student is marked inactive, repeating, deferred, or past the approved course years. This is linked to enrolment confirmation. The two checks often happen together.",
      next: "Ask your Dean for a letter confirming that you are actively in session. If you deferred or are repeating, ask the institution to write that clearly too. Source: HELB notice, 24 Nov 2026."
    },
    {
      id: "first-time-vs-continuing",
      pattern: /(first[ -]?time|subsequent loan|apply again|apply afresh|another application)/i,
      title: "First time or continuing? You apply once a year",
      meaning: "First time applicants use the HEF portal. That is the official form for loan and scholarship together. Continuing students use *642#, the HELB app or the M-PESA mini app. Semester 2 money in January does not need a new application. You apply once per academic year.",
      next: "If this is your first time this year, use the HEF portal. If you already applied this academic year, use *642# to check status instead of applying again."
    },
    {
      id: "household-amount",
      pattern: /(household|more than my loan|why is my fee)/i,
      title: "What is the household amount?",
      meaning: "The new funding model splits your programme cost into three parts: scholarship, loan, and a household contribution based on assessed need. Many students see this amount on the dashboard and ask why it looks bigger than the loan. Published band tables disagree with each other, so your own portal statement is the authority.",
      next: "Check the breakdown on your portal statement first. If the household amount looks wrong, reports say you can appeal within 14 days on the portal. Confirm that window on the portal."
    },
    {
      id: "repayment-and-crb",
      pattern: /(crb|blacklist|deduct\w* (before|while|already)|started deducting|(loan|helb|repay\w*)[^\n.]{0,30}penalt)/i,
      title: "Repayment start and CRB (Credit Reference Bureau) questions",
      meaning: "Repayment should start after your grace period. Reports still disagree on whether grace is 1 year or 2 years, and on the deduction cap. Public posts about penalties and CRB listing often have no official source, so do not rely on them.",
      next: "Use the calculator above to see both grace figures. Then ask HELB in writing for your official start date and balance. Keep that letter."
    }

  ];

  function decodeMessage(text) {
    var msg = String(text == null ? "" : text);
    if (!msg.trim()) return [];
    var hits = [];
    ERROR_GLOSSARY.forEach(function (entry) {
      if (entry.pattern.test(msg)) {
        hits.push({ id: entry.id, title: entry.title, meaning: entry.meaning, next: entry.next });
      }
    });
    return hits;
  }

  /* ---- Documents checklist by situation (starter lists) ---- */
  var DOCUMENT_LISTS = {
    first_university: {
      title: "First loan application: university",
      items: [
        "National ID copy",
        "KRA PIN",
        "KCSE result slip (or KCPE if that is your entry point)",
        "University admission letter",
        "Parents or guardian ID copies",
        "Death certificate if a parent has passed away",
        "Disability card, if it applies to you",
        "Your bank account details, in your own name",
        "Fee structure from the university"
      ]
    },
    first_tvet: {
      title: "First loan application: TVET",
      items: [
        "National ID copy",
        "KRA PIN",
        "KCSE or KCPE result slip",
        "TVET admission letter",
        "Parents or guardian ID copies",
        "Death certificate if a parent has passed away",
        "Your bank account details, in your own name",
        "Fee structure from your institution"
      ]
    },
    continuing: {
      title: "Continuing student: check your status",
      items: [
        "Printed HELB loan report showing your batch",
        "Enrolment confirmation from your institution",
        "Fee balance statement from finance office",
        "National ID copy"
      ]
    },
    appeal: {
      title: "Appeal or correction",
      items: [
        "Your appeal letter (the pack generator can draft one)",
        "The decision or loan report you are disputing",
        "Evidence for your case, for example income or hardship documents",
        "IDs for you and your guarantor or parent",
        "Any letter from your institution that supports your case"
      ]
    }
 ,
    exam_lock: {
      title: "Before exams: fee clearance",
      items: [
        "Fee balance statement from the finance office",
        "Proof of payment, or an approved payment plan letter",
        "Confirmation that your name is on the exam nominal roll",
        "Attendance record from your department",
        "Dean letter if you deferred or repeated before"
      ]
    }
  };

  function checklistFor(situation) {
    var list = DOCUMENT_LISTS[situation];
    return list ? { title: list.title, items: list.items.slice() } : null;
  }

  /* ---- Personal deadlines (.ics) ---- */
  function googleCalendarUrl(event) {
    var day = String((event && event.date) || "");
    if (!/^\d{4}-\d{2}-\d{2}$/.test(day)) return "";
    var start = day.replace(/-/g, "");
    var d = new Date(day + "T12:00:00Z");
    d.setUTCDate(d.getUTCDate() + 1); // Google all-day end dates are exclusive
    var end = d.toISOString().slice(0, 10).replace(/-/g, "");
    var title = encodeURIComponent(String((event && event.title) || "My deadline"));
    var details = encodeURIComponent(String((event && event.note) || "Added from Comrade Funding Checker KE"));
    return "https://calendar.google.com/calendar/render?action=TEMPLATE&text=" + title + "&dates=" + start + "/" + end + "&details=" + details;
  }

export {
  CONFIG, BATCHES, DELAY_REASONS, TEFA_BRANCHES, FUNDING_FACTS, SOURCES, FAQS,
  normalizeBatch, lookupBatch, checkScam, tefaBranch, buildAppealLetter,
  formatKes, validateLicenseKey, mintLicenseKey,
  addMonthsLabel, graceEnds, deductionCaps, monthsBaseFor, monthsToClear, annualInterest, buildTefaReport,
  ERROR_GLOSSARY, decodeMessage, DOCUMENT_LISTS, checklistFor, googleCalendarUrl
};
