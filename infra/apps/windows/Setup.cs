// 安装、卸载、开机启动、未读的圆点。安装程序和应用是同一份代码：带着 BabaCom.zip 编译出来的就是安装程序。
// 做法见 docs/ARCHITECTURE.md 的 A13。这里不能用 WebView2，安装程序旁边没有它的 DLL。
using System;
using System.Collections.Generic;
using System.ComponentModel;
using System.Diagnostics;
using System.Drawing;
using System.Drawing.Drawing2D;
using System.Drawing.Text;
using System.IO;
using System.IO.Compression;
using System.Linq;
using System.Reflection;
using System.Runtime.InteropServices;
using System.Threading;
using System.Windows.Forms;
using Microsoft.Win32;

// 东西都放在哪。测试时全换成数据文件夹旁边的一套，不碰真的桌面、开始菜单和注册表。
static class Place
{
    public static bool Test;
    public static string Data, Home, Exe, Reg;
    public static string[] Shortcuts;

    public static void Init(string[] args)
    {
        Test = Array.IndexOf(args, "--test") >= 0;
        string local = Environment.GetFolderPath(Environment.SpecialFolder.LocalApplicationData);
        Data = Path.GetFullPath(Arg(args, "--data", Path.Combine(local, "BabaCom")));
        string fake = Data + ".places";
        Home = Path.Combine(Test ? fake : local, @"Programs\BabaCom");
        Exe = Path.Combine(Home, "BabaCom.exe");
        Reg = Test ? @"Software\BabaCom-test\" + Data.Replace('\\', '/') + @"\" : @"Software\Microsoft\Windows\CurrentVersion\";
        Shortcuts = new[] { Environment.SpecialFolder.DesktopDirectory, Environment.SpecialFolder.Programs }
            .Select(f => Path.Combine(Test ? Path.Combine(fake, f.ToString()) : Environment.GetFolderPath(f), "BabaCom.lnk")).ToArray();
    }

    // 应用开着的时候一直拿着这个名字的事件，一个数据文件夹一个。
    public static string Instance { get { return "BabaCom " + Data.ToLowerInvariant().Replace('\\', '/'); } }

    public static string Arg(string[] args, string name, string fallback)
    {
        int i = Array.IndexOf(args, name);
        return i >= 0 && i + 1 < args.Length ? args[i + 1] : fallback;
    }

    public static void Start(string exe, IEnumerable<string> args)
    {
        Process.Start(new ProcessStartInfo(exe, string.Join(" ", args.Select(a => "\"" + a + "\""))) { UseShellExecute = false });
    }
}

static class Setup
{
    const string Uninstall = @"Uninstall\BabaCom";
    // 卸载只删这几个，文件夹里别的东西不是我们放的。
    static readonly string[] Files = { "Microsoft.Web.WebView2.Core.dll", "Microsoft.Web.WebView2.WinForms.dll", "WebView2Loader.dll", "WebView2-LICENSE.txt", "WebView2-NOTICE.txt" };

    public static int Install(Stream pack, string[] args)
    {
        bool alone;
        using (new Mutex(true, Place.Instance + " setup", out alone))
        {
            if (!alone) return 0; // 心急多点了一次
            try
            {
                if (!CloseApp("BabaCom 开着。装的时候会先关掉它，正在通话的话会断开。\n\n现在装吗？")) return 1;
                Directory.CreateDirectory(Place.Home);
                using (var zip = new ZipArchive(pack))
                    foreach (var item in zip.Entries.OrderBy(i => i.Name == "BabaCom.exe")) // 程序最后放
                        Retry(delegate { using (var from = item.Open()) using (var to = File.Create(Path.Combine(Place.Home, item.Name))) from.CopyTo(to); });
                foreach (string file in Place.Shortcuts) Shortcut(file);
                using (var key = Registry.CurrentUser.CreateSubKey(Place.Reg + Uninstall))
                {
                    key.SetValue("DisplayName", "BabaCom");
                    key.SetValue("Publisher", "BabaCom");
                    key.SetValue("DisplayIcon", Place.Exe);
                    key.SetValue("InstallLocation", Place.Home);
                    key.SetValue("UninstallString", "\"" + Place.Exe + "\" --uninstall");
                    key.SetValue("NoModify", 1);
                    key.SetValue("NoRepair", 1);
                    Stamp(key);
                }
                Autostart.MoveTo(Place.Exe);
                Place.Start(Place.Exe, args); // 可能被杀毒软件拦下
            }
            catch (Exception ex)
            {
                Say("没装好：" + ex.Message + "\n\n再双击一次试试。还是不行，就先用网页版。");
                return 1;
            }
        }
        return 0;
    }

