/* The listener's own Spotify library and player. There are two ways to reach them:
   - in Claude, through their Spotify connector. Spotify's app plays the songs and Haadu Haadu is the remote control
   - on a website, through js/spotify-web.js. The songs play in this page, or on another device if they choose one
   With neither, the state stays 'off' and none of this appears. */
(() => {
  const { S, save, player: P, engine: E, PALETTES, cover, hash } = HAADU;
  const X = HAADU.spot = { state: 'off', error: '', lists: [], songs: new Map(), recent: [], version: 0 };
  const R = X.remote = { on: false, playing: false, busy: false, cur: null, pos: 0, at: 0, rate: 1, shuffle: false, repeat: 'off', device: null, list: null, from: '' };
  let mcp = null, web = null, ui = {}; // one of the first two is set by X.begin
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
    if (web) return web.call(tool, input);
    const cache = keep ? { staleTime: 36e5, gcTime: 36e5, refresh: fresh } : false;
    for (let go = 0; ; go++) {
      try { return body(await mcp.callTool('Spotify', tool, input, { cache })); } catch (e) {
        if (go || !e || !e.retryable || !READS.has(tool)) throw e; // a command is never sent twice
        await wait(Math.min(e.retryAfterMs ?? 700, 15000) + Math.random() * 400);
      }
    }
  }
  const DENIED = new Set(['needs_reauth', 'server_not_connected', 'server_not_found', 'selection_required', 'not_in_manifest', 'consent_required', 'approval_required', 'blocked_by_policy', 'held_export', 'not_granted', 'capability_disabled', 'capability_removed', 'user_changed', 'signed_out', 'not_listed']);
  const webExplain = (code, raw, e) => {
    if (code === 'no_player' && web.app) return { device: true, title: 'Open Spotify first', text: 'Songs play through the Spotify app on this phone. Open it, then come back here and try again.', link: 'https://open.spotify.com/' };
    if (code === 'no_player') return { device: true, title: 'Play on another device', text: 'This browser can’t play Spotify songs itself. Use an up-to-date Chrome, Edge, Firefox or Safari, or open the Spotify app and play there with Haadu Haadu as the remote.', link: 'https://open.spotify.com/' };
    if (e && e.status === 404 && /device/i.test(raw)) return { device: true, title: 'That device isn’t answering', text: 'Open Spotify on it, or choose another device.', link: 'https://open.spotify.com/' };
    if (/PREMIUM_REQUIRED/.test(raw)) code = 'premium';
    const text = {
      premium: 'Spotify plays songs in other apps only with Premium, and this account doesn’t have it.',
      signed_out: 'Spotify has signed you out. Sign in again to carry on.',
      not_listed: 'This Spotify account isn’t on the list for Haadu Haadu. The owner can add it in Spotify’s developer dashboard, under User Management.',
      denied: 'You chose not to let Haadu Haadu use your Spotify. Sign in again if you change your mind.',
      sign_in: 'The sign-in didn’t finish. Try again.',
      bad_client: 'Spotify doesn’t know this Client ID. Check that it was copied in full.',
      quota: `Haadu Haadu has used up what Spotify allows it for now. Try again ${e && e.after > 5400 ? `in about ${Math.round(e.after / 3600)} hours` : e && e.after > 90 ? `in about ${Math.round(e.after / 60)} minutes` : 'later'}.`,
      playback: 'Spotify couldn’t play this song. Try another one.',
      offline: 'Haadu Haadu couldn’t reach Spotify. Check your connection, then try again.',
    }[code]; return text ? { text, unsure: false } : null;
  };
  const explain = (e) => {
    const code = e && e.code; let raw = String((e && e.message) || ''); try { raw += JSON.stringify((e && e.result) || ''); } catch { /* circular */ }
    if (web) { const x = webExplain(code, raw, e); if (x) return x; }
    if (raw.includes('NO_ACTIVE_DEVICE')) return { device: true, text: 'Spotify isn’t open on any of your devices. Open it, then come back and try again.', link: (raw.match(/deeplink_url[\\"\s:]+(https:\/\/[^"\\\s]+)/) || [])[1] || 'https://open.spotify.com/' };
    if (raw.includes('PREMIUM_REQUIRED')) return { text: 'Spotify says this needs Premium on the connected account.' };
    if (/COMMAND_NOT_(ALLOWED|SUPPORTED)/.test(raw)) return { text: 'Spotify doesn’t allow that right now.' };
    const text = {
      needs_reauth: 'Spotify needs you to sign in again. In Claude, open Settings, then Connectors, and reconnect Spotify.',
      server_not_connected: 'Spotify isn’t connected to your Claude account. In Claude, open Settings, then Connectors, and add Spotify.',
      selection_required: 'You have more than one Spotify connector. Reload this page and choose the one Haadu Haadu should use.',
      blocked_by_policy: 'That Spotify control isn’t available on this page.',
      rate_limited: 'Too many requests at once. Wait a moment, then try again.',
      held_export: raw.replace(/""$/, '') || 'Spotify isn’t available for this copy of Haadu Haadu.',
    }[code === 'server_not_found' ? 'server_not_connected' : code];
    if (text) return { text };
    if (['not_in_manifest', 'consent_required', 'approval_required', 'not_granted'].includes(code)) return { text: 'Haadu Haadu doesn’t have permission for that yet. Try again and choose Allow.' };
    if (DENIED.has(code)) return { text: 'Spotify isn’t available in this view. Reload the page and try again.' };
    return { text: 'Spotify didn’t answer. Check your connection, then try again.', unsure: true };
  };

  // ---- songs and lists ----
  const link = (u) => (/^https:\/\/open\.spotify\.com\//.test(u || '') ? u : '');
  const names = (e) => (e.creators || []).map((c) => c.name).filter((n) => n && !/^[a-z0-9]{22,}$/.test(n)).join(', '); // Spotify sometimes gives an account code in place of a name
  const small = (pics) => ([...pics].sort((a, b) => (a.width || 640) - (b.width || 640)).find((x) => (x.width || 640) >= 90) || pics[0]).url; // sharp at 48 pixels on a phone
  const learn = (e) => {
    if (!e || !e.uri || !e.name) return null;
    const release = (e.parent && e.parent.name) || '', [bg, ink, hi] = web ? DARK : PALETTES[hash(release || e.name) % PALETTES.length];
    const s = { id: e.uri, title: e.name.trim(), artist: names(e), release, dur: (+(e.playback && e.playback.duration_ms) || 0) / 1000, url: link(e.url), stuck: !!e.playback && e.playback.status !== 'PLAYABLE', remote: true, bg, ink, hi, moods: [], genre: '', artistId: '' };
    const pic = (e.images || []).filter((x) => /^https:\/\//.test(x.url)); if (pic.length) { s.art = s.photo = pic[0].url; s.thumb = small(pic); }
    X.songs.set(s.id, s); return s;
  };
  /* Only the song on the player needs a cover, so it is drawn when it gets there. */
  const dress = (s) => { if (s && !s.art) s.art = s.photo = cover(s.title, [s.bg, s.ink, s.hi]); if (web && s) tint(s); return s; };
  /* On a website the player takes its colour from the real cover, darkened until white text is easy to read. Spotify asks for this, or for its dark grey. */
  const DARK = ['#191414', '#ffffff', '#b3b3b3'], hex = (c) => `#${c.map((v) => Math.round(v).toString(16).padStart(2, '0')).join('')}`;
  const light = (c) => { const [r, g, b] = c.map((v) => ((v /= 255) <= .04045 ? v / 12.92 : ((v + .055) / 1.055) ** 2.4)); return .2126 * r + .7152 * g + .0722 * b; };
  async function tint(s) {
    if (s.tinted || !s.thumb) return; s.tinted = true;
    try {
      const i = new Image(), k = document.createElement('canvas'), g = k.getContext('2d', { willReadFrequently: true }); i.crossOrigin = 'anonymous'; i.src = s.thumb; await i.decode();
      k.width = k.height = 24; g.drawImage(i, 0, 0, 24, 24); const d = g.getImageData(0, 0, 24, 24).data; let sum = [0, 0, 0], all = 0;
      for (let p = 0; p < d.length; p += 4) { const px = [d[p], d[p + 1], d[p + 2]], w = ((Math.max(...px) - Math.min(...px)) / 255) ** 2 + .01; sum = sum.map((v, n) => v + px[n] * w); all += w; }
      let c = sum.map((v) => v / all); while (light(c) > .11) c = c.map((v) => v * .94);
      s.bg = hex(c); s.hi = hex(c.map((v) => v + (255 - v) * .62)); if (R.cur === s) tell('track', false);
    } catch { /* the cover can't be read, so the dark grey stays */ }
  }
  const missing = async (uris) => { const need = [...new Set(uris)].filter((u) => !X.songs.has(u)); for (let i = 0; i < need.length; i += 20) for (const e of (await call('get_entity', { uris: need.slice(i, i + 20), language }, { keep: true })).entities || []) learn(e); };
  const LIST = /^spotify:(playlist|album):([A-Za-z0-9]{22})$/;
  const inLibrary = (e) => !!e && LIST.test(e.uri) && !!e.name && ['SAVED', 'NOT_SAVEABLE'].includes(e.library_status); // Spotify marks your own playlists NOT_SAVEABLE
  const listOf = (e, extra = false) => { const [, type, id] = e.uri.match(LIST) || ['', 'playlist', 'liked'], pic = (e.images || []).filter((x) => /^https:\/\//.test(x.url)); return { id: `${type}_${id}`, pic: pic.length ? pic[0].url : '', locked: false, uri: e.uri, type, name: e.name.trim(), by: names(e), url: link(e.url), liked: !!e.liked || (!!e.can_edit_items && /^liked songs$/i.test(e.name.trim())), extra, ids: [], pages: [], total: e.total ?? null, gone: 0, state: 'idle', error: '' }; };
  X.list = (id) => X.lists.find((l) => l.id === id);
  X.href = (l) => '#splist-' + l.id;
  let memo = [-1, []];
  /* Every song once, with the first list it was found in: [song id, list, position]. */
  X.all = () => { if (memo[0] !== X.version) { const seen = new Map(); for (const l of X.lists) l.ids.forEach((u, i) => { if (!seen.has(u)) seen.set(u, [u, l, i]); }); memo = [X.version, [...seen.values()]]; } return memo[1]; };
  X.progress = () => { const done = X.lists.filter((l) => l.state === 'ready' || l.state === 'failed').length; return { done, of: X.lists.length, busy: X.lists.some((l) => l.state === 'loading' || l.state === 'idle') }; };

  const drop = (e) => { X.state = web && !web.signedIn() ? 'ask' : 'error'; X.error = explain(e).text; X.lists = []; X.version++; tell('lists'); };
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
        if (e && e.code === 'locked') { l.locked = true; l.state = 'ready'; return; }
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
  async function inClaude(fresh) {
    const ask = async (prompt) => (await call('search', { prompt, language, limit: 20 }, { keep: true, fresh })).entities || [];
    const all = await ask('all my playlists'); // alone, because the first call may ask for permission
    const [liked, recent, albums] = await Promise.all([soft(ask('my liked songs')), soft(ask('my recently played playlists')), soft(ask('my saved albums'))]);
    return { lists: [...liked, ...all, ...recent, ...albums], recent: recent.map((e) => e.uri) };
  }
  const soft = (p) => p.catch(() => []);
  X.connect = async (fresh = false) => {
    if ((!mcp && !web) || X.state === 'loading') return;
    if (web && !web.signedIn()) { X.state = 'ask'; X.error = ''; tell('lists'); return; }
    const had = X.lists; X.state = 'loading'; X.error = ''; tell('lists');
    try {
      if (web) web.ready().catch(() => {}); // the player starts up while the lists load, so the first tap is quick
      const { lists, recent } = await (web ? web.find() : inClaude(fresh));
      const found = new Map(); for (const e of lists) if ((e.liked || inLibrary(e)) && !found.has(e.uri)) found.set(e.uri, listOf(e));
      const old = [...(web ? [] : S.spot.lists), ...S.spot.extra].filter((u) => LIST.test(u) && !found.has(u));
      for (let i = 0; i < old.length; i += 20) for (const e of (await soft(call('get_entity', { uris: old.slice(i, i + 20), language }, { keep: true, fresh }).then((r) => r.entities || [])))) { const extra = S.spot.extra.includes(e.uri); if (extra ? LIST.test(e.uri) && e.name : inLibrary(e)) found.set(e.uri, listOf(e, extra)); }
      X.lists = [...found.values()].sort((a, b) => b.liked - a.liked);
      X.lists.forEach((l, i) => { const h = had.find((x) => x.uri === l.uri); if (h) Object.assign(l, { ids: h.ids, pages: h.pages, total: h.total, gone: h.gone, locked: h.locked }); l.pal = PALETTES[i % PALETTES.length]; });
      X.recent = recent; X.version++;
      S.spot.on = true; if (!web) S.spot.lists = X.lists.filter((l) => !l.extra).map((l) => l.uri); save();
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
  let turn = 0, timer = 0, line = Promise.resolve(), hear = null, left = -1e4, chosen = '';
  const REPEAT = { OFF: 'off', CONTEXT: 'all', TRACK: 'one', ITEM: 'one' };
  const flat = (r) => ({ ...r, ...r.playback_state });
  const look = async () => flat(await call('get_playback_state'));
  const mark = (pos) => { R.pos = pos; R.at = performance.now(); };
  const known = (e) => { if (e && e.name && !X.songs.has(e.uri)) learn(e); };
  const enter = () => { if (!R.on) { R.on = true; S.spot.far = true; save(); } };
  async function apply(st, n) {
    const it = st.item, live = st.playback_status === 'PLAYING';
    if (!it || st.playback_status === 'NONE') { R.playing = false; R.busy = false; tell('state'); return; }
    known(it); if (!X.songs.has(it.uri)) { try { await missing([it.uri]); } catch { /* shown without its name */ } if (n !== turn) return; }
    const song = X.songs.get(it.uri) || { id: it.uri, title: it.name || 'Playing on Spotify', artist: names(it), release: '', dur: (+(it.playback && it.playback.duration_ms) || 0) / 1000, url: link(it.url), remote: true, bg: PALETTES[0][0], ink: PALETTES[0][1], hi: PALETTES[0][2], moods: [], genre: '', artistId: '' };
    if (!R.on) { if (E.playing || (!live && !S.spot.far)) return; enter(); }
    const c = st.context || {}, was = R.cur && R.cur.id;
    R.cur = dress(song); R.playing = live; R.busy = false; R.rate = st.playback_speed || 1; mark((+st.progress_ms || 0) / 1000);
    R.shuffle = !!st.shuffle; R.repeat = REPEAT[st.repeat] || 'off'; R.device = st.device || null; R.list = X.lists.find((l) => l.uri === c.uri) || (web && R.list && R.list.liked && !LIST.test(c.uri) && R.list.ids.includes(it.uri) ? R.list : null); R.from = R.list ? R.list.name : c.name || '';
    tell('track', was !== R.cur.id);
  }
  /* The next look at Spotify: just after this song ends, or in half a minute. */
  const plan = () => { clearTimeout(timer); if (!R.on || document.hidden) return; const left = R.playing ? (far.dur() - far.pos()) / R.rate + 1.5 : 30; timer = setTimeout(X.check, Math.max(2, Math.min(30, left)) * 1000); };
  X.check = async () => { clearTimeout(timer); const n = ++turn; try { const st = await look(); if (n === turn) await apply(st, n); } catch { /* keep what is on screen */ } if (n === turn) plan(); };
  /* Spotify confirms a command by its state a moment later. Look a few times before believing the old state. */
  async function settle(ok) {
    const n = ++turn, t0 = performance.now(), due = web ? [250, 1000, 2300, 4900] : [800, 2300, 4900]; clearTimeout(timer); let good = false, mine = null;
    try {
      for (let k = 0; k < due.length;) {
        let st = await Promise.race([wait(t0 + due[k] - performance.now()), new Promise((r) => { hear = mine = r; })]); if (n !== turn) return null; // the player in this page reports by itself, often sooner
        if (!st) { k++; try { st = await look(); } catch { continue; } if (n !== turn) return null; }
        good = ok(st); if (good || k === due.length) { await apply(st, n); break; }
      }
    } finally { if (hear === mine) hear = null; }
    if (n !== turn) return null; R.busy = false; tell('state'); plan(); return good;
  }
  const send = (tool, input) => { turn++; clearTimeout(timer); const p = line.then(() => (typeof tool === 'function' ? tool() : call(tool, input))); line = p.catch(() => {}); return p; };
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
    if (web) { web.wake(); if (device) chosen = device === web.device ? '' : device; device = chosen || undefined; }
    const n = ++starts, retry = (d) => X.play(l, i, { shuffle, device: d }), song = X.songs.get(l.ids[i ?? 0]);
    if (E.playing) P.pauseHere();
    enter(); turn++; clearTimeout(timer); R.list = l; R.from = l.name; if (song && (i != null || !R.cur)) R.cur = dress(song); R.playing = true; R.busy = true; mark(0); tell('track', true);
    try {
      if (web) await send(() => (n === starts ? web.start({ uri: l.uri, ids: l.ids, i, shuffle, device }) : null)); // only the last of several quick taps is sent
      else {
        const play_uri = await playCode(l, i); if (n !== starts || !R.on) return;
        if (!play_uri) { R.playing = false; R.busy = false; tell('trouble', 'Spotify can’t play this for you right now.'); X.check(); return; }
        await send('start_playback', { play_uri, ...(shuffle ? { settings: { shuffle: 'ON' } } : {}), ...(device ? { target_device_id: device } : {}) });
      }
    } catch (e) { if (n === starts) { R.playing = false; tell('state'); failed(e, retry); } return; }
    if (n !== starts || !R.on) return;
    const asked = ({ item, context }) => (i != null ? item && item.uri === l.ids[i] : web && l.liked ? item && l.ids.includes(item.uri) : !context || context.uri === l.uri);
    const good = await settle((st) => st.playback_status === 'PLAYING' && asked(st)); if (good !== false || R.playing) return;
    if (web && !web.app && !device) tell('trouble', 'Spotify hasn’t started yet. Press play once more.');
    else tell('device', { text: 'Spotify hasn’t started. Open the Spotify app, then come back and try again.', link: 'https://open.spotify.com/', retry });
  };
  /* A song from this device is about to play, so Spotify steps aside. */
  X.leave = () => { if (!R.on) return; const live = R.playing; R.on = R.playing = R.busy = false; starts++; turn++; clearTimeout(timer); left = performance.now(); S.spot.far = false; save(); if (live) call('pause_playback').catch(() => {}); };

  const far = {
    cur: () => R.cur, dur: () => (R.cur ? R.cur.dur : 0),
    pos: () => Math.max(0, Math.min(R.cur ? R.cur.dur : 0, R.pos + (R.playing && !R.busy ? (performance.now() - R.at) / 1000 * R.rate : 0))),
    status: () => ({ on: R.playing, busy: R.busy, shuffle: R.shuffle, repeat: R.repeat, href: R.list ? X.href(R.list) : '', from: `Playing${R.from ? ` from ${R.from}` : ''} on Spotify${R.device && !R.device.here ? `, ${R.device.name}` : ''}` }),
    toggle: () => { if (web) web.wake(); const p = far.pos(); return R.playing ? command('pause_playback', {}, () => { R.playing = false; R.busy = false; mark(p); }, ((s) => s.playback_status !== 'PLAYING')) : command('resume_playback', {}, () => { R.playing = true; mark(p); }, ((s) => s.playback_status === 'PLAYING'), async (d) => { if (d) { try { await send('transfer_playback', { target_device_id: d }); } catch (e) { return failed(e); } await wait(700); } far.toggle(); }); },
    next: () => { const was = R.cur.id; return command('skip_to_next', {}, () => { R.busy = true; mark(0); }, ((s) => s.item && s.item.uri !== was)); },
    prev: () => { if (far.pos() > 3) return far.seek(0); if (web && R.list && R.list.liked && !R.shuffle) { const i = R.list.ids.indexOf(R.cur.id); if (i > 0) return X.play(R.list, i - 1); } const was = R.cur.id; return command('skip_to_previous', {}, () => { R.busy = true; mark(0); }, ((s) => s.item && s.item.uri !== was)); },
    seek: (s) => { const ms = Math.round(Math.max(0, Math.min(s, Math.max(0, far.dur() - .5))) * 1000); return command('seek_to_position', { position_ms: ms }, () => mark(ms / 1000), ((st) => Math.abs((+st.progress_ms || 0) - ms) < 6000)); },
    nudge: (d) => far.seek(far.pos() + d),
    shuffle: () => { const on = !R.shuffle; return command('set_shuffle', { state: on ? 'ON' : 'OFF' }, () => { R.shuffle = on; }, ((s) => !!s.shuffle === on)); },
    repeat: () => { const to = { off: 'all', all: 'one', one: 'off' }[R.repeat]; return command('set_repeat', { mode: { off: 'OFF', all: 'CONTEXT', one: 'TRACK' }[to] }, () => { R.repeat = to; }, ((s) => REPEAT[s.repeat] === to)); },
  };
  /* The player's buttons go to whichever is in use: this device or Spotify. */
  for (const k of Object.keys(far)) { const here = P[k]; P[k] = (...a) => (R.on ? far[k] : here)(...a); }
  for (const k of ['playFrom', 'jump']) { const here = P[k]; P[k] = (...a) => { X.leave(); return here(...a); }; }

  X.devices = async () => (await call('get_devices')).devices || [];
  X.move = (d) => { if (web) { web.wake(); chosen = d.here ? '' : d.id; } return shift(d); };
  const shift = (d) => command('transfer_playback', { target_device_id: d.id }, () => { R.device = d; }, ((s) => s.device && s.device.id === d.id));
  X.queue = async () => { const up = ((await call('get_queue')).upcoming || []).filter((x) => x.entity && x.entity.uri).slice(0, 40); for (const x of up) known(x.entity); await missing(up.map((x) => x.entity.uri)); ahead = up.map((x) => x.entity.uri); return up.map((x) => ({ uid: x.uid, song: X.songs.get(x.entity.uri) })).filter((x) => x.song); };
  let ahead = [];
  /* Spotify's website tools can't jump ahead in the queue, so the list starts again from that song. */
  const leap = (uri, uid) => { const i = R.list ? R.list.ids.indexOf(uri) : -1; if (i >= 0) return X.play(R.list, i); web.wake(); return command(() => web.startSongs(ahead.slice(+uid), chosen), null, () => { R.busy = true; if (X.songs.has(uri)) R.cur = dress(X.songs.get(uri)); mark(0); tell('track', true); }, (s) => s.item && s.item.uri === uri); };
  X.jump = (uri, uid) => web ? leap(uri, uid) : command('skip_to_next', { uri, uid }, () => { R.busy = true; if (X.songs.has(uri)) R.cur = dress(X.songs.get(uri)); mark(0); tell('track', true); }, ((s) => s.item && s.item.uri === uri));
  X.enqueue = async (uri, first) => {
    try { if (web) { await call('add_to_queue', { uri }); return {}; } const e = ((await call('get_entity', { uris: [uri], language })).entities || [])[0]; if (!e || !e.playback || !e.playback.play_uri) return { error: 'Spotify can’t play this song for you right now.' }; await call('add_to_queue', { play_uri: e.playback.play_uri, position: first ? 'FIRST' : 'LAST' }); return {}; } catch (e) { const x = explain(e); return { error: x.device ? 'Start a song on Spotify first, then add to its queue.' : x.unsure ? 'Spotify didn’t confirm that. Check the queue before you try again.' : x.text }; }
  };

  setInterval(() => { if (R.on && R.playing && !document.hidden) tell('time'); }, 500);
  document.addEventListener('visibilitychange', () => { if (document.hidden) clearTimeout(timer); else if (X.state === 'ready' && !E.playing) X.check(); });
  X.begin = async () => {
    if (window.claude && window.claude.use) { try { mcp = await window.claude.use('mcp'); } catch { mcp = null; } }
    if (mcp) { X.state = 'ask'; tell('lists'); if (S.spot.on) X.connect(); return; }
    if (!HAADU.web || !HAADU.web.usable()) return;
    web = X.web = HAADU.web; web.volume(S.muted ? 0 : S.vol); web.on({ back: arrive, state: report, lost: () => { if (R.on) X.check(); }, blocked: () => { R.playing = R.busy = false; tell('state'); tell('trouble', 'Your browser held the sound back. Press play once more.'); }, trouble: (e) => { tell('trouble', explain(e).text); if (DENIED.has(e && e.code)) drop(e); } });
    await arrive();
  };
  /* On opening, and in the Android app when the listener comes back from signing in. */
  async function arrive() {
    try { const at = await web.begin(); X.state = at === 'setup' ? 'setup' : 'ask'; if (at === 'in') { X.error = ''; X.connect(); return; } } catch (e) { X.state = 'ask'; X.error = explain(e).text; }
    tell('lists');
  }
  /* News from the player in this page. */
  function report(news) {
    const st = flat(news);
    if (hear) return hear(st);
    if (R.busy || (!R.on && performance.now() - left < 3000)) return; // a song is on its way, or Spotify was just told to stop
    const n = ++turn; apply(st, n).then(() => { if (n === turn) plan(); });
  }
  /* The button on the Spotify pages: signs in on a website, or loads the library. */
  X.enter = () => { if (!web || web.signedIn()) return X.connect(); X.error = ''; return web.signIn(); };
  X.signOut = () => { if (R.on) { R.on = R.playing = R.busy = false; clearTimeout(timer); S.spot.far = false; } turn++; starts++; web.signOut(); X.state = 'ask'; X.error = ''; X.lists = []; X.songs.clear(); X.recent = []; X.version++; S.spot.on = false; save(); tell('lists'); tell('track', true); };
  { const here = E.applyVolume; E.applyVolume = () => { here(); if (web) web.volume(S.muted ? 0 : S.vol); }; }
})();
