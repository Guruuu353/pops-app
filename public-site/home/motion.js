/* Gentle scroll-reveal for the public site. Skipped for people who prefer reduced motion. Content is never hidden if JavaScript fails. */
(function () {
  if (!('IntersectionObserver' in window) || (window.matchMedia && matchMedia('(prefers-reduced-motion: reduce)').matches)) return;
  var sel = 'section > h2, section > h1, .dyn-card, .dyn-stats > div, .card, .team-card, .blog-card, .post-card, .fee-card, .testimonial, .project, .impact-item, .dyn-tl li, .hero-text, .feature, .value, .partner';
  function run() {
    var io = new IntersectionObserver(function (es) { es.forEach(function (e) { if (e.isIntersecting) { e.target.classList.add('in'); io.unobserve(e.target); } }); }, { threshold: .12, rootMargin: '0px 0px -40px 0px' });
    var seen = new WeakSet();
    function scan() {
      document.querySelectorAll(sel).forEach(function (el, i) {
        if (seen.has(el)) return; seen.add(el);
        var r = el.getBoundingClientRect(); if (r.top < innerHeight * .9 && r.bottom > 0) return; // already on screen: leave alone
        el.classList.add('rv'); el.style.setProperty('--d', (i % 4) * 0.08 + 's'); io.observe(el);
      });
    }
    scan(); setTimeout(scan, 1200); setTimeout(scan, 3000);
  }
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', run); else run();
})();
