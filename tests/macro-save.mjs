import assert from 'node:assert/strict';
import { saveMacrosVerified } from '../js/macro-save.js';
import { encodeMacros } from '../js/macros.js';

const events=Array.from({length:16},(_,i)=>({
 name:'M'+i, events:i===0?[
  {type:2,code:4,action:1,delay:30},
  {type:2,code:4,action:2,delay:20}
 ]:[]
}));
const encoded=encodeMacros(events);
const before=Uint8Array.from({length:4096},(_,i)=>i%256);
let store=new Map(),calls=[];
const storage={setItem:(k,v)=>store.set(k,v),getItem:k=>store.get(k)};
const keyboard={
  async readMacroBuffer(){calls.push('read');return calls.filter(x=>x==='write').length?encoded:before;},
  async writeMacroBuffer(buf){calls.push('write');assert.deepEqual(buf,encoded);}
};
const result=await saveMacrosVerified(keyboard,events,{storage,deviceKey:'36ae_246f'});
assert.equal(result,'verified');
assert.deepEqual(calls,['read','write','read']);
assert.equal(store.get('macropad:macroBackup:36ae_246f').length,8192);
assert.equal(store.get('macropad:macroBackup:36ae_246f').slice(0,6),'000102');
const fail={
 async readMacroBuffer(){return before;},
 async writeMacroBuffer(){throw Error('no write expected');}
};
const oversize=Array.from({length:16},(_,i)=>({events:i===0?
  Array.from({length:1010},()=>({type:2,code:4,action:1,delay:1})):[]}));
await assert.rejects(saveMacrosVerified(fail,oversize,{storage,deviceKey:'36ae_246f'}),/Kapazität/);
await assert.rejects(saveMacrosVerified({
 async readMacroBuffer(){return before;},
 async writeMacroBuffer(){throw Error('USB error');}
},events,{storage,deviceKey:'36ae_246f'}),/USB error/);
let reads=0;
await assert.rejects(saveMacrosVerified({
 async readMacroBuffer(){reads++;return before;},
 async writeMacroBuffer(){}
},events,{storage,deviceKey:'36ae_246f'}),/Rückleseprüfung/);
assert.equal(reads,2);
console.log('PASS: raw macro backup, write verification, capacity/USB/readback failures');
