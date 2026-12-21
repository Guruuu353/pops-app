/* ============ views part 1: dashboards, map, patrols, incidents, ranger app ============ */
/* newest first: sort records by date and start time, latest at the top */
const newestKey=p=>{const t=/^(\d{1,2}):(\d{2})/.exec(p.start||p.time||'');return (patrolIso(p)||'')+' '+(t?pad(+t[1])+':'+t[2]:'');};
const newest=a=>a.map(x=>[newestKey(x),x]).sort((x,y)=>y[0]<x[0]?-1:y[0]>x[0]?1:0).map(x=>x[1]);
const incItem=i=>({id:i.id,layer:'incidents',x:i.x!=null?i.x:proj(i.lat,i.lon)[0],y:i.y!=null?i.y:proj(i.lat,i.lon)[1],title:i.cat,when:i.date,team:i.ranger+' ('+i.patrol+')',desc:i.desc+(cleanVes(i.vesselsList).length?' · Vessels caught: '+vesTxt(i.vesselsList):''),status:STAGES[i.stage],follow:i.action+(i.ref!=='None'?'. Referral: '+i.ref:''),loc:i.loc,ref:i.id,iso:patrolIso({date:i.date,iso:i.iso}),pid:i.patrol});

/* which map content a role may see */
const useMapData=()=>{
 const {role,incidents,assign,bmuId,patrols,account,coral,sos}=useApp();
 const me=account.name;
 const [staffPos,setStaffPos]=useState([]);
 useEffect(()=>{if(!['admin','board','officer','ranger','cox'].includes(role))return;let on=true;const f=()=>api('GET','/pos').then(r=>{if(on)setStaffPos(r.staff||[]);}).catch(()=>{});f();const i=setInterval(f,30000);return()=>{on=false;clearInterval(i);};},[role]);
 const allowed=LAYER_ACCESS[role]||[];
 const vis=p=>role==='kws'||role==='admin'||role==='board'||isFish(role)||(role==='bmu'&&p.bmu===bmuId)||(role==='ranger'&&(p.rangers||[]).includes(me))||(role==='cox'&&p.cox===me);
 const allTr=patrols.filter(p=>p.track&&p.track.length>1&&p.status!=='Draft'&&vis(p)).map(p=>({id:p.id,status:p.status,bmu:p.bmu,ll:p.track,stops:p.stops,km:patrolKm(p),date:patrolIso(p),leader:p.leader||'',dateTxt:p.date}));
 const tracks=allTr.filter(t=>t.status==='Active'||t.status==='Paused');
 const inc=((role==='admin'||role==='board')?incidents:role==='ranger'?incidents.filter(i=>i.ranger===me):[]).filter(i=>i.x!=null||i.lat!=null);
 const sites=(coral||[]).filter(c=>c.kind==='site'&&c.lat!=null&&c.lon!=null&&allowed.includes('restoration')).filter(c=>role!=='officer'||(assign[account.id]||[]).length).map(c=>{const [x,y]=proj(c.lat,c.lon);return {id:c.id,layer:'restoration',x,y,title:c.name,when:c.date,team:c.team||'',desc:c.desc||c.meth||'',status:'Logged',follow:''};});
 const act=allowed.includes('activity'),rg=allowed.includes('rangers')||allowed.includes('boats');
 const pItems=patrols.filter(p=>p.status!=='Draft'&&vis(p)).flatMap(p=>patrolItems(p,{activity:act})).filter(i=>(i.layer==='rangers'||i.layer==='boats')?rg:act);
 const staffItems=allowed.includes('staff')?staffPos.map(u=>{const [x,y]=proj(u.lat,u.lon);const z=zoneAt(u.lat,u.lon);const mins=Math.round((Date.now()-new Date(u.at))/60000);const off=u.sharing===false;const ago=m=>m<2?'just now':m<60?m+' min ago':m<1440?Math.round(m/60)+' h ago':Math.round(m/1440)+' d ago';const smins=off?Math.round((Date.now()-new Date(u.stopped||u.at))/60000):0;return {id:'st-'+u.id,layer:'staff',x,y,ts:+new Date(u.at),person:u.name,off,dim:off,title:u.name+' ('+(ROLES[u.role]?ROLES[u.role].label:u.role)+')'+(off?' · stopped sharing':''),when:off?'Stopped sharing '+ago(smins)+'. Last position '+ago(mins):mins<2?'Just now':ago(mins),team:u.doing||'',desc:(off?'Last known position. ':'')+(z?'Inside the Iweni LMMA':'Outside the Iweni LMMA')+(u.phone?' · '+u.phone:'')+(!off&&u.trail&&u.trail.length>1?' · '+u.trail.length+' recent positions':''),status:off?'Stopped sharing':mins>10?'Stale':'Live',follow:off?'The person switched location sharing off. This is where they were last seen.':''};}):[];
 const staffTracks=allowed.includes('staff')?staffPos.filter(u=>u.trail&&u.trail.length>1&&u.sharing!==false).map(u=>({id:'sttrk-'+u.id,status:'Active',bmu:'',ll:u.trail.map(t=>[t[0],t[1]])})):[];
 const sosItems=allowed.includes('sos')?sos.filter(x=>['Active','Acknowledged'].includes(x.status)&&x.lat!=null).map(x=>{const [px,py]=proj(x.lat,x.lon);return {id:'sos-'+x.id,layer:'sos',x:px,y:py,title:'SOS: '+x.by,when:new Date(x.at).toLocaleTimeString('en-GB',{hour:'numeric',minute:'2-digit',hour12:true}),team:x.phone||'',desc:x.kind+(x.note?' · '+x.note:'')+' · '+x.zone,status:x.status,follow:'Call the ranger and send help. Mark it resolved on the red bar.'};}):[];
 const bmuItems=allowed.includes('bmus')?BMUS.filter(b=>b.lat&&b.lon).map(b=>{const [px,py]=proj(b.lat,b.lon);return {id:'bmu-'+b.id,layer:'bmus',x:px,y:py,title:b.name,when:'',team:'',desc:b.other?'Neighbouring BMU':'Patte project BMU',status:'Logged',follow:''};}):[];
 return {allowed,tracks:[...tracks,...staffTracks],allTracks:allTr,staffPos,items:[...sites,...inc.map(incItem),...mergeLive([...pItems,...staffItems]),...sosItems,...bmuItems]};
};

/* ---------- what happened on a patrol: timeline and map items ---------- */
/* distance, time moving and stopped, speeds: for the patrol drawer, the boat report and the ranger summary */
const secTxt=sec=>{sec=Math.round(sec||0);const h=Math.floor(sec/3600),m=Math.round((sec%3600)/60);return h?h+' h '+m+' min':m+' min';};
const TrackStats=({p})=>{const km=patrolKm(p);const st=(p.stops||[]);const items=[['Distance',fmtKm(km)],["Moving",secTxt(p.moveSec)],['Stopped',secTxt(p.stopSec)+(st.length?' ('+st.length+' stop'+(st.length===1?'':'s')+')':'')],['Average speed',p.avgKmh?p.avgKmh+' km/h':'—'],['Top speed',p.maxKmh?p.maxKmh+' km/h':'—']];
 return html`<div className="trkstats">${items.map(([k,v])=>html`<span key=${k}><b>${v}</b>${k}</span>`)}</div>${p.kmEst>0&&html`<p className="muted small">Includes about ${(+p.kmEst).toFixed(2)} km drawn as dashed amber lines where the phone lost its position (screen off or no GPS). Those parts are straight-line estimates.</p>`}`;};
const EVL={start:'Patrol started',pause:'Paused',resume:'Resumed',stop:'Patrol stopped',submit:'Submitted for review',draft:'Saved as draft',offline:'Network lost',online:'Network back',gps_lost:'GPS lost',gps_ok:'GPS back',obs:'Observation',check:'Fisher check',seizure:'Check with seizure',incident:'Incident',photo:'Photograph',where:'Start position',enter:'Entered the LMMA',exit:'Left the LMMA',sos:'SOS sent',halt:'Stopped',go:'Moving again',gap:'Signal gap, distance estimated',screen_off:'Screen off',screen_on:'Screen on',manual:'Entered from the patrol form'};
const hmOf=iso=>{const d=new Date(iso);return isNaN(d)?'':((d.getHours()%12)||12)+':'+pad(d.getMinutes())+(d.getHours()<12?' AM':' PM');};
const evList=p=>{const ev=(p.events||[]).slice();if(ev.length)return ev;if(p.imported){const o=[];if(p.start)o.push({t:'',k:'start',n:'Left at '+p.start+(p.areas&&p.areas[0]?' for '+p.areas[0]:'')});if(p.observations)o.push({t:'',k:'obs',n:'Observed: '+p.observations});if(p.challenges)o.push({t:'',k:'obs',n:'Challenges: '+p.challenges});if(p.action&&p.action!=='—')o.push({t:'',k:'obs',n:'Action taken: '+p.action});if(p.end&&p.end!=='—')o.push({t:'',k:'stop',n:'Back at '+p.end});return o;}/* older records: rebuild from the lists */const o=[];if(p.start)o.push({t:'',k:'start',n:'Started '+p.start,ll:p.track&&p.track[0]||null});(p.obsList||[]).forEach(x=>o.push({t:'',k:'obs',n:x.type+(x.time?' '+x.time:''),ll:x.ll||null}));(p.enc||[]).forEach(x=>o.push({t:'',k:x.seized?'seizure':'check',n:x.name||'',ll:x.ll||null}));(p.incList||[]).forEach(x=>o.push({t:'',k:'incident',n:x.cat||'',ll:x.ll||null}));return o;};
/* One entry per person: a ranger on patrol, the same person sharing from a phone and the boat they use become a single marker and list row. */
const mergeLive=list=>{
 const live=list.filter(i=>['rangers','boats','staff'].includes(i.layer));const rest=list.filter(i=>!live.includes(i));
 const nm=s=>String(s||'').replace(/\s*\([^)]*\)\s*·?.*$/,'').trim().toLowerCase();
 const groups=new Map();const add=(k,i)=>{if(!groups.has(k))groups.set(k,[]);groups.get(k).push(i);};
 live.filter(i=>i.pid).forEach(i=>add('p:'+i.pid,i));
 const pname=new Map();groups.forEach((g,k)=>{const r=g.find(i=>i.layer==='rangers');if(r)pname.set(nm(r.title),k);});
 live.filter(i=>!i.pid).forEach(i=>add(pname.get(nm(i.person||i.title))||'s:'+i.id,i));
 const out=[];
 groups.forEach(g=>{if(g.length===1){out.push(g[0]);return;}
  const base=g.find(i=>i.layer==='rangers')||g[0];const st=g.find(i=>i.layer==='staff');const bt=g.find(i=>i.layer==='boats');
  const freshest=g.filter(i=>i.ts).sort((a,b)=>b.ts-a.ts)[0]||base;
  const useSt=st&&!st.off&&st.ts&&(!base.ts||st.ts>base.ts+60000);
  const m={...base,...(useSt?{x:st.x,y:st.y}:{})};
  const extra=[bt&&('Boat: '+(bt.boat||'')),st&&(st.off?'Phone: stopped sharing':'Phone sharing: '+st.when)].filter(Boolean);
  m.desc=base.desc+(extra.length?' · '+extra.join(' · '):'');
  if(bt&&bt.team)m.team=bt.team;
  m.merged=g.length;m.ts=freshest.ts;
  out.push(m);});
 return [...rest,...out];
};

const patrolItems=(p,o={})=>{
 const out=[];const evs=evList(p);const lastLL=(p.track&&p.track.length?p.track[p.track.length-1]:null)||evs.slice().reverse().map(e=>e.ll).find(Boolean)||null;
 if(['Active','Paused'].includes(p.status)&&lastLL){const [x,y]=proj(lastLL[0],lastLL[1]);const age=p.seen?(Date.now()-new Date(p.seen))/60000:null;const stale=age!=null&&age>3;
  out.push({id:'rg-'+p.id,layer:'rangers',x,y,ts:p.seen?+new Date(p.seen):null,pid:p.id,title:(p.leader||'Ranger')+(p.status==='Paused'?' (paused)':' (live)'),when:p.seen?'Last update '+hmOf(p.seen):'Started '+p.start,team:(p.rangers||[]).join(', '),desc:p.id+' · '+(patrolNow(p)?(patrolNow(p).in?'Inside the LMMA':'Outside the LMMA'):'No position')+(p.mode==='joint'?' · Joint patrol':'')+' · '+(p.area||'—')+(p.km?' · '+p.km.toFixed(1)+' km':'')+(stale?' · no update for '+Math.round(age)+' min (out of network?)':''),status:p.status==='Paused'?'Paused':stale?'Overdue':'Active',follow:'Open patrol '+p.id+' for the full timeline'});
  if(p.boat)out.push({id:'bt-'+p.id,layer:'boats',x,y,pid:p.id,boat:p.boat,ts:p.seen?+new Date(p.seen):null,title:p.boat+' (on patrol)',when:'Left at '+p.start,team:(p.cox?p.cox+' (coxswain), ':'')+(p.rangers||[]).join(', '),desc:'Patrol '+p.id,status:'Active',follow:'The trip is added to the vessel log when the patrol ends.'});}
 if(o.activity)evs.forEach((e,i)=>{if(['pause','resume','stop','offline','online','gps_lost','gps_ok','halt','gap','obs','check','seizure','incident','photo','start'].indexOf(e.k)<0)return;const ll=e.ll||(e.k==='start'&&p.track&&p.track[0]);if(!ll)return;const [x,y]=proj(ll[0],ll[1]);out.push({id:'ev-'+p.id+'-'+i,layer:'activity',ek:e.k,pid:p.id,x,y,title:EVL[e.k]||e.k,when:(e.t?hmOf(e.t)+', ':'')+p.date,team:p.leader+(p.cox?', coxswain '+p.cox:''),desc:(e.n||'')+' ('+p.id+')',status:p.status,follow:''});});
 return out;
};

