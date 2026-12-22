/* ============ vessels caught on an incident, and search ============ */
/* A vessel caught on an incident is NOT the patrol vessel. It is a boat the rangers found, checked or seized: name and ID (registration) only. */
const cleanVes=l=>(Array.isArray(l)?l:[]).map(v=>({name:String((v&&v.name)||'').trim(),id:String((v&&v.id)||'').trim()})).filter(v=>v.name||v.id);
const vesTxt=l=>cleanVes(l).map(v=>(v.name||'Unnamed vessel')+(v.id?' ('+v.id+')':'')).join(', ');
const blankVes=()=>({name:'',id:''});

/* the same block on every desktop form (admin report, manual patrol form, edit) */
const VesselRows=({list,onChange,pre,title='Vessels caught (not the patrol vessel)'})=>{
 const l=Array.isArray(list)?list:[];
 const set=(i,k,v)=>onChange(l.map((x,j)=>j===i?{...x,[k]:v}:x));
 return html`<div className="wide vesrows"><h4 className="mini-h">${title}</h4>
  ${l.map((v,i)=>html`<div className="addrow" key=${i}><input id=${pre+i} aria-label=${'Vessel '+(i+1)+' name'} placeholder="Vessel name" value=${v.name||''} onChange=${e=>set(i,'name',e.target.value)}/><input aria-label=${'Vessel '+(i+1)+' ID'} placeholder="Vessel ID / registration no." value=${v.id||''} onChange=${e=>set(i,'id',e.target.value)}/><button type="button" className="btn small" onClick=${()=>onChange(l.filter((_,j)=>j!==i))}>Remove</button></div>`)}
  <button type="button" className="btn small" id=${pre+'add'} onClick=${()=>onChange([...l,blankVes()])}>${l.length?'Add another vessel':'Add a vessel caught'}</button></div>`;
};

/* ---------- search ---------- */
const _lc=s=>String(s==null?'':s).toLowerCase();
const _pairs=a=>a.filter(x=>x[1]!=null&&String(x[1]).trim()!=='');
const patPairs=p=>_pairs([['Reference',p.id],['Date',p.date],['Leader',p.leader],['Rangers',(p.rangers||[]).join(', ')],['Coxswain',p.cox],['Patrol boat',p.boat||(p.vessel||{}).name],['Boat trip',typeof legsRoute==='function'?legsRoute(p.boatLegs):''],['Area',p.area||(p.areas||[]).join(', ')],['Status',p.status],['Objective',p.objective],['BMU',p.bmu?bmuName(p.bmu):''],['Leader phone',p.leaderPhone],
 ...(p.enc||[]).flatMap(e=>[['Fisher',(e.name||'')+(e.id?' · ID '+e.id:'')+(e.phone?' · '+e.phone:'')],['Gear',(e.gear&&e.gear!=='None'?e.gear:'')+(e.gearId?' '+e.gearId:'')],['Fishing ground',e.ground],['Vessel caught',vesTxt(e.vessels)]]),
 ...(p.incList||[]).flatMap(c=>[['Incident',c.id],['Incident description',c.desc],...(c.persons||[]).map(x=>['Person involved',(x.name||'')+(x.id?' · ID '+x.id:'')+(x.phone?' · '+x.phone:'')]),...cleanVes(c.vessels).map(v=>['Vessel caught',v.name+(v.id?' · ID '+v.id:'')])]),
 ...(p.obsList||[]).map(o=>['Observation',o.notes]),['Notes',p.observations]]);
const incPairs=i=>_pairs([['Reference',i.id],['Date',i.date],['Category',i.cat],['Reported by',i.ranger],['Patrol',i.patrol],['Infringement',i.code?(typeof infName==='function'?infName(i.code):i.code):''],['Description',i.desc],['Action taken',i.action],['Referred to',i.ref],
 ...(i.personsList||[]).map(x=>['Person involved',(x.name||'')+(x.id?' · ID '+x.id:'')+(x.phone?' · '+x.phone:'')]),...(i.personsList&&i.personsList.length?[]:[['Persons',i.persons]]),
 ...cleanVes(i.vesselsList).map(v=>['Vessel caught',v.name+(v.id?' · ID '+v.id:'')])]);
