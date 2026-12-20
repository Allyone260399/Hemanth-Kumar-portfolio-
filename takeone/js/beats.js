// Beat detection for music: onset envelope, tempo by autocorrelation, then a beat grid locked to the strongest onsets.
export async function detectBeats(blob) {
  const sr = 22050;
  const ctx = new OfflineAudioContext(1, sr, sr);
  const buf = await ctx.decodeAudioData(await blob.arrayBuffer());
  // Downmix and low-pass a little (kick and bass carry the beat).
  const n = buf.length, x = new Float32Array(n);
  for (let c = 0; c < buf.numberOfChannels; c++) { const d = buf.getChannelData(c); for (let i = 0; i < n; i++) x[i] += d[i] / buf.numberOfChannels; }
  const rate = buf.sampleRate, hop = Math.round(rate / 100), win = hop * 2; // 100 envelope frames per second
  const frames = Math.floor((n - win) / hop), env = new Float32Array(frames);
  let prev = 0, lp = 0;
  for (let f = 0; f < frames; f++) {
    let e = 0; for (let i = f * hop, j = i + win; i < j; i++) { lp += .15 * (x[i] - lp); e += lp * lp + .3 * x[i] * x[i]; }
    const le = Math.log1p(1000 * e / win);
    env[f] = Math.max(0, le - prev); prev = le;
  }
  // Tempo between 70 and 180 BPM.
  let best = 0, bestLag = 50;
  for (let lag = Math.round(6000 / 180); lag <= Math.round(6000 / 70); lag++) {
    let s = 0; for (let i = lag; i < frames; i++) s += env[i] * env[i - lag];
    s *= 1 + .1 * Math.exp(-((6000 / lag - 120) ** 2) / 2000); // gentle preference for common tempos
    if (s > best) { best = s; bestLag = lag; }
  }
  let bestPhase = 0, bp = -1;
  for (let ph = 0; ph < bestLag; ph++) { let s = 0; for (let i = ph; i < frames; i += bestLag) s += env[i]; if (s > bp) { bp = s; bestPhase = ph; } }
  const beats = [];
  for (let i = bestPhase; i < frames; i += bestLag) {
    // nudge each beat to the nearest local onset peak
    let k = i, m = env[i]; for (let j = Math.max(0, i - 3); j <= Math.min(frames - 1, i + 3); j++) if (env[j] > m) { m = env[j]; k = j; }
    beats.push(+((k + win / hop / 2) / 100).toFixed(3));
  }
  return { bpm: Math.round(6000 / bestLag), beats };
}
