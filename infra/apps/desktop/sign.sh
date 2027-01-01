#!/usr/bin/env bash
# sign.sh <更新包 .nupkg>
# 在更新包旁边写 update.txt：版本号、下载页、SHA-256、大小、签名。为什么要签，见 docs/ARCHITECTURE.md 的 A11。
# 钥匙叫 "BabaCom Desktop"，在签名库里（放在别处用 SIGN_LIB 指过去）。签完用应用里的公钥（补丁里那一行，UPDATE_PATCH 可换）验一遍，
# 公钥空着或对不上就停，不留下 update.txt。上传时先传更新包，再传 update.txt。
set -euo pipefail
package=${1:?用法：sign.sh <更新包 .nupkg>}
manifest=$(dirname "$package")/update.txt
rm -f "$manifest" # 停在半路时不能留着上一次的
patch=${UPDATE_PATCH:-$(cd "$(dirname "$0")" && pwd)/patches/4-update.patch}
public=$(sed -n "s/^+export const SIGNED_UPDATE_PUBLIC_KEY: string = '\([^']*\)';.*/\1/p" "$patch")
[ -n "$public" ] || { echo "$patch 里还没有公钥，签了应用也不认" >&2; exit 1; }
lib=${SIGN_LIB:-/d/【指挥中心】/keys/签名库}/签名.ps1
[ -f "$lib" ] || { echo "没找到签名库 $lib，放在别处就用 SIGN_LIB 指过去" >&2; exit 1; }

# 版本号从包里读，免得签上一个对不上的号。
version=$(unzip -p "$package" '*.nuspec' | sed -n 's:.*<version>\([^<]*\)</version>.*:\1:p')
[[ $version =~ ^[0-9]+\.[0-9]+\.[0-9]+$ ]] || { echo "读不出 $package 的版本号" >&2; exit 1; }
sha=$(sha256sum "$package" | cut -d' ' -f1)
bytes=$(stat -c %s "$package")

mapfile -t signed < <(powershell.exe -NoProfile -ExecutionPolicy Bypass \
  -File "$(cygpath -w "$lib")" 签 "BabaCom Desktop" "$version" "$(cygpath -w "$package")" | tr -d '\r')
[ "${signed[0]:-}" = "$sha" ] && [ "${signed[1]:-}" = "$bytes" ] && [ -n "${signed[2]:-}" ] ||
  { echo "没签成：${signed[*]:-没有输出}" >&2; exit 1; }

# 和应用同样的验法：公钥是 X||Y 的 base64。
verify=$(cat <<'PS'
$ErrorActionPreference = 'Stop'
Add-Type -AssemblyName System.Core
[byte[]]$point = [Convert]::FromBase64String($env:PUBLIC)
if ($point.Length -ne 64) { exit 1 }
[byte[]]$blob = [byte[]](0x45, 0x43, 0x53, 0x31, 32, 0, 0, 0) + $point
$ecdsa = New-Object Security.Cryptography.ECDsaCng ([Security.Cryptography.CngKey]::Import($blob, [Security.Cryptography.CngKeyBlobFormat]::EccPublicBlob))
$ecdsa.HashAlgorithm = [Security.Cryptography.CngAlgorithm]::Sha256
$text = ('BabaCom Desktop', $env:VERSION, $env:SHA, $env:BYTES) -join [char]10
if (-not $ecdsa.VerifyData([Text.Encoding]::UTF8.GetBytes($text), [Convert]::FromBase64String($env:SIGNATURE))) { exit 1 }
PS
)
# base64 可能以斜杠开头，别让 Git Bash 当成路径改掉。
MSYS2_ENV_CONV_EXCL=* PUBLIC=$public VERSION=$version SHA=$sha BYTES=$bytes SIGNATURE=${signed[2]} \
  powershell.exe -NoProfile -Command "$verify" >/dev/null ||
  { echo "签名和应用里的公钥对不上，没有写 update.txt" >&2; exit 1; }

printf '%s\n%s\n%s\n%s\n%s\n' "$version" https://app.beidi.games/easy/ "$sha" "$bytes" "${signed[2]}" >"$manifest"
echo "$version 版签好了"
