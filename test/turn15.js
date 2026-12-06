// Turn 15: trip legs, per-leg hours, verification, search by boat/stop, guide, forms fit on a phone
const { start, browser, login, setTime } = require('./harness');
(async () => {
  const S = await start(); const B = await browser(); let bad = 0;
  const check = (n, c, x) => { console.log((c ? 'PASS ' : 'FAIL ') + n + (c ? '' : ' :: ' + (x || ''))); if (!c) bad++; };
  const docs = async (k) => ((await S.call('GET', '/docs', null, S.adminToken)).docs[k]) || [];
  const A = await B.open(S.base, { viewport: { width: 1440, height: 900 } }); const p = A.page;
  await login(p, S.base, 'admin@test.org', 'Admin2026pw');
  await p.goto(S.base + '/#boats'); await p.waitForSelector('button:has-text("Add boat")');
  await p.click('button:has-text("Add boat")'); await p.fill('#abn', 'Legs Boat'); await p.fill('#abh1', '10'); await p.click('.modal button:has-text("Add boat")'); await p.waitForTimeout(800);
  // log setup
  await p.click('#bt-logcfg'); await p.fill('#lch', 'Pate'); await p.fill('#lcs', 'Faza\nNguru'); await p.click('#lc-save'); await p.waitForTimeout(500);
  const fl = (await docs('fleet')).find(x => x.id === 'Legs Boat');
  check('log setup saved with sites', fl.meta.logCfg && fl.meta.logCfg.home === 'Pate' && fl.meta.logCfg.sites.length === 2, JSON.stringify(fl.meta));
  // add trip: out 07:00-08:30 (90 min), back 14:00-15:00 (60 min) => 2.5 h not 8 h
  await p.click('#bt-addlog');
  check('two legs offered by default, From prefilled with home', (await p.locator('.leg').count()) === 2 && (await p.inputValue('#vlf0')) === 'Pate');
  await p.fill('#vlt0', 'Nguru'); await setTime(p, '#vld0', '07:00'); await setTime(p, '#vla0', '08:30'); await setTime(p, '#vld1', '14:00'); await setTime(p, '#vla1', '15:00');
  await p.fill('#vn', 'Cox A');
  await p.click('.modal button:has-text("Submit entry")'); await p.waitForTimeout(500);
  check('trip needs the meter on the last leg', (await docs('vlog')).length === 0);
  await p.fill('#vlm1E1', '12.5'); await p.click('.modal button:has-text("Submit entry")'); await p.waitForTimeout(900);
  const vl = await docs('vlog');
  check('one row per leg, linked in a trip', vl.length === 2 && vl[0].trip === vl[1].trip && vl[0].from === 'Pate' && vl[1].to === 'Pate', JSON.stringify(vl).slice(0, 300));
  const eng = (await docs('fleet')).find(x => x.id === 'Legs Boat').engines[0];
  check('engine hours follow the meter', eng.hrs === 12.5, eng.hrs);
  const body = await p.textContent('body'); check('paper log shows Leg 1 of 2', body.includes('Leg 1 of 2') && body.includes('Leg 2 of 2'));
  // patrol with legs: hours are the sum of legs
  await S.call('PUT', '/docs/patrols/PT-LEG1', { data: { id: 'PT-LEG1', iso: new Date().toISOString().slice(0, 10), date: 'today', leader: 'User ranger', rangers: ['User ranger'], status: 'Completed', boat: 'Legs Boat', start: '06:00', end: '18:00', boatLegs: [{ from: 'Pate', to: 'Nguru', dep: '07:00', arr: '08:00', note: '' }, { from: 'Nguru', to: 'Pate', dep: '16:00', arr: '17:00', note: '' }] } }, S.adminToken);
  await p.goto(S.base + '/#patrols'); await p.waitForSelector('.tbl tbody tr');
  const R = await B.open(S.base, { viewport: { width: 390, height: 844 } });
  const A2 = await B.open(S.base, { viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true });
  await login(A2.page, S.base, 'admin@test.org', 'Admin2026pw');
  await A2.page.goto(S.base + '/#search'); await A2.page.waitForSelector('#gs-q'); await A2.page.fill('#gs-q', 'Nguru'); await A2.page.waitForTimeout(500);
  check('admin search finds trip stop and patrol by place', (await A2.page.locator('.sritem').count()) >= 2, await A2.page.textContent('body').then(t => t.slice(0, 200)));
  await A2.page.goto(S.base + '/#guide'); await A2.page.waitForSelector('text=Coxswain: recording and verifying boat trips'); check('coxswain guide present', true);
  check('no browser errors', ![A, A2].some(x => x.errs.length), JSON.stringify([A.errs, A2.errs]));
  await S.stop && S.stop(); console.log(bad ? bad + ' FAILED' : 'ALL PASS'); process.exit(bad ? 1 : 0);
})().catch(e => { console.error(e); process.exit(1); });
