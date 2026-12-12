import assert from 'node:assert/strict';
import {Keyboard} from '../js/protocol.js';
import {DemoTransport} from '../js/demo.js';

const short=new Keyboard({key:'36ae_246f',send:async()=>new Uint8Array(9)});
await assert.rejects(short.readKeys(28,0),/Kurzantwort|Länge|Protokoll/i);
await assert.rejects(short.readColors(28),/Kurzantwort|Länge|Protokoll/i);
await assert.rejects(short.readMacroBuffer(),/Kurzantwort|Länge|Protokoll/i);
await assert.rejects(short.getLight(),/Kurzantwort|Länge|Protokoll/i);
await assert.rejects(short.getConfig(),/Kurzantwort|Länge|Protokoll/i);

const valid=new DemoTransport('36ae_246f',{keySlots:28,profileCount:6,layerCount:1,blankKeys:true,delayMs:0});
const wrong=new Keyboard({key:valid.key,send:async (...args)=>{
  const r=await valid.send(...args);r[1]=255;return r;
}});
await assert.rejects(wrong.readKeys(28,0),/Protokoll|Antwort|Kommando/i);
await assert.rejects(wrong.readMacroBuffer(),/Protokoll|Antwort|Kommando/i);

const good=new Keyboard(valid);
assert.equal((await good.getConfig()).profileCount,6);
assert.equal((await good.readKeys(28,0)).length,28);
assert.equal((await good.readMacroBuffer()).length,4096);
console.log('PASS: truncated and wrong replies rejected; normal HID simulator remains compatible');
