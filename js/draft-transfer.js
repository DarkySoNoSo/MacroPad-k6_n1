// Transfers a validated local workspace to a real k6_n1.
// All reads and the local backup MUST succeed before the first hardware write.
// No bootloader, reset, firmware-flash or undocumented commands.
import {TARGET,DRAFT_KEY} from './draft.js';

const FIELDS=['type','code1','code2','code3'];
const LIGHT=['type','mode','brightness','speed','direction','color','singleColorIndex','h','s','v'];
const same=(a,b)=>JSON.stringify(a)===JSON.stringify(b);
const toLight=d=>({
  type:d[0],mode:d[2],brightness:d[3],speed:d[4],direction:d[5],
  color:d[6],singleColorIndex:d[7],h:d[8],s:d[9],v:d[10]
});
const toKeys=data=>Array.from({length:data.length/4},(_,i)=>({
  type:data[i*4],code1:data[i*4+1],code2:data[i*4+2],code3:data[i*4+3]
}));
const equalKeys=(a,b)=>a.length===b.length &&
  a.every((key,i)=>FIELDS.every(f=>Number(key[f]||0)===Number(b[i]?.[f]||0)));
const equalLight=(a,b)=>LIGHT.every(f=>Number(a[f]||0)===Number(b[f]||0));

// Read-only import of the current physical configuration into the workspace.
// Profile selection is restored in finally. Existing drafts are preserved.
export async function captureKeyboardToDraft(kb,{storage,hardwareConfig,keyCount,onProgress=()=>{}}) {
  if(kb?.key!==TARGET)throw new Error('Nicht unterstütztes USB-Gerät: erwartet G-LRA k6_n1 ('+TARGET+')');
  if(hardwareConfig.profileCount!==6 || hardwareConfig.layerCount!==1 || keyCount!==28) {
    throw new Error('Gerät hat nicht die erwartete Profil-, Ebenen- oder Tastenstruktur');
  }
  const original=hardwareConfig.profile;
  const keys=[];
  try {
    for(let i=0;i<6;i++){
      onProgress('Lese Hardware-Profil '+(i+1)+'/6');
      await kb.setProfile(i);
      const records=await kb.readKeys(28,0);
      if(records.length!==28)throw new Error('Unvollständige Tastenliste');
      keys.push([records.flatMap(k=>FIELDS.map(f=>k[f]??0))]);
    }
    const colors=await kb.readColors(28);
    const light=await kb.getLight();
    const macros=await kb.readMacroBuffer();
    if(colors.length!==28||macros.length!==4096)throw new Error('Unvollständige Gerätedaten');
    const snapshot={
      version:1,key:TARGET,profile:original,sleep:hardwareConfig.autoSleepTime??0,
      keys,colors:colors.flat(),macros:Array.from(macros),
      light:[light.type,0,light.mode,light.brightness,light.speed,
        light.direction,light.color,light.singleColorIndex,light.h,light.s,light.v]
    };
    // Never destroy the current project without a recoverable previous copy.
    const previous=storage.getItem(DRAFT_KEY);
    if(previous)storage.setItem('macropad:previousWorkspace:'+TARGET,previous);
    storage.setItem(DRAFT_KEY,JSON.stringify(snapshot));
    return snapshot;
  } finally {
    await kb.setProfile(original);
  }
}

