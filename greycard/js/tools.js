/* The tools. Each has panel(A) for its controls and, if it works on the photo itself, stage(A). */
import { LOOKS, HUES, HUE_CSS, newDoc, clamp, uid, turn, mirror, geometry, curveTable } from './doc.js';
import { TEXT_FONTS, BLENDS, textBox, mk } from './render.js';
import { findSources } from './heal.js';
import { el, row, btn, chips, swatches, params, ruler } from './controls.js';

const INKS = [['#ffffff', 'White'], ['#111111', 'Black'], ['#777777', 'Grey'], ['#af363c', 'Red'], ['#d67e2c', 'Orange'], ['#e7c71f', 'Yellow'], ['#469449', 'Green'], ['#0885a1', 'Cyan'], ['#383d96', 'Blue'], ['#bb5695', 'Magenta']];
const adj = (A, key, label, min = -100) => ({ label, min, max: 100, get: () => A.doc.adj[key] || 0, set: (v) => { A.doc.adj[key] = v; A.redraw(); } });
const prop = (A, o, key, label, min, max, def, x = {}) => ({ label, min, max, def, get: () => Math.round(o()[key]), set: (v) => { o()[key] = v; A.redraw(); }, ...x });
const near = (p, q, r = 26) => Math.hypot(p.x - q.x, p.y - q.y) < r;
const knob = (p, r = 9) => `<circle cx="${p.x}" cy="${p.y}" r="${r}" fill="#fff" stroke="#111" stroke-width="2"/>`;
const line = (d, extra = '') => `<path d="${d}" fill="none" stroke="#111" stroke-width="3.500" stroke-opacity=".6"/><path d="${d}" fill="none" stroke="#fff" stroke-width="1.500" ${extra}/>`;
const centre = (A) => { const s = A.stage, r = s.rect(); return s.toPhoto({ x: r.x + r.w / 2, y: r.y + r.h / 2 }); };

/* ---------- Crop ---------- */
const RATIOS = ['free', 'orig', '1:1', '4:5', '3:4', '2:3', '9:16', '16:9'];
const frameSize = (A) => geometry(A.doc, A.r.src.width, A.r.src.height);
function ratioOf(A) { const g = A.doc.geo; if (g.ratio === 'free') return 0; if (g.ratio === 'orig') { const f = frameSize(A); return f.W / f.H; } const [a, b] = g.ratio.split(':'); return a / b; }
function fitRatio(A) { const g = A.doc.geo, r = ratioOf(A); if (!r) return; const f = frameSize(A), k = r * f.H / f.W, c = g.crop, cx = c.x + c.w / 2, cy = c.y + c.h / 2; const h = Math.min(1, 1 / k), w = h * k; g.crop = { x: clamp(cx - w / 2, 0, 1 - w), y: clamp(cy - h / 2, 0, 1 - h), w, h }; }
const crop = {
  panel(A) {
    const g = () => A.doc.geo, act = (fn) => () => { fn(); A.commit(); A.panel(); A.redraw(); };
    return [
      row('scroll', btn('turn', 'Turn', act(() => turn(g()))), btn('fliph', 'Flip', act(() => mirror(g(), 'x'))), btn('flipv', 'Flip down', act(() => mirror(g(), 'y'))), btn('reset', 'Reset', act(() => { A.doc.geo = newDoc().geo; }))),
      chips([...RATIOS, ...(RATIOS.includes(g().ratio) ? [] : [g().ratio])].map((id) => ({ id, name: { free: 'Free', orig: 'Original' }[id] || id })), g().ratio, (id) => act(() => { g().ratio = id; fitRatio(A); })(), 'Shape'),
      ruler({ label: 'Straighten', min: -45, max: 45, unit: '°', step: .5, get: () => g().angle, set: (v) => { g().angle = v; A.redraw(); }, done: () => A.commit() }),
    ];
  },
  stage(A) {
    let h = null, c0, p0; const c = () => A.doc.geo.crop;
    const box = (s) => { const r = s.rect(), k = c(); return { x: r.x + k.x * r.w, y: r.y + k.y * r.h, w: k.w * r.w, h: k.h * r.h, r }; };
    return {
      full: true,
      hint: () => { const a = A.doc.geo.angle, f = frameSize(A); return `${Math.round(c().w * f.W)} × ${Math.round(c().h * f.H)}${a ? `, ${a}°` : ''}`; },
      overlay(s) {
        const b = box(s), { x, y, w, h: H } = b, X = x + w, Y = y + H; let t = '';
        for (const i of [1, 2]) t += `M${x + w * i / 3} ${y}V${Y}M${x} ${y + H * i / 3}H${X}`;
        const k = Math.min(24, w / 3, H / 3);
        return `<path fill-rule="evenodd" fill="#777" fill-opacity=".78" d="M${b.r.x - 1} ${b.r.y - 1}h${b.r.w + 2}v${b.r.h + 2}h${-b.r.w - 2}zM${x} ${y}V${Y}H${X}V${y}z"/><path d="${t}" stroke="#fff" stroke-opacity=".5" fill="none"/><path d="M${x} ${y}H${X}V${Y}H${x}z" stroke="#fff" fill="none" stroke-width="1.500"/><path d="M${x} ${y + k}V${y}H${x + k}M${X - k} ${y}H${X}V${y + k}M${X} ${Y - k}V${Y}H${X - k}M${x + k} ${Y}H${x}V${Y - k}" stroke="#fff" stroke-width="5" fill="none"/>`;
      },
      down(p, s) {
        const b = box(s), T = 30, l = Math.abs(p.x - b.x), r = Math.abs(p.x - b.x - b.w), t = Math.abs(p.y - b.y), d = Math.abs(p.y - b.y - b.h), inX = p.x > b.x - T && p.x < b.x + b.w + T, inY = p.y > b.y - T && p.y < b.y + b.h + T;
        h = { l: inY && l < T && l <= r, r: inY && r < T && r < l, t: inX && t < T && t <= d, b: inX && d < T && d < t };
        if (!h.l && !h.r && !h.t && !h.b) { if (!(inX && inY)) return (h = null, false); h.move = true; }
        c0 = { ...c() }; p0 = p; return true;
      },
      move(p, s) {
        if (!h) return; const r = s.rect(), dx = (p.x - p0.x) / r.w, dy = (p.y - p0.y) / r.h, g = A.doc.geo, MIN = .06;
        if (h.move) { g.crop = { ...c0, x: clamp(c0.x + dx, 0, 1 - c0.w), y: clamp(c0.y + dy, 0, 1 - c0.h) }; return; }
        let x1 = c0.x, y1 = c0.y, x2 = c0.x + c0.w, y2 = c0.y + c0.h;
        if (h.l) x1 = clamp(x1 + dx, 0, x2 - MIN); if (h.r) x2 = clamp(x2 + dx, x1 + MIN, 1); if (h.t) y1 = clamp(y1 + dy, 0, y2 - MIN); if (h.b) y2 = clamp(y2 + dy, y1 + MIN, 1);
        const R = ratioOf(A);
        if (R) { // keep the shape; the opposite corner (or side) stays put
          const f = frameSize(A), k = R * f.H / f.W; let w = x2 - x1, H = y2 - y1; if (!h.l && !h.r) w = H * k; else H = w / k;
          const mw = h.l ? x2 : h.r ? 1 - x1 : 2 * Math.min(c0.x + c0.w / 2, 1 - c0.x - c0.w / 2), mh = h.t ? y2 : h.b ? 1 - y1 : 2 * Math.min(c0.y + c0.h / 2, 1 - c0.y - c0.h / 2);
          w = Math.min(w, mw, mh * k); H = w / k;
          if (h.l) x1 = x2 - w; else if (h.r) x2 = x1 + w; else { x1 = c0.x + c0.w / 2 - w / 2; x2 = x1 + w; } if (h.t) y1 = y2 - H; else if (h.b) y2 = y1 + H; else { y1 = c0.y + c0.h / 2 - H / 2; y2 = y1 + H; }
        }
        g.crop = { x: x1, y: y1, w: x2 - x1, h: y2 - y1 };
      },
      up() { h = null; A.commit(); }, cancel() { if (h) A.doc.geo.crop = c0; h = null; },
    };
  },
};

