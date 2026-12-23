/* CutFlow – pages: sign in, projects, overview, upload, checklist, versions, approvals, team, notifications, settings. */
(function () {
  'use strict';
  const CF = window.CF;
  const S = CF.Store;
  const { $, $$, esc, avatar, avStack, rel, fmtDate, fmtDue, fmtDur, fmtSize, badge, pri, fmtText, download, copy, ic, thumb, toast, modal, shell, Router } = CF;
  const R = Router;

  const needProject = (pid) => {
    const p = S.project(pid);
    const me = S.me();
    if (!p || !S.role(p, me.id)) { setTimeout(() => { toast('That project was not found or you are not a member.', 'error'); location.replace('#/projects'); }); return null; }
    return p;
  };
  const sIc = (name) => (CF.charts ? `<span class="s-ic">${ic(name)}</span>` : ''); // tile icons, new design only
  const openCount = (p, vid) => p.comments.filter((c) => c.status === 'open' && (!vid || c.versionId === vid)).length;
  const reviewers = (p) => p.members.filter((m) => m.role !== 'Owner').map((m) => m.userId);
  const empty = (icon, title, body, actionsHtml) => `<div class="empty">${ic(icon, 'big')}<h3>${title}</h3><p class="muted">${body}</p>${actionsHtml || ''}</div>`;

  /* =================== Sign in / create account / set password =================== */
  const heroHtml = `<section class="auth-hero">
          <h2>Feedback, pinned to the frame.</h2>
          <div class="hero-3d"><div class="hero-tilt"><div class="hero-card">
            <div class="hero-frame"><canvas id="hero-c" width="640" height="360"></canvas>
              <div class="hero-pin" style="left:62%;top:30%"><span class="av xs" style="--c:#F97316">AR</span><span>Arrow sweeps left too early</span><b>00:00:05:05</b></div>
            </div>
            <div class="hero-bar"><i style="width:34%"></i><b style="left:17%"></b><b style="left:34%" class="hi"></b><b style="left:65%"></b></div>
          </div>
          ${CF.charts ? `<div class="hero-layers" aria-hidden="true">
            <svg viewBox="0 0 120 70"><path d="M8 54L24 40 38 47 54 24 70 36 88 16 112 28V62H8Z" fill="#B454F0" opacity=".25"/><path d="M8 54L24 40 38 47 54 24 70 36 88 16 112 28" fill="none" stroke="#C97BFF" stroke-width="2"/></svg>
            <svg viewBox="0 0 120 70"><g fill="none" stroke-width="8"><circle cx="60" cy="35" r="21" stroke="#123B4A"/><circle cx="60" cy="35" r="21" stroke="#35D6F0" stroke-dasharray="95 132" stroke-linecap="round" transform="rotate(-90 60 35)"/></g></svg>
            <svg viewBox="0 0 120 70"><g fill="#F472B6"><rect x="16" y="36" width="10" height="26" rx="2"/><rect x="36" y="22" width="10" height="40" rx="2"/><rect x="56" y="30" width="10" height="32" rx="2"/><rect x="76" y="12" width="10" height="50" rx="2"/><rect x="96" y="26" width="10" height="36" rx="2"/></g></svg>
          </div>` : ''}</div></div>
          <ul class="hero-list">
            <li>${ic('check')} Every comment belongs to an exact frame and version</li>
            <li>${ic('check')} Everyone gets their own account and task list</li>
            <li>${ic('check')} Clients approve section by section and sign off</li>
          </ul>
        </section>`;
  const drawHero = () => {
    const c = $('#hero-c'); if (!c) return;
    const p = CF.createPlayer({ id: 'hero', n: 3, fps: 24, duration: 30, source: { type: 'demo', variant: 3 } });
    p.seekFrame(130); c.getContext('2d').drawImage(p.canvas, 0, 0, 640, 360); p.destroy();
  };
  const afterSignIn = () => {
    const after = sessionStorage.getItem('cutflow.after'); sessionStorage.removeItem('cutflow.after');
    location.hash = after && !/^#\/(login|activate)/.test(after) ? after : '#/projects';
  };
  const busy = (f, on) => { const b = f.querySelector('button.primary'); if (b) { b.disabled = on; b.dataset.label = b.dataset.label || b.textContent; b.textContent = on ? 'Please wait…' : b.dataset.label; } };
  const formErr = (f, msg) => { let e = f.querySelector('.form-err'); if (!e) { e = document.createElement('p'); e.className = 'form-err'; e.setAttribute('role', 'alert'); const btn = f.querySelector('button.primary'); let at = btn; while (at && at.parentElement !== f) at = at.parentElement; f.insertBefore(e, at || null); } e.textContent = msg; e.hidden = !msg; };
  const pwField = (name, label, auto, extra) => `<label class="field"><span>${label}</span><div class="pw-wrap"><input name="${name}" type="password" required autocomplete="${auto}" ${extra || ''}><button type="button" class="pw-eye" data-act="togglePw" aria-label="Show password">${ic('eye')}</button></div></label>`;
  CF.actions.togglePw = (el) => { const i = el.previousElementSibling; const show = i.type === 'password'; i.type = show ? 'text' : 'password'; el.setAttribute('aria-label', show ? 'Hide password' : 'Show password'); el.classList.toggle('on', show); };

  R.add(/^#\/login$/, (ctx) => {
    if (S.me() && !S.me().guest && S.me().pw) { setTimeout(() => location.replace('#/projects')); return { html: '' }; }
    if (S.me() && !S.me().guest && !S.me().pw) { setTimeout(() => location.replace('#/activate')); return { html: '' }; }
    const mode = ctx.query.get('m') === 'new' ? 'new' : 'in';
    const pre = ctx.query.get('u') || '';
    const known = Object.values(S.state.users).filter((u) => !u.guest && u.pw).sort((a, b) => a.name.localeCompare(b.name)).slice(0, 8);
    return {
      title: mode === 'new' ? 'Create account' : 'Sign in',
      html: `<div class="auth">
        <section class="auth-form">
          <a class="brand" href="#/login">${ic('logo')}<span>CutFlow</span></a>
          <div class="auth-inner">
            <div class="tabs auth-tabs" role="tablist"><a role="tab" href="#/login" aria-selected="${mode === 'in'}">Sign in</a><a role="tab" href="#/login?m=new" aria-selected="${mode === 'new'}">Create account</a></div>
            ${mode === 'in' ? `
            <h1>Welcome back</h1>
            <p class="muted">Sign in to review cuts and see your tasks.</p>
            <form data-form="signin" class="stack" novalidate>
              <label class="field"><span>Username or email</span><input name="login" required autocomplete="username" autocapitalize="none" spellcheck="false" value="${esc(pre)}" ${pre ? '' : 'autofocus'}></label>
              ${pwField('password', 'Password', 'current-password', pre ? 'autofocus' : '')}
              <label class="check small"><input type="checkbox" name="remember"> Keep me signed in on this browser</label>
              <button class="btn primary block">Sign in</button>
            </form>
            ${known.length ? `<div class="or"><span>accounts on this browser</span></div><div class="known chips">${known.map((u) => `<a class="known-chip" href="#/login?u=${encodeURIComponent(u.username)}">${avatar(u, 'xs')} ${esc(u.name)} <small>@${esc(u.username)}</small></a>`).join('')}</div>` : ''}
            <p class="muted small">Invited to a project? Sign in with the username you were given and you will be asked to choose a password.</p>` : `
            <h1>Create your account</h1>
            <p class="muted">Each person gets their own login, projects and task list.</p>
            <form data-form="signup" class="stack" novalidate>
              <label class="field"><span>Full name</span><input name="name" required autocomplete="name" autofocus maxlength="60"></label>
              <label class="field"><span>Username</span><input name="username" required autocomplete="username" autocapitalize="none" spellcheck="false" maxlength="24" placeholder="e.g. rohit.k"><small class="muted">3–24 characters: letters, numbers, dots, dashes, underscores. Must be unique.</small></label>
              <label class="field"><span>Email (optional)</span><input name="email" type="email" autocomplete="email"></label>
              ${pwField('password', 'Password', 'new-password', 'minlength="8"')}
              ${pwField('password2', 'Confirm password', 'new-password')}
              <label class="check small"><input type="checkbox" name="sample" checked> Add a sample project to explore</label>
              <label class="check small"><input type="checkbox" name="remember"> Keep me signed in on this browser</label>
              <button class="btn primary block">Create account</button>
            </form>`}
            <p class="note">${ic('help')} Accounts and projects are saved in this browser only. Passwords are stored as salted hashes, never as plain text, and each browser tab can be signed in as a different person.</p>
          </div>
        </section>
        ${heroHtml}
      </div>`,
      mount: drawHero,
      forms: {
        async signin(f, d) {
          formErr(f, '');
          if (!d.login.trim() || !d.password) { formErr(f, 'Enter your username and password.'); return; }
          busy(f, true);
          try {
            const u = await S.signIn({ login: d.login, password: d.password, remember: !!d.remember });
            toast('Signed in as ' + u.name); afterSignIn();
          } catch (e) {
            busy(f, false);
            if (e.code === 'activate') { sessionStorage.setItem('cutflow.activate', e.user.id); sessionStorage.setItem('cutflow.remember', d.remember ? '1' : ''); location.hash = '#/activate'; return; }
            formErr(f, e.message); f.password.select();
          }
        },
        async signup(f, d) {
          formErr(f, '');
          if (!d.name.trim()) { formErr(f, 'Enter your name.'); return; }
          if (d.password !== d.password2) { formErr(f, 'The passwords do not match.'); return; }
          busy(f, true);
          try {
            const u = await S.signUp({ name: d.name.trim(), username: d.username, email: d.email.trim(), password: d.password, sample: !!d.sample, remember: !!d.remember });
            toast(`Welcome, ${u.name.split(' ')[0]}! Your username is @${u.username}`); afterSignIn();
          } catch (e) { busy(f, false); formErr(f, e.message); }
        },
      },
    };
  }, { public: true });

  R.add(/^#\/activate$/, () => {
    const cur = S.me();
    const id = (cur && !cur.guest && !cur.pw && cur.id) || sessionStorage.getItem('cutflow.activate');
    const u = id && S.state.users[id];
    if (!u || u.pw) { setTimeout(() => location.replace('#/login')); return { html: '' }; }
    const inviter = Object.values(S.state.projects).find((p) => p.members.some((m) => m.userId === u.id));
    return {
      title: 'Set your password',
      html: `<div class="auth"><section class="auth-form"><a class="brand" href="#/login">${ic('logo')}<span>CutFlow</span></a>
        <div class="auth-inner">
          <h1>Set your password</h1>
          <p class="muted">${cur ? 'CutFlow now protects every account with a password.' : `You were added to ${inviter ? `<b>${esc(inviter.name)}</b>` : 'a project'} as <b>@${esc(u.username)}</b>.`} Choose a password to ${cur ? 'keep using' : 'activate'} your account.</p>
          <form data-form="activate" class="stack" novalidate>
            <div class="row">${avatar(u)}<div><b>${esc(u.name)}</b><small class="muted block">@${esc(u.username)}</small></div></div>
            <label class="field"><span>Your name</span><input name="name" value="${esc(u.name)}" required maxlength="60"></label>
            ${pwField('password', 'New password', 'new-password', 'autofocus minlength="8"')}
            ${pwField('password2', 'Confirm password', 'new-password')}
            <button class="btn primary block">Save password and continue</button>
            <a class="btn ghost block" href="#/login" data-act="notMe">This isn’t me</a>
          </form>
        </div></section>${heroHtml}</div>`,
      mount: drawHero,
      forms: {
        async activate(f, d) {
          formErr(f, '');
          if (d.password !== d.password2) { formErr(f, 'The passwords do not match.'); return; }
          busy(f, true);
          try {
            await S.activate(u.id, d.password, { remember: !!sessionStorage.getItem('cutflow.remember') || !!localStorage.getItem('cutflow.me'), name: d.name.trim() });
            sessionStorage.removeItem('cutflow.activate'); sessionStorage.removeItem('cutflow.remember');
            toast('Password saved'); afterSignIn();
          } catch (e) { busy(f, false); formErr(f, e.message); }
        },
      },
      actions: { notMe() { sessionStorage.removeItem('cutflow.activate'); if (S.me()) S.signOut(); location.hash = '#/login'; } },
    };
  }, { public: true });

  /* =================== My tasks =================== */
  R.add(/^#\/tasks$/, (ctx) => {
    const me = ctx.me;
    const tab = ctx.query.get('t') || 'open';
    const all = S.tasksFor(me.id);
    const mine = [];
    S.projectsFor(me.id).forEach((p) => p.comments.forEach((c) => { if (c.authorId === me.id && c.assigneeId && c.assigneeId !== me.id) mine.push({ p, c, v: S.version(p, c.versionId) }); }));
    const list = (tab === 'sent' ? mine : all.filter((t) => (tab === 'done' ? t.c.status === 'resolved' : t.c.status === 'open')))
      .sort((a, b) => ({ high: 0, medium: 1, low: 2 }[a.c.priority] - { high: 0, medium: 1, low: 2 }[b.c.priority]) || b.c.createdAt - a.c.createdAt);
    const byProject = {};
    list.forEach((t) => { (byProject[t.p.id] = byProject[t.p.id] || []).push(t); });
    const openN = all.filter((t) => t.c.status === 'open').length, doneN = all.length - openN;
    const high = all.filter((t) => t.c.status === 'open' && t.c.priority === 'high').length;
    return {
      title: 'My tasks',
      html: shell(`
        <div class="page-head"><div><h1>My tasks</h1><p class="muted">Comments assigned to you, @${esc(me.username)} · ${openN} open${high ? ` · <span class="danger-t">${high} high priority</span>` : ''}</p></div></div>
        <div class="stats">
          <div class="stat violet-a">${sIc('checks')}<small>Open</small><b>${openN}</b><span>assigned to you</span></div>
          <div class="stat amber-a">${sIc('flag')}<small>High priority</small><b>${high}</b><span>open</span></div>
          <div class="stat green-a">${sIc('check')}<small>Done</small><b>${doneN}</b><span>resolved</span></div>
          <div class="stat cyan-a">${sIc('users')}<small>Assigned by you</small><b>${mine.filter((t) => t.c.status === 'open').length}</b><span>still open</span></div>
        </div>
        <div class="chips mb">${[['open', 'To do', openN], ['done', 'Done', doneN], ['sent', 'Assigned by me', mine.length]].map(([k, l, n]) => `<a class="chip ${tab === k ? 'on' : ''}" href="#/tasks?t=${k}">${l} <b>${n}</b></a>`).join('')}</div>
        ${list.length ? Object.keys(byProject).map((pid) => {
          const p = S.project(pid);
          const canRes = S.can(p, me.id, 'resolve') || tab !== 'sent';
          return `<div class="card flush mb"><div class="card-head pad"><h2><a href="#/p/${p.id}">${esc(p.name)}</a> <small class="muted">${esc(p.client || '')}</small></h2><a class="btn sm ghost" href="#/p/${p.id}/checklist">Checklist</a></div>
            <ul class="checklist">${byProject[pid].map(({ c, v }) => `<li class="${c.status}">
              <label class="cb"><input type="checkbox" data-change="taskDone" data-p="${p.id}" data-id="${c.id}" ${c.status === 'resolved' ? 'checked' : ''} ${canRes ? '' : 'disabled'} aria-label="Mark done"><span></span></label>
              <a class="tc" href="#/p/${p.id}/review/${v.id}?c=${c.id}" title="Open at this frame">${CF.tcSpan(c, v.fps)}</a>
              <div class="ck-body"><p>${fmtText(c.text, p)}</p><small>${tab === 'sent' ? `Assigned to ${esc(S.user(c.assigneeId).name)}` : `From ${esc(S.user(c.authorId).name)}`} · ${esc(v.name)} · ${rel(c.createdAt)}${c.replies.length ? ` · ${c.replies.length} repl${c.replies.length === 1 ? 'y' : 'ies'}` : ''}</small></div>
              <div class="ck-meta">${pri(c.priority)}<a class="btn sm" href="#/p/${p.id}/review/${v.id}?c=${c.id}">Open</a></div></li>`).join('')}</ul></div>`;
        }).join('') : `<div class="card">${empty('checks', tab === 'open' ? 'Nothing assigned to you' : tab === 'done' ? 'No finished tasks yet' : 'You have not assigned anything', tab === 'sent' ? 'Assign a comment to a teammate in the review screen and it shows up here and in their task list.' : 'When someone assigns you a comment in a review, it appears here.')}</div>`}
      `, { active: 'tasks', crumbs: [['My tasks']] }),
      actions: {
        taskDone(el) {
          const p = S.project(el.dataset.p), c = S.comment(p, el.dataset.id);
          S.setCommentStatus(p, c, el.checked ? 'resolved' : 'open', me.id);
          toast(el.checked ? 'Marked done' : 'Moved back to to do');
        },
      },
    };
  });

  /* =================== Projects =================== */
  R.add(/^#\/projects$/, (ctx) => {
    const me = ctx.me;
    const filter = ctx.query.get('f') || 'all';
    const q = ctx.query.get('q') || '';
    const all = S.projectsFor(me.id);
    const list = all.filter((p) => (filter === 'all' || S.projectStatus(p) === filter) && (!q || (p.name + ' ' + p.client).toLowerCase().includes(q.toLowerCase())));
    const openC = all.reduce((n, p) => n + openCount(p), 0);
    const waiting = all.filter((p) => S.projectStatus(p) === 'in_review').length;
    const weekEnd = new Date(Date.now() + 7 * CF.DAY).toISOString().slice(0, 10), today = new Date().toISOString().slice(0, 10);
    const dueWeek = all.filter((p) => p.due && p.due >= today && p.due <= weekEnd && S.projectStatus(p) !== 'approved').length;
    const approved = all.filter((p) => S.projectStatus(p) === 'approved').length;
    const mine = all.reduce((n, p) => n + p.comments.filter((c) => c.status === 'open' && c.assigneeId === me.id).length, 0);
    const chip = (k, l, n) => `<a class="chip ${filter === k ? 'on' : ''}" href="#/projects?f=${k}${q ? '&q=' + encodeURIComponent(q) : ''}">${l} <b>${n}</b></a>`;
    const cnt = (k) => all.filter((p) => S.projectStatus(p) === k).length;
    const rows = list.map((p) => {
      const v = S.latest(p);
      const upd = Math.max(p.createdAt, ...(p.activity[0] ? [p.activity[0].at] : []));
      const overdue = p.due && p.due < today && S.projectStatus(p) !== 'approved';
      return `<tr class="rowlink" data-act="go" data-href="#/p/${p.id}" tabindex="0">
        <td><div class="pcell">${thumb(v, 'sm')}<div><a href="#/p/${p.id}"><b>${esc(p.name)}</b></a><small>${esc(p.client || '—')}</small></div></div></td>
        <td>${badge(S.projectStatus(p))}</td>
        <td>${v ? 'V' + v.n : '—'}</td>
        <td>${openCount(p) ? `<b>${openCount(p)}</b> open` : '<span class="muted">0</span>'}</td>
        <td>${avStack(reviewers(p))}</td>
        <td class="${overdue ? 'danger-t' : ''}">${fmtDue(p.due)}</td>
        <td class="muted">${rel(upd)}</td>
        <td class="r"><button class="icon-btn" data-act="projMenu" data-id="${p.id}" type="button" aria-label="More actions for ${esc(p.name)}">${ic('dots')}</button></td></tr>`;
    }).join('');
    return {
      title: 'Projects',
      html: shell(`
        <div class="page-head"><div><h1>Projects</h1><p class="muted">${all.length} project${all.length === 1 ? '' : 's'} · ${waiting} waiting on review${mine ? ` · <a href="#/tasks">${mine} assigned to you</a>` : ''}</p></div>
          <div class="row"><button class="btn primary" data-act="newProject" type="button">${ic('plus')} New project</button></div></div>
        ${all.length ? `
        <div class="stats">
          <div class="stat violet-a">${sIc('msg')}<small>Open comments</small><b>${openC}</b><span>across all projects</span></div>
          <div class="stat cyan-a">${sIc('film')}<small>Awaiting review</small><b>${waiting}</b><span>latest cut in review</span></div>
          <div class="stat amber-a">${sIc('clock')}<small>Due this week</small><b>${dueWeek}</b><span>not yet approved</span></div>
          <div class="stat green-a">${sIc('check')}<small>Approved</small><b>${approved}</b><span>signed off</span></div>
        </div>
        ${CF.charts ? CF.charts.dashboard(all) : ''}
        <div class="toolbar">
          <div class="chips">${chip('all', 'All', all.length)}${chip('in_review', 'In review', cnt('in_review'))}${chip('changes', 'Changes requested', cnt('changes'))}${chip('approved', 'Approved', cnt('approved'))}${cnt('empty') ? chip('empty', 'No cut yet', cnt('empty')) : ''}</div>
          <form data-form="psearch" class="mini-search">${ic('search')}<input name="q" value="${esc(q)}" placeholder="Filter projects" aria-label="Filter projects"></form>
        </div>
        <div class="card flush"><div class="table-wrap"><table class="table">
          <thead><tr><th>Project</th><th>Status</th><th>Version</th><th>Comments</th><th>Reviewers</th><th>Due</th><th>Updated</th><th></th></tr></thead>
          <tbody>${rows || `<tr><td colspan="8" class="muted center pad">No projects match this filter.</td></tr>`}</tbody></table></div></div>`
        : `<div class="card">${empty('upload', 'Upload your first cut', 'Create a project, upload a cut and invite reviewers. Every comment is pinned to the exact frame and version.',
          `<div class="row center"><button class="btn primary" data-act="newProject" type="button">${ic('plus')} New project</button><button class="btn" data-act="loadSample" type="button">Try the sample project</button></div>
          <ol class="steps"><li><b>1</b> Upload a cut</li><li><b>2</b> Invite reviewers</li><li><b>3</b> Get approval</li></ol>`)}</div>`}
      `, { active: 'projects', crumbs: [['Projects']] }),
      forms: { psearch(f, d) { location.hash = `#/projects?f=${filter}${d.q ? '&q=' + encodeURIComponent(d.q) : ''}`; } },
      actions: {
        projMenu(el, e) {
          e.stopPropagation();
          const p = S.project(el.dataset.id);
          const owner = S.can(p, me.id, 'manage');
          CF.popmenu(el, `<a href="#/p/${p.id}/review" role="menuitem">${ic('film')} Open review</a>
            ${S.can(p, me.id, 'upload') ? `<a href="#/p/${p.id}/upload" role="menuitem">${ic('upload')} Upload new version</a>` : ''}
            ${owner ? `<button role="menuitem" data-act="renameProject" data-id="${p.id}" type="button">${ic('pen')} Edit details</button><hr><button role="menuitem" class="danger-t" data-act="deleteProject" data-id="${p.id}" type="button">${ic('trash')} Delete project</button>` : ''}`);
        },
        loadSample() { CF.seedSample(S, me.id); S.save(); toast('Sample project added'); },
      },
    };
  });

  CF.actions.go = (el, e) => { if (e.target.closest('a,button') && e.target.closest('a,button') !== el) return; location.hash = el.dataset.href; };
  document.addEventListener('keydown', (e) => { if (e.key === 'Enter' && e.target.matches('tr.rowlink')) location.hash = e.target.dataset.href; });

  CF.actions.newProject = () => {
    const d = modal(`<form data-form="newProject" class="mbody"><h2>New project</h2><p class="muted">Set up a project, then upload the first cut.</p>
      <label class="field"><span>Project name</span><input name="name" required maxlength="80" placeholder="e.g. Brand Film Cut" autofocus></label>
      <label class="field"><span>Client</span><input name="client" maxlength="80" placeholder="e.g. Northstar Studio"></label>
      <label class="field"><span>Review due</span><input name="due" type="date"></label>
      <div class="mfoot"><button class="btn" data-close type="button">Cancel</button><button class="btn primary">Create project</button></div></form>`);
    d.querySelector('form').addEventListener('submit', (e) => {
      e.preventDefault(); e.stopPropagation();
      const fd = Object.fromEntries(new FormData(e.target).entries());
      const p = S.createProject(fd, S.meId());
      d.close();
      toast('Project created');
      location.hash = `#/p/${p.id}/upload`;
    });
  };
  CF.actions.renameProject = (el) => {
    CF.closeMenus();
    const p = S.project(el.dataset.id);
    const d = modal(`<form class="mbody"><h2>Edit project</h2>
      <label class="field"><span>Project name</span><input name="name" required value="${esc(p.name)}" autofocus></label>
      <label class="field"><span>Client</span><input name="client" value="${esc(p.client)}"></label>
      <label class="field"><span>Review due</span><input name="due" type="date" value="${esc(p.due)}"></label>
      <div class="mfoot"><button class="btn" data-close type="button">Cancel</button><button class="btn primary">Save</button></div></form>`);
    d.querySelector('form').addEventListener('submit', (e) => {
      e.preventDefault(); e.stopPropagation();
      const fd = Object.fromEntries(new FormData(e.target).entries());
      d.close(); S.updateProject(p, { name: fd.name.trim(), client: fd.client.trim(), due: fd.due }); toast('Project updated');
    });
  };
  CF.actions.deleteProject = async (el) => {
    CF.closeMenus();
    const p = S.project(el.dataset.id);
    if (await CF.confirm('Delete project?', `“${esc(p.name)}”, its ${p.versions.length} versions and ${p.comments.length} comments will be removed from this browser. This cannot be undone.`, 'Delete project', true)) {
      S.deleteProject(p); toast('Project deleted'); location.hash = '#/projects';
    }
  };

  /* =================== Share modal =================== */
  CF.shareModal = function (p, vid) {
    const me = S.me();
    const base = location.href.split('#')[0];
    const linkUrl = (l) => `${base}#/r/${l.token}`;
    const d = modal(`<div class="mbody"><h2>Share review link</h2><p class="muted">Anyone with the link can watch this version${''} and, if allowed, comment or approve. They join as a guest.</p>
      <form class="stack" id="share-f">
        <label class="field"><span>Version</span><select name="versionId">${p.versions.slice().reverse().map((v) => `<option value="${v.id}" ${v.id === vid ? 'selected' : ''}>${esc(v.name)}${v === S.latest(p) ? ' (latest)' : ''}</option>`).join('')}</select></label>
        <label class="switch"><input type="checkbox" name="allowComments" checked><span></span> Allow comments</label>
        <label class="switch"><input type="checkbox" name="allowApprove"><span></span> Allow approval and sign-off</label>
        <label class="field"><span>Link expires</span><select name="exp"><option value="0">Never</option><option value="1">In 1 day</option><option value="7" selected>In 7 days</option><option value="30">In 30 days</option></select></label>
        <div class="mfoot"><button class="btn" data-close type="button">Close</button><button class="btn primary">${ic('link')} Create link</button></div>
      </form>
      <div id="share-out" hidden class="share-out"></div>
      <p class="note">${ic('help')} This build keeps everything in this browser. The link opens here and in other tabs of this browser; to review on another device you would need a hosted backend.</p>
    </div>`);
    d.querySelector('#share-f').addEventListener('submit', (e) => {
      e.preventDefault(); e.stopPropagation();
      const f = e.target;
      const l = S.createShareLink(p, { versionId: f.versionId.value, allowComments: f.allowComments.checked, allowApprove: f.allowApprove.checked, expiresDays: +f.exp.value }, me.id);
      const out = d.querySelector('#share-out');
      out.hidden = false;
      out.innerHTML = `<label class="field"><span>Review link</span><div class="copy-row"><input readonly value="${esc(linkUrl(l))}" id="share-url"><button class="btn primary" type="button" id="share-copy">Copy</button></div></label>
        <div class="row"><a class="btn sm" href="${esc(linkUrl(l))}" target="_blank" rel="noopener">Open as guest in new tab</a></div>`;
      out.querySelector('#share-copy').addEventListener('click', () => copy(linkUrl(l)));
      out.querySelector('#share-url').select();
    });
  };
  CF.linkUrl = (l) => `${location.href.split('#')[0]}#/r/${l.token}`;

  /* =================== Overview =================== */
  R.add(/^#\/p\/(\w+)$/, (ctx) => {
    const p = needProject(ctx.params[0]); if (!p) return { html: '' };
    const me = ctx.me, v = S.latest(p);
    const all = p.comments.length, res = p.comments.filter((c) => c.status === 'resolved').length;
    const links = p.shareLinks.filter((l) => S.linkValid(l));
    const sec = v ? v.sections : [];
    const okSec = sec.filter((s) => s.status === 'approved').length;
    return {
      title: p.name,
      html: shell(`
        <div class="page-head">
          <div class="ph-title">${thumb(v, 'md')}<div><h1>${esc(p.name)} ${badge(S.projectStatus(p))}</h1><p class="muted">${esc(p.client || 'No client')} · ${p.versions.length} version${p.versions.length === 1 ? '' : 's'} · Due ${fmtDue(p.due)} · Your role: ${S.role(p, me.id)}</p></div></div>
          <div class="row">${v ? `<button class="btn" data-act="share" type="button">${ic('share')} Share review link</button>` : ''}
            ${v ? `<a class="btn primary" href="#/p/${p.id}/review/${v.id}">${ic('film')} Open review</a>` : S.can(p, me.id, 'upload') ? `<a class="btn primary" href="#/p/${p.id}/upload">${ic('upload')} Upload first cut</a>` : ''}</div>
        </div>
        ${!v ? `<div class="card">${empty('upload', 'No cut uploaded yet', 'Upload the first version to start collecting frame-accurate feedback.', S.can(p, me.id, 'upload') ? `<a class="btn primary" href="#/p/${p.id}/upload">${ic('upload')} Upload Version 1</a>` : '')}</div>` : `
        <div class="grid-2">
          <div class="stack">
            <div class="card">
              <div class="card-head"><h2>Current version</h2>${S.can(p, me.id, 'upload') ? `<a class="btn sm" href="#/p/${p.id}/upload">${ic('upload')} Upload new version</a>` : ''}</div>
              <div class="cur-v">
                <a href="#/p/${p.id}/review/${v.id}" class="cur-thumb">${thumb(v)}<span class="play-ov">${ic('play')}</span></a>
                <div class="kv">
                  <h3>${esc(v.name)} ${badge(v.status)}</h3>
                  <p>${esc(v.notes || 'No notes for this version.')}</p>
                  <dl><dt>Uploaded</dt><dd>${fmtDate(v.createdAt)} by ${esc(S.user(v.uploadedBy).name)}</dd>
                  <dt>Format</dt><dd>${v.width}×${v.height} · ${v.fps} fps · ${fmtDur(v.duration)}</dd>
                  <dt>Comments</dt><dd>${openCount(p, v.id)} open · ${p.comments.filter((c) => c.versionId === v.id).length} total</dd></dl>
                </div>
              </div>
              <div class="progress-row"><span>Feedback resolved across all versions</span><b>${res}/${all}</b></div>
              <div class="bar"><i style="width:${all ? (res / all) * 100 : 0}%"></i></div>
            </div>
            ${CF.charts ? CF.charts.heat(p, v) : ''}
            <div class="card">
              <div class="card-head"><h2>Recent activity</h2></div>
              <ul class="activity">${p.activity.slice(0, 10).map((a) => `<li>${avatar(a.userId, 'sm')}<p><b>${esc(S.user(a.userId).name)}</b> ${esc(a.text)}<small>${rel(a.at)}</small></p></li>`).join('') || '<li class="muted">No activity yet.</li>'}</ul>
            </div>
          </div>
          <div class="stack">
            ${CF.charts ? CF.charts.versions(p) : ''}
            <div class="card">
              <div class="card-head"><h2>Reviewers</h2><a class="btn sm ghost" href="#/p/${p.id}/team">Manage</a></div>
              <ul class="people">${p.members.map((m) => {
                const u = S.user(m.userId), n = p.comments.filter((c) => c.authorId === u.id && c.versionId === v.id).length;
                return `<li>${avatar(u)}<div><b>${esc(u.name)}${u.id === me.id ? ' (you)' : ''}</b><small>${esc(m.role)}${u.title ? ' · ' + esc(u.title) : ''}</small></div><span class="muted small">${n} on V${v.n}</span></li>`;
              }).join('')}</ul>
            </div>
            <div class="card">
              <div class="card-head"><h2>Approvals · V${v.n}</h2><span class="muted small">${okSec} of ${sec.length}</span></div>
              <ul class="sections">${sec.map((s) => `<li><span>${esc(s.name)}<small>${CF.tc(s.start * v.fps, v.fps)} – ${CF.tc(s.end * v.fps, v.fps)}</small></span>${badge(s.status)}</li>`).join('')}</ul>
              <a class="btn sm block" href="#/p/${p.id}/approvals/${v.id}">Go to approvals</a>
            </div>
            <div class="card">
              <div class="card-head"><h2>Review links</h2><span class="muted small">${links.length} active</span></div>
              ${links.slice(0, 3).map((l) => `<div class="link-row"><span>${ic('link')} V${S.version(p, l.versionId).n} · ${l.allowComments ? 'comments' : 'view only'}${l.allowApprove ? ' · approve' : ''}<small>${l.views} view${l.views === 1 ? '' : 's'} · ${l.expiresAt ? 'expires ' + fmtDate(l.expiresAt) : 'no expiry'}</small></span><button class="btn sm" data-act="copyLink" data-t="${l.token}" type="button">Copy</button></div>`).join('') || '<p class="muted small">No active links. Share a link so clients can review without an account.</p>'}
              <button class="btn sm block" data-act="share" type="button">${ic('share')} New review link</button>
            </div>
          </div>
        </div>`}
      `, { project: p, active: 'overview', crumbs: [['Projects', '#/projects'], [p.name]] }),
      actions: {
        share() { CF.shareModal(p, v && v.id); },
        copyLink(el) { copy(CF.linkUrl(p.shareLinks.find((l) => l.token === el.dataset.t))); },
      },
    };
  });

  /* =================== Upload =================== */
  R.add(/^#\/p\/(\w+)\/upload$/, (ctx) => {
    const p = needProject(ctx.params[0]); if (!p) return { html: '' };
    const me = ctx.me;
    if (!S.can(p, me.id, 'upload')) return { html: shell(`<div class="card">${empty('upload', 'You cannot upload to this project', 'Only owners and editors can upload new versions.')}</div>`, { project: p, active: 'versions', crumbs: [['Projects', '#/projects'], [p.name, '#/p/' + p.id], ['Upload']] }) };
    const prev = S.latest(p);
    const n = p.versions.length + 1;
    const opens = prev ? p.comments.filter((c) => c.versionId === prev.id && c.status === 'open') : [];
    let file = null, meta = null;
    const fpsOpts = [23.976, 24, 25, 29.97, 30, 50, 59.94, 60];
    const defFps = S.prefs().defaultFps;
    return {
      title: 'Upload',
      refresh() {},
      html: shell(`
        <div class="page-head"><div><h1>Upload Version ${n}</h1><p class="muted">${esc(p.name)} · ${prev ? `replaces ${esc(prev.name)} as the current cut` : 'first cut for this project'}</p></div></div>
        <form data-form="upload" class="grid-2 upload-grid">
          <div class="stack">
            <div class="card">
              <div class="drop" id="drop">
                <input type="file" id="file" class="file-overlay" accept="video/*,.mov,.mp4,.m4v,.webm,.mkv" aria-label="Choose a video file">
                ${ic('upload', 'big')}
                <b class="hide-touch">Drop a video file here or <u>browse</u></b>
                <span class="btn primary show-touch">${ic('upload')} Choose video</span>
                <small class="muted">MP4, MOV or WebM. On iPhone, pick from Photos or Files. The file stays on this device.</small>
              </div>
              <div id="file-info" hidden class="file-info"></div>
            </div>
            <div class="card stack">
              <label class="field"><span>Version name</span><input name="name" value="Version ${n}" required maxlength="60"></label>
              <label class="field"><span>Frame rate</span><select name="fps">${fpsOpts.map((f) => `<option value="${f}" ${f === defFps ? 'selected' : ''}>${f} fps</option>`).join('')}</select><small class="muted">Browsers cannot read the frame rate of a file, so pick the one the cut was exported at. Timecodes and frame steps use it.</small></label>
              <label class="field"><span>What changed</span><textarea name="notes" rows="4" placeholder="e.g. Tightened the intro, new logo colour, fixed lower third"></textarea></label>
            </div>
          </div>
          <div class="stack">
            <div class="card">
              <div class="card-head"><h2>Fixed in this version</h2><span class="muted small">${opens.length} open on ${prev ? 'V' + prev.n : '—'}</span></div>
              ${opens.length ? `<p class="muted small">Tick the comments this cut addresses. They are resolved when you publish.</p>
                <ul class="fixlist">${opens.map((c) => `<li><label><input type="checkbox" name="fix" value="${c.id}"><span class="tc">${CF.tcSpan(c, prev.fps)}</span><span>${esc(CF.clip(c.text, 90))}<small>${esc(S.user(c.authorId).name)} ${pri(c.priority)}</small></span></label></li>`).join('')}</ul>
                <button class="btn sm ghost" type="button" data-act="checkAll">Select all</button>` : '<p class="muted small">No open comments on the previous version.</p>'}
            </div>
            <div class="card">
              <label class="switch"><input type="checkbox" name="notify" checked><span></span> Notify ${p.members.length - 1} team member${p.members.length - 1 === 1 ? '' : 's'}</label>
              <div class="progress" id="up-prog" hidden><div class="bar"><i></i></div><small class="muted">Saving…</small></div>
              <div class="row end"><a class="btn" href="#/p/${p.id}">Cancel</a><button class="btn primary" id="up-btn" disabled>${ic('upload')} Publish Version ${n}</button></div>
            </div>
          </div>
        </form>`, { project: p, active: 'versions', crumbs: [['Projects', '#/projects'], [p.name, '#/p/' + p.id], ['Upload']] }),
      mount() {
        const drop = $('#drop'), input = $('#file');
        const pick = async (f) => {
          if (!f || f === picked) return;
          picked = f;
          const info = $('#file-info');
          info.hidden = false;
          if (/^(image|audio|text)\//.test(f.type) || /\.(pdf|json|zip|docx?|xlsx?|pptx?|jpe?g|png|gif|heic|mp3|wav|m4a)$/i.test(f.name)) {
            file = null; meta = null; $('#up-btn').disabled = true;
            info.innerHTML = `<div class="up-err"><b>“${esc(f.name)}” is not a video.</b><p>Choose a video file, such as an MP4, MOV or WebM export of your cut.</p></div>`;
            return;
          }
          info.innerHTML = `<p class="muted">Reading ${esc(f.name)}…</p>`;
          try {
            meta = await readMeta(f);
            file = f;
            const est = navigator.storage && navigator.storage.estimate ? await navigator.storage.estimate().catch(() => null) : null;
            const free = est && est.quota ? est.quota - (est.usage || 0) : Infinity;
            info.innerHTML = `<div class="fi">${meta.thumb ? `<img src="${meta.thumb}" alt="">` : ''}<div><b>${esc(f.name)}</b><small>${fmtSize(f.size)} · ${meta.width}×${meta.height} · ${fmtDur(meta.duration)}</small></div><button class="icon-btn" type="button" data-act="clearFile" aria-label="Remove file">${ic('x')}</button></div>
              ${f.size > free ? `<div class="up-err"><b>This file may be too big for this browser’s storage.</b><p>About ${fmtSize(free)} is free. Export a smaller review copy (for example 1080p H.264 at a lower bitrate).</p></div>` : ''}`;
            drop.hidden = true;
            $('#up-btn').disabled = false;
          } catch (e) {
            file = null; meta = null; $('#up-btn').disabled = true;
            info.innerHTML = cantPlay(f, e.message);
          }
        };
        let picked = null;
        // Clear before the picker opens (not after a pick: on iPhone the picked file is a temporary copy tied to the input).
        input.addEventListener('click', () => { input.value = ''; picked = null; });
        input.addEventListener('change', () => pick(input.files && input.files[0]));
        input.addEventListener('input', () => pick(input.files && input.files[0]));
        ['dragenter', 'dragover'].forEach((t) => drop.addEventListener(t, (e) => { e.preventDefault(); drop.classList.add('over'); }));
        ['dragleave', 'drop'].forEach((t) => drop.addEventListener(t, (e) => { e.preventDefault(); drop.classList.remove('over'); }));
        drop.addEventListener('drop', (e) => pick(e.dataTransfer.files[0]));
        this._clear = () => { file = null; meta = null; picked = null; $('#file-info').hidden = true; drop.hidden = false; input.value = ''; $('#up-btn').disabled = true; };
      },
      actions: {
        clearFile() { Router.current()._clear(); },
        checkAll() { $$('input[name=fix]').forEach((c) => { c.checked = true; }); },
      },
      forms: {
        async upload(f) {
          if (!file) { toast('Choose a video file first.', 'error'); return; }
          const btn = $('#up-btn'); btn.disabled = true;
          const prog = $('#up-prog'); prog.hidden = false; prog.querySelector('i').style.width = '35%';
          const blobId = CF.uid('b_');
          try {
            try {
              await CF.idb.put(blobId, file);
            } catch (first) {
              // Some Safari versions refuse to store a File picked from Photos; store a plain copy instead.
              if (first && first.name === 'QuotaExceededError') throw first;
              const copy = new Blob([await file.arrayBuffer()], { type: file.type || 'video/quicktime' });
              await CF.idb.put(blobId, copy);
            }
          } catch (e) {
            prog.hidden = true; btn.disabled = false;
            const quota = e && e.name === 'QuotaExceededError';
            $('#file-info').insertAdjacentHTML('beforeend', `<div class="up-err"><b>Could not save the video in this browser.</b><p>${quota ? 'The browser is out of storage space for this site. Export a smaller review copy or delete old versions.' : 'Private or incognito windows, and some browser privacy settings, block site storage. Try a normal window.'}</p></div>`);
            toast('Could not save the video.', 'error');
            return;
          }
          prog.querySelector('i').style.width = '100%';
          const fixes = $$('input[name=fix]:checked', f).map((c) => c.value);
          const notify = f.notify.checked;
          fixes.forEach((id) => { const c = S.comment(p, id); if (c) S.setCommentStatus(p, c, 'resolved', me.id, { silent: true }); });
          const keep = S.state.notifications.length;
          const v = S.addVersion(p, {
            name: f.name.value.trim() || 'Version ' + n, notes: f.notes.value.trim(), fps: parseFloat(f.fps.value),
            duration: meta.duration, width: meta.width, height: meta.height, thumb: meta.thumb,
            source: { type: 'file', blobId, fileName: file.name, size: file.size, mime: file.type },
            fixed: fixes,
          }, me.id);
          if (!notify) { S.state.notifications.splice(0, S.state.notifications.length - keep); S.save(); }
          toast(`${v.name} published${fixes.length ? ` · ${fixes.length} comment${fixes.length === 1 ? '' : 's'} resolved` : ''}`);
          location.hash = `#/p/${p.id}/review/${v.id}`;
        },
      },
    };
  });

  function cantPlay(f, reason) {
    const ext = (f.name.match(/\.(\w+)$/) || [])[1] || '';
    const e = ext.toLowerCase();
    if (reason === 'timeout') {
      return `<div class="up-err"><b>Couldn’t read “${esc(f.name)}”.</b><p>The browser didn’t load the video within 25 seconds. Very large or long clips can take longer on a phone.</p>
        <p><b>Try:</b> picking the clip again; trimming it in Photos first; or on iPhone choosing it from <b>Files</b> instead of Photos. If it keeps failing, export it as MP4 (H.264).</p>
        <button class="btn sm" type="button" data-act="clearFile">Choose another file</button></div>`;
    }
    const hint = reason === 'novideo'
      ? 'The file opened, but the browser could not decode its picture. This usually means HEVC (H.265) or ProRes video.'
      : e === 'mov' || e === 'hevc' ? 'MOV files from iPhones and many cameras use HEVC (H.265) or ProRes, which most browsers cannot play.'
      : ['avi', 'wmv', 'flv', 'mts', 'm2ts', 'mxf', 'mpg', 'mpeg', '3gp', 'vob'].includes(e) ? `.${esc(e)} is an older or broadcast format that browsers cannot play.`
      : 'The browser does not support the codec inside this file.';
    return `<div class="up-err"><b>This browser can’t play “${esc(f.name)}”.</b><p>${hint} CutFlow plays the cut in your browser to step through frames, so it needs a format the browser supports.</p>
      <p><b>How to fix it:</b> export a review copy as <b>MP4 with H.264 video</b> (in Premiere Pro, DaVinci Resolve, Final Cut, CapCut, HandBrake or similar). On an iPhone, set Settings → Camera → Formats → Most Compatible before recording, or AirDrop the clip to a Mac and export it as H.264. Chrome or Edge on a recent computer can sometimes play HEVC directly.</p>
      <button class="btn sm" type="button" data-act="clearFile">Choose another file</button></div>`;
  }
  CF.cantPlay = cantPlay;

  function readMeta(file) {
    return new Promise((res, rej) => {
      const url = URL.createObjectURL(file);
      const v = document.createElement('video');
      v.muted = true; v.defaultMuted = true; v.preload = 'auto'; v.playsInline = true;
      v.setAttribute('playsinline', ''); v.setAttribute('muted', '');
      // iPhone Safari only loads videos that are in the page, so keep it in the DOM, out of sight.
      v.style.cssText = 'position:fixed;left:-9999px;top:0;width:2px;height:2px;opacity:0;pointer-events:none';
      document.body.appendChild(v);
      let done = false, fixingDuration = false;
      const cleanup = () => { clearTimeout(kick); clearTimeout(limit); v.pause(); v.removeAttribute('src'); v.load(); v.remove(); URL.revokeObjectURL(url); };
      const fail = (why) => { if (done) return; done = true; cleanup(); rej(new Error(why || 'unsupported')); };
      const finish = (thumbUrl) => {
        if (done) return; done = true;
        const m = { duration: isFinite(v.duration) ? v.duration : 0, width: v.videoWidth || 1920, height: v.videoHeight || 1080, thumb: thumbUrl || '' };
        cleanup(); res(m);
      };
      const grab = () => {
        v.currentTime = Math.min(1, (v.duration || 2) / 3);
      };
      v.addEventListener('error', () => fail('unsupported'));
      v.addEventListener('loadedmetadata', () => {
        if (!v.videoWidth) { fail('novideo'); return; }
        if (v.duration === Infinity) {
          // Recordings made in a browser often report an endless duration until you seek past the end.
          fixingDuration = true;
          v.currentTime = 1e101;
          return;
        }
        grab();
      });
      v.addEventListener('durationchange', () => {
        if (fixingDuration && isFinite(v.duration)) { fixingDuration = false; grab(); }
      });
      v.addEventListener('seeked', () => {
        if (fixingDuration) return;
        try {
          const c = document.createElement('canvas'); const w = 320, h = Math.round(320 * v.videoHeight / v.videoWidth) || 180;
          c.width = w; c.height = h; c.getContext('2d').drawImage(v, 0, 0, w, h);
          finish(c.toDataURL('image/jpeg', 0.72));
        } catch (e) { finish(''); }
      });
      // If nothing has loaded after a moment, start (muted) playback: iOS sometimes waits for that before reading the file.
      const kick = setTimeout(() => { if (!done && !v.videoWidth) { const p = v.play(); if (p && p.then) p.then(() => v.pause()).catch(() => {}); } }, 1500);
      const limit = setTimeout(() => { if (!done) { if (v.videoWidth) finish(''); else fail(v.readyState ? 'novideo' : 'timeout'); } }, 25000);
      v.src = url;
      v.load();
    });
  }

  /* =================== Edit checklist =================== */
  R.add(/^#\/p\/(\w+)\/checklist$/, (ctx) => {
    const p = needProject(ctx.params[0]); if (!p) return { html: '' };
    const me = ctx.me, q = ctx.query;
    const latest = S.latest(p);
    const vf = q.get('v') || (latest ? latest.id : 'all');
    const st = q.get('s') || 'open';
    const who = q.get('a') || 'any';
    const prio = q.get('p') || 'any';
    const canResolve = S.can(p, me.id, 'resolve');
    const scope = p.comments.filter((c) => vf === 'all' || c.versionId === vf);
    const list = scope.filter((c) => (st === 'all' || c.status === st) &&
      (who === 'any' || (who === 'me' ? c.assigneeId === me.id : who === 'none' ? !c.assigneeId : c.assigneeId === who)) &&
      (prio === 'any' || c.priority === prio))
      .sort((a, b) => (a.versionId === b.versionId ? a.frame - b.frame : S.version(p, a.versionId).n - S.version(p, b.versionId).n));
    const done = scope.filter((c) => c.status === 'resolved').length;
    const setQ = (k, v) => { const u = new URLSearchParams(q); u.set(k, v); return `#/p/${p.id}/checklist?${u}`; };
    const byReviewer = {};
    scope.filter((c) => c.status === 'open').forEach((c) => { byReviewer[c.authorId] = (byReviewer[c.authorId] || 0) + 1; });
    const sel = (name, cur, opts) => `<select data-change="qset" data-k="${name}" aria-label="${name}">${opts.map(([v, l]) => `<option value="${v}" ${cur === v ? 'selected' : ''}>${esc(l)}</option>`).join('')}</select>`;
    const allOpen = latest && openCount(p, latest.id) === 0;
    return {
      title: 'Edit checklist',
      html: shell(`
        <div class="page-head"><div><h1>Edit checklist</h1><p class="muted">${vf === 'all' ? 'All versions' : esc(S.version(p, vf).name)} · ${scope.length - done} open of ${scope.length} comment${scope.length === 1 ? '' : 's'}</p></div>
          <div class="row"><button class="btn" data-act="exportMenu" type="button" aria-haspopup="menu">${ic('download')} Export</button>${S.can(p, me.id, 'upload') ? `<a class="btn primary" href="#/p/${p.id}/upload">${ic('upload')} Upload Version ${p.versions.length + 1}</a>` : ''}</div></div>
        <div class="bar big"><i style="width:${scope.length ? (done / scope.length) * 100 : 0}%"></i></div>
        <p class="muted small mt-s">${done} of ${scope.length} done</p>
        <div class="grid-2 wide-left">
          <div class="card flush">
            <div class="toolbar pad">
              <div class="chips">${[['open', 'Open'], ['resolved', 'Done'], ['all', 'All']].map(([k, l]) => `<a class="chip ${st === k ? 'on' : ''}" href="${setQ('s', k)}">${l}</a>`).join('')}</div>
              <div class="row">
                ${sel('v', vf, [['all', 'All versions'], ...p.versions.slice().reverse().map((v) => [v.id, v.name])])}
                ${sel('a', who, [['any', 'Anyone'], ['me', 'Assigned to me'], ['none', 'Unassigned'], ...p.members.map((m) => [m.userId, S.user(m.userId).name])])}
                ${sel('p', prio, [['any', 'Any priority'], ['high', 'High'], ['medium', 'Medium'], ['low', 'Low']])}
              </div>
            </div>
            <ul class="checklist">${list.map((c) => {
              const v = S.version(p, c.versionId);
              return `<li class="${c.status}">
                <label class="cb"><input type="checkbox" data-change="toggleDone" data-id="${c.id}" ${c.status === 'resolved' ? 'checked' : ''} ${canResolve || c.assigneeId === me.id ? '' : 'disabled'} aria-label="Mark done"><span></span></label>
                <a class="tc" href="#/p/${p.id}/review/${v.id}?c=${c.id}" title="Open at this frame">${CF.tcSpan(c, v.fps)}</a>
                <div class="ck-body"><p>${fmtText(c.text, p)}</p><small>${esc(S.user(c.authorId).name)} · V${v.n} · ${rel(c.createdAt)}${c.replies.length ? ` · ${c.replies.length} repl${c.replies.length === 1 ? 'y' : 'ies'}` : ''}${c.annotation && c.annotation.length ? ' · drawing' : ''}</small></div>
                <div class="ck-meta">${c.assigneeId ? avatar(c.assigneeId, 'sm') : '<span class="muted small">Unassigned</span>'}${pri(c.priority)}</div>
              </li>`;
            }).join('') || `<li class="emptyrow">${st === 'open' ? 'Nothing open here. Nice work.' : 'No comments match.'}</li>`}</ul>
          </div>
          <div class="stack">
            <div class="card"><div class="card-head"><h2>Open by reviewer</h2></div>
              <ul class="people">${Object.keys(byReviewer).map((id) => `<li>${avatar(id, 'sm')}<div><b>${esc(S.user(id).name)}</b></div><span class="count">${byReviewer[id]}</span></li>`).join('') || '<li class="muted small">No open comments.</li>'}</ul></div>
            ${latest ? `<div class="card ${allOpen ? 'ok-card' : ''}"><h2>${allOpen ? `Ready for Version ${p.versions.length + 1}` : 'Before the next version'}</h2>
              <p class="muted small">${allOpen ? `Every comment on ${esc(latest.name)} is resolved. Upload the next cut or send this one for approval.` : `${openCount(p, latest.id)} comment${openCount(p, latest.id) === 1 ? '' : 's'} on ${esc(latest.name)} still open.`}</p>
              <div class="row">${S.can(p, me.id, 'upload') ? `<a class="btn sm primary" href="#/p/${p.id}/upload">Upload next version</a>` : ''}<a class="btn sm" href="#/p/${p.id}/approvals/${latest.id}">Approvals</a></div></div>` : ''}
          </div>
        </div>`, { project: p, active: 'checklist', crumbs: [['Projects', '#/projects'], [p.name, '#/p/' + p.id], ['Edit checklist']] }),
      actions: {
        qset(el) { location.hash = setQ(el.dataset.k, el.value); },
        toggleDone(el) { const c = S.comment(p, el.dataset.id); S.setCommentStatus(p, c, el.checked ? 'resolved' : 'open', me.id); },
        exportMenu(el) {
          CF.popmenu(el, `<button role="menuitem" data-act="exportMarkers" type="button">${ic('flag')} Markers for Resolve or Premiere</button>
            <a role="menuitem" href="#/p/${p.id}/report${vf === 'all' ? '' : '/' + vf}">${ic('film')} Review report with frames</a>
            <button role="menuitem" data-act="exportCsv" type="button">${ic('list')} Spreadsheet (CSV)</button>`);
        },
        exportMarkers() { CF.closeMenus(); CF.markersDialog(p, vf); },
        exportCsv() {
          CF.closeMenus();
          const rows = [['Version', 'Timecode', 'End timecode', 'Frame', 'Status', 'Priority', 'Author', 'Assignee', 'Comment', 'Replies', 'Created']];
          scope.forEach((c) => { const v = S.version(p, c.versionId); rows.push([v.name, CF.tc(c.frame, v.fps), c.endFrame != null ? CF.tc(c.endFrame, v.fps) : '', c.frame, c.status, c.priority, S.user(c.authorId).name, c.assigneeId ? S.user(c.assigneeId).name : '', c.text, c.replies.map((r) => S.user(r.authorId).name + ': ' + r.text).join(' | '), new Date(c.createdAt).toISOString()]); });
          download(`${p.name.replace(/\W+/g, '-')}-checklist.csv`, rows.map((r) => r.map((x) => `"${String(x).replace(/"/g, '""')}"`).join(',')).join('\n'), 'text/csv');
        },
      },
    };
  });

  /* =================== Versions + compare =================== */
  R.add(/^#\/p\/(\w+)\/versions$/, (ctx) => {
    const p = needProject(ctx.params[0]); if (!p) return { html: '' };
    const me = ctx.me;
    const vs = p.versions;
    let A = S.version(p, ctx.query.get('a')) || vs[vs.length - 2] || vs[0];
    let B = S.version(p, ctx.query.get('b')) || vs[vs.length - 1];
    const players = [];
    let raf = null;
    const canDel = S.can(p, me.id, 'manage');
    return {
      title: 'Versions',
      refresh() { /* keep players running; table updates on next visit */ },
      html: shell(`
        <div class="page-head"><div><h1>Versions</h1><p class="muted">${vs.length} version${vs.length === 1 ? '' : 's'}${vs.length > 1 ? ` · comparing ${esc(A.name)} with ${esc(B.name)}` : ''}</p></div>
          ${S.can(p, me.id, 'upload') ? `<a class="btn primary" href="#/p/${p.id}/upload">${ic('upload')} Upload new version</a>` : ''}</div>
        ${!vs.length ? `<div class="card">${empty('layers', 'No versions yet', 'Upload a cut to get started.')}</div>` : `
        <div class="card flush"><div class="table-wrap"><table class="table">
          <thead><tr><th>Version</th><th>What changed</th><th>Uploaded</th><th>Length</th><th>Comments</th><th>Status</th><th></th></tr></thead>
          <tbody>${vs.slice().reverse().map((v) => `<tr>
            <td><div class="pcell">${thumb(v, 'sm')}<div><a href="#/p/${p.id}/review/${v.id}"><b>${esc(v.name)}</b></a><small>${v.source.type === 'file' ? esc(v.source.fileName) : 'Sample cut'}</small></div></div></td>
            <td class="wrap">${esc(v.notes || '—')}${v.fixed && v.fixed.length ? `<small class="muted"> · fixes ${v.fixed.length}</small>` : ''}</td>
            <td>${avatar(v.uploadedBy, 'xs')} ${fmtDate(v.createdAt)}</td>
            <td>${fmtDur(v.duration)} · ${v.fps} fps</td>
            <td>${openCount(p, v.id)} open / ${p.comments.filter((c) => c.versionId === v.id).length}</td>
            <td>${badge(v.status)}</td>
            <td class="r nowrap"><a class="btn sm" href="#/p/${p.id}/review/${v.id}">Review</a>${canDel && vs.length > 1 ? ` <button class="icon-btn" data-act="delVersion" data-id="${v.id}" type="button" aria-label="Delete ${esc(v.name)}">${ic('trash')}</button>` : ''}</td></tr>`).join('')}</tbody></table></div></div>
        ${vs.length > 1 ? `
        <div class="card">
          <div class="card-head"><h2>Side by side</h2>
            <div class="row"><label class="inline">A ${selV('a', A)}</label><label class="inline">B ${selV('b', B)}</label></div></div>
          <div class="compare">
            <div><div class="cmp-label">${esc(A.name)} ${badge(A.status)}</div><div class="stage sm" id="cmpA"></div></div>
            <div><div class="cmp-label">${esc(B.name)} ${badge(B.status)}</div><div class="stage sm" id="cmpB"></div></div>
          </div>
          <div class="transport">
            <button class="icon-btn" data-act="cmpStep" data-n="-1" type="button" aria-label="Previous frame">${ic('prev')}</button>
            <button class="play-btn" data-act="cmpPlay" type="button" aria-label="Play both">${ic('play')}</button>
            <button class="icon-btn" data-act="cmpStep" data-n="1" type="button" aria-label="Next frame">${ic('next')}</button>
            <span class="tcd" id="cmp-tc">00:00:00:00</span>
            <div class="scrub" id="cmp-scrub"><i></i><b></b></div>
          </div>
          <p class="muted small"><b>What changed in ${esc(B.name)}:</b> ${esc(B.notes || 'No notes.')}</p>
        </div>` : ''}`}
      `, { project: p, active: 'versions', crumbs: [['Projects', '#/projects'], [p.name, '#/p/' + p.id], ['Versions']] }),
      mount() {
        if (vs.length < 2) return;
        const mk = (v, id) => {
          const pl = CF.createPlayer(v); $(id).appendChild(pl.el); players.push(pl);
          pl.ready.catch(() => { $(id).innerHTML = `<div class="missing">${ic('film')}<p>Video file not available in this browser.</p></div>`; });
          return pl;
        };
        const a = mk(A, '#cmpA'), b = mk(B, '#cmpB');
        const fps = Math.min(a.fps, b.fps);
        const dur = () => Math.min(a.duration, b.duration);
        const scrub = $('#cmp-scrub');
        const sync = () => {
          if (!$('#cmp-tc')) return;
          if (Math.abs(b.time - a.time) > (a.playing ? 0.12 : 0.5 / fps)) b.seek(a.time);
          $('#cmp-tc').textContent = CF.tc(a.frame, a.fps);
          scrub.querySelector('i').style.width = (a.time / dur()) * 100 + '%';
          scrub.querySelector('b').style.left = (a.time / dur()) * 100 + '%';
          if (a.time >= dur() - 1 / fps && a.playing) { a.pause(); }
        };
        a.on('time', sync);
        a.on('state', () => {
          if (a.playing) b.play(); else { b.pause(); b.seek(a.time); }
          const btn = $('[data-act=cmpPlay]'); if (btn) btn.innerHTML = ic(a.playing ? 'pause' : 'play');
        });
        const seekAt = (e) => { const r = scrub.getBoundingClientRect(); a.seek(Math.max(0, Math.min(1, (e.clientX - r.left) / r.width)) * dur()); };
        scrub.addEventListener('pointerdown', (e) => { scrub.setPointerCapture(e.pointerId); seekAt(e); scrub.onpointermove = seekAt; });
        scrub.addEventListener('pointerup', () => { scrub.onpointermove = null; });
        this._a = a;
      },
      cleanup() { cancelAnimationFrame(raf); players.forEach((x) => x.destroy()); },
      actions: {
        cmpPlay() { const a = Router.current()._a; a && a.toggle(); },
        cmpStep(el) { const a = Router.current()._a; a && a.step(+el.dataset.n); },
        cmpSel(el) { const u = new URLSearchParams(ctx.query); u.set(el.dataset.k, el.value); if (!u.get('a')) u.set('a', A.id); if (!u.get('b')) u.set('b', B.id); location.hash = `#/p/${p.id}/versions?${u}`; },
        async delVersion(el) {
          const v = S.version(p, el.dataset.id);
          if (await CF.confirm(`Delete ${v.name}?`, 'The cut and all of its comments will be removed. This cannot be undone.', 'Delete version', true)) { S.deleteVersion(p, v); toast('Version deleted'); Router.render(); }
        },
      },
    };
    function selV(k, cur) { return `<select data-change="cmpSel" data-k="${k}">${vs.map((v) => `<option value="${v.id}" ${v === cur ? 'selected' : ''}>${esc(v.name)}</option>`).join('')}</select>`; }
  });

  /* =================== Approvals =================== */
  R.add(/^#\/p\/(\w+)\/approvals(?:\/(\w+))?$/, (ctx) => {
    const p = needProject(ctx.params[0]); if (!p) return { html: '' };
    const me = ctx.me;
    const v = S.version(p, ctx.params[1]) || S.latest(p);
    const crumbs = [['Projects', '#/projects'], [p.name, '#/p/' + p.id], ['Approvals']];
    if (!v) return { html: shell(`<div class="card">${empty('flag', 'Nothing to approve yet', 'Upload a cut first.')}</div>`, { project: p, active: 'approvals', crumbs }) };
    const canApprove = S.can(p, me.id, 'approve');
    const manage = S.can(p, me.id, 'upload');
    const ok = v.sections.filter((s) => s.status === 'approved').length;
    const vc = p.comments.filter((c) => c.versionId === v.id);
    const openV = vc.filter((c) => c.status === 'open').length;
    const log = p.activity.filter((a) => a.text.includes(v.name) && /approved|requested changes|reopened/.test(a.text));
    const days = Math.max(1, Math.round(((v.approvedAt || Date.now()) - v.createdAt) / CF.DAY));
    return {
      title: 'Approvals',
      html: shell(`
        <div class="page-head"><div><h1>Approvals</h1><p class="muted">${esc(p.name)} · ${esc(v.name)} · ${ok} of ${v.sections.length} sections approved</p></div>
          <div class="row"><select data-change="pickV" aria-label="Version">${p.versions.slice().reverse().map((x) => `<option value="${x.id}" ${x === v ? 'selected' : ''}>${esc(x.name)}</option>`).join('')}</select>
          ${canApprove && v.status !== 'approved' ? `<button class="btn" data-act="reqChanges" type="button">Request changes</button><button class="btn primary" data-act="approveV" type="button">${ic('check')} Approve ${esc(v.name)}</button>` : ''}</div></div>
        ${v.status === 'approved' ? `<div class="card approved-card">
            <div class="ok-big">${ic('check')}</div><h2>${esc(v.name)} is approved</h2>
            <p class="muted">Signed off by ${esc(S.user(v.approvedBy).name)} on ${fmtDate(v.approvedAt)}${v.approvalNote ? ` · “${esc(v.approvalNote)}”` : ''}</p>
            <div class="stats small">
              <div class="stat"><b>${v.sections.length}</b><small>sections</small></div>
              <div class="stat"><b>${vc.length - openV}</b><small>comments resolved</small></div>
              <div class="stat"><b>${days}</b><small>day${days === 1 ? '' : 's'} in review</small></div>
              <div class="stat"><b>${openV}</b><small>left open</small></div>
            </div>
            <div class="row center"><button class="btn" data-act="record" type="button">${ic('download')} Download approval record</button>${canApprove ? `<button class="btn ghost" data-act="reopen" type="button">Reopen review</button>` : ''}</div>
          </div>` : ''}
        <div class="bar big"><i style="width:${(ok / Math.max(1, v.sections.length)) * 100}%"></i></div>
        <div class="grid-2 wide-left mt">
          <div class="card flush"><div class="table-wrap"><table class="table">
            <thead><tr><th>Section</th><th>Range</th><th>Comments</th><th>Status</th><th>Signed by</th><th></th></tr></thead>
            <tbody>${v.sections.map((s) => {
              const n = vc.filter((c) => c.frame / v.fps >= s.start && c.frame / v.fps < s.end && c.status === 'open').length;
              return `<tr><td><b>${esc(s.name)}</b></td>
                <td class="mono"><a href="#/p/${p.id}/review/${v.id}?t=${s.start}">${CF.tc(s.start * v.fps, v.fps)}</a> – ${CF.tc(s.end * v.fps, v.fps)}</td>
                <td>${n ? `${n} open` : '<span class="muted">—</span>'}</td><td>${badge(s.status)}</td>
                <td>${s.by ? `${avatar(s.by, 'xs')} <small>${rel(s.at)}</small>` : '<span class="muted">—</span>'}</td>
                <td class="r nowrap">${canApprove && v.status !== 'approved' ? `
                  ${s.status !== 'approved' ? `<button class="btn sm" data-act="sec" data-s="${s.id}" data-st="approved" type="button">Approve</button>` : ''}
                  ${s.status !== 'changes' ? `<button class="btn sm ghost" data-act="sec" data-s="${s.id}" data-st="changes" type="button">Changes</button>` : ''}
                  ${s.status !== 'pending' ? `<button class="btn sm ghost" data-act="sec" data-s="${s.id}" data-st="pending" type="button">Reset</button>` : ''}` : ''}
                  ${manage && v.status !== 'approved' ? `<button class="icon-btn" data-act="delSec" data-s="${s.id}" type="button" aria-label="Remove section">${ic('trash')}</button>` : ''}</td></tr>`;
            }).join('') || '<tr><td colspan="6" class="muted center pad">No sections. Add one to approve parts of the cut separately.</td></tr>'}</tbody></table></div>
            ${manage && v.status !== 'approved' ? `<form data-form="addSec" class="addsec"><input name="name" placeholder="Section name" required><input name="start" placeholder="Start 00:00:00:00" required class="mono"><input name="end" placeholder="End ${CF.tc(v.duration * v.fps, v.fps)}" required class="mono"><button class="btn sm">${ic('plus')} Add section</button></form>` : ''}
          </div>
          <div class="stack">
            <div class="card"><div class="card-head"><h2>Sign-off log</h2></div>
              <ul class="activity">${log.map((a) => `<li>${avatar(a.userId, 'sm')}<p><b>${esc(S.user(a.userId).name)}</b> ${esc(a.text)}<small>${rel(a.at)}</small></p></li>`).join('') || '<li class="muted small">No sign-offs yet.</li>'}</ul></div>
            <div class="card"><h2>Open comments</h2><p class="muted small">${openV ? `${openV} comment${openV === 1 ? '' : 's'} on this version still open.` : 'All comments on this version are resolved.'}</p><a class="btn sm" href="#/p/${p.id}/checklist?v=${v.id}">View checklist</a></div>
          </div>
        </div>`, { project: p, active: 'approvals', crumbs }),
      actions: {
        pickV(el) { location.hash = `#/p/${p.id}/approvals/${el.value}`; },
        sec(el) { S.setSection(p, v, el.dataset.s, el.dataset.st, me.id); },
        async delSec(el) { if (await CF.confirm('Remove section?', 'Its approval status is lost.', 'Remove', true)) S.removeSection(v, el.dataset.s); },
        approveV() { CF.approveDialog(p, v); },
        async reqChanges() { CF.changesDialog(p, v); },
        async reopen() { if (await CF.confirm(`Reopen ${v.name}?`, 'The approval is withdrawn and the version goes back to review.', 'Reopen')) S.setVersionStatus(p, v, 'in_review', me.id); },
        record() {
          const lines = [`CutFlow approval record`, ``, `Project: ${p.name}`, `Client: ${p.client || '-'}`, `Version: ${v.name} (${v.width}x${v.height}, ${v.fps} fps, ${fmtDur(v.duration)})`,
            `Approved by: ${S.user(v.approvedBy).name} <${S.user(v.approvedBy).email}>`, `Approved at: ${new Date(v.approvedAt).toISOString()}`, v.approvalNote ? `Note: ${v.approvalNote}` : '', ``, `Sections:`,
            ...v.sections.map((s) => `  - ${s.name} ${CF.tc(s.start * v.fps, v.fps)}-${CF.tc(s.end * v.fps, v.fps)}: ${s.status}${s.by ? ` by ${S.user(s.by).name} at ${new Date(s.at).toISOString()}` : ''}`),
            ``, `Comments: ${vc.length} total, ${vc.length - openV} resolved, ${openV} open`, ...vc.map((c) => `  [${CF.tcSpan(c, v.fps)}] ${c.status.toUpperCase()} ${S.user(c.authorId).name}: ${c.text}`)];
          download(`${p.name.replace(/\W+/g, '-')}-${v.name.replace(/\W+/g, '-')}-approval.txt`, lines.filter((x) => x !== '').join('\n'));
        },
      },
      forms: {
        addSec(f, d) {
          const a = CF.parseTC(d.start, v.fps), b = CF.parseTC(d.end, v.fps);
          if (a == null || b == null || b <= a) { toast('Enter start and end as timecodes, e.g. 00:00:08:00, with end after start.', 'error'); return; }
          S.addSection(v, { name: d.name.trim(), start: a / v.fps, end: Math.min(b / v.fps, v.duration) });
          toast('Section added');
        },
      },
    };
  });

  CF.approveDialog = function (p, v, after) {
    const me = S.me();
    const open = p.comments.filter((c) => c.versionId === v.id && c.status === 'open').length;
    const d = modal(`<form class="mbody"><h2>Approve ${esc(v.name)}?</h2>
      <ul class="check-sum"><li>${ic('check')} ${v.sections.filter((s) => s.status === 'approved').length} of ${v.sections.length} sections approved</li>
      <li class="${open ? 'warn' : ''}">${ic(open ? 'help' : 'check')} ${open ? `${open} comment${open === 1 ? ' is' : 's are'} still open` : 'All comments resolved'}</li>
      <li>${ic('check')} Your approval is recorded with your name and time</li></ul>
      <label class="field"><span>Note to the editor (optional)</span><textarea name="note" rows="3" placeholder="e.g. Lovely work, ship it."></textarea></label>
      <label class="check"><input type="checkbox" required name="ok"> I approve ${esc(v.name)} of ${esc(p.name)} for delivery</label>
      <div class="mfoot"><button class="btn" data-close type="button">Not yet</button><button class="btn primary">${ic('check')} Approve version</button></div></form>`);
    d.querySelector('form').addEventListener('submit', (e) => {
      e.preventDefault(); e.stopPropagation();
      S.setVersionStatus(p, v, 'approved', me.id, e.target.note.value.trim());
      d.close(); toast(`${v.name} approved`);
      if (after) after(); else location.hash = `#/p/${p.id}/approvals/${v.id}`;
    });
  };
  CF.changesDialog = function (p, v) {
    const me = S.me();
    const d = modal(`<form class="mbody"><h2>Request changes on ${esc(v.name)}?</h2>
      <p class="muted">The editor is notified. Leave frame comments in the review so they know exactly what to change.</p>
      <label class="field"><span>Summary (optional, added as a comment on the first frame)</span><textarea name="note" rows="3"></textarea></label>
      <div class="mfoot"><button class="btn" data-close type="button">Cancel</button><button class="btn primary">Request changes</button></div></form>`);
    d.querySelector('form').addEventListener('submit', (e) => {
      e.preventDefault(); e.stopPropagation();
      const note = e.target.note.value.trim();
      if (note) S.addComment(p, { versionId: v.id, frame: 0, text: note, priority: 'high' }, me.id);
      S.setVersionStatus(p, v, 'changes', me.id);
      d.close(); toast('Changes requested');
    });
  };

  /* =================== Team =================== */
  R.add(/^#\/p\/(\w+)\/team$/, (ctx) => {
    const p = needProject(ctx.params[0]); if (!p) return { html: '' };
    const me = ctx.me;
    const manage = S.can(p, me.id, 'manage');
    const owners = p.members.filter((m) => m.role === 'Owner').length;
    const roles = ['Owner', 'Editor', 'Reviewer', 'Viewer'];
    const links = p.shareLinks;
    return {
      title: 'Team',
      html: shell(`
        <div class="page-head"><div><h1>Team and access</h1><p class="muted">${esc(p.name)} · ${p.members.length} people · ${links.filter((l) => S.linkValid(l)).length} active review links</p></div>
          ${S.latest(p) ? `<button class="btn" data-act="share" type="button">${ic('share')} New review link</button>` : ''}</div>
        <div class="grid-2 wide-left">
          <div class="stack">
            <div class="card flush"><div class="table-wrap"><table class="table">
              <thead><tr><th>Person</th><th>Role</th><th>Comments</th><th>Added</th><th></th></tr></thead>
              <tbody>${p.members.map((m) => {
                const u = S.user(m.userId);
                const lastOwner = m.role === 'Owner' && owners === 1;
                return `<tr><td><div class="pcell">${avatar(u)}<div><b>${esc(u.name)}${u.id === me.id ? ' (you)' : ''}</b><small>${u.guest ? 'Guest via review link' : `@${esc(u.username)}${u.pw ? '' : ' · <span class="pill amber">Invited, no password yet</span>'}`}</small></div></div></td>
                  <td>${manage && !lastOwner && m.role !== 'Guest' ? `<select data-change="role" data-u="${u.id}" aria-label="Role for ${esc(u.name)}">${roles.map((r) => `<option ${r === m.role ? 'selected' : ''}>${r}</option>`).join('')}</select>` : `<span class="pill ${m.role === 'Owner' ? 'violet' : 'grey'}">${m.role}</span>`}</td>
                  <td>${p.comments.filter((c) => c.authorId === u.id).length}</td><td class="muted">${fmtDate(m.addedAt)}</td>
                  <td class="r nowrap">${manage && u.id !== me.id && u.pw && !u.guest ? `<button class="btn sm ghost" data-act="resetPw" data-u="${u.id}" type="button" title="They choose a new password at their next sign-in">Reset password</button>` : ''}${manage && !lastOwner && u.id !== me.id ? `<button class="icon-btn" data-act="rm" data-u="${u.id}" type="button" aria-label="Remove ${esc(u.name)}">${ic('trash')}</button>` : ''}</td></tr>`;
              }).join('')}</tbody></table></div></div>
            <div class="card flush"><div class="card-head pad"><h2>Review links</h2></div><div class="table-wrap"><table class="table">
              <thead><tr><th>Version</th><th>Permissions</th><th>Views</th><th>Expires</th><th>Status</th><th></th></tr></thead>
              <tbody>${links.map((l) => {
                const ok = S.linkValid(l);
                return `<tr><td>${esc(S.version(p, l.versionId).name)}</td><td>${l.allowComments ? 'Comment' : 'View'}${l.allowApprove ? ' + approve' : ''}</td><td>${l.views}</td>
                  <td>${l.expiresAt ? fmtDate(l.expiresAt) : 'Never'}</td><td>${ok ? '<span class="badge green">Active</span>' : `<span class="badge grey">${l.revoked ? 'Revoked' : 'Expired'}</span>`}</td>
                  <td class="r nowrap">${ok ? `<button class="btn sm" data-act="copyL" data-t="${l.token}" type="button">Copy</button>${manage || l.createdBy === me.id ? ` <button class="btn sm ghost" data-act="revoke" data-t="${l.token}" type="button">Revoke</button>` : ''}` : ''}</td></tr>`;
              }).join('') || '<tr><td colspan="6" class="muted center pad">No review links yet.</td></tr>'}</tbody></table></div></div>
          </div>
          <div class="stack">
            ${manage ? `<form class="card stack" data-form="invite"><h2>Add people</h2>
              <label class="field"><span>Name</span><input name="name" required placeholder="Full name"></label>
              <label class="field"><span>Username</span><input name="username" required autocapitalize="none" spellcheck="false" maxlength="24" placeholder="e.g. priya.n"><small class="muted">An existing account, or a new username. New people choose their own password when they first sign in.</small></label>
              <label class="field"><span>Email (optional)</span><input name="email" type="email" placeholder="name@company.com"></label>
              <label class="field"><span>Role</span><select name="role"><option>Reviewer</option><option>Editor</option><option>Viewer</option><option>Owner</option></select></label>
              <button class="btn primary">${ic('plus')} Add to project</button>
              <p class="note small">To work as them on this browser: account menu → Switch account, then sign in with their username.</p></form>` : ''}
            <div class="card"><h2>What each role can do</h2>
              <table class="perm"><thead><tr><th></th><th>Owner</th><th>Editor</th><th>Reviewer</th><th>Viewer</th></tr></thead><tbody>
              ${[['Watch and download', 1, 1, 1, 1], ['Comment and reply', 1, 1, 1, 0], ['Approve sections', 1, 1, 1, 0], ['Upload versions', 1, 1, 0, 0], ['Resolve comments', 1, 1, 0, 0], ['Manage team', 1, 0, 0, 0]]
                .map((r) => `<tr><td>${r[0]}</td>${r.slice(1).map((x) => `<td>${x ? ic('check', 'ok') : '<span class="muted">–</span>'}</td>`).join('')}</tr>`).join('')}</tbody></table></div>
          </div>
        </div>`, { project: p, active: 'team', crumbs: [['Projects', '#/projects'], [p.name, '#/p/' + p.id], ['Team']] }),
      actions: {
        share() { CF.shareModal(p, S.latest(p).id); },
        role(el) { S.setRole(p, el.dataset.u, el.value); toast('Role updated'); },
        async rm(el) { const u = S.user(el.dataset.u); if (await CF.confirm(`Remove ${u.name}?`, 'They lose access to this project. Their comments stay.', 'Remove', true)) S.removeMember(p, u.id); },
        copyL(el) { copy(CF.linkUrl(p.shareLinks.find((l) => l.token === el.dataset.t))); },
        async resetPw(el) { const u = S.user(el.dataset.u); if (await CF.confirm(`Reset ${u.name}’s password?`, `Their current password stops working. The next time someone signs in as @${esc(u.username)} they choose a new password, so only do this for someone who forgot theirs.`, 'Reset password', true)) { S.resetPassword(u.id); toast('Password reset'); } },
        async revoke(el) { if (await CF.confirm('Revoke link?', 'People with this link can no longer open the review.', 'Revoke', true)) S.revokeLink(p, p.shareLinks.find((l) => l.token === el.dataset.t)); },
      },
      forms: {
        invite(f, d) {
          const un = CF.slugUser(d.username);
          if (!S.validUsername(un)) { toast('Usernames are 3 to 24 characters: letters, numbers, dots, dashes or underscores.', 'error'); return; }
          const ex = S.findUserByUsername(un) || (d.email && S.findUserByEmail(d.email));
          if (ex && ex.guest) { toast('That username belongs to a guest. Choose another.', 'error'); return; }
          if (ex && p.members.some((m) => m.userId === ex.id)) { toast(`${ex.name} is already on this project.`, 'error'); return; }
          const u = S.addMember(p, { name: d.name.trim(), username: un, email: d.email.trim(), role: d.role }, me.id);
          toast(ex ? `${u.name} added as ${d.role}` : `${u.name} invited as @${u.username}. They set a password when they first sign in.`);
        },
      },
    };
  });

  /* =================== Notifications =================== */
  R.add(/^#\/notifications$/, (ctx) => {
    const me = ctx.me;
    const tab = ctx.query.get('t') || 'all';
    const all = S.notificationsFor(me.id);
    const list = all.filter((n) => tab === 'all' || (tab === 'unread' ? !n.read : n.kind === 'mention'));
    const startToday = new Date(); startToday.setHours(0, 0, 0, 0);
    const today = list.filter((n) => n.at >= +startToday), earlier = list.filter((n) => n.at < +startToday);
    const kindIc = { comment: 'msg', mention: 'msg', approval: 'flag', version: 'upload', team: 'users' };
    const item = (n) => { const p = S.project(n.projectId); return `<li class="${n.read ? '' : 'unread'}"><a href="${esc(n.link)}" data-act="openN" data-id="${n.id}"><span class="n-ic ${n.kind}">${ic(kindIc[n.kind] || 'bell')}</span><span class="n-body"><span>${esc(n.text)}</span><small>${p ? esc(p.name) + ' · ' : ''}${rel(n.at)}</small></span>${n.read ? '' : '<i class="dot"></i>'}</a></li>`; };
    return {
      title: 'Notifications',
      html: shell(`
        <div class="page-head"><div><h1>Notifications</h1><p class="muted">${S.unreadCount(me.id)} unread</p></div>
          <button class="btn" data-act="readAll" type="button" ${S.unreadCount(me.id) ? '' : 'disabled'}>${ic('checks')} Mark all as read</button></div>
        <div class="chips mb">${[['all', 'All'], ['unread', 'Unread'], ['mention', 'Mentions and assignments']].map(([k, l]) => `<a class="chip ${tab === k ? 'on' : ''}" href="#/notifications?t=${k}">${l}</a>`).join('')}</div>
        <div class="card flush">
          ${list.length ? `${today.length ? `<h3 class="group">Today</h3><ul class="notifs">${today.map(item).join('')}</ul>` : ''}${earlier.length ? `<h3 class="group">Earlier</h3><ul class="notifs">${earlier.map(item).join('')}</ul>` : ''}`
            : empty('bell', 'You are all caught up', 'New comments, mentions, uploads and approvals on your projects show up here.')}
        </div>`, { active: 'notifications', crumbs: [['Notifications']] }),
      actions: {
        openN(el) { S.markRead([el.dataset.id]); location.hash = el.getAttribute('href'); },
        readAll() { S.markRead(all.map((n) => n.id)); },
      },
    };
  });

  /* =================== Settings =================== */
  R.add(/^#\/settings$/, (ctx) => {
    const me = ctx.me;
    const pr = S.prefs();
    const colors = ['#7C5CFC', '#F97316', '#10B981', '#EC4899', '#0EA5E9', '#EAB308', '#EF4444', '#14B8A6'];
    const sw = (k, label, hint) => `<label class="switch row-between"><span><b>${label}</b><small class="muted">${hint}</small></span><input type="checkbox" data-change="pref" data-k="${k}" ${pr[k] ? 'checked' : ''}><span></span></label>`;
    return {
      title: 'Settings',
      refresh() {},
      html: shell(`
        <div class="page-head"><div><h1>Settings</h1><p class="muted">Your profile, playback and data.</p></div></div>
        <div class="grid-2">
          <form class="card stack" data-form="profile"><h2>Profile</h2>
            <div class="row">${avatar(me, 'lg')}<div><b>${esc(me.name)}</b><small class="muted block">@${esc(me.username)}</small></div></div>
            <label class="field"><span>Full name</span><input name="name" value="${esc(me.name)}" required></label>
            <label class="field"><span>Username</span><input value="@${esc(me.username)}" disabled></label>
            <label class="field"><span>Email (optional)</span><input name="email" type="email" value="${esc(me.email)}"></label>
            <label class="field"><span>Job title</span><input name="title" value="${esc(me.title || '')}" placeholder="e.g. Video editor"></label>
            <fieldset class="field"><legend>Avatar colour</legend><div class="swatches">${colors.map((c) => `<label><input type="radio" name="color" value="${c}" ${me.color === c ? 'checked' : ''}><span style="background:${c}"></span></label>`).join('')}</div></fieldset>
            <div class="row end"><button class="btn primary">Save profile</button></div>
          </form>
          <div class="stack">
            <form class="card stack" data-form="password" novalidate><h2>Password</h2>
              ${pwField('current', 'Current password', 'current-password')}
              ${pwField('next', 'New password', 'new-password', 'minlength="8"')}
              ${pwField('next2', 'Confirm new password', 'new-password')}
              <div class="row end"><button class="btn primary">Change password</button></div>
            </form>
            <div class="card stack"><h2>Playback</h2>
              ${sw('showAnnotations', 'Show drawings on the frame', 'Display reviewers’ drawings when the playhead is on their frame')}
              ${sw('pauseOnType', 'Pause while typing a comment', 'The frame stays fixed while you write')}
              ${sw('loop', 'Loop playback', 'Start again from the first frame at the end')}
              <label class="field"><span>Default frame rate for uploads</span><select data-change="pref" data-k="defaultFps">${[23.976, 24, 25, 29.97, 30, 50, 59.94, 60].map((f) => `<option value="${f}" ${f === pr.defaultFps ? 'selected' : ''}>${f} fps</option>`).join('')}</select></label>
            </div>
            <div class="card stack"><h2>Your data</h2>
              <p class="muted small">Projects are stored in this browser’s local storage and uploaded videos in IndexedDB. Exports include project data only, not video files.</p>
              <div class="row wrap"><button class="btn" data-act="exportAll" type="button">${ic('download')} Export data (JSON)</button>
              <label class="btn">${ic('upload')} Import data<input type="file" accept="application/json,.json" data-change="importAll" hidden></label>
              <button class="btn danger" data-act="resetAll" type="button">${ic('trash')} Erase everything</button></div>
            </div>
          </div>
        </div>`, { active: 'settings', crumbs: [['Settings']] }),
      forms: {
        async password(f, d) {
          formErr(f, '');
          if (d.next !== d.next2) { formErr(f, 'The new passwords do not match.'); return; }
          busy(f, true);
          try { await S.changePassword(me.id, d.current, d.next); f.reset(); toast('Password changed'); } catch (e) { formErr(f, e.message); }
          busy(f, false);
        },
        profile(f, d) {
          const ex = d.email.trim() && S.findUserByEmail(d.email);
          if (ex && ex.id !== me.id) { toast('Another person already uses that email.', 'error'); return; }
          S.updateProfile(me.id, { name: d.name.trim(), email: d.email.trim(), title: d.title.trim(), color: d.color || me.color });
          toast('Profile saved'); Router.render();
        },
      },
      actions: {
        pref(el) { const k = el.dataset.k; S.setPref(k, el.type === 'checkbox' ? el.checked : parseFloat(el.value)); toast('Saved'); },
        exportAll() { download(`cutflow-export-${new Date().toISOString().slice(0, 10)}.json`, S.exportJSON(), 'application/json'); },
        importAll(el) {
          const f = el.files[0]; if (!f) return;
          f.text().then(async (t) => {
            if (!(await CF.confirm('Replace all data?', 'Importing replaces every project in this browser with the file’s contents.', 'Import', true))) return;
            try { S.importJSON(t); toast('Data imported'); Router.render(); } catch (e) { toast(e.message, 'error'); }
          });
        },
        async resetAll() {
          if (await CF.confirm('Erase everything?', 'All projects, comments, people and uploaded videos are deleted from this browser.', 'Erase everything', true)) {
            await S.resetAll(); location.hash = '#/login'; Router.render();
          }
        },
      },
    };
  });
})();
