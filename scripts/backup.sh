#!/usr/bin/env bash
# Nightly encrypted database backup, keeping 30 days. Run from cron on the server.
# Needs DB_HOST, DB_NAME, DB_USER, DB_PASSWORD, BACKUP_PASSPHRASE (and optionally BACKUP_DIR).
set -euo pipefail
: "${BACKUP_PASSPHRASE:?Set BACKUP_PASSPHRASE}"
dir="${BACKUP_DIR:-$HOME/backups}"
mkdir -p "$dir" && chmod 700 "$dir"
file="$dir/clinic-$(date +%F).sql.gz.enc"
MYSQL_PWD="$DB_PASSWORD" mysqldump --single-transaction --no-tablespaces -h "${DB_HOST:-localhost}" -u "$DB_USER" "$DB_NAME" \
  | gzip | openssl enc -aes-256-cbc -pbkdf2 -salt -pass env:BACKUP_PASSPHRASE -out "$file.part"
mv "$file.part" "$file"
find "$dir" -name 'clinic-*.sql.gz.enc' -mtime +30 -delete
# Restore: openssl enc -d -aes-256-cbc -pbkdf2 -pass env:BACKUP_PASSPHRASE -in FILE | gunzip | mysql -u USER -p DATABASE
