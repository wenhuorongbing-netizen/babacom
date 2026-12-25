#!/usr/bin/env bash
# 用法：build.sh <输出目录> <放着三个 WebView2 DLL 的目录>
# 三个 DLL 来自 NuGet 包 Microsoft.Web.WebView2：Core.dll、WinForms.dll、win-x64 的 WebView2Loader.dll。
set -euo pipefail
here=$(cd "$(dirname "$0")" && pwd)
out=$1; lib=$2
csc=/c/Windows/Microsoft.NET/Framework64/v4.0.30319/csc.exe
mkdir -p "$out"
loader=$lib/WebView2Loader.dll
[ -f "$loader" ] || loader=$lib/runtimes/win-x64/native/WebView2Loader.dll
cp "$lib/Microsoft.Web.WebView2.Core.dll" "$lib/Microsoft.Web.WebView2.WinForms.dll" "$loader" "$out/"
# 网站的图标，套上 22 字节的 ico 文件头就能用，png 原样放在后面。
png=$here/../../fluxer/easy/icon.png
n=$(wc -c < "$png")
{
  printf '\0\0\1\0\1\0\0\0\0\0\1\0\40\0'
  printf "$(printf '\\x%02x' $((n & 255)) $((n >> 8 & 255)) $((n >> 16 & 255)) $((n >> 24)))"
  printf '\26\0\0\0'
  cat "$png"
} > "$out/BabaCom.ico"
MSYS_NO_PATHCONV=1 "$csc" /nologo /target:winexe /platform:x64 /optimize+ /codepage:65001 /utf8output \
  "/win32icon:$(cygpath -w "$out")\\BabaCom.ico" "/out:$(cygpath -w "$out")\\BabaCom.exe" \
  "/r:$(cygpath -w "$out")\\Microsoft.Web.WebView2.Core.dll" \
  "/r:$(cygpath -w "$out")\\Microsoft.Web.WebView2.WinForms.dll" \
  "$(cygpath -w "$here/Program.cs")"
rm "$out/BabaCom.ico"
(cd "$out" && /c/Windows/System32/tar.exe -a -cf BabaCom.zip BabaCom.exe *.dll)
ls -l "$out"
