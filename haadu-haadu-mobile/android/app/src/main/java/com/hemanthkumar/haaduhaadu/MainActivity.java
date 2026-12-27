package com.hemanthkumar.haaduhaadu;

import android.media.AudioManager;
import android.os.Bundle;
import androidx.activity.EdgeToEdge;
import androidx.core.splashscreen.SplashScreen;
import com.getcapacitor.BridgeActivity;

public class MainActivity extends BridgeActivity {

    @Override
    protected void onCreate(Bundle savedInstanceState) {
        SplashScreen.installSplashScreen(this);
        registerPlugin(HaaduMediaPlugin.class);
        super.onCreate(savedInstanceState);
        EdgeToEdge.enable(this);
        // The volume keys change the music, also while nothing is playing.
        setVolumeControlStream(AudioManager.STREAM_MUSIC);
    }
}
