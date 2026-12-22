/* ============ the real paper forms, generated from one capture ============
   Annex 1  Form 1A  Patrol data capture form (used during patrol)
   Annex 2  BMU Patrol Reporting Form (English / Kiswahili)
   Annex 3  Form DF/SZ  Receipt of notice of seizure of items (Fisheries General Regulations s.18)
   MCS Outcome Data Compilation Form (GOK 2014 MCS SOP manual)                                  */
const INFR=[
 [1,'No fishing licence','No Fishing License'],
 [2,'Unsustainable gear','Possession/use of unsustainable gears (Beach Seine, Spear Gun, Undersize net and Monofilament)'],
 [3,'No-take zone or closed season','Fishing within a no-take zone/closed season'],
 [4,'Restricted gear in exclusion zone','Use of restricted gear within gear exclusion zone'],
 [5,'Immature or undersize fish','Possession of immature/undersize fish'],
 [6,'Fish unfit for consumption','Fish unfit for human consumption'],
 [7,'Unseaworthy craft','Unseaworthy craft'],
 [8,'Causing pollution','Causing pollution'],
 [9,'Craft without valid registration','Craft without valid registration/license no.'],
 [10,'Underage','Underage'],
 [11,'Poor fishing handling','Poor fishing handling',1],
 [12,'Fishing method causing pollution','Illegal fishing method causing pollution',1],
 [13,'Transport of immature fish','Transport of immature fish',1],
 [14,'Transport of illegal gears','Transport of illegal gears',1]
];
const infItem=c=>(LOOK.infringements||[]).find(i=>i.code===String(c));
const infName=c=>{if(c===''||c==null)return 'No infringement';const x=infItem(c);if(x)return x.label;const y=INFR.find(i=>i[0]===+c);return y?y[1]:'No infringement';};
const infShow=c=>{const x=infItem(c);return x?x.code:c;};
const GEARS=['Hand line','Gillnet','Long line hooks','Trap or basket','Spear gun','Beach seine','Monofilament gillnet','Undersize net','Trawl net','Scoop net','Ring net','Trammel net','Trolling net','Harpoon','Hooked stick','Pointed stick','None','Other'];
const ACTIONS=['Advised or warned','Gear confiscated','Catch released','Referred to Fisheries','Handed to Police or Coast Guard','No action needed'];
const OBJECTIVES=['Surveillance','Enforcement','Beach patrol','Joint patrol','Monitoring and research','Other'];
const AGENCIES=[['bmu','BMU (including boatmen)'],['cfd','County Fisheries Dept'],['cps','County Police Service'],['kfs','Kenya Fisheries Service (KeFS)'],['kforest','Kenya Forest Service (KFS)'],['kws','Kenya Wildlife Service (KWS)'],['kps','Kenya Police Service'],['ap','Administration Police'],['dci','Directorate of Criminal Investigations (DCI)'],['kcg','Kenya Coast Guard Service'],['knavy','Kenya Navy'],['kma','Kenya Maritime Authority'],['kpa','Kenya Ports Authority'],['kmfri','KMFRI (Marine and Fisheries Research)'],['nema','NEMA'],['lcg','Lamu County Government'],['other','Other (specify)']];
const CHAL={fuel:['Fuel shortage','Uhaba wa mafuta'],weather:['Bad weather','Hali mbaya ya anga'],mech:['Mechanical issues','Boti kuharibika'],resist:['Resistance from fishers','Usumbufu wa wavuvi'],other:['Other','Mengine']};
const ATTACH=[['capture','Patrol data capture form'],['costing','Patrol costing table'],['seizure','Seizure form'],['mcs','MCS outcome data compilation form'],['other','Other']];
const UNITS=['Piece','Kg','Metre','Set','Litre'];

const pad4=n=>String(n).padStart(4,'0');
const ampm=t=>{if(!t||!/^\d+:\d+/.test(t))return '';const a=t.split(':').map(Number);return ((a[0]%12)||12)+':'+pad(a[1])+(a[0]<12?' AM':' PM');};
const mask=v=>v?'•••• '+String(v).replace(/\s/g,'').slice(-3):'';
const piiOk=(role,settings)=>['admin','ranger','fisheries','fdirector'].includes(role)||(role==='bmu'&&!!(settings&&settings.piiBmu));
const sumParts=p=>Object.values(p.parts||{}).reduce((a,b)=>a+(+b||0),0);
/* Boat choice for a patrol: our own boats, or "Other boat" (borrowed or hired). Other boats keep a name and ID on the patrol only.
   They never enter the vessel log, engine hours, fuel or service tracking. */
const OTHER_BOAT='__other';
const isOtherBoat=f=>!!f&&(!!f.boatExt||(!!f.boat&&!BOATS.some(b=>b.name===f.boat)));
const BoatPick=({id,f,patch,label,none})=>{
 const other=isOtherBoat(f);
 const pick=v=>{if(v===OTHER_BOAT){patch({boat:other?f.boat:'',boatExt:true,boatId:f.boatId||''});return;}const b=BOATS.find(x=>x.name===v);const o={boat:v,boatExt:false,boatId:''};if(b&&b.cox)o.cox=b.cox;patch(o);};
 return html`<${Field} label=${label||'Boat'} id=${id}><${Sel} id=${id} value=${other?OTHER_BOAT:(f.boat||'')} onChange=${pick} opts=${[['',none||'Not by boat'],...BOATS.map(b=>b.name),[OTHER_BOAT,'Other boat (not ours)…']]}/></${Field}>
 ${other&&html`<${Field} label="Other boat name" id=${id+'-on'}><${Inp} id=${id+'-on'} value=${f.boat||''} onChange=${v=>patch({boat:v,boatExt:true})} placeholder="Name of the boat"/></${Field}><${Field} label="Boat ID or registration" id=${id+'-oi'}><${Inp} id=${id+'-oi'} value=${f.boatId||''} onChange=${v=>patch({boatId:v})} placeholder="Registration, sail or ID number"/></${Field}><p className="wide muted small">Not one of our boats. It is written on this patrol only and does not appear in the vessel log, engine hours or fuel tracking.</p>`}`;
};
const hpOf=b=>{const x=BOATS.find(k=>k.name===b);if(!x)return '';if(x.hp)return String(x.hp);const m=x.engine&&String(x.engine).match(/(\d+)\s*HP/i);return m?m[1]+' HP':'';};
const boatType=b=>{const x=BOATS.find(k=>k.name===b);return (x&&x.type)||'';};
const staffOf=n=>{const pool=[...(typeof PEOPLE!=='undefined'?PEOPLE:[]),...(LOOK.rangers||[]),...(LOOK.coxswains||[])];const u=pool.find(s=>s.name===n&&(s.phone||s.title||s.role))||pool.find(s=>s.name===n)||{};return {title:u.title||(ROLES[u.role]?ROLES[u.role].label:''),no:'',phone:u.phone||''};};
/* Every form is filled from the patrol and the saved details: leader phone and position from the user record, the JCMA name from Settings, BMU names, participants, vessel, times. Nothing a form needs is left to be typed again. */
let JCMA_NAME='Pate–Shanga JCMA';
/* Imported paper logs keep the patrol and the entry log as separate records. When a patrol is opened, the entry-log rows for that day are matched to it (by link, else by date and time) so Form 1A and the report fill themselves. */
let FORM_INC=[];const setFormInc=l=>{FORM_INC=l||[];};
const tmin=t=>{const m=/^(\d{1,2}):(\d{2})/.exec(t||'');return m?+m[1]*60+ +m[2]:null;};
const incFor=p=>{if(!p||(p.enc||[]).length)return [];const a=tmin(p.start),b=tmin(p.end);
 return FORM_INC.filter(i=>{if(i.patrol===p.id)return true;if(!(p.imported||i.imported)||(i.patrol&&i.patrol!=='—'&&i.patrol!==''))return false;if((i.iso||'')!==(p.iso||'x'))return false;const t=tmin(i.time);if(t==null||a==null||b==null)return true;return a<=b?(t>=a-20&&t<=b+20):(t>=a-20||t<=b+20);});};
