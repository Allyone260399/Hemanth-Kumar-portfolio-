/* CutFlow – dashboard charts, drawn from the project data. Open is violet and resolved is cyan everywhere. */
(function () {
  'use strict';
  const CF = window.CF;
  const S = CF.Store;
  const { esc, pri } = CF;
  const pl = (n, w) => `${n} ${w}${n === 1 ? '' : 's'}`;
  const legend = '<div class="legend"><span><i></i>Open</span><span><i class="done"></i>Resolved</span></div>';
  const table = (head, rows) => `<details class="tbl"><summary>View as table</summary><div tabindex="0"><table><thead><tr>${head.map((h) => `<th>${h}</th>`).join('')}</tr></thead><tbody>${rows.map((r) => `<tr>${r.map((c) => `<td>${esc(c)}</td>`).join('')}</tr>`).join('')}</tbody></table></div></details>`;
  const split = (cs) => { const done = cs.filter((c) => c.status === 'resolved').length; return { open: cs.length - done, done, all: cs.length }; };

  /* New and resolved comments per day over the last 14 days. */
  function activity(comments) {
    const N = 14, days = [];
    for (let i = N - 1; i >= 0; i--) { const d = new Date(); d.setHours(0, 0, 0, 0); d.setDate(d.getDate() - i); days.push({ d, added: 0, done: 0 }); }
    const put = (ts, k) => { if (!ts) return; const d = new Date(ts); d.setHours(0, 0, 0, 0); const x = days.find((y) => y.d.getTime() === d.getTime()); if (x) x[k]++; };
    comments.forEach((c) => { put(c.createdAt, 'added'); if (c.status === 'resolved') put(c.resolvedAt, 'done'); });
    const max = Math.max(1, ...days.map((x) => Math.max(x.added, x.done)));
    const step = Math.ceil(max / 4), top = Math.ceil(max / step) * step;
    const x = (i) => (i / (N - 1)) * 100, y = (n) => 100 - (n / top) * 100;
    const line = (k) => days.map((v, i) => `${i ? 'L' : 'M'}${x(i).toFixed(2)} ${y(v[k]).toFixed(2)}`).join('');
    const label = (d) => d.toLocaleDateString(undefined, { month: 'short', day: 'numeric' });
    const ticks = []; for (let t = 0; t <= top; t += step) ticks.push(t);
    const series = (k, col) => `<path d="${line(k)}L100 100L0 100Z" fill="${col}" opacity=".12"/><path d="${line(k)}" fill="none" stroke="${col}" stroke-width="2" stroke-linejoin="round" stroke-linecap="round"/>`;
    return `<div class="card"><div class="card-head"><h2>Feedback, last 14 days</h2><div class="legend"><span><i></i>New</span><span><i class="done"></i>Resolved</span></div></div>
      <div class="lc" role="img" aria-label="New and resolved comments per day: ${pl(days.reduce((n, v) => n + v.added, 0), 'new comment')} and ${days.reduce((n, v) => n + v.done, 0)} resolved in the last 14 days.">
        <div class="lc-y">${ticks.map((t) => `<span style="bottom:${100 - y(t)}%">${t}</span>`).join('')}</div>
        <div class="lc-plot">${ticks.map((t) => `<hr style="top:${y(t)}%">`).join('')}
          <svg viewBox="0 0 100 100" preserveAspectRatio="none">${series('added', 'var(--s-open)')}${series('done', 'var(--s-done)')}</svg>
          ${days.map((v, i) => `<div class="lc-hit" style="left:${x(i)}%;width:${100 / (N - 1)}%" data-tip="${esc(`${label(v.d)}\n${v.added} new\n${v.done} resolved`)}"><i style="top:${y(v.added)}%;background:var(--s-open)"></i><i style="top:${y(v.done)}%;background:var(--s-done)"></i></div>`).join('')}</div>
        <div class="lc-x">${[0, 4, 9, 13].map((i) => `<span style="left:${x(i)}%">${label(days[i].d)}</span>`).join('')}</div>
      </div>${table(['Day', 'New', 'Resolved'], days.map((v) => [label(v.d), v.added, v.done]))}</div>`;
  }

  /* One stacked bar per row; the number at the end is the total. */
  function bars(rows) {
    const max = Math.max(1, ...rows.map((r) => r.all));
    return `<ul class="hbars">${rows.map((r) => `<li data-tip="${esc(`${r.name}\n${r.open} open\n${r.done} resolved`)}"><div class="hb-top"><a href="${r.href}">${esc(r.name)}</a><b>${r.all}</b></div>
      <div class="hb" style="width:${(r.all / max) * 100}%">${r.open ? `<i style="flex:${r.open}"></i>` : ''}${r.done ? `<i class="done" style="flex:${r.done}"></i>` : ''}</div></li>`).join('')}</ul>`;
  }

  CF.charts = {
    dashboard(projects) {
      const cs = projects.flatMap((p) => p.comments);
      if (!cs.length) return '';
      const t = split(cs), pct = Math.round((t.done / t.all) * 100), len = 2 * Math.PI * 42;
      const rows = projects.map((p) => Object.assign({ name: p.name, href: '#/p/' + p.id }, split(p.comments))).filter((r) => r.all).sort((a, b) => b.all - a.all);
      const shown = rows.slice(0, 5);
      const open = cs.filter((c) => c.status === 'open');
      return `<section class="viz" aria-label="Feedback overview">${activity(cs)}
        <div class="card"><div class="card-head"><h2>By project</h2>${legend}</div>${bars(shown)}${rows.length > 5 ? `<p class="muted small mt-s">Top 5 of ${rows.length} projects by comments</p>` : ''}${table(['Project', 'Open', 'Resolved'], rows.map((r) => [r.name, r.open, r.done]))}</div>
        <div class="card"><div class="card-head"><h2>Resolved</h2></div>
          <div class="ring" role="img" aria-label="${pct}% of comments resolved"><svg viewBox="0 0 100 100" fill="none" stroke-width="10"><circle cx="50" cy="50" r="42" stroke="#123B4A"/>${t.done ? `<circle cx="50" cy="50" r="42" stroke="var(--s-done)" stroke-linecap="round" stroke-dasharray="${(len * t.done) / t.all} ${len}"/>` : ''}</svg><div><b>${pct}%</b><small>${t.done} of ${t.all}</small></div></div>
          <p class="muted small mb">Still open, by priority</p>
          <ul class="prio">${['high', 'medium', 'low'].map((k) => `<li>${pri(k)}<b>${open.filter((c) => c.priority === k).length}</b></li>`).join('')}</ul></div>
      </section>`;
    },

    /* Where in the cut the comments fall. Each column opens the review at that point. */
    heat(p, v) {
      const cs = p.comments.filter((c) => c.versionId === v.id);
      if (!cs.length) return '';
      const N = 20, frames = Math.max(1, Math.round(v.duration * v.fps)), w = frames / N;
      const bins = Array.from({ length: N }, () => 0);
      cs.forEach((c) => { bins[Math.min(N - 1, Math.floor(c.frame / w))]++; });
      const max = Math.max(...bins), at = (i) => CF.tc(Math.ceil(i * w), v.fps);
      return `<div class="card"><div class="card-head"><h2>Feedback across the cut · V${v.n}</h2><span class="muted small">Most in one spot: ${max}</span></div>
        <div class="heat">${bins.map((n, i) => { const t = `${at(i)} – ${at(i + 1)}\n${pl(n, 'comment')}`; return `<a href="#/p/${p.id}/review/${v.id}?t=${(Math.ceil(i * w) / v.fps).toFixed(4)}" ${n ? '' : 'tabindex="-1"'} aria-label="${esc(t)}" data-tip="${esc(t)}">${n ? `<i style="height:${(n / Math.max(3, max)) * 100}%"></i>` : ''}</a>`; }).join('')}</div>
        <div class="heat-x"><span>${CF.tc(0, v.fps)}</span><span>${CF.tc(frames / 2, v.fps)}</span><span>${CF.tc(frames, v.fps)}</span></div></div>`;
    },

    versions(p) {
      const rows = p.versions.slice().reverse().slice(0, 5).map((v) => Object.assign({ name: v.name, href: `#/p/${p.id}/checklist?v=${v.id}&s=all` }, split(p.comments.filter((c) => c.versionId === v.id))));
      return rows.some((r) => r.all) ? `<div class="card"><div class="card-head"><h2>By version</h2>${legend}</div>${bars(rows)}</div>` : '';
    },
  };

  /* One tooltip for every chart mark. */
  let tip = null;
  const hide = () => { if (tip) { tip.remove(); tip = null; } };
  const show = (el, x, y) => {
    if (!tip) { tip = document.createElement('div'); tip.className = 'viz-tip'; document.body.appendChild(tip); }
    tip.textContent = el.dataset.tip;
    tip.style.left = Math.max(8, Math.min(innerWidth - tip.offsetWidth - 8, x + 14)) + 'px';
    tip.style.top = Math.max(8, y - tip.offsetHeight - 12) + 'px';
  };
  const mark = (e) => e.target.closest && e.target.closest('[data-tip]');
  document.addEventListener('pointermove', (e) => { const m = mark(e); if (m) show(m, e.clientX, e.clientY); else hide(); });
  document.addEventListener('focusin', (e) => { const m = mark(e); if (m && e.target.matches(':focus-visible')) { const r = m.getBoundingClientRect(); show(m, r.left, r.top); } else hide(); });
  window.addEventListener('hashchange', hide);
  window.addEventListener('scroll', hide, { passive: true });
})();
