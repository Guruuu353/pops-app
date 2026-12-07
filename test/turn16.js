// Turn 16: dark mode legs cards, full patrol PDF with photos, times match across the forms
const { start, browser, login } = require('./harness');
(async () => {
  const S = await start(); const B = await browser(); let bad = 0;
  const check = (n, c, x) => { console.log((c ? 'PASS ' : 'FAIL ') + n + (c ? '' : ' :: ' + (x || ''))); if (!c) bad++; };
  const A = await B.open(S.base, { viewport: { width: 1200, height: 900 }, colorScheme: 'dark' }); const p = A.page;
  await login(p, S.base, 'admin@test.org', 'Admin2026pw');
  const jpg = await p.evaluate(() => { const c = document.createElement('canvas'); c.width = 320; c.height = 200; const x = c.getContext('2d'); x.fillStyle = '#c33'; x.fillRect(0, 0, 320, 200); x.fillStyle = '#fff'; x.fillRect(20, 20, 100, 60); return c.toDataURL('image/jpeg', .7); });
  const png = await p.evaluate(() => { const c = document.createElement('canvas'); c.width = 200; c.height = 300; const x = c.getContext('2d'); x.fillStyle = '#36c'; x.fillRect(0, 0, 200, 300); return c.toDataURL('image/png'); });
  await S.call('PUT', '/docs/patrols/PT-P1', { data: { id: 'PT-P1', iso: '2026-12-01', date: '1 Dec 2026', leader: 'User ranger', rangers: ['User ranger', 'Ali Bakari'], status: 'Completed', boat: 'Mihreen', cox: 'Juma Cox', start: '06:15', end: '12:40', objective: 'Surveillance', areas: ['Iweni LMMA'], inLmma: true, km: 14.2, fuel: 20,
    enc: [{ n: 1, time: '08:05', name: 'Hassan Omar', id: '1234', phone: '0700000001', vessels: [{ name: 'Nguru', id: 'LU-1' }], gear: 'Net', qty: 1, ground: 'Faza', code: 3, action: 'Warned' }],
    boatLegs: [{ from: 'Pate', to: 'Nguru', dep: '06:30', arr: '08:00', note: '' }, { from: 'Nguru', to: 'Pate', dep: '10:00', arr: '11:30', note: '' }], boatVerified: { by: 'Juma Cox', at: '2026-12-01T10:00:00.000Z' },
    photos: [{ url: jpg, name: 'one.jpg', mime: 'image/jpeg', at: '2026-12-01T05:30:00.000Z' }, { url: png, name: 'two.png', mime: 'image/png' }], events: [{ k: 'start', t: '2026-12-01T03:15:00.000Z' }, { k: 'stop', t: '2026-12-01T09:40:00.000Z' }] } }, S.adminToken);
  const A2 = await B.open(S.base, { viewport: { width: 1200, height: 900 }, colorScheme: 'dark' }); const p2 = A2.page; await login(p2, S.base, 'admin@test.org', 'Admin2026pw');
  await p2.goto(S.base + '/#patrols'); await p2.waitForSelector('.tbl tbody tr'); await p2.click('.tbl tbody tr'); await p2.waitForSelector('#p-pdf');
  const r = await p2.evaluate(async () => { const b = await patrolPdfBlob({ id: 'PT-P1', iso: '2026-12-01', date: '1 Dec 2026', leader: 'User ranger', rangers: ['User ranger'], status: 'Completed', boat: 'Mihreen', cox: 'Juma Cox', start: '06:15', end: '12:40', enc: [{ n: 1, time: '08:05', name: 'Hassan Omar', id: '1234', vessels: [{ name: 'Nguru' }], code: 3 }], boatLegs: [{ from: 'Pate', to: 'Nguru', dep: '06:30', arr: '08:00' }, { from: 'Nguru', to: 'Pate', dep: '10:00', arr: '11:30' }], boatVerified: { by: 'Juma Cox', at: '2026-12-01T10:00:00.000Z' }, photos: [] }, [], true); const t = await b.text().catch(() => ''); return { size: b.size, head: t.slice(0, 8), imgs: (t.match(/\/Subtype \/Image/g) || []).length, has: ['6:15 AM', '12:40 PM', '8:05 AM', 'Hassan Omar', 'Outward', '3 h', 'Verified', 'verified by Juma Cox'].filter(k => t.includes(k)) }; });
  check('patrol PDF builds with times in 12-hour clock', r.head === '%PDF-1.4' && r.has.includes('6:15 AM') && r.has.includes('12:40 PM') && r.has.includes('8:05 AM') && r.has.includes('Outward'), JSON.stringify(r));
  await p2.click('#p-pdf'); await p2.waitForTimeout(1500);
  const prev = await p2.evaluate(() => document.querySelector('iframe,embed,object,.pv-page,canvas') ? 'yes' : 'no');
  check('preview opens after the button', prev === 'yes', prev);
  // images: build with the real patrol
  const r2 = await p2.evaluate(async (urls) => { const b = await patrolPdfBlob({ id: 'PT-P1', date: '1 Dec', start: '06:15', end: '12:40', photos: [{ url: urls[0], name: 'one.jpg' }, { url: urls[1], name: 'two.png', mime: 'image/png' }] }, [], true); const t = await b.text(); return { imgs: (t.match(/\/Subtype \/Image/g) || []).length, size: b.size }; }, [jpg, png]);
  check('both photographs embedded (jpeg and png converted)', r2.imgs === 2, JSON.stringify(r2));
  // dark mode legs card
  await p2.keyboard.press('Escape'); await p2.goto(S.base + '/#boats'); await p2.waitForSelector('button:has-text("Add boat")'); await p2.click('button:has-text("Add boat")'); await p2.fill('#abn', 'Dark Boat'); await p2.click('.modal button:has-text("Add boat")'); await p2.waitForSelector('#bt-addlog'); await p2.click('#bt-addlog'); await p2.waitForSelector('.leg');
  const bg = await p2.evaluate(() => { const l = document.querySelector('.leg'); const c = getComputedStyle(l).backgroundColor.match(/\d+/g).map(Number); const t = getComputedStyle(l.querySelector('.leg-h b')).color.match(/\d+/g).map(Number); return { bg: c, t }; });
  check('legs card follows dark mode', bg.bg[0] < 80 && bg.t[0] > 150, JSON.stringify(bg));
  check('no browser errors', !A2.errs.length, JSON.stringify(A2.errs));
  await B.br.close(); S.server.close(); console.log(bad ? bad + ' FAILED' : 'ALL PASS'); process.exit(bad ? 1 : 0);
})().catch(e => { console.error(e); process.exit(1); });
