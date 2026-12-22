// Sounds made on the phone: sound effects and music loops, rendered with Web Audio and saved as WAV.
// They need no internet and are free to use anywhere (TakeOne made them, there is no licence to follow).
const SR = 44100;

function noiseBuffer(ctx, sec, pink = false) {
  const n = Math.ceil(sec * ctx.sampleRate), b = ctx.createBuffer(1, n, ctx.sampleRate), d = b.getChannelData(0);
  let b0 = 0, b1 = 0, b2 = 0;
  for (let i = 0; i < n; i++) {
    const w = Math.random() * 2 - 1;
    if (pink) { b0 = .99765 * b0 + w * .099046; b1 = .963 * b1 + w * .2965164; b2 = .57 * b2 + w * 1.0526913; d[i] = (b0 + b1 + b2 + w * .1848) * .2; } else d[i] = w;
  }
  return b;
}
const env = (g, t, a, peak, dec, end = 0.0001) => { g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(peak, t + a); g.gain.exponentialRampToValueAtTime(end, t + a + dec); };
function osc(ctx, type, f, t, dur, out, level = .3, a = .005, dec) {
  const o = ctx.createOscillator(), g = ctx.createGain(); o.type = type; o.frequency.setValueAtTime(f, t);
  env(g, t, a, level, dec ?? dur); o.connect(g); g.connect(out); o.start(t); o.stop(t + a + (dec ?? dur) + .05); return o;
}
function noise(ctx, t, dur, out, { type = 'bandpass', f = 1000, q = 1, level = .3, a = .005, f2, pink } = {}) {
  const s = ctx.createBufferSource(); s.buffer = noiseBuffer(ctx, dur + a + .1, pink);
  const fl = ctx.createBiquadFilter(); fl.type = type; fl.frequency.setValueAtTime(f, t); fl.Q.value = q;
  if (f2) fl.frequency.exponentialRampToValueAtTime(f2, t + a + dur);
  const g = ctx.createGain(); env(g, t, a, level, dur);
  s.connect(fl); fl.connect(g); g.connect(out); s.start(t); s.stop(t + a + dur + .1);
  return fl;
}
const mtof = (m) => 440 * Math.pow(2, (m - 69) / 12);

