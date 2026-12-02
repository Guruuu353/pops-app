// Turn 11b: rangers save a manual patrol as a draft, continue it, submit it, and edit it while pending review
const { start, browser, login, setTime } = require('./harness');
(async () => {
 const S = await start(); const B = await browser(); let bad = 0;
 const check = (n, c, x) => { console.log((c ? 'PASS ' : 'FAIL ') + n + (c ? '' : ' :: ' + (x || ''))); if (!c) bad++; };
 const docs = async (c) => (await S.call('GET', '/docs', null, S.adminToken)).docs[c] || [];
 await S.call('POST', '/users', { name: 'Sara Ranger', email: 'sara@test.org', role: 'ranger', county: 'Lamu', subcounty: 'Lamu East', phone: '0712000111', title: 'Marine Ranger', temp_password: 'Start2026' }, S.adminToken);
 await S.call('PUT', '/docs/settings/patrolMode', { data: { id: 'patrolMode', __v: 'manual' } }, S.adminToken);
 const P = await B.open(S.base, { viewport: { width: 390, height: 780 }, serviceWorkers: 'block' }); const pp = P.page;
 await login(pp, S.base, 'sara@test.org', 'Start2026', 'Ranger2026pw');
 await pp.waitForSelector('#fa-manual'); await pp.click('#fa-manual'); await pp.waitForSelector('.mp-form');
 await pp.fill('#mr-a1','Kizingitini landing'); await pp.click('#mr-add-in'); await pp.fill('#mr-icd0','Half typed incident');
 await pp.click('#mr-draft'); await pp.waitForTimeout(1500);
 let ps = await docs('patrols');
 check('Draft saved with no required fields', ps.length === 1 && ps[0].status === 'Draft' && ps[0].manual && ps[0].draftForm, JSON.stringify(ps[0]||{}).slice(0,200));
 check('No incident record is created by a draft', (await docs('incidents')).length === 0);
 check('Draft shows under Drafts on the ranger home', await pp.isVisible('h3:has-text("Drafts")') && await pp.isVisible('.arow:has-text("PT-")'));
 await pp.click('.arow:has-text("PT-")'); await pp.waitForSelector('.mp-form');
 check('Continuing the draft restores what was typed', (await pp.inputValue('#mr-a1')) === 'Kizingitini landing' && (await pp.inputValue('#mr-icd0')) === 'Half typed incident');
 await pp.fill('#mr-l', 'Sara Ranger'); await setTime(pp, '#mr-t1', '07:00'); await pp.fill('#mr-icpn0-0', 'Samir Badi');
 await pp.click('#mr-draft'); await pp.waitForTimeout(1200);
 ps = await docs('patrols'); check('Saving the draft again updates the same record', ps.length === 1 && ps[0].leader === 'Sara Ranger' && ps[0].status === 'Draft');
 await pp.click('.arow:has-text("PT-")'); await pp.waitForSelector('.mp-form'); await pp.click('#mr-save'); await pp.waitForTimeout(2000);
 ps = await docs('patrols'); let inc = await docs('incidents');
 check('Submitting the draft completes the same patrol and makes the forms', ps.length === 1 && ps[0].status === 'Completed' && ps[0].review === 'Pending review' && ps[0].enc.length === 1 && inc.length === 1, JSON.stringify([ps.length, ps[0].status, (ps[0].enc||[]).length, inc.length]));
 check('Draft section is gone', !(await pp.isVisible('h3:has-text("Drafts")')));
 // edit after submit
 await pp.click('.arow:has-text("PT-")'); await pp.waitForSelector('#fa-edit-manual'); await pp.click('#fa-edit-manual'); await pp.waitForSelector('.mp-form');
 check('Edit opens the saved form', (await pp.inputValue('#mr-icpn0-0')) === 'Samir Badi');
 await pp.fill('#mr-icd0', 'Corrected description'); await pp.click('#mr-save'); await pp.waitForTimeout(2000);
 ps = await docs('patrols'); inc = await docs('incidents');
 check('Edited patrol is updated in place, incidents replaced not duplicated', ps.length === 1 && inc.length === 1 && inc[0].desc === 'Corrected description' && ps[0].enc[0].details === 'Corrected description', JSON.stringify([ps.length, inc.length, inc[0] && inc[0].desc]));
 // admin can open it as a form
 const A = await B.open(S.base, { viewport: { width: 1440, height: 900 }, serviceWorkers: 'block' }); const ap = A.page;
 await login(ap, S.base, 'admin@test.org', 'Admin2026pw'); await ap.goto(S.base + '/#patrols'); await ap.waitForSelector('table'); await ap.click('table >> text=' + ps[0].id);
 await ap.click('#p-editform'); await ap.waitForSelector('.mp-form'); check('Admin can edit it as a patrol form', (await ap.inputValue('#ma-icd0')) === 'Corrected description');
 await B.br.close(); S.server.close(); console.log(bad ? bad + ' FAILED' : 'ALL PASSED'); process.exit(bad ? 1 : 0);
})().catch(e => { console.error(e); process.exit(1); });
