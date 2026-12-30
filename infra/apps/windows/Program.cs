// BabaCom 的 Windows 薄壳：一个窗口打开我们的网页，再补上网页自己做不到的几样。说明见 README.md。
// C# 5 语法：用 Windows 自带的 csc.exe 就能编译。
using System;
using System.Collections.Generic;
using System.Diagnostics;
using System.Drawing;
using System.IO;
using System.IO.Compression;
using System.Linq;
using System.Net;
using System.Reflection;
using System.Runtime.CompilerServices;
using System.Runtime.InteropServices;
using System.Security.Cryptography;
using System.Text;
using System.Threading;
using System.Threading.Tasks;
using System.Windows.Forms;
using Microsoft.Web.WebView2.Core;
using Microsoft.Web.WebView2.WinForms;

// 版本号只写在这里，build.sh 抄进 windows.txt。发新版的步骤见 README.md。
[assembly: AssemblyVersion("1.3")]

static class Program
{
    [STAThread]
    static int Main(string[] args)
    {
        SetProcessDPIAware();
        Application.EnableVisualStyles();
        Place.Init(args);
        var pack = Assembly.GetExecutingAssembly().GetManifestResourceStream("BabaCom.zip");
        if (pack != null) return Setup.Install(pack, args);
        if (Array.IndexOf(args, "--uninstall") >= 0) return Setup.Remove(args);
        // 直接在压缩包里双击，Windows 只拿出这一个文件，旁边的 DLL 都不在。
        string here = Path.GetDirectoryName(Application.ExecutablePath);
        if (new[] { "Microsoft.Web.WebView2.Core.dll", "Microsoft.Web.WebView2.WinForms.dll", "WebView2Loader.dll" }.All(f => File.Exists(Path.Combine(here, f)))) return Run(args);
        const string say = "BabaCom 旁边少了几个文件，打不开。\n\n右键点下载的 BabaCom.zip，选“全部解压缩”，再打开解压出来的 BabaCom。里面的文件要留在一起。";
        if (Place.Test) Console.Error.WriteLine(say);
        else MessageBox.Show(say, "BabaCom");
        return 1;
    }

    // 单独一个方法：上面查完文件才会走到这里，才去加载 WebView2 的 DLL。
    [MethodImpl(MethodImplOptions.NoInlining)]
    static int Run(string[] args)
    {
        // 换成新版时，旧的那个会带着自己的进程号把我们打开。等它退干净，不然会以为 BabaCom 已经开着。
        int old = Array.IndexOf(args, "--after");
        if (old >= 0)
        {
            try { using (var p = Process.GetProcessById(int.Parse(args[old + 1]))) p.WaitForExit(15000); }
            catch (ArgumentException) { } // 已经退了
            args = args.Take(old).Concat(args.Skip(old + 2)).ToArray();
        }
        bool hidden = Array.IndexOf(args, "--hidden") >= 0;
        args = args.Where(a => a != "--hidden").ToArray(); // 换成新版是人点的，那时要看得见窗口
        var form = new Shell(args, hidden);
        // 一个数据目录只开一个。已经开着就叫它出来，自己退掉。
        bool first;
        var wake = new EventWaitHandle(false, EventResetMode.AutoReset, Place.Instance, out first);
        if (!first)
        {
            if (hidden) return 0; // 开机时自动来的，不用叫出窗口
            AllowSetForegroundWindow(-1);
            wake.Set();
            return 0;
        }
        form.WakeOn(wake);
        Application.Run(form);
        Monitor.Enter(Updater.Swap); // 正在换文件就等它换完。不放开，免得退出的时候又开始换
        if (form.Restart) Place.Start(Application.ExecutablePath, args.Concat(new[] { "--after", Process.GetCurrentProcess().Id.ToString() }));
        return form.ExitCode;
    }

    [DllImport("user32.dll")]
    static extern bool SetProcessDPIAware();
    [DllImport("user32.dll")]
    static extern bool AllowSetForegroundWindow(int processId);
}

// 下载新版，核对，换掉自己的文件。哪一步不对就抛异常，文件还是原来的。为什么要签名，见 docs/ARCHITECTURE.md 的 A11。
static class Updater
{
    // 签名库里“BabaCom Windows”那把的公钥，P-256 的 X 和 Y。windows.test.mjs 会核对。
    const string PublicKey = "Yingjl5apYlg2Svoqoon4xFvuBnkM6t8qT+YdWZPLRTg6uWwpEv+JYmRD85c7dNsSfrmOfYAQGEVbDBxWTsnEA==";
    const int MaxBytes = 20 * 1024 * 1024;
    public static readonly object Swap = new object(); // 换文件时拿着
    static readonly string Here = Path.GetDirectoryName(Application.ExecutablePath), Work = Path.Combine(Here, ".babacom-update");

