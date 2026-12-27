/* Only for the Android app (../haadu-haadu-mobile). In a browser this file does nothing.
   The app's web view has no lock-screen controls of its own, so navigator.mediaSession is filled in here and passed on
   to a small native service. That service also keeps the music playing while the screen is off. */
(() => {
  const C = window.Capacitor; if (!C || !C.isNativePlatform || !C.isNativePlatform()) return;
  const { HaaduMedia: N, App, SystemBars: B } = C.Plugins, $ = (q) => document.querySelector(q);
  HAADU.android = true; document.documentElement.classList.add('app');

  // ---- what is playing ----
  const on = {}; let meta = null, playing = false, spot = { duration: 0, position: 0, playbackRate: 1 }, at = 0, due = 0, sent = null, drawn = '', drawing = '', up = false;
  const pos = () => Math.min(spot.duration || 1e9, spot.position + (playing ? (performance.now() - at) / 1000 * spot.playbackRate : 0));
  const soon = () => { due ||= setTimeout(() => { due = 0; send(); }, 60); };
  /* The cover as a small picture. Covers are drawings, photos from a music file, or a link. */
  async function cover(src) {
    const i = new Image(); i.crossOrigin = 'anonymous'; i.src = src; await i.decode();
    const k = document.createElement('canvas'); k.width = k.height = 512; const g = k.getContext('2d'), w = i.naturalWidth || 512, h = i.naturalHeight || 512, s = Math.min(w, h);
    g.drawImage(i, (w - s) / 2, (h - s) / 2, s, s, 0, 0, 512, 512); return k.toDataURL('image/jpeg', .86).split(',')[1];
  }
  function send() {
    if (HAADU.spot && HAADU.spot.remote.on) { if (up) N.clear(); up = false; sent = null; return; } // the Spotify app shows its own controls
    if (!meta || (!playing && !up)) return;
    const now = { title: meta.title, artist: meta.artist, album: meta.album || '', playing, duration: spot.duration || 0, speed: spot.playbackRate || 1 }, key = JSON.stringify(now), p = pos();
    const src = meta.artwork && meta.artwork[0] ? meta.artwork[0].src : '', fresh = src !== drawn;
    if (sent && sent.key === key && !fresh && Math.abs(sent.p + (playing ? (performance.now() - sent.t) / 1000 * now.speed : 0) - p) < 1.5) return; // nothing the lock screen doesn't know
    sent = { key, p, t: performance.now() }; up = true; N.update({ ...now, position: p });
    if (fresh && drawing !== src) { drawing = src; cover(src).catch(() => '').then((art) => { if (drawing !== src) return; drawing = ''; drawn = src; if (up) N.update({ ...now, playing, position: pos(), art }); }); }
  }
  const session = {
    setActionHandler: (k, f) => { on[k] = f; },
    setPositionState: (s) => { spot = { playbackRate: 1, position: 0, ...s }; at = performance.now(); soon(); },
    get metadata() { return meta; }, set metadata(m) { meta = m; soon(); },
    get playbackState() { return playing ? 'playing' : 'paused'; }, set playbackState(s) { const p = pos(); playing = s === 'playing'; spot.position = p; at = performance.now(); soon(); },
  };
  Object.defineProperty(navigator, 'mediaSession', { value: session, configurable: true });
  window.MediaMetadata = class { constructor(o) { Object.assign(this, o); } };
  N.addListener('action', ({ name, at: t }) => { if (on[name]) on[name]({ action: name, seekTime: t }); });

  // ---- the Back button closes what is open, goes back a page, and leaves the app from Home with the music still on ----
  App.addListener('backButton', () => { if (!HAADU.back || !HAADU.back()) App.minimizeApp(); });

  // ---- the status bar: its icons must be readable on whatever is under them ----
  let was = '';
  function bars() {
    const main = $('#main'), stage = $('#stage'), queue = $('#queue'); if (!main || !stage) return;
    const down = main.scrollTop > 8, over = !stage.hidden ? stage : (queue && !queue.hidden) || down ? null : main.querySelector(':scope>.field:first-child,:scope>.home>.field:first-child');
    document.body.classList.toggle('down', down);
    const [r, g, b] = getComputedStyle(over || document.body).color.match(/[\d.]+/g).map(Number), style = r * .3 + g * .59 + b * .11 > 128 ? 'DARK' : 'LIGHT'; // DARK means light icons for a dark page
    if (style !== was) { was = style; B.setStyle({ style, bar: 'StatusBar' }); }
  }
  addEventListener('DOMContentLoaded', () => {
    const see = new MutationObserver(() => requestAnimationFrame(bars)), main = $('#main');
    see.observe(main, { childList: true }); for (const q of ['#stage', '#queue']) see.observe($(q), { attributes: true, attributeFilter: ['hidden'] });
    main.addEventListener('scroll', bars, { passive: true }); matchMedia('(prefers-color-scheme:dark)').addEventListener('change', () => setTimeout(bars, 50)); bars();
  });
})();
