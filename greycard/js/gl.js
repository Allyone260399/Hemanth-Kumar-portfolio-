/* WebGL 2 colour engine: takes the cropped photo as a canvas and returns a graded one. */
import { LOOKS, curveTable, clamp } from './doc.js';

const VS = `#version 300 es
out vec2 uv; uniform float uFlip;
void main(){ vec2 p=vec2((gl_VertexID<<1)&2,gl_VertexID&2); uv=p; if(uFlip>.5) uv.y=1.-uv.y; gl_Position=vec4(p*2.-1.,0.,1.); }`;

const HEAD = `#version 300 es
precision highp float; in vec2 uv; out vec4 o; uniform sampler2D uTex; uniform vec2 uSize;
float luma(vec3 c){ return dot(c,vec3(.2126,.7152,.0722)); }
vec3 toLin(vec3 c){ return pow(max(c,0.),vec3(2.2)); }
vec3 toGam(vec3 c){ return pow(max(c,0.),vec3(1./2.2)); }
vec3 light(vec3 c,float ev,float temp,float tint){
  c=toLin(c)*exp2(ev)*exp(vec3(temp*.35+tint*.15,-tint*.15,-temp*.35+tint*.15));
  float m=max(c.r,max(c.g,c.b)); if(ev>0.&&m>.8){ float r=.8+.2*(1.-exp((.8-m)/.2)); c*=mix(1.,r/m,smoothstep(0.,.25,ev)); } // roll bright areas off instead of clipping
  return toGam(c); }
vec3 contrast(vec3 c,float k){ float l=clamp(luma(c),0.,1.); float s=k>0.?mix(l,smoothstep(0.,1.,l),k):mix(l,.5+(l-.5)*.45,-k); return c+(s-l)*(.6+.4*step(k,0.))+(k>0.?(c-l)*k*.18:vec3(0.)); }
vec3 bokeh(vec2 p,float r){ // sunflower of 48 samples, from a softer mip level so large radii stay smooth
  if(r<.6) return texture(uTex,p).rgb; vec3 a=vec3(0.); float w=0.; float lod=max(0.,log2(r/3.2));
  for(int i=0;i<48;i++){ float f=(float(i)+.5)/48.; float t=float(i)*2.39996; vec3 s=textureLod(uTex,p+vec2(cos(t),sin(t))*sqrt(f)*r/uSize,lod).rgb; float k=1.+2.*pow(luma(s),6.); a+=s*k; w+=k; }
  return a/w; }
`;

