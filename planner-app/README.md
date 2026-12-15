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
- **App lock & Logins dashboard** (Me → Logins): a 4–6 digit PIN, optional fingerprint unlock and auto-lock timing. The dashboard shows previous login, logins and failed tries over 7 days, a 14-day chart and the recent activity list. Five wrong PINs lock the pad for 30 s, and the wait doubles after each further five.
- **Intro**: the red line comes in from the left, the D-line from the right, and they meet in the middle. Tap to skip. Turn it off in Me → Intro.
- **Hide cards** you don't use: "Hide this card" in its editor, or Me → Today screen.

## Accounts, sign-in and colours (v5)

- **Intro → sign in → dashboard.** The D intro plays, the logo slides up, and the sign-in screen rises in. After a PIN, password or fingerprint, the Today screen animates in.
- **Several people, one phone.** Anyone can tap *Create an account*. Each account has its own empty planner (stored under its own key), its own PIN or password, its own reminders and its own login history. Nobody sees anyone else's data.
- **Set-up for new people:** name → PIN or password → fingerprint (optional) → colours → what to track (deadlines, habits, mood, focus timer, water, sleep, workout, counter, weekly medals) → starter habits → water/sleep goals and one big goal.
- **Your existing data** moves into the first account, which becomes the *phone owner*. The owner can remove other accounts but can't open them.
- **Fingerprint** can be linked to one account only, because Android can't tell whose finger it is.
- **Colours:** each account picks Auto/Light/Dark and an accent (Graphite, Ocean, Forest, Violet, Ember, Rose), in sign-up or later in *Me → Colours*. The status bar follows.
- **New tracker cards:** Mood (5 faces plus a one-line note, shown on the week strip), Focus timer (15/25/50 min, with a notification when done), habit streaks, and a 4-week habit history on the Week tab.

## How reminders work

The page works out every reminder for the next 14 days (deadlines: all of them) and passes the list to
`Reminders.java` through `window.Android.sync()`. It cancels the old alarms and sets one exact alarm
per reminder, up to 300. `BootReceiver` sets them again after a reboot or update. Repeating reminders
are worked out again each time the app opens, so open it at least once every two weeks.
Android 13+ asks for notification permission the first time a reminder is turned on.

## Privacy & legal notes

- Accounts are local to the phone: no server and no internet permission. Data is kept separate per account but is **not encrypted**; the lock keeps people out of the app, not out of a rooted phone.

- All data stays on the phone. The app has no `INTERNET` permission, no accounts, no analytics and no ads.
- The PIN is stored as a salted, iterated SHA-256 hash, never in plain form. The lock doesn't encrypt the data itself.
- Fingerprint unlock uses Android's `BiometricPrompt`. The app only learns success or failure and never receives biometric data.
- The login history stores only times and outcomes. It takes no photos and records no location or identity.
- While the lock is on, notifications show only "Deadline reminder" on the lock screen.
- The Manrope font is bundled under the SIL Open Font License 1.1. Its licence is shipped as `assets/fonts/OFL.txt` and linked from Me → Privacy & legal.
- Before publishing on Google Play: fill in the Data safety form (no data collected or shared), add a privacy policy URL, declare `USE_EXACT_ALARM` (allowed for planner/calendar apps with reminders), and check that the name "Deadline" isn't someone else's trademark.

## Security (v6)

- **Permissions:** notifications, boot (to re-arm reminders), exact alarms, biometric. **No** internet, storage, contacts, camera, microphone or location permission.
- **WebView locked down:** file and content access are off, and file-URL cross-access is off; only `file:///android_asset/` pages load in-app; only `https` links leave the app (to the browser); everything else is blocked.
- **Content-Security-Policy** in the page: `connect-src 'none'`, no frames, objects, workers or form submissions.
- **No backups off the phone:** `allowBackup=false` plus `dataExtractionRules` excluding all data from Google cloud backup and device-to-device transfer. Trade-off: a new phone starts with an empty planner.
- **Exported components:** the launcher activity, plus `BootReceiver`, whose only action is to re-arm already-stored reminders. `ReminderReceiver` is not exported.
- **Known limits:** data is in Android's private app storage but not encrypted at rest. PIN hashes are salted and iterated SHA-256, but a 4–6 digit PIN can be brute-forced offline by someone who has already rooted the phone.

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
