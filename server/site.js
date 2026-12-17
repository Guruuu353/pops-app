// The public website (patteconservation.org): static pages with clean URLs + the public API the pages already call.
// Endpoint paths are the same ones the PHP site used, so the pages and the Paystack webhook address do not change.
const fs = require('node:fs');
const path = require('node:path');

const MIME = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript; charset=utf-8', '.css': 'text/css; charset=utf-8', '.png': 'image/png', '.jpg': 'image/jpeg', '.jpeg': 'image/jpeg', '.webp': 'image/webp', '.gif': 'image/gif', '.svg': 'image/svg+xml', '.ico': 'image/x-icon', '.json': 'application/json', '.webmanifest': 'application/manifest+json', '.pdf': 'application/pdf', '.mp4': 'video/mp4', '.woff2': 'font/woff2', '.txt': 'text/plain; charset=utf-8', '.xml': 'application/xml' };
const PAGES = ['about', 'team', 'project', 'partner', 'blog', 'fees', 'donate', 'receipt', 'verify'];
const BLOCKED = /(^|\/)\.|\.(sqlite|sqlite-wal|sqlite-shm|log|save|bak|md|env|lock|sql|php)$/i;

function create({ wapp, siteDir, pay, webc, sendReceiptMail, env = process.env, files }) {
  const isSiteHost = (h) => { h = String(h || '').split(':')[0].toLowerCase(); const list = String(env.SITE_HOSTS || 'patteconservation.org,www.patteconservation.org').split(',').map((s) => s.trim().toLowerCase()).filter(Boolean); return list.includes(h) || /^(site|www|public)\./.test(h); };
  const json = (res, code, obj, hdr = {}) => { res.writeHead(code, { 'content-type': 'application/json; charset=utf-8', 'cache-control': 'no-store', ...hdr }); res.end(JSON.stringify(obj)); };
  const text = (res, code, s) => { res.writeHead(code, { 'content-type': 'text/plain; charset=utf-8', 'cache-control': 'no-store' }); res.end(s); };
  const readRaw = (req) => new Promise((ok, no) => { let n = 0; const c = []; req.on('data', (d) => { n += d.length; if (n > 200e3) { no(new pay.PayError(413, 'Request too large')); req.destroy(); } else c.push(d); }); req.on('end', () => ok(Buffer.concat(c))); req.on('error', no); });
  const parseBody = (req, raw) => { const ct = String(req.headers['content-type'] || ''); const s = raw.toString('utf8'); if (!s) return {}; if (ct.includes('json')) { try { return JSON.parse(s); } catch (e) { throw pay.bad('Request body is not valid JSON', 400); } } return Object.fromEntries(new URLSearchParams(s)); };
  const wantsStatus = (rec) => { const s = pay.view(rec, null).status; return s === 'review' ? 'pending' : s === 'reversed' ? 'failed' : s; };

  // returns true when the request was an API call of the public website (any host)
  async function api(req, res, url) {
    const p = url.pathname, m = req.method, q = url.searchParams;
    const route = (method, ...paths) => m === method && paths.includes(p);
    try {
      if (route('GET', '/api/config.php', '/api/public/config')) return json(res, 200, pay.publicConfig(), { 'cache-control': 'public, max-age=60' }), true;
      if (route('GET', '/api/health.php')) return json(res, 200, { ok: true, gateway_configured: !!env.PAYSTACK_SECRET_KEY }), true;
      if (route('POST', '/mpesaapi/initialize.php')) {
        pay.rateLimit(req, 'init', 8, 600); const b = parseBody(req, await readRaw(req));
        const email = pay.emailOk(b.email), def = pay.define(b); return json(res, 200, await pay.startMpesa(def, email, b.phone, { country: b.country })), true;
      }
      if (route('POST', '/cardpayment/checkout.php')) {
        pay.rateLimit(req, 'init', 8, 600); const b = parseBody(req, await readRaw(req));
        const email = pay.emailOk(b.email), def = pay.define(b); return json(res, 200, await pay.startCard(def, email, req)), true;
      }
      if (wapp && route('GET', '/api/whatsapp/webhook')) { const [code, msg] = wapp.verifyWebhook(q); return text(res, code, msg), true; }
      if (wapp && route('POST', '/api/whatsapp/webhook')) { const raw = await readRaw(req); const [code, msg] = wapp.handleWebhook(raw, req.headers['x-hub-signature-256']); return text(res, code, msg), true; }
      if (route('POST', '/mpesaapi/webhook.php')) { const raw = await readRaw(req); const [code, msg] = pay.webhook(raw, req.headers['x-paystack-signature']); return text(res, code, msg), true; }
      if (route('GET', '/mpesaapi/verify.php', '/cardpayment/verify.php')) {
        pay.rateLimit(req, 'view', 120, 60); const ref = String(q.get('reference') || '').trim(); if (!pay.validRef(ref)) return json(res, 422, { status: false, message: 'Invalid payment reference.' }), true;
        const rec = pay.find(ref); if (!rec) return json(res, 404, { status: false, message: 'Unknown payment reference.' }), true;
        return json(res, 200, { status: true, data: { reference: ref, status: wantsStatus(await pay.sync(rec)) } }), true;
      }
      if (route('GET', '/api/receipt.php')) {
        pay.rateLimit(req, 'view', 120, 60); const ref = String(q.get('reference') || q.get('trxref') || '').trim();
        if (!pay.validRef(ref)) return json(res, 422, { success: false, status: 'invalid', message: 'That payment reference does not look right.' }), true;
        const rec = pay.find(ref); if (!rec) return json(res, 404, { success: false, status: 'not_found', message: 'We could not find a payment with that reference.' }), true;
        const v = pay.view(await pay.sync(rec), req); if (v.status === 'success') v.qr_svg = pay.qrSvg(v.verify_url);
        return json(res, 200, { success: true, receipt: v, poll_ms: 3000 }), true;
      }
      if (route('GET', '/receipt/pdf', '/api/receipt-pdf.php')) {
        pay.rateLimit(req, 'pdf', 30, 60); const ref = String(q.get('reference') || '').trim(); const rec = pay.validRef(ref) && pay.find(ref);
        if (!rec) return text(res, 404, 'Receipt not found.'), true;
        const r = await pay.sync(rec); if (r.status !== 'success') return text(res, 409, 'A receipt is only available once the payment has been confirmed.'), true;
        const buf = pay.pdfFor(r, req);
        res.writeHead(200, { 'content-type': 'application/pdf', 'content-disposition': `${q.has('view') ? 'inline' : 'attachment'}; filename="Patte-Conservation-Receipt-${r.receipt_no}.pdf"`, 'content-length': buf.length, 'cache-control': 'private, no-store' }); res.end(buf); return true;
      }
      if (route('POST', '/api/receipt-email')) { // email the receipt to the address the payer gave when paying
        pay.rateLimit(req, 'mailr', 5, 3600); const b = parseBody(req, await readRaw(req)); const rec = pay.validRef(String(b.reference || '')) && pay.find(String(b.reference));
        if (!rec || rec.status !== 'success' || !rec.email) return json(res, 404, { success: false, message: 'No email address is saved for this receipt.' }), true;
        await sendReceiptMail(rec, rec.email, req); return json(res, 200, { success: true, message: 'Receipt sent to ' + rec.email.replace(/^(.).*(@.*)$/, '$1•••$2') }), true;
      }
      if (route('GET', '/api/verify-receipt.php')) {
        pay.rateLimit(req, 'verifyreceipt', 60, 60); const no = String(q.get('no') || '').trim().toUpperCase(), code = String(q.get('code') || '').trim().toUpperCase();
        if (!/^PC-\d{4}-\d{6}$/.test(no) || !/^[A-Z2-9]{10}$/.test(code)) return json(res, 422, { valid: false, message: 'Invalid receipt details.' }), true;
        const r = pay.list({ status: 'success', text: no, limit: 5 }).find((x) => x.receipt_no === no && x.verify_code === code);
        if (!r) return json(res, 404, { valid: false, message: 'No valid receipt matches these details.' }), true;
        const parts = r.payer_name.trim().split(/\s+/).filter(Boolean), short = parts.length ? parts[0] + (parts.length > 1 ? ' ' + parts[parts.length - 1][0] + '.' : '') : '';
        return json(res, 200, { valid: true, receipt_no: no, paid_at: r.paid_at, amount: r.amount, currency: r.currency, kind: r.source, payer: short, booking: r.source === 'fees' ? { vessel: r.vessel, visit_date: r.visit_date } : null, pax: r.items.reduce((a, i) => a + (+i.qty || 0), 0), items: r.items.map((i) => ({ label: i.group + ' — ' + i.label, qty: i.qty })), confirmed_at: r.visit_ok_at || null }), true;
      }
      if (route('GET', '/api/public/blog')) return json(res, 200, webc.publicBlog(), { 'cache-control': 'public, max-age=30' }), true;
      if (m === 'GET' && p.startsWith('/api/public/blog/')) { const o = webc.publicPost(decodeURIComponent(p.slice(17))); return o ? json(res, 200, o) : json(res, 404, { error: 'Post not found' }), true; }
      if (route('GET', '/api/public/projects')) return json(res, 200, webc.publicProjects(), { 'cache-control': 'public, max-age=30' }), true;
      if (m === 'GET' && p.startsWith('/api/public/projects/')) { const o = webc.publicProject(decodeURIComponent(p.slice(21))); return o ? json(res, 200, o) : json(res, 404, { error: 'Project not found' }), true; }
      if (route('GET', '/api/public/testimonials')) return json(res, 200, webc.publicTestimonials(), { 'cache-control': 'public, max-age=30' }), true;
      if (route('POST', '/api/public/testimonials')) return json(res, 200, webc.submitTestimonial(req, parseBody(req, await readRaw(req)))), true;
      if (route('POST', '/api/public/feedback')) return json(res, 200, webc.submitFeedback(req, parseBody(req, await readRaw(req)))), true;
      if (route('GET', '/api/public/site')) return json(res, 200, webc.siteInfo(), { 'cache-control': 'public, max-age=30' }), true;
      if (m === 'GET' && /^\/api\/files\/[a-f0-9]{24}$/.test(p) && files) { const f = files(p.slice(11), q.get('k')); if (!f) return json(res, 404, { error: 'File not found' }), true; res.writeHead(200, { 'content-type': f.mime, 'cache-control': 'public, max-age=86400' }); res.end(f.raw); return true; }
    } catch (e) {
      if (e instanceof pay.PayError) { json(res, e.code, { success: false, status: false, ok: false, valid: false, message: e.message, error: e.message }); return true; }
      console.error('[site]', e); json(res, 500, { success: false, message: 'Something went wrong. Please try again.' }); return true;
    }
    return false;
  }

  // static pages with clean URLs
  function serve(req, res, url) {
    if (!['GET', 'HEAD'].includes(req.method)) return text(res, 405, 'Method not allowed');
    let p; try { p = decodeURIComponent(url.pathname); } catch (e) { return text(res, 400, 'Bad request'); }
    const sec = { 'x-content-type-options': 'nosniff', 'x-frame-options': 'SAMEORIGIN', 'referrer-policy': 'strict-origin-when-cross-origin', 'permissions-policy': 'camera=(), microphone=(), geolocation=()' };
    const redir = (to) => { res.writeHead(301, { location: to + url.search, ...sec }); res.end(); };
    if (p === '/admin' || p.startsWith('/admin/')) { const portal = env.PORTAL_URL || 'https://portal.patteconservation.org'; res.writeHead(302, { location: portal + '/#tourism', ...sec }); return res.end(); }
    if (/^\/home\/(index\.html)?$/.test(p)) return redir('/');
    let m = /^\/(about|team|project|partner|blog|fees|donate)\/(?:\1|index)\.html$/.exec(p); if (m) return redir('/' + m[1] + '/');
    if (p === '/project/projects.html') return redir('/project/'); if (p === '/donation-success.html') return redir('/'); if (p === '/fees/receipt.html') return redir('/receipt/');
    if (PAGES.includes(p.slice(1))) return redir(p + '/');
    if (BLOCKED.test(p)) return text(res, 404, 'Not found');
    let f = path.join(siteDir, path.normalize(p)); if (!f.startsWith(siteDir)) return text(res, 404, 'Not found');
    try { if (fs.statSync(f).isDirectory()) f = path.join(f, 'index.html'); } catch (e) { /* missing */ }
    if (!fs.existsSync(f)) { res.writeHead(404, { 'content-type': 'text/html; charset=utf-8', ...sec }); return res.end('<!doctype html><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>Page not found</title><body style="font-family:system-ui;text-align:center;padding:4rem 1rem"><h1>Page not found</h1><p><a href="/">Back to Patte Conservation</a></p>'); }
    const ext = path.extname(f).toLowerCase(), st = fs.statSync(f);
    res.writeHead(200, { 'content-type': MIME[ext] || 'application/octet-stream', 'content-length': st.size, 'cache-control': /\.(html|js|css)$/.test(ext) ? 'no-cache' : 'public, max-age=604800', ...sec });
    if (req.method === 'HEAD') return res.end(); fs.createReadStream(f).pipe(res);
  }
  return { isSiteHost, api, serve };
}
module.exports = { create };
