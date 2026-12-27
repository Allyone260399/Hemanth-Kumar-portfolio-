/* The listener's own Spotify library and player, reached through their Spotify connector in Claude.
   No sound passes through here: Spotify's app plays the songs, and Laya shows the library and acts as the remote.
   Outside Claude there is no connector, so the state stays 'off' and none of this appears. */
(() => {
  const { S, save, player: P, engine: E, PALETTES, cover, hash } = LAYA;
  const X = LAYA.spot = { state: 'off', error: '', lists: [], songs: new Map(), recent: [], version: 0 };
  const R = X.remote = { on: false, playing: false, busy: false, cur: null, pos: 0, at: 0, rate: 1, shuffle: false, repeat: 'off', device: null, list: null, from: '' };
  let mcp = null, ui = {};
  X.on = (h) => { ui = h; };
  const tell = (n, ...a) => ui[n] && ui[n](...a);
  const wait = (ms) => new Promise((r) => setTimeout(r, ms));
  const language = /^en\b/i.test(navigator.language || '') ? navigator.language : 'en-US'; // the prompts below are English

  // ---- talking to Spotify ----
  const READS = new Set(['search', 'get_collection_items', 'get_entity', 'get_playback_state', 'get_devices', 'get_queue']);
  const body = (r) => {
    let p = r && r.payload;
    if (!p || typeof p !== 'object') { p = {}; for (const c of (r && r.content) || []) if (c.type === 'text') { try { p = JSON.parse(c.text); break; } catch { /* not JSON */ } } }
    if (p.error) throw { code: 'tool_error', message: JSON.stringify(p) };
    return p;
  };
  /* keep: library pages may be reused for an hour. Anything used to start a song is always asked for again. */
  async function call(tool, input = {}, { keep = false, fresh = false } = {}) {
    const cache = keep ? { staleTime: 36e5, gcTime: 36e5, refresh: fresh } : false;
    for (let go = 0; ; go++) {
      try { return body(await mcp.callTool('Spotify', tool, input, { cache })); } catch (e) {
        if (go || !e || !e.retryable || !READS.has(tool)) throw e; // a command is never sent twice
        await wait(Math.min(e.retryAfterMs ?? 700, 15000) + Math.random() * 400);
      }
    }
  }
  const DENIED = new Set(['needs_reauth', 'server_not_connected', 'server_not_found', 'selection_required', 'not_in_manifest', 'consent_required', 'approval_required', 'blocked_by_policy', 'held_export', 'not_granted', 'capability_disabled', 'capability_removed', 'user_changed']);
  const explain = (e) => {
    const code = e && e.code; let raw = String((e && e.message) || ''); try { raw += JSON.stringify((e && e.result) || ''); } catch { /* circular */ }
    if (raw.includes('NO_ACTIVE_DEVICE')) return { device: true, text: 'Spotify isn’t open on any of your devices. Open it, then come back and try again.', link: (raw.match(/deeplink_url[\\"\s:]+(https:\/\/[^"\\\s]+)/) || [])[1] || 'https://open.spotify.com/' };
    if (raw.includes('PREMIUM_REQUIRED')) return { text: 'Spotify says this needs Premium on the connected account.' };
    if (/COMMAND_NOT_(ALLOWED|SUPPORTED)/.test(raw)) return { text: 'Spotify doesn’t allow that right now.' };
    const text = {
      needs_reauth: 'Spotify needs you to sign in again. In Claude, open Settings, then Connectors, and reconnect Spotify.',
      server_not_connected: 'Spotify isn’t connected to your Claude account. In Claude, open Settings, then Connectors, and add Spotify.',
      selection_required: 'You have more than one Spotify connector. Reload this page and choose the one Laya should use.',
      blocked_by_policy: 'That Spotify control isn’t available on this page.',
      rate_limited: 'Too many requests at once. Wait a moment, then try again.',
      held_export: raw.replace(/""$/, '') || 'Spotify isn’t available for this copy of Laya.',
    }[code === 'server_not_found' ? 'server_not_connected' : code];
    if (text) return { text };
    if (['not_in_manifest', 'consent_required', 'approval_required', 'not_granted'].includes(code)) return { text: 'Laya doesn’t have permission for that yet. Try again and choose Allow.' };
    if (DENIED.has(code)) return { text: 'Spotify isn’t available in this view. Reload the page and try again.' };
    return { text: 'Spotify didn’t answer. Check your connection, then try again.', unsure: true };
  };

  // ---- songs and lists ----
  const link = (u) => (/^https:\/\/open\.spotify\.com\//.test(u || '') ? u : '');
  const names = (e) => (e.creators || []).map((c) => c.name).filter((n) => n && !/^[a-z0-9]{22,}$/.test(n)).join(', '); // Spotify sometimes gives an account code in place of a name
  const learn = (e) => {
    if (!e || !e.uri || !e.name) return null;
    const release = (e.parent && e.parent.name) || '', [bg, ink, hi] = PALETTES[hash(release || e.name) % PALETTES.length];
    const s = { id: e.uri, title: e.name.trim(), artist: names(e), release, dur: (+(e.playback && e.playback.duration_ms) || 0) / 1000, url: link(e.url), stuck: !!e.playback && e.playback.status !== 'PLAYABLE', remote: true, bg, ink, hi, moods: [], genre: '', artistId: '' };
    X.songs.set(s.id, s); return s;
  };
  /* Only the song on the player needs a cover, so it is drawn when it gets there. */
  const dress = (s) => { if (s && !s.art) s.art = s.photo = cover(s.title, [s.bg, s.ink, s.hi]); return s; };
  const missing = async (uris) => { const need = [...new Set(uris)].filter((u) => !X.songs.has(u)); for (let i = 0; i < need.length; i += 20) for (const e of (await call('get_entity', { uris: need.slice(i, i + 20), language }, { keep: true })).entities || []) learn(e); };
  const LIST = /^spotify:(playlist|album):([A-Za-z0-9]{22})$/;
  const inLibrary = (e) => !!e && LIST.test(e.uri) && !!e.name && ['SAVED', 'NOT_SAVEABLE'].includes(e.library_status); // Spotify marks your own playlists NOT_SAVEABLE
  const listOf = (e, extra = false) => { const [, type, id] = e.uri.match(LIST); return { id: `${type}_${id}`, uri: e.uri, type, name: e.name.trim(), by: names(e), url: link(e.url), liked: !!e.can_edit_items && /^liked songs$/i.test(e.name.trim()), extra, ids: [], pages: [], total: null, gone: 0, state: 'idle', error: '' }; };
  X.list = (id) => X.lists.find((l) => l.id === id);
  X.href = (l) => '#splist-' + l.id;
  let memo = [-1, []];
  /* Every song once, with the first list it was found in: [song id, list, position]. */
  X.all = () => { if (memo[0] !== X.version) { const seen = new Map(); for (const l of X.lists) l.ids.forEach((u, i) => { if (!seen.has(u)) seen.set(u, [u, l, i]); }); memo = [X.version, [...seen.values()]]; } return memo[1]; };
  X.progress = () => { const done = X.lists.filter((l) => l.state === 'ready' || l.state === 'failed').length; return { done, of: X.lists.length, busy: X.lists.some((l) => l.state === 'loading' || l.state === 'idle') }; };

  const drop = (e) => { X.state = 'error'; X.error = explain(e).text; X.lists = []; X.version++; tell('lists'); };
  const SIZE = 60;
  X.fill = (l, fresh = false) => {
    if (l.job) return l.job; if (l.state === 'ready' && !fresh) return Promise.resolve();
    l.state = 'loading'; l.error = '';
    return l.job = (async () => {
      const ids = [], pages = []; let cursor = '', gone = 0, total = null, tries = 0;
      try {
        while (pages.length < 200) {
          const r = await call('get_collection_items', cursor ? { uri: l.uri, cursor } : { uri: l.uri, page_size: SIZE }, { keep: true, fresh: fresh || tries > 0 });
          if (r.status === 'GENERATION_IN_PROGRESS') { if (tries++ > 2) throw { code: 'later' }; await wait(1000 * 2 ** tries); continue; }
          if (r.status === 'FAILED') throw { code: 'failed' };
          const got = (r.entities || []).map(learn).filter(Boolean).map((s) => s.id);
          pages.push({ cursor, n: got.length }); ids.push(...got); total = r.total_items ?? total;
          for (const x of r.explanations || []) gone += x.affected_count || 0;
          if (ids.length >= l.ids.length || !fresh) { l.ids = [...ids]; l.pages = [...pages]; l.total = total; X.version++; tell('lists', l); }
          const next = (r.pagination && r.pagination.next_cursor) || ''; if (!next || next === cursor) break; cursor = next; tries = 0;
        }
        Object.assign(l, { ids, pages, total: total ?? ids.length, gone, state: 'ready' });
      } catch (e) {
        l.state = 'failed'; l.error = e && e.code === 'later' ? 'Spotify is still putting this playlist together. Try again in a minute.' : explain(e).text;
        if (e && DENIED.has(e.code)) drop(e);
      } finally { l.job = null; X.version++; tell('lists', l); }
    })();
  };
  let filling = null;
  /* Reads every list in the background, two at a time, starting with the one on screen. */
  X.fillAll = () => filling ||= Promise.all([0, 1].map(async () => { for (let l; (l = X.lists.find((x) => x.state === 'idle' && x.id === X.want) || X.lists.find((x) => x.state === 'idle'));) await X.fill(l); })).then(() => { filling = null; tell('lists'); });

  /* Finds the lists. Spotify's search answers with 20 at most, so several questions are asked and the answers are
     joined with the lists seen last time (each checked to be still in the library). */
  X.connect = async (fresh = false) => {
    if (!mcp || X.state === 'loading') return;
    const had = X.lists; X.state = 'loading'; X.error = ''; tell('lists');
    const ask = async (prompt) => (await call('search', { prompt, language, limit: 20 }, { keep: true, fresh })).entities || [];
    const soft = (p) => p.catch(() => []);
    try {
      const all = await ask('all my playlists'); // alone, because the first call may ask for permission
      const [liked, recent, albums] = await Promise.all([soft(ask('my liked songs')), soft(ask('my recently played playlists')), soft(ask('my saved albums'))]);
      const found = new Map(); for (const e of [...liked, ...all, ...recent, ...albums]) if (inLibrary(e) && !found.has(e.uri)) found.set(e.uri, listOf(e));
      const old = [...S.spot.lists, ...S.spot.extra].filter((u) => LIST.test(u) && !found.has(u));
      for (let i = 0; i < old.length; i += 20) for (const e of (await soft(call('get_entity', { uris: old.slice(i, i + 20), language }, { keep: true, fresh }).then((r) => r.entities || [])))) { const extra = S.spot.extra.includes(e.uri); if (extra ? LIST.test(e.uri) && e.name : inLibrary(e)) found.set(e.uri, listOf(e, extra)); }
      X.lists = [...found.values()].sort((a, b) => b.liked - a.liked);
      X.lists.forEach((l, i) => { const h = had.find((x) => x.uri === l.uri); if (h) Object.assign(l, { ids: h.ids, pages: h.pages, total: h.total, gone: h.gone }); l.pal = PALETTES[i % PALETTES.length]; });
      X.recent = recent.map((e) => e.uri); X.version++;
      S.spot.on = true; S.spot.lists = X.lists.filter((l) => !l.extra).map((l) => l.uri); save();
      X.state = 'ready'; tell('lists');
    } catch (e) { return drop(e); }
    X.check();
    if (fresh) { for (const l of X.lists) await X.fill(l, true); } else X.fillAll();
  };
  X.addLink = async (text) => {
    const m = String(text).match(/(?:open\.spotify\.com\/(?:intl-[\w-]+\/)?|spotify:)(playlist|album)[/:]([A-Za-z0-9]{22})/); if (!m) return { error: 'That isn’t a link to a Spotify playlist or album.' };
    const uri = `spotify:${m[1]}:${m[2]}`, here = X.lists.find((l) => l.uri === uri); if (here) return { list: here, dup: true };
    try {
      const e = ((await call('get_entity', { uris: [uri], language })).entities || [])[0]; if (!e || !e.name || !LIST.test(e.uri)) return { error: 'Spotify couldn’t find that one. It may be private or deleted.' };
      const l = listOf(e, !inLibrary(e)); l.pal = PALETTES[X.lists.length % PALETTES.length]; X.lists.push(l); X.version++; (l.extra ? S.spot.extra : S.spot.lists).push(l.uri); save(); X.fill(l); return { list: l };
    } catch (e) { return { error: explain(e).text }; }
  };
  X.forget = (l) => { X.lists = X.lists.filter((x) => x !== l); S.spot.extra = S.spot.extra.filter((u) => u !== l.uri); X.version++; save(); tell('lists'); };

  // ---- the remote control ----
  let turn = 0, timer = 0, line = Promise.resolve();
  const REPEAT = { OFF: 'off', CONTEXT: 'all', TRACK: 'one', ITEM: 'one' };
  const look = async () => { const r = await call('get_playback_state'); return { ...r, ...r.playback_state }; };
  const mark = (pos) => { R.pos = pos; R.at = performance.now(); };
  const enter = () => { if (!R.on) { R.on = true; S.spot.far = true; save(); } };
  async function apply(st, n) {
    const it = st.item, live = st.playback_status === 'PLAYING';
    if (!it || st.playback_status === 'NONE') { R.playing = false; R.busy = false; tell('state'); return; }
    if (!X.songs.has(it.uri)) { try { await missing([it.uri]); } catch { /* shown without its name */ } if (n !== turn) return; }
    const song = X.songs.get(it.uri) || { id: it.uri, title: it.name || 'Playing on Spotify', artist: names(it), release: '', dur: (+(it.playback && it.playback.duration_ms) || 0) / 1000, url: link(it.url), remote: true, bg: PALETTES[0][0], ink: PALETTES[0][1], hi: PALETTES[0][2], moods: [], genre: '', artistId: '' };
    if (!R.on) { if (E.playing || (!live && !S.spot.far)) return; enter(); }
    const c = st.context || {}, was = R.cur && R.cur.id;
    R.cur = dress(song); R.playing = live; R.busy = false; R.rate = st.playback_speed || 1; mark((+st.progress_ms || 0) / 1000);
    R.shuffle = !!st.shuffle; R.repeat = REPEAT[st.repeat] || 'off'; R.device = st.device || null; R.list = X.lists.find((l) => l.uri === c.uri) || null; R.from = R.list ? R.list.name : c.name || '';
    tell('track', was !== R.cur.id);
  }
  /* The next look at Spotify: just after this song ends, or in half a minute. */
  const plan = () => { clearTimeout(timer); if (!R.on || document.hidden) return; const left = R.playing ? (far.dur() - far.pos()) / R.rate + 1.5 : 30; timer = setTimeout(X.check, Math.max(2, Math.min(30, left)) * 1000); };
  X.check = async () => { clearTimeout(timer); const n = ++turn; try { const st = await look(); if (n === turn) await apply(st, n); } catch { /* keep what is on screen */ } if (n === turn) plan(); };
  /* Spotify confirms a command by its state a moment later. Look a few times before believing the old state. */
  async function settle(ok) {
    const n = ++turn; clearTimeout(timer); let good = false;
    for (const [k, ms] of [800, 1500, 2600].entries()) {
      await wait(ms); if (n !== turn) return null;
      let st; try { st = await look(); } catch { continue; } if (n !== turn) return null;
      good = ok(st); if (good || k === 2) { await apply(st, n); break; }
    }
    if (n !== turn) return null; R.busy = false; tell('state'); plan(); return good;
  }
  const send = (tool, input) => { turn++; clearTimeout(timer); const p = line.then(() => call(tool, input)); line = p.catch(() => {}); return p; };
  const failed = (e, retry) => { const x = explain(e); R.busy = false; if (x.device && retry) { R.playing = false; tell('state'); tell('device', { ...x, retry }); } else tell('trouble', x.unsure ? 'Spotify didn’t confirm that. Check what’s playing before you try again.' : x.text); X.check(); };
  async function command(tool, input, guess, ok, retry) { guess(); tell('state'); tell('time'); try { await send(tool, input); return settle(ok); } catch (e) { failed(e, retry); return false; } }

  /* Spotify's play codes must be fresh, so the song's page is read again just before it plays. */
  async function playCode(l, i) {
    if (i != null) {
      const uri = l.ids[i]; let end = 0; const p = l.pages.find((x) => (end += x.n) > i);
      if (p) { try { const e = ((await call('get_collection_items', p.cursor ? { uri: l.uri, cursor: p.cursor } : { uri: l.uri, page_size: SIZE })).entities || []).find((x) => x.uri === uri); if (e && e.playback && e.playback.play_uri) return e.playback.play_uri; } catch (e) { if (DENIED.has(e && e.code)) throw e; } }
    }
    const e = ((await call('get_entity', { uris: [i == null ? l.uri : l.ids[i]], language })).entities || [])[0]; return e && e.playback && e.playback.play_uri;
  }
  let starts = 0;
  X.play = async (l, i = null, { shuffle, device } = {}) => {
    const n = ++starts, retry = (d) => X.play(l, i, { shuffle, device: d }), song = X.songs.get(l.ids[i ?? 0]);
    if (E.playing) P.pauseHere();
    enter(); turn++; clearTimeout(timer); R.list = l; R.from = l.name; if (song && (i != null || !R.cur)) R.cur = dress(song); R.playing = true; R.busy = true; mark(0); tell('track', true);
    try {
      const play_uri = await playCode(l, i); if (n !== starts || !R.on) return;
      if (!play_uri) { R.playing = false; R.busy = false; tell('trouble', 'Spotify can’t play this for you right now.'); X.check(); return; }
      await send('start_playback', { play_uri, ...(shuffle ? { settings: { shuffle: 'ON' } } : {}), ...(device ? { target_device_id: device } : {}) });
    } catch (e) { if (n === starts) failed(e, retry); return; }
    const good = await settle((st) => st.playback_status === 'PLAYING' && (i == null ? !st.context || st.context.uri === l.uri : st.item && st.item.uri === l.ids[i]));
    if (good === false && !R.playing) tell('device', { text: 'Spotify hasn’t started. Open the Spotify app, then come back and try again.', link: 'https://open.spotify.com/', retry });
  };
  /* A song from this device is about to play, so Spotify steps aside. */
  X.leave = () => { if (!R.on) return; const live = R.playing; R.on = R.playing = R.busy = false; starts++; turn++; clearTimeout(timer); S.spot.far = false; save(); if (live) call('pause_playback').catch(() => {}); };

  const far = {
    cur: () => R.cur, dur: () => (R.cur ? R.cur.dur : 0),
    pos: () => Math.max(0, Math.min(R.cur ? R.cur.dur : 0, R.pos + (R.playing && !R.busy ? (performance.now() - R.at) / 1000 * R.rate : 0))),
    status: () => ({ on: R.playing, busy: R.busy, shuffle: R.shuffle, repeat: R.repeat, href: R.list ? X.href(R.list) : '', from: `Playing${R.from ? ` from ${R.from}` : ''} on Spotify${R.device ? `, ${R.device.name}` : ''}` }),
    toggle: () => { const p = far.pos(); return R.playing ? command('pause_playback', {}, () => { R.playing = false; R.busy = false; mark(p); }, ((s) => s.playback_status !== 'PLAYING')) : command('resume_playback', {}, () => { R.playing = true; mark(p); }, ((s) => s.playback_status === 'PLAYING'), async (d) => { if (d) { try { await send('transfer_playback', { target_device_id: d }); } catch (e) { return failed(e); } await wait(700); } far.toggle(); }); },
    next: () => { const was = R.cur.id; return command('skip_to_next', {}, () => { R.busy = true; mark(0); }, ((s) => s.item && s.item.uri !== was)); },
    prev: () => { if (far.pos() > 3) return far.seek(0); const was = R.cur.id; return command('skip_to_previous', {}, () => { R.busy = true; mark(0); }, ((s) => s.item && s.item.uri !== was)); },
    seek: (s) => { const ms = Math.round(Math.max(0, Math.min(s, Math.max(0, far.dur() - .5))) * 1000); return command('seek_to_position', { position_ms: ms }, () => mark(ms / 1000), ((st) => Math.abs((+st.progress_ms || 0) - ms) < 6000)); },
    nudge: (d) => far.seek(far.pos() + d),
    shuffle: () => { const on = !R.shuffle; return command('set_shuffle', { state: on ? 'ON' : 'OFF' }, () => { R.shuffle = on; }, ((s) => !!s.shuffle === on)); },
    repeat: () => { const to = { off: 'all', all: 'one', one: 'off' }[R.repeat]; return command('set_repeat', { mode: { off: 'OFF', all: 'CONTEXT', one: 'TRACK' }[to] }, () => { R.repeat = to; }, ((s) => REPEAT[s.repeat] === to)); },
  };
  /* The player's buttons go to whichever is in use: this device or Spotify. */
  for (const k of Object.keys(far)) { const here = P[k]; P[k] = (...a) => (R.on ? far[k] : here)(...a); }
  for (const k of ['playFrom', 'jump']) { const here = P[k]; P[k] = (...a) => { X.leave(); return here(...a); }; }

  X.devices = async () => (await call('get_devices')).devices || [];
  X.move = (d) => command('transfer_playback', { target_device_id: d.id }, () => { R.device = d; }, ((s) => s.device && s.device.id === d.id));
  X.queue = async () => { const up = ((await call('get_queue')).upcoming || []).filter((x) => x.entity && x.entity.uri).slice(0, 40); await missing(up.map((x) => x.entity.uri)); return up.map((x) => ({ uid: x.uid, song: X.songs.get(x.entity.uri) })).filter((x) => x.song); };
  X.jump = (uri, uid) => command('skip_to_next', { uri, uid }, () => { R.busy = true; if (X.songs.has(uri)) R.cur = dress(X.songs.get(uri)); mark(0); tell('track', true); }, ((s) => s.item && s.item.uri === uri));
  X.enqueue = async (uri, first) => {
    try { const e = ((await call('get_entity', { uris: [uri], language })).entities || [])[0]; if (!e || !e.playback || !e.playback.play_uri) return { error: 'Spotify can’t play this song for you right now.' }; await call('add_to_queue', { play_uri: e.playback.play_uri, position: first ? 'FIRST' : 'LAST' }); return {}; } catch (e) { const x = explain(e); return { error: x.device ? 'Start a song on Spotify first, then add to its queue.' : x.unsure ? 'Spotify didn’t confirm that. Check the queue before you try again.' : x.text }; }
  };

  setInterval(() => { if (R.on && R.playing && !document.hidden) tell('time'); }, 500);
  document.addEventListener('visibilitychange', () => { if (document.hidden) clearTimeout(timer); else if (X.state === 'ready' && !E.playing) X.check(); });
  X.begin = async () => {
    if (!window.claude || !window.claude.use) return;
    try { mcp = await window.claude.use('mcp'); } catch { mcp = null; } if (!mcp) return;
    X.state = 'ask'; tell('lists'); if (S.spot.on) X.connect();
  };
})();