const _mk=(kind,id,title,sub,pairs,extra)=>({kind,id,title,sub,pairs,hay:_lc(pairs.map(x=>x[1]).join(' | ')+' | '+title+' | '+sub),hayn:_lc(pairs.map(x=>x[1]).join(' ')+' '+title+' '+sub).replace(/[\s\-+().]/g,''),...(extra||{})});

/* builds everything that can be searched. A ranger only gets their own patrols and incidents. */
const buildIndex=({patrols=[],incidents=[],people=[],boats=[],role,me})=>{
 const adm=role==='admin';
 const mineP=adm?patrols:patrols.filter(p=>p.leader===me||(p.rangers||[]).includes(me)||(p.enteredBy===me));
 const mineI=adm?incidents:incidents.filter(i=>i.ranger===me);
 const out=[];
 newest(mineP).forEach(p=>out.push(_mk('patrol',p.id,p.id,[p.date,p.leader,p.boat,p.area,p.status].filter(Boolean).join(' · '),patPairs(p),{iso:p.iso})));
 newest(mineI).forEach(i=>out.push(_mk('incident',i.id,i.id+' · '+i.cat,[i.date,(i.personsList&&i.personsList.length?i.personsList.map(x=>x.name).join(', '):i.persons),vesTxt(i.vesselsList)].filter(Boolean).join(' · '),incPairs(i),{iso:i.iso})));
 /* people and vessels met on patrols and incidents, grouped so the same person or boat shows once with its records */
 const pe=new Map(),ve=new Map();
 const addP=(n,id,ph,ref)=>{const name=(n||'').trim();if(!name||/^not identified$/i.test(name))return;const k=_lc(id||name);const o=pe.get(k)||{name,id:id||'',phone:ph||'',refs:new Set()};if(!o.id&&id)o.id=id;if(!o.phone&&ph)o.phone=ph;o.refs.add(ref);pe.set(k,o);};
 const addV=(v,ref)=>{if(!v.name&&!v.id)return;const k=_lc(v.id||v.name);const o=ve.get(k)||{name:v.name,id:v.id,refs:new Set()};if(!o.name&&v.name)o.name=v.name;if(!o.id&&v.id)o.id=v.id;o.refs.add(ref);ve.set(k,o);};
 mineP.forEach(p=>{(p.enc||[]).forEach(e=>{addP(e.name,e.id,e.phone,p.id);cleanVes(e.vessels).forEach(v=>addV(v,p.id));});(p.incList||[]).forEach(c=>{(c.persons||[]).forEach(x=>addP(x.name,x.id,x.phone,p.id));cleanVes(c.vessels).forEach(v=>addV(v,p.id));});});
 mineI.forEach(i=>{(i.personsList||[]).forEach(x=>addP(x.name,x.id,x.phone,i.id));cleanVes(i.vesselsList).forEach(v=>addV(v,i.id));});
 pe.forEach(o=>out.push(_mk('person',o.id||o.name,o.name,[o.id?'ID '+o.id:'',o.phone,o.refs.size+' record'+(o.refs.size===1?'':'s')].filter(Boolean).join(' · '),_pairs([['Name',o.name],['ID',o.id],['Phone',o.phone]]),{q:o.id||o.name,n:o.refs.size,refs:[...o.refs]})));
 ve.forEach(o=>out.push(_mk('vessel',o.id||o.name,o.name||o.id,[o.id?'ID '+o.id:'',o.refs.size+' record'+(o.refs.size===1?'':'s')].filter(Boolean).join(' · '),_pairs([['Vessel',o.name],['Vessel ID',o.id]]),{q:o.id||o.name,n:o.refs.size,refs:[...o.refs]})));
 /* boats and landing sites from the patrols the person can see (with trip legs), so a ranger can find "Nguru" or a boat by name */
 const bo=new Map(),pl=new Map();
 mineP.forEach(p=>{const bn=p.boat||(p.vessel||{}).name;if(bn){const k=_lc(bn);const o=bo.get(k)||{name:bn,refs:new Set(),cox:p.cox};o.refs.add(p.id);bo.set(k,o);}
  (p.boatLegs||[]).forEach(l=>[l.from,l.to].filter(Boolean).forEach(n=>{const k=_lc(n);const o=pl.get(k)||{name:n,refs:new Set(),boats:new Set()};o.refs.add(p.id);if(bn)o.boats.add(bn);pl.set(k,o);}));});
 if(!adm)bo.forEach(o=>out.push(_mk('boat',o.name,o.name,[o.cox?'Coxswain '+o.cox:'',o.refs.size+' patrol'+(o.refs.size===1?'':'s')].filter(Boolean).join(' · '),_pairs([['Boat',o.name],['Coxswain',o.cox]]),{q:o.name,n:o.refs.size,refs:[...o.refs]})));
 pl.forEach(o=>out.push(_mk('place',o.name,o.name,['Boat trip stop',o.refs.size+' patrol'+(o.refs.size===1?'':'s'),[...o.boats].join(', ')].filter(Boolean).join(' · '),_pairs([['Place',o.name],['Boats',[...o.boats].join(', ')]]),{q:o.name,n:o.refs.size,refs:[...o.refs]})));
 if(adm){
  people.forEach(u=>out.push(_mk('staff',u.id,u.name,[u.role_label,u.phone,u.email].filter(Boolean).join(' · '),_pairs([['Name',u.name],['Email',u.email],['Phone',u.phone],['Job title',u.title],['Role',u.role_label],['County',u.county],['Sub-county',u.subcounty],['BMU',u.bmu?bmuName(u.bmu):''],['Emergency contact',(u.emergency_name||'')+' '+(u.emergency_phone||'')]]))));
  boats.forEach(b=>out.push(_mk('boat',b.id||b.name,b.name,[b.type,b.reg||b.regNo||'',b.status].filter(Boolean).join(' · '),_pairs([['Boat',b.name],['Registration',b.reg||b.regNo],['Type',b.type]]))));
 }
 return out;
};
const SEARCH_KINDS={patrol:'Patrols',incident:'Incidents',person:'People involved',vessel:'Vessels caught',staff:'Staff & users',boat:'Boats',place:'Trip stops'};
const _numHit=(x,t)=>{const n=t.replace(/[\s\-+().]/g,'');if(!/^\d{5,}$/.test(n)||!x.hayn)return false;return x.hayn.includes(n)||x.hayn.includes(n.replace(/^(254|0)/,''));};
const runSearch=(index,q,kind)=>{
 const tok=_lc(q).split(/\s+/).filter(Boolean);if(!tok.length||tok.join('').length<2)return [];
 return index.filter(x=>(!kind||kind==='all'||x.kind===kind)&&tok.every(t=>x.hay.includes(t)||_numHit(x,t))).map(x=>({...x,why:x.pairs.filter(p=>p[0]!=='Reference'&&tok.some(t=>_lc(p[1]).includes(t))).slice(0,3)}));
};
const Mark=({text,q})=>{
 const tok=_lc(q).split(/\s+/).filter(Boolean).sort((a,b)=>b.length-a.length);const s=String(text||'');if(!tok.length||!s)return s;
 const re=new RegExp('('+tok.map(t=>t.replace(/[.*+?^${}()|[\]\\]/g,'\\$&')).join('|')+')','ig');
 return s.split(re).map((x,i)=>i%2?html`<mark key=${i}>${x}</mark>`:x);
};

