// Patte payments: Paystack (M-Pesa STK push + card), staff-initiated STK, manual cash/bank entries, receipts, verification.
// Ported from the earlier PHP site so the website and the portal share one database. Rules unchanged:
//  - the SERVER decides prices and totals; the browser only says which categories and how many
//  - the row is written BEFORE Paystack is called, with our own unguessable reference
//  - a payment is "success" only when Paystack confirms the same reference, currency and amount
const crypto = require('node:crypto');
const QR = require('./qr');
const { receiptPdf } = require('./pdf');

const ORG = { name: 'Patte Conservation', tagline: 'Community Marine Conservation · Pate Island, Lamu County, Kenya', email: 'iwenilmma@gmail.com', phone: '+254 111 293 337', location: 'Pate Island, Lamu County, Kenya' };

const DEFAULT_CATALOG = {
  KE_Adult: { label: 'Adult', group: 'Kenyan Resident / E.A Citizen', price: 500, currency: 'KES' },
  KE_Child: { label: 'Child / Student', group: 'Kenyan Resident / E.A Citizen', price: 300, currency: 'KES' },
  NR_Adult: { label: 'Adult', group: 'Non-Resident', price: 10, currency: 'USD' },
  NR_Child: { label: 'Child / Student', group: 'Non-Resident', price: 6, currency: 'USD' },
  DIV_EA: { label: 'EA Citizen / Kenyan Resident', group: 'Recreational Diving', price: 1000, currency: 'KES' },
  DIV_NR: { label: 'Non-Resident', group: 'Recreational Diving', price: 15, currency: 'USD' },
  ACT_Research: { label: 'Research', group: 'Other Activities', price: 10000, currency: 'KES' },
  ACT_Film_Small: { label: 'Filming (less than 10 crews)', group: 'Other Activities', price: 20000, currency: 'KES' },
  ACT_Film_Large: { label: 'Filming (more than 10 crews)', group: 'Other Activities', price: 30000, currency: 'KES' },
};
const CURRENCIES = { KES: { symbol: 'KSh', name: 'Kenya shilling' }, USD: { symbol: '$', name: 'US dollar' }, EUR: { symbol: '€', name: 'Euro' }, GBP: { symbol: '£', name: 'Pound sterling' } };

class PayError extends Error { constructor(code, msg, detail = '') { super(msg); this.code = code; this.detail = detail; } }
const bad = (m, code = 422) => new PayError(code, m);

