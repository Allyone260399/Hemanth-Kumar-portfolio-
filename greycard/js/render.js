/* Turns a photo plus its recipe into a finished picture. The preview and the export use the same code. */
import { GL } from './gl.js';
import { geometry, clamp } from './doc.js';
import { applyHeal } from './heal.js';

export const mk = (w, h) => { const c = document.createElement('canvas'); c.width = Math.max(1, Math.round(w)); c.height = Math.max(1, Math.round(h)); return c; };
export const MAX_AREA = 16.7e6; // largest canvas iPhones can draw

export const TEXT_FONTS = [
  { id: 'Barlow', name: 'Barlow', css: '600', lh: 1.15 }, { id: 'Anton', name: 'Anton', css: '400', lh: 1.25 }, { id: 'BebasNeue', name: 'Bebas', css: '400', lh: 1.05 },
  { id: 'Montserrat', name: 'Montserrat', css: '700', lh: 1.2 }, { id: 'SpaceGrotesk', name: 'Grotesk', css: '500', lh: 1.2 }, { id: 'AbrilFatface', name: 'Abril', css: '400', lh: 1.2 },
  { id: 'PlayfairDisplay', name: 'Playfair', css: 'italic 500', lh: 1.25 }, { id: 'Caveat', name: 'Caveat', css: '600', lh: 1.1 }, { id: 'Pacifico', name: 'Pacifico', css: '400', lh: 1.5 },
];
const font = (t, px) => { const f = TEXT_FONTS.find((x) => x.id === t.font) || TEXT_FONTS[0]; return { css: `${f.css} ${px}px "${f.id}", sans-serif`, lh: f.lh * px }; };

/* Paint soft brush strokes, carrying on from where the last call stopped. */
function stamp(x, e, list) {
  const last = list.length - 1;
  for (let i = Math.max(0, e.n - 1); i <= last; i++) {
    const s = list[i]; let p = i === e.n - 1 ? e.p : 0; const r = s.r;
    x.globalCompositeOperation = s.erase ? 'destination-out' : 'source-over';
    const dot = (px, py) => { const g = x.createRadialGradient(px, py, r * .35, px, py, r); g.addColorStop(0, 'rgba(255,255,255,.5)'); g.addColorStop(.6, 'rgba(255,255,255,.18)'); g.addColorStop(1, 'rgba(255,255,255,0)'); x.fillStyle = g; x.fillRect(px - r, py - r, r * 2, r * 2); };
    for (; p < s.pts.length; p++) {
      const [bx, by] = s.pts[p]; if (!p) { dot(bx, by); dot(bx, by); continue; }
      const [ax, ay] = s.pts[p - 1], n = Math.max(1, Math.ceil(Math.hypot(bx - ax, by - ay) / (r * .22)));
      for (let q = 1; q <= n; q++) dot(ax + (bx - ax) * q / n, ay + (by - ay) * q / n);
    }
    e.n = i + 1; e.p = p;
  }
  x.globalCompositeOperation = 'source-over';
}

export const BLENDS = [['source-over', 'Normal'], ['multiply', 'Multiply'], ['screen', 'Screen'], ['overlay', 'Overlay'], ['soft-light', 'Soft light'], ['darken', 'Darken'], ['lighten', 'Lighten'], ['color', 'Colour'], ['luminosity', 'Luminosity']];

export class Renderer {
  constructor() { this.gl = new GL(); this.src = null; this.masks = new Map(); this.images = new Map(); this.comps = new Map(); this.subject = null; }
  setSource(canvas) { this.subject = null; this.images.clear(); this.comps.clear(); this.src = canvas; this.healed = null; this.healDone = []; this.masks.clear(); this.baseKey = null; this.srcId = (this.srcId || 0) + 1; }

  /* The photo with retouching applied. Only new spots are worked out; undo starts again from the photo. */
  source(doc) {
    const list = doc.heal;
    if (!list.length) return this.src;
    const key = (s) => `${s.x},${s.y},${s.r},${s.dx},${s.dy}`;
    const same = this.healed && this.healDone.length <= list.length && this.healDone.every((k, i) => k === key(list[i]));
    if (!same) {
      this.healed = this.healed || mk(this.src.width, this.src.height);
      this.healCtx = this.healed.getContext('2d'); this.healCtx.drawImage(this.src, 0, 0); this.healDone = [];
    }
    for (let i = this.healDone.length; i < list.length; i++) { applyHeal(this.healCtx, list[i]); this.healDone.push(key(list[i])); }
    return this.healed;
  }

