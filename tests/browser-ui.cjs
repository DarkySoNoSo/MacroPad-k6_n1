const assert = require('node:assert/strict');
const puppeteer = require('C:/Users/Game/AppData/Local/npm-cache/_npx/4b4c857f6efdfb61/node_modules/puppeteer');
const {openBrowser}=require('./browser-session.cjs');

(async () => {
  const browser = await openBrowser(puppeteer,{
    headless:true, executablePath:'C:/Program Files/Google/Chrome/Application/chrome.exe',
    args:['--no-sandbox','--disable-extensions']
  });
  const page=await browser.newPage();
  const errs=[];
  page.on('pageerror', e=>errs.push('PAGE '+e.message));
  page.on('console', m=>{if(m.type()==='error') errs.push('CONSOLE '+m.text());});
  try{
    await page.goto('http://127.0.0.1:8879/?prepare=1',{waitUntil:'networkidle0',timeout:20000});
    await page.waitForFunction(()=>document.querySelector('#deviceName').textContent.includes('Vorbereitung'));
    const device=await page.$eval('#deviceName',el=>el.textContent);
    console.log('DEVICE '+device);
    assert.ok(device);
    const tabs=await page.$$eval('.tab', els=>els.map(el=>el.textContent));
    assert.ok(tabs.includes('Einstellungen')&&tabs.includes('Licht'));
    await page.locator('[data-view="settings"]').click();
    const inputs=await page.$$eval('[data-profile-name]', els=>els.length);
    assert.ok(inputs>=1,'profile name fields render');
    await page.locator('[data-profile-name="0"]').fill('Arbeit');
    await page.locator('#btnSaveProfileNames').click();
    const first=await page.$eval('#profileRow .chip',el=>el.textContent);
    assert.equal(first,'1 · Arbeit');
    assert.equal(await page.evaluate(()=>localStorage.getItem('macropad:profileNames:'+document.querySelector('#deviceName').textContent.toLowerCase())),null);
    const verify=await page.$eval('#verifyKeyWrites',el=>el.checked);
    assert.equal(verify,true);
    await page.locator('[data-view="light"]').click();
    const initial=await page.$eval('#brightVal',e=>e.textContent);
    await page.locator('[data-light-quick="dim"]').click();
    await page.waitForFunction(()=>document.querySelector('#brightVal').textContent==='1',{timeout:7000});
    assert.equal(await page.$eval('#btnLightRestore',e=>e.disabled),false);
    await page.locator('#btnLightRestore').click();
    await page.waitForFunction(initial=>document.querySelector('#brightVal').textContent===initial,{},initial);
    console.log('LED_QUICK '+initial+' -> 1 -> '+await page.$eval('#brightVal',e=>e.textContent));
    await page.reload({waitUntil:'networkidle0'});
    await page.waitForFunction(()=>document.querySelector('#deviceName').textContent.includes('Vorbereitung'));
    assert.equal(await page.$eval('#profileRow .chip',el=>el.textContent),'1 · Arbeit');
    assert.equal(errs.length,0,'javascript errors: '+errs.join(' | '));
    console.log('PASS: preparation UI connection, profile name persistence, verification, LED presets/restore');
  } finally {
    await page.screenshot({path:'C:/Users/Game/macropad-fix/tests/new-settings-demo.png',fullPage:true}).catch(()=>{});
    await browser.close();
  }
})().catch(e=>{console.error('FAIL:',e);process.exit(1);});