function create({ db, env = process.env, audit }) {
  const q = (sql, ...a) => db.prepare(sql).all(...a);
  const one = (sql, ...a) => db.prepare(sql).get(...a);
  const run = (sql, ...a) => db.prepare(sql).run(...a);
  const now = () => new Date().toISOString().replace(/\.\d+Z$/, '+00:00');
  const log = (m, ctx) => console.error('[patte-payments] ' + m + (ctx ? ' ' + JSON.stringify(ctx) : ''));

  db.exec(`CREATE TABLE IF NOT EXISTS payments(
    reference TEXT PRIMARY KEY, expected_amount INTEGER NOT NULL, currency TEXT NOT NULL DEFAULT 'KES', email TEXT NOT NULL DEFAULT '',
    method TEXT NOT NULL, source TEXT NOT NULL, status TEXT NOT NULL DEFAULT 'initialized', metadata TEXT NOT NULL DEFAULT '{}',
    provider_status TEXT, created_at TEXT NOT NULL, paid_at TEXT, verified_at TEXT);
  CREATE TABLE IF NOT EXISTS webhook_events(event_key TEXT PRIMARY KEY, reference TEXT, event_type TEXT, received_at TEXT NOT NULL);
  CREATE TABLE IF NOT EXISTS rate_limits(bucket TEXT NOT NULL, window INTEGER NOT NULL, hits INTEGER NOT NULL DEFAULT 0, PRIMARY KEY(bucket,window));`);
  const have = new Set(q('PRAGMA table_info(payments)').map((c) => c.name));
  const ADD = { receipt_no: 'TEXT', receipt_year: 'INTEGER', receipt_seq: 'INTEGER', verify_code: 'TEXT', payer_name: 'TEXT', phone: 'TEXT', amount_paid: 'INTEGER', channel: 'TEXT', instrument: 'TEXT', fx_rate: 'REAL', line_items: 'TEXT', provider_ref: 'TEXT', failure_note: 'TEXT', updated_at: 'TEXT',
    entered_by: 'TEXT', entered_by_name: 'TEXT', origin: "TEXT DEFAULT 'web'", orig_currency: 'TEXT', orig_amount: 'REAL', orig_rate: 'REAL', project_id: 'TEXT', country: 'TEXT',
    visit_ok_at: 'TEXT', visit_ok_by: 'TEXT', visit_ok_name: 'TEXT', visit_note: 'TEXT', fin_ref: 'TEXT', fin_at: 'TEXT', sent_log: 'TEXT', refunded_amount: 'INTEGER', refund_status: 'TEXT', refund_note: 'TEXT', refund_at: 'TEXT', refund_by: 'TEXT', refund_ref: 'TEXT' };
  for (const [k, t] of Object.entries(ADD)) if (!have.has(k)) db.exec(`ALTER TABLE payments ADD COLUMN ${k} ${t}`);
  db.exec('CREATE UNIQUE INDEX IF NOT EXISTS idx_payments_receipt_no ON payments(receipt_no); CREATE INDEX IF NOT EXISTS idx_payments_created ON payments(created_at); CREATE INDEX IF NOT EXISTS idx_payments_status ON payments(status)');

  /* ---------- config ---------- */
  const secretKey = () => { const k = env.PAYSTACK_SECRET_KEY; if (!k || !/^sk_(test|live)_/.test(k)) throw new PayError(500, 'Payment gateway is not configured.'); return k; };
  const apiBase = () => (env.PAYSTACK_API_BASE || 'https://api.paystack.co').replace(/\/+$/, '');
  const siteUrl = (req) => { if (env.SITE_URL) return env.SITE_URL.replace(/\/+$/, ''); const h = String((req && req.headers.host) || 'localhost').replace(/[^A-Za-z0-9.:-]/g, ''); return ((req && req.headers['x-forwarded-proto'] === 'https') ? 'https' : 'http') + '://' + h; };
  const rates = () => {
    const s = db.getSetting('fxRates', null) || {};
    const usd = +s.USD || +env.USD_KES_RATE || 129.5;
    return { KES: 1, USD: usd >= 50 && usd <= 500 ? usd : 129.5, EUR: +s.EUR || +env.EUR_KES_RATE || 150, GBP: +s.GBP || +env.GBP_KES_RATE || 172 };
  };
  const catalog = () => db.getSetting('catalog', null) || DEFAULT_CATALOG;
  const publicConfig = () => ({ usd_kes_rate: rates().USD, rates: rates(), currencies: CURRENCIES, catalog: catalog() });

  /* ---------- helpers ---------- */
  const clientIp = (req) => {
    const ip = (req.socket.remoteAddress || '0.0.0.0').replace(/^::ffff:/, '');
    const priv = /^(127\.|10\.|192\.168\.|172\.(1[6-9]|2\d|3[01])\.|::1$|fc|fd)/.test(ip);
    const xff = String(req.headers['x-forwarded-for'] || '').split(',').map((s) => s.trim()).filter(Boolean);
    return priv && xff.length ? xff[xff.length - 1] : ip;
  };
  const rateLimit = (req, bucket, limit, windowSec) => {
    try {
      const win = Math.floor(Date.now() / 1000 / windowSec), key = bucket + ':' + crypto.createHash('sha256').update(clientIp(req) + '|' + (env.PAYSTACK_SECRET_KEY || '')).digest('hex');
      run('INSERT INTO rate_limits(bucket,window,hits) VALUES(?,?,1) ON CONFLICT(bucket,window) DO UPDATE SET hits=hits+1', key, win);
      if (one('SELECT hits FROM rate_limits WHERE bucket=? AND window=?', key, win).hits > limit) throw new PayError(429, 'Too many requests. Please wait a moment and try again.');
      if (Math.random() < 0.02) run('DELETE FROM rate_limits WHERE window < ?', win - 5);
    } catch (e) { if (e instanceof PayError) throw e; log('rate limit error', { e: e.message }); }
  };
  const cleanText = (v, max) => String(v == null ? '' : v).replace(/[\x00-\x1F\x7F]+/g, ' ').trim().slice(0, max);
  const emailOk = (e) => { e = cleanText(e, 160); if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(e)) throw bad('Enter a valid email address.'); return e; };
  const phoneKe = (raw) => {
    const p = String(raw || '').replace(/[\s\-()]/g, ''); let m;
    if ((m = /^0?([17]\d{8})$/.exec(p))) return '254' + m[1];
    if ((m = /^\+?(254[17]\d{8})$/.exec(p))) return m[1];
    throw bad('Enter a valid Kenyan M-Pesa phone number (e.g. 0712 345678).');
  };
  const prettyInstrument = (ins, method) => { if (!ins) return ''; const m = /^(M-Pesa|Bank|Cash) ref (.+)$/i.exec(String(ins)); if (!m) return String(ins); const k = m[1].toLowerCase(); return k === 'bank' ? 'Bank reference ' + m[2] : k === 'cash' ? 'Cash reference ' + m[2] : (method === 'mpesa-manual' ? 'M-Pesa Paybill/Till code ' : 'M-Pesa code ') + m[2]; };
  const maskPhone = (p) => { const m = /^254(\d)\d{5}(\d{3})$/.exec(p || ''); return m ? `+254 ${m[1]}•• ••• ${m[2]}` : ''; };
  const newRef = () => 'PC-' + crypto.randomBytes(12).toString('hex').toUpperCase();
  const validRef = (r) => /^[A-Za-z0-9._=-]{5,100}$/.test(r);
  const EAT = (d) => new Date(new Date(d).getTime() + 3 * 3600e3);
  const todayEat = () => EAT(Date.now()).toISOString().slice(0, 10);

  /* ---------- definitions ---------- */
  function feeAmount(categoriesJson) {
    let cats; try { cats = typeof categoriesJson === 'string' ? JSON.parse(categoriesJson) : categoriesJson; } catch (e) { cats = null; }
    if (!Array.isArray(cats) || !cats.length) throw bad('Select at least one fee category.');
    const cat = catalog(), fx = rates().USD, qty = {};
    for (const it of cats) {
      const id = String(it && it.id || ''), rawQ = it && it.quantity !== undefined ? +it.quantity : 1, n = Number.isInteger(rawQ) ? rawQ : NaN;
      if (!cat[id] || !(n >= 1 && n <= 100)) throw bad('Invalid fee category or quantity.');
      qty[id] = (qty[id] || 0) + n; if (qty[id] > 100) throw bad('Invalid fee category or quantity.');
    }
    let total = 0; const items = [];
    for (const [id, n] of Object.entries(qty)) {
      const c = cat[id], line = c.currency === 'USD' ? Math.round(c.price * n * fx) : Math.round(c.price * n); total += line;
      items.push({ id, label: c.label, group: c.group, qty: n, unit: c.price, unit_currency: c.currency, subtotal_kes: line });
    }
    if (total < 1 || total > 50000000) throw bad('The fee amount is outside the permitted range.');
    return [total, items];
  }
  /* Portal-only extras: boat hire (speedboat, dhow, power boat) priced from the Prices tab, and the visitor / movement details used by Tourism & Finance. */
  function hireLines(list) {
    const out = { total: 0, items: [] }; if (!Array.isArray(list)) return out; const fx = rates().USD;
    for (const h of list) {
      const code = String(h && h.code || ''), n = Number.isInteger(+h.qty) ? +h.qty : 1; if (!code) continue;
      const f = one('SELECT code,label,currency,amount,per FROM fees WHERE code=? AND active=1', code);
      if (!f || !(+f.amount > 0)) throw bad('That boat price is not set yet. Set it in Tourism & Finance, Prices.');
      if (!(n >= 1 && n <= 20)) throw bad('Invalid boat quantity.');
      const sub = f.currency === 'USD' ? Math.round(f.amount * n * fx) : Math.round(f.amount * n);
      out.total += sub; out.items.push({ id: 'hire:' + f.code, label: f.label, group: 'Conservation boat', qty: n, unit: f.amount, unit_currency: f.currency, subtotal_kes: sub });
    }
    return out;
  }
  function staffExtras(inp) {
    const v = inp.visit && typeof inp.visit === 'object' ? inp.visit : {}, o = {}, t = (k, m = 80) => cleanText(v[k], m);
    for (const k of ['vtype', 'vother', 'category', 'nationality', 'activity', 'destination', 'captain', 'reg', 'from', 'to', 'bmu', 'bmuOther']) if (t(k)) o[k] = t(k);
    const g = Math.round(+v.guests); if (g >= 1 && g <= 1000) o.guests = g;
    const w = cleanText(inp.whatsapp, 24).replace(/[^\d+]/g, ''); const extra = {}; if (Object.keys(o).length) extra.visit = o; if (w) extra.whatsapp = w;
    return extra;
  }
  function define(inp, { staff = false } = {}) {
    const source = inp.source === 'fees' ? 'fees' : 'donate';
    const payer = cleanText(inp.payerName, 100);
    if (source === 'fees') {
      const hire = staff ? hireLines(inp.hire) : { total: 0, items: [] };
      const noCats = !(Array.isArray(inp.categories) ? inp.categories.length : (typeof inp.categories === 'string' && /"id"/.test(inp.categories)));
      let amount = 0, items = [];
      if (!(noCats && hire.items.length)) [amount, items] = feeAmount(inp.categories);
      amount += hire.total; items = items.concat(hire.items);
      if (amount < 1 || amount > 50000000) throw bad('The amount is outside the permitted range.');
      const boat = cleanText(inp.boatName, 100), visit = String(inp.visitDate || '').trim();
      if (!payer || !boat || !/^\d{4}-\d{2}-\d{2}$/.test(visit) || isNaN(Date.parse(visit))) throw bad('Please enter your name, boat / vessel and visit date.');
      const t = todayEat(), max = new Date(Date.parse(t) + 366 * 864e5).toISOString().slice(0, 10);
      if ((!staff && visit < t) || visit > max) throw bad('Visit date must be today or a date within the next 12 months.');
      return { amount, source, payer, items, description: 'Conservation fees', meta: { boatName: boat, visitDate: visit, ...(staff ? staffExtras(inp) : {}) }, orig: null };
    }
    const cur = String(inp.currency || 'KES').toUpperCase(); if (!CURRENCIES[cur]) throw bad('Choose a supported currency.');
    const r = rates()[cur]; let amount, orig = null;
    if (cur === 'KES') { amount = Math.round(+inp.amount); }
    else { const a = Math.round(+inp.amount * 100) / 100; if (!(a > 0)) throw bad('Invalid donation amount.'); amount = Math.round(a * r); orig = { currency: cur, amount: a, rate: r }; }
    if (!Number.isFinite(amount) || amount < 100 || amount > 50000000) throw bad('Invalid donation amount.');
    const label = cleanText(inp.description || 'Donation to Patte Conservation', 200) || 'Donation to Patte Conservation';
    return { amount, source: 'donate', payer, items: [], description: label, meta: { label, ...(staff ? (() => { const w = cleanText(inp.whatsapp, 24).replace(/[^\d+]/g, ''); return w ? { whatsapp: w } : {}; })() : {}) }, orig };
  }

  /* ---------- Paystack ---------- */
  async function http(method, path, body) {
    let res, text;
    try {
      res = await fetch(apiBase() + path, { method, headers: { Authorization: 'Bearer ' + secretKey(), Accept: 'application/json', ...(body ? { 'Content-Type': 'application/json' } : {}) }, body: body ? JSON.stringify(body) : undefined, signal: AbortSignal.timeout(30000) });
      text = await res.text();
    } catch (e) { if (e instanceof PayError) throw e; throw new PayError(502, 'Could not reach the payment gateway. Please try again.', 'connect: ' + e.message); }
    let j; try { j = JSON.parse(text); } catch (e) { throw new PayError(502, 'Invalid response from the payment gateway.', 'bad json, http ' + res.status); }
    if (!res.ok || !j.status) throw new PayError(502, String(j.message || 'The payment gateway rejected the request.'), 'http ' + res.status + ' ' + (j.message || ''));
    return j;
  }
  const statusOf = (s) => ({ success: 'success', failed: 'failed', abandoned: 'failed', timeout: 'failed', reversed: 'reversed' }[String(s).toLowerCase()] || 'pending');

  function insert(def, { email, method, phone = '', origin = 'web', user = null, projectId = null, country = null }) {
    const ref = newRef(), t = now();
    run(`INSERT INTO payments(reference,expected_amount,currency,email,method,source,status,metadata,created_at,updated_at,payer_name,phone,fx_rate,line_items,origin,entered_by,entered_by_name,orig_currency,orig_amount,orig_rate,project_id,country)
      VALUES(?,?, 'KES',?,?,?, 'initialized',?,?,?,?,?,?,?,?,?,?,?,?,?,?,?)`,
    ref, def.amount * 100, email || '', method, def.source, JSON.stringify({ ...def.meta, description: def.description }), t, t, def.payer, phone, rates().USD, JSON.stringify(def.items),
    origin, user ? user.id : null, user ? user.name : null, def.orig ? def.orig.currency : null, def.orig ? def.orig.amount : null, def.orig ? def.orig.rate : null, projectId, country);
    return ref;
  }
  const find = (ref) => one('SELECT * FROM payments WHERE reference=?', ref) || null;
  const failInit = (ref, note) => run("UPDATE payments SET status='failed',failure_note=?,updated_at=? WHERE reference=? AND status='initialized'", String(note).slice(0, 300), now(), ref);
  const pmeta = (def) => {
    const f = [{ display_name: 'Payer', variable_name: 'payer', value: def.payer }];
    if (def.source === 'fees') { f.push({ display_name: 'Boat / vessel', variable_name: 'boat', value: def.meta.boatName }, { display_name: 'Visit date', variable_name: 'visit_date', value: def.meta.visitDate }, { display_name: 'Categories', variable_name: 'categories', value: def.items.map((i) => `${i.group} ${i.label} x${i.qty}`).join(', ') }); }
    return { source: def.source, description: def.description, custom_fields: f };
  };

  async function startMpesa(def, email, phoneRaw, opts = {}) {
    const phone = phoneKe(phoneRaw), ref = insert(def, { email, method: 'mpesa', phone, ...opts });
    try {
      const r = await http('POST', '/charge', { email: email || env.PAYSTACK_FALLBACK_EMAIL || 'payments@patteconservation.org', amount: def.amount * 100, currency: 'KES', reference: ref, mobile_money: { phone: '+' + phone, provider: 'mpesa' }, metadata: pmeta(def) });
      const d = r.data || {}, st = String(d.status || 'pending');
      if (statusOf(st) === 'failed') throw new PayError(502, String(d.message || d.gateway_response || 'The M-Pesa request was declined.'));
      run("UPDATE payments SET status='pending',provider_status=?,updated_at=? WHERE reference=? AND status='initialized'", st, now(), ref);
      return { success: true, reference: ref, status: st, receipt_url: '/receipt/?reference=' + encodeURIComponent(ref), display_text: String(d.display_text || 'Check your phone and enter your M-Pesa PIN to approve the payment.') };
    } catch (e) { log('mpesa initialize failed', { ref, detail: e.detail || e.message }); failInit(ref, e instanceof PayError ? e.message : 'Internal error'); throw e instanceof PayError ? e : new PayError(500, 'Could not start the payment. Please try again.'); }
  }
  async function startCard(def, email, req) {
    const ref = insert(def, { email, method: 'card' });
    try {
      const r = await http('POST', '/transaction/initialize', { email, amount: def.amount * 100, currency: 'KES', reference: ref, callback_url: siteUrl(req) + '/receipt/', metadata: pmeta(def) });
      const url = String(r.data && r.data.authorization_url || ''); if (!url) throw new PayError(502, 'Paystack did not return a checkout link.');
      run("UPDATE payments SET status='pending',provider_status='initialized',updated_at=? WHERE reference=? AND status='initialized'", now(), ref);
      return { success: true, reference: ref, authorization_url: url, receipt_url: '/receipt/?reference=' + encodeURIComponent(ref) };
    } catch (e) { log('card checkout failed', { ref, detail: e.detail || e.message }); failInit(ref, e instanceof PayError ? e.message : 'Internal error'); throw e instanceof PayError ? e : new PayError(500, 'Could not start the payment. Please try again.'); }
  }

  /* ---------- confirm / finalise ---------- */
  function assignReceipt(ref, paidAt) {
    const row = find(ref); if (row && row.receipt_no) return;
    const year = +EAT(paidAt).toISOString().slice(0, 4);
    const seq = (one('SELECT COALESCE(MAX(receipt_seq),0) m FROM payments WHERE receipt_year=?', year).m || 0) + 1;
    const AL = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789'; let code = ''; for (let i = 0; i < 10; i++) code += AL[crypto.randomInt(32)];
    run('UPDATE payments SET receipt_year=?,receipt_seq=?,receipt_no=?,verify_code=? WHERE reference=? AND receipt_no IS NULL', year, seq, `PC-${year}-${String(seq).padStart(6, '0')}`, code, ref);
  }
  function apply(rec, tx) {
    const ref = rec.reference;
    const matches = tx.reference === ref && String(tx.currency || '').toUpperCase() === String(rec.currency).toUpperCase() && +tx.amount === +rec.expected_amount;
    const ps = String(tx.status || 'pending'); let st = statusOf(ps);
    if (!matches && st === 'success') {
      log('AMOUNT MISMATCH', { ref, expected: rec.expected_amount, got: tx.amount, cur: tx.currency });
      run("UPDATE payments SET status='mismatch',provider_status=?,amount_paid=?,verified_at=?,updated_at=?,failure_note='Amount or currency differs from the initiated payment' WHERE reference=? AND status NOT IN ('success')", ps, +tx.amount || 0, now(), now(), ref);
      return find(ref) || rec;
    }
    if (!matches && st === 'success') st = 'pending';
    const channel = String(tx.channel || ''), auth = tx.authorization && typeof tx.authorization === 'object' ? tx.authorization : {};
    let instrument = null;
    if (channel === 'card' || auth.channel === 'card') {
      let brand = String(auth.brand || auth.card_type || '').trim(); brand = brand ? brand[0].toUpperCase() + brand.slice(1).toLowerCase() : '';
      const last4 = String(auth.last4 || '').replace(/\D/g, ''); if (last4) instrument = (brand + ' •••• ' + last4).trim();
    } else if (tx.receipt_number) instrument = 'M-Pesa ref ' + String(tx.receipt_number).replace(/[^A-Za-z0-9]/g, '');
    const t = now(); db.exec('BEGIN IMMEDIATE');
    try {
      if (st === 'success') {
        let paid = String(tx.paid_at || tx.paidAt || t); if (isNaN(Date.parse(paid))) paid = t; const paidIso = new Date(paid).toISOString().replace(/\.\d+Z$/, '+00:00');
        run(`UPDATE payments SET status='success',provider_status='success',paid_at=COALESCE(paid_at,?),verified_at=?,updated_at=?,amount_paid=?,channel=COALESCE(NULLIF(?,''),channel),instrument=COALESCE(?,instrument),provider_ref=COALESCE(?,provider_ref),failure_note=NULL
          WHERE reference=? AND status IN ('initialized','pending','failed','mismatch','success')`, paidIso, t, t, +tx.amount, channel, instrument, tx.id != null ? String(tx.id) : null, ref);
        assignReceipt(ref, paid);
      } else if (st === 'reversed') run("UPDATE payments SET status='reversed',provider_status=?,verified_at=?,updated_at=? WHERE reference=?", ps, t, t, ref);
      else run("UPDATE payments SET status=?,provider_status=?,verified_at=?,updated_at=?,channel=COALESCE(NULLIF(?,''),channel),failure_note=COALESCE(?,failure_note) WHERE reference=? AND status<>'success'", st, ps, t, t, channel, st === 'failed' ? String(tx.gateway_response || 'Payment was not completed').slice(0, 200) : null, ref);
      db.exec('COMMIT');
    } catch (e) { try { db.exec('ROLLBACK'); } catch (x) { /* none open */ } throw e; }
    return find(ref) || rec;
  }
  async function sync(rec) {
    const s = rec.status;
    if (['success', 'reversed', 'mismatch', 'awaiting'].includes(s)) return rec;
    if (rec.method === 'cash' || rec.method === 'bank' || rec.method === 'mpesa-manual') return rec;
    if (s === 'failed' && rec.provider_status !== 'abandoned') return rec;
    if (s === 'initialized' && Date.parse(rec.created_at) < Date.now() - 1800e3) { failInit(rec.reference, 'Never started'); return find(rec.reference) || rec; }
    const last = rec.verified_at ? Date.parse(rec.verified_at) : 0; if (last && Date.now() - last < (env.PAY_SYNC_MS != null ? +env.PAY_SYNC_MS : 2500)) return rec;
    try { const r = await http('GET', '/transaction/verify/' + encodeURIComponent(rec.reference)); return apply(rec, r.data || {}); }
    catch (e) { log('verify failed', { ref: rec.reference, detail: e.detail || e.message }); return rec; }
  }

  /* ---------- manual (cash / bank / M-Pesa till) entries by staff ---------- */
  const METHOD_WORD = { cash: 'Cash', bank: 'Bank', 'mpesa-manual': 'M-Pesa' };
  // Cash is received in the hand, so it is receipted at once. Bank and till (paybill) money must be seen in the
  // account first, so those entries wait as "awaiting" until finance or the administrator approves them.
  function recordManual(user, inp) {
    const method = ['cash', 'bank', 'mpesa-manual'].includes(inp.method) ? inp.method : null; if (!method) throw bad('Choose how the money was received.');
    const code = cleanText(inp.paymentRef, 60);
    if (code && method !== 'cash') {
      const dup = one("SELECT receipt_no, status FROM payments WHERE lower(instrument)=lower(?) AND status IN ('success','awaiting') AND method=?", METHOD_WORD[method] + ' ref ' + code, method);
      if (dup) throw bad('That reference was already recorded' + (dup.receipt_no ? ' (receipt ' + dup.receipt_no + ')' : ' and is waiting for approval') + '.');
    }
    if (method !== 'cash' && !code) throw bad('Enter the bank or M-Pesa reference so the payment can be matched to the statement.');
    const def = define({ ...inp, source: inp.source === 'fees' ? 'fees' : 'donate' }, { staff: true });
    const ref = insert(def, { email: inp.email ? emailOk(inp.email) : '', method, phone: inp.phone ? cleanText(inp.phone, 24) : '', origin: 'staff', user, projectId: inp.projectId || null, country: inp.country || null });
    const t = now(); const instrument = code ? METHOD_WORD[method] + ' ref ' + code : null;
    if (method === 'cash') {
      run("UPDATE payments SET status='success',provider_status='manual',paid_at=?,verified_at=?,updated_at=?,amount_paid=expected_amount,channel=?,instrument=? WHERE reference=?", t, t, t, method, instrument, ref);
      assignReceipt(ref, t); audit(user, 'payment_recorded', 'payment', ref, { method, amount: def.amount });
    } else {
      run("UPDATE payments SET status='awaiting',provider_status='manual',updated_at=?,channel=?,instrument=? WHERE reference=?", t, method, instrument, ref);
      audit(user, 'payment_awaiting_approval', 'payment', ref, { method, amount: def.amount, code });
    }
    return find(ref);
  }
  function approveManual(user, ref) {
    const r = find(ref); if (!r) throw new PayError(404, 'Payment not found.');
    if (r.status === 'success') return r;
    if (r.status !== 'awaiting') throw bad('Only a payment that is waiting for approval can be approved.');
    if (r.entered_by && user && String(r.entered_by) === String(user.id) && user.role !== 'admin') throw bad('Someone else must approve a payment you entered.');
    const t = now();
    run("UPDATE payments SET status='success',paid_at=?,verified_at=?,updated_at=?,amount_paid=expected_amount,visit_ok_at=NULL WHERE reference=? AND status='awaiting'", t, t, t, ref);
    assignReceipt(ref, t); audit(user, 'payment_approved', 'payment', ref, {});
    return find(ref);
  }
  function rejectManual(user, ref, note) {
    const r = find(ref); if (!r) throw new PayError(404, 'Payment not found.');
    if (r.status !== 'awaiting') throw bad('Only a payment that is waiting for approval can be declined.');
    run("UPDATE payments SET status='failed',failure_note=?,updated_at=? WHERE reference=? AND status='awaiting'", cleanText(note, 200) || 'Declined: not found in the account.', now(), ref);
    audit(user, 'payment_declined', 'payment', ref, { note }); return find(ref);
  }

  /* Refund a paid record. Card and M-Pesa go through Paystack; cash, bank and till refunds are recorded as paid back by hand. */
  async function refund(user, ref, inp = {}) {
    const rec = find(ref); if (!rec) throw new PayError(404, 'Payment not found.');
    if (rec.status !== 'success') throw bad('Only a paid record can be refunded.');
    if (rec.refund_status === 'pending') throw bad('A refund is already being processed for this payment.');
    const total = rec.expected_amount / 100, left = total - (rec.refunded_amount || 0) / 100;
    const amt = inp.amount === undefined || inp.amount === '' ? left : Math.round(+inp.amount);
    if (!(amt >= 1) || amt > left) throw bad('Refund amount must be between 1 and ' + left + '.');
    const why = cleanText(inp.reason, 200); if (why.length < 3) throw bad('Say why this is being refunded.');
    let status = 'manual';
    if (['mpesa', 'card'].includes(rec.method) && !inp.manual) {
      const r = await http('POST', '/refund', { transaction: ref, amount: amt * 100, currency: 'KES', customer_note: why, merchant_note: why + ' (by ' + user.name + ')' });
      status = String((r.data && r.data.status) || 'pending').toLowerCase() === 'processed' ? 'processed' : 'pending';
    }
    const done = (rec.refunded_amount || 0) + amt * 100;
    run('UPDATE payments SET refunded_amount=?,refund_status=?,refund_note=?,refund_at=?,refund_by=?,status=?,updated_at=? WHERE reference=?', done, status, why, now(), user.name, done >= rec.expected_amount ? 'reversed' : 'success', now(), ref);
    audit(user, 'payment_refunded', 'payment', ref, { amount: amt, how: status, reason: why });
    return find(ref);
  }

  /* Delete a payment record (administrator only). A full copy is kept in the audit trail so nothing is lost silently. */
  function removePayment(user, ref, reason) {
    const r = find(ref); if (!r) throw new PayError(404, 'Payment not found.');
    const why = cleanText(reason, 200);
    if (r.status === 'success' && why.length < 3) throw bad('Say why this paid record is being deleted.');
    audit(user, 'payment_deleted', 'payment', ref, { reason: why, record: r });
    run('DELETE FROM payments WHERE reference=?', ref); run('DELETE FROM webhook_events WHERE reference=?', ref);
    return { ok: true };
  }

  /* ---------- receipt view ---------- */
  const publicStatus = (s) => ({ success: 'success', failed: 'failed', reversed: 'reversed', mismatch: 'review' }[s] || 'pending');
  const METHOD = { mpesa: 'M-Pesa', card: 'Card', cash: 'Cash', bank: 'Bank transfer', 'mpesa-manual': 'M-Pesa (till / paybill)' };
  function view(r, req, { staff = false } = {}) {
    const meta = (() => { try { return JSON.parse(r.metadata) || {}; } catch (e) { return {}; } })(), items = (() => { try { return JSON.parse(r.line_items || '[]') || []; } catch (e) { return []; } })();
    const status = publicStatus(r.status), base = siteUrl(req);
    const v = { status, reference: r.reference, kind: r.source, amount: r.expected_amount / 100, currency: r.currency, method: METHOD[r.method] || r.method, instrument: prettyInstrument(r.instrument, r.method) || (r.method === 'mpesa' ? (staff ? (r.phone ? '+' + String(r.phone).replace(/^\+/, '') : '') : maskPhone(r.phone)) : ''), created_at: r.created_at, message: status === 'failed' ? (r.failure_note || 'The payment was not completed.') : null, issuer: ORG,
      payer: { name: r.payer_name || '', email: r.email || '', phone: staff ? (r.phone || '') : maskPhone(r.phone || '') } };
    if (status !== 'success') return v;
    Object.assign(v, { receipt_no: r.receipt_no, paid_at: r.paid_at, verify_code: r.verify_code, verify_url: `${base}/verify/?no=${encodeURIComponent(r.receipt_no)}&code=${encodeURIComponent(r.verify_code)}`, receipt_url: `${base}/receipt/?reference=${encodeURIComponent(r.reference)}`,
      fx_rate: r.fx_rate || null, items, booking: r.source === 'fees' ? { vessel: meta.boatName || '', visit_date: meta.visitDate || '' } : null, purpose: r.source === 'donate' ? (meta.label || meta.description || 'Donation to Patte Conservation') : null,
      pax: items.reduce((a, i) => a + (+i.qty || 0), 0), has_usd: items.some((i) => i.unit_currency === 'USD'),
      original: r.orig_currency ? { currency: r.orig_currency, amount: r.orig_amount, rate: r.orig_rate } : null,
      recorded_by: r.origin === 'staff' || r.entered_by_name ? r.entered_by_name || null : null,
      verified: r.visit_ok_at ? { at: r.visit_ok_at, by: r.visit_ok_name || '' } : null });
    return v;
  }
  const qrSvg = (url) => QR.svg(url, '#162d70');
  const pdfFor = (r, req, staff = false) => receiptPdf(view(r, req, { staff }));

  /* ---------- listing / reports for the portal ---------- */
  function list({ status = 'all', from, to, source, method, text, limit = 1000 } = {}) {
    const w = [], a = [];
    if (status && status !== 'all') { w.push('status=?'); a.push(status); }
    if (source) { w.push('source=?'); a.push(source); }
    if (method) { w.push('method=?'); a.push(method); }
    if (from) { w.push("date(datetime(COALESCE(paid_at,created_at),'+3 hours')) >= ?"); a.push(from); }
    if (to) { w.push("date(datetime(COALESCE(paid_at,created_at),'+3 hours')) <= ?"); a.push(to); }
    if (text) { w.push("(lower(COALESCE(receipt_no,'')||' '||reference||' '||COALESCE(payer_name,'')||' '||COALESCE(email,'')||' '||COALESCE(phone,'')||' '||COALESCE(metadata,'')) LIKE ?)"); a.push('%' + String(text).toLowerCase() + '%'); }
    return q(`SELECT * FROM payments ${w.length ? 'WHERE ' + w.join(' AND ') : ''} ORDER BY COALESCE(paid_at,created_at) DESC LIMIT ${Math.min(+limit || 1000, 5000)}`, ...a).map(row);
  }
  function row(r) {
    const meta = (() => { try { return JSON.parse(r.metadata) || {}; } catch (e) { return {}; } })(), items = (() => { try { return JSON.parse(r.line_items || '[]') || []; } catch (e) { return []; } })();
    return { reference: r.reference, receipt_no: r.receipt_no, verify_code: r.verify_code, status: r.status, source: r.source, method: r.method, method_label: METHOD[r.method] || r.method, amount: r.expected_amount / 100, currency: r.currency, payer_name: r.payer_name || '', email: r.email || '', phone: r.phone || '', paid_at: r.paid_at, recorded_by: r.entered_by_name || null, entered_by: r.entered_by || null, created_at: r.created_at, failure_note: r.failure_note, instrument: r.instrument,
      vessel: meta.boatName || '', visit_date: meta.visitDate || '', purpose: meta.label || '', visit: meta.visit || null, whatsapp: meta.whatsapp || '', refunded: (r.refunded_amount || 0) / 100, refund_status: r.refund_status || '', refund_note: r.refund_note || '', refund_at: r.refund_at || '', net: (r.expected_amount - (r.refunded_amount || 0)) / 100, items, origin: r.origin || 'web', entered_by: r.entered_by_name || '', project_id: r.project_id || '', country: r.country || '',
      original: r.orig_currency ? { currency: r.orig_currency, amount: r.orig_amount, rate: r.orig_rate } : null, visit_ok_at: r.visit_ok_at, visit_ok_name: r.visit_ok_name, visit_note: r.visit_note, fin_ref: r.fin_ref };
  }
  function report({ from, to } = {}) {
    const rows = list({ status: 'success', from, to, limit: 5000 }), by = (f) => { const o = {}; rows.forEach((r) => { const k = f(r); o[k] = o[k] || { count: 0, total: 0 }; o[k].count++; o[k].total += r.net; }); return o; };
    const month = (r) => EAT(r.paid_at).toISOString().slice(0, 7);
    return { rows, total: rows.reduce((a, r) => a + r.net, 0), count: rows.length, by_month: by(month), by_source: by((r) => r.source), by_method: by((r) => r.method_label), by_origin: by((r) => (r.origin === 'staff' ? 'Recorded by staff' : 'Website')),
      unreconciled: rows.filter((r) => !r.fin_ref).length, unverified_visits: rows.filter((r) => r.source === 'fees' && !r.visit_ok_at).length,
      awaiting: (one("SELECT COUNT(*) c FROM payments WHERE status='awaiting'") || { c: 0 }).c,
      pending: (one("SELECT COUNT(*) c FROM payments WHERE status IN ('pending','initialized') AND created_at > ?", new Date(Date.now() - 864e5).toISOString()) || { c: 0 }).c, review: (one("SELECT COUNT(*) c FROM payments WHERE status='mismatch'") || { c: 0 }).c };
  }

  /* ---------- webhook ---------- */
  function webhook(raw, signature) {
    const secrets = [env.PAYSTACK_WEBHOOK_SECRET, env.PAYSTACK_SECRET_KEY].filter(Boolean); let ok = false;
    if (signature) for (const s of secrets) { const h = crypto.createHmac('sha512', s).update(raw).digest('hex'), g = String(signature).toLowerCase(); if (h.length === g.length && crypto.timingSafeEqual(Buffer.from(h), Buffer.from(g))) { ok = true; break; } }
    if (!ok) { log('webhook rejected: bad signature'); return [401, 'Invalid signature']; }
    let ev; try { ev = JSON.parse(raw.toString()); } catch (e) { return [400, 'Invalid JSON']; }
    const type = String(ev.event || ''), data = ev.data || {}, ref = String(data.reference || data.transaction_reference || '');
    if (!ref || !validRef(ref)) return [200, 'Ignored'];
    const rec = find(ref); if (!rec) { log('webhook for unknown reference', { type }); return [200, 'Unknown reference']; }
    try {
      run('INSERT OR IGNORE INTO webhook_events(event_key,reference,event_type,received_at) VALUES(?,?,?,?)', crypto.createHash('sha256').update(`${type}|${ref}|${data.status || ''}|${data.id || ''}`).digest('hex'), ref, type, now());
      if (type === 'charge.success') apply(rec, { ...data, status: 'success' });
      else if (type === 'charge.failed') apply(rec, { ...data, status: 'failed' });
      else if (type === 'refund.processed') { if (rec.refund_status) run("UPDATE payments SET refund_status='processed',updated_at=? WHERE reference=?", now(), ref); else if (rec.status === 'success') run("UPDATE payments SET status='reversed',provider_status='refunded',failure_note='Refunded',refunded_amount=expected_amount,refund_status='processed',updated_at=? WHERE reference=?", now(), ref); }
      else if (type === 'refund.failed' && rec.refund_status) run("UPDATE payments SET status='success',refunded_amount=0,refund_status='failed',refund_note=COALESCE(refund_note,'')||' (Paystack could not complete it)',updated_at=? WHERE reference=?", now(), ref);
      return [200, 'OK'];
    } catch (e) { log('webhook error', { type, e: e.message }); return [500, 'Temporary error']; }
  }

  return { ORG, CURRENCIES, DEFAULT_CATALOG, PayError, bad, publicConfig, catalog, rates, define, startMpesa, startCard, recordManual, approveManual, rejectManual, removePayment, refund, find, sync, view, qrSvg, pdfFor, list, report, row, webhook, rateLimit, validRef, emailOk, cleanText, siteUrl, now, todayEat, EAT, apply };
}
module.exports = { create, DEFAULT_CATALOG, CURRENCIES, PayError };
