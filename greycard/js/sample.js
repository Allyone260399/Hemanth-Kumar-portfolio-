/* A made-up lakeside scene, drawn in code, for trying the tools without opening your own photo. */
export function samplePhoto() {
  const W = 1920, H = 2400, c = document.createElement('canvas'); c.width = W; c.height = H; const x = c.getContext('2d');
  let seed = 7; const rnd = () => { seed = (seed * 16807) % 2147483647; return seed / 2147483647; };
  const grad = (y0, y1, stops) => { const g = x.createLinearGradient(0, y0, 0, y1); stops.forEach(([p, s]) => g.addColorStop(p, s)); return g; };
  const HZ = 1500;
  x.fillStyle = grad(0, HZ, [[0, '#4f7196'], [.45, '#93a9b8'], [.78, '#dcb99a'], [1, '#eec290']]); x.fillRect(0, 0, W, HZ);
  let g = x.createRadialGradient(1330, 1190, 20, 1330, 1190, 900); g.addColorStop(0, 'rgba(255,240,205,1)'); g.addColorStop(.07, 'rgba(255,226,170,.85)'); g.addColorStop(1, 'rgba(255,200,140,0)'); x.fillStyle = g; x.fillRect(0, 0, W, HZ);
  for (let i = 0; i < 34; i++) { const y = 160 + rnd() * 820, cx = rnd() * W, n = 14 + rnd() * 22; for (let j = 0; j < n; j++) { const r = 24 + rnd() * 80, px = cx + (rnd() - .5) * 720, py = y + (rnd() - .5) * 46; g = x.createRadialGradient(px, py, 0, px, py, r); g.addColorStop(0, `rgba(255,${222 + rnd() * 20 | 0},${200 + rnd() * 25 | 0},.13)`); g.addColorStop(1, 'rgba(255,230,210,0)'); x.fillStyle = g; x.fillRect(px - r, py - r, r * 2, r * 2); } }
  const ridge = (base, amp, col, s) => { x.fillStyle = col; x.beginPath(); x.moveTo(0, HZ); for (let i = 0; i <= W; i += 4) { let y = 0; for (let o = 1; o < 7; o++) y += Math.sin(i * .0021 * 2 ** o * s + o * 2.3 * s) / 1.75 ** o; x.lineTo(i, base - amp * (.55 + y * .55)); } x.lineTo(W, HZ); x.fill(); };
  ridge(1330, 330, '#8b95a5', 1); ridge(1400, 235, '#6b7787', 1.37); ridge(1460, 150, '#4c5a63', 1.9);
  for (let i = 0; i < 520; i++) { const px = rnd() * W, edge = Math.abs(px - W * .42) / W, h = 40 + rnd() * 60 + edge * 190, by = HZ + 6; const v = 34 + rnd() * 26 | 0; x.fillStyle = `rgb(${v},${v + 16 + rnd() * 12 | 0},${v + 4})`; for (let k = 0; k < 5; k++) { const w = h * (.1 + k * .045), y = by - h + k * h * .19; x.beginPath(); x.moveTo(px, y - h * .06); x.lineTo(px - w, y + h * .25); x.lineTo(px + w, y + h * .25); x.fill(); } }
  x.save(); x.translate(0, HZ * 2); x.scale(1, -1); x.drawImage(c, 0, HZ - (H - HZ), W, H - HZ, 0, HZ - (H - HZ), W, H - HZ); x.restore();
  x.fillStyle = grad(HZ, H, [[0, 'rgba(60,72,84,.18)'], [1, 'rgba(22,36,50,.72)']]); x.fillRect(0, HZ, W, H - HZ);
  for (let i = 0; i < 2300; i++) { const y = HZ + rnd() ** 1.4 * (H - HZ), d = (y - HZ) / (H - HZ), w = 14 + d * 170 * rnd(); x.fillStyle = rnd() > .5 ? `rgba(240,205,170,${.05 + .07 * rnd()})` : `rgba(18,30,44,${.06 + .1 * rnd()})`; x.fillRect(rnd() * W - 40, y, w, 1 + d * 5); }
  // jetty and red boat
  x.fillStyle = '#3b2f28'; x.beginPath(); x.moveTo(140, H); x.lineTo(640, H); x.lineTo(560, 1890); x.lineTo(478, 1890); x.fill();
  for (let i = 0; i < 26; i++) { const t = (i / 26) ** 1.7, y = 1890 + t * (H - 1890), l = 478 - t * 338, r = 560 + t * 80, v = 104 + rnd() * 34 | 0; x.fillStyle = `rgb(${v + 14},${v - 6},${v - 30})`; x.fillRect(l, y, r - l, 5 + t * 26); }
  const boat = (y, s, a) => { x.save(); x.globalAlpha = a; x.translate(1180, y); x.scale(1, s); x.fillStyle = '#a8322b'; x.beginPath(); x.moveTo(-230, -56); x.quadraticCurveTo(-180, 54, -90, 58); x.lineTo(130, 58); x.quadraticCurveTo(220, 40, 262, -78); x.quadraticCurveTo(20, -10, -230, -56); x.fill(); x.fillStyle = '#e9dcc8'; x.beginPath(); x.moveTo(-230, -56); x.quadraticCurveTo(20, -10, 262, -78); x.lineTo(258, -62); x.quadraticCurveTo(20, 8, -226, -40); x.fill(); x.restore(); };
  boat(1962, -.7, .32); boat(1870, 1, 1);
  // sensor dust, to practise Retouch on
  for (const [px, py, r] of [[420, 420, 17], [1540, 620, 13], [860, 240, 11]]) { g = x.createRadialGradient(px, py, r * .3, px, py, r); g.addColorStop(0, 'rgba(50,55,60,.55)'); g.addColorStop(1, 'rgba(50,55,60,0)'); x.fillStyle = g; x.fillRect(px - r, py - r, r * 2, r * 2); }
  const im = x.getImageData(0, 0, W, H), d = im.data; for (let i = 0; i < d.length; i += 4) { const n = (rnd() - .5) * 9; d[i] += n; d[i + 1] += n; d[i + 2] += n; } x.putImageData(im, 0, 0);
  return new Promise((r) => c.toBlob(r, 'image/jpeg', .93));
}
