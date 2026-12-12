const assert=require('node:assert/strict');
const puppeteer=require('C:/Users/Game/AppData/Local/npm-cache/_npx/4b4c857f6efdfb61/node_modules/puppeteer');
const {openBrowser}=require('./browser-session.cjs');
(async()=>{
 const browser=await openBrowser(puppeteer,{headless:true,executablePath:'C:/Program Files/Google/Chrome/Application/chrome.exe',args:['--no-sandbox','--disable-extensions']});
 const page=await browser.newPage();
 const errors=[];
 page.on('pageerror',e=>errors.push(e.message));
 try{
  await page.goto('http://127.0.0.1:8879/?prepare=1',{waitUntil:'networkidle0',timeout:20000});
  await page.waitForFunction(()=>document.querySelector('#deviceName')?.textContent.includes('Vorbereitung'),{timeout:12000});
  await page.waitForFunction(()=>navigator.serviceWorker.getRegistration().then(r=>!!r?.active),{timeout:12000});
  await page.waitForFunction(()=>!!navigator.serviceWorker.controller,{timeout:12000});
  const client=await page.createCDPSession();
  await client.send('Network.clearBrowserCache');
  await page.setOfflineMode(true);
  await page.reload({waitUntil:'load',timeout:16000});
  await page.waitForFunction(()=>document.querySelector('#deviceName')?.textContent.includes('Vorbereitung'),{timeout:12000});
  assert.equal(await page.$$eval('#profileRow button',es=>es.length),6);
  await page.locator('[data-view="macros"]').click();
  await page.waitForFunction(()=>document.querySelectorAll('#macroList button').length===16,{timeout:10000});
  assert.deepEqual(errors,[]);
  console.log('PASS: fresh install can reload offline without USB, six profiles and 16 macros available');
 }finally{
  await page.setOfflineMode(false);
  await browser.close();
 }
})().catch(e=>{console.error('FAIL:',e);process.exitCode=1});