/* ---------- Looks ---------- */
const looks = {
  panel(A) {
    const list = el('div', { class: 'row scroll looks', role: 'group', 'aria-label': 'Looks' }), amt = el('div');
    const strength = () => amt.replaceChildren(A.doc.look.id === 'none' ? el('p', { class: 'msg' }, 'Pick a look, then set how strong it is. You can still change everything else.') : ruler({ label: 'Strength', min: 0, max: 100, def: 100, get: () => A.doc.look.amt, set: (v) => { A.doc.look.amt = v; A.redraw(); }, done: () => A.commit() }));
    const tiny = { ...A.doc, texts: [], strokes: [], locals: [], blur: { ...A.doc.blur, type: 'none' } };
    for (const L of LOOKS) {
      const c = mk(148, 148), d = A.r.draw({ ...tiny, look: { id: L.id, amt: 100 } }, { long: 220, slot: 'look', bare: true, out: A.ui.lookC || (A.ui.lookC = mk(1, 1)) }).canvas, k = Math.max(148 / d.width, 148 / d.height), x = c.getContext('2d'); x.imageSmoothingQuality = 'high'; x.drawImage(d, (148 - d.width * k) / 2, (148 - d.height * k) / 2, d.width * k, d.height * k);
      const b = el('button', { type: 'button', class: 'look', 'aria-pressed': String(A.doc.look.id === L.id), onclick: () => { if (A.doc.look.id !== L.id) A.doc.look = { id: L.id, amt: 100 }; for (const o of list.children) o.setAttribute('aria-pressed', String(o === b)); strength(); A.commit(); A.redraw(); } }, c, L.name); list.append(b);
    }
    strength();
    const cp = A.copied(); return [row('scroll', btn('looks', 'My presets', () => A.presets()), btn('copy', 'Copy edits', () => A.copyEdits()), btn('check', 'Paste edits', () => A.paste(cp), { disabled: !cp })), list, amt];
  },
};

/* ---------- Light, Colour, Detail ---------- */
function sampleSmall(A, n = 72) { const b = A.r.bases.view.c, k = n / Math.max(b.width, b.height), c = mk(b.width * k, b.height * k), x = c.getContext('2d', { willReadFrequently: true }); x.imageSmoothingQuality = 'high'; x.drawImage(b, 0, 0, c.width, c.height); return x.getImageData(0, 0, c.width, c.height).data; }
function autoLight(A) {
  const d = sampleSmall(A), l = []; for (let i = 0; i < d.length; i += 4) l.push((d[i] * .2126 + d[i + 1] * .7152 + d[i + 2] * .0722) / 255); l.sort((a, b) => a - b); const q = (p) => l[Math.floor((l.length - 1) * p)];
  const lo = q(.01), mid = q(.5), hi = q(.99), a = A.doc.adj, set = (k, v) => { a[k] = Math.round(clamp(v, -60, 60)); };
  const ev = clamp(2.2 * Math.log2(.45 / Math.max(.06, mid)) * .42, -.7, .9); set('exposure', ev * 50); set('highlights', hi > .9 ? -18 - Math.max(0, ev) * 40 : 0); set('whites', (.96 - Math.min(1, hi * 2 ** (ev / 2.2))) * 170); set('shadows', q(.2) < .2 ? 22 : 6); set('blacks', -lo * 230); set('contrast', clamp((.62 - (q(.9) - q(.1))) * 45, -8, 26)); set('vibrance', 14);
}
const light = { panel: (A) => { const P = params('light', [adj(A, 'exposure', 'Exposure'), adj(A, 'contrast', 'Contrast'), adj(A, 'highlights', 'Highlights'), adj(A, 'shadows', 'Shadows'), adj(A, 'whites', 'Whites'), adj(A, 'blacks', 'Blacks'), adj(A, 'fade', 'Fade', 0)], () => A.commit());
  return [row('', btn('auto', 'Auto', () => { autoLight(A); P.refresh(); A.commit(); A.redraw(); }), btn('reset', 'Reset', () => { for (const k of ['exposure', 'contrast', 'highlights', 'shadows', 'whites', 'blacks', 'fade']) delete A.doc.adj[k]; P.refresh(); A.commit(); A.redraw(); })), P]; } };
