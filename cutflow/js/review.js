/* CutFlow – the review screen (player, timeline, frame comments, drawings) and guest review links. */
(function () {
  'use strict';
  const CF = window.CF;
  const S = CF.Store;
  const { $, $$, esc, avatar, rel, fmtDate, badge, pri, fmtText, copy, ic, toast, shell, Router, thumb } = CF;
  const R = Router;
  const COLORS = ['#EF4444', '#F59E0B', '#22C55E', '#3B82F6', '#FFFFFF'];

  /* =================== member review =================== */
  R.add(/^#\/p\/(\w+)\/review(?:\/(\w+))?$/, (ctx) => {
    const p = S.project(ctx.params[0]);
    if (!p || !S.role(p, ctx.me.id)) { setTimeout(() => { toast('That project was not found.', 'error'); location.replace('#/projects'); }); return { html: '' }; }
    const v = S.version(p, ctx.params[1]) || S.latest(p);
    if (!v) {
      return { html: shell(`<div class="card"><div class="empty">${ic('film', 'big')}<h3>No cut to review yet</h3><p class="muted">Upload the first version to start.</p>${S.can(p, ctx.me.id, 'upload') ? `<a class="btn primary" href="#/p/${p.id}/upload">Upload Version 1</a>` : ''}</div></div>`, { project: p, active: 'review', crumbs: [['Projects', '#/projects'], [p.name, '#/p/' + p.id], ['Review']] }) };
    }
    return reviewView({ pid: p.id, vid: v.id, me: ctx.me, query: ctx.query });
  });

  /* =================== guest review link =================== */
  R.add(/^#\/r\/(\w+)$/, (ctx) => {
    const token = ctx.params[0];
    const found = S.findLink(token);
    const me = S.me();
    const dead = (msg) => ({ title: 'Review link', html: `<div class="guest-wrap"><div class="card join">${ic('logo')}<h1>Link unavailable</h1><p class="muted">${msg}</p><a class="btn" href="#/login">Go to CutFlow</a></div></div>` });
    if (!found || !found.v) return dead('This review link does not exist in this browser. CutFlow stores reviews locally, so links open only in the browser that created them.');
    if (!S.linkValid(found.l)) return dead(`This review link ${found.l.revoked ? 'was revoked' : 'has expired'}. Ask ${esc(S.user(found.l.createdBy).name)} for a new one.`);
    const { p, l, v } = found;
    sessionStorage.setItem('cutflow.guestLink', '#/r/' + token);
    const member = me && !me.guest && S.role(p, me.id) && S.role(p, me.id) !== 'Guest';
    if (me && me.guest && S.role(p, me.id)) return reviewView({ pid: p.id, vid: v.id, me, query: ctx.query, link: l });
    const by = S.user(l.createdBy);
    return {
      title: 'Join review',
      html: `<div class="guest-wrap"><form class="card join" data-form="join">
        <a class="brand" href="#/r/${token}">${ic('logo')}<span>CutFlow</span></a>
        <p class="muted">${avatar(by, 'xs')} <b>${esc(by.name)}</b> invited you to review</p>
        <div class="join-thumb">${thumb(v)}<span class="play-ov">${ic('play')}</span></div>
        <h1>${esc(p.name)}</h1><p class="muted">${esc(v.name)}${p.client ? ' · ' + esc(p.client) : ''} · ${l.allowComments ? 'You can leave frame comments' : 'View only'}${l.allowApprove ? ' and approve' : ''}</p>
        ${member ? `<div class="note">${ic('help')}<span>You are signed in as <b>${esc(me.name)}</b> (${esc(S.role(p, me.id))}). <a href="#/p/${p.id}/review/${v.id}">Open as ${esc(me.name.split(' ')[0])}</a>, or join below to see what a guest sees. Guest sessions last until this tab is closed.</span></div>` : ''}
        <label class="field"><span>Your name</span><input name="name" required autocomplete="name" autofocus></label>
        <label class="field"><span>Email (optional, for notifications)</span><input name="email" type="email" autocomplete="email"></label>
        <button class="btn primary block">Start reviewing</button>
        <p class="note small">No account needed. Your name is shown next to your comments.</p>
      </form></div>`,
      forms: {
        join(f, d) { S.joinAsGuest(p, l, { name: d.name.trim(), email: d.email.trim() }); R.render(); },
      },
    };
  }, { public: true });

  /* =================== the review screen =================== */
  function reviewView({ pid, vid, me, query, link }) {
    let p = S.project(pid), v = S.version(p, vid);
    const guest = !!link;
    const can = (a) => (guest && S.role(p, me.id) === 'Guest') ? (a === 'comment' ? link.allowComments : a === 'approve' ? link.allowApprove : false) : S.can(p, me.id, a);
    const prefs = S.prefs();
    const st = {
      selected: query.get('c') || null, tab: 'all', q: '', prio: 'any', mine: false,
      draft: [], annotating: false, annoFrame: null, in: null, out: null, tool: 'arrow', color: COLORS[0],
    };
    let player = null, overlay = null, capEl = null, keyH = null, lastFrame = -1, missing = false;

    const crumbs = [['Projects', '#/projects'], [p.name, '#/p/' + p.id], ['Review']];
    const body = `
      <div class="review ${guest ? 'is-guest' : ''}">
        <div class="rv-head" id="rv-head"></div>
        <div class="rv-grid">
          <section class="rv-main">
            <div class="stage" id="stage">
              <div class="anno-tools" id="anno-tools" hidden>
                ${['arrow', 'rect', 'ellipse', 'pen'].map((t) => `<button type="button" data-act="tool" data-t="${t}" class="${t === 'arrow' ? 'on' : ''}" aria-label="${t}" title="${t[0].toUpperCase() + t.slice(1)}">${ic(t)}</button>`).join('')}
                <hr>${COLORS.map((c, i) => `<button type="button" data-act="color" data-c="${c}" class="sw ${i ? '' : 'on'}" style="--sw:${c}" aria-label="Colour ${c}"></button>`).join('')}
                <hr><button type="button" data-act="undo" aria-label="Undo" title="Undo">${ic('undo')}</button><button type="button" data-act="clearDraw" aria-label="Clear drawing" title="Clear">${ic('trash')}</button>
              </div>
              <div class="anno-hint" id="anno-hint" hidden>Drawing on ${'<b id="anno-tc"></b>'} · drag on the frame · <button type="button" data-act="annoDone" class="link">Done</button></div>
            </div>
            <div class="transport" id="transport">
              <button class="icon-btn" data-act="step" data-n="-1" type="button" aria-label="Previous frame" title="Previous frame (←)">${ic('prev')}</button>
              <button class="play-btn" data-act="toggle" type="button" aria-label="Play" title="Play or pause (Space)" id="play-btn">${ic('play')}</button>
              <button class="icon-btn" data-act="step" data-n="1" type="button" aria-label="Next frame" title="Next frame (→)">${ic('next')}</button>
              <button class="tcd" id="tcd" data-act="editTC" type="button" title="Jump to timecode">00:00:00:00</button>
              <span class="muted small nowrap" id="framed">Frame 0</span>
              <span class="grow"></span>
              <select id="rate" aria-label="Playback speed" title="Speed">${[0.25, 0.5, 1, 1.5, 2].map((r) => `<option value="${r}" ${r === 1 ? 'selected' : ''}>${r}×</option>`).join('')}</select>
              <button class="icon-btn ${prefs.loop ? 'on' : ''}" data-act="loop" type="button" aria-label="Loop" aria-pressed="${prefs.loop}" title="Loop">${ic('loop')}</button>
              <button class="icon-btn ${prefs.showAnnotations ? 'on' : ''}" data-act="showAnno" type="button" aria-label="Show drawings" aria-pressed="${prefs.showAnnotations}" title="Show drawings">${ic('eye')}</button>
              <span id="cc-wrap"></span>
              <button class="icon-btn" data-act="mute" type="button" aria-label="Mute" id="mute-btn" title="Sound">${ic('vol')}</button>
              <button class="icon-btn" data-act="full" type="button" aria-label="Full screen" title="Full screen">${ic('full')}</button>
            </div>
            <div class="timeline" id="timeline">
              <div class="tl-sections" id="tl-sections"></div>
              <div class="tl-track" id="tl-track"><i class="tl-fill" id="tl-fill"></i><i class="tl-range" id="tl-range" hidden></i><div class="tl-markers" id="tl-markers"></div><b class="tl-head" id="tl-head"></b></div>
              <div class="tl-tip" id="tl-tip" hidden></div>
            </div>
            <div id="composer-wrap"></div>
          </section>
          <aside class="rv-side">
            <div class="cm-head">
              <div class="tabs" role="tablist" id="cm-tabs"></div>
              <div class="cm-filters"><div class="mini-search">${ic('search')}<input id="cm-q" placeholder="Search comments" aria-label="Search comments"></div>
                <select id="cm-prio" aria-label="Priority"><option value="any">Any priority</option><option value="high">High</option><option value="medium">Medium</option><option value="low">Low</option></select>
                <label class="check small"><input type="checkbox" id="cm-mine"> Mine</label></div>
            </div>
            <ul class="cm-list" id="cm-list" aria-live="polite"></ul>
          </aside>
        </div>
      </div>`;

    const html = guest
      ? `<div class="guest-app"><header class="top guest-top"><a class="brand" href="${'#/r/' + link.token}">${ic('logo')}<span>CutFlow</span></a><div class="crumbs"><span class="cur">${esc(p.name)}</span></div><span class="grow"></span><span class="muted small">Reviewing as</span> ${avatar(me, 'sm')} <b class="small">${esc(me.name)}</b><button class="btn sm ghost" data-act="leave" type="button">Leave</button></header><main id="view" class="view" tabindex="-1">${body}</main></div>`
      : shell(body, { project: p, active: 'review', crumbs });

    /* ---------- renderers ---------- */
    function renderHead() {
      const latest = S.latest(p);
      $('#rv-head').innerHTML = `
        <div class="rv-title">
          <h1>${esc(p.name)}</h1>
          ${guest ? `<span class="pill grey">${esc(v.name)}</span>` : `<select data-change="pickV" aria-label="Version">${p.versions.slice().reverse().map((x) => `<option value="${x.id}" ${x.id === v.id ? 'selected' : ''}>${esc(x.name)}${x === latest ? ' (latest)' : ''}</option>`).join('')}</select>`}
          ${badge(v.status)}
          ${v !== latest && !guest ? `<a class="small" href="#/p/${p.id}/review/${latest.id}">Go to latest</a>` : ''}
        </div>
        <div class="row">
          ${!guest && p.versions.length > 1 ? `<a class="btn sm" href="#/p/${p.id}/versions?a=${(p.versions[p.versions.indexOf(v) - 1] || v).id}&b=${v.id}">${ic('compare')} Compare</a>` : ''}
          ${!guest ? `<button class="btn sm" data-act="share" type="button">${ic('share')} Share</button>` : ''}
          ${can('approve') && v.status !== 'approved' ? `<button class="btn sm" data-act="changes" type="button">Request changes</button><button class="btn sm primary" data-act="approve" type="button">${ic('check')} Approve</button>` : ''}
          ${v.status === 'approved' ? `<span class="approved-tag">${ic('check')} Approved by ${esc(S.user(v.approvedBy).name)}</span>` : ''}
        </div>`;
    }

    function renderComposer() {
      const w = $('#composer-wrap');
      if (!can('comment')) { w.innerHTML = `<p class="muted small pad">${guest ? 'This link is view only.' : 'Viewers can watch but not comment.'}</p>`; return; }
      w.innerHTML = `<form class="composer" data-form="post" id="composer">
        ${avatar(me)}
        <div class="cmp-body">
          <div class="cmp-top"><span class="tcchip" id="cmp-tc" title="Comment is pinned to this frame">${ic('clock')} <span>00:00:00:00</span></span><span class="muted small" id="cmp-hint">Pinned to the current frame</span><span class="grow"></span>
            <button type="button" class="btn sm" data-act="markIn" title="Start a range at this frame (I)">Set start</button><button type="button" class="btn sm" data-act="markOut" title="End the range at this frame (O)">Set end</button><button type="button" class="btn sm ghost" data-act="markClear" id="cmp-clear" title="Clear the range (X)" hidden>Clear</button></div>
          <textarea name="text" id="cmp-text" rows="2" placeholder="Leave feedback on this frame. Use @name to mention someone." maxlength="2000"></textarea>
          <div class="cmp-row">
            <button type="button" class="btn sm ${st.draft.length ? 'on' : ''}" data-act="annotate" id="anno-btn" title="Draw on the frame (A)">${ic('pen')} <span>${st.draft.length ? `Drawing (${st.draft.length})` : 'Draw'}</span></button>
            <select name="priority" aria-label="Priority"><option value="low">Low</option><option value="medium" selected>Medium</option><option value="high">High</option></select>
            ${!guest || S.role(p, me.id) !== 'Guest' ? `<select name="assignee" aria-label="Assign to"><option value="">Unassigned</option>${p.members.filter((m) => m.role !== 'Guest').map((m) => `<option value="${m.userId}">${esc(S.user(m.userId).name)}</option>`).join('')}</select>` : ''}
            <span class="grow"></span>
            <button class="btn sm primary" id="cmp-post">Post</button>
          </div>
        </div></form>`;
      const ta = $('#cmp-text');
      ta.addEventListener('focus', () => { if (S.prefs().pauseOnType && player) player.pause(); });
      ta.addEventListener('keydown', (e) => {
        if (e.key === 'Enter' && (e.metaKey || e.ctrlKey)) { e.preventDefault(); $('#composer').requestSubmit(); }
        if (e.key === 'Escape') ta.blur();
      });
    }

    function filtered() {
      const q = st.q.toLowerCase();
      return S.comments(p, v.id).filter((c) => (st.tab === 'all' || c.status === st.tab) &&
        (st.prio === 'any' || c.priority === st.prio) &&
        (!st.mine || c.authorId === me.id || c.assigneeId === me.id) &&
        (!q || c.text.toLowerCase().includes(q) || c.replies.some((r) => r.text.toLowerCase().includes(q)) || S.user(c.authorId).name.toLowerCase().includes(q)));
    }

    function renderList() {
      const all = S.comments(p, v.id);
      const n = (s) => all.filter((c) => s === 'all' || c.status === s).length;
      $('#cm-tabs').innerHTML = [['all', 'All'], ['open', 'Open'], ['resolved', 'Resolved']].map(([k, l]) => `<button role="tab" type="button" aria-selected="${st.tab === k}" data-act="tab" data-t="${k}">${l} <b>${n(k)}</b></button>`).join('');
      const list = filtered();
      const canResAll = can('resolve');
      $('#cm-list').innerHTML = list.map((c) => {
        const sel = c.id === st.selected;
        const mine = c.authorId === me.id;
        const canRes = canResAll || c.assigneeId === me.id; // people can finish tasks assigned to them
        const assignees = p.members.filter((m) => m.role !== 'Guest');
        return `<li class="cm ${c.status} ${sel ? 'sel' : ''}" data-id="${c.id}" id="cm-${c.id}">
          <div class="cm-card" data-act="select" data-id="${c.id}" tabindex="0" role="button" aria-expanded="${sel}">
            <div class="cm-top">${avatar(c.authorId, 'sm')}<b>${esc(S.user(c.authorId).name)}</b><small class="muted">${rel(c.createdAt)}</small><span class="grow"></span>${pri(c.priority)}</div>
            <div class="cm-meta"><button class="tc" type="button" data-act="seekC" data-id="${c.id}">${CF.tcSpan(c, v.fps)}</button>${c.annotation && c.annotation.length ? `<span class="muted small">${ic('pen')} drawing</span>` : ''}${c.assigneeId ? `<span class="muted small">→ ${esc(S.user(c.assigneeId).name.split(' ')[0])}</span>` : ''}${c.status === 'resolved' ? `<span class="pill green">${ic('check')} Resolved</span>` : ''}</div>
            <p>${fmtText(c.text, p)}</p>
            ${!sel && c.replies.length ? `<small class="muted">${c.replies.length} repl${c.replies.length === 1 ? 'y' : 'ies'}</small>` : ''}
          </div>
          ${sel ? `<div class="cm-thread">
            ${c.replies.map((r) => `<div class="reply">${avatar(r.authorId, 'xs')}<div><b>${esc(S.user(r.authorId).name)}</b> <small class="muted">${rel(r.createdAt)}</small><p>${fmtText(r.text, p)}</p></div></div>`).join('')}
            ${can('comment') ? `<form class="reply-f" data-form="reply" data-id="${c.id}"><input name="text" placeholder="Reply…" required maxlength="2000" aria-label="Reply"><button class="btn sm">Reply</button></form>` : ''}
            <div class="cm-actions">
              ${canRes ? `<button class="btn sm ${c.status === 'open' ? 'primary' : ''}" data-act="resolve" data-id="${c.id}" type="button">${c.status === 'open' ? ic('check') + ' Resolve' : 'Reopen'}</button>` : ''}
              ${canRes || mine ? `<select data-change="setPri" data-id="${c.id}" aria-label="Priority">${['low', 'medium', 'high'].map((x) => `<option value="${x}" ${c.priority === x ? 'selected' : ''}>${x[0].toUpperCase() + x.slice(1)}</option>`).join('')}</select>` : ''}
              ${canResAll ? `<select data-change="assign" data-id="${c.id}" aria-label="Assignee"><option value="">Unassigned</option>${assignees.map((m) => `<option value="${m.userId}" ${c.assigneeId === m.userId ? 'selected' : ''}>${esc(S.user(m.userId).name)}</option>`).join('')}</select>` : ''}
              ${c.endFrame != null && player ? `<button class="btn sm" data-act="playRange" data-id="${c.id}" type="button">${ic('loop')} Loop range</button>` : ''}
              <span class="grow"></span>
              ${!guest ? `<button class="icon-btn" data-act="copyC" data-id="${c.id}" type="button" aria-label="Copy link to comment" title="Copy link">${ic('link')}</button>` : ''}
              ${mine || S.can(p, me.id, 'manage') ? `<button class="icon-btn" data-act="delC" data-id="${c.id}" type="button" aria-label="Delete comment" title="Delete">${ic('trash')}</button>` : ''}
            </div></div>` : ''}
        </li>`;
      }).join('') || `<li class="emptyrow">${all.length ? 'No comments match these filters.' : `No comments on ${esc(v.name)} yet.${can('comment') ? ' Pause on a frame and write the first one.' : ''}`}</li>`;
      lastFrame = -1; tick();
    }

    function renderMarkers() {
      if (!player) return;
      const tf = player.totalFrames;
      const at = (f) => (f / Math.max(1, tf - 1)) * 100;
      const shown = filtered(); // the timeline follows the comment filters
      $('#tl-markers').innerHTML = shown.filter((c) => c.endFrame != null).map((c) => `<i class="mk-range ${c.priority} ${c.status} ${c.id === st.selected ? 'sel' : ''}" style="left:${at(c.frame)}%;width:${at(c.endFrame) - at(c.frame)}%"></i>`).join('') + shown.map((c) => `<button type="button" class="mk ${c.priority} ${c.status} ${c.id === st.selected ? 'sel' : ''}" style="left:${(c.frame / Math.max(1, tf - 1)) * 100}%" data-act="select" data-id="${c.id}" aria-label="Comment at ${CF.tcSpan(c, v.fps)}" title="${esc(CF.tcSpan(c, v.fps) + ' · ' + S.user(c.authorId).name + ': ' + CF.clip(c.text, 60))}"></button>`).join('');
      const d = player.duration;
      $('#tl-sections').innerHTML = v.sections.map((s) => `<span class="sec ${s.status}" style="left:${(s.start / d) * 100}%;width:${((Math.min(s.end, d) - s.start) / d) * 100}%" title="${esc(s.name)} · ${CF.STATUS[s.status][0]}">${esc(s.name)}</span>`).join('');
    }

    function tick() {
      if (!player || !document.getElementById('tcd') || !document.getElementById('tl-fill')) return;
      const f = player.frame;
      const tf = player.totalFrames;
      const pct = (f / Math.max(1, tf - 1)) * 100;
      $('#tl-fill').style.width = pct + '%';
      $('#tl-head').style.left = pct + '%';
      if (f === lastFrame) return;
      lastFrame = f;
      $('#tcd').textContent = CF.tc(f, v.fps);
      $('#framed').textContent = `Frame ${f} / ${tf - 1}`;
      updPin(f);
      if (capEl) { const t = S.prefs().showCaptions ? CF.captionAt(v, (f + 0.5) / v.fps) : ''; capEl.hidden = !t; capEl.firstChild.textContent = t; }
      // highlight comments near the playhead
      const win = Math.max(1, Math.round(v.fps / 2));
      $$('#cm-list .cm').forEach((li) => { const c = S.comment(p, li.dataset.id); li.classList.toggle('live', !!c && (c.endFrame != null ? f >= c.frame && f <= c.endFrame : Math.abs(c.frame - f) <= win)); });
      // drawings
      if (overlay && !st.annotating) {
        const show = S.prefs().showAnnotations;
        const shapes = [];
        S.comments(p, v.id).forEach((c) => {
          if (!c.annotation || !c.annotation.length) return;
          const near = c.endFrame != null ? f >= c.frame && f <= c.endFrame : player.playing ? Math.abs(c.frame - f) <= win : c.frame === f;
          if ((show || c.id === st.selected) && near) shapes.push(...c.annotation);
        });
        if (st.draft.length && st.annoFrame === f) shapes.push(...st.draft);
        overlay.show(shapes);
      }
    }

    /* The frames the next comment will cover. An unfinished range follows the playhead. */
    function pinned(f) {
      if (st.in != null) return [st.in, Math.max(st.in, st.out != null ? st.out : f)];
      const a = st.draft.length && st.annoFrame != null ? st.annoFrame : f;
      return [a, a];
    }
    function updPin(f) {
      const cmp = $('#cmp-tc span'); if (!cmp) return;
      const [a, b] = pinned(f);
      cmp.textContent = CF.tcSpan({ frame: a, endFrame: b > a ? b : null }, v.fps);
      $('#cmp-hint').textContent = st.in != null ? (st.out != null ? `Covers ${b - a + 1} frames` : 'Move to the last frame, then set the end')
        : st.draft.length || st.annotating ? 'Pinned to the frame you drew on' : 'Pinned to the current frame';
      $('#cmp-clear').hidden = st.in == null;
      const bar = $('#tl-range'), n = Math.max(1, player.totalFrames - 1);
      bar.hidden = st.in == null;
      bar.style.left = (a / n) * 100 + '%'; bar.style.width = ((b - a) / n) * 100 + '%';
    }
    function renderCC() {
      const on = S.prefs().showCaptions, edit = can('upload');
      $('#cc-wrap').innerHTML = v.captions || edit ? `<button class="icon-btn ${v.captions && on ? 'on' : ''}" data-act="cc" type="button" aria-label="Captions" ${v.captions && !edit ? `aria-pressed="${on}"` : ''} title="Captions">${ic('cc')}</button>` : '';
    }

    /* ---------- actions ---------- */
    const select = (id, { seek = true } = {}) => {
      st.selected = st.selected === id && !seek ? null : id;
      const c = S.comment(p, id);
      if (c && seek && player) { player.pause(); player.seekFrame(c.frame); }
      renderList(); renderMarkers();
      const el = $('#cm-' + id); if (el) el.scrollIntoView({ block: 'nearest', behavior: 'smooth' });
    };
    const startAnno = () => {
      if (!overlay || !can('comment') || missing) return;
      player.pause();
      st.annotating = true;
      if (st.annoFrame == null || !st.draft.length) st.annoFrame = player.frame;
      else player.seekFrame(st.annoFrame);
      overlay.tool = st.tool; overlay.color = st.color;
      overlay.startEditing(st.draft);
      overlay.onchange = () => { st.draft = overlay.draft.slice(); updAnnoBtn(); };
      $('#anno-tools').hidden = false; $('#anno-hint').hidden = false; $('#anno-tc').textContent = CF.tc(st.annoFrame, v.fps);
      $('#stage').classList.add('drawing');
      updAnnoBtn();
    };
    const stopAnno = () => {
      if (!st.annotating) return;
      st.draft = overlay.stopEditing();
      st.annotating = false;
      if (!st.draft.length) st.annoFrame = null;
      $('#anno-tools').hidden = true; $('#anno-hint').hidden = true; $('#stage').classList.remove('drawing');
      updAnnoBtn(); lastFrame = -1; tick();
    };
    const updAnnoBtn = () => {
      const b = $('#anno-btn'); if (!b) return;
      b.classList.toggle('on', st.annotating || st.draft.length > 0);
      b.querySelector('span').textContent = st.annotating ? 'Done drawing' : st.draft.length ? `Drawing (${st.draft.length})` : 'Draw';
      lastFrame = -1; tick();
    };
    const jumpComment = (dir) => {
      const list = filtered(); if (!list.length || !player) return;
      player.range = null;
      const f = player.frame;
      const c = dir > 0 ? list.find((x) => x.frame > f) || list[0] : list.slice().reverse().find((x) => x.frame < f) || list[list.length - 1];
      select(c.id);
    };

    const actions = {
      toggle() { if (player && !missing) { if (st.annotating) stopAnno(); player.toggle(); } },
      step(el) { if (player) { if (st.annotating) stopAnno(); player.step(+el.dataset.n); } },
      loop(el) { const on = !player.loop; player.loop = on; S.setPref('loop', on); el.classList.toggle('on', on); el.setAttribute('aria-pressed', on); },
      showAnno(el) { const on = !S.prefs().showAnnotations; S.setPref('showAnnotations', on); el.classList.toggle('on', on); el.setAttribute('aria-pressed', on); lastFrame = -1; tick(); },
      mute(el) { if (!player || player.v.source.type === 'demo') { toast('Sample cuts have no sound.'); return; } player.muted = !player.muted; el.innerHTML = ic(player.muted ? 'mute' : 'vol'); },
      full() { const s = $('#stage'); if (document.fullscreenElement) document.exitFullscreen(); else if (s.requestFullscreen) s.requestFullscreen().catch(() => {}); },
      editTC(el) {
        if (!player) return;
        player.pause();
        const inp = document.createElement('input');
        inp.className = 'tcd edit'; inp.value = CF.tc(player.frame, v.fps); inp.setAttribute('aria-label', 'Go to timecode');
        el.replaceWith(inp); inp.select();
        let finished = false;
        const done = (go) => {
          if (finished) return;
          finished = true;
          if (go) { const f = CF.parseTC(inp.value, v.fps); if (f != null) player.seekFrame(f); else toast('Use the format HH:MM:SS:FF', 'error'); }
          inp.replaceWith(el); lastFrame = -1; tick();
        };
        inp.addEventListener('keydown', (e) => { if (e.key === 'Enter') { e.preventDefault(); done(true); } if (e.key === 'Escape') done(false); e.stopPropagation(); });
        inp.addEventListener('blur', () => inp.isConnected && done(false));
      },
      markIn() {
        if (!player || !can('comment')) return;
        st.in = player.frame; if (st.out != null && st.out <= st.in) st.out = null;
        lastFrame = -1; tick();
      },
      markOut() {
        if (!player || !can('comment')) return;
        if (st.in == null) { toast('Set the start of the range first.', 'error'); return; }
        if (player.frame <= st.in) { toast('The end must come after the start.', 'error'); return; }
        st.out = player.frame; player.pause(); lastFrame = -1; tick();
      },
      markClear() { st.in = st.out = null; lastFrame = -1; tick(); },
      playRange(el) {
        const c = S.comment(p, el.dataset.id); if (!player || !c) return;
        if (st.annotating) stopAnno();
        player.pause(); player.seekFrame(c.frame);
        // Stop just short of the end of the file: a video that ends would leave the loop.
        const start = (c.frame + 0.5) / v.fps;
        player.range = { start, end: Math.max(start + 0.02, Math.min((c.endFrame + 1) / v.fps, player.duration - 0.1)) };
        player.play();
      },
      cc(el) {
        if (!v.captions) { CF.captionsDialog(p, v); return; }
        if (!can('upload')) { actions.ccToggle(); return; }
        CF.popmenu(el, `<div class="pm-label">${esc(v.captions.name)}</div>
          <button role="menuitem" data-act="ccToggle" type="button">${ic('eye')} ${S.prefs().showCaptions ? 'Hide' : 'Show'} captions</button>
          <button role="menuitem" data-act="ccReplace" type="button">${ic('upload')} Replace file</button>
          <button role="menuitem" data-act="ccRemove" type="button">${ic('trash')} Remove captions</button>`);
      },
      ccToggle() { CF.closeMenus(); S.setPref('showCaptions', !S.prefs().showCaptions); },
      ccReplace() { CF.closeMenus(); CF.captionsDialog(p, v); },
      async ccRemove() { CF.closeMenus(); if (await CF.confirm('Remove captions?', 'They are removed for everyone reviewing this version.', 'Remove', true)) { delete v.captions; S.save(); } },
      tab(el) { st.tab = el.dataset.t; renderList(); renderMarkers(); },
      select(el, e) { if (e.target.closest('.tc,select,input,form,.cm-actions')) return; select(el.dataset.id, { seek: st.selected !== el.dataset.id }); },
      seekC(el) { select(el.dataset.id); },
      resolve(el) { const c = S.comment(p, el.dataset.id); S.setCommentStatus(p, c, c.status === 'open' ? 'resolved' : 'open', me.id); toast(c.status === 'resolved' ? 'Comment resolved' : 'Comment reopened'); },
      setPri(el) { S.updateComment(p, S.comment(p, el.dataset.id), { priority: el.value }, me.id); },
      assign(el) { S.updateComment(p, S.comment(p, el.dataset.id), { assigneeId: el.value || null }, me.id); toast(el.value ? 'Assigned to ' + S.user(el.value).name : 'Unassigned'); },
      copyC(el) { copy(`${location.href.split('#')[0]}#/p/${p.id}/review/${v.id}?c=${el.dataset.id}`); },
      async delC(el) { if (await CF.confirm('Delete comment?', 'The comment and its replies are removed.', 'Delete', true)) { st.selected = null; S.deleteComment(p, S.comment(p, el.dataset.id)); } },
      annotate() { st.annotating ? stopAnno() : startAnno(); },
      annoDone() { stopAnno(); },
      tool(el) { st.tool = el.dataset.t; overlay.tool = st.tool; $$('#anno-tools [data-act=tool]').forEach((b) => b.classList.toggle('on', b === el)); },
      color(el) { st.color = el.dataset.c; overlay.color = st.color; $$('#anno-tools [data-act=color]').forEach((b) => b.classList.toggle('on', b === el)); },
      undo() { overlay.undo(); },
      clearDraw() { overlay.clear(); },
      pickV(el) { location.hash = `#/p/${p.id}/review/${el.value}`; },
      share() { CF.shareModal(p, v.id); },
      approve() { CF.approveDialog(p, v, () => {}); },
      changes() { CF.changesDialog(p, v); },
      leave() { sessionStorage.removeItem('cutflow.me'); S.emit(); R.render(); },
    };
    const forms = {
      post(f) {
        const text = f.text.value.trim();
        if (st.annotating) stopAnno();
        if (!text && !st.draft.length) { toast('Write a comment or draw on the frame first.', 'error'); f.text.focus(); return; }
        if (!player) return;
        const [frame, end] = pinned(player.frame);
        if (st.in != null && st.draft.length && (st.annoFrame < frame || st.annoFrame > end)) { toast('Your drawing is outside the range. Move the range or clear it.', 'error'); return; }
        const c = S.addComment(p, {
          versionId: v.id, frame, endFrame: end > frame ? end : null, text: text || '(drawing)', priority: f.priority.value,
          assigneeId: (f.assignee && f.assignee.value) || null, annotation: st.draft.length ? st.draft : null,
        }, me.id);
        st.draft = []; st.annoFrame = null; st.in = st.out = null; st.selected = c.id;
        if (st.tab === 'resolved') st.tab = 'all';
        f.text.value = '';
        renderList(); renderMarkers(); updAnnoBtn();
        const el = $('#cm-' + c.id); if (el) el.scrollIntoView({ block: 'nearest' });
        toast(`Comment pinned at ${CF.tcSpan(c, v.fps)}`);
      },
      reply(f, d) { const c = S.comment(p, f.dataset.id); if (d.text.trim()) S.addReply(p, c, d.text.trim(), me.id); },
    };

    /* ---------- mount ---------- */
    function mount() {
      renderHead();
      renderComposer();
      renderCC();
      const stage = $('#stage');
      player = CF.createPlayer(v);
      player.loop = S.prefs().loop;
      stage.insertBefore(player.el, stage.firstChild);
      player.ready.then(() => {
        overlay = new CF.Overlay(player);
        capEl = document.createElement('div'); capEl.className = 'captions'; capEl.hidden = true;
        capEl.appendChild(document.createElement('span')); player.el.appendChild(capEl);
        player.on('time', tick);
        player.on('state', () => { if (!player.playing && !(player.video && !player.video.paused)) player.range = null; /* a late pause event must not cancel a loop that just started */ const b = $('#play-btn'); if (b) { b.innerHTML = ic(player.playing ? 'pause' : 'play'); b.setAttribute('aria-label', player.playing ? 'Pause' : 'Play'); } lastFrame = -1; tick(); });
        const c = st.selected && S.comment(p, st.selected);
        const t = parseFloat(query.get('t'));
        if (c) player.seekFrame(c.frame); else if (!isNaN(t)) player.seek(t + 0.5 / v.fps); else player.seekFrame(0);
        renderMarkers(); renderList();
        if (c) { const el = $('#cm-' + c.id); if (el) el.scrollIntoView({ block: 'center' }); }
      }).catch(() => {
        missing = true;
        stage.innerHTML = `<div class="missing">${ic('film', 'big')}<p><b>The video file for ${esc(v.name)} is not in this browser.</b><br>Uploaded files are stored locally on the device that uploaded them. Comments are still listed.</p></div>`;
        $('#transport').classList.add('disabled');
        player = null;
        renderList();
      });
      $('#rate').addEventListener('change', (e) => player && player.setRate(parseFloat(e.target.value)));
      $('#cm-q').addEventListener('input', (e) => { st.q = e.target.value; renderList(); renderMarkers(); });
      $('#cm-prio').addEventListener('change', (e) => { st.prio = e.target.value; renderList(); renderMarkers(); });
      $('#cm-mine').addEventListener('change', (e) => { st.mine = e.target.checked; renderList(); renderMarkers(); });
      $('#cm-list').addEventListener('keydown', (e) => { if ((e.key === 'Enter' || e.key === ' ') && e.target.matches('.cm-card')) { e.preventDefault(); select(e.target.dataset.id, { seek: true }); } });

      // timeline scrubbing
      const track = $('#tl-track'), tip = $('#tl-tip');
      const posToFrame = (e) => { const r = track.getBoundingClientRect(); return Math.round(Math.max(0, Math.min(1, (e.clientX - r.left) / r.width)) * (player.totalFrames - 1)); };
      track.addEventListener('pointerdown', (e) => {
        if (!player || e.target.closest('.mk')) return;
        if (st.annotating) stopAnno();
        player.pause(); track.setPointerCapture(e.pointerId); player.seekFrame(posToFrame(e));
        const mv = (ev) => player.seekFrame(posToFrame(ev));
        track.addEventListener('pointermove', mv);
        track.addEventListener('pointerup', () => track.removeEventListener('pointermove', mv), { once: true });
      });
      track.addEventListener('pointermove', (e) => {
        if (!player) return;
        const r = track.getBoundingClientRect();
        tip.hidden = false; tip.textContent = CF.tc(posToFrame(e), v.fps);
        tip.style.left = Math.max(30, Math.min(r.width - 30, e.clientX - r.left)) + 'px';
      });
      track.addEventListener('pointerleave', () => { tip.hidden = true; });

      keyH = (e) => {
        if ($('dialog[open]')) return;
        const typing = e.target.closest('input,textarea,select,[contenteditable]');
        if (e.key === 'Escape') { if (st.annotating) { stopAnno(); return; } if (st.selected && !typing) { st.selected = null; renderList(); renderMarkers(); } return; }
        if (typing || e.metaKey || e.ctrlKey || e.altKey || !player) return;
        const k = e.key;
        const fps = v.fps;
        if (k === ' ' || k === 'k' || k === 'K') { e.preventDefault(); actions.toggle(); }
        else if (k === 'ArrowLeft') { e.preventDefault(); if (st.annotating) stopAnno(); player.pause(); player.seekFrame(player.frame - (e.shiftKey ? Math.round(fps) : 1)); }
        else if (k === 'ArrowRight') { e.preventDefault(); if (st.annotating) stopAnno(); player.pause(); player.seekFrame(player.frame + (e.shiftKey ? Math.round(fps) : 1)); }
        else if (k === 'j' || k === 'J') { player.range = null; player.seekFrame(player.frame - Math.round(fps * 5)); }
        else if (k === 'l' || k === 'L') { player.range = null; player.seekFrame(player.frame + Math.round(fps * 5)); }
        else if (k === 'Home') { player.range = null; e.preventDefault(); player.seekFrame(0); }
        else if (k === 'End') { player.range = null; e.preventDefault(); player.seekFrame(player.totalFrames - 1); }
        else if (k === 'i' || k === 'I') actions.markIn();
        else if (k === 'o' || k === 'O') actions.markOut();
        else if (k === 'x' || k === 'X') actions.markClear();
        else if (k === '[') jumpComment(-1);
        else if (k === ']') jumpComment(1);
        else if ((k === 'c' || k === 'C') && $('#cmp-text')) { e.preventDefault(); $('#cmp-text').focus(); }
        else if ((k === 'a' || k === 'A') && $('#cmp-text')) { e.preventDefault(); actions.annotate(); }
        else if (k === '?') CF.actions.shortcuts();
      };
      document.addEventListener('keydown', keyH);
    }

    function refresh() {
      // Data changed (here or in another tab): re-resolve objects, then update panels without touching the player.
      p = S.project(pid); v = p && S.version(p, vid);
      if (!p || !v || !S.role(p, me.id) || !S.me()) { R.render(); return; }
      renderHead(); renderCC(); renderList(); renderMarkers();
      // nav badges
      if (!guest) {
        const side = $('#side'); if (side) {
          const tmp = document.createElement('div'); tmp.innerHTML = shell('', { project: p, active: 'review', crumbs });
          side.querySelector('.nav').innerHTML = tmp.querySelector('.nav').innerHTML;
          const bell = $('.top .bell'); const nb = tmp.querySelector('.top .bell'); if (bell && nb) bell.outerHTML = nb.outerHTML;
        }
      }
    }

    return {
      title: `${v.name} · ${p.name}`,
      html, mount, refresh, actions, forms, noFocus: true,
      cleanup() { document.removeEventListener('keydown', keyH); if (overlay) overlay.destroy(); if (player) player.destroy(); },
    };
  }
})();
