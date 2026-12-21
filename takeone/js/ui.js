// Small UI helpers: elements, icons, toasts, bottom sheets, sliders, saving files.
export const $ = (s, r = document) => r.querySelector(s);
export const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
export function h(html) { const t = document.createElement('template'); t.innerHTML = html.trim(); return t.content.firstElementChild; }

const P = {
  play: '<path d="M8 5v14l11-7z" fill="currentColor" stroke="none"/>',
  pause: '<path d="M7 5h4v14H7zM13 5h4v14h-4z" fill="currentColor" stroke="none"/>',
  plus: '<path d="M12 5v14M5 12h14"/>', back: '<path d="M15 18l-6-6 6-6"/>', close: '<path d="M6 6l12 12M18 6L6 18"/>',
  undo: '<path d="M9 14L4 9l5-5"/><path d="M4 9h11a5 5 0 0 1 0 10h-3"/>', redo: '<path d="M15 14l5-5-5-5"/><path d="M20 9H9a5 5 0 0 0 0 10h3"/>',
  media: '<rect x="3" y="5" width="18" height="14" rx="2"/><path d="M10 9.5v5l4-2.5z"/>',
  camera: '<path d="M15 10l5-3v10l-5-3z"/><rect x="3" y="6" width="12" height="12" rx="2"/>',
  photo: '<path d="M4 8h3l2-3h6l2 3h3v11H4z"/><circle cx="12" cy="13" r="3.5"/>',
  text: '<path d="M5 6h14M12 6v13M9 19h6"/>', music: '<path d="M9 18V5l11-2v13"/><circle cx="6" cy="18" r="3"/><circle cx="17" cy="16" r="3"/>',
  mic: '<rect x="9" y="3" width="6" height="11" rx="3"/><path d="M5 11a7 7 0 0 0 14 0M12 18v3"/>',
  layers: '<path d="M12 3l9 5-9 5-9-5z"/><path d="M3 13l9 5 9-5"/>', canvas: '<rect x="4" y="3" width="16" height="18" rx="2"/><path d="M4 8h16"/>',
  split: '<path d="M12 3v18"/><path d="M8 7L4 12l4 5M16 7l4 5-4 5"/>', speed: '<path d="M12 13l4-4"/><path d="M4 18a9 9 0 1 1 16 0"/>',
  volume: '<path d="M4 9h4l5-4v14l-5-4H4z"/><path d="M16 9a4 4 0 0 1 0 6M18.5 6.5a8 8 0 0 1 0 11"/>',
  sun: '<circle cx="12" cy="12" r="4"/><path d="M12 2v2M12 20v2M4.9 4.9l1.4 1.4M17.7 17.7l1.4 1.4M2 12h2M20 12h2M4.9 19.1l1.4-1.4M17.7 6.3l1.4-1.4"/>',
  looks: '<circle cx="9" cy="9" r="5"/><circle cx="15" cy="9" r="5"/><circle cx="12" cy="15" r="5"/>',
  fx: '<path d="M12 3l2 5 5 .5-4 3.5 1.5 5L12 14l-4.5 3 1.5-5-4-3.5L10 8z"/>',
  crop: '<path d="M6 2v16h16M2 6h16v16"/>', transition: '<path d="M4 5h7v14H4zM13 5h7v14h-7z" /><path d="M11 12h2"/>',
  key: '<path d="M4 20c4-1 6-5 8-8s4-6 8-8"/><circle cx="7" cy="7" r="3"/>', copy: '<rect x="8" y="8" width="12" height="12" rx="2"/><path d="M16 8V4H4v12h4"/>',
  trash: '<path d="M4 7h16M9 7V4h6v3M6 7l1 13h10l1-13"/>', left: '<path d="M14 7l-5 5 5 5"/>', right: '<path d="M10 7l5 5-5 5"/>',
  freeze: '<path d="M12 2v20M4 6l16 12M20 6L4 18"/>', export: '<path d="M12 15V3M7 8l5-5 5 5"/><path d="M5 14v6h14v-6"/>',
  scope: '<path d="M3 20V4M3 20h18"/><path d="M6 16l3-5 3 3 4-7 3 4"/>', grid: '<path d="M9 3v18M15 3v18M3 9h18M3 15h18"/>',
  zebra: '<path d="M4 20L20 4M4 14L14 4M10 20L20 10"/>', snap: '<rect x="3" y="3" width="18" height="18" rx="3"/><circle cx="12" cy="12" r="4"/>',
  flip: '<path d="M12 3v18M8 7L4 12l4 5V7zM16 7l4 5-4 5z"/>', rotate: '<path d="M20 11a8 8 0 1 0-2.3 5.7"/><path d="M20 4v7h-7"/>',
  edit: '<path d="M4 20h4L19 9l-4-4L4 16z"/>', anim: '<path d="M3 12h4l3-8 4 16 3-8h4"/>', dur: '<circle cx="12" cy="13" r="8"/><path d="M12 9v4l3 2M9 2h6"/>',
  flash: '<path d="M13 2L4 14h7l-1 8 9-12h-7z"/>', switch: '<path d="M4 12a8 8 0 0 1 14-5M20 12a8 8 0 0 1-14 5"/><path d="M18 3v4h-4M6 21v-4h4"/>',
  more: '<circle cx="5" cy="12" r="1.5"/><circle cx="12" cy="12" r="1.5"/><circle cx="19" cy="12" r="1.5"/>', check: '<path d="M5 12l5 5 9-10"/>',
  share: '<circle cx="18" cy="5" r="3"/><circle cx="6" cy="12" r="3"/><circle cx="18" cy="19" r="3"/><path d="M8.6 13.5l6.8 4M15.4 6.5l-6.8 4"/>',
  info: '<circle cx="12" cy="12" r="9"/><path d="M12 11v6M12 7.5v.5"/>',
  flag: '<path d="M5 21V4M5 4h11l-2 4 2 4H5"/>', cc: '<rect x="3" y="5" width="18" height="14" rx="3"/><path d="M10.5 10a2.5 2.5 0 1 0 0 4M17 10a2.5 2.5 0 1 0 0 4"/>',
  shapes: '<circle cx="8" cy="8" r="4.5"/><path d="M13 13h8v8h-8z"/><path d="M16 3l4 6h-8z"/>', focus: '<circle cx="12" cy="12" r="7" stroke-dasharray="3 3"/><circle cx="12" cy="12" r="2"/>',
  mask: '<rect x="3" y="3" width="18" height="18" rx="2"/><circle cx="12" cy="12" r="5" fill="currentColor" stroke="none" opacity=".5"/>',
  wheel: '<circle cx="12" cy="12" r="9"/><path d="M12 3v9l7.8 4.5M12 12l-7.8 4.5"/>', reverse: '<path d="M9 7L4 12l5 5"/><path d="M4 12h10a6 6 0 0 1 0 12" transform="translate(0 -6)"/>',
  wave: '<path d="M3 12h2M7 8v8M11 5v14M15 9v6M19 7v10M21 12h0"/>', beat: '<path d="M9 18V5l11-2v13"/><circle cx="6" cy="18" r="3"/><path d="M14 8l2 2 3-4"/>',
};
export const ic = (n) => `<svg class="ic" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${P[n] || ''}</svg>`;