const detail = { panel: (A) => params('detail', [adj(A, 'texture', 'Texture'), adj(A, 'clarity', 'Clarity'), adj(A, 'dehaze', 'Dehaze'), adj(A, 'sharpen', 'Sharpen', 0), adj(A, 'denoise', 'Reduce noise', 0), adj(A, 'grain', 'Grain', 0), adj(A, 'vignette', 'Vignette')], () => A.commit()) };
const colour = {
  panel(A) {
    const hue = A.ui.hue ?? -1, go = (i) => { A.ui.hue = i; A.ui.pick = false; A.panel(); A.redraw(); };
    const tabs = el('div', { class: 'row scroll', role: 'group', 'aria-label': 'What to change' }, btn('dropper', 'Pick a grey', () => { A.ui.pick = !A.ui.pick; A.ui.hue = -1; A.panel(); A.redraw(); }, { on: !!A.ui.pick }), btn(null, 'Whole photo', () => go(-1), { on: hue < 0 }),
      ...HUES.map((n, i) => el('button', { type: 'button', class: 'sw', 'aria-label': `${n}s only`, 'aria-pressed': String(i === hue), style: `--c:${HUE_CSS[i]}`, onclick: () => go(i) })));
    const P = hue < 0 ? params('colour', [adj(A, 'temp', 'Warmth'), adj(A, 'tint', 'Tint'), adj(A, 'vibrance', 'Vibrance'), adj(A, 'saturation', 'Saturation')], () => A.commit())
      : params('mixer', ['Hue', 'Saturation', 'Brightness'].map((label, j) => ({ label, min: -100, max: 100, get: () => A.doc.hsl[hue][j], set: (v) => { A.doc.hsl[hue][j] = v; A.redraw(); } })), () => A.commit());
    return [tabs, P];
  },
  stage: (A) => ({
    hint: () => (A.ui.pick ? 'Tap something that should be white or grey' : null),
    tap(p, s) {
      if (!A.ui.pick) return false; const r = s.rect(), b = A.r.bases.view.c, x = Math.round((p.x - r.x) / r.w * b.width), y = Math.round((p.y - r.y) / r.h * b.height); if (x < 0 || y < 0 || x >= b.width || y >= b.height) return true;
      const n = 11, d = b.getContext('2d').getImageData(clamp(x - 5, 0, Math.max(0, b.width - n)), clamp(y - 5, 0, Math.max(0, b.height - n)), n, n).data, m = [0, 0, 0]; let c = 0;
      for (let i = 0; i < d.length; i += 4) if (d[i + 3]) { for (let k = 0; k < 3; k++) m[k] += (d[i + k] / 255) ** 2.2; c++; }
      const L = m.map((v) => Math.log(Math.max(v / c, 1e-4))); if (Math.min(...m) / c < .004 || Math.min(...m) / c > .97) { A.toast('Too dark or too bright to read. Try another spot.'); return true; }
      A.doc.adj.temp = Math.round(clamp((L[2] - L[0]) / 2 / .35, -1, 1) * 100); A.doc.adj.tint = Math.round(clamp((L[1] - (L[0] + L[2]) / 2) / 2 / .15, -1, 1) * 100);
      A.ui.pick = false; A.commit(); A.panel(); A.toast('White balance set from that spot'); return true;
    },
  }),
};

/* ---------- Curves ---------- */
const curves = {
  panel(A) {
    const ch = A.ui.ch || 'm', W = 300, H = 150, P = 8, cv = () => A.doc.curves, X = (v) => P + v * (W - 2 * P), Y = (v) => H - P - v * (H - 2 * P), col = { m: '#161616', r: '#af363c', g: '#3c7f40', b: '#383d96' }[ch];
    const ns = 'http://www.w3.org/2000/svg', svg = document.createElementNS(ns, 'svg'); svg.setAttribute('viewBox', `0 0 ${W} ${H}`); svg.setAttribute('preserveAspectRatio', 'none'); svg.setAttribute('class', 'curve'); svg.setAttribute('role', 'img'); svg.setAttribute('aria-label', 'Tone curve. Drag to bend it.');
    const hist = new Float32Array(64), d = A.r.bases.view ? sampleSmall(A, 160) : []; for (let i = 0; i < d.length; i += 4) hist[Math.min(63, (ch === 'm' ? d[i] * .3 + d[i + 1] * .59 + d[i + 2] * .11 : d[i + 'rgb'.indexOf(ch)]) >> 2)]++; const top = [...hist].sort((a, b) => b - a)[3] || 1;
    const hp = `M${X(0)} ${Y(0)}${[...hist].map((v, i) => `L${X(i / 63)} ${Y(Math.min(1, v / top) * .8)}`).join('')}L${X(1)} ${Y(0)}z`;
    const draw = () => { const t = curveTable(cv()[ch]); let p = ''; for (let i = 0; i < 256; i += 3) p += `${i ? 'L' : 'M'}${X(i / 255)} ${Y(t[i])}`; svg.innerHTML = `<path d="${hp}" fill="#c9c9c5"/><path d="M${X(.25)} 0V${H}M${X(.5)} 0V${H}M${X(.75)} 0V${H}M${X(0)} ${Y(0)}L${X(1)} ${Y(1)}" stroke="#b0b0ac" fill="none" vector-effect="non-scaling-stroke"/><path d="${p}" stroke="${col}" stroke-width="2.500" fill="none" vector-effect="non-scaling-stroke"/>${cv()[ch].map((q) => `<path d="M${X(q[0])} ${Y(q[1])}h0" stroke="#fff" stroke-width="17" stroke-linecap="round" vector-effect="non-scaling-stroke"/><path d="M${X(q[0])} ${Y(q[1])}h0" stroke="${col}" stroke-width="13" stroke-linecap="round" vector-effect="non-scaling-stroke"/>`).join('')}`; };
    const pos = (e) => { const b = svg.getBoundingClientRect(); return [((e.clientX - b.left) / b.width * W - P) / (W - 2 * P), 1 - ((e.clientY - b.top) / b.height * H - P) / (H - 2 * P), b]; }; let on = -1;
    svg.addEventListener('pointerdown', (e) => {
      svg.setPointerCapture(e.pointerId); const [x, y, b] = pos(e), pts = cv()[ch]; let bd = 26; on = -1; pts.forEach((q, i) => { const D = Math.hypot((q[0] - x) * b.width, (q[1] - y) * b.height); if (D < bd) { bd = D; on = i; } });
      if (on < 0 && pts.length < 8 && x > .03 && x < .97) { on = pts.findIndex((q) => q[0] > x); if (on < 1) on = pts.length - 1; pts.splice(on, 0, [x, clamp(y, 0, 1)]); } draw(); A.redraw();
    });
    svg.addEventListener('pointermove', (e) => { if (on < 0) return; const [x, y] = pos(e), pts = cv()[ch], last = pts.length - 1; if (on > 0 && on < last && (y < -.3 || y > 1.3)) { pts.splice(on, 1); on = -1; A.commit(); } else pts[on] = [clamp(x, on ? pts[on - 1][0] + .03 : 0, on < last ? pts[on + 1][0] - .03 : 1), clamp(y, 0, 1)]; draw(); A.redraw(); });
    const end = () => { if (on >= 0) { on = -1; A.commit(); } }; svg.addEventListener('pointerup', end); svg.addEventListener('pointercancel', end); draw();
    return [row('', chips([{ id: 'm', name: 'All' }, { id: 'r', name: 'Red' }, { id: 'g', name: 'Green' }, { id: 'b', name: 'Blue' }], ch, (v) => { A.ui.ch = v; A.panel(); }, 'Channel'), btn('reset', 'Reset curve', () => { cv()[ch] = [[0, 0], [1, 1]]; A.commit(); draw(); A.redraw(); }, { bare: true })), svg];
  },
};

