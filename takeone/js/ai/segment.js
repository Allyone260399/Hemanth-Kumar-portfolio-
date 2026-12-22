// AI cut-out: finds the person (or subject) in a frame with MediaPipe image segmentation, on the phone.
// Masks are small (about 320 px on the long side) and are cached per clip and frame, so scrubbing,
// playback and the frame-by-frame export all reuse them.
const MODELS = {
  person: { url: 'models/selfie_segmenter.tflite', fg: 'single' },
  object: { url: 'models/deeplab_v3.tflite', fg: 'notBackground' },
  hd: { url: 'https://storage.googleapis.com/mediapipe-models/image_segmenter/selfie_multiclass_256x256/float32/latest/selfie_multiclass_256x256.tflite', fg: 'notBackground', remote: true },
};
const LONG = 320;
let vision = null;
const seg = new Map(), loading = new Map();
const state = { error: '' };

async function fileset() {
  if (!vision) {
    const mod = await import('../../vendor/mediapipe/vision_bundle.mjs');
    vision = { mod, files: await mod.FilesetResolver.forVisionTasks(new URL('vendor/mediapipe/wasm', location.href).href) };
  }
  return vision;
}

// Loads a segmentation model once. GPU where the phone allows it, CPU otherwise.
export function loadSegmenter(model = 'person') {
  if (seg.has(model)) return Promise.resolve(seg.get(model));
  if (loading.has(model)) return loading.get(model);
  const p = (async () => {
    const { mod, files } = await fileset();
    const M = MODELS[model] || MODELS.person;
    let buf = null;
    if (M.remote) buf = new Uint8Array(await cachedModel(M.url));
    const opts = (delegate) => ({ baseOptions: buf ? { modelAssetBuffer: buf, delegate } : { modelAssetPath: new URL(M.url, location.href).href, delegate },
      runningMode: 'VIDEO', outputConfidenceMasks: true, outputCategoryMask: false });
    let s;
    try { s = await mod.ImageSegmenter.createFromOptions(files, opts('GPU')); } catch (e) { s = await mod.ImageSegmenter.createFromOptions(files, opts('CPU')); }
    const S = { s, M, ts: 0, canvas: document.createElement('canvas') };
    seg.set(model, S);
    return S;
  })();
  loading.set(model, p);
  p.catch((e) => { loading.delete(model); state.error = e.message || String(e); });
  return p;
}
export const segmenterReady = (model = 'person') => seg.has(model);
export const segmenterError = () => state.error;

// The HD model is downloaded once and kept in the browser cache for offline use.
async function cachedModel(url) {
  try {
    const c = await caches.open('takeone-models');
    let r = await c.match(url);
    if (!r) { r = await fetch(url); if (!r.ok) throw new Error('Could not download the HD model.'); await c.put(url, r.clone()); }
    return r.arrayBuffer();
  } catch (e) {
    const r = await fetch(url); if (!r.ok) throw new Error('Could not download the HD model.'); return r.arrayBuffer();
  }
}

// Returns { data: Uint8Array (0..255 foreground), w, h } for a video, image or canvas, or null if not ready.
export function segmentFrame(model, src, sw, sh) {
  const S = seg.get(model); if (!S || !sw || !sh) return null;
  const k = LONG / Math.max(sw, sh), w = Math.max(16, Math.round(sw * k)), h = Math.max(16, Math.round(sh * k));
  const cv = S.canvas; if (cv.width !== w || cv.height !== h) { cv.width = w; cv.height = h; }
  const x = cv.getContext('2d', { willReadFrequently: false });
  try { x.drawImage(src, 0, 0, w, h); } catch (e) { return null; }
  S.ts += 33;
  let res;
  try { res = S.s.segmentForVideo(cv, S.ts); } catch (e) { state.error = e.message || String(e); return null; }
  const masks = res.confidenceMasks || [];
  const out = new Uint8Array(w * h);
  if (masks.length) {
    if (S.M.fg === 'single' || masks.length === 1) {
      const f = masks[masks.length === 1 ? 0 : 0].getAsFloat32Array();
      for (let i = 0; i < out.length; i++) out[i] = Math.max(0, Math.min(255, f[i] * 255));
    } else {
      const bg = masks[0].getAsFloat32Array();
      for (let i = 0; i < out.length; i++) out[i] = Math.max(0, Math.min(255, (1 - bg[i]) * 255));
    }
  }
  if (res.close) res.close(); else masks.forEach((m) => m.close && m.close());
  return { data: out, w, h };
}

// Per-clip cache of masks, keyed by frame. LRU so long clips do not fill the memory.
const cache = new Map();
const MAX = 360;
export function cachedMatte(key, make) {
  let v = cache.get(key);
  if (v) { cache.delete(key); cache.set(key, v); return v; }
  v = make(); if (!v) return null;
  cache.set(key, v);
  if (cache.size > MAX) cache.delete(cache.keys().next().value);
  return v;
}
export function clearMattes(prefix) { for (const k of [...cache.keys()]) if (!prefix || k.startsWith(prefix)) cache.delete(k); }

// A transparent PNG of the subject in a photo, at the photo's full size.
export async function cutoutPNG(img, model = 'person') {
  await loadSegmenter(model);
  const W = img.naturalWidth, H = img.naturalHeight;
  const m = segmentFrame(model, img, W, H);
  if (!m) throw new Error('the AI model is not ready');
  const mc = document.createElement('canvas'); mc.width = m.w; mc.height = m.h;
  const id = mc.getContext('2d').createImageData(m.w, m.h);
  for (let i = 0; i < m.data.length; i++) { const a = m.data[i]; id.data[i * 4 + 3] = a < 90 ? 0 : a > 165 ? 255 : (a - 90) * 3.4; }
  mc.getContext('2d').putImageData(id, 0, 0);
  const out = document.createElement('canvas'); out.width = W; out.height = H;
  const x = out.getContext('2d');
  x.drawImage(img, 0, 0, W, H);
  x.globalCompositeOperation = 'destination-in'; x.imageSmoothingQuality = 'high';
  x.drawImage(mc, 0, 0, W, H);
  return new Promise((res, rej) => out.toBlob((b) => (b ? res(b) : rej(new Error('could not make the PNG'))), 'image/png'));
}
