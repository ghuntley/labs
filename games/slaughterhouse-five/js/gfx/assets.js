import * as THREE from '../../../skyspine/vendor/three.module.min.js';
export { THREE };

const REV = '05332b96';
const BASE = new URL("../../assets/", import.meta.url).href;
export const url = f => `${BASE}${f}?v=${REV}`;
const T = { f32: Float32Array, i16: Int16Array, u16: Uint16Array, i8: Int8Array, u8: Uint8Array, u32: Uint32Array };
const cache = new Map();
export const loading = { pending: 0, done: 0, failed: 0, aniso: 4, texScale: 1 };

function once(key, make) {
  let p = cache.get(key);
  if (!p) {
    loading.pending++;
    p = make().then(v => { loading.pending--; loading.done++; return v; }, e => { loading.pending--; loading.failed++; cache.delete(key); throw e; });
    cache.set(key, p);
  }
  return p;
}

async function bytes(f) {
  for (let i = 0; ; i++) {
    try {
      const r = await fetch(url(f));
      if (!r.ok) throw new Error(`${f}: ${r.status}`);
      return await r.arrayBuffer();
    } catch (e) { if (i >= 2) throw e; await new Promise(r => setTimeout(r, 400 * (i + 1))); }
  }
}
export const raw = f => once(f, () => bytes(f));

export const pack = name => once(name + '.bin', async () => {
  let buf = await bytes(name + '.bin');
  const u8 = new Uint8Array(buf, 0, 2);
  if (u8[0] === 0x1f && u8[1] === 0x8b) buf = await new Response(new Blob([buf]).stream().pipeThrough(new DecompressionStream('gzip'))).arrayBuffer();
  const n = new DataView(buf).getUint32(0, true);
  const head = JSON.parse(new TextDecoder().decode(new Uint8Array(buf, 4, n)));
  const base = 4 + n;
  const get = ([o, len, t]) => new T[t](buf, base + o, len);
  return { head, get };
});

export function unbox(q, box) {
  const out = new Float32Array(q.length);
  for (let i = 0; i < q.length; i++) { const k = i % 3; out[i] = box[k] + q[i] / 65535 * box[k + 3]; }
  return out;
}

function image(f) {
  return new Promise((res, rej) => { const im = new Image(); im.decoding = 'async'; im.onload = () => res(im); im.onerror = () => rej(new Error(f)); im.src = url(f); });
}

const held = new Set();
/** Hands back the graphics memory of every texture. Those still in use are uploaded again when next drawn. */
export function releaseTextures() { for (const t of held) t.dispose(); }

/** srgb colour or linear data texture. */
export function tex(name, { srgb = true, repeat = true, flip = true } = {}) {
  return once(`t:${name}:${srgb}:${repeat}`, async () => {
    let im = await image(name + '.webp');
    if (loading.texScale < 1 && im.width > 256) {
      const c = document.createElement('canvas'); c.width = Math.max(128, im.width * loading.texScale); c.height = Math.max(128, im.height * loading.texScale);
      c.getContext('2d').drawImage(im, 0, 0, c.width, c.height); im = c;
    }
    const t = new THREE.Texture(im);
    t.colorSpace = srgb ? THREE.SRGBColorSpace : THREE.NoColorSpace;
    if (repeat) t.wrapS = t.wrapT = THREE.RepeatWrapping;
    t.flipY = flip; t.anisotropy = loading.aniso; t.needsUpdate = true; held.add(t);
    return t;
  });
}
