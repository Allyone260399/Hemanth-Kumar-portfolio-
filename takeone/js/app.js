// TakeOne: app shell, home screen, new project, templates (with AI match), settings and navigation.
import { db, uid } from './db.js';
import { newProject, fmt, totalDuration, ASPECTS } from './model.js';
import { openEditor } from './editor.js';
import { h, ic, esc, toast, modal, confirmBox, prompt, closeSheet, saveBlob, shareBlob, menu, segmented } from './ui.js';
import { TEMPLATES, TEMPLATE_CATS, applyTemplate, tplThumb } from './templates.js';
import { importFile, pickFiles } from './media.js';
import { backupProject, restoreProject } from './backup.js';
import { analyse, rank } from './ai/picker.js';
import { LOOPS, renderSound, toWav } from './synth.js';

const root = document.getElementById('root');
let current = null;
const VERSION = '3.0';

const SKILLS = [
  ['anim', 'Motion', 'Keyframes for position, scale, rotation and opacity, speed ramps and reverse.', 'motion', '0:12'],
  ['cc', 'Captions', 'Auto captions from speech on the phone, plus SRT import and export.', 'captions', '0:18'],
  ['video', 'Videography', 'Shoot in the app with a thirds grid, zebras, a live histogram, exposure, zoom and torch.', 'videography', '0:09'],
  ['camera', 'Photography', 'Photos as clips with Ken Burns, freeze frames, and stills saved from any frame.', 'photography', '0:15'],
  ['split', 'Video editing', 'Multi-track timeline: trim, split, reorder, speed, transitions, titles, music and voiceover.', 'editing', '0:20'],
  ['fx', 'VFX', 'AI background remover, green screen, AI effects, glitch, RGB split, grain and vignette.', 'vfx', '0:10'],
  ['sun', 'Lighting', 'Exposure, highlights, shadows, white balance, auto light, scopes and 12 graded looks.', 'lighting', '0:14'],
  ['canvas', 'Design', 'Formats for Reels, Shorts, YouTube and feeds, 3D and neon titles, and 29 fonts.', 'design', '0:11'],
];
const ASPECT_NAMES = { '16:9': 'YouTube', '9:16': 'Reels Shorts', '1:1': 'Square', '4:5': 'Feed', '21:9': 'Cinema' };
const today = () => new Date().toLocaleDateString(undefined, { day: 'numeric', month: 'short' });
function ago(t) {
  const s = (Date.now() - t) / 1000;
  if (s < 90) return 'Edited just now';
  if (s < 3600) return `Edited ${Math.round(s / 60)} min ago`;
  if (s < 86400) return `Edited ${Math.round(s / 3600)}h ago`;
  if (s < 172800) return 'Edited yesterday';
  if (s < 7 * 86400) return `Edited ${Math.round(s / 86400)} days ago`;
  if (s < 14 * 86400) return 'Edited last week';
  return 'Edited ' + new Date(t).toLocaleDateString(undefined, { day: 'numeric', month: 'short' });
}
const busyBox = (msg) => { const b = h(`<div class="busy" role="status"><span class="spin"></span><b>${esc(msg)}</b></div>`); document.body.appendChild(b); return b; };
const view = { sort: localStorage.getItem('takeone.sort') || 'recent', layout: localStorage.getItem('takeone.layout') || 'grid', all: false };