  base(doc, G, slot) {
    const key = [this.srcId, doc.heal.map((s) => [s.x, s.y, s.r, s.dx, s.dy]).join(';'), G.w, G.h, ...['a', 'b', 'c', 'd', 'e', 'f'].map((k) => G.M[k].toFixed(5))].join('|');
    this.bases = this.bases || {}; const o = this.bases[slot] || (this.bases[slot] = { c: mk(1, 1) });
    if (o.key !== key) {
      const src = this.source(doc);
      if (o.c.width !== G.w || o.c.height !== G.h) { o.c.width = G.w; o.c.height = G.h; }
      const x = o.c.getContext('2d'); x.setTransform(1, 0, 0, 1, 0, 0); x.fillStyle = '#fff'; x.fillRect(0, 0, G.w, G.h);
      x.imageSmoothingQuality = 'high'; x.setTransform(G.M); x.drawImage(src, 0, 0); x.setTransform(1, 0, 0, 1, 0, 0); o.key = key;
    }
    return o;
  }

  /* Where a local edit applies, as an alpha mask. Brush strokes are added as they are painted. */
  mask(lo, G, slot) {
    const k = Math.min(1, 1024 / Math.max(G.w, G.h)), w = Math.max(1, Math.round(G.w * k)), h = Math.max(1, Math.round(G.h * k));
    const M = new DOMMatrix().scale(w / G.w, h / G.h).multiply(G.M), id = lo.id + slot;
    const gk = [w, h, M.a, M.b, M.c, M.d, M.e, M.f].map((v) => v.toFixed(4)).join();
    let e = this.masks.get(id);
    if (!e) { e = { c: mk(w, h) }; this.masks.set(id, e); }
    const x = e.c.getContext('2d');
    if (lo.type === 'brush' || lo.type === 'subject') {
      if (lo.type === 'subject' && e.inv !== !!lo.invert) { e.ref = null; e.inv = !!lo.invert; }
      if (e.gk !== gk || e.ref !== lo.strokes || lo.strokes.length < e.n) { e.c.width = w; e.c.height = h; e.gk = gk; e.ref = lo.strokes; e.n = 0; e.p = 0; if (lo.type === 'subject' && this.subject) this.matte(x, M, lo.invert); }
      x.setTransform(M); stamp(x, e, lo.strokes);
      x.globalCompositeOperation = 'source-over';
    } else {
      const key = gk + JSON.stringify([lo.x, lo.y, lo.r, lo.x2, lo.y2, lo.feather, lo.invert]);
      if (e.key !== key) {
        e.key = key; e.c.width = w; e.c.height = h; x.setTransform(M);
        const f = clamp(lo.feather / 100, .02, 1), out = lo.type === 'radial';
        const g = out ? x.createRadialGradient(lo.x, lo.y, lo.r * (1 - f), lo.x, lo.y, lo.r) : x.createLinearGradient(lo.x, lo.y, lo.x2, lo.y2);
        const inv = !!lo.invert;
        for (let i = 0; i <= 8; i++) { const t = i / 8, a = 1 - t * t * (3 - 2 * t); g.addColorStop(t, `rgba(255,255,255,${inv ? 1 - a : a})`); }
        x.fillStyle = g; x.setTransform(1, 0, 0, 1, 0, 0); x.setTransform(M);
        const big = 4 * Math.max(this.src.width, this.src.height); x.fillRect(-big, -big, big * 3, big * 3);
      }
    }
    x.setTransform(1, 0, 0, 1, 0, 0);
    return e.c;
  }

  /* Draw the subject's shape (or everything but it) through matrix M. */
  matte(x, M, invert) {
    const s = this.subject, k = this.src.width / s.width; x.setTransform(M); x.imageSmoothingQuality = 'high';
    if (invert) { x.fillStyle = '#fff'; x.fillRect(-1, -1, this.src.width + 2, this.src.height + 2); x.globalCompositeOperation = 'destination-out'; }
    x.scale(k, this.src.height / s.height); x.drawImage(s, 0, 0); x.globalCompositeOperation = 'source-over';
  }

