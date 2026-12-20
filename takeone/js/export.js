// Export. Frame by frame (WebCodecs, up to 4K, every frame exact) where the device supports it,
// otherwise real time (the edit plays through once into a MediaRecorder).
import { h, ic, toast, modal, saveBlob, isNative, esc } from './ui.js';
import { outputSize, fmt, totalDuration } from './model.js';
import { recorderMime } from './camera.js';
import { canEncode, encodeMovie } from './encode.js';
import { mixTimeline } from './audiomix.js';

export function exportDialog(engine, project, after) {
  const dur = totalDuration(project);
  if (dur <= 0) { toast('Add a clip before exporting.'); return; }
  const accurate = canEncode();
  const mime = recorderMime('video');
  if (!accurate && (!window.MediaRecorder || !engine.canvas.captureStream)) { toast('This device cannot export video.', 'error'); return; }
  const m = modal(`<h2>Export video</h2>
    <p class="muted">${esc(project.name)} · ${fmt(dur)} · ${project.aspect}</p>
    <label class="field"><span>Method</span><select data-k="mode">
      ${accurate ? '<option value="frames" selected>Frame by frame: exact, up to 4K</option>' : ''}
      <option value="live"${accurate ? '' : ' selected'}>Real time: plays through once</option></select></label>
    <label class="field"><span>Resolution</span><select data-k="res"><option value="854">480p, small file</option><option value="1280">720p HD</option><option value="1920" selected>1080p Full HD</option><option value="2560">1440p 2K</option><option value="3840">2160p 4K</option></select></label>
    <label class="field"><span>Frame rate</span><select data-k="fps"><option>24</option><option>25</option><option selected>30</option><option>50</option><option>60</option></select></label>
    <label class="field"><span>Quality</span><select data-k="q"><option value="0.6">Standard</option><option value="1" selected>High</option><option value="1.6">Maximum</option></select></label>
    <p class="muted small note"></p>
    <div class="row end"><button class="btn" data-n>Cancel</button><button class="btn primary" data-y>${ic('export')} Export</button></div>`);
  const $ = (k) => m.querySelector(`[data-k=${k}]`);
  $('fps').value = String(project.fps || 30);
  const note = () => {
    const live = $('mode').value === 'live';
    [...$('res').options].forEach((o) => { o.disabled = live && +o.value > 1920; });
    if (live && +$('res').value > 1920) $('res').value = '1920';
    m.querySelector('.note').innerHTML = live
      ? `${ic('info')} Takes about ${fmt(dur)}. Keep TakeOne open and the screen on. Saves as ${mime.includes('mp4') ? 'MP4' : 'WebM'}.`
      : `${ic('info')} Every frame is rendered exactly, so nothing drops even on a slow phone. 4K takes longer. If you leave the app, export pauses and carries on when you return.`;
  };
  $('mode').onchange = note; note();
  m.querySelector('[data-n]').onclick = () => m.remove();
  m.querySelector('[data-y]').onclick = () => {
    const o = { long: +$('res').value, fps: +$('fps').value, q: +$('q').value, mime, mode: $('mode').value };
    m.remove();
    (o.mode === 'frames' ? runFrames : runLive)(engine, project, o, after);
  };
}

function progressUI(title) {
  const ov = h(`<div class="exporting" role="dialog" aria-label="${esc(title)}"><div class="exp-card"><h2>${esc(title)}</h2><div class="bar"><i></i></div><p><span class="pct">0%</span> · <span class="eta">starting…</span></p><button class="btn">Cancel</button></div></div>`);
  document.body.appendChild(ov);
  const t0 = performance.now();
  return {
    ov, cancelled: false,
    set(k, label) {
      ov.querySelector('i').style.width = (k * 100) + '%';
      ov.querySelector('.pct').textContent = Math.round(k * 100) + '%';
      const el = (performance.now() - t0) / 1000;
      ov.querySelector('.eta').textContent = label || (k > .03 ? `about ${fmt(el / k - el)} left` : 'starting…');
    },
  };
}

async function finish(blob, project, ext, after) {
  const name = `${project.name.replace(/[^\w\- ]+/g, '').trim() || 'TakeOne'}.${ext}`;
  const url = URL.createObjectURL(blob);
  const m = modal(`<h2>Your video is ready</h2><video src="${url}" controls playsinline class="exp-prev"></video>
    <p class="muted small">${esc(name)} · ${(blob.size / 1e6).toFixed(1)} MB</p>
    <div class="row end"><button class="btn" data-n>Close</button><button class="btn primary" data-y>${ic(isNative() ? 'share' : 'export')} ${isNative() ? 'Save or share' : 'Download'}</button></div>`);
  m.querySelector('[data-n]').onclick = () => { m.remove(); URL.revokeObjectURL(url); };
  m.querySelector('[data-y]').onclick = async () => { try { await saveBlob(blob, name); } catch (e) { toast('Could not save the video. ' + (e.message || ''), 'error'); } };
  if (after) after();
}