/* where a Form 1A row came from: a fisher check made on the water, or a person or vessel on an incident report */
const ROLE_OPTS=[['','Role (optional)'],['Captain','Captain'],['Crew','Crew']];
const encSrc=e=>e&&e.incId?{k:'incident',tag:'INC',label:'Incident '+e.incId}:{k:'check',tag:'FC',label:'Fisher check'};
const incToEnc=(i,n0)=>{const ps=(i.personsList&&i.personsList.length)?i.personsList:[{name:i.persons&&i.persons!=='Not identified'?i.persons:'Not identified',id:'',phone:''}];const vs=cleanVes(i.vesselsList);return ps.map((x,k)=>({n:n0+k+1,incId:i.id,vessels:vs,vessel:vesTxt(vs),time:i.time||'',name:x.name||'',role:x.role||'',id:x.id||'',phone:x.phone||'',gear:i.gear||'None',gearId:i.gearId||'',qty:i.qty||'',ground:i.ground||(i.loc&&i.loc!=='sensitive'?i.loc:''),origin:i.origin||'',code:i.code||'',action:i.actionTaken||(i.action&&i.action!=='—'?i.action:''),details:i.desc||'',seized:false,fromEntryLog:true}));};
const fillForm=p0=>{
 const p={...p0};const st=staffOf(p.leader);
 p.leaderPhone=p.leaderPhone||st.phone||'';
 p.leaderPos=(p.leaderPos&&p.leaderPos!=='Patrol leader'?p.leaderPos:(st.title||p.leaderPos||'Patrol leader'));
 const allB=[bmuName(p.bmu),...(p.jointWith||[]).map(bmuName),...(p.bmuOther||[])].filter(Boolean);const jb=allB.length>1?allB.join(', '):'';
 p.jcma=(p.jcma&&p.jcma!=='Pate-Shanga'?p.jcma:JCMA_NAME);
 p.bmuLine=jb||bmuName(p.bmu);
 p.county=p.county||'Lamu';p.objective=p.objective&&p.objective!=='—'?p.objective:'Surveillance';
 p.boat=p.boat||'';
 if(p.cox&&!p.coxPhone)p.coxPhone=staffOf(p.cox).phone||'';
 p.vessel=p.vessel&&p.vessel.name?p.vessel:{name:p.boat,type:boatType(p.boat),hp:hpOf(p.boat)};
 if(!p.parts||!Object.keys(p.parts).length)p.parts={bmu:(p.rangers||[]).length+(p.cox?1:0)||1};
 if(p.leaderOther&&p.leaderOther.name){p.leaderPhone=p.leaderOther.phone||p.leaderPhone;if(p.leaderOther.title)p.leaderPos=p.leaderOther.title;}
 p.partnerLine=[...(p.agencies||[]).map(k=>(AGENCIES.find(a=>a[0]===k)||[k,k])[1]),...(p.partnersOther||[])].join(', ');
 p.areas=(p.areas&&p.areas.filter(Boolean).length)?p.areas:[p.area].filter(Boolean);
 if(!(p.enc||[]).length){const li=incFor(p);if(li.length){let n=0;p.enc=li.flatMap(i=>{const r=incToEnc(i,n);n+=r.length;return r;});}}
 /* incidents recorded on the patrol (live or manual) go on Form 1A with the vessels caught. Rows already made from the same incident are not repeated. */
 if((p.incList||[]).length){const nm=x=>(x||'').trim().toLowerCase();const base=p.enc||[];const have=new Set(base.map(e=>e.incId).filter(Boolean));let n=base.length;const add=[];
  p.incList.forEach(i=>{if(have.has(i.id))return;const vs=cleanVes(i.vessels);const ps=(i.persons||[]).filter(x=>nm(x.name));
   if(!vs.length&&(ps.length?ps.every(x=>base.some(e=>nm(e.name)===nm(x.name))):base.some(e=>nm(e.name)==='not identified'&&(e.details||'')===(i.desc||''))))return;
   const r=incToEnc({id:i.id,time:i.time,personsList:ps,persons:'',code:i.code,desc:i.desc,loc:p.area,action:'',actionTaken:i.actionTaken||'',gear:i.gear,gearId:i.gearId,qty:i.qty,ground:i.ground,origin:i.origin,vesselsList:vs},n).map(e=>({...e,fromEntryLog:false,fromIncident:true}));n+=r.length;add.push(...r);});
  if(add.length)p.enc=[...base,...add];}
 if(!p.chal||typeof p.chal!=='object'||Array.isArray(p.chal)){if(typeof p.chal==='string'&&p.chal.trim()&&!p.challenges)p.challenges=p.chal;p.chal={};}
 if(p.imported){const ch={...(p.chal||{})};if(p.challenges&&!/^(none|nil|no|n\/a)\b/i.test(p.challenges)&&!Object.values(ch).some(Boolean)){ch.other=true;ch.otherText=p.challenges;}p.chal=ch;if(!p.prep||!p.prep.name)p.prep={...(p.prep||{}),name:p.leader,desig:'Marine Ranger',date:p.date};}
 return p;
};

/* every patrol record carries the form fields, so every screen can render the forms */
const formDefaults=p=>({objective:'Surveillance',county:'Lamu',jcma:'Pate-Shanga',leaderPos:'Patrol leader',leaderPhone:'',enc:[],seiz:[],parts:{bmu:(p.rangers||[]).length+1},vessel:{name:p.boat,type:boatType(p.boat),hp:hpOf(p.boat)},areas:[p.area],chal:{},attach:{},prep:null,mcsx:{},fuel:''});
const withForm=p=>{const d=formDefaults(p);for(const k in d)if(!(k in p))p[k]=d[k];return p;};
const mkSeizure=(e,items,p,n)=>{const st=staffOf(p.leader);return {no:'SZ-'+p.id.slice(-4)+'-'+n,encNo:e.n,items,person:{name:e.name,nat:'Kenyan',id:e.id,date:p.date,sign:null},officer:{name:p.leader,desig:st.title||'Marine Ranger',pno:st.no||'',station:bmuName(p.bmu),date:p.date,sign:null},loc:{district:p.county,town:e.ground,road:'At sea'},time:e.time};};
const mcsRows=p=>{const g={};(p.enc||[]).filter(e=>e.code).forEach(e=>{(g[e.code]=g[e.code]||[]).push(e);});const ops=sumParts(p);
 return Object.keys(g).map(c=>{const es=g[c],x=(p.mcsx&&p.mcsx[c])||{},conf=es.filter(e=>e.seized||/confiscat/i.test(e.action||''));
  return {code:c,suspects:new Set(es.map(e=>e.name)).size,convicts:x.convicts||0,fines:x.fines||0,items:conf.map(e=>e.gear).join(', '),qty:conf.reduce((a,e)=>a+(+e.qty||0),0)||'',type:infName(c),times:x.times||1,pros:x.pros||'No',fuel:p.fuel||'',ops,remarks:Object.keys(CHAL).filter(k=>(p.chal||{})[k]).map(k=>k==='other'&&p.chal.otherText?p.chal.otherText:CHAL[k][0]).join(', ')};});};

