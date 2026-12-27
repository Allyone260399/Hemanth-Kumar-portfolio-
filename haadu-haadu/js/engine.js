/* Sound. Two audio elements take turns so one song can fade into the next, through an equaliser when Web Audio is available. */
(() => {
  const { S, Files } = HAADU;
  const ios = /iP(hone|ad|od)/.test(navigator.userAgent) || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1);
  const AC = window.AudioContext || window.webkitAudioContext;
  const local = location.protocol === 'file:' || self.origin === 'null'; // opened from disk or in a strict sandbox: songs can play, but not be fetched or routed through Web Audio
  const BANDS = [60, 230, 910, 3600, 12000];
  const SILENT = 'data:audio/wav;base64,UklGRiQAAABXQVZFZm10IBAAAAABAAEAQB8AAIA+AAACABAAZGF0YQAAAAA=';
  let ctx, eq = [], pre, master, scope, bins, token = 0, cur = 0, on = {};
  const emit = (n, ...a) => on[n] && on[n](...a);
  const decks = [0, 1].map(() => { const el = new Audio(); el.preload = 'auto'; return { el, track: null, gain: null, level: 1, ramp: 0 }; });
  const now = () => decks[cur];
  const E = HAADU.engine = { playing: false, loading: false, ios, BANDS, on: (h) => { on = h; } };

  // ---- Web Audio. iPhones stop Web Audio when the screen locks, so there it is only used if the equaliser is on. ----
  const wantGraph = () => AC && !local && (!ios || S.eq.on);
  function graph() {
    if (ctx || !wantGraph()) return;
    ctx = new AC({ latencyHint: 'playback' });
    pre = ctx.createGain(); master = ctx.createGain(); scope = ctx.createAnalyser(); scope.fftSize = 1024; scope.smoothingTimeConstant = .78; bins = new Uint8Array(scope.frequencyBinCount);
    eq = BANDS.map((f, i) => { const n = ctx.createBiquadFilter(); n.type = i === 0 ? 'lowshelf' : i === 4 ? 'highshelf' : 'peaking'; n.frequency.value = f; n.Q.value = .9; return n; });
    [pre, ...eq, scope, master, ctx.destination].reduce((a, b) => (a.connect(b), b));
    for (const d of decks) { d.gain = ctx.createGain(); d.gain.gain.value = d.level; ctx.createMediaElementSource(d.el).connect(d.gain).connect(pre); d.el.volume = 1; }
    E.applyEq(); E.applyVolume();
  }
  E.applyEq = () => {
    if (S.eq.on) graph();
    if (!ctx) return;
    const g = S.eq.on ? S.eq.g : [0, 0, 0, 0, 0];
    eq.forEach((n, i) => n.gain.setTargetAtTime(g[i], ctx.currentTime, .03));
    pre.gain.setTargetAtTime(10 ** (-Math.max(0, ...g) * .7 / 20), ctx.currentTime, .03); // headroom, so boosts do not distort
  };
  const loud = () => (S.muted ? 0 : S.vol ** 1.6);
  E.applyVolume = () => { if (ctx) master.gain.setTargetAtTime(loud(), ctx.currentTime, .015); else for (const d of decks) d.el.volume = loud() * d.level; };
  E.applySpeed = () => { for (const d of decks) { d.el.defaultPlaybackRate = d.el.playbackRate = S.speed; } };
  E.canFade = () => !!ctx || !ios;

  function fade(d, to, sec, then) {
    clearInterval(d.ramp); clearTimeout(d.done);
    if (ctx) {
      const g = d.gain.gain, t = ctx.currentTime, a = g.value;
      g.cancelScheduledValues(t); g.setValueAtTime(a, t);
      if (sec > .5) g.linearRampToValueAtTime(a + (to - a) * (to > a ? .72 : .28), t + sec / 2); // close to equal power
      g.linearRampToValueAtTime(to, t + sec); d.level = to;
    } else {
      const a = d.level, t0 = performance.now();
      d.ramp = setInterval(() => { const k = Math.min(1, (performance.now() - t0) / sec / 1000); d.level = a + (to - a) * k; d.el.volume = loud() * d.level; if (k === 1) clearInterval(d.ramp); }, 40);
    }
    if (then) d.done = setTimeout(then, sec * 1000 + 30);
  }
  const drop = (d, sec) => { const t = d.track; fade(d, 0, sec, () => { if (d !== now() && d.track === t) { d.el.pause(); d.track = null; } }); };

  // ---- songs as blobs: works offline, allows Web Audio, and lets the next song be ready early ----
  const urls = new Map();
  function urlFor(t) {
    let p = urls.get(t.id);
    if (p) { urls.delete(t.id); urls.set(t.id, p); return p; }
    p = t.file ? Files.blob(t.id).then((b) => { if (!b) throw new Error('missing'); return URL.createObjectURL(b); })
      : local ? Promise.resolve(t.src)
        : fetch(t.src).then((r) => { if (!r.ok) throw new Error(r.status); return r.blob(); }).then((b) => URL.createObjectURL(new Blob([b], { type: 'audio/mpeg' })));
    urls.set(t.id, p); p.catch(() => urls.delete(t.id));
    for (const [id, old] of urls) {
      if (urls.size <= 5) break;
      if (id === t.id || decks.some((d) => d.track && d.track.id === id)) continue;
      urls.delete(id); old.then((u) => u.startsWith('blob:') && URL.revokeObjectURL(u), () => {});
    }
    return p;
  }
  E.prefetch = (t) => { if (t) urlFor(t).catch(() => {}); };
  E.forget = (id) => { const p = urls.get(id); urls.delete(id); if (p) p.then((u) => u.startsWith('blob:') && URL.revokeObjectURL(u), () => {}); };

  // Safari only lets an audio element start from a tap, so there the first tap readies both players with a silent clip.
  // Other browsers don't need it, and Chrome can pause the real song at the moment the clip ends.
  const safari = ios || (/Safari\//.test(navigator.userAgent) && !/Chrom|Android|Edg|OPR/.test(navigator.userAgent));
  const unlock = () => { if (safari) for (const d of decks) if (!d.track && !d.el.src) { d.el.src = SILENT; d.el.play().catch(() => {}); } graph(); if (ctx && ctx.state !== 'running') ctx.resume(); };
  for (const ev of ['click', 'keydown']) addEventListener(ev, unlock, { capture: true, once: true });
  document.addEventListener('visibilitychange', () => { if (!document.hidden && ctx && E.playing && ctx.state !== 'running') ctx.resume(); });

  E.load = async (track, { at = 0, fadeSec = 0 } = {}) => {
    const my = ++token, from = now();
    E.loading = true; E.playing = true;
    if (!fadeSec && from.track) { fade(from, 0, .06, () => { if (my === token || from !== now()) from.el.pause(); }); }
    emit('state');
    let url;
    try { url = await urlFor(track); } catch { if (my === token) { E.loading = E.playing = false; emit('state'); emit('error', track); } return; }
    if (my !== token) return;
    graph(); if (ctx && ctx.state !== 'running') ctx.resume();
    const to = decks[1 - cur]; clearTimeout(to.done); clearInterval(to.ramp);
    cur = 1 - cur; to.track = track; to.el.src = url; E.applySpeed();
    if ('preservesPitch' in to.el) to.el.preservesPitch = true;
    fade(to, 0, .001);
    if (at) await new Promise((ok) => { to.el.onloadedmetadata = to.el.onerror = ok; }).then(() => { to.el.onloadedmetadata = to.el.onerror = null; if (to.track === track && at < to.el.duration - 1) to.el.currentTime = at; });
    if (my !== token) return;
    try { await to.el.play(); } catch (e) {
      if (my !== token || e.name === 'AbortError') return;
      E.loading = E.playing = false; emit('state'); emit(e.name === 'NotAllowedError' ? 'blocked' : 'error', track); return;
    }
    if (my !== token) return;
    fade(to, 1, fadeSec || .02); if (from.track) drop(from, fadeSec || .06);
    E.loading = false; emit('state');
  };
  E.play = async () => {
    const d = now(); if (!d.track) return false;
    E.playing = true; graph(); if (ctx && ctx.state !== 'running') ctx.resume();
    fade(d, 1, .08);
    try { await d.el.play(); } catch (e) { if (e.name !== 'AbortError') E.playing = false; }
    emit('state'); return true;
  };
  E.pause = (sec = .08) => {
    E.playing = false; if (E.loading) { token++; E.loading = false; }
    const d = now(), other = decks[1 - cur]; if (other.track) drop(other, .05);
    fade(d, 0, sec, () => { if (!E.playing) d.el.pause(); }); emit('state');
  };
  E.stop = () => { token++; E.playing = E.loading = false; for (const d of decks) { clearTimeout(d.done); d.el.pause(); d.track = null; } emit('state'); };
  E.seek = (s) => { const d = now(); if (d.track) d.el.currentTime = Math.max(0, Math.min(s, (d.el.duration || 1e9) - .05)); };
  E.track = () => now().track;
  E.pos = () => now().el.currentTime || 0;
  E.dur = () => (isFinite(now().el.duration) ? now().el.duration : 0);

  /* Loudness of 16 bands from 0 to 1, for the record on screen. */
  E.levels = (out) => {
    const d = now();
    if (scope && E.playing) {
      scope.getByteFrequencyData(bins);
      for (let i = 0; i < 16; i++) { const a = Math.floor(1.6 * 1.36 ** i), b = Math.max(a + 1, Math.floor(1.6 * 1.36 ** (i + 1))); let m = 0; for (let k = a; k < b && k < bins.length; k++) m = Math.max(m, bins[k]); out[i] = (m / 255) ** 1.8; }
    } else {
      const p = d.track && d.track.peaks, v = E.playing && p ? parseInt(p[Math.min(p.length - 1, Math.floor(E.pos() / (E.dur() || 1) * p.length))], 36) / 35 : 0, t = performance.now() / 260;
      for (let i = 0; i < 16; i++) out[i] = v * (.45 + .4 * Math.sin(t + i * 1.7) ** 2);
    }
    return out;
  };

  for (const d of decks) {
    d.el.addEventListener('timeupdate', () => { if (d === now() && d.track && !E.loading) emit('time'); });
    d.el.addEventListener('ended', () => { if (d === now() && d.track && d.el.ended && !E.loading) emit('ended'); });
    d.el.addEventListener('error', () => { if (d === now() && d.track && d.el.error && E.playing && !E.loading) { E.playing = false; emit('state'); emit('error', d.track); } });
    // Headphones unplugged, a phone call, or another app: follow what the system did.
    d.el.addEventListener('pause', () => { if (d === now() && d.track && E.playing && !E.loading && d.el.paused && !d.el.ended) { E.playing = false; emit('state'); } });
    d.el.addEventListener('play', () => { if (d === now() && d.track && !E.playing && !E.loading && !d.el.paused) { E.playing = true; fade(d, 1, .05); emit('state'); } });
  }
})();
