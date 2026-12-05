const { start, browser, login } = require('./harness');
(async () => {
  const S = await start(); const B = await browser(); const out = (n) => '/tmp/claude-0/shots13-' + n + '.png';
  await S.call('POST', '/users', { name: 'Jamal Omar Kassim', email: 'jamal@test.org', role: 'ranger', county: 'Lamu', subcounty: 'Lamu East', phone: '0712000222', title: 'Marine Ranger', temp_password: 'Start2026' }, S.adminToken);
  const W = +process.env.W || 360;
  const ap = await B.open(S.base, { viewport: { width: W, height: 780 }, isMobile: true, hasTouch: true });
  await login(ap.page, S.base, 'admin@test.org', 'Admin2026pw');
  await ap.page.goto(S.base + '/#patrols'); await ap.page.waitForSelector('#mode-manual'); await ap.page.click('#mode-manual'); await ap.page.waitForTimeout(800);
  for (const [r, tab] of [['permissions', null], ['permissions', 'Downloads and sharing'], ['permissions', 'Project access']]) { await ap.page.goto(S.base + '/#' + r); await ap.page.waitForTimeout(900); if (tab) { await ap.page.click('text=' + tab); await ap.page.waitForTimeout(500); } await ap.page.screenshot({ path: out('set-' + (tab || 'roles').replace(/ /g, '')) }); }
  const sw = await ap.page.evaluate(() => [document.documentElement.scrollWidth, innerWidth]); console.log('admin settings scrollWidth', sw);
  const rp = await B.open(S.base, { viewport: { width: W, height: 780 }, isMobile: true, hasTouch: true, permissions: ['geolocation'], geolocation: { latitude: -2.2, longitude: 41.0 } });
  await login(rp.page, S.base, 'jamal@test.org', 'Start2026', 'Ranger2026pw'); await rp.page.waitForTimeout(800);
  await rp.page.click('.fa-nav button:last-child'); await rp.page.waitForTimeout(400); await rp.page.click('button:has-text("Kiswahili")'); await rp.page.waitForTimeout(500);
  await rp.page.screenshot({ path: out('sw-me') });
  await rp.page.click('.fa-nav button:first-child'); await rp.page.waitForTimeout(500); await rp.page.screenshot({ path: out('sw-home') });
  await rp.page.click('.sosbtn'); await rp.page.waitForTimeout(500); await rp.page.screenshot({ path: out('sw-sos') });
  await rp.page.locator('.sosbox button').last().click(); await rp.page.waitForTimeout(500);
  await rp.page.click('#fa-manual'); await rp.page.waitForSelector('.mp-form'); await rp.page.waitForTimeout(500); await rp.page.screenshot({ path: out('mform') });
  const sw2 = await rp.page.evaluate(() => [document.documentElement.scrollWidth, innerWidth, [...document.querySelectorAll('*')].filter(e => e.getBoundingClientRect().right > innerWidth + 2).slice(0, 8).map(e => e.tagName + '.' + e.className)]); console.log('ranger form overflow', JSON.stringify(sw2));
  console.log(ap.errs.concat(rp.errs).join('\n'));
  await B.br.close(); S.server.close();
})().catch(e => { console.error(e); process.exit(1); });
