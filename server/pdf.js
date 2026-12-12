// Dependency-free PDF receipt generator (A4, Helvetica, JPEG logo, vector QR). Mirrors the on-screen receipt block for block.
const zlib = require('node:zlib');
const fs = require('node:fs');
const path = require('node:path');
const QR = require('./qr');

const W = 595.28, H = 841.89;
const REG = [278,278,355,556,556,889,667,191,333,333,389,584,278,333,278,278,556,556,556,556,556,556,556,556,556,556,278,278,584,584,584,556,1015,667,667,722,722,667,611,778,722,278,500,667,556,833,722,778,667,778,722,667,611,722,667,944,667,667,611,278,278,278,469,556,333,556,556,500,556,556,278,556,556,222,222,500,222,833,556,556,556,556,333,500,278,556,500,722,500,500,500,334,260,334,584];
const BLD = [278,333,474,556,556,889,722,238,333,333,389,584,278,333,278,278,556,556,556,556,556,556,556,556,556,556,333,333,584,584,584,611,975,722,722,722,722,667,611,778,722,278,556,722,611,833,722,778,667,778,722,667,611,722,667,944,667,667,611,333,278,333,584,556,333,556,611,556,611,556,333,611,611,278,278,556,278,889,611,611,611,611,389,556,333,556,556,778,556,556,500,389,280,389,584];
const WIN = { '•': 0x95, '—': 0x97, '–': 0x96, '×': 0xd7, '…': 0x85, '·': 0xb7, '’': 0x92, '‘': 0x91, '“': 0x93, '”': 0x94, '€': 0x80, '£': 0xa3 };
const enc = (s) => Buffer.from([...String(s == null ? '' : s)].map((ch) => { const c = ch.codePointAt(0); if (WIN[ch]) return WIN[ch]; if (c >= 32 && c <= 126) return c; if (c >= 0xa0 && c <= 0xff) return c; return 63; }));
const n = (v) => { const s = (+v).toFixed(2).replace(/0+$/, '').replace(/\.$/, ''); return s === '' || s === '-0' ? '0' : s; };
const rgb = (hex) => { const h = hex.replace('#', ''); return [0, 2, 4].map((i) => (parseInt(h.substr(i, 2), 16) / 255).toFixed(3)).join(' '); };
const esc = (b) => Buffer.from(b.toString('latin1').replace(/\\/g, '\\\\').replace(/\(/g, '\\(').replace(/\)/g, '\\)'), 'latin1');

function jpegInfo(buf) {
  if (buf[0] !== 0xff || buf[1] !== 0xd8) return null;
  let i = 2;
  while (i < buf.length) {
    if (buf[i] !== 0xff) { i++; continue; }
    const mk = buf[i + 1];
    if (mk >= 0xc0 && mk <= 0xcf && ![0xc4, 0xc8, 0xcc].includes(mk)) return { h: buf.readUInt16BE(i + 5), w: buf.readUInt16BE(i + 7), ch: buf[i + 9] };
    i += 2 + buf.readUInt16BE(i + 2);
  }
  return null;
}