const PatrolTimeline=({p})=>{
 const ev=evList(p);const [nf,setNf]=useState(true);const [cap,setCap]=useState(40);const order=ev.map((_,i)=>i);if(nf)order.reverse();
 if(!ev.length)return html`<p className="muted">No events were recorded for this patrol.</p>`;
 const gap=(i)=>{const e=ev[i];const pair={offline:'online',gps_lost:'gps_ok'}[e.k];if(!pair||!e.t)return '';const n=ev.slice(i+1).find(x=>x.k===pair);if(!n||!n.t)return ' (still out)';const m=Math.round((new Date(n.t)-new Date(e.t))/60000);return ' (back after '+(m<1?'under a minute':m+' min')+')';};
 const bad=ev.filter(e=>e.k==='offline'||e.k==='gps_lost').length;
 const QUIET=['screen_on','screen_off','gps_ok','gps_lost','online','offline','gap','halt','resume'];const rows=[];order.forEach(i=>{const e=ev[i];if(QUIET.includes(e.k)){const l=rows[rows.length-1];if(l&&l.g){l.g.push(i);return;}rows.push({g:[i]});}else rows.push({i});});rows.forEach(r=>{if(r.g&&r.g.length===1){r.i=r.g[0];delete r.g;}});
 const cnt=k=>ev.filter(e=>e.k===k).length;const tmin=e=>e&&e.t?new Date(e.t).getTime():null;
 const st0=ev.find(e=>e.k==='start'),en0=[...ev].reverse().find(e=>e.k==='stop');const span=tmin(st0)&&tmin(en0)?Math.round((tmin(en0)-tmin(st0))/60000):null;
 const sumLine=[p.start&&('Started '+p.start),(p.end&&p.end!=='—')&&('ended '+p.end),span!=null&&('duration '+durTxt(span)),cnt('pause')&&(cnt('pause')+' pause'+(cnt('pause')>1?'s':'')),bad&&(bad+' signal gap'+(bad>1?'s':'')),(p.enc||[]).length&&((p.enc||[]).length+' fisher check'+((p.enc||[]).length>1?'s':'')),(p.incList||[]).length&&((p.incList||[]).length+' incident'+((p.incList||[]).length>1?'s':'')),(p.obsList||[]).length&&((p.obsList||[]).length+' observation'+((p.obsList||[]).length>1?'s':''))].filter(Boolean).join(' · ');
 return html`<div><div className="tsum"><b>Summary</b><span>${sumLine||'No summary yet.'}</span><span className="muted small">Quiet moments such as screen on/off and signal changes are grouped below. Open the full list only when you need the detail.</span></div>${bad>0&&html`<${Notice} tone="warn" title=${bad+' interruption'+(bad>1?'s':'')}>The ranger lost network or GPS during this patrol. Records were kept on the phone and sent when the signal returned.</${Notice}>`}
 <div className="seg" style=${{margin:'0 0 8px'}}><button type="button" className=${'segb '+(nf?'on':'')} onClick=${()=>setNf(true)}>Newest first</button><button type="button" className=${'segb '+(nf?'':'on')} onClick=${()=>setNf(false)}>Oldest first</button></div><ol className="tline">${rows.slice(0,cap).map(r=>{if(r.g){const first=ev[r.g[0]],last=ev[r.g[r.g.length-1]];const t1=first.t?hmOf(first.t):'',t2=last.t?hmOf(last.t):'';return html`<li key=${'g'+r.g[0]+'-'+r.g.length} className="tl-quiet"><time>${t1}${t2&&t2!==t1?' to '+t2:''}</time><b>Signal and device notes (${r.g.length})</b><span><details><summary>Show</summary>${r.g.map(i=>{const e=ev[i];return html`<div key=${i} className="tl-sub"><time>${e.t?hmOf(e.t):'—'}</time> ${EVL[e.k]||e.k}${e.n?': '+e.n:''}${gap(i)}</div>`;})}</details></span></li>`;}const i=r.i,e=ev[i];return html`<li key=${(e.t||'')+'|'+e.k+'|'+i} className=${'tl-'+(e.k==='offline'||e.k==='gps_lost'?'bad':e.k==='online'||e.k==='gps_ok'?'ok':'')}><time>${e.t?hmOf(e.t):'—'}</time><b>${EVL[e.k]||e.k}</b><span>${e.n||''}${gap(i)}</span></li>`;})}</ol>${rows.length>cap&&html`<div className="pager"><span>Showing ${cap} of ${rows.length}</span><button type="button" className="btn small" onClick=${()=>setCap(c=>c+60)}>Show 60 more</button></div>`}</div>`;
};

/* ---------- progress alerts for patrols in the field ---------- */
const ALERT_DEF={silentMin:10,longHrs:8,pauseMin:30,lateMin:30};
const alertCfg=st=>({jointMin:+(st&&st.alertJointMin)||30,singleMin:+(st&&st.alertSingleMin)||120,silentMin:+(st&&st.alertSilentMin)||ALERT_DEF.silentMin,longHrs:+(st&&st.alertLongHrs)||ALERT_DEF.longHrs,pauseMin:+(st&&st.alertPauseMin)||ALERT_DEF.pauseMin,lateMin:ALERT_DEF.lateMin});
/* how long a patrol may stay silent before the office is alerted. Joint patrols travel far, so they are watched closely (30 min). A single-BMU patrol stays closer and may wait 2 to 3 hours. The admin can set it per patrol. */
const silentLimit=(p,c)=>+p.alertMin>0?+p.alertMin:p.mode==='joint'?c.jointMin:p.mode==='single'?c.singleMin:c.silentMin;
const startMs=p=>{const iso=patrolIso(p);if(!iso)return null;const t=/^(\d{1,2}):(\d{2})/.exec(p.start||'');const d=new Date(iso+'T'+(t?pad(+t[1])+':'+t[2]:'00:00')+':00');return isNaN(d)?null:d.getTime();};
const durTxt=m=>m<60?Math.round(m)+' min':(m/60).toFixed(1).replace(/\.0$/,'')+' h';
const progressAlerts=(patrols,settings,now=Date.now())=>{
 const c=alertCfg(settings);const out=[];
 patrols.forEach(p=>{
  const st=startMs(p);const who=p.leader||'Ranger';
  if(['Active','Paused'].includes(p.status)){
   const open=st?(now-st)/60000:0;
   if(st&&open>c.longHrs*60)out.push({id:'long-'+p.id,level:open>24*60?'crit':'warn',kind:'Open too long',patrol:p,text:p.id+' ('+who+') has been open for '+durTxt(open)+'. Check that the ranger is safe, or close the patrol if it was left open.'});
   if(p.status==='Active'&&p.seen){const q=(now-new Date(p.seen))/60000;const lim=silentLimit(p,c);if(q>lim)out.push({id:'silent-'+p.id,level:q>lim*3?'crit':'warn',kind:'No update',patrol:p,text:'No update from '+who+' for '+durTxt(q)+' on '+p.id+'. The phone may be out of network or switched off.'});}
   if(p.status==='Paused'){const last=(p.events||[]).slice().reverse().find(e=>e.k==='pause');const q=last&&last.t?(now-new Date(last.t))/60000:0;if(q>c.pauseMin)out.push({id:'pause-'+p.id,level:'warn',kind:'Paused',patrol:p,text:p.id+' ('+who+') has been paused for '+durTxt(q)+'.'});}
  }
  if(p.status==='Planned'&&st&&now-st>c.lateMin*60000)out.push({id:'late-'+p.id,level:'info',kind:'Not started',patrol:p,text:p.id+' was planned for '+p.date+(p.start?', '+p.start:'')+' and '+who+' has not started it.'});
 });
 return out.sort((a,b)=>({crit:0,warn:1,info:2}[a.level]-{crit:0,warn:1,info:2}[b.level]));
};

