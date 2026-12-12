// SDCX macro timing editor. Operates on stored event delays; no firmware changes.
// Each event's 16-bit delay is the interval to the next event.
export const MAX_MACRO_DELAY_MS = 65535;

export function macroTimingStats(events) {
  const intervals=events.slice(0,-1).map(e => Number(e.delay || 0));
  return {
    events: events.length,
    durationMs: intervals.reduce((sum,n)=>sum+n,0),
    maxPauseMs: intervals.length ? Math.max(...intervals) : 0,
    averageMs: intervals.length ? Math.round(intervals.reduce((a,b)=>a+b,0)/intervals.length) : 0
  };
}

function integerInRange(value, minimum, maximum, description) {
  const n=Number(value);
  if (!Number.isInteger(n)||n<minimum||n>maximum) {
    throw new Error(description+' muss zwischen '+minimum+' und '+maximum+' liegen');
  }
  return n;
}
function speedInRange(value) {
  const n=Number(value);
  if (!Number.isFinite(n)||n<0.25||n>8) {
    throw new Error('Tempo muss zwischen 0.25x und 8x liegen');
  }
  return n;
}
function holdsNext(events,i) {
  const here=events[i];
  const next=events[i+1];
  return !!next && here.action===1 && next.action===2 &&
    here.type===next.type && here.code===next.code &&
    (here.type===1 || here.type===2);
}

export function transformMacroTiming(events,options={}) {
  if (!Array.isArray(events))throw new Error('Ungültige Makroereignisse');
  const mode=options.mode||'scale';
  const minDelayMs=integerInRange(options.minDelayMs??5,0,500,'Mindestabstand');
  const minHoldMs=integerInRange(options.minHoldMs??30,0,500,'Mindest-Haltezeit');
  const speed=mode==='scale'?speedInRange(options.speed??1):1;
  const start=mode==='ramp'?speedInRange(options.startSpeed??1):1;
  const end=mode==='ramp'?speedInRange(options.endSpeed??4):1;
  const gap=mode==='uniform'?integerInRange(options.gapMs??40,0,65535,'Abstand'):0;
  const cap=mode==='trim'?integerInRange(options.maxPauseMs??250,0,65535,'Pausenlimit'):0;
  const press=mode==='stroke'?integerInRange(options.pressMs??40,0,65535,'Haltezeit'):0;
  const between=mode==='stroke'?integerInRange(options.gapMs??50,0,65535,'Tastenabstand'):0;
  if(!['scale','ramp','uniform','trim','stroke'].includes(mode))throw new Error('Unbekannter Zeitmodus');

  const transformed=events.map((event,i)=>{
    const original=integerInRange(event.delay??0,0,65535,'Makro-Verzögerung');
    if (i===events.length-1 || (mode==='scale' && speed===1))return {...event};
    let next=original;
    if(mode==='scale') next=original/speed;
    else if(mode==='ramp') {
      const factor=start+(end-start)*(i/Math.max(1,events.length-2));
      next=original/factor;
    } else if(mode==='uniform') next=gap;
    else if(mode==='trim') next=Math.min(original,cap);
    else if(mode==='stroke') {
      const following=events[i+1];
      if(holdsNext(events,i)) next=press;
      else if(event.action===2 && following.action===1) next=between;
    }
    const protectedHold=holdsNext(events,i);
    // Keep intentional zero-gap chords while protecting pressed->released taps.
    if (next>0)next=Math.max(minDelayMs,next);
    if(protectedHold)next=Math.max(next,minHoldMs);
    next=Math.round(next);
    if (next>MAX_MACRO_DELAY_MS) {
      throw new Error('Zeit überschreitet 16-Bit-Grenze von 65535 ms');
    }
    return {...event,delay:next};
  });
  // 1x is an exact identity operation, including short recorded presses.
  if(mode==='scale' && speed===1)return transformed;
  // Adjacent-event protection alone misses overlapping modifier chords.
  const pressed=new Map();
  for(let i=0;i<transformed.length;i++){
    const event=transformed[i];
    if(event.type!==1 && event.type!==2)continue;
    const key=event.type+':'+event.code;
    if(event.action===1){
      if(!pressed.has(key))pressed.set(key,i);
    }else if(event.action===2 && pressed.has(key)){
      const startIndex=pressed.get(key);
      pressed.delete(key);
      let duration=0;
      for(let j=startIndex;j<i;j++)duration+=transformed[j].delay;
      if(duration<minHoldMs){
        const prior=transformed[i-1];
        const corrected=prior.delay+minHoldMs-duration;
        if(corrected>MAX_MACRO_DELAY_MS)throw new Error('Zeit überschreitet 16-Bit-Grenze von 65535 ms');
        prior.delay=corrected;
      }
    }
  }
  return transformed;
}

// Compile a repeated sequence using only the existing four-byte SDCX events.
// All pressed keys must be released within one iteration, otherwise the loop
// could leave keys pressed or alter semantics across iteration boundaries.
export function repeatMacroEvents(events,count,gapMs=100) {
  const repeats=integerInRange(count,1,64,'Wiederholungsanzahl');
  const gap=integerInRange(gapMs,0,65535,'Pause');
  if(!Array.isArray(events)||!events.length)throw new Error('Kein Makro zum Wiederholen');
  const pressed=new Set();
  for(const e of events){
    const key=e.type+':'+e.code;
    if(e.action===1){
      if(pressed.has(key))throw new Error('Taste wurde mehrfach gedrückt ohne Freigabe');
      pressed.add(key);
    } else if(e.action===2){
      if(!pressed.delete(key))throw new Error('Taste nicht freigegeben: ungültige Ereignisfolge');
    }
  }
  if(pressed.size)throw new Error('Taste nicht freigegeben (losgelassen): Wiederholung nicht möglich');
  if(events.length*repeats*4>4032)throw new Error('Makro-Kapazität überschritten');
  const combined=[];
  for(let iteration=0;iteration<repeats;iteration++){
    for(let i=0;i<events.length;i++){
      const source=events[i];
      const boundary=i===events.length-1&&iteration<repeats-1;
      combined.push({...source,delay:boundary?gap:source.delay});
    }
  }
  return combined;
}

// Real timestamp capture: the current event determines the previous gap.
// Call only for non-repeat key events using performance.now().
export function recordMacroEvent(events,event,now,previousTime) {
  const time=Number(now);
  if(!Number.isFinite(time)||time<0)throw new Error('Ungültiger Zeitstempel');
  const result=events.map(e=>({...e}));
  if(previousTime!==null && result.length){
    const diff=Math.max(0,time-previousTime);
    result[result.length-1].delay=Math.min(MAX_MACRO_DELAY_MS,Math.round(diff));
  }
  result.push({...event,delay:20});
  return {events:result,previousTime:time};
}
