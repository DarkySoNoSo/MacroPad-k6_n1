import assert from 'node:assert/strict';
import {encodeMacros,decodeMacros} from '../js/macros.js';
const macros=Array.from({length:16},(_,i)=>({name:'M'+i,events:[]}));
macros[0].events=Array.from({length:48},(_,i)=>({
 type:2,code:4+Math.floor(i/2),action:i%2?2:1,delay:30
}));
macros[1].events=[{type:2,code:4,action:1,delay:30},{type:2,code:4,action:2,delay:20}];
const encoded=encodeMacros(macros);
assert.equal(encoded[2],0);
assert.equal(encoded[3],1,'second macro begins exactly at address 0x0100');
const decoded=decodeMacros(encoded);
assert.deepEqual(decoded[0].events,macros[0].events);
assert.deepEqual(decoded[1].events,macros[1].events,'pointer low-byte zero is valid, must not drop macro slot');
assert.throws(()=>encodeMacros(Array.from({length:16},()=>({events:Array.from({length:100},()=>({type:2,code:4,action:1,delay:1}))}))),/Kapazität|ungültig/i);
console.log('PASS: macro pointers at 0x0100 survive encoding and decoding; oversized payload rejected');
