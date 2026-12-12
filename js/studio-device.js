// One physical k6_n1 key from Studio action to verified HID assignment.
// Fixed-time tap semantics belong in firmware macros, not direct key bindings.
import {validateAction} from './action-model.js';
import {writeKeyVerified} from './new-settings.js';
import {KeyType} from './protocol.js';

const modifierBits=new Map([
  [224,1],[225,2],[226,4],[227,8],
  [228,16],[229,32],[230,64],[231,128]
]);

export function compileStudioDirectKey(action) {
  validateAction(action);
  if(!['keyboard.tap','keyboard.chord'].includes(action.type)) {
    throw new Error('Diese Host- oder Makro-Aktion ist nicht direkt als Hardwaretaste zuweisbar');
  }
  // The firmware's direct key map holds a combination, not a timed event.
  if((action.holdMs??40)!==40 || (action.afterMs??20)!==20) {
    throw new Error('Zeitgesteuerte Tastenaktionen brauchen ein Makro statt Direktbelegung');
  }
  let modifiers=0;
  for(const code of action.modifiers??[])modifiers|=modifierBits.get(code)??0;
  return {type:KeyType.KEYBOARD,code1:modifiers,code2:action.key,code3:0};
}

export async function programStudioKey({keyboard,storage,layout,profile,slot,action}) {
  const assignment=compileStudioDirectKey(action);
  if(keyboard?.key!=='36ae_246f')throw new Error('Falsches Zielgerät für die Studio-Hardwarebelegung');
  const count=layout?.layouts?.key_index_max;
  const positions=layout?.layouts?.keys??[];
  if(count!==28 || !Array.isArray(positions) ||
      !positions.some(key=>key.index===slot&&key.state===1)) {
    throw new Error('Nicht bestätigter physischer Tastenslot: '+slot);
  }
  const current=await keyboard.getConfig();
  if(current.profileCount!==6 || current.layerCount!==1 ||
      !Number.isInteger(profile)||profile<0||profile>=current.profileCount){
    throw new Error('Unpassendes k6_n1-Profil oder Firmwarelayout');
  }
  const original=current.profile;
  try {
    if(profile!==original)await keyboard.setProfile(profile);
    const active=await keyboard.getConfig();
    if(active.profile!==profile)throw new Error('Profilwechsel nicht bestätigt; keine Taste geschrieben');
    const keys=await keyboard.readKeys(count,0);
    if(keys.length!==count)throw new Error('Tastenbackup nicht vollständig');

    const backup={
      version:1,device:keyboard.key,profile,slot,
      capturedAt:new Date().toISOString(),keys
    };
    const prefix='macropad:studioKeyBackup:'+keyboard.key+':';
    let sequence=1;
    while(storage.getItem(prefix+String(sequence).padStart(6,'0'))!==null)sequence++;
    const key=prefix+String(sequence).padStart(6,'0');
    const data=JSON.stringify(backup);
    storage.setItem(key,data);
    if(storage.getItem(key)!==data)throw new Error('Tastenbackup nicht verifiziert; kein Schreiben');

    const after=await writeKeyVerified(keyboard,slot,0,assignment,count);
    return {
      profile,slot,assignment,
      actual:after[slot],
      mode:keyboard.t?.isDraft?'offline-draft':keyboard.t?.isDemo?'simulator':'usb-readback',
      backupKey:key
    };
  } finally {
    if(profile!==original)await keyboard.setProfile(original);
  }
}
