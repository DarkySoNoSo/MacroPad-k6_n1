# Autonomous MacroPad Studio completion task

Work inside C:\Users\Game\macropad-fix on develop/macropad-studio-2. User authorizes independent implementation and local tests. Preserve all existing uncommitted and untracked work. Never git reset/clean, overwrite unrelated changes, delete user data, change credentials, flash firmware, write to real HID, install on phone, or publish GitHub releases. Do not run host input execution; use dry-run simulation.

Read AGENTS.md and docs/*.md first. Implement the remaining software scope from docs/BACKLOG.md and architecture:
1. Verify/fix P0 protocol validation, strict macro encoding, import and reset safety with adversarial tests.
2. Finish full Studio UX (profile duplicate/compare/batch operations/undo-redo, action builder, macro timeline, RGB previews) using existing modules and current UI; do not invent firmware capabilities.
3. Review and harden Windows host input path, permission gates, dry-run and real-device identification. Host features should be explicitly optional.
4. Expand tests to cover new functionality and failure modes, run all Node tests and browser E2E, fix failures. Build Android APK with JDK17 and existing Gradle offline; verify embedded assets and signature.
5. Maintain docs/BACKLOG.md with measured status, docs/TEST_MATRIX.md with exact tests and unresolved hardware-only gates. Produce docs/IMPLEMENTATION_REPORT.md with changed files, raw test outputs, build SHA256, limitations.

One verifiable change at a time, red test then minimal fix, no speculative causes. You may create local commits only after preserving initial dirty-tree state and without including unrelated existing modifications; otherwise leave dirty tree and document. If a step cannot be validated without real hardware, mark BLOCKED_HARDWARE and continue with independent software tasks. Do not claim final hardware acceptance or publish. Finish only when all locally testable software items are done and documented. If external tooling fails, record exact stderr and do not conceal.
