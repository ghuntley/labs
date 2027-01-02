// Builds stand-in geometry that carries relief data. The geometry a set owns is never changed.
import * as THREE from '../vendor/three.module.min.js';
import { FAR, NOCUT } from './geom.js';
import { frameFrom, occupyWith, makeSpace, studyArrays } from './study.js';

const ver = a => (a.isInterleavedBufferAttribute ? a.data.version : a.version);
const usage = a => (a.isInterleavedBufferAttribute ? a.data.usage : a.usage);

export const triCount = g => ((g.index ? g.index.count : g.attributes.position?.count || 0) / 3) | 0;

// Whether a geometry is the plain, static kind that can be analysed.
export function eligible(o, g) {
  if (!g?.isBufferGeometry || g.isInstancedBufferGeometry || o.customDepthMaterial || o.isSkinnedMesh || o.isBatchedMesh || o.isInstancedMesh && o.morphTexture) return false;
  const P = g.attributes.position;
  if (!P || P.itemSize < 3 || P.isGLBufferAttribute || P.count < 3) return false;
  if (g.morphAttributes && (g.morphAttributes.position || g.morphAttributes.normal)) return false;
  if (g.indirect) return false;
  for (const k in g.attributes) { const a = g.attributes[k]; if (a.isInstancedBufferAttribute || a.isGLBufferAttribute || usage(a) !== THREE.StaticDrawUsage || a.gpuType === THREE.IntType) return false; }
  if (g.index && usage(g.index) !== THREE.StaticDrawUsage) return false;
  if (g.drawRange.start !== 0 || g.drawRange.count !== Infinity) return false;
  return true;
}

export function read3(a, sx = 1, sy = 1, sz = 1) {
  const n = a.count, out = new Float32Array(n * 3);
  if (!a.isInterleavedBufferAttribute && !a.normalized && a.itemSize === 3) {
    const s = a.array; for (let i = 0; i < n * 3; i += 3) { out[i] = s[i] * sx; out[i + 1] = s[i + 1] * sy; out[i + 2] = s[i + 2] * sz; }
  } else for (let i = 0; i < n; i++) { out[i * 3] = a.getX(i) * sx; out[i * 3 + 1] = a.getY(i) * sy; out[i * 3 + 2] = a.getZ(i) * sz; }
  return out;
}
export function readIndex(g) {
  if (g.index) { const a = g.index.array; return a instanceof Uint32Array || a instanceof Uint16Array ? a.subarray(0, g.index.count) : Uint32Array.from(a); }
  const n = g.attributes.position.count, I = new Uint32Array(n); for (let i = 0; i < n; i++) I[i] = i; return I;
}

// Copies an attribute into a new vertex order, keeping its storage type.
function remap(a, src, n) {
  const k = a.itemSize, il = a.isInterleavedBufferAttribute, s = il ? a.data.array : a.array;
  const stride = il ? a.data.stride : k, off = il ? a.offset : 0;
  const out = new s.constructor(n * k);
  for (let i = 0; i < n; i++) { const p = src[i] * stride + off, q = i * k; for (let j = 0; j < k; j++) out[q + j] = s[p + j]; }
  return new THREE.BufferAttribute(out, k, a.normalized);
}

const stamp = g => { let v = g.index ? g.index.version * 7 : 0; for (const k in g.attributes) v = v * 31 + ver(g.attributes[k]) + 1 | 0; return v; };

// Packs slopes into normalised shorts; NOCUT becomes the largest value.
function slopes(S, n) { const o = new Int16Array(n * 4); for (let i = 0; i < n * 4; i++) o[i] = Math.round(Math.max(-1, Math.min(1, S[i] / 16)) * 32767); return new THREE.BufferAttribute(o, 4, true); }

/**
 * Stand-in for `g` carrying analysis `r`. `cut` keeps silhouette data.
 * Returns a record {geo, src, cut, free(), stale()}.
 */
