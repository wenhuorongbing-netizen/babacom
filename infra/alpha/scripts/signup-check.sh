#!/usr/bin/env bash
# 注册突增检查：数最近 1 小时和 24 小时新建的本服账号，超过阈值就打印 WARN 并以 1 退出，
# 供 systemd 单元标红或以后的告警（P08）读取。只读：用 pg 容器内的本地 socket 连接，
# 不需要管理员令牌或任何新密钥；输出里只有数字。
# 用法：signup-check.sh [--dry-run] [-h|--help]
# 环境变量：SIGNUP_WARN_PER_HOUR（默认 10）、SIGNUP_WARN_PER_DAY（默认 40）、
# ALPHA_APP_DIR、ALPHA_ENV_FILE（默认值同 ops/backup.sh）。

set -uo pipefail

APP_DIR=${ALPHA_APP_DIR:-/opt/babacom-alpha/app}
ENV_FILE=${ALPHA_ENV_FILE:-/opt/babacom-alpha/alpha.env}
WARN_HOUR=${SIGNUP_WARN_PER_HOUR:-10}
WARN_DAY=${SIGNUP_WARN_PER_DAY:-40}

case "${1:-}" in
-h | --help)
    sed -n '2,7p' "$0"
    exit 0
    ;;
--dry-run)
    echo "dry-run: would count accounts created in the last 1h and 24h (read-only query, no changes)."
    echo "dry-run: warn above ${WARN_HOUR}/hour or ${WARN_DAY}/24h; exit 1 on warn."
    exit 0
    ;;
"") ;;
*)
    echo "unknown argument: $1" >&2
    exit 2
    ;;
esac

# is_guest = 0 排除访客；已停用的账号仍计入（垃圾账号被停用后也是一次突增的证据）。
sql="SELECT count(*) FILTER (WHERE creation_ts > extract(epoch FROM now()) - 3600),
            count(*) FILTER (WHERE creation_ts > extract(epoch FROM now()) - 86400)
     FROM users WHERE is_guest = 0;"

out=$(docker compose -f "$APP_DIR/compose.yaml" --env-file "$ENV_FILE" exec -T \
    -e PGOPTIONS='-c default_transaction_read_only=on' postgres \
    psql -U synapse -d synapse -At -F ' ' -c "$sql")
read -r per_hour per_day <<<"$out"
case "$per_hour$per_day" in
*[!0-9]* | "")
    echo "ERROR: unexpected query result" >&2
    exit 2
    ;;
esac

echo "signups: last 1h=$per_hour (warn >$WARN_HOUR), last 24h=$per_day (warn >$WARN_DAY)"
if [ "$per_hour" -gt "$WARN_HOUR" ] || [ "$per_day" -gt "$WARN_DAY" ]; then
    echo "WARN: signup spike. See README section 'Abuse: find and remove spam accounts'."
    exit 1
fi
