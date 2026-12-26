/* Greycard: home screen, open/save, undo history and the editor shell. */
import { newDoc, clone, uid, styleOf, STYLE } from './doc.js';
import { Renderer, mk, MAX_AREA, TEXT_FONTS } from './render.js';
import { icon } from './icons.js';
import { el, btn, chips } from './controls.js';
import { TOOLS, isUsed } from './tools.js';
import { Stage } from './stage.js';
import * as db from './db.js';
import * as io from './native.js';
import { findSubject } from './subject.js';
import { samplePhoto } from './sample.js';

const $ = (s) => document.querySelector(s);
const home = $('#home'), editor = $('#editor'), bar = $('#bar'), panel = $('#panel'), rail = $('#rail');

let toastT;
export function toast(msg, ms = 2600) { const t = $('#toast'); t.textContent = msg; t.classList.add('on'); clearTimeout(toastT); toastT = setTimeout(() => t.classList.remove('on'), ms); }
async function busy(msg, fn) { const b = $('#busy'); b.firstElementChild.textContent = msg; b.hidden = false; await new Promise((r) => requestAnimationFrame(() => setTimeout(r, 0))); try { return await fn(); } finally { b.hidden = true; } }
/* Bottom sheet. build gets a close(value) function; resolves with that value, or undefined when dismissed. */
export function sheet(title, build) {
  return new Promise((res) => {
    const d = el('dialog', { 'aria-label': title }); let val; const close = (v) => { val = v; d.close(); };
    d.append(el('h2', {}, title), ...build(close)); d.addEventListener('close', () => { d.remove(); res(val); }); d.addEventListener('click', (e) => { if (e.target === d) { const r = d.getBoundingClientRect(); if (e.clientY < r.top || e.clientY > r.bottom || e.clientX < r.left || e.clientX > r.right) close(); } });
    document.body.append(d); d.showModal();
  });
}

