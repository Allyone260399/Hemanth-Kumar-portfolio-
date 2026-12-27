package com.hemanthkumar.haaduhaadu;

import android.graphics.Bitmap;
import android.graphics.BitmapFactory;
import android.util.Base64;
import com.getcapacitor.JSObject;
import com.getcapacitor.Plugin;
import com.getcapacitor.PluginCall;
import com.getcapacitor.PluginMethod;
import com.getcapacitor.annotation.CapacitorPlugin;

/**
 * Connects haadu-haadu/js/android.js to PlaybackService: the page says what is playing, and the lock screen,
 * notification and headphones send their buttons back as "action" events.
 */
@CapacitorPlugin(name = "HaaduMedia")
public class HaaduMediaPlugin extends Plugin implements PlaybackService.Listener {

    @Override
    public void load() {
        PlaybackService.setListener(this);
    }

    @PluginMethod
    public void update(PluginCall call) {
        PlaybackService.Now now = new PlaybackService.Now();
        now.title = call.getString("title", "");
        now.artist = call.getString("artist", "");
        now.album = call.getString("album", "");
        now.playing = Boolean.TRUE.equals(call.getBoolean("playing", false));
        now.positionMs = (long) (call.getDouble("position", 0d) * 1000);
        now.durationMs = (long) (call.getDouble("duration", 0d) * 1000);
        now.speed = call.getFloat("speed", 1f);
        // The cover is only sent when it changes: absent keeps the one on show, empty removes it.
        String art = call.getString("art");
        now.keepArt = art == null;
        now.art = art == null || art.isEmpty() ? null : decode(art);
        getActivity().runOnUiThread(() -> PlaybackService.show(getContext(), now));
        call.resolve();
    }

    @PluginMethod
    public void clear(PluginCall call) {
        getActivity().runOnUiThread(PlaybackService::hide);
        call.resolve();
    }

    @Override
    public void onAction(String name, double seconds) {
        JSObject event = new JSObject();
        event.put("name", name);
        event.put("at", seconds);
        notifyListeners("action", event);
    }

    /** The page is going away, and the music with it. */
    @Override
    protected void handleOnDestroy() {
        PlaybackService.setListener(null);
        PlaybackService.hide();
    }

    private static Bitmap decode(String base64) {
        try {
            byte[] data = Base64.decode(base64, Base64.DEFAULT);
            return BitmapFactory.decodeByteArray(data, 0, data.length);
        } catch (IllegalArgumentException e) {
            return null;
        }
    }
}