    static bool Installed(RegistryKey key)
    {
        return key != null && string.Equals(key.GetValue("InstallLocation") as string, Path.GetDirectoryName(Application.ExecutablePath), StringComparison.OrdinalIgnoreCase);
    }

    static void Stamp(RegistryKey key)
    {
        key.SetValue("DisplayVersion", Assembly.GetExecutingAssembly().GetName().Version.ToString(2));
        key.SetValue("EstimatedSize", (int)(new DirectoryInfo(Place.Home).GetFiles().Sum(f => f.Length) / 1024));
    }

    // 应用自己更新以后，下次打开时把 Windows 应用列表里的版本也改过来。
    public static void Refresh()
    {
        try { using (var key = Registry.CurrentUser.OpenSubKey(Place.Reg + Uninstall, true)) if (Installed(key)) Stamp(key); }
        catch (Exception) { } // 只是列表里的字，写不进去不要紧
    }

    public static int Remove(string[] args)
    {
        using (var key = Registry.CurrentUser.OpenSubKey(Place.Reg + Uninstall))
            if (!Installed(key))
            {
                Say("这个 BabaCom 不是用安装程序装的。先退出它，再删掉它所在的文件夹就行。");
                return 1;
            }
        bool? wipe = Place.Test ? Array.IndexOf(args, "--wipe") >= 0 : AskRemove();
        if (wipe == null) return 1;
        try
        {
            if (!CloseApp(null)) return 1;
            // 临时文件夹可能被改到别的盘，那样挪不过去，所以不问系统，用同一个盘上原来的那个。
            string temp = Directory.CreateDirectory(Path.Combine(Path.GetDirectoryName(Place.Data), "Temp")).FullName;
            Environment.CurrentDirectory = temp; // 待在里面，文件夹就删不掉
            foreach (string name in Files) Retry(delegate { File.Delete(Path.Combine(Place.Home, name)); });
            string work = Path.Combine(Place.Home, ".babacom-update");
            Retry(delegate { if (Directory.Exists(work)) Directory.Delete(work, true); });
            foreach (string file in Place.Shortcuts) if (File.Exists(file)) File.Delete(file);
            Autostart.Set(false);
            // 正在跑的程序删不掉自己，但可以挪走。挪到临时文件夹，由 Windows 以后清理。
            Retry(delegate { File.Move(Application.ExecutablePath, Path.Combine(temp, "BabaCom-" + Guid.NewGuid().ToString("N") + ".old")); });
            Registry.CurrentUser.DeleteSubKeyTree(Place.Reg + Uninstall, false);
            try { Directory.Delete(Place.Home); }
            catch (IOException) { } // 里面还有别人放的东西
        }
        catch (Exception ex)
        {
            Say("没删干净：" + ex.Message + "\n\n再卸载一次试试。");
            return 1;
        }
        try { if (wipe == true) Retry(delegate { if (Directory.Exists(Place.Data)) Directory.Delete(Place.Data, true); }); }
        catch (SystemException)
        {
            Say("BabaCom 删掉了，但登录和设置没删干净。重启电脑后，自己删掉这个文件夹：\n\n" + Place.Data);
            return 1;
        }
        Say("BabaCom 删掉了。");
        return 0;
    }

