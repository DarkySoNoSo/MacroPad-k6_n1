import assert from 'node:assert/strict';
import {run} from '../host/studio-host.mjs';
import {mkdtempSync,writeFileSync,rmSync} from 'node:fs';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {createStudioProject} from '../js/studio-project.js';
const dir=mkdtempSync(join(tmpdir(),'macropad-host-'));
try{
 const project=join(dir,'project.json'),map=join(dir,'keymap.json'),permissions=join(dir,'permissions.json');
 writeFileSync(project,JSON.stringify(createStudioProject()));
 writeFileSync(map,JSON.stringify({'65':0}));
 writeFileSync(permissions,JSON.stringify({text:true,urls:['https://example.org'],executables:[],input:false}));
 const good=await run(['--project',project,'--keymap',map,'--permissions',permissions,'--self-test']);
 assert.match(good,/HOST CONFIG VALID/i);
 await assert.rejects(run(['--project',project,'--keymap',map,'--execute','--self-test']),/permissions/i);
 console.log('PASS: host config verification and execute permission gate');
}finally{rmSync(dir,{recursive:true,force:true});}
