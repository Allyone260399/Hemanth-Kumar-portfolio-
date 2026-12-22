// AI picks: which template suits your clips, and which transition suits each cut.
// Runs on the phone. It looks at the clips themselves (shape, length, brightness, colour, movement,
// whether there is sound) and at any words you type, then scores every template.
import { TEMPLATES } from '../templates.js';
import { layoutMain } from '../model.js';

const img = (src) => new Promise((res) => { const i = new Image(); i.onload = () => res(i); i.onerror = () => res(null); i.src = src; });
const cv = document.createElement('canvas'); cv.width = 32; cv.height = 18;
const cx = cv.getContext('2d', { willReadFrequently: true });

async function statsOf(src) {
  const i = await img(src); if (!i) return null;
  cx.drawImage(i, 0, 0, 32, 18);
  const d = cx.getImageData(0, 0, 32, 18).data;
  let L = 0, S = 0, warm = 0; const lum = new Float32Array(d.length / 4);
  for (let k = 0, j = 0; k < d.length; k += 4, j++) {
    const r = d[k] / 255, g = d[k + 1] / 255, b = d[k + 2] / 255, mx = Math.max(r, g, b), mn = Math.min(r, g, b);
    const l = .2126 * r + .7152 * g + .0722 * b; lum[j] = l; L += l; S += mx ? (mx - mn) / mx : 0; warm += r - b;
  }
  const n = lum.length;
  return { lum, L: L / n, S: S / n, warm: warm / n };
}

// Summary of a set of media records.
export async function analyse(recs) {
  const vis = recs.filter((r) => r.kind === 'video' || r.kind === 'image');
  const out = { n: vis.length, videos: 0, photos: 0, dur: 0, portrait: 0, landscape: 0, square: 0, L: 0, S: 0, warm: 0, motion: 0, music: recs.some((r) => r.kind === 'audio'), longest: 0 };
  let k = 0, mk = 0;
  for (const r of vis) {
    if (r.kind === 'video') { out.videos++; out.dur += r.duration; out.longest = Math.max(out.longest, r.duration); } else { out.photos++; out.dur += 3; }
    const a = r.width / Math.max(1, r.height);
    if (a < .9) out.portrait++; else if (a > 1.15) out.landscape++; else out.square++;
    const th = (r.thumbs || []).slice(0, 4);
    let prev = null;
    for (const t of th) {
      const s = await statsOf(t); if (!s) continue;
      out.L += s.L; out.S += s.S; out.warm += s.warm; k++;
      if (prev) { let m = 0; for (let j = 0; j < s.lum.length; j++) m += Math.abs(s.lum[j] - prev.lum[j]); out.motion += m / s.lum.length; mk++; }
      prev = s;
    }
  }
  if (k) { out.L /= k; out.S /= k; out.warm /= k; }
  if (mk) out.motion /= mk;
  out.motion = Math.min(1, out.motion * 5);
  return out;
}

const words = (s) => (s || '').toLowerCase().split(/[^a-z0-9]+/).filter((w) => w.length > 2);

