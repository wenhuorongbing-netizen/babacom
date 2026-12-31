#!/usr/bin/env bash
# 从固定的 Fluxer 版本做出 BabaCom 桌面版（Windows x64，免安装目录 win-unpacked）。
# 用法（Git Bash）：bash infra/apps/desktop/build.sh
#   要先在 PATH 里有 git、node、pnpm、cargo 和本机 Rust 插件要用的编译工具。
#   BABACOM_SERVER  默认打开的服务器，测试站用，不设就是 https://app.beidi.games
#   BUILD_VERSION   版本号（年.月日.序号）
#   BABACOM_SRC     源码放哪，默认 infra/apps/desktop/.local/src；每次都会还原到固定提交；不是本脚本建的目录里有未提交改动时停下
set -euo pipefail

COMMIT=6c7fd85eb6b8405c9842bcd83af89ddbc72af665
REPO=https://github.com/fluxerapp/fluxer
here=$(cd "$(dirname "$0")" && pwd)
SRC=${BABACOM_SRC:-$here/.local/src}

current=开始
step() { current=$1; echo "== $1（$(date +%T)）"; }
trap 'echo "build.sh 停在这一步：$current" >&2' ERR

step 取源码
# 接手过的源码目录在 .git 里留个记号。没记号又不干净的目录是别人的，下面的还原会丢改动，停下。
marker() { echo "$(git -C "$SRC" rev-parse --absolute-git-dir)/babacom-build"; }
if [ -n "$(ls -A "$SRC" 2>/dev/null)" ]; then
  if [ ! -e "$SRC/.git" ] || { [ ! -f "$(marker)" ] && [ -n "$(git -C "$SRC" status --porcelain)" ]; }; then
    echo "$SRC 不是本脚本建的，里面有没提交的东西，没有动它。换一个 BABACOM_SRC。" >&2
    false
  fi
fi
if [ ! -e "$SRC/.git" ]; then
  git init -q "$SRC"
  git -C "$SRC" config core.autocrlf false
  git -C "$SRC" config core.eol lf
  git -C "$SRC" remote add origin "$REPO"
fi
touch "$(marker)"
git -C "$SRC" cat-file -e "$COMMIT^{commit}" 2>/dev/null || git -C "$SRC" fetch -q --depth 1 origin "$COMMIT"
git -C "$SRC" checkout -q -f --detach "$COMMIT"
git -C "$SRC" clean -q -fd # 上次补丁新建的文件；忽略的依赖和编译缓存留着
if git -C "$SRC" ls-files --eol fluxer_desktop/package.json | grep -q w/crlf; then
  echo "源码是 CRLF 换行，编不过。删掉 $SRC 重来。" >&2
  false
fi

for patch in "$here"/patches/*.patch; do # 按文件名开头的编号
  step "打补丁 ${patch##*/}"
  git -C "$SRC" apply "$patch"
done

step 换图标
icons=$SRC/fluxer_desktop/build_resources/icons-stable
cp "$here"/icons/* "$icons/"
cp "$here/icons/16x16.png" "$icons/FluxerTrayTemplate.png"
cp "$here/icons/32x32.png" "$icons/FluxerTrayTemplate@2x.png"
cp "$here/../../fluxer/theme/app-icon.svg" "$SRC/fluxer_desktop/src/splash/symbol.svg"

step 装依赖
cd "$SRC"
pnpm install --frozen-lockfile --filter 'fluxer_desktop...' --filter 'fluxer_app...'

# FLUXER_OFFLINE=1：界面整个打进安装包，官方的分块更新一直关着。
export NODE_ENV=production FLUXER_DESKTOP_PRODUCTION=true BUILD_CHANNEL=stable FLUXER_OFFLINE=1 \
  BUILD_VERSION="${BUILD_VERSION:-2026.1231.1}" ELECTRON_ARCH=x64
unset FLUXER_CI_BIN FLUXER_MODULES # 让 build.mjs 从同一份源码编 fluxer-ci

step 编译
# 链接器认不了超过 260 字的路径，源码目录一深就报 LNK1181。编译的中间文件放到短路径。
export CARGO_BUILD_BUILD_DIR="$(cygpath -m "${TEMP:-/tmp}")/bbc/{workspace-path-hash}"
cd fluxer_desktop
node scripts/build.mjs

step 打包
rm -rf dist-electron/win-unpacked
pnpm exec electron-builder --config electron-builder.config.cjs --dir --win --x64

step 完成
echo "$SRC/fluxer_desktop/dist-electron/win-unpacked"
