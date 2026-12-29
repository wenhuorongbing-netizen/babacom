package games.beidi.babacom;

import android.Manifest;
import android.app.Activity;
import android.app.ActivityManager;
import android.app.AlertDialog;
import android.content.ActivityNotFoundException;
import android.content.Intent;
import android.content.pm.ApplicationInfo;
import android.content.pm.PackageManager;
import android.graphics.Bitmap;
import android.net.ConnectivityManager;
import android.net.Network;
import android.net.Uri;
import android.net.http.SslError;
import android.os.Build;
import android.os.Bundle;
import android.os.PowerManager;
import android.os.SystemClock;
import android.provider.Settings;
import android.util.Log;
import android.view.Gravity;
import android.view.View;
import android.view.ViewGroup;
import android.view.WindowInsets;
import android.webkit.CookieManager;
import android.webkit.PermissionRequest;
import android.webkit.RenderProcessGoneDetail;
import android.webkit.SslErrorHandler;
import android.webkit.ValueCallback;
import android.webkit.WebChromeClient;
import android.webkit.WebMessage;
import android.webkit.WebMessagePort;
import android.webkit.WebResourceError;
import android.webkit.WebResourceRequest;
import android.webkit.WebSettings;
import android.webkit.WebView;
import android.webkit.WebViewClient;
import android.widget.FrameLayout;
import android.widget.TextView;

import org.json.JSONException;
import org.json.JSONObject;

import java.io.IOException;
import java.net.URL;
import java.net.URLConnection;
import java.util.Scanner;

/** 一个窗口打开我们的网页，再补上网页自己做不到的：麦克风权限、返回键、选文件、通知、锁屏时保持通话。 */
public final class MainActivity extends Activity {
    static final String TAG = "BabaCom";
    private static final int MIC = 1, NOTIFY = 2, FILES = 3;
    private static final long DAY = 24 * 3600 * 1000;

    /** 通知上的按钮要找到开着的网页。只在主线程用。 */
    static MainActivity open;

    private static volatile long lookAgain; // 开机后多久才再查新版本

    private Uri home;
    private WebView web;
    private TextView offline; // 没连上时盖住网页
    private boolean failed; // 这一次没连上
    private WebMessagePort port;
    private boolean front = true; // 应用在眼前。锁屏、回桌面就不在
    private boolean signIn; // 正在用 Discord 登录
    private boolean asking; // 正在重新要通知权限
    private PermissionRequest micAsked;
    private ValueCallback<Uri[]> filesAsked;

    @Override
    protected void onCreate(Bundle saved) {
        super.onCreate(saved);
        open = this;
        home = Uri.parse(getString(R.string.home));
        FrameLayout root = new FrameLayout(this);
        web = new WebView(this) {
            @Override
            protected void onWindowVisibilityChanged(int now) {
                front = now == VISIBLE;
                tell("front", front);
                super.onWindowVisibilityChanged(now);
                removeCallbacks(nudge);
                if (!front) postDelayed(nudge, 45000);
            }

            /** 看不见满 1 分钟，WebView 会把整个网页暂停（Chromium 的 kDefaultDelayForBackgroundTabFreezing，旧版更久）。每 45 秒让它可见一下，重新数起。一直让它可见的话，动画不停，很费电。 */
            private final Runnable nudge = () -> {
                if (open != MainActivity.this) return; // 窗口已经关了
                super.onWindowVisibilityChanged(VISIBLE);
                postDelayed(() -> onWindowVisibilityChanged(getWindowVisibility()), 100);
            };
        };
        root.addView(web, new FrameLayout.LayoutParams(ViewGroup.LayoutParams.MATCH_PARENT, ViewGroup.LayoutParams.MATCH_PARENT));
        offline = new TextView(this);
        offline.setGravity(Gravity.CENTER);
        offline.setTextSize(20);
        offline.setBackgroundColor(getColor(R.color.back));
        offline.setVisibility(View.GONE);
        offline.setOnClickListener(v -> retry());
        root.addView(offline);
        setContentView(root);
        // Android 15 起应用总是铺满全屏，要自己让开状态栏和键盘。旧系统靠清单里的 adjustResize
        if (Build.VERSION.SDK_INT >= 30) {
            getWindow().setDecorFitsSystemWindows(false);
            root.setOnApplyWindowInsetsListener((v, insets) -> {
                android.graphics.Insets i = insets.getInsets(WindowInsets.Type.systemBars() | WindowInsets.Type.displayCutout() | WindowInsets.Type.ime());
                v.setPadding(i.left, i.top, i.right, i.bottom);
                return WindowInsets.CONSUMED;
            });
        }

        WebSettings s = web.getSettings();
        s.setJavaScriptEnabled(true);
        s.setDomStorageEnabled(true);
        s.setMediaPlaybackRequiresUserGesture(false); // 别人的声音不用点就要放
        s.setAllowFileAccess(false);
        s.setAllowContentAccess(false);
        WebView.setWebContentsDebuggingEnabled((getApplicationInfo().flags & ApplicationInfo.FLAG_DEBUGGABLE) != 0);
        web.setBackgroundColor(getColor(R.color.back));
        web.setWebViewClient(new Pages());
        web.setWebChromeClient(new Asks());
        web.setDownloadListener((url, agent, disposition, type, size) -> openOutside(Uri.parse(url)));

        // 小米手机装完新版会自己收回通知权限，不说一声。要过的人就再要一次；不准过两次，系统不会再弹
        if (asking = wantsNotes() && !mayNotify()) requestPermissions(new String[]{Manifest.permission.POST_NOTIFICATIONS}, NOTIFY);
        else askBackground();
        web.loadUrl(home.toString());
        getSystemService(ConnectivityManager.class).registerDefaultNetworkCallback(network);
        onNewIntent(getIntent());
    }

