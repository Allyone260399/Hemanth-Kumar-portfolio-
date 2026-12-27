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
- **Your Spotify**: liked songs, playlists, one list of every song and search across them. On a website the songs play in the page. In Claude, Laya is a remote control for the Spotify app
- **Your listening**: time played, last seven days, top artists and songs
- Lock-screen and headphone controls, light and dark themes, keyboard shortcuts (press `?`)

Playlists, history and settings are kept in localStorage and imported songs in IndexedDB, so they exist only in the browser that created them.

## Spotify

Laya reaches Spotify in one of two ways. With neither, the Spotify pages stay hidden.

**On a website** (`js/spotify-web.js`): the listener signs in and the songs play in the page through Spotify's Web Playback SDK.

1. In [Spotify's developer dashboard](https://developer.spotify.com/dashboard), create an app. Under Redirect URIs, add the full address of the `laya/` folder, with the slash at the end
2. Open `laya/#spotify` and paste the app's Client ID. It is kept in that browser only. To set it for every browser, put it in `CLIENT_ID` at the top of `js/spotify-web.js`. It is public by design. Never add the Client Secret
3. For local work, open `http://127.0.0.1:8000/laya/` and add that address too. Spotify doesn't accept `localhost`

- It needs Spotify Premium. An app on Spotify's Personal tier works for its owner and up to five people added under User Management
- A sign-in lasts six months. Spotify's audio is never saved, so crossfade, the equaliser and offline mode don't apply to it
- Spotify's [developer policy](https://developer.spotify.com/policy) allows personal, non-commercial use only: no ads or payments. It also bars products that replicate Spotify's core experience. Keep the logo, the links back and the uncovered artwork: its design rules require them

**In Claude** (`js/spotify.js`): published as an artifact that declares the `mcp` capability for the `Spotify` connector, Laya shows the viewer's library and is a remote control for their Spotify app. Spotify's search returns 20 lists at most there, so Laya remembers lists it has seen, and any other list can be added by its link.

Nothing about anyone's library is in this repository.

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
| `js/spotify-web.js` | Spotify on a website: sign-in, library and the player |
| `js/spotify.js`, `js/spotify-pages.js` | The Spotify library, playback and pages, for both ways |
| `js/ui.js`, `js/views.js`, `js/app.js` | Interface, pages, events |
| `tools/make_music.py` | Composes and renders the demo music |
| `sw.js` | Offline support. Raise `VERSION` when app files change |

## Music, covers and font

All tracks are synthesised by `tools/make_music.py`, with no samples. The artists are invented. Covers are original SVGs in `art/`. The `art/spotify-*.svg` files are Spotify's own logos, unaltered, from its design guidelines. The typefaces are Anek Latin and Anek Kannada by Ek Type, under the SIL Open Font License (`fonts/OFL.txt`).