/* ---------- drums and instruments ---------- */
function kick(ctx, t, out, lv = .9) { const o = ctx.createOscillator(), g = ctx.createGain(); o.frequency.setValueAtTime(150, t); o.frequency.exponentialRampToValueAtTime(42, t + .12); env(g, t, .002, lv, .38); o.connect(g); g.connect(out); o.start(t); o.stop(t + .45); }
function snare(ctx, t, out, lv = .35) { noise(ctx, t, .18, out, { type: 'highpass', f: 1500, level: lv }); osc(ctx, 'triangle', 190, t, .1, out, lv * .6); }
function clap(ctx, t, out, lv = .3) { for (let i = 0; i < 3; i++) noise(ctx, t + i * .011, .05, out, { f: 1400, q: .8, level: lv }); noise(ctx, t + .033, .2, out, { f: 1200, q: .7, level: lv * .7 }); }
function hat(ctx, t, out, lv = .12, open = false) { noise(ctx, t, open ? .22 : .04, out, { type: 'highpass', f: 7500, level: lv }); }
function bass(ctx, m, t, d, out, lv = .32) {
  const o = ctx.createOscillator(), f = ctx.createBiquadFilter(), g = ctx.createGain();
  o.type = 'sawtooth'; o.frequency.value = mtof(m); f.type = 'lowpass'; f.frequency.setValueAtTime(900, t); f.frequency.exponentialRampToValueAtTime(220, t + d);
  g.gain.setValueAtTime(.0001, t); g.gain.exponentialRampToValueAtTime(lv, t + .01); g.gain.setValueAtTime(lv, t + d * .8); g.gain.exponentialRampToValueAtTime(.0001, t + d);
  o.connect(f); f.connect(g); g.connect(out); o.start(t); o.stop(t + d + .05);
}
function pad(ctx, notes, t, d, out, lv = .07, type = 'sawtooth', cut = 1400) {
  const f = ctx.createBiquadFilter(); f.type = 'lowpass'; f.frequency.value = cut; f.Q.value = .5;
  const g = ctx.createGain(); g.gain.setValueAtTime(.0001, t); g.gain.linearRampToValueAtTime(lv, t + Math.min(.6, d / 3)); g.gain.setValueAtTime(lv, t + d * .75); g.gain.linearRampToValueAtTime(.0001, t + d);
  f.connect(g); g.connect(out);
  for (const m of notes) for (const det of [-7, 7]) { const o = ctx.createOscillator(); o.type = type; o.frequency.value = mtof(m); o.detune.value = det; o.connect(f); o.start(t); o.stop(t + d + .05); }
}
function keys(ctx, notes, t, d, out, lv = .08) { // electric piano: sine with a soft bell and tremolo
  for (const m of notes) {
    const o = ctx.createOscillator(), o2 = ctx.createOscillator(), g = ctx.createGain(), g2 = ctx.createGain();
    o.frequency.value = mtof(m); o2.frequency.value = mtof(m) * 4; g2.gain.value = .15;
    env(g, t, .01, lv, d); o.connect(g); o2.connect(g2); g2.connect(g); g.connect(out);
    o.start(t); o2.start(t); o.stop(t + d + .1); o2.stop(t + d + .1);
  }
}
// Plucked string (Karplus-Strong), rendered into a buffer.
function pluck(ctx, m, t, out, lv = .35, dur = 1.4) {
  const f = mtof(m), n = Math.ceil(dur * ctx.sampleRate), b = ctx.createBuffer(1, n, ctx.sampleRate), d = b.getChannelData(0);
  const p = Math.max(2, Math.round(ctx.sampleRate / f)), ring = new Float32Array(p);
  for (let i = 0; i < p; i++) ring[i] = Math.random() * 2 - 1;
  let idx = 0;
  for (let i = 0; i < n; i++) { const nx = (idx + 1) % p; const v = (ring[idx] + ring[nx]) * .4985; d[i] = ring[idx]; ring[idx] = v; idx = nx; }
  const s = ctx.createBufferSource(), g = ctx.createGain(); s.buffer = b; g.gain.value = lv; s.connect(g); g.connect(out); s.start(t);
}
function lead(ctx, m, t, d, out, lv = .07) {
  const o = ctx.createOscillator(), f = ctx.createBiquadFilter(), g = ctx.createGain();
  o.type = 'square'; o.frequency.value = mtof(m); f.type = 'lowpass'; f.frequency.value = 2600;
  env(g, t, .01, lv, d); o.connect(f); f.connect(g); g.connect(out); o.start(t); o.stop(t + d + .05);
}
function reverb(ctx, out, wet = .25, sec = 2.2) {
  const cv = ctx.createConvolver(), len = Math.floor(ctx.sampleRate * sec), b = ctx.createBuffer(2, len, ctx.sampleRate);
  for (let c = 0; c < 2; c++) { const d = b.getChannelData(c); for (let i = 0; i < len; i++) d[i] = (Math.random() * 2 - 1) * Math.pow(1 - i / len, 3); }
  cv.buffer = b; const g = ctx.createGain(); g.gain.value = wet; cv.connect(g); g.connect(out);
  const input = ctx.createGain(); input.connect(out); input.connect(cv);
  return input;
}

