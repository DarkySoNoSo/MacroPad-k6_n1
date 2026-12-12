from pathlib import Path
r=Path(r"C:\Users\Game\macropad-fix")
fixes={
"index.html":{"Toca <b>Verbinden</b> y elige el dispositivo en la lista del navegador.":"Tippe auf <b>Verbinden</b> und bestätige die USB-Zugriffsberechtigung für das Makropad."},
"js/app.js":{"(o aus dem localhost)":"(oder über localhost)","en <b>Enabled</b>.":"auf <b>Enabled</b>.","Suche nach auch":"Suche auch nach",", y WebHID ":", aber WebHID "," o <b>Chrome Dev</b>":" oder <b>Chrome Dev</b>","<b>bevor</b>du":"<b>bevor</b> du","<b>No aparece mi teclado</b>":"<b>Makropad nicht gefunden</b>","Layout unbekannt: se usa una rejilla generica":"Layout unbekannt: Es wird eine Standardanordnung verwendet","Tippe auf las teclas del macropad sin parar":"Drücke wiederholt die Tasten des Makropads","Retardo en ms bevor del siguiente evento":"Verzögerung in ms bis zum nächsten Ereignis","Tecla actualizada":"Taste aktualisiert","¡":"","¿":""},
"js/android.js":{"ninguna Schnittstelle contesto":"Keine Schnittstelle antwortet"}}
for rel,pairs in fixes.items():
    p=r/rel;s=p.read_text(encoding="utf-8");before=s
    for a,b in pairs.items():
        if a in s:
            print(f"FIX {rel}: {a[:52]} ({s.count(a)}x)");s=s.replace(a,b)
        else:print(f"ABSENT {rel}: {a[:52]}")
    if s!=before:p.write_text(s,encoding="utf-8",newline="")
