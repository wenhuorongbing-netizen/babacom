# BabaCom 桌面版

从固定的 Fluxer 版本打上五份补丁，自己编译出来的 Windows 应用。官方源码不入仓。为什么这样做、改了哪五处见 [A21](../../../docs/ARCHITECTURE.md#a21-桌面版用官方源码自己编译只改几处)，做到哪了见 [N22](../../../docs/PRD.md#babacom-桌面版)。

## 做一版

在 Git Bash 里执行。参数和要装的工具写在每个脚本开头，Jack 的电脑上工具都在 `D:\env`。

```sh
BUILD_VERSION=2027.101.1 bash build.sh           # 从零约 10 分钟，有缓存约 1 分半
bash pack.sh <编出来的 win-unpacked 目录> 2027.101.1  # 安装包和更新包，约 256 MB
bash sign.sh <更新包 .nupkg>                      # 写 update.txt
```

- `sign.sh` 只能在 Jack 的电脑上跑，密钥在那里的签名库里。对应的公钥写在补丁 4 的 `SIGNED_UPDATE_PUBLIC_KEY`。别换它：换了，已经装好的应用就不认新版了。
- 没有代码签名证书，第一次装 Windows 会提示。
- 应用要用的 `easy/` 2027-01-01 上线了。以后改了再传，顺序是：先传 `token.js` 和 `desktop.js`，再传 5 个 html，最后传 `fluxer.js`、`apps/shell.js` 和其他。退回时反过来。

## 测试

在这个文件夹执行 `node --test`。它默认在 `.local/src` 找 `build.sh` 取过的官方源码，**找不到就跳过，不算失败**，所以要看最后有几项 skipped。源码在别处就用环境变量指过去：`desktop.test.mjs` 认 `BABACOM_SRC`，`update.test.mjs` 认 `DESKTOP_SRC`，它还要的别的东西写在它开头。

东西都齐时，`update.test.mjs` 会在这台电脑上真的装一遍、更新、再卸载。只查补丁就执行 `node --test desktop.test.mjs easy.test.mjs`。

## 官方升级时

1. 把 `build.sh` 里的 `COMMIT` 改成新版的提交号，再执行一次。补丁打不上，它会停下并说是哪一份，不会做出半成品。
2. 最可能打不上的是 `electron-builder.config.cjs`，其次是 `ClientInfo.tsx`。在源码目录里照新代码改好，重新导出那一份补丁，一份仍然只管一件事。
3. 执行 `node --test`，再连测试站打开：登录、发消息、打电话、每个我们加的功能用一次。
