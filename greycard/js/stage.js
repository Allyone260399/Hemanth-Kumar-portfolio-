/* The photo area: drawing the preview, pinch and pan, and passing touches to the current tool. */
import { clamp } from './doc.js';
import { mk } from './render.js';

export class Stage {
  constructor(A, box, view, ov, hint, hist) {
    Object.assign(this, { A, box, view, ov, hint, hist, z: 1, px: 0, py: 0, mode: null, pts: new Map(), compare: false });
    new ResizeObserver(() => this.dirty()).observe(box);
    for (const k of ['pointerdown', 'pointermove', 'pointerup', 'pointercancel']) box.addEventListener(k, (e) => this[k](e));
    box.addEventListener('wheel', (e) => { e.preventDefault(); this.zoomAt(this.at(e), Math.exp(-e.deltaY * .003)); this.dirty(); }, { passive: false });
    for (const k of ['gesturestart', 'contextmenu']) box.addEventListener(k, (e) => e.preventDefault());
  }
  fresh() { this.reset(); this.last = null; }
  reset() { this.z = 1; this.px = this.py = 0; this.drag = null; }
  dirty() { if (this.raf || !this.A.r || !this.A.r.src) return; this.raf = requestAnimationFrame(() => { this.raf = 0; try { this.paint(); } catch (e) { if (!this.A.r.gl.lost) console.error(e); } }); }
  at(e) { const b = this.box.getBoundingClientRect(); return { x: e.clientX - b.left, y: e.clientY - b.top }; }

  paint() {
    const A = this.A, w = this.box.clientWidth, h = this.box.clientHeight; if (!w || !h || A.r.gl.lost) return;
    const m = this.mode || {}, dpr = Math.min(3, devicePixelRatio || 1), cmp = this.compare;
    const want = Math.max(w, h) * dpr * (this.z > 1.5 ? 2 : 1), long = clamp(Math.round(want / 200) * 200, 800, this.z > 1.5 ? 3600 : 1800);
    const r = this.last = A.r.draw(cmp ? A.original() : A.doc, { long, full: !!m.full && !cmp, tint: cmp ? null : m.tint && m.tint(), out: this.view });
    const pad = m.full ? 30 : 16, W = r.F.W, H = r.F.H, fit = Math.min((w - pad * 2) / W, (h - pad * 2) / H);
    const cw = W * fit * this.z, ch = H * fit * this.z, lim = (c, s) => Math.max(0, (c - s) / 2 + 40);
    this.px = this.z <= 1.001 ? 0 : clamp(this.px, -lim(cw, w), lim(cw, w)); this.py = this.z <= 1.001 ? 0 : clamp(this.py, -lim(ch, h), lim(ch, h));
    this.s = fit * this.z; this.x0 = (w - cw) / 2 + this.px; this.y0 = (h - ch) / 2 + this.py;
    this.view.style.transform = `translate(${this.x0}px,${this.y0}px) scale(${this.s})`;
    const M = new DOMMatrix().translate(this.x0 + r.F.x * this.s, this.y0 + r.F.y * this.s).scale(this.s).multiply(r.G.M);
    this.M = M; this.I = M.inverse(); this.ps = this.s * r.G.scale; // screen pixels per photo pixel
    this.ov.innerHTML = m.overlay && !cmp ? m.overlay(this) : '';
    this.hist.hidden = !['light', 'colour', 'grade', 'detail'].includes(A.tool); if (!this.hist.hidden && !this.histT) this.histT = setTimeout(() => { this.histT = 0; this.histogram(); }, 90);
    const t = cmp ? 'Original' : m.hint && m.hint(); this.hint.hidden = !t; if (t) this.hint.textContent = t;
  }
  /* Red, green and blue from dark to bright. A bar at an end means detail is being lost there. */
  histogram() {
    const n = 110, V = this.view; if (this.hist.hidden || !V.width) return; const c = this.hc || (this.hc = mk(n, n)), g = c.getContext('2d', { willReadFrequently: true }); g.clearRect(0, 0, n, n); g.drawImage(V, 0, 0, n, n);
    const d = g.getImageData(0, 0, n, n).data, H = [0, 1, 2].map(() => new Float32Array(64)); let lo = 0, hi = 0; for (let i = 0; i < d.length; i += 4) { for (let k = 0; k < 3; k++) H[k][d[i + k] >> 2]++; if (d[i] + d[i + 1] + d[i + 2] < 5) lo++; if (d[i] + d[i + 1] + d[i + 2] > 760) hi++; }
    const x = this.hist.getContext('2d'), W = 128, T = 56, top = [...H[0], ...H[1], ...H[2]].sort((a, b) => b - a)[6] || 1; x.globalCompositeOperation = 'source-over'; x.fillStyle = '#141414'; x.fillRect(0, 0, W, T); x.globalCompositeOperation = 'lighter';
    ['#b8322f', '#2f9a3c', '#3a55c8'].forEach((col, k) => { x.fillStyle = col; x.beginPath(); x.moveTo(0, T); H[k].forEach((v, i) => x.lineTo(i / 63 * W, T - Math.min(1, v / top) * (T - 5))); x.lineTo(W, T); x.fill(); });
    x.globalCompositeOperation = 'source-over'; x.fillStyle = '#e7c71f'; if (lo > n * n * .004) x.fillRect(0, 0, 4, T); if (hi > n * n * .004) x.fillRect(W - 4, 0, 4, T);
  }
  toScreen(x, y) { return this.M.transformPoint({ x, y }); }
  toPhoto(p) { const q = this.I.transformPoint(p); return { x: q.x, y: q.y }; }
  /* The picture rectangle on screen (without its border). */
  rect() { const F = this.last.F; return { x: this.x0 + F.x * this.s, y: this.y0 + F.y * this.s, w: F.w * this.s, h: F.h * this.s }; }
  thumb(size) { const r = this.A.r.draw(this.A.doc, { long: size, slot: 'thumb' }), k = Math.min(1, size / Math.max(r.F.W, r.F.H)); if (k === 1) return r.canvas; const c = mk(r.F.W * k, r.F.H * k), x = c.getContext('2d'); x.imageSmoothingQuality = 'high'; x.drawImage(r.canvas, 0, 0, c.width, c.height); return c; }

