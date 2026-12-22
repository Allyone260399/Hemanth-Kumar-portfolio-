/* CutFlow – sample project created on first sign-in, so there is something to review straight away.
   Sample cuts are rendered in the browser (see player.js DemoPlayer), so no video files ship with the app. */
(function () {
  'use strict';
  const CF = window.CF;

  CF.seedSample = function (Store, meId) {
    const DAY = CF.DAY, H = 3600000, t0 = Date.now();
    const ago = (ms) => t0 - ms;
    const u = (name, email, title) => {
      // Teammates are invited but have not set a password: they choose one on first sign-in.
      const x = Store.upsertUser({ name, email, title, username: email.split('@')[0] });
      return x.id;
    };
    const ananya = u('Ananya Rao', 'ananya@northstar.example', 'Producer');
    const kartik = u('Kartik Shah', 'kartik@client.example', 'Client');
    const meera = u('Meera Pillai', 'meera@northstar.example', 'Motion designer');

    const p = {
      id: CF.uid('p_'), name: 'Brand Film Cut', client: 'Northstar Studio', due: new Date(t0 + 9 * DAY).toISOString().slice(0, 10),
      createdAt: ago(14 * DAY), ownerId: meId, archived: false, sample: true,
      members: [
        { userId: meId, role: 'Owner', addedAt: ago(14 * DAY) },
        { userId: ananya, role: 'Reviewer', addedAt: ago(14 * DAY) },
        { userId: kartik, role: 'Reviewer', addedAt: ago(13 * DAY) },
        { userId: meera, role: 'Editor', addedAt: ago(12 * DAY) },
      ],
      versions: [], comments: [], activity: [], shareLinks: [],
    };
    const mkV = (n, notes, at, status) => {
      const v = {
        id: CF.uid('v_'), n, name: 'Version ' + n, notes, fps: 24, duration: 30, width: 1920, height: 1080,
        source: { type: 'demo', variant: n }, uploadedBy: n === 2 ? meera : meId, createdAt: at, status, approvedBy: null, approvedAt: null,
      };
      v.sections = Store.defaultSections(30);
      p.versions.push(v);
      return v;
    };
    const v1 = mkV(1, 'First assembly. Rough colour, temp music.', ago(12 * DAY), 'changes');
    const v2 = mkV(2, 'Added lower third for the interview, tightened the opening.', ago(7 * DAY), 'changes');
    const v3 = mkV(3, 'New logo colour, tagline on the end card, trimmed interview by 2s.', ago(1 * DAY), 'in_review');
    v1.sections.forEach((s) => { s.status = 'changes'; s.by = ananya; s.at = ago(11 * DAY); });
    v2.sections[0].status = 'approved'; v2.sections[0].by = kartik; v2.sections[0].at = ago(6 * DAY);
    v2.sections[1].status = 'changes'; v2.sections[1].by = ananya; v2.sections[1].at = ago(6 * DAY);
    v3.sections[0].status = 'approved'; v3.sections[0].by = kartik; v3.sections[0].at = ago(5 * H);

    const c = (v, frame, authorId, text, opts = {}) => {
      const x = Object.assign({
        id: CF.uid('c_'), versionId: v.id, frame, authorId, text, createdAt: opts.at || ago(2 * H), status: 'open', priority: 'medium',
        assigneeId: null, annotation: null, replies: [], resolvedBy: null, resolvedAt: null,
      }, opts);
      delete x.at;
      p.comments.push(x);
      return x;
    };
    // Version 1 – resolved history
    c(v1, 30, ananya, 'Logo comes in too fast. Hold the first frame for another half second.', { status: 'resolved', resolvedBy: meId, resolvedAt: ago(8 * DAY), at: ago(11 * DAY), priority: 'high' });
    c(v1, 290, kartik, 'Can we name the speaker here? Viewers will not know who this is.', { status: 'resolved', resolvedBy: meId, resolvedAt: ago(7 * DAY), at: ago(11 * DAY) });
    // Version 2
    c(v2, 250, ananya, 'Lower third overlaps the safe area on the right. Pull it in.', {
      status: 'resolved', resolvedBy: meera, resolvedAt: ago(1 * DAY), at: ago(6 * DAY), priority: 'high', assigneeId: meera,
      annotation: [{ tool: 'rect', color: '#EF4444', w: 3, pts: [[0.05, 0.74], [0.52, 0.9]] }],
    });
    c(v2, 600, kartik, 'End card feels empty. Add the tagline under the wordmark.', { status: 'resolved', resolvedBy: meId, resolvedAt: ago(1 * DAY), at: ago(6 * DAY) });
    // Version 3 – current
    c(v3, 41, kartik, 'Logo blue is closer to brand now. Can the glow be a little softer?', { at: ago(5 * H), priority: 'low', assigneeId: meera });
    c(v3, 125, ananya, 'Arrow sweeps left too early. Start the move on the beat, about 6 frames later.', {
      at: ago(4 * H), priority: 'high', assigneeId: meId,
      annotation: [{ tool: 'arrow', color: '#F59E0B', w: 4, pts: [[0.74, 0.32], [0.6, 0.45]] }],
      replies: [{ id: CF.uid('r_'), authorId: meId, text: 'Agreed. I will shift it to land on the kick.', createdAt: ago(3 * H) }],
    });
    c(v3, 312, kartik, 'Please spell out the title: “Founder and Creative Director”.', { at: ago(3 * H), priority: 'medium', assigneeId: meera });
    c(v3, 470, meera, '@Ananya should the interview end on this line or the next one?', { at: ago(2 * H), priority: 'low', endFrame: 526 });
    c(v3, 655, ananya, 'Tagline looks great. Approved from my side for the end card.', { at: ago(1 * H), priority: 'low', status: 'resolved', resolvedBy: meId, resolvedAt: ago(40 * 60000) });

    p.activity = [
      { id: CF.uid('a_'), at: ago(1 * H), userId: ananya, text: 'commented at 00:00:27:07 on Version 3' },
      { id: CF.uid('a_'), at: ago(2 * H), userId: meera, text: 'commented at 00:00:19:14 on Version 3' },
      { id: CF.uid('a_'), at: ago(5 * H), userId: kartik, text: 'approved Opening in Version 3' },
      { id: CF.uid('a_'), at: ago(1 * DAY), userId: meId, text: 'uploaded Version 3' },
      { id: CF.uid('a_'), at: ago(7 * DAY), userId: meera, text: 'uploaded Version 2' },
      { id: CF.uid('a_'), at: ago(12 * DAY), userId: meId, text: 'uploaded Version 1' },
      { id: CF.uid('a_'), at: ago(14 * DAY), userId: meId, text: 'created the project' },
    ];
    Store.state.projects.unshift(p);

    // A second, already-approved project
    const q = {
      id: CF.uid('p_'), name: 'Product Teaser', client: 'Lumen Audio', due: new Date(t0 - 3 * DAY).toISOString().slice(0, 10),
      createdAt: ago(20 * DAY), ownerId: meId, archived: false, sample: true,
      members: [{ userId: meId, role: 'Owner', addedAt: ago(20 * DAY) }, { userId: kartik, role: 'Reviewer', addedAt: ago(20 * DAY) }],
      versions: [], comments: [], activity: [], shareLinks: [],
    };
    const qv = {
      id: CF.uid('v_'), n: 1, name: 'Version 1', notes: '15 second teaser for social.', fps: 25, duration: 15, width: 1920, height: 1080,
      source: { type: 'demo', variant: 4 }, uploadedBy: meId, createdAt: ago(10 * DAY), status: 'approved', approvedBy: kartik, approvedAt: ago(4 * DAY), approvalNote: 'Ship it.',
    };
    qv.sections = Store.defaultSections(15).map((s) => Object.assign(s, { status: 'approved', by: kartik, at: ago(4 * DAY) }));
    q.versions.push(qv);
    q.comments.push({ id: CF.uid('c_'), versionId: qv.id, frame: 60, authorId: kartik, text: 'Music swell should hit with the product reveal.', createdAt: ago(9 * DAY), status: 'resolved', priority: 'medium', assigneeId: meId, annotation: null, replies: [], resolvedBy: meId, resolvedAt: ago(5 * DAY) });
    q.activity = [{ id: CF.uid('a_'), at: ago(4 * DAY), userId: kartik, text: 'approved Version 1' }, { id: CF.uid('a_'), at: ago(10 * DAY), userId: meId, text: 'uploaded Version 1' }];
    Store.state.projects.push(q);

    const n = (userId, text, link, at, read) => Store.state.notifications.unshift({ id: CF.uid('n_'), userId, projectId: p.id, text, link, kind: 'comment', at, read });
    n(meId, 'Kartik Shah approved Opening (Version 3)', `#/p/${p.id}/approvals/${v3.id}`, ago(5 * H), true);
    n(meId, 'Ananya Rao assigned you a comment at 00:00:05:05: “Arrow sweeps left too early…”', `#/p/${p.id}/review/${v3.id}`, ago(4 * H), false);
    n(meId, 'Ananya Rao commented at 00:00:27:07 on Version 3: “Tagline looks great…”', `#/p/${p.id}/review/${v3.id}`, ago(1 * H), false);
  };
})();