/* ---- helpers: print and export (work in the hosted app, not in the preview page) ---- */
const printNode=el=>{if(!el)return;/* phones ignore named pages, so the page size is set for this print only */const coarse=!!(window.matchMedia&&matchMedia('(pointer:coarse)').matches);const land=/\bland\b/.test(el.className||'')&&!coarse;document.body.classList.toggle('print-portrait',coarse);let ps=document.getElementById('printpage');if(!ps){ps=document.createElement('style');ps.id='printpage';document.head.appendChild(ps);}ps.textContent='@page{size:A4 '+(land?'landscape':'portrait')+';margin:10mm}';let h=document.getElementById('printroot');if(!h){h=document.createElement('div');h.id='printroot';document.body.appendChild(h);}h.innerHTML=el.outerHTML;document.body.classList.add('printing');const done=()=>{document.body.classList.remove('printing');h.innerHTML='';ps.textContent='';window.removeEventListener('afterprint',done);};window.addEventListener('afterprint',done);setTimeout(()=>{try{window.print();}catch(e){done();}},60);};

/* Preview first, then print or save as PDF: the person sees exactly what will be printed */
const usePrintPreview=()=>{
 const [pv,setPv]=useState(null);const box=useRef(null);
 const open=(el,title,after)=>{if(!el){return;}setPv({h:el.outerHTML,cls:el.className||'',title:title||'Document',after});};
 const doPrint=()=>{if(!box.current)return;printNode(box.current.firstElementChild||box.current);if(pv&&pv.after)pv.after();};
 const view=pv?html`<${Modal} wide=${true} open=${true} onClose=${()=>setPv(null)} title=${'Preview: '+pv.title}>
  <div className="btnrow" style=${{marginBottom:10}}>${DLP.ok&&html`<${Btn} kind="primary" icon="download" onClick=${doPrint}>Print or save as PDF</${Btn}>`}${!DLP.ok&&html`<span className="muted small">${DLP.why}</span>`}<${Btn} onClick=${()=>setPv(null)}>Close preview</${Btn}></div>
  <p className="muted small">This is how the page will look on paper. In the print window choose “Save as PDF” to keep a copy.</p>
  <div className="pp-wrap" ref=${box} dangerouslySetInnerHTML=${{__html:pv.h}}/></${Modal}>`:null;
 return [open,view];
};
const csvCell=v=>'"'+String(v==null?'':v).replace(/"/g,'""')+'"';
const saveCSV=(name,rows)=>{if(!DLP.ok){try{window.dispatchEvent(new CustomEvent('pops-toast',{detail:DLP.why}));}catch(e){}return;}try{const b=new Blob(['﻿'+rows.map(r=>r.map(csvCell).join(',')).join('\r\n')],{type:'text/csv;charset=utf-8'});const u=URL.createObjectURL(b);const a=document.createElement('a');a.href=u;a.download=name;document.body.appendChild(a);a.click();setTimeout(()=>{URL.revokeObjectURL(u);a.remove();},500);}catch(e){}};
const encRows=(ps,pii)=>[['Patrol ref','Date','BMU','S/No','Time','Fisher name','ID','Phone','Vessel caught (name, ID)','Gear type','Gear ID','Gear qty','Fishing ground','BMU origin','Infringement code','Infringement','Details','Action taken','Seized','Source','Incident ref','Role']].concat(ps.flatMap(p=>(p.enc||[]).map(e=>[p.id,p.date,bmuName(p.bmu),e.n,e.time,e.name,pii?e.id:mask(e.id),pii?e.phone:mask(e.phone),vesTxt(e.vessels),e.gear,e.gearId,e.qty,e.ground,e.origin,e.code,e.code?infName(e.code):'',e.details,e.action,e.seized?'Yes':'No',encSrc(e).label.replace(/ INC-.*/,''),e.incId||'',e.role||''])));

/* ---- the paper ---- */
const Cb=({on,children})=>html`<span className="cb"><b>${on?'☑':'☐'}</b> ${children}</span>`;
const PapHead=({form,title,sub})=>html`<div className="pp-head"><img className="pp-logo" src="logo-sm.png" alt="Patte Conservation"/><small>${form}</small><h3>${title}</h3>${sub&&html`<p>${sub}</p>`}</div>`;
/* every document made by POps ends with the Patte logo, the POps initials and the source line */
const DocFoot=({text})=>html`<div className="pp-foot"><img className="pp-flogo" src="logo-sm.png" alt="Patte Conservation"/><b className="pp-finit">POps</b><span className="pp-ftxt">${text}</span></div>`;
const PapFoot=({p})=>html`<${DocFoot} text=${'Generated by POps from the patrol record '+p.id+'. Source: GOK, 2014 MCS Standard Operating Procedure Manual.'}/>`;
const Sig=({src})=>src?html`<img className="pp-sig" src=${src} alt="Signature"/>`:html`<i className="pp-nosig">Not captured</i>`;

/* A patrol that was completed but found nothing is an affirmative "nil return", not a blank form */
const nilOf=p=>!!p&&!(p.enc||[]).length&&!(p.seiz||[]).length&&!(p.obsList||[]).length&&!(p.incList||[]).length&&!(+p.inc>0)&&!(+p.obs>0)&&!String(p.observations||'').trim()&&p.status!=='Draft'&&p.status!=='Planned';
const NilStamp=({p,small})=>nilOf(p)?html`${!small&&html`<div className="nil-wm" aria-hidden="true">NIL RETURN<small>PATROL DONE · NOTHING RECORDED</small></div>`}<div className="pp-nil"><b>NIL RETURN</b><span>Patrol completed. No fisher checks, infringements, seizures, incidents or observations were recorded.${p.nil?' Confirmed by the patrol leader.':''}</span></div>`:null;
const FormCapture=({p:p0,pii})=>{const p=fillForm(p0);
 const rows=[...(p.enc||[])];while(rows.length<8)rows.push(null);
 return html`<div className="paper land" data-doc="capture"><${PapHead} form="Annex 1 · Form 1A" title="Patrol data capture form" sub="For use during patrol"/><${NilStamp} p=${p}/>
 <div className="pp-grid"><div><label>Patrol reference no.</label><b>${p.id}</b></div><div><label>Patrol objective</label><b>${p.objective}</b></div><div><label>Patrol date</label><b>${p.date}</b></div><div><label>Patrol boat name</label><b>${p.boat}</b></div><div><label>Patrol leader name</label><b>${p.leader}</b></div><div><label>Position</label><b>${p.leaderPos}</b></div><div><label>Phone no.</label><b>${p.leaderPhone}</b></div><div><label>County name</label><b>${p.county}</b></div><div><label>JCMA name</label><b>${p.jcma}</b></div><div><label>BMU name</label><b>${p.bmuLine}</b></div><div><label>Start time (12 hrs)</label><b>${ampm(p.start)}</b></div><div><label>End time (12 hrs)</label><b>${ampm(p.end)}</b></div></div>
 <div className="pp-scroll"><table className="pp-t"><thead><tr><th>S/No</th><th>Time</th><th>Fisher's name</th><th>ID</th><th>Phone</th><th>Vessel caught (name & ID)</th><th>Gear type & ID</th><th>Gear qty</th><th>Fishing ground</th><th>BMU origin</th><th>Infringement code</th><th>Items confiscated / encountered, details & action taken</th></tr></thead>
 <tbody>${rows.map((e,i)=>html`<tr key=${i}><td>${i+1}${e&&html`<small className=${'srctag '+encSrc(e).k}>${encSrc(e).tag}</small>`}</td>${e?[html`<td key="a">${e.time}</td>`,html`<td key="b">${e.name}${e.role?html`<small className="rolenote"> (${e.role})</small>`:''}</td>`,html`<td key="c">${pii?e.id:mask(e.id)}</td>`,html`<td key="d">${pii?e.phone:mask(e.phone)}</td>`,html`<td key="v">${vesTxt(e.vessels)||'—'}</td>`,html`<td key="e">${e.gear==='None'?'—':e.gear+(e.gearId?' '+e.gearId:'')}</td>`,html`<td key="f">${e.qty||'—'}</td>`,html`<td key="g">${e.ground}</td>`,html`<td key="h">${e.origin}</td>`,html`<td key="i">${e.code||'—'}</td>`,html`<td key="j">${e.details}${e.action?' ['+e.action+']':''}${e.incId?html`<small className="rolenote"> · ${e.incId}</small>`:''}</td>`]:Array.from({length:11}).map((_,k)=>html`<td key=${k}/>`)}</tr>`)}</tbody></table></div>
 ${p.imported&&(p.observations||p.action&&p.action!=='—')&&html`<p className="pp-ref"><b>Observations (paper log):</b> ${p.observations||'—'}${p.action&&p.action!=='—'?html` · <b>Action taken:</b> ${p.action}`:''}</p>`}
 <p className="pp-ref srcleg"><b>FC</b> = fisher check made on the water · <b>INC</b> = person or vessel from an incident report (the incident number is at the end of the details).</p>
 <div className="pp-legend"><b>Infringement code:</b> ${(LOOK.infringements||[]).map(i=>html`<span key=${i.code}>${i.code}. ${i.label}</span>`)}</div><${PapFoot} p=${p}/></div>`;
};

/* vessels caught on the patrol's incidents, one line per vessel and incident, with the people named on it */
const vesselRows=p=>{const rows=[];(p.enc||[]).forEach(e=>cleanVes(e.vessels).forEach(v=>{const k=(e.incId||'')+'|'+_lc(v.id||v.name);let r=rows.find(x=>x.k===k);if(!r){r={k,name:v.name,id:v.id,inc:e.incId||'',code:e.code||'',people:[]};rows.push(r);}if(e.name&&!/^not identified$/i.test(e.name)&&!r.people.includes(e.name))r.people.push(e.name);}));return rows;};
const FormReport=({p:p0})=>{const p=fillForm(p0);
 const out=(p.enc||[]).filter(e=>e.code);const rows=[...out];while(rows.length<5)rows.push(null);
 const ch=p.chal||{};const at=p.attach||{};const pr=p.prep||{};
 const vrows=vesselRows(p);
 return html`<div className="paper" data-doc="report"><${PapHead} form="Annex 2" title="BMU Patrol Reporting Form"/>
 <h4>1. Patrol information / Tarifa ya Patrol</h4>
 <dl className="pp-dl"><div><dt>a) BMU name / Jina la BMU</dt><dd>${p.bmuLine}</dd></div><div><dt>b) Patrol leader, name</dt><dd>${p.leader}</dd></div><div><dt>c) Patrol leader, position</dt><dd>${p.leaderPos}</dd></div><div><dt>d) Patrol leader, mobile phone number</dt><dd>${p.leaderPhone}</dd></div><div><dt>e) Date of patrol / Tarehe ya Patrol</dt><dd>${p.date}</dd></div><div><dt>f) Time patrol commenced / Saa ya kuanza</dt><dd>${ampm(p.start)}</dd></div><div><dt>g) Time patrol ended / Saa ya kutamatisha</dt><dd>${ampm(p.end)||'—'}</dd></div></dl>
 <h4>2. Patrol objective(s) / Lengo la Patrol</h4><ol className="pp-ol"><li>${p.objective}</li></ol>
 <h4>3. Patrol participants / Washikadau walioshiriki katika patrol</h4>
 <table className="pp-t narrow"><thead><tr><th>Taasisi / No</th><th>Idadi ya watu</th></tr></thead><tbody>${AGENCIES.map((a,i)=>html`<tr key=${a[0]}><td>${i+1}. ${a[1]}</td><td>${(p.parts&&p.parts[a[0]])||0}</td></tr>`)}</tbody></table>
 <h4>4. Vessel information / Tarifa kuhusu Chombo la Patrol iliyotumika</h4>
 <dl className="pp-dl"><div><dt>Name of patrol vessel / Jina la Chombo</dt><dd>${(p.vessel||{}).name}</dd></div><div><dt>Vessel type / Aina ya Chombo (material and length)</dt><dd>${(p.vessel||{}).type}</dd></div><div><dt>Horsepower (HP) of vessel engine / Nguvu ya Engine</dt><dd>${(p.vessel||{}).hp}</dd></div></dl>
 ${p.boatLegs&&p.boatLegs.length>0&&html`<h4>4b. Boat trip / Safari ya chombo <small>(each leg with its times)</small></h4><table className="pp-t" id="rep-legs"><thead><tr><th>Leg</th><th>From</th><th>To</th><th>Left</th><th>Reached</th><th>Boat run</th></tr></thead><tbody>${p.boatLegs.map((l,i,a)=>html`<tr key=${i}><td>${legLabel(i,a.length)||'Trip'}</td><td>${l.from}</td><td>${l.to}</td><td>${T12(l.dep)}</td><td>${T12(l.arr)}</td><td>${legRun(l)>0?minsTxt(legRun(l)):''}</td></tr>`)}</tbody><tfoot><tr><td colSpan="5">Total boat run${p.boatVerified?' (verified by '+p.boatVerified.by+')':' (not yet verified)'}</td><td>${minsTxt(legsHrs(p.boatLegs))}</td></tr></tfoot></table>`}
 <h4>5. Patrol area / Eneo la Patrol <small>(names of fishing ground, names of landing sites)</small></h4><ol className="pp-ol">${(p.areas||[]).filter(Boolean).map((a,i)=>html`<li key=${i}>${a}</li>`)}</ol>
 <h4>6. Outcomes / Matokeo ya patrol na hatua iliyochukuliwa <small>(summarised from Annex 1, Patrol data capture form)</small></h4><${NilStamp} p=${p} small=${true}/>
 <table className="pp-t"><thead><tr><th>Infringement no.</th><th>Infringement type</th><th>Action taken / Hatua iliyochukuliwa</th><th>Source</th></tr></thead><tbody>${rows.map((e,i)=>html`<tr key=${i}>${e?[html`<td key="a">${e.code}</td>`,html`<td key="b">${infName(e.code)}</td>`,html`<td key="c">${e.action}</td>`,html`<td key="d">${e.incId?'Incident '+e.incId:'Fisher check'}</td>`]:[html`<td key="a"/>`,html`<td key="b"/>`,html`<td key="c"/>`,html`<td key="d"/>`]}</tr>`)}</tbody></table>
 ${vrows.length>0&&html`<h4>6b. Vessels caught / Vyombo vilivyokamatwa <small>(boats found, checked or seized on incidents; not the patrol vessel)</small></h4>
 <table className="pp-t" id="rep-vessels"><thead><tr><th>No</th><th>Vessel name / Jina la chombo</th><th>Vessel ID / registration</th><th>Incident</th><th>Infringement</th><th>Person(s) involved</th></tr></thead><tbody>${vrows.map((v,i)=>html`<tr key=${i}><td>${i+1}</td><td>${v.name||'—'}</td><td>${v.id||'—'}</td><td>${v.inc||'—'}</td><td>${v.code?v.code+'. '+infName(v.code):'—'}</td><td>${v.people.join(', ')||'Not identified'}</td></tr>`)}</tbody></table>`}
 <h4>7. Challenges encountered / Changamoto</h4>
 <div className="pp-cbs">${Object.keys(CHAL).map((k,i)=>html`<${Cb} key=${k} on=${!!ch[k]}>${'abcde'[i]}) ${CHAL[k][0]} / ${CHAL[k][1]}${k==='other'&&ch.otherText?': '+ch.otherText:''}</${Cb}>`)}</div>
 <h4>8. List of attached documents</h4>
 <div className="pp-cbs">${ATTACH.map((a,i)=>html`<${Cb} key=${a[0]} on=${!!at[a[0]]}>${'abcde'[i]}) ${a[1]}</${Cb}>`)}</div>
 <h4>9. Prepared by / Mwandishi wa Repoti</h4>
 <dl className="pp-dl"><div><dt>Name / Jina</dt><dd>${pr.name||'—'}</dd></div><div><dt>Designation / Cheo</dt><dd>${pr.desig||'—'}</dd></div><div><dt>Signature / Sahihi</dt><dd><${Sig} src=${pr.sign}/></dd></div><div><dt>Date / Tarehe ya Kuandika Repoti</dt><dd>${pr.date||'—'}</dd></div></dl><${PapFoot} p=${p}/></div>`;
};

