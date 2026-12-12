# MacroPad Studio – autonomous development contract

## Scope
Target only G-LRA k6_n1 USB 36AE:246F. Preserve the existing working tree and every user file. Work in isolated commits/branches after recording baseline. Never reset, clean, overwrite unrelated work, or silently change hardware assumptions.

## Iteration
1. Measure current state and reproduce one problem with a failing test.
2. Change the smallest relevant implementation.
3. Run the focused test, all Node tests, affected browser tests and Android build when applicable.
4. Record exact raw evidence, file changes, test results, residual risks and next action.
5. Stop at any unclassified error or potentially destructive hardware condition. Do not claim success from a simulator as hardware acceptance.

## Safety gates
Without explicit per-operation confirmation: do not flash firmware, reset real hardware, send unknown USB writes, install on Android, execute user-defined host actions, publish releases, change credentials or enable persistent unattended execution. The current user has authorized autonomous development and tests; these gates remain for destructive or externally consequential actions.

## Data integrity
Never fabricate missing USB response bytes. Reject malformed or truncated reports. Validate macro press/release pairing, types, capacity and delay bounds before encoding. Backup and verify before writes. A rollback attempt is not a hardware atomic transaction.

## Deliverables
Source, repeatable tests, documentation, local APK, traceable source commit and verification evidence. No release without matching source provenance and hardware acceptance.
