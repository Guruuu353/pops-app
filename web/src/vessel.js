/* ============ vessel log, engine hours and service alerts ============
   The log follows the paper "Vessel Log" sheet: Date, Departure time, From, To, Arrival time,
   Activity/Comments, Engine hours (one column per engine), Refuel (litres), Name.            */
const TODAY=new Date();
const MONS=['Jan','Feb','Mar','Apr','May','Jun','Jul','Aug','Sep','Oct','Nov','Dec'];
const fmtD=d=>d.getDate()+' '+MONS[d.getMonth()]+' '+d.getFullYear();
const isoD=d=>d.getFullYear()+'-'+pad(d.getMonth()+1)+'-'+pad(d.getDate());
const paperD=iso=>{const a=iso.split('-');return (+a[2])+'-'+(+a[1])+'-'+a[0];};
const toH=t=>{const s=String(t||'');const a=s.split(':');let h=+a[0]||0;const m=+(a[1]||'').slice(0,2)||0;if(/pm/i.test(s)&&h<12)h+=12;if(/am/i.test(s)&&h===12)h=0;return h+m/60;};
const addMonths=(d,m)=>{const x=new Date(d);x.setMonth(x.getMonth()+m);return x;};
const weekStart=iso=>{const d=new Date(iso+'T12:00:00');d.setDate(d.getDate()-d.getDay());return isoD(d);};
const weekLabel=ws=>{const a=new Date(ws+'T12:00:00'),b=new Date(a);b.setDate(b.getDate()+6);return a.getDate()+' '+MONS[a.getMonth()]+' to '+fmtD(b);};
const r1=n=>Math.round(n*10)/10;

/* service schedule by engine hours (maker plan). Each step has its own interval; "once" steps (first service) stop after they are done. */
const YAMAHA70_PLAN=[{every:50,once:true,name:'First service, 50 h (new engine)',tasks:'Engine oil, filter and lower unit gear oil change. After this the engine goes to 100 h services.'},{every:100,name:'100 h service (run-in engine)',tasks:'Oil change, gear oil, fuel filters, spark plugs and grease points.'},{every:300,name:'300 h major service',tasks:'Water pump replacement, thermostat and injector inspection, valve clearance.'}];
const SVC_WORKS=['Full service','Oil and filter change','Gearbox (lower unit) oil','Impeller and cooling','Fuel system and filters','Spark plugs','Anode and grease points','Propeller check','Battery and electrics','Hull and steering'];
const planOf=e=>Array.isArray(e.plan)?e.plan:(/70\s*hp/i.test(e.spec||'')?YAMAHA70_PLAN:[]);
const planSt=e=>planOf(e).map(p=>{const done=(e.done||{})[p.every];const fin=!!p.once&&done!=null;const nextAt=(done!=null?+done:0)+(+p.every||0);const left=r1(nextAt-e.hrs);return {p,fin,nextAt,left,s:fin?'ok':left<=0?'over':left<=(+e.warnH||0)?'soon':'ok'};});
const SRANK={ok:0,soon:1,over:2};
/* status of one engine against its service settings (hours or months, whichever comes first) */
const engSt=e=>{
 const since=r1(e.hrs-e.svcAt),left=r1(e.intervalH-since),due=addMonths(e.svcDate,e.intervalM),days=Math.round((due-TODAY)/864e5);
 let s='ok',why='';
 if(left<=0){s='over';why=hm(since)+' of '+e.intervalH+' h since the last service';}
 else if(days<=0&&since>0){s='over';why='service date passed on '+fmtD(due)+' and the engine has run '+hm(since)+' since the last service';}
 else if(left<=e.warnH){s='soon';why='due in '+hm(left)+' ('+hm(since)+' of '+e.intervalH+' h since the last service)';}
 else if(days<=e.warnD&&since>0){s='soon';why='due on '+fmtD(due)+' ('+days+' days)';}
 const pl=planSt(e);const worstP=pl.filter(x=>!x.fin).sort((a,b)=>a.left-b.left)[0];
 if(worstP&&SRANK[worstP.s]>SRANK[s]){s=worstP.s;why=worstP.p.name+(worstP.left<=0?' is overdue by '+hm(-worstP.left):' is due in '+hm(worstP.left))+' (at meter '+hms(worstP.nextAt)+')';}
 return {since,left,due,days,s,why,plan:pl,pct:Math.max(0,Math.min(100,Math.round(since/e.intervalH*100)))};
};
const svcAlerts=(fleet,only)=>{const o=[];Object.keys(fleet).forEach(b=>{if(only&&!only.includes(b))return;fleet[b].engines.forEach(e=>{const s=engSt(e);if(s.s!=='ok')o.push({key:b+'|'+e.id+'|'+s.s,boat:b,s:s.s,text:b+', '+e.label+': '+(s.s==='over'?'service overdue, ':'service ')+s.why});});});return o;};
const SVC_CHIP={ok:['Service OK','good'],soon:['Service due soon','warn'],over:['Service overdue','crit']};

/* ---- boats and engines are created by the Super Admin. Nothing is pre-filled. ---- */
const FLEET0={};const VLOG0=[];
const mkEngine=(id,label,spec,hrs,svcDate,o={})=>({id,label,spec,serial:o.serial||'',hrs,svcAt:hrs,svcDate,intervalH:o.intervalH||100,intervalM:o.intervalM||6,warnH:o.warnH||10,warnD:o.warnD||14});

/* ---- the paper log ---- */
const boatPlaces=name=>{const c=((window.FLEET_CFG&&window.FLEET_CFG(name))||{});return [...new Set([c.home,...(c.sites||[])].filter(Boolean))];};
const legTag=r=>r.legs>1?'Leg '+r.leg+' of '+r.legs+(r.note?': ':''):'';
/* the period printed on the form comes from the records actually entered, first to last date */
const recLabel=(rows,ws)=>{const ds=(rows||[]).map(r=>r.date).filter(Boolean).sort();if(!ds.length)return weekLabel(ws)+' (no records yet)';const a=new Date(ds[0]+'T12:00:00'),b=new Date(ds[ds.length-1]+'T12:00:00');return ds[0]===ds[ds.length-1]?fmtD(a):a.getDate()+' '+MONS[a.getMonth()]+' to '+fmtD(b);};
const VesselLog=({boat,eng:engAll,rows,ws,tracks})=>{
 const eng=tracks?engAll:[]; /* engine meter columns only for boats that have a working hour meter */
 const list=[...rows];while(list.length<10)list.push(null);
 const prev=id=>Math.max(0,...VLOG_ALL.filter(r=>r.boat===boat&&r.date<ws&&r.m&&r.m[id]!=null).map(r=>r.m[id]));
 const run=id=>{const cur=rows.filter(r=>r.m&&r.m[id]!=null).map(r=>r.m[id]);if(!cur.length)return null;const p=prev(id);return p?r1(Math.max(...cur)-p):r1(rows.reduce((a,r)=>a+(r.dep&&r.arr?Math.max(0,toH(r.arr)-toH(r.dep)):0),0));};
 const tripTot=rows.reduce((a,r)=>a+(r.dep&&r.arr?legRun(r):0),0);
 const cumOf=(()=>{let a=0;const m=new Map();rows.forEach(r=>{if(r.dep&&r.arr)a+=legRun(r);m.set(r,a);});return m;})();
 const fuel=rows.reduce((a,r)=>a+(+r.fuel||0),0);
 return html`<div className="paper land" data-doc="vessel"><div className="pp-vh"><b>Vessel Log ${boat.toUpperCase()}</b><span title=${'Week of '+weekLabel(ws)}>From ${recLabel(rows,ws)}</span></div>
 <div className="pp-scroll"><table className="pp-t"><thead><tr><th>Date</th><th>Departure time</th><th>From</th><th>To</th><th>Arrival time</th><th>Trip time<small>hh:mm:ss</small></th><th>Activity / Comments</th>${eng.map(e=>html`<th key=${e.id}>${eng.length>1?e.label.split(' (')[0]+' meter':'Engine meter'}<small>hh:mm:ss</small></th>`)}<th>Cumulative time<small>trips added up, hh:mm:ss</small></th><th>Refuel (litres)</th><th>Name</th></tr></thead>
 <tbody>${list.map((r,i)=>html`<tr key=${i}>${r?[html`<td key="d">${paperD(r.date)}</td>`,html`<td key="a">${T12(r.dep)}</td>`,html`<td key="b">${r.from}</td>`,html`<td key="c">${r.to}</td>`,html`<td key="e">${T12(r.arr)}</td>`,html`<td key="t">${r.dep&&r.arr?hms(legRun(r)):''}</td>`,html`<td key="f">${legTag(r)}${r.note}</td>`,...eng.map(e=>html`<td key=${e.id}>${r.m&&r.m[e.id]!=null?hms(r.m[e.id]):''}</td>`),html`<td key="cu">${r.dep&&r.arr?hms(cumOf.get(r)):''}</td>`,html`<td key="g">${r.fuel}</td>`,html`<td key="h">${r.by}</td>`]:Array.from({length:10+eng.length}).map((_,k)=>html`<td key=${k}/>`)}</tr>`)}</tbody>
 <tfoot><tr><td colSpan="5">Total this week</td><td>${tripTot>0?hms(tripTot):''}</td><td/>${eng.map(e=>html`<td key=${e.id}>${run(e.id)==null?'':hms(run(e.id))}</td>`)}<td>${tripTot>0?hms(tripTot):''}</td><td>${fuel||''}</td><td/></tr></tfoot></table></div><${DocFoot} text="Generated by POps from the vessel log. Layout follows the paper Vessel Log sheet.${tracks?' Engine meter is read in tenths of an hour (0.1 h = 6 min), so it can differ by a few minutes from the clock trip time.':' This boat has no hour meter, so only the clock trip times are shown.'}"/></div>`;
};
let VLOG_ALL=[];

const EngineCard=({e,write,admin,onSvc,onCfg,onEdit,tracks})=>{
 const s=engSt(e);const c=SVC_CHIP[s.s];
 return html`<${Card} title=${e.label} sub=${e.spec+' · '+e.serial} right=${html`<${Chip} t=${c[0]} tone=${c[1]}/>`}>
 <div className="eng-big"><div><b>${hms(e.hrs)}</b><span>${tracks?'Engine hour meter (reading '+e.hrs.toFixed(1)+')':'Total run hours, added up from trip times'}</span></div><div><b>${hm(s.since)}</b><span>Run time since last service</span></div><div><b>${hm(Math.max(0,s.left))}</b><span>Time left until service</span></div></div>
 <div className=${'eng-bar '+c[1]} role="progressbar" aria-valuenow=${s.pct} aria-valuemin="0" aria-valuemax="100" aria-label=${e.label+': '+s.pct+' percent of the service interval used'}><i style=${{width:s.pct+'%'}}/><u title="Alert starts here" style=${{left:Math.max(0,Math.round((1-e.warnH/e.intervalH)*100))+'%'}}/></div>
 ${s.plan.length>0&&html`<div className="svc-plan"><h4>Service schedule by engine hours</h4>${s.plan.map(x=>html`<div key=${x.p.every} className=${'svc-step '+x.s}><div><b>${x.p.name}</b><small>${x.p.tasks}</small></div><div className="num">${x.fin?html`<${Chip} t="Done" tone="good"/>`:html`<b>${x.left<=0?'Overdue by '+hm(-x.left):'In '+hm(x.left)}</b><small>at meter ${hms(x.nextAt)}</small>`}</div></div>`)}</div>`}
 <p className="muted small">Service every ${e.intervalH} h or ${e.intervalM} months, whichever comes first. Last service ${fmtD(e.svcDate)} at meter ${hms(e.svcAt)}. Next by date: ${fmtD(s.due)} (${s.days} days). Alert ${e.warnH} h or ${e.warnD} days before.</p>
 ${s.s!=='ok'&&html`<${Notice} tone=${s.s==='over'?'crit':'warn'} title=${s.s==='over'?'Service overdue':'Service due soon'}>${s.why}. The Coxswain and the Super Admin have been alerted.</${Notice}>`}
 <div className="btnrow">${write&&html`<${Btn} kind="small primary" icon="check" onClick=${()=>onSvc(e)}>Record service</${Btn}>`}${admin&&html`<${Btn} kind="small" onClick=${()=>onCfg(e)}>Service settings</${Btn}>`}${admin&&onEdit&&html`<${Btn} kind="small" onClick=${()=>onEdit(e)}>Edit engine</${Btn}>`}</div></${Card}>`;
};

