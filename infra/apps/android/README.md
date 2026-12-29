# BabaCom 的安卓薄壳

用系统自带的 WebView 打开 <https://app.beidi.games/>，再补上手机浏览器做不到的几样：锁屏后通话不断、锁屏时收到消息和来电、通知上能接听和挂断。界面全在服务器上，网页更新了，壳里就是新的。为什么做、怎样算过，见 [PRD](../../../docs/PRD.md)。

代码是三个 Java 文件和一段放进网页的 [`page.js`](res/raw/page.js)。`page.js` 开头列了壳和网页之间能说的话。

## 构建

在 Git Bash 里：

```bash
./build.sh release  # 正式包：打开线上站
./build.sh debug    # 调试包：能换网址、能连调试口
```

只用 Android SDK 和 JDK 17 自带的工具，不用 Gradle，构建时也不下载东西。先用 Android Studio 的 SDK Manager 装好 `build-tools` 36.0.0 和 `platforms/android-35`。SDK 或 JDK 不在默认位置时，用 `ANDROID_SDK_ROOT` 和 `JAVA17` 指过去。别的环境变量写在 [`build.sh`](build.sh) 开头。安装包在 `infra/fluxer/.local/apk/`，不入仓。

不给正式密钥时，正式包用本机的调试密钥签名，文件名是 `babacom-release-testkey.apk`，只能自己试，别发给人。

## 正式签名

安卓靠签名认人：同一把密钥签的包才能盖掉旧的。正式密钥由 Jack 生成和保管，不入仓，也不交给 Agent 或 CI。

**生成，只做一次。** 在 Git Bash 里。口令至少 6 位，输的时候屏幕上不显示：

```bash
export PATH="/c/Program Files/Microsoft/jdk-17.0.20.8-hotspot/bin:$PATH"
read -rs KEY_PASS; export KEY_PASS
keytool -genkeypair -keystore ~/babacom.jks -storepass:env KEY_PASS -alias babacom \
  -keyalg EC -groupname secp256r1 -validity 10000 -dname CN=BabaCom
```

**签名，每次发版。** 重新开一个窗口再做，顺便验一遍口令没记错：

```bash
read -rs KEY_PASS; export KEY_PASS
KEY=~/babacom.jks ./build.sh release
```

出来的文件叫 `babacom-release.apk`，这个才发给人。构建最后一行印出证书的 SHA-256：第一次记下来，以后每次都该一样。口令只从环境变量走，做完关掉窗口就没了。

**保管。** `babacom.jks` 另存两份，放在两个不同的地方，比如一个 U 盘和一个密码管理器。口令和文件分开放。

- **文件丢了，或口令忘了**：找不回来，也没有人能重发一把。只能换新密钥，装过的人要先卸载、再装新的，手机里的登录跟着没了。账号和聊天在服务器上，不受影响。
- **泄露了**：别人能做出冒充我们的更新，手机照样会装。要马上换新密钥，让大家卸载重装。

## 装

1. 把 `babacom-release.apk`（自己试用带 `testkey` 的那个）传到手机，点开安装。要 Android 8 或更新的系统。手机会先问允不允许从这个来源安装。
2. 登录。顶上有“开启桌面通知，及时获取新消息”的话，点“开启通知”，手机再问就准。没有这一条，就去网页设置的“通知”里打开“开启浏览器通知”。这个开关默认是关的，不开就收不到消息通知。以前在网页版里点过这一条的人、在同一台手机上登第二个账号的人，都看不到它。
3. 第一次通话时会问麦克风，要准。通知权限没给过的，这时也会一起问。

通知栏里会一直有一条“在等新消息”。它就是锁屏时收得到消息的原因，别关。通话时这一条变成“通话中”，上面有“挂断”。

按返回键先关掉开着的小程序，再退回上一页，最后退到桌面。退到桌面后通话和消息都不断。从最近任务里划掉就是真的退出，不再收消息。

## 换新版

直接装新的安装包，登录还在。两个包要用同一把密钥签名，版本号不能变小。

## 删

照常卸载，数据一起删掉。

## 数据放在哪

登录和网页的数据在应用自己的目录里，别的应用读不到，也不进系统备份。

## 发新版

