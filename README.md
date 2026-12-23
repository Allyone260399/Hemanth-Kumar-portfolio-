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
- **Range comments**: mark a start and end so a note covers a stretch of the cut, then loop just that range. The timeline markers follow the comment filters
- **Captions**: add an SRT or VTT file to a version and switch captions on or off while reviewing
- **Edit checklist**: every requested change in one list, filter by version, assignee or priority, export to CSV
- **Marker export**: take comments into DaVinci Resolve (EDL) or Premiere Pro (XML) as timeline markers
- **Review report**: a printable page with a still, drawing and replies for every comment; print, save as PDF or save as HTML
- **Versions**: version history and synced side-by-side compare
- **Approvals**: approve or request changes section by section, sign off a version, download an approval record
- **Team and review links**: roles (Owner, Editor, Reviewer, Viewer), guest review links with comment and approve permissions and expiry
- **Notifications** and **Settings** (profile, playback, export, import, erase)
- **New design** (`cutflow/neon.html`): the same app and data on a dark dashboard design, with charts for feedback over time, by project, by version and across the cut. Switch between the designs in the account menu
- **Cinema design** (`cutflow/cinema.html`): the "Cinema v2" screens from the Figma file, on the same app and data: a film-edge navigation rail, clapperboard project cards, a filmstrip timeline, a wipe compare for versions and a signed approval sheet
- Keyboard: Space play, ←/→ one frame, Shift+←/→ one second, [ ] previous or next comment, C comment, I/O start or end a range, A draw, ? all shortcuts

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

then open http://localhost:8000/cutflow/.

## Contact

- Email: hemanthhkdd2608@gmail.com
- LinkedIn: [hemanth-kumar](https://www.linkedin.com/in/hemanth-kumar-72481a193/)
- Location: Bengaluru, India
