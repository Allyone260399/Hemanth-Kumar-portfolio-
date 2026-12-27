/* What Haadu Haadu remembers. Settings, playlists and history sit in localStorage; imported songs in IndexedDB. */
(() => {
  const KEY = 'laya.v1'; // Laya was the player's first name. It stays here and in the song store below, so nothing already saved is lost.
  const fresh = () => ({ liked: [], playlists: [], vol: .8, muted: false, shuffle: false, repeat: 'off', autoplay: true, xfade: 0, speed: 1,
    eq: { on: false, preset: 'Flat', g: [0, 0, 0, 0, 0] }, plays: {}, secs: {}, days: {}, recent: [], offline: [], spot: { on: false, far: false, lists: [], extra: [] },
    now: { ids: [], base: [], i: 0, src: null, up: [], cur: null, manual: false, pos: 0, auto: null } });
  let S = fresh();
  try {
    const old = JSON.parse(localStorage.getItem(KEY));
    if (old) S = { ...S, ...old, eq: { ...S.eq, ...old.eq }, spot: { ...S.spot, ...old.spot }, now: { ...S.now, ...old.now } };
  } catch { /* private mode or damaged data: start clean */ }
  let timer = 0;
  const flush = () => { clearTimeout(timer); timer = 0; try { localStorage.setItem(KEY, JSON.stringify(S)); } catch { /* storage is full or off */ } };
  const save = () => { if (!timer) timer = setTimeout(flush, 250); };
  addEventListener('pagehide', flush);
  document.addEventListener('visibilitychange', () => { if (document.hidden) flush(); });

  // ---- imported songs ----
  let opening;
  const open = () => opening ||= new Promise((ok, no) => {
    const r = indexedDB.open('laya', 1);
    r.onupgradeneeded = () => { r.result.createObjectStore('songs', { keyPath: 'id' }); r.result.createObjectStore('audio'); };
    r.onsuccess = () => ok(r.result); r.onerror = () => no(r.error);
  });
  const run = async (mode, fn) => {
    const db = await open();
    return new Promise((ok, no) => {
      const tx = db.transaction(['songs', 'audio'], mode); const req = fn(tx.objectStore('songs'), tx.objectStore('audio'));
      tx.oncomplete = () => ok(req && req.result); tx.onerror = tx.onabort = () => no(tx.error || new Error('storage'));
    });
  };
  const PALETTES = [['#0f4a55', '#ffffff', '#ffc247'], ['#6a1f3d', '#ffffff', '#ffb3a1'], ['#2454bd', '#ffffff', '#ffc4b2'], ['#b92c0b', '#ffffff', '#ffd98a'], ['#f5a9b8', '#3a0612', '#b71e0d'], ['#ffd91a', '#14120a', '#c41d09']];
  const hash = (s) => { let h = 7; for (const c of s) h = (h * 31 + c.codePointAt(0)) >>> 0; return h; };
  const blankCover = (name, [bg, ink, hi]) => {
    const ring = (r, a) => 'M' + Array.from({ length: 120 }, (_, i) => { const t = i / 120 * 6.2832, d = r + a * Math.sin(8 * t); return `${(200 + d * Math.cos(t)).toFixed(1)} ${(200 + d * Math.sin(t)).toFixed(1)}`; }).join('L') + 'z';
    const letter = ([...name.trim()][0] || '?').toUpperCase().replace(/[&<>"']/g, '•');
    return 'data:image/svg+xml,' + encodeURIComponent(`<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 400 400"><rect width="400" height="400" fill="${bg}"/><g fill="none" stroke="${hi}" stroke-width="9"><path d="${ring(172, 9)}"/><path d="${ring(140, 7)}"/><path d="${ring(110, 5)}"/></g><circle cx="200" cy="200" r="80" fill="${hi}"/><text x="200" y="${200 + 34}" font-family="Arial,sans-serif" font-weight="700" font-size="96" text-anchor="middle" fill="${bg}">${letter}</text><path d="M0 0" fill="${ink}"/></svg>`);
  };
  /* Turns a saved song into the same shape as a bundled track and adds it to the catalogue. */
  const adopt = (m) => {
    const pal = m.colors || PALETTES[hash(m.release || m.artist || m.title) % PALETTES.length];
    const prev = HAADU.tracks.get(m.id);
    if (prev && prev.art.startsWith('blob:')) URL.revokeObjectURL(prev.art);
    const art = m.cover ? URL.createObjectURL(m.cover) : blankCover(m.release || m.title, pal);
    HAADU.tracks.set(m.id, { ...m, file: true, artistId: HAADU.slug(m.artist), art, photo: art, moods: [], genre: m.genre || '', bg: pal[0], ink: pal[1], hi: pal[2] });
    return HAADU.tracks.get(m.id);
  };
  const Files = {
    ids: () => [...HAADU.tracks.values()].filter((t) => t.file).sort((a, b) => b.added - a.added).map((t) => t.id),
    load: async () => { try { for (const m of await run('readonly', (s) => s.getAll())) adopt(m); } catch { /* no IndexedDB here */ } },
    add: async (meta, blob) => { await run('readwrite', (s, a) => { a.put(blob, meta.id); s.put(meta); }); return adopt(meta); },
    edit: async (id, patch) => { const m = { ...(await run('readonly', (s) => s.get(id))), ...patch }; await run('readwrite', (s) => { s.put(m); }); return adopt(m); },
    blob: (id) => run('readonly', (s, a) => a.get(id)),
    take: async (id) => { const meta = await run('readonly', (s) => s.get(id)); const blob = await Files.blob(id); await run('readwrite', (s, a) => { s.delete(id); a.delete(id); }); HAADU.tracks.delete(id); return { meta, blob }; },
  };

  const Lib = {
    liked: (id) => S.liked.includes(id),
    like: (id) => { const on = !S.liked.includes(id); S.liked = on ? [id, ...S.liked] : S.liked.filter((x) => x !== id); save(); return on; },
    playlist: (id) => S.playlists.find((p) => p.id === id),
    create: (name, ids = []) => { const p = { id: Date.now().toString(36) + Math.random().toString(36).slice(2, 5), name, ids, at: Date.now() }; S.playlists.unshift(p); save(); return p; },
    release: (id) => HAADU.RELEASES.find((r) => r.id === id),
    known: (ids) => ids.filter((id) => HAADU.tracks.has(id)),
  };
  Object.assign(HAADU, { S, save, flush, Files, Lib, PALETTES, hash, cover: blankCover });
})();
