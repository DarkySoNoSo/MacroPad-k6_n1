from pathlib import Path
root=Path(r"C:\Users\Game\macropad-fix")
p=root/"index.html"
s=p.read_text(encoding="utf-8")
def once(old,new):
 global s
 n=s.count(old)
 if n!=1:raise RuntimeError(f"expected once, got {n} for {old[:70]}")
 s=s.replace(old,new,1)
once('id="btnDemo">Demo ohne Makropad öffnen','id="btnPrepare">Vorbereitung ohne Makropad öffnen')
start=s.index('  <p>Konfiguriere Tasten')
end=s.index('</p>',start)+4
s=s[:start]+'  <p>Profile, Tasten, Beleuchtung und Makros offline vorbereiten; später gezielt auf das k6_n1 übertragen.</p>'+s[end:]
once('    <div class="card">\n      <h2>Datensicherung</h2>',
'''    <div class="card hidden" id="draftCard">
      <h2>Vorbereitung – ohne USB</h2>
      <p>Lokaler Arbeitsentwurf für dein k6_n1. Änderungen liegen nur auf dem Smartphone oder PC und werden nicht automatisch auf die Tastatur übertragen.</p>
      <p class="muted small">6 Profile, 1 Ebene, 9 sichtbare Eingaben und 16 Makros. Alle Belegungen sind anfangs leer; dies ist keine Kopie der aktuell gespeicherten Hardware.</p>
    </div>
    <div class="card hidden" id="transferCard">
      <h2>Vorbereitung auf Hardware übertragen</h2>
      <p>Speichert zuerst ein Backup des echten k6_n1 und vergleicht anschliessend alle geschriebenen Belegungen, Makros und Einstellungen.</p>
      <button class="btn primary" id="btnTransferDraft">Entwurf auf k6_n1 übertragen</button>
      <p class="muted small">Nur nach deiner Bestätigung. Keine automatische Übertragung.</p>
    </div>
    <div class="card">
      <h2>Datensicherung</h2>''')
once('      <h2>Datensicherung</h2>\n      <div class="row gap wrap">',
     '      <h2>Datensicherung</h2>\n      <button class="btn ghost" id="btnOpenPreparation">Lokalen Arbeitsentwurf öffnen</button>\n      <div class="row gap wrap">')
p.write_text(s,encoding="utf-8")
p=root/"sw.js"
s=p.read_text(encoding="utf-8")
once=None
s=s.replace("const CACHE = 'macropad-v18';","const CACHE = 'macropad-v21';")
s=s.replace("  './js/macros.js', './js/demo.js',",
 """  './js/macros.js', './js/demo.js', './js/draft.js', './js/draft-transfer.js',
  './js/macro-timing.js', './js/macro-save.js', './js/new-settings.js',
  './js/config-guard.js', './js/file-backup.js',""")
p.write_text(s,encoding="utf-8")
print('PATCH_HTML_PREPARATION_OK')