    // 不删是 null，删是要不要连登录和设置一起。
    static bool? AskRemove()
    {
        using (var ask = new Form())
        {
            var font = SystemFonts.MessageBoxFont;
            int h = font.Height;
            var text = new Label { Text = "要删掉 BabaCom 吗？开着的话会先关掉它，正在通话的话会断开。", Bounds = new Rectangle(h, h, h * 22, h * 3) };
            var all = new CheckBox { Text = "登录和设置也一起删掉", Bounds = new Rectangle(h, h * 4, h * 22, h * 2) };
            var yes = new Button { Text = "删掉", DialogResult = DialogResult.OK, Bounds = new Rectangle(h * 11, h * 7, h * 5, h * 2) };
            var no = new Button { Text = "不删", DialogResult = DialogResult.Cancel, Bounds = new Rectangle(h * 17, h * 7, h * 5, h * 2) };
            ask.Text = "卸载 BabaCom";
            ask.Icon = Icon.ExtractAssociatedIcon(Application.ExecutablePath);
            ask.Font = font;
            ask.ClientSize = new Size(h * 23, h * 10);
            ask.FormBorderStyle = FormBorderStyle.FixedDialog;
            ask.MinimizeBox = ask.MaximizeBox = false;
            ask.StartPosition = FormStartPosition.CenterScreen;
            ask.Controls.AddRange(new Control[] { text, all, yes, no });
            ask.AcceptButton = yes;
            ask.CancelButton = no;
            return ask.ShowDialog() == DialogResult.OK ? all.Checked : (bool?)null;
        }
    }

    // 关掉开着的 BabaCom，不管是从哪个文件夹打开的：登录只有一份，两个不能一起开。ask 是关之前要问的话。
    static bool CloseApp(string ask)
    {
        var me = Process.GetCurrentProcess();
        var open = Process.GetProcessesByName("BabaCom").Where(p => p.Id != me.Id && p.SessionId == me.SessionId && (!Place.Test || Mine(p))).ToArray();
        if (open.Length == 0 && !Alive()) return true;
        if (ask != null && !Place.Test && MessageBox.Show(ask, "BabaCom", MessageBoxButtons.OKCancel) != DialogResult.OK) return false;
        foreach (var p in open)
            try { p.Kill(); p.WaitForExit(5000); } // 1.2 听不懂“请退出”，只能这样关
            catch (InvalidOperationException) { } // 已经退了
            catch (Win32Exception) { } // 关不掉，下面会说
        for (int i = 0; i < 20 && Alive(); i++) Thread.Sleep(100);
        if (!Alive()) return true;
        Say("BabaCom 还开着，关不掉。右键点右下角的 BabaCom 图标，选“退出”，再来一次。"); // 多半是改过名字
        return false;
    }

