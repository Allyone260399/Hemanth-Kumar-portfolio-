// Export. Frame by frame (WebCodecs, up to 4K, every frame exact) where the device supports it,
// otherwise real time (the edit plays through once into a MediaRecorder).
import { h, ic, toast, modal, saveBlob, shareBlob, openSaved, isNative, esc, chips } from './ui.js';
import { outputSize, fmt, totalDuration } from './model.js';
import { recorderMime } from './camera.js';
import { canEncode, encodeMovie } from './encode.js';
import { mixTimeline } from './audiomix.js';

const RES = [[1280, '720p'], [1920, '1080p'], [2560, '2K'], [3840, '4K']];
const BPP = { 0.6: .06, 1: .1, 1.6: .16 };
export function exportDialog(engine, project, after, media) {
  const dur = totalDuration(project);
  if (dur <= 0) { toast('Add a clip before exporting.'); return; }
  const accurate = canEncode();
  const mime = recorderMime('video');
  if (!accurate && (!window.MediaRecorder || !engine.canvas.captureStream)) { toast('This device cannot export video.', 'error'); return; }
  const o = { mode: accurate ? 'frames' : 'live', long: project.exportRes || 1920, fps: [24, 30, 60].includes(project.fps) ? project.fps : 30, q: 1 };
  const m = modal(`<div class="sheet-head"><div><h2>Export video</h2><p class="sub">${esc(project.name)} · ${fmt(dur)} · ${project.aspect}</p></div><button class="round-btn sm" data-n aria-label="Close">${ic('close')}</button></div>
    <p class="lbl">Method</p><div data-g="mode"></div>
    <p class="lbl">Resolution</p><div data-g="res"></div>
    <p class="lbl">Frame rate</p><div data-g="fps"></div>
    <p class="lbl">Quality</p><div data-g="q"></div>
    <div class="est">${ic('file')}<span>Estimated size</span><b></b></div>
    <p class="note">${ic('info')}<span class="nt"></span></p>
    <button class="pill-btn primary wide big" data-y>${ic('export20')} Export</button>`, { bottom: true, cls: 'np export-sheet' });
  const grp = (k, opts, v, fn) => { const box = m.querySelector(`[data-g=${k}]`); box.innerHTML = ''; box.appendChild(chips(opts, v, (x) => { fn(x); update(); })); };
  function update() {
    const live = o.mode === 'live';
    if (live && o.long > 1920) o.long = 1920;
    grp('res', RES.map(([v, n]) => ({ id: v, name: n, disabled: live && v > 1920 })), o.long, (v) => { o.long = v; project.exportRes = v; });
    const [w, hh] = outputSize(project, o.long);
    const mb = (w * hh * o.fps * BPP[o.q] * dur + 192000 * dur) / 8 / 1e6;
    m.querySelector('.est b').textContent = `About ${mb < 10 ? mb.toFixed(1) : Math.round(mb)} MB`;
    m.querySelector('.nt').textContent = live
      ? `Plays through once in real time (${fmt(dur)}). Keep TakeOne open and the screen on. Saves as ${mime.includes('mp4') ? 'MP4' : 'WebM'}.`
      : 'No dropped frames. Export pauses if you leave the app.';
  }
  grp('mode', [...(accurate ? [{ id: 'frames', name: 'Exact, frame by frame' }] : []), { id: 'live', name: 'Fast, real time' }], o.mode, (v) => { o.mode = v; });
  grp('fps', [24, 30, 60].map((f) => ({ id: f, name: f + ' fps' })), o.fps, (v) => { o.fps = v; });
  grp('q', [{ id: .6, name: 'Standard' }, { id: 1, name: 'High' }, { id: 1.6, name: 'Max' }], o.q, (v) => { o.q = v; });
  update();
  m.querySelector('[data-n]').onclick = () => m.remove();
  m.querySelector('[data-y]').onclick = () => {
    m.remove();
    (o.mode === 'frames' ? runFrames : runLive)(engine, project, { ...o, mime }, after, media);
  };
}

