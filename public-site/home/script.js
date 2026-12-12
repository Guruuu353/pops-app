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

  /* ---------- Testimonials ---------- */
  const track = document.getElementById("testimonials-list");
  const dotsContainer = document.getElementById("navigation-dots");

  // Check if testimonials elements exist before proceeding
  if (!track || !dotsContainer) {
    // Testimonials section not present on this page, skip
  } else {
    const stars = document.querySelectorAll(".selectable-stars span");
    const ratingInput = document.getElementById("testimonial-rating");
    const ratingText = document.getElementById("rating-text");
    const form = document.getElementById("testimonial-form");
    let testimonialsPerSlide = 1; // always 1 testimonial per slide
    let visibleTestimonials = getVisibleTestimonials(); // number visible at once
    let currentSlide = 0;

  function createDots() {
    console.log("Creating dots");
    dotsContainer.innerHTML = "";
    const slides = track.querySelectorAll(".testimonial-slide");
    console.log("Number of slides:", slides.length);
    for (let index = 0; index < slides.length; index++) {
      const dot = document.createElement("span");
      dot.className = "dot";
      dot.dataset.slide = index;
      if (index === currentSlide) dot.classList.add("active");
      dot.addEventListener("click", () => {
        currentSlide = index;
        updateSlider();
      });
      dotsContainer.appendChild(dot);
    }
    console.log("Dots created:", dotsContainer.children.length);
  }

  // Function to determine visible testimonials based on screen width
  function getVisibleTestimonials() {
    const width = window.innerWidth;
    return width <= 768 ? 1 : 2;
  }

  // Function to reorganize testimonials on resize
  function reorganizeTestimonials() {
    const oldVisible = visibleTestimonials;
    visibleTestimonials = getVisibleTestimonials();
    if (oldVisible !== visibleTestimonials) {
      // Reset to first slide
      currentSlide = 0;
      createDots();
      updateSlider();
    }
  }

  // Listen for window resize
  window.addEventListener("resize", reorganizeTestimonials);

  // Testimonials are kept on the server and shown after the team has approved them (see loadApproved below).
  function loadTestimonials() {}

  // Load saved testimonials on page load
  loadTestimonials();

  // Reorganize testimonials on initial load to handle responsive
  // Force reorganization on load
  // Collect all testimonials before removing
  const allTestimonials = Array.from(track.querySelectorAll(".testimonial"));
  // Clear existing slides
  const slides = track.querySelectorAll(".testimonial-slide");
  slides.forEach((slide) => slide.remove());
  // Remove testimonials from DOM
  allTestimonials.forEach((testimonial) => {
    const st = testimonial.querySelector(".stars");
    if (st) st.innerHTML = starsHtml((st.textContent.match(/★/g) || []).length);
    testimonial.remove();
  });

  // Re-add them with new per slide
  allTestimonials.forEach((testimonial) => {
    let slides = track.querySelectorAll(".testimonial-slide");
    let lastSlide = slides[slides.length - 1];

    if (!lastSlide || lastSlide.children.length >= testimonialsPerSlide) {
      lastSlide = document.createElement("div");
      lastSlide.className = "testimonial-slide";
      track.appendChild(lastSlide);
    }

    lastSlide.appendChild(testimonial);
  });

  // Reset to first slide
  currentSlide = 0;
  createDots();
  updateSlider();

  // STAR RATING
  stars.forEach((star, index) => {
    star.addEventListener("mouseenter", () => {
      stars.forEach((s, i) => s.classList.toggle("hovered", i <= index));
    });

    star.addEventListener("mouseleave", () => {
      stars.forEach((s) => s.classList.remove("hovered"));
    });

    star.addEventListener("click", () => {
      ratingInput.value = index + 1;
      stars.forEach((s, i) => s.classList.toggle("selected", i <= index));
      ratingText.textContent = `You rated ${index + 1} out of 5 star${index ? "s" : ""}`;
    });
  });

  // FORM SUBMISSION: saved on the server, shown on the site once approved
  function addTestimonialEl(t) {
    const el = document.createElement("div");
    el.className = "testimonial";
    el.innerHTML = `<div class="stars">${starsHtml(t.rating)}</div><p>“${escHtml(t.message)}”</p><cite>— ${escHtml(t.name)}${t.country ? ", " + escHtml(t.country) : ""}</cite>`;
    let slides = track.querySelectorAll(".testimonial-slide");
    let lastSlide = slides[slides.length - 1];
    if (!lastSlide || lastSlide.children.length >= testimonialsPerSlide) {
      lastSlide = document.createElement("div");
      lastSlide.className = "testimonial-slide";
      track.appendChild(lastSlide);
    }
    lastSlide.appendChild(el);
  }

  function formNote(f, text, ok) {
    let n = f.querySelector(".form-note");
    if (!n) { n = document.createElement("p"); n.className = "form-note"; n.setAttribute("role", "status"); f.appendChild(n); }
    n.textContent = text;
    n.classList.toggle("ok", !!ok);
  }

  form.addEventListener("submit", async (e) => {
    e.preventDefault();
    const name = document.getElementById("testimonial-name").value.trim();
    const message = document.getElementById("testimonial-feedback").value.trim();
    const rating = parseInt(ratingInput.value);
    if (!rating) { ratingText.textContent = "Please click a star to rate first."; return; }
    if (!name || !message) return;
    const btn = form.querySelector("button[type=submit]");
    btn.disabled = true;
    try {
      const res = await fetch("/api/public/testimonials", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ name, message, rating, website: form.querySelector("[name=website]")?.value || "" }) });
      const j = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(j.message || "Could not send. Please try again.");
      form.reset();
      stars.forEach((s) => s.classList.remove("selected"));
      ratingText.textContent = "Click a star to rate";
      ratingInput.value = "";
      formNote(form, j.message || "Thank you! Your testimonial will appear once our team has read it.", true);
    } catch (err) {
      formNote(form, err.message, false);
    }
    btn.disabled = false;
  });

  // SWIPE FUNCTIONALITY
  let startX, startY, endX, endY;

  track.addEventListener("touchstart", (e) => {
    startX = e.touches[0].clientX;
    startY = e.touches[0].clientY;
  });

  track.addEventListener("touchend", (e) => {
    endX = e.changedTouches[0].clientX;
    endY = e.changedTouches[0].clientY;
    handleSwipe();
  });

  function handleSwipe() {
    const diffX = startX - endX;
    const diffY = startY - endY;
    if (Math.abs(diffX) > Math.abs(diffY) && Math.abs(diffX) > 50) {
      const slides = track.querySelectorAll(".testimonial-slide");
      if (diffX > 0) {
        // swipe left, next slide
        if (currentSlide < slides.length - 1) currentSlide++;
        updateSlider();
      } else {
        // swipe right, prev slide
        if (currentSlide > 0) currentSlide--;
        updateSlider();
      }
    }
  }

  // Create dots initially
  createDots();

  // SIMPLE SLIDER FUNCTION
  function updateSlider() {
    const slides = track.querySelectorAll(".testimonial-slide");

    // Mobile: 1 testimonial per slide, Desktop: multiple
    const width = slides[0].offsetWidth; // actual slide width in px
    track.style.transform = `translateX(-${currentSlide * width}px)`;

    // Ensure each slide takes correct width
    const visiblePerSlide = getVisibleTestimonials(); // 1 mobile, 2+ desktop
    slides.forEach((slide) => {
      slide.style.flex = `0 0 ${100 / visiblePerSlide}%`;
    });

    // Update active dot
    const dots = dotsContainer.querySelectorAll(".dot");
    dots.forEach((dot, i) => {
      dot.classList.toggle("active", i === currentSlide);
    });
  }

  // show first slide initially
  updateSlider();

  // Approved testimonials from the portal, with the average rating
  fetch("/api/public/testimonials", { headers: { Accept: "application/json" } })
    .then((r) => r.json())
    .then((d) => {
      (d.items || []).forEach(addTestimonialEl);
      const head = document.querySelector(".testimonials-content .headline");
      if (head && d.count) head.innerHTML = `What people say · <span class="avg-rating">${starsHtml(d.average)} ${d.average} / 5 from ${d.count} review${d.count > 1 ? "s" : ""}</span>`;
      currentSlide = 0;
      createDots();
      updateSlider();
    })
    .catch(() => {});
  }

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