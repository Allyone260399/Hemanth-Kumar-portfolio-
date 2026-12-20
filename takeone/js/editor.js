// The editor: preview, transport, multi-track timeline and the tool panels.
import { db } from './db.js';
import { Engine } from './engine.js';
import { importFile, pickFiles } from './media.js';
import { openCamera, recordVoice } from './camera.js';
import { exportDialog } from './export.js';
import { drawScopes } from './scopes.js';
import { h, ic, esc, toast, sheet, closeSheet, slider, chips, prompt, confirmBox, saveBlob, isNative } from './ui.js';
import { layoutMain, totalDuration, clipLen, outputSize, fmt, mainClip, overlayClip, textClip, audioClip,
  LOOKS, TRANSITIONS, FONTS, TEXT_ANIMS, ASPECTS, GRADE, FX } from './model.js';

const ROW = { main: 58, overlay: 40, text: 32, audio: 40 };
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
        <button class="btn primary sm" data-a="export">${ic('export')} Export</button>
      </div>
    </header>
    <div class="stage"><div class="frame"><canvas class="view"></canvas><div class="guides" hidden></div><div class="safe" hidden></div><canvas class="scope" width="200" height="90" hidden></canvas><div class="empty-hint" hidden>Tap <b>Media</b> or <b>Camera</b> to start your edit</div></div></div>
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
  const P = project;
  const media = new Map();
  for (const id of new Set([...P.main, ...P.overlay, ...P.audio].map((c) => c.mediaId))) {
    const r = await db.get('media', id); if (r) { media.set(id, r); engine.addMedia(r); }
  }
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
      ruler.appendChild(h(`<span style="left:${pad + t * pps}px">${fmt(t)}</span>`));
    }
    inner.appendChild(ruler);
    let top = 22;
    for (const track of ['main', 'overlay', 'text', 'audio']) {
      const row = h(`<div class="trk trk-${track}" style="top:${top}px;height:${ROW[track]}px"><span class="trk-label">${LABEL[track]}</span></div>`);
      inner.appendChild(row);
      if (track === 'main') {
        const L = layoutMain(P);
        L.forEach((e) => row.appendChild(clipEl('main', e.clip, e.start, e.end - e.start, pad)));
        L.forEach((e, i) => {
          if (i === 0) return;
          const t = e.clip.transition, x = pad + (e.start + e.tin / 2) * pps;
          const b = h(`<button class="tr-btn${t.type !== 'none' ? ' on' : ''}" style="left:${x}px" aria-label="Transition into clip ${i + 1}: ${t.type}">${t.type === 'none' ? '+' : '⧓'}</button>`);
          b.onclick = (ev) => { ev.stopPropagation(); select('main', e.clip.id); transitionPanel(e.clip); };
          row.appendChild(b);
        });
        if (!L.length) row.appendChild(h(`<button class="trk-add" style="left:${pad}px" data-add="main">${ic('plus')} Add video or photos</button>`));
      } else {
        for (const c of P[track]) row.appendChild(clipEl(track, c, c.start, track === 'text' ? c.duration : clipLen(c), pad));
      }
      top += ROW[track] + 6;
    }
    inner.style.height = top + 'px';
    scrollToTime();
  }
  function pickStep(p) { for (const s of [0.5, 1, 2, 5, 10, 15, 30, 60, 120]) if (s * p >= 70) return s; return 300; }

  function clipEl(track, c, start, len, pad) {
    const w = Math.max(6, len * pps);
    const isSel = sel && sel.id === c.id;
    const m = c.mediaId ? media.get(c.mediaId) : null;
    const e = h(`<div class="clip clip-${track}${isSel ? ' sel' : ''}${c.voice ? ' voice' : ''}" data-id="${c.id}" style="left:${pad + start * pps}px;width:${w}px"></div>`);
    if (track === 'main' || track === 'overlay') {
      const strip = h('<div class="thumbs"></div>');
      const tw = ROW[track] * 16 / 9, n = Math.max(1, Math.ceil(w / tw));
      if (m && m.thumbs.length) for (let i = 0; i < Math.min(n, 60); i++) {
        let idx = 0;
        if (c.kind === 'video') { const src = c.in + ((i + .5) * tw / pps) * c.speed; idx = Math.min(m.thumbs.length - 1, Math.max(0, Math.floor(src / m.duration * m.thumbs.length))); }
        strip.appendChild(h(`<img alt="" src="${m.thumbs[idx]}" style="width:${tw}px">`));
      }
      e.appendChild(strip);
      const badges = [];
      if (c.speed && c.speed !== 1) badges.push(c.speed + '×');
      if (c.look && c.look.id !== 'none') badges.push(LOOKS.find((l) => l.id === c.look.id).name);
      if (c.key && c.key.on) badges.push('Key');
      if (c.muted) badges.push('Muted');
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
      e.appendChild(h(`<span class="tx">${ic(c.voice ? 'mic' : 'music')} ${esc(m ? m.name : 'Audio')}</span>`));
    }
    if (isSel) {
      e.appendChild(h('<span class="hdl l" data-h="l" aria-label="Trim start"></span>'));
      e.appendChild(h('<span class="hdl r" data-h="r" aria-label="Trim end"></span>'));
    }
    e.addEventListener('pointerdown', (ev) => clipPointer(ev, track, c));
    return e;
  }

  // Tap to select. On a selected clip, drag the handles to trim, or drag the body to move (not on the main track).
  function clipPointer(ev, track, c) {
    const hdl = ev.target.dataset && ev.target.dataset.h;
    const isSel = sel && sel.id === c.id;
    if (!isSel) {
      const x0 = ev.clientX, y0 = ev.clientY;
      const up = (e2) => { window.removeEventListener('pointerup', up); if (Math.hypot(e2.clientX - x0, e2.clientY - y0) < 8) select(track, c.id); };
      window.addEventListener('pointerup', up);
      return;
    }
    if (!hdl && track === 'main') return;
    ev.preventDefault(); ev.stopPropagation();
    const target = ev.currentTarget; target.setPointerCapture(ev.pointerId);
    const x0 = ev.clientX, orig = JSON.parse(JSON.stringify(c));
    const m = c.mediaId ? media.get(c.mediaId) : null, maxSrc = m && c.kind !== 'image' ? m.duration : Infinity;
    let moved = false;
    const move = (e2) => {
      const dt = (e2.clientX - x0) / pps;
      if (Math.abs(e2.clientX - x0) > 3) moved = true;
      Object.assign(c, JSON.parse(JSON.stringify(orig)));
      const sp = c.speed || 1;
      if (track === 'text') {
        if (hdl === 'l') { const d = Math.min(dt, orig.duration - .3); c.start = Math.max(0, orig.start + d); c.duration = orig.duration - (c.start - orig.start); }
        else if (hdl === 'r') c.duration = Math.max(.3, orig.duration + dt);
        else c.start = Math.max(0, orig.start + dt);
      } else if (c.kind === 'image') {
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
      if (hdl === 'l' && track === 'main') { const L = layoutMain(P).find((x) => x.clip === c); if (L) engine.seek(L.start); }
      else if (hdl === 'r') engine.seek((track === 'main' ? layoutMain(P).find((x) => x.clip === c).end : (c.start + (track === 'text' ? c.duration : clipLen(c)))) - 0.01);
      live();
    };
    const up = () => { target.removeEventListener('pointermove', move); target.removeEventListener('pointerup', up); target.removeEventListener('pointercancel', up); if (moved) commit(); };
    target.addEventListener('pointermove', move); target.addEventListener('pointerup', up); target.addEventListener('pointercancel', up);
  }

  inner.addEventListener('click', (e) => {
    const add = e.target.closest('[data-add]');
    if (add) { addMedia('main'); return; }
    if (!e.target.closest('.clip') && !e.target.closest('.tr-btn') && sel) { sel = null; closeSheet(); drawTimeline(); drawTools(); }
  });

  // Pinch to zoom the timeline.
  const pts = new Map(); let pinch0 = 0, pps0 = pps;
  scroller.addEventListener('pointerdown', (e) => { if (e.pointerType === 'touch') pts.set(e.pointerId, e.clientX); if (pts.size === 2) { const [a, b] = [...pts.values()]; pinch0 = Math.abs(a - b); pps0 = pps; } });
  scroller.addEventListener('pointermove', (e) => {
    if (!pts.has(e.pointerId)) return; pts.set(e.pointerId, e.clientX);
    if (pts.size === 2 && pinch0 > 20) { const [a, b] = [...pts.values()]; zoomTo(pps0 * Math.abs(a - b) / pinch0); }
  });
  const pend = (e) => { pts.delete(e.pointerId); };
  scroller.addEventListener('pointerup', pend); scroller.addEventListener('pointercancel', pend);
  scroller.addEventListener('wheel', (e) => { if (e.ctrlKey || e.metaKey) { e.preventDefault(); zoomTo(pps * (e.deltaY < 0 ? 1.15 : 1 / 1.15)); } }, { passive: false });
  function zoomTo(v) { pps = Math.max(8, Math.min(400, v)); drawTimeline(); }

  function select(track, id) {
    if (engine.playing) { engine.pause(); updateTime(); }
    sel = { track, id }; closeSheet(); drawTimeline(); drawTools();
    if (track === 'text') textPanel(find('text', id));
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
        tool('music', 'Audio', () => addMedia('audio')), tool('mic', 'Voiceover', voice), tool('layers', 'Overlay', () => addMedia('overlay')),
        tool('canvas', 'Canvas', canvasPanel), tool('sun', 'Grade all', () => gradeAllPanel()));
      return;
    }
    const t = sel.track;
    if (t === 'main' || t === 'overlay') {
      add(tool('split', 'Split', split), tool('sun', 'Adjust', () => adjustPanel(c)), tool('looks', 'Looks', () => looksPanel(c)), tool('fx', 'Effects', () => fxPanel(c)));
      if (t === 'overlay') add(tool('key', 'Green screen', () => keyPanel(c)));
      add(tool('crop', 'Transform', () => transformPanel(c)));
      if (c.kind === 'video') add(tool('speed', 'Speed', () => speedPanel(c)), tool('volume', 'Volume', () => volumePanel(c)));
      else add(tool('dur', 'Duration', () => durationPanel(c)));
      if (t === 'main') {
        const i = P.main.indexOf(c);
        add(tool('transition', 'Transition', () => transitionPanel(c), { disabled: i === 0 }));
        if (c.kind === 'video') add(tool('freeze', 'Freeze frame', freeze));
        add(tool('left', 'Move left', () => moveMain(-1), { disabled: i === 0 }), tool('right', 'Move right', () => moveMain(1), { disabled: i === P.main.length - 1 }));
      }
    } else if (t === 'text') {
      add(tool('edit', 'Edit', () => textPanel(c)), tool('split', 'Split', split));
    } else if (t === 'audio') {
      add(tool('split', 'Split', split), tool('volume', 'Volume', () => volumePanel(c)));
    }
    add(tool('copy', 'Duplicate', duplicate), tool('trash', 'Delete', remove, { danger: true }));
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
    const b = JSON.parse(JSON.stringify(c)); b.id = Math.random().toString(36).slice(2, 10);
    if (tr === 'text' || c.kind === 'image') { c.duration = local; b.duration = len - local; }
    else { const s = c.in + local * c.speed; c.out = s; b.in = s; }
    if (tr !== 'main') b.start = c.start + local; else b.transition = { type: 'none', dur: .5 };
    const arr = P[tr]; arr.splice(arr.indexOf(c) + 1, 0, b);
    sel = { track: tr, id: b.id };
    commit();
  }
  function duplicate() {
    const c = selected(); if (!c) return;
    const b = JSON.parse(JSON.stringify(c)); b.id = Math.random().toString(36).slice(2, 10);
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
      const s = c.in + local * c.speed; c.out = s; b.in = s; b.transition = { type: 'none', dur: .5 };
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
  function speedPanel(c) {
    const body = h('<div></div>');
    const keepEnd = (v) => { c.speed = v; };
    const s = S({ label: 'Speed', min: .25, max: 4, step: .05, get: () => c.speed, set: (v) => { keepEnd(v); live(); }, fmt: (v) => v.toFixed(2) + '×', def: 1 });
    body.appendChild(chips([.25, .5, .75, 1, 1.5, 2, 3, 4].map((v) => ({ id: v, name: v + '×' })), c.speed, (v) => { keepEnd(v); s.refresh(); live(); commit(); }));
    body.appendChild(s);
    body.appendChild(h('<p class="muted small">Slow motion looks smoothest on footage shot at 60 fps or higher.</p>'));
    sheet('Speed', body);
  }
  function volumePanel(c) {
    const body = h('<div></div>');
    body.appendChild(S({ label: 'Volume', min: 0, max: 2, get: () => c.volume, set: (v) => { c.volume = v; }, fmt: pct, def: 1 }));
    if (sel.track === 'audio') {
      body.appendChild(S({ label: 'Fade in', min: 0, max: 5, step: .1, get: () => c.fadeIn, set: (v) => { c.fadeIn = v; }, fmt: (v) => v.toFixed(1) + ' s' }));
      body.appendChild(S({ label: 'Fade out', min: 0, max: 5, step: .1, get: () => c.fadeOut, set: (v) => { c.fadeOut = v; }, fmt: (v) => v.toFixed(1) + ' s' }));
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

  /* ---------- preview gestures ---------- */
  const pp = new Map(); let g0 = null, tapStart = null;
  function visualTarget() {
    const c = selected(); if (!c) return null;
    if (sel.track === 'text') return { c, kind: 'text' };
    if (sel.track === 'main' || sel.track === 'overlay') return { c, kind: 'layer' };
    return null;
  }
  frameBox.addEventListener('pointerdown', (e) => {
    frameBox.setPointerCapture(e.pointerId);
    const r = frameBox.getBoundingClientRect();
    pp.set(e.pointerId, [(e.clientX - r.left) / r.width, (e.clientY - r.top) / r.height]);
    if (pp.size === 1) tapStart = { x: e.clientX, y: e.clientY, t: Date.now() };
    const v = visualTarget(); if (!v) return;
    const [a, b] = [...pp.values()];
    g0 = { pts: [...pp.values()].map((p) => [...p]), c: JSON.parse(JSON.stringify(v.c)), dist: b ? Math.hypot(a[0] - b[0], a[1] - b[1]) : 0 };
  });
  frameBox.addEventListener('pointermove', (e) => {
    if (!pp.has(e.pointerId)) return;
    const r = frameBox.getBoundingClientRect();
    pp.set(e.pointerId, [(e.clientX - r.left) / r.width, (e.clientY - r.top) / r.height]);
    const v = visualTarget(); if (!v || !g0) return;
    const cur = [...pp.values()];
    if (cur.length === 1 && g0.pts.length === 1) {
      const dx = cur[0][0] - g0.pts[0][0], dy = cur[0][1] - g0.pts[0][1];
      if (v.kind === 'text') { v.c.x = clamp01(g0.c.x + dx); v.c.y = clamp01(g0.c.y + dy); }
      else { v.c.transform.x = g0.c.transform.x + dx; v.c.transform.y = g0.c.transform.y + dy; }
      engine.invalidate();
    } else if (cur.length === 2 && g0.dist) {
      const k = Math.hypot(cur[0][0] - cur[1][0], cur[0][1] - cur[1][1]) / g0.dist;
      if (v.kind === 'text') v.c.size = Math.max(2, Math.min(25, g0.c.size * k));
      else v.c.transform.scale = Math.max(.1, Math.min(4, g0.c.transform.scale * k));
      engine.invalidate();
    }
  });
  const pup = (e) => {
    if (!pp.has(e.pointerId)) return;
    const p = pp.get(e.pointerId); pp.delete(e.pointerId);
    if (picking) { picking(p[0], p[1]); tapStart = null; return; }
    if (tapStart && Math.hypot(e.clientX - tapStart.x, e.clientY - tapStart.y) < 8 && Date.now() - tapStart.t < 350 && !pp.size) togglePlay();
    else if (g0) commit();
    tapStart = null;
    if (!pp.size) g0 = null; else { const v = visualTarget(); if (v) g0 = { pts: [...pp.values()].map((x) => [...x]), c: JSON.parse(JSON.stringify(v.c)), dist: 0 }; }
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
    else if (a === 'zebra') { engine.zebra = !engine.zebra; b.classList.toggle('on', engine.zebra); engine.invalidate(); }
    else if (a === 'grid') { flags.grid = !flags.grid; b.classList.toggle('on', flags.grid); q('.guides').hidden = q('.safe').hidden = !flags.grid; }
    else if (a === 'scope') {
      // off -> histogram -> waveform -> off
      if (!flags.scope) { flags.scope = true; flags.scopeMode = 'histo'; } else if (flags.scopeMode === 'histo') flags.scopeMode = 'wave'; else flags.scope = false;
      b.classList.toggle('on', flags.scope); b.title = flags.scope ? (flags.scopeMode === 'histo' ? 'Histogram (tap for waveform)' : 'Waveform (tap to hide)') : 'Histogram and waveform';
      q('.scope').hidden = !flags.scope; engine.invalidate();
    }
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
