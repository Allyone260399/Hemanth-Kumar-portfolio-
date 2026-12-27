package com.hemanthkumar.haaduhaadu;

import android.app.Notification;
import android.app.NotificationChannel;
import android.app.NotificationManager;
import android.app.PendingIntent;
import android.app.Service;
import android.content.BroadcastReceiver;
import android.content.Context;
import android.content.Intent;
import android.content.IntentFilter;
import android.content.pm.ServiceInfo;
import android.graphics.Bitmap;
import android.graphics.drawable.Icon;
import android.media.AudioManager;
import android.media.MediaMetadata;
import android.media.session.MediaSession;
import android.media.session.PlaybackState;
import android.os.Build;
import android.os.Handler;
import android.os.IBinder;
import android.os.Looper;
import android.os.PowerManager;
import android.os.SystemClock;
import android.util.Log;
import androidx.annotation.Nullable;
import androidx.core.content.ContextCompat;

/**
 * Keeps Haadu Haadu playing with the screen off and shows the song on the lock screen with controls.
 * The sound itself comes from the page (haadu-haadu/js/engine.js). Everything here runs on the main thread.
 */
public class PlaybackService extends Service {

    public static final class Now {

        String title = "";
        String artist = "";
        String album = "";
        Bitmap art;
        boolean keepArt;
        boolean playing;
        long positionMs;
        long durationMs;
        float speed = 1f;
    }

    public interface Listener {
        void onAction(String name, double seconds);
    }

    private static final String TAG = "HaaduPlayback";
    private static final String CHANNEL = "playing";
    private static final int ID = 1;
    /** After this long on pause the controls go away and Android may free the memory. */
    private static final long PAUSED_FOR_MS = 10 * 60 * 1000;

    private static Listener listener;
    private static Now now = new Now();
    private static PlaybackService running;

    static void setListener(Listener l) {
        listener = l;
    }

    /** Shows this song. Nothing appears until something plays. */
    static void show(Context context, Now next) {
        if (next.keepArt) next.art = now.art;
        now = next;
        if (running != null) {
            running.refresh();
        } else if (next.playing) {
            try {
                ContextCompat.startForegroundService(context, new Intent(context, PlaybackService.class));
            } catch (IllegalStateException e) {
                // Android only lets this start while Haadu Haadu is on screen. The music still plays.
                Log.w(TAG, "Controls could not be shown", e);
            }
        }
    }

    static void hide() {
        if (running != null) running.close();
    }

    private static void send(String name, double seconds) {
        if (listener != null) listener.onAction(name, seconds);
    }

    private final Handler handler = new Handler(Looper.getMainLooper());
    private final Runnable tired = this::close;
    private MediaSession session;
    private PowerManager.WakeLock awake;
    private boolean listening;

    /** Headphones were unplugged or went out of range, so the music must not jump to the speaker. */
    private final BroadcastReceiver unplugged = new BroadcastReceiver() {
        @Override
        public void onReceive(Context context, Intent intent) {
            send("pause", 0);
        }
    };

    @Override
    public void onCreate() {
        super.onCreate();
        running = this;
        NotificationChannel channel = new NotificationChannel(CHANNEL, getString(R.string.playing_channel), NotificationManager.IMPORTANCE_LOW);
        channel.setShowBadge(false);
        getSystemService(NotificationManager.class).createNotificationChannel(channel);
        awake = getSystemService(PowerManager.class).newWakeLock(PowerManager.PARTIAL_WAKE_LOCK, "haadu:playing");
        awake.setReferenceCounted(false);
        session = new MediaSession(this, "Haadu Haadu");
        session.setCallback(
            new MediaSession.Callback() {
                @Override
                public void onPlay() {
                    send("play", 0);
                }

                @Override
                public void onPause() {
                    send("pause", 0);
                }

                @Override
                public void onStop() {
                    send("pause", 0);
                }

                @Override
                public void onSkipToNext() {
                    send("nexttrack", 0);
                }

                @Override
                public void onSkipToPrevious() {
                    send("previoustrack", 0);
                }

                @Override
                public void onSeekTo(long ms) {
                    send("seekto", ms / 1000d);
                }
            },
            handler
        );
        session.setActive(true);
    }

    @Override
    public int onStartCommand(Intent intent, int flags, int startId) {
        String action = intent == null ? null : intent.getAction();
        refresh();
        if (action != null) send(action, 0);
        return START_NOT_STICKY;
    }

