const BASE = new URL('../../assets/', import.meta.url).href;
const REV = '23d00dff'; // content hash written by tests/cryptonomicon/stamp.mjs
export const assetUrl = p => `${BASE}${p}?v=${REV}`;

async function get(p) {
  for (let i = 0; ; i++) {
    try { const r = await fetch(assetUrl(p)); if (!r.ok) throw new Error(`${p}: ${r.status}`); return await r.arrayBuffer(); }
    catch (e) { if (i >= 2) throw e; await new Promise(r => setTimeout(r, 250 * (i + 1))); }
  }
}
export const loadBytes = get;

export function parsePack(buf) {
  const dv = new DataView(buf), n = dv.getUint32(4, true), off = 8 + n;
  const meta = JSON.parse(new TextDecoder().decode(new Uint8Array(buf, 8, n)));
  const g = T => ([o, len]) => new T(buf, off + o, len);
  return { meta, u8: g(Uint8Array), i8: g(Int8Array), u16: g(Uint16Array), i16: g(Int16Array) };
}
const cache = new Map();
const once = (k, f) => { if (!cache.has(k)) cache.set(k, f().catch(e => { cache.delete(k); throw e; })); return cache.get(k); };
export const loadPack = p => once(p, async () => parsePack(await new Response(new Blob([await get(p)]).stream().pipeThrough(new DecompressionStream('deflate'))).arrayBuffer()));

export function loadImage(p, max = 0) {
  return once(`${p}@${max}`, async () => {
    const blob = new Blob([await get(p)], { type: 'image/webp' });
    let img;
    try { img = await createImageBitmap(blob, { premultiplyAlpha: 'none', colorSpaceConversion: 'none' }); } catch { img = await createImageBitmap(blob); }
    const big = Math.max(img.width, img.height);
    if (max && big > max) {
      const k = max / big, c = document.createElement('canvas');
      c.width = Math.max(4, Math.round(img.width * k)); c.height = Math.max(4, Math.round(img.height * k));
      const x = c.getContext('2d'); x.imageSmoothingQuality = 'high'; x.drawImage(img, 0, 0, c.width, c.height);
      return c;
    }
    return img;
  });
}
export function pixels(img) {
  const c = document.createElement('canvas'); c.width = img.width; c.height = img.height;
  const x = c.getContext('2d', { willReadFrequently: true }); x.drawImage(img, 0, 0);
  return x.getImageData(0, 0, c.width, c.height);
}
// Forget a cached download; whoever holds it keeps their copy.
export function forget(p) { for (const k of cache.keys()) if (k === p || k.startsWith(p + '@')) cache.delete(k); }
