#!/usr/bin/env bash
# Fluxer 健康检查：每项打印一行 OK 或 WARN，某项失败也会继续查完。只写 STATUS_FILE 一个文件；输出里没有密钥、用户名和 IP。
# 退出码：0 全部正常；1 有 WARN（systemd 单元标红）；2 参数或阈值写错。
# 用法：check.sh [-h|--help]，用 root 执行。下面的大写变量都可以用同名环境变量覆盖。

set -uo pipefail
export LC_ALL=C

MIN_DISK_MB=${MIN_DISK_MB:-10240}
MIN_MEM_MB=${MIN_MEM_MB:-300}
MAX_BACKUP_HOURS=${MAX_BACKUP_HOURS:-26}
MAX_SIGNUPS_HOUR=${MAX_SIGNUPS_HOUR:-10}
MAX_SIGNUPS_DAY=${MAX_SIGNUPS_DAY:-40}
MIN_CERT_DAYS=${MIN_CERT_DAYS:-14}
CERT_FILE=${CERT_FILE:-/etc/letsencrypt/live/rtc.beidi.games/fullchain.pem}
DIR=${DIR:-/opt/fluxer-trial}
STATUS_FILE=${STATUS_FILE:-$DIR/easy/status.txt}

FLUXER=fluxer-trial-fluxer-1

case "${1:-}" in
-h | --help)
    sed -n '2,4p' "$0"
    exit 0
    ;;
"") ;;
*)
    echo "不认识的参数：$1" >&2
    exit 2
    ;;
esac

# 给 GitHub 上的 monitor 工作流和管理页看的结果。任何人都能读，所以只写 ok 或 bad 和时间，下面每行一个数：
# disk 硬盘剩多少 MB，backup 最新的 Fluxer 备份是什么时候，apps 小程序的房间和存档占多少 MB。读不到的不写。
# 查完且全部正常才写 ok，中途退出写 bad；写不了就删掉旧文件，免得旧的 ok 留着。
result=bad
facts=
fact() { ! is_number "$2" || facts+="$1 $2"$'\n'; }
publish() {
    local tmp="$STATUS_FILE.tmp"
    printf '%s %s\n%s' "$result" "$(date +%s)" "$facts" >"$tmp" && chmod 644 "$tmp" && mv -f "$tmp" "$STATUS_FILE" && return
    rm -f "$tmp" "$STATUS_FILE"
    echo "WARN 写不了 $STATUS_FILE"
}
trap publish EXIT

is_number() { [[ $1 =~ ^(0|[1-9][0-9]*)$ ]]; }
for name in MIN_DISK_MB MIN_MEM_MB MAX_BACKUP_HOURS MAX_SIGNUPS_HOUR MAX_SIGNUPS_DAY MIN_CERT_DAYS; do
    is_number "${!name}" || { echo "$name 必须是整数" >&2; exit 2; }
done

failed=0
ok() { echo "OK   $*"; }
warn() { echo "WARN $*"; failed=1; }
# 卡住的 docker 不能拖住后面的检查；docker exec 会读走标准输入，所以接 /dev/null。
dock() { timeout 30 docker "$@" </dev/null 2>/dev/null; }

# 1. 容器
state=$(dock inspect -f '{{.State.Status}} {{.State.Health.Status}}' "$FLUXER")
if [ "$state" = "running healthy" ]; then ok "Fluxer 容器正常"; else warn "Fluxer 容器不正常：${state:-查不到}"; fi
for name in coturn easy apps login; do
    # login 在没开 Discord 登录时什么都不做，停着也不要紧
    [ "$name" != login ] || grep -q '^FLUXER_SSO_ENABLED=true' "$DIR/login.env" 2>/dev/null || continue
    state=$(dock inspect -f '{{.State.Status}}' "fluxer-trial-$name-1")
    if [ "$state" = running ]; then ok "$name 容器在运行"
    else warn "$name 容器没有运行：${state:-查不到}"; fi
done

# 2. 网址：网站、接口、首尔的语音、小程序的中继、斯德哥尔摩的语音。一起查，全断了也不会拖过 systemd 的 5 分钟。
# 语音只看得出程序在不在，看不出 UDP 通不通。
out=$(
    for url in https://app.beidi.games/_health https://app.beidi.games/api/v1/_health https://app.beidi.games/livekit/ \
        https://app.beidi.games/easy/play/ https://voice-eu.beidi.games/; do
        printf '%s %s\n' "$url" "$(curl -s -o /dev/null -w '%{http_code}' --connect-timeout 5 --max-time 15 --retry 2 --retry-delay 5 --retry-all-errors "$url")" &
    done
    wait
)
n=0
while read -r url code; do
    n=$((n + 1))
    if [ "$code" = 200 ]; then ok "$url 返回 200"; else warn "$url 没有返回 200：${code:-无结果}"; fi
done < <(sort <<<"$out")
[ "$n" -eq 5 ] || warn "网址只查到 ${n} 个，应该是 5 个"

# 3. 硬盘
mb=$(df -Pm / | awk 'NR == 2 { print $4 }')
fact disk "$mb"
if ! is_number "$mb"; then warn "读不到硬盘剩余空间"
elif [ "$mb" -lt "$MIN_DISK_MB" ]; then warn "硬盘只剩 ${mb} MB，低于 ${MIN_DISK_MB} MB"
else ok "硬盘剩余 ${mb} MB"; fi

