/* CutFlow – frame-accurate players and the annotation overlay.
   Player: common API (play, pause, seekFrame, step, frame, time) over either
   - VideoPlayer: an uploaded file played through <video>, or
   - DemoPlayer: a sample cut rendered frame by frame on a canvas. */
(function () {
  'use strict';
  const CF = window.CF;
  const clamp = (x, a, b) => Math.max(a, Math.min(b, x));

  class Player {
    constructor(version) {
      this.v = version;
      this.fps = version.fps || 24;
      this.duration = version.duration || 30;
      this.aspect = (version.width && version.height) ? version.width / version.height : 16 / 9;
      this.el = document.createElement('div');
      this.el.className = 'surface';
      this.handlers = {};
      this.playing = false;
      this.rate = 1;
      this.loop = false;
      this.range = null; // optional {start,end} seconds to loop inside
    }
    on(ev, f) { (this.handlers[ev] = this.handlers[ev] || []).push(f); return this; }
    emit(ev, ...a) { (this.handlers[ev] || []).forEach((f) => f(...a)); }
    get totalFrames() { return Math.max(1, Math.round(this.duration * this.fps)); }
    get frame() { return clamp(Math.floor(this.time * this.fps + 1e-3), 0, this.totalFrames - 1); }
    seekFrame(f) { f = clamp(Math.round(f), 0, this.totalFrames - 1); this.seek((f + 0.5) / this.fps); }
    step(n) { this.pause(); this.seekFrame(this.frame + n); }
    toggle() { this.playing ? this.pause() : this.play(); }
    setRate(r) { this.rate = r; }
    contentRect() {
      const W = this.el.clientWidth, Hh = this.el.clientHeight;
      if (!W || !Hh) return { x: 0, y: 0, w: W, h: Hh };
      let w = W, h = W / this.aspect;
      if (h > Hh) { h = Hh; w = Hh * this.aspect; }
      return { x: (W - w) / 2, y: (Hh - h) / 2, w, h };
    }
    destroy() { this.pause(); this.handlers = {}; this.el.remove(); }
  }

  /* ---------------- Uploaded video ---------------- */
  class VideoPlayer extends Player {
    constructor(version) {
      super(version);
      const vid = (this.video = document.createElement('video'));
      vid.playsInline = true;
      vid.preload = 'auto';
      vid.className = 'media';
      this.el.appendChild(vid);
      this._raf = null;
      this.ready = this._load();
      vid.addEventListener('play', () => { this.playing = true; this.emit('state'); this._tick(); });
      vid.addEventListener('pause', () => { this.playing = false; this.emit('state'); this.emit('time'); });
      vid.addEventListener('seeked', () => this.emit('time'));
      vid.addEventListener('ended', () => {
        if (this.loop) { vid.currentTime = 0; vid.play(); }
        else { this.playing = false; this.emit('state'); }
      });
    }
    async _load() {
      const blob = await CF.idb.get(this.v.source.blobId).catch(() => null);
      if (!blob) { this.missing = true; throw new Error('missing'); }
      this.url = URL.createObjectURL(blob);
      this.video.src = this.url;
      await new Promise((res, rej) => {
        this.video.addEventListener('loadedmetadata', res, { once: true });
        this.video.addEventListener('error', () => rej(new Error('decode')), { once: true });
      });
      if (isFinite(this.video.duration) && this.video.duration > 0) this.duration = this.video.duration;
      if (this.video.videoWidth) this.aspect = this.video.videoWidth / this.video.videoHeight;
      this.emit('time');
    }
    get time() { return this.video.currentTime || 0; }
    get muted() { return this.video.muted; }
    set muted(m) { this.video.muted = m; }
    seek(t) { this.video.currentTime = clamp(t, 0, this.duration); this.emit('time'); }
    play() {
      if (this.frame >= this.totalFrames - 1) this.seek(0);
      this.video.playbackRate = this.rate;
      const p = this.video.play();
      if (p && p.catch) p.catch(() => {});
    }
    pause() { this.video.pause(); }
    setRate(r) { this.rate = r; this.video.playbackRate = r; }
    _tick() {
      cancelAnimationFrame(this._raf);
      const loop = () => {
        if (!this.playing) return;
        if (this.range && this.time >= this.range.end) this.seek(this.range.start);
        this.emit('time');
        this._raf = requestAnimationFrame(loop);
      };
      loop();
    }
    destroy() { super.destroy(); cancelAnimationFrame(this._raf); this.video.removeAttribute('src'); this.video.load(); if (this.url) URL.revokeObjectURL(this.url); }
  }

  /* ---------------- Sample cut rendered on canvas ---------------- */
  const VARIANTS = {
    1: { logo: '#3B82F6', glow: 26, lower: false, tag: false, arrowAt: 3.0, intro: 0.6, title: 'Founder' },
    2: { logo: '#3B82F6', glow: 26, lower: 'wide', tag: false, arrowAt: 4.2, intro: 1.4, title: 'Founder' },
    3: { logo: '#22D3EE', glow: 34, lower: 'safe', tag: true, arrowAt: 4.9, intro: 1.4, title: 'Founder & CD' },
  };

  class DemoPlayer extends Player {
    constructor(version) {
      super(version);
      this.aspect = 16 / 9;
      const c = (this.canvas = document.createElement('canvas'));
      c.width = 1280; c.height = 720; c.className = 'media';
      this.ctx = c.getContext('2d');
      this.el.appendChild(c);
      this._t = 0;
      this._raf = null;
      this.muted = true;
      this.variant = version.source.variant || 3;
      this.ready = Promise.resolve();
      this.draw();
    }
    get time() { return this._t; }
    seek(t) { this._t = clamp(t, 0, this.duration - 1e-4); this.draw(); this.emit('time'); }
    play() {
      if (this.playing) return;
      if (this.frame >= this.totalFrames - 1) this._t = 0;
      this.playing = true; this.emit('state');
      let last = performance.now();
      const loop = (ts) => {
        if (!this.playing) return;
        this._t += ((ts - last) / 1000) * this.rate; last = ts;
        if (this.range && this._t >= this.range.end) this._t = this.range.start;
        if (this._t >= this.duration) {
          if (this.loop) this._t = 0;
          else { this._t = this.duration - 1e-4; this.draw(); this.pause(); this.emit('time'); return; }
        }
        this.draw(); this.emit('time');
        this._raf = requestAnimationFrame(loop);
      };
      this._raf = requestAnimationFrame(loop);
    }
    pause() { if (!this.playing) return; this.playing = false; cancelAnimationFrame(this._raf); this.emit('state'); }
    draw() {
      // Render exactly the frame the playhead is on, so stepping is frame-accurate.
      const t = this.frame / this.fps;
      if (this.variant === 4) drawTeaser(this.ctx, t, this.duration, this.frame, this.fps, this.v);
      else drawBrandFilm(this.ctx, t, this.frame, this.fps, this.v, VARIANTS[this.variant] || VARIANTS[3]);
    }
  }

  function burnIn(ctx, frame, fps, v) {
    ctx.save();
    ctx.font = '600 18px Inter, system-ui, sans-serif';
    ctx.fillStyle = 'rgba(0,0,0,.45)';
    roundRect(ctx, 22, 20, 190, 34, 8); ctx.fill();
    ctx.fillStyle = '#fff';
    ctx.fillText(`V${v.n} · 1080p · ${v.fps} fps`, 36, 43);
    const tc = CF.tc(frame, fps);
    ctx.fillStyle = 'rgba(0,0,0,.45)';
    roundRect(ctx, 1280 - 22 - 150, 20, 150, 34, 8); ctx.fill();
    ctx.fillStyle = '#fff'; ctx.font = '600 18px ui-monospace, SFMono-Regular, Menlo, monospace';
    ctx.fillText(tc, 1280 - 22 - 138, 43);
    ctx.restore();
  }
  function roundRect(ctx, x, y, w, h, r) {
    ctx.beginPath(); ctx.moveTo(x + r, y); ctx.arcTo(x + w, y, x + w, y + h, r); ctx.arcTo(x + w, y + h, x, y + h, r);
    ctx.arcTo(x, y + h, x, y, r); ctx.arcTo(x, y, x + w, y, r); ctx.closePath();
  }
  const ease = (x) => { x = clamp(x, 0, 1); return x < 0.5 ? 2 * x * x : 1 - Math.pow(-2 * x + 2, 2) / 2; };

  function bg(ctx, t, a, b) {
    const g = ctx.createLinearGradient(0, 0, 1280, 720);
    g.addColorStop(0, a); g.addColorStop(1, b);
    ctx.fillStyle = g; ctx.fillRect(0, 0, 1280, 720);
    for (let i = 0; i < 18; i++) {
      const x = (i * 211 + t * 12 * ((i % 3) + 1)) % 1340 - 30, y = (i * 137) % 720;
      ctx.fillStyle = `rgba(255,255,255,${0.03 + (i % 4) * 0.012})`;
      ctx.beginPath(); ctx.arc(x, y, 2 + (i % 5) * 1.2, 0, Math.PI * 2); ctx.fill();
    }
  }
  function diamond(ctx, cx, cy, s, color, glow) {
    ctx.save(); ctx.translate(cx, cy); ctx.rotate(Math.PI / 4);
    ctx.shadowColor = color; ctx.shadowBlur = glow;
    ctx.fillStyle = color; ctx.fillRect(-s / 2, -s / 2 - s * 0.32, s * 0.72, s * 0.72);
    ctx.globalAlpha = 0.75; ctx.fillStyle = '#A78BFA'; ctx.fillRect(-s / 2 + s * 0.28, -s / 2 + s * 0.12, s * 0.72, s * 0.72);
    ctx.restore();
  }

  function drawBrandFilm(ctx, t, frame, fps, v, cfg) {
    bg(ctx, t, '#1E1B4B', '#4C1D95');
    const fade = (a, b) => Math.min(clamp((t - a) / 0.4, 0, 1), clamp((b - t) / 0.4, 0, 1));
    if (t < 8) {
      ctx.globalAlpha = fade(-1, 8);
      const k = ease(t / cfg.intro);
      diamond(ctx, 640, 300, 120 * k, cfg.logo, cfg.glow);
      ctx.globalAlpha *= clamp((t - 1.6) / 0.8, 0, 1);
      ctx.fillStyle = '#fff'; ctx.textAlign = 'center';
      ctx.font = '800 64px Inter, system-ui, sans-serif';
      ctx.fillText('N O R T H S T A R', 640, 470);
      ctx.font = '500 20px Inter, system-ui, sans-serif'; ctx.fillStyle = 'rgba(255,255,255,.7)';
      ctx.fillText('BRAND FILM 2026', 640, 510);
      // arrow sweep + ring
      const a = clamp((t - cfg.arrowAt) / 1.2, 0, 1);
      if (a > 0) {
        ctx.globalAlpha = fade(-1, 8);
        const x = 1100 - 700 * ease(a);
        ctx.strokeStyle = '#F43F5E'; ctx.lineWidth = 6; ctx.lineCap = 'round';
        ctx.beginPath(); ctx.moveTo(x + 260, 300); ctx.lineTo(x, 300); ctx.stroke();
        ctx.beginPath(); ctx.moveTo(x + 26, 276); ctx.lineTo(x, 300); ctx.lineTo(x + 26, 324); ctx.stroke();
        ctx.beginPath(); ctx.arc(640, 300, 120 + 20 * Math.sin(t * 3), 0, Math.PI * 2 * ease(a)); ctx.stroke();
      }
      ctx.textAlign = 'left';
    } else if (t < 22) {
      ctx.globalAlpha = fade(8, 22);
      ctx.fillStyle = 'rgba(0,0,0,.35)'; ctx.fillRect(0, 0, 1280, 720);
      for (let i = 0; i < 7; i++) {
        ctx.fillStyle = `rgba(167,139,250,${0.12 + (i % 3) * 0.05})`;
        ctx.beginPath(); ctx.arc(900 + Math.sin(i * 1.7 + t * 0.3) * 260, 140 + i * 70, 40 + (i % 3) * 18, 0, Math.PI * 2); ctx.fill();
      }
      // subject
      const sway = Math.sin(t * 1.3) * 6;
      ctx.fillStyle = '#0F0A2E';
      ctx.beginPath(); ctx.arc(520 + sway, 300, 78, 0, Math.PI * 2); ctx.fill();
      ctx.beginPath(); ctx.ellipse(520 + sway, 610, 200, 220, 0, Math.PI, 0); ctx.fill();
      ctx.fillStyle = 'rgba(255,255,255,.08)';
      ctx.beginPath(); ctx.arc(500 + sway, 285, 78, 0, Math.PI * 2); ctx.fill();
      // subtitles
      const lines = ['We started with one camera and a lot of patience.', 'Every frame had to earn its place.', 'Northstar is about stories people remember.'];
      const li = Math.min(2, Math.floor((t - 8) / 4.7));
      ctx.font = '500 28px Inter, system-ui, sans-serif'; ctx.textAlign = 'center';
      ctx.fillStyle = 'rgba(0,0,0,.55)'; const tw = ctx.measureText(lines[li]).width;
      roundRect(ctx, 640 - tw / 2 - 16, 628, tw + 32, 46, 8); ctx.fill();
      ctx.fillStyle = '#fff'; ctx.fillText(lines[li], 640, 661); ctx.textAlign = 'left';
      if (cfg.lower && t > 9 && t < 16) {
        const s = ease((t - 9) / 0.5) * ease((16 - t) / 0.5);
        const w = cfg.lower === 'wide' ? 690 : 470;
        ctx.globalAlpha *= s;
        ctx.fillStyle = 'rgba(15,10,46,.85)'; roundRect(ctx, 64, 520, w, 92, 10); ctx.fill();
        ctx.fillStyle = cfg.logo; ctx.fillRect(64, 520, 8, 92);
        ctx.fillStyle = '#fff'; ctx.font = '700 32px Inter, system-ui, sans-serif'; ctx.fillText('Ananya Rao', 92, 560);
        ctx.font = '500 22px Inter, system-ui, sans-serif'; ctx.fillStyle = 'rgba(255,255,255,.75)'; ctx.fillText(cfg.title + ', Northstar Studio', 92, 594);
      }
    } else {
      ctx.globalAlpha = fade(22, 31);
      diamond(ctx, 640, 250, 90, cfg.logo, cfg.glow);
      ctx.fillStyle = '#fff'; ctx.textAlign = 'center';
      ctx.font = '800 72px Inter, system-ui, sans-serif'; ctx.fillText('N O R T H S T A R', 640, 420);
      if (cfg.tag) {
        ctx.globalAlpha *= clamp((t - 23.5) / 0.8, 0, 1);
        ctx.font = '500 26px Inter, system-ui, sans-serif'; ctx.fillStyle = 'rgba(255,255,255,.8)';
        ctx.fillText('Stories people remember.', 640, 470);
      }
      ctx.globalAlpha = fade(22, 31) * 0.7;
      ctx.font = '500 20px Inter, system-ui, sans-serif'; ctx.fillStyle = '#fff'; ctx.fillText('northstar.example', 640, 600);
      ctx.textAlign = 'left';
    }
    ctx.globalAlpha = 1;
    burnIn(ctx, frame, fps, v);
  }

  function drawTeaser(ctx, t, dur, frame, fps, v) {
    bg(ctx, t, '#431407', '#C2410C');
    ctx.save(); ctx.translate(640, 330); ctx.rotate(t * 0.6);
    ctx.strokeStyle = '#FDBA74'; ctx.lineWidth = 10;
    ctx.beginPath(); ctx.arc(0, 0, 130, 0, Math.PI * 1.6); ctx.stroke();
    ctx.rotate(-t * 1.4); ctx.strokeStyle = 'rgba(255,255,255,.6)'; ctx.lineWidth = 4;
    ctx.beginPath(); ctx.arc(0, 0, 95, 0, Math.PI * 1.2); ctx.stroke(); ctx.restore();
    ctx.fillStyle = '#fff'; ctx.textAlign = 'center'; ctx.font = '800 60px Inter, system-ui, sans-serif';
    ctx.fillText('L U M E N', 640, 345);
    ctx.globalAlpha = clamp((t - 6) / 1, 0, 1);
    ctx.font = '500 28px Inter, system-ui, sans-serif'; ctx.fillText('Sound, refined.', 640, 560);
    ctx.globalAlpha = 1; ctx.textAlign = 'left';
    burnIn(ctx, frame, fps, v);
  }

  CF.createPlayer = function (version) {
    const p = version.source.type === 'demo' ? new DemoPlayer(version) : new VideoPlayer(version);
    p.ready.catch(() => {});
    return p;
  };

  /* ---------------- Annotation overlay ---------------- */
  class Overlay {
    constructor(player) {
      this.player = player;
      this.canvas = document.createElement('canvas');
      this.canvas.className = 'overlay';
      this.ctx = this.canvas.getContext('2d');
      player.el.appendChild(this.canvas);
      this.shapes = [];
      this.draft = null;
      this.editing = false;
      this.tool = 'arrow'; this.color = '#EF4444';
      this._ro = new ResizeObserver(() => this.render());
      this._ro.observe(player.el);
      const pt = (e) => {
        const r = this.canvas.getBoundingClientRect(), c = this.player.contentRect();
        return [clamp((e.clientX - r.left - c.x) / c.w, 0, 1), clamp((e.clientY - r.top - c.y) / c.h, 0, 1)];
      };
      this.canvas.addEventListener('pointerdown', (e) => {
        if (!this.editing) return;
        e.preventDefault();
        this.canvas.setPointerCapture(e.pointerId);
        this.cur = { tool: this.tool, color: this.color, w: this.tool === 'pen' ? 3 : 4, pts: [pt(e), pt(e)] };
        this.render();
      });
      this.canvas.addEventListener('pointermove', (e) => {
        if (!this.cur) return;
        if (this.cur.tool === 'pen') this.cur.pts.push(pt(e)); else this.cur.pts[1] = pt(e);
        this.render();
      });
      const end = () => {
        if (!this.cur) return;
        const [a, b] = [this.cur.pts[0], this.cur.pts[this.cur.pts.length - 1]];
        if (this.cur.tool === 'pen' ? this.cur.pts.length > 2 : Math.hypot(a[0] - b[0], a[1] - b[1]) > 0.01) this.draft.push(this.cur);
        this.cur = null; this.render(); this.onchange && this.onchange();
      };
      this.canvas.addEventListener('pointerup', end);
      this.canvas.addEventListener('pointercancel', end);
    }
    show(shapes) { this.shapes = shapes || []; this.render(); }
    startEditing(initial) { this.editing = true; this.draft = (initial || []).slice(); this.canvas.classList.add('editing'); this.render(); }
    stopEditing() { const d = this.draft || []; this.editing = false; this.draft = null; this.cur = null; this.canvas.classList.remove('editing'); this.render(); return d; }
    undo() { if (this.draft && this.draft.length) { this.draft.pop(); this.render(); this.onchange && this.onchange(); } }
    clear() { if (this.draft) { this.draft = []; this.render(); this.onchange && this.onchange(); } }
    render() {
      const el = this.player.el, dpr = window.devicePixelRatio || 1;
      const W = el.clientWidth, H = el.clientHeight;
      if (this.canvas.width !== Math.round(W * dpr) || this.canvas.height !== Math.round(H * dpr)) {
        this.canvas.width = Math.round(W * dpr); this.canvas.height = Math.round(H * dpr);
      }
      const ctx = this.ctx; ctx.setTransform(dpr, 0, 0, dpr, 0, 0); ctx.clearRect(0, 0, W, H);
      const r = this.player.contentRect();
      const list = this.editing ? (this.draft || []).concat(this.cur ? [this.cur] : []) : this.shapes;
      list.forEach((s) => drawShape(ctx, s, r));
      if (this.editing) {
        ctx.strokeStyle = 'rgba(124,92,252,.9)'; ctx.setLineDash([6, 4]); ctx.lineWidth = 2;
        ctx.strokeRect(r.x + 1, r.y + 1, r.w - 2, r.h - 2); ctx.setLineDash([]);
      }
    }
    destroy() { this._ro.disconnect(); this.canvas.remove(); }
  }
  function drawShape(ctx, s, r) {
    const P = (p) => [r.x + p[0] * r.w, r.y + p[1] * r.h];
    const lw = s.w * Math.max(1, r.w / 640);
    ctx.save();
    ctx.strokeStyle = s.color; ctx.fillStyle = s.color; ctx.lineWidth = lw; ctx.lineCap = 'round'; ctx.lineJoin = 'round';
    ctx.shadowColor = 'rgba(0,0,0,.5)'; ctx.shadowBlur = 4;
    const a = P(s.pts[0]), b = P(s.pts[s.pts.length - 1]);
    if (s.tool === 'pen') {
      ctx.beginPath(); s.pts.forEach((p, i) => { const q = P(p); i ? ctx.lineTo(q[0], q[1]) : ctx.moveTo(q[0], q[1]); }); ctx.stroke();
    } else if (s.tool === 'rect') {
      ctx.strokeRect(Math.min(a[0], b[0]), Math.min(a[1], b[1]), Math.abs(b[0] - a[0]), Math.abs(b[1] - a[1]));
    } else if (s.tool === 'ellipse') {
      ctx.beginPath(); ctx.ellipse((a[0] + b[0]) / 2, (a[1] + b[1]) / 2, Math.abs(b[0] - a[0]) / 2, Math.abs(b[1] - a[1]) / 2, 0, 0, Math.PI * 2); ctx.stroke();
    } else {
      const ang = Math.atan2(b[1] - a[1], b[0] - a[0]), hl = 6 + lw * 3;
      ctx.beginPath(); ctx.moveTo(a[0], a[1]); ctx.lineTo(b[0], b[1]); ctx.stroke();
      ctx.beginPath(); ctx.moveTo(b[0], b[1]);
      ctx.lineTo(b[0] - hl * Math.cos(ang - 0.45), b[1] - hl * Math.sin(ang - 0.45));
      ctx.lineTo(b[0] - hl * Math.cos(ang + 0.45), b[1] - hl * Math.sin(ang + 0.45)); ctx.closePath(); ctx.fill();
    }
    ctx.restore();
  }
  CF.Overlay = Overlay;
  CF.drawShape = drawShape;
})();
