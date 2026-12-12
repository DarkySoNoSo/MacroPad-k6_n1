import assert from 'node:assert/strict';
import {Keyboard} from '../js/protocol.js';
import {DemoTransport} from '../js/demo.js';
import {programStudioKey,compileStudioDirectKey} from '../js/studio-device.js';

const memory=new Map(), storage={
  getItem:key=>memory.get(key)??null,
  setItem:(key,value)=>memory.set(key,value)
};
const transport=new DemoTransport('36ae_246f',{
  keySlots:28,profileCount:6,layerCount:1,blankKeys:true,delayMs:0
});
const keyboard=new Keyboard(transport);
const layout={layouts:{key_index_max:28,keys:[
  {index:0,state:1},{index:1,state:1},{index:2,state:1},
  {index:7,state:1},{index:8,state:1},{index:9,state:1},
  {index:5,state:0}
]}};

assert.deepEqual(compileStudioDirectKey({type:'keyboard.tap',key:4,holdMs:40}),
  {type:32,code1:0,code2:4,code3:0});
assert.deepEqual(compileStudioDirectKey({
  type:'keyboard.chord',key:6,modifiers:[224,225,230],holdMs:40
}),{type:32,code1:67,code2:6,code3:0});
assert.throws(()=>compileStudioDirectKey({type:'text',text:'Hallo'}),/Host|nicht direkt/i);

const result=await programStudioKey({
 keyboard,storage,layout,profile:2,slot:7,
 action:{type:'keyboard.chord',key:6,modifiers:[224,225],holdMs:40}
});
assert.equal(result.profile,2);
assert.equal(result.slot,7);
assert.deepEqual(result.assignment,{type:32,code1:3,code2:6,code3:0});
assert.equal((await keyboard.getConfig()).profile,0,'previous profile restored');
await keyboard.setProfile(2);
const keys=await keyboard.readKeys(28,0);
assert.deepEqual(keys[7],result.assignment,'actual simulated device bytes match');
assert.equal(keys[0].type,0,'other keys unchanged');
await keyboard.setProfile(0);
assert.equal((await keyboard.readKeys(28,0))[7].type,0,'other profiles unchanged');
assert.ok([...memory.keys()].some(key=>key.startsWith('macropad:studioKeyBackup:')),
 'pre-write snapshot recorded');

await assert.rejects(programStudioKey({
 keyboard,storage,layout,profile:0,slot:5,
 action:{type:'keyboard.tap',key:4}
}),/physisch|Taste|Slot/i,'unverified encoder slot must not be written');
await assert.rejects(programStudioKey({
 keyboard,storage,layout,profile:0,slot:0,
 action:{type:'url.open',url:'https://example.com'}
}),/Host|nicht direkt/i,'host action not directly programmable');
assert.equal((await keyboard.getConfig()).profile,0);
console.log('PASS: Studio action -> HID key -> simulated device readback; profile isolation and guards');
