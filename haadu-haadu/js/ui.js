/* Shared pieces: icons, cards, track rows, the player bar, menus, dialogs and messages. */
(() => {
  const { S, save, tracks, Lib, Files, player: P, engine: E } = HAADU;
  const $ = (q, el = document) => el.querySelector(q), $$ = (q, el = document) => [...el.querySelectorAll(q)];
  const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const PATHS = {
    home: '<path d="M3 11l9-8 9 8v9a1 1 0 0 1-1 1h-5v-7H9v7H4a1 1 0 0 1-1-1z"/>', search: '<circle cx="11" cy="11" r="7"/><path d="M16.500 16.500L21 21"/>', library: '<path d="M4 4v16M9 4v16M14 4.500l5.500 15"/>',
    play: '<path class="f" d="M7 4.200v15.600a.8.8 0 0 0 1.200.7l12.600-7.800a.8.8 0 0 0 0-1.400L8.200 3.500A.8.8 0 0 0 7 4.200z"/>', pause: '<path class="f" d="M6 4h4v16H6zM14 4h4v16h-4z"/>', wait: '<path d="M12 3a9 9 0 1 0 9 9"/>',
    next: '<path class="f" d="M5 4.500v15l11-7.500z"/><path d="M19 5v14"/>', prev: '<path class="f" d="M19 4.500v15L8 12z"/><path d="M5 5v14"/>',
    shuffle: '<path d="M3 7h3.500c5 0 6 10 11 10H21M3 17h3.500c1.700 0 2.900-1.200 3.900-2.700M13.600 9.700C14.600 8.200 15.800 7 17.500 7H21M18.500 4.500L21 7l-2.500 2.500M18.500 14.500L21 17l-2.500 2.500"/>',
    repeat: '<path d="M4 12V9a3 3 0 0 1 3-3h12M16.500 3.500L19 6l-2.500 2.500M20 12v3a3 3 0 0 1-3 3H5M7.500 20.500L5 18l2.500-2.500"/>', one: '<path d="M4 12V9a3 3 0 0 1 3-3h12M16.500 3.500L19 6l-2.500 2.500M20 12v3a3 3 0 0 1-3 3H5M7.500 20.500L5 18l2.500-2.500M11 10.500l1.500-1V15"/>',
    heart: '<path class="h" d="M12 20.500C5 15.500 3 12 3 8.700A4.700 4.700 0 0 1 12 7a4.700 4.700 0 0 1 9 1.700c0 3.300-2 6.800-9 11.800z"/>', more: '<path class="f" d="M5 10a2 2 0 1 0 0 4 2 2 0 0 0 0-4zm7 0a2 2 0 1 0 0 4 2 2 0 0 0 0-4zm7 0a2 2 0 1 0 0 4 2 2 0 0 0 0-4z"/>',
    queue: '<path d="M4 6h16M4 12h10M4 18h10"/><path class="f" d="M17 12.500v7l5-3.500z"/>', sound: '<path d="M5 4v6M5 14v6M12 4v9M12 17v3M19 4v3M19 11v9M2.500 12h5M9.500 15h5M16.500 9h5"/>',
    vol: '<path d="M4 9.500v5h3.500L12 18.500v-13L7.500 9.500zM15.500 9a4.500 4.500 0 0 1 0 6M18 6.500a8 8 0 0 1 0 11"/>', mute: '<path d="M4 9.500v5h3.500L12 18.500v-13L7.500 9.500zM16 9.500l5 5M21 9.500l-5 5"/>',
    plus: '<path d="M12 5v14M5 12h14"/>', x: '<path d="M6 6l12 12M18 6L6 18"/>', down: '<path d="M5 9l7 7 7-7"/>', grow: '<path d="M14 4h6v6M10 20H4v-6M20 4l-6.500 6.500M4 20l6.500-6.500"/>', grip: '<path d="M5 9h14M5 15h14"/>', check: '<path d="M4.500 12.500l5 5 10-11"/>',
    save: '<path d="M12 4v11M7 11l5 5 5-5M5 20h14"/>', edit: '<path d="M4 20l1-4.500L16 4.500l3.500 3.500L8.500 19z"/>', trash: '<path d="M4 7h16M9 7V4h6v3M6.500 7l1 13h9l1-13"/>', disc: '<circle cx="12" cy="12" r="9"/><circle cx="12" cy="12" r="2.500"/>', person: '<circle cx="12" cy="8" r="4"/><path d="M4.500 20.500c1-5 14-5 15 0"/>',
    phones: '<path d="M4 14.500V12a8 8 0 0 1 16 0v2.500"/><path class="f" d="M3.500 14h4v6.500h-2a2 2 0 0 1-2-2zM16.500 14h4v4.500a2 2 0 0 1-2 2h-2z"/>', device: '<rect x="7" y="2.500" width="10" height="19" rx="2.500"/><path d="M11 18h2"/>', open: '<path d="M14 4h6v6M20 4l-9 9M18 14v6H4V6h6"/>', sync: '<path d="M20 11a8 8 0 0 0-14.500-4L4 8.500M4 4v4.500h4.500M4 13a8 8 0 0 0 14.500 4l1.500-1.500M20 20v-4.500h-4.500"/>',
    list: '<path d="M4 6h10M4 11h10M4 16h6M17 11v8M13 15h8"/>', after: '<path d="M4 6h16M4 11h9M4 16h9M17 10v9M14 16l3 3 3-3"/>', clock: '<circle cx="12" cy="12" r="9"/><path d="M12 7v5.500l3.500 2"/>', stats: '<path d="M5 20V11M12 20V4M19 20v-6"/>', folder: '<path d="M12 16V5M7.500 9L12 4.500 16.500 9M4 15v5h16v-5"/>',
  };
  const any = (id) => tracks.get(id) || HAADU.spot.songs.get(id);
  const ic = (n) => `<svg class="i" viewBox="0 0 24 24" aria-hidden="true">${PATHS[n]}</svg>`;
  const mmss = (s) => { s = Math.max(0, Math.floor(s || 0)); const h = Math.floor(s / 3600); return (h ? h + ':' + String(Math.floor(s / 60) % 60).padStart(2, '0') : Math.floor(s / 60)) + ':' + String(s % 60).padStart(2, '0'); };
  const span = (s) => { const m = Math.round(s / 60); return m < 60 ? `${Math.max(1, m)} min` : `${Math.floor(m / 60)} hr ${m % 60} min`; };
  const count = (n, w) => `${n} ${w}${n === 1 ? '' : 's'}`;
  const wave = (() => { const c = new Map(); return (p) => { if (!c.has(p)) { const n = p.length, d = [...p].map((ch, i) => { const h = parseInt(ch, 36) / 35 * 34 + 2; return `M${i * 5} ${((36 - h) / 2).toFixed(1)}h3v${h.toFixed(1)}h-3z`; }).join(''); c.set(p, `url("data:image/svg+xml,${encodeURIComponent(`<svg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 ${n * 5 - 2} 36' preserveAspectRatio='none'><path d='${d}'/></svg>`).replace(/'/g, '%27')}")`); } return c.get(p); }; })();

  // ---- pieces ----
  const field = (t) => `--b:${t.bg};--f:${t.ink}`;
  const pile = (ids) => { const arts = [...new Set(ids.map((i) => tracks.get(i)).filter(Boolean).map((t) => t.art))]; return arts.length >= 4 ? `<span class="pile">${arts.slice(0, 4).map((a) => `<img src="${esc(a)}" alt="">`).join('')}</span>` : `<img src="${esc(arts[0] || 'icons/icon.svg')}" alt="">`; };
  const playBtn = (href, name) => `<button class="pb" data-act="play-page" data-href="${esc(href)}" aria-label="Play ${esc(name)}" data-name="${esc(name)}">${ic('play')}</button>`;
  const card = (href, art, title, sub, cls = '') => `<li class="card"><span class="art"><a href="${esc(href)}" tabindex="-1" aria-hidden="true">${art.replace('<img ', `<img class="${cls}" `)}</a>${playBtn(href, title)}</span><a class="x" href="${esc(href)}"><b>${esc(title)}</b><small>${esc(sub)}</small></a></li>`;
  const mixCard = (m, href) => `<li class="mix" style="${field(m)}"><img src="art/${m.of}.svg" alt=""><a href="${href}"><b>${esc(m.title)}</b></a>${playBtn(href, m.title)}</li>`;
  const row = (id, i, o = {}) => {
    const t = tracks.get(id); if (!t) return '';
    return `<li data-id="${esc(id)}" data-i="${i}"><button class="num" data-act="row" aria-label="Play ${esc(t.title)}"><i>${o.no ? t.no : i + 1}</i>${ic('play')}</button><img src="${esc(t.art)}" alt="" loading="lazy">
<div class="ti"><b>${esc(t.title)}</b><span><a href="#artist-${esc(t.artistId)}">${esc(t.artist)}</a></span></div>
${t.releaseId ? `<a class="rel" href="#release-${t.releaseId}">${esc(t.release)}</a>` : `<span class="rel">${esc(t.release)}</span>`}
<button class="ib like ${Lib.liked(id) ? 'on' : ''}" data-act="like" aria-label="Like ${esc(t.title)}" aria-pressed="${Lib.liked(id)}">${ic('heart')}</button><span class="dur">${mmss(t.dur)}</span>
<button class="ib" data-act="more" aria-label="More for ${esc(t.title)}" aria-haspopup="menu">${ic('more')}</button>${o.sort ? `<button class="hand" data-act="hand" aria-label="Move ${esc(t.title)}. Use the up and down arrow keys.">${ic('grip')}</button>` : ''}</li>`;
  };
  const list = (ids, o = {}) => `<ol class="tracks${o.sort ? ' grip' : ''}" data-key="${o.key || 'page'}">${ids.map((id, i) => row(id, i, o)).join('')}</ol>`;
  const sleeve = (t, live) => `<div class="sleeve"><canvas class="disc" data-bg="${t.bg}" data-ink="${t.ink}" data-hi="${t.hi}" data-live="${live || ''}"></canvas><img src="${esc(t.art)}" alt=""></div>`;

  // ---- the record: every groove follows one band of the sound ----
  const level = new Float32Array(16), soft = new Float32Array(16); let angle = .6, spin = 0, last = 0;
  function disc(c, live) {
    const w = c.clientWidth; if (!w) return;
    const px = Math.round(w * Math.min(2, devicePixelRatio || 1)); if (c.width !== px) c.width = c.height = px;
    const g = c.getContext('2d'), R = px / 2, a = live ? angle : .6; g.clearRect(0, 0, px, px); g.save(); g.translate(R, R);
    g.fillStyle = '#120e0d'; g.beginPath(); g.arc(0, 0, R, 0, 7); g.fill();
    g.fillStyle = '#ffffff10'; for (const s of [.5, .5 + Math.PI]) { g.beginPath(); g.moveTo(0, 0); g.arc(0, 0, R * .985, s, s + .62); g.fill(); }
    g.lineWidth = Math.max(1, R * .0085);
    for (let i = 0; i < 16; i++) {
      const r = R * (.94 - i * .0365), v = live ? soft[15 - i] : 0, k = 5 + (i % 4) * 2, amp = R * .03 * v;
      g.strokeStyle = i % 3 === 1 ? c.dataset.hi : '#fff'; g.globalAlpha = i % 3 === 1 ? .5 + v * .5 : .2 + v * .5; g.beginPath();
      for (let n = 0; n <= 96; n++) { const th = n / 96 * 6.28319, d = r + amp * Math.sin(k * th + i * 1.9 + a * 2); const x = d * Math.cos(th + a), y = d * Math.sin(th + a); n ? g.lineTo(x, y) : g.moveTo(x, y); }
      g.closePath(); g.stroke();
    }
    g.globalAlpha = 1; g.fillStyle = c.dataset.hi; g.beginPath(); g.arc(0, 0, R * .33, 0, 7); g.fill();
    g.rotate(a); g.fillStyle = c.dataset.bg; g.beginPath(); g.arc(0, 0, R * .33, -.5, .5); g.lineTo(0, 0); g.fill(); g.beginPath(); g.arc(0, 0, R * .33, 2.64, 3.64); g.lineTo(0, 0); g.fill();
    g.fillStyle = '#120e0d'; g.beginPath(); g.arc(0, 0, R * .035, 0, 7); g.fill(); g.restore();
  }
  const still = matchMedia('(prefers-reduced-motion: reduce)');
  const isLive = (c) => { const t = P.cur(); return !!t && (c.dataset.live === 'now' || c.dataset.live === t.releaseId); };
  const discs = () => $$('canvas.disc').forEach((c) => disc(c, isLive(c)));
  let looping = false;
  function loop(ts) {
    const dt = Math.min(.05, (ts - last) / 1000 || 0); last = ts;
    const st = P.status(); spin += ((st.on && !st.busy ? 1 : 0) - spin) * Math.min(1, dt * 3); angle += dt * spin * 3.49 * (P.cur()?.remote ? 1 : S.speed); // 33 rpm
    E.levels(level); for (let i = 0; i < 16; i++) soft[i] += (level[i] - soft[i]) * (level[i] > soft[i] ? .5 : .14);
    for (const c of $$('canvas.disc')) if (isLive(c) && !(c.closest('main') && !$('#stage').hidden)) disc(c, true);
    if (spin > .004 || st.on) requestAnimationFrame(loop); else looping = false;
  }
  const animate = () => { if (!looping && !still.matches) { looping = true; last = performance.now(); requestAnimationFrame(loop); } };

  // ---- player bar and full-screen player ----
  const waveBox = (id, t) => `<div class="wave${t.peaks ? '' : ' flat'}" style='${t.peaks ? `--w:${wave(t.peaks)}` : ''}'><i></i><i></i><input type="range" class="seek" id="${id}" min="0" max="${Math.max(1, t.dur).toFixed(1)}" step="1" aria-label="Position in ${esc(t.title)}"></div>`;
  const keys = (big) => `<button class="ib opt sh" data-act="shuffle" aria-label="Shuffle">${ic('shuffle')}</button><button class="ib pv" data-act="prev" aria-label="Previous">${ic('prev')}</button><button class="play" data-act="toggle" aria-label="Play">${ic('play')}</button><button class="ib" data-act="next" aria-label="Next">${ic('next')}</button><button class="ib opt rp" data-act="repeat" aria-label="Repeat">${ic('repeat')}</button>`;
  let drawn = null;
  function shell() {
    $('#bar').innerHTML = `<div class="now"></div><div class="mid"><div class="keys">${keys()}</div><div class="line"><span class="t0">0:00</span><span class="wv"></span><span class="t1">0:00</span></div></div>
<div class="side"><button class="ib qu" data-act="queue" aria-label="Queue">${ic('queue')}</button><button class="ib dv" data-act="devices" aria-label="Choose where Spotify plays">${ic('device')}</button><button class="ib so" data-act="sound" aria-label="Sound and sleep timer">${ic('sound')}</button><button class="ib mu" data-act="mute" aria-label="Mute">${ic('vol')}</button><input class="r" id="vol" type="range" min="0" max="100" aria-label="Volume"><button class="ib" data-act="stage" aria-label="Open full-screen player">${ic('grow')}</button></div><div class="thin"><i></i></div>`;
    $('#stage').innerHTML = `<header><button class="ib" data-act="unstage" aria-label="Close full-screen player">${ic('down')}</button><p class="from"></p><button class="ib" data-act="more-now" aria-label="More" aria-haspopup="menu">${ic('more')}</button></header><div class="hold"></div>
<div class="foot"><div class="who"><div><h2></h2><p></p></div><span class="spm"></span><button class="ib like" data-act="like-now" aria-label="Like">${ic('heart')}</button></div><div class="line"><span class="wv" style="grid-column:1/-1"></span><span class="t0">0:00</span><span class="t1">0:00</span></div>
<div class="skeys">${keys(true)}</div><div class="skeys"><button class="ib qu" data-act="queue" aria-label="Queue">${ic('queue')}</button><button class="ib dv" data-act="devices" aria-label="Choose where Spotify plays">${ic('device')}</button><button class="ib so" data-act="sound" aria-label="Sound and sleep timer">${ic('sound')}</button></div></div>`;
  }
  function paintTrack() {
    const t = P.cur(); if (!t) return;
    const r = document.documentElement.style; r.setProperty('--pbg', t.bg); r.setProperty('--pink', t.ink); r.setProperty('--phi', t.hi); document.body.classList.toggle('far', !!t.remote); document.body.classList.toggle('here', !!(t.remote && HAADU.spot.web && HAADU.spot.remote.device?.here));
    const sig = t.id + t.title + t.artist + t.art, web = t.remote && HAADU.spot.web;
    if (drawn !== sig) {
      drawn = sig;
      $('#bar .now').innerHTML = `<button class="open" data-act="stage" aria-label="Open full-screen player"><img src="${esc(t.art)}" alt=""></button><div class="ti"><b>${esc(t.title)}</b><span>${t.remote ? esc(t.artist) : `<a href="#artist-${esc(t.artistId)}">${esc(t.artist)}</a>`}</span></div><button class="ib like" data-act="like-now" aria-label="Like">${ic('heart')}</button>${web ? `<a class="spi" href="${esc(t.url || 'https://open.spotify.com/')}" target="_blank" rel="noopener" aria-label="Open ${esc(t.title)} in Spotify"><img src="art/spotify-icon-white.svg" alt=""></a>` : ''}`; $('#stage .spm').innerHTML = web ? HAADU.views.mark(t.url, t.title, 'white') : '';
      $('#bar .wv').innerHTML = waveBox('seekbar', t); $('#stage .wv').innerHTML = waveBox('seekbig', t);
      $('#stage .hold').innerHTML = sleeve(t, 'now'); $('#stage h2').textContent = t.title; $('#stage h2').classList.toggle('tall', /[\u0900-\u0DFF]/.test(t.title)); $('#stage .who p').textContent = t.artist;
      requestAnimationFrame(discs);
    }
    paint(); paintTime();
  }
  function paint() {
    const t = P.cur(), { on, busy, shuffle, repeat, href, from } = P.status(); if (!t) return;
    $('#stage .from').textContent = from;
    for (const b of $$('.play')) { const n = busy ? 'wait' : on ? 'pause' : 'play'; if (b.dataset.n !== n) { b.dataset.n = n; b.innerHTML = ic(n); b.classList.toggle('wait', busy); b.setAttribute('aria-label', on ? 'Pause' : 'Play'); } }
    for (const li of $$('.tracks li')) { const c = li.dataset.id === t.id; li.classList.toggle('cur', c); const b = $('.num', li), n = c && on ? 'pause' : 'play'; if (b.dataset.n !== n) { b.dataset.n = n; $('svg', b).outerHTML = ic(n); b.setAttribute('aria-label', `${c && on ? 'Pause' : 'Play'} ${any(li.dataset.id)?.title}`); } }
    for (const b of $$('[data-act=play-page]')) { const c = b.dataset.href === href && on, n = c ? 'pause' : 'play'; b.classList.toggle('live', c); if (b.dataset.n !== n) { b.dataset.n = n; const s = $('svg', b); if (s) s.outerHTML = ic(n); if (b.dataset.name) b.setAttribute('aria-label', `${c ? 'Pause' : 'Play'} ${b.dataset.name}`); const l = $('span', b); if (l) l.textContent = c ? 'Pause' : 'Play'; } }
    for (const b of $$('.sh')) { b.classList.toggle('on', shuffle); b.setAttribute('aria-pressed', shuffle); }
    for (const b of $$('.rp')) { b.classList.toggle('on', repeat !== 'off'); b.innerHTML = ic(repeat === 'one' ? 'one' : 'repeat'); b.setAttribute('aria-label', { off: 'Repeat is off', all: 'Repeating everything', one: 'Repeating this song' }[repeat]); }
    for (const b of $$('.so')) b.classList.toggle('on', S.eq.on || P.sleep != null || S.speed !== 1);
    for (const b of $$('.qu')) b.classList.toggle('on', !$('#queue').hidden);
    for (const b of $$('[data-act=like-now]')) { const l = Lib.liked(t.id); b.classList.toggle('on', l); b.setAttribute('aria-pressed', l); }
    animate();
  }
  function paintTime() {
    const p = P.pos(), d = P.dur(), pc = d ? `${Math.min(100, p / d * 100).toFixed(2)}%` : '0%';
    for (const el of $$('.wave,.thin')) el.style.setProperty('--p', pc);
    for (const el of $$('.t0')) el.textContent = mmss(p); for (const el of $$('.t1')) el.textContent = mmss(d);
    for (const el of $$('.seek')) if (!el.dataset.held) { el.max = Math.max(1, d).toFixed(1); el.value = p; el.setAttribute('aria-valuetext', `${mmss(p)} of ${mmss(d)}`); }
  }
  function paintVolume() { const v = S.muted ? 0 : Math.round(S.vol * 100), el = $('#vol'); el.value = v; el.style.setProperty('--v', v + '%'); const b = $('.mu'); b.innerHTML = ic(v ? 'vol' : 'mute'); b.setAttribute('aria-label', v ? 'Mute' : 'Unmute'); }
  function paintQueue() {
    const q = $('#queue'); if (q.hidden) return; if (P.cur()?.remote) return farQueue(q);
    const { up, rest, auto } = P.upcoming(), t = P.cur(), cap = 60, y = q.scrollTop;
    const li = (id, k) => { const x = tracks.get(id); return x ? `<li data-id="${esc(id)}" data-i="${k}"><img src="${esc(x.art)}" alt=""><div class="ti"><button data-act="jump"><b>${esc(x.title)}</b><span>${esc(x.artist)}</span></button></div><button class="ib" data-act="unqueue" aria-label="Remove ${esc(x.title)} from the queue">${ic('x')}</button><button class="hand" data-act="hand" aria-label="Move ${esc(x.title)}. Use the up and down arrow keys.">${ic('grip')}</button></li>` : ''; };
    const cut = auto == null ? rest.length : Math.min(auto, rest.length), shown = rest.slice(0, cap);
    q.innerHTML = `<header><h2>Queue</h2><button class="ib" data-act="queue" aria-label="Close queue">${ic('x')}</button></header>
${t ? `<div class="on1"><img src="${esc(t.art)}" alt=""><div class="ti"><b>${esc(t.title)}</b><span>${esc(t.artist)}</span></div></div>` : ''}
${up.length ? `<h3>Next in queue <button data-act="clear-queue">Clear</button></h3><ol data-key="up">${up.map(li).join('')}</ol>` : ''}
${rest.length ? `<h3>${cut ? `Next from ${esc(S.now.src ? S.now.src.name : 'this list')}` : 'Similar songs'}</h3><ol data-key="rest">${shown.map((id, k) => (k === cut && cut ? '</ol><h3>Then similar songs</h3><ol data-key="rest">' : '') + li(id, k)).join('')}</ol>${rest.length > cap ? `<p class="dim">and ${rest.length - cap} more</p>` : ''}`
    : `<p class="empty">${S.repeat === 'all' ? 'The list starts again after this song.' : S.autoplay ? 'Similar songs will follow this one.' : 'Nothing after this song. Add songs from any “More” menu.'}</p>`}`;
    q.scrollTop = y;
  }
  /* Spotify keeps its own queue, so it is read each time the song changes. */
  let asked = 0;
  async function farQueue(q) {
    const t = P.cur(), n = ++asked, head = `<header><h2>Queue</h2><button class="ib" data-act="queue" aria-label="Close queue">${ic('x')}</button></header><div class="on1"><img src="${esc(t.art)}" alt=""><div class="ti"><b>${esc(t.title)}</b><span>${esc(t.artist)}</span></div></div>`;
    const fill = (html) => { const y = q.scrollTop; q.innerHTML = head + html; q.scrollTop = y; };
    if (q.dataset.far !== t.id) fill('<p class="empty">Reading your Spotify queue…</p>'); q.dataset.far = t.id;
    let up; try { up = await HAADU.spot.queue(); } catch { up = null; } if (n !== asked || q.hidden || !P.cur()?.remote) return;
    fill(!up ? '<p class="empty">Couldn’t read your Spotify queue. <button class="txt" data-act="sp-queue">Try again</button></p>' : !up.length ? '<p class="empty">Nothing after this song on Spotify.</p>'
      : `<h3>Next on Spotify</h3><ol data-key="far">${up.map(({ uid, song: x }) => `<li data-id="${esc(x.id)}" data-uid="${esc(uid)}">${HAADU.views.tile(x)}<div class="ti"><button data-act="jump"><b>${esc(x.title)}</b><span>${esc(x.artist)}</span></button></div></li>`).join('')}</ol>`);
  }
  const paintRail = () => {
    const h = location.hash || '#home', at = (x) => (h === x ? ' aria-current="page"' : '');
    const X = HAADU.spot, nav = [['#home', 'home', 'Home'], ['#search', 'search', 'Search'], ['#library', 'library', 'Library'], ...(X.state === 'off' || (X.state === 'setup' && !HAADU.android) ? [] : [['#spotify', 'phones', 'Spotify']])];
    $('#places').innerHTML = [...nav, ['#files', 'folder', 'Your files'], ['#listening', 'stats', 'Your listening']].map(([a, i, t]) => `<a href="${a}"${at(a)}>${ic(i)}${t}</a>`).join('');
    const tab = /^#sp/.test(h) ? '#spotify' : h === '#search' || h.startsWith('#mood') ? '#search' : h === '#home' || h.startsWith('#mix') ? '#home' : /^#(library|liked|files|listening|playlist)/.test(h) ? '#library' : '';
    $('#tabs').innerHTML = nav.map(([a, i, t]) => `<a href="${a}"${a === tab ? ' aria-current="page"' : ''}>${ic(i)}${t}</a>`).join('');
    $('#raillist').innerHTML = `<a href="#liked"${at('#liked')}><span class="heart">${ic('heart')}</span><span>Liked songs</span></a>` + S.playlists.map((p) => `<a href="#playlist-${p.id}"${at('#playlist-' + p.id)}><img src="${esc((tracks.get(p.ids[0]) || {}).art || 'icons/icon.svg')}" alt=""><span>${esc(p.name)}</span></a>`).join('') + (X.lists.length ? `<h3>Spotify</h3><a href="#spall"${at('#spall')}><span class="heart ink">${ic('queue')}</span><span>All songs</span></a>${X.lists.map((l) => `<a href="${X.href(l)}"${at(X.href(l))}>${l.liked ? `<span class="heart">${ic('heart')}</span>` : `<i class="dab" style="background:${l.pal[0]}"></i>`}<span>${esc(l.name)}</span></a>`).join('')}` : '');
  };

  // ---- messages, dialogs, menus ----
  let toastT;
  const toast = (msg, undo) => { const el = $('#toast'); el.innerHTML = `<div><span>${esc(msg)}</span>${undo ? '<button>Undo</button>' : ''}</div>`; if (undo) $('button', el).onclick = () => { el.innerHTML = ''; undo(); }; clearTimeout(toastT); toastT = setTimeout(() => { el.innerHTML = ''; }, undo ? 8000 : 3500); };
  const dlg = $('#dlg');
  const dialog = (title, body) => { dlg.innerHTML = `<header><h2 id="dlgt">${esc(title)}</h2><button class="ib" data-act="close" aria-label="Close">${ic('x')}</button></header>${body}`; if (!dlg.open) dlg.showModal(); return dlg; };
  dlg.addEventListener('click', (e) => { if (e.target === dlg) { const r = dlg.getBoundingClientRect(); if (e.clientX < r.left || e.clientX > r.right || e.clientY < r.top || e.clientY > r.bottom) dlg.close(); } });
  const ask = (title, fields, ok) => new Promise((done) => {
    dialog(title, `<form method="dialog">${fields.map(([id, l, v]) => `<label for="${id}">${l}</label><input type="text" id="${id}" value="${esc(v)}" maxlength="300" autocomplete="off">`).join('')}<div class="acts"><button type="button" class="btn" data-act="close">Cancel</button><button class="btn go">${ok}</button></div></form>`);
    let out = null; const f = $('form', dlg), first = $('input', f); first.focus(); first.select();
    f.onsubmit = (e) => { e.preventDefault(); if (!first.value.trim()) { first.focus(); return; } out = Object.fromEntries(fields.map(([id]) => [id, $('#' + id).value.trim()])); dlg.close(); };
    dlg.addEventListener('close', () => done(out), { once: true });
  });
  const menuEl = $('#menu'); let back = null, pickMenu = null;
  const closeMenu = (focus = true) => { if (menuEl.hidden) return; menuEl.hidden = true; if (focus && back && back.isConnected) back.focus({ preventScroll: true }); };
  const menu = (at, items) => {
    back = at.el || document.activeElement; items = items.filter(Boolean); pickMenu = items;
    menuEl.innerHTML = items.map((m, i) => (m === '-' ? '<hr>' : typeof m[2] === 'string' ? `<a role="menuitem" href="${esc(m[2])}" target="_blank" rel="noopener">${ic(m[0])}<span>${esc(m[1])}</span></a>` : `<button role="menuitem" data-m="${i}">${ic(m[0])}<span>${esc(m[1])}</span></button>`)).join('');
    menuEl.className = innerWidth <= 820 ? 'sheet' : ''; menuEl.hidden = false;
    const r = at.el ? at.el.getBoundingClientRect() : { right: at.x, bottom: at.y, top: at.y }, w = menuEl.offsetWidth, h = menuEl.offsetHeight;
    menuEl.style.left = Math.max(8, Math.min(innerWidth - w - 8, at.el ? r.right - w : at.x)) + 'px';
    menuEl.style.top = Math.max(8, r.bottom + h + 8 > innerHeight ? Math.max(8, r.top - h - 4) : r.bottom + 4) + 'px';
    $('[role=menuitem]', menuEl).focus({ preventScroll: true });
  };
  menuEl.addEventListener('click', (e) => { if (e.target.closest('a')) return setTimeout(closeMenu); const b = e.target.closest('button'); if (!b) return; const f = pickMenu[+b.dataset.m][2]; closeMenu(); f(); });
  menuEl.addEventListener('keydown', (e) => { const b = $$('[role=menuitem]', menuEl), i = b.indexOf(document.activeElement), to = { ArrowDown: i + 1, ArrowUp: i - 1, Home: 0, End: b.length - 1 }[e.key]; if (to !== undefined) { e.preventDefault(); b[(to + b.length) % b.length].focus(); } else if (e.key === 'Escape' || e.key === 'Tab') { e.preventDefault(); e.stopPropagation(); closeMenu(); } });
  addEventListener('pointerdown', (e) => { if (!menuEl.hidden && !menuEl.contains(e.target)) closeMenu(false); }, true);

  Object.assign(HAADU, { ui: { $, $$, any, esc, ic, mmss, span, count, field, pile, playBtn, card, mixCard, row, list, sleeve, discs, shell, paintTrack, paint, paintTime, paintVolume, paintQueue, paintRail, toast, dialog, dlg, ask, menu, closeMenu } });
})();
