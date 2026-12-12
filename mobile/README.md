# CutFlow for Android and iPhone

The CutFlow web app (`../cutflow`) packaged as native Android and iOS apps with [Capacitor](https://capacitorjs.com). The apps run the same HTML, CSS and JavaScript inside the system web view, so anything you change in `cutflow/` ships to both apps on the next sync.

- App id: `com.hemanthkumar.cutflow`
- Android 8.0 (API 26) and newer; iOS 16 and newer
- Data stays on the device, as in the browser: projects in localStorage, videos in IndexedDB
- Export CSV, the approval record and data export open the phone's share sheet (Save to Files, Drive, Mail…)

## Get the apps without installing anything

Every push that changes `cutflow/` or `mobile/` runs **CutFlow mobile apps** in GitHub Actions. Open the run on the repository's Actions tab and download its artifacts:

| Artifact | What it is | How to use it |
| --- | --- | --- |
| `CutFlow-android` | `CutFlow-debug.apk` | Copy it to an Android phone and open it (allow "Install unknown apps" when asked) |
| `CutFlow-ios` | `CutFlow-simulator.app.zip` | Unzip and drag `App.app` onto an iOS Simulator in Xcode |
| `CutFlow-ios` | `CutFlow-unsigned.ipa` | Not signed: to put it on a real iPhone, sign it with your Apple ID (Xcode, or a tool such as Sideloadly). See below for the simplest way |

You can also start a build by hand: Actions, CutFlow mobile apps, Run workflow.

## Install on an iPhone without a Mac

Open CutFlow in Safari, tap Share, then **Add to Home Screen**. It opens full screen with its own icon and works offline after the first visit. Android Chrome offers **Install app** the same way.

## Build on your own computer

Needs Node.js 24 or newer.

```
cd mobile
npm install
npx cap sync          # copy ../cutflow into both native projects
```

**Android** (Android Studio, any OS): `npx cap open android`, then Run on a phone or emulator. From the command line: `cd android && ./gradlew assembleDebug`, the APK is in `android/app/build/outputs/apk/debug/`.

**iPhone** (Mac with a current Xcode): `npx cap open ios`, choose your team under Signing & Capabilities for the App target, pick your iPhone and press Run. A free Apple ID installs it on your own phone for 7 days. A paid Apple Developer account is needed for TestFlight and the App Store.

## Publishing to the stores

- **Google Play**: in Android Studio, Build, Generate Signed App Bundle, then upload the `.aab` in Play Console
- **App Store**: in Xcode, Product, Archive, then Distribute App to App Store Connect

## Changing icons and splash screens

Replace the PNGs in `assets/` (icon 1024×1024, splash 2732×2732) and run `npm run icons`.
