// BabaCom 的 Windows 薄壳：一个窗口打开我们的网页，再补上网页自己做不到的几样。说明见 README.md。
// C# 5 语法：用 Windows 自带的 csc.exe 就能编译。
using System;
using System.Collections.Generic;
using System.Diagnostics;
using System.Drawing;
using System.IO;
using System.Runtime.InteropServices;
using System.Threading;
using System.Windows.Forms;
using Microsoft.Web.WebView2.Core;
using Microsoft.Web.WebView2.WinForms;

static class Program
{
    [STAThread]
    static int Main(string[] args)
    {
        Application.EnableVisualStyles();
        var form = new Shell(args);
        Application.Run(form);
        return form.ExitCode;
    }
}

sealed class Shell : Form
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
    held = type === 'keydown'
    // 网页藏在后面时，浏览器一秒才跑一次定时器。Fluxer 松开后默认等 20 毫秒关麦，这时就不等了。
    if (!held && document.hidden) window.setTimeout = (run, ms, ...a) => ms > 20 ? later(run, ms, ...a) : queueMicrotask(() => run(...a))
    try { dispatchEvent(new KeyboardEvent(type, { ...key, bubbles: true, cancelable: true })) } finally { window.setTimeout = later }
    if (missed && !held) { missed = false; if (!document.hasFocus()) dispatchEvent(new Event('blur')) }
  })
})()";

    const int WM_HOTKEY = 0x0312;
    const int HotkeyId = 1;
    const uint MOD_ALT = 1, MOD_CONTROL = 2, MOD_SHIFT = 4, MOD_NOREPEAT = 0x4000;

    [DllImport("user32.dll", SetLastError = true)]
    static extern bool RegisterHotKey(IntPtr hWnd, int id, uint modifiers, uint vk);
    [DllImport("user32.dll")]
    static extern bool UnregisterHotKey(IntPtr hWnd, int id);
    [DllImport("user32.dll")]
    static extern short GetAsyncKeyState(int vk);
    [DllImport("user32.dll")]
    static extern bool PostMessage(IntPtr hWnd, int msg, IntPtr w, IntPtr l);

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

    readonly WebView2 view = new WebView2();
    readonly NotifyIcon tray = new NotifyIcon();
    readonly ToolStripMenuItem keyItem = new ToolStripMenuItem();
    readonly System.Windows.Forms.Timer releasePoll = new System.Windows.Forms.Timer();
    readonly Uri home;
    readonly string dataDir, browserArgs, logFile;
    readonly bool test;
    readonly Dictionary<string, string> settings = new Dictionary<string, string>();
    Keys key = Keys.F8;
    volatile bool testHeld;
    bool held;
    public int ExitCode;

    public Shell(string[] args)
    {
        home = new Uri(Arg(args, "--url", "https://app.beidi.games/"));
        dataDir = Arg(args, "--data", Path.Combine(
            Environment.GetFolderPath(Environment.SpecialFolder.LocalApplicationData), "BabaCom"));
        browserArgs = Arg(args, "--browser-args", "");
        logFile = Arg(args, "--log", null);
        test = Array.IndexOf(args, "--test") >= 0;
        LoadSettings();

        Text = "BabaCom";
        Icon = Icon.ExtractAssociatedIcon(Application.ExecutablePath);
        ClientSize = new Size(1200, 800);
        if (test) { StartPosition = FormStartPosition.Manual; Location = new Point(-20000, -20000); }
        view.Dock = DockStyle.Fill;
        Controls.Add(view);

        keyItem.Click += delegate { ChooseKey(); };
        tray.ContextMenuStrip = new ContextMenuStrip();
        tray.ContextMenuStrip.Items.Add(keyItem);
        tray.Icon = Icon;
        tray.Text = Text;
        tray.Visible = !test;

        releasePoll.Interval = 15;
        releasePoll.Tick += delegate { if (!IsHeld()) Forward(false); };
        Load += OnLoad;
    }

    // 测试时放在屏幕外，不抢前台。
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

    async void OnLoad(object sender, EventArgs e)
    {
        try
        {
            var env = await CoreWebView2Environment.CreateAsync(null, dataDir, new CoreWebView2EnvironmentOptions(browserArgs));
            await view.EnsureCoreWebView2Async(env);
            await view.CoreWebView2.AddScriptToExecuteOnDocumentCreatedAsync(PageScript.Replace("HOME", home.GetLeftPart(UriPartial.Authority)));
        }
        catch (Exception ex)
        {
            Log("webview2 failed: " + ex.Message);
            ExitCode = 1;
            Close();
            return;
        }
        Log("webview2 ready " + view.CoreWebView2.Environment.BrowserVersionString);

        view.CoreWebView2.PermissionRequested += delegate(object s, CoreWebView2PermissionRequestedEventArgs a)
        {
            // 只有我们自己的网站能直接用麦克风，其他一律照旧弹窗问。
            if (a.PermissionKind == CoreWebView2PermissionKind.Microphone && IsHome(a.Uri))
                a.State = CoreWebView2PermissionState.Allow;
            Log("permission " + a.PermissionKind + " -> " + a.State);
        };
        view.CoreWebView2.NavigationCompleted += delegate(object s, CoreWebView2NavigationCompletedEventArgs a)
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
        view.CoreWebView2.Navigate(home.AbsoluteUri);
    }

    // ---- 按住说话 ----

    // 向 Windows 要这一个键或组合键。别的软件占着就要不到。
    bool Register(Keys combo)
    {
        UnregisterHotKey(Handle, HotkeyId);
        bool ok = WebKey(combo) != null && RegisterHotKey(Handle, HotkeyId, MOD_NOREPEAT
            | ((combo & Keys.Alt) != 0 ? MOD_ALT : 0) | ((combo & Keys.Control) != 0 ? MOD_CONTROL : 0)
            | ((combo & Keys.Shift) != 0 ? MOD_SHIFT : 0), (uint)(combo & Keys.KeyCode));
        if (ok) key = combo;
        keyItem.Text = "按住说话的键：" + KeyName(key) + (ok ? "…" : "（没生效）…");
        Log("hotkey " + KeyName(combo) + (ok ? " registered" : " failed"));
        return ok;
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
        if (k >= Keys.A && k <= Keys.Z) return new[] { "Key" + n, (combo & Keys.Shift) != 0 ? n : n.ToLowerInvariant() };
        if (k >= Keys.D0 && k <= Keys.D9) return new[] { "Digit" + n[1], n.Substring(1) };
        if (k >= Keys.NumPad0 && k <= Keys.NumPad9) return new[] { "Numpad" + n[6], n.Substring(6) };
        if (k >= Keys.F1 && k <= Keys.F24) return new[] { n, n };
        return OtherKeys.TryGetValue(k, out other) ? other.Split(new[] { ' ' }, 2) : null;
    }

    void ChooseKey()
    {
        if (held) Forward(false);
        UnregisterHotKey(Handle, HotkeyId); // 不然按现在这个键，对话框收不到
        bool done = false;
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
            ask.KeyDown += delegate(object s, KeyEventArgs a)
            {
                a.SuppressKeyPress = true;
                if (a.KeyCode == Keys.ControlKey || a.KeyCode == Keys.ShiftKey || a.KeyCode == Keys.Menu) return;
                if (a.KeyData == Keys.Escape) { ask.Close(); return; }
                done = UseKey(a.KeyData);
                if (done) ask.Close();
                else text.Text = KeyName(a.KeyData) + " 用不了，可能是别的软件占着。换一个试试，按 Esc 不改。";
            };
            ask.ShowDialog();
        }
        if (!done) Register(key);
    }

    protected override void WndProc(ref Message m)
    {
        if (m.Msg == WM_HOTKEY && !held) Forward(true);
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
        Log(down ? "key down" : "key up");
        if (view.CoreWebView2 == null || !IsHome(view.CoreWebView2.Source)) return;
        string[] web = WebKey(key);
        view.CoreWebView2.PostWebMessageAsJson(string.Format(
            "{{\"type\":\"{0}\",\"code\":\"{1}\",\"key\":\"{2}\",\"ctrlKey\":{3},\"altKey\":{4},\"shiftKey\":{5}}}",
            down ? "keydown" : "keyup", web[0], web[1].Replace("\\", "\\\\"),
            (key & Keys.Control) != 0 ? "true" : "false", (key & Keys.Alt) != 0 ? "true" : "false", (key & Keys.Shift) != 0 ? "true" : "false"));
    }

    bool IsHome(string uri)
    {
        Uri u;
        return Uri.TryCreate(uri, UriKind.Absolute, out u)
            && u.GetLeftPart(UriPartial.Authority) == home.GetLeftPart(UriPartial.Authority);
    }

    // ---- 设置，一行一个“名字=值” ----

    string SettingsFile { get { return Path.Combine(dataDir, "settings.txt"); } }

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
        Directory.CreateDirectory(dataDir);
        var lines = new List<string>();
        foreach (var s in settings) lines.Add(s.Key + "=" + s.Value);
        File.WriteAllLines(SettingsFile, lines);
    }

    // ---- 测试 ----

    // 测试从标准输入假装按键，不往桌面发真的按键。
    void ReadTestCommands()
    {
        string line;
        while ((line = Console.In.ReadLine()) != null)
        {
            string[] c = line.Split(new[] { ' ' }, 2);
            if (c[0] == "down") { testHeld = true; BeginInvoke((Action)delegate { PostMessage(Handle, WM_HOTKEY, (IntPtr)HotkeyId, IntPtr.Zero); }); }
            else if (c[0] == "up") testHeld = false;
            else if (c[0] == "min") BeginInvoke((Action)delegate { WindowState = FormWindowState.Minimized; });
            else if (c[0] == "key") BeginInvoke((Action)delegate { UseKey((Keys)new KeysConverter().ConvertFromInvariantString(c[1])); });
            else break;
        }
        BeginInvoke((Action)Close);
    }

    protected override void OnFormClosed(FormClosedEventArgs e)
    {
        if (held) Forward(false);
        UnregisterHotKey(Handle, HotkeyId);
        tray.Dispose();
        view.Dispose();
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
