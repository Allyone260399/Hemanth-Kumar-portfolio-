// Meeting a creature: swipe to throw an orb, land it in the ring, wait out the shakes.
{
const T = THREE, {PI, sin, cos, abs, max, min, hypot, floor, random, pow} = Math, {$, S, clamp, mix} = N;
const scene = new T.Scene(), cam = new T.PerspectiveCamera(44, 1, .1, 300); N.cams.push(cam); scene.fog = new T.Fog('#d6f2fb', 40, 150); N.dress(scene, 200);

/* ---------- the clearing, dressed for the place ---------- */
const sets = {}; N.clearing = home => sets[home] || (sets[home] = (() => {
  const l = [], g = new T.CircleGeometry(1, 40), up = -PI / 2, put = (g, c, p, s, r) => l.push({g, c, m: N.mtx(p, s, r)}), h = i => N.hash(i, home.length, 3), base = {street: '#efe0c4', park: '#8fd382', water: '#8fd382'}[home];
  put(g, base, [0, -.02, 0], [120, 120, 1], [up, 0, 0]); put(g, {street: '#f8eedb', park: '#a5df95', water: '#a5df95'}[home], [0, 0, -3.5], [7, 6, 1], [up, 0, 0]);
  if (home === 'water') { put(g, '#f3e2b0', [0, .0, -19], [40, 12.6, 1], [up, 0, 0]); put(g, '#4db3ea', [0, .02, -20], [40, 12, 1], [up, 0, 0]); put(g, '#379fdb', [0, .04, -21], [34, 9, 1], [up, 0, 0]); }
  for (let i = 0; i < 9; i++) put(new T.SphereGeometry(1, 20, 12), i & 1 ? '#7fc783' : '#93d592', [(i - 4) * 16 + h(i) * 6, -3, -58 - h(i + 20) * 12], [14 + h(i + 40) * 6, 7 + h(i + 60) * 7, 9]);
  const trees = [0, 1, 2].map(N.treeKit); for (let i = 0; i < 26; i++) { const a = -1.5 + i / 25 * 3, d = 13 + h(i + 80) * 18; if (home === 'water' && abs(a) < .8) continue; if (home === 'street' && i % 3) continue; put(trees[i % 5 === 0 ? 2 : i % 2], null, [sin(a) * d, 0, -cos(a) * d - 2], [.75, .75, .75], [0, i, 0]); }
  if (home === 'street') for (let i = 0; i < 11; i++) { const w = 5 + h(i) * 2, H = 5 + h(i + 9) * 8, c = ['#fff3e0', '#ffe0c8', '#e3f1f4', '#fdeab0'][i % 4], x = (i - 5) * 6.6, z = -22 - abs(i - 5) * -1.3; put(new T.BoxGeometry(w, H, 5), c, [x, H / 2, z]); put(new T.CylinderGeometry(.01, w * .74, 2.6, 4, 1), ['#e07a56', '#c9553f', '#4f86c6'][i % 3], [x, H + 1.3, z], [1, 1, .8], [0, PI / 4, 0]); for (let r = 0; r < floor(H / 2.4); r++) for (const s of [-1, 1]) put(new T.PlaneGeometry(.9, 1.2), '#7fb0c8', [x + s * w * .24, 1.5 + r * 2.4, z + 2.52]); }
  else for (let i = 0; i < 60; i++) { const a = h(i) * 6.28, d = 2.6 + h(i + 200) * 9; if (cos(a) * d > 2.4) continue; put(new T.ConeGeometry(.05, .34, 4), i % 3 ? '#5fb562' : '#79c96f', [sin(a) * d, .15, cos(a) * d - 3.5]); if (i % 6 === 0) put(new T.SphereGeometry(.08, 7, 6), ['#fff', '#ff9ab8', '#ffd86b'][i % 3], [sin(a) * d + .1, .3, cos(a) * d - 3.5]); }
  return new T.Mesh(N.merge(l), N.MAT.body); })());

/* ---------- moving pieces ---------- */
const ringMat = c => new T.MeshBasicMaterial({color: c, transparent: true, opacity: .95, depthTest: false, side: T.DoubleSide}), outer = new T.Mesh(new T.RingGeometry(.965, 1, 64), ringMat('#ffffff')), inner = new T.Mesh(new T.RingGeometry(.94, 1, 64), ringMat('#4ade80')); outer.renderOrder = inner.renderOrder = 5;
const orbs = {}, orb = new T.Group(), shade = N.blob(.5), orbShade = N.blob(.2); shade.position.y = orbShade.position.y = .05; scene.add(outer, inner, orb, shade, orbShade);
const sparks = []; for (let i = 0; i < 46; i++) { const m = new T.Mesh(new T.OctahedronGeometry(.07), new T.MeshBasicMaterial({color: ['#ffd86b', '#ffffff', '#7fe3ff', '#ff9ab8'][i % 4], transparent: true})); m.visible = false; scene.add(m); sparks.push({m, v: new T.Vector3(), life: 0}); }
const burst = N.burst = (p, n = 20, sp = 2.4, sc = scene) => { for (const s of sparks) { if (s.life > 0 || n-- <= 0) continue; if (s.m.parent !== sc) sc.add(s.m); s.m.position.copy(p); s.v.set(random() - .5, random() * .9, random() - .5).normalize().multiplyScalar(sp * (.5 + random())); s.life = .7 + random() * .4; s.m.visible = true; } };
const sparkle = N.sparkle = dt => { for (const s of sparks) if (s.life > 0) { s.life -= dt; s.v.y -= 3.2 * dt; s.m.position.addScaledVector(s.v, dt); s.m.rotation.x += dt * 8; s.m.scale.setScalar(max(.01, s.life)); if (s.life <= 0) s.m.visible = false; } };

let E = null, stream = null; const HOLD = new T.Vector3(), tmp = new T.Vector3(), RAD = .17;
const at = (x, y, d) => { tmp.set(x / innerWidth * 2 - 1, 1 - y / innerHeight * 2, .5).unproject(cam).sub(cam.position).normalize(); return tmp.multiplyScalar(d / -tmp.z).add(cam.position).clone(); };
const say = (t, c = '') => { const e = $('call'); e.textContent = t; e.className = c; void e.offsetWidth; if (t) e.classList.add('on'); };
const arm = () => { E.phase = 'hold'; E.spin = 0; if (!stock(E.type)) E.type = ['orb', 'bright', 'grand'].find(stock) || 'orb'; for (const k in orbs) orbs[k].visible = k === E.type; if (!orbs[E.type]) { orbs[E.type] = N.orb(E.type); orb.add(orbs[E.type]); } orb.visible = stock(E.type) > 0; orb.scale.setScalar(RAD); orb.position.copy(HOLD); orb.rotation.set(.2, .35, 0); if (!orb.visible) say('Out of orbs. Spin a stop to get more.'); bar(); };
const stock = k => E?.free != null ? (k === 'grand' ? E.free : 0) : S.items[k];
const bar = () => { $('orbN').textContent = stock(E.type) + ' left'; $('mBun').querySelector('b').textContent = S.items.bun; $('mBun').disabled = !S.items.bun || E.bun; $('mOrb').querySelector('img').src = N.orbPic(E.type); $('mOrb').hidden = E.free != null; };

N.meet = (w, opt = {}) => {
  const k = N.kin(w.k), f = w.f, home = opt.home || k.home; E = {w, k, f, m: N.model(k.id, f), phase: 'in', t0: N.now, type: 'orb', free: opt.free ?? null, bun: false, hop: N.now + 3 + random() * 3, act: null, cp: N.cp(w), src: w.src}; if (E.free != null) E.type = 'grand'; else E.type = ['orb', 'bright', 'grand'].find(i => S.items[i]) || 'orb';
  if (!S.dex[w.k + f]) S.dex[w.k + f] = 1; for (const h in sets) scene.remove(sets[h]); E.set = N.clearing(home); scene.add(E.set); E.size = (k.rare ? 1.75 : 1.55) * (f > 1 ? .82 : 1); E.m.scale.setScalar(E.size); E.h = E.m.userData.h * E.size; E.z = -(2.6 + (k.rare ? 1.3 : 0) + f * .6 + random() * .8); E.m.position.set(0, 0, E.z); scene.add(E.m); shade.scale.setScalar(E.size * .45); shade.position.z = E.z;
  E.mid = E.h * .52; E.r = min(1, E.h * .5); scene.userData.set(); N.mode = 'meet'; document.body.dataset.mode = 'meet'; $('meet').hidden = false; $('mName').textContent = k.names[f]; $('mCp').textContent = 'CP ' + E.cp; $('mType').textContent = N.TYPES[k.type].name + (S.dex[w.k + f] === 2 ? ', in your book' : ', new'); $('mAr').hidden = !navigator.mediaDevices?.getUserMedia || N.noCam; say(''); lens(); arm(); E.phase = 'in'; $('mRun').focus({preventScroll: true}); if (!S.tip) say('Swipe up to throw', 'hint'); N.save();
};
const lens = () => { const wide = innerWidth > innerHeight; cam.position.set(0, 1.5, wide ? 3.6 : 4.4); cam.lookAt(0, wide ? 1 : 1.15, -2.4); cam.updateMatrixWorld(); HOLD.copy(at(innerWidth / 2, innerHeight * .84, 2.7)); E.home = cam.position.clone(); };
addEventListener('resize', () => E && (lens(), E.phase === 'hold' && orb.position.copy(HOLD)));
const leave = took => { if (!E) return; const w = E.w; scene.remove(E.m); if (took || E.phase === 'gone') w.obj && N.gone(w); E = null; $('meet').hidden = true; N.mode = 'map'; document.body.dataset.mode = 'map'; ar(false); N.save(); N.hud(); };
$('mRun').onclick = () => { if (['hold', 'drag', 'in'].includes(E?.phase)) leave(); };

/* ---------- aiming ---------- */
const box = $('meet'); let path = [];
box.addEventListener('pointerdown', e => { if (!E || E.phase !== 'hold' || !orb.visible || e.target.closest('button,#orbPick')) return; $('orbPick').hidden = true; if (e.clientY < innerHeight * .55) return; E.phase = 'drag'; E.spin = 0; path = [[e.clientX, e.clientY, e.timeStamp]]; try { box.setPointerCapture(e.pointerId); } catch {} });
box.addEventListener('pointermove', e => { if (E?.phase !== 'drag') return; const n = path.length, a = path[n - 2], b = path[n - 1], c = [e.clientX, e.clientY, e.timeStamp]; if (hypot(c[0] - b[0], c[1] - b[1]) < 3) return; if (a) { const u = Math.atan2(b[1] - a[1], b[0] - a[0]), v = Math.atan2(c[1] - b[1], c[0] - b[0]), d = Math.atan2(sin(v - u), cos(v - u)); if (abs(d) < 1.6) E.spin = clamp(E.spin * .97 + d, -9, 9); } path.push(c); if (path.length > 40) path.shift(); orb.position.copy(at(c[0], min(c[1], innerHeight * .95), 2.7)); });
const release = e => { // speed comes from the last moments of the swipe, by the touch's own clock so a slow frame cannot spoil it
  if (E?.phase !== 'drag') return; const end = path[path.length - 1], still = e.timeStamp - end[2] > 260, from = path.find(p => end[2] - p[2] < 130), dt = max(.016, (end[2] - from[2]) / 1000), vx = (end[0] - from[0]) / innerHeight / dt, vy = (from[1] - end[1]) / innerHeight / dt;
  if (path.length < 2 || still || vy < .35) { E.phase = 'hold'; orb.position.copy(HOLD); if (path.length < 2) launch(0, 1); return; }
  const D = orb.position.z - E.z, reach = 2.3 + vy * 1.75, off = reach - D, z = D + (abs(off) < 2.6 ? off * .22 : off * .8), curve = abs(E.spin) > 3.6 ? clamp(E.spin / 7, -1, 1) : 0, side = orb.position.x + vx / vy * D * .95 + curve * 1.5; launch(side * .55, z / D, curve);
};
box.addEventListener('pointerup', release); box.addEventListener('pointercancel', () => { if (E?.phase === 'drag') arm(); });
addEventListener('keydown', e => { if (N.mode !== 'meet' || !E) return; if (e.key === ' ' && e.target.tagName !== 'BUTTON' || e.key === 't') { e.preventDefault(); if (E.phase === 'hold' && orb.visible) launch(0, 1); } if (e.key === 'Escape') $('mRun').click(); });
const launch = (x, far, curve = 0) => { // x: where it lands sideways; far: 1 is exactly at the creature
  if (E.free != null) E.free--; else S.items[E.type]--; S.tip = 1; say(''); bar(); const a = orb.position.clone(), D = a.z - E.z, z = a.z - D * far, time = .5 + D * far * .05; E.fly = {a, x, z, y: E.mid, time, t: 0, curve, vy: (E.mid - a.y + 4.6 * time * time) / time}; E.phase = 'fly'; N.sound('throw');
};
const ringNow = () => 1 - ((N.now * .62) % 1) * .82;

/* ---------- landing ---------- */
const after = (s, f) => { E.wait = {t: s, f}; };
const caught = () => { // the same shape of formula collectors will know: level, orb, bun, ring and curve all count
  const c = 2 * N.cpm(E.w.lv), bonus = N.ORBS[E.type].k * (E.bun ? 1.5 : 1) * (E.q ? 1 + (1 - E.size0) : 1) * (E.curved ? 1.5 : 1) * (E.src === 'gift' ? 9 : 1); return 1 - pow(1 - min(.95, E.k.rate * [1, .55, .4][E.f] / c), bonus);
};
const landed = side => {
  const r = ringNow(); E.size0 = r; E.q = side < r * E.r ? r < .35 ? 3 : r < .65 ? 2 : 1 : 0; E.curved = !!E.fly.curve; const word = ['', 'Good', 'Great', 'Superb'][E.q]; say([word, E.curved && 'curve'].filter(Boolean).join(' ') + (word || E.curved ? '!' : ''), 'q' + E.q); N.sound('hit'); burst(orb.position, 12, 1.6); if (E.q > 1) N.count('great'); E.win = random() < caught(); E.shakes = E.win ? 3 : floor(random() * 3) + (random() < .3 ? 0 : 0); E.phase = 'suck'; E.s = 0;
};
const free = () => { E.phase = 'out'; E.s = 0; E.bun = false; burst(orb.position, 16, 2.4); N.sound('out'); orb.visible = false; const run = random() < (E.free != null ? 0 : E.k.rare ? .12 : .08); say(run ? `${E.k.names[E.f]} ran away` : 'It broke free'); after(1, () => { if (run) { E.phase = 'gone'; leave(); } else { say(''); arm(); } }); };
const won = () => {
  E.phase = 'won'; say('Caught!', 'q3'); N.sound('win'); burst(orb.position, 34, 3.2); const w = E.w, fresh = S.dex[w.k + w.f] !== 2, m = N.own(w), xp = [['Catch', 100], fresh && ['New in your book', 500], E.q && [['', 'Good throw', 'Great throw', 'Superb throw'][E.q], [0, 10, 50, 100][E.q]], E.curved && ['Curve throw', 20]].filter(Boolean), candy = 3 + E.f * 3, dust = (E.k.rare ? 300 : 100) * (1 + E.f * 2) * (w.boost ? 1.25 : 1);
  S.caught++; S.dust += dust; S.candy[w.k] = (S.candy[w.k] || 0) + candy; N.count('catch'); N.count('catch-' + E.k.type); after(1.5, () => { leave(true); N.ui.caught(m, xp, candy, dust, fresh); });
};

/* ---------- each frame ---------- */
N.scenes.meet = (t, dt) => {
  if (!E) return; if (E.wait && (E.wait.t -= dt) <= 0) { const f = E.wait.f; E.wait = null; f(); if (!E) return; }
  const m = E.m, u = m.userData; if (E.phase === 'in') { const p = min(1, (t - E.t0) / .7); cam.position.z = E.home.z + (1 - p) ** 2 * 2.4; if (p === 1) E.phase = 'hold'; }
  let y = 0, turn = sin(t * .7) * .16; const calmNow = ['hold', 'drag', 'fly'].includes(E.phase); if (calmNow && t > E.hop) { E.act = {t: 0, kind: random() < .5 ? 'hop' : 'swat'}; E.hop = t + (E.bun ? 7 : 3.2) + random() * 3; }
  if (E.act) { E.act.t += dt; const p = E.act.t / (E.act.kind === 'hop' ? .6 : .75); if (p >= 1) E.act = null; else if (E.act.kind === 'hop') y = sin(p * PI) * .75; else turn += sin(p * PI * 2) * 1.1; }
  N.animate(m, t); m.position.set(0, y, E.z); m.rotation.y = turn; const ringOn = E.phase === 'hold' || E.phase === 'drag' || E.phase === 'fly'; outer.visible = inner.visible = ringOn && orb.visible; const cy = y + E.mid; for (const r of [outer, inner]) { r.position.set(0, cy, E.z + .1); r.quaternion.copy(cam.quaternion); } outer.scale.setScalar(E.r); inner.scale.setScalar(E.r * ringNow()); const hard = caughtTint(); inner.material.color.set(hard);
  if (E.phase === 'hold') { orb.rotation.y = .35 + sin(t * 2) * .12; orb.position.y = HOLD.y + (N.calm ? 0 : sin(t * 2.4) * .012); } if (E.phase === 'drag') { orb.rotation.z += E.spin * dt * 3; if (abs(E.spin) > 3.6 && random() < .3) burst(orb.position, 1, .7); }
  if (E.phase === 'fly') { const f = E.fly; f.t += dt; const p = f.t / f.time; orb.position.set(mix(f.a.x, f.x, p) - f.curve * sin(p * PI) * 1.15, f.a.y + f.vy * f.t - 4.6 * f.t * f.t, mix(f.a.z, f.z, p)); orb.rotation.x -= dt * 14; orb.rotation.z += f.curve * dt * 18; const d = hypot(orb.position.x, (orb.position.y - cy) * .8, orb.position.z - E.z), swat = E.act?.kind === 'swat';
    if (!f.hit && d < E.r * .72 + RAD && abs(orb.position.z - E.z) < .55) { f.hit = 1; if (swat) { say('Blocked!'); N.sound('strike'); E.phase = 'miss'; E.v = new T.Vector3((random() - .5) * 4, 3, 5); } else landed(hypot(orb.position.x, orb.position.y - cy)); } else if (orb.position.y < RAD) { E.phase = 'miss'; E.v = new T.Vector3((f.x - f.a.x) / f.time * .5, 2.2, (f.z - f.a.z) / f.time * .5); } }
  if (E.phase === 'miss') { if (!E.v.gone) { E.v.gone = 1; after(.8, () => { say(''); arm(); }); } E.v.y -= 9.2 * dt; orb.position.addScaledVector(E.v, dt); if (orb.position.y < RAD) { orb.position.y = RAD; E.v.y *= -.45; } orb.rotation.x -= dt * 8; }
  if (E.phase === 'suck') { E.s += dt / .45; const p = min(1, E.s); m.scale.setScalar(E.size * max(.01, 1 - p)); m.position.lerpVectors(new T.Vector3(0, y, E.z), orb.position, p); if (p === 1) { m.visible = false; E.phase = 'drop'; E.vy = 1.5; } }
  if (E.phase === 'drop') { E.vy -= 9.2 * dt; orb.position.y += E.vy * dt; orb.position.x *= 1 - dt * 4; if (orb.position.y < RAD) { orb.position.y = RAD; if (abs(E.vy) < 1.1) { E.phase = 'shake'; E.s = 0; E.n = 0; } else E.vy *= -.42; } }
  if (E.phase === 'shake') { E.s += dt; const c = E.s % .95, i = floor(E.s / .95); if (i > E.n) { E.n = i; } if (E.n >= E.shakes) { E.win ? won() : free(); } else { if (c > .3 && c - dt <= .3) N.sound('shake'); orb.rotation.z = c > .3 && c < .72 ? sin((c - .3) / .42 * PI * 4) * .42 : 0; } }
  if (E.phase === 'out') { E.s += dt * 3.2; m.visible = true; m.scale.setScalar(E.size * min(1, E.s)); }
  if (E) { orbShade.visible = orb.visible && !['hold', 'drag'].includes(E.phase); orbShade.position.set(orb.position.x, .06, orb.position.z); shade.visible = m.visible; }
  sparkle(dt); N.R.setClearColor(0, 0); N.R.render(scene, cam);
};
const caughtTint = () => { const p = caught(); return p > .62 ? '#3ddc7a' : p > .42 ? '#ffd23f' : p > .24 ? '#ff9a3d' : '#ff4d4d'; };

/* ---------- buttons ---------- */
$('mBun').onclick = () => { if (!S.items.bun || E.bun || E.phase !== 'hold') return; S.items.bun--; E.bun = true; say('It likes the honey bun'); N.sound('pop'); burst(new T.Vector3(0, E.h, E.z), 10, 1.4); bar(); };
$('mOrb').onclick = () => { const p = $('orbPick'); p.hidden = !p.hidden; p.replaceChildren(...['orb', 'bright', 'grand'].filter(stock).map(k => { const b = document.createElement('button'); b.innerHTML = `<img alt="" src="${N.orbPic(k)}"><span>${N.ORBS[k].name}</span><b>${stock(k)}</b>`; b.onclick = () => { p.hidden = true; if (E.phase !== 'hold') return; E.type = k; arm(); }; return b; })); };
const ar = async on => { const v = $('cam'); if (!on) { stream?.getTracks().forEach(t => t.stop()); stream = null; v.hidden = true; v.srcObject = null; for (const h in sets) sets[h].visible = true; scene.userData.dome.visible = true; $('mAr').setAttribute('aria-pressed', 'false'); return; }
  try { stream = await navigator.mediaDevices.getUserMedia({video: {facingMode: 'environment'}}); if (!E) return ar(false); v.srcObject = stream; v.hidden = false; await v.play(); for (const h in sets) sets[h].visible = false; scene.userData.dome.visible = false; $('mAr').setAttribute('aria-pressed', 'true'); } catch { ar(false); N.noCam = true; $('mAr').hidden = true; N.toast('The camera is not available here.'); } };
$('mAr').onclick = () => ar(!stream);
}
