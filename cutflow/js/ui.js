/* CutFlow – UI helpers, app shell, router and event delegation. */
(function () {
  'use strict';
  const CF = window.CF;
  const S = CF.Store;

  /* ---------------- helpers ---------------- */
  const $ = (s, r) => (r || document).querySelector(s);
  const $$ = (s, r) => Array.from((r || document).querySelectorAll(s));
  const esc = (s) => String(s == null ? '' : s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const initials = (n) => String(n || '?').trim().split(/\s+/).slice(0, 2).map((x) => x[0]).join('').toUpperCase();
  function avatar(u, cls) {
    u = typeof u === 'string' ? S.user(u) : u;
    return `<span class="av ${cls || ''}" style="--c:${esc(u.color)}" title="${esc(u.name)}">${esc(initials(u.name))}</span>`;
  }
  function avStack(ids, max = 4) {
    const list = ids.slice(0, max).map((id) => avatar(id, 'sm')).join('');
    return `<span class="av-stack">${list}${ids.length > max ? `<span class="av sm more">+${ids.length - max}</span>` : ''}</span>`;
  }
  function rel(ts) {
    const d = (Date.now() - ts) / 1000;
    if (d < 45) return 'just now';
    if (d < 3600) return Math.round(d / 60) + 'm ago';
    if (d < 86400) return Math.round(d / 3600) + 'h ago';
    if (d < 86400 * 7) return Math.round(d / 86400) + 'd ago';
    return fmtDate(ts);
  }
  const fmtDate = (ts) => new Date(ts).toLocaleDateString(undefined, { month: 'short', day: 'numeric', year: 'numeric' });
  const fmtDue = (d) => (d ? new Date(d + 'T12:00:00').toLocaleDateString(undefined, { month: 'short', day: 'numeric' }) : '—');
  const fmtDur = (s) => { s = Math.round(s || 0); return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`; };
  const fmtSize = (b) => (b > 1e9 ? (b / 1e9).toFixed(2) + ' GB' : b > 1e6 ? (b / 1e6).toFixed(1) + ' MB' : Math.round(b / 1e3) + ' KB');
  const STATUS = {
    in_review: ['In review', 'blue'], changes: ['Changes requested', 'amber'], approved: ['Approved', 'green'], empty: ['No cut yet', 'grey'],
    pending: ['Pending', 'grey'], open: ['Open', 'blue'], resolved: ['Resolved', 'green'],
  };
  const badge = (s) => { const [l, c] = STATUS[s] || [s, 'grey']; return `<span class="badge ${c}">${esc(l)}</span>`; };
  const PRI = { high: ['High', 'red'], medium: ['Medium', 'amber'], low: ['Low', 'grey'] };
  const pri = (p) => { const [l, c] = PRI[p] || PRI.medium; return `<span class="pill ${c}">${l}</span>`; };
  const fmtText = (t, p) => {
    let h = esc(t).replace(/\n/g, '<br>');
    if (p) h = h.replace(/@([\p{L}][\p{L}.'-]*)/gu, '<b class="mention">@$1</b>');
    return h;
  };
  // In the Android and iPhone apps a web download goes nowhere, so the file is saved to the
  // app's cache and handed to the system share sheet (Save to Files, Drive, Mail, ...).
  async function nativeSave(name, text) {
    const { Filesystem, Share } = window.Capacitor.Plugins;
    const { uri } = await Filesystem.writeFile({ path: name, data: text, directory: 'CACHE', encoding: 'utf8' });
    try { await Share.share({ title: name, files: [uri], dialogTitle: `Save ${name}` }); }
    catch (e) { if (!/cancel/i.test(String(e && e.message))) throw e; }
  }
  function download(name, text, type) {
    const C = window.Capacitor;
    if (C && C.isNativePlatform && C.isNativePlatform() && C.Plugins && C.Plugins.Filesystem && C.Plugins.Share) {
      nativeSave(name, text).catch(() => toast('Could not save the file. Try again.', 'error'));
      return;
    }
    const a = document.createElement('a');
    a.href = URL.createObjectURL(new Blob([text], { type: type || 'text/plain' }));
    a.download = name; document.body.appendChild(a); a.click(); a.remove();
    setTimeout(() => URL.revokeObjectURL(a.href), 2000);
  }
  async function copy(text) {
    try { await navigator.clipboard.writeText(text); toast('Copied to clipboard'); }
    catch (e) {
      const ta = document.createElement('textarea'); ta.value = text; document.body.appendChild(ta); ta.select();
      try { document.execCommand('copy'); toast('Copied to clipboard'); } catch (_) { toast('Copy failed. Select the text and copy it manually.', 'error'); }
      ta.remove();
    }
  }

  const I = {
    logo: '<svg viewBox="0 0 24 24" fill="none"><rect x="2" y="2" width="20" height="20" rx="6" fill="currentColor"/><path d="M8 7.5v9l8-4.5-8-4.5z" fill="#fff"/></svg>',
    folder: '<path d="M3 7a2 2 0 0 1 2-2h4l2 2h8a2 2 0 0 1 2 2v8a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2z"/>',
    play: '<path d="M7 5v14l11-7z" fill="currentColor" stroke="none"/>',
    pause: '<path d="M7 5h3v14H7zM14 5h3v14h-3z" fill="currentColor" stroke="none"/>',
    prev: '<path d="M18 6v12l-8-6zM6 6v12"/>', next: '<path d="M6 6v12l8-6zM18 6v12"/>',
    film: '<rect x="3" y="4" width="18" height="16" rx="2"/><path d="M7 4v16M17 4v16M3 9h4M3 15h4M17 9h4M17 15h4"/>',
    check: '<path d="M5 12l5 5 9-10"/>', checks: '<path d="M3 12l4 4 7-8M11 16l1 1 9-10"/>',
    list: '<path d="M9 6h11M9 12h11M9 18h11M4 6h.01M4 12h.01M4 18h.01"/>',
    layers: '<path d="M12 3l9 5-9 5-9-5z"/><path d="M3 13l9 5 9-5"/>',
    users: '<circle cx="9" cy="8" r="3.5"/><path d="M2.5 20c.8-3.5 3.4-5.5 6.5-5.5s5.7 2 6.5 5.5M16 4.5a3.5 3.5 0 0 1 0 7M18 14.5c2 .6 3.2 2.6 3.5 5.5"/>',
    bell: '<path d="M6 16V11a6 6 0 1 1 12 0v5l1.5 2h-15zM10 20a2 2 0 0 0 4 0"/>',
    gear: '<circle cx="12" cy="12" r="3"/><path d="M19.4 15a1.7 1.7 0 0 0 .3 1.8l.1.1a2 2 0 1 1-2.8 2.8l-.1-.1a1.7 1.7 0 0 0-1.8-.3 1.7 1.7 0 0 0-1 1.5V21a2 2 0 1 1-4 0v-.1a1.7 1.7 0 0 0-1.1-1.5 1.7 1.7 0 0 0-1.8.3l-.1.1a2 2 0 1 1-2.8-2.8l.1-.1a1.7 1.7 0 0 0 .3-1.8 1.7 1.7 0 0 0-1.5-1H3a2 2 0 1 1 0-4h.1a1.7 1.7 0 0 0 1.5-1.1 1.7 1.7 0 0 0-.3-1.8l-.1-.1a2 2 0 1 1 2.8-2.8l.1.1a1.7 1.7 0 0 0 1.8.3H9a1.7 1.7 0 0 0 1-1.5V3a2 2 0 1 1 4 0v.1a1.7 1.7 0 0 0 1 1.5 1.7 1.7 0 0 0 1.8-.3l.1-.1a2 2 0 1 1 2.8 2.8l-.1.1a1.7 1.7 0 0 0-.3 1.8V9a1.7 1.7 0 0 0 1.5 1H21a2 2 0 1 1 0 4h-.1a1.7 1.7 0 0 0-1.5 1z"/>',
    home: '<path d="M3 11l9-7 9 7v9a1 1 0 0 1-1 1h-5v-6H9v6H4a1 1 0 0 1-1-1z"/>',
    upload: '<path d="M12 16V4M7 9l5-5 5 5M4 16v3a1 1 0 0 0 1 1h14a1 1 0 0 0 1-1v-3"/>',
    share: '<path d="M10 14a4 4 0 0 0 5.7 0l3-3a4 4 0 0 0-5.7-5.7l-1 1M14 10a4 4 0 0 0-5.7 0l-3 3a4 4 0 0 0 5.7 5.7l1-1"/>',
    search: '<circle cx="11" cy="11" r="7"/><path d="M20 20l-4-4"/>',
    plus: '<path d="M12 5v14M5 12h14"/>', x: '<path d="M6 6l12 12M18 6L6 18"/>',
    pen: '<path d="M4 20l4-1 11-11-3-3L5 16z"/>', arrow: '<path d="M5 19L19 5M10 5h9v9"/>', rect: '<rect x="4" y="6" width="16" height="12" rx="1"/>', ellipse: '<ellipse cx="12" cy="12" rx="9" ry="6"/>',
    undo: '<path d="M9 14L4 9l5-5M4 9h10a6 6 0 0 1 0 12h-3"/>', trash: '<path d="M4 7h16M9 7V4h6v3M6 7l1 13h10l1-13"/>',
    loop: '<path d="M17 2l4 4-4 4M3 11V9a3 3 0 0 1 3-3h15M7 22l-4-4 4-4M21 13v2a3 3 0 0 1-3 3H3"/>',
    vol: '<path d="M4 9v6h4l5 4V5L8 9zM16 9a4 4 0 0 1 0 6"/>', mute: '<path d="M4 9v6h4l5 4V5L8 9zM17 9l4 6M21 9l-4 6"/>',
    full: '<path d="M4 9V4h5M20 9V4h-5M4 15v5h5M20 15v5h-5"/>', eye: '<path d="M2 12s3.5-7 10-7 10 7 10 7-3.5 7-10 7S2 12 2 12z"/><circle cx="12" cy="12" r="3"/>',
    msg: '<path d="M4 5h16v11H9l-5 4z"/>', compare: '<rect x="3" y="5" width="8" height="14" rx="1"/><rect x="13" y="5" width="8" height="14" rx="1"/>',
    menu: '<path d="M4 6h16M4 12h16M4 18h16"/>', dots: '<circle cx="5" cy="12" r="1.5"/><circle cx="12" cy="12" r="1.5"/><circle cx="19" cy="12" r="1.5"/>',
    download: '<path d="M12 4v12M7 11l5 5 5-5M4 20h16"/>', logout: '<path d="M15 4h4a1 1 0 0 1 1 1v14a1 1 0 0 1-1 1h-4M10 16l-4-4 4-4M6 12h11"/>',
    help: '<circle cx="12" cy="12" r="9"/><path d="M9.5 9.5a2.5 2.5 0 1 1 3.5 2.3c-.6.3-1 .8-1 1.5V14M12 17h.01"/>',
    link: '<path d="M10 14a4 4 0 0 0 5.7 0l3-3a4 4 0 0 0-5.7-5.7l-1 1M14 10a4 4 0 0 0-5.7 0l-3 3a4 4 0 0 0 5.7 5.7l1-1"/>',
    cc: '<rect x="3" y="5" width="18" height="14" rx="2"/><path d="M10.5 10.5a2 2 0 1 0 0 3M17 10.5a2 2 0 1 0 0 3"/>',
    clock: '<circle cx="12" cy="12" r="9"/><path d="M12 7v5l3 2"/>', flag: '<path d="M5 21V4h11l-2 4 2 4H5"/>',
  };
  const ic = (n, cls) => n === 'logo' ? `<span class="logo-ic ${cls || ''}">${I.logo}</span>` : `<svg class="ic ${cls || ''}" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${I[n] || ''}</svg>`;

  /* ---------------- thumbnails ---------------- */
  const thumbCache = {};
  function thumbSrc(v) {
    if (!v) return '';
    if (v.thumb) return v.thumb;
    if (v.source.type !== 'demo') return '';
    if (thumbCache[v.id]) return thumbCache[v.id];
    const p = CF.createPlayer(v);
    p.seekFrame(Math.min(p.totalFrames - 1, Math.round(v.fps * (v.source.variant === 4 ? 7 : 2.6))));
    const c = document.createElement('canvas'); c.width = 320; c.height = 180;
    c.getContext('2d').drawImage(p.canvas, 0, 0, 320, 180);
    thumbCache[v.id] = c.toDataURL('image/jpeg', 0.75);
    p.destroy();
    return thumbCache[v.id];
  }
  const thumb = (v, cls) => { const s = thumbSrc(v); return s ? `<img class="thumb ${cls || ''}" src="${s}" alt="">` : `<span class="thumb ph ${cls || ''}">${ic('film')}</span>`; };

  /* ---------------- toast, modal, confirm ---------------- */
  function toast(msg, type) {
    let box = $('#toasts');
    if (!box) { box = document.createElement('div'); box.id = 'toasts'; box.setAttribute('role', 'status'); box.setAttribute('aria-live', 'polite'); document.body.appendChild(box); }
    const t = document.createElement('div'); t.className = 'toast ' + (type || ''); t.textContent = msg;
    box.appendChild(t);
    setTimeout(() => { t.classList.add('out'); setTimeout(() => t.remove(), 300); }, 2800);
  }
  function modal(html, { wide, onMount, onClose } = {}) {
    const d = document.createElement('dialog');
    d.className = 'modal' + (wide ? ' wide' : '');
    d.innerHTML = html;
    document.body.appendChild(d);
    d.addEventListener('click', (e) => {
      if (e.target === d || e.target.closest('[data-close]')) d.close();
    });
    d.addEventListener('close', () => { onClose && onClose(); d.remove(); });
    d.showModal();
    onMount && onMount(d);
    const f = d.querySelector('[autofocus]'); if (f) f.focus();
    return d;
  }
  function confirmBox(title, body, ok = 'Confirm', danger) {
    return new Promise((res) => {
      let answer = false;
      const d = modal(`<form method="dialog" class="mbody"><h2>${esc(title)}</h2><p class="muted">${body}</p>
        <div class="mfoot"><button class="btn" value="no" data-close type="button">Cancel</button><button class="btn ${danger ? 'danger' : 'primary'}" value="yes" autofocus>${esc(ok)}</button></div></form>`,
      { onClose: () => res(answer) });
      d.querySelector('form').addEventListener('submit', () => { answer = true; });
    });
  }

  /* ---------------- shell ---------------- */
  function shell(content, { project, active, crumbs } = {}) {
    const me = S.me();
    const unread = S.unreadCount(me.id);
    const tasks = S.openTaskCount(me.id);
    const nav = (href, icon, label, key, extra) => `<a href="${href}" class="nav-item ${active === key ? 'on' : ''}" ${active === key ? 'aria-current="page"' : ''}>${ic(icon)}<span>${label}</span>${extra || ''}</a>`;
    let proj = '';
    if (project) {
      const open = project.comments.filter((c) => c.status === 'open').length;
      const pid = project.id;
      proj = `<div class="nav-label" title="${esc(project.name)}">${esc(project.name)}</div>
        ${nav(`#/p/${pid}`, 'home', 'Overview', 'overview')}
        ${nav(`#/p/${pid}/review`, 'film', 'Review', 'review')}
        ${nav(`#/p/${pid}/checklist`, 'checks', 'Edit checklist', 'checklist', open ? `<b class="count">${open}</b>` : '')}
        ${nav(`#/p/${pid}/versions`, 'layers', 'Versions', 'versions', `<b class="count soft">${project.versions.length}</b>`)}
        ${nav(`#/p/${pid}/approvals`, 'flag', 'Approvals', 'approvals')}
        ${nav(`#/p/${pid}/team`, 'users', 'Team', 'team')}`;
    }
    const crumbHtml = (crumbs || []).map((c, i, a) => i < a.length - 1 && c[1] ? `<a href="${c[1]}">${esc(c[0])}</a><span class="sep">/</span>` : `<span class="cur">${esc(c[0])}</span>`).join('');
    return `<div class="app">
      <aside class="side" id="side">
        <a class="brand" href="#/projects">${ic('logo')}<span>CutFlow</span></a>
        <div class="ws"><span class="ws-ic">${esc(initials(me.name))}</span><div><b>${esc(me.name.split(' ')[0])}'s studio</b><small>${S.projectsFor(me.id).length} projects</small></div></div>
        <nav class="nav" aria-label="Main">
          <div class="nav-label">Workspace</div>
          ${nav('#/projects', 'folder', 'Projects', 'projects')}
          ${nav('#/tasks', 'checks', 'My tasks', 'tasks', tasks ? `<b class="count">${tasks}</b>` : '')}
          ${nav('#/notifications', 'bell', 'Notifications', 'notifications', unread ? `<b class="count">${unread}</b>` : '')}
          ${proj}
        </nav>
        <div class="side-foot">
          ${nav('#/settings', 'gear', 'Settings', 'settings')}
          <button class="nav-item" data-act="shortcuts" type="button">${ic('help')}<span>Shortcuts &amp; help</span></button>
          <div class="me-card">${avatar(me)}<div><b>${esc(me.name)}</b><small>@${esc(me.username)}</small></div></div>
        </div>
      </aside>
      <div class="scrim" data-act="closeSide"></div>
      <div class="main">
        <header class="top">
          <button class="icon-btn only-m" data-act="openSide" type="button" aria-label="Open menu">${ic('menu')}</button>
          <div class="crumbs">${crumbHtml}</div>
          <div class="search">${ic('search')}<input id="gsearch" type="search" placeholder="Search projects and comments" aria-label="Search projects and comments" autocomplete="off"><div class="search-res" id="gsearch-res" hidden></div></div>
          <a class="icon-btn bell" href="#/notifications" aria-label="Notifications${unread ? `, ${unread} unread` : ''}">${ic('bell')}${unread ? `<i class="dot"></i>` : ''}</a>
          <div class="menu-wrap"><button class="av-btn" data-act="userMenu" type="button" aria-haspopup="menu" aria-label="Account menu">${avatar(me)}</button></div>
        </header>
        <main id="view" class="view" tabindex="-1">${content}</main>
      </div>
    </div>`;
  }

  /* ---------------- router ---------------- */
  const routes = [];
  let current = null;
  const Router = {
    add(re, fn, opts) { routes.push({ re, fn, opts: opts || {} }); },
    go(h) { if (location.hash === h) Router.render(); else location.hash = h; },
    parse() {
      const raw = location.hash || '#/projects';
      const [path, qs] = raw.split('?');
      return { path, query: new URLSearchParams(qs || '') };
    },
    render() {
      const { path, query } = Router.parse();
      if (current && current.cleanup) current.cleanup();
      current = null;
      closeMenus();
      document.body.classList.remove('side-open');
      const me = S.me();
      const r = routes.find((x) => x.re.test(path));
      if (!r) { location.replace('#/projects'); return; }
      if (!r.opts.public && !me) { sessionStorage.setItem('cutflow.after', location.hash); location.replace('#/login'); return; }
      if (me && !me.guest && !me.pw && !r.opts.public) { location.replace('#/activate'); return; }
      if (me && me.guest && !r.opts.public) {
        const back = sessionStorage.getItem('cutflow.guestLink');
        if (back) { location.replace(back); return; }
        S.signOut(); location.replace('#/login'); return;
      }
      const m = path.match(r.re);
      const ctx = { params: m.slice(1), query, me };
      current = r.fn(ctx) || {};
      if (CF.decorate) CF.decorate(current, ctx, path); // a design page may rework the markup (cinema.html)
      const app = $('#root');
      if (current.html != null) {
        app.innerHTML = current.html;
      }
      current.mount && current.mount();
      window.scrollTo(0, 0);
      const v = $('#view'); if (v && !current.noFocus) v.focus({ preventScroll: true });
      document.title = (current.title ? current.title + ' · ' : '') + 'CutFlow';
    },
    refresh() {
      if (!current) return;
      if (current.refresh) current.refresh();
      else Router.render();
    },
    current: () => current,
  };
  window.addEventListener('hashchange', Router.render);
  S.subscribe(() => {
    // If the signed-in user disappeared (sign out / reset), go to login
    if (!S.me()) { const { path } = Router.parse(); const r = routes.find((x) => x.re.test(path)); if (!r || !r.opts.public) { location.hash = '#/login'; return; } }
    Router.refresh();
  });

  /* ---------------- event delegation ---------------- */
  const actions = {};
  const forms = {};
  document.addEventListener('click', (e) => {
    const el = e.target.closest('[data-act]');
    if (!el) {
      closeMenus(e);
      return;
    }
    const name = el.dataset.act;
    const local = current && current.actions && current.actions[name];
    const fn = local || actions[name];
    if (fn) { if (el.tagName === 'A' || el.tagName === 'BUTTON') e.preventDefault(); fn(el, e); }
  });
  document.addEventListener('change', (e) => {
    const el = e.target.closest('[data-change]');
    if (!el) return;
    const fn = (current && current.actions && current.actions[el.dataset.change]) || actions[el.dataset.change];
    if (fn) fn(el, e);
  });
  document.addEventListener('submit', (e) => {
    const f = e.target.closest('form[data-form]');
    if (!f) return;
    e.preventDefault();
    const fn = (current && current.forms && current.forms[f.dataset.form]) || forms[f.dataset.form];
    if (fn) fn(f, Object.fromEntries(new FormData(f).entries()), e);
  });
  function closeMenus(e) {
    $$('.popmenu').forEach((m) => { if (!e || !m.contains(e.target)) m.remove(); });
    if (e && !e.target.closest('.search')) { const r = $('#gsearch-res'); if (r) r.hidden = true; }
  }
  function popmenu(anchor, html) {
    closeMenus();
    const m = document.createElement('div'); m.className = 'popmenu'; m.setAttribute('role', 'menu'); m.innerHTML = html;
    document.body.appendChild(m);
    const r = anchor.getBoundingClientRect();
    m.style.top = Math.min(window.innerHeight - m.offsetHeight - 8, r.bottom + 6) + 'px';
    m.style.left = Math.max(8, Math.min(window.innerWidth - m.offsetWidth - 8, r.right - m.offsetWidth)) + 'px';
    return m;
  }

  actions.openSide = () => document.body.classList.add('side-open');
  actions.closeSide = () => document.body.classList.remove('side-open');
  actions.userMenu = (el, e) => {
    e.stopPropagation();
    const me = S.me();
    popmenu(el, `<div class="pm-head">${avatar(me)}<div><b>${esc(me.name)}</b><small>@${esc(me.username)}</small></div></div>
      <a href="#/tasks" role="menuitem">${ic('checks')} My tasks</a>
      <a href="#/settings" role="menuitem">${ic('gear')} Settings and password</a>
      <div class="pm-label">Design</div>
      ${[['index.html', 'Edit bay', CF.bay], ['classic.html', 'Classic', !CF.charts && !CF.cinema && !CF.bay], ['neon.html', 'Neon', CF.charts], ['cinema.html', 'Cinema', CF.cinema]].map(([f, l, on]) => `<a href="${f}#/projects" role="menuitem" ${on ? 'aria-current="true"' : ''}>${ic(on ? 'check' : 'layers')} ${l}</a>`).join('')}
      <hr><button role="menuitem" data-act="switchAccount" type="button">${ic('users')} Switch account</button>
      <button role="menuitem" data-act="signOut" type="button">${ic('logout')} Sign out</button>`);
  };
  actions.switchAccount = () => { closeMenus(); S.signOut(); location.hash = '#/login'; toast('Signed out. Sign in with another account.'); };
  actions.signOut = () => { closeMenus(); S.signOut(); location.hash = '#/login'; };
  actions.shortcuts = () => modal(`<div class="mbody"><h2>Keyboard shortcuts</h2>
    <table class="kbd-table"><tbody>
    <tr><td><kbd>Space</kbd> or <kbd>K</kbd></td><td>Play or pause</td></tr>
    <tr><td><kbd>←</kbd> <kbd>→</kbd></td><td>Step one frame</td></tr>
    <tr><td><kbd>Shift</kbd> + <kbd>←</kbd> <kbd>→</kbd></td><td>Jump one second</td></tr>
    <tr><td><kbd>J</kbd> <kbd>L</kbd></td><td>Back or forward five seconds</td></tr>
    <tr><td><kbd>Home</kbd> <kbd>End</kbd></td><td>First or last frame</td></tr>
    <tr><td><kbd>[</kbd> <kbd>]</kbd></td><td>Previous or next comment</td></tr>
    <tr><td><kbd>C</kbd></td><td>Write a comment on this frame</td></tr>
    <tr><td><kbd>I</kbd> <kbd>O</kbd></td><td>Start or end a range for your comment</td></tr>
    <tr><td><kbd>X</kbd></td><td>Clear the range</td></tr>
    <tr><td><kbd>A</kbd></td><td>Draw on the frame</td></tr>
    <tr><td><kbd>Ctrl</kbd> + <kbd>Enter</kbd></td><td>Post comment</td></tr>
    <tr><td><kbd>Esc</kbd></td><td>Cancel drawing or close</td></tr>
    </tbody></table>
    <p class="muted small">CutFlow keeps your projects and uploaded videos in this browser (local storage and IndexedDB). Nothing is sent to a server.</p>
    <div class="mfoot"><button class="btn primary" data-close type="button">Done</button></div></div>`);

  /* global search */
  document.addEventListener('input', (e) => {
    if (e.target.id !== 'gsearch') return;
    const q = e.target.value.trim().toLowerCase();
    const box = $('#gsearch-res');
    if (!q) { box.hidden = true; return; }
    const me = S.me();
    const ps = S.projectsFor(me.id);
    const pr = ps.filter((p) => (p.name + ' ' + p.client).toLowerCase().includes(q)).slice(0, 5);
    const cs = [];
    ps.forEach((p) => p.comments.forEach((c) => { if (c.text.toLowerCase().includes(q)) cs.push([p, c]); }));
    const v = (p, c) => S.version(p, c.versionId);
    box.innerHTML = (pr.length ? '<div class="pm-label">Projects</div>' + pr.map((p) => `<a href="#/p/${p.id}">${ic('folder')}<span>${esc(p.name)}<small>${esc(p.client)}</small></span></a>`).join('') : '') +
      (cs.length ? '<div class="pm-label">Comments</div>' + cs.slice(0, 8).map(([p, c]) => `<a href="#/p/${p.id}/review/${c.versionId}?c=${c.id}">${ic('msg')}<span>${esc(CF.clip(c.text, 60))}<small>${esc(p.name)} · V${v(p, c).n} · ${CF.tc(c.frame, v(p, c).fps)}</small></span></a>`).join('') : '') ||
      '<p class="muted small pad">No matches</p>';
    box.hidden = false;
  });
  document.addEventListener('click', (e) => {
    if (e.target.closest('#gsearch-res a')) { const r = $('#gsearch-res'); if (r) r.hidden = true; }
  });

  Object.assign(CF, { $, $$, esc, avatar, avStack, rel, fmtDate, fmtDue, fmtDur, fmtSize, badge, pri, fmtText, download, copy, ic, thumb, thumbSrc, toast, modal, confirm: confirmBox, shell, Router, actions, forms, popmenu, closeMenus, initials, STATUS, icons: I });
})();