export function standIn(g, r, cut) {
  const nv = g.attributes.position.count;
  // Keep the original vertex order when no vertex had to be split, so buffers are shared.
  const seen = new Int32Array(nv).fill(-1); let shared = true;
  for (let i = 0; i < r.count; i++) { const v = r.src[i]; if (seen[v] >= 0) { shared = false; break; } seen[v] = i; }
  const n = shared ? nv : r.count;
  const lay = (A, k, fill) => {
    if (!shared) return A.slice(0, n * k);
    const o = new Float32Array(n * k);
    for (let v = 0; v < n; v++) { const i = seen[v]; for (let j = 0; j < k; j++) o[v * k + j] = i >= 0 ? A[i * k + j] : fill[j]; }
    return o;
  };
  const geo = new THREE.BufferGeometry();
  geo.type = g.type; geo.parameters = g.parameters; geo.name = g.name; geo.userData = g.userData;
  geo.groups = g.groups; geo.drawRange = g.drawRange;
  if (!g.boundingSphere) g.computeBoundingSphere();
  geo.boundingSphere = g.boundingSphere; geo.boundingBox = g.boundingBox;
  const lent = [];
  for (const k in g.attributes) {
    if (shared) { geo.attributes[k] = g.attributes[k]; lent.push(k); } else geo.attributes[k] = remap(g.attributes[k], r.src, n);
  }
  if (shared) geo.index = g.index;
  else geo.setIndex(new THREE.BufferAttribute(n > 65535 ? r.index : Uint16Array.from(r.index), 1));
  geo.attributes.rlA = new THREE.BufferAttribute(lay(r.A, 4, [FAR, FAR, FAR, FAR]), 4);
  geo.attributes.rlB = new THREE.BufferAttribute(lay(r.B, 4, [FAR, FAR, FAR, 1]), 4);
  if (cut) {
    geo.attributes.rlS = slopes(r.S ? lay(r.S, 4, [NOCUT, NOCUT, NOCUT, NOCUT]) : new Float32Array(n * 4).fill(NOCUT), n);
    geo.attributes.rlK = new THREE.BufferAttribute(r.K ? lay(r.K, 4, [0, 0, 0, 0]) : new Float32Array(n * 4), 4);
    geo.attributes.rlK2 = new THREE.BufferAttribute(r.K2 ? lay(r.K2, 2, [0, 0]) : new Float32Array(n * 2), 2);
  }
  const P = g.attributes.position, I = g.index, st = stamp(g), keys = Object.keys(g.attributes).length;
  const rec = {
    geo, src: g, cut, shared, up: -1, stats: r.stats, dead: false,
    // True once somebody edited the source.
    stale() { return g.attributes.position !== P || g.index !== I || stamp(g) !== st || g.drawRange.count !== Infinity || g.drawRange.start !== 0 || Object.keys(g.attributes).length !== keys; },
    quick() { return g.attributes.position !== P || g.index !== I || ver(P) !== pv || (I !== null && I.version !== iv) || g.drawRange.count !== Infinity; },
    free() {
      if (rec.dead) return; rec.dead = true;
      g.removeEventListener('dispose', onDrop);
      // Disposing frees every buffer attached, including those lent by the source.
      for (const k of lent) delete geo.attributes[k];
      if (shared) geo.index = null;
      geo.dispose();
    },
  };
  const pv = ver(P), iv = I ? I.version : 0;
  // When the source's buffers go, lent ones go with them; rebuild bindings on next use.
  const onDrop = () => { if (shared) { for (const k of lent) delete geo.attributes[k]; geo.index = null; geo.dispose(); for (const k of lent) geo.attributes[k] = g.attributes[k]; geo.index = g.index; rec.up = -1; } };
  g.addEventListener('dispose', onDrop);
  return rec;
}

