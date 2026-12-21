const { start, browser, login } = require('./harness');
(async()=>{const S=await start();const B=await browser();let bad=0;const ck=(n,v,x)=>{console.log(v?'PASS':'FAIL',n,v?'':x||'');if(!v)bad++;};
const today=new Date();const iso=today.getFullYear()+'-'+String(today.getMonth()+1).padStart(2,'0')+'-'+String(today.getDate()).padStart(2,'0');
const tr=[];for(let i=0;i<40;i++)tr.push([-2.1+i*0.002,41.05+Math.sin(i/4)*0.01,i===20?2:0,i*30]);
const t0=Date.now()-3*3600e3;
await S.call('PUT','/docs/patrols/PAT-R1',{data:{id:'PAT-R1',iso,date:'today',start:'06:00',end:'07:30',leader:'Ranger A',rangers:['Ranger A'],bmu:'pate',status:'Completed',review:'Pending review',track:tr,km:5,secs:1200,events:[{t:new Date(t0).toISOString(),k:'start',n:'Started'},{t:new Date(t0+600e3).toISOString(),k:'pause',n:'Paused'},{t:new Date(t0+900e3).toISOString(),k:'resume',n:'Resumed'},{t:new Date(t0+1200e3).toISOString(),k:'stop',n:'Patrol stopped'}],incList:[],enc:[],obsList:[]}},S.adminToken);
const R=await B.open(S.base,{viewport:{width:1280,height:900},serviceWorkers:'block'});const p=R.page;const errs=[];p.on('pageerror',e=>errs.push(e.message));
await login(p,S.base,'admin@test.org','Admin2026pw');
await p.goto(S.base+'/#live-map');await p.waitForTimeout(2000);
ck('weekly label',(await p.locator('#wk-label').count())===1);
ck('week label says This week',/This week/.test(await p.locator('#wk-label').innerText()));
const rb=p.locator('button:has-text("Replay")');ck('replay button',(await rb.count())>=1);
if(await rb.count()){await rb.first().click();await p.waitForTimeout(800);ck('route player',(await p.locator('#rp-play').count())===1);await p.click('#rp-play');await p.waitForTimeout(800);ck('seek moves',+(await p.locator('#rp-seek').inputValue())>0);}
const del=p.locator('button:text-is("Delete")');ck('delete route button',(await del.count())>=1);
if(await del.count()){await del.first().click();await p.waitForTimeout(500);console.log(await p.locator('.modal,.mdl,[role=dialog]').count());ck('confirm dialog opens',(await p.locator('#ask-yes').count())===1);await p.screenshot({path:"/tmp/shots/ask.png"});await p.click("#ask-no");await p.waitForTimeout(300);ck('cancel keeps route',(await S.call('GET','/docs',null,S.adminToken)).docs.patrols.some(x=>x.id==='PAT-R1'&&(x.data||x).track&&((x.data||x).track.length>0)));}
await p.goto(S.base+'/#patrols');await p.waitForTimeout(1200);await p.locator('text=PAT-R1').first().click();await p.waitForTimeout(800);
ck('replay map in details',(await p.locator('#rp-play').count())===1);
await p.locator('button:has-text("Timeline")').first().click().catch(()=>{});await p.waitForTimeout(500);ck('timeline summary',(await p.locator('.tsum').count())===1);
ck('no page errors',errs.length===0,errs.join('|'));
await B.br.close();S.server.close();process.exit(bad?1:0);})().catch(e=>{console.error(e.message);process.exit(1);});
