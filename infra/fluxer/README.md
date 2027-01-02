# Fluxer 部署

用官方镜像，不改源码。线上地址 <https://app.beidi.games>，服务器目录 `/opt/fluxer-trial`。需求见 [PRD](../../docs/PRD.md)。

**出事了先看：** [检查](#检查)、[常用命令](#常用命令)、[退掉一次更新](#退掉一次更新)、[恢复](#备份和恢复)。

**改网页先看：** [小程序](docs/apps.md)、[打扮](docs/looks.md)、[老人版、音效板和设置里的几项](docs/easy.md)、[Discord 登录](docs/login.md)、[语音服务器和私聊直连](docs/voice.md)、[Windows 壳](../apps/windows/README.md)、[桌面版](../apps/desktop/README.md)。

| 文件 | 作用 |
|---|---|
| `compose.yaml`（不入仓） | [官方发布页](https://github.com/fluxerapp/fluxer/releases)下载的原文件，版本号就在里面 |
| `compose.override.yaml` | 我们和官方不同的设置，另加四个容器：`coturn`（通话连不通时用的中继）、`easy`、`apps`、`login` |
| `fluxer.env.example`、`turnserver.conf.example`、`login.env.example`、`apps.env.example` | 配置模板；真文件只在服务器上，权限 600 |
| `nginx.conf.example` | 服务器共用的 nginx 里，属于我们的那一段 |
| `easy/`、`easy.conf`、`looks-server.js` | 我们的网页，它们的 nginx 设置，“打扮”的读和存。`easy/` 里的文件谁都能下载 |
| `noise-model.mjs` | 下载电脑上通话降噪用的模型和运行库，放进 `easy/noise/model/` |
| `fonts.mjs` | 下载大家能挑的[界面和名字的字体](docs/looks.md#字体图标和铃声)，放进 `easy/fonts/` |
| `apps-server.js`、`apps-pack.mjs`；`login.conf`、`login-server.js` | 小程序的中继和打包；Discord 登录服务 |
| `check.sh`、`backup-offsite.sh`、`backup-apps.sh`、`fluxer-*.service`、`fluxer-*.timer` | 每小时[检查](#检查)，每天[备份](#备份和恢复)，和它们的[定时任务](#装定时任务) |
| `keep-old.sh` | 上线前[留一份旧文件](#退掉一次更新)，只留最新 3 份 |
| `after-upgrade.mjs` | 上线或升级后在自己电脑上查一遍。`easy/` 的每个文件都和网上的比，约 1 分半，下载约 115 MB，别在大家通话时跑 |
| `restart-coturn-on-renew.sh` | 装到 `/etc/letsencrypt/renewal-hooks/deploy/`，证书续期后重启中继 |
| `voice-node/` | 斯德哥尔摩那台[只跑语音的服务器](docs/voice.md#装一台只跑语音的服务器)的设置模板 |
| [`copy.md`](copy.md)、[`theme/`](theme/README.md) | 建社区时要贴的文字；图标、主题色和界面样式 |
| `samples/`、`apps-test/`、`*.test.mjs` | 样板和测试，不传到服务器 |

nginx 把 `app.beidi.games` 转给 `172.18.0.1:8763`，其中 `/easy/` 转给 `172.18.0.1:8764`，`/oidc/` 转给 `172.18.0.1:8765`。`easy` 容器再把 `/easy/play/` 转给小程序的中继 `apps`。语音和画面不经过 nginx，直接连 Fluxer，连不上时走 `coturn`。防火墙要放行 TCP 7881、5349，UDP 7882、3478、30000–30100。

## 架构

为什么这么搭，看[架构](../../docs/ARCHITECTURE.md)。官方没有的功能，先看能不能在后台打开，再用样式或自己的网页做，不改源码，也不写同步脚本。每样东西只在一处改：

| 内容 | 在哪里改 |
|---|---|
| 版本、内存、端口、中继、备份时间 | 本目录，改完装到服务器 |
| 名字、外观、注册、上传和画质上限、直连 | Fluxer 管理后台，存在数据库里，随备份保存 |
| 图片和文件 | Cloudflare R2，设置在 `fluxer.env` |
| 账号、社区、频道、消息 | Fluxer 应用 |
| 网址转发和证书 | 服务器共用的 nginx 和 certbot |

## 后台要改的默认值

| 设置 | 改成 | 原因 |
|---|---|---|
| 登录方式 | 用户名 | 不收集邮箱。有了第一个账号就不能再改 |
| 社区数量 | 多个社区 | 每个人都能建自己的社区 |
| 注册 | Closed，保留 Admin registration URLs | 防垃圾账号。没有链接就不能注册，[Discord 登录](docs/login.md)也不会建账号 |
| `max_attachment_file_size` | `52428800`（50 MiB） | 默认 500 MiB；上传要经过服务器，太大会占满带宽，也会很快用完 R2 每月 10 GB 的免费额度 |
| `feature_higher_video_quality` | 关 | 关掉后共享最高 720p、30 帧；开着时 9 人观看可能占满首尔的带宽。欧洲那台由 `easy/region.js` 在网页里放开，见[换语音服务器](docs/voice.md#通话时换服务器) |
| `max_screen_share_bitrate` | `1500000`（1.5 Mbps） | 服务器上传只有约 20–30 Mbps，9 人看一路已经占掉大半。本机模拟能到 720p、约 28 帧，真实游戏里的字还没人看过，看不清就调回 `2000000` |
| 直连（Peer-to-Peer Voice） | 打开，rollout 10000，最多 2 人 | 两个人的私信通话不占服务器带宽。双方会看到对方的 IP。直连不走 coturn，连不通时网页版自动改走服务器，官方 Windows 应用要手动点“更多选项”里的“切换到标准通话”。社区语音频道不要用，第 3 个人进不来 |
| 附件保留（Media Expiry） | 最短、最长都填 `90` 天，两个续期项都填 `1` 天 | [PRD](../../docs/PRD.md) 的要求。官方默认小文件留 3 年，而且快到期时有人看就再留 30 天 |

建好 BabaCom 社区后，把一个永久邀请码写进 `fluxer.env` 的 `FLUXER_AUTO_JOIN_INVITE_CODE`，新用户注册后就会自动加入。频道顺序把“闲聊”放第一，新人进来就能说话。

`fluxer.env` 里还关掉了“探索社区”（我们没有公开社区，点进去是空的），并让 IP 地址在 14 天不用后清掉。官方默认是最后使用的 IP 留 90 天，登录记录里的 IP 一直留着。

## 管理页

<https://app.beidi.games/easy/admin/>，电脑和手机都能开，用的是你在聊天里的登录。会改东西的按钮都先说后果，确认了才做：

| 页签 | 能做什么 |
|---|---|
| 总览 | 等你处理的事：注册申请、举报、停了的语音服务器、失败的后台任务、多出来的管理员和接口密钥。下面是人数、社区、在线和通话 |
| 邀请 | 写上给谁，点“生成邀请链接”，复制后私下发。默认一条注册一个人、7 天有效，注册完直接进社区，要改就点“修改”。处理等同意的人，替不会注册的人建账号，改注册方式，作废一条或停用全部链接 |
| 成员 | 找人、排序、筛选，选几个人一起处理。点开一个人：重设密码、关两步验证、删通行密钥、退出所有设备、改用户名、单独发系统私信、进出社区、清掉不合适的头像和简介、给徽章、删好友关系、看改名和处理记录、警告、停用、不许私信、撤销处理、清空消息、删除账号 |
| 社区 | 建社区、加人、移出、封禁和解封、换主人、改名、清昵称、看和删社区邀请、暂停邀请、改通知、删表情和贴纸、看谁改过什么、重新加载、解散 |
| 举报 | 看被举报的原话，删掉那条消息，记下处理结果。举报的人会收到一条系统消息 |
| 服务器 | 自动检查的结果、硬盘还剩多少、上次 Fluxer 备份的时间、小程序存档占多少、多少人在线。让一台语音服务器暂停接新通话，限制它的人数。在聊天顶上挂一句通知，给所有人发系统私信，看和取消后台任务，重建搜索，重新加载所有社区，作废接口密钥 |
| 设置 | 站点名字和图标，能不能私信、加好友、自己建社区，消息长度和文件大小这些上限，徽章，不许出现的词、网址和 IP |
| 记录 | 管理员改过什么，可以只看关于一个人的。Fluxer 自己记的，这里只是翻成中文 |

- 只有站长能用，也就是有 Fluxer 全部管理权限的账号，现在只有 Jack 的。别人打开只有一句“这一页只有站长能用”。由 Fluxer 判断，页面里没有密钥，也没有自己的后端。
- 这一页不能给别人管理权限，只能收回。多出一个管理员或一个接口密钥，总览会提醒。
- 入口在[设置](docs/easy.md#设置里的几项)里，只有站长看得见。藏起来只是省得别人误点，不是保护。
- 停用和警告必须写一句说明，对方会看到。自己和别的管理员不能停用、警告、删除，要先收回他的权限。
- 清空消息、删除账号、解散社区要照着打一遍名字。删除账号默认等 14 天，这期间可以取消；不是因为犯规删的，本人重新登录也会取消。发过的消息会留着，要另外清空。社区主人要先换主人才能删。
- 看一个社区的封禁名单和邀请，要你自己在那个社区里有权限。没有的话看不到名单，但能解封。
- 故意没做：看别人的私聊、用别人的身份登录、建接口密钥、导出个人数据。
- 发公告、建频道在聊天里做。存储、邮件、登录方式在官方后台 `/admin` 做。重启、备份、升级只能登录服务器做，这样管理员账号被盗也动不了服务器。
- 注册链接和社区邀请是两回事：社区邀请只能让已有账号的人进社区，没有账号的人要发注册链接。

## 图片和文件

存在 Jack 的 Cloudflare R2，下载不收流量费。五个桶都是私有的，地域选亚太：`babacom-files` 放发出去的图片、文件和头像；`babacom-uploads` 放还没发出去的临时文件，1 天后自动删除；`babacom-reports` 放举报证据；`babacom-exports` 放个人数据导出；`babacom-backups` 放加密的[异地备份](#异地备份)。

密钥 `babacom-fluxer-files` 只能读写前四个桶，不能碰备份桶。朋友上传和下载都经过我们的服务器，不直接连 R2。

## 上线

服务器上的命令都用 root 执行，先 `cd /opt/fluxer-trial`。`up -d` 的完整命令见[常用命令](#常用命令)。

1. 先照[退掉一次更新](#退掉一次更新)备份，留一份旧文件。
2. 新机器，或者第一次装打扮和小程序，先建两个目录：`install -d -m 700 -o 101 -g 101 looks apps-data`。它们要归 101（容器里的用户），否则谁都存不了。
3. 没取过 A Dark Room 的游戏文件，先[取一次](docs/apps.md#a-dark-room)。没取过字体，或者 `fonts.mjs` 里加了新的，先执行 `node fonts.mjs`，再把 `easy/fonts/` 里新的文件夹传上去，不然挑哪款都说没取到。没取过降噪模型，先执行 `node noise-model.mjs`，再传 `easy/noise/`，最后传 `p2p.js`；想退回原来的降噪，把旧的 `p2p.js` 传回去就行。Windows 壳的 zip 和安装程序[照它的说明](../apps/windows/README.md#发新版)放好。
4. 按顺序传，改了什么传什么：

   | 改了 | 传完做什么 |
   |---|---|
   | `apps-server.js`、`easy/apps/sdk.js` | 重启 `apps`。先换它再换网页：新网页配旧中继开不了房间 |
   | `login.conf`、`login-server.js` | 重启 `login` |
   | `compose.override.yaml`、`fluxer.env`、`login.env`、`apps.env` | `up -d`。compose 那份先和服务器上的比一遍，服务器上多出来的行要留着 |
   | `turnserver.conf` | 强制重建 `coturn` |
   | `easy/` 的其他文件 | 不用重启 |
   | `easy.conf`、`looks-server.js`、`looks/looks.js`、`looks/sets/` 里的 `.js` | 重启 `easy` |
   | nginx 那一段 | [改 nginx](#改-nginx) |

5. 在自己电脑上执行 `node after-upgrade.mjs https://app.beidi.games`，再登录发一条消息。

- **`apps-server.js`、`login.conf`、`login-server.js`、`easy.conf`、`looks-server.js` 和 `easy/apps/` 没传齐，不要 `up -d`**：少一个文件，Docker 会在那个位置建一个空目录，容器起不来，要先删掉那个目录再传。不用 Discord 登录也要传，没有 `login.env` 它什么都不做。第一次装时还没有 `apps` 和 `login` 容器，前两行不用重启，`up -d` 会建。
- 不要删掉 `easy/` 再传，盖上去就行：`check.sh` 会往里面写 `status.txt`，浏览器里存着的旧网页也还要用旧文件。
- nginx 里 `sub_filter` 那行给 Fluxer 的每个网页加上我们的脚本。删掉哪个，哪个功能就关掉，比如删掉 `apps/loader.js`，聊天里就没有小程序的入口；删掉 `p2p.js`，设置里我们的那几项也会没有。

### 升级 Fluxer

一直跟着官方最新版走（[A16](../../docs/ARCHITECTURE.md#a16-跟着官方最新版每次先在测试站试)）。看有没有新版：

```sh
docker exec fluxer-trial-fluxer-1 fluxerd version --check
```

`fluxer.env` 里写 `FLUXER_UPDATE_CHECK=true`，Fluxer 就每天自己看一次，有新版时在官方后台的 Users 页顶上提示。

1. 先在测试站（自己电脑上的一份 Fluxer，用测试数据）升级，执行 `node after-upgrade.mjs <测试站网址>`。官方改了名字的，先改好我们的代码。
2. 硬盘至少有 8 GB 空闲，新旧镜像会同时占地方。
3. **首尔和斯德哥尔摩都没有人在通话再升。** 重启时大家会断开十几秒，走首尔的通话会断。只查首尔不够，欧洲的朋友多半在斯德哥尔摩。
4. 照[退掉一次更新](#退掉一次更新)留一份旧文件，再备份。改 `compose.yaml` 里 `image:` 那一行的版本号，再 `up -d`。Fluxer 启动时会自己再备份一次。[官方说明](https://docs.fluxer.com/operator/upgrades/)
5. 换上改好的 `easy/` 文件。`custom.css` 改过的话，马上到官方后台的 Custom CSS 粘贴新的，不然登录页可能看不清字。
6. 桌面版也[跟着升级](../apps/desktop/README.md#官方升级时)。

退回去：改回旧版本号启动，恢复升级前的备份，再把旧的 `easy/` 文件盖回去。升级后发的消息会丢。

升完执行 `node after-upgrade.mjs https://app.beidi.games`。它不登录，也不改东西（开着 Discord 登录时，会拿一个假的登录码走一遍）。它查不了的自己试：网页版和老人版的收发消息、通话，[自动建号是不是真的关着](docs/login.md#自动建号是不是真的关着)，[Windows 壳](../apps/windows/README.md)的按住说话和通知。

### 升级 nginx、Node 和 coturn

这三个镜像写死了版本和摘要，不会自己更新。每次升级 Fluxer 时顺便看一眼：[nginx 的漏洞公告](https://nginx.org/en/security_advisories.html)里，我们的版本在不在受影响的范围；Node 和 coturn 有没有新版。

1. nginx 用偶数的稳定版，比如 1.30；奇数的不要用。查新版的摘要：`docker buildx imagetools inspect nginx:1.30.9-alpine`，抄 `Digest` 那一行。
2. 改 `compose.override.yaml` 里的版本和摘要，走 PR。
3. 上线前，把改好的文件先传成 `compose.new.yaml`（直接盖掉旧的，就没有旧文件可留了），用线上的设置试新镜像，两个都要通过：

   ```sh
   for c in easy login; do docker compose -f compose.yaml -f compose.new.yaml run --rm --no-deps $c nginx -t || echo "$c 不行"; done
   rm compose.new.yaml
   ```

4. 照[上线](#上线)做，用 `up -d`，`restart` 不会换镜像。换到哪个容器，哪个就断几秒：

   | 容器 | 断的是 |
   |---|---|
   | `easy` | 老人版、打扮、音效板、小程序，和网页里我们加的功能 |
   | `apps`（Node） | 小程序 |
   | `login` | Discord 登录 |
   | `coturn` | 走中继的通话 |

5. 再试一次存打扮、开小程序和 Discord 登录：`nginx -t` 只查设置，查不出这些。

### 改 nginx

我们的那一段在服务器共用的 `/opt/nch/Web/deploy/nginx.conf` 里，照 [`nginx.conf.example`](nginx.conf.example) 改，别的网站的不要动。先备份。写回用 `cat`，不要用 `mv`，否则容器看不到改动。`nginx -t` 通过才会重新载入：

```sh
cp -a /opt/nch/Web/deploy/nginx.conf nginx.conf.before-$(date +%Y%m%d%H%M)
cat <改好的文件> > /opt/nch/Web/deploy/nginx.conf
docker exec web-web-1 nginx -t && docker exec web-web-1 nginx -s reload
```

## 检查

[`check.sh`](check.sh) 每小时检查一次，查什么、到多少算不正常都写在脚本里。结果写到 <https://app.beidi.games/easy/status.txt>，谁都能打开，所以只写 ok 或 bad、时间和管理页要显示的几个数。硬盘剩余低于 10 GB 就报警，这时还够升级 Fluxer，尽快清理。

立即检查：`/opt/fluxer-trial/check.sh`，有 WARN 时退出码是 1。看上次结果：`journalctl -u fluxer-check -n 40`。

GitHub 上的 [`monitor`](../../.github/workflows/monitor.yml) 设的是每 3 小时看一次网站和这个结果，有问题就失败，GitHub 发邮件。GitHub 经常跳过，2026-12-26 到 12-28 实际隔 4 到 10 小时才跑一次，所以站坏了可能半天后才收到邮件。问题没解决时每次都会再发，一天最多 8 封。收到邮件后：

1. 点开邮件里的运行记录，看红色那一行。
2. “网站打不开”：先自己打开网站试；打不开就到腾讯云控制台看服务器是否在运行。
3. 其他情况：在服务器上执行 `journalctl -u fluxer-check -n 40`，看 WARN 那几行。
4. 修好后执行 `systemctl start fluxer-check`，再执行 `gh workflow run monitor.yml --repo wenhuorongbing-netizen/babacom` 确认变绿。

邮件只发给最后改 cron 那一行的人；停用后重新启用的，发给启用的人。仓库 60 天没有活动，GitHub 会停掉它，要在 Actions 页面手动启用。[官方说明](https://docs.github.com/en/actions/concepts/workflows-and-actions/notifications-for-workflow-runs)

## 常用命令

在服务器上用 root 执行，先 `cd /opt/fluxer-trial`：

```sh
docker compose -f compose.yaml -f compose.override.yaml up -d        # 启动或应用新配置
docker compose -f compose.yaml -f compose.override.yaml restart easy # 重启一个容器，也可以是 apps、login
docker compose -f compose.yaml -f compose.override.yaml up -d --force-recreate coturn  # 改过 turnserver.conf 后必须执行
docker exec fluxer-trial-fluxer-1 fluxerd ps                         # 各组件状态
(umask 077; docker exec fluxer-trial-fluxer-1 fluxerd backup --out - > <备份文件>)          # 立即备份
docker exec -i fluxer-trial-fluxer-1 fluxerd restore --check - < <备份文件>                 # 检查备份能否恢复
```

## 备份和恢复

| 什么 | 什么时候（北京时间） | 放在哪 | 留多久 |
|---|---|---|---|
| Fluxer：账号、消息、后台设置 | 每天 07:00 | 数据卷的 `backups/` | 3 份 |
| 小程序的房间和存档 | 每天 07:10 | `/opt/fluxer-trial/apps-backups/` | 3 份 |
| 最新的一份 Fluxer 备份，加配置文件 | 每天 07:10 | R2 的 `babacom-backups`，加密 | 30 天，桶的 `delete-after-30-days` 规则删 |

- Fluxer 的备份里有它自己生成的密钥和所有消息，不要外传。手动备份不会自动清理，用完要自己删。
- **备份不含图片和文件**，它们只在 R2 里有一份，丢了以后消息还在，图片打不开。
- 备份时 Fluxer 会停约 7 秒，正在打的电话会断。

**恢复 Fluxer** 会覆盖现有数据，备份之后的消息会丢。先做一次备份，再执行，约 20 秒。[官方说明](https://docs.fluxer.com/operator/backups/#restore)里的容器名是 `fluxer`，我们的是 `fluxer-trial-fluxer-1`，不要照抄：

```sh
docker compose -f compose.yaml -f compose.override.yaml stop fluxer
docker compose -f compose.yaml -f compose.override.yaml run --rm -T fluxer restore - < <备份文件>
docker compose -f compose.yaml -f compose.override.yaml up -d
```

### 小程序的备份

恢复：先停掉 `apps` 容器，把现在的 `apps-data` 改个名字留着，用 root 在 `/opt/fluxer-trial` 里执行 `tar --numeric-owner -xpzf apps-backups/<包>`，再启动。备份以后走的步和存的档会没有，备份以后删掉的房间会回来，开着的网页要重新打开。

### 异地备份

`backup-offsite.sh` 传两个文件，传完核对大小。`….tar.zst.age` 是 Fluxer 的数据。`….config.tar.age` 是配置：两份 compose 文件、所有 `.env`、`.conf`、`.js` 和 `.sh`、`easy/`、大家选的打扮 `looks/`、共用的 `nginx.conf` 和备份密钥。不在里面的：小程序的房间和存档、`geoip/`、定时任务和界面字体 `easy/fonts/`。

用 `age` 加密，钥匙是 Jack 电脑上登录这台服务器的 SSH 公钥，**只有那台电脑上的私钥能解开**。服务器和那台电脑同时坏掉，备份就打不开了。

换服务器或换密钥时，把 R2 密钥 `babacom-backup-upload`（只能读写这个桶）按 `<Access Key ID>:<Secret Access Key>` 写成一行，存到 `/opt/fluxer-trial/backup-r2.key`（权限 600）。

### 装定时任务

`check.sh`（权限 755）、`backup-apps.sh`、`keep-old.sh`（权限 700）和 `backup-offsite.sh`（也要能执行）传到 `/opt/fluxer-trial`，`fluxer-*.service` 和 `fluxer-*.timer` 传到 `/etc/systemd/system/`，再执行：

```sh
systemctl daemon-reload && systemctl enable --now fluxer-check.timer fluxer-backup-offsite.timer
systemctl start fluxer-backup-offsite.service; journalctl -u fluxer-backup-apps -u fluxer-backup-offsite -n 20   # 马上备份小程序、传异地，看结果
```

### 换机器恢复

第 1、3、4 步还没有在新机器上走过。小程序的房间和存档不在异地，旧机器读不出来就没了；读得出来，就把 `apps-data/` 一起搬过去。

1. 新机器装好 Docker、`age` 和 nginx，放行 TCP 80、443 和[文件表](#fluxer-部署)下面列的端口。
2. 从 R2 下载名字开头相同的两个 `.age` 文件，在有私钥的电脑上解密，传到新机器的 `/opt/fluxer-trial`，再执行 `tar -xf config.tar`：

   ```sh
   age -d -i <SSH 私钥> <文件>.tar.zst.age > fluxer.tar.zst
   age -d -i <SSH 私钥> <文件>.config.tar.age > config.tar
   ```

3. 改 IP：`fluxer.env` 的 `FLUXER_LIVEKIT_NODE_IP`，`turnserver.conf` 的 `listening-ip`、`relay-ip`、`external-ip` 和第一行 `allowed-peer-ip`。新机器的 Docker 网关不是 `172.18.0.1` 时，`compose.override.yaml` 和 nginx 里也要改。
4. 把 `app.beidi.games` 和 `rtc.beidi.games` 的 DNS 指到新机器，申请两张证书（要在第 5 步启动之前，不然 Docker 会建出空文件夹，中继没有证书），照 `nginx.conf.example` 配好 nginx。解出来的 `nginx.conf` 是整台旧服务器的，只抄 `app`、`rtc` 两段和它们用到的三个 `map`：`$babacom_alpha_connection`、`$fluxer_encoding`、`$fluxer_etag`。少一个，nginx 起不来。把 `restart-coturn-on-renew.sh` 装到 `/etc/letsencrypt/renewal-hooks/deploy/`。网站的证书续期后 nginx 也要重新载入，现在靠同一个目录里的 `reload-web-nginx.sh`，它属于共用的 nginx，不在仓库里；新机器上要自己放一个，内容就是重新载入 nginx 的那条命令。
5. 把字体传回去：在仓库的 `infra/fluxer` 里执行 `node fonts.mjs`，把 `easy/fonts/` 传到新机器；再执行 `node noise-model.mjs`，把 `easy/noise/` 也传过去。再恢复：`docker compose -f compose.yaml -f compose.override.yaml run --rm -T fluxer restore - < fluxer.tar.zst`。没有搬来 `apps-data/` 就照[上线](#上线)第 2 步建空的。最后 `up -d`。
6. 备份不含搜索索引：在管理后台打开 Search Index，点 Reindex everything，否则搜不到旧消息。
7. 用自己的账号登录，看一条旧消息和一张旧图片，再发一条新消息。都行才算恢复成功。
8. 删掉解密出来的文件，再[装定时任务](#装定时任务)和[位置数据](docs/voice.md#位置数据)。

## 退掉一次更新

只退我们自己的文件，Fluxer 的版本不动。上线前先[手动备份](#常用命令)一次，挑没人的时候：Fluxer 会停约 7 秒。再执行 `./keep-old.sh`，留一份旧文件。它会打印目录名，比如 `before-20270102150405`。

它只留最新 3 份，更早的自动删。想一直留着的，在名字里加字，比如 `before-audit-…`，它就不会动；这种要自己记得删。

要退的时候，`B` 写成那个目录，按顺序做：

1. nginx 换回去。先 `diff $B/nginx.conf /opt/nch/Web/deploy/nginx.conf`：只有我们那几行不同，才整份写回，照[改 nginx](#改-nginx)，`<改好的文件>` 写 `$B/nginx.conf`；别的网站也改过，就只改回 `app.beidi.games` 那一段。
2. 旧网页盖回去。老人版和打扮断一两秒，聊天不断：

   ```sh
   cp -a looks looks-$(date +%Y%m%d%H%M)   # 新版里换的打扮，留一份
   tar -xf $B/files.tar easy easy.conf looks-server.js
   docker compose -f compose.yaml -f compose.override.yaml restart easy
   ```

3. 旧版还没有小程序或 Discord 登录的，删掉它们的容器：`docker compose -f compose.yaml -f compose.override.yaml rm -sf apps login`，存档不会动。退回期间 `check.sh` 会一直报它们没有运行，升回来就好。旧版也有的不要停，把 `apps-server.js`、`login.conf`、`login-server.js` 也解出来，再重启这两个容器。
4. 在旧版那个提交上执行 `node after-upgrade.mjs https://app.beidi.games`，再登录发一条消息。到这里就退完了。
5. 问题出在 `compose.override.yaml` 或 `.env` 才做这一步：`tar -xf $B/files.tar <那个文件>`，再 `up -d`。只有设置变了的容器会重启；Fluxer 也在里面的话，网站断十几秒。`compose.yaml` 写着 Fluxer 的版本，不要在这里退，照[升级 Fluxer](#升级-fluxer)里的“退回去”做。

不用删新文件，也不要删 `apps-data/`：浏览器里存着的新网页还会打开一次，要用到它们；以后再升上来，房间和存档接着用。退回以后：

- 消息、账号都在，它们不在这些文件里。聊天里的小程序变回普通链接，点开说没成功。
- 旧版不认识的打扮选项不显示，文件里还在。**但谁在旧版里存一次打扮，他的新选项就没了**，再升上来时从 `looks-<时间>/` 里拿回他那一个文件。
- 这个顺序在测试站走过一次，线上还没有退过。第 5 步没有照原样试过，当时用停掉再启动 Fluxer 代替。

## 退回旧 BabaCom

1. 停掉本目录的服务：`docker compose -f compose.yaml -f compose.override.yaml stop`，再执行 `systemctl disable --now fluxer-check.timer fluxer-backup-offsite.timer`，否则它们会一直报错。GitHub 上的 monitor 工作流也要停用。
2. 在 `/opt/nch/Web/deploy/nginx.conf` 里，只把 `app.beidi.games` 的 443 那一段换成 `nginx.conf.before-fluxer-trial-20261222` 里的同一段。**不要整份写回**：旧的那份没有 `cinema.beidi.games`，写回去会弄坏别的网站。怎么备份、写回和重新载入，见[改 nginx](#改-nginx)。
3. 在 `/etc/letsencrypt/renewal-hooks/deploy/` 里删掉 `restart-coturn-on-renew.sh`，再放回旧的：`cp -p /opt/fluxer-trial/restart-livekit-on-renew.sh.before-fluxer-20261222 /etc/letsencrypt/renewal-hooks/deploy/restart-livekit-on-renew.sh`。
4. 启动旧服务和它的备份：

   ```sh
   docker compose --project-directory /opt/babacom-alpha/app -f /opt/babacom-alpha/app/compose.yaml --env-file /opt/babacom-alpha/alpha.env start
   systemctl start babacom-alpha-backup.timer
   ```
