/* ============ manual patrols: the paper patrol log typed once, everything else is generated ============
   Live mode (GPS tracking on the ranger's phone) is unchanged. In Manual mode nobody tracks a route: the form below is filled and
   submitted, and POps builds the patrol record, Form 1A, the BMU report, the MCS outcome sheet, the seizure forms and the incident records. */
const patrolMode=s=>(s&&s.patrolMode)==='manual'?'manual':'live';

/* ---- GPS: paste coordinates (or a Google Maps link), use the phone's position, or tap the exact place on the map ---- */
const GpsInput=({id,value,onChange,optional=true})=>{
 const {toast}=useApp();
 const [txt,setTxt]=useState(value?decLL(value.lat,value.lon):'');const [map,setMap]=useState(false);const [busy,setBusy]=useState(false);
 const put=c=>{if(!c){onChange(null);return;}const v={lat:+(+c[0]).toFixed(6),lon:+(+c[1]).toFixed(6)};setTxt(decLL(v.lat,v.lon));onChange(v);};
 const type=t=>{setTxt(t);if(!t.trim()){onChange(null);return;}const c=parseCoordText(t);onChange(c?{lat:+c[0].toFixed(6),lon:+c[1].toFixed(6)}:null);};
 const paste=async()=>{try{const t=await navigator.clipboard.readText();const c=parseCoordText(t);if(!c){toast('The clipboard has no coordinates. Copy them first, for example -2.2147, 41.0095');return;}put(c);}catch(e){toast('The browser did not allow reading the clipboard. Click in the box and press Ctrl+V instead.');}};
 const here=()=>{if(!navigator.geolocation){toast('This device has no GPS');return;}setBusy(true);navigator.geolocation.getCurrentPosition(p=>{setBusy(false);put([p.coords.latitude,p.coords.longitude]);},e=>{setBusy(false);toast('Location unavailable: '+(e.message||'permission denied'));},{enableHighAccuracy:true,timeout:12000});};
 const z=value?zoneAt(value.lat,value.lon):null;const far=value&&!(value.lat>=-3.5&&value.lat<=-0.5&&value.lon>=39&&value.lon<=42.5);
 const pin=value?[{id:'pick',layer:'activity',x:proj(value.lat,value.lon)[0],y:proj(value.lat,value.lon)[1],title:'Chosen place',when:'',team:'',desc:decLL(value.lat,value.lon),status:'',follow:''}]:[];
 return html`<div className="gpsin">
  <input id=${id} aria-label="GPS coordinates" inputMode="text" autoComplete="off" placeholder="Paste coordinates, e.g. -2.2147, 41.0095 (or a Google Maps link)" value=${txt} onChange=${e=>type(e.target.value)}/>
  <div className="btnrow gpsbtns"><${Btn} kind="small" onClick=${paste}>Paste</${Btn}><${Btn} kind="small" onClick=${()=>setMap(true)}>Choose on map</${Btn}><${Btn} kind="small" onClick=${here} disabled=${busy}>${busy?'Finding…':'Use my location'}</${Btn}>${(value||txt)&&html`<${Btn} kind="small" onClick=${()=>{setTxt('');onChange(null);}}>Clear</${Btn}>`}</div>
  ${value?html`<p className="small gps-ok">${fmtLL(value.lat,value.lon)} · ${z?z.name:'Outside the Iweni LMMA'}${far?' · This is outside the Lamu coast. Check the numbers.':''} <a href=${'https://www.google.com/maps?q='+value.lat+','+value.lon} target="_blank" rel="noopener">Open in Google Maps</a></p>`:txt.trim()?html`<p className="small gps-bad">These coordinates are not recognised yet. Use latitude, longitude (for example -2.2147, 41.0095).</p>`:optional?html`<p className="muted small">Optional. Paste the coordinates copied from a phone or Google Maps, or tap the place on the map.</p>`:null}
  <${Modal} wide=${true} open=${map} onClose=${()=>setMap(false)} title="Choose the exact place on the map">
   <p className="muted small">Tap the place. A card with its coordinates opens. Press "Use this location". You can also paste coordinates while the map is open.</p>
   <div className="mapbox"><${GeoMap} layers=${['zones','activity']} items=${pin} fit="lmma" compact=${true} height=${420} onPickSpot=${c=>{put(c);setMap(false);}}/></div>
  </${Modal}></div>`;
};

