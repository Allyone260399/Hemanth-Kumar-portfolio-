/* Small building blocks for the tool panels. */
import { clamp } from './doc.js';
import { icon } from './icons.js';

export function el(tag, props = {}, ...kids) {
  const n = document.createElement(tag);
  for (const [k, v] of Object.entries(props)) { if (v === undefined || v === null || v === false) continue; if (k.startsWith('on')) n.addEventListener(k.slice(2), v); else if (k === 'html') n.innerHTML = v; else if (k === 'class') n.className = v; else if (k === 'style') n.style.cssText = v; else n.setAttribute(k, v === true ? '' : v); }
  n.append(...kids.filter((x) => x !== null && x !== undefined && x !== false)); return n;
}
export const row = (cls, ...k) => el('div', { class: `row ${cls || ''}` }, ...k);
export const btn = (ic, label, onclick, o = {}) => el('button', { type: 'button', class: `btn ${o.cls || ''}`, onclick, 'aria-pressed': o.on === undefined ? undefined : String(!!o.on), 'aria-label': o.bare ? label : undefined, disabled: o.disabled, html: (ic ? icon(ic, 19) : '') + (o.bare ? '' : `<span>${label}</span>`) });
export const chips = (list, cur, pick, label) => el('div', { class: 'row scroll', role: 'group', 'aria-label': label }, ...list.map((c) => el('button', { type: 'button', class: 'chip', 'aria-pressed': String(c.id === cur), style: c.style, onclick: () => pick(c.id) }, c.name)));
export const swatches = (list, cur, pick, label) => el('div', { class: 'row scroll', role: 'group', 'aria-label': label }, ...list.map(([v, name]) => el('button', { type: 'button', class: `sw ${v === 'blur' ? 'soft' : ''}`, 'aria-label': name, 'aria-pressed': String(v === cur), style: `--c:${v === 'blur' ? '#888' : v}`, onclick: () => pick(v) })));

/* Ruler: drag sideways to set a value. Double tap goes back to the default. Arrow keys work too. */
const GAP = 2.6; // screen pixels per unit
export function ruler({ label, min, max, def = 0, unit = '', step = 1, get, set, done }) {
  const per = (max - min) <= 100 && min < 0 ? GAP * 2.4 : (max - min) <= 100 ? GAP * 1.6 : GAP;
  const tape = el('div', { class: 'tape', style: `width:${(max - min) * per}px;--u:${per * 5}px;--u2:${per * 25}px;--zero:${(def - min) * per}px` });
  const n = el('div', { class: 'ruler', role: 'slider', tabindex: 0, 'aria-label': label, 'aria-valuemin': min, 'aria-valuemax': max }, tape, el('i', { class: 'needle' }));
  const show = () => { const v = get(); tape.style.transform = `translateX(${-(v - min) * per}px)`; n.setAttribute('aria-valuenow', v); n.setAttribute('aria-valuetext', `${v}${unit}`); };
  let d = null, last = 0;
  n.addEventListener('pointerdown', (e) => {
    if (e.button || d) return; n.setPointerCapture(e.pointerId); d = { id: e.pointerId, x: e.clientX, v: get(), moved: false };
  });
  n.addEventListener('pointermove', (e) => {
    if (!d || e.pointerId !== d.id) return; const dx = e.clientX - d.x; if (Math.abs(dx) > 3) d.moved = true; if (!d.moved) return;
    let v = d.v - dx / per; if (Math.abs(v - def) < 1.4 && step === 1) v = def; v = clamp(Math.round(v / step) * step, min, max); v = +v.toFixed(1);
    if (v !== get()) { set(v); show(); }
  });
  const end = (e) => { if (!d || e.pointerId !== d.id) return; const m = d.moved; d = null; if (m) { done(); return; } const now = Date.now(); if (now - last < 350) { set(def); show(); done(); last = 0; } else last = now; };
  n.addEventListener('pointerup', end); n.addEventListener('pointercancel', end);
  n.addEventListener('keydown', (e) => { const k = { ArrowRight: step, ArrowUp: step, ArrowLeft: -step, ArrowDown: -step, PageUp: 10, PageDown: -10 }[e.key]; if (k) set(+clamp(get() + k, min, max).toFixed(1)); else if (e.key === 'Home') set(min); else if (e.key === 'End') set(max); else if (e.key === 'Delete' || e.key === 'Backspace') set(def); else return; e.preventDefault(); show(); done(); });
  show(); n.show = show; return n;
}

/* A row of settings with one shared ruler under it, so the photo keeps most of the screen. */
const remember = {};
export function params(name, list, done) {
  let cur = list.find((p) => p.label === remember[name]) || list[0]; const wrap = el('div', { class: 'params' }), bar = el('div', { class: 'row scroll', role: 'group', 'aria-label': 'Settings' }), slot = el('div');
  const tabs = list.map((p) => el('button', { type: 'button', class: 'param', onclick: () => pick(p) }, el('b'), el('span', {}, p.label)));
  const vals = () => list.forEach((p, i) => { const v = p.get(); tabs[i].firstChild.textContent = `${p.min < 0 && v > 0 ? '+' : ''}${v}${p.unit || ''}`.replace('-', '\u2212'); tabs[i].classList.toggle('set', v !== (p.def || 0)); tabs[i].setAttribute('aria-pressed', String(p === cur)); });
  function pick(p, first) { cur = p; remember[name] = p.label; slot.replaceChildren(ruler({ ...p, set: (v) => { p.set(v); vals(); }, done: () => { vals(); if (!p.quiet) done(); } })); vals(); if (!first) tabs[list.indexOf(p)].scrollIntoView({ block: 'nearest', inline: 'center', behavior: 'smooth' }); }
  bar.append(...tabs); wrap.append(bar, slot); pick(cur, true); wrap.refresh = () => { vals(); slot.firstChild.show(); }; return wrap;
}
