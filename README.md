# BabaCom：我们自己的 Discord

BabaCom 是给分布在中国大陆和欧洲的一群朋友用的 Discord 式聊天和语音应用：网页或 Windows 应用，朋友用链接注册，自己建社区，用身份组管权限，文字聊天、语音开黑、共享游戏画面。
本仓库放产品要求、决策、协作规则和服务器部署文件。聊天软件用官方 [Fluxer](https://github.com/fluxerapp/fluxer)，服务器和网页不改源码；Windows 桌面版从它的源码改几处自己编译，还没发给大家，见 [N22](docs/PRD.md#babacom-桌面版)和[桌面版说明](infra/apps/desktop/README.md)。我们自己写的产品代码也在这里：网页和脚本在 `infra/fluxer/easy/`，电脑和手机应用在 `infra/apps/`，哪个文件夹是什么见[代码在哪](docs/ARCHITECTURE.md#代码在哪)。

## 从这里读

| 要做什么 | 读哪份 |
|---|---|
| 产品做什么、先后顺序、怎样算做好（含验收标准） | [PRD](docs/PRD.md) |
| 开发模型和架构，为什么这么选，好处和代价 | [架构](docs/ARCHITECTURE.md) |
| 已经定了什么，什么时候定的 | [DECISIONS](docs/DECISIONS.md) |
| 还没决定做的点子 | [IDEAS](docs/IDEAS.md) |
| 部署、升级、备份、恢复、回滚服务器 | [部署说明](infra/fluxer/README.md) |
| 活怎么干：步骤、任务书、规矩 | [AGENTS.md](AGENTS.md) |
| 旧版（Element 和 Matrix，已停用）的服务器 | [旧版部署说明](infra/alpha/README.md) |
| 实时进度 | [PRD 的“下一轮做什么”](docs/PRD.md#下一轮做什么) |

旧的范围文档、迁移规格、门禁、旧原型规格和 24 个模块清单已归档，用 git 标签 `archive/2026-12-docs` 查看。

## 来源与许可

DigoYu 写的 Matrix 协议学习笔记已归档，用 git 标签 `archive/matrix-notes` 查看，作者的原提交是 [c7a29ea7](https://github.com/DigoYu/babacom/commit/c7a29ea7fcc629f94aa75190e000c971ea1e5c61)。
本仓库没有选择项目 LICENSE。仓库公开不代表可以随意再分发。