/* ---------- home ---------- */
async function home() {
  closeSheet();
  current = null;
  const list = await db.all('projects');
  const sorted = list.sort(view.sort === 'name' ? (a, b) => a.name.localeCompare(b.name) : view.sort === 'oldest' ? (a, b) => a.updatedAt - b.updatedAt : (a, b) => b.updatedAt - a.updatedAt);
  root.innerHTML = '';
  const el = h(`<div class="home">
    <header class="home-top"><div class="brand"><span class="logo">${ic('logo-play')}</span><div><h1>TakeOne</h1><p>Shoot, cut, grade, export</p></div></div>
      <button class="round-btn" data-h="settings" aria-label="Settings">${ic('settings')}</button></header>
    <button class="new-proj"><span class="np-plus">${ic('plus22')}</span><span><b>New project</b><small>Start from your gallery or the camera</small></span></button>
    <div class="home-actions"><button class="pill-btn" data-h="tpl">${ic('looks18')} Start from a template</button><button class="pill-btn" data-h="restore">${ic('plus18')} Restore a backup</button></div>
    <div class="sec-row"><h2 class="sec">Projects · ${list.length}</h2>${list.length > 4 ? `<button class="link" data-h="all">${view.all ? 'Show less' : 'See all'}</button>` : ''}</div>
    ${list.length ? `<div class="proj-tools"><button class="chip-btn" data-h="sort">${{ recent: 'Recent first', oldest: 'Oldest first', name: 'Name A to Z' }[view.sort]} ${ic('chevdown')}</button><span class="seg-holder"></span></div>` : ''}
    <div class="projects ${view.layout}"></div>
    <h2 class="sec">What's inside</h2>
    <div class="skills">${SKILLS.map(([i, t, d, img, dur]) => `<article class="skill-card" data-skill="${img}">
      <div class="ex"><img src="img/examples/${img}.webp" alt="" loading="lazy"><span class="ex-badge">Example</span><button class="ex-play" aria-label="Play the ${esc(t)} example">${ic('play-card')}</button>
        <span class="ex-dur">${dur}</span><i class="ex-bar"><b></b></i><span class="ex-cap" hidden></span></div>
      <div class="sk-txt">${ic(i)}<div><b>${t}</b><p>${d}</p></div></div></article>`).join('')}</div>
    <p class="foot">Everything stays on this phone. Projects and media are saved in the app's storage, and nothing is uploaded.</p>
  </div>`);
  root.appendChild(el);
  const box = el.querySelector('.projects');
  const holder = el.querySelector('.seg-holder');
  if (holder) holder.appendChild(segmented([{ id: 'grid', html: ic('vgrid'), label: 'Grid' }, { id: 'list', html: ic('vlist'), label: 'List' }], view.layout, (v) => { view.layout = v; localStorage.setItem('takeone.layout', v); home(); }, { cls: 'icon-seg' }));
  if (!list.length) box.appendChild(h('<p class="empty">No projects yet. Tap New project to start editing.</p>'));
  for (const p of view.all ? sorted : sorted.slice(0, 4)) {
    const card = h(`<div class="proj" role="button" tabindex="0" aria-label="Open ${esc(p.name)}">
      <div class="proj-thumb" style="${p.thumb ? `background-image:url(${p.thumb})` : ''}">${p.thumb ? '' : ic('media')}<span class="bdg at-tl">${p.aspect}</span><span class="bdg at-br">${fmt(totalDuration(p))}</span></div>
      <div class="proj-meta"><div><b>${esc(p.name)}</b><small>${ago(p.updatedAt)}</small></div><button class="more-btn" aria-label="Project options">${ic('more16')}</button></div></div>`);
    card.onclick = (e) => { const m = e.target.closest('.more-btn'); if (m) projMenu(p, m); else open(p); };
    card.onkeydown = (e) => { if (e.key === 'Enter') open(p); };
    box.appendChild(card);
  }
  el.querySelector('.new-proj').onclick = create;
  el.querySelector('[data-h=tpl]').onclick = templatesPage;
  el.querySelector('[data-h=settings]').onclick = settings;
  const all = el.querySelector('[data-h=all]'); if (all) all.onclick = () => { view.all = !view.all; home(); };
  const sort = el.querySelector('[data-h=sort]');
  if (sort) sort.onclick = () => menu(sort, [['recent', 'Recent first'], ['oldest', 'Oldest first'], ['name', 'Name A to Z']].map(([id, label]) => ({ icon: 'flag', label, on: view.sort === id, fn: () => { view.sort = id; localStorage.setItem('takeone.sort', id); home(); } })));
  el.querySelector('[data-h=restore]').onclick = async () => {
    const [f] = await pickFiles('.takeone,application/octet-stream', false); if (!f) return;
    const busy = busyBox('Restoring…');
    try { const p = await restoreProject(f); busy.remove(); toast(`Restored ${p.name}`); home(); } catch (e) { busy.remove(); toast(e.message, 'error'); }
  };
  el.querySelectorAll('.skill-card').forEach(exampleCard);
}

