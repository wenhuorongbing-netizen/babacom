# 语音服务器和私聊直连

## 语音服务器

| 在哪 | 地址 | 说明 |
|---|---|---|
| 首尔 | `app.beidi.games` | 主站自带的，查不到位置时用它 |
| 斯德哥尔摩 | `voice-eu.beidi.games` | 只跑 LiveKit，服务名 `babacom-voice`，设置在那台机器的 `/etc/babacom-voice/livekit.yaml`，里面有密钥 |

频道没有指定区域时，**第一个进来的人离哪台近，整个频道就用哪台**，人走空了再重新选。德国的人和国内的人一起聊，也只用一台。想让某个频道固定用一台，在频道设置里选区域。

**停用斯德哥尔摩那台：** 管理后台把 `europe-server-1` 的 Draining 打开。[管理页](../README.md#管理页)的“服务器”里也能让它暂停接新通话。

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