class Doc {
  constructor() { this.ops = []; this.img = null; }
  addJpeg(file) { try { const d = fs.readFileSync(file); const i = jpegInfo(d); if (i) this.img = { d, ...i }; } catch (e) { /* no logo */ } }
  tw(s, size, bold) { const t = bold ? BLD : REG; let w = 0; for (const c of enc(s)) w += c >= 32 && c <= 126 ? t[c - 32] : c === 0x95 ? 350 : c === 0x97 ? 1000 : c === 0xd7 ? 584 : 556; return w * size / 1000; }
  wrap(s, maxW, size, bold, maxLines = 3) {
    const lines = []; let line = '';
    for (let word of String(s == null ? '' : s).trim().split(/\s+/)) {
      while (this.tw(word, size, bold) > maxW && word.length > 1) {
        let cut = word.length; while (cut > 1 && this.tw(word.slice(0, cut), size, bold) > maxW) cut--;
        if (line) { lines.push(line); line = ''; } lines.push(word.slice(0, cut)); word = word.slice(cut);
      }
      const t = line ? line + ' ' + word : word;
      if (this.tw(t, size, bold) <= maxW) line = t; else { if (line) lines.push(line); line = word; }
    }
    if (line) lines.push(line);
    if (lines.length > maxLines) { lines.length = maxLines; let l = lines[maxLines - 1]; while (l && this.tw(l + '…', size, bold) > maxW) l = l.slice(0, -1); lines[maxLines - 1] = l + '…'; }
    return lines.length ? lines : [''];
  }
  rect(x, y, w, h, fill) { this.ops.push(Buffer.from(`${rgb(fill)} rg ${n(x)} ${n(H - y - h)} ${n(w)} ${n(h)} re f\n`)); }
  line(x1, y1, x2, y2, color, width = 0.6, dash = null) { this.ops.push(Buffer.from(`${rgb(color)} RG ${n(width)} w ${dash ? `[${dash}] 0 d ` : '[] 0 d '}${n(x1)} ${n(H - y1)} m ${n(x2)} ${n(H - y2)} l S\n`)); }
  text(x, y, s, size, color = '#000000', bold = false, align = 'l') {
    if (s === '' || s == null) return; const w = this.tw(s, size, bold); if (align === 'r') x -= w; else if (align === 'c') x -= w / 2;
    this.ops.push(Buffer.concat([Buffer.from(`BT ${rgb(color)} rg /${bold ? 'F2' : 'F1'} ${n(size)} Tf ${n(x)} ${n(H - y)} Td (`), esc(enc(s)), Buffer.from(') Tj ET\n')]));
  }
  image(x, y, w, h) { if (this.img) this.ops.push(Buffer.from(`q ${n(w)} 0 0 ${n(h)} ${n(x)} ${n(H - y - h)} cm /Im1 Do Q\n`)); }
  qr(payload, x, y, size) {
    const m = QR.matrix(payload), nn = m.length, cell = size / (nn + 8); this.rect(x, y, size, size, '#ffffff'); let s = '0 0 0 rg ';
    for (let r = 0; r < nn; r++) { let c = 0; while (c < nn) { if (m[r][c]) { const st = c; while (c < nn && m[r][c]) c++; s += `${n(x + (st + 4) * cell)} ${n(H - (y + (r + 5) * cell))} ${n((c - st) * cell)} ${n(cell)} re\n`; } else c++; } }
    this.ops.push(Buffer.from(s + 'f\n'));
  }
  output(title, author) {
    const objs = []; objs[1] = Buffer.from('<< /Type /Catalog /Pages 2 0 R >>'); objs[2] = Buffer.from('<< /Type /Pages /Kids [3 0 R] /Count 1 >>');
    objs[3] = Buffer.from(`<< /Type /Page /Parent 2 0 R /MediaBox [0 0 ${n(W)} ${n(H)}] /Resources << /Font << /F1 5 0 R /F2 6 0 R >>${this.img ? ' /XObject << /Im1 7 0 R >>' : ''} >> /Contents 4 0 R >>`);
    const z = zlib.deflateSync(Buffer.concat(this.ops));
    objs[4] = Buffer.concat([Buffer.from(`<< /Length ${z.length} /Filter /FlateDecode >>\nstream\n`), z, Buffer.from('\nendstream')]);
    objs[5] = Buffer.from('<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica /Encoding /WinAnsiEncoding >>');
    objs[6] = Buffer.from('<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica-Bold /Encoding /WinAnsiEncoding >>');
    let next = 7;
    if (this.img) { const { d, w, h, ch } = this.img; objs[7] = Buffer.concat([Buffer.from(`<< /Type /XObject /Subtype /Image /Width ${w} /Height ${h} /ColorSpace ${ch === 1 ? '/DeviceGray' : ch === 4 ? '/DeviceCMYK' : '/DeviceRGB'} /BitsPerComponent 8 /Filter /DCTDecode /Length ${d.length} >>\nstream\n`), d, Buffer.from('\nendstream')]); next = 8; }
    const d = new Date().toISOString().replace(/[-:T]/g, '').slice(0, 14);
    objs[next] = Buffer.concat([Buffer.from('<< /Title ('), esc(enc(title)), Buffer.from(') /Author ('), esc(enc(author)), Buffer.from(`) /Producer (Patte Conservation) /CreationDate (D:${d}Z) >>`)]);
    const parts = [Buffer.from('%PDF-1.4\n%\xE2\xE3\xCF\xD3\n', 'latin1')]; const off = []; let len = parts[0].length;
    for (let id = 1; id < objs.length; id++) { off[id] = len; const b = Buffer.concat([Buffer.from(`${id} 0 obj\n`), objs[id], Buffer.from('\nendobj\n')]); parts.push(b); len += b.length; }
    const cnt = objs.length; let x = `xref\n0 ${cnt}\n0000000000 65535 f \n`; for (let i = 1; i < cnt; i++) x += String(off[i]).padStart(10, '0') + ' 00000 n \n';
    x += `trailer\n<< /Size ${cnt} /Root 1 0 R /Info ${next} 0 R >>\nstartxref\n${len}\n%%EOF\n`; parts.push(Buffer.from(x));
    return Buffer.concat(parts);
  }
}

