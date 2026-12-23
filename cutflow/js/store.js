/* CutFlow – data layer.
   All data lives in the browser: project data in localStorage, uploaded video files in IndexedDB.
   Changes made in one tab are picked up by other open tabs through the "storage" event. */
(function () {
  'use strict';
  const CF = (window.CF = window.CF || {});
  const LS_KEY = 'cutflow.state.v1';
  const ME_KEY = 'cutflow.me';
  const OUT_KEY = 'cutflow.signedOut';
  const SCHEMA = 1;

  const uid = (p) => (p || '') + Math.random().toString(36).slice(2, 8) + Date.now().toString(36).slice(-4);
  const now = () => Date.now();
  const DAY = 86400000;
  const COLORS = ['#7C5CFC', '#F97316', '#10B981', '#EC4899', '#0EA5E9', '#EAB308', '#EF4444', '#14B8A6'];

  /* ---------- IndexedDB for video blobs ---------- */
  const idb = {
    _db: null,
    open() {
      if (this._db) return Promise.resolve(this._db);
      return new Promise((res, rej) => {
        const r = indexedDB.open('cutflow', 1);
        r.onupgradeneeded = () => r.result.createObjectStore('blobs');
        r.onsuccess = () => { this._db = r.result; res(r.result); };
        r.onerror = () => rej(r.error);
      });
    },
    async tx(mode, fn) {
      const db = await this.open();
      return new Promise((res, rej) => {
        const t = db.transaction('blobs', mode);
        const req = fn(t.objectStore('blobs'));
        t.oncomplete = () => res(req && req.result);
        t.onerror = () => rej(t.error);
        t.onabort = () => rej(t.error || new Error('Transaction aborted'));
      });
    },
    put(id, blob) { return this.tx('readwrite', (s) => s.put(blob, id)); },
    get(id) { return this.tx('readonly', (s) => s.get(id)); },
    del(id) { return this.tx('readwrite', (s) => s.delete(id)); },
    clear() { return this.tx('readwrite', (s) => s.clear()); },
  };

  function freshState() {
    return { schema: SCHEMA, users: {}, projects: [], notifications: [], prefs: {} };
  }

  const Store = {
    state: freshState(),
    listeners: new Set(),

    load() {
      let s = null;
      try { s = JSON.parse(localStorage.getItem(LS_KEY)); } catch (e) { s = null; }
      this.state = s && s.schema === SCHEMA ? s : freshState();
      this.migrate();
    },
    /* Older data had no usernames or passwords: give every person a unique username.
       People without a password set one the next time they sign in. */
    migrate() {
      const taken = new Set();
      Object.values(this.state.users).forEach((u) => { if (u.username) taken.add(u.username); });
      Object.values(this.state.users).forEach((u) => {
        if (u.username) return;
        const base = slugUser(u.email ? u.email.split('@')[0] : u.name) || 'user';
        let name = base, i = 2;
        while (taken.has(name)) name = base + i++;
        u.username = name; taken.add(name);
        if (u.pw === undefined) u.pw = null;
      });
    },
    save() {
      try {
        localStorage.setItem(LS_KEY, JSON.stringify(this.state));
      } catch (e) {
        CF.toast && CF.toast('Could not save: browser storage is full.', 'error');
      }
      this.emit();
    },
    emit() { this.listeners.forEach((f) => f()); },
    subscribe(f) { this.listeners.add(f); return () => this.listeners.delete(f); },

    /* ---------- session ---------- */
    /* Each tab keeps its own signed-in person (sessionStorage), so two people can use
       the same browser in different tabs. "Keep me signed in" also remembers the person
       for new tabs (localStorage). */
    meId() {
      let id = sessionStorage.getItem(ME_KEY);
      if (!id && !sessionStorage.getItem(OUT_KEY)) {
        id = localStorage.getItem(ME_KEY);
        if (id) sessionStorage.setItem(ME_KEY, id);
      }
      return id;
    },
    me() { const id = this.meId(); return (id && this.state.users[id]) || null; },
    setMe(id, { guest, remember } = {}) {
      sessionStorage.removeItem(OUT_KEY);
      sessionStorage.setItem(ME_KEY, id);
      if (!guest) { if (remember) localStorage.setItem(ME_KEY, id); else if (localStorage.getItem(ME_KEY) !== id) localStorage.removeItem(ME_KEY); }
    },
    signOut() {
      const id = sessionStorage.getItem(ME_KEY);
      sessionStorage.removeItem(ME_KEY);
      sessionStorage.setItem(OUT_KEY, '1');
      if (localStorage.getItem(ME_KEY) === id) localStorage.removeItem(ME_KEY);
      this.emit();
    },

    /* ---------- accounts & passwords ---------- */
    findUserByUsername(name) {
      name = slugUser(name);
      return name ? Object.values(this.state.users).find((u) => u.username === name) || null : null;
    },
    findLogin(login) {
      login = String(login || '').trim();
      return login.includes('@') ? this.findUserByEmail(login) : this.findUserByUsername(login);
    },
    validUsername(name) { return /^[a-z0-9][a-z0-9._-]{2,23}$/.test(name); },
    async signUp({ name, username, email, password, sample, remember }) {
      username = slugUser(username);
      if (!this.validUsername(username)) throw new Error('Usernames are 3 to 24 characters: letters, numbers, dots, dashes or underscores.');
      const ex = this.findUserByUsername(username);
      if (ex && (ex.pw || ex.guest)) throw new Error(`The username “${username}” is taken. Choose another.`);
      if (ex && !ex.pw) throw new Error(`“${username}” was invited to a project but has not set a password yet. Use Sign in to set it.`);
      if (email && this.findUserByEmail(email)) throw new Error('An account with that email already exists.');
      checkPassword(password);
      const u = this.upsertUser({ name, email: email || '', username });
      u.pw = await hashPassword(password);
      this.setMe(u.id, { remember });
      if (sample) { CF.seedSample(this, u.id); }
      this.save();
      return u;
    },
    async signIn({ login, password, remember }) {
      const u = this.findLogin(login);
      const lock = failed[u ? u.id : login] || { n: 0, until: 0 };
      if (lock.until > Date.now()) throw new Error(`Too many attempts. Try again in ${Math.ceil((lock.until - Date.now()) / 1000)} seconds.`);
      if (!u || u.guest) { await sleep(400); throw new Error('No account with that username or email in this browser.'); }
      if (!u.pw) { const e = new Error('Set a password to activate this account.'); e.code = 'activate'; e.user = u; throw e; }
      if (!(await verifyPassword(password, u.pw))) {
        lock.n++; if (lock.n >= 5) { lock.until = Date.now() + 30000; lock.n = 0; }
        failed[u.id] = lock;
        throw new Error('Wrong password.');
      }
      delete failed[u.id];
      this.setMe(u.id, { remember });
      this.save();
      return u;
    },
    async activate(userId, password, { remember, name } = {}) {
      const u = this.state.users[userId];
      if (!u || u.pw) throw new Error('This account already has a password.');
      checkPassword(password);
      u.pw = await hashPassword(password);
      u.guest = false;
      if (name) u.name = name;
      this.setMe(u.id, { remember });
      this.save();
      return u;
    },
    async changePassword(userId, current, next) {
      const u = this.state.users[userId];
      if (u.pw && !(await verifyPassword(current, u.pw))) throw new Error('Your current password is wrong.');
      checkPassword(next);
      u.pw = await hashPassword(next);
      this.save();
    },
    resetPassword(userId) { const u = this.state.users[userId]; if (u) { u.pw = null; this.save(); } },
    tasksFor(userId) {
      const out = [];
      this.projectsFor(userId).forEach((p) => p.comments.forEach((c) => { if (c.assigneeId === userId) out.push({ p, c, v: this.version(p, c.versionId) }); }));
      return out;
    },
    openTaskCount(userId) { return this.tasksFor(userId).filter((t) => t.c.status === 'open').length; },

    /* ---------- users ---------- */
    user(id) { return this.state.users[id] || { id, name: 'Unknown', email: '', color: '#94A3B8' }; },
    findUserByEmail(email) {
      email = (email || '').trim().toLowerCase();
      return Object.values(this.state.users).find((u) => u.email.toLowerCase() === email) || null;
    },
    upsertUser({ name, email, title, guest, username }) {
      let u = username ? this.findUserByUsername(username) : null;
      if (!u && email) u = this.findUserByEmail(email);
      if (u) {
        if (name && !u.name) u.name = name;
        if (u.guest && !guest) u.guest = false;
        return u;
      }
      const n = Object.keys(this.state.users).length;
      const base = slugUser(username || (email ? email.split('@')[0] : name)) || 'user';
      let un = base, i = 2;
      while (this.findUserByUsername(un)) un = base + i++;
      u = { id: uid('u_'), name: name || un, username: un, email: (email || '').trim(), title: title || '', color: COLORS[n % COLORS.length], guest: !!guest, pw: null, createdAt: now() };
      this.state.users[u.id] = u;
      return u;
    },
    updateProfile(id, patch) { Object.assign(this.state.users[id], patch); this.save(); },

    /* ---------- prefs ---------- */
    prefs() {
      return Object.assign({ showAnnotations: true, showCaptions: true, pauseOnType: true, loop: false, defaultFps: 24 }, this.state.prefs);
    },
    setPref(k, v) { this.state.prefs[k] = v; this.save(); },

    /* ---------- projects ---------- */
    projectsFor(userId) {
      return this.state.projects.filter((p) => p.members.some((m) => m.userId === userId));
    },
    project(id) { return this.state.projects.find((p) => p.id === id) || null; },
    role(p, userId) { const m = p && p.members.find((x) => x.userId === userId); return m ? m.role : null; },
    can(p, userId, action) {
      const r = this.role(p, userId);
      const rules = {
        manage: ['Owner'],
        upload: ['Owner', 'Editor'],
        comment: ['Owner', 'Editor', 'Reviewer', 'Guest'],
        approve: ['Owner', 'Reviewer', 'Editor'],
        resolve: ['Owner', 'Editor'],
      };
      return !!r && (rules[action] || []).includes(r);
    },
    createProject({ name, client, due }, userId) {
      const p = {
        id: uid('p_'), name: name.trim(), client: (client || '').trim(), due: due || '', createdAt: now(), ownerId: userId,
        members: [{ userId, role: 'Owner', addedAt: now() }], versions: [], comments: [], activity: [], shareLinks: [], archived: false,
      };
      this.state.projects.unshift(p);
      this.log(p, userId, 'created the project');
      this.save();
      return p;
    },
    updateProject(p, patch) { Object.assign(p, patch); this.save(); },
    deleteProject(p) {
      p.versions.forEach((v) => v.source.type === 'file' && idb.del(v.source.blobId).catch(() => {}));
      this.state.projects = this.state.projects.filter((x) => x !== p);
      this.state.notifications = this.state.notifications.filter((n) => n.projectId !== p.id);
      this.save();
    },

    /* ---------- versions ---------- */
    version(p, vid) { return p.versions.find((v) => v.id === vid) || null; },
    latest(p) { return p.versions[p.versions.length - 1] || null; },
    projectStatus(p) {
      const v = this.latest(p);
      if (!v) return 'empty';
      return v.status;
    },
    defaultSections(duration) {
      const d = duration || 30;
      const a = Math.round(d * 0.27 * 100) / 100, b = Math.round(d * 0.73 * 100) / 100;
      return [
        { id: uid('s_'), name: 'Opening', start: 0, end: a, status: 'pending', by: null, at: null },
        { id: uid('s_'), name: 'Interview', start: a, end: b, status: 'pending', by: null, at: null },
        { id: uid('s_'), name: 'Closing', start: b, end: d, status: 'pending', by: null, at: null },
      ];
    },
    addVersion(p, data, userId) {
      const n = p.versions.length + 1;
      const v = Object.assign({
        id: uid('v_'), n, name: 'Version ' + n, notes: '', fps: 24, duration: 30, width: 1920, height: 1080,
        uploadedBy: userId, createdAt: now(), status: 'in_review', approvedBy: null, approvedAt: null,
      }, data);
      v.sections = v.sections || this.defaultSections(v.duration);
      p.versions.push(v);
      this.log(p, userId, 'uploaded ' + v.name);
      this.notifyMembers(p, userId, { text: `${this.user(userId).name} uploaded ${v.name} of ${p.name}`, link: `#/p/${p.id}/review/${v.id}`, kind: 'version' });
      this.save();
      return v;
    },
    deleteVersion(p, v) {
      if (v.source.type === 'file') idb.del(v.source.blobId).catch(() => {});
      p.versions = p.versions.filter((x) => x !== v);
      p.comments = p.comments.filter((c) => c.versionId !== v.id);
      p.shareLinks = p.shareLinks.filter((l) => l.versionId !== v.id);
      this.save();
    },
    setSection(p, v, sid, status, userId) {
      const s = v.sections.find((x) => x.id === sid);
      if (!s) return;
      s.status = status; s.by = status === 'pending' ? null : userId; s.at = status === 'pending' ? null : now();
      const verb = status === 'approved' ? 'approved' : status === 'changes' ? 'requested changes on' : 'reset';
      this.log(p, userId, `${verb} ${s.name} in ${v.name}`);
      if (status !== 'pending') this.notifyMembers(p, userId, { text: `${this.user(userId).name} ${verb} ${s.name} (${v.name})`, link: `#/p/${p.id}/approvals/${v.id}`, kind: 'approval' });
      if (status === 'changes' && v.status === 'approved') v.status = 'changes';
      if (status === 'changes' && v.status === 'in_review') v.status = 'changes';
      this.save();
    },
    addSection(v, { name, start, end }) {
      v.sections.push({ id: uid('s_'), name, start, end, status: 'pending', by: null, at: null });
      v.sections.sort((a, b) => a.start - b.start);
      this.save();
    },
    removeSection(v, sid) { v.sections = v.sections.filter((s) => s.id !== sid); this.save(); },
    setVersionStatus(p, v, status, userId, note) {
      v.status = status;
      if (status === 'approved') {
        v.approvedBy = userId; v.approvedAt = now(); v.approvalNote = note || '';
        v.sections.forEach((s) => { if (s.status !== 'approved') { s.status = 'approved'; s.by = userId; s.at = now(); } });
        this.log(p, userId, `approved ${v.name}`);
        this.notifyMembers(p, userId, { text: `${this.user(userId).name} approved ${v.name} of ${p.name}`, link: `#/p/${p.id}/approvals/${v.id}`, kind: 'approval' });
      } else if (status === 'changes') {
        v.approvedBy = null; v.approvedAt = null;
        this.log(p, userId, `requested changes on ${v.name}`);
        this.notifyMembers(p, userId, { text: `${this.user(userId).name} requested changes on ${v.name}`, link: `#/p/${p.id}/review/${v.id}`, kind: 'approval' });
      } else {
        v.approvedBy = null; v.approvedAt = null;
        this.log(p, userId, `reopened ${v.name} for review`);
      }
      this.save();
    },

    /* ---------- comments ---------- */
    comments(p, vid) { return p.comments.filter((c) => !vid || c.versionId === vid).sort((a, b) => a.frame - b.frame || a.createdAt - b.createdAt); },
    comment(p, cid) { return p.comments.find((c) => c.id === cid) || null; },
    addComment(p, data, userId) {
      const c = Object.assign({
        id: uid('c_'), authorId: userId, createdAt: now(), status: 'open', priority: 'medium', assigneeId: null,
        annotation: null, endFrame: null, replies: [], resolvedBy: null, resolvedAt: null,
      }, data);
      p.comments.push(c);
      const v = this.version(p, c.versionId);
      const tc = CF.tc(c.frame, v.fps);
      this.log(p, userId, `commented at ${tc} on ${v.name}`);
      const link = `#/p/${p.id}/review/${v.id}?c=${c.id}`;
      const mentioned = this.mentions(p, c.text);
      if (c.assigneeId && c.assigneeId !== userId) mentioned.add(c.assigneeId);
      this.notifyMembers(p, userId, { text: `${this.user(userId).name} commented at ${tc} on ${v.name}: “${clip(c.text)}”`, link, kind: 'comment' }, mentioned);
      mentioned.forEach((id) => {
        if (id === userId) return;
        const why = id === c.assigneeId ? 'assigned you a comment' : 'mentioned you';
        this.notify(id, p, { text: `${this.user(userId).name} ${why} at ${tc}: “${clip(c.text)}”`, link, kind: 'mention' });
      });
      this.save();
      return c;
    },
    mentions(p, text) {
      const set = new Set();
      (text.match(/@([\p{L}][\p{L}.'-]*)/gu) || []).forEach((m) => {
        const q = m.slice(1).toLowerCase();
        p.members.forEach((mm) => {
          const u = this.user(mm.userId);
          if (u.name.toLowerCase().split(/\s+/)[0] === q.split('.')[0] || u.name.toLowerCase().replace(/\s+/g, '') === q) set.add(u.id);
        });
      });
      return set;
    },
    updateComment(p, c, patch, userId) {
      Object.assign(c, patch);
      if ('assigneeId' in patch && patch.assigneeId && patch.assigneeId !== userId) {
        const v = this.version(p, c.versionId);
        this.notify(patch.assigneeId, p, { text: `${this.user(userId).name} assigned you a comment at ${CF.tc(c.frame, v.fps)}`, link: `#/p/${p.id}/review/${v.id}?c=${c.id}`, kind: 'mention' });
      }
      this.save();
    },
    setCommentStatus(p, c, status, userId, { silent } = {}) {
      c.status = status;
      c.resolvedBy = status === 'resolved' ? userId : null;
      c.resolvedAt = status === 'resolved' ? now() : null;
      const v = this.version(p, c.versionId);
      this.log(p, userId, `${status === 'resolved' ? 'resolved' : 'reopened'} a comment at ${CF.tc(c.frame, v.fps)}`);
      if (c.authorId !== userId) this.notify(c.authorId, p, { text: `${this.user(userId).name} ${status === 'resolved' ? 'resolved' : 'reopened'} your comment at ${CF.tc(c.frame, v.fps)}`, link: `#/p/${p.id}/review/${v.id}?c=${c.id}`, kind: 'comment' });
      if (!silent) this.save();
    },
    deleteComment(p, c) { p.comments = p.comments.filter((x) => x !== c); this.save(); },
    addReply(p, c, text, userId) {
      c.replies.push({ id: uid('r_'), authorId: userId, text, createdAt: now() });
      const v = this.version(p, c.versionId);
      const link = `#/p/${p.id}/review/${v.id}?c=${c.id}`;
      const people = new Set([c.authorId, ...c.replies.map((r) => r.authorId), ...this.mentions(p, text)]);
      people.delete(userId);
      people.forEach((id) => this.notify(id, p, { text: `${this.user(userId).name} replied at ${CF.tc(c.frame, v.fps)}: “${clip(text)}”`, link, kind: 'comment' }));
      this.save();
    },

    /* ---------- team ---------- */
    addMember(p, { name, username, email, role }, byId) {
      const u = this.upsertUser({ name, email, username });
      const ex = p.members.find((m) => m.userId === u.id);
      if (ex) { ex.role = role; } else p.members.push({ userId: u.id, role, addedAt: now() });
      this.log(p, byId, `added ${u.name} as ${role}`);
      this.notify(u.id, p, { text: `${this.user(byId).name} added you to ${p.name} as ${role}`, link: `#/p/${p.id}`, kind: 'team' });
      this.save();
      return u;
    },
    setRole(p, userId, role) { const m = p.members.find((x) => x.userId === userId); if (m) m.role = role; this.save(); },
    removeMember(p, userId) { p.members = p.members.filter((m) => m.userId !== userId); this.save(); },

    /* ---------- share links ---------- */
    createShareLink(p, { versionId, allowComments, allowApprove, expiresDays }, byId) {
      const l = { token: uid('').replace(/[^a-z0-9]/g, '') + uid(''), versionId, allowComments: !!allowComments, allowApprove: !!allowApprove, createdBy: byId, createdAt: now(), expiresAt: expiresDays ? now() + expiresDays * DAY : null, views: 0, revoked: false };
      p.shareLinks.unshift(l);
      this.log(p, byId, `created a review link for ${this.version(p, versionId).name}`);
      this.save();
      return l;
    },
    findLink(token) {
      for (const p of this.state.projects) {
        const l = p.shareLinks.find((x) => x.token === token);
        if (l) return { p, l, v: this.version(p, l.versionId) };
      }
      return null;
    },
    linkValid(l) { return l && !l.revoked && (!l.expiresAt || l.expiresAt > now()); },
    revokeLink(p, l) { l.revoked = true; this.save(); },
    joinAsGuest(p, l, { name, email }) {
      let u = email ? this.findUserByEmail(email) : null;
      if (u && !u.guest) u = null; // a guest link never signs anyone into a real account
      if (!u) u = this.upsertUser({ name, email: email || `guest-${uid('')}@guest.local`, guest: true, username: 'guest-' + slugUser(name) });
      if (!p.members.some((m) => m.userId === u.id)) p.members.push({ userId: u.id, role: 'Guest', addedAt: now(), via: l.token });
      l.views++;
      this.setMe(u.id, { guest: true });
      this.log(p, u.id, 'joined through a review link');
      this.notifyMembers(p, u.id, { text: `${u.name} opened the review link for ${this.version(p, l.versionId).name}`, link: `#/p/${p.id}/team`, kind: 'team' });
      this.save();
      return u;
    },

    /* ---------- activity & notifications ---------- */
    log(p, userId, text) {
      p.activity.unshift({ id: uid('a_'), at: now(), userId, text });
      if (p.activity.length > 200) p.activity.length = 200;
    },
    notify(userId, p, { text, link, kind }) {
      this.state.notifications.unshift({ id: uid('n_'), userId, projectId: p.id, text, link, kind, at: now(), read: false });
      if (this.state.notifications.length > 500) this.state.notifications.length = 500;
    },
    notifyMembers(p, fromId, payload, skip) {
      p.members.forEach((m) => { if (m.userId !== fromId && !(skip && skip.has(m.userId))) this.notify(m.userId, p, payload); });
    },
    notificationsFor(userId) { return this.state.notifications.filter((n) => n.userId === userId); },
    unreadCount(userId) { return this.state.notifications.filter((n) => n.userId === userId && !n.read).length; },
    markRead(ids) { this.state.notifications.forEach((n) => { if (ids.includes(n.id)) n.read = true; }); this.save(); },

    /* ---------- data management ---------- */
    exportJSON() { return JSON.stringify(this.state, null, 2); },
    importJSON(text) {
      const s = JSON.parse(text);
      if (!s || s.schema !== SCHEMA || !Array.isArray(s.projects)) throw new Error('This file is not a CutFlow export.');
      this.state = s; this.migrate(); this.save();
    },
    async resetAll() {
      localStorage.removeItem(LS_KEY); localStorage.removeItem(ME_KEY); sessionStorage.removeItem(ME_KEY); sessionStorage.removeItem(OUT_KEY);
      await idb.clear().catch(() => {});
      this.state = freshState(); this.emit();
    },
  };

  /* Passwords are never stored: only a salted PBKDF2-SHA-256 hash (Web Crypto). */
  const failed = {};
  const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
  function slugUser(x) { return String(x || '').trim().toLowerCase().replace(/\s+/g, '.').replace(/[^a-z0-9._-]/g, '').slice(0, 24); }
  function checkPassword(pw) {
    if (!pw || pw.length < 8) throw new Error('Passwords need at least 8 characters.');
    if (/^(.)\1+$/.test(pw) || ['password', '12345678', '123456789', 'qwertyui'].includes(pw.toLowerCase())) throw new Error('That password is too easy to guess.');
  }
  const b64 = (buf) => btoa(String.fromCharCode(...new Uint8Array(buf)));
  const unb64 = (s) => Uint8Array.from(atob(s), (c) => c.charCodeAt(0));
  async function derive(pw, salt, iter) {
    const key = await crypto.subtle.importKey('raw', new TextEncoder().encode(pw), 'PBKDF2', false, ['deriveBits']);
    return crypto.subtle.deriveBits({ name: 'PBKDF2', hash: 'SHA-256', salt, iterations: iter }, key, 256);
  }
  async function hashPassword(pw) {
    if (!(window.crypto && crypto.subtle)) throw new Error('This browser cannot protect passwords here. Open CutFlow over https or from localhost.');
    const salt = crypto.getRandomValues(new Uint8Array(16)), iter = 210000;
    return { alg: 'PBKDF2-SHA256', iter, salt: b64(salt), hash: b64(await derive(pw, salt, iter)) };
  }
  async function verifyPassword(pw, rec) {
    if (!rec || !pw) return false;
    const got = new Uint8Array(await derive(pw, unb64(rec.salt), rec.iter)), want = unb64(rec.hash);
    let diff = got.length ^ want.length;
    for (let i = 0; i < Math.min(got.length, want.length); i++) diff |= got[i] ^ want[i];
    return diff === 0;
  }
  CF.slugUser = slugUser;

  function clip(t, n = 80) { t = String(t || '').replace(/\s+/g, ' '); return t.length > n ? t.slice(0, n - 1) + '…' : t; }

  /* Non-drop-frame SMPTE-style timecode. */
  CF.tc = function (frame, fps) {
    const n = Math.round(fps) || 24;
    frame = Math.max(0, Math.floor(frame));
    const ff = frame % n, total = Math.floor(frame / n);
    const s = total % 60, m = Math.floor(total / 60) % 60, h = Math.floor(total / 3600);
    const p = (x) => String(x).padStart(2, '0');
    return `${p(h)}:${p(m)}:${p(s)}:${p(ff)}`;
  };
  /* A comment's timecode, or "start – end" when it covers a range of frames. */
  CF.tcSpan = (c, fps) => CF.tc(c.frame, fps) + (c.endFrame != null ? ' – ' + CF.tc(c.endFrame, fps) : '');
  CF.parseTC = function (str, fps) {
    const n = Math.round(fps) || 24;
    const parts = String(str).trim().split(/[:;.]/).map((x) => parseInt(x, 10));
    if (parts.some((x) => isNaN(x))) return null;
    while (parts.length < 4) parts.unshift(0);
    const [h, m, s, f] = parts.slice(-4);
    return ((h * 60 + m) * 60 + s) * n + f;
  };

  window.addEventListener('storage', (e) => {
    if (e.key === LS_KEY) { Store.load(); Store.emit(); }
  });

  CF.Store = Store;
  CF.idb = idb;
  CF.uid = uid;
  CF.clip = clip;
  CF.DAY = DAY;
})();