/* ---------- Grade: colour wheels ---------- */
const grade = {
  panel(A) {
    const g = () => A.doc.grade, Z = [['sh', 'Shadows'], ['mid', 'Midtones'], ['hi', 'Highlights']]; let P;
    const wheel = ([k, name]) => {
      const dot = el('i'), w = el('div', { class: 'wheel', role: 'slider', tabindex: 0, 'aria-label': `${name} colour`, 'aria-valuemin': 0, 'aria-valuemax': 100 }, dot);
      const show = () => { const [h, s] = g()[k], a = h * Math.PI / 180; dot.style.left = `${50 + Math.sin(a) * s / 2}%`; dot.style.top = `${50 - Math.cos(a) * s / 2}%`; w.setAttribute('aria-valuenow', s); w.setAttribute('aria-valuetext', `Hue ${h}°, strength ${s}`); };
      const set = (h, s) => { g()[k][0] = Math.round((h + 360) % 360); g()[k][1] = Math.round(clamp(s, 0, 100)); show(); A.redraw(); }; let on = false, tap = 0;
      const at = (e) => { const b = w.getBoundingClientRect(), x = (e.clientX - b.left) / b.width - .5, y = (e.clientY - b.top) / b.height - .5; set(Math.atan2(x, -y) * 180 / Math.PI, Math.hypot(x, y) * 200); };
      w.addEventListener('pointerdown', (e) => { w.setPointerCapture(e.pointerId); if (Date.now() - tap < 320) { set(0, 0); A.commit(); tap = 0; return; } tap = Date.now(); on = true; at(e); }); w.addEventListener('pointermove', (e) => { if (on) at(e); });
      for (const t of ['pointerup', 'pointercancel']) w.addEventListener(t, () => { if (on) { on = false; A.commit(); } });
      w.addEventListener('keydown', (e) => { const [h, s] = g()[k], m = { ArrowLeft: [-5, 0], ArrowRight: [5, 0], ArrowUp: [0, 3], ArrowDown: [0, -3] }[e.key]; if (!m) return; e.preventDefault(); set(h + m[0], s + m[1]); A.commit(); }); show(); return el('div', { class: 'wcol' }, w, name);
    };
    P = params('grade', [...Z.map(([k, n]) => ({ label: n, min: -100, max: 100, get: () => g()[k][2], set: (v) => { g()[k][2] = v; A.redraw(); } })), prop(A, g, 'bal', 'Balance', -100, 100, 0)], () => A.commit());
    return [el('div', { class: 'wheels' }, ...Z.map(wheel)), P];
  },
};

/* ---------- Layers ---------- */
const ly = (A) => A.doc.layers.find((l) => l.id === A.ui.ly);
const layers = {
  panel(A) {
    const L = ly(A), cut = () => A.doc.cut, done = () => { A.commit(); A.panel(); A.redraw(); }, tog = (k) => () => { const l = ly(A); l[k] = !l[k]; done(); };
    const top = row('scroll', btn('plus', 'Add photo', () => A.addLayer(), { disabled: A.doc.layers.length >= 8 }), btn(null, 'Main photo', () => { A.ui.ly = null; A.ui.rub = false; A.panel(); A.redraw(); }, { on: !L }), ...A.doc.layers.map((l, i) => btn(null, `Layer ${i + 1}`, () => { A.ui.ly = l.id; A.ui.rub = false; A.panel(); A.redraw(); }, { on: l === L })));
    if (!L) return [top, row('scroll', btn('person', 'Remove background', async () => { if (!cut().on && !(await A.needSubject())) return; cut().on = !cut().on; done(); }, { on: cut().on })), cut().on ? row('scroll', btn(null, 'See-through', () => { cut().fill = 'none'; done(); }, { on: cut().fill === 'none' }), ...swatches([...INKS, ['blur', 'Blurred photo']], cut().fill, (v) => { cut().fill = v; done(); }, 'New background').children) : el('p', { class: 'msg' }, 'Add photos on top, blend them, or cut the subject out of its background.')];
    const mv = (d) => () => { const a = A.doc.layers, i = a.indexOf(ly(A)), j = i + d; if (j < 0 || j >= a.length) return; [a[i], a[j]] = [a[j], a[i]]; done(); }, at = A.doc.layers.indexOf(L);
    const p = [prop(A, () => ly(A), 'op', 'Opacity', 0, 100, 100), { label: 'Size', min: 2, max: 300, def: 60, get: () => Math.round(ly(A).w / A.r.src.width * 100), set: (v) => { ly(A).w = v / 100 * A.r.src.width; A.redraw(); } }, prop(A, () => ly(A), 'rot', 'Angle', -180, 180, 0, { unit: '°' })]; A.ui.brush = A.ui.brush || 34; if (A.ui.rub) p.unshift({ label: 'Brush size', min: 8, max: 100, def: 34, quiet: true, get: () => A.ui.brush, set: (v) => { A.ui.brush = v; } });
    const rub = (id, ic, n) => btn(ic, n, () => { A.ui.rub = A.ui.rub === id ? false : id; A.panel(); A.redraw(); }, { on: A.ui.rub === id });
    return [top, row('scroll', btn('person', 'Cut out', async () => { if (!L.cut && !(await A.cutLayer(L))) return; tog('cut')(); }, { on: L.cut }), rub('erase', 'erase', 'Rub out'), rub('back', 'local', 'Bring back'), btn('fliph', 'Flip', tog('flip'), { on: L.flip }), btn('light', 'Shadow', tog('shadow'), { on: L.shadow }), cut().on && btn(null, 'Behind subject', tog('behind'), { on: L.behind }), btn('up', 'Move layer up', mv(1), { bare: true, disabled: at === A.doc.layers.length - 1 }), btn('down', 'Move layer down', mv(-1), { bare: true, disabled: at === 0 }),
      btn('copy', 'Duplicate', () => { const n = JSON.parse(JSON.stringify(L)); n.id = uid(); n.x += L.w * .1; n.y += L.w * .1; A.doc.layers.push(n); A.ui.ly = n.id; done(); }, { bare: true, disabled: A.doc.layers.length >= 8 }), btn('trash', 'Delete layer', () => { A.doc.layers = A.doc.layers.filter((l) => l.id !== L.id); A.ui.ly = null; A.ui.rub = false; done(); }, { bare: true })),
    chips(BLENDS.map(([id, name]) => ({ id, name })), L.blend, (v) => { ly(A).blend = v; done(); }, 'Blend'), params(A.ui.rub ? 'layer-rub' : 'layer', p, () => A.commit())];
  },
  stage(A) {
    let o, p0; const img = (l) => A.r.images.get(l.img);
    const quad = (s, l) => { const c = s.toScreen(l.x, l.y), w = l.w * s.ps / 2, i = img(l), H = i ? w * i.c.height / i.c.width : w, a = l.rot * Math.PI / 180, R = (x, y) => ({ x: c.x + x * Math.cos(a) - y * Math.sin(a), y: c.y + x * Math.sin(a) + y * Math.cos(a) }); return { c, w, H, a, P: [R(-w, -H), R(w, -H), R(w, H), R(-w, H)] }; };
    const inside = (p, s, l) => { const q = quad(s, l), dx = p.x - q.c.x, dy = p.y - q.c.y; return { x: dx * Math.cos(q.a) + dy * Math.sin(q.a), y: -dx * Math.sin(q.a) + dy * Math.cos(q.a), q }; };
    const hit = (p, s) => [...A.doc.layers].reverse().find((l) => { const i = inside(p, s, l); return img(l) && Math.abs(i.x) < Math.max(i.q.w, 22) && Math.abs(i.y) < Math.max(i.q.H, 22); });
    const local = (p, s, l) => { const i = inside(p, s, l), c = img(l).c, k = c.width / (i.q.w * 2); return { x: Math.round((l.flip ? -i.x : i.x) * k + c.width / 2), y: Math.round(i.y * k + c.height / 2), k }; };
    return {
      hint: () => (A.ui.rub && ly(A) ? (A.ui.rub === 'erase' ? 'Paint over the parts to hide' : 'Paint to bring parts back') : null),
      overlay(s) { const l = ly(A); if (!l) return ''; const q = quad(s, l); return line(`M${q.P.map((p) => `${p.x} ${p.y}`).join('L')}z`) + (A.ui.rub ? '' : knob(q.P[2], 11)); },
      down(p, s) {
        const l = ly(A); p0 = p; if (l && A.ui.rub && img(l)) { const q = local(p, s, l); l.strokes.push({ r: A.ui.brush * q.k, erase: A.ui.rub === 'erase', pts: [[q.x, q.y]] }); A.ui.lyDrag = { h: 'rub' }; return true; }
        const near2 = l && near(p, quad(s, l).P[2], 30), n = near2 ? l : hit(p, s); if (!n) return false; if (n !== l) { A.ui.ly = n.id; A.panel(); } A.ui.lyDrag = { h: near2 ? 'size' : 'move', o: { x: n.x, y: n.y, w: n.w, rot: n.rot }, p0 }; return true;
      },
      move(p, s) {
        const l = ly(A), d = A.ui.lyDrag; if (!l || !d) return;
        if (d.h === 'rub') { const q = local(p, s, l), k = l.strokes.at(-1), z = k.pts.at(-1); if (Math.hypot(q.x - z[0], q.y - z[1]) > k.r * .15) k.pts.push([q.x, q.y]); return; }
        if (d.h === 'move') { const a = s.toPhoto(d.p0), b = s.toPhoto(p); l.x = d.o.x + b.x - a.x; l.y = d.o.y + b.y - a.y; return; }
        const c = s.toScreen(l.x, l.y), u = [d.p0.x - c.x, d.p0.y - c.y], v = [p.x - c.x, p.y - c.y]; l.w = Math.max(20, d.o.w * Math.hypot(...v) / Math.max(8, Math.hypot(...u))); let r = d.o.rot + (Math.atan2(v[1], v[0]) - Math.atan2(u[1], u[0])) * 180 / Math.PI; r = ((r + 540) % 360) - 180; for (const k of [-180, -90, 0, 90, 180]) if (Math.abs(r - k) < 3) r = k; l.rot = r;
      },
      up(p, s, g) { const d = A.ui.lyDrag; A.ui.lyDrag = null; A.commit(); if (g.moved && d && d.h === 'size') A.panel(); },
      cancel() { const l = ly(A), d = A.ui.lyDrag; if (l && d) { if (d.h === 'rub') l.strokes = l.strokes.slice(0, -1); else Object.assign(l, d.o); } A.ui.lyDrag = null; },
      tap() { if (ly(A) && !A.ui.rub) { A.ui.ly = null; A.panel(); return true; } return false; },
    };
  },
};