    @Override
    protected void onDestroy() {
        if (open == this) open = null;
        getSystemService(ConnectivityManager.class).unregisterNetworkCallback(network);
        pageGone();
        web.destroy();
        super.onDestroy();
    }

    @Override
    protected void onStart() {
        super.onStart();
        KeepAlive.update(this); // 每次回来都看一眼：刚在手机设置里准了后台运行的话，这时才开得起来
        if (!mayNotify() || SystemClock.elapsedRealtime() < lookAgain) return;
        lookAgain = SystemClock.elapsedRealtime() + DAY;
        new Thread(this::lookForUpdate).start();
    }

    /** 第一行是最新的版本号，第二行是下载页，没有就不提醒。只告诉人去哪下，自己不下载。 */
    private void lookForUpdate() {
        try {
            URLConnection c = new URL(new URL(home.toString()), "/easy/android.txt").openConnection();
            c.setConnectTimeout(20000);
            c.setReadTimeout(20000);
            try (Scanner s = new Scanner(c.getInputStream(), "UTF-8")) {
                String latest = s.nextLine().trim(), page = s.hasNextLine() ? s.nextLine().trim() : "";
                String mine = getPackageManager().getPackageInfo(getPackageName(), 0).versionName;
                if (page.startsWith("https://") && number(latest) > number(mine)) Notes.update(this, latest, Uri.parse(page));
                else Notes.close(this, Notes.UPDATE);
            }
        } catch (IOException | RuntimeException | PackageManager.NameNotFoundException e) {
            Log.w(TAG, "没查到新版本：" + e);
            lookAgain = 0;
        }
    }

    /** 0.2 是 2，1.0 是 100。和 build.sh 里的算法一样。 */
    private static int number(String version) {
        String[] n = version.split("\\.");
        return Integer.parseInt(n[0]) * 100 + Integer.parseInt(n[1]);
    }

    @Override
    protected void onPause() {
        super.onPause();
        CookieManager.getInstance().flush();
    }

    @Override
    public void onBackPressed() {
        // 小程序盖在聊天上面，先关它
        web.evaluateJavascript("(a => { a?.shadowRoot.querySelector('[title=关掉]').click(); return !!a })(document.querySelector('babacom-app'))", closed -> {
            if ("true".equals(closed)) return;
            if (web.canGoBack()) web.goBack(); else moveTaskToBack(true); // 退到桌面，不关网页，通话不断
        });
    }

    /** 点了通知，或者点了来电上的“接听”。桌面图标和别的应用走的是 MainActivity 这个入口，它们带来的参数不理。 */
    @Override
    protected void onNewIntent(Intent intent) {
        super.onNewIntent(intent);
        if (intent.getComponent() == null || !intent.getComponent().getClassName().equals(Notes.ENTRY)) return;
        if (intent.hasExtra("click")) tell("click", intent.getIntExtra("click", 0));
        if (intent.hasExtra(Notes.ANSWER)) tell(Notes.ANSWER, true);
    }

    /** 网好了，或者换了一个网，就再试一次。 */
    private final ConnectivityManager.NetworkCallback network = new ConnectivityManager.NetworkCallback() {
        @Override
        public void onAvailable(Network n) {
            runOnUiThread(MainActivity.this::retry);
        }
    };

    private void retry() {
        if (offline.getVisibility() != View.VISIBLE) return;
        offline.setText("正在连接…");
        web.reload();
    }

    private boolean isHome(Uri u) {
        return home.getScheme().equals(u.getScheme()) && home.getHost().equals(u.getHost()) && home.getPort() == u.getPort();
    }

