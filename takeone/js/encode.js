// Frame-accurate encoding with WebCodecs: used for export (up to 4K) and for reversing clips.
import { Muxer as Mp4Muxer, ArrayBufferTarget as Mp4Target } from '../vendor/mp4-muxer.mjs';
import { Muxer as WebmMuxer, ArrayBufferTarget as WebmTarget } from '../vendor/webm-muxer.mjs';

export const canEncode = () => typeof window.VideoEncoder === 'function' && typeof window.VideoFrame === 'function';

async function pickVideo(w, h, fps, bitrate) {
  const tries = [
    { container: 'mp4', mux: 'avc', codec: w * h > 2304 * 1296 ? 'avc1.640033' : 'avc1.640028' },
    { container: 'mp4', mux: 'avc', codec: 'avc1.42003e' },
    { container: 'webm', mux: 'V_VP9', codec: 'vp09.00.41.08' },
    { container: 'webm', mux: 'V_VP8', codec: 'vp8' },
  ];
  for (const t of tries) {
    const cfg = { codec: t.codec, width: w, height: h, bitrate, framerate: fps, latencyMode: 'quality' };
    if (t.mux === 'avc') cfg.avc = { format: 'avc' };
    try { const r = await VideoEncoder.isConfigSupported(cfg); if (r.supported) return { ...t, cfg: r.config || cfg }; } catch (_) {}
  }
  throw new Error('This device cannot encode video at this size. Try a lower resolution.');
}
async function pickAudio(container, sampleRate, channels) {
  if (typeof window.AudioEncoder !== 'function') return null;
  const tries = container === 'mp4' ? [['mp4a.40.2', 'aac'], ['opus', 'opus']] : [['opus', 'A_OPUS']];
  for (const [codec, mux] of tries) {
    const cfg = { codec, sampleRate, numberOfChannels: channels, bitrate: 192000 };
    try { if ((await AudioEncoder.isConfigSupported(cfg)).supported) return { codec, mux, cfg }; } catch (_) {}
  }
  return null;
}

// draw(i) must return something VideoFrame can read (canvas) for frame i. audio is an AudioBuffer or null.
export async function encodeMovie({ w, h, fps, frames, draw, audio, bitrate, onProgress, cancelled }) {
  const v = await pickVideo(w, h, fps, bitrate);
  const sr = audio ? audio.sampleRate : 48000, ch = audio ? audio.numberOfChannels : 2;
  const a = audio ? await pickAudio(v.container, sr, ch) : null;
  const target = v.container === 'mp4' ? new Mp4Target() : new WebmTarget();
  const muxer = v.container === 'mp4'
    ? new Mp4Muxer({ target, fastStart: 'in-memory', firstTimestampBehavior: 'offset', video: { codec: 'avc', width: w, height: h, frameRate: fps }, ...(a ? { audio: { codec: a.mux, sampleRate: sr, numberOfChannels: ch } } : {}) })
    : new WebmMuxer({ target, firstTimestampBehavior: 'offset', video: { codec: v.mux, width: w, height: h, frameRate: fps }, ...(a ? { audio: { codec: 'A_OPUS', sampleRate: sr, numberOfChannels: ch } } : {}) });
  let err = null;
  const venc = new VideoEncoder({ output: (chunk, meta) => muxer.addVideoChunk(chunk, meta), error: (e) => { err = e; } });
  venc.configure(v.cfg);
  for (let i = 0; i < frames; i++) {
    if (err) throw err;
    if (cancelled && cancelled()) { venc.close(); return null; }
    const src = await draw(i);
    const f = new VideoFrame(src, { timestamp: Math.round(i * 1e6 / fps), duration: Math.round(1e6 / fps) });
    venc.encode(f, { keyFrame: i % (fps * 2) === 0 });
    f.close();
    while (venc.encodeQueueSize > 6) await new Promise((r) => setTimeout(r, 5));
    if (onProgress) onProgress((i + 1) / frames * (a ? .92 : 1));
  }
  await venc.flush(); venc.close();
  if (err) throw err;
  if (a) {
    const aenc = new AudioEncoder({ output: (chunk, meta) => muxer.addAudioChunk(chunk, meta), error: (e) => { err = e; } });
    aenc.configure(a.cfg);
    const N = 1024, total = audio.length;
    for (let o = 0; o < total; o += N) {
      const n = Math.min(N, total - o), data = new Float32Array(n * ch);
      for (let c = 0; c < ch; c++) data.set(audio.getChannelData(c).subarray(o, o + n), c * n);
      const ad = new AudioData({ format: 'f32-planar', sampleRate: sr, numberOfFrames: n, numberOfChannels: ch, timestamp: Math.round(o / sr * 1e6), data });
      aenc.encode(ad); ad.close();
      if (aenc.encodeQueueSize > 20) await new Promise((r) => setTimeout(r, 1));
    }
    await aenc.flush(); aenc.close();
    if (err) throw err;
    if (onProgress) onProgress(1);
  }
  muxer.finalize();
  const type = v.container === 'mp4' ? 'video/mp4' : 'video/webm';
  return { blob: new Blob([target.buffer], { type }), ext: v.container, audio: !!a || !audio };
}

// Reverse a video: step backwards frame by frame through the source, and reverse its audio.
export async function reverseVideo(rec, { inT = 0, outT = rec.duration, fps = 30, onProgress, cancelled } = {}) {
  const url = URL.createObjectURL(rec.blob);
  const v = document.createElement('video'); v.muted = true; v.playsInline = true; v.preload = 'auto'; v.src = url;
  await new Promise((res, rej) => { v.onloadeddata = res; v.onerror = () => rej(new Error('Could not open the clip.')); });
  const sc = Math.min(1, 1920 / Math.max(v.videoWidth, v.videoHeight));
  const w = Math.round(v.videoWidth * sc / 2) * 2, h = Math.round(v.videoHeight * sc / 2) * 2;
  const cv = document.createElement('canvas'); cv.width = w; cv.height = h;
  const x = cv.getContext('2d');
  const frames = Math.max(1, Math.floor((outT - inT) * fps));
  let audio = null;
  try {
    const ac = new OfflineAudioContext(2, 48000, 48000);
    const full = await ac.decodeAudioData(await rec.blob.arrayBuffer());
    const a0 = Math.floor(inT * full.sampleRate), a1 = Math.min(full.length, Math.floor(outT * full.sampleRate));
    const ch = Math.min(2, full.numberOfChannels);
    audio = new AudioBuffer({ length: Math.max(1, a1 - a0), numberOfChannels: ch, sampleRate: full.sampleRate });
    for (let c = 0; c < ch; c++) { const s = full.getChannelData(c).subarray(a0, a1).slice().reverse(); audio.copyToChannel(s, c); }
  } catch (_) { audio = null; }
  const seek = (t) => new Promise((res) => { const to = setTimeout(res, 3000); v.onseeked = () => { clearTimeout(to); res(); }; v.currentTime = t; });
  try {
    return await encodeMovie({
      w, h, fps, frames, audio, bitrate: Math.round(w * h * fps * .15), onProgress, cancelled,
      draw: async (i) => { await seek(Math.max(inT, outT - (i + .5) / fps)); x.drawImage(v, 0, 0, w, h); return cv; },
    });
  } finally { v.removeAttribute('src'); v.load(); URL.revokeObjectURL(url); }
}