/* ---------- Retouch ---------- */
const retouch = {
  panel(A) {
    A.ui.healR = A.ui.healR || 22; const has = A.doc.heal.length > 0;
    return [row('scroll', btn('swap', 'Try another patch', () => { const s = A.doc.heal.at(-1); if (!s) return; s.n = ((s.n || 0) + 1) % s.alt.length; [s.dx, s.dy] = s.alt[s.n]; A.commit(); A.redraw(); }, { disabled: !has }), btn('reset', 'Clear all', () => { A.doc.heal = []; A.commit(); A.panel(); A.redraw(); }, { disabled: !has })),
      params('retouch', [{ label: 'Spot size', min: 6, max: 90, def: 22, quiet: true, get: () => A.ui.healR, set: (v) => { A.ui.healR = v; A.ui.ring = Date.now(); A.redraw(); } }], () => {})];
  },
  stage: (A) => ({
    hint: () => (A.doc.heal.length ? null : 'Tap a spot to remove it. Pinch to get closer.'),
    overlay(s) { if (Date.now() - (A.ui.ring || 0) > 900) return ''; clearTimeout(A.ui.ringT); A.ui.ringT = setTimeout(() => A.redraw(), 950); const r = s.box.getBoundingClientRect(); return `<circle cx="${r.width / 2}" cy="${r.height / 2}" r="${A.ui.healR}" fill="none" stroke="#111" stroke-width="4"/><circle cx="${r.width / 2}" cy="${r.height / 2}" r="${A.ui.healR}" fill="none" stroke="#fff" stroke-width="2"/>`; },
    tap(p, s) {
      const q = s.toPhoto(p), src = A.r.source(A.doc), r = clamp(A.ui.healR / s.ps, 2, Math.min(src.width, src.height) / 5); if (q.x < 0 || q.y < 0 || q.x > src.width || q.y > src.height) return false;
      const alt = findSources(src, q.x, q.y, r).slice(0, 8).map((o) => [o.dx, o.dy]); if (!alt.length) { A.toast('No clean area close enough. Try a smaller spot size.'); return true; }
      A.doc.heal.push({ x: q.x, y: q.y, r, dx: alt[0][0], dy: alt[0][1], alt, n: 0 }); A.commit(); A.panel(); return true;
    },
  }),
};

