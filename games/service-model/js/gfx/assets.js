// Loads the packed meshes, textures and light probes under assets/.
const BASE = new URL('../../assets/', import.meta.url).href;
const REV = 'f9a76b7b'; // content hash, set by tests/service-model/stamp.mjs

async function inflate(buf) {
  const s = new Blob([buf]).stream().pipeThrough(new DecompressionStream('deflate'));
  return new Response(s).arrayBuffer();
}
export function parsePack(buf) {
  const dv = new DataView(buf);
  if (dv.getUint32(0) !== 0x544c4431) throw new Error('bad asset pack');
  const n = dv.getUint32(4, true), meta = JSON.parse(new TextDecoder().decode(new Uint8Array(buf, 8, n))), off = 8 + n;
  const get = (T, [o, len]) => new T(buf, off + o, len);
  return { meta, buf, off, u8: r => get(Uint8Array, r), u16: r => get(Uint16Array, r), i16: r => get(Int16Array, r), u32: r => get(Uint32Array, r), f32: r => get(Float32Array, r) };
}
export const progress = { asked: 0, got: 0 };
async function fetchOk(p) {
  progress.asked++;
  try { return await fetchTry(p); } finally { progress.got++; }
}
async function fetchTry(p) {
  for (let i = 0; ; i++) {
    try { const r = await fetch(BASE + p + '?v=' + REV); if (!r.ok) throw new Error(`${p}: ${r.status}`); return new Blob([await r.arrayBuffer()], { type: r.headers.get('content-type') || '' }); }
    catch (e) { if (i >= 2) throw e; await new Promise(r => setTimeout(r, 300 * (i + 1))); }
  }
}
export const loadPack = async p => parsePack(await inflate(await (await fetchOk(p)).arrayBuffer()));

// Decoded without premultiplying, so colour under transparent texels survives.
export async function loadImage(p, size = 0) {
  const blob = await fetchOk(p);
  const o = { premultiplyAlpha: 'none', colorSpaceConversion: 'none' };
  if (size) Object.assign(o, { resizeWidth: size, resizeHeight: size, resizeQuality: 'medium' });
  let img;
  try { img = await createImageBitmap(blob, o); } catch { img = await createImageBitmap(blob); }
  // some browsers ignore the resize request
  return size && (img.width !== size || img.height !== size) ? shrink(img, size, size) : img;
}
export function shrink(img, w, h) {
  const c = typeof OffscreenCanvas !== 'undefined' ? new OffscreenCanvas(w, h) : Object.assign(document.createElement('canvas'), { width: w, height: h });
  const x = c.getContext('2d'); x.imageSmoothingQuality = 'high'; x.drawImage(img, 0, 0, w, h); release(img);
  return c;
}
// Safari counts canvas memory against a fixed budget until the canvas is emptied.
export function release(img) { if (img.close) img.close(); else if ('getContext' in img) img.width = img.height = 0; }

// Run loaders with bounded concurrency, reporting progress.
export async function pool(tasks, onStep, n = 8) {
  let i = 0, done = 0; const out = new Array(tasks.length);
  const work = async () => { while (i < tasks.length) { const k = i++; out[k] = await tasks[k](); onStep?.(++done / tasks.length); } };
  await Promise.all(Array.from({ length: Math.min(n, tasks.length) }, work));
  return out;
}
