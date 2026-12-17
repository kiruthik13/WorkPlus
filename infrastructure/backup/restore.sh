#!/usr/bin/env bash
set -euo pipefail

# WorkPulse Isolated Restore Verification Script
# Test ONLY in an isolated staging/recovery environment; NEVER overwrite a live database.

: "${BACKUP_FILE:?Set BACKUP_FILE (.tar.enc)}"
: "${SHA256_FILE:?Set SHA256_FILE (.sha256)}"
: "${BACKUP_PASSPHRASE_FILE:?Set BACKUP_PASSPHRASE_FILE}"
: "${TARGET_POSTGRES_URI:?Set TARGET_POSTGRES_URI (isolated target DB)}"
: "${TARGET_STORAGE_PATH:?Set TARGET_STORAGE_PATH}"

sha256sum -c "$SHA256_FILE"

WORK_DIR="$(mktemp -d)"
trap 'rm -rf "$WORK_DIR"' EXIT

openssl enc -d -aes-256-cbc -pbkdf2 -in "$BACKUP_FILE" -pass "file:${BACKUP_PASSPHRASE_FILE}" | tar -xf - -C "$WORK_DIR"

pg_restore --clean --if-exists --no-owner --no-privileges -d "$TARGET_POSTGRES_URI" "${WORK_DIR}/workpulse_db.dump"
mkdir -p "$TARGET_STORAGE_PATH"
tar -xzf "${WORK_DIR}/workpulse_storage.tar.gz" -C "$TARGET_STORAGE_PATH"

echo "Isolated restore completed and checksum verified."
