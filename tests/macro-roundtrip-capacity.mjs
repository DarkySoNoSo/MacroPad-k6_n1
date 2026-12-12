import assert from 'node:assert/strict';
import {encodeMacros,decodeMacros,usedBytes,MACRO_CAPACITY} from '../js/macros.js';

// Complete press/release pairs are required by the strict encoder.
for(const length of [512,514,768,1008]) {
  const events=Array.from({length},(_,i)=>({
    type:2,code:4+(Math.floor(i/2)%20),action:i%2?2:1,delay:1+(i%1000)
  }));
  const macros=Array.from({length:16},(_,i)=>({name:'M'+i,events:i===0?events:[]}));
  assert.ok(usedBytes(macros)<=MACRO_CAPACITY);
  const raw=encodeMacros(macros);
  assert.equal(raw.length,4096);
  const decoded=decodeMacros(raw)[0].events;
  assert.deepEqual(decoded,events,'binary roundtrip must preserve '+length+' events');
  console.log('ROUNDTRIP_OK',length);
}
