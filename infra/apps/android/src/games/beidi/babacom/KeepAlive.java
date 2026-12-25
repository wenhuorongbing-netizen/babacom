package games.beidi.babacom;

import android.Manifest;
import android.app.Service;
import android.content.Context;
import android.content.Intent;
import android.content.pm.PackageManager;
import android.content.pm.ServiceInfo;
import android.os.Build;
import android.os.IBinder;
import android.os.PowerManager;
import android.util.Log;

/** 前台服务：通话时让锁屏后声音不断；可选地，平时也开着，好收消息。 */
public final class KeepAlive extends Service {
    /** 试验用的三档，见 build.sh 的 KEEP。 */
    private static final int NEVER = 0, CALLS = 1, ALWAYS = 2;

    static boolean call; // 只在主线程用
    private static KeepAlive running;

    private PowerManager.WakeLock awake;

    static void update(Context c) {
        int keep = c.getResources().getInteger(R.integer.keep);
        boolean need = keep == ALWAYS && MainActivity.open != null || keep >= CALLS && call;
        if (!need) {
            c.stopService(new Intent(c, KeepAlive.class));
        } else if (running != null) {
            running.show();
        } else {
            try {
                c.startForegroundService(new Intent(c, KeepAlive.class));
            } catch (IllegalStateException e) { // Android 12 起，人不在应用里时不让开
                Log.w(MainActivity.TAG, "前台服务开不了：" + e.getMessage());
            }
        }
    }

    @Override
    public void onCreate() {
        running = this;
        awake = getSystemService(PowerManager.class).newWakeLock(PowerManager.PARTIAL_WAKE_LOCK, "BabaCom:call");
        awake.setReferenceCounted(false);
    }

    @Override
    public int onStartCommand(Intent intent, int flags, int id) {
        show();
        String what = intent == null ? null : intent.getAction(); // 按了通知上的“挂断”
        if (what != null && MainActivity.open != null) MainActivity.open.tell(what, what.equals(Notes.HANGUP));
        return START_NOT_STICKY;
    }

    private void show() {
        int type = 0;
        if (call) {
            if (Build.VERSION.SDK_INT >= 29) type = ServiceInfo.FOREGROUND_SERVICE_TYPE_MEDIA_PLAYBACK;
            if (Build.VERSION.SDK_INT >= 30 && checkSelfPermission(Manifest.permission.RECORD_AUDIO) == PackageManager.PERMISSION_GRANTED)
                type |= ServiceInfo.FOREGROUND_SERVICE_TYPE_MICROPHONE;
            awake.acquire();
        } else {
            if (Build.VERSION.SDK_INT >= 34) type = ServiceInfo.FOREGROUND_SERVICE_TYPE_SPECIAL_USE;
            else if (Build.VERSION.SDK_INT >= 29) type = ServiceInfo.FOREGROUND_SERVICE_TYPE_MEDIA_PLAYBACK;
            awake.release();
        }
        if (Build.VERSION.SDK_INT >= 29) startForeground(Notes.KEEP, Notes.keep(this, call), type);
        else startForeground(Notes.KEEP, Notes.keep(this, call));
        Log.i(MainActivity.TAG, "前台服务 类型 " + type);
    }

    @Override
    public void onDestroy() {
        awake.release();
        running = null;
        Log.i(MainActivity.TAG, "前台服务停了");
    }

    @Override
    public IBinder onBind(Intent intent) {
        return null;
    }
}
