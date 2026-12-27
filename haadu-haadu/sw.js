/* Haadu Haadu service worker: the app opens offline, and records marked "Keep offline" play offline. */
const VERSION = 'haadu-v1'; // bump whenever app files change, so every file updates together
const SONGS = 'haadu-songs';
const ART = ['monsoon-room', 'hamsa', 'night-bus', 'paper-boats', 'dosa-disco', 'bazaar'];
const APP = ['./', 'index.html', 'manifest.webmanifest', 'css/app.css', 'fonts/anek-latin.woff2', 'js/peaks.js', 'js/catalog.js', 'js/store.js', 'js/tags.js', 'js/engine.js', 'js/android.js', 'js/player.js', 'js/spotify-web.js', 'js/spotify.js', 'js/ui.js', 'js/views.js', 'js/spotify-pages.js', 'js/app.js',
  'art/spotify-black.svg', 'art/spotify-white.svg', 'art/spotify-icon-white.svg', 'icons/icon.svg', 'icons/icon-192.png', 'icons/icon-512.png', 'icons/apple-touch-icon.png', ...ART.flatMap((a) => [`art/${a}.svg`, `art/${a}.jpg`])];
self.addEventListener('install', (e) => { e.waitUntil(caches.open(VERSION).then((c) => c.addAll(APP)).then(() => self.skipWaiting())); });
self.addEventListener('activate', (e) => { e.waitUntil(caches.keys().then((ks) => Promise.all(ks.filter((k) => k.startsWith('haadu-v') && k !== VERSION).map((k) => caches.delete(k)))).then(() => self.clients.claim())); });
self.addEventListener('fetch', (e) => {
  const url = new URL(e.request.url);
  if (e.request.method !== 'GET' || url.origin !== location.origin) return;
  if (url.pathname.includes('/audio/')) { e.respondWith(caches.open(SONGS).then((c) => c.match(e.request, { ignoreSearch: true })).then((hit) => hit || fetch(e.request))); return; }
  // App files: answer from the cache at once and refresh it in the background.
  e.respondWith(caches.open(VERSION).then(async (c) => {
    const hit = await c.match(e.request, { ignoreSearch: true });
    const net = fetch(e.request).then((r) => { if (r.ok && !url.search) c.put(e.request, r.clone()); return r; }); // an address with a query may hold a one-time sign-in code, so it is never stored
    if (hit) { net.catch(() => {}); return hit; }
    return net;
  }));
});
