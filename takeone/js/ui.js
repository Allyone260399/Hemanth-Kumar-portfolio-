// Small UI helpers: elements, icons, toasts, bottom sheets, sliders, saving files.
export const $ = (s, r = document) => r.querySelector(s);
export const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
export function h(html) { const t = document.createElement('template'); t.innerHTML = html.trim(); return t.content.firstElementChild; }

// Icons come from the design (img/ic, css/icons.css) and take the colour of the text around them.
// A few older names are mapped to their design equivalents.
const ALIAS = { share: 'sh-more', flip: 'tf-fliph', rotate: 'tf-rotate', focus: 'mask', snap: 'compare', cam: 'video' };
export const ic = (n, size) => `<i class="ic i-${ALIAS[n] || n}"${size ? ` style="--s:${size}px"` : ''} aria-hidden="true"></i>`;

export function toast(msg, kind = '') {
  let box = $('#toasts'); if (!box) { box = h('<div id="toasts" role="status" aria-live="polite"></div>'); document.body.appendChild(box); }
  const t = h(`<div class="toast ${kind}">${esc(msg)}</div>`); box.appendChild(t);
  setTimeout(() => { t.classList.add('out'); setTimeout(() => t.remove(), 300); }, kind === 'error' ? 5000 : 2600);
}

// Bottom sheet on phones, side panel on wide screens.
// opts.onReset adds Reset; opts.compare = { down, up } adds a hold-to-compare button;
// opts.footer = { label, onClick } adds a full-width button at the bottom.
export function sheet(title, body, { onClose, wide, onReset, compare, footer, sub } = {}) {
  closeSheet();
  const s = h(`<section class="sheet${wide ? ' wide' : ''}" role="dialog" aria-label="${esc(title)}">
    <header><h2>${esc(title)}${sub ? `<small>${esc(sub)}</small>` : ''}</h2>
      ${onReset ? '<button class="sh-reset" data-reset>Reset</button>' : ''}
      ${compare ? `<button class="sh-round" data-compare aria-label="Hold to see before" title="Hold for before">${ic('compare')}</button>` : ''}
      <button class="sh-round done" data-close aria-label="Done">${ic('check')}</button></header>
    <div class="sheet-body"></div>${footer ? `<footer><button class="pill-btn wide" data-foot>${esc(footer.label)}</button></footer>` : ''}</section>`);
  if (typeof body === 'string') s.querySelector('.sheet-body').innerHTML = body; else s.querySelector('.sheet-body').appendChild(body);
  s.querySelector('[data-close]').onclick = () => closeSheet();
  if (onReset) s.querySelector('[data-reset]').onclick = onReset;
  if (footer) s.querySelector('[data-foot]').onclick = footer.onClick;
  if (compare) {
    const b = s.querySelector('[data-compare]');
    let held = false;
    const down = (e) => { e.preventDefault(); if (held) return; held = true; b.classList.add('on'); compare.down(); };
    const up = () => { if (!held) return; held = false; b.classList.remove('on'); compare.up(); };
    b.addEventListener('pointerdown', down); b.addEventListener('pointerup', up); b.addEventListener('pointerleave', up); b.addEventListener('pointercancel', up);
    b.addEventListener('contextmenu', (e) => e.preventDefault());
    s._compareUp = up;
  }
  s._onClose = onClose;
  const ed = document.querySelector('.editor');
  (ed || document.body).appendChild(s);
  // On phones, keep the preview visible: the sheet covers only the controls below it.
  const tp = ed && ed.querySelector('.transport');
  if (tp && innerWidth < 900) {
    const r = ed.getBoundingClientRect(), room = r.bottom - tp.getBoundingClientRect().top;
    if (room > 220) s.style.maxHeight = Math.round(room) + 'px';
  }
  requestAnimationFrame(() => s.classList.add('in'));
  return s;
}
export function closeSheet() {
  document.querySelectorAll('.sheet').forEach((s) => { if (s._compareUp) s._compareUp(); if (s._onClose) s._onClose(); s.remove(); });
}