/* ---- one fisher check (one row of Form 1A); a seized item fills the Seizure Form ---- */
const blankFish=()=>({vessels:[],time:'',name:'',role:'',ev:[],id:'',phone:'',gear:'Hand line',gearId:'',qty:'',ground:'',origin:'Pate',code:'',action:ACTIONS[0],details:'',seized:false,items:[blankItem()],ll:null});
const blankMInc=()=>({cat:INC_CATS[0],time:'',desc:'',unknown:false,vessels:[],persons:[{name:'',role:'',id:'',phone:''}],code:'',ll:null,ev:[],gear:'None',gearId:'',qty:'',ground:'',origin:'',actionTaken:''});
const FisherRow=({e,i,set,del,pre})=>{
 const u=(k,v)=>set(i,{[k]:v});
 const seized=v=>set(i,{seized:v,items:v&&!(e.items[0]&&e.items[0].name)?[{name:(e.gear&&e.gear!=='None'?e.gear+' '+e.gearId:'').trim(),unit:'Piece',qty:e.qty||'1',value:''},...e.items.slice(1)]:e.items});
 const setIt=(k,key,v)=>set(i,{items:e.items.map((x,j)=>j===k?{...x,[key]:v}:x)});
 return html`<fieldset className="encrow"><legend>Fisher check ${i+1}</legend><div className="form">
  <${Field} label="Fisher's name" id=${pre+'n'+i}><${Inp} id=${pre+'n'+i} value=${e.name} onChange=${v=>u('name',v)}/></${Field}>
  <${Field} label="Role on the boat" id=${pre+'ro'+i}><${Sel} id=${pre+'ro'+i} value=${e.role||''} onChange=${v=>u('role',v)} opts=${ROLE_OPTS}/></${Field}>
  <${Field} label="ID number" id=${pre+'i'+i}><${Inp} id=${pre+'i'+i} value=${e.id} onChange=${v=>u('id',v)}/></${Field}>
  <${Field} label="Phone" id=${pre+'p'+i}><${Inp} id=${pre+'p'+i} type="tel" value=${e.phone} onChange=${v=>u('phone',v)}/></${Field}>
  <${Field} label="Time" id=${pre+'t'+i}><${Inp} id=${pre+'t'+i} type="time" value=${e.time} onChange=${v=>u('time',v)}/></${Field}>
  <${Field} label="Gear type" id=${pre+'g'+i}><${Sel} id=${pre+'g'+i} value=${e.gear} onChange=${v=>u('gear',v)} opts=${GEARS}/></${Field}>
  <${Field} label="Gear ID or quantity" id=${pre+'q'+i}><div className="two"><input aria-label="Gear ID" placeholder="Gear ID" value=${e.gearId} onChange=${x=>u('gearId',x.target.value)}/><input aria-label="Gear quantity" placeholder="Qty" value=${e.qty} onChange=${x=>u('qty',x.target.value)}/></div></${Field}>
  <${Field} label="Infringement" id=${pre+'c'+i} wide=${true}><${Sel} id=${pre+'c'+i} value=${e.code} onChange=${v=>u('code',v)} opts=${infOpts()}/></${Field}>
  <${Field} label="Action taken" id=${pre+'a'+i}><${Sel} id=${pre+'a'+i} value=${e.action} onChange=${v=>{set(i,{action:v});if(v==='Gear confiscated'&&!e.seized)seized(true);}} opts=${ACTIONS}/></${Field}>
  <${Field} label="Fishing ground" id=${pre+'f'+i}><${Inp} id=${pre+'f'+i} value=${e.ground} onChange=${v=>u('ground',v)} placeholder="Leave empty to use the patrol area"/></${Field}>
  <${Field} label="Details" id=${pre+'d'+i} wide=${true}><${Inp} id=${pre+'d'+i} value=${e.details} onChange=${v=>u('details',v)}/></${Field}>
  <${VesselRows} list=${e.vessels||[]} onChange=${v=>u('vessels',v)} pre=${pre+'fv'+i+'-'} title="Vessel caught on this check (not the patrol vessel)"/>
  <${Field} label="Seized" id=${pre+'s'+i} wide=${true}><label className="chk"><input type="checkbox" checked=${!!e.seized} onChange=${x=>seized(x.target.checked)}/> <span>Gear seized or confiscated (fills the Seizure Form)</span></label></${Field}>
  ${e.seized&&html`<div className="wide seizebox"><p className="small muted">Name each item seized. The Seizure Form (officer, station, place, time) fills itself.</p>${e.items.map((it,k)=>html`<div key=${k} className="seize-r"><input aria-label=${'Item '+(k+1)+' name'} placeholder="Item" value=${it.name} onChange=${x=>setIt(k,'name',x.target.value)}/><${Sel} id=${pre+'u'+i+'-'+k} value=${it.unit} onChange=${v=>setIt(k,'unit',v)} opts=${UNITS}/><input aria-label="Quantity" placeholder="Qty" type="number" value=${it.qty} onChange=${x=>setIt(k,'qty',x.target.value)}/><input aria-label="Value" placeholder="Value" type="number" value=${it.value} onChange=${x=>setIt(k,'value',x.target.value)}/></div>`)}${e.items.length<7&&html`<button type="button" className="btn small" onClick=${()=>u('items',[...e.items,blankItem()])}>Add an item</button>`}</div>`}
  <${Field} label="Where (optional GPS for this check)" id=${pre+'l'+i} wide=${true}><${GpsInput} id=${pre+'l'+i} value=${e.ll} onChange=${v=>u('ll',v)}/></${Field}>
  <${Field} label="Pictures of this check" id=${pre+'ev'+i} wide=${true}><${EvidenceBox} id=${pre+'ev'+i} photos=${e.ev||[]} scans=${[]} canEdit=${true} onChange=${v=>u('ev',v.photos)}/></${Field}>
  </div><button type="button" className="btn small" onClick=${()=>del(i)}>Remove this check</button></fieldset>`;
};
const IncRow=({c,i,set,del,pre})=>{
 const u=(k,v)=>set(i,{[k]:v});const sp=(k,key,v)=>set(i,{persons:c.persons.map((x,j)=>j===k?{...x,[key]:v}:x)});
 return html`<fieldset className="encrow"><legend>Incident ${i+1}</legend><div className="form">
  <${Field} label="Category" id=${pre+'c'+i}><${Sel} id=${pre+'c'+i} value=${c.cat} onChange=${v=>u('cat',v)} opts=${INC_CATS}/></${Field}>
  <${Field} label="Time" id=${pre+'t'+i}><${Inp} id=${pre+'t'+i} type="time" value=${c.time} onChange=${v=>u('time',v)}/></${Field}>
  <${Field} label="Infringement" id=${pre+'k'+i} wide=${true}><${Sel} id=${pre+'k'+i} value=${c.code} onChange=${v=>u('code',v)} opts=${infOpts()}/></${Field}>
  <${Field} label="What happened" id=${pre+'d'+i} wide=${true}><textarea id=${pre+'d'+i} rows="3" value=${c.desc} onChange=${e=>u('desc',e.target.value)}/></${Field}>
  <${VesselRows} list=${c.vessels||[]} onChange=${v=>u('vessels',v)} pre=${pre+'v'+i+'-'}/>
  <${Field} label="Persons not identified" id=${pre+'u'+i} wide=${true}><${Toggle} id=${pre+'u'+i} on=${c.unknown} onChange=${v=>u('unknown',v)} label="Persons not identified"/></${Field}>
  ${!c.unknown&&c.persons.map((p,k)=>html`<${Field} key=${k} label=${'Person '+(k+1)} id=${pre+'pn'+i+'-'+k} wide=${true}><div className="three four"><input id=${pre+'pn'+i+'-'+k} aria-label=${'Person '+(k+1)+' name'} placeholder="Name" value=${p.name} onChange=${e=>sp(k,'name',e.target.value)}/><input aria-label=${'Person '+(k+1)+' ID'} placeholder="ID number" value=${p.id} onChange=${e=>sp(k,'id',e.target.value)}/><input aria-label=${'Person '+(k+1)+' phone'} placeholder="Phone" value=${p.phone} onChange=${e=>sp(k,'phone',e.target.value)}/><${Sel} id=${pre+'pr'+i+'-'+k} value=${p.role||''} onChange=${v=>sp(k,'role',v)} opts=${ROLE_OPTS}/></div></${Field}>`)}
  ${!c.unknown&&html`<div className="wide"><button type="button" className="btn small" onClick=${()=>u('persons',[...c.persons,{name:'',role:'',id:'',phone:''}])}>Add another person</button></div>`}
  <${Field} label="Gear type" id=${pre+'g'+i}><${Sel} id=${pre+'g'+i} value=${c.gear||'None'} onChange=${v=>u('gear',v)} opts=${GEARS}/></${Field}>
  <${Field} label="Gear ID or quantity" id=${pre+'gq'+i}><div className="two"><input aria-label="Gear ID" placeholder="Gear ID" value=${c.gearId||''} onChange=${x=>u('gearId',x.target.value)}/><input aria-label="Gear quantity" placeholder="Qty" value=${c.qty||''} onChange=${x=>u('qty',x.target.value)}/></div></${Field}>
  <${Field} label="Fishing ground" id=${pre+'gr'+i}><${Inp} id=${pre+'gr'+i} value=${c.ground||''} onChange=${v=>u('ground',v)} placeholder="Leave empty to use the patrol area"/></${Field}>
  <${Field} label="BMU origin" id=${pre+'or'+i}><${Inp} id=${pre+'or'+i} value=${c.origin||''} onChange=${v=>u('origin',v)}/></${Field}>
  <${Field} label="Action taken" id=${pre+'at'+i} wide=${true}><${Sel} id=${pre+'at'+i} value=${c.actionTaken||''} onChange=${v=>u('actionTaken',v)} opts=${[['','Not recorded'],...ACTIONS]}/></${Field}>
  <${Field} label="Where (optional GPS)" id=${pre+'l'+i} wide=${true}><${GpsInput} id=${pre+'l'+i} value=${c.ll} onChange=${v=>u('ll',v)}/></${Field}>
  <${Field} label="Evidence for this incident" id=${pre+'e'+i} wide=${true}><${EvidenceBox} id=${pre+'e'+i} photos=${c.ev} scans=${[]} canEdit=${true} onChange=${v=>u('ev',v.photos)}/></${Field}>
  </div><button type="button" className="btn small" onClick=${()=>del(i)}>Remove this incident</button></fieldset>`;
};

