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
- 39 screens, desktop and mobile prototypes, redesigned to look like an edit bay
- Usability test planned, not yet run

[Desktop prototype](https://www.figma.com/proto/cqUiabB5Op3H8QDhHswOFk/cutflow-desing?page-id=459%3A4200&node-id=445-2748&starting-point-node-id=445%3A2748&scaling=scale-down-width) · [Phone prototype](https://www.figma.com/proto/cqUiabB5Op3H8QDhHswOFk/cutflow-desing?page-id=459%3A4201&node-id=448-3645&starting-point-node-id=448%3A3645&scaling=scale-down) · [Visual case study](https://www.figma.com/proto/cqUiabB5Op3H8QDhHswOFk/cutflow-desing?page-id=459%3A4202&node-id=467-7393&starting-point-node-id=467%3A7393&scaling=scale-down-width)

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
- **Edit bay design** (`cutflow/index.html`, the default): the "CutFlow Final" design from the Figma file, on the same app and data: monitors with tally lights, a cutting-room timeline with scenes and note flags, a jog wheel, light-up sign-off keys and a bottom dock, on desktop and phone
- **Classic design** (`cutflow/classic.html`): the first look of the app. Switch between the designs in the account menu
- **Neon design** (`cutflow/neon.html`): the same app and data on a dark dashboard design, with charts for feedback over time, by project, by version and across the cut
- **Cinema design** (`cutflow/cinema.html`): an earlier "Cinema v2" design direction, on the same app and data: a film-edge navigation rail, clapperboard project cards, a filmstrip timeline, a wipe compare for versions and a signed approval sheet
- Keyboard: Space play, ←/→ one frame, Shift+←/→ one second, [ ] previous or next comment, C comment, I/O start or end a range, A draw, ? all shortcuts

Everything is stored in the browser: project data in localStorage, uploaded videos in IndexedDB. There is no server, so accounts, projects and review links exist only in the browser that created them. Because the data sits in the browser, passwords keep people out of each other's accounts in the app but do not protect against someone who can open the browser's developer tools. Use "Switch account" in the account menu, or another tab, to work as a different person. Videos must be in a format the browser can play (MP4 H.264 or WebM). Browsers cannot read a file's frame rate, so you choose it on upload.

#### CutFlow on Android and iPhone (`mobile/`)
CutFlow also ships as native Android and iPhone apps built with Capacitor from the same `cutflow/` code. GitHub Actions builds an Android APK and an iPhone app on every change; download them from the **CutFlow mobile apps** run on the Actions tab. In a phone browser, CutFlow can also be added to the home screen and works offline. See [`mobile/README.md`](mobile/README.md) for installing, building and publishing.

### Pokémon GO raids: a UX concept (`work/raids.html`)
An unofficial concept for planning group raids in Pokémon GO. Players see how many people a raid still needs, and can answer "Only if it fills", so nobody has to sign up first and hope. The page has a clickable prototype (`assets/raids.js`), desk research with sources, design decisions and a test plan. It has not been tested with players yet. It uses sample data and no Pokémon GO artwork, and is not connected to the companies behind the game.

### Nibblings: a walk-and-collect game (`nibblings/`)
An original browser game: walk an endless little town, toss buns to hungry creatures to befriend them, restock at bakeries and fill a field book of 12 species. Open `nibblings/index.html`. Tap or use the arrow keys to walk, or turn on GPS to walk for real (needs https). One file, no build step; the game is saved in the browser.

### TakeOne: mobile video editor (`takeone/`, `takeone-mobile/`)
An Android video editor that brings my production skills into one app: shoot, cut, grade, add effects and export.

- **Videography**: in-app camera with a rule-of-thirds grid, zebras, a live histogram, exposure compensation, zoom and torch (where the phone supports them), 720p to 4K
- **Photography**: photos as clips with Ken Burns pan and zoom, freeze frames from any video frame, and full-resolution stills saved from the edit
- **Video editing**: multi-track timeline (video, overlay, text, audio) with trim handles, split, reorder, duplicate, undo and redo, markers, and snapping to markers, beats and clip edges. Touch gestures: tap a clip to select it (tap again to edit text), drag its handles to trim, press and hold then drag to move or reorder it, pinch to zoom. Overlapping clips stack on separate lanes; 9 transitions (dissolve, dip to black, flash, wipe, slide, push, zoom, blur)
- **Motion**: keyframes for position, scale, rotation and opacity on clips, titles, shapes and blur areas, with smooth, linear or hold easing and quick presets; speed 0.25× to 4× and speed ramps (Montage, Hero, Bullet, Flash in and out, Jump cut, Slow-mo, or your own curve); reverse
- **VFX**: green and blue screen keying with spill removal, picture in picture, masks (rectangle, rounded, circle, split screen, inverted), blur, sharpen, vignette, film grain, RGB split and glitch
- **Stickers, shapes and areas**: emoji stickers, shapes (rectangle, circle, arrow, line, star, speech bubble, frame), and areas that blur, pixelate, spotlight, brighten or desaturate part of the frame, which keyframes can make follow a moving subject
- **Lighting and colour**: exposure, contrast, highlights, shadows, whites, blacks, temperature, tint, saturation, vibrance and fade; Auto light and Auto white balance; 12 looks; RGB curves; colour wheels for shadows, midtones and highlights; HSL for eight colour ranges; 3D .cube LUT import plus built-in LUTs; histogram and waveform scopes and zebras on the preview
- **Captions and titles**: auto captions from speech, made on the phone with Whisper (the model downloads once, about 40 or 80 MB, then works offline; nothing is uploaded), in four caption styles; SRT import and export; title, lower third, caption, breaking-news and typewriter presets that wrap to fit the frame
- **Audio**: music with waveforms and fades, voiceover recording, auto-ducking of music under voiceover, beat detection with "cut the video to the beat", and audio effects (Clean up, Voice boost, Radio, Phone call, Echo, Hall reverb, Bass boost, Next room)
- **Templates**: Beat Reel, News intro, Vlog, Travel, Trailer and Product promo: pick your clips (and a song) and they are cut, graded and titled
- **Export and drafts**: frame-by-frame export with WebCodecs at 480p to 4K and 24 to 60 fps as MP4 (H.264 and AAC, or WebM where needed), with no dropped frames; a real-time fallback for older devices; back up a project with all its media to one `.takeone` file and restore it on another device
- **Formats**: 9:16, 16:9, 1:1, 4:5 and 21:9 with a blurred, colour or white background

Rendering runs in WebGL 2. Projects and media are stored on the device. GitHub Actions builds the Android APK; download it from the **TakeOne Android app** run on the Actions tab. See [`takeone-mobile/README.md`](takeone-mobile/README.md). To try it in a browser, serve the repository (see below) and open http://localhost:8000/takeone/.

### Greycard: photo editor (`greycard/`, `greycard-mobile/`)
A photo editor for Android and iPhone. The photo sits on neutral grey so its colours read true, and the twelve tools are laid out like the patches of a colour test chart. The original is never changed: every edit is a setting you can come back to.

- **Crop**: fixed or free shapes, straighten, turn, flip
- **Looks**: 15 looks with adjustable strength
- **Light, Colour, Curves, Detail**: exposure, highlights, shadows and more with one-tap Auto; warmth, tint, vibrance; hue, saturation and brightness for eight colours; RGB curves with a histogram; clarity, sharpen, noise reduction, grain, vignette. **Pick a grey** sets white balance from anything in the photo that should be neutral
- **Retouch**: tap a spot to remove it
- **Areas**: brush, circle or gradient to change one part of a photo, including blur and pixelate for faces and number plates
- **Blur, Text, Draw, Frame**: lens blur and tilt-shift, nine typefaces, pen and shapes, borders and instant-print frames
- **Saving**: JPEG or PNG at up to 16 megapixels, straight to the gallery or the share sheet, without location data

Rendering runs in WebGL 2. Photos and edits stay on the device. GitHub Actions builds an Android APK and an iPhone app; download them from the **Greycard mobile apps** run on the Actions tab. See [`greycard-mobile/README.md`](greycard-mobile/README.md). To try it in a browser, serve the repository (see below) and open http://localhost:8000/greycard/.

### SkillzBridge: student and employer marketplace
A two-sided marketplace connecting college students with local employers for gigs and internships.
- UX and UI for both sides, desktop and mobile
- A design system with one kit for each side: playful for students, calm for employers
- 80 main screens (40 phone, 40 desktop), linked as clickable prototypes
- Usability test planned, not yet run

[SkillzBridge in Figma](https://www.figma.com/design/3LVY1Xf2KYK8EpIQqpmlge/skill-bridge)

## About this site

- Static site: plain HTML, CSS and a little JavaScript, with no build step
- `index.html` is the home page; the case studies are `work/cutflow.html`, `work/skillzbridge.html` and `work/takeone.html`
- Shared styles and script: `assets/site.css` and `assets/site.js`
- One dark theme with a lime accent, responsive layout
- Font: Poppins, served from `assets/fonts/` (SIL Open Font License)
- Old links such as `#case-study` and `#skillzbridge` forward to the new pages

## Run locally

Open `index.html` in a browser.

For the CutFlow app, serve the folder so the browser allows storage and video access, for example:

```
python3 -m http.server 8000
```

then open http://localhost:8000/cutflow/ (or http://localhost:8000/takeone/ for the video editor, http://localhost:8000/greycard/ for the photo editor).

## Contact

- Email: hemanthhkdd2608@gmail.com
- LinkedIn: [hemanth-kumar](https://www.linkedin.com/in/hemanth-kumar-72481a193/)
- Location: Bengaluru, India