  zoomAt(p, k) {
    const z = clamp(this.z * k, 1, 10), f = z / this.z, cx = this.box.clientWidth / 2, cy = this.box.clientHeight / 2;
    this.px = (this.px + cx - p.x) * f + p.x - cx; this.py = (this.py + cy - p.y) * f + p.y - cy; this.z = z;
  }
  pointerdown(e) {
    if (e.button || !this.last) return; this.box.setPointerCapture(e.pointerId); const p = this.at(e); this.pts.set(e.pointerId, p);
    if (this.pts.size === 1) { this.drag = { p0: p, p, tool: !!(this.mode && this.mode.down && this.mode.down(p, this)), t: Date.now() }; this.dirty(); } else if (this.pts.size === 2) {
      // a second finger always means zoom, so give up what the first one started
      if (this.drag && this.drag.tool && this.mode && this.mode.cancel) this.mode.cancel(this); this.drag = null; this.pinch = this.span(); this.dirty();
    }
  }
  span() { const [a, b] = [...this.pts.values()]; return { d: Math.hypot(a.x - b.x, a.y - b.y) || 1, x: (a.x + b.x) / 2, y: (a.y + b.y) / 2 }; }
  pointermove(e) {
    if (!this.pts.has(e.pointerId)) return; const p = this.at(e); this.pts.set(e.pointerId, p);
    if (this.pinch && this.pts.size >= 2) { const s = this.span(); this.zoomAt(s, s.d / this.pinch.d); this.px += s.x - this.pinch.x; this.py += s.y - this.pinch.y; this.pinch = s; this.dirty(); return; }
    const d = this.drag; if (!d) return; if (Math.hypot(p.x - d.p0.x, p.y - d.p0.y) > 6) d.moved = true;
    if (d.tool) { if (this.mode && this.mode.move) this.mode.move(p, this, d); } else if (this.z > 1) { this.px += p.x - d.p.x; this.py += p.y - d.p.y; }
    d.p = p; this.dirty();
  }
  pointerup(e) {
    if (!this.pts.delete(e.pointerId)) return; const d = this.drag; if (this.pts.size < 2) this.pinch = null; if (!d || this.pts.size) return; this.drag = null;
    if (d.tool) { if (this.mode && this.mode.up) this.mode.up(d.p, this, d); } else if (!d.moved) {
      if (this.mode && this.mode.tap && this.mode.tap(d.p, this)) { this.dirty(); return; }
      const now = Date.now(); if (now - (this.tapT || 0) < 320) { if (this.z > 1.05) this.reset(); else this.zoomAt(d.p, 2.5); this.tapT = 0; } else this.tapT = now; // double tap
    }
    this.dirty();
  }
  pointercancel(e) { this.pts.delete(e.pointerId); this.pinch = null; if (this.drag && this.drag.tool && this.mode && this.mode.cancel) this.mode.cancel(this); this.drag = null; this.dirty(); }
}
