import assert from 'node:assert/strict';
import {transformMacroTiming} from '../js/macro-timing.js';
const overlap=[
 {type:2,code:224,action:1,delay:0},
 {type:2,code:4,action:1,delay:0},
 {type:2,code:224,action:2,delay:0},
 {type:2,code:4,action:2,delay:20}
];
const before=JSON.stringify(overlap);
const altered=transformMacroTiming(overlap,{mode:'scale',speed:8,minHoldMs:30,minDelayMs:0});
const duration=(code)=>{
  const start=altered.findIndex(e=>e.code===code&&e.action===1);
  const end=altered.findIndex((e,i)=>i>start&&e.code===code&&e.action===2);
  return altered.slice(start,end).reduce((ms,event)=>ms+event.delay,0);
};
assert.ok(duration(224)>=30,'overlapping modifier must remain held for 30 ms');
assert.ok(duration(4)>=30,'overlapping key must remain held for 30 ms');
assert.equal(altered[0].delay,0,'simultaneous key presses must stay simultaneous');
assert.equal(JSON.stringify(overlap),before,'source must remain unchanged');
assert.deepEqual(transformMacroTiming(overlap,{mode:'scale',speed:1,minHoldMs:30,minDelayMs:0}),overlap,'1x timing must remain unchanged');
console.log('PASS: overlapping keys and modifiers respect minHold without changing original recording');
