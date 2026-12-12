# Release gates

1. Record exact source commit and working-tree state.
2. Run full Node, browser, offline, Android and security regression tests.
3. Build from pinned JDK 17, Gradle and Android SDK.
4. Verify APK package/version, signer, SHA-256, embedded asset hashes.
5. Obtain physical hardware acceptance for device-facing changes.
6. Document source provenance, limitations and results.
7. Publish only after explicit release approval. Never overwrite an earlier release.
