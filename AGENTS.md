# AGENTS.md

本仓库只有文档、决策和服务器部署文件；产品代码在 [Element fork](https://github.com/wenhuorongbing-netizen/babacom-element-web/tree/babacom/main)，那边读自己的 `CLAUDE.md`。先读 [README](README.md) 的阅读表，再动手。

1. **一个 PR 一件事。** 不直接改 `main`。文档和代码不混在一个 PR。
2. **如实填 PR。** 按[模板](.github/pull_request_template.md)写，已知限制和没验证的部分都写出来，不写“无”。
3. **一件事只在一处写。** 需求和验收在 [PRD](docs/PRD.md)，决策在 [DECISIONS](docs/DECISIONS.md)，服务器在[部署说明](infra/alpha/README.md)，进度、阻塞和负责人在 GitHub Issues 和里程碑。其他地方只放链接。
4. **只有 Jack 的裁决才能进 DECISIONS。** 引用原话出处；旧决策被取代时在原条目里写明。
5. **密钥、令牌、私有证书和 `.env` 不入仓。** 只提交 `*.example`。仓库是公开的，推上去就算泄露。
6. **过期文档先打 git 标签，再从 `main` 删除，** 并在 DECISIONS 记一行。
7. **非作者审查。** 审查者对照 Issue 检查；PR 的 head 变了，要重新检查受影响的部分。
8. **gh 一律带 `--repo wenhuorongbing-netizen/babacom`。** `leolou0512/babacom` 是 upstream，不是目标。标签只用这 5 个：needs-triage、needs-info、ready-for-agent、ready-for-human、wontfix。
9. **改了部署文件，** 按[部署说明](infra/alpha/README.md#检查)里的检查验证。