/* desktop: the Search module (Super Admin and Marine Ranger) */
const SearchPage=()=>{
 const {role,patrols,incidents,people,account,openAt,go}=useApp();
 const [q,setQ]=useState('');const [kind,setKind]=useState('all');const [more,setMore]=useState({});
 const me=account.name;
 const index=useMemo(()=>buildIndex({patrols,incidents,people,boats:BOATS,role,me}),[patrols,incidents,people,role,me]);
 const res=useMemo(()=>runSearch(index,q,kind),[index,q,kind]);
 const groups=Object.keys(SEARCH_KINDS).map(k=>[k,res.filter(r=>r.kind===k)]).filter(g=>g[1].length);
 const open=r=>{if(r.kind==='patrol')openAt('patrols',r.id);else if(r.kind==='incident')openAt('incidents',r.id);else if(r.kind==='staff')openAt('staff',r.id);else if(r.kind==='boat'&&role==='admin'&&r.id&&BOATS.some(b=>b.name===r.id))go('boats');else setQ(r.q);};
 const kinds=[['all','Everything'],...Object.keys(SEARCH_KINDS).filter(k=>role==='admin'||k!=='staff').map(k=>[k,SEARCH_KINDS[k]])];
 return html`<div><${PageHead} title="Search" sub=${role==='admin'?'Find any record fast: names, ID numbers, phone numbers, boat and vessel names, references':'Find your own patrols and incidents: names, ID numbers, boat and vessel names, references'}/>
 <${Card} className="scrollcard"><div className="toolbar sticky-tools"><div className="search wide-search"><${Icon} n="search" s=${16}/><input id="gs-q" autoFocus aria-label="Search all records" placeholder="Type a name, ID number, phone, boat or vessel name, patrol or incident reference" value=${q} onChange=${e=>setQ(e.target.value)}/>${q&&html`<button type="button" className="link" onClick=${()=>setQ('')} aria-label="Clear search">Clear</button>`}</div>
 <div className="chips">${kinds.map(k=>html`<button type="button" key=${k[0]} className=${'fchip '+(kind===k[0]?'on':'')} onClick=${()=>setKind(k[0])}>${k[1]}</button>`)}</div></div>
 <div className="scrollbody">
 ${!q.trim()&&html`<p className="muted">Type at least 2 letters or digits. Several words narrow the search: for example <b>Hassan 1234</b> or <b>Pate boat</b>. Tap a person or a vessel to see every record they appear in.</p>`}
 ${q.trim().length>1&&!res.length&&html`<p className="muted" id="gs-none">Nothing matches “${q}”.</p>`}
 ${groups.map(([k,rows])=>{const lim=more[k]?200:8;return html`<div key=${k} className="sgroup"><h3 className="mini-h">${SEARCH_KINDS[k]} (${rows.length})</h3>
  <ul className="sres">${rows.slice(0,lim).map(r=>html`<li key=${r.kind+r.id}><button type="button" className="sritem" onClick=${()=>open(r)}><span className="sr1"><b><${Mark} text=${r.title} q=${q}/></b><small><${Mark} text=${r.sub} q=${q}/></small>${r.why.length>0&&html`<span className="swhy">${r.why.map((w,i)=>html`<span key=${i}>${w[0]}: <${Mark} text=${w[1]} q=${q}/></span>`)}</span>`}</span><span className="sr2">${r.kind==='person'||r.kind==='vessel'?'Show records':'Open'}</span></button></li>`)}</ul>
  ${rows.length>lim&&html`<button type="button" className="btn small" onClick=${()=>setMore(o=>({...o,[k]:true}))}>Show all ${rows.length}</button>`}</div>`;})}
 </div></${Card}></div>`;
};

