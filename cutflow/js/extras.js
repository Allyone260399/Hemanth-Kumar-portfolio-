/* CutFlow – captions (SRT/VTT), marker export for editing software, and the printable review report. */
(function () {
  'use strict';
  const CF = window.CF;
  const S = CF.Store;
  const { $, $$, esc, avatar, fmtDate, fmtDur, badge, pri, fmtText, download, ic, toast, modal, shell, Router } = CF;
  const slug = (s) => String(s).replace(/[^\p{L}\p{N}]+/gu, '-').replace(/^-|-$/g, '') || 'cutflow';

  /* =================== Captions =================== */
  const stamp = (s) => {
    const m = /^(?:(\d+):)?(\d{1,2}):(\d{1,2})[.,](\d{1,3})$/.exec(s);
    return m ? (+m[1] || 0) * 3600 + +m[2] * 60 + +m[3] + +m[4].padEnd(3, '0') / 1000 : null;
  };
  /* Reads SubRip and WebVTT into [{ s, e, t }] (seconds, seconds, text), sorted by start. */
  CF.parseCaptions = function (text) {
    const cues = [];
    String(text).replace(/^\uFEFF/, '').replace(/\r\n?/g, '\n').split(/\n[ \t]*\n/).forEach((block) => {
      const lines = block.split('\n');
      const i = lines.findIndex((l) => l.includes('-->'));
      if (i < 0) return;
      const [a, b] = lines[i].split('-->');
      const s = stamp(a.trim()), e = stamp((b.trim().split(/\s+/)[0]) || '');
      const t = lines.slice(i + 1).join('\n').replace(/<[^>]*>|\{\\[^}]*\}/g, '')
        .replace(/&(amp|lt|gt|nbsp);/g, (_, k) => ({ amp: '&', lt: '<', gt: '>', nbsp: ' ' }[k])).trim();
      if (s != null && e != null && e > s && t) cues.push({ s, e, t });
    });
    return cues.sort((x, y) => x.s - y.s);
  };
  CF.captionAt = (v, time) => (v.captions ? v.captions.cues.filter((c) => time >= c.s && time < c.e).map((c) => c.t).join('\n') : '');

  CF.captionsDialog = function (p, v) {
    const d = modal(`<form class="mbody"><h2>${v.captions ? 'Replace' : 'Add'} captions</h2>
      <p class="muted">Choose an SRT or VTT file for ${esc(v.name)}. Everyone reviewing this version can switch captions on.</p>
      <label class="field"><span>Caption file</span><input type="file" name="file" accept=".srt,.vtt,text/vtt,application/x-subrip" required></label>
      <p class="danger-t small" role="alert" id="cap-err" hidden></p>
      <div class="mfoot"><button class="btn" data-close type="button">Cancel</button><button class="btn primary">Add captions</button></div></form>`);
    d.querySelector('form').addEventListener('submit', async (e) => {
      e.preventDefault(); e.stopPropagation();
      const fail = (m) => { const x = d.querySelector('#cap-err'); x.textContent = m; x.hidden = false; };
      const file = e.target.file.files[0];
      if (file.size > 1e6) { fail('That file is over 1 MB. Caption files are normally much smaller.'); return; }
      const buf = await file.arrayBuffer();
      let text;
      // Older SRT files are often saved as Windows-1252 rather than UTF-8.
      try { text = new TextDecoder('utf-8', { fatal: true }).decode(buf); } catch (_) { text = new TextDecoder('windows-1252').decode(buf); }
      const cues = CF.parseCaptions(text);
      if (!cues.length) { fail('No captions found. Check that this is an SRT or VTT file.'); return; }
      // Another tab may have changed the data while the dialog was open.
      const pp = S.project(p.id), vv = pp && S.version(pp, v.id);
      d.close();
      if (!vv) return;
      vv.captions = { name: file.name, cues };
      S.setPref('showCaptions', true);
      const late = cues.filter((c) => c.s >= vv.duration).length;
      toast(`${cues.length} caption${cues.length === 1 ? '' : 's'} added${late ? `, ${late} after the end of the cut` : ''}`);
    });
  };

  /* =================== Marker export =================== */
  const oneLine = (s) => String(s).replace(/[\u0000-\u001F\u007F]+/g, ' ').replace(/\s+/g, ' ').trim();
  const note = (c) => [c.text, ...c.replies.map((r) => `${S.user(r.authorId).name}: ${r.text}`)].map(oneLine).join(' / ');
  const lastFrame = (c) => (c.endFrame != null ? c.endFrame : c.frame);

  /* DaVinci Resolve: timeline > Import > Timeline markers from EDL. */
  CF.markersEDL = function (p, v, comments, startHour) {
    const base = startHour * 3600 * Math.round(v.fps);
    const colour = (c) => (c.status === 'resolved' ? 'Green' : { high: 'Red', medium: 'Yellow', low: 'Blue' }[c.priority]);
    const out = [`TITLE: ${oneLine(p.name + ' ' + v.name)}`, 'FCM: NON-DROP FRAME', ''];
    comments.forEach((c, i) => {
      const a = CF.tc(base + c.frame, v.fps), b = CF.tc(base + c.frame + 1, v.fps);
      out.push(`${String(i + 1).padStart(3, '0')}  001      V     C        ${a} ${b} ${a} ${b}  `,
        ` |C:ResolveColor${colour(c)} |M:${oneLine(S.user(c.authorId).name + ': ' + note(c)).replace(/\|/g, '/')} |D:${lastFrame(c) - c.frame + 1}`, '');
    });
    return out.join('\r\n');
  };

  /* Final Cut Pro 7 XML, which Premiere Pro imports as a sequence that carries the markers. */
  CF.markersXML = function (p, v, comments, startHour) {
    const base = Math.round(v.fps), ntsc = Math.abs(v.fps - base) > 0.001;
    const rate = `<rate><timebase>${base}</timebase><ntsc>${ntsc ? 'TRUE' : 'FALSE'}</ntsc></rate>`;
    const x = (s) => esc(oneLine(s));
    const start = startHour * 3600 * base;
    return `<?xml version="1.0" encoding="UTF-8"?>
<!DOCTYPE xmeml>
<xmeml version="4">
<sequence id="cutflow-${v.id}">
<name>${x(`${p.name} ${v.name} – CutFlow notes`)}</name>
<duration>${Math.max(1, Math.round(v.duration * v.fps))}</duration>
${rate}
<timecode>${rate}<string>${CF.tc(start, v.fps)}</string><frame>${start}</frame><displayformat>NDF</displayformat></timecode>
<media><video><format><samplecharacteristics>${rate}<width>${v.width || 1920}</width><height>${v.height || 1080}</height><pixelaspectratio>square</pixelaspectratio></samplecharacteristics></format><track></track></video><audio><track></track></audio></media>
${comments.map((c) => `<marker><name>${x(`${S.user(c.authorId).name} (${c.status === 'resolved' ? 'resolved' : c.priority})`)}</name><comment>${x(note(c))}</comment><in>${c.frame}</in><out>${c.endFrame != null ? c.endFrame + 1 : -1}</out></marker>`).join('\n')}
</sequence>
</xmeml>
`;
  };

  CF.markersDialog = function (p, vid) {
    if (!p.versions.length) { toast('Upload a cut first.', 'error'); return; }
    const cur = S.version(p, vid) || S.latest(p);
    const d = modal(`<form class="mbody"><h2>Export markers</h2>
      <p class="muted">Take the comments into your editing software as timeline markers, with their timecode, length and replies.</p>
      <label class="field"><span>Version</span><select name="v">${p.versions.slice().reverse().map((v) => `<option value="${v.id}" ${v === cur ? 'selected' : ''}>${esc(v.name)}</option>`).join('')}</select></label>
      <label class="field"><span>Editing software</span><select name="fmt"><option value="edl">DaVinci Resolve (EDL)</option><option value="xml">Premiere Pro (XML)</option></select></label>
      <label class="field"><span>Comments</span><select name="which"><option value="open">Open only</option><option value="all">Open and resolved</option></select></label>
      <label class="field"><span>Timeline starts at</span><select name="start"><option value="1">01:00:00:00</option><option value="0">00:00:00:00</option></select></label>
      <p class="muted small" id="mk-help"></p>
      <div class="mfoot"><button class="btn" data-close type="button">Cancel</button><button class="btn primary">${ic('download')} Export</button></div></form>`);
    const f = d.querySelector('form');
    const help = () => {
      const edl = f.fmt.value === 'edl';
      d.querySelector('#mk-help').textContent = edl
        ? 'In Resolve, right-click the timeline in the media pool and choose Timelines > Import > Timeline Markers from EDL. The start must match your timeline.'
        : 'In Premiere Pro, choose File > Import. It opens as an empty sequence with the markers, which you can copy to your own sequence.';
    };
    f.fmt.addEventListener('change', () => { f.start.value = f.fmt.value === 'edl' ? '1' : '0'; help(); });
    help();
    f.addEventListener('submit', (e) => {
      e.preventDefault(); e.stopPropagation();
      const v = S.version(p, f.v.value);
      const list = S.comments(p, v.id).filter((c) => f.which.value === 'all' || c.status === 'open');
      if (!list.length) { toast(`No ${f.which.value === 'open' ? 'open ' : ''}comments on ${v.name}.`, 'error'); return; }
      const name = `${slug(p.name)}-${slug(v.name)}-markers`;
      if (f.fmt.value === 'edl') download(name + '.edl', CF.markersEDL(p, v, list, +f.start.value));
      else download(name + '.xml', CF.markersXML(p, v, list, +f.start.value), 'application/xml');
      d.close(); toast(`${list.length} marker${list.length === 1 ? '' : 's'} exported`);
    });
  };

  /* =================== Review report =================== */
  /* A still of one frame, with its drawing on top. Resolves to '' if the frame cannot be read. */
  async function still(player, c) {
    const media = player.canvas || player.video;
    if (player.video) {
      const ok = await new Promise((res) => {
        const t = setTimeout(() => res(false), 4000);
        player.video.addEventListener('seeked', () => { clearTimeout(t); res(true); }, { once: true });
        player.seekFrame(c.frame);
      });
      if (!ok || player.video.readyState < 2) return '';
    } else player.seekFrame(c.frame);
    const cv = document.createElement('canvas');
    // Fit inside 640 x 640 so vertical video stays a sensible size.
    const k = player.aspect >= 1 ? 640 : 640 * player.aspect;
    cv.width = Math.round(k); cv.height = Math.round(k / player.aspect);
    const g = cv.getContext('2d');
    g.drawImage(media, 0, 0, cv.width, cv.height);
    (c.annotation || []).forEach((s) => CF.drawShape(g, s, { x: 0, y: 0, w: cv.width, h: cv.height }));
    return cv.toDataURL('image/jpeg', 0.8);
  }

  Router.add(/^#\/p\/(\w+)\/report(?:\/(\w+))?$/, (ctx) => {
    const p = S.project(ctx.params[0]);
    if (!p || !S.role(p, ctx.me.id)) { setTimeout(() => { toast('That project was not found.', 'error'); location.replace('#/projects'); }); return { html: '' }; }
    const v = S.version(p, ctx.params[1]) || S.latest(p);
    const crumbs = [['Projects', '#/projects'], [p.name, '#/p/' + p.id], ['Edit checklist', `#/p/${p.id}/checklist`], ['Review report']];
    if (!v) return { html: shell(`<div class="card"><div class="empty">${ic('film', 'big')}<h3>Nothing to report yet</h3><p class="muted">Upload a cut first.</p></div></div>`, { project: p, active: 'checklist', crumbs }) };
    const st = ctx.query.get('s') === 'open' ? 'open' : 'all';
    const all = S.comments(p, v.id), open = all.filter((c) => c.status === 'open').length;
    const list = all.filter((c) => st === 'all' || c.status === 'open');
    const C = window.Capacitor, native = !!(C && C.isNativePlatform && C.isNativePlatform());
    let player = null, gone = false;
    const url = (vid, s) => `#/p/${p.id}/report/${vid}?s=${s}`;
    return {
      title: `Review report · ${p.name}`,
      html: shell(`
        <div class="page-head no-print"><div><h1>Review report</h1><p class="muted" id="rp-state" role="status">Preparing frames…</p></div>
          <div class="row wrap"><select data-change="rpV" aria-label="Version">${p.versions.slice().reverse().map((x) => `<option value="${x.id}" ${x === v ? 'selected' : ''}>${esc(x.name)}</option>`).join('')}</select>
          <select data-change="rpS" aria-label="Comments"><option value="all">All comments</option><option value="open" ${st === 'open' ? 'selected' : ''}>Open only</option></select>
          <button class="btn ${native ? 'primary' : ''}" data-act="rpSave" type="button" disabled>${ic('download')} Save as HTML</button>
          ${native ? '' : `<button class="btn primary" data-act="rpPrint" type="button" disabled>Print or save PDF</button>`}</div></div>
        <article class="card report" id="report">
          <header><div><h2>${esc(p.name)}</h2><p class="muted">${esc(v.name)}${p.client ? ' · ' + esc(p.client) : ''} · ${fmtDur(v.duration)} at ${v.fps} fps</p></div>${badge(v.status)}</header>
          ${v.notes ? `<p>${fmtText(v.notes)}</p>` : ''}
          <p class="muted small">${all.length} comment${all.length === 1 ? '' : 's'}, ${open} open · ${v.status === 'approved' ? `Approved by ${esc(S.user(v.approvedBy).name)} on ${fmtDate(v.approvedAt)}` : 'Not approved yet'} · Report made ${fmtDate(Date.now())}</p>
          ${v.sections.length ? `<ul class="rp-secs">${v.sections.map((s) => `<li><b>${esc(s.name)}</b><span class="mono">${CF.tc(s.start * v.fps, v.fps)} – ${CF.tc(s.end * v.fps, v.fps)}</span>${badge(s.status)}</li>`).join('')}</ul>` : ''}
          <ol class="rp-list">${list.map((c) => `<li>
            <div class="rp-still" data-still="${c.id}"></div>
            <div><div class="rp-meta"><b class="mono">${CF.tcSpan(c, v.fps)}</b>${pri(c.priority)}${badge(c.status)}</div>
              <p>${fmtText(c.text, p)}</p>
              <small class="muted">${esc(S.user(c.authorId).name)} · ${fmtDate(c.createdAt)}${c.assigneeId ? ` · Assigned to ${esc(S.user(c.assigneeId).name)}` : ''}</small>
              ${c.replies.map((r) => `<div class="reply"><div><b>${esc(S.user(r.authorId).name)}</b><p>${fmtText(r.text, p)}</p></div></div>`).join('')}</div></li>`).join('') || '<li class="emptyrow">No comments to show.</li>'}</ol>
        </article>`, { project: p, active: 'checklist', crumbs }),
      async mount() {
        const done = (msg) => { if (gone) return; $('#rp-state').textContent = msg; $$('[data-act=rpSave],[data-act=rpPrint]').forEach((b) => { b.disabled = false; }); };
        player = CF.createPlayer(v);
        try { await player.ready; } catch (_) {
          if (!gone) $$('[data-still]').forEach((x) => x.remove());
          done('The video file is not in this browser, so frames are left out.'); return;
        }
        let missed = 0;
        for (const c of list) {
          if (gone) return;
          const src = await still(player, c).catch(() => '');
          if (gone) return;
          const box = $(`[data-still="${c.id}"]`);
          if (src) { const im = new Image(); im.alt = `Frame at ${CF.tc(c.frame, v.fps)}`; im.src = src; await im.decode().catch(() => {}); box.appendChild(im); } else { missed++; box.remove(); }
        }
        done(missed ? `Ready. ${missed} frame${missed === 1 ? '' : 's'} could not be read.` : 'Ready to print or share.');
      },
      actions: {
        rpV(el) { location.hash = url(el.value, st); },
        rpS(el) { location.hash = url(v.id, el.value); },
        rpPrint() { window.print(); },
        async rpSave() {
          const css = await fetch('css/app.css').then((r) => r.text()).catch(() => '');
          download(`${slug(p.name)}-${slug(v.name)}-report.html`, `<!DOCTYPE html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1"><title>${esc(p.name)} ${esc(v.name)} review report</title><style>${css}</style></head><body><main class="view report-page">${$('#report').outerHTML}</main></body></html>`, 'text/html');
        },
      },
      cleanup() { gone = true; if (player) player.destroy(); },
    };
  });
})();
