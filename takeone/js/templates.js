// Templates: ready-made edits. Pick clips and photos and they are cut, graded and titled to the template.
import { newProject, mainClip, textClip, audioClip, shapeClip, overlayClip } from './model.js';

export const TEMPLATES = [
  { id: 'reel', name: 'Beat Reel', aspect: '9:16', cat: 'Reels', clips: 8, len: 15, music: 'pop', tags: 'reel shorts tiktok beat fast dance party friends trend energetic', motion: .8, slot: 1.1, tr: ['zoom', .25], look: 'vivid', kb: true, fx: { sharpen: .2 },
    desc: 'Fast cuts with zoom transitions and a bold title, for Reels and Shorts.',
    texts: [{ t: .2, d: 2.2, text: 'YOUR\nSTORY', s: { font: 'display', size: 10, anim: 'pop', y: .42 } }],
    shapes: [{ t: .2, d: 2.2, type: 'emoji', emoji: '🔥', tr: { x: .26, y: -.3, scale: .2 } }] },
  { id: 'news', name: 'News intro', aspect: '16:9', cat: 'News', clips: 4, len: 20, music: 'cine', tags: 'news breaking report update live interview city politics journalist', motion: .3, slot: 3, tr: ['black', .5], look: 'news',
    desc: 'Studio grade, breaking-news strap, location lower third and a ticker bar.',
    texts: [{ t: .4, d: 4, text: 'BREAKING NEWS', s: { font: 'sans', size: 6, bg: 'box', bgColor: '#d7263d', anim: 'slide', x: .06, y: .72, align: 'left' } },
      { t: 1, d: 3.6, text: 'Bengaluru · Live', s: { font: 'sans', size: 4, bg: 'box', bgColor: '#1d3b8f', anim: 'lower', x: .06, y: .82, align: 'left' } },
      { t: 0, d: 'all', text: 'Latest updates as they come in  •  Stay with us for more', s: { font: 'sans', size: 3.2, color: '#ffffff', bg: 'none', anim: 'none', x: .03, y: .955, align: 'left', shadow: false } }],
    shapes: [{ t: 0, d: 'all', type: 'rect', fill: '#000000cc', aspect: .06, tr: { scale: 1, y: .455, fit: 'contain' } }] },
  { id: 'vlog', name: 'Vlog', aspect: '16:9', cat: 'YouTube', clips: 10, len: 45, music: 'lofi', tags: 'vlog day life youtube talk diary cafe home routine study', motion: .4, face: 1, slot: 4, tr: ['dissolve', .6], look: 'film',
    desc: 'Film look, soft dissolves and a typewriter title.',
    texts: [{ t: .3, d: 3, text: 'Day 1', s: { font: 'mono', size: 7, anim: 'type', color: '#ffc857' } }] },
  { id: 'travel', name: 'Travel', aspect: '9:16', cat: 'Travel', clips: 8, len: 30, music: 'acoustic', tags: 'travel trip holiday vacation beach mountain sunset nature road adventure explore', motion: .5, warm: 1, outdoor: 1, slot: 2.6, tr: ['dissolve', .8], look: 'golden', kb: true,
    desc: 'Golden-hour grade, slow pan and zoom on photos, place caption.',
    texts: [{ t: .3, d: 3.5, text: 'Somewhere beautiful', s: { font: 'script', size: 8, anim: 'fade', y: .78 } }],
    shapes: [{ t: .3, d: 3.5, type: 'emoji', emoji: '📍', tr: { x: 0, y: .17, scale: .1 } }] },
  { id: 'trailer', name: 'Trailer', aspect: '21:9', cat: 'YouTube', clips: 6, len: 30, music: 'cine', tags: 'trailer movie film cinematic epic short film teaser dramatic', motion: .6, dark: 1, slot: 2.2, tr: ['black', .7], look: 'teal', fx: { grain: .2, vignette: .4 },
    desc: 'Cinema-wide, teal and orange, dips to black and big title cards.',
    texts: [{ t: .5, d: 2, text: 'THIS SUMMER', s: { font: 'display', size: 12, anim: 'fade', color: '#ffffff' } },
      { t: 'end', d: 2.5, text: 'COMING SOON', s: { font: 'display', size: 12, anim: 'fade', color: '#ffc857' } }] },
  { id: 'promo', name: 'Product promo', aspect: '1:1', cat: 'Promo', clips: 5, len: 15, music: 'corporate', tags: 'product promo shop sale business brand ad launch store new offer', motion: .3, bright: 1, slot: 1.6, tr: ['slide', .3], look: 'studio', kb: true,
    desc: 'Clean studio look, sliding cuts and a NEW badge for feeds.',
    texts: [{ t: .2, d: 2.5, text: 'NEW', s: { font: 'sans', size: 7, bg: 'pill', bgColor: '#ff7a45', anim: 'pop', y: .16 } },
      { t: 'end', d: 2, text: 'Shop now', s: { font: 'sans', size: 7, bg: 'pill', bgColor: '#ffffff', color: '#120b1f', anim: 'pop', y: .82 } }] },
  { id: 'neon', name: 'Night neon', aspect: '9:16', cat: 'Reels', clips: 6, len: 12, music: 'edm', tags: 'night party club city neon lights concert festival dj', motion: .7, dark: 1,
    slot: 1.4, tr: ['glitch', .35], look: 'moon', fx: { vignette: .3 },
    desc: 'Glitch cuts, a cool night grade and a flickering neon title.', color: ['#120024', '#ff2bd6'],
    texts: [{ t: .2, d: 3, text: 'TONIGHT', s: { font: 'monoton', size: 9, anim: 'flicker', style: 'neon', color: '#ffffff', c2: '#ff2bd6', shadow: false } }] },
  { id: 'birthday', name: 'Birthday', aspect: '9:16', cat: 'Reels', clips: 8, len: 20, music: 'pop', tags: 'birthday party celebration cake kids family friends anniversary surprise', motion: .5, bright: 1, face: 1,
    slot: 2.2, tr: ['zoom', .4], look: 'vivid', kb: true,
    desc: 'Bright colours, bouncy gold title and party stickers.', color: ['#ff4d8d', '#ffc857'],
    texts: [{ t: .3, d: 3, text: 'Happy Birthday!', s: { font: 'pacifico', size: 8, anim: 'bounce', style: 'gold', color: '#ffffff', shadow: false, y: .4 } }],
    shapes: [{ t: .3, d: 3, type: 'emoji', emoji: '🎉', tr: { x: -.28, y: -.3, scale: .18 } }, { t: .5, d: 2.8, type: 'emoji', emoji: '🎂', tr: { x: .28, y: .28, scale: .18 } }] },
  { id: 'fitness', name: 'Workout', aspect: '9:16', cat: 'Reels', clips: 8, len: 15, music: 'edm', tags: 'gym fitness workout sport run training exercise football cricket match', motion: .9,
    slot: 1.2, tr: ['whip', .25], look: 'bleach', fx: { sharpen: .35, vignette: .25 },
    desc: 'Whip pans on the beat, punchy contrast and a 3D title.', color: ['#111111', '#ff3d00'],
    texts: [{ t: .2, d: 2.4, text: 'NO DAYS OFF', s: { font: 'bebas', size: 13, anim: 'zoom', style: '3d', color: '#ffffff', c2: '#ff3d00', shadow: false } }] },
  { id: 'food', name: 'Food diary', aspect: '4:5', cat: 'Promo', clips: 6, len: 18, music: 'acoustic', tags: 'food recipe cooking kitchen restaurant cafe coffee dessert street food chef', motion: .3, warm: 1,
    slot: 2.6, tr: ['slide', .35], look: 'warm', kb: true,
    desc: 'Warm grade, slow push-ins and a hand-written highlighter title.', color: ['#3a1d0b', '#ffb84d'],
    texts: [{ t: .3, d: 3.2, text: 'Tasty bites', s: { font: 'marker', size: 8, anim: 'pop', style: 'highlight', color: '#1a1a1a', c2: '#ffe14d', shadow: false, y: .8 } }] },
  { id: 'wedding', name: 'Wedding film', aspect: '16:9', cat: 'YouTube', clips: 10, len: 60, music: 'ambient', tags: 'wedding love couple romantic engagement marriage bride proposal', motion: .2, warm: 1, face: 1,
    slot: 4, tr: ['dissolve', 1], look: 'film', fx: { grain: .12, vignette: .3 }, kb: true,
    desc: 'Soft film grade, long dissolves and an elegant gold title.', color: ['#2b2118', '#f2d7a7'],
    texts: [{ t: .6, d: 4, text: 'Forever begins', s: { font: 'cinzel', size: 7, anim: 'fade', style: 'gold', color: '#ffffff', shadow: false } }] },
  { id: 'gaming', name: 'Game montage', aspect: '16:9', cat: 'YouTube', clips: 8, len: 30, music: 'edm', tags: 'gaming game stream esports montage clip highlight play kill win', motion: .9, dark: 1,
    slot: 2, tr: ['pixel', .4], look: 'vivid', fx: { sharpen: .3 },
    desc: 'Pixel transitions, retro arcade title and a glitchy finish.', color: ['#0b1030', '#20d5ec'],
    texts: [{ t: .3, d: 2.6, text: 'GAME ON', s: { font: 'pixel', size: 8, anim: 'pop', style: 'retro', color: '#ffffff', shadow: false } }] },
];

export const TEMPLATE_CATS = ['All', 'Reels', 'YouTube', 'News', 'Travel', 'Promo'];
// Thumbnail: the picture from the design where there is one, otherwise a gradient in the template's colours.
export const tplThumb = (T) => (['reel', 'news', 'vlog', 'travel', 'trailer', 'promo'].includes(T.id) ? `img/tpl/${T.id}.webp` : '');

// opts.music: an audio record to use as the soundtrack. opts.aspect overrides the template's format.
export function applyTemplate(T, recs, name, opts = {}) {
  const p = newProject(name || T.name, opts.aspect || T.aspect);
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
