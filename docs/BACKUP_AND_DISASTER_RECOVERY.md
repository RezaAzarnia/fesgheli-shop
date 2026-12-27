# Backup and disaster recovery

Two different things: the **development** backup exists and is tested. The **production** plan below is a proposal; nothing of it is built, because there is no server yet (Phase 7).

## 1. Development, today

`backup.cmd` writes a dump with a read-only role and a SHA-256 beside it; nothing is deleted unless `-Prune` is given, which keeps the newest 14. Before `restore -IntoDev` a `safety-*` copy is written, which is never pruned. The self-test works in an environment of its own and cannot reach these files. `restore.cmd` restores into a separate database.
Measured on 2026-12-26 with an almost empty database: backup and restore take a few seconds each. Restored tables, constraints, indexes, triggers and rights were identical; a damaged file was refused.
It lies **on the same disk and is not encrypted**. It protects against mistakes, not against loss of the PC. It holds no real customer data.

## 2. Production targets (proposal, needs the owner's approval)

| Target | Value | Meaning |
|---|---|---|
| Data loss accepted (RPO) | 15 minutes | Write-ahead log is archived continuously |
| Time to be back (RTO) | 4 hours | New server, restore, checks, switch of the address |

## 3. Production plan

| Topic | Rule |
|---|---|
| 3-2-1 | Live data, a copy on another disk of the host, a copy at **another provider** |
| Frequency | Continuous log archive, full backup nightly, uploaded images nightly |
| Kept | 7 daily, 5 weekly, 12 monthly. Longer only if tax law requires it |
| Encryption | Before leaving the server, with a public key. The private key is **not** on the server: the owner keeps two offline copies. Without it a backup is worthless |
| Protection from ransomware | The server may add backups at the second provider, not delete them |
| Integrity | Checksum at once; automatic restore into a scratch database every week, compared by row counts |
| Rehearsal | Full recovery by hand before launch and every quarter, timed against the targets |
| Alarm | No successful backup for 26 hours, or a failed weekly restore |
| Contains | Personal data: the same access rules as the live database; expires with its age limit |
| Not in it | Provider keys and passwords. They are kept separately in the owner's password manager |
| Redis | Not backed up. Losing it signs nobody out; running codes and limits start again |

**No data goes to a cloud or outside service without the owner's approval.** Tool, second provider and place of the key are decision D-22.

## 4. Recovery steps

1. **Decide**: name who leads. Stop writes (maintenance page) if data may be damaged.
2. **Preserve**: copy the damaged state and logs before changing anything.
3. **Restore**: new server from the repository, secrets from the password manager, newest good backup, then the log up to the chosen moment.
4. **Check**: `health`, row counts, last orders, stock never negative.
5. **Reconcile**: compare payments since that moment with the gateway report; an order paid but missing is entered by hand.
6. **Open**, tell affected customers if needed, and write down cause, loss and duration.

| Event | First action |
|---|---|
| Wrong deletion by a person | Restore to a scratch database, copy the rows back |
| Bad release | Previous image. Migrations are only additive for one release, so the old code still runs |
| Server lost | Steps 3 to 6 |
| Break-in | Cut access, new keys and passwords, end all sessions, restore from before the break-in |