/* ---------- Live Operations Map ---------- */
const RPAL=['#35A7FF','#FF8A3D','#B26BFF','#2CD9A0','#FF5C8A','#E6C229','#5CC8FF','#9BE564'];
const addDays=(iso,n)=>{const d=new Date(iso+'T12:00:00');d.setDate(d.getDate()+n);return d.getFullYear()+'-'+pad(d.getMonth()+1)+'-'+pad(d.getDate());};
const INC_VIEW=['admin','board','ranger','fisheries','fdirector','kws'];
const LiveMap=()=>{
 const {role,bmuId,focusRef,account,toast,openAt,setPatrols,log,patrols:allPat}=useApp();
 const {allowed,tracks,allTracks,items,staffPos}=useMapData();
 const [mq,setMq]=useState('');const [mt,setMt]=useState('all');const [mwk,setMwk]=useState('week');const [mwo,setMwo]=useState(0);const [mf1,setMf1]=useState('');const [mf2,setMf2]=useState('');const [mmore,setMmore]=useState(60);const [only,setOnly]=useState(null);
 const clearTrail=async u=>{if(!await ask('Clear the saved movement trail of '+u.name+'? Their live position stays.'))return;try{await api('DELETE','/pos/'+u.id+'/trail');log('Cleared live-user trail','Live Operations Map',u.name);toast('Trail cleared');if(only==='sttrk-'+u.id)setOnly(null);}catch(e){toast(e.message);}};
 const delRoute=async t=>{if(!await ask('Delete the recorded route of '+t.id+'? The patrol record stays, but its GPS line, stops and distance are removed. This cannot be undone and is written to the audit trail.'))return;setPatrols(ps=>ps.map(p=>p.id===t.id?{...p,track:[],stops:[],km:0,routeDeleted:new Date().toISOString()}:p));if(focus===t.id)setFocus(null);log('Deleted patrol route','Live Operations Map',t.id+' ('+(t.km||0).toFixed(2)+' km)');toast('Route of '+t.id+' deleted');};
 const viewRoute=t=>{setOnly(null);setFocus(t.id);setFitKey(t.id+':'+Date.now());};
 const viewTrail=u=>{setFocus(null);setOnly('sttrk-'+u.id);setFitKey('u'+u.id+Date.now());};
 const [layers,setLayers]=useState(allowed);
 useEffect(()=>setLayers(allowed),[role]);
 const [sel,setSel]=useState(null);
 /* routes: live patrols only by default. Choose all patrols or only patrols with incidents for a period. */
 const [rp,setRp]=useState(null);const [rm,setRm]=useState('live');const [per,setPer]=useState('7');const [d1,setD1]=useState('');const [d2,setD2]=useState('');
 const [focus,setFocus]=useState(null);const [fitKey,setFitKey]=useState('');
 /* my own position on the map, and whether others may see it */
 const [me,setMe]=useState(false);const [myPos,setMyPos]=useState(null);const [fol,setFol]=useState(false);
 const [shr,setShr]=useState(()=>{try{return localStorage.getItem('pops-share')==='1';}catch(e){return false;}});
 const lastPost=useRef(0);
 useEffect(()=>{if(!me)return;if(!navigator.geolocation){toast('This device cannot give its position');setMe(false);return;}
  const id=navigator.geolocation.watchPosition(p=>{const pos={lat:p.coords.latitude,lon:p.coords.longitude,acc:p.coords.accuracy};setMyPos(pos);},()=>{toast('Could not get your position. Allow location for this site.');setMe(false);},{enableHighAccuracy:true,maximumAge:5000,timeout:30000});
  return()=>{navigator.geolocation.clearWatch(id);setMyPos(null);};},[me]);
 const setShare=v=>{setShr(v);try{localStorage.setItem('pops-share',v?'1':'0');}catch(e){}window.dispatchEvent(new Event('pops-share'));if(!v)api('POST','/pos/stop',{}).catch(()=>{});if(v)setMe(true);toast(v?'Others can now see where you are':'You are hidden from the map for others');};
 useEffect(()=>{const f=focusRef.current;if(f&&f.mod==='live-map'&&f.sos){const it=items.find(i=>i.id==='sos-'+f.id);if(it){setSel(it);focusRef.current=null;}}
  if(f&&f.mod==='live-map'&&f.patrol){const it=items.find(i=>i.id==='rg-'+f.id);if(it)setSel(it);if(allTracks.some(t=>t.id===f.id)){setFocus(f.id);setFitKey(f.id+':'+Date.now());}focusRef.current=null;}},[items.length,allTracks.length]);
 const tog=id=>setLayers(l=>l.includes(id)?l.filter(x=>x!==id):[...l,id]);
 const selPid=focus||(sel&&sel.id&&String(sel.id).startsWith('t-')?String(sel.id).slice(2):null);
 const pick=i=>{setSel(i.detail&&!i.when?{...i,title:i.detail.title,rows:i.detail.rows,chip:i.detail.chip}:i);if(i.id&&String(i.id).startsWith('t-')&&focus&&String(i.id)!=='t-'+focus)setFocus(null);};
 const loc=i=>{if(i.loc==='sensitive'&&role==='board')return 'Restricted. Exact enforcement coordinates are limited to the Super Admin and the reporting ranger.';const [la,lo]=unproj(i.x,i.y);return toDMS(la,'N','S')+' / '+toDMS(lo,'E','W');};
 /* period */
 const today=isoToday();
 const range=per==='1'?[today,today]:per==='7'?[addDays(today,-6),today]:per==='30'?[addDays(today,-29),today]:per==='month'?[today.slice(0,8)+'01',today]:[d1||'0000-00-00',d2||'9999-99-99'];
 const inPer=d=>!!d&&d>=range[0]&&d<=range[1];
 const incAll=items.filter(i=>i.layer==='incidents');
 const incPatrols=new Set(incAll.map(i=>i.pid).filter(Boolean));
 let trs=[...tracks];
 if(rm!=='live'&&allowed.includes('patrols')){const have=new Set(trs.map(t=>t.id));allTracks.filter(t=>inPer(t.date)&&(rm==='all'||incPatrols.has(t.id))).forEach(t=>{if(!have.has(t.id))trs.push(t);});}
 if(focus&&!trs.some(t=>t.id===focus)){let t=allTracks.find(x=>x.id===focus);if(!t){const p=(allPat||[]).find(x=>x.id===focus);if(p&&p.track&&p.track.length>1)t={id:p.id,status:p.status,ll:p.track,stops:p.stops,km:patrolKm(p),date:patrolIso(p),leader:p.leader||'',dateTxt:p.date};}if(t)trs.push(t);}
 if(only){const t=tracks.find(x=>x.id===only);trs=t?[t]:[];}
 const live=t=>t.status==='Active'||t.status==='Paused';
 trs=trs.map(t=>live(t)||String(t.id).startsWith('sttrk-')?t:{...t,color:RPAL[[...String(t.id)].reduce((a,c)=>a+c.charCodeAt(0),0)%RPAL.length]});
 const shownKm=trs.filter(t=>!String(t.id).startsWith('sttrk-')).reduce((a,t)=>a+(+t.km||0),0);const shownN=trs.filter(t=>!String(t.id).startsWith('sttrk-')).length;
 /* incidents: highlight those of the selected patrol, hide those outside the period when looking back */
 const liveIds=new Set((allPat||[]).filter(p=>p.status==='Active'||p.status==='Paused').map(p=>p.id));
 const shownItems=items.flatMap(i=>{if(i.layer==='activity'&&rm==='live'&&!liveIds.has(i.pid)&&i.pid!==selPid)return [];if(i.layer!=='incidents')return [i];
  if(selPid)return [i.pid===selPid?{...i,hl:true}:{...i,dim:true}];
  if(rm!=='live')return inPer(i.iso)?[i]:[];
  return liveIds.has(i.pid)?[i]:[];});
 const nInc=shownItems.filter(i=>i.layer==='incidents'&&!i.dim).length;
 const staffOut=me&&myPos?shownItems.filter(i=>i.id!=='st-'+account.id):shownItems;
 const selPatrolItem=selPid&&allTracks.find(t=>t.id===selPid);
 const lbl={live:'Live routes only',all:'All patrols',inc:'Patrols with incidents'};
 return html`<div>
 <${PageHead} title="Live Operations Map" sub="Iweni LMMA and surrounding waters. You only see the layers your role allows."/>
 ${allowed.length===0?html`<${Denied} mod="The Live Operations Map" role=${role}/>`:html`
 <div className="mapgrid">
  <div className="mapcol">
   <div className="mapbar"><div className="chips">${LAYERS.map(l=>html`<button key=${l.id} className=${'fchip '+(layers.includes(l.id)?'on':'')+(allowed.includes(l.id)?'':' locked')} disabled=${!allowed.includes(l.id)} onClick=${()=>tog(l.id)} aria-pressed=${layers.includes(l.id)} title=${allowed.includes(l.id)?'':'Not available for this role'}>${!allowed.includes(l.id)&&html`<${Icon} n="lock" s=${12}/>`}${l.label}</button>`)}</div>
   </div>
   ${allowed.includes('patrols')&&html`<div className="routebar" role="group" aria-label="Routes to show">
    <div className="seg">${Object.keys(lbl).map(k=>html`<button key=${k} type="button" className=${'segb '+(rm===k?'on':'')} aria-pressed=${rm===k} onClick=${()=>{setRm(k);if(k==='live')setFocus(null);setFitKey('m'+k+Date.now());}}>${lbl[k]}</button>`)}</div>
    ${rm!=='live'&&html`<select aria-label="Period" value=${per} onChange=${e=>{setPer(e.target.value);setFitKey('p'+e.target.value+Date.now());}}><option value="1">Today</option><option value="7">Last 7 days</option><option value="30">Last 30 days</option><option value="month">This month</option><option value="custom">Choose dates</option></select>${per==='custom'&&html`<span className="btnrow"><input type="date" aria-label="From date" value=${d1} onChange=${e=>setD1(e.target.value)}/><input type="date" aria-label="To date" value=${d2} onChange=${e=>setD2(e.target.value)}/></span>`}`}
    <span className="rinfo">${shownN} route${shownN===1?'':'s'}${shownN?' · '+shownKm.toFixed(1)+' km':''}${nInc?' · '+nInc+' incident'+(nInc===1?'':'s'):''}</span>
    ${focus&&html`<button type="button" className="btn small" onClick=${()=>{setFocus(null);setSel(null);}}>Hide route of ${focus}</button>`}
   </div>`}
   ${selPid&&(()=>{const pp=(allPat||[]).find(x=>x.id===selPid);return pp&&pp.status!=='Active'&&pp.status!=='Paused'&&selPatrolItem?html`<${RoutePlayer} key=${pp.id} p=${pp} onFrame=${setRp}/>`:null;})()}
   <div className="mapbox big"><${OpsMap} layers=${layers} items=${staffOut} tracks=${trs} sel=${sel&&sel.id} onSel=${pick} showPts=${layers.includes("zones")} points=${LMMA_PTS} myPos=${me?myPos:null} follow=${fol&&me} fitTo=${fitKey} replay=${rp}/>
</div>
   <div className="mapfoot"><${MapLegend} layers=${layers}/><${OfflineMapBtn} base="sat"/></div>
   <div className="mylocbar"><button type="button" className=${'btn small '+(me?'primary':'')} aria-pressed=${me} onClick=${()=>{setMe(v=>!v);if(me){setFol(false);}}}><${Icon} n="map" s=${14}/> ${me?(myPos?'My location on':'Finding me…'):'Show my location'}</button>
    ${me&&html`<label className="rowx"><input type="checkbox" checked=${fol} onChange=${e=>setFol(e.target.checked)}/> Follow me</label>`}
    <label className="rowx"><input type="checkbox" checked=${shr} onChange=${e=>setShare(e.target.checked)}/> Let others see me on the map</label></div>
  </div>
  <aside className="mapside">
   ${sel?html`<${Card} title=${sel.title} right=${html`<button className="iconbtn" aria-label="Clear selection" onClick=${()=>setSel(null)}><${Icon} n="x" s=${16}/></button>`}>
    <${KV} rows=${sel.rows?[...(sel.chip?[['Kind',html`<${Chip} t=${sel.chip}/>`]]:[]),...sel.rows]:[['Date and time',sel.when],['Location',loc(sel)],['Assigned team',sel.team],['Description',sel.desc],['Status',html`<${Chip} t=${sel.status}/>`],['Follow-up actions',sel.follow]]}/>
    ${selPatrolItem&&html`<p className="small" style=${{margin:'10px 0 4px'}}>${incAll.filter(i=>i.pid===selPid).length} incident${incAll.filter(i=>i.pid===selPid).length===1?'':'s'} on this patrol are highlighted on the map.</p><button type="button" className="btn small primary" onClick=${()=>openAt('patrols',selPid)}>Open patrol ${selPid}</button>`}
</${Card}>`:
   html`<${Card} title="Select a map item"><p className="muted">Click a marker or a track to see its date and time, location, assigned team, description, photographs, status and follow-up actions.</p>
   <p className="muted small">Only live patrols show their route. Use the buttons above the map to see all patrols or the patrols with incidents for a period. Open the ☰ list on the map to follow a ranger, boat or staff member.</p>
   <h3 className="mini-h">Your access</h3><p className="muted small">${({admin:'Full authorized visibility.',board:'Full oversight. Exact enforcement locations are generalised.',ranger:'Assigned operational information only.',cox:'Patrols and boats you support.',officer:'Assigned project information only.',fisheries:'Permitted all-project, patrol and incident visibility.',fdirector:'Permitted all-project, patrol and incident visibility, with comments and directives.',kws:'Only patrols and incidents referred to KWS.',bmu:'Permitted patrol and LMMA information for '+bmuName(bmuId)+'.'})[role]}</p></${Card}>`}
   ${role==='admin'&&(()=>{const q=mq.toLowerCase();
    const prow=(allPat||[]).filter(p=>(p.track&&p.track.length>0)||(+p.km||0)>0).map(p=>({kind:'patrol',id:p.id,date:patrolIso(p),dateTxt:p.date,leader:p.leader||'',km:patrolKm(p),status:p.status,pts:(p.track||[]).length,t:p}));
    const urow=(staffPos||[]).filter(u=>u.trail&&u.trail.length>0).map(u=>({kind:'user',id:'u-'+u.id,u,date:String(u.at||'').slice(0,10),dateTxt:new Date(u.at).toLocaleString(),leader:u.name,km:(u.trail||[]).length>1?trkDist(u.trail.map(t=>[t[0],t[1],0,0])).km:0,status:u.sharing===false?'Stopped sharing':'Sharing',pts:u.trail.length}));
    const wd=new Date(today+'T12:00:00');const dow=(wd.getDay()+6)%7;const w0=addDays(today,-dow-7*mwo),w1=addDays(w0,6);
    const mr=mwk==='week'?[w0,w1]:mwk==='custom'?[mf1||'0000-00-00',mf2||'9999-99-99']:['0000-00-00','9999-99-99'];
    const all0=[...(mt==='user'?[]:prow),...(mt==='patrol'?[]:urow)];
    const rows=all0.filter(r=>(r.id+' '+r.dateTxt+' '+r.leader).toLowerCase().includes(q)&&(!r.date||(r.date>=mr[0]&&r.date<=mr[1]))).sort((a,b)=>((b.date||'')+(b.t&&b.t.start||'')).localeCompare((a.date||'')+(a.t&&a.t.start||'')));
    const wl=d=>new Date(d+'T12:00:00').toLocaleDateString('en-GB',{day:'numeric',month:'short'});
    return html`<${Card} title="Manage routes" sub="Super Admin. Every saved route: patrol routes recorded by rangers, and the movement trails of staff who share their location."><div className="seg" style=${{marginBottom:8}}>${[['all','All ('+(prow.length+urow.length)+')'],['patrol','Patrols ('+prow.length+')'],['user','Live users ('+urow.length+')']].map(([k,l])=>html`<button key=${k} type="button" className=${'segb '+(mt===k?'on':'')} aria-pressed=${mt===k} onClick=${()=>setMt(k)}>${l}</button>`)}</div><div className="wkbar"><div className="seg">${[['week','Weekly'],['custom','Choose dates'],['all','All dates']].map(([k,l])=>html`<button key=${k} type="button" className=${'segb '+(mwk===k?'on':'')} aria-pressed=${mwk===k} onClick=${()=>{setMwk(k);setMmore(60);}}>${l}</button>`)}</div>
   ${mwk==='week'&&html`<div className="wknav"><button type="button" className="btn small" aria-label="Previous week" onClick=${()=>setMwo(mwo+1)}>‹</button><b id="wk-label">${mwo===0?'This week':mwo===1?'Last week':'Week of'}: ${wl(w0)} to ${wl(w1)}</b><button type="button" className="btn small" aria-label="Next week" disabled=${mwo===0} onClick=${()=>setMwo(Math.max(0,mwo-1))}>›</button>${mwo>0&&html`<button type="button" className="btn small" onClick=${()=>setMwo(0)}>This week</button>`}</div>`}
   ${mwk==='custom'&&html`<span className="btnrow"><input type="date" aria-label="From date" value=${mf1} onChange=${e=>setMf1(e.target.value)}/><input type="date" aria-label="To date" value=${mf2} onChange=${e=>setMf2(e.target.value)}/></span>`}</div>
   <input className="inp" placeholder="Search patrol, person or date" aria-label="Search routes" value=${mq} onChange=${e=>setMq(e.target.value)} style=${{marginBottom:8}}/><p className="muted small" style=${{margin:'0 0 6px'}}>${rows.length} route${rows.length===1?'':'s'} shown, newest first${rows.length>mmore?'. Showing the first '+mmore+'.':''}</p>${only&&html`<button type="button" className="btn small" style=${{marginBottom:8}} onClick=${()=>setOnly(null)}>Show all routes on the map again</button>`}<div className="rtlist">${rows.slice(0,mmore).map(r=>html`<div key=${r.id} className=${'rtrow'+((focus===r.id||only==='sttrk-'+(r.u&&r.u.id))?' on':'')}><div><b>${r.kind==='patrol'?r.id:r.leader}</b> <span className=${'rtkind '+r.kind}>${r.kind==='patrol'?'Patrol route':'Live user trail'}</span><div className="muted small">${r.kind==='patrol'?(r.dateTxt||'')+' · '+(r.leader||'—')+' · ':'Last '+r.dateTxt+' · '}${(+r.km||0).toFixed(2)} km · ${r.pts} points · ${r.status}</div></div><span className="btnrow">${r.kind==='patrol'?html`<button type="button" className="btn small" disabled=${!r.pts} onClick=${()=>viewRoute({id:r.id})}>View</button>${r.status!=='Active'&&r.status!=='Paused'&&html`<button type="button" className="btn small" disabled=${!r.pts} onClick=${()=>{viewRoute({id:r.id});setTimeout(()=>{const b=document.getElementById('rp-play');if(b){b.scrollIntoView({block:'center'});b.click();}},700);}}>Replay</button>`}<button type="button" className="btn small danger" onClick=${()=>delRoute({id:r.id,km:r.km})}>Delete</button>`:html`<button type="button" className="btn small" disabled=${r.pts<2} onClick=${()=>viewTrail(r.u)}>View</button><button type="button" className="btn small danger" onClick=${()=>clearTrail(r.u)}>Clear</button>`}</span></div>`)}${rows.length===0&&html`<p className="muted small">No saved routes in this period. Use the arrows for other weeks or choose All dates.</p>`}${rows.length>mmore&&html`<button type="button" className="btn small" onClick=${()=>setMmore(mmore+60)}>Show more</button>`}</div></${Card}>`;})()}
  </aside>
 </div>`}
 </div>`;
};

