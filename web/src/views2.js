/* ============ views part 2: conservation, organisation, income, admin. All data comes from the server. ============ */
const newId=p=>p+'-'+new Date().getFullYear()+'-'+Math.random().toString(36).slice(2,6).toUpperCase();
const isoToday=()=>LOOK.today||new Date().toISOString().slice(0,10);
const MONI={Jan:0,Feb:1,Mar:2,Apr:3,May:4,Jun:5,Jul:6,Aug:7,Sep:8,Oct:9,Nov:10,Dec:11};
const patrolIso=p=>{if(p.iso)return p.iso;const m=/^(\d{1,2}) (\w{3}) (\d{4})$/.exec(p.date||'');return m&&MONI[m[2]]!==undefined?m[3]+'-'+pad(MONI[m[2]]+1)+'-'+pad(+m[1]):'';};
const inRing=(lat,lon,ring)=>{let c=false;for(let i=0,j=ring.length-1;i<ring.length;j=i++){const a=ring[i],b=ring[j];if((a[0]>lat)!==(b[0]>lat)&&lon<(b[1]-a[1])*(lat-a[0])/(b[0]-a[0])+a[1])c=!c;}return c;};
/* a day counts as a visit when a submitted patrol went inside the LMMA (stated by the ranger, or its GPS track crosses the LMMA outline) */
/* Inside or outside the LMMA is decided by the recorded coordinates whenever there are any (the live position, then the track). The typed area name or the old tick-box is only used for records that have no coordinates, such as paper imports. */
const patrolPts=p=>{const a=(p.track||[]).slice();if(p.manualLL&&p.manualLL.length>1)a.push([p.manualLL[0],p.manualLL[1]]);if(p.now&&p.now.lat!=null)a.push([p.now.lat,p.now.lon]);return a;};
const patrolInLmma=p=>{const pts=patrolPts(p);const z=ZONE_SHAPES.filter(s=>s.kind==='lmma');if(pts.length&&z.length)return pts.some(t=>z.some(s=>inRing(t[0],t[1],s.ll)));if(p.imported&&typeof p.inLmma==='boolean')return p.inLmma;return p.inLmma===true||/iweni|lmma/i.test(p.area||'');};
/* where a patrol is right now: from the live position if it has one */
const patrolNow=p=>{const pts=patrolPts(p);if(!pts.length)return null;const l=pts[pts.length-1];const z=zoneAt(l[0],l[1]);return {lat:l[0],lon:l[1],in:!!z,zone:z?z.name:'Outside the Iweni LMMA'};};
const DONE_P=['Completed','Active','Paused','Submitted','Pending Sync'];
const complianceOf=(patrols,settings,span=30)=>{
 const today=isoToday();const start=settings.lmmaStart||'';const cut=+(settings.lmmaCutoff||20);const req=settings.lmmaDaily!==false;
 const first=patrols.map(patrolIso).filter(Boolean).sort()[0]||today;const from0=start||first;
 const end=Date.parse(today+'T00:00:00Z');const days=[];
 for(let i=span-1;i>=0;i--){const d=new Date(end-i*864e5).toISOString().slice(0,10);days.push({date:d,n:0,rangers:[],visited:false});}
 const byDay={};days.forEach(d=>byDay[d.date]=d);
 patrols.forEach(p=>{const d=byDay[patrolIso(p)];if(!d||!DONE_P.includes(p.status))return;d.n++;(p.rangers||[]).forEach(r=>{if(!d.rangers.includes(r))d.rangers.push(r);});if(patrolInLmma(p))d.visited=true;});
 const nowH=new Date().getHours();
 days.forEach(d=>{d.status=!req?'not required':d.visited?'visited':d.date<from0?'not tracked':(d.date<today||nowH>=cut)?'missed':'pending';});
 const due=days.filter(d=>d.status==='visited'||d.status==='missed').length,done=days.filter(d=>d.status==='visited').length;
 let streak=0;for(let i=days.length-1;i>=0;i--){if(days[i].status==='visited')streak++;else if(days[i].status==='pending')continue;else break;}
 return {days,due,done,rate:due?Math.round(done/due*100):null,streak,missed:days.filter(d=>d.status==='missed').map(d=>d.date),today:days[days.length-1],from0};
};
const CSTAT={visited:'good',missed:'crit',pending:'warn','not tracked':'neutral','not required':'neutral'};
const ComplianceCard=({compact})=>{
 const {patrols,settings,go,role}=useApp();const [span,setSpan]=useState(30);const c=complianceOf(patrols,settings,span);const t=c.today;
 return html`<${Card} title="Daily LMMA visit" sub="Rangers must be inside the Iweni LMMA every day" right=${html`<${Chip} t=${t.status==='visited'?'Visited today':t.status==='pending'?'Visit due today':t.status==='missed'?'Missed today':'Not required'} tone=${CSTAT[t.status]}/>`}>
  <div className="kpis small"><${Kpi} label=${"Visited, last "+span+" days"} value=${c.done+' of '+c.due} note=${c.rate===null?'no days counted yet':c.rate+'% of counted days'} tone=${c.rate===null?'':c.rate>=90?'good':c.rate>=70?'warn':'crit'}/><${Kpi} label="Current streak" value=${c.streak+' day'+(c.streak===1?'':'s')}/><${Kpi} label="Missed days" value=${String(c.missed.length)} tone=${c.missed.length?'crit':'good'}/></div>
  <div className=${"cgrid"+(span>60?" long":"")} role="img" aria-label=${"Last "+span+" days of LMMA visits"}>${c.days.map(d=>html`<span key=${d.date} className=${'cd '+CSTAT[d.status]} title=${d.date+': '+d.status+(d.rangers.length?' ('+d.rangers.join(', ')+')':'')}>${span>60?'':+d.date.slice(8)}</span>`)}</div>
  ${!compact&&html`<div className="seg" style=${{marginBottom:8}}>${[30,90,365,730].map(n=>html`<button key=${n} type="button" className=${'segb '+(span===n?'on':'')} onClick=${()=>setSpan(n)}>${n===30?'30 days':n===90?'3 months':n===365?'1 year':'2 years'}</button>`)}</div>`}
  <p className="muted small">Green: visited. Red: missed. Amber: still possible today. Grey: before tracking began or not required.</p>
  ${!compact&&c.missed.length>0&&html`<p className="small"><b>Missed:</b> ${c.missed.slice(-10).join(', ')}</p>`}
  ${compact&&html`<${Btn} kind="ghost small" onClick=${()=>go('iweni-lmma')}>Open LMMA compliance</${Btn}>`}</${Card}>`;
};

/* ---------- zone files: GeoJSON, KML or a list of longitude,latitude points ---------- */
const ringsFromText=(txt,name)=>{
 const out=[];const t=txt.trim();
 if(t[0]==='{'){const j=JSON.parse(t);const fs=j.type==='FeatureCollection'?j.features:j.type==='Feature'?[j]:[{type:'Feature',properties:{},geometry:j}];
  fs.forEach((f,i)=>{if(f.geometry&&['Polygon','MultiPolygon'].includes(f.geometry.type))out.push({name:(f.properties&&(f.properties.name||f.properties.Name))||name+(fs.length>1?' '+(i+1):''),feature:{type:'Feature',properties:f.properties||{},geometry:f.geometry}});});return out;}
 if(t[0]==='<'){const d=new DOMParser().parseFromString(t,'text/xml');[...d.getElementsByTagName('Placemark')].forEach((pm,i)=>{const nm=(pm.getElementsByTagName('name')[0]||{}).textContent||name+' '+(i+1);[...pm.getElementsByTagName('Polygon')].forEach(pg=>{const co=pg.getElementsByTagName('coordinates')[0];if(!co)return;const ring=co.textContent.trim().split(/\s+/).map(s=>s.split(',').map(Number)).filter(c=>c.length>=2&&isFinite(c[0])&&isFinite(c[1])).map(c=>[c[0],c[1]]);if(ring.length>=3)out.push({name:nm.trim(),feature:{type:'Feature',properties:{},geometry:{type:'Polygon',coordinates:[ring]}}});});});return out;}
 const ring=t.split(/\r?\n/).map(l=>l.split(/[,;\t]/).map(x=>parseFloat(x))).filter(c=>c.length>=2&&isFinite(c[0])&&isFinite(c[1])).map(c=>[c[0],c[1]]);
 if(ring.length>=3)out.push({name,feature:{type:'Feature',properties:{},geometry:{type:'Polygon',coordinates:[ring]}}});return out;
};
const downloadText=(name,text,type)=>{try{const url=URL.createObjectURL(new Blob([text],{type:type||'application/json'}));openPreview({url,name,mime:type||'application/json',text});}catch(e){}};
const ZKIND={lmma:'LMMA boundary',gear:'Gear restricted zone',ntz:'No take zone',other:'Other'};

