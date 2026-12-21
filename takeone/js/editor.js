// The editor: preview, transport, multi-track timeline and the tool panels.
import { db } from './db.js';
import { Engine } from './engine.js';
import { importFile, pickFiles } from './media.js';
import { openCamera, recordVoice } from './camera.js';
import { exportDialog } from './export.js';
import { drawScopes } from './scopes.js';
import { h, ic, esc, toast, sheet, closeSheet, slider, chips, prompt, confirmBox, saveBlob, isNative, modal } from './ui.js';
import { subRamp, layoutMain, totalDuration, clipLen, outputSize, fmt, mainClip, overlayClip, textClip, audioClip,
  LOOKS, TRANSITIONS, FONTS, TEXT_ANIMS, ASPECTS, GRADE, FX, RAMPS, KF_PROPS, anim, setKey, keyAt, delKey, keyTimes, setBase, baseVal,
  SHAPES, EMOJI, shapeClip, REGION_FX, regionClip, AFX, newMask, newColor, normalize, isStill, srcAt } from './model.js';
import { HSL_BANDS, newCurves, newHsl, newWheels, parseCube, builtinLut, BUILTIN_LUTS, graphEditor, colorWheel } from './color.js';
import { reverseVideo } from './encode.js';
import { transcribe, captionClips, CAPTION_STYLES, ASR_MODELS, ASR_LANGS, toSRT, parseSRT } from './captions.js';
import { detectBeats } from './beats.js';
import { backupProject } from './backup.js';
import { uid } from './db.js';

const ROW = { main: 58, overlay: 40, text: 36, audio: 40 };
const LANE_GAP = 3;
const LABEL = { main: 'Video', overlay: 'Overlay', text: 'Text', audio: 'Audio' };

