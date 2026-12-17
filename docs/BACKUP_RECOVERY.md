# WorkPulse Backup & Disaster Recovery Plan

## 1. Objectives & Proposed Schedule (Requires IT Approval)
- **RPO Target:** <= 24 hours (daily encrypted full dump) or <= 1 hour with WAL archiving.
- **RTO Target:** <= 2 hours on replacement internal host.
- **Retention:** 7 daily, 4 weekly, 3 monthly encrypted bundles stored off-host on restricted company backup storage.

## 2. Scripts & Verification
- **Backup:** [backup.sh](file:///c:/Users/Kathik/Downloads/WorkPulse/infrastructure/backup/backup.sh) exports `pg_dump --format=custom`, archives `storage_data`, encrypts via AES-256-CBC (`PBKDF2`), and writes a `.sha256` checksum.
- **Isolated Restore:** [restore.sh](file:///c:/Users/Kathik/Downloads/WorkPulse/infrastructure/backup/restore.sh) verifies `.sha256`, decrypts, and restores into an isolated recovery database & storage directory (never overwriting live production).
