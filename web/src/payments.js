/* ============ Payments & Receipts, and the public Website module ============ */
const PAYSTAT={success:['Paid','good'],pending:['Waiting for PIN','warn'],initialized:['Starting','warn'],failed:['Failed','crit'],reversed:['Refunded','crit'],mismatch:['Needs review','crit']};
const payDT=iso=>{if(!iso)return '';const d=new Date(iso);if(isNaN(d))return '';return d.toLocaleString('en-GB',{timeZone:'Africa/Nairobi',day:'2-digit',month:'short',year:'numeric',hour:'2-digit',minute:'2-digit',hour12:false});};
const payAmt=(a,c)=>(c||'KES')+' '+(+a).toLocaleString('en-US',{minimumFractionDigits:0,maximumFractionDigits:2});
const PAYCC=[['Kenya','254'],['Uganda','256'],['Tanzania','255'],['Rwanda','250'],['Burundi','257'],['Ethiopia','251'],['Somalia','252'],['South Sudan','211'],['Zambia','260'],['South Africa','27'],['Nigeria','234'],['United Kingdom','44'],['Ireland','353'],['USA / Canada','1'],['Germany','49'],['France','33'],['Italy','39'],['Spain','34'],['Netherlands','31'],['Switzerland','41'],['Sweden','46'],['UAE','971'],['India','91'],['China','86'],['Australia','61']];
const PAYSITE=()=>{const h=location.hostname;return location.origin.replace(/\/\/portal\./,'//');};
const payBlob=async(ref)=>{const r=await fetch('/api/payments/'+encodeURIComponent(ref)+'/pdf',{headers:{authorization:'Bearer '+tokGet()}});if(!r.ok)throw new Error('The receipt PDF is not available yet');return URL.createObjectURL(await r.blob());};
const payOpenPdf=async(p)=>{try{const u=await payBlob(p.reference);openPreview({url:u,name:'Receipt '+p.receipt_no,mime:'application/pdf'});}catch(e){toast(e.message);}};
const payPrint=async(p)=>{try{const u=await payBlob(p.reference);const w=window.open(u,'_blank');if(!w)toast('Allow pop-ups to print, or use Preview and print from there');else w.addEventListener('load',()=>{try{w.print();}catch(e){}});}catch(e){toast(e.message);}};
const payShareText=(p,r)=>'Patte Conservation receipt '+p.receipt_no+' — '+payAmt(p.amount,p.currency)+'. View or download: '+((r&&r.receipt_url)||(PAYSITE()+'/receipt/?reference='+p.reference));

/* send a receipt: WhatsApp to any country, email (server or the device mail app), copy link */
const PaySend=({p,r,onSent})=>{
 const [cc,setCc]=useState('254');const [num,setNum]=useState(p.phone&&/^254/.test(p.phone)?p.phone.slice(3):'');const [em,setEm]=useState(p.email||'');const [busy,setBusy]=useState(false);
 const txt=payShareText(p,r);
 const wa=()=>{let n=num.replace(/[^\d]/g,'').replace(/^0+/,'');let c=cc;if(num.trim().startsWith('+')){c='';}if(n.length<6){toast('Enter the WhatsApp number');return;}window.open('https://wa.me/'+c+n+'?text='+encodeURIComponent(txt),'_blank','noopener');};
 const mailto=()=>{location.href='mailto:'+encodeURIComponent(em)+'?subject='+encodeURIComponent('Patte Conservation receipt '+p.receipt_no)+'&body='+encodeURIComponent(txt);};
 const send=async()=>{setBusy(true);try{await api('POST','/payments/'+p.reference+'/send',{to:em});toast('Receipt emailed to '+em);onSent&&onSent();}catch(e){toast(e.message+' You can use “Open in email app”.');}setBusy(false);};
 return html`<div className="paysend"><h4>Send the receipt</h4>
  <div className="grid2"><${Field} label="WhatsApp number (any country)" id="ps-n"><div style=${{display:'flex',gap:6}}><select aria-label="Country code" value=${cc} onChange=${e=>setCc(e.target.value)} style=${{maxWidth:'48%'}}>${PAYCC.map(c=>html`<option key=${c[1]+c[0]} value=${c[1]}>${c[0]} +${c[1]}</option>`)}</select><input id="ps-n" type="tel" inputMode="tel" value=${num} placeholder="712 345 678" onChange=${e=>setNum(e.target.value)}/></div></${Field}>
  <${Field} label="Email" id="ps-e"><${Inp} id="ps-e" type="email" value=${em} onChange=${setEm} placeholder="name@example.com"/></${Field}></div>
  <div className="btnrow"><${Btn} kind="primary" onClick=${wa}>Send on WhatsApp</${Btn}><${Btn} onClick=${send} disabled=${busy||!em}>${busy?'Sending…':'Email receipt (PDF)'}</${Btn}><${Btn} onClick=${mailto} disabled=${!em}>Open in email app</${Btn}><${Btn} onClick=${()=>{navigator.clipboard&&navigator.clipboard.writeText(txt).then(()=>toast('Message copied'),()=>{});}}>Copy message</${Btn}></div></div>`;
};

