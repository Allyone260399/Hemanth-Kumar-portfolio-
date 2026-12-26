/* CutFlow – Edit bay design (index.html, the default), after "CutFlow Final" in the CutFlow Figma file.
   Same data, routes and actions as the other designs. This file supplies the title bar and dock, the pictures
   for the sample film, and reworks each page's markup through CF.decorate, which the router calls after a page is built. */
(function () {
  'use strict';
  const CF = window.CF;
  const S = CF.Store;
  const { $, $$, esc, avatar, rel, fmtDue, fmtDate, fmtDur, thumbSrc } = CF;
  CF.bay = true;

  /* ---------- the design's icons, added to the shared set ---------- */
  const at = (x, y, d) => `<path transform="translate(${x} ${y})" d="${d}"/>`;
  Object.assign(CF.icons, {
    logo: '<img src="img/app-logo.png" alt="">',
    pause: '<path d="M8 5v14M16 5v14"/>', prev: '<path d="M15 6l-6 6 6 6"/>', next: '<path d="M9 6l6 6-6 6"/>', check: '<path d="M20 6L9 17l-5-5"/>', down: '<path d="M6 9l6 6 6-6"/>',
    folder: '<rect x="3" y="4" width="8" height="7" rx="1"/><rect x="13" y="4" width="8" height="7" rx="1"/><rect x="3" y="13" width="8" height="7" rx="1"/><rect x="13" y="13" width="8" height="7" rx="1"/>',
    film: '<rect x="3" y="4" width="18" height="16" rx="2"/><path d="M8 4v16M16 4v16M3 9h5M3 15h5M16 9h5M16 15h5"/>',
    checks: at(4, 5, 'M0 1L1.5 2.5L4 0M0 7L1.5 8.5L4 6M0 13L1.5 14.5L4 12M8 1L16 1M8 7L16 7M8 13L16 13'),
    layers: '<path d="M12 3l9 5-9 5-9-5zM3 13l9 5 9-5"/>',
    seal: '<circle cx="12" cy="10" r="7"/><path d="M9 10l2 2 4-4M8 16l-1 5 5-2 5 2-1-5"/>',
    users: '<circle cx="9" cy="8" r="4"/>' + at(2, 4.5, 'M0 16.5C0 14.64 .73 12.86 2.05 11.55C3.36 10.23 5.14 9.5 7 9.5C8.85 9.5 10.63 10.23 11.94 11.55C13.26 12.86 14 14.64 14 16.5M14 0C15.3 .7 16.06 2.1 16.06 3.5C16.06 4.9 15.3 6.3 14 7M20 16.5C20 13.8 18.4 11.3 16 10.2'),
    user: '<circle cx="12" cy="8" r="4.5"/><path d="M4 21a8 8 0 0 1 16 0"/>',
    bell: at(4, 2, 'M0 15L16 15C14.5 13.5 14 12 14 6C14 2.7 11.3 0 8 0C4.7 0 2 2.7 2 6C2 12 1.5 13.5 0 15Z') + '<path d="M10.3 21a2 2 0 0 0 3.4 0"/>',
    gear: '<path d="M5 4v7M5 15v5M12 4v3M12 11v9M19 4v9M19 17v3"/><circle cx="5" cy="13" r="2"/><circle cx="12" cy="9" r="2"/><circle cx="19" cy="15" r="2"/>',
    upload: '<path d="M12 16V4M7 9l5-5 5 5M4 16v4h16v-4"/>', msg: '<path d="M4 5h16v11H10l-5 4v-4H4z"/>',
    ellipse: '<circle cx="12" cy="12" r="8"/>', full: '<path d="M4 9V4h5M20 9V4h-5M4 15v5h5M20 15v5h-5"/>', clock: '<circle cx="12" cy="12" r="9"/><path d="M12 7v5l3.5 2"/>', flag: '<path d="M5 21V4h13l-3 4 3 4H5"/>',
    lock: '<rect x="4" y="11" width="16" height="10" rx="2"/><path d="M8 11V7a4 4 0 0 1 8 0v4"/>',
  });
  const ic = CF.ic;

  /* ---------- words and dates ---------- */
  const WORDS = ['No', 'One', 'Two', 'Three', 'Four', 'Five', 'Six', 'Seven', 'Eight', 'Nine', 'Ten'];
  const word = (n) => WORDS[n] || String(n);
  const low = (n) => word(n).toLowerCase();
  const pl = (n, w) => `${n} ${w}${n === 1 ? '' : 's'}`;
  const first = (u) => u.name.split(' ')[0];
  const mmss = (s) => `${String(Math.floor(s / 60)).padStart(2, '0')}:${String(Math.floor(s % 60)).padStart(2, '0')}`;
  const isOpen = (c) => c.status === 'open';
  const today = () => { const d = new Date(); d.setHours(0, 0, 0, 0); return d; };
  const dueIn = (p) => (p.due ? Math.round((new Date(p.due + 'T00:00:00') - today()) / CF.DAY) : null);
  const dueText = (p) => { const d = dueIn(p); return d == null ? 'No due date' : d < 0 ? `${pl(-d, 'day')} late` : d === 0 ? 'Due today' : d === 1 ? 'Due tomorrow' : `Due in ${d} days`; };
  const inScene = (c, s, v) => c.frame / v.fps >= s.start && c.frame / v.fps < s.end;
  const sceneOf = (c, v) => v.sections.find((s) => inScene(c, s, v));
  const el = (html) => { const t = document.createElement('template'); t.innerHTML = html.trim(); return t.content.firstElementChild; };
  const TALLY = { approved: 'green', changes: 'red', in_review: 'amber', pending: 'amber', empty: 'grey' };
  const allVersions = () => S.state.projects.flatMap((p) => p.versions);

  /* ---------- the sample film, drawn from the design's pictures ---------- */
  const pics = {};
  const load = (k, src) => new Promise((res) => { const im = new Image(); im.onload = () => { pics[k] = im; res(); }; im.onerror = res; im.src = src; });
  CF.bayReady = Promise.all([load('brand', 'img/bay-brand.jpg'), load('product', 'img/bay-product.jpg')]);
  const clamp = (x, a, b) => Math.max(a, Math.min(b, x));
  const ease = (x) => { x = clamp(x, 0, 1); return x * x * (3 - 2 * x); };
  // Shots as [x, y, width] of the picture (0..1), from the start of the shot to its end.
  const SHOTS = [[0, 8, [0, 0, 1], [0.05, 0.03, 0.92]], [8, 22, [0.2, 0.3, 0.52], [0.24, 0.32, 0.44]], [22, 1e9, [0.5, 0.02, 0.5], [0.44, 0, 0.56]]];
  function shoot(g, im, k, a, b) {
    const W = 1280, H = 720, m = (i) => a[i] + (b[i] - a[i]) * k;
    const w = m(2) * im.width, h = Math.min(im.height, w * H / W);
    g.drawImage(im, m(0) * im.width, Math.min(im.height - h, m(1) * im.height), w, h, 0, 0, W, H);
  }
  function text(g, s, x, y, size, { font = 'Barlow Condensed', weight = 600, color = '#EEF1F4', align = 'center' } = {}) {
    g.font = `${weight} ${size}px "${font}", "Arial Narrow", sans-serif`; g.textAlign = align; g.fillStyle = color; g.fillText(s, x, y); g.textAlign = 'left';
  }
  function film(p) {
    const g = p.ctx, t = p.frame / p.fps, cut = p.variant;
    const fade = (a, b) => Math.min(clamp((t - a) / 0.5, 0, 1), clamp((b - t) / 0.5, 0, 1));
    g.globalAlpha = 1;
    if (cut === 4) {
      shoot(g, pics.product, t / p.duration, [0, 0.05, 1], [0.12, 0.04, 0.8]);
      g.globalAlpha = clamp(t - 4, 0, 1); text(g, 'LUMEN', 300, 470, 120, { align: 'center' });
      g.globalAlpha = clamp(t - 6, 0, 1); text(g, 'Sound, refined.', 300, 520, 32, { font: 'Barlow' });
      g.globalAlpha = 1; return;
    }
    const [from, to, a, b] = SHOTS.find((s) => t < s[1]);
    shoot(g, pics.brand, clamp((t - from) / (Math.min(to, p.duration) - from), 0, 1), a, b);
    // The grade moves from cut to cut: V1 flat, V2 cool, V3 warm.
    if (cut < 3) {
      g.globalCompositeOperation = 'saturation'; g.globalAlpha = cut === 1 ? 0.95 : 0.6; g.fillStyle = '#808080'; g.fillRect(0, 0, 1280, 720);
      if (cut === 2) { g.globalCompositeOperation = 'soft-light'; g.globalAlpha = 0.45; g.fillStyle = '#5E86B8'; g.fillRect(0, 0, 1280, 720); }
      g.globalCompositeOperation = 'source-over'; g.globalAlpha = 1;
    }
    const lower = cut === 3 ? 470 : cut === 2 ? 690 : 0;
    if (t < 8) {
      const k = ease(t / (cut === 1 ? 0.6 : 1.4)), sweep = ease((t - (cut === 1 ? 3 : cut === 2 ? 4.2 : 4.9)) / 1.2);
      g.globalAlpha = k * fade(-1, 8);
      g.shadowColor = cut === 3 ? 'rgba(90,162,255,.9)' : 'rgba(0,0,0,.5)'; g.shadowBlur = 26;
      text(g, 'NORTHSTAR', 960, 270, 76); g.shadowBlur = 0;
      text(g, 'BRAND FILM 2026', 960, 312, 30);
      if (sweep > 0) { const x = 1150 - 380 * sweep; g.strokeStyle = '#EEF1F4'; g.lineWidth = 5; g.lineCap = 'round'; g.beginPath(); g.moveTo(1150, 350); g.lineTo(x, 350); g.moveTo(x + 18, 336); g.lineTo(x, 350); g.lineTo(x + 18, 364); g.stroke(); }
    } else if (t < 22) {
      const lines = ['We started with one camera and a lot of patience.', 'Every frame had to earn its place.', 'Northstar is about stories people remember.'];
      const line = lines[Math.min(2, Math.floor((t - 8) / 4.7))];
      g.font = '500 28px Barlow, sans-serif'; const w = g.measureText(line).width;
      g.fillStyle = 'rgba(8,9,11,.6)'; g.fillRect(640 - w / 2 - 16, 632, w + 32, 46); text(g, line, 640, 665, 28, { font: 'Barlow', weight: 500 });
      if (lower && t > 9 && t < 16) {
        g.globalAlpha = ease((t - 9) / 0.5) * ease((16 - t) / 0.5);
        g.fillStyle = 'rgba(8,9,11,.85)'; g.fillRect(64, 512, lower, 96); g.fillStyle = '#FFB454'; g.fillRect(64, 512, 8, 96);
        text(g, 'Ananya Rao', 92, 556, 40, { align: 'left' }); text(g, `${cut === 3 ? 'Founder & CD' : 'Founder'}, Northstar Studio`, 92, 590, 23, { font: 'Barlow', weight: 500, color: '#A3ACB6', align: 'left' });
      }
    } else {
      g.globalAlpha = fade(22, p.duration + 1);
      text(g, 'NORTHSTAR', 640, 380, 130);
      if (cut === 3) { g.globalAlpha *= clamp((t - 23.5) / 0.8, 0, 1); text(g, 'Stories people remember.', 640, 440, 36, { font: 'Barlow', weight: 500 }); }
    }
    g.globalAlpha = 1;
  }
  const makePlayer = CF.createPlayer;
  CF.createPlayer = (v) => {
    const p = makePlayer(v);
    if (v.source.type === 'demo' && pics.brand && pics.product) { p.draw = () => film(p); p.draw(); }
    return p;
  };

  /* ---------- frames and sound from the cut ---------- */
  // <img data-still> is filled with a real frame. Until it is ready the version's thumbnail shows.
  const cache = new Map();
  const still = (v, sec, w = 240, cls = '') => {
    if (!v) return `<span class="still ph ${cls}">${ic('film')}</span>`;
    const f = clamp(Math.round(sec * v.fps), 0, Math.max(0, Math.round(v.duration * v.fps) - 1));
    const src = cache.get(`${v.id}|${f}|${w}`) || thumbSrc(v);
    return `<img class="still ${cls}" alt="" data-still="${v.id}" data-f="${f}" data-w="${w}" ${src ? `src="${src}"` : ''}>`;
  };
  let run = 0;
  async function fillStills() {
    const id = ++run, byV = {};
    $$('img[data-still]').forEach((im) => { const s = cache.get(`${im.dataset.still}|${im.dataset.f}|${im.dataset.w}`); if (s) { if (im.src !== s) im.src = s; } else (byV[im.dataset.still] = byV[im.dataset.still] || []).push(im); });
    for (const vid of Object.keys(byV)) {
      const v = allVersions().find((x) => x.id === vid); if (!v) continue;
      const player = CF.createPlayer(v);
      try {
        await player.ready;
        for (const im of byV[vid]) {
          if (id !== run) return;
          const k = `${vid}|${im.dataset.f}|${im.dataset.w}`;
          if (!cache.has(k)) {
            if (player.video) {
              const ok = await new Promise((res) => {
                const t = setTimeout(() => res(false), 4000);
                player.video.addEventListener('seeked', () => { clearTimeout(t); res(true); }, { once: true });
                player.seekFrame(+im.dataset.f);
              });
              if (!ok || player.video.readyState < 2) continue;
            } else player.seekFrame(+im.dataset.f);
            const c = document.createElement('canvas'), w = +im.dataset.w;
            c.width = w; c.height = Math.round(w / player.aspect);
            c.getContext('2d').drawImage(player.video || player.canvas, 0, 0, c.width, c.height);
            if (cache.size > 400) cache.clear();
            cache.set(k, c.toDataURL('image/jpeg', 0.82));
          }
          im.src = cache.get(k);
        }
      } catch (e) { /* the file is not in this browser: keep the thumbnail */ } finally { player.destroy(); }
    }
  }
  const coverAt = (v) => (v.source.type === 'demo' ? (v.source.variant === 4 ? 7 : 3) : Math.min(1, v.duration / 3));

  // The sound track shows the file's real loudness. Very large files are skipped: decoding needs the whole file in memory.
  const sound = new Map();
  const N = 240, MAX_SOUND = 150e6;
  async function peaks(v) {
    if (v.source.type !== 'file') return 'The sample film has no sound';
    if (v.source.size > MAX_SOUND) return 'File too large to draw its sound';
    const AC = window.AudioContext || window.webkitAudioContext;
    const blob = await CF.idb.get(v.source.blobId);
    if (!blob || !AC) return 'Sound not available here';
    const ac = new AC();
    try {
      const buf = await ac.decodeAudioData(await blob.arrayBuffer());
      const d = buf.getChannelData(0), n = Math.max(1, Math.floor(d.length / N)), hop = Math.max(1, n >> 9);
      const out = Array.from({ length: N }, (_, i) => { let m = 0; for (let j = i * n; j < (i + 1) * n && j < d.length; j += hop) m = Math.max(m, Math.abs(d[j])); return m; });
      const top = Math.max(...out);
      return top < 0.001 ? 'This cut is silent' : out.map((x) => x / top);
    } catch (e) { return 'No sound track found'; } finally { ac.close(); }
  }
  async function fillSound() {
    for (const w of $$('[data-wave]')) {
      const v = allVersions().find((x) => x.id === w.dataset.wave); if (!v) continue;
      if (!sound.has(v.id)) sound.set(v.id, peaks(v).catch(() => 'Sound not available here'));
      const s = await sound.get(v.id);
      w.innerHTML = typeof s === 'string' ? `<span>${s}</span>` : `<svg viewBox="0 0 ${N} 20" preserveAspectRatio="none" aria-hidden="true"><path d="${s.map((x, i) => `M${i + 0.5} ${(10 - Math.max(0.4, x * 9)).toFixed(1)}V${(10 + Math.max(0.4, x * 9)).toFixed(1)}`).join('')}"/></svg>`;
      w.classList.toggle('quiet', typeof s === 'string');
    }
  }

  /* ---------- shared parts ---------- */
  const cap = (parts) => `<div class="m-cap">${parts}</div>`;
  const monitor = (inner, caption, tone = 'grey', cls = '') => `<div class="monitor ${tone} ${cls}"><div class="glass">${inner}</div>${cap(caption)}</div>`;
  const lamp = (t) => `<i class="lamp ${t}"></i>`;
  const panel = (title, meta, body, cls = '') => `<section class="panel ${cls}"><header><h2>${title}</h2>${meta ? `<span class="meta">${meta}</span>` : ''}</header>${body}</section>`;
  const screws = '<i class="screw"></i><i class="screw"></i><i class="screw"></i><i class="screw"></i>';
  const link = (p, v, c) => `#/p/${p.id}/review/${v.id}${c ? '?c=' + c.id : ''}`;

  function ruler(dur) {
    const st = [1, 2, 5, 10, 15, 30, 60, 120, 300, 600, 1200, 1800, 3600].find((s) => dur / s <= 7) || 7200;
    let marks = '';
    for (let s = 0; s < dur * 0.97; s += st) marks += `<b style="left:${(s / dur) * 100}%">${mmss(s)}</b>`;
    return `<div class="tl-ruler" style="--st:${(st / 5 / dur) * 100}%;--big:${(st / dur) * 100}%" aria-hidden="true">${marks}</div>`;
  }
  const clips = (v, n) => { const ss = v.sections.length ? v.sections : [{ name: 'Whole cut', start: 0, end: v.duration }];
    return ss.map((s) => { const w = (Math.min(s.end, v.duration) - s.start) / v.duration, k = Math.max(1, Math.round(w * n)); return `<div class="clip ${s.status || ''}" style="left:${(s.start / v.duration) * 100}%;width:${w * 100}%"><b>${esc(s.name)}</b><span>${Array.from({ length: k }, (_, i) => still(v, s.start + ((i + 0.5) / k) * (s.end - s.start), 160)).join('')}</span></div>`; }).join(''); };
  function timeline(p, v, notes = [], { audio = true, n = 12, on } = {}) {
    return `<div class="tl"><div class="tl-lab" aria-hidden="true"><span>V${v.n}</span>${audio ? '<span>A1</span>' : ''}</div><div class="tl-body">${ruler(v.duration)}
      <div class="tl-flags">${notes.map((c) => `<a class="mk ${c.priority} ${c.status} ${on === c.id ? 'sel' : ''}" href="${link(p, v, c)}" style="left:${(c.frame / v.fps / v.duration) * 100}%" data-note="${c.id}" aria-label="${esc(`${CF.tc(c.frame, v.fps)}: ${CF.clip(c.text, 60)}`)}" title="${esc(CF.clip(c.text, 60))}"></a>`).join('')}</div>
      <div class="tl-clips" aria-hidden="true">${clips(v, n)}</div>${audio ? `<div class="tl-wave" data-wave="${v.id}"></div>` : ''}</div></div>`;
  }

  /* The project that needs attention first: not signed off, soonest due. */
  function lead(list) {
    const live = list.filter((p) => S.latest(p) && S.projectStatus(p) !== 'approved');
    return live.sort((a, b) => (a.due || '9999').localeCompare(b.due || '9999'))[0] || list.find((p) => S.latest(p)) || list[0];
  }
  const openOnLatest = (p) => { const v = S.latest(p); return v ? S.comments(p, v.id).filter(isOpen) : []; };
  function state(p) {
    const s = S.projectStatus(p), v = S.latest(p), n = openOnLatest(p).length;
    if (!v) return ['grey', 'NO CUT YET'];
    return [TALLY[s] || 'grey', `V${v.n} <span>${s === 'approved' ? 'SIGNED' : n ? pl(n, 'note').toUpperCase() + ' OPEN' : s === 'changes' ? 'CHANGES ASKED' : 'IN REVIEW'}</span>`];
  }

  /* ---------- shell: title bar on top, dock at the bottom ---------- */
  CF.shell = function (content, { project, active } = {}) {
    const me = S.me();
    const unread = S.unreadCount(me.id), mine = S.projectsFor(me.id);
    if (project) sessionStorage.setItem('cutflow.lastProject', project.id);
    // Outside a project, the dock keeps pointing at the last one opened.
    const p = project || mine.find((x) => x.id === sessionStorage.getItem('cutflow.lastProject')) || lead(mine);
    const open = p ? openOnLatest(p).length : 0, to = p && `#/p/${p.id}`;
    const item = (href, icon, label, k, n) => `<a href="${href}" data-k="${k}" class="${active === k || (k === 'projects' && active === 'overview') ? 'on' : ''}" ${active === k ? 'aria-current="page"' : ''}>${ic(icon)}<span>${label}</span><b class="n" ${n ? '' : 'hidden'}>${n || ''}</b></a>`;
    const tab = (href, label, k) => `<a href="${href}" ${active === k ? 'aria-current="page"' : ''}>${label}</a>`;
    const alerts = item('#/notifications', 'bell', 'Alerts', 'notifications', unread);
    return `<div class="app bay">
      <header class="bar">
        ${project ? `<a class="back only-m" href="${active === 'overview' ? '#/projects' : to}" aria-label="Back">${ic('prev')}</a>` : ''}
        <a class="brand" href="#/projects">${ic('logo')}<span>CutFlow</span></a>
        <div class="bar-t">${project ? `<a href="${to}">${esc(project.name)}</a><small>${esc([project.client, project.due && 'due ' + fmtDue(project.due)].filter(Boolean).join(', '))}</small>` : `<b>${esc(first(me))}’s studio</b><small>${new Date().toLocaleDateString(undefined, { weekday: 'long', day: 'numeric', month: 'long' })}</small>`}</div>
        <div class="bar-act"></div>
        <button class="av-btn" data-act="userMenu" type="button" aria-haspopup="menu" aria-label="Account menu">${avatar(me)}</button>
      </header>
      ${project ? `<nav class="p-strip" aria-label="${esc(project.name)}">${tab(to, 'Overview', 'overview')}${tab(to + '/review', 'Review', 'review')}${tab(to + '/checklist', 'Fixes', 'checklist')}${tab(to + '/versions', 'Versions', 'versions')}${tab(to + '/approvals', 'Sign-off', 'approvals')}${tab(to + '/team', 'Team', 'team')}</nav>` : ''}
      <main id="view" class="view" tabindex="-1">${content}</main>
      <nav class="dock wide" aria-label="Main">${item('#/projects', 'folder', 'Projects', 'projects')}${p ? item(to + '/review', 'film', 'Review', 'review') + item(to + '/checklist', 'checks', 'Fixes', 'checklist', open) + item(to + '/versions', 'layers', 'Versions', 'versions') + item(to + '/approvals', 'seal', 'Sign-off', 'approvals') + item(to + '/team', 'users', 'Team', 'team') : ''}${alerts}${item('#/settings', 'gear', 'Settings', 'settings')}</nav>
      <nav class="dock small" aria-label="Main">${item('#/projects', 'folder', 'Projects', 'projects')}${p ? item(to + '/checklist', 'checks', 'Fixes', 'checklist', open) : item('#/tasks', 'checks', 'Fixes', 'tasks')}${alerts}${item('#/settings', 'user', 'Me', 'settings')}</nav>
    </div>`;
  };

  const head = (root, h, sub) => { const x = root.querySelector('.page-head'); const h1 = x.querySelector('h1'); h1.innerHTML = h; const p = x.querySelector('p'); if (p) { if (sub === '') p.remove(); else if (sub) p.innerHTML = sub; } return x; };

  /* ---------- projects ---------- */
  let clock = null;
  function tick() {
    const c = $('.led'); if (!c) { clearInterval(clock); clock = null; return; }
    const d = new Date(); c.querySelector('b').textContent = d.toLocaleTimeString(undefined, { hour: '2-digit', minute: '2-digit', hour12: false });
    c.querySelectorAll('circle').forEach((x, i) => x.classList.toggle('on', i <= d.getSeconds()));
  }
  function projects(root, ctx) {
    const me = ctx.me, all = S.projectsFor(me.id), view = root.querySelector('#view');
    const bar = root.querySelector('.bar-act');
    bar.innerHTML = `<button class="btn primary" data-act="newProject" type="button">${ic('plus')} New project</button>`;
    if (!all.length) {
      view.innerHTML = `<div class="empty-wall">${monitor('<div class="bars"></div><b class="nosig">NO SIGNAL</b>', 'WAITING FOR A CUT')}
        <h1>The wall is waiting for a film.</h1><p>Start a project, load your cut, and send your client one link. Every note lands on the exact frame.</p>
        <div class="row center"><button class="btn primary big" data-act="newProject" type="button">Start a film</button><button class="btn big" data-act="loadSample" type="button">Open the sample</button></div>
        <ol class="three">${[['Load your cut', 'Every version stays in one place.'], ['Send one link', 'Clients open it with just a name.'], ['Collect sign-off', 'Scene by scene, name and time on record.']].map(([a, b], i) => `<li><i>${i + 1}</i><b>${a}</b><small>${b}</small></li>`).join('')}</ol></div>`;
      return;
    }
    const filter = ctx.query.get('f') || 'all', q = (ctx.query.get('q') || '').toLowerCase();
    const list = all.filter((p) => (filter === 'all' || S.projectStatus(p) === filter) && (!q || (p.name + ' ' + p.client).toLowerCase().includes(q)));
    const onMe = all.filter((p) => p.comments.some((c) => isOpen(c) && c.assigneeId === me.id)).length;
    const inRev = all.filter((p) => S.projectStatus(p) === 'in_review').length, n = onMe || inRev;
    const f = lead(list), v = f && S.latest(f), rest = list.filter((p) => p !== f);
    const more = (p) => `<button class="icon-btn m-more" data-act="projMenu" data-id="${p.id}" type="button" aria-label="More actions for ${esc(p.name)}">${ic('dots')}</button>`;
    const tile = (p, big) => { const x = S.latest(p), [tone, text] = state(p); return `<article class="film ${big ? 'big' : ''}">${monitor(`<a href="#/p/${p.id}" aria-label="${esc(p.name)}">${x ? still(x, coverAt(x), big ? 1200 : 360) : `<span class="still ph">${ic('film')}</span>`}</a>`, `${lamp(tone)}${text}`, tone)}${more(p)}
      <div class="film-t"><a href="#/p/${p.id}">${esc(p.name)}</a><small>${esc(p.client || 'No client')}${p.due ? `, ${S.projectStatus(p) === 'approved' ? 'was due' : 'due'} ${fmtDue(p.due)}` : ''}</small></div></article>`; };
    const acts = all.flatMap((p) => p.activity.map((a) => ({ a, p }))).sort((x, y) => y.a.at - x.a.at).slice(0, 4);
    const tone = (t) => (/approved/.test(t) ? 'green' : /changes/.test(t) ? 'red' : /upload|created/.test(t) ? 'blue' : 'amber');
    const chip = (k, l, c) => `<a class="chip ${filter === k ? 'on' : ''}" href="#/projects?f=${k}">${l} <b>${c}</b></a>`, cnt = (k) => all.filter((p) => S.projectStatus(p) === k).length;
    view.innerHTML = `<div class="page-head"><h1>${word(all.length)} film${all.length === 1 ? '' : 's'} on the wall. ${n ? `${word(n)} ${n === 1 ? 'is' : 'are'} ${onMe ? 'waiting on you' : 'in review'}.` : 'Nothing is waiting.'}</h1>
        <div class="search">${ic('search')}<input id="gsearch" type="search" placeholder="Find a film or a note" aria-label="Search projects and comments" autocomplete="off"><div class="search-res" id="gsearch-res" hidden></div></div></div>
      ${all.length > 1 ? `<div class="chips">${chip('all', 'All', all.length)}${chip('in_review', 'In review', cnt('in_review'))}${chip('changes', 'Changes asked', cnt('changes'))}${chip('approved', 'Signed', cnt('approved'))}${cnt('empty') ? chip('empty', 'No cut yet', cnt('empty')) : ''}</div>` : ''}
      <div class="wall"><div class="wall-l">${f ? tile(f, true) : '<p class="muted pad">No films match this filter.</p>'}${v ? timeline(f, v, S.comments(f, v.id)) : ''}</div>
        <div class="wall-r"><div class="films">${rest.map((p) => tile(p)).join('')}
          ${f && f.due && S.projectStatus(f) !== 'approved' ? `<div class="led" role="img" aria-label="${esc(f.name)}: ${dueText(f)}"><div><svg viewBox="0 0 100 100" aria-hidden="true">${Array.from({ length: 60 }, (_, i) => { const a = (i / 60) * 2 * Math.PI - Math.PI / 2; return `<circle cx="${(50 + 44 * Math.cos(a)).toFixed(1)}" cy="${(50 + 44 * Math.sin(a)).toFixed(1)}" r="1.5"/>`; }).join('')}</svg><b></b></div><small>${dueText(f).toUpperCase()}</small></div>` : ''}
          <button class="film-new" data-act="newProject" type="button">${ic('plus')}<span>Start a new film</span></button></div>
          ${panel('Latest in the bay', '<a href="#/notifications">All alerts</a>', `<ul class="feed">${acts.map(({ a, p }) => `<li class="${tone(a.text)}">${avatar(a.userId, 'sm')}<div><p><b>${esc(first(S.user(a.userId)))}</b> ${esc(a.text)}</p><small>${esc(p.name)}</small></div><time>${rel(a.at)}</time></li>`).join('')}</ul>`)}</div></div>`;
  }

  /* ---------- overview ---------- */
  const signedBy = (s) => (s.by ? ` by ${esc(first(S.user(s.by)))}` : '');
  const openIn = (s, v, cs) => cs.filter((c) => isOpen(c) && inScene(c, s, v)).length;
  const sceneCard = (s, v, cs) => { const n = openIn(s, v, cs), t = TALLY[s.status];
    return `<b>${esc(s.name)}</b><span class="${t}-t">${lamp(t)}${s.status === 'approved' ? `Signed${signedBy(s)}` : s.status === 'changes' ? 'Changes asked' : n ? `${pl(n, 'note')} open` : 'Waiting for a sign-off'}</span><small>${mmss(s.start)} to ${mmss(s.end)}</small>`; };
  function overview(root, ctx, p) {
    const v = S.latest(p), me = ctx.me; if (!v) return;
    const cs = S.comments(p, v.id), openN = cs.filter(isOpen).length, st = S.projectStatus(p), tone = TALLY[st], canUp = S.can(p, me.id, 'upload');
    const view = root.querySelector('#view'), d = dueIn(p);
    const old = {}; view.querySelectorAll('.card').forEach((c) => { old[c.querySelector('h2').textContent] = c; });
    const activity = old['Recent activity'].querySelector('ul').innerHTML, people = old.Reviewers.querySelector('ul').innerHTML, links = old['Review links'];
    links.querySelector('.card-head').remove();
    root.querySelector('.bar-act').innerHTML = `<button class="btn" data-act="share" type="button">Share review link</button>${canUp ? `<a class="btn primary" href="#/p/${p.id}/upload">Upload V${p.versions.length + 1}</a>` : ''}`;
    const done = p.comments.length - p.comments.filter(isOpen).length;
    view.innerHTML = `<h1 class="sr">${esc(p.name)}</h1>
      <div class="over"><div class="over-m">${monitor(`<a href="${link(p, v)}" aria-label="Open ${esc(v.name)} in review">${still(v, coverAt(v), 1200)}<span class="go">${ic('play')}</span></a>`, `${lamp(tone)}V${v.n} <span>${st === 'approved' ? 'PICTURE LOCKED' : st === 'changes' ? 'CHANGES ASKED' : 'OUT FOR REVIEW'}</span>`, tone)}</div>
        ${d != null && d >= 0 && st !== 'approved' ? `<div class="leader" aria-hidden="true">${still(v, coverAt(v), 1200)}<b>${d}</b><small>${d === 1 ? 'day' : 'days'} to go</small></div>` : ''}
        <div class="over-r">${panel('Scenes', `${v.sections.filter((s) => s.status === 'approved').length} of ${v.sections.length} signed`, `<div class="scenes3">${v.sections.map((s) => `<a class="key-s ${TALLY[s.status]}" href="#/p/${p.id}/approvals/${v.id}">${sceneCard(s, v, cs)}</a>`).join('') || '<p class="muted pad">No scenes yet.</p>'}</div>`, 'full')}
          ${panel('Versions', `<a href="#/p/${p.id}/versions">Compare</a>`, `<ul class="v-list">${p.versions.slice().reverse().slice(0, 4).map((x, i) => `<li class="${i ? '' : 'now'}"><a href="${link(p, x)}"><b>V${x.n}</b><span>${esc(CF.clip(x.notes || 'No notes', 46))}<small>${fmtDate(x.createdAt)}</small></span></a></li>`).join('')}</ul>`)}
          ${panel('Reviewers', `<a href="#/p/${p.id}/team">Manage</a>`, `<ul class="people">${people}</ul>`)}</div></div>
      ${timeline(p, v, cs, { n: 18 })}
      <div class="row acts"><a class="btn primary big" href="${link(p, v)}">Open the review</a><a class="btn big" href="#/p/${p.id}/checklist">Open the fix list${openN ? ` (${openN})` : ''}</a><span class="segs" role="img" aria-label="${done} of ${p.comments.length} notes fixed across all versions">${p.comments.length <= 24 ? p.comments.map((_, i) => `<i class="${i < done ? 'on' : ''}"></i>`).join('') : ''}</span><small class="muted">${done} of ${pl(p.comments.length, 'note')} fixed, all versions</small></div>
      <div class="two">${panel('What happened', '', `<ul class="activity">${activity}</ul>`)}${panel('Review links', '', '<div class="links-x pad"></div>')}</div>`;
    const lx = view.querySelector('.links-x'); while (links.firstChild) lx.append(links.firstChild);
  }

  /* ---------- the fix list ---------- */
  let picked = null;
  function noteSide(p, c, left, up) {
    const next = S.latest(p) && `<div class="acts2">${up ? `<a class="btn primary" href="#/p/${p.id}/upload">Load V${p.versions.length + 1}</a>` : ''}<a class="btn" href="#/p/${p.id}/approvals">Go to sign-off</a></div>`;
    if (!c) return panel('Next step', '', `<div class="pad"><p>Nothing is left open here. The next cut can go up, or this one can go for sign-off.</p>${next}</div>`, 'ready');
    const v = S.version(p, c.versionId), who = S.user(c.authorId), tone = isOpen(c) ? { high: 'red', medium: 'yellow', low: 'blue' }[c.priority] : 'green';
    return monitor(`<a href="${link(p, v, c)}" aria-label="Open this note in review">${still(v, c.frame / v.fps, 720)}</a>`, `${lamp(tone)}${CF.tcSpan(c, v.fps)}`, tone) +
      panel(`${esc(first(who))} says`, `V${v.n}, ${rel(c.createdAt)}`, `<div class="says pad">${avatar(who)}<p>${CF.fmtText(c.text, p)}</p></div><div class="acts2 pad">${isOpen(c) ? `<button class="btn primary" type="button" data-act="fixNote" data-id="${c.id}">Mark as fixed</button>` : ''}<a class="btn" href="${link(p, v, c)}">Open thread</a></div>`);
  }
  function checklist(root, ctx, p, cur) {
    const latest = S.latest(p); if (!latest) return;
    const vf = ctx.query.get('v') || latest.id, one = vf !== 'all' && S.version(p, vf);
    const scope = p.comments.filter((c) => vf === 'all' || c.versionId === vf), done = scope.filter((c) => !isOpen(c)).length, left = scope.length - done;
    const h = head(root, !scope.length ? 'No notes to fix yet.' : left ? `${word(done)} of ${low(scope.length)} fixed. ${word(left)} to go.` : `All ${low(scope.length)} fixed. V${p.versions.length + 1} is next.`, '');
    root.querySelector('.bar-act').append(...h.querySelector('.row').children); h.querySelector('.row').remove();
    root.querySelector('.bar.big + p').remove(); root.querySelector('.bar.big').remove();
    const v0 = one || latest;
    h.after(el(timeline(p, v0, scope.filter((c) => c.versionId === v0.id), { n: 18, on: picked })));
    const list = root.querySelector('.checklist'), grid = list.closest('.grid-2'), side = grid.querySelector(':scope > .stack');
    grid.className = 'fix'; list.closest('.card').className = 'panel paper-edit'; list.parentElement.prepend(el('<header><h2>Paper edit</h2><span class="meta">in film order</span></header>'));
    const items = [...list.querySelectorAll('li:not(.emptyrow)')];
    const ids = items.map((li) => li.querySelector('[data-id]').dataset.id);
    const canFix = (c) => S.can(p, ctx.me.id, 'resolve') || c.assigneeId === ctx.me.id;
    if (!ids.includes(picked)) picked = ids.find((i) => isOpen(S.comment(p, i))) || ids[0] || null;
    items.forEach((li, i) => {
      const c = S.comment(p, ids[i]), v = S.version(p, c.versionId), s = sceneOf(c, v);
      li.classList.add(c.priority); li.dataset.act = 'pickNote'; li.dataset.note = c.id; li.classList.toggle('sel', c.id === picked);
      li.querySelector('.cb').after(el(`<span class="ck-still">${still(v, c.frame / v.fps, 200)}</span>`));
      li.querySelector('.ck-meta').prepend(el(`<span class="muted small">${s ? esc(s.name) : ''}</span>`));
    });
    const byWho = side.querySelector('.people').innerHTML;
    const draw = () => { const c = picked && S.comment(p, picked); let x = noteSide(p, c, left, S.can(p, ctx.me.id, 'upload')); if (c && !canFix(c)) x = x.replace(/<button class="btn primary"[^>]*data-act="fixNote".*?<\/button>/, ''); return x; };
    side.className = 'fix-side'; side.innerHTML = `<div class="picked">${draw()}</div>${panel('Open by reviewer', '', `<ul class="people">${byWho}</ul>`)}`;
    cur.actions = Object.assign({}, cur.actions, {
      pickNote(li, e) { if (e.target.closest('a,label,input')) return; picked = li.dataset.note; $$('.checklist > li, .tl .mk').forEach((x) => x.classList.toggle('sel', x.dataset.note === picked)); $('.picked').innerHTML = draw(); fillStills(); },
      fixNote(b) { S.setCommentStatus(p, S.comment(p, b.dataset.id), 'resolved', ctx.me.id); },
    });
  }

  /* ---------- versions: wipe compare ---------- */
  function versions(root, ctx, p) {
    const vs = p.versions; if (!vs.length) return;
    const me = ctx.me, view = root.querySelector('#view'), up = view.querySelector('.page-head .btn');
    if (up) root.querySelector('.bar-act').append(up);
    const canDel = S.can(p, me.id, 'manage') && vs.length > 1, BAND = ['violet', 'teal', 'amber', 'blue'];
    const tapes = `<div class="tapes">${vs.slice().reverse().map((v) => { const o = S.comments(p, v.id), n = o.filter(isOpen).length, ok = v.status === 'approved';
      return `<article class="tape ${ok ? 'green' : BAND[(v.n - 1) % 4]}"><b class="big-v">V${v.n}</b><div><a href="${link(p, v)}">${esc(v.notes || v.name)}</a><small>${fmtDate(v.createdAt)}, ${fmtDur(v.duration)}, ${v.fps} fps${v.source.type === 'file' ? `, ${esc(v.source.fileName)}` : ''}</small><small>${ok ? 'Signed' : n ? `${pl(n, 'note')} open` : o.length ? `all ${pl(o.length, 'note')} fixed` : 'no notes'}</small></div>${v === S.latest(p) ? '<span class="newest">Newest</span>' : ''}<a class="btn sm" href="${link(p, v)}">Review</a>${canDel ? `<button class="icon-btn" data-act="delVersion" data-id="${v.id}" type="button" aria-label="Delete ${esc(v.name)}">${ic('trash')}</button>` : ''}</article>`; }).join('')}</div>`;
    const cmp = view.querySelector('.compare');
    if (!cmp) { view.innerHTML = `<div class="page-head"><h1>One cut on the shelf.</h1></div>${tapes}`; return; }
    const A = S.version(p, ctx.query.get('a')) || vs[vs.length - 2], B = S.version(p, ctx.query.get('b')) || vs[vs.length - 1];
    const sel = [...view.querySelectorAll('.inline')], tr = view.querySelector('.transport');
    cmp.querySelectorAll('.cmp-label').forEach((l, i) => { l.innerHTML = `V${(i ? B : A).n}`; });
    cmp.append(el('<label class="wipe"><span></span><input type="range" min="0" max="100" step="0.5" value="50" aria-label="Wipe between the two versions"></label>'));
    const fixed = p.comments.filter((c) => c.versionId === A.id && !isOpen(c));
    view.innerHTML = `<div class="page-head"><h1>V${A.n} and V${B.n}, on one screen.</h1><div class="row"><span class="cmp-sel row"></span><div class="chips seg" role="group" aria-label="Compare mode"><button type="button" class="chip" data-act="cmpMode" data-m="wipe">Wipe</button><button type="button" class="chip" data-act="cmpMode" data-m="side">Side by side</button></div></div></div>
      <div class="ver"><div class="ver-l"><div class="monitor grey cmp-mon"><div class="cmp-slot"></div>${cap(`<span>${fmtDate(A.createdAt)}</span><span class="green-t">Both at the same time</span><span class="amber-t">${fmtDate(B.createdAt)}${B === S.latest(p) ? ', newest' : ''}</span>`)}</div><div class="tr-slot"></div>
        ${timeline(p, A, S.comments(p, A.id), { audio: false })}${timeline(p, B, S.comments(p, B.id), { audio: false })}</div>
        ${panel('Old note, new cut', `${fixed.length} fixed after V${A.n}`, `<div class="pairs">${fixed.slice(0, 3).map((c) => `<a href="${link(p, A, c)}"><div class="pair"><figure>${still(A, c.frame / A.fps, 360)}<figcaption class="red-t">V${A.n}</figcaption></figure><figure>${still(B, Math.min(c.frame / A.fps, B.duration), 360)}<figcaption class="green-t">V${B.n}</figcaption></figure></div><p>${esc(CF.clip(c.text, 90))}</p><small><span class="tc">${CF.tcSpan(c, A.fps)}</span> ${esc(first(S.user(c.authorId)))}</small></a>`).join('') || '<p class="muted pad">No fixed notes on the older cut yet.</p>'}</div><p class="pad what"><b>What changed in V${B.n}</b><br>${esc(B.notes || 'No notes for this version.')}</p>`)}</div>
      <h2 class="shelf">The shelf</h2>${tapes}`;
    view.querySelector('.cmp-slot').replaceWith(cmp); view.querySelector('.tr-slot').replaceWith(tr); view.querySelector('.cmp-sel').append(...sel);
  }
  const cmpMode = () => localStorage.getItem('cutflow.cmp') || 'wipe';
  function mountVersions() {
    const cmp = $('.compare'); if (!cmp) return;
    const set = () => { const m = cmpMode(); cmp.classList.toggle('wiping', m === 'wipe'); $$('[data-act=cmpMode]').forEach((b) => { b.classList.toggle('on', b.dataset.m === m); b.setAttribute('aria-pressed', b.dataset.m === m); }); };
    set();
    CF.actions.cmpMode = (b) => { localStorage.setItem('cutflow.cmp', b.dataset.m); set(); };
    const r = cmp.querySelector('.wipe input'), go = () => cmp.style.setProperty('--at', r.value + '%');
    r.addEventListener('input', go); go();
  }

  /* ---------- sign-off ---------- */
  function approvals(root, ctx, p) {
    const v = S.version(p, ctx.params[1]) || S.latest(p); if (!v) return;
    const me = ctx.me, view = root.querySelector('#view'), total = v.sections.length, ok = v.sections.filter((s) => s.status === 'approved').length;
    const can = S.can(p, me.id, 'approve'), manage = S.can(p, me.id, 'upload'), cs = S.comments(p, v.id), openN = cs.filter(isOpen).length;
    const pick = view.querySelector('[data-change=pickV]'), form = view.querySelector('.addsec'), log = view.querySelector('.activity').innerHTML;
    root.querySelector('.bar-act').append(pick);
    const record = panel('The record', '', `<ul class="activity">${log}</ul>`);
    if (v.status === 'approved') {
      const by = v.approvedBy && S.user(v.approvedBy), days = Math.max(1, Math.round((v.approvedAt - v.createdAt) / CF.DAY));
      view.classList.add('wrap-v');
      view.innerHTML = `<div class="wrap-bg" aria-hidden="true">${still(v, Math.min(1.5, v.duration / 3), 1200)}</div><p class="sign green">${lamp('green')}Picture locked</p><h1 class="wrapped">That’s a wrap.</h1><p class="lead">${by ? `${esc(by.name)} signed V${v.n} on ${fmtDate(v.approvedAt)}.` : `V${v.n} is signed.`}${v.approvalNote ? ` “${esc(v.approvalNote)}”` : ''}</p>
        <article class="paper"><div><h2>${esc(p.name)}</h2><p class="v">V${v.n} master</p><p>${esc(p.client || 'No client')}, ${fmtDur(v.duration)}, ${v.width}×${v.height}, ${v.fps} fps</p>
          <dl><div><dt>${p.versions.length === 1 ? 'version' : 'versions'}</dt><dd>${p.versions.length}</dd></div><div><dt>notes fixed</dt><dd>${cs.length - openN}</dd></div><div><dt>${days === 1 ? 'day' : 'days'} in review</dt><dd>${days}</dd></div>${openN ? `<div><dt>left open</dt><dd>${openN}</dd></div>` : ''}</dl></div>
          <ul>${v.sections.map((s) => `<li class="${s.status}"><i>${s.status === 'approved' ? ic('check') : ''}</i><b>${esc(s.name)}</b><span>${s.status === 'approved' && s.by ? `${esc(first(S.user(s.by)))}, ${fmtDate(s.at)}` : 'not signed alone'}</span></li>`).join('')}</ul></article>
        <div class="row center"><button class="btn primary big" data-act="record" type="button">Download the record</button><a class="btn big" href="${link(p, v)}">Watch the final cut</a>${can ? '<button class="btn big ghost" data-act="reopen" type="button">Reopen review</button>' : ''}</div>${record}`;
      return;
    }
    const key = (s) => { const t = TALLY[s.status], n = openIn(s, v, cs), signed = s.status === 'approved';
      const face = `${ic(signed ? 'check' : s.status === 'changes' ? 'flag' : 'clock')}<b>${esc(s.name)}</b><span>${signed ? `Signed${signedBy(s)}` : s.status === 'changes' ? `Changes asked${signedBy(s)}` : n ? `${pl(n, 'note')} open` : 'Waiting for a sign-off'}</span><small>${signed && s.at ? fmtDate(s.at) : `${mmss(s.start)} to ${mmss(s.end)}`}</small>`;
      const b = (st, l) => `<button class="btn sm" data-act="sec" data-s="${s.id}" data-st="${st}" type="button">${l}</button>`;
      return `<div class="desk-k"><a class="k-still" href="${link(p, v)}?t=${s.start}" aria-label="Watch ${esc(s.name)}">${still(v, (s.start + s.end) / 2, 360)}</a>
        ${can && !signed ? `<button class="key ${t}" type="button" data-act="sec" data-s="${s.id}" data-st="approved" aria-label="Sign ${esc(s.name)}">${face}<em>Press to sign</em></button>` : `<div class="key ${t}">${face}</div>`}
        <div class="row k-act">${can ? `${s.status !== 'changes' ? b('changes', 'Ask for changes') : ''}${s.status !== 'pending' ? b('pending', 'Reset') : ''}` : ''}${manage ? `<button class="icon-btn" data-act="delSec" data-s="${s.id}" type="button" aria-label="Remove ${esc(s.name)}">${ic('trash')}</button>` : ''}</div></div>`; };
    const who = p.members.filter((m) => S.can(p, m.userId, 'approve'));
    view.innerHTML = `<div class="page-head"><h1>${!total ? 'No scenes to sign yet.' : ok === total ? 'Every light is green. Lock the picture.' : `${ok ? `${word(ok)} light${ok === 1 ? ' is' : 's are'} green.` : 'No light is green yet.'} ${word(total - ok)} to go.`}</h1></div>
      <div class="so"><div class="so-l"><section class="desk rack">${screws}<div class="keys">${total ? v.sections.map(key).join('') : '<p class="muted">Add a scene below to sign parts of the cut on their own.</p>'}</div>
        <div class="lock"><i class="rot ${ok === total && total ? 'on' : ''}"></i><div><b>Picture lock is off</b><small>${openN ? `${pl(openN, 'note')} still open on V${v.n}. ` : ''}${can ? 'Locking signs the whole version with your name and time.' : 'Someone who can sign off turns it.'}</small></div><strong>${ok} of ${total}</strong>${can ? `<div class="row"><button class="btn" data-act="reqChanges" type="button">Ask for changes</button><button class="btn ${ok === total ? 'go' : 'primary'}" data-act="approveV" type="button">Sign V${v.n}</button></div>` : ''}</div></section></div>
        <div class="so-r">${record}${panel('Who can sign', '', `<ul class="people">${who.map((m) => `<li>${avatar(m.userId)}<div><b>${esc(S.user(m.userId).name)}</b><small>${esc(m.role)}</small></div></li>`).join('')}</ul>`)}<a class="btn" href="#/p/${p.id}/checklist?v=${v.id}">Open the fix list</a></div></div>`;
    if (form) view.querySelector('.so-l').append(form);
  }

  /* ---------- upload ---------- */
  const reel = '<svg viewBox="0 0 200 200" aria-hidden="true"><circle cx="100" cy="100" r="96" class="rim"/><circle cx="100" cy="100" r="74" class="tape-r"/><circle cx="100" cy="100" r="60" class="ln"/><circle cx="100" cy="100" r="48" class="ln"/><circle cx="100" cy="100" r="34" class="hub"/><g class="spk"><path d="M100 100V74M100 100l22 13M100 100l-22 13"/></g></svg>';
  function upload(root, ctx, p) {
    const f = root.querySelector('form'); if (!f) return;
    const n = p.versions.length + 1;
    head(root, `Load V${n} onto the deck.`);
    f.querySelector('.card').prepend(el(`<div class="deck"><div>${reel}</div><div>${reel}</div><b>V${n}</b></div>`));
    f.querySelector('#up-btn').textContent = `Publish V${n}`;
    const s = f.querySelectorAll('.stack')[1]; s.previousElementSibling.after(s);
  }

  /* ---------- team ---------- */
  const lights = (role) => { const lv = { Viewer: 1, Guest: 2, Reviewer: 3, Editor: 3, Owner: 3 }[role] || 1; return `<div class="lights" role="img" aria-label="Can ${['watch', 'comment', 'decide'].slice(0, lv).join(', ')}">${['Watch', 'Comment', 'Decide'].map((l, i) => `<span class="${i < lv ? 'on' : ''}">${l}</span>`).join('')}</div>`; };
  function team(root, ctx, p) {
    const h = head(root, 'Who is on this film.'), b = h.querySelector('.btn'); if (b) root.querySelector('.bar-act').append(b);
    const table = root.querySelector('.table');
    const rows = [...table.querySelectorAll('tbody tr')];
    const out = el(`<section class="desk rack">${screws}<div class="com"></div></section>`), com = out.querySelector('.com');
    rows.forEach((tr, i) => {
      const m = p.members[i], td = [...tr.children], card = el(`<article class="ic-card ${m.userId === ctx.me.id ? 'me' : ''}"><div class="ic-top"></div>${lights(m.role)}<small class="muted">${pl(p.comments.filter((c) => c.authorId === m.userId).length, 'note')}, added ${fmtDate(m.addedAt)}</small><div class="row ic-act"></div></article>`);
      card.querySelector('.ic-top').append(...td[0].childNodes);
      card.querySelector('.ic-act').append(...td[1].childNodes, ...td[4].childNodes);
      com.append(card);
    });
    table.closest('.card').replaceWith(out);
    root.querySelectorAll('.card > h2').forEach((x) => { if (/each role/.test(x.textContent)) x.textContent = 'What each light means'; });
    root.querySelectorAll('.card-head h2').forEach((x) => { x.textContent = 'Guest links'; });
  }

  /* ---------- alerts ---------- */
  function alerts(root, ctx) {
    const all = S.notificationsFor(ctx.me.id), n = S.unreadCount(ctx.me.id);
    const h = head(root, n ? `${word(n)} light${n === 1 ? ' is' : 's are'} on.` : 'Every light is off.', '');
    const b = h.querySelector('.btn'); b.textContent = 'Turn all off'; root.querySelector('.bar-act').append(b);
    const list = root.querySelector('.card.flush'), top = all.find((x) => !x.read) || all[0]; list.classList.add('tally');
    list.prepend(el(`<header><h2>Tally board</h2><span class="meta">lit means new</span></header>`));
    if (!top) return;
    const m = (top.link || '').match(/#\/p\/(\w+)(?:\/\w+\/(\w+))?(?:\?c=(\w+))?/), p = m && S.project(m[1]), c = p && m[3] && S.comment(p, m[3]), v = p && (c ? S.version(p, c.versionId) : S.version(p, m[2]) || S.latest(p));
    const wrap = el('<div class="board"><div class="board-l"></div></div>'); list.before(wrap);
    wrap.firstChild.innerHTML = (v ? monitor(still(v, c ? c.frame / v.fps : coverAt(v), 1200), `${lamp(top.read ? 'grey' : 'red')}V${v.n} <span>${c ? CF.tcSpan(c, v.fps) : esc(p.name).toUpperCase()}</span>`, top.read ? 'grey' : 'red') : '') +
      panel(esc(CF.clip(top.text, 90)), rel(top.at), `<div class="pad">${c ? `<p class="quote">${CF.fmtText(c.text, p)}</p>` : ''}<div class="acts2"><a class="btn primary" href="${esc(top.link)}" data-act="openN" data-id="${top.id}">${c ? 'Open the note' : 'Open it'}</a></div></div>`);
    wrap.append(list);
  }

  /* ---------- settings, tasks ---------- */
  function settings(root) {
    head(root, 'Set the bay your way.', '');
    root.querySelectorAll('.card').forEach((c) => { c.classList.add('rack'); c.insertAdjacentHTML('afterbegin', screws); });
  }
  function tasks(root, ctx) {
    const n = S.openTaskCount(ctx.me.id); head(root, n ? `${word(n)} fix${n === 1 ? '' : 'es'} with your name on ${n === 1 ? 'it' : 'them'}.` : 'Nothing has your name on it.', '');
    root.querySelector('.stats').remove();
    root.querySelectorAll('.checklist > li').forEach((li) => { const x = li.querySelector('[data-id]'), p = S.project(x.dataset.p), c = S.comment(p, x.dataset.id), v = S.version(p, c.versionId); li.classList.add(c.priority); li.querySelector('.cb').after(el(`<span class="ck-still">${still(v, c.frame / v.fps, 200)}</span>`)); });
  }

  /* ---------- review ---------- */
  function review(root, ctx, p, v, guestLink) {
    const track = root.querySelector('#tl-track'); if (!track) return;
    const latest = S.latest(p), old = v !== latest;
    const bar = root.querySelector('.bar'), rh = root.querySelector('#rv-head');
    if (bar) { bar.querySelector('.bar-t').remove(); bar.querySelector('.bar-act').replaceWith(rh); }
    const stage = root.querySelector('#stage'), mon = el(`<div class="monitor ${old ? 'red' : 'grey'} rv-mon"></div>`);
    stage.replaceWith(mon); mon.append(stage, el(cap(`<span class="${old ? 'red-t' : 'green-t'}">V${v.n}</span><span>${old ? 'OLD CUT' : `${v.width}×${v.height}`}</span><span>${v.fps} fps</span>`)));
    if (old) root.querySelector('.rv-grid').before(el(`<div class="old-cut" role="note"><div><b>You are watching an old cut.</b> V${latest.n} took its place on ${fmtDate(latest.createdAt)}.${guestLink ? ` Ask ${esc(first(S.user(guestLink.createdBy)))} for the new link before you add notes.` : ''}</div>${guestLink ? '' : `<a class="btn primary" href="${link(p, latest)}">Watch V${latest.n}, the newest cut</a>`}</div>`));
    const tl = root.querySelector('#timeline'); tl.classList.add('tl');
    tl.prepend(el(`<div class="tl-lab" aria-hidden="true"><span>V${v.n}</span><span>A1</span></div>`));
    track.prepend(el(ruler(v.duration)), el(`<div class="tl-strip" aria-hidden="true">${Array.from({ length: 12 }, (_, i) => still(v, ((i + 0.5) / 12) * v.duration, 160)).join('')}</div>`), el(`<div class="tl-wave" data-wave="${v.id}"></div>`));
    root.querySelector('#tcd').after(el(`<span class="of">of ${CF.tc(Math.round(v.duration * v.fps), v.fps)}</span>`));
    root.querySelector('[data-act=step][data-n="1"]').after(el('<span class="jog" title="Drag to move frame by frame" aria-hidden="true"><i></i></span>'));
    const side = root.querySelector('.rv-side'), n = S.comments(p, v.id), o = n.filter(isOpen).length;
    side.querySelector('.cm-head').prepend(el(`<header><h2>Notes</h2><span class="meta" id="n-count">${o} open, ${n.length - o} done</span></header>`));
    side.append(root.querySelector('#composer-wrap'));
    const q = side.querySelector('#cm-q'); if (q) q.placeholder = 'Search notes';
  }
  function mountReview(cur, ids) {
    const post = $('#cmp-post'); if (!$('#tcd')) return;
    const kill = [];
    if (post) {
      const src = $('#cmp-tc span'), say = () => { post.textContent = `Pin note at ${src.textContent}`; }; say();
      const mo = new MutationObserver(say); mo.observe(src, { childList: true, characterData: true, subtree: true }); kill.push(() => mo.disconnect());
      // The priority list becomes three keys; the select stays the form's value.
      const s = $('#composer [name=priority]'), keys = el(`<div class="pri-keys" role="group" aria-label="Priority">${[['high', 'High'], ['medium', 'Medium'], ['low', 'Low']].map(([k, l]) => `<button type="button" class="${k}" data-p="${k}">${l}</button>`).join('')}</div>`);
      const set = () => keys.querySelectorAll('button').forEach((b) => { b.setAttribute('aria-pressed', b.dataset.p === s.value); });
      keys.addEventListener('click', (e) => { const b = e.target.closest('button'); if (b) { s.value = b.dataset.p; set(); } });
      s.addEventListener('change', set); s.classList.add('sr'); s.tabIndex = -1; s.setAttribute('aria-hidden', 'true'); s.before(keys); set();
      const h = $('#cmp-hint').parentElement; h.prepend(el('<h3>New note</h3>'));
    }
    const jog = $('.jog'); let x0 = null, turn = 0;
    jog.addEventListener('pointerdown', (e) => { x0 = e.clientX; jog.setPointerCapture(e.pointerId); });
    jog.addEventListener('pointermove', (e) => { if (x0 == null) return; const n = Math.trunc((e.clientX - x0) / 5); if (!n) return; x0 += n * 5; turn += n * 9; jog.style.setProperty('--turn', turn + 'deg'); cur.actions.step({ dataset: { n } }); });
    ['pointerup', 'pointercancel'].forEach((t) => jog.addEventListener(t, () => { x0 = null; }));
    const refresh = cur.refresh;
    cur.refresh = function () {
      refresh.call(cur);
      const p = S.project(ids[0]); if (!p || !$('#n-count')) return;
      const n = S.comments(p, ids[1]), o = n.filter(isOpen).length; $('#n-count').textContent = `${o} open, ${n.length - o} done`;
      const f = openOnLatest(p).length; $$('.dock [data-k=checklist] .n').forEach((b) => { b.textContent = f; b.hidden = !f; });
    };
    return () => kill.forEach((k) => k());
  }

  /* ---------- sign in ---------- */
  function auth(root) {
    const a = root.querySelector('.auth'), form = root.querySelector('.auth-form'), inner = root.querySelector('.auth-inner'), h = root.querySelector('h1');
    root.querySelector('.auth-hero').remove();
    const inTab = h.textContent === 'Welcome back', make = /Create/.test(h.textContent);
    h.textContent = inTab ? 'Step into the bay' : make ? 'Take a seat in the bay' : 'Set your password';
    a.classList.add('suite'); inner.before(el(`<p class="sign">${lamp('')}<span class="free">Bay 1 is free</span><span class="stop">No entry</span></p>`));
    const b = form.querySelector('.brand'); a.prepend(el('<section class="suite-t"><p class="huge">Every note,<br>on the right frame.</p><p>Editors work here. Clients just open the link you send.</p></section>')); a.querySelector('.suite-t').prepend(b);
    const go = inner.querySelector('button.primary'); if (inTab) go.textContent = 'Step in';
  }

  /* ---------- guest landing ---------- */
  function guest(root, ctx) {
    const f = root.querySelector('form.join'); if (!f) return;
    const { p, l, v } = S.findLink(ctx.params[0]), by = S.user(l.createdBy), latest = S.latest(p) === v, cs = S.comments(p, v.id);
    const wrap = root.querySelector('.guest-wrap'); wrap.classList.add('g-land');
    f.querySelector('h1').remove(); f.querySelector('.join-thumb').remove(); f.querySelector('.brand').remove(); f.querySelector('p').remove();
    const meta = f.querySelector('p'); if (meta) meta.remove();
    f.querySelector('button.primary').textContent = 'Start watching';
    f.before(el(`<div class="g-l"><div class="g-v"><b class="${latest ? '' : 'red-t'}">V${v.n}</b><div><strong class="${latest ? 'amber-t' : 'red-t'}">${latest ? 'This is the newest cut' : 'There is a newer cut'}</strong><small>${esc(p.name)}, ${fmtDur(v.duration)}</small></div></div>
      <h1>Your film is ready.</h1><p class="from">${avatar(by)}<span>${esc(by.name)} sent you this cut.<small>${l.allowComments ? 'You can pin notes to any frame' : 'You can watch it'}${l.allowApprove ? ' and sign it off' : ''}.</small></span></p></div>`));
    f.before(el(`<div class="g-r">${monitor(still(v, coverAt(v), 1200), `${lamp(latest ? 'amber' : 'red')}READY TO PLAY`, latest ? 'amber' : 'red')}<div class="scenes3">${v.sections.map((s) => `<div class="key-s ${TALLY[s.status]}">${sceneCard(s, v, cs)}</div>`).join('')}</div></div>`));
  }
  function guestDock(root, l) {
    const app = root.querySelector('.guest-app'); if (!app) return;
    app.append(el(`<nav class="dock small" aria-label="Main"><button type="button" class="on" data-act="bayGo" data-to=".rv-mon">${ic('film')}<span>Watch</span></button><button type="button" data-act="bayGo" data-to=".rv-side">${ic('msg')}<span>Notes</span></button>${l.allowApprove ? `<button type="button" data-act="approve">${ic('seal')}<span>Sign-off</span></button>` : ''}</nav>`));
  }
  CF.actions.bayGo = (b) => { $$('.dock.small button').forEach((x) => x.classList.toggle('on', x === b)); $(b.dataset.to).scrollIntoView({ behavior: 'smooth', block: 'start' }); };

  /* ---------- run the right one after each page is built ---------- */
  CF.decorate = function (cur, ctx, path) {
    let ids = null;
    if (cur.html) {
      const t = document.createElement('template'); t.innerHTML = cur.html;
      const root = t.content;
      const m = path.match(/^#\/p\/(\w+)(?:\/(\w+))?/), p = m && S.project(m[1]);
      const page = m ? m[2] || 'overview' : path.split('/')[1];
      const app = root.querySelector('.app'); if (app) app.classList.add('pg-' + page);
      const fn = { projects, overview, checklist, approvals, versions, upload, team, notifications: alerts, settings, tasks, login: auth, activate: auth }[page];
      if (fn && (m ? p && root.querySelector('.page-head') : true)) fn(root, ctx, p, cur);
      if (page === 'review' && p) { const v = S.version(p, ctx.params[1]) || S.latest(p); if (v) { review(root, ctx, p, v); ids = [p.id, v.id]; } }
      if (page === 'r') { const x = S.findLink(ctx.params[0]); if (x && x.v) { guest(root, ctx); if (root.querySelector('.guest-app')) { review(root, ctx, x.p, x.v, x.l); guestDock(root, x.l); ids = [x.p.id, x.v.id]; } } }
      // What is left of the page's own buttons moves to the title bar.
      const row = root.querySelector('.page-head > .row, .page-head > .btn'), slot = root.querySelector('.bar-act');
      if (row && slot && !slot.children.length && page !== 'versions') slot.append(...(row.matches('.btn') ? [row] : row.children));
      cur.html = t.innerHTML;
    }
    let end = null;
    const mount = cur.mount, clean = cur.cleanup;
    cur.mount = function () {
      if (mount && !/^#\/(login|activate)/.test(path)) mount.call(cur); // the sign-in picture is static here
      if (ids) end = mountReview(cur, ids);
      mountVersions(); fillStills(); fillSound();
      if ($('.led')) { clearInterval(clock); tick(); clock = setInterval(tick, 1000); }
      const on = $('.p-strip [aria-current]'); if (on) on.parentElement.scrollLeft = on.offsetLeft - 80;
    };
    cur.cleanup = function () { run++; if (end) end(); if (clean) clean.call(cur); };
  };

  /* Dialogs in the design's voice. */
  const TITLES = [[/^New project$/, 'Fill in the slate', 'slate'], [/^Share review link$/, 'Send one link'], [/^Approve Version (\d+)\?$/, 'Happy with V$1?', 'signing'], [/^Approve (.+)\?$/, 'Happy with $1?', 'signing']];
  new MutationObserver((ms) => ms.forEach((m) => m.addedNodes.forEach((d) => {
    if (d.nodeName !== 'DIALOG') return;
    const h = d.querySelector('h2'); if (!h) return;
    const hit = TITLES.find(([re]) => re.test(h.textContent)); if (!hit) return;
    h.textContent = h.textContent.replace(hit[0], hit[1]); if (hit[2]) d.classList.add(hit[2]);
    const b = d.querySelector('.mfoot .primary');
    if (hit[2] === 'slate') { d.prepend(el('<div class="clapper" aria-hidden="true"><i></i><i></i></div>')); b.textContent = 'Mark it and start'; }
    if (hit[2] === 'signing') { b.innerHTML = `${ic('check')}<span>Sign</span>`; b.setAttribute('aria-label', 'Sign this version'); }
  }))).observe(document.body, { childList: true });
})();
