import assert from 'node:assert/strict';
import { validateImport } from '../js/config-guard.js';

const device={key:'36ae_246f',keyCount:9,profileCount:2,layerCount:1};
const key = {type:32,code1:0,code2:4,code3:0};
const data={
  app:'macropad-movil', version:1, device:'36ae_246f', keyCount:9,
  profiles:[[[...Array(9)].map(()=>({...key}))],[[...Array(9)].map(()=>({...key}))]],
  colors:[...Array(9)].map(()=>[0,40,128]), light:{
    type:1,mode:1,brightness:3,speed:2,direction:0,color:1,singleColorIndex:0,h:2,s:3,v:4
  },
  macros:Array.from({length:16},(_,i)=>({name:'M'+i,events:[]})),
  profileNames:['Arbeit','Spiel']
};
assert.equal(validateImport(data,device).profiles.length,2);
function bad(modify) {const clone=structuredClone(data);modify(clone);assert.throws(()=>validateImport(clone,device),/Import|Gerät|Profil|Farbe|Makro|Tasten|Ungültig/);}
bad(x=>x.device='0816_246f');
bad(x=>x.profiles.length=7);
bad(x=>x.profiles[0][0].length=8);
bad(x=>x.profiles[0][0][0].code1=300);
bad(x=>x.colors[0][1]=-1);
bad(x=>x.macros[0].events=[{type:2,code:45,delay:65536,action:1}]);
bad(x=>x.macros[0].events=Array.from({length:1020},()=>({type:2,code:45,delay:8,action:1})));
bad(x=>x.profileNames=123);
assert.throws(()=>validateImport(null,device),/Ungültig/);
console.log('PASS: import validates model, shapes, ranges, macro capacity and names');
