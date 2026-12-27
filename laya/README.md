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
- **Your Spotify**, only when Laya is open in Claude with the Spotify connector on: liked songs, playlists, one list of every song, search across them, and a remote control for the Spotify app
- **Your listening**: time played, last seven days, top artists and songs
- Lock-screen and headphone controls, light and dark themes, keyboard shortcuts (press `?`)

Playlists, history and settings are kept in localStorage and imported songs in IndexedDB, so they exist only in the browser that created them.

## Spotify

The Spotify pages appear only when the page is published as a Claude artifact that declares the `mcp` capability for the `Spotify` connector. On a normal website they stay hidden.

- Songs play in the listener's own Spotify app. No Spotify audio passes through Laya, so crossfade, the equaliser and offline mode don't apply to it
- Everything is read with the viewer's own account. Only list addresses are saved in the browser, never songs, and nothing about anyone's library is in this repository
- Spotify's search returns 20 lists at most. Laya asks in several ways and remembers lists it has seen. Any other list can be added by its link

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
| `js/spotify.js`, `js/spotify-pages.js` | The Spotify library, remote control and pages |
| `js/ui.js`, `js/views.js`, `js/app.js` | Interface, pages, events |
| `tools/make_music.py` | Composes and renders the demo music |
| `sw.js` | Offline support. Raise `VERSION` when app files change |

## Music, covers and font

All tracks are synthesised by `tools/make_music.py`, with no samples. The artists are invented. Covers are original SVGs in `art/`. The typefaces are Anek Latin and Anek Kannada by Ek Type, under the SIL Open Font License (`fonts/OFL.txt`).
