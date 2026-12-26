#!/usr/bin/env bash
# 把最新的 Fluxer 备份、小程序备份和服务器上的配置文件加密后传到 R2，再核对大小。用 root 执行；输出里没有密钥。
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
# 网页和脚本也在里面，换机器时不用去找是哪个分支。status.txt 每小时重写，打包时变了会让 tar 报错，所以不带。
tar -cf - --exclude='easy/status.txt*' compose.yaml compose.override.yaml *.env *.conf *.js *.sh looks easy backup.pub "$KEY_FILE" \
  -C "$NGINX_DIR" nginx.conf | age -R backup.pub -o "$tmp/$name.config.tar.age"
files=("$name.tar.zst.age" "$name.config.tar.age")
apps=$(ls -t apps-backups/apps-*.tar.gz 2>/dev/null | head -n 1) || true # 没装小程序就没有
if [ -n "$apps" ]; then
  age -R backup.pub -o "$tmp/$name.apps.tar.gz.age" < "$apps"
  files+=("$name.apps.tar.gz.age")
fi

# 密钥走标准输入，不出现在进程列表里
r2() { local file=$1; shift; printf 'user = "%s"\n' "$(cat "$KEY_FILE")" | curl -fsS --max-time 600 --aws-sigv4 aws:amz:auto:s3 -K - "$@" "$endpoint/$BUCKET/$file"; }
for file in "${files[@]}"; do
  r2 "$file" -T "$tmp/$file"
  size=$(stat -c %s "$tmp/$file")
  remote=$(r2 "$file" -I | tr -d '\r' | awk 'tolower($1) == "content-length:" { print $2 }')
  [ "$size" = "$remote" ] || { echo "$file 大小不一致：本地 $size，R2 ${remote:-查不到}" >&2; exit 1; }
  echo "已上传 $file，$size 字节"
done
