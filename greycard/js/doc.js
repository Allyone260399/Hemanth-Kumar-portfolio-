/* The edit "recipe". A photo is never changed: every edit is a setting in this object, applied when drawing.
   Positions (retouch, brush, text, drawing) are stored in pixels of the original photo, so they stay on the
   same spot of the picture when it is cropped, turned or flipped later. */
export const HUES = ['Red', 'Orange', 'Yellow', 'Green', 'Aqua', 'Blue', 'Purple', 'Magenta'];
export const HUE_CSS = ['#c23b3b', '#d9822b', '#d9bd2b', '#4a9a4a', '#3aa6a0', '#3f62b8', '#7a4fb0', '#b84a92'];

export const newDoc = () => ({
  v: 1,
  geo: { rot: 0, fx: false, fy: false, angle: 0, crop: { x: 0, y: 0, w: 1, h: 1 }, ratio: 'free' },
  adj: {},
  look: { id: 'none', amt: 100 },
  curves: { m: [[0, 0], [1, 1]], r: [[0, 0], [1, 1]], g: [[0, 0], [1, 1]], b: [[0, 0], [1, 1]] },
  hsl: HUES.map(() => [0, 0, 0]),
  grade: { sh: [0, 0, 0], mid: [0, 0, 0], hi: [0, 0, 0], bal: 0 }, // each: hue, strength, brightness
  heal: [], locals: [], layers: [], cut: { on: false, fill: 'none' },
  blur: { type: 'none', amount: 45, size: 35, feather: 50, angle: 0, x: null, y: null },
  strokes: [], texts: [],
  frame: { size: 0, ratio: 'auto', color: '#ffffff', card: false },
});
export const clone = (o) => JSON.parse(JSON.stringify(o));
export const clamp = (v, a, b) => Math.min(b, Math.max(a, v));
export const uid = () => Math.random().toString(36).slice(2, 10);

/* mono: black and white mix. sh/hi: colour pushed into shadows and highlights. */
export const LOOKS = [
  { id: 'none', name: 'Original' },
  { id: 'daylight', name: 'Daylight', con: .12, sat: .1, warm: .1, hi: [.03, .015, -.03], sh: [-.01, 0, .02] },
  { id: 'portrait', name: 'Portrait', con: -.06, sat: -.06, warm: .12, fade: .05, hi: [.03, .01, -.01], sh: [.01, .01, .02] },
  { id: 'amber', name: 'Amber', con: .08, sat: -.05, warm: .38, fade: .04, hi: [.06, .03, -.06], sh: [.02, -.01, -.02] },
  { id: 'noon', name: 'Noon', con: .26, sat: .22, warm: .04 },
  { id: 'overcast', name: 'Overcast', con: -.08, sat: -.28, warm: -.16, fade: .06, sh: [-.01, .01, .03] },
  { id: 'harbour', name: 'Harbour', con: .1, sat: -.1, warm: -.1, hi: [.05, .02, -.05], sh: [-.06, .01, .07] },
  { id: 'pine', name: 'Pine', con: .06, sat: -.18, warm: .06, fade: .05, hi: [.03, .03, -.02], sh: [-.03, .04, .01] },
  { id: 'dusk', name: 'Dusk', con: .02, sat: -.04, warm: .02, fade: .07, hi: [.07, -.01, .02], sh: [.02, -.03, .08] },
  { id: 'cross', name: 'Cross', con: .3, sat: .12, hi: [.04, .06, -.09], sh: [-.05, .01, .07] },
  { id: 'faded', name: 'Faded', con: -.18, sat: -.3, warm: .08, fade: .16, hi: [.02, .01, -.02], sh: [.02, .01, .04] },
  { id: 'bleach', name: 'Bleach', con: .42, sat: -.6, fade: .02 },
  { id: 'silver', name: 'Silver', mono: [.3, .59, .11], con: .08 },
  { id: 'noir', name: 'Noir', mono: [.5, .42, .08], con: .5 },
  { id: 'selenium', name: 'Selenium', mono: [.3, .55, .15], con: .14, sh: [.03, -.015, .035], hi: [.01, 0, -.01] },
  { id: 'sepia', name: 'Sepia', mono: [.35, .55, .1], con: -.02, fade: .05, sh: [.07, .02, -.04], hi: [.05, .01, -.09] },
];