/* ---------- Local edits: brush, circle, gradient ---------- */
const sel = (A) => A.doc.locals.find((l) => l.id === A.ui.lo);
const NAMES = { subject: 'Subject', brush: 'Brush', radial: 'Circle', linear: 'Gradient' };
const local = {
  panel(A) {
    if (!sel(A) && A.doc.locals.length) A.ui.lo = A.doc.locals.at(-1).id; const lo = sel(A), full = A.doc.locals.length >= 6; A.ui.brush = A.ui.brush || 34;
    const add = (type, inv) => async () => {
      if (type === 'subject' && !(await A.needSubject())) return;
      const c = centre(A), L = Math.max(A.r.src.width, A.r.src.height), r = A.stage.rect(), a = A.stage.toPhoto({ x: r.x + r.w / 2, y: r.y }), b = A.stage.toPhoto({ x: r.x + r.w / 2, y: r.y + r.h * .55 });
      const n = { id: uid(), type, v: type === 'brush' || type === 'subject' && !inv ? { exposure: 20 } : { exposure: -30 }, invert: !!inv, feather: 60, ...(type === 'brush' || type === 'subject' ? { strokes: [] } : type === 'radial' ? { ...c, r: L * .22, v: { exposure: 30 } } : { x: a.x, y: a.y, x2: b.x, y2: b.y }) }; A.doc.locals.push(n); A.ui.lo = n.id; A.ui.erase = false; A.commit(); A.panel(); A.redraw();
    };
    const top = row('scroll', btn('person', 'Subject', add('subject'), { disabled: full }), btn('invert', 'Background', add('subject', true), { disabled: full }), btn('plus', 'Brush', add('brush'), { disabled: full }), btn('plus', 'Circle', add('radial'), { disabled: full }), btn('plus', 'Gradient', add('linear'), { disabled: full }));
    if (!lo) return [top, el('p', { class: 'msg' }, 'Change one part of the photo. Subject finds a person, animal or object for you.')];
    const V = (key, label, min = -100) => ({ label, min, max: 100, get: () => (sel(A) || lo).v[key] || 0, set: (v) => { sel(A).v[key] = v; A.redraw(); } }), again = (fn) => () => { fn(); A.commit(); A.panel(); A.redraw(); };
    const list = [V('exposure', 'Exposure'), V('contrast', 'Contrast'), V('temp', 'Warmth'), V('saturation', 'Saturation'), V('blur', 'Blur', 0), V('pixelate', 'Pixelate', 0)];
    const paint = lo.type === 'brush' || lo.type === 'subject'; if (paint) list[lo.type === 'subject' ? 'push' : 'unshift']({ label: 'Brush size', min: 8, max: 100, def: 34, quiet: true, get: () => A.ui.brush, set: (v) => { A.ui.brush = v; } }); if (lo.type === 'radial') list.push(prop(A, () => sel(A), 'feather', 'Soft edge', 2, 100, 60));
    const k = {}; const names = A.doc.locals.map((l) => { if (l.type === 'subject') return { id: l.id, name: l.invert ? 'Background' : 'Subject' }; k[l.type] = (k[l.type] || 0) + 1; return { id: l.id, name: `${NAMES[l.type]} ${k[l.type]}` }; });
    return [top, row('scroll', ...names.map((n) => btn(null, n.name, () => { A.ui.lo = n.id; A.ui.erase = false; A.panel(); A.redraw(); }, { on: n.id === lo.id })), paint && btn('erase', 'Erase', () => { A.ui.erase = !A.ui.erase; A.panel(); }, { on: !!A.ui.erase }), lo.type === 'brush' ? null : btn('invert', 'Invert', again(() => { const l = sel(A); l.invert = !l.invert; }), { on: lo.invert }), btn('trash', 'Delete this area', again(() => { A.doc.locals = A.doc.locals.filter((l) => l.id !== lo.id); }), { bare: true })), params(`local-${lo.type}`, list, () => A.commit())];
  },
  stage(A) {
    let h = null, o0, q0; const lo = () => sel(A);
    return {
      tint: () => (h ? A.ui.lo : lo() && (lo().type === 'brush' || lo().type === 'subject') && !Object.values(lo().v).some(Boolean) ? A.ui.lo : null),
      hint: () => { const l = lo(); return l && l.type === 'brush' && !l.strokes.length ? 'Paint over the part you want to change' : null; },
      overlay(s) {
        const l = lo(); if (!l || l.type === 'brush' || l.type === 'subject') return ''; const c = s.toScreen(l.x, l.y);
        if (l.type === 'radial') { const r = l.r * s.ps; return `<circle cx="${c.x}" cy="${c.y}" r="${r}" fill="none" stroke="#111" stroke-opacity=".6" stroke-width="3.500"/><circle cx="${c.x}" cy="${c.y}" r="${r}" fill="none" stroke="#fff" stroke-width="1.500"/>${knob(c, 7)}${knob({ x: c.x + r, y: c.y })}`; }
        const e = s.toScreen(l.x2, l.y2), a = Math.atan2(e.y - c.y, e.x - c.x) + Math.PI / 2, dx = Math.cos(a) * 1500, dy = Math.sin(a) * 1500; return line(`M${c.x - dx} ${c.y - dy}L${c.x + dx} ${c.y + dy}`) + line(`M${e.x - dx} ${e.y - dy}L${e.x + dx} ${e.y + dy}`, 'stroke-dasharray="6 6"') + line(`M${c.x} ${c.y}L${e.x} ${e.y}`) + knob(c) + knob(e);
      },
      down(p, s) {
        const l = lo(); if (!l) return false; const q = s.toPhoto(p); q0 = q;
        if (l.type === 'brush' || l.type === 'subject') { l.strokes.push({ r: A.ui.brush / s.ps, erase: !!A.ui.erase, pts: [[Math.round(q.x), Math.round(q.y)]] }); h = 'paint'; return true; }
        const c = s.toScreen(l.x, l.y); o0 = { ...l };
        if (l.type === 'radial') { const r = l.r * s.ps, d = Math.hypot(p.x - c.x, p.y - c.y); h = Math.abs(d - r) < 24 && d > 14 ? 'size' : d < r ? 'move' : null; } else { const e = s.toScreen(l.x2, l.y2); h = near(p, c, 30) ? 'a' : near(p, e, 30) ? 'b' : 'move'; }
        return !!h;
      },
      move(p, s) {
        const l = lo(); if (!l || !h) return; const q = s.toPhoto(p), dx = q.x - q0.x, dy = q.y - q0.y;
        if (h === 'paint') { const st = l.strokes.at(-1), z = st.pts.at(-1); if (Math.hypot(q.x - z[0], q.y - z[1]) > st.r * .15) st.pts.push([Math.round(q.x), Math.round(q.y)]); } else if (h === 'size') l.r = Math.max(10, Math.hypot(q.x - l.x, q.y - l.y)); else if (h === 'b') { l.x2 = q.x; l.y2 = q.y; } else { l.x = o0.x + dx; l.y = o0.y + dy; if (h === 'move' && l.type === 'linear') { l.x2 = o0.x2 + dx; l.y2 = o0.y2 + dy; } }
      },
      up() { h = null; A.commit(); }, cancel() { const l = lo(); if (h === 'paint') l.strokes = l.strokes.slice(0, -1); else if (h) Object.assign(l, o0); h = null; },
    };
  },
};

