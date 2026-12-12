/**
 * donate.js — Patte Conservation Donation System
 * Handles card, M-Pesa, and crypto donation flows.
 * The server saves every payment (name, email, amount…) BEFORE contacting Paystack and builds the
 * receipt from that record, so nothing needs to be kept in the browser. After paying, donors land on
 * /receipt/?reference=… which waits for confirmation and then shows / lets them download the receipt.
 */

const BASE_URL = window.location.origin;

document.addEventListener("DOMContentLoaded", () => {
  let USD_TO_KES = 129.5;
  // The server owns the exchange rate; fetch it so what the donor sees matches what is charged.
  // Currencies the donor can choose. The server owns the rates and converts to KES, so what is shown matches what is charged.
  let RATES = { KES: 1, USD: 129.5, EUR: 150, GBP: 172 };
  const SYMBOL = { KES: "KSh ", USD: "$", EUR: "€", GBP: "£" };
  const PRESETS = { KES: [1000, 5000, 10000, 25000], USD: [10, 50, 100, 250], EUR: [10, 50, 100, 250], GBP: [10, 50, 100, 200] };
  let donCur = "USD";
  let modalCurrency = "USD";
  const fmtAmt = (cur, n) => SYMBOL[cur] + Number(n).toLocaleString("en-KE", { minimumFractionDigits: cur === "KES" ? 0 : 2, maximumFractionDigits: 2 });
  fetch("/api/config.php").then((r) => r.json()).then((c) => {
    if (c?.usd_kes_rate) USD_TO_KES = Number(c.usd_kes_rate);
    if (c?.rates) RATES = { ...RATES, ...c.rates };
    setCurrency(donCur);
  }).catch(() => {});

  /* ─────────────────────────────────────────────
     HEADER SCROLL
  ───────────────────────────────────────────── */
  const header = document.querySelector("header");
  window.addEventListener("scroll", () => {
    header?.classList.toggle("scrolled", window.scrollY > 50);
  });

  /* ─────────────────────────────────────────────
     SIDEBAR (mobile)
  ───────────────────────────────────────────── */
  const hamburger = document.getElementById("hamburger");
  const sidebar = document.getElementById("sidebar");
  const closeBtn = document.getElementById("closeBtn");

  hamburger?.addEventListener("click", () => sidebar?.classList.add("active"));
  closeBtn?.addEventListener("click", () =>
    sidebar?.classList.remove("active"),
  );
  window.addEventListener("click", (e) => {
    if (
      sidebar &&
      hamburger &&
      !sidebar.contains(e.target) &&
      !hamburger.contains(e.target)
    ) {
      sidebar.classList.remove("active");
    }
  });

  /* ─────────────────────────────────────────────
     MODAL ELEMENTS
  ───────────────────────────────────────────── */
  const modal = document.getElementById("paymentModal");
  const closeModalBtn = modal?.querySelector(".modal-close-btn");
  const feeTitle = document.getElementById("feeTitle");
  const feeSubtitle = document.getElementById("feeSubtitle");
  const feeAmountField = document.getElementById("feeAmount");
  const methods = document.querySelectorAll(".method");
  const forms = document.querySelectorAll(".payment-form");

  /* ─────────────────────────────────────────────
     OPEN MODAL
  ───────────────────────────────────────────── */
  function openModal(amountIn, label) {
    if (!modal) return;

    modalCurrency = donCur;
    const amountKES = donCur === "KES" ? Math.round(amountIn) : Math.round(amountIn * RATES[donCur]);

    if (feeTitle) feeTitle.textContent = "Make a Donation";
    if (feeSubtitle)
      feeSubtitle.textContent = label || "Support Marine Conservation";
    if (feeAmountField)
      feeAmountField.textContent = donCur === "KES"
        ? `KES ${amountKES.toLocaleString("en-KE")}`
        : `${fmtAmt(donCur, amountIn)} ${donCur} ≈ KES ${amountKES.toLocaleString("en-KE")}`;

    // The amount is sent in the donor's chosen currency; the server converts it to KES and saves both on the receipt.
    setHidden("cardAmount", String(amountIn));
    setHidden("cardDescription", label || "Donation to Patte Conservation");
    setHidden("mpesaAmount", String(amountIn));
    setHidden("mpesaDescription", label || "Donation to Patte Conservation");

    // Store USD amount for receipt display
    modal.dataset.amountUsd = String(amountIn);
    modal.dataset.amountKes = String(amountKES);
    modal.dataset.label = label || "Donation to Patte Conservation";

    activateMethod("card");
    clearAllFormErrors();

    modal.classList.add("open");
    document.body.style.overflow = "hidden";
  }

  // Quick preset buttons (rebuilt whenever the currency changes)
  function renderPresets() {
    const box = document.getElementById("presetButtons");
    if (!box) return;
    box.innerHTML = "";
    PRESETS[donCur].forEach((n) => {
      const b = document.createElement("button");
      b.type = "button";
      b.className = "pay-btn";
      b.dataset.amount = String(n);
      b.textContent = `Donate ${fmtAmt(donCur, n).replace(/\.00$/, "")}`;
      b.addEventListener("click", () => openModal(n, `Donation — ${donCur} ${n}`));
      box.appendChild(b);
    });
  }

  function setCurrency(cur) {
    if (!RATES[cur]) return;
    donCur = cur;
    document.querySelectorAll("#currencySwitch .cur-btn").forEach((b) => {
      const on = b.dataset.cur === cur;
      b.classList.toggle("active", on);
      b.setAttribute("aria-pressed", on ? "true" : "false");
    });
    const label = document.getElementById("amountLabel");
    if (label) label.textContent = `Donation Amount (${cur})`;
    const sym = document.getElementById("currencySymbol");
    if (sym) sym.textContent = SYMBOL[cur].trim();
    const input = document.getElementById("donationAmount");
    if (input) { input.min = cur === "KES" ? "100" : "1"; input.step = cur === "KES" ? "1" : "0.01"; input.placeholder = cur === "KES" ? "0" : "0.00"; }
    const note = document.getElementById("curNote");
    if (note) note.textContent = cur === "KES" ? "Payments are processed in Kenya shillings." : `Payments are processed in Kenya shillings. Today's rate: 1 ${cur} = KES ${Number(RATES[cur]).toFixed(2)}. Your receipt shows both amounts.`;
    renderPresets();
  }
  document.querySelectorAll("#currencySwitch .cur-btn").forEach((b) => b.addEventListener("click", () => setCurrency(b.dataset.cur)));
  setCurrency(donCur);

  // Custom donation button
  const customDonateBtn = document.getElementById("customDonateBtn");
  customDonateBtn?.addEventListener("click", () => {
    const amountInput = document.getElementById("donationAmount");
    const nameInput = document.getElementById("donorName");
    const emailInput = document.getElementById("donorEmail");

    const amount = parseFloat(amountInput?.value);
    const minAmt = donCur === "KES" ? 100 : 1;
    if (!amount || amount < minAmt) {
      showInlineError(
        amountInput,
        `Please enter a valid donation amount (minimum ${fmtAmt(donCur, minAmt).replace(/\.00$/, "")}).`,
      );
      return;
    }
    clearInlineError(amountInput);

    const emailVal = emailInput?.value?.trim();
    if (emailVal) {
      modal
        ?.querySelectorAll('input[name="email"]')
        .forEach((el) => (el.value = emailVal));
    }

    const name = nameInput?.value?.trim() || "a generous supporter";
    openModal(amount, `Donation from ${name}`);
  });

  /* ─────────────────────────────────────────────
     CLOSE MODAL
  ───────────────────────────────────────────── */
  closeModalBtn?.addEventListener("click", closeModal);
  window.addEventListener("click", (e) => {
    if (e.target === modal) closeModal();
  });
  window.addEventListener("keydown", (e) => {
    if (e.key === "Escape") closeModal();
  });

  function closeModal() {
    modal?.classList.remove("open");
    document.body.style.overflow = "";
    clearAllFormErrors();
    modal?.querySelectorAll(".payBtn").forEach((b) => {
      b.disabled = false;
    });
  }

  /* ─────────────────────────────────────────────
     METHOD SWITCHING
  ───────────────────────────────────────────── */
  methods.forEach((method) => {
    method.addEventListener("click", () =>
      activateMethod(method.dataset.method),
    );
  });

  function activateMethod(name) {
    methods.forEach((m) =>
      m.classList.toggle("active", m.dataset.method === name),
    );
    forms.forEach((f) => f.classList.toggle("show", f.id === name));
  }

  /* ─────────────────────────────────────────────
     HELPERS
  ───────────────────────────────────────────── */
  function setHidden(id, value) {
    const el = document.getElementById(id);
    if (el) el.value = value;
  }

  function showInlineError(inputEl, message) {
    if (!inputEl) return;
    clearInlineError(inputEl);
    inputEl.classList.add("input-error");
    const err = document.createElement("p");
    err.className = "field-error";
    err.textContent = message;
    const wrap =
      inputEl.closest(".phone-input-wrap") ||
      inputEl.closest(".amount-input-wrap");
    (wrap || inputEl).insertAdjacentElement("afterend", err);
  }

  function clearInlineError(inputEl) {
    if (!inputEl) return;
    inputEl.classList.remove("input-error");
    const wrap =
      inputEl.closest(".phone-input-wrap") ||
      inputEl.closest(".amount-input-wrap");
    const sibling = (wrap || inputEl).nextElementSibling;
    if (sibling?.classList.contains("field-error")) sibling.remove();
    inputEl
      .closest(".form-group")
      ?.querySelectorAll(".field-error")
      .forEach((e) => e.remove());
  }

  function clearAllFormErrors() {
    document
      .querySelectorAll(".input-error")
      .forEach((el) => el.classList.remove("input-error"));
    document.querySelectorAll(".field-error").forEach((el) => el.remove());
  }

  /* ─────────────────────────────────────────────
     BUTTON LOADING STATE
  ───────────────────────────────────────────── */
  function setLoading(btn, isLoading) {
    if (!btn) return;
    if (isLoading) {
      if (!btn.dataset.originalLabel) btn.dataset.originalLabel = btn.innerHTML;
      btn.disabled = true;
      btn.innerHTML = `<span class="btn-spinner"></span> Processing…`;
    } else {
      btn.disabled = false;
      if (btn.dataset.originalLabel) {
        btn.innerHTML = btn.dataset.originalLabel;
        delete btn.dataset.originalLabel;
      }
    }
  }

  /* ─────────────────────────────────────────────
     MODAL FEEDBACK BANNER
  ───────────────────────────────────────────── */
  function showModalFeedback(message, type = "error") {
    let fb = modal?.querySelector(".modal-feedback");
    if (!fb) {
      fb = document.createElement("div");
      fb.className = "modal-feedback";
      modal?.querySelector(".modal-content")?.prepend(fb);
    }
    fb.className = `modal-feedback modal-feedback--${type}`;
    fb.textContent = message;
    fb.style.display = "block";
    modal
      ?.querySelector(".modal-content")
      ?.scrollTo({ top: 0, behavior: "smooth" });
    if (type === "success") {
      setTimeout(() => {
        if (fb) fb.style.display = "none";
      }, 6000);
    }
  }

  function hideModalFeedback() {
    const fb = modal?.querySelector(".modal-feedback");
    if (fb) fb.style.display = "none";
  }

  /* ─────────────────────────────────────────────
     ASSET PATH RESOLUTION
  ───────────────────────────────────────────── */
  function resolveAssetPrimary(path) {
    return window.location.origin + path;
  }

  function resolveAssetFallback(path) {
    return BASE_URL + "/" + path.replace(/^\//, "");
  }

  /* ─────────────────────────────────────────────
     CORE: payNow — ONE request only. (Never retry a payment request automatically:
     a retry could start a second M-Pesa prompt or card checkout.)
  ───────────────────────────────────────────── */
  async function payNow(formData, endpoint, submitBtn) {
    hideModalFeedback();
    if (submitBtn?.disabled) return;
    setLoading(submitBtn, true);

    const body = new URLSearchParams({
      source: "donate",
      email: formData.email,
      amount: formData.amount,
      currency: modalCurrency,
      description: formData.description,
      payerName: formData.payerName || "",
      ...(formData.phone ? { phone: formData.phone } : {}),
    });

    try {
      const response = await fetch(endpoint, {
        method: "POST",
        headers: { "Content-Type": "application/x-www-form-urlencoded" },
        body,
      });
      const data = await response.json().catch(() => null);
      if (!response.ok || !data?.success) {
        throw new Error(data?.message || "The payment could not be started. Please try again.");
      }
      if (data.authorization_url) {
        window.location.href = data.authorization_url;           // card → Paystack, then back to /receipt/
        return;
      }
      if (data.receipt_url) {
        showModalFeedback(data.display_text || "Check your phone and enter your M-Pesa PIN.", "success");
        window.location.href = data.receipt_url;                 // M-Pesa → receipt page waits for approval
        return;
      }
      throw new Error("The payment gateway returned an incomplete response.");
    } catch (err) {
      console.error("Donation error:", err);
      showModalFeedback(`${err.message} If the problem continues, please contact us.`, "error");
      setLoading(submitBtn, false);
    }
  }

  /* ─────────────────────────────────────────────
     CARD FORM SUBMISSION
  ───────────────────────────────────────────── */
  const cardForm = document.getElementById("card");
  cardForm?.addEventListener("submit", async (e) => {
    e.preventDefault();

    const emailEl = cardForm.querySelector('input[name="email"]');
    const email = emailEl?.value?.trim();

    if (!email || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
      showInlineError(emailEl, "Please enter a valid email address.");
      return;
    }
    clearInlineError(emailEl);

    const amount = document.getElementById("cardAmount")?.value;
    const description =
      document.getElementById("cardDescription")?.value ||
      "Donation to Patte Conservation";
    const submitBtn = cardForm.querySelector(".payBtn");

    const payerName = (cardForm.querySelector('input[name="payerName"]')?.value || "").trim();
    if (!payerName) {
      showInlineError(cardForm.querySelector('input[name="payerName"]'), "Please enter your name for the receipt.");
      return;
    }

    await payNow(
      { email, amount, description, payerName },
      "/cardpayment/checkout.php",
      submitBtn,
    );
  });

  /* ─────────────────────────────────────────────
     M-PESA FORM SUBMISSION
  ───────────────────────────────────────────── */
  const mpesaForm = document.getElementById("mpesa");
  mpesaForm?.addEventListener("submit", async (e) => {
    e.preventDefault();

    const emailEl = mpesaForm.querySelector('input[name="email"]');
    const phoneEl = document.getElementById("mpesaPhone");

    const email = emailEl?.value?.trim();
    const phone = phoneEl?.value?.trim() || "";
    const nameEl = mpesaForm.querySelector('input[name="payerName"]');
    const payerName = (nameEl?.value || "").trim();

    let valid = true;
    if (!payerName) {
      showInlineError(nameEl, "Please enter your name for the receipt.");
      valid = false;
    } else {
      clearInlineError(nameEl);
    }

    if (!email || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
      showInlineError(emailEl, "Please enter a valid email address.");
      valid = false;
    } else {
      clearInlineError(emailEl);
    }

    const phoneClean = phone.replace(/[\s\-]/g, "");
    if (!phoneClean || !/^(\+?254|0)?[17]\d{8}$/.test(phoneClean)) {
      showInlineError(
        phoneEl,
        "Enter a valid Kenyan M-Pesa number (e.g. 0712 345678).",
      );
      valid = false;
    } else {
      clearInlineError(phoneEl);
    }

    if (!valid) return;

    const amount = document.getElementById("mpesaAmount")?.value;
    const description =
      document.getElementById("mpesaDescription")?.value ||
      "Donation to Patte Conservation";
    const submitBtn = mpesaForm.querySelector(".payBtn");

    await payNow(
      { email, amount, description, phone: phoneClean, payerName },
      "/mpesaapi/initialize.php",
      submitBtn,
    );
  });

  /* ─────────────────────────────────────────────
     CRYPTO: COPY WALLET ADDRESS
  ───────────────────────────────────────────── */
  document.querySelectorAll(".copyWalletBtn").forEach((btn) => {
    btn.addEventListener("click", () => {
      const address = btn
        .closest(".wallets")
        ?.querySelector(".walletText")
        ?.textContent?.trim();
      if (!address) return;
      navigator.clipboard
        .writeText(address)
        .then(() => {
          const saved = btn.innerHTML;
          btn.innerHTML = `<i class="fa-solid fa-check"></i> Copied!`;
          btn.style.background = "#22c55e";
          setTimeout(() => {
            btn.innerHTML = saved;
            btn.style.background = "";
          }, 2500);
        })
        .catch(() => {
          alert("Copy manually: " + address);
        });
    });
  });

  /* ─────────────────────────────────────────────
     CRYPTO: VIEW QR CODE
  ───────────────────────────────────────────── */
  function loadImageWithFallback(imgEl, path, onSuccess) {
    const primary = resolveAssetPrimary(path);
    const fallback = resolveAssetFallback(path);

    imgEl.src = primary;
    imgEl.onload = () => {
      if (onSuccess) onSuccess();
    };
    imgEl.onerror = () => {
      imgEl.src = fallback;
      imgEl.onload = () => {
        if (onSuccess) onSuccess();
      };
      imgEl.onerror = () =>
        console.warn("QR image not found:", primary, fallback);
    };
  }

  document.querySelectorAll(".viewQRBtn").forEach((btn) => {
    btn.addEventListener("click", () => {
      const rawPath = btn.dataset.qr;
      const qrModal = document.getElementById("qrModal");
      const qrImage = document.getElementById("qrImage");
      if (qrImage && qrModal) {
        loadImageWithFallback(qrImage, rawPath, () => {
          qrModal.style.display = "flex";
        });
      }
    });
  });

  /* ─────────────────────────────────────────────
     CRYPTO: DOWNLOAD QR CODE
  ───────────────────────────────────────────── */
  document.querySelectorAll(".downloadQRBtn").forEach((btn) => {
    btn.addEventListener("click", () => {
      const rawPath = btn.dataset.qr;
      const filename = rawPath.split("/").pop();
      const primary = resolveAssetPrimary(rawPath);
      const fallback = resolveAssetFallback(rawPath);

      fetch(primary)
        .then((res) => {
          if (!res.ok) throw new Error("primary failed");
          return res.blob();
        })
        .catch(() =>
          fetch(fallback).then((res) => {
            if (!res.ok) throw new Error("fallback also failed");
            return res.blob();
          }),
        )
        .then((blob) => {
          const url = URL.createObjectURL(blob);
          const link = document.createElement("a");
          link.href = url;
          link.download = filename;
          document.body.appendChild(link);
          link.click();
          document.body.removeChild(link);
          URL.revokeObjectURL(url);
        })
        .catch(() => console.warn("QR download failed:", filename));
    });
  });

  /* ─────────────────────────────────────────────
     WALLET MODAL
  ───────────────────────────────────────────── */
  const openWalletBtn = document.getElementById("openWalletBtn");
  const walletModal = document.getElementById("walletModal");

  openWalletBtn?.addEventListener("click", () => {
    if (walletModal) walletModal.style.display = "flex";
  });

  document.querySelectorAll("[data-close-modal]").forEach((el) => {
    el.addEventListener("click", () => {
      const target = document.getElementById(el.dataset.closeModal);
      if (target) target.style.display = "none";
    });
  });

  [
    document.getElementById("walletModal"),
    document.getElementById("qrModal"),
  ].forEach((m) => {
    m?.addEventListener("click", (e) => {
      if (e.target === m) m.style.display = "none";
    });
  });
});
