# Fluxer 部署

用官方镜像，不改源码。线上地址 <https://app.beidi.games>，服务器目录 `/opt/fluxer-trial`。

| 文件 | 作用 |
|---|---|
| `compose.yaml`（不入仓） | [官方发布页](https://github.com/fluxerapp/fluxer/releases)下载的原文件，版本号就在里面 |
| `compose.override.yaml` | 我们和官方不同的设置，另加 coturn（通话连不通时用的中继） |
| `fluxer.env.example`、`turnserver.conf.example` | 配置模板；真文件只在服务器上，权限 600 |
| `easy/` | 老人版网页，地址 <https://app.beidi.games/easy/>。里面的 `sounds/` 是“音效板”，地址 <https://app.beidi.games/easy/sounds/>；`looks/` 是“打扮”，地址 <https://app.beidi.games/easy/looks/>；`style/` 是几个网页共用的设计元素；`p2p.js` 让[私聊通话默认走直连](#私聊通话默认走直连)；`login.js` 是 [Discord 登录](#discord-登录)失败时的那句说明；`sounds/web.js` 让官方网页版也随时听得到音效板。需求见 [PRD](../../docs/PRD.md) |
| `easy.conf`、`looks-server.js` | 上面这些网页的 nginx 设置，和“打扮”的读和存 |
| `easy/apps/`、`apps-server.js`、`apps-pack.mjs`、`apps-test/` | [小程序](#小程序)：网页和接口、服务器上的中继、打包、测试 |
| `backup-apps.sh`、`fluxer-backup-apps.*` | 每天[备份](#小程序)小程序的房间和存档 |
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

### 发注册链接

管理后台 → Instance Config → Registration Controls → Create Admin-Issued Registration URL。每人发一条：Label 写给谁，Expires In Days 填 `7`，Max Uses 填 `1`。链接谁拿到都能用，只私下发。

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

- **四套风格**：动漫、帅气、霓虹、樱花日式。每套有头像框、铭牌、资料卡特效、名字样式四样，可以整套穿，也可以拆开配。一套画在一个文件里（`looks/sets/`），颜色、小图和动法写在文件开头。
- **素色**：不成套的单件，写在 `looks.js` 里。

没有人穿的款式不进 `all.css`；很多人穿同一款，画只发一份，每多一个人只多一串用户号。打扮网页翻到哪套才下载哪套。

存之前，服务器拿登录令牌问 Fluxer“这是谁”，所以只能改自己的。令牌不保存，也不写日志。

社区标签和渐变身份组存成 `looks/g<社区号>.json`，只有社区的所有者、管理员和有“管理身份组”权限的人改得了。标签最多 4 个汉字、字母或数字，戴不戴由各人自己选。渐变是按身份组现在的颜色认的。

自己挑的名字样式和身份组的颜色，哪个优先，每个社区单独定，存在同一个文件里（`over`）。没定过的社区是名字样式优先。社区的所有者、管理员和有“管理社区”权限的人在打扮网页里改。选了身份组优先，那个社区的聊天和成员名单里，字换回身份组的颜色，字体、斜体和底下那一笔留着；没有身份组颜色的人不变。

应用图标和来电铃声只管这台设备，不经过服务器：

- 图标记在 `bb_icon` 这个 cookie 里。nginx 给 Fluxer 的每个网页加上 `looks/icon.js`（和 `p2p.js` 同一行 `sub_filter`），它换掉标签页图标和安装用的清单。已经装好的要删掉再装。
- 铃声由 `looks/rings.js` 现算，没有音频文件，存进 Fluxer 自己放“自定义提示音”的浏览器数据库。老人版用同一个选择。
- Windows 应用换不了图标；铃声要先存成文件，再到它的设置里自己放。

资料卡颜色只画在卡片最上面 5 像素的一条，选了边框的话边框也用它。卡片其余部分不变，所以选什么颜色都不影响看字。

加一套：照 `looks/sets/` 里的样子写一个文件，在 `looks.js` 的 `packs`、`looks-server.js` 开头和 `after-upgrade.mjs` 的网页清单里各加一处。删一套就删这几处。

加一款素色：在 `looks.js` 里加数据，在 `names.js` 里加名字和一句说明；头像框的名字在 `style/parts.js`，跟着音量动的画法在 `style/voice.js`。删一款就删这几行，已经选了它的人等于没选。改完执行 `node --test looks.test.mjs`，它往每个能输入的字段塞注入串，也查有没有循环动画。

已知限制：

- 别人最多等 5 分钟才看到新的打扮，因为 Fluxer 每 5 分钟重新读一次公开信息。刷新可以马上看到。
- Windows 应用只用它的过滤代码验证过，没在装好的应用里看过。
- Fluxer 里只有 CSS，拿不到音量。所以聊天里的头像框是静止的淡光，说话时变亮。跟着音量动的只在打扮网页和老人版的通话里。
- 语音频道列表那一行没有用户号，只能认头像网址。没传过头像的人，那一行不变。
- 样式靠 Fluxer 写在页面上的 `data-flx` 记号找位置，升级 Fluxer 后要看一眼还在不在。
- 资料卡特效在卡片打开时放一次，约 1 秒，然后停住。系统里开了“减少动态效果”的人只看到停住的样子。
- 资料卡和语音频道列表里没有身份组颜色，所以那两处总是名字样式。通话来电卡片、私聊顶栏和“某某来了”这几处的名字不变。
- 退出社区后，标签留到本人下次保存打扮。
- 在 Fluxer 里改了身份组的颜色，渐变就不见了，要在打扮页重选。颜色一样的身份组分不开，没有颜色的认不出来。
- 浅色主题里不画铭牌。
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
const { data, at, now } = await app.load()    // 存档，每人每个小程序一份，各玩法共用。at 是上次存的时间，now 是现在，都是服务器的钟
await app.save(data)                          // 存不上会抛错；status 是 409 表示另一台设备先存了，要重新 load
const act = app.room({
  start: ({ setup, random }) => 局面,
  step: (局面, { n, by, name, at, do: 操作, sit, tick, random }) => 新局面,   // 不合规则就 return，这一步不算
}, (局面, { n, here, online, waiting }) => {})  // 局面变了就画。here 是在场的人，waiting 是我发了还没记下的
act({ from: 'e2', to: 'e4' })                 // 走一步。中继只管坐没坐下，轮到谁、能不能走，由 step 按 by 判断
act.sit(0); act.stand()                       // 坐下、起身。成了就是一步，step 收到 sit 是座位号或 null，没有 do；这时座位已经定了，不能不认
```

**单人的还有三句，** `webgame.js` 已经替游戏说了。参数不对，`sdk.js` 抛 `TypeError`；外壳会再查一遍，内容不对、或者说话的不是单人小程序，就当没听见，`pick` 会抛错：

```js
app.unsaved(status)                           // 没存上，status 是 save 抛的那个。外壳一直写着原因；不带参数是存上了，收起来
await app.pick({ size, note }, { size, note }, at)  // 两台设备都存了，弹框让人选：这台的，另一台的。size 是字节数，note 是一句说明，可以不写，只显示一行 40 个字；at 是另一台存的时间。选了这台的才回来，选另一台的会重新打开
app.reopen()                                  // 说一声自己会重新加载。没说过就加载第二次，外壳当成它想跳走，会关掉它
```

**规则要守的：** `step` 是纯函数，局面能转成 JSON，转一圈回来还是一样。随机用 `random()`，时间用 `at`；里面调 `Date.now()`、`Math.random()` 会抛错。不要改传进来的局面，它是冻住的。`Math.sin` 这类函数和按语言排序，各浏览器结果可能不同，也别用。每 10 步对一次局面的哈希（走得飞快时每 100 步），玩的人之间对不上，先都从头重算，还不对就告诉大家；看的人和玩的人对不上，只有他自己重算。操作对房间里的人都是公开的，所以暂时做不了要藏牌的游戏。

**放一个现成的网页游戏。** 只能单人玩。游戏的文件原样放进 `easy/apps/<名字>/game/`，一个字不改，许可证也放进去。旁边自己写两个文件：`manifest.json`（`kind` 写 `solo`，`entry` 写 `main.js`）和 `main.js`：

```js
import { run } from 'app/vendor/webgame.js'
await run('game/index.html')
```

再跑 `node apps-pack.mjs`。照着 `apps-test/idle/` 抄。脚本按网页里的顺序执行，图片、样式、声音和 `fetch` 都换成包里的文件，外面的网址加载不到，会跳过。游戏写进 `localStorage` 的东西攒 3 秒存到服务器，隐藏或关掉的那一下马上存，隐藏着的时候 30 秒存一次；没存上、或者另一台设备也在玩，外壳会说。

两台设备的进度接不上时，框里写着两份各多大、什么时候存的。想让人看得懂，就给一句说明，`items` 是那一份 `localStorage` 的内容；出错或不是字符串就当没写：

```js
await run('game/index.html', { note: items => `第 ${JSON.parse(items.save).day} 天` })
```

**包大的话写 `later`。** 不写就是全部下完才开始。写了的文件游戏要到哪个先下哪个，其余的在后台接着下，下次就都在浏览器里；开了省流量的只下要到的。没下到之前图是空的，声音等到了再响。直接写 `"later": ["game/"]` 就行，拿不准的只有一种：游戏等图全部到了才开始，那写不写一样慢。打开时 20 秒没有一点进展才算失败，慢不算。改了一个文件，下次只重新下那一个。

不管的有：`XMLHttpRequest`、Web Worker、`sessionStorage`、样式里的 `@import`、写在 `style="…"` 里的 `url()`、文件名里的 `#`、`?`、`%`。`eval` 和 `new Function` 被沙箱拦着，不能放开。

**座位：** 先到先得，一人一个，记的是人，掉线、关掉、中继重启后回来都还坐着。不收的操作不进房间，也不占大小，只有发的人看到原因：没坐下是 428，座位坐不了是 423。

**长期开着的房间：**

- **写不满。** 离上次压过了 1,000 步，或新的步占到 256 KB，中继就在对账时向一个玩的人要当时的局面，换掉那之前的步。进来的人从这份局面开始算。要两个玩的人算得一样才收；只有一个玩的人在场时只能信他。局面本身超过 512 KB 就压不了，房间最后会写满。
- **换规则。** `rules` 加 1 时，把旧的 `rules.js` 原样存成 `old/<版本>.js`，再加一个 `export const upgrade = (局面, { at, random }) => 新样子的局面`。它引用的文件以后变了、会影响旧结果的，也要存一份。下一个人进来时中继记一行“换到第几版”，那之前的步用旧规则算，到这一行换局面，之后用新规则。还开着旧版的人会看到“重新打开就能接着玩”。
- **时间。** 清单里写了 `tick`，房间里有人、又这么多秒没有新的一步，中继就记一步 `{ n, at, tick: true, random }`，没有 `by`。没人在的时候不记，有人进来时马上补一次。所以作物熟没熟，在 `step` 里拿 `at` 减去种下的时间就行。还没人走过第一步的房间没有钟。

**它在哪里跑：** 没有来源的沙箱框，读不到登录、cookie 和存储，也发不了网络请求，图片和声音只能用包里的。**但它仍能用 WebRTC 和域名查询把看到的东西递出去**（Chrome 里实测，关不掉），所以只放我们看过代码的小程序，让成员自己上传之前要先解决。每 2 秒问它一次，约 10 秒不回答就关掉。`style/tokens.css` 和 `parts.css` 已经加好。老人版里 `1rem` 是 20px，别的地方是 14.5px，所以字号用 `rem`。

**上限：** 一步 4 KB，一个房间 1 MB，一份存档或快照 512 KB，一个成员 32 MB，全部 512 MB；每人每秒 20 个请求、同时 8 个房间。每个小程序都要先下的 `easy/apps/sdk.js` 和 `easy/vendor/webgame.js`，各不超过 8192 字节，测试守着。90 天没人动的房间会删，存档不删。一个成员占的是他开的房间，加上他的存档，每个文件多算 4 KB；开了没人玩的房间也占，一间约 4.2 KB。占满了，他开不了新房间，在自己开的房间里走不了，存档不能再变大，只有他看到原因（402）；别人在他开的房间里照常，他在别人开的房间里也照常。提示里有“去腾地方”，点了到下面说的那一页。关网页那一刻发出的存档，超过 60 KB 的浏览器不保证送到。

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

**怎么关联：** 先用密码登录，在“设置 → 账号 → 登录信息”里关联 Discord，要再输一次密码。之后就能点“用 Discord 登录”。解除关联也在那里，解除后那个 Discord 账号就不能再登录。一个 Discord 账号只能关联一个 BabaCom 账号，反过来也一样。

**谁能进：** 只有关联过的。没关联过的 Discord 账号会回到登录页，看到一句说明，不会多出账号。把关的是 `compose.override.yaml` 里的 `FLUXER_SSO_AUTO_PROVISION: "false"`，**只有这一处**：删掉它，有 Discord 账号的人都能进来，注册关着也一样。那句说明由 `easy/login.js` 显示，它坏了也没人能多进来。

**前提：** 后台的登录方式是“用户名”（现在就是）。改成邮箱登录的话，Fluxer 会向登录服务要邮箱，这里不给，就登录不了。

### 打开

1. 打开 [Discord 开发者后台](https://discord.com/developers/applications)，新建一个应用。在 OAuth2 页的 Redirects 里填 `https://app.beidi.games/oidc/discord`，保存。记下 Client ID，再点 Reset Secret 拿到 Client Secret。
   不用加机器人，也不用在后台勾范围：`identify` 是登录时由我们的服务要的。
2. 把 `compose.override.yaml`、`login.conf`、`login-server.js`、`easy/login.js` 传到 `/opt/fluxer-trial`。在服务器上把 `login.env.example` 复制成 `login.env`，权限 600，填好三个 `CHANGE_ME`：Client ID、Client Secret，和一个自己生成的随机密钥。密钥只放在这个文件里。
3. 先在服务器上执行 `curl -sS -o /dev/null -w '%{http_code}\n' https://discord.com/api/v10/gateway`。不是 200 就停下：服务器连不上 Discord，这个功能用不了。
4. 执行 `up -d`（完整命令见[常用命令](#常用命令)），Fluxer 会重启一次。`env_file` 的写法要 Docker Compose 2.24 以上。
5. 按 [`nginx.conf.example`](nginx.conf.example) 把 `/oidc/` 那一段加进服务器的 nginx，`sub_filter` 那行加上 `login.js`，检查后重新载入。`X-Forwarded-For` 那一行不能少：登录服务靠它按 IP 限速。
6. 等一分钟，`https://app.beidi.games/api/v1/auth/sso/status` 应该写着 `"enabled":true`。
7. **先用一个没关联过的 Discord 账号试：** 应该回到登录页，Fluxer 后台的用户数不变。要是进去了，就是后台存过打开自动建号的设置：先按下面关掉 Discord 登录，在后台把自动建号改成关，处理掉多出来的账号，再重新打开。最后关联一个账号，用它登录一次。

### 关掉和撤掉

- **关掉：** 把 `login.env` 里的 `FLUXER_SSO_ENABLED` 改成 `false`，再 `up -d`。登录页的按钮会消失，用户名和密码照常能用，已经登录的人不会掉线。`login` 容器还开着，但没人能用它登录。
- **撤掉：** 删掉 `login.env`、nginx 里 `/oidc/` 那一段和 `sub_filter` 里的 `login.js`，以及 `compose.override.yaml` 里的 `login` 服务和 `fluxer` 的 `env_file`、`environment`、`extra_hosts`，再执行 `up -d --remove-orphans`。最后在 Discord 后台删掉那个应用。
- `FLUXER_SSO_` 开头的几项，包括关掉自动建号的那一项，在 Fluxer 管理后台存过的话以后台的值为准。所以不要在后台改单点登录设置，只改文件。

### 已知限制

- 登录服务停掉时，登录页和密码登录不受影响，但按钮还在，点了会看到 502。
- 那句说明在 Discord 点过同意之后的任何失败都会出现，包括超时，所以写的是“如果还没关联过”。Windows 和手机应用没试过；`login.js` 只加在网页里，应用里没有它时，看到的是 Fluxer 自己的“请向此实例的管理员申请访问权限”。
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

升级：先备份，再换成新版官方 `compose.yaml`，然后 `up -d`。升完执行 `node after-upgrade.mjs https://app.beidi.games`，它不登录，只看字体、`/easy/` 页面、小程序的中继、Discord 登录服务、`data-flx` 记号和 `sounds/web.js` 要认的那段官方代码还在不在；收发消息和通话仍要自己试。先确认硬盘至少有 8 GB 空闲，新旧镜像会同时占地方。[升级说明](https://docs.fluxer.com/operator/upgrades/)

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
