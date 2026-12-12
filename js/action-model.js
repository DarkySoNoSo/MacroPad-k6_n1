// Typed action grammar; only verified SDCX event types are compiled to firmware.
// Host capabilities are intentionally NEVER silently converted to device events.
const byte=n=>Number.isInteger(n)&&n>=0&&n<=255;
const word=n=>Number.isInteger(n)&&n>=0&&n<=65535;
const hostTypes=new Set(['text','url.open','app.launch','http.request']);
const deviceTypes=new Set(['keyboard.tap','keyboard.chord','mouse.click','mouse.wheel','delay']);
const ensure=(okay,message)=>{if(!okay)throw new Error('Ungültige Aktion: '+message)};

export function validateAction(action,depth=0) {
  ensure(depth<=16,'Verschachtelungsgrenze');
  ensure(action&&typeof action==='object'&&!Array.isArray(action),'Objekt erwartet');
  const {type}=action;
  ensure(typeof type==='string','Typ fehlt');
  if(type==='sequence') {
    ensure(Array.isArray(action.actions)&&action.actions.length>0&&action.actions.length<=128,'Sequenzgrenze');
    action.actions.forEach(a=>validateAction(a,depth+1));
  }else if(type==='repeat'){
    ensure(Number.isInteger(action.count)&&action.count>=1&&action.count<=64,'Wiederholungsgrenze');
    ensure(word(action.gapMs??0),'Wiederholungsabstand');
    validateAction(action.action,depth+1);
  }else if(deviceTypes.has(type)){
    if(type==='delay')ensure(word(action.ms),'Zeitgrenze');
    if(type==='keyboard.tap'||type==='keyboard.chord'){
      ensure(byte(action.key),'Tastencode');
      ensure(word(action.holdMs??40),'Haltezeit');
      ensure(word(action.afterMs??20),'Abstand');
    }
    if(type==='keyboard.chord'){
      ensure(Array.isArray(action.modifiers)&&action.modifiers.length<=8&&
        action.modifiers.every(n=>Number.isInteger(n)&&n>=224&&n<=231)&&
        new Set(action.modifiers).size===action.modifiers.length,'Modifier');
    }
    if(type==='mouse.click'){
      ensure([1,2,4,8,16].includes(action.button),'Mauscode');
      ensure(word(action.holdMs??40)&&word(action.afterMs??20),'Haltezeit');
    }
    if(type==='mouse.wheel'){
      ensure(['up','down','left','right'].includes(action.direction),'Richtung');
      ensure(word(action.afterMs??20),'Mausradabstand');
    }
  }else if(hostTypes.has(type)){
    if(type==='text')ensure(typeof action.text==='string'&&action.text.length>0&&action.text.length<=2048,'Textlänge');
    if(type==='url.open'||type==='http.request'){
      ensure(typeof action.url==='string'&&action.url.length<=2048,'URL');
      try{const u=new URL(action.url);ensure(['https:','http:'].includes(u.protocol),'URL-Protokoll');}
      catch{throw new Error('Ungültige Aktion: URL');}
    }
    if(type==='app.launch'){
      ensure(typeof action.path==='string'&&action.path.length>0&&action.path.length<=1024,'Programm-Pfad');
      ensure(action.args===undefined||(Array.isArray(action.args)&&action.args.length<=20&&action.args.every(s=>typeof s==='string'&&s.length<=256)),'Argumente');
    }
    if(type==='http.request')ensure(['GET','POST'].includes(action.method??'GET'),'HTTP-Methode');
  }else throw new Error('Ungültige Aktion: unbekannter Typ '+type);
  return action;
}

export function requiredExecutor(action) {
  validateAction(action);
  if(hostTypes.has(action.type))return 'host';
  if(action.type==='sequence')return action.actions.some(a=>requiredExecutor(a)==='host')?'host':'device';
  if(action.type==='repeat')return requiredExecutor(action.action);
  return 'device';
}

export function compileDeviceAction(action) {
  validateAction(action);
  if(requiredExecutor(action)!=='device')throw new Error('Host-Aktion kann nicht auf dem Gerät ausgeführt werden');
  const events=[];
  const append=(type,code,action,delay)=>events.push({type,code,action,delay});
  function compile(a){
    switch(a.type){
      case 'keyboard.tap':
        append(2,a.key,1,a.holdMs??40);
        append(2,a.key,2,a.afterMs??20);break;
      case 'keyboard.chord':
        for(const m of a.modifiers)append(2,m,1,0);
        append(2,a.key,1,a.holdMs??40);
        append(2,a.key,2,0);
        for(const m of a.modifiers.slice().reverse())append(2,m,2,0);
        events[events.length-1].delay=a.afterMs??20;break;
      case 'mouse.click':
        append(1,a.button,1,a.holdMs??40);
        append(1,a.button,2,a.afterMs??20);break;
      case 'mouse.wheel':
        append(a.direction==='left'||a.direction==='right'?4:3,
          a.direction==='up'||a.direction==='right'?1:255,1,a.afterMs??20);break;
      case 'delay':
        if(!events.length)throw new Error('Eine Pause am Sequenzanfang ist als SDCX-Gerätemakro nicht darstellbar');
        ensure(events[events.length-1].delay+a.ms<=65535,'16-Bit-Zeitgrenze');
        events[events.length-1].delay+=a.ms;break;
      case 'sequence':
        a.actions.forEach(compile);break;
      case 'repeat':
        for(let i=0;i<a.count;i++){
          compile(a.action);
          if(i<a.count-1){
            ensure(events.length>0,'Leere Wiederholung');
            ensure(events.at(-1).delay+a.gapMs<=65535,'16-Bit-Zeitgrenze');
            events.at(-1).delay+=a.gapMs;
          }
        }
        break;
      default:throw new Error('Host-Aktion ist nicht auf dem Gerät verfügbar');
    }
    ensure(events.length*4<=4032,'Makro-Speicherkapazität 4032 Byte');
  }
  compile(action);
  return {executor:'device',events,bytes:events.length*4};
}
