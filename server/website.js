// Public-website content managed from the portal: blog, testimonials, feedback and the "what to show" settings.
const crypto = require('node:crypto');

const esc = (s) => String(s == null ? '' : s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
// plain text -> safe HTML: blank line = paragraph, "## " = heading, "- " = bullets, **bold**, [text](https://link)
function renderBody(text) {
  const inline = (t) => esc(t).replace(/\*\*(.+?)\*\*/g, '<strong>$1</strong>').replace(/\[([^\]]+)\]\((https?:\/\/[^\s)]+)\)/g, '<a href="$2" target="_blank" rel="noopener">$1</a>');
  const out = []; let para = [], list = [];
  const flushP = () => { if (para.length) out.push('<p>' + para.map(inline).join('<br>') + '</p>'); para = []; };
  const flushL = () => { if (list.length) out.push('<ul>' + list.map((l) => '<li>' + inline(l) + '</li>').join('') + '</ul>'); list = []; };
  for (const raw of String(text || '').replace(/\r/g, '').split('\n')) {
    const l = raw.trim();
    if (!l) { flushP(); flushL(); continue; }
    if (/^##\s+/.test(l)) { flushP(); flushL(); out.push('<h3>' + inline(l.replace(/^##\s+/, '')) + '</h3>'); continue; }
    if (/^[-*]\s+/.test(l)) { flushP(); list.push(l.replace(/^[-*]\s+/, '')); continue; }
    flushL(); para.push(l);
  }
  flushP(); flushL();
  return out.join('\n');
}
const slugify = (s) => String(s || '').toLowerCase().normalize('NFKD').replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '').slice(0, 70) || 'post';

