import assert from 'node:assert/strict';
import {encodeMacros,validateMacroSet} from '../js/macros.js';
import {saveMacrosVerified} from '../js/macro-save.js';
import {Keyboard} from '../js/protocol.js';
import {DemoTransport} from '../js/demo.js';
const blank=()=>Array.from({length:16},(_,i)=>({name:'M'+i,events:[]}));
const m=blank();m[0].events=[
  {type:2,code:4,action:1,delay:35},
  {type:2,code:4,action:2,delay:20}
];
assert.doesNotThrow(()=>validateMacroSet(m));
assert.equal(encodeMacros(m).length,4096);
const invalid=[
  [{type:2,code:4,action:1,delay:70000},{type:2,code:4,action:2,delay:20}],
  [{type:2,code:4,action:1,delay:10}],
  [{type:2,code:4,action:2,delay:10}],
  [{type:2,code:4,action:1,delay:1},{type:2,code:4,action:1,delay:1}],
  [{type:9,code:4,action:1,delay:1}],
  [{type:2,code:257,action:1,delay:1}]
];
let calls=0;
const kb=new Keyboard(new DemoTransport('36ae_246f',{keySlots:28,profileCount:6,layerCount:1,delayMs:0}));
kb.readMacroBuffer=async()=>{calls++;return new Uint8Array(4096)};
for(const events of invalid){
  const macros=blank();macros[0].events=events;
  assert.throws(()=>validateMacroSet(macros),/makro|taste|ungültig|verzögerung|los|press|doppelt|ereignis|code/i);
  await assert.rejects(saveMacrosVerified(kb,macros,{storage:new Map(),deviceKey:'36ae_246f'}));
}
assert.equal(calls,0,'invalid content must fail before first hardware read or write');
console.log('PASS: invalid events, unbalanced pressed keys, byte overflow rejected before USB');