async function runFrames(engine, project, o, after) {
  const [w, hh] = outputSize(project, o.long);
  const prevSize = [engine.canvas.width, engine.canvas.height];
  engine.pause(); engine.hold = true; engine.exporting = true; engine.setSize(w, hh);
  const ui = progressUI('Exporting…');
  ui.ov.querySelector('button').onclick = () => { ui.cancelled = true; };
  let wake; try { wake = await navigator.wakeLock?.request('screen'); } catch (_) {}
  const relock = async () => { if (!document.hidden && wake && wake.released) try { wake = await navigator.wakeLock.request('screen'); } catch (_) {} };
  document.addEventListener('visibilitychange', relock);
  try {
    ui.set(0, 'mixing audio…');
    const recs = new Map([...engine.media].map(([k, v]) => [k, v.rec]));
    const audio = await mixTimeline(project, recs, 48000);
    const dur = engine.duration, frames = Math.max(1, Math.round(dur * o.fps));
    const res = await encodeMovie({
      w, h: hh, fps: o.fps, frames, audio, bitrate: Math.round(w * hh * o.fps * .1 * o.q),
      draw: async (i) => { await engine.renderAt(i / o.fps); return engine.canvas; },
      onProgress: (k) => ui.set(k), cancelled: () => ui.cancelled,
    });
    ui.ov.remove();
    if (!res) toast('Export cancelled');
    else { if (!res.audio) toast('This device could not encode the sound, so the video is silent.', 'error'); await finish(res.blob, project, res.ext, after); }
  } catch (e) {
    ui.ov.remove(); console.error(e);
    toast('Export failed: ' + (e.message || e) + ' Try a lower resolution or the real-time method.', 'error');
  } finally {
    document.removeEventListener('visibilitychange', relock);
    try { wake && wake.release(); } catch (_) {}
    engine.exporting = false; engine.hold = false; engine.setSize(...prevSize); engine.seek(0);
  }
}

async function runLive(engine, project, o, after) {
  const [w, h2] = outputSize(project, o.long);
  const prevSize = [engine.canvas.width, engine.canvas.height];
  engine.pause(); engine.setSize(w, h2); engine.seek(0); engine.exporting = true;
  engine.audio();
  for (const e of engine.els.values()) engine._wire(e);
  engine._sync(); await new Promise((r) => setTimeout(r, 600)); engine.render();
  const vstream = engine.canvas.captureStream(o.fps);
  const stream = new MediaStream([...vstream.getVideoTracks(), ...engine.recDest.stream.getAudioTracks()]);
  let rec;
  try { rec = new MediaRecorder(stream, { mimeType: o.mime || undefined, videoBitsPerSecond: Math.round(w * h2 * o.fps * 0.12 * o.q), audioBitsPerSecond: 192000 }); }
  catch (e) { rec = new MediaRecorder(stream); }
  const chunks = [], dur = engine.duration, ui = progressUI('Exporting…');
  ui.ov.querySelector('button').onclick = () => { ui.cancelled = true; rec.stop(); engine.pause(); };
  const tick = setInterval(() => ui.set(Math.min(1, engine.time / dur), `${fmt(Math.max(0, dur - engine.time))} left`), 200);
  let wake; try { wake = await navigator.wakeLock?.request('screen'); } catch (_) {}
  rec.ondataavailable = (e) => { if (e.data && e.data.size) chunks.push(e.data); };
  const done = new Promise((r) => { rec.onstop = r; });
  const prevEnd = engine.onEnd;
  engine.onEnd = () => { setTimeout(() => { if (rec.state !== 'inactive') rec.stop(); }, 250); };
  rec.start(1000); engine.play();
  await done;
  clearInterval(tick); try { wake && wake.release(); } catch (_) {}
  engine.onEnd = prevEnd; engine.exporting = false;
  vstream.getTracks().forEach((t) => t.stop());
  engine.setSize(...prevSize); engine.seek(0);
  ui.ov.remove();
  if (ui.cancelled) { toast('Export cancelled'); return; }
  const type = (rec.mimeType || o.mime || 'video/webm').split(';')[0];
  await finish(new Blob(chunks, { type }), project, type.includes('mp4') ? 'mp4' : 'webm', after);
}
