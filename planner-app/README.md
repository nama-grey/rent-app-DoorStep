# 2027 Planner — Android app

The "Nama's 2027 planner" artifact packaged as an installable Android app.
It works fully offline; everything you tick or type is stored on the phone.

## Install

1. Copy `dist/2027-planner.apk` to your phone (or download it there).
2. Open it. Android will ask you to allow installs from that app (Files, Chrome, WhatsApp…) — allow it.
3. Tap **Install**, then open **2027 Planner** from the home screen.

Needs Android 7.0 or newer. Play Protect may warn that it's from an unknown developer;
that's normal for an app that isn't on the Play Store.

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
