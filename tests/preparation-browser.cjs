const assert=require('node:assert/strict');
const puppeteer=require('C:/Users/Game/AppData/Local/npm-cache/_npx/4b4c857f6efdfb61/node_modules/puppeteer');
const {openBrowser}=require('./browser-session.cjs');
const sleep=ms=>new Promise(r=>setTimeout(r,ms));
(async()=>{
 const browser=await openBrowser(puppeteer,{
  headless:true,executablePath:'C:/Program Files/Google/Chrome/Application/chrome.exe',
  args:['--no-sandbox','--disable-extensions']
 });
 const page=await browser.newPage(),errors=[];
 page.on('pageerror',e=>errors.push('PAGE '+e.message));
 page.on('console',m=>{if(m.type()==='error'||m.text().includes('TEST_CLICK'))console.log('BROWSER_LOG',m.type(),m.text())});
 try{
  await page.goto('http://127.0.0.1:8879/?prepare=1',{waitUntil:'networkidle0'});
  await page.waitForFunction(()=>document.querySelector('#deviceName').textContent.includes('Vorbereitung'),{timeout:12000});
  assert.equal(await page.$eval('#connectBtn',e=>e.textContent),'USB verbinden');
  assert.equal(await page.$eval('#draftCard',e=>e.classList.contains('hidden')),false);
  assert.equal(await page.$eval('#transferCard',e=>e.classList.contains('hidden')),true);
  assert.equal(await page.$$eval('#profileRow button',es=>es.length),6);
  assert.equal(await page.$$eval('#layerRow button',es=>es.length),1);
  assert.equal(await page.$$eval('#keyList button',es=>es.length),9);
  console.log('WORKSPACE',await page.$eval('#deviceName',e=>e.textContent));
  await page.locator('[data-view="macros"]').click();
  await page.waitForFunction(()=>document.querySelectorAll('#macroList button').length===16);
  await page.locator('#btnRecord').click();
  await page.keyboard.down('a');await sleep(135);await page.keyboard.up('a');
  await page.locator('#btnRecord').click();
  const recorded=await page.$$eval('#macroEvents input[type=number]',els=>els.map(e=>Number(e.value)));
  assert.ok(recorded[0]>=90&&recorded[0]<=450,'recorded hold must reflect elapsed time');
  await page.locator('#btnSaveMacros').click();
  await page.waitForFunction(()=>document.querySelector('#toast').textContent.includes('zurückgelesen'),{timeout:9000});
  let before=await page.evaluate(()=>JSON.parse(localStorage.getItem('macropad:workspace:36ae_246f')));
  assert.equal(before.keys.length,6);
  assert.equal(before.keys[0][0].length,112);
  assert.equal(before.macros.length,4096);
  assert.equal(before.version,1);
  // Full webapp restart and persistence.
  await page.reload({waitUntil:'networkidle0'});
  await page.waitForFunction(()=>document.querySelector('#deviceName').textContent.includes('Vorbereitung'));
  await page.locator('[data-view="macros"]').click();
  await sleep(1400);
  assert.ok(await page.$eval('#macroList button',e=>e.textContent.includes('(2)')),'saved macro visible after reload');
  let again=await page.$$eval('#macroEvents input[type=number]',es=>es.map(e=>Number(e.value)));
  assert.deepEqual(again,recorded,'macro timings must persist after app restart');
  await page.locator('#macroSpeed').fill('4');
  await page.locator('#btnApplyMacroTime').click();
  console.log('SAVE_BUTTON_DISABLED_BEFORE',await page.$eval('#btnSaveMacros',e=>e.disabled));
  await page.$eval('#btnSaveMacros',e=>e.addEventListener('click',()=>console.log('TEST_CLICK_SEEN')));
  await page.waitForFunction(()=>!document.querySelector('#btnSaveMacros').disabled,{timeout:12000});
  await page.$eval('#btnSaveMacros',e=>e.click());
  await sleep(3000);
  const saveState = await page.$eval('#toast',el=>el.textContent);
  const undoDisabled = await page.$eval('#btnUndoMacroTime',el=>el.disabled);
  console.log('SECOND_SAVE_STATE',saveState, 'undoDisabled',undoDisabled);
  assert.ok(saveState.includes('zurückgelesen'), 'second save failed: '+saveState);
  const accelerated=await page.$$eval('#macroEvents input[type=number]',es=>es.map(e=>Number(e.value)));
  assert.ok(accelerated[0]<recorded[0]);
  await page.reload({waitUntil:'networkidle0'});
  await page.waitForFunction(()=>document.querySelector('#deviceName').textContent.includes('Vorbereitung'));
  await page.locator('[data-view="macros"]').click();
  await sleep(1400);
  assert.ok(await page.$eval('#macroList button',e=>e.textContent.includes('(2)')),'saved macro visible after reload');
  const persisted=await page.$$eval('#macroEvents input[type=number]',es=>es.map(e=>Number(e.value)));
  assert.deepEqual(persisted,accelerated);
  console.log('MACRO_MS',recorded[0],'->',accelerated[0],'PERSISTED');
  await page.select('#macroTimeMode','stroke');
  await page.locator('#macroPressMs').fill('45');
  await page.locator('#macroGapMs').fill('80');
  await page.$eval('#btnApplyMacroTime',e=>e.click());
  assert.equal(Number(await page.$eval('#macroEvents input[type=number]',e=>e.value)),45);
  await page.locator('#macroRepeats').fill('3');
  await page.$eval('#btnRepeatMacro',e=>e.click());
  assert.equal(await page.$$eval('#macroEvents input[type=number]',es=>es.length),6);
  await page.$eval('#btnSaveMacros',e=>e.click());
  await page.waitForFunction(()=>document.querySelector('#btnUndoMacroTime').disabled,{timeout:12000});
  await page.reload({waitUntil:'networkidle0'});
  await page.waitForFunction(()=>document.querySelector('#deviceName').textContent.includes('Vorbereitung'));
  await page.locator('[data-view="macros"]').click();
  await sleep(1000);
  assert.equal(await page.$$eval('#macroEvents input[type=number]',es=>es.length),6);
  console.log('ADVANCED_PULSE_REPEAT_PERSISTED');
  assert.deepEqual(errors,[]);
  console.log('PASS: offline k6_n1 6 profiles/1 layer/9 physical controls, timing edit and restart persistence');
 }finally{
  await page.screenshot({path:'C:/Users/Game/macropad-fix/tests/preparation-browser.png',fullPage:true}).catch(()=>{});
  await browser.close();
 }
})().catch(e=>{console.error('FAIL:',e);process.exit(1)});
