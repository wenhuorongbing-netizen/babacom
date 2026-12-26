# Fluxer 部署

用官方镜像，不改源码。线上地址 <https://app.beidi.games>，服务器目录 `/opt/fluxer-trial`。

| 文件 | 作用 |
|---|---|
| `compose.yaml`（不入仓） | [官方发布页](https://github.com/fluxerapp/fluxer/releases)下载的原文件，版本号就在里面 |
| `backup-offsite.sh`、`fluxer-backup-offsite.*` | 每天把备份加密后传到 R2 |
| `compose.override.yaml` | 我们和官方不同的设置，另加 coturn（通话连不通时用的中继） |
| `fluxer.env.example`、`turnserver.conf.example` | 配置模板；真文件只在服务器上，权限 600 |
| `easy/` | 老人版网页，地址 <https://app.beidi.games/easy/>。里面的 `sounds/` 是“音效板”，地址 <https://app.beidi.games/easy/sounds/>；`looks/` 是“打扮”，地址 <https://app.beidi.games/easy/looks/>；`style/` 是几个网页共用的设计元素；`p2p.js` 让[私聊通话默认走直连](#私聊通话默认走直连)；`login.js` 是 [Discord 登录](#discord-登录)失败时的那句说明；`windows/` 是 [Windows 壳](../apps/windows/README.md#发新版)的下载页，地址 <https://app.beidi.games/easy/windows/>，版本和哈希在 `windows.txt`。需求见 [PRD](../../docs/PRD.md) |
| `easy.conf`、`looks-server.js` | 上面这些网页的 nginx 设置，和“打扮”的读和存 |
| `easy/apps/`、`apps-server.js`、`apps-pack.mjs`、`apps-test/` | [小程序](#小程序)：网页和接口、服务器上的中继、打包、测试 |
| `backup-apps.sh`、`fluxer-backup-apps.*` | 每天[备份](#小程序)小程序的房间和存档 |
| `login.conf`、`login-server.js`、`login.env.example` | [Discord 登录](#discord-登录)服务的 nginx 设置、代码和配置模板 |
| `easy/admin/` | [管理页](#管理页)，只有管理员能用 |
| `restart-coturn-on-renew.sh` | 装到 `/etc/letsencrypt/renewal-hooks/deploy/`，证书续期后重启中继 |
| [`copy.md`](copy.md) | 建社区时要贴的文字和发给朋友的说明 |
| [`theme/`](theme/README.md) | 图标、文字标志、主题色，以及登录页和主界面的样式 |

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

官方没有的功能，先看能不能在后台打开，再用样式或自己的网页做，不改源码。

```mermaid
flowchart LR
  U[网页或 Windows 应用] -->|网页、消息| N[nginx] --> F[Fluxer]
  U -->|语音、画面| F
  U -->|直接连不上时| T[coturn 中继] --> F
  F --> D[(数据卷和每日备份)]
  F -->|图片、文件| S[(Cloudflare R2)]
  N -->|/easy/| E[easy 网页] -->|/easy/play/| A[小程序中继]
  A -->|这是谁| F
```

## 后台要改的默认值

这里只记和官方默认不同、并且有原因的项。

| 设置 | 改成 | 原因 |
|---|---|---|
| 登录方式 | 用户名 | 不收集邮箱。有了第一个账号就不能再改 |
| 社区数量 | 多个社区 | 每个人都能建自己的社区 |
| 注册 | Closed，保留 Admin registration URLs | 防垃圾账号，Jack 2026-12-23。没有链接就不能注册，[Discord 登录](#discord-登录)也不会建账号 |
| `max_attachment_file_size` | `52428800`（50 MiB） | 默认 500 MiB；上传要经过服务器，太大会占满带宽，也会很快用完 R2 每月 10 GB 的免费额度。2026-12-22 已改 |
| `feature_higher_video_quality` | 关 | 关掉后共享最高 720p、30 帧；开着时 9 人观看可能占满带宽 |
| `max_screen_share_bitrate` | `1500000`（1.5 Mbps） | 服务器上传只有约 20–30 Mbps，9 人看一路已经占掉大半。本机模拟能到 720p、约 28 帧，真实游戏里的字还没人看过，看不清就调回 `2000000` |
| 直连（Peer-to-Peer Voice） | 打开，rollout 10000，最多 2 人 | 两个人的私信通话不占服务器带宽。双方会看到对方的 IP。直连不走 coturn，连不通时网页版自动改走服务器，Windows 应用要手动点“更多选项”里的“切换到标准通话”。社区语音频道不要用，第 3 个人进不来 |
| 附件保留（Media Expiry） | 最短、最长都填 `90` 天，两个续期项都填 `1` 天 | [PRD](../../docs/PRD.md) 的要求。官方默认小文件留 3 年，而且快到期时有人看就再留 30 天 |

建好 BabaCom 社区后，把一个永久邀请码写进 `fluxer.env` 的 `FLUXER_AUTO_JOIN_INVITE_CODE`，新用户注册后就会自动加入。频道顺序把“闲聊”放第一，新人进来就能说话。

`fluxer.env` 里还关掉了“探索社区”（我们没有公开社区，点进去是空的），并让 IP 地址在 14 天不用后清掉。官方默认是最后使用的 IP 留 90 天，登录记录里的 IP 一直留着。

### 管理页

<https://app.beidi.games/easy/admin/>，电脑和手机都能开，用的是你在聊天里的登录。常用的事都在这里：

| 页签 | 能做什么 |
|---|---|
| 邀请 | 建注册链接，写上给谁，复制后私下发。一条只能注册一个人，7 天有效，注册完直接进社区。没用的可以作废 |
| 成员 | 看谁多久没来，建重设密码的链接，退出一个人的所有设备，改用户名，停用和恢复账号 |
| 举报 | 看被举报的原话，删掉那条消息，记下处理结果 |
| 服务器 | 自动检查的结果、多少人在线、每台语音服务器的状态，让一台语音服务器暂停接新通话 |
| 记录 | 管理员改过什么。Fluxer 自己记的，这里只是翻成中文 |

- 能不能用由 Fluxer 判断：账号没有管理权限，打开只有一句“这一页只有管理员能用”。页面里没有密钥，也没有自己的后端。
- 入口放在社区里一个只有管理员看得见的链接频道，指向上面的地址。频道只是方便找，不是保护。
- 停用账号必须写一句说明，对方会看到。管理员和你自己的账号不能在这里停用。
- 删消息用的是你在社区里的权限，所以只能删你管理的社区里的消息。
- 发公告、建频道、踢人在聊天里做。注册方式、存储、删除账号在官方后台 `/admin` 做。
- 注册链接和社区邀请是两回事：社区邀请只能让已有账号的人进社区，没有账号的人要发注册链接。

## 图片和文件

2026-12-22 起存在 Jack 的 Cloudflare R2，下载不收流量费。五个桶都是私有的，地域选亚太：

| 桶 | 放什么 |
|---|---|
| `babacom-files` | 发出去的图片、文件和头像 |
| `babacom-uploads` | 还没发出去的临时文件，1 天后自动删除 |
| `babacom-reports`、`babacom-exports` | 举报证据、个人数据导出 |
| `babacom-backups` | 加密的异地备份 |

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
- `fluxer.js` 是老人版、音效板、打扮和管理页共用的：登录、接口、实时连接。`base.css` 只给老人版：大字和版式。`wide.js` 和 `wide.css` 给音效板和打扮用：版式、提示和出错重试。
- `style/parts.css`、`parts.js` 是按钮、图标、开关这些零件，`voice.js` 是声纹和头像框，由一个 `AnalyserNode` 的真实音量驱动。声纹每根上面的点是峰值：停 120 毫秒再落回来。音效板和打扮直接用它们。
- 零件样板和聊天主界面样板在 `samples/`，只给验收看，不传到服务器。声音是真的，人和消息是假的。在 `infra/fluxer/` 里运行 `python -m http.server`，再打开 `http://localhost:8000/samples/`，打扮的全部款式在 `samples/looks/`。这样看的是系统字体，因为 Fluxer 的字体文件不在仓库里。
- `style/fonts.css` 用的是 Fluxer 自带的字体文件，升级 Fluxer 后文件名会变，要重抄一次；不抄就退回系统字体。
- “音效板”用的是 Fluxer 的“入场音效”，声音存在每个人自己的账号里。每人最多 8 个，每个最长 5 秒，每人每个频道 30 秒放 3 次，这些是 Fluxer 的限制。
  - 老人版：在同一个语音频道里就听得到，什么时候按都行。没进语音的那一页不下载也不放。
  - 网页版：同样什么时候按都行，靠 `sounds/web.js`，nginx 把它加进 Fluxer 的每个网页。官方网页自己只肯在放的人进语音后大约 30 秒内放，之后的当成迟到的丢掉；这个文件在收到声音时告诉它“这个人刚进来”，下载、播放、音量和耳机静音都还是官方的。
  - **Windows 应用：仍然只在放的人进语音后大约 30 秒内听得到。** 它用自己带的网页文件，不经过 nginx。音效板那边照样显示放出去了。
  - `sounds/web.js` 按内容认官方的那段代码，官方改了一点就认不出，这时它什么都不做，网页版退回大约 30 秒。`after-upgrade.mjs` 会报出来，并给出新指纹：先看官方改了什么，意思没变就换掉 `web.js` 里的 `MARK` 和 `sound.official.js` 里的那段原文，再跑 `node --test`；官方已经修好就撤掉。
  - 撤掉：删掉 nginx 里 `sub_filter` 那行的 `sounds/web.js` 并重新载入，再删 `sounds/web.js`、`sound.official.js`、`sound.check.mjs`，以及 `sound.test.mjs` 和 `after-upgrade.mjs` 里用到它们的地方。
  - 放得太勤被 Fluxer 限速时，音效板写“放得太勤，别人没听到”，自己这边也停下。
- 音效板最下面的“按键声”默认关，只记在这台设备上，只有自己听得到。声音是 `wide.js` 现算的，没有音频文件。
- 改完把 `easy/` 传到服务器的 `/opt/fluxer-trial/easy`，不用重启。改了 `looks/looks.js`、`looks/sets/` 里的 `.js`、`looks-server.js` 或 `easy.conf` 要重启 `easy` 容器。不要删掉 `easy/` 再传，盖上去就行：别的脚本会往里面写 `status.txt`，浏览器里存着的旧网页也还要用旧文件。

## 私聊通话默认走直连

Fluxer 每次打私聊电话都弹窗问要不要用 P2P，没有记住选择的设置。`easy/p2p.js` 替本人选：打出和接听都直接走 P2P，约 15 秒连不通就自动改走服务器。nginx 把它加进 Fluxer 的每个网页，Fluxer 本身没改。

- 开关在 Fluxer 的“设置 → 语音和视频 → 通话中的行为 → 私聊通话走 P2P 直连”，默认开。存在 `bb_p2p` 这个 cookie 里，每台设备各设各的。
- 关掉后，自己打出的走服务器；别人用 P2P 打来时照常弹窗问。
- 只管私聊。社区语音频道不变。
- **Windows 应用没有这个开关，打电话还是会问**，按回车就是 P2P。它用自己带的网页文件，不经过 nginx。接听时可以勾“不再询问，始终同意”。
- 改完 `p2p.js` 传上去就行。每个人的浏览器有离线缓存，nginx 里加上这一行之后，第二次打开网页才生效。
- 要关掉：删掉 nginx 里 `sub_filter` 那行的 `p2p.js` 并重新载入，Fluxer 就恢复成每次都问。

## 打扮

头像框、铭牌、徽章、名字样式、社区标签，资料卡的特效、边框和颜色，每个人在网页上自己选。Fluxer 没有这些功能，我们用样式做：

1. 选项存成 `/opt/fluxer-trial/looks/<用户号>.json`，只收 `looks.js` 里列出的选项；颜色只收 `#RRGGBB`。
2. `/easy/looks/all.css` 把所有人的选择变成一份样式。
3. 后台“自定义 CSS”的第一行 `@import url("/easy/looks/all.css");` 让大家的 Fluxer 都加载它。删掉这一行，全部打扮就关掉了。
4. Windows 应用会去掉 `@import`。所以 nginx 把 `/.well-known/fluxer`（Fluxer 的公开信息，里面有自定义 CSS）也转给 `easy` 容器，由它把第 3 步那一行换成样式本身。那一行要一字不差才换得掉。容器出错或超过 2 秒没回应时，nginx 直接用 Fluxer 的原文。

新机器第一次启动前，先在 `/opt/fluxer-trial` 里执行 `install -d -m 700 -o 101 -g 101 looks`。这个目录要归 nginx 用户，否则谁都存不了。

款式分两种：

- **四套风格**：夜樱、星轨、霓虹、代号。每套有头像框、铭牌、资料卡特效、名字样式四样，可以整套穿，也可以拆开配。一套写在一个文件里（`looks/sets/`），颜色和动法都在里面。画是 GPT Astra 画的，在 `looks/art/`，一套四张：`frame-` 头像框、`plate-` 铭牌、`scene-` 资料卡的背景、`front-` 背景前面动的那一层。戴了成套的特效，资料卡的横幅整个换成这张背景，本人自己传的横幅图看不到。
- **素色**：不成套的单件，写在 `looks.js` 里。等高线、侧光两款铭牌和窗光、雨丝、涟漪、星点四款特效是画，也在 `looks/art/`，每款一张（`plate-`、`effect-`）；其余是代码画的。

没有人穿的款式不进 `all.css`；很多人穿同一款，画只发一份，每多一个人只多一串用户号。打扮网页翻到哪套才下载哪套。

存之前，服务器拿登录令牌问 Fluxer“这是谁”，所以只能改自己的。令牌不保存，也不写日志。

社区标签和渐变身份组存成 `looks/g<社区号>.json`，只有社区的所有者、管理员和有“管理身份组”权限的人改得了。标签最多 4 个汉字、字母或数字，戴不戴由各人自己选。渐变是按身份组现在的颜色认的。

自己挑的名字样式和身份组的颜色，哪个优先，每个社区单独定，存在同一个文件里（`over`）。没定过的社区是名字样式优先。社区的所有者、管理员和有“管理社区”权限的人在打扮网页里改。选了身份组优先，那个社区的聊天和成员名单里，字换回身份组的颜色，字体、斜体和底下那一笔留着；没有身份组颜色的人不变。

应用图标和来电铃声只管这台设备，不经过服务器：

- 图标记在 `bb_icon` 这个 cookie 里。nginx 给 Fluxer 的每个网页加上 `looks/icon.js`（和 `p2p.js` 同一行 `sub_filter`），它换掉标签页图标和安装用的清单。已经装好的要删掉再装。
- 铃声由 `looks/rings.js` 现算，没有音频文件，存进 Fluxer 自己放“自定义提示音”的浏览器数据库。老人版用同一个选择。
- Windows 应用换不了图标；铃声要先存成文件，再到它的设置里自己放。

资料卡颜色只画在卡片最上面 5 像素的一条，选了边框的话边框也用它。卡片其余部分不变，所以选什么颜色都不影响看字。

加一套：照 `looks/sets/` 里的样子写一个文件，四张插画放进 `looks/art/`，再在 `looks.js` 的 `packs`、`looks-server.js` 开头各加一处。删一套就删这几处。

加一款素色：在 `looks.js` 里加数据（用画的，图放进 `looks/art/`，`after-upgrade.mjs` 的清单里加一项），在 `names.js` 里加名字和一句说明；头像框的名字在 `style/parts.js`，跟着音量动的画法在 `style/voice.js`。删一款就删这几行，已经选了它的人等于没选。改完执行 `node --test looks.test.mjs`，它往每个能输入的字段塞注入串，也查插画齐不齐、有没有循环动画（只准头像框说话时的呼吸光）。

已知限制：

- 别人最多等 5 分钟才看到新的打扮，因为 Fluxer 每 5 分钟重新读一次公开信息。刷新可以马上看到。
- Windows 应用只用它的过滤代码验证过，没在装好的应用里看过。它读到的样式里，插画写的是完整网址。
- Fluxer 里只有 CSS，拿不到音量。所以聊天里的头像框是静止的淡光，说话时变亮，四套风格的光还会一呼一吸。跟着音量动的只在打扮网页和老人版的通话里。
- 语音频道列表那一行没有用户号，只能认头像网址。没传过头像的人，那一行不变。
- 样式靠 Fluxer 写在页面上的 `data-flx` 记号找位置，升级 Fluxer 后要看一眼还在不在。
- 资料卡特效在卡片打开时放一次，然后停住。素色约 1 秒，四套风格是 0.45 到 3.2 秒。系统里开了“减少动态效果”的人只看到停住的样子。
- 资料卡和语音频道列表里没有身份组颜色，所以那两处总是名字样式。通话来电卡片、私聊顶栏和“某某来了”这几处的名字不变。
- 退出社区后，标签留到本人下次保存打扮。
- 在 Fluxer 里改了身份组的颜色，渐变就不见了，要在打扮页重选。颜色一样的身份组分不开，没有颜色的认不出来。
- 浅色主题里只画四套风格的铭牌，素色的不画。四套的铭牌在浅色主题里也是深色玻璃，名字用浅色字。窗光、雨丝、涟漪、星点是白光，所以浅色主题里横幅会暗一点。
- 头像框插画是 256 像素，在两倍屏上放到 128 像素时略软。头像带在线圆点的地方，框在右下角空出一块，露出圆点。徽章在铭牌右端，会压在画上。
- 超过 8 个字的名字在铭牌的画前面截断，后面接省略号。成员名单最窄，也至少留 6 个汉字：画最多做到行高的 1.75 倍，更宽的按比例缩小。8 个字以内的名字整个显示，可能碰到画；皇冠、徽章和社区标签也可能碰到。
- 名字下面那一行（成员名单里的状态，私聊里的消息预览或者状态）不管多长，都到画前面为止。私聊右边的时间在画上，字下面垫了底色。
- 手机宽度的成员名单是 Fluxer 另写的一种行，铭牌照画，名字和状态也在画前面截断。那里不画徽章和标签，也没有名字样式。屏幕只有 320 像素宽又写了状态时，四套铭牌的画前面只剩 4 个字。
- 老人版只有聊天和通话里有名字样式和标签，没有渐变身份组。
- 发 🎆 作回应，那条消息的回应会放大，描一圈钛金。

## 小程序

点消息里的链接，就在当前网页上打开，不跳走。每个人各跑一份同样的代码，只同步操作：中继给每一步编号，大家按号重放。看的人和玩的人收到的一样，但只有坐下的人能动。

**写一个。** 在 `easy/apps/<名字>/` 里放文件和 `manifest.json`（照着 `chess/` 抄），改完跑 `node apps-pack.mjs`，它填 `list.json` 和 `files` 里每个文件的哈希、字节数。

| 清单里 | 意思 |
|---|---|
| `name`、`version` | 名字、版本，给人看的 |
| `kind` | `room` 多人；`solo` 单人，没有房间；`panel` 面板，现在和 `room` 一样，还没有自己的版式 |
| `entry`、`style` | 入口的 JS；样式，可以不写 |
| `choices` | 玩法 → 显示的名字，每个是一个入口 |
| `later` | 只有 `solo` 能用。文件名的几个开头，如 `["game/img/", "game/sound/"]`：这些文件打开以后才下。代码、字体、样式和样式里用到的图不受影响，总是先下 |
| `rules` | 规则的版本，`solo` 不用写。**同样的操作会算出不同局面，或者局面的样子变了，就必须加 1**，并写 `old` |
| `old` | 以前各版的规则，如 `["old/1.js"]`，第 1 版在最前面，少一份 `apps-pack.mjs` 会报错。旧房间靠它接着用 |
| `seats` | 有几个座位，从 0 号数起。写了以后，没坐下的人发的操作中继不收。不写就是谁都能动 |
| `away` | 整个房间这么多秒没人动，别人就能坐进有人的座位。不写就一直留着 |
| `tick` | 要知道现在几点的才写，单位秒，最小 4。见下面的“长期开着的房间” |

**接口只有这些：**

```js
import app from 'sdk'                         // 自己的文件写 'app/rules.js'，共用的库写 'app/vendor/chess.js'
app.me; app.kind; app.setup                   // 我 {id, name}；样子；哪个玩法
app.url('piece.svg')                          // 包里一个文件的网址
await app.file('img/map.png')                 // 清单里写了 later 的，下好了给网址
const { data, at, now, kept } = await app.load()  // 存档，每人每个小程序一份，各玩法共用。at 是上次存的时间，now 是现在，都是服务器的钟。kept 是单人的才有的：上次关掉时没送到、留在这台设备上的那份 { data, at }
await app.save(data)                          // 存不上会抛错；status 是 409 表示另一台设备先存了，要重新 load
const act = app.room({
  start: ({ setup, random }) => 局面,
  step: (局面, { n, by, name, at, do: 操作, sit, tick, random }) => 新局面,   // 不合规则就 return，这一步不算
}, (局面, { n, here, online, waiting }) => {})  // 局面变了就画。here 是在场的人，waiting 是我发了还没记下的
act({ from: 'e2', to: 'e4' })                 // 走一步。中继只管坐没坐下，轮到谁、能不能走，由 step 按 by 判断
act.sit(0); act.stand()                       // 坐下、起身。成了就是一步，step 收到 sit 是座位号或 null，没有 do；这时座位已经定了，不能不认
```

**单人的还有四句，** `webgame.js` 已经替游戏说了。参数不对，`sdk.js` 抛 `TypeError`；外壳会再查一遍，内容不对、或者说话的不是单人小程序，就当没听见，`pick` 会抛错：

```js
app.unsaved(status)                           // 没存上，status 是 save 抛的那个。外壳一直写着原因；不带参数是存上了，收起来
app.keep(data)                                // 上一次 save 还没完，网页就要关了：先在这台设备上留一份。写 null 是不用留了
await app.pick({ size, note, at }, { size, note }, at)  // 两台设备都存了，弹框让人选：这台的，另一台的。size 是字节数，note 是一句说明，可以不写，只显示一行 40 个字；前一个 at 是这台的什么时候留下的，不写就是现在，后一个是另一台存的时间。选了这台的才回来，选另一台的会重新打开
app.reopen()                                  // 说一声自己会重新加载。没说过就加载第二次，外壳当成它想跳走，会关掉它
```

**规则要守的：** `step` 是纯函数，局面能转成 JSON，转一圈回来还是一样。随机用 `random()`，时间用 `at`；里面调 `Date.now()`、`Math.random()` 会抛错。不要改传进来的局面，它是冻住的。`Math.sin` 这类函数和按语言排序，各浏览器结果可能不同，也别用。每 10 步对一次局面的哈希（走得飞快时每 100 步），玩的人之间对不上，先都从头重算，还不对就告诉大家；看的人和玩的人对不上，只有他自己重算。操作对房间里的人都是公开的，所以暂时做不了要藏牌的游戏。

**放一个现成的网页游戏。** 只能单人玩。游戏的文件原样放进 `easy/apps/<名字>/game/`，一个字不改，许可证也放进去。旁边自己写两个文件：`manifest.json`（`kind` 写 `solo`，`entry` 写 `main.js`）和 `main.js`：

```js
import { run } from 'app/vendor/webgame.js'
await run('game/index.html')
```

再跑 `node apps-pack.mjs`。照着 `apps-test/idle/` 抄。脚本按网页里的顺序执行，图片、样式、声音和 `fetch` 都换成包里的文件，外面的网址加载不到，会跳过。游戏写进 `localStorage` 的东西攒 3 秒存到服务器，隐藏或关掉的那一下马上存，隐藏着的时候 30 秒存一次；没存上、或者另一台设备也在玩，外壳会说。

**关得快也不丢。** 浏览器只让 64 KB 以内的请求在网页关掉以后接着送，大的会断在半路。所以每次送之前先在这台设备的 `localStorage` 里留一份，送到了就拿掉；没送到的，下次在这台设备上打开时接着玩，并补传。补传之前去别的设备玩，看到的是少了最后几秒的，回来会被问选哪份。名字里有账号，换个人登录，网页不会读上一个人的；没补传的那份会一直在那台设备上，用开发者工具翻得到。存档里记着它包含哪几次打开、各改到第几下（最近 20 次，约 1 KB），谁新谁旧看这个，不看时间：服务器上已经有了的，留的那份作废；两边都变过，弹框让人选，没选之前两份都在。

两台设备的进度接不上时，框里写着两份各多大、什么时候存的。想让人看得懂，就给一句说明，`items` 是那一份 `localStorage` 的内容；出错或不是字符串就当没写：

```js
await run('game/index.html', { note: items => `第 ${JSON.parse(items.save).day} 天` })
```

游戏的默认设置不合适，比如要默认中文，用 `first` 写上第一次打开时 `localStorage` 里就有的东西；存档里有同名的，用存档的：`{ first: { lang: 'zh_cn' } }`。

**包大的话写 `later`。** 不写就是全部下完才开始。写了的文件游戏要到哪个先下哪个，其余的在后台接着下，下次就都在浏览器里；开了省流量的只下要到的。没下到之前图是空的，声音等到了再响。直接写 `"later": ["game/"]` 就行，拿不准的只有一种：游戏等图全部到了才开始，那写不写一样慢。打开时 20 秒没有一点进展才算失败，慢不算。改了一个文件，下次只重新下那一个。

不管的有：`XMLHttpRequest`、Web Worker、`sessionStorage`、样式里的 `@import`、写在 `style="…"` 里的 `url()`、文件名里的 `#`、`?`、`%`。`eval` 和 `new Function` 被沙箱拦着，不能放开。

**已经放了一款：A Dark Room。** 作者 Michael Townsend，MPL-2.0，来源和提交号写在 [`adarkroom/manifest.json`](easy/apps/adarkroom/manifest.json)，怎么让它在沙箱里走得通写在 [`main.js`](easy/apps/adarkroom/main.js)。游戏的文件约 5.6 MB，将近九成是声音，不入仓，要用时在 `infra/fluxer` 里用 bash 取一次：

```bash
C=1fada4620b6c66bd07bf15a3f1eb8223df8bc1d7 D=adarkroom-$C G=easy/apps/adarkroom/game
rm -rf $G && mkdir $G
curl -fsS https://codeload.github.com/doublespeakgames/adarkroom/tar.gz/$C | tar xz -C $G --strip-components=1 \
  --exclude=dropbox.js --exclude=icu.js $D/{LICENSE.md,index.html,favicon.ico,css,audio,script,lib} \
  $D/img/adr.png $D/lang/langs.js $D/lang/zh_{cn,tw}/{main.css,strings.js}
node apps-pack.mjs && git diff --exit-code easy/apps/adarkroom/manifest.json
```

最后一行没有输出，就是每个文件都和清单里的哈希一样，一个不多一个不少；有输出就不要用。没取的时候，`apps-pack.mjs` 和测试照清单里原来的写，会说一句；但网页上点开会说“没有这个小程序”，所以传 `easy/` 到服务器之前要先取。

没放进来的：开发和翻译工具、说明文档、网页没用到的文件，还有中文、英文以外的 23 种语言（代码总是先下，全放会让第一次打开慢几秒）。

**座位：** 先到先得，一人一个，记的是人，掉线、关掉、中继重启后回来都还坐着。不收的操作不进房间，也不占大小，只有发的人看到原因：没坐下是 428，座位坐不了是 423。

**长期开着的房间：**

- **写不满。** 离上次压过了 1,000 步，或新的步占到 256 KB，中继就在对账时向一个玩的人要当时的局面，换掉那之前的步。进来的人从这份局面开始算。要两个玩的人算得一样才收；只有一个玩的人在场时只能信他。局面本身超过 512 KB 就压不了，房间最后会写满。
- **换规则。** `rules` 加 1 时，把旧的 `rules.js` 原样存成 `old/<版本>.js`，再加一个 `export const upgrade = (局面, { at, random }) => 新样子的局面`。它引用的文件以后变了、会影响旧结果的，也要存一份。下一个人进来时中继记一行“换到第几版”，那之前的步用旧规则算，到这一行换局面，之后用新规则。还开着旧版的人会看到“重新打开就能接着玩”。
- **时间。** 清单里写了 `tick`，房间里有人、又这么多秒没有新的一步，中继就记一步 `{ n, at, tick: true, random }`，没有 `by`。没人在的时候不记，有人进来时马上补一次。所以作物熟没熟，在 `step` 里拿 `at` 减去种下的时间就行。还没人走过第一步的房间没有钟。

**它在哪里跑：** 没有来源的沙箱框，读不到登录、cookie 和存储，也发不了网络请求，图片和声音只能用包里的。**但它仍能用 WebRTC 和域名查询把看到的东西递出去**（Chrome 里实测，关不掉），所以只放我们看过代码的小程序，让成员自己上传之前要先解决。每 2 秒问它一次，约 10 秒不回答就关掉。`style/tokens.css` 和 `parts.css` 已经加好。老人版里 `1rem` 是 20px，别的地方是 14.5px，所以字号用 `rem`。

**上限：** 一步 4 KB，一个房间 1 MB，一份存档或快照 512 KB，一个成员 32 MB，全部 512 MB；每人每秒 20 个请求、同时 8 个房间。每个小程序都要先下的 `easy/apps/sdk.js` 和 `easy/vendor/webgame.js`，各不超过 8192 字节，测试守着。90 天没人动的房间会删，存档不删。一个成员占的是他开的房间，加上他的存档，每个文件多算 4 KB；开了没人玩的房间也占，一间约 4.2 KB。占满了，他开不了新房间，在自己开的房间里走不了，存档不能再变大，只有他看到原因（402）；别人在他开的房间里照常，他在别人开的房间里也照常。提示里有“去腾地方”，点了到下面说的那一页。

**链接：** `/easy/apps/#<名字>/<玩法>/<频道号>-<房间名>`，不写最后一段就用那条消息当房间。单人的没有最后一段，点了直接开，也不往频道里发消息。看不到那个频道的人进不去。中继拿登录令牌问 Fluxer“这是谁”，令牌不保存，也不写日志；权限记住 1 分钟，开着的连接最多 10 分钟重查一次。假令牌也记 1 分钟，这段时间不再去问；同一个地址连着 20 个假的，1 分钟内没见过的令牌都不替它问，见过的照常。

**谁开的：** 在聊天里点开小程序、发出卡片的人。网页先向中继 `POST {"open":true}` 开房间，成功了才发卡片，中继按登录身份记下是谁；已经有主的房间，别人再开是 409。没经过这一步的房间算走第一步的人的：旧链接、手敲的房间号、没写房间的链接、被清掉以后又点开的链接。已经有的房间不变。

**删房间：** `/easy/apps/#rooms`，也就是小程序页的下半页，列出自己开的房间、各占多大、上次有人动是什么时候，一间一间删。只有开房间的人能删，中继来判断；看不到那个频道了也能删。删掉就把占的地方还给他，开着的人马上看到“这个房间已经被删掉了”（410），不再重连。`apps-data/gone/` 里给每个删掉的房间留一个空文件，中继靠它认得旧链接，不会在同一个编号上重开，所以不要清。90 天没人动被清掉的不留，旧链接点开是一间新的。

**装：** 先在 `/opt/fluxer-trial` 里执行 `install -d -m 700 -o 101 -g 101 apps-data`，再传 `apps-server.js`、`login.conf`、`login-server.js`、`compose.override.yaml` 和 `easy/apps/`，然后 `up -d`，最后传 `easy/` 的其余部分、`easy.conf`、`looks-server.js`，重启 `easy` 容器。**前面几样没传齐不要 `up -d`**：少一个文件，Docker 会在那个位置建一个空目录，容器起不来，要先删掉那个目录再传。`login` 是 [Discord 登录](#discord-登录)的，写在同一份 compose 里，不用它也要传；没有 `login.env` 它什么都不做。以后更新，改了 `apps-server.js` 要重启 `apps` 容器，先换它再换网页：新网页配旧中继开不了房间。nginx 里 `sub_filter` 那行加上 `loader.js`，删掉它聊天里的入口就没了。房间和存档在 `apps-data/`，备份另外装，见下面的“备份”。

**测：** `node --test apps-test/*.test.mjs`。`apps-test/naughty/` 是故意捣乱的小程序，`apps-test/idle/` 是试 `webgame.js` 的小网页游戏，都只在测试站用，不要放进 `easy/apps/`。

**备份：** Fluxer 的备份里没有小程序的房间和存档。它们由 `backup-apps.sh` 每天 07:15 打成一个包，留 3 份，放在 `/opt/fluxer-trial/apps-backups/`，没有异地副本。装：把 `backup-apps.sh` 传到 `/opt/fluxer-trial`（权限 700），两个 `fluxer-backup-apps.*` 传到 `/etc/systemd/system/`，再执行：

```sh
systemctl daemon-reload && systemctl enable --now fluxer-backup-apps.timer
systemctl start fluxer-backup-apps.service && journalctl -u fluxer-backup-apps.service -n 3    # 马上备份一次，看结果
```

恢复：先停掉 `apps` 容器，把现在的 `apps-data` 改个名字留着，用 root 在 `/opt/fluxer-trial` 里执行 `tar --numeric-owner -xpzf apps-backups/<包>`，再启动。备份以后走的步和存的档会没有，备份以后删掉的房间会回来，开着的网页要重新打开。

已知限制：这一轮没做 Windows 和手机应用，那里只是一条普通链接。Chrome 把沙箱框放在另一个进程，小程序死循环不卡聊天；别的浏览器没试过，可能会卡住整个网页。卡死过一次后，要等最多 12 秒才能再开。座位空着时，能看这个频道的人都能坐；坐下的人能把房间写满，也能报错的哈希，让房间压不了。只有一个玩的人在场时，他能交一份假的局面，中继看不出来。别人在他开的房间里走得多，也算他的。卡片没发出去，房间已经开了，会空着，自己删或者等 90 天。

## Discord 登录

已有账号的另一种登录方式，不能用来注册（Jack 2026-12-25：“只给已有帐号的用”）。

Fluxer 只能接一个 OpenID Connect 登录服务，不能直接接 Discord。`login` 容器夹在中间：对 Fluxer 是登录服务，对上游用 Discord 登录。它没有数据库，也不存文件。它只向 Discord 要用户号（`identify`），不读邮箱，也不看人在哪些 Discord 服务器里；Discord 的令牌用完就丢。

**怎么关联：** 先用密码登录，在“设置 → 账号 → 登录信息”里关联 Discord，要再输一次密码。之后就能在登录页点“使用 Discord 继续”。解除关联也在那里，解除后那个 Discord 账号就不能再登录。一个 Discord 账号只能关联一个 BabaCom 账号，反过来也一样。

**谁能进：** 只有关联过的。没关联过的 Discord 账号会回到登录页，看到一句说明，不会多出账号。把关的是 `compose.override.yaml` 里的 `FLUXER_SSO_AUTO_PROVISION: "false"`，**只有这一处**：删掉它，有 Discord 账号的人都能进来，注册关着也一样。那句说明由 `easy/login.js` 显示，它坏了也没人能多进来。

**前提：** 后台的登录方式是“用户名”（现在就是）。改成邮箱登录的话，Fluxer 会向登录服务要邮箱，这里不给，就登录不了。

### 打开

**Jack 要亲手做的只有三件**，别的都由部署的人做：

- **甲、建应用。** 打开 [Discord 开发者后台](https://discord.com/developers/applications)，新建一个应用。在 OAuth2 页的 Redirects 里填 `https://app.beidi.games/oidc/discord`，一个字都不能差，保存。记下 Client ID，再点 Reset Secret 拿到 Client Secret。不用加机器人，也不用勾范围。
- **乙、填两个值。** 等部署的人做完下面第 4 步，在服务器的 `/opt/fluxer-trial/login.env` 里填 `DISCORD_CLIENT_ID` 和 `DISCORD_CLIENT_SECRET`。密钥只写在这个文件里，不发到聊天里。
- **丙、点一次。** 第 7 步之后，按上面的“怎么关联”关联自己的 Discord，退出，再点“使用 Discord 继续”。Discord 的页面说 redirect_uri 不对，就是甲里的网址填错了，改好再点一次。

部署的人做的，服务器上的命令都先 `cd /opt/fluxer-trial`：

1. 在服务器上执行 `curl -sS -o /dev/null -w '%{http_code}\n' https://discord.com/api/v10/gateway`。不是 200 就停下：服务器连不上 Discord，这个功能用不了。
2. 传 `login.conf`、`login-server.js`、`login.env.example`、`easy/login.js`、`easy/login-down.html` 和 `compose.override.yaml`，已经传过、内容一样的跳过。**`compose.override.yaml` 先和服务器上的那份比一遍**：服务器上多出来的行要留着，直接盖掉会丢掉别的功能。
3. 改服务器的 nginx，按 [`nginx.conf.example`](nginx.conf.example) 加上 `/oidc/` 那一段，`sub_filter` 那行加上 `login.js`。文件在哪、怎么备份、写回和重新载入，照[退回旧 BabaCom](#退回旧-babacom) 第 2 步。`X-Forwarded-For` 那一行不能少：登录服务靠它按 IP 限速。这一步要在第 6 步之前，不然 Fluxer 第一次找不到登录服务，要多等一分钟。
4. 生成 `login.env`，自己的密钥也一起生成好，剩下两个 `CHANGE_ME` 给 Jack 填（乙）：

   ```sh
   (umask 077; cp -n login.env.example login.env)
   sed -i "s/^FLUXER_SSO_CLIENT_SECRET=.*/FLUXER_SSO_CLIENT_SECRET=$(openssl rand -hex 32)/" login.env
   ```

5. **查自动建号是不是真的关着**，见下面。不是 `false` 就不要往下做。
6. 执行 `up -d`（完整命令见[常用命令](#常用命令)），Fluxer 会重启一次。`env_file` 的写法要 Docker Compose 2.24 以上。
7. 在自己电脑上执行 `node after-upgrade.mjs https://app.beidi.games`。`login.env` 少填、填错，或者 Discord 不认密钥，它会说是哪一项，不会印出值。**只有甲里的网址它查不了**，要等丙。

### 自动建号是不是真的关着

拦住陌生人的只有这一项，后台又能盖过文件，所以不看文件，直接问 Fluxer 现在用的是什么。打开之前查一次，以后每次升级 Fluxer 再查一次。不用账号，也不用 Discord：

```sh
printf 'GET /admin/instance/config HTTP/1.1\r\nHost: localhost\r\nConnection: close\r\n\r\n' | docker exec -i fluxer-trial-fluxer-1 fluxerd dial operator | grep -o '"auto_provision":[a-z]*'
```

应该印出 `"auto_provision":false`。印出 `true`，或者什么都没有，都不要打开；已经开着就先按下面关掉。

**印出 `true`，或者改了 `login.env` 不起作用：** 是管理后台存过单点登录设置，存过的以后台为准。Discord 登录没开的时候在后台存一次，会连“关”一起存下，之后 `login.env` 就打不开了。所以不要在后台改单点登录设置，只改文件。清掉存过的，就回到按文件来（先[备份](#常用命令)）：

```sh
docker exec fluxer-trial-fluxer-1 fluxerd psql -- -c "delete from fluxer_kv where table_name = 'instance_configuration' and partition_key like '\"sso\\_%'"
docker restart fluxer-trial-fluxer-1
```

再查一次。要是已经有陌生人进来过，在后台处理掉多出来的账号。

### 关掉和撤掉

- **关掉：** 把 `login.env` 里的 `FLUXER_SSO_ENABLED` 改成 `false`，再 `up -d`。登录页的按钮会消失，用户名和密码照常能用，已经登录的人不会掉线。登录服务也看这一项：就算后台存过“开”，也没人能用 Discord 进来。改回 `true` 再 `up -d`，原来的关联都还在。
- **撤掉：** 删掉 `login.env`、nginx 里 `/oidc/` 那一段和 `sub_filter` 里的 `login.js`，以及 `compose.override.yaml` 里的 `login` 服务和 `fluxer` 的 `env_file`、`environment`、`extra_hosts`，再执行 `up -d --remove-orphans`。最后在 Discord 后台删掉那个应用。

### 已知限制

- 登录服务停掉时，密码登录、聊天和语音不受影响，但按钮还在，点了会看到“Discord 登录暂时用不了”。
- 那句说明在 Discord 点过同意之后的任何失败都会出现，包括超时，所以写的是“如果还没关联过”。Windows 和手机应用没试过；`login.js` 只加在网页里，应用里没有它时，看到的是 Fluxer 自己的“请向此实例的管理员申请访问权限”。
- `login.env` 没填好时，`/oidc/` 的网址会说出是哪几项不对，谁都能看到，但只有名字，没有值。
- 重启登录服务，正登录到一半的人要重新点一次。
- 同一个 IP 每分钟最多点 30 次，可以连点 10 次，超了是 429。登录到一半的记录最多留 10 分钟，一共 1 MB；被人灌满时，偶尔有一次点登录会得到 500，再点一次就好。
- `login.env` 由 Fluxer 和登录服务一起读，两个容器都看得到对方的密钥。`FLUXER_SSO_ALLOW_PRIVATE_ADDRESSES=true` 让 Fluxer 不再检查登录服务的地址是不是内网地址，所以 `FLUXER_SSO_ISSUER` 只能指向自己的登录服务。
- 打开 Discord 登录页的是朋友自己的浏览器，所以朋友也要能连上 Discord。
- `FLUXER_SSO_ISSUER` 和 `login-server.js` 里 `discord:` 这个前缀，有人用过以后就不能改，否则所有人都对不上原来的账号。

以后加 QQ 或微信要改四处：`authorize` 先给一个让人选的页面，再按选的送去对应的上游；照 `discord` 再写一个回调，用自己的前缀；`login.conf` 加这个回调的地址；`login.env` 加它的密钥。Fluxer 一个账号只能关联一个外部身份，所以同一个人不能既关联 Discord 又关联 QQ，除非到时让登录服务自己记住谁是谁。

## 语音服务器

| 在哪 | 地址 | 说明 |
|---|---|---|
| 首尔 | `app.beidi.games` | 主站自带的，查不到位置时用它 |
| 斯德哥尔摩 | `voice-eu.beidi.games` | 只跑 LiveKit，服务名 `babacom-voice`，设置在那台机器的 `/etc/babacom-voice/livekit.yaml`，里面有密钥 |

频道没有指定区域时，**第一个进来的人离哪台近，整个频道就用哪台**，人走空了再重新选。德国的人和国内的人一起聊，也只用一台。想让某个频道固定用一台，在频道设置里选区域。

位置按 IP 查，数据是 [DB-IP](https://db-ip.com) 的 City Lite（CC BY 4.0），放在 `/opt/fluxer-trial/geoip/city.mmdb`，不入仓，也不在备份里。安装和更新，用 root 执行：

```sh
cd /opt/fluxer-trial && install -d -m 755 geoip
curl -fsS https://download.db-ip.com/free/dbip-city-lite-$(date +%Y-%m).mmdb.gz | gunzip > geoip/city.new
sha1sum geoip/city.new   # 和 https://db-ip.com/db/download/ip-to-city-lite 上 MMDB 的 SHA1 比，一样才往下
chmod 644 geoip/city.new && mv geoip/city.new geoip/city.mmdb
docker compose -f compose.yaml -f compose.override.yaml up -d --force-recreate fluxer   # 主站断约 20 秒，通话会断
```

- 不会自动更新。IP 换地方不常见，一年更新一次就够。
- 位置在客户端连上网站时查。改完以后要刷新网页，再重新进语音。
- 装了以后，“登录设备”列表和管理后台会显示大概的城市。
- 查自己被当成在哪：打开 <https://app.beidi.games/api/v1/ip>。
- 停用斯德哥尔摩那台：管理后台把 `europe-server-1` 的 Draining 打开。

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

每天北京时间 07:00 自动备份，留 3 份，放在数据卷的 `backups/`。备份里有 Fluxer 自己生成的密钥和所有消息，不要外传。**备份不含图片和文件**，它们只在 R2 里有一份，丢了以后消息还在，图片打不开。手动备份不会自动清理，用完要自己删。

恢复会覆盖现有数据，备份之后的消息会丢。先做一次备份，再执行：

```sh
docker compose -f compose.yaml -f compose.override.yaml stop fluxer
docker compose -f compose.yaml -f compose.override.yaml run --rm -T fluxer restore - < <备份文件>
docker compose -f compose.yaml -f compose.override.yaml up -d
```

[官方说明](https://docs.fluxer.com/operator/backups/#restore)里的容器名是 `fluxer`，我们的是 `fluxer-trial-fluxer-1`，不要照抄。2026-12-22 在同一台服务器的隔离容器里演练过一次：17 秒恢复完，账号和设置的条数与线上一致。

### 异地备份

`backup-offsite.sh` 每天北京时间 07:10 取最新一份备份和当时的配置文件，分别用 `age` 加密，传到 `babacom-backups`，再核对大小。`….tar.zst.age` 是数据，`….config.tar.age` 是配置，里面有 `fluxer.env`、`turnserver.conf`、两份 compose 文件、`easy/`、大家选的打扮 `looks/`、共用的 `nginx.conf` 和备份密钥。加密用的是 Jack 电脑上登录这台服务器的 SSH 公钥，**只有那台电脑上的私钥能解开**。服务器和那台电脑同时坏掉，备份就打不开了。

2026-12-22 已启用。桶里的备份满 30 天自动删除（Cloudflare 桶设置里的 `delete-after-30-days` 规则）。密钥 `babacom-backup-upload` 只能读写这个桶。

换服务器或换密钥时，把密钥按 `<Access Key ID>:<Secret Access Key>` 写成一行，存到 `/opt/fluxer-trial/backup-r2.key`（权限 600），然后：

```sh
cp fluxer-backup-offsite.* /etc/systemd/system/ && systemctl daemon-reload
systemctl enable --now fluxer-backup-offsite.timer
./backup-offsite.sh   # 先手动跑一次
```

换机器恢复：

1. 新机器装好 Docker、`age` 和 nginx，放行 TCP 80、443 和[文件表](#fluxer-部署)下面列的端口。
2. 从 R2 下载日期相同的两个 `.age` 文件，在有私钥的电脑上解密，传到新机器的 `/opt/fluxer-trial`，再执行 `tar -xf config.tar`：

   ```sh
   age -d -i <SSH 私钥> <文件>.tar.zst.age > fluxer.tar.zst
   age -d -i <SSH 私钥> <文件>.config.tar.age > config.tar
   ```

3. 改 IP：`fluxer.env` 的 `FLUXER_LIVEKIT_NODE_IP`，`turnserver.conf` 的 `listening-ip`、`relay-ip`、`external-ip`、`allowed-peer-ip`。新机器的 Docker 网关不是 `172.18.0.1` 时，`compose.override.yaml` 和 nginx 里也要改。
4. 把 `app.beidi.games` 和 `rtc.beidi.games` 的 DNS 指到新机器，申请两张证书，照 `nginx.conf.example` 配好 nginx。解出来的 `nginx.conf` 是整台旧服务器的，只抄 `app`、`rtc` 两段和开头的 `map $http_upgrade $babacom_alpha_connection`；少了这个 map，nginx 起不来。把 `restart-coturn-on-renew.sh` 装到 `/etc/letsencrypt/renewal-hooks/deploy/`。
5. 恢复并启动：

   ```sh
   docker compose -f compose.yaml -f compose.override.yaml run --rm -T fluxer restore - < fluxer.tar.zst
   docker compose -f compose.yaml -f compose.override.yaml up -d
   ```

6. 备份不含搜索索引：在管理后台打开 Search Index，点 Reindex everything，否则搜不到旧消息。
7. 用自己的账号登录，看一条旧消息和一张旧图片，再发一条新消息。都行才算恢复成功。
8. 删掉解密出来的两个文件，再按上面的步骤启用异地备份和每小时检查。

第 1、3、4 步是照配置写的，还没有在新机器上走过。

2026-12-22 演练过：加密的备份经 R2 取回，在 Jack 的电脑上恢复成一个新站，18 秒后正常启动，账号还在。2026-12-23 又用测试数据在本机恢复一次，能用密码登录、看旧消息、发新消息。这次没有测解密，也没有换服务器。2026-12-24 从 R2 取回最新的两份，都能解密，配置那份文件齐全。

升级：先备份，再换成新版官方 `compose.yaml`，然后 `up -d`。升完执行 `node after-upgrade.mjs https://app.beidi.games`，它不登录，只看字体、`/easy/` 页面、小程序的中继、Discord 登录服务和 `data-flx` 记号还在不在，Windows 壳的 zip 是不是本机构建的那一份；收发消息和通话仍要自己试。先确认硬盘至少有 8 GB 空闲，新旧镜像会同时占地方。[升级说明](https://docs.fluxer.com/operator/upgrades/)

## 退掉一次更新

只退我们自己的文件，Fluxer 的版本不动。上线前先[手动备份](#常用命令)一次。备份时 Fluxer 会停，2026-12-25 在测试站量到约 7 秒，正在打的电话会断，所以挑没人的时候。再在 `/opt/fluxer-trial` 里留一份旧文件：

```sh
umask 077; B=before-$(date +%Y%m%d); mkdir $B
tar -cf $B/files.tar --exclude='easy/status.txt*' compose.override.yaml *.conf *.js easy
cp -a looks /opt/nch/Web/deploy/nginx.conf $B/
```

要退的时候，`B` 写成那个目录，按顺序做：

1. nginx 换回去，用 `cat` 写回，不要用 `mv`，否则容器看不到改动。先 `diff $B/nginx.conf /opt/nch/Web/deploy/nginx.conf`：只有我们那几行不同才整份写回；别的网站也改过，就只改回 `app.beidi.games` 那一段。

   ```sh
   cat $B/nginx.conf > /opt/nch/Web/deploy/nginx.conf
   docker exec web-web-1 nginx -t && docker exec web-web-1 nginx -s reload
   ```

2. 旧网页盖回去。老人版和打扮断一两秒，聊天不断：

   ```sh
   cp -a looks looks-$(date +%Y%m%d%H%M)   # 新版里换的打扮，留一份
   tar -xf $B/files.tar easy easy.conf looks-server.js
   docker compose -f compose.yaml -f compose.override.yaml restart easy
   ```

3. 旧版还没有小程序或 Discord 登录的，停掉它们：`docker compose -f compose.yaml -f compose.override.yaml stop apps login`。旧版也有的不要停，把 `apps-server.js`、`login.conf`、`login-server.js` 也解出来，再重启这两个容器。
4. 在旧版那个提交上执行 `node after-upgrade.mjs https://app.beidi.games`，再登录发一条消息。到这里就退完了。
5. 问题出在 `compose.override.yaml` 才做这一步：`tar -xf $B/files.tar compose.override.yaml`，再 `up -d`。Fluxer 会重启，网站断十几秒。

不用删新文件，也不要删 `apps-data/`：浏览器里存着的新网页还会打开一次，要用到它们；以后再升上来，房间和存档接着用。退回以后：

- 消息、账号都在，它们不在这些文件里。
- 旧版不认识的打扮选项不显示，文件里还在。**但谁在旧版里存一次打扮，他的新选项就没了**，再升上来时从 `looks-<时间>/` 里拿回他那一个文件。
- 聊天里的小程序变回普通链接，点开说没成功。

2026-12-25 在测试站照这个顺序退过一次，又升了回来：消息、打扮、棋局和 A Dark Room 的存档都在。测试站不能重建容器，所以第 5 步用停掉再启动 Fluxer 代替；线上还没有退过。

## 退回旧 BabaCom

1. 停掉本目录的服务：`docker compose -f compose.yaml -f compose.override.yaml stop`，再执行 `systemctl disable --now fluxer-check.timer fluxer-backup-offsite.timer fluxer-backup-apps.timer`，否则它们会一直报错。GitHub 上的 monitor 工作流也要停用。
2. 在 `/opt/nch/Web/deploy/nginx.conf` 里，只把 `app.beidi.games` 的 443 那一段换成 `nginx.conf.before-fluxer-trial-20261222` 里的同一段。**不要整份写回**：2026-12-24 核对时两份已经差 374 行，旧的那份没有 `cinema.beidi.games`，写回去会弄坏别的网站。先备份，用 `cat` 写回，不要用 `mv`，否则容器看不到改动。再执行 `docker exec web-web-1 nginx -t`，通过后才执行 `docker exec web-web-1 nginx -s reload`。
3. 在 `/etc/letsencrypt/renewal-hooks/deploy/` 里删掉 `restart-coturn-on-renew.sh`，再放回旧的：`cp -p /opt/fluxer-trial/restart-livekit-on-renew.sh.before-fluxer-20261222 /etc/letsencrypt/renewal-hooks/deploy/restart-livekit-on-renew.sh`。
4. 启动旧服务和它的备份：

   ```sh
   docker compose --project-directory /opt/babacom-alpha/app -f /opt/babacom-alpha/app/compose.yaml --env-file /opt/babacom-alpha/alpha.env start
   systemctl start babacom-alpha-backup.timer
   ```
