import assert from 'node:assert/strict';
import {transformMacroTiming,repeatMacroEvents} from '../js/macro-timing.js';
const events=[
 {type:2,code:4,action:1,delay:80},
 {type:2,code:4,action:2,delay:300},
 {type:2,code:5,action:1,delay:90},
 {type:2,code:5,action:2,delay:20}
];
assert.deepEqual(transformMacroTiming(events,{mode:'stroke',pressMs:35,gapMs:65}).map(e=>e.delay),[35,65,35,20]);
const repeated=repeatMacroEvents(events,3,150);
assert.equal(repeated.length,12);
assert.deepEqual(repeated.slice(0,5).map(x=>x.delay),[80,300,90,150,80]);
assert.equal(repeated.at(-1).delay,20);
assert.notStrictEqual(repeated[0],events[0]);
assert.deepEqual(events.map(e=>e.delay),[80,300,90,20]);
assert.throws(()=>repeatMacroEvents(events,0,100),/Wiederhol/);
assert.throws(()=>repeatMacroEvents(events,100,100),/Wiederhol/);
assert.throws(()=>repeatMacroEvents(events,3,-1),/Pause/);
assert.throws(()=>repeatMacroEvents([events[0]],3,50),/nicht freigegeben|losgelassen/);
assert.throws(()=>repeatMacroEvents(events,256,100),/Wiederhol/);
console.log('PASS: press duration vs next press gap, deterministic macro repeat and safety');
