import assert from 'node:assert/strict';
import {HostEngine,canExecute} from '../host/host-engine.mjs';
import {createStudioProject} from '../js/studio-project.js';
const project=createStudioProject();
project.profiles[0].bindings['0']={type:'text',text:'Hallo ä'};
project.profiles[0].bindings['1']={type:'url.open',url:'https://example.org/path'};
project.profiles[0].bindings['2']={type:'app.launch',path:'C:\\Windows\\System32\\notepad.exe',args:[]};
project.profiles[0].bindings['3']={type:'repeat',count:2,gapMs:0,action:{type:'text',text:'x'}};
const calls=[];
const execute=async action=>{calls.push(action.type);return 'ok'};
const engine=new HostEngine({project,keyMap:{'65':0,'66':1,'67':2,'68':3},permissions:{
  text:true,urls:['https://example.org'],executables:['C:\\Windows\\System32\\notepad.exe']
},dispatch:execute,dryRun:false});
const targetEvent=(vKey,isDown=true)=>({type:'key',device:'36ae_246f',vendorId:0x36ae,productId:0x246f,verifiedTarget:true,vKey,isDown});
await engine.handle({...targetEvent(65),device:'other'});
await engine.handle(targetEvent(65));
await engine.handle(targetEvent(65));
await engine.handle(targetEvent(65,false));
await engine.handle(targetEvent(66));
await engine.handle(targetEvent(67));
await engine.handle(targetEvent(68));
assert.deepEqual(calls,['text','url.open','app.launch','text','text']);
assert.equal(canExecute({type:'url.open',url:'http://localhost/'},{urls:['https://example.org']}),false);
assert.equal(canExecute({type:'app.launch',path:'C:\\evil.exe'},{executables:['C:\\Windows\\System32\\notepad.exe']}),false);
const dry=new HostEngine({project,keyMap:{'65':0},permissions:{text:true},dispatch:execute,dryRun:true});
await dry.handle(targetEvent(65));
assert.equal(calls.length,5);
console.log('PASS: per-device key routing, debounce, host action allowlists and dry-run safety');
