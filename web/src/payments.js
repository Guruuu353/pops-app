/* ============ Payments & Receipts, and the public Website module ============ */
const PAYSTAT={awaiting:['Awaiting approval','warn'],success:['Paid','good'],pending:['Waiting for PIN','warn'],initialized:['Starting','warn'],failed:['Failed','crit'],reversed:['Refunded','crit'],mismatch:['Needs review','crit']};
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
 const {toast}=useApp();const [wa2,setWa2]=useState(null);const [wbusy,setWbusy]=useState(false);useEffect(()=>{api('GET','/whatsapp').then(setWa2).catch(()=>setWa2({configured:false}));},[]);
 const wn=String(p.whatsapp||p.phone||'').replace(/[^\d]/g,'');const [cc,setCc]=useState('254');const [num,setNum]=useState(!wn?'':/^0\d{8,10}$/.test(wn)?wn.replace(/^0+/,''):/^254/.test(wn)?wn.slice(3):/^[17]\d{8}$/.test(wn)?wn:'+'+wn);const [em,setEm]=useState(p.email||'');const [busy,setBusy]=useState(false);
 const txt=payShareText(p,r);
 const wa=()=>{let n=num.replace(/[^\d]/g,'').replace(/^0+/,'');let c=cc;if(num.trim().startsWith('+')){c='';}if(n.length<6){toast('Enter the WhatsApp number');return;}window.open('https://wa.me/'+c+n+'?text='+encodeURIComponent(txt),'_blank','noopener');};
 const fullNum=()=>{let n=num.replace(/[^\d]/g,'').replace(/^0+/,'');return (num.trim().startsWith('+')?'+':'+'+cc)+n;};
 const sendWa=async()=>{if(num.replace(/[^\d]/g,'').length<6){toast('Enter the WhatsApp number');return;}setWbusy(true);try{const o=await api('POST','/payments/'+p.reference+'/send-whatsapp',{to:fullNum()});toast('Receipt PDF sent on WhatsApp to +'+o.to);onSent&&onSent();}catch(e){toast(e.message);}setWbusy(false);};
 const canShareFile=typeof navigator!=='undefined'&&navigator.canShare&&navigator.share;
 const shareFile=async()=>{setWbusy(true);try{const rs=await fetch('/api/payments/'+encodeURIComponent(p.reference)+'/pdf',{headers:{authorization:'Bearer '+tokGet()}});if(!rs.ok)throw new Error('The receipt PDF is not available yet');const f=new File([await rs.blob()],'Patte-Receipt-'+p.receipt_no+'.pdf',{type:'application/pdf'});if(!navigator.canShare({files:[f]})){toast('This phone cannot share files from here. Use the WhatsApp link instead.');}else await navigator.share({files:[f],text:txt});}catch(e){if(e&&e.name!=='AbortError')toast(e.message);}setWbusy(false);};
 const mailto=()=>{location.href='mailto:'+encodeURIComponent(em)+'?subject='+encodeURIComponent('Patte Conservation receipt '+p.receipt_no)+'&body='+encodeURIComponent(txt);};
 const send=async()=>{setBusy(true);try{await api('POST','/payments/'+p.reference+'/send',{to:em});toast('Receipt emailed to '+em);onSent&&onSent();}catch(e){toast(e.message+' You can use “Open in email app”.');}setBusy(false);};
 return html`<div className="paysend"><h4>Send the receipt</h4>
  <div className="grid2"><${Field} label=${p.whatsapp?"WhatsApp number (saved with this payment)":"WhatsApp number (any country)"} id="ps-n"><div style=${{display:'flex',gap:6}}><select aria-label="Country code" value=${cc} onChange=${e=>setCc(e.target.value)} style=${{maxWidth:'48%'}}>${PAYCC.map(c=>html`<option key=${c[1]+c[0]} value=${c[1]}>${c[0]} +${c[1]}</option>`)}</select><input id="ps-n" type="tel" inputMode="tel" value=${num} placeholder="712 345 678" onChange=${e=>setNum(e.target.value)}/></div></${Field}>
  <${Field} label="Email" id="ps-e"><${Inp} id="ps-e" type="email" value=${em} onChange=${setEm} placeholder="name@example.com"/></${Field}></div>
  ${wa2&&wa2.configured&&html`<p className="muted small" style=${{margin:'4px 0'}}>Sends the receipt PDF from Patte's WhatsApp${wa2.display?' ('+wa2.display+')':''} to the number above.</p>`}
  <div className="btnrow">${wa2&&wa2.configured&&html`<${Btn} kind="primary" onClick=${sendWa} disabled=${wbusy}>${wbusy?'Sending…':'Send PDF on WhatsApp'}</${Btn}>`}${canShareFile&&html`<${Btn} kind=${wa2&&wa2.configured?'':'primary'} onClick=${shareFile} disabled=${wbusy}>Share PDF from this phone</${Btn}>`}<${Btn} onClick=${wa}>${wa2&&wa2.configured?'WhatsApp link (no PDF)':'Open WhatsApp chat with link'}</${Btn}><${Btn} onClick=${send} disabled=${busy||!em}>${busy?'Sending…':'Email receipt (PDF)'}</${Btn}><${Btn} onClick=${mailto} disabled=${!em}>Open in email app</${Btn}><${Btn} onClick=${()=>{navigator.clipboard&&navigator.clipboard.writeText(txt).then(()=>toast('Message copied'),()=>{});}}>Copy message</${Btn}></div></div>`;
};

/* one payment: receipt details and the actions staff need */
const PayDrawer=({pref,onClose,onChanged,canBook})=>{
 const {role,toast}=useApp();const [d,setD]=useState(null);const [err,setErr]=useState('');const [note,setNote]=useState('');
 const load=useCallback(async()=>{try{setD(await api('GET','/payments/'+encodeURIComponent(pref)));}catch(e){setErr(e.message);}},[pref]);
 useEffect(()=>{setD(null);setErr('');if(pref)load();},[pref]);
 useEffect(()=>{if(!d||d.payment.status!=='pending'&&d.payment.status!=='initialized')return;const t=setInterval(load,4000);return()=>clearInterval(t);},[d&&d.payment.status]);
 const p=d&&d.payment,r=d&&d.receipt;
 const confirm=async()=>{try{const o=await api('POST','/payments/'+p.reference+'/verify-visit',{note});toast(o.already?'Already confirmed':'Receipt confirmed');await load();onChanged&&onChanged();}catch(e){toast(e.message);}};
 const remove=async()=>{const paid=p.status==='success';const why=prompt(paid?'This is a PAID record'+(p.receipt_no?' (receipt '+p.receipt_no+')':'')+'. Why is it being deleted? A copy stays in the audit trail.':'Delete this '+(PAYSTAT[p.status]?PAYSTAT[p.status][0].toLowerCase():'')+' record? Add a short reason (optional).','');if(why===null)return;if(paid&&why.trim().length<3){toast('A reason is needed for a paid record');return;}try{await api('DELETE','/payments/'+encodeURIComponent(p.reference)+'?reason='+encodeURIComponent(why));toast('Payment record deleted');onChanged&&onChanged();onClose&&onClose();}catch(e){toast(e.message);}};
 const approve=async()=>{try{const o=await api('POST','/payments/'+p.reference+'/approve',{});toast('Approved. Receipt '+o.payment.receipt_no);await load();onChanged&&onChanged();}catch(e){toast(e.message);}};
 const decline=async()=>{const n=prompt('Why is it being declined?','Not found in the account');if(n===null)return;try{await api('POST','/payments/'+p.reference+'/decline',{note:n});toast('Declined');await load();onChanged&&onChanged();}catch(e){toast(e.message);}};
 const recon=async()=>{try{const o=await api('POST','/payments/'+p.reference+'/reconcile',{});toast(o.already?'Already in the ledger':'Sent to the ledger for Board approval');await load();onChanged&&onChanged();}catch(e){toast(e.message);}};
 const body=!pref?null:err?html`<${Notice} tone="warn" title="Could not open">${err}</${Notice}>`:!d?html`<p className="muted">Loading…</p>`:html`<div>
  <div className="btnrow"><${Chip} t=${(PAYSTAT[p.status]||[p.status,'neutral'])[0]} tone=${(PAYSTAT[p.status]||[0,'neutral'])[1]}/> ${p.origin==='staff'&&html`<${Chip} t="Recorded by staff" tone="info"/>`}${p.visit_ok_at&&html`<${Chip} t="Confirmed by team" tone="good"/>`}${p.fin_ref&&html`<${Chip} t=${'In ledger '+p.fin_ref} tone="neutral"/>`}</div>
  <h3 style=${{margin:'10px 0 2px'}}>${payAmt(p.amount,p.currency)}</h3>
  ${p.original&&html`<p className="muted small">Donor chose ${payAmt(p.original.amount,p.original.currency)} at ${(+p.original.rate).toFixed(2)} KES per ${p.original.currency}</p>`}
  <${KV} rows=${[['Receipt',p.receipt_no||'Not issued yet'],['Paid by',p.payer_name||'—'],['Phone',p.phone||'—'],['Email',p.email||'—'],['Method',p.method_label+(p.instrument?' · '+p.instrument:'')],['Type',p.source==='fees'?'Conservation fees':'Donation'],...(p.whatsapp?[['WhatsApp',p.whatsapp]]:[]),...(p.source==='fees'?[['Boat',p.vessel||'—'],['Visit date',p.visit_date||'—'],['Categories',(p.items||[]).map(i=>i.group+' '+i.label+' ×'+i.qty).join('; ')],...(p.visit?[['Visitor',[(p.visit.vtype==='other'?p.visit.vother:(VTYPES.find(v=>v[0]===p.visit.vtype)||[0,''])[1]),p.visit.category,p.visit.nationality,p.visit.guests?p.visit.guests+' guests':''].filter(Boolean).join(' · ')],['Captain and registration',[p.visit.captain,p.visit.reg].filter(Boolean).join(' · ')||'—'],['Movement',(p.visit.from||'—')+' → '+(p.visit.destination||'—')],['Activity',p.visit.activity||'—']]:[])]:[['Purpose',p.purpose||'Donation']]),...(p.refunded>0?[['Refunded',payAmt(p.refunded,p.currency)+' · '+({pending:'Paystack is processing it',processed:'Done',manual:'Paid back by hand',failed:'Paystack could not complete it'}[p.refund_status]||'')+(p.refund_note?' · '+p.refund_note:'')]]:[]),['Paid on',payDT(p.paid_at)||'—'],['Started',payDT(p.created_at)],...(p.entered_by?[['Entered by',p.entered_by]]:[]),...(p.visit_ok_at?[['Confirmed',payDT(p.visit_ok_at)+' · '+p.visit_ok_name+(p.visit_note?' · '+p.visit_note:'')]]:[]),['Reference',p.reference]]}/>
  ${p.status==='success'&&html`<div>
   <div className="btnrow"><${Btn} kind="primary" icon="eye" onClick=${()=>payOpenPdf(p)}>Preview PDF</${Btn}><${Btn} onClick=${()=>payPrint(p)}>Print</${Btn}><${Btn} onClick=${()=>window.open(PAYSITE()+'/receipt/?reference='+p.reference,'_blank')}>Public receipt page</${Btn}></div>
   ${!p.visit_ok_at&&p.source==='fees'&&html`<div className="card" style=${{marginTop:12}}><h4>Confirm this receipt</h4><p className="muted small">Check the boat and visitors against the receipt, then confirm so it cannot be used twice.</p><${Field} label="Note (optional)" id="pv-n"><${Inp} id="pv-n" value=${note} onChange=${setNote} placeholder="e.g. 4 visitors checked at the jetty"/></${Field}><${Btn} kind="primary" onClick=${confirm}>Confirm receipt and let them proceed</${Btn}></div>`}
   ${!p.visit_ok_at&&p.source!=='fees'&&html`<div className="btnrow"><${Btn} onClick=${confirm}>Mark receipt as verified</${Btn}></div>`}
   ${canBook&&html`<${PayRefund} p=${p} onDone=${async()=>{await load();onChanged&&onChanged();}}/>`}
   ${canBook&&!p.fin_ref&&html`<div className="btnrow"><${Btn} kind="primary" onClick=${recon}>Send to ledger (for Board approval)</${Btn}></div>`}
   <${PaySend} p=${p} r=${r}/></div>`}
  ${p.status==='awaiting'&&html`<div className="card" style=${{marginTop:12}}><h4>Approve this payment</h4><p className="muted small">Find ${p.instrument||'the reference'} for ${payAmt(p.amount,p.currency)} on the ${p.method==='bank'?'bank statement':'M-Pesa till statement'}. Approve only when you can see it. A receipt is then issued.</p>${canBook?html`<div className="btnrow"><${Btn} kind="primary" onClick=${approve}>I can see it. Approve and issue receipt</${Btn}><${Btn} onClick=${decline}>Not found. Decline</${Btn}></div>`:html`<p className="muted">Only administrator or finance can approve.</p>`}</div>`}
  ${p.status==='pending'&&html`<${Notice} tone="info" title="Waiting for the customer">They should see an M-Pesa prompt and enter their PIN. This screen updates by itself.</${Notice}>`}
  ${role==='admin'&&html`<div style=${{marginTop:16}}><${Btn} kind="danger" onClick=${remove}>Delete this record</${Btn}><p className="muted small">Administrator only. A full copy is kept in the audit trail.</p></div>`}
  ${p.failure_note&&html`<${Notice} tone="warn" title="Note">${p.failure_note}</${Notice}>`}</div>`;
 return html`<${Drawer} open=${!!pref} onClose=${onClose} title=${p&&p.receipt_no?'Receipt '+p.receipt_no:'Payment'} sub=${p?payAmt(p.amount,p.currency):''} wide=${true}>${body}</${Drawer}>`;
};

/* take a payment: same steps as the website form (visitors, visit details, payer, how they pay) */
const SMS_PARSE=t=>{t=String(t||'');const code=(t.match(/\b([A-Z0-9]{10})\b(?=\s*(Confirmed|confirmed))/)||t.match(/\b([A-Z]{2,3}[A-Z0-9]{7,9})\b/)||[])[1]||'';const amt=(t.match(/(?:Ksh|KES|KSh)\.?\s?([\d,]+(?:\.\d{1,2})?)/i)||[])[1];const nm=(t.match(/from\s+([A-Za-z][A-Za-z .'-]{2,40}?)\s+(?:\+?\d{9,13}|on\s)/i)||[])[1];const ph=(t.match(/(\+?254\d{9}|0[17]\d{8})/)||[])[1];return {code,amount:amt?amt.replace(/,/g,''):'',name:nm?nm.trim().replace(/\s+/g,' '):'',phone:ph||''};};
/* refund a paid record: card and M-Pesa through Paystack, cash and bank recorded as paid back by hand */
const PayRefund=({p,onDone})=>{
 const {toast}=useApp();const left=Math.max(0,p.amount-(p.refunded||0));const [open,setOpen]=useState(false);const [amt,setAmt]=useState('');const [why,setWhy]=useState('');const [hand,setHand]=useState(false);const [busy,setBusy]=useState(false);
 if(left<1)return null;const online=p.method==='mpesa'||p.method==='card';
 const go=async()=>{if(why.trim().length<3){toast('Say why it is being refunded');return;}const a=amt===''?left:+amt;if(!(a>=1&&a<=left)){toast('Refund between 1 and '+left);return;}if(!confirm('Refund '+payAmt(a,p.currency)+' to '+(p.payer_name||'the payer')+'? '+(online&&!hand?'Paystack will send the money back.':'Record that you paid it back by hand.')))return;setBusy(true);try{await api('POST','/payments/'+p.reference+'/refund',{amount:a,reason:why,manual:hand});toast(online&&!hand?'Refund sent to Paystack':'Refund recorded');setOpen(false);setAmt('');setWhy('');await onDone();}catch(e){toast(e.message);}setBusy(false);};
 return html`<div className="card" style=${{marginTop:12}}>${!open?html`<${Btn} onClick=${()=>setOpen(true)}>Refund this payment</${Btn}>`:html`<h4>Refund</h4><p className="muted small">${online?'Paystack sends the money back to the same M-Pesa number or card. Not every payment can be refunded online. If Paystack refuses, tick “paid back by hand”.':'This was '+p.method_label+'. Pay the money back yourself, then record it here.'} Up to ${payAmt(left,p.currency)}.</p><div className="form"><${Field} label=${'Amount ('+p.currency+', empty = all)'} id="rf-a"><${Inp} id="rf-a" type="number" value=${amt} onChange=${setAmt} placeholder=${String(left)}/></${Field}><${Field} label="Reason" id="rf-r" wide=${true}><${Inp} id="rf-r" value=${why} onChange=${setWhy} placeholder="e.g. Trip cancelled by weather"/></${Field}>${online&&html`<label className="chk wide"><input type="checkbox" checked=${hand} onChange=${e=>setHand(e.target.checked)}/> I paid it back by hand (do not use Paystack)</label>`}</div><div className="btnrow"><${Btn} kind="danger" disabled=${busy} onClick=${go}>${busy?'Please wait…':'Refund'}</${Btn}><${Btn} onClick=${()=>setOpen(false)}>Cancel</${Btn}></div>`}</div>`;
};
const PayTake=({onDone,canBook})=>{
 const {toast,projects}=useApp();const [cfg,setCfg]=useState(null);
 const [how,setHow]=useState('stk');const [src,setSrc]=useState('fees');
 const [f,setF]=useState({name:'',phone:'',whatsapp:'',email:'',boat:'',visit:isoToday(),cur:'KES',amount:'',desc:'',ref:'',project:'',reg:'',captain:'',bmu:'',bmuOther:'',dest:'Iweni LMMA',vtype:'guest',vother:'',cat:'',nat:'Kenya',guests:'',act:'Snorkelling'});const [hire,setHire]=useState({});const [more,setMore]=useState(true);
 const [qty,setQty]=useState({});const [busy,setBusy]=useState(false);const [cur,setCur]=useState(null);const [res,setRes]=useState(null);const [sms,setSms]=useState('');
 useEffect(()=>{api('GET','/payments/catalog').then(setCfg).catch(e=>toast(e.message));},[]);
 const set=k=>v=>setF(o=>({...o,[k]:v}));
 const cats=cfg?Object.entries(cfg.catalog):[];const rate=cfg?cfg.rates.USD:130;
 const groups=[];cats.forEach(([id,c])=>{let g=groups.find(x=>x.name===c.group);if(!g){g={name:c.group,rows:[]};groups.push(g);}g.rows.push([id,c]);});
 const kes=c=>c.currency==='USD'?Math.round(c.price*rate):c.price;
 const feeTotal=cats.reduce((a,[id,c])=>a+(+qty[id]||0)*kes(c),0);
 const donKes=cfg?(f.cur==='KES'?Math.round(+f.amount||0):Math.round((+f.amount||0)*cfg.rates[f.cur])):0;
 const hireList=(typeof LOOK!=='undefined'&&LOOK.fees||[]).filter(x=>x.per==='boat');const hireKes=hireList.reduce((a,x)=>a+(hire[x.code]?(x.currency==='USD'?Math.round(x.amount*rate):x.amount)*hire[x.code]:0),0);
 const people=cats.reduce((a,[id,c])=>a+(+qty[id]||0),0);const kind0=cats.find(([id])=>+qty[id]>0);const autoCat=kind0?(/^Non/i.test(kind0[1].group)||/^NR_|DIV_NR/.test(kind0[0])?'International':'Domestic'):'Domestic';
 const total=src==='fees'?feeTotal+hireKes:donKes;
 const bump=(id,d)=>setQty(o=>({...o,[id]:Math.max(0,Math.min(100,(+o[id]||0)+d))}));
 useEffect(()=>{if(!cur||!res||res.status!=='pending'&&res.status!=='initialized')return;const t=setInterval(async()=>{try{const o=await api('GET','/payments/'+cur);setRes(o.payment);if(o.payment.status!=='pending'&&o.payment.status!=='initialized'){clearInterval(t);onDone&&onDone();}}catch(e){}},3500);return()=>clearInterval(t);},[cur,res&&res.status]);
 const readSms=()=>{const o=SMS_PARSE(sms);if(!o.code&&!o.amount){toast('Could not read that message. Type the details instead.');return;}setF(x=>({...x,ref:o.code||x.ref,name:x.name||o.name,phone:x.phone||o.phone}));if(src==='donate'&&o.amount)setF(x=>({...x,cur:'KES',amount:o.amount}));toast('Details filled in from the message. Check them.');};
 const submit=async()=>{
  if(!f.name.trim()){toast('Enter the payer’s name');return;}
  const body={source:src,payerName:f.name.trim(),phone:f.phone,whatsapp:f.whatsapp,email:f.email,projectId:f.project||null};
  if(src==='fees'){const c=cats.filter(([id])=>+qty[id]>0).map(([id])=>({id,quantity:+qty[id]}));const h=hireList.filter(x=>hire[x.code]).map(x=>({code:x.code,qty:hire[x.code]}));if(!c.length&&!h.length){toast('Choose a visitor category or a boat hire price');return;}if(!f.boat.trim()){toast('Enter the boat or vessel name');return;}Object.assign(body,{categories:JSON.stringify(c),hire:h,boatName:f.boat,visitDate:f.visit,visit:{vtype:f.vtype,vother:f.vother,category:f.cat||autoCat,nationality:f.nat,guests:+f.guests||people||undefined,activity:f.act,destination:f.dest,captain:f.captain,reg:f.reg,from:f.bmu==='other'?f.bmuOther:f.bmu?bmuName(f.bmu):'',bmu:f.bmu==='other'?'other':f.bmu,bmuOther:f.bmuOther}});}
  else{if(!(+f.amount>0)){toast('Enter the amount');return;}Object.assign(body,{amount:+f.amount,currency:f.cur,description:f.desc||'Donation to Patte Conservation'});}
  setBusy(true);
  try{
   if(how==='stk'){if(!f.phone.trim()){toast('Enter the M-Pesa number');setBusy(false);return;}const o=await api('POST','/payments/stk',body);setCur(o.reference);setRes({status:'pending',reference:o.reference,display:o.display_text});}
   else{if(how!=='cash'&&!f.ref.trim()){toast('Enter the '+(how==='bank'?'bank':'M-Pesa')+' reference');setBusy(false);return;}const o=await api('POST','/payments/manual',{...body,method:how==='till'?'mpesa-manual':how,paymentRef:f.ref});setCur(o.payment.reference);setRes(o.payment);toast(o.payment.status==='awaiting'?'Saved. Waiting for approval.':'Payment recorded. Receipt '+o.payment.receipt_no);onDone&&onDone();}
  }catch(e){toast(e.message);}
  setBusy(false);
 };
 const reset=()=>{setCur(null);setRes(null);setQty({});setHire({});setSms('');setF(o=>({...o,name:'',phone:'',whatsapp:'',email:'',amount:'',boat:'',desc:'',ref:'',reg:'',captain:'',guests:'',bmu:'',bmuOther:''}));};
 const approve=async()=>{try{const o=await api('POST','/payments/'+res.reference+'/approve',{});setRes(o.payment);toast('Approved. Receipt '+o.payment.receipt_no);onDone&&onDone();}catch(e){toast(e.message);}};
 if(!cfg)return html`<p className="muted">Loading prices…</p>`;
 if(cur&&res)return html`<div><${Card} title=${res.status==='success'?'Payment received':res.status==='awaiting'?'Waiting for approval':res.status==='pending'||res.status==='initialized'?'Waiting for the customer':'Payment did not go through'}>
   ${(res.status==='pending'||res.status==='initialized')&&html`<${Notice} tone="info" title="M-Pesa request sent">${res.display||'The customer should see an M-Pesa prompt and enter their PIN.'} This page updates by itself.</${Notice}>`}
   ${res.status==='awaiting'&&html`<${Notice} tone="info" title="Check the account first">Look for ${res.instrument||'the reference'} on the ${how==='bank'?'bank statement':'M-Pesa till statement'}. ${canBook?html`Approve when you see ${payAmt(res.amount,res.currency)} there.`:html`The administrator or finance officer will approve it once ${payAmt(res.amount,res.currency)} shows there.`} No receipt is issued until then.</${Notice}>`}
   ${res.status==='success'&&html`<p><b>${payAmt(res.amount,res.currency)}</b> received. Receipt <b>${res.receipt_no}</b>.</p>`}
   ${['failed','reversed','mismatch'].includes(res.status)&&html`<${Notice} tone="warn" title="Not completed">${res.failure_note||'The customer cancelled, the PIN was wrong or there was not enough balance.'}</${Notice}>`}
   <div className="btnrow">${res.status==='awaiting'&&canBook&&html`<${Btn} kind="primary" onClick=${approve}>I can see it. Approve and issue receipt</${Btn}>`}${res.status==='success'&&html`<${Btn} kind="primary" onClick=${()=>payOpenPdf(res)}>Preview PDF receipt</${Btn}>`}<${Btn} onClick=${reset}>New payment</${Btn}></div>
   ${res.status==='success'&&html`<${PaySend} p=${res}/>`}</${Card}></div>`;
 const HOW=[['stk','M-Pesa request','Customer gets a prompt on their phone'],['cash','Cash','Receipt issued at once'+(canBook?'':'. Hand the cash to the office'),],['till','M-Pesa till / paybill',canBook?'Approve after you see it on the statement':'Finance approves it after seeing it on the statement'],['bank','Bank transfer',canBook?'Approve after you see it on the statement':'Finance approves it after seeing it on the statement']];
 return html`<div className="grid2"><div>
  <${Card} title="1. What is being paid for" sub="Prices are the ones set in Public Website > Settings, the same as on the website.">
   <${Tabs} value=${src} onChange=${setSrc} tabs=${[['fees','Conservation fees'],['donate','Donation or other']]}/>
   ${src==='fees'?groups.map(g=>html`<div key=${g.name} className="paygroup"><h4>${g.name}</h4>${g.rows.map(([id,c])=>html`<div key=${id} className="payrow"><span>${c.label}<small className="muted"> ${c.currency} ${c.price.toLocaleString('en-US')}${c.currency==='USD'?' ≈ KES '+kes(c).toLocaleString('en-US'):''}</small></span><span className="stepper"><button type="button" aria-label=${'Fewer '+c.label} onClick=${()=>bump(id,-1)}>−</button><b aria-live="polite">${qty[id]||0}</b><button type="button" aria-label=${'More '+c.label} onClick=${()=>bump(id,1)}>+</button></span></div>`)}</div>`)
   :html`<div className="form"><${Field} label="Currency" id="pt-c"><${Sel} id="pt-c" value=${f.cur} onChange=${set('cur')} opts=${Object.keys(cfg.currencies)}/></${Field}><${Field} label=${'Amount ('+f.cur+')'} id="pt-a"><${Inp} id="pt-a" type="number" value=${f.amount} onChange=${set('amount')}/></${Field}><${Field} label="Purpose" id="pt-pp" wide=${true}><${Inp} id="pt-pp" value=${f.desc} onChange=${set('desc')} placeholder="Donation to Patte Conservation"/></${Field}>${(projects||[]).length>0&&html`<${Field} label="For project (optional)" id="pt-pr" wide=${true}><${Sel} id="pt-pr" value=${f.project} onChange=${set('project')} opts=${[['','General fund'],...(projects||[]).map(x=>[x.id,x.name])]}/></${Field}>`}</div>`}</${Card}>
  ${src==='fees'&&html`<${Card} title="Conservation boat trips (optional)" sub="Our own conservation boats: speedboat, dhow or power boat. Prices are set in Tourism & Finance, Prices.">${hireList.length===0?html`<p className="muted">No boat prices yet.</p>`:hireList.map(x=>html`<div key=${x.code} className="payrow"><span>${x.label}<small className="muted"> ${x.amount>0?x.currency+' '+Number(x.amount).toLocaleString('en-US')+' per boat':'Price not set yet'}</small></span>${x.amount>0?html`<span className="stepper"><button type="button" aria-label=${'Fewer '+x.label} onClick=${()=>setHire(o=>({...o,[x.code]:Math.max(0,(o[x.code]||0)-1)}))}>−</button><b>${hire[x.code]||0}</b><button type="button" aria-label=${'More '+x.label} onClick=${()=>setHire(o=>({...o,[x.code]:Math.min(20,(o[x.code]||0)+1)}))}>+</button></span>`:html`<${Chip} t="Set the price" tone="warn"/>`}</div>`)}</${Card}>`}
  ${src==='fees'&&html`<${Card} title="2. Visit and boat movement"><div className="form"><${Field} label="Boat / vessel" id="pt-b"><${Inp} id="pt-b" value=${f.boat} onChange=${set('boat')} placeholder="Name of the boat"/></${Field}><${Field} label="Registration" id="pt-rg"><${Inp} id="pt-rg" value=${f.reg} onChange=${set('reg')} placeholder="e.g. LFB 3817"/></${Field}><${Field} label="Captain" id="pt-cp"><${Inp} id="pt-cp" value=${f.captain} onChange=${set('captain')} placeholder="Name of the boat captain"/></${Field}><${Field} label="Visit date" id="pt-d"><${Inp} id="pt-d" type="date" value=${f.visit} onChange=${set('visit')}/></${Field}>
   <${Field} label="Moved from (BMU, optional)" id="pt-fb"><${Sel} id="pt-fb" value=${f.bmu} onChange=${set('bmu')} opts=${[['','Not stated'],...BMUS.map(b=>[b.id,b.name]),['other','Other (type the name)']]}/></${Field}>${f.bmu==='other'&&html`<${Field} label="From, name" id="pt-fo"><${Inp} id="pt-fo" value=${f.bmuOther} onChange=${set('bmuOther')}/></${Field}>`}
   <${Field} label="Destination (moved to)" id="pt-ds"><${Inp} id="pt-ds" value=${f.dest} onChange=${set('dest')}/></${Field}>
   <${Field} label="Activity" id="pt-ac"><${Sel} id="pt-ac" value=${f.act} onChange=${set('act')} opts=${['Snorkelling','Diving','Boat trip','Beach visit','Research','Filming','Other']}/></${Field}>
   <${Field} label="Visitor type" id="pt-vt"><${Sel} id="pt-vt" value=${f.vtype} onChange=${set('vtype')} opts=${VTYPES}/></${Field}>${f.vtype==='other'&&html`<${Field} label="Say what kind" id="pt-vo"><${Inp} id="pt-vo" value=${f.vother} onChange=${set('vother')}/></${Field}>`}
   <${Field} label="Category" id="pt-ct"><${Sel} id="pt-ct" value=${f.cat||autoCat} onChange=${set('cat')} opts=${['Local','Domestic','International']}/></${Field}><${Field} label="Nationality" id="pt-nt"><${Inp} id="pt-nt" value=${f.nat} onChange=${set('nat')}/></${Field}>
   <${Field} label=${'Number of guests'+(people?' (from the categories: '+people+')':'')} id="pt-gu"><${Inp} id="pt-gu" type="number" value=${f.guests} onChange=${set('guests')} placeholder=${String(people||1)}/></${Field}></div></${Card}>`}
  <${Card} title=${src==='fees'?'3. Payer details':'2. Payer details'}><div className="form"><${Field} label="Full name" id="pt-n"><${Inp} id="pt-n" value=${f.name} onChange=${set('name')}/></${Field}><${Field} label=${how==='stk'?'M-Pesa phone (07… or 254…)':'Phone (optional)'} id="pt-p"><${Inp} id="pt-p" type="tel" value=${f.phone} onChange=${set('phone')} placeholder="0712 345 678"/></${Field}><${Field} label="Payer WhatsApp number (the receipt is sent here)" id="pt-wa"><${Inp} id="pt-wa" type="tel" value=${f.whatsapp} onChange=${set('whatsapp')} placeholder="Leave empty to use the phone number. Any country, e.g. +44 7700 900123"/></${Field}><${Field} label="Email (receipt copy, optional)" id="pt-e" wide=${true}><${Inp} id="pt-e" type="email" value=${f.email} onChange=${set('email')}/></${Field}></div></${Card}></div>
 <div><${Card} title=${src==='fees'?'4. How they pay':'3. How they pay'}>
  <div className="howpay" role="radiogroup" aria-label="How they pay">${HOW.map(([k,t,s])=>html`<button key=${k} type="button" role="radio" aria-checked=${how===k} className=${'howbtn'+(how===k?' on':'')} onClick=${()=>setHow(k)}><b>${t}</b><small>${s}</small></button>`)}</div>
  ${(how==='till'||how==='bank')&&html`<div style=${{marginTop:12}}><${Field} label=${how==='bank'?'Bank reference or transaction number':'M-Pesa confirmation code'} id="pt-r"><${Inp} id="pt-r" value=${f.ref} onChange=${set('ref')} placeholder=${how==='bank'?'e.g. FT26343ABCD':'e.g. QJK1ABC2DE'}/></${Field}>
   <details className="paste"><summary>Paste the M-Pesa or bank message to fill this in</summary><textarea rows="3" value=${sms} onChange=${e=>setSms(e.target.value)} placeholder="Paste the confirmation SMS here"/><${Btn} onClick=${readSms} disabled=${!sms.trim()}>Read message</${Btn}></details>
   <${Notice} tone="info" title="Needs approval">This is saved as waiting. ${canBook?html`Once you see the money on the ${how==='bank'?'bank statement':'till statement'}, approve it and the receipt is issued.`:'The administrator or finance officer checks it on the statement and approves it, then the receipt is issued.'} A reference can only be used once.</${Notice}></div>`}
  <p style=${{margin:'16px 0 4px',fontSize:20}}><b>Total ${KES(total)}</b>${src==='donate'&&f.cur!=='KES'&&html`<small className="muted"> · ${f.cur} ${f.amount||0} at ${cfg.rates[f.cur]} KES</small>`}${src==='fees'&&feeTotal>0&&html`<small className="muted"> · USD prices at ${rate} KES</small>`}</p>
  <div className="btnrow"><${Btn} kind="primary" disabled=${busy||total<(src==='fees'?1:100)} onClick=${submit}>${busy?'Please wait…':how==='stk'?'Send M-Pesa request':how==='cash'?'Record cash and issue receipt':'Save and wait for approval'}</${Btn}></div></${Card}>
  <${Card} title="How this works"><ul className="plain"><li>The total is worked out by the server from the price list, not from this screen.</li><li>M-Pesa requests and cash are receipted straight away. Bank and till payments wait for approval.</li><li>After payment you can preview, print, WhatsApp (any country) or email the receipt.</li></ul></${Card}></div></div>`;
};

/* verify a receipt: scan the QR code, or type a number, name, phone or boat */
const loadJsQR=()=>window.jsQR?Promise.resolve(window.jsQR):new Promise((ok,no)=>{const s=document.createElement('script');s.src='https://cdnjs.cloudflare.com/ajax/libs/jsQR/1.4.0/jsQR.min.js';s.onload=()=>window.jsQR?ok(window.jsQR):no(new Error('Scanner not available'));s.onerror=()=>no(new Error('Could not load the scanner. Check the internet connection.'));document.head.appendChild(s);});
const readQrFrom=async(src,w,h)=>{ // returns the text of a QR code in an image or video frame, or ''
 if('BarcodeDetector' in window){try{const d=new BarcodeDetector({formats:['qr_code']});const r=await d.detect(src);if(r&&r[0])return r[0].rawValue||'';return '';}catch(e){/* fall back */}}
 const jq=await loadJsQR();const c=document.createElement('canvas');c.width=w;c.height=h;const x=c.getContext('2d',{willReadFrequently:true});x.drawImage(src,0,0,w,h);const id=x.getImageData(0,0,w,h);const q=jq(id.data,w,h,{inversionAttempts:'attemptBoth'});return q?q.data:'';
};
const PayScan=({onText,onClose})=>{
 const vid=useRef(null);const [msg,setMsg]=useState('Starting the camera…');const [err,setErr]=useState('');
 useEffect(()=>{let stream=null,stop=false,t=null;
  (async()=>{
   if(!navigator.mediaDevices||!navigator.mediaDevices.getUserMedia){setErr('This browser cannot open the camera here. Use “Take or choose a photo” instead.');return;}
   try{stream=await navigator.mediaDevices.getUserMedia({video:{facingMode:{ideal:'environment'},width:{ideal:1280}},audio:false});}catch(e){setErr('The camera is blocked. Allow camera access for this site, or use “Take or choose a photo”.');return;}
   if(stop){stream.getTracks().forEach(x=>x.stop());return;}
   const v=vid.current;v.srcObject=stream;await v.play().catch(()=>{});setMsg('Point the camera at the QR code on the receipt.');
   const tick=async()=>{if(stop)return;try{if(v.videoWidth){const txt=await readQrFrom(v,v.videoWidth,v.videoHeight);if(txt){stop=true;stream.getTracks().forEach(x=>x.stop());onText(txt);return;}}}catch(e){setErr(e.message);return;}t=setTimeout(tick,250);};tick();
  })();
  return()=>{stop=true;clearTimeout(t);if(stream)stream.getTracks().forEach(x=>x.stop());};},[]);
 const photo=async e=>{const f=e.target.files&&e.target.files[0];if(!f)return;setMsg('Reading the photo…');try{const bmp=await createImageBitmap(f);const txt=await readQrFrom(bmp,bmp.width,bmp.height);if(txt)onText(txt);else{setErr('No QR code found in that photo. Try again closer, with good light.');}}catch(x){setErr(x.message||'Could not read the photo.');}};
 return html`<${Modal} open=${true} onClose=${onClose} title="Scan receipt QR code">
  <div style=${{background:'#000',borderRadius:12,overflow:'hidden',minHeight:200}}><video ref=${vid} playsInline muted style=${{width:'100%',display:'block',maxHeight:'55vh',objectFit:'cover'}}/></div>
  <p className="muted" aria-live="polite">${err||msg}</p>
  <label className="btn" style=${{display:'inline-block',cursor:'pointer'}}>Take or choose a photo<input type="file" accept="image/*" capture="environment" onChange=${photo} style=${{display:'none'}}/></label>
  <${Btn} onClick=${onClose}>Cancel</${Btn}></${Modal}>`;
};
const PayVerify=({onChanged,gate})=>{
 const [q,setQ]=useState('');const [rows,setRows]=useState(null);const [busy,setBusy]=useState(false);const [open,setOpen]=useState(null);const [note,setNote]=useState('');const [scan,setScan]=useState(false);
 const run=async text=>{if(!text||!text.trim())return;setBusy(true);try{const o=await api('GET','/payments/lookup?q='+encodeURIComponent(text.trim()));setRows(o.matches);}catch(e){toast(e.message);}setBusy(false);};
 const find=()=>run(q);
 const scanned=t=>{setScan(false);setQ(t);run(t);};
 const ok=async p=>{try{const o=await api('POST','/payments/'+p.reference+'/verify-visit',{note});toast(o.already?'This receipt was already confirmed':'Confirmed. They may proceed.');setNote('');await run(q);onChanged&&onChanged();}catch(e){toast(e.message);}};
 const [today,setToday]=useState([]);
 useEffect(()=>{api('GET','/payments').then(o=>setToday(((o.payments||[]).filter(p=>p.status==='success'&&p.source==='fees'&&!p.visit_ok_at)).slice(0,30))).catch(()=>{});},[rows]);
 return html`<div><${Card} title="Verify a receipt" sub="Scan the QR code on the receipt, or search by receipt number, name, phone or boat.">
  <div className="btnrow"><${Btn} kind="primary" icon="eye" onClick=${()=>setScan(true)}>Scan QR code</${Btn}></div>
  <div style=${{display:'flex',gap:8,flexWrap:'wrap',marginTop:10}}><input aria-label="Receipt number, link, name, phone or boat" style=${{flex:'1 1 240px'}} value=${q} onChange=${e=>setQ(e.target.value)} onKeyDown=${e=>e.key==='Enter'&&find()} placeholder="PC-2026-000123, name, phone or boat"/><${Btn} onClick=${find} disabled=${busy}>Search</${Btn}></div>
  ${rows&&!rows.length&&html`<${Notice} tone="warn" title="No valid receipt found">Check the number or try the name, phone or boat. Do not let the visitor proceed until it is confirmed or they pay.</${Notice}>`}
  ${(rows||[]).map(p=>html`<div key=${p.reference} className="card" style=${{marginTop:12,borderLeft:'4px solid '+(p.status==='success'?(p.visit_ok_at?'#b7791f':'#15803d'):'#b3261e')}}>
   <div className="btnrow"><${Chip} t=${p.status==='success'?(p.visit_ok_at?'Already confirmed':'Valid and paid'):(PAYSTAT[p.status]||[p.status])[0]} tone=${p.status==='success'?(p.visit_ok_at?'warn':'good'):'crit'}/></div>
   <h3 style=${{margin:'8px 0 2px'}}>${p.receipt_no||'No receipt'} · ${payAmt(p.amount,p.currency)}</h3>
   <${KV} rows=${[['Paid by',p.payer_name||'—'],['Boat',p.vessel||'—'],['Visit date',p.visit_date||'—'],['Visitors',(p.items||[]).map(i=>i.group+' '+i.label+' ×'+i.qty).join('; ')||p.purpose||'—'],['Paid',payDT(p.paid_at)],...(p.visit_ok_at?[['Confirmed',payDT(p.visit_ok_at)+' by '+p.visit_ok_name]]:[])]}/>
   ${p.status==='success'&&!p.visit_ok_at&&html`<${Field} label="Note (optional)" id=${'vn'+p.reference}><${Inp} id=${'vn'+p.reference} value=${note} onChange=${setNote} placeholder="e.g. 3 adults, 1 child checked"/></${Field}><div className="btnrow"><${Btn} kind="primary" onClick=${()=>ok(p)}>Confirm and let them proceed</${Btn}>${!gate&&html`<${Btn} onClick=${()=>setOpen(p.reference)}>Open full record</${Btn}>`}</div>`}
   ${p.status==='success'&&p.visit_ok_at&&html`<${Notice} tone="warn" title="Check before admitting">This receipt was already used on ${payDT(p.visit_ok_at)}. Ask for a new receipt if this is a different visit.</${Notice}>`}</div>`)}</${Card}>
  ${!rows&&today.length>0&&html`<${Card} title="Paid and not yet confirmed" sub="Tap one to check it."><${Table} rows=${today} onRow=${p=>{setQ(p.receipt_no);run(p.receipt_no);}} cols=${[{h:'Receipt',k:'receipt_no'},{h:'Boat',k:'vessel'},{h:'Visit',k:'visit_date'},{h:'Visitors',r:p=>(p.items||[]).reduce((a,i)=>a+i.qty,0)}]}/></${Card}>`}
  ${scan&&html`<${PayScan} onText=${scanned} onClose=${()=>setScan(false)}/>`}
  ${open&&html`<${PayDrawer} pref=${open} onClose=${()=>setOpen(null)} onChanged=${onChanged} canBook=${false}/>`}</div>`;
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
  <${PayDrawer} pref=${open} onClose=${()=>setOpen(null)} onChanged=${load} canBook=${canBook}/></div>`;
};

