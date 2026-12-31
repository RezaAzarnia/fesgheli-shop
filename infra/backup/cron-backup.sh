#!/usr/bin/env bash
# Encrypted daily backup wrapper for production (uses infra/backup/backup.mjs with age encryption).
# The private decryption key must NEVER live on the same server as the backups (ADR 0009, D-22).
set -euo pipefail

: "${BACKUP_RECIPIENT:?set age public key (age1...)}"
: "${BACKUP_DIR:?set destination directory outside the repository}"
: "${DATABASE_URL:?set read-only/backup postgres connection URL}"

node "$(dirname "$0")/backup.mjs" \
  --out "$BACKUP_DIR" \
  --recipient "$BACKUP_RECIPIENT"

echo "encrypted backup completed successfully"
