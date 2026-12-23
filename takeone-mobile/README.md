# TakeOne for Android

The TakeOne video editor (`../takeone`) packaged as a native Android app with [Capacitor](https://capacitorjs.com). The app runs the same HTML, CSS and JavaScript in the system WebView, so anything changed in `takeone/` ships to the app on the next sync.

- App id: `com.hemanthkumar.takeone`
- Android 8.0 (API 26) and newer
- Asks for camera and microphone the first time you open the camera or record a voiceover
- Projects and media stay on the phone (IndexedDB); nothing is uploaded
- Exported videos are saved straight to the gallery (Movies/TakeOne) and can be opened from the export screen. Photos go to Pictures/TakeOne, music downloads to Music/TakeOne, backups and subtitles to Download/TakeOne. Android 10 and newer need no permission for this; Android 8 and 9 ask for storage access once.
- The share buttons send the video to WhatsApp, Instagram, YouTube, Drive and other apps

## What's in the app

Every feature is free: no account, no watermark, no paid tier.

- **Editing:** multi-track timeline (V1, V2, T1, A1) with show, mute and lock per track; trim, split, reorder, speed and ramps, reverse, freeze frame, masks, green screen, colour (curves, wheels, HSL, LUTs), looks and effects. Hold the compare button in a panel to see the clip without that change.
- **AI background remover** for photos and videos: remove, blur, colour or picture behind the subject, with People, Objects & pets and HD people models. Photos can be saved as a transparent PNG cut-out. Runs on the phone with MediaPipe.
- **AI noise remover** for voice: removes wind, traffic, hum, fans and crowd noise (GTCRN or RNNoise). It plays live and is applied in the export.
- **AI effects:** portrait blur, colour pop, spotlight, outline glow, shadow clone, cartoon, sketch, comic, neon edges, pixel art, thermal, night vision, VHS, old film, halftone, mirror and kaleidoscope.
- **AI transitions:** one tap picks a transition for every cut from how different the shots are, how fast they move and where the music beats fall. Also 15 transitions to pick by hand.
- **AI template picker:** choose your clips, optionally describe the video, and it ranks the 12 templates and adds matching music.
- **Titles:** 29 bundled fonts and 14 styles (neon, 3D, chrome, gold, gradient, retro, glitch, hollow, sticker, long shadow, comic, fire, highlight), 9 entrance animations.
- **Keyframes:** position, scale, rotation and opacity, with smooth, linear or hold easing. Drag a ◆ on the strip to move a keyframe in time, nudge it one frame, or snap it to the playhead.
- **Music and sound effects:** 8 built-in music loops and 18 sound effects work offline. The online library searches Openverse for Creative Commons music and sound effects. Every track can be previewed, downloaded to the phone or added to the edit. Credit lines are kept and shown at export, ready to paste. Commercial chart songs are not included because they cannot legally be given away in an app.
- **Export:** up to 4K, 24/30/60 fps, frame-accurate MP4, then share to any app.

The AI models are bundled in the app and work offline, except the HD people model (16 MB) and the caption speech model, which download once on first use.

## Get the APK without installing anything

Every push that changes `takeone/` or `takeone-mobile/` runs **TakeOne Android app** in GitHub Actions. Open the run on the Actions tab and download the `TakeOne-<version>-android` artifact, which holds `TakeOne-<version>.apk` (for example `TakeOne-3.1.apk`). Copy it to the phone and open it; allow "Install unknown apps" when asked. You can also start a build by hand: Actions, TakeOne Android app, Run workflow.

Settings (the gear on the home screen) shows which version is installed.

From version 3.1, test builds are signed with a fixed key (`android/app/debug.keystore`), so a new build installs over the old one as an update and keeps your projects. Builds made before 3.1 were each signed with a different key: remove those first (back up any projects you want to keep), otherwise Android says "App not installed" and keeps the old version. The test key is public, so use your own private key for a Google Play release.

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
