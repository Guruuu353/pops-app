const { start, browser, login } = require('./harness');
(async () => {
  const S = await start(); const B = await browser();
  await S.call('POST', '/users', { name: 'Jamal Kassim', email: 'jamal@test.org', role: 'ranger', county: 'Lamu', subcounty: 'Lamu East', phone: '0712000222', title: 'Marine Ranger', temp_password: 'Start2026' }, S.adminToken);
  const over = () => document.documentElement.scrollWidth > innerWidth + 1 ? [document.documentElement.scrollWidth, [...document.querySelectorAll('body *')].filter(e => e.getBoundingClientRect().right > innerWidth + 2 && getComputedStyle(e).position !== 'fixed').slice(0, 5).map(e => e.tagName + '.' + String(e.className).slice(0, 30))] : null;
  for (const W of []) {
    const a = await B.open(S.base, { viewport: { width: W, height: 780 }, isMobile: true, hasTouch: true, colorScheme: 'dark' }); await login(a.page, S.base, 'admin@test.org', 'Admin2026pw');
    for (const r of ['dashboard', 'live-map', 'patrols', 'incidents', 'iweni-lmma', 'projects', 'staff', 'bmus', 'stakeholders', 'boats', 'tourism', 'import', 'reports', 'audit', 'permissions', 'search', 'guide']) { await a.page.goto(S.base + '/#' + r); await a.page.waitForTimeout(450); const o = await a.page.evaluate(over); if (o) console.log('ADMIN', W, r, JSON.stringify(o)); }
    for (const t of ['Security and system', 'Emergency contacts', 'Downloads and sharing', 'Project access']) { await a.page.goto(S.base + '/#permissions'); await a.page.waitForTimeout(300); await a.page.click('text=' + t).catch(() => {}); await a.page.waitForTimeout(300); const o = await a.page.evaluate(over); if (o) console.log('ADMIN settings tab', W, t, JSON.stringify(o)); }
    console.log('errs', a.errs.slice(0, 3).join(' | '));
  }
  for (const W of [320, 360]) {
    const r = await B.open(S.base, { viewport: { width: W, height: 780 }, isMobile: true, hasTouch: true, colorScheme: 'dark', permissions: ['geolocation'], geolocation: { latitude: -2.2, longitude: 41.0 } });
    if (W === 320) await login(r.page, S.base, 'jamal@test.org', 'Start2026', 'Ranger2026pw'); else await login(r.page, S.base, 'jamal@test.org', 'Ranger2026pw');
    await r.page.click('.fa-nav button:last-child'); await r.page.click('button:has-text("Kiswahili")');
    for (let i = 1; i <= 5; i++) { await r.page.click(`.fa-nav button:nth-child(${i})`); await r.page.waitForTimeout(500); const o = await r.page.evaluate(over); if (o) console.log('RANGER sw', W, 'tab', i, JSON.stringify(o)); if (i === 1 && W === 360) { await r.page.click('.sosbtn'); await r.page.waitForTimeout(400); await r.page.screenshot({ path: '/tmp/claude-0/dark-sos.png' }); await r.page.locator('.sosbox button').last().click(); } }
    console.log('errs', r.errs.slice(0, 3).join(' | '));
  }
  await B.br.close(); S.server.close(); console.log('SWEEP DONE');
})().catch(e => { console.error(e); process.exit(1); });