/* one payment: receipt details and the actions staff need */
const PayDrawer=({ref,onClose,onChanged,canBook})=>{
 const {role,toast}=useApp();const [d,setD]=useState(null);const [err,setErr]=useState('');const [note,setNote]=useState('');
 const load=useCallback(async()=>{try{setD(await api('GET','/payments/'+encodeURIComponent(ref)));}catch(e){setErr(e.message);}},[ref]);
 useEffect(()=>{setD(null);setErr('');if(ref)load();},[ref]);
 useEffect(()=>{if(!d||d.payment.status!=='pending'&&d.payment.status!=='initialized')return;const t=setInterval(load,4000);return()=>clearInterval(t);},[d&&d.payment.status]);
 const p=d&&d.payment,r=d&&d.receipt;
 const confirm=async()=>{try{const o=await api('POST','/payments/'+p.reference+'/verify-visit',{note});toast(o.already?'Already confirmed':'Receipt confirmed');await load();onChanged&&onChanged();}catch(e){toast(e.message);}};
 const recon=async()=>{try{const o=await api('POST','/payments/'+p.reference+'/reconcile',{});toast(o.already?'Already in the ledger':'Sent to the ledger for Board approval');await load();onChanged&&onChanged();}catch(e){toast(e.message);}};
 const body=!ref?null:err?html`<${Notice} tone="warn" title="Could not open">${err}</${Notice}>`:!d?html`<p className="muted">Loading…</p>`:html`<div>
  <div className="btnrow"><${Chip} t=${(PAYSTAT[p.status]||[p.status,'neutral'])[0]} tone=${(PAYSTAT[p.status]||[0,'neutral'])[1]}/> ${p.origin==='staff'&&html`<${Chip} t="Recorded by staff" tone="info"/>`}${p.visit_ok_at&&html`<${Chip} t="Confirmed by team" tone="good"/>`}${p.fin_ref&&html`<${Chip} t=${'In ledger '+p.fin_ref} tone="neutral"/>`}</div>
  <h3 style=${{margin:'10px 0 2px'}}>${payAmt(p.amount,p.currency)}</h3>
  ${p.original&&html`<p className="muted small">Donor chose ${payAmt(p.original.amount,p.original.currency)} at ${(+p.original.rate).toFixed(2)} KES per ${p.original.currency}</p>`}
  <${KV} rows=${[['Receipt',p.receipt_no||'Not issued yet'],['Paid by',p.payer_name||'—'],['Phone',p.phone||'—'],['Email',p.email||'—'],['Method',p.method_label+(p.instrument?' · '+p.instrument:'')],['Type',p.source==='fees'?'Conservation fees':'Donation'],...(p.source==='fees'?[['Boat',p.vessel||'—'],['Visit date',p.visit_date||'—'],['Categories',(p.items||[]).map(i=>i.group+' '+i.label+' ×'+i.qty).join('; ')]]:[['Purpose',p.purpose||'Donation']]),['Paid on',payDT(p.paid_at)||'—'],['Started',payDT(p.created_at)],...(p.entered_by?[['Entered by',p.entered_by]]:[]),...(p.visit_ok_at?[['Confirmed',payDT(p.visit_ok_at)+' · '+p.visit_ok_name+(p.visit_note?' · '+p.visit_note:'')]]:[]),['Reference',p.reference]]}/>
  ${p.status==='success'&&html`<div>
   <div className="btnrow"><${Btn} kind="primary" icon="eye" onClick=${()=>payOpenPdf(p)}>Preview PDF</${Btn}><${Btn} onClick=${()=>payPrint(p)}>Print</${Btn}><${Btn} onClick=${()=>window.open(PAYSITE()+'/receipt/?reference='+p.reference,'_blank')}>Public receipt page</${Btn}></div>
   ${!p.visit_ok_at&&p.source==='fees'&&html`<div className="card" style=${{marginTop:12}}><h4>Confirm this receipt</h4><p className="muted small">Check the boat and visitors against the receipt, then confirm so it cannot be used twice.</p><${Field} label="Note (optional)" id="pv-n"><${Inp} id="pv-n" value=${note} onChange=${setNote} placeholder="e.g. 4 visitors checked at the jetty"/></${Field}><${Btn} kind="primary" onClick=${confirm}>Confirm receipt and let them proceed</${Btn}></div>`}
   ${!p.visit_ok_at&&p.source!=='fees'&&html`<div className="btnrow"><${Btn} onClick=${confirm}>Mark receipt as verified</${Btn}></div>`}
   ${canBook&&!p.fin_ref&&html`<div className="btnrow"><${Btn} kind="primary" onClick=${recon}>Send to ledger (for Board approval)</${Btn}></div>`}
   <${PaySend} p=${p} r=${r}/></div>`}
  ${p.status==='pending'&&html`<${Notice} tone="info" title="Waiting for the customer">They should see an M-Pesa prompt and enter their PIN. This screen updates by itself.</${Notice}>`}
  ${p.failure_note&&html`<${Notice} tone="warn" title="Note">${p.failure_note}</${Notice}>`}</div>`;
 return html`<${Drawer} open=${!!ref} onClose=${onClose} title=${p&&p.receipt_no?'Receipt '+p.receipt_no:'Payment'} sub=${p?payAmt(p.amount,p.currency):''} wide=${true}>${body}</${Drawer}>`;
};

