import assert from 'node:assert/strict';
import {transformMacroTiming} from '../js/macro-timing.js';

const shortEvents=[
  {type:2,code:4,action:1,delay:12},
  {type:2,code:4,action:2,delay:60},
  {type:2,code:5,action:1,delay:9},
  {type:2,code:5,action:2,delay:20},
];
assert.deepEqual(
  transformMacroTiming(shortEvents,{mode:'scale',speed:1,minHoldMs:30,minDelayMs:5}).map(e=>e.delay),
  shortEvents.map(e=>e.delay),
  '1x must leave original playback timing unchanged'
);

const rampEvents=[
  {type:2,code:4,action:1,delay:100},
  {type:2,code:4,action:2,delay:400},
  {type:2,code:5,action:1,delay:50},
  {type:2,code:5,action:2,delay:20},
];
assert.deepEqual(
  transformMacroTiming(rampEvents,{mode:'ramp',startSpeed:1,endSpeed:4,minHoldMs:1,minDelayMs:0}).map(e=>e.delay),
  [100,160,13,20],
  'endSpeed must apply to final effective interval, not unused trailing event'
);
const known=[
  {type:2,code:4,action:1,delay:160},
  {type:2,code:4,action:2,delay:320},
  {type:2,code:5,action:1,delay:80},
  {type:2,code:5,action:2,delay:20},
];
for(const [speed,expected] of [
  [0.25,[640,1280,320,20]], [0.5,[320,640,160,20]],
  [1,[160,320,80,20]], [2,[80,160,40,20]],
  [4,[40,80,20,20]], [8,[20,40,10,20]],
]) {
  assert.deepEqual(transformMacroTiming(known,{mode:'scale',speed,minHoldMs:0,minDelayMs:0}).map(e=>e.delay),
    expected, 'speed='+speed+' must scale every effective interval');
}
console.log('PASS: 0.25x/0.5x/1x/2x/4x/8x, 1x identity and exact ramp endpoints');