const Payments=()=>{
 const {role}=useApp();const canBook=role==='admin'||role==='tourfin';const canTake=canBook;
 const [tab,setTab]=useState('list');const [rows,setRows]=useState([]);const [q,setQ]=useState('');const [st,setSt]=useState('all');const [src,setSrc]=useState('');const [df,setDf]=useState('');const [dt,setDt]=useState('');const [open,setOpen]=useState(null);const [busy,setBusy]=useState(false);
 const load=useCallback(async()=>{setBusy(true);try{const o=await api('GET','/payments?status='+st+(src?'&source='+src:'')+(q?'&q='+encodeURIComponent(q):'')+(df?'&from='+df:'')+(dt?'&to='+dt:''));setRows(o.payments);}catch(e){toast(e.message);}setBusy(false);},[st,src,q,df,dt]);
 useEffect(()=>{const t=setTimeout(load,q?350:0);return()=>clearTimeout(t);},[st,src,q]);
 useEffect(()=>{if(tab!=='list')return;const t=setInterval(load,20000);return()=>clearInterval(t);},[tab,st,src,q]);
 const paid=rows.filter(r=>r.status==='success');const waitN=rows.filter(r=>r.status==='awaiting').length;const review=rows.filter(r=>r.status==='mismatch').length;
 const tabs=[['list','Online payments'],...(canTake?[['take','Take a payment']]:[]),['verify','Verify a receipt'],['rep','Finance history & reports']];
 return html`<div><${PageHead} title="Payments & Receipts" sub="Website payments, M-Pesa requests and receipts. The same records feed the Ledger and Reports."/>
  ${review>0&&html`<${Notice} tone="warn" title=${review+' payment'+(review>1?'s':'')+' need review'}>The amount Paystack received did not match what was started. Check with Paystack before issuing a receipt.</${Notice}>`}
  ${waitN>0&&html`<${Notice} tone="warn" title=${waitN+' bank or till payment'+(waitN>1?'s':'')+' waiting for approval'}>Open each one, check it on the statement, then approve. <button className="link" onClick=${()=>{setTab('list');setSt('awaiting');}}>Show them</button></${Notice}>`}
  <${Tabs} value=${tab} onChange=${setTab} tabs=${tabs}/>
  ${tab==='list'&&html`<${Card} title="Online payments" sub=${paid.length+' paid · '+KES(paid.reduce((a,r)=>a+r.amount,0))+' shown'} right=${html`<${Btn} onClick=${load} disabled=${busy}>${busy?'Refreshing…':'Refresh'}</${Btn}>`}>
    <div className="form"><${Field} label="Search" id="pl-q"><${Inp} id="pl-q" value=${q} onChange=${setQ} placeholder="Name, phone, receipt, email"/></${Field}><${Field} label="Status" id="pl-s"><${Sel} id="pl-s" value=${st} onChange=${setSt} opts=${[['all','All'],['awaiting','Awaiting approval'],['success','Paid'],['pending','Waiting'],['failed','Failed'],['mismatch','Needs review'],['reversed','Refunded']]}/></${Field}><${Field} label="Type" id="pl-t"><${Sel} id="pl-t" value=${src} onChange=${setSrc} opts=${[['','All'],['fees','Conservation fees'],['donate','Donations']]}/></${Field}><${Field} label="From date" id="pl-df"><${Inp} id="pl-df" type="date" value=${df} onChange=${setDf}/></${Field}><${Field} label="To date" id="pl-dt"><${Inp} id="pl-dt" type="date" value=${dt} onChange=${setDt}/></${Field}></div>
    <${Table} onRow=${p=>setOpen(p.reference)} rows=${rows} size=${25} cols=${[{h:'When',r:p=>payDT(p.paid_at||p.created_at)},{h:'Receipt',r:p=>p.receipt_no||'—'},{h:'Payer',k:'payer_name'},{h:'Type',r:p=>p.source==='fees'?'Fees · '+(p.vessel||''):'Donation'},{h:'Method',r:p=>p.method_label+(p.origin==='staff'?' (staff)':'')},{h:'Amount',r:p=>html`<b>${KES(p.amount)}</b>${p.original?html`<small className="muted"> ${p.original.currency} ${p.original.amount}</small>`:''}`},{h:'Status',r:p=>html`<${Chip} t=${(PAYSTAT[p.status]||[p.status])[0]} tone=${(PAYSTAT[p.status]||[0,'neutral'])[1]}/>`},{h:'Visit',r:p=>p.source==='fees'&&p.status==='success'?(p.visit_ok_at?'Confirmed':'Not yet'):'—'},{h:'Ledger',r:p=>p.fin_ref?'Yes':p.status==='success'?'No':''}]} empty="No payments yet."/></${Card}>`}
  ${tab==='take'&&html`<${PayTake} canBook=${canBook} onDone=${load}/>`}
  ${tab==='verify'&&html`<${PayVerify} onChanged=${load}/>`}
  ${tab==='rep'&&html`<${PayReports} canBook=${canBook}/>`}
  <${PayDrawer} pref=${open} onClose=${()=>setOpen(null)} onChanged=${load} canBook=${canBook}/></div>`;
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
const siteImg=u=>u&&u[0]==='/'&&u.indexOf('/api/')!==0?PAYSITE()+u:u;
const BLOGBLANK={title:'',excerpt:'',body:'',image:'',tags:'',author:'',status:'draft',category:'news'};
const BLOG_CATS=[['news','Latest update'],['field','Field work'],['community','Community and livelihoods'],['impact','Impact and progress']];
const catName=c=>(BLOG_CATS.find(x=>x[0]===c)||BLOG_CATS[0])[1];
/* small preview of the story text (same rules as the website: blank line = paragraph, ## heading, - bullet, **bold**, ![caption](picture)) */
const mdLite=t=>{const esc=x=>String(x).replace(/[&<>"]/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;'}[c]));const inl=x=>esc(x).replace(/\*\*(.+?)\*\*/g,'<strong>$1</strong>');const o=[];let p=[],l=[];const fp=()=>{if(p.length)o.push('<p>'+p.map(inl).join('<br>')+'</p>');p=[];},fl=()=>{if(l.length)o.push('<ul>'+l.map(x=>'<li>'+inl(x)+'</li>').join('')+'</ul>');l=[];};
 String(t||'').replace(/\r/g,'').split('\n').forEach(r=>{const x=r.trim();if(!x){fp();fl();return;}const im=/^!\[([^\]]*)\]\(((?:https:\/\/|\/)[^\s)]+)\)$/.exec(x);if(im){fp();fl();o.push('<figure><img src="'+esc(im[2])+'" alt="'+esc(im[1])+'" style="max-width:100%;border-radius:8px"/><figcaption>'+esc(im[1])+'</figcaption></figure>');return;}if(/^##\s+/.test(x)){fp();fl();o.push('<h3>'+inl(x.replace(/^##\s+/,''))+'</h3>');return;}if(/^[-*]\s+/.test(x)){fp();l.push(x.replace(/^[-*]\s+/,''));return;}fl();p.push(x);});fp();fl();return o.join('');};
const BlogEditor=({post,onClose,onSaved})=>{
 const {toast}=useApp();
 const [f,setF]=useState({...BLOGBLANK,...post});const [busy,setBusy]=useState(false);const [up,setUp]=useState(false);const [pv,setPv]=useState(false);const bodyRef=useRef(null);
 const set=k=>v=>setF(o=>({...o,[k]:v}));
 const pick=async e=>{const file=e.target.files&&e.target.files[0];if(!file)return;setUp(true);try{const r=await uploadFile(file);set('image')(r.url);}catch(x){toast(x.message);}setUp(false);e.target.value='';};
 const addPic=async e=>{const file=e.target.files&&e.target.files[0];if(!file)return;setUp(true);try{const r=await uploadFile(file);const cap=(prompt('Short caption for this picture (optional)')||'').replace(/[\[\]()]/g,'');const el=bodyRef.current;const pos=el&&typeof el.selectionStart==='number'?el.selectionStart:f.body.length;const ins='\n\n!['+cap+']('+r.url+')\n\n';setF(o=>({...o,body:o.body.slice(0,pos)+ins+o.body.slice(pos)}));toast('Picture added to the story');}catch(x){toast(x.message);}setUp(false);e.target.value='';};
 const save=async status=>{if(!f.title.trim()){toast('Add a title');return;}setBusy(true);try{const b={...f,status};const o=f.id?await api('PUT','/web/blog/'+f.id,b):await api('POST','/web/blog',b);toast(status==='published'?'Published on the website':'Saved as draft');onSaved(o.post);}catch(e){toast(e.message);}setBusy(false);};
 return html`<${Drawer} open=${true} onClose=${onClose} wide=${true} title=${f.id?'Edit post':'New post'} sub="Published posts appear on the public website blog and open as their own page"
  foot=${html`<span className="btnrow"><${Btn} onClick=${()=>save('draft')} disabled=${busy}>Save draft</${Btn}><${Btn} kind="primary" onClick=${()=>save('published')} disabled=${busy}>${f.status==='published'?'Update on website':'Publish to website'}</${Btn}></span>`}>
  <${Field} label="Title" id="bl-t" wide=${true}><${Inp} id="bl-t" value=${f.title} onChange=${set('title')}/></${Field}>
  <div className="form"><${Field} label="Where it shows on the blog page" id="bl-c"><${Sel} id="bl-c" value=${f.category} onChange=${set('category')} opts=${BLOG_CATS}/></${Field}><${Field} label="Author" id="bl-a"><${Inp} id="bl-a" value=${f.author} onChange=${set('author')} placeholder="Your name"/></${Field}></div>
  <${Field} label="Short summary (shown on the card)" id="bl-e" wide=${true}><${Inp} id="bl-e" value=${f.excerpt} onChange=${set('excerpt')}/></${Field}>
  <${Field} label="Story" id="bl-b" wide=${true}><div className="btnrow" style=${{marginBottom:6}}><${Btn} kind="small" onClick=${()=>setPv(v=>!v)}>${pv?'Back to writing':'Preview'}</${Btn}><label className="btn small" style=${{cursor:'pointer'}}>${up?'Uploading…':'Add a picture'}<input type="file" accept="image/*" onChange=${addPic} disabled=${up} style=${{display:'none'}}/></label></div>
   ${pv?html`<div className="blogpv" dangerouslySetInnerHTML=${{__html:mdLite(f.body)||'<p>Nothing written yet.</p>'}}/>`:html`<textarea id="bl-b" ref=${bodyRef} rows="14" value=${f.body} onChange=${e=>set('body')(e.target.value)} placeholder=${'Write in plain paragraphs. Leave a blank line between paragraphs.\n## Heading\n- bullet point\n**bold**\nUse Add a picture to put a photo inside the story.'}/>`}</${Field}>
  <div className="form"><${Field} label="Tags (comma separated)" id="bl-g"><${Inp} id="bl-g" value=${f.tags} onChange=${set('tags')} placeholder="Coral, Patrols"/></${Field}>${f.id&&html`<${Field} label="Page address (optional)" id="bl-s"><${Inp} id="bl-s" value=${f.slug||''} onChange=${set('slug')}/></${Field}>`}</div>
  <${Field} label="Cover photo" id="bl-i" wide=${true}>${f.image&&html`<img src=${siteImg(f.image)} alt="Cover" style=${{maxWidth:240,width:'100%',borderRadius:8,display:'block',marginBottom:6}}/>`}<input id="bl-i" type="file" accept="image/*" onChange=${pick} disabled=${up}/>${f.image&&html`<button type="button" className="link" onClick=${()=>set('image')('')}>Remove photo</button>`}</${Field}></${Drawer}>`;
};
const WebBlog=({canEdit})=>{
 const {toast}=useApp();
 const [posts,setPosts]=useState(null);const [ed,setEd]=useState(null);const [flt,setFlt]=useState('all');
 const load=useCallback(async()=>{try{setPosts((await api('GET','/web/blog')).posts);}catch(e){toast(e.message);}},[]);useEffect(()=>{load();},[]);
 const del=async p=>{if(!confirm('Delete “'+p.title+'”? It will disappear from the website.'))return;try{await api('DELETE','/web/blog/'+p.id);toast('Deleted');load();}catch(e){toast(e.message);}};
 const toggle=async p=>{try{await api('PUT','/web/blog/'+p.id,{...p,status:p.status==='published'?'draft':'published'});toast(p.status==='published'?'Taken off the website':'Published');load();}catch(e){toast(e.message);}};
 const shown=(posts||[]).filter(p=>flt==='all'||p.category===flt);
 return html`<${Card} title="Blog" sub="Every story on the public blog page comes from here. Open one to edit it, or write a new post." right=${canEdit&&html`<${Btn} kind="primary" onClick=${()=>setEd(BLOGBLANK)}>New post</${Btn}>`}>
  <${Tabs} value=${flt} onChange=${setFlt} tabs=${[['all','All ('+(posts||[]).length+')'],...BLOG_CATS.map(c=>[c[0],c[1]])]}/>
  <div className="weblist">${shown.length===0&&html`<p className="muted">${posts?'No posts here yet.':'Loading…'}</p>`}${shown.map(p=>html`<article key=${p.id} className="webitem">
   ${p.image?html`<img className="wi-img" src=${siteImg(p.image)} alt="" loading="lazy"/>`:html`<span className="wi-img wi-ph" aria-hidden="true"/>`}
   <div className="wi-main"><h4>${p.title}</h4><p className="muted small">${p.excerpt}</p>
    <div className="wi-meta"><${Chip} t=${p.status==='published'?'Published':'Draft'} tone=${p.status==='published'?'good':'neutral'}/><span className="muted small">${catName(p.category)} · ${(p.published_at||p.updated_at||'').slice(0,10)}</span></div></div>
   <div className="wi-act">${canEdit&&html`<${Btn} kind="primary small" onClick=${()=>setEd(p)}>Edit</${Btn}>`}${p.status==='published'&&html`<a className="btn small" href=${PAYSITE()+'/blog/post/?slug='+p.slug} target="_blank" rel="noopener">View</a>`}${canEdit&&html`<${Btn} kind="small" onClick=${()=>toggle(p)}>${p.status==='published'?'Unpublish':'Publish'}</${Btn}><${Btn} kind="small" onClick=${()=>del(p)}>Delete</${Btn}>`}</div></article>`)}</div>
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
const PROJBLANK={title:'',summary:'',body:'',image:'',gallery:[],highlights:'',partner:'',kind:'current',status:'Ongoing',progress:'',sort:'',visible:true};
const WebProjects=({canEdit})=>{
 const {projects:portalProjects,toast}=useApp();const [list,setList]=useState(null);const [ed,setEd]=useState(null);const [up,setUp]=useState(false);const [busy,setBusy]=useState(false);
 const load=useCallback(async()=>{try{setList((await api('GET','/web/projects')).projects);}catch(e){toast(e.message);}},[]);useEffect(()=>{load();},[]);
 const set=k=>v=>setEd(o=>({...o,[k]:v}));
 const pickImg=async e=>{const file=e.target.files&&e.target.files[0];if(!file)return;setUp(true);try{const r=await uploadFile(file);set('image')(r.url);}catch(x){toast(x.message);}setUp(false);e.target.value='';};
 const addPic=async e=>{const file=e.target.files&&e.target.files[0];if(!file)return;setUp(true);try{const r=await uploadFile(file);setEd(o=>({...o,gallery:[...(o.gallery||[]),r.url].slice(0,10)}));}catch(x){toast(x.message);}setUp(false);e.target.value='';};
 const save=async()=>{if(!ed.title.trim()){toast('Add the project title');return;}setBusy(true);try{const b={...ed,highlights:Array.isArray(ed.highlights)?ed.highlights.join('\n'):ed.highlights};if(ed.id)await api('PUT','/web/projects/'+ed.id,b);else await api('POST','/web/projects',b);toast('Saved. The website shows it right away.');setEd(null);load();}catch(e){toast(e.message);}setBusy(false);};
 const del=async p=>{if(!confirm('Delete “'+p.title+'” from the website?'))return;try{await api('DELETE','/web/projects/'+p.id);toast('Deleted');load();}catch(e){toast(e.message);}};
 const flip=async p=>{try{await api('PUT','/web/projects/'+p.id,{...p,visible:!p.visible});load();}catch(e){toast(e.message);}};
 const edit=p=>setEd({...PROJBLANK,...p,highlights:(p.highlights||[]).join('\n'),progress:p.progress==null?'':p.progress,sort:p.sort||''});
 const fromPortal=id=>{const p=(portalProjects||[]).find(x=>String(x.id)===String(id));if(!p)return;setEd(o=>({...o,title:o.title||p.name,summary:o.summary||p.desc||'',partner:o.partner||p.partner||'',portal_id:p.id}));};
 return html`<${Card} title="Projects on the website" sub="These are the projects shown on the public Projects page. Each opens its own page with the details you write here. Budgets, staff and internal notes are never shown." right=${canEdit&&html`<${Btn} kind="primary" onClick=${()=>setEd({...PROJBLANK})}>New project</${Btn}>`}>
  <div className="weblist">${(list||[]).length===0&&html`<p className="muted">${list?'No projects yet.':'Loading…'}</p>`}${(list||[]).map(p=>html`<article key=${p.id} className="webitem">
   ${p.image?html`<img className="wi-img" src=${siteImg(p.image)} alt="" loading="lazy"/>`:html`<span className="wi-img wi-ph" aria-hidden="true"/>`}
   <div className="wi-main"><h4>${p.title}</h4><p className="muted small">${p.summary}</p>
    <div className="wi-meta"><${Chip} t=${p.visible?'Shown':'Hidden'} tone=${p.visible?'good':'neutral'}/><span className="muted small">${p.kind==='future'?'Future plan':'Current project'}${p.status?' · '+p.status:''} · order ${p.sort}</span></div></div>
   <div className="wi-act">${canEdit&&html`<${Btn} kind="primary small" onClick=${()=>edit(p)}>Edit</${Btn}>`}<a className="btn small" href=${PAYSITE()+'/project/view/?slug='+p.slug} target="_blank" rel="noopener">View</a>${canEdit&&html`<${Btn} kind="small" onClick=${()=>flip(p)}>${p.visible?'Hide':'Show'}</${Btn}><${Btn} kind="small" onClick=${()=>del(p)}>Delete</${Btn}>`}</div></article>`)}</div>
  ${ed&&html`<${Drawer} open=${true} onClose=${()=>setEd(null)} wide=${true} title=${ed.id?ed.title||'Edit project':'New project'} sub="What visitors see on the website" foot=${html`<${Btn} kind="primary" onClick=${save} disabled=${busy}>${busy?'Saving…':'Save'}</${Btn}>`}>
   ${!ed.id&&(portalProjects||[]).length>0&&html`<${Field} label="Start from a portal project (optional)" id="wp-pp" wide=${true}><${Sel} id="wp-pp" value="" onChange=${fromPortal} opts=${[['','Choose to copy its name and description'],...(portalProjects||[]).map(x=>[String(x.id),x.name])]}/></${Field}>`}
   <div className="row"><${Toggle} on=${!!ed.visible} onChange=${set('visible')} label="Show this project on the website"/><span> Show on the public website</span></div>
   <${Field} label="Title" id="wp-t" wide=${true}><${Inp} id="wp-t" value=${ed.title||''} onChange=${set('title')}/></${Field}>
   <${Field} label="Short summary (shown on the card)" id="wp-s" wide=${true}><textarea id="wp-s" rows="3" value=${ed.summary||''} onChange=${e=>set('summary')(e.target.value)}/></${Field}>
   <${Field} label="Full details (shown when the project is opened)" id="wp-b" wide=${true}><textarea id="wp-b" rows="10" value=${ed.body||''} onChange=${e=>set('body')(e.target.value)} placeholder=${'Blank line between paragraphs.\n## Heading\n- bullet\n**bold**'}/></${Field}>
   <${Field} label="Key points, one per line (optional)" id="wp-h" wide=${true}><textarea id="wp-h" rows="3" value=${ed.highlights||''} onChange=${e=>set('highlights')(e.target.value)}/></${Field}>
   <div className="form"><${Field} label="Shown under" id="wp-k"><${Sel} id="wp-k" value=${ed.kind} onChange=${set('kind')} opts=${[['current','Our projects'],['future','Future plans']]}/></${Field}><${Field} label="Status" id="wp-st"><${Sel} id="wp-st" value=${ed.status||''} onChange=${set('status')} opts=${[['','—'],'Planned','Ongoing','Completed']}/></${Field}><${Field} label="Progress % (optional)" id="wp-p"><${Inp} id="wp-p" type="number" value=${ed.progress} onChange=${set('progress')}/></${Field}><${Field} label="Order on page (1 = first)" id="wp-o"><${Inp} id="wp-o" type="number" value=${ed.sort} onChange=${set('sort')}/></${Field}></div>
   <${Field} label="Partner (optional)" id="wp-pa" wide=${true}><${Inp} id="wp-pa" value=${ed.partner||''} onChange=${set('partner')}/></${Field}>
   <${Field} label="Main photo" id="wp-i" wide=${true}>${ed.image&&html`<img src=${siteImg(ed.image)} alt="Project" style=${{maxWidth:260,width:'100%',borderRadius:8,display:'block',marginBottom:6}}/>`}<input id="wp-i" type="file" accept="image/*" onChange=${pickImg} disabled=${up}/>${up&&html`<span className="muted small"> Uploading…</span>`}${ed.image&&html`<div><${Btn} kind="small" onClick=${()=>set('image')('')}>Remove photo</${Btn}></div>`}</${Field}>
   <${Field} label="More photos (up to 10)" id="wp-g" wide=${true}><div className="thumbrow">${(ed.gallery||[]).map((g,i)=>html`<span key=${g+i} className="thumb"><img src=${siteImg(g)} alt=""/><button type="button" aria-label="Remove photo" onClick=${()=>setEd(o=>({...o,gallery:o.gallery.filter((_,j)=>j!==i)}))}>×</button></span>`)}</div><input id="wp-g" type="file" accept="image/*" onChange=${addPic} disabled=${up||(ed.gallery||[]).length>=10}/></${Field}>
  </${Drawer}>`}</${Card}>`;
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
  <${Card} title="Conservation fee prices" sub="The public Fees page uses these prices. Scroll the page to reach every row, then save."><div className="feelist">${Object.entries(d.catalog).map(([id,c])=>html`<div key=${id} className="feerow"><div className="fee-l"><b>${c.label}</b><small className="muted">${c.group}</small></div><label className="fee-p"><span className="sr">${'Price '+c.label}</span><input aria-label=${'Price '+c.label} type="number" inputMode="decimal" min="0" value=${c.price} onChange=${e=>cat(id,'price',+e.target.value)}/><em>${c.currency}</em></label></div>`)}</div></${Card}>
  <${WhatsAppCard} canEdit=${canEdit}/>
  <${Card} title="Connections">${st?html`<${KV} rows=${[['Payments (Paystack)',st.paystack?(st.live?'Connected · live':'Connected · TEST mode'):'Not set up'],['Email receipts',st.email?'Ready':'Not set up (WhatsApp and the device mail app still work)'],['WhatsApp receipts (PDF)',st.whatsapp?'Ready':'Not set up (the WhatsApp link still works)'],['Public site address',st.siteUrl||'Detected from the web address'],['Portal address',st.portalUrl||'—']]}/>`:html`<p className="muted">Checking…</p>`}</${Card}>
  ${canEdit&&html`<div className="btnrow" style=${{marginTop:12}}><${Btn} kind="primary" disabled=${busy} onClick=${save}>${busy?'Saving…':'Save website settings'}</${Btn}></div>`}</div></div>`;
};

const WhatsAppCard=({canEdit})=>{
 const {toast}=useApp();const [w,setW]=useState(null);const [f,setF]=useState({phoneId:'',token:'',template:'',lang:'en'});const [busy,setBusy]=useState(false);const [chk,setChk]=useState(null);
 const load=useCallback(async()=>{try{const o=await api('GET','/whatsapp');setW(o);setF(x=>({...x,phoneId:o.phoneId||'',template:o.template||'',lang:o.lang||'en'}));}catch(e){}},[]);useEffect(()=>{load();},[]);
 const save=async()=>{setBusy(true);setChk(null);try{const o=await api('PUT','/whatsapp',{phoneId:f.phoneId,template:f.template,lang:f.lang,...(f.token?{token:f.token}:{})});setF(x=>({...x,token:''}));setW(o);if(o.configured){try{setChk(await api('POST','/whatsapp/check',{}));toast('Saved. WhatsApp is connected.');}catch(e){toast('Saved, but the check failed: '+e.message);}}else toast('Saved. Add the phone number ID and token to finish.');load();}catch(e){toast(e.message);}setBusy(false);};
 const test=async()=>{setBusy(true);try{setChk(await api('POST','/whatsapp/check',{}));}catch(e){toast(e.message);}setBusy(false);};
 if(!w||(!canEdit&&!w.configured))return null;
 return html`<${Card} title="WhatsApp receipts" sub="Send receipt PDFs from Iweni's own WhatsApp Business number, instead of from each person's phone.">
  <p className="muted small">Status: <b>${w.configured?'Connected'+(w.display?' · '+w.display:'')+(w.source?' ('+w.source+')':''):'Not set up'}</b>${chk?' · verified name: '+(chk.name||'—')+', number '+(chk.number||'—'):''}</p>
  ${canEdit&&(w.fromEnv?html`<p className="muted small">These settings come from the server environment (WHATSAPP_TOKEN, WHATSAPP_PHONE_ID, WHATSAPP_TEMPLATE) and are changed there.</p>`:html`<div>
   <div className="form"><${Field} label="Phone number ID (from Meta, WhatsApp, API setup)" id="wa-p"><${Inp} id="wa-p" value=${f.phoneId} onChange=${v=>setF(o=>({...o,phoneId:v}))} placeholder="e.g. 109876543210987"/></${Field}>
   <${Field} label=${w.tokenSet?'Access token (saved — type only to replace it)':'Permanent access token'} id="wa-t"><input id="wa-t" type="password" autoComplete="off" value=${f.token} onChange=${e=>setF(o=>({...o,token:e.target.value}))} placeholder=${w.tokenSet?'••••••••••••':'EAA…'}/></${Field}>
   <${Field} label="Receipt template name" id="wa-m"><${Inp} id="wa-m" value=${f.template} onChange=${v=>setF(o=>({...o,template:v}))} placeholder="patte_receipt"/></${Field}>
   <${Field} label="Template language" id="wa-l"><${Inp} id="wa-l" value=${f.lang} onChange=${v=>setF(o=>({...o,lang:v}))} placeholder="en"/></${Field}></div>
   <div className="btnrow"><${Btn} kind="primary" onClick=${save} disabled=${busy}>${busy?'Working…':'Save and check connection'}</${Btn}>${w.configured&&html`<${Btn} onClick=${test} disabled=${busy}>Check again</${Btn}>`}</div>
   <details style=${{marginTop:10}}><summary>How to set this up</summary><ol className="plain small">
    <li>In Meta Business (developers.facebook.com) create an app with WhatsApp, and add the Iweni number as the sending number.</li>
    <li>Copy the <b>Phone number ID</b> and create a <b>permanent access token</b> (System User) with whatsapp_business_messaging permission. Paste both above.</li>
    <li>In WhatsApp Manager, Message templates create a <b>Utility</b> template named <b>patte_receipt</b> with a <b>Document</b> header and this body: “Hello {{1}}, thank you for supporting Patte Conservation. Your receipt {{2}} for {{3}} is attached.” Wait until Meta approves it, then type its name above.</li>
    <li>Without a template, WhatsApp only delivers to people who messaged the number in the last 24 hours.</li></ol></details></div>`)}
 </${Card}>`;
};
const WebsiteAdmin=()=>{
 const {role}=useApp();const canEdit=role==='admin';const [tab,setTab]=useState('blog');
 return html`<div className="webadm"><${PageHead} title="Public Website" sub="Publish updates, approve testimonials, read feedback and choose what the public sees on patteconservation.org"/>
  <${Tabs} value=${tab} onChange=${setTab} tabs=${[['blog','Blog'],['proj','Projects'],['test','Testimonials'],['fb','Feedback'],['set','Settings']]}/>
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
