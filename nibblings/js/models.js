// Creature data and every 3D model in the game, built from simple shapes and merged into a few meshes each.
const N = window.N = {};
{
const T = THREE, {PI, sin, cos, sqrt, floor, max, min, random} = Math;

/* ---------- types: each one is strong against the next ---------- */
N.TYPES = {
  stone: {name: 'Stone', c: '#a9855f', beats: 'wind'},
  wind: {name: 'Wind', c: '#6f8fe0', beats: 'leaf'},
  leaf: {name: 'Leaf', c: '#4aa564', beats: 'water'},
  water: {name: 'Water', c: '#2f93d8', beats: 'ember'},
  ember: {name: 'Ember', c: '#e8693a', beats: 'stone'}
};

/* ---------- species: two forms each ---------- */
N.KIN = [
  {id: 'snailbox', names: ['Snailbox', 'Snailgram'], type: 'stone', home: 'street', w: 10, rate: .5, st: [118, 130, 150], grow: 25, moves: ['Stamp', 'Express Post'], note: ['Carries a postbox for a shell. Every letter inside is addressed to itself.', 'Delivers anywhere in the world, given a few years.']},
  {id: 'kettlit', names: ['Kettlit', 'Samovark'], type: 'ember', home: 'street', w: 10, rate: .5, st: [128, 108, 128], grow: 25, moves: ['Scald', 'Boil Over'], note: ['Whistles when it is happy. Never quite cools down.', 'Keeps a whole street warm in winter and expects to be thanked.']},
  {id: 'tilecat', names: ['Tilecat', 'Chimneow'], type: 'stone', home: 'street', w: 7, rate: .4, st: [146, 112, 120], grow: 50, moves: ['Pounce', 'Roof Slide'], note: ['Naps on warm roofs until it looks exactly like one.', 'The smoke is only for show. Probably.']},
  {id: 'brolly', names: ['Brolly', 'Paragale'], type: 'wind', home: 'street', w: 7, rate: .4, st: [140, 104, 116], grow: 50, moves: ['Gust', 'Downpour'], note: ['Hangs from awnings when closed. Opens at the first drop.', 'Rides storms from town to town and never pays for the train.']},
  {id: 'mossum', names: ['Mossum', 'Blossum'], type: 'leaf', home: 'park', w: 10, rate: .5, st: [112, 122, 146], grow: 25, moves: ['Tail Slap', 'Bloom Burst'], note: ['Plays dead so well that moss grew on it.', 'Bees follow it around. It pretends not to notice.']},
  {id: 'acornel', names: ['Acornel', 'Generoak'], type: 'leaf', home: 'park', w: 9, rate: .45, st: [132, 128, 118], grow: 50, moves: ['Salute', 'Nut Barrage'], note: ['Commands an army of zero. Salutes the squirrels anyway.', 'Promoted for bravery during a very windy autumn.']},
  {id: 'bumbell', names: ['Bumbell', 'Carillobee'], type: 'wind', home: 'park', w: 7, rate: .4, st: [150, 100, 108], grow: 50, moves: ['Buzz', 'Grand Chime'], note: ['Rings on the hour, every flower.', 'Plays three notes at once. Knows only one song.']},
  {id: 'toadle', names: ['Toadle', 'Toadlord'], type: 'leaf', home: 'park', w: 6, rate: .38, st: [124, 134, 150], grow: 50, moves: ['Lick', 'Spore Cloud'], note: ['The hat is not a hat. Do not ask about the hat.', 'Rules a kingdom of about four square metres.']},
  {id: 'puddlop', names: ['Puddlop', 'Fountop'], type: 'water', home: 'water', w: 11, rate: .5, st: [120, 116, 142], grow: 25, moves: ['Splash', 'Geyser'], note: ['A puddle that decided to come along.', 'Coins thrown at it are kept and never returned.']},
  {id: 'reedle', names: ['Reedle', 'Marshquill'], type: 'water', home: 'water', w: 8, rate: .42, st: [144, 110, 122], grow: 50, moves: ['Peck', 'Reed Storm'], note: ['Stands very still and hopes you count it as a plant.', 'Writes long letters to the tide.']},
  {id: 'lampmoth', names: ['Lampmoth', 'Chandelmoth'], type: 'ember', home: 'street', w: 2.2, rare: 1, rate: .22, st: [176, 126, 140], grow: 80, moves: ['Flicker', 'Nova'], note: ['Went looking for the light and became it.', 'Ballrooms have been built around it.']},
  {id: 'moonkoi', names: ['Moonkoi', 'Eclipskoi'], type: 'water', home: 'water', w: 2, rare: 1, rate: .2, st: [170, 140, 156], grow: 80, moves: ['Ripple', 'Moon Tide'], note: ['Swims up to the reflection of the moon every night to check on it.', 'Twice a year it blocks out the sun, politely.']}
];
N.kin = id => N.KIN.find(k => k.id === id);
N.stats = (k, f) => k.st.map(v => Math.round(v * (f ? 1.38 : 1)));
N.cpm = lv => .13 * sqrt(lv);
N.cp = m => { const s = N.stats(N.kin(m.k), m.f), c = N.cpm(m.lv); return max(10, floor((s[0] + m.iv[0]) * sqrt(s[1] + m.iv[1]) * sqrt(s[2] + m.iv[2]) * c * c / 10)); };
N.hp = m => max(10, floor((N.stats(N.kin(m.k), m.f)[2] + m.iv[2]) * N.cpm(m.lv)));

/* ---------- a kit that collects shapes and merges them ---------- */
const rim = s => { s.fragmentShader = s.fragmentShader.replace('#include <dithering_fragment>', 'float rim=pow(1.-abs(dot(normalize(vViewPosition),normal)),2.6);gl_FragColor.rgb+=rim*.3*vec3(.85,.95,1.);\n#include <dithering_fragment>'); };
const solid = new T.MeshPhongMaterial({vertexColors: true, shininess: 26, specular: 0x2a2a2a}); solid.onBeforeCompile = rim;
const thin = new T.MeshPhongMaterial({vertexColors: true, shininess: 26, specular: 0x2a2a2a, side: T.DoubleSide});
const glass = new T.MeshPhongMaterial({vertexColors: true, transparent: true, opacity: .62, side: T.DoubleSide, depthWrite: false, shininess: 80});
const glow = new T.MeshBasicMaterial({vertexColors: true});
const MAT = {body: solid, thin, glass, glow};
N.MAT = MAT;

N.merge = list => { // [{g, c, m}] to one coloured geometry
  let nv = 0, ni = 0;
  for (const p of list) { nv += p.g.attributes.position.count; ni += p.g.index ? p.g.index.count : p.g.attributes.position.count; }
  const P = new Float32Array(nv * 3), Q = new Float32Array(nv * 3), C = new Float32Array(nv * 3), I = nv > 65535 ? new Uint32Array(ni) : new Uint16Array(ni);
  let v = 0, i = 0; const a = new T.Vector3(), nm = new T.Matrix3(), col = new T.Color();
  for (const {g, c, m} of list) {
    const p = g.attributes.position, n = g.attributes.normal, own = g.attributes.color; col.set(c || '#ffffff');
    if (m) nm.getNormalMatrix(m);
    const flip = m && m.determinant() < 0;
    for (let k = 0; k < p.count; k++) {
      a.fromBufferAttribute(p, k); if (m) a.applyMatrix4(m); a.toArray(P, (v + k) * 3);
      a.fromBufferAttribute(n, k); if (m) a.applyMatrix3(nm).normalize(); a.toArray(Q, (v + k) * 3);
      if (own) { C[(v + k) * 3] = own.getX(k); C[(v + k) * 3 + 1] = own.getY(k); C[(v + k) * 3 + 2] = own.getZ(k); } else col.toArray(C, (v + k) * 3);
    }
    const cnt = g.index ? g.index.count : p.count;
    for (let k = 0; k < cnt; k += 3) { const t = [0, 1, 2].map(o => v + (g.index ? g.index.getX(k + o) : k + o)); if (flip) t.reverse(); I[i++] = t[0]; I[i++] = t[1]; I[i++] = t[2]; }
    v += p.count;
  }
  const out = new T.BufferGeometry();
  out.setAttribute('position', new T.BufferAttribute(P, 3)); out.setAttribute('normal', new T.BufferAttribute(Q, 3)); out.setAttribute('color', new T.BufferAttribute(C, 3)); out.setIndex(new T.BufferAttribute(I, 1));
  return out;
};
const SPH = new T.SphereGeometry(1, 18, 13), LOW = new T.SphereGeometry(1, 10, 8), DOME = new T.SphereGeometry(1, 24, 10, 0, PI * 2, 0, PI / 2);
const mtx = (p, s = [1, 1, 1], r = [0, 0, 0]) => new T.Matrix4().compose(new T.Vector3(...p), new T.Quaternion().setFromEuler(new T.Euler(...r)), new T.Vector3(...s));
const rbox = (w, h, d, r = .06) => { // box with rounded edges
  const g = new T.BoxGeometry(1, 1, 1, 6, 6, 6), p = g.attributes.position, n = g.attributes.normal, a = new T.Vector3(), b = new T.Vector3(), H = new T.Vector3(w / 2, h / 2, d / 2);
  for (let i = 0; i < p.count; i++) {
    a.fromBufferAttribute(p, i).multiplyScalar(2).multiply(H); b.set(max(-H.x + r, min(H.x - r, a.x)), max(-H.y + r, min(H.y - r, a.y)), max(-H.z + r, min(H.z - r, a.z)));
    a.sub(b); if (a.lengthSq() < 1e-9) a.fromBufferAttribute(n, i); a.normalize(); n.setXYZ(i, a.x, a.y, a.z); b.addScaledVector(a, r); p.setXYZ(i, b.x, b.y, b.z);
  }
  return g;
};
class Kit {
  constructor() { this.parts = {}; this.pivots = {}; this.mats = {}; this.at = 'body'; }
  part(name, pivot = [0, 0, 0], mat = 'body') { this.at = name; if (!this.parts[name]) { this.parts[name] = []; this.pivots[name] = pivot; this.mats[name] = mat; } return this; }
  add(g, c, p = [0, 0, 0], s, r) { if (!this.parts[this.at]) this.part(this.at); const o = this.pivots[this.at]; this.parts[this.at].push({g, c, m: mtx([p[0] - o[0], p[1] - o[1], p[2] - o[2]], s, r)}); return this; }
  ball(c, x, y, z, a, b = a, d = a, r) { return this.add(SPH, c, [x, y, z], [a, b, d], r); }
  bit(c, x, y, z, a, b = a, d = a, r) { return this.add(LOW, c, [x, y, z], [a, b, d], r); }
  dome(c, x, y, z, a, b = a, d = a, r) { return this.add(DOME, c, [x, y, z], [a, b, d], r); }
  cyl(c, x, y, z, a, b, h, r, n = 16) { return this.add(new T.CylinderGeometry(a, b, h, n), c, [x, y, z], [1, 1, 1], r); }
  box(c, x, y, z, w, h, d, r, e) { return this.add(rbox(w, h, d, e), c, [x, y, z], [1, 1, 1], r); }
  ring(c, x, y, z, R, t, r, arc = PI * 2) { return this.add(new T.TorusGeometry(R, t, 10, 28, arc), c, [x, y, z], [1, 1, 1], r); }
  tube(c, pts, t, end) { this.add(new T.TubeGeometry(new T.CatmullRomCurve3(pts.map(p => new T.Vector3(...p))), 18, t, 9), c); const a = pts[0], b = pts[pts.length - 1]; this.bit(c, ...a, t); return this.bit(end || c, ...b, end ? t * 1.5 : t); }
  lathe(c, pts, y = 0, s = 1) { return this.add(new T.LatheGeometry(pts.map(p => new T.Vector2(...p)), 28), c, [0, y, 0], [s, s, s]); }
  eyes(x, y, z, r = .06, turn = .25) { for (const s of [-1, 1]) { this.ball('#22101f', s * x, y, z, r, r * 1.2, r * .55, [0, s * turn, 0]); this.bit('#ffffff', s * x - r * .25, y + r * .5, z + r * .5, r * .32); } return this; }
  cheeks(x, y, z, c = '#ff7d72') { for (const s of [-1, 1]) this.ball(c, s * x, y, z, .055, .035, .02, [0, s * .5, 0]); return this; }
  smile(y, z, w = .06) { return this.add(new T.TorusGeometry(w, .012, 6, 12, PI), '#22101f', [0, y, z], [1, .8, 1], [0, 0, PI]); }
  build() { const g = new T.Group(); g.userData.parts = {}; for (const n in this.parts) { const m = new T.Mesh(N.merge(this.parts[n]), MAT[this.mats[n]]); m.position.set(...this.pivots[n]); m.name = n; g.add(m); g.userData.parts[n] = m; } return g; }
}

/* ---------- the creatures: about one unit tall, facing +z ---------- */
const petals = (k, c, x, y, z, r, tilt = 0) => { for (let i = 0; i < 5; i++) { const a = i / 5 * PI * 2; k.bit(c, x + cos(a) * r, y + sin(a) * r * cos(tilt), z + sin(a) * r * sin(tilt), r * .62, r * .62, r * .4); } k.bit('#ffd23f', x, y, z + r * .2, r * .45); };
const ART = {
  snailbox(k, g) {
    k.ball('#f6d3a0', 0, .1, .06, .3, .11, .62).ball('#f9ddb2', 0, .3, .5, .17, .24, .16).ball('#f9ddb2', 0, .46, .54, .19, .17, .17);
    for (const s of [-1, 1]) { k.tube('#f6d3a0', [[s * .08, .56, .52], [s * .13, .7, .56], [s * .15, .8, .6]], .025); k.ball('#ffffff', s * .15, .84, .61, .07); k.ball('#22101f', s * .15, .845, .66, .042, .05, .03); }
    k.smile(.43, .71, .045).cheeks(.13, .43, .67);
    const c = g ? '#c9283c' : '#e5403c', d = g ? '#ffd23f' : '#a8232f', h = g ? .84 : .66;
    k.box(c, 0, .18 + h / 2, -.16, .58, h, .56, [0, 0, 0], .1).box(d, 0, .2, -.16, .64, .1, .62, [0, 0, 0], .04).box(d, 0, .16 + h, -.16, .64, .08, .62, [0, 0, 0], .04);
    for (const s of [-1, 1]) { k.box('#3a1220', s * .29, h * .78, -.16, .03, .055, .34, [0, 0, 0], .012).box('#fff6e8', s * .295, h * .48, -.16, .02, .2, .3, [0, 0, 0], .01); }
    k.box('#fff6e8', .04, .25 + h, -.12, .3, .2, .03, [-.2, .2, .12], .012).box('#7fb2d6', .06, .25 + h, -.1, .12, .05, .03, [-.2, .2, .12], .01);
    if (g) { k.cyl('#7a4a2a', .36, .78, -.1, .018, .018, .5).box('#ffd23f', .36, .97, -.21, .03, .16, .24, [0, 0, 0], .012); k.dome('#24489a', 0, .58, .53, .2, .12, .2).cyl('#1a3170', 0, .585, .6, .2, .2, .025).ball('#ffd23f', 0, .64, .72, .035); }
  },
  kettlit(k, g) {
    const c = g ? '#c9853a' : '#4fb9c9', d = g ? '#8c4f1e' : '#24788d';
    k.lathe(c, [[0, 0], [.26, .02], [.4, .16], [.44, .34], [.38, .54], [.24, .66], [0, .68]], .1).lathe(d, [[0, 0], [.27, 0], [.25, .06], [.1, .12], [0, .13]], .72).ball('#ffd23f', 0, .9, 0, .07);
    k.tube(c, [[.36, .34, 0], [.56, .42, .02], [.62, .6, .04], [.72, .68, .05]], .075).ring(d, .74, .69, .05, .07, .025, [0, PI / 2, .6]);
    k.add(new T.TorusGeometry(.36, .035, 8, 24, PI), d, [0, .74, 0], [1, .95, 1]);
    for (const s of [-1, 1]) k.ball(d, s * .2, .06, .1, .12, .07, .15);
    k.eyes(.15, .5, .37, .062).smile(.4, .415).cheeks(.26, .4, .335).tube(c, [[-.4, .36, .1], [-.55, .3, .2], [-.52, .24, .28]], .045);
    if (g) { k.ring('#ffd23f', 0, .27, 0, .43, .03, [PI / 2, 0, 0]).ring('#ffd23f', 0, .7, 0, .27, .025, [PI / 2, 0, 0]).lathe('#8c4f1e', [[0, 0], [.2, 0], [.22, .1], [.12, .14], [.1, .3], [.16, .34], [0, .36]], .85); k.ball('#ff8a3d', 0, 1.28, 0, .1, .16, .1).ball('#ffd23f', 0, 1.27, .04, .06, .1, .06).tube(c, [[-.36, .34, -.05], [-.56, .5, -.02], [-.66, .7, 0]], .06); }
    k.part('puff', [.8, .8, .05], 'glass').bit('#ffffff', .8, .82, .05, .09).bit('#ffffff', .88, .96, .05, .12).bit('#ffffff', .8, 1.12, .05, .08);
  },
  tilecat(k, g) {
    const c = '#e8794f', d = '#b8452e', e = '#f6b48e';
    k.ball(c, 0, .33, -.05, .3, .34, .32).ball(e, 0, .3, .12, .2, .25, .18).ball(c, 0, .82, .06, .34, .28, .29).ball(e, 0, .74, .27, .15, .1, .1);
    for (const s of [-1, 1]) { k.cyl(c, s * .2, 1.1, .03, .0, .12, .24, [0, 0, -s * .25], 10).cyl(d, s * .2, 1.085, .06, .0, .07, .17, [0, 0, -s * .25], 8).ball(c, s * .15, .09, .24, .1, .09, .14); for (let i = 0; i < 2; i++) k.tube('#7a2a1e', [[s * .16, .75 - i * .05, .33], [s * .4, .77 - i * .1, .3]], .008); }
    for (let r = 0; r < 4; r++) for (let i = -2; i <= 2; i++) { const a = PI + i * .42, y = .16 + r * .13, q = .3 * sqrt(max(.1, 1 - ((y - .33) / .36) ** 2)); k.add(DOME, (r + i) & 1 ? d : '#cf5c3c', [sin(a) * q, y, -.05 + cos(a) * q], [.075, .06, .1], [.5, a, 0]); }
    for (let i = -1; i <= 1; i++) k.add(DOME, d, [i * .11, 1.04 - Math.abs(i) * .03, .14], [.055, .05, .12], [.5, 0, 0]);
    k.eyes(.14, .85, .32, .062).bit('#7a2a1e', 0, .79, .37, .03, .02, .02).smile(.75, .36, .035).cheeks(.24, .76, .27);
    if (g) { k.box('#fff0dd', 0, 1.24, -.04, .24, .34, .24, [0, 0, 0], .03).box(d, 0, 1.42, -.04, .32, .08, .32, [0, 0, 0], .03).box('#5b2015', 0, 1.47, -.04, .16, .02, .16, [0, 0, 0], .005); for (const s of [-1, 1]) k.box('#3f63c9', s * .33, .5, .02, .12, .3, .36, [0, 0, s * .5], .04); k.part('puff', [0, 1.5, 0], 'glass').bit('#ffffff', 0, 1.6, -.04, .1).bit('#ffffff', .08, 1.76, -.04, .13).bit('#ffffff', -.02, 1.95, -.04, .09); }
    k.part('tail', [0, .2, -.32]).tube(d, [[0, .18, -.3], [.22, .16, -.5], [.36, .38, -.52], [.28, .62, -.46], [.36, .76, -.42]], .055, e);
  },
  brolly(k, g) {
    const a = g ? '#0f8c84' : '#3f63c9', b = g ? '#ffd23f' : '#7f9cf0', R = g ? .74 : .6;
    k.ball('#59445f', 0, .5, 0, .24, .25, .22).ball('#8d7393', 0, .45, .1, .16, .16, .14).eyes(.095, .56, .195, .052).smile(.46, .235, .035).cheeks(.16, .48, .18);
    for (const s of [-1, 1]) { k.cyl('#59445f', s * .13, .77, 0, .0, .07, .16, [0, 0, -s * .2], 8); k.bit('#fff', s * .03, .43, .235, .016, .028, .01); }
    k.cyl('#e8c27a', 0, .8, -.02, .02, .02, .62).tube('#e8c27a', [[0, .3, -.06], [0, .12, -.06], [.04, .04, -.06], [.12, .05, -.06], [.14, .13, -.06]], .028);
    k.part('thin', [0, 1, 0], 'thin');
    const n = 8; for (let i = 0; i < n; i++) k.add(new T.SphereGeometry(1, 5, 8, i / n * PI * 2, PI * 2 / n, 0, PI * .46), i & 1 ? b : a, [0, .74, 0], [R, .42, R]);
    for (let i = 0; i < n; i++) { const t = i / n * PI * 2; k.bit('#fff4dc', -cos(t) * R, .79, sin(t) * R, .028); }
    k.cyl('#fff4dc', 0, 1.2, 0, .0, .03, .12);
    for (const s of [-1, 1]) k.part(s < 0 ? 'wingL' : 'wingR', [s * .18, .52, -.02], 'thin').add(new T.CircleGeometry(.36, 12, 0, PI), '#7c5f84', [s * .22, .5, -.03], [s, .8, 1], [0, 0, -.35 * s]);
    if (g) { k.part('halo', [0, .3, 0], 'glass').ring('#bfe9ff', 0, .3, 0, .5, .03, [PI / 2 + .1, 0, 0]).ring('#bfe9ff', 0, .16, 0, .34, .025, [PI / 2 - .12, 0, 0]); }
  },
  mossum(k, g) {
    const m = ['#5da24c', '#6fb558', '#4b8c41', '#83c667'];
    k.ball('#f3dfcb', 0, .3, 0, .34, .27, .42).ball('#fff3e6', 0, .42, .4, .25, .22, .24).ball('#fff3e6', 0, .36, .6, .13, .1, .12).ball('#e2566a', 0, .39, .72, .045, .035, .035);
    for (let i = 0; i < 46; i++) { const u = i / 46, a = i * 2.4, y = .3 + u * .3, q = sqrt(1 - (u * .95) ** 2) * .36; k.bit(m[i % 4], sin(a) * q, y + .02, -.05 + cos(a) * q * 1.12, .085 + (i % 3) * .012, .07, .09); }
    for (const s of [-1, 1]) { k.ball('#59445f', s * .2, .62, .34, .1, .1, .05).ball('#f0a0a4', s * .2, .615, .37, .06, .06, .03).ball('#e8b7a4', s * .2, .06, .26, .08, .07, .11).ball('#e8b7a4', s * .22, .06, -.24, .08, .07, .11); }
    k.eyes(.115, .46, .6, .048).smile(.3, .71, .03).cheeks(.19, .38, .56);
    if (g) { petals(k, '#ffffff', .1, .76, .05, .085, -1); petals(k, '#ff8fb8', -.18, .72, -.1, .1, -1); petals(k, '#fff0a0', .2, .68, -.22, .08, -1); petals(k, '#c79bff', -.02, .74, -.3, .09, -1); petals(k, '#ff8fb8', -.24, .74, .32, .06, -.3); for (const s of [-1, 1]) k.add(SPH, '#83c667', [s * .1, .84, -.08], [.03, .16, .06], [0, 0, s * .5]); }
    k.part('tail', [0, .25, -.4]).tube('#eda2a0', [[0, .24, -.38], [.05, .2, -.62], [.26, .3, -.74], [.36, .5, -.66], [.27, .58, -.56]], .045);
  },
  acornel(k, g) {
    k.lathe('#d58c48', [[0, 0], [.12, .05], [.3, .22], [.38, .42], [.36, .6], [0, .62]], .06).dome('#8a4a2a', 0, .62, 0, .46, .34, .46).cyl('#6b3520', 0, .61, 0, .46, .4, .07, [0, 0, 0], 28);
    for (let r = 0; r < 4; r++) { const n = 16 - r * 4; for (let i = 0; i < n; i++) { const a = (i + r * .5) / n * PI * 2, q = [.44, .37, .26, .13][r]; k.bit(r & 1 ? '#a35c36' : '#7c4126', sin(a) * q, .69 + [0, .1, .18, .24][r], cos(a) * q, .06, .035, .06); } }
    k.tube('#6b3520', [[0, .94, 0], [.02, 1.04, 0], [.09, 1.12, .02]], .035);
    for (const s of [-1, 1]) { k.ball('#6b3520', s * .15, .05, .08, .1, .06, .14).tube('#d58c48', s > 0 ? [[.35, .42, .05], [.5, .5, .15], [.36, .62, .32]] : [[-.35, .42, .05], [-.5, .32, .1], [-.47, .2, .16]], .045, '#fff4e2'); k.ball('#6b3520', s * .09, .335, .345, .1, .035, .05, [0, 0, s * .35]); k.box('#4b2415', s * .14, .555, .34, .1, .022, .03, [0, 0, -s * .2], .008); }
    k.eyes(.14, .47, .335, .055).bit('#c26a3a', 0, .4, .385, .035);
    if (g) { for (const s of [-1, 1]) { k.dome('#ffd23f', s * .4, .47, 0, .14, .08, .14); for (let i = -1; i <= 1; i++) k.cyl('#ffd23f', s * .47, .42, i * .07, .015, .02, .1); } k.box('#c8323c', 0, .28, .27, .5, .07, .06, [0, 0, .6], .02).cyl('#ffd23f', .1, .22, .3, .055, .055, .03, [PI / 2, 0, 0], 5); k.part('thin', [0, .6, -.3], 'thin'); for (let i = -2; i <= 2; i++) k.add(SPH, i & 1 ? '#4aa564' : '#2f8450', [i * .14, .32 - Math.abs(i) * .03, -.4], [.12, .34, .03], [.15, 0, i * .16]); }
  },
  bumbell(k, g) {
    const bell = (x, y, z, s) => { const o = new T.LatheGeometry([[.4, 0], [.42, .03], [.33, .14], [.29, .3], [.24, .5], [.14, .6], [0, .62]].map(p => new T.Vector2(...p)), 28); k.add(o, '#ffc92e', [x, y, z], [s, s, s]).add(new T.TorusGeometry(.405, .03, 8, 28), '#d8901c', [x, y + .02 * s, z], [s, s, s], [PI / 2, 0, 0]).add(new T.CylinderGeometry(.305, .335, .1, 28), '#3a1a30', [x, y + .22 * s, z], [s, s, s]).ball('#3a1a30', x, y - .01 * s, z, .09 * s); };
    bell(0, .3, 0, 1); k.eyes(.12, .68, .235, .05).smile(.6, .278, .04).cheeks(.2, .61, .21);
    for (const s of [-1, 1]) k.tube('#3a1a30', [[s * .06, .9, .06], [s * .1, 1.03, .1], [s * .18, 1.08, .15]], .016, '#ffd23f');
    if (g) { bell(-.52, .16, -.08, .6); bell(.52, .16, -.08, .6); k.tube('#a8641c', [[-.52, .52, -.08], [-.3, .74, -.14], [0, .84, -.12], [.3, .74, -.14], [.52, .52, -.08]], .03); }
    for (const s of [-1, 1]) { k.part(s < 0 ? 'wingL' : 'wingR', [s * .16, .66, -.16], 'glass').add(SPH, '#e9fbff', [s * .46, .86, -.24], [.34, .2, .015], [0, s * .25, s * .45]).add(SPH, '#e9fbff', [s * .38, .6, -.24], [.22, .13, .015], [0, s * .25, -s * .2]); }
  },
  toadle(k, g) {
    const c = g ? '#3f9c86' : '#5fb58c', d = '#2f7a62';
    k.ball(c, 0, .27, 0, .4, .27, .34).ball('#d9f0c4', 0, .22, .13, .31, .2, .24);
    for (const s of [-1, 1]) { k.ball(c, s * .19, .5, .18, .12, .12, .11).ball('#fff8d8', s * .19, .52, .25, .085, .085, .06).ball('#22101f', s * .19, .52, .3, .05, .055, .03).bit('#fff', s * .19 - .02, .545, .325, .016); k.ball(d, s * .32, .08, .18, .11, .07, .17).ball(d, s * .37, .16, -.1, .13, .16, .2); }
    k.tube('#1d4c3e', [[-.22, .33, .3], [-.1, .28, .37], [0, .27, .385], [.1, .28, .37], [.22, .33, .3]], .014).cheeks(.29, .3, .27);
    const cap = (x, y, z, R, col) => { k.cyl('#fff2df', x, y - R * .3, z, R * .36, R * .44, R * .8).dome(col, x, y, z, R, R * .72, R).add(SPH, '#f8d9c4', [x, y, z], [R * .97, R * .1, R * .97]); for (let i = 0; i < 7; i++) { const a = i * 2.4, q = .25 + i * .1; k.bit('#fff6ea', x + sin(a) * R * q, y + R * .72 * sqrt(1 - q * q), z + cos(a) * R * q, R * .13, R * .06, R * .13); } };
    cap(0, .68, -.05, g ? .5 : .44, '#d9356b'); if (g) { cap(.42, .6, -.26, .22, '#e8693a'); cap(-.42, .54, -.24, .18, '#8a4fc4'); k.cyl('#ffd23f', 0, 1.06, -.05, .15, .12, .1, [0, 0, 0], 20); for (let i = 0; i < 6; i++) { const a = i / 6 * PI * 2; k.cyl('#ffd23f', sin(a) * .14, 1.15, -.05 + cos(a) * .14, 0, .035, .1, [0, 0, 0], 6); } }
  },
  puddlop(k, g) {
    const c = g ? '#2f8fe0' : '#4fb0ec';
    k.lathe(c, [[0, 0], [.22, .02], [.38, .14], [.41, .3], [.34, .48], [.2, .66], [.09, .82], [0, .95]], .04).ball('#a9dcfb', -.19, .5, .22, .05, .1, .03, [0, -.6, .3]).ball('#d5effd', 0, .2, .2, .25, .13, .2);
    k.eyes(.14, .4, .345, .058).smile(.29, .4, .05).cheeks(.25, .31, .31);
    for (const s of [-1, 1]) k.ball(c, s * .42, .28, .08, .1, .06, .07, [0, 0, s * .5]).ball(c, s * .16, .05, .14, .11, .06, .13);
    k.tube('#3c8a3f', [[0, .96, 0], [.02, 1.04, 0], [.08, 1.1, .02]], .02).ball('#6cbc55', .2, 1.13, .03, .16, .03, .09, [0, 0, .15]);
    if (g) { k.ball('#4c9a4a', 0, .04, 0, .62, .035, .62).ball('#75bf5a', 0, .055, 0, .56, .035, .56).ball('#6cbc55', -.14, 1.1, .02, .16, .03, .09, [0, 0, -.3]); petals(k, '#ff8fb8', .02, 1.2, .02, .1, -.9); k.part('halo', [0, .75, 0], 'glass'); for (let i = 0; i < 9; i++) { const a = i / 9 * PI * 2; k.ball('#9fdcff', sin(a) * .5, .78 + (i % 3) * .07, cos(a) * .5, .05, .075, .05); } }
  },
  reedle(k, g) {
    const c = g ? '#5fa7a0' : '#8fc9ba', d = '#4a8a80';
    k.ball(c, 0, .56, -.05, .22, .22, .34).ball('#e6f5ec', 0, .5, .06, .16, .16, .22).tube(c, [[0, .62, .16], [0, .8, .3], [0, .98, .22], [0, 1.12, .24]], .075).ball(c, 0, 1.17, .27, .15, .14, .17).cyl('#ffab2e', 0, 1.14, .57, 0, .055, .36, [PI / 2, 0, 0], 10);
    for (const s of [-1, 1]) { k.tube('#d97a35', [[s * .09, .4, 0], [s * .1, .22, -.03], [s * .1, .03, .01]], .02).ball('#d97a35', s * .1, .02, .07, .06, .018, .1); k.ball(d, s * .2, .58, -.1, .05, .15, .28, [.25, 0, 0]); k.ball('#22101f', s * .115, 1.2, .37, .035, .045, .03, [0, s * .7, 0]).bit('#fff', s * .115, 1.22, .395, .012); }
    k.cheeks(.12, 1.12, .36);
    const reed = (x, y, z, a, b, h) => { const e = [x + sin(a) * h, y + cos(a) * h, z + b]; k.tube('#4c9a4a', [[x, y, z], [x + sin(a) * h * .5, y + cos(a) * h * .6, z + b * .4], e], .014).ball('#7a4326', e[0], e[1] + .05, e[2], .045, .11, .045, [b, 0, -a]); };
    reed(0, 1.28, .2, .1, -.12, .16); reed(0, .7, -.36, .3, -.2, .2); reed(0, .7, -.34, -.35, -.16, .16);
    if (g) { reed(-.03, 1.28, .2, -.5, -.14, .2); reed(.03, 1.28, .2, .6, -.14, .2); reed(0, .72, -.34, .7, -.2, .34); reed(0, .72, -.34, -.7, -.2, .34); reed(0, .74, -.3, 0, -.3, .42); k.ring('#ffd23f', 0, .92, .24, .1, .022, [PI / 2 + .3, 0, 0]); }
  },
  lampmoth(k, g) {
    const w = g ? '#7a3f9c' : '#a14a8c', e = '#ffd23f';
    k.ball('#4a2440', 0, .28, 0, .13, .22, .13).ring(e, 0, .42, 0, .13, .022, [PI / 2, 0, 0]).ball('#fff0dd', 0, .52, .02, .2, .1, .18);
    for (const s of [-1, 1]) k.tube('#4a2440', [[s * .06, .98, .06], [s * .15, 1.12, .12], [s * .27, 1.14, .16]], .018, e);
    k.part('glow', [0, .7, 0], 'glow').ball('#ffe79a', 0, .75, .03, .24, .26, .22); k.part('face', [0, .7, 0]).eyes(.1, .77, .235, .052).smile(.68, .25, .04).cheeks(.17, .69, .2, '#ff8f6b');
    if (g) { k.part('crown').ring(e, 0, 1.03, .03, .14, .022, [PI / 2, 0, 0]); for (let i = 0; i < 5; i++) { const a = i / 5 * PI * 2; k.cyl('#fff4dc', sin(a) * .14, 1.1, .03 + cos(a) * .14, .022, .022, .12).ball('#ff9a3d', sin(a) * .14, 1.2, .03 + cos(a) * .14, .025, .05, .025); } }
    for (const s of [-1, 1]) { k.part(s < 0 ? 'wingL' : 'wingR', [s * .1, .6, -.05], 'thin').ball(w, s * .46, .84, -.1, .4, .28, .02, [0, s * .2, s * .55]).ball(w, s * .38, .4, -.1, .28, .2, .02, [0, s * .2, -s * .5]).ball(e, s * .56, .9, -.075, .12, .12, .02, [0, s * .2, 0]).ball('#ff8f6b', s * .56, .9, -.06, .06, .06, .02, [0, s * .2, 0]).ball('#ff8f6b', s * .42, .38, -.075, .07, .07, .02, [0, s * .2, 0]); if (g) k.ball(e, s * .76, 1.0, -.07, .05, .05, .02).ball(e, s * .3, .24, -.07, .05, .05, .02).tube(w, [[s * .3, .24, -.1], [s * .38, .02, -.1], [s * .3, -.12, -.1]], .025, e); }
  },
  moonkoi(k, g) {
    const a = g ? '#3a3f86' : '#fffaf2', b = g ? '#ffcf4a' : '#ff6a4a';
    k.ball(a, 0, .5, 0, .27, .29, .5).ball(b, .02, .69, .08, .2, .12, .2).ball(b, -.03, .69, -.26, .16, .1, .14).ball(g ? '#6a70c4' : '#f3e4ea', 0, .36, .06, .2, .16, .38);
    k.eyes(.17, .54, .39, .055, .5).smile(.42, .475, .04).cheeks(.2, .44, .39);
    k.add(new T.TorusGeometry(.085, .032, 8, 18, PI * 1.3), '#ffd23f', [0, .71, .33], [1, 1, .7], [-.9, 0, 1.2]);
    for (const s of [-1, 1]) k.tube(a, [[s * .1, .4, .47], [s * .2, .34, .52], [s * .26, .26, .5]], .014);
    k.add(SPH, b, [0, .86, -.08], [.03, .19, .24], [-.5, 0, 0]);
    k.part('tail', [0, .5, -.45], 'thin').ball(b, 0, .66, -.68, .03, .13, .3, [.7, 0, 0]).ball(b, 0, .36, -.68, .03, .12, .28, [-.7, 0, 0]).ball(a, 0, .51, -.52, .09, .1, .14);
    for (const s of [-1, 1]) k.part(s < 0 ? 'wingL' : 'wingR', [s * .22, .42, .12], 'thin').ball(b, s * .42, .34, .04, .24, .025, .13, [0, s * .4, -s * .4]);
    if (g) { k.part('halo', [0, .56, 0], 'glow').ring('#ffe28a', 0, .56, -.05, .66, .022, [.25, 0, 0]).ball('#ffe28a', .62, .72, -.02, .06).ball('#ffe28a', -.6, .38, -.08, .045); }
  }
};
const FLY = {brolly: .28, bumbell: .3, lampmoth: .3, moonkoi: .35}, made = {};
N.model = (id, f = 0) => {
  const key = id + f; if (!made[key]) { const k = new Kit(); ART[id](k, f); made[key] = k.build(); const b = new T.Box3().setFromObject(made[key]); made[key].userData.h = b.max.y; }
  const src = made[key], g = new T.Group(), parts = {}; for (const c of src.children) { const m = new T.Mesh(c.geometry, c.material); m.position.copy(c.position); m.name = c.name; parts[c.name] = m; g.add(m); }
  const out = new T.Group(); out.add(g); g.scale.setScalar(f ? 1.22 : 1); out.userData = {parts, inner: g, fly: FLY[id] || 0, h: src.userData.h * (f ? 1.22 : 1) + (FLY[id] || 0), seed: random() * 9}; return out;
};
N.animate = (m, t, o = {}) => { // idle movement; t in seconds
  const u = m.userData, p = u.parts, s = t + u.seed, g = u.inner, base = g.userData.k || (g.userData.k = g.scale.x);
  if (N.calm) { g.position.y = u.fly; return; }
  if (u.fly) { g.position.y = u.fly + sin(s * 2.2) * .06; g.rotation.z = sin(s * 1.6) * .05; } else { const q = sin(s * 2.6) * .025; g.scale.set(base * (1 - q * .6), base * (1 + q), base * (1 - q * .6)); g.position.y = o.hop ? Math.abs(sin(s * 5)) * .14 : 0; }
  const flap = u.fly && p.wingL ? sin(s * (p.glow ? 9 : 16)) * .5 : 0; if (p.wingL) { p.wingL.rotation.y = flap; p.wingR.rotation.y = -flap; }
  if (p.tail) p.tail.rotation.y = sin(s * 2.4) * .3; if (p.halo) p.halo.rotation.y = s * .8; if (p.puff) { p.puff.position.y += 0; p.puff.scale.setScalar(.85 + .2 * sin(s * 1.8)); }
};

/* ---------- the player ---------- */
N.walker = () => {
  const k = new Kit(), skin = '#c98a62', coat = '#ff7a45', ink = '#22404f', hair = '#3a2218', teal = '#13898a';
  k.lathe(coat, [[0, 0], [.2, 0], [.235, .06], [.225, .24], [.19, .4], [.1, .47], [0, .48]], .56).cyl('#ffffff', 0, .59, 0, .232, .222, .06, [0, 0, 0], 24).box('#fff4e2', 0, .78, .2, .07, .36, .05, [-.16, 0, 0], .02).ring(teal, 0, 1.03, 0, .1, .045, [PI / 2, 0, 0]);
  k.box(teal, 0, .82, -.25, .34, .4, .2, [.06, 0, 0], .09).box('#ffd23f', 0, .74, -.36, .22, .17, .06, [.06, 0, 0], .03).box('#0c6a70', 0, 1.0, -.25, .3, .08, .19, [.06, 0, 0], .035); for (const s of [-1, 1]) k.tube(teal, [[s * .12, 1.02, -.16], [s * .15, 1.0, .06], [s * .16, .84, .2], [s * .17, .7, .12]], .024);
  k.ball(skin, 0, 1.3, .01, .235, .23, .22).ball(hair, 0, 1.32, -.05, .25, .235, .22).ball(hair, 0, 1.18, -.13, .19, .14, .13).eyes(.088, 1.29, .205, .036, .3).smile(1.215, .212, .035).cheeks(.15, 1.23, .18, '#f08a6a'); for (const s of [-1, 1]) k.ball(skin, s * .235, 1.28, 0, .04, .055, .035).ball(hair, s * .19, 1.35, .1, .06, .09, .07);
  k.dome(teal, 0, 1.37, -.02, .262, .2, .255).add(SPH, '#0c6a70', [0, 1.385, .2], [.2, .025, .17], [.16, 0, 0]).add(SPH, '#fff4e2', [0, 1.46, .185], [.07, .055, .03], [-.5, 0, 0]).bit('#ffd23f', 0, 1.575, -.02, .035);
  for (const s of [-1, 1]) { k.part(s < 0 ? 'armL' : 'armR', [s * .2, .98, 0]).tube(coat, [[s * .19, .97, 0], [s * .27, .84, .01], [s * .29, .7, .04]], .068).ball('#ffffff', s * .292, .665, .045, .062, .035, .062).ball(skin, s * .295, .62, .05, .058); k.part(s < 0 ? 'legL' : 'legR', [s * .1, .6, 0]).tube(ink, [[s * .1, .56, 0], [s * .105, .34, .01], [s * .105, .16, 0]], .085).ball('#ffffff', s * .105, .07, .05, .09, .07, .15).ball(coat, s * .105, .1, .07, .07, .05, .1); }
  return k.build();
};
N.stride = (g, t, v) => { const p = g.userData.parts, a = v ? sin(t * 9) * .75 : 0; p.legL.rotation.x = a; p.legR.rotation.x = -a; p.armL.rotation.x = -a * .8; p.armR.rotation.x = a * .8; g.children[0].position.y = v ? Math.abs(sin(t * 9)) * .03 : sin(t * 2) * .008; };

/* ---------- orbs, stops, towers, trees ---------- */
N.ORBS = {orb: {name: 'Glow orb', c: '#ff8a3d', d: '#ffd9a0', k: 1}, bright: {name: 'Bright orb', c: '#19a7c9', d: '#c2f4ff', k: 1.5}, grand: {name: 'Grand orb', c: '#7a4fd0', d: '#ffe28a', k: 2}};
N.orb = id => { const {c, d} = N.ORBS[id], k = new Kit(); k.ball(c, 0, 0, 0, 1).ball('#ffffff', -.42, .52, .62, .2, .12, .08, [-.5, -.6, .5]); for (const a of [.62, -.62]) k.add(new T.TorusGeometry(.985, .075, 10, 48), d, [0, 0, 0], [1, 1, 1], [PI / 2, a, 0]); for (const s of [-1, 1]) k.add(SPH, '#ffffff', [0, 0, s * .86], [.3, .3, .24]).add(SPH, d, [0, 0, s * .99], [.18, .18, .14]); return k.build(); };
N.stop = () => {
  const k = new Kit(); k.cyl('#eef7fb', 0, .15, 0, 1.5, 1.8, .3).cyl('#ffffff', 0, 4, 0, .22, .3, 8);
  const g = k.build(); const mk = (c, d) => { const q = new Kit(); q.part('gem'); q.add(new T.OctahedronGeometry(1.7), c).add(new T.TorusGeometry(2.4, .2, 8, 32), d); q.part('disc'); q.add(new T.TorusGeometry(3, .34, 10, 40), c).add(new T.CylinderGeometry(2.6, 2.6, .24, 36), d, [0, 0, 0], [1, 1, 1], [PI / 2, 0, 0]).add(new T.OctahedronGeometry(1.2), c, [0, 0, 0], [1, 1, .4]); return q; };
  const a = mk('#12b5d6', '#c8f6ff').build(), b = mk('#e0508c', '#ffd3e4').build(); for (const h of [a, b]) { h.position.y = 10; g.add(h); } g.userData.a = a; g.userData.b = b; return g;
};
N.tower = c => {
  const k = new Kit(); k.cyl('#dfe9ef', 0, .5, 0, 7, 8, 1, [0, 0, 0], 8).cyl(c, 0, 1.2, 0, 5.6, 6.2, .5, [0, 0, 0], 8);
  for (let i = 0; i < 4; i++) { const a = i / 4 * PI * 2 + PI / 4; k.add(rbox(.9, 15, .9, .3), '#ffffff', [sin(a) * 3.6, 8.4, cos(a) * 3.6], [1, 1, 1], [cos(a) * .12, 0, -sin(a) * .12]); }
  k.cyl(c, 0, 8, 0, 3.4, 3.8, .7, [0, 0, 0], 8).cyl('#ffffff', 0, 15.6, 0, 5, 3, 1.2, [0, 0, 0], 8).cyl(c, 0, 16.4, 0, 5.4, 5, .5, [0, 0, 0], 8); k.part('ring', [0, 11.6, 0]).ring(c, 0, 11.6, 0, 5.2, .32, [PI / 2, 0, 0]); return k.build();
};
N.egg = c => { const k = new Kit(); k.lathe('#fff3dc', [[0, 0], [.45, .06], [.72, .4], [.76, .75], [.6, 1.25], [.32, 1.62], [0, 1.74]]); for (let i = 0; i < 7; i++) { const a = i * 2.4, y = .35 + i * .15, q = .76 - Math.abs(y - .7) * .32; k.bit(c, sin(a) * q, y, cos(a) * q, .17, .17, .12, [0, a, 0]); } return k.build(); };
N.treeKit = kind => { const l = [], p = (g, c, q, s, r) => l.push({g, c, m: mtx(q, s, r)}); const S6 = new T.IcosahedronGeometry(1, 1), C = new T.ConeGeometry(1, 1, 8), Y = new T.CylinderGeometry(.6, 1, 1, 7);
  if (kind === 0) { p(Y, '#8a5a3a', [0, 1.4, 0], [.5, 2.8, .5]); p(S6, '#3f9a55', [0, 4.6, 0], [2.6, 2.4, 2.6]); p(S6, '#57b565', [-.7, 5.6, .4], [1.8, 1.6, 1.8]); p(S6, '#7fcf7c', [-.9, 6.3, .5], [1, .8, 1]); }
  else if (kind === 1) { p(Y, '#7a4c32', [0, .9, 0], [.45, 1.8, .45]); p(C, '#2f8a5a', [0, 3.2, 0], [2.3, 3.6, 2.3]); p(C, '#3c9e64', [0, 5, 0], [1.8, 3, 1.8]); p(C, '#55b873', [0, 6.7, 0], [1.2, 2.4, 1.2]); }
  else { p(S6, '#4aa85c', [0, .7, 0], [1.4, 1, 1.4]); p(S6, '#6cc472', [.7, .9, .4], [.9, .7, .9]); p(S6, '#ff9ab8', [-.4, 1.5, .5], [.22, .22, .22]); p(S6, '#ff9ab8', [.5, 1.5, .7], [.2, .2, .2]); }
  return N.merge(l); };
N.Kit = Kit; N.mtx = mtx; N.rbox = rbox;
}
