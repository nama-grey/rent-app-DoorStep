package zm.nama.planner;

import android.content.DialogInterface;
import android.hardware.biometrics.BiometricManager;
import android.hardware.biometrics.BiometricPrompt;
import android.os.Build;
import android.os.CancellationSignal;

/**
 * Fingerprint unlock through Android's own BiometricPrompt. The app never receives biometric data:
 * Android only reports success, a failed match, or that the prompt was closed.
 */
final class Bio {
    private Bio() {}

    private static void reply(MainActivity a, String r) {
        a.js("window.onBio&&window.onBio('" + r + "')");
    }

    static final class Start implements Runnable {
        private final MainActivity a;
        Start(MainActivity a) { this.a = a; }

        @Override
        public void run() {
            if (Build.VERSION.SDK_INT < 29) { reply(a, "cancel"); return; }
            BiometricPrompt.Builder b = new BiometricPrompt.Builder(a)
                    .setTitle("Unlock Deadline")
                    .setSubtitle("Use your fingerprint")
                    .setNegativeButton("Use PIN", a.getMainExecutor(), new UsePin(a));
            if (Build.VERSION.SDK_INT >= 30) b.setAllowedAuthenticators(BiometricManager.Authenticators.BIOMETRIC_WEAK);
            try {
                b.build().authenticate(new CancellationSignal(), a.getMainExecutor(), new Result(a));
            } catch (RuntimeException e) {
                reply(a, "cancel");
            }
        }
    }

    static final class Result extends BiometricPrompt.AuthenticationCallback {
        private final MainActivity a;
        Result(MainActivity a) { this.a = a; }
        @Override public void onAuthenticationSucceeded(BiometricPrompt.AuthenticationResult r) { reply(a, "ok"); }
        @Override public void onAuthenticationFailed() { reply(a, "fail"); }
        @Override public void onAuthenticationError(int code, CharSequence msg) { reply(a, "cancel"); }
    }

    static final class UsePin implements DialogInterface.OnClickListener {
        private final MainActivity a;
        UsePin(MainActivity a) { this.a = a; }
        @Override public void onClick(DialogInterface d, int which) { reply(a, "cancel"); }
    }
}
