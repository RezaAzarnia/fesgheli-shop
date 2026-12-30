# Backup and disaster recovery

The **development** backup exists and is tested. The **production** plan uses the same tool; its server does not exist yet (Phase 7).

## 1. Development, today

| Topic | How | Tested |
|---|---|---|
| Encryption | `backup.cmd` lets `pg_dump` write straight into age ([ADR 0009](adr/0009-encrypted-backups.md)). No readable dump touches the disk | Yes |
| Key | Private half: Windows profile (`%LOCALAPPDATA%\Fesgheli`), encrypted for this Windows user. Backups: `D:\fesgheli-dev\backups`, on the same physical disk. Never in Git, settings or logs | Yes |
| Pictures of the goods | Every backup is a pair: `<name>.dump.age` and, made right after it, `<name>.media.age` with the folder `D:\fesgheli-dev\media`. A foreign file in that folder is named and stops the backup. Without its pair a database can still be restored; the pictures then stay as they are, with a warning | Yes, also in CI: byte for byte |
| Integrity | A signed description beside each file: checksum, size, time, rows of every table. Read back after writing | Damaged, changed and foreign files are refused |
| Restore check | `restore.cmd` restores into a separate database and compares the rows of every table | Yes, also in CI: constraints, triggers, owners, rights |
| Restore of the pictures | Into `media_restore_check`. With `-IntoDev` it takes the place of `media`; the folder used before is kept as `media_before_*`. Without a backup of the pictures beside the file `-IntoDev` refuses, unless `-WithoutPictures` is added. A replacement that stopped half-way is noticed, and the restored pictures are not thrown away | Yes |
| Access | Folders of key and backups: this Windows user and the system | Yes |
| Retention | Nothing is deleted by itself. `backup.cmd -Prune` keeps the newest 14 **whole** ones, database and pictures together, and everything newer; `safety-*` copies stay. A plain `restore` takes the newest whole one and says so if a newer half exists | Yes |
| Another place | `backup.cmd -CopyTo X:\backups` copies and reads back. No service outside is used | Yes, with a folder |

### The key: do this once

`X:` stands for a USB disk. **On this PC C:, D: and E: are parts of one physical disk**: a copy on E: is lost together with everything else.

1. `backup-key.cmd -File X:\fesgheli-backup-key.txt` writes a copy to a USB disk. It is readable: keep it in a safe place, best twice. It also holds `DATA_ENCRYPTION_KEY`, without which staff who turned the second factor on could not use it after a recovery.
2. `restore.cmd -KeyFile X:\fesgheli-backup-key.txt` proves that the copy works.
3. Backups go to **another** disk. Both commands refuse a place where they find the other one, in the folder or the first levels of the disk.

Every backup and `health.cmd` check that the key on this PC still fits. If it is missing, `-Prune` removes nothing. `setup.cmd -KeyFile X:\fesgheli-backup-key.txt` brings it back. An unreadable old key file is kept as `key-unusable-*`.
A damaged copy is refused without showing any of it. A PC that already uses another key refuses the copy and says so. A copy whose signing part was changed but still looks right is only found by restoring an older backup: step 2 does that.

**If this PC or Windows profile is lost and no copy exists, no backup can ever be opened.** On a new PC: install as in [LOCAL_DEVELOPMENT.md](LOCAL_DEVELOPMENT.md), but run `setup.cmd -KeyFile <copy>`; then `restore.cmd -File <file> -KeyFile <copy> -IntoDev`.
`-IntoDev` then also puts the right `DATA_ENCRYPTION_KEY` into the settings.
Changing the key: move **both** `key.dpapi` and `config\backup.env` away, run `setup`, and copy the new key. Keep the old copy as long as old backups are kept.
Files from before the encryption (`dev-*.dump` with `.sha256`) can still be restored with `-Unsigned`: nothing proves who made them. They hold no real customer data.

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

**No data goes to a cloud or outside service without the owner's approval.**

### Required before production (D-22)

- [ ] The owner chose the second place, and it cannot delete or change what was written
- [ ] The private key is **not** on the server, and two offline copies were tested with a restore
- [ ] Backup runs by schedule, and a missing one raises an alarm
- [ ] A full recovery was rehearsed and timed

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