/* What a preset, or copy and paste, carries: the overall treatment, not edits tied to one photo. */
export const STYLE = ['adj', 'look', 'curves', 'hsl', 'grade'];
export const styleOf = (d) => clone(Object.fromEntries(STYLE.map((k) => [k, d[k]])));

/* Photo pixels to picture pixels. k: output pixels per (turned) photo pixel. full: ignore the crop. */
export function geometry(doc, sw, sh, long, full) {
  const g = doc.geo, odd = g.rot % 2 !== 0;
  const W = odd ? sh : sw, H = odd ? sw : sh;
  const c = full ? { x: 0, y: 0, w: 1, h: 1 } : g.crop;
  const cw = c.w * W, ch = c.h * H;
  const k = long ? Math.min(1, long / Math.max(cw, ch)) : 1;
  const w = Math.max(1, Math.round(cw * k)), h = Math.max(1, Math.round(ch * k));
  const a = g.angle * Math.PI / 180, ca = Math.cos(a), sa = Math.abs(Math.sin(a));
  const s = ca + Math.max(W / H, H / W) * sa; // zoom in just enough that no empty corner shows
  const M = new DOMMatrix().scale(w / cw, h / ch).translate(W / 2 - c.x * W, H / 2 - c.y * H)
    .rotate(g.angle).scale(s).scale(g.fx ? -1 : 1, g.fy ? -1 : 1).rotate(g.rot * 90).translate(-sw / 2, -sh / 2);
  return { M, w, h, W, H, scale: k * s, k };
}

/* Quarter turn clockwise and mirror, keeping the crop on the same part of the picture. */
export function turn(g) {
  const c = g.crop;
  g.rot = (g.rot + (g.fx !== g.fy ? 3 : 1)) % 4;
  g.crop = { x: 1 - c.y - c.h, y: c.x, w: c.h, h: c.w };
  const r = /^(\d+):(\d+)$/.exec(g.ratio);
  if (r) g.ratio = `${r[2]}:${r[1]}`;
}
export function mirror(g, axis) {
  if (axis === 'x') { g.fx = !g.fx; g.crop.x = 1 - g.crop.x - g.crop.w; } else { g.fy = !g.fy; g.crop.y = 1 - g.crop.y - g.crop.h; }
  g.angle = -g.angle;
}

/* Smooth curve through the points that never overshoots (monotone cubic). Returns 256 values, 0 to 1. */
export function curveTable(pts) {
  const n = pts.length, d = [], m = new Array(n).fill(0), out = new Float32Array(256);
  for (let i = 0; i < n - 1; i++) d.push((pts[i + 1][1] - pts[i][1]) / Math.max(1e-4, pts[i + 1][0] - pts[i][0]));
  m[0] = d[0]; m[n - 1] = d[n - 2];
  for (let i = 1; i < n - 1; i++) m[i] = d[i - 1] * d[i] <= 0 ? 0 : 2 * d[i - 1] * d[i] / (d[i - 1] + d[i]);
  for (let i = 0; i < 256; i++) {
    const x = i / 255; let j = 0;
    if (x <= pts[0][0]) { out[i] = pts[0][1]; continue; }
    if (x >= pts[n - 1][0]) { out[i] = pts[n - 1][1]; continue; }
    while (j < n - 2 && x > pts[j + 1][0]) j++;
    const h = Math.max(1e-4, pts[j + 1][0] - pts[j][0]), t = (x - pts[j][0]) / h, t2 = t * t, t3 = t2 * t;
    out[i] = clamp((2 * t3 - 3 * t2 + 1) * pts[j][1] + (t3 - 2 * t2 + t) * h * m[j] + (3 * t2 - 2 * t3) * pts[j + 1][1] + (t3 - t2) * h * m[j + 1], 0, 1);
  }
  return out;
}
