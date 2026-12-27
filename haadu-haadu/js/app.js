/* Ties everything together: links, clicks, keys, drag to reorder, adding files, and start-up. */
(async () => {
  const { S, save, tracks, Lib, Files, player: P, engine: E, ui, views: V, spot: X } = HAADU;
  const { $, $$, esc, ic, count, toast, dialog, dlg, ask, menu } = ui;
  const main = $('#main'), stage = $('#stage'), queue = $('#queue');

  // ---- pages ----
  const spots = new Map(); let shown = null, clicked = true;
  function route() {
    const h = location.hash || '#home'; if (shown) spots.set(shown, main.scrollTop);
    main.innerHTML = V.render(h); const same = shown === h; shown = h;
    main.scrollTop = clicked && !same ? 0 : spots.get(h) || 0; if (clicked && !same && document.activeElement !== document.body) main.focus({ preventScroll: true }); clicked = false;
    ui.paintRail(); ui.paint(); ui.discs();
    if (h === '#search' && matchMedia('(hover:hover)').matches) $('#q').focus();
  }
  /* Redraws the page in place, keeping the scroll position and the focused control. */
  function refresh() {
    const a = document.activeElement, inMain = main.contains(a), li = inMain && a.closest('li[data-id]'), caret = inMain && a.id === 'sf' ? a.selectionStart : null, ref = inMain && (a.id ? '#' + CSS.escape(a.id) : li && a.dataset.act ? `li[data-id="${CSS.escape(li.dataset.id)}"] [data-act="${a.dataset.act}"]` : a.dataset.act ? `[data-act="${a.dataset.act}"]` : null), y = main.scrollTop;
    if (shown === '#search') { V.now = V.resolve('#search'); $('#results').innerHTML = V.results(); } else main.innerHTML = V.render(shown);
    main.scrollTop = y; if (ref) $(ref, main)?.focus({ preventScroll: true }); if (caret != null) $('#sf')?.setSelectionRange(caret, caret);
    ui.paintRail(); ui.paint(); ui.discs();
  }
  const go = (h) => { clicked = true; if (!stage.hidden) { hideStage(); try { history.replaceState(null, '', h); route(); return; } catch { /* fall through */ } } if (location.hash === h) route(); else location.hash = h; };
  addEventListener('hashchange', route);
  addEventListener('resize', () => ui.discs());

  // ---- full-screen player ----
  let opener = null;
  const others = () => ['#rail', '#main', '#bar', '#tabs'].map((q) => $(q));
  function showStage() { if (!stage.hidden) return; opener = document.activeElement; stage.hidden = false; document.body.classList.add('staged'); others().forEach((e) => { e.inert = true; }); try { history.pushState({ stage: 1 }, ''); } catch { /* sandboxed */ } $('[data-act=unstage]').focus({ preventScroll: true }); ui.discs(); ui.paint(); ui.paintTime(); }
  function hideStage() { stage.hidden = true; document.body.classList.remove('staged'); others().forEach((e) => { e.inert = false; }); if (innerWidth <= 1180) toggleQueue(false); opener?.isConnected && opener.focus({ preventScroll: true }); ui.discs(); }
  const closeStage = () => { if (stage.hidden) return; if (history.state && history.state.stage) history.back(); else hideStage(); };
  addEventListener('popstate', () => { if (!stage.hidden && !(history.state && history.state.stage)) hideStage(); });
  let sx = 0, sy = 0;
  stage.addEventListener('touchstart', (e) => { sx = e.touches[0].clientX; sy = e.touches[0].clientY; }, { passive: true });
  stage.addEventListener('touchend', (e) => { if (!e.target.closest('.hold,header')) return; const dx = e.changedTouches[0].clientX - sx, dy = e.changedTouches[0].clientY - sy; if (dy > 90 && dy > Math.abs(dx)) closeStage(); else if (Math.abs(dx) > 70 && Math.abs(dx) > Math.abs(dy) * 1.5) dx < 0 ? P.next() : P.prev(); });
  function toggleQueue(on = queue.hidden) { queue.hidden = !on; ui.paintQueue(); ui.paint(); if (on) $('[data-act=queue]', queue).focus({ preventScroll: true }); requestAnimationFrame(ui.discs); }

  /* For a phone's Back button: closes whatever is open, or goes back a page. False when only leaving is left. */
  HAADU.back = () => {
    const menu = $('#menu'), home = (location.hash || '#home') === '#home';
    if (dlg.open) dlg.close(); else if (!menu.hidden) ui.closeMenu(); else if (!queue.hidden && innerWidth <= 1180) toggleQueue(false); else if (!stage.hidden) closeStage(); else if (!home) history.back(); else return false;
    return true;
  };

  // ---- songs and playlists ----
  const like = (id) => { const on = Lib.like(id); refresh(); toast(on ? 'Added to Liked songs' : 'Removed from Liked songs', on ? null : () => { Lib.like(id); refresh(); }); };
  const newPlaylist = async (ids = []) => { const r = await ask('New playlist', [['plname', 'Name', ids.length === 1 ? tracks.get(ids[0]).title : 'My playlist']], 'Create'); if (!r) return; const p = Lib.create(r.plname, ids); go('#playlist-' + p.id); toast(ids.length ? `Created with ${count(ids.length, 'song')}` : 'Playlist created'); };
  function addTo(ids) {
    if (!S.playlists.length) return newPlaylist(ids);
    dialog('Add to playlist', `<div class="pick"><button data-p=""><span class="heart" style="background:var(--ink)">${ic('plus')}</span><b>New playlist</b></button>${S.playlists.map((p) => `<button data-p="${p.id}">${ui.pile(p.ids)}<span><b>${esc(p.name)}</b><br><span class="dim">${count(Lib.known(p.ids).length, 'song')}</span></span>${ids.every((i) => p.ids.includes(i)) ? '<span class="dim">Already added</span>' : ''}</button>`).join('')}</div>`);
    $('.pick', dlg).onclick = (e) => {
      const b = e.target.closest('button'); if (!b) return; dlg.close(); if (!b.dataset.p) return newPlaylist(ids);
      const p = Lib.playlist(b.dataset.p), fresh = ids.filter((i) => !p.ids.includes(i)); if (!fresh.length) return toast(`Already in ${p.name}`);
      const was = [...p.ids]; p.ids.push(...fresh); save(); refresh(); toast(`Added to ${p.name}`, () => { p.ids = was; save(); refresh(); });
    };
  }
  const removeAt = (p, i) => { const was = [...p.ids]; const known = Lib.known(p.ids), id = known[i]; p.ids.splice(p.ids.indexOf(id), 1); save(); refresh(); toast(`Removed ${tracks.get(id).title}`, () => { p.ids = was; save(); refresh(); }); };
  const deleteFile = async (id) => {
    const t = tracks.get(id), was = JSON.stringify([S.liked, S.playlists, S.now]), rec = await Files.take(id);
    S.liked = S.liked.filter((x) => x !== id); for (const p of S.playlists) p.ids = p.ids.filter((x) => x !== id); P.purge(id); ui.paintQueue(); refresh();
    toast(`Deleted ${t.title} from this device`, async () => { await Files.add(rec.meta, rec.blob); const [l, p] = JSON.parse(was); S.liked = l; S.playlists = p; save(); refresh(); });
  };
  const editFile = async (id) => { const t = tracks.get(id), r = await ask('Edit song details', [['ft', 'Title', t.title], ['fa', 'Artist', t.artist], ['fr', 'Record', t.release]], 'Save'); if (!r) return; await Files.edit(id, { title: r.ft, artist: r.fa || 'Unknown artist', release: r.fr }); ui.paintTrack(); ui.paintQueue(); refresh(); };
  const FAR = 'spotify:';
  /* A Spotify song: its queue and its links live in Spotify. */
  function spotMenu(at, id, { l } = {}) {
    const s = ui.any(id) || P.cur(), home = l && V.now.kind !== 'splist' && X.list(l), add = async (first) => { toast('Adding to your Spotify queue'); const r = await X.enqueue(id, first); toast(r.error || (first ? `${s.title} plays next on Spotify` : `Added ${s.title} to your Spotify queue`)); if (!r.error) setTimeout(ui.paintQueue, 1200); };
    menu(at, [!X.web && ['after', 'Play next', () => add(true)], ['queue', 'Add to Spotify queue', () => add(false)], home && ['list', `Go to ${home.name}`, () => go(X.href(home))], s && s.url && ['open', 'Open in Spotify', s.url]]);
  }
  function songMenu(at, id, { list, i, l } = {}) {
    if (id.startsWith(FAR)) return spotMenu(at, id, { l });
    const far = P.cur()?.remote;
    const t = tracks.get(id), p = list === 'playlist' && V.now.kind === 'playlist' && Lib.playlist(V.now.id), on = Lib.liked(id);
    menu(at, [!far && ['after', 'Play next', () => { P.playNext([id]); toast(`${t.title} plays next`); }], !far && ['queue', 'Add to queue', () => { P.addLast([id]); toast('Added to queue'); }], ['list', 'Add to playlist', () => addTo([id])], ['heart', on ? 'Remove from Liked songs' : 'Like', () => like(id)], '-',
      t.releaseId && ['disc', 'Go to record', () => go('#release-' + t.releaseId)], ['person', 'Go to artist', () => go('#artist-' + t.artistId)],
      (p || t.file) && '-', p && ['x', 'Remove from this playlist', () => removeAt(p, i)], t.file && ['edit', 'Edit details', () => editFile(id)], t.file && ['trash', 'Delete from this device', () => deleteFile(id)]]);
  }
  function pageMenu(el, href) {
    const { ids, kind, id } = V.resolve(href), far = P.cur()?.remote, p = kind === 'playlist' && Lib.playlist(id);
    menu({ el }, [!far && ids.length && ['after', 'Play next', () => { P.playNext(ids); toast(`${count(ids.length, 'song')} play next`); }], !far && ids.length && ['queue', 'Add to queue', () => { P.addLast(ids); toast(`Added ${count(ids.length, 'song')} to queue`); }], ids.length && ['list', p ? 'Copy to another playlist' : 'Add to playlist', () => addTo(ids)], p && ids.length && '-',
      p && ['edit', 'Rename', async () => { const r = await ask('Rename playlist', [['plname', 'Name', p.name]], 'Save'); if (r) { p.name = r.plname; if (S.now.src?.href === href) S.now.src.name = p.name; save(); refresh(); ui.paintQueue(); ui.paintTrack(); } }],
      p && ['trash', 'Delete playlist', () => { const at = S.playlists.indexOf(p); S.playlists.splice(at, 1); save(); go('#library'); toast(`Deleted ${p.name}`, () => { S.playlists.splice(at, 0, p); save(); go('#playlist-' + p.id); }); }]]);
  }

  // ---- adding files ----
  const pick = $('#picker');
  async function addFiles(files) {
    files = [...files].filter((f) => /^audio\//.test(f.type) || /\.(mp3|m4a|aac|flac|og[ga]|opus|wav|weba)$/i.test(f.name));
    if (!files.length) return toast('Those aren’t audio files Haadu Haadu can read.');
    navigator.storage?.persist?.().catch(() => {});
    let ok = 0, dup = 0; const bad = [];
    for (const [i, f] of files.entries()) {
      if (files.length > 1) toast(`Adding ${i + 1} of ${files.length}`); else toast(`Adding ${f.name}`);
      const id = 'f-' + [...`${f.name}|${f.size}`].reduce((h, c) => (h * 33 + c.codePointAt(0)) >>> 0, 5381).toString(36) + f.size.toString(36);
      if (tracks.has(id)) { dup++; continue; }
      try { const m = await HAADU.readSong(f); if (!m) { bad.push(f.name); continue; } await Files.add({ id, ...m, added: Date.now() + i }, f); ok++; } catch (e) { if (e && e.name === 'QuotaExceededError') { toast('This device is out of space for more songs.'); if (ok) go('#files'); return; } bad.push(f.name); }
    }
    if (ok) { if (shown === '#files') refresh(); else go('#files'); }
    toast([ok && `Added ${count(ok, 'song')}`, dup && `${dup} already here`, bad.length && `Couldn’t read ${bad.length === 1 ? bad[0] : count(bad.length, 'file')}`].filter(Boolean).join('. '));
  }
  pick.onchange = () => { addFiles(pick.files); pick.value = ''; };
  let depth = 0; const hasFiles = (e) => [...(e.dataTransfer?.types || [])].includes('Files');
  addEventListener('dragenter', (e) => { if (hasFiles(e)) { depth++; $('#drop').hidden = false; } });
  addEventListener('dragleave', (e) => { if (hasFiles(e) && --depth <= 0) { depth = 0; $('#drop').hidden = true; } });
  addEventListener('dragover', (e) => { if (hasFiles(e)) e.preventDefault(); });
  addEventListener('drop', (e) => { if (hasFiles(e)) { e.preventDefault(); depth = 0; $('#drop').hidden = true; addFiles(e.dataTransfer.files); } });

  // ---- sound and timer ----
  const PRESETS = { Flat: [0, 0, 0, 0, 0], Bass: [7, 4, 0, 0, 1], Voice: [-3, 0, 4, 4, 0], Bright: [-1, 0, 1, 4, 6], Night: [-6, -1, 1, 1, -3], 'Small speaker': [-8, 5, 2, 3, 2] };
  function sound() {
    const chips = (act, opts, cur) => `<div class="chips">${opts.map(([v, l]) => `<button class="chip" data-act="${act}" data-v="${v}" aria-pressed="${String(v) === String(cur)}">${l}</button>`).join('')}</div>`;
    const left = typeof P.sleep === 'number' ? Math.max(1, Math.round((P.sleep - Date.now()) / 60000)) : 0, y = dlg.open ? dlg.scrollTop : 0, f = dlg.open && document.activeElement?.dataset?.v !== undefined ? document.activeElement.dataset : null;
    dialog('Sound', `<div class="row"><label for="eqon" style="margin:0">Equaliser</label><input type="checkbox" class="sw" id="eqon"${S.eq.on ? ' checked' : ''}></div>
${E.ios ? '<p class="dim">On iPhone and iPad, music may stop when the screen locks while the equaliser is on.</p>' : ''}${chips('eq', Object.keys(PRESETS).map((k) => [k, k]), S.eq.on ? S.eq.preset : '')}
<div class="eq">${E.BANDS.map((b, i) => `<div><output id="eqo${i}">${S.eq.g[i] > 0 ? '+' : ''}${S.eq.g[i]}</output><input type="range" id="eq${i}" min="-12" max="12" step="1" value="${S.eq.g[i]}" aria-label="${b < 1000 ? b + ' hertz' : b / 1000 + ' kilohertz'}" aria-orientation="vertical">${b < 1000 ? b : b / 1000 + 'k'}</div>`).join('')}</div>
${E.canFade() ? `<label for="xf">Crossfade <small id="xfo">${S.xfade ? S.xfade + ' seconds' : 'Off'}</small></label><input class="r" type="range" id="xf" min="0" max="12" value="${S.xfade}" style="--v:${S.xfade / 12 * 100}%">` : ''}
<p class="lab">Speed</p>${chips('speed', [[.75, '0.75×'], [1, 'Normal'], [1.25, '1.25×'], [1.5, '1.5×']], S.speed)}
<p class="lab">Sleep timer <small>${P.sleep === 'end' ? 'Stops after this song' : left ? `Stops in ${left} min` : ''}</small></p>${chips('sleep', [['', 'Off'], ['end', 'After this song'], [15, '15 min'], [30, '30 min'], [60, '1 hour']], P.sleep === 'end' ? 'end' : P.sleep ? S.sleepMin : '')}
<div class="row" style="margin-top:14px"><label for="ap" style="margin:0">Keep playing similar songs when a list ends</label><input type="checkbox" class="sw" id="ap"${S.autoplay ? ' checked' : ''}></div>`);
    dlg.scrollTop = y; if (f) $(`[data-act="${f.act}"][data-v="${f.v}"]`, dlg)?.focus({ preventScroll: true });
  }
  dlg.addEventListener('input', (e) => {
    const { id, value, checked } = e.target;
    if (id === 'eqon') { S.eq.on = checked; E.applyEq(); sound(); $('#eqon').focus(); } else if (id === 'ap') { S.autoplay = checked; if (!checked && S.now.auto != null) { S.now.ids.length = Math.max(S.now.i + 1, S.now.auto); S.now.auto = null; } ui.paintQueue(); } else if (id === 'xf') { S.xfade = +value; e.target.style.setProperty('--v', value / 12 * 100 + '%'); $('#xfo').textContent = S.xfade ? S.xfade + ' seconds' : 'Off'; } else if (/^eq\d$/.test(id)) {
      S.eq.g[+id[2]] = +value; $('#eqo' + id[2]).textContent = (value > 0 ? '+' : '') + value; S.eq.on = true; $('#eqon').checked = true; S.eq.preset = Object.keys(PRESETS).find((k) => PRESETS[k].join() === S.eq.g.join()) || 'Own';
      for (const b of $$('[data-act=eq]', dlg)) b.setAttribute('aria-pressed', b.dataset.v === S.eq.preset); E.applyEq();
    }
    save(); ui.paint();
  });
  const keysHelp = () => dialog('Keyboard shortcuts', `<div>${[['Space', 'Play or pause'], ['← →', 'Back or forward 5 seconds'], ['Shift + ← →', 'Previous or next song'], ['Shift + ↑ ↓', 'Volume'], ['/', 'Search'], ['L', 'Like this song'], ['Q', 'Queue'], ['F', 'Full-screen player'], ['S', 'Shuffle'], ['R', 'Repeat'], ['M', 'Mute']].map(([k, t]) => `<div class="row" style="min-height:42px"><span>${t}</span><kbd>${k}</kbd></div>`).join('')}</div>`);

  async function offline(id) {
    const r = Lib.release(id), kept = S.offline.includes(id);
    try {
      const c = await caches.open('haadu-songs'), srcs = r.ids.map((i) => tracks.get(i).src);
      if (kept) await Promise.all(srcs.map((s) => c.delete(s))); else { toast(`Saving ${r.title}`); await c.addAll(srcs); }
      S.offline = kept ? S.offline.filter((x) => x !== id) : [...S.offline, id]; save(); refresh(); toast(kept ? `${r.title} is no longer kept offline` : `${r.title} now plays offline`);
    } catch { toast(`Couldn’t save ${r.title}. Check your connection and free space.`); }
  }

  // ---- every click ----
  const spot = (el) => { const li = el.closest('li[data-id]'), box = el.closest('[data-key]'); return { id: li?.dataset.id, i: +li?.dataset.i, list: box?.dataset.key, l: li?.dataset.l, uid: li?.dataset.uid }; };
  const playRow = ({ id, i, list, l }) => { if (list === 'spot') { if (P.cur()?.id === id) return P.toggle(); if (ui.any(id)?.stuck) return toast('Spotify can’t play this song for you right now.'); return X.play(X.list(l), i); } if (!P.cur()?.remote && id === S.now.cur && (E.playing || E.track())) return P.toggle(); if (list === 'ideas') return P.playFrom([id], 0, { name: tracks.get(id).title, href: '' }); const ids = [...$$('.tracks[data-key=page] li, .tracks[data-key=playlist] li', main)].map((l) => l.dataset.id); P.playFrom(ids, i, V.now.src); };
  const playPage = (href, shuffle) => { const r = V.resolve(href); if (r.kind === 'splist') { const l = X.list(r.id); if (!shuffle && P.status().href === href && P.cur()?.remote) return P.toggle(); return l.state === 'ready' && !l.ids.length && !l.locked ? toast('No songs here yet.') : X.play(l, null, { shuffle }); } if (!r.ids.length) return toast('No songs here yet.'); if (!shuffle && !P.cur()?.remote && S.now.src?.href === href && (E.track() || !S.now.manual)) return P.toggle(); if (shuffle && !S.shuffle) { S.shuffle = true; save(); } P.playFrom(r.ids, null, r.src); };
  const ACT = {
    row: (b) => playRow(spot(b)), like: (b) => like(spot(b).id), 'like-now': () => { if (!P.cur()?.remote) like(S.now.cur); }, more: (b) => { const s = spot(b); songMenu({ el: b }, s.id, s); }, 'more-now': (b) => songMenu({ el: b }, P.cur().id),
    'play-page': (b) => playPage(b.dataset.href), 'shuffle-page': (b) => playPage(b.dataset.href, true), 'page-more': (b) => pageMenu(b, b.dataset.href),
    toggle: P.toggle, next: () => P.next(), prev: P.prev, shuffle: P.shuffle, repeat: P.repeat, mute: P.mute, queue: () => toggleQueue(), stage: showStage, unstage: closeStage, sound, close: () => dlg.close(), keys: keysHelp,
    jump: (b) => { const s = spot(b); if (s.list === 'far') X.jump(s.id, s.uid); else P.jump(s.list, s.i); }, unqueue: (b) => { const s = spot(b), was = P.snapshot(); P.drop(s.list, s.i); toast('Removed from queue', () => P.restore(was)); }, 'clear-queue': () => { const was = P.snapshot(); P.clear(); toast('Queue cleared', () => P.restore(was)); },
    'new-playlist': () => newPlaylist(), import: () => pick.click(), offline: (b) => offline(b.dataset.id), tab: (b) => { S.libTab = b.dataset.k; save(); refresh(); }, 'clear-q': () => { $('#q').value = ''; search(''); $('#q').focus(); },
    'add-here': (b) => { const p = Lib.playlist(V.now.id), id = spot(b).id; p.ids.push(id); save(); refresh(); toast(`Added ${tracks.get(id).title}`, () => { p.ids.splice(p.ids.lastIndexOf(id), 1); save(); refresh(); }); },
    eq: (b) => { S.eq = { on: true, preset: b.dataset.v, g: [...PRESETS[b.dataset.v]] }; E.applyEq(); save(); sound(); ui.paint(); }, speed: (b) => { S.speed = +b.dataset.v; E.applySpeed(); save(); sound(); ui.paint(); },
    sleep: (b) => { const v = b.dataset.v; P.sleep = !v ? null : v === 'end' ? 'end' : Date.now() + v * 60000; S.sleepMin = v; sound(); ui.paint(); },
    forget: () => { const was = [S.secs, S.days, S.plays]; [S.secs, S.days, S.plays] = [{}, {}, {}]; save(); refresh(); toast('Listening history cleared', () => { [S.secs, S.days, S.plays] = was; save(); refresh(); }); },
  };
  // ---- Spotify ----
  let again = null;
  const devRows = (list) => `<div class="pick">${list.map((d) => `<button data-act="sp-device" data-v="${esc(d.id)}"><span class="heart ink">${ic('device')}</span><b>${esc(d.name)}</b>${d.is_active ? '<span class="dim">In use</span>' : ''}</button>`).join('')}</div>`;
  let devs = [];
  async function devices() {
    again = null; dialog('Where Spotify plays', '<p class="dim">Looking for your devices…</p>'); let html;
    try { devs = await X.devices(); html = devs.length ? devRows(devs) : '<p>Spotify isn’t open on any device. Open it on the phone, computer or speaker you want, then look again.</p>'; } catch { html = '<p>Couldn’t read your devices. Try again in a moment.</p>'; }
    if (dlg.open && $('#dlgt').textContent === 'Where Spotify plays') dialog('Where Spotify plays', `${html}<div class="acts"><button class="btn" data-act="devices">Look again</button></div>`);
  }
  async function needDevice({ title = 'Open Spotify first', text, link, retry }) {
    again = retry; const box = (more) => dialog(title, `<p>${esc(text)}</p>${more}<div class="acts"><button class="btn" data-act="sp-retry">Try again</button><a class="btn go" href="${esc(link)}" target="_blank" rel="noopener">Open Spotify</a></div>`);
    box(''); try { devs = await X.devices(); } catch { devs = []; } if (devs.length && dlg.open && again === retry) box(`<p class="lab">Or play on</p>${devRows(devs)}`);
  }
  Object.assign(ACT, {
    devices, 'sp-connect': (b) => { if (X.web && !X.web.signedIn()) { b.disabled = true; b.textContent = 'Opening Spotify…'; } const p = X.enter(); if (HAADU.android) Promise.resolve(p).then(refresh); if (V.now.kind === 'home' && !X.web) refresh(); }, 'sp-refresh': () => X.connect(true), 'sp-queue': () => ui.paintQueue(),
    'sp-again': () => { for (const l of X.lists) if (l.state === 'failed') l.state = 'idle'; refresh(); X.fillAll(); },
    'sp-copy': () => navigator.clipboard.writeText(X.web.home).then(() => toast('Address copied'), () => toast('Couldn’t copy. Select the address and copy it yourself.')),
    'sp-id': () => { if (!X.web.setId($('#spid').value)) { $('#spid').focus(); return toast('That isn’t a Client ID. It has 32 letters and numbers.'); } X.state = 'ask'; X.error = ''; refresh(); ui.paintRail(); },
    'sp-noid': () => { X.web.clearId(); X.state = 'setup'; X.error = ''; refresh(); ui.paintRail(); },
    'sp-out': () => { X.signOut(); go('#spotify'); toast('Signed out of Spotify'); },
    'sp-retry': () => { const f = again; dlg.close(); f && f(); },
    'sp-device': (b) => { const d = devs.find((x) => x.id === b.dataset.v), f = again; dlg.close(); if (f) f(d.id); else if (!d.is_active) { X.move(d); toast(`Moving Spotify to ${d.name}`); } },
    'sp-add': async () => { const r = await ask('Add a playlist or album', [['splink', 'Paste its link. In Spotify, choose Share, then Copy link.', '']], 'Add'); if (!r) return; toast('Looking it up'); const a = await X.addLink(r.splink); if (a.error) return toast(a.error); toast(a.dup ? `${a.list.name} is already here` : `Added ${a.list.name}`); go(X.href(a.list)); },
    'sp-list-more': (b) => { const l = X.list(b.dataset.l); menu({ el: b }, [l.url && ['open', 'Open in Spotify', l.url], ['sync', 'Refresh this list', () => { X.fill(l, true); toast(`Refreshing ${l.name}`); }], l.extra && ['x', 'Remove from Haadu Haadu', () => { X.forget(l); go('#spotify'); toast(`Removed ${l.name} from Haadu Haadu`); }]]); },
  });
  /* Redraws wait until no finger or mouse button is down. */
  let due = 0, down = false, full = false;
  addEventListener('pointerdown', () => { down = true; }, true); for (const n of ['pointerup', 'pointercancel']) addEventListener(n, () => { setTimeout(() => { down = false; }, 250); }, true);
  const later = () => { due = setTimeout(() => { if (down) return later(); due = 0; if (!full) return; full = false; if (['home', 'spotify', 'splist', 'spall', 'search'].includes(V.now.kind)) refresh(); else ui.paintRail(); }, 350); };
  X.on({
    lists: (l) => { if (!V.now) return; if (l && !full && V.now.kind !== 'search' && V.patch(l)) return; full = true; if (!due) later(); },
    track: (changed) => { ui.paintTrack(); if (changed) ui.paintQueue(); }, state: ui.paint, time: ui.paintTime, trouble: (t) => toast(t), device: needDevice,
  });
  main.addEventListener('scroll', () => { if (main.scrollTop + main.clientHeight > main.scrollHeight - 1200 && $('#spmore')) { V.grow(); ui.paint(); } }, { passive: true });

  document.addEventListener('click', (e) => {
    const a = e.target.closest('a[href^="#"]'); if (a) { clicked = true; if (a.getAttribute('href') === (location.hash || '#home')) main.scrollTo({ top: 0 }); return; }
    const b = e.target.closest('[data-act]'); if (b) { if (ACT[b.dataset.act]) ACT[b.dataset.act](b, e); return; }
    const li = e.target.closest('.tracks li, #queue li'); if (li) li.closest('#queue') ? ACT.jump(li) : playRow(spot(li));
  });
  document.addEventListener('contextmenu', (e) => { const li = e.target.closest('.tracks li, #queue li'); if (li && !e.target.closest('a')) { e.preventDefault(); const s = spot(li); songMenu({ x: e.clientX, y: e.clientY }, s.id, s); } });
  const search = (v) => { V.q = v; try { sessionStorage.setItem('haadu.q', v); } catch { /* private mode */ } $('[data-act=clear-q]').hidden = !v; V.now = V.resolve('#search'); $('#results').innerHTML = V.results(); main.scrollTop = 0; ui.paint(); };
  document.addEventListener('input', (e) => {
    const el = e.target;
    if (el.id === 'q') search(el.value); else if (el.id === 'vol') P.volume(el.value / 100); else if (el.id === 'sf') { V.filter(el.value); ui.paint(); } else if (el.id === 'spsort') { S.spotSort = el.value; save(); V.filter($('#sf').value); ui.paint(); } else if (el.id === 'filesort') { S.fileSort = el.value; save(); refresh(); } else if (el.classList.contains('seek')) {
      el.dataset.held = 1; const p = +el.value, d = P.dur(); el.parentElement.style.setProperty('--p', `${p / d * 100}%`); for (const x of $$('.t0')) x.textContent = ui.mmss(p); el.setAttribute('aria-valuetext', `${ui.mmss(p)} of ${ui.mmss(d)}`);
    }
  });
  document.addEventListener('change', (e) => { if (e.target.classList.contains('seek')) { delete e.target.dataset.held; P.seek(+e.target.value); } });
  document.addEventListener('keydown', (e) => {
    if (e.key === 'Enter' && e.target.id === 'spid') return ACT['sp-id'](); const t = e.target, typing = t.matches('input:not([type=range]):not([type=checkbox]),textarea,select'), slider = t.matches('input[type=range]');
    if (e.key === 'Escape') { if (dlg.open) return; if (!stage.hidden && !(innerWidth <= 1180 && !queue.hidden)) return closeStage(); if (!queue.hidden) return toggleQueue(false); }
    if (t.dataset?.act === 'hand' && (e.key === 'ArrowUp' || e.key === 'ArrowDown')) { e.preventDefault(); const s = spot(t), to = s.i + (e.key === 'ArrowUp' ? -1 : 1), box = t.closest('[data-key]'), n = $$('li', box).length; const lo = +$('li', box).dataset.i; if (to >= lo && to < lo + n) { moveRow(s.list, s.i, to); $(`[data-key="${s.list}"] li[data-i="${to}"] .hand`)?.focus(); } return; }
    if (typing || dlg.open || e.ctrlKey || e.metaKey || e.altKey) return;
    const k = e.key.toLowerCase();
    if (k === ' ' && !t.closest('button,a,input')) { e.preventDefault(); P.toggle(); } else if ((k === 'arrowleft' || k === 'arrowright') && !slider) { e.preventDefault(); const f = k === 'arrowright'; if (e.shiftKey) f ? P.next() : P.prev(); else P.nudge(f ? 5 : -5); } else if (e.shiftKey && (k === 'arrowup' || k === 'arrowdown') && !slider) { e.preventDefault(); P.volume(S.vol + (k === 'arrowup' ? .05 : -.05)); } else if (k === '/') { e.preventDefault(); if (!stage.hidden || shown !== '#search') go('#search'); $('#q')?.focus(); setTimeout(() => $('#q')?.focus(), 50); } else if (k === '?') keysHelp(); else ({ l: ACT['like-now'], q: () => toggleQueue(), f: () => (stage.hidden ? showStage() : closeStage()), s: P.shuffle, r: P.repeat, m: P.mute }[k] || (() => {}))();
  });

  // ---- drag to reorder ----
  function moveRow(list, a, b) { if (a === b) return; if (list === 'playlist') { const p = Lib.playlist(V.now.id), ids = Lib.known(p.ids); ids.splice(b, 0, ...ids.splice(a, 1)); p.ids = ids; save(); refresh(); } else P.move(list, a, b); }
  document.addEventListener('pointerdown', (e) => {
    const h = e.target.closest('.hand'); if (!h || e.button) return; e.preventDefault();
    const li = h.closest('li'), box = li.closest('[data-key]'), rows = $$('li', box), from = rows.indexOf(li), H = li.offsetHeight, scroller = li.closest('main,#queue'), y0 = e.clientY + scroller.scrollTop; let to = from, y = e.clientY, raf = 0;
    li.classList.add('lift'); box.classList.add('sorting'); h.setPointerCapture(e.pointerId);
    const place = () => { const dy = y + scroller.scrollTop - y0; li.style.transform = `translateY(${dy}px)`; to = Math.max(0, Math.min(rows.length - 1, from + Math.round(dy / H))); rows.forEach((r, i) => { if (r !== li) r.style.transform = i > from && i <= to ? `translateY(${-H}px)` : i < from && i >= to ? `translateY(${H}px)` : ''; }); };
    const edge = () => { const r = scroller.getBoundingClientRect(), v = y < r.top + 60 ? -8 : y > r.bottom - 60 ? 8 : 0; if (v) { scroller.scrollTop += v; place(); } raf = requestAnimationFrame(edge); }; raf = requestAnimationFrame(edge);
    const mv = (m) => { y = m.clientY; place(); };
    const up = (u) => { cancelAnimationFrame(raf); h.removeEventListener('pointermove', mv); h.removeEventListener('pointerup', up); h.removeEventListener('pointercancel', up); box.classList.remove('sorting'); li.classList.remove('lift'); rows.forEach((r) => { r.style.transform = ''; }); if (u.type === 'pointerup' && to !== from) moveRow(box.dataset.key, +li.dataset.i, +rows[to].dataset.i); };
    h.addEventListener('pointermove', mv); h.addEventListener('pointerup', up); h.addEventListener('pointercancel', up);
  });

  // ---- start ----
  P.on({ track: () => { ui.paintTrack(); ui.paintQueue(); }, state: ui.paint, time: ui.paintTime, queue: () => { ui.paint(); ui.paintQueue(); }, volume: ui.paintVolume, sleep: () => { ui.paint(); if (dlg.open && $('#xf,#eqon', dlg)) sound(); }, error: (t) => toast(t.file ? `Couldn’t play ${t.title}. The file may be damaged.` : `Couldn’t play ${t.title}. Check your connection.`) });
  try { V.q = sessionStorage.getItem('haadu.q') || ''; } catch { /* private mode */ }
  $('#railnew').innerHTML = ic('plus');
  ui.shell(); await Files.load(); P.ready(); E.applyVolume(); ui.paintTrack(); ui.paintVolume(); route(); X.begin();
  const app = window.Capacitor?.isNativePlatform?.();
  if (!app && self.origin !== 'null' && 'serviceWorker' in navigator && location.protocol !== 'file:') navigator.serviceWorker.register('sw.js').then(() => { HAADU.canOffline = 'caches' in window; if (/^#release/.test(shown)) refresh(); }).catch(() => {});
})();
