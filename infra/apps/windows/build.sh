#!/usr/bin/env bash
# 用法：build.sh <输出目录> [Program.cs]，第二个只给 update.test.mjs 用
# 怎么发新版，见 README.md。
set -euo pipefail
here=$(cd "$(dirname "$0")" && pwd)
webview2=1.0.4443.33
sha=a570cb0767db31c525040c4f889aa32cedbd71ff92d5fc2e0e98b85f9530d44b
out=$1; src=${2:-$here/Program.cs}; pkg=$here/../../fluxer/.local/webview2/microsoft.web.webview2.$webview2.nupkg
csc=/c/Windows/Microsoft.NET/Framework64/v4.0.30319/csc.exe

# 微软的 WebView2 包，约 9.9 MB，只下一次。
if [ ! -f "$pkg" ]; then
  mkdir -p "$(dirname "$pkg")"
  curl -fL -o "$pkg.part" "https://www.nuget.org/api/v2/package/Microsoft.Web.WebView2/$webview2"
  mv "$pkg.part" "$pkg"
fi
# 包只当压缩文件用：哈希对了才拿出三个 DLL、许可和声明，别的都不碰。
sha256sum -c - <<< "$sha *$pkg"
mkdir -p "$out"
unzip -joq "$pkg" lib/net462/Microsoft.Web.WebView2.{Core,WinForms}.dll runtimes/win-x64/native/WebView2Loader.dll {LICENSE,NOTICE}.txt -d "$out"
for f in LICENSE NOTICE; do mv "$out/$f.txt" "$out/WebView2-$f.txt"; done
OUT=$(cygpath -w "$out") powershell.exe -NoProfile -Command '
  foreach ($f in "Microsoft.Web.WebView2.Core.dll", "Microsoft.Web.WebView2.WinForms.dll", "WebView2Loader.dll") {
    $p = Join-Path $env:OUT $f; $s = Get-AuthenticodeSignature -LiteralPath $p; $who = $s.SignerCertificate.Subject
    "$f $((Get-Item -LiteralPath $p).VersionInfo.FileVersion) $($s.Status) $who $((Get-FileHash -LiteralPath $p).Hash.ToLower())"
    if ($s.Status -ne "Valid" -or $who -notlike "*, O=Microsoft Corporation, *") { "not signed by Microsoft: $f"; exit 1 }
  }'

# 网站的图标，套上 22 字节的 ico 文件头就能用，png 原样放在后面。
png=$here/../../fluxer/easy/icon.png
n=$(wc -c < "$png")
{
  printf '\0\0\1\0\1\0\0\0\0\0\1\0\40\0'
  printf "$(printf '\\x%02x' $((n & 255)) $((n >> 8 & 255)) $((n >> 16 & 255)) $((n >> 24)))"
  printf '\26\0\0\0'
  cat "$png"
} > "$out/BabaCom.ico"
src=$(cygpath -w "$src"); setup=$(cygpath -w "$here/Setup.cs")
cd "$out"
compile() {
  MSYS_NO_PATHCONV=1 "$csc" /nologo /target:winexe /platform:x64 /optimize+ /codepage:65001 /utf8output /win32icon:BabaCom.ico "$@" \
    /r:Microsoft.Web.WebView2.Core.dll /r:Microsoft.Web.WebView2.WinForms.dll /r:System.IO.Compression.dll "$src" "$setup"
}
compile /out:BabaCom.exe
/c/Windows/System32/tar.exe -a -cf BabaCom.zip BabaCom.exe Microsoft.Web.WebView2.{Core,WinForms}.dll WebView2Loader.dll WebView2-{LICENSE,NOTICE}.txt
# 同一份代码带上这个 zip，就是安装程序。
compile /out:BabaCom-Setup.exe /resource:BabaCom.zip
rm BabaCom.ico

# 版本、下载页、zip 的哈希和字节数、签名（先空着，由 sign.sh 填）、安装程序的哈希和字节数。
{
  sed -n 's/^\[assembly: AssemblyVersion("\(.*\)")\]$/\1/p' "$(cygpath -u "$src")"
  echo https://app.beidi.games/easy/windows/
  sha256sum < BabaCom.zip | cut -c1-64
  wc -c < BabaCom.zip
  echo
  sha256sum < BabaCom-Setup.exe | cut -c1-64
  wc -c < BabaCom-Setup.exe
} > windows.txt
ls -l
cat windows.txt
