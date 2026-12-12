from pathlib import Path
root=Path(r"C:\Users\Game\macropad-fix")
p=root/"index.html"
s=p.read_text(encoding="utf-8")
def replace_one(old,new):
 global s
 if s.count(old)!=1:raise RuntimeError(f"HTML count={s.count(old)} for {old[:100]}")
 s=s.replace(old,new,1)
replace_one('<option value="trim">Lange Pausen begrenzen</option>',
 '<option value="trim">Lange Pausen begrenzen</option>\n            <option value="stroke">Drückdauer und Tastenabstand</option>')
replace_one('        <label class="field hidden" id="macroPauseField">',
'''        <div id="macroStrokeFields" class="hidden">
          <label class="field"><span>Haltezeit pro Tastendruck (ms)</span>
            <input type="number" id="macroPressMs" min="0" max="65535" value="40">
          </label>
          <label class="field"><span>Abstand nach Loslassen (ms)</span>
            <input type="number" id="macroGapMs" min="0" max="65535" value="60">
          </label>
        </div>
        <label class="field hidden" id="macroPauseField">''')
replace_one('      <div class="row gap wrap">\n        <button class="btn" id="btnAddEvent">',
'''      <div class="card">
        <h2>Makro-Muster wiederholen</h2>
        <p class="muted small">Kompiliert identische Durchläufe in das vorhandene SDCX-Format. Keine geänderte Firmware nötig.</p>
        <label class="field"><span>Anzahl Durchläufe (1–64)</span>
          <input id="macroRepeats" type="number" min="1" max="64" value="3">
        </label>
        <label class="field"><span>Pause zwischen Durchläufen (ms)</span>
          <input id="macroRepeatGap" type="number" min="0" max="65535" value="150">
        </label>
        <p class="muted small" id="macroRepeatPreview"></p>
        <button class="btn" id="btnRepeatMacro">Wiederholungen erzeugen (nur Entwurf)</button>
      </div>
      <div class="row gap wrap">
        <button class="btn" id="btnAddEvent">''')
replace_one('        <p class="muted small">Erst „Makros auf dem Gerät speichern“ überträgt die Änderungen. Vor dem Schreiben wird ein Backup angelegt.</p>',
'''        <p class="muted small" id="macroSaveHint">Erst „Makros auf dem Gerät speichern“ überträgt die Änderungen. Vor dem Schreiben wird ein Backup angelegt.</p>''')
p.write_text(s,encoding="utf-8")
print('EXTRA_HTML_OK')

p=root/"js/app.js"
s=p.read_text(encoding="utf-8")
def swap(old,new):
 global s
 if s.count(old)!=1:raise RuntimeError(f"JS count={s.count(old)} for {old[:100]}")
 s=s.replace(old,new,1)
swap("import { transformMacroTiming, macroTimingStats, recordMacroEvent } from './macro-timing.js';",
     "import { transformMacroTiming, macroTimingStats, recordMacroEvent, repeatMacroEvents } from './macro-timing.js';")
swap("    maxPauseMs: Number($('macroPause').value),",
     "    maxPauseMs: Number($('macroPause').value),\n    pressMs: Number($('macroPressMs').value),\n    gapMs: Number($('macroGapMs').value),")
swap("  $('macroPauseField').classList.toggle('hidden', mode !== 'trim');",
     "  $('macroPauseField').classList.toggle('hidden', mode !== 'trim');\n  $('macroStrokeFields').classList.toggle('hidden', mode !== 'stroke');")
swap("  $('btnUndoMacroTime').disabled = !state.macroTimingUndo;",
     "  $('btnUndoMacroTime').disabled = !state.macroTimingUndo;\n  $('btnSaveMacros').textContent = state.transport?.isDraft\n    ? 'Makros im Arbeitsentwurf speichern' : 'Makros auf dem Gerät speichern';\n  $('macroSaveHint').textContent = state.transport?.isDraft\n    ? 'Die Übernahme ist rein lokal. Erst die separate, bestätigte Übertragung schreibt auf das k6_n1.'\n    : 'Erst das Speichern schreibt auf das Gerät. Vorher wird ein vollständiges Backup angelegt.';")
swap("  $('macroTimeSummary').textContent =",
     "  updateMacroRepeatPreview();\n  $('macroTimeSummary').textContent =")
swap("function openEventSheet() {",
'''function updateMacroRepeatPreview() {
  const macro=state.macros[state.selectedMacro];
  try {
    const repeat=repeatMacroEvents(
      macro?.events??[],Number($('macroRepeats').value),Number($('macroRepeatGap').value)
    );
    const source=macroTimingStats(macro.events);
    const compiled=macroTimingStats(repeat);
    $('macroRepeatPreview').textContent =
      `${source.events} → ${compiled.events} Ereignisse · ${(compiled.durationMs/1000).toFixed(2)} s · ${compiled.events*4} Byte`;
    $('btnRepeatMacro').disabled=false;
  } catch(err) {
    $('macroRepeatPreview').textContent=err.message;
    $('btnRepeatMacro').disabled=true;
  }
}
function repeatSelectedMacro() {
  if(state.recording)return toast('Aufzeichnung zuerst beenden',true);
  const source=state.macros[state.selectedMacro];
  if(!source?.events.length)return;
  try {
    const updated=repeatMacroEvents(
      source.events,Number($('macroRepeats').value),Number($('macroRepeatGap').value)
    );
    const copied=state.macros.map((m,i)=>({
      ...m,events:i===state.selectedMacro?updated:m.events.map(e=>({...e}))
    }));
    if(Mac.usedBytes(copied)>Mac.MACRO_CAPACITY)throw new Error('Zu viele Ereignisse für den Makrospeicher');
    state.macroTimingUndo=state.macros.map(m=>({...m,events:m.events.map(e=>({...e}))}));
    state.macros=copied;
    renderMacros();
    toast('Wiederholungsmuster erzeugt; erst speichern, um es zu übernehmen');
  }catch(err){toast(err.message,true);}
}

function openEventSheet() {''')
swap("   'macroUniform','macroPause','macroHold','macroTimeAll'].forEach(id => {",
     "   'macroUniform','macroPause','macroHold','macroTimeAll',\n   'macroPressMs','macroGapMs'].forEach(id => {")
swap("  $('btnUndoMacroTime').onclick = undoMacroTiming;",
     "  $('btnUndoMacroTime').onclick = undoMacroTiming;\n  ['macroRepeats','macroRepeatGap'].forEach(id => {\n    $(id).addEventListener('input',updateMacroRepeatPreview);\n  });\n  $('btnRepeatMacro').onclick = repeatSelectedMacro;")
p.write_text(s,encoding="utf-8")
print('EXTRA_JS_OK')