const money = (a, cur = 'KES') => cur + ' ' + (+a).toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
const fmtDT = (iso) => { if (!iso) return ''; const d = new Date(iso); if (isNaN(d)) return ''; const p = new Intl.DateTimeFormat('en-GB', { timeZone: 'Africa/Nairobi', day: 'numeric', month: 'long', year: 'numeric', hour: '2-digit', minute: '2-digit', hour12: false }).formatToParts(d).reduce((o, x) => (o[x.type] = x.value, o), {}); return `${p.day} ${p.month} ${p.year}, ${p.hour}:${p.minute} EAT`; };
const fmtVisit = (ymd) => { const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(ymd || ''); if (!m) return ymd || ''; return new Date(Date.UTC(+m[1], +m[2] - 1, +m[3])).toLocaleDateString('en-GB', { timeZone: 'UTC', weekday: 'long', day: 'numeric', month: 'long', year: 'numeric' }); };

function receiptPdf(v) {
  const navy = '#162d70', gold = '#c9a84c', ink = '#1a1f2e', muted = '#6b7280', line = '#dfe3ec', green = '#15803d', soft = '#f3f6fc';
  const pdf = new Doc(); pdf.addJpeg(path.join(__dirname, 'assets', 'logo.jpg'));
  const L = 42, R = W - 42, WD = R - L;
  pdf.rect(0, 0, W, 112, navy); pdf.rect(0, 112, W, 3, gold);
  pdf.rect(L, 20, 74, 74, '#ffffff'); pdf.image(L + 4, 24, 66, 66);
  pdf.text(L + 92, 50, v.issuer.name, 22, '#ffffff', true);
  pdf.text(L + 92, 67, 'Community Marine Conservation', 10, '#c9d4f2');
  pdf.text(L + 92, 80, v.issuer.location, 10, '#c9d4f2');
  pdf.text(R, 42, 'OFFICIAL PAYMENT RECEIPT', 8.5, '#e8c876', true, 'r');
  pdf.text(R, 64, v.receipt_no, 17, '#ffffff', true, 'r');
  pdf.text(R, 80, fmtDT(v.paid_at), 9, '#c9d4f2', false, 'r');
  let y = 140;
  pdf.rect(L, y - 12, 86, 20, '#dcfce7'); pdf.text(L + 43, y + 2, v.verified ? 'PAID · VERIFIED' : 'PAID IN FULL', 8, green, true, 'c');
  pdf.text(L, y + 44, 'Amount paid', 10, muted);
  pdf.text(L, y + 76, money(v.amount, v.currency), 30, navy, true);
  let sub = 'Paid via ' + v.method + (v.instrument ? '  ·  ' + v.instrument : '');
  pdf.text(L, y + 98, sub, 11, ink);
  if (v.original && v.original.currency !== 'KES') pdf.text(L, y + 114, `Donor chose ${money(v.original.amount, v.original.currency)} (rate ${(+v.original.rate).toFixed(2)} KES per ${v.original.currency})`, 9.5, muted);
  const qs = 104; pdf.qr(v.verify_url, R - qs, y - 16, qs); pdf.text(R - qs / 2, y + 98, 'Scan to verify', 8, muted, false, 'c');
  y = 290; pdf.line(L, y - 14, R, y - 14, line);
  const colW = WD / 2 - 12;
  const block = (x, yy, title, rows) => {
    pdf.text(x, yy, title.toUpperCase(), 9, navy, true); yy += 17;
    for (const [k, val] of rows) { if (val === '' || val == null) continue; pdf.text(x, yy, k, 9, muted); const ls = pdf.wrap(String(val), colW, 11.5, true, 2); ls.forEach((l, i) => pdf.text(x, yy + 14 + i * 14, l, 11.5, ink, true)); yy += 14 + ls.length * 14 + 9; }
    return yy;
  };
  let y1 = block(L, y, 'Paid by', [['Name', v.payer.name], ['Email', v.payer.email], ['Phone', v.payer.phone]]);
  let y2 = block(L + WD / 2 + 12, y, 'Payment', [['Reference', v.reference], ['Paid on', fmtDT(v.paid_at)], ['Verification code', v.verify_code]]);
  y = Math.max(y1, y2) + 4;
  if (v.kind === 'fees' && v.booking) { pdf.line(L, y - 8, R, y - 8, line); y1 = block(L, y + 8, 'Visit details', [['Boat / vessel', v.booking.vessel], ['Visit date', fmtVisit(v.booking.visit_date)]]); y2 = block(L + WD / 2 + 12, y + 8, 'Party', [['Total visitors / units', String(v.pax)]]); y = Math.max(y1, y2) + 4; }
  else if (v.purpose) { pdf.line(L, y - 8, R, y - 8, line); y = block(L, y + 8, v.kind === 'donate' ? 'Donation' : 'Payment for', [['Purpose', v.purpose]]) + 4; }
  y += 4; pdf.rect(L, y, WD, 22, navy);
  const cQty = R - 205, cUnit = R - 120, cAmt = R - 10, fees = v.kind === 'fees';
  pdf.text(L + 10, y + 15, fees ? 'CATEGORY' : 'DESCRIPTION', 8.5, '#ffffff', true);
  if (fees) { pdf.text(cQty, y + 15, 'QTY', 8.5, '#ffffff', true, 'r'); pdf.text(cUnit, y + 15, 'UNIT PRICE', 8.5, '#ffffff', true, 'r'); }
  pdf.text(cAmt, y + 15, 'AMOUNT (KES)', 8.5, '#ffffff', true, 'r'); y += 22;
  const rows = v.items && v.items.length ? v.items : [{ label: v.purpose || 'Payment', group: '', qty: 1, unit: null, subtotal_kes: Math.round(v.amount) }];
  rows.forEach((it, i) => {
    const rh = 40; if (i % 2) pdf.rect(L, y, WD, rh, soft);
    const maxW = (fees ? cQty - 40 : cAmt - 120) - (L + 10);
    pdf.text(L + 10, y + 15, pdf.wrap(String(it.label), maxW, 11, true, 1)[0], 11, ink, true);
    if (it.group) pdf.text(L + 10, y + 30, String(it.group), 9, muted);
    if (fees) { pdf.text(cQty, y + 22, '× ' + it.qty, 11, ink, false, 'r'); pdf.text(cUnit, y + 22, `${it.unit_currency} ${Math.round(+it.unit).toLocaleString('en-US')}`, 11, ink, false, 'r'); }
    pdf.text(cAmt, y + 22, (+it.subtotal_kes).toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 }), 11, ink, true, 'r'); y += rh;
  });
  pdf.line(L, y, R, y, navy, 1); pdf.text(L + 10, y + 22, 'TOTAL PAID', 10, navy, true); pdf.text(cAmt, y + 22, money(v.amount, v.currency), 12.5, navy, true, 'r'); y += 36;
  if (v.has_usd && v.fx_rate) { pdf.wrap(`USD-priced categories are charged in Kenya shillings at ${(+v.fx_rate).toFixed(2)} KES per USD, as shown above.`, WD, 8.5, false, 2).forEach((l, k) => pdf.text(L, y + k * 11, l, 8.5, muted)); y += 16; }
  if (v.recorded_by) { pdf.text(L, y + 2, `Payment recorded by ${v.recorded_by} (${v.method}).`, 8.5, muted); y += 14; }
  if (v.verified) { pdf.text(L, y + 2, `Verified on ${fmtDT(v.verified.at)} by ${v.verified.by}.`, 8.5, green, true); y += 14; }
  const fy = H - 96; pdf.line(L, fy, R, fy, line, 0.6, '3 3');
  pdf.text(L, fy + 18, 'Verify this receipt', 8.5, navy, true); pdf.wrap(v.verify_url, WD - 150, 8, false, 2).forEach((l, k) => pdf.text(L, fy + 30 + k * 10, l, 8, muted));
  pdf.text(R, fy + 18, 'Questions about this payment?', 8.5, navy, true, 'r'); pdf.text(R, fy + 30, `${v.issuer.email}  ·  ${v.issuer.phone}`, 8, muted, false, 'r');
  pdf.text(W / 2, fy + 62, 'This receipt was generated electronically and is valid without a signature.' + (v.method === 'M-Pesa' || v.method === 'Card' ? ' Payments processed securely by Paystack.' : ''), 7.5, muted, false, 'c');
  pdf.text(W / 2, fy + 73, 'Thank you for supporting community-led marine conservation on Pate Island.', 8, navy, true, 'c');
  return pdf.output(`Receipt ${v.receipt_no} - ${v.issuer.name}`, v.issuer.name);
}
module.exports = { receiptPdf };