export function toast(msg, kind = '') {
  let box = $('#toasts'); if (!box) { box = h('<div id="toasts" role="status" aria-live="polite"></div>'); document.body.appendChild(box); }
  const t = h(`<div class="toast ${kind}">${esc(msg)}</div>`); box.appendChild(t);
  setTimeout(() => { t.classList.add('out'); setTimeout(() => t.remove(), 300); }, kind === 'error' ? 5000 : 2600);
}

// Bottom sheet on phones, side panel on wide screens.
export function sheet(title, body, { onClose, wide } = {}) {
  closeSheet();
  const s = h(`<section class="sheet${wide ? ' wide' : ''}" role="dialog" aria-label="${esc(title)}"><header><h2>${esc(title)}</h2><button class="iconbtn" data-close aria-label="Done">${ic('check')}</button></header><div class="sheet-body"></div></section>`);
  if (typeof body === 'string') s.querySelector('.sheet-body').innerHTML = body; else s.querySelector('.sheet-body').appendChild(body);
  s.querySelector('[data-close]').onclick = () => closeSheet();
  s._onClose = onClose;
  const ed = document.querySelector('.editor');
  (ed || document.body).appendChild(s);
  // On phones, keep the preview visible: the sheet covers only the controls below it.
  const tp = ed && ed.querySelector('.transport');
  if (tp && innerWidth < 900) {
    const r = ed.getBoundingClientRect(), room = r.bottom - tp.getBoundingClientRect().top;
    if (room > 200) s.style.maxHeight = Math.round(room) + 'px';
  }
  requestAnimationFrame(() => s.classList.add('in'));
  return s;
}
export function closeSheet() {
  document.querySelectorAll('.sheet').forEach((s) => { if (s._onClose) s._onClose(); s.remove(); });
}

