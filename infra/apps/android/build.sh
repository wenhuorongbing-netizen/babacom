#!/usr/bin/env bash
# 从源码到 APK，只用 Android SDK 和 JDK 自带的工具，不用 Gradle，也不下载东西。
#   build.sh              正式构建：线上站，不能调试，只信系统证书。签名暂时也用调试密钥
#   build.sh debug        调试构建：URL、CA、KEEP 可以换
# 环境变量：
#   URL   打开的网址
#   CA    调试构建多信的一张证书（.pem），不入仓
#   KEEP  前台服务：0 不用，1 只在通话时，2 一直开着收消息
#   OUT   输出目录，默认 infra/fluxer/.local/apk
set -euo pipefail
here=$(cd "$(dirname "$0")" && pwd)
kind=${1:-release}
url=${URL:-https://app.beidi.games/}   # 打开的网址只写在这一处
keep=${KEEP:-1}
local=$here/../../fluxer/.local
out=${OUT:-$local/apk}
sdk=${ANDROID_SDK_ROOT:-$LOCALAPPDATA/Android/Sdk}
tools=$sdk/build-tools/36.0.0
jar=$sdk/platforms/android-35/android.jar
export JAVA_HOME=${JAVA17:-"/c/Program Files/Microsoft/jdk-17.0.20.8-hotspot"}
export PATH="$JAVA_HOME/bin:$PATH"

[ "$kind" = debug ] || [ -z "${CA:-}" ] || { echo "CA 只能用在调试构建里" >&2; exit 1; }
work=$out/$kind; rm -rf "$work"; mkdir -p "$work"/{gen,classes,dex}
cp -r "$here/res" "$work/res"
cp "$here/../../fluxer/easy/icon.png" "$work/res/drawable/icon.png"
cat > "$work/res/values/build.xml" <<X
<resources>
    <string name="home" translatable="false">$url</string>
    <integer name="keep">$keep</integer>
</resources>
X
flags=()
if [ "$kind" = debug ]; then
  flags+=(--debug-mode)
  if [ -n "${CA:-}" ]; then cp "$CA" "$work/res/raw/test_ca.pem"; cp "$here/debug/xml/network.xml" "$work/res/xml/"; fi
fi

"$tools/aapt2" compile --dir "$work/res" -o "$work/res.zip"
"$tools/aapt2" link -I "$jar" --manifest "$here/AndroidManifest.xml" --java "$work/gen" -o "$work/raw.apk" \
  --min-sdk-version 26 --target-sdk-version 35 --version-code 1 --version-name 0.1 "${flags[@]}" "$work/res.zip"
javac -Xlint:all,-deprecation,-serial -encoding UTF-8 --release 17 -cp "$jar" -d "$work/classes" $(find "$here/src" "$work/gen" -name '*.java')
"$tools/d8.bat" --$kind --min-api 26 --lib "$jar" --output "$work/dex" $(find "$work/classes" -name '*.class')
(cd "$work/dex" && jar -uf ../raw.apk classes.dex)
"$tools/zipalign" -f 4 "$work/raw.apk" "$work/aligned.apk"

key=$local/debug.jks
[ -f "$key" ] || keytool -genkeypair -keystore "$key" -storepass android -keypass android -alias debug -keyalg EC -groupname secp256r1 -validity 3650 -dname CN=babacom-spike 2>/dev/null
"$tools/apksigner.bat" sign --ks "$key" --ks-pass pass:android --min-sdk-version 26 --out "$out/babacom-$kind.apk" "$work/aligned.apk"
"$tools/apksigner.bat" verify "$out/babacom-$kind.apk"
rm -rf "$work" "$out/babacom-$kind.apk.idsig"
ls -l "$out/babacom-$kind.apk"
