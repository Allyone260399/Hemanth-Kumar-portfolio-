/* Reads title, artist, album and cover from MP3 (ID3v2), M4A and FLAC files, and measures the song for its waveform. */
(() => {
  const bytes = async (f, a, b) => new Uint8Array(await f.slice(a, b).arrayBuffer());
  const u32 = (b, o) => ((b[o] << 24) | (b[o + 1] << 16) | (b[o + 2] << 8) | b[o + 3]) >>> 0;
  const syncsafe = (b, o) => (b[o] << 21) | (b[o + 1] << 14) | (b[o + 2] << 7) | b[o + 3];
  const latin = (b) => new TextDecoder('windows-1252').decode(b);
  const utf8 = (b) => new TextDecoder().decode(b);
  const clean = (s) => s.replace(/^\uFEFF/, '').split('\0').filter(Boolean).join(', ').trim();
  const text = (b) => {
    const enc = b[0], d = b.subarray(1);
    if (enc === 1 || enc === 2) return clean(new TextDecoder(enc === 2 || (d[0] === 0xFE && d[1] === 0xFF) ? 'utf-16be' : 'utf-16le').decode(d));
    if (enc === 3) return clean(utf8(d));
    // Many Indian MP3s hold UTF-8 text but say Latin-1, so try UTF-8 first.
    try { return clean(new TextDecoder('utf-8', { fatal: true }).decode(d)); } catch { return clean(latin(d)); }
  };
  const image = (data, mime) => (data.length > 100 ? new Blob([data], { type: /png/i.test(mime) ? 'image/png' : /webp/i.test(mime) ? 'image/webp' : 'image/jpeg' }) : null);

  async function id3(f, head) {
    const v = head[3]; let b = await bytes(f, 10, 10 + syncsafe(head, 6)); const out = {};
    if (head[5] & 0x80 && v < 4) { const o = new Uint8Array(b.length); let n = 0; for (let i = 0; i < b.length; i++) { o[n++] = b[i]; if (b[i] === 255 && b[i + 1] === 0) i++; } b = o.subarray(0, n); }
    let p = head[5] & 0x40 ? (v === 4 ? syncsafe(b, 0) : u32(b, 0) + 4) : 0;
    const idLen = v === 2 ? 3 : 4, hdr = v === 2 ? 6 : 10;
    while (p + hdr < b.length && b[p]) {
      const id = latin(b.subarray(p, p + idLen)), size = v === 2 ? (b[p + 3] << 16) | (b[p + 4] << 8) | b[p + 5] : v === 4 ? syncsafe(b, p + 4) : u32(b, p + 4);
      const d = b.subarray(p + hdr, p + hdr + size); p += hdr + size;
      if (size <= 0) continue;
      const key = { TIT2: 'title', TT2: 'title', TPE1: 'artist', TP1: 'artist', TALB: 'release', TAL: 'release', TCON: 'genre', TCO: 'genre' }[id];
      if (key) out[key] = text(d);
      else if ((id === 'APIC' || id === 'PIC') && !out.cover) {
        let i = 1, mime = 'jpg';
        if (id === 'PIC') { mime = latin(d.subarray(1, 4)); i = 5; } else { const e = d.indexOf(0, 1); mime = latin(d.subarray(1, e)); i = e + 2; }
        if (d[0] === 1 || d[0] === 2) { while (i < d.length && (d[i] || d[i + 1])) i += 2; i += 2; } else i = d.indexOf(0, i) + 1;
        out.cover = image(d.slice(i), mime);
      }
    }
    return out;
  }
  async function m4a(f) {
    let at = 0;
    while (at + 8 < f.size) {
      const h = await bytes(f, at, at + 16); let size = u32(h, 0); const name = latin(h.subarray(4, 8));
      if (size === 1) size = u32(h, 8) * 2 ** 32 + u32(h, 12);
      if (!size) size = f.size - at;
      if (size < 8) break;
      if (name === 'moov') {
        const b = await bytes(f, at + 8, at + size), out = {};
        const walk = (s, e, path) => {
          for (let p = s; p + 8 <= e;) {
            const n = u32(b, p), t = latin(b.subarray(p + 4, p + 8));
            if (n < 8) break;
            if (t === 'udta' || t === 'ilst') walk(p + 8, p + n, t);
            else if (t === 'meta') walk(p + 12, p + n, t);
            else if (path === 'ilst') {
              const d = b.subarray(p + 24, p + n), key = { '©nam': 'title', '©ART': 'artist', '©alb': 'release', '©gen': 'genre' }[t];
              if (key) out[key] = clean(utf8(d)); else if (t === 'covr') out.cover = image(d.slice(), d[0] === 0x89 ? 'png' : 'jpg');
            }
            p += n;
          }
        };
        walk(0, b.length, ''); return out;
      }
      at += size;
    }
    return {};
  }
  async function flac(f) {
    const out = {}; let at = 4, last = false;
    while (!last && at < f.size) {
      const h = await bytes(f, at, at + 4), size = (h[1] << 16) | (h[2] << 8) | h[3], type = h[0] & 127; last = !!(h[0] & 128);
      if (type === 4) {
        const b = await bytes(f, at + 4, at + 4 + size), v = new DataView(b.buffer); let p = 4 + v.getUint32(0, true);
        for (let n = v.getUint32(p, true), i = (p += 4, 0); i < n; i++) {
          const len = v.getUint32(p, true), s = utf8(b.subarray(p + 4, p + 4 + len)), eq = s.indexOf('='); p += 4 + len;
          const key = { TITLE: 'title', ARTIST: 'artist', ALBUM: 'release', GENRE: 'genre' }[s.slice(0, eq).toUpperCase()];
          if (key && !out[key]) out[key] = s.slice(eq + 1).trim();
        }
      } else if (type === 6 && !out.cover) {
        const b = await bytes(f, at + 4, at + 4 + size), m = u32(b, 4), d = u32(b, 8 + m), p = 8 + m + 4 + d + 16;
        out.cover = image(b.slice(p + 4), latin(b.subarray(8, 8 + m)));
      }
      at += 4 + size;
    }
    return out;
  }
  async function tags(f) {
    let out = {};
    try {
      const h = await bytes(f, 0, 12), s = latin(h);
      if (s.startsWith('ID3')) out = await id3(f, h); else if (s.slice(4, 8) === 'ftyp') out = await m4a(f); else if (s.startsWith('fLaC')) out = await flac(f);
    } catch { /* odd or damaged tags: the file name is enough */ }
    const name = f.name.replace(/\.[^.]+$/, '').replace(/_/g, ' ').replace(/^\d{1,3}[\s.-]+(?=\D)/, '').trim(), cut = name.indexOf(' - ');
    out.title ||= cut > 0 ? name.slice(cut + 3).trim() : name;
    out.artist ||= cut > 0 ? name.slice(0, cut).trim() : 'Unknown artist';
    out.release ||= '';
    return out;
  }

  /* Length and loudness outline. Decoding at 8 kHz keeps memory small for long songs. */
  async function measure(f) {
    if (f.size < 90e6) {
      const data = await f.arrayBuffer();
      for (const rate of [8000, 22050, 44100]) {
        try {
          const buf = await new OfflineAudioContext(1, 1, rate).decodeAudioData(data.slice(0)), x = buf.getChannelData(0), n = 140, step = x.length / n, r = [];
          for (let i = 0; i < n; i++) { let s = 0; const a = Math.floor(i * step), b = Math.floor((i + 1) * step); for (let k = a; k < b; k++) s += x[k] * x[k]; r.push(Math.sqrt(s / Math.max(1, b - a))); }
          const top = Math.max(...r, 1e-6);
          return { dur: buf.duration, peaks: r.map((v) => Math.max(2, Math.round((v / top) ** 1.3 * 35)).toString(36)).join('') };
        } catch { /* try the next rate, then the plain player below */ }
      }
    }
    return new Promise((ok) => {
      const a = new Audio(), u = URL.createObjectURL(f), done = (v) => { URL.revokeObjectURL(u); ok(v); };
      a.preload = 'metadata'; a.onloadedmetadata = () => done(isFinite(a.duration) ? { dur: a.duration, peaks: 'i'.repeat(140) } : null); a.onerror = () => done(null); a.src = u;
      setTimeout(() => done(null), 8000);
    });
  }

  /* A background colour taken from the cover, dark enough for white text. */
  async function colors(cover) {
    try {
      const im = await createImageBitmap(cover), c = document.createElement('canvas'); c.width = c.height = 24;
      const g = c.getContext('2d', { willReadFrequently: true }); g.drawImage(im, 0, 0, 24, 24);
      const d = g.getImageData(0, 0, 24, 24).data, bins = Array.from({ length: 12 }, () => [0, 0, 0, 0]); let all = [0, 0, 0, 0];
      for (let i = 0; i < d.length; i += 4) {
        const [r, gr, b] = [d[i], d[i + 1], d[i + 2]], mx = Math.max(r, gr, b), mn = Math.min(r, gr, b), sat = mx - mn;
        const h = sat ? (mx === r ? ((gr - b) / sat + 6) % 6 : mx === gr ? (b - r) / sat + 2 : (r - gr) / sat + 4) : 0, w = (sat / 255) ** 2 + .002;
        for (const t of [bins[Math.floor(h * 2) % 12], all]) { t[0] += r * w; t[1] += gr * w; t[2] += b * w; t[3] += w; }
      }
      const best = bins.sort((a, b) => b[3] - a[3])[0]; let rgb = best.slice(0, 3).map((v) => v / best[3]);
      const lum = (c3) => c3.map((v) => { v /= 255; return v <= .03928 ? v / 12.92 : ((v + .055) / 1.055) ** 2.4; }).reduce((s, v, i) => s + v * [.2126, .7152, .0722][i], 0);
      while (lum(rgb) > .13) rgb = rgb.map((v) => v * .93);
      const hex = (c3) => '#' + c3.map((v) => Math.round(v).toString(16).padStart(2, '0')).join('');
      return [hex(rgb), '#ffffff', hex(rgb.map((v) => v + (255 - v) * .72))];
    } catch { return null; }
  }
  HAADU.readSong = async (f) => { const m = await measure(f); if (!m) return null; const t = await tags(f); return { ...t, ...m, cover: t.cover || null, colors: t.cover ? await colors(t.cover) : null }; };
})();