// Returns templates sorted best first, each with a 0..100 match and the reasons.
export function rank(A, prompt = '') {
  const pw = words(prompt);
  return TEMPLATES.map((T) => {
    let s = 50; const why = [];
    // the words you typed
    if (pw.length) {
      const tw = new Set(words(T.tags + ' ' + T.name + ' ' + T.cat));
      const hit = pw.filter((w) => tw.has(w) || [...tw].some((t) => t.startsWith(w) || w.startsWith(t)));
      if (hit.length) { s += 30 + 8 * hit.length; why.push(`matches “${hit.slice(0, 2).join(', ')}”`); } else s -= 8;
    }
    if (A && A.n) {
      // format: vertical clips suit Reels templates, wide clips suit YouTube ones
      const vert = A.portrait / A.n, wide = A.landscape / A.n;
      if (T.aspect === '9:16') { s += 16 * vert - 8 * wide; if (vert > .5) why.push('your clips are vertical'); }
      else if (T.aspect === '16:9' || T.aspect === '21:9') { s += 16 * wide - 8 * vert; if (wide > .5) why.push('your clips are wide'); }
      else s += 6 * (A.square / A.n);
      // pace: lots of movement suits fast cuts
      s += 14 * (1 - Math.abs((T.motion ?? .5) - A.motion));
      if (A.motion > .55 && (T.motion ?? .5) > .6) why.push('lots of movement');
      if (A.motion < .25 && (T.motion ?? .5) < .4) why.push('calm footage');
      // light and colour
      if (T.dark) { s += A.L < .38 ? 12 : -6; if (A.L < .38) why.push('low-light shots'); }
      if (T.bright) { s += A.L > .5 ? 8 : 0; }
      if (T.warm) { s += A.warm > .05 ? 10 : 0; if (A.warm > .05) why.push('warm colours'); }
      if (T.outdoor && A.S > .35) s += 5;
      // amount of footage
      const want = T.clips || 6;
      s += 8 * (1 - Math.min(1, Math.abs(A.n - want) / want));
      if (T.len) { const r = A.dur / T.len; s += r > .7 && r < 4 ? 6 : 0; }
      if (A.photos > A.videos && T.kb) { s += 6; why.push('photos get slow pan and zoom'); }
    }
    // Raw points become a match percentage on a soft curve, so strong matches do not all read 99%.
    return { T, raw: s, score: Math.max(1, Math.min(99, Math.round(100 / (1 + Math.exp(-(s - 82) / 17))))), why };
  }).sort((a, b) => b.raw - a.raw);
}

// AI transition pick for every cut: looks at how different the two shots are, how fast they move
// and where the music beats fall.
export async function pickTransitions(P, media, { beats = [] } = {}) {
  const L = layoutMain(P);
  const out = [];
  for (let i = 1; i < L.length; i++) {
    const a = L[i - 1].clip, b = L[i].clip, ma = media.get(a.mediaId), mb = media.get(b.mediaId);
    const ta = ma && ma.thumbs && ma.thumbs[ma.thumbs.length - 1], tb = mb && mb.thumbs && mb.thumbs[0];
    const sa = ta ? await statsOf(ta) : null, sb = tb ? await statsOf(tb) : null;
    let diff = .5, dark = false, bright = false;
    if (sa && sb) {
      let m = 0; for (let j = 0; j < sa.lum.length; j++) m += Math.abs(sa.lum[j] - sb.lum[j]);
      diff = Math.min(1, m / sa.lum.length * 3); dark = sb.L < .3 || sa.L < .3; bright = sb.L > .65;
    }
    const cut = L[i].start;
    const onBeat = beats.some((t) => Math.abs(t - cut) < .12);
    const fast = (a.speed || 1) > 1.2 || (b.speed || 1) > 1.2 || (a.kind === 'video' && (a.out - a.in) / (a.speed || 1) < 1.6);
    const still = a.kind === 'image' && b.kind === 'image';
    let type, dur;
    if (onBeat && fast) { type = ['whip', 'glitch', 'zoom'][i % 3]; dur = .25; }
    else if (onBeat) { type = diff > .5 ? 'flash' : 'zoom'; dur = .3; if (type === 'flash') type = 'white'; }
    else if (still) { type = ['dissolve', 'slide', 'push', 'iris'][i % 4]; dur = .6; }
    else if (dark) { type = 'black'; dur = .6; }
    else if (bright && diff > .6) { type = 'leak'; dur = .7; }
    else if (fast) { type = ['whip', 'spin', 'zoom'][i % 3]; dur = .3; }
    else if (diff > .7) { type = ['blur', 'leak', 'dissolve'][i % 3]; dur = .6; }
    else { type = 'dissolve'; dur = .5; }
    out.push({ clip: b, type, dur });
  }
  return out;
}
