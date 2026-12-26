# Greycard for Android and iPhone

The Greycard photo editor (`../greycard`) packaged as native Android and iOS apps with [Capacitor](https://capacitorjs.com). The apps run the same HTML, CSS and JavaScript inside the system web view, so anything you change in `greycard/` ships to both apps on the next sync.

- App id: `com.hemanthkumar.greycard`
- Android 8.0 (API 26) and newer; iOS 16 and newer. Needs WebGL 2, so keep Android System WebView up to date
- Photos and edits stay on the phone (IndexedDB); nothing is uploaded
- Saved photos go to Pictures/Greycard on Android and to Photos on iPhone. The iPhone app asks only to add photos, never to read the library. Android 10 and newer need no permission; Android 8 and 9 ask for storage access once
- Photos over 16.7 megapixels are edited at 16.7, the largest picture an iPhone web view can draw
- Android cannot open HEIC photos here; set the camera to save JPEG if yours uses HEIC

- Subject selection (Areas, Layers) runs on the phone with MediaPipe. Its files are in `greycard/vendor/mediapipe` and `greycard/models` and add about 17 MB before compression; in a browser they download the first time the tool is used
- Colour is worked out at 8 bits per channel, and camera RAW files are not supported

Android test builds are signed with the public test key in `android/app/debug.keystore`, so a new build installs over the old one and keeps your edits. Use your own private key for a Google Play release.

## Get the apps without installing anything

Every push that changes `greycard/` or `greycard-mobile/` runs **Greycard mobile apps** in GitHub Actions. Open the run on the repository's Actions tab and download its artifacts:

| Artifact | What it is | How to use it |
| --- | --- | --- |
| `Greycard-android` | `Greycard-debug.apk` | Copy it to an Android phone and open it (allow "Install unknown apps" when asked) |
| `Greycard-ios` | `Greycard-simulator.app.zip` | Unzip and drag `App.app` onto an iOS Simulator in Xcode |
| `Greycard-ios` | `Greycard-unsigned.ipa` | Not signed: to put it on a real iPhone, sign it with your Apple ID (Xcode, or a tool such as Sideloadly). See below for the simplest way |

You can also start a build by hand: Actions, Greycard mobile apps, Run workflow.

## Install on an iPhone without a Mac

Open Greycard in Safari, tap Share, then **Add to Home Screen**. It opens full screen with its own icon and works offline after the first visit. Android Chrome offers **Install app** the same way.

## Build on your own computer

Needs Node.js 24 or newer.

```
cd greycard-mobile
npm install
npx cap sync          # copy ../greycard into both native projects
```

**Android** (Android Studio, any OS): `npx cap open android`, then Run on a phone or emulator. From the command line: `cd android && ./gradlew assembleDebug`, the APK is in `android/app/build/outputs/apk/debug/`.

**iPhone** (Mac with a current Xcode): `npx cap open ios`, choose your team under Signing & Capabilities for the App target, pick your iPhone and press Run. A free Apple ID installs it on your own phone for 7 days. A paid Apple Developer account is needed for TestFlight and the App Store.

## Publishing to the stores

- **Google Play**: in Android Studio, Build, Generate Signed App Bundle, then upload the `.aab` in Play Console
- **App Store**: in Xcode, Product, Archive, then Distribute App to App Store Connect

## Changing icons and splash screens

Replace the PNGs in `assets/` (icon 1024×1024, splash 2732×2732) and run `npm run icons`.
