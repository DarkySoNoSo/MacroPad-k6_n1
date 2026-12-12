from pathlib import Path
root=Path(r"C:\Users\Game\macropad-fix\tests")
p=root/"preparation-browser.cjs"
s=p.read_text(encoding="utf-8")
old="await page.waitForFunction(()=>document.querySelector('#macroList button').textContent.includes('(2)'));"
assert s.count(old)==2,s.count(old)
s=s.replace(old,"await sleep(1400);\n  assert.ok(await page.$eval('#macroList button',e=>e.textContent.includes('(2)')),'saved macro visible after reload');")
p.write_text(s,encoding="utf-8")
p=root/"browser-ui.cjs"
s=p.read_text(encoding="utf-8").replace("http://127.0.0.1:8878/?demo=1","http://127.0.0.1:8879/?prepare=1")
s=s.replace("    await page.locator('#connectBtn').click();\n    await page.waitForFunction(() => document.querySelector('#connectBtn').textContent==='Trennen',{timeout:15000});",
            "    await page.waitForFunction(()=>document.querySelector('#deviceName').textContent.includes('Vorbereitung'));")
s=s.replace("    await page.locator('#connectBtn').click();\n    await page.waitForFunction(()=>document.querySelector('#connectBtn').textContent==='Trennen');",
            "    await page.waitForFunction(()=>document.querySelector('#deviceName').textContent.includes('Vorbereitung'));")
s=s.replace("PASS: Demo UI","PASS: preparation UI")
p.write_text(s,encoding="utf-8")
p=root/"macro-browser.cjs"
s=p.read_text(encoding="utf-8").replace("http://127.0.0.1:8878/?demo=1","http://127.0.0.1:8879/?prepare=1")
s=s.replace("await page.locator('#connectBtn').click();\n  await page.waitForFunction(()=>document.querySelector('#connectBtn').textContent==='Trennen');",
            "await page.waitForFunction(()=>document.querySelector('#deviceName').textContent.includes('Vorbereitung'));")
p.write_text(s,encoding="utf-8")
print('BROWSER_TESTS_PREPARATION_READY')
