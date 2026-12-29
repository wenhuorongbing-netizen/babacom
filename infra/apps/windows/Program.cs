// BabaCom 的 Windows 薄壳：一个窗口打开我们的网页，再补上网页自己做不到的几样。说明见 README.md。
// C# 5 语法：用 Windows 自带的 csc.exe 就能编译。
using System;
using System.Collections.Generic;
using System.Diagnostics;
using System.Drawing;
using System.IO;
using System.Linq;
using System.Net;
using System.Reflection;
using System.Runtime.CompilerServices;
using System.Runtime.InteropServices;
using System.Threading;
using System.Threading.Tasks;
using System.Windows.Forms;
using Microsoft.Web.WebView2.Core;
using Microsoft.Web.WebView2.WinForms;

// 版本号只写在这里，build.sh 抄进 windows.txt。发新版的步骤见 README.md。
[assembly: AssemblyVersion("1.2")]

static class Program
{
    [STAThread]
    static int Main(string[] args)
    {
        SetProcessDPIAware();
        Application.EnableVisualStyles();
        // 直接在压缩包里双击，Windows 只拿出这一个文件，旁边的 DLL 都不在。
        string here = Path.GetDirectoryName(Application.ExecutablePath);
        if (new[] { "Microsoft.Web.WebView2.Core.dll", "Microsoft.Web.WebView2.WinForms.dll", "WebView2Loader.dll" }.All(f => File.Exists(Path.Combine(here, f)))) return Run(args);
        const string say = "BabaCom 旁边少了几个文件，打不开。\n\n右键点下载的 BabaCom.zip，选“全部解压缩”，再打开解压出来的 BabaCom。里面的文件要留在一起。";
        if (Array.IndexOf(args, "--test") >= 0) Console.Error.WriteLine(say);
        else MessageBox.Show(say, "BabaCom");
        return 1;
    }

    // 单独一个方法：上面查完文件才会走到这里，才去加载 WebView2 的 DLL。
    [MethodImpl(MethodImplOptions.NoInlining)]
    static int Run(string[] args)
    {
        var form = new Shell(args);
        // 一个数据目录只开一个。已经开着就叫它出来，自己退掉。
        bool first;
        var wake = new EventWaitHandle(false, EventResetMode.AutoReset, "BabaCom " + form.DataDir.ToLowerInvariant().Replace('\\', '/'), out first);
        if (!first)
        {
            AllowSetForegroundWindow(-1);
            wake.Set();
            return 0;
        }
        form.WakeOn(wake);
        Application.Run(form);
        return form.ExitCode;
    }

    [DllImport("user32.dll")]
    static extern bool SetProcessDPIAware();
    [DllImport("user32.dll")]
    static extern bool AllowSetForegroundWindow(int processId);
}

// 测试时的窗口放在屏幕外，不抢前台。
class Window : Form
{
    protected readonly bool test;

