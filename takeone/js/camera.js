// Videography: shoot video and photos inside the app with a framing grid, zebras, histogram,
// exposure compensation, zoom and torch where the phone supports them. Also records voiceovers.
import { h, ic, toast, esc } from './ui.js';
import { importFile } from './media.js';
import { zebra, drawScopes } from './scopes.js';

export function recorderMime(kind) {
  const opts = kind === 'audio'
    ? ['audio/mp4;codecs=mp4a.40.2', 'audio/mp4', 'audio/webm;codecs=opus', 'audio/webm']
    : ['video/mp4;codecs=avc1.42E01E,mp4a.40.2', 'video/mp4;codecs=avc1,mp4a', 'video/mp4', 'video/webm;codecs=vp9,opus', 'video/webm;codecs=vp8,opus', 'video/webm'];
  return opts.find((m) => window.MediaRecorder && MediaRecorder.isTypeSupported(m)) || '';
}
const extOf = (mime) => (mime.includes('mp4') ? (mime.startsWith('audio') ? 'm4a' : 'mp4') : 'webm');

function camError(e) {
  if (e && e.name === 'NotAllowedError') return 'Camera access was blocked. Allow camera and microphone for TakeOne in your phone settings.';
  if (e && e.name === 'NotFoundError') return 'No camera was found on this device.';
  return 'The camera could not start. ' + (e && e.message ? e.message : '');
}

