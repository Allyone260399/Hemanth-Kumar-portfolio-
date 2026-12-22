// Offline audio mix of the whole timeline: clip volumes, crossfades, fades, speed (and ramps), effects and ducking.
import { layoutMain, clipLen, totalDuration, speedAt } from './model.js';
import { afxChain, duckAt } from './audiofx.js';
import { denoiseBuffer } from './ai/denoise.js';

const decoded = new Map();
export async function decodeMedia(rec, ctx) {
  if (decoded.has(rec.id)) return decoded.get(rec.id);
  const p = (async () => {
    try { return await ctx.decodeAudioData(await rec.blob.arrayBuffer()); } catch (_) { return null; } // no audio track
  })();
  decoded.set(rec.id, p);
  return p;
}

// opts.speechOnly leaves out music (audio clips that are not voiceovers), for captions.
export async function mixTimeline(p, media, sampleRate = 48000, opts = {}) {
  const dur = Math.max(.1, totalDuration(p));
  const ctx = new OfflineAudioContext(opts.mono ? 1 : 2, Math.ceil(dur * sampleRate), sampleRate);
  const items = [];
  const L = layoutMain(p);
  const T = p.tracks || {};
  L.forEach((e, i) => {
    const c = e.clip; if (c.kind !== 'video' || c.muted || (T.main && T.main.muted)) return;
    const next = L[i + 1];
    items.push({ c, start: e.start, len: e.end - e.start, fadeIn: e.tin, fadeOut: next ? next.tin : 0, vol: c.volume });
  });
  for (const c of p.overlay) if (c.kind === 'video' && !c.muted && !(T.overlay && T.overlay.muted)) items.push({ c, start: c.start, len: clipLen(c), vol: c.volume });
  for (const c of p.audio) { if ((opts.speechOnly && !c.voice) || (T.audio && T.audio.muted && !opts.speechOnly)) continue; items.push({ c, start: c.start, len: clipLen(c), vol: c.volume, fadeIn: c.fadeIn, fadeOut: c.fadeOut, duck: c.duck }); }
  for (const it of items) {
    const rec = media.get(it.c.mediaId); if (!rec) continue;
    let buf = await decodeMedia(rec, ctx); if (!buf) continue;
    const c = it.c;
    // AI noise removal: the whole source is cleaned once (cached), then blended with the original.
    let clean = null;
    if (c.denoise && c.denoise.on && !opts.raw) { clean = await denoiseBuffer(buf, c.denoise.model || 'gtcrn', rec.id); if (clean === buf) clean = null; }
    const mix = clean ? Math.max(0, Math.min(1, c.denoise.mix ?? 1)) : 0;
    const srcs = clean && mix > 0 && mix < 1 ? [[clean, mix], [buf, 1 - mix]] : clean && mix >= 1 ? [[clean, 1]] : [[buf, 1]];
    for (const [b, level] of srcs) {
    const src = ctx.createBufferSource(); src.buffer = b;
    // Speed: constant, or stepped along a ramp.
    if (c.ramp && c.ramp.pts) { for (let t = 0; t < it.len; t += 1 / 30) src.playbackRate.setValueAtTime(speedAt(c, t), it.start + t); }
    else src.playbackRate.value = c.speed || 1;
    const g = ctx.createGain(), v = it.vol ?? 1;
    if (it.duck && !opts.speechOnly) {
      for (let t = 0; t < it.len; t += 1 / 20) g.gain.linearRampToValueAtTime(v * duckAt(p, it.start + t) * fadeK(it, t), it.start + t);
    } else {
      g.gain.setValueAtTime(it.fadeIn ? 0 : v, it.start);
      if (it.fadeIn) g.gain.linearRampToValueAtTime(v, it.start + it.fadeIn);
      if (it.fadeOut) { g.gain.setValueAtTime(v, it.start + it.len - it.fadeOut); g.gain.linearRampToValueAtTime(0, it.start + it.len); }
    }
    const fx = afxChain(ctx, opts.speechOnly ? 'none' : (c.afx || 'none'));
    const lv = ctx.createGain(); lv.gain.value = level;
    src.connect(lv); lv.connect(fx.input); fx.output.connect(g); g.connect(ctx.destination);
    src.start(it.start, c.in || 0, Math.max(0.01, (c.out || buf.duration) - (c.in || 0)));
    src.stop(it.start + it.len);
    }
  }
  return ctx.startRendering();
}
function fadeK(it, t) {
  let k = 1;
  if (it.fadeIn && t < it.fadeIn) k = t / it.fadeIn;
  if (it.fadeOut && it.len - t < it.fadeOut) k = Math.min(k, (it.len - t) / it.fadeOut);
  return k;
}
