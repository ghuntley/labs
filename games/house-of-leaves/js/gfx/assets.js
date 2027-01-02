// Loads packed meshes and textures from assets/.
const BASE = new URL('../../assets/', import.meta.url).href;
const REV = '5744676b'; // content hash, set by tests/house-of-leaves/stamp.mjs
export const assetURL = p => BASE + p + '?v=' + REV;
export const progress = { asked: 0, got: 0 };

async function get(p) {
  progress.asked++;
  try {
    for (let i = 0; ; i++) {
      try { const r = await fetch(assetURL(p)); if (!r.ok) throw new Error(`${p}: ${r.status}`); return await r.blob(); }
      catch (e) { if (i >= 2) throw e; await new Promise(r => setTimeout(r, 300 * (i + 1))); }
    }
  } finally { progress.got++; }
}
export function parsePack(buf) {
  const dv = new DataView(buf);
  if (dv.getUint32(0) !== 0x484f4c31) throw new Error('bad asset pack');
  const n = dv.getUint32(4, true), meta = JSON.parse(new TextDecoder().decode(new Uint8Array(buf, 8, n))), off = 8 + n;
  const at = (T, [o, len]) => new T(buf, off + o, len);
  return { meta, u8: r => at(Uint8Array, r), i8: r => at(Int8Array, r), u16: r => at(Uint16Array, r), i16: r => at(Int16Array, r), u32: r => at(Uint32Array, r), f32: r => at(Float32Array, r) };
}
export async function loadPack(p) {
  const b = await get(p);
  return parsePack(await new Response(b.stream().pipeThrough(new DecompressionStream('deflate'))).arrayBuffer());
}
export function shrink(img, w, h) {
  const c = typeof OffscreenCanvas !== 'undefined' ? new OffscreenCanvas(w, h) : Object.assign(document.createElement('canvas'), { width: w, height: h });
  const x = c.getContext('2d'); x.imageSmoothingQuality = 'high'; x.drawImage(img, 0, 0, w, h); img.close?.();
  return c;
}
export async function loadImage(p, size = 0) {
  const blob = await get(p), o = { premultiplyAlpha: 'none', colorSpaceConversion: 'none' };
  if (size) Object.assign(o, { resizeWidth: size, resizeHeight: size, resizeQuality: 'medium' });
  let img;
  try { img = await createImageBitmap(blob, o); } catch { img = await createImageBitmap(blob); }
  return size && (img.width !== size || img.height !== size) ? shrink(img, size, size) : img;
}
export async function pool(tasks, n = 8) {
  let i = 0; const out = new Array(tasks.length);
  await Promise.all(Array.from({ length: Math.min(n, tasks.length) }, async () => { while (i < tasks.length) { const k = i++; out[k] = await tasks[k](); } }));
  return out;
}