export function modal(html) {
  const m = h(`<div class="modal-bg"><div class="modal" role="dialog">${html}</div></div>`);
  m.addEventListener('click', (e) => { if (e.target === m) m.remove(); });
  document.body.appendChild(m);
  return m;
}
export function confirmBox(msg, ok = 'Delete') {
  return new Promise((res) => {
    const m = modal(`<p>${esc(msg)}</p><div class="row end"><button class="btn" data-n>Cancel</button><button class="btn danger" data-y>${esc(ok)}</button></div>`);
    m.querySelector('[data-n]').onclick = () => { m.remove(); res(false); };
    m.querySelector('[data-y]').onclick = () => { m.remove(); res(true); };
  });
}
export function prompt(label, value = '') {
  return new Promise((res) => {
    const m = modal(`<form><label class="field"><span>${esc(label)}</span><input value="${esc(value)}" maxlength="80" required></label><div class="row end"><button type="button" class="btn" data-n>Cancel</button><button class="btn primary">Save</button></div></form>`);
    const i = m.querySelector('input'); setTimeout(() => { i.focus(); i.select(); }, 50);
    m.querySelector('[data-n]').onclick = () => { m.remove(); res(null); };
    m.querySelector('form').onsubmit = (e) => { e.preventDefault(); m.remove(); res(i.value.trim()); };
  });
}

// A labelled slider. get/set read and write the model; onCommit records an undo step.
export function slider({ label, min, max, step = 0.01, get, set, fmt = (v) => (v > 0 ? '+' : '') + Math.round(v * 100), def = 0, onCommit }) {
  const el = h(`<div class="slider"><label><span>${esc(label)}</span><output></output></label><input type="range" min="${min}" max="${max}" step="${step}"></div>`);
  const i = el.querySelector('input'), o = el.querySelector('output');
  const show = () => { i.value = get(); o.textContent = fmt(+i.value); el.classList.toggle('changed', Math.abs(get() - def) > 1e-6); };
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
    const b = h(`<button type="button" class="chip${o.id === value ? ' on' : ''}" role="radio" aria-checked="${o.id === value}">${o.html || esc(o.name)}</button>`);
    b.onclick = () => { el.querySelectorAll('.chip').forEach((c) => { c.classList.remove('on'); c.setAttribute('aria-checked', 'false'); }); b.classList.add('on'); b.setAttribute('aria-checked', 'true'); onPick(o.id); };
    el.appendChild(b);
  }
  return el;
}

/* ---------- saving files ---------- */
const native = () => { const C = window.Capacitor; return C && C.isNativePlatform && C.isNativePlatform() && C.Plugins && C.Plugins.Filesystem && C.Plugins.Share ? C.Plugins : null; };
export const isNative = () => !!native();

function b64(buf) {
  let s = ''; const b = new Uint8Array(buf);
  for (let i = 0; i < b.length; i += 0x8000) s += String.fromCharCode.apply(null, b.subarray(i, i + 0x8000));
  return btoa(s);
}
// In the Android app the file is written to the app cache in chunks and handed to the share sheet
// (Save to Photos, Files, Drive, WhatsApp...). In a browser it downloads.
export async function saveBlob(blob, name) {
  const N = native();
  if (N) {
    const { Filesystem, Share } = N;
    const CH = 3 * 1024 * 1024;
    let uri;
    for (let o = 0; o < blob.size; o += CH) {
      const data = b64(await blob.slice(o, o + CH).arrayBuffer());
      if (o === 0) uri = (await Filesystem.writeFile({ path: name, data, directory: 'CACHE' })).uri;
      else await Filesystem.appendFile({ path: name, data, directory: 'CACHE' });
    }
    if (!uri) uri = (await Filesystem.writeFile({ path: name, data: '', directory: 'CACHE' })).uri;
    try { await Share.share({ title: name, files: [uri], dialogTitle: `Save ${name}` }); }
    catch (e) { if (!/cancel/i.test(String(e && e.message))) throw e; }
    return;
  }
  const a = document.createElement('a');
  a.href = URL.createObjectURL(blob); a.download = name; document.body.appendChild(a); a.click(); a.remove();
  setTimeout(() => URL.revokeObjectURL(a.href), 4000);
}
