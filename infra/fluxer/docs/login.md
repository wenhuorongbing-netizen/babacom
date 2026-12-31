# Discord 登录

已有账号的另一种登录方式，不能用来注册。

Fluxer 只能接一个 OpenID Connect 登录服务，不能直接接 Discord。`login` 容器夹在中间：对 Fluxer 是登录服务，对上游用 Discord 登录。它没有数据库，也不存文件。它只向 Discord 要用户号（`identify`），不读邮箱，也不看人在哪些 Discord 服务器里。Discord 的令牌用完就丢。代码在 `login-server.js`，nginx 设置在 `login.conf`，配置模板是 `login.env.example`。

**怎么关联：** 先用密码登录，在“设置 → 账号 → 登录信息”里关联 Discord，要再输一次密码。之后就能在登录页点“使用 Discord 继续”。解除关联也在那里，解除后那个 Discord 账号就不能再登录。一个 Discord 账号只能关联一个 BabaCom 账号，反过来也一样。

**谁能进：** 只有关联过的。没关联过的 Discord 账号会回到登录页，看到一句说明，不会多出账号。把关的是 `compose.override.yaml` 里的 `FLUXER_SSO_AUTO_PROVISION: "false"`，**只有这一处**：删掉它，有 Discord 账号的人都能进来，注册关着也一样。那句说明由 `easy/login.js` 显示，它坏了也没人能多进来。

**没有账号的人：** 登录页下面一直有灰字，告诉人要找邀请的人拿注册链接。从社区邀请链接进来的人，先看到“注册已关闭”，灰字也在那一页；点“已经有账号？去登录”，登录后照样进那个社区。它也在 `easy/login.js` 里，和 Discord 登录开没开无关。灰字下面有一条去下载页的链接，在我们自己的应用里不放。

**手机直接进 BabaCom：** Fluxer 在手机上打开或登录后停在空的“消息”页，`easy/login.js` 替人点开 BabaCom。它靠社区名认，社区改了名要一起改。人动手点了什么、按了返回，或者打开的是某个频道的链接，都不管。电脑上不做。

**改完密码：** 用重设链接改完密码，弹出来的框先说“密码改好了”，再问要不要存恢复工具包。开了两步验证的账号看不到这句，看到的是平常的话。

**网页没加载完：** 下载断了，Fluxer 只显示 “Failed to start”；刚升级、网又慢，会先打开旧网页，注册页显示“无法加载此页面”。这两种 `easy/login.js` 都自己重新加载，最多三次，再不行就请人换个网络。一直停在占位画面或空白，底部会有一个刷新按钮。合并了，还没上线。

**前提：** 后台的登录方式是“用户名”（现在就是）。改成邮箱登录的话，Fluxer 会向登录服务要邮箱，这里不给，就登录不了。

## 打开

**Jack 要亲手做的只有三件**，别的都由部署的人做：

