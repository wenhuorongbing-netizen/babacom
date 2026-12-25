package games.beidi.babacom;

import android.app.Notification;
import android.app.NotificationChannel;
import android.app.NotificationManager;
import android.app.PendingIntent;
import android.app.Person;
import android.content.Context;
import android.content.Intent;
import android.media.AudioAttributes;
import android.media.RingtoneManager;
import android.net.Uri;
import android.os.Build;

/** 四种系统通知：常驻的、消息、来电、新版本。 */
final class Notes {
    static final int KEEP = -1, RING = -2, UPDATE = -3; // 消息用网页给的号，从 1 开始
    static final String ENTRY = "games.beidi.babacom.FromNote"; // 清单里不对外的那个入口
    static final String HANGUP = "hangup", ANSWER = "answer"; // 挂断通话；接听或拒接来电。和网页说的也是这两个词

    private Notes() {}

    static Notification keep(Context c, boolean call) {
        // 级别低的通知系统不放在锁屏上，那样锁着屏就按不到“挂断”。所以通话时换一个高一档、不出声的
        NotificationChannel channel = call ? new NotificationChannel("call", "通话中", NotificationManager.IMPORTANCE_DEFAULT)
                : new NotificationChannel("keep", "保持连接", NotificationManager.IMPORTANCE_LOW);
        channel.setSound(null, null);
        manager(c).createNotificationChannel(channel);
        Notification.Builder b = new Notification.Builder(c, channel.getId())
                .setSmallIcon(R.drawable.talk)
                .setContentTitle(call ? "通话中" : "在等新消息")
                .setContentText(call ? "锁屏后声音不断。点这里回到通话" : "关掉这一条就收不到提醒")
                .setContentIntent(activity(c, KEEP, new Intent()))
                .setOngoing(true)
                .setGroup("keep"); // 不和消息并成一组
        if (call) b.addAction(new Notification.Action.Builder(null, "挂断", service(c, HANGUP)).build());
        return b.build();
    }

    static void message(Context c, int id, String title, String body) {
        manager(c).createNotificationChannel(new NotificationChannel("message", "消息", NotificationManager.IMPORTANCE_HIGH));
        manager(c).notify(id, new Notification.Builder(c, "message")
                .setSmallIcon(R.drawable.talk)
                .setContentTitle(title)
                .setContentText(body)
                .setStyle(new Notification.BigTextStyle().bigText(body))
                .setCategory(Notification.CATEGORY_MESSAGE)
                .setContentIntent(activity(c, id, new Intent().putExtra("click", id)))
                .setGroup("message" + id) // 四条以上系统会并成一摞，点那一摞只打开应用，不进聊天，还把里面的全清掉
                .setAutoCancel(true)
                .build());
    }

    static void ring(Context c, String who) {
        NotificationChannel channel = new NotificationChannel("ring", "来电", NotificationManager.IMPORTANCE_HIGH);
        channel.setSound(RingtoneManager.getDefaultUri(RingtoneManager.TYPE_RINGTONE),
                new AudioAttributes.Builder().setUsage(AudioAttributes.USAGE_NOTIFICATION_RINGTONE).build());
        channel.enableVibration(true);
        manager(c).createNotificationChannel(channel);
        PendingIntent answer = activity(c, RING, new Intent().putExtra(ANSWER, true));
        PendingIntent look = activity(c, RING - 1, new Intent());
        PendingIntent decline = service(c, ANSWER);
        Notification.Builder b = new Notification.Builder(c, "ring")
                .setSmallIcon(R.drawable.talk)
                .setContentTitle(who)
                .setContentText("打来语音通话")
                .setCategory(Notification.CATEGORY_CALL)
                .setContentIntent(look)
                .setFullScreenIntent(look, true)
                .setGroup("ring") // 四条以上系统会并组折起来，接听就点不到了
                .setTimeoutAfter(60000) // 响着时应用被系统关掉，没人来收，到点由系统收；平时网站约半分钟就停了
                .setOngoing(true);
        if (Build.VERSION.SDK_INT >= 31) {
            b.setStyle(Notification.CallStyle.forIncomingCall(new Person.Builder().setName(who).setImportant(true).build(), decline, answer));
        } else {
            b.addAction(new Notification.Action.Builder(null, "挂断", decline).build());
            b.addAction(new Notification.Action.Builder(null, "接听", answer).build());
        }
        Notification n = b.build();
        n.flags |= Notification.FLAG_INSISTENT; // 一直响到收起
        manager(c).notify(RING, n);
    }

    static void update(Context c, String version, Uri page) {
        manager(c).createNotificationChannel(new NotificationChannel("update", "新版本", NotificationManager.IMPORTANCE_LOW));
        manager(c).notify(UPDATE, new Notification.Builder(c, "update")
                .setSmallIcon(R.drawable.talk)
                .setContentTitle("有新版本 " + version)
                .setContentText("点这里打开下载页")
                .setContentIntent(PendingIntent.getActivity(c, UPDATE, new Intent(Intent.ACTION_VIEW, page), PendingIntent.FLAG_IMMUTABLE | PendingIntent.FLAG_UPDATE_CURRENT))
                .setAutoCancel(true)
                .build());
    }

    static void close(Context c, int id) {
        manager(c).cancel(id);
    }

    private static NotificationManager manager(Context c) {
        return c.getSystemService(NotificationManager.class);
    }

    /** 按了不用打开应用的按钮：告诉前台服务。 */
    private static PendingIntent service(Context c, String what) {
        return PendingIntent.getForegroundService(c, 0, new Intent(what, null, c, KeepAlive.class), PendingIntent.FLAG_IMMUTABLE);
    }

    private static PendingIntent activity(Context c, int code, Intent i) {
        return PendingIntent.getActivity(c, code, i.setClassName(c, ENTRY), PendingIntent.FLAG_IMMUTABLE | PendingIntent.FLAG_UPDATE_CURRENT);
    }
}
