// Import staging: preserve active offline project, validate before writes,
// then delegate the entire hardware mutation to the backed-up transfer transaction.
import {validateImport} from './config-guard.js';
import {validateMacroSet,encodeMacros} from './macros.js';
import {captureKeyboardToDraft,transferDraftToKeyboard} from './draft-transfer.js';

export async function importValidatedConfig(kb,data,{storage,hardwareConfig,keyCount,onProgress=()=>{}}) {
  const target={key:kb?.key,keyCount,profileCount:hardwareConfig?.profileCount,layerCount:hardwareConfig?.layerCount};
  const checked=validateImport(data,target);
  if(checked.macros)validateMacroSet(checked.macros);
  const staging=new Map();
  const ephemeral={getItem:k=>staging.get(k)??null,setItem:(k,v)=>staging.set(k,v)};
  const draft=await captureKeyboardToDraft(kb,{storage:ephemeral,hardwareConfig,keyCount,onProgress});
  draft.keys=checked.profiles.map(layers=>layers.map(keys=>
    keys.flatMap(key=>[key.type,key.code1,key.code2,key.code3])));
  if(checked.colors)draft.colors=checked.colors.flat();
  if(checked.light){
    const l=checked.light;
    draft.light=[l.type,0,l.mode,l.brightness,l.speed,l.direction,l.color,l.singleColorIndex,l.h,l.s,l.v];
  }
  if(checked.macros)draft.macros=Array.from(encodeMacros(checked.macros));
  return transferDraftToKeyboard(kb,draft,{storage,hardwareConfig,keyCount,onProgress});
}
