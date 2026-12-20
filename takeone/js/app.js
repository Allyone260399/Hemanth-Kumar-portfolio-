// TakeOne: app shell, project list and navigation.
import { db } from './db.js';
import { newProject, fmt, totalDuration, ASPECTS } from './model.js';
import { openEditor } from './editor.js';
import { h, ic, esc, toast, modal, confirmBox, prompt, closeSheet } from './ui.js';

const root = document.getElementById('root');
let current = null;

const SKILLS = [
  ['camera', 'Videography', 'Shoot in the app with a thirds grid, zebras, a live histogram, exposure, zoom and torch.'],
  ['photo', 'Photography', 'Photos as clips with Ken Burns, freeze frames, and stills saved from any frame.'],
  ['split', 'Video editing', 'Multi-track timeline: trim, split, reorder, speed, transitions, titles, music and voiceover.'],
  ['fx', 'VFX', 'Green screen keying, picture in picture, blur, glitch, RGB split, grain and vignette.'],
  ['sun', 'Lighting', 'Exposure, highlights, shadows, white balance, auto light, scopes and 12 graded looks.'],
  ['canvas', 'Design', 'Formats for Reels, Shorts, YouTube and feeds, with title styles and lower thirds.'],
];

async function home() {
  closeSheet();
  current = null;
  const list = (await db.all('projects')).sort((a, b) => b.updatedAt - a.updatedAt);
  root.innerHTML = '';
  const el = h(`<div class="home">
    <header class="home-top"><div class="brand"><span class="logo">${ic('play')}</span><div><h1>TakeOne</h1><p>Shoot, cut, grade, export</p></div></div></header>
    <button class="new-proj">${ic('plus')}<span><b>New project</b><small>Start from your gallery or the camera</small></span></button>
    <h2 class="sec">Projects</h2>
    <div class="projects"></div>
    <h2 class="sec">What's inside</h2>
    <div class="skills">${SKILLS.map(([i, t, d]) => `<div class="skill-card">${ic(i)}<div><b>${t}</b><p>${d}</p></div></div>`).join('')}</div>
    <p class="foot muted small">Everything stays on this phone. Projects and media are saved in the app's storage, and nothing is uploaded.</p>
  </div>`);
  root.appendChild(el);
  const box = el.querySelector('.projects');
  if (!list.length) box.appendChild(h('<p class="muted empty">No projects yet. Create one to start editing.</p>'));
  for (const p of list) {
    const card = h(`<div class="proj" role="button" tabindex="0">
      <div class="proj-thumb" style="${p.thumb ? `background-image:url(${p.thumb})` : ''}">${p.thumb ? '' : ic('media')}<span>${fmt(totalDuration(p))}</span></div>
      <div class="proj-meta"><b>${esc(p.name)}</b><small>${p.aspect} · ${p.main.length} clip${p.main.length === 1 ? '' : 's'} · ${new Date(p.updatedAt).toLocaleDateString(undefined, { day: 'numeric', month: 'short' })}</small></div>
      <button class="iconbtn" aria-label="Project options">${ic('more')}</button></div>`);
    card.onclick = (e) => { if (e.target.closest('.iconbtn')) projMenu(p); else open(p); };
    card.onkeydown = (e) => { if (e.key === 'Enter') open(p); };
    box.appendChild(card);
  }
  el.querySelector('.new-proj').onclick = create;
}

function create() {
  const m = modal(`<h2>New project</h2>
    <label class="field"><span>Name</span><input value="My edit ${new Date().toLocaleDateString(undefined, { day: 'numeric', month: 'short' })}" maxlength="80"></label>
    <p class="field-label">Format</p>
    <div class="aspects">${Object.keys(ASPECTS).map((a) => { const [w, hh] = ASPECTS[a]; const s = 34 / Math.max(w, hh);
      return `<button class="aspect${a === '9:16' ? ' on' : ''}" data-a="${a}"><i style="width:${w * s}px;height:${hh * s}px"></i><span>${a}</span></button>`; }).join('')}</div>
    <div class="row end"><button class="btn" data-n>Cancel</button><button class="btn primary" data-y>Create</button></div>`);
  let aspect = '9:16';
  m.querySelectorAll('.aspect').forEach((b) => b.onclick = () => { m.querySelectorAll('.aspect').forEach((x) => x.classList.remove('on')); b.classList.add('on'); aspect = b.dataset.a; });
  m.querySelector('[data-n]').onclick = () => m.remove();
  m.querySelector('[data-y]').onclick = async () => {
    const p = newProject(m.querySelector('input').value.trim() || 'My edit', aspect);
    await db.put('projects', p); m.remove(); open(p);
  };
}

function projMenu(p) {
  const m = modal(`<h2>${esc(p.name)}</h2><div class="menu">
    <button data-k="open">${ic('edit')} Open</button><button data-k="rename">${ic('text')} Rename</button>
    <button data-k="dup">${ic('copy')} Duplicate</button><button data-k="del" class="danger">${ic('trash')} Delete</button></div>`);
  m.addEventListener('click', async (e) => {
    const b = e.target.closest('[data-k]'); if (!b) return; m.remove();
    const k = b.dataset.k;
    if (k === 'open') open(p);
    else if (k === 'rename') { const n = await prompt('Project name', p.name); if (n) { p.name = n; await db.put('projects', p); home(); } }
    else if (k === 'dup') { const c = { ...JSON.parse(JSON.stringify(p)), id: Math.random().toString(36).slice(2, 12), name: p.name + ' copy', updatedAt: Date.now() }; await db.put('projects', c); home(); }
    else if (k === 'del' && await confirmBox(`Delete "${p.name}"? This cannot be undone.`)) { await db.del('projects', p.id); await cleanMedia(); toast('Project deleted'); home(); }
  });
}

// Remove imported files that no project uses any more.
async function cleanMedia() {
  const used = new Set();
  for (const p of await db.all('projects')) for (const c of [...p.main, ...p.overlay, ...p.audio]) used.add(c.mediaId);
  const all = await db.all('media');
  for (const m of all) if (!used.has(m.id)) await db.del('media', m.id);
}

async function open(p) {
  history.pushState({ editor: p.id }, '');
  current = await openEditor(root, p, async () => {
    if (history.state && history.state.editor) { history.back(); return; }
    const c = current; current = null; if (c) await c.leave(); home();
  });
}

// Android back button: close a panel first, then return to the project list.
window.addEventListener('popstate', async () => {
  if (current) {
    if (current.onBack({ preventDefault() {} })) { history.pushState({ editor: 1 }, ''); return; }
    const c = current; current = null; await c.leave(); home();
  }
});

if (navigator.storage && navigator.storage.persist) navigator.storage.persist().catch(() => {});
if ('serviceWorker' in navigator && location.protocol === 'https:' && !(window.Capacitor && window.Capacitor.isNativePlatform && window.Capacitor.isNativePlatform())) {
  navigator.serviceWorker.register('sw.js').catch(() => {});
}
window.addEventListener('unhandledrejection', (e) => { console.error(e.reason); });
home();
