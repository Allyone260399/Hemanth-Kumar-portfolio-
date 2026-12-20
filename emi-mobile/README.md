# EMI Tracker for Android

A [Capacitor](https://capacitorjs.com) wrapper that packages the web app in `../emi` as an Android app (`com.hemanthkumar.emitracker`). There is no separate code: the app shows the same `emi/index.html`, with three differences when it runs inside the app:

- downloads (statements, CSV, `.ics`, backups) are written to the app's cache and handed to the Android share sheet;
- the phone's Back button closes an open dialog, then steps back to Loans and Overview, then leaves the app;
- the offline service worker is skipped, because the app already carries every file.

## Get the APK

GitHub Actions builds it (`.github/workflows/emi-android.yml`). Download the **EMI-Tracker-android** artifact from the latest run in the Actions tab, unzip it and install `EMI-Tracker.apk` on the phone.

## Build it yourself

Needs Node 24, JDK 21 and the Android SDK (Android Studio installs it).

```sh
cd emi-mobile
npm ci
npx cap sync android          # copies ../emi into the Android project
cd android && ./gradlew assembleDebug
# APK: android/app/build/outputs/apk/debug/app-debug.apk
```

Or run `npx cap open android` to open the project in Android Studio and run it on a phone or emulator.

After changing anything in `../emi`, run `npx cap sync android` again. To redraw the icon and splash screens from `assets/`, run `npm run icons`.

## Signing

`android/app/emi-debug.keystore` signs every build with the same debug key (password `android`), so a newer APK installs over the old one and keeps the data. It is fine for installing on your own phones.

Play Store builds are signed with a private upload key that lives only in the repository's Actions secrets. The workflow's **Play Store bundle** job builds the signed `.aab` once those secrets exist. [PLAY_STORE.md](PLAY_STORE.md) covers the key, the privacy policy, the Play Console forms and the store listing text, and `store/` holds the icon, feature graphic and screenshots.
