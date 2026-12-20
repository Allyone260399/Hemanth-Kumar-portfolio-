// Drafts: back up a project with all its media to one .takeone file, and restore it on any device.
import { db, uid } from './db.js';

const MAGIC = 'TAKEONE1';
export async function backupProject(p) {
  const ids = new Set([...p.main, ...p.overlay, ...p.audio].map((c) => c.mediaId).filter(Boolean));
  for (const c of [...p.main, ...p.overlay]) if (c.color && c.color.lut && c.color.lut.id) ids.add(c.color.lut.id);
  const recs = (await Promise.all([...ids].map((id) => db.get('media', id)))).filter(Boolean);
  let off = 0;
  const meta = recs.map((r) => { const { blob, ...rest } = r; const m = { ...rest, offset: off, size: blob ? blob.size : 0, blobType: blob ? blob.type : '' }; off += m.size; return m; });
  const head = new TextEncoder().encode(JSON.stringify({ v: 1, project: p, media: meta }));
  const len = new Uint8Array(4); new DataView(len.buffer).setUint32(0, head.length, true);
  return new Blob([MAGIC, len, head, ...recs.map((r) => r.blob || new Blob([]))], { type: 'application/octet-stream' });
}
export async function restoreProject(file) {
  const magic = await file.slice(0, 8).text();
  if (magic !== MAGIC) throw new Error('This is not a TakeOne backup file.');
  const n = new DataView(await file.slice(8, 12).arrayBuffer()).getUint32(0, true);
  const head = JSON.parse(await file.slice(12, 12 + n).text());
  const base = 12 + n;
  for (const m of head.media) {
    if (await db.get('media', m.id)) continue;
    const { offset, size, blobType, ...rec } = m;
    rec.blob = new Blob([file.slice(base + offset, base + offset + size)], { type: blobType });
    if (rec.kind !== 'lut' && rec.kind !== 'image' && rec.kind !== 'video' && rec.kind !== 'audio') continue;
    await db.put('media', rec);
  }
  const p = head.project;
  if (await db.get('projects', p.id)) { p.id = uid(); p.name += ' (restored)'; }
  p.updatedAt = Date.now();
  await db.put('projects', p);
  return p;
}
