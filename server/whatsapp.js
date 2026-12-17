// Sends a receipt PDF from the organisation's own WhatsApp Business number (Meta WhatsApp Cloud API).
// Settings come from the environment (WHATSAPP_TOKEN, WHATSAPP_PHONE_ID, WHATSAPP_TEMPLATE, WHATSAPP_TEMPLATE_LANG)
// or, when those are empty, from the portal screen Public Website > Settings > WhatsApp receipts (stored in the database).
// No dependencies: uses the built-in fetch, FormData and Blob of Node 22.
const API = process.env.WHATSAPP_API_BASE || 'https://graph.facebook.com/' + (process.env.WHATSAPP_API_VERSION || 'v21.0');

const crypto = require('node:crypto');

function create(db, fetchFn = globalThis.fetch) {
  // every message sent is remembered with its WhatsApp message id, so delivery reports from Meta can be matched to the receipt
  try { if (typeof db.exec === 'function') db.exec('CREATE TABLE IF NOT EXISTS wa_messages(id TEXT PRIMARY KEY, reference TEXT, to_num TEXT, status TEXT NOT NULL, detail TEXT, by_name TEXT, sent_at TEXT NOT NULL, updated_at TEXT NOT NULL); CREATE INDEX IF NOT EXISTS wa_messages_ref ON wa_messages(reference)'); } catch (e) { /* table is optional for unit tests */ }
  const RANK = { accepted: 0, sent: 1, delivered: 2, read: 3 };
  const stored = () => { try { return db.getSetting('whatsapp') || {}; } catch (e) { return {}; } };
  const cfg = (env = process.env) => {
    const s = stored();
    return {
      token: env.WHATSAPP_TOKEN || s.token || '',
      phoneId: env.WHATSAPP_PHONE_ID || s.phoneId || '',
      template: env.WHATSAPP_TEMPLATE || s.template || '',
      lang: env.WHATSAPP_TEMPLATE_LANG || s.lang || 'en',
      verifyToken: env.WHATSAPP_VERIFY_TOKEN || s.verifyToken || '',
      appSecret: env.WHATSAPP_APP_SECRET || s.appSecret || '',
      source: env.WHATSAPP_TOKEN && env.WHATSAPP_PHONE_ID ? 'server environment' : s.token && s.phoneId ? 'portal settings' : '',
    };
  };
  const configured = (env) => { const c = cfg(env); return !!(c.token && c.phoneId); };

  // digits with country code, no plus. Kenyan numbers typed as 0712…, 712… or +254712… all work.
  const normalise = (raw, defaultCc = '254') => {
    let n = String(raw || '').trim(); const plus = n.startsWith('+'); n = n.replace(/[^\d]/g, '');
    if (!plus && n.startsWith('00')) n = n.slice(2);
    else if (!plus && n.startsWith('0')) n = defaultCc + n.replace(/^0+/, '');
    else if (!plus && n.length <= 9) n = defaultCc + n;
    if (n.length < 10 || n.length > 15) throw Object.assign(new Error('That WhatsApp number does not look right. Include the country code, for example +254 712 345 678.'), { status: 400 });
    return n;
  };

  const call = async (path, init, token) => {
    let res;
    try { res = await fetchFn(API + path, { ...init, headers: { authorization: 'Bearer ' + token, ...(init && init.headers) }, signal: AbortSignal.timeout(25000) }); }
    catch (e) { throw Object.assign(new Error('Could not reach WhatsApp. Check the internet connection and try again.'), { status: 502 }); }
    const j = await res.json().catch(() => ({}));
    if (!res.ok) throw Object.assign(new Error(explain(j.error)), { status: res.status === 401 || res.status === 403 ? 502 : 400, meta: j.error });
    return j;
  };
  const explain = (e) => {
    if (!e) return 'WhatsApp refused the message.';
    const code = e.code, sub = e.error_subcode;
    if (code === 190) return 'The WhatsApp access token is not valid or has expired. Create a new permanent token and save it in the portal.';
    if (code === 131047 || code === 131026) return 'WhatsApp only allows a free-form message within 24 hours of the customer writing. Set up the approved receipt template (template name in the settings) so receipts can be sent to anyone.';
    if (code === 131030) return 'This number is not on the allowed list of your WhatsApp test number. Add it in Meta, or move to a live number.';
    if (code === 132000 || code === 132001 || code === 132005 || code === 132012 || code === 132015) return 'The WhatsApp template name, language or parameters do not match the approved template. ' + (e.error_data && e.error_data.details ? e.error_data.details : '');
    if (code === 133010 || sub === 2593107) return 'The WhatsApp number is not registered yet in Meta (phone number ID).';
    if (code === 100) return 'WhatsApp said: ' + (e.error_user_msg || e.message || 'a setting is wrong') + '. Check the phone number ID.';
    return 'WhatsApp said: ' + (e.error_user_msg || e.message || 'could not send') + (code ? ' (code ' + code + ')' : '');
  };

  /* template body variables, in this order: {{1}} payer name, {{2}} receipt number, {{3}} amount.
     The template header must be of type DOCUMENT. */
  const sendReceipt = async ({ to, pdf, filename, name, receiptNo, amountText, caption }, env) => {
    const c = cfg(env); if (!c.token || !c.phoneId) throw Object.assign(new Error('WhatsApp sending is not set up yet.'), { status: 503 });
    const num = normalise(to);
    const fd = new FormData(); fd.append('messaging_product', 'whatsapp'); fd.append('type', 'application/pdf'); fd.append('file', new Blob([pdf], { type: 'application/pdf' }), filename);
    const up = await call('/' + encodeURIComponent(c.phoneId) + '/media', { method: 'POST', body: fd }, c.token);
    const doc = { id: up.id, filename };
    const msg = c.template
      ? { messaging_product: 'whatsapp', to: num, type: 'template', template: { name: c.template, language: { code: c.lang }, components: [
        { type: 'header', parameters: [{ type: 'document', document: doc }] },
        { type: 'body', parameters: [{ type: 'text', text: String(name || 'supporter').slice(0, 60) }, { type: 'text', text: String(receiptNo) }, { type: 'text', text: String(amountText) }] }] } }
      : { messaging_product: 'whatsapp', to: num, type: 'document', document: { ...doc, caption: String(caption || '').slice(0, 900) } };
    const r = await call('/' + encodeURIComponent(c.phoneId) + '/messages', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(msg) }, c.token);
    return { id: r.messages && r.messages[0] && r.messages[0].id, to: num };
  };

  const nowS = () => new Date().toISOString();
  const recordSent = (id, reference, to, by) => {
    if (!id || typeof db.prepare !== 'function') return;
    try { db.prepare('INSERT OR REPLACE INTO wa_messages(id,reference,to_num,status,detail,by_name,sent_at,updated_at) VALUES(?,?,?,?,?,?,?,?)').run(id, reference, to, 'accepted', '', by || '', nowS(), nowS()); } catch (e) { /* ignore */ }
  };
  // latest WhatsApp message for a receipt (or null)
  const statusFor = (reference) => {
    try { const r = db.prepare('SELECT * FROM wa_messages WHERE reference=? ORDER BY sent_at DESC LIMIT 1').get(reference); return r ? { id: r.id, to: r.to_num, status: r.status, detail: r.detail || '', sent_at: r.sent_at, updated_at: r.updated_at, by: r.by_name } : null; } catch (e) { return null; }
  };
  const applyStatus = (id, status, detail) => {
    const r = db.prepare('SELECT status FROM wa_messages WHERE id=?').get(id); if (!r) return false;
    if (status === 'failed') { if ((RANK[r.status] || 0) >= 2) return true; }
    else if ((RANK[status] ?? -1) <= (RANK[r.status] ?? 0)) return true;
    db.prepare('UPDATE wa_messages SET status=?,detail=?,updated_at=? WHERE id=?').run(status, detail || '', nowS(), id); return true;
  };
  // Meta calls this once when the webhook is set up (GET) and then for every delivery report (POST)
  const verifyWebhook = (query) => {
    const c = cfg(); const tok = query.get('hub.verify_token');
    if (query.get('hub.mode') === 'subscribe' && c.verifyToken && tok && tok.length === c.verifyToken.length && crypto.timingSafeEqual(Buffer.from(tok), Buffer.from(c.verifyToken))) return [200, query.get('hub.challenge') || ''];
    return [403, 'Forbidden'];
  };
  const handleWebhook = (raw, signature) => {
    const c = cfg();
    if (c.appSecret) {
      const want = 'sha256=' + crypto.createHmac('sha256', c.appSecret).update(raw).digest('hex'); const got = String(signature || '');
      if (got.length !== want.length || !crypto.timingSafeEqual(Buffer.from(got), Buffer.from(want))) return [401, 'Bad signature'];
    }
    let j; try { j = JSON.parse(raw.toString('utf8')); } catch (e) { return [400, 'Bad JSON']; }
    for (const en of j.entry || []) for (const ch of en.changes || []) for (const st of (ch.value && ch.value.statuses) || []) {
      if (!st.id || !['sent', 'delivered', 'read', 'failed'].includes(st.status)) continue;
      const er = (st.errors || [])[0]; applyStatus(st.id, st.status, er ? explain({ code: er.code, message: er.message || er.title, error_user_msg: er.error_data && er.error_data.details }) : '');
    }
    return [200, 'ok'];
  };

  // shows which number the credentials belong to, so the administrator can see it is the right one
  const check = async (env) => {
    const c = cfg(env); if (!c.token || !c.phoneId) throw Object.assign(new Error('Enter the phone number ID and the access token first.'), { status: 400 });
    const j = await call('/' + encodeURIComponent(c.phoneId) + '?fields=display_phone_number,verified_name,quality_rating', { method: 'GET' }, c.token);
    return { number: j.display_phone_number || '', name: j.verified_name || '', quality: j.quality_rating || '' };
  };

  const publicInfo = (env) => { const c = cfg(env), s = stored(); return { verifyToken: c.verifyToken, appSecretSet: !!c.appSecret, configured: !!(c.token && c.phoneId), source: c.source, phoneId: c.phoneId, template: c.template, lang: c.lang, tokenSet: !!c.token, display: s.display || '', fromEnv: !!(env || process.env).WHATSAPP_TOKEN }; };
  const save = (b) => { const s = stored(); const n = { ...s };
    if (b.phoneId !== undefined) n.phoneId = String(b.phoneId).replace(/[^\d]/g, '').slice(0, 30);
    if (b.token) n.token = String(b.token).trim().slice(0, 600);
    if (b.clearToken) delete n.token;
    if (b.template !== undefined) n.template = String(b.template).replace(/[^a-z0-9_]/gi, '').toLowerCase().slice(0, 80);
    if (b.lang !== undefined) n.lang = String(b.lang).replace(/[^a-zA-Z_]/g, '').slice(0, 10) || 'en';
    if (b.appSecret) n.appSecret = String(b.appSecret).trim().slice(0, 100);
    if (b.clearAppSecret) delete n.appSecret;
    if (!n.verifyToken) n.verifyToken = crypto.randomBytes(14).toString('hex');
    if (b.display !== undefined) n.display = String(b.display).slice(0, 30);
    db.setSetting('whatsapp', n); return publicInfo(); };

  return { configured, cfg, normalise, sendReceipt, check, publicInfo, save, recordSent, statusFor, verifyWebhook, handleWebhook };
}
module.exports = { create };
