#!/usr/bin/env bash
# 从源码到 APK，只用 Android SDK 和 JDK 自带的工具，不用 Gradle，也不下载东西。
#   build.sh              正式构建：线上站，不能调试，只信系统证书。没给 KEY 就用调试密钥签名，文件名带 testkey，只能自己试
#   build.sh debug        调试构建：URL、CA 可以换
# 环境变量：
#   URL   打开的网址
#   CA    调试构建多信的一张证书（.pem），不入仓
#   KEY、KEY_PASS  正式密钥库的路径和口令，只给正式构建用。密钥怎么来，见 README 的“正式签名”
#   OUT   输出目录，默认 infra/fluxer/.local/apk
set -euo pipefail
here=$(cd "$(dirname "$0")" && pwd)
kind=${1:-release}
url=${URL:-https://app.beidi.games/}   # 打开的网址只写在这一处
version=0.1   # 两段数字，第二段到 99 为止。发新版只改这一处
local=$here/../../fluxer/.local
out=${OUT:-$local/apk}
sdk=${ANDROID_SDK_ROOT:-$LOCALAPPDATA/Android/Sdk}
tools=$sdk/build-tools/36.0.0
jar=$sdk/platforms/android-35/android.jar
export JAVA_HOME=${JAVA17:-"/c/Program Files/Microsoft/jdk-17.0.20.8-hotspot"}
export PATH="$JAVA_HOME/bin:$PATH"

[ "$kind" = release ] || [ "$kind" = debug ] || { echo "只有 release 和 debug" >&2; exit 1; }
[ "$kind" = debug ] || [ -z "${CA:-}" ] || { echo "CA 只能用在调试构建里" >&2; exit 1; }
name=babacom-$kind key=${KEY:-}
if [ "$kind" = release ] && [ -n "$key" ]; then
  [ -f "$key" ] || { echo "没有这个密钥库：$key" >&2; exit 1; }
  [ -n "${KEY_PASS:-}" ] || { echo "还要设 KEY_PASS" >&2; exit 1; }
else
  [ "$kind" = debug ] || name=$name-testkey
  key=$local/debug.jks
  export KEY_PASS=android
  [ -f "$key" ] || "$JAVA_HOME/bin/keytool" -genkeypair -keystore "$key" -storepass android -keypass android -alias debug -keyalg EC -groupname secp256r1 -validity 3650 -dname CN=babacom-debug 2>/dev/null
fi
work=$out/$kind; rm -rf "$work"; mkdir -p "$work"/{gen,classes,dex}
cp -r "$here/res" "$work/res"
cp "$here/../../fluxer/easy/icon.png" "$work/res/drawable/icon.png"
cat > "$work/res/values/build.xml" <<X
<resources>
    <string name="home" translatable="false">$url</string>
</resources>
X
flags=()
if [ "$kind" = debug ]; then
  flags+=(--debug-mode)
  if [ -n "${CA:-}" ]; then cp "$CA" "$work/res/raw/test_ca.pem"; cp "$here/debug/xml/network.xml" "$work/res/xml/"; fi
fi

"$tools/aapt2" compile --dir "$work/res" -o "$work/res.zip"
"$tools/aapt2" link -I "$jar" --manifest "$here/AndroidManifest.xml" --java "$work/gen" -o "$work/raw.apk" \
  --min-sdk-version 26 --target-sdk-version 35 --version-code $((${version%.*} * 100 + ${version#*.})) --version-name $version "${flags[@]}" "$work/res.zip"
javac -Xlint:all,-deprecation,-serial -encoding UTF-8 --release 17 -cp "$jar" -d "$work/classes" $(find "$here/src" "$work/gen" -name '*.java')
"$tools/d8.bat" --$kind --min-api 26 --lib "$jar" --output "$work/dex" $(find "$work/classes" -name '*.class')
(cd "$work/dex" && jar -uf ../raw.apk classes.dex)
"$tools/zipalign" -f 4 "$work/raw.apk" "$work/aligned.apk"

# 口令从环境变量传，不出现在命令行里
"$tools/apksigner.bat" sign --ks "$key" --ks-pass env:KEY_PASS --min-sdk-version 26 --out "$out/$name.apk" "$work/aligned.apk"
"$tools/apksigner.bat" verify --print-certs "$out/$name.apk" | grep 'certificate SHA-256'
rm -rf "$work" "$out/$name.apk.idsig"
ls -l "$out/$name.apk"

# 只有正式签名的包能发给人：改成下载页上的名字，再写四行，版本、下载页、哈希和字节数。壳读前两行，下载页全读。
if [ "$name" = babacom-release ]; then
  cp "$out/$name.apk" "$out/BabaCom.apk"
  { echo "$version"; echo https://app.beidi.games/easy/android/; sha256sum < "$out/BabaCom.apk" | cut -c1-64; wc -c < "$out/BabaCom.apk"; } > "$out/android.txt"
  cat "$out/android.txt"
fi