/* take a payment: M-Pesa prompt to the customer's phone, or record cash / bank */
const PayTake=({onDone,canBook})=>{
 const {toast,projects}=useApp();const [cfg,setCfg]=useState(null);
 const [mode,setMode]=useState('stk');const [src,setSrc]=useState('fees');
 const [f,setF]=useState({name:'',phone:'',email:'',boat:'',visit:isoToday(),cur:'KES',amount:'',desc:'',ref:'',method:'cash',project:''});
 const [qty,setQty]=useState({});const [busy,setBusy]=useState(false);const [cur,setCur]=useState(null);const [res,setRes]=useState(null);
 useEffect(()=>{api('GET','/payments/catalog').then(setCfg).catch(e=>toast(e.message));},[]);
 const set=k=>v=>setF(o=>({...o,[k]:v}));
 const cats=cfg?Object.entries(cfg.catalog):[];const rate=cfg?cfg.rates.USD:130;
 const feeTotal=cats.reduce((a,[id,c])=>a+(+qty[id]||0)*(c.currency==='USD'?Math.round(c.price*rate):c.price),0);
 const donKes=cfg?(f.cur==='KES'?Math.round(+f.amount||0):Math.round((+f.amount||0)*cfg.rates[f.cur])):0;
 const total=src==='fees'?feeTotal:donKes;
 useEffect(()=>{if(!cur||res&&res.status!=='pending')return;const t=setInterval(async()=>{try{const o=await api('GET','/payments/'+cur);setRes(o.payment);if(o.payment.status!=='pending'&&o.payment.status!=='initialized'){clearInterval(t);onDone&&onDone();}}catch(e){}},3500);return()=>clearInterval(t);},[cur,res&&res.status]);
 const submit=async()=>{
  if(!f.name.trim()){toast('Enter the payer’s name');return;}
  const body={source:src,payerName:f.name.trim(),phone:f.phone,email:f.email,projectId:f.project||null};
  if(src==='fees'){const c=cats.filter(([id])=>+qty[id]>0).map(([id])=>({id,quantity:+qty[id]}));if(!c.length){toast('Choose at least one category');return;}if(!f.boat.trim()){toast('Enter the boat or vessel name');return;}Object.assign(body,{categories:JSON.stringify(c),boatName:f.boat,visitDate:f.visit});}
  else{if(!(+f.amount>0)){toast('Enter the amount');return;}Object.assign(body,{amount:+f.amount,currency:f.cur,description:f.desc||'Donation to Patte Conservation'});}
  setBusy(true);
  try{
   if(mode==='stk'){if(!f.phone.trim()){toast('Enter the M-Pesa number');setBusy(false);return;}const o=await api('POST','/payments/stk',body);setCur(o.reference);setRes({status:'pending',reference:o.reference,display:o.display_text});}
   else{const o=await api('POST','/payments/manual',{...body,method:f.method,paymentRef:f.ref});setCur(o.payment.reference);setRes(o.payment);toast('Payment recorded. Receipt '+o.payment.receipt_no);onDone&&onDone();}
  }catch(e){toast(e.message);}
  setBusy(false);
 };
 const reset=()=>{setCur(null);setRes(null);setQty({});setF(o=>({...o,name:'',phone:'',email:'',amount:'',boat:'',desc:'',ref:''}));};
 if(!cfg)return html`<p className="muted">Loading prices…</p>`;
 if(cur&&res)return html`<div><${Card} title=${res.status==='success'?'Payment received':res.status==='pending'?'Waiting for the customer':'Payment did not go through'}>
   ${res.status==='pending'&&html`<${Notice} tone="info" title="M-Pesa request sent">${res.display||'The customer should see an M-Pesa prompt and enter their PIN.'} This page updates by itself.</${Notice}>`}
   ${res.status==='success'&&html`<p><b>${payAmt(res.amount,res.currency)}</b> received. Receipt <b>${res.receipt_no}</b>.</p>`}
   ${['failed','reversed','mismatch'].includes(res.status)&&html`<${Notice} tone="warn" title="Not completed">${res.failure_note||'The customer cancelled, the PIN was wrong or there was not enough balance.'}</${Notice}>`}
   <div className="btnrow">${res.status==='success'&&html`<${Btn} kind="primary" onClick=${()=>payOpenPdf(res)}>Preview PDF receipt</${Btn}>`}<${Btn} onClick=${reset}>New payment</${Btn}></div>
   ${res.status==='success'&&html`<${PaySend} p=${res}/>`}</${Card}></div>`;
 return html`<div className="grid2"><${Card} title=${mode==='stk'?'Send an M-Pesa request':'Record cash or bank payment'} sub=${mode==='stk'?'The customer gets a prompt on their phone and enters their PIN. No need to use the website form.':'For money already received. A numbered receipt is issued.'}>
  ${canBook&&html`<${Tabs} value=${mode} onChange=${setMode} tabs=${[['stk','M-Pesa request'],['manual','Cash / bank / till']]}/>`}
  <${Tabs} value=${src} onChange=${setSrc} tabs=${[['fees','Conservation fees'],['donate','Donation or other']]}/>
  <div className="form">
   <${Field} label="Payer name" id="pt-n"><${Inp} id="pt-n" value=${f.name} onChange=${set('name')}/></${Field}>
   <${Field} label=${mode==='stk'?'M-Pesa phone (07… or 254…)':'Phone (optional)'} id="pt-p"><${Inp} id="pt-p" type="tel" value=${f.phone} onChange=${set('phone')} placeholder="0712 345 678"/></${Field}>
   <${Field} label="Email (receipt copy, optional)" id="pt-e"><${Inp} id="pt-e" type="email" value=${f.email} onChange=${set('email')}/></${Field}>
   ${mode==='manual'&&html`<${Field} label="Received as" id="pt-m"><${Sel} id="pt-m" value=${f.method} onChange=${set('method')} opts=${[['cash','Cash'],['bank','Bank transfer'],['mpesa-manual','M-Pesa till / paybill']]}/></${Field}><${Field} label="Bank / M-Pesa reference (optional)" id="pt-r"><${Inp} id="pt-r" value=${f.ref} onChange=${set('ref')}/></${Field}>`}
   ${src==='fees'?html`<${Field} label="Boat / vessel" id="pt-b"><${Inp} id="pt-b" value=${f.boat} onChange=${set('boat')}/></${Field}><${Field} label="Visit date" id="pt-d"><${Inp} id="pt-d" type="date" value=${f.visit} onChange=${set('visit')}/></${Field}>`
    :html`<${Field} label="Currency" id="pt-c"><${Sel} id="pt-c" value=${f.cur} onChange=${set('cur')} opts=${Object.keys(cfg.currencies)}/></${Field}><${Field} label=${'Amount ('+f.cur+')'} id="pt-a"><${Inp} id="pt-a" type="number" value=${f.amount} onChange=${set('amount')}/></${Field}><${Field} label="Purpose" id="pt-pp" wide=${true}><${Inp} id="pt-pp" value=${f.desc} onChange=${set('desc')} placeholder="Donation to Patte Conservation"/></${Field}>
    ${(projects||[]).length>0&&html`<${Field} label="For project (optional)" id="pt-pr" wide=${true}><${Sel} id="pt-pr" value=${f.project} onChange=${set('project')} opts=${[['','General fund'],...(projects||[]).map(x=>[x.id,x.name])]}/></${Field}>`}`}
  </div>
  ${src==='fees'&&html`<div className="tscroll"><table className="tbl"><thead><tr><th>Category</th><th>Price</th><th style=${{width:90}}>Qty</th></tr></thead><tbody>${cats.map(([id,c])=>html`<tr key=${id}><td>${c.label}<small className="muted"> · ${c.group}</small></td><td>${c.currency} ${c.price.toLocaleString('en-US')}</td><td><input aria-label=${'Quantity '+c.label} type="number" min="0" max="100" value=${qty[id]||''} onChange=${e=>setQty(o=>({...o,[id]:e.target.value}))} style=${{width:70}}/></td></tr>`)}</tbody></table></div>`}
  <p style=${{margin:'12px 0 4px',fontSize:18}}><b>Total ${KES(total)}</b>${src==='donate'&&f.cur!=='KES'&&html`<small className="muted"> · ${f.cur} ${f.amount||0} at ${cfg.rates[f.cur]} KES</small>`}${src==='fees'&&feeTotal>0&&html`<small className="muted"> · USD prices at ${rate} KES</small>`}</p>
  <div className="btnrow"><${Btn} kind="primary" disabled=${busy||total<(src==='fees'?1:100)} onClick=${submit}>${busy?'Please wait…':mode==='stk'?'Send M-Pesa request':'Record payment and issue receipt'}</${Btn}></div></${Card}>
  <${Card} title="How this works"><ul className="plain"><li>The amount is worked out by the server from the price list, not from this screen.</li><li>The payment appears in the website ledger and Online payments list at once, and can be sent to the ledger for Board approval.</li><li>After payment you can preview, print, WhatsApp (any country) or email the receipt.</li></ul></${Card}></div>`;
};

