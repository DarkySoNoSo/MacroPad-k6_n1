import {encodeMacros,usedBytes,MACRO_CAPACITY,validateMacroSet} from './macros.js';

// Store the exact 4096-byte pre-write image locally before any operation.
// "verified" means bytes read back equal the canonical image just written.
export async function saveMacrosVerified(keyboard,macros,{storage,deviceKey}) {
  if (usedBytes(macros)>MACRO_CAPACITY) {
    throw new Error('Makro-Kapazität überschritten – keine Daten geschrieben');
  }
  validateMacroSet(macros);
  const wanted=encodeMacros(macros);
  const before=await keyboard.readMacroBuffer();
  if (!(before instanceof Uint8Array)||before.length!==4096) {
    throw new Error('Ungültiges Makro-Backup – kein Schreiben möglich');
  }
  const hex=Array.from(before,n=>n.toString(16).padStart(2,'0')).join('');
  storage.setItem('macropad:macroBackup:'+deviceKey,hex);
  // An unchanged image does not need a write cycle.
  if (before.every((value,i)=>value===wanted[i])) return 'unchanged';
  await keyboard.writeMacroBuffer(wanted);
  const actual=await keyboard.readMacroBuffer();
  if (!(actual instanceof Uint8Array) || actual.length!==wanted.length ||
      !wanted.every((value,i)=>value===actual[i])) {
    throw new Error('Rückleseprüfung fehlgeschlagen – ursprüngliches Backup bleibt gespeichert');
  }
  return 'verified';
}