// "What's inside" cards play a short animated example of the skill.
const CAPS = { motion: 'Keyframes: scale 100% → 130%', captions: 'this changed everything', videography: 'REC ● 4K 30', photography: 'Ken Burns · 3.0 s', editing: 'Split · Trim · Transition', vfx: 'AI cut-out · background blur', lighting: 'Auto light +0.6 EV', design: 'NEON TITLE' };
function exampleCard(card) {
  const ex = card.querySelector('.ex'), bar = card.querySelector('.ex-bar b'), cap = card.querySelector('.ex-cap'), btn = card.querySelector('.ex-play');
  let raf = 0, t0 = 0;
  const DUR = 4200;
  const stop = () => { cancelAnimationFrame(raf); raf = 0; ex.classList.remove('playing'); btn.innerHTML = ic('play-card'); btn.setAttribute('aria-label', 'Play the example'); };
  btn.onclick = () => {
    if (raf) { stop(); return; }
    ex.classList.add('playing'); cap.hidden = false; cap.textContent = CAPS[card.dataset.skill] || '';
    btn.innerHTML = ic('pause'); btn.setAttribute('aria-label', 'Pause the example');
    t0 = performance.now();
    const tick = (n) => { const k = Math.min(1, (n - t0) / DUR); bar.style.width = k * 100 + '%'; ex.style.setProperty('--k', k); if (k < 1) raf = requestAnimationFrame(tick); else { stop(); bar.style.width = '0'; } };
    raf = requestAnimationFrame(tick);
  };
}

/* ---------- new project ---------- */
function create() {
  let aspect = '9:16', res = 1920, fps = 30;
  const m = modal(`<div class="sheet-head"><h2>New project</h2><button class="round-btn sm" data-n aria-label="Close">${ic('close')}</button></div>
    <label class="lbl" for="np-name">Name</label><input id="np-name" class="field-in" value="My edit ${today()}" maxlength="80">
    <p class="lbl">Format</p>
    <div class="formats">${Object.keys(ASPECTS).map((a) => { const [w, hh] = ASPECTS[a]; const s = 34 / Math.max(w, hh);
      return `<button class="fmt-tile${a === aspect ? ' on' : ''}" data-a="${a}"><i class="ratio" style="width:${w * s}px;height:${hh * s}px"></i><b>${a}</b><small>${ASPECT_NAMES[a]}</small><span class="tick">${ic('check10')}</span></button>`; }).join('')}</div>
    <p class="lbl">Resolution</p><div data-seg="res"></div>
    <p class="lbl">Frame rate</p><div data-seg="fps"></div>
    <div class="row2 big"><button class="pill-btn primary" data-go="gallery">${ic('gallery')} From gallery</button><button class="pill-btn" data-go="camera">${ic('video')} Camera</button></div>`, { bottom: true, cls: 'np' });
  m.querySelector('[data-seg=res]').appendChild(segmented([{ id: 1280, name: '720p' }, { id: 1920, name: '1080p' }, { id: 3840, name: '4K' }], res, (v) => { res = v; }));
  m.querySelector('[data-seg=fps]').appendChild(segmented([24, 30, 60].map((f) => ({ id: f, name: f + ' fps' })), fps, (v) => { fps = v; }));
  m.querySelectorAll('.fmt-tile').forEach((b) => b.onclick = () => { m.querySelectorAll('.fmt-tile').forEach((x) => x.classList.toggle('on', x === b)); aspect = b.dataset.a; });
  m.querySelector('[data-n]').onclick = () => m.remove();
  m.querySelectorAll('[data-go]').forEach((b) => b.onclick = async () => {
    const p = newProject(m.querySelector('input').value.trim() || 'My edit', aspect);
    p.exportRes = res; p.fps = fps;
    await db.put('projects', p); m.remove(); open(p, { start: b.dataset.go });
  });
}

