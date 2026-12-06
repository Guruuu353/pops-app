const { start, browser, login } = require('./harness');
(async () => {
  const S = await start(); const B = await browser(); const out = (n) => '/tmp/claude-0/s15-' + n + '.png';
  await S.call('PUT', '/docs/patrols/PT-X1', { data: { id: 'PT-X1', iso: '2026-12-01', date: '1 Dec 2026', leader: 'User ranger', rangers: ['User ranger'], status: 'Completed', boat: 'Mihreen', start: '06:00', end: '12:00', objective: 'Surveillance', areas: ['Iweni LMMA'], boatLegs: [{ from: 'Pate', to: 'Nguru', dep: '06:30', arr: '08:00', note: '' }, { from: 'Nguru', to: 'Pate', dep: '10:00', arr: '11:30', note: '' }] } }, S.adminToken);
  const ap = await B.open(S.base, { viewport: { width: 360, height: 780 }, isMobile: true, hasTouch: true });
  await login(ap.page, S.base, 'admin@test.org', 'Admin2026pw');
  await ap.page.goto(S.base + '/#patrols'); await ap.page.waitForSelector('.tbl tbody tr'); await ap.page.click('.tbl tbody tr'); await ap.page.waitForTimeout(500);
  await ap.page.screenshot({ path: out('detail') });
  const t = ap.page.locator('button:has-text("Forms")').first(); if (await t.count()) { await t.click(); await ap.page.waitForTimeout(900); await ap.page.screenshot({ path: out('forms') }); }
  const sw = await ap.page.evaluate(() => [document.documentElement.scrollWidth, innerWidth]); console.log('sw', sw);console.log(await ap.page.evaluate(() => {let e=document.querySelector('.drawer .notice.info'),o=[];while(e&&o.length<6){const c=getComputedStyle(e);o.push(e.tagName+'.'+e.className+' w'+Math.round(e.getBoundingClientRect().width)+' '+c.display+' '+c.overflowX);e=e.parentElement;}return o.join(' | ')}));console.log(JSON.stringify(await ap.page.evaluate(() => [...document.querySelectorAll('.drawer *')].filter(e => e.getBoundingClientRect().width > 362 && !e.closest('.notice,.pf-bar,.pp-wrap')).slice(0, 8).map(e => e.tagName + '.' + e.className + ' ' + Math.round(e.getBoundingClientRect().width)))));
  await ap.page.goto(S.base + '/#boats'); await ap.page.waitForSelector('#bt-addlog').catch(()=>{});
  if (await ap.page.locator('#bt-addlog').count()) { await ap.page.click('#bt-addlog'); await ap.page.waitForTimeout(600); await ap.page.screenshot({ path: out('logmodal') }); }
  console.log(ap.errs.join('\n')); await B.br.close(); S.server.close();
})().catch(e => { console.error(e); process.exit(1); });