    // line 是 windows.txt 的每一行：版本、下载页、zip 的 SHA-256、字节数、签名。
    public static void Install(Uri home, string[] line)
    {
        if (line.Length < 5 || line[4] == "") throw new InvalidDataException("no signature");
        int bytes = int.Parse(line[3]);
        if (bytes <= 0 || bytes > MaxBytes) throw new InvalidDataException("bad size");
        // 先查签名再下载：签的是版本、哈希和字节数，下面都照它核对。
        if (!Signed("BabaCom Windows\n" + line[0] + "\n" + line[2] + "\n" + line[3], Convert.FromBase64String(line[4]))) throw new InvalidDataException("bad signature");

        string mine = Path.Combine(Work, line[0]), fresh = Path.Combine(mine, "new"), backup = Path.Combine(mine, "old");
        if (Directory.Exists(mine)) Directory.Delete(mine, true); // 上次没换成留下的
        Directory.CreateDirectory(fresh); // 文件夹写不进去，到这里就停
        Directory.CreateDirectory(backup);
        byte[] zip = Download(new Uri(home, "/easy/windows/BabaCom.zip"), bytes);
        using (var sha = SHA256.Create())
            if (BitConverter.ToString(sha.ComputeHash(zip)).Replace("-", "").ToLowerInvariant() != line[2]) throw new InvalidDataException("bad hash");
        var names = new List<string>();
        using (var pack = new ZipArchive(new MemoryStream(zip)))
            foreach (var item in pack.Entries)
            {
                if (item.Name == "" || item.Name != item.FullName || item.Name.IndexOfAny(Path.GetInvalidFileNameChars()) >= 0) throw new InvalidDataException("bad name " + item.FullName);
                using (var from = item.Open()) using (var to = File.Create(Path.Combine(fresh, item.Name))) from.CopyTo(to);
                names.Add(item.Name);
            }
        string exe = Path.GetFileName(Application.ExecutablePath);
        if (!names.Remove("BabaCom.exe")) throw new InvalidDataException("no exe");
        if (exe != "BabaCom.exe") File.Move(Path.Combine(fresh, "BabaCom.exe"), Path.Combine(fresh, exe)); // 朋友改过名字，照他的名字换
        names.Add(exe); // 程序自己最后换

        // 正在用的程序和 DLL 不能覆盖，也不能删，但可以挪开。所以换和退都只用挪的。
        // 不用 File.Replace：它会把旧文件“从网上下载的”标记抄给新文件，Windows 又要拦一次。
        var done = new List<string>();
        lock (Swap)
            try
            {
                foreach (string name in names)
                {
                    string to = Path.Combine(Here, name), from = Path.Combine(fresh, name);
                    bool had = File.Exists(to);
                    if (had && File.ReadAllBytes(from).SequenceEqual(File.ReadAllBytes(to))) continue;
                    done.Add(name);
                    if (had) Move(to, Path.Combine(backup, name));
                    Move(from, to);
                }
            }
            catch (Exception)
            {
                foreach (string name in Enumerable.Reverse(done))
                {
                    string to = Path.Combine(Here, name), from = Path.Combine(fresh, name), old = Path.Combine(backup, name);
                    try
                    {
                        if (!File.Exists(from) && File.Exists(to)) Move(to, from); // 新的已经放过去了；也可能被杀毒软件删了，那就只管放回旧的
                        if (File.Exists(old)) Move(old, to);
                    }
                    catch (IOException) { } // 这个退不回去，别的照样退
                    catch (UnauthorizedAccessException) { }
                }
                throw;
            }
    }

    // 杀毒软件会把刚写好的文件占住一会儿，多试几次，最多 2 秒。
    static void Move(string from, string to)
    {
        for (int i = 0; ; i++)
        {
            try { File.Move(from, to); return; }
            catch (IOException) { if (i == 10) throw; }
            Thread.Sleep(200);
        }
    }

    // 换下来的旧文件，等新版能打开了再删。还有程序占着就下次再说。
    public static void Clean()
    {
        try { if (Directory.Exists(Work)) Directory.Delete(Work, true); }
        catch (IOException) { }
        catch (UnauthorizedAccessException) { }
    }

    static byte[] Download(Uri from, int bytes)
    {
        using (var web = new WebClient())
        using (var s = web.OpenRead(from))
        {
            var all = new byte[bytes];
            int got = 0, n;
            while (got < bytes && (n = s.Read(all, got, bytes - got)) > 0) got += n;
            if (got < bytes || s.ReadByte() >= 0) throw new InvalidDataException("bad length");
            return all;
        }
    }

    static bool Signed(string text, byte[] signature)
    {
        byte[] head = { 0x45, 0x43, 0x53, 0x31, 32, 0, 0, 0 }; // Windows 的公钥格式：ECS1，每个数 32 字节
        using (var key = CngKey.Import(head.Concat(Convert.FromBase64String(PublicKey)).ToArray(), CngKeyBlobFormat.EccPublicBlob))
        using (var dsa = new ECDsaCng(key) { HashAlgorithm = CngAlgorithm.Sha256 })
            return dsa.VerifyData(Encoding.UTF8.GetBytes(text), signature);
    }
}

// 测试时的窗口放在屏幕外，不抢前台。
class Window : Form
{
    protected readonly bool test = Place.Test;

    protected Window()
    {
        Text = "BabaCom";
        Icon = Icon.ExtractAssociatedIcon(Application.ExecutablePath);
        if (test) { StartPosition = FormStartPosition.Manual; Location = new Point(-20000, -20000); }
    }

    protected override bool ShowWithoutActivation { get { return test; } }
    protected override CreateParams CreateParams
    {
        get
        {
            var p = base.CreateParams;
            if (test) p.ExStyle |= 0x08000000 | 0x00000080; // NOACTIVATE | TOOLWINDOW
            return p;
        }
    }
}

// 网页自己弹出来的小窗，比如单独拿出来的通话画面。
sealed class Popup : Window
{
    public readonly WebView2 View = new WebView2 { Dock = DockStyle.Fill };

    public Popup(CoreWebView2WindowFeatures want)
    {
        ClientSize = want.HasSize ? new Size((int)want.Width, (int)want.Height) : new Size(960, 600);
        Controls.Add(View);
    }
}

