import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
const app=readFileSync(new URL('../js/app.js',import.meta.url),'utf8');
const worker=readFileSync(new URL('../sw.js',import.meta.url),'utf8');
const studio=readFileSync(new URL('../js/studio-ui.js',import.meta.url),'utf8');
const imports=[...app.matchAll(/from\s+['"]\.\/([^'"]+)['"]/g),
  ...studio.matchAll(/from\s+['"]\.\/([^'"]+)['"]/g)].map(m=>'./js/'+m[1]);
for(const asset of [...imports,'./data/layouts/36ae_246f.json','./data/i18n/de.json']) {
  assert.ok(worker.includes("'"+asset+"'"),'service worker missing '+asset);
}
assert.match(worker,/Promise\.all\(SHELL\.map\(/,'precache must fail on missing dependencies instead of partial success');
assert.ok(!worker.includes('Promise.allSettled(SHELL'),'partial cache must not be marked installed');
console.log('PASS: all app dependencies and k6_n1 data atomically precached');
