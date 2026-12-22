# Alpha 游戏夜服务器

> [!WARNING]
> 2026-12-22 起这套服务已停用，`app.beidi.games` 正在试用 Fluxer，见 [Fluxer 部署说明](../fluxer/README.md)。不要按本页启动旧服务，端口会和 Fluxer 冲突；要退回旧版，先看那边的“退回旧 BabaCom”。

[#88](https://github.com/wenhuorongbing-netizen/babacom/issues/88) 的部署文件，负责人 Jack。

一台主机 `tencent-server`（腾讯云首尔，43.133.79.126）运行五个容器，nginx 和证书沿用主机上已有的 `web-web-1` 与 certbot。

| 域名 | 用途 |
|---|---|
| `app.beidi.games` | 网页版（Element fork 的构建产物）。朋友在这里注册和聊天，不用先装 Windows 版 |
| `matrix.beidi.games` | Synapse（homeserver，`server_name` 也是它） |
| `rtc.beidi.games` | LiveKit 信令（`/`）、lk-jwt-service（`/livekit/jwt/`）、TURN |

注册是开放的（2026-12-18 Jack）：任何人填用户名和密码就能注册，不要邀请码，不收集邮箱或手机号。注册后自动进入「BabaCom」空间和它的「大厅」「语音」两个频道。

边界（Jack 2026-12-05）：主机上还跑录播、试玩、机器人、Maowo、Mumble 和 beidi.games 原有的 nginx 块，以及旧的 `/opt/babacom-matrix-rtc-e*` 目录（录播 worker 仍在用 e1 里的 node），都不要动。仓库里只放 `*.example`，真实密钥只放在服务器上 root 专属目录。

运维目标（来源 `docs/02-platform-nfr.md` §3.5，见[归档标签](https://github.com/wenhuorongbing-netizen/babacom/tree/archive/2026-12-docs/docs/02-platform-nfr.md)）：
- 备用 IP 和备用域名常备，IP 被封后疏通可能要几周，预案要在出事前就有。
- 指标：在线人数、频道数、出站带宽、丢包率、CPU；流量用到 80% 告警。
- 事故手册和状态页（目标，还没做）。

## 版本

镜像全部按 digest 固定。Synapse、LiveKit 与 Element fork 的 CI e2e 用的是同一个 digest，lk-jwt-service 与 `babacom.yaml` 的 `BABACOM_LK_JWT_SHA` 是同一个提交，所以服务器跑的就是 CI 测过的组合。

| 组件 | 版本 | 固定方式 |
|---|---|---|
| Synapse | 1.161.0（develop 构建，源码 `c595869f`） | `ghcr.io/element-hq/synapse@sha256:7006b6aa…`，与 fork 的 `playwright/testcontainers/synapse.ts` 相同 |
| PostgreSQL | 17.12 alpine | `postgres@sha256:f9cf3e1f…` |
| LiveKit | v1.13.7（内置 TURN） | `livekit/livekit-server@sha256:6fd3b708…`，与 fork 的 `livekit.ts` 相同 |
| lk-jwt-service | BabaCom fork `c9d967d1` | 从固定提交本地构建，镜像标签带完整 SHA |

升级任何一个组件时，先在 fork 的 e2e 里换同一个 digest 并通过，再改这里。

## 端口

| 端口 | 协议 | 监听 | 用途 |
|---|---|---|---|
| 80、443 | TCP | 已有 nginx | HTTPS 与证书签发 |
| 7881 | TCP | 公网 | WebRTC over TCP |
| 7882 | UDP | 公网 | WebRTC 媒体（单端口复用） |
| 3478 | UDP | 公网 | TURN |
| 5349 | TCP | 公网 | TURN over TLS |
| 30000–30100 | UDP | 公网 | TURN 中继 |
| 8760、8761、7880、8762 | TCP | `172.18.0.1` | Synapse、lk-jwt-service、LiveKit 信令、网页版，只给 nginx 用 |

服务器自己的防火墙 ufw 默认拒绝入站（只放行了 80、443 和几条已有规则）。LiveKit 用主机网络，不经 Docker 的端口转发，所以标“公网”的五行在 ufw 里也要放行，否则云上防火墙开了也连不上。同样因为主机网络，nginx 容器访问 LiveKit 信令 `172.18.0.1:7880` 也要经过 ufw（8760、8761 走 Docker 端口转发，不受影响），缺这条时 `https://rtc.beidi.games/` 返回 504。部署时执行一次：

```sh
sudo ufw allow 7881/tcp comment "BabaCom Alpha WebRTC TCP"
sudo ufw allow 7882/udp comment "BabaCom Alpha WebRTC media"
sudo ufw allow 3478/udp comment "BabaCom Alpha TURN"
sudo ufw allow 5349/tcp comment "BabaCom Alpha TURN TLS"
sudo ufw allow 30000:30100/udp comment "BabaCom Alpha TURN relay"
# 网桥名和 web-web-1 的地址按本机实际值填：
#   ip -4 addr | grep 172.18.0.1
#   sudo docker inspect web-web-1 --format '{{range .NetworkSettings.Networks}}{{.IPAddress}}{{end}}'
sudo ufw allow in on br-25934a311162 from 172.18.0.4 to 172.18.0.1 port 7880 proto tcp comment "BabaCom Alpha LiveKit signal nginx relay"
```

## 需要 Jack 做的

1. DNS：`app.beidi.games`、`matrix.beidi.games` 和 `rtc.beidi.games` 三条 A 记录指向 `43.133.79.126`，在腾讯云 DNSPod（主账号 100047121136）里加。
2. 云上防火墙：`tencent-server` 是轻量应用服务器 `lhins-af0ntal8`，不是 CVM，没有安全组。在轻量控制台该实例的“防火墙”页放行上表中标“公网”的五行，来源留空即全部 IPv4。
3. 社区：用管理员账号 `ez-gamer` 登录网页版，建一个空间和其中两个频道，地址分别设为 `#babacom`、`#lobby`（文字）和 `#voice`（语音），后缀都是 `:matrix.beidi.games`。新用户注册时 Synapse 按 `homeserver.yaml` 的 `auto_join_rooms` 把他们加进这三处，私有的由 `ez-gamer` 发邀请。没建好之前，新用户注册后看到空白首页，需要手动邀请。

## 部署

下面的命令都在服务器上执行，`/opt/babacom-alpha` 归 root。开始前和每一步之后都看一眼 `free -m`，可用内存低于 300 MB 就停下报告。

1. 构建 lk-jwt-service 镜像。服务器内存不够编译 Rust，在本机用 CI 相同的命令构建后传过去：

   ```sh
   sha=c9d967d16b61c3fde8d29c258bf87ec34b42874c
   git -C <babacom-lk-jwt-service 克隆> fetch origin "$sha"
   git -C <babacom-lk-jwt-service 克隆> archive --format=tar "$sha" | docker build -q -t "babacom-lk-jwt-service:$sha" -
   docker save "babacom-lk-jwt-service:$sha" | ssh tencent-server sudo docker load
   ```

2. 放置文件并生成密钥：

   ```sh
   sudo install -d -m 755 /opt/babacom-alpha/app
   # 把仓库的 infra/alpha/ 复制到 /opt/babacom-alpha/app/
   sudo cp /opt/babacom-alpha/app/alpha.env.example /opt/babacom-alpha/alpha.env
   sudo /opt/babacom-alpha/app/ops/init.sh /opt/babacom-alpha/alpha.env
   ```

   `init.sh` 把密钥写进 `/opt/babacom-alpha/secrets`（root 0700，各服务的子目录归该服务的用户）。已初始化时它直接退出，不会覆盖签名密钥。

3. 证书。先备份 nginx 配置，再把 `nginx/alpha-http.conf` 原地追加到 `/opt/nch/Web/deploy/nginx.conf` 末尾（该文件被 bind-mount 进容器，要保留 inode）：

   ```sh
   sudo cp -p /opt/nch/Web/deploy/nginx.conf /opt/nch/Web/deploy/nginx.conf.before-babacom-alpha-$(date +%Y%m%d)
   sudo docker exec web-web-1 nginx -t && sudo docker exec web-web-1 nginx -s reload
   sudo certbot certonly --webroot -w /opt/nch/Web/deploy/certbot-www -d matrix.beidi.games
   sudo certbot certonly --webroot -w /opt/nch/Web/deploy/certbot-www -d rtc.beidi.games
   sudo certbot certonly --webroot -w /opt/nch/Web/deploy/certbot-www -d app.beidi.games
   sudo install -m 755 /opt/babacom-alpha/app/ops/restart-livekit-on-renew.sh /etc/letsencrypt/renewal-hooks/deploy/
   ```

4. 放网页版。在本机用脚本部署 Element fork 里某次 CI 运行的产物 `babacom-webapp`（需要 `gh`、`node`、`ssh`；服务器上要有 `sudo` 和 `rsync`）：

   ```sh
   infra/alpha/scripts/deploy-web.sh <run-id>          # 只打印计划，并做只读检查（可用内存低于 300 MB 会停）
   infra/alpha/scripts/deploy-web.sh <run-id> --yes    # 真正部署
   infra/alpha/scripts/deploy-web.sh --rollback --yes  # 退回 web.previous
   infra/alpha/scripts/deploy-web.sh --rollback --yes --force-unknown  # web.previous 是手工部署的、没有 BUILD-INFO.json 时才用
   ```

   脚本会去掉 `babacom.admin_api_base_url`（浏览器从公网页面访问 127.0.0.1 的隧道会弹“访问本地网络”授权，后台只在 Windows 版里用），写入 `BUILD-INFO.json`（源码 sha、运行号、产物 sha256、UTC 时间），解到 `data/web.new`，旧版本留在 `web.previous`，再 `rsync --delete` 换入，最后检查 `https://app.beidi.games/BUILD-INFO.json` 的 sha。重复部署同一个 sha 什么也不做。第一次用脚本部署之前，`web.previous` 是手工放的、没有 `BUILD-INFO.json`，这时回滚会停下；确认要退回就加 `--force-unknown`，检查只要求线上 sha 不再是被回滚的那个。`ALPHA_DATA_DIR` 不是 `/opt/babacom-alpha/data` 时设同名环境变量。更新网页版不用重启容器。

5. 启动：

   ```sh
   cd /opt/babacom-alpha/app
   sudo docker compose --env-file /opt/babacom-alpha/alpha.env up -d
   sudo docker compose --env-file /opt/babacom-alpha/alpha.env ps
   ```

6. 追加 `nginx/alpha-https.conf`，`nginx -t` 通过后再 reload。

7. 每日备份：

   ```sh
   sudo install -m 644 /opt/babacom-alpha/app/ops/babacom-alpha-backup.{service,timer} /etc/systemd/system/
   sudo systemctl daemon-reload && sudo systemctl enable --now babacom-alpha-backup.timer
   sudo systemctl start babacom-alpha-backup.service && sudo journalctl -u babacom-alpha-backup -n 5
   ```

8. 创建第一个管理员账号（其他人在网页版或 Windows 版里自己注册）：

   ```sh
   sudo docker compose --env-file /opt/babacom-alpha/alpha.env exec synapse \
       register_new_matrix_user -c /config/homeserver.yaml --exists-ok -a -u <用户名> http://localhost:8008
   ```

   密码由本人输入，不进仓库也不进聊天记录。用户名只能是小写字母、数字和 `-_.=/`。

## 检查

| 验收 | 命令 | 期望 |
|---|---|---|
| HTTPS | `curl -s https://matrix.beidi.games/_matrix/client/versions` | JSON |
| RTC 发现 | `curl -s https://matrix.beidi.games/.well-known/matrix/client` | 含 `rtc.beidi.games/livekit/jwt` |
| 授权服务 | `curl -s -o /dev/null -w '%{http_code}' https://rtc.beidi.games/livekit/jwt/healthz` | `200` |
| 网页版 | `curl -s https://app.beidi.games/config.json` | JSON，`base_url` 是 `https://matrix.beidi.games`，没有 `admin_api_base_url` |
| 开放注册 | `curl -s -XPOST -d '{}' https://matrix.beidi.games/_matrix/client/v3/register` | `flows` 只有 `m.login.dummy` 一步，没有 `m.login.registration_token` |
| 联邦关闭 | `curl -s -o /dev/null -w '%{http_code}' https://matrix.beidi.games/_matrix/federation/v1/version` | `404` |
| 管理接口不对外 | `curl -s -o /dev/null -w '%{http_code}' https://matrix.beidi.games/_synapse/admin/v1/server_version` | `404` |

强制走 TURN：在一台客户端的浏览器里把 WebRTC 设为只用中继（`chrome://flags` 或 Element Call 的开发者设置），通话后在 LiveKit 日志里看到该参与者的 `relay` 候选。

## 后台

用户列表、重置密码和停用账号都在 BabaCom Windows 版的「管理后台」里做（只对服务器管理员显示，网页版不显示）。后台调用 Synapse 的 `/_synapse/admin`，这个接口不对公网，nginx 返回 404，只能经 SSH 隧道访问。用后台前，在自己电脑上开着这条命令：

```sh
ssh -N -L 18760:172.18.0.1:8760 tencent-server
```

客户端的后台地址是 `http://127.0.0.1:18760`。隧道关着时「管理后台」不显示。

- 垃圾账号：注册是开放的，发现可疑账号就在后台停用。停用后不能再登录，用户名也不会被别人再注册。
- 忘记密码：在后台给他重置，后台显示一次临时密码，发给本人后让他在「设置 → 账户」里改掉。重置会让他所有设备下线。重置密码不能找回加密消息，那要靠他自己的恢复密钥（#68）。
- 不收集邮箱或手机号，所以没有自助找回密码。

没有客户端时的命令行做法（在服务器上，`$TOKEN` 是管理员的访问令牌，不要写进文件或聊天）：

```sh
curl -s -H "Authorization: Bearer $TOKEN" 'http://172.18.0.1:8760/_synapse/admin/v2/users?from=0&limit=50'
curl -s -H "Authorization: Bearer $TOKEN" -XPOST -d '{"erase": false}' 'http://172.18.0.1:8760/_synapse/admin/v1/deactivate/<完整用户 ID>'
```

## 滥用：找出并清理垃圾账号

注册是开放的，所以要能发现“突然来了一批号”，并在几分钟内撤销。

**限制（`synapse/homeserver.yaml`）。** 对普通用户的影响：同一个 IP 平均 30 分钟只能注册 1 个，最多连着注册 2 个，第 3 个要等；单个文件最大 10 MB；每个账号上传总量 1 天 100 MB、1 周 300 MB；发消息、加房间、邀请、登录的限制显式写出，数值与默认相同。选项名见 Synapse 1.161 的[配置文档](https://element-hq.github.io/synapse/v1.161/usage/configuration/config_documentation.html)：`rc_registration`、`rc_message`、`rc_joins`、`rc_invites`、`rc_login`、`max_upload_size`、`media_upload_limits`（按用户的上传配额）。`media_retention` 存在但没有启用，因为它会删除久未访问的真实文件，保留多久要先定数据政策（#89）。限制改动后要重启 Synapse 才生效。如果误伤了真人（朋友注册被挡），把 `rc_registration` 改回 `per_second: 0.0017`、`burst_count: 3`，重启即可；等一两分钟也会自己恢复，不用清数据。

**发现。** `scripts/signup-check.sh` 数最近 1 小时和 24 小时的新账号（只读查询 Postgres，不需要令牌），超过 `SIGNUP_WARN_PER_HOUR`（默认 10）或 `SIGNUP_WARN_PER_DAY`（默认 40）就打印 `WARN` 并以 1 退出。`--dry-run` 只打印它会做什么。每小时跑一次：

```sh
sudo install -m 644 /opt/babacom-alpha/app/ops/babacom-alpha-signup-check.{service,timer} /etc/systemd/system/
sudo systemctl daemon-reload && sudo systemctl enable --now babacom-alpha-signup-check.timer
sudo /opt/babacom-alpha/app/scripts/signup-check.sh   # 手动跑一次
systemctl --failed                                    # 突增时这个单元显示 failed
```

推送到手机的告警留给 #89（P08）。

**清理。** 在服务器上操作，`$TOKEN` 是管理员的访问令牌，不要写进文件、聊天或 shell 历史（用 `read -rs TOKEN; export TOKEN`）。Synapse 管理接口见[用户管理 API](https://element-hq.github.io/synapse/v1.161/admin_api/user_admin_api.html)。

1. 列出时间点 T 之后创建的账号（T 用 UTC，下面是秒级时间戳）：

   ```sh
   cd /opt/babacom-alpha/app
   T=$(date -u -d '2026-12-19 08:00' +%s)
   sudo docker compose --env-file /opt/babacom-alpha/alpha.env exec -T \
       -e PGOPTIONS='-c default_transaction_read_only=on' postgres \
       psql -U synapse -d synapse -At -c \
       "SELECT name FROM users WHERE creation_ts > $T AND is_guest = 0 AND admin = 0 ORDER BY creation_ts" > /tmp/spam-users.txt
   wc -l /tmp/spam-users.txt && cat /tmp/spam-users.txt   # 逐个确认没有真人，再继续
   ```

   不想碰数据库时用 `GET /_synapse/admin/v2/users?order_by=creation_ts&dir=b&limit=100`，响应里的 `creation_ts` 是毫秒。

2. **先撤回消息，再停用**：撤回接口 `POST /_synapse/admin/v1/user/<用户 ID>/redact`（1.116 起有，`after_ts`/`before_ts` 1.157 起有）按“用户当前所在的房间”找消息，停用后用户已退出所有房间，就撤不到了。`use_admin: true` 用管理员身份撤回，管理员需要在该房间有撤回权限（`ez-gamer` 在社区房间里有）。

   ```sh
   while read -r u; do
     curl -s -H "Authorization: Bearer $TOKEN" -XPOST -d '{"rooms": [], "use_admin": true, "reason": "spam"}' \
       "http://172.18.0.1:8760/_synapse/admin/v1/user/$u/redact"; echo
   done < /tmp/spam-users.txt
   ```

   每个请求返回一个 `redact_id`，用 `GET /_synapse/admin/v1/user/redact_status/<redact_id>` 看到 `completed` 再往下（状态只保留 24 小时，或到 Synapse 重启）。每个房间默认只往回找 1000 条，需要更多就在请求里加 `"limit"`。

3. 停用并抹除资料（`erase: true` 清掉显示名和头像，用户名仍被占用；已发的消息和媒体不会因此删除，消息靠上一步撤回）：

   ```sh
   while read -r u; do
     curl -s -H "Authorization: Bearer $TOKEN" -XPOST -d '{"erase": true}' \
       "http://172.18.0.1:8760/_synapse/admin/v1/deactivate/$u"; echo
   done < /tmp/spam-users.txt
   rm /tmp/spam-users.txt
   ```

4. 媒体文件手动处理：撤回和停用都不删文件。看磁盘用量 `du -sh /opt/babacom-alpha/data/synapse/media_store`；确有垃圾文件时用 Synapse 的用户媒体接口（`/_synapse/admin/v1/users/<用户 ID>/media` 列出、`DELETE /_synapse/admin/v1/users/<用户 ID>/media` 删除），见上面的用户管理 API 文档，只对少数账号手动执行。

5. 如果限制挡了真人，见上面的“限制”一段回滚。

## 备份与恢复

`ops/backup.sh` 每天 04:30（北京时间）把数据库 dump、Synapse 数据目录（媒体）和密钥目录写到 `/var/backups/babacom-alpha/<UTC 时间>/`，带 `SHA256SUMS`，保留 7 天。备份目前和服务在同一块盘上，异地副本的位置还没定。

恢复到新主机：

1. 按“部署”第 1 步装好 lk-jwt-service 镜像，复制 `infra/alpha/` 到 `/opt/babacom-alpha/app`，放好 `alpha.env`。**不要**运行 `init.sh`。
2. 校验并解开备份：

   ```sh
   cd <备份目录> && sha256sum -c SHA256SUMS
   sudo tar -C /opt/babacom-alpha -xpf secrets.tar
   sudo install -d -m 755 /opt/babacom-alpha/data
   sudo tar -C /opt/babacom-alpha/data -xpf synapse-data.tar
   ```

3. 只启动数据库，导入，再启动全部：

   ```sh
   cd /opt/babacom-alpha/app
   sudo docker compose --env-file /opt/babacom-alpha/alpha.env up -d postgres
   sudo docker compose --env-file /opt/babacom-alpha/alpha.env exec -T postgres \
       pg_restore -U synapse -d synapse --no-owner --exit-on-error < <备份目录>/synapse.pgdump
   sudo docker compose --env-file /opt/babacom-alpha/alpha.env up -d
   ```

4. 新主机的 IP 不同时，改 `livekit/livekit.yaml` 的 `node_ip` 和 DNS，再走“部署”的第 3、6 步。
5. 用已有账号登录，确认能看到历史消息。

## 回滚

```sh
cd /opt/babacom-alpha/app && sudo docker compose --env-file /opt/babacom-alpha/alpha.env down
# cat 而不是 cp：保留被 bind-mount 的 inode
sudo sh -c 'cat /opt/nch/Web/deploy/nginx.conf.before-babacom-alpha-<日期> > /opt/nch/Web/deploy/nginx.conf'
sudo docker exec web-web-1 nginx -t && sudo docker exec web-web-1 nginx -s reload
sudo systemctl disable --now babacom-alpha-backup.timer
for r in 7881/tcp 7882/udp 3478/udp 5349/tcp 30000:30100/udp; do sudo ufw delete allow "$r"; done
sudo ufw delete allow in on br-25934a311162 from 172.18.0.4 to 172.18.0.1 port 7880 proto tcp
```

数据、密钥和备份留在 `/opt/babacom-alpha` 与 `/var/backups/babacom-alpha`，确认不要后再删。

## 已知取舍

- lk-jwt-service 的应用服务注册与 fork 的 e2e 相同，`users` 命名空间是非独占的 `.*`。持有 `as_token` 的就能以任意本服用户身份调用 API，所以这个令牌只在 lk-jwt-service 和 Synapse 的密钥目录里。
- Synapse 用的是 develop 构建，因为 MatrixRTC 相关的 MSC 开关在 CI 里就是用它测的。
- LiveKit 用主机网络。TURN 中继经服务器的公网 IP 回到 SFU（2026-12-05 已验证服务器能访问自己的公网 IP）。
