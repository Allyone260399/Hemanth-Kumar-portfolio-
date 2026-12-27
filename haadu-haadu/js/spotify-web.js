/* Spotify on a normal website. The listener signs in with their own account and the songs play in this page,
   through Spotify's Web Playback SDK. Inside Claude none of this runs: js/spotify.js uses the connector there.
   The answers are given in the connector's shape, so js/spotify.js works the same with both.
   In the Android app the sign-in opens in the phone's browser, and the Spotify app on the phone makes the sound:
   Spotify's player for web pages isn't made for an app's web view. */
(() => {
  /* The Client ID of the Spotify app this site signs in with. It is public by design, not a secret.
     While it is empty, #spotify shows the setup steps and keeps the pasted ID in that browser only. */
  const CLIENT_ID = '';
  const KEY = 'haadu.spotify', API = 'https://api.spotify.com/v1', ACCOUNTS = 'https://accounts.spotify.com', SDK = 'https://sdk.scdn.co/spotify-player.js';
  const SCOPES = ['streaming', 'user-read-email', 'user-read-private', 'user-library-read', 'playlist-read-private', 'playlist-read-collaborative', 'user-read-playback-state', 'user-modify-playback-state', 'user-read-recently-played'];
  const NATIVE = HAADU.android ? window.Capacitor.Plugins : null;
  const W = HAADU.web = { device: '', app: !!NATIVE };
  if (NATIVE) SCOPES.splice(0, 3); // those three are only for the player in the page
  let ui = {}; W.on = (h) => { ui = h; };
  const tell = (n, ...a) => ui[n] && ui[n](...a);
  const wait = (ms) => new Promise((r) => setTimeout(r, ms));

  // ---- what this browser remembers: the Client ID and the sign-in, never songs ----
  let box = {};
  const read = () => { try { box = JSON.parse(localStorage.getItem(KEY)) || {}; } catch { box = {}; } return box; };
  const keep = (o) => { box = { ...read(), ...o }; try { localStorage.setItem(KEY, JSON.stringify(box)); } catch { /* storage is off */ } };
  read();
  W.id = () => CLIENT_ID || box.id || '';
  W.own = () => !CLIENT_ID && !!box.id;
  W.home = NATIVE ? 'haadu-haadu://callback' : location.origin + location.pathname.replace(/index\.html$/, ''); // where Spotify sends the listener back to
  W.usable = () => !window.claude && window.top === window && (location.protocol === 'https:' || location.hostname === '127.0.0.1') && !!(window.crypto && crypto.subtle);
  W.signedIn = () => !!read().refresh && box.app === W.id();
  W.setId = (text) => { const m = String(text).trim().match(/^[0-9a-f]{32}$/i); if (m) keep({ id: m[0].toLowerCase() }); return !!m; };
  const forget = () => keep({ token: undefined, until: undefined, refresh: undefined });
  W.clearId = () => { W.signOut(); keep({ id: undefined }); };
  W.signOut = () => { if (sdk) sdk.disconnect(); sdk = null; making = null; W.device = ''; live = null; keep({ token: undefined, until: undefined, refresh: undefined, app: undefined, pending: undefined, ask: true }); };

  // ---- signing in (authorization code with PKCE, so no secret is needed) ----
  const b64 = (buf) => btoa(String.fromCharCode(...new Uint8Array(buf))).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
  const random = (n) => b64(crypto.getRandomValues(new Uint8Array(n)));
  W.signIn = async () => {
    const verifier = random(64), state = random(16), challenge = b64(await crypto.subtle.digest('SHA-256', new TextEncoder().encode(verifier)));
    keep({ pending: { verifier, state } });
    const url = `${ACCOUNTS}/authorize?${new URLSearchParams({ client_id: W.id(), response_type: 'code', redirect_uri: W.home, scope: SCOPES.join(' '), state, code_challenge_method: 'S256', code_challenge: challenge, ...(box.ask || NATIVE ? { show_dialog: 'true' } : {}) })}`; // a browser only opens an app after a tap, so the app always asks
    if (NATIVE) await NATIVE.Browser.open({ url }); else location.assign(url);
  };
  /* Spotify sends the listener back with a one-time code in the address. Take it out of the address at once. */
  let back = null;
  const take = (q) => { const good = q.has('state') && (q.has('code') || q.has('error')); if (good) back = { code: q.get('code'), error: q.get('error'), state: q.get('state') }; return good; };
  if (take(new URLSearchParams(location.search))) history.replaceState(null, '', `${location.pathname}#spotify`);
  /* Android hands over the address instead, and may hand over an old one again later, so only the answer being waited for counts. */
  const landed = (a) => { try { return !!a && a.url.startsWith(W.home) && !!read().pending && new URL(a.url).searchParams.get('state') === box.pending.state && take(new URL(a.url).searchParams); } catch { return false; } };
  if (NATIVE) NATIVE.App.addListener('appUrlOpen', (a) => { if (landed(a)) tell('back'); });

  async function ask(fields) {
    let r; try { r = await fetch(`${ACCOUNTS}/api/token`, { method: 'POST', headers: { 'Content-Type': 'application/x-www-form-urlencoded' }, body: new URLSearchParams({ client_id: W.id(), ...fields }) }); } catch { throw { code: 'offline' }; }
    const j = await r.json().catch(() => ({}));
    if (!r.ok) throw { code: r.status >= 500 || r.status === 429 ? 'offline' : j.error === 'invalid_client' ? 'bad_client' : 'signed_out', message: `${j.error || r.status} ${j.error_description || ''}` };
    keep({ token: j.access_token, until: Date.now() + (j.expires_in || 3600) * 1000, refresh: j.refresh_token || box.refresh, app: W.id(), pending: undefined, ask: undefined });
    return j.access_token;
  }
  /* 'setup' without a Client ID, 'out' before signing in, 'in' after. Throws when a sign-in failed. */
  W.begin = async () => {
    if (!W.id()) return 'setup';
    if (NATIVE && !back) landed(await NATIVE.App.getLaunchUrl().catch(() => null)); // Android closed Haadu Haadu while the browser was open
    if (back) {
      const b = back, p = read().pending; back = null; keep({ pending: undefined });
      if (!p || p.state !== b.state) { if (!W.signedIn()) throw { code: 'sign_in' }; } else if (b.error) throw { code: b.error === 'access_denied' ? 'denied' : 'sign_in', message: b.error };
      else await ask({ grant_type: 'authorization_code', code: b.code, redirect_uri: W.home, code_verifier: p.verifier });
    }
    return W.signedIn() ? 'in' : 'out';
  };
  /* Spotify may replace the refresh token each time it is used, so only one tab renews at a time and the others read its result. */
  const alone = (f) => (navigator.locks ? navigator.locks.request(KEY, f) : f());
  let renewing = null;
  const renew = (old) => renewing ||= alone(async () => {
    read(); if (!W.signedIn()) throw { code: 'signed_out' };
    if (box.token && box.token !== old && Date.now() < box.until - 6e4) return box.token;
    try { return await ask({ grant_type: 'refresh_token', refresh_token: box.refresh }); } catch (e) { if (e.code === 'signed_out') forget(); throw e; }
  }).finally(() => { renewing = null; });
  const token = async () => { read(); return box.token && box.app === W.id() && Date.now() < box.until - 6e4 ? box.token : renew(box.token); };

  // ---- asking Spotify ----
  let hold = 0;
  async function api(path, { method = 'GET', query, body } = {}) {
    const url = `${API}${path}${query ? `?${new URLSearchParams(query)}` : ''}`; let renewed = false;
    for (let go = 0; ; go++) {
      const rest = hold - Date.now(); if (rest > 0) await wait(rest);
      const t = await token(); let r;
      try { r = await fetch(url, { method, headers: { Authorization: `Bearer ${t}`, ...(body ? { 'Content-Type': 'application/json' } : {}) }, body: body && JSON.stringify(body) }); } catch { if (method === 'GET' && go < 1) { await wait(800); continue; } throw { code: 'offline' }; }
      const text = await r.text(); let j = null; try { j = text ? JSON.parse(text) : null; } catch { /* some commands answer with plain text */ }
      if (r.ok) return j;
      if (r.status === 401 && !renewed) { renewed = true; await renew(t); continue; } // refused before anything happened, so asking again is safe
      if (r.status === 429) { // too fast: wait as long as Spotify says. Over the quota: stop asking and say so.
        const s = +r.headers.get('Retry-After') || 3; if (j && j.error && j.error.reason === 'QUOTA_EXCEEDED') throw { code: 'quota', after: s };
        if (method === 'GET' && go < 4 && s <= 30) { hold = Date.now() + s * 1000 + Math.random() * 500; continue; } throw { code: 'rate_limited' };
      }
      if (r.status >= 500 && method === 'GET' && go < 2) { await wait(700 * 2 ** go); continue; }
      const message = JSON.stringify(j || text);
      if (r.status === 401 || (r.status === 403 && /insufficient client scope/i.test(message))) { forget(); throw { code: 'signed_out', message }; }
      throw { code: r.status === 403 && /not (be )?registered/i.test(message) ? 'not_listed' : 'http', status: r.status, message };
    }
  }

  // ---- songs and lists, in the connector's shape ----
  const LIKED = 'spotify:collection:tracks', pics = new Map();
  const song = (t, images) => {
    if (!t || !t.uri) return null; const own = t.linked_from && t.linked_from.uri; // Spotify may swap in another release of the same song
    return { uri: own || t.uri, name: t.name, creators: t.artists || (t.show ? [{ name: t.show.name }] : []), url: (t.external_urls && t.external_urls.spotify) || '', parent: { name: (t.album && t.album.name) || (t.show && t.show.name) || '' }, images: (t.album && t.album.images) || t.images || images || [], playback: { status: t.is_playable === false || t.is_local ? 'UNAVAILABLE' : 'PLAYABLE', duration_ms: t.duration_ms } };
  };
  const list = (l) => (l && l.uri ? { uri: l.uri, name: l.name, creators: l.owner ? [{ name: l.owner.display_name }] : l.artists || [], url: (l.external_urls && l.external_urls.spotify) || '', library_status: 'SAVED', images: l.images || [], total: ((l.items && l.items.total) ?? (l.tracks && l.tracks.total)) ?? l.total_tracks ?? null } : null);
  const every = async (path, pick = (x) => x) => { const out = []; for (let at = 0; at < 2000; at += 50) { const r = await api(path, { query: { limit: 50, offset: at } }); out.push(...((r && r.items) || []).map(pick)); if (!r || !r.next) break; } return out; };
  /* Everything in the library. The liked songs come first, then playlists, then saved albums. */
  W.find = async () => {
    const soft = (p) => p.catch((e) => { if (['signed_out', 'not_listed'].includes(e.code)) throw e; return []; });
    const lists = await every('/me/playlists');
    const [albums, recent] = await Promise.all([soft(every('/me/albums', (x) => x.album)), soft(api('/me/player/recently-played', { query: { limit: 50 } }).then((r) => ((r && r.items) || []).map((x) => x.context && x.context.uri).filter(Boolean)))]);
    for (const a of albums) if (a) pics.set(a.uri, a.images);
    return { lists: [{ uri: LIKED, name: 'Liked Songs', creators: [], url: 'https://open.spotify.com/collection/tracks', library_status: 'SAVED', images: [], total: null, liked: true }, ...lists.map(list), ...albums.map(list)].filter(Boolean), recent: [...new Set(recent)] };
  };

  // ---- the player in this page ----
  let sdk = null, making = null, live = null, woken = false, loud = 1;
  const REPEAT = ['OFF', 'CONTEXT', 'TRACK'];
  const here = () => ({ id: W.device, name: 'This browser', here: true });
  const heard = (s) => ({ playback_status: s.paused ? 'PAUSED' : 'PLAYING', playback_state: { progress_ms: s.position, shuffle: s.shuffle, repeat: REPEAT[s.repeat_mode], playback_speed: 1, device: here(), item: song(s.track_window.current_track), context: { uri: (s.context && s.context.uri) || '', name: (s.context && s.context.metadata && s.context.metadata.name) || '' } } });
  const load = () => new Promise((yes, no) => {
    if (window.Spotify && window.Spotify.Player) return yes();
    window.onSpotifyWebPlaybackSDKReady = yes; const s = document.createElement('script'); s.src = SDK; s.async = true; s.onerror = () => { s.remove(); no({ code: 'offline' }); }; document.head.append(s);
  });
  /* Resolves with this page's device once Spotify can see it. */
  W.ready = () => making ||= (async () => {
    if (NATIVE) { making = null; const all = ((await api('/me/player/devices')) || {}).devices || [], d = all.filter((x) => x.id && !x.is_restricted).sort((a, b) => b.is_active - a.is_active).find((x) => x.is_active || /phone|tablet/i.test(x.type)); if (!d) throw { code: 'no_player' }; return d.id; }
    await load(); woken = false;
    const p = sdk = new window.Spotify.Player({ name: 'Haadu Haadu', volume: loud, enableMediaSession: true, getOAuthToken: (cb) => { token().then(cb, (e) => tell('trouble', e)); } });
    await new Promise((yes, no) => {
      const stop = (code) => ({ message }) => { no({ code, message }); if (W.device) tell('trouble', { code, message }); };
      p.addListener('ready', ({ device_id: id }) => { W.device = id; yes(); });
      p.addListener('not_ready', () => { W.device = ''; });
      p.addListener('initialization_error', stop('no_player')); p.addListener('account_error', stop('premium'));
      p.addListener('authentication_error', ({ message }) => { no({ code: 'no_player', message }); renew(box.token).catch((e) => tell('trouble', e)); });
      p.addListener('playback_error', ({ message }) => tell('trouble', { code: 'playback', message }));
      p.addListener('autoplay_failed', () => tell('blocked'));
      p.addListener('player_state_changed', (s) => { const was = live; live = s && s.track_window && s.track_window.current_track ? s : null; if (live) tell('state', heard(live)); else if (was) tell('lost'); });
      p.connect().then((good) => { if (!good) no({ code: 'no_player', message: 'connect' }); }, no); setTimeout(() => no({ code: 'no_player', message: 'timeout' }), 15000);
    });
    return W.device;
  })().catch((e) => { making = null; if (sdk) sdk.disconnect(); sdk = null; throw e; });
  /* Phones start sound only from a tap, so every tap that may start a song says so to the player. */
  W.wake = () => { if (sdk && !woken) { woken = true; Promise.resolve(sdk.activateElement()).catch(() => { woken = false; }); } };
  W.volume = (v) => { loud = v; if (sdk && W.device) sdk.setVolume(v).catch(() => {}); };
  const mine = async () => { if (NATIVE) return W.ready(); if (!W.device) await W.ready(); if (!W.device) throw { code: 'offline' }; return W.device; };

  const put = (path, query, body) => api(path, { method: 'PUT', query, body });
  const lost = (e) => e.status === 404;
  /* A new player is sometimes unknown to Spotify for a moment. Hand it the playback, then ask once more: the first request did nothing. */
  async function begin(body, device) {
    const id = device || await mine();
    try { await put('/me/player/play', { device_id: id }, body); } catch (e) { if (!lost(e) || device) throw e; await put('/me/player', null, { device_ids: [id] }); await wait(900); await put('/me/player/play', { device_id: id }, body); }
    return id;
  }
  /* Liked songs have no address to play from, so the songs themselves are sent: the chosen one and those after it. */
  W.start = async ({ uri, ids, i, shuffle, device }) => {
    const at = i ?? (shuffle && ids.length ? Math.floor(Math.random() * ids.length) : null); let body;
    if (uri === LIKED) body = { uris: ids.slice(at || 0, (at || 0) + 100) }; else body = { context_uri: uri, ...(at == null ? {} : { offset: { uri: ids[at] } }) };
    const id = await begin(body, device);
    if (shuffle) await put('/me/player/shuffle', { state: true, device_id: id }).catch(() => {});
  };
  W.startSongs = (uris, device) => begin({ uris: uris.slice(0, 100) }, device);

  const id = (uri) => uri.split(':')[2];
  const PAGE = { playlist: 100, album: 50, liked: 50 }; // the most Spotify gives at once
  const TOOLS = {
    async get_collection_items({ uri, cursor }) {
      const at = +cursor || 0, kind = uri === LIKED ? 'liked' : uri.split(':')[1]; let r;
      try { r = await api(kind === 'liked' ? '/me/tracks' : kind === 'album' ? `/albums/${id(uri)}/tracks` : `/playlists/${id(uri)}/items`, { query: { limit: PAGE[kind], offset: at } }); } catch (e) { if (kind === 'playlist' && (e.status === 403 || e.status === 404)) throw { code: 'locked' }; throw e; }
      const raw = (r && r.items) || [], got = raw.map((x) => song(kind === 'album' ? x : x.item || x.track, pics.get(uri))).filter((x) => x && x.name);
      return { entities: got, status: 'READY', total_items: r && r.total, pagination: { next_cursor: r && r.next ? String(at + PAGE[kind]) : '' }, explanations: raw.length > got.length ? [{ affected_count: raw.length - got.length }] : [] };
    },
    async get_entity({ uris }) {
      const out = await Promise.all(uris.map(async (u) => { const kind = u.split(':')[1]; try { const e = await api(`/${kind}s/${id(u)}`); if (kind === 'album') pics.set(u, e.images); return kind === 'track' || kind === 'episode' ? song(e) : { ...list(e), library_status: '' }; } catch (e) { if (e.status === 404 || e.status === 403 || e.status === 400) return null; throw e; } }));
      return { entities: out.filter(Boolean) };
    },
    async get_playback_state() {
      const s = sdk && W.device ? await sdk.getCurrentState() : null; if (s && s.track_window && s.track_window.current_track) { live = s; return heard(s); }
      const r = await api('/me/player'); if (!r || !r.item) return { playback_status: 'NONE' };
      return { playback_status: r.is_playing ? 'PLAYING' : 'PAUSED', playback_state: { progress_ms: r.progress_ms, shuffle: r.shuffle_state, repeat: { off: 'OFF', context: 'CONTEXT', track: 'TRACK' }[r.repeat_state], playback_speed: 1, device: r.device && r.device.id === W.device ? here() : r.device, item: song(r.item), context: { uri: (r.context && r.context.uri) || '', name: '' } } };
    },
    async get_devices() { const all = ((await api('/me/player/devices')) || {}).devices || []; return { devices: [...(W.device ? [{ ...here(), is_active: !!live }] : []), ...all.filter((d) => d.id && d.id !== W.device && !d.is_restricted)] }; },
    async get_queue() { const r = await api('/me/player/queue'); return { upcoming: ((r && r.queue) || []).map((t, k) => ({ uid: String(k), entity: song(t) })) }; },
    async pause_playback() { return live ? sdk.pause() : put('/me/player/pause'); },
    async resume_playback() { if (live) return sdk.resume(); try { return await put('/me/player/play'); } catch (e) { if (!lost(e)) throw e; return put('/me/player', null, { device_ids: [await mine()], play: true }); } },
    async skip_to_next() { return live ? sdk.nextTrack() : api('/me/player/next', { method: 'POST' }); },
    async skip_to_previous() { return live ? sdk.previousTrack() : api('/me/player/previous', { method: 'POST' }); },
    async seek_to_position({ position_ms: ms }) { return live ? sdk.seek(ms) : put('/me/player/seek', { position_ms: ms }); },
    async transfer_playback({ target_device_id: d }) { return put('/me/player', null, { device_ids: [d] }); },
    async set_shuffle({ state }) { return put('/me/player/shuffle', { state: state === 'ON' }); },
    async set_repeat({ mode }) { return put('/me/player/repeat', { state: mode.toLowerCase() }); },
    async add_to_queue({ uri }) { return api('/me/player/queue', { method: 'POST', query: { uri } }); },
  };
  W.call = async (tool, input) => (await TOOLS[tool](input)) || {};
})();
