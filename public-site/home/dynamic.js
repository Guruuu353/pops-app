/* Content the team controls from the portal: blog stories, projects, milestones, impact, visitor information.
   The static HTML in each page stays as a fallback and is only replaced once the server has answered. */
(function () {
  var $ = function (id) { return document.getElementById(id); };
  var esc = function (s) { return String(s == null ? '' : s).replace(/[&<>"']/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]; }); };
  var safeUrl = function (u) { return /^(https?:\/\/|\/)[^\s"'<>]*$/.test(u || '') ? u : ''; };
  var fmt = function (iso) { var d = new Date(iso); return isNaN(d) ? '' : d.toLocaleDateString('en-GB', { day: 'numeric', month: 'long', year: 'numeric' }); };
  var get = function (u) { return fetch(u, { headers: { accept: 'application/json' } }).then(function (r) { if (!r.ok) throw new Error(r.status); return r.json(); }); };
  var show = function (el, html) { el.innerHTML = html; el.hidden = false; };
  var hide = function (id) { var e = $(id); if (e) e.hidden = true; };
  var CAT = { news: 'Latest update', field: 'Field work', community: 'Community', impact: 'Impact' };
  var postHref = function (p) { return '/blog/post/?slug=' + encodeURIComponent(p.slug); };
  var projHref = function (p) { return '/project/view/?slug=' + encodeURIComponent(p.slug); };
  var img = function (u, alt, cls) { u = safeUrl(u); return u ? '<img' + (cls ? ' class="' + cls + '"' : '') + ' loading="lazy" src="' + esc(u) + '" alt="' + esc(alt || '') + '">' : ''; };
  var more = '<span class="dyn-more">Read more &rarr;</span>';

  /* ---------------- blog page ---------------- */
  var blog = $('dyn-blog');
  if (blog) get('/api/public/blog').then(function (o) {
    var posts = o.posts || [];
    var by = function (c) { return posts.filter(function (p) { return p.category === c; }); };
    // the server answered: its stories replace the built-in copies
    hide('st-field'); hide('st-community'); hide('st-impact');

    var f = by('field'), el = $('dyn-field');
    if (el && f.length) show(el, '<div class="field-headline"><h1>Restoring Coral Reefs in Pate: Our Latest Field Work</h1><hr /><p>Real conservation work happening right now on Pate Island.</p></div><div class="field-contents dynf">' + f.map(function (p) {
      return '<a class="field-card dyn-link" href="' + postHref(p) + '">' + img(p.image, p.title) + '<h3>' + esc(p.title) + '</h3>' + more + '</a>';
    }).join('') + '</div>');

    var c = by('community'); el = $('dyn-community');
    if (el && c.length) {
      var big = c[0], small = c.slice(1, 3), rest = c.slice(3);
      var body = function (p) { return '<div class="card-content"><h3>' + esc(p.title) + '</h3><p>' + esc(p.excerpt) + '</p>' + more + '</div>'; };
      show(el, '<div class="community-headline"><h1>Marine Conservation &amp; Fisher Livelihoods in Pate</h1><hr /><p>Community involvement and success stories.</p></div><div class="community-images">' +
        '<a class="card card-large dyn-link" href="' + postHref(big) + '">' + img(big.image, big.title) + body(big) + '</a>' +
        small.map(function (p) { return '<a class="card card-small dyn-link" href="' + postHref(p) + '">' + img(p.image, p.title) + body(p) + '</a>'; }).join('') + '</div>' +
        rest.map(function (p) { return '<a class="full-width-card dyn-link" href="' + postHref(p) + '">' + img(p.image, p.title) + body(p) + '</a>'; }).join(''));
    }

    var im = by('impact'); el = $('dyn-impact');
    if (el && im.length) show(el, '<div class="impact-headline"><h1>What We’ve Achieved So Far — and What’s Next</h1><hr><p>Progress we report openly to our community, donors and partners.</p></div><div class="impact-content dyni">' + im.map(function (p) {
      return '<a class="impact-card dyn-link" href="' + postHref(p) + '"><h3>' + esc(p.title) + '</h3>' + img(p.image, p.title) + '<p>' + esc(p.excerpt) + '</p>' + more + '</a>';
    }).join('') + '</div>');

    // latest updates: everything written as a plain "latest update", with search and Load more
    var news = by('news');
    if (news.length) {
      var shown = 6, q = '';
      var draw = function () {
        var list = news.filter(function (p) { return !q || (p.title + ' ' + p.excerpt + ' ' + p.tags.join(' ')).toLowerCase().indexOf(q) >= 0; });
        $('dyn-news-grid').innerHTML = list.slice(0, shown).map(function (p) {
          return '<a class="dyn-card" href="' + postHref(p) + '">' + (img(p.image, p.title) || '<div class="dyn-ph" aria-hidden="true">🌊</div>') + '<div class="b"><span class="dyn-chip">' + esc(CAT[p.category] || 'Update') + '</span><h3>' + esc(p.title) + '</h3><p>' + esc(p.excerpt) + '</p><small>' + esc(fmt(p.published_at)) + (p.author ? ' · ' + esc(p.author) : '') + ' · ' + p.read_min + ' min read</small></div></a>';
        }).join('') || '<p class="dyn-sub">No stories match your search.</p>';
        $('dyn-news-more').hidden = list.length <= shown;
      };
      show(blog, '<h2>Latest updates</h2><p class="dyn-sub">News and stories from our team.</p>' + (news.length > 3 ? '<input id="dyn-news-q" class="dyn-search" type="search" placeholder="Search updates" aria-label="Search updates">' : '') + '<div class="dyn-grid" id="dyn-news-grid"></div><p class="dyn-center"><button type="button" class="dyn-btn" id="dyn-news-more">Load more stories</button></p>');
      draw();
      $('dyn-news-more').onclick = function () { shown += 6; draw(); };
      var qi = $('dyn-news-q'); if (qi) qi.oninput = function () { q = qi.value.trim().toLowerCase(); shown = 6; draw(); };
    }
  }).catch(function () {});

  /* ---------------- one blog post ---------------- */
  var post = $('dyn-post');
  if (post) {
    var slug = new URLSearchParams(location.search).get('slug') || '';
    get('/api/public/blog/' + encodeURIComponent(slug)).then(function (o) {
      var p = o.post, url = location.origin + postHref(p), t = encodeURIComponent(p.title + ' | Patte Conservation');
      document.title = p.title + ' | Patte Conservation';
      var meta = function (n, v, attr) { var m = document.querySelector('meta[' + (attr || 'name') + '="' + n + '"]'); if (!m) { m = document.createElement('meta'); m.setAttribute(attr || 'name', n); document.head.appendChild(m); } m.setAttribute('content', v); };
      meta('description', p.excerpt); meta('og:title', p.title, 'property'); meta('og:description', p.excerpt, 'property'); if (safeUrl(p.image)) meta('og:image', location.origin + safeUrl(p.image), 'property');
      var card = function (x) { return '<a class="dyn-card" href="' + postHref(x) + '">' + (img(x.image, x.title) || '<div class="dyn-ph" aria-hidden="true">🌊</div>') + '<div class="b"><h3>' + esc(x.title) + '</h3><p>' + esc(x.excerpt) + '</p></div></a>'; };
      show(post, '<p class="meta"><a href="/blog/">&larr; All updates</a></p><span class="dyn-chip">' + esc(CAT[p.category] || 'Update') + '</span><h1>' + esc(p.title) + '</h1><p class="meta">' + esc(fmt(p.published_at)) + (p.author ? ' · ' + esc(p.author) : '') + ' · ' + p.read_min + ' min read</p>' + img(p.image, p.title, 'cover') +
        '<div class="dyn-body">' + p.html + '</div>' +
        (p.tags && p.tags.length ? '<p class="dyn-tags">' + p.tags.map(function (g) { return '<span>#' + esc(g) + '</span>'; }).join(' ') + '</p>' : '') +
        '<div class="dyn-share"><b>Share</b><a target="_blank" rel="noopener" href="https://wa.me/?text=' + t + '%20' + encodeURIComponent(url) + '">WhatsApp</a><a target="_blank" rel="noopener" href="https://www.facebook.com/sharer/sharer.php?u=' + encodeURIComponent(url) + '">Facebook</a><a target="_blank" rel="noopener" href="https://twitter.com/intent/tweet?url=' + encodeURIComponent(url) + '&text=' + t + '">X</a><button type="button" id="dyn-copy">Copy link</button></div>' +
        '<nav class="dyn-pn">' + (o.prev ? '<a href="' + postHref(o.prev) + '"><small>&larr; Older</small>' + esc(o.prev.title) + '</a>' : '<span></span>') + (o.next ? '<a class="r" href="' + postHref(o.next) + '"><small>Newer &rarr;</small>' + esc(o.next.title) + '</a>' : '') + '</nav>' +
        (o.related && o.related.length ? '<h2 class="dyn-rel">More stories</h2><div class="dyn-grid">' + o.related.map(card).join('') + '</div>' : ''));
      var cp = $('dyn-copy'); if (cp) cp.onclick = function () { (navigator.clipboard ? navigator.clipboard.writeText(url) : Promise.reject()).then(function () { cp.textContent = 'Link copied'; }, function () { prompt('Copy this link', url); }); };
    }).catch(function () { show(post, '<h1>Story not found</h1><p><a href="/blog/">Back to all updates</a></p>'); });
  }

  /* ---------------- projects page ---------------- */
  var projs = $('dyn-projects');
  if (projs) get('/api/public/projects').then(function (o) {
    var list = o.projects || [];
    var chip = function (p) { return p.status ? '<span class="dyn-chip dyn-' + esc(String(p.status).toLowerCase()) + '">' + esc(p.status) + '</span>' : ''; };
    var bar = function (p) { return p.progress != null ? '<div class="dyn-bar" role="img" aria-label="' + p.progress + ' percent complete"><i style="width:' + Math.max(0, Math.min(100, p.progress)) + '%"></i></div><small>' + Math.round(p.progress) + '% complete</small>' : ''; };
    var cur = list.filter(function (p) { return p.kind !== 'future'; }), fut = list.filter(function (p) { return p.kind === 'future'; });
    var st = $('st-projects'); if (st) st.hidden = true;
    show(projs, '<div class="project-headline"><h1>Our Projects</h1><hr /><p>Protecting marine ecosystems through community-driven conservation initiatives</p></div>' +
      (cur.length ? '<h2 class="dyn-h2">Ongoing Projects</h2><div class="dyn-grid dyn-proj">' + cur.map(function (p) {
        return '<a class="dyn-card" href="' + projHref(p) + '">' + (img(p.image, p.title) || '<div class="dyn-ph" aria-hidden="true">🌊</div>') + '<div class="b">' + chip(p) + '<h3>' + esc(p.title) + '</h3><p>' + esc(p.summary) + '</p>' + (p.partner ? '<small>With ' + esc(p.partner) + '</small>' : '') + bar(p) + more + '</div></a>';
      }).join('') + '</div>' : '') +
      (fut.length ? '<h2 class="dyn-h2">Future Plans</h2><div class="dyn-plans">' + fut.map(function (p) {
        return '<a class="dyn-plan" href="' + projHref(p) + '">' + chip(p) + '<h3>' + esc(p.title) + '</h3><p>' + esc(p.summary) + '</p>' + (p.highlights.length ? '<ul>' + p.highlights.map(function (h) { return '<li>' + esc(h) + '</li>'; }).join('') + '</ul>' : '') + more + '</a>';
      }).join('') + '</div>' : '') + (list.length ? '' : '<p class="dyn-sub">Our project updates will appear here soon.</p>'));
    projs.classList.add('dyn-projwrap');
  }).catch(function () { var s = $('st-projects'); if (s) s.hidden = false; });

  /* ---------------- one project ---------------- */
  var pv = $('dyn-project');
  if (pv) {
    var ps = new URLSearchParams(location.search).get('slug') || '';
    get('/api/public/projects/' + encodeURIComponent(ps)).then(function (o) {
      var p = o.project;
      document.title = p.title + ' | Patte Conservation';
      var hero = $('pv-hero'); if (hero && safeUrl(p.image)) hero.style.backgroundImage = 'linear-gradient(rgba(10,30,70,.55),rgba(10,30,70,.7)),url("' + safeUrl(p.image).replace(/"/g, '%22') + '")';
      var ht = $('pv-title'); if (ht) ht.textContent = p.title;
      var fact = function (k, v) { return v ? '<div><small>' + k + '</small><b>' + esc(v) + '</b></div>' : ''; };
      show(pv, '<p class="meta"><a href="/project/">&larr; All projects</a></p>' + (p.status ? '<span class="dyn-chip dyn-' + esc(p.status.toLowerCase()) + '">' + esc(p.status) + '</span>' : '') + '<h1 class="pt">' + esc(p.title) + '</h1><p class="dyn-lead">' + esc(p.summary) + '</p>' +
        '<div class="dyn-facts">' + fact('Type', p.kind === 'future' ? 'Future plan' : 'Current project') + fact('Status', p.status) + fact('Partner', p.partner) + (p.progress != null ? '<div><small>Progress</small><b>' + Math.round(p.progress) + '%</b><span class="dyn-bar"><i style="width:' + Math.max(0, Math.min(100, p.progress)) + '%"></i></span></div>' : '') + '</div>' +
        (p.html ? '<div class="dyn-body">' + p.html + '</div>' : '') +
        (p.highlights.length ? '<h2 class="dyn-rel">Key points</h2><ul class="dyn-keys">' + p.highlights.map(function (h) { return '<li>' + esc(h) + '</li>'; }).join('') + '</ul>' : '') +
        (p.gallery.length ? '<h2 class="dyn-rel">Photos</h2><div class="dyn-gal">' + p.gallery.filter(safeUrl).map(function (g) { return '<a href="' + esc(g) + '" target="_blank" rel="noopener"><img loading="lazy" src="' + esc(g) + '" alt="' + esc(p.title) + '"></a>'; }).join('') + '</div>' : '') +
        '<p class="dyn-cta"><a class="dyn-btn" href="/donate/">Support our work</a> <a class="dyn-btn ghost" href="/project/">See all projects</a></p>' +
        (o.others && o.others.length ? '<h2 class="dyn-rel">More projects</h2><div class="dyn-grid">' + o.others.map(function (x) { return '<a class="dyn-card" href="' + projHref(x) + '">' + (img(x.image, x.title) || '<div class="dyn-ph" aria-hidden="true">🌊</div>') + '<div class="b"><h3>' + esc(x.title) + '</h3><p>' + esc(x.summary) + '</p></div></a>'; }).join('') + '</div>' : ''));
    }).catch(function () { show(pv, '<h1>Project not found</h1><p><a href="/project/">Back to all projects</a></p>'); });
  }

  /* ---------------- home / about: milestones, impact, visitor information ---------------- */
  var needSite = $('dyn-milestones') || $('dyn-impact') || $('dyn-tourism');
  if (needSite) get('/api/public/site').then(function (s) {
    var el = $('dyn-milestones');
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
