package zm.nama.planner;

import android.app.AlarmManager;
import android.app.Notification;
import android.app.NotificationChannel;
import android.app.NotificationManager;
import android.app.PendingIntent;
import android.content.Context;
import android.content.Intent;
import android.content.SharedPreferences;
import android.os.Build;

import org.json.JSONArray;
import org.json.JSONException;
import org.json.JSONObject;

/**
 * Schedules the reminders the page computes. The page sends the full list (absolute times) every time
 * something changes; we cancel the previous alarms, store the list, and arm one exact alarm per entry.
 * The stored list is re-armed after a reboot or app update (see BootReceiver).
 */
final class Reminders {
    static final String ACTION_FIRE = "zm.nama.planner.REMINDER";
    private static final String PREFS = "deadline";
    private static final String LEGACY = "reminders";
    private static final String USER = "r:";
    private static final String CHANNEL = "reminders";

    private Reminders() {}

    static SharedPreferences prefs(Context c) {
        return c.getSharedPreferences(PREFS, Context.MODE_PRIVATE);
    }

    /** Replaces one account's reminders. Each account on the phone keeps its own list. */
    static synchronized void syncUser(Context c, String uid, String json) {
        if (uid == null || !uid.matches("[a-z0-9]{1,40}")) return;
        try {
            new JSONArray(json); // reject anything malformed before touching existing alarms
        } catch (JSONException e) {
            return;
        }
        SharedPreferences p = prefs(c);
        // Lists from before accounts existed (one shared list) are cancelled and dropped.
        if (p.contains(LEGACY)) {
            cancelAll(c, p.getString(LEGACY, "[]"));
            p.edit().remove(LEGACY).apply();
        }
        cancelAll(c, p.getString(USER + uid, "[]"));
        if ("[]".equals(json)) p.edit().remove(USER + uid).apply();
        else p.edit().putString(USER + uid, json).apply();
        scheduleAll(c);
    }

    static synchronized void scheduleAll(Context c) {
        AlarmManager am = (AlarmManager) c.getSystemService(Context.ALARM_SERVICE);
        if (am == null) return;
        boolean exact = Build.VERSION.SDK_INT < 31 || am.canScheduleExactAlarms();
        long now = System.currentTimeMillis();
        SharedPreferences p = prefs(c);
        for (String k : p.getAll().keySet()) {
            if (!k.startsWith(USER) && !k.equals(LEGACY)) continue;
            JSONArray a = parse(p.getString(k, "[]"));
            for (int i = 0; i < a.length(); i++) {
                JSONObject o = a.optJSONObject(i);
                if (o == null) continue;
                long at = o.optLong("at");
                if (at <= now) continue;
                PendingIntent pi = fireIntent(c, o.optInt("id"), o);
                if (exact) am.setExactAndAllowWhileIdle(AlarmManager.RTC_WAKEUP, at, pi);
                else am.setAndAllowWhileIdle(AlarmManager.RTC_WAKEUP, at, pi);
            }
        }
    }

    private static void cancelAll(Context c, String json) {
        AlarmManager am = (AlarmManager) c.getSystemService(Context.ALARM_SERVICE);
        if (am == null) return;
        JSONArray a = parse(json);
        for (int i = 0; i < a.length(); i++) {
            JSONObject o = a.optJSONObject(i);
            if (o == null) continue;
            Intent in = new Intent(c, ReminderReceiver.class).setAction(ACTION_FIRE);
            PendingIntent pi = PendingIntent.getBroadcast(c, o.optInt("id"), in,
                    PendingIntent.FLAG_NO_CREATE | PendingIntent.FLAG_IMMUTABLE);
            if (pi != null) {
                am.cancel(pi);
                pi.cancel();
            }
        }
    }

    private static PendingIntent fireIntent(Context c, int id, JSONObject o) {
        Intent in = new Intent(c, ReminderReceiver.class).setAction(ACTION_FIRE)
                .putExtra("id", id)
                .putExtra("title", o.optString("title", "Deadline"))
                .putExtra("body", o.optString("body", ""))
                .putExtra("view", o.optString("view", "today"))
                .putExtra("at", o.optLong("at"))
                .putExtra("priv", o.optInt("priv") == 1);
        return PendingIntent.getBroadcast(c, id, in,
                PendingIntent.FLAG_UPDATE_CURRENT | PendingIntent.FLAG_IMMUTABLE);
    }

    private static JSONArray parse(String s) {
        try {
            return new JSONArray(s);
        } catch (JSONException e) {
            return new JSONArray();
        }
    }

    static void ensureChannel(Context c) {
        if (Build.VERSION.SDK_INT < 26) return;
        NotificationManager nm = (NotificationManager) c.getSystemService(Context.NOTIFICATION_SERVICE);
        if (nm == null || nm.getNotificationChannel(CHANNEL) != null) return;
        NotificationChannel ch = new NotificationChannel(CHANNEL, "Reminders", NotificationManager.IMPORTANCE_HIGH);
        ch.setDescription("Events, tasks, habits, water and deadlines");
        nm.createNotificationChannel(ch);
    }

    @SuppressWarnings("deprecation")
    static void show(Context c, int id, String title, String body, String view, long when) {
        show(c, id, title, body, view, when, false);
    }

    /** priv: the app lock is on, so the lock screen shows only a generic line, not the details. */
    @SuppressWarnings("deprecation")
    static void show(Context c, int id, String title, String body, String view, long when, boolean priv) {
        ensureChannel(c);
        NotificationManager nm = (NotificationManager) c.getSystemService(Context.NOTIFICATION_SERVICE);
        if (nm == null) return;
        Intent open = new Intent(c, MainActivity.class).putExtra("view", view)
                .addFlags(Intent.FLAG_ACTIVITY_NEW_TASK | Intent.FLAG_ACTIVITY_SINGLE_TOP);
        PendingIntent pi = PendingIntent.getActivity(c, id, open,
                PendingIntent.FLAG_UPDATE_CURRENT | PendingIntent.FLAG_IMMUTABLE);
        Notification.Builder b = Build.VERSION.SDK_INT >= 26
                ? new Notification.Builder(c, CHANNEL)
                : new Notification.Builder(c).setPriority(Notification.PRIORITY_HIGH).setDefaults(Notification.DEFAULT_ALL);
        b.setSmallIcon(R.drawable.ic_notif)
                .setContentTitle(title)
                .setContentText(body)
                .setStyle(new Notification.BigTextStyle().bigText(body))
                .setColor(0xFF2E3034)
                .setCategory(Notification.CATEGORY_REMINDER)
                .setAutoCancel(true)
                .setShowWhen(true)
                .setWhen(when > 0 ? when : System.currentTimeMillis())
                .setContentIntent(pi);
        if (priv) {
            Notification.Builder pub = Build.VERSION.SDK_INT >= 26
                    ? new Notification.Builder(c, CHANNEL) : new Notification.Builder(c);
            pub.setSmallIcon(R.drawable.ic_notif).setContentTitle("Deadline reminder")
                    .setContentText("Unlock to see it").setColor(0xFF2E3034);
            b.setVisibility(Notification.VISIBILITY_PRIVATE).setPublicVersion(pub.build());
        }
        nm.notify(id, b.build());
    }
}