export async function openEditor(root, project, goHome) {
  root.innerHTML = '';
  const el = h(`<div class="editor">
    <header class="ed-top">
      <button class="iconbtn" data-a="home" aria-label="Back to projects">${ic('back')}</button>
      <button class="ed-name" data-a="rename" title="Rename"></button>
      <div class="row">
        <button class="iconbtn" data-a="undo" aria-label="Undo">${ic('undo')}</button>
        <button class="iconbtn" data-a="redo" aria-label="Redo">${ic('redo')}</button>
        <button class="iconbtn" data-a="more" aria-label="More">${ic('more')}</button>
        <button class="btn primary sm" data-a="export">${ic('export')} Export</button>
      </div>
    </header>
    <div class="stage"><div class="frame"><canvas class="view"></canvas><div class="guides" hidden></div><div class="safe" hidden></div><canvas class="scope" width="200" height="90" hidden></canvas><div class="empty-hint" hidden><p>Tap <b>Media</b> or <b>Camera</b> to start your edit, or go back and start from a template</p></div></div></div>
    <div class="transport">
      <span class="tc"><b class="now">0:00:00</b> / <span class="dur">0:00</span></span>
      <div class="row">
        <button class="iconbtn" data-a="prev" aria-label="Previous frame">${ic('left')}</button>
        <button class="play" data-a="play" aria-label="Play">${ic('play')}</button>
        <button class="iconbtn" data-a="next" aria-label="Next frame">${ic('right')}</button>
      </div>
      <div class="row">
        <button class="iconbtn" data-a="scope" aria-label="Scopes" title="Histogram and waveform">${ic('scope')}</button>
        <button class="iconbtn" data-a="zebra" aria-label="Zebras" title="Zebras: highlights over 95%">${ic('zebra')}</button>
        <button class="iconbtn" data-a="grid" aria-label="Grid" title="Rule of thirds and safe area">${ic('grid')}</button>
        <button class="iconbtn" data-a="mark" aria-label="Add or remove marker" title="Marker at the playhead">${ic('flag')}</button>
        <button class="iconbtn" data-a="snap" aria-label="Save still photo" title="Save this frame as a photo">${ic('snap')}</button>
      </div>
    </div>
    <div class="tl"><div class="tl-scroll"><div class="tl-inner"></div></div><div class="playhead"></div>
      <div class="tl-zoom"><button class="iconbtn sm" data-a="zout" aria-label="Zoom out">−</button><button class="iconbtn sm" data-a="zin" aria-label="Zoom in">+</button></div></div>
    <nav class="tools" aria-label="Tools"></nav>
  </div>`);
  root.appendChild(el);
  const q = (s) => el.querySelector(s);
  const canvas = q('canvas.view'), frameBox = q('.frame'), scroller = q('.tl-scroll'), inner = q('.tl-inner');

  let engine;
  try { engine = new Engine(canvas); } catch (e) { toast(e.message, 'error'); goHome(); return; }
  const P = normalize(project);
  const media = new Map();
  const ids = new Set([...P.main, ...P.overlay, ...P.audio].map((c) => c.mediaId).filter(Boolean));
  for (const c of [...P.main, ...P.overlay]) if (c.color && c.color.lut && c.color.lut.id) ids.add(c.color.lut.id);
  for (const id of ids) {
    const r = await db.get('media', id); if (r) { media.set(id, r); engine.addMedia(r); }
  }
  for (const r of await db.all('media')) if (r.kind === 'lut' && !media.has(r.id)) { media.set(r.id, r); engine.addMedia(r); }
  engine.setProject(P);

  let sel = null; // {track, id}
  let pps = 40;   // timeline pixels per second
  let hist = [JSON.stringify(P)], hpos = 0, saveT;
  const flags = { scope: false, grid: false };

  /* ---------- sizing ---------- */
  function sizeCanvas() {
    const [w, hh] = outputSize(P, 1280);
    engine.setSize(w, hh);
    const box = q('.stage').getBoundingClientRect();
    const s = Math.min((box.width - 16) / w, (box.height - 16) / hh);
    frameBox.style.width = Math.floor(w * s) + 'px'; frameBox.style.height = Math.floor(hh * s) + 'px';
  }
  const ro = new ResizeObserver(() => { sizeCanvas(); drawTimeline(); }); ro.observe(q('.stage')); ro.observe(scroller);

  /* ---------- history and saving ---------- */
  function commit() {
    const s = JSON.stringify(P);
    if (s === hist[hpos]) return;
    hist = hist.slice(0, hpos + 1); hist.push(s); if (hist.length > 80) hist.shift(); hpos = hist.length - 1;
    changed();
  }
  function restore(s) {
    const o = JSON.parse(s);
    for (const k of Object.keys(P)) delete P[k];
    Object.assign(P, o);
    if (sel && !find(sel.track, sel.id)) sel = null;
    closeSheet(); engine.gc(); changed();
  }
  function changed() {
    engine.invalidate(); sizeCanvas(); drawTimeline(); drawTools(); updateTime();
    q('[data-a=undo]').disabled = hpos <= 0; q('[data-a=redo]').disabled = hpos >= hist.length - 1;
    q('.ed-name').textContent = P.name;
    q('.empty-hint').hidden = totalDuration(P) > 0;
    clearTimeout(saveT); saveT = setTimeout(save, 500);
  }
  async function save() {
    P.updatedAt = Date.now();
    const first = P.main[0] && media.get(P.main[0].mediaId);
    P.thumb = first && first.thumbs[0] || '';
    try { await db.put('projects', JSON.parse(JSON.stringify(P))); } catch (e) { toast('Could not save the project: storage may be full.', 'error'); }
  }
  const live = () => { engine.invalidate(); drawTimeline(); updateTime(); };

  const find = (track, id) => P[track] && P[track].find((c) => c.id === id);
  const selected = () => (sel ? find(sel.track, sel.id) : null);

  /* ---------- time ---------- */
  function updateTime() {
    q('.now').textContent = fmt(engine.time, P.fps);
    q('.dur').textContent = fmt(totalDuration(P));
    q('[data-a=play]').innerHTML = ic(engine.playing ? 'pause' : 'play');
    q('[data-a=play]').setAttribute('aria-label', engine.playing ? 'Pause' : 'Play');
  }
  let lastScroll = -1;
  function scrollToTime() { const x = Math.round(engine.time * pps); lastScroll = x; scroller.scrollLeft = x; }
  engine.onTime = () => { updateTime(); scrollToTime(); };
  engine.onEnd = () => updateTime();
  scroller.addEventListener('scroll', () => {
    if (Math.abs(scroller.scrollLeft - lastScroll) < 1.5) return;
    lastScroll = scroller.scrollLeft;
    if (engine.playing) engine.pause();
    engine.seek(scroller.scrollLeft / pps); updateTime();
  }, { passive: true });
  let scopeT = 0;
  engine.onFrame = () => {
    if (!flags.scope) return;
    const n = performance.now(); if (n - scopeT < 220) return; scopeT = n;
    drawScopes(engine.sample(96, 54), q('.scope'), flags.scopeMode || 'histo');
  };

  /* ---------- timeline ---------- */
  function drawTimeline() {
    const vw = scroller.clientWidth, dur = totalDuration(P);
    const pad = vw / 2;
    inner.style.width = (dur * pps + vw) + 'px';
    inner.innerHTML = '';
    // ruler
    const ruler = h('<div class="ruler"></div>');
    const stepS = pickStep(pps);
    for (let t = 0; t <= dur + stepS; t += stepS) {
      const whole = Math.abs(t - Math.round(t)) < 1e-6;
      ruler.appendChild(h(`<span class="${whole ? '' : 'half'}" style="left:${pad + t * pps}px">${whole ? fmt(t) : ''}</span>`));
    }
    for (const m of P.markers) ruler.appendChild(h(`<i class="marker" style="left:${pad + m.t * pps}px" title="Marker ${fmt(m.t)}"></i>`));
    inner.appendChild(ruler);
    let top = 22;
    for (const track of ['main', 'overlay', 'text', 'audio']) {
      const lanes = track === 'main' ? { lane: new Map(), n: 1 } : lanesFor(track);
      const rowH = lanes.n * ROW[track] + (lanes.n - 1) * LANE_GAP;
      const row = h(`<div class="trk trk-${track}" style="top:${top}px;height:${rowH}px"><span class="trk-label">${LABEL[track]}</span></div>`);
      inner.appendChild(row);
      if (track === 'main') {
        const L = layoutMain(P);
        L.forEach((e) => row.appendChild(clipEl('main', e.clip, e.start, e.end - e.start, pad)));
        const si = sel && sel.track === 'main' ? L.findIndex((e) => e.clip.id === sel.id) : -1;
        L.forEach((e, i) => {
          if (i === 0 || i === si || i === si + 1) return; // keep the selected clip's trim handles free
          const t = e.clip.transition, x = pad + (e.start + e.tin / 2) * pps;
          const b = h(`<button class="tr-btn${t.type !== 'none' ? ' on' : ''}" style="left:${x}px" aria-label="Transition into clip ${i + 1}: ${t.type}">${t.type === 'none' ? '+' : '⧓'}</button>`);
          b.onclick = (ev) => { ev.stopPropagation(); select('main', e.clip.id); transitionPanel(e.clip); };
          row.appendChild(b);
        });
        if (!L.length) row.appendChild(h(`<button class="trk-add" style="left:${pad}px" data-add="main">${ic('plus')} Add video or photos</button>`));
      } else {
        for (const c of P[track]) {
          const el = clipEl(track, c, c.start, track === 'text' ? c.duration : clipLen(c), pad);
          const ln = lanes.lane.get(c.id) || 0;
          el.style.top = ln * (ROW[track] + LANE_GAP) + 'px'; el.style.height = ROW[track] + 'px'; el.style.bottom = 'auto';
          row.appendChild(el);
        }
      }
      top += rowH + 6;
    }
    inner.style.height = top + 'px';
    scrollToTime();
  }
  // Overlapping clips on the same track go on separate lanes so each one can be tapped.
  function lanesFor(track) {
    const items = P[track].map((c) => ({ c, s: c.start, e: c.start + (track === 'text' ? c.duration : clipLen(c)) })).sort((a, b) => a.s - b.s);
    const ends = [], lane = new Map();
    for (const it of items) {
      let i = ends.findIndex((e) => e <= it.s + 1e-3);
      if (i < 0) { i = ends.length; ends.push(0); }
      ends[i] = it.e; lane.set(it.c.id, i);
    }
    return { lane, n: Math.max(1, ends.length) };
  }
  function pickStep(p) { for (const s of [0.5, 1, 2, 5, 10, 15, 30, 60, 120]) if (s * p >= 70) return s; return 300; }

  function clipEl(track, c, start, len, pad) {
    const w = Math.max(6, len * pps);
    const isSel = sel && sel.id === c.id;
    const m = c.mediaId ? media.get(c.mediaId) : null;
    const e = h(`<div class="clip clip-${track} k-${c.kind || 'text'}${isSel ? ' sel' : ''}${c.voice ? ' voice' : ''}" data-id="${c.id}" style="left:${pad + start * pps}px;width:${w}px"></div>`);
    if (c.kind === 'shape' || c.kind === 'region') {
      const label = c.kind === 'shape' ? (c.shape.type === 'emoji' ? c.shape.emoji : (SHAPES.find((x) => x[0] === c.shape.type) || ['', 'Shape'])[1])
        : (REGION_FX.find((x) => x[0] === c.region.effect) || ['', 'Effect'])[1] + ' area';
      e.appendChild(h(`<span class="tx">${ic(c.kind === 'shape' ? 'shapes' : 'focus')} ${esc(label)}</span>`));
    } else if (track === 'main' || track === 'overlay') {
      const strip = h('<div class="thumbs"></div>');
      const tw = ROW[track] * 16 / 9, n = Math.max(1, Math.ceil(w / tw));
      if (m && m.thumbs.length) for (let i = 0; i < Math.min(n, 60); i++) {
        let idx = 0;
        if (c.kind === 'video') { const src = c.in + ((i + .5) * tw / pps) * c.speed; idx = Math.min(m.thumbs.length - 1, Math.max(0, Math.floor(src / m.duration * m.thumbs.length))); }
        strip.appendChild(h(`<img alt="" draggable="false" src="${m.thumbs[idx]}" style="width:${tw}px">`));
      }
      e.appendChild(strip);
      const badges = [];
      if (c.speed && c.speed !== 1) badges.push(c.speed + '×');
      if (c.look && c.look.id !== 'none') badges.push(LOOKS.find((l) => l.id === c.look.id).name);
      if (c.key && c.key.on) badges.push('Key');
      if (c.muted) badges.push('Muted');
      if (c.ramp) badges.push('Ramp');
      if (c.mask && c.mask.shape !== 'none') badges.push('Mask');
      if (c.color && (c.color.curves || c.color.lut.id || c.color.hsl || c.color.wheels)) badges.push('Colour');
      if (c.afx && c.afx !== 'none') badges.push((AFX.find((a) => a[0] === c.afx) || ['', ''])[1]);
      if (badges.length) e.appendChild(h(`<span class="badges">${badges.map(esc).join(' · ')}</span>`));
    } else if (track === 'text') {
      e.appendChild(h(`<span class="tx">${ic('text')} ${esc(c.text.split('\n')[0])}</span>`));
    } else {
      const pk = m && m.peaks;
      if (pk) {
        const a = Math.floor(c.in / m.duration * pk.length), b = Math.ceil(c.out / m.duration * pk.length), seg = pk.slice(a, b);
        const pts = seg.map((v, i) => `${(i / Math.max(1, seg.length - 1) * 100).toFixed(2)},${(50 - v * 46).toFixed(1)}`).join(' ');
        const pts2 = seg.map((v, i) => `${(i / Math.max(1, seg.length - 1) * 100).toFixed(2)},${(50 + v * 46).toFixed(1)}`).reverse().join(' ');
        e.appendChild(h(`<svg class="wave" viewBox="0 0 100 100" preserveAspectRatio="none"><polygon points="${pts} ${pts2}"/></svg>`));
      }
      if (m && m.beats) for (const b of m.beats.beats) { if (b < c.in || b > c.out) continue; e.appendChild(h(`<i class="beat" style="left:${(b - c.in) / (c.speed || 1) * pps}px"></i>`)); }
      e.appendChild(h(`<span class="tx">${ic(c.voice ? 'mic' : 'music')} ${esc(m ? m.name : 'Audio')}${c.duck ? ' · ducks' : ''}${c.afx && c.afx !== 'none' ? ' · ' + (AFX.find((a) => a[0] === c.afx) || ['', ''])[1] : ''}</span>`));
    }
    if (isSel && c.kf) for (const k of keyTimes(c)) e.appendChild(h(`<i class="kfm" style="left:${k * pps}px"></i>`));
    if (isSel) {
      e.appendChild(h('<span class="hdl l" data-h="l" aria-label="Trim start"></span>'));
      e.appendChild(h('<span class="hdl r" data-h="r" aria-label="Trim end"></span>'));
    }
    e.addEventListener('pointerdown', (ev) => clipPointer(ev, track, c));
    e.addEventListener('touchstart', (ev) => clipLongPress(ev, track, c, e), { passive: true });
    e.addEventListener('contextmenu', (ev) => ev.preventDefault());
    return e;
  }

  // Tap a clip to select it; tap it again to edit text, shapes and effect areas.
  // On a selected clip, drag the handles to trim. Press and hold any clip, then drag, to move it
  // (main-track clips are reordered). With a mouse, a selected clip can be dragged straight away.
  function clipPointer(ev, track, c) {
    const hdl = ev.target.dataset && ev.target.dataset.h;
    const isSel = sel && sel.id === c.id;
    const el = ev.currentTarget;
    if (hdl && isSel) { ev.preventDefault(); ev.stopPropagation(); pointerDrag(ev, startDrag(track, c, hdl, el, ev.clientX)); return; }
    if (isSel && ev.pointerType === 'mouse' && ev.button === 0) { ev.preventDefault(); pointerDrag(ev, startDrag(track, c, null, el, ev.clientX)); return; }
    const x0 = ev.clientX, y0 = ev.clientY, id = ev.pointerId;
    const done = () => { window.removeEventListener('pointerup', up); window.removeEventListener('pointercancel', done); };
    const up = (e2) => {
      if (e2.pointerId !== id) return;
      done();
      if (dragging || Math.hypot(e2.clientX - x0, e2.clientY - y0) >= 8) return;
      if (!isSel) select(track, c.id);
      else if (c.kind === 'text' || track === 'text') textPanel(c);
      else if (c.kind === 'shape') shapePanel(c);
      else if (c.kind === 'region') regionPanel(c);
    };
    window.addEventListener('pointerup', up); window.addEventListener('pointercancel', done);
  }
  function pointerDrag(ev, d) {
    const id = ev.pointerId, el = ev.currentTarget, x0 = ev.clientX, y0 = ev.clientY;
    try { el.setPointerCapture(id); } catch (e) { /* element may be gone */ }
    const move = (e2) => { if (e2.pointerId === id) d.move(e2.clientX); };
    const up = (e2) => {
      if (e2.pointerId !== id) return;
      window.removeEventListener('pointermove', move); window.removeEventListener('pointerup', up); window.removeEventListener('pointercancel', up);
      d.end();
      // A tap on a trim handle that hangs over a neighbouring clip selects that clip instead.
      if (e2.type === 'pointerup' && Math.hypot(e2.clientX - x0, e2.clientY - y0) < 8) {
        const other = document.elementsFromPoint(e2.clientX, e2.clientY).map((n) => n.closest && n.closest('.clip')).find((n) => n && n.dataset.id !== el.dataset.id);
        const tr = other && /clip-(main|overlay|text|audio)/.exec(other.className);
        if (tr) select(tr[1], other.dataset.id);
      }
    };
    window.addEventListener('pointermove', move); window.addEventListener('pointerup', up); window.addEventListener('pointercancel', up);
  }
  let dragging = false;
  function clipLongPress(ev, track, c, el) {
    if (ev.touches.length !== 1 || (ev.target.closest && ev.target.closest('.hdl'))) return;
    const x0 = ev.touches[0].clientX, y0 = ev.touches[0].clientY;
    let d = null;
    const timer = setTimeout(() => {
      if (pz) { stop(); return; }
      if (!sel || sel.id !== c.id) { sel = { track, id: c.id }; closeSheet(); drawTools(); inner.querySelectorAll('.clip.sel').forEach((x) => x.classList.remove('sel')); el.classList.add('sel'); }
      if (navigator.vibrate) navigator.vibrate(12);
      d = startDrag(track, c, null, el, x0);
    }, 380);
    const move = (e) => {
      const t = e.touches[0];
      if (!d) { if (e.touches.length > 1 || Math.hypot(t.clientX - x0, t.clientY - y0) > 10) stop(); return; }
      if (e.cancelable) e.preventDefault();
      d.move(t.clientX);
    };
    const stop = () => { clearTimeout(timer); el.removeEventListener('touchmove', move); el.removeEventListener('touchend', fin); el.removeEventListener('touchcancel', fin); };
    const fin = () => { stop(); if (d) d.end(); };
    el.addEventListener('touchmove', move, { passive: false }); el.addEventListener('touchend', fin); el.addEventListener('touchcancel', fin);
  }
  const timeAtX = (x) => (x - scroller.getBoundingClientRect().left + scroller.scrollLeft - scroller.clientWidth / 2) / pps;

  // Returns {move(clientX), end()}. The timeline DOM is not rebuilt until the drag ends,
  // so the finger keeps its touch target on Android.
  function startDrag(track, c, hdl, el, x0) {
    dragging = true;
    const pad = scroller.clientWidth / 2;
    if (!hdl && track === 'main') {
      const L = layoutMain(P), others = L.filter((e) => e.clip !== c);
      const from = P.main.indexOf(c); let to = from;
      el.classList.add('lift');
      const ind = h('<i class="drop-ind" aria-hidden="true"></i>'); inner.appendChild(ind);
      const place = (x) => {
        const t = timeAtX(x);
        to = others.filter((e) => (e.start + e.end) / 2 < t).length;
        const xi = to < others.length ? others[to].start : (others.length ? others[others.length - 1].end : 0);
        ind.style.left = pad + xi * pps + 'px';
      };
      place(x0);
      return {
        move(x) { el.style.transform = `translateX(${x - x0}px)`; place(x); },
        end() {
          dragging = false; ind.remove(); el.classList.remove('lift'); el.style.transform = '';
          if (to !== from) {
            P.main.splice(from, 1); P.main.splice(to, 0, c);
            P.main[0].transition = { type: 'none', dur: .5 };
            const e = layoutMain(P).find((x) => x.clip === c); engine.seek(e.start + .01);
            commit(); toast(`Moved to position ${to + 1}`);
          } else drawTimeline();
        },
      };
    }
    const orig = JSON.parse(JSON.stringify(c));
    const m = c.mediaId ? media.get(c.mediaId) : null, maxSrc = m && c.kind !== 'image' ? m.duration : Infinity;
    let moved = false;
    if (!hdl) el.classList.add('lift');
    // Snap edges to markers, beats, the playhead and other clip edges within 10 px.
    const snaps = [engine.time, ...P.markers.map((mk) => mk.t)];
    for (const a of P.audio) { const am = media.get(a.mediaId); if (am && am.beats) for (const b of am.beats.beats) if (b >= a.in && b <= a.out) snaps.push(a.start + (b - a.in) / (a.speed || 1)); }
    for (const e of layoutMain(P)) if (e.clip !== c) snaps.push(e.start, e.end);
    for (const tr2 of ['overlay', 'text', 'audio']) for (const o of P[tr2]) if (o !== c) snaps.push(o.start, o.start + (tr2 === 'text' ? o.duration : clipLen(o)));
    const snapDt = (edge, dt) => { let best = dt, bd = 10 / pps; for (const sv of snaps) { const d = Math.abs(edge + dt - sv); if (d < bd) { bd = d; best = sv - edge; } } return best; };
    const len0 = track === 'text' ? orig.duration : clipLen(orig);
    const start0 = track === 'main' ? (layoutMain(P).find((x) => x.clip === c) || { start: 0 }).start : orig.start;
    const paint = () => {
      engine.invalidate(); updateTime();
      if (track === 'main') {
        for (const e of layoutMain(P)) { const d = inner.querySelector(`.clip[data-id="${e.clip.id}"]`); if (d) { d.style.left = pad + e.start * pps + 'px'; d.style.width = Math.max(6, (e.end - e.start) * pps) + 'px'; } }
        inner.querySelectorAll('.tr-btn').forEach((b) => { b.style.visibility = 'hidden'; });
      } else {
        el.style.left = pad + c.start * pps + 'px';
        el.style.width = Math.max(6, (track === 'text' ? c.duration : clipLen(c)) * pps) + 'px';
      }
    };
    return {
      move(x) {
        let dt = (x - x0) / pps;
        if (hdl === 'r') dt = snapDt(start0 + len0, dt);
        else if (hdl === 'l' && track !== 'main') dt = snapDt(start0, dt);
        else if (!hdl) { const a = snapDt(start0, dt), b = snapDt(start0 + len0, dt); dt = Math.abs(a - dt) <= Math.abs(b - dt) ? a : b; }
        if (Math.abs(x - x0) > 3) moved = true;
        Object.assign(c, JSON.parse(JSON.stringify(orig)));
        const sp = c.speed || 1;
        if (track === 'text') {
          if (hdl === 'l') { const d = Math.min(dt, orig.duration - .3); c.start = Math.max(0, orig.start + d); c.duration = orig.duration - (c.start - orig.start); }
          else if (hdl === 'r') c.duration = Math.max(.3, orig.duration + dt);
          else c.start = Math.max(0, orig.start + dt);
        } else if (isStill(c)) {
          if (hdl === 'l') { const d = Math.min(dt, orig.duration - .3); if (track !== 'main') c.start = Math.max(0, orig.start + d); c.duration = orig.duration - d; }
          else if (hdl === 'r') c.duration = Math.max(.3, orig.duration + dt);
          else c.start = Math.max(0, orig.start + dt);
        } else {
          if (hdl === 'l') {
            let d = dt * sp; d = Math.max(-orig.in, Math.min(d, orig.out - orig.in - .1 * sp));
            if (track !== 'main') { d = Math.max(d, -orig.start * sp); c.start = orig.start + d / sp; }
            c.in = orig.in + d;
          } else if (hdl === 'r') c.out = Math.min(maxSrc, Math.max(orig.in + .1 * sp, orig.out + dt * sp));
          else c.start = Math.max(0, orig.start + dt);
        }
        // Show the frame at the edge being trimmed, without scrolling the timeline under the finger.
        if (hdl === 'l' && track === 'main') { const L = layoutMain(P).find((q2) => q2.clip === c); if (L) engine.seek(L.start); }
        else if (hdl === 'l') engine.seek(c.start);
        else if (hdl === 'r') engine.seek((track === 'main' ? layoutMain(P).find((q2) => q2.clip === c).end : (c.start + (track === 'text' ? c.duration : clipLen(c)))) - 0.01);
        else engine.seek(c.start + .01);
        paint();
      },
      end() { dragging = false; el.classList.remove('lift'); if (moved) commit(); else drawTimeline(); },
    };
  }

  inner.addEventListener('click', (e) => {
    const add = e.target.closest('[data-add]');
    if (add) { addMedia('main'); return; }
    if (!e.target.closest('.clip') && !e.target.closest('.tr-btn') && sel) { sel = null; closeSheet(); drawTimeline(); drawTools(); }
  });

  // Pinch with two fingers to zoom the timeline (touch events, so native scrolling cannot cancel it).
  let pz = null;
  const span = (t) => Math.abs(t[0].clientX - t[1].clientX);
  // While pinching, the timeline is only stretched with a transform: rebuilding it would detach the
  // element under the fingers and Android would stop sending the touch moves.
  scroller.addEventListener('touchstart', (e) => {
    if (e.touches.length !== 2) return;
    pz = { d: Math.max(1, span(e.touches)), k: 1 };
    inner.style.transformOrigin = `${scroller.scrollLeft + scroller.clientWidth / 2}px 0`;
  }, { passive: true });
  scroller.addEventListener('touchmove', (e) => {
    if (!pz || e.touches.length !== 2) return;
    if (e.cancelable) e.preventDefault();
    if (pz.d < 20) return;
    pz.k = Math.max(8 / pps, Math.min(400 / pps, span(e.touches) / pz.d));
    inner.style.transform = `scaleX(${pz.k})`;
  }, { passive: false });
  const pzEnd = (e) => {
    if (!pz || e.touches.length >= 2) return;
    const k = pz.k; pz = null; inner.style.transform = '';
    if (Math.abs(k - 1) > .01) zoomTo(pps * k);
  };
  scroller.addEventListener('touchend', pzEnd); scroller.addEventListener('touchcancel', pzEnd);
  scroller.addEventListener('wheel', (e) => { if (e.ctrlKey || e.metaKey) { e.preventDefault(); zoomTo(pps * (e.deltaY < 0 ? 1.15 : 1 / 1.15)); } }, { passive: false });
  function zoomTo(v) { pps = Math.max(8, Math.min(400, v)); drawTimeline(); }

  function select(track, id) {
    if (engine.playing) { engine.pause(); updateTime(); }
    sel = { track, id }; closeSheet(); drawTimeline(); drawTools();
  }

  /* ---------- tools ---------- */
  function tool(icon, label, fn, opts = {}) {
    const b = h(`<button class="tool${opts.danger ? ' danger' : ''}" ${opts.disabled ? 'disabled' : ''}>${ic(icon)}<span>${esc(label)}</span></button>`);
    b.onclick = fn; return b;
  }
  function drawTools() {
    const bar = q('.tools'); bar.innerHTML = '';
    const c = selected();
    const add = (...b) => b.forEach((x) => bar.appendChild(x));
    if (!c) {
      add(tool('media', 'Media', () => addMedia('main')), tool('camera', 'Camera', shoot), tool('text', 'Text', addText),
        tool('cc', 'Captions', captionsPanel), tool('music', 'Audio', () => addMedia('audio')), tool('mic', 'Voiceover', voice),
        tool('layers', 'Overlay', () => addMedia('overlay')), tool('shapes', 'Elements', elementsPanel),
        tool('canvas', 'Canvas', canvasPanel), tool('sun', 'Grade all', () => gradeAllPanel()));
      return;
    }
    const t = sel.track;
    if (c.kind === 'region') {
      add(tool('edit', 'Edit', () => regionPanel(c)), tool('anim', 'Animate', () => animatePanel(c)));
    } else if (c.kind === 'shape') {
      add(tool('edit', 'Edit', () => shapePanel(c)), tool('anim', 'Animate', () => animatePanel(c)), tool('crop', 'Transform', () => transformPanel(c)), tool('mask', 'Mask', () => maskPanel(c)));
    } else if (t === 'main' || t === 'overlay') {
      add(tool('split', 'Split', split), tool('sun', 'Adjust', () => adjustPanel(c)), tool('wheel', 'Colour', () => colourPanel(c)), tool('looks', 'Looks', () => looksPanel(c)), tool('fx', 'Effects', () => fxPanel(c)));
      if (t === 'overlay') add(tool('key', 'Green screen', () => keyPanel(c)));
      add(tool('mask', 'Mask', () => maskPanel(c)), tool('anim', 'Animate', () => animatePanel(c)), tool('crop', 'Transform', () => transformPanel(c)));
      if (c.kind === 'video') add(tool('speed', 'Speed', () => speedPanel(c)), tool('reverse', 'Reverse', () => reverse(c)), tool('volume', 'Volume', () => volumePanel(c)), tool('wave', 'Audio FX', () => afxPanel(c)));
      else add(tool('dur', 'Duration', () => durationPanel(c)));
      if (t === 'main') {
        const i = P.main.indexOf(c);
        add(tool('transition', 'Transition', () => transitionPanel(c), { disabled: i === 0 }));
        if (c.kind === 'video') add(tool('freeze', 'Freeze frame', freeze));
        add(tool('left', 'Move left', () => moveMain(-1), { disabled: i === 0 }), tool('right', 'Move right', () => moveMain(1), { disabled: i === P.main.length - 1 }));
      }
    } else if (t === 'text') {
      add(tool('edit', 'Edit', () => textPanel(c)), tool('anim', 'Animate', () => animatePanel(c)), tool('split', 'Split', split));
    } else if (t === 'audio') {
      add(tool('split', 'Split', split), tool('volume', 'Volume', () => volumePanel(c)), tool('wave', 'Audio FX', () => afxPanel(c)), tool('beat', 'Beats', () => beatsPanel(c)));
    }
    if (t !== 'main' || c.kind !== 'region') add(tool('copy', 'Duplicate', duplicate));
    add(tool('trash', 'Delete', remove, { danger: true }));
  }

  /* ---------- clip-local time and animated values ---------- */
  function localOf(c) {
    if (!sel) return 0;
    if (sel.track === 'main') { const e = layoutMain(P).find((x) => x.clip === c); return e ? engine.time - e.start : 0; }
    return engine.time - c.start;
  }
  const lenOf = (c) => (c.kind === 'text' || sel.track === 'text' ? c.duration : clipLen(c));
  function setAnim(c, prop, v) {
    if (c.kf && c.kf[prop] && c.kf[prop].length) setKey(c, prop, Math.max(0, Math.min(lenOf(c), localOf(c))), v);
    else setBase(c, prop, v);
  }

  /* ---------- adding ---------- */
  async function ingest(files) {
    const out = [];
    const busy = h('<div class="busy" role="status"><span class="spin"></span><b>Importing…</b></div>'); document.body.appendChild(busy);
    for (let i = 0; i < files.length; i++) {
      busy.querySelector('b').textContent = `Importing ${i + 1} of ${files.length}…`;
      try { const r = await importFile(files[i]); out.push(r); } catch (e) { toast(e.message, 'error'); }
    }
    busy.remove();
    return out;
  }
  function register(recs) { for (const r of recs) { media.set(r.id, r); engine.addMedia(r); } }
  function mainIndexAt(t) {
    const L = layoutMain(P); if (!L.length) return 0;
    const e = L.find((x) => t >= x.start && t < x.end);
    return e ? e.index + 1 : L.length;
  }
  function insertMain(recs) {
    let i = mainIndexAt(engine.time);
    for (const r of recs) { if (r.kind === 'audio') { P.audio.push(audioClip(r, engine.time)); continue; } P.main.splice(i++, 0, mainClip(r)); }
  }
  async function addMedia(track) {
    const accept = track === 'audio' ? 'audio/*' : 'video/*,image/*';
    const files = await pickFiles(accept, track !== 'overlay');
    if (!files.length) return;
    const recs = await ingest(files); if (!recs.length) return;
    register(recs);
    if (track === 'main') insertMain(recs);
    else if (track === 'overlay') { const c = overlayClip(recs[0], engine.time); P.overlay.push(c); sel = { track: 'overlay', id: c.id }; }
    else for (const r of recs) P.audio.push(audioClip(r, engine.time));
    commit();
    toast(recs.length === 1 ? `Added ${recs[0].name}` : `Added ${recs.length} files`);
  }
  async function shoot() {
    engine.pause();
    const recs = await openCamera();
    if (!recs.length) return;
    register(recs); insertMain(recs); commit();
    toast(`Added ${recs.length} shot${recs.length > 1 ? 's' : ''} from the camera`);
  }
  function addText() {
    const c = textClip(engine.time); P.text.push(c); sel = { track: 'text', id: c.id }; commit(); textPanel(c);
  }
  function voice() {
    engine.pause(); closeSheet();
    recordVoice(engine, (rec, start) => {
      register([rec]);
      const c = audioClip(rec, start); c.voice = true; P.audio.push(c); commit(); engine.onEnd = () => updateTime();
      toast('Voiceover added');
    });
  }

  /* ---------- editing ---------- */
  function split() {
    const c = selected(); if (!c) return;
    const t = engine.time, tr = sel.track;
    let local;
    if (tr === 'main') { const e = layoutMain(P).find((x) => x.clip === c); local = t - e.start; }
    else local = t - c.start;
    const len = tr === 'text' ? c.duration : clipLen(c);
    if (local < .1 || local > len - .1) { toast('Move the playhead inside the selected clip to split it.'); return; }
    const b = JSON.parse(JSON.stringify(c)); b.id = uid();
    if (tr === 'text' || isStill(c)) { c.duration = local; b.duration = len - local; }
    else {
      const s = srcAt(c, local), u = (s - c.in) / (c.out - c.in);
      if (c.ramp) { const pts = c.ramp.pts; c.ramp = { ...c.ramp, pts: subRamp(pts, 0, u) }; b.ramp = { ...b.ramp, pts: subRamp(pts, u, 1) }; }
      c.out = s; b.in = s;
    }
    if (b.kf) for (const k of Object.keys(b.kf)) { b.kf[k] = b.kf[k].map((x) => ({ ...x, t: x.t - local })).filter((x) => x.t >= -0.001); if (!b.kf[k].length) delete b.kf[k]; }
    if (tr !== 'main') b.start = c.start + local; else b.transition = { type: 'none', dur: .5 };
    const arr = P[tr]; arr.splice(arr.indexOf(c) + 1, 0, b);
    sel = { track: tr, id: b.id };
    commit();
  }
  function duplicate() {
    const c = selected(); if (!c) return;
    const b = JSON.parse(JSON.stringify(c)); b.id = uid();
    const arr = P[sel.track];
    if (sel.track !== 'main') b.start = c.start + (sel.track === 'text' ? c.duration : clipLen(c));
    arr.splice(arr.indexOf(c) + 1, 0, b); sel = { track: sel.track, id: b.id }; commit();
  }
  function remove() {
    const c = selected(); if (!c) return;
    const arr = P[sel.track]; arr.splice(arr.indexOf(c), 1);
    if (sel.track === 'main' && P.main[0]) P.main[0].transition = { type: 'none', dur: .5 };
    sel = null; closeSheet(); engine.gc(); engine.seek(Math.min(engine.time, totalDuration(P))); commit();
  }
  function moveMain(d) {
    const c = selected(), i = P.main.indexOf(c), j = i + d;
    if (j < 0 || j >= P.main.length) return;
    [P.main[i], P.main[j]] = [P.main[j], P.main[i]];
    P.main[0].transition = { type: 'none', dur: .5 };
    const e = layoutMain(P).find((x) => x.clip === c); engine.seek(e.start + .01);
    commit();
  }
  // Photography inside the edit: hold the current frame as a still for two seconds.
  async function freeze() {
    const c = selected(); const e = layoutMain(P).find((x) => x.clip === c);
    const el = engine.els.get(c.id);
    if (!el || !el.videoWidth) { toast('Wait for the frame to load, then try again.'); return; }
    const cv = document.createElement('canvas'); cv.width = el.videoWidth; cv.height = el.videoHeight;
    cv.getContext('2d').drawImage(el, 0, 0);
    const blob = await new Promise((r) => cv.toBlob(r, 'image/jpeg', .95));
    const rec = await importFile(new File([blob], `Freeze ${fmt(engine.time)}.jpg`, { type: 'image/jpeg' }));
    register([rec]);
    const local = engine.time - e.start;
    const img = mainClip(rec); img.duration = 2; img.kenburns = false;
    for (const k of ['grade', 'fx', 'look', 'transform']) img[k] = JSON.parse(JSON.stringify(c[k]));
    const i = P.main.indexOf(c);
    if (local > .1 && local < clipLen(c) - .1) {
      const b = JSON.parse(JSON.stringify(c)); b.id = Math.random().toString(36).slice(2, 10);
      const s = srcAt(c, local); c.out = s; b.in = s; b.ramp = null; c.ramp = null; b.transition = { type: 'none', dur: .5 };
      P.main.splice(i + 1, 0, img, b);
    } else P.main.splice(local <= .1 ? i : i + 1, 0, img);
    sel = { track: 'main', id: img.id }; commit(); toast('Freeze frame added');
  }

  /* ---------- panels ---------- */
  function group(title) { return h(`<div class="grp"><h3>${esc(title)}</h3></div>`); }
  function btnRow(btns) { const r = h('<div class="row wrap"></div>'); btns.forEach(([label, fn, icon]) => { const b = h(`<button class="btn sm">${icon ? ic(icon) : ''} ${esc(label)}</button>`); b.onclick = fn; r.appendChild(b); }); return r; }
  const S = (o) => slider({ onCommit: commit, ...o });
  const pct = (v) => Math.round(v * 100) + '%';

  const GRADE_UI = [
    ['Light', [['exposure', 'Exposure', (v) => (v > 0 ? '+' : '') + (v * 2).toFixed(1) + ' EV'], ['contrast', 'Contrast'], ['highlights', 'Highlights'], ['shadows', 'Shadows'], ['whites', 'Whites'], ['blacks', 'Blacks']]],
    ['Colour', [['temp', 'Temperature'], ['tint', 'Tint'], ['saturation', 'Saturation'], ['vibrance', 'Vibrance'], ['fade', 'Fade']]],
  ];
  function adjustPanel(c) {
    const body = h('<div></div>'), sl = [];
    body.appendChild(btnRow([['Auto light', () => { autoLight(c); sl.forEach((s) => s.refresh()); commit(); }, 'sun'],
      ['Auto white balance', () => { autoWB(c); sl.forEach((s) => s.refresh()); commit(); }, 'flash'],
      ['Reset', () => { c.grade = { ...GRADE }; sl.forEach((s) => s.refresh()); live(); commit(); }],
      ['Copy to all clips', () => { for (const x of [...P.main, ...P.overlay]) if (x !== c) x.grade = { ...c.grade }; commit(); toast('Grade copied to every clip'); }]]));
    for (const [g, items] of GRADE_UI) {
      const gr = group(g);
      for (const [k, label, f] of items) {
        const s = S({ label, min: k === 'fade' ? 0 : -1, max: 1, get: () => c.grade[k] || 0, set: (v) => { c.grade[k] = v; live(); }, ...(f ? { fmt: f } : {}) });
        sl.push(s); gr.appendChild(s);
      }
      body.appendChild(gr);
    }
    sheet('Adjust · lighting and colour', body);
  }
  function gradeAllPanel() {
    if (!P.main.length) { toast('Add a clip first.'); return; }
    const body = h('<div><p class="muted small">Grade every clip on the video track at once. Each clip keeps its own adjustments on top.</p></div>');
    body.appendChild(chips(LOOKS, '', (id) => { for (const c of [...P.main, ...P.overlay]) c.look = { id, amount: 1 }; commit(); }));
    body.appendChild(btnRow([['Auto light every clip', async () => {
      const t0 = engine.time;
      for (const e of layoutMain(P)) { engine.seek(e.start + Math.min(.5, (e.end - e.start) / 2)); await settle(); autoLight(e.clip, true); }
      engine.seek(t0); commit(); toast('Exposure balanced across clips');
    }, 'sun']]));
    sheet('Grade all clips', body);
  }
  const settle = () => new Promise((r) => { engine._sync(); setTimeout(() => { engine.render(); r(); }, 350); });
  function frameStats(c) {
    const keep = { g: c.grade, l: c.look }; c.grade = { ...GRADE }; c.look = { id: 'none', amount: 1 };
    engine._sync(); engine.render();
    const d = engine.sample(64, 36).getImageData(0, 0, 64, 36).data;
    c.grade = keep.g; c.look = keep.l;
    let r = 0, g = 0, b = 0; const ls = [];
    for (let i = 0; i < d.length; i += 4) { r += d[i]; g += d[i + 1]; b += d[i + 2]; ls.push((d[i] * .2126 + d[i + 1] * .7152 + d[i + 2] * .0722) / 255); }
    const n = d.length / 4; ls.sort((a, z) => a - z);
    return { r: r / n / 255, g: g / n / 255, b: b / n / 255, mean: ls.reduce((a, z) => a + z, 0) / n, lo: ls[Math.floor(n * .02)], hi: ls[Math.floor(n * .98)] };
  }
  // Auto light: bring average brightness to mid grey and stretch contrast to use the full range.
  function autoLight(c, quiet) {
    const s = frameStats(c);
    const stops = Math.log2(.46 / Math.max(.02, s.mean));
    c.grade.exposure = Math.max(-1, Math.min(1, stops / 2));
    c.grade.contrast = Math.max(-.3, Math.min(.5, .8 / Math.max(.1, s.hi - s.lo) - 1));
    c.grade.shadows = s.lo > .08 ? -.1 : .12; c.grade.highlights = s.hi > .97 ? -.3 : 0;
    live(); if (!quiet) toast('Auto light applied');
  }
  // Auto white balance: grey-world estimate, solved for the shader's temperature and tint.
  function autoWB(c) {
    const s = frameStats(c);
    const temp = (s.b - s.r) / (.18 * (s.r + s.b) + 1e-4);
    c.grade.temp = Math.max(-1, Math.min(1, temp));
    const r2 = s.r * (1 + c.grade.temp * .18), b2 = s.b * (1 - c.grade.temp * .18);
    c.grade.tint = Math.max(-1, Math.min(1, (1 - ((r2 + b2) / 2) / Math.max(.01, s.g)) / .14));
    live(); toast('White balance corrected');
  }
  function looksPanel(c) {
    const body = h('<div></div>');
    const amt = S({ label: 'Strength', min: 0, max: 1, get: () => c.look.amount, set: (v) => { c.look.amount = v; live(); }, fmt: pct, def: 1 });
    body.appendChild(chips(LOOKS.map((l) => ({ ...l, html: `<i class="sw sw-${l.id}"></i>${esc(l.name)}` })), c.look.id, (id) => { c.look = { id, amount: c.look.amount || 1 }; amt.refresh(); commit(); }));
    body.appendChild(amt);
    sheet('Looks · colour grades', body);
  }
  const FX_PRESETS = [
    { id: 'clean', name: 'Clean', fx: {} }, { id: 'cine', name: 'Cinematic', fx: { vignette: .45, grain: .2, sharpen: .2 } },
    { id: 'vhs', name: 'VHS', fx: { rgbsplit: .5, glitch: .25, grain: .5, blur: .08 } }, { id: 'dream', name: 'Dream', fx: { blur: .18, vignette: .3 } },
    { id: 'glitch', name: 'Glitch', fx: { glitch: .8, rgbsplit: .7 } }, { id: 'crisp', name: 'Crisp', fx: { sharpen: .6 } },
  ];
  function fxPanel(c) {
    const body = h('<div></div>'), sl = [];
    body.appendChild(chips(FX_PRESETS, '', (id) => { c.fx = { ...FX, ...FX_PRESETS.find((p) => p.id === id).fx }; sl.forEach((s) => s.refresh()); live(); commit(); }));
    const gr = group('Effects');
    for (const [k, label] of [['blur', 'Blur'], ['sharpen', 'Sharpen'], ['vignette', 'Vignette'], ['grain', 'Film grain'], ['rgbsplit', 'RGB split'], ['glitch', 'Glitch']]) {
      const s = S({ label, min: 0, max: 1, get: () => c.fx[k] || 0, set: (v) => { c.fx[k] = v; live(); }, fmt: pct }); sl.push(s); gr.appendChild(s);
    }
    body.appendChild(gr);
    sheet('Effects · VFX', body);
  }
  function keyPanel(c) {
    const body = h('<div></div>'), k = c.key;
    const on = h(`<label class="toggle"><input type="checkbox" ${k.on ? 'checked' : ''}><span>Remove background colour (chroma key)</span></label>`);
    on.querySelector('input').onchange = (e) => { k.on = e.target.checked; live(); commit(); };
    body.appendChild(on);
    const col = h(`<div class="row"><input type="color" value="${k.color}" aria-label="Key colour"></div>`);
    col.querySelector('input').oninput = (e) => { k.color = e.target.value; live(); };
    col.querySelector('input').onchange = commit;
    const setKey = (hex) => { k.color = hex; k.on = true; col.querySelector('input').value = hex; on.querySelector('input').checked = true; live(); commit(); };
    col.appendChild(btnRow([['Green', () => setKey('#00ff00')], ['Blue', () => setKey('#0047ff')],
      ['Pick from frame', () => pickColor(c, setKey), 'key']]));
    body.appendChild(col);
    for (const [n, label] of [['similarity', 'Similarity'], ['smoothness', 'Edge softness'], ['spill', 'Spill removal']])
      body.appendChild(S({ label, min: 0, max: 1, get: () => k[n], set: (v) => { k[n] = v; live(); }, fmt: pct, def: { similarity: .32, smoothness: .1, spill: .5 }[n] }));
    body.appendChild(S({ label: 'Opacity', min: 0, max: 1, get: () => c.opacity, set: (v) => { c.opacity = v; live(); }, fmt: pct, def: 1 }));
    sheet('Green screen', body);
  }
  let picking = null;
  function pickColor(c, cb) {
    const was = c.key.on; c.key.on = false; live();
    toast('Tap the background colour in the preview');
    frameBox.classList.add('picking');
    picking = (x, y) => {
      const gl = engine.gl, px = new Uint8Array(4);
      engine.render();
      gl.readPixels(Math.floor(x * canvas.width), Math.floor((1 - y) * canvas.height), 1, 1, gl.RGBA, gl.UNSIGNED_BYTE, px);
      frameBox.classList.remove('picking'); picking = null; c.key.on = was;
      cb('#' + [px[0], px[1], px[2]].map((v) => v.toString(16).padStart(2, '0')).join(''));
    };
  }
  function transformPanel(c) {
    const T = c.transform, body = h('<div></div>'), sl = [];
    const r = () => sl.forEach((s) => s.refresh());
    body.appendChild(chips([{ id: 'contain', name: 'Fit' }, { id: 'cover', name: 'Fill' }], T.fit, (v) => { T.fit = v; live(); commit(); }));
    body.appendChild(btnRow([['Rotate 90°', () => { T.rotate = ((T.rotate || 0) + 90) % 360; r(); live(); commit(); }, 'rotate'],
      ['Flip', () => { T.flipH = !T.flipH; live(); commit(); }, 'flip'], ['Flip vertical', () => { T.flipV = !T.flipV; live(); commit(); }],
      ['Reset', () => { Object.assign(T, { scale: sel.track === 'overlay' ? .45 : 1, x: 0, y: 0, rotate: 0, flipH: false, flipV: false, crop: [0, 0, 0, 0] }); r(); live(); commit(); }]]));
    const g1 = group('Position');
    sl.push(S({ label: 'Scale', min: .1, max: 3, get: () => T.scale, set: (v) => { T.scale = v; live(); }, fmt: pct, def: 1 }),
      S({ label: 'Horizontal', min: -1, max: 1, get: () => T.x, set: (v) => { T.x = v; live(); } }),
      S({ label: 'Vertical', min: -1, max: 1, get: () => T.y, set: (v) => { T.y = v; live(); } }),
      S({ label: 'Rotation', min: -180, max: 180, step: 1, get: () => T.rotate, set: (v) => { T.rotate = v; live(); }, fmt: (v) => Math.round(v) + '°' }));
    sl.forEach((s) => g1.appendChild(s)); body.appendChild(g1);
    const g2 = group('Crop');
    ['Left', 'Top', 'Right', 'Bottom'].forEach((n, i) => { const s = S({ label: n, min: 0, max: .45, get: () => T.crop[i], set: (v) => { T.crop[i] = v; live(); }, fmt: pct }); sl.push(s); g2.appendChild(s); });
    body.appendChild(g2);
    if (c.kind === 'image') {
      const kb = h(`<label class="toggle"><input type="checkbox" ${c.kenburns ? 'checked' : ''}><span>Ken Burns: slow pan and zoom</span></label>`);
      kb.querySelector('input').onchange = (e) => { c.kenburns = e.target.checked; live(); commit(); };
      body.appendChild(kb);
    }
    if (sel.track === 'overlay') body.appendChild(S({ label: 'Opacity', min: 0, max: 1, get: () => c.opacity, set: (v) => { c.opacity = v; live(); }, fmt: pct, def: 1 }));
    body.appendChild(h('<p class="muted small">Tip: drag in the preview to move, pinch to resize.</p>'));
    sheet('Transform', body);
  }
  function volumePanel(c) {
    const body = h('<div></div>');
    body.appendChild(S({ label: 'Volume', min: 0, max: 2, get: () => c.volume, set: (v) => { c.volume = v; }, fmt: pct, def: 1 }));
    if (sel.track === 'audio') {
      body.appendChild(S({ label: 'Fade in', min: 0, max: 5, step: .1, get: () => c.fadeIn, set: (v) => { c.fadeIn = v; }, fmt: (v) => v.toFixed(1) + ' s' }));
      body.appendChild(S({ label: 'Fade out', min: 0, max: 5, step: .1, get: () => c.fadeOut, set: (v) => { c.fadeOut = v; }, fmt: (v) => v.toFixed(1) + ' s' }));
      if (!c.voice) {
        const d = h(`<label class="toggle"><input type="checkbox" ${c.duck ? 'checked' : ''}><span>Auto-duck: lower this music while a voiceover plays</span></label>`);
        d.querySelector('input').onchange = (e) => { c.duck = e.target.checked; commit(); };
        body.appendChild(d);
      }
    } else {
      const m = h(`<label class="toggle"><input type="checkbox" ${c.muted ? 'checked' : ''}><span>Mute this clip</span></label>`);
      m.querySelector('input').onchange = (e) => { c.muted = e.target.checked; commit(); };
      body.appendChild(m);
    }
    sheet('Volume', body);
  }
  function durationPanel(c) {
    const body = h('<div></div>');
    body.appendChild(S({ label: 'Duration', min: .5, max: 15, step: .1, get: () => c.duration, set: (v) => { c.duration = v; live(); }, fmt: (v) => v.toFixed(1) + ' s', def: 3 }));
    sheet('Photo duration', body);
  }
  function transitionPanel(c) {
    const i = P.main.indexOf(c);
    if (i <= 0) { toast('The first clip has no transition into it.'); return; }
    const body = h('<div></div>');
    body.appendChild(chips(TRANSITIONS, c.transition.type, (v) => { c.transition.type = v; commit(); preview(); }));
    body.appendChild(S({ label: 'Duration', min: .2, max: 2, step: .05, get: () => c.transition.dur, set: (v) => { c.transition.dur = v; live(); }, fmt: (v) => v.toFixed(2) + ' s', def: .5 }));
    body.appendChild(btnRow([['Preview', preview, 'play'], ['Apply to all cuts', () => { P.main.forEach((x, j) => { if (j) x.transition = { ...c.transition }; }); commit(); toast('Transition applied to every cut'); }]]));
    function preview() { const e = layoutMain(P).find((x) => x.clip === c); engine.seek(Math.max(0, e.start - .8)); engine.play(); updateTime(); }
    sheet(`Transition into clip ${i + 1}`, body);
  }
  const TEXT_PRESETS = [
    { id: 'title', name: 'Title', s: { size: 9, font: 'display', bg: 'none', anim: 'pop', y: .5, x: .5, align: 'center', color: '#ffffff' } },
    { id: 'lower', name: 'Lower third', s: { size: 4.5, font: 'sans', bg: 'box', bgColor: '#ff7a45', anim: 'lower', y: .8, x: .08, align: 'left', color: '#ffffff' } },
    { id: 'caption', name: 'Caption', s: { size: 4.2, font: 'sans', bg: 'pill', bgColor: '#000000', anim: 'fade', y: .86, x: .5, align: 'center', color: '#ffffff' } },
    { id: 'news', name: 'Breaking', s: { size: 5, font: 'sans', bg: 'box', bgColor: '#d7263d', anim: 'slide', y: .78, x: .5, align: 'center', color: '#ffffff' } },
    { id: 'type', name: 'Typewriter', s: { size: 5, font: 'mono', bg: 'none', anim: 'type', y: .5, x: .5, align: 'center', color: '#ffc857' } },
  ];
  function textPanel(c) {
    const body = h('<div></div>');
    const ta = h(`<textarea rows="2" aria-label="Text" maxlength="300">${esc(c.text)}</textarea>`);
    ta.oninput = () => { c.text = ta.value || ' '; live(); }; ta.onchange = commit;
    body.appendChild(ta);
    const sz = S({ label: 'Size', min: 2, max: 20, step: .1, get: () => c.size, set: (v) => { c.size = v; live(); }, fmt: (v) => v.toFixed(1), def: 8 });
    body.appendChild(chips(TEXT_PRESETS, '', (id) => { Object.assign(c, TEXT_PRESETS.find((p) => p.id === id).s); sz.refresh(); commit(); }));
    const g1 = group('Font'); g1.appendChild(chips(FONTS, c.font, (v) => { c.font = v; commit(); })); g1.appendChild(sz); body.appendChild(g1);
    const g2 = group('Colour');
    const sw = h('<div class="row wrap swatches"></div>');
    for (const col of ['#ffffff', '#000000', '#ff7a45', '#ffc857', '#7cf2a6', '#56b4ff', '#d7263d', '#c77dff']) {
      const b = h(`<button class="swatch" style="background:${col}" aria-label="Colour ${col}"></button>`); b.onclick = () => { c.color = col; commit(); }; sw.appendChild(b);
    }
    const ci = h(`<input type="color" value="${c.color}" aria-label="Custom colour">`); ci.oninput = () => { c.color = ci.value; live(); }; ci.onchange = commit; sw.appendChild(ci);
    g2.appendChild(sw);
    const tg = h('<div class="row wrap"></div>');
    for (const [k, label] of [['shadow', 'Shadow'], ['outline', 'Outline']]) {
      const t = h(`<label class="toggle"><input type="checkbox" ${c[k] ? 'checked' : ''}><span>${label}</span></label>`); t.querySelector('input').onchange = (e) => { c[k] = e.target.checked; commit(); }; tg.appendChild(t);
    }
    g2.appendChild(tg); body.appendChild(g2);
    const g3 = group('Background');
    g3.appendChild(chips([{ id: 'none', name: 'None' }, { id: 'box', name: 'Box' }, { id: 'pill', name: 'Pill' }], c.bg, (v) => { c.bg = v; commit(); }));
    const bi = h(`<input type="color" value="${c.bgColor}" aria-label="Background colour">`); bi.oninput = () => { c.bgColor = bi.value; live(); }; bi.onchange = commit; g3.appendChild(bi);
    body.appendChild(g3);
    const g4 = group('Align and animate');
    g4.appendChild(chips([{ id: 'left', name: 'Left' }, { id: 'center', name: 'Centre' }, { id: 'right', name: 'Right' }], c.align, (v) => { c.align = v; commit(); }));
    g4.appendChild(chips(TEXT_ANIMS.map((a) => ({ id: a, name: { none: 'None', fade: 'Fade', pop: 'Pop', slide: 'Slide up', type: 'Typewriter', lower: 'Wipe in' }[a] })), c.anim, (v) => { c.anim = v; commit(); engine.seek(c.start); engine.play(); }));
    body.appendChild(g4);
    body.appendChild(h('<p class="muted small">Drag the text in the preview to place it.</p>'));
    sheet('Text', body);
  }
  function canvasPanel() {
    const body = h('<div></div>');
    const g1 = group('Format');
    g1.appendChild(chips(Object.keys(ASPECTS).map((a) => ({ id: a, name: { '16:9': '16:9 YouTube', '9:16': '9:16 Reels, Shorts', '1:1': '1:1 Square', '4:5': '4:5 Feed', '21:9': '21:9 Cinema' }[a] })), P.aspect, (v) => { P.aspect = v; commit(); }));
    body.appendChild(g1);
    const g2 = group('Background');
    g2.appendChild(chips([{ id: 'blur', name: 'Blurred clip' }, { id: 'color', name: 'Colour' }, { id: 'white', name: 'White' }], P.background, (v) => { P.background = v; commit(); }));
    const ci = h(`<input type="color" value="${P.bgColor}" aria-label="Background colour">`); ci.oninput = () => { P.bgColor = ci.value; P.background = 'color'; live(); }; ci.onchange = commit; g2.appendChild(ci);
    body.appendChild(g2);
    const g3 = group('Frame rate');
    g3.appendChild(chips([24, 25, 30, 60].map((f) => ({ id: f, name: f + ' fps' })), P.fps, (v) => { P.fps = v; commit(); }));
    body.appendChild(g3);
    sheet('Canvas', body);
  }


  /* ---------- keyframe animation ---------- */
  function animatePanel(c) {
    const kind = c.kind === 'text' ? 'text' : c.kind === 'region' ? 'region' : 'layer';
    const range = { scale: [.05, 4, .01], x: kind === 'layer' ? [-1, 1, .005] : [0, 1, .005], y: kind === 'layer' ? [-1, 1, .005] : [0, 1, .005], rotate: [-360, 360, 1], opacity: [0, 1, .01], size: [1, 25, .1], w: [.02, 1.2, .005], h: [.02, 1.2, .005] };
    const fmtP = { rotate: (v) => Math.round(v) + '°', opacity: (v) => Math.round(v * 100) + '%', scale: (v) => Math.round(v * 100) + '%', size: (v) => v.toFixed(1) };
    const body = h(`<div><p class="muted small">Move the playhead, set a value, and tap ◆ to add a keyframe. With two or more keyframes the value animates between them. Dragging in the preview also sets keyframes.</p><div class="kf-time"></div></div>`);
    const rows = [];
    for (const [prop, label] of KF_PROPS[kind]) {
      const [mn, mx, st] = range[prop];
      const row = h(`<div class="kf-row"><button class="kf-btn" aria-label="Keyframe ${esc(label)}">◆</button></div>`);
      const sl = slider({ label, min: mn, max: mx, step: st, get: () => anim(c, prop, localOf(c)), set: (v) => { setAnim(c, prop, v); live(); refresh(); }, fmt: fmtP[prop] || ((v) => v.toFixed(2)), def: baseVal(c, prop), onCommit: commit });
      row.prepend(sl);
      const btn = row.querySelector('.kf-btn');
      btn.onclick = () => {
        const t = Math.max(0, Math.min(lenOf(c), localOf(c)));
        if (keyAt(c, prop, t)) delKey(c, prop, t); else setKey(c, prop, t, anim(c, prop, t));
        commit(); refresh();
      };
      rows.push({ prop, sl, btn }); body.appendChild(row);
    }
    const nav = btnRow([['Previous keyframe', () => jump(-1), 'left'], ['Next keyframe', () => jump(1), 'right'], ['Clear all', () => { c.kf = {}; commit(); refresh(); }]]);
    body.appendChild(nav);
    const easeRow = h('<div class="grp"><h3>Easing from this keyframe</h3></div>');
    const easeChips = chips([{ id: 'smooth', name: 'Smooth' }, { id: 'linear', name: 'Linear' }, { id: 'hold', name: 'Hold' }], 'smooth', (v) => {
      const t = localOf(c); for (const k of Object.values(c.kf || {}).flat()) if (Math.abs(k.t - t) < .02) k.e = v; commit();
    });
    easeRow.appendChild(easeChips); body.appendChild(easeRow);
    body.appendChild(h('<div class="grp"><h3>Quick motion</h3></div>'));
    const presets = kind === 'region' ? [] : [['Zoom in', { scale: [1, 1.35], size: [1, 1.35] }], ['Zoom out', { scale: [1.35, 1], size: [1.35, 1] }], ['Slide in', { x: kind === 'layer' ? [-1, 0] : [-.3, .5] }], ['Fade in and out', { opacity: [[0, 0], [.15, 1], [.85, 1], [1, 0]] }], ['Spin', { rotate: [0, 360] }]];
    body.lastElementChild.appendChild(btnRow(presets.map(([n, spec]) => [n, () => {
      const L = lenOf(c);
      for (const [prop, v] of Object.entries(spec)) {
        if (!KF_PROPS[kind].some((x) => x[0] === prop)) continue;
        const base0 = baseVal(c, prop);
        const pts = Array.isArray(v[0]) ? v : [[0, v[0]], [1, v[1]]];
        c.kf[prop] = pts.map(([u, k]) => ({ t: u * L, v: prop === 'opacity' || prop === 'rotate' || prop === 'x' ? k : base0 * k, e: 'smooth' }));
      }
      commit(); refresh();
    }])));
    function jump(d) {
      const t = localOf(c), ks = keyTimes(c);
      const k = d > 0 ? ks.find((x) => x > t + .02) : [...ks].reverse().find((x) => x < t - .02);
      if (k == null) return;
      const start = sel.track === 'main' ? layoutMain(P).find((x) => x.clip === c).start : c.start;
      engine.seek(start + k); updateTime(); scrollToTime(); refresh();
    }
    function refresh() {
      const t = localOf(c);
      body.querySelector('.kf-time').textContent = `Playhead: ${fmt(Math.max(0, t), P.fps)} into the clip`;
      for (const r of rows) { r.sl.refresh(); r.btn.classList.toggle('on', !!keyAt(c, r.prop, t)); r.btn.classList.toggle('has', !!(c.kf && c.kf[r.prop])); }
      drawTimeline();
    }
    panelRefresh = refresh;
    refresh();
    sheet('Animate · keyframes', body, { onClose: () => { panelRefresh = null; } });
  }
  let panelRefresh = null;

  /* ---------- masks ---------- */
  function maskPanel(c) {
    c.mask = c.mask || newMask();
    const M = c.mask, body = h('<div></div>'), sl = [];
    const r = () => sl.forEach((x) => x.refresh());
    body.appendChild(chips([{ id: 'none', name: 'None' }, { id: 'rect', name: 'Rectangle' }, { id: 'round', name: 'Rounded' }, { id: 'circle', name: 'Circle' }], M.shape, (v) => { M.shape = v; live(); commit(); }));
    body.appendChild(h('<div class="grp"><h3>Split screen</h3></div>'));
    body.lastElementChild.appendChild(btnRow([['Left half', () => Object.assign(M, { shape: 'rect', x: .25, y: .5, w: .5, h: 1.02 })], ['Right half', () => Object.assign(M, { shape: 'rect', x: .75, y: .5, w: .5, h: 1.02 })],
      ['Top half', () => Object.assign(M, { shape: 'rect', x: .5, y: .25, w: 1.02, h: .5 })], ['Bottom half', () => Object.assign(M, { shape: 'rect', x: .5, y: .75, w: 1.02, h: .5 })]].map(([n, f]) => [n, () => { f(); M.feather = .01; r(); live(); commit(); }])));
    for (const [k, label, mn, mx] of [['x', 'Centre across', 0, 1], ['y', 'Centre down', 0, 1], ['w', 'Width', .05, 1.2], ['h', 'Height', .05, 1.2], ['feather', 'Soft edge', 0, .5], ['round', 'Corner rounding', 0, 1]]) {
      const x = S({ label, min: mn, max: mx, get: () => M[k], set: (v) => { M[k] = v; live(); }, fmt: (v) => Math.round(v * 100) + '%', def: newMask()[k] }); sl.push(x); body.appendChild(x);
    }
    const inv = h(`<label class="toggle"><input type="checkbox" ${M.invert ? 'checked' : ''}><span>Invert: show outside the shape</span></label>`);
    inv.querySelector('input').onchange = (e) => { M.invert = e.target.checked; live(); commit(); };
    body.appendChild(inv);
    sheet('Mask', body);
  }

  /* ---------- pro colour ---------- */
  function colourPanel(c) {
    c.color = c.color || newColor();
    const C = c.color, body = h('<div></div>');
    const tabs = chips([{ id: 'curves', name: 'Curves' }, { id: 'wheels', name: 'Wheels' }, { id: 'hsl', name: 'HSL' }, { id: 'lut', name: 'LUT' }], 'curves', show);
    const pane = h('<div class="pane"></div>');
    body.append(tabs, pane);
    function show(tab) {
      pane.innerHTML = '';
      if (tab === 'curves') {
        let ch = 'm';
        const cols = { m: '#ffffff', r: '#ff5a5a', g: '#5aff7a', b: '#5a8cff' };
        const get = () => (C.curves || newCurves())[ch];
        const set = (pts) => { if (!C.curves) C.curves = newCurves(); C.curves[ch] = pts; live(); };
        let ge = graphEditor({ get, set, onCommit: commit, colour: cols[ch] });
        pane.appendChild(chips([{ id: 'm', name: 'RGB' }, { id: 'r', name: 'Red' }, { id: 'g', name: 'Green' }, { id: 'b', name: 'Blue' }], ch, (v) => { ch = v; const n = graphEditor({ get, set, onCommit: commit, colour: cols[ch] }); ge.replaceWith(n); ge = n; }));
        pane.appendChild(ge);
        pane.appendChild(btnRow([['S-curve (contrast)', () => { C.curves = newCurves(); C.curves.m = [[0, 0], [.25, .19], [.75, .82], [1, 1]]; ge.refresh(); live(); commit(); }],
          ['Matte blacks', () => { C.curves = newCurves(); C.curves.m = [[0, .08], [.5, .5], [1, .96]]; ge.refresh(); live(); commit(); }],
          ['Reset', () => { C.curves = null; ge.refresh(); live(); commit(); }]]));
        pane.appendChild(h('<p class="muted small">Tap the graph to add a point, drag to shape it, drag a point off the graph to remove it.</p>'));
      } else if (tab === 'wheels') {
        const get = (k) => () => (C.wheels || newWheels())[k];
        const set = (k) => (w) => { if (!C.wheels) C.wheels = newWheels(); C.wheels[k] = w; live(); };
        const row = h('<div class="wheels"></div>');
        for (const [k, n] of [['lift', 'Shadows'], ['gamma', 'Midtones'], ['gain', 'Highlights']]) row.appendChild(colorWheel(n, get(k), set(k), commit));
        pane.appendChild(row);
        pane.appendChild(btnRow([['Reset wheels', () => { C.wheels = null; show('wheels'); live(); commit(); }]]));
        pane.appendChild(h('<p class="muted small">Drag a dot towards a colour to tint that range; the slider brightens or darkens it. Double-tap a wheel to reset it.</p>'));
      } else if (tab === 'hsl') {
        let band = 0;
        const sls = [];
        pane.appendChild(chips(HSL_BANDS.map(([n, col], i) => ({ id: i, html: `<i class="sw" style="background:${col}"></i>${n}` })), 0, (i) => { band = i; sls.forEach((x) => x.refresh()); }));
        ['Hue', 'Saturation', 'Luminance'].forEach((n, j) => {
          const x = S({ label: n, min: -1, max: 1, get: () => (C.hsl ? C.hsl[band][j] : 0), set: (v) => { if (!C.hsl) C.hsl = newHsl(); C.hsl[band][j] = v; live(); } });
          sls.push(x); pane.appendChild(x);
        });
        pane.appendChild(btnRow([['Richer skies', () => { C.hsl = newHsl(); C.hsl[5] = [0, .35, -.2]; C.hsl[4] = [.2, .2, -.1]; sls.forEach((x) => x.refresh()); live(); commit(); }],
          ['Natural skin', () => { C.hsl = newHsl(); C.hsl[1] = [-.1, -.15, .12]; C.hsl[0] = [.1, -.1, 0]; sls.forEach((x) => x.refresh()); live(); commit(); }],
          ['Reset', () => { C.hsl = null; sls.forEach((x) => x.refresh()); live(); commit(); }]]));
      } else {
        const luts = [...media.values()].filter((m) => m.kind === 'lut');
        const opts = [{ id: '', name: 'None' }, ...luts.map((m) => ({ id: m.id, name: m.name.replace(/\.cube$/i, '') }))];
        pane.appendChild(chips(opts, C.lut.id, (v) => { C.lut.id = v; live(); commit(); }));
        pane.appendChild(S({ label: 'Strength', min: 0, max: 1, get: () => C.lut.amount, set: (v) => { C.lut.amount = v; live(); }, fmt: (v) => Math.round(v * 100) + '%', def: 1 }));
        pane.appendChild(btnRow([['Import .cube LUT', importLut, 'plus'], ...BUILTIN_LUTS.filter(([k]) => !luts.some((m) => m.builtin === k)).map(([k, n]) => [`Add ${n}`, () => addLut(builtinLut(k), n, k)])]));
        pane.appendChild(h('<p class="muted small">LUTs from Premiere, Resolve, camera makers or LUT packs work if they are 3D .cube files.</p>'));
        async function importLut() {
          const [f] = await pickFiles('.cube,text/plain', false); if (!f) return;
          try { addLut(parseCube(await f.text()), f.name); } catch (e) { toast(e.message, 'error'); }
        }
        async function addLut(lut, name, builtin) {
          const rec = { id: uid(), kind: 'lut', name, lut, builtin: builtin || '', blob: new Blob([JSON.stringify(lut)], { type: 'application/json' }), createdAt: Date.now(), thumbs: [] };
          await db.put('media', rec); register([rec]);
          C.lut = { id: rec.id, amount: 1 }; live(); commit(); show('lut');
        }
      }
    }
    show('curves');
    sheet('Colour · curves, wheels, HSL, LUT', body);
  }

  /* ---------- speed and ramps, reverse ---------- */
  function speedPanel(c) {
    const body = h('<div></div>');
    const s = S({ label: 'Speed', min: .25, max: 4, step: .05, get: () => c.speed, set: (v) => { c.speed = v; live(); }, fmt: (v) => v.toFixed(2) + '×', def: 1 });
    body.appendChild(chips([.25, .5, .75, 1, 1.5, 2, 3, 4].map((v) => ({ id: v, name: v + '×' })), c.speed, (v) => { c.speed = v; s.refresh(); live(); commit(); }));
    body.appendChild(s);
    const g = h('<div class="grp"><h3>Speed ramp</h3></div>');
    let ge = null;
    g.appendChild(chips(RAMPS, c.ramp ? c.ramp.id : 'none', (id) => {
      const R = RAMPS.find((r) => r.id === id);
      c.ramp = R.pts ? { id, pts: R.pts.map((p) => [...p]) } : null;
      live(); commit(); drawGraph();
    }));
    const holder = h('<div></div>'); g.appendChild(holder);
    function drawGraph() {
      holder.innerHTML = '';
      if (!c.ramp) return;
      ge = graphEditor({ get: () => c.ramp.pts, set: (pts) => { c.ramp.pts = pts; c.ramp.id = 'custom'; live(); }, onCommit: commit, colour: '#ffc857', yMin: .1, yMax: 6, log: true, refLine: 1, label: (v) => v.toFixed(2) + '×' });
      holder.appendChild(ge);
      holder.appendChild(h('<p class="muted small">Left to right is the clip; up is faster. Tap to add a point, drag a point off the graph to remove it. Footage shot at 60 fps gives the smoothest slow motion.</p>'));
    }
    drawGraph();
    body.appendChild(g);
    sheet('Speed', body);
  }
  async function reverse(c) {
    const rec = media.get(c.mediaId); if (!rec) return;
    if (!window.VideoEncoder) { toast('Reversing needs a newer Android System WebView. Update it from the Play Store.', 'error'); return; }
    engine.pause();
    const ov = h('<div class="exporting"><div class="exp-card"><h2>Reversing clip…</h2><div class="bar"><i></i></div><p class="pct">0%</p><button class="btn">Cancel</button></div></div>');
    document.body.appendChild(ov);
    let stop = false; ov.querySelector('button').onclick = () => { stop = true; };
    try {
      const res = await reverseVideo(rec, { inT: c.in, outT: c.out, fps: P.fps || 30, cancelled: () => stop, onProgress: (k) => { ov.querySelector('i').style.width = k * 100 + '%'; ov.querySelector('.pct').textContent = Math.round(k * 100) + '%'; } });
      if (!res) { ov.remove(); toast('Cancelled'); return; }
      const r2 = await importFile(new File([res.blob], `${rec.name.replace(/\.\w+$/, '')} reversed.${res.ext}`, { type: res.blob.type }), { kind: 'video' });
      register([r2]);
      const wasReversed = rec.reversedOf;
      r2.reversedOf = wasReversed ? null : rec.id; await db.put('media', r2);
      c.mediaId = r2.id; c.in = 0; c.out = r2.duration; c.ramp = null;
      engine.gc(); engine._drop(c.id); commit(); toast('Clip reversed');
    } catch (e) { toast('Could not reverse the clip: ' + e.message, 'error'); }
    ov.remove();
  }

  /* ---------- audio effects and beats ---------- */
  function afxPanel(c) {
    const body = h('<div></div>');
    body.appendChild(chips(AFX.map(([id, name]) => ({ id, name })), c.afx || 'none', (v) => { c.afx = v; commit(); if (!engine.playing) { const st = sel.track === 'main' ? layoutMain(P).find((x) => x.clip === c).start : c.start; engine.seek(Math.max(st, engine.time)); engine.play(); updateTime(); } }));
    body.appendChild(h('<p class="muted small"><b>Clean up</b> removes rumble, hum and hiss and evens out levels. <b>Voice boost</b> makes speech clearer and louder. Effects play live and are included in the export.</p>'));
    sheet('Audio effects', body);
  }
  function beatsPanel(c) {
    const m = media.get(c.mediaId); const body = h('<div></div>');
    const info = h('<p class="muted"></p>'); body.appendChild(info);
    const show = () => { info.textContent = m.beats ? `${m.beats.bpm} BPM · ${m.beats.beats.length} beats found. Beats show as ticks on the clip, and clip edges snap to them.` : 'Find the beats in this music to cut your video in time with it.'; };
    show();
    body.appendChild(btnRow([['Find beats', async () => {
      info.textContent = 'Listening for the beat…';
      try { m.beats = await detectBeats(m.blob); await db.put('media', m); show(); drawTimeline(); } catch (e) { info.textContent = 'Could not read this audio file.'; }
    }, 'beat']]));
    const g = h('<div class="grp"><h3>Cut the video to the beat</h3></div>');
    g.appendChild(btnRow([1, 2, 4].map((n) => [`Every ${n} beat${n > 1 ? 's' : ''}`, () => beatSync(c, n)])));
    g.appendChild(h('<p class="muted small">Trims each clip on the video track so cuts land on the beat, starting from the first clip.</p>'));
    body.appendChild(g);
    sheet('Beats', body);
  }
  function beatSync(a, n) {
    const m = media.get(a.mediaId);
    if (!m.beats) { toast('Find the beats first.'); return; }
    const cuts = m.beats.beats.filter((b) => b >= a.in && b <= a.out).map((b) => a.start + (b - a.in) / (a.speed || 1));
    if (cuts.length < 2) { toast('Not enough beats in this clip.'); return; }
    let changed = 0;
    for (let i = 0; i < P.main.length; i++) {
      const c = P.main[i], L = layoutMain(P), e = L[i];
      const next = cuts.filter((t) => t > e.start + .2);
      const end = next[Math.min(next.length - 1, n - 1)]; if (end == null) break;
      const len = end - e.start + (P.main[i + 1] && P.main[i + 1].transition.type !== 'none' ? Math.min(P.main[i + 1].transition.dur, .3) : 0);
      if (isStill(c)) c.duration = len;
      else { const m2 = media.get(c.mediaId); c.out = Math.min(m2.duration, c.in + len * (c.speed || 1)); c.ramp = null; }
      changed++;
    }
    commit(); toast(`${changed} clip${changed === 1 ? '' : 's'} cut to the beat`);
  }

  /* ---------- captions ---------- */
  function captionsPanel() {
    const body = h('<div></div>');
    let model = localStorage.getItem('takeone.asr') || ASR_MODELS[0][0], lang = localStorage.getItem('takeone.lang') || 'auto', style = 'classic';
    const sel1 = h(`<label class="field"><span>Speech model</span><select>${ASR_MODELS.map(([id, n]) => `<option value="${id}"${id === model ? ' selected' : ''}>${n}</option>`).join('')}</select></label>`);
    sel1.querySelector('select').onchange = (e) => { model = e.target.value; localStorage.setItem('takeone.asr', model); };
    const sel2 = h(`<label class="field"><span>Language spoken</span><select>${ASR_LANGS.map(([id, n]) => `<option value="${id}"${id === lang ? ' selected' : ''}>${n}</option>`).join('')}</select></label>`);
    sel2.querySelector('select').onchange = (e) => { lang = e.target.value; localStorage.setItem('takeone.lang', lang); };
    body.append(sel1, sel2, h('<h3 class="field-label">Style</h3>'), chips(CAPTION_STYLES, style, (v) => { style = v; restyle(v); }));
    const status = h('<div class="cap-status" hidden><div class="bar"><i></i></div><p class="muted small"></p></div>');
    const go = h(`<button class="btn primary">${ic('cc')} Generate captions</button>`);
    go.onclick = async () => {
      go.disabled = true; status.hidden = false;
      try {
        const lines = await transcribe(P, media, { model, language: lang }, (msg, k) => { status.querySelector('p').textContent = msg; status.querySelector('i').style.width = k == null ? '100%' : Math.round(k * 100) + '%'; status.classList.toggle('busy-bar', k == null); });
        P.text = P.text.filter((t) => !t.caption).concat(captionClips(lines, style));
        commit(); toast(`${lines.length} captions added. Tap one to edit its text.`);
        status.hidden = true;
      } catch (e) { status.querySelector('p').textContent = e.message; status.querySelector('i').style.width = '0'; }
      go.disabled = false;
    };
    body.append(go, status);
    body.appendChild(h('<p class="muted small">Speech recognition runs on this phone. The model downloads once and is then cached, and your video is never uploaded. Music is left out so it does not confuse the captions.</p>'));
    const g = h('<div class="grp"><h3>Subtitle files</h3></div>');
    g.appendChild(btnRow([['Import .srt', importSrt, 'plus'], ['Export .srt', exportSrt, 'export'], ['Remove captions', () => { P.text = P.text.filter((t) => !t.caption); commit(); }]]));
    body.appendChild(g);
    function restyle(v) { const st = CAPTION_STYLES.find((x) => x.id === v).s; let n = 0; for (const t of P.text) if (t.caption) { Object.assign(t, st); n++; } if (n) commit(); }
    sheet('Captions', body);
  }
  async function importSrt() {
    const [f] = await pickFiles('.srt,text/plain,application/x-subrip', false); if (!f) return;
    try { const lines = parseSRT(await f.text()); P.text = P.text.filter((t) => !t.caption).concat(captionClips(lines, 'classic')); commit(); toast(`${lines.length} subtitles imported`); }
    catch (e) { toast(e.message, 'error'); }
  }
  async function exportSrt() {
    const caps = P.text.filter((t) => t.caption); const list = caps.length ? caps : P.text;
    if (!list.length) { toast('There are no captions or titles to export.'); return; }
    await saveBlob(new Blob([toSRT(list)], { type: 'application/x-subrip' }), `${P.name.replace(/[^\w\- ]+/g, '') || 'TakeOne'}.srt`);
  }

  /* ---------- stickers, shapes and region effects ---------- */
  function elementsPanel() {
    const body = h('<div></div>');
    const g1 = h('<div class="grp"><h3>Stickers</h3><div class="emoji-grid"></div></div>');
    for (const e of EMOJI) { const b = h(`<button class="emoji" aria-label="Sticker ${e}">${e}</button>`); b.onclick = () => addEl(shapeClip(engine.time, 'emoji', { emoji: e })); g1.lastElementChild.appendChild(b); }
    g1.appendChild(btnRow([['Your own image or PNG sticker', () => addMedia('overlay'), 'plus']]));
    const g2 = h('<div class="grp"><h3>Shapes</h3></div>');
    g2.appendChild(btnRow(SHAPES.map(([id, n]) => [n, () => addEl(shapeClip(engine.time, id))])));
    const g3 = h('<div class="grp"><h3>Blur, censor and highlight part of the frame</h3></div>');
    g3.appendChild(btnRow(REGION_FX.map(([id, n]) => [n, () => addEl(regionClip(engine.time, id))])));
    g3.appendChild(h('<p class="muted small">Drag the area in the preview to place it; use Animate to make it follow something that moves.</p>'));
    body.append(g1, g2, g3);
    sheet('Elements', body);
  }
  function addEl(c) { P.overlay.push(c); sel = { track: 'overlay', id: c.id }; closeSheet(); commit(); if (c.kind === 'region') regionPanel(c); else shapePanel(c); }
  function shapePanel(c) {
    const S2 = c.shape, body = h('<div></div>');
    if (S2.type === 'emoji') {
      const g = h('<div class="emoji-grid"></div>');
      for (const e of EMOJI) { const b = h(`<button class="emoji${e === S2.emoji ? ' on' : ''}">${e}</button>`); b.onclick = () => { S2.emoji = e; commit(); g.querySelectorAll('.emoji').forEach((x) => x.classList.toggle('on', x === b)); }; g.appendChild(b); }
      body.appendChild(g);
    } else {
      body.appendChild(chips(SHAPES.map(([id, name]) => ({ id, name })), S2.type, (v) => { S2.type = v; commit(); }));
      for (const [k, label] of [['fill', 'Fill'], ['stroke', 'Outline']]) {
        const row = h(`<label class="field inline"><span>${label}</span><input type="color" value="${S2[k].slice(0, 7)}"><label class="toggle"><input type="checkbox" ${/^#.{6}00$/.test(S2[k]) ? '' : 'checked'}><span>On</span></label></label>`);
        const [col, on] = row.querySelectorAll('input');
        const apply = () => { S2[k] = col.value + (on.checked ? '' : '00'); live(); };
        col.oninput = apply; col.onchange = commit; on.onchange = () => { apply(); commit(); };
        body.appendChild(row);
      }
      body.appendChild(S({ label: 'Outline width', min: 0, max: .2, get: () => S2.strokeW, set: (v) => { S2.strokeW = v; live(); }, fmt: (v) => Math.round(v * 100) }));
      body.appendChild(S({ label: 'Width to height', min: .05, max: 2.5, get: () => S2.aspect, set: (v) => { S2.aspect = v; live(); }, fmt: (v) => v.toFixed(2), def: 1 }));
    }
    body.appendChild(S({ label: 'Opacity', min: 0, max: 1, get: () => c.opacity, set: (v) => { c.opacity = v; live(); }, fmt: (v) => Math.round(v * 100) + '%', def: 1 }));
    body.appendChild(h('<h3 class="field-label">Entrance</h3>'));
    body.appendChild(chips([{ id: 'none', name: 'None' }, { id: 'pop', name: 'Pop' }, { id: 'fade', name: 'Fade' }, { id: 'slide', name: 'Slide up' }], c.anim || 'pop', (v) => { c.anim = v; commit(); }));
    body.appendChild(h('<p class="muted small">Drag in the preview to move, pinch to resize. Use Animate for motion.</p>'));
    sheet(S2.type === 'emoji' ? 'Sticker' : 'Shape', body);
  }
  function regionPanel(c) {
    const R = c.region, body = h('<div></div>');
    body.appendChild(chips(REGION_FX.map(([id, name]) => ({ id, name })), R.effect, (v) => { R.effect = v; live(); commit(); }));
    body.appendChild(chips([{ id: 'ellipse', name: 'Oval' }, { id: 'rect', name: 'Rectangle' }], R.shape, (v) => { R.shape = v; live(); commit(); }));
    for (const [k, label, mn, mx] of [['amount', 'Strength', 0, 1], ['w', 'Width', .02, 1.2], ['h', 'Height', .02, 1.2], ['feather', 'Soft edge', 0, .6]]) {
      body.appendChild(S({ label, min: mn, max: mx, get: () => (k === 'w' || k === 'h' ? anim(c, k, localOf(c)) : R[k]), set: (v) => { if (k === 'w' || k === 'h') setAnim(c, k, v); else R[k] = v; live(); }, fmt: (v) => Math.round(v * 100) + '%' }));
    }
    body.appendChild(h('<p class="muted small">Drag the area in the preview. To follow a moving face or number plate, open Animate and add keyframes as you step through.</p>'));
    sheet('Area effect', body);
  }

  /* ---------- preview gestures ---------- */
  const pp = new Map(); let g0 = null, tapStart = null;
  function visualTarget() {
    const c = selected(); if (!c) return null;
    if (sel.track === 'text') return { c, kind: 'text', props: ['x', 'y', 'size'] };
    if (c.kind === 'region') return { c, kind: 'region', props: ['x', 'y', 'w', 'h'] };
    if (sel.track === 'main' || sel.track === 'overlay') return { c, kind: 'layer', props: ['x', 'y', 'scale'] };
    return null;
  }
  const snapshotVals = (v) => Object.fromEntries(v.props.map((p) => [p, anim(v.c, p, localOf(v.c))]));
  frameBox.addEventListener('pointerdown', (e) => {
    frameBox.setPointerCapture(e.pointerId);
    const r = frameBox.getBoundingClientRect();
    pp.set(e.pointerId, [(e.clientX - r.left) / r.width, (e.clientY - r.top) / r.height]);
    if (pp.size === 1) tapStart = { x: e.clientX, y: e.clientY, t: Date.now() };
    const v = visualTarget(); if (!v) return;
    const [a, b] = [...pp.values()];
    g0 = { pts: [...pp.values()].map((p) => [...p]), vals: snapshotVals(v), dist: b ? Math.hypot(a[0] - b[0], a[1] - b[1]) : 0 };
  });
  frameBox.addEventListener('pointermove', (e) => {
    if (!pp.has(e.pointerId)) return;
    const r = frameBox.getBoundingClientRect();
    pp.set(e.pointerId, [(e.clientX - r.left) / r.width, (e.clientY - r.top) / r.height]);
    const v = visualTarget(); if (!v || !g0) return;
    const cur = [...pp.values()], c = v.c, V = g0.vals;
    if (cur.length === 1 && g0.pts.length === 1) {
      const dx = cur[0][0] - g0.pts[0][0], dy = cur[0][1] - g0.pts[0][1];
      if (Math.hypot(dx * r.width, dy * r.height) < 4 && !g0.moving) return;
      g0.moving = true;
      if (v.kind === 'layer') { setAnim(c, 'x', V.x + dx); setAnim(c, 'y', V.y + dy); }
      else { setAnim(c, 'x', clamp01(V.x + dx)); setAnim(c, 'y', clamp01(V.y + dy)); }
      engine.invalidate(); if (panelRefresh) panelRefresh();
    } else if (cur.length === 2 && g0.dist) {
      const k = Math.hypot(cur[0][0] - cur[1][0], cur[0][1] - cur[1][1]) / g0.dist;
      if (v.kind === 'text') setAnim(c, 'size', Math.max(1, Math.min(25, V.size * k)));
      else if (v.kind === 'region') { setAnim(c, 'w', Math.max(.02, Math.min(1.2, V.w * k))); setAnim(c, 'h', Math.max(.02, Math.min(1.2, V.h * k))); }
      else setAnim(c, 'scale', Math.max(.05, Math.min(4, V.scale * k)));
      g0.moving = true;
      engine.invalidate(); if (panelRefresh) panelRefresh();
    }
  });
  const pup = (e) => {
    if (!pp.has(e.pointerId)) return;
    const p = pp.get(e.pointerId); pp.delete(e.pointerId);
    if (picking) { picking(p[0], p[1]); tapStart = null; return; }
    if (tapStart && Math.hypot(e.clientX - tapStart.x, e.clientY - tapStart.y) < 8 && Date.now() - tapStart.t < 350 && !pp.size) togglePlay();
    else if (g0 && g0.moving) commit();
    tapStart = null;
    if (!pp.size) g0 = null; else { const v = visualTarget(); if (v) g0 = { pts: [...pp.values()].map((x) => [...x]), vals: snapshotVals(v), dist: 0 }; }
  };
  frameBox.addEventListener('pointerup', pup); frameBox.addEventListener('pointercancel', pup);

  /* ---------- transport and top bar ---------- */
  function togglePlay() { if (engine.playing) engine.pause(); else { if (!totalDuration(P)) return; engine.play(); } updateTime(); }
  function step(d) { engine.pause(); engine.seek(engine.time + d / (P.fps || 30)); updateTime(); scrollToTime(); }
  async function snapshot() {
    engine.pause();
    const prev = [canvas.width, canvas.height];
    engine.setSize(...outputSize(P, 1920)); engine._sync(); await new Promise((r) => setTimeout(r, 120)); engine.render();
    const blob = await new Promise((r) => canvas.toBlob(r, 'image/png'));
    engine.setSize(...prev); engine.render();
    try { await saveBlob(blob, `${P.name.replace(/[^\w\- ]+/g, '') || 'TakeOne'} still ${fmt(engine.time).replace(':', '-')}.png`); if (!isNative()) toast('Still saved'); }
    catch (e) { toast('Could not save the still.', 'error'); }
  }
  el.querySelector('.ed-top').addEventListener('click', onAction);
  el.querySelector('.transport').addEventListener('click', onAction);
  el.querySelector('.tl-zoom').addEventListener('click', onAction);
  async function onAction(e) {
    const b = e.target.closest('[data-a]'); if (!b) return;
    const a = b.dataset.a;
    if (a === 'home') goHome();
    else if (a === 'rename') { const n = await prompt('Project name', P.name); if (n) { P.name = n; commit(); } }
    else if (a === 'undo' && hpos > 0) restore(hist[--hpos]);
    else if (a === 'redo' && hpos < hist.length - 1) restore(hist[++hpos]);
    else if (a === 'export') { closeSheet(); exportDialog(engine, P, () => { sizeCanvas(); drawTimeline(); }); }
    else if (a === 'play') togglePlay();
    else if (a === 'prev') step(-1);
    else if (a === 'next') step(1);
    else if (a === 'zin') zoomTo(pps * 1.4);
    else if (a === 'zout') zoomTo(pps / 1.4);
    else if (a === 'snap') snapshot();
    else if (a === 'mark') {
      const near = P.markers.findIndex((m) => Math.abs(m.t - engine.time) < 6 / pps);
      if (near >= 0) { P.markers.splice(near, 1); toast('Marker removed'); } else { P.markers.push({ t: engine.time }); P.markers.sort((x, y) => x.t - y.t); toast('Marker added. Clip edges snap to it.'); }
      commit();
    }
    else if (a === 'more') moreMenu();
    else if (a === 'zebra') { engine.zebra = !engine.zebra; b.classList.toggle('on', engine.zebra); engine.invalidate(); }
    else if (a === 'grid') { flags.grid = !flags.grid; b.classList.toggle('on', flags.grid); q('.guides').hidden = q('.safe').hidden = !flags.grid; }
    else if (a === 'scope') {
      // off -> histogram -> waveform -> off
      if (!flags.scope) { flags.scope = true; flags.scopeMode = 'histo'; } else if (flags.scopeMode === 'histo') flags.scopeMode = 'wave'; else flags.scope = false;
      b.classList.toggle('on', flags.scope); b.title = flags.scope ? (flags.scopeMode === 'histo' ? 'Histogram (tap for waveform)' : 'Waveform (tap to hide)') : 'Histogram and waveform';
      q('.scope').hidden = !flags.scope; engine.invalidate();
    }
  }
  function moreMenu() {
    const m = modal(`<h2>${esc(P.name)}</h2><div class="menu">
      <button data-k="backup">${ic('export')} Back up project (.takeone file)</button>
      <button data-k="srt-out">${ic('cc')} Export subtitles (.srt)</button>
      <button data-k="srt-in">${ic('plus')} Import subtitles (.srt)</button>
      <button data-k="clear-markers">${ic('flag')} Remove all markers</button></div>
      <p class="muted small">A backup holds the edit and every clip in one file. Restore it from the project list on any phone or browser.</p>`);
    m.addEventListener('click', async (e) => {
      const b = e.target.closest('[data-k]'); if (!b) return; m.remove();
      const k = b.dataset.k;
      if (k === 'backup') {
        const busy = h('<div class="busy"><span class="spin"></span><b>Packing the backup…</b></div>'); document.body.appendChild(busy);
        try { await save(); const blob = await backupProject(JSON.parse(JSON.stringify(P))); busy.remove(); await saveBlob(blob, `${P.name.replace(/[^\w\- ]+/g, '') || 'TakeOne'}.takeone`); }
        catch (err) { busy.remove(); toast('Backup failed: ' + err.message, 'error'); }
      } else if (k === 'srt-out') exportSrt();
      else if (k === 'srt-in') importSrt();
      else if (k === 'clear-markers') { P.markers = []; commit(); }
    });
  }
  function onKey(e) {
    if (e.target.closest('input,textarea,select')) return;
    const k = e.key.toLowerCase();
    if (k === ' ') { e.preventDefault(); togglePlay(); }
    else if (k === 'arrowleft') step(e.shiftKey ? -(P.fps || 30) : -1);
    else if (k === 'arrowright') step(e.shiftKey ? (P.fps || 30) : 1);
    else if ((e.ctrlKey || e.metaKey) && k === 'z') { e.preventDefault(); if (e.shiftKey) { if (hpos < hist.length - 1) restore(hist[++hpos]); } else if (hpos > 0) restore(hist[--hpos]); }
    else if ((e.ctrlKey || e.metaKey) && k === 'y') { e.preventDefault(); if (hpos < hist.length - 1) restore(hist[++hpos]); }
    else if (k === 's' && sel) split();
    else if (k === 'm') q('[data-a=mark]').click();
    else if ((k === 'delete' || k === 'backspace') && sel) remove();
    else if (k === 'escape') { sel = null; closeSheet(); drawTimeline(); drawTools(); }
  }
  document.addEventListener('keydown', onKey);
  const onBack = (e) => { if (document.querySelector('.sheet')) { closeSheet(); e.preventDefault(); return true; } return false; };
  async function leave() {
    document.removeEventListener('keydown', onKey); ro.disconnect();
    engine.pause(); engine.project = null; clearTimeout(saveT); await save();
    for (const id of [...engine.els.keys()]) engine._drop(id);
    for (const m of engine.media.values()) URL.revokeObjectURL(m.url);
    if (engine.ac) engine.ac.close();
    engine.destroy();
  }
  sizeCanvas(); changed();
  return { leave, onBack };
}
const clamp01 = (v) => Math.max(0, Math.min(1, v));