function create({ db, audit, pay, hostFilesOk }) {
  const q = (sql, ...a) => db.prepare(sql).all(...a), one = (sql, ...a) => db.prepare(sql).get(...a), run = (sql, ...a) => db.prepare(sql).run(...a);
  const now = () => new Date().toISOString();
  db.exec(`CREATE TABLE IF NOT EXISTS blog_posts(id TEXT PRIMARY KEY, slug TEXT UNIQUE, title TEXT NOT NULL, excerpt TEXT, body TEXT, image TEXT, author TEXT, tags TEXT, status TEXT NOT NULL DEFAULT 'draft', published_at TEXT, created_at TEXT NOT NULL, updated_at TEXT NOT NULL, author_id TEXT);
    CREATE TABLE IF NOT EXISTS testimonials(id TEXT PRIMARY KEY, name TEXT NOT NULL, country TEXT, rating INTEGER NOT NULL, message TEXT NOT NULL, status TEXT NOT NULL DEFAULT 'pending', created_at TEXT NOT NULL, note TEXT);
    CREATE TABLE IF NOT EXISTS feedback(id TEXT PRIMARY KEY, name TEXT, email TEXT, message TEXT NOT NULL, anonymous INTEGER NOT NULL DEFAULT 0, status TEXT NOT NULL DEFAULT 'new', created_at TEXT NOT NULL, note TEXT)`);

  const DEFAULT_WEB = { flags: { milestones: false, tourism: false, impact: false }, impactText: '', impactStats: true, milestones: [], tourismText: '', conductText: '' };
  const web = () => ({ ...DEFAULT_WEB, ...(db.getSetting('web', null) || {}), flags: { ...DEFAULT_WEB.flags, ...((db.getSetting('web', null) || {}).flags || {}) } });

  const postOut = (p, full) => ({ id: p.id, slug: p.slug, title: p.title, excerpt: p.excerpt || '', image: p.image || '', author: p.author || '', tags: (p.tags || '').split(',').map((t) => t.trim()).filter(Boolean), status: p.status, published_at: p.published_at, updated_at: p.updated_at, ...(full ? { body: p.body || '' } : { html: renderBody(p.body) }) });

  // ---------- public ----------
  const publicBlog = () => ({ posts: q("SELECT * FROM blog_posts WHERE status='published' AND published_at<=? ORDER BY published_at DESC LIMIT 60", now()).map((p) => postOut(p)) });
  const publicPost = (slug) => { const p = one("SELECT * FROM blog_posts WHERE slug=? AND status='published' AND published_at<=?", slug, now()); return p ? { post: postOut(p) } : null; };
  const publicTestimonials = () => {
    const rows = q("SELECT id,name,country,rating,message,created_at FROM testimonials WHERE status='approved' ORDER BY created_at DESC LIMIT 100");
    const avg = rows.length ? Math.round(rows.reduce((a, r) => a + r.rating, 0) / rows.length * 10) / 10 : 0;
    return { items: rows, count: rows.length, average: avg };
  };
  const submitTestimonial = (req, b) => {
    if (b.website) return { ok: true }; // honeypot
    pay.rateLimit(req, 'testimonial', 5, 3600);
    const name = pay.cleanText(b.name, 60), msg = pay.cleanText(b.message, 600), rating = Math.round(+b.rating), country = pay.cleanText(b.country, 60);
    if (!name || !msg) throw pay.bad('Please enter your name and your feedback.');
    if (!(rating >= 1 && rating <= 5)) throw pay.bad('Please choose a star rating from 1 to 5.');
    run("INSERT INTO testimonials(id,name,country,rating,message,status,created_at) VALUES(?,?,?,?,?,'pending',?)", crypto.randomUUID(), name, country, rating, msg, now());
    return { ok: true, pending: true, message: 'Thank you. Your testimonial will appear on the website once our team has read it.' };
  };
  const submitFeedback = (req, b) => {
    if (b.website) return { ok: true };
    pay.rateLimit(req, 'feedback', 5, 3600);
    const anon = !!(b.anonymous === true || b.anonymous === 'on' || b.anonymous === 'true' || b.anonymous === '1');
    const msg = pay.cleanText(b.message, 2000); if (!msg) throw pay.bad('Please write your feedback.');
    const name = anon ? '' : pay.cleanText(b.name, 80), email = anon ? '' : pay.cleanText(b.email, 160);
    if (email && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) throw pay.bad('Enter a valid email address or tick anonymous.');
    run('INSERT INTO feedback(id,name,email,message,anonymous,status,created_at) VALUES(?,?,?,?,?,?,?)', crypto.randomUUID(), name, email, msg, anon ? 1 : 0, 'new', now());
    return { ok: true, message: 'Thank you. Your feedback has reached the Patte team.' };
  };
  const siteInfo = () => {
    const w = web(), out = { flags: w.flags };
    const projDocs = q("SELECT id,data FROM docs WHERE coll='projects'").map((r) => ({ id: r.id, ...JSON.parse(r.data) })).filter((p) => p.web && p.web.show);
    out.projects = projDocs.sort((a, b) => (+a.web.order || 99) - (+b.web.order || 99)).map((p) => ({ id: p.id, title: p.web.title || p.name, summary: p.web.summary || p.desc || '', image: p.web.image || '', status: p.web.status || p.status || '', progress: p.web.progress == null || p.web.progress === '' ? null : +p.web.progress, partner: p.web.showPartner ? p.partner || '' : '' }));
    if (w.flags.milestones) out.milestones = w.milestones;
    if (w.flags.tourism) out.tourism = { text: w.tourismText, conduct: w.conductText };
    if (w.flags.impact) {
      out.impact = { text: w.impactText };
      if (w.impactStats) {
        const cnt = (coll) => (one('SELECT COUNT(*) c FROM docs WHERE coll=?', coll) || { c: 0 }).c;
        out.impact.stats = { patrols: cnt('patrols'), incidents_handled: cnt('incidents'), visitors: (q("SELECT line_items FROM payments WHERE status='success' AND source='fees'").reduce((a, r) => a + (JSON.parse(r.line_items || '[]').reduce((x, i) => x + (+i.qty || 0), 0)), 0)) };
      }
    }
    return out;
  };

  // ---------- portal (staff) ----------
  const adminBlog = () => ({ posts: q('SELECT * FROM blog_posts ORDER BY COALESCE(published_at,created_at) DESC').map((p) => postOut(p, true)) });
  const saveBlog = (user, id, b) => {
    const title = pay.cleanText(b.title, 160); if (!title) throw pay.bad('Enter a title.');
    const status = b.status === 'published' ? 'published' : 'draft';
    const old = id ? one('SELECT * FROM blog_posts WHERE id=?', id) : null, t = now();
    let slug = old ? old.slug : slugify(title); if (!old || (b.slug && b.slug !== old.slug)) { slug = slugify(b.slug || title); let n = 2, base = slug; while (one('SELECT 1 FROM blog_posts WHERE slug=? AND id<>?', slug, id || '')) slug = base + '-' + n++; }
    const pub = status === 'published' ? (b.published_at || (old && old.published_at) || t) : (old && old.published_at) || null;
    const f = { excerpt: pay.cleanText(b.excerpt, 400), body: String(b.body || '').slice(0, 40000), image: String(b.image || '').slice(0, 500), author: pay.cleanText(b.author || user.name, 80), tags: pay.cleanText(b.tags, 200) };
    if (f.image && !/^(\/api\/files\/[a-f0-9]{24}\?k=[\w-]+|https:\/\/[^\s"'<>]+|\/[\w./-]+)$/.test(f.image)) throw pay.bad('The image address is not valid. Upload a picture or paste an https address.');
    if (old) run('UPDATE blog_posts SET slug=?,title=?,excerpt=?,body=?,image=?,author=?,tags=?,status=?,published_at=?,updated_at=? WHERE id=?', slug, title, f.excerpt, f.body, f.image, f.author, f.tags, status, pub, t, id);
    else { id = crypto.randomUUID(); run('INSERT INTO blog_posts(id,slug,title,excerpt,body,image,author,tags,status,published_at,created_at,updated_at,author_id) VALUES(?,?,?,?,?,?,?,?,?,?,?,?,?)', id, slug, title, f.excerpt, f.body, f.image, f.author, f.tags, status, pub, t, t, user.id); }
    audit(user, status === 'published' ? 'blog_published' : 'blog_saved', 'blog', id, { title });
    return { post: postOut(one('SELECT * FROM blog_posts WHERE id=?', id), true) };
  };
  const delBlog = (user, id) => { run('DELETE FROM blog_posts WHERE id=?', id); audit(user, 'blog_deleted', 'blog', id); return { ok: true }; };
  const adminTestimonials = () => ({ items: q('SELECT * FROM testimonials ORDER BY created_at DESC LIMIT 500') });
  const setTestimonial = (user, id, b) => {
    const t = one('SELECT * FROM testimonials WHERE id=?', id); if (!t) return null;
    const status = ['pending', 'approved', 'hidden'].includes(b.status) ? b.status : t.status;
    run('UPDATE testimonials SET status=?,message=?,name=?,country=? WHERE id=?', status, pay.cleanText(b.message != null ? b.message : t.message, 600), pay.cleanText(b.name != null ? b.name : t.name, 60), pay.cleanText(b.country != null ? b.country : t.country, 60), id);
    audit(user, 'testimonial_' + status, 'testimonial', id); return { ok: true };
  };
  const delTestimonial = (user, id) => { run('DELETE FROM testimonials WHERE id=?', id); audit(user, 'testimonial_deleted', 'testimonial', id); return { ok: true }; };
  const adminFeedback = () => ({ items: q('SELECT * FROM feedback ORDER BY created_at DESC LIMIT 500'), unread: (one("SELECT COUNT(*) c FROM feedback WHERE status='new'") || { c: 0 }).c });
  const setFeedback = (user, id, b) => { run('UPDATE feedback SET status=?,note=? WHERE id=?', ['new', 'read', 'done'].includes(b.status) ? b.status : 'read', pay.cleanText(b.note, 500), id); return { ok: true }; };
  const delFeedback = (user, id) => { run('DELETE FROM feedback WHERE id=?', id); audit(user, 'feedback_deleted', 'feedback', id); return { ok: true }; };
  const saveSettings = (user, b) => {
    const cur = web(), flags = { ...cur.flags };
    for (const k of Object.keys(DEFAULT_WEB.flags)) if (b.flags && k in b.flags) flags[k] = !!b.flags[k];
    const ms = Array.isArray(b.milestones) ? b.milestones.slice(0, 40).map((m) => ({ title: pay.cleanText(m.title, 120), date: pay.cleanText(m.date, 20), text: pay.cleanText(m.text, 500) })).filter((m) => m.title) : cur.milestones;
    const next = { flags, impactText: b.impactText != null ? String(b.impactText).slice(0, 2000) : cur.impactText, impactStats: b.impactStats != null ? !!b.impactStats : cur.impactStats, milestones: ms, tourismText: b.tourismText != null ? String(b.tourismText).slice(0, 3000) : cur.tourismText, conductText: b.conductText != null ? String(b.conductText).slice(0, 3000) : cur.conductText };
    db.setSetting('web', next);
    if (b.rates) { const r = {}; for (const c of ['USD', 'EUR', 'GBP']) if (+b.rates[c] > 1 && +b.rates[c] < 5000) r[c] = +b.rates[c]; db.setSetting('fxRates', { ...(db.getSetting('fxRates', null) || {}), ...r }); }
    if (b.catalog && typeof b.catalog === 'object') {
      const cat = {}; for (const [id, c] of Object.entries(b.catalog)) { if (!/^[A-Za-z0-9_]{2,30}$/.test(id) || !c) continue; const price = +c.price; if (!(price >= 0)) continue; cat[id] = { label: pay.cleanText(c.label, 80), group: pay.cleanText(c.group, 80), price, currency: c.currency === 'USD' ? 'USD' : 'KES' }; }
      if (Object.keys(cat).length) db.setSetting('catalog', cat);
    }
    audit(user, 'web_settings_saved', 'website', null, { flags }); return getSettings();
  };
  const getSettings = () => ({ web: web(), rates: pay.rates(), catalog: pay.catalog(), defaults: { catalog: pay.DEFAULT_CATALOG } });

  return { renderBody, publicBlog, publicPost, publicTestimonials, submitTestimonial, submitFeedback, siteInfo, adminBlog, saveBlog, delBlog, adminTestimonials, setTestimonial, delTestimonial, adminFeedback, setFeedback, delFeedback, saveSettings, getSettings, web };
}
module.exports = { create, renderBody, slugify };
