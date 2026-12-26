/* Greycard service worker: the web version works offline once it has been opened. */
const VERSION = 'greycard-v2';
const APP = ['./', 'index.html', 'manifest.webmanifest', 'css/app.css',
  ...['app', 'controls', 'db', 'doc', 'gl', 'heal', 'icons', 'native', 'render', 'sample', 'stage', 'subject', 'tools'].map((n) => `js/${n}.js`),
  ...['Barlow-400', 'Barlow-500', 'Barlow-600', 'Anton', 'BebasNeue', 'Caveat', 'Pacifico', 'Montserrat', 'PlayfairDisplay-italic', 'AbrilFatface', 'SpaceGrotesk'].map((n) => `fonts/${n}.woff2`),
  'icons/icon-192.png', 'icons/icon-512.png'];
self.addEventListener('install', (e) => { e.waitUntil(caches.open(VERSION).then((c) => c.addAll(APP)).then(() => self.skipWaiting())); });
self.addEventListener('activate', (e) => { e.waitUntil(caches.keys().then((k) => Promise.all(k.filter((x) => x.startsWith('greycard-') && x !== VERSION).map((x) => caches.delete(x)))).then(() => self.clients.claim())); });
// Network first, so a new version is never mixed with old files; the cache is for when there is no connection.
self.addEventListener('fetch', (e) => {
  const req = e.request; if (req.method !== 'GET' || new URL(req.url).origin !== location.origin) return;
  e.respondWith(fetch(req).then((res) => { if (res.ok) { const copy = res.clone(); caches.open(VERSION).then((c) => c.put(req, copy)); } return res; }).catch(async () => (await caches.match(req, { ignoreSearch: true })) || Response.error()));
});
