package com.hemanthkumar.haaduhaadu;

import android.media.AudioManager;
import android.os.Bundle;
import android.os.SystemClock;
import android.webkit.RenderProcessGoneDetail;
import android.webkit.WebView;
import androidx.activity.EdgeToEdge;
import androidx.core.splashscreen.SplashScreen;
import com.getcapacitor.BridgeActivity;
import com.getcapacitor.WebViewListener;

public class MainActivity extends BridgeActivity {

    private static long lastRestart = -60_000;

    @Override
    protected void onCreate(Bundle savedInstanceState) {
        SplashScreen.installSplashScreen(this);
        registerPlugin(HaaduMediaPlugin.class);
        super.onCreate(savedInstanceState);
        EdgeToEdge.enable(this);
        // The volume keys change the music, also while nothing is playing.
        setVolumeControlStream(AudioManager.STREAM_MUSIC);
        // Android can stop the page's process when memory runs low, which would close the whole app.
        // Start the page again instead, unless it has only just been restarted.
        bridge.addWebViewListener(
            new WebViewListener() {
                @Override
                public boolean onRenderProcessGone(WebView webView, RenderProcessGoneDetail detail) {
                    long now = SystemClock.elapsedRealtime();
                    if (now - lastRestart < 20_000) return false;
                    lastRestart = now;
                    recreate();
                    return true;
                }
            }
        );
    }
}
