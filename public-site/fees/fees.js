/**
 * fees.js — Patte Conservation Fees Payment System
 * The server recalculates the price and saves the booking (name, vessel, date, categories) BEFORE contacting
 * Paystack, then builds the receipt from that saved record. After paying, visitors land on
 * /receipt/?reference=… which waits for confirmation and shows / lets them download the receipt.
 */

document.addEventListener("DOMContentLoaded", () => {
  let USD_TO_KES = 129.5;
  let CATALOG = null;
  // The server owns the exchange rate; fetch it so the totals shown here match what is charged.
  fetch("/api/config.php")
    .then((r) => r.json())
    .then((c) => {
      if (c && c.usd_kes_rate) {
        USD_TO_KES = Number(c.usd_kes_rate);
      }
      // Prices are set by the team in the portal (Public Website > Settings); show exactly those.
      if (c && c.catalog) {
        CATALOG = c.catalog;
        syncPriceCells();
        selectedCategories.forEach((cat) => applyCatalog(cat));
      }
      renderTouristRows();
      updateTotal();
    })
    .catch(() => {});

  /* ─────────────────────────────────────────────
     CATEGORIES STATE
  ───────────────────────────────────────────── */
  let selectedCategories = [];

  function getKesAmount(item) {
    const baseKes =
      item.price * item.quantity * (item.currency === "USD" ? USD_TO_KES : 1);
    return Math.round(baseKes);
  }

  function changeQuantity(index, delta) {
    const cat = selectedCategories[index];
    if (!cat) return;
    cat.quantity = Math.max(1, (cat.quantity || 1) + delta);
    renderTouristRows();
    updateTotal();
  }

  function formatTitle(id) {
    const titles = {
      KE_Adult: "Kenya/EA Resident Adult",
      KE_Child: "Kenya/EA Resident Child / Student",
      NR_Adult: "Non-Resident Adult",
      NR_Child: "Non-Resident Child / Student",
      DIV_EA: "Recreational Diving — EA Resident",
      DIV_NR: "Recreational Diving — Non-Resident",
      ACT_Research: "Research",
      ACT_Film_Small: "Filming (less than 10 crews)",
      ACT_Film_Large: "Filming (more than 10 crews)",
    };
    return titles[id] || id;
  }

  function getBadgeClass(label) {
    if (label.includes("Kenya/EA Resident")) return "badge-resident";
    if (label.includes("Non-Resident")) return "badge-nonresident";
    if (label.includes("Diving")) return "badge-diving";
    return "badge-activity";
  }

  function renderTouristRows() {
    const container = document.getElementById("touristRows");
    if (!container) return;

    if (selectedCategories.length === 0) {
      container.innerHTML =
        '<div class="empty-state">No categories selected yet.</div>';
      const usdNote = document.getElementById("usdNote");
      if (usdNote) usdNote.style.display = "none";
      renderPaymentSummary();
      return;
    }

    let html = "";
    let hasUsd = false;

    selectedCategories.forEach((cat, index) => {
      if (cat.currency === "USD") hasUsd = true;
      html += `
        <div class="tourist-row">
          <div class="ticket-left">
            <div class="tourist-type">${formatTitle(cat.id)}</div>
            <div class="tourist-cat-tag ${getBadgeClass(cat.label)}">${cat.label}</div>
            <div class="tourist-price">${cat.currency} ${cat.price.toLocaleString()} / person</div>
          </div>
          <div class="ticket-right">
            <button class="minus" onclick="changeQuantity(${index}, -1)">−</button>
            <span class="qty">${cat.quantity}</span>
            <button class="plus" onclick="changeQuantity(${index}, 1)">＋</button>
          </div>
        </div>`;
    });

    container.innerHTML = html;

    const usdNote = document.getElementById("usdNote");
    if (usdNote) usdNote.style.display = hasUsd ? "block" : "none";

    renderPaymentSummary();
  }

  function renderPaymentSummary() {
    const methodNames = ["card", "mpesa"];
    const totalKes = selectedCategories.reduce(
      (sum, cat) => sum + getKesAmount(cat),
      0,
    );

    methodNames.forEach((method) => {
      const listContainer = document.getElementById(
        `paymentSummaryList-${method}`,
      );
      const totalElement = document.getElementById(
        `paymentSummaryTotal-${method}`,
      );
      if (!listContainer || !totalElement) return;

      if (selectedCategories.length === 0) {
        listContainer.innerHTML =
          '<div class="empty-summary">No items selected yet</div>';
        totalElement.textContent = "KES 0";
        return;
      }

      let html = "";
      selectedCategories.forEach((cat) => {
        const kesSubtotal = getKesAmount(cat);
        const priceDisplay =
          cat.currency === "USD"
            ? `USD ${cat.price.toFixed(2)} × ${cat.quantity} (~KES ${kesSubtotal.toLocaleString()})`
            : `KES ${(cat.price * cat.quantity).toLocaleString()}`;

        let icon = "👤";
        if (cat.label.includes("Diving")) icon = "🤿";
        else if (
          cat.label.includes("Research") ||
          cat.label.includes("Filming")
        )
          icon = "🎬";

        html += `
          <div class="summary-row">
            <span class="row-left">
              <span class="row-icon">${icon}</span>
              <span class="row-details">${formatTitle(cat.id)} × ${cat.quantity}</span>
            </span>
            <span class="row-price">${priceDisplay}</span>
          </div>`;
      });

      listContainer.innerHTML = html;
      totalElement.textContent = `KES ${totalKes.toLocaleString()}`;
    });
  }

  function updateTotal() {
    const totalKes = selectedCategories.reduce(
      (sum, cat) => sum + getKesAmount(cat),
      0,
    );
    const mpesaAmountInput = document.getElementById("mpesaAmount");
    const cardAmountInput = document.getElementById("cardAmount");
    if (mpesaAmountInput) mpesaAmountInput.value = totalKes.toString();
    if (cardAmountInput) cardAmountInput.value = totalKes.toString();
    renderPaymentSummary();
  }


  const money = (n) => Number(n).toLocaleString("en-US", { maximumFractionDigits: 2 });
  function applyCatalog(cat) {
    const c = CATALOG && cat && CATALOG[cat.id];
    if (!c) return cat;
    cat.price = Number(c.price);
    cat.currency = c.currency;
    const suffix = /^ACT_/.test(cat.id) ? " (+ conservation fees)" : "";
    cat.label = String(cat.label).replace(/—.*$/, "— " + c.currency + " " + money(c.price) + suffix);
    return cat;
  }
  function syncPriceCells() {
    document.querySelectorAll(".pay-btn").forEach((btn) => {
      const cat = categoryFromPayNowButton(btn);
      const c = cat && CATALOG && CATALOG[cat.id];
      if (!c) return;
      const text = c.currency + " " + money(c.price);
      btn.dataset.amount = text;
      const span = btn.parentElement && btn.parentElement.querySelector("span");
      if (span) span.textContent = /^ACT_/.test(cat.id) ? text + " (plus conservation fees)" : text;
    });
  }

  function categoryFromPayNowButton(btn) {
    const cat = baseCategoryFromButton(btn);
    return cat ? applyCatalog(cat) : null;
  }

  function baseCategoryFromButton(btn) {
    const name = btn.dataset.name || "";
    const amountStr = btn.dataset.amount || "";

    const byName = {
      Adult: {
        id: "KE_Adult",
        price: 500,
        currency: "KES",
        label: "Kenya/EA Resident Adult — KES 500",
      },
      "Child / Student": {
        id: "KE_Child",
        price: 300,
        currency: "KES",
        label: "Kenya/EA Resident Child / Student — KES 300",
      },
      "EA Citizen / Kenyan Resident": {
        id: "DIV_EA",
        price: 1000,
        currency: "KES",
        label: "EA Citizen / Kenyan Resident — KES 1,000",
      },
      "Non-Resident": {
        id: "DIV_NR",
        price: 15,
        currency: "USD",
        label: "Non-Resident — USD 15",
      },
      Research: {
        id: "ACT_Research",
        price: 10000,
        currency: "KES",
        label: "Research — KES 10,000 (+ conservation fees)",
      },
      "Filming (less than 10 crews)": {
        id: "ACT_Film_Small",
        price: 20000,
        currency: "KES",
        label:
          "Filming (less than 10 crews) — KES 20,000 (+ conservation fees)",
      },
      "Filming (more than 10 crews)": {
        id: "ACT_Film_Large",
        price: 30000,
        currency: "KES",
        label:
          "Filming (more than 10 crews) — KES 30,000 (+ conservation fees)",
      },
    };

    if (name === "Adult") {
      if (amountStr.includes("USD"))
        return {
          id: "NR_Adult",
          price: 10,
          currency: "USD",
          label: "Non-Resident Adult — USD 10",
        };
      return { ...byName["Adult"] };
    }
    if (name === "Child / Student") {
      if (amountStr.includes("USD"))
        return {
          id: "NR_Child",
          price: 6,
          currency: "USD",
          label: "Non-Resident Child / Student — USD 6",
        };
      return { ...byName["Child / Student"] };
    }
    if (byName[name]) return byName[name];
    return null;
  }

  function addCategoryFromPayNow(btn) {
    const category = categoryFromPayNowButton(btn);
    if (!category) return;
    const existing = selectedCategories.find((c) => c.id === category.id);
    if (existing) {
      existing.quantity = (existing.quantity || 1) + 1;
    } else {
      selectedCategories.push({ ...category, quantity: 1 });
    }
    renderTouristRows();
    updateTotal();
  }

  window.changeQuantity = changeQuantity;

  /* ─────────────────────────────────────────────
     HEADER SCROLL
  ───────────────────────────────────────────── */
  const header = document.querySelector("header");
  window.addEventListener("scroll", () => {
    if (!header) return;
    header.classList.toggle("scrolled", window.scrollY > 50);
  });

  /* ─────────────────────────────────────────────
     SIDEBAR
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
  const closeModalBtn = modal?.querySelector(".close");
  const feeTitle = document.getElementById("feeTitle");
  const feeAmountField = document.getElementById("feeAmount");
  const methodEls = document.querySelectorAll(".method");
  const forms = document.querySelectorAll(".payment-form");

  /* ─────────────────────────────────────────────
     BOOKING VALIDATION
  ───────────────────────────────────────────── */
  function setPayStatus(form, message, type = "error") {
    if (!form) return;
    let el = form.querySelector(".pay-status");
    if (!el) {
      el = document.createElement("div");
      el.className = "pay-status";
      el.setAttribute("role", "alert");
      form.querySelector(".payment-bottom")?.prepend(el) || form.append(el);
    }
    el.className = "pay-status pay-status--" + type;
    el.textContent = message;
    el.style.display = message ? "block" : "none";
    if (message) el.scrollIntoView({ block: "nearest", behavior: "smooth" });
  }

  // No past dates: the earliest visit date is today (Kenya time).
  const visitInput = document.getElementById("visitDate");
  if (visitInput) {
    const today = new Date().toLocaleDateString("en-CA", { timeZone: "Africa/Nairobi" });
    visitInput.min = today;
  }

  function validateBookingDetails(form) {
    const boatName = document.getElementById("boatName")?.value.trim();
    const visitDate = document.getElementById("visitDate")?.value;
    if (!boatName || !visitDate) {
      setPayStatus(form, "Please complete the Booking Details at the top (boat / vessel and visit date) before paying.");
      document.getElementById(!boatName ? "boatName" : "visitDate")?.focus();
      return false;
    }
    if (selectedCategories.length === 0) {
      setPayStatus(form, "Please choose at least one fee category.");
      return false;
    }
    return true;
  }

  /* ─────────────────────────────────────────────
     PAY NOW BUTTON — open modal
  ───────────────────────────────────────────── */
  document.addEventListener("click", (e) => {
    const btn = e.target.closest?.(".pay-btn");
    if (!btn) return;
    const name = btn.dataset.name || "Conservation Fee";
    const amountStr = btn.dataset.amount || "KES 0";
    const numAmount = parseFloat(amountStr.replace(/[^\d.]/g, ""));
    const kesAmount = Math.round(
      numAmount * (amountStr.includes("USD") ? USD_TO_KES : 1),
    );

    addCategoryFromPayNow(btn);

    if (feeTitle) feeTitle.textContent = `Pay ${name}`;
    if (feeAmountField)
      feeAmountField.textContent = `KES ${kesAmount.toLocaleString()}`;

    if (modal) modal.style.display = "block";

    const defaultMethod = "mpesa";
    methodEls.forEach((m) => m.classList.remove("active"));
    document
      .querySelector(`.method[data-method='${defaultMethod}']`)
      ?.classList.add("active");
    forms.forEach((f) => f.classList.remove("show"));
    document.getElementById(defaultMethod)?.classList.add("show");
  });

  /* ─────────────────────────────────────────────
     CLOSE MODAL
  ───────────────────────────────────────────── */
  closeModalBtn?.addEventListener("click", () => {
    if (modal) modal.style.display = "none";
    selectedCategories.length = 0;
    renderTouristRows();
    updateTotal();
  });

  window.addEventListener("click", (e) => {
    if (modal && e.target === modal) {
      modal.style.display = "none";
      selectedCategories.length = 0;
      renderTouristRows();
      updateTotal();
    }
  });

  /* ─────────────────────────────────────────────
     METHOD SWITCHING
  ───────────────────────────────────────────── */
  methodEls.forEach((method) => {
    method.addEventListener("click", () => {
      const activeMethod = method.dataset.method;
      methodEls.forEach((m) => m.classList.remove("active"));
      method.classList.add("active");
      forms.forEach((f) => f.classList.remove("show"));
      document.getElementById(activeMethod)?.classList.add("show");
      updateTotal();
    });
  });

  /* ─────────────────────────────────────────────
     CORE: payNow — ONE request only (never retry automatically: a retry could
     start a second M-Pesa prompt or card checkout).
  ───────────────────────────────────────────── */
  async function payNow(form, endpoint, submitBtn, method) {
    setPayStatus(form, "");
    if (submitBtn?.disabled) return;
    if (!validateBookingDetails(form)) return;

    const formData = new FormData(form);
    const payerName = document.getElementById(`payerName-${method}`)?.value.trim() || "";
    if (!payerName) {
      setPayStatus(form, "Please enter the lead payer's full name.");
      return;
    }
    const body = new URLSearchParams({
      source: "fees",
      payerName,
      email: (formData.get("email") || "").toString().trim(),
      boatName: document.getElementById("boatName")?.value.trim() || "",
      visitDate: document.getElementById("visitDate")?.value || "",
      categories: JSON.stringify(selectedCategories.map(({ id, quantity }) => ({ id, quantity }))),
    });
    if (method === "mpesa") body.set("phone", (formData.get("phone") || "").toString().trim());

    const idleLabel = submitBtn?.textContent;
    if (submitBtn) {
      submitBtn.disabled = true;
      submitBtn.textContent = method === "mpesa" ? "Sending M-Pesa prompt…" : "Opening secure checkout…";
    }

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
      if (method === "card" && data.authorization_url) {
        window.location.href = data.authorization_url;            // Paystack hosted checkout → /receipt/
        return;
      }
      if (method === "mpesa" && data.receipt_url) {
        setPayStatus(form, data.display_text || "Check your phone and enter your M-Pesa PIN.", "success");
        window.location.href = data.receipt_url;                  // receipt page waits for the approval
        return;
      }
      throw new Error("The payment gateway returned an incomplete response.");
    } catch (err) {
      console.error("Payment error:", err);
      setPayStatus(form, err.message);
      if (submitBtn) {
        submitBtn.disabled = false;
        submitBtn.textContent = idleLabel || "Complete Payment";
      }
    }
  }

  /* ─────────────────────────────────────────────
     M-PESA FORM
  ───────────────────────────────────────────── */
  const mpesaForm = document.getElementById("mpesa");
  mpesaForm?.addEventListener("submit", async (e) => {
    e.preventDefault();
    const phone = (mpesaForm.querySelector('[name="phone"]')?.value || "").replace(/[\s\-]/g, "");
    if (!/^(\+?254|0)?[17]\d{8}$/.test(phone)) {
      setPayStatus(mpesaForm, "Enter a valid Kenyan M-Pesa number, e.g. 0712 345678.");
      return;
    }
    await payNow(mpesaForm, "/mpesaapi/initialize.php", mpesaForm.querySelector(".payBtn"), "mpesa");
  });

  /* ─────────────────────────────────────────────
     CARD FORM
  ───────────────────────────────────────────── */
  const cardForm = document.getElementById("card");
  cardForm?.addEventListener("submit", async (e) => {
    e.preventDefault();
    await payNow(cardForm, "/cardpayment/checkout.php", cardForm.querySelector(".payBtn"), "card");
  });

  // Esc closes the booking window
  document.addEventListener("keydown", (e) => {
    if (e.key === "Escape" && modal && modal.style.display === "block") {
      modal.style.display = "none";
      selectedCategories.length = 0;
      renderTouristRows();
      updateTotal();
    }
  });
});
