#!/usr/bin/env bash
#
# Restore a backup .sql file into a target database.
#
# Usage:
#   ./scripts/restore.sh <backup-file.sql> <target-database-url>
#
# Example:
#   ./scripts/restore.sh backups/backup-20261015-120000.sql \
#     "postgresql://user@localhost:5432/tiles_erp_restore_test"
#
# ⚠️  This DROPS and recreates every table in the target DB.
#     The script refuses to run against a Neon URL unless you
#     type the confirmation phrase explicitly.

set -euo pipefail

if [ $# -ne 2 ]; then
  echo "Usage: $0 <backup-file.sql> <target-database-url>" >&2
  exit 1
fi

BACKUP="$1"
TARGET="$2"

if [ ! -f "$BACKUP" ]; then
  echo "✗ Backup file not found: $BACKUP" >&2
  exit 1
fi

BACKUP_SIZE=$(wc -c < "$BACKUP" | tr -d ' ')
if [ "$BACKUP_SIZE" -lt 50000 ]; then
  echo "✗ Backup file looks too small ($BACKUP_SIZE bytes). Refusing to restore." >&2
  exit 1
fi

# Safety: extra confirmation for remote databases
if echo "$TARGET" | grep -q "neon.tech"; then
  echo "⚠️  You are about to restore into a NEON database:"
  echo "    $TARGET"
  echo ""
  echo "This will DROP AND RECREATE every table."
  read -r -p "Type 'yes-really-restore' to continue: " CONFIRM
  if [ "$CONFIRM" != "yes-really-restore" ]; then
    echo "Aborted."
    exit 1
  fi
fi

echo "── Restoring $BACKUP into target ──"

psql "$TARGET" \
  -v ON_ERROR_STOP=1 \
  --quiet \
  --single-transaction \
  --file="$BACKUP"

echo ""
echo "── Done. Verify with: ──"
echo "    psql \"$TARGET\" -P pager=off -c \"SELECT 'users', COUNT(*) FROM users;\""
