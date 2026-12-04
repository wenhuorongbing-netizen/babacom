# retire-prototype — 一次删除旧原型（临时模块）

| | |
|---|---|
| Domain | 旧 Electron/FastAPI 原型 |
| Release | 2026-12-04 范围缩减 |
| Owner | Jack |
| Depends on | 本模块随 docs PR 合入 main 后才可用 |
| Issue | [#174](https://github.com/wenhuorongbing-netizen/babacom/issues/174) |

## 用途

按 [DECISIONS](../../docs/DECISIONS.md) 2026-12-04，一个 PR 删除旧原型、它的 CI 和旧模块清单，并更新入口文档里指向旧代码的说明。旧原型没有数据库，不需要迁移；Git 历史保留全部内容。这个 PR 合并后，本文件也一起删除。

## Allowed files

<!-- allowed-files:start -->
apps/**
packages/**
tests/**
infra/**
package.json
package-lock.json
.github/workflows/matrix-windows-regression.yml
.github/CODEOWNERS
.agents/modules/**
.agents/scope_guard.test.mjs
README.md
REPO_MAP.md
CONTRIBUTING.md
AGENTS.md
<!-- allowed-files:end -->

## 明确不允许

- 新增产品代码；产品在 [Element fork](https://github.com/wenhuorongbing-netizen/babacom-element-web/tree/babacom/main)。
- 删除 `docs/`、`Source/`、`.agents/scope_guard*.mjs`、`.agents/modules/docs.md` 和 `scope-guard.yml`。

## Validation

```bash
git diff --name-only --no-renames -z origin/main...HEAD | node .agents/scope_guard.mjs retire-prototype
node --test .agents/scope_guard.test.mjs
git diff --check origin/main...HEAD
```

## 完成标准

- [ ] apps/、packages/、tests/、infra/、根 package.json 和 package-lock.json 已删除。
- [ ] matrix-windows-regression 工作流和旧模块清单已删除，CODEOWNERS 不再指向已删路径。
- [ ] README、REPO_MAP、CONTRIBUTING、AGENTS 不再指向已删代码或命令。
- [ ] scope_guard 自测通过：两条用真实 `3.1` 模块的改名用例改用 `docs` 模块。剩余工作流只有 scope-guard。