// Opens the camera. Resolves with the imported media records (videos and photos) when closed.
export function openCamera() {
  return new Promise((resolve) => {
    const shots = [];
    const root = h(`<div class="cam mode-video" role="dialog" aria-label="Camera">
      <video playsinline muted autoplay></video>
      <div class="cam-grid" hidden></div>
      <canvas class="cam-zebra" hidden></canvas>
      <canvas class="cam-histo" width="160" height="70" hidden></canvas>
      <div class="cam-top">
        <button class="cam-ib" data-a="close" aria-label="Close camera">${ic('close')}</button>
        <label class="cam-res"><select data-a="res" aria-label="Resolution"><option value="720">720p</option><option value="1080" selected>1080p</option><option value="2160">4K</option></select>${ic('chevdown')}</label>
        <span class="cam-rec" hidden><i></i><b>0:00</b></span>
        <div class="cam-icons">
          <button class="cam-ib" data-a="timer" aria-label="Self-timer: off">${ic('timer')}<small></small></button>
          <button class="cam-ib" data-a="torch" aria-label="Torch" hidden>${ic('torch')}</button>
          <button class="cam-ib" data-a="grid" aria-label="Grid">${ic('grid')}</button>
          <button class="cam-ib" data-a="zebra" aria-label="Zebras">${ic('zebra')}</button>
          <button class="cam-ib" data-a="histo" aria-label="Histogram">${ic('scope')}</button>
        </div>
      </div>
      <div class="cam-side">
        <div class="cam-ctl" data-c="ev" hidden><span>EV</span><input type="range" aria-label="Exposure compensation"><output></output></div>
        <div class="cam-ctl" data-c="zoom" hidden><span>Zoom</span><input type="range" aria-label="Zoom"><output></output></div>
      </div>
      <div class="cam-bottom">
        <div class="cam-mode" role="tablist"><button data-a="m-photo" role="tab">Photo</button><button data-a="m-video" role="tab" class="on">Video</button></div>
        <div class="cam-row">
          <button class="cam-last" data-a="done" aria-label="Done: add the shots to the edit" hidden></button>
          <button class="cam-shutter" data-a="shoot" aria-label="Record video"><span></span></button>
          <button class="cam-switch" data-a="flip" aria-label="Switch camera">${ic('switch')}</button>
        </div>
      </div>
      <div class="cam-count" aria-live="polite"></div>
      <div class="cam-big" aria-live="assertive" hidden></div>
    </div>`);
    document.body.appendChild(root);
    const video = root.querySelector('video');
    let stream, facing = 'environment', rec, chunks = [], t0 = 0, timer, raf, frame = 0;
    const sc = document.createElement('canvas'); sc.width = 160; sc.height = 90;
    const sctx = sc.getContext('2d', { willReadFrequently: true });
    const zc = root.querySelector('.cam-zebra'), hc = root.querySelector('.cam-histo');
    const count = root.querySelector('.cam-count');
    const flags = { zebra: false, histo: false };
    let mode = 'video', delay = 0;
    const last = root.querySelector('.cam-last'), big = root.querySelector('.cam-big');
    const added = () => { count.textContent = `${shots.length} added · tap the picture when done`; const r = shots[shots.length - 1]; if (r && r.thumbs[0]) { last.hidden = false; last.style.backgroundImage = `url(${r.thumbs[0]})`; } };
    const countdown = (n) => new Promise((res) => {
      if (!n) { res(); return; }
      big.hidden = false; let k = n; big.textContent = k;
      const t = setInterval(() => { k--; if (k <= 0) { clearInterval(t); big.hidden = true; res(); } else big.textContent = k; }, 1000);
    });

    async function start() {
      if (stream) stream.getTracks().forEach((t) => t.stop());
      const res = +root.querySelector('[data-a=res]').value;
      try {
        stream = await navigator.mediaDevices.getUserMedia({
          video: { facingMode: facing, height: { ideal: res }, width: { ideal: Math.round(res * 16 / 9) }, frameRate: { ideal: 30 } },
          audio: { echoCancellation: false, noiseSuppression: true },
        });
      } catch (e) { toast(camError(e), 'error'); close(); return; }
      video.srcObject = stream;
      video.style.transform = facing === 'user' ? 'scaleX(-1)' : '';
      setupControls();
    }
    function setupControls() {
      const track = stream.getVideoTracks()[0];
      const caps = track.getCapabilities ? track.getCapabilities() : {};
      const set = (k, v) => track.applyConstraints({ advanced: [{ [k]: v }] }).catch(() => {});
      for (const [name, key, f] of [['ev', 'exposureCompensation', (v) => (v > 0 ? '+' : '') + (+v).toFixed(1)], ['zoom', 'zoom', (v) => (+v).toFixed(1) + '×']]) {
        const box = root.querySelector(`[data-c=${name}]`), cap = caps[key];
        box.hidden = !cap;
        if (!cap) continue;
        const i = box.querySelector('input'), o = box.querySelector('output');
        i.min = cap.min; i.max = cap.max; i.step = cap.step || 0.1;
        const cur = track.getSettings()[key]; i.value = cur ?? (name === 'zoom' ? cap.min : 0); o.textContent = f(i.value);
        i.oninput = () => { o.textContent = f(i.value); set(key, +i.value); };
      }
      const torch = root.querySelector('[data-a=torch]');
      torch.hidden = !caps.torch; torch.classList.remove('on');
      torch.onclick = () => { const on = !torch.classList.contains('on'); torch.classList.toggle('on', on); set('torch', on); };
    }
    function loop() {
      raf = requestAnimationFrame(loop);
      if (!(flags.zebra || flags.histo) || video.readyState < 2) return;
      if (++frame % 3) return;
      sctx.drawImage(video, 0, 0, 160, 90);
      if (flags.zebra) zebra(sctx, zc, frame >> 2);
      if (flags.histo) drawScopes(sctx, hc, 'histo');
    }
    async function photo() {
      if (!video.videoWidth) return;
      const c = document.createElement('canvas'); c.width = video.videoWidth; c.height = video.videoHeight;
      const x = c.getContext('2d');
      if (facing === 'user') { x.translate(c.width, 0); x.scale(-1, 1); }
      x.drawImage(video, 0, 0);
      root.classList.add('flash'); setTimeout(() => root.classList.remove('flash'), 180);
      const blob = await new Promise((r) => c.toBlob(r, 'image/jpeg', .92));
      const f = new File([blob], `TakeOne-photo-${Date.now()}.jpg`, { type: 'image/jpeg' });
      try { shots.push(await importFile(f)); added(); } catch (e) { toast(e.message, 'error'); }
    }
    function toggleRec() {
      const btn = root.querySelector('.cam-shutter'), badge = root.querySelector('.cam-rec');
      root.classList.toggle('recording', !(rec && rec.state === 'recording'));
      if (rec && rec.state === 'recording') { rec.stop(); return; }
      const mime = recorderMime('video');
      try { rec = new MediaRecorder(stream, mime ? { mimeType: mime, videoBitsPerSecond: 12e6 } : undefined); }
      catch (e) { toast('Recording is not supported on this device.', 'error'); return; }
      chunks = [];
      rec.ondataavailable = (e) => { if (e.data && e.data.size) chunks.push(e.data); };
      rec.onstop = async () => {
        clearInterval(timer); btn.classList.remove('on'); badge.hidden = true; root.classList.remove('recording');
        root.querySelector('[data-a=res]').disabled = false; root.querySelector('[data-a=flip]').disabled = false;
        const type = rec.mimeType || mime || 'video/webm';
        const f = new File([new Blob(chunks, { type })], `TakeOne-clip-${Date.now()}.${extOf(type)}`, { type: type.split(';')[0] });
        count.textContent = 'Saving clip…';
        try { shots.push(await importFile(f, { kind: 'video' })); added(); } catch (e) { toast(e.message, 'error'); count.textContent = ''; }
      };
      rec.start(1000); t0 = Date.now(); btn.classList.add('on'); badge.hidden = false;
      root.querySelector('[data-a=res]').disabled = true; root.querySelector('[data-a=flip]').disabled = true;
      timer = setInterval(() => { const s = Math.floor((Date.now() - t0) / 1000); badge.querySelector('b').textContent = `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`; }, 250);
    }
    function close() {
      if (rec && rec.state === 'recording') { rec.onstop = null; rec.stop(); }
      cancelAnimationFrame(raf); clearInterval(timer);
      if (stream) stream.getTracks().forEach((t) => t.stop());
      root.remove(); resolve(shots);
    }
    root.addEventListener('click', (e) => {
      const a = e.target.closest('[data-a]'); if (!a || a.tagName === 'SELECT') return;
      const k = a.dataset.a;
      if (k === 'close' || k === 'done') close();
      else if (k === 'flip') { facing = facing === 'user' ? 'environment' : 'user'; start(); }
      else if (k === 'm-photo' || k === 'm-video') {
        if (rec && rec.state === 'recording') return;
        mode = k.slice(2); root.classList.toggle('mode-video', mode === 'video'); root.classList.toggle('mode-photo', mode === 'photo');
        root.querySelectorAll('.cam-mode button').forEach((b) => b.classList.toggle('on', b === a));
        root.querySelector('.cam-shutter').setAttribute('aria-label', mode === 'video' ? 'Record video' : 'Take photo');
      } else if (k === 'shoot') {
        if (rec && rec.state === 'recording') { toggleRec(); return; }
        countdown(delay).then(() => (mode === 'photo' ? photo() : toggleRec()));
      } else if (k === 'timer') {
        delay = delay === 0 ? 3 : delay === 3 ? 10 : 0;
        a.querySelector('small').textContent = delay ? delay + 's' : ''; a.classList.toggle('on', !!delay); a.setAttribute('aria-label', `Self-timer: ${delay ? delay + ' seconds' : 'off'}`);
      }
      else if (k === 'grid') { const g = root.querySelector('.cam-grid'); g.hidden = !g.hidden; a.classList.toggle('on', !g.hidden); }
      else if (k === 'zebra' || k === 'histo') { flags[k] = !flags[k]; a.classList.toggle('on', flags[k]); (k === 'zebra' ? zc : hc).hidden = !flags[k]; }
    });
    root.querySelector('[data-a=res]').onchange = start;
    if (!navigator.mediaDevices || !navigator.mediaDevices.getUserMedia) { toast('This browser cannot use the camera.', 'error'); close(); return; }
    start(); loop();
  });
}

