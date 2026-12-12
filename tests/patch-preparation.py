from pathlib import Path
root=Path(r"C:\Users\Game\macropad-fix")
p=root/"js/app.js"
s=p.read_text(encoding="utf-8")

def swap(old,new):
    global s
    count=s.count(old)
    if count != 1:
        raise RuntimeError(f"expected one occurrence, got {count}: {old[:100]!r}")
    s=s.replace(old,new,1)

swap("import { DemoTransport } from './demo.js';",
     "import { DraftTransport,readDraftSnapshot } from './draft.js';\nimport { transferDraftToKeyboard } from './draft-transfer.js';")
swap("const DEMO = new URLSearchParams(location.search).has('demo');",
     "const START_PREPARE = new URLSearchParams(location.search).has('prepare');")
start=s.index("  if (DEMO) {",s.index("function checkSupport() {"))
end=s.index("  if (androidShell()) {",start)
s=s[:start]+s[end:]
swap("  if (state.transport) return disconnect();",
     "  if (state.transport) {\n    const wasDraft = !!state.transport.isDraft;\n    await disconnect(true);\n    if (!wasDraft) return;\n  }")
swap("    if (DEMO) {\n      state.transport = await new DemoTransport().open();\n    } else if (androidShell()) {",
     "    if (androidShell()) {")
swap("async function connect() {",
     "async function openDraft() {\n  await guard(async () => {\n    if (state.transport) await disconnect(true);\n    state.transport = await new DraftTransport(localStorage).open();\n    await afterOpen(null);\n    toast('Vorbereitung auf diesem Gerät lokal geöffnet');\n  }, 'die Vorbereitung');\n}\n\nasync function connect() {")
swap("  $('connectBtn').textContent = 'Trennen';\n  $('statusDot').classList.add('on');",
     "  const drafting = !!state.transport.isDraft;\n  $('connectBtn').textContent = drafting ? 'USB verbinden' : 'Trennen';\n  $('statusDot').classList.toggle('on', !drafting);")
old="  $('deviceSub').textContent =\n    `Firmware ${c.firmware} · ${c.profileCount} Profile · ${c.layerCount} Ebenen`;"
# UTF-8 representation can differ for bullet; use line-based replacement scoped.
start=s.index("  $('deviceSub').textContent =",s.index("function renderConnected()"))
end=s.index("\n  renderProfiles();",start)
s=s[:start]+"""  $('deviceSub').textContent = drafting
    ? 'Offline vorbereitet · lokal gespeichert · nichts auf Hardware geschrieben'
    : `Firmware ${c.firmware} · ${c.profileCount} Profile · ${c.layerCount} Ebenen`;"""+s[end:]
swap("    ['Firmware', c.firmware],",
     "    ['Firmware', t.isDraft ? 'keine Verbindung' : c.firmware],")
swap("  $('verifyKeyWrites').checked = loadVerifySetting(localStorage, t.key);",
     """  $('verifyKeyWrites').checked = loadVerifySetting(localStorage, t.key);
  $('draftCard').classList.toggle('hidden', !t.isDraft);
  $('transferCard').classList.toggle('hidden', t.isDraft || !localStorage.getItem('macropad:workspace:36ae_246f'));
  $('btnTransferDraft').disabled = !!t.isDraft;
  $('btnFactory').textContent = t.isDraft ? 'Lokale Vorbereitung zurücksetzen' : 'Werkseinstellungen';
  $('btnResetMacros').textContent = t.isDraft ? 'Lokale Makros leeren' : 'Makros löschen';""")
swap("  $('btnDemo').onclick = () => {\n    location.search = '?demo=1';\n  };",
     """  $('btnPrepare').onclick = openDraft;
  $('btnOpenPreparation').onclick = openDraft;
  $('btnTransferDraft').onclick = () => guard(async () => {
    if (!state.transport || state.transport.isDraft) throw new Error('USB-Gerät muss verbunden sein');
    const draft=readDraftSnapshot(localStorage);
    if (!draft) throw new Error('Noch kein lokaler Arbeitsentwurf vorhanden');
    if (!confirm('Arbeitsentwurf auf das echte k6_n1 übertragen? Die aktuellen Einstellungen werden VORHER vollständig lokal gesichert. Tasten, Makros, Farben und Licht können überschrieben werden.')) return;
    const button=$('btnTransferDraft');
    button.disabled=true;
    try {
      const current=await state.kb.getConfig();
      const result=await transferDraftToKeyboard(state.kb,draft,{
        storage:localStorage,hardwareConfig:current,
        keyCount:state.layout.layouts.key_index_max,
        onProgress:message=>toast(message)
      });
      state.profile=current.profile;
      await reloadKeys();
      state.light=await state.kb.getLight();
      state.macrosLoaded=false;
      state.macroTimingUndo=null;
      renderProfiles();renderBoard();renderLight();renderSettings();
      toast('Vorbereitung übertragen und zurückgelesen; Backup gespeichert');
    } finally { button.disabled=false; }
  }, 'die Übertragung des Arbeitsentwurfs');""")