/* A: everything the tools and the stage need. */
export const A = {
  doc: newDoc(), hist: [], hi: 0, tool: null, ui: {}, stage: null, r: null, toast, sheet,
  redraw() { A.stage.dirty(); },
  commit() { // one undo step; call when a change is finished
    const s = JSON.stringify(A.doc); if (s === A.hist[A.hi]) return;
    A.hist.length = A.hi + 1; A.hist.push(s); if (A.hist.length > 80) A.hist.shift(); A.hi = A.hist.length - 1; A.changed();
  },
  step(d) { const i = A.hi + d; if (i < 0 || i >= A.hist.length) return; A.hi = i; A.doc = JSON.parse(A.hist[i]); A.changed(); A.panel(); A.redraw(); },
  changed() { drawBar(); marks(); clearTimeout(A.saveT); A.saveT = setTimeout(() => store().catch(saveFailed), 700); },
  panel() {
    const t = TOOLS.find((x) => x.id === A.tool); panel.replaceChildren(); A.stage.mode = t && t.stage ? t.stage(A) : null;
    if (t) { panel.style.setProperty('--key', t.c); panel.append(...[t.panel(A)].flat().filter(Boolean)); }
  },
  open(id) { // switch tool
    A.tool = id; A.ui.pick = false; for (const b of rail.children) b.setAttribute('aria-pressed', String(b.dataset.id === id));
    A.stage.reset(); A.panel(); A.redraw(); const b = rail.querySelector(`[data-id=${id}]`); if (b) b.scrollIntoView({ block: 'nearest', inline: 'center', behavior: 'smooth' });
  },
  /* Work out where the subject is, once per photo. */
  async needSubject() {
    if (A.r.subject) return true;
    try { A.r.subject = await busy('Finding the subject', () => findSubject(A.r.src)); } catch (e) { console.error(e); toast('Subject selection could not start. Close other apps and try again, or use the brush.', 5000); return false; }
    if (!A.r.subject) toast('No clear person, animal or object found. Use the brush instead.', 4500); return !!A.r.subject;
  },
  /* Add a photo as a layer on top. */
  addLayer() {
    pickFile(false, async (f) => {
      const L = { id: uid(), img: uid(), rot: 0, op: 100, blend: 'source-over', cut: false, flip: false, shadow: false, behind: false, strokes: [] }, owner = A.id;
      await busy('Opening', async () => {
        let c; try { c = await decode(f, 5.8e6, true); } catch { toast(CANNOT, 5000); return; } A.r.images.set(L.img, { c, matte: null });
        try { if (owner) await db.putPhoto(`${owner}/${L.img}`, f); } catch { saveFailed(); }
        const s = A.stage, r = s.rect(), q = s.toPhoto({ x: r.x + r.w / 2, y: r.y + r.h / 2 }); Object.assign(L, { x: q.x, y: q.y, w: Math.min(r.w * .6, r.h * .6 * c.width / c.height) / s.ps }); A.doc.layers.push(L); A.ui.ly = L.id; A.ui.rub = false; A.commit(); A.panel(); A.redraw();
      });
    });
  },
  async cutLayer(L) { // find the subject in a layer's own photo
    const im = A.r.images.get(L.img); if (!im) return false; if (im.matte) return true;
    try { im.matte = await busy('Finding the subject', () => findSubject(im.c)); } catch (e) { console.error(e); } if (!im.matte) toast('No clear subject found. Use Rub out instead.', 4500); return !!im.matte;
  },
  paste(s) { for (const k of STYLE) if (s[k]) A.doc[k] = clone(s[k]); A.commit(); A.panel(); A.redraw(); },
  presets() {
    const KEY = 'greycard-presets', read = () => { try { return JSON.parse(localStorage.getItem(KEY)) || []; } catch { return []; } }, write = (l) => { try { localStorage.setItem(KEY, JSON.stringify(l)); return true; } catch { toast('The preset could not be stored.'); return false; } };
    return sheet('My presets', (close) => {
      const box = el('div'), name = el('input', { type: 'text', 'aria-label': 'Preset name', placeholder: 'Name for these edits', maxlength: 40 });
      const draw = () => box.replaceChildren(...(read().length ? read().map((p, i) => el('div', { class: 'preset' }, btn('looks', p.name, () => { close(); A.paste(p.style); }), el('button', { type: 'button', class: 'ib', 'aria-label': `Delete ${p.name}`, html: icon('trash', 19), onclick: () => { const l = read(); l.splice(i, 1); write(l); draw(); } }))) : [el('p', {}, 'Save this photo’s look, light, colour, curves, grade and detail, then use them on any photo in one tap.')]));
      const add = () => { const n = name.value.trim(); if (!n) { name.focus(); return; } if (write([...read(), { name: n, style: styleOf(A.doc) }])) { name.value = ''; draw(); toast('Preset saved'); } };
      name.addEventListener('keydown', (e) => { if (e.key === 'Enter') add(); }); draw(); return [box, el('div', { class: 'newp' }, name, btn(null, 'Save', add, { cls: 'dark' }))];
    });
  },
  copyEdits() { try { localStorage.setItem('greycard-copy', JSON.stringify(styleOf(A.doc))); toast('Edits copied. Open another photo and choose Paste edits.'); A.panel(); } catch { toast('Could not copy the edits.'); } },
  copied() { try { return JSON.parse(localStorage.getItem('greycard-copy')); } catch { return null; } },
  // the photo with only its crop and turns, for hold-to-compare
  original() { const d = newDoc(); d.geo = A.doc.geo; return d; },
};

const saveFailed = () => toast('This edit could not be stored. The phone may be out of space. Save the photo now to keep it.', 6000);
async function store() {
  clearTimeout(A.saveT); if (!A.id) return; const id = A.id;
  const c = A.stage.thumb(360), x = c.getContext('2d'); x.setTransform(1, 0, 0, 1, 0, 0); x.globalCompositeOperation = 'destination-over'; x.fillStyle = '#fff'; x.fillRect(0, 0, c.width, c.height); x.globalCompositeOperation = 'source-over'; const thumb = c.toDataURL('image/jpeg', .8);
  await db.putEdit({ id, name: A.name, doc: clone(A.doc), thumb, updated: Date.now() });
}

