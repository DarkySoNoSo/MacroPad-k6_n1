import assert from 'node:assert/strict';
import { transformMacroTiming, macroTimingStats, recordMacroEvent } from '../js/macro-timing.js';

const events = [
  {type:2, code:4, action:1, delay:100},
  {type:2, code:4, action:2, delay:400},
  {type:2, code:5, action:1, delay:50},
  {type:2, code:5, action:2, delay:20},
];
const snapshot=JSON.stringify(events);
const faster=transformMacroTiming(events, {mode:'scale',speed:4,minHoldMs:30,minDelayMs:5});
assert.deepEqual(faster.map(x=>x.delay),[30,100,30,20]);
assert.equal(JSON.stringify(events),snapshot,'transforms must not mutate source');
assert.deepEqual(faster.map(x=>[x.type,x.code,x.action]),events.map(x=>[x.type,x.code,x.action]));
assert.deepEqual(transformMacroTiming(events,{mode:'scale',speed:0.5,minHoldMs:30,minDelayMs:5}).map(x=>x.delay),[200,800,100,20]);
assert.deepEqual(transformMacroTiming(events,{mode:'ramp',startSpeed:1,endSpeed:4,minHoldMs:10,minDelayMs:1}).map(x=>x.delay),[100,160,13,20]);
assert.deepEqual(transformMacroTiming(events,{mode:'uniform',gapMs:80,minHoldMs:30}).map(x=>x.delay),[80,80,80,20]);
assert.deepEqual(transformMacroTiming(events,{mode:'trim',maxPauseMs:150,minHoldMs:30}).map(x=>x.delay),[100,150,50,20]);
const chord=[
{type:2,code:224,action:1,delay:0},
{type:2,code:4,action:1,delay:0},
{type:2,code:4,action:2,delay:0},
{type:2,code:224,action:2,delay:0}
];
assert.deepEqual(transformMacroTiming(chord,{mode:'scale',speed:8,minHoldMs:30}).map(x=>x.delay),[0,30,0,0],'simultaneous chord preserved, tap duration protected');
assert.deepEqual(transformMacroTiming([],{mode:'scale',speed:2}),[]);
assert.deepEqual(transformMacroTiming([{type:2,code:4,action:1,delay:10}],{mode:'scale',speed:2}).map(x=>x.delay),[10]);
assert.equal(macroTimingStats(events).durationMs,550);
assert.equal(macroTimingStats(faster).durationMs,160);
assert.throws(()=>transformMacroTiming(events,{mode:'scale',speed:0}),/Tempo/);
assert.throws(()=>transformMacroTiming(events,{mode:'uniform',gapMs:-1}),/Abstand/);
assert.throws(()=>transformMacroTiming(events,{mode:'trim',maxPauseMs:90000}),/Pausen/);
assert.throws(()=>transformMacroTiming([{type:2,code:4,action:1,delay:65535},{type:2,code:4,action:2,delay:0}],{mode:'scale',speed:0.25}),/16.Bit|65535/);

// Monotonic wall clock recording: new events set elapsed time of previous event.
let recorded=[];
let result=recordMacroEvent(recorded,{type:2,code:4,action:1},1000,null);
recorded=result.events;
result=recordMacroEvent(recorded,{type:2,code:4,action:2},1113,1000);
recorded=result.events;
result=recordMacroEvent(recorded,{type:2,code:5,action:1},1524,1113);
recorded=result.events;
assert.deepEqual(recorded.map(e=>e.delay),[113,411,20]);
assert.deepEqual(events.map(e=>e.delay),[100,400,50,20]);
console.log('PASS: 0.25–8x tempo, ramp, fixed gap, idle trim, hold protection, unchanged source, recorded timing');
