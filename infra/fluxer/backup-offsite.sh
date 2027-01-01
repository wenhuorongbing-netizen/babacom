#!/usr/bin/env bash
# 把最新的 Fluxer 备份和服务器上的配置文件加密后传到 R2，再核对大小。小程序的存档不传（Jack 2026-12-25）。用 root 执行；输出里没有密钥。
set -euo pipefail
umask 077
cd "${DIR:-/opt/fluxer-trial}"

FLUXER=fluxer-trial-fluxer-1
BUCKET=${BUCKET:-babacom-backups}
NGINX_DIR=${NGINX_DIR:-/opt/nch/Web/deploy} # 服务器共用的 nginx 配置，我们的几段在里面
KEY_FILE=${KEY_FILE:-backup-r2.key} # 一行：<Access Key ID>:<Secret Access Key>
[ -s "$KEY_FILE" ] || { echo "缺少 R2 备份密钥 $KEY_FILE" >&2; exit 1; }
endpoint=$(sed -n 's/^FLUXER_S3_ENDPOINT=//p' fluxer.env)

src=$(docker exec "$FLUXER" sh -c 'ls -t /var/lib/fluxer/backups/*.tar.zst | head -n 1')
[ -n "$src" ] || { echo "找不到备份文件" >&2; exit 1; }

tmp=$(mktemp -d)
trap 'rm -rf "$tmp"' EXIT
name=$(basename "$src" .tar.zst)
docker exec "$FLUXER" cat "$src" | age -R backup.pub -o "$tmp/$name.tar.zst.age"
# 网页和脚本也在里面，换机器时不用去找是哪个分支。status.txt 每小时重写，用不着，不带。界面字体约 16 MB，能用 fonts.mjs 重新取，也不带。
# tar 返回 1 是打包时文件变了，比如正好有人在存打扮，不要紧；别的都算失败。
{ tar -cf - --exclude='easy/status.txt*' --exclude='easy/fonts' compose.yaml compose.override.yaml *.env *.conf *.js *.sh looks easy backup.pub "$KEY_FILE" \
  -C "$NGINX_DIR" nginx.conf || [ $? -eq 1 ]; } | age -R backup.pub -o "$tmp/$name.config.tar.age"

# 密钥走标准输入，不出现在进程列表里
r2() { local file=$1; shift; printf 'user = "%s"\n' "$(cat "$KEY_FILE")" | curl -fsS --max-time 600 --aws-sigv4 aws:amz:auto:s3 -K - "$@" "$endpoint/$BUCKET/$file"; }
for file in "$name.tar.zst.age" "$name.config.tar.age"; do
  r2 "$file" -T "$tmp/$file"
  size=$(stat -c %s "$tmp/$file")
  remote=$(r2 "$file" -I | tr -d '\r' | awk 'tolower($1) == "content-length:" { print $2 }')
  [ "$size" = "$remote" ] || { echo "$file 大小不一致：本地 $size，R2 ${remote:-查不到}" >&2; exit 1; }
  echo "已上传 $file，$size 字节"
done
