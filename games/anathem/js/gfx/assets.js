// Loads the packed meshes and textures built by tests/anathem/art.
import * as THREE from './three.js';
import { inflate } from '../../core/inflate.js';

const base = new URL('../../assets/', import.meta.url);
const REV = 'd814404a'; // set by tests/anathem/stamp.mjs
export const assetUrl = name => new URL(`${name}?v=${REV}`, base).href;

const TYPES = { f32: Float32Array, i16: Int16Array, u16: Uint16Array, u8: Uint8Array, i8: Int8Array, u32: Uint32Array };
const cache = new Map();
const once = (k, f) => { if (!cache.has(k)) cache.set(k, f().catch(e => { cache.delete(k); throw e; })); return cache.get(k); };

let native = null;
try { new DecompressionStream('deflate-raw'); native = true; } catch { native = false; }
// Phones drop requests; try again before giving up.
async function get(url) {
  for (let i = 0; ; i++) {
    try { const r = await fetch(url); if (r.ok) return new Uint8Array(await r.arrayBuffer()); if (r.status === 404 || i > 1) throw new Error('missing ' + url); }
    catch (e) { if (i > 1 || /^missing/.test(e.message)) throw e; }
    await new Promise(r => setTimeout(r, 400 * (i + 1)));
  }
}
async function bytes(name) {
  const raw = await get(assetUrl(name));
  if (native) try { return new Uint8Array(await new Response(new Blob([raw]).stream().pipeThrough(new DecompressionStream('deflate-raw'))).arrayBuffer()); } catch { /* fall through */ }
  return inflate(raw);
}
function header(b) {
  const n = new DataView(b.buffer, b.byteOffset).getUint32(0, true);
  return { head: JSON.parse(new TextDecoder().decode(b.subarray(4, 4 + n))), off: 4 + n };
}
export function pack(name) {
  return once(name, async () => {
    const b = await bytes(name + '.bin'), { head, off } = header(b), v = {};
    for (const [k, [t, o, n]] of Object.entries(head.views)) {
      const T = TYPES[t]; v[k] = new T(b.buffer.slice(b.byteOffset + off + o, b.byteOffset + off + o + n * T.BYTES_PER_ELEMENT));
    }
    return { ...head, v };
  });
}

export function kit() {
  return once('kit', async () => {
    const b = await bytes('kit.bin'), { head, off } = header(b);
    const view = (T, o, n) => new T(b.buffer, b.byteOffset + off + o, n);
    const pieces = {};
    for (const [name, e] of Object.entries(head.pieces)) {
      const nv = e.nv, qp = view(Uint16Array, e.p, nv * 3), qn = view(Int8Array, e.n, nv * 3), qu = view(Int16Array, e.uv, nv * 2);
      const pos = new Float32Array(nv * 3), nrm = new Float32Array(nv * 3), uv = new Float32Array(nv * 2);
      for (let i = 0; i < nv; i++) {
        for (let k = 0; k < 3; k++) { pos[i * 3 + k] = e.lo[k] + qp[k * nv + i] / 65535 * e.ext[k]; nrm[i * 3 + k] = qn[k * nv + i] / 127; }
        uv[i * 2] = qu[i] / 512; uv[i * 2 + 1] = qu[nv + i] / 512;
      }
      pieces[name] = { name, nv, pos, nrm, uv, col: view(Uint8Array, e.c, nv * 4), index: view(e.big ? Uint32Array : Uint16Array, e.i, e.ni),
        groups: e.g.map(([m, start, count]) => ({ mat: head.mats[m], start, count })), marks: e.m || {}, lo: e.lo, hi: e.lo.map((v, k) => v + e.ext[k]) };
    }
    return pieces;
  });
}

let aniso = 4, maxTex = 4096;
export const setTexQuality = (a, m) => { aniso = a; maxTex = m; };
const loader = new THREE.ImageLoader(), loaded = new Map();
const KEEP = new Set(['noise', 'wear', 'streak', 'grime', 'suit', 'suit_n', 'eye', 'cloth', 'cloth_n', 'skin_m', 'hair']);
// Free the graphics memory of textures the current scene does not use. They
// return by themselves if needed again.
export function trimTextures(root, also = []) {
  const used = new Set(also);
  const see = m => { if (!m) return; for (const k of ['map', 'normalMap']) if (m[k]) used.add(m[k]); for (const u of Object.values(m.uniforms || m.userData.u || {})) if (u.value?.isTexture) used.add(u.value); };
  root.traverse(o => { if (Array.isArray(o.material)) o.material.forEach(see); else see(o.material); });
  let n = 0; for (const [name, t] of loaded) if (!used.has(t) && !KEEP.has(name)) { t.dispose(); n++; }
  return n;
}
export function tex(name, { srgb = true, repeat = true, clamp = false } = {}) {
  return once('t:' + name, () => new Promise((res, rej) => { const load = (tries) => loader.load(assetUrl(name + '.webp'), img => {
    let src = img;
    if (img.width > maxTex && !name.startsWith('sky') && name !== 'decal' && name !== 'props' && name !== 'leaf' && name !== 'hair') {
      const c = document.createElement('canvas'); c.width = maxTex; c.height = Math.round(img.height * maxTex / img.width);
      c.getContext('2d').drawImage(img, 0, 0, c.width, c.height); src = c;
    }
    const t = new THREE.Texture(src);
    t.colorSpace = srgb ? THREE.SRGBColorSpace : THREE.NoColorSpace;
    if (repeat && !clamp) t.wrapS = t.wrapT = THREE.RepeatWrapping;
    t.anisotropy = aniso; t.needsUpdate = true; loaded.set(name, t); res(t);
  }, undefined, () => (tries ? setTimeout(() => load(tries - 1), 500) : rej(new Error('missing ' + name)))); load(2); }));
}