/* ---------- Dashboards ---------- */
const Attn=({items})=>items.length?html`<ul className="attn">${items.map((a,i)=>html`<li key=${i}><span><${Chip} t=${a[0]} tone=${a[1]}/> ${a[2]}</span><button className="link" onClick=${a[3]}>${a[4]}<${Icon} n="chev" s=${14}/></button></li>`)}</ul>`:html`<p className="muted">Nothing needs attention right now.</p>`;
const MiniMap=({layers=['zones','patrols','incidents','boats'],h=320})=>{const {go}=useApp();const d=useMapData();return html`<div className="mapbox mini"><${OpsMap} layers=${layers.filter(l=>d.allowed.includes(l))} items=${d.items} tracks=${d.tracks} sel=${null} onSel=${()=>go('live-map')} locked=${true} compact=${true} height=${h}/><button className="btn small floating" onClick=${()=>go('live-map')}>Open full map</button></div>`;};
const weekKey=iso=>{const d=new Date(iso+'T00:00:00Z');const t=new Date(Date.UTC(d.getUTCFullYear(),d.getUTCMonth(),d.getUTCDate()));t.setUTCDate(t.getUTCDate()+4-(t.getUTCDay()||7));const y0=new Date(Date.UTC(t.getUTCFullYear(),0,1));return 'W'+pad(Math.ceil(((t-y0)/864e5+1)/7));};
const NoteBox=({children})=>html`<p className="muted small">${children}</p>`;

/* patrols in the field right now. Each row opens the patrol; the chip shows from the live coordinates whether they are inside the LMMA. */
const LiveNow=()=>{
 const {patrols,openAt,go}=useApp();
 const live=patrols.filter(p=>['Active','Paused'].includes(p.status));
 const nIn=live.filter(p=>{const n=patrolNow(p);return n&&n.in;}).length,nOut=live.filter(p=>{const n=patrolNow(p);return n&&!n.in;}).length;
 if(!live.length)return html`<p className="muted small" style=${{marginTop:8}}>No patrol is live right now.</p>`;
 return html`<div className="livenow"><div className="row"><strong>Live now (${live.length})</strong><span className="small muted">${nIn} inside the LMMA · ${nOut} outside${live.length-nIn-nOut?' · '+(live.length-nIn-nOut)+' no position yet':''}</span></div>
 <ul>${live.map(p=>{const n=patrolNow(p);return html`<li key=${p.id} className="live-li"><button type="button" onClick=${()=>openAt('patrols',p.id)}><span><b>${p.id}</b> · ${p.leader||'Ranger'}${p.mode==='joint'?' · Joint':''}<small>${p.status}${p.seen?' · updated '+new Date(p.seen).toLocaleTimeString('en-GB',{hour:'numeric',minute:'2-digit',hour12:true}):''}</small></span><${Chip} t=${n?(n.in?'Inside LMMA':'Outside LMMA'):'No position yet'} tone=${n?(n.in?'good':'warn'):''}/></button><button type="button" className="btn small livego" onClick=${()=>openAt('live-map',p.id,{patrol:true})} title="Show this patrol live on the map"><${Icon} n="map" s=${14}/> View on map</button></li>`;})}</ul></div>`;
};
const DashAdmin=()=>{
 const {role,patrols,incidents,fin,tour,go,openAt,audit,fleet,settings}=useApp();
 const real=patrols.filter(p=>p.status!=='Draft');
 const open=incidents.filter(i=>i.stage<4).length;
 const pend=patrols.filter(p=>p.review==='Pending review').length;
 const appr=fin.filter(f=>f.status==='Submitted').length;
 const cats={};incidents.forEach(i=>cats[i.cat]=(cats[i.cat]||0)+1);
 const catData=Object.entries(cats).sort((a,b)=>b[1]-a[1]).slice(0,5);
 const tourIn=tour.filter(t=>t.cur!=='USD').reduce((a,t)=>a+t.recv,0);
 const month=isoToday().slice(0,7);const thisM=real.filter(p=>patrolIso(p).slice(0,7)===month).length;
 const wk={};real.forEach(p=>{const i=patrolIso(p);if(i)wk[weekKey(i)]=(wk[weekKey(i)]||0)+1;});const wdata=Object.keys(wk).sort().slice(-8).map(k=>[k,wk[k]]);
 const comp=complianceOf(patrols,settings,30);const al=svcAlerts(fleet);
 const att=role==='board'?[...(appr?[['Approval','warn',appr+' finance entr'+(appr===1?'y':'ies')+' waiting for approval',()=>go('finance'),'Review']]:[]),...(open?[['Open','info',open+' open incident'+(open===1?'':'s'),()=>go('incidents'),'Open']]:[])]:
 [...progressAlerts(patrols,settings).slice(0,5).map(a=>[a.kind,a.level==='crit'?'crit':a.level==='info'?'info':'warn',a.text,()=>openAt('patrols',a.patrol.id),'Open']),...(comp.today.status==='pending'||comp.today.status==='missed'?[[comp.today.status==='missed'?'Missed':'Due','warn','No ranger has been inside the LMMA today',()=>go('iweni-lmma'),'Open']]:[]),...(pend?[['Review','warn',pend+' completed patrol'+(pend===1?'':'s')+' waiting for review',()=>go('patrols'),'Review']]:[]),...incidents.filter(i=>i.stage===0).slice(0,3).map(i=>['Review','crit','Incident '+i.id+' submitted',()=>openAt('incidents',i.id),'Open']),...al.slice(0,3).map(a=>['Service',a.s==='over'?'crit':'warn',a.text,()=>go('boats'),'Open']),...(appr?[['Approval','info',appr+' finance entr'+(appr===1?'y':'ies')+' with the Board approver',()=>go('finance'),'View']]:[])];
 return html`<div>
 <${PageHead} title=${role==='board'?'Governance overview':'Organisation overview'} sub=${role==='board'?'Oversight view for the Board.':'Patte Conservation CBO · Pate Island, Lamu County'}>${role==='admin'&&html`<${Btn} kind="primary" icon="plus" onClick=${()=>go('patrols')}>New patrol</${Btn}>`}</${PageHead}>
 <div className="kpis">
  <${Kpi} label="Patrols this month" value=${String(thisM)} onClick=${()=>go('patrols')}/>
  <${Kpi} label="Active patrols now" value=${String(patrols.filter(p=>p.status==='Active').length)} note=${patrols.filter(p=>p.status==='Paused').length+' paused. Tap to open'} onClick=${()=>openAt('patrols',null,{status:'Active'})}/>
  <${Kpi} label="LMMA visited today" value=${comp.today.status==='visited'?'Yes':comp.today.status==='not required'?'Not required':'Not yet'} tone=${comp.today.status==='visited'?'good':comp.today.status==='missed'?'crit':'warn'} note=${comp.rate===null?'':comp.rate+'% of days, last 30'} onClick=${()=>go('iweni-lmma')}/>
  <${Kpi} label="Open incidents" value=${String(open)} note=${incidents.filter(i=>i.stage===0).length+' awaiting review'} tone=${open?'warn':''} onClick=${()=>go('incidents')}/>
  <${Kpi} label="Tourism received" value=${KESk(tourIn)} note="all time, KES bookings" onClick=${()=>go('tourism')}/>
  <${Kpi} label="Awaiting approval" value=${String(appr)} note="finance entries" tone=${appr?'warn':''} onClick=${()=>go('finance')}/>
 </div>
 <div className="grid2 lead">
  <${Card} title="Live operations" sub="Zones, patrols, incidents and boats" right=${html`<${Btn} kind="small primary" icon="map" onClick=${()=>go('live-map')}>Go to live map</${Btn}>`}><${MiniMap}/><${LiveNow}/></${Card}>
  <${Card} title=${role==='board'?'Needs Board attention':'Needs your attention'}><${Attn} items=${att}/></${Card}>
 </div>
 <${ComplianceCard}/>
 <div className="grid3">
  <${Card} title="Patrols per week" sub="Last 8 weeks">${wdata.length?html`<${BarChart} data=${wdata}/>`:html`<${NoteBox}>No patrols recorded yet.</${NoteBox}>`}</${Card}>
  <${Card} title="Incidents by category" sub="All recorded incidents">${catData.length?html`<${HBars} data=${catData} color="var(--coral)"/>`:html`<${NoteBox}>No incidents recorded yet.</${NoteBox}>`}</${Card}>
  <${Card} title="Recent activity" sub="From the audit trail"><ul className="feed">${audit.slice(0,5).map((a,i)=>html`<li key=${i}><strong>${a[1]}</strong> ${String(a[2]).toLowerCase()}<small>${a[0]} · ${a[3]}</small></li>`)}${audit.length===0&&html`<li>No activity yet</li>`}</ul></${Card}>
 </div></div>`;
};

