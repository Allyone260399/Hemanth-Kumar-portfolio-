// Playback and rendering engine. Every frame is composited in WebGL 2: main track (with transitions),
// region effects, overlays (media, shapes, stickers), then titles. Grading, colour and VFX run in one shader.
import { layoutMain, totalDuration, clipLen, effectiveGrade, FONTS, srcAt, speedAt, anim, isStill } from './model.js';
import { afxChain, duckAt } from './audiofx.js';
import { curveTable, wheelRGB } from './color.js';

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
precision highp float; precision highp sampler3D;
in vec2 vUV; in vec2 vQ; out vec4 o;
uniform sampler2D uTex; uniform sampler2D uCurve; uniform sampler3D uLut;
uniform vec2 uRes, uTexSize; uniform float uTime, uOpacity;
uniform float uExp,uCon,uHi,uSh,uWh,uBl,uTemp,uTint,uSat,uVib,uFade;
uniform vec3 uSplitS, uSplitH;
uniform float uBlur,uSharp,uVig,uGrain,uRGB,uGlitch,uBgLod,uZebra,uPixel;
uniform vec4 uKey; uniform vec3 uKeyC; uniform float uSpill;
uniform vec4 uWipe; uniform vec4 uFadeTo; uniform float uRaw;
uniform float uCurveOn, uLutAmt, uLutSize, uHslOn, uWheelsOn;
uniform vec3 uHsl[8]; uniform vec3 uLift, uGamma, uGain;
uniform vec4 uMask; uniform vec4 uMaskR; uniform float uMaskSpace;
float h(vec2 p){return fract(sin(dot(p,vec2(12.9898,78.233)))*43758.5453);}
vec4 tap(vec2 uv, float lod){ return textureLod(uTex, uv, lod); }
vec4 samp(vec2 uv){
  float lod = uBgLod;
  if (uPixel>0.0){ vec2 n = vec2(uPixel, uPixel*uTexSize.y/uTexSize.x); uv = (floor(uv*n)+0.5)/n; lod = max(lod, log2(max(1.0, uTexSize.x/uPixel))); }
  if (uBlur>0.0){
    float r = uBlur*0.045; lod = max(lod, log2(1.0+uBlur*60.0));
    vec4 a = tap(uv,lod)*0.2;
    for(int i=0;i<8;i++){ float an=float(i)*0.7854; a += tap(uv+vec2(cos(an),sin(an))*r*vec2(uTexSize.y/uTexSize.x,1.0),lod)*0.1; }
    return a;
  }
  return tap(uv, lod);
}
vec3 cbcr(vec3 c){ float y=dot(c,vec3(.299,.587,.114)); return vec3(y, (c.b-y)*0.565, (c.r-y)*0.713); }
vec3 rgb2hsv(vec3 c){ vec4 K=vec4(0.,-1./3.,2./3.,-1.); vec4 p=mix(vec4(c.bg,K.wz),vec4(c.gb,K.xy),step(c.b,c.g)); vec4 q=mix(vec4(p.xyw,c.r),vec4(c.r,p.yzx),step(p.x,c.r)); float d=q.x-min(q.w,q.y); float e=1e-10; return vec3(abs(q.z+(q.w-q.y)/(6.*d+e)),d/(q.x+e),q.x); }
vec3 hsv2rgb(vec3 c){ vec3 p=abs(fract(c.xxx+vec3(1.,2./3.,1./3.))*6.-3.); return c.z*mix(vec3(1.),clamp(p-1.,0.,1.),c.y); }
float maskA(){
  if (uMask.x<0.5) return 1.0;
  vec2 pos = uMaskSpace>0.5 ? gl_FragCoord.xy/uRes : vQ;
  vec2 p = (pos-uMaskR.xy)/max(uMaskR.zw,vec2(1e-4));
  float d;
  if (uMask.x<1.5){ float r=clamp(uMask.w,0.0,1.0); vec2 q=abs(p)-(1.0-r); d=length(max(q,0.0))+min(max(q.x,q.y),0.0)+r; }
  else d=length(p);
  float f=max(uMask.y,0.002);
  float a=1.0-smoothstep(1.0-f,1.0+f,d);
  return uMask.z>0.5 ? 1.0-a : a;
}
const float HUES[8]=float[8](0.0,0.083,0.166,0.333,0.5,0.666,0.777,0.888);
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
    a *= smoothstep(uKey.y, uKey.y+uKey.z, d);
    float sp = (1.0-smoothstep(uKey.y, uKey.y+uKey.z*3.0+0.15, d))*uSpill;
    c = mix(c, vec3(k1.x), sp);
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
    c = clamp(c,0.0,1.0);
    if (uWheelsOn>0.5){
      c = c*(1.0+uGain*0.5);
      c = c + uLift*0.25*(1.0-c);
      c = pow(max(c,vec3(0.0)), 1.0/max(vec3(0.2),1.0+uGamma*0.6));
      c = clamp(c,0.0,1.0);
    }
    if (uHslOn>0.5){
      vec3 hv = rgb2hsv(c); float hs=0.0, ss=0.0, vs=0.0;
      for(int i=0;i<8;i++){ float dh=abs(hv.x-HUES[i]); dh=min(dh,1.0-dh); float w=max(0.0,1.0-dh/0.09)*smoothstep(0.03,0.2,hv.y);
        hs+=w*uHsl[i].x; ss+=w*uHsl[i].y; vs+=w*uHsl[i].z; }
      hv.x = fract(hv.x + hs*0.08); hv.y = clamp(hv.y*(1.0+ss),0.0,1.0); hv.z = clamp(hv.z*(1.0+vs*0.5),0.0,1.0);
      c = hsv2rgb(hv);
    }
    if (uCurveOn>0.5){
      vec3 q = c*(255.0/256.0)+0.5/256.0;
      c = vec3(texture(uCurve,vec2(q.r,0.5)).r, texture(uCurve,vec2(q.g,0.5)).g, texture(uCurve,vec2(q.b,0.5)).b);
    }
    if (uLutAmt>0.0){
      vec3 q = c*((uLutSize-1.0)/uLutSize)+0.5/uLutSize;
      c = mix(c, texture(uLut,q).rgb, uLutAmt);
    }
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
  a *= uOpacity * maskA();
  o = vec4(c*a, a);
}`;

const ease = (k) => 1 - Math.pow(1 - k, 3);
const back = (k) => { const c1 = 1.70158, c3 = c1 + 1; return 1 + c3 * Math.pow(k - 1, 3) + c1 * Math.pow(k - 1, 2); };
// Entry and exit animation for titles, shapes and stickers.
function entry(animName, local, dur, H) {
  const inK = Math.min(1, local / .4), outK = Math.min(1, Math.max(0, dur - local) / .3);
  let alpha = 1, sc = 1, dy = 0;
  if (animName === 'fade') alpha = Math.min(inK, outK);
  else if (animName === 'pop') { sc = inK < 1 ? back(inK) : 1; alpha = Math.min(1, inK * 2) * outK; }
  else if (animName === 'slide') { dy = (1 - ease(inK)) * H * .06; alpha = inK * outK; }
  else if (animName === 'type' || animName === 'lower') alpha = outK;
  return { alpha, sc, dy, inK, outK };
}

export class Engine {
  constructor(canvas) {
    this.canvas = canvas;
    const gl = canvas.getContext('webgl2', { premultipliedAlpha: true, alpha: false, preserveDrawingBuffer: true, antialias: false });
    if (!gl) throw new Error('This device does not support WebGL 2, which TakeOne needs to render video.');
    this.gl = gl;
    this.prog = this._program(VS, FS);
    this.u = {};
    const n = gl.getProgramParameter(this.prog, gl.ACTIVE_UNIFORMS);
    for (let i = 0; i < n; i++) { const a = gl.getActiveUniform(this.prog, i); this.u[a.name.replace(/\[0\]$/, '')] = gl.getUniformLocation(this.prog, a.name); }
    gl.uniform1i(this.u.uTex, 0); gl.uniform1i(this.u.uCurve, 1); gl.uniform1i(this.u.uLut, 2);
    const buf = gl.createBuffer();
    gl.bindBuffer(gl.ARRAY_BUFFER, buf);
    gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([0, 0, 1, 0, 0, 1, 1, 1]), gl.STATIC_DRAW);
    const loc = gl.getAttribLocation(this.prog, 'aPos');
    gl.enableVertexAttribArray(loc); gl.vertexAttribPointer(loc, 2, gl.FLOAT, false, 0, 0);
    gl.pixelStorei(gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL, true);
    gl.enable(gl.BLEND); gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_ALPHA);
    this.textCanvas = document.createElement('canvas');
    this.tctx = this.textCanvas.getContext('2d');
    this.tex = new Map(); this.els = new Map(); this.media = new Map(); this.shapeCv = new Map();
    this.curveTex = new Map(); this.lutTex = new Map();
    this._defaults();
    this.project = null;
    this.time = 0; this.playing = false; this.zebra = false; this.hold = false;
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
  _defaults() {
    const gl = this.gl;
    // Identity curve on unit 1, identity 2x2x2 LUT on unit 2, and a white pixel for solid fills.
    this.idCurve = this._curveTexture(curveTable(null));
    const lut = new Uint8Array(8 * 3); let i = 0;
    for (let b = 0; b < 2; b++) for (let g = 0; g < 2; g++) for (let r = 0; r < 2; r++) { lut[i++] = r * 255; lut[i++] = g * 255; lut[i++] = b * 255; }
    this.idLut = this._lut3d(lut, 2);
    this.white = { tex: gl.createTexture(), w: 1, h: 1, ok: true };
    gl.activeTexture(gl.TEXTURE0); gl.bindTexture(gl.TEXTURE_2D, this.white.tex);
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, 1, 1, 0, gl.RGBA, gl.UNSIGNED_BYTE, new Uint8Array([255, 255, 255, 255]));
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.NEAREST);
  }
  _curveTexture(data) {
    const gl = this.gl, t = gl.createTexture();
    gl.activeTexture(gl.TEXTURE1); gl.bindTexture(gl.TEXTURE_2D, t);
    gl.pixelStorei(gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL, false);
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, 256, 1, 0, gl.RGBA, gl.UNSIGNED_BYTE, data);
    gl.pixelStorei(gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL, true);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
    gl.activeTexture(gl.TEXTURE0);
    return t;
  }
  _lut3d(data, size) {
    const gl = this.gl, t = gl.createTexture();
    gl.activeTexture(gl.TEXTURE2); gl.bindTexture(gl.TEXTURE_3D, t);
    gl.pixelStorei(gl.UNPACK_ALIGNMENT, 1);
    gl.pixelStorei(gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL, false);
    gl.texImage3D(gl.TEXTURE_3D, 0, gl.RGB8, size, size, size, 0, gl.RGB, gl.UNSIGNED_BYTE, data);
    gl.pixelStorei(gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL, true);
    for (const p of [gl.TEXTURE_WRAP_S, gl.TEXTURE_WRAP_T, gl.TEXTURE_WRAP_R]) gl.texParameteri(gl.TEXTURE_3D, p, gl.CLAMP_TO_EDGE);
    gl.texParameteri(gl.TEXTURE_3D, gl.TEXTURE_MIN_FILTER, gl.LINEAR); gl.texParameteri(gl.TEXTURE_3D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
    gl.activeTexture(gl.TEXTURE0);
    return { tex: t, size };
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
    const m = { rec, url: rec.blob ? URL.createObjectURL(rec.blob) : '', img: null };
    if (rec.kind === 'image') { m.img = new Image(); m.img.onload = () => { this._dirty = true; }; m.img.src = m.url; }
    if (rec.kind === 'lut' && rec.lut) this.lutTex.set(rec.id, this._lut3d(new Uint8Array(rec.lut.data), rec.lut.size));
    this.media.set(rec.id, m);
    return m;
  }
  setProject(p) { this.project = p; this.invalidate(); }
  invalidate() { this._dirty = true; }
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
      e._src = this.ac.createMediaElementSource(e);
      e._gain = this.ac.createGain(); e._gain.connect(this.master);
      e._fx = null; this._setFx(e, 'none');
    } catch (_) { /* element already wired */ }
  }
  _setFx(e, type) {
    if (!e._src || e._fxType === type) return;
    e._src.disconnect();
    if (e._fx) e._fx.output.disconnect();
    e._fx = afxChain(this.ac, type); e._fxType = type;
    e._src.connect(e._fx.input); e._fx.output.connect(e._gain);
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
    if (!this.project || this.hold) return;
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

  // Which clips are on screen or audible at time t.
  active(t) {
    const p = this.project, L = layoutMain(p), main = [];
    for (let i = 0; i < L.length; i++) { const e = L[i]; if (t >= e.start && t < e.end) main.push(e); }
    if (!main.length && L.length && Math.abs(t - L[L.length - 1].end) < 1e-3) main.push(L[L.length - 1]);
    const ov = p.overlay.filter((c) => t >= c.start && t < c.start + clipLen(c));
    const au = p.audio.filter((c) => t >= c.start && t < c.start + clipLen(c));
    const tx = p.text.filter((c) => t >= c.start && t < c.start + c.duration);
    return { L, main, ov, au, tx };
  }

  _wanted(t) {
    const A = this.active(t), want = new Map(), p = this.project;
    const need = (c, local, vol) => want.set(c.id, { c, src: srcAt(c, local), rate: speedAt(c, local), vol });
    for (const e of A.main) if (e.clip.kind === 'video') need(e.clip, t - e.start, e.clip.muted ? 0 : e.clip.volume * this._xfade(e, t, A.main));
    for (const c of A.ov) if (c.kind === 'video') need(c, t - c.start, c.muted ? 0 : c.volume);
    for (const c of A.au) {
      const local = t - c.start, len = clipLen(c);
      let g = c.volume;
      if (c.fadeIn > 0 && local < c.fadeIn) g *= local / c.fadeIn;
      if (c.fadeOut > 0 && len - local < c.fadeOut) g *= Math.max(0, (len - local) / c.fadeOut);
      if (c.duck) g *= duckAt(p, t);
      need(c, local, g);
    }
    return { A, want };
  }
  _sync() {
    const t = this.time, { A, want } = this._wanted(t);
    if (this.playing) {
      for (const e of A.L) if (e.clip.kind === 'video' && e.start > t && e.start - t < 1 && !want.has(e.clip.id)) {
        const el = this._el(e.clip); if (el && Math.abs(el.currentTime - e.clip.in) > 0.1) el.currentTime = e.clip.in;
      }
    }
    for (const [id, el] of this.els) if (!want.has(id) && !el.paused) el.pause();
    for (const { c, src, rate, vol } of want.values()) {
      const el = this._el(c); if (!el) continue;
      const v = this.muteAll ? 0 : Math.max(0, Math.min(2, vol));
      if (el._gain) { el._gain.gain.value = v; this._setFx(el, c.afx || 'none'); } else el.volume = Math.min(1, v);
      if (this.playing) {
        const r = Math.max(.0625, Math.min(16, rate));
        if (Math.abs(el.playbackRate - r) > .01) el.playbackRate = r;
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
  // Frame-exact rendering for export: seek every visible video to its frame, wait, then draw.
  async renderAt(t) {
    this.time = t;
    const { want } = this._wanted(t);
    const waits = [];
    for (const { c, src } of want.values()) {
      if (c.kind !== 'video') continue;
      const el = this._el(c); if (!el) continue;
      if (!el.paused) el.pause();
      waits.push(new Promise((res) => {
        const done = () => { el.removeEventListener('seeked', chk); clearTimeout(to); res(); };
        const chk = () => { if (!el.seeking && el.readyState >= 2) done(); };
        const to = setTimeout(done, 4000);
        el.addEventListener('seeked', chk);
        if (Math.abs(el.currentTime - src) > 1e-3) el.currentTime = src;
        else if (el.readyState >= 2 && !el.seeking) done();
        else el.addEventListener('loadeddata', chk, { once: true });
      }));
    }
    await Promise.all(waits);
    this.render();
  }

  /* ---------- textures ---------- */
  _texture(key, src, w, h, dynamic) {
    const gl = this.gl;
    let t = this.tex.get(key);
    if (!t) {
      t = { tex: gl.createTexture(), w: 0, h: 0, ok: false };
      gl.activeTexture(gl.TEXTURE0); gl.bindTexture(gl.TEXTURE_2D, t.tex);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR_MIPMAP_LINEAR);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
      this.tex.set(key, t);
    }
    gl.activeTexture(gl.TEXTURE0); gl.bindTexture(gl.TEXTURE_2D, t.tex);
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
    if (c.kind === 'shape') return this._shapeTex(c);
    if (c.kind === 'image') {
      const m = this.media.get(c.mediaId);
      if (!m || !m.img || !m.img.complete || !m.img.naturalWidth) return null;
      return this._texture('m' + c.mediaId, m.img, m.img.naturalWidth, m.img.naturalHeight, false);
    }
    const el = this.els.get(c.id) || this._el(c);
    if (!el || el.readyState < 2 || !el.videoWidth) return this.tex.get('c' + c.id) || null;
    return this._texture('c' + c.id, el, el.videoWidth, el.videoHeight, true);
  }
  _shapeTex(c) {
    const key = JSON.stringify(c.shape);
    let e = this.shapeCv.get(c.id);
    if (!e || e.key !== key) {
      const cv = drawShape(c.shape);
      e = { key, cv }; this.shapeCv.set(c.id, e);
      return this._texture('s' + c.id, cv, cv.width, cv.height, true);
    }
    return this._texture('s' + c.id, e.cv, e.cv.width, e.cv.height, false);
  }
  _curve(color) {
    if (!color || !color.curves) return null;
    const key = JSON.stringify(color.curves);
    let t = this.curveTex.get(key);
    if (!t) { if (this.curveTex.size > 40) { for (const v of this.curveTex.values()) this.gl.deleteTexture(v); this.curveTex.clear(); } t = this._curveTexture(curveTable(color.curves)); this.curveTex.set(key, t); }
    return t;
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
    this._drawMain(A, t, null);
    for (const c of A.ov) {
      const local = t - c.start, len = clipLen(c);
      if (c.kind === 'region') { this._region(c, A, t, local); continue; }
      const tex = this._source(c); if (!tex) continue;
      let tr = { opacity: 1, dx: 0, dy: 0, zoom: 1 };
      if (c.kind === 'shape') { const en = entry(c.anim || 'pop', local, len, H); tr = { opacity: en.alpha, dx: 0, dy: -en.dy, zoom: en.sc }; }
      this._drawLayer(c, tex, tr, len ? local / len : 0, local);
    }
    if (A.tx.length) {
      this._drawText(A.tx, t);
      const tt = this._texture('text', this.textCanvas, W, H, true);
      if (tt) this._draw(tt, { cx: 0, cy: 0, hw: W / 2, hh: H / 2, rot: 0, crop: [0, 0, 1, 1], flip: [0, 0], raw: true, opacity: 1 });
    }
    if (this.onFrame) this.onFrame();
  }

  _drawMain(A, t, override) {
    const W = this.canvas.width, H = this.canvas.height, main = A.main, p = this.project;
    for (let i = 0; i < main.length; i++) {
      const e = main[i], c = e.clip, tex = this._source(c); if (!tex) continue;
      const local = t - e.start, len = clipLen(c), prog = len ? local / len : 0;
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
      if (override) Object.assign(tr, override);
      if (p.background === 'blur' && tr.opacity > 0 && !override) this._drawLayer(c, tex, { ...tr, bgFill: true }, prog, local);
      this._drawLayer(c, tex, tr, prog, local);
    }
  }

  // Region effects re-draw the main track inside a soft shape with an effect, or darken around it.
  _region(c, A, t, local) {
    const r = c.region, H = this.canvas.height;
    const x = anim(c, 'x', local), y = anim(c, 'y', local), w = anim(c, 'w', local), hh = anim(c, 'h', local);
    const en = entry('fade', local, c.duration, H);
    const mask = { shape: r.shape === 'rect' ? 1 : 2, feather: r.feather, invert: false, round: .25, rect: [x, 1 - y, w / 2, hh / 2], screen: true };
    const amt = r.amount * en.alpha;
    if (r.effect === 'spotlight') {
      this._draw(this.white, { cx: 0, cy: 0, hw: this.canvas.width / 2, hh: H / 2, rot: 0, crop: [0, 0, 1, 1], flip: [0, 0], raw: true, opacity: amt * .85, fadeTo: [0, 0, 0, 1], mask: { ...mask, invert: true } });
      return;
    }
    const o = { maskOverride: mask, bgFill: false };
    if (r.effect === 'blur') o.fxOverride = { blur: .25 + amt * .75 };
    else if (r.effect === 'pixelate') o.pixel = 60 - amt * 54;
    else if (r.effect === 'bright') o.gradeAdd = { exposure: amt * .4, shadows: amt * .4 };
    else if (r.effect === 'mono') o.gradeAdd = { saturation: -amt };
    this._drawMain(A, t, o);
  }

  _drawLayer(c, tex, tr, prog, local = 0) {
    const W = this.canvas.width, H = this.canvas.height, T = c.transform;
    const crop = T.crop || [0, 0, 0, 0];
    const cw = Math.max(0.05, 1 - crop[0] - crop[2]), ch = Math.max(0.05, 1 - crop[1] - crop[3]);
    const sw = tex.w * cw, sh = tex.h * ch;
    const cover = tr.bgFill || T.fit === 'cover';
    const s = cover ? Math.max(W / sw, H / sh) : Math.min(W / sw, H / sh);
    let scale = tr.bgFill ? 1.02 : anim(c, 'scale', local) * tr.zoom;
    let ox = tr.bgFill ? 0 : anim(c, 'x', local) * W, oy = tr.bgFill ? 0 : anim(c, 'y', local) * H;
    if (c.kenburns && !tr.bgFill) { const k = ease(Math.min(1, Math.max(0, prog))); scale *= 1.04 + k * 0.14; ox += (k - .5) * W * 0.04; oy += (k - .5) * H * 0.03; }
    const hw = sw * s * scale / 2, hh = sh * s * scale / 2;
    const raw = c.kind === 'shape';
    const G = raw ? null : effectiveGrade(c);
    let g = G && G.g, fx = G && G.fx;
    if (tr.bgFill && fx) fx = { ...fx, blur: 0, vignette: 0 };
    else if (fx) fx = { ...fx, blur: Math.min(1, fx.blur + (tr.blur || 0)) };
    if (tr.fxOverride) fx = { ...(fx || {}), ...tr.fxOverride };
    if (tr.gradeAdd && g) { g = { ...g }; for (const [k, v] of Object.entries(tr.gradeAdd)) g[k] = (g[k] || 0) + v; }
    const M = c.mask && c.mask.shape !== 'none' && !tr.bgFill
      ? { shape: c.mask.shape === 'circle' || c.mask.shape === 'ellipse' ? 2 : 1, feather: c.mask.feather, invert: c.mask.invert, round: c.mask.shape === 'round' ? c.mask.round : 0, rect: [c.mask.x, 1 - c.mask.y, c.mask.w / 2, c.mask.h / 2] }
      : null;
    this._draw(tex, {
      cx: ox + tr.dx, cy: -oy + tr.dy, hw, hh, rot: tr.bgFill ? 0 : -anim(c, 'rotate', local) * Math.PI / 180,
      crop: [crop[0], crop[1], 1 - crop[2], 1 - crop[3]], flip: [T.flipH ? 1 : 0, T.flipV ? 1 : 0],
      g, fx, split: G && G.split, color: tr.bgFill ? null : G && G.color, raw,
      opacity: tr.opacity * (tr.bgFill ? 0.85 : 1) * (tr.bgFill ? 1 : anim(c, 'opacity', local)), bgLod: tr.bgFill ? 6 : 0, dim: tr.bgFill,
      key: !tr.bgFill && c.key && c.key.on ? c.key : null, fadeTo: tr.fadeTo, wipe: tr.wipe,
      mask: tr.maskOverride || M, pixel: tr.pixel || 0,
    });
  }

  _draw(t, o) {
    const gl = this.gl, u = this.u;
    gl.activeTexture(gl.TEXTURE0); gl.bindTexture(gl.TEXTURE_2D, t.tex);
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
    gl.uniform1f(u.uBgLod, o.bgLod || 0); gl.uniform1f(u.uPixel, o.pixel || 0);
    if (o.key) { gl.uniform4f(u.uKey, 1, o.key.similarity * 0.5, o.key.smoothness * 0.5 + 0.001, 0); gl.uniform3f(u.uKeyC, ...hex(o.key.color)); gl.uniform1f(u.uSpill, o.key.spill); }
    else gl.uniform4f(u.uKey, 0, 0, 0, 0);
    gl.uniform4f(u.uWipe, ...(o.wipe ? [...o.wipe, 0] : [0, 0, 0, 0]));
    gl.uniform4f(u.uFadeTo, ...(o.fadeTo || [0, 0, 0, 0]));
    // Masks
    const M = o.mask;
    if (M) { gl.uniform4f(u.uMask, M.shape, M.feather || 0, M.invert ? 1 : 0, M.round || 0); gl.uniform4f(u.uMaskR, ...M.rect); gl.uniform1f(u.uMaskSpace, M.screen ? 1 : 0); }
    else gl.uniform4f(u.uMask, 0, 0, 0, 0);
    // Colour: wheels, HSL, curves, LUT
    const col = o.color;
    const W = col && col.wheels;
    gl.uniform1f(u.uWheelsOn, W ? 1 : 0);
    if (W) { gl.uniform3f(u.uLift, ...wheel(W.lift)); gl.uniform3f(u.uGamma, ...wheel(W.gamma)); gl.uniform3f(u.uGain, ...wheel(W.gain)); }
    gl.uniform1f(u.uHslOn, col && col.hsl ? 1 : 0);
    if (col && col.hsl) gl.uniform3fv(u.uHsl, new Float32Array(col.hsl.flat()));
    const ct = this._curve(col);
    gl.activeTexture(gl.TEXTURE1); gl.bindTexture(gl.TEXTURE_2D, ct || this.idCurve); gl.uniform1f(u.uCurveOn, ct ? 1 : 0);
    const lt = col && col.lut && col.lut.id ? this.lutTex.get(col.lut.id) : null;
    gl.activeTexture(gl.TEXTURE2); gl.bindTexture(gl.TEXTURE_3D, (lt || this.idLut).tex);
    gl.uniform1f(u.uLutAmt, lt ? col.lut.amount : 0); gl.uniform1f(u.uLutSize, (lt || this.idLut).size);
    gl.activeTexture(gl.TEXTURE0);
    gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4);
  }

  _drawText(list, t) {
    const ctx = this.tctx, W = this.textCanvas.width, H = this.textCanvas.height;
    ctx.clearRect(0, 0, W, H);
    for (const c of list) {
      const local = t - c.start;
      const en = entry(c.anim, local, c.duration, H);
      let txt = c.text;
      if (c.anim === 'type') txt = c.text.slice(0, Math.ceil(c.text.length * Math.min(1, local / Math.max(.6, c.text.length * .05))));
      const size = Math.round(anim(c, 'size', local) / 100 * H);
      const font = (FONTS.find((f) => f.id === c.font) || FONTS[0]).css.replace('{s}', size);
      ctx.save();
      ctx.globalAlpha = Math.max(0, en.alpha * anim(c, 'opacity', local));
      ctx.translate(anim(c, 'x', local) * W, anim(c, 'y', local) * H + en.dy); ctx.rotate((anim(c, 'rotate', local) || 0) * Math.PI / 180); ctx.scale(en.sc, en.sc);
      ctx.font = font; ctx.textAlign = c.align; ctx.textBaseline = 'middle';
      // Wrap to 92% of the frame width so long titles and captions never run off the edge.
      const ax = anim(c, 'x', local), room = c.align === 'left' ? 1 - ax : c.align === 'right' ? ax : 2 * Math.min(ax, 1 - ax);
      const maxW = Math.max(W * .3, W * room * .94) / Math.max(.2, en.sc), lines = [];
      for (const para of txt.split('\n')) {
        let cur = '';
        for (const w of para.split(' ')) { const t2 = cur ? cur + ' ' + w : w; if (cur && ctx.measureText(t2).width > maxW) { lines.push(cur); cur = w; } else cur = t2; }
        lines.push(cur);
      }
      const lh = size * 1.18;
      const widths = lines.map((l) => ctx.measureText(l).width), mw = Math.max(1, ...widths);
      const y0 = -(lines.length - 1) * lh / 2;
      if (c.bg !== 'none') {
        const pad = size * .35, bx = c.align === 'center' ? -mw / 2 : c.align === 'right' ? -mw : 0;
        let bw = mw + pad * 2;
        if (c.anim === 'lower') bw *= ease(en.inK);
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

const wheel = (w) => wheelRGB(w);
export const hex = (s) => { const n = parseInt((s || '#000000').slice(1, 7), 16); return [(n >> 16 & 255) / 255, (n >> 8 & 255) / 255, (n & 255) / 255]; };
function roundRect(ctx, x, y, w, h, r) {
  r = Math.max(0, Math.min(r, h / 2, w / 2)); ctx.beginPath();
  ctx.moveTo(x + r, y); ctx.arcTo(x + w, y, x + w, y + h, r); ctx.arcTo(x + w, y + h, x, y + h, r);
  ctx.arcTo(x, y + h, x, y, r); ctx.arcTo(x, y, x + w, y, r); ctx.closePath();
}

// Shapes and stickers are drawn once to a canvas and used as a texture.
export function drawShape(s) {
  const W = 512, H = Math.max(16, Math.round(512 * (s.type === 'emoji' ? 1 : s.aspect || 1)));
  const cv = document.createElement('canvas'); cv.width = W; cv.height = H;
  const x = cv.getContext('2d');
  const sw = (s.strokeW || 0) * Math.min(W, H), inset = sw / 2 + 2;
  x.fillStyle = s.fill; x.strokeStyle = s.stroke; x.lineWidth = sw; x.lineJoin = 'round'; x.lineCap = 'round';
  const paint = () => { if (!/^#.{6}00$/.test(s.fill)) x.fill(); if (sw > 0) x.stroke(); };
  if (s.type === 'emoji') { x.font = `${Math.round(H * .82)}px "Noto Color Emoji","Apple Color Emoji","Segoe UI Emoji",sans-serif`; x.textAlign = 'center'; x.textBaseline = 'middle'; x.fillText(s.emoji || '⭐', W / 2, H * .54); return cv; }
  x.beginPath();
  switch (s.type) {
    case 'rect': case 'frame': x.rect(inset, inset, W - inset * 2, H - inset * 2); break;
    case 'round': roundRect(x, inset, inset, W - inset * 2, H - inset * 2, Math.min(W, H) * .2); break;
    case 'circle': x.ellipse(W / 2, H / 2, W / 2 - inset, H / 2 - inset, 0, 0, Math.PI * 2); break;
    case 'line': x.rect(0, 0, W, H); x.fillStyle = s.stroke; x.fill(); return cv;
    case 'arrow': { const m = H / 2, hd = Math.min(W * .35, H * .9); x.moveTo(inset, m - H * .14); x.lineTo(W - hd, m - H * .14); x.lineTo(W - hd, inset); x.lineTo(W - inset, m); x.lineTo(W - hd, H - inset); x.lineTo(W - hd, m + H * .14); x.lineTo(inset, m + H * .14); x.closePath(); break; }
    case 'star': for (let i = 0; i < 10; i++) { const r = (i % 2 ? .4 : 1) * (Math.min(W, H) / 2 - inset), a = -Math.PI / 2 + i * Math.PI / 5; x[i ? 'lineTo' : 'moveTo'](W / 2 + Math.cos(a) * r, H / 2 + Math.sin(a) * r); } x.closePath(); break;
    case 'bubble': { const bh = H * .78; roundRect(x, inset, inset, W - inset * 2, bh - inset, Math.min(W, bh) * .2); x.moveTo(W * .22, bh - 1); x.lineTo(W * .16, H - inset); x.lineTo(W * .38, bh - 1); break; }
  }
  paint();
  return cv;
}
