# Deadline — Android app

A planner and habit tracker (started from the "Nama's 2027 planner" artifact), packaged as an installable Android app.
It works fully offline; everything you tick or type is stored on the phone.

## Install

1. Copy `dist/deadline.apk` to your phone (or download it there).
2. Open it. Android will ask you to allow installs from that app (Files, Chrome, WhatsApp…) — allow it.
3. Tap **Install**, then open **Deadline** from the home screen.

Needs Android 7.0 or newer. Play Protect may warn that it's from an unknown developer;
that's normal for an app that isn't on the Play Store.

## What you can edit

Everything on the Today screen is editable from the app; tap **Edit** on a card or ✎ on an item.

- **Schedule**: repeating events (name, type, start/end, days). Add, change or delete from Today or My week.
- **Tasks**: one-off items for today, with an optional time.
- **Habits, workouts by day, sleep goal, water goal, the +/− counter, medal threshold**.
- **Goals**: add, tick, edit text and area, delete.
- **Me**: name, place, rhythm and free-time lists.
- **Deadlines**: a due date (and optional time) with a countdown. They show on Today, on the week calendar and on their own tab.
- **Reminders** (phone notifications): events (at the start or 5 min to 2 h before), timed tasks, habits (daily at a set time, skipped once ticked), water (every N hours), and deadlines (7/3/1 days before, on the day, at the due time). Turn them all on or off, and check status, in Me → Reminders.
- **Hide cards** you don't use: "Hide this card" in its editor, or Me → Today screen.

## How reminders work

The page works out every reminder for the next 14 days (deadlines: all of them) and passes the list to
`Reminders.java` through `window.Android.sync()`. It cancels the old alarms and sets one exact alarm
per reminder, up to 300. `BootReceiver` sets them again after a reboot or update. Repeating reminders
are worked out again each time the app opens, so open it at least once every two weeks.
Android 13+ asks for notification permission the first time a reminder is turned on.

## How it's built

| Path | What it is |
|---|---|
| `android/assets/index.html` | The planner page (same as the artifact, font bundled so it works offline) |
| `android/src/.../MainActivity.java` | Full-screen WebView host; Back button returns to the previous tab; reloads after midnight |
| `android/res/` | Icon, app name, light/dark window colours |
| `build-apk.sh` | Builds and signs the APK with the plain SDK tools (no Gradle) |
| `tools/make-icons.js` | Regenerates the launcher icons with Playwright |

To rebuild after changing the page:

```bash
ANDROID_SDK=/path/to/android-sdk ./build-apk.sh   # needs platforms;android-34 + build-tools;34.0.0
```

The script creates `planner-release.jks` the first time (git-ignored). Keep that file:
an update only installs over the old app if it's signed with the same key —
otherwise you have to uninstall first, which wipes the saved data.