// Centred dialog; { bottom: true } slides up from the bottom like a sheet (new project, export).
export function modal(html, { bottom = false, cls = '' } = {}) {
  const m = h(`<div class="modal-bg${bottom ? ' bottom' : ''}"><div class="modal ${cls}" role="dialog">${bottom ? '<i class="handle"></i>' : ''}${html}</div></div>`);
  m.addEventListener('click', (e) => { if (e.target === m) m.remove(); });
  document.body.appendChild(m);
  requestAnimationFrame(() => m.classList.add('in'));
  return m;
}
export function confirmBox(msg, ok = 'Delete', { title = '', icon = 'trash' } = {}) {
  return new Promise((res) => {
    const danger = /delete|remove|clear/i.test(ok);
    const m = modal(`<div class="confirm">${icon ? `<span class="cf-ic${danger ? ' danger' : ''}">${ic(icon)}</span>` : ''}
      ${title ? `<h2>${esc(title)}</h2>` : ''}<p>${esc(msg)}</p>
      <div class="row2"><button class="pill-btn" data-n>Cancel</button><button class="pill-btn ${danger ? 'danger' : 'primary'}" data-y>${esc(ok)}</button></div></div>`);
    m.querySelector('[data-n]').onclick = () => { m.remove(); res(false); };
    m.querySelector('[data-y]').onclick = () => { m.remove(); res(true); };
  });
}
export function prompt(label, value = '') {
  return new Promise((res) => {
    const m = modal(`<form><h2>${esc(label)}</h2><input class="field-in" value="${esc(value)}" maxlength="80" required aria-label="${esc(label)}"><div class="row2"><button type="button" class="pill-btn" data-n>Cancel</button><button class="pill-btn primary">Save</button></div></form>`);
    const i = m.querySelector('input'); setTimeout(() => { i.focus(); i.select(); }, 50);
    m.querySelector('[data-n]').onclick = () => { m.remove(); res(null); };
    m.querySelector('form').onsubmit = (e) => { e.preventDefault(); m.remove(); res(i.value.trim()); };
  });
}

// Popover menu next to an element. items: [{ icon, label, danger, fn }] or '-' for a divider.
export function menu(anchor, items, { title = '' } = {}) {
  document.querySelectorAll('.pop-bg').forEach((x) => x.remove());
  const bg = h('<div class="pop-bg"><div class="pop" role="menu"></div></div>');
  const pop = bg.querySelector('.pop');
  if (title) pop.appendChild(h(`<div class="pop-title">${esc(title)}</div>`));
  for (const it of items) {
    if (it === '-') { pop.appendChild(h('<hr>')); continue; }
    const b = h(`<button role="menuitem" class="${it.danger ? 'danger' : ''}${it.on ? ' on' : ''}">${ic(it.icon)}<span>${esc(it.label)}</span>${it.on != null ? `<b class="tick">${it.on ? ic('check10') : ''}</b>` : ''}</button>`);
    b.onclick = () => { bg.remove(); it.fn(); };
    pop.appendChild(b);
  }
  bg.addEventListener('click', (e) => { if (e.target === bg) bg.remove(); });
  document.body.appendChild(bg);
  const r = anchor.getBoundingClientRect(), pw = Math.min(280, innerWidth - 24);
  pop.style.width = pw + 'px';
  const ph = pop.offsetHeight;
  let x = Math.min(innerWidth - pw - 12, Math.max(12, r.right - pw)), y = r.bottom + 6;
  if (y + ph > innerHeight - 12) y = Math.max(12, r.top - ph - 6);
  pop.style.left = x + 'px'; pop.style.top = y + 'px';
  return bg;
}

// Grid of square tiles (transitions, effects, masks...). items: [{ id, name, icon, ai, html }].
export function tiles(items, value, onPick, { cls = '' } = {}) {
  const el = h(`<div class="tiles ${cls}" role="radiogroup"></div>`);
  for (const o of items) {
    const b = h(`<button type="button" class="tile${o.id === value ? ' on' : ''}${o.ai ? ' ai' : ''}" role="radio" aria-checked="${o.id === value}" data-id="${esc(o.id)}">
      ${o.html || ic(o.icon || 'fx')}<span>${esc(o.name)}</span>${o.badge ? `<em>${esc(o.badge)}</em>` : ''}</button>`);
    b.onclick = () => { el.set(o.id); onPick(o.id); };
    el.appendChild(b);
  }
  el.set = (id) => el.querySelectorAll('.tile').forEach((t) => { const on = t.dataset.id === id; t.classList.toggle('on', on); t.setAttribute('aria-checked', String(on)); });
  return el;
}

