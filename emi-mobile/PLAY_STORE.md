# Publishing EMI Tracker on Google Play

Everything the Play Console asks for is here, in the order it asks. Package name: `com.hemanthkumar.emitracker`.

## 1. Upload key (once)

Play needs every update signed with the same **upload key**. It is never stored in this repository. GitHub Actions gets it from four repository secrets:

| Secret | Value |
| --- | --- |
| `EMI_KEYSTORE_BASE64` | the keystore file, base64-encoded on one line |
| `EMI_KEYSTORE_PASSWORD` | the keystore password |
| `EMI_KEY_ALIAS` | `emi-upload` |
| `EMI_KEY_PASSWORD` | the key password |

Add them in **Settings → Secrets and variables → Actions → New repository secret**. Keep a private copy of the keystore file and its password somewhere safe, such as a private Google Drive folder. Use **Play App Signing**, which the Play Console turns on by default for new apps. Google then holds the real app-signing key, and if the upload key is ever lost, you can ask Google to reset it.

To make a new upload key yourself (needs a JDK):

```sh
keytool -genkeypair -keystore emi-tracker-upload.jks -storetype PKCS12 -alias emi-upload \
  -keyalg RSA -keysize 4096 -validity 10000 -dname "CN=EMI Tracker, C=IN"
base64 -w0 emi-tracker-upload.jks   # on macOS: base64 -i emi-tracker-upload.jks
```

## 2. Build the bundle

Once the secrets are saved, each push that changes `emi/` or `emi-mobile/` also runs the **Play Store bundle** job in the `EMI Tracker Android app` workflow. You can also start it from **Actions → EMI Tracker Android app → Run workflow**. Download the **EMI-Tracker-play-store** artifact. It contains:

- `EMI-Tracker.aab`: upload this to Google Play
- `EMI-Tracker-release.apk`: the same build, signed with the upload key, for testing on a phone

Each run gets a higher version code (the run number), which Play requires for every new upload. The debug APK from the other job is signed with a different key, so uninstall it before you install a Play Store build.

## 3. Privacy policy URL

The policy is `emi/privacy.html`, and the Android app also links to it from Preferences. Play needs it at a public web address. Merge this work into `main`, then turn on GitHub Pages: **Settings → Pages → Deploy from a branch → `main`, `/ (root)`**. The policy's address is then:

`https://allyone260399.github.io/Hemanth-Kumar-portfolio-/emi/privacy.html`

Open it in a browser to check it loads before you paste it into the Play Console.

## 4. Play Console steps

1. Create a developer account at play.google.com/console: a one-time US$25 fee, plus identity verification. Choose a **personal** account.
2. **Create app**: name `EMI Tracker`, language English (India) or English (US), type **App**, **Free**.
3. **Personal accounts only:** new personal accounts must run a **closed test** with at least 12 testers who stay opted in for 14 days before **Production** unlocks. Upload the `.aab` to a closed testing track first and invite friends by email.
4. Fill in **App content**:
   - **Privacy policy**: the URL above.
   - **Ads**: No, the app contains no ads.
   - **App access**: All functionality is available without special access (no sign-in).
   - **Content rating**: complete the questionnaire. Category **Utility, productivity, communication or other**, and answer No to everything. Expect a rating of Everyone / 3+.
   - **Target audience**: 18 and over.
   - **Data safety**: answer **No** to "Does your app collect or share any of the required user data types?". Nothing leaves the phone.
   - **Financial features**: EMI Tracker does not offer, arrange or facilitate loans. It is a personal record-keeping tool. Choose the option that says the app provides no financial features, or the closest "other" option, and describe it as "Personal EMI and loan tracker. Stores the user's own loan records on the device. Not a lender and does not offer or arrange loans."
   - **Government apps**: No. **News app**: No. **Health**: none.
5. **Store listing**: use the text and graphics below.
6. **Release**: upload `EMI-Tracker.aab` to the closed test track (then Production when it unlocks), add release notes, and send it for review. Review usually takes a few days.

## 5. Store listing

**App name** (30 characters max)
EMI Tracker

**Short description** (80 characters max)
Track every loan and EMI: what's due, what's left and when you'll be debt free.

**Full description**

EMI Tracker keeps all your loans and EMIs in one place, so you always know what is due, what is left and when you will be debt free.

• Every kind of loan: home, car, personal, education, gold, credit card, no-cost EMIs, and instant loans from apps
• 100+ Indian banks, NBFCs and loan apps to pick from
• EMI calculated for you, or enter your lender's figure
• Import all your loans from your credit report PDF or an Excel sheet: you check each one before it's added
• Manual EMIs for loans with uneven instalments: type each due date and amount
• Overview of monthly EMIs, this month's dues, total outstanding and your debt-free date
• Overdue and due-soon alerts, and a full repayment schedule with principal and interest for each EMI
• Prepayments: see the interest saved, with a shorter tenure or a lower EMI
• True yearly cost of a loan, including processing fees
• Monthly, yearly and financial-year statements as Excel or PDF, ready for tax time
• Add EMI reminders to your calendar, export schedules as CSV, and back up or restore your data
• Light and dark themes

Private by design: no sign-up, no ads, no tracking, and it never asks for your bank or loan-app login. Your loans stay on your phone and are never sent anywhere.

EMI Tracker is a personal record-keeping tool. It is not a lender and does not offer or arrange loans.

**Category**: Finance  **Tags**: loan tracker, EMI calculator, budgeting
**Contact email**: the email on your developer account

**Graphics** (in `store/`)

| File | Play Console field |
| --- | --- |
| `icon-512.png` | App icon (512 × 512) |
| `feature-graphic.png` | Feature graphic (1024 × 500) |
| `screenshot-1-overview.png` … `screenshot-6-calculator.png` | Phone screenshots (1080 × 1920) |

## 6. Updates

Push changes to `emi/`, wait for the workflow, download the new `.aab` and upload it as a new release. The run number gives it a higher version code automatically.
