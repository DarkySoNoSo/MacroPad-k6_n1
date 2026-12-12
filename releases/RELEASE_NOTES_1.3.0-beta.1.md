# MacroPad k6_n1 v1.3.0-beta.1 – Red-Team-Fixes

Stand: 13.11.2026
Gerät: G-LRA k6_n1 (USB 36AE:246F)
Paket: com.riderdeck.macropad.usbfix
Android-Version: versionCode 4, versionName 1.3.0-beta.1
Freigabestatus: Vorabversion / Beta, keine Hardware-Abnahme.

## Korrekturen
- Makro-Decoder akzeptiert jetzt den vollständigen 4032-Byte-Nutzbereich anstelle eines stillen 512-Ereignis-Limits.
- Hardware-Backups werden vor einem weiteren Transfer archiviert und können in der App ausgewählt, als JSON exportiert und mit Bestätigung auf ein verbundenes k6_n1 zurückgespielt werden.
- Bei simuliertem Übertragungsabbruch versucht die App automatisch, den gesicherten Ausgangszustand wiederherzustellen und zurückzulesen. Bei einem fehlgeschlagenen Rollback wird ein Fehler gemeldet; die Sicherung bleibt bestehen.
- Offline-Cache um benötigte JavaScript-Dateien und k6_n1-Daten erweitert. Service-Worker wird auch im Vorbereitungsmodus registriert.
- Mindest-Haltezeit berücksichtigt auch überlappende Tasten und Modifier. 1x-Betrieb lässt Originalaufnahmen unverändert.

## Verifikation
- 18/18 automatisierte Node-Tests bestanden.
- 6/6 Browser-End-to-End-Tests bestanden.
- Android assembleDebug erfolgreich (Gradle 8.13, JDK 17).
- APK-Signatur mit veröffentlichter v1.2.0 identisch (Android Debug Key).
- 9 zentrale eingebundene Dateien im APK byteidentisch mit dem lokalen Arbeitsstand.
- APK-SHA256: F80E4B58CFB96D0A0D1791C240343E359E6A164B8FE5CC684FC0BDE91F7802A8.

## Einschränkungen
- Noch keine End-to-End-Abnahme von Makro-Timing, Firmwaregrenzen oder Backup-Restore an der echten k6_n1-Hardware.
- Tests des Transfers und der Wiederherstellung nutzten einen simulierten HID-Transport.
- Kein Firmware-Flash; keine automatische Installation auf einem Smartphone.
- GitHub-Release dient zum Download der fertig gebauten APK. Der lokale Entwicklungsstand ist nicht mit dem GitHub-Tag eingecheckt: Automatisch von GitHub erzeugte Quellcodearchive entsprechen daher nicht zwingend dem APK-Buildstand.

## Dateien
- MacroPad_k6_n1_v1.3.0-beta.1.apk: signierte Debug-Beta für Android.
- MacroPad_k6_n1_v1.3.0-beta.1.zip: dieselbe APK und diese Release-Notizen.