// Title painting: fonts, wrapping, background boxes, text styles (neon, 3D, chrome...) and entrance animations.
// Used by the engine for preview and export, and by the text panel for its style previews.
import { FONTS, anim } from './model.js';

const ease = (k) => 1 - Math.pow(1 - k, 3);
const back = (k) => { const c1 = 1.70158, c3 = c1 + 1; return 1 + c3 * Math.pow(k - 1, 3) + c1 * Math.pow(k - 1, 2); };
const hash = (n) => { const s = Math.sin(n * 127.1 + 311.7) * 43758.5453; return s - Math.floor(s); };

// Entry and exit animation for titles, shapes and stickers.
export function entry(name, local, dur, H) {
  const inK = Math.min(1, local / .4), outK = Math.min(1, Math.max(0, dur - local) / .3);
  let alpha = 1, sc = 1, dy = 0;
  if (name === 'fade') alpha = Math.min(inK, outK);
  else if (name === 'pop') { sc = inK < 1 ? back(inK) : 1; alpha = Math.min(1, inK * 2) * outK; }
  else if (name === 'slide') { dy = (1 - ease(inK)) * H * .06; alpha = inK * outK; }
  else if (name === 'type' || name === 'lower') alpha = outK;
  else if (name === 'bounce') { const k = Math.min(1, local / .7); dy = -H * .09 * Math.abs(Math.cos(k * Math.PI * 2.5)) * Math.pow(1 - k, 1.6); alpha = Math.min(1, local / .12) * outK; }
  else if (name === 'zoom') { const k = Math.min(1, local / .5); sc = 2.4 - 1.4 * ease(k); alpha = Math.min(1, k * 1.5) * outK; }
  else if (name === 'flicker') { alpha = local < .9 ? (hash(Math.floor(local * 22)) > .42 ? 1 : .12) : 1; alpha *= outK; }
  else if (name === 'wave') alpha = Math.min(inK, outK);
  return { alpha, sc, dy, inK, outK };
}

// Fonts are bundled; the first time one is drawn it may still be loading, so ask the caller to redraw.
const fontState = new Map();
export function fontCss(id, size) { return (FONTS.find((f) => f.id === id) || FONTS[0]).css.replace('{s}', Math.max(1, Math.round(size))); }
export function ensureFont(css, onReady) {
  if (!document.fonts) return true;
  const k = css.replace(/\d+px/, '40px');
  const s = fontState.get(k);
  if (s === true) return true;
  if (!s) {
    let ok = false; try { ok = document.fonts.check(k); } catch (e) { ok = true; }
    if (ok) { fontState.set(k, true); return true; }
    fontState.set(k, document.fonts.load(k).then(() => { fontState.set(k, true); if (onReady) onReady(); }, () => fontState.set(k, true)));
  }
  return false;
}

function roundRect(ctx, x, y, w, h, r) {
  r = Math.max(0, Math.min(r, h / 2, w / 2)); ctx.beginPath();
  ctx.moveTo(x + r, y); ctx.arcTo(x + w, y, x + w, y + h, r); ctx.arcTo(x + w, y + h, x, y + h, r);
  ctx.arcTo(x, y + h, x, y, r); ctx.arcTo(x, y, x + w, y, r); ctx.closePath();
}
function shade(hex, k) {
  const n = parseInt((hex || '#000000').slice(1, 7), 16); const f = (v) => Math.max(0, Math.min(255, Math.round(v * k)));
  return `rgb(${f(n >> 16 & 255)},${f(n >> 8 & 255)},${f(n & 255)})`;
}