- **甲、建应用。** 打开 [Discord 开发者后台](https://discord.com/developers/applications)，新建一个应用。在 OAuth2 页的 Redirects 里填 `https://app.beidi.games/oidc/discord`，一个字都不能差，保存。记下 Client ID，再点 Reset Secret 拿到 Client Secret。不用加机器人，也不用勾范围。
- **乙、填两个值。** 等部署的人做完下面第 4 步，在服务器的 `/opt/fluxer-trial/login.env` 里填 `DISCORD_CLIENT_ID` 和 `DISCORD_CLIENT_SECRET`。密钥只写在这个文件里，不发到聊天里。
- **丙、点一次。** 第 7 步之后，按上面的“怎么关联”关联自己的 Discord，退出，再点“使用 Discord 继续”。Discord 的页面说 redirect_uri 不对，就是甲里的网址填错了，改好再点一次。

部署的人做的，服务器上的命令都先 `cd /opt/fluxer-trial`：

1. 在服务器上执行 `curl -sS -o /dev/null -w '%{http_code}\n' https://discord.com/api/v10/gateway`。不是 200 就停下：服务器连不上 Discord，这个功能用不了。
2. 传 `login.conf`、`login-server.js`、`login.env.example`、`easy/login.js`、`easy/login-down.html` 和 `compose.override.yaml`，已经传过、内容一样的跳过。**`compose.override.yaml` 先和服务器上的那份比一遍**：服务器上多出来的行要留着，直接盖掉会丢掉别的功能。
3. [改 nginx](../README.md#改-nginx)，按 [`nginx.conf.example`](../nginx.conf.example) 加上 `/oidc/` 那一段，`sub_filter` 那行加上 `login.js`。`X-Forwarded-For` 那一行不能少：登录服务靠它按 IP 限速。这一步要在第 6 步之前，不然 Fluxer 第一次找不到登录服务，要多等一分钟。
4. 生成 `login.env`，自己的密钥也一起生成好，剩下两个 `CHANGE_ME` 给 Jack 填（乙）：

   ```sh
   (umask 077; cp -n login.env.example login.env)
   sed -i "s/^FLUXER_SSO_CLIENT_SECRET=.*/FLUXER_SSO_CLIENT_SECRET=$(openssl rand -hex 32)/" login.env
   ```

5. **查自动建号是不是真的关着**，见下面。不是 `false` 就不要往下做。
6. 执行 `up -d`（完整命令见[常用命令](../README.md#常用命令)），Fluxer 会重启一次。`env_file` 的写法要 Docker Compose 2.24 以上。
7. 在自己电脑上执行 `node after-upgrade.mjs https://app.beidi.games`。`login.env` 少填、填错，或者 Discord 不认密钥，它会说是哪一项，不会印出值。**只有甲里的网址它查不了**，要等丙。

## 自动建号是不是真的关着

拦住陌生人的只有这一项，后台又能盖过文件，所以不看文件，直接问 Fluxer 现在用的是什么。打开之前查一次，以后每次升级 Fluxer 再查一次。不用账号，也不用 Discord：

```sh
printf 'GET /admin/instance/config HTTP/1.1\r\nHost: localhost\r\nConnection: close\r\n\r\n' | docker exec -i fluxer-trial-fluxer-1 fluxerd dial operator | grep -o '"auto_provision":[a-z]*'
```

应该印出 `"auto_provision":false`。印出 `true`，或者什么都没有，都不要打开；已经开着就先按下面关掉。

**印出 `true`，或者改了 `login.env` 不起作用：** 是管理后台存过单点登录设置，存过的以后台为准。Discord 登录没开的时候在后台存一次，会连“关”一起存下，之后 `login.env` 就打不开了。所以不要在后台改单点登录设置，只改文件。清掉存过的，就回到按文件来（先[备份](../README.md#备份和恢复)）：

```sh
docker exec fluxer-trial-fluxer-1 fluxerd psql -- -c "delete from fluxer_kv where table_name = 'instance_configuration' and partition_key like '\"sso\\_%'"
docker restart fluxer-trial-fluxer-1
```

再查一次。要是已经有陌生人进来过，在后台处理掉多出来的账号。

## 关掉和撤掉

- **关掉：** 把 `login.env` 里的 `FLUXER_SSO_ENABLED` 改成 `false`，再 `up -d`。登录页的按钮会消失，用户名和密码照常能用，已经登录的人不会掉线。登录服务也看这一项：就算后台存过“开”，也没人能用 Discord 进来。改回 `true` 再 `up -d`，原来的关联都还在。
- **撤掉：** 删掉 `login.env`、nginx 里 `/oidc/` 那一段，以及 `compose.override.yaml` 里的 `login` 服务和 `fluxer` 的 `env_file`、`environment`、`extra_hosts`，再执行 `up -d --remove-orphans`。最后在 Discord 后台删掉那个应用。`sub_filter` 里的 `login.js` 留着，登录页那句灰字靠它。

## 已知限制

- 登录服务停掉时，密码登录、聊天和语音不受影响，但按钮还在，点了会看到“Discord 登录暂时用不了”。
- 那句说明在 Discord 点过同意之后的任何失败都会出现，包括超时，所以写的是“如果还没关联过”。
- 官方的 Windows 应用和手机应用没试过。`login.js` 只加在网页里，应用里没有它时，看到的是 Fluxer 自己的“请向此实例的管理员申请访问权限”。
- `login.env` 没填好时，`/oidc/` 的网址会说出是哪几项不对，谁都能看到，但只有名字，没有值。
- 重启登录服务，正登录到一半的人要重新点一次。
- 同一个 IP 每分钟最多点 30 次，可以连点 10 次，超了是 429。登录到一半的记录最多留 10 分钟，一共 1 MB。被人灌满时，偶尔有一次点登录会得到 500，再点一次就好。
- `login.env` 由 Fluxer 和登录服务一起读，两个容器都看得到对方的密钥。`FLUXER_SSO_ALLOW_PRIVATE_ADDRESSES=true` 让 Fluxer 不再检查登录服务的地址是不是内网地址，所以 `FLUXER_SSO_ISSUER` 只能指向自己的登录服务。
- 打开 Discord 登录页的是朋友自己的浏览器，所以朋友也要能连上 Discord。
- `FLUXER_SSO_ISSUER` 和 `login-server.js` 里 `discord:` 这个前缀，有人用过以后就不能改，否则所有人都对不上原来的账号。

## 以后加 QQ 或微信

要改四处：

1. `authorize` 先给一个让人选的页面，再按选的送去对应的上游。
2. 照 `discord` 再写一个回调，用自己的前缀。
3. `login.conf` 加这个回调的地址。
4. `login.env` 加它的密钥。

Fluxer 一个账号只能关联一个外部身份，所以同一个人不能既关联 Discord 又关联 QQ，除非到时让登录服务自己记住谁是谁。
