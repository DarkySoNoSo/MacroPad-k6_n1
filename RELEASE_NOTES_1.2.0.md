# MacroPad k6_n1 – Makro-Zeitsteuerung v1.2.0
**Stand:** 12.11.2026 · **System:** G-LRA k6_n1 (VID:PID 36AE:246F) · **Paket:** com.riderdeck.macropad.usbfix
**Freigabeklasse:** Beta / technische Testversion, keine produktive Abnahme der neuen Oberfläche am Samsung.

## 1. Ausgangslage und Fehlerbefund
Der Nutzer möchte aufgezeichnete Makros schneller oder langsamer abspielen und innerhalb eines Makros beschleunigen oder abbremsen können. Bei v1.1.0 hatte jedes Ereignis zwar ein einzeln editierbares Verzögerungsfeld, aber keine gemeinsame Tempoverarbeitung. Zudem schrieb die App bei ihrer eigenen Browser-Aufzeichnung *immer 20 ms* je Ereignis; echte Eingabeintervalle wurden ignoriert.

**Prinzip:** Der k6_n1 hat keinen nachgewiesenen Laufzeit-Regler für Makrotempo. Er speichert in einem proprietären SDCX-HID-Makrobereich Ereignisse mit Millisekunden-Verzögerungen. v1.2.0 berechnet aus den ursprünglichen Verzögerungen neue Werte und schreibt diese erst nach explizitem Speichern. Das Makro läuft anschliessend ohne laufende Smartphone-Verbindung ab.

## 2. Nachgewiesenes Protokoll
- USB-Konfiguration: HID Interface 2, usage page 0xFF00 / usage 0x02.
- Reportgrösse: 64 Byte, Interrupt OUT 0x03, IN 0x83; USB-Claim mit force=true.
- Makrobereich: 4096 Byte. Erste 32 Byte enthalten 16 Little-Endian-Startadressen, 32 weitere Bytes sind reserviert; der Nutzbereich beginnt bei Offset 64.
- Jedes Ereignis: 4 Byte = delayLo, delayHi, flags, keycode. Verzögerung: Integer 0–65535 Millisekunden.
- Flags: Press/Release, Ereignistyp, letztes Ereignis.
- Lesen: SDCX CMD_DATA 06 0C; Schreiben: 06 0D, gesamte Makrofläche chunkweise. Keine Firmware-Update-Kommandos.
- Vorbefund aus realem Samsung-Test: vollständige 4096-Byte-Makrosicherung, Read/Write/Readback mit identischem SHA-256 durchgeführt.

## 3. Neue Optionen in v1.2.0

| Option | Bedienung | Berechnung |
|---|---|---|
| Tempo | Schieberegler 0,25×–8× | d_neu = d_alt / Faktor |
| Beschleunigen/Abbremsen | Starttempo und Endtempo | linearer Tempoverlauf über den Ereignisindex; pro Intervall d_neu = d_alt / Tempo_i |
| Gleichmässige Abstände | Fixer Millisekundenwert | Alle Intervalle erhalten denselben Grundwert |
| Lange Pausen kürzen | Grenzwert in ms | d_neu = min(d_alt, Grenzwert) |
| Mindest-Haltezeit | 0–500 ms, Vorgabe 30 ms | Direkt aufeinander folgende Press-/Release-Paare derselben Taste werden mindestens so lange gehalten |
| Mindestabstand | Intern 5 ms | Positive Intervalle werden nicht unter 5 ms reduziert |
| Nullabstände | Automatisch | Simultane Ereignisse/Chords behalten 0 ms, ausser ein unmittelbar geschütztes Press-/Release-Paar |
| Gesamtauswahl | Checkbox | Anpassungen auf den gewählten Slot oder alle nichtleeren Slots |
| Vorschau | Sofort | Summe aller Intervallzeiten vorher/nachher (ohne USB-Verarbeitungszeit) |
| Rückgängig | Ein Knopfdruck | Letzte zeitliche Transformation bis zum Speichern verwerfen |
| Aufzeichnen | Physische Tastatur | Zeitabstände per performance.now() messen; autorepeat ignorieren |