const FS = {
  copy: HEAD + `void main(){ o=texture(uTex,uv); }`,
  gauss: HEAD + `uniform vec2 uDir; void main(){ vec3 a=vec3(0.); float w=0.; for(int i=-8;i<=8;i++){ float g=exp(-float(i*i)/32.); a+=texture(uTex,uv+uDir*float(i)).rgb*g; w+=g; } o=vec4(a/w,1.); }`,
  grade: HEAD + `
uniform sampler2D uSoft,uMid,uCurve; uniform float tex,haze,gBal; uniform vec3 gSh,gMid,gHi; uniform bool gOn; uniform float ev,con,hil,sha,whi,bla,temp,tint,sat,vib,fade,cla; uniform vec3 uHsl[8]; uniform bool uHslOn,uCurveOn;
uniform float lAmt,lCon,lSat,lWarm,lFade; uniform vec3 lSh,lHi,lMono; uniform bool lOn,lIsMono;
vec3 rgb2hsv(vec3 c){ vec4 K=vec4(0.,-1./3.,2./3.,-1.),p=mix(vec4(c.bg,K.wz),vec4(c.gb,K.xy),step(c.b,c.g)),q=mix(vec4(p.xyw,c.r),vec4(c.r,p.yzx),step(p.x,c.r)); float d=q.x-min(q.w,q.y); return vec3(abs(q.z+(q.w-q.y)/(6.*d+1e-6)),d/(q.x+1e-6),q.x); }
vec3 hsv2rgb(vec3 c){ vec3 p=abs(fract(c.xxx+vec3(1.,2./3.,1./3.))*6.-3.); return c.z*mix(vec3(1.),clamp(p-1.,0.,1.),c.y); }
vec3 satur(vec3 c,float k){ return max(vec3(0.),mix(vec3(luma(c)),c,1.+k)); }
void main(){
  vec3 src=texture(uTex,uv).rgb, c=light(src,ev,temp,tint);
  vec3 so=light(texture(uSoft,uv).rgb,ev,temp,tint);
  // Dehaze: haze lifts the darkest channel, so take that lift away (or add it)
  if(haze>0.){ float t=1.-haze*.8*clamp(min(so.r,min(so.g,so.b)),0.,.85); c=max((c-.92*(1.-t))/t,0.); so=max((so-.92*(1.-t))/t,0.); }
  else if(haze<0.){ float t=1.+haze*.6; c=mix(vec3(.88),c,t); so=mix(vec3(.88),so,t); }
  float sl=luma(so), l=luma(c);
  if(tex!=0.) c+=clamp(luma(src)-luma(texture(uMid,uv).rgb),-.15,.15)*tex*1.5;
  // Clarity: difference from the soft copy, kept to the midtones so edges do not glow
  c+=(l-sl)*cla*(1.-pow(abs(2.*l-1.),3.));
  float g=mix(l,sl,.6);
  float d=hil*.38*smoothstep(.35,1.,g)*(hil>0.?1.-g*.7:1.)+sha*.38*(1.-smoothstep(0.,.6,g))*(sha>0.?.25+min(g*3.,.75):g*1.6+.1);
  d+=whi*.24*pow(clamp(l,0.,1.),3.)+bla*.2*pow(1.-clamp(l,0.,1.),4.);
  if(d!=0.) c=mix(c+d,c*((max(0.,l+d)+.02)/(l+.02)),.65);
  c=contrast(clamp(c,0.,1.),con);
  c=clamp(c,0.,1.);
  if(uCurveOn) c=vec3(texture(uCurve,vec2(c.r*.99609+.00195,.5)).r,texture(uCurve,vec2(c.g*.99609+.00195,.5)).g,texture(uCurve,vec2(c.b*.99609+.00195,.5)).b);
  if(uHslOn){ vec3 h=rgb2hsv(c); float cen[9]=float[9](0.,.083,.158,.333,.5,.625,.764,.875,1.); vec3 a=vec3(0.);
    for(int i=0;i<8;i++) if(h.x>=cen[i]&&h.x<=cen[i+1]){ float t=smoothstep(0.,1.,(h.x-cen[i])/(cen[i+1]-cen[i])); a=mix(uHsl[i],uHsl[(i+1)%8],t); }
    float w=smoothstep(.04,.25,h.y); float bl=luma(c); vec3 n=hsv2rgb(vec3(fract(h.x+a.x*.09*w),clamp(h.y*(1.+a.y*w),0.,1.),h.z)); n+=bl-luma(n); c=clamp(n*(1.+a.z*.5*w),0.,1.); }
  float mx=max(c.r,max(c.g,c.b)),mn=min(c.r,min(c.g,c.b));
  float skin=smoothstep(0.,.1,c.r-c.g)*smoothstep(0.,.1,c.g-c.b);
  c=satur(c,vib*(1.-(mx-mn))*(1.-.5*skin*step(0.,vib))); c=satur(c,sat);
  if(gOn){ float y=pow(clamp(luma(c),0.,1.),exp2(-gBal)); c=clamp(c+gSh*(1.-y)*(1.-y)+gMid*4.*y*(1.-y)*.7+gHi*y*y,0.,1.); }
  if(lOn){ vec3 q=c; if(lWarm!=0.) q=light(q,0.,lWarm,0.); if(lIsMono) q=vec3(dot(q,lMono)); q=contrast(clamp(q,0.,1.),lCon); q=satur(q,lSat);
    float y=clamp(luma(q),0.,1.); q+=lSh*(1.-y)*(1.-y)*1.4+lHi*y*1.2; q=mix(q,q*(1.-lFade*1.1)+lFade,1.); c=mix(c,q,lAmt); }
  c=c*(1.-fade*.32)+fade*.2;
  o=vec4(clamp(c,0.,1.),1.); }`,
  local: HEAD + `
uniform sampler2D uMask; uniform float ev,con,temp,sat,blur,pix;
void main(){ float m=texture(uMask,uv).a; vec3 b=texture(uTex,uv).rgb; if(m<.002){ o=vec4(b,1.); return; }
  float L=max(uSize.x,uSize.y); vec3 c=b;
  if(pix>0.){ float s=L*mix(.008,.05,pix); vec2 q=(floor(uv*uSize/s)+.5)*s/uSize; c=textureLod(uTex,q,max(0.,log2(s)-1.)).rgb; m=smoothstep(.15,.4,m); }
  else if(blur>0.) c=bokeh(uv,blur*L*.022);
  c=light(c,ev,temp,0.); c=contrast(clamp(c,0.,1.),con); c=max(vec3(0.),mix(vec3(luma(c)),c,1.+sat));
  o=vec4(clamp(mix(b,c,m),0.,1.),1.); }`,
  lens: HEAD + `
uniform int uKind; uniform vec2 uC; uniform float uR,uFeather,uAngle,uAmt;
void main(){ float L=max(uSize.x,uSize.y); vec2 p=(uv-uC)*uSize/L; float d=uKind==1?length(p):abs(dot(p,vec2(-sin(uAngle),cos(uAngle))));
  float m=smoothstep(uR,uR+.02+uFeather*.5,d); o=vec4(bokeh(uv,m*uAmt*L*.024),1.); }`,
  finish: HEAD + `
uniform float sharp,vig,grain,noise;
float hash(vec2 p){ vec3 q=fract(vec3(p.xyx)*.1031); q+=dot(q,q.yzx+33.33); return fract((q.x+q.y)*q.z); }
float vn(vec2 p){ vec2 i=floor(p),f=fract(p); f=f*f*(3.-2.*f); return mix(mix(hash(i),hash(i+vec2(1,0)),f.x),mix(hash(i+vec2(0,1)),hash(i+vec2(1,1)),f.x),f.y); }
void main(){ float L=max(uSize.x,uSize.y); vec2 px=max(1.,L/2200.)/uSize; vec3 c=texture(uTex,uv).rgb;
  if(noise>0.){ vec3 a=c; float w=1.; float l=luma(c); for(int y=-2;y<=2;y++) for(int x=-2;x<=2;x++){ if(x==0&&y==0) continue; vec3 s=texture(uTex,uv+vec2(x,y)*px*1.3).rgb; float k=exp(-float(x*x+y*y)/6.)*exp(-pow((luma(s)-l)/(.03+.07*noise),2.)); a+=s*k; w+=k; } c=mix(c,a/w,min(1.,noise*1.4)); }
  if(sharp>0.){ vec3 s=texture(uTex,uv+vec2(px.x,0)).rgb+texture(uTex,uv-vec2(px.x,0)).rgb+texture(uTex,uv+vec2(0,px.y)).rgb+texture(uTex,uv-vec2(0,px.y)).rgb; float d=luma(texture(uTex,uv).rgb-s*.25); c+=clamp(d,-.12,.12)*sharp*2.6; }
  if(vig!=0.){ vec2 q=(uv-.5)*uSize/length(uSize)*2.; float v=smoothstep(.25,1.15,length(q)); c=vig<0.?c*(1.+vig*v*.95):mix(c,vec3(1.),v*vig*.8); }
  if(grain>0.){ vec2 g=uv*uSize/L*1500.; float n=(vn(g)+vn(g*1.9+17.))-1.; float l=luma(c); c+=n*grain*.22*(1.-.6*abs(2.*l-1.)); }
  c+=(hash(gl_FragCoord.xy)-.5)/255.; o=vec4(clamp(c,0.,1.),1.); }`,
};

