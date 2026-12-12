# MacroPad Studio 2 – prioritized backlog

## Verbindliche Priorität ab 15.11.2026: Funktion vor zusätzlichen Audits

1. **P0 – Eine reale Tastenfunktion Ende-zu-Ende:** Im Studio die Belegung auswählen, lokal speichern, mit expliziter Übertragung auf das k6_n1 schreiben, zurücklesen und durch einen physischen Tastendruck die erwartete HID-Ausgabe nachweisen. Die aktuell nur lokale Aktionenspeicherung darf nicht als Hardwareprogrammierung gelten.
2. **P1 – Alle sechs Tasten und Makros:** Physische Tastenindizes zuordnen, Makroplatz speichern und einer Taste zuweisen, tatsächliche Ausführung inklusive Press/Release und Timing messen. Für jeden Test Soll-/Ist-Daten dokumentieren.
3. **P2 – Profile, RGB und Windows-Host:** Profilwechsel, Lichtfunktionen und Host-Aktionen als vollständige Bedienketten real prüfen; nicht unterstützte Hardwarefähigkeiten eindeutig kennzeichnen.
4. **P3 – Bedienqualität und Erweiterungen:** Erst nach funktionierendem Kern visuelle Workflows, Bedingungen, Variablen, Vorlagen und automatische Profilumschaltung implementieren und in der echten Anwendung testen.
5. **P4 – Ergänzende Sicherheits-/Härtungsaudits und Release:** Nachgewiesene Funktionalität vorausgesetzt: umfassende Sicherheitsprüfung, Regressionsmatrix, sauberer Git-Quellstand, neue APK-Version und GitHub-Auslieferung.

**Arbeitsregel:** Jeder Schritt muss eine reale, beobachtbare Soll-Ist-Funktionsprüfung haben. Keine weitere reine Absicherung als Ersatz für fehlende Funktionalität. Vorhandene USB-, Backup- und Schreibschutzmechanismen bleiben aktiv. Bei fehlender Hardware oder nicht nachweisbarer Wirkung den Punkt als `BLOCKED_HARDWARE` markieren, nicht als erfolgreich.

## P0-Ausführung 15.11.2026 – gemessener Funktionsstand

- [x] Studio: gespeicherte Tastencodes und Tastenkombinationen explizit auf einen der sechs als Taste modellierten Slots übertragen; bei Host-Aktionen und unbestätigten Regler-Slots kein Direktschreiben.
- [x] Vorherigen Profil-/Slotzustand lesen, lokales Backup ablegen, HID-Zuweisung schreiben, erneut lesen und vier Nutzbytes vergleichen; ursprüngliches Profil wieder auswählen.
- [x] Protokollabweichung in `js/protocol.js` behoben: Read-Keys-Befehl 8 muss Antwortkennung 8 erwarten, nicht 7. Vorheriger Simulator-Regressionstest war reproduzierbar rot.
- [x] Browser: sichtbaren Übertragungsbutton betätigt, bestätigter Offline-Gerätezustand `32,0,4,0` für HID-Taste A; Änderung bleibt bei lokalem Entwurf. Kein falscher Hardware-Erfolgsstatus.
- [x] Regression: 33/33 Node-Tests, 8/8 Browser-E2E-Tests, Android `assembleDebug` erfolgreich.
- [ ] `BLOCKED_HARDWARE`: echter USB-Pfad und tatsächliche Ausgabe einer gedrückten Taste. Am PC GAME war kein Gerät mit VID:PID `36AE:246F` angeschlossen. Software-Readback ist keine physische Abnahme.

## Bisherige Arbeiten (historischer Status, nicht die aktuelle Priorisierung)

- [x] Strict USB short-response validation and regression.
- [x] Validate macro sequences before direct binary encoding.
- [x] Typed action grammar, Studio project model and editor modules.
- [x] Backup-aware reset, transactional import and optional host engine.
- [ ] Complete all Node/browser/Android regressions and resolve failures.
- [ ] Verify real USB readback, button-to-HID mapping and LED status.
- [ ] Validate actual macro execution and firmware storage boundaries.
- [ ] Verify hardware restore after interrupted writes under controlled conditions.
- [x] Expand profile UX: duplicate, compare, batch edits, undo/redo.
- [x] Complete locally testable host Windows integration and security audit; real input remains hardware-gated.
- [ ] Commit reproducible source and build provenance.
- [ ] Release only after physical acceptance.

Each task: reproduce -> minimal change -> targeted/full tests -> evidence -> next task. Stop on unclassified errors.

## Measured status - 2026-11-14

- `DONE_LOCAL`: strict framing including known 14-byte k6_n1 core config; adversarial macro validation; backup-first import/reset transactions.
- `DONE_LOCAL`: profile duplicate/compare/batch edits and Studio-wide undo/redo; typed action builder, macro timeline/history, and deterministic RGB previews.
- `DONE_LOCAL`: optional Windows host defaults to dry-run, requires explicit active dispatcher and permission file, and accepts only Raw Input events verified as VID:PID 36AE:246F.
- `PASS`: all 32 Node tests, both non-executing Windows PowerShell self-tests, JavaScript syntax, offline asset manifest, Android offline debug build, APK signature, and 230 embedded asset hashes.
- `BLOCKED_TOOLING`: all eight browser E2E launches were denied with `spawn EPERM`; direct Chrome fallback exposed no DevTools endpoint. No browser PASS claimed.
- `BLOCKED_HARDWARE`: real USB readback, physical key mapping, LED status/order, macro execution/storage boundaries, interrupted-write restore, and real Windows input.
- `BLOCKED_PROVENANCE`: no commit created because extensive pre-existing modified/untracked work is interleaved. Exact baseline and hashes are in `IMPLEMENTATION_REPORT.md`.
- `BLOCKED_RELEASE`: physical acceptance, browser regression, committed-source provenance, and explicit release approval remain required.
