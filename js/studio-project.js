// Versioned local Studio project; never mirrors unverified firmware features.
import {validateAction} from './action-model.js';
export const STUDIO_STORAGE_KEY='macropad:studio:36ae_246f';
export const DEVICE_CAPABILITIES=Object.freeze({
  target:'36ae_246f',
  physicalButtons:6,
  physicalIndexMap:'unverified',
  encoderStatus:'unverified',
  storageSlots:28,
  profiles:6,
  firmwareLayers:1,
  macroSlots:16,
  macroBufferBytes:4096,
  usableMacroBytes:4032,
  hostExtensions:'opt-in'
});
const newProfile=i=>({id:'profile-'+(i+1),name:'Profil '+(i+1),bindings:{},rgbScene:null});
export const createStudioProject=()=>({
  schemaVersion:2,
  deviceKey:DEVICE_CAPABILITIES.target,
  title:'MacroPad Studio',
  profiles:Array.from({length:6},(_,i)=>newProfile(i)),
  hostActions:{},
  createdWith:'studio-2'
});
export function migrateStudioProject(source) {
  if(source?.schemaVersion===2)return source;
  if(source?.schemaVersion===1){
    const next=createStudioProject();
    if(Array.isArray(source.profileNames)){
      next.profiles.forEach((p,i)=>{
        if(typeof source.profileNames[i]==='string' && source.profileNames[i].length<=64)
          p.name=source.profileNames[i];
      });
    }
    return next;
  }
  throw new Error('Unbekannte Schema-Version für das Studio-Projekt');
}
export function validateStudioProject(project){
  if(!project || project.schemaVersion!==2)throw new Error('Ungültige Schema-Version');
  if(project.deviceKey!==DEVICE_CAPABILITIES.target)throw new Error('Falsches Zielgerät');
  if(typeof project.title!=='string'||project.title.length>120)throw new Error('Ungültiger Projekttitel');
  if(!Array.isArray(project.profiles)||project.profiles.length!==6)throw new Error('Ungültige Profilanzahl');
  const ids=new Set();
  for(const [i,p] of project.profiles.entries()){
    if(!p||typeof p.id!=='string'||p.id.length<1||p.id.length>64||ids.has(p.id))
      throw new Error('Ungültige Profil-ID '+i);
    ids.add(p.id);
    if(typeof p.name!=='string'||p.name.length>64)throw new Error('Ungültiger Profilname');
    if(!p.bindings || typeof p.bindings!=='object' || Array.isArray(p.bindings))
      throw new Error('Ungültige Tastenbelegung');
    for(const [key,action] of Object.entries(p.bindings)){
      if(!/^(0|[1-9]\d?)$/.test(key)||Number(key)>=28)
        throw new Error('Ungültiger Tastenindex');
      validateAction(action);
    }
    if(p.rgbScene!==null && p.rgbScene!==undefined &&
      (typeof p.rgbScene!=='string' || p.rgbScene.length>64))
      throw new Error('Ungültige RGB-Szene');
  }
  if(!project.hostActions||typeof project.hostActions!=='object'||Array.isArray(project.hostActions))
    throw new Error('Ungültige Host-Aktionen');
  for(const action of Object.values(project.hostActions))validateAction(action);
  return project;
}
export function readStudioProject(storage){
  const raw=storage.getItem(STUDIO_STORAGE_KEY);
  if(raw===null)return createStudioProject();
  return validateStudioProject(migrateStudioProject(JSON.parse(raw)));
}
export function writeStudioProject(storage,project){
  validateStudioProject(project);
  const snapshot=JSON.stringify(project);
  if(snapshot.length>2_000_000)throw new Error('Studio-Projekt ist zu gross');
  storage.setItem(STUDIO_STORAGE_KEY,snapshot);
  if(storage.getItem(STUDIO_STORAGE_KEY)!==snapshot)throw new Error('Studio-Projekt konnte nicht gespeichert werden');
  return project;
}

const cloneProject=project=>JSON.parse(JSON.stringify(project));
const profileIndex=(project,index)=>{
  validateStudioProject(project);
  if(!Number.isInteger(index)||index<0||index>=project.profiles.length)
    throw new Error('Ungültiger Profilindex');
  return index;
};

export function duplicateProfile(project,sourceIndex,targetIndex){
  profileIndex(project,sourceIndex);profileIndex(project,targetIndex);
  if(sourceIndex===targetIndex)throw new Error('Quell- und Zielprofil sind identisch');
  const next=cloneProject(project),source=next.profiles[sourceIndex],target=next.profiles[targetIndex];
  next.profiles[targetIndex]={...source,id:target.id,name:source.name+' (Kopie)'};
  return validateStudioProject(next);
}

export function compareProfiles(project,leftIndex,rightIndex){
  profileIndex(project,leftIndex);profileIndex(project,rightIndex);
  const left=project.profiles[leftIndex],right=project.profiles[rightIndex];
  const keys=new Set([...Object.keys(left.bindings),...Object.keys(right.bindings)]);
  return {
    bindingSlots:[...keys].filter(key=>JSON.stringify(left.bindings[key])!==JSON.stringify(right.bindings[key]))
      .map(Number).sort((a,b)=>a-b),
    nameChanged:left.name!==right.name,
    rgbChanged:left.rgbScene!==right.rgbScene
  };
}

export function batchSetBindings(project,index,slots,action){
  profileIndex(project,index);
  if(!Array.isArray(slots)||slots.length===0)throw new Error('Batch-Auswahl fehlt');
  const unique=[...new Set(slots)];
  if(unique.some(slot=>!Number.isInteger(slot)||slot<0||slot>=DEVICE_CAPABILITIES.storageSlots))
    throw new Error('Ungültiger Batch-Slotindex');
  validateAction(action);
  const next=cloneProject(project),bindings=next.profiles[index].bindings;
  for(const slot of unique)bindings[String(slot)]=JSON.parse(JSON.stringify(action));
  return validateStudioProject(next);
}

export class StudioProjectHistory{
  constructor(project,limit=50){
    validateStudioProject(project);
    if(!Number.isInteger(limit)||limit<1||limit>250)throw new Error('Ungültiges Studio-Verlaufslimit');
    this.limit=limit;this.project=cloneProject(project);this.past=[];this.future=[];
  }
  commit(project){
    validateStudioProject(project);
    const snapshot=cloneProject(project);
    if(JSON.stringify(snapshot)===JSON.stringify(this.project))return cloneProject(this.project);
    this.past.push(cloneProject(this.project));
    if(this.past.length>this.limit)this.past.shift();
    this.project=snapshot;this.future=[];
    return cloneProject(this.project);
  }
  undo(){
    if(this.past.length){this.future.push(cloneProject(this.project));this.project=this.past.pop();}
    return cloneProject(this.project);
  }
  redo(){
    if(this.future.length){this.past.push(cloneProject(this.project));this.project=this.future.pop();}
    return cloneProject(this.project);
  }
  get canUndo(){return this.past.length>0}
  get canRedo(){return this.future.length>0}
}
