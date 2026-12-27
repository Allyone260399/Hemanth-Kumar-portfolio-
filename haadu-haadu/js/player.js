/* What plays next: the queue, shuffle, repeat, autoplay, sleep timer, listening history and lock-screen controls. */
(() => {
  const { S, save, tracks, engine: E } = HAADU;
  let heard = 0, counted = false, lastT = 0, moving = false, ui = {};
  const P = HAADU.player = { sleep: null, on: (h) => { ui = h; } };
  const tell = (n, ...a) => ui[n] && ui[n](...a);
  const N = () => S.now;
  const mix = (a) => { a = [...a]; for (let i = a.length - 1; i > 0; i--) { const j = Math.floor(Math.random() * (i + 1)); [a[i], a[j]] = [a[j], a[i]]; } return a; };
  P.cur = () => tracks.get(N().cur) || null;
  P.pos = () => (E.track() && E.track() === P.cur() && !E.loading ? E.pos() : N().pos);
  P.dur = () => { const t = P.cur(); return (E.track() === t && E.dur()) || (t ? t.dur : 0); };
  P.status = () => ({ on: E.playing, busy: E.loading, shuffle: S.shuffle, repeat: S.repeat, href: (N().src && N().src.href) || '', from: N().manual ? 'Playing from your queue' : N().src ? `Playing from ${N().src.name}` : 'Now playing' });
  P.pauseHere = () => { E.pause(); N().pos = E.pos(); save(); };

  function start(opts) {
    const t = P.cur(); if (!t) return;
    heard = 0; counted = false; lastT = (opts && opts.at) || 0; N().pos = lastT; save();
    E.load(t, opts); tell('track'); session();
  }
  P.playFrom = (ids, i, src) => {
    ids = HAADU.Lib.known(ids); if (!ids.length) return;
    const n = N(), first = i ?? (S.shuffle ? Math.floor(Math.random() * ids.length) : 0), id = ids[first];
    n.base = [...ids]; n.src = src; n.auto = null; n.manual = false; n.cur = id;
    if (S.shuffle) { n.ids = [id, ...mix(ids.filter((_, k) => k !== first))]; n.i = 0; } else { n.ids = [...ids]; n.i = first; }
    if (src && src.href) S.recent = [src, ...S.recent.filter((r) => r.href !== src.href)].slice(0, 12);
    start();
  };
  /* Similar songs, by shared mood and genre, skipping what was just heard. */
  P.similar = (seed, skip, count) => {
    const s = seed || { moods: [] };
    return [...tracks.values()].filter((t) => !skip.includes(t.id)).map((t) => ({ id: t.id, v: t.moods.filter((m) => s.moods.includes(m)).length * 2 + (t.genre && t.genre === s.genre ? 1.5 : 0) + (t.artist === s.artist ? 1 : 0) + (S.liked.includes(t.id) ? 1 : 0) + Math.random() }))
      .sort((a, b) => b.v - a.v).slice(0, count).map((x) => x.id);
  };
  function extend() {
    const n = N(), more = P.similar(P.cur(), n.ids.slice(-Math.min(10, Math.max(1, tracks.size - 3))), 5);
    n.auto ??= n.ids.length; n.ids.push(...more); n.base.push(...more);
    if (n.ids.length > 400) { const cut = n.i - 20; n.ids.splice(0, cut); n.i -= cut; n.auto = Math.max(0, n.auto - cut); n.base = [...n.ids]; }
  }
  function nextId(commit) {
    const n = N();
    if (n.up.length) { if (commit) { n.cur = n.up.shift(); n.manual = true; return n.cur; } return n.up[0]; }
    let i = n.i + 1;
    if (i >= n.ids.length) {
      if (S.repeat === 'all' && n.ids.length) i = 0; else if (S.autoplay && P.cur()) extend();
      if (i >= n.ids.length) return null;
    }
    if (commit) { n.i = i; n.cur = n.ids[i]; n.manual = false; }
    return n.ids[i];
  }
  P.next = ({ auto = false, fadeSec = 0 } = {}) => {
    if (auto && P.sleep === 'end') { P.sleep = null; E.stop(); N().pos = 0; save(); tell('sleep'); tell('track'); return; }
    if (auto && S.repeat === 'one') return start();
    if (nextId(true)) return start({ fadeSec });
    E.stop(); N().pos = 0; if (N().ids.length) { N().i = 0; N().cur = N().ids[0]; N().manual = false; } save(); tell('track'); session();
  };
  P.prev = () => {
    const n = N();
    if (P.pos() > 3 || (!n.manual && n.i === 0 && S.repeat !== 'all')) { P.seek(0); return; }
    if (!n.manual) n.i = n.i ? n.i - 1 : n.ids.length - 1;
    n.manual = false; n.cur = n.ids[n.i] || n.cur; start();
  };
  P.toggle = () => {
    const t = P.cur(); if (!t) return;
    if (E.playing) P.pauseHere(); else if (E.track() === t) E.play(); else start({ at: N().pos });
  };
  P.seek = (s) => { s = Math.max(0, Math.min(s, P.dur())); lastT = s; N().pos = s; if (E.track() === P.cur()) E.seek(s); save(); tell('time'); state(); };
  P.nudge = (d) => P.seek(P.pos() + d);
  P.shuffle = () => {
    const n = N(); S.shuffle = !S.shuffle;
    if (S.shuffle) { const rest = n.ids.filter((_, k) => k !== n.i); n.ids = n.ids.length ? [n.ids[n.i], ...mix(rest)] : []; n.i = 0; n.auto = null; } else { const id = n.ids[n.i]; n.ids = [...n.base]; n.i = Math.max(0, n.ids.indexOf(id)); }
    save(); tell('queue');
  };
  P.repeat = () => { S.repeat = { off: 'all', all: 'one', one: 'off' }[S.repeat]; save(); tell('queue'); };
  P.volume = (v) => { S.vol = Math.max(0, Math.min(1, v)); S.muted = false; E.applyVolume(); save(); tell('volume'); };
  P.mute = () => { S.muted = !S.muted; E.applyVolume(); save(); tell('volume'); };

  // ---- the queue ----
  P.playNext = (ids) => { N().up.unshift(...ids); if (!P.cur()) { P.next(); } save(); tell('queue'); };
  P.addLast = (ids) => { N().up.push(...ids); if (!P.cur()) { P.next(); } save(); tell('queue'); };
  P.upcoming = () => { const n = N(); return { up: n.up, rest: n.ids.slice(n.i + 1), auto: n.auto == null ? null : Math.max(0, n.auto - n.i - 1) }; };
  P.jump = (list, k) => { const n = N(); if (list === 'up') { n.cur = n.up[k]; n.up.splice(0, k + 1); n.manual = true; } else { n.i += k + 1; n.cur = n.ids[n.i]; n.manual = false; } start(); };
  P.drop = (list, k) => { const n = N(); if (list === 'up') n.up.splice(k, 1); else { const [id] = n.ids.splice(n.i + 1 + k, 1); const b = n.base.lastIndexOf(id); if (b >= 0) n.base.splice(b, 1); if (n.auto != null && n.i + 1 + k < n.auto) n.auto--; } save(); tell('queue'); };
  P.move = (list, a, b) => { const n = N(), arr = list === 'up' ? n.up : n.ids, o = list === 'up' ? 0 : n.i + 1; arr.splice(o + b, 0, ...arr.splice(o + a, 1)); if (list !== 'up' && !S.shuffle) n.base = [...n.ids]; save(); tell('queue'); };
  P.snapshot = () => JSON.stringify(N());
  P.restore = (j) => { const cur = N().cur, manual = N().manual; Object.assign(S.now, JSON.parse(j), { cur, manual, pos: P.pos() }); save(); tell('queue'); };
  P.clear = () => { N().up = []; save(); tell('queue'); };
  /* A song was deleted: take it out of everything that points to it. */
  P.purge = (id) => {
    const n = N(); if (n.cur === id) { E.stop(); }
    n.up = n.up.filter((x) => x !== id); const before = n.ids.slice(0, n.i).filter((x) => x === id).length, was = n.ids[n.i];
    n.ids = n.ids.filter((x) => x !== id); n.base = n.base.filter((x) => x !== id); n.i = Math.max(0, Math.min(n.i - before, n.ids.length - 1));
    if (n.cur === id) { n.cur = n.ids[was === id ? n.i : 0] || [...tracks.keys()][0] || null; n.pos = 0; n.manual = false; }
    E.forget(id); save(); tell('track');
  };

  // ---- the clock ----
  const today = () => { const d = new Date(); return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`; };
  P.today = today;
  let lastSave = 0;
  E.on({
    time() {
      const t = E.track(), pos = E.pos(), dur = E.dur(), d = pos - lastT; lastT = pos; N().pos = pos;
      if (d > 0 && d < 2.5 && E.playing) {
        const real = d / S.speed; heard += d; S.secs[t.id] = (S.secs[t.id] || 0) + real; S.days[today()] = (S.days[today()] || 0) + real;
        if (!counted && heard > Math.min(20, dur / 2)) { counted = true; S.plays[t.id] = (S.plays[t.id] || 0) + 1; }
      }
      if (Date.now() - lastSave > 4000) { lastSave = Date.now(); save(); state(); }
      if (typeof P.sleep === 'number' && Date.now() >= P.sleep) { P.sleep = null; E.pause(5); tell('sleep'); return; }
      const left = (dur - pos) / S.speed;
      if (dur && left < 25 && S.repeat !== 'one') { const id = nextId(false); if (id) E.prefetch(tracks.get(id)); }
      if (dur && S.xfade && E.canFade() && S.repeat !== 'one' && P.sleep !== 'end' && left <= S.xfade && dur > S.xfade * 2.5 && E.playing && !moving && nextId(false)) {
        moving = true; P.next({ auto: true, fadeSec: Math.max(.4, left) }); setTimeout(() => { moving = false; }, 400);
      }
      tell('time');
    },
    ended() { P.next({ auto: true }); },
    state() { tell('state'); state(); },
    error(t) { tell('error', t); },
    blocked() { tell('state'); },
  });

  // ---- lock screen, headphones and keyboard media keys ----
  const ms = navigator.mediaSession;
  function session() {
    const t = P.cur(); if (!ms || !t || !window.MediaMetadata) return;
    try { ms.metadata = new MediaMetadata({ title: t.title, artist: t.artist, album: t.release, artwork: [{ src: new URL(t.photo, document.baseURI).href, sizes: '512x512', ...(t.file ? {} : { type: 'image/jpeg' }) }] }); } catch { /* artwork type not accepted */ }
  }
  function state() {
    if (!ms) return;
    ms.playbackState = E.playing ? 'playing' : 'paused';
    try { const d = P.dur(); if (d && ms.setPositionState) ms.setPositionState({ duration: d, position: Math.min(P.pos(), d), playbackRate: S.speed }); } catch { /* between songs */ }
  }
  if (ms) for (const [k, f] of Object.entries({ play: () => !E.playing && P.toggle(), pause: () => E.playing && P.toggle(), previoustrack: P.prev, nexttrack: () => P.next(), seekto: (d) => P.seek(d.seekTime), seekforward: () => P.nudge(10), seekbackward: () => P.nudge(-10) })) { try { ms.setActionHandler(k, f); } catch { /* not supported */ } }
  P.ready = () => {
    const n = N();
    for (const k of ['ids', 'base', 'up']) n[k] = HAADU.Lib.known(n[k]);
    if (!P.cur()) { const r = HAADU.featured; Object.assign(n, { ids: [...r.ids], base: [...r.ids], i: 0, cur: r.ids[0], src: { name: r.title, href: '#release-' + r.id }, up: [], pos: 0, manual: false, auto: null }); }
    if (!n.manual) n.i = Math.max(0, n.ids[n.i] === n.cur ? n.i : n.ids.indexOf(n.cur));
    session();
  };
})();