/* ---------- sound effects ---------- */
export const SFX = [
  { id: 'whoosh', name: 'Whoosh', dur: 1.1, tags: 'transition swish swoosh fast', make(c, o) { noise(c, .02, .9, o, { f: 300, f2: 3500, q: 1.2, level: .6, a: .35 }); } },
  { id: 'swish', name: 'Quick swish', dur: .5, tags: 'transition whip', make(c, o) { noise(c, 0, .35, o, { f: 4000, f2: 700, q: 2, level: .55, a: .08 }); } },
  { id: 'riser', name: 'Riser', dur: 3.2, tags: 'build up tension intro', make(c, o) { noise(c, 0, 3, o, { f: 200, f2: 6000, q: 3, level: .35, a: 2.8 }); const x = c.createOscillator(), g = c.createGain(); x.type = 'sawtooth'; x.frequency.setValueAtTime(110, 0); x.frequency.exponentialRampToValueAtTime(880, 3); g.gain.setValueAtTime(.0001, 0); g.gain.exponentialRampToValueAtTime(.12, 2.9); g.gain.exponentialRampToValueAtTime(.0001, 3.1); x.connect(g); g.connect(o); x.start(0); x.stop(3.15); } },
  { id: 'boom', name: 'Cinematic boom', dur: 3, tags: 'impact hit trailer bass drop', make(c, o) { const x = c.createOscillator(), g = c.createGain(); x.frequency.setValueAtTime(90, 0); x.frequency.exponentialRampToValueAtTime(28, 1.5); env(g, 0, .005, 1, 2.6); x.connect(g); g.connect(o); x.start(0); x.stop(2.8); noise(c, 0, 1.2, o, { type: 'lowpass', f: 400, level: .5 }); } },
  { id: 'pop', name: 'Pop', dur: .3, tags: 'bubble ui text appear', make(c, o) { const x = c.createOscillator(), g = c.createGain(); x.frequency.setValueAtTime(900, 0); x.frequency.exponentialRampToValueAtTime(180, .1); env(g, 0, .003, .6, .14); x.connect(g); g.connect(o); x.start(0); x.stop(.2); } },
  { id: 'click', name: 'Click', dur: .15, tags: 'ui tap button', make(c, o) { noise(c, 0, .02, o, { type: 'highpass', f: 2500, level: .7, a: .001 }); } },
  { id: 'ding', name: 'Ding', dur: 1.8, tags: 'bell notification correct chime', make(c, o) { osc(c, 'sine', 1318.5, 0, 1.6, o, .35); osc(c, 'sine', 2637, 0, .8, o, .1); osc(c, 'sine', 3951, 0, .4, o, .05); } },
  { id: 'chime', name: 'Magic chime', dur: 2.2, tags: 'sparkle fairy reveal', make(c, o) { [76, 79, 83, 88, 91].forEach((m, i) => osc(c, 'sine', mtof(m), i * .08, 1.4, o, .18)); } },
  { id: 'notify', name: 'Notification', dur: .8, tags: 'message phone alert', make(c, o) { osc(c, 'sine', 880, 0, .25, o, .3); osc(c, 'sine', 1318.5, .14, .45, o, .3); } },
  { id: 'shutter', name: 'Camera shutter', dur: .4, tags: 'photo snap', make(c, o) { noise(c, 0, .04, o, { type: 'highpass', f: 1800, level: .8, a: .001 }); noise(c, .09, .06, o, { f: 2500, level: .6, a: .001 }); } },
  { id: 'type', name: 'Typewriter', dur: 2.2, tags: 'typing keyboard text', make(c, o) { for (let i = 0; i < 14; i++) noise(c, i * .14 + Math.random() * .03, .025, o, { f: 3000 + Math.random() * 1500, q: 2, level: .6, a: .001 }); osc(c, 'sine', 2093, 2.05, .3, o, .2); } },
  { id: 'glitch', name: 'Glitch', dur: 1, tags: 'digital error tech', make(c, o) { for (let i = 0; i < 12; i++) { const t = i * .07 + Math.random() * .03; osc(c, 'square', 200 + Math.random() * 1800, t, .04, o, .12, .001); } noise(c, .3, .2, o, { type: 'highpass', f: 5000, level: .3 }); } },
  { id: 'laser', name: 'Laser', dur: .5, tags: 'game sci fi zap', make(c, o) { const x = c.createOscillator(), g = c.createGain(); x.type = 'square'; x.frequency.setValueAtTime(1800, 0); x.frequency.exponentialRampToValueAtTime(160, .35); env(g, 0, .005, .2, .38); x.connect(g); g.connect(o); x.start(0); x.stop(.45); } },
  { id: 'coin', name: 'Coin', dur: .6, tags: 'game reward money', make(c, o) { osc(c, 'square', 988, 0, .08, o, .14, .002); osc(c, 'square', 1319, .08, .4, o, .14, .002); } },
  { id: 'heart', name: 'Heartbeat', dur: 1.6, tags: 'tension pulse', make(c, o) { for (const t of [0, .28, .9, 1.18]) kick(c, t, o, t % .9 ? .5 : .8); } },
  { id: 'drum', name: 'Drum roll + hit', dur: 2.6, tags: 'reveal announce', make(c, o) { for (let t = 0; t < 1.6; t += .045) snare(c, t, o, .08 + t * .08); kick(c, 1.7, o, 1); noise(c, 1.7, .8, o, { type: 'highpass', f: 3000, level: .4 }); } },
  { id: 'applause', name: 'Applause', dur: 4, tags: 'crowd clap cheer', make(c, o) { for (let i = 0; i < 260; i++) { const t = Math.random() * 3.4; noise(c, t, .03, o, { f: 900 + Math.random() * 2500, q: 1.5, level: .12 * Math.min(1, t * 2, (3.6 - t) * 1.5) + .01, a: .001 }); } } },
  { id: 'rain', name: 'Rain ambience', dur: 8, tags: 'weather background calm', make(c, o) { noise(c, 0, 7.8, o, { type: 'lowpass', f: 3000, level: .35, a: .8, pink: true }); for (let i = 0; i < 120; i++) noise(c, Math.random() * 7.5, .02, o, { f: 4000 + Math.random() * 3000, q: 3, level: .08, a: .001 }); } },
];

