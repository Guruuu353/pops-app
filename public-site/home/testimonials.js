/* Testimonials carousel + submit form.
   Works with mouse (drag), touch (swipe), the arrow buttons, the dots and the keyboard (left and right arrows).
   Approved testimonials come from the portal; the three built-in ones are only shown until the portal has any. */
(function () {
  var track = document.getElementById("testimonials-list");
  var view = document.getElementById("tc-view");
  var dots = document.getElementById("navigation-dots");
  var prev = document.getElementById("tc-prev");
  var next = document.getElementById("tc-next");
  var count = document.getElementById("tc-count");
  if (!track || !view || !dots) return;

  var page = 0, perView = 1, gap = 20, dragging = false, sx = 0, sy = 0, dx = 0, moved = false, locked = null;

  function items() { return track.querySelectorAll(".testimonial"); }
  function calcPer() { return window.innerWidth <= 768 ? 1 : 2; }
  function pages() { return Math.max(1, Math.ceil(items().length / perView)); }
  function clamp() { page = Math.max(0, Math.min(pages() - 1, page)); }

  function layout() {
    perView = calcPer();
    var w = view.clientWidth;
    var itemW = (w - gap * (perView - 1)) / perView;
    track.style.gap = gap + "px";
    items().forEach(function (el) { el.style.flex = "0 0 " + itemW + "px"; el.style.maxWidth = "none"; });
    clamp();
    buildDots();
    go(page, false);
  }

  function offset() { return page * (view.clientWidth + gap); }

  function go(n, animate) {
    page = n; clamp();
    track.style.transition = animate === false ? "none" : "transform .35s ease";
    track.style.transform = "translate3d(" + (-offset()) + "px,0,0)";
    var ds = dots.children;
    for (var i = 0; i < ds.length; i++) { ds[i].classList.toggle("active", i === page); ds[i].setAttribute("aria-current", i === page ? "true" : "false"); }
    if (prev) prev.disabled = page <= 0;
    if (next) next.disabled = page >= pages() - 1;
    var multi = pages() > 1;
    [prev, next, dots].forEach(function (e) { if (e) e.style.visibility = multi ? "visible" : "hidden"; });
    if (count) count.textContent = items().length ? "Showing " + (page * perView + 1) + (perView > 1 && Math.min(items().length, page * perView + perView) > page * perView + 1 ? "–" + Math.min(items().length, page * perView + perView) : "") + " of " + items().length : "";
  }

  function buildDots() {
    dots.innerHTML = "";
    for (var i = 0; i < pages(); i++) {
      (function (i) {
        var b = document.createElement("button");
        b.type = "button"; b.className = "dot"; b.setAttribute("aria-label", "Go to testimonial group " + (i + 1));
        b.addEventListener("click", function () { go(i); });
        dots.appendChild(b);
      })(i);
    }
  }

  if (prev) prev.addEventListener("click", function () { go(page - 1); });
  if (next) next.addEventListener("click", function () { go(page + 1); });
  view.addEventListener("keydown", function (e) {
    if (e.key === "ArrowLeft") { go(page - 1); e.preventDefault(); }
    if (e.key === "ArrowRight") { go(page + 1); e.preventDefault(); }
  });

  /* drag / swipe with pointer events (mouse, touch and pen). Vertical movement still scrolls the page. */
  view.addEventListener("pointerdown", function (e) {
    if (e.pointerType === "mouse" && e.button !== 0) return;
    dragging = true; moved = false; locked = null; sx = e.clientX; sy = e.clientY; dx = 0;
    track.style.transition = "none";
  });
  view.addEventListener("pointermove", function (e) {
    if (!dragging) return;
    var mx = e.clientX - sx, my = e.clientY - sy;
    if (locked === null && (Math.abs(mx) > 6 || Math.abs(my) > 6)) locked = Math.abs(mx) > Math.abs(my) ? "x" : "y";
    if (locked !== "x") return;
    if (!view.hasPointerCapture(e.pointerId)) { try { view.setPointerCapture(e.pointerId); } catch (x) {} }
    moved = true; dx = mx;
    var edge = (page === 0 && dx > 0) || (page >= pages() - 1 && dx < 0);
    track.style.transform = "translate3d(" + (-offset() + (edge ? dx / 3 : dx)) + "px,0,0)";
  });
  function end() {
    if (!dragging) return; dragging = false;
    if (locked === "x" && Math.abs(dx) > 50) go(page + (dx < 0 ? 1 : -1)); else go(page);
  }
  view.addEventListener("pointerup", end);
  view.addEventListener("pointercancel", end);
  view.addEventListener("click", function (e) { if (moved) { e.preventDefault(); e.stopPropagation(); moved = false; } }, true);

  /* ---- auto-advance: moves on by itself, stops while the visitor is using it, carries on once they have finished ---- */
  var AUTO_MS = 5500, RESUME_MS = 7000, timer = null, resumeT = null, holding = false, inside = false;
  var reduce = window.matchMedia && window.matchMedia("(prefers-reduced-motion: reduce)").matches;
  function tick() {
    if (holding || document.hidden || pages() < 2) return;
    go(page >= pages() - 1 ? 0 : page + 1);
  }
  function startAuto() { stopAuto(); if (reduce || pages() < 2) return; timer = setInterval(tick, AUTO_MS); }
  function stopAuto() { if (timer) { clearInterval(timer); timer = null; } }
  function hold() { holding = true; clearTimeout(resumeT); stopAuto(); }
  function release(delay) { clearTimeout(resumeT); resumeT = setTimeout(function () { if (inside) return; holding = false; startAuto(); }, delay == null ? RESUME_MS : delay); }
  var box = document.getElementById("tcar");
  if (box) {
    box.addEventListener("pointerenter", function (e) { if (e.pointerType === "mouse") { inside = true; hold(); } });
    box.addEventListener("pointerleave", function (e) { if (e.pointerType === "mouse") { inside = false; release(2500); } });
    box.addEventListener("focusin", hold);
    box.addEventListener("focusout", function () { release(2500); });
    box.addEventListener("pointerdown", hold);
    ["pointerup", "pointercancel"].forEach(function (ev) { box.addEventListener(ev, function (e) { if (e.pointerType !== "mouse") release(); }); });
    box.addEventListener("click", function (e) { hold(); release(); });
    box.addEventListener("keydown", function () { hold(); release(); });
  }
  dots.addEventListener("click", function () { hold(); release(); });
  document.addEventListener("visibilitychange", function () { if (!document.hidden && !holding) startAuto(); });
  startAuto();

  var rt; window.addEventListener("resize", function () { clearTimeout(rt); rt = setTimeout(function () { layout(); startAuto(); }, 120); });

  /* ---- approved testimonials from the portal ---- */
  function addEl(t) {
    var el = document.createElement("div");
    el.className = "testimonial";
    el.innerHTML = '<div class="stars">' + starsHtml(t.rating) + "</div><p>“" + escHtml(t.message) + "”</p><cite>— " + escHtml(t.name) + (t.country ? ", " + escHtml(t.country) : "") + "</cite>";
    track.appendChild(el);
  }
  Array.prototype.forEach.call(items(), function (el) { var st = el.querySelector(".stars"); if (st) st.innerHTML = starsHtml((st.textContent.match(/★/g) || []).length); });
  layout();

  fetch("/api/public/testimonials", { headers: { Accept: "application/json" } })
    .then(function (r) { return r.json(); })
    .then(function (d) {
      if (d.items && d.items.length) { track.innerHTML = ""; d.items.forEach(addEl); }
      var head = document.querySelector(".testimonials-content .headline");
      if (head && d.count) head.innerHTML = 'What people say · <span class="avg-rating">' + starsHtml(d.average) + " " + d.average + " / 5 from " + d.count + " review" + (d.count > 1 ? "s" : "") + "</span>";
      page = 0; layout(); startAuto();
    })
    .catch(function () {});

  /* ---- share your experience ---- */
  var stars = document.querySelectorAll(".selectable-stars span");
  var ratingInput = document.getElementById("testimonial-rating");
  var ratingText = document.getElementById("rating-text");
  var form = document.getElementById("testimonial-form");
  function note(f, text, ok) {
    var n = f.querySelector(".form-note");
    if (!n) { n = document.createElement("p"); n.className = "form-note"; n.setAttribute("role", "status"); f.appendChild(n); }
    n.textContent = text; n.classList.toggle("ok", !!ok);
  }
  stars.forEach(function (star, index) {
    star.addEventListener("mouseenter", function () { stars.forEach(function (s, i) { s.classList.toggle("hovered", i <= index); }); });
    star.addEventListener("mouseleave", function () { stars.forEach(function (s) { s.classList.remove("hovered"); }); });
    star.addEventListener("click", function () {
      ratingInput.value = index + 1;
      stars.forEach(function (s, i) { s.classList.toggle("selected", i <= index); });
      ratingText.textContent = "You rated " + (index + 1) + " out of 5 star" + (index ? "s" : "");
    });
  });
  if (form) form.addEventListener("submit", function (e) {
    e.preventDefault();
    var name = document.getElementById("testimonial-name").value.trim();
    var message = document.getElementById("testimonial-feedback").value.trim();
    var rating = parseInt(ratingInput.value, 10);
    if (!rating) { ratingText.textContent = "Please click a star to rate first."; return; }
    if (!name || !message) return;
    var btn = form.querySelector("button[type=submit]"); btn.disabled = true;
    var hp = form.querySelector("[name=website]");
    fetch("/api/public/testimonials", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ name: name, message: message, rating: rating, website: hp ? hp.value : "" }) })
      .then(function (res) { return res.json().catch(function () { return {}; }).then(function (j) { if (!res.ok) throw new Error(j.message || "Could not send. Please try again."); return j; }); })
      .then(function (j) {
        form.reset(); stars.forEach(function (s) { s.classList.remove("selected"); });
        ratingText.textContent = "Click a star to rate"; ratingInput.value = "";
        note(form, j.message || "Thank you! Your testimonial will appear once our team has read it.", true);
      })
      .catch(function (err) { note(form, err.message, false); })
      .then(function () { btn.disabled = false; });
  });
})();