/* phone: the Search tab of the ranger field app. The query is kept while a result is opened, so Back returns to the same results. */
const _FS={q:'',kind:'all',ex:null,more:false};
const _recent=()=>{try{return JSON.parse(localStorage.getItem('pops.recent')||'[]').slice(0,6);}catch(e){return [];}};
const _saveRecent=q=>{q=(q||'').trim();if(q.length<2)return;try{const a=[q,..._recent().filter(x=>x!==q)].slice(0,6);localStorage.setItem('pops.recent',JSON.stringify(a));}catch(e){}};
const FieldSearch=({t,onPatrol})=>{
 const {patrols,incidents,account}=useApp();
 const [q,setQ0]=useState(_FS.q);const [kind,setKind0]=useState(_FS.kind);const [ex,setEx0]=useState(_FS.ex);const [more,setMore0]=useState(_FS.more);const [rec,setRec]=useState(_recent());
 const setQ=v=>{_FS.q=v;_FS.ex=null;_FS.more=false;setQ0(v);setEx0(null);setMore0(false);};
 const setKind=v=>{_FS.kind=v;_FS.ex=null;_FS.more=false;setKind0(v);setEx0(null);setMore0(false);};
 const setEx=v=>{_FS.ex=v;setEx0(v);};
 const me=account.name;const inputRef=useRef(null);
 const index=useMemo(()=>buildIndex({patrols,incidents,people:[],boats:[],role:'ranger',me}),[patrols,incidents,me]);
 const [wh,setWh0]=useState(_FS.wh||'any');const setWh=v=>{_FS.wh=v;_FS.ex=null;_FS.more=false;setWh0(v);setEx0(null);setMore0(false);};
 const cutIso=(()=>{if(wh==='any')return '';const d=new Date();if(wh==='today')return isoD(d);if(wh==='7')d.setDate(d.getDate()-7);else if(wh==='30')d.setDate(d.getDate()-30);else if(wh==='month')d.setDate(1);return isoD(d);})();
 const all=useMemo(()=>runSearch(index,q,kind).filter(r=>!cutIso||(r.iso&&r.iso>=cutIso)),[index,q,kind,cutIso]);
 const res=more?all:all.slice(0,30);
 const counts=useMemo(()=>{const c={};runSearch(index,q,'all').forEach(r=>{c[r.kind]=(c[r.kind]||0)+1;});return c;},[index,q]);
 const open=(r)=>{_saveRecent(q);setRec(_recent());if(r.kind==='patrol')onPatrol(r.id);else setEx(ex===r.kind+r.id?null:r.kind+r.id);};
 const ref=id=>{const p=patrols.find(x=>x.id===id);return p?{k:'patrol',id,sub:[p.date,p.leader,p.area].filter(Boolean).join(' · '),st:p.status}:{k:'incident',id,sub:(()=>{const i=incidents.find(x=>x.id===id);return i?[i.date,i.cat].filter(Boolean).join(' · '):'';})(),st:t('incT')};};
 const labels={patrol:t('patrolsT'),incident:t('incT'),person:t('peopleT'),vessel:t('vesselsT'),boat:'Boat',place:'Stop'};
 const kinds=[['all',t('all')],['patrol',t('patrolsT')],['incident',t('incT')],['person',t('peopleT')],['vessel',t('vesselsT')],['boat','Boats'],['place','Stops']];
 return html`<div className="fa-pad fa-sr"><h2 className="hi">${t('search')}</h2>
  <div className="fa-searchbar"><div className="fa-search"><${Icon} n="search" s=${18}/><input id="fs-q" ref=${inputRef} type="search" enterKeyHint="search" autoComplete="off" autoCapitalize="off" spellCheck="false" aria-label=${t('search')} placeholder=${t('searchPh')} value=${q} onChange=${e=>setQ(e.target.value)} onKeyDown=${e=>{if(e.key==='Enter'){_saveRecent(q);setRec(_recent());e.target.blur();}}}/>${q&&html`<button type="button" className="fa-clear" aria-label="Clear search" onClick=${()=>{setQ('');if(inputRef.current)inputRef.current.focus();}}>×</button>`}</div>
  <div className="chips fa-chips">${kinds.map(k=>html`<button type="button" key=${k[0]} className=${'fchip '+(kind===k[0]?'on':'')} aria-pressed=${kind===k[0]} onClick=${()=>setKind(k[0])}>${k[1]}${q.trim().length>1?html` <small>${k[0]==='all'?Object.values(counts).reduce((a,b)=>a+b,0):(counts[k[0]]||0)}</small>`:''}</button>`)}</div></div>
  <div className="chips fa-chips" aria-label="When">${[['any','Any time'],['today','Today'],['7','Last 7 days'],['30','Last 30 days'],['month','This month']].map(k=>html`<button type="button" key=${k[0]} className=${'fchip '+(wh===k[0]?'on':'')} aria-pressed=${wh===k[0]} onClick=${()=>setWh(k[0])}>${k[1]}</button>`)}</div>
  ${!q.trim()&&html`<p className="muted small">${t('searchHelp')}</p>${rec.length>0&&html`<h3 className="fa-h">Recent searches</h3><div className="chips fa-chips">${rec.map(x=>html`<button type="button" key=${x} className="fchip" onClick=${()=>setQ(x)}>${x}</button>`)}</div><button type="button" className="btn small" onClick=${()=>{try{localStorage.removeItem('pops.recent');}catch(e){}setRec([]);}}>Clear recent</button>`}`}
  ${q.trim()&&q.trim().replace(/\s/g,'').length<2&&html`<p className="muted small">Type at least 2 letters or digits.</p>`}
  ${q.trim().replace(/\s/g,'').length>1&&!all.length&&html`<p className="muted small">${t('noMatch')}</p>`}
  ${all.length>0&&html`<p className="muted small" aria-live="polite">${all.length} result${all.length===1?'':'s'}</p>`}
  ${res.map(r=>{const key=r.kind+r.id;const isOpen=ex===key;const inc=r.kind==='incident'&&isOpen?incidents.find(i=>i.id===r.id):null;
   return html`<div key=${key} className=${'arow srow'+(isOpen?' open':'')}><button type="button" className="srow-h tap" aria-expanded=${r.kind==='patrol'?null:isOpen} onClick=${()=>open(r)}><span><b><${Mark} text=${r.title} q=${q}/></b><small><${Mark} text=${r.sub} q=${q}/></small>${r.why.map((w,i)=>html`<small key=${i}>${w[0]}: <${Mark} text=${w[1]} q=${q}/></small>`)}</span><${Chip} t=${r.kind==='patrol'?(((patrols.find(p=>p.id===r.id)||{}).status)||'Patrol'):labels[r.kind]||r.kind}/></button>
   ${inc&&html`<span className="sdet"><small>${inc.desc}</small>${(inc.personsList||[]).map((p,i)=>html`<small key=${i}>${t('persons2')}: ${p.name}${p.id?' · ID '+p.id:''}${p.phone?' · '+p.phone:''}</small>`)}${cleanVes(inc.vesselsList).map((v,i)=>html`<small key=${i}>${t('vessels')}: ${v.name}${v.id?' · ID '+v.id:''}</small>`)}${inc.patrol&&patrols.some(p=>p.id===inc.patrol)&&html`<button type="button" className="btn small" onClick=${()=>onPatrol(inc.patrol)}>Open patrol ${inc.patrol}</button>`}</span>`}
   ${isOpen&&r.refs&&html`<span className="sdet"><small>${r.refs.length} record${r.refs.length===1?'':'s'}. Tap one to open it.</small>${r.refs.slice(0,12).map(id=>{const f=ref(id);return html`<button type="button" key=${id} className="arow tap sref" onClick=${()=>{if(f.k==='patrol')onPatrol(id);else{const i=incidents.find(x=>x.id===id);if(i&&i.patrol&&patrols.some(p=>p.id===i.patrol))onPatrol(i.patrol);else setQ(id);}}}><span><b>${id}</b><small>${f.sub}</small></span><${Chip} t=${f.st}/></button>`;})}</span>`}</div>`;})}
  ${!more&&all.length>30&&html`<button type="button" className="btn" onClick=${()=>{_FS.more=true;setMore0(true);}}>Show all ${all.length} results</button>`}</div>`;
};
