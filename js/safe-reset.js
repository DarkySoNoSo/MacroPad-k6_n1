import {hardwareBackupToDraft,restoreDeviceBackupToKeyboard} from './draft-transfer.js';
import {decodeMacros} from './macros.js';
const TARGET='36ae_246f';
const fields=['type','code1','code2','code3'];

export async function captureAndStoreHardwareBackup(kb,{storage,hardwareConfig,keyCount,onProgress=()=>{}}){
  if(kb?.key!==TARGET||!hardwareConfig||hardwareConfig.profileCount!==6||
     hardwareConfig.layerCount!==1||keyCount!==28)throw new Error('Falsches Zielgerät für Hardware-Sicherung');
  const original=hardwareConfig.profile;
  const profiles=[];
  try {
    for(let i=0;i<6;i++){
      onProgress('Sichere Profil '+(i+1)+'/6');
      await kb.setProfile(i);
      const keys=await kb.readKeys(keyCount,0);
      if(keys.length!==keyCount)throw new Error('Unvollständiges Profil');
      profiles.push(keys);
    }
    const [colors,light,macros]=await Promise.all([
      kb.readColors(keyCount),kb.getLight(),kb.readMacroBuffer()
    ]);
    if(colors.length!==keyCount||macros.length!==4096)throw new Error('Hardware-Sicherung unvollständig');
    const backup={version:1,device:TARGET,profiles,colors,light,
      macros:Array.from(macros),sleep:hardwareConfig.autoSleepTime??0,
      capturedAt:new Date().toISOString()};
    hardwareBackupToDraft(backup);
    const key='macropad:deviceBackup:'+TARGET;
    const previous=storage.getItem(key);
    if(previous!==null){
      const prefix='macropad:deviceBackupHistory:'+TARGET+':';
      let n=1;
      while(storage.getItem(prefix+String(n).padStart(6,'0'))!==null)n++;
      const archive=prefix+String(n).padStart(6,'0');
      storage.setItem(archive,previous);
      if(storage.getItem(archive)!==previous)throw new Error('Archivierung vorheriger Hardware-Sicherung fehlgeschlagen');
    }
    const image=JSON.stringify(backup);
    storage.setItem(key,image);
    if(storage.getItem(key)!==image)throw new Error('Hardware-Sicherung konnte nicht verifiziert werden');
    return backup;
  }finally{await kb.setProfile(original);}
}

async function restoreOnError(kb,backup,options,error){
  try {
    await restoreDeviceBackupToKeyboard(kb,backup,options);
    throw new Error('Reset fehlgeschlagen ('+error.message+'); Ausgangszustand wiederhergestellt');
  }catch(rollbackError){
    if(rollbackError.message.includes('Ausgangszustand wiederhergestellt'))throw rollbackError;
    throw new Error('Reset fehlgeschlagen ('+error.message+'); Wiederherstellung fehlgeschlagen: '+rollbackError.message);
  }
}

export async function safeResetMacros(kb,options){
  const backup=await captureAndStoreHardwareBackup(kb,options);
  try {
    await kb.resetMacros();
    const macros=decodeMacros(await kb.readMacroBuffer());
    if(macros.some(m=>m.events.length!==0))throw new Error('Makro-Löschung nicht bestätigt');
    return {backupMade:true,verified:true};
  }catch(error){await restoreOnError(kb,backup,options,error);}
}

export async function safeFactoryReset(kb,options){
  const backup=await captureAndStoreHardwareBackup(kb,options);
  try{
    await kb.factoryReset();
    const config=await kb.getConfig();
    if(config.profileCount!==6||config.layerCount!==1)throw new Error('Geräteantwort nach Werkreset widersprüchlich');
    const keys=await kb.readKeys(options.keyCount,0);
    await kb.readColors(options.keyCount);
    await kb.getLight();
    await kb.readMacroBuffer();
    if(keys.length!==28)throw new Error('Gerätebelegung nach Werkreset nicht lesbar');
    return {backupMade:true,verified:'readable',factoryDefaultsVerified:false};
  }catch(error){await restoreOnError(kb,backup,options,error);}
}
