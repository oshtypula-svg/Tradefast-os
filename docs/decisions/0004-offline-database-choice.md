# 0004: Offline database choice

- Status: Proposed. Decide during Phase 07 planning.
- Date: 2026-12-01

docs/OFFLINE_SYNC.md requires an encrypted local SQLite database. Candidates:

| Option                    | Version  | Notes to verify                                                                                      |
| ------------------------- | -------- | ---------------------------------------------------------------------------------------------------- |
| expo-sqlite               | ~58.0.18 | Part of Expo SDK; SQLCipher encryption support and its config plugin need to be confirmed on SDK 58. |
| @op-engineering/op-sqlite | 19.0.6   | Fast JSI driver with SQLCipher option; needs a dev client (no Expo Go).                              |

Nothing is installed in Phase 00. The choice will be made with a small spike
that measures encryption setup, key storage, and query speed on both platforms.