sealed class Shell : Window
{
    // 每个网页最先跑的脚本，只对我们的站起作用。
    const string PageScript = @"(() => {
  if (window !== top || location.origin !== 'HOME') return
  let held = false, missed = false
  // 按住时切走窗口：Fluxer 收到 blur 就关麦，所以先拦下，松开后再补给它。
  addEventListener('blur', e => {
    if (held && e.target === window) { missed = true; e.stopImmediatePropagation() }
  }, true)
  chrome.webview.addEventListener('message', e => {
    const { type, ...key } = e.data, later = window.setTimeout
    if (type === 'tap') { for (const t of ['keydown', 'keyup']) dispatchEvent(new KeyboardEvent(t, { ...key, bubbles: true, cancelable: true })); return }
    held = type === 'keydown'
    // 网页藏在后面时，浏览器一秒才跑一次定时器。Fluxer 松开后默认等 20 毫秒关麦，这时就不等了。
    if (!held && document.hidden) window.setTimeout = (run, ms, ...a) => ms > 20 ? later(run, ms, ...a) : queueMicrotask(() => run(...a))
    try { dispatchEvent(new KeyboardEvent(type, { ...key, bubbles: true, cancelable: true })) } finally { window.setTimeout = later }
    if (missed && !held) { missed = false; if (!document.hasFocus()) dispatchEvent(new Event('blur')) }
  })
  // 告诉壳在不在语音里：静音、拒听的键只在通话时占用。
  let talking = false
  setInterval(() => {
    const now = !!window._mediaEngineFacade?.channelId
    if (now !== talking) chrome.webview.postMessage((talking = now) ? 'call' : 'idle')
  }, 1000)
  // 未读数。网页本来就用浏览器的这两个公开接口报给系统，这里接过来画在任务栏图标上。没给数字就是只有一个点。
  const badge = n => { chrome.webview.postMessage('badge ' + n); return Promise.resolve() }
  navigator.setAppBadge = n => badge(n === undefined ? -1 : n)
  navigator.clearAppBadge = () => badge(0)
  // 藏掉“按住说话要网页有焦点”和“下载桌面应用”，在壳里都不对。升级 Fluxer 后，infra/fluxer/after-upgrade.mjs 会查这些名字还在不在。
  const css = new CSSStyleSheet(), ptt = `[data-flx='app.confirm-modal.modal-root']:has([data-flx='user.voice-tab.set-push-to-talk-enabled.p'])`
  css.replaceSync(`
    [data-flx='app.app-layout.nagbar-container.container'] > :has([data-flx='app.app-layout.nagbars.desktop-download-nagbar.platform-icons']),
    [data-flx^='app.sidebar-nav.download-button'],
    [data-flx='voice.screen-share-picker-modal.download-cta'],
    [data-flx='user.voice-tab.render-ptt-controls.warning-alert'],
    ${ptt} [data-flx='app.modal.header.h3'],
    ${ptt} [data-flx='app.confirm-modal.button.primary-click'],
    [data-flx='user.voice-tab.set-push-to-talk-enabled.p'] > * { display: none !important }
    [data-flx='user.voice-tab.set-push-to-talk-enabled.p']::after { content: '在这个应用里，切到别的窗口也能按住说话。用哪个键，在托盘图标的菜单里改。' }`)
  document.adoptedStyleSheets.push(css)
  // 从 service worker 发的通知，壳收不到。让它失败，Fluxer 就改用 new Notification()，那种收得到。
  ServiceWorkerRegistration.prototype.showNotification = () => Promise.reject(new Error('BabaCom'))
})()";

    const int WM_HOTKEY = 0x0312;
    const int HotkeyId = 1, MuteId = 2, DeafId = 3;
    const uint MOD_ALT = 1, MOD_CONTROL = 2, MOD_SHIFT = 4, MOD_NOREPEAT = 0x4000;

    static readonly int TaskbarButtonCreated = RegisterWindowMessage("TaskbarButtonCreated");

    [DllImport("user32.dll", CharSet = CharSet.Unicode)]
    static extern int RegisterWindowMessage(string name);
    [DllImport("user32.dll", SetLastError = true)]
    static extern bool RegisterHotKey(IntPtr hWnd, int id, uint modifiers, uint vk);
    [DllImport("user32.dll")]
    static extern bool UnregisterHotKey(IntPtr hWnd, int id);
    [DllImport("user32.dll")]
    static extern short GetAsyncKeyState(int vk);
    [DllImport("user32.dll")]
    static extern bool ShowWindow(IntPtr hWnd, int how);

    // 字母、数字和 F1 到 F24 以外能用的键，后面是网页里的 code 和 key。
    static readonly Dictionary<Keys, string> OtherKeys = new Dictionary<Keys, string>
    {
        { Keys.Space, "Space  " }, { Keys.Insert, "Insert Insert" }, { Keys.Delete, "Delete Delete" },
        { Keys.Home, "Home Home" }, { Keys.End, "End End" }, { Keys.PageUp, "PageUp PageUp" }, { Keys.PageDown, "PageDown PageDown" },
        { Keys.Left, "ArrowLeft ArrowLeft" }, { Keys.Right, "ArrowRight ArrowRight" }, { Keys.Up, "ArrowUp ArrowUp" }, { Keys.Down, "ArrowDown ArrowDown" },
        { Keys.Pause, "Pause Pause" }, { Keys.Scroll, "ScrollLock ScrollLock" },
        { Keys.Multiply, "NumpadMultiply *" }, { Keys.Add, "NumpadAdd +" }, { Keys.Subtract, "NumpadSubtract -" },
        { Keys.Decimal, "NumpadDecimal ." }, { Keys.Divide, "NumpadDivide /" },
        { Keys.Oemtilde, "Backquote `" }, { Keys.OemMinus, "Minus -" }, { Keys.Oemplus, "Equal =" },
        { Keys.OemOpenBrackets, "BracketLeft [" }, { Keys.OemCloseBrackets, "BracketRight ]" }, { Keys.OemPipe, "Backslash \\" },
        { Keys.OemSemicolon, "Semicolon ;" }, { Keys.OemQuotes, "Quote '" },
        { Keys.Oemcomma, "Comma ," }, { Keys.OemPeriod, "Period ." }, { Keys.OemQuestion, "Slash /" },
    };

    readonly WebView2 view = new WebView2 { Dock = DockStyle.Fill };
    readonly NotifyIcon tray = new NotifyIcon();
    readonly ToolStripMenuItem keyItem = new ToolStripMenuItem(), callItem = new ToolStripMenuItem(), bootItem = new ToolStripMenuItem("开机启动");
    readonly System.Windows.Forms.Timer releasePoll = new System.Windows.Forms.Timer(), updatePoll = new System.Windows.Forms.Timer(), retry = new System.Windows.Forms.Timer();
    readonly Uri home;
    readonly string browserArgs, logFile;
    readonly Dictionary<string, string> settings = new Dictionary<string, string>();
    Keys key = Keys.F8;
    bool held, testHeld, quitting, inCall, begun, hidden;
    int unread;
    ulong loaded; // 最近一次真的换了页面的那次打开
    EventWaitHandle wake;
    Action tipClick; // 点了最近弹出的那条提示要做什么
    public int ExitCode;
    public bool Restart;
    Version have = Assembly.GetExecutingAssembly().GetName().Version; // 硬盘上的是哪一版。换好了还没重启时，比正在跑的新
    ToolStripMenuItem updateItem;

    public Shell(string[] args, bool hidden)
    {
        this.hidden = hidden;
        home = new Uri(Place.Arg(args, "--url", "https://app.beidi.games/"));
        browserArgs = Place.Arg(args, "--browser-args", "");
        logFile = Place.Arg(args, "--log", null);
        LoadSettings();

        PlaceWindow();
        Controls.Add(view);

        keyItem.Click += delegate { ChooseKey(); };
        callItem.Click += delegate
        {
            if (!settings.Remove("noCallKeys")) settings["noCallKeys"] = "1";
            SaveSettings();
            CallKeys(inCall);
        };
        CallKeys(false);
        bootItem.Click += delegate
        {
            try { Autostart.Set(!Autostart.On); }
            catch (Exception ex) { Log("autostart failed: " + ex.Message); Tip(Text, "没改成，这台电脑不让改开机启动。", OpenWindow); }
            bootItem.Checked = Autostart.On;
        };
        tray.ContextMenuStrip = new ContextMenuStrip();
        tray.ContextMenuStrip.Items.Add("打开", null, delegate { OpenWindow(); });
        tray.ContextMenuStrip.Items.Add(keyItem);
        tray.ContextMenuStrip.Items.Add(callItem);
        tray.ContextMenuStrip.Items.Add(bootItem);
        tray.ContextMenuStrip.Items.Add("退出", null, delegate { Quit(); });
        tray.ContextMenuStrip.Opening += delegate { bootItem.Checked = Autostart.On; }; // 任务管理器里也能关
        tray.BalloonTipClicked += delegate { ClickTip(); };
        tray.MouseClick += (s, a) => { if (a.Button == MouseButtons.Left) OpenWindow(); };
        tray.Icon = Icon;
        tray.Text = Text;

        releasePoll.Interval = 15;
        releasePoll.Tick += delegate { if (!IsHeld()) Forward(false); };
        retry.Interval = test ? 3000 : 10000;
        retry.Tick += delegate { retry.Stop(); Log("retry"); view.CoreWebView2.Reload(); };
        if (hidden) view.Visible = false; // 网页才知道自己没露面，来消息会发通知
        Load += delegate { Begin(); };
    }

    // 开机启动时不露面，只待在托盘里。没露过面就不会有 Load，所以在这里开始。
    protected override void SetVisibleCore(bool value)
    {
        if (hidden)
        {
            hidden = value = false;
            GC.KeepAlive(Handle);
            GC.KeepAlive(view.Handle); // 读一下就建好了。藏着的控件不会自己建，WebView2 就一直等
            Begin();
        }
        base.SetVisibleCore(value);
    }

    async void Begin()
    {
        if (begun) return;
        begun = true;
        ThreadPool.RegisterWaitForSingleObject(wake, delegate
        {
            try { BeginInvoke((Action)OpenWindow); }
            catch (InvalidOperationException) { } // 窗口已经关了，正等着换完文件退出
        }, null, -1, false);
        tray.Visible = !test;
        try
        {
            var env = await CoreWebView2Environment.CreateAsync(null, Place.Data, new CoreWebView2EnvironmentOptions(browserArgs));
            await view.EnsureCoreWebView2Async(env);
            await view.CoreWebView2.AddScriptToExecuteOnDocumentCreatedAsync(PageScript.Replace("HOME", home.GetLeftPart(UriPartial.Authority)));
        }
        catch (Exception ex)
        {
            Log("webview2 failed: " + ex.Message);
            if (!test) MessageBox.Show(this, ex is WebView2RuntimeNotFoundException
                ? "这台电脑没有 WebView2 运行时。到微软的网站装一个，再打开 BabaCom：\n\nhttps://developer.microsoft.com/microsoft-edge/webview2/"
                : "打不开：" + ex.Message, Text);
            ExitCode = 1;
            Quit();
            return;
        }
        Log("webview2 ready " + view.CoreWebView2.Environment.BrowserVersionString);

        Guard(view.CoreWebView2, this);
        view.CoreWebView2.NotificationReceived += (s, a) =>
        {
            a.Handled = true;
            if (!IsHome(a.SenderOrigin)) return;
            var n = a.Notification;
            // 打开窗口，再告诉网页点了，它自己会跳到那条消息。
            Tip(n.Title, n.Body, delegate { OpenWindow(); n.ReportClicked(); });
            n.ReportShown();
        };
        view.CoreWebView2.WebMessageReceived += (s, a) =>
        {
            if (!IsHome(a.Source)) return;
            string text = a.TryGetWebMessageAsString();
            int n;
            if (!text.StartsWith("badge ")) CallKeys(text == "call");
            else if (int.TryParse(text.Substring(6), out n)) Unread(Math.Max(n, -1));
        };
        view.CoreWebView2.ContentLoading += (s, a) => { loaded = a.NavigationId; CallKeys(false); Unread(0); }; // 换了一页，通话也没了，未读等新的一页再报
        view.CoreWebView2.NavigationStarting += delegate { retry.Stop(); };
        view.CoreWebView2.NavigationCompleted += (s, a) =>
        {
            Log("navigation " + a.IsSuccess + " " + a.WebErrorStatus);
            // 刚开机时常常还没连上网，服务器也可能正在重启。隔一会儿再试，不用人来点。
            // 点了下载也算“没打开”，但原来那一页还在，不能刷新它。
            if (!a.IsSuccess && loaded == a.NavigationId && a.WebErrorStatus != CoreWebView2WebErrorStatus.OperationCanceled && (a.HttpStatusCode == 0 || a.HttpStatusCode >= 500) && IsHome(view.CoreWebView2.Source)) retry.Start();
        };
        if (test)
        {
            var t = new Thread(ReadTestCommands);
            t.IsBackground = true;
            t.Start();
        }

        Register(key);
        Updater.Clean();
        Setup.Refresh();
        CheckUpdate();
        updatePoll.Tick += delegate { CheckUpdate(); };
        view.CoreWebView2.Navigate(home.AbsoluteUri);
    }

    // ---- 窗口和托盘 ----

    public void WakeOn(EventWaitHandle wake) { this.wake = wake; }

    // 任务栏图标上写数字。窗口收到托盘里就没有任务栏图标了，所以托盘图标上也加一个点。
    void Unread(int count)
    {
        if (count == unread) return;
        unread = count;
        Log("unread " + count);
        tray.Text = Text + (count == 0 ? "" : count < 0 ? "，有未读" : "，" + count + " 条未读");
        try { Badge.Tray(tray, Icon, count); Overlay(); }
        catch (Exception ex) { Log("badge failed: " + ex.Message); } // 画不出来不要紧，网页里照样看得到
    }

    void Overlay() { Badge.Overlay(Handle, unread, tray.Text); }

    void OpenWindow()
    {
        Log("open window");
        view.Visible = true;
        Show();
        if (WindowState == FormWindowState.Minimized) ShowWindow(Handle, test ? 4 : 9); // 4 不抢前台，9 恢复成原来的样子
        if (!test) Activate();
    }

    // Windows 只告诉我们提示被点了，不说是哪条，所以只认最近的一条。
    void Tip(string title, string text, Action click)
    {
        Log("tip " + title);
        tipClick = click;
        // 正文不能是空的，不然 ShowBalloonTip 会报错。
        if (!test) tray.ShowBalloonTip(5000, title, text == "" ? "点开看看" : text, ToolTipIcon.None);
    }

    void ClickTip()
    {
        var click = tipClick ?? OpenWindow;
        tipClick = null;
        click();
    }

    // 有新版就在后台换好，退出后再打开就是新的。换不成，就提示去下载页自己装。
    // windows.txt 第一行是版本，第二行是下载页的地址。读不到、看不懂都当作没有新版本。
    async void CheckUpdate()
    {
        updatePoll.Stop(); // 查完再定下次，不让两次撞在一起
        try
        {
            ServicePointManager.SecurityProtocol = SecurityProtocolType.Tls12;
            string text = await Task.Run(delegate { using (var web = new WebClient()) return web.DownloadString(new Uri(home, "/easy/windows.txt")); });
            CheckAgain(6 * 60 * 60); // 朋友常常几天不关
            string[] line = text.Split('\n').Select(s => s.Trim()).ToArray();
            Version latest;
            Uri page;
            if (line.Length < 2 || !Version.TryParse(line[0], out latest) || latest <= have) return;
            string failed = await Task.Run(delegate
            {
                try { Updater.Install(home, line); return null; }
                catch (Exception ex) { return ex.GetType().Name + " " + ex.Message; }
            });
            Log(failed == null ? "updated " + latest : "update failed: " + failed);
            if (failed == null)
            {
                have = latest;
                Offer("重启，换成新版 " + latest, "新版 " + latest + " 装好了，退出后再打开就是新的。点这里马上重启。", RestartNow);
            }
            // 下载页不是网址就不提示，免得托盘里多一个点了没反应的菜单。
            else if (Uri.TryCreate(line[1], UriKind.Absolute, out page) && (page.Scheme == "https" || page.Scheme == "http"))
                Offer("下载新版本 " + latest, "有新版本 " + latest + "，点这里去下载。", delegate { OpenOutside(page.AbsoluteUri); });
        }
        catch (Exception ex)
        {
            Log("update check failed: " + ex.Message);
            CheckAgain(test ? 5 : 60); // 刚开机常常还没连上网
        }
    }

    void CheckAgain(int seconds)
    {
        updatePoll.Interval = seconds * 1000;
        updatePoll.Start();
    }

    // 托盘菜单最上面的一项。同一句话只弹一次，过几小时再查到也不重复。
    void Offer(string menu, string tip, Action go)
    {
        if (updateItem != null && updateItem.Text == menu) return;
        if (updateItem != null) tray.ContextMenuStrip.Items.Remove(updateItem);
        updateItem = new ToolStripMenuItem(menu, null, delegate { go(); });
        tray.ContextMenuStrip.Items.Insert(0, updateItem);
        Tip(Text, tip, go);
    }

    void RestartNow()
    {
        if (inCall) { Tip(Text, "正在通话，先不重启。挂断后右键点托盘图标，选“重启”。", OpenWindow); return; }
        Restart = true;
        Quit();
    }

    void Quit()
    {
        quitting = true;
        Close();
    }

    // 点关闭只是收到托盘，通话不断。从托盘退出、关机时才真的关。
    protected override void OnFormClosing(FormClosingEventArgs e)
    {
        base.OnFormClosing(e);
        SaveWindow();
        if (quitting || e.CloseReason != CloseReason.UserClosing) return;
        e.Cancel = true;
        view.Visible = false; // 不写这句，网页以为自己还开着，就不发通知
        Hide();
        Log("hidden");
        if (settings.ContainsKey("trayTip")) return;
        settings["trayTip"] = "1";
        SaveSettings();
        Tip(Text, "还在托盘里开着。要关掉，右键点图标，选“退出”。", OpenWindow);
    }

    // 放回上次的位置。显示器换过、位置看不见了，就用默认的。
    void PlaceWindow()
    {
        var area = Screen.PrimaryScreen.WorkingArea;
        Size = new Size(area.Width * 3 / 4, area.Height * 4 / 5);
        string saved;
        if (!settings.TryGetValue("window", out saved)) return;
        Rectangle r;
        try { r = (Rectangle)new RectangleConverter().ConvertFromInvariantString(saved); }
        catch (Exception) { return; }
        var bar = new Rectangle(r.X + 40, r.Y, r.Width - 80, 30); // 标题栏得够得着
        if (r.Width < 200 || r.Height < 200 || !Screen.FromRectangle(bar).WorkingArea.IntersectsWith(bar)) return;
        Log("window " + saved);
        Size = r.Size;
        if (test) return;
        StartPosition = FormStartPosition.Manual;
        Location = r.Location;
        if (settings.ContainsKey("maximized")) WindowState = FormWindowState.Maximized;
    }

    void SaveWindow()
    {
        settings["window"] = new RectangleConverter().ConvertToInvariantString(WindowState == FormWindowState.Normal ? Bounds : RestoreBounds);
        if (WindowState == FormWindowState.Maximized) settings["maximized"] = "1";
        else if (WindowState == FormWindowState.Normal) settings.Remove("maximized");
        SaveSettings();
    }

    // ---- 权限和链接，主窗口和弹出的小窗都一样 ----

    void Guard(CoreWebView2 core, Form window)
    {
        core.PermissionRequested += (s, a) =>
        {
            if (!IsHome(a.Uri)) a.State = CoreWebView2PermissionState.Deny;
            else if (a.PermissionKind == CoreWebView2PermissionKind.Microphone || a.PermissionKind == CoreWebView2PermissionKind.Camera
                || a.PermissionKind == CoreWebView2PermissionKind.Notifications) a.State = CoreWebView2PermissionState.Allow;
            Log("permission " + a.PermissionKind + " " + a.Uri + " -> " + a.State);
        };
        // 框里的网页要权限时，上面那条看到的是外层的地址，所以按框自己的地址再拦一次。
        core.FrameCreated += (s, f) =>
        {
            string at = "";
            f.Frame.NavigationStarting += (s2, a) => { at = a.Uri; };
            f.Frame.PermissionRequested += (s2, a) =>
            {
                if (IsHome(at)) return;
                a.State = CoreWebView2PermissionState.Deny;
                a.Handled = true;
                Log("permission " + a.PermissionKind + " frame " + at + " -> " + a.State);
            };
        };
        core.ScreenCaptureStarting += (s, a) =>
        {
            a.Cancel = !IsHome(a.OriginalSourceFrameInfo.Source);
            Log("screen capture " + a.OriginalSourceFrameInfo.Source + (a.Cancel ? " -> Deny" : " -> Allow"));
        };
        core.NavigationStarting += (s, a) =>
        {
            Uri u;
            // 用 Discord 登录要在壳里走完，登录的状态才留在壳里。
            if (IsHome(a.Uri) || !Uri.TryCreate(a.Uri, UriKind.Absolute, out u) || !u.Scheme.StartsWith("http")
                || window == this && u.Scheme == "https" && u.Host == "discord.com") return;
            a.Cancel = true;
            OpenOutside(a.Uri);
            if (window != this) window.Close();
        };
        core.NewWindowRequested += async (s, a) =>
        {
            a.Handled = true;
            if (!IsHome(a.Uri) && a.Uri != "about:blank" && !a.Uri.StartsWith("blob:")) { OpenOutside(a.Uri); return; }
            using (a.GetDeferral())
            {
                var pop = new Popup(a.WindowFeatures);
                pop.Show();
                await pop.View.EnsureCoreWebView2Async(core.Environment);
                Guard(pop.View.CoreWebView2, pop);
                pop.View.CoreWebView2.WindowCloseRequested += delegate { pop.Close(); };
                pop.View.CoreWebView2.DocumentTitleChanged += delegate { pop.Text = pop.View.CoreWebView2.DocumentTitle; };
                a.NewWindow = pop.View.CoreWebView2;
                Log("popup " + a.Uri);
            }
        };
        bool wasMaximized = false;
        core.ContainsFullScreenElementChanged += delegate
        {
            bool full = core.ContainsFullScreenElement;
            if (full) wasMaximized = window.WindowState == FormWindowState.Maximized;
            window.WindowState = FormWindowState.Normal; // 先还原，不然盖不住任务栏
            window.FormBorderStyle = full ? FormBorderStyle.None : FormBorderStyle.Sizable;
            if (full || wasMaximized) window.WindowState = FormWindowState.Maximized;
        };
    }

    void OpenOutside(string address)
    {
        Uri u;
        bool ok = Uri.TryCreate(address, UriKind.Absolute, out u) && (u.Scheme == "https" || u.Scheme == "http" || u.Scheme == "mailto");
        Log("open outside " + address + (ok ? "" : " refused"));
        if (!ok || test) return;
        try { Process.Start(u.AbsoluteUri); }
        catch (Exception ex) { Log("open outside failed: " + ex.Message); }
    }

    // ---- 按住说话 ----

    // 向 Windows 要这一个键或组合键。别的软件占着就要不到。
    bool Register(Keys combo)
    {
        UnregisterHotKey(Handle, HotkeyId);
        bool ok = WebKey(combo) != null && RegisterHotKey(Handle, HotkeyId, MOD_NOREPEAT
            | (combo.HasFlag(Keys.Alt) ? MOD_ALT : 0) | (combo.HasFlag(Keys.Control) ? MOD_CONTROL : 0)
            | (combo.HasFlag(Keys.Shift) ? MOD_SHIFT : 0), (uint)(combo & Keys.KeyCode));
        if (ok) key = combo;
        keyItem.Text = "按住说话的键：" + KeyName(key) + (ok ? "…" : "（没生效）…");
        Log("hotkey " + KeyName(combo) + (ok ? " registered" : " failed"));
        return ok;
    }

    // 通话时，在别的窗口里也能用 Fluxer 自己的静音和拒听键。不通话就还给别的软件。
    void CallKeys(bool call)
    {
        inCall = call;
        UnregisterHotKey(Handle, MuteId);
        UnregisterHotKey(Handle, DeafId);
        bool on = !settings.ContainsKey("noCallKeys");
        bool mute = !on || !call || RegisterHotKey(Handle, MuteId, MOD_CONTROL | MOD_SHIFT | MOD_NOREPEAT, (uint)Keys.M);
        bool deaf = !on || !call || RegisterHotKey(Handle, DeafId, MOD_CONTROL | MOD_SHIFT | MOD_NOREPEAT, (uint)Keys.D);
        callItem.Checked = on;
        callItem.Text = "通话时在别的窗口也能静音（Ctrl+Shift+M" + (mute ? "" : "，没生效") + "）、拒听（Ctrl+Shift+D" + (deaf ? "" : "，没生效") + "）";
        Log("call " + call + " mute " + (on && call && mute) + " deaf " + (on && call && deaf));
    }

    bool UseKey(Keys combo)
    {
        if (!Register(combo)) return false;
        settings["key"] = KeyName(combo);
        SaveSettings();
        return true;
    }

    static string KeyName(Keys combo) { return new KeysConverter().ConvertToInvariantString(combo); }

    // 网页里 KeyboardEvent 的 code 和 key；返回 null 就是这个键不能用。
    static string[] WebKey(Keys combo)
    {
        Keys k = combo & Keys.KeyCode;
        string n = k.ToString(), other;
        if (k >= Keys.A && k <= Keys.Z) return new[] { "Key" + n, combo.HasFlag(Keys.Shift) ? n : n.ToLowerInvariant() };
        if (k >= Keys.D0 && k <= Keys.D9) return new[] { "Digit" + n[1], n.Substring(1) };
        if (k >= Keys.NumPad0 && k <= Keys.NumPad9) return new[] { "Numpad" + n[6], n.Substring(6) };
        if (k >= Keys.F1 && k <= Keys.F24) return new[] { n, n };
        return OtherKeys.TryGetValue(k, out other) ? other.Split(new[] { ' ' }, 2) : null;
    }

    void ChooseKey()
    {
        if (held) Forward(false);
        UnregisterHotKey(Handle, HotkeyId); // 不然按现在这个键，对话框收不到
        using (var ask = new Form())
        {
            var text = new Label { Dock = DockStyle.Fill, Padding = new Padding(16), Text =
                "按一下要用的键，或者组合键。现在是 " + KeyName(key) + "。\n\n"
                + "选好以后，这个键在别的软件里就按不出来了，所以别选打字要用的键。\n\n"
                + "换好后，到网页的 设置 → 语音和视频 里把按键也重新录一次。录完按了没反应，就按 F5 刷新一下。" };
            ask.Text = "按住说话的键";
            ask.Icon = Icon;
            ask.Font = SystemFonts.MessageBoxFont;
            ask.ClientSize = new Size(ask.Font.Height * 24, ask.Font.Height * 12);
            ask.FormBorderStyle = FormBorderStyle.FixedDialog;
            ask.MinimizeBox = ask.MaximizeBox = false;
            ask.StartPosition = FormStartPosition.CenterScreen;
            ask.KeyPreview = true;
            ask.Controls.Add(text);
            ask.KeyDown += (s, a) =>
            {
                a.SuppressKeyPress = true;
                if (a.KeyCode == Keys.ControlKey || a.KeyCode == Keys.ShiftKey || a.KeyCode == Keys.Menu) return;
                if (a.KeyData == Keys.Escape) { ask.Close(); return; }
                if (UseKey(a.KeyData)) ask.Close();
                else text.Text = KeyName(a.KeyData) + " 用不了，可能是别的软件占着。换一个试试，按 Esc 不改。";
            };
            ask.ShowDialog();
        }
        Register(key);
    }

    protected override void WndProc(ref Message m)
    {
        if (m.Msg == WM_HOTKEY)
        {
            int id = m.WParam.ToInt32();
            if (id == MuteId) Send("tap", Keys.Control | Keys.Shift | Keys.M);
            else if (id == DeafId) Send("tap", Keys.Control | Keys.Shift | Keys.D);
            else if (!held) Forward(true);
        }
        base.WndProc(ref m);
        // 任务栏图标是新的，上面的数字要重画：窗口从托盘回来，或者资源管理器重启过。
        if (m.Msg == TaskbarButtonCreated && unread != 0)
            try { Overlay(); }
            catch (Exception ex) { Log("badge failed: " + ex.Message); }
    }

    bool IsHeld()
    {
        return test ? testHeld : (GetAsyncKeyState((int)(key & Keys.KeyCode)) & 0x8000) != 0;
    }

    void Forward(bool down)
    {
        held = down;
        releasePoll.Enabled = down; // RegisterHotKey 只报按下，松开要自己看这一个键的状态。
        Send(down ? "keydown" : "keyup", key);
    }

    void Send(string type, Keys combo)
    {
        Log("key " + type + " " + KeyName(combo));
        if (view.CoreWebView2 == null || !IsHome(view.CoreWebView2.Source)) return;
        string[] web = WebKey(combo);
        Func<Keys, string> has = k => combo.HasFlag(k) ? "true" : "false";
        view.CoreWebView2.PostWebMessageAsJson(string.Format(
            "{{\"type\":\"{0}\",\"code\":\"{1}\",\"key\":\"{2}\",\"ctrlKey\":{3},\"altKey\":{4},\"shiftKey\":{5}}}",
            type, web[0], web[1].Replace("\\", "\\\\"),
            has(Keys.Control), has(Keys.Alt), has(Keys.Shift)));
    }

    bool IsHome(string uri)
    {
        Uri u;
        return Uri.TryCreate(uri, UriKind.Absolute, out u)
            && u.GetLeftPart(UriPartial.Authority) == home.GetLeftPart(UriPartial.Authority);
    }

    // ---- 设置，一行一个“名字=值” ----

    string SettingsFile { get { return Path.Combine(Place.Data, "settings.txt"); } }

    void LoadSettings()
    {
        if (File.Exists(SettingsFile))
            foreach (string line in File.ReadAllLines(SettingsFile))
            {
                int i = line.IndexOf('=');
                if (i > 0) settings[line.Substring(0, i)] = line.Substring(i + 1);
            }
        string saved;
        if (!settings.TryGetValue("key", out saved)) return;
        try { key = (Keys)new KeysConverter().ConvertFromInvariantString(saved); }
        catch (Exception) { Log("bad key " + saved); } // 文件被改坏了就用默认的
        if (WebKey(key) == null) key = Keys.F8;
    }

    void SaveSettings()
    {
        Directory.CreateDirectory(Place.Data);
        File.WriteAllLines(SettingsFile, settings.Select(s => s.Key + "=" + s.Value));
    }

    // ---- 测试 ----

    // 测试从标准输入假装按键，不往桌面发真的按键。收到 quit 或输入断了就退出。
    void ReadTestCommands()
    {
        string line;
        while ((line = Console.In.ReadLine()) != null && line != "quit") BeginInvoke((Action<string>)TestCommand, line);
        BeginInvoke((Action)Quit);
    }

    void TestCommand(string line)
    {
        switch (line)
        {
            case "down": testHeld = true; TestHotkey(HotkeyId); break;
            case "mute": TestHotkey(MuteId); break;
            case "deaf": TestHotkey(DeafId); break;
            case "callkeys": callItem.PerformClick(); break;
            case "boot": bootItem.PerformClick(); Log("boot " + bootItem.Checked); break;
            case "up": testHeld = false; break;
            case "close": Close(); break;
            case "open": OpenWindow(); break;
            case "click": ClickTip(); break;
            case "min": WindowState = FormWindowState.Minimized; break;
            default: UseKey((Keys)new KeysConverter().ConvertFromInvariantString(line.Substring(4))); break; // “key 键名”
        }
    }

    void TestHotkey(int id)
    {
        var m = Message.Create(Handle, WM_HOTKEY, (IntPtr)id, IntPtr.Zero);
        WndProc(ref m);
    }

    protected override void OnFormClosed(FormClosedEventArgs e)
    {
        if (held) Forward(false);
        foreach (int id in new[] { HotkeyId, MuteId, DeafId }) UnregisterHotKey(Handle, id);
        tray.Dispose();
        base.OnFormClosed(e);
    }

    void Log(string text)
    {
        if (logFile == null) return;
        var ms = (DateTime.Now - Process.GetCurrentProcess().StartTime).TotalMilliseconds;
        File.AppendAllText(logFile, ms.ToString("F0") + " ms  " + text + Environment.NewLine);
    }
}
