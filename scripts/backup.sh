#!/usr/bin/env bash
#
# Take a timestamped backup of the production database.
#
# Usage:
#   ./scripts/backup.sh                    # writes to ./backups/
#   ./scripts/backup.sh /path/to/folder    # writes to a custom folder
#
# Resolution order for the connection string:
#   1. $DATABASE_URL if set
#   2. /tmp/neon-direct.txt (dev convenience — not for CI)
#   3. Error

set -euo pipefail

# ── Resolve connection string ─────────────────────────
if [ -n "${DATABASE_URL:-}" ]; then
  CONN="$DATABASE_URL"
elif [ -f /tmp/neon-direct.txt ]; then
  CONN=$(cat /tmp/neon-direct.txt)
else
  echo "✗ No DATABASE_URL set and /tmp/neon-direct.txt not found." >&2
  echo "  Set DATABASE_URL or save the Neon connection string to /tmp/neon-direct.txt" >&2
  exit 1
fi

# ── Resolve output folder ─────────────────────────────
OUT_DIR="${1:-backups}"
mkdir -p "$OUT_DIR"

TIMESTAMP=$(date +%Y%m%d-%H%M%S)
OUT="$OUT_DIR/backup-$TIMESTAMP.sql"

echo "── Backing up to $OUT ──"

pg_dump "$CONN" \
  --no-owner \
  --no-privileges \
  --clean \
  --if-exists \
  --format=plain \
  --file="$OUT"

SIZE=$(wc -c < "$OUT" | tr -d ' ')
LINES=$(wc -l < "$OUT" | tr -d ' ')

# ── Sanity check: fail if the dump is suspiciously small ──
if [ "$SIZE" -lt 50000 ]; then
  echo "✗ Dump is suspiciously small ($SIZE bytes). Something is wrong." >&2
  exit 1
fi

echo ""
echo "── Done ──"
echo "  file:  $OUT"
echo "  size:  $SIZE bytes"
echo "  lines: $LINES"
echo ""
echo "  Restore with:  ./scripts/restore.sh $OUT <target-database-url>"
