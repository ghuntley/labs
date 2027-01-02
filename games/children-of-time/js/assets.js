// Asset loading: packed meshes from the Blender pipeline, textures, glTF cast and skies.
import * as THREE from '../../skyspine/vendor/three.module.min.js';
import { GLTFLoader, RGBELoader, MeshoptDecoder } from '../vendor/addons.js';

const REV = '69420bfa';
export const url = f => `assets/${f}?v=${REV}`;
const cache = new Map();
const once = (k, f) => { if (!cache.has(k)) cache.set(k, f().catch(e => { cache.delete(k); throw e; })); return cache.get(k); };
export const settings = { aniso: 4, lowTex: false };

export function parsePack(buf) {
  const dv = new DataView(buf);
  if (dv.getUint32(0, true) !== 0x31544f43) throw new Error('bad pack');
  const hl = dv.getUint32(4, true);
  const h = JSON.parse(new TextDecoder().decode(new Uint8Array(buf, 8, hl)));
  let o = 8 + hl; const part = {};
  for (const k of ['p', 'n', 'uv', 'c', 'b', 'e', 'i']) if (h.sizes[k] !== undefined) { part[k] = o; o += h.sizes[k]; }
  const n = h.nv;
  const qp = new Uint16Array(buf, part.p, n * 3), pos = new Float32Array(n * 3);
  for (let i = 0; i < n * 3; i++) pos[i] = h.lo[i % 3] + qp[i] / 65535 * h.ext[i % 3];
  const quv = new Uint16Array(buf, part.uv, n * 2), uv = new Float32Array(n * 2);
  for (let i = 0; i < n * 2; i++) uv[i] = h.ulo[i & 1] + quv[i] / 65535 * h.uext[i & 1];
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.BufferAttribute(pos, 3));
  g.setAttribute('normal', new THREE.BufferAttribute(new Int8Array(buf, part.n, n * 3), 3, true));
  g.setAttribute('uv', new THREE.BufferAttribute(uv, 2));
  g.setAttribute('color', new THREE.BufferAttribute(new Uint8Array(buf, part.c, n * 3), 3, true));
  if (part.b !== undefined) {
    const b = new Uint8Array(buf, part.b, n), si = new Uint16Array(n * 4), sw = new Float32Array(n * 4);
    for (let i = 0; i < n; i++) { si[i * 4] = b[i]; sw[i * 4] = 1; }
    g.setAttribute('skinIndex', new THREE.BufferAttribute(si, 4));
    g.setAttribute('skinWeight', new THREE.BufferAttribute(sw, 4));
  }
  g.setIndex(new THREE.BufferAttribute(h.big ? new Uint32Array(buf, part.i, h.ni) : new Uint16Array(buf, part.i, h.ni), 1));
  h.groups.forEach(([, s, c], i) => g.addGroup(s, c, i));
  if (part.e !== undefined) g.userData.bevel = new Uint8Array(buf, part.e, n);
  g.computeBoundingSphere(); g.computeBoundingBox();
  return { geo: g, head: h, mats: h.groups.map(x => x[0]) };
}

const bin = f => fetch(url(f)).then(r => { if (!r.ok) throw new Error(`${f}: ${r.status}`); return r.arrayBuffer(); });
export const pack = name => once('p:' + name, () => bin(name + '.bin').then(parsePack));

const loader = new THREE.TextureLoader();
export function tex(name, { srgb = false, repeat = true, ext = 'webp' } = {}) {
  return once(`t:${name}:${srgb}`, () => loader.loadAsync(url(`${name}.${ext}`)).then(t => {
    t.flipY = false;
    if (srgb) t.colorSpace = THREE.SRGBColorSpace;
    if (repeat) t.wrapS = t.wrapT = THREE.RepeatWrapping;
    t.anisotropy = settings.aniso;
    if (settings.lowTex && t.image.width > 512) {
      const c = document.createElement('canvas'); c.width = t.image.width / 2; c.height = t.image.height / 2;
      c.getContext('2d').drawImage(t.image, 0, 0, c.width, c.height); t.image = c; t.needsUpdate = true;
    }
    return t;
  }));
}

let gl;
export function gltf(name) {
  gl ??= new GLTFLoader().setMeshoptDecoder(MeshoptDecoder);
  return once('g:' + name, () => gl.loadAsync(url(name + '.glb')));
}
export const hdr = name => once('h:' + name, () => new RGBELoader().loadAsync(url(name + '.hdr')).then(t => { t.mapping = THREE.EquirectangularReflectionMapping; return t; }));
export const audio = name => bin(name + '.mp3');
