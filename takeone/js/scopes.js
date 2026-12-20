// Lighting scopes: RGB histogram and luma waveform, drawn from a small copy of the frame.
export function drawScopes(ctx2d, out, mode) {
  const w = ctx2d.canvas.width, hgt = ctx2d.canvas.height;
  const d = ctx2d.getImageData(0, 0, w, hgt).data;
  const o = out.getContext('2d'), W = out.width, H = out.height;
  o.clearRect(0, 0, W, H);
  o.fillStyle = 'rgba(10,8,18,.78)'; o.fillRect(0, 0, W, H);
  o.strokeStyle = 'rgba(255,255,255,.12)'; o.lineWidth = 1;
  for (let i = 1; i < 4; i++) { o.beginPath(); o.moveTo(0, H * i / 4 + .5); o.lineTo(W, H * i / 4 + .5); o.stroke(); }
  if (mode === 'wave') {
    o.globalCompositeOperation = 'lighter';
    o.fillStyle = 'rgba(120,255,170,.16)';
    for (let x = 0; x < w; x++) for (let y = 0; y < hgt; y++) {
      const i = (y * w + x) * 4, l = (d[i] * .2126 + d[i + 1] * .7152 + d[i + 2] * .0722) / 255;
      o.fillRect(x / w * W, (1 - l) * (H - 2), W / w + .5, 2);
    }
    o.globalCompositeOperation = 'source-over';
    o.fillStyle = 'rgba(255,90,90,.9)'; o.fillRect(0, H * .05, W, 1);
  } else {
    const r = new Uint32Array(64), g = new Uint32Array(64), b = new Uint32Array(64);
    for (let i = 0; i < d.length; i += 4) { r[d[i] >> 2]++; g[d[i + 1] >> 2]++; b[d[i + 2] >> 2]++; }
    const mx = Math.max(1, ...r, ...g, ...b);
    o.globalCompositeOperation = 'lighter';
    for (const [arr, col] of [[r, 'rgba(255,70,70,.55)'], [g, 'rgba(70,255,110,.55)'], [b, 'rgba(80,140,255,.6)']]) {
      o.fillStyle = col; o.beginPath(); o.moveTo(0, H);
      for (let i = 0; i < 64; i++) o.lineTo(i / 63 * W, H - Math.sqrt(arr[i] / mx) * (H - 4));
      o.lineTo(W, H); o.closePath(); o.fill();
    }
    o.globalCompositeOperation = 'source-over';
  }
}

// Zebra stripes over anything near clipping, from a small luma sample of the live camera.
export function zebra(sampleCtx, out, frame) {
  const w = sampleCtx.canvas.width, hgt = sampleCtx.canvas.height;
  const d = sampleCtx.getImageData(0, 0, w, hgt).data;
  const o = out.getContext('2d'); out.width = w; out.height = hgt;
  const img = o.createImageData(w, hgt), q = img.data;
  for (let y = 0; y < hgt; y++) for (let x = 0; x < w; x++) {
    const i = (y * w + x) * 4, l = d[i] * .2126 + d[i + 1] * .7152 + d[i + 2] * .0722;
    if (l > 242 && ((x + y + frame) & 7) < 3) { q[i] = 255; q[i + 1] = 40; q[i + 2] = 120; q[i + 3] = 200; }
  }
  o.putImageData(img, 0, 0);
}
