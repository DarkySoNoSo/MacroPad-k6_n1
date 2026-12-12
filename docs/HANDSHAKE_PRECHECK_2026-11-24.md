# HANDSHAKE / PRÄCHECK – HOBBY MACROPAD
Stand: 2026-11-24 (Europe/Zurich)
Quelle: aktueller GAME-Remote-Check plus sichtbare Chat-History. Nicht als Hardware-Firmware-Abnahme ausgeben.

## Arbeitsregeln
- Deutsch, direkt; ein verifizierbarer Schritt auf einmal; messen vor Änderungen.
- Zuerst tatsächliche Funktion (lesen, programmieren, zurücklesen, physisch auslösen), danach Erweiterungen und vertiefte Sicherheitsprüfungen.
- Keine fehlenden Hardwarefähigkeiten, Serienprotokolle oder Testergebnisse erfinden.
- Vorhandene Git-Änderungen erhalten; kein git reset/clean.
- Keine weitere Nachfrage nach bereits bekannten Daten; Fehler anhand von Rohdaten untersuchen.

## Zwei getrennte Geräte
A. G-LRA k6_n1, VID:PID 36AE:246F: Studio-2-Entwicklung und teilweise simulierte SDCX-Protokollfunktionen. Reale Hardwareabnahme nicht vollständig.
B. Schwarzes MacroPad, VID:PID 514C:4155, LiQi Technology / USB Composite Device, Serienkennung 8545124150354735, 6 Tasten + Drehregler. NICHT ohne Protokollbeleg als kompatibel zu 36AE:246F behandeln.

## Physisch bestätigte Eingaben des schwarzen Pads
Tasten 1=f (HID 0x09), 2=e (0x08), 3=d (0x07), 4=c (0x06), 5=b (0x05), 6=a (0x04). Regler rechts=lauter, links=leiser, drücken=mute. Diese Eingaben wurden am Samsung praktisch geprüft.
Art der Funkstrecke (Bluetooth vs proprietäres 2.4-GHz-Dongle) NICHT bestätigt; USB-Dongle/Empfänger darf nicht mit USB-Kabel verwechselt werden.

## Letzter Live-Prächeck auf GAME
Remote Desktop Commander deviceId 0f8fe7e6-8b1c-4859-90e8-cc0676b3dc26.
Pfad C:\Users\Game\macropad-fix
Branch develop/macropad-studio-2; Commit 16fd916; 51 nicht saubere Git-Status-Einträge; Änderungen erhalten.
Windows-PnP PRESENT/OK für VID_514C&PID_4155:
HID\VID_514C&PID_4155&COL03 (Maus),
COL02 (Benutzersteuergerät),
COL01 (Tastatur),
USB\VID_514C&PID_4155\8545124150354735 (USB-Eingabegerät).
Damit ist das Pad/die Eingabeverbindung auf GAME JETZT erkannt; ältere Aussagen über fehlende Geräteerkennung sind überholt.
Originalhersteller-App C:\Users\Game\macropad-fix\vendor-reference\tool\win-extracted\WINEN\MINI_KEYBOARD.exe vorhanden, 2,429,440 Byte, SHA-256 6497DC125AF85C6A39E94C57384262FF0FA30748F11C40E482E65030097FC247. Nicht digital signiert; bisher kein belegter erfolgreicher Konfigurationstest. Norton-360 Antivirus und Firewall auf GAME zuvor als laufend geprüft.
Android-Build C:\Users\Game\macropad-fix\android\app\build\outputs\apk\debug\app-debug.apk vorhanden, 6,082,283 Byte, Änderung 24.11.2026 00:35:36; APK-Funktionalität am schwarzen Pad NICHT bestätigt.
ADB aktuell: Samsung A27 SM-A276B verbunden über adb-tls-connect; zuvor A35 getestet, derzeit nicht als angeschlossene ADB-Verbindung gelistet.

## Android-Diagnose
Das schwarze Pad wurde dort als Eingabegerät mit USB 514C:4155 erkannt. Aus dumps: Kernel/sysfs USB 1-1, Full-Speed 12Mbps, USB1.10; Eingabegerät mit Keyboard/Mouse/D-Pad/Joystick. Test-App UsbManager meldete tatsächlich 'UsbManager rawDevices=0', obwohl Androids Input-Stack Tasten/Regler erkannte. Das ist keine Erlaubnis, über Android InputManager Firmware-Konfiguration zu schreiben. /dev/hidraw0-report_descriptor war lesbar, Zugriff auf /dev/hidraw0 als Shell wurde mit Permission denied abgewiesen.

## Herstellerreferenz und Protokoll
Anleitung nennt MINI_KEYBOARD.exe und Webadressen szxiaozi.com/WINEN.rar sowie tool.zip. Herstellerarchiv auf GAME heruntergeladen/entpackt. EXE enthält HID-API Referenzen (hid_enumerate, hid_open_path, hid_read, hid_write). Unterstützte VID/PID und Konfigurationskommandos für 514C:4155 sind noch NICHT belegt. Ähnliche GitHub-Projekte für CH57x etc. betreffen andere USB IDs und sind kein Kompatibilitätsbeweis.

## Softwarestatus bisher
Studio-2-Architektur mit Offline-Entwurf, 6 Profilen im Modell, Makrovalidierung, Backups, Tastenkonfiguration und Browser-Test vorhanden. Vorherige Tests 33/33 Node und 8/8 Browser, aber belegen überwiegend Simulator-/UI-Verhalten, NICHT echte Programmierung und Ausführung auf 514C:4155. Nutzer priorisiert messbare Funktion vor weiteren Feature-/Security-Audits.

## NÄCHSTER ARBEITSAUFTRAG, EIN SCHRITT
Auf GAME zuerst reinen Lesezugriff auf USB-Schnittstellen/Interface-Deskriptoren und Herstellerprogramm-Kompatibilität verifizieren. Da USB 514C:4155 auf GAME aktuell PRESENT/OK ist, präzise PnP-Gerätepfade und HID-Capabilities auslesen und prüfen, welchen HID-Pfad MINI_KEYBOARD.exe öffnet. Danach kontrolliert und mit Backups nur dann die Tastenbelegung testen, wenn VID/PID, Interface und konkretes Protokoll bestätigt sind. Keine spekulativen Writes/VID-Ersetzungen.