export async function transferDraftToKeyboard(kb,draft,{storage,hardwareConfig,keyCount,onProgress=()=>{}}) {
  if(!draft || draft.key!==TARGET)throw new Error('Zielgerät des Arbeitsentwurfs stimmt nicht');
  if(kb?.key!==TARGET)throw new Error('Nicht unterstütztes USB-Gerät: erwartet G-LRA k6_n1 ('+TARGET+')');
  if(!hardwareConfig || hardwareConfig.profileCount!==6 ||
     hardwareConfig.layerCount!==1) throw new Error('Profil- oder Ebenenstruktur des Geräts weicht ab');
  if(keyCount!==28)throw new Error('Tastenzuordnung des Geräts weicht ab');
  if(!Array.isArray(draft.keys)||draft.keys.length!==6 ||
    !Array.isArray(draft.colors)||draft.colors.length!==84||
    !Array.isArray(draft.macros)||draft.macros.length!==4096||
    !Array.isArray(draft.light)||draft.light.length!==11) {
    throw new Error('Unvollständiger Arbeitsentwurf');
  }
  const original=hardwareConfig.profile;
  let backup=null;
  let writtenProfiles=0;
  let writeStarted=false;
  try {
    onProgress('Lese die Hardware unverändert für eine vollständige Sicherung');
    const profiles=[];
    for(let i=0;i<6;i++){
      await kb.setProfile(i);
      profiles.push(await kb.readKeys(28,0));
      if(profiles[i].length!==28)throw new Error('Tasten nicht vollständig lesbar');
    }
    const colors=await kb.readColors(28);
    const light=await kb.getLight();
    const macros=await kb.readMacroBuffer();
    if(macros.length!==4096||colors.length!==28)throw new Error('Hardware-Sicherung unvollständig');
    backup={version:1,device:TARGET,profiles,colors,light,
      macros:Array.from(macros),sleep:hardwareConfig.autoSleepTime??0,
      capturedAt:new Date().toISOString()};
    const backupKey='macropad:deviceBackup:'+TARGET;
    const previousBackup=storage.getItem(backupKey);
    if(previousBackup!==null){
      const prefix='macropad:deviceBackupHistory:'+TARGET+':';
      let counter=1;
      while(storage.getItem(prefix+String(counter).padStart(6,'0'))!==null)counter++;
      const historyKey=prefix+String(counter).padStart(6,'0');
      storage.setItem(historyKey,previousBackup);
      if(storage.getItem(historyKey)!==previousBackup)throw new Error('Vorheriges Backup konnte nicht archiviert werden');
    }
    const backupJson=JSON.stringify(backup);
    storage.setItem(backupKey,backupJson);
    if(storage.getItem(backupKey)!==backupJson)throw new Error('Sicherung konnte nicht gespeichert werden');
    onProgress('Hardware-Backup sicher lokal gespeichert');

    for(let i=0;i<6;i++){
      await kb.setProfile(i);
      const wanted=toKeys(draft.keys[i][0]);
      if(!equalKeys(wanted,profiles[i])) {
        onProgress('Übertrage Profil '+(i+1)+' von 6');
        writeStarted=true;
        await kb.writeKeys(wanted,0);
        const actual=await kb.readKeys(28,0);
        if(!equalKeys(wanted,actual))throw new Error('Tasten-Rücklesefehler in Profil '+(i+1));
        writtenProfiles++;
      }
    }
    const wantedColors=Array.from({length:28},(_,i)=>draft.colors.slice(i*3,i*3+3));
    if(!same(colors,wantedColors)){
      onProgress('Übertrage RGB-Tastenfarben');
      writeStarted=true;
      await kb.writeColors(wantedColors);
      const actual=await kb.readColors(28);
      if(!same(actual,wantedColors))throw new Error('Farb-Rückleseprüfung fehlgeschlagen');
    }
    const wantedLight=toLight(draft.light);
    if(!equalLight(light,wantedLight)){
      onProgress('Übertrage Beleuchtung');
      writeStarted=true;
      await kb.setLight(wantedLight);
      const actual=await kb.getLight();
      // Hardware mode 0 may normalize color to 0.
      if(!equalLight(actual,{...wantedLight,color:wantedLight.mode===0?0:wantedLight.color})){
        throw new Error('Beleuchtungs-Rückleseprüfung fehlgeschlagen');
      }
    }
    const wantedMacros=Uint8Array.from(draft.macros);
    if(!macros.every((x,i)=>x===wantedMacros[i])){
      onProgress('Übertrage 4096 Byte Makrodaten');
      writeStarted=true;
      await kb.writeMacroBuffer(wantedMacros);
      const actual=await kb.readMacroBuffer();
      if(actual.length!==4096||!wantedMacros.every((x,i)=>x===actual[i])){
        throw new Error('Makro-Rückleseprüfung fehlgeschlagen; Originalbackup bleibt erhalten');
      }
    }
    if((hardwareConfig.autoSleepTime??0)!==draft.sleep){
      onProgress('Übertrage Standby-Zeit');
      writeStarted=true;
      await kb.setAutoSleep(draft.sleep);
      const actual=await kb.getConfig();
      if(actual.autoSleepTime!==draft.sleep)throw new Error('Standby-Rückleseprüfung fehlgeschlagen');
    }
    onProgress('Übertragung erfolgreich geprüft');
    return {backupMade:true,writtenProfiles};
  } catch(error) {
    if(!writeStarted || !backup)throw error;
    try {
      await restoreHardwareSnapshot(kb,backup,onProgress);
    }catch(rollbackError){
      throw new Error('Übertragung fehlgeschlagen ('+error.message+'); automatische Wiederherstellung fehlgeschlagen ('+rollbackError.message+'). Das ursprüngliche Backup bleibt gespeichert.');
    }
    throw new Error('Übertragung fehlgeschlagen ('+error.message+'); vorheriger Gerätezustand automatisch wiederhergestellt');
  } finally {
    await kb.setProfile(original);
  }
}