function drawBar() {
  const b = (ic, label, fn, o = {}) => el('button', { type: 'button', class: 'ib', 'aria-label': label, disabled: o.off, onclick: fn, html: icon(ic, 23) });
  const cmp = b('compare', 'Hold to see the original'); const on = (v) => (e) => { e.preventDefault(); A.stage.compare = v; A.redraw(); };
  cmp.addEventListener('pointerdown', on(true)); for (const k of ['pointerup', 'pointerleave', 'pointercancel']) cmp.addEventListener(k, on(false));
  cmp.addEventListener('keydown', (e) => { if (e.key === ' ' && !e.repeat) on(true)(e); }); cmp.addEventListener('keyup', (e) => { if (e.key === ' ') on(false)(e); }); cmp.addEventListener('contextmenu', (e) => e.preventDefault());
  bar.replaceChildren(b('back', 'Back to your photos', goHome), el('div', { class: 'sp' }), b('undo', 'Undo', () => A.step(-1), { off: A.hi === 0 }), b('redo', 'Redo', () => A.step(1), { off: A.hi >= A.hist.length - 1 }), cmp, el('button', { type: 'button', class: 'save', onclick: exportSheet }, 'Save'));
}
function drawRail() { rail.replaceChildren(...TOOLS.map((t) => el('button', { type: 'button', class: 'tool', 'data-id': t.id, 'aria-pressed': 'false', style: `--c:${t.c};--on:${t.on || '#fff'}`, onclick: () => A.open(t.id) }, el('i', { html: icon(t.id, 23) }), el('span', {}, t.name)))); }
function marks() { for (const b of rail.children) b.classList.toggle('used', isUsed(b.dataset.id, A.doc)); }

/* Opening */
const CANNOT = 'This file could not be opened. Greycard reads JPEG, PNG, WebP and, on iPhone, HEIC photos.';
async function decode(blob, area = MAX_AREA, clear = false) {
  const url = URL.createObjectURL(blob);
  try {
    const im = new Image(); im.src = url; await im.decode(); const w = im.naturalWidth, h = im.naturalHeight; if (!w || !h) throw new Error('empty');
    const k = Math.min(1, Math.sqrt(area / (w * h)) * .9999, A.r.gl.max / Math.max(w, h)), c = mk(Math.floor(w * k), Math.floor(h * k)), x = c.getContext('2d');
    if (!clear) { x.fillStyle = '#fff'; x.fillRect(0, 0, c.width, c.height); } x.imageSmoothingQuality = 'high'; x.drawImage(im, 0, 0, c.width, c.height); c.reduced = k < 1; return c;
  } finally { URL.revokeObjectURL(url); }
}
function engine() { if (A.r) return true; try { A.r = new Renderer(); A.r.gl.onrestore = () => A.redraw(); return true; } catch (e) { console.error(e); toast('Greycard needs WebGL 2. Update your browser or Android System WebView, then try again.', 7000); return false; } }
async function openPhoto(blob, name, saved) {
  if (!engine()) return;
  await busy('Opening', async () => {
    let c; try { c = await decode(blob); } catch { toast(CANNOT, 5000); return; }
    A.id = saved ? saved.id : uid(); A.name = name; A.doc = saved ? { ...newDoc(), ...clone(saved.doc) } : newDoc(); A.hist = [JSON.stringify(A.doc)]; A.hi = 0; A.ui = {};
    A.r.setSource(c);
    for (const L of A.doc.layers) if (!A.r.images.has(L.img)) { try { A.r.images.set(L.img, { c: await decode(await db.getPhoto(`${A.id}/${L.img}`), 5.8e6, true), matte: null }); } catch { toast('A layer’s photo is missing from the phone.', 4000); } }
    try { if (A.doc.cut.on || A.doc.locals.some((l) => l.type === 'subject')) A.r.subject = await findSubject(c); for (const L of A.doc.layers) { const im = A.r.images.get(L.img); if (L.cut && im && !im.matte) im.matte = await findSubject(im.c); } } catch (e) { console.error(e); toast('Subject selection could not start, so parts of this edit are not shown.', 5000); }
    home.hidden = true; editor.hidden = false; A.stage.fresh(); drawBar(); marks(); await Promise.all(TEXT_FONTS.map((f) => document.fonts.load(`${f.css} 20px ${f.id}`))).catch(() => {}); A.open('looks');
    if (c.reduced) toast(`Large photo: editing at ${(c.width * c.height / 1e6).toFixed(0)} megapixels`);
    if (!saved) { try { await db.putPhoto(A.id, blob); await store(); if (navigator.storage && navigator.storage.persist) navigator.storage.persist(); } catch { db.removeEdit(A.id).catch(() => {}); A.id = null; saveFailed(); } }
  });
}
const chooseFile = (camera) => pickFile(camera, (f) => openPhoto(f, (f.name || 'Photo').replace(/\.[^.]+$/, '')));
function pickFile(camera, got) {
  const i = el('input', { type: 'file', accept: 'image/*', capture: camera ? 'environment' : undefined, hidden: true });
  i.addEventListener('change', () => { const f = i.files[0]; i.remove(); if (f) got(f); }); i.addEventListener('cancel', () => i.remove()); document.body.append(i); i.click();
}

