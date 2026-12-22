# Hemanth Kumar D | UX/UI Design Portfolio

Portfolio site of Hemanth Kumar D, a UX and UI designer based in Bengaluru, India.

**Live site:** [https://github.com/Allyone260399/Hemanth-Kumar-portfolio-.git]

## About

I turn scattered feedback into clear, frame-accurate review flows. Before moving into design I worked as a videographer and editor in news and entertainment studios, which shapes how I think about collaboration and review tools.

## Case studies

### CutFlow: collaborative video review
A video review tool where every comment is pinned to an exact frame and version.
- Solo project, Aug to Dec 2026: research, UX, UI and prototypes
- Survey of 24 video editors and creators, plus 6 interviews
- 38 screens, desktop and mobile prototypes
- Usability test planned, not yet run

[CutFlow in Figma](https://www.figma.com/design/cqUiabB5Op3H8QDhHswOFk/cutflow-desing)

#### CutFlow web app (`cutflow/`)
A working build of the design. Open `cutflow/index.html` through a local server (see below) and create an account; a sample project can be added when you sign up.

- **Accounts**: unique usernames with passwords (stored as salted PBKDF2 hashes, never as plain text). Each browser tab can be signed in as a different person, and people invited to a project choose their own password at first sign-in. Settings has password change; project owners can reset a member's password
- **My tasks**: every comment assigned to you across projects, with to do, done and assigned-by-me lists
- **Projects**: status, open comments, reviewers and due dates, with filters and search
- **Review**: frame-accurate player (step frame by frame, jump to a timecode), comments pinned to a frame and version, drawings on the frame (arrow, box, ellipse, pen), priorities, assignees, @mentions, replies, resolve and reopen
- **Upload**: add a new version from a video file and mark which open comments it fixes
- **Edit checklist**: every requested change in one list, filter by version, assignee or priority, export to CSV
- **Versions**: version history and synced side-by-side compare
- **Approvals**: approve or request changes section by section, sign off a version, download an approval record
- **Team and review links**: roles (Owner, Editor, Reviewer, Viewer), guest review links with comment and approve permissions and expiry
- **Notifications** and **Settings** (profile, playback, export, import, erase)
- Keyboard: Space play, ←/→ one frame, Shift+←/→ one second, [ ] previous or next comment, C comment, A draw, ? all shortcuts

Everything is stored in the browser: project data in localStorage, uploaded videos in IndexedDB. There is no server, so accounts, projects and review links exist only in the browser that created them. Because the data sits in the browser, passwords keep people out of each other's accounts in the app but do not protect against someone who can open the browser's developer tools. Use "Switch account" in the account menu, or another tab, to work as a different person. Videos must be in a format the browser can play (MP4 H.264 or WebM). Browsers cannot read a file's frame rate, so you choose it on upload.

#### CutFlow on Android and iPhone (`mobile/`)
CutFlow also ships as native Android and iPhone apps built with Capacitor from the same `cutflow/` code. GitHub Actions builds an Android APK and an iPhone app on every change; download them from the **CutFlow mobile apps** run on the Actions tab. In a phone browser, CutFlow can also be added to the home screen and works offline. See [`mobile/README.md`](mobile/README.md) for installing, building and publishing.

### SkillzBridge: student and employer marketplace
A two-sided marketplace connecting college students with local employers in Pune for gigs and internships.
- UX and UI for both sides, desktop and mobile
- Ember design system
- 50 screens, with clickable prototypes
- Usability test planned, not yet run

[SkillzBridge in Figma](https://www.figma.com/design/3LVY1Xf2KYK8EpIQqpmlge/skill-bridge)

## EMI Tracker (`emi/`)

A personal loan and EMI tracker. Open `emi/index.html` through a local server (see below), add your loans, or try it with sample loans.

- **Overview**: total monthly EMIs, what is left to pay this month, total outstanding, debt-free date, overdue alerts, the next 30 days of EMIs, and a 24-month chart of EMI outflow that shows when each loan ends
- **EMI-to-income share**: add your take-home pay in Settings to see what share goes to EMIs
- **Loans**: home, car, personal, education, gold, credit card, no-cost EMIs and instant loan apps. Enter the amount, rate, tenure and first EMI date; the EMI is calculated, or you can enter your lender's figure
- **Loan detail**: progress, interest paid and still to come, an outstanding-balance chart, and the full repayment schedule with principal and interest for each EMI. Mark EMIs paid one at a time or all up to today
- **Indian lenders**: a built-in list of about 110 banks, small finance banks, NBFCs, housing finance companies, gold loan lenders, and loan and pay-later apps (mPokket, True Balance, KreditBee, MoneyView, Navi, Fibe and more). The lender field suggests names as you type, and Browse lenders starts a loan from any of them. Names only; no rates, which vary by borrower
- **Manual EMIs**: for loans whose instalments are uneven, such as quick loans from mPokket and other apps, type each EMI's due date and amount (or fill several monthly at once and adjust). Add the amount borrowed and what was deducted upfront to see interest and the true yearly cost
- **True cost**: enter the processing fee deducted upfront and the app shows the loan's real yearly cost, which for app loans is often far above the quoted rate
- **Prepayments**: record part-payments and choose a shorter tenure or a lower EMI; the app shows the interest saved and the new end date
- **Payments**: a month-by-month list of every EMI, paid and unpaid
- **Calculator**: EMI calculator, plus a one-off or yearly prepayment comparison for any of your loans
- **Statements**: download a statement for a month, a calendar year or a financial year (April to March), for all loans or one, as an Excel file (Summary, Loans, EMIs and Prepayments sheets) or a PDF. It lists every EMI in the period with principal, interest and paid status, and the outstanding balance at the start and end. The Excel and PDF writers (SheetJS and jsPDF, in `emi/vendor/`) load only when a statement is downloaded
- **Import loans**: read every loan from your credit report PDF (CIBIL, Experian, CRIF High Mark or Equifax, password-locked or not) or from an Excel/CSV file (a template is included). Where the report leaves out the interest rate or tenure, they are worked out from the EMI and the outstanding balance. You review and edit each loan before it is added; closed accounts, credit cards and loans already tracked start unticked. Files are read on the device with pdf.js and SheetJS and are never uploaded. There is deliberately no "log in to your lender" option: lenders offer no such access, and handing over passwords would put accounts at risk
- **Reminders and exports**: download an `.ics` file to add EMI reminders to your calendar, export a schedule as CSV, and back up or restore all data as JSON

Opened as a plain web page, everything is stored in this browser (localStorage) and nothing is sent anywhere; it works offline and can be added to a phone's home screen. Opened as a Claude artifact, loans also sync privately to your Claude account, so they show on every device.

### EMI Tracker on Android (`emi-mobile/`)

The same app, packaged as an Android app with [Capacitor](https://capacitorjs.com). GitHub Actions builds the APK on every push that changes `emi/` or `emi-mobile/` (workflow `EMI Tracker Android app`). To install it:

1. Open the repository's **Actions** tab, pick the latest **EMI Tracker Android app** run and download **EMI-Tracker-android** (a zip holding `EMI-Tracker.apk`).
2. Copy `EMI-Tracker.apk` to the phone and open it. Allow **Install unknown apps** for your file manager or browser when Android asks.

Loans stay on the phone. Statements, CSV schedules, calendar files and backups open the Android share sheet, so you can save them to Files or Drive or send them on WhatsApp or by mail. Every build is signed with the same key and numbered higher, so a new APK installs over the old one and keeps your loans. Data in the app is separate from the browser version: use **Export backup** in one and **Import backup** in the other to move it. See `emi-mobile/README.md` to build it yourself, and `emi-mobile/PLAY_STORE.md` to publish it on Google Play (signed bundle, privacy policy in `emi/privacy.html`, listing text and store graphics).

## About this site

- Single-page static site: plain HTML, CSS and a little JavaScript, with no build step
- Four switchable colour themes
- Responsive layout
- Fonts: Anton, Caveat and DM Sans

## Run locally

Open `index.html` in a browser.

For the CutFlow app, serve the folder so the browser allows storage and video access, for example:

```
python3 -m http.server 8000
```

then open http://localhost:8000/cutflow/ (or http://localhost:8000/emi/ for the EMI Tracker).

## Contact

- Email: hemanthhkdd2608@gmail.com
- LinkedIn: [hemanth-kumar](https://www.linkedin.com/in/hemanth-kumar-72481a193/)
- Location: Bengaluru, India