  /* A picture layer with its background removed and rubbed-out parts hidden. */
  layer(L) {
    const im = this.images.get(L.img); if (!im) return null; if (!(L.cut && im.matte) && !L.strokes.length) return im.c;
    let e = this.comps.get(L.id); if (!e) { e = { c: mk(im.c.width, im.c.height), m: mk(im.c.width / 2, im.c.height / 2) }; this.comps.set(L.id, e); }
    const pts = L.strokes.length ? L.strokes.at(-1).pts.length : 0, key = [L.cut, L.strokes.length, pts].join();
    if (e.key === key && e.ref === L.strokes) return e.c;
    const m = e.m.getContext('2d');
    if (e.ref !== L.strokes || L.strokes.length < e.n || e.cut !== L.cut) { m.setTransform(1, 0, 0, 1, 0, 0); m.clearRect(0, 0, e.m.width, e.m.height); if (L.cut && im.matte) m.drawImage(im.matte, 0, 0, e.m.width, e.m.height); else { m.fillStyle = '#fff'; m.fillRect(0, 0, e.m.width, e.m.height); } e.ref = L.strokes; e.n = 0; e.p = 0; e.cut = L.cut; }
    m.setTransform(.5, 0, 0, .5, 0, 0); stamp(m, e, L.strokes); e.key = key;
    const x = e.c.getContext('2d'); x.clearRect(0, 0, e.c.width, e.c.height); x.drawImage(im.c, 0, 0); x.globalCompositeOperation = 'destination-in'; x.imageSmoothingQuality = 'high'; x.drawImage(e.m, 0, 0, e.c.width, e.c.height); x.globalCompositeOperation = 'source-over'; return e.c;
  }
  drawLayer(x, L, G, F) {
    const c = this.layer(L); if (!c || L.hide) return; const p = G.M.transformPoint({ x: L.x, y: L.y }), w = L.w * G.scale, h = w * c.height / c.width;
    x.save(); x.translate(p.x + F.x, p.y + F.y); x.rotate(L.rot * Math.PI / 180); if (L.flip) x.scale(-1, 1); x.globalAlpha = L.op / 100; x.globalCompositeOperation = L.blend; x.imageSmoothingQuality = 'high';
    if (L.shadow && L.blend === 'source-over') { x.shadowColor = 'rgba(0,0,0,.5)'; x.shadowBlur = w * .05; x.shadowOffsetY = w * .02; } x.drawImage(c, -w / 2, -h / 2, w, h); x.restore();
  }

  /* Picture plus border: overall size and where the photo sits in it. */
  frame(doc, w, h) {
    const f = doc.frame, L = Math.max(w, h), m = Math.round(L * f.size / 400); let W = w + m * 2, H = h + m * 2, top = m;
    if (f.card) { const b = Math.round(L * .13) + m; H += b - m; }
    const r = /^(\d+):(\d+)$/.exec(f.ratio);
    if (r) { const R = r[1] / r[2]; if (W / H < R) W = Math.round(H * R); else { const nh = Math.round(W / R); top += Math.round((nh - H) / 2); H = nh; } }
    return { W, H, x: Math.round((W - w) / 2), y: top, w, h };
  }