const FormSeizure=({s,p:p0,pii})=>{const p=fillForm(p0);
 const rows=[...s.items];while(rows.length<7)rows.push(null);
 const tot=s.items.reduce((a,i)=>a+(+i.value||0),0);
 return html`<div className="paper" data-doc="seizure"><${PapHead} form="Annex 3 · CAP. 378 · Form DF/SZ" title="The Fisheries (General) Regulations" sub="Receipt of notice of seizure of items · s. 18"/>
 <p className="pp-ref">Seizure no. <b>${s.no}</b> · Patrol <b>${p.id}</b> · Form 1A row <b>${s.encNo}</b></p>
 <h4>1. Particulars of items seized</h4>
 <table className="pp-t"><thead><tr><th>No</th><th>Name of items seized</th><th>Unit of quantity</th><th>Quantity</th><th>Estimated value (KES)</th></tr></thead><tbody>${rows.map((it,i)=>html`<tr key=${i}><td>${i+1}</td>${it?[html`<td key="a">${it.name}</td>`,html`<td key="b">${it.unit}</td>`,html`<td key="c">${it.qty}</td>`,html`<td key="d">${it.value?KES(+it.value):''}</td>`]:[html`<td key="a"/>`,html`<td key="b"/>`,html`<td key="c"/>`,html`<td key="d"/>`]}</tr>`)}</tbody><tfoot><tr><td colSpan="4">Total estimated value</td><td>${tot?KES(tot):''}</td></tr></tfoot></table>
 <h4>2. Particulars of the person from whom the above items have been seized</h4>
 <dl className="pp-dl"><div><dt>Name</dt><dd>${s.person.name}</dd></div><div><dt>Nationality</dt><dd>${s.person.nat}</dd></div><div><dt>ID / Passport no.</dt><dd>${pii?s.person.id:mask(s.person.id)}</dd></div><div><dt>Date</dt><dd>${s.person.date}</dd></div><div><dt>Signature</dt><dd><${Sig} src=${s.person.sign}/></dd></div></dl>
 <h4>3. Name of officer impounding items</h4>
 <dl className="pp-dl"><div><dt>Name</dt><dd>${s.officer.name}</dd></div><div><dt>Designation</dt><dd>${s.officer.desig}</dd></div><div><dt>P/No.</dt><dd>${s.officer.pno}</dd></div><div><dt>Station</dt><dd>${s.officer.station}</dd></div><div><dt>Signature</dt><dd><${Sig} src=${s.officer.sign}/></dd></div><div><dt>Date</dt><dd>${s.officer.date}</dd></div></dl>
 <h4>4. Location where the seizure occurred</h4>
 <dl className="pp-dl"><div><dt>(i) District</dt><dd>${s.loc.district}</dd></div><div><dt>Town / location / sub-location</dt><dd>${s.loc.town}</dd></div><div><dt>Road / street</dt><dd>${s.loc.road}</dd></div><div><dt>(ii) Time of seizure</dt><dd>${ampm(s.time)}</dd></div></dl><${PapFoot} p=${p}/></div>`;
};

