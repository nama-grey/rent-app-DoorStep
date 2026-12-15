package zm.nama.planner;

import android.app.Activity;
import android.content.Intent;
import android.content.res.Configuration;
import android.net.Uri;
import android.os.Build;
import android.os.Bundle;
import android.view.View;
import android.view.Window;
import android.webkit.WebResourceRequest;
import android.webkit.WebSettings;
import android.webkit.WebView;
import android.webkit.WebViewClient;

import java.text.SimpleDateFormat;
import java.util.Date;
import java.util.Locale;

/** Hosts the planner page (assets/index.html) full screen. Data lives in the WebView's localStorage. */
public class MainActivity extends Activity {
    private static final String START = "file:///android_asset/index.html";
    private static final int ASK_NOTIF = 7;
    private WebView web;
    private String loadedDay;
    private boolean night;

    private static boolean isNight(Configuration c) {
        return (c.uiMode & Configuration.UI_MODE_NIGHT_MASK) == Configuration.UI_MODE_NIGHT_YES;
    }

    @Override
    protected void onCreate(Bundle saved) {
        super.onCreate(saved);
        web = new WebView(this);
        web.setBackgroundColor(getColor(R.color.bg));
        WebSettings s = web.getSettings();
        s.setJavaScriptEnabled(true);
        s.setDomStorageEnabled(true);
        s.setDatabaseEnabled(true);
        // Least privilege: the page can read only its own bundled files (file:///android_asset/ works
        // without file access). No phone storage, no other apps' content, no location.
        s.setAllowFileAccess(false);
        s.setAllowContentAccess(false);
        s.setAllowFileAccessFromFileURLs(false);
        s.setAllowUniversalAccessFromFileURLs(false);
        s.setGeolocationEnabled(false);
        s.setSaveFormData(false);
        s.setTextZoom(100);
        web.setWebViewClient(new LocalOnlyClient());
        web.addJavascriptInterface(new AppBridge(this), "Android");
        Reminders.ensureChannel(this);
        setContentView(web);
        applyBarIcons();
        night = isNight(getResources().getConfiguration());
        if (saved != null && web.restoreState(saved) != null) loadedDay = saved.getString("day", today());
        else load(viewFrom(getIntent()));
    }

    private static String today() {
        return new SimpleDateFormat("yyyy-MM-dd", Locale.US).format(new Date());
    }

    private void load(String view) {
        loadedDay = today();
        web.loadUrl(view == null ? START : START + "#" + view);
    }

    /** A tapped notification says which tab to open; accept only known tabs. */
    private static String viewFrom(Intent in) {
        String v = in == null ? null : in.getStringExtra("view");
        if (v == null) return null;
        switch (v) {
            case "today": case "week": case "deadlines": case "goals": case "notes": case "me": return v;
            default: return null;
        }
    }

    @Override
    protected void onNewIntent(Intent in) {
        super.onNewIntent(in);
        String v = viewFrom(in);
        if (v != null) web.evaluateJavascript("location.hash='" + v + "'", null);
    }

    /** Runs the Android 13+ notification permission prompt on the UI thread. */
    static final class AskPermission implements Runnable {
        private final MainActivity a;
        AskPermission(MainActivity a) { this.a = a; }
        @Override
        public void run() {
            if (Build.VERSION.SDK_INT >= 33) {
                Reminders.prefs(a).edit().putBoolean("asked", true).apply();
                a.requestPermissions(new String[]{AppBridge.NOTIF}, ASK_NOTIF);
            } else {
                a.notifyPermissionChanged();
            }
        }
    }

    void js(String code) {
        web.evaluateJavascript(code, null);
    }

    void notifyPermissionChanged() {
        web.evaluateJavascript("window.onNotifPermission&&window.onNotifPermission()", null);
    }

    @Override
    public void onRequestPermissionsResult(int code, String[] perms, int[] results) {
        super.onRequestPermissionsResult(code, perms, results);
        if (code == ASK_NOTIF) notifyPermissionChanged();
    }

    /** Set by the page when an account picks its own light/dark mode and colours. */
    static final class Bars implements Runnable {
        private final MainActivity a;
        private final boolean dark;
        private final int color;

        Bars(MainActivity a, boolean dark, int color) {
            this.a = a;
            this.dark = dark;
            this.color = color;
        }

        @Override
        public void run() {
            a.setBars(dark, color);
        }
    }

    void setBars(boolean dark, int color) {
        Window w = getWindow();
        w.setStatusBarColor(color);
        w.setNavigationBarColor(color);
        web.setBackgroundColor(color);
        int f = 0;
        if (!dark) {
            f |= View.SYSTEM_UI_FLAG_LIGHT_STATUS_BAR;
            if (Build.VERSION.SDK_INT >= 26) f |= View.SYSTEM_UI_FLAG_LIGHT_NAVIGATION_BAR;
        }
        w.getDecorView().setSystemUiVisibility(f);
    }

    /** Dark status/nav bar icons on the light theme, light icons on the dark theme. */
    private void applyBarIcons() {
        boolean night = isNight(getResources().getConfiguration());
        Window w = getWindow();
        w.setStatusBarColor(getColor(R.color.bg));
        w.setNavigationBarColor(getColor(R.color.bg));
        int f = 0;
        if (!night) {
            f |= View.SYSTEM_UI_FLAG_LIGHT_STATUS_BAR;
            if (Build.VERSION.SDK_INT >= 26) f |= View.SYSTEM_UI_FLAG_LIGHT_NAVIGATION_BAR;
        }
        w.getDecorView().setSystemUiVisibility(f);
    }

    @Override
    public void onConfigurationChanged(Configuration c) {
        super.onConfigurationChanged(c);
        // Theme flipped (light <-> dark): recreate so the window colours follow.
        if (isNight(c) != night) recreate();
    }

    @Override
    protected void onResume() {
        super.onResume();
        web.onResume();
        // The page works out "today" when it loads; reload if the app was left open past midnight.
        if (loadedDay != null && !loadedDay.equals(today())) load(null);
        else notifyPermissionChanged(); // back from settings: refresh the reminders status
    }

    @Override
    protected void onPause() {
        web.onPause();
        super.onPause();
    }

    @Override
    protected void onSaveInstanceState(Bundle out) {
        super.onSaveInstanceState(out);
        web.saveState(out);
        out.putString("day", loadedDay);
    }

    @Override
    @SuppressWarnings("deprecation")
    public void onBackPressed() {
        if (web.canGoBack()) web.goBack(); // tabs use #hash navigation, so Back returns to the last tab
        else super.onBackPressed();
    }

    /** Keeps the planner's own pages in the app; https links open in the phone's browser; anything else is blocked. */
    private static final class LocalOnlyClient extends WebViewClient {
        @Override
        public boolean shouldOverrideUrlLoading(WebView v, WebResourceRequest r) {
            Uri u = r.getUrl();
            String url = u.toString();
            if (url.startsWith("file:///android_asset/") && !url.contains("..")) return false; // our own pages
            if (!"https".equals(u.getScheme())) return true; // block everything else (other files, intents, etc.)
            try {
                v.getContext().startActivity(new Intent(Intent.ACTION_VIEW, u));
            } catch (Exception ignored) {
                // no app can open it
            }
            return true;
        }
    }

    @Override
    protected void onDestroy() {
        web.destroy();
        super.onDestroy();
    }
}