    static bool Mine(Process p)
    {
        try { return p.MainModule.FileName.StartsWith(Path.GetDirectoryName(Place.Data) + @"\", StringComparison.OrdinalIgnoreCase); }
        catch (Exception) { return false; }
    }

    static bool Alive()
    {
        EventWaitHandle it;
        try { if (!EventWaitHandle.TryOpenExisting(Place.Instance, out it)) return false; }
        catch (UnauthorizedAccessException) { return true; } // 它是以管理员身份开的
        it.Dispose();
        return true;
    }

    // 刚关掉的程序和杀毒软件会把文件占住一会儿，最多等 10 秒。
    static void Retry(Action go)
    {
        for (int i = 0; ; i++)
        {
            try { go(); return; }
            catch (IOException) { if (i == 50) throw; }
            catch (UnauthorizedAccessException) { if (i == 50) throw; }
            Thread.Sleep(200);
        }
    }

    static void Say(string text)
    {
        if (Place.Test) Console.Error.WriteLine(text);
        else MessageBox.Show(text, "BabaCom");
    }

    static void Shortcut(string file)
    {
        Directory.CreateDirectory(Path.GetDirectoryName(file));
        var link = (IShellLink)new ShellLink();
        link.SetPath(Place.Exe);
        link.SetWorkingDirectory(Place.Home);
        ((IPersistFile)link).Save(file, true);
    }

    // Windows 建快捷方式的接口。不用 WScript.Shell：用户名里有当前语言以外的字，它就建不出来。
    [ComImport, Guid("00021401-0000-0000-C000-000000000046")]
    class ShellLink { }

    // 顺序要和 Windows 的一样，用不到的只占位置。
    [ComImport, InterfaceType(ComInterfaceType.InterfaceIsIUnknown), Guid("000214F9-0000-0000-C000-000000000046")]
    interface IShellLink
    {
        void GetPath(); void GetIDList(); void SetIDList(); void GetDescription(); void SetDescription(); void GetWorkingDirectory();
        void SetWorkingDirectory([MarshalAs(UnmanagedType.LPWStr)] string dir);
        void GetArguments(); void SetArguments(); void GetHotkey(); void SetHotkey(); void GetShowCmd(); void SetShowCmd();
        void GetIconLocation(); void SetIconLocation(); void SetRelativePath(); void Resolve();
        void SetPath([MarshalAs(UnmanagedType.LPWStr)] string file);
    }

    [ComImport, InterfaceType(ComInterfaceType.InterfaceIsIUnknown), Guid("0000010B-0000-0000-C000-000000000046")]
    interface IPersistFile
    {
        void GetClassID(); void IsDirty(); void Load();
        void Save([MarshalAs(UnmanagedType.LPWStr)] string file, [MarshalAs(UnmanagedType.Bool)] bool remember);
    }
}

// 当前用户注册表里的一行。--hidden 是打开后只待在托盘里。
static class Autostart
{
    // 任务管理器里关掉的，Windows 记在第二个地方，不动第一个。第一个字节是单数就是关了。
    const string Run = "Run", Off = @"Explorer\StartupApproved\Run";

    static string Line(string exe) { return "\"" + exe + "\" --hidden"; }

    public static bool On
    {
        get
        {
            using (var run = Registry.CurrentUser.OpenSubKey(Place.Reg + Run))
            using (var off = Registry.CurrentUser.OpenSubKey(Place.Reg + Off))
            {
                if (run == null || !string.Equals(run.GetValue("BabaCom") as string, Line(Application.ExecutablePath), StringComparison.OrdinalIgnoreCase)) return false;
                var state = off == null ? null : off.GetValue("BabaCom") as byte[];
                return state == null || state.Length == 0 || state[0] % 2 == 0;
            }
        }
    }

    public static void Set(bool on)
    {
        using (var run = Registry.CurrentUser.CreateSubKey(Place.Reg + Run))
        using (var off = Registry.CurrentUser.OpenSubKey(Place.Reg + Off, true))
        {
            if (on) run.SetValue("BabaCom", Line(Application.ExecutablePath));
            else run.DeleteValue("BabaCom", false);
            if (off != null) off.DeleteValue("BabaCom", false);
        }
    }

    // 先用压缩包、开了开机启动，后来又装：改成启动装好的这个。没开过就不管。
    public static void MoveTo(string exe)
    {
        using (var run = Registry.CurrentUser.OpenSubKey(Place.Reg + Run, true))
            if (run != null && run.GetValue("BabaCom") != null) run.SetValue("BabaCom", Line(exe));
    }
}

// 未读的圆点。count 是 0 就没有，-1 是有未读但没有数字，和网页标签上的一样。
static class Badge
{
    // 盖在任务栏图标右下角的小图，有数字。
    public static Bitmap Number(int count, int size)
    {
        var pic = new Bitmap(size, size);
        using (var g = Graphics.FromImage(pic))
        {
            g.SmoothingMode = SmoothingMode.AntiAlias;
            float d = count < 0 ? size * 0.6f : size;
            using (var red = new SolidBrush(Color.FromArgb(0xD8, 0x32, 0x3A))) g.FillEllipse(red, size - d, size - d, d - 0.5f, d - 0.5f);
            if (count < 0) return pic;
            string text = count > 99 ? "99+" : count.ToString();
            g.TextRenderingHint = TextRenderingHint.AntiAliasGridFit;
            using (var path = new GraphicsPath())
            using (var family = new FontFamily("Segoe UI"))
            {
                path.AddString(text, family, (int)FontStyle.Bold, 100, PointF.Empty, StringFormat.GenericTypographic);
                var box = path.GetBounds();
                float scale = Math.Min(size * 0.62f / box.Height, size * (text.Length == 1 ? 0.6f : 0.8f) / box.Width);
                using (var move = new Matrix())
                {
                    move.Translate(size / 2f - 0.25f, size / 2f - 0.25f);
                    move.Scale(scale, scale);
                    move.Translate(-box.X - box.Width / 2, -box.Y - box.Height / 2);
                    path.Transform(move);
                }
                g.FillPath(Brushes.White, path);
            }
        }
        return pic;
    }

    // 托盘图标太小，放不下数字，只加一个点。
    public static Bitmap Dot(Icon icon, int size)
    {
        var pic = new Bitmap(size, size);
        using (var g = Graphics.FromImage(pic))
        using (var dot = Number(-1, size))
        using (var small = new Icon(icon, size, size))
        {
            g.InterpolationMode = InterpolationMode.HighQualityBicubic;
            g.DrawIcon(small, new Rectangle(0, 0, size, size));
            g.DrawImage(dot, 0, 0, size, size);
        }
        return pic;
    }

    [ComImport, Guid("56FDF344-FD6D-11D0-958A-006097C9A090")]
    class TaskbarList { }

    // 顺序要和 Windows 的一样，用不到的只占位置。
    [ComImport, InterfaceType(ComInterfaceType.InterfaceIsIUnknown), Guid("EA1AFB91-9E28-4B86-90E9-9E9F8A5EEFAF")]
    interface ITaskbarList3
    {
        void HrInit(); void AddTab(); void DeleteTab(); void ActivateTab(); void SetActiveAlt(); void MarkFullscreenWindow();
        void SetProgressValue(); void SetProgressState(); void RegisterTab(); void UnregisterTab(); void SetTabOrder(); void SetTabActive();
        void ThumbBarAddButtons(); void ThumbBarUpdateButtons(); void ThumbBarSetImageList();
        void SetOverlayIcon(IntPtr window, IntPtr icon, [MarshalAs(UnmanagedType.LPWStr)] string say);
    }

    static ITaskbarList3 taskbar;

    [DllImport("user32.dll")]
    static extern bool DestroyIcon(IntPtr icon);

    // Windows 自己会留一份图，所以画完就放掉。
    public static void Overlay(IntPtr window, int count, string say)
    {
        if (taskbar == null)
        {
            var list = (ITaskbarList3)new TaskbarList();
            list.HrInit();
            taskbar = list;
        }
        if (count == 0) { taskbar.SetOverlayIcon(window, IntPtr.Zero, ""); return; }
        using (var pic = Number(count, SystemInformation.SmallIconSize.Width))
        {
            IntPtr icon = pic.GetHicon();
            try { taskbar.SetOverlayIcon(window, icon, say); }
            finally { DestroyIcon(icon); }
        }
    }

    public static void Tray(NotifyIcon tray, Icon icon, int count)
    {
        var was = tray.Icon;
        if (count == 0) tray.Icon = icon;
        else using (var pic = Dot(icon, SystemInformation.SmallIconSize.Width))
        {
            IntPtr raw = pic.GetHicon();
            try { using (var borrowed = Icon.FromHandle(raw)) tray.Icon = (Icon)borrowed.Clone(); }
            finally { DestroyIcon(raw); }
        }
        if (was != null && was != icon) was.Dispose();
    }
}