const FormMCS=({p:p0})=>{const p=fillForm(p0);
 const rows=mcsRows(p);const pad8=[...rows];while(pad8.length<6)pad8.push(null);
 return html`<div className="paper land" data-doc="mcs"><${PapHead} form="Form 1A · MCS" title="MCS outcome data compilation form"/><${NilStamp} p=${p} small=${true}/>
 <div className="pp-grid"><div><label>Patrol reference no.</label><b>${p.id}</b></div><div><label>Name of BMU</label><b>${bmuName(p.bmu)}</b></div><div><label>Sub-county</label><b>Lamu East</b></div><div><label>County</label><b>${p.county}</b></div><div><label>Date</label><b>${p.date}</b></div></div>
 <div className="pp-scroll"><table className="pp-t"><thead><tr><th>No. of suspects</th><th>No. of convicts</th><th>Total fines in KES</th><th>Gears / items type confiscated</th><th>Quantity</th><th>Type of infringement</th><th>No. of times appearing</th><th>Prosecution YES or NO</th><th>Amount of fuel (L)</th><th>No. of operatives</th><th>Challenges / remarks</th></tr></thead>
 <tbody>${pad8.map((r,i)=>html`<tr key=${i}>${r?[r.suspects,r.convicts,r.fines?KES(+r.fines):0,r.items||'—',r.qty,r.code+'. '+r.type,r.times,r.pros,r.fuel,r.ops,r.remarks].map((v,k)=>html`<td key=${k}>${v}</td>`):Array.from({length:11}).map((_,k)=>html`<td key=${k}/>`)}</tr>`)}</tbody></table></div><${PapFoot} p=${p}/></div>`;
};


/* ---- everything recorded on a patrol, one list: fisher checks and incidents side by side, each with its own pictures ---- */
const phOf=a=>(a||[]).map(x=>typeof x==='string'?{url:x}:x).filter(x=>x&&x.url);
const isImg=x=>!/pdf/i.test(x.mime||'')&&!/^data:application\/pdf/i.test(x.url||'')&&!/\.pdf$/i.test(x.name||'');
const imgOnly=a=>phOf(a).filter(isImg);
const tkey=t=>{const m=tmin(t);return m==null?9999:m;};
const patrolRecords=p0=>{const p=p0||{};const enc=p.enc||[];const out=[];
 const seenFc={};
 enc.filter(e=>!e.incId).forEach(e=>{const ref='FC-'+(e.n||out.length+1);out.push({kind:'check',ref,n:e.n,time:e.time||'',people:[{name:e.name,role:e.role,id:e.id,phone:e.phone}],vessels:cleanVes(e.vessels),code:e.code||'',action:e.action||'',gear:e.gear,gearId:e.gearId,qty:e.qty,ground:e.ground,origin:e.origin,desc:e.details||'',photos:phOf(e.ev),seized:!!e.seized,ll:e.ll});});
 const ids=[];(p.incList||[]).forEach(i=>ids.push(i.id));(FORM_INC||[]).forEach(i=>{if(i.patrol===p.id&&!ids.includes(i.id))ids.push(i.id);});enc.forEach(e=>{if(e.incId&&!ids.includes(e.incId))ids.push(e.incId);});
 ids.forEach(id=>{const a=(p.incList||[]).find(x=>x.id===id)||{};const c=(FORM_INC||[]).find(x=>x.id===id)||{};const m={...a,...c};
  const people=(c.personsList&&c.personsList.length?c.personsList:(a.persons||[])).filter(x=>x&&(x.name||'').trim());
  const eRows=enc.filter(e=>e.incId===id);
  out.push({kind:'incident',ref:id,time:m.time||(eRows[0]&&eRows[0].time)||'',cat:m.cat||'',people:people.length?people:eRows.map(e=>({name:e.name,role:e.role,id:e.id,phone:e.phone})).filter(x=>x.name),vessels:cleanVes(c.vesselsList||a.vessels),code:m.code||'',action:m.actionTaken||(m.action&&m.action!=='—'?m.action:''),gear:m.gear,gearId:m.gearId,qty:m.qty,ground:m.ground,origin:m.origin,desc:m.desc||'',photos:phOf(c.photos&&c.photos.length?c.photos:(a.photos||a.ev)),scans:phOf(c.scans||a.scans),ll:m.ll||(m.lat!=null?[m.lat,m.lon]:null)});});
 return out.sort((a,b)=>tkey(a.time)-tkey(b.time));};