// Voiceover: records the microphone while the timeline plays silently from the playhead.
export async function recordVoice(engine, onDone) {
  let stream;
  try { stream = await navigator.mediaDevices.getUserMedia({ audio: { echoCancellation: true, noiseSuppression: true } }); }
  catch (e) { toast(e && e.name === 'NotAllowedError' ? 'Microphone access was blocked. Allow it for TakeOne in your phone settings.' : 'The microphone could not start.', 'error'); return; }
  const start = engine.time, mime = recorderMime('audio');
  const rec = new MediaRecorder(stream, mime ? { mimeType: mime } : undefined), chunks = [];
  const bar = h(`<div class="vo-bar" role="dialog" aria-label="Recording voiceover"><span class="dot-rec"></span><b>Recording voiceover</b><span class="vo-t">0:00</span><canvas width="120" height="28"></canvas><button class="pill-btn primary sm">${ic('check')} Stop</button></div>`);
  // 3, 2, 1 before recording starts, so the first words are not cut off.
  const cd = h(`<div class="vo-count" role="status" aria-live="assertive"><div class="ring"><svg viewBox="0 0 100 100"><circle cx="50" cy="50" r="44"/><circle class="arc" cx="50" cy="50" r="44"/></svg><b>3</b></div><p>Get ready to speak</p><button class="pill-btn">Cancel</button></div>`);
  document.body.appendChild(cd);
  let cancelled = false;
  cd.querySelector('button').onclick = () => { cancelled = true; };
  for (let k = 3; k > 0 && !cancelled; k--) { cd.querySelector('b').textContent = k; cd.classList.remove('tick'); void cd.offsetWidth; cd.classList.add('tick'); await new Promise((r) => setTimeout(r, 1000)); }
  cd.remove();
  if (cancelled) { stream.getTracks().forEach((t) => t.stop()); return; }
  document.body.appendChild(bar);
  const ac = engine.audio(), an = ac.createAnalyser(); an.fftSize = 512;
  const srcNode = ac.createMediaStreamSource(stream); srcNode.connect(an);
  const buf = new Uint8Array(an.fftSize), cv = bar.querySelector('canvas').getContext('2d');
  let raf; const t0 = Date.now();
  const meter = () => {
    raf = requestAnimationFrame(meter);
    an.getByteTimeDomainData(buf); let m = 0; for (const v of buf) m = Math.max(m, Math.abs(v - 128));
    cv.clearRect(0, 0, 120, 28); cv.fillStyle = m > 120 ? '#ff4d5e' : '#20d5ec'; cv.fillRect(0, 8, Math.min(120, m / 128 * 120), 12);
    const s = Math.floor((Date.now() - t0) / 1000); bar.querySelector('.vo-t').textContent = `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`;
  };
  meter();
  rec.ondataavailable = (e) => { if (e.data && e.data.size) chunks.push(e.data); };
  rec.onstop = async () => {
    cancelAnimationFrame(raf); srcNode.disconnect(); stream.getTracks().forEach((t) => t.stop());
    engine.pause(); engine.muteAll = false; bar.remove();
    const type = rec.mimeType || mime || 'audio/webm';
    const f = new File([new Blob(chunks, { type })], `Voiceover-${new Date().toLocaleTimeString().replace(/\W/g, '')}.${extOf(type)}`, { type: type.split(';')[0] });
    try { onDone(await importFile(f, { kind: 'audio' }), start); } catch (e) { toast(e.message, 'error'); }
  };
  bar.querySelector('button').onclick = () => rec.stop();
  engine.muteAll = true; rec.start(500); engine.play();
  engine.onEnd = () => { if (rec.state === 'recording') rec.stop(); };
}