/* Home */
async function goHome() {
  if (!editor.hidden && A.saveT) await store().catch(saveFailed);
  A.id = null; A.saveT = 0; editor.hidden = true; home.hidden = false; await drawHome(); home.querySelector('button').focus({ preventScroll: true });
}
async function drawHome() {
  let list = []; try { list = await db.allEdits(); } catch { toast('Private browsing: edits will not be kept after you close this page.'); }
  const day = (t) => new Date(t).toLocaleDateString(undefined, { day: 'numeric', month: 'short', year: new Date(t).getFullYear() === new Date().getFullYear() ? undefined : 'numeric' });
  home.replaceChildren(
    el('div', { class: 'hero' }, el('h1', {}, 'Greycard'), el('p', {}, 'Edit photos on your phone. Your original is never changed, and nothing is uploaded.'),
      el('div', { class: 'go' }, btn('image', 'Open photo', () => chooseFile()), btn('camera', 'Take photo', () => chooseFile(true))),
      el('div', { class: 'strip', 'aria-hidden': 'true' }, ...TOOLS.map((t) => el('i', { style: `--c:${t.c}` })))),
    el('h2', {}, 'Your edits'),
    list.length ? el('div', { class: 'sheet' }, ...list.map((e) => el('div', { class: 'shot' },
      el('button', { type: 'button', class: 'open', onclick: () => reopen(e) }, el('img', { src: e.thumb, alt: '', loading: 'lazy' }), el('b', {}, e.name), el('small', {}, day(e.updated))),
      el('button', { type: 'button', class: 'del', 'aria-label': `Remove ${e.name}`, html: icon('trash', 19), onclick: () => remove(e) }))))
      : el('div', { class: 'none' }, el('p', {}, 'Photos you open are listed here, so you can come back and change any edit later.'), btn('looks', 'Try a sample photo', async () => openPhoto(await busy('Drawing the sample', samplePhoto), 'Lake sample'))));
}
async function reopen(e) { const p = await db.getPhoto(e.id).catch(() => null); if (p) openPhoto(p, e.name, e); else toast('The photo for this edit is missing from the phone.'); }
async function remove(e) {
  const ok = await sheet('Remove this edit?', (close) => [el('p', {}, `“${e.name}” and its edits will be removed from Greycard. Photos in your gallery are not touched.`), el('div', { class: 'two' }, btn(null, 'Keep', () => close()), btn(null, 'Remove', () => close(true), { cls: 'red' }))]);
  if (ok) { await db.removeEdit(e.id).catch(() => toast('Could not remove it. Try again.')); drawHome(); }
}