/* figure list for the images form and the PDF: patrol pictures first, then each check, then each incident, numbered in that order */
const imageGroups=p=>{let n=0;const fig=(items,ref,what)=>items.map(x=>({...x,fig:'Fig. '+(++n),cap:ref+(what?' · '+what:'')+(x.at?' · '+x.at:'')}));
 const g=[];const pp=imgOnly([...(p.photos||[]),...(p.scans||[])]);if(pp.length)g.push({title:'Patrol photographs',ref:p.id,items:fig(pp,p.id,'patrol')});
 const recs=patrolRecords(p);
 const mk=(r)=>{const it=imgOnly([...(r.photos||[]),...(r.scans||[])]);if(!it.length)return;g.push({title:(r.kind==='check'?'Fisher check ':'Incident ')+r.ref+(r.time?' · '+T12(r.time):''),ref:r.ref,rec:r,items:fig(it,r.ref,r.kind==='check'?'fisher check':'incident')});};
 recs.filter(r=>r.kind==='check').forEach(mk);recs.filter(r=>r.kind==='incident').forEach(mk);
 return g.map((x,i)=>({...x,title:String.fromCharCode(65+i)+'. '+x.title.replace(/^[A-Z]\. /,'')}));};
/* route drawn as a vector map: LMMA boundary and zones behind the route, no tiles needed */
const routeMarks=p=>{const m=[];const ok=l=>l&&l.length>1&&isFinite(l[0])&&isFinite(l[1]);patrolRecords(p).forEach(r=>{if(ok(r.ll))m.push({ll:[+r.ll[0],+r.ll[1]],k:r.kind==='check'?'check':'incident',label:r.ref});});obsRecs(p).forEach(o=>{if(ok(o.ll))m.push({ll:[+o.ll[0],+o.ll[1]],k:'obs',label:o.ref});});(p.events||[]).forEach(e=>{if(['pause','resume','stop'].includes(e.k)&&ok(e.ll))m.push({ll:[+e.ll[0],+e.ll[1]],k:e.k,label:''});});return m;};
const routeBase=(p,tr)=>{const zones=(ZONE_SHAPES||[]).filter(z=>z.ll&&z.ll.length>2).map(z=>({kind:z.kind,name:z.name,ll:z.ll}));const ext=zones.length?zones.reduce((a,z)=>a.concat(z.ll),[]):LMMA_LL;return {pts:tr.map(q=>[+q[0],+q[1]]),marks:routeMarks(p),zones,ext,places:(PLACES||[]).filter(q=>isFinite(q.lat)&&isFinite(q.lon)).map(q=>({name:q.name,lat:+q.lat,lon:+q.lon}))};};
const RouteSvg=({p,w=640,h=400})=>{const t=(p.track||[]).filter(x=>x&&x.length>1&&isFinite(x[0])&&isFinite(x[1]));if(t.length<2)return html`<p className="muted small">No GPS route was recorded for this patrol.</p>`;
 const B=routeBase(p,t);const all=[...B.pts,...B.ext];const la=all.map(x=>x[0]),lo=all.map(x=>x[1]);const a0=Math.min(...la),a1=Math.max(...la),o0=Math.min(...lo),o1=Math.max(...lo);const k=Math.cos(((a0+a1)/2)*Math.PI/180);const sx=Math.max(1e-5,(o1-o0)*k),sy=Math.max(1e-5,a1-a0);const pd=16,LG=34;const sc=Math.min((w-2*pd)/sx,(h-2*pd-LG)/sy);
 const X=v=>pd+((v-o0)*k)*sc+((w-2*pd)-sx*sc)/2,Y=v=>h-LG-pd-(v-a0)*sc-((h-2*pd-LG)-sy*sc)/2;
 const pts=B.pts.map(x=>X(x[1]).toFixed(1)+','+Y(x[0]).toFixed(1)).join(' ');
 const ZC={lmma:['#fcf3d2','#c99a1a'],gear:['#cfe3f6','#3373bf'],ntz:['#c7ebd0','#1f8c4d']};const zs=B.zones.slice().sort((a,b)=>['lmma','gear','ntz'].indexOf(a.kind)-['lmma','gear','ntz'].indexOf(b.kind));
 const kmW=sx*111.32;const nice=[0.1,0.2,0.5,1,2,5,10,20,50].filter(v=>v<=kmW*.5).pop()||0.1;const barW=nice/111.32*sc;
 const used=[...new Set(B.marks.map(m=>m.k))];
 return html`<svg className="routesvg" viewBox=${'0 0 '+w+' '+h} role="img" aria-label="Patrol route over the LMMA zones"><rect width=${w} height=${h} fill="#e3eff3" stroke="#b9ccd2"/>
 ${zs.map((z,i)=>html`<polygon key=${i} points=${z.ll.map(q=>X(q[1]).toFixed(1)+','+Y(q[0]).toFixed(1)).join(' ')} fill=${(ZC[z.kind]||ZC.lmma)[0]} stroke=${(ZC[z.kind]||ZC.lmma)[1]} strokeWidth="1.3"/>`)}
 ${zs.map((z,i)=>{if(!z.name)return null;if((Math.max(...z.ll.map(q=>q[1]))-Math.min(...z.ll.map(q=>q[1])))*k*sc<60)return null;const m=meanLL(z.ll);return html`<text key=${'n'+i} x=${X(m[1])} y=${Y(m[0])} textAnchor="middle" fontSize="9" fontWeight="700" fill="#2f4a4f">${z.name}</text>`;})}
 ${B.places.map((q,i)=>{const px=X(q.lon),py=Y(q.lat);if(px<4||px>w-60||py<4||py>h-LG)return null;return html`<g key=${'p'+i}><circle cx=${px} cy=${py} r="2" fill="#444"/><text x=${px+4} y=${py+3} fontSize="8" fill="#333">${q.name}</text></g>`;})}
 <polyline points=${pts} fill="none" stroke="#0a4d80" strokeWidth="2.6" strokeLinejoin="round" strokeLinecap="round"/>
 <circle cx=${X(B.pts[0][1])} cy=${Y(B.pts[0][0])} r="6" fill="#17a34a" stroke="#fff" strokeWidth="1.5"/><circle cx=${X(B.pts[B.pts.length-1][1])} cy=${Y(B.pts[B.pts.length-1][0])} r="6" fill="#dc2626" stroke="#fff" strokeWidth="1.5"/>
 ${B.marks.map((m,i)=>html`<g key=${'m'+i} transform=${'translate('+X(m.ll[1])+','+Y(m.ll[0])+')'}><circle r="9" fill=${ACT_STY[m.k][0]} stroke="#fff" strokeWidth="1.5"/><g transform="scale(.85)">${actGlyph(m.k)}</g>${m.label&&html`<text x="11" y="3" fontSize="8" fontWeight="700" fill="#111">${m.label}</text>`}</g>`)}
 <g transform=${'translate(12,'+(h-LG+4)+')'} fontSize="9" fill="#26373b"><circle cx="5" cy="5" r="4.5" fill="#17a34a"/><text x="13" y="8">Start</text><circle cx="52" cy="5" r="4.5" fill="#dc2626"/><text x="60" y="8">End</text>${used.map((k2,i)=>html`<g key=${k2} transform=${'translate('+(95+i*88)+',0)'}><circle cx="5" cy="5" r="4.5" fill=${ACT_STY[k2][0]}/><text x="13" y="8">${ACT_STY[k2][1]}</text></g>`)}</g>
 <g transform=${'translate(12,'+(h-12)+')'} fontSize="9" fill="#26373b"><rect y="-8" width="9" height="8" fill=${ZC.lmma[0]} stroke=${ZC.lmma[1]}/><text x="13" y="0">LMMA</text><rect x="58" y="-8" width="9" height="8" fill=${ZC.gear[0]} stroke=${ZC.gear[1]}/><text x="71" y="0">Gear restricted</text><rect x="150" y="-8" width="9" height="8" fill=${ZC.ntz[0]} stroke=${ZC.ntz[1]}/><text x="163" y="0">No-take zone</text></g>
 <g transform=${'translate('+(w-barW-16)+','+(h-14)+')'} fontSize="9" fill="#26373b"><path d=${'M0,0 H'+barW+' M0,-4 V4 M'+barW+',-4 V4'} stroke="#111" strokeWidth="1.4" fill="none"/><text x=${barW/2} y="-6" textAnchor="middle">${nice} km</text></g>
 <g transform=${'translate('+(w-22)+',26)'}><path d="M0,-14 L7,6 L0,2 L-7,6 Z" fill="#26373b"/><text y="18" textAnchor="middle" fontSize="9" fontWeight="700" fill="#26373b">N</text></g></svg>`;};
