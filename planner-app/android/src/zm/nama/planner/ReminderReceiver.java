package zm.nama.planner;

import android.content.BroadcastReceiver;
import android.content.Context;
import android.content.Intent;

/** Fired by AlarmManager when a reminder is due. Not exported: only our own alarms can reach it. */
public class ReminderReceiver extends BroadcastReceiver {
    @Override
    public void onReceive(Context c, Intent in) {
        if (!Reminders.ACTION_FIRE.equals(in.getAction())) return;
        Reminders.show(c, in.getIntExtra("id", 2), in.getStringExtra("title"), in.getStringExtra("body"),
                in.getStringExtra("view"), in.getLongExtra("at", 0), in.getBooleanExtra("priv", false));
    }
}
