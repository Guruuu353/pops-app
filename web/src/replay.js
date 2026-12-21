/* Route replay: plays a recorded patrol from start to end on the map. Shows moving, stopped, paused and signal-lost parts and the checks, incidents and observations as the boat passes them. */
const rpPrep=p=>{
 const pts=(p.track||[]).filter(q=>q&&isFinite(q[0])&&isFinite(q[1]));if(pts.length<2)return null;
 const t=pts.map(q=>+q[3]);const hasT=t.every(x=>isFinite(x))&&t[t.length-1]>t[0];
 const w=[0];const st=['Moving'];
 for(let i=1;i<pts.length;i++){const f=pts[i][2];const dt=hasT?Math.max(0,t[i]-t[i-1]):0;const d=haversine(pts[i-1],pts[i]);
  let state='Moving',wt=1;
  if(f===1){state='Paused';wt=14;}else if(f===2){state='Signal lost';wt=14;}else if(dt>90&&d<40){state='Stopped';wt=12;}
  w.push(w[i-1]+wt);st.push(state);}
 const evs=(p.events||[]).filter(e=>e&&e.ll&&e.ll.length>1&&ACT_STY[e.k]&&!['offline','online','gps_lost','gps_ok','halt','gap'].includes(e.k)).map(e=>{let bi=0,bd=1e12;pts.forEach((q,i)=>{const d=haversine(q,e.ll);if(d<bd){bd=d;bi=i;}});return {i:bi,label:ACT_STY[e.k][1]+(e.n&&e.n!==ACT_STY[e.k][1]?': '+String(e.n).slice(0,60):''),k:e.k};}).sort((a,b)=>a.i-b.i);
 const t0=tmin(p.start);
 const clock=i=>{if(!hasT||t0==null||isNaN(t0))return '';const m=t0+Math.floor((t[i]-t[0])/60);return T12(pad(Math.floor(m/60)%24)+':'+pad(m%60));};
 return {pts,w,st,evs,clock,total:w[w.length-1],hasT};
};
const RoutePlayer=({p,onFrame,auto})=>{
 const R=useMemo(()=>rpPrep(p),[p.id,(p.track||[]).length]);
 const [pos,setPos]=useState(0);const [play,setPlay]=useState(false);const auto1=useRef(false);useEffect(()=>{if(auto&&R&&!auto1.current){auto1.current=true;const t=setTimeout(()=>setPlay(true),700);return()=>clearTimeout(t);}},[R]);const [spd,setSpd]=useState(1);const raf=useRef(0);const last=useRef(0);const posR=useRef(0);
 const idxOf=v=>{if(!R)return 0;let lo=0,hi=R.w.length-1;while(lo<hi){const m=(lo+hi+1)>>1;if(R.w[m]<=v)lo=m;else hi=m-1;}return lo;};
 useEffect(()=>{posR.current=pos;},[pos]);
 useEffect(()=>{if(!play||!R)return;last.current=performance.now();const dur=60000/spd;const tick=now=>{const dt=now-last.current;last.current=now;let n=posR.current+dt/dur*R.total;if(n>=R.total){n=R.total;setPos(n);setPlay(false);return;}posR.current=n;setPos(n);raf.current=requestAnimationFrame(tick);};raf.current=requestAnimationFrame(tick);return()=>cancelAnimationFrame(raf.current);},[play,spd,R]);
 const i=R?idxOf(pos):0;
 useEffect(()=>{if(!onFrame)return;if(!R){onFrame(null);return;}onFrame({id:p.id,pts:R.pts,upto:i,state:R.st[i]});},[i,R]);
 useEffect(()=>()=>{if(onFrame)onFrame(null);},[]);
 if(!R)return null;
 const passed=R.evs.filter(e=>e.i<=i);const lastEv=passed[passed.length-1];
 const cnt={Moving:0,Stopped:0,Paused:0,'Signal lost':0};
 const stc={Moving:'good',Stopped:'warn',Paused:'warn','Signal lost':'crit'}[R.st[i]]||'info';
 return html`<div className="rplay" role="group" aria-label="Route replay">
  <div className="rp-row"><button type="button" className="btn small primary" id="rp-play" onClick=${()=>{if(pos>=R.total-0.01){setPos(0);posR.current=0;}setPlay(v=>!v);}}>${play?'Pause':(pos>0&&pos<R.total-0.01?'Resume':'Play route')}</button>
   <button type="button" className="btn small" id="rp-restart" onClick=${()=>{setPlay(false);setPos(0);posR.current=0;}}>Restart</button>
   <select aria-label="Replay speed" id="rp-speed" value=${spd} onChange=${e=>setSpd(+e.target.value)}><option value="0.5">Slow</option><option value="1">Normal</option><option value="2">Fast</option><option value="4">Very fast</option></select>
   <span className=${'chip '+stc}><i/>${R.st[i]}</span>${R.clock(i)&&html`<b className="rp-clock">${R.clock(i)}</b>`}</div>
  <input type="range" id="rp-seek" aria-label="Replay position" min="0" max=${R.total} step="0.1" value=${pos} onChange=${e=>{setPlay(false);setPos(+e.target.value);posR.current=+e.target.value;}}/>
  <div className="muted small">${lastEv?'Passed: '+lastEv.label:'Start of the patrol'} · point ${i+1} of ${R.pts.length}</div></div>`;
};
/* patrol map with the replay controls above it */
const ReplayMap=({p,layers,items,tracks,height=260,done})=>{
 const [rp,setRp]=useState(null);
 return html`<div>${done&&html`<${RoutePlayer} key=${p.id} p=${p} auto=${true} onFrame=${setRp}/>`}<div className="mapbox"><${OpsMap} key=${p.id} layers=${layers} items=${items} tracks=${tracks} sel=${null} fit="tracks" compact=${true} height=${height} replay=${rp}/></div></div>`;
};
