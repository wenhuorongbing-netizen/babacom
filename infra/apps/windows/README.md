# BabaCom 的 Windows 薄壳

一个窗口打开 <https://app.beidi.games/>，再补上网页做不到的几样：切到别的窗口也能按住说话、收到托盘不断线、桌面提示、新版本提醒。界面全在服务器上，网页更新了，壳里就是新的。为什么做、怎样算过，见 [PRD](../../../docs/PRD.md)。

代码只有 [`Program.cs`](Program.cs)，用 Windows 自带的编译器，不用装开发工具。

## 构建

在 Git Bash 里：

```bash
mkdir -p ../../fluxer/.local/webview2
curl -fL -o ../../fluxer/.local/webview2/microsoft.web.webview2.1.0.4443.33.nupkg https://www.nuget.org/api/v2/package/Microsoft.Web.WebView2/1.0.4443.33
./build.sh <空的输出目录>
```

前两行只要做一次，下载的是微软的 WebView2 包，约 9.9 MB，不入仓。包的版本和 SHA-256 写在 [`build.sh`](build.sh) 里，对不上就停；三个 DLL 不是微软的有效签名也停。别拿别的软件里带的同名文件去发。

输出目录里有两样要用：

- `BabaCom.zip`：发给朋友的，里面是程序、三个 DLL、WebView2 的许可和第三方声明。
- `windows.txt`：四行，版本、下载页的网址、zip 的 SHA-256、zip 的字节数。壳和下载页都读它。

同样的代码再构建一次，zip 的哈希也会变，所以这两个文件要用同一次构建出来的。

## 装

1. 照[下载页](https://app.beidi.games/easy/windows/)上写的下载、解压、打开。换新版也照那一页。
2. 说没有 WebView2 时，照提示到微软的网站装一个。Windows 11 自带。
3. 登录后在网页的设置里做两件事，各做一次：
   - **通知**：打开“开启浏览器通知”，默认是关的。
   - **按住说话**：在“语音和视频”里打开，录一下快捷键。壳默认用 F8，两边要一样。要换键，先右键点托盘图标改壳的，再到网页里重录。录完按了没反应，按 F5 刷新。

关窗口只是收到托盘，通话不断。要退出，右键点托盘图标，选“退出”。

## 删

照[下载页](https://app.beidi.games/easy/windows/)的“不想用了”做。壳自己不写注册表，也不开机启动。Windows 会记下运行过这个程序，比如托盘图标的显示设置，不用管。

## 数据放在哪

都在 `%LOCALAPPDATA%\BabaCom`：浏览器的数据，包括登录，和壳自己的 `settings.txt`（按键、窗口的大小和位置）。别把这个文件夹发给别人，里面有你的登录。

## 发新版

1. 改 [`Program.cs`](Program.cs) 开头的版本号。版本号只在这里写，下面都是抄过去的。
2. [构建](#构建)到一个空目录。
3. 把两个文件放进 `easy/`，再跑检查。zip 不入仓，`windows.txt` 要提交。

   ```bash
   cp <输出目录>/BabaCom.zip ../../fluxer/easy/windows/
   cp <输出目录>/windows.txt ../../fluxer/easy/
   node --test ../../fluxer/windows.test.mjs
   ```

4. 把 `Program.cs` 和 `windows.txt` 提交，走 PR 合并。这时别再重新构建，不然哈希就对不上了。
5. 上传到服务器。先传 `easy/windows/`，里面的 zip 放在 `/opt/fluxer-trial/easy/windows/BabaCom.zip`；再传 `easy/windows.txt`，它一换，朋友就会收到提醒。nginx 不用改，也不用重启：`/easy/` 下面的文件都由 `easy` 容器直接给出去，每次都会检查有没有新的。zip 不在仓库里，以后重传整个 `easy/` 时别把它删掉。
6. 确认网上的 zip 就是本机构建的这一份。下面的检查把它下载下来，和 `windows.txt` 里的哈希比，不登录：

   ```bash
   node ../../fluxer/after-upgrade.mjs https://app.beidi.games
   ```

7. 打开[下载页](https://app.beidi.games/easy/windows/)，看版本号是新的，再真的下载、解压、打开一次。

壳每次启动读一次 `windows.txt`，有新版本就在托盘里提示，点了用浏览器打开下载页。没有第二行就不提醒。壳自己不下载，也不运行别的程序。

**换 WebView2 的版本：** 改 `build.sh` 里的版本号和 SHA-256，[构建](#构建)里那条下载命令的版本号也改成一样的。新的 SHA-256 用 `sha256sum` 算下载来的包。

升级 Fluxer 后跑一次 [`after-upgrade.mjs`](../../fluxer/after-upgrade.mjs)，它会查壳靠的那些记号还在不在。再试一次按住说话和通知。

## 已知限制

**按住说话**

- 不支持鼠标侧键。那要装一个能看到所有按键的钩子，我们不装。
- 选中的键被壳占用，别的软件和游戏收不到。别的软件先占了，壳就用不了，托盘菜单里会写“没生效”。
- 游戏以管理员身份运行时，壳可能读不到按键。这是推断，没试过。
- 靠 Fluxer 不检查按键是不是真人按的。它改了这一点，按住说话就失效。
- `Ctrl+Shift` 开头的组合键，在网页里录完要刷新才认，原因没查清。`Ctrl+Alt+Shift+K` 刷新后能用，`Ctrl+Shift+K` 刷新后没试。

**通知**

- 完全退出后收不到。WebView2 不支持网页关掉以后的推送。
- 连着来几条时，只有最近那条点得开。
- Windows 的提示自己带声音，可能和网页的提示音叠在一起。

**其他**

- 程序没有签名，所以第一次打开会被拦。开了智能应用控制的电脑可能直接拦掉，只能用网页版。
- 没解压、直接在压缩包里打开，程序找不到旁边的 DLL，起不来，在 Windows 11 上试，没有任何提示。
- 开“按住说话”时弹出的说明，被壳换成了一句中文，网页用别的语言时也是中文。
- 共享屏幕时对方听不听得到系统声音，还没有人试。
- 正在语音里时，断网 8 秒通话不断；断 45 秒，或把程序冻住 2 分钟（代替电脑睡眠），再回来要自己重新加入语音。文字消息自己会补上。

## 测试

`--test` 让窗口待在屏幕外、不抢前台，不显示托盘图标，不打开外部网址；这时从标准输入收命令，见 `ReadTestCommands`。`--url` 换网址，`--data` 换数据文件夹，`--log` 写日志，`--browser-args` 传浏览器参数。测通话时带上 `--use-fake-device-for-media-stream`，不然会开真麦克风。
