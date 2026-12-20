// Export: plays the edit in real time into a MediaRecorder fed by the WebGL canvas and the mixed audio.
import { h, ic, toast, modal, saveBlob, isNative, esc } from './ui.js';
import { outputSize, fmt, totalDuration } from './model.js';
import { recorderMime } from './camera.js';

export function exportDialog(engine, project, after) {
  const dur = totalDuration(project);
  if (dur <= 0) { toast('Add a clip before exporting.'); return; }
  const mime = recorderMime('video');
  if (!window.MediaRecorder || !engine.canvas.captureStream) { toast('This device cannot export video.', 'error'); return; }
  const fmtName = mime.includes('mp4') ? 'MP4 (H.264)' : 'WebM';
  const m = modal(`<h2>Export video</h2>
    <p class="muted">${esc(project.name)} · ${fmt(dur)} · ${project.aspect} · ${fmtName}</p>
    <label class="field"><span>Resolution</span><select data-k="res"><option value="854">480p, small file</option><option value="1280">720p HD</option><option value="1920" selected>1080p Full HD</option></select></label>
    <label class="field"><span>Frame rate</span><select data-k="fps"><option>24</option><option>25</option><option selected>30</option><option>60</option></select></label>
    <label class="field"><span>Quality</span><select data-k="q"><option value="0.6">Standard</option><option value="1" selected>High</option><option value="1.6">Maximum</option></select></label>
    <p class="muted small">${ic('info')} The edit plays through once while it records, so export takes about ${fmt(dur)}. Keep TakeOne open and the screen on.</p>
    <div class="row end"><button class="btn" data-n>Cancel</button><button class="btn primary" data-y>${ic('export')} Export</button></div>`);
  m.querySelector('[data-k=fps]').value = String(project.fps || 30);
  m.querySelector('[data-n]').onclick = () => m.remove();
  m.querySelector('[data-y]').onclick = () => {
    const long = +m.querySelector('[data-k=res]').value, fps = +m.querySelector('[data-k=fps]').value, q = +m.querySelector('[data-k=q]').value;
    m.remove(); run(engine, project, { long, fps, q, mime }, after);
  };
}

async function run(engine, project, o, after) {
  const [w, h2] = outputSize(project, o.long);
  const prevSize = [engine.canvas.width, engine.canvas.height];
  engine.pause(); engine.setSize(w, h2); engine.seek(0); engine.exporting = true;
  const ac = engine.audio();
  for (const e of engine.els.values()) engine._wire(e);
  // Let the first frames decode before recording starts.
  engine._sync(); await new Promise((r) => setTimeout(r, 600)); engine.render();
  const vstream = engine.canvas.captureStream(o.fps);
  const stream = new MediaStream([...vstream.getVideoTracks(), ...engine.recDest.stream.getAudioTracks()]);
  const bps = Math.round(w * h2 * o.fps * 0.12 * o.q);
  let rec;
  try { rec = new MediaRecorder(stream, { mimeType: o.mime || undefined, videoBitsPerSecond: bps, audioBitsPerSecond: 192000 }); }
  catch (e) { rec = new MediaRecorder(stream); }
  const chunks = [];
  const dur = engine.duration;
  const ov = h(`<div class="exporting" role="dialog" aria-label="Exporting"><div class="exp-card"><h2>Exporting…</h2><div class="bar"><i></i></div><p><span class="pct">0%</span> · <span class="eta"></span></p><button class="btn">Cancel</button></div></div>`);
  document.body.appendChild(ov);
  let cancelled = false;
  ov.querySelector('button').onclick = () => { cancelled = true; rec.stop(); engine.pause(); };
  const tick = setInterval(() => {
    const k = Math.min(1, engine.time / dur);
    ov.querySelector('i').style.width = (k * 100) + '%';
    ov.querySelector('.pct').textContent = Math.round(k * 100) + '%';
    ov.querySelector('.eta').textContent = `${fmt(Math.max(0, dur - engine.time))} left`;
  }, 200);
  let wake; try { wake = await navigator.wakeLock?.request('screen'); } catch (_) {}
  rec.ondataavailable = (e) => { if (e.data && e.data.size) chunks.push(e.data); };
  const done = new Promise((r) => { rec.onstop = r; });
  const prevEnd = engine.onEnd;
  engine.onEnd = () => { setTimeout(() => { if (rec.state !== 'inactive') rec.stop(); }, 250); };
  rec.start(1000);
  engine.play();
  await done;
  clearInterval(tick); try { wake && wake.release(); } catch (_) {}
  engine.onEnd = prevEnd; engine.exporting = false;
  vstream.getTracks().forEach((t) => t.stop());
  engine.setSize(...prevSize); engine.seek(0);
  ov.remove();
  if (cancelled) { toast('Export cancelled'); return; }
  const type = (rec.mimeType || o.mime || 'video/webm').split(';')[0];
  const blob = new Blob(chunks, { type });
  const name = `${project.name.replace(/[^\w\- ]+/g, '').trim() || 'TakeOne'}.${type.includes('mp4') ? 'mp4' : 'webm'}`;
  const url = URL.createObjectURL(blob);
  const m = modal(`<h2>Your video is ready</h2><video src="${url}" controls playsinline class="exp-prev"></video>
    <p class="muted small">${esc(name)} · ${(blob.size / 1e6).toFixed(1)} MB</p>
    <div class="row end"><button class="btn" data-n>Close</button><button class="btn primary" data-y>${ic(isNative() ? 'share' : 'export')} ${isNative() ? 'Save or share' : 'Download'}</button></div>`);
  m.querySelector('[data-n]').onclick = () => { m.remove(); URL.revokeObjectURL(url); };
  m.querySelector('[data-y]').onclick = async () => {
    try { await saveBlob(blob, name); } catch (e) { toast('Could not save the video. ' + (e.message || ''), 'error'); }
  };
  if (after) after();
}
