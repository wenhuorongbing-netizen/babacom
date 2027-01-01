# 语音服务器和私聊直连

## 语音服务器

| 在哪 | 地址 | 说明 |
|---|---|---|
| 首尔 | `app.beidi.games` | 主站自带的，查不到位置时用它 |
| 斯德哥尔摩 | `voice-eu.beidi.games` | 只跑 LiveKit，服务名 `babacom-voice`，[怎么装](#装一台只跑语音的服务器) |

频道没有指定区域时，**第一个进来的人离哪台近，整个频道就用哪台**，人走空了再重新选。德国的人和国内的人一起聊，也只用一台。想让某个频道固定用一台，在频道设置里选区域，或者通话时点按钮换。

### 通话时换服务器

电脑上在左下角的通话面板里，降噪按钮的左边；手机上在“音效”旁边。代码在 `easy/region.js`，由 `call.js` 放进去。为什么这样做见 [A19](../../../docs/ARCHITECTURE.md#a19-换语音服务器改频道的区域画质上限在网页里抬高)。

- 语音频道换的是频道的区域，下次还是它，直到有人再换。私聊换的是这一次通话，换过就回不到直连。
- **谁能换：** 正在那个语音频道里的人。有“管理频道”和“改语音区域”权限的直接改，其他人由[机器人](#让普通成员也能换)代改。没有机器人时，其他人点了会看到“这里还不能换，找管理员看看”。私聊不用机器人。
- **直播画质：** 在欧洲那台上通话时，网页里的上限是 1440p、120 帧、8 Mbps，别的时候是后台填的那几个数。按网址开头的 `voice-eu` 认，换域名或加一台要改 `region.js`。
- 换过去没成功时，菜单已经收起，看按钮上写的是哪台。
- 官方的 Windows 和手机应用没有这个按钮。

#### 让普通成员也能换

每个社区要请一次机器人。令牌只在建的时候显示一次，不要发给别人，也不要贴进聊天。

1. 用社区管理员的账号，在 Fluxer 的用户设置里打开应用页（英文界面叫 Applications），新建一个应用，名字随意，比如“换服务器”。复制机器人的令牌和应用的 ID。
2. 打开 `https://app.beidi.games/oauth2/authorize?client_id=应用的ID&scope=bot&permissions=9007199254742032`，选社区，确认。这个数是三个权限：看频道、管理频道、改语音区域。
3. 有不公开的语音频道，要在那个频道的权限里让机器人看得到。
4. 登录服务器，执行下面第一行，粘贴令牌后按回车，屏幕上不会显示。再执行后两行，只有 `apps` 会重建，正在玩小程序的人会断一下。

```sh
sudo bash -c 'umask 077; read -rsp "机器人令牌：" t; [ -n "$t" ] && printf "SERVER_BOT_TOKEN=%s\n" "$t" > /opt/fluxer-trial/apps.env'
cd /opt/fluxer-trial
sudo docker compose -f compose.yaml -f compose.override.yaml up -d
```

谁换的，写在社区的审计日志里。**不想让普通成员换了：** 把机器人请出社区，马上生效。

**停用斯德哥尔摩那台：** 管理后台把 `europe-server-1` 的 Draining 打开。[管理页](../README.md#管理页)的“服务器”里也能让它暂停接新通话。长期不用，再把 `check.sh` 里的 `voice-eu` 两处删掉，网址的个数减一，不然每小时都报警。

### 装一台只跑语音的服务器

斯德哥尔摩那台坏了重装，或者再加一台，都照这个。模板在 [`voice-node/`](../voice-node/)，是从现在这台抄下来的。**整套步骤还没有在空机器上走过。** 现在这台是 Debian 13，2 GB 内存。

1. 域名的 A 记录指到新机器，防火墙放行 TCP 80、443、7881 和 UDP 7882。云服务商自己的防火墙也要放行。
2. 在新机器上用 root 装 LiveKit。版本和首尔 Fluxer 自带的一样，在首尔执行 `docker exec fluxer-trial-fluxer-1 /opt/fluxer/current/bin/livekit-server --version` 能看到，现在是 1.12.0。换版本时，校验值从[发布页](https://github.com/livekit/livekit/releases)的 `checksums.txt` 里抄：

   ```sh
   apt update && apt install -y nginx certbot python3-certbot-nginx curl
   cd "$(mktemp -d)" && curl -fsSLO https://github.com/livekit/livekit/releases/download/v1.12.0/livekit_1.12.0_linux_amd64.tar.gz
   echo "9b89eb169c6c5795393bad6b52a9d0c73640a5993b37162558b4e249e5fe3aee  livekit_1.12.0_linux_amd64.tar.gz" | sha256sum -c - &&
     tar -xzf livekit_1.12.0_linux_amd64.tar.gz livekit-server &&
     install -D -m 755 livekit-server /opt/babacom-voice/livekit-server
   install -d -m 700 /etc/babacom-voice
   /opt/babacom-voice/livekit-server generate-keys   # 这台自己的一对密钥，第 3、4 步要用
   ```

3. 把 `livekit.yaml.example` 填好，存成 `/etc/babacom-voice/livekit.yaml`，权限 600。把 `babacom-voice.service` 放到 `/etc/systemd/system/`，执行 `systemctl daemon-reload && systemctl enable --now babacom-voice`。
4. **先在 Fluxer 管理后台登记，再接通网址。** Fluxer 只看网址回不回 `OK`，不看密钥对不对：反过来做，通话会被分到这台，却进不去。

   | 情况 | 怎么填 |
   |---|---|
   | 重装现在这台 | 在 Voice Servers 里编辑 `europe-server-1`，API Key 和 API Secret 换成新的一对。Draining 开着就关掉，Public IPv4 填过就换成新的 |
   | 再加一台 | 先在 Voice Regions 建区域，填经纬度；再在 Voice Servers 里加服务器，Endpoint 写 `wss://域名`，填这台的一对密钥。**服务器自己的经纬度留空**：只有一台填了，大家会全被分到那台。它一通就开始接通话，挑没人的时候加 |

5. 在首尔的 `turnserver.conf` 里放行这台：加一行 `allowed-peer-ip=新机器的公网 IP`，旧机器的那行删掉，再[重启中继](../README.md#常用命令)。正在走中继的通话会断。
6. 照 `nginx.conf.example` 放好 nginx 的设置，执行 `nginx -t && systemctl reload nginx`，再执行 `certbot --nginx --redirect -d voice-eu.beidi.games`。再加一台时，这几处的域名都换成新的。以后证书自己续。打开 <https://voice-eu.beidi.games/>，看到 `OK` 才算通。
7. 两个人进一个固定用这个区域的频道，说话、共享屏幕都正常才算好。
8. 只有再加一台时要做：新域名加进 `check.sh`（网址、个数、证书三处），新区域加进 `easy/region.js` 和管理页 `easy/admin/app.js` 的 `places`，不然按钮里没有它。

### 位置数据

位置按 IP 查，数据是 [DB-IP](https://db-ip.com) 的 City Lite（CC BY 4.0），放在 `/opt/fluxer-trial/geoip/city.mmdb`，不入仓，也不在备份里。没有这个文件，通话都去首尔。安装和更新，用 root 执行：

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

## 私聊通话默认走直连

Fluxer 每次打私聊电话都弹窗问要不要用 P2P，没有记住选择的设置。`easy/p2p.js` 替本人选：打出和接听都直接走 P2P，约 15 秒连不通就自动改走服务器。nginx 把它加进 Fluxer 的每个网页，Fluxer 本身没改。后台的直连开关见[后台要改的默认值](../README.md#后台要改的默认值)。

- 开关在 Fluxer 的“设置 → 语音和视频 → 通话中的行为 → 私聊通话走 P2P 直连”，默认开。存在 `bb_p2p` 这个 cookie 里，每台设备各设各的。
- 关掉后，自己打出的走服务器。别人用 P2P 打来时照常弹窗问。
- 只管私聊。社区语音频道不变。
- **官方 Windows 应用没有这个开关，打电话还是会问**，按回车就是 P2P。它用自己带的网页文件，不经过 nginx。接听时可以勾“不再询问，始终同意”。
- [自己的 Windows 壳](../../apps/windows/README.md)打开的是网页版，也有这个开关，直连和走服务器都能打通。
- 刚响铃半秒内就接，打出的一方可能会看到“Couldn't join the P2P call. Try again.”，网页版也一样。响两三秒再接就没事。
- 改完 `p2p.js` 传上去就行。每个人的浏览器有离线缓存，nginx 里加上这一行之后，第二次打开网页才生效。
- 要关掉：删掉 nginx 里 `sub_filter` 那行的 `p2p.js` 并重新载入，Fluxer 就恢复成每次都问。
