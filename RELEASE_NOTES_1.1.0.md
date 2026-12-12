# MacroPad k6_n1 – Android-Version 1.1.0

## Funktionen
- Eigene Namen für die sechs Hardwareprofile (bis 24 Zeichen, nur lokal in der App gespeichert).
- LED-Schnellwahl: Aus, Gedimmt, Hell und letzte Einstellung wiederherstellen.
- Nach jeder Tastenänderung: optionaler Rücklesevergleich (standardmässig eingeschaltet).
- LED-Änderungen werden zurückgelesen; Abweichungen erzeugen eine Fehlermeldung.
- JSON-Export: Android-Systemdialog „Speichern unter“ (Storage Access Framework).
- JSON-Import: Android-Systemdateiauswahl, Modell- und Werteprüfung **vor dem ersten Schreiben**.
- Export und Import stellen das zuvor aktive Hardwareprofil auch nach einem Fehler wieder her.
- Im Import: Rückleseprüfung für alle geschriebenen Tastenbelegungen.
- Sicherheitskorrektur: USB-Produktbezeichnungen werden nicht mehr ungeprüft als HTML interpretiert; eingebetteter WebView blockiert externe Navigation.

## Nachweis
- Vorherige Version: Echter USB-HID-Read-/Write-/Readback-Test am Samsung SM-A356B bestanden, Gerät 36AE:246F, Interface 2.
- Version 1.1.0: fünf JavaScript-Testdateien bestanden, Chrome-Headless-Demotest bestanden, Android-APK lokal erfolgreich kompiliert.
- **Nicht getestet:** Das neue Android-Dateiauswahlverfahren und die neuen Bedienelemente am echten Samsung. Die APK wurde nicht auf dem Handy installiert.
- **Nicht zugesichert:** Erweiterte Firmware-/Bootloader-Funktionen oder durchgehend laufende Host-LED-Animationen. Diese Version nutzt nur bekannte SDCX-Konfigurationsbefehle.

## Technisches Modell
Einstellungen wie Tasten, Profile, Beleuchtung und Makros liegen in der Hardware.
Profilnamen, die Überprüfungseinstellung und die letzte LED-Schnellwahl liegen nur in der App.
Dauerhaftes Schreiben muss durch Rücklesen geprüft werden; ein erfolgreich versendeter USB-Befehl allein beweist keine dauerhafte Speicherung.

## Dateien
Hauptprojekt: C:\Users\Game\macropad-fix
APK: releases\MacroPad_k6_n1_v1.1.0.apk

## Quellen
- https://github.com/parsaj-dev/sdcx-keypad
- https://developer.android.com/reference/android/webkit/WebChromeClient
- https://developer.android.com/training/data-storage/shared/documents-files