/* verify a receipt (QR link, receipt number or code) and let the visitor proceed */
const PayVerify=({onChanged,gate})=>{
 const [q,setQ]=useState('');const [rows,setRows]=useState(null);const [busy,setBusy]=useState(false);const [open,setOpen]=useState(null);const [note,setNote]=useState('');
 const find=async()=>{if(!q.trim())return;setBusy(true);try{const o=await api('GET','/payments/lookup?q='+encodeURIComponent(q.trim()));setRows(o.matches);}catch(e){toast(e.message);}setBusy(false);};
 const ok=async p=>{try{const o=await api('POST','/payments/'+p.reference+'/verify-visit',{note});toast(o.already?'This receipt was already confirmed':'Confirmed. They may proceed.');setNote('');await find();onChanged&&onChanged();}catch(e){toast(e.message);}};
 return html`<div><${Card} title="Verify a receipt" sub="Paste the link from the QR code, or type the receipt number (PC-2026-000123) or the visitor’s name.">
  <div style=${{display:'flex',gap:8,flexWrap:'wrap'}}><input aria-label="Receipt number, link or name" style=${{flex:'1 1 240px'}} value=${q} onChange=${e=>setQ(e.target.value)} onKeyDown=${e=>e.key==='Enter'&&find()} placeholder="PC-2026-000123 or https://…/verify/?no=…"/><${Btn} kind="primary" onClick=${find} disabled=${busy}>Check</${Btn}></div>
  ${rows&&!rows.length&&html`<${Notice} tone="warn" title="No valid receipt found">Check the number or code. Do not let the visitor proceed until it is confirmed or they pay.</${Notice}>`}
  ${(rows||[]).map(p=>html`<div key=${p.reference} className="card" style=${{marginTop:12,borderLeft:'4px solid '+(p.status==='success'?(p.visit_ok_at?'#b7791f':'#15803d'):'#b3261e')}}>
   <div className="btnrow"><${Chip} t=${p.status==='success'?(p.visit_ok_at?'Already confirmed':'Valid and paid'):(PAYSTAT[p.status]||[p.status])[0]} tone=${p.status==='success'?(p.visit_ok_at?'warn':'good'):'crit'}/></div>
   <h3 style=${{margin:'8px 0 2px'}}>${p.receipt_no||'No receipt'} · ${payAmt(p.amount,p.currency)}</h3>
   <${KV} rows=${[['Paid by',p.payer_name||'—'],['Boat',p.vessel||'—'],['Visit date',p.visit_date||'—'],['Visitors',(p.items||[]).map(i=>i.group+' '+i.label+' ×'+i.qty).join('; ')||p.purpose||'—'],['Paid',payDT(p.paid_at)],...(p.visit_ok_at?[['Confirmed',payDT(p.visit_ok_at)+' by '+p.visit_ok_name]]:[])]}/>
   ${p.status==='success'&&!p.visit_ok_at&&html`<${Field} label="Note (optional)" id=${'vn'+p.reference}><${Inp} id=${'vn'+p.reference} value=${note} onChange=${setNote} placeholder="e.g. 3 adults, 1 child checked"/></${Field}><div className="btnrow"><${Btn} kind="primary" onClick=${()=>ok(p)}>Confirm and let them proceed</${Btn}>${!gate&&html`<${Btn} onClick=${()=>setOpen(p.reference)}>Open full record</${Btn}>`}</div>`}
   ${p.status==='success'&&p.visit_ok_at&&html`<${Notice} tone="warn" title="Check before admitting">This receipt was already used on ${payDT(p.visit_ok_at)}. Ask for a new receipt if this is a different visit.</${Notice}>`}</div>`)}</${Card}>
  ${open&&html`<${PayDrawer} ref=${open} onClose=${()=>setOpen(null)} onChanged=${onChanged} canBook=${false}/>`}</div>`;
};

/* finance history and reports built from every online and staff-recorded payment */
const PayReports=({canBook})=>{
 const [from,setFrom]=useState(isoToday().slice(0,8)+'01');const [to,setTo]=useState(isoToday());const [rep,setRep]=useState(null);const [open,setOpen]=useState(null);
 const load=useCallback(async()=>{try{setRep(await api('GET','/payments/report?from='+from+'&to='+to));}catch(e){toast(e.message);}},[from,to]);
 useEffect(()=>{load();},[from,to]);
 const csv=()=>{fetch('/api/payments/export?from='+from+'&to='+to,{headers:{authorization:'Bearer '+tokGet()}}).then(r=>r.blob()).then(b=>{const a=document.createElement('a');a.href=URL.createObjectURL(b);a.download='patte-payments-'+from+'-to-'+to+'.csv';document.body.appendChild(a);a.click();a.remove();});};
 const rows=(rep?rep.rows:[]);
 const rowsFor=o=>Object.entries(o||{}).sort().map(([k,v])=>[k,v.count,KES(v.total)]);
 return html`<div><${Card} title="Finance history and reports" sub="Every paid receipt from the website and from staff, in one list."
  right=${html`<span className="btnrow"><${Btn} icon="download" onClick=${csv}>Download CSV</${Btn}></span>`}>
  <div className="form"><${Field} label="From" id="pr-f"><${Inp} id="pr-f" type="date" value=${from} onChange=${setFrom}/></${Field}><${Field} label="To" id="pr-t"><${Inp} id="pr-t" type="date" value=${to} onChange=${setTo}/></${Field}></div>
  ${rep&&html`<div className="kpis"><${Kpi} label="Collected" value=${KES(rep.total)} note=${rep.count+' receipts'}/><${Kpi} label="Not yet in ledger" value=${rep.unreconciled} tone=${rep.unreconciled?'warn':''}/><${Kpi} label="Visits not confirmed" value=${rep.unverified_visits}/><${Kpi} label="Waiting / needs review" value=${rep.pending+' / '+rep.review} tone=${rep.review?'crit':''}/></div>
  <div className="grid3"><div><h4>By month</h4><${Table} cols=${[{h:'Month',k:0},{h:'Receipts',k:1},{h:'Total',k:2}]} rows=${rowsFor(rep.by_month)}/></div><div><h4>By type</h4><${Table} cols=${[{h:'Type',r:r=>r[0]==='fees'?'Conservation fees':'Donations'},{h:'Receipts',k:1},{h:'Total',k:2}]} rows=${rowsFor(rep.by_source)}/></div><div><h4>By method</h4><${Table} cols=${[{h:'Method',k:0},{h:'Receipts',k:1},{h:'Total',k:2}]} rows=${rowsFor(rep.by_method)}/></div></div>`}</${Card}>
  <${Card} title="Receipts in this period"><${Table} exp="Patte receipts" find=${true} onRow=${p=>setOpen(p.reference)} rows=${rows} cols=${[{h:'Receipt',k:'receipt_no'},{h:'Paid',r:p=>payDT(p.paid_at)},{h:'Payer',k:'payer_name'},{h:'Type',r:p=>p.source==='fees'?'Fees':'Donation'},{h:'Method',k:'method_label'},{h:'Amount',r:p=>KES(p.amount)},{h:'Ledger',r:p=>p.fin_ref||'—'}]} empty="No paid receipts in this period."/></${Card}>
  <${PayDrawer} ref=${open} onClose=${()=>setOpen(null)} onChanged=${load} canBook=${canBook}/></div>`;
};

