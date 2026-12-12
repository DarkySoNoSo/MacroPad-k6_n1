// Portable HID shortcut recipes: compiled to the existing SDCX key-down/up events.
// HID codes are physical usages, not language-specific text characters.
export const SHORTCUTS=Object.freeze([
  {id:'copy',label:'Kopieren (Ctrl+C)',mods:[224],key:6},
  {id:'paste',label:'Einfügen (Ctrl+V)',mods:[224],key:25},
  {id:'undo',label:'Rückgängig (Ctrl+Z)',mods:[224],key:29},
  {id:'select-all',label:'Alles markieren (Ctrl+A)',mods:[224],key:4},
  {id:'alt-tab',label:'Fenster wechseln (Alt+Tab)',mods:[226],key:43},
  {id:'win-e',label:'Explorer öffnen (Win+E)',mods:[227],key:8},
  {id:'task-manager',label:'Task-Manager (Ctrl+Shift+Esc)',mods:[224,225],key:41},
  {id:'save',label:'Speichern (Ctrl+S)',mods:[224],key:22}
]);
export function compileShortcut(id,{holdMs=40}={}) {
  const recipe=SHORTCUTS.find(x=>x.id===id);
  if(!recipe)throw new Error('Unbekannte Tastenkombination');
  if(!Number.isInteger(holdMs)||holdMs<1||holdMs>65535)
    throw new Error('Haltezeit muss zwischen 1 und 65535 ms liegen');
  const keyEvent=(code,action,delay)=>({type:2,code,action,delay});
  return [
    ...recipe.mods.map(code=>keyEvent(code,1,0)),
    keyEvent(recipe.key,1,holdMs),
    keyEvent(recipe.key,2,0),
    ...recipe.mods.slice().reverse().map(code=>keyEvent(code,2,0))
  ].map((event,i,array)=>i===array.length-1?{...event,delay:20}:event);
}
