#!/bin/sh
# 把小程序的房间和存档打成一个包，留最新的 3 份。用 root 执行，不用停中继。
# 正在写的房间可能只抄到最后一步的一半，中继打开时会丢掉那半步。
set -eu
umask 077
cd "${DIR:-/opt/fluxer-trial}"
[ -d apps-data/rooms ] && [ -d apps-data/saves ] || { echo "找不到 apps-data" >&2; exit 1; }

mkdir -p apps-backups
name=apps-backups/apps-$(date +%Y%m%d-%H%M%S).tar.gz
trap 'rm -f "$name.new"' EXIT
code=0
tar --numeric-owner --exclude='*.new' -czf "$name.new" apps-data || code=$?
[ "$code" -le 1 ] || { echo "打包失败，tar 返回 $code" >&2; exit 1; } # 1 是抄的时候文件变了，不要紧
tar -tzf "$name.new" > /dev/null # 打不开就到这里为止，旧的都还留着
count=$(tar -tzf "$name.new" | grep -vc '/$' || true)
mv "$name.new" "$name"
ls -t apps-backups/apps-*.tar.gz | tail -n +4 | while read -r old; do rm -f "$old"; done
echo "已备份 $name，$count 个文件，$(wc -c < "$name") 字节"
