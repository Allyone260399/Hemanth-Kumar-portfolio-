/* The Spotify pages: the library, one list, and every song together. Rows play in Spotify's app or, on a website, in this page. */
(() => {
  const { S, ui, views: V, spot: X } = HAADU;
  const { esc, ic, mmss, span, count, field, playBtn } = ui;
  const STEP = 100, grown = new Map(), typed = new Map();
  const total = (rows) => rows.reduce((s, [u]) => s + (X.songs.get(u)?.dur || 0), 0);
  const num = (n) => n.toLocaleString();
  const pal = (l) => ({ bg: l.pal[0], ink: l.pal[1], hi: l.pal[2] });
  /* Claude's page can't load Spotify's covers. There a list's sleeve is its name set large in its colour. */
  const sleeve = (l, cls = '') => (l.pic ? `<img class="slp ${cls}" src="${esc(l.pic)}" alt="" loading="lazy">` : l.liked ? `<span class="heart ${cls}">${ic('heart')}</span>` : `<span class="slv ${cls}" style="${field(pal(l))};--h:${l.pal[2]}"><span${tall(l.name)}>${esc(l.name)}</span></span>`);
  const size = (l) => (l.locked ? 'Songs hidden by Spotify' : l.state === 'failed' && !l.ids.length ? 'Couldn’t load' : l.total == null && !l.ids.length ? 'Loading' : count(l.state === 'ready' ? l.ids.length : l.total ?? l.ids.length, 'song'));
  /* Spotify asks for its logo and a link back wherever its content is shown. The logo comes from Spotify and is never altered. */
  const mark = (url, name, on = '') => `<a class="spl" href="${esc(url || 'https://open.spotify.com/')}" target="_blank" rel="noopener" aria-label="Open ${esc(name)} in Spotify">${on ? `<img src="art/spotify-${on}.svg" alt="">` : '<picture><source srcset="art/spotify-white.svg" media="(prefers-color-scheme: dark)"><img src="art/spotify-black.svg" alt=""></picture>'}<span>Open Spotify</span></a>`;
  const onInk = (ink) => (parseInt(ink.slice(1, 3), 16) > 128 ? 'white' : 'black');
  const listCard = (l) => X.web ? `<li class="card low"><a href="${X.href(l)}" tabindex="-1" aria-hidden="true">${sleeve(l)}</a><div><a class="x" href="${X.href(l)}"><b>${esc(l.name)}</b><small>${size(l)}</small></a>${playBtn(X.href(l), l.name)}</div></li>` : `<li class="card"><span class="art"><a href="${X.href(l)}" tabindex="-1" aria-hidden="true">${sleeve(l)}</a>${playBtn(X.href(l), l.name)}</span><a class="x" href="${X.href(l)}"><b>${esc(l.name)}</b><small>${size(l)}</small></a></li>`;
  const tall = (s) => (/[\u0900-\u0DFF]/.test(s) ? ' class="tall"' : ''); // Indian scripts need more room between lines
  const segs = typeof Intl !== 'undefined' && Intl.Segmenter ? new Intl.Segmenter() : null;
  const initial = (s) => { for (const c of segs ? [...segs.segment(s)].map((x) => x.segment) : s) if (/[\p{L}\p{N}]/u.test(c)) return c.toUpperCase(); return '•'; };
  const tile = (s) => s.thumb ? `<img class="tile" src="${esc(s.thumb)}" alt="" loading="lazy">` : `<span class="tile" style="${field(s)}" aria-hidden="true">${esc(initial(s.title))}</span>`;
  const row = ([u, l, i], n) => {
    const s = X.songs.get(u); if (!s) return '';
    return `<li data-id="${esc(u)}" data-l="${l.id}" data-i="${i}"${s.stuck ? ' class="off"' : ''}><button class="num" data-act="row" aria-label="Play ${esc(s.title)}"><i>${n + 1}</i>${ic('play')}</button>${tile(s)}<div class="ti"><b>${esc(s.title)}</b><span>${esc(s.artist)}</span></div><span class="rel">${esc(s.release)}</span><span></span><span class="dur">${mmss(s.dur)}</span><button class="ib" data-act="more" aria-label="More for ${esc(s.title)}" aria-haspopup="menu">${ic('more')}</button></li>`;
  };

  const rowsOf = (kind, id) => { if (kind === 'spall') { const a = [...X.all()], k = { title: 'title', artist: 'artist' }[S.spotSort]; return k ? a.sort((x, y) => X.songs.get(x[0])[k].localeCompare(X.songs.get(y[0])[k])) : a; } const l = X.list(id); return l ? l.ids.map((u, i) => [u, l, i]) : []; };
  const shown = () => { const { kind, id } = V.now, q = V.norm(typed.get(V.now.src.href) || '').trim(), rows = rowsOf(kind, id); return q ? V.rank(rows, q, ([u]) => { const s = X.songs.get(u); return [[s.title, 3], [s.artist, 2], [s.release, 1.8]]; }).map((x) => x[0]) : rows; };
  const body = () => {
    const href = V.now.src.href, rows = shown(), n = Math.min(rows.length, grown.get(href) || STEP), q = typed.get(href);
    if (!rows.length) return q ? `<p class="empty"><b>No match for “${esc(q)}”</b>Check the spelling, or clear the box to see everything.</p>` : '';
    return `<ol class="tracks sp" data-key="spot">${rows.slice(0, n).map(row).join('')}</ol>${n < rows.length ? `<p class="dim more" id="spmore">Showing ${num(n)} of ${num(rows.length)}</p>` : ''}`;
  };
  /* Long lists are drawn a hundred rows at a time as you scroll. */
  V.grow = () => {
    const ol = document.querySelector('.tracks.sp'), end = document.querySelector('#spmore'); if (!ol || !end) return; const href = V.now.src.href, rows = shown(), at = ol.children.length, n = Math.min(rows.length, at + STEP); grown.set(href, n);
    ol.insertAdjacentHTML('beforeend', rows.slice(at, n).map((r, k) => row(r, at + k)).join('')); if (n < rows.length) end.textContent = `Showing ${num(n)} of ${num(rows.length)}`; else end.remove();
  };
  V.filter = (text) => { typed.set(V.now.src.href, text); grown.delete(V.now.src.href); document.querySelector('#spbody').innerHTML = body(); };
  const filterBox = (href, label) => `<div class="box small">${ic('search')}<input id="sf" type="search" placeholder="${label}" aria-label="${label}" autocomplete="off" spellcheck="false" value="${esc(typed.get(href) || '')}"></div>`;

  const about = () => (X.web && !X.web.app ? 'Songs play right here, through Spotify.' : 'Songs play in your Spotify app. Haadu Haadu is the remote control.');
  const privacy = () => `<details class="priv"><summary>What Haadu Haadu does with your Spotify data</summary><p>Haadu Haadu reads your playlists, liked songs, saved albums, recently played songs and what is playing, only to show and play them here.${X.web.app ? '' : ' Spotify’s player also needs permission to see your email address and account type. Haadu Haadu never looks at them.'}</p><p>Everything goes straight between this ${X.web.app ? 'phone' : 'browser'} and Spotify. Your sign-in stays in this ${X.web.app ? 'phone' : 'browser'} and nothing is sent to anyone else. Sign out deletes it. To remove Haadu Haadu’s access completely, open <a href="https://www.spotify.com/account/apps/" target="_blank" rel="noopener"><u>Apps in your Spotify account</u></a> and choose Remove access.</p></details>`;
  const step = (title, text) => `<li><b>${title}</b><p>${text}</p></li>`;
  /* Shown until this site has a Client ID. Visitors don't see a link to it. */
  const setup = () => `<div class="plain"><h1>Play Spotify in Haadu Haadu</h1></div><section class="sec tight"><p class="dim lead">Spotify needs to know which ${X.web.app ? 'app' : 'site'} is asking, so this takes a few minutes, once. You need Spotify Premium${X.web.app ? ' and the Spotify app on this phone' : ''}. It is for personal use only${X.web.app ? '' : ', so no ads or payments on this site'}.</p></section>
<section class="sec"><ol class="steps">${step('Create an app at Spotify', 'Open <a href="https://developer.spotify.com/dashboard" target="_blank" rel="noopener"><u>Spotify’s developer dashboard</u></a>, sign in with your Premium account and choose Create app. Give it a name without the word Spotify, such as Haadu Haadu, and any description.')}
${step('Add this address under Redirect URIs', `<span class="copy"><code>${esc(X.web.home)}</code><button class="btn" data-act="sp-copy">Copy</button></span>${X.web.app ? 'It has to match exactly. If you already made one for Haadu Haadu’s website, open it and add this address too.' : 'It has to match exactly, including the slash at the end.'}`)}
${step('Accept the terms and save', `If the form asks which APIs you’ll use, tick Web API${X.web.app ? '' : ' and Web Playback SDK'}.`)}
${step('Paste the app’s Client ID here', `<span class="copy"><input id="spid" class="in" aria-label="Client ID" autocomplete="off" spellcheck="false" maxlength="80"><button class="btn go" data-act="sp-id">Continue</button></span>It’s on the app’s page after you save. It isn’t a password. Don’t paste the Client Secret: Haadu Haadu never needs it.`)}</ol></section>`;
  const gate = () => {
    if (X.state === 'setup') return setup();
    if (X.web && X.state === 'ask') return `<div class="plain"><h1>Your Spotify</h1></div><section class="sec"><p class="empty"${X.error ? ' role="alert"' : ''}><b>${X.error ? 'You’re not signed in' : 'Play your Spotify songs here'}</b>${X.error ? esc(X.error) : X.web.app ? 'Sign in to see your liked songs and playlists. They play through the Spotify app on this phone. You need Spotify Premium.' : 'Sign in to see your liked songs and playlists and play them in this page. You need Spotify Premium, and the owner of this site has to add your account first.'}<br><button class="btn" data-act="sp-connect">Sign in with Spotify</button></p>${X.web.own() ? '<p class="dim">Wrong Client ID? <button class="txt" data-act="sp-noid">Set it up again</button></p>' : ''}${privacy()}</section>`;
    if (X.state === 'off') return '<div class="plain"><h1>Spotify</h1></div><section class="sec"><p class="empty"><b>Not available here</b>Haadu Haadu can’t reach Spotify from this address. It works on a secure (https) website, or in Claude with the Spotify connector turned on.</p></section>';
    if (X.state === 'ask') return `<div class="plain"><h1>Your Spotify</h1></div><section class="sec"><p class="empty"><b>See your liked songs and playlists here</b>Claude will ask you to let Haadu Haadu use your Spotify. ${about()}<br><button class="btn" data-act="sp-connect">Load my Spotify library</button></p></section>`;
    if (X.state === 'error') return `<div class="plain"><h1>Your Spotify</h1></div><section class="sec"><p class="empty" role="alert"><b>Haadu Haadu couldn’t load your library</b>${esc(X.error)}<br><button class="btn" data-act="sp-connect">Try again</button></p></section>`;
    if (!X.lists.length) return `<div class="plain"><h1>Your Spotify</h1></div><section class="sec"><p class="empty">${X.state === 'loading' ? '<b>Finding your playlists…</b>This takes a few seconds.' : 'No liked songs or playlists were found on this Spotify account.<br><button class="btn" data-act="sp-add">Add a playlist by link</button>'}</p></section>`;
    return '';
  };
  const tally = () => { const p = X.progress(), a = X.all(); return p.busy ? `${num(a.length)} songs so far. Loading ${Math.min(p.done + 1, p.of)} of ${count(p.of, 'list')}.` : `${num(a.length)} different ${a.length === 1 ? 'song' : 'songs'} in ${count(X.lists.length, 'list')}, ${span(total(a))}.`; };
  const missed = () => { const bad = X.lists.filter((l) => l.state === 'failed'); return bad.length ? `<p class="dim">Couldn’t load ${bad.length === 1 ? esc(bad[0].name) : count(bad.length, 'list')}. <button class="txt" data-act="sp-again">Try again</button></p>` : ''; };

  V.pages.spotify = () => {
    const g = gate(); if (g) return g;
    const lists = X.lists.filter((l) => l.type === 'playlist'), albums = X.lists.filter((l) => l.type === 'album');
    return `<div class="plain"><h1>Your Spotify</h1><div class="chips"><a class="btn go" href="#spall">${ic('queue')}All songs</a><button class="btn" data-act="sp-add">${ic('plus')}Add by link</button><button class="btn" data-act="sp-refresh"${X.state === 'loading' || X.progress().busy ? ' disabled' : ''}>${ic('sync')}Refresh</button></div></div>
<section class="sec tight"><p id="sptally">${tally()}</p><p class="dim">${about()}${X.web ? ' <button class="txt" data-act="sp-out">Sign out</button>' : ''}</p>${missed()}</section>
<section class="sec"><header><h2>Playlists</h2>${X.web ? mark('https://open.spotify.com/collection', 'your library') : ''}</header><ul class="shelf">${lists.map(listCard).join('')}</ul></section>${albums.length ? `<section class="sec"><header><h2>Albums</h2></header><ul class="shelf">${albums.map(listCard).join('')}</ul></section>` : ''}${X.web ? `<section class="sec">${privacy()}</section>` : ''}`;
  };
  V.pages.spall = () => {
    const g = gate(); if (g) return g;
    return `<div class="plain"><h1>All songs</h1><div class="chips">${filterBox('#spall', 'Find in your songs')}<label><span class="sr">Sort by</span><select id="spsort">${[['', 'By playlist'], ['title', 'By title'], ['artist', 'By artist']].map(([v, l]) => `<option value="${v}"${(S.spotSort || '') === v ? ' selected' : ''}>${l}</option>`).join('')}</select></label></div></div>
<section class="sec tight"><p id="sptally">${tally()}</p><p class="dim">Songs in more than one list are shown once.</p>${X.web ? mark('https://open.spotify.com/collection', 'your library') : ''}${missed()}</section><section class="sec" id="spbody">${body()}</section>`;
  };
  V.pages.splist = (id, r) => {
    const g = gate(); if (g) return g;
    const l = X.list(id); if (!l) return `<div class="plain"><h1>Not in your library</h1></div><section class="sec"><p class="empty">This list isn’t in your Spotify library any more. <a href="#spotify"><u>See your Spotify</u></a></p></section>`;
    X.want = id; const href = X.href(l), some = l.ids.length;
    const say = l.locked ? 'Spotify doesn’t show other apps the songs in this playlist. You can still play it' : l.state === 'ready' ? (some ? `${count(some, 'song')}, ${span(total(r.rows))}` : 'No songs yet') : l.state === 'failed' ? '' : l.total ? `Loading ${num(some)} of ${count(l.total, 'song')}` : 'Loading songs…';
    return `<div class="field word" style="${l.liked ? '--b:var(--red);--f:var(--bg)' : field(pal(l))}"><div class="say"><h1${tall(l.name)}>${esc(l.name)}</h1><p class="meta" id="spmeta">${say}${l.by && !l.liked ? `${say ? '. ' : ''}By ${esc(l.by)} on Spotify.` : ''}${l.gone ? ` ${count(l.gone, 'more song')} can’t be shown${X.web ? '' : ' because of licensing'}.` : ''}</p><div class="acts">${some || l.locked ? `<button class="btn go" data-act="play-page" data-href="${href}" data-n="play">${ic('play')}<span>Play</span></button><button class="btn" data-act="shuffle-page" data-href="${href}">${ic('shuffle')}Shuffle</button>` : ''}<button class="ib" data-act="sp-list-more" data-l="${l.id}" aria-label="More" aria-haspopup="menu">${ic('more')}</button>${X.web ? mark(l.url, l.name, l.liked ? 'white' : onInk(l.pal[1])) : ''}</div></div>${sleeve(l, 'pic sq')}</div>
${some > 20 ? `<section class="sec tight">${filterBox(href, 'Find in this list')}</section>` : ''}${l.state === 'failed' ? `<section class="sec"><p class="empty" role="alert"><b>${some ? 'Some songs are missing' : 'Haadu Haadu couldn’t load this list'}</b>${esc(l.error)}<br><button class="btn" data-act="sp-again">Try again</button></p></section>` : ''}<section class="sec" id="spbody">${body() || (l.state === 'ready' && !l.locked ? '<p class="empty">Songs you add to this list in Spotify appear here after a refresh.</p>' : '')}</section>`;
  };
  const byRecent = () => [...X.lists].filter((l) => l.ids.length || l.locked || l.state !== 'ready').sort((a, b) => ((X.recent.indexOf(a.uri) + 1) || 99) - ((X.recent.indexOf(b.uri) + 1) || 99));
  /* The top of Home: the list played last, then the rest. Empty when Spotify isn't in use. */
  V.spotHome = () => {
    if (X.state === 'setup' || (X.web && X.state === 'ask' && !S.spot.on)) return ''; // visitors see Haadu Haadu's own music first
    if (X.web && X.state === 'ask') return `<div class="own first"><div><h2>Your Spotify library</h2><p>${esc(X.error || 'Sign in again to play your songs here.')}</p></div><button class="btn go" data-act="sp-connect">Sign in with Spotify</button></div>`;
    if (X.state === 'ask' || X.state === 'error') return `<div class="own first"><div><h2>Your Spotify library</h2><p>${X.state === 'error' ? esc(X.error) : `See your liked songs and playlists here. ${about()}`}</p></div><button class="btn go" data-act="sp-connect">${X.state === 'error' ? 'Try again' : 'Load my library'}</button></div>`;
    if (X.state === 'off' || (!X.lists.length && X.state === 'ready')) return '';
    if (!X.lists.length) return '<div class="own first"><div><h2>Your Spotify library</h2><p>Finding your playlists…</p></div></div>';
    const [top, ...rest] = byRecent(); if (!top) return ''; const href = X.href(top);
    return `<div class="field word" style="${top.liked ? '--b:var(--red);--f:var(--bg)' : field(pal(top))}"><div class="say"><h1${tall(top.name)}><a href="${href}">${esc(top.name)}</a></h1><p class="meta"><span id="sphero" data-l="${top.id}">${size(top)}</span>, from your Spotify</p><div class="acts"><button class="btn go" data-act="play-page" data-href="${href}" data-n="play">${ic('play')}<span>Play</span></button><button class="btn" data-act="shuffle-page" data-href="${href}">${ic('shuffle')}Shuffle</button></div></div>${sleeve(top, 'pic sq')}</div>
<section class="sec"><header><h2>Your Spotify</h2><a href="#spotify">All ${count(X.lists.length, 'list')}</a></header>${X.web ? mark('https://open.spotify.com/collection', 'your library') : ''}<ul class="shelf">${rest.slice(0, 7).map(listCard).join('')}</ul><p class="after"><a class="btn" href="#spall">${ic('queue')}<span id="spcount">All ${num(X.all().length)} songs</span></a></p></section>`;
  };
  /* Matches from the Spotify library, for the main search page. */
  V.spotFind = (q) => { const text = V.norm(q).trim(); if (!text || !X.lists.length) return { rows: [], lists: [] }; return { rows: V.rank(X.all(), text, ([u]) => { const s = X.songs.get(u); return [[s.title, 3], [s.artist, 2], [s.release, 1.8]]; }).map((x) => x[0]), lists: V.rank(X.lists, text, (l) => [[l.name, 3]]).map((x) => x[0]) }; };
  V.spotResults = ({ rows, lists }) => `${rows.length ? `<section class="sec"><header><h2>From your Spotify</h2>${X.web ? mark('https://open.spotify.com/', 'Spotify') : ''}${rows.length > 20 ? `<span class="dim">First 20 of ${num(rows.length)}</span>` : ''}</header><ol class="tracks sp" data-key="spot">${rows.slice(0, 20).map(row).join('')}</ol></section>` : ''}${lists.length ? `<section class="sec"><header><h2>Spotify playlists</h2></header><ul class="shelf">${lists.slice(0, 6).map(listCard).join('')}</ul></section>` : ''}`;
  /* While lists load, only the numbers and the first rows change, so a tap is never lost to a redraw. False asks for a full redraw. */
  V.patch = (l) => {
    const { kind, id } = V.now, $ = ui.$, put = (q, t) => { const el = $(q); if (el) el.textContent = t; };
    if (kind === 'splist') { if (id !== l.id) return true; if (l.state !== 'loading' || document.querySelectorAll('.tracks.sp>li').length < STEP) return false; put('#spmeta', `Loading ${num(l.ids.length)} of ${count(l.total, 'song')}`); return true; }
    for (const el of document.querySelectorAll(`#main .card a.x[href="${X.href(l)}"] small`)) el.textContent = size(l);
    if ($('#sphero')?.dataset.l === l.id) put('#sphero', size(l));
    put('#sptally', tally()); put('#spcount', `All ${num(X.all().length)} songs`);
    if (kind === 'spall') { if (document.querySelectorAll('.tracks.sp>li').length < STEP) { $('#spbody').innerHTML = body(); ui.paint(); } else { const n = shown().length, at = document.querySelectorAll('.tracks.sp>li').length; if ($('#spmore')) put('#spmore', `Showing ${num(at)} of ${num(n)}`); else if (n > at) return false; } }
    return true;
  };
  V.rowsOf = rowsOf; V.tile = tile; V.mark = mark;
})();
