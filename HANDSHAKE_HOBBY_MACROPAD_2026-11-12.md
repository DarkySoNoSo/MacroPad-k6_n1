# Hobby → MacroPad: HANDSHAKE 2026-11-12

**Status:** Strukturierte Übergabe an einen neuen Chat im Hobby-Projekt. Das ist der lesbare Übergabestand, kein vollständiges Rohtranskript. Keine Geheimnisse oder Zugangscodes enthalten.

## 1. Zwingende Nutzerentscheidungen
- Nutzer bestimmt **WAS**, Assistent entscheidet **WIE**.
- Ziel: vollständig nutzbarer **Offline-Vorbereitungsmodus für das reale k6_n1**, nicht Demo; Änderungen dauerhaft im App-Speicher, bei ausdrücklicher Aktion auf echte Hardware übertragen.
- Erweiterte Makros: Tempo 0,25×–8×, separate Press-/Hold-/Pausezeiten, Rampen, Wiederholungen und Shortcuts; neue sinnvolle Strategien entwickeln.
- Bluetooth wird **erst später** hardwareseitig nachgerüstet; **nicht jetzt** implementieren. Nutzer sagte, die vorhandene Tastatur hat derzeit keine Bluetooth-Konfiguration.
- Technische Grenzen erklären und Alternativen entwickeln, nicht ungefragt Nutzerziele beschneiden; Firmware oder Zusatzcontroller allenfalls nach Hardware-/Recovery-Prüfung.
- **Kein Samsung-/ADB-Zugriff ohne ausdrückliche Abstimmung.** Frühere automatische Installationen/Taps unterbrachen Handynutzung und wurden beanstandet. Arbeiten/Tests nur auf GAME.
- Eine verifizierbare Handlung pro technischem Schritt, Rohdaten/Logs statt unbelegter Annahmen; sparsame Ausgabe; kein unaufgeforderter Taskwechsel.

## 2. Entwicklungsort, Hardware, GitHub
- Verbundener Remote Desktop Commander: **Game**, Device-ID `0f8fe7e6-8b1c-4859-90e8-cc0676b3dc26`.
- Projekt: `C:\Users\Game\macropad-fix`. Android: `C:\Users\Game\macropad-fix\android`. Windows GAME; JDK 17, Gradle 8.13.
- Gerät: **G-LRA k6_n1**, VID:PID **36AE:246F**. Früherer Samsung-Test: SM-A356B, Android 17.
- Ursprungsrepo: https://github.com/RiderDeck-8/macropad-movil (auf GAME nur READ).
- Eigenes Release-Repo: https://github.com/DarkySoNoSo/MacroPad-k6_n1
- **Veröffentlichte APK ist v1.2.0 (Beta/Prerelease)**: https://github.com/DarkySoNoSo/MacroPad-k6_n1/releases/download/v1.2.0/MacroPad_k6_n1_v1.2.0.apk
- Freigegebene ZIP v1.2.0: https://github.com/DarkySoNoSo/MacroPad-k6_n1/releases/download/v1.2.0/MacroPad_k6_n1_v1.2.0.zip
- Lokale freigegebene APK: `releases\MacroPad_k6_n1_v1.2.0.apk`, SHA256 `CB17EFC86D2F677222E489977341AEC1BA7A7DF7157A7417F238D887FFDC4AE8`.
- Nutzer bestätigte **Download erfolgreich**, sagte aber, praktische Erprobung noch ausstehend.

## 3. Verifizierte Hardware-/USB-Befunde
- USB Full-Speed 12 Mbit/s, HID Interface **2**, vendor usage page **0xFF00**, usage **0x02**, OUT **0x03**/IN **0x83**, jeweils 64 Byte.
- Android-Kerneltreiber usbhid hält Interface 2; `claimInterface(iface,false)` schlug fehl und frühere USB-Versuche ergaben EPROTO errno 71. `claimInterface(iface,true)` ermöglicht Zugriff.
- Hardware-Read `06 05` → Antwort `AA 05 0E ...`, Präfix `aa050e000001006d24640000016401060001`. Ursprünglicher App-Fehler (nur `06 05` erwartet) behoben.
- Frühere native Tests: Konfiguration, Tasten, Makros und LED wurden erfolgreich über USB gesendet/empfangen/bytegenau zurückgelesen; echter Makro-4096-Byte-Hardware-Write/Readback mit unverändertem SHA256 nach no-op-Schreiben. Diese Tests stammen aus dem älteren Entwicklungsstand; **keine echte Geräte-Abnahme von v1.2.0 oder neuer behaupten**.
- Chrome Beta Android-WebHID-Picker war leer; bewiesener Pfad ist die native Android-USB-Bridge.

## 4. Makroformat und v1.2.0
- 16 Makroplätze, 4096 Byte insgesamt, Header 64 Byte, Nutzkapazität 4032 Byte.
- Ereignis 4 Byte `delayLo,delayHi,flags,keycode`; 16-Bit Verzögerung 0–65535 ms; Press/Release/Typ/Ende in Flags.
- v1.2.0: Intervalltempo **0,25×–8×**; Beschleunigung/Abbremsen, fester Abstand, Pause begrenzen, Mindest-Haltezeit Standard 30 ms (nicht experimentell als Grenzwert verifiziert), Vorschau, Undo, auf 1/16 Makros anwenden, Browser-Echtzeit-Aufzeichnung mittels performance.now statt fix 20 ms.
- Makrosicherung vor Schreiben: 4096 Byte Originaldaten als 8192 HEX-Zeichen; Schreiben und Bytevergleich nach Rücklesen im Test erfolgreich.
- PC-Tests für v1.2.0: Unit und Chrome-Demo-E2E bestanden, Android-Build bestanden. Kein Beweis für echtes Timing auf der Zielfirmware bzw. Zielanwendung.
- v1.1.0 existiert als historischer GitHub-Release; v1.2.0 ist die **aktuell freigegebene** Version.