    protected Window(bool test)
    {
        this.test = test;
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

    public Popup(bool test, CoreWebView2WindowFeatures want) : base(test)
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
    readonly ToolStripMenuItem keyItem = new ToolStripMenuItem(), callItem = new ToolStripMenuItem();
    readonly System.Windows.Forms.Timer releasePoll = new System.Windows.Forms.Timer();
    readonly Uri home;
    readonly string browserArgs, logFile;
    public readonly string DataDir;
    readonly Dictionary<string, string> settings = new Dictionary<string, string>();
    Keys key = Keys.F8;
    bool held, testHeld, quitting, inCall;
    Action tipClick; // 点了最近弹出的那条提示要做什么
    public int ExitCode;

    public Shell(string[] args) : base(Array.IndexOf(args, "--test") >= 0)
    {
        home = new Uri(Arg(args, "--url", "https://app.beidi.games/"));
        DataDir = Path.GetFullPath(Arg(args, "--data", Path.Combine(
            Environment.GetFolderPath(Environment.SpecialFolder.LocalApplicationData), "BabaCom")));
        browserArgs = Arg(args, "--browser-args", "");
        logFile = Arg(args, "--log", null);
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
        tray.ContextMenuStrip = new ContextMenuStrip();
        tray.ContextMenuStrip.Items.Add("打开", null, delegate { OpenWindow(); });
        tray.ContextMenuStrip.Items.Add(keyItem);
        tray.ContextMenuStrip.Items.Add(callItem);
        tray.ContextMenuStrip.Items.Add("退出", null, delegate { Quit(); });
        tray.BalloonTipClicked += delegate { ClickTip(); };
        tray.MouseClick += (s, a) => { if (a.Button == MouseButtons.Left) OpenWindow(); };
        tray.Icon = Icon;
        tray.Text = Text;

        releasePoll.Interval = 15;
        releasePoll.Tick += delegate { if (!IsHeld()) Forward(false); };
        Load += OnLoad;
    }

    async void OnLoad(object sender, EventArgs e)
    {
        tray.Visible = !test;
        try
        {
            var env = await CoreWebView2Environment.CreateAsync(null, DataDir, new CoreWebView2EnvironmentOptions(browserArgs));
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
        view.CoreWebView2.WebMessageReceived += (s, a) => { if (IsHome(a.Source)) CallKeys(a.TryGetWebMessageAsString() == "call"); };
        view.CoreWebView2.ContentLoading += delegate { CallKeys(false); }; // 换了一页，通话也没了
        view.CoreWebView2.NavigationCompleted += (s, a) =>
        {
            Log("navigation " + a.IsSuccess + " " + a.WebErrorStatus);
        };
        if (test)
        {
            var t = new Thread(ReadTestCommands);
            t.IsBackground = true;
            t.Start();
        }

        Register(key);
        CheckUpdate();
        view.CoreWebView2.Navigate(home.AbsoluteUri);
    }

    // ---- 窗口和托盘 ----

    public void WakeOn(EventWaitHandle wake)
    {
        Load += delegate
        {
            ThreadPool.RegisterWaitForSingleObject(wake, delegate { BeginInvoke((Action)OpenWindow); }, null, -1, false);
        };
    }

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

    // 有新版本只提示一下，点了用浏览器打开下载页。壳自己不下载、不运行程序。
    // 文件第一行是版本，第二行是下载页的地址。读不到、看不懂都当作没有新版本。
    async void CheckUpdate()
    {
        try
        {
            ServicePointManager.SecurityProtocol = SecurityProtocolType.Tls12;
            string text = await Task.Run(delegate { using (var web = new WebClient()) return web.DownloadString(new Uri(home, "/easy/windows.txt")); });
            string[] line = text.Split('\n');
            Version latest;
            Uri page;
            if (line.Length < 2 || !Version.TryParse(line[0].Trim(), out latest) || latest <= Assembly.GetExecutingAssembly().GetName().Version) return;
            // 下载页不是网址就不提示，免得托盘里多一个点了没反应的菜单。
            if (!Uri.TryCreate(line[1].Trim(), UriKind.Absolute, out page) || page.Scheme != "https" && page.Scheme != "http") return;
            Action open = delegate { OpenOutside(page.AbsoluteUri); };
            tray.ContextMenuStrip.Items.Insert(0, new ToolStripMenuItem("下载新版本 " + latest, null, delegate { open(); }));
            Tip(Text, "有新版本 " + latest + "，点这里去下载。", open);
        }
        catch (Exception ex) { Log("update check failed: " + ex.Message); }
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
                var pop = new Popup(test, a.WindowFeatures);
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

    string SettingsFile { get { return Path.Combine(DataDir, "settings.txt"); } }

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
        Directory.CreateDirectory(DataDir);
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

    static string Arg(string[] args, string name, string fallback)
    {
        int i = Array.IndexOf(args, name);
        return i >= 0 && i + 1 < args.Length ? args[i + 1] : fallback;
    }
}