  /* o: long (longest side of the photo part), full (ignore the crop), slot, tint (show this mask), bare (no overlays), out (canvas) */
  draw(doc, o = {}) {
    const slot = o.slot || 'view', G = geometry(doc, this.src.width, this.src.height, o.long, o.full);
    const base = this.base(doc, G, slot), masks = doc.locals.map((lo) => (Object.values(lo.v).some(Boolean) || o.tint === lo.id ? this.mask(lo, G, slot) : null));
    const b = doc.blur, bc = b.x === null ? { x: G.w / 2, y: G.h / 2 } : G.M.transformPoint({ x: b.x, y: b.y });
    const img = this.gl.render(base.c, base.key + slot, doc, masks, [bc.x / G.w, bc.y / G.h]);
    const F = o.full || o.bare ? { W: G.w, H: G.h, x: 0, y: 0, w: G.w, h: G.h } : this.frame(doc, G.w, G.h);
    const out = o.out || mk(F.W, F.H); if (out.width !== F.W || out.height !== F.H) { out.width = F.W; out.height = F.H; }
    const x = out.getContext('2d'); x.setTransform(1, 0, 0, 1, 0, 0); x.globalAlpha = 1;
    if (F.W !== F.w || F.H !== F.h) this.border(x, doc, F, img);
    let pic = img; const see = doc.cut.on && this.subject && !o.full;
    if (see) { // main photo without its background
      pic = this.cutC = this.cutC || mk(1, 1); pic.width = G.w; pic.height = G.h; const y = pic.getContext('2d'); this.matte(y, G.M, false); y.setTransform(1, 0, 0, 1, 0, 0); y.globalCompositeOperation = 'source-in'; y.drawImage(img, 0, 0);
      if (F.W !== F.w || F.H !== F.h) x.clearRect(F.x, F.y, F.w, F.h); else x.clearRect(0, 0, out.width, out.height);
      if (doc.cut.fill === 'blur') { x.save(); x.beginPath(); x.rect(F.x, F.y, F.w, F.h); x.clip(); this.soft(x, F, img); x.restore(); } else if (doc.cut.fill !== 'none') { x.fillStyle = doc.cut.fill; x.fillRect(F.x, F.y, F.w, F.h); }
      for (const L of doc.layers) if (L.behind) clipped(x, F, () => this.drawLayer(x, L, G, F));
    }
    x.drawImage(pic, F.x, F.y); if (pic !== img) pic.width = pic.height = 1;
    if (o.tint) { const i = doc.locals.findIndex((l) => l.id === o.tint); if (masks[i]) x.drawImage(this.tinted(masks[i]), F.x, F.y, F.w, F.h); }
    if (!o.bare && !o.full) {
      clipped(x, F, () => { for (const L of doc.layers) if (!(L.behind && see)) this.drawLayer(x, L, G, F); });
      x.save(); x.beginPath(); x.rect(F.x, F.y, F.w, F.h); x.clip(); for (const s of doc.strokes) stroke(x, s, G, F); x.restore();
      for (const t of doc.texts) if (t.id !== o.hideText) text(x, t, G, F);
    }
    return { canvas: out, G, F };
  }
  tinted(m) { const c = this.tint = this.tint || mk(1, 1); c.width = m.width; c.height = m.height; const x = c.getContext('2d'); x.drawImage(m, 0, 0); x.globalCompositeOperation = 'source-in'; x.fillStyle = 'rgba(226,40,60,.5)'; x.fillRect(0, 0, c.width, c.height); return c; }
  border(x, doc, F, img) {
    if (doc.frame.color !== 'blur') { x.fillStyle = doc.frame.color; x.fillRect(0, 0, F.W, F.H); return; }
    this.soft(x, F, img);
  }
  soft(x, F, img) {
    // Soft copy of the photo: shrink to a few pixels, then scale up in steps
    let c = mk(24, Math.max(4, 24 * F.H / F.W)), g = c.getContext('2d'); const k = Math.max(c.width / F.w, c.height / F.h);
    g.imageSmoothingQuality = 'high'; g.drawImage(img, (c.width - F.w * k) / 2, (c.height - F.h * k) / 2, F.w * k, F.h * k);
    for (let i = 0; i < 3; i++) { const n = mk(c.width * 3, c.height * 3), y = n.getContext('2d'); y.imageSmoothingQuality = 'high'; y.drawImage(c, 0, 0, n.width, n.height); c = n; }
    x.imageSmoothingQuality = 'high'; x.drawImage(c, 0, 0, F.W, F.H); x.fillStyle = 'rgba(0,0,0,.18)'; x.fillRect(0, 0, F.W, F.H);
  }

  /* Full-size export. scale 0..1 of the original resolution. */
  exportSize(doc, scale = 1) {
    const g = geometry(doc, this.src.width, this.src.height), f = this.frame(doc, g.w, g.h);
    const lim = Math.min(1, this.gl.max / Math.max(f.W, f.H), Math.sqrt(MAX_AREA / (f.W * f.H)) * .999);
    const long = Math.max(16, Math.floor(Math.max(g.w, g.h) * Math.min(lim, 1) * scale)), g2 = geometry(doc, this.src.width, this.src.height, long);
    const f2 = this.frame(doc, g2.w, g2.h); return { long, w: f2.W, h: f2.H };
  }
  /* Is anything see-through in the result? */
  clear(doc) { return doc.cut.on && !!this.subject && doc.cut.fill === 'none'; }
  async export(doc, { scale = 1, mime = 'image/jpeg', quality = .92 } = {}) {
    const r = this.draw(doc, { long: this.exportSize(doc, scale).long, slot: 'export' });
    if (this.gl.lost || this.gl.gl.isContextLost()) throw new Error('The phone ran out of graphics memory. Try a smaller size.');
    if (mime === 'image/jpeg' && this.clear(doc)) { const x = r.canvas.getContext('2d'); x.setTransform(1, 0, 0, 1, 0, 0); x.globalCompositeOperation = 'destination-over'; x.fillStyle = '#fff'; x.fillRect(0, 0, r.canvas.width, r.canvas.height); x.globalCompositeOperation = 'source-over'; }
    const blob = await new Promise((res) => r.canvas.toBlob(res, mime, quality));
    const size = { w: r.canvas.width, h: r.canvas.height };
    r.canvas.width = r.canvas.height = 1; this.drop('export'); this.gl.trim();
    if (!blob) throw new Error('The phone could not create the file. Try a smaller size.');
    return { blob, ...size };
  }
  drop(slot) { if (this.bases && this.bases[slot]) { this.bases[slot].c.width = 1; delete this.bases[slot]; } for (const [k, e] of this.masks) if (k.endsWith(slot)) { e.c.width = 1; this.masks.delete(k); } }
}

