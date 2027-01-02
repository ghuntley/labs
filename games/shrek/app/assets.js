// Asset loading with cache stamps. Paths are relative to games/shrek/, e.g. 'assets/swamp/hut.glb'.
import * as THREE from '../vendor/three.module.min.js';
import { GLTFLoader } from '../vendor/addons/loaders/GLTFLoader.js';
import { MeshoptDecoder } from '../vendor/addons/libs/meshopt_decoder.module.js';
import { STAMPS } from './stamps.js';

const ROOT = new URL('../', import.meta.url), cache = new Map(), progress = { done: 0, total: 0 };
let loader, epoch = 0;
const url = p => { p = p.replace(/^\.?\//, ''); const u = new URL(p, ROOT); if (STAMPS[p]) u.search = 'v=' + STAMPS[p]; return u.href; };
function once(key, make) {
  let e = cache.get(key);
  if (!e) { progress.total++; e = { p: make().finally(() => progress.done++) }; e.p.catch(() => cache.delete(key)); cache.set(key, e); }
  e.used = epoch; return e.p;
}
const get = p => fetch(url(p)).then(r => { if (!r.ok) throw new Error(`${r.status} loading ${p}`); return r; });
export function disposeTree(root) {
  root.traverse(n => { n.geometry?.dispose(); for (const m of [].concat(n.material || [])) { for (const k in m) if (m[k]?.isTexture) m[k].dispose(); } });
}
export const assets = {
  url, progress,
  gltf: p => once('g|' + p, () => (loader ||= new GLTFLoader().setMeshoptDecoder(MeshoptDecoder)).loadAsync(url(p))),
  // o: { srgb, repeat, flipY, aniso }
  texture: (p, o = {}) => once(`t|${p}|${o.srgb ? 1 : 0}${o.repeat ? 1 : 0}`, () => new THREE.TextureLoader().loadAsync(url(p)).then(t => {
    if (o.srgb) t.colorSpace = THREE.SRGBColorSpace; if (o.repeat) t.wrapS = t.wrapT = THREE.RepeatWrapping; if (o.flipY !== undefined) t.flipY = o.flipY; t.anisotropy = o.aniso ?? 4; return t; })),
  bytes: p => once('b|' + p, () => get(p).then(r => r.arrayBuffer())),
  json: p => once('j|' + p, () => get(p).then(r => r.json())),
  prefetch: p => fetch(url(p)).catch(() => {}),
  // Between chapters: free GPU memory of realm assets not used lately.
  trim(keep = 1) { epoch++; for (const [k, e] of cache) if (epoch - e.used > keep && /assets\/(swamp|duloc|wilds)\//.test(k)) { if (k[0] === 'g') e.p.then(g => disposeTree(g.scene), () => {}); if (k[0] === 't') e.p.then(t => t.dispose(), () => {}); } },
};
