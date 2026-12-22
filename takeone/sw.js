/* TakeOne service worker: keeps the web version working offline once it has been opened. */
const VERSION = 'takeone-v4';
// Code, styles and icons are cached on install. Fonts, pictures, AI models and their WebAssembly
// are cached the first time they are used (see fetch below), so the first install stays small.
const APP = [
  './', 'index.html', 'manifest.webmanifest', 'css/fonts.css', 'css/icons.css', 'css/app.css', 'js/ai/denoise.js', 'js/ai/picker.js',
  'js/ai/segment.js', 'js/app.js', 'js/audiofx.js', 'js/audiomix.js', 'js/backup.js', 'js/beats.js', 'js/camera.js', 'js/captions.js', 'js/color.js',
  'js/db.js', 'js/editor.js', 'js/encode.js', 'js/engine.js', 'js/export.js', 'js/library.js', 'js/media.js', 'js/model.js', 'js/scopes.js',
  'js/synth.js', 'js/templates.js', 'js/textfx.js', 'js/ui.js', 'vendor/mp4-muxer.mjs', 'vendor/webm-muxer.mjs', 'vendor/noise/index.js',
  'icons/icon-192.png', 'icons/icon-512.png',
  ...['align-centre','align-left','align-right','anim','back','back20','beat','camera','canvas','cc','check','check10','chevdown','chevron','chevron14','close','close16','compare','copy','crop','dur','edit','export','export18','export20','eye','file','flag','flash','freeze','fullscreen','fx-bass','fx-clean','fx-echo','fx-hall','fx-none','fx-phone','fx-radio','fx-room','fx-voice','fx','gallery','grid','help','info','kenburns','key','layers','left','lock','logo-play','looks','looks18','mask','media','mic','more','more16','music','mute','pause','photo','play-card','play','play12','play14','plus','plus18','plus22','redo','reverse','right','scope','search','settings','sh-chats','sh-more','sh-stories','sh-video','shapes','speed','split','sun','sun18','switch','text','tf-fill','tf-fit','tf-fliph','tf-flipv','tf-rotate','timer','tools-back','tools','torch','tr-ai','tr-blur','tr-cut','tr-dip','tr-dissolve','tr-flash','tr-push','tr-slide','tr-wipe','tr-zoom','transition','trash','undo','vgrid','video','view','vlist','volume','wave','wheel','zebra'].map((n) => `img/ic/${n}.svg`)];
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
