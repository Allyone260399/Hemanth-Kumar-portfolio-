/* Pages. resolve() says which songs a link stands for; render() returns the page for it. */
(() => {
  const { S, tracks, Lib, Files, RELEASES, MIXES, MOODS, player: P, ui } = HAADU;
  const { esc, ic, mmss, span, count, field, pile, card, mixCard, list, sleeve } = ui;
  const all = () => [...tracks.values()];
  const total = (ids) => ids.reduce((s, id) => s + (tracks.get(id)?.dur || 0), 0);
  const songs = (ids) => `${count(ids.length, 'song')}, ${span(total(ids))}`;
  const V = HAADU.views = { q: '' };

  const resolve = V.resolve = (href) => {
    const [, kind, id] = href.match(/^#([a-z]+)-?(.*)$/) || [];
    let ids = [], name = '';
    if (kind === 'release') { const r = Lib.release(id); if (r) { ids = r.ids; name = r.title; } }
    if (kind === 'mix') { const m = MIXES.find((x) => x.id === id); if (m) { ids = m.ids; name = m.title; } }
    if (kind === 'mood') { const m = MOODS.find((x) => x.id === id); if (m) { ids = all().filter((t) => t.moods.includes(id)).map((t) => t.id); name = m.title; } }
    if (kind === 'artist') { ids = all().filter((t) => t.artistId === decodeURIComponent(id)).map((t) => t.id); name = ids.length ? tracks.get(ids[0]).artist : ''; }
    if (kind === 'playlist') { const p = Lib.playlist(id); if (p) { ids = Lib.known(p.ids); name = p.name; } }
    if (kind === 'liked') { ids = Lib.known(S.liked); name = 'Liked songs'; }
    if (kind === 'files') { ids = sorted(); name = 'Your files'; }
    if (kind === 'search') { ids = V.q ? find(V.q).songs : all().map((t) => t.id); name = V.q ? `“${V.q}”` : 'All songs'; }
    if (kind === 'listening') { ids = top().map((x) => x[0]); name = 'Your most played'; }
    if (kind === 'splist') return { kind, id, ids, name: HAADU.spot.list(id)?.name || '', rows: V.rowsOf(kind, id), src: { name, href } };
    return { kind, id, ids, name, src: { name, href } };
  };
  const sorted = () => { const ids = Files.ids(), k = { title: 'title', artist: 'artist' }[S.fileSort]; return k ? ids.sort((a, b) => tracks.get(a)[k].localeCompare(tracks.get(b)[k])) : ids; };
  const top = () => Object.entries(S.secs).filter(([id, s]) => tracks.has(id) && s >= 1).sort((a, b) => b[1] - a[1]);

  const goBtn = (href) => `<button class="btn go" data-act="play-page" data-href="${esc(href)}" data-n="play">${ic('play')}<span>Play</span></button><button class="btn" data-act="shuffle-page" data-href="${esc(href)}">${ic('shuffle')}Shuffle</button>`;
  const more = (href) => `<button class="ib" data-act="page-more" data-href="${esc(href)}" aria-label="More" aria-haspopup="menu">${ic('more')}</button>`;
  const sec = (title, body, link = '') => `<section class="sec"><header><h2>${title}</h2>${link}</header>${body}</section>`;
  const relCard = (r) => card('#release-' + r.id, `<img src="${r.art}" alt="">`, r.title, r.artist);
  const artistsOf = () => { const m = new Map(); for (const t of all()) if (!m.has(t.artistId)) m.set(t.artistId, t); return [...m.values()]; };
  const artistCard = (t) => card('#artist-' + t.artistId, `<img src="${esc(t.art)}" alt="">`, t.artist, 'Artist', 'round');
  const listCard = (p) => card('#playlist-' + p.id, pile(p.ids), p.name, count(Lib.known(p.ids).length, 'song'));
  const likedCard = () => card('#liked', `<span class="heart">${ic('heart')}</span>`, 'Liked songs', count(Lib.known(S.liked).length, 'song'));
  const hrefCard = (r) => {
    const { kind, id, ids, name } = resolve(r.href); if (!ids.length || kind === 'search' || kind === 'listening') return '';
    if (kind === 'release') return relCard(Lib.release(id));
    if (kind === 'artist') return artistCard(tracks.get(ids[0]));
    if (kind === 'liked') return likedCard();
    if (kind === 'playlist') return listCard(Lib.playlist(id));
    const m = [...MIXES, ...MOODS].find((x) => x.id === id);
    return card(r.href, m ? `<img src="art/${m.of}.svg" alt="">` : pile(ids), name, { mix: 'Mix', mood: 'Mood', files: count(ids.length, 'song') }[kind]);
  };
  const missing = `<div class="plain"><h1>Nothing here</h1></div><section class="sec"><p class="empty">This page may have been deleted. <a href="#home"><u>Go to Home</u></a></p></section>`;

  const PAGES = V.pages = {
    home() {
      const mineFirst = V.spotHome();
      const r = HAADU.featured, href = '#release-' + r.id, back = S.recent.map(hrefCard).filter(Boolean).slice(0, 6), mine = Files.ids().length;
      return `<div class="home">${mineFirst}${mineFirst.startsWith('<div class="field') ? '' : `<div class="field" style="${field(r)}"><div class="say"><h1><a href="${href}">${esc(r.title)}</a></h1><p>${esc(r.about)}</p><p class="meta">${esc(r.artist)}, ${esc(r.genre.toLowerCase())}. ${songs(r.ids)}.</p><div class="acts">${goBtn(href)}</div></div>${sleeve(tracks.get(r.ids[0]), r.id)}</div>`}
${sec('Mixes for the day', `<ul class="mixes">${MIXES.map((m) => mixCard(m, '#mix-' + m.id)).join('')}</ul>`)}
${back.length ? sec('Jump back in', `<ul class="shelf">${back.join('')}</ul>`) : ''}
${sec('Records', `<ul class="shelf">${RELEASES.map(relCard).join('')}</ul>`)}
<div class="own"><div><h2>${mine ? `${count(mine, 'song')} of your own` : 'Bring your own songs'}</h2><p>Add MP3, M4A, FLAC, OGG or WAV files. They stay on this device, play offline, and keep their titles and covers.</p></div><button class="btn go" data-act="import">${ic('folder')}Add songs</button></div>
<p class="sec dim" style="padding-block:20px 28px">The records here are demo music written in code for Haadu Haadu. The artists are made up.</p></div>`;
    },
    release(id, r0) {
      const r = Lib.release(id); if (!r) return missing;
      const href = '#release-' + id, kept = S.offline.includes(id), others = RELEASES.filter((x) => x !== r).sort((a, b) => near(b, r) - near(a, r)).slice(0, 4);
      return `<div class="field" style="${field(r)}"><div class="say"><h1>${esc(r.title)}</h1><p>${esc(r.about)}</p><p class="meta"><a href="#artist-${r.artistId}"><b>${esc(r.artist)}</b></a>, ${esc(r.genre.toLowerCase())}, ${r.year}. ${songs(r.ids)}.</p><div class="acts">${goBtn(href)}${HAADU.canOffline ? `<button class="btn" data-act="offline" data-id="${id}" aria-pressed="${kept}">${ic(kept ? 'check' : 'save')}${kept ? 'Offline' : 'Keep offline'}</button>` : ''}${more(href)}</div></div>${sleeve(tracks.get(r.ids[0]), r.id)}</div>
<section class="sec norel">${list(r.ids, { no: true })}</section>${sec('More like this', `<ul class="shelf">${others.map(relCard).join('')}</ul>`)}`;
    },
    artist(_, r) {
      if (!r.ids.length) return missing;
      const t = tracks.get(r.ids[0]), recs = RELEASES.filter((x) => x.artistId === t.artistId);
      return `<div class="field word" style="${field(t)}"><div class="say"><h1>${esc(t.artist)}</h1><p class="meta">${songs(r.ids)}${t.genre ? `, ${esc(t.genre.toLowerCase())}` : ''}</p><div class="acts">${goBtn(r.src.href)}${more(r.src.href)}</div></div><img class="pic" src="${esc(t.art)}" alt=""></div>
<section class="sec">${list(r.ids)}</section>${recs.length ? sec('Records', `<ul class="shelf">${recs.map(relCard).join('')}</ul>`) : ''}`;
    },
    mix(id, r) {
      const m = MIXES.find((x) => x.id === id); if (!m) return missing;
      return `<div class="field word" style="${field(m)}"><div class="say"><h1>${esc(m.title)}</h1><p>${esc(m.about)}</p><p class="meta">${songs(m.ids)}</p><div class="acts">${goBtn(r.src.href)}${more(r.src.href)}</div></div><img class="pic" src="art/${m.of}.svg" alt=""></div><section class="sec">${list(m.ids)}</section>`;
    },
    mood(id, r) {
      const m = MOODS.find((x) => x.id === id); if (!m) return missing;
      return `<div class="field word" style="${field(m)}"><div class="say"><h1>${esc(m.title)}</h1><p class="meta">${songs(r.ids)}</p><div class="acts">${goBtn(r.src.href)}${more(r.src.href)}</div></div><img class="pic" src="art/${m.of}.svg" alt=""></div><section class="sec">${list(r.ids)}</section>`;
    },
    playlist(id, r) {
      const p = Lib.playlist(id); if (!p) return missing;
      const t = tracks.get(r.ids[0]) || tracks.get(RELEASES[0].ids[0]), ideas = P.similar(t, r.ids, 5);
      return `<div class="field word" style="${field(t)}"><div class="say"><h1>${esc(p.name)}</h1><p class="meta">${r.ids.length ? songs(r.ids) : 'No songs yet'}</p><div class="acts">${r.ids.length ? goBtn(r.src.href) : ''}${more(r.src.href)}</div></div>${pile(r.ids).replace('<img src', '<img class="pic sq" src')}</div>
<section class="sec">${r.ids.length ? list(r.ids, { sort: true, key: 'playlist' }) : '<p class="empty"><b>Start this playlist</b>Add songs from the list below, or choose “Add to playlist” from any song’s menu.</p>'}</section>
${ideas.length ? sec(r.ids.length ? 'Would fit here' : 'Songs to start with', list(ideas, { key: 'ideas' }).replace(/data-act="like" aria-label="Like ([^"]*)" aria-pressed="\w+">.*?<\/svg>/gs, (_, n) => `data-act="add-here" aria-label="Add ${n} to this playlist">${ic('plus')}`).replace(/ib like (on)?/g, 'ib ')) : ''}`;
    },
    liked(_, r) {
      const t = tracks.get(r.ids[0]) || tracks.get('outer-ring-road');
      return `<div class="field word" style="--b:var(--red);--f:var(--bg)"><div class="say"><h1>Liked songs</h1><p class="meta">${r.ids.length ? songs(r.ids) : 'None yet'}</p><div class="acts">${r.ids.length ? goBtn('#liked') + more('#liked') : ''}</div></div>${r.ids.length ? pile(r.ids).replace('<img src', '<img class="pic sq" src') : ''}</div>
<section class="sec">${r.ids.length ? list(r.ids) : '<p class="empty"><b>Songs you like collect here</b>Tap the heart next to any song, or press L while it plays.<br><a class="btn" href="#search">Find a song</a></p>'}</section>`;
    },
    files(_, r) {
      return `<div class="plain"><h1>Your files</h1><div class="chips">${r.ids.length ? `<label><span class="sr">Sort by</span><select id="filesort">${[['added', 'Newest first'], ['title', 'By title'], ['artist', 'By artist']].map(([v, l]) => `<option value="${v}"${(S.fileSort || 'added') === v ? ' selected' : ''}>${l}</option>`).join('')}</select></label>` : ''}<button class="btn go" data-act="import">${ic('folder')}Add songs</button></div></div>
<section class="sec">${r.ids.length ? `<p class="dim" style="margin-bottom:8px">${songs(r.ids)}, stored on this device only</p>${list(r.ids)}` : '<p class="empty"><b>Play the music you already own</b>Choose audio files, or drop them anywhere on this page. Haadu Haadu reads the title, artist and cover from each one. Nothing is uploaded.</p>'}</section>`;
    },
    library() {
      const tab = S.libTab || 'all', on = (k) => tab === 'all' || tab === k;
      const chip = (k, l) => `<button class="chip" data-act="tab" data-k="${k}" aria-pressed="${tab === k}" id="tab-${k}">${l}</button>`;
      return `<div class="plain"><h1>Library</h1><div class="chips">${chip('all', 'Everything')}${chip('playlists', 'Playlists')}${chip('records', 'Records')}${chip('artists', 'Artists')}</div></div>
${on('playlists') ? sec('Playlists', `<ul class="shelf">${likedCard()}${Files.ids().length ? hrefCard({ href: '#files' }) : ''}${S.playlists.map(listCard).join('')}</ul>`, `<button class="btn" data-act="new-playlist" id="libnew">${ic('plus')}New playlist</button>`) : ''}
<section class="sec"><div class="chips"><a class="btn" href="#files">${ic('folder')}Your files</a><a class="btn" href="#listening">${ic('stats')}Your listening</a><button class="btn" data-act="keys">Keyboard shortcuts</button></div></section>
${on('records') ? sec('Records', `<ul class="shelf">${RELEASES.map(relCard).join('')}</ul>`) : ''}${on('artists') ? sec('Artists', `<ul class="shelf">${artistsOf().map(artistCard).join('')}</ul>`) : ''}`;
    },
    search() {
      return `<h1 class="sr">Search</h1><div class="find"><div class="box">${ic('search')}<input id="q" type="search" placeholder="Songs, artists, records, moods" aria-label="Search" autocomplete="off" spellcheck="false" enterkeyhint="search" value="${esc(V.q)}"><button class="ib" data-act="clear-q" aria-label="Clear search"${V.q ? '' : ' hidden'}>${ic('x')}</button></div></div><div id="results">${V.results()}</div>`;
    },
    listening() {
      const t = top(), sum = Object.values(S.secs).reduce((a, b) => a + b, 0);
      if (!t.length || sum < 5) return '<div class="plain"><h1>Your listening</h1></div><section class="sec"><p class="empty"><b>Play something first</b>Haadu Haadu counts the time you spend with each song and shows it here. The numbers never leave this device.</p></section>';
      const days = Array.from({ length: 7 }, (_, i) => { const d = new Date(); d.setDate(d.getDate() - 6 + i); return [i === 6 ? 'Today' : d.toLocaleDateString(undefined, { weekday: 'long' }), S.days[`${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`] || 0]; });
      const by = new Map(); for (const [id, s] of t) { const k = tracks.get(id); const v = by.get(k.artistId) || [k, 0]; v[1] += s; by.set(k.artistId, v); }
      const bar = (label, v, max, c, end) => `<li><span>${label}</span><i style="width:${(v / max * 100).toFixed(1)}%;${c ? `--b:${c}` : ''}"></i><em>${end || (v < 60 ? Math.round(v) + ' sec' : span(v))}</em></li>`;
      const dm = Math.max(...days.map((d) => d[1]), 1), arts = [...by.values()].sort((a, b) => b[1] - a[1]).slice(0, 5);
      return `<div class="plain"><h1>Your listening</h1><button class="btn" data-act="forget">Clear history</button></div><section class="sec"><p class="big">${sum < 60 ? Math.round(sum) + ' sec' : span(sum)}</p><p class="dim">of music played on this device</p></section>
<div class="two sec"><div><h2>Last seven days</h2><ul class="bars">${days.map(([l, v]) => bar(l, v, dm, '', v ? '' : '0 min')).join('')}</ul></div><div><h2>Top artists</h2><ul class="bars">${arts.map(([k, v]) => bar(`<a href="#artist-${esc(k.artistId)}">${esc(k.artist)}</a>`, v, arts[0][1], k.bg === '#1f1b26' ? 'var(--dim)' : k.bg)).join('')}</ul></div></div>
${sec('Most played songs', list(t.slice(0, 10).map((x) => x[0])))}`;
    },
  };
  const near = (a, b) => a.tracks.flatMap((t) => t[2].split(' ')).filter((m) => b.tracks.some((t) => t[2].includes(m))).length;

  // ---- search: ignores case and accents, forgives one wrong letter in longer words ----
  const norm = (s) => String(s).toLowerCase().normalize('NFKD').replace(/\p{Diacritic}/gu, '');
  const slip = (a, b) => { // true when a is within one edit of the start of b
    if (a.length < 4) return false;
    for (let i = 0; i < a.length; i++) if (a[i] !== b[i]) return b.startsWith(a.slice(i + 1), i + 1) || b.startsWith(a.slice(i), i + 1) || b.startsWith(a.slice(i + 1), i) || (a[i] === b[i + 1] && a[i + 1] === b[i] && b.startsWith(a.slice(i + 2), i + 2));
    return true;
  };
  const score = (q, fields) => {
    let sum = 0;
    for (const w of q.split(/\s+/)) {
      let best = 0;
      fields.forEach(([s, weight]) => { const x = norm(s), ws = x.split(/[^\p{L}\p{N}]+/u); const v = x.startsWith(q) ? 4 : ws.some((k) => k.startsWith(w)) ? 3 : x.includes(w) ? 2 : ws.some((k) => slip(w, k)) ? 1 : 0; best = Math.max(best, v * weight); });
      if (!best) return 0; sum += best;
    }
    return sum;
  };
  const rank = (arr, q, f) => arr.map((x) => [x, score(q, f(x))]).filter((x) => x[1]).sort((a, b) => b[1] - a[1]);
  V.norm = norm; V.rank = rank;
  const find = (text) => {
    const q = norm(text).trim(); if (!q) return { songs: [], recs: [], arts: [], lists: [], best: null };
    const s = rank(all(), q, (t) => [[t.title, 3], [t.artist, 2], [t.release, 1.8], [t.genre, 1.2], [t.moods.join(' '), 1]]), r = rank(RELEASES, q, (x) => [[x.title, 3], [x.artist, 2], [x.genre, 1.5]]), a = rank(artistsOf(), q, (t) => [[t.artist, 3.1]]), l = rank(S.playlists, q, (p) => [[p.name, 3]]);
    const lead = [[a, (t) => ({ t, title: t.artist, sub: 'Artist', href: '#artist-' + t.artistId })], [r, (x) => ({ t: tracks.get(x.ids[0]), title: x.title, sub: `Record by ${x.artist}`, href: '#release-' + x.id })]].filter(([x]) => x.length).sort((x, y) => y[0][0][1] - x[0][0][1])[0];
    return { songs: s.map((x) => x[0].id), recs: r.map((x) => x[0]), arts: a.map((x) => x[0]), lists: l.map((x) => x[0]), best: lead ? lead[1](lead[0][0][0]) : null };
  };
  V.results = () => {
    if (!V.q.trim()) return sec('Moods', `<ul class="moods">${MOODS.map((m) => mixCard(m, '#mood-' + m.id)).join('')}</ul>`) + sec('All songs', list(all().map((t) => t.id)));
    const r = find(V.q), b = r.best, sp = V.spotFind(V.q), spot = V.spotResults(sp);
    if (!spot && !r.songs.length && !r.recs.length && !r.arts.length && !r.lists.length) return `<section class="sec"><p class="empty"><b>No match for “${esc(V.q)}”</b>Check the spelling, or try a mood such as focus, drive or unwind. If you own the song, you can add the file.<br><button class="btn" data-act="import">${ic('folder')}Add songs</button></p></section>`;
    const body = r.songs.length ? `<div><h2 style="margin-bottom:8px">Songs</h2>${list(r.songs.slice(0, 20))}</div>` : '';
    return `${spot}<section class="sec">${b ? `<div class="top"><div class="best" style="${field(b.t)}"><img src="${esc(b.t.art)}" alt=""><div><a href="${b.href}"><b>${esc(b.title)}</b></a><p>${esc(b.sub)}</p></div>${ui.playBtn(b.href, b.title)}</div>${body}</div>` : body}</section>
${r.recs.length ? sec('Records', `<ul class="shelf">${r.recs.map(relCard).join('')}</ul>`) : ''}${r.lists.length ? sec('Your playlists', `<ul class="shelf">${r.lists.map(listCard).join('')}</ul>`) : ''}${r.arts.length > 1 ? sec('Artists', `<ul class="shelf">${r.arts.map(artistCard).join('')}</ul>`) : ''}`;
  };
  V.render = (href) => { const r = resolve(href), f = PAGES[r.kind] || PAGES.home; V.now = PAGES[r.kind] ? r : resolve('#home'); return f(r.id, r) + '<div class="pad"></div>'; };
})();
