/* Edits and their original photos, kept on the device (IndexedDB). "edits" stays small so the home screen
   loads fast; "photos" holds the full-size files. */
let dbp;
const open = () => dbp || (dbp = new Promise((res, rej) => {
  const r = indexedDB.open('greycard', 1);
  r.onupgradeneeded = () => { r.result.createObjectStore('edits', { keyPath: 'id' }); r.result.createObjectStore('photos'); };
  r.onsuccess = () => res(r.result); r.onerror = () => { dbp = null; rej(r.error); };
}));
const run = async (stores, mode, fn) => { const db = await open(); return new Promise((res, rej) => { const t = db.transaction(stores, mode), q = fn(t); t.oncomplete = () => res(q && q.result); t.onerror = t.onabort = () => rej(t.error || new Error('Storage failed')); }); };
export const allEdits = async () => (await run(['edits'], 'readonly', (t) => t.objectStore('edits').getAll())).sort((a, b) => b.updated - a.updated);
export const putEdit = (e) => run(['edits'], 'readwrite', (t) => { t.objectStore('edits').put(e); });
export const putPhoto = async (id, blob) => { const d = { type: blob.type, buf: await blob.arrayBuffer() }; return run(['photos'], 'readwrite', (t) => { t.objectStore('photos').put(d, id); }); };
export const getPhoto = async (id) => { const d = await run(['photos'], 'readonly', (t) => t.objectStore('photos').get(id)); return d && new Blob([d.buf], { type: d.type }); };
export const removeEdit = (id) => run(['edits', 'photos'], 'readwrite', (t) => { t.objectStore('edits').delete(id); const p = t.objectStore('photos'); p.delete(id); p.delete(IDBKeyRange.bound(`${id}/`, `${id}/\uffff`)); }); // the photo and its layers
