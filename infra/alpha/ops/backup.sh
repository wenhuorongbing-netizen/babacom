#!/usr/bin/env bash
# 每日备份（babacom-alpha-backup.timer 调用）：数据库、Synapse 数据（媒体）和密钥。
# 结果在 ${ALPHA_BACKUP_DIR}/<UTC 时间>/，带 SHA256SUMS，保留 ALPHA_BACKUP_KEEP_DAYS 天。
# 恢复步骤见 README.md。
set -euo pipefail
umask 077

APP_DIR=${ALPHA_APP_DIR:-/opt/babacom-alpha/app}
ENV_FILE=${ALPHA_ENV_FILE:-/opt/babacom-alpha/alpha.env}
OUT_ROOT=${ALPHA_BACKUP_DIR:-/var/backups/babacom-alpha}
KEEP_DAYS=${ALPHA_BACKUP_KEEP_DAYS:-7}

set -a
# shellcheck disable=SC1090
. "$ENV_FILE"
set +a
: "${ALPHA_DATA_DIR:?}" "${ALPHA_SECRETS_DIR:?}"

stamp=$(date -u +%Y%m%dT%H%M%SZ)
work="$OUT_ROOT/.partial-$stamp"
install -d -m 700 "$OUT_ROOT" "$work"
trap 'rm -rf "$work"' ERR

docker compose -f "$APP_DIR/compose.yaml" --env-file "$ENV_FILE" exec -T postgres \
    pg_dump -U synapse -d synapse --format=custom > "$work/synapse.pgdump"
tar -C "$ALPHA_DATA_DIR" -cf "$work/synapse-data.tar" synapse
tar -C "$(dirname "$ALPHA_SECRETS_DIR")" -cf "$work/secrets.tar" "$(basename "$ALPHA_SECRETS_DIR")"
(cd "$work" && sha256sum synapse.pgdump synapse-data.tar secrets.tar > SHA256SUMS)

mv "$work" "$OUT_ROOT/$stamp"
find "$OUT_ROOT" -mindepth 1 -maxdepth 1 -type d -name '20*' -mtime +"$KEEP_DAYS" -exec rm -rf {} +
echo "backup $OUT_ROOT/$stamp $(du -sh "$OUT_ROOT/$stamp" | cut -f1)"