/* ---------- Blur ---------- */
const blur = {
  panel(A) {
    const b = () => A.doc.blur, P = [prop(A, b, 'amount', 'Blur', 0, 100, 45), prop(A, b, 'size', 'Sharp area', 2, 100, 35), prop(A, b, 'feather', 'Soft edge', 0, 100, 50)]; if (b().type === 'linear') P.push(prop(A, b, 'angle', 'Angle', -90, 90, 0, { unit: '°' }));
    return [chips([{ id: 'none', name: 'Off' }, { id: 'radial', name: 'Around a point' }, { id: 'linear', name: 'Tilt-shift' }], b().type, (v) => { b().type = v; A.commit(); A.panel(); A.redraw(); }, 'Blur type'), b().type === 'none' ? el('p', { class: 'msg' }, 'Keeps one area sharp and softens the rest, like a wide-open lens.') : params(`blur-${b().type}`, P, () => A.commit())];
  },
  stage(A) {
    const b = () => A.doc.blur, at = (s) => (b().x === null ? s.toScreen(...Object.values(centre(A)).slice(0, 2)) : s.toScreen(b().x, b().y)); let o, x0;
    return {
      hint: () => (b().type !== 'none' && b().x === null ? 'Drag to move the sharp area' : null),
      overlay(s) {
        if (b().type === 'none') return ''; const c = at(s), r = s.rect(), R = b().size / 200 * Math.max(r.w, r.h);
        if (b().type === 'radial') return `<circle cx="${c.x}" cy="${c.y}" r="${R}" fill="none" stroke="#111" stroke-opacity=".5" stroke-width="3.500"/><circle cx="${c.x}" cy="${c.y}" r="${R}" fill="none" stroke="#fff" stroke-width="1.500"/>${knob(c, 6)}`;
        const a = b().angle * Math.PI / 180, u = [Math.cos(a) * 1500, Math.sin(a) * 1500], n = [-Math.sin(a) * R, Math.cos(a) * R]; return [1, -1].map((k) => line(`M${c.x + n[0] * k - u[0]} ${c.y + n[1] * k - u[1]}l${u[0] * 2} ${u[1] * 2}`)).join('') + knob(c, 6);
      },
      down(p, s) { if (b().type === 'none' || s.z > 1.01 && !near(p, at(s), 60)) return false; o = at(s); x0 = p; this.old = [b().x, b().y]; return true; },
      move(p, s, d) { if (!d.moved) return; const q = s.toPhoto({ x: o.x + p.x - x0.x, y: o.y + p.y - x0.y }); b().x = q.x; b().y = q.y; },
      up(p, s, d) { if (!d.moved) { const q = s.toPhoto(p); b().x = q.x; b().y = q.y; } A.commit(); }, cancel() { [b().x, b().y] = this.old; },
    };
  },
};

/* ---------- Text ---------- */
const tx = (A) => A.doc.texts.find((t) => t.id === A.ui.tx);
async function write(A, t) {
  const v = await A.sheet(t ? 'Edit text' : 'Add text', (close) => { const a = el('textarea', { 'aria-label': 'Text', placeholder: 'Type here', maxlength: 300 }); a.value = t ? t.s : ''; setTimeout(() => a.focus(), 60); return [a, el('div', { class: 'two' }, btn(null, 'Cancel', () => close()), btn(null, t ? 'Done' : 'Add', () => close(a.value), { cls: 'dark' }))]; });
  if (v === undefined || !v.trim()) return;
  if (t) tx(A).s = v; else { const c = centre(A), n = { id: uid(), s: v, x: c.x, y: c.y, size: 100, rot: 0, font: 'Barlow', color: '#ffffff', style: 'shadow', align: 'center', op: 100 }; const r = A.stage.rect(); n.size = Math.min(r.w * .8 / A.stage.ps / (textBox(n).w / 100), r.h * .12 / A.stage.ps); A.doc.texts.push(n); A.ui.tx = n.id; }
  A.commit(); A.panel(); A.redraw();
}
const text = {
  panel(A) {
    const t = tx(A), set = (k, v) => { tx(A)[k] = v; A.commit(); A.panel(); A.redraw(); }, L = () => Math.max(A.r.src.width, A.r.src.height) / 1000;
    const top = row('scroll', btn('plus', 'Add text', () => write(A)), t && btn('text', 'Edit', () => write(A, t)), t && btn(t.align, `Align: ${t.align}`, () => set('align', { left: 'center', center: 'right', right: 'left' }[t.align]), { bare: true }), t && btn('trash', 'Delete text', () => { A.doc.texts = A.doc.texts.filter((o) => o.id !== t.id); A.commit(); A.panel(); A.redraw(); }, { bare: true }),
      ...(t ? [['shadow', 'Shadow'], ['plain', 'Plain'], ['outline', 'Outline'], ['box', 'Box']].map(([id, n]) => btn(null, n, () => set('style', id), { on: t.style === id })) : []));
    if (!t) return [top, el('p', { class: 'msg' }, A.doc.texts.length ? 'Tap a text on the photo to change it.' : 'Text can also sit on a frame, like a caption.')];
    return [top, chips(TEXT_FONTS.map((f) => ({ ...f, style: `font:${f.css} 17px/1 ${f.id}` })), t.font, (v) => set('font', v), 'Font'), swatches(INKS, t.color, (v) => set('color', v), 'Text colour'),
      params('text', [{ label: 'Size', min: 5, max: 400, def: 80, get: () => Math.round(tx(A).size / L()), set: (v) => { tx(A).size = v * L(); A.redraw(); } }, prop(A, () => tx(A), 'rot', 'Angle', -180, 180, 0, { unit: '°' }), prop(A, () => tx(A), 'op', 'Opacity', 5, 100, 100)], () => A.commit())];
  },
  stage(A) {
    let h = null, o, p0;
    const quad = (s, t) => { const c = s.toScreen(t.x, t.y), B = textBox(t), w = B.w * s.ps / 2 + 12, H = B.h * s.ps / 2 + 8, a = t.rot * Math.PI / 180, R = (x, y) => ({ x: c.x + x * Math.cos(a) - y * Math.sin(a), y: c.y + x * Math.sin(a) + y * Math.cos(a) }); return { c, w, H, a, P: [R(-w, -H), R(w, -H), R(w, H), R(-w, H)] }; };
    const hit = (p, s) => [...A.doc.texts].reverse().find((t) => { const q = quad(s, t), dx = p.x - q.c.x, dy = p.y - q.c.y, x = dx * Math.cos(-q.a) - dy * Math.sin(-q.a), y = dx * Math.sin(-q.a) + dy * Math.cos(-q.a); return Math.abs(x) < Math.max(q.w, 24) && Math.abs(y) < Math.max(q.H, 22); });
    return {
      overlay(s) { const t = tx(A); if (!t) return ''; const q = quad(s, t); return line(`M${q.P.map((p) => `${p.x} ${p.y}`).join('L')}z`) + knob(q.P[2], 11); },
      down(p, s) { const t = tx(A); p0 = p; if (t && near(p, quad(s, t).P[2], 30)) { h = 'size'; o = { ...t }; return true; } const n = hit(p, s); if (!n) return false; if (n !== t) { A.ui.tx = n.id; A.panel(); } h = 'move'; o = { ...n }; A.ui.txDrag = { h, o, p0 }; return true; },
      move(p, s) {
        const t = tx(A), d = A.ui.txDrag && !h ? A.ui.txDrag : { h, o, p0 }; if (!t || !d.h) return;
        if (d.h === 'move') { const a = s.toPhoto(d.p0), b = s.toPhoto(p); t.x = d.o.x + b.x - a.x; t.y = d.o.y + b.y - a.y; return; }
        const c = s.toScreen(t.x, t.y), v0 = [d.p0.x - c.x, d.p0.y - c.y], v = [p.x - c.x, p.y - c.y]; t.size = clamp(d.o.size * Math.hypot(...v) / Math.max(8, Math.hypot(...v0)), 6, 1e5); let r = d.o.rot + (Math.atan2(v[1], v[0]) - Math.atan2(v0[1], v0[0])) * 180 / Math.PI; r = ((r + 540) % 360) - 180; for (const k of [-180, -90, 0, 90, 180]) if (Math.abs(r - k) < 3) r = k; t.rot = r;
      },
      up(p, s, d) { const was = h; h = null; A.ui.txDrag = null; A.commit(); if (d.moved && was === 'size') A.panel(); }, cancel() { const t = tx(A), d = A.ui.txDrag; if (t && (o || d)) Object.assign(t, o || d.o); h = null; A.ui.txDrag = null; },
      tap() { if (tx(A)) { A.ui.tx = null; A.panel(); return true; } return false; },
    };
  },
};

