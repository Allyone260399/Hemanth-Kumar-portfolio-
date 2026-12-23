// Pro colour: RGB curves, colour wheels (lift, gamma, gain), HSL bands and .cube LUTs.
import { h, esc } from './ui.js';

export const HSL_BANDS = [['Red', '#ff4a4a'], ['Orange', '#ff9a3c'], ['Yellow', '#ffe14a'], ['Green', '#4adf6a'], ['Aqua', '#4ae0e0'], ['Blue', '#4a7dff'], ['Purple', '#a35cff'], ['Magenta', '#ff4ad2']];
export const newCurves = () => ({ m: [[0, 0], [1, 1]], r: [[0, 0], [1, 1]], g: [[0, 0], [1, 1]], b: [[0, 0], [1, 1]] });
export const newHsl = () => HSL_BANDS.map(() => [0, 0, 0]);
export const newWheels = () => ({ lift: { x: 0, y: 0, l: 0 }, gamma: { x: 0, y: 0, l: 0 }, gain: { x: 0, y: 0, l: 0 } });

// Monotone cubic interpolation through the points, so curves never overshoot.
function interp(pts) {
  const p = [...pts].sort((a, b) => a[0] - b[0]), n = p.length;
  if (n < 2) return () => 0;
  const d = [], m = [];
  for (let i = 0; i < n - 1; i++) d.push((p[i + 1][1] - p[i][1]) / Math.max(1e-6, p[i + 1][0] - p[i][0]));
  m[0] = d[0]; m[n - 1] = d[n - 2];
  for (let i = 1; i < n - 1; i++) m[i] = d[i - 1] * d[i] <= 0 ? 0 : (d[i - 1] + d[i]) / 2;
  for (let i = 0; i < n - 1; i++) {
    if (d[i] === 0) { m[i] = m[i + 1] = 0; continue; }
    const a = m[i] / d[i], b = m[i + 1] / d[i], s = a * a + b * b;
    if (s > 9) { const t = 3 / Math.sqrt(s); m[i] = t * a * d[i]; m[i + 1] = t * b * d[i]; }
  }
  return (x) => {
    if (x <= p[0][0]) return p[0][1];
    if (x >= p[n - 1][0]) return p[n - 1][1];
    let i = 0; while (x > p[i + 1][0]) i++;
    const hh = p[i + 1][0] - p[i][0], t = (x - p[i][0]) / hh, t2 = t * t, t3 = t2 * t;
    return (2 * t3 - 3 * t2 + 1) * p[i][1] + (t3 - 2 * t2 + t) * hh * m[i] + (-2 * t3 + 3 * t2) * p[i + 1][1] + (t3 - t2) * hh * m[i + 1];
  };
}
export { interp };

// 256x1 RGBA table: each channel's own curve applied after the master curve.
export function curveTable(c) {
  const out = new Uint8Array(256 * 4);
  const fm = c ? interp(c.m) : (x) => x, fr = c ? interp(c.r) : (x) => x, fg = c ? interp(c.g) : (x) => x, fb = c ? interp(c.b) : (x) => x;
  const cl = (v) => Math.round(Math.max(0, Math.min(1, v)) * 255);
  for (let i = 0; i < 256; i++) {
    const x = i / 255;
    out[i * 4] = cl(fr(fm(x))); out[i * 4 + 1] = cl(fg(fm(x))); out[i * 4 + 2] = cl(fb(fm(x))); out[i * 4 + 3] = 255;
  }
  return out;
}

// Wheel position (x, y in -1..1) and luminance to an RGB offset.
export function wheelRGB(w) {
  if (!w) return [0, 0, 0];
  const a = Math.atan2(w.y, w.x), r = Math.min(1, Math.hypot(w.x, w.y));
  const hue = [Math.cos(a), Math.cos(a - 2.094), Math.cos(a + 2.094)];
  return hue.map((v) => v * r * .5 + (w.l || 0));
}

// Adobe/Resolve .cube 3D LUT. Returns { size, data: RGB bytes, red fastest }.
export function parseCube(text) {
  let size = 0, min = [0, 0, 0], max = [1, 1, 1];
  const vals = [];
  for (const raw of text.split(/\r?\n/)) {
    const line = raw.trim();
    if (!line || line[0] === '#') continue;
    const up = line.toUpperCase();
    if (up.startsWith('TITLE')) continue;
    if (up.startsWith('LUT_1D_SIZE')) throw new Error('This is a 1D LUT. TakeOne needs a 3D .cube LUT.');
    if (up.startsWith('LUT_3D_SIZE')) { size = parseInt(line.split(/\s+/)[1], 10); continue; }
    if (up.startsWith('DOMAIN_MIN')) { min = line.split(/\s+/).slice(1, 4).map(Number); continue; }
    if (up.startsWith('DOMAIN_MAX')) { max = line.split(/\s+/).slice(1, 4).map(Number); continue; }
    const p = line.split(/\s+/);
    if (p.length >= 3 && !isNaN(+p[0])) vals.push(+p[0], +p[1], +p[2]);
  }
  if (!size || size < 2 || size > 65) throw new Error('This file is not a 3D .cube LUT.');
  if (vals.length < size ** 3 * 3) throw new Error('The LUT file is incomplete.');
  const data = new Uint8Array(size ** 3 * 3);
  for (let i = 0; i < data.length; i++) { const ch = i % 3; data[i] = Math.round(Math.max(0, Math.min(1, (vals[i] - min[ch]) / ((max[ch] - min[ch]) || 1))) * 255); }
  return { size, data: [...data] };
}