const validByte = value => Number.isInteger(value) && value>=0 && value<=255;
const validWord = value => Number.isInteger(value) && value>=0 && value<=65535;

// Convert the exact, versioned 4096-byte hardware backup into a transfer image.
// This does not touch the active offline workspace.
export function hardwareBackupToDraft(backup) {
  if(!backup || backup.version!==1 || backup.device!==TARGET ||
     !Array.isArray(backup.profiles) || backup.profiles.length!==6 ||
     !validWord(backup.sleep) ||
     !Array.isArray(backup.macros) || backup.macros.length!==4096 ||
     backup.macros.some(value=>!validByte(value)) ||
     !Array.isArray(backup.colors) || backup.colors.length!==28 ||
     backup.colors.some(rgb=>!Array.isArray(rgb)||rgb.length!==3||rgb.some(value=>!validByte(value))) ||
     !backup.light || LIGHT.some(field=>!validByte(backup.light[field]))) {
    throw new Error('Ungültiges Hardware-Backup');
  }
  const keys=backup.profiles.map(profile=>{
    if(!Array.isArray(profile)||profile.length!==28 ||
       profile.some(key=>!key||FIELDS.some(field=>!validByte(key[field])))) {
      throw new Error('Ungültiges Hardware-Backup: Tastenbelegung');
    }
    return [profile.flatMap(key=>FIELDS.map(field=>key[field]))];
  });
  return {
    version:1,key:TARGET,profile:0,sleep:backup.sleep,
    keys,colors:backup.colors.flat(),macros:backup.macros.slice(),
    light:[backup.light.type,0,...LIGHT.slice(1).map(field=>backup.light[field])]
  };
}

export async function restoreDeviceBackupToKeyboard(kb,backup,options) {
  const originalImage=hardwareBackupToDraft(backup);
  return transferDraftToKeyboard(kb,originalImage,options);
}

async function restoreHardwareSnapshot(kb,backup,onProgress) {
  onProgress('Übertragung fehlgeschlagen: versuche vorherigen Zustand wiederherzustellen');
  hardwareBackupToDraft(backup);
  for(let i=0;i<6;i++){
    await kb.setProfile(i);
    const current=await kb.readKeys(28,0);
    if(!equalKeys(current,backup.profiles[i])){
      await kb.writeKeys(backup.profiles[i],0);
      if(!equalKeys(await kb.readKeys(28,0),backup.profiles[i]))throw new Error('Rollback-Tastenprüfung Profil '+(i+1));
    }
  }
  const colors=await kb.readColors(28);
  if(!same(colors,backup.colors)){
    await kb.writeColors(backup.colors);
    if(!same(await kb.readColors(28),backup.colors))throw new Error('Rollback-Farbprüfung');
  }
  const light=await kb.getLight();
  if(!equalLight(light,backup.light)){
    await kb.setLight(backup.light);
    const actual=await kb.getLight();
    const normalized={...backup.light,color:backup.light.mode===0?0:backup.light.color};
    if(!equalLight(actual,normalized))throw new Error('Rollback-Lichtprüfung');
  }
  const currentMacros=await kb.readMacroBuffer();
  const originalMacros=Uint8Array.from(backup.macros);
  if(currentMacros.length!==4096 || !originalMacros.every((value,i)=>value===currentMacros[i])){
    await kb.writeMacroBuffer(originalMacros);
    const actual=await kb.readMacroBuffer();
    if(actual.length!==4096 || !originalMacros.every((value,i)=>value===actual[i])){
      throw new Error('Rollback-Makroprüfung');
    }
  }
  if((await kb.getConfig()).autoSleepTime!==backup.sleep){
    await kb.setAutoSleep(backup.sleep);
    if((await kb.getConfig()).autoSleepTime!==backup.sleep)throw new Error('Rollback-Standbyprüfung');
  }
  onProgress('Vorheriger Gerätezustand nach Abbruch zurückgelesen');
}
