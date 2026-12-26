/* Finds the main subject of a photo on the device (MediaPipe), then sharpens the rough result so its edge
   follows the edge in the photo (guided filter). Returns a canvas whose alpha is the subject. */
import { clamp } from './doc.js';
const LONG = 640, segs = {};
let vision;
async function load(name) {
  if (segs[name]) return segs[name];
  if (!vision) { const m = await import('../vendor/mediapipe/vision_bundle.mjs'); vision = { m, f: await m.FilesetResolver.forVisionTasks(new URL('vendor/mediapipe/wasm', document.baseURI).href) }; }
  const o = (delegate) => ({ baseOptions: { modelAssetPath: new URL(`models/${name}.tflite`, document.baseURI).href, delegate }, runningMode: 'IMAGE', outputConfidenceMasks: true, outputCategoryMask: false });
  try { segs[name] = await vision.m.ImageSegmenter.createFromOptions(vision.f, o('GPU')); } catch { segs[name] = await vision.m.ImageSegmenter.createFromOptions(vision.f, o('CPU')); }
  return segs[name];
}
async function rough(name, c) {
  const s = await load(name), r = s.segment(c), ms = r.confidenceMasks, m = ms[0], a = Float32Array.from(m.getAsFloat32Array()), w = m.width, h = m.height;
  if (ms.length > 1) for (let i = 0; i < a.length; i++) a[i] = 1 - a[i]; // many classes: everything that is not background
  r.close(); let n = 0; for (const v of a) if (v > .5) n++; return { a, w, h, part: n / a.length };
}
function boxBlur(src, w, h, r) {
  const t = new Float32Array(src.length), o = new Float32Array(src.length);
  for (let y = 0; y < h; y++) { let s = 0, n = 0; for (let x = -r; x < w; x++) { if (x + r < w) { s += src[y * w + x + r]; n++; } if (x - r - 1 >= 0) { s -= src[y * w + x - r - 1]; n--; } if (x >= 0) t[y * w + x] = s / n; } }
  for (let x = 0; x < w; x++) { let s = 0, n = 0; for (let y = -r; y < h; y++) { if (y + r < h) { s += t[(y + r) * w + x]; n++; } if (y - r - 1 >= 0) { s -= t[(y - r - 1) * w + x]; n--; } if (y >= 0) o[y * w + x] = s / n; } }
  return o;
}
export async function findSubject(photo) {
  const k = Math.min(1, LONG / Math.max(photo.width, photo.height)), w = Math.max(16, Math.round(photo.width * k)), h = Math.max(16, Math.round(photo.height * k));
  const c = document.createElement('canvas'); c.width = w; c.height = h; const x = c.getContext('2d', { willReadFrequently: true }); x.imageSmoothingQuality = 'high'; x.drawImage(photo, 0, 0, w, h);
  let m = await rough('selfie_segmenter', c); if (m.part < .02) m = await rough('deeplab_v3', c); if (m.part < .008) return null;
  const p = new Float32Array(w * h), I = new Float32Array(w * h), d = x.getImageData(0, 0, w, h);
  for (let y = 0; y < h; y++) for (let q = 0; q < w; q++) { // bilinear, the model may return a different size
    const u = clamp((q + .5) * m.w / w - .5, 0, m.w - 1), v = clamp((y + .5) * m.h / h - .5, 0, m.h - 1), u0 = u | 0, v0 = v | 0, u1 = Math.min(u0 + 1, m.w - 1), v1 = Math.min(v0 + 1, m.h - 1), fu = u - u0, fv = v - v0, i = y * w + q;
    p[i] = (m.a[v0 * m.w + u0] * (1 - fu) + m.a[v0 * m.w + u1] * fu) * (1 - fv) + (m.a[v1 * m.w + u0] * (1 - fu) + m.a[v1 * m.w + u1] * fu) * fv; I[i] = (d.data[i * 4] * .3 + d.data[i * 4 + 1] * .59 + d.data[i * 4 + 2] * .11) / 255;
  }
  const R = 6, mul = (a, b) => a.map((v, i) => v * b[i]), mI = boxBlur(I, w, h, R), mp = boxBlur(p, w, h, R), II = boxBlur(mul(I, I), w, h, R), Ip = boxBlur(mul(I, p), w, h, R), a = new Float32Array(w * h), b = new Float32Array(w * h);
  for (let i = 0; i < a.length; i++) { a[i] = (Ip[i] - mI[i] * mp[i]) / (II[i] - mI[i] * mI[i] + 4e-4); b[i] = mp[i] - a[i] * mI[i]; }
  const A = boxBlur(a, w, h, R), B = boxBlur(b, w, h, R);
  for (let i = 0; i < a.length; i++) { const v = clamp((A[i] * I[i] + B[i] - .28) / .44, 0, 1); d.data[i * 4] = d.data[i * 4 + 1] = d.data[i * 4 + 2] = 255; d.data[i * 4 + 3] = v * v * (3 - 2 * v) * 255; }
  x.putImageData(d, 0, 0); return c;
}
