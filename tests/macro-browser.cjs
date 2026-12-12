const assert=require('node:assert/strict');
const puppeteer=require('C:/Users/Game/AppData/Local/npm-cache/_npx/4b4c857f6efdfb61/node_modules/puppeteer');
const {openBrowser}=require('./browser-session.cjs');
const sleep=ms=>new Promise(r=>setTimeout(r,ms));
(async()=>{
const browser=await openBrowser(puppeteer,{headless:true,executablePath:'C:/Program Files/Google/Chrome/Application/chrome.exe',args:['--no-sandbox','--disable-extensions']});
const page=await browser.newPage();
const errors=[];
page.on('pageerror',e=>errors.push(e.message));
page.on('dialog',async dialog=>dialog.accept());
try{
  await page.goto('http://127.0.0.1:8879/?prepare=1',{waitUntil:'networkidle0'});
  await page.waitForFunction(()=>document.querySelector('#deviceName').textContent.includes('Vorbereitung'));
  await page.locator('[data-view="macros"]').click();
  await page.waitForFunction(()=>document.querySelectorAll('#macroList button').length===16);
  console.log('MACROS',await page.$$eval('#macroList button',elements=>elements.slice(0,6).map(e=>e.textContent)));
  // The demo starts with empty macros. Record a short sequence before tuning.
  await page.locator('#btnRecord').click();
  await page.keyboard.down('a'); await sleep(140); await page.keyboard.up('a');
  await sleep(200);
  await page.keyboard.down('b'); await sleep(90); await page.keyboard.up('b');
  await page.locator('#btnRecord').click();
  const populated=await page.$$eval('#macroList button',els=>els.findIndex(e=>/\(\d+\)/.test(e.textContent)));
  assert.ok(populated>=0,'recorded macro appears in demo');
  await page.$eval('#macroList', (el,i)=>el.children[i].click(), populated);
  const before=await page.$$eval('#macroEvents input[type="number"]',inputs=>inputs.map(i=>Number(i.value)));
  assert.ok(before.length>=2);
  const backupBefore=await page.evaluate(()=>Object.keys(localStorage).filter(k=>k.startsWith('macropad:macroBackup:')));
  assert.equal(backupBefore.length,0,'tempo preview never writes storage');
  await page.locator('#macroSpeed').fill('4');
  await page.waitForFunction(()=>document.querySelector('#macroTimePreview').textContent.includes('→'));
  const summary=await page.$eval('#macroTimePreview',el=>el.textContent);
  await page.locator('#btnApplyMacroTime').click();
  const after=await page.$$eval('#macroEvents input[type="number"]',inputs=>inputs.map(i=>Number(i.value)));
  assert.notDeepEqual(after,before,'accelerated macro timings must change');
  assert.equal(await page.$eval('#btnUndoMacroTime',el=>el.disabled),false);
  await page.locator('#btnUndoMacroTime').click();
  const restored=await page.$$eval('#macroEvents input[type="number"]',inputs=>inputs.map(i=>Number(i.value)));
  assert.deepEqual(restored,before,'Undo must restore the original delays');
  // Record a distinct macro: verify time is not hardcoded to 20 ms.
  const empty=await page.$$eval('#macroList button',els=>els.findIndex(e=>!(/\(\d+\)/.test(e.textContent))));
  assert.ok(empty>=0);
  await page.$eval('#macroList',(el,i)=>el.children[i].click(),empty);
  await page.locator('#btnRecord').click();
  await page.keyboard.down('a');
  await sleep(140);
  await page.keyboard.up('a');
  await page.locator('#btnRecord').click();
  const recorded=await page.$$eval('#macroEvents input[type="number"]',inputs=>inputs.map(i=>Number(i.value)));
  assert.equal(recorded.length,2,'keydown + keyup only');
  assert.ok(recorded[0]>=80&&recorded[0]<=500,'actual elapsed time recorded: '+recorded[0]);
  console.log('RECORDING_PRESS_MS',recorded[0]);
  await page.locator('#btnSaveMacros').click();
  await page.waitForFunction(()=>document.querySelector('#toast').textContent.includes('zurückgelesen'),{timeout:9000});
  const backup=await page.evaluate(()=>Object.entries(localStorage).find(([k])=>k.startsWith('macropad:macroBackup:'))?.[1]);
  assert.equal(backup.length,8192,'complete 4096-byte backup must be present');
  console.log('SAVE_MACROS_BACKUP_HEX_CHARS',backup.length);
  assert.equal(errors.length,0,errors.join('; '));
  console.log('PASS: macro tempo preview/4x apply/undo, real monotonic recording, no JavaScript exceptions');
} finally {
  await page.screenshot({path:'C:/Users/Game/macropad-fix/tests/macro-v1.2.0-demo.png',fullPage:true}).catch(()=>{});
  await browser.close();
}
})().catch(err=>{console.error('FAIL',err);process.exit(1)});
