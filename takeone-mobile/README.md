# TakeOne for Android

The TakeOne video editor (`../takeone`) packaged as a native Android app with [Capacitor](https://capacitorjs.com). The app runs the same HTML, CSS and JavaScript in the system WebView, so anything changed in `takeone/` ships to the app on the next sync.

- App id: `com.hemanthkumar.takeone`
- Android 8.0 (API 26) and newer
- Asks for camera and microphone the first time you open the camera or record a voiceover
- Projects and media stay on the phone (IndexedDB); nothing is uploaded
- Exported videos and stills open the share sheet: save to Photos or Files, or send to WhatsApp, Instagram, Drive…

## Get the APK without installing anything

Every push that changes `takeone/` or `takeone-mobile/` runs **TakeOne Android app** in GitHub Actions. Open the run on the Actions tab and download the `TakeOne-android` artifact (`TakeOne-debug.apk`). Copy it to the phone and open it; allow "Install unknown apps" when asked. You can also start a build by hand: Actions, TakeOne Android app, Run workflow.

## Build on your own computer

Needs Node.js 24 or newer and Android Studio (or the Android SDK and JDK 21).

```
cd takeone-mobile
npm install
npx cap sync android        # copy ../takeone into the Android project
npx cap open android        # then Run on a phone or emulator
```

From the command line: `cd android && ./gradlew assembleDebug`. The APK is in `android/app/build/outputs/apk/debug/`.

## Publishing to Google Play

In Android Studio: Build, Generate Signed App Bundle, then upload the `.aab` in Play Console.

## Icons and splash screen

Replace the PNGs in `assets/` (icon 1024×1024, splash 2732×2732) and run `npm run icons`.

## Needs an up-to-date Android System WebView

The app runs in Android System WebView. Frame-by-frame export, 4K and Reverse use WebCodecs, which needs WebView 94 or newer (any phone updated from the Play Store in recent years). On an older WebView, export falls back to real time and Reverse is unavailable. Auto captions download the speech model once (about 40 MB for Fast, 80 MB for Accurate), so the first run needs internet.