// Segmented control (tabs). options: [{ id, name, html }]
export function segmented(options, value, onPick, { cls = '' } = {}) {
  const el = h(`<div class="seg ${cls}" role="tablist"></div>`);
  for (const o of options) {
    const b = h(`<button type="button" role="tab" class="${o.id === value ? 'on' : ''}" aria-selected="${o.id === value}" data-id="${esc(o.id)}" ${o.label ? `aria-label="${esc(o.label)}"` : ''}>${o.html || esc(o.name)}</button>`);
    b.onclick = () => { el.querySelectorAll('button').forEach((x) => { x.classList.toggle('on', x === b); x.setAttribute('aria-selected', String(x === b)); }); onPick(o.id); };
    el.appendChild(b);
  }
  return el;
}

// A labelled slider. get/set read and write the model; onCommit records an undo step.
export function slider({ label, min, max, step = 0.01, get, set, fmt = (v) => (v > 0 ? '+' : '') + Math.round(v * 100), def = 0, onCommit }) {
  const el = h(`<div class="slider"><label><span>${esc(label)}</span><output></output></label><input type="range" min="${min}" max="${max}" step="${step}" aria-label="${esc(label)}"></div>`);
  const i = el.querySelector('input'), o = el.querySelector('output');
  const show = () => { i.value = get(); o.textContent = fmt(+i.value); el.classList.toggle('changed', Math.abs(get() - def) > 1e-6); i.style.setProperty('--f', ((+i.value - min) / (max - min) * 100) + '%'); };
  i.oninput = () => { set(+i.value); show(); };
  i.onchange = () => onCommit && onCommit();
  el.querySelector('label').ondblclick = () => { set(def); show(); onCommit && onCommit(); };
  show();
  el.refresh = show;
  return el;
}

export function chips(options, value, onPick) {
  const el = h('<div class="chips" role="radiogroup"></div>');
  for (const o of options) {
    const b = h(`<button type="button" class="chip${o.id === value ? ' on' : ''}" role="radio" aria-checked="${o.id === value}"${o.disabled ? ' disabled' : ''}>${o.html || esc(o.name)}</button>`);
    b.onclick = () => { el.querySelectorAll('.chip').forEach((c) => { c.classList.remove('on'); c.setAttribute('aria-checked', 'false'); }); b.classList.add('on'); b.setAttribute('aria-checked', 'true'); onPick(o.id); };
    el.appendChild(b);
  }
  return el;
}

/* ---------- saving and sharing files ---------- */
const plugins = () => { const C = window.Capacitor; return C && C.isNativePlatform && C.isNativePlatform() && C.Plugins ? C.Plugins : null; };
const native = () => { const P = plugins(); return P && P.Filesystem && P.Share ? P : null; };
export const isNative = () => !!native();

const MIME = { mp4: 'video/mp4', m4v: 'video/mp4', mov: 'video/quicktime', webm: 'video/webm', png: 'image/png', jpg: 'image/jpeg', jpeg: 'image/jpeg', webp: 'image/webp', gif: 'image/gif', mp3: 'audio/mpeg', m4a: 'audio/mp4', aac: 'audio/aac', ogg: 'audio/ogg', oga: 'audio/ogg', opus: 'audio/ogg', wav: 'audio/wav', flac: 'audio/flac', srt: 'application/x-subrip', takeone: 'application/octet-stream' };
const mimeOf = (blob, name) => {
  const ext = (name.match(/\.(\w+)$/) || [])[1];
  const t = (blob.type || '').split(';')[0];
  return (ext && MIME[ext.toLowerCase()]) || t || 'application/octet-stream';
};
const FOLDER = (m) => m.startsWith('video/') ? 'Movies/TakeOne' : m.startsWith('image/') ? 'Pictures/TakeOne' : m.startsWith('audio/') ? 'Music/TakeOne' : 'Download/TakeOne';

