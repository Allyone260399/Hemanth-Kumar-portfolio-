// Project model, defaults and timeline maths. Times are in seconds.
import { uid } from './db.js';

export const ASPECTS = { '16:9': [16, 9], '9:16': [9, 16], '1:1': [1, 1], '4:5': [4, 5], '21:9': [21, 9] };

export const GRADE = { exposure: 0, contrast: 0, highlights: 0, shadows: 0, whites: 0, blacks: 0, temp: 0, tint: 0, saturation: 0, vibrance: 0, fade: 0 };
export const FX = { blur: 0, sharpen: 0, vignette: 0, grain: 0, rgbsplit: 0, glitch: 0 };

// Looks: colour grades in the spirit of on-set and in-suite grading. Values are added to the clip grade times the look amount.
export const LOOKS = [
  { id: 'none', name: 'None', g: {} },
  { id: 'studio', name: 'Studio', g: { contrast: .15, highlights: -.2, shadows: .15, vibrance: .2 } },
  { id: 'warm', name: 'Warm', g: { temp: .45, tint: .05, vibrance: .1 } },
  { id: 'cool', name: 'Cool', g: { temp: -.45, saturation: -.05 } },
  { id: 'teal', name: 'Teal & Orange', g: { contrast: .2, vibrance: .25 }, split: [[-0.06, .03, .08], [.09, .03, -.07]] },
  { id: 'film', name: 'Film', g: { contrast: .1, fade: .35, saturation: -.15, temp: .12 }, split: [[0, .02, .04], [.05, .02, -.02]], grain: .25 },
  { id: 'golden', name: 'Golden hour', g: { temp: .6, exposure: .1, highlights: -.15, saturation: .1 }, split: [[.03, .0, -.03], [.08, .04, -.06]] },
  { id: 'moon', name: 'Moonlight', g: { temp: -.7, exposure: -.35, contrast: .15, saturation: -.35 } },
  { id: 'vivid', name: 'Vivid', g: { contrast: .2, saturation: .35, vibrance: .3 } },
  { id: 'faded', name: 'Faded', g: { fade: .6, contrast: -.15, saturation: -.25 } },
  { id: 'bleach', name: 'Bleach bypass', g: { contrast: .45, saturation: -.6, highlights: .1 } },
  { id: 'noir', name: 'Noir', g: { saturation: -1, contrast: .45, blacks: -.1 }, vignette: .5 },
  { id: 'news', name: 'Newsroom', g: { contrast: .08, highlights: -.25, shadows: .2, whites: .05, vibrance: .1, temp: -.05 } },
];

// icon: the tile icon in the transition sheet.
export const TRANSITIONS = [
  { id: 'none', name: 'Cut', icon: 'tr-cut' }, { id: 'dissolve', name: 'Dissolve', icon: 'tr-dissolve' }, { id: 'black', name: 'Dip to black', icon: 'tr-dip' },
  { id: 'white', name: 'Flash', icon: 'tr-flash' }, { id: 'wipe', name: 'Wipe', icon: 'tr-wipe' }, { id: 'slide', name: 'Slide', icon: 'tr-slide' },
  { id: 'push', name: 'Push up', icon: 'tr-push' }, { id: 'zoom', name: 'Zoom', icon: 'tr-zoom' }, { id: 'blur', name: 'Blur', icon: 'tr-blur' },
  { id: 'whip', name: 'Whip pan', icon: 'speed' }, { id: 'spin', name: 'Spin', icon: 'tf-rotate' }, { id: 'glitch', name: 'Glitch', icon: 'fx' },
  { id: 'pixel', name: 'Pixelate', icon: 'vgrid' }, { id: 'iris', name: 'Iris', icon: 'fx-none' }, { id: 'doors', name: 'Doors', icon: 'tr-cut' },
  { id: 'leak', name: 'Light leak', icon: 'sun' },
];

