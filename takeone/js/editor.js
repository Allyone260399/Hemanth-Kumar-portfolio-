// The editor: preview, transport, multi-track timeline and the tool panels.
import { db } from './db.js';
import { Engine } from './engine.js';
import { importFile, pickFiles } from './media.js';
import { openCamera, recordVoice } from './camera.js';
import { exportDialog, creditsBox } from './export.js';
import { drawScopes } from './scopes.js';
import { h, ic, esc, toast, sheet, closeSheet, slider, chips, prompt, saveBlob, isNative, modal, tiles, segmented, menu } from './ui.js';
import { subRamp, layoutMain, totalDuration, clipLen, outputSize, fmt, mainClip, overlayClip, textClip, audioClip,
  LOOKS, TRANSITIONS, FONTS, TEXT_ANIMS, ASPECTS, GRADE, FX, RAMPS, KF_PROPS, anim, setKey, keyAt, delKey, keyTimes, setBase, baseVal,
  SHAPES, EMOJI, shapeClip, REGION_FX, regionClip, AFX, newMask, newColor, normalize, isStill, srcAt,
  TEXT_STYLES, TEXT_ANIM_NAMES, AI_FX, BG_MODES, SEG_MODELS, newBgRemove, newDenoise, moveKeys } from './model.js';
import { paintText } from './textfx.js';
import { openLibrary } from './library.js';
import { pickTransitions } from './ai/picker.js';
import { DN_MODELS } from './ai/denoise.js';
import { loadSegmenter, segmenterReady, clearMattes, cutoutPNG } from './ai/segment.js';
import { HSL_BANDS, newCurves, newHsl, newWheels, parseCube, builtinLut, BUILTIN_LUTS, graphEditor, colorWheel } from './color.js';
import { reverseVideo } from './encode.js';
import { transcribe, captionClips, CAPTION_STYLES, ASR_MODELS, ASR_LANGS, toSRT, parseSRT } from './captions.js';
import { detectBeats } from './beats.js';
import { backupProject } from './backup.js';
import { uid } from './db.js';

const ROW = { main: 54, overlay: 36, text: 32, audio: 36 };
const LANE_GAP = 3;

