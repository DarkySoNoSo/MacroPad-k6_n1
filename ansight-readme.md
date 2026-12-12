# Ansight – MacroPad DE (nur Debug-Build)

- Ziel: Android-App `com.riderdeck.macropad.usbfix` auf Samsung SM-A356B
- Host: PC GAME, lokal `127.0.0.1`, kein öffentliches Portforwarding
- SDK: `ai.ansight:ansight-android:1.4.0-preview.1` ausschliesslich `debugImplementation`
- Entwickleroberfläche: zweite Launcher-Aktivität **Ansight verbinden** → **Ansight-QR-Code scannen**
- Kein Ansight-SDK in Release-Builds. Keine SDK-Anmeldung, Tokens oder Zugangsdaten in dieser Datei.

## Bauen und installieren
In `android`: `gradle :app:assembleDebug`.
ADB: `adb install -r android/app/build/outputs/apk/debug/app-debug.apk`.

## Pairing
Auf GAME: `ansight host status --json` (ggf. `ansight host run`), dann
`ansight pairing issue --qr`. QR aus dem lokalen Host einmalig
mit **Ansight verbinden** auf dem Telefon scannen.

Danach: `ansight session list --connected --limit 20 --json`;
die tatsächliche App-/Session-ID übernehmen und mit
`ansight app tools <session-id> --detail summary --max-results 20 --json` prüfen.

## Grenzen
- Ansight dient der Beobachtung; keine USB-Schreibversuche auf dem Makropad ausführen, solange die native USB-Diagnose Abstürze zeigt.
- Die SDK-Verbindung erfordert einen ersten QR-Scan auf dem physischen Gerät.
- Root-Rechte werden weder benötigt noch eingerichtet.
