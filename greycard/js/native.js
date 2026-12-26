/* Saving and sharing: the phone's own gallery and share sheet in the apps, download or Web Share in a browser. */
export const native = () => { const C = window.Capacitor; return C && C.isNativePlatform && C.isNativePlatform() ? C.Plugins : null; };
const b64 = (blob) => new Promise((res, rej) => { const r = new FileReader(); r.onload = () => res(r.result.slice(r.result.indexOf(',') + 1)); r.onerror = () => rej(r.error); r.readAsDataURL(blob); });
async function toCache(N, blob, name) {
  const PART = 3 * 512 * 1024; let uri; // multiple of 3 so the base64 pieces join up
  for (let i = 0; i === 0 || i < blob.size; i += PART) {
    const data = await b64(blob.slice(i, i + PART));
    if (!i) uri = (await N.Filesystem.writeFile({ path: name, data, directory: 'CACHE' })).uri; else await N.Filesystem.appendFile({ path: name, data, directory: 'CACHE' });
  }
  return uri;
}
export async function save(blob, name) {
  const N = native();
  if (N) { const path = await toCache(N, blob, name); return N.GallerySaver.save({ path, name, mime: blob.type }); }
  const a = document.createElement('a'); a.href = URL.createObjectURL(blob); a.download = name; document.body.append(a); a.click(); a.remove(); setTimeout(() => URL.revokeObjectURL(a.href), 60000);
  return { folder: 'Downloads' };
}
export const canShare = () => !!native() || !!(navigator.canShare && navigator.canShare({ files: [new File(['x'], 'x.jpg', { type: 'image/jpeg' })] }));
export async function share(blob, name) {
  const N = native();
  try {
    if (N) await N.Share.share({ files: [await toCache(N, blob, name)] }); else await navigator.share({ files: [new File([blob], name, { type: blob.type })] });
  } catch (e) { if (!/cancel|abort/i.test(`${e.name} ${e.message}`)) throw e; }
}