function progressUI(title) {
  const ov = h(`<div class="exporting" role="dialog" aria-label="${esc(title)}"><div class="exp-card"><h2>${esc(title)}</h2><div class="ring"><svg viewBox="0 0 100 100"><circle cx="50" cy="50" r="44"/><circle class="arc" cx="50" cy="50" r="44"/></svg><b class="pct">0%</b></div><p class="eta">starting…</p><p class="sub">No dropped frames. Export pauses if you leave the app.</p><button class="pill-btn">Cancel</button></div></div>`);
  document.body.appendChild(ov);
  const t0 = performance.now(), arc = ov.querySelector('.arc'), C = 2 * Math.PI * 44;
  arc.style.strokeDasharray = C; arc.style.strokeDashoffset = C;
  return {
    ov, cancelled: false,
    set(k, label) {
      arc.style.strokeDashoffset = C * (1 - k);
      ov.querySelector('.pct').textContent = Math.round(k * 100) + '%';
      const el = (performance.now() - t0) / 1000;
      ov.querySelector('.eta').textContent = label || (k > .03 ? `about ${fmt(el / k - el)} left` : 'starting…');
    },
  };
}

// Credits for Creative Commons music and sounds used in the edit, ready to paste into a description.
export function creditLines(project, media) {
  const out = [];
  for (const c of project.audio) { const r = media && media.get(c.mediaId); if (r && r.credit && r.credit.credit && !out.includes(r.credit.credit)) out.push(r.credit.credit); }
  return out;
}
export function creditsBox(project, media) {
  const lines = creditLines(project, media);
  const m = modal(`<h2>Music credits</h2>${lines.length ? `<p class="muted">Paste this into your video description: the Creative Commons licences ask for it.</p><textarea class="credits" readonly rows="5">${esc(lines.join('\n'))}</textarea>
    <div class="row2"><button class="pill-btn" data-n>Close</button><button class="pill-btn primary" data-y>Copy</button></div>` : '<p class="muted">This edit uses no music that needs a credit. Built-in TakeOne sounds are free to use anywhere.</p><div class="row2"><button class="pill-btn primary" data-n>OK</button></div>'}`);
  m.querySelector('[data-n]').onclick = () => m.remove();
  const y = m.querySelector('[data-y]');
  if (y) y.onclick = async () => { try { await navigator.clipboard.writeText(lines.join('\n')); toast('Credits copied'); } catch (e) { m.querySelector('textarea').select(); toast('Select the text and copy it'); } };
}

async function finish(blob, project, ext, after, media) {
  const name = `${project.name.replace(/[^\w\- ]+/g, '').trim() || 'TakeOne'}.${ext}`;
  const url = URL.createObjectURL(blob);
  const credits = creditLines(project, media);
  const m = modal(`<h2>Your video is ready</h2><div class="ready-prev"><video src="${url}" playsinline preload="metadata"></video><button class="ex-play" aria-label="Play">${ic('play-card')}</button></div>
    <p class="sub center">${esc(name)} · ${(blob.size / 1e6).toFixed(1)} MB</p>
    <p class="lbl">Share to</p>
    <div class="share-row">${[['sh-chats', 'Chats'], ['sh-stories', 'Stories'], ['sh-video', 'Video sites'], ['sh-more', 'More']].map(([i, n]) => `<button data-share="${n}"><span>${ic(i)}</span>${n}</button>`).join('')}</div>
    ${credits.length ? `<button class="link center" data-cr>${ic('music', 18)} Music credits for the description</button>` : ''}
    ${isNative() ? '<p class="save-state" role="status"></p>' : ''}
    <div class="row2"><button class="pill-btn" data-n>Close</button><button class="pill-btn primary" data-y>${ic('export18')} ${isNative() ? 'Save to gallery' : 'Download'}</button></div>
    <button class="link center" data-again>Edit again</button>`, { cls: 'ready' });
  const v = m.querySelector('video'), pb = m.querySelector('.ex-play');
  pb.onclick = () => { if (v.paused) { v.play(); pb.hidden = true; } };
  v.onclick = () => { v.pause(); pb.hidden = false; };
  v.onended = () => { pb.hidden = false; };
  const close = () => { m.remove(); URL.revokeObjectURL(url); };
  m.querySelector('[data-n]').onclick = close;
  m.querySelector('[data-again]').onclick = close;
  const cr = m.querySelector('[data-cr]'); if (cr) cr.onclick = () => creditsBox(project, media);
  const y = m.querySelector('[data-y]'), state = m.querySelector('.save-state');
  if (!isNative()) {
    y.onclick = async () => { try { await saveBlob(blob, name); } catch (e) { toast('Could not download the video. ' + (e.message || ''), 'error'); } };
  } else {
    // In the app the video goes straight into the phone's gallery, like a camera recording.
    let saved = null, busy = false;
    const show = (cls, html) => { state.className = 'save-state ' + cls; state.innerHTML = html; };
    const save = async () => {
      if (busy) return; busy = true; y.disabled = true;
      show('saving', '<span class="spin sm"></span> Saving to your gallery…');
      try {
        saved = await saveBlob(blob, name, { quiet: true });
        show('ok', `${ic('check', 16)} Saved to your gallery · ${esc(saved.folder || 'Movies/TakeOne')}`);
        y.innerHTML = `${ic('gallery', 18)} Open in gallery`;
        y.onclick = () => openSaved(saved).catch(() => toast('Open your Gallery or Files app and look in Movies, TakeOne'));
      } catch (e) {
        show('err', `Could not save: ${esc(e.message || 'unknown error')}`);
        y.innerHTML = `${ic('export18')} Try again`;
        y.onclick = save;
      }
      y.disabled = false; busy = false;
    };
    y.onclick = save;
    save();
  }
  // Every share target opens the phone's share sheet with the video (WhatsApp, Instagram, YouTube...).
  m.querySelectorAll('[data-share]').forEach((b) => b.onclick = async () => {
    try { await shareBlob(blob, name, project.name); } catch (e) { toast('Could not share the video. ' + (e.message || ''), 'error'); }
  });
  if (after) after();
}