/* ---------- templates ---------- */
function templatesPage() {
  history.pushState({ page: 'templates' }, '');
  let cat = 'All', q = '', scores = null, picked = null;
  root.innerHTML = '';
  const el = h(`<div class="page tpl-page">
    <header class="page-top"><button class="round-btn" data-back aria-label="Back">${ic('back20')}</button><div><h1>Templates</h1><p>Pick a style, add your clips, done.</p></div></header>
    <label class="search-pill">${ic('search')}<input type="search" placeholder="Search templates" aria-label="Search templates"></label>
    <div class="ai-card"><span class="ai-ic">${ic('tr-ai')}</span><div><b>Let AI pick for you</b><p>Choose your clips and say what the video is about. AI watches them, finds the template that fits best and adds matching music.</p>
      <input class="field-in sm" placeholder="Optional: describe it, e.g. beach trip with friends" aria-label="Describe your video"><div class="row2"><button class="pill-btn primary" data-ai>${ic('gallery')} Choose clips</button></div></div></div>
    <div class="chips cat-chips"></div>
    <div class="tpl-list"></div></div>`);
  root.appendChild(el);
  el.querySelector('[data-back]').onclick = () => history.back();
  const list = el.querySelector('.tpl-list'), chipsBox = el.querySelector('.cat-chips');
  for (const c of TEMPLATE_CATS) {
    const b = h(`<button class="chip${c === cat ? ' on' : ''}">${c}</button>`);
    b.onclick = () => { cat = c; chipsBox.querySelectorAll('.chip').forEach((x) => x.classList.toggle('on', x === b)); draw(); };
    chipsBox.appendChild(b);
  }
  el.querySelector('.search-pill input').oninput = (e) => { q = e.target.value.trim().toLowerCase(); draw(); };
  const promptIn = el.querySelector('.ai-card input');
  el.querySelector('[data-ai]').onclick = async () => {
    const files = await pickFiles('video/*,image/*,audio/*', true); if (!files.length) return;
    const recs = await importAll(files); if (!recs.some((r) => r.kind !== 'audio')) { toast('Pick at least one video or photo.'); return; }
    const busy = busyBox('AI is watching your clips…');
    try { const A = await analyse(recs); scores = rank(A, promptIn.value); picked = recs; } finally { busy.remove(); }
    const best = scores[0];
    draw();
    aiResult(best, scores.slice(1, 3));
  };
  function aiResult(best, others) {
    const m = modal(`<div class="ai-res"><span class="ai-ic">${ic('tr-ai')}</span><h2>${esc(best.T.name)} fits best</h2>
      <p>${best.score}% match${best.why.length ? ': ' + esc(best.why.join(', ')) : ''}.</p>
      <label class="toggle"><input type="checkbox" checked><span>Add matching music</span></label>
      <div class="row2"><button class="pill-btn" data-n>See all</button><button class="pill-btn primary" data-y>Use ${esc(best.T.name)}</button></div>
      ${others.length ? `<p class="lbl">Also good</p>${others.map((o) => `<button class="alt" data-t="${o.T.id}"><b>${esc(o.T.name)}</b><span>${o.score}%</span></button>`).join('')}` : ''}</div>`);
    const music = () => m.querySelector('input').checked;
    m.querySelector('[data-n]').onclick = () => m.remove();
    m.querySelector('[data-y]').onclick = () => { m.remove(); use(best.T, picked, music()); };
    m.querySelectorAll('[data-t]').forEach((b) => b.onclick = () => { m.remove(); use(TEMPLATES.find((t) => t.id === b.dataset.t), picked, music()); });
  }
  function draw() {
    list.innerHTML = '';
    let items = TEMPLATES.filter((T) => (cat === 'All' || T.cat === cat) && (!q || (T.name + ' ' + T.tags + ' ' + T.desc).toLowerCase().includes(q)));
    if (scores) items = scores.map((s) => s.T).filter((T) => items.includes(T));
    if (!items.length) list.appendChild(h('<p class="empty">No templates match. Try another word.</p>'));
    for (const T of items) {
      const sc = scores && scores.find((s) => s.T === T), th = tplThumb(T);
      const row = h(`<div class="tpl-row">
        <button class="tpl-thumb" aria-label="Preview ${esc(T.name)}" style="${th ? `background-image:url(${th})` : `background:linear-gradient(160deg,${T.color[0]},${T.color[1]})`}">${th ? '' : `<em style="font-family:${fontFamily(T)}">${esc(T.texts[0].text.split('\n')[0])}</em>`}<span class="bdg at-tl">${T.aspect}</span><span class="tpl-play">${ic('play12')}</span></button>
        <div class="tpl-meta"><b>${esc(T.name)}</b><small>${T.clips} clips · ${fmt(T.len)}</small>${sc ? `<span class="match">${ic('tr-ai', 14)} ${sc.score}% match</span>` : ''}</div>
        <button class="use-btn">Use</button></div>`);
      row.querySelector('.use-btn').onclick = async () => {
        if (picked) { use(T, picked, true); return; }
        const recs = await chooseClips(); if (recs) use(T, recs, !recs.some((r) => r.kind === 'audio'));
      };
      row.querySelector('.tpl-thumb').onclick = () => previewTemplate(T, picked);
      list.appendChild(row);
    }
  }
  draw();
}
const fontFamily = (T) => ({ monoton: 'Monoton', pacifico: 'Pacifico', bebas: '"Bebas Neue"', marker: '"Permanent Marker"', cinzel: 'Cinzel', pixel: '"Press Start 2P"' }[T.texts[0].s.font] || 'Inter');
async function chooseClips() {
  const files = await pickFiles('video/*,image/*,audio/*', true); if (!files.length) return null;
  const recs = await importAll(files);
  if (!recs.some((r) => r.kind !== 'audio')) { toast('Pick at least one video or photo.'); return null; }
  return recs;
}
function previewTemplate(T, picked) {
  const th = tplThumb(T);
  const m = modal(`<div class="tpl-prev"><div class="tp-img" style="${th ? `background-image:url(${th})` : `background:linear-gradient(160deg,${T.color[0]},${T.color[1]})`}">${th ? '' : `<em style="font-family:${fontFamily(T)}">${esc(T.texts[0].text)}</em>`}</div>
    <h2>${esc(T.name)}</h2><p>${esc(T.desc)}</p><p class="muted">${T.aspect} · ${T.clips} clips · ${fmt(T.len)} · Music: ${esc((LOOPS.find((l) => l.id === T.music) || { name: 'none' }).name)}</p>
    <div class="row2"><button class="pill-btn" data-n>Close</button><button class="pill-btn primary" data-y>Use template</button></div></div>`);
  m.querySelector('[data-n]').onclick = () => m.remove();
  m.querySelector('[data-y]').onclick = async () => {
    m.remove();
    const recs = picked || await chooseClips(); if (recs) use(T, recs, !recs.some((r) => r.kind === 'audio'));
  };
}
async function importAll(files) {
  const busy = busyBox('Importing…'), recs = [];
  for (let i = 0; i < files.length; i++) { busy.querySelector('b').textContent = `Importing ${i + 1} of ${files.length}…`; try { recs.push(await importFile(files[i])); } catch (e) { toast(e.message, 'error'); } }
  busy.remove();
  return recs;
}
async function use(T, recs, withMusic) {
  let all = recs;
  if (withMusic && !recs.some((r) => r.kind === 'audio')) {
    const loop = LOOPS.find((l) => l.id === T.music);
    if (loop) {
      const busy = busyBox('Making the music…');
      try { const f = new File([toWav(await renderSound(loop))], `${loop.name}.wav`, { type: 'audio/wav' }); all = [...recs, await importFile(f)]; } catch (e) { console.warn(e); }
      busy.remove();
    }
  }
  const p = applyTemplate(T, all, `${T.name} ${today()}`);
  await db.put('projects', p);
  open(p, { replace: true });
}