/* Work done and fuel, worked out from patrols and the vessel log. The system, not a person, decides how hard the boat has been used. */
/* ---- trip legs: one boat trip is two or more legs (outward, return). Each leg has its own from, to, left-at and reached-at times. Hours run are the sum of the legs, never the whole patrol time. ---- */
const blankLeg=(o={})=>({from:'',to:'',dep:'',arr:'',note:'',m:{},...o});
const legRun=l=>{if(!l||!l.dep||!l.arr)return 0;let d=toH(l.arr)-toH(l.dep);if(d<0)d+=24;return d;};
const legsHrs=ls=>(ls||[]).reduce((a,l)=>a+legRun(l),0);
const cleanLegs=ls=>(ls||[]).filter(l=>l&&(l.from||l.to||l.dep||l.arr)).map(l=>({from:(l.from||'').trim(),to:(l.to||'').trim(),dep:l.dep||'',arr:l.arr||'',note:(l.note||'').trim()}));
const legLabel=(i,n)=>n<2?'':i===0?'Outward':i===n-1?'Return':'Leg '+(i+1);
const minsTxt=h=>{const m=Math.round((+h||0)*60);return m<60?m+' min':Math.floor(m/60)+' h'+(m%60?' '+String(m%60).padStart(2,'0')+' min':'');};
const hm=minsTxt; /* run time for people: hours and minutes. Hour-meter readings stay as decimal meter hours. */
const waitMin=(a,b)=>{if(!a||!a.arr||!b||!b.dep)return null;let d=toH(b.dep)-toH(a.arr);if(d<0)d+=24;return d;};
const legsRoute=ls=>{const a=cleanLegs(ls);if(!a.length)return '';const pts=[a[0].from];a.forEach(l=>pts.push(l.to));return pts.filter(Boolean).join(' → ');};
const LegsEditor=({legs,setLegs,places,pre,eng,tracks,compact})=>{
 const set=(i,k,val)=>setLegs(ls=>{const n=ls.map((l,j)=>j===i?{...l,[k]:val}:l);if(k==='to'&&n[i+1]&&!n[i+1].from)n[i+1]={...n[i+1],from:val};if(k==='from'&&i===0&&n.length>1&&!n[n.length-1].to)n[n.length-1]={...n[n.length-1],to:val};return n;});
 const setM=(i,id,val)=>setLegs(ls=>ls.map((l,j)=>j===i?{...l,m:{...(l.m||{}),[id]:val}}:l));
 const add=()=>setLegs(ls=>{const last=ls[ls.length-1]||blankLeg();const first=ls[0]||blankLeg();return [...ls,blankLeg({from:last.to||'',to:ls.length===1?first.from:''})];});
 const del=i=>setLegs(ls=>ls.length>1?ls.filter((_,j)=>j!==i):ls);
 const n=legs.length;
 return html`<div className="legs wide" id=${pre+'legs'}>${legs.map((l,i)=>html`<div key=${i} className="leg"><div className="leg-h"><b>${legLabel(i,n)||'Trip'}${n>1?'':''}</b><span className="muted small">${legRun(l)>0?'Boat run: '+minsTxt(legRun(l)):''}</span>${n>1&&html`<button type="button" className="link" id=${pre+'lg-del'+i} onClick=${()=>del(i)}>Remove leg</button>`}</div>
  <div className="leg-g"><${Field} label="From" id=${pre+'lf'+i}><${Inp} id=${pre+'lf'+i} list=${pre+'lp'} value=${l.from} onChange=${val=>set(i,'from',val)}/></${Field}>
  <${Field} label="To" id=${pre+'lt'+i}><${Inp} id=${pre+'lt'+i} list=${pre+'lp'} value=${l.to} onChange=${val=>set(i,'to',val)}/></${Field}>
  <${Field} label="Left at" id=${pre+'ld'+i}><${Tm12} id=${pre+'ld'+i} value=${l.dep} onChange=${val=>set(i,'dep',val)} label="Left at"/></${Field}>
  <${Field} label="Reached at" id=${pre+'la'+i}><${Tm12} id=${pre+'la'+i} value=${l.arr} onChange=${val=>set(i,'arr',val)} label="Reached at"/></${Field}>
  ${eng&&eng.length>0&&!compact&&eng.map(e=>html`<${Field} key=${e.id} label=${(eng.length>1?e.label.split(' (')[0]:'Engine')+' hour meter on arrival'+(tracks?(i===n-1?' (required)':' (optional)'):' (optional)')} id=${pre+'lm'+i+e.id}><${Inp} id=${pre+'lm'+i+e.id} type="number" step="0.1" value=${(l.m&&l.m[e.id])||''} onChange=${val=>setM(i,e.id,val)}/></${Field}>`)}
  <${Field} label="Note for this leg" id=${pre+'ln'+i} wide=${true}><${Inp} id=${pre+'ln'+i} value=${l.note||''} onChange=${val=>set(i,'note',val)} placeholder="Landed at the jetty, loaded fuel, rough sea"/></${Field}></div>
  ${i<n-1&&waitMin(l,legs[i+1])!=null&&html`<p className="leg-w muted small">Time at ${l.to||'the stop'}: ${minsTxt(waitMin(l,legs[i+1]))}</p>`}</div>`)}
 <datalist id=${pre+'lp'}>${(places||[]).map(x=>html`<option key=${x} value=${x}/>`)}</datalist>
 <div className="btnrow"><${Btn} kind="small" id=${pre+'lg-add'} onClick=${add}>${n===1?'Add return trip':'Add another leg'}</${Btn}><span className="muted small">Total boat run: <b>${minsTxt(legsHrs(legs))}</b>${n>1?' over '+n+' legs':''}</span></div></div>`;
};
const hoursOfPatrol=p=>{const lh=legsHrs(p.boatLegs);if(lh>0)return lh;if(+p.secs>0)return p.secs/3600;const a=String(p.start||'').match(/^(\d{1,2}):(\d{2})/),b=String(p.end||'').match(/^(\d{1,2}):(\d{2})/);if(!a||!b)return 0;let h=(+b[1]+b[2]/60)-(+a[1]+a[2]/60);if(h<0)h+=24;return h;};
/* a patrol's hours are measured only when the phone tracked it. Times typed in from a paper log or an import are reported, not measured. */
const hoursMeasured=p=>+p.secs>0||(!!p.boatVerified&&legsHrs(p.boatLegs)>0);
/* hours the engine itself recorded: the hour meter moved between readings in the window. Only boats with a working meter. */
const meterHrs=(name,fb,vlog,days,now)=>{
 if(!(fb&&fb.meta&&fb.meta.trackHours))return null;
 const from=isoD(new Date(now-days*864e5));const rows=vlog.filter(r=>r.boat===name&&!r.draft&&r.m);let best=null;
 (fb.engines||[]).forEach(e=>{
  const rs=rows.filter(r=>r.m[e.id]!=null&&r.m[e.id]!=='').sort((a,b)=>(a.date+(a.dep||'')).localeCompare(b.date+(b.dep||'')));
  const inW=rs.filter(r=>r.date>=from);if(!inW.length)return;
  const before=rs.filter(r=>r.date<from);const base=before.length?+before[before.length-1].m[e.id]:null;
  const vals=inW.map(r=>+r.m[e.id]);const lo=base!=null?base:(vals.length>1?Math.min(...vals):null);if(lo==null)return;
  const d=Math.max(0,Math.max(...vals)-lo);best=best==null?d:Math.max(best,d);});
 return best==null?null:r1(best);
};
const boatUsage=(name,patrols,vlog,days,now=Date.now(),fb=null)=>{
 const from=isoD(new Date(now-days*864e5));
 const ps=patrols.filter(p=>p.boat===name&&!p.boatExt&&['Completed','Active','Paused','Draft'].includes(p.status)&&(p.iso||'')>=from);
 const fuelP=ps.reduce((a,p)=>a+(+p.fuel||0),0);
 const fuelV=vlog.filter(r=>r.boat===name&&!r.draft&&!r.patrol&&r.date>=from).reduce((a,r)=>a+(+r.fuel||0),0);
 const hrsGps=ps.filter(hoursMeasured).reduce((a,p)=>a+hoursOfPatrol(p),0),hrsRep=ps.filter(p=>!hoursMeasured(p)).reduce((a,p)=>a+hoursOfPatrol(p),0);
 const hrsMeter=meterHrs(name,fb,vlog,days,now);
 const trip=hrsGps+hrsRep,hrs=hrsMeter!=null?hrsMeter:trip,measured=hrsMeter!=null?hrsMeter:hrsGps;
 const basis=hrsMeter!=null?'meter':hrsRep===0&&hrsGps>0?'gps':hrsGps>0?'mixed':trip>0?'reported':'none';
 const km=ps.reduce((a,p)=>a+patrolKm(p),0);const fuel=fuelP+fuelV;
 const all=patrols.filter(p=>p.boat===name&&!p.boatExt&&['Completed','Active','Paused','Draft'].includes(p.status)).map(p=>p.iso||'').concat(vlog.filter(r=>r.boat===name&&!r.draft).map(r=>r.date)).filter(Boolean).sort();
 const lastUse=all.length?all[all.length-1]:'';
 const idle=lastUse?Math.floor((now-new Date(lastUse+'T12:00:00'))/864e5):null;
 return {list:ps.slice().sort((a,b)=>(b.iso||'').localeCompare(a.iso||'')),trips:ps.length,hrs:r1(hrs),measured:r1(measured),trip:r1(trip),hrsMeter,hrsRep:r1(hrsRep),basis,km:r1(km),fuel:r1(fuel),lph:hrs>0.5&&fuel>0?r1(fuel/hrs):null,lpk:km>1&&fuel>0?Math.round(fuel/km*100)/100:null,lastUse,idle};
};
const BASIS_TXT={meter:'From the engine hour meter',gps:'Measured by GPS',mixed:'Part GPS, part reported times',reported:'Reported trip times, not measured',none:''};
const Usage=({boat,fb,patrols,vlog,settings})=>{
 const {openAt,can}=useApp();
 const heavyH=+(settings&&settings.heavyHrs14)||30,idleD=+(settings&&settings.idleDays)||14,now=Date.now();
 const u14=boatUsage(boat,patrols,vlog,14,now,fb),u60=boatUsage(boat,patrols,vlog,60,now,fb),u30=boatUsage(boat,patrols,vlog,30,now,fb);
 const notes=[];const heavy=u14.measured>=heavyH,highRep=!heavy&&u14.hrs>=heavyH;
 if(heavy)notes.push(['crit','Heavy use: '+hm(u14.measured)+' '+(u14.hrsMeter!=null?'on the engine hour meter':'tracked by GPS')+' in the last 14 days. Service will come sooner than the calendar.']);
 if(highRep)notes.push(['info','Trip times add up to '+hm(u14.hrs)+' in 14 days, but they were entered from paper logs or an import. There is no GPS route or engine meter to confirm them, so POps does not call the boat overworked. Confirm the trips in the vessel log with the hour meter reading.']);
 const tracks=!!(fb.meta&&fb.meta.trackHours);
 if(tracks&&u14.hrsMeter!=null&&u14.hrsRep>=5&&u14.hrsRep>u14.hrsMeter*3+2)notes.push(['warn','The hour meter moved '+hm(u14.hrsMeter)+' but reported trip times add up to '+hm(u14.hrsRep)+'. Either the meter is not read at arrival or the trip times include time the engine was off. Check the trips below.']);
 if(tracks&&u14.hrsMeter==null&&u14.hrsRep>=5)notes.push(['warn','No hour meter reading was entered in the last 14 days while trip times add up to '+hm(u14.hrsRep)+'. Add the trips to the vessel log with the meter reading so engine hours and service stay correct.']);
 if(u14.trips===0&&(u14.idle==null||u14.idle>=idleD))notes.push(['warn',u14.idle==null?'No trips recorded for this boat yet.':'Idle for '+u14.idle+' days. Run the engine and check fuel, battery and the hull before the next patrol. Service is not counted as due just because time passed.']);
 if(u60.lph&&u14.lph&&u14.hrs>=2&&u14.lph>u60.lph*1.4&&u14.basis!=='reported')notes.push(['warn','Fuel use per hour is '+Math.round((u14.lph/u60.lph-1)*100)+'% above the 60-day average. Check for a leak, a fouled hull or fuel taken out.']);
 if(u14.fuel>0&&u14.trips===0)notes.push(['warn','Fuel was recorded ('+u14.fuel+' L) but no trip was recorded in the last 14 days.']);
 const m30=u30.hrsMeter!=null?u30.hrsMeter:u30.hrsGps,perDay=m30/30;
 const engs=(fb.engines||[]).map(e=>{const st=engSt(e);const eta=perDay>0.02&&st.left>0?Math.ceil(st.left/perDay):null;return {e,st,eta};});
 const chip=heavy?['Heavy use','crit']:highRep?['High reported use','warn']:u14.trips?['In use','good']:['Idle','warn'];
 const canP=!!can('patrols');
 return html`<${Card} title="Work done and fuel" sub="Worked out by the system from patrols and the vessel log. Hours are only counted as heavy use when the engine meter or GPS measured them." right=${html`<${Chip} t=${chip[0]} tone=${chip[1]}/>`}>
 <div className="kpis small"><${Kpi} label="Trips, last 14 days" value=${String(u14.trips)}/><${Kpi} label="Hours run, 14 days" value=${hm(u14.hrs)} note=${BASIS_TXT[u14.basis]}/><${Kpi} label="Distance, 14 days" value=${u14.km>0?fmtKm(u14.km):'—'} note=${u14.km>0?'':'No GPS route recorded'}/><${Kpi} label="Fuel, 14 days" value=${u14.fuel>0?u14.fuel+' L':'—'} note=${u14.lph?u14.lph+' L per hour':u14.fuel>0?'':'No fuel recorded'}/><${Kpi} label="Last used" value=${u14.lastUse?(u14.idle===0?'Today':u14.idle+' d ago'):'Never'} note=${u14.lastUse||''}/></div>
 ${notes.map((n,i)=>html`<${Notice} key=${i} tone=${n[0]==='crit'?'warn':n[0]==='info'?'info':'info'} title=${n[0]==='crit'?'Overworked':n[0]==='info'?'Reported, not measured':'Check'}>${n[1]}</${Notice}>`)}
 <h3 className="mini-h">Trips with this boat (last 60 days)</h3>${canP&&u60.list.length>0&&html`<p className="muted small">Tap a trip to open its patrol. <button type="button" className="link" id="boat-allpat" onClick=${()=>openAt('patrols',null,{boat})}>Open all patrols with ${boat}</button></p>`}<${Table} exp=${'Trips - '+boat} empty="No patrol trips with this boat yet." onRow=${canP?(p=>openAt('patrols',p.id)):undefined} cols=${[{h:'Patrol',k:'id',cls:'mono'},{h:'Date',r:p=>p.date||p.iso},{h:'Time',r:p=>(p.start||'—')+' to '+(p.end||'—')},{h:'Time run',cls:'num',r:p=>hm(hoursOfPatrol(p))+(legsHrs(p.boatLegs)>0?(p.boatVerified?' (legs, verified)':' (legs)'):hoursMeasured(p)?'':' (reported)')},{h:'Distance',cls:'num',r:p=>patrolKm(p)>0?fmtKm(patrolKm(p)):'—'},{h:'Moving / stopped',r:p=>p.moveSec?secTxt(p.moveSec)+' / '+secTxt(p.stopSec):'—'},{h:'Avg / top km/h',r:p=>p.avgKmh?p.avgKmh+' / '+p.maxKmh:'—'},{h:'Fuel (L)',cls:'num',r:p=>p.fuel||'—'}]} rows=${u60.list}/>
 ${engs.length>0&&html`<ul className="sharelist">${engs.map(({e,st,eta})=>html`<li key=${e.id}><span>${e.label}: ${hm(st.since)} of ${e.intervalH} h since the last service</span><b>${eta?'At the last 30 days of measured use, service in about '+eta+' day'+(eta===1?'':'s'):st.left<=0?'Service now':m30>0?'Service not due':'No measured hours lately, so no service date is forced'}</b></li>`)}</ul>`}
 <small className="muted">Service is decided by the engine hour meter. Trip times from paper logs are shown but never count as heavy use until confirmed. Limits: heavy use at ${heavyH} h in 14 days, idle check after ${idleD} days (Settings & Permissions).</small></${Card}>`;
};

