# Haadu Haadu for Android

The Haadu Haadu music player (`../haadu-haadu`) packaged as an Android app with [Capacitor](https://capacitorjs.com). The app runs the same HTML, CSS and JavaScript, so anything changed in `haadu-haadu/` ships to the app on the next sync.

- App id: `com.hemanthkumar.haaduhaadu`
- Android 8.0 (API 26) and newer, with an up-to-date Android System WebView (the Play Store updates it)
- All 14 songs are inside the app, so it works without a connection from the first start
- Music keeps playing with the screen off, with controls on the lock screen, in the notification and on headphones. Ten minutes after pausing, the controls go away
- Unplugging headphones pauses the music
- Back closes what is open, then goes back a page. From Home it leaves the app with the music still on
- Your own songs are added from the phone's file picker and copied into the app
- Asks for no permissions. Backup is off, so a Spotify sign-in never leaves the phone

## Get the APK without installing anything

Every push that changes `haadu-haadu/` or `haadu-haadu-mobile/` runs **Haadu Haadu Android app** in GitHub Actions. Open the run on the Actions tab and download the `Haadu-Haadu-<version>-android` artifact, which holds the APK. Copy it to the phone and open it; allow "Install unknown apps" when asked.

Builds are signed with a fixed test key (`android/app/debug.keystore`), so a new build installs over the old one and keeps your playlists. The key is public, so use your own private key for a Google Play release.

## Spotify in the app

Haadu Haadu shows your playlists and liked songs, and plays them through the Spotify app on the same phone. Spotify's player for web pages isn't made for an app's web view, so the sound comes from the Spotify app, which also shows its own lock-screen controls.

1. In [Spotify's developer dashboard](https://developer.spotify.com/dashboard), create an app, or open the one made for Haadu Haadu's website
2. Under Redirect URIs, add `haadu-haadu://callback`
3. In Haadu Haadu, open the Spotify tab, paste the app's Client ID and sign in

You need Spotify Premium and the Spotify app. The limits in [`../haadu-haadu/README.md`](../haadu-haadu/README.md#spotify) apply here too.

## Build on your own computer

Needs Node.js 24 or newer and Android Studio (or the Android SDK and JDK 21).

```
cd haadu-haadu-mobile
npm install
npx cap sync android        # copy ../haadu-haadu into the Android project
npx cap open android        # then Run on a phone or emulator
```

From the command line: `cd android && ./gradlew assembleDebug`. The APK is in `android/app/build/outputs/apk/debug/`.

`node test/phone.mjs path/to/app-debug.apk` installs the APK on a running emulator and uses it: screen off, lock-screen controls, Back, and no connection. GitHub Actions runs it on Android 16 and 17 for every build and keeps the pictures it takes.

For a new version, raise `versionCode` and `versionName` in `android/app/build.gradle`.

## How it fits together

| File | Job |
|---|---|
| `../haadu-haadu/js/android.js` | Passes the song, position and cover to Android, and handles Back and the status bar. Does nothing in a browser |
| `HaaduMediaPlugin.java` | The bridge between the page and the service |
| `PlaybackService.java` | Keeps playback alive and shows the lock-screen controls |
| `MainActivity.java` | The app's window. Starts the page again if Android stops it to free memory |