**Wichtig:** Die angezeigte Vorschauzeit ist die Summe der gespeicherten Verzögerungen und keine Messung des tatsächlichen End-to-End-HID-Durchsatzes. USB-Report-Scheduling, Zielsoftware und Betriebssystem können zusätzliche Latenzen erzeugen.

## 4. Sicherheits- und Qualitätsmodell
1. Die Tempo-Transformation verändert weder HID-Keycodes noch Press-/Release-Aktionsart oder Ereignisreihenfolge.
2. Die Rohdaten werden nicht überschrieben, solange nur die Vorschau betrachtet oder „Tempo übernehmen (nur Entwurf)“ gewählt wird.
3. Vor jeder Makrospeicherung liest die App die bisherige 4096-Byte-Makrofläche und sichert sie lokal unter `macropad:macroBackup:<VID_PID>` als HEX (8192 Zeichen).
4. Die App schreibt die neue Makrofläche nur, wenn diese nicht identisch zur alten ist und die Nutzlast innerhalb der dokumentierten 4032 Byte bleibt.
5. Anschliessend liest sie 4096 Byte zurück und vergleicht jedes Byte mit dem gespeicherten Sollbild. Bei Abweichungen wird ein Fehler angezeigt; keine Erfolgsmeldung.
6. Änderungen am gesamten Makrobereich erfordern eine explizite Benutzeraktion; bei der 16-Slot-Tempoänderung erfolgt eine gesonderte Bestätigung.
7. Zu langsame Makros können die 16-Bit-Grenze überschreiten: Statt stillschweigend zu überlaufen, bricht die Vorschau mit einer Fehlermeldung ab.
8. Sehr kurze HID-Abstände können von Zielsystemen übergangen werden. Der Default von 30 ms für unmittelbar aufeinander folgende Press-/Release-Paare ist eine defensive Voreinstellung, **kein am k6_n1 gemessener Minimalwert**.

## 5. Bedienungsanleitung
1. App öffnen und Makropad verbinden.
2. Unter **Makros** den gewünschten Slot M0–M15 auswählen.
3. Bei **Makro-Geschwindigkeit** einen Modus wählen. Für schnelle Abläufe „Tempo multiplizieren“ und z. B. **2×**.
4. Vorschau mit alter und neuer Dauer prüfen. Bei Fehlern Mindest-Haltezeit auf 30–50 ms erhöhen.
5. Auf **Tempo übernehmen (nur Entwurf)** tippen. Es wurde noch nichts geschrieben.
6. Bei Bedarf **Änderung rückgängig** wählen.
7. Erst **Makros auf dem Gerät speichern** überträgt alle Slots. Der vollständige Rücklesevergleich erfolgt automatisch.
8. Das Makropad kann danach autark am Computer betrieben werden.

**Empfohlene Startwerte:** 2× bis 4×, Mindest-Haltezeit 30 ms. 8× nur bei getesteten Zielanwendungen; bei verlorenen Zeichen wieder verlangsamen. Bei komplexen Kombinationen Ctrl/Alt/Shift auf erhaltene Press-/Release-Paare achten.

## 6. Implementierung und Dateien
- `js/macro-timing.js`: pure Zeittransformation, Statistik, monotone Aufzeichnung.
- `js/macro-save.js`: vollständiges Rohdaten-Backup, Kapazitätsprüfung, Write/Readback-Verifikation.
- `js/app.js`: Bedienlogik, Vorschau, Undo, Aufzeichnung, sicherer Speicherdialog.
- `index.html`: Einstellungen für Tempo, Rampe, gleichmässige Abstände, Pausenlimit und Haltezeit.
- `tests/macro-timing.mjs`: Grenzwerte, Beschleunigungsrampe, Press-/Release-Schutz, Unveränderlichkeit des Eingangs.
- `tests/macro-save.mjs`: Backup, Fehlerpfade, Schreib-/Rückleseprüfung.
- `tests/macro-browser.cjs`: Chrome-Headless-UI-End-to-End-Test mit Demo-HID.
- Die bis v1.1.0 bestehenden Skripte und USB-Bridge wurden beibehalten.

