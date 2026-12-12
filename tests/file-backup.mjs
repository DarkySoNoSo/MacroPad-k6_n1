import assert from 'node:assert/strict';
import { saveBackupJson } from '../js/file-backup.js';

const content = {device:'36ae_246f',profiles:[[]],profileNames:['Arbeit']};
const sent=[];
const native = {saveJson: (...args)=>sent.push(args)};
const a=saveBackupJson(content,'36ae_246f-config.json',{native});
assert.equal(a,'native_picker');
assert.equal(sent.length,1);
assert.deepEqual(JSON.parse(sent[0][0]),content);
assert.equal(sent[0][1],'36ae_246f-config.json');
let clicked=0,revoked=0;
const anchor={click:()=>clicked++,remove(){}};
const document={createElement:()=>anchor};
const url={createObjectURL:()=> 'blob:mock',revokeObjectURL:()=>revoked++};
const browser=saveBackupJson(content,'config.json',{native:null,document,url,
  BlobCtor:Blob, schedule:(fn)=>fn()});
assert.equal(browser,'browser_download_requested');
assert.equal(clicked,1);
assert.equal(revoked,1);
console.log('PASS: backup dispatches native file picker or browser download without claiming success');