    private void openOutside(Uri u) {
        String how = String.valueOf(u.getScheme());
        if (!how.equals("https") && !how.equals("http") && !how.equals("mailto") && !how.equals("tel")) return;
        try {
            startActivity(new Intent(Intent.ACTION_VIEW, u).addCategory(Intent.CATEGORY_BROWSABLE));
        } catch (ActivityNotFoundException e) {
            Log.w(TAG, "没有应用能打开这个链接");
        }
    }

    private boolean may(String permission) {
        return checkSelfPermission(permission) == PackageManager.PERMISSION_GRANTED;
    }

    private boolean mayNotify() {
        return Build.VERSION.SDK_INT < 33 || may(Manifest.permission.POST_NOTIFICATIONS);
    }

    /** 在网页里打开过通知。 */
    private boolean wantsNotes() {
        return getPreferences(MODE_PRIVATE).getBoolean("asked", false);
    }

    /** 小米手机在人换过两个应用后会冻住我们，来电不响。改成“无限制”才不冻。说过“不用”就不再问。 */
    private void askBackground() {
        if (!wantsNotes() || !mayNotify() || getPreferences(MODE_PRIVATE).getBoolean("noBackground", false)
                || !restricted() && getSystemService(PowerManager.class).isIgnoringBatteryOptimizations(getPackageName())) return;
        new AlertDialog.Builder(this)
                .setTitle("可能会漏掉消息和来电")
                .setMessage("手机为了省电，会停住后台的应用。在下一页选“无限制”，再回来。没看到这一项，就先点“省电策略”或“电池”。有的手机只弹一个框，点“允许”。")
                .setPositiveButton("下一步", (d, w) -> letRun())
                .setNegativeButton("不用", (d, w) -> getPreferences(MODE_PRIVATE).edit().putBoolean("noBackground", true).apply())
                .show();
    }

    /** 标准安卓上人自己设的“受限”。小米的“智能限制”它报告不了。 */
    private boolean restricted() {
        return Build.VERSION.SDK_INT >= 28 && getSystemService(ActivityManager.class).isBackgroundRestricted();
    }

    private void letRun() {
        Uri me = Uri.fromParts("package", getPackageName(), null);
        try {
            startActivity(new Intent(restricted() ? Settings.ACTION_APPLICATION_DETAILS_SETTINGS : Settings.ACTION_REQUEST_IGNORE_BATTERY_OPTIMIZATIONS, me));
        } catch (ActivityNotFoundException e) { // 有的手机没有这个框
            startActivity(new Intent(Settings.ACTION_APPLICATION_DETAILS_SETTINGS, me));
        }
    }

    // ---- 和网页说话 ----

    void tell(String what, Object value) {
        if (port == null) return;
        try {
            port.postMessage(new WebMessage(new JSONObject().put(what, value).toString()));
        } catch (JSONException e) {
            throw new IllegalStateException(e);
        }
    }

    /** 重新载入、换了网页、崩溃、窗口关了：通话和来电都跟着没了，网页自己来不及说。 */
    private void pageGone() {
        port = null;
        Notes.close(this, Notes.RING);
        KeepAlive.call = false;
        KeepAlive.update(this);
    }

    private void connect() {
        String script = new Scanner(getResources().openRawResource(R.raw.page), "UTF-8").useDelimiter("\\A").next();
        web.evaluateJavascript(script.replace("MAY", String.valueOf(wantsNotes() && (mayNotify() || asking))).replace("FRONT", String.valueOf(front)), null);
        WebMessagePort[] ends = web.createWebMessageChannel();
        port = ends[0];
        port.setWebMessageCallback(new WebMessagePort.WebMessageCallback() {
            @Override
            public void onMessage(WebMessagePort from, WebMessage m) {
                try {
                    hear(new JSONObject(m.getData()));
                } catch (JSONException e) {
                    Log.w(TAG, "看不懂网页说的话");
                }
            }
        });
        web.postWebMessage(new WebMessage("babacom", new WebMessagePort[]{ends[1]}), home);
    }

    private void hear(JSONObject m) throws JSONException {
        if (m.has("call")) {
            KeepAlive.call = m.getBoolean("call");
            KeepAlive.update(this);
        } else if (m.has("ask")) {
            getPreferences(MODE_PRIVATE).edit().putBoolean("asked", true).apply();
            if (mayNotify()) {
                tell("may", true);
                askBackground();
            }
            else requestPermissions(new String[]{Manifest.permission.POST_NOTIFICATIONS}, NOTIFY);
        } else if (m.has("note")) {
            Notes.message(this, m.getInt("note"), m.optString("title"), m.optString("body"));
        } else if (m.has("gone")) {
            Notes.close(this, m.getInt("gone"));
        } else if (m.has("ring")) {
            if (m.isNull("ring")) Notes.close(this, Notes.RING);
            else if (!hasWindowFocus()) Notes.ring(this, m.getString("ring"));
        }
    }

