const test = require('node:test'); const assert = require('node:assert/strict');
const { create } = require('../server/whatsapp');
const store = {}; const db = { getSetting: (k) => store[k], setSetting: (k, v) => { store[k] = v; } };
test('number normalising', () => {
  const w = create(db);
  assert.equal(w.normalise('0712 345 678'), '254712345678'); assert.equal(w.normalise('712345678'), '254712345678');
  assert.equal(w.normalise('+254 712 345 678'), '254712345678'); assert.equal(w.normalise('+44 7700 900123'), '447700900123');
  assert.throws(() => w.normalise('12')); assert.throws(() => w.normalise('+712345678'));
});
test('sends a template message with the PDF as header, and a plain document without a template', async () => {
  const calls = [];
  const fake = async (url, init) => { calls.push({ url, init }); return { ok: true, status: 200, json: async () => (url.endsWith('/media') ? { id: 'MEDIA1' } : { messages: [{ id: 'wamid.1' }] }) }; };
  const w = create(db, fake); assert.equal(w.configured({}), false);
  w.save({ phoneId: '123456', token: 'EAAtoken', template: 'receipt_pdf', lang: 'en' }); assert.equal(w.configured({}), true);
  let r = await w.sendReceipt({ to: '0712345678', pdf: Buffer.from('%PDF-1.4'), filename: 'r.pdf', name: 'Amina', receiptNo: 'PC-1', amountText: 'KES 500.00', caption: 'x' }, {});
  assert.equal(r.to, '254712345678'); assert.match(calls[0].url, /\/123456\/media$/); assert.equal(calls[0].init.headers.authorization, 'Bearer EAAtoken');
  const m = JSON.parse(calls[1].init.body); assert.equal(m.type, 'template'); assert.equal(m.template.name, 'receipt_pdf'); assert.equal(m.template.components[0].parameters[0].document.id, 'MEDIA1'); assert.equal(m.template.components[1].parameters.length, 3);
  w.save({ template: '' }); calls.length = 0;
  await w.sendReceipt({ to: '+254712345678', pdf: Buffer.from('%PDF'), filename: 'r.pdf', name: 'A', receiptNo: 'PC-1', amountText: 'KES 1', caption: 'hello' }, {});
  const d = JSON.parse(calls[1].init.body); assert.equal(d.type, 'document'); assert.equal(d.document.caption, 'hello');
  assert.equal(w.publicInfo({}).tokenSet, true); assert.equal('token' in w.publicInfo({}), false, 'the token is never returned');
});
test('explains a refused message in plain words', async () => {
  const fake = async () => ({ ok: false, status: 400, json: async () => ({ error: { code: 131047, message: 'Re-engagement message' } }) });
  const w = create(db, fake);
  await assert.rejects(() => w.sendReceipt({ to: '0712345678', pdf: Buffer.from('x'), filename: 'r.pdf', name: 'A', receiptNo: '1', amountText: 'KES 1' }, {}), /24 hours/);
});

test('delivery reports from Meta update the status of a sent receipt', () => {
  const { DatabaseSync } = require('node:sqlite'); const crypto = require('node:crypto');
  const mem = new DatabaseSync(':memory:'); const st = {}; mem.getSetting = (k, d) => (k in st ? st[k] : d); mem.setSetting = (k, v) => { st[k] = v; };
  const wa = require('../server/whatsapp').create(mem);
  wa.save({ phoneId: '123456', token: 'tok', appSecret: 's3cret' });
  const info = wa.publicInfo(); assert(info.verifyToken && info.verifyToken.length >= 20); assert.equal(info.appSecretSet, true); assert(!JSON.stringify(info).includes('s3cret'));
  assert.deepEqual(wa.verifyWebhook(new URLSearchParams({ 'hub.mode': 'subscribe', 'hub.verify_token': info.verifyToken, 'hub.challenge': '777' })), [200, '777']);
  assert.equal(wa.verifyWebhook(new URLSearchParams({ 'hub.mode': 'subscribe', 'hub.verify_token': 'wrong', 'hub.challenge': '777' }))[0], 403);
  wa.recordSent('wamid.A', 'PC-REF', '254712345678', 'Ranger');
  assert.equal(wa.statusFor('PC-REF').status, 'accepted');
  const post = (statuses, sig) => { const raw = Buffer.from(JSON.stringify({ entry: [{ changes: [{ value: { statuses } }] }] })); return wa.handleWebhook(raw, sig === undefined ? 'sha256=' + crypto.createHmac('sha256', 's3cret').update(raw).digest('hex') : sig); };
  assert.equal(post([{ id: 'wamid.A', status: 'sent' }], 'sha256=bad')[0], 401);
  assert.equal(wa.statusFor('PC-REF').status, 'accepted');
  assert.equal(post([{ id: 'wamid.A', status: 'delivered' }])[0], 200); assert.equal(wa.statusFor('PC-REF').status, 'delivered');
  post([{ id: 'wamid.A', status: 'sent' }]); assert.equal(wa.statusFor('PC-REF').status, 'delivered', 'a late "sent" report must not move it backwards');
  post([{ id: 'wamid.A', status: 'read' }]); assert.equal(wa.statusFor('PC-REF').status, 'read');
  wa.recordSent('wamid.B', 'PC-REF2', '254700000000', 'Ranger');
  post([{ id: 'wamid.B', status: 'failed', errors: [{ code: 131026, title: 'Message undeliverable' }] }]);
  const f = wa.statusFor('PC-REF2'); assert.equal(f.status, 'failed'); assert(f.detail.length > 10);
});