/* ---------- music loops ---------- */
const prog = (roots, q = [0, 4, 7]) => roots.map((r) => q.map((i) => r + i));
export const LOOPS = [
  { id: 'lofi', name: 'Lo-fi study', mood: 'Chill', bpm: 78, bars: 8, tags: 'lofi chill vlog study relax',
    play(c, o, b) { const chords = [[62, 65, 69, 72], [60, 64, 67, 71], [57, 60, 64, 67], [55, 59, 62, 65]], rv = reverb(c, o, .3);
      for (let bar = 0; bar < 8; bar++) { const t0 = bar * 4 * b; keys(c, chords[bar % 4], t0, 4 * b, rv, .06); bass(c, chords[bar % 4][0] - 24, t0, 2 * b, o, .22); bass(c, chords[bar % 4][0] - 24, t0 + 2.5 * b, 1.4 * b, o, .18);
        for (let k = 0; k < 4; k++) { if (k % 2 === 0) kick(c, t0 + k * b, o, .6); else snare(c, t0 + k * b + .02, o, .18); hat(c, t0 + k * b + b / 2 + .03, o, .07); hat(c, t0 + k * b, o, .05); } }
      noise(c, 0, 8 * 4 * b, o, { type: 'highpass', f: 2500, level: .012, a: .1, pink: true }); } },
  { id: 'pop', name: 'Upbeat pop', mood: 'Happy', bpm: 120, bars: 8, tags: 'happy upbeat pop travel promo',
    play(c, o, b) { const ch = prog([60, 67, 69, 65], [0, 4, 7]); ch[2] = [69, 72, 76];
      for (let bar = 0; bar < 8; bar++) { const t0 = bar * 4 * b, C = ch[bar % 4];
        for (let k = 0; k < 4; k++) { kick(c, t0 + k * b, o, .75); if (k % 2) clap(c, t0 + k * b, o, .22); hat(c, t0 + k * b + b / 2, o, .1, k === 3); }
        for (let k = 0; k < 8; k++) { pluck(c, C[k % 3] + 12, t0 + k * b / 2, o, .22, .8); bass(c, C[0] - 24, t0 + k * b / 2, b / 2 * .9, o, .2); } } } },
  { id: 'cine', name: 'Cinematic rise', mood: 'Epic', bpm: 90, bars: 8, tags: 'cinematic epic trailer drama',
    play(c, o, b) { const rv = reverb(c, o, .5, 3.5), ch = [[50, 57, 62], [46, 53, 58], [53, 60, 65], [48, 55, 60]];
      for (let bar = 0; bar < 8; bar++) { const t0 = bar * 4 * b; pad(c, ch[bar % 4], t0, 4 * b, rv, .06 + bar * .006, 'sawtooth', 900 + bar * 150);
        kick(c, t0, o, .9); if (bar >= 4) { kick(c, t0 + 2 * b, o, .8); snare(c, t0 + 3.5 * b, o, .25); } }
      noise(c, 7 * 4 * b, 3.8 * b, o, { f: 300, f2: 5000, q: 2, level: .25, a: 3.5 * b }); } },
  { id: 'edm', name: 'Festival pulse', mood: 'Energetic', bpm: 128, bars: 8, tags: 'edm dance party energetic gym',
    play(c, o, b) { const ch = [[57, 60, 64], [53, 57, 60], [48, 52, 55], [55, 59, 62]];
      for (let bar = 0; bar < 8; bar++) { const t0 = bar * 4 * b, C = ch[bar % 4];
        for (let k = 0; k < 4; k++) { kick(c, t0 + k * b, o, .9); hat(c, t0 + k * b + b / 2, o, .12, true); if (k % 2) clap(c, t0 + k * b, o, .2);
          pad(c, C.map((m) => m + 12), t0 + k * b + b * .15, b * .8, o, .05, 'sawtooth', 3200); bass(c, C[0] - 24, t0 + k * b + b / 2, b / 2, o, .28); } } } },
  { id: 'acoustic', name: 'Sunny acoustic', mood: 'Warm', bpm: 104, bars: 8, tags: 'acoustic guitar warm family vlog',
    play(c, o, b) { const ch = [[55, 59, 62, 67], [50, 54, 57, 62], [52, 55, 59, 64], [48, 52, 55, 60]], rv = reverb(c, o, .2);
      for (let bar = 0; bar < 8; bar++) { const t0 = bar * 4 * b, C = ch[bar % 4];
        [0, .5, 1, 1.5, 2, 2.5, 3, 3.5].forEach((s, i) => pluck(c, C[[0, 2, 1, 3, 0, 2, 3, 1][i]], t0 + s * b, rv, .28, 1.2));
        kick(c, t0, o, .4); kick(c, t0 + 2 * b, o, .35); hat(c, t0 + b, o, .05); hat(c, t0 + 3 * b, o, .05); } } },
  { id: 'hiphop', name: 'Boom bap', mood: 'Urban', bpm: 90, bars: 8, tags: 'hip hop rap urban street skate',
    play(c, o, b) { const ch = [[57, 60, 64], [55, 58, 62], [53, 57, 60], [52, 55, 59]];
      for (let bar = 0; bar < 8; bar++) { const t0 = bar * 4 * b, C = ch[bar % 4];
        kick(c, t0, o, .9); kick(c, t0 + 1.75 * b, o, .7); kick(c, t0 + 2.5 * b, o, .8); snare(c, t0 + b, o, .35); snare(c, t0 + 3 * b, o, .35);
        for (let k = 0; k < 8; k++) hat(c, t0 + k * b / 2, o, k % 2 ? .05 : .09);
        keys(c, C, t0, 2 * b, o, .05); keys(c, C, t0 + 2.5 * b, 1.5 * b, o, .04); bass(c, C[0] - 24, t0, 1.5 * b, o, .3); } } },
  { id: 'ambient', name: 'Calm ambient', mood: 'Calm', bpm: 60, bars: 6, tags: 'ambient calm nature meditation slow',
    play(c, o, b) { const rv = reverb(c, o, .6, 4), ch = [[60, 64, 67, 71], [57, 60, 64, 67], [53, 57, 60, 64]];
      for (let bar = 0; bar < 6; bar++) { const t0 = bar * 4 * b; pad(c, ch[bar % 3], t0, 4.5 * b, rv, .05, 'triangle', 1800); osc(c, 'sine', mtof(ch[bar % 3][3] + 12), t0 + b, 2 * b, rv, .05, .3); } } },
  { id: 'corporate', name: 'Bright corporate', mood: 'Positive', bpm: 112, bars: 8, tags: 'corporate business product promo positive',
    play(c, o, b) { const ch = [[60, 64, 67], [55, 59, 62], [57, 60, 64], [53, 57, 60]];
      for (let bar = 0; bar < 8; bar++) { const t0 = bar * 4 * b, C = ch[bar % 4];
        for (let k = 0; k < 8; k++) pluck(c, C[k % 3] + 12, t0 + k * b / 2, o, .2, .6);
        kick(c, t0, o, .6); kick(c, t0 + 2 * b, o, .6); clap(c, t0 + b, o, .15); clap(c, t0 + 3 * b, o, .15); for (let k = 0; k < 4; k++) hat(c, t0 + k * b + b / 2, o, .07);
        bass(c, C[0] - 24, t0, 3.8 * b, o, .22); } } },
];