1. 改 [`build.sh`](build.sh) 里的 `version`，用[正式密钥](#正式签名)构建。输出目录里会多两个文件：`BabaCom.apk` 是要发的，`android.txt` 是四行，版本、下载页的网址、哈希和字节数。
2. 把它们放进 `easy/`，再跑检查。APK 不入仓，`android.txt` 要提交：

   ```bash
   cp ../../fluxer/.local/apk/BabaCom.apk ../../fluxer/easy/android/
   cp ../../fluxer/.local/apk/android.txt ../../fluxer/easy/
   node --test ../../fluxer/android.test.mjs
   ```

3. 把 `build.sh` 和 `android.txt` 提交，走 PR 合并。这时别再重新构建，不然哈希就对不上了。
4. 上传到服务器：先传 `easy/android/`，再传 `easy/android.txt`。它一换，装了旧版的人会收到提醒，手机网页的设置里也会出现“安卓应用”。以后重传整个 `easy/` 时别把 APK 删掉。
5. 用 [`after-upgrade.mjs`](../../fluxer/after-upgrade.mjs) 查网上的 APK 是不是这一份，再在手机上真的下载、安装一次。

`android.txt` 没有第二行，就是还没有能发的包：壳不提醒，设置里没有这一项，下载页写着“安装包还没做好”。

打开应用时读这个文件，一天最多一次。有新版本就放一条不出声的通知，点了用浏览器打开下载页。壳自己不下载，也不安装。

## 已知限制

**通话**

- 一对一通话只剩自己满 3 分钟，壳会自动挂断。你打出去没人接、多人私信通话里别人都走了，也一样算。社区的语音频道不算。
- 接听、挂断、数人、认来电卡片和藏掉下载横幅，靠的是 Fluxer 网页里的几个内部名字。升级 Fluxer 后跑一次 [`after-upgrade.mjs`](../../fluxer/after-upgrade.mjs) 查它们还在不在，再试一次来电、响铃停了才输完密码的接听、挂断和对方先走。
- 手机设了锁屏密码时，按“接听”要先输密码才接通。“拒接”和“挂断”不用。
- 电话响 30 秒就停。停之前按了“接听”、停了以后才输完密码，只要对方还在通话里，照样接通。
- 锁屏上的来电通知是收起的，先点右边的箭头，才看得到“接听”和“拒接”。

**打开和通知**

- 没连上时，手机有了网或换了网，壳自己重试一次。网一直好着、是服务器断了，要自己点一下重试。
- 应用没开着就收不到。我们没有接 Google 的推送。
- 系统为了省电可能把应用关掉，有些品牌的手机管得更严。只在模拟器上试过，没有上真手机。
- 锁屏后，壳每 4 分钟让网页醒一下，不然满 5 分钟系统的 WebView 会把它暂停，就收不到消息了。模拟器上（WebView 124）连续试过 15 分钟，更久的没试。锁屏后系统把网页的定时器攒成一秒一批，所以消息通知比亮着屏时慢，一般在 1.5 秒内。强制让模拟器睡得很深时也收得到，有一条晚了 2.4 秒。
- 待命也用电：模拟器上锁屏 30 分钟用了约 7 秒处理器时间。真手机掉多少电没量过。
- 响铃时系统把应用关掉，来电通知还会响到满一分钟。按“拒接”马上收起。
- 没接到的来电不另外留通知，打开应用在私信里能看到。
- 没准通知权限的人看不到新版本提醒。安卓 13 起，也看不到来电通知。
- 在手机设置里关过通知权限，再准的时候，“开启浏览器通知”也要重新打开。

**登录**

- 用 Discord 登录时网页留在壳里，看不到地址栏。别的外站链接都用手机的浏览器打开。
- 只用本机的假 Discord 走通过，真的没试。Discord 要是让人去邮箱点链接确认，那个链接会在浏览器里打开，大概要回到壳里再登录一次。这是推断。
- 壳记住 Discord 的登录，下次会直接用同一个账号。要换账号，先在系统设置里清掉 BabaCom 的数据。
- 应用开着时手机突然断电，之后第一次或第二次打开可能要重新登录：WebView 存账号的本机数据库坏了，它会清空重建。在模拟器上直接断电重现了。正常重启两次、更新十次都没掉。账号和聊天在服务器上，不受影响。

## 在模拟器上试

只连自己开的模拟器，每条 `adb` 都带 `-s`。测试站的证书是自签的，用 `CA` 让调试包信它：

```bash
URL=https://<测试站>.localhost:<端口>/ CA=<证书>.pem ./build.sh debug
adb -s emulator-<端口> reverse tcp:<测试站端口> tcp:<测试站端口>
adb -s emulator-<端口> reverse tcp:<通话的 TCP 端口> tcp:<通话的 TCP 端口>
adb -s emulator-<端口> install -r ../../fluxer/.local/apk/babacom-debug.apk
```

- 模拟器每次重开都要重新 `reverse`。漏了通话那一个，电话会响，但接不通。
- 这样接通的通话走 TCP，丢包永远是 0。要量丢包就让它走 UDP：`adb -s … shell su 0 iptables -t nat -A OUTPUT -p udp -d 127.0.0.1 --dport <通话的 UDP 端口> -j DNAT --to-destination 10.0.2.2:<通话的 UDP 端口>`。要用能 `su` 的系统镜像（不带 Google Play 的）。
- 开模拟器时加 `-no-audio`，不会用到电脑的麦克风。
- 调试包的网页可以从电脑的 `chrome://inspect` 看。
- 试锁屏要先设密码：`adb -s … shell locksettings set-pin 1234`。没有密码时锁屏不算真的锁，结果会偏好。
- 看通话有没有收干净：`dumpsys activity services games.beidi.babacom` 里待命是 `types=0x40000000`，通话是 `types=0x00000082`；`dumpsys power` 里不该再有 `BabaCom:call`；`dumpsys audio` 最后一条该是 `rec stop`。