const Payments=()=>{
 const {role}=useApp();const canBook=role==='admin'||role==='tourfin';const canTake=canBook;
 const [tab,setTab]=useState('list');const [rows,setRows]=useState([]);const [q,setQ]=useState('');const [st,setSt]=useState('all');const [src,setSrc]=useState('');const [open,setOpen]=useState(null);const [busy,setBusy]=useState(false);
 const load=useCallback(async()=>{setBusy(true);try{const o=await api('GET','/payments?status='+st+(src?'&source='+src:'')+(q?'&q='+encodeURIComponent(q):''));setRows(o.payments);}catch(e){toast(e.message);}setBusy(false);},[st,src,q]);
 useEffect(()=>{const t=setTimeout(load,q?350:0);return()=>clearTimeout(t);},[st,src,q]);
 useEffect(()=>{if(tab!=='list')return;const t=setInterval(load,20000);return()=>clearInterval(t);},[tab,st,src,q]);
 const paid=rows.filter(r=>r.status==='success');const review=rows.filter(r=>r.status==='mismatch').length;
 const tabs=[['list','Online payments'],...(canTake?[['take','Take a payment']]:[]),['verify','Verify a receipt'],['rep','Finance history & reports']];
 return html`<div><${PageHead} title="Payments & Receipts" sub="Website payments, M-Pesa requests and receipts. The same records feed the Ledger and Reports."/>
  ${review>0&&html`<${Notice} tone="warn" title=${review+' payment'+(review>1?'s':'')+' need review'}>The amount Paystack received did not match what was started. Check with Paystack before issuing a receipt.</${Notice}>`}
  <${Tabs} value=${tab} onChange=${setTab} tabs=${tabs}/>
  ${tab==='list'&&html`<${Card} title="Online payments" sub=${paid.length+' paid · '+KES(paid.reduce((a,r)=>a+r.amount,0))+' shown'} right=${html`<${Btn} onClick=${load} disabled=${busy}>${busy?'Refreshing…':'Refresh'}</${Btn}>`}>
    <div className="form"><${Field} label="Search" id="pl-q"><${Inp} id="pl-q" value=${q} onChange=${setQ} placeholder="Name, phone, receipt, email"/></${Field}><${Field} label="Status" id="pl-s"><${Sel} id="pl-s" value=${st} onChange=${setSt} opts=${[['all','All'],['success','Paid'],['pending','Waiting'],['failed','Failed'],['mismatch','Needs review'],['reversed','Refunded']]}/></${Field}><${Field} label="Type" id="pl-t"><${Sel} id="pl-t" value=${src} onChange=${setSrc} opts=${[['','All'],['fees','Conservation fees'],['donate','Donations']]}/></${Field}></div>
    <${Table} onRow=${p=>setOpen(p.reference)} rows=${rows} size=${25} cols=${[{h:'When',r:p=>payDT(p.paid_at||p.created_at)},{h:'Receipt',r:p=>p.receipt_no||'—'},{h:'Payer',k:'payer_name'},{h:'Type',r:p=>p.source==='fees'?'Fees · '+(p.vessel||''):'Donation'},{h:'Method',r:p=>p.method_label+(p.origin==='staff'?' (staff)':'')},{h:'Amount',r:p=>html`<b>${KES(p.amount)}</b>${p.original?html`<small className="muted"> ${p.original.currency} ${p.original.amount}</small>`:''}`},{h:'Status',r:p=>html`<${Chip} t=${(PAYSTAT[p.status]||[p.status])[0]} tone=${(PAYSTAT[p.status]||[0,'neutral'])[1]}/>`},{h:'Visit',r:p=>p.source==='fees'&&p.status==='success'?(p.visit_ok_at?'Confirmed':'Not yet'):'—'},{h:'Ledger',r:p=>p.fin_ref?'Yes':p.status==='success'?'No':''}]} empty="No payments yet."/></${Card}>`}
  ${tab==='take'&&html`<${PayTake} canBook=${canBook} onDone=${load}/>`}
  ${tab==='verify'&&html`<${PayVerify} onChanged=${load}/>`}
  ${tab==='rep'&&html`<${PayReports} canBook=${canBook}/>`}
  <${PayDrawer} ref=${open} onClose=${()=>setOpen(null)} onChanged=${load} canBook=${canBook}/></div>`;
};

/* ranger / field phone: today's visitors, verify a receipt, send an M-Pesa request */
const FieldPay=()=>{
 const [tab,setTab]=useState('v');const [rows,setRows]=useState([]);
 const load=useCallback(async()=>{try{const o=await api('GET','/payments');setRows(o.payments||[]);}catch(e){}},[]);useEffect(()=>{load();},[]);
 const t=isoToday();
 return html`<div className="fa-pad"><h2 className="hi">Visitors & payments</h2>
  <${Tabs} value=${tab} onChange=${setTab} tabs=${[['v','Verify'],['today','Today ('+rows.filter(r=>r.visit_date===t).length+')'],['stk','M-Pesa request']]}/>
  ${tab==='v'&&html`<${PayVerify} gate=${true} onChanged=${load}/>`}
  ${tab==='today'&&html`<${Card} title="Paid visits for today and tomorrow"><${Table} rows=${rows} cols=${[{h:'Date',k:'visit_date'},{h:'Boat',k:'vessel'},{h:'Receipt',k:'receipt_no'},{h:'Visitors',r:p=>(p.items||[]).reduce((a,i)=>a+i.qty,0)},{h:'Status',r:p=>p.visit_ok_at?'Confirmed':'Waiting'}]} empty="No paid visits for today yet."/></${Card}>`}
  ${tab==='stk'&&html`<${PayTake} canBook=${false} onDone=${load}/>`}</div>`;
};

