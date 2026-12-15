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
        s.setAllowFileAccess(true);
        s.setTextZoom(100);
        web.setWebViewClient(new LocalOnlyClient());
        setContentView(web);
        applyBarIcons();
        night = isNight(getResources().getConfiguration());
        if (saved != null && web.restoreState(saved) != null) loadedDay = saved.getString("day", today());
        else load();
    }

    private static String today() {
        return new SimpleDateFormat("yyyy-MM-dd", Locale.US).format(new Date());
    }

    private void load() {
        loadedDay = today();
        web.loadUrl(START);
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
        if (loadedDay != null && !loadedDay.equals(today())) load();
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

    /** Keeps the planner's own pages in the app; any outside link opens in the phone's browser. */
    private static final class LocalOnlyClient extends WebViewClient {
        @Override
        public boolean shouldOverrideUrlLoading(WebView v, WebResourceRequest r) {
            Uri u = r.getUrl();
            if ("file".equals(u.getScheme())) return false;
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
