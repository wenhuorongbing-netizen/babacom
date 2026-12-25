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
MSYS_NO_PATHCONV=1 "$csc" /nologo /target:winexe /platform:x64 /optimize+ /codepage:65001 /utf8output \
  "/out:$(cygpath -w "$out")\\BabaCom.exe" \
  "/r:$(cygpath -w "$out")\\Microsoft.Web.WebView2.Core.dll" \
  "/r:$(cygpath -w "$out")\\Microsoft.Web.WebView2.WinForms.dll" \
  "$(cygpath -w "$here/Program.cs")"
ls -l "$out"
