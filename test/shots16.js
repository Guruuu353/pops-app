const { start, browser, login, setTime } = require('./harness');
(async () => {
  const S = await start(); const B = await browser(); const out = (n) => '/tmp/claude-0/s16-' + n + '.png';
  await S.call('PUT', '/docs/patrols/PT-X1', { data: { id: 'PT-X1', iso: '2026-12-01', date: '1 Dec 2026', leader: 'User ranger', rangers: ['User ranger'], status: 'Completed', boat: 'Legs Boat', start: '06:00', end: '12:00', objective: 'Surveillance', areas: ['Iweni LMMA'], boatLegs: [{ from: 'Pate', to: 'Nguru', dep: '06:30', arr: '08:00', note: '' }, { from: 'Nguru', to: 'Pate', dep: '10:00', arr: '11:30', note: '' }] } }, S.adminToken);
  const ap = await B.open(S.base, { viewport: { width: 1200, height: 900 }, colorScheme: 'dark' });
  await login(ap.page, S.base, 'admin@test.org', 'Admin2026pw');
  await ap.page.goto(S.base + '/#boats'); await ap.page.waitForSelector('button:has-text("Add boat")'); await ap.page.click('button:has-text("Add boat")'); await ap.page.fill('#abn', 'Legs Boat'); await ap.page.fill('#abh1', '10'); await ap.page.click('.modal button:has-text("Add boat")'); await ap.page.waitForSelector('#bt-addlog'); await ap.page.click('#bt-addlog'); await ap.page.waitForTimeout(600); await ap.page.screenshot({ path: out('logmodal') });
  await ap.page.keyboard.press('Escape'); await ap.page.click('#bt-logcfg').catch(()=>{}); await ap.page.waitForTimeout(500); await ap.page.screenshot({ path: out('cfg') });
  await ap.page.keyboard.press('Escape');
  await ap.page.goto(S.base + '/#patrols'); await ap.page.waitForSelector('.tbl tbody tr'); await ap.page.click('.tbl tbody tr'); await ap.page.click('button:has-text("Forms")'); await ap.page.waitForTimeout(900); await ap.page.screenshot({ path: out('forms') });
  await ap.page.click('button:has-text("Print or save as PDF")').catch(()=>{}); await ap.page.waitForTimeout(800); await ap.page.screenshot({ path: out('pdfprev') });
  console.log(ap.errs.join('\n')); await B.br.close(); S.server.close();
})().catch(e => { console.error(e); process.exit(1); });