    private void refresh() {
        MediaMetadata.Builder song = new MediaMetadata.Builder()
            .putString(MediaMetadata.METADATA_KEY_TITLE, now.title)
            .putString(MediaMetadata.METADATA_KEY_ARTIST, now.artist)
            .putString(MediaMetadata.METADATA_KEY_ALBUM, now.album)
            .putLong(MediaMetadata.METADATA_KEY_DURATION, now.durationMs > 0 ? now.durationMs : -1);
        if (now.art != null) song.putBitmap(MediaMetadata.METADATA_KEY_ALBUM_ART, now.art);
        session.setMetadata(song.build());
        session.setPlaybackState(
            new PlaybackState.Builder()
                .setActions(
                    PlaybackState.ACTION_PLAY |
                    PlaybackState.ACTION_PAUSE |
                    PlaybackState.ACTION_PLAY_PAUSE |
                    PlaybackState.ACTION_STOP |
                    PlaybackState.ACTION_SKIP_TO_NEXT |
                    PlaybackState.ACTION_SKIP_TO_PREVIOUS |
                    PlaybackState.ACTION_SEEK_TO
                )
                .setState(now.playing ? PlaybackState.STATE_PLAYING : PlaybackState.STATE_PAUSED, now.positionMs, now.playing ? now.speed : 0f, SystemClock.elapsedRealtime())
                .build()
        );
        Notification notification = notification();
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.Q) startForeground(ID, notification, ServiceInfo.FOREGROUND_SERVICE_TYPE_MEDIA_PLAYBACK);
        else startForeground(ID, notification);

        handler.removeCallbacks(tired);
        if (now.playing) {
            awake.acquire();
            if (!listening) {
                listening = true;
                ContextCompat.registerReceiver(this, unplugged, new IntentFilter(AudioManager.ACTION_AUDIO_BECOMING_NOISY), ContextCompat.RECEIVER_NOT_EXPORTED);
            }
        } else {
            handler.postDelayed(tired, PAUSED_FOR_MS);
            rest();
        }
    }

    private void rest() {
        if (awake.isHeld()) awake.release();
        if (listening) {
            listening = false;
            unregisterReceiver(unplugged);
        }
    }

    private Notification notification() {
        Intent open = new Intent(this, MainActivity.class).setFlags(Intent.FLAG_ACTIVITY_SINGLE_TOP);
        return new Notification.Builder(this, CHANNEL)
            .setSmallIcon(R.drawable.ic_note)
            .setLargeIcon(now.art)
            .setContentTitle(now.title)
            .setContentText(now.artist)
            .setContentIntent(PendingIntent.getActivity(this, 0, open, PendingIntent.FLAG_IMMUTABLE | PendingIntent.FLAG_UPDATE_CURRENT))
            .setCategory(Notification.CATEGORY_TRANSPORT)
            .setVisibility(Notification.VISIBILITY_PUBLIC)
            .setShowWhen(false)
            .setOngoing(now.playing)
            .addAction(button(R.drawable.ic_previous, R.string.previous, "previoustrack"))
            .addAction(now.playing ? button(R.drawable.ic_pause, R.string.pause, "pause") : button(R.drawable.ic_play, R.string.play, "play"))
            .addAction(button(R.drawable.ic_next, R.string.next, "nexttrack"))
            .setStyle(new Notification.MediaStyle().setMediaSession(session.getSessionToken()).setShowActionsInCompactView(0, 1, 2))
            .build();
    }

    private Notification.Action button(int icon, int label, String action) {
        Intent intent = new Intent(this, PlaybackService.class).setAction(action);
        PendingIntent press = PendingIntent.getForegroundService(this, 0, intent, PendingIntent.FLAG_IMMUTABLE | PendingIntent.FLAG_UPDATE_CURRENT);
        return new Notification.Action.Builder(Icon.createWithResource(this, icon), getString(label), press).build();
    }

    private void close() {
        handler.removeCallbacks(tired);
        if (running == this) running = null;
        stopForeground(STOP_FOREGROUND_REMOVE);
        stopSelf();
    }

    /** Haadu Haadu was swiped away from the recent apps. */
    @Override
    public void onTaskRemoved(Intent rootIntent) {
        close();
    }

    @Override
    public void onDestroy() {
        handler.removeCallbacks(tired);
        rest();
        session.release();
        if (running == this) running = null;
        super.onDestroy();
    }

    @Nullable
    @Override
    public IBinder onBind(Intent intent) {
        return null;
    }
}
