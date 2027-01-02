// Loads the packed meshes and baked maps produced by tests/live-free-or-die/art.
import * as THREE from './three.js';

const base = new URL('../../assets/', import.meta.url);
const REV = '775b5b4f'; // set by tests/live-free-or-die/stamp.mjs
export const assetUrl = name => new URL(`${name}?v=${REV}`, base).href;

export async function inflate(buf) {
  const stream = new Blob([buf]).stream().pipeThrough(new DecompressionStream('deflate-raw'));
  return new Uint8Array(await new Response(stream).arrayBuffer());
}

// Decode a packed model into plain typed arrays (no three.js needed).
export function decodeModel(bytes) {
  const dv = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
  const hl = dv.getUint32(0, true);
  const head = JSON.parse(new TextDecoder().decode(bytes.subarray(4, 4 + hl)));
  let off = 4 + hl;
  const take = (Type, n) => {
    const size = n * Type.BYTES_PER_ELEMENT;
    const copy = bytes.slice(off, off + size); off += size;
    return new Type(copy.buffer);
  };
  const meshes = head.meshes.map(m => {
    const { nv, ni, lo, ext } = m;
    const qp = take(Uint16Array, nv * 3), qt = take(Uint16Array, nv * 2), qn = take(Int8Array, nv * 3);
    const grp = take(Uint8Array, nv), ex = take(Uint8Array, nv * 2);
    const index = take(m.big ? Uint32Array : Uint16Array, ni);
    const pos = new Float32Array(nv * 3), nrm = new Float32Array(nv * 3), uv = new Float32Array(nv * 2);
    const aux = new Uint8Array(nv * 4);
    for (let i = 0; i < nv; i++) {
      for (let k = 0; k < 3; k++) { pos[i * 3 + k] = lo[k] + qp[k * nv + i] / 65535 * ext[k]; nrm[i * 3 + k] = qn[k * nv + i] / 127; }
      uv[i * 2] = qt[i] / 65535; uv[i * 2 + 1] = qt[nv + i] / 65535;
      aux[i * 4] = grp[i]; aux[i * 4 + 1] = ex[i]; aux[i * 4 + 2] = ex[nv + i];
    }
    return { pos, nrm, uv, aux, index };
  });
  return { marks: head.marks, meshes };
}

export async function loadModel(name) {
  const r = await fetch(assetUrl(name + '.bin'));
  if (!r.ok) throw new Error('missing ' + name);
  const m = decodeModel(await inflate(await r.arrayBuffer()));
  m.geos = m.meshes.map(d => {
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.BufferAttribute(d.pos, 3));
    g.setAttribute('normal', new THREE.BufferAttribute(d.nrm, 3));
    g.setAttribute('uv', new THREE.BufferAttribute(d.uv, 2));
    g.setAttribute('aux', new THREE.BufferAttribute(d.aux, 4, false));
    g.setIndex(new THREE.BufferAttribute(d.index, 1));
    g.computeBoundingSphere(); g.computeBoundingBox();
    return g;
  });
  return m;
}

const loader = new THREE.TextureLoader();
export function loadTex(name, { srgb = false, repeat = false, aniso = 4, flip = true, mips = true } = {}) {
  return new Promise((res, rej) => loader.load(assetUrl(name), t => {
    t.colorSpace = srgb ? THREE.SRGBColorSpace : THREE.NoColorSpace;
    if (repeat) t.wrapS = t.wrapT = THREE.RepeatWrapping;
    t.anisotropy = aniso; t.flipY = flip;
    if (!mips) { t.generateMipmaps = false; t.minFilter = THREE.LinearFilter; }
    res(t);
  }, undefined, () => rej(new Error('missing ' + name))));
}
