// Audio effect chains (live in the editor and offline for export) and music ducking under voiceover.
import { clipLen } from './model.js';

let irCache = new WeakMap();
function hallIR(ctx) {
  if (irCache.has(ctx)) return irCache.get(ctx);
  const len = Math.floor(ctx.sampleRate * 2.2), b = ctx.createBuffer(2, len, ctx.sampleRate);
  for (let ch = 0; ch < 2; ch++) { const d = b.getChannelData(ch); for (let i = 0; i < len; i++) d[i] = (Math.random() * 2 - 1) * Math.pow(1 - i / len, 3.2); }
  irCache.set(ctx, b); return b;
}
const bq = (ctx, type, f, q = .707, g = 0) => { const n = ctx.createBiquadFilter(); n.type = type; n.frequency.value = f; n.Q.value = q; n.gain.value = g; return n; };
const comp = (ctx, th, ratio) => { const n = ctx.createDynamicsCompressor(); n.threshold.value = th; n.ratio.value = ratio; n.attack.value = .005; n.release.value = .2; return n; };
const gain = (ctx, v) => { const n = ctx.createGain(); n.gain.value = v; return n; };
function serial(nodes) { for (let i = 1; i < nodes.length; i++) nodes[i - 1].connect(nodes[i]); return { input: nodes[0], output: nodes[nodes.length - 1] }; }

// Returns { input, output } nodes for an effect; 'none' is a pass-through gain.
export function afxChain(ctx, type) {
  switch (type) {
    case 'clean': return serial([bq(ctx, 'highpass', 90), bq(ctx, 'lowpass', 9500), bq(ctx, 'notch', 50, 8), comp(ctx, -26, 3), gain(ctx, 1.25)]);
    case 'voice': return serial([bq(ctx, 'highpass', 100), bq(ctx, 'lowshelf', 220, .7, -3), bq(ctx, 'peaking', 3000, 1, 5), bq(ctx, 'highshelf', 9000, .7, 2), comp(ctx, -30, 4), gain(ctx, 1.6)]);
    case 'radio': { const ws = ctx.createWaveShaper(), cv = new Float32Array(1024); for (let i = 0; i < 1024; i++) { const x = i / 512 - 1; cv[i] = Math.tanh(2.5 * x); } ws.curve = cv;
      return serial([bq(ctx, 'highpass', 500), bq(ctx, 'lowpass', 3200), ws, gain(ctx, .9)]); }
    case 'phone': return serial([bq(ctx, 'highpass', 400, 1), bq(ctx, 'lowpass', 3400, 1), bq(ctx, 'peaking', 1700, 1.2, 6), gain(ctx, 1.1)]);
    case 'muffle': return serial([bq(ctx, 'lowpass', 600, .9), gain(ctx, 1.2)]);
    case 'bass': return serial([bq(ctx, 'lowshelf', 120, .7, 9), comp(ctx, -12, 3)]);
    case 'echo': case 'hall': {
      const input = gain(ctx, 1), output = gain(ctx, 1);
      input.connect(output);
      if (type === 'echo') {
        const d = ctx.createDelay(1); d.delayTime.value = .28; const fb = gain(ctx, .38), wet = gain(ctx, .45);
        input.connect(d); d.connect(fb); fb.connect(d); d.connect(wet); wet.connect(output);
      } else {
        const cv = ctx.createConvolver(); cv.buffer = hallIR(ctx); const wet = gain(ctx, .4);
        input.connect(cv); cv.connect(wet); wet.connect(output);
      }
      return { input, output };
    }
    default: { const g = gain(ctx, 1); return { input: g, output: g }; }
  }
}

// How much a 'duck' music clip is lowered at time t: 1 = full level, 0.22 = ducked under a voiceover.
export function duckAt(p, t) {
  let w = 0;
  const R = .35;
  for (const v of p.audio) {
    if (!v.voice) continue;
    const s = v.start, e = v.start + clipLen(v);
    if (t < s - R || t > e + R) continue;
    w = Math.max(w, Math.min(1, Math.min(t - (s - R), (e + R) - t) / R));
  }
  return 1 - .78 * w;
}
