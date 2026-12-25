// Creature data and every 3D model in the game, built from simple shapes and merged into a few meshes each.
const N = window.N = {};
{
const T = THREE, {PI, sin, cos, sqrt, floor, max, min, random} = Math;

/* ---------- types: each one is strong against two others and weak to two ---------- */
N.TYPES = {
  stone: {name: 'Stone', c: '#a9855f', beats: ['wind', 'water']},
  wind: {name: 'Wind', c: '#6f8fe0', beats: ['leaf', 'ember']},
  leaf: {name: 'Leaf', c: '#4aa564', beats: ['water', 'stone']},
  water: {name: 'Water', c: '#2f93d8', beats: ['ember', 'wind']},
  ember: {name: 'Ember', c: '#e8693a', beats: ['stone', 'leaf']}
};

N.strong = t => N.TYPES[t].beats; N.weak = t => Object.keys(N.TYPES).filter(k => N.TYPES[k].beats.includes(t));

/* ---------- species. size: height in metres and weight in kilos for each form; grow: candy for each evolution ---------- */
N.KIN = [
  {id: 'sprole', names: ['Sprole', 'Trowmole', 'Conservamole'], starter: 1, cat: 'Flowerpot', size: [[.4, 4.1], [.8, 19], [1.9, 140]], type: 'leaf', home: 'park', w: 1.6, rate: .32, st: [122, 126, 136], grow: [25, 75], moves: ['Trowel Jab', 'Root Riot'], note: ['Wears a flowerpot so nobody steps on it. It has named the sprout.', 'Digs perfectly straight rows and gets upset if you walk on them.', 'Keeps a summer garden on its back all winter. Please wipe your feet.']},
  {id: 'embear', names: ['Embear', 'Grizzle', 'Bearnace'], starter: 1, cat: 'Stove', size: [[.5, 9.5], [1.2, 72], [2.3, 310]], type: 'ember', home: 'street', w: 1.6, rate: .32, st: [136, 116, 130], grow: [25, 75], moves: ['Cinder Paw', 'Flue Blast'], note: ['The stove in its belly is always lit. Very popular on cold mornings.', 'Makes toast on its tummy and never shares the crusts.', 'When it snores, both chimneys whistle and the snow melts for miles.']},
  {id: 'hippail', names: ['Hippail', 'Hippotub', 'Hippotanker'], starter: 1, cat: 'Bucket', size: [[.4, 12], [1.1, 130], [2.6, 940]], type: 'water', home: 'water', w: 1.6, rate: .32, st: [118, 122, 150], grow: [25, 75], moves: ['Splosh', 'High Tide'], note: ['Climbed into a bucket as a baby and has refused to come out since.', 'Sings in the bath. The bath comes too.', 'Harbours send for it when the tugboats are tired.']},
  {id: 'snailbox', names: ['Snailbox', 'Snailgram'], cat: 'Letterbox', size: [[.9, 41], [1.3, 88]], type: 'stone', home: 'street', w: 10, rate: .5, st: [118, 130, 150], grow: [25], moves: ['Stamp', 'Express Post'], note: ['Carries a postbox for a shell. Every letter inside is addressed to itself.', 'Delivers anywhere in the world, given a few years.']},
  {id: 'kettlit', names: ['Kettlit', 'Samovark'], cat: 'Kettle', size: [[.4, 3.2], [.9, 14]], type: 'ember', home: 'street', w: 10, rate: .5, st: [128, 108, 128], grow: [25], moves: ['Scald', 'Boil Over'], note: ['Whistles when it is happy. Never quite cools down.', 'Keeps a whole street warm in winter and expects to be thanked.']},
  {id: 'tilecat', names: ['Tilecat', 'Chimneow'], cat: 'Rooftop', size: [[.5, 6.5], [1.1, 38]], type: 'stone', home: 'street', w: 7, rate: .4, st: [146, 112, 120], grow: [50], moves: ['Pounce', 'Roof Slide'], note: ['Naps on warm roofs until it looks exactly like one.', 'The smoke is only for show. Probably.']},
  {id: 'brolly', names: ['Brolly', 'Paragale'], cat: 'Umbrella', size: [[.6, 1.1], [1.4, 5.5]], type: 'wind', home: 'street', w: 7, rate: .4, st: [140, 104, 116], grow: [50], moves: ['Gust', 'Downpour'], note: ['Hangs from awnings when closed. Opens at the first drop.', 'Rides storms from town to town and never pays for the train.']},
  {id: 'mossum', names: ['Mossum', 'Blossum'], cat: 'Moss', size: [[.5, 4.8], [.9, 16]], type: 'leaf', home: 'park', w: 10, rate: .5, st: [112, 122, 146], grow: [25], moves: ['Tail Slap', 'Bloom Burst'], note: ['Plays dead so well that moss grew on it.', 'Bees follow it around. It pretends not to notice.']},
  {id: 'acornel', names: ['Acornel', 'Generoak'], cat: 'Acorn', size: [[.4, 2.7], [1.2, 45]], type: 'leaf', home: 'park', w: 9, rate: .45, st: [132, 128, 118], grow: [50], moves: ['Salute', 'Nut Barrage'], note: ['Commands an army of zero. Salutes the squirrels anyway.', 'Promoted for bravery during a very windy autumn.']},
  {id: 'bumbell', names: ['Bumbell', 'Carillobee'], cat: 'Bell', size: [[.4, 3.9], [.8, 27]], type: 'wind', home: 'park', w: 7, rate: .4, st: [150, 100, 108], grow: [50], moves: ['Buzz', 'Grand Chime'], note: ['Rings on the hour, every flower.', 'Plays three notes at once. Knows only one song.']},
  {id: 'toadle', names: ['Toadle', 'Toadlord'], cat: 'Mushroom', size: [[.3, 1.8], [1, 33]], type: 'leaf', home: 'park', w: 6, rate: .38, st: [124, 134, 150], grow: [50], moves: ['Lick', 'Spore Cloud'], note: ['The hat is not a hat. Do not ask about the hat.', 'Rules a kingdom of about four square metres.']},
  {id: 'puddlop', names: ['Puddlop', 'Fountop'], cat: 'Puddle', size: [[.4, 5], [1.1, 60]], type: 'water', home: 'water', w: 11, rate: .5, st: [120, 116, 142], grow: [25], moves: ['Splash', 'Geyser'], note: ['A puddle that decided to come along.', 'Coins thrown at it are kept and never returned.']},
  {id: 'reedle', names: ['Reedle', 'Marshquill'], cat: 'Reed', size: [[.8, 3.4], [1.5, 12]], type: 'water', home: 'water', w: 8, rate: .42, st: [144, 110, 122], grow: [50], moves: ['Peck', 'Reed Storm'], note: ['Stands very still and hopes you count it as a plant.', 'Writes long letters to the tide.']},
  {id: 'lampmoth', names: ['Lampmoth', 'Chandelmoth'], cat: 'Lantern', size: [[.7, .9], [1.6, 7.7]], type: 'ember', home: 'street', w: 2.2, rare: 1, rate: .22, st: [176, 126, 140], grow: [80], moves: ['Flicker', 'Nova'], note: ['Went looking for the light and became it.', 'Ballrooms have been built around it.']},
  {id: 'moonkoi', names: ['Moonkoi', 'Eclipskoi'], cat: 'Moonlight', size: [[.9, 11], [2.1, 64]], type: 'water', home: 'water', w: 2, rare: 1, rate: .2, st: [170, 140, 156], grow: [80], moves: ['Ripple', 'Moon Tide'], note: ['Swims up to the reflection of the moon every night to check on it.', 'Twice a year it blocks out the sun, politely.']}
];
N.kin = id => N.KIN.find(k => k.id === id);
N.FORMS = N.KIN.flatMap(k => k.names.map((n, f) => ({k, f}))); // the field book, in order
N.last = k => k.names.length - 1;
N.stats = (k, f) => k.st.map(v => Math.round(v * (k.starter ? [1, 1.24, 1.55] : [1, 1.38])[f]));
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
  sprole(k, g) { // a mole and its flowerpot
    const c = ['#8a6152', '#7b5348', '#6d4840'][g], e = '#f4dcc3', p = '#ff9aa8', clay = '#dc7a4b', dark = '#b95a32', leaf = ['#6cbc55', '#4aa04e', '#8bd05f'];
    const pot = (x, y, z, s, r = [0, 0, 0]) => { const m = mtx([x, y, z], [s, s, s], r), put = (geo, col, pos = [0, 0, 0], sc, ro) => k.parts[k.at].push({g: geo, c: col, m: m.clone().multiply(mtx(pos, sc, ro))}); put(new T.LatheGeometry([[0, 0], [.33, 0], [.36, .02], [.36, .11], [.33, .13], [.3, .13], [.215, .4], [.19, .42], [.08, .42], [.06, .39], [0, .39]].map(a => new T.Vector2(...a)), 28), clay); put(new T.TorusGeometry(.262, .018, 8, 28), g ? '#fff2df' : dark, [0, .25, 0], [1, 1, 1], [PI / 2, 0, 0]); };
    const leafy = (x, y, z, s, a, tilt = .5, col = leaf[0]) => k.add(SPH, col, [x + sin(a) * s * .75, y + s * .35, z + cos(a) * s * .75], [s * .42, s * .1, s * .8], [-tilt, a, 0]);
    const paw = (s, x, y, z, r, blade) => { k.ball(p, s * x, y, z, r, r * .62, r * 1.05, [.3, 0, 0]); for (let i = -1; i <= 1; i++) blade ? 0 : k.bit('#fff6ea', s * x + i * r * .55, y - r * .12, z + r * 1.05, r * .2, r * .2, r * .4); if (blade) k.add(new T.CylinderGeometry(.001, blade * .42, blade, 4), '#c9d6dd', [s * x, y - blade * .12, z + r + blade * .42], [1, 1, .32], [PI / 2 + .35, 0, 0]).cyl('#ffd23f', s * x, y, z + r * .95, r * .55, r * .55, r * .3, [PI / 2, 0, 0]); };
    if (g < 2) {
      const u = g ? 1.12 : 1, y = g ? .12 : 0; k.ball(c, 0, .32 + y * .6, 0, .31 * u, .32 * u, .28 * u).ball(e, 0, .27 + y * .6, .12, .22 * u, .22 * u, .19 * u).ball(c, 0, .55 + y, .04, .29, .25, .26);
      for (const s of [-1, 1]) { k.ball(p, s * .15 * u, .045, .13, .1, .05, .15); if (!g) paw(s, .31, .33, .16, .1); }
      k.ball(e, 0, .5 + y, .22, .15, .11, .12).ball(p, 0, .545 + y, .345, .062, .052, .05).eyes(.145, .6 + y, .235, .05, .4).smile(.475 + y, .335, .04).cheeks(.22, .52 + y, .21, '#ff8d7a'); for (let i = -1; i < 2; i += 2) k.tube('#5b3a30', [[i * .1, .5 + y, .31], [i * .27, .52 + y, .3]], .006);
      pot(0, .68 + y, .0, g ? 1.02 : .98, [-.1, 0, g ? 0 : .06]);
      if (!g) { k.tube(leaf[1], [[-.02, 1.06, -.04], [-.03, 1.16, -.04], [0, 1.24, -.03]], .022); leafy(0, 1.2, -.03, .2, 1.35, .35); leafy(0, 1.2, -.03, .17, -1.7, .45, leaf[2]); }
      else { for (let i = 0; i < 9; i++) leafy(0, 1.17 + (i % 3) * .03, -.05, .24, i * .7, .3 + (i % 3) * .35, leaf[i % 3]); petals(k, '#fff', .04, 1.36, .06, .075, -.5); for (const s of [-1, 1]) { k.tube(c, [[s * .25, .5, .04], [s * .42, .42, .12], [s * .4, .36, .24]], .075); paw(s, .4, .35, .27, .11, .34); } for (let i = 0; i < 9; i++) leafy(0, .5, .05, .3, -2 + i * .5, -.25, leaf[i % 2]); }
    } else {
      k.ball(c, 0, .47, -.14, .5, .43, .54).ball(e, 0, .36, .2, .34, .28, .3).ball(c, 0, .62, .42, .31, .27, .28).ball(e, 0, .55, .62, .17, .12, .12).ball(p, 0, .6, .745, .07, .06, .055).eyes(.155, .68, .62, .05, .4).smile(.525, .735, .045).cheeks(.24, .59, .59, '#ff8d7a'); for (let i = -1; i < 2; i += 2) { k.box('#4a2f28', i * .15, .765, .64, .12, .026, .04, [0, i * .3, -i * .18], .01); k.ball('#fff2df', i * .11, .48, .68, .1, .045, .05, [0, 0, -i * .45]); }
      pot(0, .8, .36, .86, [.12, 0, 0]); for (let i = 0; i < 6; i++) leafy(0, 1.14, .4, .17, i * 1.05, .5, leaf[i % 3]);
      for (const s of [-1, 1]) { k.ball(c, s * .32, .12, -.42, .17, .14, .2).ball(p, s * .32, .05, -.28, .13, .05, .13).tube(c, [[s * .4, .5, .16], [s * .58, .36, .32], [s * .52, .2, .46]], .115); paw(s, .52, .2, .52, .16, .5); }
      k.cyl(clay, 0, .8, -.32, .47, .4, .16, [0, 0, 0], 28).ring('#fff2df', 0, .88, -.32, .46, .035, [PI / 2, 0, 0]).cyl('#5a3a2a', 0, .875, -.32, .44, .44, .03, [0, 0, 0], 28);
      const R = .44; for (let i = 0; i < 4; i++) k.ring('#eef7f2', 0, .9, -.32, R, .017, [0, i * PI / 4, 0], PI); k.ring('#eef7f2', 0, .9 + R * .5, -.32, R * .866, .015, [PI / 2, 0, 0]).ball('#ffd23f', 0, .9 + R + .03, -.32, .045, .06, .045);
      for (let i = 0; i < 12; i++) { const a = i * 2.4, q = .08 + (i % 4) * .075; k.bit(leaf[i % 3], sin(a) * q, .95 + (i % 3) * .07, -.32 + cos(a) * q, .1, .11, .1); } petals(k, '#ff8fb8', .16, 1.1, -.12, .06, -.5); petals(k, '#fff', -.18, 1.13, -.2, .055, -.5); petals(k, '#c79bff', .03, 1.22, -.34, .06, -1); for (const [x, y, z] of [[.24, 1.03, -.3], [-.1, 1.04, -.02], [-.26, 1.0, -.42]]) k.bit('#ee4b3a', x, y, z, .045);
      k.part('dome', [0, .9, -.32], 'glass').dome('#d8f6f2', 0, .9, -.32, R, R, R);
    }
    k.part('tail', [0, .2, -.26]).tube(p, g < 2 ? [[0, .2, -.24], [.04, .16, -.36], [.1, .2, -.44]] : [[0, .3, -.62], [.05, .24, -.76], [.13, .3, -.86]], .028);
  },
  embear(k, g) { // a bear with a stove for a belly
    const c = ['#7d7089', '#6a5e78', '#574c66'][g], d = '#2f2938', e = '#f5dcc2', o = '#ff8a3d', iron = '#8f8a9c', brass = '#ffc23c';
    const head = (y, z, s) => { k.ball(c, 0, y, z, .31 * s, .27 * s, .27 * s).ball(e, 0, y - .07 * s, z + .2 * s, .15 * s, .11 * s, .12 * s).ball('#22101f', 0, y - .015 * s, z + .315 * s, .05 * s, .038 * s, .03 * s); for (const a of [-1, 1]) { k.ball(c, a * .23 * s, y + .21 * s, z - .02, .1 * s, .1 * s, .065 * s).ball(o, a * .23 * s, y + .205 * s, z + .025 * s, .06 * s, .06 * s, .045 * s); } k.eyes(.135 * s, y + .05 * s, z + .235 * s, .048 * s, .4).smile(y - .09 * s, z + .315 * s, .04 * s).cheeks(.225 * s, y - .04 * s, z + .19 * s, '#ff7a55'); };
    const stove = (y, z, r, bars) => { k.cyl(iron, 0, y, z, r * 1.16, r * 1.22, .08, [PI / 2, 0, 0], 28).ring('#b9b4c6', 0, y, z + .045, r * 1.06, .022).cyl(d, 0, y, z + .035, r, r, .03, [PI / 2, 0, 0], 28); for (let i = 0; i < 6; i++) { const a = i / 6 * PI * 2 + .5; k.bit(brass, cos(a) * r * 1.12, y + sin(a) * r * 1.12, z + .055, .018); } for (let i = 0; i < bars; i++) { const x = (i - (bars - 1) / 2) * r * 1.5 / bars; k.cyl(d, x, y, z + .085, .014, .014, 1.75 * sqrt(r * r - x * x)); } k.box(brass, r * 1.18, y, z + .06, .05, .1, .05, [0, 0, 0], .02);
      const at = k.at; k.part('glow', [0, y, z], 'glow').cyl('#ff7a2a', 0, y, z + .055, r * .9, r * .9, .01, [PI / 2, 0, 0], 28); for (let i = -1; i <= 1; i++) k.ball('#ffc23c', i * r * .42, y - r * .28 + (i ? 0 : r * .12), z + .065, r * .24, r * (i ? .42 : .62), .012); k.ball('#fff3b0', 0, y - r * .3, z + .075, r * .16, r * .34, .01); k.part(at); };
    const pipe = (x, y, z, h, r) => { k.cyl(iron, x, y + h / 2, z, r, r, h).ring(d, x, y + h * .35, z, r * 1.05, .02, [PI / 2, 0, 0]).cyl(d, x, y + h + .02, z, r * 1.35, r * 1.2, .06).add(new T.ConeGeometry(r * 1.7, .1, 16), iron, [x, y + h + .16, z]); for (const s of [-1, 1]) k.cyl(d, x + s * r * .9, y + h + .08, z, .012, .012, .1); };
    if (g === 0) {
      k.ball(c, 0, .33, 0, .33, .33, .29); stove(.32, .24, .155, 3); head(.74, .04, 1.05); pipe(-.05, .42, -.28, .66, .06);
      for (const s of [-1, 1]) k.ball(c, s * .19, .08, .2, .11, .1, .15).ball(o, s * .19, .09, .345, .06, .055, .015).ball(c, s * .33, .4, .1, .085, .15, .1, [-.5, 0, s * .55]);
      k.part('puff', [-.05, 1.36, -.28], 'glass').bit('#ffffff', -.05, 1.36, -.28, .07).bit('#ffffff', .02, 1.48, -.3, .09);
    } else if (g === 1) {
      k.ball(c, 0, .46, 0, .39, .43, .34).ball(c, 0, .72, 0, .33, .24, .27); stove(.45, .29, .2, 4); head(1.0, .08, 1.0); pipe(.0, .55, -.36, .72, .075);
      for (const s of [-1, 1]) { k.ball(c, s * .21, .12, .07, .15, .14, .19).ball(o, s * .21, .06, .25, .07, .045, .03).box('#22101f', s * .13, 1.13, .3, .1, .022, .03, [0, s * .3, -s * .25], .008); k.ball(e, s * .28, .9, .13, .1, .07, .1); }
      k.tube(c, [[-.33, .74, .02], [-.52, .62, .12], [-.5, .5, .28]], .1).tube(c, [[.33, .74, .02], [.55, .74, .12], [.56, .9, .26]], .1); for (let i = -1; i <= 1; i++) k.bit(o, -.5 + i * .05, .47, .385, .02, .02, .04);
      k.box('#b8702f', .56, 1.08, .32, .32, .32, .07, [-.12, -.2, .1], .05).box('#ffd68a', .565, 1.08, .345, .25, .25, .05, [-.12, -.2, .1], .04).box('#fff3a8', .57, 1.1, .375, .1, .08, .02, [-.12, -.2, .3], .01);
      k.part('puff', [0, 1.55, -.36], 'glass').bit('#ffffff', 0, 1.52, -.36, .09).bit('#ffffff', .09, 1.68, -.38, .12).bit('#ffffff', 0, 1.86, -.38, .08);
    } else {
      k.ball(c, 0, .55, 0, .54, .5, .44).ball(c, 0, .9, -.03, .52, .3, .36); stove(.5, .41, .27, 5); head(1.16, .24, 1.02); k.box(brass, 0, .845, .4, .52, .06, .08, [.1, 0, 0], .025);
      for (let r = 0; r < 3; r++) for (let i = -2; i <= 2; i++) k.box((r + i) & 1 ? '#c9553f' : '#dc7050', i * .2 + (r & 1) * .1 - .05, .86 + r * .115, -.36, .185, .1, .17, [0, 0, 0], .02); k.box('#f0dcc0', 0, 1.23, -.36, 1.16, .08, .28, [0, 0, 0], .03); pipe(-.36, 1.25, -.36, .34, .085); pipe(.36, 1.25, -.36, .34, .085);
      for (const s of [-1, 1]) { k.ball(c, s * .29, .15, .1, .2, .17, .25).ball(o, s * .29, .08, .33, .09, .05, .03).tube(c, [[s * .46, .98, .02], [s * .74, .78, .1], [s * .74, .46, .26]], .155).ring(brass, s * .745, .53, .23, .15, .03, [1.1, 0, 0]).ball(c, s * .74, .4, .3, .17, .15, .18).box('#22101f', s * .14, 1.31, .455, .13, .03, .04, [0, s * .3, -s * .3], .01).ball(e, s * .3, 1.06, .32, .13, .09, .11); for (let i = -1; i <= 1; i++) k.bit(o, s * .74 + i * .085, .33, .455, .032, .032, .07); }
      k.part('puff', [0, 1.8, -.36], 'glass'); for (const s of [-1, 1]) k.bit('#ffffff', s * .36, 1.84, -.36, .1).bit('#ffffff', s * .42, 2.0, -.38, .13).bit('#ffffff', s * .35, 2.18, -.38, .08);
    }
  },
  hippail(k, g) { // a hippo that never leaves its bath
    const c = ['#93a5e0', '#7f92d6', '#6b7fc8'][g], d = '#5a6cb0', p = '#f7b3c2', brass = '#ffc23c';
    const bowl = (col, pts, sz = 1, y = 0) => k.add(new T.LatheGeometry(pts.map(a => new T.Vector2(...a)), 32), col, [0, y, 0], [1, 1, sz]);
    const head = (y, z, s) => { k.ball(c, 0, y, z, .27 * s, .25 * s, .25 * s).ball(p, 0, y - .09 * s, z + .24 * s, .245 * s, .165 * s, .17 * s); for (const a of [-1, 1]) { k.ball(c, a * .115 * s, y - .01 * s, z + .3 * s, .06 * s, .05 * s, .055 * s).ball('#7a4a63', a * .115 * s, y + .01 * s, z + .352 * s, .022 * s, .018 * s, .012 * s).ball(c, a * .2 * s, y + .24 * s, z - .05 * s, .065 * s, .075 * s, .04 * s).ball(p, a * .2 * s, y + .24 * s, z - .02 * s, .04 * s, .048 * s, .03 * s).box('#ffffff', a * .07 * s, y - .235 * s, z + .335 * s, .045 * s, .05 * s, .03 * s, [0, 0, 0], .01 * s); } k.eyes(.135 * s, y + .11 * s, z + .2 * s, .048 * s, .35).add(new T.TorusGeometry(.15 * s, .012 * s, 6, 14, PI * .8), '#7a4a63', [0, y - .08 * s, z + .4 * s], [1, .7, .6], [.25, 0, PI + PI * .1]).cheeks(.235 * s, y - .02 * s, z + .2 * s, '#ff8fa6'); };
    const foam = (list, r) => { for (const [x, y, z, q] of list) k.bit('#ffffff', x, y, z, r * (q || 1)); };
    if (g === 0) {
      bowl(brass, [[0, .02], [.25, .02], [.27, .05], [.36, .44], [.4, .44], [.41, .47], [.4, .5], [.34, .5], [.32, .4]]).cyl('#4fc3ea', 0, .42, 0, .34, .34, .03, [0, 0, 0], 28).ring('#ff6a4a', 0, .16, 0, .298, .024, [PI / 2, 0, 0]).ring('#ff6a4a', 0, .3, 0, .33, .024, [PI / 2, 0, 0]);
      k.add(new T.TorusGeometry(.4, .018, 8, 26, PI), '#eef3f6', [0, .47, -.02], [1, .85, 1], [-1.15, 0, 0]); for (const s of [-1, 1]) k.bit('#ff6a4a', s * .4, .46, 0, .04).ball(c, s * .2, .53, .32, .09, .07, .1).ball(d, s * .2, .5, .41, .07, .045, .03);
      k.ball(c, 0, .5, -.02, .27, .2, .24); head(.8, .04, 1.05); foam([[-.27, .5, .13, 1.1], [-.3, .52, -.08], [.29, .5, -.1, 1.2], [.02, .5, -.3, 1.1], [.3, .5, .1, .8]], .07); foam([[.02, 1.1, .02, 1.2], [.1, 1.08, -.02], [-.07, 1.08, .04, .9], [.03, 1.18, 0, .8]], .065);
    } else if (g === 1) {
      const z = 1.36; bowl('#fffdf6', [[0, .12], [.24, .12], [.36, .2], [.42, .38], [.45, .6], [.5, .62], [.51, .65], [.5, .68], [.42, .68], [.4, .58]], z).add(new T.CylinderGeometry(.42, .42, .03, 28), '#4fc3ea', [0, .6, 0], [1, 1, z]).add(new T.TorusGeometry(.435, .016, 8, 36), '#7fd6e8', [0, .46, 0], [1, z, 1], [PI / 2, 0, 0]);
      for (const [a, b] of [[-1, 1], [1, 1], [-1, -1], [1, -1]]) k.tube(brass, [[a * .24, .2, b * .34], [a * .33, .13, b * .43], [a * .3, .05, b * .47]], .04).ball(brass, a * .3, .045, b * .5, .065, .045, .085);
      k.ball(c, 0, .66, -.05, .33, .27, .36); head(1.02, .14, 1.12); for (const s of [-1, 1]) k.ball(c, s * .25, .72, .5, .1, .08, .13).ball(d, s * .25, .69, .62, .075, .05, .035);
      k.dome('#ff7aa2', 0, 1.13, .07, .32, .3, .3); for (let i = 0; i < 16; i++) { const a = i / 16 * PI * 2; k.bit('#ffd6e2', cos(a) * .315, 1.14, .07 + sin(a) * .295, .05, .04, .05); } for (let i = 0; i < 9; i++) { const a = i * 2.4, q = .1 + i * .1; k.bit('#ffffff', sin(a) * .31 * q, 1.13 + .3 * sqrt(1 - q * q), .07 + cos(a) * .29 * q, .035, .02, .035); }
      foam([[-.36, .7, .2, 1.1], [-.4, .7, 0, 1.2], [-.33, .72, -.24, 1.3], [-.1, .74, -.48, 1.5], [.16, .72, -.46, 1.2], [.36, .7, .16], [-.22, .72, -.4, 1.2]], .08);
      k.tube(brass, [[.0, .62, -.66], [0, .92, -.68], [0, 1.0, -.6], [0, .95, -.5]], .035); for (const s of [-1, 1]) k.cyl(brass, s * .09, .82, -.68, .02, .02, .16, [0, 0, PI / 2]).bit('#ffffff', s * .18, .82, -.68, .038);
      k.ball('#ffd23f', .36, .73, -.14, .1, .075, .12).ball('#ffd23f', .36, .84, -.07, .065).bit('#ff8a3d', .36, .83, .0, .035, .018, .04).bit('#22101f', .4, .86, -.03, .012).bit('#22101f', .32, .86, -.03, .012);
    } else {
      const z = 1.72; bowl('#d9453c', [[0, 0], [.2, 0], [.36, .08], [.44, .22]], z).add(new T.CylinderGeometry(.502, .442, .32, 36, 1, true), '#24407a', [0, .38, 0], [1, 1, z]).add(new T.TorusGeometry(.446, .018, 8, 40), '#ffffff', [0, .225, 0], [1, z, 1], [PI / 2, 0, 0]).add(new T.TorusGeometry(.505, .03, 8, 40), '#ffffff', [0, .55, 0], [1, z, 1], [PI / 2, 0, 0]).add(new T.CylinderGeometry(.49, .49, .03, 32), '#d9a066', [0, .54, 0], [1, 1, z]);
      for (const s of [-1, 1]) for (let i = -1; i <= 2; i++) { const a = PI / 2 + (i - .5) * .42, x = s * sin(a) * .478, q = cos(a) * .478 * z; k.add(new T.TorusGeometry(.05, .016, 8, 18), brass, [x, .39, q], [1, 1, 1], [0, s * PI / 2 - s * (i - .5) * .3, 0]).ball('#9fe0f5', x * .985, .39, q, .02, .045, .045); }
      k.ball(c, 0, .62, .2, .4, .36, .42); head(1.02, .5, 1.3); for (const s of [-1, 1]) k.ball(c, s * .32, .62, .7, .12, .1, .15).ball(d, s * .32, .58, .84, .09, .06, .035);
      k.cyl('#ffffff', 0, 1.35, .42, .25, .22, .1, [-.1, 0, 0], 26).cyl('#ffffff', 0, 1.42, .41, .31, .27, .05, [-.1, 0, 0], 26).cyl('#24407a', 0, 1.31, .43, .235, .235, .05, [-.1, 0, 0], 26).add(SPH, '#1a2f5c', [0, 1.29, .62], [.17, .018, .1], [.25, 0, 0]).ball(brass, 0, 1.37, .655, .035, .035, .02);
      k.box('#ffffff', 0, .74, -.4, .56, .4, .44, [0, 0, 0], .05).box('#ffffff', 0, 1.0, -.42, .42, .2, .32, [0, 0, 0], .04).box('#24407a', 0, 1.03, -.42, .435, .08, .335, [0, 0, 0], .01).box('#d9453c', 0, 1.115, -.42, .5, .035, .4, [0, 0, 0], .015); for (const s of [-1, 1]) for (let i = 0; i < 2; i++) k.ball('#9fe0f5', s * .282, .78, -.3 - i * .2, .012, .05, .05);
      k.cyl(brass, 0, 1.3, -.45, .12, .13, .36, [-.12, 0, 0], 22).cyl('#ffffff', 0, 1.34, -.455, .126, .129, .07, [-.12, 0, 0], 22).cyl('#22304f', 0, 1.48, -.472, .125, .122, .07, [-.12, 0, 0], 22);
      k.add(new T.TorusGeometry(.07, .015, 6, 16, PI), '#dfe8ee', [.3, .33, .72], [1, 1, 1], [0, .45, PI]).cyl('#dfe8ee', .3, .35, .72, .013, .013, .18).ring('#dfe8ee', .3, .45, .72, .025, .01);
      k.part('puff', [0, 1.62, -.5], 'glass').bit('#ffffff', 0, 1.62, -.5, .11).bit('#ffffff', .06, 1.8, -.56, .15).bit('#ffffff', -.03, 2.02, -.6, .1);
    }
    k.part('halo', [0, .5, 0], 'glass'); const n = g === 2 ? 14 : 5, R = [.56, .74, .72][g]; for (let i = 0; i < n; i++) { const a = i / n * PI * 2; g === 2 ? k.ball('#e2f7ff', sin(a) * R, .06, cos(a) * R, .17, .07, .17) : k.bit('#d6f3ff', sin(a) * R, .55 + (i * 7 % 5) * .12, cos(a) * R, .04 + (i % 3) * .018); }
  },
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
  const key = id + f; if (!made[key]) { const k = new Kit(); ART[id](k, f); made[key] = k.build(); const b = new T.Box3(); for (const c of made[key].children) if (!/puff|halo/.test(c.name)) b.expandByObject(c); made[key].userData.h = b.max.y; made[key].userData.wide = max(b.max.x - b.min.x, b.max.z - b.min.z); made[key].userData.size = f ? 1.22 : 1; }
  const src = made[key], g = new T.Group(), parts = {}; for (const c of src.children) { const m = new T.Mesh(c.geometry, c.material); m.position.copy(c.position); m.name = c.name; parts[c.name] = m; g.add(m); }
  const out = new T.Group(); out.add(g); const size = src.userData.size; g.scale.setScalar(size); out.userData = {parts, inner: g, fly: FLY[id] || 0, wide: src.userData.wide * size, h: src.userData.h * size + (FLY[id] || 0), seed: random() * 9}; return out;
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
