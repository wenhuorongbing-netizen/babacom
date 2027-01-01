#!/usr/bin/env bash
# 给要发的 Windows 版签名，不用口令。只能在有那把钥匙的电脑上跑。为什么要签，见 docs/ARCHITECTURE.md 的 A11。
# 签的是 infra/fluxer/easy/windows.txt，旁边要有同一次构建出来的 windows/BabaCom.zip 和 BabaCom-Setup.exe。
set -euo pipefail
here=$(cd "$(dirname "$0")" && pwd)
easy=$here/../../fluxer/easy
lib=${SIGN_LIB:-/d/【指挥中心】/keys/签名库}/签名.ps1
[ -f "$lib" ] || { echo "没找到签名库 $lib，放在别处就用 SIGN_LIB 指过去" >&2; exit 1; }
{ read -r version; read -r page; read -r sha; read -r bytes; read -r _; read -r setup; read -r size; } < "$easy/windows.txt"
signed=$(powershell.exe -NoProfile -ExecutionPolicy Bypass -File "$(cygpath -w "$lib")" 签 "BabaCom Windows" "$version" "$(cygpath -w "$easy/windows/BabaCom.zip")" | tr -d '\r')
[ "$(head -2 <<< "$signed")" = "$sha"$'\n'"$bytes" ] || { echo "zip 和 windows.txt 对不上，没有签" >&2; exit 1; }
printf '%s\n' "$version" "$page" "$signed" "$setup" "$size" > "$easy/windows.txt"
node --test --test-reporter=dot "$(cygpath -w "$here/../../fluxer/windows.test.mjs")"
echo "$version 版签好了"