const DashRead=()=>{
 const {role,bmuId,go,patrols,work}=useApp();
 const mine=role==='bmu'?patrols.filter(p=>p.bmu===bmuId):patrols;
 const byBmu=BMUS.map(b=>[b.name.replace(' BMU',''),patrols.filter(p=>p.bmu===b.id).length]);
 const prog=p=>{const t=work.filter(w=>w.proj===p.id&&w.kind==='task');return t.length?Math.round(t.filter(taskDone).length/t.length*100):0;};
 return html`<div>
 <${PageHead} title=${role==='bmu'?bmuName(bmuId)+' dashboard':'Conservation overview'} sub=${role==='bmu'?'Read-only view of permitted patrol records and LMMA activity.':'Read-only view across all projects and permitted patrol records.'}/>
 <${Notice} tone="info" title="Read-only access">You can view permitted records. You cannot create, edit, delete or approve anything.${isFish(role)?' There is no fisheries monitoring or landing-site module in POps.':''}</${Notice}>
 <div className="kpis"><${Kpi} label="Patrols on record" value=${String(mine.length)}/><${Kpi} label="Completed" value=${String(mine.filter(p=>p.status==='Completed').length)}/><${Kpi} label="LMMA zones" value=${String(ZONE_SHAPES.length)}/>${isFish(role)&&html`<${Kpi} label="Projects" value=${String(PROJECTS.length)}/>`}</div>
 <div className="grid2">
  <${Card} title="Iweni LMMA" right=${html`<${Btn} kind="ghost small" onClick=${()=>go('live-map')}>Open map</${Btn}>`}><${MiniMap} layers=${['zones','patrols']} h=${290}/></${Card}>
  ${isFish(role)?html`<${Card} title="Project progress">${PROJECTS.length?html`<ul className="plist">${PROJECTS.map(p=>html`<li key=${p.id}><span>${p.name}</span><${Progress} v=${prog(p)}/><b>${prog(p)}%</b></li>`)}</ul>`:html`<${NoteBox}>No projects yet.</${NoteBox}>`}</${Card}>`:
  html`<${Card} title="Patrols by BMU area"><${HBars} data=${byBmu}/><p className="muted small">You see ${bmuName(bmuId)} records only. Shanga Ishakani and Shanga Rubu are always kept separate.</p></${Card}>`}
 </div>${isFish(role)&&html`<${ComplianceCard}/>`}</div>`;
};

const DashOfficer=()=>{
 const {assign,go,setProjOpen,account,work,user}=useApp();
 const mine=PROJECTS.filter(p=>mineOf(assign,account).includes(p.id));
 const myTasks=work.filter(w=>w.kind==='task'&&mine.some(p=>p.id===w.proj)&&w.who===user);
 const prog=p=>{const t=work.filter(w=>w.proj===p.id&&w.kind==='task');return t.length?Math.round(t.filter(taskDone).length/t.length*100):0;};
 return html`<div>
 <${PageHead} title="My project workspaces" sub="You only see projects the Super Admin has assigned to you."/>
 ${mine.length===0?html`<${Notice} tone="warn" title="No projects assigned">Ask the Super Admin to assign you to a project.</${Notice}>`:html`<div className="pcards">${mine.map(p=>html`<button key=${p.id} className="pcard" onClick=${()=>{setProjOpen(p.id);go('projects');}}><span className="pcode">${p.code}</span><h3>${p.name}</h3><p>${p.loc||''}</p><${Progress} v=${prog(p)}/><div className="pmeta"><span>${prog(p)}% complete</span><span>${p.due?'Due '+p.due:''}</span></div></button>`)}</div>`}
 <div className="grid2">
  <${Card} title="My tasks"><${Table} empty="No tasks assigned to you." cols=${[{h:'Task',k:'title'},{h:'Due',k:'due'},{h:'Status',k:'status',r:r=>html`<${Chip} t=${r.status}/>`}]} rows=${myTasks}/></${Card}>
  <${Card} title="Outside your assignment"><p className="muted">${PROJECTS.length-mine.length} other project${PROJECTS.length-mine.length===1?'':'s'} exist. Their pages, records, documents and reports are not accessible to you. The database refuses the request even if a page address is typed in by hand.</p></${Card}>
 </div></div>`;
};

const DashTourFin=()=>{
 const {tour,fin,go,can}=useApp();
 const out=tour.filter(t=>['Partially paid','Unpaid'].includes(t.status)&&t.cur!=='USD').reduce((a,t)=>a+t.charge-t.recv,0);
 const inc=fin.filter(f=>f.type==='Income'&&f.status==='Approved').reduce((a,f)=>a+f.amt,0),exp=fin.filter(f=>f.type==='Expense'&&f.status==='Approved').reduce((a,f)=>a+f.amt,0);
 const drafts=[...tour.filter(t=>t.status==='Draft').map(t=>({id:t.id,what:'Visitor entry: '+t.name,go:'tourism'})),...fin.filter(f=>f.status==='Draft').map(f=>({id:f.id,what:'Finance entry: '+f.desc,go:'finance'}))];
 return html`<div><${PageHead} title="Tourism and finance" sub="Visitor bookings, payments and money entries">${can('tourism')==='w'&&html`<${Btn} kind="primary" icon="plus" onClick=${()=>go('tourism')}>New entry</${Btn}>`}</${PageHead}>
 <div className="kpis"><${Kpi} label="Visitors recorded" value=${String(tour.filter(t=>t.status!=='Draft'&&t.status!=='Cancelled').reduce((a,t)=>a+t.n,0))}/><${Kpi} label="Outstanding balances" value=${KES(out)} tone=${out?'warn':''} note="KES bookings"/><${Kpi} label="Income approved" value=${KESk(inc)}/><${Kpi} label="Expenditure approved" value=${KESk(exp)}/><${Kpi} label="Sent to approver" value=${String(fin.filter(f=>f.status==='Submitted').length)} note="finance entries"/><${Kpi} label="To reconcile" value=${String(tour.filter(t=>t.recon==='Awaiting reconciliation').length)}/></div>
 <${Card} title="My drafts" sub="Saved but not yet submitted. Open them to edit."><${Table} empty="No drafts." onRow=${r=>go(r.go)} cols=${[{h:'Entry',k:'id',cls:'mono'},{h:'What',k:'what'}]} rows=${drafts}/></${Card}></div>`;
};

const DashCox=()=>{
 const {go,toast,log,fleet,account}=useApp();
 const me=account.name;
 const myB=BOATS.filter(b=>b.cox===me);const al=svcAlerts(fleet,myB.map(b=>b.name));
 const items=['Life jackets for all crew','Fire extinguisher charged','VHF radio tested','First aid kit present','Engine oil and fuel level checked','Bilge dry'];
 const [ck,setCk]=useState(items.map(()=>false));const [bt,setBt]=useState('');
 const boat=bt||(myB[0]&&myB[0].name)||'';
 return html`<div><${PageHead} title="Boat operations" sub="Assigned boat and patrol support"/>
 <div className="kpis"><${Kpi} label="Assigned boats" value=${String(myB.length)} note=${myB.map(b=>b.name).join(', ')}/><${Kpi} label="Engine service" value=${al.length?al.length+' alert'+(al.length>1?'s':''):'All clear'} note=${al.length?al[0].boat+(al.some(a=>a.s==='over')?' overdue':' due soon'):'no service due'} tone=${al.some(a=>a.s==='over')?'crit':al.length?'warn':'good'}/></div>
 ${myB.length===0&&html`<${Notice} tone="warn" title="No boat assigned">The Super Admin has not assigned a boat to you yet.</${Notice}>`}
 ${al.length>0&&html`<${Notice} tone=${al.some(a=>a.s==='over')?'crit':'warn'} title="Engine service alert">${al.map(a=>a.text).join('. ')}. <button className="link" onClick=${()=>go('boats')}>Open engines and service</button></${Notice}>`}
 ${myB.length>0&&html`<${Card} title="Engine hours and service" sub="Run hours since the last service, from the vessel log"><div className="engmini">${myB.flatMap(b=>(fleet[b.name]?fleet[b.name].engines:[]).map(e=>{const s=engSt(e),c=SVC_CHIP[s.s];return html`<div key=${b.name+e.id} className="engrow"><span><b>${b.name}</b> ${e.label}</span><span className="muted small">${s.since.toFixed(1)} of ${e.intervalH} h · ${e.hrs.toFixed(1)} h total</span><div className=${'eng-bar '+c[1]}><i style=${{width:s.pct+'%'}}/></div><${Chip} t=${c[0]} tone=${c[1]}/></div>`;}))}</div></${Card}>`}
 <div className="grid2">${myB.length>0&&html`<${Card} title="Pre-trip safety check" sub=${boat}>${myB.length>1&&html`<${Sel} id="sb" value=${boat} onChange=${setBt} opts=${myB.map(b=>b.name)}/>`}<ul className="checks">${items.map((t,i)=>html`<li key=${t}><label><input type="checkbox" checked=${ck[i]} onChange=${()=>setCk(c=>c.map((v,k)=>k===i?!v:v))}/> ${t}</label></li>`)}</ul>
  <${Btn} kind="primary" disabled=${!ck.every(Boolean)} onClick=${()=>{toast('Safety check recorded for '+boat);log('Recorded boat safety check','Boats & Equipment',boat);setCk(items.map(()=>false));}}>Save safety check</${Btn}>${!ck.every(Boolean)&&html`<p className="muted small">Tick every item to save.</p>`}</${Card}>`}
 <${Card} title="Trips and fuel" right=${html`<${Btn} kind="ghost small" onClick=${()=>go('boats')}>Record a trip</${Btn}>`}><p className="muted">Add a vessel log entry with times, places, engine hour meters and refuel, and report engine defects. You cannot see finance, enforcement or personnel records.</p></${Card}></div></div>`;
};

const Dashboard=()=>{const {role}=useApp();
 if(role==='ranger')return html`<${RangerHome}/>`;
 if(role==='cox')return html`<${DashCox}/>`;
 if(role==='officer')return html`<${DashOfficer}/>`;
 if(role==='tourfin')return html`<${DashTourFin}/>`;
 if(role==='kws')return html`<${DashKws}/>`;
 if(isFish(role)||role==='bmu')return html`<${DashRead}/>`;
 return html`<${DashAdmin}/>`;};

