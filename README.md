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

### TakeOne: mobile video editor (`takeone/`, `takeone-mobile/`)
An Android video editor that brings my production skills into one app: shoot, cut, grade, add effects and export.

- **Videography**: in-app camera with a rule-of-thirds grid, zebras, a live histogram, exposure compensation, zoom and torch (where the phone supports them), 720p to 4K
- **Photography**: photos as clips with Ken Burns pan and zoom, freeze frames from any video frame, and full-resolution stills saved from the edit
- **Video editing**: multi-track timeline (video, overlay, text, audio) with trim handles, split, reorder, duplicate, speed 0.25× to 4×, volume, undo and redo, and 9 transitions (dissolve, dip to black, flash, wipe, slide, push, zoom, blur)
- **VFX**: green and blue screen keying with spill removal and a colour picker, picture in picture, blur, sharpen, vignette, film grain, RGB split and glitch
- **Lighting and colour**: exposure, contrast, highlights, shadows, whites, blacks, temperature, tint, saturation, vibrance and fade; Auto light and Auto white balance; 12 looks (Studio, Teal & Orange, Film, Golden hour, Noir, Newsroom…); histogram and waveform scopes and zebras on the preview
- **Titles and audio**: title, lower third, caption, breaking-news and typewriter presets with animations, music with waveforms and fades, and voiceover recording
- **Formats**: 9:16, 16:9, 1:1, 4:5 and 21:9 with a blurred, colour or white background; export at 480p, 720p or 1080p, 24 to 60 fps, as MP4 (or WebM where MP4 recording is not available)

Rendering runs in WebGL 2, and export records the composited canvas and the audio mix in real time. Projects and media are stored on the device. GitHub Actions builds the Android APK; download it from the **TakeOne Android app** run on the Actions tab. See [`takeone-mobile/README.md`](takeone-mobile/README.md). To try it in a browser, serve the repository (see below) and open http://localhost:8000/takeone/.

### SkillzBridge: student and employer marketplace
A two-sided marketplace connecting college students with local employers in Pune for gigs and internships.
- UX and UI for both sides, desktop and mobile
- Ember design system
- 50 screens, with clickable prototypes
- Usability test planned, not yet run

[SkillzBridge in Figma](https://www.figma.com/design/3LVY1Xf2KYK8EpIQqpmlge/skill-bridge)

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

then open http://localhost:8000/cutflow/ (or http://localhost:8000/takeone/ for the video editor).

## Contact

- Email: hemanthhkdd2608@gmail.com
- LinkedIn: [hemanth-kumar](https://www.linkedin.com/in/hemanth-kumar-72481a193/)
- Location: Bengaluru, India
