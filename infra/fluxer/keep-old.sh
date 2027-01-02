#!/bin/sh
# 上线前留一份旧文件，退回去时用。留最新的 3 份。用 root 执行，不用停任何东西。
# 聊天记录和小程序存档不在里面，它们有自己的备份。里面有密钥，所以只有 root 能看。
set -eu
umask 077
cd "${DIR:-/opt/fluxer-trial}"

name=before-$(date +%Y%m%d%H%M%S)
trap 'rm -rf "$name.new"' EXIT
# 连接断了、被中止时，也要走到上面那句
trap 'exit 1' HUP INT TERM
mkdir "$name.new"
tar -cf "$name.new/files.tar" --exclude='easy/status.txt*' compose.yaml compose.override.yaml *.env *.conf *.js *.sh easy
cp -a looks "${NGINX:-/opt/nch/Web/deploy/nginx.conf}" "$name.new/"
mv "$name.new" "$name"
# 只删 before- 后面全是数字的，名字里带字的不动
ls -d before-* | grep -E '^before-[0-9]{12,14}$' | sort -r | tail -n +4 | while read -r old; do rm -rf "$old"; done
echo "已留一份 $name，$(du -sh "$name" | cut -f1)"
