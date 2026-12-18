# alpha-server — 游戏夜服务器

Issue: [#88 Alpha 1 朋友可访问的服务器](https://github.com/wenhuorongbing-netizen/babacom/issues/88)

| | |
|---|---|
| Domain | 服务器部署 |
| Release | Alpha：游戏夜 |
| Owner | Jack |
| Depends on | Element fork 固定的 `babacom-lk-jwt-service` 提交（`babacom.yaml` 的 `BABACOM_LK_JWT_SHA`） |

## 固定约定（Jack 2026-12-05）

- 主机：`tencent-server`（腾讯云首尔，43.133.79.126）。该机还跑录播、试玩、机器人和 beidi.games，内存紧张。
- 域名：`app.beidi.games`（网页版）、`matrix.beidi.games`（homeserver）和 `rtc.beidi.games`（LiveKit 与授权服务）。DNS 记录和云防火墙端口由 Jack 添加。
- TLS：沿用现有 nginx 容器 `web-web-1` 和 certbot，只新增这三个域名的 server 块。
- 组件：Synapse、PostgreSQL、LiveKit（内置 TURN）、`babacom-lk-jwt-service`、网页版静态文件（nginx）。镜像全部按 digest 固定，不用 `:latest`。版本写在 `infra/alpha/README.md`。
- 注册开放（Jack 2026-12-18），不要邀请码，注册后自动进入 BabaCom 空间和默认频道。联邦关闭。

## Allowed files

<!-- allowed-files:start -->
infra/alpha/**
<!-- allowed-files:end -->

## 明确不允许

- 仓库里出现密钥、密码、令牌、私有证书或 `.env`。只提交 `*.example`，真实值只放在服务器上 root 专属目录。
- 改动其他服务：录播、试玩、Remote Big Fish、Maowo、Mumble、beidi.games 原有的 nginx 块和旧的 `/opt/babacom-matrix-rtc-e*` 目录（录播 worker 仍在用 e1 里的 node）。
- 改 nginx 配置前不备份，或不先跑 `nginx -t` 就 reload。
- 部署时可用内存低于 300 MB 仍继续；应先停下并报告。

## Validation

```powershell
node .agents/scope_guard.mjs alpha-server --files <改动的文件>
docker compose -f infra/alpha/compose.yaml --env-file infra/alpha/alpha.env.example config -q
git diff --check
```

## 完成标准

对应 #88 的验收，每条用命令输出或一行人工结果核对：

- [ ] 服务器上运行上述组件，HTTPS 可访问；版本记录在 `infra/alpha/README.md`
- [ ] 不带邀请码能注册，注册后在 BabaCom 空间里；联邦请求被拒绝
- [ ] 中国和德国各一台电脑登录并通话，其中一次强制走 TURN
- [ ] 每日备份运行；做过一次恢复到新主机，登录后能看到历史
- [ ] Gitleaks 通过，仓库里没有真实密钥
