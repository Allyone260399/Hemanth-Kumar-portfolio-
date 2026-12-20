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

export const TRANSITIONS = [
  { id: 'none', name: 'Cut' }, { id: 'dissolve', name: 'Dissolve' }, { id: 'black', name: 'Dip to black' },
  { id: 'white', name: 'Flash' }, { id: 'wipe', name: 'Wipe' }, { id: 'slide', name: 'Slide' },
  { id: 'push', name: 'Push up' }, { id: 'zoom', name: 'Zoom' }, { id: 'blur', name: 'Blur' },
];

export const FONTS = [
  { id: 'sans', name: 'Sans', css: '700 {s}px system-ui, -apple-system, Roboto, "Segoe UI", sans-serif' },
  { id: 'display', name: 'Display', css: '900 {s}px Impact, "Arial Narrow", "Roboto Condensed", sans-serif' },
  { id: 'serif', name: 'Serif', css: '700 {s}px Georgia, "Times New Roman", serif' },
  { id: 'mono', name: 'Mono', css: '700 {s}px ui-monospace, "Roboto Mono", Menlo, monospace' },
  { id: 'script', name: 'Script', css: 'italic 600 {s}px "Brush Script MT", "Dancing Script", cursive' },
];

export const TEXT_ANIMS = ['none', 'fade', 'pop', 'slide', 'type', 'lower'];

export function newProject(name, aspect = '9:16') {
  return {
    id: uid(), name, aspect, fps: 30, background: 'blur', bgColor: '#000000',
    main: [], overlay: [], text: [], audio: [],
    createdAt: Date.now(), updatedAt: Date.now(), thumb: '',
  };
}

const base = () => ({ grade: { ...GRADE }, fx: { ...FX }, look: { id: 'none', amount: 1 },
  transform: { scale: 1, x: 0, y: 0, rotate: 0, flipH: false, flipV: false, fit: 'contain', crop: [0, 0, 0, 0] } });

export function mainClip(m) {
  return { id: uid(), mediaId: m.id, kind: m.kind, in: 0, out: m.kind === 'image' ? 3 : m.duration, duration: 3,
    speed: 1, volume: 1, muted: false, kenburns: m.kind === 'image', transition: { type: 'none', dur: .5 }, ...base() };
}
export function overlayClip(m, start) {
  const c = { id: uid(), mediaId: m.id, kind: m.kind, start, in: 0, out: m.kind === 'image' ? 3 : m.duration, duration: 3,
    speed: 1, volume: 1, muted: false, opacity: 1, kenburns: false,
    key: { on: false, color: '#00ff00', similarity: .32, smoothness: .1, spill: .5 }, ...base() };
  c.transform.scale = .45; c.transform.x = .22; c.transform.y = -.22;
  return c;
}
export function textClip(start, text = 'Your title') {
  return { id: uid(), start, duration: 3, text, font: 'sans', size: 8, color: '#ffffff', bg: 'none', bgColor: '#ff7a45',
    align: 'center', x: .5, y: .5, shadow: true, outline: false, anim: 'pop' };
}
export function audioClip(m, start) {
  return { id: uid(), mediaId: m.id, kind: 'audio', start, in: 0, out: m.duration, speed: 1, volume: 1, fadeIn: 0, fadeOut: 0, voice: false };
}

export const clipLen = (c) => (c.kind === 'image' ? c.duration : (c.out - c.in) / (c.speed || 1));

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
  return { g, fx, split };
}

export function fmt(t, fps) {
  t = Math.max(0, t || 0);
  const m = Math.floor(t / 60), s = Math.floor(t % 60);
  if (fps) return `${m}:${String(s).padStart(2, '0')}:${String(Math.floor((t % 1) * fps)).padStart(2, '0')}`;
  return `${m}:${String(s).padStart(2, '0')}`;
}