function b64(buf) {
  let s = ''; const b = new Uint8Array(buf);
  for (let i = 0; i < b.length; i += 0x8000) s += String.fromCharCode.apply(null, b.subarray(i, i + 0x8000));
  return btoa(s);
}
// Writes the blob to the app's cache in chunks. The cache name keeps only safe characters, so that Android
// can tell the file type from its extension (a space makes the share sheet treat a video as "any file").
let seq = 0;
async function toCache(N, blob, name) {
  const safe = `${Date.now().toString(36)}${seq++}-${name.replace(/[^\w.\-]+/g, '_')}`;
  const CH = 3 * 1024 * 1024;
  let uri;
  for (let o = 0; o < blob.size; o += CH) {
    const data = b64(await blob.slice(o, o + CH).arrayBuffer());
    if (o === 0) uri = (await N.Filesystem.writeFile({ path: safe, data, directory: 'CACHE' })).uri;
    else await N.Filesystem.appendFile({ path: safe, data, directory: 'CACHE' });
  }
  if (!uri) uri = (await N.Filesystem.writeFile({ path: safe, data: '', directory: 'CACHE' })).uri;
  return { uri, path: safe };
}
const dropCache = (N, path) => N.Filesystem.deleteFile({ path, directory: 'CACHE' }).catch(() => {});

/**
 * Saves a file where the person can find it. In the Android app: videos go straight into the gallery
 * (Movies/TakeOne), pictures to Pictures/TakeOne, sound to Music/TakeOne, anything else to Download/TakeOne.
 * In a browser it downloads. Resolves to { folder, uri } on Android ({} in a browser).
 * Pass { quiet: true } to skip the "Saved" toast.
 */
export async function saveBlob(blob, name, o = {}) {
  const N = native();
  if (N) {
    const mime = mimeOf(blob, name);
    if (!N.GallerySaver) { await shareBlob(blob, name); return {}; } // an older app shell: hand it to the share sheet
    const f = await toCache(N, blob, name);
    let r;
    try { r = await N.GallerySaver.save({ path: f.uri, name, mime, deleteSource: true }); }
    catch (e) { dropCache(N, f.path); throw e; }
    const out = { folder: r.folder || FOLDER(mime), uri: r.uri || '', mime };
    if (!o.quiet) toast(`Saved to ${out.folder.startsWith('Download') ? '' : 'your gallery, '}${out.folder}`);
    return out;
  }
  const a = document.createElement('a');
  a.href = URL.createObjectURL(blob); a.download = name; document.body.appendChild(a); a.click(); a.remove();
  setTimeout(() => URL.revokeObjectURL(a.href), 4000);
  return {};
}

// Opens something saved with saveBlob in the phone's gallery or file viewer.
export async function openSaved(saved) {
  const N = native();
  if (N && N.GallerySaver && saved && saved.uri) await N.GallerySaver.open({ uri: saved.uri, mime: saved.mime || '*/*' });
}

// Opens the share sheet (WhatsApp, Instagram, YouTube, Drive...). Falls back to a download in browsers
// that cannot share files.
let lastShared = null;
export async function shareBlob(blob, name, title) {
  const N = native();
  if (N) {
    if (lastShared) { dropCache(N, lastShared); lastShared = null; }
    const f = await toCache(N, blob, name);
    lastShared = f.path;
    try { await N.Share.share({ title: title || name, files: [f.uri], dialogTitle: 'Share with' }); }
    catch (e) { if (!/cancel/i.test(String(e && e.message))) throw e; }
    return;
  }
  const file = new File([blob], name, { type: mimeOf(blob, name) });
  if (navigator.canShare && navigator.canShare({ files: [file] })) {
    try { await navigator.share({ files: [file], title: title || name }); } catch (e) { /* cancelled */ }
    return;
  }
  await saveBlob(blob, name);
}