# 4. 内存
mb=$(free -m | awk '$1 == "Mem:" { print $7 }')
if ! is_number "$mb"; then warn "读不到可用内存"
elif [ "$mb" -lt "$MIN_MEM_MB" ]; then warn "可用内存只剩 ${mb} MB，低于 ${MIN_MEM_MB} MB"
else ok "可用内存 ${mb} MB"; fi

# 5. 备份
fresh() { # 谁的备份、修改时间、字节数
    if ! is_number "$2" || ! is_number "$3"; then warn "找不到$1备份"; return; fi
    local hours=$((($(date +%s) - $2) / 3600))
    if [ "$3" -eq 0 ]; then warn "最新的$1备份是空文件"
    elif [ "$hours" -ge "$MAX_BACKUP_HOURS" ]; then warn "最新的$1备份是 ${hours} 小时前的，超过 ${MAX_BACKUP_HOURS} 小时"
    else ok "最新的$1备份是 ${hours} 小时前的，$(($3 / 1024)) KB"; fi
}
# 没写完的文件以 .partial 结尾，不会被算进来
# shellcheck disable=SC2016 # 变量在容器里展开
out=$(dock exec "$FLUXER" sh -c 'f=$(ls -t /var/lib/fluxer/backups/*.zst | head -n 1); [ -n "$f" ] && stat -c "%Y %s" "$f"')
read -r mtime size <<<"$out"
fact backup "$mtime"
fresh " Fluxer " "$mtime" "$size"
if [ -d "$DIR/apps-data/rooms" ]; then # 小程序的中继跑过才有东西可备份
    read -r mtime size <<<"$(stat -c '%Y %s' "$(ls -t "$DIR"/apps-backups/apps-*.tar.gz 2>/dev/null | head -n 1)" 2>/dev/null)"
    fresh "小程序" "$mtime" "$size"
    fact apps "$(du -sm "$DIR/apps-data" 2>/dev/null | cut -f1)"
fi
# 异地备份失败时，本机备份照样是新的，所以要单独看。没装这个定时器也算不正常。
if ! systemctl is-active -q fluxer-backup-offsite.timer; then warn "异地备份的定时器没有在运行"
elif systemctl is-failed -q fluxer-backup-offsite.service; then warn "上一次异地备份失败，原因看 journalctl -u fluxer-backup-offsite"
else ok "上一次异地备份没有失败"; fi

# 6. 注册：账号 ID 自带创建时间，毫秒 = (id >> 22) + 1420070400000（Fluxer 源码的 FLUXER_EPOCH）。
# 有任何一行 ID 认不出来就报 WARN，免得升级后格式变了还显示 0。
sql=$(cat <<'SQL'
WITH ids AS (
  SELECT substring(partition_key from '^[{]"__fluxer_type":"bigint","value":"([0-9]+)"[}]$')::bigint AS id,
         row_data->>'bot' IS DISTINCT FROM 'true' AND row_data->>'system' IS DISTINCT FROM 'true' AS human
  FROM fluxer_kv WHERE table_name = 'users'
), users AS (
  SELECT id, human, to_timestamp(((id >> 22) + 1420070400000) / 1000.0) AS created FROM ids
)
SELECT count(*), count(*) FILTER (WHERE id IS NULL),
       count(*) FILTER (WHERE human AND created > now() - interval '1 hour'),
       count(*) FILTER (WHERE human AND created > now() - interval '24 hours')
FROM users
SQL
)
out=$(dock exec -e PGOPTIONS='-c default_transaction_read_only=on' "$FLUXER" fluxerd psql -- -X -At -F ' ' -c "$sql")
read -r total unknown hour day <<<"$out"
if ! is_number "$total" || ! is_number "$unknown" || ! is_number "$hour" || ! is_number "$day"; then warn "查不到注册数量"
elif [ "$total" -eq 0 ] || [ "$unknown" -gt 0 ]; then warn "注册数量不可信：共 ${total} 个账号，${unknown} 个 ID 认不出来"
elif [ "$hour" -gt "$MAX_SIGNUPS_HOUR" ] || [ "$day" -gt "$MAX_SIGNUPS_DAY" ]; then
    warn "注册太多：1 小时 ${hour} 个（上限 ${MAX_SIGNUPS_HOUR}），24 小时 ${day} 个（上限 ${MAX_SIGNUPS_DAY}）"
else ok "新注册：1 小时 ${hour} 个，24 小时 ${day} 个"; fi

# 7. 证书。中继的看文件，网站和斯德哥尔摩的看网上正在用的那张：续了期但没重新载入，也能发现。
if [ ! -r "$CERT_FILE" ]; then warn "读不到通话中继的证书"
elif openssl x509 -checkend $((MIN_CERT_DAYS * 86400)) -noout -in "$CERT_FILE" >/dev/null 2>&1; then ok "通话中继的证书 ${MIN_CERT_DAYS} 天内不会到期"
else warn "通话中继的证书 ${MIN_CERT_DAYS} 天内到期，或文件损坏"; fi
for host in app.beidi.games voice-eu.beidi.games; do
    if timeout 10 openssl s_client -connect "$host:443" -servername "$host" </dev/null 2>/dev/null |
        openssl x509 -checkend $((MIN_CERT_DAYS * 86400)) -noout >/dev/null 2>&1; then ok "$host 的证书 ${MIN_CERT_DAYS} 天内不会到期"
    else warn "$host 的证书 ${MIN_CERT_DAYS} 天内到期，或连不上"; fi
done

[ "$failed" -eq 0 ] && result=ok
exit "$failed"