/* ---------- project options ---------- */
function projMenu(p, anchor) {
  menu(anchor, [
    { icon: 'edit', label: 'Open', fn: () => open(p) },
    { icon: 'text', label: 'Rename', fn: async () => { const n = await prompt('Project name', p.name); if (n) { p.name = n; await db.put('projects', p); home(); } } },
    { icon: 'copy', label: 'Duplicate', fn: async () => { const c = { ...JSON.parse(JSON.stringify(p)), id: uid(), name: p.name + ' copy', updatedAt: Date.now() }; await db.put('projects', c); home(); } },
    { icon: 'sh-more', label: 'Share', fn: () => backup(p, true) },
    { icon: 'export', label: 'Export video', fn: () => open(p, { start: 'export' }) },
    { icon: 'file', label: 'Back up to a file', fn: () => backup(p) },
    '-',
    { icon: 'trash', label: 'Delete', danger: true, fn: async () => {
      if (await confirmBox(`"${p.name}" and its edits will be removed from this phone. This cannot be undone.`, 'Delete', { title: 'Delete project?' })) { await db.del('projects', p.id); await cleanMedia(); toast('Project deleted'); home(); }
    } },
  ]);
}
// Back up to Download/TakeOne, or share the backup file (to Drive, WhatsApp, another phone...).
async function backup(p, share) {
  const busy = busyBox('Packing the backup…');
  try {
    const b2 = await backupProject(p); busy.remove();
    const name = `${p.name.replace(/[^\w\- ]+/g, '') || 'TakeOne'}.takeone`;
    await (share ? shareBlob(b2, name, p.name) : saveBlob(b2, name));
  } catch (e) { busy.remove(); toast('Backup failed: ' + e.message, 'error'); }
}

