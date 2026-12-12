# MacroPad Studio 2 - Implementation report

Date: 2026-11-14 (Europe/Zurich)
Branch: `develop/macropad-studio-2`
Baseline commit: `c4c3030064319a35f0e8034ca265db18ba7e8925`
Target: G-LRA k6_n1, USB VID:PID `36AE:246F`

## Outcome

All locally executable Node and Android checks pass. The software changes in this run cover the remaining profile operations, Studio-wide undo/redo, batch binding, strict recognition of the known 14-byte k6_n1 configuration response, and hardened optional Windows-host permission/device gates.

No firmware was flashed, no HID write was sent to real hardware, no host input was executed, no APK was installed, and no release was published. Physical acceptance remains `BLOCKED_HARDWARE`. Browser E2E remains `BLOCKED_TOOLING` because this managed runtime denies Chrome process spawning and did not expose DevTools for the direct-launch fallback.

## Preserved baseline

The worktree was already materially dirty before this run: 14 tracked files were modified and many files/directories were untracked. The initial status is preserved in the session evidence. No reset, clean, checkout, broad staging, deletion, or commit was performed. A local commit was intentionally not created because the requested source is interleaved with pre-existing uncommitted/untracked work and cannot be isolated safely from repository provenance.

## Changes made in this run

- `js/protocol.js`: accept the measured 14-byte core configuration payload while retaining exact framing and declared-length rejection; 16-byte responses still decode optional auto-sleep.
- `js/studio-project.js`: immutable profile duplicate, profile comparison, batch binding, and bounded Studio project undo/redo.
- `js/studio-ui.js`, `index.html`: wire duplicate/compare/batch/undo/redo into the existing Studio view; continue local-first persistence and separate hardware writes.
- `host/host-engine.mjs`: require verified `36AE:246F` event identity, validate/freeze permission policy, reject unknown permission fields, require HTTP(S) origins and absolute local Windows executable paths, and require an explicit dispatcher for active mode.
- `host/rawinput.ps1`: emit VID, PID, and verification marker only after the Raw Input device path matches `VID_36AE&PID_246F`.
- `host/studio-host.mjs`: importable self-test entry while preserving normal direct CLI operation.
- `tests/studio-operations.mjs`, `tests/host-security.mjs`: new adversarial public-interface regressions.
- `tests/host-engine.mjs`, `tests/host-cli.mjs`: updated for verified event identity and process-free CLI self-test.
- `tests/browser-session.cjs` plus eight browser test launch calls: retain normal Puppeteer launch, with an optional DevTools connection mode for restricted environments.

Existing macro timeline, typed action builder, RGB preview, transactional import/reset, readback and rollback modules were reviewed and retained. No unverified firmware capability was added.

## TDD evidence

1. Known Android/k6_n1 response was red:

```text
Error: USB-Kurzantwort: Geraetekonfiguration unvollstaendig
at Keyboard.getConfig (js/protocol.js:52:47)
```

After the minimal core-length fix:

```text
PASS: 36AE:246F response acceptance and configuration decoding
PASS: truncated and wrong replies rejected; normal HID simulator remains compatible
ANDROID_EXIT=0 PROTOCOL_EXIT=0
```

2. Studio operations were red because the exports did not exist:

```text
SyntaxError: ... does not provide an export named 'StudioProjectHistory'
```

After implementation:

```text
PASS: immutable profile duplicate/compare/batch operations and bounded undo/redo
PASS: project schema v2, validation, migration and persistence
```

3. Host hardening was red because target verification and policy validation did not exist. After implementation:

```text
PASS: verified VID/PID events, immutable permissions, absolute allowlists and dry-run gate
PASS: per-device key routing, debounce, host action allowlists and dry-run safety
HOST CONFIG VALID - dry-run - profile 0
PASS: host config verification and execute permission gate
```

## Full Node test output

```text
PASS action-model.mjs
PASS android-probe.mjs
PASS backup-history.mjs
PASS backup-restore.mjs
PASS capture-draft.mjs
PASS config-guard.mjs
PASS draft.mjs
PASS draft-transfer.mjs
PASS file-backup.mjs
PASS host-cli.mjs
PASS host-engine.mjs
PASS host-security.mjs
PASS import-transaction.mjs
PASS light-protocol.mjs
PASS macro-advanced.mjs
PASS macro-editor.mjs
PASS macro-hold-overlap.mjs
PASS macro-pointer-boundary.mjs
ROUNDTRIP_OK 512
ROUNDTRIP_OK 514
ROUNDTRIP_OK 768
ROUNDTRIP_OK 1008
PASS macro-save.mjs
PASS macro-speed-regression.mjs
PASS macro-templates.mjs
PASS macro-timing.mjs
PASS macro-validation.mjs
PASS new-settings.mjs
PASS offline-cache.mjs
PASS protocol-strict.mjs
PASS reset-backup.mjs
PASS rgb-scenes.mjs
PASS studio-operations.mjs
PASS studio-project.mjs
PASS transfer-rollback.mjs
===== NODE SUMMARY total=32 failed=0 =====
```

