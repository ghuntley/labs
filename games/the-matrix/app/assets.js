// Asset loading with content-hash cache stamps, de-duplication and progress.
import * as THREE from '../vendor/three.module.min.js';
import { GLTFLoader } from '../vendor/addons/loaders/GLTFLoader.js';
import { MeshoptDecoder } from '../vendor/addons/libs/meshopt_decoder.module.js';
import { STAMPS } from './stamps.js';

const ROOT = new URL('../', import.meta.url);
// path is relative to games/the-matrix/, e.g. 'assets/gfx/brick_c.webp'.
export function url(path) { const p = path.replace(/^\.?\//, ''); const u = new URL(p, ROOT); if (STAMPS[p]) u.search = '?v=' + STAMPS[p]; return u.href; }

const cache = new Map();
export const progress = { total: 0, done: 0, onchange: null };
function track(key, make) {
  if (cache.has(key)) return cache.get(key);
  progress.total++; progress.onchange?.();
  const p = make().finally(() => { progress.done++; progress.onchange?.(); });
  p.catch(() => cache.delete(key));
  cache.set(key, p); return p;
}
export function release(prefix) { for (const k of [...cache.keys()]) if (k.includes(prefix)) cache.delete(k); }

let gltf;
const loader = () => (gltf ||= new GLTFLoader().setMeshoptDecoder(MeshoptDecoder));
export const assets = {
  url, release, progress,
  // Resolves to the shared gltf ({scene, animations, ...}). Clone before mutating.
  gltf: path => track('g:' + path, () => loader().loadAsync(url(path))),
  texture: (path, o = {}) => track(`t:${path}:${o.srgb ? 1 : 0}:${o.repeat ? 1 : 0}`, () => new THREE.TextureLoader().loadAsync(url(path)).then(t => {
    if (o.srgb) t.colorSpace = THREE.SRGBColorSpace;
    if (o.repeat) t.wrapS = t.wrapT = THREE.RepeatWrapping;
    if (o.flipY !== undefined) t.flipY = o.flipY;
    t.anisotropy = o.aniso ?? 4; return t;
  })),
  buffer: path => track('b:' + path, () => fetch(url(path)).then(r => { if (!r.ok) throw new Error(`${r.status} ${path}`); return r.arrayBuffer(); })),
  json: path => track('j:' + path, () => fetch(url(path)).then(r => { if (!r.ok) throw new Error(`${r.status} ${path}`); return r.json(); })),
  // Warm the HTTP cache without decoding.
  prefetch: path => fetch(url(path), { priority: 'low' }).catch(() => {}),
};