// Remove imported files that no project uses any more.
async function cleanMedia() {
  const used = new Set();
  for (const p of await db.all('projects')) for (const c of [...p.main, ...p.overlay, ...p.audio]) {
    if (c.mediaId) used.add(c.mediaId); if (c.color && c.color.lut && c.color.lut.id) used.add(c.color.lut.id); if (c.bgRemove && c.bgRemove.imageId) used.add(c.bgRemove.imageId);
  }
  const all = await db.all('media');
  for (const m of all) if (!used.has(m.id) && m.kind !== 'lut') await db.del('media', m.id);
}

/* ---------- settings ---------- */
async function settings() {
  const est = navigator.storage && navigator.storage.estimate ? await navigator.storage.estimate().catch(() => null) : null;
  const projects = (await db.all('projects')).length, mediaN = (await db.all('media')).length;
  let hd = false; try { const c = await caches.open('takeone-models'); hd = !!(await c.keys()).length; } catch (e) { /* no cache api */ }
  const m = modal(`<div class="sheet-head"><h2>Settings</h2><button class="round-btn sm" data-n aria-label="Close">${ic('close')}</button></div>
    <div class="set-list">
      <p class="lbl">Storage</p>
      <div class="set-row">${ic('file')}<div><b>${projects} project${projects === 1 ? '' : 's'} · ${mediaN} file${mediaN === 1 ? '' : 's'}</b><small>${est ? `${(est.usage / 1e6).toFixed(0)} MB used on this phone` : 'Saved on this phone'}</small></div><button class="pill-btn sm" data-k="clean">Free up space</button></div>
      <p class="lbl">AI on this phone</p>
      <div class="set-row">${ic('mask')}<div><b>Background remover</b><small>People and objects models are built in. HD people model: ${hd ? 'downloaded' : 'downloads when first used (16 MB)'}</small></div>${hd ? '<button class="pill-btn sm" data-k="hd">Remove</button>' : ''}</div>
      <div class="set-row">${ic('wave')}<div><b>Noise remover</b><small>GTCRN and RNNoise speech models are built in and work offline</small></div></div>
      <div class="set-row">${ic('cc')}<div><b>Auto captions</b><small>The Whisper speech model downloads once, then works offline</small></div><button class="pill-btn sm" data-k="asr">Clear</button></div>
      <p class="lbl">About</p>
      <div class="set-row">${ic('logo-play')}<div><b>TakeOne ${VERSION}</b><small>Every feature is free. No account, no watermark, nothing uploaded.</small></div></div>
      <details class="set-row lic"><summary>${ic('info')}<div><b>Licences and credits</b><small>Open-source parts used by TakeOne</small></div></summary>
        <p>MediaPipe Tasks Vision and its segmentation models: Apache License 2.0, Google.<br>Web Noise Suppressor (GTCRN and RNNoise models): MIT and BSD licences.<br>Fonts: SIL Open Font License 1.1 (Permanent Marker: Apache 2.0), from Google Fonts. Full texts in fonts/LICENSES.txt.<br>Whisper speech recognition through Transformers.js: Apache 2.0 and MIT.<br>MP4 and WebM muxers: MIT.<br>Online music and sound effects: Creative Commons, through Openverse. Each track's own licence and credit line is shown when you add it.</p></details>
    </div>`, { bottom: true, cls: 'np' });
  m.querySelector('[data-n]').onclick = () => m.remove();
  m.addEventListener('click', async (e) => {
    const b = e.target.closest('[data-k]'); if (!b) return;
    if (b.dataset.k === 'clean') { await cleanMedia(); toast('Unused files removed'); m.remove(); }
    else if (b.dataset.k === 'hd') { await caches.delete('takeone-models'); toast('HD model removed'); m.remove(); }
    else if (b.dataset.k === 'asr') { for (const k of await caches.keys()) if (/transformers/i.test(k)) await caches.delete(k); toast('Speech model cache cleared'); }
  });
}