// Fonts bundled with the app (css/fonts.css, SIL Open Font Licence), so titles look the same on every phone
// and in the export. The first five ids are kept for projects made with earlier versions.
const F = (id, name, family, weight = 400, style = '', fb = 'sans-serif') => ({ id, name, css: `${style ? style + ' ' : ''}${weight} {s}px "${family}", ${fb}` });
export const FONTS = [
  F('sans', 'Inter', 'Inter', 800), F('display', 'Anton', 'Anton', 400, '', 'Impact, sans-serif'),
  F('serif', 'Playfair', 'Playfair Display', 800, 'italic', 'Georgia, serif'), F('mono', 'Mono', 'Space Grotesk', 700, '', 'ui-monospace, monospace'),
  F('script', 'Dancing', 'Dancing Script', 700, '', 'cursive'),
  F('bebas', 'Bebas Neue', 'Bebas Neue'), F('montserrat', 'Montserrat', 'Montserrat', 900), F('poppins', 'Poppins', 'Poppins', 700),
  F('inter9', 'Inter Black', 'Inter', 900), F('pacifico', 'Pacifico', 'Pacifico', 400, '', 'cursive'), F('lobster', 'Lobster', 'Lobster', 400, '', 'cursive'),
  F('caveat', 'Caveat', 'Caveat', 700, '', 'cursive'), F('marker', 'Marker', 'Permanent Marker', 400, '', 'cursive'), F('bangers', 'Bangers', 'Bangers'),
  F('monoton', 'Monoton', 'Monoton'), F('orbitron', 'Orbitron', 'Orbitron', 800), F('pixel', 'Pixel', 'Press Start 2P'), F('righteous', 'Righteous', 'Righteous'),
  F('shrikhand', 'Shrikhand', 'Shrikhand'), F('abril', 'Abril', 'Abril Fatface', 400, '', 'serif'), F('glitchf', 'Rubik Glitch', 'Rubik Glitch'),
  F('bungee', 'Bungee', 'Bungee'), F('shade', 'Bungee Shade', 'Bungee Shade'), F('grotesk', 'Grotesk', 'Space Grotesk', 700), F('blackops', 'Black Ops', 'Black Ops One'),
  F('cinzel', 'Cinzel', 'Cinzel', 800, '', 'serif'), F('fredoka', 'Fredoka', 'Fredoka', 700), F('kalam', 'Kalam', 'Kalam', 700, '', 'cursive'), F('teko', 'Teko', 'Teko', 600),
];

// Text styles: how a title is painted (see textfx.js). c2 is the style's second colour.
export const TEXT_STYLES = [
  { id: 'plain', name: 'Plain' }, { id: 'neon', name: 'Neon', c2: '#20d5ec' }, { id: '3d', name: '3D', c2: '#7a1fa2' },
  { id: 'chrome', name: 'Chrome', c2: '#3a3f4a' }, { id: 'gold', name: 'Gold', c2: '#5a3a00' }, { id: 'gradient', name: 'Gradient', c2: '#ff4d8d' },
  { id: 'retro', name: 'Retro 80s', c2: '#ff2bd6' }, { id: 'glitch', name: 'Glitch', c2: '#20d5ec' }, { id: 'outline', name: 'Hollow', c2: '#ffffff' },
  { id: 'sticker', name: 'Sticker', c2: '#ffffff' }, { id: 'long', name: 'Long shadow', c2: '#000000' }, { id: 'comic', name: 'Comic', c2: '#000000' },
  { id: 'fire', name: 'Fire', c2: '#ff3d00' }, { id: 'highlight', name: 'Highlighter', c2: '#ffe14d' },
];

// AI effects. mask: uses the AI person / subject cut-out. Everything runs on the phone.
export const AI_FX = [
  { id: 'none', name: 'None', icon: 'fx-none' }, { id: 'portrait', name: 'Portrait blur', icon: 'mask', mask: 1 },
  { id: 'colorpop', name: 'Colour pop', icon: 'looks', mask: 1 }, { id: 'spotlight', name: 'Spotlight', icon: 'sun', mask: 1 },
  { id: 'glow', name: 'Outline glow', icon: 'tr-ai', mask: 1 }, { id: 'clone', name: 'Shadow clone', icon: 'copy', mask: 1 },
  { id: 'cartoon', name: 'Cartoon', icon: 'edit' }, { id: 'sketch', name: 'Sketch', icon: 'edit' }, { id: 'comic', name: 'Comic', icon: 'text' },
  { id: 'neon', name: 'Neon edges', icon: 'flash' }, { id: 'pixel', name: 'Pixel art', icon: 'vgrid' }, { id: 'thermal', name: 'Thermal', icon: 'sun' },
  { id: 'night', name: 'Night vision', icon: 'eye' }, { id: 'vhs', name: 'VHS', icon: 'video' }, { id: 'oldfilm', name: 'Old film', icon: 'media' },
  { id: 'halftone', name: 'Halftone', icon: 'grid' }, { id: 'mirror', name: 'Mirror', icon: 'tf-fliph' }, { id: 'kaleido', name: 'Kaleidoscope', icon: 'looks' },
];
export const BG_MODES = [['off', 'Off'], ['cut', 'Remove'], ['blur', 'Blur'], ['color', 'Colour'], ['image', 'Image']];
export const SEG_MODELS = [['person', 'People', 'Fast, best for people'], ['object', 'Objects & pets', 'People, animals, cars, furniture'], ['hd', 'HD people', 'Sharper hair and edges (16 MB download)']];
export const newBgRemove = () => ({ mode: 'off', model: 'person', color: '#20d5ec', imageId: '', edge: .5, blur: .7 });
export const newDenoise = () => ({ on: false, model: 'gtcrn', mix: 1 });

