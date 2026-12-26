/* CutFlow service worker: keeps the app working offline once it has been opened.
   App files: served from cache, refreshed in the background. Google Fonts: cached on first use. */
const VERSION = 'cutflow-v7'; // bump whenever app files change, so every file updates together
const APP = ['./', 'index.html', 'classic.html', 'manifest.webmanifest', 'css/app.css', 'neon.html', 'css/neon.css', 'js/charts.js', 'cinema.html', 'css/cinema.css', 'js/cinema.js',
  'final.html', 'css/final.css', 'js/final.js', 'img/app-logo.png', 'img/bay-brand.jpg', 'img/bay-product.jpg', 'img/bay-suite.jpg',
  'img/suite.jpg', 'img/clapper.svg', 'img/doodle-underline.svg', 'img/doodle-circle.svg', 'img/doodle-arrow.svg',
  'js/store.js', 'js/seed.js', 'js/player.js', 'js/ui.js', 'js/views.js', 'js/review.js', 'js/extras.js',
  'icons/icon-192.png', 'icons/icon-512.png', 'icons/apple-touch-icon.png'];

self.addEventListener('install', (e) => {
  e.waitUntil(caches.open(VERSION).then((c) => c.addAll(APP)).then(() => self.skipWaiting()));
});
self.addEventListener('activate', (e) => {
  e.waitUntil(caches.keys().then((keys) => Promise.all(keys.filter((k) => k !== VERSION).map((k) => caches.delete(k)))).then(() => self.clients.claim()));
});
self.addEventListener('fetch', (e) => {
  const req = e.request;
  if (req.method !== 'GET') return;
  const url = new URL(req.url);
  const same = url.origin === location.origin;
  const font = /fonts\.(googleapis|gstatic)\.com$/.test(url.hostname);
  if (!same && !font) return;
  e.respondWith(caches.open(VERSION).then(async (cache) => {
    const hit = await cache.match(req, { ignoreSearch: same });
    const net = fetch(req).then((res) => { if (res && (res.ok || res.type === 'opaque')) cache.put(req, res.clone()); return res; }).catch(() => hit);
    return hit || net;
  }));
});