export async function openEditor(root, project, goHome, opts = {}) {
  root.innerHTML = '';
  const el = h(`<div class="editor">
    <header class="ed-top">
      <button class="ib" data-a="home" aria-label="Back to projects">${ic('back')}</button>
      <button class="ed-name" data-a="rename" title="Rename"></button>
      <button class="ib" data-a="undo" aria-label="Undo">${ic('undo')}</button>
      <button class="ib" data-a="redo" aria-label="Redo">${ic('redo')}</button>
      <button class="ib" data-a="help" aria-label="Help">${ic('help')}</button>
      <button class="ib" data-a="more" aria-label="More options">${ic('more')}</button>
      <button class="q-chip" data-a="quality" aria-label="Export resolution"><span></span>${ic('chevron')}</button>
      <button class="export-btn" data-a="export">Export</button>
    </header>
    <div class="stage"><div class="frame"><canvas class="view"></canvas><div class="guides" hidden></div><div class="safe" hidden></div><canvas class="scope" width="200" height="90" hidden></canvas><div class="ai-status" hidden></div><div class="empty-hint" hidden><p>Tap <b>Media</b> or <b>Camera</b> to start your edit, or go back and start from a template</p></div></div></div>
    <div class="transport">
      <span class="tc"><b class="now">00:00</b><span> / <span class="dur">00:00</span></span></span>
      <div class="tp-mid">
        <button class="ib" data-a="prev" aria-label="Previous frame">${ic('left', 20)}</button>
        <button class="play" data-a="play" aria-label="Play">${ic('play')}</button>
        <button class="ib" data-a="next" aria-label="Next frame">${ic('right', 20)}</button>
      </div>
      <div class="tp-right">
        <button class="ib" data-a="view" aria-label="View: scopes, guides, markers">${ic('view')}</button>
        <button class="ib" data-a="full" aria-label="Full screen preview">${ic('fullscreen')}</button>
      </div>
    </div>
    <div class="tl">
      <div class="tl-body"><div class="tl-heads"></div><div class="tl-scroll"><div class="tl-inner"></div></div></div>
      <div class="playhead"><b class="ph-t">0:00.0</b></div>
      <div class="tl-zoom"><button data-a="zout" aria-label="Zoom out">−</button><button data-a="zin" aria-label="Zoom in">+</button></div>
    </div>
    <div class="clip-label"></div>
    <nav class="tools" aria-label="Tools">
      <button class="tools-back" hidden aria-label="Back to main tools">${ic('tools-back')}</button>
      <div class="tools-scroll"></div>
      <button class="tool pinned" data-more aria-label="All tools">${ic('tools')}<span>More</span></button>
    </nav>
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
    q('.q-chip span').textContent = ({ 1280: '720p', 1920: '1080p', 2560: '2K', 3840: '4K' })[P.exportRes] || '1080p';
    q('.empty-hint').hidden = totalDuration(P) > 0;
    clearTimeout(saveT); saveT = setTimeout(save, 500);
  }
  async function save() {
    P.updatedAt = Date.now();
    const first = P.main[0] && media.get(P.main[0].mediaId);
    const shot = (P.thumb || '').startsWith('data:image/jpeg') && totalDuration(P) > 0 ? P.thumb : '';
    P.thumb = shot || (first && first.thumbs[0]) || '';
    // A sharper card picture: the current frame of the edit, with its effects and titles.
    if (totalDuration(P) > 0 && canvas.width) try {
      engine.render();
      const k = 360 / Math.max(canvas.width, canvas.height), t = document.createElement('canvas');
      t.width = Math.round(canvas.width * k); t.height = Math.round(canvas.height * k);
      t.getContext('2d').drawImage(canvas, 0, 0, t.width, t.height);
      P.thumb = t.toDataURL('image/jpeg', .74);
    } catch (e) { /* keep the clip thumbnail */ }
    try { await db.put('projects', JSON.parse(JSON.stringify(P))); } catch (e) { toast('Could not save the project: storage may be full.', 'error'); }
  }
  const live = () => { engine.invalidate(); drawTimeline(); updateTime(); };

  const find = (track, id) => P[track] && P[track].find((c) => c.id === id);
  const selected = () => (sel ? find(sel.track, sel.id) : null);

  /* ---------- time ---------- */
  const mmss = (t) => { t = Math.max(0, t || 0); const m = Math.floor(t / 60), s = Math.floor(t % 60); return `${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}`; };
  function updateTime() {
    q('.now').textContent = mmss(engine.time);
    q('.dur').textContent = mmss(totalDuration(P));
    const t = engine.time; q('.ph-t').textContent = `${Math.floor(t / 60)}:${(t % 60).toFixed(1).padStart(4, '0')}`;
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
  const HEAD = { main: 'V1', overlay: 'V2', text: 'T1', audio: 'A1' };
  const trk = (t) => P.tracks[t] || (P.tracks[t] = {});
  function drawTimeline() {
    const vw = scroller.clientWidth, dur = totalDuration(P);
    const pad = vw / 2;
    inner.style.width = (dur * pps + vw) + 'px';
    inner.innerHTML = '';
    const heads = q('.tl-heads');
    heads.innerHTML = `<button class="trk-add-chip" data-a="addtrack" aria-label="Add a track">+ Track</button>`;
    // ruler
    const ruler = h('<div class="ruler"></div>');
    const stepS = pickStep(pps);
    for (let t = 0; t <= dur + stepS; t += stepS) {
      const whole = Math.abs(t - Math.round(t)) < 1e-6;
      ruler.appendChild(h(`<span class="${whole ? '' : 'half'}" style="left:${pad + t * pps}px">${whole ? fmt(t) : ''}</span>`));
    }
    for (const m of P.markers) ruler.appendChild(h(`<i class="marker" style="left:${pad + m.t * pps}px" title="Marker ${fmt(m.t)}"></i>`));
    inner.appendChild(ruler);
    let top = 24;
    for (const track of ['main', 'overlay', 'text', 'audio']) {
      const lanes = track === 'main' ? { lane: new Map(), n: 1 } : lanesFor(track);
      const rowH = lanes.n * ROW[track] + (lanes.n - 1) * LANE_GAP + 10;
      const T = trk(track);
      const row = h(`<div class="trk trk-${track}${T.hidden || T.muted ? ' dim' : ''}${T.locked ? ' locked' : ''}" style="top:${top}px;height:${rowH}px"></div>`);
      inner.appendChild(row);
      const b1 = track === 'audio' ? ['muted', T.muted ? 'mute' : 'volume', T.muted ? 'Unmute A1' : 'Mute A1', T.muted] : ['hidden', 'eye', T.hidden ? `Show ${HEAD[track]}` : `Hide ${HEAD[track]}`, T.hidden];
      heads.appendChild(h(`<div class="th" style="top:${top}px;height:${rowH}px"><b>${HEAD[track]}</b>
        <button class="th-btn${b1[3] ? ' off' : ''}" data-tk="${track}:${b1[0]}" aria-label="${b1[2]}" aria-pressed="${!!b1[3]}">${ic(b1[1], 16)}</button>
        <button class="th-btn${T.locked ? ' on' : ''}" data-tk="${track}:locked" aria-label="${T.locked ? 'Unlock' : 'Lock'} ${HEAD[track]}" aria-pressed="${!!T.locked}">${ic('lock')}</button></div>`));
      const inset = 5;
      if (track === 'main') {
        const L = layoutMain(P);
        L.forEach((e) => { const ce = clipEl('main', e.clip, e.start, e.end - e.start, pad); ce.style.top = inset + 'px'; ce.style.height = ROW.main + 'px'; row.appendChild(ce); });
        const si = sel && sel.track === 'main' ? L.findIndex((e) => e.clip.id === sel.id) : -1;
        L.forEach((e, i) => {
          if (i === 0 || i === si || i === si + 1) return; // keep the selected clip's trim handles free
          const t = e.clip.transition, x = pad + (e.start + e.tin / 2) * pps;
          const b = h(`<button class="tr-btn${t.type !== 'none' ? ' on' : ''}" style="left:${x}px;top:${inset + ROW.main / 2}px" aria-label="Transition into clip ${i + 1}: ${t.type}">${t.type === 'none' ? '+' : '⧓'}</button>`);
          b.onclick = (ev) => { ev.stopPropagation(); if (T.locked) { lockedToast('main'); return; } select('main', e.clip.id); transitionPanel(e.clip); };
          row.appendChild(b);
        });
        if (!L.length) row.appendChild(h(`<button class="trk-add" style="left:${pad}px" data-add="main">${ic('plus18')} Add video or photos</button>`));
        else row.appendChild(h(`<button class="trk-plus" style="left:${pad + dur * pps + 8}px;top:${inset + ROW.main / 2}px" data-add="main" aria-label="Add video or photos at the end">${ic('plus18')}</button>`));
      } else {
        for (const c of P[track]) {
          const ce = clipEl(track, c, c.start, track === 'text' ? c.duration : clipLen(c), pad);
          const ln = lanes.lane.get(c.id) || 0;
          ce.style.top = inset + ln * (ROW[track] + LANE_GAP) + 'px'; ce.style.height = ROW[track] + 'px';
          row.appendChild(ce);
        }
      }
      top += rowH;
    }
    inner.style.height = top + 'px'; heads.style.height = top + 'px';
    drawLabel();
    scrollToTime();
  }
  function lockedToast(track) { toast(`${HEAD[track]} is locked. Tap its lock to edit it.`); }
  q('.tl-heads').addEventListener('click', (e) => {
    const b = e.target.closest('[data-tk]'); if (!b) return;
    const [track, k] = b.dataset.tk.split(':'), T = trk(track);
    T[k] = !T[k];
    if (k === 'locked' && T.locked && sel && sel.track === track) { sel = null; closeSheet(); drawTools(); }
    toast(k === 'locked' ? `${HEAD[track]} ${T.locked ? 'locked' : 'unlocked'}` : k === 'hidden' ? `${HEAD[track]} ${T.hidden ? 'hidden' : 'shown'}` : `${HEAD[track]} ${T.muted ? 'muted' : 'unmuted'}`);
    commit();
  });
  // Label under the timeline: what is selected and how long it is.
  function drawLabel() {
    const lb = q('.clip-label'), c = selected();
    // The bar is always there, so selecting a clip never moves the timeline under the finger.
    lb.classList.toggle('idle', !c);
    if (!c) { lb.innerHTML = `<b>${esc(P.aspect)}</b> · ${fmt(totalDuration(P))}${P.main.length ? ` · ${P.main.length} clip${P.main.length === 1 ? '' : 's'} · tap a clip to edit it` : ''}`; return; }
    const m = c.mediaId ? media.get(c.mediaId) : null, tr = sel.track;
    const len = tr === 'text' ? c.duration : clipLen(c);
    let kind = 'Clip', extra = `${len.toFixed(1)} s`;
    if (c.kind === 'shape') kind = c.shape.type === 'emoji' ? 'Sticker' : 'Shape';
    else if (c.kind === 'region') kind = 'Area effect';
    else if (tr === 'main') kind = c.kind === 'image' ? 'Photo' : 'Video clip';
    else if (tr === 'overlay') { kind = 'Overlay'; extra = m ? m.name : extra; }
    else if (tr === 'text') kind = c.caption ? 'Caption' : 'Text';
    else if (tr === 'audio') { kind = c.voice ? 'Voiceover' : 'Audio'; extra = (m ? m.name + ' · ' : '') + extra; }
    lb.innerHTML = `<b>${esc(kind)}</b> · ${esc(extra)}`;
    lb.hidden = false;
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
      if (trk(track).locked) { lockedToast(track); return; }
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
    if (ev.touches.length !== 1 || (ev.target.closest && ev.target.closest('.hdl')) || trk(track).locked) return;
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
    const snapDt = (edge, dt) => { if (flags.snap === false) return dt; let best = dt, bd = 10 / pps; for (const sv of snaps) { const d = Math.abs(edge + dt - sv); if (d < bd) { bd = d; best = sv - edge; } } return best; };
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
    // The timeline is redrawn when a tap selects a clip, so the click that follows can land on the
    // background: look at what is really under the finger before clearing the selection.
    const under = document.elementsFromPoint(e.clientX, e.clientY);
    if (under.some((n) => n.closest && n.closest('.clip, .tr-btn, .hdl, .trk-plus'))) return;
    if (sel) { sel = null; closeSheet(); drawTimeline(); drawTools(); }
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
  let toolList = [];
  function tool(icon, label, fn, opts = {}) {
    const b = h(`<button class="tool${opts.danger ? ' danger' : ''}${opts.ai ? ' ai' : ''}" ${opts.disabled ? 'disabled' : ''}>${ic(icon)}<span>${esc(label)}</span>${opts.ai ? '<em>AI</em>' : ''}</button>`);
    b.onclick = fn; toolList.push({ icon, label, fn, opts }); return b;
  }
  function drawTools() {
    const bar = q('.tools-scroll'); bar.innerHTML = ''; toolList = [];
    const c = selected();
    q('.tools-back').hidden = !c;
    const add = (...b) => b.forEach((x) => bar.appendChild(x));
    if (!c) {
      add(tool('media', 'Media', () => addMedia('main')), tool('video', 'Camera', shoot), tool('text', 'Text', addText),
        tool('cc', 'Captions', captionsPanel), tool('music', 'Audio', () => library('music')), tool('mic', 'Voiceover', voice),
        tool('tr-ai', 'AI magic', aiHub, { ai: true }), tool('wave', 'Sound FX', () => library('sfx')),
        tool('layers', 'Overlay', () => addMedia('overlay')), tool('shapes', 'Elements', elementsPanel),
        tool('canvas', 'Canvas', canvasPanel), tool('sun', 'Grade all', () => gradeAllPanel()));
      drawLabel(); return;
    }
    const t = sel.track;
    if (c.kind === 'region') {
      add(tool('edit', 'Edit', () => regionPanel(c)), tool('anim', 'Animate', () => animatePanel(c)));
    } else if (c.kind === 'shape') {
      add(tool('edit', 'Edit', () => shapePanel(c)), tool('anim', 'Animate', () => animatePanel(c)), tool('crop', 'Transform', () => transformPanel(c)), tool('mask', 'Mask', () => maskPanel(c)));
    } else if (t === 'main' || t === 'overlay') {
      add(tool('split', 'Split', split), tool('sun', 'Adjust', () => adjustPanel(c)), tool('wheel', 'Colour', () => colourPanel(c)), tool('looks', 'Looks', () => looksPanel(c)), tool('fx', 'Effects', () => fxPanel(c)),
        tool('mask', 'Remove BG', () => bgPanel(c), { ai: true }), tool('tr-ai', 'AI effects', () => aiFxPanel(c), { ai: true }));
      if (t === 'overlay') add(tool('key', 'Green screen', () => keyPanel(c)));
      add(tool('mask', 'Mask', () => maskPanel(c)), tool('anim', 'Animate', () => animatePanel(c)), tool('crop', 'Transform', () => transformPanel(c)));
      if (c.kind === 'video') add(tool('speed', 'Speed', () => speedPanel(c)), tool('reverse', 'Reverse', () => reverse(c)), tool('volume', 'Volume', () => volumePanel(c)), tool('wave', 'Noise & FX', () => afxPanel(c)));
      else add(tool('dur', 'Duration', () => durationPanel(c)), tool('kenburns', 'Ken Burns', () => { c.kenburns = !c.kenburns; commit(); toast(c.kenburns ? 'Ken Burns on: slow pan and zoom' : 'Ken Burns off'); }));
      if (t === 'main') {
        const i = P.main.indexOf(c);
        add(tool('transition', 'Transition', () => transitionPanel(c), { disabled: i === 0 }));
        if (c.kind === 'video') add(tool('freeze', 'Freeze frame', freeze));
        add(tool('left', 'Move left', () => moveMain(-1), { disabled: i === 0 }), tool('right', 'Move right', () => moveMain(1), { disabled: i === P.main.length - 1 }));
      }
    } else if (t === 'text') {
      add(tool('edit', 'Edit', () => textPanel(c)), tool('text', 'Styles', () => textPanel(c, 'style')), tool('anim', 'Animate', () => animatePanel(c)), tool('split', 'Split', split));
    } else if (t === 'audio') {
      add(tool('split', 'Split', split), tool('volume', 'Volume', () => volumePanel(c)), tool('wave', 'Noise & FX', () => afxPanel(c)), tool('beat', 'Beats', () => beatsPanel(c)));
    }
    if (t !== 'main' || c.kind !== 'region') add(tool('copy', 'Duplicate', duplicate));
    add(tool('trash', 'Delete', remove, { danger: true }));
    drawLabel();
  }
  q('.tools-back').onclick = () => { sel = null; closeSheet(); drawTimeline(); drawTools(); };
  // "More": every tool for what is selected, in a grid.
  q('[data-more]').onclick = () => {
    const body = h('<div class="tool-grid"></div>');
    for (const t of toolList) {
      const b = h(`<button class="tool${t.opts.danger ? ' danger' : ''}${t.opts.ai ? ' ai' : ''}" ${t.opts.disabled ? 'disabled' : ''}>${ic(t.icon)}<span>${esc(t.label)}</span>${t.opts.ai ? '<em>AI</em>' : ''}</button>`);
      b.onclick = () => { closeSheet(); t.fn(); };
      body.appendChild(b);
    }
    sheet(selected() ? 'Clip tools' : 'All tools', body);
  };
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
  function btnRow(btns) { const r = h('<div class="sm-btns"></div>'); btns.forEach(([label, fn, icon]) => { const b = h(`<button class="sm-btn">${icon ? ic(icon, 18) : ''}<span>${esc(label)}</span></button>`); b.onclick = fn; r.appendChild(b); }); return r; }
  const S = (o) => slider({ onCommit: commit, ...o });
  const pct = (v) => Math.round(v * 100) + '%';
  const toggle = (label, on, fn) => { const t = h(`<label class="toggle"><input type="checkbox" ${on ? 'checked' : ''}><span>${esc(label)}</span></label>`); t.querySelector('input').onchange = (e) => fn(e.target.checked); return t; };
  const note = (html) => h(`<p class="note">${ic('info')}<span>${html}</span></p>`);
  // Hold-to-compare: while held, the listed parts of the clip are swapped for neutral values.
  function cmpKeys(c, neutral) {
    let saved = null;
    return {
      down() { saved = {}; for (const [k, v] of Object.entries(neutral)) { saved[k] = c[k]; c[k] = JSON.parse(JSON.stringify(v)); } engine.invalidate(); },
      up() { if (!saved) return; Object.assign(c, saved); saved = null; engine.invalidate(); },
    };
  }
  const visual = () => [...P.main, ...P.overlay].filter((x) => x.kind !== 'shape' && x.kind !== 'region');

  const GRADE_UI = [
    ['Light', [['exposure', 'Exposure', (v) => (v > 0 ? '+' : '') + (v * 2).toFixed(1) + ' EV'], ['contrast', 'Contrast'], ['highlights', 'Highlights'], ['shadows', 'Shadows'], ['whites', 'Whites'], ['blacks', 'Blacks']]],
    ['Colour', [['temp', 'Temperature'], ['tint', 'Tint'], ['saturation', 'Saturation'], ['vibrance', 'Vibrance'], ['fade', 'Fade']]],
  ];
  function adjustPanel(c) {
    const body = h('<div></div>'), sl = [];
    body.appendChild(btnRow([['Auto light', () => { autoLight(c); sl.forEach((s) => s.refresh()); commit(); }, 'sun18'],
      ['Auto white balance', () => { autoWB(c); sl.forEach((s) => s.refresh()); commit(); }, 'flash']]));
    for (const [g, items] of GRADE_UI) {
      const gr = group(g);
      for (const [k, label, f] of items) {
        const s = S({ label, min: k === 'fade' ? 0 : -1, max: 1, get: () => c.grade[k] || 0, set: (v) => { c.grade[k] = v; live(); }, ...(f ? { fmt: f } : {}) });
        sl.push(s); gr.appendChild(s);
      }
      body.appendChild(gr);
    }
    sheet('Adjust', body, {
      onReset: () => { c.grade = { ...GRADE }; sl.forEach((s) => s.refresh()); live(); commit(); },
      compare: cmpKeys(c, { grade: GRADE }),
      footer: { label: 'Apply to all clips', onClick: () => { for (const x of visual()) if (x !== c) x.grade = { ...c.grade }; commit(); toast('Adjustments copied to every clip'); } },
    });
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
    const t = tiles(LOOKS.map((l) => ({ id: l.id, name: l.name, html: `<i class="sw sw-${l.id}"></i>` })), c.look.id, (id) => { c.look = { id, amount: c.look.amount || 1 }; amt.refresh(); commit(); }, { cls: 'looks' });
    body.append(t, amt);
    sheet('Looks', body, {
      onReset: () => { c.look = { id: 'none', amount: 1 }; t.set('none'); amt.refresh(); commit(); },
      compare: cmpKeys(c, { look: { id: 'none', amount: 1 } }),
      footer: { label: 'Apply to all clips', onClick: () => { for (const x of visual()) x.look = { ...c.look }; commit(); toast('Look applied to every clip'); } },
    });
  }
  const FX_PRESETS = [
    { id: 'clean', name: 'Clean', icon: 'fx-none', fx: {} }, { id: 'cine', name: 'Cinematic', icon: 'video', fx: { vignette: .45, grain: .2, sharpen: .2 } },
    { id: 'vhs', name: 'VHS', icon: 'media', fx: { rgbsplit: .5, glitch: .25, grain: .5, blur: .08 } }, { id: 'dream', name: 'Dream', icon: 'sun', fx: { blur: .18, vignette: .3 } },
    { id: 'glitch', name: 'Glitch', icon: 'fx', fx: { glitch: .8, rgbsplit: .7 } }, { id: 'crisp', name: 'Crisp', icon: 'flash', fx: { sharpen: .6 } },
  ];
  function fxPanel(c) {
    const body = h('<div></div>'), sl = [];
    body.appendChild(tiles(FX_PRESETS, '', (id) => { c.fx = { ...FX, ...FX_PRESETS.find((p) => p.id === id).fx }; sl.forEach((s) => s.refresh()); live(); commit(); }));
    const gr = group('Effects');
    for (const [k, label] of [['blur', 'Blur'], ['sharpen', 'Sharpen'], ['vignette', 'Vignette'], ['grain', 'Film grain'], ['rgbsplit', 'RGB split'], ['glitch', 'Glitch']]) {
      const s = S({ label, min: 0, max: 1, get: () => c.fx[k] || 0, set: (v) => { c.fx[k] = v; live(); }, fmt: pct }); sl.push(s); gr.appendChild(s);
    }
    body.appendChild(gr);
    body.appendChild(btnRow([['More AI effects', () => aiFxPanel(c), 'tr-ai']]));
    sheet('Effects', body, { onReset: () => { c.fx = { ...FX }; sl.forEach((s) => s.refresh()); live(); commit(); }, compare: cmpKeys(c, { fx: FX }) });
  }

  /* ---------- AI: effects and background remover ---------- */
  // Shows "AI is finding the person…" on the preview until the model is ready.
  function aiStatus(model) {
    const box = q('.ai-status');
    if (segmenterReady(model)) { box.hidden = true; return Promise.resolve(); }
    box.hidden = false; box.innerHTML = `<span class="spin sm"></span> Loading the AI model…`;
    return loadSegmenter(model).then(() => { box.hidden = true; engine.invalidate(); }, (e) => { box.innerHTML = `${ic('info', 16)} AI model could not load: ${esc(e.message || e)}`; setTimeout(() => { box.hidden = true; }, 6000); });
  }
  function aiFxPanel(c) {
    c.ai = c.ai || { id: 'none', amount: 1, color: '#20d5ec' };
    const body = h('<div></div>');
    const amt = S({ label: 'Strength', min: 0, max: 1, get: () => c.ai.amount, set: (v) => { c.ai.amount = v; live(); }, fmt: pct, def: 1 });
    const colRow = swatchRow(['#20d5ec', '#ff2bd6', '#ffe14d', '#7cf2a6', '#ff4d5e', '#ffffff'], () => c.ai.color, (v) => { c.ai.color = v; live(); });
    const t = tiles(AI_FX.map((f) => ({ ...f, badge: f.mask ? 'AI' : '' })), c.ai.id, (id) => {
      c.ai.id = id; if (!c.ai.amount) c.ai.amount = 1; amt.refresh(); commit();
      const f = AI_FX.find((x) => x.id === id);
      colRow.hidden = !['glow', 'clone'].includes(id);
      if (f && f.mask) aiStatus((c.bgRemove && c.bgRemove.model) || 'person');
      if (!engine.playing && c.kind === 'video') { engine.play(); updateTime(); }
    }, { cls: 'ai-tiles' });
    colRow.hidden = !['glow', 'clone'].includes(c.ai.id);
    body.append(t, amt, colRow, note('Effects marked AI find the person or subject in every frame, on this phone. They play live and are included in the export.'));
    sheet('AI effects', body, {
      onReset: () => { c.ai = { id: 'none', amount: 1, color: '#20d5ec' }; t.set('none'); amt.refresh(); commit(); },
      compare: cmpKeys(c, { ai: { id: 'none', amount: 1 } }),
      footer: { label: 'Apply to all clips', onClick: () => { for (const x of visual()) x.ai = { ...c.ai }; commit(); toast('AI effect applied to every clip'); } },
    });
  }
  function swatchRow(cols, get, set) {
    const r = h('<div class="swatches"></div>');
    for (const col of cols) { const b = h(`<button class="swatch" style="background:${col}" aria-label="Colour ${col}"></button>`); b.onclick = () => { set(col); commit(); ci.value = col; }; r.appendChild(b); }
    const ci = h(`<input type="color" value="${(get() || '#ffffff').slice(0, 7)}" aria-label="Custom colour">`); ci.oninput = () => set(ci.value); ci.onchange = commit; r.appendChild(ci);
    return r;
  }
  function bgPanel(c) {
    c.bgRemove = Object.assign(newBgRemove(), c.bgRemove || {});
    const B = c.bgRemove, body = h('<div class="bg-panel"></div>');
    const pane = h('<div></div>');
    const seg = segmented(BG_MODES.map(([id, name]) => ({ id, name })), B.mode, (v) => { B.mode = v; if (v !== 'off') aiStatus(B.model); commit(); draw(); });
    body.append(seg, pane);
    function draw() {
      pane.innerHTML = '';
      if (B.mode === 'off') {
        pane.appendChild(note('Remove the background from a person, pet or object in a photo or video, then keep it transparent, blur it, or put a colour or another picture behind. Everything runs on this phone.'));
        return;
      }
      pane.appendChild(group('Subject'));
      pane.lastChild.appendChild(tiles(SEG_MODELS.map(([id, name]) => ({ id, name, icon: id === 'object' ? 'shapes' : id === 'hd' ? 'mask' : 'camera', badge: id === 'hd' ? 'HD' : '' })), B.model, (v) => {
        B.model = v; clearMattes(); commit(); aiStatus(v);
      }));
      pane.appendChild(h(`<p class="hint">${esc((SEG_MODELS.find((m) => m[0] === B.model) || [])[2] || '')}</p>`));
      if (B.mode === 'blur') pane.appendChild(S({ label: 'Background blur', min: 0, max: 1, get: () => B.blur, set: (v) => { B.blur = v; live(); }, fmt: pct, def: .7 }));
      if (B.mode === 'color') { pane.appendChild(group('Background colour')); pane.lastChild.appendChild(swatchRow(['#20d5ec', '#ffffff', '#000000', '#00b140', '#ff4d5e', '#ffe14d', '#8b5cf6'], () => B.color, (v) => { B.color = v; live(); })); }
      if (B.mode === 'image') {
        const im = B.imageId && media.get(B.imageId);
        pane.appendChild(btnRow([[im ? 'Change background picture' : 'Choose a background picture', async () => {
          const [f] = await pickFiles('image/*', false); if (!f) return;
          const [r] = await ingest([f]); if (!r) return; register([r]); B.imageId = r.id; commit(); draw();
        }, 'gallery']]));
        if (im) pane.appendChild(h(`<p class="hint">${esc(im.name)}</p>`));
      }
      pane.appendChild(S({ label: 'Edge softness', min: 0, max: 1, get: () => B.edge, set: (v) => { B.edge = v; live(); }, fmt: pct, def: .5 }));
      if (c.kind === 'image') pane.appendChild(btnRow([['Save cut-out as PNG', async () => {
        const m = media.get(c.mediaId); if (!m) return;
        const busy = h('<div class="busy"><span class="spin"></span><b>Cutting out…</b></div>'); document.body.appendChild(busy);
        try { const blob = await cutoutPNG(engine.media.get(c.mediaId).img, B.model); busy.remove(); await saveBlob(blob, `${m.name.replace(/\.\w+$/, '')} cut-out.png`); }
        catch (e) { busy.remove(); toast('Could not cut out the photo: ' + e.message, 'error'); }
      }, 'export18']]));
      pane.appendChild(note(sel.track === 'overlay' ? 'On an overlay, Remove shows the video underneath: put yourself in front of any clip.' : 'Remove shows the canvas colour behind the subject. Put this clip on the overlay track to place it in front of another video.'));
    }
    draw();
    if (B.mode !== 'off') aiStatus(B.model);
    sheet('Remove background', body, {
      onReset: () => { c.bgRemove = newBgRemove(); closeSheet(); commit(); bgPanel(c); },
      compare: cmpKeys(c, { bgRemove: newBgRemove() }),
      footer: { label: 'Apply to all clips', onClick: () => { for (const x of visual()) x.bgRemove = { ...B }; commit(); toast('Background removed on every clip'); } },
    });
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
    const r = () => { sl.forEach((s) => s.refresh()); drawTf(); };
    const tf = h('<div class="tiles tf"></div>');
    const acts = [['contain', 'Fit', 'tf-fit', () => { T.fit = 'contain'; }], ['cover', 'Fill', 'tf-fill', () => { T.fit = 'cover'; }],
      ['rotate', 'Rotate', 'tf-rotate', () => { T.rotate = (((T.rotate || 0) + 90 + 180) % 360) - 180; }], ['flipH', 'Flip H', 'tf-fliph', () => { T.flipH = !T.flipH; }], ['flipV', 'Flip V', 'tf-flipv', () => { T.flipV = !T.flipV; }]];
    for (const [id, name, icon, fn] of acts) { const b = h(`<button class="tile" data-id="${id}">${ic(icon)}<span>${name}</span></button>`); b.onclick = () => { fn(); r(); live(); commit(); }; tf.appendChild(b); }
    function drawTf() { tf.querySelectorAll('.tile').forEach((b) => { const id = b.dataset.id; b.classList.toggle('on', id === T.fit || (id === 'flipH' && T.flipH) || (id === 'flipV' && T.flipV)); }); }
    body.appendChild(tf);
    const g1 = group('Position');
    sl.push(S({ label: 'Scale', min: .1, max: 3, get: () => T.scale, set: (v) => { T.scale = v; live(); }, fmt: pct, def: sel.track === 'overlay' ? .45 : 1 }),
      S({ label: 'Horizontal', min: -1, max: 1, get: () => T.x, set: (v) => { T.x = v; live(); } }),
      S({ label: 'Vertical', min: -1, max: 1, get: () => T.y, set: (v) => { T.y = v; live(); } }),
      S({ label: 'Rotation', min: -180, max: 180, step: 1, get: () => T.rotate, set: (v) => { T.rotate = v; live(); }, fmt: (v) => Math.round(v) + '°' }));
    sl.forEach((s) => g1.appendChild(s)); body.appendChild(g1);
    const g2 = group('Crop');
    const m = c.mediaId && media.get(c.mediaId);
    g2.appendChild(chips(['Free', '1:1', '4:5', '16:9', '9:16'].map((id) => ({ id, name: id })), 'Free', (id) => {
      if (id === 'Free' || !m || !m.width) { T.crop = [0, 0, 0, 0]; r(); live(); commit(); return; }
      const [a, b] = id.split(':').map(Number), want = a / b, src = m.width / m.height;
      if (src > want) { const f = (1 - want / src) / 2; T.crop = [f, 0, f, 0]; } else { const f = (1 - src / want) / 2; T.crop = [0, f, 0, f]; }
      r(); live(); commit();
    }));
    const cs = [];
    ['Left', 'Top', 'Right', 'Bottom'].forEach((n, i) => { const s = S({ label: n, min: 0, max: .45, get: () => T.crop[i], set: (v) => { T.crop[i] = v; live(); }, fmt: pct }); sl.push(s); cs.push(s); g2.appendChild(s); });
    body.appendChild(g2);
    if (c.kind === 'image') body.appendChild(toggle('Ken Burns: slow pan and zoom', c.kenburns, (v) => { c.kenburns = v; live(); commit(); }));
    if (sel.track === 'overlay') body.appendChild(S({ label: 'Opacity', min: 0, max: 1, get: () => c.opacity, set: (v) => { c.opacity = v; live(); }, fmt: pct, def: 1 }));
    body.appendChild(note('Drag in the preview to move, pinch to resize.'));
    drawTf();
    sheet('Transform', body, { onReset: () => { Object.assign(T, { scale: sel.track === 'overlay' ? .45 : 1, x: 0, y: 0, rotate: 0, flipH: false, flipV: false, crop: [0, 0, 0, 0], fit: 'contain' }); r(); live(); commit(); } });
  }
  function volumePanel(c) {
    const body = h('<div></div>');
    body.appendChild(S({ label: 'Volume', min: 0, max: 2, get: () => c.volume, set: (v) => { c.volume = v; }, fmt: pct, def: 1 }));
    if (sel.track === 'audio') {
      body.appendChild(S({ label: 'Fade in', min: 0, max: 5, step: .1, get: () => c.fadeIn, set: (v) => { c.fadeIn = v; }, fmt: (v) => v.toFixed(1) + ' s' }));
      body.appendChild(S({ label: 'Fade out', min: 0, max: 5, step: .1, get: () => c.fadeOut, set: (v) => { c.fadeOut = v; }, fmt: (v) => v.toFixed(1) + ' s' }));
      if (!c.voice) body.appendChild(toggle('Auto-duck: lower this music while a voiceover plays', c.duck, (v) => { c.duck = v; commit(); }));
    } else body.appendChild(toggle('Mute this clip', c.muted, (v) => { c.muted = v; commit(); }));
    body.appendChild(btnRow([['AI noise remover', () => afxPanel(c), 'wave']]));
    sheet('Volume', body, { onReset: () => { c.volume = 1; if (sel.track === 'audio') { c.fadeIn = 0; c.fadeOut = 0; } closeSheet(); commit(); volumePanel(c); } });
  }
  function durationPanel(c) {
    const body = h('<div></div>');
    body.appendChild(S({ label: 'Duration', min: .5, max: 15, step: .1, get: () => c.duration, set: (v) => { c.duration = v; live(); }, fmt: (v) => v.toFixed(1) + ' s', def: 3 }));
    body.appendChild(toggle('Ken Burns: slow pan and zoom', c.kenburns, (v) => { c.kenburns = v; live(); commit(); }));
    sheet('Photo duration', body, { onReset: () => { c.duration = 3; closeSheet(); commit(); durationPanel(c); } });
  }
  async function aiTransitions(only) {
    const beats = [];
    for (const a of P.audio) {
      const m = media.get(a.mediaId); if (!m || a.voice) continue;
      if (!m.beats) { try { m.beats = await detectBeats(m.blob); await db.put('media', m); } catch (e) { continue; } }
      for (const b of m.beats.beats) if (b >= a.in && b <= a.out) beats.push(a.start + (b - a.in) / (a.speed || 1));
    }
    const picks = await pickTransitions(P, media, { beats });
    for (const pk of picks) if (!only || pk.clip === only) pk.clip.transition = { type: pk.type, dur: pk.dur };
    commit();
    return picks;
  }
  function transitionPanel(c) {
    const i = P.main.indexOf(c);
    if (i <= 0) { toast('The first clip has no transition into it.'); return; }
    const body = h('<div></div>');
    const items = [{ id: 'ai', name: 'AI pick', icon: 'tr-ai', ai: true }, ...TRANSITIONS.map((t) => ({ id: t.id, name: t.name, icon: t.icon }))];
    const dur = S({ label: 'Duration', min: .2, max: 2, step: .05, get: () => c.transition.dur, set: (v) => { c.transition.dur = v; live(); }, fmt: (v) => v.toFixed(2) + ' s', def: .5 });
    const t = tiles(items, c.transition.type, async (v) => {
      if (v === 'ai') {
        const box = q('.ai-status'); box.hidden = false; box.innerHTML = '<span class="spin sm"></span> AI is choosing transitions…';
        const picks = await aiTransitions(); box.hidden = true;
        t.set(c.transition.type); dur.refresh();
        toast(`AI picked transitions for ${picks.length} cut${picks.length === 1 ? '' : 's'}`); preview(); return;
      }
      c.transition.type = v; commit(); preview();
    }, { cls: 'tr-tiles' });
    body.append(t, note('<b>AI pick</b> chooses a transition for every cut from the motion and the beat.'), dur);
    const pv = h(`<button class="sm-btn">${ic('play14')}<span>Preview</span></button>`); pv.onclick = preview;
    body.appendChild(h('<div class="sm-btns"></div>')).appendChild(pv);
    function preview() { const e = layoutMain(P).find((x) => x.clip === c); engine.seek(Math.max(0, e.start - .8)); engine.play(); updateTime(); }
    sheet(`Transition`, body, {
      sub: `into clip ${i + 1}`,
      onReset: () => { c.transition = { type: 'none', dur: .5 }; t.set('none'); dur.refresh(); commit(); },
      footer: { label: 'Apply to all cuts', onClick: () => { P.main.forEach((x, j) => { if (j) x.transition = { ...c.transition }; }); commit(); toast('Transition applied to every cut'); } },
    });
  }
  const TEXT_PRESETS = [
    { id: 'title', name: 'Title', prev: '<i class="pv-title">Title</i>', s: { size: 9, font: 'display', bg: 'none', anim: 'pop', y: .5, x: .5, align: 'center', color: '#ffffff', style: 'plain' } },
    { id: 'lower', name: 'Lower third', prev: '<i class="pv-lower"><b></b>Name</i>', s: { size: 4.5, font: 'sans', bg: 'box', bgColor: '#20d5ec', color: '#000000', anim: 'lower', y: .8, x: .08, align: 'left', style: 'plain', shadow: false } },
    { id: 'caption', name: 'Caption', prev: '<i class="pv-cap">caption</i>', s: { size: 4.2, font: 'sans', bg: 'pill', bgColor: '#000000', anim: 'fade', y: .86, x: .5, align: 'center', color: '#ffffff', style: 'plain' } },
    { id: 'news', name: 'Breaking', prev: '<i class="pv-news">BREAKING</i>', s: { size: 5, font: 'sans', bg: 'box', bgColor: '#ff4d5e', anim: 'slide', y: .78, x: .5, align: 'center', color: '#ffffff', style: 'plain' } },
    { id: 'type', name: 'Typewriter', prev: '<i class="pv-type">Type_</i>', s: { size: 5, font: 'mono', bg: 'none', anim: 'type', y: .5, x: .5, align: 'center', color: '#ffc857', style: 'plain' } },
  ];
  // Small canvas preview of a text style, painted the same way as the video.
  function stylePreview(st, c) {
    const cv = document.createElement('canvas'); cv.width = 160; cv.height = 80; cv.className = 'st-prev';
    const fake = { kind: 'text', text: 'Aa', font: c.font, size: 50, color: st.id === 'highlight' ? '#111111' : '#ffffff', c2: st.c2 || '#20d5ec', style: st.id, bg: 'none', align: 'center', x: .5, y: .52, anim: 'none', opacity: 1, rotate: 0, kf: {}, duration: 5, shadow: true };
    const draw = () => { const x = cv.getContext('2d'); x.clearRect(0, 0, 160, 80); paintText(x, fake, 1, 160, 80, draw); };
    draw();
    return cv;
  }
  function textPanel(c, tab = 'style') {
    const body = h('<div class="txt-panel"></div>');
    const ta = h(`<textarea class="txt-in" rows="1" aria-label="Text" maxlength="300">${esc(c.text)}</textarea>`);
    ta.oninput = () => { c.text = ta.value || ' '; live(); }; ta.onchange = commit;
    const pane = h('<div class="pane"></div>');
    body.append(ta, segmented([{ id: 'style', name: 'Style' }, { id: 'font', name: 'Font' }, { id: 'colour', name: 'Colour' }, { id: 'anim', name: 'Animate' }], tab, show, { cls: 'tabs' }), pane);
    function show(t) {
      tab = t; pane.innerHTML = '';
      if (t === 'style') {
        const g0 = group('Presets');
        g0.appendChild(tiles(TEXT_PRESETS.map((p) => ({ id: p.id, name: p.name, html: `<span class="pv">${p.prev}</span>` })), '', (id) => { Object.assign(c, TEXT_PRESETS.find((p) => p.id === id).s); commit(); }, { cls: 'presets' }));
        const g1 = group('Text style');
        const st = tiles(TEXT_STYLES.map((s) => ({ id: s.id, name: s.name, html: ' ' })), c.style || 'plain', (id) => { const s = TEXT_STYLES.find((x) => x.id === id); c.style = id; if (s.c2) c.c2 = s.c2; if (id !== 'plain') { c.bg = 'none'; } commit(); }, { cls: 'styles' });
        st.querySelectorAll('.tile').forEach((b, i) => b.prepend(stylePreview(TEXT_STYLES[i], c)));
        g1.appendChild(st);
        const g2 = group('Alignment');
        g2.appendChild(segmented([{ id: 'left', html: ic('align-left'), label: 'Left' }, { id: 'center', html: ic('align-centre'), label: 'Centre' }, { id: 'right', html: ic('align-right'), label: 'Right' }], c.align, (v) => { c.align = v; commit(); }, { cls: 'align' }));
        const g3 = group('Size');
        g3.appendChild(S({ label: 'Size', min: 2, max: 20, step: .1, get: () => c.size, set: (v) => { c.size = v; live(); }, fmt: (v) => v.toFixed(1), def: 8 }));
        pane.append(g0, g1, g2, g3);
      } else if (t === 'font') {
        const g = h('<div class="font-grid"></div>');
        for (const f of FONTS) {
          const b = h(`<button class="font-tile${f.id === c.font ? ' on' : ''}" aria-label="${esc(f.name)}"><i style="font:${f.css.replace('{s}', 26)}">Aa</i><span>${esc(f.name)}</span></button>`);
          b.onclick = () => { c.font = f.id; g.querySelectorAll('.font-tile').forEach((x) => x.classList.toggle('on', x === b)); commit(); };
          g.appendChild(b);
        }
        pane.appendChild(g);
      } else if (t === 'colour') {
        const g1 = group('Text colour');
        g1.appendChild(swatchRow(['#ffffff', '#000000', '#20d5ec', '#ffc857', '#7cf2a6', '#ff4d5e', '#ff2bd6', '#8b5cf6'], () => c.color, (v) => { c.color = v; live(); }));
        pane.appendChild(g1);
        if ((c.style || 'plain') !== 'plain') {
          const g2 = group('Style colour'); g2.appendChild(swatchRow(['#20d5ec', '#ff2bd6', '#ff3d00', '#ffe14d', '#7a1fa2', '#000000', '#ffffff'], () => c.c2, (v) => { c.c2 = v; live(); })); pane.appendChild(g2);
        }
        const g3 = group('Background');
        g3.appendChild(segmented([{ id: 'none', name: 'None' }, { id: 'box', name: 'Box' }, { id: 'pill', name: 'Pill' }], c.bg, (v) => { c.bg = v; commit(); }));
        g3.appendChild(swatchRow(['#000000', '#ffffff', '#20d5ec', '#ff4d5e', '#ffe14d', '#8b5cf6'], () => c.bgColor, (v) => { c.bgColor = v; if (c.bg === 'none') c.bg = 'box'; live(); }));
        pane.appendChild(g3);
        if ((c.style || 'plain') === 'plain') { const tg = h('<div class="toggles"></div>'); tg.append(toggle('Shadow', c.shadow, (v) => { c.shadow = v; commit(); }), toggle('Outline', c.outline, (v) => { c.outline = v; commit(); })); pane.appendChild(tg); }
      } else {
        const g1 = group('Entrance');
        g1.appendChild(tiles(TEXT_ANIMS.map((a) => ({ id: a, name: TEXT_ANIM_NAMES[a], icon: a === 'none' ? 'fx-none' : a === 'type' ? 'text' : a === 'flicker' ? 'flash' : a === 'zoom' ? 'tr-zoom' : a === 'slide' ? 'tr-push' : a === 'fade' ? 'tr-dissolve' : a === 'lower' ? 'tr-wipe' : 'anim' })), c.anim, (v) => { c.anim = v; commit(); engine.seek(c.start); engine.play(); updateTime(); }));
        pane.appendChild(g1);
        pane.appendChild(btnRow([['Keyframes: move, scale, spin', () => animatePanel(c), 'key']]));
      }
    }
    show(tab);
    sheet('Text', body, { onReset: () => { Object.assign(c, { font: 'sans', size: 8, color: '#ffffff', bg: 'none', style: 'plain', c2: '#20d5ec', anim: 'pop', align: 'center', shadow: true, outline: false }); commit(); show(tab); } });
    if (c.text === 'Your text') setTimeout(() => { ta.focus(); ta.select(); }, 80);
  }
  function canvasPanel() {
    const body = h('<div></div>');
    const g1 = group('Format');
    const fm = h('<div class="formats"></div>');
    for (const a of Object.keys(ASPECTS)) {
      const [w, hh] = ASPECTS[a], s = 34 / Math.max(w, hh);
      const b = h(`<button class="fmt-tile${a === P.aspect ? ' on' : ''}"><i class="ratio" style="width:${w * s}px;height:${hh * s}px"></i><b>${a}</b><small>${{ '16:9': 'YouTube', '9:16': 'Reels Shorts', '1:1': 'Square', '4:5': 'Feed', '21:9': 'Cinema' }[a]}</small><span class="tick">${ic('check10')}</span></button>`);
      b.onclick = () => { P.aspect = a; fm.querySelectorAll('.fmt-tile').forEach((x) => x.classList.toggle('on', x === b)); commit(); };
      fm.appendChild(b);
    }
    g1.appendChild(fm); body.appendChild(g1);
    const g2 = group('Background');
    g2.appendChild(segmented([{ id: 'blur', name: 'Blurred clip' }, { id: 'color', name: 'Colour' }, { id: 'white', name: 'White' }], P.background, (v) => { P.background = v; commit(); }));
    g2.appendChild(swatchRow(['#000000', '#ffffff', '#20d5ec', '#ff4d5e', '#ffe14d', '#8b5cf6', '#1f1f1f'], () => P.bgColor, (v) => { P.bgColor = v; P.background = 'color'; live(); }));
    body.appendChild(g2);
    const g3 = group('Frame rate');
    g3.appendChild(segmented([24, 25, 30, 60].map((f) => ({ id: f, name: f + ' fps' })), P.fps, (v) => { P.fps = v; commit(); }));
    body.appendChild(g3);
    sheet('Canvas', body);
  }

  /* ---------- keyframe animation ---------- */
  function animatePanel(c) {
    const kind = c.kind === 'text' ? 'text' : c.kind === 'region' ? 'region' : 'layer';
    const range = { scale: [.05, 4, .01], x: kind === 'layer' ? [-1, 1, .005] : [0, 1, .005], y: kind === 'layer' ? [-1, 1, .005] : [0, 1, .005], rotate: [-360, 360, 1], opacity: [0, 1, .01], size: [1, 25, .1], w: [.02, 1.2, .005], h: [.02, 1.2, .005] };
    const fmtP = { rotate: (v) => Math.round(v) + '°', opacity: (v) => Math.round(v * 100) + '%', scale: (v) => Math.round(v * 100) + '%', size: (v) => v.toFixed(1) };
    const body = h(`<div class="anim-panel">
      <div class="kf-strip" aria-label="Keyframes on this clip"><div class="kf-line"></div><i class="kf-ph"></i><span class="kf-bubble" hidden></span></div>
      <p class="hint center">Drag ◆ to move a keyframe. Tap the strip to move the playhead.</p>
      <div class="kf-acts"></div></div>`);
    const strip = body.querySelector('.kf-strip'), bubble = body.querySelector('.kf-bubble'), php = body.querySelector('.kf-ph');
    const fps = P.fps || 30, L = () => Math.max(.01, lenOf(c));
    let selK = null;
    const acts = body.querySelector('.kf-acts');
    const act = (label, fn, cls = '') => { const b = h(`<button class="sm-btn ${cls}">${label}</button>`); b.onclick = fn; acts.appendChild(b); return b; };
    const nudge = (d) => { if (selK == null) return; moveTo(Math.max(0, Math.min(L(), selK + d))); commit(); };
    act('‹ 1 frame', () => nudge(-1 / fps)); act('1 frame ›', () => nudge(1 / fps));
    act('Snap to playhead', () => { if (selK == null) return; moveTo(Math.max(0, Math.min(L(), localOf(c)))); commit(); });
    act(`${ic('trash', 18)} Delete`, () => { if (selK == null) return; for (const p of Object.keys(c.kf || {})) delKey(c, p, selK); selK = null; commit(); refresh(); }, 'danger');
    function moveTo(t) { moveKeys(c, selK, t); selK = t; seekLocal(t); refresh(); }
    function seekLocal(t) { const start = sel.track === 'main' ? layoutMain(P).find((x) => x.clip === c).start : c.start; engine.seek(start + t); updateTime(); scrollToTime(); }
    function drawStrip() {
      strip.querySelectorAll('.kf-d').forEach((d) => d.remove());
      const W = strip.clientWidth || 300;
      for (const t of keyTimes(c)) {
        const d = h(`<button class="kf-d${selK != null && Math.abs(t - selK) < .02 ? ' on' : ''}" style="left:${t / L() * 100}%" aria-label="Keyframe at ${t.toFixed(2)} s"></button>`);
        d.addEventListener('pointerdown', (ev) => dragKey(ev, t, W));
        strip.appendChild(d);
      }
      php.style.left = Math.max(0, Math.min(1, localOf(c) / L())) * 100 + '%';
    }
    function dragKey(ev, t0, W) {
      ev.preventDefault(); ev.stopPropagation();
      const orig = JSON.stringify(c.kf || {}), x0 = ev.clientX, id = ev.pointerId;
      const target = ev.currentTarget; try { target.setPointerCapture(id); } catch (e) { /* gone */ }
      selK = t0; let moved = false, t = t0;
      bubble.hidden = false;
      const move = (e) => {
        if (e.pointerId !== id) return;
        t = Math.max(0, Math.min(L(), t0 + (e.clientX - x0) / (strip.clientWidth || W) * L()));
        const ph = localOf(c); if (Math.abs(t - ph) < L() * .02) t = ph; // snap to the playhead
        t = Math.round(t * fps) / fps;
        if (Math.abs(e.clientX - x0) > 3) moved = true;
        c.kf = JSON.parse(orig); moveKeys(c, t0, t); selK = t;
        target.style.left = t / L() * 100 + '%';
        bubble.style.left = t / L() * 100 + '%'; bubble.textContent = `${t.toFixed(2)} s`;
        engine.invalidate();
      };
      const up = (e) => {
        if (e.pointerId !== id) return;
        window.removeEventListener('pointermove', move); window.removeEventListener('pointerup', up); window.removeEventListener('pointercancel', up);
        bubble.hidden = true;
        seekLocal(selK);
        if (moved) commit(); refresh();
      };
      window.addEventListener('pointermove', move); window.addEventListener('pointerup', up); window.addEventListener('pointercancel', up);
    }
    strip.addEventListener('pointerdown', (e) => {
      if (e.target.closest('.kf-d')) return;
      const r = strip.getBoundingClientRect(); const t = Math.max(0, Math.min(1, (e.clientX - r.left) / r.width)) * L();
      const near = keyTimes(c).find((k) => Math.abs(k - t) < L() * .03);
      selK = near ?? null; seekLocal(near ?? t); refresh();
    });
    const rows = [];
    const grp = group('Properties');
    for (const [prop, label] of KF_PROPS[kind]) {
      const [mn, mx, st] = range[prop];
      const row = h(`<div class="kf-row"><button class="kf-btn" aria-label="Keyframe ${esc(label)}">◆</button></div>`);
      const sl = slider({ label, min: mn, max: mx, step: st, get: () => anim(c, prop, localOf(c)), set: (v) => { setAnim(c, prop, v); live(); refresh(); }, fmt: fmtP[prop] || ((v) => v.toFixed(2)), def: baseVal(c, prop), onCommit: commit });
      row.prepend(sl);
      const btn = row.querySelector('.kf-btn');
      btn.onclick = () => {
        const t = Math.max(0, Math.min(lenOf(c), localOf(c)));
        if (keyAt(c, prop, t)) delKey(c, prop, t); else { setKey(c, prop, t, anim(c, prop, t)); selK = t; }
        commit(); refresh();
      };
      rows.push({ prop, sl, btn }); grp.appendChild(row);
    }
    body.appendChild(grp);
    body.appendChild(btnRow([['Previous keyframe', () => jump(-1), 'left'], ['Next keyframe', () => jump(1), 'right']]));
    const easeRow = group('Easing from this keyframe');
    easeRow.appendChild(segmented([{ id: 'smooth', name: 'Smooth' }, { id: 'linear', name: 'Linear' }, { id: 'hold', name: 'Hold' }], 'smooth', (v) => {
      const t = localOf(c); for (const k of Object.values(c.kf || {}).flat()) if (Math.abs(k.t - t) < .02) k.e = v; commit();
    }));
    body.appendChild(easeRow);
    const presets = kind === 'region' ? [] : [['Zoom in', { scale: [1, 1.35], size: [1, 1.35] }, 'tr-zoom'], ['Zoom out', { scale: [1.35, 1], size: [1.35, 1] }, 'tr-zoom'], ['Slide in', { x: kind === 'layer' ? [-1, 0] : [-.3, .5] }, 'tr-slide'], ['Fade in and out', { opacity: [[0, 0], [.15, 1], [.85, 1], [1, 0]] }, 'tr-dissolve'], ['Spin', { rotate: [0, 360] }, 'tf-rotate'], ['Pulse', { scale: [[0, 1], [.25, 1.12], [.5, 1], [.75, 1.12], [1, 1]], size: [[0, 1], [.25, 1.12], [.5, 1], [.75, 1.12], [1, 1]] }, 'beat']];
    if (presets.length) {
      const g = group('Quick motion');
      g.appendChild(tiles(presets.map(([n, , icon]) => ({ id: n, name: n, icon })), '', (n) => {
        const spec = presets.find((x) => x[0] === n)[1], Lc = lenOf(c);
        for (const [prop, v] of Object.entries(spec)) {
          if (!KF_PROPS[kind].some((x) => x[0] === prop)) continue;
          const base0 = baseVal(c, prop);
          const pts = Array.isArray(v[0]) ? v : [[0, v[0]], [1, v[1]]];
          c.kf[prop] = pts.map(([u, k]) => ({ t: u * Lc, v: prop === 'opacity' || prop === 'rotate' || prop === 'x' ? k : base0 * k, e: 'smooth' }));
        }
        commit(); refresh(); seekLocal(0); engine.play(); updateTime();
        const sb = body.closest('.sheet-body'); if (sb) sb.scrollTo({ top: 0, behavior: 'smooth' });
      }));
      body.appendChild(g);
    }
    function jump(d) {
      const t = localOf(c), ks = keyTimes(c);
      const k = d > 0 ? ks.find((x) => x > t + .02) : [...ks].reverse().find((x) => x < t - .02);
      if (k == null) return;
      selK = k; seekLocal(k); refresh();
    }
    function refresh() {
      const t = localOf(c);
      if (selK != null && !keyTimes(c).some((k) => Math.abs(k - selK) < .02)) selK = null;
      for (const r of rows) { r.sl.refresh(); r.btn.classList.toggle('on', !!keyAt(c, r.prop, t)); r.btn.classList.toggle('has', !!(c.kf && c.kf[r.prop])); }
      acts.querySelectorAll('button').forEach((b) => { b.disabled = selK == null; });
      drawStrip(); drawTimeline();
    }
    panelRefresh = refresh;
    sheet('Animate', body, { sub: 'keyframes', onClose: () => { panelRefresh = null; }, onReset: () => { c.kf = {}; selK = null; commit(); refresh(); } });
    requestAnimationFrame(refresh);
  }
  let panelRefresh = null;

  /* ---------- masks ---------- */
  function maskPanel(c) {
    c.mask = c.mask || newMask();
    const M = c.mask, body = h('<div></div>'), sl = [];
    const r = () => sl.forEach((x) => x.refresh());
    const t = tiles([{ id: 'none', name: 'None', html: '<i class="mk mk-none"></i>' }, { id: 'rect', name: 'Rectangle', html: '<i class="mk mk-rect"></i>' }, { id: 'round', name: 'Rounded', html: '<i class="mk mk-round"></i>' }, { id: 'circle', name: 'Circle', html: '<i class="mk mk-circle"></i>' }], M.shape, (v) => { M.shape = v; live(); commit(); }, { cls: 'masks' });
    body.appendChild(t);
    const gs = group('Split screen');
    gs.appendChild(btnRow([['Left half', () => Object.assign(M, { shape: 'rect', x: .25, y: .5, w: .5, h: 1.02 })], ['Right half', () => Object.assign(M, { shape: 'rect', x: .75, y: .5, w: .5, h: 1.02 })],
      ['Top half', () => Object.assign(M, { shape: 'rect', x: .5, y: .25, w: 1.02, h: .5 })], ['Bottom half', () => Object.assign(M, { shape: 'rect', x: .5, y: .75, w: 1.02, h: .5 })]].map(([n, f]) => [n, () => { f(); M.feather = .01; t.set('rect'); r(); live(); commit(); }])));
    body.appendChild(gs);
    const g = group('Shape');
    for (const [k, label, mn, mx] of [['x', 'Centre across', 0, 1], ['y', 'Centre down', 0, 1], ['w', 'Width', .05, 1.2], ['h', 'Height', .05, 1.2], ['feather', 'Soft edge', 0, .5], ['round', 'Corner rounding', 0, 1]]) {
      const x = S({ label, min: mn, max: mx, get: () => M[k], set: (v) => { M[k] = v; live(); }, fmt: (v) => Math.round(v * 100) + '%', def: newMask()[k] }); sl.push(x); g.appendChild(x);
    }
    g.appendChild(toggle('Invert: show outside the shape', M.invert, (v) => { M.invert = v; live(); commit(); }));
    body.appendChild(g);
    sheet('Mask', body, { onReset: () => { c.mask = newMask(); closeSheet(); commit(); maskPanel(c); }, compare: cmpKeys(c, { mask: newMask() }) });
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
    sheet('Colour', body, { sub: 'curves, wheels, HSL, LUT', compare: cmpKeys(c, { color: newColor() }), onReset: () => { c.color = newColor(); closeSheet(); commit(); colourPanel(c); } });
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
    const ov = h('<div class="exporting"><div class="exp-card"><h2>Reversing clip…</h2><div class="bar"><i></i></div><p class="pct">0%</p><button class="pill-btn">Cancel</button></div></div>');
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

  /* ---------- audio: AI noise remover and effects ---------- */
  const AFX_ICON = { none: 'fx-none', clean: 'fx-clean', voice: 'fx-voice', radio: 'fx-radio', phone: 'fx-phone', echo: 'fx-echo', hall: 'fx-hall', bass: 'fx-bass', muffle: 'fx-room' };
  function playFrom(c) { if (engine.playing) return; const st = sel.track === 'main' ? layoutMain(P).find((x) => x.clip === c).start : c.start; engine.seek(Math.max(st, Math.min(engine.time, st + clipLen(c) - .5))); engine.play(); updateTime(); }
  function afxPanel(c) {
    c.denoise = Object.assign(newDenoise(), c.denoise || {});
    const D = c.denoise, body = h('<div></div>');
    const m = c.mediaId && media.get(c.mediaId);
    if (m && m.peaks) {
      const pk = m.peaks, a = Math.floor(c.in / m.duration * pk.length), b = Math.ceil(c.out / m.duration * pk.length), seg = pk.slice(a, b);
      const pts = seg.map((v, i) => `${(i / Math.max(1, seg.length - 1) * 100).toFixed(2)},${(50 - v * 46).toFixed(1)}`).join(' ') + ' ' + seg.map((v, i) => `${(i / Math.max(1, seg.length - 1) * 100).toFixed(2)},${(50 + v * 46).toFixed(1)}`).reverse().join(' ');
      body.appendChild(h(`<div class="wave-box"><svg viewBox="0 0 100 100" preserveAspectRatio="none"><polygon points="${pts}"/></svg></div>`));
    }
    const card = h(`<div class="ai-card dn"><span class="ai-ic">${ic('tr-ai')}</span><div><b>AI noise remover</b><p>Removes wind, traffic, fans, hum, crowd and room noise and keeps the voice. Runs on this phone.</p></div></div>`);
    const sw = toggle('On', D.on, (v) => { D.on = v; commit(); opts2.hidden = !v; if (v) { playFrom(c); toast('Noise remover on. Hold compare to hear the original.'); } });
    sw.classList.add('right'); card.appendChild(sw);
    const opts2 = h('<div class="dn-opts"></div>'); opts2.hidden = !D.on;
    opts2.appendChild(segmented(DN_MODELS.map(([id, name]) => ({ id, name })), D.model, (v) => { D.model = v; commit(); }));
    opts2.appendChild(S({ label: 'Strength', min: 0, max: 1, get: () => D.mix, set: (v) => { D.mix = v; engine._dirty = true; }, fmt: pct, def: 1 }));
    card.querySelector('div').appendChild(opts2);
    body.appendChild(card);
    const g = group('Effects');
    g.appendChild(tiles(AFX.map(([id, name]) => ({ id, name, icon: AFX_ICON[id] || 'wave' })), c.afx || 'none', (v) => { c.afx = v; commit(); playFrom(c); }, { cls: 'afx' }));
    body.appendChild(g);
    body.appendChild(note('<b>Clean up</b> removes rumble, hum and hiss and evens out levels. <b>Voice boost</b> makes speech clearer and louder. Effects play live and are included in the export.'));
    sheet('Audio', body, {
      sub: 'noise remover and effects',
      onReset: () => { c.afx = 'none'; c.denoise = newDenoise(); closeSheet(); commit(); afxPanel(c); },
      compare: cmpKeys(c, { afx: 'none', denoise: newDenoise() }),
      footer: sel.track === 'audio' && !c.voice ? null : { label: 'Remove noise on every clip', onClick: () => { for (const x of [...P.main, ...P.overlay, ...P.audio]) if (x.kind === 'video' || x.kind === 'audio' || (!x.kind && x.mediaId)) { x.denoise = { ...D, on: true }; } commit(); toast('Noise remover on for every clip with sound'); } },
    });
  }

  /* ---------- AI hub ---------- */
  function aiHub() {
    const first = P.main[0];
    const body = h('<div class="tool-grid ai-grid"></div>');
    const items = [
      ['mask', 'Remove background', 'Cut out people or objects', () => { if (!first) { toast('Add a clip first.'); return; } select('main', first.id); bgPanel(first); }],
      ['tr-ai', 'AI effects', 'Portrait blur, colour pop, cartoon…', () => { if (!first) { toast('Add a clip first.'); return; } select('main', first.id); aiFxPanel(first); }],
      ['transition', 'AI transitions', 'A transition for every cut', async () => { if (P.main.length < 2) { toast('Add at least two clips.'); return; } closeSheet(); const picks = await aiTransitions(); toast(`AI picked transitions for ${picks.length} cut${picks.length === 1 ? '' : 's'}`); engine.seek(0); engine.play(); updateTime(); }],
      ['wave', 'Remove noise', 'Clean voices on every clip', () => { let n = 0; for (const x of [...P.main, ...P.overlay, ...P.audio]) if (x.kind === 'video' || x.kind === 'audio') { x.denoise = { ...newDenoise(), on: true }; n++; } closeSheet(); commit(); toast(n ? `Noise remover on for ${n} clip${n === 1 ? '' : 's'}` : 'No clips with sound yet.'); }],
      ['cc', 'Auto captions', 'Speech to text on the phone', () => captionsPanel()],
      ['sun', 'Auto light all', 'Balance exposure across clips', async () => { closeSheet(); const t0 = engine.time; for (const e of layoutMain(P)) { if (e.clip.kind === 'shape') continue; engine.seek(e.start + Math.min(.5, (e.end - e.start) / 2)); await settle(); autoLight(e.clip, true); } engine.seek(t0); commit(); toast('Exposure balanced across clips'); }],
      ['beat', 'Beat sync', 'Cut clips to the music', () => { const a = P.audio.find((x) => !x.voice); if (!a) { toast('Add music first.'); return; } select('audio', a.id); beatsPanel(a); }],
      ['music', 'Music for this video', 'Matching built-in music', () => library('music')],
    ];
    for (const [icon, label, sub, fn] of items) {
      const b = h(`<button class="ai-item">${ic(icon)}<span><b>${esc(label)}</b><small>${esc(sub)}</small></span></button>`);
      b.onclick = fn; body.appendChild(b);
    }
    sheet('AI magic', body, { sub: 'runs on this phone' });
  }

  /* ---------- music and sound effects library ---------- */
  function library(tab) {
    engine.pause(); updateTime();
    openLibrary({ tab, onAdd: async (file, meta) => {
      const [r] = await ingest([file]); if (!r) return;
      if (meta.credit) { r.credit = meta; await db.put('media', r); }
      register([r]);
      const c = audioClip(r, tab === 'sfx' ? engine.time : (P.audio.some((a) => !a.voice) ? engine.time : 0));
      if (tab !== 'sfx') { const total = totalDuration(P); if (total > 0 && c.start === 0) { c.out = Math.min(r.duration, total); c.fadeOut = Math.min(2, total / 4); } c.duck = true; }
      P.audio.push(c); sel = { track: 'audio', id: c.id };
      closeSheet(); commit();
      toast(meta.credit ? `Added ${meta.title}. Credit: ${meta.licence}` : `Added ${meta.title}`);
    } });
  }

  /* ---------- beats ---------- */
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
    body.append(sel1, sel2, h('<h3 class="lbl">Style</h3>'), chips(CAPTION_STYLES, style, (v) => { style = v; restyle(v); }));
    const status = h('<div class="cap-status" hidden><div class="bar"><i></i></div><p class="muted small"></p></div>');
    const go = h(`<button class="pill-btn primary wide">${ic('cc')} Generate captions</button>`);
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
    body.appendChild(h('<h3 class="lbl">Entrance</h3>'));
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
  const RES = [[1280, '720p'], [1920, '1080p'], [2560, '2K'], [3840, '4K']];
  const resName = (v) => (RES.find((r) => r[0] === v) || [0, '1080p'])[1];
  function marker() {
    const near = P.markers.findIndex((m) => Math.abs(m.t - engine.time) < 6 / pps);
    if (near >= 0) { P.markers.splice(near, 1); toast('Marker removed'); } else { P.markers.push({ t: engine.time }); P.markers.sort((x, y) => x.t - y.t); toast('Marker added. Clip edges snap to it.'); }
    commit();
  }
  function setScope(mode) { flags.scope = !!mode; flags.scopeMode = mode || flags.scopeMode; q('.scope').hidden = !flags.scope; engine.invalidate(); }
  function viewMenu(anchor) {
    menu(anchor, [
      { icon: 'scope', label: 'Histogram', on: flags.scope && flags.scopeMode === 'histo', fn: () => setScope(flags.scope && flags.scopeMode === 'histo' ? null : 'histo') },
      { icon: 'wave', label: 'Waveform', on: flags.scope && flags.scopeMode === 'wave', fn: () => setScope(flags.scope && flags.scopeMode === 'wave' ? null : 'wave') },
      { icon: 'zebra', label: 'Zebras (over 95%)', on: !!engine.zebra, fn: () => { engine.zebra = !engine.zebra; engine.invalidate(); } },
      { icon: 'grid', label: 'Thirds grid and safe area', on: flags.grid, fn: () => { flags.grid = !flags.grid; q('.guides').hidden = q('.safe').hidden = !flags.grid; } },
      { icon: 'compare', label: 'Snap to markers and beats', on: flags.snap !== false, fn: () => { flags.snap = flags.snap === false; } },
      '-',
      { icon: 'flag', label: 'Add or remove a marker', fn: marker },
      { icon: 'camera', label: 'Save this frame as a photo', fn: snapshot },
    ], { title: 'View' });
  }
  function help() {
    const tips = [['split', 'Trim and split', 'Tap a clip, then drag its white handles to trim. Put the playhead inside and tap Split.'],
      ['left', 'Reorder', 'Press and hold a clip, then drag it left or right.'],
      ['plus18', 'Zoom the timeline', 'Pinch with two fingers, or use the − and + buttons.'],
      ['anim', 'Animate', 'Select a clip, tap Animate and add ◆ keyframes. Drag a ◆ to move it in time.'],
      ['mask', 'AI background remover', 'Select a clip and tap Remove BG. Works on photos and videos.'],
      ['wave', 'AI noise remover', 'Select a clip with sound and tap Noise & FX.'],
      ['eye', 'Tracks', 'Use the eye, speaker and lock on the left to hide, mute or lock a track.'],
      ['compare', 'Before and after', 'Hold the compare button at the top of a panel to see the clip without that change.']];
    sheet('Help', h(`<div class="help">${tips.map(([i, t, d]) => `<div class="set-row">${ic(i)}<div><b>${t}</b><small>${d}</small></div></div>`).join('')}</div>`));
  }
  function addTrackMenu(anchor) {
    menu(anchor, [
      { icon: 'layers', label: 'Video or photo overlay', fn: () => addMedia('overlay') },
      { icon: 'text', label: 'Text', fn: addText },
      { icon: 'music', label: 'Music', fn: () => library('music') },
      { icon: 'wave', label: 'Sound effect', fn: () => library('sfx') },
      { icon: 'mic', label: 'Voiceover', fn: voice },
      { icon: 'shapes', label: 'Sticker or shape', fn: elementsPanel },
    ], { title: 'Add a track' });
  }
  el.querySelector('.ed-top').addEventListener('click', onAction);
  el.querySelector('.transport').addEventListener('click', onAction);
  el.querySelector('.tl').addEventListener('click', (e) => { if (e.target.closest('.tl-zoom, [data-a=addtrack]')) onAction(e); });
  async function onAction(e) {
    const b = e.target.closest('[data-a]'); if (!b) return;
    const a = b.dataset.a;
    if (a === 'home') goHome();
    else if (a === 'rename') { const n = await prompt('Project name', P.name); if (n) { P.name = n; commit(); } }
    else if (a === 'undo' && hpos > 0) restore(hist[--hpos]);
    else if (a === 'redo' && hpos < hist.length - 1) restore(hist[++hpos]);
    else if (a === 'export') { closeSheet(); exportDialog(engine, P, () => { sizeCanvas(); drawTimeline(); }, media); }
    else if (a === 'quality') menu(b, RES.map(([v, n]) => ({ icon: 'export18', label: `${n}${v > 1920 ? ' · frame by frame' : ''}`, on: P.exportRes === v, fn: () => { P.exportRes = v; commit(); } })), { title: 'Export resolution' });
    else if (a === 'help') help();
    else if (a === 'play') togglePlay();
    else if (a === 'prev') step(-1);
    else if (a === 'next') step(1);
    else if (a === 'zin') zoomTo(pps * 1.4);
    else if (a === 'zout') zoomTo(pps / 1.4);
    else if (a === 'view') viewMenu(b);
    else if (a === 'full') { el.classList.toggle('full'); b.classList.toggle('on', el.classList.contains('full')); closeSheet(); requestAnimationFrame(() => sizeCanvas()); }
    else if (a === 'addtrack') addTrackMenu(b);
    else if (a === 'more') moreMenu();
  }
  function moreMenu() {
    const m = modal(`<h2>${esc(P.name)}</h2><div class="menu">
      <button data-k="backup">${ic('export')}<span>Back up project (.takeone file)</span></button>
      <button data-k="srt-out">${ic('cc')}<span>Export subtitles (.srt)</span></button>
      <button data-k="srt-in">${ic('plus')}<span>Import subtitles (.srt)</span></button>
      <button data-k="credits">${ic('music')}<span>Music credits</span></button>
      <button data-k="clear-markers">${ic('flag')}<span>Remove all markers</span></button></div>
      <p class="note-txt">A backup holds the edit and every clip in one file. Restore it from the project list on any phone or browser.</p>`, { cls: 'more-modal' });
    m.addEventListener('click', async (e) => {
      const b = e.target.closest('[data-k]'); if (!b) return; m.remove();
      const k = b.dataset.k;
      if (k === 'backup') {
        const busy = h('<div class="busy"><span class="spin"></span><b>Packing the backup…</b></div>'); document.body.appendChild(busy);
        try { await save(); const blob = await backupProject(JSON.parse(JSON.stringify(P))); busy.remove(); await saveBlob(blob, `${P.name.replace(/[^\w\- ]+/g, '') || 'TakeOne'}.takeone`); }
        catch (err) { busy.remove(); toast('Backup failed: ' + err.message, 'error'); }
      } else if (k === 'srt-out') exportSrt();
      else if (k === 'srt-in') importSrt();
      else if (k === 'credits') creditsBox(P, media);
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
    else if (k === 'm') marker();
    else if ((k === 'delete' || k === 'backspace') && sel) remove();
    else if (k === 'escape') { sel = null; closeSheet(); drawTimeline(); drawTools(); }
  }
  document.addEventListener('keydown', onKey);
  const onBack = (e) => {
    if (document.querySelector('.sheet')) { closeSheet(); e.preventDefault(); return true; }
    if (el.classList.contains('full')) { el.classList.remove('full'); q('[data-a=full]').classList.remove('on'); requestAnimationFrame(sizeCanvas); return true; }
    if (sel) { sel = null; drawTimeline(); drawTools(); return true; }
    return false;
  };
  async function leave() {
    document.removeEventListener('keydown', onKey); ro.disconnect();
    engine.pause(); clearTimeout(saveT); await save(); engine.project = null;
    for (const id of [...engine.els.keys()]) engine._drop(id);
    for (const m of engine.media.values()) URL.revokeObjectURL(m.url);
    if (engine.ac) engine.ac.close();
    engine.destroy();
  }
  sizeCanvas(); changed();
  if (opts.start === 'gallery') setTimeout(() => addMedia('main'), 50);
  else if (opts.start === 'camera') setTimeout(shoot, 50);
  else if (opts.start === 'export') setTimeout(() => exportDialog(engine, P, () => { sizeCanvas(); drawTimeline(); }, media), 300);
  return { leave, onBack };
}
const clamp01 = (v) => Math.max(0, Math.min(1, v));
