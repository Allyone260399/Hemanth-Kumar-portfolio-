// Auto captions: speech to text on the phone with Whisper (transformers.js, downloaded once and cached),
// plus SRT subtitle import and export.
import { mixTimeline } from './audiomix.js';
import { textClip, fmt } from './model.js';

const LIB = 'https://cdn.jsdelivr.net/npm/@huggingface/transformers@4.3.2';
export const ASR_MODELS = [['onnx-community/whisper-tiny', 'Fast (about 40 MB)'], ['onnx-community/whisper-base', 'Accurate (about 80 MB)']];
export const ASR_LANGS = [['auto', 'Detect automatically'], ['english', 'English'], ['hindi', 'Hindi'], ['kannada', 'Kannada'], ['tamil', 'Tamil'], ['telugu', 'Telugu'], ['malayalam', 'Malayalam'], ['marathi', 'Marathi'], ['bengali', 'Bengali'], ['spanish', 'Spanish'], ['french', 'French']];

const WORKER = `
import { pipeline, env } from '${LIB}';
env.allowLocalModels = false;
let asr = null, loaded = '';
self.onmessage = async (e) => {
  const { audio, model, language } = e.data;
  try {
    if (!asr || loaded !== model) {
      asr = await pipeline('automatic-speech-recognition', model, { dtype: 'q8',
        progress_callback: (p) => { if (p.status === 'progress' && p.total) self.postMessage({ type: 'load', file: p.file, k: p.loaded / p.total }); } });
      loaded = model;
    }
    self.postMessage({ type: 'run' });
    const opts = { chunk_length_s: 30, stride_length_s: 5, return_timestamps: true, task: 'transcribe' };
    if (language && language !== 'auto') opts.language = language;
    const out = await asr(audio, opts);
    self.postMessage({ type: 'done', chunks: out.chunks || [{ timestamp: [0, null], text: out.text }] });
  } catch (err) { self.postMessage({ type: 'error', message: String(err && err.message || err) }); }
};`;
let worker = null;
function getWorker() {
  if (!worker) worker = new Worker(URL.createObjectURL(new Blob([WORKER], { type: 'text/javascript' })), { type: 'module' });
  return worker;
}

// Returns [{ start, end, text }] in timeline seconds.
export async function transcribe(project, media, { model, language }, onStatus) {
  onStatus('Preparing audio…', 0);
  const buf = await mixTimeline(project, media, 16000, { speechOnly: true, mono: true });
  const audio = buf.getChannelData(0);
  let peak = 0; for (let i = 0; i < audio.length; i += 64) peak = Math.max(peak, Math.abs(audio[i]));
  if (peak < 0.01) throw new Error('No speech was found. Captions use the sound of video clips and voiceovers, not music.');
  let chunks;
  if (window.__takeoneASR) chunks = await window.__takeoneASR(audio, { model, language }); // test hook
  else {
    if (!navigator.onLine) throw new Error('The speech model downloads once (needs internet), then works offline.');
    chunks = await new Promise((res, rej) => {
      const w = getWorker();
      w.onmessage = (e) => {
        const d = e.data;
        if (d.type === 'load') onStatus('Downloading the speech model (first time only)…', d.k);
        else if (d.type === 'run') onStatus('Listening and writing captions…', null);
        else if (d.type === 'done') res(d.chunks);
        else if (d.type === 'error') rej(new Error(d.message));
      };
      w.onerror = () => rej(new Error('The speech model could not load. Check the internet connection and try again.'));
      w.postMessage({ audio, model, language }, [audio.buffer]);
    });
  }
  return splitLines(chunks, buf.duration);
}

// Break long segments into short caption lines (up to 7 words), sharing time by length.
export function splitLines(chunks, total) {
  const out = [];
  chunks.forEach((c, i) => {
    const text = (c.text || '').trim(); if (!text) return;
    const s = c.timestamp[0] ?? 0;
    let e = c.timestamp[1];
    if (e == null || e <= s) e = Math.min(total, (chunks[i + 1] && chunks[i + 1].timestamp[0]) || s + text.split(/\s+/).length * .4);
    const words = text.split(/\s+/), groups = [];
    for (let j = 0; j < words.length; j += 7) groups.push(words.slice(j, j + 7).join(' '));
    const chars = groups.reduce((a, g) => a + g.length, 0) || 1;
    let t = s;
    for (const g of groups) { const d = (e - s) * g.length / chars; out.push({ start: t, end: t + d, text: g }); t += d; }
  });
  return out;
}

export const CAPTION_STYLES = [
  { id: 'classic', name: 'Classic', s: { font: 'sans', size: 4.4, color: '#ffffff', bg: 'pill', bgColor: '#000000', anim: 'fade', y: .85, shadow: false, outline: false } },
  { id: 'bold', name: 'Bold', s: { font: 'display', size: 6.5, color: '#ffffff', bg: 'none', anim: 'pop', y: .72, shadow: true, outline: true } },
  { id: 'yellow', name: 'Yellow', s: { font: 'sans', size: 5, color: '#ffc857', bg: 'none', anim: 'pop', y: .8, shadow: true, outline: true } },
  { id: 'news', name: 'Newsroom', s: { font: 'sans', size: 4, color: '#ffffff', bg: 'box', bgColor: '#1d3b8f', anim: 'fade', y: .88, shadow: false, outline: false } },
];
export function captionClips(lines, styleId) {
  const st = (CAPTION_STYLES.find((x) => x.id === styleId) || CAPTION_STYLES[0]).s;
  return lines.map((l) => Object.assign(textClip(l.start, l.text), st, { x: .5, align: 'center', duration: Math.max(.3, l.end - l.start), caption: true }));
}

/* ---------- SRT ---------- */
const ts = (t) => { const ms = Math.round(t * 1000); const hh = Math.floor(ms / 3600000), m = Math.floor(ms / 60000) % 60, s = Math.floor(ms / 1000) % 60;
  return `${String(hh).padStart(2, '0')}:${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')},${String(ms % 1000).padStart(3, '0')}`; };
export function toSRT(texts) {
  return [...texts].sort((a, b) => a.start - b.start).map((c, i) => `${i + 1}\n${ts(c.start)} --> ${ts(c.start + c.duration)}\n${c.text}\n`).join('\n');
}
export function parseSRT(text) {
  const t = (s) => { const m = s.trim().match(/(\d+):(\d+):(\d+)[,.](\d+)/); return m ? +m[1] * 3600 + +m[2] * 60 + +m[3] + +m[4] / 1000 : NaN; };
  const out = [];
  for (const block of text.replace(/\r/g, '').split(/\n\s*\n/)) {
    const lines = block.trim().split('\n'); const i = lines.findIndex((l) => l.includes('-->')); if (i < 0) continue;
    const [a, b] = lines[i].split('-->'); const s = t(a), e = t(b);
    const body = lines.slice(i + 1).join('\n').replace(/<[^>]+>/g, '').trim();
    if (body && !isNaN(s) && !isNaN(e) && e > s) out.push({ start: s, end: e, text: body });
  }
  if (!out.length) throw new Error('No subtitles were found in this file.');
  return out;
}
export { fmt };
