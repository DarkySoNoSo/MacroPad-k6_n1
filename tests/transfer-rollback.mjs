import assert from 'node:assert/strict';
import {DraftTransport,readDraftSnapshot} from '../js/draft.js';
import {DemoTransport} from '../js/demo.js';
import {Keyboard} from '../js/protocol.js';
import {transferDraftToKeyboard} from '../js/draft-transfer.js';

const map=new Map(),storage={getItem:k=>map.get(k)??null,setItem:(k,v)=>map.set(k,v)};
const prep=new Keyboard(new DraftTransport(storage));
await prep.writeKey(0,0,{type:32,code1:1,code2:4,code3:0});
await prep.setProfile(1);
await prep.writeKey(0,0,{type:32,code1:1,code2:5,code3:0});
const physical=new Keyboard(new DemoTransport('36ae_246f',{keySlots:28,profileCount:6,layerCount:1,blankKeys:true,delayMs:0}));
const originalWrite=physical.writeKeys.bind(physical);
let writes=0;
physical.writeKeys=async (...args)=>{if(++writes===2)throw new Error('simulierter Schreibabbruch');return originalWrite(...args);};
const config=await physical.getConfig();
await assert.rejects(transferDraftToKeyboard(physical,readDraftSnapshot(storage),{
  storage,hardwareConfig:config,keyCount:28
}),/simulierter Schreibabbruch/);
for(const profile of [0,1]){
  await physical.setProfile(profile);
  assert.deepEqual((await physical.readKeys(28,0))[0],{type:0,code1:0,code2:0,code3:0},'automatic rollback must restore profile '+profile);
}
assert.ok(storage.getItem('macropad:deviceBackup:36ae_246f'),'original hardware backup must remain');
console.log('PASS: failed transfer rolls back changed profiles and retains original backup');