## 7. Prüfmatrix (v1.2.0)

| Test | Ergebnis / Nachweis |
|---|---|
| Tempo 0,25×–8× und Fehlergrenzen | PASS, `tests/macro-timing.mjs` |
| 1×→4×-Rampe, feste Abstände, Pausenkürzung | PASS, `tests/macro-timing.mjs` |
| Press/Release-Haltezeit, Chord-Nullabstände | PASS, `tests/macro-timing.mjs` |
| Ursprungsereignisse bleiben unverändert | PASS, `tests/macro-timing.mjs` |
| monotone Recording-Abstände statt 20-ms-Konstante | PASS, Unit- und Browser-Test; Testwert schwankt je Lauf |
| Vollständiges Rohdaten-Backup | PASS, 8192 HEX-Zeichen = 4096 Byte |
| Read/Write/Readback und Fehlerpfade | PASS, `tests/macro-save.mjs` |
| Vorschau, 4×-Entwurf, Rückgängig | PASS, `tests/macro-browser.cjs` |
| Alte Profil-/LED-Oberfläche | PASS, `tests/browser-ui.cjs` |
| Android-Build | PASS, Gradle :app:assembleDebug --offline, BUILD SUCCESSFUL in 13s |
| Neue Version am echten Samsung / USB-Hardware | **OFFEN – nicht durchgeführt** |

## 8. Grenzen und offene Abnahme
- Kein dynamischer Echtzeit-Tempowechsel per Makropad-Taste, keine unbegrenzten Makroschleifen und kein Over-the-Air-Firmware-Update: dafür gibt es für dieses Modell keinen validierten Befehl.
- Minimal tolerierte Verzögerung hängt von PC, App, USB-Stack, Treibern und HID-Report-Scheduling ab. 30 ms ist eine Anfangseinstellung, keine Gerätemessung.
- Eine selbst erzeugte Sequenz kann bei unbalancierten Press-/Release-Aktionen Tasten gedrückt halten. Die neue Tempo-Funktion fügt keine Tasten hinzu oder entfernt welche; manuell bearbeitete Sequenzen trotzdem prüfen.
- Die neue APK wurde bewusst **nicht** auf dem persönlichen Smartphone installiert, weil die Benutzeroberfläche dort nicht ungefragt gesteuert werden soll.
- Für eine Geräteabnahme sind echte Macro-Read/Write/Readback-Tests der v1.2.0-APK sowie der Test der betroffenen Zielsoftware nötig.

## 9. Fachquellen und Abgrenzung
1. [SDCX-Keypad Reverse Engineering / Gerätefamilie](https://github.com/parsaj-dev/sdcx-keypad): protokollnahe Referenz. Linux-Verhalten ist nicht gleich Android-Verhalten.
2. [ZMK Macro Behavior](https://zmk.dev/docs/keymaps/behaviors/macros): dokumentierte Trennung von Press, Release, wait-ms und tap-ms sowie empfohlene Mindestabstände für bestimmte BLE-Szenarien. Gilt **nicht unmittelbar** als Garantie für die hier genutzte Firmware.
3. [QMK Macros](https://docs.qmk.fm/feature_macros): bewusstes Setzen von Down/Up und Verzögerungen, notwendige Release-Events.
4. [Android SystemClock](https://developer.android.com/reference/android/os/SystemClock): Monotonie bei Zeitmessungen. Die Weboberfläche nutzt analog `performance.now()`.
5. Projekt-eigene Unit- und End-to-End-Tests sind der Beleg für die neu implementierte Berechnung, nicht externe Firmware-Dokumentationen.

**Qualitätsstatus:** Entwicklung und PC-Tests sind nachvollziehbar; keine ISO-/IEC-Zertifizierung und keine vollständige Android-Abnahme behauptet.
