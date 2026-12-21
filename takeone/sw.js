/* TakeOne service worker: keeps the web version working offline once it has been opened. */
const VERSION = 'takeone-v3';
const APP = ['./', 'index.html', 'manifest.webmanifest', 'css/app.css', 'js/app.js', 'js/db.js', 'js/model.js', 'js/engine.js',
  'js/media.js', 'js/ui.js', 'js/camera.js', 'js/scopes.js', 'js/export.js', 'js/editor.js', 'js/audiofx.js', 'js/audiomix.js', 'js/encode.js',
  'js/color.js', 'js/captions.js', 'js/beats.js', 'js/templates.js', 'js/backup.js', 'vendor/mp4-muxer.mjs', 'vendor/webm-muxer.mjs', 'icons/icon-192.png', 'icons/icon-512.png'];
self.addEventListener('install', (e) => { e.waitUntil(caches.open(VERSION).then((c) => c.addAll(APP)).then(() => self.skipWaiting())); });
self.addEventListener('activate', (e) => {
  e.waitUntil(caches.keys().then((k) => Promise.all(k.filter((x) => x !== VERSION).map((x) => caches.delete(x)))).then(() => self.clients.claim()));
});
self.addEventListener('fetch', (e) => {
  const req = e.request;
  if (req.method !== 'GET' || new URL(req.url).origin !== location.origin) return;
  e.respondWith(caches.open(VERSION).then(async (cache) => {
    const hit = await cache.match(req, { ignoreSearch: true });
    const net = fetch(req).then((res) => { if (res && res.ok) cache.put(req, res.clone()); return res; }).catch(() => hit);
    return hit || net;
  }));
});
