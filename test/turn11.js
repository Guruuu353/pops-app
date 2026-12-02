// Turn 11: Live/Manual patrol switch, manual patrol form, GPS paste and map picker, merged Evidence section
const { start, browser, login, setTime } = require('./harness');
const zlib = require('zlib');
const crc = (b) => { let c, t = []; for (let n = 0; n < 256; n++) { c = n; for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1; t[n] = c >>> 0; } let r = 0xffffffff; for (const x of b) r = t[(r ^ x) & 255] ^ (r >>> 8); return (r ^ 0xffffffff) >>> 0; };
const chunk = (ty, d) => { const l = Buffer.alloc(4); l.writeUInt32BE(d.length); const td = Buffer.concat([Buffer.from(ty), d]); const c = Buffer.alloc(4); c.writeUInt32BE(crc(td)); return Buffer.concat([l, td, c]); };
const png = (r, g, b) => { const w = 64, raw = Buffer.alloc((w * 3 + 1) * w); for (let y = 0; y < w; y++) for (let x = 0; x < w; x++) { const o = y * (w * 3 + 1) + 1 + x * 3; raw[o] = r; raw[o + 1] = g; raw[o + 2] = b; } const ih = Buffer.alloc(13); ih.writeUInt32BE(w, 0); ih.writeUInt32BE(w, 4); ih[8] = 8; ih[9] = 2; return Buffer.concat([Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]), chunk('IHDR', ih), chunk('IDAT', zlib.deflateSync(raw)), chunk('IEND', Buffer.alloc(0))]); };
(async () => {
  const S = await start(); const B = await browser(); let bad = 0;
  const check = (n, c, x) => { console.log((c ? 'PASS ' : 'FAIL ') + n + (c ? '' : ' :: ' + (x || ''))); if (!c) bad++; };
  const docs = async (coll) => (await S.call('GET', '/docs', null, S.adminToken)).docs[coll] || [];
  await S.call('POST', '/users', { name: 'Sara Ranger', email: 'sara@test.org', role: 'ranger', county: 'Lamu', subcounty: 'Lamu East', phone: '0712000111', title: 'Marine Ranger', temp_password: 'Start2026' }, S.adminToken);
  const A = await B.open(S.base, { viewport: { width: 1440, height: 900 }, permissions: ['clipboard-read', 'clipboard-write'], serviceWorkers: 'block' }); const ap = A.page;
  await login(ap, S.base, 'admin@test.org', 'Admin2026pw');
  await ap.goto(S.base + '/#patrols'); await ap.waitForSelector('text=Patrols & Field Activities');
  // ---- switch ----
  check('mode switch is on the Patrols page, Live is the default', await ap.isVisible('#mode-live.on'));
  check('Create patrol is offered in Live mode', await ap.isVisible('button:has-text("Create patrol")'));
  await ap.click('#mode-manual'); await ap.waitForTimeout(1200);
  let st = (await docs('settings'))[0] || {}; const sj = JSON.stringify(await docs('settings'));
  check('Manual mode is saved in settings', /"__v":"manual","id":"patrolMode"|"id":"patrolMode"[^}]*"__v":"manual"/.test(sj), sj.slice(0, 200));
  check('Create patrol is hidden for the admin in Manual mode', !(await ap.isVisible('button:has-text("Create patrol")')));
  // ---- manual patrol form ----
  await ap.click('#p-manual'); await ap.waitForSelector('.mp-form');
  await ap.screenshot({ path: process.env.SHOTS + '/admin-manual-form.png' }).catch(() => {});
  await ap.click('#ma-save'); await ap.waitForTimeout(300);
  check('Saving an empty form is refused with a clear message', (await docs('patrols')).length === 0 && await ap.isVisible('.toasts :text("Fill in")'));
  await ap.fill('#ma-l', 'Sara Ranger'); await ap.waitForTimeout(100);
  check('Leader phone fills from the staff record', (await ap.inputValue('#ma-lp')) === '0712000111', await ap.inputValue('#ma-lp'));
  await setTime(ap, '#ma-t1', '06:30'); await setTime(ap, '#ma-t2', '11:15');
  // GPS paste
  await ap.fill('#ma-gps', '2.2147°S 41.0095°E');
  await ap.waitForSelector('.gps-ok'); const gtxt = await ap.textContent('.gps-ok');
  check('Pasted coordinates are understood and the zone is shown', /habitat|Iweni|Outside/.test(gtxt) && /S/.test(gtxt), gtxt);
  await ap.fill('#ma-gps', 'https://www.google.com/maps/@-2.1428,41.0095,15z'); await ap.waitForTimeout(150);
  check('A Google Maps link works too', /02°08/.test(await ap.textContent('.gps-ok')) , await ap.textContent('.gps-ok'));
  // map picker
  await ap.click('.mp-form >> text=Choose on map >> nth=0'); await ap.waitForSelector('.modal .geomap'); await ap.waitForTimeout(500);
  const bb = await ap.locator('.modal .geomap').boundingBox(); await ap.mouse.click(bb.x + bb.width / 2, bb.y + bb.height / 2); await ap.waitForSelector('#gm-use-spot');
  await ap.click('#gm-use-spot'); await ap.waitForTimeout(400);
  const gv = await ap.inputValue('#ma-gps');
  check('Tapping the map and pressing Use this location fills the coordinates', /^-?\d+\.\d+, -?\d+\.\d+$/.test(gv) && !(await ap.isVisible('.modal .geomap')), gv);
  // fisher check with seizure
  await ap.click('#ma-add-fc'); await ap.fill('#ma-fcn0', 'Fauzi Hussein'); await ap.fill('#ma-fci0', '34143792'); await ap.fill('#ma-fcp0', '0796517670');
  await ap.selectOption('#ma-fcc0', { index: 1 }); await ap.selectOption('#ma-fcg0', 'Monofilament gillnet');
  await ap.check('.encrow:has-text("Fisher check 1") .chk input'); await ap.waitForSelector('.seizebox');
  // incident with evidence
  await ap.click('#ma-add-in'); await ap.fill('#ma-icd0', 'Fishing in the no take zone using monofilament nets.'); await ap.fill('#ma-icpn0-0', 'Samir Badi');
  await ap.setInputFiles('#ma-ice0-f', { name: 'net.png', mimeType: 'image/png', buffer: png(200, 60, 60) }); await ap.waitForSelector('.encrow:has-text("Incident 1") .scanitem img', { timeout: 8000 });
  // patrol evidence (paper log scan)
  await ap.setInputFiles('#ma-ev-f', { name: 'paper-log.png', mimeType: 'image/png', buffer: png(60, 60, 200) }); await ap.waitForSelector('.mp-form > div:has(.evbox) .scanitem img, .evbox .scanitem img', { timeout: 8000 });
  await ap.click('#ma-save'); await ap.waitForTimeout(1800);
  const ps = await docs('patrols'); const p = ps[0] || {}; const incs = await docs('incidents'); const inc = incs[0] || {};
  check('Manual patrol was saved as Completed with its source', ps.length === 1 && p.status === 'Completed' && p.manual === true && p.source === 'Manual entry', JSON.stringify(p).slice(0, 300));
  check('Times, leader and place are on the record', p.start === '06:30' && p.end === '11:15' && p.leader === 'Sara Ranger' && Array.isArray(p.manualLL) && p.manualLL.length === 2);
  check('Fisher check became a Form 1A row and the seizure form was made', (p.enc || []).length === 2 && p.enc[0].name === 'Fauzi Hussein' && p.enc[1].name === 'Samir Badi' && (p.seiz || []).length === 1, JSON.stringify([p.enc, p.seiz]).slice(0, 300));
  check('Attached documents are ticked on the report', p.attach && p.attach.capture && p.attach.seizure && p.attach.other);
  check('Incident record was created and linked to the patrol, with its photo', incs.length === 1 && inc.patrol === p.id && inc.personsList[0].name === 'Samir Badi' && (inc.photos || []).length === 1 && /\/api\/files\//.test(inc.photos[0].url || ''), JSON.stringify(inc).slice(0, 300));
  check('Patrol evidence is in photos, not scans', (p.photos || []).length === 1 && (p.scans || []).length === 0 && /\/api\/files\//.test((p.photos[0] || {}).url || ''));
  // opening the new patrol: forms are generated, one Evidence section, no Scanned pages
  await ap.waitForSelector('.drawer'); const dtxt = await ap.textContent('.drawer');
  check('The patrol opened after saving', dtxt.includes(p.id));
  check('Patrol drawer has Evidence and no separate Scanned pages', (await ap.locator('.drawer h3:has-text("Evidence")').count()) === 1 && (await ap.locator('.drawer h3:has-text("Scanned pages")').count()) === 0 && (await ap.locator('.drawer h3:has-text("Photographs")').count()) === 0);
  check('The evidence picture is shown', (await ap.locator('.drawer .evbox .scanitem img').count()) === 1);
  check('Recorded place is shown for a manual patrol', dtxt.includes('Recorded place'));
  await ap.click('.drawer [role=tab]:has-text("Forms")'); await ap.waitForTimeout(500);
  check('Form 1A is generated with the fisher', (await ap.textContent('.drawer')).includes('Fauzi Hussein'));
  // add evidence from the drawer as admin
  await ap.click('.drawer [role=tab]:has-text("Summary")');
  await ap.setInputFiles('.drawer [id^="ev-"][id$="-f"]', { name: 'extra.png', mimeType: 'image/png', buffer: png(20, 160, 90) }); await ap.waitForTimeout(1500);
  check('Evidence added by the admin lands in Evidence (photos), not scans', (await ap.locator('.drawer .evbox .scanitem img').count()) === 2);
  const p2 = (await docs('patrols'))[0]; check('Saved in photos', (p2.photos || []).length === 2 && (p2.scans || []).length === 0);
  // incident drawer
  await ap.goto(S.base + '/#incidents'); await ap.waitForSelector('text=Events & Incidents'); await ap.click('table >> text=' + inc.id); await ap.waitForSelector('.drawer');
  check('Incident drawer has one Evidence section and no Scanned pages', (await ap.locator('.drawer h3:has-text("Evidence")').count()) === 1 && (await ap.locator('.drawer h3:has-text("Scanned pages")').count()) === 0);
  check('Incident photo shows in Evidence', (await ap.locator('.drawer .evbox .scanitem img').count()) === 1);
  await ap.setInputFiles('.drawer [id^="ev-"][id$="-f"]', { name: 'more.png', mimeType: 'image/png', buffer: png(150, 150, 20) }); await ap.waitForTimeout(1500);
  check('Admin evidence on an incident goes to Evidence', (await ap.locator('.drawer .evbox .scanitem img').count()) === 2 && (((await docs('incidents'))[0].scans || []).length === 0));
  // old record: scans created by an earlier version show up under Evidence too
  await S.call('PUT', '/docs/incidents/INC-OLD', { data: { ...inc, id: 'INC-OLD', photos: [], scans: [{ id: 'x', url: inc.photos[0].url, name: 'old-scan.png', mime: 'image/png' }] } }, S.adminToken).catch(() => {});
  await S.call('PUT', '/docs/incidents/INC-OLD', { data: { ...inc, id: 'INC-OLD', photos: [], scans: [{ id: 'x', url: inc.photos[0].url, name: 'old-scan.png', mime: 'image/png' }] } }, S.adminToken);
  await ap.reload(); await ap.waitForSelector('text=Events & Incidents'); await ap.click('table >> text=INC-OLD'); await ap.waitForSelector('.drawer');
  check('Scans saved by the earlier version still show under Evidence', (await ap.locator('.drawer .evbox .scanitem').count()) === 1 && (await ap.locator('.drawer h3:has-text("Scanned pages")').count()) === 0);
  await ap.click('.drawer .iconbtn[aria-label="Close"], .drawer button[aria-label="Close"]').catch(() => {}); await ap.click('table >> text=' + inc.id); await ap.waitForSelector('.drawer');
  // edit incident: GPS and evidence in the edit form
  await ap.click('#i-edit'); await ap.waitForSelector('#ie-save');
  check('Edit incident has a GPS box and evidence', await ap.isVisible('#ie-gps') && (await ap.locator('#ie-ev-f').count()) === 1);
  await ap.fill('#ie-gps', '-2.2000, 41.0100'); await ap.click('#ie-save'); await ap.waitForTimeout(1000);
  const i2 = (await docs('incidents')).find((x) => x.id === inc.id); check('Edited GPS is saved', Math.abs(i2.lat - -2.2) < 1e-6 && Math.abs(i2.lon - 41.01) < 1e-6, JSON.stringify([i2.lat, i2.lon]));
  // admin add incident form
  await ap.reload(); await ap.waitForSelector('text=Events & Incidents'); await ap.click('button:has-text("Report incident")'); await ap.waitForSelector('#inc-save');
  check('Report incident form has GPS picker and evidence', await ap.isVisible('#il1') && (await ap.locator('#id10-f').count()) === 1);
  // patrol edit
  await ap.goto(S.base + '/#patrols'); await ap.waitForSelector('text=Patrols & Field Activities'); await ap.click('table >> text=' + p.id); await ap.click('#p-edit'); await ap.waitForSelector('#pe-save');
  check('Edit patrol has GPS and evidence', await ap.isVisible('#pe-gps') && (await ap.locator('#pe-ev-f').count()) === 1);
  await ap.click('#pe-save'); await ap.waitForTimeout(800);
  const p3 = (await docs('patrols'))[0]; check('Saving the edit keeps the evidence and location', (p3.photos || []).length === 2 && p3.manualLL && p3.manualLL.length === 2);

  // ---- ranger on a phone in Manual mode ----
  const P = await B.open(S.base, { viewport: { width: 390, height: 780 }, serviceWorkers: 'block' }); const pp = P.page;
  await login(pp, S.base, 'sara@test.org', 'Start2026', 'Ranger2026pw');
  await pp.waitForSelector('#fa-manual');
  check('Ranger sees Submit patrol form and no live start in Manual mode', (await pp.locator('button:has-text("Start patrol"), button:has-text("Start a new patrol")').count()) === 0);
  await pp.click('#fa-manual'); await pp.waitForSelector('.mp-form');
  const fw = await pp.evaluate(() => document.documentElement.scrollWidth); check('Form fits a phone width', fw <= 392, String(fw));
  await pp.fill('#mr-l', 'Sara Ranger'); await setTime(pp, '#mr-t1', '07:00'); await setTime(pp, '#mr-t2', '10:00');
  await pp.fill('#mr-gps', '-2.1500 41.0300');
  await pp.click('#mr-save'); await pp.waitForTimeout(2000);
  const psr = await docs('patrols'); const mine = psr.find((x) => x.start === '07:00');
  check('Ranger patrol saved as pending review, entered by the ranger', mine && mine.review === 'Pending review' && mine.enteredBy === 'Sara Ranger' && mine.manual === true, JSON.stringify(mine || {}).slice(0, 200));
  check('Ranger returns home and sees it in recent patrols', await pp.isVisible('.arow:has-text("PT-")'));
  // back to Live: the ranger gets the live start again
  await S.call('PUT', '/docs/settings/main', { data: { ...(st || {}), patrolMode: 'live' } }, S.adminToken).catch(() => {});
  console.log(A.errs.concat(P.errs).filter((e) => !/Failed|net::|ERR_/.test(e)).slice(0, 8).join('\n') || 'no console errors');
  await B.br.close(); S.server.close(); console.log(bad ? bad + ' FAILED' : 'ALL PASSED'); process.exit(bad ? 1 : 0);
})().catch((e) => { console.error(e); process.exit(1); });
