# Laya

A music player in the spirit of Spotify, built with plain HTML, CSS and JavaScript. No build step, no accounts, no ads.

Open `laya/` through a local server (`python3 -m http.server` in the repository root, then http://localhost:8000/laya/). Opening `index.html` straight from disk also works, without the equaliser and offline mode.

## What it does

- **Plays** 14 original demo tracks on six records, plus your own MP3, M4A, FLAC, OGG and WAV files. Titles, artists and covers are read from the files. Nothing is uploaded
- **Queue**: play next, add to queue, drag to reorder, shuffle, repeat, and similar songs when a list ends
- **Playlists** and liked songs, with undo for every removal
- **Search** across songs, artists, records, moods and playlists. It ignores accents and forgives one wrong letter
- **Sound**: crossfade up to 12 seconds, five-band equaliser with presets, playback speed, sleep timer
- **Full-screen player**: the grooves of the record move with the music. Swipe down to close, sideways to change song
- **Offline**: installs as an app. "Keep offline" on a record saves its songs
- **Your listening**: time played, last seven days, top artists and songs
- Lock-screen and headphone controls, light and dark themes, keyboard shortcuts (press `?`)

Playlists, history and settings are kept in localStorage and imported songs in IndexedDB, so they exist only in the browser that created them.

## Limits

- On iPhone and iPad, crossfade needs the equaliser to be on, and music may then stop when the screen locks. This is how iOS treats Web Audio
- A format plays only if the browser supports it

## Files

| File | Job |
|---|---|
| `js/catalog.js` | The bundled records, mixes and moods |
| `js/store.js` | Saved settings, playlists and imported songs |
| `js/tags.js` | Reads tags and covers, measures the waveform |
| `js/engine.js` | Playback, crossfade, equaliser |
| `js/player.js` | Queue, shuffle, repeat, history, media keys |
| `js/ui.js`, `js/views.js`, `js/app.js` | Interface, pages, events |
| `tools/make_music.py` | Composes and renders the demo music |
| `sw.js` | Offline support. Raise `VERSION` when app files change |

## Music, covers and font

All tracks are synthesised by `tools/make_music.py`, with no samples. The artists are invented. Covers are original SVGs in `art/`. The typeface is Anek Latin by Ek Type, under the SIL Open Font License (`fonts/OFL.txt`).
