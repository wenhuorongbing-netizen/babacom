#!/usr/bin/env bash
# 把最新的 Fluxer 备份加密后传到 R2，再核对大小。用 root 执行；输出里没有密钥。
set -euo pipefail
umask 077
cd /opt/fluxer-trial

FLUXER=fluxer-trial-fluxer-1
BUCKET=${BUCKET:-babacom-backups}
KEY_FILE=${KEY_FILE:-backup-r2.key} # 一行：<Access Key ID>:<Secret Access Key>
[ -s "$KEY_FILE" ] || { echo "缺少 R2 备份密钥 $KEY_FILE" >&2; exit 1; }
endpoint=$(sed -n 's/^FLUXER_S3_ENDPOINT=//p' fluxer.env)

src=$(docker exec "$FLUXER" sh -c 'ls -t /var/lib/fluxer/backups/*.tar.zst | head -n 1')
[ -n "$src" ] || { echo "找不到备份文件" >&2; exit 1; }

tmp=$(mktemp -d)
trap 'rm -rf "$tmp"' EXIT
name=$(basename "$src").age
docker exec "$FLUXER" cat "$src" | age -R backup.pub -o "$tmp/$name"

# 密钥走标准输入，不出现在进程列表里
r2() { printf 'user = "%s"\n' "$(cat "$KEY_FILE")" | curl -fsS --max-time 600 --aws-sigv4 aws:amz:auto:s3 -K - "$@" "$endpoint/$BUCKET/$name"; }
r2 -T "$tmp/$name"
size=$(stat -c %s "$tmp/$name")
remote=$(r2 -I | tr -d '\r' | awk 'tolower($1) == "content-length:" { print $2 }')
[ "$size" = "$remote" ] || { echo "大小不一致：本地 $size，R2 ${remote:-查不到}" >&2; exit 1; }
echo "已上传 $name，$size 字节"