// Renders a sound to an AudioBuffer.
export async function renderSound(item) {
  const loop = !!item.play;
  const b = loop ? 60 / item.bpm : 0;
  const dur = loop ? item.bars * 4 * b + 1.5 : item.dur + .2;
  const ctx = new OfflineAudioContext(2, Math.ceil(dur * SR), SR);
  const master = ctx.createDynamicsCompressor(); master.threshold.value = -10; master.ratio.value = 4;
  const g = ctx.createGain(); g.gain.value = loop ? .8 : .9; master.connect(g); g.connect(ctx.destination);
  if (loop) item.play(ctx, master, b); else item.make(ctx, master);
  return ctx.startRendering();
}
export const soundLength = (item) => (item.play ? item.bars * 4 * 60 / item.bpm + 1.5 : item.dur + .2);

// 16-bit PCM WAV.
export function toWav(buf) {
  const ch = buf.numberOfChannels, n = buf.length, out = new DataView(new ArrayBuffer(44 + n * ch * 2));
  const w = (o, s) => { for (let i = 0; i < s.length; i++) out.setUint8(o + i, s.charCodeAt(i)); };
  w(0, 'RIFF'); out.setUint32(4, 36 + n * ch * 2, true); w(8, 'WAVE'); w(12, 'fmt '); out.setUint32(16, 16, true); out.setUint16(20, 1, true);
  out.setUint16(22, ch, true); out.setUint32(24, buf.sampleRate, true); out.setUint32(28, buf.sampleRate * ch * 2, true); out.setUint16(32, ch * 2, true); out.setUint16(34, 16, true);
  w(36, 'data'); out.setUint32(40, n * ch * 2, true);
  const data = [...Array(ch)].map((_, c) => buf.getChannelData(c));
  let o = 44;
  for (let i = 0; i < n; i++) for (let c = 0; c < ch; c++) { const v = Math.max(-1, Math.min(1, data[c][i])); out.setInt16(o, v < 0 ? v * 0x8000 : v * 0x7fff, true); o += 2; }
  return new Blob([out], { type: 'audio/wav' });
}
