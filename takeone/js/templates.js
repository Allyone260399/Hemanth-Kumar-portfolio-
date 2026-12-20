// Templates: ready-made edits. Pick clips and photos and they are cut, graded and titled to the template.
import { newProject, mainClip, textClip, audioClip, shapeClip, overlayClip } from './model.js';

export const TEMPLATES = [
  { id: 'reel', name: 'Beat Reel', aspect: '9:16', slot: 1.1, tr: ['zoom', .25], look: 'vivid', kb: true, fx: { sharpen: .2 },
    desc: 'Fast cuts with zoom transitions and a bold title, for Reels and Shorts.',
    texts: [{ t: .2, d: 2.2, text: 'YOUR\nSTORY', s: { font: 'display', size: 10, anim: 'pop', y: .42 } }],
    shapes: [{ t: .2, d: 2.2, type: 'emoji', emoji: '🔥', tr: { x: .26, y: -.3, scale: .2 } }] },
  { id: 'news', name: 'News intro', aspect: '16:9', slot: 3, tr: ['black', .5], look: 'news',
    desc: 'Studio grade, breaking-news strap, location lower third and a ticker bar.',
    texts: [{ t: .4, d: 4, text: 'BREAKING NEWS', s: { font: 'sans', size: 6, bg: 'box', bgColor: '#d7263d', anim: 'slide', x: .06, y: .72, align: 'left' } },
      { t: 1, d: 3.6, text: 'Bengaluru · Live', s: { font: 'sans', size: 4, bg: 'box', bgColor: '#1d3b8f', anim: 'lower', x: .06, y: .82, align: 'left' } },
      { t: 0, d: 'all', text: 'Latest updates as they come in  •  Stay with us for more', s: { font: 'sans', size: 3.2, color: '#ffffff', bg: 'none', anim: 'none', x: .03, y: .955, align: 'left', shadow: false } }],
    shapes: [{ t: 0, d: 'all', type: 'rect', fill: '#000000cc', aspect: .06, tr: { scale: 1, y: .455, fit: 'contain' } }] },
  { id: 'vlog', name: 'Vlog', aspect: '16:9', slot: 4, tr: ['dissolve', .6], look: 'film',
    desc: 'Film look, soft dissolves and a typewriter title.',
    texts: [{ t: .3, d: 3, text: 'Day 1', s: { font: 'mono', size: 7, anim: 'type', color: '#ffc857' } }] },
  { id: 'travel', name: 'Travel', aspect: '9:16', slot: 2.6, tr: ['dissolve', .8], look: 'golden', kb: true,
    desc: 'Golden-hour grade, slow pan and zoom on photos, place caption.',
    texts: [{ t: .3, d: 3.5, text: 'Somewhere beautiful', s: { font: 'script', size: 8, anim: 'fade', y: .78 } }],
    shapes: [{ t: .3, d: 3.5, type: 'emoji', emoji: '📍', tr: { x: 0, y: .17, scale: .1 } }] },
  { id: 'trailer', name: 'Trailer', aspect: '21:9', slot: 2.2, tr: ['black', .7], look: 'teal', fx: { grain: .2, vignette: .4 },
    desc: 'Cinema-wide, teal and orange, dips to black and big title cards.',
    texts: [{ t: .5, d: 2, text: 'THIS SUMMER', s: { font: 'display', size: 12, anim: 'fade', color: '#ffffff' } },
      { t: 'end', d: 2.5, text: 'COMING SOON', s: { font: 'display', size: 12, anim: 'fade', color: '#ffc857' } }] },
  { id: 'promo', name: 'Product promo', aspect: '1:1', slot: 1.6, tr: ['slide', .3], look: 'studio', kb: true,
    desc: 'Clean studio look, sliding cuts and a NEW badge for feeds.',
    texts: [{ t: .2, d: 2.5, text: 'NEW', s: { font: 'sans', size: 7, bg: 'pill', bgColor: '#ff7a45', anim: 'pop', y: .16 } },
      { t: 'end', d: 2, text: 'Shop now', s: { font: 'sans', size: 7, bg: 'pill', bgColor: '#ffffff', color: '#120b1f', anim: 'pop', y: .82 } }] },
];

export function applyTemplate(T, recs, name) {
  const p = newProject(name || T.name, T.aspect);
  const vis = recs.filter((r) => r.kind === 'video' || r.kind === 'image');
  vis.forEach((r, i) => {
    const c = mainClip(r);
    if (r.kind === 'video') { const len = Math.min(T.slot + (i ? T.tr[1] : 0), r.duration); c.in = Math.max(0, (r.duration - len) / 2); c.out = c.in + len; }
    else { c.duration = T.slot + (i ? T.tr[1] : 0); c.kenburns = !!T.kb; }
    if (i) c.transition = { type: T.tr[0], dur: T.tr[1] };
    c.look = { id: T.look, amount: 1 };
    if (T.fx) Object.assign(c.fx, T.fx);
    p.main.push(c);
  });
  const total = p.main.reduce((a, c, i) => a + (c.kind === 'image' ? c.duration : c.out - c.in) - (i ? T.tr[1] : 0), 0) || 4;
  const when = (t, d) => (t === 'end' ? Math.max(0, total - d) : t);
  for (const x of T.texts || []) {
    const d = x.d === 'all' ? total : Math.min(x.d, total);
    p.text.push(Object.assign(textClip(when(x.t, d), x.text), x.s, { duration: d }));
  }
  for (const s of T.shapes || []) {
    const d = s.d === 'all' ? total : Math.min(s.d, total);
    const c = shapeClip(when(s.t, d), s.type, s.type === 'emoji' ? { emoji: s.emoji } : { fill: s.fill, aspect: s.aspect, strokeW: 0 });
    c.duration = d; Object.assign(c.transform, s.tr); if (s.type !== 'emoji') c.anim = 'none';
    p.overlay.push(c);
  }
  const music = recs.find((r) => r.kind === 'audio');
  if (music) { const a = audioClip(music, 0); a.out = Math.min(music.duration, total); a.fadeOut = Math.min(2, total / 4); a.duck = true; p.audio.push(a); }
  return p;
}
export { overlayClip };
