/* UI wiring for the HELB Batch + TEFA Transition Checker.
 * All processing is local; nothing is sent to a server.
 */
(function () {
  "use strict";
  var L = window.HelbLogic;
  if (!L) return;

  var $ = function (id) { return document.getElementById(id); };
  var toastTimer = null;

  function toast(msg) {
    var t = $("toast");
    t.textContent = msg;
    t.classList.add("show");
    clearTimeout(toastTimer);
    toastTimer = setTimeout(function () { t.classList.remove("show"); }, 3200);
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

  var lastBatchResult = null;
  var lastInstitution = "";

  /* ---- Batch checker ---- */
  function renderReasons() {
    var ul = $("batch-reasons");
    ul.innerHTML = "";
    L.DELAY_REASONS.forEach(function (r) {
      var li = document.createElement("li");
      var b = document.createElement("strong");
      b.textContent = r.title + " — ";
      li.appendChild(b);
      li.appendChild(document.createTextNode(r.body));
      ul.appendChild(li);
    });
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
    } else if (r.found && r.status === "disbursed") {
      box.classList.add("ok");
      pill.textContent = "Listed as disbursed";
      pill.className = "pill";
      $("batch-headline").textContent = r.headline;
      $("batch-body").textContent = "Listed as processed/disbursed does not always mean the money has landed. Confirm on your portal loan report or dial *642#, then check with your institution's finance office if the money still has not reflected after their normal clearing window.";
      $("batch-note").textContent = "Batch list as at " + r.asAt + " (secondary reports). Verify on the official portal — lists go stale.";
    } else if (r.found && r.status === "disputed") {
      box.classList.add("warn");
      pill.textContent = "Reports disagree";
      pill.className = "pill warn";
      $("batch-headline").textContent = r.headline;
      $("batch-body").textContent = r.note;
      $("batch-note").textContent = "Batch list as at " + r.asAt + ". Do not queue at the bank on a disputed list — check the portal first.";
    } else {
      box.classList.add("warn");
      pill.textContent = "Not in the 4 Dec list";
      pill.className = "pill warn";
      $("batch-headline").textContent = r.headline;
      $("batch-body").textContent = "That is common right now: HELB attributed delays on 10 Dec 2026 to expired approved funding periods and unconfirmed institutional enrolment. Work the reasons below, starting with enrolment confirmation at your institution.";
      $("batch-note").textContent = "If someone offers to 'fast-track' this batch for KSh 500, that is the documented scam — see the Scam Shield below.";
    }
    renderReasons();
    box.scrollIntoView({ behavior: "smooth", block: "nearest" });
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
    x.fillText("HELB BATCH CHECKER KE", 60, 105);
    x.font = "600 34px system-ui, Arial";
    x.fillStyle = "#57e6a3";
    x.fillText("Batch " + lastBatchResult.batch + (lastInstitution ? " · " + lastInstitution : ""), 60, 165);
    x.fillStyle = "#e8f1f8";
    x.font = "400 36px system-ui, Arial";
    var y = wrapText(x, lastBatchResult.headline, 60, 240, 1080, 48);
    x.font = "400 28px system-ui, Arial";
    x.fillStyle = "#9fb8cc";
    wrapText(x, "HELB services are FREE. Never pay KSh 500 to fast-track your loan — that is the scam. Verify on the portal or *642#.", 60, y + 36, 1080, 40);
    x.fillStyle = "#57e6a3";
    x.font = "700 30px system-ui, Arial";
    x.fillText("helb-tefa-checker-ke · checked " + new Date().toISOString().slice(0, 10), 60, 572);
    var a = document.createElement("a");
    a.download = "helb-batch-" + lastBatchResult.batch + ".png";
    a.href = c.toDataURL("image/png");
    a.click();
    toast("Share card downloaded — drop it in the comrades' group.");
  });

  /* ---- TEFA branches ---- */
  function renderBranch(key) {
    var b = L.tefaBranch(key);
    if (!b) return;
    $("tefa-branch-title").textContent = b.title;
    var ul = $("tefa-branch-points");
    ul.innerHTML = "";
    b.points.forEach(function (p) {
      var li = document.createElement("li");
      li.textContent = p;
      ul.appendChild(li);
    });
    document.querySelectorAll(".tab").forEach(function (t) {
      t.setAttribute("aria-selected", t.getAttribute("data-branch") === key ? "true" : "false");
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
    else if (r.verdict === "empty") { box.classList.add("warn"); pill.textContent = "Nothing checked"; pill.className = "pill warn"; }
    else { box.classList.add("ok"); pill.textContent = "No known patterns"; pill.className = "pill"; }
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
  });

  /* ---- Buy / unlock ---- */
  function openBuy() {
    if (L.CONFIG.checkoutUrl) {
      window.open(L.CONFIG.checkoutUrl, "_blank", "noopener");
      return;
    }
    var dlg = $("buy-dialog");
    if (typeof dlg.showModal === "function") dlg.showModal();
    else toast("Payments opening this week — leave your contact in the unlock form note.");
  }
  $("buy-btn").addEventListener("click", openBuy);
  $("veil-buy-link").addEventListener("click", function (ev) { ev.preventDefault(); openBuy(); });
  $("buy-dialog-close").addEventListener("click", function () { $("buy-dialog").close(); });
  $("waitlist-form").addEventListener("submit", function (ev) {
    ev.preventDefault();
    var contact = $("waitlist-contact").value.trim();
    if (!contact) return;
    var list = storeGet("svk_waitlist", []);
    list.push({ contact: contact, at: new Date().toISOString(), item: L.CONFIG.packName });
    storeSet("svk_waitlist", list);
    $("buy-dialog").close();
    toast("Asante! Saved on this device — payments open this week. Your key arrives with the payment prompt.");
  });

  function setUnlocked(unlocked) {
    $("pack-locked").hidden = unlocked;
    $("pack-unlocked").hidden = !unlocked;
    if (unlocked) storeSet("svk_pack_unlocked", true);
  }
  if (storeGet("svk_pack_unlocked", false)) setUnlocked(true);

  $("unlock-form").addEventListener("submit", function (ev) {
    ev.preventDefault();
    var key = $("license-input").value;
    if (L.validateLicenseKey(key)) {
      setUnlocked(true);
      $("unlock-msg").textContent = "Pack unlocked ✓";
      $("unlock-msg").style.color = "var(--green-dark)";
      toast("Funding Pack unlocked. Karibu sana!");
      $("pack-unlocked").scrollIntoView({ behavior: "smooth", block: "start" });
    } else {
      $("unlock-msg").textContent = "That key does not validate. Check for typos (format KEF-XXXXXX-XXXXXX).";
      $("unlock-msg").style.color = "var(--red)";
    }
  });

  /* ---- Letter generator ---- */
  $("letter-form").addEventListener("submit", function (ev) {
    ev.preventDefault();
    var letter = L.buildAppealLetter({
      name: $("f-name").value,
      regNumber: $("f-reg").value,
      institution: $("f-institution").value,
      batch: $("f-batch").value,
      phone: $("f-phone").value,
      email: $("f-email").value,
      issue: $("f-issue").value,
      date: new Date().toLocaleDateString("en-KE", { day: "numeric", month: "long", year: "numeric" })
    });
    $("letter-out").value = letter;
    $("letter-out-wrap").hidden = false;
    toast("Letter ready — copy it or print to PDF.");
  });
  $("letter-copy").addEventListener("click", function () {
    var ta = $("letter-out");
    ta.select();
    if (navigator.clipboard && navigator.clipboard.writeText) {
      navigator.clipboard.writeText(ta.value).then(function () { toast("Letter copied to clipboard."); });
    } else {
      document.execCommand("copy");
      toast("Letter copied to clipboard.");
    }
  });
  $("letter-print").addEventListener("click", function () {
    $("print-text").textContent = $("letter-out").value;
    window.print();
  });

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
})();
