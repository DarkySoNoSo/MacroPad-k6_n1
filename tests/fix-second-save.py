from pathlib import Path
p=Path(r"C:\Users\Game\macropad-fix\tests\preparation-browser.cjs")
s=p.read_text(encoding="utf-8")
s=s.replace("  await page.waitForFunction(()=>document.querySelector('#toast').textContent.includes('zurückgelesen'),{timeout:9000});\n  const accelerated=",
"""  await sleep(3000);
  const saveState = await page.$eval('#toast',el=>el.textContent);
  const undoDisabled = await page.$eval('#btnUndoMacroTime',el=>el.disabled);
  console.log('SECOND_SAVE_STATE',saveState, 'undoDisabled',undoDisabled);
  assert.ok(saveState.includes('zurückgelesen'), 'second save failed: '+saveState);
  const accelerated=""")
p.write_text(s,encoding="utf-8")
print('DEBUG_TEST_UPDATED')
