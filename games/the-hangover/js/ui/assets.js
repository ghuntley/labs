// The one way to load files under assets/. Adds cache stamps and shares results.
import * as THREE from '../../vendor/three.js';
import { STAMPS } from './stamps.js';

const base = new URL('../../', import.meta.url);
export function url(path) {
  const dir = path.split('/')[1], v = STAMPS[dir];
  return new URL(path, base).href + (v ? `?v=${v}` : '');
}
const cache = new Map();
const once = (key, make) => { if (!cache.has(key)) cache.set(key, make().catch(e => { cache.delete(key); throw e; })); return cache.get(key); };
const get = async path => { const r = await fetch(url(path)); if (!r.ok) throw new Error(`${path}: ${r.status}`); return r; };
let loader;

export const assets = {
  url,
  buffer: path => once('b' + path, async () => (await get(path)).arrayBuffer()),
  json: path => once('j' + path, async () => (await get(path)).json()),
  text: path => once('t' + path, async () => (await get(path)).text()),
  // o: { srgb = true, repeat = false, flipY }
  texture: (path, o = {}) => once(`x${path}${JSON.stringify(o)}`, async () => {
    const t = await new THREE.TextureLoader().loadAsync(url(path));
    if (o.srgb !== false) t.colorSpace = THREE.SRGBColorSpace;
    if (o.repeat) t.wrapS = t.wrapT = THREE.RepeatWrapping;
    if (o.flipY === false) t.flipY = false;
    t.anisotropy = 4; return t;
  }),
  hdr: path => once('h' + path, async () => { const t = await new (path.endsWith('.exr') ? THREE.EXRLoader : THREE.HDRLoader)().loadAsync(url(path)); t.mapping = THREE.EquirectangularReflectionMapping; return t; }),
  // The parsed glTF. Clone before adding it to a scene twice (SkeletonUtils.clone for skinned meshes).
  gltf: path => once('g' + path, async () => {
    loader ||= new THREE.GLTFLoader().setMeshoptDecoder(THREE.MeshoptDecoder);
    const buf = await (await get(path)).arrayBuffer();
    return loader.parseAsync(buf, url(path).replace(/[^/]*$/, ''));
  }),
  // Forget cached files for which drop(path) is true.
  forget(drop) { for (const k of [...cache.keys()]) if (drop(k.slice(1))) cache.delete(k); },
};