/* ============ Website (admin): blog, testimonials, feedback, projects on the site, settings ============ */
const BLOGBLANK={title:'',excerpt:'',body:'',image:'',tags:'',author:'',status:'draft'};
const BlogEditor=({post,onClose,onSaved})=>{
 const [f,setF]=useState(post||BLOGBLANK);const [busy,setBusy]=useState(false);const [up,setUp]=useState(false);
 const set=k=>v=>setF(o=>({...o,[k]:v}));
 const pick=async e=>{const file=e.target.files&&e.target.files[0];if(!file)return;setUp(true);try{const r=await uploadFile(file);set('image')(r.url);}catch(x){toast(x.message);}setUp(false);};
 const save=async status=>{if(!f.title.trim()){toast('Add a title');return;}setBusy(true);try{const b={...f,status};const o=f.id?await api('PUT','/web/blog/'+f.id,b):await api('POST','/web/blog',b);toast(status==='published'?'Published on the website':'Saved as draft');onSaved(o.post);}catch(e){toast(e.message);}setBusy(false);};
 return html`<${Drawer} open=${true} onClose=${onClose} wide=${true} title=${f.id?'Edit post':'New post'} sub="Published posts appear on the public website blog"
  foot=${html`<span className="btnrow"><${Btn} onClick=${()=>save('draft')} disabled=${busy}>Save draft</${Btn}><${Btn} kind="primary" onClick=${()=>save('published')} disabled=${busy}>${f.status==='published'?'Update on website':'Publish to website'}</${Btn}></span>`}>
  <${Field} label="Title" id="bl-t" wide=${true}><${Inp} id="bl-t" value=${f.title} onChange=${set('title')}/></${Field}>
  <${Field} label="Short summary (shown in the list)" id="bl-e" wide=${true}><${Inp} id="bl-e" value=${f.excerpt} onChange=${set('excerpt')}/></${Field}>
  <${Field} label="Story" id="bl-b" wide=${true}><textarea id="bl-b" rows="12" value=${f.body} onChange=${e=>set('body')(e.target.value)} placeholder=${'Write in plain paragraphs. Leave a blank line between paragraphs.\n## Heading\n- bullet point\n**bold**'}/></${Field}>
  <div className="form"><${Field} label="Author" id="bl-a"><${Inp} id="bl-a" value=${f.author} onChange=${set('author')} placeholder="Your name"/></${Field}><${Field} label="Tags (comma separated)" id="bl-g"><${Inp} id="bl-g" value=${f.tags} onChange=${set('tags')} placeholder="Coral, Patrols"/></${Field}></div>
  <${Field} label="Cover photo" id="bl-i" wide=${true}>${f.image&&html`<img src=${f.image} alt="Cover" style=${{maxWidth:240,borderRadius:8,display:'block',marginBottom:6}}/>`}<input id="bl-i" type="file" accept="image/*" onChange=${pick} disabled=${up}/>${f.image&&html`<button type="button" className="link" onClick=${()=>set('image')('')}>Remove photo</button>`}</${Field}></${Drawer}>`;
};
const WebBlog=({canEdit})=>{
 const [posts,setPosts]=useState(null);const [ed,setEd]=useState(null);
 const load=useCallback(async()=>{try{setPosts((await api('GET','/web/blog')).posts);}catch(e){toast(e.message);}},[]);useEffect(()=>{load();},[]);
 const del=async p=>{if(!confirm('Delete “'+p.title+'”? It will disappear from the website.'))return;try{await api('DELETE','/web/blog/'+p.id);toast('Deleted');load();}catch(e){toast(e.message);}};
 const toggle=async p=>{try{await api('PUT','/web/blog/'+p.id,{...p,status:p.status==='published'?'draft':'published'});toast(p.status==='published'?'Taken off the website':'Published');load();}catch(e){toast(e.message);}};
 return html`<${Card} title="Blog" sub="Write updates and publish them to the public website." right=${canEdit&&html`<${Btn} kind="primary" onClick=${()=>setEd(BLOGBLANK)}>New post</${Btn}>`}>
  <${Table} rows=${posts||[]} empty=${posts?'No posts yet. Write the first one.':'Loading…'} cols=${[{h:'Title',r:p=>html`<b>${p.title}</b><br/><small className="muted">${p.excerpt}</small>`},{h:'Status',r:p=>html`<${Chip} t=${p.status==='published'?'Published':'Draft'} tone=${p.status==='published'?'good':'neutral'}/>`},{h:'Date',r:p=>(p.published_at||p.updated_at||'').slice(0,10)},{h:'',r:p=>canEdit?html`<span className="btnrow"><${Btn} onClick=${()=>setEd(p)}>Edit</${Btn}><${Btn} onClick=${()=>toggle(p)}>${p.status==='published'?'Unpublish':'Publish'}</${Btn}>${p.status==='published'&&html`<a className="btn" href=${PAYSITE()+'/blog/post/?slug='+p.slug} target="_blank" rel="noopener">View</a>`}<${Btn} onClick=${()=>del(p)}>Delete</${Btn}></span>`:''}]}/>
  ${ed&&html`<${BlogEditor} post=${ed} onClose=${()=>setEd(null)} onSaved=${()=>{setEd(null);load();}}/>`}</${Card}>`;
};
const Stars=({n})=>html`<span aria-label=${n+' out of 5'} style=${{color:'#f5b301',letterSpacing:1}}>${'★'.repeat(n)}<span style=${{color:'#cfd4df'}}>${'★'.repeat(5-n)}</span></span>`;
const WebTestimonials=({canEdit})=>{
 const [items,setItems]=useState(null);const load=useCallback(async()=>{try{setItems((await api('GET','/web/testimonials')).items);}catch(e){toast(e.message);}},[]);useEffect(()=>{load();},[]);
 const set=async(t,status)=>{try{await api('PATCH','/web/testimonials/'+t.id,{status});load();}catch(e){toast(e.message);}};
 const del=async t=>{if(!confirm('Delete this testimonial?'))return;try{await api('DELETE','/web/testimonials/'+t.id);load();}catch(e){toast(e.message);}};
 const pend=(items||[]).filter(t=>t.status==='pending').length;
 return html`<${Card} title="Testimonials and ratings" sub=${pend?pend+' waiting for approval':'Approved ones show on the home page with their stars'}>
  <${Table} rows=${items||[]} empty=${items?'No testimonials yet.':'Loading…'} cols=${[{h:'Stars',r:t=>html`<${Stars} n=${t.rating}/>`},{h:'From',k:'name'},{h:'Words',k:'message'},{h:'Date',r:t=>t.created_at.slice(0,10)},{h:'Status',r:t=>html`<${Chip} t=${t.status==='approved'?'On website':t.status==='hidden'?'Hidden':'Waiting'} tone=${t.status==='approved'?'good':t.status==='hidden'?'neutral':'warn'}/>`},{h:'',r:t=>canEdit?html`<span className="btnrow">${t.status!=='approved'&&html`<${Btn} kind="primary" onClick=${()=>set(t,'approved')}>Approve</${Btn}>`}${t.status==='approved'&&html`<${Btn} onClick=${()=>set(t,'hidden')}>Hide</${Btn}>`}<${Btn} onClick=${()=>del(t)}>Delete</${Btn}></span>`:''}]}/></${Card}>`;
};
const WebFeedback=({canEdit})=>{
 const [items,setItems]=useState(null);const [open,setOpen]=useState(null);const load=useCallback(async()=>{try{setItems((await api('GET','/web/feedback')).items);}catch(e){toast(e.message);}},[]);useEffect(()=>{load();},[]);
 const set=async(t,status)=>{try{await api('PATCH','/web/feedback/'+t.id,{status,note:t.note||''});setOpen(null);load();}catch(e){toast(e.message);}};
 const del=async t=>{if(!confirm('Delete this feedback?'))return;try{await api('DELETE','/web/feedback/'+t.id);setOpen(null);load();}catch(e){toast(e.message);}};
 return html`<${Card} title="Visitor feedback" sub="Sent from the website feedback form. Only the Patte team sees it."><${Table} rows=${items||[]} onRow=${t=>{setOpen(t);if(canEdit&&t.status==='new')set(t,'read');}} empty=${items?'No feedback yet.':'Loading…'} cols=${[{h:'Date',r:t=>t.created_at.slice(0,10)},{h:'From',r:t=>t.anonymous?'Anonymous':(t.name||'—')+(t.email?' · '+t.email:'')},{h:'Message',r:t=>t.message.slice(0,110)+(t.message.length>110?'…':'')},{h:'Status',r:t=>html`<${Chip} t=${t.status==='new'?'New':t.status==='done'?'Done':'Read'} tone=${t.status==='new'?'warn':t.status==='done'?'good':'neutral'}/>`}]}/>
  <${Drawer} open=${!!open} onClose=${()=>setOpen(null)} title="Feedback" sub=${open?open.created_at.slice(0,10):''}>${open&&html`<div><p style=${{whiteSpace:'pre-wrap'}}>${open.message}</p><${KV} rows=${[['From',open.anonymous?'Anonymous':open.name||'—'],['Email',open.email||'—']]}/>${canEdit&&html`<div className="btnrow"><${Btn} kind="primary" onClick=${()=>set(open,'done')}>Mark as done</${Btn}>${open.email&&html`<a className="btn" href=${'mailto:'+open.email+'?subject='+encodeURIComponent('Your feedback to Patte Conservation')}>Reply by email</a>`}<${Btn} onClick=${()=>del(open)}>Delete</${Btn}></div>`}</div>`}</${Drawer}></${Card}>`;
};
const WebProjects=({canEdit})=>{
 const {projects,setProjects,log}=useApp();const [ed,setEd]=useState(null);
 const w=p=>p.web||{};
 const save=()=>{setProjects(l=>l.map(x=>x.id===ed.id?{...x,web:{...ed.web}}:x));log('Changed what the website shows for a project','Website',ed.name);toast('Saved. The website updates within a minute.');setEd(null);};
 const set=k=>v=>setEd(o=>({...o,web:{...o.web,[k]:v}}));
 return html`<${Card} title="Projects on the website" sub="Choose which projects the public can see and what is said about them. Budgets, staff and internal notes are never shown."><${Table} rows=${projects||[]} empty="No projects yet." cols=${[{h:'Project',k:'name'},{h:'Status',k:'status'},{h:'On website',r:p=>html`<${Chip} t=${w(p).show?'Shown':'Hidden'} tone=${w(p).show?'good':'neutral'}/>`},{h:'Public title',r:p=>w(p).title||'—'},{h:'',r:p=>canEdit?html`<${Btn} onClick=${()=>setEd({id:p.id,name:p.name,web:{show:false,title:'',summary:p.desc||'',status:'',progress:'',order:'',image:'',showPartner:false,...w(p)}})}>Edit</${Btn}>`:''}]}/>
  ${ed&&html`<${Drawer} open=${true} onClose=${()=>setEd(null)} title=${ed.name} sub="What visitors see on the website" foot=${html`<${Btn} kind="primary" onClick=${save}>Save</${Btn}>`}>
   <div className="row"><${Toggle} on=${!!ed.web.show} onChange=${set('show')} label="Show this project on the website"/><span> Show on the public website</span></div>
   <${Field} label="Public title" id="wp-t" wide=${true}><${Inp} id="wp-t" value=${ed.web.title||''} onChange=${set('title')} placeholder=${ed.name}/></${Field}>
   <${Field} label="Public summary (2–3 sentences)" id="wp-s" wide=${true}><textarea id="wp-s" rows="4" value=${ed.web.summary||''} onChange=${e=>set('summary')(e.target.value)}/></${Field}>
   <div className="form"><${Field} label="Status shown" id="wp-st"><${Sel} id="wp-st" value=${ed.web.status||''} onChange=${set('status')} opts=${[['','—'],'Planned','Ongoing','Completed']}/></${Field}><${Field} label="Progress % (optional)" id="wp-p"><${Inp} id="wp-p" type="number" value=${ed.web.progress==null?'':ed.web.progress} onChange=${set('progress')}/></${Field}><${Field} label="Order on page (1 = first)" id="wp-o"><${Inp} id="wp-o" type="number" value=${ed.web.order||''} onChange=${set('order')}/></${Field}></div>
   <${Field} label="Photo address (optional)" id="wp-i" wide=${true}><${Inp} id="wp-i" value=${ed.web.image||''} onChange=${set('image')} placeholder="Paste an https address, or upload under Blog and copy it"/></${Field}>
   <div className="row"><${Toggle} on=${!!ed.web.showPartner} onChange=${set('showPartner')} label="Show the partner name"/><span> Show the partner name</span></div></${Drawer}>`}</${Card}>`;
};
const WebSettings=({canEdit})=>{
 const [d,setD]=useState(null);const [st,setSt]=useState(null);const [busy,setBusy]=useState(false);
 useEffect(()=>{api('GET','/web/settings').then(o=>setD({web:o.web,rates:o.rates,catalog:o.catalog})).catch(e=>toast(e.message));api('GET','/web/status').then(setSt).catch(()=>{});},[]);
 if(!d)return html`<p className="muted">Loading…</p>`;
 const setW=k=>v=>setD(o=>({...o,web:{...o.web,[k]:v}}));const flag=k=>v=>setD(o=>({...o,web:{...o.web,flags:{...o.web.flags,[k]:v}}}));
 const cat=(id,k,v)=>setD(o=>({...o,catalog:{...o.catalog,[id]:{...o.catalog[id],[k]:v}}}));
 const save=async()=>{setBusy(true);try{await api('PUT','/web/settings',{flags:d.web.flags,impactText:d.web.impactText,impactStats:d.web.impactStats,milestones:d.web.milestones,tourismText:d.web.tourismText,conductText:d.web.conductText,rates:d.rates,catalog:d.catalog});toast('Website settings saved');}catch(e){toast(e.message);}setBusy(false);};
 const ms=d.web.milestones||[];
 return html`<div className="grid2"><div>
  <${Card} title="What the public website shows" sub="Nothing leaves the portal unless it is switched on here.">
   ${[['milestones','Restoration milestones','Dated highlights you write below'],['tourism','Visitor information and code of conduct','Your text below'],['impact','Impact summary','A short message plus simple counts (patrols, incidents handled, visitors)']].map(([k,t,s])=>html`<div key=${k} className="row" style=${{padding:'8px 0',borderBottom:'1px solid var(--line)'}}><${Toggle} on=${!!d.web.flags[k]} onChange=${flag(k)} label=${t} id=${'wf-'+k}/><span><b>${t}</b><br/><small className="muted">${s}</small></span></div>`)}
   <${Field} label="Impact message" id="ws-i" wide=${true}><textarea id="ws-i" rows="3" value=${d.web.impactText||''} onChange=${e=>setW('impactText')(e.target.value)}/></${Field}>
   <div className="row"><${Toggle} on=${!!d.web.impactStats} onChange=${setW('impactStats')} label="Show counts"/><span> Show counts of patrols, incidents handled and visitors</span></div>
   <${Field} label="Visitor information" id="ws-t" wide=${true}><textarea id="ws-t" rows="3" value=${d.web.tourismText||''} onChange=${e=>setW('tourismText')(e.target.value)}/></${Field}>
   <${Field} label="Code of conduct" id="ws-c" wide=${true}><textarea id="ws-c" rows="3" value=${d.web.conductText||''} onChange=${e=>setW('conductText')(e.target.value)}/></${Field}>
   <h4>Milestones</h4>${ms.map((m,i)=>html`<div key=${i} className="form"><${Inp} value=${m.date||''} type="date" onChange=${v=>setW('milestones')(ms.map((x,j)=>j===i?{...x,date:v}:x))}/><${Inp} value=${m.title||''} placeholder="Title" onChange=${v=>setW('milestones')(ms.map((x,j)=>j===i?{...x,title:v}:x))}/><${Inp} value=${m.text||''} placeholder="One line" onChange=${v=>setW('milestones')(ms.map((x,j)=>j===i?{...x,text:v}:x))}/><${Btn} onClick=${()=>setW('milestones')(ms.filter((x,j)=>j!==i))}>Remove</${Btn}></div>`)}
   <${Btn} onClick=${()=>setW('milestones')([...ms,{date:isoToday(),title:'',text:''}])}>Add a milestone</${Btn}></${Card}></div>
  <div><${Card} title="Donation currencies" sub="Donors can give in these currencies. The server converts to Kenya shillings at these rates and prints both on the receipt. Update them when rates move.">
   <div className="form">${['USD','EUR','GBP'].map(c=>html`<${Field} key=${c} label=${'1 '+c+' = KES'} id=${'rt-'+c}><${Inp} id=${'rt-'+c} type="number" value=${d.rates[c]} onChange=${v=>setD(o=>({...o,rates:{...o.rates,[c]:+v}}))}/></${Field}>`)}</div></${Card}>
  <${Card} title="Conservation fee prices" sub="The public Fees page uses these prices."><div className="tscroll"><table className="tbl"><thead><tr><th>Category</th><th>Group</th><th>Price</th><th>Currency</th></tr></thead><tbody>${Object.entries(d.catalog).map(([id,c])=>html`<tr key=${id}><td>${c.label}</td><td>${c.group}</td><td><input aria-label=${'Price '+c.label} type="number" value=${c.price} style=${{width:90}} onChange=${e=>cat(id,'price',+e.target.value)}/></td><td>${c.currency}</td></tr>`)}</tbody></table></div></${Card}>
  <${Card} title="Connections">${st?html`<${KV} rows=${[['Payments (Paystack)',st.paystack?(st.live?'Connected · live':'Connected · TEST mode'):'Not set up'],['Email receipts',st.email?'Ready':'Not set up (WhatsApp and the device mail app still work)'],['Public site address',st.siteUrl||'Detected from the web address'],['Portal address',st.portalUrl||'—']]}/>`:html`<p className="muted">Checking…</p>`}</${Card}>
  ${canEdit&&html`<div className="btnrow" style=${{marginTop:12}}><${Btn} kind="primary" disabled=${busy} onClick=${save}>${busy?'Saving…':'Save website settings'}</${Btn}></div>`}</div></div>`;
};
const WebsiteAdmin=()=>{
 const {role}=useApp();const canEdit=role==='admin';const [tab,setTab]=useState('blog');
 return html`<div><${PageHead} title="Public Website" sub="Publish updates, approve testimonials, read feedback and choose what the public sees on patteconservation.org"/>
  <${Tabs} value=${tab} onChange=${setTab} tabs=${[['blog','Blog'],['proj','Projects on site'],['test','Testimonials'],['fb','Feedback'],['set','Settings']]}/>
  ${tab==='blog'&&html`<${WebBlog} canEdit=${canEdit}/>`}${tab==='proj'&&html`<${WebProjects} canEdit=${canEdit}/>`}${tab==='test'&&html`<${WebTestimonials} canEdit=${canEdit}/>`}${tab==='fb'&&html`<${WebFeedback} canEdit=${canEdit}/>`}${tab==='set'&&html`<${WebSettings} canEdit=${canEdit}/>`}</div>`;
};