/* Colour wheels to amounts of red, green and blue, without changing brightness. */
function tints(g) {
  const v = ([h, s, l], k) => { const f = (o) => { const t = (o + h / 60) % 6; return clamp(Math.min(t, 4 - t, 1), 0, 1); }, c = [f(5), f(3), f(1)].map((x) => 1 - x), y = c[0] * .2126 + c[1] * .7152 + c[2] * .0722; return c.map((x) => (x - y) * s / 100 * k + l / 100 * .22); };
  return { gSh: v(g.sh, .34), gMid: v(g.mid, .3), gHi: v(g.hi, .34), gBal: g.bal / 100, gOn: [g.sh, g.mid, g.hi].some((x) => x[1] || x[2]) };
}

export class GL {
  constructor() {
    this.canvas = document.createElement('canvas');
    const gl = this.gl = this.canvas.getContext('webgl2', { alpha: false, antialias: false, depth: false, stencil: false, powerPreference: 'high-performance' });
    if (!gl) throw new Error('WebGL 2 is not available');
    this.lost = false;
    this.canvas.addEventListener('webglcontextlost', (e) => { e.preventDefault(); this.lost = true; });
    this.canvas.addEventListener('webglcontextrestored', () => { this.lost = false; this.init(); this.onrestore && this.onrestore(); });
    this.init();
  }
  init() {
    const gl = this.gl;
    this.max = Math.min(gl.getParameter(gl.MAX_TEXTURE_SIZE), gl.getParameter(gl.MAX_RENDERBUFFER_SIZE), 8192);
    gl.bindVertexArray(gl.createVertexArray());
    gl.pixelStorei(gl.UNPACK_ALIGNMENT, 1);
    this.prog = {};
    for (const [n, fs] of Object.entries(FS)) {
      const p = gl.createProgram();
      for (const [t, s] of [[gl.VERTEX_SHADER, VS], [gl.FRAGMENT_SHADER, fs]]) {
        const sh = gl.createShader(t); gl.shaderSource(sh, s); gl.compileShader(sh);
        if (!gl.getShaderParameter(sh, gl.COMPILE_STATUS) && !gl.isContextLost()) throw new Error(`${n}: ${gl.getShaderInfoLog(sh)}`);
        gl.attachShader(p, sh);
      }
      gl.linkProgram(p);
      if (!gl.getProgramParameter(p, gl.LINK_STATUS) && !gl.isContextLost()) throw new Error(`${n}: ${gl.getProgramInfoLog(p)}`);
      this.prog[n] = { p, u: {} };
    }
    this.base = this.tex(); this.mask = this.tex(); this.curve = this.tex(); this.rt = {}; this.baseKey = null;
  }
  tex() {
    const gl = this.gl, t = gl.createTexture(); gl.bindTexture(gl.TEXTURE_2D, t);
    for (const k of [gl.TEXTURE_WRAP_S, gl.TEXTURE_WRAP_T]) gl.texParameteri(gl.TEXTURE_2D, k, gl.CLAMP_TO_EDGE);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
    return t;
  }
  target(name, w, h) {
    const gl = this.gl; let r = this.rt[name];
    if (r && r.w === w && r.h === h) return r;
    if (r) { gl.deleteTexture(r.t); gl.deleteFramebuffer(r.f); }
    r = { t: this.tex(), f: gl.createFramebuffer(), w, h };
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA8, w, h, 0, gl.RGBA, gl.UNSIGNED_BYTE, null);
    gl.bindFramebuffer(gl.FRAMEBUFFER, r.f); gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, r.t, 0);
    return (this.rt[name] = r);
  }
  /* Free the large buffers after a full-size export. */
  trim() { const gl = this.gl; for (const r of Object.values(this.rt)) { gl.deleteTexture(r.t); gl.deleteFramebuffer(r.f); } this.rt = {}; this.baseKey = null; }
  upload(t, src) { const gl = this.gl; gl.bindTexture(gl.TEXTURE_2D, t); gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, src); }
  pass(name, inTex, dst, w, h, uni = {}, tex = {}) {
    const gl = this.gl, P = this.prog[name], U = (n) => (n in P.u ? P.u[n] : (P.u[n] = gl.getUniformLocation(P.p, n)));
    gl.useProgram(P.p); gl.bindFramebuffer(gl.FRAMEBUFFER, dst ? dst.f : null); gl.viewport(0, 0, w, h);
    let i = 0;
    for (const [n, t] of Object.entries({ uTex: inTex, ...tex })) { gl.activeTexture(gl.TEXTURE0 + i); gl.bindTexture(gl.TEXTURE_2D, t); gl.uniform1i(U(n), i++); }
    gl.activeTexture(gl.TEXTURE0);
    gl.uniform2f(U('uSize'), w, h); gl.uniform1f(U('uFlip'), dst ? 0 : 1);
    for (const [n, v] of Object.entries(uni)) {
      if (n === 'uHsl[0]') gl.uniform3fv(U(n), v);
      else if (typeof v === 'boolean' || n === 'uKind') gl.uniform1i(U(n), +v);
      else if (typeof v === 'number') gl.uniform1f(U(n), v);
      else if (v.length === 2) gl.uniform2fv(U(n), v); else gl.uniform3fv(U(n), v);
    }
    gl.drawArrays(gl.TRIANGLES, 0, 3);
  }
  mips(t, on) { const gl = this.gl; gl.bindTexture(gl.TEXTURE_2D, t); if (on) gl.generateMipmap(gl.TEXTURE_2D); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, on ? gl.LINEAR_MIPMAP_LINEAR : gl.LINEAR); }

  /* base: canvas with the cropped photo. key: changes when its content does. masks: canvases, one per local edit. */
  render(base, key, doc, masks, blurC) {
    const gl = this.gl, w = base.width, h = base.height, n = (k) => (doc.adj[k] || 0) / 100;
    if (this.canvas.width !== w || this.canvas.height !== h) { this.canvas.width = w; this.canvas.height = h; }
    if (this.baseKey !== key) {
      this.upload(this.base, base); this.mips(this.base, true); this.baseKey = key;
      const s = 256 / Math.max(w, h), sw = Math.max(1, Math.round(w * s)), sh = Math.max(1, Math.round(h * s));
      const a = this.target('softA', sw, sh), b = this.target('soft', sw, sh);
      this.pass('gauss', this.base, a, sw, sh, { uDir: [1 / sw, 0] }); this.pass('gauss', a.t, b, sw, sh, { uDir: [0, 1 / sh] });
      const S = Math.min(1, 900 / Math.max(w, h)), mw = Math.max(1, Math.round(w * S)), mh = Math.max(1, Math.round(h * S));
      const c = this.target('midA', mw, mh), d = this.target('mid', mw, mh);
      this.pass('gauss', this.base, c, mw, mh, { uDir: [.6 / mw, 0] }); this.pass('gauss', c.t, d, mw, mh, { uDir: [0, .6 / mh] });
      this.mips(this.base, false);
    }
    const flat = (p) => p.length === 2 && p[0][0] === 0 && p[0][1] === 0 && p[1][0] === 1 && p[1][1] === 1;
    const cv = doc.curves, curveOn = !['m', 'r', 'g', 'b'].every((k) => flat(cv[k]));
    if (curveOn) {
      const m = curveTable(cv.m), ch = ['r', 'g', 'b'].map((k) => curveTable(cv[k])), d = new Uint8Array(1024);
      for (let i = 0; i < 256; i++) { for (let c = 0; c < 3; c++) d[i * 4 + c] = Math.round(m[Math.round(ch[c][i] * 255)] * 255); d[i * 4 + 3] = 255; }
      gl.bindTexture(gl.TEXTURE_2D, this.curve); gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA8, 256, 1, 0, gl.RGBA, gl.UNSIGNED_BYTE, d);
    }
    const L = LOOKS.find((x) => x.id === doc.look.id) || LOOKS[0], Z = [0, 0, 0];
    let cur = this.target('a', w, h), alt = this.target('b', w, h);
    this.pass('grade', this.base, cur, w, h, {
      ev: n('exposure') * 2, con: n('contrast'), hil: n('highlights'), sha: n('shadows'), whi: n('whites'), bla: n('blacks'),
      temp: n('temp'), tint: n('tint'), sat: n('saturation'), vib: n('vibrance') * 1.1, fade: n('fade'), cla: n('clarity') * 1.3, tex: n('texture'), haze: n('dehaze'),
      ...tints(doc.grade),
      uCurveOn: curveOn, uHslOn: doc.hsl.some((x) => x.some(Boolean)), 'uHsl[0]': new Float32Array(doc.hsl.flat().map((v) => v / 100)),
      lOn: L.id !== 'none', lAmt: doc.look.amt / 100, lCon: L.con || 0, lSat: L.sat || 0, lWarm: L.warm || 0, lFade: L.fade || 0, lSh: L.sh || Z, lHi: L.hi || Z, lIsMono: !!L.mono, lMono: L.mono || Z,
    }, { uSoft: this.rt.soft.t, uMid: this.rt.mid.t, uCurve: this.curve });
    const swap = () => { [cur, alt] = [alt, cur]; };
    doc.locals.forEach((lo, i) => {
      const v = lo.v, on = Object.values(v).some(Boolean);
      if (!on || !masks[i]) return;
      this.upload(this.mask, masks[i]); const deep = v.blur || v.pixelate;
      if (deep) this.mips(cur.t, true);
      this.pass('local', cur.t, alt, w, h, { ev: (v.exposure || 0) / 50, con: (v.contrast || 0) / 100, temp: (v.temp || 0) / 100, sat: (v.saturation || 0) / 100, blur: (v.blur || 0) / 100, pix: (v.pixelate || 0) / 100 }, { uMask: this.mask });
      if (deep) this.mips(cur.t, false);
      swap();
    });
    const b = doc.blur;
    if (b.type !== 'none' && b.amount) {
      this.mips(cur.t, true);
      this.pass('lens', cur.t, alt, w, h, { uKind: b.type === 'radial' ? 1 : 2, uC: blurC, uR: b.size / 200, uFeather: b.feather / 100, uAngle: b.angle * Math.PI / 180, uAmt: b.amount / 100 });
      this.mips(cur.t, false); swap();
    }
    this.pass('finish', cur.t, null, w, h, { sharp: n('sharpen'), vig: n('vignette'), grain: n('grain'), noise: n('denoise') });
    return this.canvas;
  }
}
