#!/usr/bin/env bash
# pack.sh <win-unpacked 目录> <版本号>
# 用 vpk 打出安装包（<编号>-Setup.exe）和更新包，放在 .local/release/<版本号>，都不带代码签名。
# 只装给当前用户，不要管理员权限。VPK、OUT、PACK_ID、TITLE、EXE、ICON 可以改掉下面的默认值。
set -euo pipefail
here=$(cd "$(dirname "$0")" && pwd)
dir=${1:?用法：pack.sh <win-unpacked 目录> <版本号>}
version=${2:?用法：pack.sh <win-unpacked 目录> <版本号>}
[[ $version =~ ^[0-9]+\.[0-9]+\.[0-9]+$ ]] || { echo "版本号要像 2026.1231.1 这样" >&2; exit 1; }

vpk=${VPK:-/d/env/vpk/vpk.exe}
id=${PACK_ID:-BabaComDesktop}
# 快捷方式和已装程序列表里的名字，和轻便版的 BabaCom 分开。
title=${TITLE:-BabaCom 桌面版}
exe=${EXE:-BabaComDesktop.exe}
[ -f "$dir/$exe" ] || { echo "$dir 里没有 $exe，别的名字用 EXE 指定" >&2; exit 1; }

out=${OUT:-$here/.local/release}/$version
rm -rf "$out"
mkdir -p "$out"

icon=()
[ -n "${ICON:-}" ] && icon=(--icon "$(cygpath -w "$ICON")")

"$vpk" --yes --legacyConsole --skip-updates pack \
  --packId "$id" --packTitle "$title" --packAuthors BabaCom \
  --packVersion "$version" --packDir "$(cygpath -w "$dir")" --mainExe "$exe" \
  --runtime win-x64 --delta None --noPortable --shortcuts Desktop,StartMenuRoot \
  "${icon[@]}" --outputDir "$(cygpath -w "$out")"

mv "$out/$id-win-Setup.exe" "$out/$id-Setup.exe"
for file in "$out/$id-Setup.exe" "$out"/*.nupkg; do
  echo "$file $(stat -c %s "$file") 字节"
done
