# Test matrix

| Area | Test evidence | Hardware status |
|---|---|---|
| Strict HID framing and short reports | tests/protocol-strict.mjs | Pending |
| Macro capacity, pointer 0x0100, balanced keys, exact roundtrip | tests/macro-*.mjs | Pending |
| Backup/rollback on failed write | tests/transfer-rollback.mjs | Pending |
| Import/reset pre-backup | tests/import-transaction.mjs, tests/reset-backup.mjs | Pending |
| Action grammar, Studio project, macro editor | tests/action-model.mjs, tests/studio-project.mjs, tests/macro-editor.mjs | Not applicable |
| Host permission/dry-run | tests/host-engine.mjs, tests/host-cli.mjs | Real Windows input pending |
| Offline first startup | tests/offline-cache.mjs, tests/preparation-offline-browser.cjs | Android device pending |
| Android APK | Gradle assembleDebug, signer and embedded asset hashes | Real installation pending |

Any failing test blocks affected completion. Simulator PASS never means physical hardware PASS.

## Measured run - 2026-11-14

| Gate | Exact command/test set | Result | Residual gate |
|---|---|---|---|
| Node modules | every sorted `tests/*.mjs`, separate exit codes | PASS 32/32 | none locally |
| Protocol core | `android-probe.mjs`, `protocol-strict.mjs` | PASS | physical USB readback `BLOCKED_HARDWARE` |
| Macro codec/editor | all `macro-*.mjs`, `action-model.mjs`, `studio-operations.mjs` | PASS | real execution/capacity `BLOCKED_HARDWARE` |
| Import/reset/rollback | `import-transaction.mjs`, `reset-backup.mjs`, `transfer-rollback.mjs`, `backup-restore.mjs` | PASS | interrupted physical write `BLOCKED_HARDWARE` |
| Host policy | `host-engine.mjs`, `host-security.mjs`, `host-cli.mjs` | PASS | active host input deliberately not executed |
| Windows declarations | `rawinput.ps1 -SelfTest`, `send-input.ps1 -SelfTest` | PASS 2/2 | real Raw Input and SendInput `BLOCKED_HARDWARE` |
| Browser E2E | eight `tests/*.cjs` browser cases | `BLOCKED_TOOLING`: `spawn EPERM`; direct fallback had no DevTools endpoint | rerun in browser-capable environment |
| JS syntax/whitespace | `node --check` for `js/*.js`, `host/*.mjs`; `git diff --check` | PASS | none |
| Android build | Gradle 8.13 `:app:assembleDebug --offline --no-daemon`, JDK 17.0.21 | PASS | installation not authorized |
| APK assets | source SHA-256 vs every matching APK asset entry | PASS 230/230, missing 0, mismatch 0 | none locally |
| APK signature | build-tools 36.0.0 `apksigner verify --verbose --print-certs` | PASS, v2 debug signer | release signing not requested |

APK SHA-256: `a2b9db63724f2a45f2d0fb97d9dad993921e15c511d5100518742a33ac7c0cb4`.

A simulator PASS is not physical acceptance. Browser tests are not marked PASS. Full raw evidence and exact environment errors are in `IMPLEMENTATION_REPORT.md`.