export const TEXT_ANIMS = ['none', 'fade', 'pop', 'slide', 'type', 'lower', 'bounce', 'zoom', 'flicker', 'wave'];
export const TEXT_ANIM_NAMES = { none: 'None', fade: 'Fade', pop: 'Pop', slide: 'Slide up', type: 'Typewriter', lower: 'Wipe in', bounce: 'Bounce', zoom: 'Zoom in', flicker: 'Neon flicker', wave: 'Wave' };
export const TRACKS = ['main', 'overlay', 'text', 'audio'];
export const newTracks = () => ({ main: { hidden: false, locked: false, muted: false }, overlay: { hidden: false, locked: false, muted: false }, text: { hidden: false, locked: false }, audio: { muted: false, locked: false } });

export function newProject(name, aspect = '9:16') {
  return {
    id: uid(), name, aspect, fps: 30, background: 'blur', bgColor: '#000000', exportRes: 1920, tracks: newTracks(),
    main: [], overlay: [], text: [], audio: [], markers: [],
    createdAt: Date.now(), updatedAt: Date.now(), thumb: '',
  };
}

export const newColor = () => ({ curves: null, hsl: null, wheels: null, lut: { id: '', amount: 1 } });
export const newMask = () => ({ shape: 'none', x: .5, y: .5, w: .6, h: .6, round: .15, feather: .04, invert: false });
const base = () => ({ grade: { ...GRADE }, fx: { ...FX }, look: { id: 'none', amount: 1 }, color: newColor(), mask: newMask(), kf: {},
  bgRemove: newBgRemove(), ai: { id: 'none', amount: 1, color: '#20d5ec' },
  transform: { scale: 1, x: 0, y: 0, rotate: 0, flipH: false, flipV: false, fit: 'contain', crop: [0, 0, 0, 0] } });

export function mainClip(m) {
  return { id: uid(), mediaId: m.id, kind: m.kind, in: 0, out: m.kind === 'image' ? 3 : m.duration, duration: 3,
    speed: 1, ramp: null, volume: 1, muted: false, afx: 'none', denoise: newDenoise(), kenburns: m.kind === 'image', transition: { type: 'none', dur: .5 }, ...base() };
}
export function overlayClip(m, start) {
  const c = { id: uid(), mediaId: m.id, kind: m.kind, start, in: 0, out: m.kind === 'image' ? 3 : m.duration, duration: 3,
    speed: 1, ramp: null, volume: 1, muted: false, afx: 'none', denoise: newDenoise(), opacity: 1, kenburns: false,
    key: { on: false, color: '#00ff00', similarity: .32, smoothness: .1, spill: .5 }, ...base() };
  c.transform.scale = .45; c.transform.x = .22; c.transform.y = -.22;
  return c;
}
export function textClip(start, text = 'Your title') {
  return { id: uid(), kind: 'text', start, duration: 3, text, font: 'sans', size: 8, color: '#ffffff', bg: 'none', bgColor: '#ff7a45',
    align: 'center', x: .5, y: .5, shadow: true, outline: false, anim: 'pop', opacity: 1, rotate: 0, kf: {}, caption: false, style: 'plain', c2: '#20d5ec' };
}
export function audioClip(m, start) {
  return { id: uid(), mediaId: m.id, kind: 'audio', start, in: 0, out: m.duration, speed: 1, volume: 1, fadeIn: 0, fadeOut: 0, voice: false, duck: false, afx: 'none', denoise: newDenoise() };
}

export const isStill = (c) => c.kind === 'image' || c.kind === 'shape' || c.kind === 'region';

