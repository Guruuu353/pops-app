// Turn 12: vessels caught on incidents (live, manual, admin form), generated forms, search, ranger map, admin edits every user detail
const { start, browser, login, setTime } = require('./harness');
(async () => {
  const S = await start(); const B = await browser(); let bad = 0;
  const check = (n, c, x) => { console.log((c ? 'PASS ' : 'FAIL ') + n + (c ? '' : ' :: ' + (x || ''))); if (!c) bad++; };
  const docs = async (coll) => (await S.call('GET', '/docs', null, S.adminToken)).docs[coll] || [];
  await S.call('POST', '/users', { name: 'Amina Ranger', email: 'amina@test.org', role: 'ranger', county: 'Lamu', subcounty: 'Lamu East', phone: '0712000222', title: 'Marine Ranger', temp_password: 'Start2026' }, S.adminToken);
  const errs = [];

  // ---------------- ranger, live patrol: incident with vessels ----------------
  const R = await B.open(S.base, { viewport: { width: 390, height: 844 }, permissions: ['geolocation'], geolocation: { latitude: -2.2, longitude: 41.0, accuracy: 10 } }); const rp = R.page;
  await login(rp, S.base, 'amina@test.org', 'Start2026', 'Ranger2026pw');
  await rp.click('button:has-text("Start a new patrol")'); await rp.click('button:has-text("Start patrol")'); await rp.waitForSelector('text=Fisher check');
  await rp.click('button.warn:has-text("Incident")'); await rp.waitForSelector('#fi-addv');
  const order = await rp.evaluate(() => { const t = document.body.innerText.toLowerCase(); return [t.indexOf('vessels caught'), t.indexOf('persons involved')]; });
  check('live incident form: Vessels caught comes before Persons involved', order[0] > 0 && order[1] > order[0], JSON.stringify(order));
  await rp.fill('#fi-d', 'Dhow fishing inside the no-take zone');
  await rp.click('#fi-addv'); await rp.fill('[aria-label="Vessel 1 name"]', 'MV Bahati'); await rp.fill('[aria-label="Vessel 1 ID"]', 'LU-123');
  await rp.click('#fi-addv'); await rp.fill('[aria-label="Vessel 2 name"]', 'Pumzika'); await rp.fill('[aria-label="Vessel 2 ID"]', 'MSA-77');
  await rp.fill('[aria-label="Person 1 name"]', 'Hamisi Ali'); await rp.fill('[aria-label="Person 1 ID"]', '31245678');
  await rp.click('.bgrid button.warn:has-text("Save")'); await rp.waitForTimeout(800);
  check('incident list on the patrol screen shows the vessel names', (await rp.textContent('body')).includes('MV Bahati'));
  // vessel-only incident (persons not identified) must be allowed
  await rp.click('button.warn:has-text("Incident")'); await rp.fill('#fi-d', 'Abandoned canoe'); await rp.click('#fi-addv'); await rp.fill('[aria-label="Vessel 1 name"]', 'Mtumbwi'); await rp.fill('[aria-label="Vessel 1 ID"]', 'NR-9');
  check('Save is allowed with a vessel and no named person', await rp.isEnabled('.bgrid button.warn:has-text("Save")'));
  await rp.click('.bgrid button.warn:has-text("Save")'); await rp.waitForTimeout(800);
  await rp.click('button:has-text("Complete patrol")'); await rp.click('button:has-text("Save as draft")'); await rp.waitForTimeout(1200);
  await rp.click('.fa-nav button:has-text("Records")'); await rp.click('.arow.tap'); await rp.waitForSelector('text=Complete patrol'); await rp.click('button:has-text("Submit")'); await rp.waitForTimeout(1800);
  const inc = await docs('incidents'); const i1 = inc.find((x) => /Dhow/.test(x.desc)) || {}; const i2 = inc.find((x) => /canoe/.test(x.desc)) || {};
  check('submitted incident keeps both vessels (name and ID) and the person', (i1.vesselsList || []).length === 2 && i1.vesselsList[0].id === 'LU-123' && i1.vesselsList[1].name === 'Pumzika' && (i1.personsList || [])[0].id === '31245678', JSON.stringify(i1).slice(0, 400));
  check('vessel-only incident saved', (i2.vesselsList || []).length === 1 && i2.vesselsList[0].name === 'Mtumbwi', JSON.stringify(i2).slice(0, 300));
  // generated forms
  await rp.click('.fa-nav button:has-text("Records")'); await rp.click('.arow.tap'); await rp.waitForSelector('.paper');
  let body = await rp.textContent('.paper');
  check('Form 1A (ranger) lists the vessels caught with their IDs', body.includes('MV Bahati (LU-123)') && body.includes('Pumzika (MSA-77)') && body.includes('Mtumbwi (NR-9)'), body.slice(0, 600));
  check('Form 1A column heading for vessels', body.includes('Vessel caught'));
  await rp.click('[role=tab]:has-text("Patrol report")'); await rp.waitForSelector('#rep-vessels');
  const rep = await rp.textContent('#rep-vessels');
  check('Patrol report has the Vessels caught table', rep.includes('MV Bahati') && rep.includes('LU-123') && rep.includes('Hamisi Ali') && rep.includes('Mtumbwi'), rep);

  // ---------------- ranger search tab ----------------
  await rp.click('.fa-nav button:has-text("Search")'); await rp.waitForSelector('#fs-q');
  await rp.fill('#fs-q', 'LU-123'); await rp.waitForTimeout(200);
  let st = await rp.textContent('.fa-body');
  check('ranger search by vessel ID finds the incident and the patrol', /INC-/.test(st) && /PAT|P-|2026/.test(st) && st.includes('MV Bahati'), st.slice(0, 400));
  await rp.fill('#fs-q', 'hamisi 3124'); await rp.waitForTimeout(200);
  st = await rp.textContent('.fa-body'); check('ranger search by person name plus ID digits', st.includes('Hamisi Ali'), st.slice(0, 300));
  await rp.fill('#fs-q', 'zzzz'); await rp.waitForTimeout(150); check('no match message', (await rp.textContent('.fa-body')).includes('Nothing matches'));
  // ---------------- ranger map: patrols and incidents ----------------
  await rp.click('.fa-nav button:has-text("Map")'); await rp.waitForSelector('.fa-mapbar'); await rp.waitForTimeout(600);
  const bar = await rp.textContent('.fa-mapbar');
  check('ranger map offers Patrols and Incidents toggles with counts', /Patrols \(\d+\)/.test(bar) && /Incidents \(2\)/.test(bar), bar);
  await rp.click('.fa-mapbar button:has-text("Incidents")'); await rp.waitForTimeout(200);
  check('Incidents toggle can be switched off', /Incidents \(2\)/.test(await rp.textContent('.fa-mapbar')) && !(await rp.locator('.fa-mapbar button.fchip:has-text("Incidents")').getAttribute('class')).includes(' on'));

  // ---------------- ranger, manual form: vessels on incidents ----------------
  const R2 = await B.open(S.base, { viewport: { width: 390, height: 844 } }); const mp = R2.page;
  await S.call('POST', '/users', { name: 'Neema Manual', email: 'neema@test.org', role: 'ranger', county: 'Lamu', subcounty: 'Lamu East', phone: '0712000333', title: 'Marine Ranger', temp_password: 'Start2026' }, S.adminToken);
  // switch the system to manual mode through the admin first
  const A = await B.open(S.base, { viewport: { width: 1440, height: 900 } }); const ap = A.page;
  await login(ap, S.base, 'admin@test.org', 'Admin2026pw');
  await ap.goto(S.base + '/#patrols'); await ap.waitForSelector('text=Patrols & Field Activities'); await ap.click('#mode-manual'); await ap.waitForTimeout(1200);
  await login(mp, S.base, 'neema@test.org', 'Start2026', 'Ranger2026pw');
  await mp.click('#fa-manual'); await mp.waitForSelector('.mp-form');
  await setTime(mp, '#mr-t1', '06:30'); await setTime(mp, '#mr-t2', '10:00');
  await mp.click('#mr-add-in'); await mp.waitForSelector('#mr-icd0');
  await mp.fill('#mr-icd0', 'Boat without lights'); await mp.click('#mr-icv0-add'); await mp.fill('[aria-label="Vessel 1 name"]', 'Safari II'); await mp.fill('[aria-label="Vessel 1 ID"]', 'KLM-5');
  await mp.fill('[aria-label="Person 1 name"]', 'Juma Mzee');
  await mp.click('#mr-save'); await mp.waitForTimeout(1800);
  const pats = await docs('patrols'); const mpat = pats.find((p) => p.manual && p.leader === 'Neema Manual') || {};
  check('manual (ranger) patrol: incident vessels saved in the patrol and on Form 1A rows', ((mpat.incList || [])[0] || {}).vessels && mpat.incList[0].vessels[0].id === 'KLM-5' && (mpat.enc || []).some((e) => e.vessel === 'Safari II (KLM-5)'), JSON.stringify(mpat.incList || []).slice(0, 300) + JSON.stringify(mpat.enc || []).slice(0, 300));
  const minc = (await docs('incidents')).find((x) => /lights/.test(x.desc)) || {};
  check('manual (ranger) incident record has vesselsList', (minc.vesselsList || []).length === 1 && minc.vesselsList[0].name === 'Safari II', JSON.stringify(minc).slice(0, 300));

  // ---------------- admin: incidents page, report form, search, manual form ----------------
  await ap.goto(S.base + '/#incidents'); await ap.waitForSelector('#inc-q'); await ap.waitForFunction(() => document.querySelectorAll('table.tbl tbody tr').length >= 3, null, { timeout: 8000 }).catch(() => {});
  let rows = await ap.locator('table.tbl tbody tr').count();
  await ap.fill('#inc-q', 'LU-123'); await ap.waitForTimeout(200);
  check('Incidents list: search by vessel ID narrows the list', (await ap.locator('table.tbl tbody tr').count()) === 1 && rows >= 3, rows + '');
  check('Incidents list has a Vessels caught column', (await ap.textContent('table.tbl')).includes('MV Bahati (LU-123)'));
  await ap.click('table.tbl tbody tr'); await ap.waitForTimeout(300);
  check('incident detail shows Vessels caught', (await ap.textContent('body')).includes('Vessels caught (not the patrol vessel)'));
  await ap.keyboard.press('Escape'); await ap.fill('#inc-q', '');
  await ap.click('button:has-text("Report incident")'); await ap.waitForSelector('#ivsadd');
  const o2 = await ap.evaluate(() => { const t = document.querySelector('.modal').innerText.toLowerCase(); return [t.indexOf('vessels caught'), t.indexOf('persons not identified')]; });
  check('admin report form: vessels come before persons', o2[0] > 0 && o2[1] > o2[0], JSON.stringify(o2));
  await ap.fill('#id5', 'Unlicensed boat checked'); await ap.click('#ivsadd'); await ap.fill('[aria-label="Vessel 1 name"]', 'Nyota'); await ap.fill('[aria-label="Vessel 1 ID"]', 'LAM-808'); await ap.click('.modal #id6 >> nth=0').catch(() => {});
  await ap.click('#inc-save'); await ap.waitForTimeout(1500);
  const ai = (await docs('incidents')).find((x) => /Unlicensed/.test(x.desc)) || {};
  check('admin report: vessel saved even with no person (vessel only)', (ai.vesselsList || []).length === 1 && ai.vesselsList[0].id === 'LAM-808', JSON.stringify(ai).slice(0, 300) + ' ' + (await ap.textContent('.toasts')));
  // edit incident adds a second vessel
  await ap.fill('#inc-q', 'Nyota'); await ap.waitForTimeout(200); await ap.click('table.tbl tbody tr'); await ap.click('#i-edit'); await ap.waitForSelector('#ie-vadd');
  await ap.click('#ie-vadd'); await ap.fill('[aria-label="Vessel 2 name"]', 'Jahazi'); await ap.fill('[aria-label="Vessel 2 ID"]', 'LAM-1'); await ap.click('.modal button:has-text("Save")'); await ap.waitForTimeout(1500);
  const ai2 = (await docs('incidents')).find((x) => /Unlicensed/.test(x.desc)) || {};
  check('incident edit can add a vessel', (ai2.vesselsList || []).length === 2 && ai2.vesselsList[1].name === 'Jahazi', JSON.stringify(ai2.vesselsList));
  // admin search module
  await ap.goto(S.base + '/#search'); await ap.waitForSelector('#gs-q');
  await ap.fill('#gs-q', 'LU-123'); await ap.waitForTimeout(250);
  let sb = await ap.textContent('.card'); check('admin search by vessel ID: incident, patrol and the vessel itself', /Incidents \(1\)/.test(sb) && /Patrols \(1\)/.test(sb) && /Vessels caught \(1\)/.test(sb), sb.slice(0, 500));
  await ap.fill('#gs-q', 'hamisi 31245'); await ap.waitForTimeout(250); sb = await ap.textContent('.card'); check('admin search by person name and ID', /People involved \(1\)/.test(sb), sb.slice(0, 300));
  await ap.fill('#gs-q', 'amina'); await ap.waitForTimeout(250); sb = await ap.textContent('.card'); check('admin search finds staff by name', /Staff & users \(1\)/.test(sb) && sb.includes('Amina Ranger') && /Patrols \(\d+\)/.test(sb), sb.slice(0, 400));
  await ap.fill('#gs-q', '0712000222'); await ap.waitForTimeout(250); sb = await ap.textContent('.card'); check('admin search finds staff by phone', sb.includes('Amina Ranger'), sb.slice(0, 200));
  await ap.fill('#gs-q', 'bahati'); await ap.waitForTimeout(250); await ap.click('.sgroup:has(h3:has-text("Incidents")) .sritem'); await ap.waitForTimeout(500);
  check('tapping an incident result opens it in Events & Incidents', /#incidents/.test(ap.url()) && (await ap.textContent('body')).includes('MV Bahati'));

  // ---------------- admin: edit every user detail ----------------
  await ap.goto(S.base + '/#staff'); await ap.waitForSelector('table.tbl tbody tr');
  await ap.click('table.tbl tbody tr:has-text("Amina Ranger")'); await ap.waitForSelector('#user-edit');
  check('user edit offers name, email, phone, title, role, county, sub-county, BMU, emergency contact', (await ap.locator('#user-edit input, #user-edit select').count()) >= 10);
  await ap.fill('#en', 'Amina Hassan'); await ap.fill('#ee', 'amina.hassan@test.org'); await ap.fill('#eph', '0799111222'); await ap.fill('#eti', 'Senior Ranger'); await ap.fill('#es', 'Lamu West'); await ap.fill('#een', 'Said Hassan'); await ap.fill('#eep', '0711000999');
  await ap.click('#user-save'); await ap.waitForTimeout(1800);
  const u = (await S.call('GET', '/users', null, S.adminToken)).users.find((x) => x.id && x.email === 'amina.hassan@test.org') || {};
  check('server holds the new name, email, phone, title, sub-county and emergency contact', u.name === 'Amina Hassan' && u.phone === '0799111222' && u.title === 'Senior Ranger' && u.subcounty === 'Lamu West' && u.emergency_name === 'Said Hassan' && u.emergency_phone === '0711000999', JSON.stringify(u));
  const pAfter = (await docs('patrols')).find((p) => (p.rangers || []).includes('Amina Hassan') || p.leader === 'Amina Hassan');
  check('renaming a user carries the new name into their patrols and incidents', !!pAfter && (await docs('incidents')).some((x) => x.ranger === 'Amina Hassan'), JSON.stringify((await docs('patrols')).map((p) => p.leader)));
  await ap.click('table.tbl tbody tr:has-text("Amina Hassan")').catch(() => {}); await ap.waitForSelector('#user-edit');
  await ap.fill('#ee', 'neema@test.org'); await ap.click('#user-save'); await ap.waitForTimeout(800);
  check('an email already used by another user is refused', (await ap.textContent('.toasts')).includes('already'), await ap.textContent('.toasts'));
  const l = await S.call('POST', '/login', { email: 'amina.hassan@test.org', password: 'Ranger2026pw' }); check('the user signs in with the new email', !!l.token, JSON.stringify(l));

  // ---------------- admin manual form ----------------
  await ap.goto(S.base + '/#patrols'); await ap.waitForSelector('#p-manual'); await ap.click('#p-manual'); await ap.waitForSelector('.mp-form');
  await ap.fill('#ma-l', 'Neema Manual'); await setTime(ap, '#ma-t1', '07:00'); await setTime(ap, '#ma-t2', '09:00');
  await ap.click('#ma-add-in'); await ap.waitForSelector('#ma-icd0'); await ap.fill('#ma-icd0', 'Net found on a canoe'); await ap.click('#ma-icv0-add'); await ap.fill('[aria-label="Vessel 1 name"]', 'Kisima'); await ap.fill('[aria-label="Vessel 1 ID"]', 'KS-2');
  await ap.click('#ma-save'); await ap.waitForTimeout(1800);
  const mp2 = (await docs('patrols')).filter((p) => p.manual && /Kisima/.test(JSON.stringify(p.enc || [])));
  check('manual (admin) form: vessels flow into Form 1A rows', mp2.length === 1, (await ap.textContent('.toasts')));
  await ap.fill('input[aria-label="Search patrols"]', 'Kisima'); await ap.waitForTimeout(250);
  check('Patrols list search finds a patrol by a vessel caught on it', (await ap.locator('table.tbl tbody tr').count()) === 1);
  if (!(await ap.isVisible('button:has-text("Forms")'))) await ap.click('table.tbl tbody tr'); await ap.click('button:has-text("Forms")'); await ap.waitForSelector('.paper');
  check('admin view of Form 1A shows the vessel', (await ap.textContent('.paper')).includes('Kisima (KS-2)'));
  await ap.click('[role=tab]:has-text("Patrol report")'); await ap.waitForSelector('#rep-vessels'); check('admin view of the patrol report shows the Vessels caught table', (await ap.textContent('#rep-vessels')).includes('KS-2'));

  // ---------------- phone layout: sticky top bar with the page name, lists scroll inside ----------------
  const M = await B.open(S.base, { viewport: { width: 390, height: 844 }, hasTouch: true, isMobile: true }); const mb = M.page;
  await login(mb, S.base, 'admin@test.org', 'Admin2026pw'); await mb.goto(S.base + '/#incidents'); await mb.waitForSelector('.toptitle');
  await mb.evaluate(() => window.scrollTo(0, 400)); await mb.waitForTimeout(300);
  const tb = await mb.evaluate(() => ({ top: document.querySelector('.top').getBoundingClientRect().top, t: document.querySelector('.toptitle').textContent }));
  check('phone: top bar stays at the top after scrolling and names the page', tb.top === 0 && /Incidents/.test(tb.t), JSON.stringify(tb));
  check('phone: incident list scrolls inside its card', await mb.evaluate(() => { const t = document.querySelector('.tscroll'); return getComputedStyle(t).overflowY === 'auto'; }));
  check('manifest allows rotation', !/portrait/.test(await (await fetch(S.base + '/manifest.webmanifest')).text()));
  const tb2 = await B.open(S.base, { viewport: { width: 1000, height: 700 } }); await login(tb2.page, S.base, 'admin@test.org', 'Admin2026pw');
  await tb2.page.click('.top .menu'); await tb2.page.waitForTimeout(300);
  check('tablet: page keeps its full width behind the open menu', (await tb2.page.evaluate(() => document.querySelector('.main').getBoundingClientRect().width)) > 600);
  check('tablet: menu opens full with labels', await tb2.page.isVisible('.side.open .nitem span >> nth=0'));
  const all = [...A.errs, ...R.errs, ...R2.errs].filter((e) => !/eolocation/.test(e));
  check('no page errors', all.length === 0, all.join(' | ').slice(0, 600));
  console.log(bad ? 'FAILED ' + bad : 'ALL TURN 12 OK'); process.exit(bad ? 1 : 0);
})().catch((e) => { console.error(e); process.exit(2); });
