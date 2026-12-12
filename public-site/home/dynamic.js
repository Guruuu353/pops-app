/* Sections the team controls from the portal: blog posts, projects, milestones, impact, visitor information.
   Each mount point is hidden and only appears when the portal has something to show, so the original pages stay as they are. */
(function () {
  var $ = function (id) { return document.getElementById(id); };
  var esc = function (s) { return String(s == null ? '' : s).replace(/[&<>"']/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]; }); };
  var safeUrl = function (u) { return /^(https?:\/\/|\/)[^\s"'<>]*$/.test(u || '') ? u : ''; };
  var fmt = function (iso) { var d = new Date(iso); return isNaN(d) ? '' : d.toLocaleDateString('en-GB', { day: 'numeric', month: 'long', year: 'numeric' }); };
  var get = function (u) { return fetch(u, { headers: { accept: 'application/json' } }).then(function (r) { if (!r.ok) throw new Error(r.status); return r.json(); }); };
  var show = function (el, html) { el.innerHTML = html; el.hidden = false; };

  var blog = $('dyn-blog');
  if (blog) get('/api/public/blog').then(function (o) {
    if (!o.posts || !o.posts.length) return;
    show(blog, '<h2>Latest updates</h2><p class="dyn-sub">News and stories from our team.</p><div class="dyn-grid">' + o.posts.map(function (p) {
      var img = safeUrl(p.image);
      return '<a class="dyn-card" href="/blog/post/?slug=' + encodeURIComponent(p.slug) + '">' + (img ? '<img loading="lazy" src="' + esc(img) + '" alt="">' : '') + '<div class="b"><h3>' + esc(p.title) + '</h3><p>' + esc(p.excerpt) + '</p><small>' + esc(fmt(p.published_at)) + (p.author ? ' · ' + esc(p.author) : '') + '</small></div></a>';
    }).join('') + '</div>');
  }).catch(function () {});

  var post = $('dyn-post');
  if (post) {
    var slug = new URLSearchParams(location.search).get('slug') || '';
    get('/api/public/blog/' + encodeURIComponent(slug)).then(function (o) {
      var p = o.post, img = safeUrl(p.image);
      document.title = p.title + ' | Patte Conservation';
      show(post, '<p class="meta"><a href="/blog/">&larr; All updates</a></p><h1>' + esc(p.title) + '</h1><p class="meta">' + esc(fmt(p.published_at)) + (p.author ? ' · ' + esc(p.author) : '') + '</p>' + (img ? '<img class="cover" src="' + esc(img) + '" alt="">' : '') + '<div>' + p.html + '</div>');
    }).catch(function () { show(post, '<h1>Post not found</h1><p><a href="/blog/">Back to all updates</a></p>'); });
  }

  var needSite = $('dyn-projects') || $('dyn-milestones') || $('dyn-impact') || $('dyn-tourism');
  if (needSite) get('/api/public/site').then(function (s) {
    var el = $('dyn-projects');
    if (el && s.projects && s.projects.length) show(el, '<h2>Projects we are running</h2><p class="dyn-sub">Updated by our team.</p><div class="dyn-grid">' + s.projects.map(function (p) {
      var img = safeUrl(p.image);
      return '<div class="dyn-card">' + (img ? '<img loading="lazy" src="' + esc(img) + '" alt="' + esc(p.title) + '">' : '<div class="dyn-ph" aria-hidden="true">🌊</div>') + '<div class="b">' + (p.status ? '<span class="dyn-chip dyn-' + esc(String(p.status).toLowerCase()) + '">' + esc(p.status) + '</span>' : '') + '<h3>' + esc(p.title) + '</h3><p>' + esc(p.summary) + '</p>' + (p.partner ? '<small>With ' + esc(p.partner) + '</small>' : '') + '' + (p.progress != null ? '<div class="dyn-bar" role="img" aria-label="' + p.progress + ' percent complete"><i style="width:' + Math.max(0, Math.min(100, p.progress)) + '%"></i></div>' : '') + '</div></div>';
    }).join('') + '</div>');
    el = $('dyn-milestones');
    if (el && s.milestones && s.milestones.length) show(el, '<h2>Restoration milestones</h2><ul class="dyn-tl">' + s.milestones.filter(function (m) { return m && m.title; }).sort(function (a, b) { return String(b.date).localeCompare(String(a.date)); }).map(function (m) { return '<li><small>' + esc(fmt(m.date)) + '</small><b>' + esc(m.title) + '</b>' + esc(m.text || '') + '</li>'; }).join('') + '</ul>');
    el = $('dyn-impact');
    if (el && s.impact) {
      var st = s.impact.stats, nums = st ? [['Patrols completed', st.patrols], ['Incidents handled', st.incidents_handled], ['Visitors welcomed', st.visitors]] : [];
      show(el, '<h2>Our impact</h2>' + (s.impact.text ? '<p class="dyn-text">' + esc(s.impact.text) + '</p>' : '') + (nums.length ? '<div class="dyn-stats">' + nums.map(function (n) { return '<div><b>' + esc(Number(n[1] || 0).toLocaleString('en-US')) + '</b>' + esc(n[0]) + '</div>'; }).join('') + '</div>' : ''));
    }
    el = $('dyn-tourism');
    if (el && s.tourism && (s.tourism.text || s.tourism.conduct)) show(el, '<h2>Visiting Pate</h2>' + (s.tourism.text ? '<p class="dyn-text">' + esc(s.tourism.text) + '</p>' : '') + (s.tourism.conduct ? '<h3>Code of conduct</h3><p class="dyn-text">' + esc(s.tourism.conduct) + '</p>' : ''));
  }).catch(function () {});
})();
