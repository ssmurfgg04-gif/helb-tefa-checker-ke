/* UI wiring for the HELB Batch + TEFA Transition Checker.
 * All processing is local; nothing is sent to a server.
 */
// Client wiring. NOTE: mintLicenseKey is deliberately NOT imported here,
// so it is tree-shaken out of the browser bundle (Node scripts only).
import {
  CONFIG, lookupBatch, checkScam, tefaBranch, buildAppealLetter,
  formatKes, validateLicenseKey, graceEnds, deductionCaps, monthsBaseFor, monthsToClear, annualInterest, buildTefaReport
} from "../lib/logic.js";

const L = { CONFIG, lookupBatch, checkScam, tefaBranch, buildAppealLetter, formatKes, validateLicenseKey, graceEnds, deductionCaps, monthsBaseFor, monthsToClear, annualInterest, buildTefaReport };

  var $ = function (id) { return document.getElementById(id); };
  var toastTimer = null;
  // Evaluated per-call in scrollToEl (user may toggle OS reduced-motion mid-session).

  function toast(msg) {
    var t = $("toast");
    t.textContent = msg;
    t.classList.add("show");
    clearTimeout(toastTimer);
    toastTimer = setTimeout(function () { t.classList.remove("show"); }, 3200);
  }

  function scrollToEl(el) {
    if (!el) return;
    var reduced = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    el.scrollIntoView({ behavior: reduced ? "auto" : "smooth", block: "nearest" });
  }

  function storeGet(key, fallback) {
    try {
      var v = localStorage.getItem(key);
      return v === null ? fallback : JSON.parse(v);
    } catch (e) { return fallback; }
  }
  function storeSet(key, value) {
    try { localStorage.setItem(key, JSON.stringify(value)); } catch (e) { /* private mode */ }
  }

  // Render every price from CONFIG so there is a single source of truth.
  document.querySelectorAll("[data-price]").forEach(function (el) {
    el.textContent = L.formatKes(L.CONFIG.priceKes);
  });

  var lastBatchResult = null;
  var lastInstitution = "";

  /* ---- Batch checker ---- */

  function setWaShareVisible(show, result) {
    var btn = $("wa-share-btn");
    var cardBtn = $("share-card-btn");
    btn.hidden = !show;
    cardBtn.hidden = !show;
    if (!show || !result) return;
    var text =
      "HELB batch " + result.batch + ": " + result.headline +
      (result.asAt ? " (list as at " + result.asAt + ")" : "") +
      ". HELB services are FREE — never pay KSh 500 to fast-track. Verify: portal / *642#. Independent tool, not HELB: " +
      L.CONFIG.canonicalUrl;
    btn.href = "https://wa.me/?text=" + encodeURIComponent(text);
  }

  $("batch-form").addEventListener("submit", function (ev) {
    ev.preventDefault();
    var r = L.lookupBatch($("batch-input").value);
    lastBatchResult = r;
    lastInstitution = $("institution-input").value.trim();
    var box = $("batch-result");
    var pill = $("batch-pill");
    box.className = "result show";
    if (r.error) {
      box.classList.add("warn");
      pill.textContent = "Check the number";
      pill.className = "pill warn";
      $("batch-headline").textContent = r.error;
      $("batch-body").textContent = "Your batch number is on your HELB portal loan report. Screenshot it before you visit the finance office.";
      $("batch-note").textContent = "";
      setWaShareVisible(false, null);
    } else if (r.found && r.status === "disbursed") {
      box.classList.add("ok");
      pill.textContent = "Listed as disbursed";
      pill.className = "pill";
      $("batch-headline").textContent = r.headline;
      $("batch-body").textContent = "Listed as processed/disbursed does not always mean the money has landed. Confirm on your portal loan report or dial *642#, then check with your institution's finance office if the money still has not reflected after their normal clearing window.";
      $("batch-note").textContent = "Batch list as at " + r.asAt + " (secondary reports). Verify on the official portal — lists go stale.";
      setWaShareVisible(true, r);
    } else if (r.found && r.status === "disputed") {
      box.classList.add("warn");
      pill.textContent = "Reports disagree";
      pill.className = "pill warn";
      $("batch-headline").textContent = r.headline;
      $("batch-body").textContent = r.note;
      $("batch-note").textContent = "Batch list as at " + r.asAt + ". Do not queue at the bank on a disputed list — check the portal first.";
      setWaShareVisible(true, r);
    } else {
      box.classList.add("warn");
      pill.textContent = "Not in the 4 Dec list";
      pill.className = "pill warn";
      $("batch-headline").textContent = r.headline;
      $("batch-body").textContent = "That is common right now: HELB attributed delays on 10 Dec 2026 to expired approved funding periods and unconfirmed institutional enrolment. Work the reasons below, starting with enrolment confirmation at your institution.";
      $("batch-note").textContent = "If someone offers to 'fast-track' this batch for KSh 500, that is the documented scam — see the Scam Shield below.";
      setWaShareVisible(true, r);
    }
    scrollToEl(box);
  });

  /* ---- Share card (canvas PNG) ---- */
  function wrapText(ctx, text, x, y, maxWidth, lineHeight) {
    var words = String(text).split(/\s+/);
    var line = "";
    var lines = [];
    words.forEach(function (w) {
      var test = line ? line + " " + w : w;
      if (ctx.measureText(test).width > maxWidth && line) { lines.push(line); line = w; }
      else line = test;
    });
    if (line) lines.push(line);
    lines.forEach(function (ln, i) { ctx.fillText(ln, x, y + i * lineHeight); });
    return y + lines.length * lineHeight;
  }

  $("share-card-btn").addEventListener("click", function () {
    if (!lastBatchResult || !lastBatchResult.headline) { toast("Check a batch first, then download your card."); return; }
    var c = document.createElement("canvas");
    c.width = 1200; c.height = 630;
    var x = c.getContext("2d");
    x.fillStyle = "#0a2540"; x.fillRect(0, 0, 1200, 630);
    x.fillStyle = "#57e6a3"; x.fillRect(0, 0, 1200, 14);
    x.fillStyle = "#ffffff";
    x.font = "800 54px system-ui, Arial";
    x.fillText("HELB BATCH CHECKER KE", 60, 100);
    x.fillStyle = "#9fb8cc";
    x.font = "600 26px system-ui, Arial";
    x.fillText("Independent tool — not HELB", 60, 140);
    x.fillStyle = "#57e6a3";
    x.font = "600 34px system-ui, Arial";
    var subtitle = "Batch " + lastBatchResult.batch + (lastInstitution ? " · " + lastInstitution.substring(0, 40) : "");
    var y = wrapText(x, subtitle, 60, 200, 1080, 42);
    x.fillStyle = "#e8f1f8";
    x.font = "400 36px system-ui, Arial";
    y = wrapText(x, lastBatchResult.headline, 60, y + 24, 1080, 48);
    x.font = "400 27px system-ui, Arial";
    x.fillStyle = "#9fb8cc";
    y = wrapText(x, "Batch list as at 4 Dec 2026 · Verify: portal / *642# · HELB services are FREE — never pay KSh 500 to fast-track.", 60, y + 30, 1080, 38);
    x.fillStyle = "#57e6a3";
    x.font = "700 28px system-ui, Arial";
    x.fillText("Checked " + new Date().toISOString().slice(0, 10) + " · Independent — not HELB", 60, 545);
    x.font = "600 26px system-ui, Arial";
    wrapText(x, L.CONFIG.canonicalUrl, 60, 585, 1080, 32);

    function download(pngUrl) {
      var a = document.createElement("a");
      a.download = "helb-batch-" + lastBatchResult.batch + ".png";
      a.href = pngUrl;
      a.click();
      toast("Card downloaded — attach it in the comrades' WhatsApp group.");
    }
    // Progressive enhancement: native share sheet with the PNG attached where supported.
    if (navigator.share && c.toBlob) {
      c.toBlob(function (blob) {
        if (blob && navigator.canShare && navigator.canShare({ files: [new File([blob], "helb-batch.png", { type: "image/png" })] })) {
          navigator.share({ files: [new File([blob], "helb-batch.png", { type: "image/png" })], title: "HELB batch check" })
            .then(function () { toast("Shared. Asante!"); })
            .catch(function (err) {
              if (err && err.name === "AbortError") toast("Share cancelled — use Download instead.");
              else download(c.toDataURL("image/png"));
            });
        } else {
          download(c.toDataURL("image/png"));
        }
      }, "image/png");
    } else {
      download(c.toDataURL("image/png"));
    }
  });

  /* ---- TEFA branches (all panels SSR; JS only toggles visibility) ---- */
  function renderBranch(key) {
    if (!L.tefaBranch(key)) return;
    document.querySelectorAll(".tefa-panel").forEach(function (p) {
      p.hidden = p.getAttribute("data-panel") !== key;
    });
    document.querySelectorAll(".tab").forEach(function (t) {
      t.setAttribute("aria-pressed", t.getAttribute("data-branch") === key ? "true" : "false");
    });
  }
  document.querySelectorAll(".tab").forEach(function (t) {
    t.addEventListener("click", function () { renderBranch(t.getAttribute("data-branch")); });
  });
  renderBranch("continuing");

  /* ---- Scam shield ---- */
  $("scam-form").addEventListener("submit", function (ev) {
    ev.preventDefault();
    var r = L.checkScam($("scam-input").value);
    var box = $("scam-result");
    var pill = $("scam-pill");
    box.className = "result show";
    var hitsBox = $("scam-hits");
    hitsBox.innerHTML = "";
    if (r.verdict === "likely-scam") { box.classList.add("bad"); pill.textContent = "Likely scam"; pill.className = "pill bad"; }
    else if (r.verdict === "suspicious") { box.classList.add("warn"); pill.textContent = "Suspicious"; pill.className = "pill warn"; }
    else { box.classList.add("warn"); pill.textContent = r.verdict === "empty" ? "Nothing checked" : "No known patterns — not cleared"; pill.className = "pill warn"; }
    $("scam-headline").textContent = r.headline;
    r.hits.forEach(function (h) {
      var d = document.createElement("div");
      d.className = "hit";
      var b = document.createElement("b");
      b.textContent = h.label + " — ";
      d.appendChild(b);
      d.appendChild(document.createTextNode(h.advice));
      hitsBox.appendChild(d);
    });
    scrollToEl(box);
  });

  /* ---- Buy / unlock ---- */
  function showBuyDialog() {
    var dlg = $("buy-dialog");
    if (typeof dlg.showModal === "function") {
      try { dlg.showModal(); }
      catch (e) { toast("Payments opening soon — see the Funding Pack section."); scrollToEl($("pack")); }
    } else {
      toast("Payments opening soon — see the Funding Pack section.");
      scrollToEl($("pack"));
    }
  }

  function openBuy() {
    if (L.CONFIG.checkoutUrl) {
      window.open(L.CONFIG.checkoutUrl, "_blank", "noopener");
      return;
    }
    if (L.CONFIG.paystackInitUrl) {
      $("buy-email-row").hidden = false;
      $("buy-dialog-body").textContent =
        "Pay " + L.formatKes(L.CONFIG.priceKes) + " securely with Paystack (M-Pesa/card). Your license key is issued instantly after payment — keep the email you pay with.";
      showBuyDialog();
      return;
    }
    var num = String(L.CONFIG.whatsappNumber || "").replace(/\D/g, "");
    if (num.length >= 10) {
      var msg = "Hi! I want the Comrade Funding Pack (" + L.formatKes(L.CONFIG.priceKes) + "). Please send the M-Pesa payment prompt and my license key.";
      window.open("https://wa.me/" + num + "?text=" + encodeURIComponent(msg), "_blank", "noopener");
      return;
    }
    showBuyDialog();
  }

  var payBtn = $("buy-pay-btn");
  if (payBtn) {
    payBtn.addEventListener("click", function () {
      var email = $("buy-email").value.trim();
      if (!/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(email)) { toast("Enter a valid email for your license key."); $("buy-email").focus(); return; }
      payBtn.disabled = true;
      payBtn.textContent = "Opening Paystack…";
      fetch(L.CONFIG.paystackInitUrl, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ email: email })
      })
        .then(function (r) { return r.json().then(function (data) { return { ok: r.ok, data: data }; }); })
        .then(function (res) {
          if (res.ok && res.data && res.data.authorization_url) {
            window.location.href = res.data.authorization_url;
          } else {
            throw new Error("init failed");
          }
        })
        .catch(function () {
          payBtn.disabled = false;
          payBtn.textContent = "Pay with Paystack";
          toast("Could not open payment. Check your connection and try again.");
        });
    });
  }

  // Paystack return: ?payment=return&reference=SVK-... (Paystack appends reference).
  // Retrieval form is always visible; return params just prefill the reference.
  var returnParams = new URLSearchParams(window.location.search);
  var returnRef = returnParams.get("reference") || returnParams.get("trxref") || "";
  var refInput = $("retrieve-reference");
  if (refInput && returnRef) refInput.value = returnRef;
  if (returnParams.get("payment") === "return") {
    toast("Payment return detected — enter your checkout email to retrieve your key.");
  }
  var retrieveBtn = $("retrieve-btn");
  if (retrieveBtn) {
    retrieveBtn.addEventListener("click", async function () {
      var ref = (($("retrieve-reference") || {}).value || "").trim();
      var email = $("retrieve-email").value.trim().toLowerCase();
      var msg = $("retrieve-msg");
      if (!ref || !email) { msg.textContent = "Enter your payment reference and buyer email."; msg.className = "unlock-msg bad"; return; }
      retrieveBtn.disabled = true;
      // Webhook race: Paystack may return the buyer before charge.success lands.
      // Poll 4x, 5s apart, on 404/network errors before giving up.
      for (var attempt = 1; attempt <= 4; attempt++) {
        try {
          var r = await fetch(L.CONFIG.paystackRetrieveUrl, {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({ reference: ref, email: email })
          });
          var data = await r.json().catch(function () { return {}; });
          if (r.ok && data.license_key) {
            $("license-input").value = data.license_key;
            msg.textContent = "Your key: " + data.license_key;
            msg.className = "unlock-msg ok";
            if (L.validateLicenseKey(data.license_key)) setUnlocked(true);
            break;
          }
          if (r.status === 404 && attempt < 4) {
            msg.textContent = "Payment processing — waiting for Paystack confirmation… retry " + attempt + "/4";
            msg.className = "unlock-msg";
            await new Promise(function (res) { setTimeout(res, 5000); });
            continue;
          }
          msg.textContent = (data.error || "No paid order found for that reference and email.") + " Payment confirmation can lag a few minutes — try again shortly with the same reference and email.";
          msg.className = "unlock-msg bad";
          break;
        } catch (e) {
          if (attempt < 4) {
            msg.textContent = "Network hiccup — retrying… (" + attempt + "/4)";
            msg.className = "unlock-msg";
            await new Promise(function (res) { setTimeout(res, 5000); });
            continue;
          }
          msg.textContent = "Could not reach the license server. Try again in a minute.";
          msg.className = "unlock-msg bad";
          break;
        }
      }
      retrieveBtn.disabled = false;
    });
  }
  $("buy-btn").addEventListener("click", openBuy);
  $("veil-buy-link").addEventListener("click", function (ev) { ev.preventDefault(); openBuy(); });
  $("buy-dialog-close").addEventListener("click", function () { $("buy-dialog").close(); });

  function setUnlocked(unlocked) {
    $("pack-locked").hidden = unlocked;
    $("pack-unlocked").hidden = !unlocked;
    if (unlocked) storeSet("svk_pack_unlocked", true);
  }
  if (storeGet("svk_pack_unlocked", false)) setUnlocked(true);

  $("unlock-form").addEventListener("submit", function (ev) {
    ev.preventDefault();
    var key = $("license-input").value;
    var msg = $("unlock-msg");
    if (L.validateLicenseKey(key)) {
      setUnlocked(true);
      msg.textContent = "Pack unlocked ✓";
      msg.className = "unlock-msg ok";
      toast("Funding Pack unlocked. Karibu sana!");
      scrollToEl($("pack-unlocked"));
    } else {
      msg.textContent = "That key does not validate. Check for typos (format KEF-XXXXXX-XXXXXX).";
      msg.className = "unlock-msg bad";
    }
  });

  /* ---- Letter generator (native validation; novalidate removed in HTML) ---- */
  $("letter-form").addEventListener("submit", function (ev) {
    ev.preventDefault();
    var name = $("f-name").value.trim();
    var reg = $("f-reg").value.trim();
    var institution = $("f-institution").value.trim();
    if (!name || !reg || !institution) {
      toast("Fill name, registration number and institution first — the letter needs them.");
      (!name ? $("f-name") : !reg ? $("f-reg") : $("f-institution")).focus();
      return;
    }
    var letter = L.buildAppealLetter({
      name: name,
      regNumber: reg,
      institution: institution,
      batch: $("f-batch").value,
      phone: $("f-phone").value,
      email: $("f-email").value,
      issue: $("f-issue").value,
      date: new Date().toLocaleDateString("en-KE", { day: "numeric", month: "long", year: "numeric" })
    });
    $("letter-out").value = letter;
    $("letter-out-wrap").hidden = false;
    document.body.classList.add("has-letter");
    toast("Letter ready — copy it or print to PDF.");
  });
  $("letter-copy").addEventListener("click", function () {
    var ta = $("letter-out");
    ta.select();
    function done(ok) {
      toast(ok ? "Letter copied to clipboard." : "Copy was blocked — long-press the letter text to copy manually.");
    }
    if (navigator.clipboard && navigator.clipboard.writeText) {
      navigator.clipboard.writeText(ta.value).then(function () { done(true); }, function () { done(false); });
    } else {
      var ok = false;
      try { ok = document.execCommand("copy"); } catch (e) { ok = false; }
      done(ok);
    }
  });
  $("letter-print").addEventListener("click", function () {
    $("print-text").textContent = $("letter-out").value;
    document.body.classList.add("has-letter");
    window.print();
  });

  /* ---- TEFA calculator (free) + printable report (pack) ---- */
  var lastCalc = null;
  function readCalcInputs() {
    return {
      completionMonth: $("calc-completion").value,
      balance: Number($("calc-balance").value) || 0,
      grossMonthly: Number($("calc-salary").value) || 0,
      allowancesMonthly: Number($("calc-allowances").value) || 0,
      employed: $("calc-employed").value
    };
  }
  $("calc-form").addEventListener("submit", function (ev) {
    ev.preventDefault();
    var inp = readCalcInputs();
    lastCalc = inp;
    var grace = L.graceEnds(inp.completionMonth);
    var caps = L.deductionCaps(inp.grossMonthly, inp.allowancesMonthly);
    var monthsBase = L.monthsBaseFor(caps, inp.employed);
    var months = L.monthsToClear(inp.balance, monthsBase);
    var box = $("calc-result");
    box.className = "result show warn";
    $("calc-pill").textContent = "Estimate — verify in gazette";
    $("calc-pill").className = "pill warn";
    var lines = [];
    lines.push(grace
      ? "Grace period ends: " + grace.bill12 + " (Bill-stage 12 months, worst case) or " + grace.signed24 + " (signed-Act summary, 24 months). The published figures conflict — plan using the earlier date."
      : "Enter your completion month to calculate grace-period end dates.");
    lines.push("Monthly deduction caps: " + L.formatKes(caps.cap15Gross) + " at 15% of gross" +
      (inp.allowancesMonthly > 0 ? ", " + L.formatKes(caps.cap15WithAllowances) + " at 15% if allowances count in the base" : "") +
      ", vs " + L.formatKes(caps.cap25Gross) + " at the Bill-stage 25%.");
    lines.push("Interest at the 4%/yr cap on " + L.formatKes(inp.balance) + " is about " + L.formatKes(L.annualInterest(inp.balance, 4)) + " per year (simple estimate).");
    if (inp.employed !== "no") {
      lines.push(months !== null
        ? "Ignoring interest, your balance clears in about " + months + " months at the 15% cap."
        : "Enter a balance and salary to estimate months to clear.");
    }
    if (inp.employed === "no") lines.push("Not currently employed: no employer deductions now — but the grace clock and interest still run under the summaries. Keep your HELB statement handy.");
    if (inp.employed === "self") lines.push("Self-employed: there is no employer to deduct from, so expect direct-payment arrangements under TEFA — confirm the exact channel in the gazetted regulations.");
    var ul = $("calc-lines");
    ul.innerHTML = "";
    lines.forEach(function (ln) {
      var li = document.createElement("li");
      li.textContent = ln;
      ul.appendChild(li);
    });
    scrollToEl(box);
  });

  var reportBtn = $("report-print-btn");
  if (reportBtn) {
    reportBtn.addEventListener("click", function () {
      if (!lastCalc) { toast("Run the free TEFA calculator above first, then print your report."); scrollToEl($("calc-form")); return; }
      var report = L.buildTefaReport({
        completionMonth: lastCalc.completionMonth,
        balance: lastCalc.balance,
        grossMonthly: lastCalc.grossMonthly,
        allowancesMonthly: lastCalc.allowancesMonthly,
        generatedDate: new Date().toLocaleDateString("en-KE", { day: "numeric", month: "long", year: "numeric" })
      });
      $("print-text").textContent = report;
      document.body.classList.add("has-letter");
      window.print();
    });
  }

  /* ---- Checklist persistence ---- */
  var savedChecks = storeGet("svk_checklist", {});
  document.querySelectorAll("[data-check]").forEach(function (cb) {
    var key = cb.getAttribute("data-check");
    cb.checked = !!savedChecks[key];
    cb.addEventListener("change", function () {
      savedChecks[key] = cb.checked;
      storeSet("svk_checklist", savedChecks);
    });
  });