/* ---- the form ---- */
const ManualPatrol=({who='admin',onClose,edit})=>{
 const {role,account,setPatrols,setIncidents,log,toast,settings}=useApp();
 const me=account?account.name:'';const admin=role==='admin';const rg=LOOK.rangers||[];const pre=who==='ranger'?'mr-':'ma-';
 const [f,setF]=useState(()=>edit&&edit.draftForm?{...edit.draftForm,ev:((edit.photos&&edit.photos.length)?edit.photos:(edit.draftForm.ev||[])).map(x=>({...x}))}:({date:isoToday(),start:'',end:'',objective:'Surveillance',bmu:(account&&account.bmu)||'pate',leader:who==='ranger'?me:'',leaderPhone:who==='ranger'&&account?account.phone||'':'',phoneAuto:true,crew:[],crewOther:'',cox:'',boat:'',refuel:(edit&&edit.refuel)||'',boatLegs:[],legsMode:edit&&!(edit.boatLegs||[]).length?'no':'yes',areas:['Iweni LMMA','',''],ll:null,inLmma:true,km:'',fuel:'',joint:false,jointWith:[],bmuOther:'',parts:{},bmuCount:'',chal:{},chalText:'',obs:'',action:'',prepName:who==='ranger'?me:'',prepDesig:'Marine Ranger',sign:(edit&&edit.prep&&edit.prep.sign)||null,signReq:!!(edit&&edit.signReq),enc:[],incs:[],ev:[]}));
 const [busy,setBusy]=useState(false);
 const u=(k,v)=>setF(o=>({...o,[k]:v}));
 const setLeader=v=>setF(o=>{const st=staffOf(v);const known=!!(st&&st.phone);return {...o,leader:v,leaderPhone:known?st.phone:(o.phoneAuto?'':o.leaderPhone),phoneAuto:known?true:o.phoneAuto,prepName:o.prepName&&o.prepName!==o.leader?o.prepName:v};});
 const togList=(k,v)=>setF(o=>({...o,[k]:o[k].includes(v)?o[k].filter(x=>x!==v):[...o[k],v]}));
 const setEnc=(i,patch)=>setF(o=>({...o,enc:o.enc.map((x,j)=>j===i?{...x,...patch}:x)}));
 const setInc=(i,patch)=>setF(o=>({...o,incs:o.incs.map((x,j)=>j===i?{...x,...patch}:x)}));
 const inLmmaNow=f.ll?!!zoneAt(f.ll.lat,f.ll.lon):f.inLmma;
 const names=rg.map(r=>r.name);
 const crewPool=rg.filter(r=>r.name!==f.leader);
 const autoCount=Math.max(1,new Set([f.leader.trim(),...f.crew,...cleanNames(f.crewOther),...(who==='ranger'&&me?[me]:[])].filter(Boolean)).size+(f.cox&&!f.crew.includes(f.cox)&&f.cox!==f.leader?1:0));
 const submit=(asDraft)=>{
  if(!asDraft&&who==='ranger'&&!f.sign){toast('Sign the report before you submit it. The signature box is at the bottom of the form.');return;}
  const miss=[];if(!f.date)miss.push('the date');if(!f.leader.trim())miss.push('the patrol leader');if(!f.start)miss.push('the time out');
  if(!asDraft&&miss.length){toast('Fill in '+miss.join(', ')+'.');return;}
  if(!asDraft&&f.date>isoToday()){toast('The patrol date is in the future. Check the date.');return;}
  setBusy(true);
  try{
   const id=edit?edit.id:newId('PT');const label=isoLabel(f.date||isoToday());const leader=f.leader.trim();const ll=f.ll;const areas=f.areas.map(s=>s.trim()).filter(Boolean);
   const crew=[...f.crew,...cleanNames(f.crewOther)];const rangers=[...new Set([leader,...crew,...(who==='ranger'&&me?[me]:[])])].filter(Boolean);
   const inL=ll?!!zoneAt(ll.lat,ll.lon):!!f.inLmma;
   const area=areas[0]||(inL?'Iweni LMMA':'');
   const agencies=f.joint?Object.keys(f.parts).filter(k=>!['bmu','other'].includes(k)&&+f.parts[k]>0):[];
   const parts={bmu:+f.bmuCount>0?+f.bmuCount:autoCount,...Object.fromEntries(Object.entries(f.parts).filter(([k,v])=>f.joint&&k!=='bmu'&&+v>0).map(([k,v])=>[k,+v]))};
   const when=t=>{if(!t)return '';const d=new Date(f.date+'T'+t+':00');return isNaN(d)?'':d.toISOString();};
   const pBase={id,leader,date:label,county:'Lamu',bmu:f.bmu};
   if(asDraft){
    const d=withForm({...(edit||{}),id,iso:f.date||isoToday(),date:label,start:f.start,end:f.end||'—',leader,leaderPhone:f.leaderPhone.trim(),rangers,bmu:f.bmu,boat:f.boat,boatExt:isOtherBoat(f),boatId:isOtherBoat(f)?(f.boatId||''):'',boatLegs:f.legsMode==='no'?[]:cleanLegs(f.boatLegs),noLegs:!!f.boat&&f.legsMode==='no',refuel:f.boat&&f.refuel!==''?+f.refuel||0:'',cox:f.cox,objective:f.objective,area,areas,status:'Draft',manual:true,source:'Manual entry (draft)',enteredBy:(edit&&edit.enteredBy)||me,review:'—',draftForm:f,enc:[],seiz:[],obs:0,inc:0,incList:[],obsList:[],photos:(f.ev||[]).map(x=>({...x})),scans:(edit&&edit.scans)||[],track:[],equip:[],events:(edit&&edit.events)||[],km:+f.km||0,secs:0});
    setPatrols(x=>x.some(q=>q.id===id)?x.map(q=>q.id===id?d:q):[d,...x]);
    log('Saved manual patrol draft','Patrols',id);toast('Draft saved. Open it from Drafts to finish and submit.');onClose&&onClose(null);setBusy(false);return;
   }
   const enc=[],seiz=[],events=[{t:when(f.start),k:'start',n:'Left at '+ampm(f.start)+(area?' for '+area:''),ll:ll?[ll.lat,ll.lon]:null}];
   f.enc.filter(r=>r.name.trim()||r.code||r.details.trim()||r.id.trim()).forEach(r=>{
    const n=enc.length+1;const rl=r.ll?[r.ll.lat,r.ll.lon]:(ll?[ll.lat,ll.lon]:null);
    const rec={n,time:r.time||'',name:r.name.trim(),role:r.role||'',ev:(r.ev||[]).map(x=>({...x})),id:r.id.trim(),phone:r.phone.trim(),gear:r.gear||'None',gearId:r.gearId||'',qty:r.qty||'',ground:r.ground.trim()||area,origin:r.origin.trim()||'Pate',code:r.code||'',action:r.action||'',details:r.details.trim(),vessels:cleanVes(r.vessels),vessel:vesTxt(r.vessels),seized:!!r.seized,ll:rl};
    enc.push(rec);events.push({t:when(r.time),k:rec.seized?'seizure':'check',n:rec.name||'Fisher check',ll:rl});
    if(rec.seized){let items=(r.items||[]).filter(x=>x.name.trim());if(!items.length)items=[{name:(rec.gear&&rec.gear!=='None'?rec.gear+' '+rec.gearId:'Item seized').trim(),unit:'Piece',qty:rec.qty||'1',value:''}];seiz.push({...mkSeizure(rec,items,pBase,1),no:'SZ-'+id.slice(-4)+'-'+n});}
   });
   const incList=[],incRecs=[];
   f.incs.filter(c=>c.desc.trim()||c.persons.some(p=>p.name.trim())||cleanVes(c.vessels).length).forEach((c,ci)=>{
    const iid=(edit&&edit.incList&&edit.incList[ci]&&edit.incList[ci].id)||newId('INC');const cl=c.ll||ll;const xy=cl?proj(cl.lat,cl.lon):[null,null];const pl=c.unknown?[]:c.persons.filter(p=>p.name.trim()).map(p=>({name:p.name.trim(),role:p.role||'',id:(p.id||'').trim(),phone:(p.phone||'').trim()}));
    const ev=(c.ev||[]).map(x=>({...x}));const t=c.time||f.start;
    const vs=cleanVes(c.vessels);incList.push({id:iid,cat:c.cat,desc:c.desc.trim()||'No description',date:label,iso:f.date,time:t,persons:pl,vessels:vs,unknown:!pl.length,code:c.code||'',gear:c.gear||'None',gearId:c.gearId||'',qty:c.qty||'',ground:(c.ground||'').trim(),origin:(c.origin||'').trim(),actionTaken:c.actionTaken||'',ll:cl?[cl.lat,cl.lon]:null,photos:ev});
    incRecs.push({id:iid,iso:f.date,date:label,time:t,cat:c.cat,ranger:who==='ranger'?me:leader,patrol:id,desc:c.desc.trim()||'No description',personsList:pl,vesselsList:vs,personsUnknown:!pl.length,persons:pl.length?pl.map(x=>x.name).join(', '):'Not identified',code:c.code||'',gear:c.gear||'None',gearId:c.gearId||'',qty:c.qty||'',ground:(c.ground||'').trim(),origin:(c.origin||'').trim(),actionTaken:c.actionTaken||'',action:c.actionTaken||(admin?'Recorded by office':'Reported on the manual patrol form'),ref:'None',stage:0,x:xy[0],y:xy[1],lat:cl?cl.lat:null,lon:cl?cl.lon:null,loc:'sensitive',photos:ev});
    events.push({t:when(t),k:'incident',n:c.cat,ll:cl?[cl.lat,cl.lon]:null});
   });
   /* people named on an incident also go on Form 1A, so the forms are complete however the ranger entered them */
   incList.forEach(c=>{const ps=c.persons.length?c.persons:[{name:'Not identified',role:'',id:'',phone:''}];ps.forEach(x=>{
    if(c.persons.length&&!cleanVes(c.vessels).length&&enc.some(e=>e.name.trim().toLowerCase()===x.name.toLowerCase()&&(!x.id||!e.id||e.id===x.id)))return;
    enc.push({n:enc.length+1,incId:c.id,vessels:cleanVes(c.vessels),vessel:vesTxt(c.vessels),time:c.time||'',name:x.name,role:x.role||'',id:x.id||'',phone:x.phone||'',gear:c.gear||'None',gearId:c.gearId||'',qty:c.qty||'',ground:c.ground||area,origin:c.origin||'',code:c.code||'',action:c.actionTaken||(admin?'Recorded by office':'Reported on the manual patrol form'),details:c.desc,seized:false,ll:c.ll});});});
   if(f.end)events.push({t:when(f.end),k:'stop',n:'Back at '+ampm(f.end),ll:null});
   events.push({t:new Date().toISOString(),k:'manual',n:'Entered by '+(me||'the office')+' from the patrol form',ll:null});
   const p={id,iso:f.date,date:label,start:f.start,end:f.end||'—',objective:f.objective,leader,leaderPhone:f.leaderPhone.trim(),rangers,cox:f.cox,boat:f.boat,boatExt:isOtherBoat(f),boatId:isOtherBoat(f)?(f.boatId||''):'',boatLegs:f.legsMode==='no'?[]:cleanLegs(f.boatLegs),noLegs:!!f.boat&&f.legsMode==='no',bmu:f.bmu,mode:f.joint?'joint':'single',jointWith:f.joint?f.jointWith.filter(x=>x!==f.bmu):[],bmuOther:f.joint?cleanNames(f.bmuOther):[],agencies,partnersOther:[],parts,area,areas,inLmma:inL,manualLL:ll?[ll.lat,ll.lon]:null,km:+f.km||0,fuel:f.fuel===''?'':+f.fuel,status:'Completed',review:admin?'Reviewed':'Pending review',manual:true,source:'Manual entry',enteredBy:(edit&&edit.enteredBy)||me,draftForm:f,enteredAt:new Date().toISOString(),obs:0,inc:incRecs.length,enc,seiz,obsList:[],incList,photos:f.ev.map(x=>({...x})),scans:(edit&&edit.scans)||[],equip:[],track:[],events,observations:f.obs.trim(),action:f.action.trim()||'—',chal:{...f.chal,otherText:f.chalText},attach:{capture:true,seizure:seiz.length>0,mcs:enc.some(e=>e.code),other:f.ev.length>0},prep:{name:f.prepName.trim()||leader,desig:f.prepDesig||'Marine Ranger',date:label,sign:f.sign||null},signReq:!f.sign&&!!f.signReq,mcsx:{},secs:0};
   setPatrols(x=>x.some(q=>q.id===id)?x.map(q=>q.id===id?p:q):[p,...x]);if(edit||incRecs.length)setIncidents(x=>{const ids=new Set(incRecs.map(i=>i.id));const rest=x.filter(i=>!ids.has(i.id)&&!(admin&&edit&&i.patrol===id));return [...incRecs.map(n=>({...(x.find(o=>o.id===n.id)||{}),...n})),...rest];});
   log(edit?'Updated manual patrol':'Entered manual patrol','Patrols',id+(incRecs.length?' · '+incRecs.length+' incident(s)':'')+(enc.length?' · '+enc.length+' fisher check(s)':''));
   toast('Patrol '+id+' saved. Form 1A, the report'+(seiz.length?' and '+seiz.length+' seizure form(s)':'')+' are ready.');
   onClose&&onClose(id);
  }catch(e){toast('Could not save the patrol: '+(e.message||'unexpected problem'));}
  setBusy(false);
 };
 const cls=who==='ranger'?'chks':'checks';
 return html`<div className="form mp-form">
  <p className="wide muted small">Fill in the paper patrol log once and press Save, or press Save as draft to finish later. POps builds the patrol record, Form 1A, the BMU patrol report, the MCS outcome sheet, the seizure forms and the incident records for you. No live GPS tracking is used.</p>
  <h4 className="mini-h wide">Patrol</h4>
  <${Field} label="Patrol date" id=${pre+'d'}><${Inp} id=${pre+'d'} type="date" value=${f.date} onChange=${v=>u('date',v)}/></${Field}>
  <${Field} label="Objective" id=${pre+'o'}><${Sel} id=${pre+'o'} value=${f.objective} onChange=${v=>u('objective',v)} opts=${OBJECTIVES}/></${Field}>
  <${Field} label="Time out (left)" id=${pre+'t1'}><${Inp} id=${pre+'t1'} type="time" value=${f.start} onChange=${v=>u('start',v)}/></${Field}>
  <${Field} label="Time in (back)" id=${pre+'t2'}><${Inp} id=${pre+'t2'} type="time" value=${f.end} onChange=${v=>u('end',v)}/></${Field}>
  <${Field} label="Patrol leader" id=${pre+'l'}><${Inp} id=${pre+'l'} list=${pre+'names'} value=${f.leader} onChange=${setLeader} placeholder="Choose or type the name"/></${Field}>
  <datalist id=${pre+'names'}>${names.map(n=>html`<option key=${n} value=${n}/>`)}</datalist>
  <${Field} label="Leader phone" id=${pre+'lp'}><${Inp} id=${pre+'lp'} type="tel" value=${f.leaderPhone} onChange=${v=>setF(o=>({...o,leaderPhone:v,phoneAuto:false}))} placeholder="07.."/></${Field}>
  <${Field} label="BMU" id=${pre+'b'}><${Sel} id=${pre+'b'} value=${f.bmu} onChange=${v=>u('bmu',v)} opts=${BMUS.map(b=>[b.id,b.name])}/></${Field}>
  <${BoatPick} id=${pre+'bt'} f=${f} patch=${o=>setF(x=>({...x,...o}))}/>
  ${f.boat&&html`<${Field} label="Coxswain" id=${pre+'cx'}><${Inp} id=${pre+'cx'} list=${pre+'names'} value=${f.cox} onChange=${v=>u('cox',v)}/></${Field}>`}
  ${f.boat&&html`<${Field} label="Did the boat have trip legs recorded?" id=${pre+'lm'} wide=${true}><${Sel} id=${pre+'lm'} value=${f.legsMode||'yes'} onChange=${v=>u('legsMode',v)} opts=${[['yes','Yes, add the boat legs'],['no','No legs. Only the patrol start and end times']]}/><span className="muted small">With no legs the boat hours are not worked out from the patrol time. Add the real running hours later in Boats and Equipment.</span></${Field}>`}
  ${f.boat&&(f.legsMode||'yes')==='yes'&&html`<div className="wide"><p className="muted small"><b>Boat trip.</b> Record each leg of the boat movement: where it left from, where it went and the times. Out and back is two legs. The coxswain checks these later in Boats and Equipment, and boat hours are counted from the legs.</p><${LegsEditor} legs=${(f.boatLegs&&f.boatLegs.length)?f.boatLegs:[blankLeg()]} setLegs=${fn=>setF(o=>({...o,boatLegs:fn((o.boatLegs&&o.boatLegs.length)?o.boatLegs:[blankLeg()])}))} places=${boatPlaces(f.boat)} pre=${pre+'bl'} compact=${true}/></div>`}
  <${Field} label="Other rangers on the patrol" id=${pre+'crew'} wide=${true}><div className=${cls}>${crewPool.map(r=>html`<label key=${r.name} className="chk"><input type="checkbox" checked=${f.crew.includes(r.name)} onChange=${()=>togList('crew',r.name)}/> <span>${r.name}</span></label>`)}${crewPool.length===0&&html`<span className="muted small">No other ranger accounts yet.</span>`}</div><${Inp} id=${pre+'crew2'} value=${f.crewOther} onChange=${v=>u('crewOther',v)} placeholder="Others by name, separated with commas"/></${Field}>
  <${Field} label="People from the BMU on the patrol (incl. boatmen)" id=${pre+'bc'}><${Inp} id=${pre+'bc'} type="number" value=${f.bmuCount} onChange=${v=>u('bmuCount',v)} placeholder=${'Worked out: '+autoCount}/></${Field}>
  <${Field} label="Distance (km, optional)" id=${pre+'km'}><${Inp} id=${pre+'km'} type="number" value=${f.km} onChange=${v=>u('km',v)}/></${Field}>
  ${f.boat&&html`<${Field} label="Refuelled (litres, if the boat was refuelled)" id=${pre+'rf'}><${Inp} id=${pre+'rf'} type="number" value=${f.refuel} onChange=${v=>u('refuel',v)}/></${Field}>`}
  <${Field} label="Fuel used (litres, optional)" id=${pre+'fu'}><${Inp} id=${pre+'fu'} type="number" value=${f.fuel} onChange=${v=>u('fuel',v)}/></${Field}>
  <${Field} label="Joint patrol with other BMUs or agencies" id=${pre+'jt'} wide=${true}><${Toggle} id=${pre+'jt'} on=${f.joint} onChange=${v=>u('joint',v)} label="Joint patrol"/></${Field}>
  ${f.joint&&html`<${Field} label="Other BMUs on the patrol" id=${pre+'jw'} wide=${true}><div className=${cls}>${BMUS.filter(b=>b.id!==f.bmu).map(b=>html`<label key=${b.id} className="chk"><input type="checkbox" checked=${f.jointWith.includes(b.id)} onChange=${()=>togList('jointWith',b.id)}/> <span>${b.name}</span></label>`)}</div><${Inp} id=${pre+'jo'} value=${f.bmuOther} onChange=${v=>u('bmuOther',v)} placeholder="Other BMUs not listed, separated with commas"/></${Field}>
   <${Field} label="People from each agency" id=${pre+'pg'} wide=${true}><div className="partsgrid">${AGENCIES.filter(a=>a[0]!=='bmu').map(a=>html`<label key=${a[0]} className="pg"><span>${a[1]}</span><input type="number" min="0" aria-label=${a[1]} value=${f.parts[a[0]]||''} onChange=${e=>setF(o=>({...o,parts:{...o.parts,[a[0]]:e.target.value}}))}/></label>`)}</div></${Field}>`}
  <h4 className="mini-h wide">Where</h4>
  <${Field} label="Areas patrolled (fishing grounds, landing sites)" id=${pre+'a0'} wide=${true}><div className="areas">${f.areas.map((a,i)=>html`<input key=${i} id=${i?pre+'a'+i:pre+'a0'} aria-label=${'Patrol area '+(i+1)} placeholder=${(i+1)+'.'} value=${a} onChange=${e=>setF(o=>({...o,areas:o.areas.map((x,j)=>j===i?e.target.value:x)}))}/>`)}</div></${Field}>
  <${Field} label="Patrol location (GPS, optional)" id=${pre+'gps'} wide=${true}><${GpsInput} id=${pre+'gps'} value=${f.ll} onChange=${v=>u('ll',v)}/></${Field}>
  <${Field} label="Inside the Iweni LMMA" id=${pre+'in'} wide=${true}>${f.ll?html`<p className="small">${inLmmaNow?'Yes. The coordinates are inside the Iweni LMMA, so this counts as an LMMA visit.':'No. The coordinates are outside the Iweni LMMA.'}</p>`:html`<label className="chk"><input type="checkbox" checked=${f.inLmma} onChange=${e=>u('inLmma',e.target.checked)}/> <span>The patrol went inside the Iweni LMMA (counts as an LMMA visit)</span></label>`}</${Field}>
  <h4 className="mini-h wide">Fisher checks and infringements (Form 1A) — ${f.enc.length}</h4>
  <div className="wide encedit">${f.enc.map((e,i)=>html`<${FisherRow} key=${i} e=${e} i=${i} pre=${pre+'fc'} set=${setEnc} del=${k=>setF(o=>({...o,enc:o.enc.filter((_,j)=>j!==k)}))}/>`)}
   <button type="button" className="btn small" id=${pre+'add-fc'} onClick=${()=>setF(o=>{const l=o.enc[o.enc.length-1];return {...o,enc:[...o.enc,l?{...blankFish(),gear:l.gear,ground:l.ground,origin:l.origin,action:l.action,time:l.time}:blankFish()]};})}>${f.enc.length?'Add another fisher check (same gear, ground and time)':'Add a fisher check'}</button></div>
  <h4 className="mini-h wide">Incidents during the patrol — ${f.incs.length}</h4>
  <div className="wide encedit">${f.incs.map((c,i)=>html`<${IncRow} key=${i} c=${c} i=${i} pre=${pre+'ic'} set=${setInc} del=${k=>setF(o=>({...o,incs:o.incs.filter((_,j)=>j!==k)}))}/>`)}
   <button type="button" className="btn small" id=${pre+'add-in'} onClick=${()=>setF(o=>({...o,incs:[...o.incs,blankMInc()]}))}>${f.incs.length?'Add another incident':'Add an incident'}</button></div>
  <h4 className="mini-h wide">Report</h4>
  <${Field} label="Challenges faced" id=${pre+'ch'} wide=${true}><div className=${cls}>${Object.keys(CHAL).map(k=>html`<label key=${k} className="chk"><input type="checkbox" checked=${!!f.chal[k]} onChange=${e=>setF(o=>({...o,chal:{...o.chal,[k]:e.target.checked}}))}/> <span>${CHAL[k][0]}</span></label>`)}</div>${f.chal.other&&html`<${Inp} id=${pre+'cht'} value=${f.chalText} onChange=${v=>u('chalText',v)} placeholder="Describe the other challenge"/>`}</${Field}>
  <${Field} label="Observations and notes" id=${pre+'ob'} wide=${true}><textarea id=${pre+'ob'} rows="3" value=${f.obs} onChange=${e=>u('obs',e.target.value)}/></${Field}>
  <${Field} label="Action taken" id=${pre+'ac'} wide=${true}><${Inp} id=${pre+'ac'} value=${f.action} onChange=${v=>u('action',v)}/></${Field}>
  <${Field} label="Report prepared by" id=${pre+'pn'}><${Inp} id=${pre+'pn'} value=${f.prepName} onChange=${v=>u('prepName',v)} placeholder=${f.leader||'Name'}/></${Field}>
  <${Field} label="Designation" id=${pre+'pd'}><${Inp} id=${pre+'pd'} value=${f.prepDesig} onChange=${v=>u('prepDesig',v)}/></${Field}>
  <div className="wide"><${SignBlock} value=${f.sign} onChange=${v=>u('sign',v)} signReq=${f.signReq} onSignReq=${v=>u('signReq',v)} canAsk=${admin&&who!=='ranger'} required=${who==='ranger'} label="Signature of the person who prepared the report"/></div>
  <h4 className="mini-h wide">Evidence</h4>
  <${Field} label="Photos and documents (the paper log, scans, photos of gear)" id=${pre+'ev'} wide=${true}><${EvidenceBox} id=${pre+'ev'} photos=${f.ev} scans=${[]} canEdit=${true} onChange=${v=>u('ev',v.photos)}/></${Field}>
  <div className="form-foot wide"><${Btn} onClick=${onClose}>Cancel</${Btn}><${Btn} id=${pre+'draft'} onClick=${()=>submit(true)} disabled=${busy}>Save as draft</${Btn}><${Btn} kind="primary" id=${pre+'save'} onClick=${()=>submit(false)} disabled=${busy}>${edit&&edit.status!=='Draft'?'Save changes':'Save patrol and generate forms'}</${Btn}></div></div>`;
};