// Built-in creative LUTs so the feature works before a file is imported.
export function builtinLut(kind) {
  const N = 17, data = [];
  for (let b = 0; b < N; b++) for (let g = 0; g < N; g++) for (let r = 0; r < N; r++) {
    let R = r / (N - 1), G = g / (N - 1), B = b / (N - 1);
    const L = .2126 * R + .7152 * G + .0722 * B;
    if (kind === 'kodak') { R = Math.pow(R, .92) * 1.02; G = Math.pow(G, .97); B = B * .9 + .04; const s = (x) => x * x * (3 - 2 * x); R = s(R) * .85 + R * .15; G = s(G) * .85 + G * .15; B = s(B) * .85 + B * .15; }
    else if (kind === 'cyber') { R = R * .8 + L * .3 * (1 - L); G = G * .85 + .03; B = Math.min(1, B * 1.15 + .08 * (1 - L)); R += L > .6 ? (L - .6) * .5 : 0; }
    else if (kind === 'sepia') { R = L * 1.07 + .07; G = L * .88 + .04; B = L * .65; }
    else if (kind === 'matte') { R = .08 + R * .84; G = .08 + G * .82; B = .1 + B * .8; }
    data.push(...[R, G, B].map((v) => Math.round(Math.max(0, Math.min(1, v)) * 255)));
  }
  return { size: N, data };
}
export const BUILTIN_LUTS = [['kodak', 'Film stock'], ['cyber', 'Cyber night'], ['sepia', 'Sepia print'], ['matte', 'Matte']];

/* ---------- editors ---------- */
// Point graph used for curves and speed ramps. Drag points; tap to add; drag a middle point off the graph to remove.
export function graphEditor({ get, set, onCommit, colour = '#fff', yMin = 0, yMax = 1, log = false, lockX = false, grid = 4, label = (v) => v.toFixed(2), refLine = null }) {
  const W = 300, H = 180;
  const el = h(`<div class="graph"><canvas width="${W * 2}" height="${H * 2}" style="aspect-ratio:${W}/${H}"></canvas><div class="graph-tip"></div></div>`);
  const cv = el.querySelector('canvas'), x = cv.getContext('2d'), tip = el.querySelector('.graph-tip');
  const toY = (v) => (log ? (Math.log(v) - Math.log(yMin)) / (Math.log(yMax) - Math.log(yMin)) : (v - yMin) / (yMax - yMin));
  const fromY = (k) => (log ? Math.exp(Math.log(yMin) + k * (Math.log(yMax) - Math.log(yMin))) : yMin + k * (yMax - yMin));
  function draw() {
    const pts = get(), s = 2; x.setTransform(s, 0, 0, s, 0, 0);
    x.clearRect(0, 0, W, H); x.fillStyle = '#0d0818'; x.fillRect(0, 0, W, H);
    x.strokeStyle = 'rgba(255,255,255,.08)'; x.lineWidth = 1;
    for (let i = 1; i < grid; i++) { x.beginPath(); x.moveTo(i * W / grid, 0); x.lineTo(i * W / grid, H); x.moveTo(0, i * H / grid); x.lineTo(W, i * H / grid); x.stroke(); }
    if (refLine != null) { x.strokeStyle = 'rgba(255,200,87,.4)'; x.setLineDash([4, 4]); x.beginPath(); x.moveTo(0, H - toY(refLine) * H); x.lineTo(W, H - toY(refLine) * H); x.stroke(); x.setLineDash([]); }
    else { x.strokeStyle = 'rgba(255,255,255,.15)'; x.beginPath(); x.moveTo(0, H); x.lineTo(W, 0); x.stroke(); }
    const f = interp(pts.map(([a, b]) => [a, toY(b)]));
    x.strokeStyle = colour; x.lineWidth = 2.2; x.beginPath();
    for (let i = 0; i <= W; i++) { const yy = H - Math.max(0, Math.min(1, f(i / W))) * H; if (i) x.lineTo(i, yy); else x.moveTo(i, yy); }
    x.stroke();
    for (const [a, b] of pts) { x.fillStyle = '#fff'; x.beginPath(); x.arc(a * W, H - toY(b) * H, 6, 0, 7); x.fill(); x.strokeStyle = colour; x.lineWidth = 2; x.stroke(); }
  }
  let drag = -1;
  const pos = (e) => { const r = cv.getBoundingClientRect(); return [(e.clientX - r.left) / r.width, 1 - (e.clientY - r.top) / r.height]; };
  cv.addEventListener('pointerdown', (e) => {
    e.preventDefault(); cv.setPointerCapture(e.pointerId);
    const [px, py] = pos(e), pts = get();
    drag = pts.findIndex(([a, b]) => Math.hypot((a - px) * W, (toY(b) - py) * H) < 18);
    if (drag < 0 && !lockX) { pts.push([px, fromY(Math.max(0, Math.min(1, py)))]); pts.sort((a, b) => a[0] - b[0]); drag = pts.findIndex((p) => p[0] === px); set(pts); }
    draw();
  });
  cv.addEventListener('pointermove', (e) => {
    if (drag < 0) return;
    const [px, py] = pos(e), pts = get(), n = pts.length;
    const first = drag === 0, last = drag === n - 1;
    const off = py < -.15 || py > 1.15 || (!lockX && (px < -.1 || px > 1.1));
    if (off && !first && !last && n > 2) { pts.splice(drag, 1); drag = -1; set(pts); draw(); tip.textContent = ''; return; }
    let nx = pts[drag][0];
    if (!lockX && !first && !last) nx = Math.max(pts[drag - 1][0] + .01, Math.min(pts[drag + 1][0] - .01, px));
    pts[drag] = [nx, fromY(Math.max(0, Math.min(1, py)))];
    set(pts); draw(); tip.textContent = label(pts[drag][1]);
  });
  const up = () => { if (drag >= 0) { drag = -1; tip.textContent = ''; onCommit && onCommit(); } };
  cv.addEventListener('pointerup', up); cv.addEventListener('pointercancel', up);
  draw(); el.refresh = draw;
  return el;
}

