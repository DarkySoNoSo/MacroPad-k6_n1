import assert from 'node:assert/strict';
import {HostEngine,isTargetEvent,validateHostPermissions} from '../host/host-engine.mjs';
import {createStudioProject} from '../js/studio-project.js';

const target={type:'key',device:'36ae_246f',vendorId:0x36ae,productId:0x246f,verifiedTarget:true,vKey:65,scan:30,isDown:true};
assert.equal(isTargetEvent(target),true);
for(const mutation of [
  {vendorId:0x36af},{productId:0x2470},{verifiedTarget:false},{device:'keyboard'}
])assert.equal(isTargetEvent({...target,...mutation}),false);

const permissions=validateHostPermissions({
  input:true,text:false,http:false,urls:['https://example.org'],
  executables:['C:\\Windows\\System32\\notepad.exe']
});
assert.equal(Object.isFrozen(permissions),true);
assert.throws(()=>validateHostPermissions({...permissions,urls:['file:///tmp/x']}),/URL|Berechtigung/i);
assert.throws(()=>validateHostPermissions({...permissions,executables:['notepad.exe']}),/Pfad|Berechtigung/i);
assert.throws(()=>validateHostPermissions({...permissions,admin:true}),/Feld|Berechtigung/i);

const project=createStudioProject();
project.profiles[0].bindings['0']={type:'keyboard.tap',key:4,holdMs:0};
let dispatches=0;
const engine=new HostEngine({
  project,keyMap:{'65:30':0},permissions,dispatch:async()=>{dispatches++},dryRun:true
});
await engine.handle({...target,verifiedTarget:false});
await engine.handle(target);
assert.equal(dispatches,0,'dry-run never dispatches input');
assert.equal(engine.history.at(-1).type,'dry-run');
assert.throws(()=>{permissions.input=false},TypeError);
await engine.handle({...target,isDown:false});
await engine.handle(target);
assert.equal(engine.history.at(-1).type,'dry-run','permission snapshot cannot be weakened after construction');

assert.throws(()=>new HostEngine({project,keyMap:{'65':0},permissions:{input:true,urls:[],executables:[]},dryRun:false}),/dispatch/i);
console.log('PASS: verified VID/PID events, immutable permissions, absolute allowlists and dry-run gate');
