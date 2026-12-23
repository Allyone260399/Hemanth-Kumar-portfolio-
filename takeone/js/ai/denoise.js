// AI noise removal with neural speech enhancement models that run on the phone:
// GTCRN (default, best for speech) and RNNoise (lighter). Both run in an AudioWorklet at 48 kHz.
import { GtcrnWorkletNode, RnnoiseWorkletNode, loadGtcrn, loadRnnoise } from '../../vendor/noise/index.js';

export const DN_MODELS = [['gtcrn', 'Studio voice', 'Best for speech, removes wind, traffic, hum and crowd noise'], ['rnnoise', 'Light', 'Faster, for older phones']];
const base = new URL('../../vendor/noise/', import.meta.url).href;
const WORKLET = { gtcrn: base + 'gtcrn/workletProcessor.js', rnnoise: base + 'rnnoise/workletProcessor.js' };
// Delay the models add, in samples at 48 kHz, so the clean sound can be blended with the original in step.
export const LATENCY = { gtcrn: 640, rnnoise: 640 };

const bins = new Map();
function binary(model) {
  if (!bins.has(model)) {
    bins.set(model, model === 'rnnoise' ? loadRnnoise({ url: base + 'rnnoise.wasm', simdUrl: base + 'rnnoise_simd.wasm' }) : loadGtcrn({ url: base + 'gtcrn.wasm' }));
    bins.get(model).catch(() => bins.delete(model));
  }
  return bins.get(model);
}
const modules = new WeakMap();
async function addModule(ctx, model) {
  let m = modules.get(ctx); if (!m) { m = new Map(); modules.set(ctx, m); }
  if (!m.has(model)) m.set(model, ctx.audioWorklet.addModule(WORKLET[model]));
  return m.get(model);
}
export const supported = () => typeof AudioWorkletNode !== 'undefined' && typeof WebAssembly !== 'undefined';

// Ready-to-use node for a context, or null while it loads (call again later).
const ready = new WeakMap();
export function liveNode(ctx, model) {
  if (!supported() || ctx.sampleRate !== 48000 && !(model === 'gtcrn' && ctx.sampleRate === 16000)) return null;
  let r = ready.get(ctx); if (!r) { r = {}; ready.set(ctx, r); }
  if (r[model] && r[model].bin) return make(ctx, model, r[model].bin);
  if (!r[model]) {
    r[model] = { loading: Promise.all([binary(model), addModule(ctx, model)]).then(([bin]) => { r[model].bin = bin; }).catch((e) => { console.warn('denoise', e); }) };
  }
  return null;
}
export function whenReady(ctx, model) { const r = ready.get(ctx); return r && r[model] ? r[model].loading : Promise.resolve(); }
function make(ctx, model, bin) {
  const C = model === 'rnnoise' ? RnnoiseWorkletNode : GtcrnWorkletNode;
  return new C(ctx, { maxChannels: 2, wasmBinary: bin.slice(0) });
}

// Clean, dry, and a blend of the two with the dry path delayed to line up with the model.
export function denoiseChain(ctx, model, mix, node) {
  const input = ctx.createGain(), output = ctx.createGain();
  const wet = ctx.createGain(), dry = ctx.createGain(), d = ctx.createDelay(0.1);
  d.delayTime.value = LATENCY[model] / ctx.sampleRate;
  wet.gain.value = Math.max(0, Math.min(1, mix)); dry.gain.value = 1 - wet.gain.value;
  input.connect(node); node.connect(wet); wet.connect(output);
  input.connect(d); d.connect(dry); dry.connect(output);
  return { input, output, node, destroy() { try { node.destroy(); } catch (e) { /* gone */ } } };
}

// Offline: returns a cleaned copy of a whole decoded buffer (cached), for the export mix.
const offCache = new Map();
export function denoiseBuffer(buf, model, key) {
  const k = key + '|' + model;
  if (!offCache.has(k)) offCache.set(k, run(buf, model).catch((e) => { console.warn('denoise offline', e); offCache.delete(k); return buf; }));
  return offCache.get(k);
}
async function run(buf, model) {
  if (!supported() || typeof OfflineAudioContext === 'undefined') return buf;
  const SR = 48000, ch = Math.min(2, buf.numberOfChannels), pad = 0.25, lat = LATENCY[model];
  const len = Math.ceil((buf.duration + pad) * SR) + lat + 256;
  const ctx = new OfflineAudioContext(ch, len, SR);
  const bin = await binary(model);
  await addModule(ctx, model);
  const node = make(ctx, model, bin);
  const src = ctx.createBufferSource(); src.buffer = buf;
  src.connect(node); node.connect(ctx.destination); src.start(pad);
  // Give the model time to start inside the worklet before any sound reaches it.
  const q = 128 / SR;
  ctx.suspend(Math.floor(pad / 2 / q) * q).then(async () => { await new Promise((r) => setTimeout(r, 900)); ctx.resume(); });
  const out = await ctx.startRendering();
  try { node.destroy(); } catch (e) { /* gone */ }
  // Cut the padding and the model latency off the front.
  const skip = Math.round(pad * SR) + lat, n = Math.round(buf.duration * SR);
  const res = new AudioBuffer({ numberOfChannels: ch, length: n, sampleRate: SR });
  let energy = 0;
  for (let c = 0; c < ch; c++) { const d = out.getChannelData(c).subarray(skip, skip + n); res.copyToChannel(d, c); for (let i = 0; i < d.length; i += 64) energy += Math.abs(d[i]); }
  if (energy === 0) return buf; // the model did not start: keep the original rather than export silence
  return res;
}
