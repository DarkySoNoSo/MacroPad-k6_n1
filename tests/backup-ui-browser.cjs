const assert=require('node:assert/strict');
const puppeteer=require('C:/Users/Game/AppData/Local/npm-cache/_npx/4b4c857f6efdfb61/node_modules/puppeteer');
const {openBrowser}=require('./browser-session.cjs');
(async()=>{
 const browser=await openBrowser(puppeteer,{headless:true,executablePath:'C:/Program Files/Google/Chrome/Application/chrome.exe',args:['--no-sandbox','--disable-extensions']});
 const page=await browser.newPage(),errors=[];
 page.on('pageerror',e=>errors.push(e.message));
 try{
  await page.goto('http://127.0.0.1:8879/?prepare=1',{waitUntil:'networkidle0',timeout:18000});
  await page.waitForFunction(()=>document.querySelector('#deviceName')?.textContent.includes('Vorbereitung'));
  await page.evaluate(()=>{
    localStorage.setItem('macropad:deviceBackup:36ae_246f',JSON.stringify({version:1,device:'36ae_246f',capturedAt:'2026-11-12T15:00:00Z'}));
    localStorage.setItem('macropad:deviceBackupHistory:36ae_246f:000001',JSON.stringify({version:1,device:'36ae_246f',capturedAt:'2026-11-11T15:00:00Z'}));
  });
  await page.locator('[data-view="settings"]').click();
  await page.waitForFunction(()=>document.querySelectorAll('#deviceBackupSelect option').length===2,{timeout:2000});
  assert.equal(await page.$eval('#btnRestoreDeviceBackup',e=>e.disabled),true,'offline mode must never restore to hardware');
  assert.equal(await page.$eval('#btnExportDeviceBackup',e=>e.disabled),false,'backup export must remain available offline');
  assert.equal(await page.$$eval('#deviceBackupSelect option',es=>es.length),2);
  assert.deepEqual(errors,[]);
  console.log('PASS: backup history visible and exportable offline, hardware restore blocked');
 }finally{await browser.close();}
})().catch(e=>{console.error('FAIL:',e.message);process.exitCode=1;});