/* ---------- navigation ---------- */
async function open(p, opts = {}) {
  if (opts.replace && history.state && history.state.page) history.replaceState({ editor: p.id }, ''); else history.pushState({ editor: p.id }, '');
  current = await openEditor(root, p, async () => {
    if (history.state && history.state.editor) { history.back(); return; }
    const c = current; current = null; if (c) await c.leave(); home();
  }, opts);
}

// Android back button: close a panel or dialog first, then return to the project list.
window.addEventListener('popstate', async () => {
  const dlg = document.querySelector('.modal-bg, .pop-bg');
  if (current) {
    if (dlg) { dlg.remove(); history.pushState({ editor: 1 }, ''); return; }
    if (current.onBack({ preventDefault() {} })) { history.pushState({ editor: 1 }, ''); return; }
    const c = current; current = null; await c.leave(); home();
    return;
  }
  if (dlg) dlg.remove();
  if (root.querySelector('.tpl-page')) home();
});

if (navigator.storage && navigator.storage.persist) navigator.storage.persist().catch(() => {});
if ('serviceWorker' in navigator && location.protocol === 'https:' && !(window.Capacitor && window.Capacitor.isNativePlatform && window.Capacitor.isNativePlatform())) {
  navigator.serviceWorker.register('sw.js').catch(() => {});
}
window.addEventListener('unhandledrejection', (e) => { console.error(e.reason); });
home();
