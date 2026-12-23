// Music and sound effects library.
// Built in: sound effects and music loops made on the phone (no internet, no licence to follow).
// Online: Creative Commons music and sound effects from Openverse (openverse.org), which indexes
// Jamendo, Freesound, ccMixter, Wikimedia Commons and others. Every online track shows its licence,
// and the credit line is kept with the clip so it can be copied into the video description.
import { h, ic, esc, toast, sheet, segmented, saveBlob, isNative } from './ui.js';
import { SFX, LOOPS, renderSound, soundLength, toWav } from './synth.js';

const API = 'https://api.openverse.org/v1/audio/';
const MUSIC_TAGS = ['Trending', 'Chill', 'Happy', 'Cinematic', 'Hip hop', 'Electronic', 'Acoustic', 'Piano', 'Lo-fi', 'Rock', 'Romantic', 'Indian', 'Jazz', 'Ambient'];
const SFX_TAGS = ['Popular', 'Whoosh', 'Click', 'Impact', 'Nature', 'Crowd', 'Cartoon', 'Game', 'Horror', 'Animals', 'Water', 'Footsteps'];
const fmtD = (s) => { s = Math.max(0, Math.round(s)); return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`; };
const LIC = { by: 'CC BY', 'by-sa': 'CC BY-SA', 'by-nc': 'CC BY-NC', 'by-nd': 'CC BY-ND', 'by-nc-sa': 'CC BY-NC-SA', 'by-nc-nd': 'CC BY-NC-ND', cc0: 'CC0', pdm: 'Public domain', sampling: 'Sampling+', 'sampling+': 'Sampling+', 'nc-sampling+': 'NC Sampling+' };

// Fetch that also works inside the Android app, where the native HTTP client avoids browser CORS limits.
async function get(url, type = 'json') {
  const C = window.Capacitor;
  const http = C && C.isNativePlatform && C.isNativePlatform() && C.Plugins && C.Plugins.CapacitorHttp;
  if (http) {
    const r = await http.request({ url, method: 'GET', responseType: type === 'json' ? 'json' : 'blob', headers: { Accept: type === 'json' ? 'application/json' : '*/*' } });
    if (r.status >= 400) throw new Error(`The server answered ${r.status}.`);
    if (type === 'json') return typeof r.data === 'string' ? JSON.parse(r.data) : r.data;
    const bin = atob(r.data), u8 = new Uint8Array(bin.length); for (let i = 0; i < bin.length; i++) u8[i] = bin.charCodeAt(i);
    return new Blob([u8], { type: (r.headers && (r.headers['Content-Type'] || r.headers['content-type'])) || 'audio/mpeg' });
  }
  const r = await fetch(url, { headers: type === 'json' ? { Accept: 'application/json' } : {} });
  if (!r.ok) throw new Error(`The server answered ${r.status}.`);
  return type === 'json' ? r.json() : r.blob();
}

export async function searchOnline({ q, category, page = 1, commercial = true }) {
  const u = new URL(API);
  u.searchParams.set('q', q || (category === 'sound_effect' ? 'sound effect' : 'music'));
  u.searchParams.set('category', category); u.searchParams.set('page', page); u.searchParams.set('page_size', 20); u.searchParams.set('mature', 'false');
  if (commercial) u.searchParams.set('license_type', 'commercial');
  const d = await get(u.href);
  return { total: d.result_count || 0, pages: d.page_count || 0, items: (d.results || []).filter((r) => r.url).map((r) => ({
    id: 'ov-' + r.id, title: r.title || 'Untitled', creator: r.creator || 'Unknown artist', dur: (r.duration || 0) / 1000, url: r.url,
    licence: (LIC[r.license] || ('CC ' + String(r.license || '').toUpperCase())) + (r.license_version && !/cc0|pdm/.test(r.license) ? ' ' + r.license_version : ''),
    licenceUrl: r.license_url, page: r.foreign_landing_url, source: r.source || r.provider || '', ext: r.filetype || 'mp3',
    attribution: r.attribution || `"${r.title}" by ${r.creator} (${r.license_url || r.license})`,
  })) };
}

// Opens the library. onAdd(file, meta) puts a sound into the edit.
export function openLibrary({ tab = 'music', onAdd }) {
  const body = h(`<div class="lib">
    <div class="lib-seg"></div>
    <label class="search-pill">${ic('search')}<input type="search" placeholder="Search songs, moods, artists" aria-label="Search the library"></label>
    <div class="chips lib-tags"></div>
    <div class="lib-list"></div>
    <p class="note">${ic('info')}<span>Built-in sounds are made by TakeOne and are free to use anywhere. Online tracks come from Openverse under Creative Commons licences: TakeOne keeps the credit line with each clip, so you can paste it into your video description. Commercial chart songs cannot be included, because their labels do not allow it.</span></p>
  </div>`);
  let mode = tab, query = '', page = 1, busy = false, commercial = true;
  const list = body.querySelector('.lib-list'), input = body.querySelector('input'), tags = body.querySelector('.lib-tags');
  body.querySelector('.lib-seg').appendChild(segmented([{ id: 'music', name: 'Music' }, { id: 'sfx', name: 'Sound effects' }], mode, (v) => { mode = v; query = ''; input.value = ''; drawTags(); render(); }));
  const player = new Audio(); player.preload = 'none';
  let playing = null;
  const stop = () => { player.pause(); if (playing) { playing.classList.remove('on'); playing.innerHTML = ic('play14'); } playing = null; };
  player.onended = stop;

  function drawTags() {
    tags.innerHTML = '';
    for (const t of mode === 'music' ? MUSIC_TAGS : SFX_TAGS) {
      const b = h(`<button class="chip">${esc(t)}</button>`);
      b.onclick = () => { tags.querySelectorAll('.chip').forEach((x) => x.classList.toggle('on', x === b)); query = /trending|popular/i.test(t) ? '' : t.toLowerCase(); input.value = query; render(); };
      tags.appendChild(b);
    }
    const sw = h(`<label class="toggle sm"><input type="checkbox" checked><span>Free for commercial use</span></label>`);
    sw.querySelector('input').onchange = (e) => { commercial = e.target.checked; render(); };
    tags.appendChild(sw);
  }
  let t;
  input.oninput = () => { clearTimeout(t); t = setTimeout(() => { query = input.value.trim(); render(); }, 450); };

  function row(item, built) {
    const r = h(`<div class="lib-row">
      <button class="lib-play" aria-label="Preview ${esc(item.title || item.name)}">${ic('play14')}</button>
      <div class="lib-meta"><b>${esc(item.title || item.name)}</b><small>${esc(built ? `TakeOne · ${item.mood || 'Sound effect'}` : item.creator)} · ${fmtD(built ? soundLength(item) : item.dur)}${built ? '' : ` · <span class="lic">${esc(item.licence)}</span>`}</small></div>
      <button class="lib-ic" data-dl aria-label="Download to the phone">${ic('export18')}</button>
      <button class="lib-add" data-add>Use</button></div>`);
    const play = r.querySelector('.lib-play');
    play.onclick = async () => {
      if (playing === play) { stop(); return; }
      stop(); playing = play; play.classList.add('on'); play.innerHTML = '<span class="spin sm"></span>';
      try { player.src = built ? URL.createObjectURL(await fileOf(item, true)) : item.url; await player.play(); if (playing === play) play.innerHTML = ic('pause'); }
      catch (e) { stop(); toast('Could not play this preview.', 'error'); }
    };
    r.querySelector('[data-dl]').onclick = async () => {
      try { const f = await withBusy(r, () => fileOf(item, built)); await saveBlob(f, f.name); if (!isNative()) toast('Downloaded'); }
      catch (e) { linkOut(item, e); }
    };
    r.querySelector('[data-add]').onclick = async () => {
      try { const f = await withBusy(r, () => fileOf(item, built)); stop(); await onAdd(f, built ? { title: item.name, credit: '' } : { title: item.title, credit: item.attribution, licence: item.licence, page: item.page }); }
      catch (e) { linkOut(item, e); }
    };
    return r;
  }
  async function withBusy(r, fn) { r.classList.add('busy'); try { return await fn(); } finally { r.classList.remove('busy'); } }
  function linkOut(item, e) {
    console.warn(e);
    if (item.page) { toast('This track could not be downloaded here. Opening its page so you can save it.'); window.open(item.page, '_blank'); }
    else toast('Could not get this sound. ' + (e.message || ''), 'error');
  }
  const cache = new Map();
  async function fileOf(item, built) {
    if (cache.has(item.id)) return cache.get(item.id);
    let f;
    if (built) f = new File([toWav(await renderSound(item))], `${item.name}.wav`, { type: 'audio/wav' });
    else { const b = await get(item.url, 'blob'); f = new File([b], `${(item.title || 'track').replace(/[^\w\- ]+/g, '').trim() || 'track'}.${item.ext || 'mp3'}`, { type: b.type || 'audio/mpeg' }); }
    cache.set(item.id, f); return f;
  }

  async function render(more = false) {
    if (!more) { page = 1; list.innerHTML = ''; }
    const items = mode === 'music' ? LOOPS : SFX, q = query.toLowerCase();
    if (!more) {
      const local = items.filter((x) => !q || (x.name + ' ' + x.tags + ' ' + (x.mood || '')).toLowerCase().includes(q.split(' ')[0]));
      if (local.length) { list.appendChild(h(`<h3 class="lib-h">Built in · works offline</h3>`)); local.forEach((x) => list.appendChild(row({ ...x, id: 'b-' + x.id }, true))); }
      list.appendChild(h(`<h3 class="lib-h">Online library · Creative Commons</h3>`));
    }
    const status = h('<p class="lib-status"><span class="spin sm"></span> Searching…</p>'); list.appendChild(status);
    busy = true;
    try {
      const res = await searchOnline({ q: query, category: mode === 'music' ? 'music' : 'sound_effect', page, commercial });
      status.remove();
      if (!res.items.length) list.appendChild(h('<p class="lib-status">Nothing found online. Try another word.</p>'));
      res.items.forEach((x) => list.appendChild(row(x, false)));
      if (page < res.pages && page < 12) {
        const mb = h('<button class="pill-btn wide">Load more</button>');
        mb.onclick = () => { mb.remove(); page++; render(true); };
        list.appendChild(mb);
      }
    } catch (e) {
      status.innerHTML = `${ic('info')} The online library needs an internet connection. The built-in sounds above work offline.`;
    }
    busy = false;
  }
  drawTags(); render();
  const s = sheet('Music and sounds', body, { wide: true, onClose: () => { stop(); player.removeAttribute('src'); } });
  s.classList.add('tall');
  return s;
}
