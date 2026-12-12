// Minimal dependency-free QR encoder (byte mode, ECC level M, versions 1-10). Port of the earlier PHP encoder.
const RAW = [0, 26, 44, 70, 100, 134, 172, 196, 242, 292, 346];
const ECC = [0, 10, 16, 26, 18, 24, 16, 18, 22, 22, 26];
const NBL = [0, 1, 1, 1, 2, 2, 4, 4, 4, 5, 5];
const ALIGN = [null, [], [6, 18], [6, 22], [6, 26], [6, 30], [6, 34], [6, 22, 38], [6, 24, 42], [6, 26, 46], [6, 28, 50]];
const dataCw = (v) => RAW[v] - ECC[v] * NBL[v];
const put = (bits, val, len) => { for (let i = len - 1; i >= 0; i--) bits.push((val >> i) & 1); };
const gfMul = (x, y) => { let z = 0; for (let i = 7; i >= 0; i--) { z = (z << 1) ^ ((z >> 7) * 0x11d); z ^= ((y >> i) & 1) * x; } return z & 0xff; };
function rsDiv(deg) {
  const r = new Array(deg).fill(0); r[deg - 1] = 1; let root = 1;
  for (let i = 0; i < deg; i++) { for (let j = 0; j < deg; j++) { r[j] = gfMul(r[j], root); if (j + 1 < deg) r[j] ^= r[j + 1]; } root = gfMul(root, 2); }
  return r;
}
function rsRem(data, div) {
  const r = new Array(div.length).fill(0);
  for (const b of data) { const f = b ^ r.shift(); r.push(0); div.forEach((c, i) => { r[i] ^= gfMul(c, f); }); }
  return r;
}
function interleave(data, v) {
  const nb = NBL[v], el = ECC[v], raw = RAW[v], nShort = nb - (raw % nb), shortLen = Math.floor(raw / nb);
  const blocks = [], div = rsDiv(el);
  for (let i = 0, k = 0; i < nb; i++) {
    const dl = shortLen - el + (i < nShort ? 0 : 1); const dat = data.slice(k, k + dl); k += dl;
    const ecc = rsRem(dat, div); if (i < nShort) dat.push(0); blocks.push(dat.concat(ecc));
  }
  const out = [];
  for (let i = 0; i < blocks[0].length; i++) blocks.forEach((b, j) => { if (i !== shortLen - el || j >= nShort) out.push(b[i]); });
  return out;
}
function matrix(text) {
  const bytes = [...Buffer.from(text, 'utf8')], n = bytes.length; let version = 0;
  for (let v = 1; v <= 10; v++) if (4 + (v <= 9 ? 8 : 16) + 8 * n <= dataCw(v) * 8) { version = v; break; }
  if (!version) throw new Error('QR payload too long');
  const bits = []; put(bits, 4, 4); put(bits, n, version <= 9 ? 8 : 16); bytes.forEach((b) => put(bits, b, 8));
  const cap = dataCw(version) * 8; put(bits, 0, Math.min(4, cap - bits.length)); while (bits.length % 8) bits.push(0);
  for (let pad = 0xec; bits.length < cap; pad ^= 0xec ^ 0x11) put(bits, pad, 8);
  const data = []; for (let i = 0; i < bits.length; i += 8) { let x = 0; for (let j = 0; j < 8; j++) x = (x << 1) | bits[i + j]; data.push(x); }
  const cws = interleave(data, version), size = version * 4 + 17;
  const m = Array.from({ length: size }, () => new Array(size).fill(false)), fn = Array.from({ length: size }, () => new Array(size).fill(false));
  const set = (mm, f, x, y, d) => { mm[y][x] = d; f[y][x] = true; };
  const fmt = (mm, f, mask) => {
    const d = mask; let rem = d; for (let i = 0; i < 10; i++) rem = (rem << 1) ^ ((rem >> 9) * 0x537);
    const bits2 = ((d << 10) | rem) ^ 0x5412, bit = (i) => ((bits2 >> i) & 1) === 1;
    for (let i = 0; i <= 5; i++) set(mm, f, 8, i, bit(i)); set(mm, f, 8, 7, bit(6)); set(mm, f, 8, 8, bit(7)); set(mm, f, 7, 8, bit(8));
    for (let i = 9; i < 15; i++) set(mm, f, 14 - i, 8, bit(i));
    for (let i = 0; i < 8; i++) set(mm, f, size - 1 - i, 8, bit(i)); for (let i = 8; i < 15; i++) set(mm, f, 8, size - 15 + i, bit(i));
    set(mm, f, 8, size - 8, true);
  };
  for (let i = 0; i < size; i++) { set(m, fn, 6, i, i % 2 === 0); set(m, fn, i, 6, i % 2 === 0); }
  for (const [cx, cy] of [[3, 3], [size - 4, 3], [3, size - 4]]) for (let dy = -4; dy <= 4; dy++) for (let dx = -4; dx <= 4; dx++) {
    const dist = Math.max(Math.abs(dx), Math.abs(dy)), xx = cx + dx, yy = cy + dy;
    if (xx >= 0 && xx < size && yy >= 0 && yy < size) set(m, fn, xx, yy, dist !== 2 && dist !== 4);
  }
  const pos = ALIGN[version], pn = pos.length;
  for (let i = 0; i < pn; i++) for (let j = 0; j < pn; j++) {
    if ((i === 0 && j === 0) || (i === 0 && j === pn - 1) || (i === pn - 1 && j === 0)) continue;
    for (let dy = -2; dy <= 2; dy++) for (let dx = -2; dx <= 2; dx++) set(m, fn, pos[i] + dx, pos[j] + dy, Math.max(Math.abs(dx), Math.abs(dy)) !== 1);
  }
  fmt(m, fn, 0);
  if (version >= 7) {
    let rem = version; for (let i = 0; i < 12; i++) rem = (rem << 1) ^ ((rem >> 11) * 0x1f25);
    const vb = (version << 12) | rem;
    for (let i = 0; i < 18; i++) { const c = ((vb >> i) & 1) === 1, a = size - 11 + (i % 3), b = Math.floor(i / 3); set(m, fn, a, b, c); set(m, fn, b, a, c); }
  }
  let k = 0; const total = cws.length * 8;
  for (let right = size - 1; right >= 1; right -= 2) {
    if (right === 6) right = 5;
    for (let vert = 0; vert < size; vert++) for (let j = 0; j < 2; j++) {
      const x = right - j, up = ((right + 1) & 2) === 0, y = up ? size - 1 - vert : vert;
      if (!fn[y][x] && k < total) { m[y][x] = ((cws[k >> 3] >> (7 - (k & 7))) & 1) === 1; k++; }
    }
  }
  const inv = (mask, x, y) => [(x + y) % 2 === 0, y % 2 === 0, x % 3 === 0, (x + y) % 3 === 0, (Math.floor(x / 3) + Math.floor(y / 2)) % 2 === 0, ((x * y) % 2) + ((x * y) % 3) === 0, (((x * y) % 2) + ((x * y) % 3)) % 2 === 0, ((((x + y) % 2) + ((x * y) % 3)) % 2) === 0][mask];
  const apply = (mm, mask) => { for (let y = 0; y < size; y++) for (let x = 0; x < size; x++) if (!fn[y][x] && inv(mask, x, y)) mm[y][x] = !mm[y][x]; };
  const count = (s, sub) => s.split(sub).length - 1;
  const penalty = (mm) => {
    let p = 0;
    for (let dir = 0; dir < 2; dir++) for (let a = 0; a < size; a++) {
      let line = '', run = 1;
      for (let b = 0; b < size; b++) {
        const cur = dir === 0 ? mm[a][b] : mm[b][a]; line += cur ? '1' : '0';
        if (b > 0) { const prev = dir === 0 ? mm[a][b - 1] : mm[b - 1][a]; if (cur === prev) { run++; if (run === 5) p += 3; else if (run > 5) p++; } else run = 1; }
      }
      p += 40 * (count(line, '10111010000') + count(line, '00001011101'));
    }
    for (let y = 0; y < size - 1; y++) for (let x = 0; x < size - 1; x++) { const c = mm[y][x]; if (c === mm[y][x + 1] && c === mm[y + 1][x] && c === mm[y + 1][x + 1]) p += 3; }
    let dark = 0; mm.forEach((r) => r.forEach((c) => { if (c) dark++; }));
    const kk = Math.ceil(Math.abs(dark * 20 - size * size * 10) / (size * size)) - 1;
    return p + Math.max(0, kk) * 10;
  };
  let best = 0, bp = Infinity;
  for (let mask = 0; mask < 8; mask++) { const t = m.map((r) => r.slice()); apply(t, mask); fmt(t, fn, mask); const p = penalty(t); if (p < bp) { bp = p; best = mask; } }
  apply(m, best); fmt(m, fn, best); return m;
}
function svg(text, dark = '#000000', light = '#ffffff') {
  const m = matrix(text), size = m.length; let d = '';
  for (let y = 0; y < size; y++) { let x = 0; while (x < size) { if (m[y][x]) { const s = x; while (x < size && m[y][x]) x++; d += `M${s + 4},${y + 4}h${x - s}v1h-${x - s}z`; } else x++; } }
  const dim = size + 8;
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${dim} ${dim}" shape-rendering="crispEdges"><rect width="${dim}" height="${dim}" fill="${light}"/><path d="${d}" fill="${dark}"/></svg>`;
}
module.exports = { matrix, svg };
