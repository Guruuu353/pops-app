// Turn 13: draft keeps its evidence photos, times shown in local time, Swahili header, settings fit phones
const { start, browser, login } = require('./harness');
const PNG = Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg==', 'base64');
(async () => {
  const S = await start(); const B = await browser(); let bad = 0;
  const check = (n, c, x) => { console.log((c ? 'PASS ' : 'FAIL ') + n + (c ? '' : ' :: ' + (x || ''))); if (!c) bad++; };
  await S.call('POST', '/users', { name: 'Neema Manual', email: 'neema@test.org', role: 'ranger', county: 'Lamu', subcounty: 'Lamu East', phone: '0712000333', title: 'Marine Ranger', temp_password: 'Start2026' }, S.adminToken);
  const A = await B.open(S.base, { viewport: { width: 1440, height: 900 }, timezoneId: 'Africa/Nairobi' }); const ap = A.page;
  await login(ap, S.base, 'admin@test.org', 'Admin2026pw');
  await ap.goto(S.base + '/#patrols'); await ap.waitForSelector('#mode-manual'); await ap.click('#mode-manual'); await ap.waitForTimeout(1000);
  const R = await B.open(S.base, { viewport: { width: 360, height: 780 }, isMobile: true, hasTouch: true, timezoneId: 'Africa/Nairobi' }); const rp = R.page;
  await login(rp, S.base, 'neema@test.org', 'Start2026', 'Ranger2026pw');
  await rp.click('#fa-manual'); await rp.waitForSelector('.mp-form');
  await rp.setInputFiles('#mr-ev-f', { name: 'evidence.png', mimeType: 'image/png', buffer: PNG }); await rp.waitForTimeout(1500);
  await rp.click('button:has-text("Save as draft")'); await rp.waitForTimeout(1500);
  const docs = (await S.call('GET', '/docs', null, S.adminToken)).docs.patrols || []; const d = docs.find((p) => p.status === 'Draft');
  check('draft patrol keeps the evidence photo', d && (d.photos || []).length === 1, JSON.stringify(d && d.photos && d.photos.length));
  await rp.click('.arow.tap'); await rp.waitForTimeout(800);
  check('record view no longer says no evidence', !(await rp.textContent('body')).includes('No evidence attached yet'));
  // local time: last sign-in on the staff drawer equals the local clock, not UTC
  const A2 = await B.open(S.base, { viewport: { width: 1440, height: 900 }, timezoneId: 'Africa/Nairobi' }); const ap2 = A2.page; await login(ap2, S.base, 'admin@test.org', 'Admin2026pw'); await ap2.goto(S.base + '/#staff'); await ap2.waitForSelector('text=Neema Manual'); await ap2.click('text=Neema Manual'); await ap2.waitForSelector('text=Last sign-in');
  const txt = await ap2.locator('.kv').first().innerText(); const m = /Last sign-in\s*\n?(\d{4}-\d\d-\d\d) (\d+):(\d\d) (AM|PM)/.exec(txt);
  const now = new Date(); const nh = +new Intl.DateTimeFormat('en-GB', { hour: 'numeric', hour12: false, timeZone: 'Africa/Nairobi' }).format(now) % 24;
  const sh = m ? (+m[2] % 12) + (m[4] === 'PM' ? 12 : 0) : -1;
  check('last sign-in is shown in Nairobi time', m && Math.abs(((sh - nh + 36) % 24) - 12) <= 1, txt.replace(/\n/g, ' | ').slice(0, 200));
  // roles on a phone: one role at a time, no sideways scroll
  const P = await B.open(S.base, { viewport: { width: 360, height: 780 }, isMobile: true, hasTouch: true }); await login(P.page, S.base, 'admin@test.org', 'Admin2026pw');
  await P.page.goto(S.base + '/#permissions'); await P.page.waitForSelector('#mx-role');
  check('phone roles view has a role picker and fits the width', (await P.page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)) && !(await P.page.locator('.mx-wide').isVisible()));
  const errs = [...A.errs, ...A2.errs, ...R.errs, ...P.errs]; check('no console errors', errs.length === 0, errs.join(' / '));
  await B.br.close(); S.server.close(); console.log(bad ? 'FAILED ' + bad : 'ALL TURN 13 OK'); process.exit(bad ? 1 : 0);
})().catch((e) => { console.error(e); process.exit(1); });