/* ---------- Iweni LMMA ---------- */
const EdgeTrace=()=>{
 const {settings,setSettings,can,toast,log}=useApp();const admin=can('iweni-lmma')==='w';
 const cur=settings.edge1112||[];
 const [txt,setTxt]=useState('');
 const parse=t=>t.split(/\n/).map(l=>l.trim()).filter(Boolean).map(l=>{const m=l.replace(/[;|]/g,',').split(/\s*,\s*|\s{2,}|\t/);if(m.length<2)return null;const f=x=>{x=x.trim();return /[°'"NSEW]/i.test(x)&&/[NSEW]/i.test(x)?parseDMS(x.toUpperCase()):Number(x);};try{const a=[f(m[0]),f(m[1])];return isFinite(a[0])&&isFinite(a[1])?a:null;}catch(e){return null;}});
 const save=()=>{const rows=parse(txt);if(rows.some(r=>!r)){toast('One of the lines was not understood. Use: latitude, longitude');return;}if(rows.some(r=>Math.abs(r[0]+2.2)>0.5||Math.abs(r[1]-41)>0.5)){toast('A point is far from the Iweni LMMA. Check the numbers.');return;}setSettings(o=>({...o,edge1112:rows}));log('Traced south edge (points 11 to 12)','Iweni LMMA',rows.length+' points');toast(rows.length?'Edge saved. The map follows it now.':'Edge trace cleared');setTxt('');};
 return html`<${Card} title="South edge, point 11 to point 12" sub="Trace the shoreline and vegetation line so the boundary follows the curve instead of a straight line">
  <p className="muted small">${cur.length?cur.length+' traced points are in use between point 11 and point 12.':'No trace yet. The boundary runs straight from point 11 to point 12.'} Use the satellite map: tap along the shore from point 11 towards point 12, press Copy coordinates for each tap, and paste them here, one per line (latitude, longitude, in order from 11 to 12).</p>
  ${admin?html`<textarea rows="5" aria-label="Traced points" value=${txt} onChange=${e=>setTxt(e.target.value)} placeholder=${'-2.20870, 41.00130\n-2.20750, 41.00400'} style=${{width:'100%',font:'13px monospace'}}/><div className="btnrow"><${Btn} kind="primary" onClick=${save}>${txt.trim()?'Save trace':'Clear trace'}</${Btn}>${cur.length>0&&html`<${Btn} onClick=${()=>setTxt(cur.map(p=>p[0].toFixed(6)+', '+p[1].toFixed(6)).join('\n'))}>Load current points to edit</${Btn}>`}</div>`:html`<p className="muted small">Only the Super Admin can change the boundary.</p>`}</${Card}>`;
};
const Lmma=()=>{
 const {can,vl,setVl,log,toast,go,patrols,incidents,settings,setSettings,role}=useApp();
 const [tab,setTab]=useState('map');const [sel,setSel]=useState(null);const [,tick]=useState(0);
 const [imp,setImp]=useState({kind:'ntz',name:'',stated:'',err:''});const [lm,setLm]=useState({name:'',lat:'',lon:'',err:''});
 const write=can('iweni-lmma')==='w';const admin=role==='admin';
 const verify=n=>{setVl(v=>v.includes(n)?v.filter(x=>x!==n):[...v,n]);log((vl.includes(n)?'Removed verification of':'Verified')+' boundary point','Iweni LMMA Management','Point '+n);toast('Point '+n+(vl.includes(n)?' set back to awaiting verification':' marked as verified'));};
 const pt=sel&&sel.pt;
 const refresh=async()=>{const z=await api('GET','/zones');ZONES_API.length=0;ZONES_API.push(...z.zones);applyZones(z.zones);applyPlaces(z.landmarks);tick(n=>n+1);};
 const onFile=async e=>{const f=e.target.files[0];e.target.value='';if(!f)return;setImp(o=>({...o,err:''}));
  try{const rings=ringsFromText(await f.text(),imp.name||f.name.replace(/\.\w+$/,''));if(!rings.length)throw new Error('No polygon found in that file. Use GeoJSON, KML, or a list of longitude,latitude points.');
   for(const r of rings){const id=newId('zone').toLowerCase();await api('PUT','/zones/'+id,{name:r.name,kind:imp.kind,stated_km2:imp.stated?+imp.stated:null,feature:r.feature});}
   log('Imported zone file','Iweni LMMA Management',f.name+' ('+rings.length+')');toast(rings.length+' zone'+(rings.length>1?'s':'')+' imported');await refresh();}
  catch(x){setImp(o=>({...o,err:x.message||'Could not import that file'}));}};
 const del=async z=>{try{await api('DELETE','/zones/'+z.id);log('Deleted zone','Iweni LMMA Management',z.name);toast('Zone removed');await refresh();}catch(x){toast(x.message);}};
 const exp=()=>{downloadText('iweni-zones.geojson',JSON.stringify({type:'FeatureCollection',features:ZONES_API.map(z=>({...z.feature,properties:{...(z.feature.properties||{}),name:z.name,kind:z.kind,stated_km2:z.stated_km2}}))},null,1));};
 const setF=(k,v)=>setSettings(s=>({...s,[k]:v}));
 const readCoord=t=>{t=String(t||'').trim();if(!t)return NaN;if(/[°'"]/.test(t)&&/[NSEW]/i.test(t)){try{return parseDMS(t.toUpperCase().replace(/\s+/g,' '));}catch(e){return NaN;}}return Number(t);};
 const saveLm=async rows=>{try{const r=await api('PUT','/landmarks',{landmarks:rows});applyPlaces(r.landmarks);tick(n=>n+1);return true;}catch(x){setLm(o=>({...o,err:x.message||'Could not save'}));return false;}};
 const addLm=async()=>{const la=readCoord(lm.lat),lo=readCoord(lm.lon);if(!lm.name.trim())return setLm(o=>({...o,err:'Give the place a name'}));if(!Number.isFinite(la)||!Number.isFinite(lo))return setLm(o=>({...o,err:'Coordinates not understood. Use decimal degrees (-2.2147, 41.0095) or 02°12\'37.94" S.'}));if(await saveLm([...PLACES,{name:lm.name.trim(),kind:'village',lat:la,lon:lo}])){log('Added map place','Iweni LMMA Management',lm.name.trim());toast('Place added');setLm({name:'',lat:'',lon:'',err:''});}};
 const delLm=async pl=>{if(await saveLm(PLACES.filter(x=>x.id!==pl.id))){log('Removed map place','Iweni LMMA Management',pl.name);toast('Place removed');}};
 const [pe,setPe]=useState(null);useEffect(()=>{const f=()=>tick(n=>n+1);window.addEventListener('pops-places',f);return()=>window.removeEventListener('pops-places',f);},[]);
 const insideCount=patrols.filter(p=>DONE_P.includes(p.status)&&patrolInLmma(p)).length;
 const bmu=LOOK.bmu;
 return html`<div><${PageHead} title="Iweni LMMA Management" sub="Boundary mapping, conservation zones and community activities"/>
 <${Notice} tone="warn" title="Boundary not yet cleared for operational use">${vl.length} of ${LMMA_PTS.length} supplied points are verified. The reef (no-take) and seagrass (gear restricted) zones are drawn from the supplied points as in Figure 1. Tap a zone, point or village on the map to see its details. Mark each point verified after a field check, or import a surveyed shape on the Zones tab.</${Notice}>
 <${Tabs} value=${tab} onChange=${setTab} tabs=${[['map','Boundary map'],['zones','Zones'],['coords','Coordinates'],['comp','Daily visits'],['activity','Activities']]}/>
 ${tab==='map'&&html`<div className="mapgrid"><div className="mapcol"><div className="mapbox"><${OpsMap} layers=${['zones','patrols']} items=${[]} tracks=${[]} points=${LMMA_PTS} showPts=${true} sel=${sel&&sel.id} onSel=${setSel} verified=${vl} actions=${it=>it&&it.pt&&write?[{label:vl.includes(it.pt.n)?'Remove verification':'Mark as verified',primary:!vl.includes(it.pt.n),onClick:()=>verify(it.pt.n)}]:[]}/></div>
  <ul className="mlegend"><li><span className="dotv"/>Verified reference point</li><li><span className="dotd"/>Supplied point, awaiting verification</li><li><span className="sw gear"/>Seagrass habitat (gear restricted zone)</li><li><span className="sw ntz"/>Reef habitat (no-take zone)</li></ul></div>
  <aside className="mapside"><${Card} title=${pt?'Boundary point '+pt.n:sel&&sel.detail?sel.detail.title:'Boundary points'}>${pt?html`<${KV} rows=${[['Latitude',html`<span className="mono">${pt.lat}</span>`],['Longitude',html`<span className="mono">${pt.lon}</span>`],['Decimal degrees',html`<span className="mono">${pt.la.toFixed(6)}, ${pt.lo.toFixed(6)}</span>`],['Status',html`<${Chip} t=${vl.includes(pt.n)?'Verified':'Awaiting verification'}/>`]]}/>${write&&html`<${Btn} kind=${vl.includes(pt.n)?'':'primary'} onClick=${()=>verify(pt.n)}>${vl.includes(pt.n)?'Remove verification':'Mark as verified'}</${Btn}>`}`:sel&&sel.detail?html`<${KV} rows=${sel.detail.rows.map(r=>[r[0],r[1]])}/>`:html`<p className="muted">Tap a numbered point, a zone or a village on the map to see its details here.</p>`}</${Card}></aside></div>`}
 ${tab==='zones'&&html`<div><${EdgeTrace}/><${Card} title="Zones on the map" sub="Mapped area is measured from the shape. Stated area is what the management plan says."><${Table} empty="No zones yet." cols=${[{h:'Zone',k:'name'},{h:'Type',k:'kind',r:r=>ZKIND[r.kind]||r.kind},{h:'Stated km²',k:'stated_km2',cls:'num',r:r=>r.stated_km2==null?'—':r.stated_km2},{h:'Mapped km²',k:'area_km2',cls:'num'},{h:'Check',k:'c',r:r=>r.stated_km2==null?html`<${Chip} t="No stated area" tone="neutral"/>`:Math.abs(r.area_km2-r.stated_km2)/r.stated_km2<=.10?html`<${Chip} t="Matches" tone="good"/>`:html`<${Chip} t="Differs from stated" tone="warn"/>`},{h:'',k:'a',r:r=>admin?html`<button className="link" onClick=${()=>del(r)}>Remove</button>`:''}]} rows=${ZONES_API}/>
  <div className="btnrow"><${Btn} icon="download" onClick=${exp}>Export zones (GeoJSON)</${Btn}></div></${Card}>
  ${admin&&html`<${Card} title="Import zone shapes" sub="Upload the surveyed shape from GPS or GIS. GeoJSON, KML, or a text list of longitude,latitude points."><div className="form"><${Field} label="Zone type" id="zk"><${Sel} id="zk" value=${imp.kind} onChange=${v=>setImp(o=>({...o,kind:v}))} opts=${Object.entries(ZKIND)}/></${Field}><${Field} label="Name (optional)" id="zn"><${Inp} id="zn" value=${imp.name} onChange=${v=>setImp(o=>({...o,name:v}))}/></${Field}><${Field} label="Stated area km² (optional)" id="za"><${Inp} id="za" type="number" value=${imp.stated} onChange=${v=>setImp(o=>({...o,stated:v}))}/></${Field}>
  <${Field} label="File" id="zf"><input id="zf" type="file" accept=".geojson,.json,.kml,.csv,.txt" onChange=${onFile}/></${Field}></div>${imp.err&&html`<${Notice} tone="crit" title="Could not import">${imp.err}</${Notice}>`}<p className="muted small">Importing a shape adds a zone. Remove the old placeholder afterwards. Every import is recorded in the audit trail.</p></${Card}>`}</div>`}
 ${tab==='coords'&&html`<${Card} title="Boundary points" sub="As supplied by Patte Conservation. Latitude south, longitude east."><${Table} cols=${[{h:'No.',k:'n',cls:'num'},{h:'Latitude',k:'lat',cls:'mono'},{h:'Longitude',k:'lon',cls:'mono'},{h:'Decimal degrees',k:'d',cls:'mono',r:r=>r.la.toFixed(5)+', '+r.lo.toFixed(5)},{h:'Edge of',k:'u',r:r=>ZONE_SHAPES.filter(z=>z.kind!=='lmma'&&(z.pts||[]).includes(r.n)).map(z=>z.habitat||z.name).join(' + ')||'—'},{h:'Status',k:'s',r:r=>html`<${Chip} t=${vl.includes(r.n)?'Verified':'Awaiting verification'}/>`},{h:'',k:'a',r:r=>write?html`<button className="link" onClick=${()=>verify(r.n)}>${vl.includes(r.n)?'Unverify':'Verify'}</button>`:''}]} rows=${LMMA_PTS.map(p=>({...p,id:'p'+p.n}))}/></${Card}>
  <${Card} title="Places on the map" sub="Villages, fishing grounds, poachers' camps, landing sites and ranger posts. Admins can add, edit, move or delete them here or on the map (Map tools)." right=${admin&&html`<${Btn} kind="small primary" icon="plus" onClick=${()=>setPe({})}>Add place</${Btn}>`}><${Table} exp="Map places" empty="No places yet." cols=${[{h:'Name',k:'name'},{h:'Type',r:r=>placeKind(r.kind).label},{h:'Village or area',r:r=>r.village||'—'},{h:'Coordinates',k:'c',cls:'mono',r:r=>decLL(r.lat,r.lon)},{h:'Notes',r:r=>r.note||'—'},{h:'',k:'a',r:r=>html`<span className="btnrow"><button className="link" onClick=${()=>{try{navigator.clipboard.writeText(decLL(r.lat,r.lon));toast('Coordinates copied');}catch(e){}}}>Copy</button>${admin&&html`<button className="link" onClick=${()=>setPe(r)}>Edit</button><button className="link" onClick=${()=>{if(confirm('Delete '+r.name+' from the map?'))delLm(r);}}>Delete</button>`}</span>`}]} rows=${PLACES.slice()}/></${Card}>
  ${admin&&html`<${Card} title="Map settings" sub="Applies to every map in POps."><${MapSettings}/></${Card}>`}
  ${pe&&html`<${PlaceEditor} key=${pe.id||'new'} place=${pe} onClose=${()=>setPe(null)} onSaved=${()=>tick(n=>n+1)}/>`}`}
 ${tab==='comp'&&html`<div><${ComplianceCard}/>
  ${admin&&html`<${Card} title="Compliance settings"><div className="form"><${Field} label="Daily visit is required" id="cr" wide=${true}><${Toggle} id="cr" on=${settings.lmmaDaily!==false} onChange=${v=>{setF('lmmaDaily',v);log('Changed daily LMMA visit rule','Iweni LMMA Management',v?'required':'not required');}} label="Daily visit required"/></${Field}>
  <${Field} label="Counting starts on" id="cs"><${Inp} id="cs" type="date" value=${settings.lmmaStart||''} onChange=${v=>setF('lmmaStart',v)}/></${Field}>
  <${Field} label="A day is missed after (hour, 0 to 23)" id="cc"><${Inp} id="cc" type="number" value=${settings.lmmaCutoff||20} onChange=${v=>setF('lmmaCutoff',Math.max(0,Math.min(23,+v||20)))}/></${Field}></div>
  <p className="muted small">Days before the start date are not counted. Leave it empty to start from the first recorded patrol.</p></${Card}>`}</div>`}
 ${tab==='activity'&&html`<${Card} title="Activity inside the LMMA"><${Table} cols=${[{h:'Activity',k:'a'},{h:'Records',k:'n',cls:'num'}]} rows=${[{id:1,a:'Ranger patrols inside the LMMA',n:insideCount},{id:2,a:'Suspected violations',n:incidents.filter(i=>['Suspected illegal fishing','No Take Zone violations','LMMA violations','Spearguns and restricted fishing gear'].includes(i.cat)).length}]}/><${Btn} onClick=${()=>go('reports')}>Open Reports & Documents</${Btn}></${Card}>`}
 </div>`;
};

/* ---------- Projects ---------- */
const mineOf=(assign,account)=>(assign&&account&&assign[account.id])||[];
const taskDone=t=>t.status==='Done';
const Projects=()=>{
 const {role,assign,setAssign,account,projOpen,setProjOpen,projects,setProjects,work,setWork,people,log,toast,user,can,coral}=useApp();
 const [tab,setTab]=useState('ov');const [mk,setMk]=useState(null);const [tk,setTk]=useState(null);const [up,setUp]=useState('');const [pv,setPv]=useState('list');
 const officer=role==='officer';const admin=role==='admin';
 const mine=mineOf(assign,account);
 const okP=p=>!officer||mine.includes(p.id);
 const cur=projOpen&&PROJECTS.find(p=>p.id===projOpen);
 const budgetOk=role==='admin'||role==='board'||officer;
 const blank={name:'',code:'',partner:'',loc:'',lead:'',due:'',budget:'',desc:'',obj:''};
 const save=()=>{const f=mk;if(!f.name.trim()){toast('Enter the project name');return;}
  const base=f.id?projects.find(p=>p.id===f.id):{};const id=f.id||newId('prj').toLowerCase();
  const p={...base,id,name:f.name.trim(),code:(f.code||f.name.split(/\s+/).map(w=>w[0]).join('').slice(0,4)).toUpperCase(),partner:f.partner,loc:f.loc,lead:f.lead,due:f.due,budget:+f.budget||0,spent:base.spent||0,desc:f.desc,obj:f.obj.split('\n').map(x=>x.trim()).filter(Boolean),status:base.status||'Active'};
  setProjects(l=>f.id?l.map(x=>x.id===id?p:x):[p,...l]);log(f.id?'Edited project':'Created project','Conservation Projects',p.name);toast(f.id?'Project saved':'Project created. Assign officers from the Team tab.');setMk(null);if(!f.id){setProjOpen(id);setTab('team');}};
 const pw=work.filter(w=>cur&&w.proj===cur.id);
 const tasks=pw.filter(w=>w.kind==='task'),ups=pw.filter(w=>w.kind==='update'),miles=pw.filter(w=>w.kind==='milestone');
 const prog=cur?(tasks.length?Math.round(tasks.filter(taskDone).length/tasks.length*100):0):0;
 const saveTask=()=>{if(!tk.title.trim()){toast('Enter the task');return;}const w={id:newId('wk').toLowerCase(),proj:cur.id,kind:tk.kind,title:tk.title.trim(),who:tk.who,due:tk.due,status:tk.kind==='milestone'?'Planned':'Open',by:user,at:stamp()};setWork(l=>[w,...l]);log('Added '+tk.kind,'Conservation Projects',cur.name);toast('Saved');setTk(null);};
 const setSt=(w,s)=>setWork(l=>l.map(x=>x.id===w.id?{...x,status:s}:x));
 const addUp=()=>{if(!up.trim())return;setWork(l=>[{id:newId('wk').toLowerCase(),proj:cur.id,kind:'update',title:up.trim(),by:user,at:stamp()},...l]);log('Posted project update','Conservation Projects',cur.name);setUp('');};
 const flip=o=>{const has=mine2(o.id).includes(cur.id);setAssign(a=>({...a,[o.id]:has?(a[o.id]||[]).filter(x=>x!==cur.id):[...(a[o.id]||[]),cur.id]}));log(has?'Revoked project access':'Assigned officer to project','Conservation Projects',o.name+' / '+cur.name);toast(has?o.name+' removed from '+cur.name:o.name+' assigned to '+cur.name);};
 const mine2=id=>assign[id]||[];
 const head=html`${admin&&html`<${Btn} kind="primary" icon="plus" onClick=${()=>setMk(blank)}>New project</${Btn}>`}`;
 if(cur&&!okP(cur))return html`<div><${PageHead} title=${cur.name}/><${Denied} mod=${cur.name} role=${role} why="project"/><${Btn} onClick=${()=>setProjOpen(null)}>Back to my projects</${Btn}></div>`;
 const form=html`<${Modal} open=${!!mk} onClose=${()=>setMk(null)} title=${mk&&mk.id?'Edit project':'New project'}>${mk&&html`<div className="form">
  <${Field} label="Project name" id="pn" wide=${true}><${Inp} id="pn" value=${mk.name} onChange=${v=>setMk(o=>({...o,name:v}))}/></${Field}>
  <${Field} label="Short code" id="pc"><${Inp} id="pc" value=${mk.code} onChange=${v=>setMk(o=>({...o,code:v}))} placeholder="e.g. CR"/></${Field}>
  <${Field} label="Funding partner" id="pp"><${Inp} id="pp" value=${mk.partner} onChange=${v=>setMk(o=>({...o,partner:v}))}/></${Field}>
  <${Field} label="Location" id="pl"><${Inp} id="pl" value=${mk.loc} onChange=${v=>setMk(o=>({...o,loc:v}))}/></${Field}>
  <${Field} label="Project lead" id="pld"><${Sel} id="pld" value=${mk.lead} onChange=${v=>setMk(o=>({...o,lead:v}))} opts=${[['','None yet'],...OFFICERS.map(o=>[o.name,o.name])]}/></${Field}>
  <${Field} label="Due date" id="pdd"><${Inp} id="pdd" type="date" value=${mk.due} onChange=${v=>setMk(o=>({...o,due:v}))}/></${Field}>
  <${Field} label="Budget (KES)" id="pb"><${Inp} id="pb" type="number" value=${mk.budget} onChange=${v=>setMk(o=>({...o,budget:v}))}/></${Field}>
  <${Field} label="Description" id="pds" wide=${true}><textarea id="pds" rows="2" value=${mk.desc} onChange=${e=>{const v=e.target.value;setMk(o=>({...o,desc:v}));}}/></${Field}>
  <${Field} label="Objectives (one per line)" id="po" wide=${true}><textarea id="po" rows="3" value=${mk.obj} onChange=${e=>{const v=e.target.value;setMk(o=>({...o,obj:v}));}}/></${Field}>
  <div className="form-foot wide"><${Btn} onClick=${()=>setMk(null)}>Cancel</${Btn}><${Btn} kind="primary" onClick=${save}>Save project</${Btn}></div></div>`}</${Modal}>`;
 if(!cur&&pv==='coral')return html`<div><button className="link" onClick=${()=>setPv('list')}>← All projects</button><${Coral}/></div>`;
 if(!cur)return html`<div><${PageHead} title="Conservation Projects" sub=${officer?'Your assigned workspaces. Other projects are locked.':'Every project has its own workspace'}>${head}</${PageHead}>
  ${PROJECTS.length===0&&html`<${Card}><p className="muted">${admin?'No projects yet. Create the first project, then assign officers to it.':'No projects have been created yet.'}</p></${Card}>`}
  <div className="pcards">${can('coral')&&html`<button key="coral" className="pcard" onClick=${()=>setPv('coral')}><span className="pcode">CRP</span><h3>Coral Restoration</h3><p>Restoration sites and reef monitoring</p><div className="pmeta"><span>${coral.filter(c=>c.kind==='site').length} sites</span></div></button>`}${PROJECTS.map(p=>okP(p)?html`<button key=${p.id} className="pcard" onClick=${()=>{setProjOpen(p.id);setTab('ov');}}><span className="pcode">${p.code}</span><h3>${p.name}</h3><p>${p.loc||p.partner||''}</p><div className="pmeta"><span>${p.lead?'Lead: '+p.lead:'No lead yet'}</span><span>${p.due?'Due '+p.due:''}</span></div></button>`:
  html`<button key=${p.id} className="pcard locked" onClick=${()=>setProjOpen(p.id)}><span className="pcode"><${Icon} n="lock" s=${12}/> ${p.code}</span><h3>${p.name}</h3><p>Not assigned to you</p></button>`)}</div>${form}</div>`;
 const team=OFFICERS.filter(o=>mine2(o.id).includes(cur.id));
 return html`<div><${PageHead} title=${cur.name} sub=${[cur.loc,cur.partner,cur.due&&'Due '+cur.due].filter(Boolean).join(' · ')}>${admin&&html`<${Btn} onClick=${()=>setMk({id:cur.id,name:cur.name,code:cur.code,partner:cur.partner||'',loc:cur.loc||'',lead:cur.lead||'',due:cur.due||'',budget:String(cur.budget||''),desc:cur.desc||'',obj:(cur.obj||[]).join('\n')})}>Edit</${Btn}>`}<${Btn} onClick=${()=>setProjOpen(null)}>All projects</${Btn}></${PageHead}>
 <${Tabs} value=${tab} onChange=${setTab} tabs=${[['ov','Overview'],['wp','Workplan & tasks'],['team','Team'],['bud','Budget'],['upd','Updates & history']]}/>
 ${tab==='ov'&&html`<div className="grid2"><${Card} title="Objectives">${(cur.obj||[]).length?html`<ul className="ticks">${cur.obj.map(o=>html`<li key=${o}>${o}</li>`)}</ul>`:html`<p className="muted">${cur.desc||'No objectives recorded yet.'}</p>`}<h3 className="mini-h">Progress</h3><${Progress} v=${prog}/><p className="muted small">${tasks.length?prog+'% of '+tasks.length+' tasks done':'No tasks yet'}</p></${Card}>
  <${Card} title="Milestones" right=${html`<${Btn} kind="ghost small" onClick=${()=>setTk({kind:'milestone',title:'',who:'',due:''})}>Add milestone</${Btn}>`}><${Table} empty="No milestones yet." cols=${[{h:'Milestone',k:'title'},{h:'When',k:'due'},{h:'Status',k:'status',r:r=>html`<${Chip} t=${r.status}/>`},{h:'',k:'a',r:r=>r.status!=='Done'?html`<button className="link" onClick=${()=>setSt(r,'Done')}>Mark done</button>`:''}]} rows=${miles}/></${Card}></div>`}
 ${tab==='wp'&&html`<${Card} title="Activities and tasks" right=${html`<${Btn} kind="small" icon="plus" onClick=${()=>setTk({kind:'task',title:'',who:'',due:''})}>Add task</${Btn}>`}><${Table} empty="No tasks yet." cols=${[{h:'Task',k:'title'},{h:'Assigned to',k:'who'},{h:'Deadline',k:'due'},{h:'Status',k:'status',r:r=>html`<${Chip} t=${r.status}/>`},{h:'',k:'a',r:r=>r.status==='Open'?html`<button className="link" onClick=${()=>setSt(r,'In progress')}>Start</button>`:r.status==='In progress'?html`<button className="link" onClick=${()=>setSt(r,'Done')}>Mark done</button>`:''}]} rows=${tasks}/></${Card}>`}
 ${tab==='team'&&html`<${Card} title="Assigned officers" sub=${admin?'Tick the officers who may open this project. Officers cannot assign themselves.':''}>${admin?(OFFICERS.length?html`<ul className="sharelist">${OFFICERS.map(o=>html`<li key=${o.id}><span>${o.name}</span><${Toggle} on=${mine2(o.id).includes(cur.id)} onChange=${()=>flip(o)} label=${'Assign '+o.name}/></li>`)}</ul>`:html`<p className="muted">There are no Conservation Officer accounts yet. Create one in Staff & Users.</p>`):html`<${Table} empty="No officers assigned." cols=${[{h:'Name',k:'name'}]} rows=${team}/>`}${cur.lead&&html`<p className="muted small">Project lead: ${cur.lead}</p>`}</${Card}>`}
 ${tab==='bud'&&(budgetOk?html`<${Card} title="Authorised budget information"><div className="kpis small"><${Kpi} label="Budget" value=${KES(cur.budget||0)}/><${Kpi} label="Spent" value=${KES(cur.spent||0)}/><${Kpi} label="Remaining" value=${KES((cur.budget||0)-(cur.spent||0))}/></div>${cur.budget>0&&html`<${Progress} v=${Math.round((cur.spent||0)/cur.budget*100)}/>`}${admin&&html`<div className="form"><${Field} label="Spent so far (KES)" id="sp"><${Inp} id="sp" type="number" value=${String(cur.spent||0)} onChange=${v=>setProjects(l=>l.map(x=>x.id===cur.id?{...x,spent:+v||0}:x))}/></${Field}></div>`}</${Card}>`:html`<${Notice} tone="warn" title="Budget hidden">Budget information is shown only to roles permitted to see it.</${Notice}>`)}
 ${tab==='upd'&&html`<${Card} title="Progress updates and history"><div className="form"><${Field} label="Add an update" id="up" wide=${true}><${Inp} id="up" value=${up} onChange=${setUp} placeholder="What happened on this project?"/></${Field}></div><${Btn} kind="small" onClick=${addUp}>Post update</${Btn}><ul className="feed">${ups.slice(0,20).map(u=>html`<li key=${u.id}>${u.title}<small>${u.by} · ${u.at}</small></li>`)}${ups.length===0&&html`<li>No updates yet</li>`}</ul></${Card}>`}
 <${Modal} open=${!!tk} onClose=${()=>setTk(null)} title=${tk?(tk.kind==='milestone'?'Add milestone':'Add task'):''}>${tk&&html`<div className="form"><${Field} label=${tk.kind==='milestone'?'Milestone':'Task'} id="tkt" wide=${true}><${Inp} id="tkt" value=${tk.title} onChange=${v=>setTk(o=>({...o,title:v}))}/></${Field}>${tk.kind==='task'&&html`<${Field} label="Assigned to" id="tkw"><${Sel} id="tkw" value=${tk.who} onChange=${v=>setTk(o=>({...o,who:v}))} opts=${[['','Not assigned'],...team.map(o=>[o.name,o.name])]}/></${Field}>`}<${Field} label=${tk.kind==='milestone'?'Target date':'Deadline'} id="tkd"><${Inp} id="tkd" type="date" value=${tk.due} onChange=${v=>setTk(o=>({...o,due:v}))}/></${Field}><div className="form-foot wide"><${Btn} onClick=${()=>setTk(null)}>Cancel</${Btn}><${Btn} kind="primary" onClick=${saveTask}>Save</${Btn}></div></div>`}</${Modal}>${form}
 </div>`;
};

/* ---------- Coral Restoration: sites and monitoring visits, saved on the server ---------- */
const Coral=()=>{
 const {role,assign,account,can,log,toast,coral,setCoral,user}=useApp();
 const [open,setOpen]=useState(null);const [mk,setMk]=useState(null);const [vs,setVs]=useState(null);
 if(role==='officer'&&!mineOf(assign,account).length)return html`<div><${PageHead} title="Coral Restoration"/><${Denied} mod="Coral Restoration" role=${role} why="project"/></div>`;
 const sites=coral.filter(c=>c.kind==='site'),visits=coral.filter(c=>c.kind==='visit').sort((a,b)=>a.date<b.date?1:-1);
 const write=can('coral')==='w'||can('coral')==='s';
 const lastOf=s=>visits.find(v=>v.site===s.id);
 const withLast=sites.map(s=>{const l=lastOf(s);return {...s,surv:l?l.surv:null,bleach:l?l.bl:null,last:l?l.date:''};});
 const cur=open&&withLast.find(s=>s.id===open);
 const rated=withLast.filter(s=>s.surv!==null);
 const avg=rated.length?Math.round(rated.reduce((a,s)=>a+s.surv,0)/rated.length):null;
 const ble=rated.length?Math.round(rated.reduce((a,s)=>a+s.bleach,0)/rated.length):null;
 const saveSite=()=>{if(!mk.name.trim()){toast('Enter the site name');return;}const s={...mk,id:mk.id||newId('site').toLowerCase(),kind:'site',n:+mk.n||0,lat:mk.lat===''?null:+mk.lat,lon:mk.lon===''?null:+mk.lon};setCoral(l=>mk.id?l.map(x=>x.id===s.id?s:x):[s,...l]);log(mk.id?'Edited restoration site':'Added restoration site','Coral Restoration',s.name);toast('Site saved');setMk(null);};
 const saveVisit=()=>{if(!vs.site){toast('Choose the site');return;}const v={id:newId('visit').toLowerCase(),kind:'visit',site:vs.site,date:vs.date,surv:+vs.surv,bl:+vs.bl,notes:vs.notes,by:user};setCoral(l=>[v,...l]);const s=sites.find(x=>x.id===vs.site);log('Recorded reef monitoring visit','Coral Restoration',s?s.name:'');toast('Monitoring visit saved');setVs(null);};
 const months=[...new Set(visits.map(v=>v.date.slice(0,7)))].sort().slice(-8);
 const series=sites.map((s,i)=>({name:s.name,color:'var(--c'+(i%6+1)+')',v:months.map(m=>{const x=visits.filter(v=>v.site===s.id&&v.date.slice(0,7)===m);return x.length?Math.round(x.reduce((a,v)=>a+v.surv,0)/x.length):null;})})).filter(s=>s.v.some(x=>x!==null)).map(s=>{let last=null;return {...s,v:s.v.map(x=>{if(x!==null)last=x;return last===null?0:last;})};});
 return html`<div><${PageHead} title="Coral Restoration" sub="Restoration sites and reef monitoring">${write&&html`<${Btn} icon="plus" onClick=${()=>setMk({name:'',lat:'',lon:'',desc:'',base:'',sp:'',meth:'',n:'',date:isoToday(),team:'',equip:''})}>Add site</${Btn}>`}${write&&sites.length>0&&html`<${Btn} kind="primary" icon="plus" onClick=${()=>setVs({site:sites[0].id,date:isoToday(),surv:'',bl:'',notes:''})}>Record monitoring visit</${Btn}>`}</${PageHead}>
 <div className="kpis"><${Kpi} label="Fragments placed" value=${sites.reduce((a,s)=>a+(s.n||0),0).toLocaleString('en-US')}/><${Kpi} label="Average survival" value=${avg===null?'—':avg+'%'} note=${avg===null?'no visits yet':'latest visit per site'} tone=${avg===null?'':avg>=85?'good':'warn'}/><${Kpi} label="Bleaching recorded" value=${ble===null?'—':ble+'%'} tone=${ble>5?'warn':''}/><${Kpi} label="Restoration sites" value=${String(sites.length)}/></div>
 ${sites.length===0&&html`<${Card}><p className="muted">No restoration sites yet.${write?' Add the first site, then record monitoring visits against it.':''}</p></${Card}>`}
 ${sites.length>0&&html`<div className="grid2">${series.length>0&&html`<${Card} title="Survival over time" sub="Percent of fragments alive, monthly"><${LineChart} labels=${months.map(m=>m.slice(5)+'/'+m.slice(2,4))} yMin=${0} yMax=${100} unit="%" series=${series}/></${Card}>`}
 <${Card} title="Restoration sites"><${Table} sel=${open} onRow=${r=>setOpen(r.id)} cols=${[{h:'Site',k:'name'},{h:'Fragments',k:'n',cls:'num'},{h:'Survival',k:'surv',cls:'num',r:r=>r.surv===null?'—':r.surv+'%'},{h:'Bleaching',k:'bleach',cls:'num',r:r=>r.bleach===null?'—':r.bleach+'%'}]} rows=${withLast}/></${Card}></div>
 <${Card} title="Monitoring visits"><${Table} empty="No visits recorded yet." cols=${[{h:'Date',k:'date',cls:'nw'},{h:'Site',k:'site',r:r=>(sites.find(s=>s.id===r.site)||{}).name||''},{h:'Survival',k:'surv',cls:'num',r:r=>r.surv+'%'},{h:'Bleaching',k:'bl',cls:'num',r:r=>r.bl+'%'},{h:'By',k:'by'}]} rows=${visits}/></${Card}>`}
 <${Drawer} open=${!!cur} onClose=${()=>setOpen(null)} title=${cur?cur.name:''} sub=${cur?'Restored '+(cur.date||''):''} foot=${cur&&write?html`<${Btn} onClick=${()=>{setMk({...cur,n:String(cur.n||''),lat:cur.lat==null?'':String(cur.lat),lon:cur.lon==null?'':String(cur.lon)});setOpen(null);}}>Edit site</${Btn}>`:null}>${cur&&html`<${KV} rows=${[['GPS coordinates',cur.lat!=null&&cur.lon!=null?html`<span className="mono">${(+cur.lat).toFixed(6)}, ${(+cur.lon).toFixed(6)}</span>`:'Not recorded'],['Site description',cur.desc||'—'],['Baseline reef condition',cur.base||'—'],['Coral species',cur.sp||'—'],['Restoration method',cur.meth||'—'],['Fragments or colonies',(cur.n||0).toLocaleString('en-US')],['Team',cur.team||'—'],['Equipment',cur.equip||'—'],['Survival',cur.surv===null?'—':cur.surv+'%'],['Bleaching',cur.bleach===null?'—':cur.bleach+'%']]}/>`}</${Drawer}>
 <${Modal} open=${!!mk} onClose=${()=>setMk(null)} title=${mk&&mk.id?'Edit site':'Add restoration site'}>${mk&&html`<div className="form">
  <${Field} label="Site name" id="cn" wide=${true}><${Inp} id="cn" value=${mk.name} onChange=${v=>setMk(o=>({...o,name:v}))}/></${Field}>
  <${Field} label="Latitude (decimal, south is negative)" id="cla"><${Inp} id="cla" type="number" value=${mk.lat} onChange=${v=>setMk(o=>({...o,lat:v}))}/></${Field}>
  <${Field} label="Longitude (decimal)" id="clo"><${Inp} id="clo" type="number" value=${mk.lon} onChange=${v=>setMk(o=>({...o,lon:v}))}/></${Field}>
  <${Field} label="Date restored" id="cdt"><${Inp} id="cdt" type="date" value=${mk.date} onChange=${v=>setMk(o=>({...o,date:v}))}/></${Field}>
  <${Field} label="Fragments or colonies" id="cfn"><${Inp} id="cfn" type="number" value=${mk.n} onChange=${v=>setMk(o=>({...o,n:v}))}/></${Field}>
  <${Field} label="Restoration method" id="cm"><${Inp} id="cm" value=${mk.meth} onChange=${v=>setMk(o=>({...o,meth:v}))}/></${Field}>
  <${Field} label="Coral species" id="csp"><${Inp} id="csp" value=${mk.sp} onChange=${v=>setMk(o=>({...o,sp:v}))}/></${Field}>
  <${Field} label="Baseline reef condition" id="cb"><${Inp} id="cb" value=${mk.base} onChange=${v=>setMk(o=>({...o,base:v}))}/></${Field}>
  <${Field} label="Team" id="ct"><${Inp} id="ct" value=${mk.team} onChange=${v=>setMk(o=>({...o,team:v}))}/></${Field}>
  <${Field} label="Equipment" id="ce"><${Inp} id="ce" value=${mk.equip} onChange=${v=>setMk(o=>({...o,equip:v}))}/></${Field}>
  <${Field} label="Description" id="cd" wide=${true}><${Inp} id="cd" value=${mk.desc} onChange=${v=>setMk(o=>({...o,desc:v}))}/></${Field}>
  <div className="form-foot wide"><${Btn} onClick=${()=>setMk(null)}>Cancel</${Btn}><${Btn} kind="primary" onClick=${saveSite}>Save site</${Btn}></div></div>`}</${Modal}>
 <${Modal} open=${!!vs} onClose=${()=>setVs(null)} title="Record monitoring visit">${vs&&html`<div className="form"><${Field} label="Site" id="vs"><${Sel} id="vs" value=${vs.site} onChange=${v=>setVs(o=>({...o,site:v}))} opts=${sites.map(s=>[s.id,s.name])}/></${Field}><${Field} label="Date" id="vd"><${Inp} id="vd" type="date" value=${vs.date} onChange=${v=>setVs(o=>({...o,date:v}))}/></${Field}><${Field} label="Fragments alive (%)" id="vv"><${Inp} id="vv" type="number" value=${vs.surv} onChange=${v=>setVs(o=>({...o,surv:v}))}/></${Field}><${Field} label="Bleaching (%)" id="vb"><${Inp} id="vb" type="number" value=${vs.bl} onChange=${v=>setVs(o=>({...o,bl:v}))}/></${Field}><${Field} label="Notes" id="vn" wide=${true}><${Inp} id="vn" value=${vs.notes} onChange=${v=>setVs(o=>({...o,notes:v}))}/></${Field}><div className="form-foot wide"><${Btn} onClick=${()=>setVs(null)}>Cancel</${Btn}><${Btn} kind="primary" onClick=${saveVisit}>Save visit</${Btn}></div></div>`}</${Modal}></div>`;
};

/* ---------- Staff & Users: real accounts created by the Super Admin ---------- */
const COUNTIES=['Lamu','Kilifi','Mombasa','Kwale','Tana River','Garissa'];
const genPw=()=>{const a='ABCDEFGHJKLMNPQRSTUVWXYZabcdefghijkmnpqrstuvwxyz23456789';let s='';const r=new Uint32Array(8);crypto.getRandomValues(r);r.forEach(x=>s+=a[x%a.length]);return s+'7';};
const Staff=()=>{
 const {log,toast,people,setPeople,role,projects,assign,setAssign,setPatrols,setIncidents,focusRef}=useApp();
 const [open,setOpen]=useState(null);const [ed,setEd]=useState(null);const [mk,setMk]=useState(null);const [rs,setRs]=useState(null);const [shown,setShown]=useState('');
 const admin=role==='admin';
 const cur=open&&people.find(p=>p.id===open);
 useEffect(()=>{const f=focusRef&&focusRef.current;if(f&&f.mod==='staff'&&f.id){setOpen(f.id);focusRef.current=null;}},[]);
 /* the edit form holds a copy of the user's details until Save, so every field (name, email, phone...) can be changed together */
 useEffect(()=>{setEd(cur?{name:cur.name||'',email:cur.email||'',phone:cur.phone||'',title:cur.title||'',role:cur.role,county:cur.county||'Lamu',subcounty:cur.subcounty||'',bmu:cur.bmu||'',emergency_name:cur.emergency_name||'',emergency_phone:cur.emergency_phone||''}:null);},[open]);
 const eu=(k,v)=>setEd(o=>({...o,[k]:v}));
 const saveAll=async()=>{
  const name=ed.name.trim(),email=ed.email.trim();
  if(!name){toast('Enter the full name');return;}
  if(!/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(email)){toast('Enter a valid email address');return;}
  if(!String(ed.phone||'').replace(/[^0-9]/g,'').match(/^.{9,}$/)&&ed.phone){toast('The phone number needs at least 9 digits');return;}
  const old=cur.name;
  try{
   await api('PATCH','/users/'+cur.id,{...ed,name,email});
   /* patrols and incidents keep people by name, so a changed name is carried through to their records */
   if(name!==old){const rn=x=>x===old?name:x;
    setPatrols(ps=>ps.map(p=>{const hit=p.leader===old||p.cox===old||p.enteredBy===old||(p.rangers||[]).includes(old)||(p.prep&&p.prep.name===old);return hit?{...p,leader:rn(p.leader),cox:rn(p.cox),enteredBy:rn(p.enteredBy),rangers:(p.rangers||[]).map(rn),prep:p.prep&&p.prep.name===old?{...p.prep,name}:p.prep}:p;}));
    setIncidents(is=>is.map(i=>i.ranger===old?{...i,ranger:name}:i));
    (LOOK.rangers||[]).concat(LOOK.coxswains||[]).forEach(r=>{if(r.id===cur.id)r.name=name;});}
   log('Edited user details','Staff & Users',name+(name!==old?' (was '+old+')':''));toast('Details saved'+(name!==old?'. The new name is carried through to their patrols and incidents.':''));await reload();
  }catch(e){toast(e.list&&e.list.length?e.list.join('. '):e.message);}
 };
 const reload=async()=>{try{setPeople((await api('GET','/users')).users);}catch(e){}};
 const roleOpts=Object.keys(ROLES).filter(k=>k!=='bmu').map(k=>[k,ROLES[k].label]);
 const blank={name:'',email:'',phone:'',title:'',emergency_name:'',emergency_phone:'',role:'ranger',county:'Lamu',subcounty:'Lamu East',bmu:'',pw:genPw(),projects:[]};
 const add=async()=>{if(!mk.name.trim()){toast('Enter the full name');return;}if(!/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(mk.email)){toast('Enter a valid email address');return;}if(!String(mk.phone||'').replace(/[^0-9]/g,'').match(/^.{9,}$/)){toast('Enter the phone number (at least 9 digits). It is used for patrol forms and SOS.');return;}
  try{const r=await api('POST','/users',{name:mk.name,email:mk.email,role:mk.role,county:mk.county,subcounty:mk.subcounty,bmu:mk.bmu||'',phone:mk.phone,title:mk.title,emergency_name:mk.emergency_name,emergency_phone:mk.emergency_phone,temp_password:mk.pw,project_ids:[]});
   if(mk.role==='officer'&&mk.projects.length)setAssign(a=>({...a,[r.user.id]:mk.projects}));
   log('Created user account','Staff & Users',mk.name);setShown(mk.email+' / '+mk.pw);toast(mk.name+' added');setMk(null);await reload();}
  catch(e){toast(e.list&&e.list.length?e.list.join('. '):e.message);}};
 const patch=async(body,msg)=>{try{await api('PATCH','/users/'+cur.id,body);log(msg,'Staff & Users',cur.name);toast(msg);await reload();}catch(e){toast(e.message);}};
 const delUser=async()=>{if(!confirm('Delete '+cur.name+' permanently? Their login is removed. If they already have records, deactivate them instead.'))return;try{await api('DELETE','/users/'+cur.id);log('Deleted user','Staff & Users',cur.name);toast('User deleted');setOpen(null);await reload();}catch(e){toast(e.message);}};
 const reset=async()=>{const pw=rs||genPw();try{await api('POST','/users/'+cur.id+'/reset',{temp_password:pw});log('Reset password','Staff & Users',cur.name);setShown(cur.email+' / '+pw);toast('Password reset. Share the temporary password with them.');setRs(null);}catch(e){toast(e.list&&e.list.length?e.list.join('. '):e.message);}};
 return html`<div><${PageHead} title="Staff & Users" sub="Accounts, roles, county and sub-county">${admin&&html`<${Btn} kind="primary" icon="plus" onClick=${()=>setMk({...blank,pw:genPw()})}>Add user</${Btn}>`}</${PageHead}>
 ${shown&&html`<${Notice} tone="warn" title="Temporary sign-in. Copy it now, it is not shown again."><span className="mono">${shown}</span> The person must choose a new password the first time they sign in. <button className="link" onClick=${()=>setShown('')}>Hide</button></${Notice}>`}
 <${Card}><${Table} exp="Staff and users" find=${true} sel=${open} empty="No users yet." onRow=${r=>setOpen(r.id)} cols=${[{h:'Name',k:'name'},{h:'Email',k:'email'},{h:'Phone',k:'phone',r:r=>r.phone||'—'},{h:'Role in POps',k:'role_label'},{h:'County',k:'county'},{h:'Sub-county',k:'subcounty'},{h:'BMU',k:'bmu',r:r=>bmuName(r.bmu)||'—'},{h:'Status',k:'active',r:r=>html`<${Chip} t=${r.active?(r.must_change?'Invited':'Active'):'Deactivated'} tone=${r.active?(r.must_change?'warn':'good'):'crit'}/>`}]} rows=${people}/></${Card}>
 <${Drawer} open=${!!cur} onClose=${()=>setOpen(null)} title=${cur?cur.name:''} sub=${cur?cur.role_label:''} foot=${cur&&admin?html`<span className="btnrow"><${Btn} onClick=${()=>setRs(genPw())}>Reset password</${Btn}><${Btn} kind=${cur.active?'danger':'primary'} onClick=${()=>patch({active:!cur.active},cur.active?'Account deactivated':'Account reactivated')}>${cur.active?'Deactivate':'Reactivate'}</${Btn}><${Btn} kind="danger" onClick=${delUser}>Delete user</${Btn}></span>`:null}>${cur&&html`<${KV} rows=${[['Email',cur.email],['Phone',cur.phone||'—'],['Title',cur.title||'—'],['Emergency contact',cur.emergency_name?cur.emergency_name+(cur.emergency_phone?' · '+cur.emergency_phone:''):'—'],['Role in POps',cur.role_label],['County',cur.county||'—'],['Sub-county',cur.subcounty||'—'],['BMU',bmuName(cur.bmu)||'—'],['Last sign-in',cur.last_login?localDT(cur.last_login):'Never'],['Created',localDT(cur.created_at,true)]]}/>
  ${admin&&ed&&html`<h3 className="mini-h">Edit details</h3><div className="form" id="user-edit">
   <${Field} label="Full name" id="en" wide=${true}><${Inp} id="en" value=${ed.name} onChange=${v=>eu('name',v)}/></${Field}>
   <${Field} label="Email (used to sign in)" id="ee"><${Inp} id="ee" type="email" value=${ed.email} onChange=${v=>eu('email',v)}/></${Field}>
   <${Field} label="Phone" id="eph"><${Inp} id="eph" type="tel" value=${ed.phone} onChange=${v=>eu('phone',v)}/></${Field}>
   <${Field} label="Job title" id="eti"><${Inp} id="eti" value=${ed.title} onChange=${v=>eu('title',v)}/></${Field}>
   <${Field} label="Role in POps" id="er"><${Sel} id="er" value=${ed.role} onChange=${v=>eu('role',v)} opts=${roleOpts}/></${Field}>
   <${Field} label="County" id="ec"><${Sel} id="ec" value=${ed.county} onChange=${v=>eu('county',v)} opts=${COUNTIES.includes(ed.county)?COUNTIES:[ed.county,...COUNTIES]}/></${Field}>
   <${Field} label="Sub-county" id="es"><${Inp} id="es" value=${ed.subcounty} onChange=${v=>eu('subcounty',v)}/></${Field}>
   <${Field} label="BMU" id="eb"><${Sel} id="eb" value=${ed.bmu} onChange=${v=>eu('bmu',v)} opts=${[['','None'],...BMUS.map(b=>[b.id,b.name])]}/></${Field}>
   <${Field} label="Emergency contact name" id="een"><${Inp} id="een" value=${ed.emergency_name} onChange=${v=>eu('emergency_name',v)}/></${Field}>
   <${Field} label="Emergency contact phone" id="eep"><${Inp} id="eep" type="tel" value=${ed.emergency_phone} onChange=${v=>eu('emergency_phone',v)}/></${Field}>
  </div><div className="form-foot"><${Btn} kind="primary" id="user-save" onClick=${saveAll}>Save details</${Btn}></div>
  <p className="muted small">Changing the name also updates it on this person's patrols and incidents. Changing the email changes what they type to sign in. The password is reset with the button below.</p>`}`}</${Drawer}>
 <${Modal} open=${!!rs} onClose=${()=>setRs(null)} title="Reset password"><p>Set a new temporary password for ${cur?cur.name:''}. They must change it when they next sign in.</p><div className="form"><${Field} label="Temporary password" id="rp" wide=${true}><${Inp} id="rp" value=${rs||''} onChange=${setRs}/></${Field}></div><div className="form-foot"><${Btn} onClick=${()=>setRs(null)}>Cancel</${Btn}><${Btn} kind="primary" onClick=${reset}>Reset password</${Btn}></div></${Modal}>
 <${Modal} open=${!!mk} onClose=${()=>setMk(null)} title="Add user">${mk&&html`<div className="form">
  <${Field} label="Full name" id="sn" wide=${true}><${Inp} id="sn" value=${mk.name} onChange=${v=>setMk(o=>({...o,name:v}))}/></${Field}>
  <${Field} label="Email" id="se"><${Inp} id="se" type="email" value=${mk.email} onChange=${v=>setMk(o=>({...o,email:v}))}/></${Field}>
  <${Field} label="Phone" id="sph"><${Inp} id="sph" type="tel" value=${mk.phone} onChange=${v=>setMk(o=>({...o,phone:v}))} placeholder="07xx xxx xxx"/></${Field}>
  <${Field} label="Job title" id="sti"><${Inp} id="sti" value=${mk.title} onChange=${v=>setMk(o=>({...o,title:v}))} placeholder="e.g. Marine Ranger, Coxswain"/></${Field}>
  <${Field} label="Role in POps" id="sr"><${Sel} id="sr" value=${mk.role} onChange=${v=>setMk(o=>({...o,role:v}))} opts=${roleOpts}/></${Field}>
  <${Field} label="County" id="sc"><${Sel} id="sc" value=${mk.county} onChange=${v=>setMk(o=>({...o,county:v}))} opts=${COUNTIES}/></${Field}>
  <${Field} label="Sub-county" id="ss"><${Inp} id="ss" value=${mk.subcounty} onChange=${v=>setMk(o=>({...o,subcounty:v}))}/></${Field}>
  <${Field} label="BMU" id="sb"><${Sel} id="sb" value=${mk.bmu} onChange=${v=>setMk(o=>({...o,bmu:v}))} opts=${[['','None'],...BMUS.map(b=>[b.id,b.name])]}/></${Field}>
  <${Field} label="Emergency contact name" id="sen"><${Inp} id="sen" value=${mk.emergency_name} onChange=${v=>setMk(o=>({...o,emergency_name:v}))}/></${Field}>
  <${Field} label="Emergency contact phone" id="sep"><${Inp} id="sep" type="tel" value=${mk.emergency_phone} onChange=${v=>setMk(o=>({...o,emergency_phone:v}))}/></${Field}>
  <${Field} label="Temporary password" id="sp"><${Inp} id="sp" value=${mk.pw} onChange=${v=>setMk(o=>({...o,pw:v}))}/></${Field}>
  ${mk.role==='officer'&&PROJECTS.length>0&&html`<${Field} label="Assign to projects" id="sj" wide=${true}><div className="chips">${PROJECTS.map(p=>html`<button type="button" key=${p.id} className=${'fchip '+(mk.projects.includes(p.id)?'on':'')} onClick=${()=>setMk(o=>({...o,projects:o.projects.includes(p.id)?o.projects.filter(x=>x!==p.id):[...o.projects,p.id]}))}>${p.name}</button>`)}</div></${Field}>`}
  <p className="muted small wide">At least 8 characters with a letter and a number. The person is asked to choose their own password at first sign-in.</p>
  <div className="form-foot wide"><${Btn} onClick=${()=>setMk(null)}>Cancel</${Btn}><${Btn} kind="primary" onClick=${add}>Create account</${Btn}></div></div>`}</${Modal}></div>`;
};

/* ---------- a small editable list used for board, meetings, partners, equipment, donors ---------- */
const Registry=({title,sub,items,setItems,fields,canEdit,empty,idp,log,toast,extra})=>{
 const [f,setF]=useState(null);
 const blank=()=>Object.fromEntries(fields.map(x=>[x.k,x.def||'']));
 const save=()=>{if(!String(f[fields[0].k]||'').trim()){toast('Enter '+fields[0].label.toLowerCase());return;}const it={...f,id:f.id||newId(idp).toLowerCase()};setItems(l=>f.id?l.map(x=>x.id===it.id?it:x):[it,...l]);log&&log(f.id?'Edited '+title.toLowerCase():'Added to '+title.toLowerCase(),title,it[fields[0].k]);toast('Saved');setF(null);};
 const del=()=>{setItems(l=>l.filter(x=>x.id!==f.id));log&&log('Removed from '+title.toLowerCase(),title,f[fields[0].k]);toast('Removed');setF(null);};
 return html`<${Card} title=${title} sub=${sub} right=${canEdit&&html`<${Btn} kind="small" icon="plus" onClick=${()=>setF(blank())}>Add</${Btn}>`}><${Table} empty=${empty||'Nothing recorded yet.'} onRow=${canEdit?r=>setF({...r}):null} cols=${fields.map(x=>({h:x.label,k:x.k,cls:x.num?'num':'',r:x.fmt?r=>x.fmt(r[x.k],r):undefined}))} rows=${items}/>
 <${Modal} open=${!!f} onClose=${()=>setF(null)} title=${f&&f.id?'Edit '+title:'Add to '+title}>${f&&html`<div className="form">${fields.map(x=>html`<${Field} key=${x.k} label=${x.label} id=${'rg'+x.k} wide=${x.wide}>${x.opts?html`<${Sel} id=${'rg'+x.k} value=${f[x.k]} onChange=${v=>setF(o=>({...o,[x.k]:v}))} opts=${x.opts}/>`:html`<${Inp} id=${'rg'+x.k} type=${x.type||'text'} value=${f[x.k]} onChange=${v=>setF(o=>({...o,[x.k]:v}))}/>`}</${Field}>`)}${extra&&extra(f,setF)}
  <div className="form-foot wide">${f.id&&html`<${Btn} kind="danger" onClick=${del}>Remove</${Btn}>`}<${Btn} onClick=${()=>setF(null)}>Cancel</${Btn}><${Btn} kind="primary" onClick=${save}>Save</${Btn}></div></div>`}</${Modal}></${Card}>`;
};

/* ---------- CBO members list: same layout as the paper list Patte already uses ---------- */
const MEM_POS=['Chairman','Vice Chairman','Secretary','Vice Secretary','Treasurer','Member'];
const dobTxt=v=>{const m=/^(\d{4})-(\d{2})-(\d{2})$/.exec(v||'');return m?m[3]+'-'+m[2]+'-'+m[1]:(v||'');};
const memCount=items=>({all:items.length,m:items.filter(x=>x.sex==='M').length,f:items.filter(x=>x.sex==='F').length});
const MembersDoc=({items,pii,onRow})=>{
 const c=memCount(items);
 return html`<div className="paper mem-doc" data-doc="members"><div className="mem-head"><img src="logo-sm.png" alt="Patte Conservation"/><h3>PATTE CONSERVATION CBO MEMBERS LIST</h3><p>Pate Island, Lamu County · As at ${fmtD(new Date())}</p></div>
 <table className="pp-t mem-t"><thead><tr><th className="c">No.</th><th>Name</th><th>ID number</th><th>Contact</th><th>Position</th><th className="c">Sex</th><th>Date of birth</th><th>Signature</th></tr></thead>
 <tbody>${items.length===0?html`<tr><td colSpan="8" className="c">No members recorded yet.</td></tr>`:items.map((r,i)=>html`<tr key=${r.id} className=${onRow?'clk':''} tabIndex=${onRow?0:undefined} onClick=${onRow?()=>onRow(r):undefined} onKeyDown=${onRow?e=>{if(e.key==='Enter')onRow(r);}:undefined}><td className="c">${i+1}.</td><td>${r.name}</td><td>${pii?r.idNo:mask(r.idNo)}</td><td>${r.phone}</td><td>${r.position}</td><td className="c">${r.sex}</td><td>${dobTxt(r.dob)}</td><td className="sg"/></tr>`)}</tbody></table>
 <div className="mem-note"><div>NOTE:</div><div>TOTAL NO. OF ALL MEMBERS = ${c.all}</div><div>TOTAL NO. OF MALE = ${c.m}</div><div>TOTAL NO. OF FEMALE = ${c.f}</div></div>
 <div className="mem-sign"><div>Chairman (name and signature)</div><div>Secretary (name and signature)</div><div>Date</div></div>
 <${DocFoot} text="Generated by POps from the BMUs & Governance members list."/></div>`;
};

/* ---------- BMUs & Governance ---------- */
const repsOf=i=>Array.isArray(i.reps)&&i.reps.length?i.reps:(i.rep?[{name:i.rep,phone:''}]:[]);
const Bmus=()=>{
 const {patrols,can,role,bmuRows,setBmuRows,log,toast,settings}=useApp();
 const pii=piiOk(role,settings);const [me,setMe]=useState(null);const [pvOpen,pvView]=usePrintPreview();const host=useRef(null);const pwa=!!window.POPS_PWA;
 const [tab,setTab]=useState('bmu');const [ed,setEd]=useState(null);const [nb,setNb]=useState(null);
 const admin=can('bmus')==='w';
 const bmu=LOOK.bmu;
 const readCoord=t=>{t=String(t==null?'':t).trim();if(!t)return NaN;if(/[°'"]/.test(t)&&/[NSEW]/i.test(t)){try{return parseDMS(t.toUpperCase().replace(/\s+/g,' '));}catch(e){return NaN;}}return Number(t);};
 const info=id=>bmuRows.find(r=>r.id===id&&!r.kind)||{id};
 const save=()=>{const reps=(ed.reps||[]).filter(r=>r.name.trim());const rec={id:ed.id,reps,rep:reps.map(r=>r.name).join(', '),members:ed.members,activities:ed.activities};setBmuRows(l=>l.some(r=>r.id===ed.id&&!r.kind)?l.map(r=>r.id===ed.id&&!r.kind?rec:r):[...l,rec]);log('Updated BMU profile','BMUs & Governance',bmuName(ed.id));toast('Profile saved');setEd(null);};
 const rows=(k)=>bmuRows.filter(r=>r.kind===k);
 const setK=k=>fn=>setBmuRows(l=>{const mine=l.filter(r=>r.kind===k),rest=l.filter(r=>r.kind!==k);return [...rest,...(typeof fn==='function'?fn(mine):fn).map(x=>({...x,kind:k}))];});
 const mem=rows('member');
 const openMem=r=>{const known=MEM_POS.includes(r.position);setMe({...r,position:known?r.position:(r.position?'Other':'Member'),other:known?'':(r.position||'')});};
 const saveMem=()=>{const x=me;const nm=(x.name||'').trim();if(!nm){toast('Enter the name');return;}if(!x.sex){toast('Choose the sex');return;}const pos=x.position==='Other'?(x.other||'').trim():x.position;if(!pos){toast('Enter the position');return;}
  const idn=(x.idNo||'').trim();if(idn&&mem.some(r=>r.id!==x.id&&(r.idNo||'').trim()===idn)){toast('Another member already has this ID number');return;}
  const rec={id:x.id||newId('mb').toLowerCase(),name:nm,idNo:idn,phone:(x.phone||'').trim(),position:pos,sex:x.sex,dob:x.dob||''};
  setK('member')(l=>x.id?l.map(r=>r.id===rec.id?rec:r):[...l,rec]);log(x.id?'Edited member':'Added member','BMUs & Governance',nm+' ('+pos+')');toast('Member saved');setMe(null);};
 const delMem=()=>{if(!confirm('Remove '+me.name+' from the members list? This is written to the audit trail.'))return;setK('member')(l=>l.filter(r=>r.id!==me.id));log('Removed member','BMUs & Governance',me.name);toast('Member removed');setMe(null);};
 const moveMem=d=>setK('member')(l=>{const i=l.findIndex(r=>r.id===me.id),j=i+d;if(i<0||j<0||j>=l.length)return l;const a=[...l];[a[i],a[j]]=[a[j],a[i]];return a;});
 const memRows=()=>mem.map((r,i)=>[i+1,r.name,pii?r.idNo:mask(r.idNo),r.phone,r.position,r.sex,dobTxt(r.dob)]);
 const memCsv=()=>{saveCSV('patte-cbo-members-list.csv',[['No.','Name','ID number','Contact','Position','Sex','Date of birth']].concat(memRows()));log('Exported members list CSV','BMUs & Governance',mem.length+' members');toast('Members list exported');};
 const memPdf=()=>{const c=memCount(mem);if(!previewPdf('patte-cbo-members-list',{title:'PATTE CONSERVATION CBO MEMBERS LIST',sub:'Pate Island, Lamu County',kpis:[['Total members',c.all],['Male',c.m],['Female',c.f]],head:['No.','Name','ID number','Contact','Position','Sex','Date of birth'],rows:memRows()}))toast('Could not make the PDF');};
 const memPrt=()=>pvOpen(host.current&&host.current.querySelector('.paper'),'CBO members list',()=>log('Printed members list','BMUs & Governance',mem.length+' members'));
 const addBmu=()=>{const nm=(nb.name||'').trim();if(!nm){toast('Enter the BMU name');return;}const id=nm.toLowerCase().replace(/\s*bmu$/,'').replace(/[^a-z0-9]+/g,'-').replace(/^-|-$/g,'');if(!id||BMUS.some(b=>b.id===id)){toast('That BMU is already in the list');return;}
  const la=readCoord(nb.lat),lo=readCoord(nb.lon);setBmuRows(l=>[...l,{id,kind:'bmu',name:nm,lat:Number.isFinite(la)?la:'',lon:Number.isFinite(lo)?lo:''}]);log('Added BMU','BMUs & Governance',nm);toast(nm+' added');setNb(null);};
 const setPos=(b,lat,lon)=>{const la=readCoord(lat),lo=readCoord(lon);if(!Number.isFinite(la)||!Number.isFinite(lo)){toast('Coordinates not understood');return;}setBmuRows(l=>[...l.filter(r=>!(r.kind==='bmupos'&&r.bmu===b.id)),{id:'pos-'+b.id,kind:'bmupos',bmu:b.id,lat:la,lon:lo}]);log('Set BMU map position','BMUs & Governance',b.name);toast('Position saved. It shows on the maps.');};
 const nbPos=b=>b.lat&&b.lon?b.lat.toFixed(4)+', '+b.lon.toFixed(4):'Not placed on the map';
 const core=BMUS.filter(b=>!b.other),others=BMUS.filter(b=>b.other);
 const card=(b)=>{const i=info(b.id);const reps=repsOf(i);return html`<${Card} key=${b.id} title=${b.name} right=${admin&&html`<${Btn} kind="ghost small" onClick=${()=>setEd({id:b.id,reps:reps.length?reps.map(r=>({...r})):[{name:'',phone:''}],members:i.members||'',activities:i.activities||''})}>Edit</${Btn}>`}><${KV} rows=${[['Representatives',reps.length?html`<span>${reps.map(r=>html`<span key=${r.name} className="repl">${r.name}${r.phone?' · '+r.phone:''}</span>`)}</span>`:'Not set'],['Members',i.members||'—'],['Conservation activities',i.activities||'—']]}/></${Card}>`;};
 return html`<div><${PageHead} title="BMUs & Governance" sub="Beach Management Units, certificate, plus Board and committee records"/>
 <${Tabs} value=${tab} onChange=${setTab} tabs=${[['bmu','BMU profiles'],['members','Members list'],['board','Board & committee'],['cert','BMU certificate']]}/>
 ${tab==='bmu'&&html`<div><${Notice} tone="info" title="Always separate">Shanga Ishakani and Shanga Rubu keep their own records, representatives, activities, reports and permissions. They are never merged.</${Notice}>
 <div className="grid3">${core.map(card)}</div>
 <h3 className="mini-h">Other BMUs</h3><p className="muted small">Neighbouring BMUs appear in patrol forms (for joint patrols) and on the maps once a position is entered. Add a BMU that is not listed.</p>
 <div className="grid3">${others.map(b=>html`<${Card} key=${b.id} title=${b.name} right=${admin&&html`<${Btn} kind="ghost small" onClick=${()=>setEd({id:b.id,reps:repsOf(info(b.id)).length?repsOf(info(b.id)).map(r=>({...r})):[{name:'',phone:''}],members:info(b.id).members||'',activities:info(b.id).activities||'',pos:true,lat:b.lat||'',lon:b.lon||''})}>Edit</${Btn}>`}><${KV} rows=${[['Representatives',repsOf(info(b.id)).map(r=>r.name).join(', ')||'Not set'],['Map position',nbPos(b)]]}/></${Card}>`)}</div>
 ${admin&&html`<div className="btnrow"><${Btn} icon="plus" onClick=${()=>setNb({name:'',lat:'',lon:''})}>Add another BMU</${Btn}></div>`}</div>`}
 ${tab==='members'&&html`<div><${Card} title="CBO members list" sub=${admin?'Matches the paper list Patte uses. Tap a row to edit it.':'Matches the paper list Patte uses.'} right=${html`<div className="btnrow">${admin&&html`<${Btn} kind="small primary" icon="plus" id="bt-addmem" onClick=${()=>setMe({name:'',idNo:'',phone:'',position:'Member',other:'',sex:'',dob:''})}>Add member</${Btn}>`}<${Btn} kind="small" icon="eye" onClick=${memPdf}>Preview PDF</${Btn}><${Btn} kind="small" icon="eye" onClick=${memPrt}>Preview and print</${Btn}>${pwa?html`<${Btn} kind="small" icon="download" onClick=${memCsv}>CSV</${Btn}>`:null}</div>`}>
  ${!pii&&html`<p className="muted small"><${Icon} n="lock" s=${12}/> ID numbers are masked for your role.</p>`}
  <div className="pp-wrap" ref=${host}><${MembersDoc} items=${mem} pii=${pii} onRow=${admin?openMem:null}/></div></${Card}></div>`}
 ${tab==='board'&&html`<div className="grid2"><${Registry} title="Structure" sub="Committees, units and reporting lines" idp="st" items=${rows('structure')} setItems=${setK('structure')} canEdit=${admin} log=${log} toast=${toast} empty="No structure recorded yet." fields=${[{k:'unit',label:'Committee or unit'},{k:'head',label:'Head / chair'},{k:'reports',label:'Reports to'},{k:'role',label:'Role and mandate',wide:true}]}/>
 <${Registry} title="Management" sub="Managers and day-to-day responsibilities" idp="mg" items=${rows('management')} setItems=${setK('management')} canEdit=${admin} log=${log} toast=${toast} empty="No management team recorded yet." fields=${[{k:'name',label:'Name'},{k:'position',label:'Position'},{k:'phone',label:'Phone'},{k:'duties',label:'Responsibilities',wide:true}]}/>
 <${Registry} title="Meetings and resolutions" idp="mt" items=${rows('meeting')} setItems=${setK('meeting')} canEdit=${admin} log=${log} toast=${toast} fields=${[{k:'title',label:'Meeting'},{k:'date',label:'Date',type:'date'},{k:'resolution',label:'Resolution',wide:true}]}/>
 <${Registry} title="Action points" idp="ac" items=${rows('action')} setItems=${setK('action')} canEdit=${admin} log=${log} toast=${toast} fields=${[{k:'action',label:'Action'},{k:'deadline',label:'Deadline',type:'date'},{k:'status',label:'Status',opts:['Open','In progress','Done'],def:'Open',fmt:v=>html`<${Chip} t=${v}/>`}]}/>
 <${Card} title="Confidential documents"><p className="muted">Board minutes and governance documents stay internal. They are never shared with the public website or with partners automatically.</p></${Card}></div>`}
 ${tab==='cert'&&html`<div className="grid2"><${Card} title="BMU certificate" sub="Registration and co-management details">${bmu?html`<${KV} rows=${[['BMU',bmu.name],['Certificate point',html`<span className="mono">${bmu.certificate_point.lat}, ${bmu.certificate_point.lon}</span>`],['Co-management area',bmu.co_management_area]]}/>`:html`<p className="muted">No certificate details loaded.</p>`}</${Card}></div>`}
 <${Modal} open=${!!me} onClose=${()=>setMe(null)} title=${me&&me.id?'Edit member':'Add member'}>${me&&html`<div className="form">
  <${Field} label="Full name" id="mmn" wide=${true}><${Inp} id="mmn" value=${me.name} onChange=${v=>setMe(o=>({...o,name:v}))}/></${Field}>
  <${Field} label="ID number" id="mmi"><${Inp} id="mmi" value=${me.idNo||''} onChange=${v=>setMe(o=>({...o,idNo:v}))}/></${Field}>
  <${Field} label="Contact (phone)" id="mmc"><${Inp} id="mmc" type="tel" value=${me.phone||''} onChange=${v=>setMe(o=>({...o,phone:v}))} placeholder="07xx xxx xxx"/></${Field}>
  <${Field} label="Position" id="mmp"><${Sel} id="mmp" value=${me.position} onChange=${v=>setMe(o=>({...o,position:v}))} opts=${[...MEM_POS,'Other']}/></${Field}>
  ${me.position==='Other'&&html`<${Field} label="Type the position" id="mmo"><${Inp} id="mmo" value=${me.other||''} onChange=${v=>setMe(o=>({...o,other:v}))}/></${Field}>`}
  <${Field} label="Sex" id="mms"><${Sel} id="mms" value=${me.sex||''} onChange=${v=>setMe(o=>({...o,sex:v}))} opts=${[['','Choose'],['M','Male (M)'],['F','Female (F)']]}/></${Field}>
  <${Field} label="Date of birth" id="mmd"><${Inp} id="mmd" type="date" value=${me.dob||''} onChange=${v=>setMe(o=>({...o,dob:v}))}/></${Field}>
  <div className="form-foot wide">${me.id&&html`<${Btn} kind="danger" onClick=${delMem}>Remove</${Btn}>`}${me.id&&html`<${Btn} kind="small" onClick=${()=>moveMem(-1)}>Move up</${Btn}><${Btn} kind="small" onClick=${()=>moveMem(1)}>Move down</${Btn}>`}<${Btn} onClick=${()=>setMe(null)}>Cancel</${Btn}><${Btn} kind="primary" onClick=${saveMem}>Save</${Btn}></div></div>`}</${Modal}>
 ${pvView}
 <${Modal} open=${!!nb} onClose=${()=>setNb(null)} title="Add another BMU">${nb&&html`<div className="form"><${Field} label="BMU name" id="nbn" wide=${true}><${Inp} id="nbn" value=${nb.name} onChange=${v=>setNb(o=>({...o,name:v}))}/></${Field}><${Field} label="Latitude (optional)" id="nbla"><${Inp} id="nbla" value=${nb.lat} onChange=${v=>setNb(o=>({...o,lat:v}))} placeholder="-2.1500"/></${Field}><${Field} label="Longitude (optional)" id="nblo"><${Inp} id="nblo" value=${nb.lon} onChange=${v=>setNb(o=>({...o,lon:v}))} placeholder="41.0500"/></${Field}><div className="form-foot wide"><${Btn} onClick=${()=>setNb(null)}>Cancel</${Btn}><${Btn} kind="primary" onClick=${addBmu}>Add BMU</${Btn}></div></div>`}</${Modal}>
 <${Modal} open=${!!ed} onClose=${()=>setEd(null)} title=${ed?'Edit '+bmuName(ed.id):''}>${ed&&html`<div className="form"><div className="field wide"><label>Representatives</label>${ed.reps.map((r,k)=>html`<div className="reprow" key=${k}><input aria-label=${'Representative '+(k+1)+' name'} placeholder="Name" value=${r.name} onChange=${e=>{const v=e.target.value;setEd(o=>({...o,reps:o.reps.map((x,j)=>j===k?{...x,name:v}:x)}));}}/><input aria-label=${'Representative '+(k+1)+' phone'} placeholder="Phone" value=${r.phone||''} onChange=${e=>{const v=e.target.value;setEd(o=>({...o,reps:o.reps.map((x,j)=>j===k?{...x,phone:v}:x)}));}}/><button type="button" className="link" onClick=${()=>setEd(o=>({...o,reps:o.reps.filter((x,j)=>j!==k)}))}>Remove</button></div>`)}<${Btn} kind="small" icon="plus" onClick=${()=>setEd(o=>({...o,reps:[...o.reps,{name:'',phone:''}]}))}>Add representative</${Btn}></div>
 <${Field} label="Registered members" id="bm"><${Inp} id="bm" value=${ed.members} onChange=${v=>setEd(o=>({...o,members:v}))}/></${Field}><${Field} label="Conservation activities" id="ba" wide=${true}><${Inp} id="ba" value=${ed.activities} onChange=${v=>setEd(o=>({...o,activities:v}))}/></${Field}>
 ${ed.pos&&html`<${Field} label="Map latitude" id="bpla"><${Inp} id="bpla" value=${ed.lat} onChange=${v=>setEd(o=>({...o,lat:v}))}/></${Field}><${Field} label="Map longitude" id="bplo"><${Inp} id="bplo" value=${ed.lon} onChange=${v=>setEd(o=>({...o,lon:v}))}/></${Field}>`}
 <div className="form-foot wide"><${Btn} onClick=${()=>setEd(null)}>Cancel</${Btn}><${Btn} kind="primary" onClick=${()=>{if(ed.pos&&ed.lat!==''&&ed.lon!=='')setPos(BMUS.find(b=>b.id===ed.id),ed.lat,ed.lon);save();}}>Save</${Btn}></div></div>`}</${Modal}></div>`;
};

/* ---------- Stakeholders & Partners ---------- */
const SHAREABLE=['Incident referrals','Patrol summaries','Coral monitoring summary','Quarterly impact report'];
const Partners=()=>{
 const {can,log,toast,partners,setPartners}=useApp();
 const write=can('partners')==='w';
 return html`<div><${PageHead} title="Stakeholders & Partners" sub="Directory, engagement history and explicitly shared information"/>
 <${Notice} tone="info" title="Nothing is shared by default">External partners only see items the Super Admin has chosen to share with them.</${Notice}>
 <${Registry} title="Partners" idp="pt" items=${partners} setItems=${setPartners} canEdit=${write} log=${log} toast=${toast} empty="No partners recorded yet." fields=${[{k:'name',label:'Organisation'},{k:'type',label:'Type',opts:['Government','NGO','Funder','Community','Business','Research'],def:'NGO'},{k:'contact',label:'Contact'},{k:'eng',label:'Latest engagement'}]}
  extra=${(f,setF)=>html`<div className="field wide"><label>Information shared with this partner</label><ul className="sharelist">${SHAREABLE.map(it=>html`<li key=${it}><span>${it}</span><${Toggle} on=${(f.shared||[]).includes(it)} onChange=${()=>setF(o=>({...o,shared:(o.shared||[]).includes(it)?o.shared.filter(x=>x!==it):[...(o.shared||[]),it]}))} label=${'Share '+it}/></li>`)}</ul></div>`}/></div>`;
};

/* ---------- Tourism and Finance share one entry form. The first choice is what kind of entry it is. ---------- */
const bmuL=(id,o)=>id==='other'?(o||'Other'):id?bmuName(id):'—';
const moveOf=t=>(t.fromBmu||t.dest)?(t.fromBmu?bmuL(t.fromBmu,t.fromOther):'—')+' → '+(t.dest||'—'):'—';
/* one receipt (photo or PDF) for a record. It is saved inside the record, so it also works with no signal and is sent with the record later. */
const ReceiptPick=({value,onChange,id})=>{
 const {toast}=useApp();const [busy,setBusy]=useState(false);
 const pick=async e=>{const f=e.target.files[0];e.target.value='';if(!f)return;setBusy(true);
  try{
   if(f.type==='application/pdf'){if(f.size>3*1024*1024)throw new Error('PDF is larger than 3 MB. Take a photo of the receipt instead.');const url=await new Promise((ok,no)=>{const r=new FileReader();r.onload=()=>ok(r.result);r.onerror=()=>no(new Error('Could not read the file'));r.readAsDataURL(f);});onChange({url,name:f.name,mime:f.type});}
   else if(/^image\//.test(f.type)){const url=await shrink(f,1400,.8);onChange({url,name:f.name||'receipt.jpg',mime:'image/jpeg'});}
   else throw new Error('Choose a photo or a PDF');
  }catch(er){toast(er.message||'Could not add the receipt');}
  setBusy(false);};
 return html`<div className="rcpt">${value&&value.url?html`<span className="rcpt-v">${/pdf/.test(value.mime||'')?html`<${FileLink} f=${value}>PDF: ${value.name||'receipt'}</${FileLink}>`:html`<${FileLink} f=${value}><img src=${value.url} alt="Receipt"/></${FileLink}>`}<button type="button" className="btn small" onClick=${()=>onChange(null)}>Remove</button></span>`:null}<label className=${'btn small'+(busy?' disabled':'')} htmlFor=${id}>${busy?'Adding…':value&&value.url?'Replace receipt':'Add receipt (photo or PDF)'}<input id=${id} type="file" accept="image/*,application/pdf" hidden onChange=${pick} disabled=${busy}/></label></div>`;
};
const RcptLink=({r})=>r&&r.url?(/pdf/.test(r.mime||'')?html`<${FileLink} f=${r}>Preview receipt (PDF)</${FileLink}>`:html`<${FileLink} f=${r}><img className="rcpt-img" src=${r.url} alt="Receipt"/></${FileLink}>`):'—';
const money=(a,c)=>c==='USD'?'USD '+Math.round(a).toLocaleString('en-US'):KES(a);
const FIN_IN=['Donations','Grants','Project funding','Tourism income','Conservation fees'],FIN_EX=['Patrol expenses','Fuel','Boat maintenance','Staff expenses','Conservation activities','Project expenses','Equipment','Administration'];
const VTYPES=[['guest','Guest (tourist)'],['bmu','BMU member'],['other','Other']];
const EntryModal=({open,onClose,start,item})=>{
 const {role,tour,setTour,fin,setFin,log,toast,user,can}=useApp();
 const canT=can('tourism')==='w',canF=can('finance')==='w';
 const fees=LOOK.fees||[];
 const mkT=()=>({id:'',name:'',vtype:'guest',vother:'',cat:'Domestic',nat:'Kenya',n:'1',act:'Snorkelling',dest:'Iweni LMMA',vessel:'',vreg:'',captain:'',fromBmu:'',fromOther:'',rcpt:null,arr:isoToday(),guide:'',boats:'1',fee:fees[0]?fees[0].code:'',charge:fees[0]?String(fees[0].amount):'',cur:fees[0]?fees[0].currency:'KES',contact:''});
 const mkF=()=>({id:'',rcpt:null,type:'Expense',cat:FIN_EX[0],desc:'',amt:'',ref:'',date:isoToday()});
 const [kind,setKind]=useState('tourism');const [t,setT]=useState(mkT());const [f,setF]=useState(mkF());
 useEffect(()=>{if(!open)return;if(item){setKind(item._k);if(item._k==='tourism')setT({...mkT(),...item,n:String(item.n),charge:String(item.charge)});else setF({...mkF(),...item,amt:String(item.amt)});}else{setKind(start==='finance'&&canF?'finance':canT?'tourism':'finance');setT(mkT());setF(mkF());}},[open,item&&item.id,start]);
 const chargeFor=(o,code,n,bt)=>{const x=fees.find(y=>y.code===code);if(!x)return o.charge;return String(x.amount*(x.per==='boat'?(+bt||1):x.per==='group'?1:(+n||1)));};
 const pickFee=code=>{const x=fees.find(y=>y.code===code);setT(o=>({...o,fee:code,cur:x?x.currency:o.cur,charge:chargeFor(o,code,o.n,o.boats)}));};
 const feeX=fees.find(y=>y.code===t.fee);
 const saveT=sub=>{if(!t.name.trim()){toast('Enter the visitor or group name');return;}if(!(+t.n>0)){toast('Enter the number of guests');return;}if(t.vtype==='other'&&!t.vother.trim()){toast('Say what kind of visitor this is');return;}if(t.fromBmu==='other'&&!t.fromOther.trim()){toast('Type the name of the place the boat moved from');return;}
  const id=t.id||newId('BK');const old=tour.find(x=>x.id===id);const fx=fees.find(y=>y.code===t.fee);const rec={...(old||{}),...t,vessel:t.vessel.trim(),vreg:t.vreg.trim().toUpperCase(),captain:(t.captain||'').trim(),id,n:+t.n,boats:fx&&fx.per==='boat'?(+t.boats||1):0,feeLabel:fx?fx.label:'Other',feePer:fx?fx.per:'',charge:+t.charge||0,recv:old?old.recv:0,method:old?old.method:'',tx:old?old.tx:'',receipt:old?old.receipt:'',recon:old?old.recon:'',by:old?old.by:user,status:sub?'Unpaid':'Draft'};
  const d=new Date(t.arr+'T12:00:00');rec.arrLabel=isNaN(d)?t.arr:pad(d.getDate())+' '+['Jan','Feb','Mar','Apr','May','Jun','Jul','Aug','Sep','Oct','Nov','Dec'][d.getMonth()]+' '+d.getFullYear();
  setTour(l=>old?l.map(x=>x.id===id?rec:x):[rec,...l]);log(sub?'Submitted visitor entry':'Saved visitor entry as draft','Tourism',id);toast(sub?id+' recorded. You can now record payments.':'Draft '+id+' saved. You can edit it and submit later.');onClose();};
 const saveF=sub=>{const a=+f.amt;if(!a||!f.desc.trim()){toast('Enter a description and an amount');return;}const id=f.id||newId('FN');const old=fin.find(x=>x.id===id);
  const rec={...(old||{}),id,date:f.date,type:f.type,cat:f.cat,desc:f.desc,amt:a,ref:f.ref,receipt:old?old.receipt:'',rcpt:f.rcpt||null,by:old?old.by:user,status:sub?'Submitted':'Draft'};
  setFin(l=>old?l.map(x=>x.id===id?rec:x):[rec,...l]);log(sub?'Submitted finance entry for approval':'Saved finance entry as draft','Finance',id);toast(sub?id+' sent to the approver.':'Draft '+id+' saved. You can edit it and submit later.');onClose();};
 const both=canT&&canF&&!item;
 return html`<${Modal} open=${open} onClose=${onClose} title=${item?'Edit draft':'New entry'}>
 ${both&&html`<div className="seg" role="radiogroup" aria-label="Entry type"><button type="button" role="radio" aria-checked=${kind==='tourism'} className=${'segb '+(kind==='tourism'?'on':'')} onClick=${()=>setKind('tourism')}>Tourist or visitor entry</button><button type="button" role="radio" aria-checked=${kind==='finance'} className=${'segb '+(kind==='finance'?'on':'')} onClick=${()=>setKind('finance')}>Finance entry</button></div>`}
 ${kind==='tourism'?html`<div className="form">
  <${Field} label="Visitor or group name" id="tn" wide=${true}><${Inp} id="tn" value=${t.name} onChange=${v=>setT(o=>({...o,name:v}))}/></${Field}>
  <${Field} label="Visitor type" id="tvt"><${Sel} id="tvt" value=${t.vtype} onChange=${v=>setT(o=>({...o,vtype:v}))} opts=${VTYPES}/></${Field}>
  ${t.vtype==='other'&&html`<${Field} label="Say what kind" id="tvo"><${Inp} id="tvo" value=${t.vother} onChange=${v=>setT(o=>({...o,vother:v}))}/></${Field}>`}
  <${Field} label="Category" id="tc"><${Sel} id="tc" value=${t.cat} onChange=${v=>setT(o=>({...o,cat:v}))} opts=${['Local','Domestic','International']}/></${Field}>
  <${Field} label="Nationality" id="tnat"><${Inp} id="tnat" value=${t.nat} onChange=${v=>setT(o=>({...o,nat:v}))}/></${Field}>
  <${Field} label="Number of guests" id="tg"><${Inp} id="tg" type="number" value=${t.n} onChange=${v=>setT(o=>({...o,n:v,charge:chargeFor(o,o.fee,v,o.boats)}))}/></${Field}>
  ${feeX&&feeX.per==='boat'&&html`<${Field} label="Number of boats" id="tbo"><${Inp} id="tbo" type="number" value=${t.boats} onChange=${v=>setT(o=>({...o,boats:v,charge:chargeFor(o,o.fee,o.n,v)}))}/></${Field}>`}
  <${Field} label="Activity" id="ta"><${Sel} id="ta" value=${t.act} onChange=${v=>setT(o=>({...o,act:v}))} opts=${['Snorkelling','Diving','Boat trip','Beach visit','Research','Filming','Other']}/></${Field}>
  <${Field} label="Destination" id="td"><${Inp} id="td" value=${t.dest} onChange=${v=>setT(o=>({...o,dest:v}))}/></${Field}>
  <h4 className="wide mini-h">Vessel and movement</h4>
  <${Field} label="Vessel name (type it)" id="tvn"><${Inp} id="tvn" value=${t.vessel} onChange=${v=>setT(o=>({...o,vessel:v}))} placeholder="e.g. Mihreen"/></${Field}>
  <${Field} label="Vessel registration (type it)" id="tvr"><${Inp} id="tvr" value=${t.vreg} onChange=${v=>setT(o=>({...o,vreg:v}))} placeholder="e.g. LFB 3817"/></${Field}>
  <${Field} label="Captain" id="tcp"><${Inp} id="tcp" value=${t.captain||''} onChange=${v=>setT(o=>({...o,captain:v}))} placeholder="Name of the boat captain"/></${Field}>
  <${Field} label="Moved from (BMU)" id="tfb"><${Sel} id="tfb" value=${t.fromBmu} onChange=${v=>setT(o=>({...o,fromBmu:v}))} opts=${[['','Not stated'],...BMUS.map(b=>[b.id,b.name]),['other','Other (type the name)']]}/></${Field}>
  ${t.fromBmu==='other'&&html`<${Field} label="From, name" id="tfo"><${Inp} id="tfo" value=${t.fromOther} onChange=${v=>setT(o=>({...o,fromOther:v}))}/></${Field}>`}
  <${Field} label="Arrival date" id="tar"><${Inp} id="tar" type="date" value=${t.arr} onChange=${v=>setT(o=>({...o,arr:v}))}/></${Field}>
  <${Field} label="Guide (optional)" id="tgd"><${Inp} id="tgd" value=${t.guide} onChange=${v=>setT(o=>({...o,guide:v}))} placeholder="Leave empty if no guide is assigned"/></${Field}>
  <${Field} label="Fee" id="tf"><${Sel} id="tf" value=${t.fee} onChange=${pickFee} opts=${[...fees.map(x=>[x.code,x.label+' ('+x.currency+' '+x.amount.toLocaleString('en-US')+(x.per==='boat'?' per boat':x.per==='group'?' per group':' per person')+')']),['','Other amount']]}/></${Field}>
  <${Field} label=${'Amount to charge ('+t.cur+')'} id="tch"><${Inp} id="tch" type="number" value=${t.charge} onChange=${v=>setT(o=>({...o,charge:v}))}/></${Field}>
  <${Field} label="Contact phone or email" id="tct"><${Inp} id="tct" value=${t.contact} onChange=${v=>setT(o=>({...o,contact:v}))}/></${Field}>
  <${Field} label="Receipt (optional)" id="trc" wide=${true}><${ReceiptPick} id="trcf" value=${t.rcpt} onChange=${x=>setT(o=>({...o,rcpt:x}))}/></${Field}>
  <div className="form-foot wide"><${Btn} onClick=${onClose}>Cancel</${Btn}><${Btn} onClick=${()=>saveT(false)}>Save as draft</${Btn}><${Btn} kind="primary" onClick=${()=>saveT(true)}>Submit</${Btn}></div></div>`
 :html`<div className="form">
  <${Field} label="Type" id="ft"><${Sel} id="ft" value=${f.type} onChange=${v=>setF(o=>({...o,type:v,cat:v==='Income'?FIN_IN[0]:FIN_EX[0]}))} opts=${['Income','Expense']}/></${Field}>
  <${Field} label="Category" id="fc"><${Sel} id="fc" value=${f.cat} onChange=${v=>setF(o=>({...o,cat:v}))} opts=${f.type==='Income'?FIN_IN:FIN_EX}/></${Field}>
  <${Field} label="Date" id="fdt"><${Inp} id="fdt" type="date" value=${f.date} onChange=${v=>setF(o=>({...o,date:v}))}/></${Field}>
  <${Field} label="Amount (KES)" id="fa"><${Inp} id="fa" type="number" value=${f.amt} onChange=${v=>setF(o=>({...o,amt:v}))}/></${Field}>
  <${Field} label="Description" id="fd" wide=${true}><${Inp} id="fd" value=${f.desc} onChange=${v=>setF(o=>({...o,desc:v}))}/></${Field}>
  <${Field} label="Payment reference or receipt no." id="fr" wide=${true}><${Inp} id="fr" value=${f.ref} onChange=${v=>setF(o=>({...o,ref:v}))}/></${Field}>
  <${Field} label="Receipt (photo or PDF)" id="frc" wide=${true}><${ReceiptPick} id="frcf" value=${f.rcpt} onChange=${x=>setF(o=>({...o,rcpt:x}))}/></${Field}>
  <p className="muted small wide">A finance entry is checked and approved by the Board. Entering it never approves it.</p>
  <div className="form-foot wide"><${Btn} onClick=${onClose}>Cancel</${Btn}><${Btn} onClick=${()=>saveF(false)}>Save as draft</${Btn}><${Btn} kind="primary" onClick=${()=>saveF(true)}>Submit for approval</${Btn}></div></div>`}</${Modal}>`;
};

const Tourism=({tab})=>{
 const {tour:tour0,setTour,log,toast,can,role}=useApp();
 /* paid visits from the Payments module (website and portal) join the visitor records. Nothing is copied: they are read from the payments, so they cannot go out of step. */
 const [pays,setPays]=useState([]);const [fl,setFl]=useState({from:'',to:'',bmu:'',boat:''});const [payOpen,setPayOpen]=useState(null);const [prev,setPrev]=useState(false);const [pvOpen,pvView]=usePrintPreview();const prevHost=useRef(null);
 const loadPays=useCallback(()=>{api('GET','/payments?status=all&source=fees&limit=2000').then(o=>setPays(o.payments||[])).catch(()=>setPays([]));},[]);
 useEffect(()=>{loadPays();},[]);
 const payTour=pays.filter(p=>(p.status==='success'||p.status==='reversed')&&p.source==='fees').map(p=>{const v=p.visit||{};const n=v.guests||(p.items||[]).filter(i=>i.group!=='Boat hire').reduce((a,i)=>a+(+i.qty||0),0)||1;const iso=(p.visit_date||String(p.paid_at||'').slice(0,10));return {id:p.receipt_no||p.reference,_pay:p.reference,name:p.payer_name||'Visitor',vtype:v.vtype||'guest',vother:v.vother||'',cat:v.category||((p.items||[]).some(i=>/^NR_|DIV_NR/.test(i.id)||/^Non/i.test(i.group))?'International':'Domestic'),nat:v.nationality||'',n,act:v.activity||'Conservation fees',dest:v.destination||'',vessel:p.vessel||'',vreg:v.reg||'',captain:v.captain||'',fromBmu:v.bmu||'',fromOther:v.bmuOther||'',arr:iso,charge:p.amount,recv:p.net,cur:'KES',status:p.status==='reversed'?'Refunded':'Paid',receipt:p.receipt_no||'',method:p.method_label,tx:p.instrument||'',recon:p.fin_ref?'Reconciled':'In Payments',by:p.entered_by||(p.origin==='staff'?'Staff':'Website'),contact:p.phone||p.email||'',boats:(p.items||[]).filter(i=>i.group==='Boat hire').reduce((a,i)=>a+(+i.qty||0),0),feeLabel:(p.items||[]).filter(i=>i.group==='Boat hire').map(i=>i.label)[0]||'',guide:''};});
 const allTour=[...tour0,...payTour];
 const inRange=t=>{const d=String(t.arr||'').slice(0,10);return (!fl.from||d>=fl.from)&&(!fl.to||d<=fl.to);};
 const bmuKey=t=>t.fromBmu==='other'?'other':(t.fromBmu||'');
 const tour=allTour.filter(t=>inRange(t)&&(!fl.bmu||bmuKey(t)===fl.bmu)&&(!fl.boat||(t.vessel||'')===fl.boat));
 const boatNames=[...new Set(allTour.map(t=>(t.vessel||'').trim()).filter(Boolean))].sort();
 const tourRows=tour.filter(t=>t.status!=='Draft'&&t.status!=='Cancelled').map(t=>[t.id,t.arr,t.name,(VTYPES.find(v=>v[0]===t.vtype)||[0,t.vother||'Other'])[1],t.cat,t.nat,t.n,t.act,t.dest,t.vessel,t.vreg,t.captain,t.fromBmu?bmuL(t.fromBmu,t.fromOther):'',t.status,t.cur+' '+(+t.charge||0),t.cur+' '+(+t.recv||0),t.receipt,t.method||'']);
 const TH=['Record','Date','Visitor or group','Type','Category','Nationality','Guests','Activity','Destination','Vessel','Registration','Captain','From (BMU)','Status','Charged','Received','Receipt','Method'];
 const csvT=()=>{saveCSV('visitors-and-boats'+(fl.from?'-from-'+fl.from:'')+(fl.to?'-to-'+fl.to:'')+'.csv',[TH,...tourRows]);log('Exported visitor records CSV','Tourism',tourRows.length+' records');toast('Visitor records exported');};
 const [open,setOpen]=useState(null);const [mk,setMk]=useState(false);const [ed,setEd]=useState(null);const [shown,setShown]=useState(false);
 const [pay,setPay]=useState({amt:'',method:'M-Pesa',tx:''});const write=can('tourism')==='w';
 const cur=open&&allTour.find(t=>t.id===open);
 const record=()=>{const a=+pay.amt;if(!a){toast('Enter the amount received');return;}const recv=cur.recv+a;const st=recv>=cur.charge?'Paid':'Partially paid';const rc=newId('RC');setTour(t=>t.map(x=>x.id===cur.id?{...x,recv,status:st,method:pay.method,tx:pay.tx,receipt:rc,recon:'Awaiting reconciliation'}:x));log('Recorded payment','Tourism',cur.id+' '+money(a,cur.cur));toast('Payment recorded. Receipt '+rc);setPay({amt:'',method:'M-Pesa',tx:''});};
 const cancel=()=>{setTour(t=>t.map(x=>x.id===cur.id?{...x,status:'Cancelled'}:x));log('Cancelled booking','Tourism',cur.id);toast(cur.id+' cancelled');};
 const del=()=>{setTour(t=>t.filter(x=>x.id!==cur.id));setOpen(null);log('Deleted draft','Tourism',cur.id);toast('Draft deleted');};
 const delAny=()=>{if(!confirm('Delete '+cur.id+' permanently? This is written to the audit trail.'))return;setTour(t=>t.filter(x=>x.id!==cur.id));setOpen(null);log('Deleted record','Tourism',cur.id);toast('Record deleted');};
 const byCat={};tour.filter(t=>t.status!=='Draft'&&t.status!=='Cancelled').forEach(t=>byCat[t.cat]=(byCat[t.cat]||0)+t.n);const byAct={};tour.forEach(t=>{if(t.cur!=='USD')byAct[t.act]=(byAct[t.act]||0)+t.recv;});
 const months={};tour.filter(t=>t.status!=='Draft'&&t.status!=='Cancelled'&&t.arr).forEach(t=>{const m=String(t.arr).slice(0,7);months[m]=(months[m]||0)+t.n;});
 const mk6=Object.keys(months).sort().slice(-8).map(m=>[m.slice(5)+'/'+m.slice(2,4),months[m]]);
 const live=tour.filter(t=>t.status!=='Draft'&&t.status!=='Cancelled');const byGAct={},byNat={},byBoat={};live.forEach(t=>{byGAct[t.act]=(byGAct[t.act]||0)+t.n;byNat[t.nat||'Not stated']=(byNat[t.nat||'Not stated']||0)+t.n;if(+t.boats)byBoat[t.feeLabel||'Boat']=(byBoat[t.feeLabel||'Boat']||0)+(+t.boats);});
 const outst=tour.filter(t=>['Partially paid','Unpaid'].includes(t.status)&&t.cur!=='USD').reduce((a,t)=>a+t.charge-t.recv,0);
 return html`<div>${write&&html`<div className="btnrow"><${Btn} kind="primary" icon="plus" onClick=${()=>{setEd(null);setMk(true);}}>New visitor entry</${Btn}></div>`}
 <${Card} title="Filter and export" sub="Paid visits from the website and from Take a payment are included here automatically."><div className="form"><${Field} label="From date" id="tf-f"><${Inp} id="tf-f" type="date" value=${fl.from} onChange=${v=>setFl(o=>({...o,from:v}))}/></${Field}><${Field} label="To date" id="tf-t"><${Inp} id="tf-t" type="date" value=${fl.to} onChange=${v=>setFl(o=>({...o,to:v}))}/></${Field}><${Field} label="BMU (moved from)" id="tf-b"><${Sel} id="tf-b" value=${fl.bmu} onChange=${v=>setFl(o=>({...o,bmu:v}))} opts=${[['','All BMUs'],...BMUS.map(b=>[b.id,b.name]),['other','Other']]}/></${Field}><${Field} label="Boat" id="tf-bt"><${Sel} id="tf-bt" value=${fl.boat} onChange=${v=>setFl(o=>({...o,boat:v}))} opts=${[['','All boats'],...boatNames]}/></${Field}></div>
  <div className="btnrow"><${Btn} kind="small" onClick=${()=>setFl({from:'',to:'',bmu:'',boat:''})}>Clear filters</${Btn}><${Btn} kind="small" icon="eye" onClick=${()=>setPrev(v=>!v)}>${prev?'Hide preview':'Preview'}</${Btn}><${Btn} kind="small" icon="download" onClick=${csvT}>Download CSV</${Btn}><span className="muted small">${tourRows.length} record${tourRows.length===1?'':'s'} shown</span></div>
  ${prev&&html`<div className="pp-wrap" ref=${prevHost}><div className="paper land" data-doc="visitors"><div className="pp-vh"><b>Visitors and boats</b><span>${fl.from||'start'} to ${fl.to||'today'}${fl.bmu?' · '+(fl.bmu==='other'?'Other BMUs':bmuName(fl.bmu)):''}${fl.boat?' · '+fl.boat:''}</span></div><table className="pp-t"><thead><tr>${['Date','Visitor or group','Type','Guests','Activity','Vessel','Captain','From','Status','Received','Receipt'].map(h=>html`<th key=${h}>${h}</th>`)}</tr></thead><tbody>${tourRows.map((r,i)=>html`<tr key=${i}><td>${r[1]}</td><td>${r[2]}</td><td>${r[3]}</td><td>${r[6]}</td><td>${r[7]}</td><td>${r[9]}${r[10]?' ('+r[10]+')':''}</td><td>${r[11]}</td><td>${r[12]}</td><td>${r[13]}</td><td>${r[15]}</td><td>${r[16]}</td></tr>`)}${tourRows.length===0&&html`<tr><td colSpan="11">No records in this range.</td></tr>`}</tbody></table><${DocFoot} text=${'Generated by POps from Tourism & Finance. '+tourRows.length+' records.'}/></div></div><div className="btnrow"><${Btn} kind="small" icon="eye" onClick=${()=>pvOpen(prevHost.current&&prevHost.current.querySelector('.paper'),'Visitors and boats',()=>log('Printed visitor records','Tourism',tourRows.length+' records'))}>Preview and print</${Btn}></div>`}
  ${pvView}</${Card}>
 ${tab==='book'&&html`<${Card}><${Table} exp="Visitors and boats" find=${true} empty="No visitors recorded yet." sel=${open} onRow=${r=>{setOpen(r.id);setShown(false);}} cols=${[{h:'Booking',k:'id',cls:'mono'},{h:'Visitor or group',k:'name'},{h:'Type',k:'vtype',r:r=>r.vtype==='other'?(r.vother||'Other'):(VTYPES.find(v=>v[0]===r.vtype)||[0,''])[1]},{h:'Guests',k:'n',cls:'num'},{h:'Vessel',k:'vessel',r:r=>(r.vessel||'—')+(r.vreg?' ('+r.vreg+')':'')},{h:'Captain',k:'captain',r:r=>r.captain||'—'},{h:'Movement',k:'mv',r:moveOf},{h:'Activity',k:'act'},{h:'Arrival',k:'arr'},{h:'Charged',k:'charge',cls:'num',r:r=>money(r.charge,r.cur)},{h:'Received',k:'recv',cls:'num',r:r=>money(r.recv,r.cur)},{h:'Status',k:'status',r:r=>html`<${Chip} t=${r.status}/>`}]} rows=${tour}/></${Card}>`}
 ${tab==='rep'&&html`<div className="grid2"><${Card} title="Visitors per month">${mk6.length?html`<${BarChart} data=${mk6}/>`:html`<p className="muted">No visits recorded yet.</p>`}</${Card}><${Card} title="Guests by category">${Object.keys(byCat).length?html`<${HBars} data=${Object.entries(byCat)}/>`:html`<p className="muted">Nothing yet.</p>`}</${Card}><${Card} title="Income by activity" sub="Amount received, KES">${Object.values(byAct).some(v=>v>0)?html`<${HBars} data=${Object.entries(byAct).filter(a=>a[1]>0)} fmt=${KES} color="var(--c3)"/>`:html`<p className="muted">No payments yet.</p>`}</${Card}><${Card} title="Totals"><div className="kpis small"><${Kpi} label="Guests" value=${String(Object.values(byCat).reduce((a,b)=>a+b,0))}/><${Kpi} label="Bookings" value=${String(tour.filter(t=>t.status!=='Draft'&&t.status!=='Cancelled').length)}/><${Kpi} label="Boats paid for" value=${String(tour.filter(t=>t.status!=='Draft'&&t.status!=='Cancelled').reduce((a,t)=>a+(+t.boats||0),0))}/><${Kpi} label="Outstanding (KES bookings)" value=${KES(outst)}/></div></${Card}><${Card} title="Guests by activity">${Object.keys(byGAct).length?html`<${HBars} data=${Object.entries(byGAct)}/>`:html`<p className="muted">Nothing yet.</p>`}</${Card}><${Card} title="Guests by nationality">${Object.keys(byNat).length?html`<${HBars} data=${Object.entries(byNat).sort((a,b)=>b[1]-a[1]).slice(0,8)}/>`:html`<p className="muted">Nothing yet.</p>`}</${Card}><${Card} title="Boat charges" sub="Number of boats by type">${Object.keys(byBoat).length?html`<${HBars} data=${Object.entries(byBoat)}/>`:html`<p className="muted">No per-boat charges yet.</p>`}</${Card}></div>`}
 <${Drawer} open=${!!cur} onClose=${()=>setOpen(null)} title=${cur?cur.name:''} sub=${cur?cur.id+' · '+cur.act:''} foot=${cur&&cur._pay?html`<${Btn} kind="primary" onClick=${()=>setPayOpen(cur._pay)}>Open payment record (receipt, refund)</${Btn}>`:cur&&cur.status==='Draft'&&write?html`<span className="btnrow"><${Btn} kind="danger" onClick=${del}>Delete draft</${Btn}><${Btn} kind="primary" onClick=${()=>{setEd({...cur,_k:'tourism'});setMk(true);}}>Edit draft</${Btn}></span>`:cur&&role==='admin'?html`<${Btn} kind="danger" onClick=${delAny}>Delete record</${Btn}>`:null}>${cur&&html`<${KV} rows=${[['Visitor type',cur.vtype==='other'?cur.vother||'Other':(VTYPES.find(v=>v[0]===cur.vtype)||[0,''])[1]],['Category',cur.cat+' · '+cur.nat],['Guests',cur.n],['Destination',cur.dest||'—'],['Vessel',(cur.vessel||'—')+(cur.vreg?' · '+cur.vreg:'')],['Captain',cur.captain||'—'],['Boat movement',moveOf(cur)],['Receipt file',html`<${RcptLink} r=${cur.rcpt}/>`],['Arrival',cur.arr],['Assigned guide',cur.guide||'None'],['Contact',cur.contact?(shown?cur.contact:html`<button className="link" onClick=${()=>setShown(true)}>Show contact</button>`):'—'],['Charged',money(cur.charge,cur.cur)],['Received',money(cur.recv,cur.cur)],['Receipt',cur.receipt||'—'],['Entered by',cur.by||'']]}/>
 ${write&&['Unpaid','Partially paid'].includes(cur.status)&&html`<h3 className="mini-h">Record payment</h3><div className="form"><${Field} label=${'Amount received ('+cur.cur+')'} id="pa1"><${Inp} id="pa1" type="number" value=${pay.amt} onChange=${v=>setPay(o=>({...o,amt:v}))}/></${Field}><${Field} label="Method" id="pm1"><${Sel} id="pm1" value=${pay.method} onChange=${v=>setPay(o=>({...o,method:v}))} opts=${['M-Pesa','Cash','Bank','Other']}/></${Field}><${Field} label="Payment reference" id="pt1" wide=${true}><${Inp} id="pt1" value=${pay.tx} onChange=${v=>setPay(o=>({...o,tx:v}))}/></${Field}></div><span className="btnrow"><${Btn} kind="primary" onClick=${record}>Record payment</${Btn}><${Btn} onClick=${cancel}>Cancel booking</${Btn}></span>`}`}</${Drawer}>
 <${EntryModal} open=${mk} onClose=${()=>{setMk(false);setEd(null);}} start="tourism" item=${ed}/>
 <${PayDrawer} pref=${payOpen} onClose=${()=>setPayOpen(null)} onChanged=${loadPays} canBook=${role==='admin'||role==='tourfin'}/></div>`;
};

const Finance=({tab})=>{
 const {role,fin,setFin,tour,setTour,log,toast,can,donors,setDonors,user,account}=useApp();
 const [open,setOpen]=useState(null);const [mk,setMk]=useState(false);const [ed,setEd]=useState(null);
 const write=can('finance')==='w';const approver=ROLES[role].approver||role==='admin';
 const cur=open&&fin.find(x=>x.id===open);
 const setSt=(s,msg)=>{if(s==='Approved'&&cur.by===user){toast('You entered this yourself. A different person must approve it.');return;}setFin(x=>x.map(e=>e.id===cur.id?{...e,status:s}:e));log(msg,'Finance',cur.id);toast(cur.id+': '+s);};
 const del=()=>{setFin(x=>x.filter(e=>e.id!==cur.id));setOpen(null);log('Deleted draft','Finance',cur.id);toast('Draft deleted');};
 const delAny=()=>{if(!confirm('Delete '+cur.id+' permanently? This is written to the audit trail.'))return;setFin(x=>x.filter(e=>e.id!==cur.id));setOpen(null);log('Deleted record','Finance',cur.id);toast('Record deleted');};
 const rec=t=>{const id=newId('FN');setTour(x=>x.map(k=>k.id===t.id?{...k,recon:'Reconciled',finRef:id}:k));if(t.cur==='KES')setFin(x=>[{id,date:isoToday(),type:'Income',cat:'Tourism income',desc:'Tourism payment '+t.id+' · '+t.name+' ('+t.n+' guests)',amt:t.recv,ref:t.receipt||t.id,receipt:t.receipt||'',rcpt:t.rcpt||null,by:user,status:'Submitted'},...x]);log('Reconciled tourism payment and sent to the Board Chairperson','Finance',t.id);toast(t.id+' reconciled'+(t.cur==='KES'?' and sent to the Board Chairperson for approval':' (USD is recorded separately)'));};
 const [ld,setLd]=useState({from:'',to:''});const inLd=x=>(!ld.from||String(x.date||'')>=ld.from)&&(!ld.to||String(x.date||'')<=ld.to);
 const pend=tour.filter(t=>t.recon==='Awaiting reconciliation');
 const ok=fin.filter(f=>f.status==='Approved'||f.status==='Submitted');
 const byCat={};fin.filter(f=>f.type==='Expense'&&f.status!=='Draft').forEach(f=>byCat[f.cat]=(byCat[f.cat]||0)+f.amt);
 const [dm,setDm]=useState(false);
 return html`<div>${write&&html`<div className="btnrow"><${Btn} kind="primary" icon="plus" onClick=${()=>{setEd(null);setMk(true);}}>New finance entry</${Btn}></div>`}
 ${tab==='led'&&html`<${Notice} tone="info" title="Separation of duties">Entries are made by the Tourism and Finance Officer and approved by the Board Chairperson. The person who entered a record cannot approve it.</${Notice}>`}
 ${(tab==='led'||tab==='apr')&&html`<div className="form" style=${{marginBottom:8}}><${Field} label="From date" id="lf-f"><${Inp} id="lf-f" type="date" value=${ld.from} onChange=${x=>setLd(o=>({...o,from:x}))}/></${Field}><${Field} label="To date" id="lf-t"><${Inp} id="lf-t" type="date" value=${ld.to} onChange=${x=>setLd(o=>({...o,to:x}))}/></${Field}></div>`}
 ${(tab==='led'||tab==='apr')&&html`<${Card} title=${tab==='apr'?'Waiting for the Board Chairperson':''}><${Table} exp=${tab==='apr'?'Finance approvals':'Finance ledger'} empty=${tab==='apr'?'Nothing is waiting for approval.':'No finance entries yet.'} sel=${open} onRow=${r=>setOpen(r.id)} cols=${[{h:'Entry',k:'id',cls:'mono'},{h:'Date',k:'date',cls:'nw'},{h:'Type',k:'type',r:r=>html`<${Chip} t=${r.type}/>`},{h:'Category',k:'cat'},{h:'Description',k:'desc'},{h:'Amount',k:'amt',cls:'num',r:r=>KES(r.amt)},{h:'Status',k:'status',r:r=>html`<${Chip} t=${r.status}/>`}]} rows=${(tab==='apr'?fin.filter(f=>f.status==='Submitted'):fin).filter(inLd)}/></${Card}>`}
 ${tab==='rec'&&html`<${Card} title="Tourism income waiting for reconciliation" sub="Tourism payments feed Finance. They are not reconciled automatically."><${Table} empty="Nothing waiting. All tourism payments are reconciled." cols=${[{h:'Booking',k:'id',cls:'mono'},{h:'Group',k:'name'},{h:'Received',k:'recv',cls:'num',r:r=>money(r.recv,r.cur)},{h:'Method / ref',k:'m',r:r=>r.method+(r.tx?' · '+r.tx:'')},{h:'Receipt',k:'receipt'},{h:'',k:'a',r:r=>write?html`<${Btn} kind="small" onClick=${()=>rec(r)}>Reconcile and send to Chair</${Btn}>`:''}]} rows=${pend}/></${Card}>`}
 ${tab==='don'&&html`<${Registry} title="Donor records" idp="dn" items=${donors} setItems=${setDonors} canEdit=${write} log=${log} toast=${toast} empty="No donations recorded yet." fields=${[{k:'name',label:'Donor'},{k:'kind',label:'Type',opts:['One-time','Monthly','Grant','In kind'],def:'One-time'},{k:'amt',label:'Amount (KES)',type:'number',num:true,fmt:v=>KES(+v||0)},{k:'status',label:'Status',opts:['Pending','Confirmed'],def:'Pending',fmt:v=>html`<${Chip} t=${v}/>`},{k:'last',label:'Date',type:'date',def:isoToday()}]}/>`}
 ${tab==='bud'&&html`<div className="grid2"><${Card} title="Budget used by project">${PROJECTS.filter(p=>p.budget>0).length?html`<ul className="plist">${PROJECTS.filter(p=>p.budget>0).map(p=>html`<li key=${p.id}><span>${p.name}<small>${KES(p.spent||0)} of ${KES(p.budget)}</small></span><${Progress} v=${Math.round((p.spent||0)/p.budget*100)} tone=${(p.spent||0)/p.budget>.8?'warn':''}/><b>${Math.round((p.spent||0)/p.budget*100)}%</b></li>`)}</ul>`:html`<p className="muted">No project budgets set. The Super Admin sets them in Conservation Projects.</p>`}</${Card}><${Card} title="Expenditure by category">${Object.keys(byCat).length?html`<${HBars} data=${Object.entries(byCat)} fmt=${KES} color="var(--c2)"/>`:html`<p className="muted">No expenditure recorded yet.</p>`}</${Card}></div>`}
 <${Drawer} open=${!!cur} onClose=${()=>setOpen(null)} title=${cur?cur.id:''} sub=${cur?cur.desc:''} foot=${cur&&(cur.status==='Draft'&&write?html`<span className="btnrow"><${Btn} kind="danger" onClick=${del}>Delete draft</${Btn}><${Btn} kind="primary" onClick=${()=>{setEd({...cur,_k:'finance'});setMk(true);}}>Edit draft</${Btn}></span>`:cur.status==='Submitted'&&approver?html`<span className="btnrow">${role==='admin'&&html`<${Btn} kind="danger" onClick=${delAny}>Delete</${Btn}>`}<${Btn} onClick=${()=>setSt('Rejected','Rejected finance entry')}>Reject</${Btn}><${Btn} kind="primary" icon="check" onClick=${()=>setSt('Approved','Approved finance entry')}>Approve entry</${Btn}></span>`:role==='admin'?html`<${Btn} kind="danger" onClick=${delAny}>Delete record</${Btn}>`:null)}>${cur&&html`<${KV} rows=${[['Date',cur.date],['Type',cur.type],['Category',cur.cat],['Amount',KES(cur.amt)],['Reference',cur.ref||'—'],['Receipt file',html`<${RcptLink} r=${cur.rcpt}/>`],['Entered by',cur.by||''],['Status',html`<${Chip} t=${cur.status}/>`]]}/>`}</${Drawer}>
 <${EntryModal} open=${mk} onClose=${()=>{setMk(false);setEd(null);}} start="finance" item=${ed}/></div>`;
};

const Prices=()=>{
 const {can,log,toast}=useApp();const write=can('tourism')==='w';
 const [f,setF]=useState(null);const [,bump]=useState(0);
 const save=async()=>{if(!f.label.trim()){toast('Enter a name');return;}try{const code=f.code||('x-'+f.label.toLowerCase().replace(/[^a-z0-9]+/g,'-').replace(/^-|-$/g,'')).slice(0,40);const r=await api('PUT','/fees/'+code,{label:f.label,currency:f.cur,amount:+f.amount,per:f.per});LOOK.fees=r.fees;log('Saved price','Tourism & Finance',f.label);toast('Price saved');setF(null);bump(x=>x+1);}catch(e){toast(e.message);}};
 const rows=LOOK.fees||[];
 return html`<${Card} title="Prices" sub="Per person, per group or per boat. Speedboat, dhow and power boat can be charged per boat." right=${write&&html`<${Btn} kind="small" icon="plus" onClick=${()=>setF({code:'',label:'',cur:'KES',amount:'',per:'boat'})}>Add price</${Btn}>`}>
 <${Table} empty="No prices yet." onRow=${write?r=>setF({code:r.code,label:r.label,cur:r.currency,amount:String(r.amount),per:r.per||'guest'}):null} cols=${[{h:'Price',k:'label'},{h:'Charged',k:'per',r:r=>({boat:'Per boat',group:'Per group',guest:'Per person'})[r.per||'guest']},{h:'Amount',k:'amount',cls:'num',r:r=>r.amount>0?money(r.amount,r.currency):html`<${Chip} t="Set the price" tone="warn"/>`}]} rows=${rows}/>
 <${Modal} open=${!!f} onClose=${()=>setF(null)} title="Price">${f&&html`<div className="form"><${Field} label="Name" id="fpl" wide=${true}><${Inp} id="fpl" value=${f.label} onChange=${v=>setF(o=>({...o,label:v}))}/></${Field}><${Field} label="Charged" id="fpp"><${Sel} id="fpp" value=${f.per} onChange=${v=>setF(o=>({...o,per:v}))} opts=${[['guest','Per person'],['boat','Per boat'],['group','Per group']]}/></${Field}><${Field} label="Currency" id="fpc"><${Sel} id="fpc" value=${f.cur} onChange=${v=>setF(o=>({...o,cur:v}))} opts=${['KES','USD']}/></${Field}><${Field} label="Amount" id="fpa"><${Inp} id="fpa" type="number" value=${f.amount} onChange=${v=>setF(o=>({...o,amount:v}))}/></${Field}><div className="form-foot wide"><${Btn} onClick=${()=>setF(null)}>Cancel</${Btn}><${Btn} kind="primary" onClick=${save}>Save</${Btn}></div></div>`}</${Modal}></${Card}>`;
};

/* ---------- Tourism & Finance in one place. Visitor payments flow into the ledger, and the Board Chairperson approves. ---------- */
const Income=()=>{
 const {role,fin,tour,can}=useApp();
 const [tab,setTab]=useState('book');
 const approver=ROLES[role].approver||role==='admin';
 const waiting=fin.filter(f=>f.status==='Submitted').length,pend=tour.filter(t=>t.recon==='Awaiting reconciliation').length;
 const tabs=[['book','Visitors & boats'],['rep','Guest reports'],['led','Ledger'],['apr','Approval'+(waiting?' ('+waiting+')':'')],['rec','Reconciliation'+(pend?' ('+pend+')':'')],['don','Donations'],['bud','Budgets'],['fee','Prices']];
 return html`<div><${PageHead} title="Tourism & Finance" sub="Visitors, boat fees, payments, donations and approval by the Board Chairperson"/>
 ${waiting>0&&approver&&html`<${Notice} tone="warn" title=${waiting+' entr'+(waiting===1?'y':'ies')+' waiting for the Board Chairperson'}><button className="link" onClick=${()=>setTab('apr')}>Open approvals</button></${Notice}>`}
 <${Tabs} value=${tab} onChange=${setTab} tabs=${tabs}/>
 ${(tab==='book'||tab==='rep')&&html`<${Tourism} tab=${tab}/>`}
 ${['led','apr','rec','don','bud'].includes(tab)&&html`<${Finance} tab=${tab}/>`}
 ${tab==='fee'&&html`<${Prices}/>`}</div>`;
};

/* ---------- Reports & Documents: built from the saved records ---------- */
const monthStart=()=>isoToday().slice(0,8)+'01';
const inRange=(iso,a,b)=>!iso||((!a||iso>=a)&&(!b||iso<=b));
const REPORT_TYPES=[
 {id:'patrol',name:'Patrol report',roles:['admin','board','fisheries','bmu','officer'],build:(c,a,b)=>{const l=(c.role==='bmu'?c.patrols.filter(p=>p.bmu===c.bmuId):c.patrols).filter(p=>p.status!=='Draft'&&inRange(patrolIso(p),a,b));return {kpis:[['Patrols',l.length],['Distance',fmtKm(l.reduce((x,p)=>x+(+p.km||0),0))],['Fisher checks',l.reduce((x,p)=>x+(p.enc||[]).length,0)]],head:['Reference','Date','Leader','Area','Status','Km'],rows:l.map(p=>[p.id,p.date,p.leader,p.area,p.status,(p.km||0).toFixed?(+p.km||0).toFixed(1):''])};}},
 {id:'incident',name:'Incident report',roles:['admin','board'],build:(c,a,b)=>{const l=c.incidents.filter(i=>inRange(i.iso||'',a,b));return {kpis:[['Incidents',l.length],['Referred',l.filter(i=>i.stage>=2).length],['Closed',l.filter(i=>i.stage===4).length]],head:['Reference','Date','Category','Reported by','Stage'],rows:l.map(i=>[i.id,i.date,i.cat,i.ranger,STAGES[i.stage]||''])};}},
 {id:'lmma',name:'Iweni LMMA daily visit report',roles:['admin','board','fisheries','bmu'],build:(c)=>{const k=complianceOf(c.patrols,c.settings,30);return {kpis:[['Days visited',k.done+' of '+k.due],['Rate',k.rate===null?'—':k.rate+'%'],['Missed',k.missed.length]],head:['Date','Status','Patrols','Rangers'],rows:k.days.map(d=>[d.date,d.status,d.n,d.rangers.join(', ')])};}},
 {id:'coral',name:'Coral restoration monitoring',roles:['admin','board','fisheries','officer'],build:(c,a,b)=>{const l=c.coral.filter(x=>x.kind==='visit'&&inRange(x.date,a,b));const nm=id=>(c.coral.find(s=>s.id===id)||{}).name||'';return {kpis:[['Visits',l.length],['Avg survival',l.length?Math.round(l.reduce((x,v)=>x+v.surv,0)/l.length)+'%':'—']],head:['Date','Site','Survival %','Bleaching %','By'],rows:l.map(v=>[v.date,nm(v.site),v.surv,v.bl,v.by])};}},
 {id:'project',name:'Project progress report',roles:['admin','board','fisheries','officer'],build:(c)=>{const l=PROJECTS.filter(p=>c.role!=='officer'||mineOf(c.assign,c.account).includes(p.id));return {kpis:[['Projects',l.length]],head:['Project','Lead','Tasks done','Budget','Spent'],rows:l.map(p=>{const t=c.work.filter(w=>w.proj===p.id&&w.kind==='task');return [p.name,p.lead||'',t.filter(taskDone).length+' of '+t.length,p.budget||0,p.spent||0];})};}},
 {id:'tourism',name:'Tourism report',roles:['admin','board','tourfin'],build:(c,a,b)=>{const l=c.tour.filter(t=>t.status!=='Draft'&&inRange(t.arr,a,b));return {kpis:[['Bookings',l.length],['Guests',l.reduce((x,t)=>x+t.n,0)],['Local guests',l.filter(t=>t.cat==='Local'||t.cat==='Domestic').reduce((x,t)=>x+t.n,0)],['International guests',l.filter(t=>t.cat==='International').reduce((x,t)=>x+t.n,0)],['Boats charged',l.reduce((x,t)=>x+(+t.boats||0),0)],['Received (KES)',KES(l.filter(t=>t.cur!=='USD').reduce((x,t)=>x+t.recv,0))],['Received (USD)','USD '+Math.round(l.filter(t=>t.cur==='USD').reduce((x,t)=>x+t.recv,0))]],head:['Booking','Visitor','Type','Guests','Nationality','Activity','Vessel','Registration','Captain','From','Destination','Boats','Fee','Arrival','Charged','Received','Status'],rows:l.map(t=>[t.id,t.name,t.vtype==='other'?t.vother:t.vtype,t.n,t.nat||'',t.act||'',t.vessel||'',t.vreg||'',t.captain||'',t.fromBmu?bmuL(t.fromBmu,t.fromOther):'',t.dest||'',t.boats||'',t.feeLabel||'',t.arr,money(t.charge,t.cur),money(t.recv,t.cur),t.status])};}},
 {id:'boatmove',name:'Boat movements between BMUs',roles:['admin','board','tourfin'],build:(c,a,b)=>{const l=c.tour.filter(t=>t.status!=='Draft'&&t.status!=='Cancelled'&&(t.vessel||t.fromBmu||t.dest)&&inRange(t.arr,a,b));const key=t=>(t.vessel||'Not named').toUpperCase()+'|'+(t.vreg||'');const bt=new Set(l.map(key));const mv=new Set(l.map(moveOf));return {kpis:[['Boat trips',l.length],['Different boats',bt.size],['Routes',mv.size],['Guests carried',l.reduce((x,t)=>x+(+t.n||0),0)]],head:['Date','Vessel','Registration','Captain','Moved from','Destination','Guests','Activity','Fee','Booking'],rows:l.slice().sort((x,y)=>String(y.arr).localeCompare(String(x.arr))).map(t=>[t.arr,t.vessel||'',t.vreg||'',t.captain||'',t.fromBmu?bmuL(t.fromBmu,t.fromOther):'',t.dest||'',t.n,t.act||'',t.feeLabel||'',t.id])};}},
 {id:'finance',name:'Financial report',roles:['admin','board','tourfin'],build:(c,a,b)=>{const l=c.fin.filter(f=>f.status==='Approved'&&inRange(f.date,a,b));const inc=l.filter(f=>f.type==='Income').reduce((x,f)=>x+f.amt,0),exp=l.filter(f=>f.type==='Expense').reduce((x,f)=>x+f.amt,0);return {kpis:[['Income',KES(inc)],['Expenditure',KES(exp)],['Net',KES(inc-exp)]],head:['Entry','Date','Type','Category','Description','Amount'],rows:l.map(f=>[f.id,f.date,f.type,f.cat,f.desc,f.amt])};}},
 {id:'boat',name:'Boat and equipment report',roles:['admin','cox'],build:(c,a,b)=>{const l=c.vlog.filter(v=>!v.draft&&inRange(v.date||'',a,b));return {kpis:[['Trips',l.length]],head:['Date','Boat','Departed','Arrived','Coxswain'],rows:l.map(v=>[v.date||'',v.boat||'',v.dep||'',v.arr||'',v.cox||v.by||''])};}},
];
const BatchForms=({list,pii,tab,setTab,blocked})=>{
 const {log}=useApp();const host=useRef(null);
 const tabs=[['capture','Form 1A'],['report','Patrol reports'],['seizure','Seizure forms'],['mcs','MCS outcome']];
 const docs=list.flatMap(p=>tab==='capture'?[html`<${FormCapture} key=${p.id} p=${p} pii=${pii}/>`]:tab==='report'?[html`<${FormReport} key=${p.id} p=${p}/>`]:tab==='mcs'?[html`<${FormMCS} key=${p.id} p=${p}/>`]:(p.seiz||[]).map(z=>html`<${FormSeizure} key=${z.no} s=${z} p=${p} pii=${pii}/>`));
 const [pvOpen,pvView]=usePrintPreview();
 const prt=()=>pvOpen(host.current,(tabs.find(t=>t[0]===tab)||[0,'Forms'])[1]+' · '+list.length+' patrol'+(list.length===1?'':'s'),()=>log('Printed forms for a date range: '+tab,'Reports',list.length+' patrols'));
 return html`<div className="pforms"><div className="pf-bar"><${Tabs} tabs=${tabs} value=${tab} onChange=${setTab}/>${!blocked&&html`<span className="btnrow"><${Btn} kind="small" icon="eye" onClick=${prt}>Preview and print</${Btn}></span>`}</div>
  ${!pii&&html`<p className="muted small"><${Icon} n="lock" s=${12}/> Fisher ID and phone numbers are masked for your role.</p>`}
  <div className="pp-wrap batch" ref=${host}>${docs.length?docs:html`<${Notice} tone="info" title="Nothing to show">No ${tab==='seizure'?'seizures were recorded':'patrols'} in these dates.</${Notice}>`}</div>${pvView}</div>`;
};
const Reports=()=>{
 const ctx=useApp();const {role,settings,bmuId,log,toast,audit,can,patrols}=ctx;
 const [view,setView]=useState(null);const [fv,setFv]=useState(null);const [rng,setRng]=useState({a:monthStart(),b:isoToday()});const [fr,setFr]=useState({a:'',b:''});const [batch,setBatch]=useState(null);
 const pii=piiOk(role,settings);
 const fl=can('patrols')?newest((role==='bmu'?patrols.filter(p=>p.bmu===bmuId):patrols).filter(p=>(p.enc||[]).length||p.status==='Completed')):[];
 const flr=fl.filter(p=>inRange(patrolIso(p),fr.a,fr.b));
 const codes=(LOOK.infringements||[]);
 const agg=codes.map(i=>{const es=fl.flatMap(p=>(p.enc||[]).filter(e=>String(e.code)===i.code));return {id:'c'+i.code,code:i.code,name:i.label,cases:es.length,people:new Set(es.map(e=>e.name)).size,seized:es.filter(e=>e.seized).length};}).filter(r=>r.cases);
 const compl=fl.flatMap(p=>p.enc||[]).filter(e=>!e.code).length;
 const list=REPORT_TYPES.filter(r=>r.roles.includes(role));
 const blocked=(role==='fisheries'&&!settings.fishDl)||(role==='bmu'&&!settings.bmuDl);
 const out=view?view.build(ctx,rng.a,rng.b):null;
 const csv=()=>{saveCSV(view.id+'-'+rng.a+'-to-'+rng.b+'.csv',[out.head,...out.rows]);log('Report download',  'Reports',view.name+' CSV');toast('CSV saved');};
 const [pvOpen,pvView]=usePrintPreview();
 const prt=()=>pvOpen(document.getElementById('rptprint'),view.name,()=>log('Report download','Reports',view.name+' print'));
 const pdf=()=>{if(!previewPdf(view.id+'-'+rng.a+'-to-'+rng.b,{title:view.name,sub:'Patte Conservation · Iweni LMMA · '+rng.a+' to '+rng.b,kpis:out.kpis,head:out.head,rows:out.rows})){toast('Could not make the PDF');return;}log('Report PDF preview','Reports',view.name);};
 const hist=audit.filter(a=>/download|Report/i.test(a[2])).slice(0,8);
 return html`<div><${PageHead} title="Reports & Documents" sub=${role==='bmu'?'Authorised reports for '+bmuName(bmuId):'Generate, view and download authorised reports'}/>
 ${blocked&&html`<${Notice} tone="warn" title="Download is switched off for your role">You can view authorised reports. The Super Admin controls whether ${role==='bmu'?'BMU Representatives':'the Fisheries Officer'} can download them.</${Notice}>`}
 <${Card} title="Reports" sub="Built from the saved records for the dates you choose"><div className="form"><${Field} label="From" id="rf"><${Inp} id="rf" type="date" value=${rng.a} onChange=${v=>setRng(o=>({...o,a:v}))}/></${Field}><${Field} label="To" id="rt"><${Inp} id="rt" type="date" value=${rng.b} onChange=${v=>setRng(o=>({...o,b:v}))}/></${Field}></div>
 <${Table} cols=${[{h:'Report',k:'name'},{h:'',k:'a',cls:'act',r:r=>html`<${Btn} kind="small" icon="eye" onClick=${()=>setView(r)}>Open</${Btn}>`}]} rows=${list}/></${Card}>
 ${fl.length>0&&html`<${Card} title="Patrol forms" sub="Form 1A, the BMU Patrol Reporting Form, the Seizure Form and the MCS Outcome sheet, generated from each patrol record. Choose the dates you want." right=${!blocked&&flr.length>0&&html`<span className="btnrow"><${Btn} kind="small" icon="eye" onClick=${()=>setBatch('capture')}>Open all ${flr.length} in this range</${Btn}><${Btn} kind="small" icon="download" onClick=${()=>{saveCSV('pops-form-1A-'+(fr.a||'start')+'-to-'+(fr.b||'today')+'.csv',encRows(flr,pii));log('Report download','Reports','Form 1A rows CSV '+(fr.a||'')+' '+(fr.b||''));toast('CSV saved');}}>Form 1A rows (CSV)</${Btn}></span>`}>
  <div className="form daterange"><${Field} label="Patrols from" id="pf-a"><${Inp} id="pf-a" type="date" value=${fr.a} onChange=${v=>setFr(o=>({...o,a:v}))}/></${Field}><${Field} label="Patrols to" id="pf-b"><${Inp} id="pf-b" type="date" value=${fr.b} onChange=${v=>setFr(o=>({...o,b:v}))}/></${Field}>
   <div className="field wide"><label>Quick choice</label><span className="btnrow"><${Btn} kind="small" onClick=${()=>setFr({a:monthStart(),b:isoToday()})}>This month</${Btn}><${Btn} kind="small" onClick=${()=>{const d=new Date();d.setDate(d.getDate()-30);setFr({a:d.getFullYear()+'-'+pad(d.getMonth()+1)+'-'+pad(d.getDate()),b:isoToday()});}}>Last 30 days</${Btn}><${Btn} kind="small" onClick=${()=>{const d=new Date();d.setDate(1);d.setMonth(d.getMonth()-1);const e=new Date(d.getFullYear(),d.getMonth()+1,0);setFr({a:d.getFullYear()+'-'+pad(d.getMonth()+1)+'-01',b:e.getFullYear()+'-'+pad(e.getMonth()+1)+'-'+pad(e.getDate())});}}>Last month</${Btn}><${Btn} kind="small" onClick=${()=>setFr({a:'',b:''})}>All dates</${Btn}></span></div></div>
  <p className="muted small">${flr.length} of ${fl.length} patrol${fl.length===1?'':'s'} ${fr.a||fr.b?'between '+(fr.a||'the start')+' and '+(fr.b||'today'):'(all dates)'}.</p>
  <${Table} find=${true} exp="Patrol forms list" empty="No patrols in these dates." cols=${[{h:'Patrol',k:'id',cls:'mono'},{h:'Date',k:'date',cls:'nw'},{h:'Leader',k:'leader'},{h:'Checks',k:'n',cls:'num',r:r=>(r.enc||[]).length},{h:'',k:'a',r:r=>html`<${Btn} kind="small" icon="eye" onClick=${()=>setFv(r.id)}>Open forms</${Btn}>`}]} rows=${flr}/></${Card}>`}
 <${Card} title="Infringements by type" sub="All patrols you can see. This is the summary the MCS outcome form asks for."><${Table} empty="No infringements recorded." cols=${[{h:'Code',k:'code',cls:'mono'},{h:'Infringement',k:'name'},{h:'Cases',k:'cases',cls:'num'},{h:'People',k:'people',cls:'num'},{h:'With seizure',k:'seized',cls:'num'}]} rows=${agg}/><p className="muted small">${compl} compliance checks with no infringement.</p></${Card}>
 ${role==='admin'&&html`<${Card} title="Download history" sub="Every download logs user, date and time, report name"><${Table} empty="No downloads yet." cols=${[{h:'User',k:'1',r:r=>r[1]},{h:'Date and time',k:'0',r:r=>r[0]},{h:'Report',k:'4',r:r=>r[4]}]} rows=${hist.map((h,i)=>Object.assign([...h],{id:i}))}/></${Card}>`}
 <${Modal} wide=${true} open=${!!batch} onClose=${()=>setBatch(null)} title=${'Forms for '+flr.length+' patrol'+(flr.length===1?'':'s')+' ('+(fr.a||'start')+' to '+(fr.b||'today')+')'}>${batch&&html`<${BatchForms} list=${flr} pii=${pii} tab=${batch} setTab=${setBatch} blocked=${blocked}/>`}</${Modal}>
 <${Modal} wide=${true} open=${!!fv} onClose=${()=>setFv(null)} title=${fv||''}>${fv&&html`<${PatrolForms} key=${fv} p=${patrols.find(p=>p.id===fv)}/>`}</${Modal}>
 <${Modal} wide=${true} open=${!!view} onClose=${()=>setView(null)} title=${view?view.name:''}>${view&&out&&html`<div id="rptprint" className="paper"><div className="pp-head"><img className="pp-logo" src="logo-sm.png" alt="Patte Conservation"/><small>Patte Conservation · Iweni LMMA · POps</small><h3>${view.name}</h3><p>${rng.a} to ${rng.b}</p></div><div className="kpis small">${out.kpis.map(k=>html`<${Kpi} key=${k[0]} label=${k[0]} value=${String(k[1])}/>`)}</div><${Table} empty="No records for these dates." cols=${out.head.map((h,i)=>({h,k:String(i),r:r=>r[i]==null||(typeof r[i]==='number'&&isNaN(r[i]))?'':String(r[i])}))} rows=${out.rows.map((r,i)=>Object.assign([...r],{id:i}))}/><${DocFoot} text=${'Generated by POps on '+stamp()+'. '+view.name+', '+rng.a+' to '+rng.b+'.'}/></div>
  ${!blocked&&html`<div className="btnrow"><${Btn} icon="eye" onClick=${pdf}>Preview PDF</${Btn}><${Btn} icon="download" onClick=${csv}>Download CSV</${Btn}><${Btn} icon="eye" onClick=${prt}>Preview and print</${Btn}></div>`}`}</${Modal}>${pvView}</div>`;
};

/* ---------- Settings & Permissions ---------- */
const SYM={w:['Create / edit','good'],s:['Own or assigned','info'],r:['Read only','neutral']};
/* Emergency contacts: who a ranger should call or text for each kind of emergency. Kept in Settings, shown on the SOS screen. */
const EmergencyContacts=()=>{
 const {settings,setSettings,log,toast}=useApp();
 const list=settings.contacts||[];const [ed,setEd]=useState(null);
 const blank=()=>({id:'',name:'',org:'',phone:'',phone2:'',types:[],note:''});
 const save=()=>{const c=ed;if(!c.name.trim()&&!c.org.trim()){toast('Enter a name or the organisation or agency');return;}if(!c.phone.trim()){toast('Enter a phone number');return;}
  const rec={...c,id:c.id||newId('EC'),name:c.name.trim(),org:c.org.trim(),phone:c.phone.trim(),phone2:(c.phone2||'').trim(),note:(c.note||'').trim()};
  setSettings(s=>({...s,contacts:c.id?(s.contacts||[]).map(x=>x.id===c.id?rec:x):[...(s.contacts||[]),rec]}));log(c.id?'Edited emergency contact':'Added emergency contact','Settings & Permissions',rec.name||rec.org);toast('Emergency contact saved');setEd(null);};
 const del=c=>{if(!confirm('Delete '+(c.name||c.org)+' from the emergency contacts?'))return;setSettings(s=>({...s,contacts:(s.contacts||[]).filter(x=>x.id!==c.id)}));log('Deleted emergency contact','Settings & Permissions',c.name||c.org);toast('Contact deleted');};
 const typeTxt=c=>(c.types&&c.types.length)?c.types.join(', '):'All emergencies';
 return html`<${Card} title="Emergency contacts" sub="Shown to rangers on the SOS screen, matched to the kind of emergency they choose." right=${html`<${Btn} kind="small primary" icon="plus" onClick=${()=>setEd(blank())}>Add contact</${Btn}>`}>
  <div className="form"><${Field} label="Office SOS text-message number" id="ec-sms" hint="The SOS screen offers to text this number with the position."><${Inp} id="ec-sms" value=${settings.sosPhone||''} onChange=${v=>setSettings(s=>({...s,sosPhone:v}))} placeholder="+254..."/></${Field}></div>
  <${Table} exp="Emergency contacts" empty="No emergency contacts yet. Add the police, KWS, the hospital, the BMU chair and others." cols=${[{h:'Name',k:'name'},{h:'Organisation or agency',k:'org'},{h:'Phone',k:'phone',cls:'mono'},{h:'Other phone',k:'phone2',cls:'mono'},{h:'Used for',r:typeTxt},{h:'',r:c=>html`<span className="btnrow"><${Btn} kind="small" onClick=${()=>setEd({...blank(),...c})}>Edit</${Btn}><${Btn} kind="small" onClick=${()=>del(c)}>Delete</${Btn}></span>`}]} rows=${list}/>
  <${Modal} open=${!!ed} onClose=${()=>setEd(null)} title=${ed&&ed.id?'Edit emergency contact':'Add emergency contact'} foot=${html`<${Btn} onClick=${()=>setEd(null)}>Cancel</${Btn}><${Btn} kind="primary" onClick=${save}>Save contact</${Btn}>`}>${ed&&html`<div className="form">
   <${Field} label="Name" id="ec-n"><${Inp} id="ec-n" value=${ed.name} onChange=${v=>setEd(o=>({...o,name:v}))} placeholder="Person to call"/></${Field}>
   <${Field} label="Organisation or agency" id="ec-o"><${Inp} id="ec-o" value=${ed.org} onChange=${v=>setEd(o=>({...o,org:v}))} placeholder="KWS, Police, Lamu hospital, BMU..."/></${Field}>
   <${Field} label="Phone number" id="ec-p"><${Inp} id="ec-p" value=${ed.phone} onChange=${v=>setEd(o=>({...o,phone:v}))} placeholder="+254..."/></${Field}>
   <${Field} label="Other phone number" id="ec-p2"><${Inp} id="ec-p2" value=${ed.phone2||''} onChange=${v=>setEd(o=>({...o,phone2:v}))}/></${Field}>
   <div className="field wide"><label>Show for these emergencies</label><div className="chks">${SOS_KINDS.map(([k,l])=>html`<label key=${k} className="chk"><input type="checkbox" checked=${(ed.types||[]).includes(k)} onChange=${()=>setEd(o=>({...o,types:(o.types||[]).includes(k)?o.types.filter(x=>x!==k):[...(o.types||[]),k]}))}/><span>${l}</span></label>`)}</div><small className="muted">Leave all unticked to show this contact for every emergency.</small></div>
   <${Field} label="Note (optional)" id="ec-nt" wide=${true}><${Inp} id="ec-nt" value=${ed.note||''} onChange=${v=>setEd(o=>({...o,note:v}))} placeholder="For example: 24 hours, ask for the duty officer"/></${Field}></div>`}</${Modal}></${Card}>`;
};
const Permissions=()=>{
 const {settings,setSettings,assign,setAssign,log,toast,projects}=useApp();
 const [tab,setTab]=useState('roles');const [rsel,setRsel]=useState(Object.keys(ROLES)[0]);
 const tg=(k,label)=>v=>{setSettings(s=>({...s,[k]:v}));log('Changed setting: '+label+' = '+(v?'on':'off'),'Settings & Permissions',k);toast(label+': '+(v?'on':'off'));};
 const mine=id=>assign[id]||[];
 const flip=(o,p)=>{const has=mine(o.id).includes(p.id);setAssign(a=>({...a,[o.id]:has?mine(o.id).filter(x=>x!==p.id):[...mine(o.id),p.id]}));log(has?'Revoked project access':'Assigned officer to project','Settings & Permissions',o.name+' / '+p.name);toast(has?o.name+' no longer has access to '+p.name:o.name+' can now open '+p.name);};
 const pub=settings.pub||{a:false,b:false,c:false};
 const rk=Object.keys(ROLES);
 return html`<div><${PageHead} title="Settings & Permissions" sub="Roles, project access, downloads and security"/>
 <${Tabs} value=${tab} onChange=${setTab} tabs=${[['roles','Roles and modules'],['proj','Project access'],['dl','Downloads and sharing'],['sos','Emergency contacts'],['sys','Security and system']]}/>
 ${tab==='sos'&&html`<${EmergencyContacts}/>`}
 ${tab==='roles'&&html`<${Card} title="Who can do what" sub="Enforced by the server and database, not by hiding menus"><div className="mx-one"><label className="muted small" htmlFor="mx-role">Role</label><${Sel} id="mx-role" value=${rsel} onChange=${setRsel} opts=${rk.map(k=>[k,ROLES[k].label])}/><ul className="mxl">${MODS.map(m=>{const v=ROLES[rsel]&&ROLES[rsel].mods[m.id];return html`<li key=${m.id}><span>${m.label}</span>${v?html`<${Chip} t=${SYM[v][0]} tone=${SYM[v][1]} dot=${false}/>`:html`<span className="muted">–</span>`}</li>`;})}</ul></div><div className="tscroll mx-wide"><table className="tbl matrix"><thead><tr><th>Module</th>${rk.map(k=>html`<th key=${k} className="mc">${ROLES[k].label}</th>`)}</tr></thead><tbody>${MODS.map(m=>html`<tr key=${m.id}><td>${m.label}</td>${rk.map(k=>{const v=ROLES[k].mods[m.id];return html`<td key=${k} className="mc">${v?html`<${Chip} t=${SYM[v][0]} tone=${SYM[v][1]} dot=${false}/>`:html`<span className="muted">–</span>`}</td>`;})}</tr>`)}</tbody></table></div><p className="muted small">Create and manage accounts in Staff & Users.</p></${Card}>`}
 ${tab==='proj'&&html`<${Card} title="Conservation Officer project assignments" sub="An officer can only open projects ticked here. Officers cannot assign themselves or each other.">${OFFICERS.length&&PROJECTS.length?html`<div className="tscroll"><table className="tbl matrix"><thead><tr><th>Officer</th>${PROJECTS.map(p=>html`<th key=${p.id} className="mc">${p.code}</th>`)}</tr></thead><tbody>${OFFICERS.map(o=>html`<tr key=${o.id}><td>${o.name}</td>${PROJECTS.map(p=>html`<td key=${p.id} className="mc"><${Toggle} on=${mine(o.id).includes(p.id)} onChange=${()=>flip(o,p)} label=${o.name+' on '+p.name}/></td>`)}</tr>`)}</tbody></table></div><p className="muted small">${PROJECTS.map(p=>p.code+' = '+p.name).join(' · ')}</p>`:html`<p className="muted">Create a project and a Conservation Officer account first.</p>`}</${Card}>`}
 ${tab==='dl'&&html`<div className="grid2"><${Card} title="Field rules" sub="How rangers start patrols on their phones."><ul className="sharelist"><li><span>Patrol recording: Live (GPS tracking on the phone) or Manual (the ranger fills in and submits the patrol form)</span><${PatrolModeSwitch} compact=${true}/></li><li><span>Alert the office when a running patrol has not updated for (minutes)</span><${Inp} id="al-silent" type="number" value=${settings.alertSilentMin||10} onChange=${v=>setSettings(s=>({...s,alertSilentMin:Math.max(2,+v||10)}))}/></li><li><span>JCMA name printed on Form 1A and the patrol reports</span><${Inp} id="jcma-n" value=${settings.jcmaName||JCMA_NAME} onChange=${v=>setSettings(s=>({...s,jcmaName:v}))}/></li><li><span>Joint patrol (with other BMUs): alert after no update for (minutes)</span><${Inp} id="al-joint" type="number" value=${settings.alertJointMin||30} onChange=${v=>setSettings(s=>({...s,alertJointMin:Math.max(5,+v||30)}))}/></li><li><span>Single-BMU patrol: alert after no update for (minutes). 120 = 2 hours, 180 = 3 hours</span><${Inp} id="al-single" type="number" value=${settings.alertSingleMin||120} onChange=${v=>setSettings(s=>({...s,alertSingleMin:Math.max(10,+v||120)}))}/></li><li><span>Emergency (SOS) SMS number for rangers without signal data</span><${Inp} id="sos-ph" type="tel" value=${settings.sosPhone||''} onChange=${v=>setSettings(s=>({...s,sosPhone:v}))}/></li><li><span>Alert when a patrol has been open longer than (hours)</span><${Inp} id="al-long" type="number" value=${settings.alertLongHrs||8} onChange=${v=>setSettings(s=>({...s,alertLongHrs:Math.max(1,+v||8)}))}/></li><li><span>Alert when a patrol stays paused longer than (minutes)</span><${Inp} id="al-pause" type="number" value=${settings.alertPauseMin||30} onChange=${v=>setSettings(s=>({...s,alertPauseMin:Math.max(5,+v||30)}))}/></li><li><span>Rangers may start a patrol that was not planned for them (recorded as unplanned)</span><${Toggle} id="t-adhoc" on=${settings.adhocPatrol!==false} onChange=${tg('adhocPatrol','Rangers start unplanned patrols')} label="Rangers may start unplanned patrols"/></li></ul></${Card}><${Card} title="Report downloads" sub="Two independent settings. Neither grants editing, approving or administrative rights."><ul className="sharelist"><li><span>Allow BMU Representatives to download reports</span><${Toggle} id="t-bmu" on=${settings.bmuDl} onChange=${tg('bmuDl','BMU Representatives download')} label="Allow BMU Representatives to download reports"/></li><li><span>Allow the Fisheries Officer to download reports</span><${Toggle} id="t-fish" on=${settings.fishDl} onChange=${tg('fishDl','Fisheries Officer download')} label="Allow the Fisheries Officer to download reports"/></li><li><span>Show fisher ID and phone numbers to BMU Representatives</span><${Toggle} id="t-pii" on=${settings.piiBmu} onChange=${tg('piiBmu','BMU sees fisher identity')} label="Show fisher ID and phone to BMU Representatives"/></li></ul></${Card}>
 <${PublicSiteCard}/></div>`}
 ${tab==='sys'&&html`<div className="grid2"><${Card} title="Security"><${KV} rows=${[['Sign-in','Individual accounts. The Super Admin creates them and sets a temporary password.'],['Passwords','Stored as salted hashes. Changed at first sign-in.'],['Sessions','Expire after 12 hours. Deactivating a user ends their session.'],['Failed sign-ins','Temporarily blocked after repeated failures'],['Audit','Every change is recorded with user and time']]}/></${Card}>
 <${Card} title="Left out on purpose"><ul className="ticks x"><li>No Fisheries Monitoring module</li><li>No landing-site activity, fish catch, species, weight or effort forms</li><li>No automatic cross-project access for officers</li><li>No automatic access for external partners</li><li>No automatic public sharing of internal records</li><li>No automatic financial approval</li></ul></${Card}></div>`}
 </div>`;
};

/* ---------- Audit Trail ---------- */
const Audit=()=>{
 const {audit}=useApp();const [q,setQ]=useState('');const [m,setM]=useState('All');
 const mods=['All',...Array.from(new Set(audit.map(a=>a[3])))];
 const rows=audit.map((a,i)=>({id:i,t:a[0],u:a[1],a:a[2],m:a[3],r:a[4]})).filter(r=>(m==='All'||r.m===m)&&(r.u+r.a+r.r).toLowerCase().includes(q.toLowerCase()));
 return html`<div><${PageHead} title="Audit Trail" sub="Who did what, when, and to which record"/>
 <${Notice} tone="info" title="Read-only">Entries cannot be edited or deleted. Changes made on this device in this session appear at the top.</${Notice}>
 <${Card}><div className="toolbar"><div className="search"><${Icon} n="search" s=${16}/><input aria-label="Search audit trail" placeholder="Search user, action or record" value=${q} onChange=${e=>setQ(e.target.value)}/></div><select aria-label="Filter by module" value=${m} onChange=${e=>setM(e.target.value)}>${mods.map(x=>html`<option key=${x}>${x}</option>`)}</select></div>
 <${Table} empty="No activity recorded yet." cols=${[{h:'Date and time',k:'t',cls:'nw'},{h:'User',k:'u'},{h:'Action',k:'a'},{h:'Module',k:'m'},{h:'Record',k:'r',cls:'mono'}]} rows=${rows}/></${Card}></div>`;
};