const Boats=()=>{
 const {role,can,log,toast,fleet,setFleet,vlog,setVlog,patrols,setPatrols,settings,openAt}=useApp();
 VLOG_ALL=vlog;
 /* Boats without an hour meter: engine hours follow the trip times in the log, so any add, edit, delete or patrol change moves the totals and the service countdown */
 useEffect(()=>{if(!fleet||!vlog)return;let ch=false;const nf={...fleet};Object.keys(fleet).forEach(name=>{const fb=fleet[name];if(!fb||!fb.engines||!fb.engines.length||(fb.meta&&fb.meta.trackHours))return;
  const sum=r1(vlog.filter(v=>v.boat===name&&!v.draft&&v.dep&&v.arr).reduce((a,v)=>a+legRun(v),0));
  const engs=fb.engines.map(e=>{if(e.runSum==null)return {...e,runBase:r1(e.hrs-sum),runSum:sum};
   if(Math.abs(e.hrs-r1(e.runBase+e.runSum))>0.06)return {...e,runBase:r1(e.hrs-sum),runSum:sum};
   if(Math.abs(sum-e.runSum)>0.001)return {...e,hrs:Math.max(0,r1(e.runBase+sum)),runSum:sum};
   return e;});
  if(engs.some((e,i)=>e!==fb.engines[i])){nf[name]={...fb,engines:engs};ch=true;}});
  if(ch)setFleet(()=>nf);},[vlog,fleet]);
 const me=ROLES[role].user;const pwa=!!window.POPS_PWA;
 const boats=role==='cox'?BOATS.filter(b=>b.cox===me):BOATS;
 const write=can('boats')==='w'||can('boats')==='s';const admin=role==='admin';
 const [boatSel,setBoat]=useState('');const boat=boatSel&&fleet[boatSel]?boatSel:(boats[0]?boats[0].name:'');
 const fb=fleet[boat]||{engines:[],svc:[],meta:{}};const eng=fb.engines;const tracks=!!(fb.meta&&fb.meta.trackHours);
 const mine=vlog.filter(r=>r.boat===boat&&!r.draft);const drafts=vlog.filter(r=>r.boat===boat&&r.draft);
 const weeks=[...new Set(mine.map(r=>weekStart(r.date)))].sort().reverse();
 const [wk,setWk]=useState('');const ws=weeks.includes(wk)?wk:(weeks[0]||weekStart(isoD(new Date())));
 const rows=mine.filter(r=>weekStart(r.date)===ws).sort((a,b)=>(a.date+a.dep).localeCompare(b.date+b.dep));
 const host=useRef(null);
 const [oh,setOh]=useState(null);const [mk,setMk]=useState(false);const lastRow=vlog.filter(r=>r.boat===boat&&!r.draft).sort((a,b)=>(a.date+a.dep).localeCompare(b.date+b.dep)).slice(-1)[0];
 const cfg={legs:2,home:'',sites:[],askFuel:true,askDefect:true,...((fb.meta&&fb.meta.logCfg)||{})};
 const homeOf=()=>cfg.home||(lastRow&&lastRow.from)||'';
 const newLegs=()=>{const h=homeOf();return cfg.legs===1?[blankLeg({from:h})]:[blankLeg({from:h}),blankLeg({to:h})];};
 const blank=()=>({id:'',trip:'',date:isoD(new Date()),by:(lastRow&&lastRow.by)||ROLES[role].ini||'',fuel:'',def:'',patrol:'',note:'',edit:false,legs:newLegs()});const [f,setF]=useState(blank);const setLegs=fn=>setF(o=>({...o,legs:typeof fn==='function'?fn(o.legs):fn}));
 const [lc,setLc]=useState(null);
 const [sv,setSv]=useState(null);const [svf,setSvf]=useState({date:isoD(new Date()),meter:'',works:['Full service'],cost:'',by:me});
 const [cf,setCf]=useState(null);const [ab,setAb]=useState(null);const [bs,setBs]=useState(null);const [eg,setEg]=useState(null);const [sr,setSr]=useState(null);const [rs,setRs]=useState(null);
 const al=svcAlerts(fleet,boats.map(b=>b.name));
 // trips the rangers ran with this boat that the coxswain has not logged yet, and boats out on patrol right now
 const cutoff=isoD(new Date(Date.now()-30*864e5));
 const crewOf=p=>[...(p.rangers||[])].filter(Boolean).join(', ');
 const recheck=patrols.filter(p=>p.boat===boat&&!p.boatExt&&!p.boatVerified&&cleanLegs(p.boatLegs).length>0&&vlog.some(v=>v.patrol===p.id&&!v.draft&&v.editedBy==='Patrol edit')).sort((a,b)=>(b.iso+b.start).localeCompare(a.iso+a.start));
 const suggest=patrols.filter(p=>p.boat===boat&&!p.boatExt&&['Completed','Draft'].includes(p.status)&&p.end&&p.end!=='—'&&p.iso>=cutoff&&!vlog.some(v=>v.patrol===p.id)).sort((a,b)=>(b.iso+b.start).localeCompare(a.iso+a.start));
 const outNow=n=>patrols.find(p=>p.boat===n&&!p.boatExt&&['Active','Paused'].includes(p.status));
 const places=[...new Set([...(cfg.sites||[]),...vlog.filter(r=>r.boat===boat).flatMap(r=>[r.from,r.to]),...patrols.map(p=>p.area)].filter(x=>x&&x!=='—'))];
 const patFill=p=>{const fl=p.refuel!==''&&p.refuel!=null?String(p.refuel):(p.fuel!==''&&p.fuel!=null?String(p.fuel):'');const pl=cleanLegs(p.boatLegs);const h=homeOf();
  const legs=pl.length?pl.map(l=>blankLeg(l)):(p.noLegs||p.manual)?[blankLeg({from:h})]:cfg.legs===1?[blankLeg({from:h,to:p.area||'',dep:p.start||'',arr:p.end||''})]:[blankLeg({from:h,to:p.area||'',dep:p.start||''}),blankLeg({from:p.area||'',to:h,arr:p.end||''})];
  return {date:p.iso,note:'Patrol '+p.id+(crewOf(p)?', crew: '+crewOf(p):''),fuel:fl,patrol:p.id,legs};};
 const fromPatrol=p=>{setF({...blank(),...patFill(p)});setMk(true);};
 const linkable=patrols.filter(p=>p.boat===boat&&!p.boatExt&&(p.id===f.patrol||(p.iso>=isoD(new Date(Date.now()-90*864e5))&&!vlog.some(v=>v.patrol===p.id&&(v.trip||v.id)!==(f.trip||f.id))))).sort((a,b)=>(b.iso+b.start).localeCompare(a.iso+a.start));
 const pickPatrol=id=>{if(!id){setF(o=>({...o,patrol:''}));return;}const p=patrols.find(x=>x.id===id);if(!p)return;setF(o=>{const filled=o.legs.some(l=>l.dep||l.arr);const pf=patFill(p);return filled?{...o,patrol:p.id,note:o.note||pf.note,fuel:o.fuel||pf.fuel}:{...o,...pf,by:o.by,id:o.id,trip:o.trip,edit:o.edit};});};
 const loadTrip=tid=>{const rs=vlog.filter(r=>r.trip===tid||r.id===tid).sort((a,b)=>(a.leg||1)-(b.leg||1));if(!rs.length)return;const r0=rs[0];setF({...blank(),id:r0.trip?'':r0.id,trip:r0.trip||'',date:r0.date,by:r0.by,fuel:r0.fuel||'',def:r0.def||'',patrol:r0.patrol||'',note:r0.tnote!=null?r0.tnote:'',edit:!r0.draft,legs:rs.map(r=>blankLeg({from:r.from,to:r.to,dep:r.dep,arr:r.arr,note:(r.lnote!=null?r.lnote:r.note)||'',m:Object.fromEntries(Object.entries(r.m||{}).filter(([k,x])=>x!=null).map(([k,x])=>[k,String(x)]))}))});setMk(true);};
 const coxOpts=cur=>{const l=(LOOK.coxswains||[]).map(c=>c.name);if(cur&&!l.includes(cur))l.unshift(cur);return [['',l.length?'Choose coxswain':'No coxswain users yet'],...l];};
 const upd=(b,fn)=>setFleet(x=>({...x,[b]:fn(x[b])}));
 const upsert=row=>setVlog(l=>l.some(x=>x.id===row.id)?l.map(x=>x.id===row.id?row:x):[...l,row]);
 const save=(submit)=>{
  if(!f.date){toast('Enter the date');return;}
  const legs=f.legs.filter(l=>l.from||l.to||l.dep||l.arr||Object.values(l.m||{}).some(x=>x!==''&&x!=null));
  if(!legs.length){toast('Add at least one leg: where the boat went and the times');return;}
  const tid=f.trip||newId('TR');const now=new Date().toISOString();
  const rowsOf=(mm,draft)=>legs.map((l,i)=>({id:tid+'-L'+(i+1),trip:tid,leg:i+1,legs:legs.length,legLabel:legLabel(i,legs.length),boat,date:f.date,dep:l.dep,from:l.from,to:l.to,arr:l.arr,note:[l.note,f.note].filter(Boolean).join(' · '),lnote:l.note||'',tnote:f.note||'',m:mm?mm[i]:Object.fromEntries(Object.entries(l.m||{}).filter(([k,x])=>x!==''&&x!=null).map(([k,x])=>[k,+x])),fuel:i===0?f.fuel:'',by:f.by,def:i===0?f.def:'',cox:me,patrol:f.patrol||'',draft,...(draft?{}:{verifiedBy:me,verifiedAt:now}),...(f.edit&&!draft?{editedBy:me,editedAt:now}:{})}));
  let shift=null;
  const put=rows=>setVlog(l=>{let b=l.filter(x=>!(f.trip&&x.trip===f.trip)&&x.id!==f.id);if(shift&&shift.d)b=b.map(x=>x.boat===boat&&!x.draft&&(x.date+(x.dep||''))>shift.key?{...x,m:Object.fromEntries(Object.entries(x.m||{}).map(([k,v])=>[k,v==null?v:r1(v+shift.d)]))}:x);return [...b,...rows];});
  if(!submit){put(rowsOf(null,true));log('Saved vessel log entry as draft','Boats & Equipment',boat);toast('Draft saved. It does not change engine hours until you submit it.');setMk(false);setF(blank());return;}
  let prevEnd=null;
  for(let i=0;i<legs.length;i++){const l=legs[i];
   if(!l.from||!l.to){toast('Leg '+(i+1)+': enter where the boat left from and where it went');return;}
   if(!l.dep||!l.arr){toast('Leg '+(i+1)+': enter the time it left and the time it reached '+l.to);return;}
   if(legRun(l)>16){toast('Leg '+(i+1)+': a boat run of '+minsTxt(legRun(l))+' looks wrong. Check the times.');return;}
   if(prevEnd!=null){let gap=toH(l.dep)-prevEnd;if(gap<0)gap+=24;if(gap>12){toast('Leg '+(i+1)+' leaves '+minsTxt(gap)+' after leg '+i+' arrived. Check the times, or enter it as a separate trip.');return;}}
   prevEnd=toH(l.arr);}
  const mm=legs.map(()=>({}));const fin={};let bad=null;
  const oldRows=f.edit?vlog.filter(v=>(f.trip&&v.trip===f.trip)||v.id===f.id).sort((a,b)=>(a.leg||1)-(b.leg||1)):[];
  const ot=oldRows[0];const oldFin={};
  eng.forEach(e=>{const ms=oldRows.map(r=>r.m&&r.m[e.id]).filter(x=>x!=null);oldFin[e.id]=ms.length?Math.max(...ms):null;});
  const floorOf=e=>{if(!f.edit||!ot)return e.hrs;const key=ot.date+(ot.dep||'');
   const prev=vlog.filter(v=>v.boat===boat&&!v.draft&&!oldRows.includes(v)&&(v.date+(v.dep||''))<key).map(v=>v.m&&v.m[e.id]).filter(x=>x!=null);
   if(prev.length)return Math.max(...prev);
   const oldRun=oldRows.reduce((a,r)=>a+(r.dep&&r.arr?legRun(r):0),0);
   return oldFin[e.id]!=null?Math.max(0,r1(oldFin[e.id]-oldRun)):e.hrs;};
  eng.forEach(e=>{let run=floorOf(e);legs.forEach((l,i)=>{if(bad)return;let x=tracks?(l.m&&l.m[e.id]):'';const last=i===legs.length-1;
    if(x===''||x==null){if(tracks){if(last){bad={e,need:true};return;}mm[i][e.id]=null;return;}run=r1(run+legRun(l));mm[i][e.id]=run;return;}
    x=+x;if(x<run-0.05){bad={e,i,run};return;}run=x;mm[i][e.id]=x;});fin[e.id]=run;});
  if(bad&&bad.need){toast(bad.e.label+': enter the hour meter reading at the end of the trip (last leg). This boat has hour meters.');return;}
  if(bad){toast(bad.e.label+', leg '+(bad.i+1)+': the hour meter cannot be lower than the last reading, '+r1(bad.run).toFixed(1)+' h');return;}
  let delta=0;if(f.edit&&!tracks&&ot){const oR=oldRows.reduce((a,r)=>a+(r.dep&&r.arr?legRun(r):0),0);const nR=legs.reduce((a,l)=>a+(l.dep&&l.arr?legRun(l):0),0);delta=r1(nR-oR);shift={d:delta,key:ot.date+(ot.dep||'')};}
  const nf={...fleet,[boat]:{...fb,engines:eng.map(e=>({...e,hrs:f.edit&&!tracks&&ot?Math.max(0,r1(e.hrs+delta)):fin[e.id]==null?e.hrs:(f.edit&&oldFin[e.id]!=null&&e.hrs<=oldFin[e.id]+0.05)?fin[e.id]:Math.max(e.hrs,fin[e.id])}))}};
  const before=svcAlerts(fleet).map(a=>a.key);const fresh=svcAlerts(nf).filter(a=>!before.includes(a.key));
  setFleet(nf);put(rowsOf(mm,false));
  const oldPat=ot&&ot.patrol||'';
  setPatrols(l=>l.map(p=>p.id===f.patrol?{...p,boatLegs:cleanLegs(legs),boatVerified:{by:me,at:now}}:(oldPat&&p.id===oldPat&&oldPat!==f.patrol?{...p,boatVerified:undefined}:p)));
  if(f.edit){const was=oldRows.map(r=>(r.from||'')+' to '+(r.to||'')+' '+(r.dep||'')+'-'+(r.arr||'')).join('; ');log('Edited vessel log entry','Boats & Equipment',boat+' '+paperD(f.date)+'. Before: '+(ot?paperD(ot.date)+', ':'')+was+'. After: '+legs.map(l=>(l.from||'')+' to '+(l.to||'')+' '+(l.dep||'')+'-'+(l.arr||'')).join('; ')+(f.patrol?'. Linked patrol '+f.patrol:oldPat?'. Unlinked from '+oldPat:'')+'. Boat run '+minsTxt(legsHrs(legs)));toast('Entry updated for '+boat+': '+minsTxt(legsHrs(legs))+' boat run');setMk(false);setF(blank());setWk('');return;}
  log('Added vessel log entry, '+legs.length+' leg'+(legs.length>1?'s':'')+(f.def?' and reported a defect':''),'Boats & Equipment',boat+' '+paperD(f.date)+', '+legsRoute(legs)+', boat run '+minsTxt(legsHrs(legs)));
  toast(fresh.length?'Entry saved. Alert sent to the Coxswain and the Super Admin: '+fresh[0].text:'Trip saved in the vessel log for '+boat+': '+minsTxt(legsHrs(legs))+' boat run'+(f.def?'. Defect reported to the Super Admin.':''));
  setMk(false);setF(blank());setWk('');
 };
 const doSvc=()=>{const m=+svf.meter||sv.hrs;const wl=[...(svf.works||[])];if(svf.workOther&&svf.workOther.trim())wl.push(svf.workOther.trim());if(!wl.length){toast('Select at least one work done');return;}const workTxt=wl.join(', ');if(m>sv.hrs+0.05){toast('The meter at service cannot be higher than the current reading, '+sv.hrs.toFixed(1)+' h');return;}
  const d=new Date(svf.date+'T12:00:00');
  upd(boat,b=>({...b,engines:b.engines.map(e=>e.id===sv.id?{...e,svcAt:m,svcDate:d,done:{...(e.done||{}),...Object.fromEntries((svf.done||[]).map(k=>[k,m]))}}:e),svc:[{date:d,eng:sv.label,meter:m,work:workTxt+((svf.done||[]).length?' ('+planOf(sv).filter(p=>svf.done.includes(p.every)).map(p=>p.name).join(', ')+')':''),cost:svf.cost?+svf.cost:null,by:svf.by},...b.svc]}));
  log('Recorded engine service ('+workTxt+')','Boats & Equipment',boat+', '+sv.label+' at '+m.toFixed(1)+' h');toast(sv.label+' serviced. Run hours since service reset to '+r1(sv.hrs-m).toFixed(1)+'.');setSv(null);};
 const doCfg=()=>{const v={intervalH:+cf.intervalH,intervalM:+cf.intervalM,warnH:+cf.warnH,warnD:+cf.warnD,plan:planOf(cf).filter(p=>+p.every>0).map(p=>({every:+p.every,once:!!p.once,name:(p.name||'').trim()||p.every+' h service',tasks:(p.tasks||'').trim()}))};if(!(v.intervalH>0)||!(v.intervalM>0)||v.warnH<0||v.warnD<0){toast('Enter numbers above zero for the interval and zero or more for the alerts');return;}
  upd(boat,b=>({...b,engines:b.engines.map(e=>e.id===cf.id?{...e,...v}:e)}));log('Changed engine service settings','Boats & Equipment',boat+', '+cf.label+': every '+v.intervalH+' h or '+v.intervalM+' months, alert '+v.warnH+' h / '+v.warnD+' days before');toast('Service settings saved for '+cf.label);setCf(null);};
 const [pvOpen,pvView]=usePrintPreview();
 const prt=()=>pvOpen(host.current&&host.current.querySelector('.paper'),'Vessel log · '+boat,()=>log('Printed vessel log','Boats & Equipment',boat+' '+weekLabel(ws)));
 const csv=()=>{saveCSV(boat+'-vessel-log.csv',[['Date','Departure','From','To','Arrival','Trip time (hh:mm:ss)','Activity/Comments'].concat((tracks?eng:[]).map(e=>e.label+' meter (hh:mm:ss)').concat(['Cumulative trip time (hh:mm:ss)']),['Refuel (litres)','Name'])].concat((()=>{let c=0;return mine.map(r=>{if(r.dep&&r.arr)c+=legRun(r);return [paperD(r.date),r.dep,r.from,r.to,r.arr,r.dep&&r.arr?hms(legRun(r)):'',legTag(r)+(r.note||'')].concat((tracks?eng:[]).map(e=>r.m&&r.m[e.id]!=null?hms(r.m[e.id]):''),[r.dep&&r.arr?hms(c):'',r.fuel,r.by]);});})()));log('Exported vessel log CSV','Boats & Equipment',boat);toast('Vessel log exported');};
 const pdfv=()=>{const srt=mine.slice().sort((a,b)=>(a.date+(a.dep||'')).localeCompare(b.date+(b.dep||'')));const e0=eng[0];if(!previewPdf(boat+'-vessel-log-'+ws,{title:'Vessel log: '+boat,sub:'Records: '+recLabel(rows,ws)+' · Patte Conservation · Iweni LMMA',head:['Date','Departure','From','To','Arrival','Activity / comments'].concat(tracks?eng.map(e=>e.label+' hours'):['Trip time','Total run hours'],['Refuel (L)','Name']),rows:srt.map(r=>[paperD(r.date),T12(r.dep),r.from,r.to,T12(r.arr),legTag(r)+(r.note||'')].concat(tracks?eng.map(e=>r.m&&r.m[e.id]!=null?r.m[e.id]:''):[r.dep&&r.arr?minsTxt(legRun(r)):'',e0&&r.m&&r.m[e0.id]!=null?r.m[e0.id]:''],[r.fuel,r.by]))}))toast('Could not make the PDF');};
 const setM=(id,v)=>setF(o=>({...o,m:{...o.m,[id]:v}}));
 const addBoat=()=>{const n=ab.name.trim();if(!n){toast('Enter the boat name');return;}if(fleet[n]){toast('A boat with that name already exists');return;}
  const k=+ab.engines;const d=new Date();const hs=[+ab.h1||0,+ab.h2||0];const iv={intervalH:+ab.intervalH,intervalM:+ab.intervalM,warnH:+ab.warnH,warnD:+ab.warnD};
  if(!(iv.intervalH>0)||!(iv.intervalM>0)){toast('Enter the service interval');return;}
  const engines=Array.from({length:k},(_,i)=>mkEngine('E'+(i+1),k>1?'Engine '+(i+1)+(i?' (starboard)':' (port)'):'Engine',ab.spec,hs[i],d,iv));
  setFleet(f=>({...f,[n]:{meta:{reg:ab.reg,cox:ab.cox,type:ab.type,hp:ab.hp,status:'In service',defect:'None open',trackHours:ab.track,engine:ab.spec},engines,svc:[{date:d,eng:'All engines',meter:hs[0],work:'Starting reading when the boat was added',cost:null,by:me}]}}));
  log('Added boat','Boats & Equipment',n);toast(n+' added');setBoat(n);setAb(null);};
 const delBoat=async ()=>{if(!await ask('Delete the boat '+boat+' with its engines and service history? Its vessel log entries are deleted too. This is written to the audit trail.'))return;setFleet(f=>{const o={...f};delete o[boat];return o;});setVlog(l=>l.filter(x=>x.boat!==boat));log('Deleted boat','Boats & Equipment',boat);toast(boat+' deleted');setBoat('');};
 const saveBs=()=>{const nn=(bs.name||'').trim()||boat;if(nn!==boat&&fleet[nn]){toast('A boat with that name already exists');return;}
  setFleet(f=>{const o={...f};const cur={...f[boat],meta:{...f[boat].meta,reg:bs.reg,cox:bs.cox,type:bs.type,hp:bs.hp,status:bs.status,trackHours:bs.track}};if(nn!==boat)delete o[boat];o[nn]=cur;return o;});
  if(nn!==boat){setVlog(l=>l.map(x=>x.boat===boat?{...x,boat:nn}:x));setPatrols(l=>l.map(p=>p.boat===boat&&!p.boatExt?{...p,boat:nn}:p));setBoat(nn);}
  log(nn!==boat?'Renamed boat':'Changed boat settings','Boats & Equipment',(nn!==boat?boat+' to '+nn:boat)+(bs.track?', hour meters on':', hour meters off'));toast(nn!==boat?'Boat renamed. Its patrols and log entries now use the new name.':'Boat settings saved');setBs(null);};
 const doEg=()=>{const h=+eg.hrs,s=+eg.svcAt;if(!eg.label.trim()){toast('Enter the engine name');return;}if(!(h>=0)||!(s>=0)||eg.hrs===''||eg.svcAt===''){toast('Enter the hour meter and the meter at the last service');return;}if(s>h){toast('The meter at the last service cannot be higher than the current reading');return;}if(!eg.svcDate){toast('Enter the date of the last service');return;}
  upd(boat,b=>({...b,engines:b.engines.map(e=>e.id===eg.id?{...e,label:eg.label.trim(),spec:eg.spec.trim(),serial:eg.serial.trim(),hrs:h,svcAt:s,svcDate:new Date(eg.svcDate+'T12:00:00')}:e)}));
  log('Edited engine','Boats & Equipment',boat+', '+eg.label.trim()+': hour meter '+h+' h, last service at '+s+' h');toast('Engine saved. Run hours since service: '+r1(h-s).toFixed(1));setEg(null);};
 const delEng=async ()=>{if(eng.length<2){toast('A boat needs at least one engine. Delete the boat instead.');return;}if(!await ask('Delete '+eg.label+' from '+boat+'? Its service alerts stop. Old log entries keep their readings. This is written to the audit trail.'))return;
  upd(boat,b=>({...b,engines:b.engines.filter(e=>e.id!==eg.id)}));log('Deleted engine','Boats & Equipment',boat+', '+eg.label);toast(eg.label+' deleted');setEg(null);};
 const addEng=()=>{const n=eng.length+1;let id='E'+n;while(eng.some(e=>e.id===id))id=id+'x';const ne=mkEngine(id,'Engine '+n,(eng[0]&&eng[0].spec)||'',0,new Date(),{intervalH:eng[0]?eng[0].intervalH:100,intervalM:eng[0]?eng[0].intervalM:6,warnH:eng[0]?eng[0].warnH:10,warnD:eng[0]?eng[0].warnD:14});
  upd(boat,b=>({...b,engines:[...b.engines,ne]}));log('Added engine','Boats & Equipment',boat+', '+ne.label);toast('Engine added. Set its name and hours.');setEg({id,label:ne.label,spec:ne.spec,serial:'',hrs:'0',svcAt:'0',svcDate:isoD(new Date())});};
 const doSr=()=>{if(!sr.date){toast('Enter the date');return;}const m=+sr.meter;if(sr.meter===''||!(m>=0)){toast('Enter the hour meter at service');return;}
  upd(boat,b=>({...b,svc:b.svc.map((s,i)=>i===sr.i?{...s,date:new Date(sr.date+'T12:00:00'),eng:sr.eng,meter:m,work:sr.work,cost:sr.cost!==''?+sr.cost:null,by:sr.by}:s)}));
  log('Edited service record','Boats & Equipment',boat+', '+sr.eng+' '+sr.date);toast('Service record saved. To change the engine\'s current baseline, use Edit engine.');setSr(null);};
 const delSr=async i=>{const s=fb.svc[i];if(!s||!await ask('Delete the service record of '+fmtD(new Date(s.date))+' ('+s.work+')? The engine\'s current baseline does not change. This is written to the audit trail.'))return;
  upd(boat,b=>({...b,svc:b.svc.filter((_,k)=>k!==i)}));log('Deleted service record','Boats & Equipment',boat+', '+s.eng+' '+fmtD(new Date(s.date)));toast('Service record deleted');};
 const clearLog=async ()=>{if(!mine.length&&!drafts.length){toast('The vessel log is already empty');return;}if(!await ask('Delete all '+(mine.length+drafts.length)+' vessel log entries of '+boat+'? Engine hours and service history stay as they are. This is written to the audit trail.'))return;setVlog(l=>l.filter(x=>x.boat!==boat));log('Cleared vessel log','Boats & Equipment',boat+', '+(mine.length+drafts.length)+' entries');toast('Vessel log cleared for '+boat);};
 const doReset=()=>{const hs={};let bad=false;eng.forEach(e=>{const h=rs.h[e.id];if(h===''||h==null||!(+h>=0))bad=true;hs[e.id]=+h;});if(bad){toast('Enter the hour meter now for every engine (0 if new)');return;}
  const d=new Date();setFleet(f=>({...f,[boat]:{...f[boat],engines:f[boat].engines.map(e=>({...e,hrs:hs[e.id],svcAt:hs[e.id],svcDate:d})),svc:[{date:d,eng:'All engines',meter:hs[eng[0].id],work:'History cleared and meter set by the Super Admin',cost:null,by:me}]}}));
  setVlog(l=>l.filter(x=>x.boat!==boat));log('Reset boat history','Boats & Equipment',boat+': log and service history cleared, meter set to '+eng.map(e=>hs[e.id]).join(' / ')+' h');toast(boat+' history cleared. Engines start from the readings you entered.');setRs(null);};
 return html`<div><${PageHead} title="Boats & Equipment" sub=${role==='cox'?'Your assigned boats: vessel log, engine hours and service':'Vessel logs, engine hours, service alerts and equipment'}>${admin&&html`<${Btn} kind="small" icon="plus" onClick=${()=>setAb({name:'',reg:'',cox:(LOOK.coxswains||[]).length===1?LOOK.coxswains[0].name:'',type:'',hp:'',spec:'Outboard 40 HP',engines:'1',track:true,h1:'',h2:'',intervalH:'100',intervalM:'6',warnH:'10',warnD:'14'})}>Add boat</${Btn}>`}${admin&&boat&&html`<${Btn} kind="small" onClick=${()=>setBs({name:boat,reg:fb.meta.reg||'',type:fb.meta.type||'',hp:fb.meta.hp||'',cox:fb.meta.cox||'',track:!!fb.meta.trackHours,status:fb.meta.status||'In service'})}>Boat settings</${Btn}>`}${admin&&boat&&html`<${Btn} kind="small danger" onClick=${delBoat}>Delete boat</${Btn}>`}${admin&&boat&&html`<${Btn} kind="small" id="bt-logcfg" onClick=${()=>setLc({legs:cfg.legs,home:cfg.home||'',sites:(cfg.sites||[]).join('\n'),askFuel:cfg.askFuel!==false,askDefect:cfg.askDefect!==false})}>Log setup</${Btn}>`}${write&&boat&&html`<${Btn} kind="primary" icon="plus" id="bt-addlog" onClick=${()=>{setF(blank());setMk(true);}}>Add log entry</${Btn}>`}</${PageHead}>
 ${!boat&&html`<${Card} title="No boats yet"><p className="muted">${admin?'Add the first boat. Say how many engines it has and whether it has working hour meters. Coxswains can then record each trip.':'The Super Admin has not added a boat for you yet.'}</p></${Card}>`}
 ${boat&&html`<div>
 ${al.length>0&&html`<${Notice} tone=${al.some(a=>a.s==='over')?'crit':'warn'} title=${al.length+' engine service alert'+(al.length>1?'s':'')}>${al.map(a=>a.text).join('. ')}.</${Notice}>`}
 <div className="grid3">${boats.map(b=>{const fe=fleet[b.name];const worst=fe.engines.map(e=>engSt(e).s).sort().includes('over')?'over':fe.engines.some(e=>engSt(e).s==='soon')?'soon':'ok';return html`<${Card} key=${b.name} title=${b.name} right=${html`<${Chip} t=${outNow(b.name)?'On patrol now':b.status} tone=${outNow(b.name)?'info':''}/>`}><${KV} rows=${[['Registration',b.reg],['Vessel type',b.type||'—'],['Horsepower',hpOf(b.name)||'—'],['Engines',fe.engines.length+' · '+(fe.engines[0]?fe.engines[0].spec:'')],['Hour meter',(fe.meta&&fe.meta.trackHours)?'Yes, read at arrival':'No, hours come from trip times'],['Coxswain',b.cox],['Total run hours',fe.engines.map(e=>e.hrs.toFixed(1)).join(' / ')+' h'],['Last service',fe.svc[0]?fmtD(fe.svc[0].date):'Not yet'],['Engine service',html`<${Chip} t=${SVC_CHIP[worst][0]} tone=${SVC_CHIP[worst][1]}/>`],['Open defect',b.defect||'None']]}/><div className="btnrow"><${Btn} kind="small" onClick=${()=>{setBoat(b.name);setWk('');}}>${boat===b.name?'Showing below':'Open log and engines'}</${Btn}>${can('patrols')&&html`<${Btn} kind="small" id=${'bt-pat-'+b.name.replace(/\W+/g,'')} onClick=${()=>openAt('patrols',null,{boat:b.name})}>Patrols (${patrols.filter(p=>p.boat===b.name).length})</${Btn}>`}</div></${Card}>`;})}</div>
 <h2 className="sec-h">${boat}: engines and service</h2>

 ${!tracks&&write&&eng.length>0&&(()=>{const rn=r=>r.dep&&r.arr?legRun(r):0;const old=mine.filter(r=>!r.leg||!r.legs);const legd=mine.filter(r=>r.leg&&r.legs);const sO=r1(old.reduce((a,r)=>a+rn(r),0)),sL=r1(legd.reduce((a,r)=>a+rn(r),0));const open=eng[0].runBase!=null?eng[0].runBase:0;
  return html`<${Card} title="Where the run hours come from" sub="This boat has no hour meter, so total hours = opening hours + every submitted trip time in the log."><${Table} cols=${[{h:'Source',k:'a'},{h:'Entries',k:'b',cls:'nw'},{h:'Hours',k:'c',cls:'nw'}]} rows=${[{a:'Opening hours, before this log started',b:'—',c:open.toFixed(1)+' h'},{a:'Trips with legs',b:legd.length+' legs',c:sL.toFixed(1)+' h'},{a:'Older entries, start and end time only (no legs)',b:old.length+' entries',c:sO.toFixed(1)+' h'},{a:html`<b>Total run hours</b>`,b:'',c:html`<b>${eng[0].hrs.toFixed(1)+' h'}</b>`}]}/>
   ${open>0.05&&html`<${Notice} tone="warn" title=${'Opening hours: '+open.toFixed(1)+' h'}>These hours do not come from any trip in the log (they were already on the engine when the log was set up, or came from older patrol accounting). If the log is complete, set the opening hours to 0 and the total will equal your logged trips.</${Notice}>`}<div className="btnrow">${admin&&html`<${Btn} kind="small" onClick=${()=>setOh({val:String(open)})}>Set opening hours</${Btn}>`}</div>
   ${old.length>0&&html`<h4 className="mini-h">Older entries without legs</h4><p className="muted small">Each of these counts its own start-to-end time once. If a time is wrong, or the entry is really a duplicate of a patrol trip, edit or delete it here and the hours update.</p><${Table} cols=${[{h:'Date',k:'date',cls:'nw'},{h:'From',k:'from'},{h:'To',k:'to'},{h:'Time',k:'t',r:r=>r.dep&&r.arr?T12(r.dep)+' to '+T12(r.arr)+' ('+minsTxt(legRun(r))+')':'no times'},{h:'',k:'a',r:r=>html`<span className="btnrow"><button className="link" onClick=${()=>loadTrip(r.trip||r.id)}>Edit</button></span>`}]} rows=${old.slice().sort((a,b)=>b.date.localeCompare(a.date))}/>`}
  </${Card}>`;})()}
 <div className=${'grid'+(eng.length>1?'2':'3')}>${eng.map(e=>html`<${EngineCard} key=${e.id} tracks=${tracks} e=${e} write=${write} admin=${admin} onSvc=${x=>{setSv(x);setSvf({date:isoD(new Date()),meter:x.hrs.toFixed(1),works:['Full service'],cost:'',by:me,done:planSt(x).filter(i=>!i.fin&&i.s!=='ok').map(i=>i.p.every)});}} onCfg=${x=>setCf({...x})} onEdit=${x=>setEg({id:x.id,label:x.label,spec:x.spec||'',serial:x.serial||'',hrs:String(x.hrs),svcAt:String(x.svcAt),svcDate:isoD(new Date(x.svcDate))})}/>`)}</div>
 <${Card} title="Service history">${html`<${Table} exp="Engine service history" empty="No services recorded." cols=${[{h:'Date',k:'d',cls:'nw',r:r=>fmtD(r.date)},{h:'Engine',k:'eng'},{h:'Hour meter (hh:mm:ss)',k:'meter',cls:'num',r:r=>hms(r.meter)},{h:'Work done',k:'work'},{h:'Cost',k:'cost',cls:'num',r:r=>r.cost?KES(r.cost):'—'},{h:'By',k:'by'},...(admin?[{h:'',k:'a',r:r=>html`<span className="btnrow"><button type="button" className="link" onClick=${()=>setSr({i:r.id,date:isoD(new Date(r.date)),eng:r.eng,meter:String(r.meter),work:r.work||'',cost:r.cost==null?'':String(r.cost),by:r.by||''})}>Edit</button><button type="button" className="link" onClick=${()=>delSr(r.id)}>Delete</button></span>`}]:[])]} rows=${fb.svc.map((s,i)=>({...s,id:i}))}/>`}</${Card}>
 ${recheck.length>0&&write&&html`<${Card} id="recheck-legs" title=${'Legs changed by the office, please re-check ('+recheck.length+')'} sub="An administrator edited the boat legs of these patrols. Check the times against the hour meter and the track, then confirm so they count again."><div className="lst">${recheck.map(p=>html`<div key=${p.id} className="arow"><span><b>${p.date}, ${p.start} to ${p.end}</b><small>${p.id} · not re-checked by the coxswain yet · edited ${(vlog.find(v=>v.patrol===p.id&&v.editedAt)||{}).editedAt?String((vlog.find(v=>v.patrol===p.id&&v.editedAt)).editedAt).slice(0,10):''}</small></span><span className="btnrow"><${Btn} kind="small primary" onClick=${()=>{const r=vlog.find(v=>v.patrol===p.id&&!v.draft);if(r)loadTrip(r.trip||r.id);}}>Re-check and confirm</${Btn}></span></div>`)}</div></${Card}>`}
 ${suggest.length>0&&write&&html`<${Card} title="Trips from patrols, waiting for you" sub="Taken from the rangers' patrols with this boat. Check the times, add the hour meter reading and submit."><div className="lst">${suggest.map(p=>html`<div key=${p.id} className="arow"><span><b>${p.date}, ${p.start} to ${p.end}</b><small>${p.id} · ${p.area||'—'} · ${crewOf(p)||'—'}${p.fuel?' · fuel '+p.fuel+' L':''}</small></span><span className="btnrow"><${Btn} kind="small primary" onClick=${()=>fromPatrol(p)}>Review and add</${Btn}></span></div>`)}</div></${Card}>`}
 ${(()=>{const o=outNow(boat);return o?html`<${Notice} tone="info" title="This boat is out on patrol">${o.id}: ${crewOf(o)||'—'} left at ${o.start}. After the trip it appears here for you to confirm with the hour meter reading.</${Notice}>`:null;})()}
 <${Card} title=${'Vessel log: '+boat} right=${html`<div className="btnrow"><${Sel} id="wk" aria-label="Week" value=${ws} onChange=${setWk} opts=${(weeks.length?weeks:[ws]).map(w=>[w,'Week of '+weekLabel(w)])}/><${Btn} kind="small" icon="eye" onClick=${pdfv}>Preview PDF</${Btn}><${Btn} kind="small" icon="eye" onClick=${prt}>Preview and print</${Btn}>${pwa?html`<${Btn} kind="small" icon="download" onClick=${csv}>CSV</${Btn}>`:null}</div>`}>
  ${!pwa&&html`<p className="muted small">Print, PDF and CSV work in the installed app link.</p>`}
  <div className="pp-wrap" ref=${host}><${VesselLog} boat=${boat} eng=${eng} rows=${rows} ws=${ws} tracks=${tracks}/></div></${Card}>
 ${pvView}
 <${Usage} boat=${boat} fb=${fb} patrols=${patrols} vlog=${vlog} settings=${settings}/>
 ${admin&&html`<${Card} title=${'Manage '+boat} sub="Super Admin only. Fix or remove sample and wrong data. Every change is written to the audit trail. Patrol records are never deleted here."><div className="btnrow"><${Btn} kind="small" id="bt-addeng" onClick=${addEng}>Add engine</${Btn}><${Btn} kind="small" id="bt-clrlog" onClick=${clearLog}>Clear vessel log (${mine.length+drafts.length})</${Btn}><${Btn} kind="small" id="bt-reset" onClick=${()=>setRs({h:Object.fromEntries(eng.map(e=>[e.id,'0']))})}>Reset hours and service history</${Btn}></div><p className="muted small">Use Edit engine on an engine card to correct its hour meter, name, serial and last service. Use Reset to start the boat from a clean slate after sample data.</p></${Card}>`}
 ${admin&&mine.length>0&&html`<${Card} title="Manage log entries" sub="Edit an entry that was added by mistake or needs a correction. Edits are written to the audit trail. Only the Super Admin can delete."><${Table} cols=${[{h:'Date',k:'date',cls:'nw'},{h:'From',k:'from'},{h:'To',k:'to'},{h:'Patrol',k:'patrol',r:r=>r.patrol||'—'},{h:'By',k:'by'},{h:'',k:'a',r:r=>html`<span className="btnrow"><button className="link" id=${'vl-edit-'+r.id} onClick=${()=>loadTrip(r.trip||r.id)}>Edit</button>${admin&&html`<button className="link" onClick=${async ()=>{if(await ask('Delete the log entry of '+r.date+' ('+(r.from||'')+' to '+(r.to||'')+')?')){setVlog(l=>l.filter(x=>x.id!==r.id));log('Deleted vessel log entry','Boats & Equipment',boat+' '+r.date);toast('Entry deleted');}}}>Delete</button>`}</span>`}]} rows=${mine.slice().sort((a,b)=>(b.date+b.dep).localeCompare(a.date+a.dep))}/></${Card}>`}
 ${drafts.length>0&&html`<${Card} title="Draft log entries" sub="Saved but not submitted. Engine hours are not updated until you submit."><${Table} cols=${[{h:'Date',k:'date',cls:'nw'},{h:'Route',r:r=>legsRoute(r.legsList)||'—'},{h:'Legs',k:'n',cls:'num'},{h:'',k:'a',r:r=>html`<span className="btnrow"><button className="link" onClick=${()=>loadTrip(r.key)}>Edit</button><button className="link" onClick=${async()=>{if(!await ask('Delete this draft log entry?'))return;setVlog(l=>l.filter(x=>(x.trip||x.id)!==r.key));toast('Draft deleted');}}>Delete</button></span>`}]} rows=${Object.values(drafts.reduce((a,r)=>{const k=r.trip||r.id;(a[k]=a[k]||{id:k,key:k,date:r.date,legsList:[]}).legsList.push(r);return a;},{})).map(t=>({...t,n:t.legsList.length}))}/></${Card}>`}
 </div>`}
 <${Modal} wide=${true} open=${mk} onClose=${()=>setMk(false)} title=${(f.edit?'Edit log entry: ':'Add log entry: ')+boat}><div className="form">
  <${Field} label="Date" id="vd"><${Inp} id="vd" type="date" value=${f.date} onChange=${v=>setF(o=>({...o,date:v}))}/></${Field}>
  <${Field} label="Linked patrol (optional)" id="vpat" wide=${true}><${Sel} id="vpat" value=${f.patrol||''} onChange=${pickPatrol} opts=${[['','Not linked to a patrol'],...linkable.map(p=>[p.id,p.id+' · '+p.date+' · '+(p.start||'')+(p.end&&p.end!=='—'?' to '+p.end:'')+' · '+(p.area||'—')])]}/></${Field}>
  <${Field} label="Name or initials" id="vn"><${Inp} id="vn" value=${f.by} onChange=${v=>setF(o=>({...o,by:v}))}/></${Field}>
  <p className="muted small wide"><b>The trip, leg by leg.</b> Record where the boat left from, where it went, and the time for each leg. A trip out and back has two legs. Hours run are counted from the legs only, not from the whole patrol time.</p>
  <${LegsEditor} legs=${f.legs} setLegs=${setLegs} places=${places} pre="v" eng=${eng} tracks=${tracks}/>
  <${Field} label="Comments for the whole trip" id="vc" wide=${true}><${Inp} id="vc" value=${f.note} onChange=${v=>setF(o=>({...o,note:v}))}/></${Field}>
  ${cfg.askFuel&&html`<${Field} label="Refuel (litres)" id="vr"><${Inp} id="vr" type="number" value=${f.fuel} onChange=${v=>setF(o=>({...o,fuel:v}))}/></${Field}>`}
  ${cfg.askDefect&&html`<${Field} label="Report a defect (optional)" id="vx" wide=${true}><${Inp} id="vx" value=${f.def} onChange=${v=>setF(o=>({...o,def:v}))}/></${Field}>`}
  <p className="muted small wide">${tracks?'This boat has hour meters, so the reading at the end of the trip (last leg) is required for every engine. Readings on earlier legs are optional.':'This boat has no working hour meter. Leave the readings empty and POps adds each leg\'s boat run time to the last reading.'} Submitting counts as the coxswain's check of the trip.</p>
  <div className="form-foot wide">${!f.edit&&html`<${Btn} id="v-draft" onClick=${()=>save(false)}>Save as draft</${Btn}>`}<${Btn} kind="primary" id="v-submit" onClick=${()=>save(true)}>${f.edit?'Save changes':'Submit entry'}</${Btn}></div></div></${Modal}>
 <${Modal} open=${!!oh} onClose=${()=>setOh(null)} title=${'Opening hours: '+boat}>${oh&&html`<div className="form"><p className="muted small">Hours the engine had already run before the first trip in this log. Set 0 if every trip is in the log. Total run hours = opening hours + all submitted trips.</p><${Field} label="Opening hours (decimal, e.g. 12.5)" id="oh"><${Inp} id="oh" type="number" step="0.1" min="0" value=${oh.val} onChange=${v=>setOh({val:v})}/></${Field}><div className="btnrow"><${Btn} kind="primary" id="oh-save" onClick=${()=>{const v=Math.max(0,r1(parseFloat(oh.val)||0));const sum=r1(mine.reduce((a,r)=>a+(r.dep&&r.arr?legRun(r):0),0));setFleet(x=>({...x,[boat]:{...x[boat],engines:x[boat].engines.map(e=>({...e,runBase:v,runSum:sum,hrs:r1(v+sum)}))}}));log('Set opening engine hours','Boats & Equipment',boat+': '+v+' h, total now '+r1(v+sum)+' h');toast('Opening hours set. Total is now '+r1(v+sum)+' h');setOh(null);}}>Save</${Btn}><${Btn} onClick=${()=>setOh(null)}>Cancel</${Btn}></div></div>`}</${Modal}>
 <${Modal} open=${!!lc} onClose=${()=>setLc(null)} title=${'Log setup: '+boat}>${lc&&html`<div className="form">
  <${Field} label="Legs to start with" id="lcl"><${Sel} id="lcl" value=${String(lc.legs)} onChange=${v=>setLc(o=>({...o,legs:+v}))} opts=${[['2','Out and back (2 legs)'],['1','One way (1 leg)']]}/></${Field}>
  <${Field} label="Home base (default From)" id="lch"><${Inp} id="lch" value=${lc.home} onChange=${v=>setLc(o=>({...o,home:v}))} placeholder="Pate Island"/></${Field}>
  <${Field} label="Landing sites and destinations (one per line)" id="lcs" wide=${true}><textarea id="lcs" rows="5" value=${lc.sites} onChange=${e=>setLc(o=>({...o,sites:e.target.value}))}></textarea></${Field}>
  <${Field} label="Ask for" id="lca" wide=${true}><label className="chk"><input type="checkbox" checked=${lc.askFuel} onChange=${e=>setLc(o=>({...o,askFuel:e.target.checked}))}/> Refuel (litres)</label><label className="chk"><input type="checkbox" checked=${lc.askDefect} onChange=${e=>setLc(o=>({...o,askDefect:e.target.checked}))}/> Defect report</label></${Field}>
  <p className="muted small wide">The sites appear as suggestions in From and To, in the vessel log, the patrol form and the patrol editor. The trip always keeps every leg with its own times.</p>
  <div className="form-foot wide"><${Btn} kind="primary" id="lc-save" onClick=${()=>{upd(boat,b=>({...b,meta:{...b.meta,logCfg:{legs:lc.legs,home:lc.home.trim(),sites:lc.sites.split(/\n|,/).map(x=>x.trim()).filter(Boolean),askFuel:lc.askFuel,askDefect:lc.askDefect}}}));log('Changed vessel log setup','Boats & Equipment',boat);toast('Log setup saved for '+boat);setLc(null);}}>Save setup</${Btn}></div></div>`}</${Modal}>
 <${Modal} open=${!!sv} onClose=${()=>setSv(null)} title=${sv?'Record service: '+sv.label:''}>${sv&&html`<div className="form">
  <${Field} label="Date of service" id="sd"><${Inp} id="sd" type="date" value=${svf.date} onChange=${v=>setSvf(o=>({...o,date:v}))}/></${Field}>
  <${Field} label="Hour meter at service" id="sm"><${Inp} id="sm" type="number" step="0.1" value=${svf.meter} onChange=${v=>setSvf(o=>({...o,meter:v}))}/></${Field}>
  <div className="wide"><label className="lbl">Work done (select all that apply)</label><div className="chkgrid">${SVC_WORKS.map(w=>html`<label key=${w} className="chk"><input type="checkbox" checked=${(svf.works||[]).includes(w)} onChange=${ev=>setSvf(o=>({...o,works:ev.target.checked?[...(o.works||[]),w]:(o.works||[]).filter(k=>k!==w)}))}/> ${w}</label>`)}</div></div>
  <${Field} label="Other work (optional)" id="swo" wide=${true}><${Inp} id="swo" value=${svf.workOther||''} onChange=${v=>setSvf(o=>({...o,workOther:v}))} placeholder="Type any other work done"/></${Field}>
  <${Field} label="Cost (KES)" id="sc"><${Inp} id="sc" type="number" value=${svf.cost} onChange=${v=>setSvf(o=>({...o,cost:v}))}/></${Field}>
  <${Field} label="Done by" id="sb" wide=${true}><${Inp} id="sb" value=${svf.by} onChange=${v=>setSvf(o=>({...o,by:v}))}/></${Field}>
  ${planOf(sv).length>0&&html`<div className="wide"><label className="lbl">Which scheduled services were done</label>${planOf(sv).map(p=>html`<label key=${p.every} className="chk"><input type="checkbox" checked=${(svf.done||[]).includes(p.every)} onChange=${ev=>setSvf(o=>({...o,done:ev.target.checked?[...(o.done||[]),p.every]:(o.done||[]).filter(k=>k!==p.every)}))}/> ${p.name}<small className="muted"> ${p.tasks}</small></label>`)}</div>`}
  <p className="muted small wide">Saving resets the run hours since service to zero from the meter reading above.</p>
  <div className="form-foot wide"><${Btn} kind="primary" onClick=${doSvc}>Save service</${Btn}></div></div>`}</${Modal}>
 <${Modal} open=${!!cf} onClose=${()=>setCf(null)} title=${cf?'Service settings: '+boat+', '+cf.label:''}>${cf&&html`<div className="form">
  <${Field} label="Service every (run hours)" id="ci"><${Inp} id="ci" type="number" value=${cf.intervalH} onChange=${v=>setCf(o=>({...o,intervalH:v}))}/></${Field}>
  <${Field} label="or every (months)" id="cm"><${Inp} id="cm" type="number" value=${cf.intervalM} onChange=${v=>setCf(o=>({...o,intervalM:v}))}/></${Field}>
  <${Field} label="Alert when this many hours are left" id="cw"><${Inp} id="cw" type="number" value=${cf.warnH} onChange=${v=>setCf(o=>({...o,warnH:v}))}/></${Field}>
  <${Field} label="Alert when this many days are left" id="cd"><${Inp} id="cd" type="number" value=${cf.warnD} onChange=${v=>setCf(o=>({...o,warnD:v}))}/></${Field}>
  <div className="wide"><label className="lbl">Service schedule by engine hours (optional)</label>${planOf(cf).map((p,i)=>html`<div key=${i} className="plan-row"><${Inp} id=${'pl-e'+i} type="number" value=${p.every} onChange=${v=>setCf(o=>({...o,plan:planOf(o).map((x,j)=>j===i?{...x,every:v}:x)}))} placeholder="Every h"/><${Inp} id=${'pl-n'+i} value=${p.name} onChange=${v=>setCf(o=>({...o,plan:planOf(o).map((x,j)=>j===i?{...x,name:v}:x)}))} placeholder="Name"/><${Inp} id=${'pl-t'+i} value=${p.tasks} onChange=${v=>setCf(o=>({...o,plan:planOf(o).map((x,j)=>j===i?{...x,tasks:v}:x)}))} placeholder="Work to do"/><label className="chk"><input type="checkbox" checked=${!!p.once} onChange=${ev=>setCf(o=>({...o,plan:planOf(o).map((x,j)=>j===i?{...x,once:ev.target.checked}:x)}))}/> Once only</label><button type="button" className="link" onClick=${()=>setCf(o=>({...o,plan:planOf(o).filter((_,j)=>j!==i)}))}>Remove</button></div>`)}<div className="btnrow"><${Btn} kind="small" onClick=${()=>setCf(o=>({...o,plan:[...planOf(o),{every:'',once:false,name:'',tasks:''}]}))}>Add step</${Btn}><${Btn} kind="small" onClick=${()=>setCf(o=>({...o,plan:YAMAHA70_PLAN.map(x=>({...x}))}))}>Use Yamaha 70 HP plan (50 h first, then 100 / 300 h)</${Btn}></div></div>
  <p className="muted small wide">Service is due at whichever limit comes first. Alerts go to the Coxswain of this boat and the Super Admin, in the bell menu here. In the live build they also go by SMS or email. To try it, set the interval to a few hours above the current reading.</p>
  <div className="form-foot wide"><${Btn} kind="primary" onClick=${doCfg}>Save settings</${Btn}></div></div>`}</${Modal}>

 <${Modal} open=${!!eg} onClose=${()=>setEg(null)} title=${eg?'Edit engine: '+boat:''}>${eg&&html`<div className="form">
  <${Field} label="Engine name" id="egl"><${Inp} id="egl" value=${eg.label} onChange=${v=>setEg(o=>({...o,label:v}))}/></${Field}>
  <${Field} label="Engine type" id="egs"><${Inp} id="egs" value=${eg.spec} onChange=${v=>setEg(o=>({...o,spec:v}))} placeholder="Outboard 40 HP"/></${Field}>
  <${Field} label="Serial number" id="egn"><${Inp} id="egn" value=${eg.serial} onChange=${v=>setEg(o=>({...o,serial:v}))}/></${Field}>
  <${Field} label="Hour meter now" id="egh"><${Inp} id="egh" type="number" step="0.1" value=${eg.hrs} onChange=${v=>setEg(o=>({...o,hrs:v}))}/></${Field}>
  <${Field} label="Hour meter at the last service" id="ega"><${Inp} id="ega" type="number" step="0.1" value=${eg.svcAt} onChange=${v=>setEg(o=>({...o,svcAt:v}))}/></${Field}>
  <${Field} label="Date of the last service" id="egd"><${Inp} id="egd" type="date" value=${eg.svcDate} onChange=${v=>setEg(o=>({...o,svcDate:v}))}/></${Field}>
  <p className="muted small wide">Run hours since service = hour meter now minus the meter at the last service (${eg.hrs!==''&&eg.svcAt!==''?r1(+eg.hrs-+eg.svcAt).toFixed(1):'—'} h). Correct the hour meter here if sample or wrong readings were entered.</p>
  <div className="form-foot wide">${eng.length>1&&html`<${Btn} kind="danger" id="eg-del" onClick=${delEng}>Delete engine</${Btn}>`}<${Btn} kind="primary" id="eg-save" onClick=${doEg}>Save engine</${Btn}></div></div>`}</${Modal}>
 <${Modal} open=${!!sr} onClose=${()=>setSr(null)} title="Edit service record">${sr&&html`<div className="form">
  <${Field} label="Date" id="srd"><${Inp} id="srd" type="date" value=${sr.date} onChange=${v=>setSr(o=>({...o,date:v}))}/></${Field}>
  <${Field} label="Engine" id="sre"><${Inp} id="sre" value=${sr.eng} onChange=${v=>setSr(o=>({...o,eng:v}))}/></${Field}>
  <${Field} label="Hour meter at service" id="srm"><${Inp} id="srm" type="number" step="0.1" value=${sr.meter} onChange=${v=>setSr(o=>({...o,meter:v}))}/></${Field}>
  <${Field} label="Work done" id="srw"><${Inp} id="srw" value=${sr.work} onChange=${v=>setSr(o=>({...o,work:v}))}/></${Field}>
  <${Field} label="Cost (KES)" id="src"><${Inp} id="src" type="number" value=${sr.cost} onChange=${v=>setSr(o=>({...o,cost:v}))}/></${Field}>
  <${Field} label="Done by" id="srb"><${Inp} id="srb" value=${sr.by} onChange=${v=>setSr(o=>({...o,by:v}))}/></${Field}>
  <div className="form-foot wide"><${Btn} kind="primary" id="sr-save" onClick=${doSr}>Save record</${Btn}></div></div>`}</${Modal}>
 <${Modal} open=${!!rs} onClose=${()=>setRs(null)} title=${'Reset history: '+boat}>${rs&&html`<div className="form">
  <p className="wide">This deletes every vessel log entry and the service history of ${boat}, then starts the engines from the hour meter you enter. Patrol records stay. It cannot be undone, but it is written to the audit trail.</p>
  ${eng.map(e=>html`<${Field} key=${e.id} label=${e.label+': hour meter now'} id=${'rs'+e.id}><${Inp} id=${'rs'+e.id} type="number" step="0.1" value=${rs.h[e.id]} onChange=${v=>setRs(o=>({...o,h:{...o.h,[e.id]:v}}))}/></${Field}>`)}
  <div className="form-foot wide"><${Btn} kind="danger" id="rs-go" onClick=${async ()=>{if(await ask('Clear all history of '+boat+' and set the hour meter as entered?'))doReset();}}>Clear history</${Btn}></div></div>`}</${Modal}>
 <${Modal} open=${!!ab} onClose=${()=>setAb(null)} title="Add boat">${ab&&html`<div className="form">
  <${Field} label="Boat name" id="abn"><${Inp} id="abn" value=${ab.name} onChange=${v=>setAb(o=>({...o,name:v}))}/></${Field}>
  <${Field} label="Registration number" id="abr"><${Inp} id="abr" value=${ab.reg} onChange=${v=>setAb(o=>({...o,reg:v}))}/></${Field}>
  <${Field} label="Number of engines" id="abe"><${Sel} id="abe" value=${ab.engines} onChange=${v=>setAb(o=>({...o,engines:v}))} opts=${[['1','1 engine'],['2','2 engines']]}/></${Field}>
  <${Field} label="Vessel type (material and length)" id="abv"><${Inp} id="abv" value=${ab.type} onChange=${v=>setAb(o=>({...o,type:v}))} placeholder="Fibreglass, 6 m"/></${Field}>
  <${Field} label="Engine type" id="abs"><${Inp} id="abs" value=${ab.spec} onChange=${v=>setAb(o=>({...o,spec:v,hp:o.hp||(String(v).match(/(\d+)\s*HP/i)||[])[0]||''}))} placeholder="Outboard 40 HP"/></${Field}>
  <${Field} label="Horsepower of engine" id="abhp"><${Inp} id="abhp" value=${ab.hp} onChange=${v=>setAb(o=>({...o,hp:v}))} placeholder="40 HP"/></${Field}>
  <${Field} label="Coxswain" id="abc"><${Sel} id="abc" value=${ab.cox} onChange=${v=>setAb(o=>({...o,cox:v}))} opts=${coxOpts(ab.cox)}/></${Field}>
  <${Field} label="Hour meter" id="abt" wide=${true}><label className="chk"><input type="checkbox" checked=${ab.track} onChange=${e=>setAb(o=>({...o,track:e.target.checked}))}/> This boat has working hour meters (the coxswain reads them at arrival)</label></${Field}>
  <${Field} label="Engine 1 hours now" id="abh1"><${Inp} id="abh1" type="number" value=${ab.h1} onChange=${v=>setAb(o=>({...o,h1:v}))}/></${Field}>
  ${ab.engines==='2'&&html`<${Field} label="Engine 2 hours now" id="abh2"><${Inp} id="abh2" type="number" value=${ab.h2} onChange=${v=>setAb(o=>({...o,h2:v}))}/></${Field}>`}
  <${Field} label="Service every (run hours)" id="abih"><${Inp} id="abih" type="number" value=${ab.intervalH} onChange=${v=>setAb(o=>({...o,intervalH:v}))}/></${Field}>
  <${Field} label="or every (months)" id="abim"><${Inp} id="abim" type="number" value=${ab.intervalM} onChange=${v=>setAb(o=>({...o,intervalM:v}))}/></${Field}>
  <${Field} label="Alert hours before" id="abwh"><${Inp} id="abwh" type="number" value=${ab.warnH} onChange=${v=>setAb(o=>({...o,warnH:v}))}/></${Field}>
  <${Field} label="Alert days before" id="abwd"><${Inp} id="abwd" type="number" value=${ab.warnD} onChange=${v=>setAb(o=>({...o,warnD:v}))}/></${Field}>
  <p className="muted small wide">Hours start from the readings above. Leave them empty to start at zero. The first service date is today.</p>
  <div className="form-foot wide"><${Btn} kind="primary" onClick=${addBoat}>Add boat</${Btn}></div></div>`}</${Modal}>
 <${Modal} open=${!!bs} onClose=${()=>setBs(null)} title=${'Boat settings: '+boat}>${bs&&html`<div className="form">
  <${Field} label="Boat name" id="bsn" wide=${true}><${Inp} id="bsn" value=${bs.name} onChange=${v=>setBs(o=>({...o,name:v}))}/></${Field}>
  <${Field} label="Registration number" id="bsr"><${Inp} id="bsr" value=${bs.reg} onChange=${v=>setBs(o=>({...o,reg:v}))}/></${Field}>
  <${Field} label="Vessel type (material and length)" id="bsv"><${Inp} id="bsv" value=${bs.type} onChange=${v=>setBs(o=>({...o,type:v}))}/></${Field}>
  <${Field} label="Horsepower of engine" id="bshp"><${Inp} id="bshp" value=${bs.hp} onChange=${v=>setBs(o=>({...o,hp:v}))}/></${Field}>
  <${Field} label="Coxswain" id="bsc"><${Sel} id="bsc" value=${bs.cox} onChange=${v=>setBs(o=>({...o,cox:v}))} opts=${coxOpts(bs.cox)}/></${Field}>
  <${Field} label="Status" id="bss"><${Sel} id="bss" value=${bs.status} onChange=${v=>setBs(o=>({...o,status:v}))} opts=${['In service','Under repair','Retired']}/></${Field}>
  <${Field} label="Hour meter" id="bst" wide=${true}><label className="chk"><input type="checkbox" checked=${bs.track} onChange=${e=>setBs(o=>({...o,track:e.target.checked}))}/> This boat has working hour meters</label></${Field}>
  <p className="muted small wide">Not every boat has a meter. Without one, POps works out run hours from departure and arrival times. Renaming a boat also renames it on its patrols and vessel log entries.</p>
  <div className="form-foot wide"><${Btn} kind="primary" onClick=${saveBs}>Save</${Btn}></div></div>`}</${Modal}>
 </div>`;
};
