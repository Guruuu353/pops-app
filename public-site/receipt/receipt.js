/* Patte Conservation — receipt page.
 * Everything shown here comes from the server (/api/receipt.php). Nothing is trusted from browser storage;
 * localStorage is only used to remember links to the visitor's own recent receipts. */
(function () {
  "use strict";

  var app = document.getElementById("app");
  var params = new URLSearchParams(location.search);
  var ref = (params.get("reference") || params.get("trxref") || params.get("ref") || "").trim();

  var pollTimer = null;
  var startedAt = Date.now();
  var shownState = "";
  var netFails = 0;

  /* ── helpers ── */
  function esc(s) {
    return String(s == null ? "" : s).replace(/[&<>"']/g, function (c) {
      return { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c];
    });
  }
  function money(n, cur) {
    return (cur || "KES") + " " + Number(n).toLocaleString("en-KE", { minimumFractionDigits: 2, maximumFractionDigits: 2 });
  }
  function whole(n) { return Number(n).toLocaleString("en-KE", { maximumFractionDigits: 0 }); }
  function fmtDT(iso) {
    if (!iso) return "";
    var d = new Date(iso);
    if (isNaN(d)) return "";
    return d.toLocaleString("en-KE", { timeZone: "Africa/Nairobi", day: "numeric", month: "long", year: "numeric", hour: "2-digit", minute: "2-digit", hour12: false }) + " EAT";
  }
  function fmtVisit(ymd) {
    var m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(ymd || "");
    if (!m) return ymd || "";
    return new Date(+m[1], +m[2] - 1, +m[3]).toLocaleDateString("en-KE", { weekday: "long", day: "numeric", month: "long", year: "numeric" });
  }
  function kv(label, value) {
    return value ? '<div class="kv"><small>' + esc(label) + "</small><b>" + esc(value) + "</b></div>" : "";
  }
  function toast(msg) {
    var t = document.querySelector(".toast");
    if (!t) { t = document.createElement("div"); t.className = "toast"; t.setAttribute("role", "status"); document.body.appendChild(t); }
    t.textContent = msg;
    t.classList.add("show");
    setTimeout(function () { t.classList.remove("show"); }, 2200);
  }
  function setView(state, html) {
    shownState = state;
    app.innerHTML = html;
    var h = app.querySelector("h1");
    if (h) { h.setAttribute("tabindex", "-1"); }
    window.scrollTo({ top: 0 });
  }

  /* ── recent receipts (convenience only) ── */
  var KEY = "patte_recent_receipts";
  function recent() { try { return JSON.parse(localStorage.getItem(KEY) || "[]") || []; } catch (e) { return []; } }
  function remember(v) {
    try {
      var list = recent().filter(function (x) { return x.reference !== v.reference; });
      list.unshift({ reference: v.reference, receipt_no: v.receipt_no, amount: v.amount, currency: v.currency, paid_at: v.paid_at, kind: v.kind });
      localStorage.setItem(KEY, JSON.stringify(list.slice(0, 8)));
    } catch (e) { /* storage unavailable: fine */ }
  }

  /* ── views ── */
  function findForm(note) {
    var r = recent();
    var list = r.length
      ? '<div class="recent"><h2>Your recent receipts on this device</h2>' +
        r.map(function (x) {
          return '<a href="/receipt/?reference=' + encodeURIComponent(x.reference) + '"><span>' + esc(x.receipt_no) + " · " +
            esc(x.kind === "fees" ? "Conservation fees" : "Donation") + "</span><span>" + esc(money(x.amount, x.currency)) + "</span></a>";
        }).join("") + "</div>"
      : "";
    return '<section class="panel center"><h1>Find your receipt</h1>' +
      (note ? '<p class="muted">' + esc(note) + "</p>" : "<p>Enter the payment reference you received after paying (it starts with <b>PC-</b>).</p>") +
      '<form class="find" id="findForm"><input name="ref" placeholder="PC-XXXXXXXXXXXXXXXXXXXXXXXX" autocomplete="off" autocapitalize="characters" spellcheck="false" required aria-label="Payment reference" />' +
      '<button class="btn" type="submit">Find</button></form>' + list +
      '<div class="row"><a class="btn ghost" href="/fees/">Pay conservation fees</a><a class="btn ghost" href="/donate/">Make a donation</a></div></section>';
  }
  function bindFind() {
    var f = document.getElementById("findForm");
    if (f) f.addEventListener("submit", function (e) {
      e.preventDefault();
      var v = f.elements.ref.value.trim();
      if (v) location.href = "/receipt/?reference=" + encodeURIComponent(v);
    });
  }

  function showPending(v) {
    var mp = v.method === "M-Pesa";
    var html = '<section class="panel center"><div class="pulse" aria-hidden="true">' + (mp ? "📱" : "🔐") + "</div>" +
      "<h1>" + (mp ? "Waiting for your M-Pesa approval" : "Confirming your payment") + "</h1>" +
      "<p>" + (mp
        ? "We sent a payment request for <b>" + esc(money(v.amount, v.currency)) + "</b>" + (v.payer.phone ? " to <b>" + esc(v.payer.phone) + "</b>" : "") + "."
        : "We are confirming <b>" + esc(money(v.amount, v.currency)) + "</b> with Paystack. This usually takes a few seconds.") + "</p>" +
      (mp ? '<ol class="steps"><li><b>1</b><span>Look for the M-Pesa prompt on your phone.</span></li><li><b>2</b><span>Check the amount, then enter your M-Pesa PIN.</span></li><li><b>3</b><span>Stay on this page — your receipt appears automatically.</span></li></ol>' : "") +
      '<p class="small muted" id="pendingHint">Checking… <span class="timer" id="timer">0:00</span></p>' +
      '<div class="ref" title="Payment reference">' + esc(v.reference) + "</div>" +
      '<p class="small muted">Keep this page open or bookmark it — your receipt will always be available at this address.</p>' +
      '<div class="row"><button class="btn ghost" id="checkNow" type="button">Check again</button></div></section>';
    setView("pending", html);
    document.getElementById("checkNow").addEventListener("click", function () { load(true); });
    tickTimer();
  }
  function tickTimer() {
    var el = document.getElementById("timer");
    if (!el) return;
    var s = Math.floor((Date.now() - startedAt) / 1000);
    el.textContent = Math.floor(s / 60) + ":" + String(s % 60).padStart(2, "0");
    var hint = document.getElementById("pendingHint");
    if (hint && s > 200 && !hint.dataset.long) {
      hint.dataset.long = "1";
      hint.innerHTML = 'Still waiting. If you approved the request it can take a little longer — we keep checking. If no prompt reached your phone, <a href="/fees/">start again</a>. <span class="timer" id="timer"></span>';
    }
    setTimeout(tickTimer, 1000);
  }

  function showFailed(v) {
    var back = v.kind === "donate" ? "/donate/" : "/fees/";
    setView("failed", '<section class="panel center"><div class="icon-circle bad" aria-hidden="true">✕</div><h1>Payment not completed</h1>' +
      "<p>" + esc(v.message || "The payment was cancelled or declined, so you have not been charged.") + "</p>" +
      '<p class="small muted">If money left your account, please contact us with this reference and we will sort it out quickly.</p>' +
      '<div class="ref">' + esc(v.reference) + '</div><div class="row"><a class="btn" href="' + back + '">Try again</a>' +
      '<a class="btn ghost" href="mailto:' + esc(v.issuer.email) + "?subject=" + encodeURIComponent("Payment " + v.reference) + '">Contact us</a></div></section>');
  }
  function showReview(v) {
    setView("review", '<section class="panel center"><div class="icon-circle warn" aria-hidden="true">!</div><h1>We are checking your payment</h1>' +
      "<p>Your payment reached us, but it needs a quick manual check before we can issue a receipt. We will email <b>" + esc(v.payer.email) + "</b> once it is confirmed.</p>" +
      '<div class="ref">' + esc(v.reference) + '</div><div class="row"><a class="btn ghost" href="mailto:' + esc(v.issuer.email) + "?subject=" + encodeURIComponent("Payment " + v.reference) + '">Contact us</a></div></section>');
  }
  function showReversed(v) {
    setView("reversed", '<section class="panel center"><div class="icon-circle warn" aria-hidden="true">↺</div><h1>This payment was reversed</h1>' +
      "<p>This payment has been refunded or reversed, so the receipt is no longer valid.</p>" +
      '<div class="ref">' + esc(v.reference) + '</div><div class="row"><a class="btn ghost" href="mailto:' + esc(v.issuer.email) + '">Contact us</a></div></section>');
  }


  /* ── send / share: WhatsApp (any country), email, copy link, device share ── */
  var COUNTRIES = [["Kenya","254","KE"],["Uganda","256"],["Tanzania","255"],["Rwanda","250"],["Burundi","257"],["Ethiopia","251"],["Somalia","252"],["South Sudan","211"],["DR Congo","243"],["Zambia","260"],["South Africa","27"],["Nigeria","234"],["Ghana","233"],["Egypt","20"],["United Kingdom","44"],["Ireland","353"],["United States / Canada","1"],["Germany","49"],["France","33"],["Italy","39"],["Spain","34"],["Netherlands","31"],["Switzerland","41"],["Sweden","46"],["Norway","47"],["Denmark","45"],["Belgium","32"],["Portugal","351"],["United Arab Emirates","971"],["Saudi Arabia","966"],["Qatar","974"],["India","91"],["China","86"],["Japan","81"],["Australia","61"],["New Zealand","64"],["Brazil","55"]];
  function shareText(v) { return "Patte Conservation receipt " + v.receipt_no + " — " + money(v.amount, v.currency) + ". View or download it here: " + (v.receipt_url || location.href); }
  function openShare(v) {
    var old = document.getElementById("shareDlg"); if (old) old.remove();
    var d = document.createElement("div"); d.id = "shareDlg"; d.className = "dlg no-print"; d.setAttribute("role", "dialog"); d.setAttribute("aria-modal", "true"); d.setAttribute("aria-label", "Send this receipt");
    d.innerHTML = '<div class="dlg-box"><button class="dlg-x" type="button" aria-label="Close">×</button><h2>Send this receipt</h2>' +
      '<label>WhatsApp number<span class="phone"><select id="shCc" aria-label="Country code">' + COUNTRIES.map(function (c) { return '<option value="' + c[1] + '">' + esc(c[0]) + " (+" + c[1] + ")</option>"; }).join("") + '</select><input id="shNum" type="tel" inputmode="tel" placeholder="712 345 678" autocomplete="tel-national"></span></label>' +
      '<div class="dlg-row"><button class="btn" type="button" id="shWa">Send on WhatsApp</button><button class="btn ghost" type="button" id="shWa2">Choose a WhatsApp contact</button></div>' +
      '<label>Email address<input id="shMail" type="email" placeholder="name@example.com" value="' + esc(v.payer.email || "") + '"></label>' +
      '<div class="dlg-row"><button class="btn" type="button" id="shSend">' + (v.payer.email ? "Email me the receipt" : "Open in my email app") + '</button><button class="btn ghost" type="button" id="shMailto">Open in my email app</button></div>' +
      '<div class="dlg-row"><button class="btn ghost" type="button" id="shCopy">Copy link</button>' + (navigator.share ? '<button class="btn ghost" type="button" id="shNative">Other apps…</button>' : "") + "</div>" +
      '<p class="dlg-msg small muted" id="shMsg" role="status"></p></div>';
    document.body.appendChild(d);
    var $ = function (id) { return document.getElementById(id); }, msg = function (t) { $("shMsg").textContent = t; };
    function close() { d.remove(); document.removeEventListener("keydown", onKey); }
    function onKey(e) { if (e.key === "Escape") close(); }
    document.addEventListener("keydown", onKey);
    d.addEventListener("click", function (e) { if (e.target === d || e.target.className === "dlg-x") close(); });
    var txt = shareText(v);
    $("shWa").addEventListener("click", function () {
      var n = $("shNum").value.replace(/[^\d]/g, "").replace(/^0+/, ""), cc = $("shCc").value;
      if ($("shNum").value.trim().charAt(0) === "+") { cc = ""; }
      if (n.length < 6) { msg("Enter the WhatsApp number first."); return; }
      window.open("https://wa.me/" + cc + n + "?text=" + encodeURIComponent(txt), "_blank", "noopener");
    });
    $("shWa2").addEventListener("click", function () { window.open("https://wa.me/?text=" + encodeURIComponent(txt), "_blank", "noopener"); });
    $("shMailto").addEventListener("click", function () {
      var to = $("shMail").value.trim();
      location.href = "mailto:" + encodeURIComponent(to) + "?subject=" + encodeURIComponent("Patte Conservation receipt " + v.receipt_no) + "&body=" + encodeURIComponent(txt);
    });
    $("shSend").addEventListener("click", function () {
      if (!v.payer.email) { $("shMailto").click(); return; }
      var b = $("shSend"); b.disabled = true; msg("Sending…");
      fetch("/api/receipt-email", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ reference: v.reference }) })
        .then(function (r) { return r.json().catch(function () { return {}; }); })
        .then(function (j) { b.disabled = false; msg(j.success ? j.message : (j.message || "Email could not be sent here.") + " Use “Open in my email app” instead."); })
        .catch(function () { b.disabled = false; msg("Could not reach the server. Use “Open in my email app” instead."); });
    });
    $("shCopy").addEventListener("click", function () {
      var url = v.receipt_url || location.href;
      if (navigator.clipboard && navigator.clipboard.writeText) navigator.clipboard.writeText(url).then(function () { msg("Link copied."); }, function () { window.prompt("Copy this link", url); });
      else window.prompt("Copy this link", url);
    });
    if ($("shNative")) $("shNative").addEventListener("click", function () { navigator.share({ title: "Patte Conservation receipt " + v.receipt_no, text: txt, url: v.receipt_url || location.href }).catch(function () {}); });
    $("shNum").focus();
  }

  function showReceipt(v, qr) {
    remember(v);
    var items = (v.items || []).map(function (it) {
      return "<tr><td>" + esc(it.label) + (it.group ? "<small>" + esc(it.group) + "</small>" : "") + "</td>" +
        '<td data-l="Qty">× ' + esc(it.qty) + "</td>" +
        '<td data-l="Unit">' + esc(it.unit_currency + " " + whole(it.unit)) + "</td>" +
        '<td class="amt">' + esc(money(it.subtotal_kes)) + "</td></tr>";
    }).join("");

    var detailBlock = v.kind === "fees" && v.booking
      ? '<div class="r-sec"><h2>Visit details</h2><div class="grid">' + kv("Boat / vessel", v.booking.vessel) + kv("Visit date", fmtVisit(v.booking.visit_date)) + kv("Total visitors / units", String(v.pax)) + "</div></div>"
      : v.purpose ? '<div class="r-sec"><h2>' + (v.kind === "donate" ? "Donation" : "Payment for") + '</h2><div class="grid">' + kv("Purpose", v.purpose) + "</div></div>" : "";

    if (!items && v.kind === "donate") items = '<tr><td>' + esc(v.purpose || "Donation") + '</td><td></td><td></td><td class="amt">' + esc(money(v.amount)) + "</td></tr>";
    var donate = !(v.items && v.items.length);
    var table = items
      ? '<div class="r-sec"><h2>Breakdown</h2><table class="items' + (donate ? " simple" : "") + '"><thead><tr><th>' + (donate ? "Description" : "Category") + "</th><th>Qty</th><th>Unit price</th><th>Amount (KES)</th></tr></thead><tbody>" + items + "</tbody></table>" +
        '<div class="total"><span>TOTAL PAID</span><b>' + esc(money(v.amount, v.currency)) + "</b></div>" +
        (v.has_usd && v.fx_rate ? '<p class="note">USD-priced categories are charged in Kenya shillings at ' + esc(Number(v.fx_rate).toFixed(2)) + " KES per USD.</p>" : "") + "</div>"
      : "";

    var pdf = "/receipt/pdf?reference=" + encodeURIComponent(v.reference);
    var html =
      '<div class="toolbar no-print">' +
        '<a class="btn" href="' + pdf + '" id="dl">⬇ Download PDF</a>' +
        '<button class="btn ghost" type="button" id="print">🖨 Print</button>' +
        '<button class="btn ghost" type="button" id="share">↗ Send / share</button>' +
      "</div>" +
      '<div class="saved-note no-print"><span aria-hidden="true">🔖</span><span>This receipt is saved. You can come back to it any time from this page\'s link — bookmark it or share it. Show the PDF or QR code to our rangers when you visit.</span></div>' +
      '<article class="receipt" aria-label="Payment receipt ' + esc(v.receipt_no) + '">' +
        '<div class="r-head"><div class="r-logo"><img src="/home/logo.png" alt="" /></div>' +
        '<div class="r-org"><strong>' + esc(v.issuer.name) + "</strong><span>Community Marine Conservation<br>" + esc(v.issuer.location) + "</span></div>" +
        '<div class="r-no"><small>OFFICIAL PAYMENT RECEIPT</small><b>' + esc(v.receipt_no) + "</b><span>" + esc(fmtDT(v.paid_at)) + "</span></div></div>" +
        '<div class="r-hero"><div><span class="badge">✓ PAID IN FULL</span><div class="r-amount">' + esc(money(v.amount, v.currency)) + "</div>" +
        '<div class="r-via">Paid via ' + esc(v.method) + (v.instrument ? " · " + esc(v.instrument) : "") + "</div>" +
        (v.original && v.original.currency !== "KES" ? '<div class="r-via sub">You chose ' + esc(money(v.original.amount, v.original.currency)) + " · rate " + esc(Number(v.original.rate).toFixed(2)) + " KES per " + esc(v.original.currency) + "</div>" : "") + "</div>" +
        (qr ? '<div class="qr" title="Scan to verify this receipt">' + qr + "Scan to verify</div>" : "") + "</div>" +
        '<div class="r-sec"><h2>Paid by</h2><div class="grid">' + kv("Name", v.payer.name) + kv("Email", v.payer.email) + kv("Phone", v.payer.phone) + "</div></div>" +
        '<div class="r-sec"><h2>Payment</h2><div class="grid">' + kv("Reference", v.reference) + kv("Paid on", fmtDT(v.paid_at)) + kv("Verification code", v.verify_code) + kv("Method", v.method) + (v.recorded_by ? kv("Recorded by", v.recorded_by) : "") + (v.verified ? kv("Confirmed by our team", fmtDT(v.verified.at) + " · " + v.verified.by) : "") + "</div></div>" +
        detailBlock + table +
        '<div class="tear"></div><div class="r-foot"><b>Verify this receipt</b><a class="vlink" href="' + esc(v.verify_url) + '">' + esc(v.verify_url) + "</a>" +
        "Questions? " + esc(v.issuer.email) + " · " + esc(v.issuer.phone) + "<br>Generated electronically — valid without a signature. Payments processed securely by Paystack.</div>" +
      "</article>";
    setView("success", html);

    document.getElementById("print").addEventListener("click", function () { window.print(); });
    document.getElementById("share").addEventListener("click", function () { openShare(v); });
    document.title = "Receipt " + v.receipt_no + " — Patte Conservation";
  }

  /* ── loading / polling ── */
  function schedule(ms) { clearTimeout(pollTimer); pollTimer = setTimeout(function () { load(false); }, ms); }

  function load(manual) {
    clearTimeout(pollTimer);
    var btn = document.getElementById("checkNow");
    if (btn && manual) { btn.disabled = true; }
    fetch("/api/receipt.php?reference=" + encodeURIComponent(ref), { cache: "no-store", headers: { Accept: "application/json" } })
      .then(function (res) { return res.json().catch(function () { return null; }).then(function (j) { return { status: res.status, body: j }; }); })
      .then(function (r) {
        netFails = 0;
        if (btn) btn.disabled = false;
        if (r.status === 404 || r.status === 422) {
          setView("notfound", findForm((r.body && r.body.message) || "We could not find that payment."));
          bindFind();
          return;
        }
        if (r.status === 429) { schedule(8000); return; }
        if (!r.body || !r.body.success) { schedule(6000); return; }
        var v = r.body.receipt;
        switch (v.status) {
          case "success": showReceipt(v, r.body.receipt.qr_svg); break;
          case "failed": showFailed(v); break;
          case "reversed": showReversed(v); break;
          case "review": showReview(v); break;
          default:
            if (shownState !== "pending") { startedAt = Date.now(); showPending(v); }
            var age = Date.now() - startedAt;
            if (age < 15 * 60 * 1000) schedule(age < 4 * 60 * 1000 ? 3000 : 10000);
            else { var h = document.getElementById("pendingHint"); if (h) h.textContent = "We stopped checking automatically. Use “Check again” or come back to this page later."; }
        }
      })
      .catch(function () {
        netFails++;
        if (btn) btn.disabled = false;
        if (shownState === "") {
          setView("neterr", '<section class="panel center"><div class="icon-circle warn" aria-hidden="true">!</div><h1>Connection problem</h1><p>We could not reach the server. Your payment is not affected.</p><div class="row"><button class="btn" id="retry" type="button">Try again</button></div></section>');
          document.getElementById("retry").addEventListener("click", function () { shownState = ""; load(true); });
        } else {
          schedule(Math.min(15000, 3000 * netFails));
        }
      });
  }

  if (!ref) {
    setView("find", findForm(""));
    bindFind();
  } else if (!/^[A-Za-z0-9._=-]{5,100}$/.test(ref)) {
    setView("find", findForm("That reference does not look right. Please check and try again."));
    bindFind();
  } else {
    load(false);
  }
})();
