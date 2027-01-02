// Loading for the baked sets under assets/stage/.
import { assetUrl } from '../app/assets.js';
import { inflate } from '../core/pack.js';

export async function fetchAsset(p, owner = 'stage') {
  for (let i = 0; ; i++) {
    try {
      const r = await fetch(assetUrl(owner + '/' + p));
      if (!r.ok) throw new Error(`${owner}/${p}: ${r.status}`);
      return new Blob([await r.arrayBuffer()]);
    } catch (e) { if (i >= 2) throw e; await new Promise(r => setTimeout(r, 300 * (i + 1))); }
  }
}

// Records in a pack count elements.
export function parsePack(bytes) {
  const dv = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
  if (dv.getUint32(0) !== 0x53425331) throw new Error('bad stage pack');
  const n = dv.getUint32(4, true), meta = JSON.parse(new TextDecoder().decode(bytes.subarray(8, 8 + n))), off = bytes.byteOffset + 8 + n;
  const get = (T, [o, c]) => new T(bytes.buffer, off + o, c);
  return { meta, u8: r => get(Uint8Array, r), i8: r => get(Int8Array, r), u16: r => get(Uint16Array, r), i16: r => get(Int16Array, r), u32: r => get(Uint32Array, r), f32: r => get(Float32Array, r) };
}
export async function loadPack(p) { return parsePack(await inflate(await (await fetchAsset(p)).arrayBuffer())); }

export function freeImage(img) { if (img?.close) img.close(); else if (img?.getContext) img.width = img.height = 0; }
function viaImage(blob) {
  return new Promise((ok, no) => {
    const img = new Image(), url = URL.createObjectURL(blob);
    img.onload = () => { URL.revokeObjectURL(url); ok(img); }; img.onerror = () => { URL.revokeObjectURL(url); no(new Error('bad image')); };
    img.src = blob;
  });
}
export async function decodeImage(blob, max) {
  let img;
  try { img = await createImageBitmap(blob, { premultiplyAlpha: 'none', colorSpaceConversion: 'none' }); } catch {
    try { img = await createImageBitmap(blob); } catch { img = await viaImage(blob); }
  }
  const big = Math.max(img.width, img.height);
  if (max && big > max) {
    const k = max / big, c = document.createElement('canvas');
    c.width = Math.max(4, Math.round(img.width * k)); c.height = Math.max(4, Math.round(img.height * k));
    const x = c.getContext('2d'); x.imageSmoothingQuality = 'high'; x.drawImage(img, 0, 0, c.width, c.height);
    img.close?.(); return c;
  }
  return img;
}