// three.js uploads vertex buffers only for geometry it finds on objects while gathering a frame.
export function createUploader(renderer) {
  const scene = new THREE.Scene(), cam = new THREE.PerspectiveCamera(), mat = new THREE.MeshBasicMaterial({ visible: false });
  mat.userData.noMx = true;
  let rt = null;
  return {
    upload(list) {
      if (!list.length) return;
      rt ||= new THREE.WebGLRenderTarget(1, 1, { depthBuffer: false });
      for (const rec of list) { const m = new THREE.Mesh(rec.geo, mat); m.frustumCulled = false; m.matrixAutoUpdate = false; scene.children.push(m); m.parent = scene; }
      const prev = renderer.getRenderTarget(), ac = renderer.autoClear, sm = renderer.shadowMap.autoUpdate, face = renderer.getActiveCubeFace?.() || 0;
      try { renderer.autoClear = false; renderer.shadowMap.autoUpdate = false; renderer.setRenderTarget(rt); renderer.render(scene, cam); }
      finally { renderer.setRenderTarget(prev, face); renderer.autoClear = ac; renderer.shadowMap.autoUpdate = sm; scene.children.length = 0; }
    },
    reset() { rt = null; },
    dispose() { rt?.dispose(); mat.dispose(); },
  };
}

// ------------------------------------------------------------------ placement
const _m = new THREE.Matrix4(), _i = new THREE.Matrix4();
export const matrixAt = (o, k = 0) => { _m.copy(o.matrixWorld); if (o.isInstancedMesh && o.count > 0) { o.getMatrixAt(k, _i); _m.multiply(_i); } return _m.elements.slice(); };
export const frameOf = o => frameFrom(matrixAt(o));

// Matrices under which an object's triangles stand in the world, within a triangle budget.
export function placements(o, budget) {
  if (!o.isInstancedMesh) return [o.matrixWorld.elements.slice()];
  const nt = triCount(o.geometry), out = [];
  for (let i = 0; i < o.count && (i + 1) * nt <= budget; i++) out.push(matrixAt(o, i));
  return out;
}
export function occupy(space, o, owner, budget) {
  const g = o.geometry, nt = triCount(g); if (!nt || !g.attributes.position) return 0;
  const P = read3(g.attributes.position), I = readIndex(g), ms = placements(o, o.isInstancedMesh ? budget : Infinity);
  for (const M of ms) occupyWith(space, P, I, M, owner);
  return nt * ms.length;
}
export const arrays = g => ({ P: read3(g.attributes.position), N: g.attributes.normal ? read3(g.attributes.normal) : null, I: readIndex(g) });
export function study(g, F, o) { const a = arrays(g); return studyArrays(a.P, a.N, a.I, F, o); }
export { makeSpace };

// ------------------------------------------------------------------ worker
// A worker does not see the page's import map, which carries the cache stamps. So its modules
// are fetched here at their stamped addresses and handed over as blobs.
const IMPORT = /(\bfrom\s*|\bimport\s*)(['"])(\.{1,2}\/[^'"]+)\2/g;
export async function stampedWorker(url) {
  const made = new Map(), stamp = u => (import.meta.resolve ? import.meta.resolve(u) : u);
  const build = async u => {
    if (made.has(u)) return made.get(u);
    const res = await fetch(stamp(u)); if (!res.ok) throw new Error(`${u}: ${res.status}`);
    let src = await res.text();
    const deps = new Map();
    for (const m of src.matchAll(IMPORT)) if (!deps.has(m[3])) deps.set(m[3], await build(new URL(m[3], u).href));
    src = src.replace(IMPORT, (_, a, q, d) => `${a}${q}${deps.get(d)}${q}`);
    const b = URL.createObjectURL(new Blob([src], { type: 'text/javascript' }));
    made.set(u, b); return b;
  };
  const free = () => { for (const b of made.values()) URL.revokeObjectURL(b); made.clear(); };
  try { return { worker: new Worker(await build(url), { type: 'module' }), free }; } catch (e) { free(); throw e; }
}
