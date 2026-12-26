# AGENTS.md

产品用官方 Fluxer，不改源码。要找什么，看 [README](README.md) 的阅读表。

1. **一个 PR 一件事。** 只放这件事需要的文件，文档和代码不混在一个 PR。按[模板](.github/pull_request_template.md)写，没验证的部分照实说。
2. **一件事只在一处写。** 其他地方链接过去，不复制。
3. **决策要有日期和原话出处。** 只有 Jack 的裁决才能进 [DECISIONS](docs/DECISIONS.md)；旧决策被取代时在原条目里写明，不删。
4. **密钥、令牌、私有证书和 `.env` 不入仓**，只提交 `*.example`。
5. **保留来源。** 别人写的东西保留署名和原提交历史，许可文件不删不改。
6. **历史归档，不悄悄删。** 过期文档先打 git 标签，再从 `main` 删除，并在 DECISIONS 记一行。
7. **非作者审查。** 对照 Issue 检查；PR 的 head 变了，重新检查受影响的部分。
8. **gh 一律带 `--repo wenhuorongbing-netizen/babacom`。** `leolou0512/babacom` 是 upstream，不是目标。标签只用现有的，不新建。

改了 `infra/fluxer/`，在那里执行 `node --test`。改了文档，检查相对链接都能打开。提交前 `git diff --check` 要干净。