/* ---------- Draw ---------- */
const draw = {
  panel(A) {
    const u = A.ui; u.pen = u.pen || 'pen'; u.ink = u.ink || '#af363c'; u.w = u.w || 12;
    return [row('scroll', ...[['draw', 'pen', 'Pen'], ['marker', 'marker', 'Marker'], ['arrow', 'arrow', 'Arrow'], ['box', 'box', 'Box'], ['circle', 'circle', 'Circle']].map(([ic, id, n]) => btn(ic, n, () => { u.pen = id; A.panel(); }, { on: u.pen === id })), btn('trash', 'Clear drawing', () => { A.doc.strokes = []; A.commit(); A.redraw(); }, { bare: true, disabled: !A.doc.strokes.length })), swatches(INKS, u.ink, (v) => { u.ink = v; A.panel(); }, 'Pen colour'), params('draw', [{ label: 'Thickness', min: 1, max: 60, def: 12, quiet: true, get: () => u.w, set: (v) => { u.w = v; } }], () => {})];
  },
  stage: (A) => ({
    hint: () => (A.doc.strokes.length ? null : 'Draw on the photo. Use two fingers to zoom.'),
    down(p, s) { const q = s.toPhoto(p); A.doc.strokes.push({ kind: A.ui.pen, color: A.ui.ink, w: A.ui.w / s.ps, pts: [[q.x, q.y]] }); return true; },
    move(p, s) { const q = s.toPhoto(p), k = A.doc.strokes.at(-1); if (k.kind === 'pen' || k.kind === 'marker') k.pts.push([Math.round(q.x * 10) / 10, Math.round(q.y * 10) / 10]); else k.pts[1] = [q.x, q.y]; },
    up() { const k = A.doc.strokes.at(-1); if (k.pts.length < 2 && k.kind !== 'pen' && k.kind !== 'marker') A.doc.strokes.pop(); A.commit(); if (A.doc.strokes.length === 1) A.panel(); }, cancel() { A.doc.strokes.pop(); },
  }),
};

/* ---------- Frame ---------- */
const frame = {
  panel(A) {
    const f = () => A.doc.frame, set = (k, v) => { f()[k] = v; A.commit(); A.panel(); A.redraw(); };
    return [chips(['auto', '1:1', '4:5', '9:16', '16:9'].map((id) => ({ id, name: id === 'auto' ? 'Same shape' : id })), f().ratio, (v) => set('ratio', v), 'Frame shape'),
      row('scroll', btn(null, 'Instant print', () => { f().card = !f().card; if (f().card && f().size < 8) f().size = 18; A.commit(); A.panel(); A.redraw(); }, { on: f().card }), ...swatches([['#ffffff', 'White'], ['#111111', 'Black'], ['#777777', 'Grey'], ['#f1e9d8', 'Cream'], ['blur', 'Blurred photo']], f().color, (v) => set('color', v), 'Frame colour').children), params('frame', [prop(A, f, 'size', 'Border', 0, 100, 0)], () => A.commit())];
  },
};

/* Colours are patches from the test chart photographers shoot to check colour. */
export const TOOLS = [
  { id: 'crop', name: 'Crop', c: '#735244', ...crop }, { id: 'looks', name: 'Looks', c: '#e7c71f', on: '#161616', ...looks }, { id: 'light', name: 'Light', c: '#c29682', on: '#161616', ...light }, { id: 'colour', name: 'Colour', c: '#af363c', ...colour },
  { id: 'curves', name: 'Curves', c: '#576c43', ...curves }, { id: 'grade', name: 'Grade', c: '#5e3c6c', ...grade }, { id: 'detail', name: 'Detail', c: '#627a9d', on: '#fff', ...detail }, { id: 'retouch', name: 'Retouch', c: '#67bdaa', on: '#161616', ...retouch }, { id: 'local', name: 'Areas', c: '#d67e2c', on: '#161616', ...local }, { id: 'layers', name: 'Layers', c: '#9dbc40', on: '#161616', ...layers },
  { id: 'blur', name: 'Blur', c: '#505ba6', ...blur }, { id: 'text', name: 'Text', c: '#383d96', ...text }, { id: 'draw', name: 'Draw', c: '#bb5695', ...draw }, { id: 'frame', name: 'Frame', c: '#0885a1', ...frame },
];
const KEYS = { light: ['exposure', 'contrast', 'highlights', 'shadows', 'whites', 'blacks', 'fade'], colour: ['temp', 'tint', 'vibrance', 'saturation'], detail: ['texture', 'clarity', 'dehaze', 'sharpen', 'denoise', 'grain', 'vignette'] };
export function isUsed(id, d) {
  if (KEYS[id]) return KEYS[id].some((k) => d.adj[k]) || (id === 'colour' && d.hsl.some((h) => h.some(Boolean)));
  if (id === 'crop') { const g = d.geo, c = g.crop; return !!(g.rot || g.fx || g.fy || g.angle || c.w < .999 || c.h < .999); }
  return { looks: d.look.id !== 'none', curves: JSON.stringify(d.curves) !== JSON.stringify(newDoc().curves), grade: [d.grade.sh, d.grade.mid, d.grade.hi].some((x) => x[1] || x[2]), layers: d.layers.length || d.cut.on, retouch: d.heal.length, local: d.locals.length, blur: d.blur.type !== 'none', text: d.texts.length, draw: d.strokes.length, frame: d.frame.size || d.frame.card || d.frame.ratio !== 'auto' }[id];
}