function clipped(x, F, fn) { x.save(); x.beginPath(); x.rect(F.x, F.y, F.w, F.h); x.clip(); fn(); x.restore(); }

function stroke(x, s, G, F) {
  const P = s.pts.map(([a, b]) => { const p = G.M.transformPoint({ x: a, y: b }); return [p.x + F.x, p.y + F.y]; }), w = Math.max(1, s.w * G.scale), a = P[0], z = P[P.length - 1];
  x.save(); x.lineCap = x.lineJoin = 'round'; x.lineWidth = w; x.strokeStyle = x.fillStyle = s.color; x.globalAlpha = s.kind === 'marker' ? .45 : 1;
  if (s.kind === 'marker') x.globalCompositeOperation = 'multiply';
  x.beginPath();
  if (s.kind === 'arrow') {
    const an = Math.atan2(z[1] - a[1], z[0] - a[0]), L = Math.min(w * 5, Math.hypot(z[0] - a[0], z[1] - a[1]) * .6);
    x.moveTo(a[0], a[1]); x.lineTo(z[0], z[1]); for (const d of [2.55, -2.55]) { x.moveTo(z[0], z[1]); x.lineTo(z[0] + Math.cos(an + d) * L, z[1] + Math.sin(an + d) * L); } x.stroke();
  } else if (s.kind === 'box') { x.rect(Math.min(a[0], z[0]), Math.min(a[1], z[1]), Math.abs(z[0] - a[0]), Math.abs(z[1] - a[1])); x.stroke(); } else if (s.kind === 'circle') { x.ellipse((a[0] + z[0]) / 2, (a[1] + z[1]) / 2, Math.abs(z[0] - a[0]) / 2, Math.abs(z[1] - a[1]) / 2, 0, 0, 7); x.stroke(); } else if (P.length < 2) { x.arc(a[0], a[1], w / 2, 0, 7); x.fill(); } else {
    x.moveTo(a[0], a[1]); for (let i = 1; i < P.length - 1; i++) x.quadraticCurveTo(P[i][0], P[i][1], (P[i][0] + P[i + 1][0]) / 2, (P[i][1] + P[i + 1][1]) / 2); x.lineTo(z[0], z[1]); x.stroke();
  }
  x.restore();
}

const meas = mk(1, 1).getContext('2d');
/* Size of a text block in photo pixels. */
export function textBox(t) { const f = font(t, 100); meas.font = f.css; const L = (t.s || ' ').split('\n'); return { w: Math.max(...L.map((l) => meas.measureText(l).width)) * t.size / 100, h: L.length * f.lh * t.size / 100 }; }
const ink = (hex) => { const n = parseInt(hex.slice(1), 16); return (n >> 16) * .3 + (n >> 8 & 255) * .59 + (n & 255) * .11 > 150 ? '#111111' : '#ffffff'; };
function text(x, t, G, F) {
  const p = G.M.transformPoint({ x: t.x, y: t.y }), px = t.size * G.scale, f = font(t, px), L = t.s.split('\n'), B = textBox(t), w = B.w * G.scale, h = B.h * G.scale;
  x.save(); x.translate(p.x + F.x, p.y + F.y); x.rotate(t.rot * Math.PI / 180); x.globalAlpha = (t.op ?? 100) / 100;
  if (t.style === 'box') { x.fillStyle = t.color; const m = px * .3; x.beginPath(); x.rect(-w / 2 - m, -h / 2 - m * .45, w + m * 2, h + m * .9); x.fill(); }
  x.font = f.css; x.textBaseline = 'middle'; x.textAlign = t.align; const ax = t.align === 'left' ? -w / 2 : t.align === 'right' ? w / 2 : 0;
  L.forEach((l, i) => {
    const y = -h / 2 + f.lh * (i + .5);
    if (t.style === 'shadow') { x.shadowColor = 'rgba(0,0,0,.55)'; x.shadowBlur = px * .18; x.shadowOffsetY = px * .04; }
    if (t.style === 'outline') { x.lineJoin = 'round'; x.lineWidth = px * .14; x.strokeStyle = ink(t.color); x.strokeText(l, ax, y); }
    x.fillStyle = t.style === 'box' ? ink(t.color) : t.color; x.fillText(l, ax, y);
  });
  x.restore();
}
