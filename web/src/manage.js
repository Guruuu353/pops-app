/* ============ admin: edit and remove records ============ */
const TA=({id,value,onChange,rows=3})=>html`<textarea id=${id} rows=${rows} style=${{width:'100%'}} value=${value||''} onChange=${e=>onChange(e.target.value)}/>`;
const isoLabel=iso=>{const a=String(iso||'').split('-');return a.length===3?(+a[2])+' '+['Jan','Feb','Mar','Apr','May','Jun','Jul','Aug','Sep','Oct','Nov','Dec'][+a[1]-1]+' '+a[0]:iso;};
const cleanNames=s=>String(s||'').split(/[,;\n]/).map(x=>x.trim()).filter(Boolean);

const ConfirmDel=({open,onClose,what,onYes})=>html`<${Modal} open=${open} onClose=${onClose} title="Delete this record?"><div className="form">
 <p className="wide">You are about to delete <b>${what}</b>. It is removed for everyone and the action is written to the audit trail. This cannot be undone.</p>
 <div className="form-foot wide"><${Btn} onClick=${onClose}>Keep it</${Btn}><${Btn} kind="primary" id="del-yes" onClick=${onYes}>Yes, delete</${Btn}></div></div></${Modal}>`;

const PatrolEdit=({p,onClose})=>{
 const {setPatrols,log,toast,vlog,setVlog,fleet,setFleet}=useApp();
 const [f,setF]=useState(()=>({iso:p.iso||'',start:p.start||'',end:p.end==='—'?'':p.end,leader:p.leader,rangers:(p.rangers||[]).join(', '),boat:p.boat,boatExt:!!p.boatExt,boatId:p.boatId||'',boatLegs:(p.boatLegs&&p.boatLegs.length)?p.boatLegs.map(l=>blankLeg(l)):[],cox:p.cox,area:p.area,inLmma:!!p.inLmma,status:p.status,review:p.review,objective:p.objective==='—'?'':p.objective,km:p.km||'',observations:p.observations||'',challenges:p.challenges||'',action:p.action==='—'?'':p.action,bmu:p.bmu||'pate',leaderPhone:p.leaderPhone||'',fuel:p.fuel||'',bmuOther:(p.bmuOther||[]).join(', '),jointWith:(p.jointWith||[]).join(', '),partnersOther:(p.partnersOther||[]).join(', '),sign:(p.prep&&p.prep.sign)||null,signReq:!!p.signReq,prepName:(p.prep&&p.prep.name)||'',prepDesig:(p.prep&&p.prep.desig)||'',chal:{...(p.chal||{})},chalText:(p.chal&&p.chal.otherText)||'',parts:{...(p.parts||{})}}));
 /* Form 1A rows: for an imported patrol this starts with the entry-log rows matched to it, so they can be corrected and kept */
 const [enc,setEnc]=useState(()=>(fillForm(p).enc||[]).map(e=>({...e})));
 const [ll,setLl]=useState(()=>p.manualLL&&p.manualLL.length>1?{lat:p.manualLL[0],lon:p.manualLL[1]}:null);
 const [ev,setEv]=useState(()=>({photos:(p.photos||[]).slice(),scans:(p.scans||[]).slice()}));
 const eu=(i,k,v)=>setEnc(a=>a.map((e,j)=>j===i?{...e,[k]:v}:e));
 const u=(k,v)=>setF(o=>({...o,[k]:v}));
 const names=[...(LOOK.rangers||[]),...(LOOK.coxswains||[])].map(x=>x.name);
 const save=()=>{
  if(!f.iso){toast('Enter the date');return;}
  const rg=cleanNames(f.rangers);const leader=f.leader.trim()||rg[0]||'';const all=rg.includes(leader)||!leader?rg:[leader,...rg];
  setPatrols(x=>x.map(q=>q.id===p.id?{...q,iso:f.iso,date:isoLabel(f.iso),start:f.start,end:f.end||'—',leader,rangers:all,boat:f.boat,boatExt:isOtherBoat(f),boatId:isOtherBoat(f)?(f.boatId||''):'',boatLegs:cleanLegs(f.boatLegs),boatVerified:(JSON.stringify(cleanLegs(f.boatLegs))===JSON.stringify(cleanLegs(q.boatLegs)))?q.boatVerified:undefined,cox:f.cox,area:f.area,areas:[f.area,...(q.areas||[]).slice(1)].filter(Boolean),inLmma:ll?!!zoneAt(ll.lat,ll.lon):f.inLmma,manualLL:ll?[ll.lat,ll.lon]:null,photos:ev.photos,scans:ev.scans,status:f.status,review:f.review||'—',objective:f.objective||'—',km:+f.km||0,observations:f.observations,challenges:f.challenges,action:f.action||'—',bmu:f.bmu,leaderPhone:f.leaderPhone,fuel:f.fuel===''?q.fuel:+f.fuel,bmuOther:cleanNames(f.bmuOther),partnersOther:cleanNames(f.partnersOther),prep:{...(q.prep||{}),name:f.prepName,desig:f.prepDesig,sign:f.sign||null},signReq:!f.sign&&!!f.signReq,chal:{...f.chal,otherText:f.chalText},parts:Object.fromEntries(Object.entries(f.parts).map(([k,v])=>[k,+v||0])),enc:enc.map((e,i)=>({...e,n:i+1,vessels:cleanVes(e.vessels),vessel:vesTxt(e.vessels),seized:!!e.seized||/confiscat/i.test(e.action||'')})),edited:new Date().toISOString()}:q));
  const nl=cleanLegs(f.boatLegs);const linked=(vlog||[]).filter(v=>v.patrol===p.id);let synced=0;let dTot=0;
  if(linked.length&&setVlog){const tids=[...new Set(linked.map(v=>v.trip||v.id))];
   const trk=!!(fleet&&fleet[f.boat]&&fleet[f.boat].meta&&fleet[f.boat].meta.trackHours);const sameBoat=f.boat===p.boat;
   const tnote='Patrol '+p.id+(all.length?', crew: '+all.join(', '):'');
   const run=a=>a.reduce((t,r)=>t+(r.dep&&r.arr?legRun(r):0),0);
   let out=vlog.slice();
   tids.forEach(tid=>{const old=out.filter(v=>(v.trip||v.id)===tid).sort((a,b)=>(a.leg||1)-(b.leg||1));if(!old.length)return;const o0=old[0];const n=nl.length?nl.length:old.length;
    const lg=i=>nl.length?nl[i]:old[i];const oR=run(old);const nR=run(Array.from({length:n},(_,i)=>lg(i)));const d=(trk||!sameBoat||old[0].draft)?0:r1(nR-oR);
    const base={};if(!trk&&!o0.draft&&nl.length)Object.keys(o0.m||{}).forEach(k=>{if(o0.m[k]!=null)base[k]=r1(o0.m[k]-(o0.dep&&o0.arr?legRun(o0):0));});
    let cum=0;
    const rows=Array.from({length:n},(_,i)=>{const ol=old[Math.min(i,old.length-1)];const l=lg(i);const keep=i<old.length;const ln=keep?(ol.lnote!=null?ol.lnote:(ol.note||'').split(' · ').filter(x=>!/^Patrol /.test(x)).join(' · ')):'';
     if(l.dep&&l.arr)cum+=legRun(l);
     const m=keep?(ol.m||{}):{};const nm=Object.keys(base).length?Object.fromEntries(Object.keys(base).map(k=>[k,r1(base[k]+cum)])):m;
     return {...ol,id:tid+'-L'+(i+1),trip:tid,leg:i+1,legs:n,legLabel:legLabel(i,n),boat:f.boat||ol.boat,date:f.iso||ol.date,dep:l.dep,from:l.from,to:l.to,arr:l.arr,lnote:ln,tnote,note:[ln,tnote].filter(Boolean).join(' · '),m:nm,fuel:i===0?(f.fuel!==''?String(f.fuel):(o0.fuel||'')):'',def:i===0?o0.def:'',editedBy:'Patrol edit',editedAt:new Date().toISOString()};});
    const key=o0.date+(o0.dep||'');
    out=out.filter(v=>(v.trip||v.id)!==tid);
    if(d)out=out.map(x=>x.boat===o0.boat&&!x.draft&&(x.date+(x.dep||''))>key?{...x,m:Object.fromEntries(Object.entries(x.m||{}).map(([k,v])=>[k,v==null?v:r1(v+d)]))}:x);
    out=[...out,...rows];dTot+=d;});
   setVlog(()=>out);synced=tids.length;
   if(dTot&&setFleet)setFleet(x=>x[f.boat]?{...x,[f.boat]:{...x[f.boat],engines:x[f.boat].engines.map(e=>({...e,hrs:Math.max(0,r1(e.hrs+dTot))}))}}:x);}
  log('Edited patrol','Patrols',p.id+(synced?', '+synced+' linked vessel log '+(synced>1?'trips':'trip')+' updated'+(dTot?', engine hours '+(dTot>0?'+':'')+dTot+' h':''):'')+(f.iso!==p.iso?', date '+p.iso+' to '+f.iso:'')+(f.start!==p.start||(f.end||'—')!==p.end?', times '+(p.start||'')+'-'+(p.end||'')+' to '+f.start+'-'+(f.end||'—'):'')+(f.boat!==p.boat?', boat '+(p.boat||'none')+' to '+(f.boat||'none'):'')+(f.status!==p.status?', status '+p.status+' to '+f.status:''));toast('Patrol '+p.id+' saved'+(synced?'. The linked vessel log entry was updated too.':''));onClose();
 };
 return html`<div className="form">
  <${Field} label="Date" id="pe-d"><${Inp} id="pe-d" type="date" value=${f.iso} onChange=${v=>u('iso',v)}/></${Field}>
  <${Field} label="Status" id="pe-s"><${Sel} id="pe-s" value=${f.status} onChange=${v=>u('status',v)} opts=${['Planned','Active','Paused','Draft','Completed']}/></${Field}>
  <${Field} label="Time out" id="pe-t1"><${Inp} id="pe-t1" type="time" value=${f.start} onChange=${v=>u('start',v)}/></${Field}>
  <${Field} label="Time in" id="pe-t2"><${Inp} id="pe-t2" type="time" value=${f.end} onChange=${v=>u('end',v)}/></${Field}>
  <${Field} label="Patrol leader" id="pe-l"><${Inp} id="pe-l" list="pe-names" value=${f.leader} onChange=${v=>u('leader',v)}/></${Field}>
  <${Field} label="Rangers (separate with commas)" id="pe-r"><${Inp} id="pe-r" list="pe-names" value=${f.rangers} onChange=${v=>u('rangers',v)}/></${Field}>
  <datalist id="pe-names">${names.map(n=>html`<option key=${n} value=${n}/>`)}</datalist>
  <${BoatPick} id="pe-b" f=${f} patch=${o=>setF(x=>({...x,...o}))} none="No boat"/>
  <${Field} label="Coxswain" id="pe-c"><${Inp} id="pe-c" list="pe-names" value=${f.cox} onChange=${v=>u('cox',v)}/></${Field}>
  ${f.boat&&html`<div className="wide"><p className="muted small"><b>Boat trip, leg by leg.</b> Changing a leg clears the coxswain's verification so it is checked again.</p><${LegsEditor} legs=${(f.boatLegs&&f.boatLegs.length)?f.boatLegs:[blankLeg()]} setLegs=${fn=>setF(o=>({...o,boatLegs:fn((o.boatLegs&&o.boatLegs.length)?o.boatLegs:[blankLeg()])}))} places=${boatPlaces(f.boat)} pre="pe-bl" compact=${true}/></div>`}
  <${Field} label="Area patrolled" id="pe-a"><${Inp} id="pe-a" value=${f.area} onChange=${v=>u('area',v)}/></${Field}>
  <${Field} label="Distance (km)" id="pe-k"><${Inp} id="pe-k" type="number" value=${f.km} onChange=${v=>u('km',v)}/></${Field}>
  <${Field} label="Recorded location (GPS, optional)" id="pe-gps" wide=${true}><${GpsInput} id="pe-gps" value=${ll} onChange=${setLl}/></${Field}>
  <${Field} label="Inside the Iweni LMMA" id="pe-i" wide=${true}><label className="chk"><input type="checkbox" checked=${f.inLmma} onChange=${e=>u('inLmma',e.target.checked)}/> Counts as an LMMA visit for the daily check</label></${Field}>
  <${Field} label="Objective" id="pe-o"><${Inp} id="pe-o" value=${f.objective} onChange=${v=>u('objective',v)}/></${Field}>
  <${Field} label="Review" id="pe-v"><${Sel} id="pe-v" value=${f.review} onChange=${v=>u('review',v)} opts=${['—','Pending review','Reviewed','Imported']}/></${Field}>
  <${Field} label="Observations" id="pe-ob" wide=${true}><${TA} id="pe-ob" value=${f.observations} onChange=${v=>u('observations',v)}/></${Field}>
  <${Field} label="Challenges" id="pe-ch" wide=${true}><${TA} id="pe-ch" rows=${2} value=${f.challenges} onChange=${v=>u('challenges',v)}/></${Field}>
  <${Field} label="Action taken" id="pe-ac" wide=${true}><${TA} id="pe-ac" rows=${2} value=${f.action} onChange=${v=>u('action',v)}/></${Field}>
  <${Field} label="Leader phone" id="pe-lp"><${Inp} id="pe-lp" type="tel" value=${f.leaderPhone} onChange=${v=>u('leaderPhone',v)}/></${Field}>
  <${Field} label="Fuel used (litres)" id="pe-fu"><${Inp} id="pe-fu" type="number" value=${f.fuel} onChange=${v=>u('fuel',v)}/></${Field}>
  <${Field} label="Other BMUs (commas)" id="pe-bo"><${Inp} id="pe-bo" value=${f.bmuOther} onChange=${v=>u('bmuOther',v)}/></${Field}>
  <${Field} label="Other agencies (commas)" id="pe-po"><${Inp} id="pe-po" value=${f.partnersOther} onChange=${v=>u('partnersOther',v)}/></${Field}>
  <${Field} label="Report prepared by" id="pe-pn"><${Inp} id="pe-pn" value=${f.prepName} onChange=${v=>u('prepName',v)}/></${Field}>
  <${Field} label="Designation" id="pe-pd"><${Inp} id="pe-pd" value=${f.prepDesig} onChange=${v=>u('prepDesig',v)}/></${Field}>
  <div className="wide"><${SignBlock} value=${f.sign} onChange=${v=>u('sign',v)} signReq=${f.signReq} onSignReq=${v=>u('signReq',v)} canAsk=${true} label="Signature of the person who prepared the report"/></div>
  <${Field} label="Challenges faced" id="pe-chk" wide=${true}><div className="checks">${Object.keys(CHAL).map(k=>html`<label key=${k} className="chk"><input type="checkbox" checked=${!!f.chal[k]} onChange=${e=>setF(o=>({...o,chal:{...o.chal,[k]:e.target.checked}}))}/> ${CHAL[k][0]}</label>`)}</div>${f.chal.other&&html`<${Inp} id="pe-cht" aria-label="Other challenge" value=${f.chalText} onChange=${v=>u('chalText',v)} placeholder="Describe the other challenge"/>`}</${Field}>
  <${Field} label="People on the patrol, by agency" id="pe-pt" wide=${true}><div className="partsgrid">${AGENCIES.map(a=>html`<label key=${a[0]} className="pg"><span>${a[1]}</span><input type="number" min="0" aria-label=${a[1]} value=${f.parts[a[0]]||''} onChange=${e=>setF(o=>({...o,parts:{...o.parts,[a[0]]:e.target.value}}))}/></label>`)}</div></${Field}>
  <h4 className="mini-h wide">Form 1A rows (fisher checks and infringements, ${enc.length})</h4>
  <div className="wide encedit">${enc.map((e,i)=>html`<fieldset key=${i} className="encrow"><legend>Row ${i+1}${e.fromEntryLog?' (from the entry log)':''}</legend>
   <div className="form">
   <${Field} label="Time" id=${'ee-t'+i}><${Inp} id=${'ee-t'+i} type="time" value=${e.time||''} onChange=${v=>eu(i,'time',v)}/></${Field}>
   <${Field} label="Name" id=${'ee-n'+i}><${Inp} id=${'ee-n'+i} value=${e.name||''} onChange=${v=>eu(i,'name',v)}/></${Field}>
   <${Field} label="Role on the boat" id=${'ee-ro'+i}><${Sel} id=${'ee-ro'+i} value=${e.role||''} onChange=${v=>eu(i,'role',v)} opts=${ROLE_OPTS}/></${Field}>
   <${Field} label="ID number" id=${'ee-i'+i}><${Inp} id=${'ee-i'+i} value=${e.id||''} onChange=${v=>eu(i,'id',v)}/></${Field}>
   <${Field} label="Phone" id=${'ee-p'+i}><${Inp} id=${'ee-p'+i} type="tel" value=${e.phone||''} onChange=${v=>eu(i,'phone',v)}/></${Field}>
   <${Field} label="Gear type" id=${'ee-g'+i}><${Inp} id=${'ee-g'+i} value=${e.gear||''} onChange=${v=>eu(i,'gear',v)}/></${Field}>
   <${Field} label="Gear ID" id=${'ee-gi'+i}><${Inp} id=${'ee-gi'+i} value=${e.gearId||''} onChange=${v=>eu(i,'gearId',v)}/></${Field}>
   <${Field} label="Quantity" id=${'ee-q'+i}><${Inp} id=${'ee-q'+i} value=${e.qty||''} onChange=${v=>eu(i,'qty',v)}/></${Field}>
   <${Field} label="Fishing ground" id=${'ee-f'+i}><${Inp} id=${'ee-f'+i} value=${e.ground||''} onChange=${v=>eu(i,'ground',v)}/></${Field}>
   <${Field} label="BMU origin" id=${'ee-o'+i}><${Inp} id=${'ee-o'+i} value=${e.origin||''} onChange=${v=>eu(i,'origin',v)}/></${Field}>
   <${Field} label="Infringement code" id=${'ee-c'+i}><${Sel} id=${'ee-c'+i} value=${e.code||''} onChange=${v=>eu(i,'code',v)} opts=${[['','None'],...(LOOK.infringements||[]).map(x=>[x.code,x.code+'. '+x.label])]}/></${Field}>
   <${Field} label="Action taken" id=${'ee-a'+i}><${Inp} id=${'ee-a'+i} value=${e.action||''} onChange=${v=>eu(i,'action',v)}/></${Field}>
   <${Field} label="Details" id=${'ee-d'+i} wide=${true}><${Inp} id=${'ee-d'+i} value=${e.details||''} onChange=${v=>eu(i,'details',v)}/></${Field}>
   <${VesselRows} list=${e.vessels||[]} onChange=${v=>eu(i,'vessels',v)} pre=${'ee-v'+i+'-'} title="Vessel caught on this row (not the patrol vessel)"/>
   <${Field} label="Seized" id=${'ee-s'+i}><label className="chk"><input type="checkbox" checked=${!!e.seized} onChange=${x=>eu(i,'seized',x.target.checked)}/> Gear seized or confiscated</label></${Field}>
   ${!e.incId&&html`<${Field} label="Pictures of this check" id=${'ee-ev'+i} wide=${true}><${EvidenceBox} id=${'ee-ev'+i} photos=${e.ev||[]} scans=${[]} canEdit=${true} onChange=${v=>eu(i,'ev',v.photos)}/></${Field}>`}${e.incId&&html`<p className="wide muted small">This row comes from incident ${e.incId}. Its pictures belong to the incident.</p>`}
   </div><button type="button" className="btn small" onClick=${()=>setEnc(a=>a.filter((_,j)=>j!==i))}>Remove row</button></fieldset>`)}
   <button type="button" className="btn small" onClick=${()=>setEnc(a=>[...a,{n:a.length+1,time:'',name:'',id:'',phone:'',gear:'',gearId:'',qty:'',ground:'',origin:'',code:'',action:'',details:'',seized:false}])}>Add a row</button></div>
  <h4 className="mini-h wide">Evidence (photographs, scans and documents)</h4>
  <div className="wide"><${EvidenceBox} id="pe-ev" photos=${ev.photos} scans=${ev.scans} canEdit=${true} onChange=${setEv}/></div>
  <div className="form-foot wide"><${Btn} onClick=${onClose}>Cancel</${Btn}><${Btn} kind="primary" id="pe-save" onClick=${save}>Save changes</${Btn}></div></div>`;
};

const IncEdit=({i,onClose})=>{
 const {setIncidents,setPatrols,log,toast}=useApp();
 const [pls,setPls]=useState(()=>(i.personsList&&i.personsList.length?i.personsList:(i.persons&&i.persons!=='Not identified'?cleanNames(i.persons).map(n=>({name:n,id:'',phone:''})):[])).map(x=>({...x})));
 const pu=(k,key,v)=>setPls(a=>a.map((x,j)=>j===k?{...x,[key]:v}:x));
 const [ves,setVes]=useState(()=>cleanVes(i.vesselsList).map(x=>({...x})));
 const [ll,setLl]=useState(()=>{const a=i.lat!=null?[i.lat,i.lon]:(i.x!=null?unproj(i.x,i.y):null);return a?{lat:+(+a[0]).toFixed(6),lon:+(+a[1]).toFixed(6)}:null;});
 const [ev,setEv]=useState(()=>({photos:(i.photos||[]).slice(),scans:(i.scans||[]).slice()}));
 const [f,setF]=useState(()=>({iso:i.iso||'',time:i.time||'',cat:i.cat,ranger:i.ranger,patrol:i.patrol,desc:i.desc,persons:'',code:i.code||'',action:i.action==='—'?'':i.action,ref:i.ref,stage:i.stage,loc:i.loc,gear:i.gear||'None',gearId:i.gearId||'',qty:i.qty||'',ground:i.ground||'',origin:i.origin||'',actionTaken:i.actionTaken||''}));
 const u=(k,v)=>setF(o=>({...o,[k]:v}));
 const save=()=>{
  const pl=pls.filter(x=>(x.name||'').trim()).map(x=>({...x,name:x.name.trim()}));
  setIncidents(x=>x.map(q=>q.id===i.id?{...q,iso:f.iso||q.iso,date:f.iso?isoLabel(f.iso):q.date,time:f.time,cat:f.cat,ranger:f.ranger,patrol:f.patrol,desc:f.desc,personsList:pl,vesselsList:cleanVes(ves),persons:pl.length?pl.map(p=>p.name).join(', '):'Not identified',personsUnknown:!pl.length,code:f.code,action:f.action||'—',ref:f.ref,stage:+f.stage,loc:f.loc,gear:f.gear,gearId:f.gearId,qty:f.qty,ground:f.ground,origin:f.origin,actionTaken:f.actionTaken,lat:ll?ll.lat:null,lon:ll?ll.lon:null,x:ll?proj(ll.lat,ll.lon)[0]:null,y:ll?proj(ll.lat,ll.lon)[1]:null,photos:ev.photos,scans:ev.scans,edited:new Date().toISOString()}:q));
  /* keep the patrol's copy in step, so Form 1A and the report show the same vessels */
  if(i.patrol&&i.patrol!=='—'){const vs=cleanVes(ves);setPatrols(x=>x.map(p=>p.id!==i.patrol?p:{...p,incList:(p.incList||[]).map(c=>c.id===i.id?{...c,vessels:vs,gear:f.gear,gearId:f.gearId,qty:f.qty,ground:f.ground,origin:f.origin,actionTaken:f.actionTaken,persons:pl,photos:ev.photos,ev:ev.photos}:c),enc:(p.enc||[]).map(e=>e.incId===i.id?{...e,vessels:vs,vessel:vesTxt(vs),gear:f.gear||'None',gearId:f.gearId,qty:f.qty,ground:f.ground||e.ground,origin:f.origin,action:f.actionTaken||e.action,role:(pl.find(x=>x.name.toLowerCase()===(e.name||'').toLowerCase())||{}).role||e.role||''}:e)}));}
  log('Edited incident','Events & Incidents',i.id);toast('Incident '+i.id+' saved');onClose();
 };
 return html`<div className="form">
  <${Field} label="Date" id="ie-d"><${Inp} id="ie-d" type="date" value=${f.iso} onChange=${v=>u('iso',v)}/></${Field}>
  <${Field} label="Time" id="ie-t"><${Inp} id="ie-t" type="time" value=${f.time} onChange=${v=>u('time',v)}/></${Field}>
  <${Field} label="Category" id="ie-c"><${Sel} id="ie-c" value=${f.cat} onChange=${v=>u('cat',v)} opts=${INC_CATS.includes(f.cat)?INC_CATS:[f.cat,...INC_CATS]}/></${Field}>
  <${Field} label="Infringement code" id="ie-k"><${Sel} id="ie-k" value=${f.code} onChange=${v=>u('code',v)} opts=${[['','None'],...(LOOK.infringements||[]).map(x=>[x.code,x.code+'. '+x.label])]}/></${Field}>
  <${Field} label="Reported by" id="ie-r"><${Inp} id="ie-r" value=${f.ranger} onChange=${v=>u('ranger',v)}/></${Field}>
  <${Field} label="Patrol reference" id="ie-p"><${Inp} id="ie-p" value=${f.patrol} onChange=${v=>u('patrol',v)}/></${Field}>
  <${VesselRows} list=${ves} onChange=${setVes} pre="ie-v"/>
  <${Field} label="Persons involved" id="ie-n" wide=${true}>${pls.map((x,k)=>html`<div className="addrow" key=${k}><input aria-label=${'Person '+(k+1)+' name'} placeholder="Name" value=${x.name||''} onChange=${e=>pu(k,'name',e.target.value)}/><input aria-label=${'Person '+(k+1)+' ID'} placeholder="ID no." value=${x.id||''} onChange=${e=>pu(k,'id',e.target.value)}/><input aria-label=${'Person '+(k+1)+' phone'} placeholder="Phone" value=${x.phone||''} onChange=${e=>pu(k,'phone',e.target.value)}/><${Sel} id=${'ie-r'+k} value=${x.role||''} onChange=${v=>pu(k,'role',v)} opts=${ROLE_OPTS}/><button type="button" className="btn small" onClick=${()=>setPls(a=>a.filter((_,j)=>j!==k))}>Remove</button></div>`)}<button type="button" className="btn small" onClick=${()=>setPls(a=>[...a,{name:'',id:'',phone:''}])}>Add a person</button></${Field}>
  <${Field} label="Description" id="ie-ds" wide=${true}><${TA} id="ie-ds" value=${f.desc} onChange=${v=>u('desc',v)}/></${Field}>
  <${Field} label="Gear type" id="ie-g"><${Sel} id="ie-g" value=${f.gear||'None'} onChange=${v=>u('gear',v)} opts=${GEARS}/></${Field}>
  <${Field} label="Gear ID" id="ie-gi"><${Inp} id="ie-gi" value=${f.gearId||''} onChange=${v=>u('gearId',v)}/></${Field}>
  <${Field} label="Gear quantity" id="ie-q"><${Inp} id="ie-q" value=${f.qty||''} onChange=${v=>u('qty',v)}/></${Field}>
  <${Field} label="Fishing ground" id="ie-gr"><${Inp} id="ie-gr" value=${f.ground||''} onChange=${v=>u('ground',v)}/></${Field}>
  <${Field} label="BMU origin" id="ie-or"><${Inp} id="ie-or" value=${f.origin||''} onChange=${v=>u('origin',v)}/></${Field}>
  <${Field} label="Action taken on the Form 1A row" id="ie-at"><${Sel} id="ie-at" value=${f.actionTaken||''} onChange=${v=>u('actionTaken',v)} opts=${[['','Not recorded'],...ACTIONS]}/></${Field}>
  <${Field} label="Action taken" id="ie-a"><${Inp} id="ie-a" value=${f.action} onChange=${v=>u('action',v)}/></${Field}>
  <${Field} label="Referred to" id="ie-f"><${Sel} id="ie-f" value=${f.ref} onChange=${v=>u('ref',v)} opts=${['None',...REFER]}/></${Field}>
  <${Field} label="Stage" id="ie-s"><${Sel} id="ie-s" value=${String(f.stage)} onChange=${v=>u('stage',v)} opts=${STAGES.map((s,k)=>[String(k),s])}/></${Field}>
  <${Field} label="GPS location (paste coordinates or choose on the map)" id="ie-gps" wide=${true}><${GpsInput} id="ie-gps" value=${ll} onChange=${setLl}/></${Field}>
  <${Field} label="Evidence (photographs, scans and documents)" id="ie-ev" wide=${true}><${EvidenceBox} id="ie-ev" photos=${ev.photos} scans=${ev.scans} canEdit=${true} onChange=${setEv}/></${Field}>
  <div className="form-foot wide"><${Btn} onClick=${onClose}>Cancel</${Btn}><${Btn} kind="primary" id="ie-save" onClick=${save}>Save changes</${Btn}></div></div>`;
};

/* ---------- files stored on the server ---------- */
const readDataUrl=f=>new Promise((ok,no)=>{const r=new FileReader();r.onload=()=>ok(r.result);r.onerror=()=>no(new Error('Could not read the file'));r.readAsDataURL(f);});
const uploadFile=async f=>{
 const isImg=/^image\//.test(f.type);const data=isImg?await shrink(f,2000,0.82):await readDataUrl(f);
 if(!isImg&&f.type!=='application/pdf')throw new Error('Use an image (JPG, PNG) or a PDF');
 const r=await api('POST','/files',{name:f.name,mime:isImg?'image/jpeg':f.type,data});
 return {id:r.id,url:r.url,name:r.name,mime:r.mime};
};
const ScanList=({scans,onRemove})=>!scans||!scans.length?html`<p className="muted small">No scanned pages attached.</p>`:html`<div className="photos">${scans.map((x,i)=>html`<span key=${x.id||i} className="scanitem"><${FileLink} className="ph" f=${x} title=${x.name}>${x.mime==='application/pdf'?html`<span className="pdfbox">PDF<br/><small>${x.name}</small></span>`:html`<img src=${x.url} alt=${x.name||'Scanned page'}/>`}</${FileLink}>${onRemove&&html`<button type="button" className="x" aria-label=${'Remove '+x.name} onClick=${()=>onRemove(i)}>×</button>`}</span>`)}</div>`;
/* a file is saved on the server; with no signal it is kept inside the record and moved to the server on sync */
const evFile=async f=>{
 const isPdf=f.type==='application/pdf'||/\.pdf$/i.test(f.name||'');const isImg=/^image\//.test(f.type);
 if(!isImg&&!isPdf)throw new Error('Use a photo (JPG, PNG) or a PDF');
 try{return await uploadFile(isPdf&&f.type!=='application/pdf'?new File([f],f.name,{type:'application/pdf'}):f);}
 catch(e){
  if(!(e&&e.status===0))throw e;
  if(isImg)return {url:await shrink(f,1600,0.7),name:f.name||'photo.jpg',mime:'image/jpeg'};
  if(f.size>2.5e6)throw new Error('This PDF is too large to keep without signal. Add it when you are online.');
  return {url:await readDataUrl(f),name:f.name||'document.pdf',mime:'application/pdf'};
 }
};
/* choose files, they are saved and the list is returned through onAdd */
const ScanPicker=({onAdd,label='Add photos or documents',id='scan-in',capture=false})=>{
 const {toast}=useApp();const [busy,setBusy]=useState(false);
 const pick=async e=>{const fs=[...e.target.files];e.target.value='';if(!fs.length)return;setBusy(true);const ok=[];
  for(const f of fs){try{ok.push(await evFile(f));}catch(er){toast(f.name+': '+(er.message||'upload failed'));}}
  setBusy(false);if(ok.length){onAdd(ok);toast(ok.length+' file'+(ok.length>1?'s':'')+' added');}};
 return html`<label className=${'btn small'+(busy?' disabled':'')} htmlFor=${id}>${busy?'Saving…':label}<input id=${id} type="file" multiple=${!capture} accept=${capture?'image/*':'image/*,application/pdf'} capture=${capture?'environment':undefined} hidden onChange=${pick} disabled=${busy}/></label>`;
};
/* Evidence: photographs, scanned log pages and documents are one list. Old records keep photos and scans in two fields, both are shown here.
   New files are added to the photographs list. onChange gets {photos,scans}. */
const evAll=(photos,scans)=>[...(photos||[]).map((x,i)=>{const o=typeof x==='string'?{url:x}:x;return {...o,name:o.name||'Photograph '+(i+1)+'.jpg',mime:o.mime||'image/jpeg',src:'photos',i};}),...(scans||[]).map((x,i)=>({...x,name:x.name||'Scanned page '+(i+1),src:'scans',i}))];
/* view mode: pictures are only removable or addable after the person taps Edit pictures */
const EvidenceToggle=({canEdit,...rest})=>{const [ed,setEd]=useState(false);return html`<div>${canEdit&&html`<div className="btnrow" style=${{marginBottom:6}}><button type="button" className=${'btn small '+(ed?'primary':'')} aria-pressed=${ed} onClick=${()=>setEd(v=>!v)}>${ed?'Done editing pictures':'Edit pictures'}</button></div>`}<${EvidenceBox} ...${rest} canEdit=${canEdit&&ed}/></div>`;};
const EvidenceBox=({photos,scans,onChange,canEdit,id='ev',camera=true})=>{
 const items=evAll(photos,scans);const P=photos||[],S=scans||[];
 const rm=it=>onChange({photos:it.src==='photos'?P.filter((_,k)=>k!==it.i):P,scans:it.src==='scans'?S.filter((_,k)=>k!==it.i):S});
 const add=l=>onChange({photos:[...P,...l.map(f=>({...f,at:new Date().toISOString()}))],scans:S});
 return html`<div className="evbox">${items.length===0?html`<p className="muted small">No evidence attached yet.</p>`:html`<div className="photos">${items.map(it=>html`<span key=${it.src+(it.id||it.i)} className="scanitem"><${FileLink} className="ph" f=${it} title=${it.name}>${it.mime==='application/pdf'?html`<span className="pdfbox">PDF<br/><small>${it.name}</small></span>`:html`<img src=${it.url} alt=${it.name}/>`}</${FileLink}>${canEdit&&html`<button type="button" className="x" aria-label=${'Remove '+it.name} onClick=${()=>rm(it)}>×</button>`}</span>`)}</div>`}
  ${canEdit&&html`<div className="btnrow" style=${{marginTop:8}}><${ScanPicker} id=${id+'-f'} label="Add photos or documents" onAdd=${add}/>${camera&&html`<${ScanPicker} id=${id+'-c'} label="Take a photo" capture=${true} onAdd=${add}/>`}</div>`}</div>`;
};
