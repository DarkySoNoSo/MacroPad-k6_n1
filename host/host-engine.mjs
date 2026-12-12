// Isolated, permission-gated Windows host action router.
// No arbitrary shell strings, no execution without explicit --execute.
import {validateAction} from '../js/action-model.js';
import {validateStudioProject} from '../js/studio-project.js';
export const TARGET_DEVICE=Object.freeze({token:'36ae_246f',vendorId:0x36ae,productId:0x246f});
const canon=s=>String(s).replaceAll('/','\\').toLowerCase();
const permissionKeys=new Set(['input','text','http','urls','executables']);
const localExecutable=/^[a-zA-Z]:\\[^\0\r\n]+$/;

export function isTargetEvent(event){
  return !!event&&event.type==='key'&&event.device===TARGET_DEVICE.token&&
    event.vendorId===TARGET_DEVICE.vendorId&&event.productId===TARGET_DEVICE.productId&&
    event.verifiedTarget===true;
}

export function validateHostPermissions(source={}){
  if(!source||typeof source!=='object'||Array.isArray(source))throw new Error('Ungueltige Host-Berechtigungen');
  for(const key of Object.keys(source))if(!permissionKeys.has(key))throw new Error('Unbekanntes Berechtigungsfeld '+key);
  for(const key of ['input','text','http'])
    if(source[key]!==undefined&&typeof source[key]!=='boolean')throw new Error('Ungueltiges Berechtigungsfeld '+key);
  if(!Array.isArray(source.urls??[])||!Array.isArray(source.executables??[]))throw new Error('Invalid host permission lists');
  const urls=(source.urls??[]).map(value=>{
    if(typeof value!=='string')throw new Error('Ungueltige Berechtigungs-URL');
    let parsed;try{parsed=new URL(value)}catch{throw new Error('Ungueltige Berechtigungs-URL')}
    if(!['https:','http:'].includes(parsed.protocol)||parsed.username||parsed.password||parsed.origin==='null')
      throw new Error('Ungueltige Berechtigungs-URL');
    return parsed.origin;
  });
  const executables=(source.executables??[]).map(value=>{
    if(typeof value!=='string'||!localExecutable.test(value))throw new Error('Ungueltiger ausfuehrbarer Pfad in Berechtigungen');
    return value;
  });
  return Object.freeze({input:source.input===true,text:source.text===true,http:source.http===true,
    urls:Object.freeze(urls),executables:Object.freeze(executables)});
}
const urlAllowed=(url,permissions)=> {
  try{
    const parsed=new URL(url);
    return ['https:','http:'].includes(parsed.protocol)&&
      (permissions.urls??[]).some(origin=>parsed.origin===new URL(origin).origin);
  }catch{return false;}
};

export function canExecute(action,permissions={}){
  validateAction(action);
  switch(action.type){
    case 'sequence':return action.actions.every(a=>canExecute(a,permissions));
    case 'repeat':return canExecute(action.action,permissions);
    case 'delay':return true;
    case 'text':return permissions.text===true;
    case 'url.open':return urlAllowed(action.url,permissions);
    case 'http.request':return permissions.http===true&&urlAllowed(action.url,permissions);
    case 'app.launch':return (permissions.executables??[]).some(path=>canon(path)===canon(action.path));
    case 'keyboard.tap':case 'keyboard.chord':case 'mouse.click':case 'mouse.wheel':
      return permissions.input===true;
    default:return false;
  }
}

export class HostEngine {
  constructor({project,keyMap={},permissions={},dispatch,sleep=ms=>new Promise(r=>setTimeout(r,ms)),onLog=()=>{},dryRun=true}){
    validateStudioProject(project);
    if(!keyMap||typeof keyMap!=='object'||Array.isArray(keyMap))throw new Error('Ungültige Host-Tastenbelegung');
    for(const [scan,slot] of Object.entries(keyMap)){
      if(!/^(\d+|\d+:\d+)$/.test(scan)||!Number.isInteger(slot)||slot<0||slot>=28)
        throw new Error('Ungültige Host-Tastenbelegung: '+scan);
    }
    if(!dryRun&&typeof dispatch!=='function')throw new Error('Active host mode requires an explicit dispatch function');
    this.project=project;this.keyMap=keyMap;this.permissions=validateHostPermissions(permissions);
    this.dispatch=dispatch??(async()=>{});this.sleep=sleep;this.onLog=onLog;this.dryRun=dryRun;
    this.profile=0;this.pressed=new Set();this.history=[];
  }
  setProfile(index){
    if(!Number.isInteger(index)||index<0||index>=6)throw new Error('Ungültiger Host-Profilindex');
    this.profile=index;
    this.pressed.clear();
  }
  log(type,detail){
    const entry={at:new Date().toISOString(),type,detail};
    this.history.push(entry);
    if(this.history.length>300)this.history.shift();
    this.onLog(entry);
  }
  async execute(action,depth=0){
    if(depth>16)throw new Error('Host-Verschachtelungsgrenze');
    validateAction(action);
    if(!canExecute(action,this.permissions)){
      this.log('denied',action.type);
      return;
    }
    if(action.type==='sequence'){
      for(const child of action.actions)await this.execute(child,depth+1);
      return;
    }
    if(action.type==='repeat'){
      for(let i=0;i<action.count;i++){
        await this.execute(action.action,depth+1);
        if(i<action.count-1 && action.gapMs)await this.sleep(action.gapMs);
      }
      return;
    }
    if(action.type==='delay'){
      if(!this.dryRun)await this.sleep(action.ms);
      return;
    }
    if(this.dryRun){
      this.log('dry-run',action.type);
      return;
    }
    await this.dispatch(action);
    this.log('executed',action.type);
  }
  async handle(event){
    if(!isTargetEvent(event))return;
    if(!Number.isInteger(event.vKey)||event.vKey<0||event.vKey>255)return;
    const key=String(event.vKey)+':'+String(event.scan??0);
    if(event.isDown!==true){
      this.pressed.delete(key);
      return;
    }
    if(this.pressed.has(key))return;
    this.pressed.add(key);
    const slot=this.keyMap[key]??this.keyMap[String(event.vKey)];
    if(slot===undefined)return;
    const action=this.project.profiles[this.profile].bindings[String(slot)];
    if(!action)return;
    try{
      await this.execute(action);
    }catch(error){
      this.log('failed',error.message);
      throw error;
    }
  }
}
