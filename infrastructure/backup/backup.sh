#!/usr/bin/env bash
set -euo pipefail

# WorkPulse Encrypted Backup Script (PostgreSQL + Private Attachment Storage)
# Never run automatically on company hosts without IT approval.

: "${BACKUP_DIR:?Set BACKUP_DIR}"
: "${POSTGRES_ADMIN_URI:?Set POSTGRES_ADMIN_URI}"
: "${STORAGE_VOLUME_PATH:?Set STORAGE_VOLUME_PATH}"
: "${BACKUP_PASSPHRASE_FILE:?Set BACKUP_PASSPHRASE_FILE}"

STAMP="$(date -u +%Y%m%dT%H%M%SZ)"
TARGET_DIR="${BACKUP_DIR}/${STAMP}"
mkdir -p "$TARGET_DIR"

echo "Dumping PostgreSQL database (custom format)..."
pg_dump "$POSTGRES_ADMIN_URI" --format=custom --no-owner --no-privileges -f "${TARGET_DIR}/workpulse_db.dump"

echo "Archiving private storage volume..."
tar -czf "${TARGET_DIR}/workpulse_storage.tar.gz" -C "$STORAGE_VOLUME_PATH" .

echo "Encrypting backup bundle at rest (AES-256)..."
tar -cf - -C "$TARGET_DIR" workpulse_db.dump workpulse_storage.tar.gz | \
  openssl enc -aes-256-cbc -pbkdf2 -salt -pass "file:${BACKUP_PASSPHRASE_FILE}" \
  -out "${BACKUP_DIR}/workpulse_backup_${STAMP}.tar.enc"

sha256sum "${BACKUP_DIR}/workpulse_backup_${STAMP}.tar.enc" > "${BACKUP_DIR}/workpulse_backup_${STAMP}.sha256"
rm -rf "$TARGET_DIR"

echo "Backup complete: ${BACKUP_DIR}/workpulse_backup_${STAMP}.tar.enc"