## 5. **WICHTIG: Aktueller GAME-Arbeitsstand ist WEITER als v1.2.0**
Gezielte Leseprüfung am 12.11.2026 ergab:
- `android/app/build.gradle.kts` weiterhin `versionCode = 3`, `versionName = "1.2.0"`; zuletzt veröffentlichte APK unverändert.
- **UNVERÖFFENTLICHTE** Dateien bereits vorhanden:
  - `js/draft.js`: `DraftTransport`, echter Offline-Arbeitsentwurf `macropad:workspace:36ae_246f`, sechs Profile, eine Ebene, **28 Datensätze je Profil**, RGB, 4096 Makrobytes, 11 Lichtbytes, Standby; lokale Persistenz.
  - `js/draft-transfer.js`: mit Hardware-Kompatibilitätsprüfung, vollständigem Vorher-Backup, Transfer, Rückleseprüfung und Restore des vorherigen aktiven Profils; Gerät→Entwurf mit Versionierung.
  - `js/macro-templates.js`: portable Tastenkombinationsvorlagen.
  - `js/macro-timing.js`: zusätzlich `repeatMacroEvents` sowie separate Druckdauer/Abstand-Strategien.
  - `js/app.js`, `index.html`: Buttons `btnPrepare`, `btnOpenPreparation`, `btnCaptureToDraft`, `btnTransferDraft`, sichtbarer Zustand 'Offline vorbereitet', kein Hardwarewrite bis expliziter Transfer.
- Aktuelle targeted Node-Tests **PASS**: `tests/draft.mjs`, `tests/draft-transfer.mjs`, `tests/capture-draft.mjs`, `tests/macro-advanced.mjs`, `tests/macro-templates.mjs`.
- **Noch NICHT abgenommen:** neue Offline-UI im Browser von Start bis Reload/Transfer, neue Android-APK bauen, echter Hardwaretransfer. Daher nicht als veröffentlicht oder fertig darstellen.
- Besonderheit: Layout `data/layouts/36ae_246f.json` enthält `key_index_max=28`, aber nur neun sichtbar beschriebene physische Bedienelemente; 28 Datensätze nicht als 28 physische Tasten bezeichnen. Bei Hardwaretransfer gezielt validieren.
- Arbeitsverzeichnis enthält zahlreiche uncommittete Dateien. **Kein `git reset --hard`, `git clean` oder blindes Pullen.**

## 6. Priorisierter nächster Auftrag
1. Offline-Vorbereitungsmodus **auf GAME** mit dem vorhandenen Code und Tests fertigstellen, ohne neue Anforderungen einzufordern.
2. Browser-E2E prüfen: Vorbereitungsmodus ohne USB öffnen, konkrete k6_n1-Profile belegen, lokale Persistenz über Reload, Makros/Speicher/Shortcuts, Undo, echte Transferaktion im Simulator, kompatibler Backup-/Importpfad und harte Fehlerfälle.
3. Bestehende Unit-Tests gesammelt laufen lassen; gezielt Codepfad korrigieren, falls Test scheitert. Dokumentieren, welche Tests echte Hardware vs Simulation betreffen.
4. Neue Versionsnummer (höher als 1.2.0), Android-Build auf GAME und Asset-/Versionsprüfung.
5. Erst nach Bestätigung als **Beta** veröffentlichen und einen echten GitHub-Downloadlink bereitstellen. Die alte 1.2.0 nicht überschreiben.
6. **Android-/echtes Hardware-Testing ausdrücklich nicht ohne Nutzerabsprache durchführen.**
7. Bluetooth erst bei späterem Nutzerauftrag.

## 7. Chat-Wechsel wegen Fehlermeldung
- Im bisherigen sehr langen Hobby-Chat wiederholt **„Sendung fehlgeschlagen“**.
- Neuer Hobby-Chat mit der Nachricht **„Test“** wurde laut vom Nutzer gesendetem Screenshot erfolgreich beantwortet.
- Das spricht für ein threadspezifisches Problem, **beweist aber keine bestimmte Backend-/RAM-Ursache**.
- Dieser Handshake ersetzt nicht den originalen Chatverlauf, dokumentiert aber die nötigen technischen Fakten, Entscheidungen und Tests.

## 8. Erwarteter Start im neuen Chat
Schreibe zuerst: **„Handshake übernommen: veröffentlichte Beta v1.2.0, unveröffentlichter Offline-Arbeitsstand auf GAME, ohne Samsung-Zugriff.“**
Dann sofort den aktuellen Stand auf GAME mit einem **lesenden** Befehl prüfen und mit dem Offline-Vorbereitungsmodus fortfahren. Keine bereits geklärten Fragen wiederholen.

**HANDSHAKE ENDE.**