// Paints one text clip. ctx is in frame pixels (W x H). Returns nothing.
export function paintText(ctx, c, local, W, H, onFont) {
  const en = entry(c.anim, local, c.duration, H);
  let txt = c.text;
  if (c.anim === 'type') txt = c.text.slice(0, Math.ceil(c.text.length * Math.min(1, local / Math.max(.6, c.text.length * .05))));
  const size = Math.max(1, anim(c, 'size', local) / 100 * H);
  const font = fontCss(c.font, size);
  ensureFont(font, onFont);
  ctx.save();
  ctx.globalAlpha = Math.max(0, en.alpha * anim(c, 'opacity', local));
  ctx.translate(anim(c, 'x', local) * W, anim(c, 'y', local) * H + en.dy); ctx.rotate((anim(c, 'rotate', local) || 0) * Math.PI / 180); ctx.scale(en.sc, en.sc);
  ctx.font = font; ctx.textAlign = c.align; ctx.textBaseline = 'middle'; ctx.lineJoin = 'round';
  // Wrap to about 94% of the room on screen so long titles and captions never run off the edge.
  const ax = anim(c, 'x', local), room = c.align === 'left' ? 1 - ax : c.align === 'right' ? ax : 2 * Math.min(ax, 1 - ax);
  const maxW = Math.max(W * .3, W * room * .94) / Math.max(.2, en.sc), lines = [];
  for (const para of txt.split('\n')) {
    let cur = '';
    for (const w of para.split(' ')) { const t2 = cur ? cur + ' ' + w : w; if (cur && ctx.measureText(t2).width > maxW) { lines.push(cur); cur = w; } else cur = t2; }
    lines.push(cur);
  }
  const lh = size * 1.18;
  const widths = lines.map((l) => ctx.measureText(l).width), mw = Math.max(1, ...widths);
  const y0 = -(lines.length - 1) * lh / 2;
  const left = (w) => (c.align === 'center' ? -w / 2 : c.align === 'right' ? -w : 0);
  if (c.bg && c.bg !== 'none') {
    const pad = size * .35, bx = left(mw);
    let bw = mw + pad * 2;
    if (c.anim === 'lower') bw *= ease(en.inK);
    ctx.fillStyle = c.bgColor;
    roundRect(ctx, bx - pad, y0 - lh / 2 - pad * .4, bw, lines.length * lh + pad * .8, c.bg === 'pill' ? size * .6 : size * .12);
    ctx.fill();
  }
  const st = c.style || 'plain', c2 = c.c2 || '#20d5ec';
  const top = y0 - lh / 2, bottom = y0 + (lines.length - .5) * lh;
  const vgrad = (stops) => { const g = ctx.createLinearGradient(0, top + lh * .15, 0, bottom - lh * .15); stops.forEach(([o, col]) => g.addColorStop(o, col)); return g; };
  const lineGrad = (y, w, a, b) => { const x = left(w); const g = ctx.createLinearGradient(x, y, x + w, y); g.addColorStop(0, a); g.addColorStop(1, b); return g; };
  const draw = (l, x, y, fn) => {
    if (c.anim === 'wave') {
      let cx = x + left(ctx.measureText(l).width); const al = ctx.textAlign; ctx.textAlign = 'left';
      [...l].forEach((ch, i) => { fn(ch, cx, y + Math.sin(local * 6 - i * .55) * size * .14); cx += ctx.measureText(ch).width; });
      ctx.textAlign = al;
    } else fn(l, x, y);
  };
  lines.forEach((l, i) => {
    const y = y0 + i * lh, w = widths[i];
    const fill = (style) => draw(l, 0, y, (s, x, yy) => { ctx.fillStyle = style; ctx.fillText(s, x, yy); });
    const stroke = (style, lw) => draw(l, 0, y, (s, x, yy) => { ctx.strokeStyle = style; ctx.lineWidth = lw; ctx.strokeText(s, x, yy); });
    const at = (dx, dy, style) => draw(l, 0, y, (s, x, yy) => { ctx.fillStyle = style; ctx.fillText(s, x + dx, yy + dy); });
    switch (st) {
      case 'neon': {
        ctx.shadowColor = c2;
        for (const b of [.9, .45, .18]) { ctx.shadowBlur = size * b; fill(c2); }
        ctx.shadowBlur = size * .06; ctx.shadowColor = '#ffffff'; fill(c.color);
        break;
      }
      case '3d': {
        const d = Math.max(2, Math.round(size * .11));
        for (let k = d; k >= 1; k--) at(k * .75, k * .75, shade(c2, .55 + .45 * (1 - k / d)));
        fill(c.color); stroke('rgba(0,0,0,.35)', Math.max(1, size * .015));
        break;
      }
      case 'chrome': case 'gold': {
        const stops = st === 'chrome' ? [[0, '#ffffff'], [.42, '#dfe6ee'], [.5, '#5d6877'], [.56, '#aeb9c6'], [1, '#ffffff']]
          : [[0, '#fff7c9'], [.4, '#f7c948'], [.5, '#9a6a12'], [.6, '#f2bf4a'], [1, '#fff1a8']];
        ctx.shadowColor = 'rgba(0,0,0,.5)'; ctx.shadowBlur = size * .12; ctx.shadowOffsetY = size * .05;
        stroke(c2, size * .1); ctx.shadowColor = 'transparent';
        fill(vgrad(stops)); stroke('rgba(255,255,255,.55)', Math.max(1, size * .012));
        break;
      }
      case 'gradient': fill(lineGrad(y, w, c.color, c2)); break;
      case 'retro': {
        at(size * .07, size * .07, c2); stroke('#ffffff', size * .05);
        fill(vgrad([[0, '#fff36b'], [.5, '#ff6ec7'], [1, '#7c3aed']]));
        break;
      }
      case 'glitch': {
        const j = Math.floor(local * 12), dx = size * (.035 + hash(j) * .04);
        ctx.globalCompositeOperation = 'lighter';
        at(-dx, 0, c2); at(dx, hash(j + 3) * size * .02, '#ff2b5e');
        ctx.globalCompositeOperation = 'source-over';
        fill(c.color);
        // a torn slice
        const sy = y - lh / 2 + hash(j + 7) * lh, sh = lh * (.08 + hash(j + 9) * .12);
        ctx.save(); ctx.beginPath(); ctx.rect(-W, sy, W * 2, sh); ctx.clip(); ctx.clearRect(-W, sy, W * 2, sh); at((hash(j + 5) - .5) * size * .3, 0, c.color); ctx.restore();
        break;
      }
      case 'outline': stroke(c.color, Math.max(1.5, size * .055)); break;
      case 'sticker': {
        ctx.shadowColor = 'rgba(0,0,0,.45)'; ctx.shadowBlur = size * .15; ctx.shadowOffsetY = size * .06;
        stroke(c2, size * .3); ctx.shadowColor = 'transparent'; fill(c.color);
        break;
      }
      case 'long': {
        const n = Math.round(size * .5);
        for (let k = n; k >= 1; k -= Math.max(1, Math.round(n / 40))) { ctx.globalAlpha *= 1; at(k, k, c2); }
        fill(c.color);
        break;
      }
      case 'comic': at(size * .08, size * .08, c2); stroke(c2, size * .16); fill(c.color); break;
      case 'fire': {
        ctx.shadowColor = '#ff7a1a'; ctx.shadowBlur = size * .45; fill(c2);
        ctx.shadowBlur = size * .12; ctx.shadowColor = '#ffd24d';
        fill(vgrad([[0, '#fff7b0'], [.45, '#ffb21a'], [1, c2]]));
        break;
      }
      case 'highlight': {
        const x = left(w); ctx.fillStyle = c2; ctx.globalAlpha *= .92;
        ctx.save(); ctx.transform(1, 0, -.12, 1, 0, 0); ctx.fillRect(x - size * .18, y - size * .42, w + size * .36, size * .84); ctx.restore();
        ctx.globalAlpha /= .92; fill(c.color);
        break;
      }
      default: {
        if (c.shadow) { ctx.shadowColor = 'rgba(0,0,0,.55)'; ctx.shadowBlur = size * .18; ctx.shadowOffsetY = size * .05; }
        if (c.outline) { stroke('#000', size * .1); }
        fill(c.color);
      }
    }
    ctx.shadowColor = 'transparent'; ctx.shadowBlur = 0; ctx.shadowOffsetY = 0;
  });
  ctx.restore();
}