const Thumbs2=({items})=>items.length?html`<div className="pr-thumbs">${items.map((x,i)=>html`<${FileLink} key=${i} f=${{url:x.url,name:x.name||'Photograph',mime:x.mime||'image/jpeg'}} className="pr-th"><img src=${x.url} alt=${'Photograph '+(i+1)}/></${FileLink}>`)}</div>`:null;
const obsDet=d=>{d=d||{};return [d.sp&&('What: '+d.sp),d.cnt&&('Number or amount: '+d.cnt),d.cond&&('Condition: '+d.cond),d.act&&('Activity or cause: '+d.act),d.fu&&'Needs follow-up by the office'].filter(Boolean);};
const obsRecs=p=>{const l=(p.obsList||[]).map((o,i)=>({ref:'OB-'+(i+1),type:o.type||'Observation',time:o.time||'',notes:o.notes||'',d:o.d||{},det:obsDet(o.d),ll:o.ll,photos:imgOnly(o.photos||[])}));if(l.length)return l;return (p.events||[]).filter(e=>e.k==='obs').map((e,i)=>({ref:'OB-'+(i+1),type:'Observation',time:(()=>{const d=new Date(e.t);return isNaN(d)?'':pad(d.getHours())+':'+pad(d.getMinutes());})(),notes:e.n||'',ll:e.ll,photos:[]}));};
const PatrolRecords=({p,pii:pii0,canOpen})=>{const app=useApp();const pii=pii0!=null?pii0:piiOk(app.role,app.settings);const recs=patrolRecords(fillForm(p));const obs=obsRecs(p);const [open,setOpen]=useState(null);
 if(!recs.length&&!obs.length)return html`<p className="muted">No fisher checks, incidents or observations were recorded on this patrol.</p>`;
 const nC=recs.filter(r=>r.kind==='check').length;
 return html`<div className="precs"><p className="muted small">${nC} fisher check${nC===1?'':'s'} · ${recs.length-nC} incident${recs.length-nC===1?'':'s'}. A fisher check is a person or boat stopped and checked on the water. An incident is a report of something that happened. Both appear on Form 1A.</p>
 ${recs.map(r=>{const imgs=imgOnly([...(r.photos||[]),...(r.scans||[])]);const isO=open===r.ref;return html`<div key=${r.kind+r.ref} className=${'prec '+r.kind}>
  <div className="prec-h"><span className=${'srcchip '+r.kind}>${r.kind==='check'?'Fisher check':'Incident'}</span><b>${r.ref}</b><span className="muted">${r.time?T12(r.time):''}</span>${r.code&&html`<span className="prec-code">${r.code}. ${infName(r.code)}</span>`}</div>
  <div className="prec-b">${r.people.length?r.people.map(x=>x.name+(x.role?' ('+x.role+')':'')).join(', '):'Persons not identified'}${r.vessels.length?html` · <span>${vesTxt(r.vessels)}</span>`:''}</div>
  ${r.desc&&html`<div className="small">${r.desc}</div>`}
  <${Thumbs2} items=${imgs}/>
  <div className="btnrow"><${Btn} kind="small" onClick=${()=>setOpen(isO?null:r.ref)}>${isO?'Hide details':'Details'}</${Btn}>${r.kind==='incident'&&canOpen!==false&&app.openAt&&html`<${Btn} kind="small" onClick=${()=>app.openAt('incidents',r.ref)}>Open incident</${Btn}>`}</div>
  ${isO&&html`<dl className="pp-dl small">${r.people.map((x,i)=>html`<div key=${i}><dt>Person ${i+1}</dt><dd>${x.name||'—'}${x.role?' · '+x.role:''}${x.id?' · ID '+(pii?x.id:mask(x.id)):''}${x.phone?' · '+(pii?x.phone:mask(x.phone)):''}</dd></div>`)}<div><dt>Gear</dt><dd>${!r.gear||r.gear==='None'?'—':r.gear+(r.gearId?' '+r.gearId:'')+(r.qty?' × '+r.qty:'')}</dd></div><div><dt>Fishing ground</dt><dd>${r.ground||'—'}</dd></div><div><dt>BMU origin</dt><dd>${r.origin||'—'}</dd></div><div><dt>Action taken</dt><dd>${r.action||'—'}</dd></div></dl>`}
 </div>`;})}${obs.length>0&&html`<h4 className="mini-h">Observations (${obs.length})</h4>${obs.map(o=>html`<div key=${o.ref} className="prec obs"><div className="prec-h"><span className="srcchip obs">Observation</span><b>${o.ref}</b><span className="muted">${o.time?T12(o.time):''}</span><span className="prec-code">${o.type}</span></div>${(o.det||[]).length>0&&html`<ul className="obsdet">${o.det.map((x,i)=>html`<li key=${i}>${x}</li>`)}</ul>`}${o.notes?html`<div className="small">${o.notes}</div>`:(o.det||[]).length?null:html`<div className="small muted">No notes were written.</div>`}${o.ll&&o.ll.length>1&&html`<div className="small muted">Position ${(+o.ll[0]).toFixed(5)}, ${(+o.ll[1]).toFixed(5)}</div>`}<${Thumbs2} items=${o.photos}/></div>`)}`}${(()=>{const ph=imgOnly([...(p.photos||[]),...(p.scans||[])]);return ph.length>0&&html`<h4 className="mini-h">Patrol photographs (${ph.length})</h4><${Thumbs2} items=${ph}/>`;})()}</div>`;};
