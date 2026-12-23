# Fluxer 试用部署

用官方镜像，不改源码。线上地址 <https://app.beidi.games>，服务器目录 `/opt/fluxer-trial`。

| 文件 | 作用 |
|---|---|
| `compose.yaml`（不入仓） | [官方发布页](https://github.com/fluxerapp/fluxer/releases)下载的原文件，版本号就在里面 |
| `compose.override.yaml` | 我们和官方不同的设置，另加 coturn（通话连不通时用的中继） |
| `fluxer.env.example`、`turnserver.conf.example` | 配置模板；真文件只在服务器上，权限 600 |
| `restart-coturn-on-renew.sh` | 装到 `/etc/letsencrypt/renewal-hooks/deploy/`，证书续期后重启中继 |

nginx 把 `app.beidi.games` 转给 `172.18.0.1:8763`，配置见 [`nginx.conf.example`](nginx.conf.example)。防火墙要放行 TCP 7881、5349，UDP 7882、3478、30000–30100。

## 架构

只用官方镜像，不 fork，不写同步脚本。每样东西只在一处改：

| 内容 | 在哪里改 |
|---|---|
| 版本、内存、端口、中继、备份时间 | 本目录，改完装到服务器 |
| 名字、外观、注册、上传和画质上限、直连 | Fluxer 管理后台，存在数据库里，随备份保存 |
| 账号、社区、频道、消息 | Fluxer 应用 |
| 网址转发和证书 | 服务器共用的 nginx 和 certbot |

官方没有的功能，先看能不能在后台打开，再等上游，不自己改源码。

```mermaid
flowchart LR
  U[网页或 Windows 应用] -->|网页、消息| N[nginx] --> F[Fluxer]
  U -->|语音、画面| F
  U -->|直连不通时| T[coturn 中继] --> F
  F --> D[(数据卷和每日备份)]
```

## 后台要改的默认值

这里只记和官方默认不同、并且有原因的项。

| 设置 | 改成 | 原因 |
|---|---|---|
| 社区数量 | 多个社区 | 每个人都能建自己的服务器 |
| 注册 | 任何人 | Jack 2026-12-22 |
| `max_attachment_file_size` | `52428800`（50 MiB） | 默认 500 MiB，硬盘只剩约 6 GB，每份备份还会再存一遍 |
| `feature_higher_video_quality` | 关 | 关掉后共享最高 720p、30 帧；开着时 9 人观看可能占满带宽 |
| 直连（peer-to-peer） | 打开，最多 4 人 | 小房间不占服务器流量；参与者能看到彼此的 IP |

建好 BabaCom 社区后，把一个永久邀请码写进 `fluxer.env` 的 `FLUXER_AUTO_JOIN_INVITE_CODE`，新用户注册后就会自动加入。

## 检查

`check.sh` 每小时检查一次容器、网址、硬盘、内存、备份、注册数量和证书，结果写到公开的 <https://app.beidi.games/easy/status.txt>，只有 ok 或 bad 和时间。硬盘剩余低于 4 GB 就先清理，再继续用。

```sh
/opt/fluxer-trial/check.sh            # 立即检查，有 WARN 时退出码是 1
journalctl -u fluxer-check -n 20      # 看上次结果
```

`check.sh` 装到 `/opt/fluxer-trial/`，权限 755；`fluxer-check.service` 和 `fluxer-check.timer` 装到 `/etc/systemd/system/`，再执行 `systemctl daemon-reload` 和 `systemctl enable --now fluxer-check.timer`。

GitHub 上的 [`monitor`](../../.github/workflows/monitor.yml) 每 3 小时看一次网站和这个结果，有问题就失败，GitHub 发邮件。问题没解决时每次都会再发，一天最多 8 封。收到邮件后：

1. 点开邮件里的运行记录，看红色那一行。
2. “网站打不开”：先自己打开网站试；打不开就到腾讯云控制台看服务器是否在运行。
3. 其他情况：在服务器上执行 `journalctl -u fluxer-check -n 20`，看 WARN 那几行。
4. 修好后执行 `systemctl start fluxer-check`，再执行 `gh workflow run monitor.yml --repo wenhuorongbing-netizen/babacom` 确认变绿。

邮件只发给最后改 cron 那一行的人；停用后重新启用的，发给启用的人。仓库 60 天没有活动，GitHub 会停掉它，要在 Actions 页面手动启用。[官方说明](https://docs.github.com/en/actions/concepts/workflows-and-actions/notifications-for-workflow-runs)

## 常用命令

在服务器上用 root 执行，先 `cd /opt/fluxer-trial`：

```sh
docker compose -f compose.yaml -f compose.override.yaml up -d        # 启动或应用新配置
docker compose -f compose.yaml -f compose.override.yaml up -d --force-recreate coturn  # 改过 turnserver.conf 后必须执行
docker exec fluxer-trial-fluxer-1 fluxerd ps                         # 各组件状态
(umask 077; docker exec fluxer-trial-fluxer-1 fluxerd backup --out - > <备份文件>)          # 立即备份
docker exec -i fluxer-trial-fluxer-1 fluxerd restore --check - < <备份文件>                 # 检查备份能否恢复
```

每天北京时间 07:00 自动备份，留 3 份，放在数据卷的 `backups/`。备份里有全部密钥，不要外传。备份和数据在同一块硬盘上，**还没有异地副本**，硬盘坏了会一起丢。手动备份不会自动清理，用完要自己删。

恢复会覆盖现有数据，步骤见[官方说明](https://docs.fluxer.com/operator/backups/#restore)。2026-12-22 在同一台服务器的隔离容器里演练过一次：17 秒恢复完，账号和设置的条数与线上一致。

升级：先备份，再换成新版官方 `compose.yaml`，然后 `up -d`。[升级说明](https://docs.fluxer.com/operator/upgrades/)

## 退回旧 BabaCom

1. 停掉本目录的服务：`docker compose -f compose.yaml -f compose.override.yaml stop`。
2. 用 `cat` 把 `/opt/nch/Web/deploy/nginx.conf.before-fluxer-trial-20261222` 写回 `nginx.conf`。不要用 `mv`，否则容器看不到改动。再执行 `docker exec web-web-1 nginx -t` 和 `docker exec web-web-1 nginx -s reload`。如果 nginx 之后还改过别的，只改回 `app.beidi.games` 那一段。
3. 删掉续期脚本 `restart-coturn-on-renew.sh`，放回 `restart-livekit-on-renew.sh.before-fluxer-20261222`（去掉后缀）。
4. 启动旧服务和它的备份：

   ```sh
   docker compose --project-directory /opt/babacom-alpha/app -f /opt/babacom-alpha/app/compose.yaml --env-file /opt/babacom-alpha/alpha.env start
   systemctl start babacom-alpha-backup.timer
   ```