/* Saving a finished picture */
const out = { type: 'image/jpeg', q: .92, scale: 1 };
function exportSheet() {
  return sheet('Save photo', (close) => {
    const body = el('div'), full = A.r.exportSize(A.doc), L = Math.max(full.w, full.h), sizes = [{ id: 1, name: 'Full size' }, ...[2048, 1080].filter((n) => n < L).map((n) => ({ id: n / L, name: `${n} px` }))];
    if (!sizes.some((s) => s.id === out.scale)) out.scale = 1;
    const draw = () => {
      const s = A.r.exportSize(A.doc, out.scale), f = (label, c) => el('div', { class: 'f' }, el('span', {}, label), c);
      body.replaceChildren(f(`Size: ${s.w} × ${s.h}`, chips(sizes, out.scale, (v) => { out.scale = v; draw(); }, 'Size')),
        f('File type', chips([{ id: 'image/jpeg', name: 'JPEG' }, { id: 'image/png', name: 'PNG' }], out.type, (v) => { out.type = v; draw(); }, 'File type')),
        A.r.clear(A.doc) ? el('p', { class: 'f' }, out.type === 'image/png' ? 'The background stays see-through.' : 'JPEG cannot be see-through, so the background will be white. Choose PNG to keep it clear.') : '',
        out.type === 'image/jpeg' ? f('Quality', chips([{ id: .8, name: 'Smaller file' }, { id: .92, name: 'High' }, { id: .98, name: 'Best' }], out.q, (v) => { out.q = v; draw(); }, 'Quality')) : '',
        el('p', {}, 'Saved as a new photo, without location or camera details.'),
        el('div', { class: 'two' }, io.canShare() ? btn(null, 'Share', () => { close(); finish('share'); }) : btn(null, 'Cancel', () => close()), btn(null, io.native() ? 'Save to photos' : 'Download', () => { close(); finish('save'); }, { cls: 'dark' })));
    };
    draw(); return [body];
  });
}
async function finish(how) {
  try {
    const d = new Date(), z = (n) => String(n).padStart(2, '0'), name = `Greycard_${d.getFullYear()}${z(d.getMonth() + 1)}${z(d.getDate())}_${z(d.getHours())}${z(d.getMinutes())}${z(d.getSeconds())}.${out.type === 'image/png' ? 'png' : 'jpg'}`;
    const r = await busy('Developing', () => A.r.export(A.doc, { scale: out.scale, mime: out.type, quality: out.q })); A.redraw();
    if (how === 'share') await io.share(r.blob, name); else { const s = await io.save(r.blob, name); toast(`Saved to ${s.folder || 'Photos'}: ${r.w} × ${r.h}, ${(r.blob.size / 1e6).toFixed(1)} MB`, 4000); }
  } catch (e) { console.error(e); toast(e.message || 'The photo could not be saved. Try again.', 6000); A.redraw(); }
}

/* Back button, keyboard, leaving the app */
function back() { const d = document.querySelector('dialog[open]'); if (d) { d.close(); return true; } if (!editor.hidden) { goHome(); return true; } return false; }
const N = io.native();
if (N && N.App) N.App.addListener('backButton', () => { if (!back()) N.App.exitApp(); });
addEventListener('keydown', (e) => { if (editor.hidden || document.querySelector('dialog[open]') || !(e.metaKey || e.ctrlKey)) return; const k = e.key.toLowerCase(); if (k === 'z') { e.preventDefault(); A.step(e.shiftKey ? 1 : -1); } else if (k === 'y') { e.preventDefault(); A.step(1); } else if (k === 's') { e.preventDefault(); exportSheet(); } });
document.addEventListener('visibilitychange', () => { if (document.hidden && !editor.hidden && A.id) store().catch(() => {}); });
if ('serviceWorker' in navigator && location.protocol === 'https:' && !N) navigator.serviceWorker.register('sw.js').catch(() => {});

A.stage = new Stage(A, $('#stage'), $('#view'), $('#ov'), $('#hint'), $('#hist'));
drawRail(); drawHome();
window.greycard = A; // handy for tests