async function runFrames(engine, project, o, after, media) {
  const [w, hh] = outputSize(project, o.long);
  const prevSize = [engine.canvas.width, engine.canvas.height];
  engine.pause(); engine.hold = true; engine.exporting = true; engine.setSize(w, hh);
  const ui = progressUI('Exporting…');
  ui.ov.querySelector('.pill-btn').onclick = () => { ui.cancelled = true; };
  let wake; try { wake = await navigator.wakeLock?.request('screen'); } catch (_) {}
  const relock = async () => { if (!document.hidden && wake && wake.released) try { wake = await navigator.wakeLock.request('screen'); } catch (_) {} };
  document.addEventListener('visibilitychange', relock);
  try {
    ui.set(0, 'loading AI models…');
    await engine.prepare();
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
    else { if (!res.audio) toast('This device could not encode the sound, so the video is silent.', 'error'); await finish(res.blob, project, res.ext, after, media); }
  } catch (e) {
    ui.ov.remove(); console.error(e);
    toast('Export failed: ' + (e.message || e) + ' Try a lower resolution or the real-time method.', 'error');
  } finally {
    document.removeEventListener('visibilitychange', relock);
    try { wake && wake.release(); } catch (_) {}
    engine.exporting = false; engine.hold = false; engine.setSize(...prevSize); engine.seek(0);
  }
}

async function runLive(engine, project, o, after, media) {
  const [w, h2] = outputSize(project, o.long);
  const prevSize = [engine.canvas.width, engine.canvas.height];
  engine.pause(); engine.setSize(w, h2); engine.seek(0); engine.exporting = true;
  try { await engine.prepare(); } catch (e) { console.warn(e); }
  engine.audio();
  for (const e of engine.els.values()) engine._wire(e);
  engine._sync(); await new Promise((r) => setTimeout(r, 600)); engine.render();
  const vstream = engine.canvas.captureStream(o.fps);
  const stream = new MediaStream([...vstream.getVideoTracks(), ...engine.recDest.stream.getAudioTracks()]);
  let rec;
  try { rec = new MediaRecorder(stream, { mimeType: o.mime || undefined, videoBitsPerSecond: Math.round(w * h2 * o.fps * 0.12 * o.q), audioBitsPerSecond: 192000 }); }
  catch (e) { rec = new MediaRecorder(stream); }
  const chunks = [], dur = engine.duration, ui = progressUI('Exporting…');
  ui.ov.querySelector('.pill-btn').onclick = () => { ui.cancelled = true; rec.stop(); engine.pause(); };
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
  await finish(new Blob(chunks, { type }), project, type.includes('mp4') ? 'mp4' : 'webm', after, media);
}
