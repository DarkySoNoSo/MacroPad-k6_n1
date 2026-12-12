# MacroPad Studio 2 – Architecture

Existing JavaScript/Kotlin architecture is preserved, not rewritten.

- HID: js/protocol.js, js/hid.js, js/android.js; reject truncated/wrong reports.
- Firmware macros: js/macros.js, js/macro-timing.js, js/macro-save.js; 16 slots, 4096 bytes, 4032 usable bytes.
- Transaction staging: js/draft.js, js/draft-transfer.js, js/import-transaction.js, js/safe-reset.js.
- Typed actions: js/action-model.js; device-only compilation or explicit host requirement.
- Studio: js/studio-project.js, js/studio-ui.js, js/macro-editor.js, js/rgb-scenes.js.
- Optional Windows companion: host/studio-host.mjs, host/host-engine.mjs, host/rawinput.ps1, host/send-input.ps1.
- Android: native USB bridge and WebView.

Write pipeline: identify -> read -> backup -> validate -> stage -> diff -> write -> readback -> compare -> compensating rollback on failure. Hardware writes cannot be truly atomic without firmware support. Host actions require opt-in and explicit permissions. Offline editor does not depend on host.
