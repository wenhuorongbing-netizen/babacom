#!/usr/bin/env bash
# Jack 在自己电脑上跑：给要发的 Windows 版签名。口令只在这个窗口里，不写进文件。为什么要签，见 docs/ARCHITECTURE.md 的 A11。
# 签的是 infra/fluxer/easy/windows.txt，旁边要有同一次构建出来的 windows/BabaCom.zip。
set -euo pipefail
here=$(cd "$(dirname "$0")" && pwd)
easy=${EASY:-$here/../../fluxer/easy}
key=${KEY:-$HOME/babacom.jks}
[ -f "$key" ] || { echo "没找到密钥 $key" >&2; exit 1; }
{ read -r version; read -r _; read -r sha; read -r bytes; } < "$easy/windows.txt"
sha256sum --quiet -c - <<< "$sha *$easy/windows/BabaCom.zip" || { echo "zip 和 windows.txt 对不上，没有签" >&2; exit 1; }
echo "要签的是 Windows $version 版，$bytes 字节，哈希 $sha"
if [ -z "${KEY_PASS:-}" ]; then
  IFS= read -rsp "口令（输的时候不显示）：" KEY_PASS; echo
  export KEY_PASS
fi
java "$(cygpath -w "$here/Sign.java")" "$(cygpath -w "$key")" "$(cygpath -w "$easy/windows.txt")" 2>/dev/null || { echo "没签成，多半是口令不对，再跑一次" >&2; exit 1; }
unset KEY_PASS
node --test --test-reporter=dot "$(cygpath -w "$here/../../fluxer/windows.test.mjs")"
echo "签好了，回去告诉 Claude。"