/* ---------- Patrols ---------- */
const PatrolForm=({onClose})=>{
 const {setPatrols,log,toast}=useApp();
 const rg=LOOK.rangers||[];
 const [f,setF]=useState({objective:'Surveillance',area:'Iweni LMMA',date:isoToday(),start:'06:00',leader:rg[0]?rg[0].name:'',boat:BOATS[0]?BOATS[0].name:'',cox:BOATS[0]?BOATS[0].cox||'':'',bmu:'pate',crew:[],mode:'single',jointWith:[],bmuOther:[],agencies:[],partnersOther:[],alertMin:'',lo:{name:'',phone:'',title:'Patrol leader'},runBy:rg[0]?rg[0].name:''});
 const {settings}=useApp();const ac=alertCfg(settings);
 const defMin=f.mode==='joint'?ac.jointMin:ac.singleMin;
 const s=k=>v=>setF(o=>({...o,[k]:v}));
 const tog=(k,v)=>setF(o=>({...o,[k]:o[k].includes(v)?o[k].filter(x=>x!==v):[...o[k],v]}));
 const [otB,setOtB]=useState('');const [otA,setOtA]=useState('');
 const addTxt=(k,val,clr)=>{const t=val.trim();if(!t)return;setF(o=>o[k].includes(t)?o:({...o,[k]:[...o[k],t]}));clr('');};
 const other=f.leader==='__other';
 const save=()=>{
  if(other){if(!f.lo.name.trim()){toast('Type the leader\'s name.');return;}if(!/^\+?[0-9 ()-]{7,}$/.test(f.lo.phone.trim())){toast('Type a phone number for the leader (for the forms and the audit record).');return;}if(!f.runBy){toast('Choose the ranger account whose phone will run this patrol.');return;}}
  else if(!f.leader){toast('Choose the patrol leader. Create ranger accounts in Staff & Users first.');return;}
  const lead=other?f.lo.name.trim():f.leader;const runner=other?f.runBy:f.leader;
  const id=newId('PT');const d=new Date(f.date+'T12:00:00');
  const p={id,iso:f.date,objective:f.objective,date:`${pad(d.getDate())} ${['Jan','Feb','Mar','Apr','May','Jun','Jul','Aug','Sep','Oct','Nov','Dec'][d.getMonth()]} ${d.getFullYear()}`,start:f.start,end:'—',leader:lead,rangers:[runner,...f.crew.filter(n=>n!==runner)],boat:f.boat,boatExt:isOtherBoat(f),boatId:isOtherBoat(f)?(f.boatId||''):'',cox:f.cox,area:f.area,inLmma:/iweni|lmma/i.test(f.area),bmu:f.bmu,mode:f.mode,jointWith:f.jointWith.filter(x=>x!==f.bmu),bmuOther:f.bmuOther,agencies:f.mode==='joint'?f.agencies:[],partnersOther:f.mode==='joint'?f.partnersOther:[],alertMin:+f.alertMin>0?+f.alertMin:defMin,status:'Planned',review:'—',obs:0,inc:0,km:0,enc:[],seiz:[],equip:[],action:'—'};
  if(other){p.leaderOther={name:lead,phone:f.lo.phone.trim(),title:f.lo.title.trim()||'Patrol leader',runBy:runner};p.leaderPhone=p.leaderOther.phone;p.leaderPos=p.leaderOther.title;}
  setPatrols(x=>[p,...x]);log('Created patrol','Patrols',id+(other?' · leader (other): '+lead+' '+p.leaderOther.phone+' · run on '+runner+"'s device":''));toast(`Patrol ${id} created. It appears on ${runner}'s phone.`);onClose();};
 const chips=(k)=>f[k].length?html`<div className="chips">${f[k].map(x=>html`<span key=${x} className="chip2">${x}<button type="button" aria-label=${'Remove '+x} onClick=${()=>setF(o=>({...o,[k]:o[k].filter(y=>y!==x)}))}>×</button></span>`)}</div>`:null;
 return html`<div className="form"><${Field} label="Patrol objective" id="po"><${Sel} id="po" value=${f.objective} onChange=${s('objective')} opts=${OBJECTIVES}/></${Field}><${Field} label="Patrol area" id="pa"><${Inp} id="pa" value=${f.area} onChange=${s('area')} placeholder="e.g. Iweni LMMA, northern edge"/></${Field}>
 <${Field} label="Patrol type" id="pmode" wide=${true}><div className="seg" role="group" aria-label="Patrol type"><button type="button" className=${'segb '+(f.mode==='single'?'on':'')} onClick=${()=>setF(o=>({...o,mode:'single',alertMin:''}))}>Single patrol</button><button type="button" className=${'segb '+(f.mode==='joint'?'on':'')} onClick=${()=>setF(o=>({...o,mode:'joint',alertMin:''}))}>Joint patrol</button></div><small className="muted">${f.mode==='joint'?'Joint patrols move over a wide area, so the office is alerted after '+ac.jointMin+' minutes without an update.':'A single patrol stays close, so the office is alerted after '+ac.singleMin+' minutes ('+(ac.singleMin/60)+' h) without an update.'}</small></${Field}>
 <${Field} label="BMU area (main)" id="pb"><${Sel} id="pb" value=${f.bmu} onChange=${s('bmu')} opts=${BMUS.map(b=>[b.id,b.name])}/></${Field}>
 <${Field} label="More BMUs on this patrol (optional, choose any number)" id="pjw" wide=${true}><div className="checks">${BMUS.filter(b=>b.id!==f.bmu).map(b=>html`<label key=${b.id} className="chk"><input type="checkbox" checked=${f.jointWith.includes(b.id)} onChange=${()=>tog('jointWith',b.id)}/> ${b.name}</label>`)}</div>
  <div className="addrow"><input aria-label="Other BMU name" placeholder="Other BMU not listed: type name" value=${otB} onChange=${e=>setOtB(e.target.value)} onKeyDown=${e=>{if(e.key==='Enter'){e.preventDefault();addTxt('bmuOther',otB,setOtB);}}}/><button type="button" className="btn small" onClick=${()=>addTxt('bmuOther',otB,setOtB)}>Add</button></div>${chips('bmuOther')}</${Field}>
 ${f.mode==='joint'&&html`<${Field} label="Agencies joining (KeFS, KFS, KWS, Police and others)" id="pag" wide=${true}><div className="checks">${AGENCIES.filter(a=>a[0]!=='bmu'&&a[0]!=='other').map(a=>html`<label key=${a[0]} className="chk"><input type="checkbox" checked=${f.agencies.includes(a[0])} onChange=${()=>tog('agencies',a[0])}/> ${a[1]}</label>`)}</div>
  <div className="addrow"><input aria-label="Other agency name" placeholder="Other agency or group: type name" value=${otA} onChange=${e=>setOtA(e.target.value)} onKeyDown=${e=>{if(e.key==='Enter'){e.preventDefault();addTxt('partnersOther',otA,setOtA);}}}/><button type="button" className="btn small" onClick=${()=>addTxt('partnersOther',otA,setOtA)}>Add</button></div>${chips('partnersOther')}<small className="muted">The ranger sees these when starting and can confirm or change them if the team changed.</small></${Field}>`}
 <${Field} label="Alert if no update after" id="pam"><${Sel} id="pam" value=${String(f.alertMin||defMin)} onChange=${s('alertMin')} opts=${[['30','30 minutes'],['60','1 hour'],['120','2 hours'],['150','2.5 hours'],['180','3 hours'],['240','4 hours']]}/></${Field}>
 <${Field} label="Date" id="pd"><${Inp} id="pd" type="date" value=${f.date} onChange=${s('date')}/></${Field}>
 <${Field} label="Start time" id="pt"><${Inp} id="pt" type="time" value=${f.start} onChange=${s('start')}/></${Field}>
 <${Field} label="Patrol leader" id="pl"><${Sel} id="pl" value=${f.leader} onChange=${s('leader')} opts=${[['','Choose'],...rg.map(r=>[r.name,r.name]),['__other','Other (type name and phone)']]}/></${Field}>
 ${other&&html`<div className="field wide otherlead"><p className="muted small">For a leader without a login (for example when the usual leader is on leave). The name and phone fill the patrol forms and are saved in the audit log. No account or role is created; the patrol runs on a ranger's device.</p><div className="form">
  <${Field} label="Leader name" id="plon"><${Inp} id="plon" value=${f.lo.name} onChange=${v=>setF(o=>({...o,lo:{...o.lo,name:v}}))} placeholder="Full name"/></${Field}>
  <${Field} label="Leader phone" id="plop"><${Inp} id="plop" type="tel" value=${f.lo.phone} onChange=${v=>setF(o=>({...o,lo:{...o.lo,phone:v}}))} placeholder="07.."/></${Field}>
  <${Field} label="Position (for forms)" id="plot"><${Inp} id="plot" value=${f.lo.title} onChange=${v=>setF(o=>({...o,lo:{...o.lo,title:v}}))}/></${Field}>
  <${Field} label="Runs on this ranger's phone" id="plrb"><${Sel} id="plrb" value=${f.runBy} onChange=${s('runBy')} opts=${[['','Choose'],...rg.map(r=>[r.name,r.name])]}/></${Field}></div></div>`}
 <${BoatPick} id="pbt" f=${f} patch=${o=>setF(x=>({...x,...o}))} none="No boat"/>
 <${Field} label="Other rangers on this patrol" id="pcrew" wide=${true}><div className="checks">${rg.filter(r=>r.name!==(other?f.runBy:f.leader)).map(r=>html`<label key=${r.name} className="chk"><input type="checkbox" checked=${f.crew.includes(r.name)} onChange=${()=>tog('crew',r.name)}/> ${r.name}</label>`)}${rg.length<2&&html`<span className="muted small">No other rangers yet</span>`}</div></${Field}>
 <${Field} label="Coxswain" id="pc"><${Sel} id="pc" value=${f.cox} onChange=${s('cox')} opts=${[['','None'],...rg.map(r=>[r.name,r.name])]}/></${Field}>
 <div className="form-foot wide"><${Btn} onClick=${onClose}>Cancel</${Btn}><${Btn} kind="primary" onClick=${save}>Create and assign</${Btn}></div></div>`;
};
const Patrols=()=>{
 const {role,patrols,setPatrols,bmuId,log,toast,can,settings,incidents,openAt}=useApp();
 const me=ROLES[role].user;
 const palerts=['admin','fisheries','fdirector'].includes(role)?progressAlerts(patrols,settings):[];
 const {focusRef}=useApp();
 const [q,setQ]=useState('');const [st,setSt]=useState('All');const [open,setOpen]=useState(null);const [mk,setMk]=useState(false);const [dt,setDt]=useState('info');const [bf,setBf]=useState('');const [fl,setFl]=useState({from:'',to:'',type:'',review:'',outcome:'',leader:'',boat:''});const [fo,setFo]=useState(false);const setF=(k,v)=>setFl(o=>({...o,[k]:v}));
 useEffect(()=>{const f=focusRef.current;if(f&&f.mod==='patrols'){if(f.id)setOpen(f.id);if(f.status)setSt(f.status);if(f.boat){setBf(f.boat);setQ('');setSt('All');}focusRef.current=null;}},[]);
 let list=newest(patrols);
 if(role==='bmu')list=list.filter(p=>p.bmu===bmuId);
 if(role==='ranger')list=list.filter(p=>(p.rangers||[]).includes(me)||p.leader===me);
 if(role==='cox')list=list.filter(p=>p.cox===me);
 const ptok=q.toLowerCase().split(/\s+/).filter(Boolean);list=list.filter(p=>(!bf||p.boat===bf)&&(st==='All'||p.status===st)&&(!ptok.length||(()=>{const h=_lc(patPairs(p).map(x=>x[1]).join(' | '));return ptok.every(t=>h.includes(t));})()));
 const allMine=list;const leaders=[...new Set(allMine.map(p=>p.leader).filter(Boolean))].sort(),boats=[...new Set(allMine.map(p=>p.boat).filter(Boolean))].sort();
 const nF=Object.values(fl).filter(Boolean).length;
 list=list.filter(p=>{if(fl.from&&(patrolIso(p)||'')<fl.from)return false;if(fl.to&&(patrolIso(p)||'9999')>fl.to)return false;if(fl.type==='live'&&p.manual)return false;if(fl.type==='manual'&&!p.manual)return false;if(fl.review&&p.review!==fl.review)return false;if(fl.leader&&p.leader!==fl.leader)return false;if(fl.boat&&p.boat!==fl.boat)return false;
  if(fl.outcome){const e=fillForm(p).enc||[];const nInf=e.filter(x=>x.code).length;const nInc=incidents.filter(i=>i.patrol===p.id).length;if(fl.outcome==='inf'&&!nInf)return false;if(fl.outcome==='nil'&&(e.length||nInc||p.seiz&&p.seiz.length))return false;if(fl.outcome==='inc'&&!nInc)return false;if(fl.outcome==='seiz'&&!(p.seiz&&p.seiz.length))return false;}
  return true;});
 const cur=open&&patrols.find(p=>p.id===open);
 const write=can('patrols')==='w';
 const [ed,setEd]=useState(false);const [dl,setDl]=useState(false);const adm=role==='admin';const [mn,setMn]=useState(false);const [mfe,setMe]=useState(null);const manual=patrolMode(settings)==='manual';
 const delP=()=>{setPatrols(x=>x.filter(p=>p.id!==cur.id));log('Deleted patrol','Patrols',cur.id);toast('Patrol '+cur.id+' deleted');setDl(false);setOpen(null);};
 const review=()=>{setPatrols(x=>x.map(p=>p.id===cur.id?{...p,review:'Reviewed'}:p));log('Reviewed patrol','Patrols',cur.id);toast('Patrol '+cur.id+' marked as reviewed');};
 return html`<div><${PageHead} title="Patrols & Field Activities" sub=${role==='bmu'?'Permitted patrol records for '+bmuName(bmuId):role==='ranger'?'Your assigned patrols. Record new patrols from the mobile app on your Dashboard.':'Planned, active and completed ranger patrols'}>${adm&&html`<${Btn} kind=${manual?'primary':''} icon="plus" id="p-manual" onClick=${()=>setMn(true)}>Add manual patrol</${Btn}>`}${write&&!(manual&&adm)&&html`<${Btn} kind="primary" icon="plus" onClick=${()=>setMk(true)}>Create patrol</${Btn}>`}</${PageHead}>
 ${adm&&html`<${Card} title="How rangers record patrols" sub="Switch at any time. Live is the GPS patrol on the ranger's phone. Manual is a simple form: fill it in, submit, and the forms are generated."><${PatrolModeSwitch}/></${Card}>`}
 ${palerts.map(a=>html`<${Notice} key=${a.id} tone=${a.level==='crit'?'crit':a.level==='info'?'info':'warn'} title=${a.kind}>${a.text}</${Notice}>`)}
 ${!write&&html`<${Notice} tone="info" title="Read-only">${role==='ranger'?'Patrol records are created from the field app.':'You can view these records but not change them.'}</${Notice}>`}
 <${Card}><div className="toolbar"><div className="search"><${Icon} n="search" s=${16}/><input aria-label="Search patrols" placeholder="Search reference, leader, boat, area, fisher or vessel name, ID" value=${q} onChange=${e=>setQ(e.target.value)}/></div>
 <div className="chips">${['All','Planned','Active','Paused','Draft','Completed'].map(s=>html`<button key=${s} className=${'fchip '+(st===s?'on':'')} onClick=${()=>setSt(s)}>${s}</button>`)}${bf&&html`<button type="button" id="pat-boatf" className="fchip on" onClick=${()=>setBf('')} title="Show all boats">Boat: ${bf} ×</button>`}<button type="button" id="pat-fbtn" className=${'fchip '+(fo||nF?'on':'')} aria-expanded=${fo} onClick=${()=>setFo(v=>!v)}>Filters${nF?' ('+nF+')':''} ${fo?'▴':'▾'}</button></div></div>
 ${fo&&html`<div className="patfilters"><${Field} label="From date" id="pf-from"><input id="pf-from" type="date" value=${fl.from} onChange=${e=>setF('from',e.target.value)}/></${Field}><${Field} label="To date" id="pf-to"><input id="pf-to" type="date" value=${fl.to} onChange=${e=>setF('to',e.target.value)}/></${Field}>
  <${Field} label="Type" id="pf-type"><${Sel} id="pf-type" value=${fl.type} onChange=${v=>setF('type',v)} opts=${[['','All types'],['live','Live (GPS)'],['manual','Manual form']]}/></${Field}>
  <${Field} label="Outcome" id="pf-out"><${Sel} id="pf-out" value=${fl.outcome} onChange=${v=>setF('outcome',v)} opts=${[['','Any outcome'],['inf','With infringements'],['inc','With incidents'],['seiz','With seizures'],['nil','Nil return']]}/></${Field}>
  <${Field} label="Review" id="pf-rev"><${Sel} id="pf-rev" value=${fl.review} onChange=${v=>setF('review',v)} opts=${[['','Any review status'],['Pending review','Pending review'],['Reviewed','Reviewed']]}/></${Field}>
  <${Field} label="Patrol leader" id="pf-lead"><${Sel} id="pf-lead" value=${fl.leader} onChange=${v=>setF('leader',v)} opts=${[['','All leaders'],...leaders.map(x=>[x,x])]}/></${Field}>
  <${Field} label="Boat" id="pf-boat"><${Sel} id="pf-boat" value=${fl.boat} onChange=${v=>setF('boat',v)} opts=${[['','All boats'],...boats.map(x=>[x,x])]}/></${Field}>
  <div className="patf-act"><${Btn} kind="small" onClick=${()=>setFl({from:'',to:'',type:'',review:'',outcome:'',leader:'',boat:''})}>Clear filters</${Btn}><span className="muted small">${list.length} of ${allMine.length} patrols</span></div></div>`}
 <${Table} exp="Patrols" sel=${open} onRow=${r=>{setOpen(r.id);setDt('info');}} cols=${[{h:'Reference',k:'id',cls:'mono'},{h:'Date',k:'date',cls:'nw'},{h:'Patrol leader',k:'leader',cls:'w'},{h:'Area',k:'area',cls:'w'},{h:'Boat',k:'boat',cls:'w'},{h:'Km',k:'km',cls:'num',r:r=>r.km?r.km.toFixed(1):'—'},{h:'Checks',k:'enc',cls:'num',r:r=>(fillForm(r).enc||[]).length||'—'},{h:'Infringements',k:'inf',cls:'num',r:r=>(fillForm(r).enc||[]).filter(e=>e.code).length||'—'},{h:'Status',k:'status',cls:'nw',r:r=>html`<${Chip} t=${r.status}/>`},{h:'Review',k:'review',cls:'nw',r:r=>r.review==='—'?'—':html`<${Chip} t=${r.review}/>`}]} rows=${list}/></${Card}>
 <${Drawer} wide=${true} open=${!!cur} onClose=${()=>setOpen(null)} title=${cur?cur.id:''} sub=${cur?cur.area:''} foot=${cur?html`<span className="btnrow"><${Btn} kind="small" icon="download" id="p-pdf" onClick=${()=>savePatrolPdf(cur,incidents,piiOk(role,settings),toast,log)}>Full patrol PDF</${Btn}>${adm&&cur.manual&&cur.draftForm&&html`<${Btn} kind="small" id="p-editform" onClick=${()=>setMe(cur.id)}>Edit as patrol form</${Btn}>`}${adm&&html`<${Btn} kind="small" id="p-edit" onClick=${()=>setEd(true)}>Edit</${Btn}><${Btn} kind="small" id="p-del" onClick=${()=>setDl(true)}>Delete</${Btn}>`}${write&&cur.review==='Pending review'&&html`<${Btn} kind="primary" icon="check" onClick=${review}>Mark as reviewed</${Btn}>`}</span>`:null}>
 ${cur&&html`<${Tabs} tabs=${[['info','Summary and map'],['time','Timeline ('+evList(cur).length+')'],['recs','Checks, incidents and observations ('+(patrolRecords(fillForm(cur)).length+obsRecs(cur).length)+')'],['forms','Forms ('+((cur.enc||[]).length)+' rows)'],['cm','Comments ('+((cur.comments||[]).length)+')']]} value=${dt} onChange=${setDt}/>`}
 ${cur&&dt==='time'&&html`<${PatrolTimeline} p=${cur}/>`}
 ${cur&&dt==='recs'&&html`<${PatrolRecords} key=${cur.id} p=${cur}/>`}
 ${cur&&dt==='cm'&&html`<div><${CommentsBox} coll="patrols" rec=${cur} setRows=${setPatrols}/>${role==='admin'&&html`<label className="rowx" style=${{marginTop:12}}><input type="checkbox" id="p-kws" checked=${!!cur.kws} onChange=${e=>{const v=e.target.checked;setPatrols(ps=>ps.map(q=>q.id===cur.id?{...q,kws:v}:q));log(v?'Shared patrol with KWS':'Stopped sharing patrol with KWS','Patrols',cur.id);}}/> Joint with KWS: show this patrol to the KWS representative</label>`}</div>`}
 ${cur&&dt==='forms'&&html`<${PatrolForms} key=${cur.id} p=${cur}/>`}
 ${cur&&dt==='info'&&html`<${KV} rows=${[['Status',html`<${Chip} t=${cur.status}/>`],['Patrol date',cur.date],['Start / end time',cur.start+' / '+cur.end],['Patrol leader',cur.leader],['Participating rangers',(cur.rangers||[]).join(', ')],['Boat',cur.boat],['Boat trip',(cur.boatLegs&&cur.boatLegs.length)?html`<span id="pd-legs">${cur.boatLegs.map((l,i,a)=>html`<div key=${i}>${legLabel(i,a.length)||'Trip'}: ${l.from||'?'} → ${l.to||'?'}, ${T12(l.dep)||'?'} to ${T12(l.arr)||'?'}${legRun(l)>0?' ('+minsTxt(legRun(l))+')':''}</div>`)}<div className="muted small">Boat run ${minsTxt(legsHrs(cur.boatLegs))} · ${cur.boatVerified?'Verified by '+cur.boatVerified.by:'Not yet verified by the coxswain'}</div></span>`:'—'],['Coxswain',cur.cox],['BMU area',bmuName(cur.bmu)],['Objective',cur.objective],...(cur.imported?[['Observations (paper log)',cur.observations||'—'],['Challenges (paper log)',cur.challenges||'—'],['Action taken (paper log)',cur.action||'—'],['Source',cur.source]]:[]),['Fisher checks / infringements',(cur.enc||[]).length+' / '+(cur.enc||[]).filter(e=>e.code).length],['Items seized (Form DF/SZ)',(cur.seiz||[]).length],['Observations recorded',cur.obs],['Incidents reported',cur.inc],['Distance',patrolKm(cur)?fmtKm(patrolKm(cur))+(cur.kmEst?' (about '+fmtKm(cur.kmEst)+' of it estimated over signal gaps)':''):'—'],['Equipment used',cur.equip.length?cur.equip.join(', '):'—'],['Action taken',cur.action],['Review status',cur.review]]}/>
 <h3 className="mini-h">GPS track</h3>${(()=>{const t=cur.track&&cur.track.length>1?[{id:cur.id,status:cur.status,ll:cur.track,stops:cur.stops,km:patrolKm(cur)}]:[];return t.length?html`<${TrackStats} p=${cur}/><${ReplayMap} p=${cur} done=${cur.status!=='Active'&&cur.status!=='Paused'} layers=${['zones','patrols','activity','rangers','boats','incidents']} items=${[...patrolItems(cur,{activity:true}),...((INC_VIEW.includes(role)?incidents:[]).filter(i=>i.patrol===cur.id&&(i.x!=null||i.lat!=null)).map(i=>({...incItem(i),hl:true})))]} tracks=${t} height=${260}/><p className="small" style=${{margin:'8px 0'}}>${(INC_VIEW.includes(role)?incidents:[]).filter(i=>i.patrol===cur.id).length} incident(s) on this route are marked with red pins. <button type="button" className="link" onClick=${()=>openAt('live-map',cur.id,{patrol:true})}>Show this route on the live map</button>${role==='admin'&&cur.track&&cur.track.length>1?html` <button type="button" className="link danger-t" onClick=${async ()=>{if(await ask('Delete the recorded route of '+cur.id+'? The patrol record stays.')){setPatrols(ps=>ps.map(p=>p.id===cur.id?{...p,track:[],stops:[],km:0,routeDeleted:new Date().toISOString()}:p));log('Deleted patrol route','Patrols',cur.id);toast('Route deleted');}}}>Delete route</button>`:''}</p>`:cur.manualLL&&cur.manualLL.length>1?html`<p className="small">Recorded place: ${fmtLL(cur.manualLL[0],cur.manualLL[1])}. This patrol was entered from the patrol form, so there is no live route.</p><div className="mapbox"><${OpsMap} key=${'m'+cur.id} layers=${['zones','activity','incidents']} items=${[{id:'ml-'+cur.id,layer:'activity',x:proj(cur.manualLL[0],cur.manualLL[1])[0],y:proj(cur.manualLL[0],cur.manualLL[1])[1],title:'Patrol location',when:cur.date,team:cur.leader,desc:cur.id,status:cur.status,follow:''},...((['admin','board','ranger'].includes(role)?incidents:[]).filter(i=>i.patrol===cur.id&&(i.x!=null||i.lat!=null)).map(i=>({...incItem(i),hl:true})))]} tracks=${[]} sel=${null} fit="lmma" compact=${true} height=${240}/></div>`:html`<p className="muted small">${cur.manual?'This patrol was entered from the patrol form. No live route was recorded.':cur.status==='Planned'||cur.status==='Overdue'?'No track yet. GPS tracking only runs during an assigned and started patrol.':'No GPS track was recorded for this patrol.'}</p>`;})()}
 <h3 className="mini-h">Evidence</h3><${EvidenceToggle} id=${'ev-'+cur.id} photos=${cur.photos} scans=${cur.scans} canEdit=${adm} onChange=${v=>{setPatrols(x=>x.map(q=>q.id===cur.id?{...q,...v,edited:new Date().toISOString()}:q));log('Changed patrol evidence','Patrols',cur.id);}}/>`}
 </${Drawer}>
 <${Modal} wide=${true} open=${ed&&!!cur} onClose=${()=>setEd(false)} title=${cur?'Edit patrol '+cur.id:''}>${cur&&ed&&html`<${PatrolEdit} key=${cur.id} p=${cur} onClose=${()=>setEd(false)}/>`}</${Modal}>
 <${ConfirmDel} open=${dl} onClose=${()=>setDl(false)} what=${cur?'patrol '+cur.id:''} onYes=${delP}/>
 <${Modal} open=${mk} onClose=${()=>setMk(false)} title="Create and assign a patrol"><${PatrolForm} onClose=${()=>setMk(false)}/></${Modal}>
 <${Modal} wide=${true} open=${!!mfe} onClose=${()=>setMe(null)} title=${'Edit '+(mfe||'')}>${mfe&&html`<${ManualPatrol} key=${mfe} who="admin" edit=${patrols.find(x=>x.id===mfe)} onClose=${()=>setMe(null)}/>`}</${Modal}>
 <${Modal} wide=${true} open=${mn} onClose=${()=>setMn(false)} title="Add a manual patrol">${mn&&html`<${ManualPatrol} who="admin" onClose=${id=>{setMn(false);if(typeof id==='string'){setOpen(id);setDt('info');}}}/>`}</${Modal}></div>`;
};

