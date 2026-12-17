// End-to-end check of the payments, receipts, blog and website APIs against a mock Paystack.  node --no-warnings test/payments.test.js
const http = require('node:http'), crypto = require('node:crypto'), assert = require('node:assert'), os = require('node:os'), path = require('node:path'), fs = require('node:fs');
const SECRET = 'sk_test_mock123';
const charges = {}; // reference -> {amount,status}
const mock = http.createServer((req, res) => {
  let b = ''; req.on('data', (d) => (b += d)); req.on('end', () => {
    const j = b ? JSON.parse(b) : {}, send = (o, c = 200) => { res.writeHead(c, { 'content-type': 'application/json' }); res.end(JSON.stringify(o)); };
    if (req.headers.authorization !== 'Bearer ' + SECRET) return send({ status: false, message: 'bad key' }, 401);
    if (req.method === 'POST' && req.url === '/refund') { global.__refunds = (global.__refunds || []).concat([j]); return send({ status: true, data: { status: 'pending' } }); }
    if (req.method === 'POST' && req.url === '/charge') { charges[j.reference] = { amount: j.amount, status: 'pending', currency: j.currency }; return send({ status: true, data: { status: 'pay_offline', display_text: 'Enter PIN' } }); }
    if (req.method === 'POST' && req.url === '/transaction/initialize') { charges[j.reference] = { amount: j.amount, status: 'pending', currency: j.currency }; return send({ status: true, data: { authorization_url: 'https://checkout.mock/' + j.reference } }); }
    const m = /^\/transaction\/verify\/(.+)$/.exec(req.url);
    if (m) { const c = charges[m[1]]; if (!c) return send({ status: false, message: 'Transaction reference not found' }, 404); return send({ status: true, data: { reference: m[1], status: c.status, amount: c.amount, currency: c.currency, channel: 'mobile_money', paid_at: new Date().toISOString(), id: 777, receipt_number: 'QWE123' } }); }
    send({ status: false, message: 'nope' }, 404);
  });
});
const call = (port, host, method, p, body, hdr = {}) => new Promise((ok, no) => {
  const data = body == null ? null : typeof body === 'string' ? body : JSON.stringify(body);
  const r = http.request({ port, host: '127.0.0.1', method, path: p, headers: { host, ...(data ? { 'content-type': typeof body === 'string' ? 'application/x-www-form-urlencoded' : 'application/json', 'content-length': Buffer.byteLength(data) } : {}), ...hdr } }, (res) => { const c = []; res.on('data', (d) => c.push(d)); res.on('end', () => { const buf = Buffer.concat(c); let j = null; try { j = JSON.parse(buf.toString()); } catch (e) { /* not json */ } ok({ status: res.statusCode, json: j, buf, headers: res.headers }); }); });
  r.on('error', no); if (data) r.write(data); r.end();
});
(async () => {
  await new Promise((r) => mock.listen(9911, r));
  Object.assign(process.env, { PAYSTACK_SECRET_KEY: SECRET, PAYSTACK_API_BASE: 'http://127.0.0.1:9911', SITE_URL: 'https://patteconservation.org', USD_KES_RATE: '130', SITE_HOSTS: 'patteconservation.org', PAY_SYNC_MS: '0' });
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'pops-pay-'));
  const { createApp } = require('../server/index.js');
  const { server, db } = createApp({ dbFile: path.join(dir, 'pops.sqlite'), webDir: path.join(__dirname, '..', 'web', 'dist'), adminEmail: 'a@patteconservation.org', adminPassword: 'Testpass123' });
  await new Promise((r) => server.listen(9910, r));
  const SITE = 'patteconservation.org', PORTAL = 'portal.patteconservation.org', P = 9910;
  let r = await call(P, SITE, 'GET', '/'); assert.equal(r.status, 200); assert(/<html/i.test(r.buf.toString()), 'home page');
  r = await call(P, SITE, 'GET', '/fees'); assert.equal(r.status, 301);
  r = await call(P, SITE, 'GET', '/api/config.php'); assert.equal(r.json.rates.USD, 130); assert(r.json.currencies.EUR);
  // USD donation by M-Pesa from the website
  r = await call(P, SITE, 'POST', '/mpesaapi/initialize.php', 'source=donate&email=d%40x.org&amount=50&currency=USD&description=Test&payerName=Jane+Donor&phone=0712345678');
  assert.equal(r.status, 200, JSON.stringify(r.json)); const ref = r.json.reference; assert.equal(charges[ref].amount, 650000, 'USD 50 x 130 = KES 6,500');
  r = await call(P, SITE, 'GET', '/api/receipt.php?reference=' + ref); assert.equal(r.json.receipt.status, 'pending');
  charges[ref].status = 'success';
  r = await call(P, SITE, 'GET', '/api/receipt.php?reference=' + ref); assert.equal(r.json.receipt.status, 'success'); assert.match(r.json.receipt.receipt_no, /^PC-\d{4}-000001$/); assert.equal(r.json.receipt.original.currency, 'USD'); assert(r.json.receipt.qr_svg.startsWith('<svg'));
  const no = r.json.receipt.receipt_no, code = r.json.receipt.verify_code;
  r = await call(P, SITE, 'GET', '/receipt/pdf?reference=' + ref); assert.equal(r.status, 200); assert(r.buf.slice(0, 5).toString() === '%PDF-');
  r = await call(P, SITE, 'GET', `/api/verify-receipt.php?no=${no}&code=${code}`); assert.equal(r.json.valid, true);
  // webhook signature
  const raw = JSON.stringify({ event: 'charge.success', data: { reference: ref, status: 'success', amount: 650000, currency: 'KES' } });
  r = await call(P, SITE, 'POST', '/mpesaapi/webhook.php', raw, { 'x-paystack-signature': 'bad', 'content-type': 'application/json' }); assert.equal(r.status, 401);
  r = await call(P, SITE, 'POST', '/mpesaapi/webhook.php', raw, { 'x-paystack-signature': crypto.createHmac('sha512', SECRET).update(raw).digest('hex'), 'content-type': 'application/json' }); assert.equal(r.status, 200);
  // tampered amount => mismatch, no receipt
  r = await call(P, SITE, 'POST', '/mpesaapi/initialize.php', 'source=donate&email=d%40x.org&amount=500&payerName=Tamper&phone=0712345678'); const ref2 = r.json.reference; charges[ref2].status = 'success'; charges[ref2].amount = 100;
  r = await call(P, SITE, 'GET', '/api/receipt.php?reference=' + ref2); assert.equal(r.json.receipt.status, 'review');
  // fees: server-side pricing
  const cats = JSON.stringify([{ id: 'KE_Adult', quantity: 2 }, { id: 'NR_Adult', quantity: 1 }]); const vd = new Date(Date.now() + 5 * 864e5).toISOString().slice(0, 10);
  r = await call(P, SITE, 'POST', '/mpesaapi/initialize.php', new URLSearchParams({ source: 'fees', email: 'f@x.org', categories: cats, boatName: 'MV Test', visitDate: vd, payerName: 'Visitor', phone: '254712345678' }).toString()); assert.equal(r.status, 200, JSON.stringify(r.json)); const ref3 = r.json.reference; assert.equal(charges[ref3].amount, (1000 + 1300) * 100);
  charges[ref3].status = 'success'; await call(P, SITE, 'GET', '/api/receipt.php?reference=' + ref3);
  // staff portal
  r = await call(P, PORTAL, 'POST', '/api/login', { email: 'a@patteconservation.org', password: 'Testpass123' }); const tok = r.json.token; const H = { authorization: 'Bearer ' + tok };
  r = await call(P, PORTAL, 'POST', '/api/password', { current: 'Testpass123', password: 'Newpass12345' }, H); const H2 = { authorization: 'Bearer ' + r.json.token };
  r = await call(P, PORTAL, 'GET', '/api/payments', null, H2); assert.equal(r.status, 200); assert(r.json.payments.length >= 3);
  r = await call(P, PORTAL, 'POST', '/api/payments/stk', { source: 'donate', amount: 1000, payerName: 'Walk-in', phone: '0722000111', description: 'At the gate' }, H2); assert.equal(r.status, 200, JSON.stringify(r.json)); const ref4 = r.json.reference; charges[ref4].status = 'success';
  r = await call(P, PORTAL, 'GET', '/api/payments/' + ref4, null, H2); assert.equal(r.json.payment.status, 'success'); assert.equal(r.json.payment.origin, 'staff');
  r = await call(P, PORTAL, 'POST', '/api/payments/manual', { method: 'cash', source: 'donate', amount: 2500, payerName: 'Cash donor', paymentRef: 'BK-1' }, H2); assert.equal(r.status, 200, JSON.stringify(r.json)); assert(r.json.receipt.receipt_no);
  const cashRef = r.json.payment.reference;
  // bank / till: waits for approval, no receipt until approved, duplicate reference refused
  r = await call(P, PORTAL, 'POST', '/api/payments/manual', { method: 'bank', source: 'donate', amount: 7000, payerName: 'Bank donor', paymentRef: 'TRX900' }, H2); assert.equal(r.status, 200, JSON.stringify(r.json)); assert.equal(r.json.payment.status, 'awaiting'); assert(!r.json.payment.receipt_no);
  const bankRef = r.json.payment.reference;
  r = await call(P, PORTAL, 'POST', '/api/payments/manual', { method: 'bank', source: 'donate', amount: 7000, payerName: 'Again', paymentRef: 'trx900' }, H2); assert.equal(r.status, 422);
  r = await call(P, PORTAL, 'POST', '/api/payments/manual', { method: 'mpesa-manual', source: 'donate', amount: 500, payerName: 'No ref' }, H2); assert.equal(r.status, 422);
  r = await call(P, PORTAL, 'POST', `/api/payments/${bankRef}/approve`, {}, H2); assert.equal(r.status, 200, JSON.stringify(r.json)); assert.equal(r.json.payment.status, 'success'); assert(r.json.receipt.receipt_no);
  r = await call(P, PORTAL, 'POST', '/api/payments/manual', { method: 'mpesa-manual', source: 'donate', amount: 800, payerName: 'Till payer', paymentRef: 'QJK1TILL01' }, H2); const tillRef = r.json.payment.reference;
  r = await call(P, PORTAL, 'POST', `/api/payments/${tillRef}/decline`, { note: 'Not on statement' }, H2); assert.equal(r.json.payment.status, 'failed');
  r = await call(P, PORTAL, 'GET', '/api/payments/lookup?q=' + encodeURIComponent(`https://patteconservation.org/verify/?no=${no}&code=${code}`), null, H2); assert.equal(r.json.matches.length, 1);
  r = await call(P, PORTAL, 'POST', `/api/payments/${ref3}/verify-visit`, { note: 'checked at jetty' }, H2); assert(r.json.payment.visit_ok_at);
  r = await call(P, PORTAL, 'POST', `/api/payments/${ref3}/reconcile`, {}, H2); assert(r.json.fin_ref); r = await call(P, PORTAL, 'POST', `/api/payments/${ref3}/reconcile`, {}, H2); assert(r.json.already);
  r = await call(P, PORTAL, 'GET', '/api/docs?only=fin', null, H2); assert.equal(r.json.docs.fin.length, 1);
  r = await call(P, PORTAL, 'GET', '/api/payments/report', null, H2); assert(r.json.total > 0); console.log('report total', r.json.total, r.json.by_source);
  r = await call(P, PORTAL, 'GET', '/api/payments/export?t=' + tok.slice(0, 0) + '', null, H2); assert.match(r.buf.toString(), /Receipt no/);
  r = await call(P, PORTAL, 'GET', `/api/payments/${cashRef}/pdf`, null, H2); assert.equal(r.buf.slice(0, 5).toString(), '%PDF-');
  // blog + testimonials + feedback
  r = await call(P, PORTAL, 'POST', '/api/web/blog', { title: 'First field update', body: '## Hello\n\nPatrols are going well.', excerpt: 'Short', status: 'published' }, H2); assert.equal(r.status, 200, JSON.stringify(r.json)); const slug = r.json.post.slug;
  r = await call(P, SITE, 'GET', '/api/public/blog'); assert.equal(r.json.posts.length, 12, 'eleven built-in stories plus the new one'); assert(r.json.posts.find((x) => x.slug === slug).html.includes('<h3>Hello</h3>')); r = await call(P, SITE, 'GET', '/api/public/blog/' + slug); assert.equal(r.status, 200); r = await call(P, SITE, 'GET', '/api/public/projects'); assert.equal(r.json.projects.length, 4); r = await call(P, SITE, 'GET', '/api/public/projects/coral-restoration'); assert.equal(r.status, 200);
  r = await call(P, PORTAL, 'POST', '/api/web/projects', { title: 'Test project', summary: 's', kind: 'future', status: 'Planned' }, H2); assert.equal(r.status, 200, JSON.stringify(r.json)); const pid = r.json.project.id; r = await call(P, PORTAL, 'DELETE', '/api/web/projects/' + pid, null, H2); assert.equal(r.status, 200);
  r = await call(P, SITE, 'POST', '/api/public/testimonials', { name: 'Ann', rating: 5, message: 'Great', country: 'UK' }); assert.equal(r.json.pending, true);
  r = await call(P, SITE, 'GET', '/api/public/testimonials'); assert.equal(r.json.count, 0);
  r = await call(P, PORTAL, 'GET', '/api/web/testimonials', null, H2); const tid = r.json.items[0].id; await call(P, PORTAL, 'PATCH', '/api/web/testimonials/' + tid, { status: 'approved' }, H2);
  r = await call(P, SITE, 'GET', '/api/public/testimonials'); assert.equal(r.json.count, 1); assert.equal(r.json.average, 5);
  r = await call(P, SITE, 'POST', '/api/public/feedback', 'name=A&email=a%40b.org&message=Nice'); assert.equal(r.json.ok, true);
  r = await call(P, PORTAL, 'GET', '/api/web/feedback', null, H2); assert.equal(r.json.unread, 1);
  // portal host still serves the app, public host does not expose portal API
  r = await call(P, PORTAL, 'GET', '/'); assert(/POps/.test(r.buf.toString()));
  r = await call(P, SITE, 'POST', '/api/login', { email: 'a', password: 'b' }); assert.equal(r.status, 404);
  r = await call(P, SITE, 'GET', '/admin/'); assert.equal(r.status, 302);
  // staff-only extras: boat hire from Prices, visitor and movement details, separate WhatsApp number
  r = await call(P, PORTAL, 'PUT', '/api/fees/boat-speed', { label: 'Speedboat hire', currency: 'KES', amount: 12000, per: 'boat' }, H2); assert.equal(r.status, 200, JSON.stringify(r.json));
  const hireCode = (r.json.fees.find((f) => f.label === 'Speedboat hire') || {}).code; assert(hireCode, 'speedboat code');
  r = await call(P, PORTAL, 'POST', '/api/payments/manual', { method: 'cash', source: 'fees', categories: [{ id: 'KE_Adult', quantity: 2 }], hire: [{ code: hireCode, qty: 1 }], boatName: 'Queen', visitDate: '2026-12-15', payerName: 'Visitor X', whatsapp: '+254 722 000 999', visit: { vtype: 'tourist', nationality: 'Kenyan', guests: 2, activity: 'Snorkelling', destination: 'Iweni', captain: 'Ali', reg: 'KMA-1', from: 'Manda Bay', to: 'Iweni', bmu: 'Pate BMU' } }, H2);
  assert.equal(r.status, 200, JSON.stringify(r.json)); assert.equal(r.json.payment.amount, 13000); const visRef = r.json.payment.reference;
  assert.equal(r.json.payment.whatsapp, '+254722000999'); assert.equal(r.json.payment.visit.captain, 'Ali'); assert(r.json.payment.items.some((i) => i.group === 'Conservation boat'));
  r = await call(P, PORTAL, 'POST', '/api/payments/manual', { method: 'cash', source: 'fees', categories: [{ id: 'KE_Adult', quantity: 1 }], hire: [{ code: 'nope', qty: 1 }], boatName: 'Q', visitDate: '2026-12-15', payerName: 'V' }, H2); assert.equal(r.status, 422);
  // refund: cash is recorded by hand, partial then full, never more than was paid
  r = await call(P, PORTAL, 'POST', `/api/payments/${visRef}/refund`, { amount: 500 }, H2); assert.equal(r.status, 422);
  r = await call(P, PORTAL, 'POST', `/api/payments/${visRef}/refund`, { amount: 500, reason: 'One guest did not travel' }, H2); assert.equal(r.status, 200, JSON.stringify(r.json)); assert.equal(r.json.payment.refunded, 500); assert.equal(r.json.payment.status, 'success');
  r = await call(P, PORTAL, 'POST', `/api/payments/${visRef}/refund`, { amount: 99999, reason: 'too much' }, H2); assert.equal(r.status, 422);
  r = await call(P, PORTAL, 'POST', `/api/payments/${visRef}/refund`, { reason: 'Trip cancelled' }, H2); assert.equal(r.status, 200); assert.equal(r.json.payment.status, 'reversed'); assert.equal(r.json.payment.net, 0);
  // delete: failed record goes without a reason; a paid record needs one; the copy stays in the audit trail
  r = await call(P, PORTAL, 'DELETE', `/api/payments/${tillRef}`, {}, H2); assert.equal(r.status, 200, JSON.stringify(r.json));
  r = await call(P, PORTAL, 'GET', `/api/payments/${tillRef}`, null, H2); assert.equal(r.status, 404);
  r = await call(P, PORTAL, 'DELETE', `/api/payments/${bankRef}`, {}, H2); assert.equal(r.status, 422);
  r = await call(P, PORTAL, 'DELETE', `/api/payments/${bankRef}?reason=Entered%20twice%20by%20mistake`, null, H2); assert.equal(r.status, 200);
  r = await call(P, PORTAL, 'GET', `/api/payments/${bankRef}`, null, H2); assert.equal(r.status, 404);
  console.log('ALL PAYMENT TESTS PASSED'); server.close(); mock.close(); process.exit(0);
})().catch((e) => { console.error('FAIL', e); process.exit(1); });