/* Settings > Downloads and sharing > Public website: real switches, saved on the server */
const PublicSiteCard=()=>{
 const {role,toast,go}=useApp();const [w,setW]=useState(null);const edit=role==='admin';
 useEffect(()=>{api('GET','/web/settings').then(o=>setW(o.web)).catch(()=>setW(false));},[]);
 const flip=async(k,v)=>{const flags={...w.flags,[k]:v};setW(o=>({...o,flags}));try{await api('PUT','/web/settings',{flags});toast('Public website updated');}catch(e){toast(e.message);setW(o=>({...o,flags:{...o.flags,[k]:!v}}));}};
 const rows=[['milestones','Restoration milestones (approved summaries)'],['tourism','Tourism information and visitor code of conduct'],['impact','Annual impact summary']];
 return html`<${Card} title="Public website" sub="patteconservation.org. Only the items switched on here, published blog posts and projects marked as shown are public."><ul className="sharelist">${w?rows.map(r=>html`<li key=${r[0]}><span>${r[1]}</span><${Toggle} on=${!!w.flags[r[0]]} onChange=${v=>edit&&flip(r[0],v)} label=${r[1]}/></li>`):html`<li><span className="muted">${w===false?'Not available for your role.':'Loading…'}</span></li>`}</ul><p className="muted small" style=${{marginTop:10}}>Write blog posts, choose which projects show and approve testimonials in the Public Website module.</p>${edit&&html`<${Btn} onClick=${()=>go('website')}>Open Public Website</${Btn}>`}</${Card}>`;
};