/* ---------- Incidents ---------- */
const REFER=['KWS','KFS (Forest Service)','KeFS (Fisheries Service)','Fisheries Department','Kenya Police Service','Administration Police','DCI','Kenya Coast Guard','County government','Other'];
const IncidentForm=({onClose})=>{
 const {setIncidents,log,toast,user,patrols,role}=useApp();
 const [f,setF]=useState({cat:INC_CATS[0],date:isoToday(),time:hhmm(),code:'',desc:'',unknown:false,vessels:[],persons:[{name:'',role:'',id:'',phone:''}],gear:'None',gearId:'',qty:'',ground:'',origin:'',actionTaken:'',ll:null,patrol:'',action:'',ref:'None',ev:[]});
 const u=k=>v=>setF(o=>({...o,[k]:v}));const sp=(i,k,v)=>setF(o=>({...o,persons:o.persons.map((x,j)=>j===i?{...x,[k]:v}:x)}));
 const pl0=newest(patrols||[]).slice(0,60);
 const save=()=>{if(!f.desc.trim()){toast('Describe what happened');return;}if(!f.unknown&&!f.persons.some(p=>p.name.trim())&&!cleanVes(f.vessels).length){toast('Add at least one person or vessel, or tick persons not identified');return;}
  const id=newId('INC');const la=f.ll?f.ll.lat:null,lo=f.ll?f.ll.lon:null;const xy=la!=null&&lo!=null?proj(la,lo):[null,null];
  const pl=f.unknown?[]:f.persons.filter(p=>p.name.trim()).map(p=>({name:p.name.trim(),role:p.role||'',id:(p.id||'').trim(),phone:(p.phone||'').trim()}));const pt=f.patrol&&patrols.find(p=>p.id===f.patrol);
  setIncidents(x=>[{id,iso:f.date,date:isoLabel(f.date),time:f.time,cat:f.cat,ranger:(pt&&pt.leader)||user,patrol:f.patrol||'—',desc:f.desc.trim(),personsList:pl,vesselsList:cleanVes(f.vessels),personsUnknown:f.unknown,persons:f.unknown?'Not identified':pl.length?pl.map(p=>p.name).join(', '):'Not identified',code:f.code,action:f.action.trim()||'Recorded by office',ref:f.ref||'None',stage:f.ref&&f.ref!=='None'?2:0,x:xy[0],y:xy[1],lat:la,lon:lo,loc:'sensitive',gear:f.gear||'None',gearId:f.gearId||'',qty:f.qty||'',ground:f.ground||'',origin:f.origin||'',actionTaken:f.actionTaken||'',photos:f.ev.map(e=>({...e}))},...x]);log('Reported incident','Events & Incidents',id);toast(id+' recorded');onClose();};
 return html`<div className="form"><${Field} label="Date" id="id1"><${Inp} id="id1" type="date" value=${f.date} onChange=${u('date')}/></${Field}><${Field} label="Time" id="id2"><${Inp} id="id2" type="time" value=${f.time} onChange=${u('time')}/></${Field}>
 <${Field} label="Category" id="id3"><${Sel} id="id3" value=${f.cat} onChange=${u('cat')} opts=${INC_CATS}/></${Field}><${Field} label="Infringement code" id="id4"><${Sel} id="id4" value=${f.code} onChange=${u('code')} opts=${infOpts()}/></${Field}>
 <${Field} label="Patrol (optional)" id="id7" wide=${true}><${Sel} id="id7" value=${f.patrol} onChange=${u('patrol')} opts=${[['','Not linked to a patrol'],...pl0.map(p=>[p.id,p.id+' · '+p.date+' · '+(p.leader||'')])]}/></${Field}>
 <${Field} label="What happened" id="id5" wide=${true}><textarea id="id5" rows="3" value=${f.desc} onChange=${e=>{const v=e.target.value;setF(o=>({...o,desc:v}));}}/></${Field}>
 <${VesselRows} list=${f.vessels} onChange=${v=>setF(o=>({...o,vessels:v}))} pre="ivs"/>
 <${Field} label="Persons not identified" id="id6" wide=${true}><${Toggle} id="id6" on=${f.unknown} onChange=${u('unknown')} label="Persons not identified"/></${Field}>
 ${!f.unknown&&f.persons.map((p,i)=>html`<${Field} key=${i} label=${'Person '+(i+1)} id=${'ip'+i} wide=${true}><div className="three four"><input aria-label=${'Person '+(i+1)+' name'} placeholder="Name" value=${p.name} onChange=${e=>sp(i,'name',e.target.value)}/><input aria-label=${'Person '+(i+1)+' ID'} placeholder="ID number" value=${p.id} onChange=${e=>sp(i,'id',e.target.value)}/><input aria-label=${'Person '+(i+1)+' phone'} placeholder="Phone" value=${p.phone} onChange=${e=>sp(i,'phone',e.target.value)}/><${Sel} id=${'ip-r'+i} value=${p.role||''} onChange=${v=>sp(i,'role',v)} opts=${ROLE_OPTS}/></div></${Field}>`)}
 ${!f.unknown&&html`<div className="wide"><${Btn} kind="small" onClick=${()=>setF(o=>({...o,persons:[...o.persons,{name:'',role:'',id:'',phone:''}]}))}>Add another person</${Btn}></div>`}
 <${Field} label="Gear type" id="ig1"><${Sel} id="ig1" value=${f.gear||'None'} onChange=${u('gear')} opts=${GEARS}/></${Field}><${Field} label="Gear ID" id="ig2"><${Inp} id="ig2" value=${f.gearId||''} onChange=${u('gearId')}/></${Field}><${Field} label="Gear quantity" id="ig3"><${Inp} id="ig3" value=${f.qty||''} onChange=${u('qty')}/></${Field}><${Field} label="Fishing ground" id="ig4"><${Inp} id="ig4" value=${f.ground||''} onChange=${u('ground')}/></${Field}><${Field} label="BMU origin" id="ig5"><${Inp} id="ig5" value=${f.origin||''} onChange=${u('origin')}/></${Field}><${Field} label="Action on Form 1A" id="ig6"><${Sel} id="ig6" value=${f.actionTaken||''} onChange=${u('actionTaken')} opts=${[['','Not recorded'],...ACTIONS]}/></${Field}>
 <${Field} label="GPS location (paste coordinates or choose on the map)" id="il1" wide=${true}><${GpsInput} id="il1" value=${f.ll} onChange=${u('ll')}/></${Field}>
 <${Field} label="Action taken" id="id8"><${Inp} id="id8" value=${f.action} onChange=${u('action')} placeholder="Recorded by office"/></${Field}>
 <${Field} label="Referred to" id="id9"><${Sel} id="id9" value=${f.ref} onChange=${u('ref')} opts=${['None',...REFER]}/></${Field}>
 <${Field} label="Evidence (photographs, scans and documents)" id="id10" wide=${true}><${EvidenceBox} id="id10" photos=${f.ev} scans=${[]} canEdit=${true} onChange=${v=>setF(o=>({...o,ev:v.photos}))}/></${Field}>
 <div className="form-foot wide"><${Btn} onClick=${onClose}>Cancel</${Btn}><${Btn} kind="primary" id="inc-save" onClick=${save}>Save incident</${Btn}></div></div>`;
};
const Incidents=()=>{
 const {role,incidents,setIncidents,log,toast,can,account}=useApp();
 const me=account.name;
 const {focusRef}=useApp();
 const [open,setOpen]=useState(null);const [cat,setCat]=useState('All');const [iq,setIq]=useState('');const [mk,setMk]=useState(false);const [auth,setAuth]=useState(REFER[0]);
 useEffect(()=>{const f=focusRef.current;if(f&&f.mod==='incidents'){if(f.id)setOpen(f.id);focusRef.current=null;}},[]);
 let list=newest(incidents);if(role==='ranger')list=list.filter(i=>i.ranger===me);if(role==='kws')list=list.filter(i=>i.ref==='KWS');
 list=list.filter(i=>cat==='All'||i.cat===cat);
 const itok=iq.toLowerCase().split(/\s+/).filter(Boolean);if(itok.length)list=list.filter(i=>{const h=_lc(incPairs(i).map(x=>x[1]).join(' | '));return itok.every(t=>h.includes(t));});
 const cur=open&&incidents.find(i=>i.id===open);
 const write=can('incidents')==='w';
 const [ed,setEd]=useState(false);const [dl,setDl]=useState(false);const adm=role==='admin';
 const delI=()=>{setIncidents(x=>x.filter(i=>i.id!==cur.id));log('Deleted incident','Events & Incidents',cur.id);toast('Incident '+cur.id+' deleted');setDl(false);setOpen(null);};
 const adv=()=>{const n=Math.min(4,cur.stage+1);setIncidents(x=>x.map(i=>i.id===cur.id?{...i,stage:n,ref:n===2?auth:i.ref}:i));log('Moved incident to '+STAGES[n],'Events & Incidents',cur.id);toast(cur.id+' is now: '+STAGES[n]);};
 const hasLoc=cur&&(cur.lat!=null||cur.x!=null);
 const ll=cur&&hasLoc?(cur.lat!=null?[cur.lat,cur.lon]:unproj(cur.x,cur.y)):null;
 return html`<div><${PageHead} title="Events & Incidents" sub="Report, review, refer, monitor and close">${write&&html`<${Btn} kind="primary" icon="plus" onClick=${()=>setMk(true)}>Report incident</${Btn}>`}</${PageHead}>
 <${Notice} tone="info" title="Records only">POps records and tracks incidents. It does not give enforcement powers. Referrals go to KWS, KFS, KeFS, the Fisheries Department, Police and other authorities.</${Notice}>
 <${Card}><div className="toolbar"><div className="search"><${Icon} n="search" s=${16}/><input id="inc-q" aria-label="Search incidents" placeholder="Search name, ID, vessel, reference" value=${iq} onChange=${e=>setIq(e.target.value)}/></div><div className="chips"><select aria-label="Filter by category" value=${cat} onChange=${e=>setCat(e.target.value)}><option>All</option>${INC_CATS.map(c=>html`<option key=${c}>${c}</option>`)}</select></div></div>
 <${Table} exp="Incidents" empty="No incidents recorded." sel=${open} onRow=${r=>setOpen(r.id)} cols=${[{h:'Reference',k:'id',cls:'mono'},{h:'Date and time',k:'date',cls:'nw',r:r=>r.date+(r.time?', '+r.time:'')},{h:'Category',k:'cat'},{h:'Vessels caught',k:'vesselsList',r:r=>vesTxt(r.vesselsList)||'—'},{h:'Reported by',k:'ranger'},{h:'Referral',k:'ref'},{h:'Stage',k:'stage',r:r=>html`<${Chip} t=${STAGES[r.stage]} tone=${r.stage===0?'warn':r.stage===4?'neutral':'info'}/>`}]} rows=${list}/></${Card}>
 <${Drawer} open=${!!cur} onClose=${()=>setOpen(null)} title=${cur?cur.id:''} sub=${cur?cur.cat:''} foot=${cur&&(adm||(write&&cur.stage<4))?html`<span className="btnrow">${adm&&html`<${Btn} kind="small" id="i-edit" onClick=${()=>setEd(true)}>Edit</${Btn}><${Btn} kind="small" id="i-del" onClick=${()=>setDl(true)}>Delete</${Btn}>`}${write&&cur.stage<4&&html`${cur.stage===1&&html`<${Sel} id="refa" value=${auth} onChange=${setAuth} opts=${REFER}/>`}<${Btn} kind="primary" onClick=${adv}>${['Start review','Record referral','Start monitoring','Close case'][cur.stage]}</${Btn}>`}</span>`:null}>
 ${cur&&html`<div className="stepper">${STAGES.map((s,i)=>html`<div key=${s} className=${'step '+(i<cur.stage||cur.stage>=4?'done':i===cur.stage?'now':'')}><i>${i<cur.stage||cur.stage>=4?html`<${Icon} n="check" s=${12} sw=${3}/>`:i+1}</i><span>${s}</span></div>`)}</div>
 <${KV} rows=${[['Date and time',cur.date+(cur.time?', '+cur.time:'')],['Patrol',cur.patrol],['Reporting ranger',cur.ranger],['Infringement',cur.code?infShow(cur.code)+'. '+infName(cur.code):'—'],['Description',cur.desc],['Vessels caught (not the patrol vessel)',cleanVes(cur.vesselsList).length?html`<ul className="plain">${cleanVes(cur.vesselsList).map((v,i)=>html`<li key=${i}>${v.name||'Unnamed vessel'}${v.id?' · ID '+v.id:''}</li>`)}</ul>`:'None recorded'],['Persons involved',(cur.personsList&&cur.personsList.length)?html`<ul className="plain">${cur.personsList.map((p,i)=>html`<li key=${i}>${p.name}${p.id?' · ID '+p.id:''}${p.phone?' · '+p.phone:''}</li>`)}</ul>`:cur.persons],['Action taken',cur.action],['Referral authority',cur.ref],['GPS location',role==='board'&&cur.loc==='sensitive'?'Restricted':ll?toDMS(ll[0],'N','S')+' / '+toDMS(ll[1],'E','W'):'Not recorded']]}/>
 <h3 className="mini-h">Evidence</h3><${EvidenceToggle} id=${'ev-'+cur.id} photos=${cur.photos} scans=${cur.scans} canEdit=${adm} onChange=${v=>{setIncidents(x=>x.map(q=>q.id===cur.id?{...q,...v,edited:new Date().toISOString()}:q));log('Changed incident evidence','Events & Incidents',cur.id);}}/><${IncExtras} cur=${cur}/>`}</${Drawer}>
 <${Modal} wide=${true} open=${ed&&!!cur} onClose=${()=>setEd(false)} title=${cur?'Edit incident '+cur.id:''}>${cur&&ed&&html`<${IncEdit} key=${cur.id} i=${cur} onClose=${()=>setEd(false)}/>`}</${Modal}>
 <${ConfirmDel} open=${dl} onClose=${()=>setDl(false)} what=${cur?'incident '+cur.id:''} onYes=${delI}/>
 <${Modal} wide=${true} open=${mk} onClose=${()=>setMk(false)} title="Report an incident"><${IncidentForm} onClose=${()=>setMk(false)}/></${Modal}></div>`;
};
