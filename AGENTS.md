# AGENTS.md

本仓库只有文档、决策和服务器部署文件；产品代码在 [Element fork](https://github.com/wenhuorongbing-netizen/babacom-element-web/tree/babacom/main)，那边读自己的 `CLAUDE.md`。
先读 [README](README.md) 的阅读表，再动手。人和 Agent 走同一套规则，工具自选。

## 规则

1. **一个 PR 一件事。** 不直接改 `main`，走 PR；PR 里只放这件事需要的文件，文档和代码不混在一个 PR。
2. **如实填 PR。** 按[模板](.github/pull_request_template.md)写关联 Issue、改了什么、已知限制和没验证的部分。有限制就写，不写“无”。
3. **一件事只在一处写。** 每个事实只有一个权威位置：需求和验收在 [PRD](docs/PRD.md)，决策在 [DECISIONS](docs/DECISIONS.md)，服务器在[部署说明](infra/alpha/README.md)。其他地方链接过去，不复制。
4. **决策要有日期和原话出处。** 只有 Jack 的裁决才能进 DECISIONS；旧决策被取代时在原条目里写明，不删。
5. **保护秘密。** 密钥、令牌、私有证书和 `.env` 不入仓，只提交 `*.example`。CI 的 Gitleaks 会扫。
6. **保留来源。** `Source/` 的署名和原提交历史、任何许可文件都不删不改。
7. **历史归档，不悄悄删。** 过期文档先打 git 标签，再从 `main` 删除，并在 DECISIONS 记一行。

8. **非作者审查。** 审查者对照 Issue 检查；PR 的 head 变了，要重新检查受影响的部分。
9. **gh 一律带 `--repo wenhuorongbing-netizen/babacom`。** `leolou0512/babacom` 是 upstream，不是目标。标签只用这 5 个：needs-triage、needs-info、ready-for-agent、ready-for-human、wontfix。

## 验证

- 每个 PR 自动跑 Gitleaks，加正常的代码审查。
- 改文档后检查相对链接都能打开，`git diff --check` 干净。
- 部署文件改动按[部署说明](infra/alpha/README.md#检查)里的检查验证。
- 实时进度、阻塞和负责人只在 GitHub Issues 和里程碑里维护。