swap("  if (!checkSupport()) return;",
     "  if (START_PREPARE) { await openDraft(); return; }\n  if (!checkSupport()) return;")
swap("  if (DEMO) return;","  // Der Vorbereitungsmodus funktioniert ohne USB oder Browser-WebHID.")
p.write_text(s,encoding="utf-8")

p=root/"index.html"
html=p.read_text(encoding="utf-8")
def hs(old,new):
    global html
    if html.count(old)!=1:
        raise RuntimeError(f"HTML expected once: {old[:100]}")
    html=html.replace(old,new,1)
hs('<button class="btn ghost" id="btnDemo">Demo ohne Makropad öffnen</button>',
   '<button class="btn primary" id="btnPrepare">Vorbereitung ohne Makropad öffnen</button>')
hs("  <p>Konfiguriere Tasten, Beleuchtung und Makros direkt auf deinem Smartphone - ohne PC.</p>",
   "  <p>Bereite Profile, Tasten, Licht und Makros offline vor. Später kannst du alles gezielt auf dein k6_n1 übertragen.</p>")
hs('    <div class="card">\n      <h2>Datensicherung</h2>',
   """    <div class="card hidden" id="draftCard">
      <h2>Vorbereitungsmodus · k6_n1</h2>
      <p>Alles wird lokal auf diesem Gerät gespeichert. Das Makropad ist nicht angeschlossen und wird nicht verändert.</p>
      <p class="muted small">6 Profile, eine Ebene, neun sichtbare Eingaben. Nicht belegte interne Plätze bleiben deaktiviert. Die aktuellen Hardwarebelegungen sind noch unbekannt.</p>
      <button class="btn ghost" id="btnOpenPreparation">Arbeitsentwurf fortsetzen</button>
    </div>
    <div class="card hidden" id="transferCard">
      <h2>Vorbereitung übertragen</h2>
      <p>Der gespeicherte lokale Entwurf kann nach Verbindung mit dem echten k6_n1 übertragen werden. Vorher wird die vorhandene Konfiguration lokal gesichert; danach jedes Schreibresultat überprüft.</p>
      <button class="btn primary" id="btnTransferDraft">Arbeitsentwurf auf Makropad übertragen</button>
      <p class="muted small">Die Übertragung erfolgt niemals automatisch.</p>
    </div>
    <div class="card">
      <h2>Datensicherung</h2>""")
# Workbench return button must be present also on actual device, inside card that is visible both.
hs('      <h2>Datensicherung</h2>\n      <div class="row gap wrap">',
   '      <h2>Datensicherung</h2>\n      <button class="btn ghost" id="btnOpenPreparation">Lokalen Entwurf bearbeiten</button>\n      <div class="row gap wrap">')
# Remove duplicate hidden button from draft card; same ID is disallowed.
html=html.replace('      <button class="btn ghost" id="btnOpenPreparation">Arbeitsentwurf fortsetzen</button>\n','',1)
p.write_text(html,encoding="utf-8")

p=root/"sw.js"
sw=p.read_text(encoding="utf-8")
sw=sw.replace("const CACHE = 'macropad-v18';","const CACHE = 'macropad-v20';")
sw=sw.replace("  './js/macros.js', './js/demo.js',",
  "  './js/macros.js', './js/demo.js', './js/draft.js', './js/draft-transfer.js',\n  './js/macro-timing.js', './js/macro-save.js', './js/new-settings.js',\n  './js/config-guard.js', './js/file-backup.js',")
p.write_text(sw,encoding="utf-8")
print('PATCH_PREPARATION_OK')
