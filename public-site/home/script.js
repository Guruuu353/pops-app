/* Five stars always: filled up to the rating, outlined for the rest (so 4/5 reads as 4 gold + 1 grey). */
function starsHtml(n) {
  n = Math.max(0, Math.min(5, Math.round(+n || 0)));
  let h = '<span class="star-row" role="img" aria-label="' + n + ' out of 5 stars">';
  for (let i = 1; i <= 5; i++) h += '<i class="' + (i <= n ? "on" : "off") + '" aria-hidden="true">★</i>';
  return h + "</span>";
}
function escHtml(t) { return String(t == null ? "" : t).replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c])); }

document.addEventListener("DOMContentLoaded", () => {
  /* ---------- Header scroll ---------- */
  const header = document.querySelector("header");
  window.addEventListener("scroll", () => {
    if (!header) return;
    header.classList.toggle("scrolled", window.scrollY > 50);
  });

  /* ---------- Sidebar ---------- */
  const hamburger = document.getElementById("hamburger");
  const sidebar = document.getElementById("sidebar");
  const closeBtn = document.getElementById("closeBtn");

  hamburger?.addEventListener("click", () => sidebar?.classList.add("active"));
  closeBtn?.addEventListener("click", () =>
    sidebar?.classList.remove("active")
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

  /* ---------- Sidebar Dropdown ---------- */
  const sidebarDropdownToggle = sidebar?.querySelector(".dropdown-toggle");
  const sidebarDropdownMenu = sidebar?.querySelector(".dropdown-menu");

  sidebarDropdownToggle?.addEventListener("click", (e) => {
    e.preventDefault();
    sidebarDropdownMenu?.classList.toggle("active");
  });

  /* Testimonials: see testimonials.js */

  /* ---------- Feedback form: saved in the portal inbox ---------- */
  const fbForm = document.getElementById("feedback-form");
  fbForm?.addEventListener("submit", async (e) => {
    e.preventDefault();
    const btn = fbForm.querySelector("button[type=submit]");
    const b = { name: fbForm.name.value, email: fbForm.email.value, message: fbForm.message.value, anonymous: fbForm.anonymous.checked, website: fbForm.querySelector("[name=website]")?.value || "" };
    btn.disabled = true;
    try {
      const res = await fetch("/api/public/feedback", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(b) });
      const j = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(j.message || "Could not send. Please try again.");
      fbForm.reset();
      let n = fbForm.querySelector(".form-note");
      if (!n) { n = document.createElement("p"); n.className = "form-note"; n.setAttribute("role", "status"); fbForm.appendChild(n); }
      n.textContent = j.message || "Thank you for your feedback.";
      n.classList.add("ok");
    } catch (err) {
      let n = fbForm.querySelector(".form-note");
      if (!n) { n = document.createElement("p"); n.className = "form-note"; fbForm.appendChild(n); }
      n.textContent = err.message;
      n.classList.remove("ok");
    }
    btn.disabled = false;
  });

  /* ---------- LMMA Map Modal ---------- */
  const modal = document.getElementById("mapModal");
  const openBtn = document.getElementById("openMapBtn");
  const closeMapBtn = document.getElementById("closeMapBtn");

  if (modal && openBtn && closeMapBtn) {
    // Open modal
    openBtn.onclick = function () {
      modal.style.display = "block";
    };

    // Close modal
    closeMapBtn.onclick = function () {
      modal.style.display = "none";
    };

    // Close if clicked outside image
    window.onclick = function (event) {
      if (event.target === modal) {
        modal.style.display = "none";
      }
    };

    // Close on ESC key
    window.addEventListener("keydown", function (event) {
      if (event.key === "Escape") {
        modal.style.display = "none";
      }
    });
  }
});

/* ---------- For Blog page slide images / defer file---------- */
const slides = document.querySelectorAll(".slide");

if (slides.length > 0) {
  let index = 0;

  setInterval(() => {
    slides[index].classList.remove("active");

    index = (index + 1) % slides.length;

    slides[index].classList.add("active");
  }, 3000);
}