/* ---------- speed ramps ---------- */
// A ramp is a list of [u, speed] points over the clip's source range (u from 0 to 1), multiplied by the clip speed.
export const RAMPS = [
  { id: 'none', name: 'None', pts: null },
  { id: 'montage', name: 'Montage', pts: [[0, 1], [.3, 1], [.4, .35], [.6, .35], [.7, 1], [1, 1]] },
  { id: 'hero', name: 'Hero', pts: [[0, 1], [.4, 1], [.48, .25], [.62, .25], [.7, 1.6], [1, 1.6]] },
  { id: 'bullet', name: 'Bullet', pts: [[0, 2], [.42, 2], [.48, .2], [.6, .2], [.66, 2], [1, 2]] },
  { id: 'flashin', name: 'Flash in', pts: [[0, 4], [.4, 4], [.5, 1], [1, 1]] },
  { id: 'flashout', name: 'Flash out', pts: [[0, 1], [.5, 1], [.6, 4], [1, 4]] },
  { id: 'jump', name: 'Jump cut', pts: [[0, 1], [.3, 1], [.34, 5], [.64, 5], [.68, 1], [1, 1]] },
  { id: 'slowmo', name: 'Slow-mo', pts: [[0, 1], [.2, .3], [.8, .3], [1, 1]] },
];
function rampSpeed(pts, u) {
  for (let i = 1; i < pts.length; i++) if (u <= pts[i][0]) { const a = pts[i - 1], b = pts[i]; const k = (u - a[0]) / Math.max(1e-6, b[0] - a[0]); return a[1] + (b[1] - a[1]) * k; }
  return pts[pts.length - 1][1];
}
const rampCache = new Map();
function rampTable(c) {
  const key = c.id + '|' + c.in + '|' + c.out + '|' + c.speed + '|' + JSON.stringify(c.ramp.pts);
  let t = rampCache.get(c.id);
  if (t && t.key === key) return t;
  const N = 96, len = c.out - c.in, T = [0];
  for (let i = 0; i < N; i++) T.push(T[i] + (len / N) / Math.max(.05, rampSpeed(c.ramp.pts, (i + .5) / N) * (c.speed || 1)));
  t = { key, T, N, total: T[N] }; rampCache.set(c.id, t);
  return t;
}
const hasRamp = (c) => c.ramp && c.ramp.pts && c.kind === 'video';
export const clipLen = (c) => (isStill(c) ? c.duration : hasRamp(c) ? rampTable(c).total : (c.out - c.in) / (c.speed || 1));
// Source time inside the media file for a time `local` seconds into the clip.
export function srcAt(c, local) {
  if (isStill(c)) return 0;
  if (!hasRamp(c)) return Math.min(c.out - 0.001, c.in + local * (c.speed || 1));
  const { T, N } = rampTable(c);
  let lo = 0, hi = N;
  while (hi - lo > 1) { const m = (lo + hi) >> 1; if (T[m] <= local) lo = m; else hi = m; }
  const k = Math.min(1, Math.max(0, (local - T[lo]) / Math.max(1e-6, T[lo + 1] - T[lo])));
  return Math.min(c.out - 0.001, c.in + (lo + k) / N * (c.out - c.in));
}
export function speedAt(c, local) {
  if (!hasRamp(c)) return c.speed || 1;
  const u = (srcAt(c, local) - c.in) / Math.max(1e-6, c.out - c.in);
  return rampSpeed(c.ramp.pts, u) * (c.speed || 1);
}

