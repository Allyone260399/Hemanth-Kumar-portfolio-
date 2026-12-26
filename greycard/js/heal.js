/* Spot removal. Copies a nearby clean patch over the spot, then bends its colour so the edge matches
   the surroundings exactly (mean-value seamless cloning). Works on original-resolution pixels. */
import { clamp } from './doc.js';
const RING = 40;

const box = (c, x, y, r) => {
  const x0 = clamp(Math.floor(x - r), 0, c.width - 1), y0 = clamp(Math.floor(y - r), 0, c.height - 1);
  const x1 = clamp(Math.ceil(x + r), 1, c.width), y1 = clamp(Math.ceil(y + r), 1, c.height);
  return { x0, y0, w: Math.max(1, x1 - x0), h: Math.max(1, y1 - y0) };
};

/* Rank places to copy from: the ring around them should look like the ring around the spot, and they
   should not contain an obvious feature themselves. Returns offsets, best first. */
export function findSources(canvas, x, y, r) {
  const reach = r * 5 + 4, b = box(canvas, x, y, reach + r * 1.3);
  const k = Math.min(1, 220 / Math.max(b.w, b.h)); // compare at low resolution, it is fast and enough
  const t = document.createElement('canvas'); t.width = Math.max(1, Math.round(b.w * k)); t.height = Math.max(1, Math.round(b.h * k));
  const g = t.getContext('2d', { willReadFrequently: true }); g.drawImage(canvas, b.x0, b.y0, b.w, b.h, 0, 0, t.width, t.height);
  const d = g.getImageData(0, 0, t.width, t.height).data;
  const at = (px, py) => { const ix = Math.round((px - b.x0) * k), iy = Math.round((py - b.y0) * k); return ix < 0 || iy < 0 || ix >= t.width || iy >= t.height ? -1 : (iy * t.width + ix) * 4; };
  const out = [];
  for (const m of [2.15, 2.7, 3.4, 4.4]) for (let i = 0; i < 16; i++) {
    const a = i / 16 * Math.PI * 2 + m, dx = Math.cos(a) * r * m, dy = Math.sin(a) * r * m;
    if (x + dx - r < 0 || y + dy - r < 0 || x + dx + r > canvas.width || y + dy + r > canvas.height) continue;
    let score = 0, n = 0; const mean = [0, 0, 0], diff = [];
    for (let j = 0; j < 24; j++) {
      const q = j / 24 * Math.PI * 2, ex = Math.cos(q) * r * 1.1, ey = Math.sin(q) * r * 1.1, p = at(x + ex, y + ey), s = at(x + dx + ex, y + dy + ey);
      if (p < 0 || s < 0) continue;
      const v = [d[p] - d[s], d[p + 1] - d[s + 1], d[p + 2] - d[s + 2]]; diff.push(v); for (let c = 0; c < 3; c++) mean[c] += v[c]; n++;
    }
    if (n < 12) continue;
    for (let c = 0; c < 3; c++) mean[c] /= n;
    for (const v of diff) for (let c = 0; c < 3; c++) score += (v[c] - mean[c]) ** 2 / n; // structure must line up
    score += (mean[0] ** 2 + mean[1] ** 2 + mean[2] ** 2) * .25; // a small overall tint is fixed when blending
    let sum = 0, sq = 0, c2 = 0;
    for (let j = 0; j < 40; j++) { const q = j * 2.4, e = Math.sqrt(j / 40) * r, s = at(x + dx + Math.cos(q) * e, y + dy + Math.sin(q) * e); if (s < 0) continue; const l = d[s] * .3 + d[s + 1] * .6 + d[s + 2] * .1; sum += l; sq += l * l; c2++; }
    if (c2) score += (sq / c2 - (sum / c2) ** 2) * .6;
    out.push({ dx: Math.round(dx), dy: Math.round(dy), score: score * (1 + m * .03) });
  }
  return out.sort((a, b2) => a.score - b2.score).map(({ dx, dy }) => ({ dx, dy }));
}

export function applyHeal(ctx, s) {
  const c = ctx.canvas, r = Math.max(2, s.r), R = r * 1.08, b = box(c, s.x, s.y, R + 1);
  const sb = { x0: b.x0 + s.dx, y0: b.y0 + s.dy };
  const dst = ctx.getImageData(b.x0, b.y0, b.w, b.h), src = ctx.getImageData(sb.x0, sb.y0, b.w, b.h), D = dst.data, S = src.data;
  const px = [], py = [], df = [];
  for (let i = 0; i < RING; i++) {
    const a = i / RING * Math.PI * 2, ex = s.x + Math.cos(a) * R, ey = s.y + Math.sin(a) * R, v = [0, 0, 0]; let n = 0;
    // average a few pixels at the edge so noise is not smeared inwards
    for (let u = -1; u <= 1; u++) for (let w = -1; w <= 1; w++) {
      const ix = Math.round(ex - b.x0) + u, iy = Math.round(ey - b.y0) + w; if (ix < 0 || iy < 0 || ix >= b.w || iy >= b.h) continue;
      const p = (iy * b.w + ix) * 4; if (!S[p + 3]) continue; for (let k = 0; k < 3; k++) v[k] += D[p + k] - S[p + k]; n++;
    }
    if (n) { px.push(ex - b.x0); py.push(ey - b.y0); df.push(v[0] / n, v[1] / n, v[2] / n); }
  }
  const N = px.length; if (!N) return;
  const cx = s.x - b.x0, cy = s.y - b.y0;
  for (let y = 0; y < b.h; y++) for (let x = 0; x < b.w; x++) {
    const dist = Math.hypot(x - cx, y - cy); if (dist > R) continue;
    const p = (y * b.w + x) * 4; if (!S[p + 3]) continue;
    let w = 0, a0 = 0, a1 = 0, a2 = 0;
    for (let i = 0; i < N; i++) { const ux = x - px[i], uy = y - py[i], q = 1 / (ux * ux + uy * uy + .5); w += q; a0 += q * df[i * 3]; a1 += q * df[i * 3 + 1]; a2 += q * df[i * 3 + 2]; }
    const f = clamp((R - dist) / (r * .16), 0, 1), m = f * f * (3 - 2 * f);
    D[p] = D[p] * (1 - m) + (S[p] + a0 / w) * m; D[p + 1] = D[p + 1] * (1 - m) + (S[p + 1] + a1 / w) * m; D[p + 2] = D[p + 2] * (1 - m) + (S[p + 2] + a2 / w) * m;
  }
  ctx.putImageData(dst, b.x0, b.y0);
}
