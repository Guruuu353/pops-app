const { start, browser, login } = require('./harness');
(async()=>{const S=await start();const B=await browser();let bad=0;const ck=(n,v,x)=>{console.log(v?'PASS':'FAIL',n,v?'':x||'');if(!v)bad++;};
const put=(c,id,b)=>S.call('PUT','/docs/'+c+'/'+id,{data:b},S.adminToken);
const px='data:image/jpeg;base64,/9j/4AAQSkZJRgABAQEASABIAAD/2wBDAAMCAgMCAgMDAwMEAwMEBQgFBQQEBQoHBwYIDAoMDAsKCwsNDhIQDQ4RDgsLEBYQERMUFRUVDA8XGBYUGBIUFRT/2wBDAQMEBAUEBQkFBQkUDQsNFBQUFBQUFBQUFBQUFBQUFBQUFBQUFBQUFBQUFBQUFBQUFBQUFBQUFBQUFBQUFBQUFBT/wAARCAABAAEDASIAAhEBAxEB/8QAFQABAQAAAAAAAAAAAAAAAAAAAAf/xAAUEAEAAAAAAAAAAAAAAAAAAAAA/8QAFAEBAAAAAAAAAAAAAAAAAAAAAP/EABQRAQAAAAAAAAAAAAAAAAAAAAD/2gAMAwEAAhEDEQA/AL+AB//Z';
const tr=[];for(let i=0;i<30;i++)tr.push([-2.1+i*0.002,41.05+Math.sin(i/4)*0.01]);
await put('patrols','PAT-T21',{id:'PAT-T21',iso:'2026-12-10',date:'10 Dec 2026',start:'06:00',end:'10:00',leader:'User ranger',rangers:['User ranger'],bmu:'pate',status:'Completed',review:'Pending review',objective:'Surveillance',area:'Iweni LMMA',areas:['Iweni LMMA'],track:tr,photos:[{url:px,at:'06:10'}],
 enc:[{n:1,time:'07:00',name:'Ali Fisher',role:'Captain',id:'123',phone:'0700',gear:'Gillnet',gearId:'G1',qty:'2',ground:'Iweni',origin:'Pate',code:'1',action:'Advised or warned',details:'checked',seized:false,ev:[{url:px,at:'07:01'}],ll:[-2.09,41.05]}],
 incList:[{id:'INC-T21A',cat:'Illegal fishing',desc:'Net seen',time:'08:00',persons:[{name:'Juma Crew',role:'Crew',id:'',phone:''}],vessels:[],code:'1',gear:'Spear gun',ground:'Reef',origin:'Lamu',actionTaken:'Gear confiscated',photos:[{url:px,at:'08:01'}],ll:[-2.07,41.06]}],prep:{name:'User ranger',desig:'Marine Ranger'},obsList:[{id:'ob1',type:'Marine wildlife',notes:'Turtle seen near reef',time:'07:30',ll:[-2.085,41.055]}],events:[{t:'2026-12-10T06:00:00',k:'start',n:'Started',ll:tr[0]},{t:'2026-12-10T07:30:00',k:'obs',n:'Marine wildlife',ll:[-2.085,41.055]},{t:'2026-12-10T08:30:00',k:'pause',n:'Patrol paused',ll:[-2.07,41.05]},{t:'2026-12-10T08:40:00',k:'resume',n:'Patrol resumed',ll:[-2.07,41.05]}]});
await put('incidents','INC-T21A',{id:'INC-T21A',iso:'2026-12-10',date:'10 Dec 2026',time:'08:00',cat:'Illegal fishing',ranger:'User ranger',patrol:'PAT-T21',desc:'Net seen',personsList:[{name:'Juma Crew',role:'Crew',id:'',phone:''}],vesselsList:[],code:'1',gear:'Spear gun',ground:'Reef',origin:'Lamu',actionTaken:'Gear confiscated',action:'Gear confiscated',photos:[{url:px,at:'08:01'}],persons:'Juma Crew',stage:0,ref:'None',loc:'sensitive'});
const R=await B.open(S.base,{viewport:{width:1280,height:900},serviceWorkers:'block'});const p=R.page;await p.addInitScript(()=>{const o=URL.createObjectURL;window.__blobs=[];URL.createObjectURL=b=>{window.__blobs.push(b);return o.call(URL,b);};});
const errs=[];p.on('pageerror',e=>errs.push(e.message));
await login(p,S.base,'admin@test.org','Admin2026pw');
await p.goto(S.base+'/#patrols');await p.waitForTimeout(1500);
await p.locator('text=PAT-T21').first().click();await p.waitForTimeout(800);
await p.locator('button:has-text("Checks, incidents and observations")').click();await p.waitForTimeout(500);
ck('records list shows a check',(await p.locator('.prec.check').count())===1);
ck('records list shows an incident',(await p.locator('.prec.incident').count())===1);
ck('observation listed',(await p.locator('.prec.obs').count())===1&&/Turtle seen/.test(await p.locator('.prec.obs').innerText()));ck('thumbs shown',(await p.locator('.pr-th img').count())>=2);
ck('open incident button',(await p.locator('button:has-text("Open incident")').count())===1);
await p.locator('button:has-text("Forms (")').click();await p.waitForTimeout(500);
ck('form 1A has FC tag',(await p.locator('.srctag.check').count())>=1);
ck('form 1A has INC tag',(await p.locator('.srctag.incident').count())>=1);
ck('role shown',(await p.locator('.rolenote:has-text("Captain")').count())>=1);
await p.locator('button:has-text("Patrol report")').click();await p.waitForTimeout(300);
ck('report source column',(await p.locator('th:has-text("Source")').count())>=1);
await p.locator('button:has-text("Images (")').click();await p.waitForTimeout(500);
ck('images form has 3 figures',(await p.locator('.paper[data-doc=images] figure').count())===3, await p.locator('.paper[data-doc=images] figure').count());
ck('route svg',(await p.locator('.routesvg').count())===1);
await p.screenshot({path:'/tmp/shots/t21.png'});
await p.evaluate(()=>{window.__blobs=[];});
await p.click('#p-pdf');await p.waitForTimeout(2500);
const b64=await p.evaluate(async()=>{const b=window.__blobs.find(x=>x.type==='application/pdf');if(!b)return null;const ab=new Uint8Array(await b.arrayBuffer());let s='';for(let i=0;i<ab.length;i++)s+=String.fromCharCode(ab[i]);return btoa(s);});
ck('full pdf built',!!b64);
if(b64){require('fs').writeFileSync('/tmp/shots/t21.pdf',Buffer.from(b64,'base64'));const t=require('child_process').execSync('pdftotext -layout /tmp/shots/t21.pdf -').toString();
 ck('pdf has route section',/Patrol route/.test(t));ck('pdf has detail section',/Fisher checks and incidents in detail/.test(t));ck('pdf has figures',/Fig\. 3/.test(t),t.slice(0,200));ck('pdf has source col',/INC INC-T21A/.test(t));ck('pdf has role',/Captain/.test(t));
 const n=require('child_process').execSync('pdfimages -list /tmp/shots/t21.pdf | tail -n +3 | wc -l').toString().trim();ck('pdf embeds 3 images',+n>=3,n);ck('pdf has observation',/Turtle seen/.test(t));}
ck('no page errors',errs.length===0,errs.join('|'));
await B.br.close();S.server.close();process.exit(bad?1:0);})().catch(e=>{console.error(e.message);process.exit(1);});