const FormImages=({p:p0})=>{const p=fillForm(p0);const g=imageGroups(p);const total=g.reduce((a,x)=>a+x.items.length,0);
 return html`<div className="paper" data-doc="images"><${PapHead} form="Annex 4 · Images" title="Patrol photographic evidence" sub="Every picture is numbered and tied to the patrol, fisher check or incident it belongs to"/>
 <div className="pp-grid"><div><label>Patrol reference no.</label><b>${p.id}</b></div><div><label>Patrol date</label><b>${p.date}</b></div><div><label>Patrol leader</label><b>${p.leader}</b></div><div><label>Pictures</label><b>${total}</b></div></div>
 <h4>Patrol route</h4><${RouteSvg} p=${p}/>
 ${total===0&&html`<p className="muted">No photographs were attached to this patrol, its fisher checks or its incidents.</p>`}
 ${g.length>0&&html`<h4>Index of pictures</h4><table className="pp-t"><thead><tr><th>Group</th><th>Reference</th><th>Figures</th></tr></thead><tbody>${g.map((x,i)=>html`<tr key=${i}><td>${x.title}</td><td>${x.ref}</td><td>${x.items[0].fig}${x.items.length>1?' to '+x.items[x.items.length-1].fig:''}</td></tr>`)}</tbody></table>`}
 ${g.map((x,i)=>html`<div key=${i} className="pp-figgrp"><h4>${x.title}</h4>${x.rec&&html`<p className="pp-ref small">${x.rec.people.map(q=>q.name+(q.role?' ('+q.role+')':'')).join(', ')||'Persons not identified'}${x.rec.code?' · '+x.rec.code+'. '+infName(x.rec.code):''}${x.rec.desc?' · '+x.rec.desc:''}</p>`}<div className="pp-figs">${x.items.map((f,k)=>html`<figure key=${k}><img src=${f.url} alt=${f.cap}/><figcaption><b>${f.fig}</b> ${f.cap}</figcaption></figure>`)}</div></div>`)}
 <${PapFoot} p=${p}/></div>`;
};
/* ---- the forms of one patrol: tabs, print, export, follow-up fields ---- */
const PatrolForms=({p,start='capture'})=>{
 const {role,settings,setPatrols,log,toast,can}=useApp();
 const pii=piiOk(role,settings);const write=can('patrols')==='w';
 const [tab,setTab]=useState(start);const [si,setSi]=useState(0);
 const host=useRef(null);const pwa=!!window.POPS_PWA;
 const seiz=p.seiz||[];const s=seiz[Math.min(si,Math.max(0,seiz.length-1))];
 const rows=mcsRows(p);
 const setX=(c,k,v)=>setPatrols(x=>x.map(q=>q.id===p.id?{...q,mcsx:{...q.mcsx,[c]:{...((q.mcsx||{})[c]||{}),[k]:v}}}:q));
 const nImg=imageGroups(fillForm(p)).reduce((a,x)=>a+x.items.length,0);const tabs=[['capture','Form 1A'],['report','Patrol report'],['seizure','Seizure ('+seiz.length+')'],['mcs','MCS outcome'],['images','Images ('+nImg+')']];
 const doc=tab==='capture'?html`<${FormCapture} p=${p} pii=${pii}/>`:tab==='report'?html`<${FormReport} p=${p}/>`:tab==='mcs'?html`<${FormMCS} p=${p}/>`:tab==='images'?html`<${FormImages} p=${p}/>`:s?html`<${FormSeizure} s=${s} p=${p} pii=${pii}/>`:html`<${Notice} tone="info" title="No seizure form needed">No items were seized on this patrol, so no Form DF/SZ was generated. POps creates one only when an item is seized.</${Notice}>`;
 const [pvOpen,pvView]=usePrintPreview();
 const prt=()=>pvOpen(host.current&&host.current.querySelector('.paper'),(tabs.find(t=>t[0]===tab)||[0,'Form'])[1]+' · '+p.id,()=>log('Printed form: '+tab,'Patrols',p.id));
 return html`<div className="pforms">
  <${Notice} tone="info" title="Written once, generated four times">The ranger records the patrol once. POps fills in Form 1A, the BMU Patrol Reporting Form, the Seizure Form and the MCS Outcome sheet in the same layout as the paper forms.</${Notice}>
  <div className="pf-bar"><${Tabs} tabs=${tabs} value=${tab} onChange=${setTab}/>
   <span className="btnrow"><${Btn} kind="small" icon="eye" onClick=${prt}>Preview and print</${Btn}>${tab==='capture'&&html`<${Btn} kind="small" icon="download" onClick=${()=>{saveCSV(p.id+'-form-1A.csv',encRows([p],pii));log('Exported Form 1A CSV','Patrols',p.id);toast('Form 1A exported');}}>CSV</${Btn}>`}</span></div>
  ${tab==='seizure'&&seiz.length>1&&html`<div className="chips">${seiz.map((z,i)=>html`<button key=${z.no} className=${'fchip '+(si===i?'on':'')} onClick=${()=>setSi(i)}>${z.no}</button>`)}</div>`}
  ${!pii&&html`<p className="muted small"><${Icon} n="lock" s=${12}/> Fisher ID and phone numbers are masked for your role.</p>`}
  ${tab==='mcs'&&write&&rows.length>0&&html`<div className="follow"><h4>Follow-up outcomes</h4><p className="muted small">Filled in later by the Super Admin or the agency. These columns are not known on the day of the patrol.</p>${rows.map(r=>html`<div key=${r.code} className="follow-r"><b>${r.code}. ${r.type}</b>
    <label>Convicts<input type="number" min="0" value=${r.convicts} onChange=${e=>setX(r.code,'convicts',+e.target.value)}/></label><label>Fines (KES)<input type="number" min="0" value=${r.fines} onChange=${e=>setX(r.code,'fines',+e.target.value)}/></label><label>Times appearing<input type="number" min="1" value=${r.times} onChange=${e=>setX(r.code,'times',+e.target.value)}/></label><label>Prosecution<select value=${r.pros} onChange=${e=>setX(r.code,'pros',e.target.value)}><option>No</option><option>Yes</option></select></label></div>`)}</div>`}
  <div className="pp-wrap" ref=${host}>${doc}</div>${pvView}</div>`;
};

/* signature for a report: shows the saved one, lets it be replaced, and lets an administrator ask the ranger to sign instead */
const SignBlock=({value,onChange,signReq,onSignReq,canAsk,label,required})=>{
 const [redo,setRedo]=useState(false);
 return html`<div className="signblock"><b>${label||'Signature'}${required&&!value?html` <span className="req">required</span>`:''}</b>
  ${value&&!redo?html`<div className="sig-have"><img className="pp-sig" src=${value} alt="Signature"/><button type="button" className="btn small" onClick=${()=>setRedo(true)}>Replace signature</button><button type="button" className="btn small" onClick=${()=>onChange(null)}>Remove</button></div>`
  :html`<${SigPad} value=${value} onChange=${onChange} label="Sign here with a finger or pen"/>`}
  ${canAsk&&!value&&html`<label className="chk"><input type="checkbox" checked=${!!signReq} onChange=${e=>onSignReq(e.target.checked)}/><span>Not signed yet. Ask the ranger to sign the next time they open this patrol.</span></label>`}
 </div>`;
};
/* ---- signature pad (finger or pen) ---- */
const SigPad=({value,onChange,label})=>{
 const cv=useRef(null);const dn=useRef(false);
 const pt=e=>{const r=cv.current.getBoundingClientRect();return [(e.clientX-r.left)*(cv.current.width/r.width),(e.clientY-r.top)*(cv.current.height/r.height)];};
 const down=e=>{e.preventDefault();dn.current=true;const c=cv.current.getContext('2d');const p=pt(e);c.lineWidth=3;c.lineCap='round';c.strokeStyle='#111';c.beginPath();c.moveTo(p[0],p[1]);try{cv.current.setPointerCapture(e.pointerId);}catch(x){}};
 const move=e=>{if(!dn.current)return;const c=cv.current.getContext('2d');const p=pt(e);c.lineTo(p[0],p[1]);c.stroke();};
 const up=()=>{if(!dn.current)return;dn.current=false;try{onChange(cv.current.toDataURL('image/png'));}catch(x){}};
 const clear=()=>{const c=cv.current.getContext('2d');c.clearRect(0,0,cv.current.width,cv.current.height);onChange(null);};
 return html`<div className="sigpad"><canvas ref=${cv} width="600" height="220" aria-label=${label} onPointerDown=${down} onPointerMove=${move} onPointerUp=${up} onPointerCancel=${up}/><div className="sig-row"><span>${value?'Signature captured':label}</span><button type="button" className="btn small" onClick=${clear}>Clear</button></div></div>`;
};