/* ---------- keyframes ---------- */
// c.kf = { prop: [{ t, v, e }] } with t in seconds from the clip start; e is 'smooth' (default), 'linear' or 'hold'.
export const KF_PROPS = {
  layer: [['scale', 'Scale'], ['x', 'Horizontal'], ['y', 'Vertical'], ['rotate', 'Rotation'], ['opacity', 'Opacity']],
  text: [['x', 'Horizontal'], ['y', 'Vertical'], ['size', 'Size'], ['rotate', 'Rotation'], ['opacity', 'Opacity']],
  region: [['x', 'Horizontal'], ['y', 'Vertical'], ['w', 'Width'], ['h', 'Height']],
};
export function baseVal(c, p) {
  if (c.kind === 'region') return c.region[p];
  if (p === 'opacity') return c.opacity ?? 1;
  if (c.kind === 'text') return p === 'rotate' ? (c.rotate || 0) : c[p];
  return c.transform[p] ?? 0;
}
export function setBase(c, p, v) {
  if (c.kind === 'region') c.region[p] = v;
  else if (p === 'opacity') c.opacity = v;
  else if (c.kind === 'text') c[p] = v;
  else c.transform[p] = v;
}
export function anim(c, p, local) {
  const keys = c.kf && c.kf[p];
  if (!keys || !keys.length) return baseVal(c, p);
  if (local <= keys[0].t) return keys[0].v;
  const last = keys[keys.length - 1];
  if (local >= last.t) return last.v;
  let i = 1; while (keys[i].t < local) i++;
  const a = keys[i - 1], b = keys[i];
  let k = (local - a.t) / Math.max(1e-6, b.t - a.t);
  if (a.e === 'hold') k = 0; else if (a.e !== 'linear') k = k * k * (3 - 2 * k);
  return a.v + (b.v - a.v) * k;
}
export function setKey(c, p, t, v) {
  c.kf = c.kf || {};
  const keys = c.kf[p] = c.kf[p] || [];
  const near = keys.find((k) => Math.abs(k.t - t) < 0.02);
  if (near) near.v = v; else { keys.push({ t, v, e: 'smooth' }); keys.sort((a, b) => a.t - b.t); }
}
export function keyAt(c, p, t) { return c.kf && c.kf[p] && c.kf[p].find((k) => Math.abs(k.t - t) < 0.02); }
export function delKey(c, p, t) { if (!c.kf || !c.kf[p]) return; c.kf[p] = c.kf[p].filter((k) => Math.abs(k.t - t) >= 0.02); if (!c.kf[p].length) delete c.kf[p]; }
// Moves every keyframe at time 'from' to time 'to' (all properties), replacing any key already there.
export function moveKeys(c, from, to) {
  for (const p of Object.keys(c.kf || {})) {
    const ks = c.kf[p], k = ks.find((x) => Math.abs(x.t - from) < 0.02); if (!k) continue;
    c.kf[p] = ks.filter((x) => x === k || Math.abs(x.t - to) >= 0.02); k.t = to; c.kf[p].sort((x, y) => x.t - y.t);
  }
}
export const keyTimes = (c) => [...new Set(Object.values(c.kf || {}).flat().map((k) => +k.t.toFixed(3)))].sort((a, b) => a - b);

/* ---------- shapes, stickers and region effects ---------- */
export const SHAPES = [['rect', 'Rectangle'], ['round', 'Rounded'], ['circle', 'Circle'], ['arrow', 'Arrow'], ['line', 'Line'], ['star', 'Star'], ['bubble', 'Speech bubble'], ['frame', 'Frame']];
export const EMOJI = ['😂', '😍', '🔥', '👏', '😮', '❤️', '👍', '🎉', '⭐', '💯', '😎', '🤯', '🙌', '✨', '📍', '🎬', '📸', '🎵', '⚡', '✅', '❌', '➡️', '👀', '🚨'];
export function shapeClip(start, type, extra = {}) {
  const c = { id: uid(), kind: 'shape', start, duration: 3, opacity: 1,
    shape: { type, fill: type === 'frame' || type === 'line' ? '#ffffff00' : '#ff7a45', stroke: '#ffffff', strokeW: type === 'line' || type === 'frame' || type === 'arrow' ? .06 : 0, aspect: type === 'line' ? .08 : type === 'rect' || type === 'frame' ? .62 : type === 'bubble' ? .75 : 1, emoji: '', ...extra },
    ...base(), anim: 'pop' };
  c.transform.scale = type === 'emoji' ? .28 : .4;
  return c;
}
export const REGION_FX = [['blur', 'Blur'], ['pixelate', 'Pixelate'], ['spotlight', 'Spotlight'], ['bright', 'Brighten'], ['mono', 'Black and white']];
export function regionClip(start, effect = 'blur') {
  return { id: uid(), kind: 'region', start, duration: 3, region: { effect, shape: 'ellipse', x: .5, y: .45, w: .3, h: .22, amount: .7, feather: .25 } };
}

/* ---------- audio effects ---------- */
export const AFX = [['none', 'None'], ['clean', 'Clean up'], ['voice', 'Voice boost'], ['radio', 'Radio'], ['phone', 'Phone call'], ['echo', 'Echo'], ['hall', 'Hall reverb'], ['bass', 'Bass boost'], ['muffle', 'Next room']];

