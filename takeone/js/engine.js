// Playback and rendering engine. Every frame is composited in WebGL: main track (with transitions),
// overlays (picture in picture, green screen), then titles. Grading and VFX run in one fragment shader.
import { layoutMain, totalDuration, clipLen, effectiveGrade, FONTS } from './model.js';

const VS = `#version 300 es
in vec2 aPos;
uniform vec2 uRes, uCenter, uHalf; uniform float uRot; uniform vec4 uCrop; uniform vec2 uFlip;
out vec2 vUV; out vec2 vQ;
void main(){
  vec2 p = aPos*2.0-1.0;
  vec2 q = p*uHalf; float c=cos(uRot), s=sin(uRot);
  q = vec2(q.x*c - q.y*s, q.x*s + q.y*c) + uCenter;
  gl_Position = vec4(q/(uRes*0.5), 0.0, 1.0);
  vec2 uv = vec2(aPos.x, 1.0-aPos.y);
  if (uFlip.x>0.5) uv.x = 1.0-uv.x; if (uFlip.y>0.5) uv.y = 1.0-uv.y;
  vQ = aPos;
  vUV = mix(uCrop.xy, uCrop.zw, uv);
}`;

const FS = `#version 300 es
precision highp float;
in vec2 vUV; in vec2 vQ; out vec4 o;
uniform sampler2D uTex; uniform vec2 uRes, uTexSize; uniform float uTime, uOpacity;
uniform float uExp,uCon,uHi,uSh,uWh,uBl,uTemp,uTint,uSat,uVib,uFade;
uniform vec3 uSplitS, uSplitH;
uniform float uBlur,uSharp,uVig,uGrain,uRGB,uGlitch,uBgLod,uZebra;
uniform vec4 uKey; uniform vec3 uKeyC; uniform float uSpill;
uniform vec4 uWipe; uniform vec4 uFadeTo; uniform float uRaw;
float h(vec2 p){return fract(sin(dot(p,vec2(12.9898,78.233)))*43758.5453);}
vec4 tap(vec2 uv, float lod){ return textureLod(uTex, uv, lod); }
vec4 samp(vec2 uv){
  float lod = uBgLod;
  if (uBlur>0.0){
    float r = uBlur*0.045; lod = max(lod, log2(1.0+uBlur*60.0));
    vec4 a = tap(uv,lod)*0.2;
    for(int i=0;i<8;i++){ float an=float(i)*0.7854; a += tap(uv+vec2(cos(an),sin(an))*r*vec2(uTexSize.y/uTexSize.x,1.0),lod)*0.1; }
    return a;
  }
  return tap(uv, lod);
}
vec3 cbcr(vec3 c){ return vec3(dot(c,vec3(.299,.587,.114)), (c.b-dot(c,vec3(.299,.587,.114)))*0.565, (c.r-dot(c,vec3(.299,.587,.114)))*0.713); }
void main(){
  vec2 uv = vUV;
  if (uGlitch>0.0){
    float band = floor(uv.y*24.0); float tt = floor(uTime*14.0);
    float k = step(0.82, h(vec2(band, tt)));
    uv.x += (h(vec2(band*1.7, tt))-0.5)*uGlitch*0.12*k;
  }
  vec4 t = samp(uv);
  if (uRGB>0.0 || uGlitch>0.0){
    float off = uRGB*0.012 + uGlitch*0.008*step(0.6,h(vec2(floor(uTime*10.0),1.0)));
    t.r = samp(uv+vec2(off,0)).r; t.b = samp(uv-vec2(off,0)).b;
  }
  if (uSharp>0.0){
    vec2 px = 1.0/uTexSize;
    vec4 b = (tap(uv+vec2(px.x,0),0.0)+tap(uv-vec2(px.x,0),0.0)+tap(uv+vec2(0,px.y),0.0)+tap(uv-vec2(0,px.y),0.0))*0.25;
    t = t + (t-b)*uSharp*2.5;
  }
  float a = clamp(t.a,0.0,1.0);
  vec3 c = a>0.0 ? t.rgb/a : vec3(0);
  if (uKey.x>0.5){
    vec3 k1 = cbcr(c), k2 = cbcr(uKeyC);
    float d = distance(k1.yz, k2.yz);
    float m = smoothstep(uKey.y, uKey.y+uKey.z, d);
    a *= m;
    float l = k1.x; float sp = (1.0-smoothstep(uKey.y, uKey.y+uKey.z*3.0+0.15, d))*uSpill;
    c = mix(c, vec3(l), sp);
  }
  if (uRaw<0.5){
    c *= exp2(uExp);
    c *= vec3(1.0+uTemp*0.18, 1.0-uTint*0.14, 1.0-uTemp*0.18);
    float l = dot(c, vec3(.2126,.7152,.0722));
    c += uSh*0.28*(1.0-smoothstep(0.0,0.55,l));
    c += uHi*0.28*smoothstep(0.45,1.0,l);
    c += uBl*0.15*(1.0-smoothstep(0.0,0.25,l));
    c *= 1.0 + uWh*0.25*smoothstep(0.6,1.0,l);
    c = (c-0.5)*(1.0+uCon)+0.5;
    l = dot(c, vec3(.2126,.7152,.0722));
    c += uSplitS*(1.0-l) + uSplitH*l;
    c = mix(vec3(l), c, 1.0+uSat);
    float s = max(c.r,max(c.g,c.b))-min(c.r,min(c.g,c.b));
    c = mix(vec3(l), c, 1.0+uVib*(1.0-clamp(s,0.0,1.0)));
    c = c*(1.0-uFade*0.22)+uFade*0.1;
    if (uVig>0.0){ float dv = distance(vQ, vec2(0.5)); c *= mix(1.0, smoothstep(0.85,0.2,dv), uVig); }
    if (uGrain>0.0) c += (h(gl_FragCoord.xy*0.37+fract(uTime*7.13)*91.0)-0.5)*uGrain*0.22;
  }
  c = clamp(c,0.0,1.0);
  if (uFadeTo.w>0.0) c = mix(c, uFadeTo.rgb, uFadeTo.w);
  if (uZebra>0.5){ float l2 = dot(c, vec3(.2126,.7152,.0722)); if (l2>0.95 && mod(gl_FragCoord.x+gl_FragCoord.y, 12.0)<5.0) c = vec3(0.9,0.1,0.4); }
  if (uWipe.x>0.5){
    vec2 sp = gl_FragCoord.xy/uRes; float e = uWipe.z>0.5 ? sp.y : sp.x;
    a *= 1.0 - smoothstep(uWipe.y-0.02, uWipe.y+0.02, e);
  }
  a *= uOpacity;
  o = vec4(c*a, a);
}`;

