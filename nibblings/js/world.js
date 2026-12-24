// The ground you walk on: an endless made-up town, or real streets from OpenStreetMap. One unit is one metre.
{
const T = THREE, {PI, sin, cos, abs, max, min, hypot, floor, round, atan2} = Math, W = N.world = {stops: new Map(), towers: new Map(), real: null};
const hash = N.hash = (a, b, c = 0) => { let h = Math.imul(a, 374761393) ^ Math.imul(b, 668265263) ^ Math.imul(c + 7, 1274126177); h = Math.imul(h ^ h >>> 13, 1274126177); return ((h ^ h >>> 16) >>> 0) / 4294967296; };
const str = N.strHash = s => { let h = 5381; for (const c of String(s)) h = Math.imul(h, 33) ^ c.charCodeAt(0); return h | 0; };
const C = 120, INK = {ground: '#a3dd93', shade: '#86c67c', park: '#7ccb78', parkShade: '#62b364', road: '#fdf4de', edge: '#e2c993', water: '#4db3ea', deep: '#379fdb', shore: '#f3e2b0', pave: '#f0e6d2', wheat: '#e9dc8b'};

/* ---------- shape helpers ---------- */
const geo = (pos, nor, idx) => { const g = new T.BufferGeometry(); g.setAttribute('position', new T.Float32BufferAttribute(pos, 3)); g.setAttribute('normal', new T.Float32BufferAttribute(nor, 3)); g.setIndex(idx); return g; };
const area = p => { let a = 0; for (let i = 0, j = p.length - 1; i < p.length; j = i++) a += p[j][0] * p[i][1] - p[i][0] * p[j][1]; return a / 2; };
const flat = (p, y) => { // any simple polygon, facing up
  const t = T.ShapeUtils.triangulateShape(p.map(q => new T.Vector2(q[0], q[1])), []), pos = [], nor = []; for (const q of p) { pos.push(q[0], y, q[1]); nor.push(0, 1, 0); } for (const f of t) { const [a, b, c] = f.map(i => p[i]); if ((b[1] - a[1]) * (c[0] - a[0]) - (b[0] - a[0]) * (c[1] - a[1]) < 0) f.reverse(); } return geo(pos, nor, t.flat());
};
const disc = (x, z, r, y, n = 12, rz = r) => flat(Array.from({length: n}, (_, i) => [x + cos(i / n * PI * 2) * r, z + sin(i / n * PI * 2) * rz]), y);
const ribbon = (p, w, y) => {
  const pos = [], nor = [], idx = [], n = p.length; for (let i = 0; i < n; i++) { const a = p[max(0, i - 1)], b = p[min(n - 1, i + 1)], d = hypot(b[0] - a[0], b[1] - a[1]) || 1, nx = -(b[1] - a[1]) / d * w / 2, nz = (b[0] - a[0]) / d * w / 2; pos.push(p[i][0] + nx, y, p[i][1] + nz, p[i][0] - nx, y, p[i][1] - nz); nor.push(0, 1, 0, 0, 1, 0); if (i) { const k = i * 2; idx.push(k - 2, k, k - 1, k - 1, k, k + 1); } } return geo(pos, nor, idx);
};
const hull = p => { p = p.slice().sort((a, b) => a[0] - b[0] || a[1] - b[1]); const side = q => { const o = []; for (const e of q) { while (o.length > 1 && (o[o.length - 1][0] - o[o.length - 2][0]) * (e[1] - o[o.length - 2][1]) - (o[o.length - 1][1] - o[o.length - 2][1]) * (e[0] - o[o.length - 2][0]) <= 0) o.pop(); o.push(e); } o.pop(); return o; }; return side(p).concat(side(p.reverse())); };
const walls = (p, h) => { if (area(p) < 0) p = p.slice().reverse(); const pos = [], nor = [], idx = []; for (let i = 0; i < p.length; i++) { const a = p[i], b = p[(i + 1) % p.length], d = hypot(b[0] - a[0], b[1] - a[1]) || 1, nx = (b[1] - a[1]) / d, nz = -(b[0] - a[0]) / d, k = pos.length / 3; pos.push(a[0], 0, a[1], b[0], 0, b[1], b[0], h, b[1], a[0], h, a[1]); for (let q = 0; q < 4; q++) nor.push(nx, 0, nz); idx.push(k, k + 2, k + 1, k, k + 3, k + 2); } return geo(pos, nor, idx); };

/* ---------- building and tree pieces, reused everywhere ---------- */
const m4 = (x, y, z, a, sx, sy = sx, sz = sx) => N.mtx([x, y, z], [sx, sy, sz], [0, a, 0]);
const gable = () => geo([-.55, 0, .58, .55, 0, .58, .55, .5, 0, -.55, .5, 0, -.55, 0, -.58, .55, 0, -.58, .55, .5, 0, -.55, .5, 0, .5, 0, .5, .5, 0, -.5, .5, .48, 0, -.5, 0, .5, -.5, 0, -.5, -.5, .48, 0], [0, .76, .65, 0, .76, .65, 0, .76, .65, 0, .76, .65, 0, .76, -.65, 0, .76, -.65, 0, .76, -.65, 0, .76, -.65, 1, 0, 0, 1, 0, 0, 1, 0, 0, -1, 0, 0, -1, 0, 0, -1, 0, 0], [0, 1, 2, 0, 2, 3, 5, 4, 7, 5, 7, 6, 8, 9, 10, 12, 11, 13]);
const home = (wall, roof, trim, tall) => { // one unit cube of building, stretched where it is placed
  const l = [{g: new T.BoxGeometry(1, 1, 1), c: wall, m: N.mtx([0, .5, 0])}], win = (x, y, z, w, h, a, c = '#7fb0c8') => l.push({g: new T.PlaneGeometry(w, h), c, m: N.mtx([x, y, z], [1, 1, 1], [0, a, 0])});
  for (const s of [0, 1]) for (let r = 0; r < (tall ? 4 : 2); r++) for (let i = -1; i <= 1; i++) { const y = tall ? .16 + r * .22 : .28 + r * .42, z = s ? -.505 : .505; if (!s && !r && !i) win(0, y - .06, z, .2, tall ? .2 : .4, 0, trim); else win(i * .3, y, z, .16, tall ? .12 : .2, s ? PI : 0, (r + i) & 1 ? '#8fc3da' : '#6fa3bd'); }
  for (const s of [-1, 1]) for (let r = 0; r < (tall ? 4 : 2); r++) for (const i of [-.22, .22]) win(s * .505, tall ? .16 + r * .22 : .28 + r * .42, i, .18, tall ? .12 : .2, s * PI / 2, '#7fb0c8');
  if (tall) l.push({g: new T.BoxGeometry(1.08, .05, 1.08), c: roof, m: N.mtx([0, 1.02, 0])}, {g: new T.BoxGeometry(.3, .1, .3), c: trim, m: N.mtx([.2, 1.08, -.15])}); else l.push({g: gable(), c: roof, m: N.mtx([0, 1, 0])}, {g: new T.BoxGeometry(.12, .42, .12), c: '#fff4e4', m: N.mtx([.25, 1.3, -.2])});
  return N.merge(l);
};
const HOME = [['#fff3e0', '#e07a56', '#17808a'], ['#ffe0c8', '#c9553f', '#7a4a2a'], ['#e3f1f4', '#4f86c6', '#d9553f'], ['#fdeab0', '#d9694a', '#2f7a62']].map(a => home(...a, 0)), TALL = [['#f7f3ea', '#d8e3e6', '#e07a56'], ['#ffd9c4', '#f3b898', '#17808a'], ['#d5e8ef', '#a9c8d6', '#e0508c']].map(a => home(...a, 1)), TREE = [0, 1, 2].map(N.treeKit);
const tree = (l, x, z, seed, shade) => { const k = floor(seed * 2.99), s = .8 + seed * 7 % .6; l.push({g: disc(x + 1.6 * s, z + 1 * s, (k === 2 ? 1.6 : 2.6) * s, .09, 9), c: shade}, {g: TREE[k], m: m4(x, 0, z, seed * 40, s)}); };

/* ---------- the endless town ---------- */
const warp = (x, z) => [x + 15 * sin(x / 170 + z / 260) + 8 * sin(z / 95 + 1.3), z + 15 * sin(z / 180 - x / 230 + 2) + 8 * sin(x / 105)];
const unwarp = (x, z) => { let u = x, v = z; for (let i = 0; i < 5; i++) { const [a, b] = warp(u, v); u += x - a; v += z - b; } return [u, v]; };
const type = (i, j) => { if (((j % 8) + 8) % 8 === 4) return 'river'; if (!i && !j) return 'plaza'; if (i === -1 && !j) return 'park'; if (!i && j === -1) return 'lake'; const h = hash(i, j); return h < .09 ? 'plaza' : h < .3 ? 'park' : h < .4 ? 'lake' : h < .5 ? 'field' : 'homes'; };
const run = (a, b, n = 10) => Array.from({length: n + 1}, (_, i) => warp(a[0] + (b[0] - a[0]) * i / n, a[1] + (b[1] - a[1]) * i / n));
const loop = (x, z, w, h, r = 12) => { const p = []; for (const [cx, cz, a] of [[x + w - r, z + h - r, 0], [x + r, z + h - r, 1], [x + r, z + r, 2], [x + w - r, z + r, 3]]) for (let i = 0; i <= 3; i++) { const t = (a + i / 3) * PI / 2; p.push(warp(cx + cos(t) * r, cz + sin(t) * r)); } return p; };
const oval = (x, z, a, b, wob, n = 26) => Array.from({length: n}, (_, i) => { const t = i / n * PI * 2, k = 1 + .1 * sin(t * 3 + wob * 9) + .05 * sin(t * 5 + wob * 20); return warp(x + cos(t) * a * k, z + sin(t) * b * k); });
const pick = (l, h) => l[floor(h * l.length)];
const NAMES = {
  park: [['Whispering', 'Old', 'Picnic', 'Hidden', 'Sunrise', 'Kite'], ['Bandstand', 'Oak', 'Bench', 'Swings', 'Rose Garden', 'Sundial']], lake: [['Duck', 'Silver', 'Lantern', 'Willow', 'Mirror'], ['Pier', 'Boathouse', 'Footbridge', 'Fishing Spot', 'Lookout']], river: [['Mill', 'Ferry', 'Stone', 'Heron', 'Long'], ['Bridge', 'Steps', 'Landing', 'Weir', 'Lock']],
  homes: [['Corner', 'Blue Door', 'Painted', 'Old Town', 'Baker’s', 'Clockmaker’s'], ['Mural', 'Bakery', 'Fountain', 'Postbox', 'Bookshop', 'Arch', 'Cafe']], field: [['Barley', 'Windy', 'Sunflower', 'Harvest'], ['Windmill', 'Barn', 'Scarecrow', 'Well']], plaza: [['Market', 'Station', 'Founders’', 'Harbour', 'Theatre'], ['Square', 'Plaza', 'Court', 'Green']]
};
const cellBuild = (i, j) => {
  const l = [], x = i * C, z = j * C, t = type(i, j), h = n => hash(i, j, n), push = (g, c) => l.push({g, c}), hit = [], stops = [], towers = [];
  const wl = ((i % 3) + 3) % 3 ? 8 : 12, wt = ((j % 3) + 3) % 3 ? 8 : 12;
  for (const [p, w] of [[run([x, z], [x, z + C]), wl], [run([x, z], [x + C, z]), wt]]) { push(ribbon(p, w + 2.4, .12), INK.edge); push(ribbon(p, w, .17), INK.road); if (w > 10) push(ribbon(p, .7, .2), '#f0d9a4'); }
  const o = warp(x, z), jr = max(wl, wt) / 2; push(disc(...o, jr + 1.6, .12, 14), INK.edge); push(disc(...o, jr + .4, .18, 14), INK.road);
  const trees = (n, shade, ok) => { for (let a = 0; a < n; a++) { const u = 14 + h(a + 100) * (C - 28), v = 14 + h(a + 200) * (C - 28); if (ok && !ok(u, v)) continue; const p = warp(x + u, z + v); tree(l, p[0], p[1], h(a + 300), shade); } };
  const stop = (u, v, n = 0) => { const p = warp(x + u, z + v), q = NAMES[t]; stops.push({id: `t${i},${j},${n}`, name: pick(q[0], h(60 + n)) + ' ' + pick(q[1], h(61 + n)), x: p[0], z: p[1], look: t}); };
  if (t === 'homes' || t === 'field') {
    if (t === 'field') for (let r = 0; r < 5; r++) push(flat([...run([x + 16, z + 34 + r * 14], [x + 104, z + 34 + r * 14], 6), ...run([x + 104, z + 44 + r * 14], [x + 16, z + 44 + r * 14], 6)], .06), r & 1 ? INK.wheat : '#cfe08a');
    for (let r = 0; r < (t === 'field' ? 1 : 2); r++) for (let a = 0; a < 5; a++) {
      const s = h(a * 7 + r * 31 + 1); if (s < (t === 'field' ? .5 : .14)) continue; const u = 20 + a * 20, v = r ? C - 22 : 22, p = warp(x + u, z + v), q = warp(x + u + 4, z + v), w = 12 + s * 5, d = 12 + h(a + r * 9 + 50) * 5, tall = h(a + r * 11 + 70) > .72, H = tall ? 14 + s * 12 : 6 + s * 4, ang = -atan2(q[1] - p[1], q[0] - p[0]) + (r ? 0 : PI);
      const sh = H * .5, ca = cos(-ang), sa = sin(-ang), at = (e, f) => [p[0] + e * ca - f * sa, p[1] + e * sa + f * ca], b = [at(-w / 2, -d / 2), at(w / 2, -d / 2), at(w / 2, d / 2), at(-w / 2, d / 2)];
      push(flat(hull([...b, ...b.map(e => [e[0] + sh, e[1] + sh * .5])]), .05), INK.shade);
      l.push({g: tall ? TALL[floor(s * 97) % 3] : HOME[floor(s * 97) % 4], m: m4(p[0], 0, p[1], ang, w, H, d)}); hit.push([p[0], p[1], max(w, d) * .62]);
    }
    if (t === 'homes') trees(9, INK.shade, (u, v) => v > 38 && v < C - 38); else trees(4, INK.shade, (u, v) => v < 30);
    if (h(5) < .55) stop(12, 60); if (h(6) < .3) stop(108, 58, 1);
  }
  if (t === 'park') { push(flat(loop(x + 9, z + 9, C - 18, C - 18), .06), INK.park); const pond = h(8) < .5; if (pond) { push(flat(oval(x + 80, z + 40, 22, 17, h(9)), .1), INK.shore); push(flat(oval(x + 80, z + 40, 19, 14, h(9)), .14), INK.water); } push(ribbon([[6, 30], [30, 38], [50, 62], [72, 78], [96, 84], [114, 92]].map(p => warp(x + p[0], z + p[1])), 5, .11), INK.shore); trees(20, INK.parkShade, (u, v) => (!pond || hypot(u - 80, v - 40) > 26) && abs(v - (24 + u * .62)) > 7); stop(46, 50); if (h(6) < .4) stop(98, 96, 1); }
  if (t === 'lake') { push(flat(loop(x + 9, z + 9, C - 18, C - 18), .06), INK.park); push(flat(oval(x + 60, z + 60, 45, 38, h(9)), .1), INK.shore); push(flat(oval(x + 60, z + 60, 41, 34, h(9)), .14), INK.water); push(flat(oval(x + 60, z + 60, 30, 24, h(9)), .18), INK.deep); trees(14, INK.parkShade, (u, v) => hypot((u - 60) / 49, (v - 60) / 42) > 1); stop(16, 24); }
  if (t === 'river') { const band = (a, y, c) => push(flat([...run([x, z + 60 - a], [x + C, z + 60 - a]), ...run([x + C, z + 60 + a], [x, z + 60 + a])], y), c); push(flat([...run([x, z + 6], [x + C, z + 6]), ...run([x + C, z + C - 6], [x, z + C - 6])], .04), INK.park); band(30, .07, INK.shore); band(26, .09, INK.water); band(15, .11, INK.deep); trees(14, INK.parkShade, (u, v) => abs(v - 60) > 35); if (h(5) < .6) stop(14, 26); }
  if (t === 'plaza') { const p = warp(x + 60, z + 60); push(flat(loop(x + 11, z + 11, C - 22, C - 22), .06), INK.pave); push(disc(...p, 30, .09, 30), '#e3d3b4'); push(disc(...p, 25, .11, 30), '#f7efdf'); push(disc(...p, 13, .13, 24), '#e3d3b4'); for (let a = 0; a < 12; a++) { const q = warp(x + 60 + cos(a / 6 * PI) * 42, z + 60 + sin(a / 6 * PI) * 42); tree(l, q[0], q[1], .02 + h(a) * .3, '#d8c8a6'); } towers.push({id: `t${i},${j}`, name: pick(NAMES.plaza[0], h(60)) + ' ' + pick(NAMES.plaza[1], h(61)), x: p[0], z: p[1]}); stop(18, 18); }
  return {l, hit, stops, towers};
};

/* ---------- loading and unloading ---------- */
const cells = new Map(); W.group = new T.Group();
// Trees and houses between the camera and the player turn see-through. eye = player on screen (x, y, distance, radius)
const eye = W.eye = {value: new T.Vector4(0, 0, 0, 1)}, CITY = N.MAT.body.clone();
CITY.onBeforeCompile = s => {
  s.uniforms.eye = eye; s.vertexShader = 'varying float vTall;\n' + s.vertexShader.replace('#include <project_vertex>', '#include <project_vertex>\nvTall = (modelMatrix * vec4(transformed, 1.)).y;');
  s.fragmentShader = 'varying float vTall;\nuniform vec4 eye;\n' + s.fragmentShader.replace('void main() {', 'void main() {\nif (vTall > 2. && 1. / gl_FragCoord.w < eye.z - 3. && fract(52.98 * fract(.0671 * gl_FragCoord.x + .00584 * gl_FragCoord.y)) > mix(.22, 1., smoothstep(.6, 1., distance(gl_FragCoord.xy, eye.xy) / eye.w))) discard;');
};
const show = l => { const m = new T.Mesh(N.merge(l), CITY); m.matrixAutoUpdate = false; W.group.add(m); return m; };
const drop = c => { W.group.remove(c.mesh); c.mesh.geometry.dispose(); c.stops.forEach(s => W.stops.delete(s.id)); c.towers.forEach(s => W.towers.delete(s.id)); };
const keep = c => { c.mesh = show(c.l); c.l = null; c.stops.forEach(s => W.stops.set(s.id, s)); c.towers.forEach(s => W.towers.set(s.id, s)); return c; };
W.start = {x: warp(0, 0)[0], z: warp(0, 0)[1]};
W.update = (x, z, all) => {
  if (W.real) return; const [u, v] = unwarp(x, z), i = floor(u / C), j = floor(v / C); let made = 0;
  for (let r = 0; r <= 3; r++) for (let a = i - r; a <= i + r; a++) for (let b = j - r; b <= j + r; b++) { if (max(abs(a - i), abs(b - j)) !== r) continue; const k = a + ',' + b; if (cells.has(k) || made && !all) continue; made++; cells.set(k, keep(cellBuild(a, b))); }
  for (const [k, c] of cells) { const [a, b] = k.split(',').map(Number); if (max(abs(a - i), abs(b - j)) > 4) { drop(c); cells.delete(k); } }
};
const inside = (x, z, p) => { let r = 0; for (let i = 0, j = p.length - 1; i < p.length; j = i++) if (p[i][1] > z !== p[j][1] > z && x < (p[j][0] - p[i][0]) * (z - p[i][1]) / (p[j][1] - p[i][1]) + p[i][0]) r ^= 1; return r; };
W.kind = (x, z) => {
  if (W.real) { if (W.real.water.some(p => inside(x, z, p)) || W.real.rivers.some(r => r.some(q => hypot(q[0] - x, q[1] - z) < 22))) return 'water'; return W.real.parks.some(p => inside(x, z, p)) ? 'park' : 'street'; }
  const [u, v] = unwarp(x, z), i = floor(u / C), j = floor(v / C), t = type(i, j), a = u - i * C - 60, b = v - j * C - 60; return t === 'lake' ? hypot(a / 48, b / 41) < 1 ? 'water' : 'park' : t === 'river' ? abs(b) < 34 ? 'water' : 'park' : t === 'park' || t === 'field' ? 'park' : 'street';
};
W.push = p => { // slide around buildings
  const test = h => { const dx = p.x - h[0], dz = p.z - h[1], d = hypot(dx, dz), r = h[2] + 2; if (d < r && d > .01) { p.x = h[0] + dx / d * r; p.z = h[1] + dz / d * r; } }; if (!W.real) for (const c of cells.values()) if (c.hit.length && hypot(c.hit[0][0] - p.x, c.hit[0][1] - p.z) < 180) c.hit.forEach(test);
};

/* ---------- real streets ---------- */
const WIDE = {motorway: 14, trunk: 14, primary: 13, secondary: 11, tertiary: 10, residential: 8, unclassified: 8, living_street: 7, service: 5, pedestrian: 6, footway: 2.6, path: 2.4, cycleway: 2.8, steps: 2.4, track: 3.5};
W.xz = (la, lo) => { const a = W.anchor; return [(lo - a.lo) * 111320 * cos(a.la * PI / 180), -(la - a.la) * 110540]; };
W.query = (la, lo, r) => `[out:json][timeout:20];(way[highway](around:${r},${la},${lo});way[building](around:${r},${la},${lo});way[natural=water](around:${r},${la},${lo});way[waterway~"^(river|canal|stream)$"](around:${r},${la},${lo});way[leisure~"^(park|garden|pitch|playground)$"](around:${r},${la},${lo});way[landuse~"^(grass|forest|meadow|recreation_ground)$"](around:${r},${la},${lo});node[tourism][name](around:${r},${la},${lo});node[historic][name](around:${r},${la},${lo});node[amenity~"^(place_of_worship|library|fountain|theatre|cafe|restaurant|school|cinema)$"][name](around:${r},${la},${lo}););out geom 6000;`;
W.build = (els, here) => { // els: elements of an Overpass answer; here: where the player stands
  const l = [], R = {parks: [], water: [], rivers: []}, places = [], roads = [], near = [], line = e => e.geometry.map(g => W.xz(g.lat, g.lon)); let n = 0;
  for (const e of els) {
    const t = e.tags || {}; if (e.type === 'node') { const p = W.xz(e.lat, e.lon); places.push({id: 'n' + e.id, name: t.name, x: p[0], z: p[1], look: t.tourism || t.historic ? 'plaza' : 'homes'}); continue; }
    if (!e.geometry || e.geometry.length < 2) continue; let p = line(e); const ring = p.length > 3 && hypot(p[0][0] - p[p.length - 1][0], p[0][1] - p[p.length - 1][1]) < .5; if (ring) p.pop();
    if (t.highway) { const w = WIDE[t.highway.replace('_link', '')] || 4; roads.push({p, w, name: t.name, id: e.id}); }
    else if (t.building && ring) near.push({p, d: hypot(p[0][0] - here.x, p[0][1] - here.z), h: max(5, min(26, parseFloat(t.height) || (parseFloat(t['building:levels']) || 2) * 3.2)), id: e.id});
    else if (t.waterway) { R.rivers.push(p); l.push({g: ribbon(p, t.waterway === 'stream' ? 5 : 18, .09), c: INK.water}); }
    else if (t.natural === 'water' && ring) { R.water.push(p); l.push({g: flat(p, .1), c: INK.water}); }
    else if (ring) { R.parks.push(p); l.push({g: flat(p, .05), c: INK.park}); const xs = p.map(q => q[0]), zs = p.map(q => q[1]), x0 = min(...xs), z0 = min(...zs), w = max(...xs) - x0, d = max(...zs) - z0; for (let a = 0; a < min(60, w * d / 260); a++) { const x = x0 + hash(e.id, a) * w, z = z0 + hash(e.id, a, 9) * d; if (inside(x, z, p)) tree(l, x, z, hash(e.id, a, 5), INK.parkShade); } if (t.name) places.push({id: 'w' + e.id, name: t.name, x: x0 + w / 2, z: z0 + d / 2, look: 'park'}); }
  }
  const wall = ['#fff3e0', '#ffe0c8', '#e3f1f4', '#fdeab0', '#f7f3ea'], roof = ['#e8957a', '#f3b898', '#a9c8d6', '#e6c777', '#d8e3e6'];
  near.sort((a, b) => a.d - b.d).slice(0, 1400).forEach(b => { const k = abs(b.id) % 5; try { l.push({g: walls(b.p, b.h), c: wall[k]}, {g: flat(b.p, b.h), c: roof[k]}, {g: flat(b.p.map(q => [q[0] + b.h * .45, q[1] + b.h * .25]), .04), c: INK.shade}); } catch { n++; } });
  roads.sort((a, b) => a.w - b.w).forEach((r, i) => { const y = .12 + min(.06, i * 1e-4), big = r.w > 4; if (big) { l.push({g: ribbon(r.p, r.w + 2, y), c: INK.edge}); for (const e of [r.p[0], r.p[r.p.length - 1]]) l.push({g: disc(...e, r.w / 2 + 1, y, 10), c: INK.edge}, {g: disc(...e, r.w / 2, y + .08, 10), c: INK.road}); } l.push({g: ribbon(r.p, r.w, y + .08), c: big ? INK.road : INK.shore}); });
  const seen = [], add = s => { if (seen.some(o => hypot(o.x - s.x, o.z - s.z) < 32)) return; seen.push(s); };
  places.sort((a, b) => hypot(a.x - here.x, a.z - here.z) - hypot(b.x - here.x, b.z - here.z)).slice(0, 80).forEach(add);
  for (const r of roads) if (seen.length < 14 && r.w > 4) { const q = r.p[r.p.length >> 1]; add({id: 'r' + r.id, name: r.name ? r.name + ' signpost' : 'Street signpost', x: q[0], z: q[1], look: 'homes'}); }
  if (!l.length) return false;
  cells.forEach(drop); cells.clear(); if (W.real) { W.group.remove(W.real.mesh); W.real.mesh.geometry.dispose(); } W.stops.clear(); W.towers.clear();
  R.mesh = show(l); W.real = R; R.x = here.x; R.z = here.z; seen.forEach((s, i) => { if (i === 1 || i > 1 && abs(str(s.id)) % 7 === 0) W.towers.set(s.id, s); else W.stops.set(s.id, s); }); return true;
};
W.leave = () => { if (!W.real) return; W.group.remove(W.real.mesh); W.real.mesh.geometry.dispose(); W.real = null; W.stops.clear(); W.towers.clear(); };
W.INK = INK;
}
