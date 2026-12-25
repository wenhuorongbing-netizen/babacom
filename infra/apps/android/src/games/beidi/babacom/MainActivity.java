package games.beidi.babacom;

import android.Manifest;
import android.app.Activity;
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

import java.util.Scanner;

/** 一个窗口打开我们的网页，再补上网页自己做不到的：麦克风权限、返回键、选文件、通知、锁屏时保持通话。 */
public final class MainActivity extends Activity {
    static final String TAG = "BabaCom";
    private static final int MIC = 1, NOTIFY = 2, FILES = 3;

    /** 通知上的按钮要找到开着的网页。只在主线程用。 */
    static MainActivity open;

    private Uri home;
    private WebView web;
    private TextView offline; // 没连上时盖住网页
    private boolean failed; // 这一次没连上
    private WebMessagePort port;
    private boolean front = true; // 应用在眼前。锁屏、回桌面就不在
    private boolean signIn; // 正在用 Discord 登录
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
                super.onWindowVisibilityChanged(VISIBLE); // 真说看不见的话，约 5 分钟后网页会被暂停
            }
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

        web.loadUrl(home.toString());
        getSystemService(ConnectivityManager.class).registerDefaultNetworkCallback(network);
        KeepAlive.update(this);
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
    protected void onPause() {
        super.onPause();
        CookieManager.getInstance().flush();
    }

    @Override
    public void onBackPressed() {
        // 退到桌面，不关网页，通话不断
        if (web.canGoBack()) web.goBack(); else moveTaskToBack(true);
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
        web.evaluateJavascript(script.replace("MAY", String.valueOf(mayNotify())).replace("FRONT", String.valueOf(front)), null);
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
            if (mayNotify()) tell("may", true);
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
        tell("may", mayNotify());
        if (what == MIC) answerMic(may(Manifest.permission.RECORD_AUDIO));
        else KeepAlive.update(this);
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