Command shape: every `tests/*.mjs` file, sorted, executed separately with its own exit code.

## Windows host self-tests

These self-tests compile declarations only and exit before capture/input execution.

```text
PASS: Windows Raw Input declarations compiled; no device capture or automation started
EXIT=0
PASS: Windows SendInput declarations compiled; no key was sent
EXIT=0
```

Real Raw Input mapping and real `SendInput` remain intentionally unexecuted.

## Browser E2E

Initial run of all eight tests:

```text
backup-ui-browser.cjs EXIT=1
browser-ui.cjs EXIT=1
macro-browser.cjs EXIT=1
macro-editor-browser.cjs EXIT=1
macro-speed-browser.cjs EXIT=1
preparation-browser.cjs EXIT=1
preparation-offline-browser.cjs EXIT=1
studio-browser.cjs EXIT=1
FAIL: spawn EPERM
===== BROWSER SUMMARY total=8 failed=8 =====
```

A second adapter-based attempt started Chrome directly, but no DevTools endpoint became available:

```text
DevTools endpoint unavailable
FullyQualifiedErrorId : DevTools endpoint unavailable
```

All browser test files pass `node --check`. This is `BLOCKED_TOOLING`, not a browser PASS and not a product-failure diagnosis.

## Android build and APK verification

The first build attempt exposed a stale global `JAVA_HOME` (`jdk-17.0.19.10-hotspot`). The verified runtime is `jdk-17.0.21.9-hotspot`. A second attempt against the global Gradle cache failed because the sandbox denied creation of `native-platform.dll.lock`. Existing offline caches were copied into ignored `android/.gradle/isolated-home`; no network access was used.

Successful raw summary:

```text
Gradle 8.13
Kotlin: 2.0.21
Launcher JVM: 17.0.21 (Eclipse Adoptium 17.0.21+9)
Daemon JVM: C:\Program Files\Eclipse Adoptium\jdk-17.0.21.9-hotspot
> Task :app:copyWebAssets
> Task :app:assembleDebug
BUILD SUCCESSFUL in 16s
36 actionable tasks: 4 executed, 32 up-to-date
```

Non-blocking environment warning:

```text
Unable to initialize metrics, ensure C:\Users\Game\.android is writable
```

APK:

```text
Path: android/app/build/outputs/apk/debug/app-debug.apk
Bytes: 6053352
SHA-256: a2b9db63724f2a45f2d0fb97d9dad993921e15c511d5100518742a33ac7c0cb4
Package: com.riderdeck.macropad.usbfix
versionCode: 4
versionName: 1.3.0-beta.1
minSdk: 26
targetSdk: 34
Embedded source assets: 230
Missing assets: 0
Hash mismatches: 0
```

Signature:

```text
Verifies
Verified using v2 scheme: true
Number of signers: 1
Signer: C=US, O=Android, CN=Android Debug
Certificate SHA-256: 8c707d3dda3a83eae51144bf1986480ed0ea3d005cd5550346426f38f36f06bc
SIGN_EXIT=0
```

This is a local debug APK. It is not a release artifact and was not installed.

## Static checks

```text
git diff --check: exit 0
JavaScript/ESM syntax failures: 0
offline-cache.mjs: PASS (all declared app dependencies atomically precached)
```

## Remaining gates

- `BLOCKED_TOOLING`: eight Chromium E2E tests require an environment that permits Chrome/Puppeteer process startup or exposes a DevTools endpoint.
- `BLOCKED_HARDWARE`: real USB readback, physical button-to-HID mapping, LED status/order/type, actual macro execution, firmware storage boundaries, and interrupted-write restore.
- `BLOCKED_HARDWARE`: real Windows Raw Input identity/mapping and any active host-input execution.
- `BLOCKED_PROVENANCE`: no safe local source commit while pre-existing dirty/untracked work remains interleaved.
- Release remains prohibited until exact committed source, browser regression, and physical acceptance are available plus explicit publication approval.
