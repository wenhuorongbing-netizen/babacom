# BabaCom 桌面版

从固定的 Fluxer 版本打上五份补丁，自己编译出来的 Windows 应用。官方源码不入仓。为什么这样做、改了哪五处见 [A21](../../../docs/ARCHITECTURE.md#a21-桌面版用官方源码自己编译只改几处)，做到哪了见 [N22](../../../docs/PRD.md#babacom-桌面版)。

## 做一版

在 Git Bash 里执行。参数和要装的工具写在每个脚本开头，Jack 的电脑上工具都在 `D:\env`。

```sh
BUILD_VERSION=2027.101.1 bash build.sh           # 从零约 10 分钟，有缓存约 1 分半
bash pack.sh <编出来的 win-unpacked 目录> 2027.101.1  # 安装包和更新包，约 256 MB
bash sign.sh <更新包 .nupkg>                      # 写 update.txt
```

- `sign.sh` 现在会停，因为签更新的密钥还没建，补丁 4 里的公钥是空的，应用也不找更新。建好以后填进 `SIGNED_UPDATE_PUBLIC_KEY`，用真的安装包再跑一遍 `update.test.mjs`。
- 没有代码签名证书，第一次装 Windows 会提示。
- 发出去之前，`easy/` 要先上线：先传 `token.js` 和 `desktop.js`，再传 5 个 html，最后传 `fluxer.js`、`apps/shell.js` 和其他。退回时反过来。上线后把 `/easy/desktop.js` 加进 [`after-upgrade.mjs`](../../fluxer/after-upgrade.mjs)。

## 官方升级时

1. 把 `build.sh` 里的 `COMMIT` 改成新版的提交号，再执行一次。补丁打不上，它会停下并说是哪一份，不会做出半成品。
2. 最可能打不上的是 `electron-builder.config.cjs`，其次是 `ClientInfo.tsx`。在源码目录里照新代码改好，重新导出那一份补丁，一份仍然只管一件事。
3. 执行 `node --test`，再连测试站打开：登录、发消息、打电话、每个我们加的功能用一次。
