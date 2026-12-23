/* CutFlow – Cinema design (cinema.html), after "Cinema v2" in the CutFlow Figma file.
   Same data, routes and actions as the other designs. This file supplies a different app shell and
   reworks each page's markup through CF.decorate, which the router calls after a page is built. */
(function () {
  'use strict';
  const CF = window.CF;
  const S = CF.Store;
  const { $, $$, esc, ic, avatar, avStack, badge, rel, fmtDue, fmtDate, fmtDur, thumbSrc, fmtText } = CF;
  CF.cinema = true;

  const WORDS = ['No', 'One', 'Two', 'Three', 'Four', 'Five', 'Six', 'Seven', 'Eight', 'Nine', 'Ten'];
  const word = (n) => WORDS[n] || String(n);
  const pl = (n, w) => `${n} ${w}${n === 1 ? '' : 's'}`;
  const first = (u) => u.name.split(' ')[0];
  const mmss = (s) => `${String(Math.floor(s / 60)).padStart(2, '0')}:${String(Math.floor(s % 60)).padStart(2, '0')}`;
  const isOpen = (c) => c.status === 'open';
  const today = () => { const d = new Date(); d.setHours(0, 0, 0, 0); return d; };
  const dueIn = (p) => (p.due ? Math.round((new Date(p.due + 'T00:00:00') - today()) / CF.DAY) : null);
  const dueText = (p) => { const d = dueIn(p); return d == null ? '' : d < 0 ? `${pl(-d, 'day')} late` : d === 0 ? 'Due today' : d === 1 ? 'Due tomorrow' : `Due in ${d} days`; };
  const inScene = (c, s, v) => c.frame / v.fps >= s.start && c.frame / v.fps < s.end;
  const sceneOf = (c, v) => v.sections.find((s) => inScene(c, s, v));
  const ring = (n, of) => `<svg class="c-ring" viewBox="0 0 100 100" aria-hidden="true"><circle cx="50" cy="50" r="44"/><circle cx="50" cy="50" r="44" pathLength="100" stroke-dasharray="${of ? (n / of) * 100 : 0} 100" ${n ? '' : 'style="opacity:0"'}/></svg>`;
  const el = (html) => { const t = document.createElement('template'); t.innerHTML = html.trim(); return t.content.firstElementChild; };

  /* ---------- frames from the cut ---------- */
  // <img data-still> is filled with a real frame. Until it is ready the version's thumbnail shows.
  const cache = new Map();
  const key = (v, f, w) => `${v.id}|${f}|${w}`;
  const still = (v, sec, w = 240, cls = '') => {
    if (!v) return `<span class="still ph ${cls}">${ic('film')}</span>`;
    const f = Math.max(0, Math.min(Math.round(v.duration * v.fps) - 1, Math.round(sec * v.fps)));
    const src = cache.get(key(v, f, w)) || thumbSrc(v);
    return `<img class="still ${cls}" alt="" data-still="${v.id}" data-f="${f}" data-w="${w}" ${src ? `src="${src}"` : ''}>`;
  };
  let run = 0;
  async function fillStills() {
    const id = ++run;
    const byV = {};
    $$('img[data-still]').forEach((im) => { if (!cache.has(`${im.dataset.still}|${im.dataset.f}|${im.dataset.w}`)) (byV[im.dataset.still] = byV[im.dataset.still] || []).push(im); });
    const vs = S.state.projects.flatMap((p) => p.versions);
    for (const vid of Object.keys(byV)) {
      const v = vs.find((x) => x.id === vid); if (!v) continue;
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
            const g = c.getContext('2d'), m = player.canvas;
            // The sample cut has a version label and timecode burned into its top edge: crop them off.
            if (m) g.drawImage(m, m.width * 0.08, m.height * 0.08, m.width * 0.84, m.height * 0.84, 0, 0, c.width, c.height);
            else g.drawImage(player.video, 0, 0, c.width, c.height);
            if (cache.size > 400) cache.clear();
            cache.set(k, c.toDataURL('image/jpeg', 0.8));
          }
          im.src = cache.get(k);
        }
      } catch (e) { /* the file is not in this browser: keep the thumbnail */ } finally { player.destroy(); }
    }
  }
  // The moment used as a cut's cover, matching its thumbnail.
  const coverAt = (v) => (v.source.type === 'demo' ? (v.source.variant === 4 ? 7 : 2.6) : Math.min(1, v.duration / 3));
  const strip = (v, n) => Array.from({ length: n }, (_, i) => still(v, ((i + 0.5) / n) * v.duration)).join('');

  /* ---------- shell: film-edge rail on desktop, floating tab bar on phones ---------- */
  CF.shell = function (content, { project, active, crumbs } = {}) {
    const me = S.me();
    const unread = S.unreadCount(me.id), tasks = S.openTaskCount(me.id);
    const mine = S.projectsFor(me.id);
    if (project) sessionStorage.setItem('cutflow.lastProject', project.id);
    // Outside a project, the rail keeps pointing at the last one opened.
    const p = project || mine.find((x) => x.id === sessionStorage.getItem('cutflow.lastProject')) || lead(mine);
    const open = p ? p.comments.filter(isOpen).length : 0;
    const item = (href, icon, label, k, n) => `<a href="${href}" class="r-item ${active === k ? 'on' : ''}" ${active === k ? 'aria-current="page"' : ''}>${ic(icon)}<span>${label}</span>${n ? `<b class="r-n">${n}</b>` : ''}</a>`;
    const at = p && `#/p/${p.id}`;
    const tab = (href, label, k, n) => `<a href="${href}" ${active === k ? 'aria-current="page"' : ''}>${label}${n != null ? ` <b>${n}</b>` : ''}</a>`;
    const v = project && S.latest(project);
    const tabs = project ? `<nav class="p-tabs ${active === 'overview' ? '' : 'phone'}" aria-label="${esc(project.name)}">
      ${tab(at, 'Overview', 'overview')}${tab(at + '/review', 'Review', 'review', v ? S.comments(project, v.id).length : 0)}${tab(at + '/checklist', 'Fixes', 'checklist', open)}${tab(at + '/versions', 'Versions', 'versions', project.versions.length)}${tab(at + '/approvals', 'Sign-off', 'approvals', v ? `${v.sections.filter((s) => s.status === 'approved').length}/${v.sections.length}` : null)}${tab(at + '/team', 'Team', 'team', project.members.length)}</nav>` : '';
    const eyebrow = crumbs && crumbs.length > 1 ? crumbs.map((c, i) => (i < crumbs.length - 1 && c[1] ? `<a href="${c[1]}">${esc(c[0])}</a>` : `<span>${esc(c[0])}</span>`)).join('<i>/</i>') : `<span>${esc(first(me))}’s studio</span>`;
    return `<div class="app c-app">
      <aside class="rail" aria-label="Main">
        <a class="r-logo" href="#/projects" aria-label="CutFlow projects">${ic('logo')}</a>
        <nav>${item('#/projects', 'folder', 'Projects', 'projects')}
          ${p ? `${project ? item(at, 'home', 'Overview', 'overview') : ''}${item(at + '/review', 'play', 'Review', 'review')}${item(at + '/checklist', 'checks', 'Fixes', 'checklist', open)}${item(at + '/versions', 'layers', 'Versions', 'versions')}${item(at + '/approvals', 'check', 'Sign-off', 'approvals')}${item(at + '/team', 'users', 'Team', 'team')}` : ''}
          <hr>${item('#/tasks', 'list', 'My tasks', 'tasks', tasks)}${item('#/notifications', 'bell', 'Alerts', 'notifications', unread)}</nav>
        <div class="r-foot">${item('#/settings', 'gear', 'Settings', 'settings')}
          <button class="av-btn" data-act="userMenu" type="button" aria-haspopup="menu" aria-label="Account menu">${avatar(me)}</button></div>
      </aside>
      <div class="main">
        <main id="view" class="view" tabindex="-1">
          <div class="eyebrow top-line"><div class="crumbs">${eyebrow}</div><button class="av-btn only-m" data-act="userMenu" type="button" aria-haspopup="menu" aria-label="Account menu">${avatar(me, 'sm')}</button></div>
          ${content}
        </main>
      </div>
      <nav class="tabbar" aria-label="Main">${item('#/projects', 'folder', 'Projects', project ? active : 'projects')}${item('#/tasks', 'checks', 'My tasks', 'tasks', tasks)}${item('#/notifications', 'bell', 'Alerts', 'notifications', unread)}${item('#/settings', 'gear', 'Settings', 'settings')}</nav>
      ${tabs ? `<template class="tabs-src">${tabs}</template>` : ''}
    </div>`;
  };
  const search = () => `<div class="search">${ic('search')}<input id="gsearch" type="search" placeholder="Search projects and notes" aria-label="Search projects and comments" autocomplete="off"><div class="search-res" id="gsearch-res" hidden></div></div>`;

  /* The project that needs attention first: not approved, soonest due. */
  function lead(list) {
    const live = list.filter((p) => S.latest(p) && S.projectStatus(p) !== 'approved');
    return live.sort((a, b) => (a.due || '9999').localeCompare(b.due || '9999'))[0] || list.find((p) => S.latest(p)) || list[0];
  }

  const setH1 = (root, html) => { const h = root.querySelector('.page-head h1'); if (h) h.innerHTML = html; return h; };
  const hand = (text, cls = '') => `<span class="hand ${cls}">${text}</span>`;
  const sceneBar = (v) => `<div class="scenes">${v.sections.map((s) => `<div class="${s.status}" style="flex:${Math.max(0.12, (s.end - s.start) / v.duration)}"><i></i><b>${esc(s.name)}</b><small>${CF.STATUS[s.status][0]}</small></div>`).join('')}</div>`;

  /* ---------- projects ---------- */
  function projects(root, ctx) {
    const me = ctx.me, all = S.projectsFor(me.id);
    const head = root.querySelector('.page-head');
    const h1 = head.querySelector('h1');
    if (!all.length) {
      h1.textContent = 'Projects';
      const card = head.nextElementSibling;
      card.replaceWith(el(`<div class="quiet"><img src="img/clapper.svg" alt="" width="480" height="400">
        <div><p class="eyebrow peach">Reel 00 · nothing rolling yet</p><h2>Quiet <em>on set.</em></h2>
        <p>No projects yet. Slate your first one: upload a cut, send your client a link, and every note lands on the exact frame.</p>
        <div class="row"><button class="btn primary" data-act="newProject" type="button">${ic('plus')} Slate a new project</button><button class="btn" data-act="loadSample" type="button">${ic('play')} Open the sample film</button></div>${hand('start here', 'q-hand')}</div>
        <ol class="takes">${[['upload', 'Upload a cut', 'Pick a video file. Every version stays in one reel.'], ['link', 'Share one link', 'Clients open it and join with just a name.'], ['check', 'Sign off by section', 'Opening, interview, closing: each gets its own approval.']].map(([i, t, d], n) => `<li><span>${ic(i)}</span><div><b><i>0${n + 1}</i> ${t}</b><small>${d}</small></div></li>`).join('')}</ol></div>`));
      return;
    }
    const onMe = all.filter((p) => p.comments.some((c) => isOpen(c) && c.assigneeId === me.id)).length;
    const inRev = all.filter((p) => S.projectStatus(p) === 'in_review').length;
    const n = onMe || inRev;
    h1.innerHTML = `${word(all.length)} film${all.length === 1 ? '' : 's'},<br>${n ? `<em class="circled">${word(n).toLowerCase()}</em> ${n === 1 ? 'is' : 'are'} ${onMe ? 'waiting on you' : 'in review'}.` : '<em>nothing</em> is waiting.'}`;
    head.querySelector('p').remove();
    head.querySelector('.row').prepend(el(search()));
    root.querySelector('.stats').remove();

    const filter = ctx.query.get('f') || 'all', q = (ctx.query.get('q') || '').toLowerCase();
    const f = lead(all), v = f && S.latest(f);
    const notes = all.flatMap((p) => p.comments);
    const acts = all.flatMap((p) => p.activity.map((a) => ({ a, p }))).sort((x, y) => y.a.at - x.a.at).slice(0, 3);
    const quote = ({ a, p }) => { const c = p.comments.find((x) => x.authorId === a.userId && Math.abs(x.createdAt - a.at) < 2000); return c ? `<q>${esc(CF.clip(c.text, 64))}</q>` : `<small>${esc(p.name)}</small>`; };
    const days = Array.from({ length: 7 }, (_, i) => { const d = today(); d.setDate(d.getDate() - 6 + i); const e = new Date(d); e.setDate(e.getDate() + 1); return { d, n: notes.filter((c) => c.createdAt >= +d && c.createdAt < +e).length }; });
    const max = Math.max(1, ...days.map((d) => d.n));
    const openN = notes.filter(isOpen).length;
    const revs = (p) => p.members.filter((m) => m.role !== 'Owner').map((m) => m.userId);
    const dailies = `<section class="card dailies"><div class="card-head"><h2>Latest dailies</h2><a class="more" href="#/notifications">All alerts</a></div>
      <ul>${acts.map((x) => `<li>${avatar(x.a.userId, 'sm')}<div><p><b>${esc(first(S.user(x.a.userId)))}</b> ${esc(x.a.text)}</p>${quote(x)}</div><small>${rel(x.a.at)}</small></li>`).join('')}</ul>
      <div class="week"><div><span>Notes, all films</span><p><b>${openN}</b> open · ${notes.length - openN} resolved</p></div>
        <div class="week-bars" role="img" aria-label="New notes per day over the last 7 days: ${days.map((d) => d.n).join(', ')}">${days.map((d, i) => `<span class="${i === 6 ? 'now' : ''}" title="${d.d.toLocaleDateString(undefined, { weekday: 'long' })}: ${pl(d.n, 'new note')}"><i style="height:${d.n ? 12 + (d.n / max) * 28 : 3}px"></i>${d.d.toLocaleDateString(undefined, { weekday: 'narrow' })}</span>`).join('')}</div></div></section>`;
    const feature = v ? `<section class="feature">${still(v, coverAt(v), 1200)}
      <div class="f-top"><span class="pill dark">${`V${v.n}`}</span>${badge(S.projectStatus(f))}<span class="pill dark">${fmtDur(v.duration)} · ${v.fps} fps</span><span class="grow"></span>${f.due && S.projectStatus(f) !== 'approved' ? `<span class="sticker">${dueText(f)}</span>` : ''}</div>
      <div class="f-body"><h2><a href="#/p/${f.id}">${esc(f.name)}</a></h2><p>${esc(f.client || 'No client')} · last upload ${rel(v.createdAt)}</p>
        <div class="f-foot">${sceneBar(v)}<div class="row">${avStack(revs(f), 3)}<a class="btn primary" href="#/p/${f.id}/review/${v.id}">${ic('play')} Open review</a></div></div></div></section>` : '';
    const top = v ? el(`<div class="c-hero">${feature}${dailies}</div>`) : null;
    const bar = root.querySelector('.toolbar');
    bar.prepend(el('<h2 class="serif">All reels</h2>'));
    if (top) bar.before(top);

    const list = all.filter((p) => (filter === 'all' || S.projectStatus(p) === filter) && (!q || (p.name + ' ' + p.client).toLowerCase().includes(q)));
    const reel = (p) => { const x = S.latest(p), o = p.comments.filter(isOpen).length, who = revs(p);
      return `<article class="reel" data-act="go" data-href="#/p/${p.id}"><div class="clap"></div><div class="reel-b">${x ? still(x, coverAt(x), 360) : `<span class="still ph">${ic('film')}</span>`}
        <div><h3><a href="#/p/${p.id}">${esc(p.name)}</a></h3><small>${esc(p.client || 'No client')}${x ? ' · ' + fmtDur(x.duration) : ''}</small>${badge(S.projectStatus(p))}<div class="row"><small>${pl(o, 'open note')}</small>${who.length ? avStack(who, 3) : ''}</div></div></div>
        <footer><span>${x ? `Roll V${x.n}` : 'No roll yet'}${p.due ? ` · due ${fmtDue(p.due)}` : ''}</span><button class="icon-btn" data-act="projMenu" data-id="${p.id}" type="button" aria-label="More actions for ${esc(p.name)}">${ic('dots')}</button></footer></article>`; };
    const slate = `<button class="reel new" data-act="newProject" type="button">${ic('plus')}<b>Slate a new project</b></button>`;
    bar.nextElementSibling.replaceWith(el(`<div class="reels">${list.map(reel).join('') || (filter !== 'all' || q ? '<p class="muted">No projects match this filter.</p>' : '')}${filter === 'all' && !q && list.length < 3 ? slate : ''}</div>`));
    if (v) root.querySelector('.f-top').append(el(`<button class="icon-btn" data-act="projMenu" data-id="${f.id}" type="button" aria-label="More actions for ${esc(f.name)}">${ic('dots')}</button>`));
  }

  /* ---------- overview ---------- */
  function overview(root, ctx, p) {
    const v = S.latest(p), me = ctx.me;
    const h1 = root.querySelector('.page-head h1');
    h1.innerHTML = `${esc(p.name)} ${v ? `<span class="pill violet">V${v.n} · current</span>` : ''} ${badge(S.projectStatus(p))}`;
    const t = root.querySelector('.ph-title .thumb'); if (t) t.remove();
    if (!v) return;
    const canUp = S.can(p, me.id, 'upload');
    const row = root.querySelector('.page-head > .row');
    if (canUp) { const b = row.querySelector('.primary'); b.classList.remove('primary'); row.append(el(`<a class="btn primary" href="#/p/${p.id}/upload">${ic('upload')} Upload V${p.versions.length + 1}</a>`)); }
    const cs = S.comments(p, v.id), sec = v.sections, ok = sec.filter((s) => s.status === 'approved').length;
    const cards = {}; root.querySelectorAll('.grid-2 .card').forEach((c) => { cards[c.querySelector('h2').textContent.split(' ·')[0]] = c; });
    const cur = cards['Current version'];
    const openIn = (s) => cs.filter((c) => isOpen(c) && inScene(c, s, v)).length;
    const most = Math.max(1, ...sec.map(openIn));
    cur.className = 'cur-cut';
    cur.innerHTML = `<a class="big-cut" href="#/p/${p.id}/review/${v.id}" aria-label="Open ${esc(v.name)} in review">${still(v, coverAt(v), 1200)}
        <span class="f-top"><span class="pill dark">V${v.n} · ${v.width}×${v.height}</span><span class="pill violet">${pl(cs.length, 'note')} pinned</span></span><span class="big-play">${ic('play')}</span>
        <span class="big-line"><span>${cs.map((c) => `<i class="${c.priority} ${c.status}" style="left:${(c.frame / v.fps / v.duration) * 100}%"></i>`).join('')}</span><small>${mmss(v.duration)} · ${v.fps} fps</small></span></a>
      <div class="cut-strip" aria-hidden="true">${strip(v, 6)}</div>
      <div class="cut-scenes">${sec.map((s) => `<div class="${s.status}" style="flex:${Math.max(0.16, (s.end - s.start) / v.duration)}"><i></i><b>${esc(s.name)}</b><small>${mmss(s.start)}–${mmss(s.end)} · ${s.status === 'approved' ? `approved${s.by ? ' by ' + esc(first(S.user(s.by))) : ''}` : pl(openIn(s), 'note') + ' open'}</small></div>`).join('')}</div>
      <div class="cut-notes"><p class="eyebrow">What changed in V${v.n}</p><q>${esc(v.notes || 'No notes for this version.')}</q><small>Uploaded ${fmtDate(v.createdAt)} by ${esc(S.user(v.uploadedBy).name)}</small></div>`;
    cards.Approvals.innerHTML = `<div class="card-head"><h2>Sign-off</h2><small class="mono">${p.due ? fmtDue(p.due) + ' deadline' : 'No deadline'}</small></div>
      <div class="ring-row">${ring(ok, sec.length)}<div><p class="of"><b>${ok}</b> of ${sec.length}</p><small>sections approved</small></div></div>
      <ul class="dots">${sec.map((s) => `<li class="${s.status}"><b>${esc(s.name)}</b><span>${s.by && s.status !== 'pending' ? avatar(s.by, 'xs') : ''} ${CF.STATUS[s.status][0]}</span></li>`).join('')}</ul><a class="btn sm block" href="#/p/${p.id}/approvals/${v.id}">Open the sign-off sheet</a>`;
    const side = cards.Approvals.parentElement;
    side.prepend(cards.Approvals, el(`<div class="card"><div class="card-head"><h2>Notes by scene</h2><p class="of"><b>${cs.filter(isOpen).length}</b> open</p></div>
      <ul class="s-bars">${sec.map((s) => `<li class="${s.status}"><span>${esc(s.name)}<small>${openIn(s)} open</small></span><i><b style="width:${(openIn(s) / most) * 100}%"></b></i></li>`).join('')}</ul><a class="more" href="#/p/${p.id}/checklist">Open fix list</a></div>`));
  }

  /* ---------- the fix list ---------- */
  function checklist(root, ctx, p) {
    const latest = S.latest(p);
    setH1(root, 'The <em>fix</em> list.');
    if (!latest) return;
    const vf = ctx.query.get('v') || latest.id, one = vf !== 'all' && S.version(p, vf);
    const scope = p.comments.filter((c) => vf === 'all' || c.versionId === vf);
    const done = scope.filter((c) => !isOpen(c)).length, left = scope.length - done;
    const up = S.can(p, ctx.me.id, 'upload');
    root.querySelector('.page-head h1').append(el(hand(left ? `${left} to go` : 'all done!', 'tilt')));
    const bar = root.querySelector('.bar.big');
    if (scope.length && scope.length <= 40) bar.replaceWith(el(`<div class="ticks" aria-hidden="true">${scope.map((_, i) => `<i class="${i < done ? 'on' : ''}"></i>`).join('')}</div>`));
    const items = [...root.querySelectorAll('.checklist > li:not(.emptyrow)')];
    let last = null;
    items.forEach((li) => {
      const c = S.comment(p, li.querySelector('[data-id]').dataset.id), v = S.version(p, c.versionId);
      li.querySelector('.cb').after(el(`<a class="ck-still" href="#/p/${p.id}/review/${v.id}?c=${c.id}" tabindex="-1" aria-hidden="true">${still(v, c.frame / v.fps, 200)}</a>`));
      const s = one && sceneOf(c, one);
      if (s && s !== last) { last = s; const n = scope.filter((x) => isOpen(x) && inScene(x, s, one)).length; li.before(el(`<li class="scene ${s.status}"><b>${esc(s.name)}</b> <span>${mmss(s.start)}–${mmss(s.end)} · ${n ? n + ' open' : s.status === 'approved' ? 'approved' : 'nothing open'}</span></li>`)); }
    });
    root.querySelectorAll('.card .people').forEach((ul) => {
      ul.closest('.card').querySelector('h2').textContent = 'Who asked';
      const max = Math.max(1, ...[...ul.querySelectorAll('.count')].map((x) => +x.textContent));
      ul.classList.add('asked');
      ul.querySelectorAll('.count').forEach((x) => { x.before(el(`<i class="ask"><b style="width:${(+x.textContent / max) * 100}%"></b></i>`)); });
    });
    const next = [...root.querySelectorAll('.stack > .card')].pop(), nh = next.querySelector('h2');
    if (!left && nh) nh.innerHTML = `Ready for <em>V${p.versions.length + 1}?</em>`; else if (nh) nh.innerHTML = `Before <em>V${p.versions.length + 1}</em>`;
    next.classList.add('warm'); if (!up) next.classList.remove('warm');
    if (p.due && dueIn(p) != null) {
      const due = new Date(p.due + 'T00:00:00'), mon = new Date(due); mon.setDate(due.getDate() - ((due.getDay() + 6) % 7));
      next.after(el(`<div class="card"><div class="card-head"><h2>${due.toLocaleDateString(undefined, { month: 'long' })}</h2>${hand(dueText(p).toLowerCase(), 'gold')}</div><ol class="cal">${Array.from({ length: 7 }, (_, i) => { const d = new Date(mon); d.setDate(mon.getDate() + i); return `<li class="${+d === +due ? 'due' : ''}"><small>${d.toLocaleDateString(undefined, { weekday: 'short' })}</small>${d.getDate()}</li>`; }).join('')}</ol></div>`));
    }
  }

  /* ---------- sign-off ---------- */
  const sign = (id) => `<span class="sig">${esc(S.user(id).name)}</span>`;
  function approvals(root, ctx, p) {
    const v = S.version(p, ctx.params[1]) || S.latest(p); if (!v) return;
    const total = v.sections.length, ok = v.sections.filter((s) => s.status === 'approved').length, done = v.status === 'approved';
    setH1(root, total ? `${ok} of ${pl(total, 'scene')} <em>signed.</em>` : 'The <em>sign-off</em> sheet.');
    const bar = root.querySelector('.bar.big'); bar.remove();
    const openC = p.comments.filter((c) => c.versionId === v.id && isOpen(c)).sort((a, b) => a.frame - b.frame);
    const table = root.querySelector('.table'); table.classList.add('sheet');
    table.querySelectorAll('thead th').forEach((th, i) => { th.textContent = ['Scene', 'Range', 'Notes', 'Status', 'Signature', ''][i]; });
    if (total) table.querySelectorAll('tbody tr').forEach((tr, i) => {
      const s = v.sections[i], td = tr.children;
      td[0].innerHTML = `<div class="pcell">${still(v, (s.start + s.end) / 2)}<div><b>${esc(s.name)}</b></div></div>`;
      const from = td[1].querySelector('a'); td[1].replaceChildren(from, document.createElement('br'), CF.tc(s.end * v.fps, v.fps));
      td[4].innerHTML = s.status === 'approved' && s.by ? `${sign(s.by)}<small class="mono">${fmtDate(s.at)}</small>` : s.status === 'changes' && s.by ? `<small>${esc(first(S.user(s.by)))} asked for changes</small>` : '<span class="line"></span><small class="mono">awaiting signature</small>';
    });
    const wrap = root.querySelector('.approved-card');
    if (wrap) {
      wrap.classList.add('wrap-card'); wrap.querySelector('.ok-big').outerHTML = '<img src="img/clapper.svg" alt="" width="300" height="250">';
      const body = document.createElement('div'); while (wrap.children[1]) body.append(wrap.children[1]); wrap.append(body);
      body.querySelector('h2').outerHTML = `<p class="eyebrow green-t">${esc(v.name)} · approved</p><h2>That’s a <em>wrap.</em></h2>`;
      body.querySelector('.row.center').classList.remove('center');
      if (v.approvedBy) body.querySelector('.row').before(el(`<div class="wrap-sig">${sign(v.approvedBy)}<small class="mono">${fmtDate(v.approvedAt)}</small></div>`));
      return void finish();
    }
    root.querySelector('.grid-2 > .card').replaceWith(el('<div class="stack left"></div>'));
    root.querySelector('.stack.left').append(table.closest('.card'), el(`<div class="card warm final"><div class="stamp">${ic(ok === total ? 'check' : 'flag')}<span>Final cut<br>${ok === total ? 'ready' : 'pending'}</span></div>
      <div><h2>${ok === total ? 'Every scene is <em>signed.</em>' : `${word(total - ok)} signature${total - ok === 1 ? '' : 's'} <em>to go.</em>`}</h2><p>${openC.length ? `${pl(openC.length, 'note')} still open on this version.` : 'Every note on this version is resolved.'}</p><a class="btn sm" href="#/p/${p.id}/checklist?v=${v.id}">${ic('checks')} Open fix list</a></div>
      <div class="ring-num">${ring(ok, total)}<span><b>${ok}</b>/${total}</span></div></div>`));
    if (openC.length) root.querySelector('.stack.left').append(el(`<div class="card"><div class="card-head"><h2 class="red-t">Still open</h2><small class="mono">${pl(openC.length, 'note')}</small></div><div class="blocks">${openC.slice(0, 6).map((c) => `<a href="#/p/${p.id}/review/${v.id}?c=${c.id}"><span class="tc">${CF.tc(c.frame, v.fps)}</span> ${esc(CF.clip(c.text, 34))}</a>`).join('')}</div></div>`));
    finish();
    function finish() {
      const st = root.querySelectorAll('.grid-2 > .stack:last-child > .card');
      if (st[0]) { st[0].querySelector('h2').textContent = 'The record'; st[0].querySelector('.activity').classList.add('record'); }
      if (st[1] && !done) st[1].remove();
    }
  }

  /* ---------- versions: wipe compare ---------- */
  function versions(root, ctx, p) {
    setH1(root, p.versions.length > 1 ? 'What changed, <em>side by side.</em>' : 'The <em>reel.</em>');
    const table = root.querySelector('.card.flush'); if (!table) return;
    table.querySelectorAll('tbody tr').forEach((tr, i) => { const v = p.versions[p.versions.length - 1 - i]; tr.querySelector('.pcell .thumb').outerHTML = still(v, coverAt(v)); tr.querySelector('.pcell').prepend(el(`<span class="v-n">V${v.n}</span>`)); });
    const cmp = root.querySelector('.compare'); if (!cmp) return;
    const card = cmp.closest('.card'); card.classList.add('cmp-card'); table.before(card);
    card.querySelector('.card-head h2').replaceWith(el('<div class="chips seg" role="group" aria-label="Compare mode"><button type="button" class="chip" data-act="cmpMode" data-m="wipe">Wipe</button><button type="button" class="chip" data-act="cmpMode" data-m="side">Side by side</button></div>'));
    cmp.append(el('<label class="wipe"><span></span><input type="range" min="0" max="100" step="0.5" value="50" aria-label="Wipe between the two versions"></label>'));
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

  /* ---------- upload ---------- */
  function upload(root, ctx, p) {
    const n = p.versions.length + 1;
    const h = setH1(root, `Roll <em>V${n}</em> into the reel.`); if (!h) return;
    const f = root.querySelector('form'); if (!f) return;
    f.before(el(`<div class="reel-strip">${p.versions.slice(-4).map((v) => `<figure>${still(v, coverAt(v), 360)}<figcaption><b>V${v.n}</b><small>${fmtDate(v.createdAt)}</small></figcaption></figure>`).join('')}<figure class="next"><span>${ic('upload')}</span><figcaption><b>V${n}</b><small>this upload</small></figcaption></figure></div>`));
  }

  /* ---------- team, alerts, settings, tasks ---------- */
  const CREDIT = { Owner: 'Directed by', Editor: 'Edited by', Reviewer: 'Notes by', Viewer: 'Watched by', Guest: 'Guest notes by' };
  function team(root, ctx, p) {
    setH1(root, 'Cast &amp; <em>crew.</em>');
    const t = root.querySelector('.table'); t.classList.add('credits');
    t.querySelectorAll('tbody tr').forEach((tr, i) => tr.querySelector('.pcell > div').prepend(el(`<small class="credit">${CREDIT[p.members[i].role] || p.members[i].role}</small>`)));
  }
  function alerts(root) { setH1(root, 'The <em>dailies.</em>'); }
  function settings(root) { setH1(root, 'Your <em>studio,</em> your rules.'); }
  function tasks(root) { setH1(root, 'Your <em>call</em> sheet.'); }

  /* ---------- review ---------- */
  function review(root, ctx, p, v) {
    const track = root.querySelector('#tl-track'); if (!track) return;
    track.prepend(el(`<div class="tl-strip" aria-hidden="true">${strip(v, 8)}</div>`));
    const side = root.querySelector('.cm-head'), find = side.querySelector('#cm-q'); if (find) find.placeholder = 'Search';
    side.prepend(el('<h2 class="serif">Notes</h2>'));
  }

  /* ---------- sign in ---------- */
  const heroSide = `<section class="auth-hero c-screen"><div class="c-hero-in"><p class="eyebrow live">Now screening · Reel 01 · Brand Film Cut V3</p>
      <h2>Every note<br>lands on the <em class="wavy">exact</em><br>frame.</h2>${hand('no more “around 1:20-ish” notes', 'h-hand')}
      <div class="h-note"><div><span class="av sm" style="--c:#57392B">AR</span><b>Ananya R.</b><span class="tc">00:42:08</span><span class="grow"></span><span class="pill red">High</span></div><p>Move the logo left, it clashes with the title card.</p><small class="mono">Pinned to V3 · frame 1,016 · 2 replies</small></div>
      <dl><div><dd>24</dd><dt>editors surveyed</dt></div><div><dd>22</dd><dt>re-exported a wrong version</dt></div><div><dd>0</dd><dt>sign-ups for clients</dt></div></dl></div></section>`;
  function auth(root, ctx) {
    root.querySelector('.auth-hero').replaceWith(el(heroSide));
    const h = root.querySelector('h1');
    const u = ctx.query.get('u') && Object.values(S.state.users).find((x) => x.username === ctx.query.get('u'));
    if (h.textContent === 'Welcome back') h.innerHTML = u ? `Welcome back, <em>${esc(first(u))}.</em>` : 'Welcome <em>back.</em>';
    else if (/Create/.test(h.textContent)) h.innerHTML = 'Take your <em>seat.</em>';
    else h.innerHTML = 'Set your <em>password.</em>';
  }

  /* ---------- guest invitation ---------- */
  function guest(root, ctx) {
    const f = root.querySelector('form.join'); if (!f) return;
    const { p, l, v } = S.findLink(ctx.params[0]);
    const by = S.user(l.createdBy);
    root.querySelector('.guest-wrap').classList.add('c-guest');
    const steps = [['Watch it through', `${pl(v.sections.length, 'scene')}, ${fmtDur(v.duration)} long.`]];
    if (l.allowComments) steps.push(['Pin notes on the exact frame', 'Pause anywhere and write; draw if it helps.']);
    if (l.allowApprove) steps.push(['Sign off', 'Approve the cut when you are happy.']);
    f.before(el(`<div class="g-left">${still(v, coverAt(v), 1200, 'g-bg')}<p class="eyebrow live">Private screening · from ${esc(by.name)}</p><h1>${esc(p.name)}</h1><p class="mono">${esc(v.name)} · ${fmtDur(v.duration)}${p.client ? ' · ' + esc(p.client) : ''}</p>
      <ol>${steps.map(([t, d], i) => `<li><i>0${i + 1}</i><div><b>${t}</b><small>${d}</small></div></li>`).join('')}</ol></div>`));
    f.querySelector('h1').outerHTML = '<h2 class="serif">Take your <em>seat.</em></h2>';
    f.querySelector('.join-thumb').outerHTML = `<div class="programme"><p class="eyebrow peach">Tonight’s programme</p>${v.sections.map((s) => `<div>${still(v, (s.start + s.end) / 2)}<span><b>${esc(s.name)}</b><small class="mono">${mmss(s.start)}–${mmss(s.end)}</small></span>${badge(s.status)}</div>`).join('')}</div>`;
  }

  /* ---------- run the right one after each page is built ---------- */
  CF.decorate = function (cur, ctx, path) {
    if (cur.html) {
      const t = document.createElement('template'); t.innerHTML = cur.html;
      const root = t.content;
      const m = path.match(/^#\/p\/(\w+)(?:\/(\w+))?/), p = m && S.project(m[1]);
      const page = m ? m[2] || 'overview' : path.split('/')[1];
      const src = root.querySelector('.tabs-src'), head = root.querySelector('.page-head, .rv-head');
      if (src) { if (head) { if (head.matches('.rv-head')) head.before(src.content); else head.after(src.content); } src.remove(); }
      if (root.querySelector('.page-head') || !m) {
        const fn = { projects, overview, checklist, approvals, versions, upload, team, notifications: alerts, settings, tasks, login: auth, activate: auth }[page];
        if (fn && (!m || p)) fn(root, ctx, p);
      }
      if (page === 'review' && p) { const v = S.version(p, ctx.params[1]) || S.latest(p); if (v) review(root, ctx, p, v); }
      if (page === 'r') { const x = S.findLink(ctx.params[0]); if (x && x.v) { guest(root, ctx); review(root, ctx, x.p, x.v); } }
      cur.html = t.innerHTML;
    }
    const mount = cur.mount;
    cur.mount = function () { if (mount) mount.call(cur); mountVersions(); fillStills(); const on = $('.p-tabs [aria-current]'); if (on) on.parentElement.scrollLeft = on.offsetLeft - 80; };
    const clean = cur.cleanup;
    cur.cleanup = function () { run++; if (clean) clean.call(cur); };
  };

  /* Dialog titles in the design's voice. */
  const TITLES = [[/^New project$/, 'Slate a <em>new</em> project.', 'slate'], [/^Share review link$/, 'Send the <em>screening</em> link.'], [/^Approve (.+)\?$/, 'Sign off <em>$1.</em>']];
  new MutationObserver((ms) => ms.forEach((m) => m.addedNodes.forEach((d) => {
    if (d.nodeName !== 'DIALOG') return;
    const h = d.querySelector('h2'); if (!h) return;
    TITLES.forEach(([re, to, cls]) => { if (re.test(h.textContent)) { h.innerHTML = esc(h.textContent).replace(re, to); if (cls) d.classList.add(cls); } });
  }))).observe(document.body, { childList: true });
})();