    // ---- 权限和选文件的回答 ----

    private void answerMic(boolean yes) {
        if (micAsked == null) return;
        if (yes) micAsked.grant(new String[]{PermissionRequest.RESOURCE_AUDIO_CAPTURE}); else micAsked.deny();
        micAsked = null;
        KeepAlive.update(this); // 通话先开始、后开麦的话，前台服务要补上麦克风这一类
    }

    @Override
    public void onRequestPermissionsResult(int what, String[] names, int[] got) {
        if (what == MIC) answerMic(may(Manifest.permission.RECORD_AUDIO));
        else {
            asking = false;
            tell("may", mayNotify());
            KeepAlive.update(this);
            askBackground();
        }
    }

    @Override
    protected void onActivityResult(int what, int result, Intent data) {
        if (what != FILES || filesAsked == null) return;
        Uri[] files = WebChromeClient.FileChooserParams.parseResult(result, data);
        if (result == RESULT_OK && data != null && data.getClipData() != null) { // 选了好几个
            files = new Uri[data.getClipData().getItemCount()];
            for (int i = 0; i < files.length; i++) files[i] = data.getClipData().getItemAt(i).getUri();
        }
        filesAsked.onReceiveValue(files);
        filesAsked = null;
    }

    private final class Pages extends WebViewClient {
        @Override
        public boolean shouldOverrideUrlLoading(WebView view, WebResourceRequest r) {
            if (!r.isForMainFrame()) return false;
            Uri u = r.getUrl();
            // 登录从本站的 /oidc/ 转去 Discord，再转回来。只有这条路上的 Discord 留在壳里，不然登录完回不来
            if (isHome(u)) signIn = u.getPath().startsWith("/oidc/");
            else if (!signIn || !"https".equals(u.getScheme()) || !"discord.com".equals(u.getHost())) {
                openOutside(u);
                return true;
            }
            return false;
        }

        @Override
        public void onPageStarted(WebView view, String url, Bitmap icon) {
            failed = false;
            pageGone();
            if (isHome(Uri.parse(url))) {
                signIn = false; // 登录完了，或者按返回键回来了
                connect();
            }
        }

        @Override
        public void onReceivedError(WebView view, WebResourceRequest r, WebResourceError why) {
            if (r.isForMainFrame()) noLuck();
        }

        /** 证书不对就不连。多半是 Wi-Fi 要先登录，把网页换成了它自己的。 */
        @Override
        public void onReceivedSslError(WebView view, SslErrorHandler handler, SslError why) {
            handler.cancel();
            if (port == null || failed) noLuck(); // 已经开着的网页里少一张图，不算没连上
        }

        private void noLuck() {
            failed = true;
            offline.setText("没连上，点这里重试");
            offline.setVisibility(View.VISIBLE);
        }

        @Override
        public void onPageCommitVisible(WebView view, String url) {
            if (!failed) offline.setVisibility(View.GONE); // 出错的那一页画出来时也会走到这里
        }

        @Override
        public boolean onRenderProcessGone(WebView view, RenderProcessGoneDetail why) {
            Log.w(TAG, "网页进程没了，崩溃：" + why.didCrash());
            recreate();
            return true;
        }
    }

    private final class Asks extends WebChromeClient {
        @Override
        public void onPermissionRequest(PermissionRequest r) {
            boolean mic = false;
            for (String what : r.getResources()) mic |= what.equals(PermissionRequest.RESOURCE_AUDIO_CAPTURE);
            if (!mic || !isHome(r.getOrigin()) || micAsked != null) {
                r.deny();
                return;
            }
            micAsked = r;
            if (may(Manifest.permission.RECORD_AUDIO)) answerMic(true);
            else requestPermissions(new String[]{Manifest.permission.RECORD_AUDIO, Manifest.permission.POST_NOTIFICATIONS}, MIC); // 通话中的常驻通知也要准许才看得见
        }

        @Override
        public void onPermissionRequestCanceled(PermissionRequest r) {
            if (r == micAsked) micAsked = null;
        }

        @Override
        public boolean onShowFileChooser(WebView view, ValueCallback<Uri[]> back, FileChooserParams params) {
            if (filesAsked != null) filesAsked.onReceiveValue(null);
            filesAsked = back;
            Intent pick = params.createIntent();
            if (params.getMode() == FileChooserParams.MODE_OPEN_MULTIPLE) pick.putExtra(Intent.EXTRA_ALLOW_MULTIPLE, true);
            try {
                startActivityForResult(pick, FILES);
            } catch (ActivityNotFoundException e) {
                filesAsked = null;
                return false;
            }
            return true;
        }
    }
}
