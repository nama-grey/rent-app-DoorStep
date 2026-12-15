package zm.nama.planner;

import android.app.AlarmManager;
import android.app.NotificationManager;
import android.content.Context;
import android.content.Intent;
import android.content.pm.PackageManager;
import android.net.Uri;
import android.os.Build;
import android.provider.Settings;
import android.webkit.JavascriptInterface;

/** Exposed to the page as window.Android. Only our bundled page is ever loaded in the WebView. */
final class AppBridge {
    static final String NOTIF = "android.permission.POST_NOTIFICATIONS";
    private final MainActivity act;

    AppBridge(MainActivity act) {
        this.act = act;
    }

    @JavascriptInterface
    public void sync(String json) {
        Reminders.sync(act.getApplicationContext(), json);
    }

    /** "granted", "ask" (can show the system prompt) or "blocked" (user must use settings). */
    @JavascriptInterface
    public String permission() {
        NotificationManager nm = (NotificationManager) act.getSystemService(Context.NOTIFICATION_SERVICE);
        if (Build.VERSION.SDK_INT >= 33 && act.checkSelfPermission(NOTIF) != PackageManager.PERMISSION_GRANTED) {
            boolean asked = Reminders.prefs(act).getBoolean("asked", false);
            return !asked || act.shouldShowRequestPermissionRationale(NOTIF) ? "ask" : "blocked";
        }
        return nm != null && nm.areNotificationsEnabled() ? "granted" : "blocked";
    }

    @JavascriptInterface
    public void requestPermission() {
        act.runOnUiThread(new MainActivity.AskPermission(act));
    }

    @JavascriptInterface
    public boolean exact() {
        if (Build.VERSION.SDK_INT < 31) return true;
        AlarmManager am = (AlarmManager) act.getSystemService(Context.ALARM_SERVICE);
        return am != null && am.canScheduleExactAlarms();
    }

    @JavascriptInterface
    public void test() {
        Reminders.show(act, 1, "Deadline", "Reminders are working. You'll get them like this.", "me", 0);
    }

    @JavascriptInterface
    public void openSettings() {
        Intent i;
        if (Build.VERSION.SDK_INT >= 26) {
            i = new Intent(Settings.ACTION_APP_NOTIFICATION_SETTINGS).putExtra(Settings.EXTRA_APP_PACKAGE, act.getPackageName());
        } else {
            i = new Intent(Settings.ACTION_APPLICATION_DETAILS_SETTINGS, Uri.parse("package:" + act.getPackageName()));
        }
        start(i);
    }

    @JavascriptInterface
    public void openBattery() {
        if (!start(new Intent(Settings.ACTION_IGNORE_BATTERY_OPTIMIZATION_SETTINGS))) {
            start(new Intent(Settings.ACTION_APPLICATION_DETAILS_SETTINGS, Uri.parse("package:" + act.getPackageName())));
        }
    }

    private boolean start(Intent i) {
        try {
            act.startActivity(i);
            return true;
        } catch (Exception e) {
            return false;
        }
    }
}