// One colour wheel: drag the dot towards a hue; the slider below sets brightness.
export function colorWheel(label, get, set, onCommit) {
  const S = 120;
  const el = h(`<div class="wheel"><span>${esc(label)}</span><canvas width="${S * 2}" height="${S * 2}"></canvas><input type="range" min="-1" max="1" step="0.01" aria-label="${esc(label)} brightness"></div>`);
  const cv = el.querySelector('canvas'), x = cv.getContext('2d'), sl = el.querySelector('input');
  function draw() {
    const w = get(), c = S, r = S - 6;
    x.clearRect(0, 0, S * 2, S * 2);
    for (let a = 0; a < 360; a += 2) { x.beginPath(); x.moveTo(c, c); x.arc(c, c, r, (a - 1.5) * Math.PI / 180, (a + 1.5) * Math.PI / 180); x.closePath(); x.fillStyle = `hsl(${(90 - a + 720) % 360},70%,50%)`; x.fill(); }
    const g = x.createRadialGradient(c, c, 0, c, c, r); g.addColorStop(0, 'rgba(40,30,55,1)'); g.addColorStop(1, 'rgba(40,30,55,0)');
    x.fillStyle = g; x.beginPath(); x.arc(c, c, r, 0, 7); x.fill();
    x.strokeStyle = 'rgba(255,255,255,.3)'; x.beginPath(); x.moveTo(c - 8, c); x.lineTo(c + 8, c); x.moveTo(c, c - 8); x.lineTo(c, c + 8); x.stroke();
    x.fillStyle = '#fff'; x.beginPath(); x.arc(c + w.x * r, c - w.y * r, 9, 0, 7); x.fill(); x.strokeStyle = '#000'; x.lineWidth = 2; x.stroke();
    sl.value = (w.l || 0) / .3;
  }
  const move = (e) => {
    const rc = cv.getBoundingClientRect(); let px = ((e.clientX - rc.left) / rc.width) * 2 - 1, py = -(((e.clientY - rc.top) / rc.height) * 2 - 1);
    const d = Math.hypot(px, py); if (d > 1) { px /= d; py /= d; }
    const w = get(); w.x = px; w.y = py; set(w); draw();
  };
  let down = false;
  cv.addEventListener('pointerdown', (e) => { e.preventDefault(); down = true; cv.setPointerCapture(e.pointerId); move(e); });
  cv.addEventListener('pointermove', (e) => { if (down) move(e); });
  cv.addEventListener('pointerup', () => { down = false; onCommit(); });
  cv.addEventListener('dblclick', () => { const w = get(); w.x = 0; w.y = 0; w.l = 0; set(w); draw(); onCommit(); });
  sl.oninput = () => { const w = get(); w.l = +sl.value * .3; set(w); draw(); };
  sl.onchange = onCommit;
  draw(); el.refresh = draw;
  return el;
}
