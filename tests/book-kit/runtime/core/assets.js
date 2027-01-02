// Fetching, caching and decoding kit assets.
import * as THREE from '../three.js';
import { readPack } from './pack.js';

// Installed layout: games/<slug>/js/kit/core/assets.js and games/<slug>/assets/kit/.
export const config = { base: new URL('../../../assets/kit/', import.meta.url).href, rev: '', maxTex: 4096, anisotropy: 4 };
export const progress = { asked: 0, got: 0, bytes: 0 };
export const configure = o => Object.assign(config, o);
export const url = p => (/^(https?:|blob:|data:|\/)/.test(p) ? p : config.base + p) + (config.rev && !/^(blob:|data:)/.test(p) ? `${p.includes('?') ? '&' : '?'}v=${config.rev}` : '');

export async function bytes(p) {
  progress.asked++;
  try {
    for (let i = 0; ; i++) {
      try {
        const r = await fetch(url(p));
        if (!r.ok) { const e = new Error(`${p}: ${r.status}`); e.fatal = r.status === 404; throw e; }
        const b = await r.arrayBuffer(); progress.bytes += b.byteLength; return b;
      } catch (e) { if (e.fatal || i >= 2) throw e; await new Promise(r => setTimeout(r, 300 * (i + 1))); }
    }
  } finally { progress.got++; }
}

const cache = new Map();
function once(key, path, make) {
  if (!cache.has(key)) cache.set(key, { path, job: make().catch(e => { cache.delete(key); throw e; }) });
  return cache.get(key).job;
}
export const pack = p => once('p:' + p, p, async () => readPack(await bytes(p)));

export async function image(p, max = config.maxTex) {
  const blob = new Blob([await bytes(p)]);
  const o = { premultiplyAlpha: 'none', colorSpaceConversion: 'none', imageOrientation: 'none' };
  let img = await createImageBitmap(blob, o);
  const k = max / Math.max(img.width, img.height);
  if (k < 1) {
    const small = await createImageBitmap(img, { ...o, resizeWidth: Math.max(1, Math.round(img.width * k)), resizeHeight: Math.max(1, Math.round(img.height * k)), resizeQuality: 'high' });
    img.close(); img = small;
  }
  return img;
}

// Kit textures use the glTF convention: v = 0 at the top of the image.
export function texture(p, { srgb = true, repeat = true, mips = true, max = config.maxTex } = {}) {
  return once(`t:${p}:${srgb}:${repeat}:${max}`, p, async () => {
    const t = new THREE.Texture(await image(p, max));
    t.flipY = false; t.colorSpace = srgb ? THREE.SRGBColorSpace : THREE.NoColorSpace;
    if (repeat) t.wrapS = t.wrapT = THREE.RepeatWrapping;
    t.generateMipmaps = mips; t.minFilter = mips ? THREE.LinearMipmapLinearFilter : THREE.LinearFilter;
    t.anisotropy = mips ? config.anisotropy : 1; t.needsUpdate = true; t.name = p; t.userData.kit = true;
    return t;
  });
}

// Releases cached entries whose path fails keep(path).
export function trim(keep = () => false) {
  for (const [k, { path, job }] of cache) {
    if (keep(path)) continue;
    cache.delete(k);
    job.then(v => { if (v?.isTexture) { v.dispose(); v.image?.close?.(); } }, () => {});
  }
}
