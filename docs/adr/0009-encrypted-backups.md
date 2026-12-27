# 0009: Backups encrypted with age, private key kept elsewhere
Accepted with the owner's order to close D-22, 2026-12-26. The place outside this PC is still open.

**Decision.** `pg_dump` writes straight into [age](https://github.com/FiloSottile/age) 1.4.0, so no readable dump touches a disk. The computer that makes backups needs only the public key. A signed description (HMAC) with checksum and row counts lies beside each file. One tool for Windows, CI and later the server: `infra/backup/backup.mjs`.
**Why age.** One audited format, one small program for Windows and Linux, keys that are one line long, and a key pair that also resists quantum computers. PostgreSQL has no encrypted dump format; own cryptography was never an option; GnuPG brings a key ring and an agent that can fail during a recovery.
**Cost.** Without the private key every backup is worthless. The owner must keep a copy outside the PC.
