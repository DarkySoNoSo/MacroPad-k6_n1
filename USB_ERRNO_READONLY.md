# MacroPad DE - Native USB errno diagnostics (Weg A)

Stand 2026-11-11. Android 17 / Samsung SM-A356B / G-LRA k6_n1 36AE:246F.

## Zweck
Der bisherige Android-USB-Adapter zeigt nur den Rueckgabewert -1. Diese
separate Android-Instrumentierung ermittelt den tatsaechlichen Linux-errno
hinter dem ioctl, plus Laufzeit und empfangene Bytes. Sie ist kein USB-Fix.

## Sicherheitsgrenzen
- Nur in androidTest, NICHT in der normalen App/APK enthalten.
- KEIN Root, kein SU, keine Kamera und keine Bedienung der Oberflaeche.
- KEIN USB-OUT, kein SET_CONFIGURATION, kein SET_REPORT, kein RESET.
- KEINE Aenderungen an Tasten, Makros, Farbe, Firmware oder Profil.
- Ohne vorhandene Android-USB-Berechtigung kein USB-Zugriff.
- Nur Schnittstelle 2 der vendor-definierten HID-Verbindung wird mit
  claimInterface(force=false) reserviert; immer releaseInterface auf Ende.
- JNI benutzt dup() und schliesst nur die eigene Kopie, nie den Java-FD.
- Kein UsbRequest / keine asynchronen URBs / keine parallelen Transfers.

## Ablauf
1. JNI-Selbsttest mit FD=-1: erwartet rc=-1, errno=9 (EBADF).
2. G-LRA 36ae:246f erkennen, Android-USB-Erlaubnis verifizieren.
3. UsbManager.openDevice, danach Datei-Deskriptor an JNI.
4. USBDEVFS_CONTROL: Standard-GET_DESCRIPTOR (bmRequestType=0x80,
   bRequest=0x06, wValue=0x0100, wIndex=0, wLength=18), Timeout 750 ms.
5. HID-Schnittstelle mit Klasse 3, Subklasse 0, Endpoint 0x83 suchen.
6. Schnittstelle ohne force claim beanspruchen.
7. GET_DESCRIPTOR erneut abfragen und Roh-errno vergleichen.
8. Ein passiver 64-Byte-IN-Versuch auf 0x83 (USBDEVFS_BULK,
   Timeout 300 ms), ohne vorherige Schreiboperation.
9. Interface und USB-Verbindung freigeben.

Hinweis: Das Linux USBFS unterstuetzt synchrone Interrupt-One-Shot-
Transfers ueber USBDEVFS_BULK. Ein Timeout bei passivem Lesen kann normal
sein, wenn das Geraet von sich aus keine Ereignisse sendet.

## Datenformat
Logcat-Tag: MP_USB_ERRNO.
rc = ioctl-Rueckgabewert.
errno = vom Kernel unmittelbar nach ioctl gespeicherter Fehlercode
(bei erfolgreichem Aufruf 0).
elapsedMs = monotone Laufzeit.
data = bis zu 18 Bytes empfangene Daten, hexadezimal.
measurements_complete = Test wurde abgeschlossen, KEIN Beweis einer
funktionsfaehigen Verbindung.

Wichtige Linux-Fehler: 1 EPERM, 9 EBADF, 13 EACCES, 19 ENODEV,
22 EINVAL, 32 EPIPE, 71 EPROTO, 108 ESHUTDOWN, 110 ETIMEDOUT.

## Build
- Offizielles NDK 27.2.12479018, Clang 18.
- ARM64 (Samsung) und x86_64 (Android-Emulator).
- Quellen:
  android/app/src/androidTest/cpp/native_usb_probe.c
  android/app/src/androidTest/java/com/riderdeck/macropad/UsbErrnoProbeInstrumentation.kt
- Test-APK:
  android/app/build/outputs/apk/androidTest/debug/app-debug-androidTest.apk
- Zielpaket: com.riderdeck.macropad.usbfix (muss installiert sein).
- Runner: com.riderdeck.macropad.UsbErrnoProbeInstrumentation.
- Die normale app-debug.apk enthaelt diese JNI-Bibliothek nicht.

## Bisherige Verifizierung
- Beide JNI-Architekturen mit -Wall -Wextra -Werror kompiliert.
- Gradle assembleAndroidTest erfolgreich.
- APK geprueft: nur Test-APK enthaelt die zwei Bibliotheken.
- Android-Emulator (API 36, x86_64):
  jni_bad_fd_selftest rc=-1 errno=9 elapsedMs=0 data=
  device=36ae:246f absent; hardware test deferred
- ECHTER Hardwaretest: NOCH OFFEN, da ADB auf GAME derzeit kein
  verbundenes Samsung meldet.

## Hardwaretest wenn ADB auf GAME wieder erreichbar ist
Nur in Windows PowerShell, einen Schritt nach dem anderen:

1. adb devices -l

2. Bei autorisiertem Ziel 100.86.88.35:38001:
   adb -s 100.86.88.35:38001 install -r 'C:\Users\Game\macropad-fix\android\app\build\outputs\apk\androidTest\debug\app-debug-androidTest.apk'

3. Test OHNE UI/KAMERA:
   adb -s 100.86.88.35:38001 shell am instrument -w -r com.riderdeck.macropad.usbfix.test/com.riderdeck.macropad.UsbErrnoProbeInstrumentation

4. Log:
   adb -s 100.86.88.35:38001 shell logcat -d -s MP_USB_ERRNO:I AndroidRuntime:E

Abbruch bei JNI-Selbsttestfehler, fehlender Berechtigung, fehlender
Schnittstelle, Interface-Claim-Fehler oder Absturz. Kein experimentelles
USB-Schreiben ohne vorangehende Auswertung der Rohdaten.

## Quellen
Android UsbDeviceConnection:
https://developer.android.com/reference/android/hardware/usb/UsbDeviceConnection#getFileDescriptor()
USBFS-Header:
https://android.googlesource.com/kernel/common/+/790c2f9d15b59/include/uapi/linux/usbdevice_fs.h
Android USBHost:
https://android.googlesource.com/platform/system/core/+/bfec3a3/libusbhost/usbhost.c
Linux USB API:
https://www.kernel.org/doc/html/latest/driver-api/usb/usb.html
Vergleichsgeraet:
https://github.com/parsaj-dev/sdcx-keypad/issues/4
