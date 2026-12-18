# REPO_MAP — 一页仓库地图

> 先读地图，再按任务定位；不要扫全库。
> 实时状态见 [GitHub Issues](https://github.com/wenhuorongbing-netizen/babacom/issues) 和 [里程碑](https://github.com/wenhuorongbing-netizen/babacom/milestones)。

## 仓库里有什么

产品代码在 [Element fork 的 `babacom/main`](https://github.com/wenhuorongbing-netizen/babacom-element-web/tree/babacom/main)。本仓库有要求、决策、协作守卫和 Alpha 服务器部署文件；旧 Electron/FastAPI 原型已在 2026-12-04 删除（[DECISIONS](docs/DECISIONS.md)），需要时从 Git 历史查。

| 路径 | 职责 |
|---|---|
| `docs/` | Alpha 索引、PRD、规格、发布检查表与决策 |
| `docs/archive/` | 原始范围、团队规划、旧规格、决策依据与旧调研 |
| `infra/alpha/` | Alpha 游戏夜服务器：compose、Synapse/LiveKit/nginx 配置、运维脚本与部署说明（模块 `alpha-server`） |
| `Source/` | DigoYu 的 Matrix 协议笔记 |
| `.agents/`、`.github/`、`.claude/` | 模块边界、scope_guard、CODEOWNERS、CI 与共享 harness |

## 按任务阅读

| 任务 | 入口 |
|---|---|
| 开工与改动边界 | [AGENTS.md](AGENTS.md) → `.agents/modules/<id>.md` |
| Alpha 游戏夜 | [Backlog 索引](docs/Matrix-migration-backlog.md) → 9 张 Alpha 票；产品目标见 [PRD](docs/PRD.md)；背景见 [迁移 PRD](docs/PRD-matrix-migration.md)、[规格](docs/Matrix-migration-spec.md)；实时 AC/状态归 GitHub Issue |
| 部署、升级、备份或恢复 Alpha 服务器 | [部署说明](infra/alpha/README.md)：版本、端口、部署、检查、备份与恢复、回滚 |
| 协议选版/学习 | [固定栈研究](docs/Matrix-protocol-research.md)、[Digo 学习索引](Source/README.md)；按需读取，学习笔记不作部署合同 |
| 旧原型历史规格 | 已归档：[T1](docs/archive/T1-spec.md)、[T2](docs/archive/T2-spec.md)、[启动/清理自动化](docs/archive/testing-automation-spec.md) |
| 设备验收与测试方法 | [发布检查表](docs/RELEASE-CHECKLIST.md)、[历史 T2-03 研究](docs/archive/T2-03-acceptance-research.md) |
| 决策与签认出处 | [决策](docs/DECISIONS.md)、[历史记录](docs/archive/04-open-decisions.md) |
| 长期范围/阶段 | [范围](docs/01-scope-v2.md)、[平台标准](docs/02-platform-nfr.md) |
| 多人工作与守卫维护 | [协作指南](CONTRIBUTING.md) |
| GitHub 操作 | [Issue tracker](docs/agents/issue-tracker.md)；只操作本 fork |

## 验证

文档票使用（服务器票把 `docs` 换成 `alpha-server`，另按 [部署说明的检查](infra/alpha/README.md#检查) 验证）：

```powershell
node .agents/scope_guard.mjs docs --files <本票精确文件>
git diff --check
```

不得直接改 main；一次一 Issue、一模块。CI 结论只覆盖实际运行的检查。
