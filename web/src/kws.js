/* KWS representative, Fisheries Director and Officer: comments, KWS response on referred incidents, incident PDF, KWS dashboard */
const KWS_STATUS=['Received','Under investigation','Case opened','Referred to court','Closed by KWS'];
const CommentsBox=({coll,rec,setRows})=>{
 const {toast,log,role}=useApp();const [t,setT]=useState('');const [bz,setBz]=useState(false);
 const cm=(rec&&rec.comments)||[];
 const send=async()=>{if(!t.trim()||bz)return;setBz(true);try{const r=await api('POST','/docs/'+coll+'/'+rec.id+'/comment',{text:t});setRows(x=>x.map(q=>q.id===rec.id?{...q,comments:r.comments}:q));setT('');toast('Comment added');}catch(e){toast(e.message||'Could not add the comment');}setBz(false);};
 return html`<div className="cmbox"><h3 className="mini-h">Comments and directives (${cm.length})</h3>
 ${cm.length===0&&html`<p className="muted small">No comments yet.</p>`}
 ${cm.map((c,i)=>html`<div key=${i} className="cm"><b>${c.by}</b> <span className="muted small">${c.role||''} · ${dtLocal(c.at)}</span><div>${c.text}</div></div>`)}
 <div className="cm-new"><textarea id="cm-text" rows="2" placeholder="Write a comment, instruction or question" value=${t} onChange=${e=>setT(e.target.value)}/><${Btn} kind="small primary" id="cm-send" onClick=${send}>Add comment</${Btn}></div></div>`;
};
const KwsPanel=({cur,setIncidents})=>{
 const {role,toast,log,account}=useApp();const k=cur.kwsResp;
 const [f,setF]=useState({status:k?k.status:'Received',caseRef:k?k.caseRef:'',officer:k?k.officer:account.name,note:''});const [bz,setBz]=useState(false);
 const can=role==='kws'||role==='admin';
 const save=async()=>{setBz(true);try{const r=await api('POST','/incidents/'+cur.id+'/kws',f);setIncidents(x=>x.map(q=>q.id===cur.id?{...q,kwsResp:r.kwsResp,stage:r.kwsResp.status==='Closed by KWS'&&q.stage<3?3:q.stage}:q));setF(o=>({...o,note:''}));toast('KWS response saved');log('KWS response: '+f.status,'Events & Incidents',cur.id);}catch(e){toast(e.message||'Could not save');}setBz(false);};
 return html`<div className="kwsp"><h3 className="mini-h">KWS response</h3>
 <${KV} rows=${[['Status',k?html`<${Chip} t=${k.status} tone=${k.status==='Closed by KWS'?'neutral':'info'}/>`:html`<${Chip} t="Waiting for KWS" tone="warn"/>`],['KWS officer',k?k.officer:'—'],['Case or OB number',k&&k.caseRef?k.caseRef:'—'],['Last update',k?dtLocal(k.at)+' by '+k.by:'—'],['Note',k&&k.note?k.note:'—']]}/>
 ${k&&k.history&&k.history.length>1&&html`<details><summary className="small">History (${k.history.length})</summary><ul className="plain">${k.history.slice().reverse().map((h,i)=>html`<li key=${i} className="small">${dtLocal(h.at)} · ${h.by} · ${h.status}${h.note?': '+h.note:''}</li>`)}</ul></details>`}
 ${can&&html`<div className="form kws-f"><${Field} label="Status" id="kw-s"><${Sel} id="kw-s" value=${f.status} onChange=${v=>setF({...f,status:v})} opts=${KWS_STATUS}/></${Field}><${Field} label="Case or OB number" id="kw-c"><${Inp} id="kw-c" value=${f.caseRef} onChange=${v=>setF({...f,caseRef:v})}/></${Field}><${Field} label="KWS officer handling it" id="kw-o"><${Inp} id="kw-o" value=${f.officer} onChange=${v=>setF({...f,officer:v})}/></${Field}><${Field} label="Note (what was done or is needed)" id="kw-n" wide=${true}><textarea id="kw-n" rows="2" value=${f.note} onChange=${e=>setF({...f,note:e.target.value})}/></${Field}><${Btn} kind="primary" id="kw-save" onClick=${save}>${bz?'Saving...':'Save KWS response'}</${Btn}></div>`}</div>`;
};
const IncExtras=({cur})=>{
 const {role,settings,patrols,incidents,setIncidents,toast,log}=useApp();
 const pat=patrols.find(p=>p.id===cur.patrol);
 return html`<div className="incx">
 <div className="btnrow"><${Btn} kind="small" id="i-pdf" icon="eye" onClick=${()=>saveIncidentPdf(cur,pat,incidents,piiOk(role,settings)||role==='kws',toast,log)}>Preview and PDF</${Btn}>${pat&&html`<span className="muted small">Includes patrol ${pat.id} in full.</span>`}</div>
 ${cur.ref==='KWS'&&html`<${KwsPanel} key=${cur.id+(cur.kwsResp?cur.kwsResp.at:'')} cur=${cur} setIncidents=${setIncidents}/>`}
 <${CommentsBox} coll="incidents" rec=${cur} setRows=${setIncidents}/></div>`;
};
const DashKws=()=>{
 const {incidents,patrols,openAt,account}=useApp();
 const list=newest(incidents.filter(i=>i.ref==='KWS'));const wait=list.filter(i=>!i.kwsResp);const act=list.filter(i=>i.kwsResp&&i.kwsResp.status!=='Closed by KWS');const done=list.filter(i=>i.kwsResp&&i.kwsResp.status==='Closed by KWS');
 return html`<div><${PageHead} title="KWS dashboard" sub=${'Welcome, '+account.name+'. Incidents referred to KWS and the patrols they came from.'}/>
 <div className="kpis"><${Kpi} label="Referred to KWS" value=${String(list.length)}/><${Kpi} label="Waiting for your response" value=${String(wait.length)} tone=${wait.length?'warn':undefined} onClick=${()=>openAt('incidents')}/><${Kpi} label="In progress" value=${String(act.length)}/><${Kpi} label="Closed by KWS" value=${String(done.length)}/><${Kpi} label="Patrols involved" value=${String(patrols.length)} onClick=${()=>openAt('live-map')}/></div>
 <${Card} title="Waiting for a KWS response" sub="Open one to record the status, case or OB number and notes."><${Table} empty="Nothing is waiting for KWS." onRow=${r=>openAt('incidents',r.id)} cols=${[{h:'Reference',k:'id',cls:'mono'},{h:'Date',k:'date',cls:'nw',r:r=>r.date+(r.time?', '+r.time:'')},{h:'Category',k:'cat'},{h:'Reported by',k:'ranger'}]} rows=${wait}/></${Card}>
 <${Card} title="All incidents referred to KWS"><${Table} empty="No incidents have been referred to KWS yet." onRow=${r=>openAt('incidents',r.id)} cols=${[{h:'Reference',k:'id',cls:'mono'},{h:'Date',k:'date',cls:'nw'},{h:'Category',k:'cat'},{h:'KWS status',k:'kwsResp',r:r=>r.kwsResp?r.kwsResp.status:'Waiting'},{h:'Case or OB no.',k:'x',r:r=>(r.kwsResp&&r.kwsResp.caseRef)||'—'}]} rows=${list}/></${Card}></div>`;
};