// Main track: clips play one after another; a transition overlaps a clip with the one before it.
export function layoutMain(p) {
  const out = [];
  let t = 0, prev = 0;
  p.main.forEach((c, i) => {
    const len = clipLen(c);
    let d = 0;
    if (i > 0 && c.transition && c.transition.type !== 'none') d = Math.max(0, Math.min(c.transition.dur, len / 2, prev / 2));
    const start = t - d;
    out.push({ clip: c, start, end: start + len, tin: d, index: i });
    t = start + len; prev = len;
  });
  return out;
}
export function totalDuration(p) {
  const L = layoutMain(p);
  let t = L.length ? L[L.length - 1].end : 0;
  for (const c of p.overlay) t = Math.max(t, c.start + clipLen(c));
  for (const c of p.text) t = Math.max(t, c.start + c.duration);
  for (const c of p.audio) t = Math.max(t, c.start + clipLen(c));
  return t;
}
export function outputSize(p, long = 1280) {
  const [a, b] = ASPECTS[p.aspect] || [16, 9];
  let w, h;
  if (a >= b) { w = long; h = Math.round(long * b / a); } else { h = long; w = Math.round(long * a / b); }
  return [w - (w % 2), h - (h % 2)];
}
// The look's grade added to the clip's own grade.
export function effectiveGrade(c) {
  const g = { ...GRADE, ...c.grade };
  const L = LOOKS.find((l) => l.id === (c.look && c.look.id)) || LOOKS[0];
  const k = c.look ? c.look.amount : 1;
  for (const [n, v] of Object.entries(L.g)) g[n] += v * k;
  const fx = { ...FX, ...c.fx };
  if (L.grain) fx.grain = Math.min(1, fx.grain + L.grain * k);
  if (L.vignette) fx.vignette = Math.min(1, fx.vignette + L.vignette * k);
  const split = L.split ? L.split.map((v) => v.map((x) => x * k)) : [[0, 0, 0], [0, 0, 0]];
  return { g, fx, split, color: c.color || newColor() };
}

export function fmt(t, fps) {
  t = Math.max(0, t || 0);
  const m = Math.floor(t / 60), s = Math.floor(t % 60);
  if (fps) return `${m}:${String(s).padStart(2, '0')}:${String(Math.floor((t % 1) * fps)).padStart(2, '0')}`;
  return `${m}:${String(s).padStart(2, '0')}`;
}

// Bring projects saved by older versions up to date.
export function normalize(p) {
  p.markers = p.markers || [];
  p.tracks = Object.assign(newTracks(), p.tracks || {});
  p.exportRes = p.exportRes || 1920;
  for (const c of [...p.main, ...p.overlay]) {
    if (c.kind === 'region') continue;
    c.color = c.color || newColor(); c.mask = c.mask || newMask(); c.kf = c.kf || {};
    c.bgRemove = Object.assign(newBgRemove(), c.bgRemove || {}); c.ai = c.ai || { id: 'none', amount: 1, color: '#20d5ec' };
    if (c.kind !== 'shape') { c.afx = c.afx || 'none'; if (c.ramp === undefined) c.ramp = null; c.denoise = Object.assign(newDenoise(), c.denoise || {}); }
  }
  for (const c of p.text) { c.kind = 'text'; c.kf = c.kf || {}; if (c.opacity == null) c.opacity = 1; if (c.rotate == null) c.rotate = 0; c.style = c.style || 'plain'; c.c2 = c.c2 || '#20d5ec'; }
  for (const c of p.audio) { c.afx = c.afx || 'none'; c.duck = !!c.duck; c.denoise = Object.assign(newDenoise(), c.denoise || {}); }
  for (const c of p.overlay) if (c.kind === 'region') c.kf = c.kf || {};
  return p;
}

// The part of a speed ramp between source positions a and b (0..1), stretched back to 0..1.
export function subRamp(pts, a, b) {
  const at = (u) => { for (let i = 1; i < pts.length; i++) if (u <= pts[i][0]) { const p = pts[i - 1], q = pts[i]; return p[1] + (q[1] - p[1]) * (u - p[0]) / Math.max(1e-6, q[0] - p[0]); } return pts[pts.length - 1][1]; };
  const out = [[0, at(a)]];
  for (const [u, v] of pts) if (u > a && u < b) out.push([(u - a) / (b - a), v]);
  out.push([1, at(b)]);
  return out;
}
