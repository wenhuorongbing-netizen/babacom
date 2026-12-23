# BabaCom：我们自己的 Discord

BabaCom 是给分布在中国大陆和欧洲的一群朋友用的 Discord 式聊天和语音应用：网页或 Windows 应用，朋友用链接注册，自己建服务器，用身份组管权限，文字聊天、语音开黑、共享游戏画面。
本仓库放产品要求、决策、协作规则和服务器部署文件。客户端代码在 [Element fork 的 `babacom/main`](https://github.com/wenhuorongbing-netizen/babacom-element-web/tree/babacom/main)。

## 从这里读

| 要做什么 | 读哪份 |
|---|---|
| 产品做什么、先后顺序、怎样算做好（含验收标准） | [PRD](docs/PRD.md) |
| 已经定了什么，什么时候定的 | [DECISIONS](docs/DECISIONS.md) |
| 还没决定做的点子 | [IDEAS](docs/IDEAS.md) |
| 部署、升级、备份、恢复、回滚服务器 | [部署说明](infra/alpha/README.md) |
| 怎么改这个仓库 | [AGENTS.md](AGENTS.md) |
| 客户端的主题和设计规则 | fork 的 `CLAUDE.md` 和 `docs/babacom-themes/` |
| 实时进度 | [Issues](https://github.com/wenhuorongbing-netizen/babacom/issues) 和[里程碑](https://github.com/wenhuorongbing-netizen/babacom/milestones) |

旧的范围文档、迁移规格、门禁、旧原型规格和 24 个模块清单已归档，用 git 标签 `archive/2026-12-docs` 查看。

## 来源与许可

[`Source/`](Source/README.md) 是 DigoYu 的 Matrix 协议学习笔记，保留作者的原提交 [c7a29ea7](https://github.com/DigoYu/babacom/commit/c7a29ea7fcc629f94aa75190e000c971ea1e5c61) 和署名。笔记是参考，不是部署合同。
本仓库没有选择项目 LICENSE。仓库公开不代表可以随意再分发。