export class Engine {
  constructor(canvas) {
    this.canvas = canvas;
    const gl = canvas.getContext('webgl2', { premultipliedAlpha: true, alpha: false, preserveDrawingBuffer: true, antialias: false });
    if (!gl) throw new Error('This device does not support WebGL 2, which TakeOne needs to render video.');
    this.gl = gl;
    this.prog = this._program(VS, FS);
    this.u = {};
    const n = gl.getProgramParameter(this.prog, gl.ACTIVE_UNIFORMS);
    for (let i = 0; i < n; i++) { const a = gl.getActiveUniform(this.prog, i); this.u[a.name] = gl.getUniformLocation(this.prog, a.name); }
    const buf = gl.createBuffer();
    gl.bindBuffer(gl.ARRAY_BUFFER, buf);
    gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([0, 0, 1, 0, 0, 1, 1, 1]), gl.STATIC_DRAW);
    const loc = gl.getAttribLocation(this.prog, 'aPos');
    gl.enableVertexAttribArray(loc); gl.vertexAttribPointer(loc, 2, gl.FLOAT, false, 0, 0);
    gl.pixelStorei(gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL, true);
    gl.enable(gl.BLEND); gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_ALPHA);
    this.textCanvas = document.createElement('canvas');
    this.tctx = this.textCanvas.getContext('2d');
    this.tex = new Map();       // key -> {tex,w,h}
    this.els = new Map();       // clip id -> media element
    this.media = new Map();     // media id -> {rec, url, img}
    this.project = null;
    this.time = 0; this.playing = false; this.zebra = false;
    this.onTime = null; this.onEnd = null; this.onFrame = null;
    this.muteAll = false;
    this._loop = this._loop.bind(this);
    this._dirty = true;
    requestAnimationFrame(this._loop);
  }
  _program(vs, fs) {
    const gl = this.gl;
    const mk = (t, s) => { const sh = gl.createShader(t); gl.shaderSource(sh, s); gl.compileShader(sh);
      if (!gl.getShaderParameter(sh, gl.COMPILE_STATUS)) throw new Error(gl.getShaderInfoLog(sh)); return sh; };
    const p = gl.createProgram();
    gl.attachShader(p, mk(gl.VERTEX_SHADER, vs)); gl.attachShader(p, mk(gl.FRAGMENT_SHADER, fs));
    gl.linkProgram(p);
    if (!gl.getProgramParameter(p, gl.LINK_STATUS)) throw new Error(gl.getProgramInfoLog(p));
    gl.useProgram(p);
    return p;
  }
  setSize(w, h) {
    if (this.canvas.width !== w || this.canvas.height !== h) {
      this.canvas.width = w; this.canvas.height = h;
      this.textCanvas.width = w; this.textCanvas.height = h;
    }
    this._dirty = true;
  }
  addMedia(rec) {
    if (this.media.has(rec.id)) return this.media.get(rec.id);
    const m = { rec, url: URL.createObjectURL(rec.blob), img: null };
    if (rec.kind === 'image') { m.img = new Image(); m.img.onload = () => { this._dirty = true; }; m.img.src = m.url; }
    this.media.set(rec.id, m);
    return m;
  }
  setProject(p) { this.project = p; this.invalidate(); }
  invalidate() { this._dirty = true; this._layout = null; }
  get duration() { return this.project ? totalDuration(this.project) : 0; }

  /* ---------- audio graph ---------- */
  audio() {
    if (!this.ac) {
      const AC = window.AudioContext || window.webkitAudioContext;
      this.ac = new AC();
      this.master = this.ac.createGain(); this.master.connect(this.ac.destination);
      this.recDest = this.ac.createMediaStreamDestination();
      this.master.connect(this.recDest);
    }
    if (this.ac.state === 'suspended') this.ac.resume();
    return this.ac;
  }
  _el(clip) {
    let e = this.els.get(clip.id);
    const m = this.media.get(clip.mediaId);
    if (!m) return null;
    if (e && e._mid === clip.mediaId) return e;
    if (e) this._drop(clip.id);
    e = document.createElement(clip.kind === 'audio' ? 'audio' : 'video');
    e.playsInline = true; e.preload = 'auto'; e.crossOrigin = 'anonymous';
    e.src = m.url; e._mid = clip.mediaId;
    e.addEventListener('seeked', () => { this._dirty = true; });
    e.addEventListener('loadeddata', () => { this._dirty = true; });
    if (this.ac) this._wire(e);
    this.els.set(clip.id, e);
    return e;
  }
  _wire(e) {
    if (e._gain) return;
    try {
      const src = this.ac.createMediaElementSource(e);
      e._gain = this.ac.createGain(); src.connect(e._gain); e._gain.connect(this.master);
    } catch (_) { /* element already wired */ }
  }
  _drop(id) {
    const e = this.els.get(id); if (!e) return;
    e.pause(); e.removeAttribute('src'); e.load();
    if (e._gain) e._gain.disconnect();
    this.els.delete(id); this.tex.delete('c' + id);
  }
  gc() {
    if (!this.project) return;
    const ids = new Set([...this.project.main, ...this.project.overlay, ...this.project.audio].map((c) => c.id));
    for (const id of [...this.els.keys()]) if (!ids.has(id)) this._drop(id);
  }

  /* ---------- transport ---------- */
  play() {
    if (!this.project) return;
    this.audio();
    for (const e of this.els.values()) this._wire(e);
    if (this.time >= this.duration - 0.02) this.time = 0;
    this.playing = true; this._t0 = performance.now(); this._s0 = this.time;
  }
  pause() { this.playing = false; for (const e of this.els.values()) e.pause(); this._dirty = true; }
  seek(t) { this.time = Math.max(0, Math.min(t, this.duration)); if (this.playing) { this._t0 = performance.now(); this._s0 = this.time; } this._dirty = true; }

  destroy() { this.dead = true; this.project = null; }
  _loop() {
    if (this.dead) return;
    requestAnimationFrame(this._loop);
    if (!this.project) return;
    if (this.playing) {
      this.time = this._s0 + (performance.now() - this._t0) / 1000;
      const d = this.duration;
      if (this.time >= d) { this.time = d; this.pause(); this._sync(); this.render(); if (this.onEnd) this.onEnd(); if (this.onTime) this.onTime(this.time); return; }
      this._sync(); this.render();
      if (this.onTime) this.onTime(this.time);
    } else if (this._dirty) {
      this._dirty = false; this._sync(); this.render();
    }
  }

  // Which clips are on screen or audible at time t, with each clip's source time.
  active(t) {
    const p = this.project, L = layoutMain(p), main = [];
    for (let i = 0; i < L.length; i++) { const e = L[i]; if (t >= e.start && t < e.end) main.push(e); }
    if (!main.length && L.length && t >= L[L.length - 1].end - 1e-3 && t <= L[L.length - 1].end + 1e-3) main.push(L[L.length - 1]);
    const ov = p.overlay.filter((c) => t >= c.start && t < c.start + clipLen(c));
    const au = p.audio.filter((c) => t >= c.start && t < c.start + clipLen(c));
    const tx = p.text.filter((c) => t >= c.start && t < c.start + c.duration);
    return { L, main, ov, au, tx };
  }
  srcTime(c, local) { return c.kind === 'image' ? 0 : Math.min(c.out - 0.001, c.in + local * (c.speed || 1)); }

  _sync() {
    const t = this.time, A = this.active(t), want = new Map();
    const need = (c, local, vol) => { want.set(c.id, { c, src: this.srcTime(c, local), vol }); };
    for (const e of A.main) if (e.clip.kind === 'video') need(e.clip, t - e.start, e.clip.muted ? 0 : e.clip.volume * this._xfade(e, t, A.main));
    for (const c of A.ov) if (c.kind === 'video') need(c, t - c.start, c.muted ? 0 : c.volume);
    for (const c of A.au) {
      const local = t - c.start, len = clipLen(c);
      let g = c.volume;
      if (c.fadeIn > 0 && local < c.fadeIn) g *= local / c.fadeIn;
      if (c.fadeOut > 0 && len - local < c.fadeOut) g *= Math.max(0, (len - local) / c.fadeOut);
      need(c, local, g);
    }
    // Pre-roll clips that start within the next second so they are ready.
    if (this.playing) {
      for (const e of A.L) if (e.clip.kind === 'video' && e.start > t && e.start - t < 1 && !want.has(e.clip.id)) {
        const el = this._el(e.clip); if (el && Math.abs(el.currentTime - e.clip.in) > 0.1) el.currentTime = e.clip.in;
      }
    }
    for (const [id, el] of this.els) if (!want.has(id) && !el.paused) el.pause();
    for (const { c, src, vol } of want.values()) {
      const el = this._el(c); if (!el) continue;
      const v = this.muteAll ? 0 : Math.max(0, Math.min(2, vol));
      if (el._gain) el._gain.gain.value = v; else el.volume = Math.min(1, v);
      if (this.playing) {
        el.playbackRate = c.speed || 1;
        if (el.paused) { if (Math.abs(el.currentTime - src) > 0.05) el.currentTime = src; el.play().catch(() => {}); }
        else if (Math.abs(el.currentTime - src) > 0.3) el.currentTime = src;
      } else {
        if (!el.paused) el.pause();
        if (Math.abs(el.currentTime - src) > 0.5 / 60 && el.readyState >= 1 && !el.seeking) el.currentTime = src;
      }
    }
  }
  _xfade(e, t, main) {
    if (main.length < 2) return 1;
    const b = main[1];
    const p = Math.min(1, Math.max(0, (t - b.start) / (b.tin || 1)));
    return e === b ? p : 1 - p;
  }

  /* ---------- textures ---------- */
  _texture(key, src, w, h, dynamic) {
    const gl = this.gl;
    let t = this.tex.get(key);
    if (!t) {
      t = { tex: gl.createTexture(), w: 0, h: 0, ok: false };
      gl.bindTexture(gl.TEXTURE_2D, t.tex);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR_MIPMAP_LINEAR);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
      this.tex.set(key, t);
    }
    gl.bindTexture(gl.TEXTURE_2D, t.tex);
    if (dynamic || !t.ok) {
      try {
        gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, src);
        gl.generateMipmap(gl.TEXTURE_2D);
        t.w = w; t.h = h; t.ok = true;
      } catch (_) { /* frame not ready */ }
    }
    return t.ok ? t : null;
  }
  _source(c) {
    if (c.kind === 'image') {
      const m = this.media.get(c.mediaId);
      if (!m || !m.img || !m.img.complete || !m.img.naturalWidth) return null;
      return this._texture('m' + c.mediaId, m.img, m.img.naturalWidth, m.img.naturalHeight, false);
    }
    const el = this.els.get(c.id) || this._el(c);
    if (!el || el.readyState < 2 || !el.videoWidth) return this.tex.get('c' + c.id) || null;
    return this._texture('c' + c.id, el, el.videoWidth, el.videoHeight, true);
  }

  /* ---------- drawing ---------- */
  render() {
    const gl = this.gl, p = this.project, W = this.canvas.width, H = this.canvas.height;
    gl.viewport(0, 0, W, H);
    const bg = p.background === 'white' ? [1, 1, 1] : hex(p.bgColor || '#000000');
    gl.clearColor(bg[0], bg[1], bg[2], 1); gl.clear(gl.COLOR_BUFFER_BIT);
    gl.uniform2f(this.u.uRes, W, H);
    gl.uniform1f(this.u.uTime, this.time);
    gl.uniform1f(this.u.uZebra, this.zebra && !this.exporting ? 1 : 0);
    const t = this.time, A = this.active(t);
    const main = A.main;
    for (let i = 0; i < main.length; i++) {
      const e = main[i], c = e.clip, tex = this._source(c); if (!tex) continue;
      const local = t - e.start, prog = clipLen(c) ? local / clipLen(c) : 0;
      const tr = { opacity: 1, dx: 0, dy: 0, zoom: 1, fadeTo: null, wipe: null, blur: 0 };
      const B = main.length > 1 ? main[1] : null;
      if (B && B.tin > 0) {
        const k = Math.min(1, Math.max(0, (t - B.start) / B.tin)), type = B.clip.transition.type, isB = e === B;
        if (type === 'dissolve') { if (isB) tr.opacity = k; }
        else if (type === 'black' || type === 'white') {
          const col = type === 'black' ? [0, 0, 0] : [1, 1, 1];
          if (isB) { tr.opacity = k >= .5 ? 1 : 0; tr.fadeTo = [...col, k >= .5 ? 2 - 2 * k : 1]; }
          else tr.fadeTo = [...col, Math.min(1, 2 * k)];
        } else if (type === 'wipe') { if (isB) tr.wipe = [1, k, 0]; }
        else if (type === 'slide') { if (isB) tr.dx = (1 - ease(k)) * W; }
        else if (type === 'push') { if (isB) tr.dy = -(1 - ease(k)) * H; else tr.dy = ease(k) * H; }
        else if (type === 'zoom') { if (isB) { tr.opacity = k; tr.zoom = 1 + (1 - ease(k)) * .35; } else tr.zoom = 1 + ease(k) * .15; }
        else if (type === 'blur') { const b = 1 - Math.abs(k * 2 - 1); tr.blur = b * .8; if (isB) tr.opacity = k; }
      }
      if (p.background === 'blur' && tr.opacity > 0) this._drawLayer(c, tex, { ...tr, bgFill: true }, prog);
      this._drawLayer(c, tex, tr, prog);
    }
    for (const c of A.ov) {
      const tex = this._source(c); if (!tex) continue;
      const local = t - c.start, len = clipLen(c);
      this._drawLayer(c, tex, { opacity: c.opacity, dx: 0, dy: 0, zoom: 1 }, len ? local / len : 0);
    }
    if (A.tx.length) {
      this._drawText(A.tx, t);
      const tt = this._texture('text', this.textCanvas, W, H, true);
      if (tt) this._draw(tt, { cx: 0, cy: 0, hw: W / 2, hh: H / 2, rot: 0, crop: [0, 0, 1, 1], flip: [0, 0], raw: true, opacity: 1 });
    }
    if (this.onFrame) this.onFrame();
  }

  _drawLayer(c, tex, tr, prog) {
    const W = this.canvas.width, H = this.canvas.height, T = c.transform;
    const crop = T.crop || [0, 0, 0, 0];
    const cw = Math.max(0.05, 1 - crop[0] - crop[2]), ch = Math.max(0.05, 1 - crop[1] - crop[3]);
    const sw = tex.w * cw, sh = tex.h * ch;
    let s;
    const cover = tr.bgFill || T.fit === 'cover';
    s = cover ? Math.max(W / sw, H / sh) : Math.min(W / sw, H / sh);
    let scale = tr.bgFill ? 1.02 : (T.scale || 1) * tr.zoom;
    let ox = tr.bgFill ? 0 : T.x * W, oy = tr.bgFill ? 0 : T.y * H;
    if (c.kenburns && !tr.bgFill) { const k = ease(Math.min(1, Math.max(0, prog))); scale *= 1.04 + k * 0.14; ox += (k - .5) * W * 0.04; oy += (k - .5) * H * 0.03; }
    const hw = sw * s * scale / 2, hh = sh * s * scale / 2;
    const G = effectiveGrade(c);
    this._draw(tex, {
      cx: ox + tr.dx, cy: -oy + tr.dy, hw, hh, rot: tr.bgFill ? 0 : -(T.rotate || 0) * Math.PI / 180,
      crop: [crop[0], crop[1], 1 - crop[2], 1 - crop[3]], flip: [T.flipH ? 1 : 0, T.flipV ? 1 : 0],
      g: G.g, fx: tr.bgFill ? { ...G.fx, blur: 0, vignette: 0 } : { ...G.fx, blur: Math.min(1, G.fx.blur + (tr.blur || 0)) }, split: G.split,
      opacity: tr.opacity * (tr.bgFill ? 0.85 : 1), bgLod: tr.bgFill ? 6 : 0, dim: tr.bgFill,
      key: !tr.bgFill && c.key && c.key.on ? c.key : null, fadeTo: tr.fadeTo, wipe: tr.wipe,
    });
  }

  _draw(t, o) {
    const gl = this.gl, u = this.u;
    gl.bindTexture(gl.TEXTURE_2D, t.tex);
    gl.uniform2f(u.uTexSize, t.w, t.h);
    gl.uniform2f(u.uCenter, o.cx, o.cy); gl.uniform2f(u.uHalf, o.hw, o.hh); gl.uniform1f(u.uRot, o.rot);
    gl.uniform4f(u.uCrop, ...o.crop); gl.uniform2f(u.uFlip, ...o.flip);
    gl.uniform1f(u.uOpacity, o.opacity);
    gl.uniform1f(u.uRaw, o.raw ? 1 : 0);
    const g = o.g || {}, fx = o.fx || {};
    gl.uniform1f(u.uExp, (g.exposure || 0) * 2 - (o.dim ? .6 : 0)); gl.uniform1f(u.uCon, g.contrast || 0);
    gl.uniform1f(u.uHi, g.highlights || 0); gl.uniform1f(u.uSh, g.shadows || 0);
    gl.uniform1f(u.uWh, g.whites || 0); gl.uniform1f(u.uBl, g.blacks || 0);
    gl.uniform1f(u.uTemp, g.temp || 0); gl.uniform1f(u.uTint, g.tint || 0);
    gl.uniform1f(u.uSat, g.saturation || 0); gl.uniform1f(u.uVib, g.vibrance || 0); gl.uniform1f(u.uFade, g.fade || 0);
    const sp = o.split || [[0, 0, 0], [0, 0, 0]];
    gl.uniform3f(u.uSplitS, ...sp[0]); gl.uniform3f(u.uSplitH, ...sp[1]);
    gl.uniform1f(u.uBlur, fx.blur || 0); gl.uniform1f(u.uSharp, fx.sharpen || 0); gl.uniform1f(u.uVig, fx.vignette || 0);
    gl.uniform1f(u.uGrain, fx.grain || 0); gl.uniform1f(u.uRGB, fx.rgbsplit || 0); gl.uniform1f(u.uGlitch, fx.glitch || 0);
    gl.uniform1f(u.uBgLod, o.bgLod || 0);
    if (o.key) { gl.uniform4f(u.uKey, 1, o.key.similarity * 0.5, o.key.smoothness * 0.5 + 0.001, 0); gl.uniform3f(u.uKeyC, ...hex(o.key.color)); gl.uniform1f(u.uSpill, o.key.spill); }
    else gl.uniform4f(u.uKey, 0, 0, 0, 0);
    gl.uniform4f(u.uWipe, ...(o.wipe ? [...o.wipe, 0] : [0, 0, 0, 0]));
    gl.uniform4f(u.uFadeTo, ...(o.fadeTo || [0, 0, 0, 0]));
    gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4);
  }

  _drawText(list, t) {
    const ctx = this.tctx, W = this.textCanvas.width, H = this.textCanvas.height;
    ctx.clearRect(0, 0, W, H);
    for (const c of list) {
      const local = t - c.start, rem = c.duration - local;
      let alpha = 1, sc = 1, dy = 0, txt = c.text;
      const inK = Math.min(1, local / .4), outK = Math.min(1, rem / .3);
      if (c.anim === 'fade') alpha = Math.min(inK, outK);
      else if (c.anim === 'pop') { sc = inK < 1 ? back(inK) : 1; alpha = Math.min(1, inK * 2) * outK; }
      else if (c.anim === 'slide') { dy = (1 - ease(inK)) * H * .06; alpha = inK * outK; }
      else if (c.anim === 'type') { txt = c.text.slice(0, Math.ceil(c.text.length * Math.min(1, local / Math.max(.6, c.text.length * .05)))); alpha = outK; }
      else if (c.anim === 'lower') { alpha = outK; }
      const size = Math.round(c.size / 100 * H);
      const font = (FONTS.find((f) => f.id === c.font) || FONTS[0]).css.replace('{s}', size);
      ctx.save();
      ctx.globalAlpha = Math.max(0, alpha);
      ctx.translate(c.x * W, c.y * H + dy); ctx.scale(sc, sc);
      ctx.font = font; ctx.textAlign = c.align; ctx.textBaseline = 'middle';
      const lines = txt.split('\n'), lh = size * 1.18;
      const widths = lines.map((l) => ctx.measureText(l).width), mw = Math.max(1, ...widths);
      const y0 = -(lines.length - 1) * lh / 2;
      if (c.bg !== 'none') {
        const pad = size * .35, bx = c.align === 'center' ? -mw / 2 : c.align === 'right' ? -mw : 0;
        let bw = mw + pad * 2;
        if (c.anim === 'lower') bw *= ease(inK);
        ctx.fillStyle = c.bgColor;
        roundRect(ctx, bx - pad, y0 - lh / 2 - pad * .4, bw, lines.length * lh + pad * .8, c.bg === 'pill' ? size * .6 : size * .12);
        ctx.fill();
      }
      lines.forEach((l, i) => {
        const y = y0 + i * lh;
        if (c.shadow) { ctx.shadowColor = 'rgba(0,0,0,.55)'; ctx.shadowBlur = size * .18; ctx.shadowOffsetY = size * .05; }
        if (c.outline) { ctx.lineWidth = size * .1; ctx.strokeStyle = '#000'; ctx.lineJoin = 'round'; ctx.strokeText(l, 0, y); }
        ctx.fillStyle = c.color; ctx.fillText(l, 0, y);
        ctx.shadowColor = 'transparent';
      });
      ctx.restore();
    }
  }

  // Current frame, scaled to a small canvas, for scopes and thumbnails.
  sample(w, h) {
    const c = this._sc || (this._sc = document.createElement('canvas'));
    c.width = w; c.height = h;
    const x = c.getContext('2d', { willReadFrequently: true });
    x.drawImage(this.canvas, 0, 0, w, h);
    return x;
  }
}

export const hex = (s) => { const n = parseInt((s || '#000000').slice(1), 16); return [(n >> 16 & 255) / 255, (n >> 8 & 255) / 255, (n & 255) / 255]; };
const ease = (k) => 1 - Math.pow(1 - k, 3);
const back = (k) => { const c1 = 1.70158, c3 = c1 + 1; return 1 + c3 * Math.pow(k - 1, 3) + c1 * Math.pow(k - 1, 2); };
function roundRect(ctx, x, y, w, h, r) {
  r = Math.min(r, h / 2, w / 2); ctx.beginPath();
  ctx.moveTo(x + r, y); ctx.arcTo(x + w, y, x + w, y + h, r); ctx.arcTo(x + w, y + h, x, y + h, r);
  ctx.arcTo(x, y + h, x, y, r); ctx.arcTo(x, y, x + w, y, r); ctx.closePath();
}