/* ---- the Live / Manual switch (Super Admin) ---- */
const PatrolModeSwitch=({compact})=>{
 const {settings,setSettings,log,toast}=useApp();const m=patrolMode(settings);
 const set=v=>{if(v===m)return;setSettings(s=>({...s,patrolMode:v}));log('Changed patrol recording mode','Patrols',v==='manual'?'Manual (form)':'Live (GPS)');toast(v==='manual'?'Manual mode is on. Rangers now submit a patrol form instead of tracking live.':'Live mode is on. Rangers track patrols with GPS again.');};
 return html`<div className=${'modesw'+(compact?' compact':'')}><div className="seg" role="group" aria-label="Patrol recording mode"><button type="button" id="mode-live" className=${'segb '+(m==='live'?'on':'')} aria-pressed=${m==='live'} onClick=${()=>set('live')}>Live (GPS)</button><button type="button" id="mode-manual" className=${'segb '+(m==='manual'?'on':'')} aria-pressed=${m==='manual'} onClick=${()=>set('manual')}>Manual (form)</button></div>
 <small className="muted">${m==='live'?'Rangers start a patrol on their phone and the route is tracked with GPS.':'Rangers fill in and submit the patrol form. No live tracking. Patrols already running can still be finished.'}</small></div>`;
};
