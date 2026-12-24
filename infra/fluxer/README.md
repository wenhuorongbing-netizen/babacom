# Fluxer 部署

用官方镜像，不改源码。线上地址 <https://app.beidi.games>，服务器目录 `/opt/fluxer-trial`。

| 文件 | 作用 |
|---|---|
| `compose.yaml`（不入仓） | [官方发布页](https://github.com/fluxerapp/fluxer/releases)下载的原文件，版本号就在里面 |
| `compose.override.yaml` | 我们和官方不同的设置，另加 coturn（通话连不通时用的中继） |
| `fluxer.env.example`、`turnserver.conf.example` | 配置模板；真文件只在服务器上，权限 600 |
| `easy/` | 老人版网页，地址 <https://app.beidi.games/easy/>。里面的 `sounds/` 是“音效板”，地址 <https://app.beidi.games/easy/sounds/>；`looks/` 是“打扮”，地址 <https://app.beidi.games/easy/looks/>；`style/` 是几个网页共用的设计元素；`p2p.js` 让[私聊通话默认走直连](#私聊通话默认走直连)。需求见 [PRD](../../docs/PRD.md) |
| `easy.conf`、`looks-server.js` | 上面这些网页的 nginx 设置，和“打扮”的读和存 |
| `login.conf`、`login-server.js`、`login.env.example` | [Discord 登录](#discord-登录)服务的 nginx 设置、代码和配置模板 |
| `restart-coturn-on-renew.sh` | 装到 `/etc/letsencrypt/renewal-hooks/deploy/`，证书续期后重启中继 |

nginx 把 `app.beidi.games` 转给 `172.18.0.1:8763`，其中 `/easy/` 转给 `172.18.0.1:8764`，`/oidc/` 转给 `172.18.0.1:8765`，配置见 [`nginx.conf.example`](nginx.conf.example)。防火墙要放行 TCP 7881、5349，UDP 7882、3478、30000–30100。

## 架构

只用官方镜像，不 fork，不写同步脚本。每样东西只在一处改：

| 内容 | 在哪里改 |
|---|---|
| 版本、内存、端口、中继、备份时间 | 本目录，改完装到服务器 |
| 名字、外观、注册、上传和画质上限、直连 | Fluxer 管理后台，存在数据库里，随备份保存 |
| 图片和文件 | Cloudflare R2，设置在 `fluxer.env` |
| 账号、社区、频道、消息 | Fluxer 应用 |
| 网址转发和证书 | 服务器共用的 nginx 和 certbot |

官方没有的功能，先看能不能在后台打开，再等上游，不自己改源码。

```mermaid
flowchart LR
  U[网页或 Windows 应用] -->|网页、消息| N[nginx] --> F[Fluxer]
  U -->|语音、画面| F
  U -->|直接连不上时| T[coturn 中继] --> F
  F --> D[(数据卷和每日备份)]
  F -->|图片、文件| S[(Cloudflare R2)]
```

## 后台要改的默认值

这里只记和官方默认不同、并且有原因的项。

| 设置 | 改成 | 原因 |
|---|---|---|
| 登录方式 | 用户名 | 不收集邮箱。有了第一个账号就不能再改 |
| 社区数量 | 多个社区 | 每个人都能建自己的社区 |
| 注册 | 关闭，只发一次性链接 | [DECISIONS](../../docs/DECISIONS.md) 2026-12-23。用 Discord 登录的人不走这条，见 [Discord 登录](#discord-登录) |
| `max_attachment_file_size` | `52428800`（50 MiB） | 默认 500 MiB；上传要经过服务器，太大会占满带宽，也会很快用完 R2 每月 10 GB 的免费额度。2026-12-22 已改 |
| `feature_higher_video_quality` | 关 | 关掉后共享最高 720p、30 帧；开着时 9 人观看可能占满带宽 |
| `max_screen_share_bitrate` | `1500000`（1.5 Mbps） | 服务器上传只有约 20–30 Mbps，9 人看一路已经占掉大半。1.5 Mbps 的画质还没试过，看不清就调回 `2000000` |
| 直连（Peer-to-Peer Voice） | 打开，rollout 10000，最多 2 人 | 两个人的私信通话不占服务器带宽。双方会看到对方的 IP。直连不走 coturn，连不通要手动切换为标准通话。社区语音频道不要用，第 3 个人进不来 |
| 附件保留（Media Expiry） | 最短、最长都填 `90` 天，两个续期项都填 `1` 天 | [PRD](../../docs/PRD.md) 的要求。官方默认小文件留 3 年，而且快到期时有人看就再留 30 天 |

建好 BabaCom 社区后，把一个永久邀请码写进 `fluxer.env` 的 `FLUXER_AUTO_JOIN_INVITE_CODE`，新用户注册后就会自动加入。频道顺序把“闲聊”放第一，新人进来就能说话。

`fluxer.env` 里还关掉了“探索社区”（我们没有公开社区，点进去是空的），并让 IP 地址在 14 天不用后清掉。官方默认是最后使用的 IP 留 90 天，登录记录里的 IP 一直留着。

## 图片和文件

2026-12-22 起存在 Jack 的 Cloudflare R2，下载不收流量费。五个桶都是私有的，地域选亚太：

| 桶 | 放什么 |
|---|---|
| `babacom-files` | 发出去的图片、文件和头像 |
| `babacom-uploads` | 还没发出去的临时文件，1 天后自动删除 |
| `babacom-reports`、`babacom-exports` | 举报证据、个人数据导出 |
| `babacom-backups` | 留给异地备份，还没启用 |

密钥 `babacom-fluxer-files` 只能读写前四个桶，不能碰备份桶。朋友上传和下载都经过我们的服务器，不直接连 R2。

## 老人版

现在是 prototype，不是正式版。还差什么见 [PRD](../../docs/PRD.md)。

`easy/` 是几个静态文件，没有构建步骤，也不改 Fluxer。它用 Fluxer 网页版的登录，直接调用同一套接口，所以每次升级 Fluxer 后要打开它试一次收发消息和通话。`vendor/` 里是 LiveKit 官方的通话库 2.22.3，只去掉了末尾的 sourcemap 注释。

- 用手机的浏览器（不是微信）打开网址，加到主屏幕，再从图标进去登录一次。
- “设置”里可以选显示哪些聊天，选择只存在这台手机上。私聊只列最近 20 个。
- 页面开着但在后台时，`app.js` 自己提醒新消息和来电。页面关掉以后，由 Fluxer 用浏览器推送，`sw.js` 负责显示。用的是实例自己的密钥，不经过没开的那个手机推送中继。
- 页面关着时只提醒消息，不提醒来电，因为 Fluxer 只把来电推给它的手机应用。提醒哪些消息跟着这个人在 Fluxer 里的通知设置走，不看上面“设置”里的选择。
- 安卓 Chrome 的推送走 Google，国内不翻墙大概收不到；iPhone 要先加到主屏幕。这两样都没用真手机试过。
- 对方用 P2P 打来，在老人版接听后会自动改走服务器。
- 颜色只写在 `style/tokens.css`，所有网页都引用它。`custom.css`、`looks/looks.css` 和 `looks/looks.js` 是给 Fluxer 用的，引用不了，里面的色值要手动改成一样。
- `fluxer.js` 是老人版、音效板和打扮共用的：登录、接口、实时连接。`base.css` 只给老人版：大字和版式。`wide.js` 和 `wide.css` 给音效板和打扮用：版式、提示和出错重试。
- `style/parts.css`、`parts.js` 是按钮、图标、开关这些零件，`voice.js` 是声纹和四款头像框，由一个 `AnalyserNode` 的真实音量驱动。声纹每根上面的点是峰值：停 120 毫秒再落回来。音效板和打扮直接用它们。
- 零件样板和聊天主界面样板在 `samples/`，只给验收看，不传到服务器。声音是真的，人和消息是假的。在 `infra/fluxer/` 里运行 `python -m http.server`，再打开 `http://localhost:8000/samples/`。这样看的是系统字体，因为 Fluxer 的字体文件不在仓库里。
- `style/fonts.css` 用的是 Fluxer 自带的字体文件，升级 Fluxer 后文件名会变，要重抄一次；不抄就退回系统字体。
- “音效板”用的是 Fluxer 的“入场音效”，声音存在每个人自己的账号里。每人最多 8 个，每个最长 5 秒，每人每个频道 30 秒放 3 次，这些是 Fluxer 的限制。
- 音效板最下面的“按键声”默认关，只记在这台设备上，只有自己听得到。声音是 `wide.js` 现算的，没有音频文件。
- 改完把 `easy/` 传到服务器的 `/opt/fluxer-trial/easy`，不用重启。改了 `looks/looks.js`、`looks-server.js` 或 `easy.conf` 要重启 `easy` 容器。

## 私聊通话默认走直连

Fluxer 每次打私聊电话都弹窗问要不要用 P2P，没有记住选择的设置。`easy/p2p.js` 替本人选：打出和接听都直接走 P2P，约 15 秒连不通就自动改走服务器。nginx 把它加进 Fluxer 的每个网页，Fluxer 本身没改。

- 开关在 Fluxer 的“设置 → 语音和视频 → 通话中的行为 → 私聊通话走 P2P 直连”，默认开。存在 `bb_p2p` 这个 cookie 里，每台设备各设各的。
- 关掉后，自己打出的走服务器；别人用 P2P 打来时照常弹窗问。
- 只管私聊。社区语音频道不变。
- **Windows 应用没有这个开关，打电话还是会问**，按回车就是 P2P。它用自己带的网页文件，不经过 nginx。接听时可以勾“不再询问，始终同意”。
- 改完 `p2p.js` 传上去就行。每个人的浏览器有离线缓存，nginx 里加上这一行之后，第二次打开网页才生效。
- 要关掉：删掉 nginx 里 `sub_filter` 那一行并重新载入，Fluxer 就恢复成每次都问。

## 打扮

头像框、铭牌、徽章和资料卡特效，每个人在网页上自己选。Fluxer 没有这些功能，我们用样式做：

1. 选项存成 `/opt/fluxer-trial/looks/<用户号>.json`，只收 `looks.js` 里列出的选项。
2. `/easy/looks/all.css` 把所有人的选择变成一份样式。
3. 后台“自定义 CSS”的第一行 `@import url("/easy/looks/all.css");` 让大家的 Fluxer 都加载它。删掉这一行，全部打扮就关掉了。
4. Windows 应用会去掉 `@import`。所以 nginx 把 `/.well-known/fluxer`（Fluxer 的公开信息，里面有自定义 CSS）也转给 `easy` 容器，由它把第 3 步那一行换成样式本身。那一行要一字不差才换得掉。容器出错或超过 2 秒没回应时，nginx 直接用 Fluxer 的原文。

新机器第一次启动前，先在 `/opt/fluxer-trial` 里执行 `install -d -m 700 -o 101 -g 101 looks`。这个目录要归 nginx 用户，否则谁都存不了。

存之前，服务器拿登录令牌问 Fluxer“这是谁”，所以只能改自己的。令牌不保存，也不写日志。

已知限制：

- 别人最多等 5 分钟才看到新的打扮，因为 Fluxer 每 5 分钟重新读一次公开信息。刷新可以马上看到。
- Windows 应用只用它的过滤代码验证过，没在装好的应用里看过。
- Fluxer 里只有 CSS，拿不到音量。所以聊天里的头像框是静止的淡光，说话时变亮。跟着音量动的只在打扮网页和老人版的通话里。
- 语音频道列表那一行没有用户号，只能认头像网址。没传过头像的人，那一行不变。
- 样式靠 Fluxer 写在页面上的 `data-flx` 记号找位置，升级 Fluxer 后要看一眼还在不在。
- 资料卡特效在卡片打开时放一次，约 1 秒，然后停住。系统里开了“减少动态效果”的人只看到停住的样子。
- 发 🎆 作回应，那条消息的回应会放大，描一圈钛金。

## Discord 登录

Fluxer 只能接一个 OpenID Connect 登录服务，不能直接接 Discord。`login` 容器夹在中间：对 Fluxer 是登录服务，对上游用 Discord 登录。它没有数据库，也不存文件；邮箱和 Discord 的令牌用完就丢。Discord 的授权页会写要读取邮箱，只为了看邮箱验证过没有。

**谁能进：** 在指定的 Discord 服务器里、通过了那里的入群验证，并且 Discord 邮箱验证过。Fluxer 见到新的人会直接建账号，**注册关着也一样**，所以把关只在这里：

- 在那个 Discord 服务器里能建邀请的人，都能让别人拿到 BabaCom 账号。那边不要有公开的或永久的邀请链接，“创建邀请”的权限只给信得过的人。
- 进来过一次，账号就一直在，还能自己设密码。之后把人移出 Discord 服务器，只挡住下一次用 Discord 登录；要请出去，还要在 Fluxer 后台处理那个账号。
- 想更严，就在 `login.env` 里加一行 `FLUXER_SSO_AUTO_PROVISION=false`：只有已经关联过 Discord 的账号能用 Discord 登录，新的人仍然要一次性链接。

**怎么认人：** 只认 Discord 的用户号，不看邮箱和用户名。已经有账号的人要先登录，在“设置 → 账号 → 登录信息”里关联 Discord；不关联就直接点“用 Discord 登录”，会多出一个新账号。

**前提：** 后台的登录方式是“用户名”（现在就是）。改成邮箱登录的话，Fluxer 会向登录服务要邮箱，这里不给，就登录不了。

### 打开

1. 打开 [Discord 开发者后台](https://discord.com/developers/applications)，新建一个应用。在 OAuth2 页的 Redirects 里填 `https://app.beidi.games/oidc/discord`，保存。记下 Client ID，再点 Reset Secret 拿到 Client Secret。
2. 在 Discord 的“设置 → 高级”里打开开发者模式，右键那个 Discord 服务器，复制服务器 ID。
3. 把 `compose.override.yaml`、`login.conf`、`login-server.js` 传到 `/opt/fluxer-trial`。把 `login.env.example` 复制成 `login.env`，权限 600，填好四个 `CHANGE_ME`。
4. 先在服务器上执行 `curl -sS -o /dev/null -w '%{http_code}\n' https://discord.com/api/v10/gateway`。不是 200 就停下：服务器连不上 Discord，这个功能用不了。
5. 执行 `up -d`（完整命令见[常用命令](#常用命令)），Fluxer 会重启一次。`env_file` 的写法要 Docker Compose 2.24 以上。
6. 按 [`nginx.conf.example`](nginx.conf.example) 把 `/oidc/` 那一段加进服务器的 nginx，检查后重新载入。`X-Forwarded-For` 那一行不能少：登录服务靠它按 IP 限速。
7. 等一分钟，`https://app.beidi.games/api/v1/auth/sso/status` 应该写着 `"enabled":true`。再用一个在服务器里的和一个不在服务器里的 Discord 账号各试一次。

### 关掉和撤掉

- **关掉：** 把 `login.env` 里的 `FLUXER_SSO_ENABLED` 改成 `false`，再 `up -d`。登录页的按钮会消失，用户名和密码照常能用，已经登录的人不会掉线。`login` 容器还开着，但没人能用它登录。
- **撤掉：** 删掉 `login.env`、nginx 里 `/oidc/` 那一段，以及 `compose.override.yaml` 里的 `login` 服务、`env_file` 和 `extra_hosts` 两行，再执行 `up -d --remove-orphans`。最后在 Discord 后台删掉那个应用。
- 只用 Discord 登录的人没有密码。关之前请他们用 Discord 重新登录一次，10 分钟内在“设置 → 账号 → 登录信息”里点“设置密码”，否则要由管理员重置才能再进来。
- `login.env` 里 `FLUXER_SSO_` 开头的几项只是初始值。在 Fluxer 管理后台改过单点登录设置的话，后台的值优先，所以这几项只在 `login.env` 里改。

### 已知限制

- 登录服务停掉时，登录页和密码登录不受影响，但按钮还在，点了会看到 502。
- 重启登录服务，正登录到一半的人要重新点一次。
- 同一个 IP 每分钟最多点 30 次，可以连点 10 次，超了是 429。登录到一半的记录最多留 10 分钟，一共 1 MB；被人灌满时，偶尔有一次点登录会得到 500，再点一次就好。
- `login.env` 由 Fluxer 和登录服务一起读，两个容器都看得到对方的密钥。`FLUXER_SSO_ALLOW_PRIVATE_ADDRESSES=true` 让 Fluxer 不再检查登录服务的地址是不是内网地址，所以 `FLUXER_SSO_ISSUER` 只能指向自己的登录服务。
- 打开 Discord 登录页的是朋友自己的浏览器，所以朋友也要能连上 Discord。
- `FLUXER_SSO_ISSUER` 和 `login-server.js` 里 `discord:` 这个前缀，有人用过以后就不能改，否则所有人都对不上原来的账号。

以后加 QQ 或微信要改四处：`authorize` 先给一个让人选的页面，再按选的送去对应的上游；照 `discord` 再写一个回调，用自己的前缀；`login.conf` 加这个回调的地址；`login.env` 加它的密钥。Fluxer 一个账号只能关联一个外部身份，所以同一个人不能既关联 Discord 又关联 QQ，除非到时让登录服务自己记住谁是谁。

## 检查

`https://app.beidi.games/_health` 和 `/api/v1/_health` 都应返回 200。硬盘剩余低于 4 GB 就先清理，再继续用。

## 常用命令

在服务器上用 root 执行，先 `cd /opt/fluxer-trial`：

```sh
docker compose -f compose.yaml -f compose.override.yaml up -d        # 启动或应用新配置
docker compose -f compose.yaml -f compose.override.yaml up -d --force-recreate coturn  # 改过 turnserver.conf 后必须执行
docker exec fluxer-trial-fluxer-1 fluxerd ps                         # 各组件状态
(umask 077; docker exec fluxer-trial-fluxer-1 fluxerd backup --out - > <备份文件>)          # 立即备份
docker exec -i fluxer-trial-fluxer-1 fluxerd restore --check - < <备份文件>                 # 检查备份能否恢复
```

每天北京时间 07:00 自动备份，留 3 份，放在数据卷的 `backups/`。备份里有全部密钥，不要外传。**备份不含图片和文件**，它们只在 R2 里有一份。备份和数据在同一块硬盘上，**还没有异地副本**，硬盘坏了会一起丢。手动备份不会自动清理，用完要自己删。

恢复会覆盖现有数据，步骤见[官方说明](https://docs.fluxer.com/operator/backups/#restore)。2026-12-22 在同一台服务器的隔离容器里演练过一次：17 秒恢复完，账号和设置的条数与线上一致。

升级：先备份，再换成新版官方 `compose.yaml`，然后 `up -d`。升完执行 `node after-upgrade.mjs https://app.beidi.games`，它不登录，只看字体、`/easy/` 页面和 `data-flx` 记号还在不在；收发消息和通话仍要自己试。先确认硬盘至少有 8 GB 空闲，新旧镜像会同时占地方。[升级说明](https://docs.fluxer.com/operator/upgrades/)

## 退回旧 BabaCom

1. 停掉本目录的服务：`docker compose -f compose.yaml -f compose.override.yaml stop`，再执行 `systemctl disable --now fluxer-check.timer fluxer-backup-offsite.timer`，否则它们会一直报错。GitHub 上的 monitor 工作流也要停用。
2. 在 `/opt/nch/Web/deploy/nginx.conf` 里，只把 `app.beidi.games` 的 443 那一段换成 `nginx.conf.before-fluxer-trial-20261222` 里的同一段。**不要整份写回**：2026-12-24 核对时两份已经差 374 行，旧的那份没有 `cinema.beidi.games`，写回去会弄坏别的网站。先备份，用 `cat` 写回，不要用 `mv`，否则容器看不到改动。再执行 `docker exec web-web-1 nginx -t`，通过后才执行 `docker exec web-web-1 nginx -s reload`。
3. 在 `/etc/letsencrypt/renewal-hooks/deploy/` 里删掉 `restart-coturn-on-renew.sh`，再放回旧的：`cp -p /opt/fluxer-trial/restart-livekit-on-renew.sh.before-fluxer-20261222 /etc/letsencrypt/renewal-hooks/deploy/restart-livekit-on-renew.sh`。
4. 启动旧服务和它的备份：

   ```sh
   docker compose --project-directory /opt/babacom-alpha/app -f /opt/babacom-alpha/app/compose.yaml --env-file /opt/babacom-alpha/alpha.env start
   systemctl start babacom-alpha-backup.timer
   ```
