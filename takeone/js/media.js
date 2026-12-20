// Importing files: read duration and size, make timeline thumbnails and audio waveforms, store in IndexedDB.
import { db, uid } from './db.js';

const once = (el, ev) => new Promise((res, rej) => {
  const ok = () => { cleanup(); res(); }, bad = () => { cleanup(); rej(new Error('This file could not be opened. Try MP4 (H.264), WebM, JPG, PNG, MP3 or M4A.')); };
  const cleanup = () => { el.removeEventListener(ev, ok); el.removeEventListener('error', bad); };
  el.addEventListener(ev, ok); el.addEventListener('error', bad);
});

// Recordings made with MediaRecorder often report an infinite duration until the end has been seeked to.
async function realDuration(el) {
  if (Number.isFinite(el.duration) && el.duration > 0) return el.duration;
  el.currentTime = 1e7;
  await new Promise((r) => { const f = () => { if (Number.isFinite(el.duration)) { el.removeEventListener('durationchange', f); el.removeEventListener('timeupdate', f); r(); } };
    el.addEventListener('durationchange', f); el.addEventListener('timeupdate', f); setTimeout(r, 4000); });
  const d = Number.isFinite(el.duration) ? el.duration : el.currentTime;
  el.currentTime = 0;
  return d || 1;
}

function kindOf(file) {
  const t = file.type || '';
  if (t.startsWith('video/')) return 'video';
  if (t.startsWith('image/')) return 'image';
  if (t.startsWith('audio/')) return 'audio';
  const n = (file.name || '').toLowerCase();
  if (/\.(mp4|mov|webm|mkv|m4v|3gp)$/.test(n)) return 'video';
  if (/\.(jpe?g|png|gif|webp|heic|avif|bmp)$/.test(n)) return 'image';
  if (/\.(mp3|m4a|aac|wav|ogg|oga|opus|flac)$/.test(n)) return 'audio';
  return null;
}

export async function importFile(file, opts = {}) {
  const kind = opts.kind || kindOf(file);
  if (!kind) throw new Error(`${file.name || 'This file'} is not a video, photo or audio file.`);
  const rec = { id: uid(), kind, name: file.name || `${kind}-${new Date().toISOString().slice(0, 19)}`, type: file.type, size: file.size,
    blob: file, duration: 0, width: 0, height: 0, thumbs: [], peaks: null, createdAt: Date.now(), hasAudio: true };
  const url = URL.createObjectURL(file);
  try {
    if (kind === 'image') {
      const img = new Image(); img.src = url; await once(img, 'load');
      rec.width = img.naturalWidth; rec.height = img.naturalHeight; rec.duration = 3;
      rec.thumbs = [thumb(img, img.naturalWidth, img.naturalHeight)];
    } else if (kind === 'video') {
      const v = document.createElement('video'); v.muted = true; v.playsInline = true; v.preload = 'auto'; v.src = url;
      await once(v, 'loadedmetadata');
      rec.duration = await realDuration(v); rec.width = v.videoWidth; rec.height = v.videoHeight;
      const n = Math.max(2, Math.min(12, Math.ceil(rec.duration / 2)));
      for (let i = 0; i < n; i++) {
        v.currentTime = Math.min(rec.duration - 0.05, (i + .5) * rec.duration / n);
        await Promise.race([once(v, 'seeked'), new Promise((r) => setTimeout(r, 2500))]);
        rec.thumbs.push(thumb(v, v.videoWidth, v.videoHeight));
      }
      v.removeAttribute('src'); v.load();
    } else {
      const a = document.createElement('audio'); a.preload = 'metadata'; a.src = url;
      await once(a, 'loadedmetadata');
      rec.duration = await realDuration(a);
      rec.peaks = await peaks(file).catch(() => null);
    }
  } finally { URL.revokeObjectURL(url); }
  await db.put('media', rec);
  return rec;
}

function thumb(src, w, h) {
  const c = document.createElement('canvas'); c.width = 96; c.height = 54;
  const x = c.getContext('2d');
  const s = Math.max(96 / w, 54 / h);
  x.drawImage(src, (96 - w * s) / 2, (54 - h * s) / 2, w * s, h * s);
  return c.toDataURL('image/jpeg', .6);
}

async function peaks(file) {
  if (file.size > 60e6) return null;
  const AC = window.OfflineAudioContext || window.webkitOfflineAudioContext;
  const ctx = new AC(1, 44100, 44100);
  const buf = await ctx.decodeAudioData(await file.arrayBuffer());
  const d = buf.getChannelData(0), n = 400, step = Math.floor(d.length / n), out = [];
  for (let i = 0; i < n; i++) { let m = 0; for (let j = i * step; j < (i + 1) * step; j += 16) m = Math.max(m, Math.abs(d[j])); out.push(+m.toFixed(3)); }
  return out;
}

export function pickFiles(accept, multiple = true) {
  return new Promise((res) => {
    const i = document.createElement('input'); i.type = 'file'; i.accept = accept; i.multiple = multiple;
    i.style.display = 'none'; document.body.appendChild(i);
    i.addEventListener('change', () => { res([...i.files]); i.remove(); });
    i.click();
  });
}
