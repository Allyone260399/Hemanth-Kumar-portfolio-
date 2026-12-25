// State, saving, the map view, walking, spawning and the main loop.
{
const T = THREE, {PI, sin, cos, abs, max, min, hypot, floor, round, random, atan2, sqrt} = Math, W = N.world, $ = N.$ = i => document.getElementById(i);
const clamp = N.clamp = (v, a, b) => max(a, min(b, v)), mix = N.mix = (a, b, t) => a + (b - a) * t;
N.calm = matchMedia('(prefers-reduced-motion:reduce)').matches;
N.esc = s => String(s).replace(/[&<>"']/g, c => '&#' + c.charCodeAt(0) + ';');
const REACH = N.REACH = 45;

/* ---------- saved game ---------- */
const KEY = 'nibblings.v2', today = () => { const d = new Date; return d.getFullYear() * 1e4 + (d.getMonth() + 1) * 100 + d.getDate(); };
const S = N.S = {v: 2, x: null, z: null, xp: 0, dust: 500, coins: 20, items: {orb: 30, bright: 0, grand: 0, bun: 5, tonic: 3, incense: 1}, mon: [], candy: {}, dex: {}, buddy: null, eggs: [], far: 0, caught: 0, spun: 0, wins: 0, stops: {}, towers: {}, raids: {}, day: {}, sound: true, next: 1, tip: 0, starter: null};
N.ITEMS = {orb: 'Glow orb', bright: 'Bright orb', grand: 'Grand orb', bun: 'Honey bun', tonic: 'Herbal tonic', incense: 'Sweet smoke'};
const load = d => { if (d && d.v === 2 && Array.isArray(d.mon)) { const items = {...S.items, ...d.items}; Object.assign(S, d); S.items = items; return true; } };
const older = d => { // bring friends over from the first version of the game
  if (!d || !Array.isArray(d.buns)) return; S.xp = (d.xp || 0) * 10; S.items.orb = 20 + (d.buns[0] || 0); S.items.bun = 3 + (d.buns[1] || 0); S.far = d.far || 0;
  for (const k of N.KIN) { const o = (d.kin || {})[k.id]; if (!o || !o.n) { if ((d.seen || {})[k.id]) S.dex[k.id + 0] = 1; continue; } S.candy[k.id] = (o.crumbs || 0) + o.n; for (let i = 0; i < min(o.n, 5); i++) { const m = N.own(N.make(k.id, i ? 0 : o.grown ? 1 : 0, 3 + floor(random() * 8))); if (!i && d.buddy === k.id) S.buddy = m.id; } }
};
N.save = () => { if (!W.real) { S.x = P.x; S.z = P.z; } try { localStorage.setItem(KEY, JSON.stringify(S)); } catch {} };
N.make = (k, f = 0, lv = 1, floorIv = 0) => ({k, f, lv, iv: [0, 0, 0].map(() => floorIv + floor(random() * (16 - floorIv)))});
N.own = m => { const o = {id: S.next++, k: m.k, f: m.f, lv: m.lv, iv: m.iv, hp: 1, fav: 0, t: Date.now()}; S.mon.push(o); S.dex[m.k + m.f] = 2; return o; };
N.title = m => m.name || N.kin(m.k).names[m.f];
N.day = () => S.day.d === today() ? S.day : (S.day = {d: today(), n: {}, done: {}});
const need = N.need = l => 500 * l * (l - 1); N.level = () => min(40, floor((1 + sqrt(1 + 4 * S.xp / 500)) / 2));
N.count = (k, n = 1) => { const d = N.day(); d.n[k] = (d.n[k] || 0) + n; };
N.gain = n => { const a = N.level(); S.xp += n; const b = N.level(); N.hud(); if (b > a) { const r = {orb: 10 + b, bun: 3, tonic: 2}; if (b >= 5) r.bright = 5; if (b >= 10) r.grand = 3; for (const k in r) S.items[k] += r[k]; N.later(() => N.ui.levelUp(b, r)); } N.save(); };
let waiting = []; N.later = f => { waiting.push(f); }; // shown once nothing else is on screen

/* ---------- sound ---------- */
let ac; N.sound = (name) => { if (!S.sound) return; try { ac = ac || new (window.AudioContext || window.webkitAudioContext)(); if (ac.state === 'suspended') ac.resume(); const list = {tap: [[660, .05]], throw: [[300, .1, 'sine', 700]], hit: [[880, .08], [1320, .1]], shake: [[220, .09, 'triangle']], win: [[523, .12], [659, .12], [784, .12], [1047, .28]], out: [[400, .12, 'triangle', 220]], spin: [[500, .12, 'sine', 900], [900, .1]], pop: [[980, .06, 'sine', 1400]], strike: [[180, .08, 'square', 90]], big: [[120, .3, 'sawtooth', 500]], level: [[392, .1], [523, .1], [659, .1], [784, .1], [1047, .35]]}[name] || []; let t = ac.currentTime; for (const [f, d, type = 'triangle', to] of list) { const o = ac.createOscillator(), g = ac.createGain(); o.type = type; o.frequency.setValueAtTime(f, t); if (to) o.frequency.exponentialRampToValueAtTime(to, t + d); g.gain.setValueAtTime(.09, t); g.gain.exponentialRampToValueAtTime(.001, t + d); o.connect(g).connect(ac.destination); o.start(t); o.stop(t + d); t += d * .85; } } catch {} };
let toastT; N.toast = t => { const o = $('toast'); if (o.showPopover) { o.popover = 'manual'; if (o.matches(':popover-open')) o.hidePopover(); o.showPopover(); } o.textContent = t; $('toast').classList.add('on'); clearTimeout(toastT); toastT = setTimeout(() => $('toast').classList.remove('on'), 2800); };

/* ---------- renderer, light and sky ---------- */
const R = N.R = new T.WebGLRenderer({canvas: $('view'), antialias: true, alpha: true, powerPreference: 'high-performance'}); let ratio = min(devicePixelRatio || 1, 2);
const scene = new T.Scene(), cam = new T.PerspectiveCamera(48, 1, 1, 1400); N.cams = [cam];
const size = () => { R.setPixelRatio(ratio); R.setSize(innerWidth, innerHeight, false); for (const c of N.cams) { c.aspect = innerWidth / innerHeight; c.updateProjectionMatrix(); } }; addEventListener('resize', size);
const SKY = [ // hour, zenith, horizon, sky light, ground light, amount, sun colour, sun amount
  [0, '#0d1a47', '#40609f', '#93abff', '#4d6a94', .52, '#b9ccff', .2], [5, '#1a2a5e', '#6f7fb4', '#b0bbff', '#5f7492', .54, '#ffd0b0', .2], [6.5, '#5b86cf', '#ffd2ad', '#ffeedd', '#b3bfa8', .7, '#ffc58a', .28], [8.5, '#3f9fec', '#cdeefa', '#ffffff', '#c3d9c4', .77, '#fff1d6', .27], [16, '#3f9fec', '#cdeefa', '#ffffff', '#c3d9c4', .77, '#fff1d6', .27], [18, '#5a74c6', '#ffc39c', '#ffe6d8', '#b3b5a4', .68, '#ffad70', .3], [19.5, '#1f2f6b', '#7d74b0', '#b9bdff', '#5c6f90', .56, '#d9b8ff', .22], [24, '#0d1a47', '#40609f', '#93abff', '#4d6a94', .52, '#b9ccff', .2]];
const tone = N.tone = () => { const d = new Date, h = N.hour ?? d.getHours() + d.getMinutes() / 60, i = max(1, SKY.findIndex(s => s[0] > h)), a = SKY[i - 1], b = SKY[i], t = (h - a[0]) / (b[0] - a[0]), c = n => new T.Color(a[n]).lerp(new T.Color(b[n]), t); return {top: c(1), low: c(2), sky: c(3), land: c(4), amt: mix(a[5], b[5], t), sun: c(6), sunAmt: mix(a[7], b[7], t), night: h < 6 || h > 19}; };
N.dress = (sc, far) => { // give a scene its sky dome and lights
  const g = new T.SphereGeometry(far, 20, 14), m = new T.ShaderMaterial({side: T.BackSide, depthWrite: false, fog: false, uniforms: {a: {value: new T.Color}, b: {value: new T.Color}}, vertexShader: 'varying float h;void main(){h=normalize(position).y;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}', fragmentShader: 'varying float h;uniform vec3 a,b;void main(){gl_FragColor=vec4(mix(b,a,smoothstep(.0,.55,h)),1.);}'}), dome = new T.Mesh(g, m), hemi = new T.HemisphereLight(), sun = new T.DirectionalLight(); dome.renderOrder = -9; sun.position.set(-60, 90, 50); sc.add(dome, hemi, sun); sc.userData = {dome, hemi, sun};
  sc.userData.set = () => { const t = tone(); m.uniforms.a.value = t.top; m.uniforms.b.value = t.low; if (sc.fog) sc.fog.color = t.low; hemi.color = t.sky; hemi.groundColor = t.land; hemi.intensity = t.amt; sun.color = t.sun; sun.intensity = t.sunAmt; return t; }; sc.userData.set();
};
scene.fog = new T.Fog('#d6f2fb', 150, 400); N.dress(scene, 900);
const land = new T.Mesh(new T.CircleGeometry(620, 40), new T.MeshLambertMaterial({color: W.INK.ground})); land.rotation.x = -PI / 2; scene.add(land, W.group);
const SHADE = new T.MeshBasicMaterial({color: '#1c3a34', transparent: true, opacity: .24, depthWrite: false}), BLOB = new T.CircleGeometry(1, 20); const blob = N.blob = r => { const m = new T.Mesh(BLOB, SHADE); m.rotation.x = -PI / 2; m.scale.setScalar(r); m.position.y = .32; m.renderOrder = 1; return m; };

/* ---------- pictures of the creatures for menus, taken from the 3D models ---------- */
const eyeAt = new T.Vector3(); const thumbs = {}; N.shoot = (obj, h, wide = 1, n = 320) => { const sc = new T.Scene(), rt = new T.WebGLRenderTarget(n, n), c = new T.PerspectiveCamera(24, 1, .1, 50), px = new Uint8Array(n * n * 4); sc.add(new T.HemisphereLight('#ffffff', '#a8c4bd', .74)); const d = new T.DirectionalLight('#fff3dc', .5); d.position.set(-3, 6, 5); sc.add(d, obj); const s = max(h, wide) * 1.16; c.position.set(s * .9, h * .5 + s * .55, s * 2.35); c.lookAt(0, h * .5, 0); R.setRenderTarget(rt); R.setClearColor(0, 0); R.clear(); R.render(sc, c); R.readRenderTargetPixels(rt, 0, 0, n, n, px); R.setRenderTarget(null); rt.dispose(); const a = document.createElement('canvas'), b = document.createElement('canvas'); a.width = a.height = n; b.width = b.height = n / 2; const x = a.getContext('2d'), im = x.createImageData(n, n); for (let y = 0; y < n; y++) im.data.set(px.subarray((n - 1 - y) * n * 4, (n - y) * n * 4), y * n * 4); x.putImageData(im, 0, 0); const q = b.getContext('2d'); q.imageSmoothingQuality = 'high'; q.drawImage(a, 0, 0, n / 2, n / 2); return b.toDataURL(); };
N.pic = (k, f = 0, big) => thumbs[k + f + (big || '')] || (thumbs[k + f + (big || '')] = (() => { const m = N.model(k, f), u = m.userData; if (u.parts.puff) u.parts.puff.visible = false; m.rotation.y = -.12; return N.shoot(m, u.h - u.fly, max(1.1, u.wide * .92), big ? 1024 : 320); })());
N.orbPic = id => thumbs[id] || (thumbs[id] = (() => { const o = N.orb(id); o.rotation.set(.2, .35, 0); const g = new T.Group(); o.position.y = 1; g.add(o); return N.shoot(g, 2, 2); })());

/* ---------- on the map ---------- */
const P = N.P = {x: 0, z: 0, yaw: .5, zoom: .4, face: PI + .5, go: null, goal: null, speed: 0}; N.wild = []; let nid = 1;
const me = N.walker(); me.scale.setScalar(5.4); const meB = blob(2.6); const flatRing = (a, b, c, o) => { const m = new T.Mesh(new T.RingGeometry(a, b, 72), new T.MeshBasicMaterial({color: c, transparent: true, opacity: o, depthWrite: false, side: T.DoubleSide})); m.rotation.x = -PI / 2; m.position.y = .4; m.renderOrder = 2; return m; };
const reach = flatRing(.985, 1, '#ffffff', .75), pulse = flatRing(.9, 1, '#ffffff', .5), pin = flatRing(.7, 1, '#ff7a45', .9); reach.scale.setScalar(REACH); const fill = new T.Mesh(new T.CircleGeometry(1, 48), new T.MeshBasicMaterial({color: '#ffffff', transparent: true, opacity: .1, depthWrite: false})); fill.rotation.x = -PI / 2; fill.position.y = .36; fill.scale.setScalar(REACH); scene.add(me, meB, reach, fill, pulse, pin);
let pal = null, palKey = '', palPos = {x: 0, z: 0}; const palB = blob(1.8); scene.add(palB);
const objs = new Map(); // stop and tower models by id

N.WEATHER = [['Sunny', 'ember', 'sun'], ['Mild', 'leaf', 'part'], ['Rain', 'water', 'rain'], ['Windy', 'wind', 'wind'], ['Overcast', 'stone', 'cloud']]; N.weather = () => { const t = floor(Date.now() / 7200000); return N.WEATHER[floor(N.hash(t, 11) * 5)]; };
const rainG = new T.BufferGeometry(), rainP = new Float32Array(900 * 3); for (let i = 0; i < 900; i++) { rainP[i * 3] = (random() - .5) * 160; rainP[i * 3 + 1] = random() * 70; rainP[i * 3 + 2] = (random() - .5) * 160; } rainG.setAttribute('position', new T.BufferAttribute(rainP, 3)); const rain = new T.Points(rainG, new T.PointsMaterial({color: '#cfeaff', size: .7, transparent: true, opacity: .7, depthWrite: false})); rain.frustumCulled = false; scene.add(rain);

const roll = home => { const wt = N.weather()[1], l = N.KIN.map(k => ({k, w: k.w * (k.home === home ? 1 : .12) * (k.type === wt ? 1.7 : 1) * (k.rare ? 1 + N.level() * .05 : 1)})); let r = random() * l.reduce((s, e) => s + e.w, 0); return l.find(e => (r -= e.w) < 0)?.k || l[0].k; };
N.wildLevel = () => clamp(floor(1 + random() * (N.level() * 1.6 + 3)), 1, 32);
const spawn = N.spawn = (lo = 30, hi = 120, kid, at) => {
  const a = random() * 2 * PI, r = lo + random() * (hi - lo), x = at ? at[0] : P.x + sin(a) * r, z = at ? at[1] : P.z + cos(a) * r; if (N.wild.some(w => hypot(w.x - x, w.z - z) < 15)) return; for (const s of [...W.stops.values(), ...W.towers.values()]) if (hypot(s.x - x, s.z - z) < 11) return; const q = {x, z}; W.push(q);
  const k = kid ? N.kin(kid) : roll(W.kind(q.x, q.z)), f = !kid && random() < .06 && N.level() > 3 ? 1 : 0, boost = k.type === N.weather()[1], w = {...N.make(k.id, f, min(35, N.wildLevel() + (boost ? 4 : 0) + f * 5)), id: nid++, x: q.x, z: q.z, boost, born: N.now, till: N.now + 90 + random() * 120, src: 'wild'};
  w.obj = new T.Group(); w.m = N.model(k.id, f); w.m.scale.setScalar(5.2); w.m.rotation.y = random() * 6; const b = blob(2.4); w.obj.add(w.m, b); if (k.rare) { const g = flatRing(.75, 1, '#ffe28a', .8); g.scale.setScalar(5); w.obj.add(g); } w.obj.position.set(w.x, 0, w.z); scene.add(w.obj); N.wild.push(w); return w;
};
N.gone = w => { const i = N.wild.indexOf(w); if (i >= 0) N.wild.splice(i, 1); if (w.obj) scene.remove(w.obj); };
const dist = N.dist = o => hypot(o.x - P.x, o.z - P.z), cooling = N.cooling = s => max(0, (S.stops[s.id] || 0) - Date.now());

/* ---------- towers: who holds them, and raids ---------- */
const RIVAL = [['Coral crew', '#ef5b4c'], ['Indigo crew', '#5a62d8']];
N.tower_ = null; N.towerInfo = t => {
  const id = N.strHash(t.id), slot = floor(Date.now() / 1800000), raid = N.hash(id, slot) < .38 && S.raids[t.id] !== slot, mine = S.towers[t.id], r = RIVAL[N.hash(id, 3) < .5 ? 0 : 1], lvl = N.level();
  if (raid) { const l = N.KIN.filter(k => k.rare || N.hash(id, slot, 4) < .6), k = l[floor(N.hash(id, slot, 2) * l.length)]; return {raid: true, slot, left: (slot + 1) * 1800000 - Date.now(), boss: {k: k.id, f: k.rare ? (N.hash(id, slot, 6) < .3 ? 1 : 0) : N.last(k), lv: clamp(8 + lvl, 10, 30), iv: [12, 12, 12]}, c: '#ffb52e', who: 'Raid'}; }
  if (mine) { const m = S.mon.find(m => m.id === mine.mon); if (m) return {mine, c: '#12a594', who: 'Yours', team: [m]}; }
  const d = N.day().d; return {c: r[1], who: r[0], team: [0, 1].map(i => { const k = N.KIN[floor(N.hash(id, d, i + 5) * N.KIN.length)]; return {k: k.id, f: lvl > 6 && N.hash(id, d, i + 9) < .5 ? (lvl > 15 ? N.last(k) : 1) : 0, lv: clamp(floor(lvl * 1.3 + N.hash(id, d, i) * 4 + i * 2), 2, 34), iv: [8, 8, 8]}; })};
};
N.towerPay = t => min(50, floor((Date.now() - t.t) / 600000)); N.towerBack = () => { for (const id in S.towers) { const t = S.towers[id]; if (Date.now() - t.t > 288e5 || !S.mon.some(m => m.id === t.mon)) { const c = N.towerPay(t), m = S.mon.find(m => m.id === t.mon); delete S.towers[id]; S.coins += c; if (m) N.later(() => N.toast(`${N.title(m)} came home from its tower with ${c} coins.`)); } } };

const sync = t => { // keep stop and tower models matched to what is nearby
  const want = new Map(); for (const s of W.stops.values()) if (dist(s) < 300) want.set(s.id, s); for (const s of W.towers.values()) if (dist(s) < 340) want.set(s.id, s);
  for (const [id, o] of objs) { const tw = W.towers.get(id), info = tw && N.towerInfo(tw), key = info && info.c + (info.raid ? 'r' : info.team[0].k + info.team[0].f + (info.team[0].id || '')); if (!want.has(id) || tw && o.key !== key) { scene.remove(o.g); objs.delete(id); } }
  for (const [id, s] of want) if (!objs.has(id)) { const g = new T.Group(), o = {g, s}; if (W.towers.has(id)) { const i = N.towerInfo(s); o.key = i.c + (i.raid ? 'r' : i.team[0].k + i.team[0].f + (i.team[0].id || '')); o.t = N.tower(i.c); g.add(o.t); const m = i.raid ? i.boss : i.team[0]; o.m = N.model(m.k, m.f); o.m.scale.setScalar(i.raid ? 11 : 6.5); o.m.position.y = 16.6; g.add(o.m); const b = blob(9); g.add(b); } else { o.p = N.stop(); g.add(o.p); g.add(blob(2.4)); } g.position.set(s.x, 0, s.z); scene.add(g); objs.set(id, o); }
};

/* ---------- acting on things ---------- */
N.use = o => { // walk over first when it is too far away
  if (dist(o) > REACH) { P.goal = o; P.go = {x: o.x, z: o.z}; if (P.gps) { P.goal = P.go = null; N.toast(`${round(dist(o))} m away. Walk closer.`); } return; }
  P.goal = P.go = null; if (o.m && o.k) return N.meet(o); W.towers.has(o.id) ? N.ui.tower(o) : N.ui.stop(o);
};
const v3 = new T.Vector3(), project = (x, y, z) => { v3.set(x, y, z).project(cam); return {x: (v3.x + 1) / 2 * innerWidth, y: (1 - v3.y) / 2 * innerHeight, z: v3.z}; };
const hit = (x, y) => { let best = null, bd = 1e9; const test = (o, h, r) => { const a = project(o.x, h, o.z); if (a.z > 1) return; const px = max(24, abs(project(o.x, h + r, o.z).y - a.y) * 1.15), d = hypot(a.x - x, a.y - y); if (d < px && a.z * 1e4 + d * .02 < bd) { bd = a.z * 1e4 + d * .02; best = o; } }; N.wild.forEach(w => test(w, 4, 5)); for (const s of W.stops.values()) if (dist(s) < 300) test(s, 8, 5); for (const s of W.towers.values()) if (dist(s) < 340) test(s, 13, 12); return best; };
const ray = new T.Raycaster(), ground = new T.Plane(new T.Vector3(0, 1, 0), 0);
const touch = new Map(); let moved = 0, pinch = 0; const cv = $('view');
cv.addEventListener('pointerdown', e => { if (N.mode !== 'map') return; touch.set(e.pointerId, [e.clientX, e.clientY]); if (touch.size === 1) moved = 0; pinch = 0; try { cv.setPointerCapture(e.pointerId); } catch {} });
cv.addEventListener('pointermove', e => { const q = touch.get(e.pointerId); if (!q || N.mode !== 'map') return; const dx = e.clientX - q[0], dy = e.clientY - q[1]; touch.set(e.pointerId, [e.clientX, e.clientY]); if (touch.size === 2) { const [a, b] = [...touch.values()], d = hypot(a[0] - b[0], a[1] - b[1]); if (pinch) P.zoom = clamp(P.zoom - (d - pinch) / 420, 0, 1); pinch = d; moved = 99; return; } moved += hypot(dx, dy); if (moved > 9) { const top = q[1] < innerHeight * .5 ? -1 : 1; P.yaw -= (dx * top) * -.006; P.zoom = clamp(P.zoom + dy * .0016, 0, 1); } });
const up = e => { const had = touch.delete(e.pointerId); if (!had || e.type === 'pointercancel' || N.mode !== 'map' || moved > 9 || touch.size) return; const o = hit(e.clientX, e.clientY); if (o) { N.sound('tap'); return N.use(o); } if (P.gps) return; ray.setFromCamera({x: e.clientX / innerWidth * 2 - 1, y: 1 - e.clientY / innerHeight * 2}, cam); const g = ray.ray.intersectPlane(ground, new T.Vector3()); if (g && hypot(g.x - P.x, g.z - P.z) < 320) { P.go = {x: g.x, z: g.z}; P.goal = null; } };
cv.addEventListener('pointerup', up); cv.addEventListener('pointercancel', up); cv.addEventListener('wheel', e => { if (N.mode === 'map') P.zoom = clamp(P.zoom + e.deltaY * .0008, 0, 1); }, {passive: true});
const keys = {}; addEventListener('keydown', e => { if (N.mode !== 'map' || document.querySelector('dialog[open]') || /INPUT|SELECT/.test(e.target.tagName)) return; const k = e.key.length === 1 ? e.key.toLowerCase() : e.key; keys[k] = 1; if (k.startsWith('Arrow')) e.preventDefault(); if (k === 'e') { const o = N.around()[0]; if (o && dist(o) < REACH) N.use(o); } if (k === 'q') P.yaw -= .3; });
addEventListener('keyup', e => { delete keys[e.key.length === 1 ? e.key.toLowerCase() : e.key]; }); addEventListener('blur', () => { for (const k in keys) delete keys[k]; });
N.around = () => [...N.wild, ...[...W.stops.values()].filter(s => !cooling(s)), ...W.towers.values()].filter(o => dist(o) < 260).sort((a, b) => dist(a) - dist(b));

/* ---------- walking ---------- */
const walked = m => { // metres
  S.far += m; N.count('walk', m); const b = S.mon.find(m => m.id === S.buddy); if (b) { b.km = (b.km || 0) + m; if (b.km >= 1000) { b.km -= 1000; S.candy[b.k] = (S.candy[b.k] || 0) + 1; N.toast(`${N.title(b)} found a candy.`); } }
  const e = S.eggs[0]; if (e) { e.w += m; if (e.w >= e.km * 1000) { S.eggs.shift(); N.later(() => N.ui.hatch(e)); } }
};
const step = dt => {
  let ix = (keys.d || keys.ArrowRight ? 1 : 0) - (keys.a || keys.ArrowLeft ? 1 : 0), iz = (keys.s || keys.ArrowDown ? 1 : 0) - (keys.w || keys.ArrowUp ? 1 : 0), ox = P.x, oz = P.z, v = 27 * dt, face = null;
  if (P.gps) { if (P.gps.to) { const k = min(1, dt * 1.6), dx = (P.gps.to.x - P.x) * k, dz = (P.gps.to.z - P.z) * k; P.x += dx; P.z += dz; if (hypot(dx, dz) > .012) face = atan2(dx, dz); } }
  else if (ix || iz) { P.go = P.goal = null; const n = hypot(ix, iz), c = cos(P.yaw), s = sin(P.yaw), dx = (ix * c + iz * s) / n, dz = (-ix * s + iz * c) / n; P.x += dx * v; P.z += dz * v; W.push(P); face = atan2(dx, dz); }
  else if (P.go) { const dx = P.go.x - P.x, dz = P.go.z - P.z, d = hypot(dx, dz); if (P.goal && dist(P.goal) < REACH * .55) { const g = P.goal; N.use(g); } else if (d < 1.2) P.go = null; else { P.x += dx / d * min(v, d); P.z += dz / d * min(v, d); const bx = P.x, bz = P.z; W.push(P); if (hypot(P.x - bx, P.z - bz) > .01) { const a = atan2(dx, dz) + PI / 2; P.x += sin(a) * v * .5; P.z += cos(a) * v * .5; } face = atan2(dx, dz); if (hypot(P.x - ox, P.z - oz) < v * .08 && (P.stuck = (P.stuck || 0) + dt) > 1) { P.go = P.goal = null; P.stuck = 0; } } }
  const m = hypot(P.x - ox, P.z - oz); P.speed = mix(P.speed, m / max(dt, .001), .2); if (m > 0 && !(P.gps && m / dt > 14)) walked(m); if (face !== null) { let d = face - P.face; d = atan2(sin(d), cos(d)); P.face += d * min(1, dt * 9); }
};

/* ---------- GPS ---------- */
N.gpsOff = t => { if (!P.gps) return; navigator.geolocation.clearWatch(P.gps.id); P.gps = null; if (W.real) { W.leave(); P.x = S.x ?? W.start.x; P.z = S.z ?? W.start.z; clear(); W.update(P.x, P.z, true); } $('osm').hidden = true; if (t) N.toast(t); N.hud(); };
const clear = () => { [...N.wild].forEach(N.gone); for (const o of objs.values()) scene.remove(o.g); objs.clear(); };
N.gpsOn = streets => {
  N.save(); P.go = P.goal = null; const g = P.gps = {to: null, streets}; N.toast('Finding you. Look up while you walk.'); N.hud();
  g.id = navigator.geolocation.watchPosition(({coords: q}) => { if (P.gps !== g || q.accuracy > 80 && g.to) return; g.la = q.latitude; g.lo = q.longitude; if (!g.o) { W.anchor = g.o = {la: g.la, lo: g.lo}; g.x = P.x; g.z = P.z; } const [x, z] = W.xz(g.la, g.lo); g.to = W.real ? {x, z} : {x: g.x + x, z: g.z + z}; if (streets) fetchStreets(g, x, z); }, e => { if (P.gps !== g) return; if (e.code === 1) N.gpsOff('Location is not allowed. Tap the map to walk instead.'); else if (!g.to) N.toast('Still looking for a GPS signal.'); }, {enableHighAccuracy: true, maximumAge: 2000});
};
const fetchStreets = async (g, x, z) => {
  if (g.busy || W.real && hypot(W.real.x - x, W.real.z - z) < 260 || g.next > Date.now()) return; g.busy = true; g.next = Date.now() + 20000;
  try { const c = new AbortController(), t = setTimeout(() => c.abort(), 25000), r = await fetch('https://overpass-api.de/api/interpreter', {method: 'POST', body: 'data=' + encodeURIComponent(W.query(g.la.toFixed(4), g.lo.toFixed(4), 520)), headers: {'Content-Type': 'application/x-www-form-urlencoded'}, signal: c.signal}); clearTimeout(t); if (!r.ok) throw 0; const d = await r.json(); if (P.gps !== g) return; const first = !W.real; if (!W.build(d.elements || [], {x, z})) throw 0; if (first) { P.x = x; P.z = z; g.to = {x, z}; clear(); for (let i = 0; i < 40 && N.wild.length < 8; i++) spawn(20, 120); N.toast('These are your real streets.'); } $('osm').hidden = false; }
  catch { if (P.gps === g && !W.real && !g.told) { g.told = 1; N.toast('The street map did not load. You can still walk in the town.'); } } finally { g.busy = false; }
};

/* ---------- main loop ---------- */
N.mode = 'map'; N.now = 0; let last = 0, tick = 0, slow = 0, frames = 0; N.scenes = {};
const mapFrame = (t, dt) => {
  step(dt); W.update(P.x, P.z);
  if (t - tick > .5) { tick = t; for (const w of [...N.wild]) if (w.till < t || dist(w) > 230) N.gone(w); const cap = S.smoke > Date.now() ? 15 : 10; for (let i = 0; i < 3 && N.wild.length < cap; i++) if (random() < .5) spawn(P.speed > 5 ? 60 : 25, 130); sync(t); N.hud(); if (random() < .1) N.save(); if (random() < .05) N.towerBack(); scene.userData.set(); }
  const d = mix(42, 165, P.zoom), pitch = mix(.36, 1.02, P.zoom), tall = innerHeight > innerWidth ? 1 : .8; cam.position.set(P.x + sin(P.yaw) * cos(pitch) * d * tall, 5 + sin(pitch) * d * tall, P.z + cos(P.yaw) * cos(pitch) * d * tall); cam.lookAt(P.x, 7, P.z);
  cam.updateMatrixWorld(); cam.matrixWorldInverse.copy(cam.matrixWorld).invert(); eyeAt.set(P.x, 5, P.z).applyMatrix4(cam.matrixWorldInverse); const far = -eyeAt.z; eyeAt.applyMatrix4(cam.projectionMatrix); const c = R.domElement; W.eye.value.set((eyeAt.x + 1) / 2 * c.width, (eyeAt.y + 1) / 2 * c.height, far, 9 / far * cam.projectionMatrix.elements[5] * c.height / 2); scene.userData.dome.position.set(P.x, -30, P.z); land.position.set(P.x, 0, P.z); $('needle').style.transform = `rotate(${P.yaw}rad)`;
  me.position.set(P.x, .3, P.z); me.rotation.y = P.face; N.stride(me, t, P.speed > .6); meB.position.set(P.x, .3, P.z); reach.position.set(P.x, .4, P.z); fill.position.set(P.x, .36, P.z); const pt = (t * .45) % 1; pulse.visible = !N.calm; pulse.position.set(P.x, .42, P.z); pulse.scale.setScalar(4 + pt * (REACH - 4)); pulse.material.opacity = .5 * (1 - pt);
  pin.visible = !!P.go; if (P.go) { pin.position.set(P.go.x, .45, P.go.z); pin.scale.setScalar(3 + sin(t * 6) * .4); }
  const b = S.mon.find(m => m.id === S.buddy), key = b ? b.k + b.f : ''; if (key !== palKey) { if (pal) scene.remove(pal); palKey = key; pal = b ? N.model(b.k, b.f) : null; if (pal) { pal.scale.setScalar(3.9); scene.add(pal); palPos = {x: P.x + 8, z: P.z + 5}; } } palB.visible = !!pal;
  if (pal) { const dx = P.x - palPos.x, dz = P.z - palPos.z, q = hypot(dx, dz); if (q > 200) palPos = {x: P.x + 8, z: P.z + 5}; else if (q > 10) { const k = (q - 10) / q * min(1, dt * 6); palPos.x += dx * k; palPos.z += dz * k; } pal.position.set(palPos.x, .3, palPos.z); if (q > 4) pal.rotation.y = atan2(dx, dz); N.animate(pal, t, {hop: q > 11}); palB.position.set(palPos.x, .3, palPos.z); }
  for (const w of N.wild) { const a = min(1, (t - w.born) * 2.5), z = min(1, (w.till - t) * 2); w.m.scale.setScalar(5.2 * max(.01, min(a, z))); w.m.position.y = .3; N.animate(w.m, t, {hop: (t + w.id * 3) % 7 < .9}); }
  for (const o of objs.values()) { if (o.p) { const u = o.p.userData, used = cooling(o.s) > 0, near = dist(o.s) < REACH, on = used ? u.b : u.a; u.a.visible = !used; u.b.visible = used; on.userData.parts.gem.visible = !near; on.userData.parts.disc.visible = near; on.rotation.y = near ? sin(t * 1.4) * .5 + P.yaw : t * 1.1; on.position.y = 10.4 + (N.calm ? 0 : sin(t * 1.7 + o.s.x) * .4); on.scale.setScalar(near ? 1.25 : 1); } else { N.animate(o.m, t); o.m.rotation.y = P.yaw + sin(t * .5) * .4; if (o.t.userData.parts.ring) o.t.userData.parts.ring.rotation.y = t; } }
  const wet = N.weather()[0] === 'Rain'; rain.visible = wet && !N.calm; if (rain.visible) { rain.position.set(P.x, 0, P.z); for (let i = 1; i < rainP.length; i += 3) { rainP[i] -= 62 * dt; if (rainP[i] < 0) rainP[i] = 70; } rainG.attributes.position.needsUpdate = true; }
  R.render(scene, cam);
};
const loop = ms => {
  requestAnimationFrame(loop); const t = N.now = ms / 1000, raw = t - last, dt = min(.05, raw); last = t; const open = document.querySelector('dialog[open]');
  if (waiting.length && N.mode === 'map' && !open) waiting.shift()();
  if (N.mode === 'map') { if (!open || !open.classList.contains('full')) mapFrame(t, open ? 0 : dt); } else N.scenes[N.mode]?.(t, dt);
  if (raw < .2) { slow += raw; if (++frames === 90) { if (slow / 90 > .03 && ratio > 1) { ratio = max(1, ratio - .35); size(); } frames = slow = 0; } }
};
const start = d => {
  let old = false; if (!load(d)) try { old = load(JSON.parse(localStorage.getItem(KEY))); if (!old) older(JSON.parse(localStorage.getItem('nibblings.v1'))); } catch {}
  size(); P.x = S.x ?? W.start.x; P.z = S.z ?? W.start.z; W.update(P.x, P.z, true); N.day(); N.towerBack(); N.now = performance.now() / 1000;
  if (!S.caught && !S.mon.length) { spawn(0, 0, 'puddlop', [P.x - 14, P.z - 24]); spawn(0, 0, 'kettlit', [P.x + 17, P.z - 16]); spawn(0, 0, 'mossum', [P.x - 24, P.z + 4]); } for (let i = 0; i < 40 && N.wild.length < 10; i++) spawn(35, 130);
  sync(0); N.ui.boot(); $('boot').remove(); N.hud(); requestAnimationFrame(loop);
};
addEventListener('pagehide', N.save); document.addEventListener('visibilitychange', () => document.hidden && N.save());
N.start = () => { const hot = window.claude?.hot; hot?.snapshot?.(() => { N.save(); return S; }); hot?.ready ? hot.ready(start) : start(hot?.data); };
}
