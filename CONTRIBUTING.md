# 协作指南

本仓库保留产品要求、决策、协作守卫和 [Alpha 服务器部署文件](infra/alpha/README.md)；旧原型已于 2026-12-04 删除。客户端开发走 [Element fork 的 `babacom/main`](https://github.com/wenhuorongbing-netizen/babacom-element-web/tree/babacom/main)，该分支受保护并要求 CI 检查通过。
本仓库的开发以 PR 合入 `main`。实时进度、阻塞、负责人和里程碑只维护在 GitHub Issues 与 milestones。

## 从 Issue 到合并

1. 在 Issue 写清用户结果、完成条件、固定基线、一个模块、逐个允许改动的文件、依赖和可执行检查。指定负责交付的人和非作者审查人。实验、设备、数据及部署按对应授权执行。
2. 从目标分支的已知基线开短分支。用干净工作副本隔离无关改动，逐文件暂存。共享契约、锁文件、迁移序列、部署配置和独占设备由集成负责人协调单一写入者。
3. 按 [PR 模板](.github/pull_request_template.md) 写 `Module: <id>` 和 Issue 编号：完成 Issue 的 PR 写 `Closes #编号`；一张票分几个 PR 做时，中间的 PR 写 `Refs #编号`，避免合并时提前关票。模块 id 使用当前清单，例如 `Module: docs`。如实写改动和已知限制，包含相关失败或未验证项。自动检查结果留在 CI。
4. 非作者审查实现是否符合 Issue、模块边界、公共契约和测试意图。改动 head 后重新检查受影响部分。获准的集成负责人在审查与规定检查通过后合并。共享分支的冲突先核对双方意图和契约，逐处解决并重跑受影响的检查。

## 文件边界与范围变更

[模块清单](.agents/modules/) 的 `allowed-files:start` 与 `allowed-files:end` 注释之间每行一个路径模式。`*` 匹配单层路径，`**` 可跨目录。改名的源和目的地均受检查。

```bash
git diff --name-only --no-renames -z origin/main...HEAD | node .agents/scope_guard.mjs docs
node .agents/scope_guard.mjs docs --files README.md CONTRIBUTING.md
```

用 Issue 的模块 id 替换示例。Git 列表用 `-z` 保留路径边界。CI 从 PR 的可信目标分支 SHA 加载守卫和清单，用候选提交的 Git 差异核对范围。工作流以 `pull_request` 触发，工作流文件本身来自 PR，改 `.github/workflows/scope-guard.yml` 的 PR 须逐行审查。候选测试在独立的低权限任务中运行。
普通范围调整可随同 PR 提交。更新 Issue 的逐文件边界，在清单中写明最小路径并请 Tech Lead 审查。当前 PR 的全部路径仍须通过可信 base 的规则。若某个文件超出可信 base，先使相应范围获批并进入目标分支，再提交依赖该范围的改动。
CI 给出检查结果。GitHub 对合并的强制以目标分支实际配置的 required checks 和 reviews 为准。

## 公共契约与共享配置

变更数据库结构、仓库布局及所有权、HTTP API、WS 事件、设计令牌及组件、房间权限或媒体令牌时，核对相应的公共契约与负责人。旧原型已删除（[DECISIONS](docs/DECISIONS.md) 2026-12-04），T1/T2 规格已归档到 [docs/archive](docs/archive/)；Matrix 契约见 [迁移规格 §4](docs/Matrix-migration-spec.md#4-契约转换与签认)。
共享守卫、模块清单和工作流随仓库审查。保留外部资料的作者、许可和原始历史，参见 [README](README.md#reference-and-provenance)。

## 两层验证

- **每 PR 自动检查**包括 `scope_guard` 及其自测和 Gitleaks。正常代码审查继续执行。PR 正文无需粘贴检查输出，无需逐 PR 请 Jack 签认或追加决策记录。
- **Alpha** 按 [发布检查表](docs/RELEASE-CHECKLIST.md) 验收：9 张 Alpha 票关闭，游戏夜安装包记下提交哈希和校验和。

Element 的命令以该 fork 固定版本的 scripts 和 CI 为准。只有决策发生变化时更新 [DECISIONS.md](docs/DECISIONS.md)。
