// Loads the packed model bundles and turns them into geometry for the kit shaders.
import * as THREE from '../vendor/three.module.min.js';
import { MeshoptDecoder } from '../vendor/addons/libs/meshopt_decoder.module.js';
import { MANIFEST } from './manifest.js';

const bundles = new Map(); // group -> { p, models: Map(name -> model), used }
let epoch = 0;

function parse(buf) {
  const dv = new DataView(buf), jl = dv.getUint32(12, true);
  const J = JSON.parse(new TextDecoder().decode(new Uint8Array(buf, 20, jl)));
  const bin = new Uint8Array(buf, 28 + jl, dv.getUint32(20 + jl, true));
  const view = i => { const e = J.bufferViews[i].extensions.EXT_meshopt_compression, out = new Uint8Array(e.count * e.byteStride); MeshoptDecoder.decodeGltfBuffer(out, e.count, e.byteStride, bin.subarray(e.byteOffset, e.byteOffset + e.byteLength), e.mode); return out; };
  const models = new Map();
  for (const ni of J.scenes[0].nodes) {
    const n = J.nodes[ni];
    const m = { name: n.name, ...n.extras, parts: [], geos: null };
    for (const ci of n.children || []) {
      const c = J.nodes[ci];
      m.parts.push({ name: c.name, pivot: c.translation, anim: c.extras || {}, prims: c.mesh === undefined ? [] : J.meshes[c.mesh].primitives.map(p => {
        const A = k => J.accessors[p.attributes[k]], ia = J.accessors[p.indices];
        return { ...p.extras, count: A('POSITION').count, get v() { return view(A('POSITION').bufferView); }, get e() { return p.attributes._E === undefined ? null : view(A('_E').bufferView); }, get i() { const b = view(ia.bufferView); return ia.componentType === 5123 ? new Uint16Array(b.buffer) : new Uint32Array(b.buffer); } };
      }) });
    }
    models.set(n.name, m);
  }
  return models;
}

export function geometry(prim) {
  const n = prim.count, raw = prim.v, u16 = new Uint16Array(raw.buffer), i8 = new Int8Array(raw.buffer), [ox, oy, oz, ps, ou, ov, us] = prim.q;
  const P = new Float32Array(n * 3), N = new Int8Array(n * 3), T = new Float32Array(n * 2), C = new Uint8Array(n * 4), M = new Uint8Array(n * 4), S = new Float32Array(n * 4);
  const er = prim.e, E = er ? new Float32Array(n * 4) : null, e16 = er && new Uint16Array(er.buffer);
  for (let i = 0; i < n; i++) {
    const b = i * 24, h = i * 12, i3 = i * 3, i4 = i * 4;
    P[i3] = ox + u16[h] * ps; P[i3 + 1] = oy + u16[h + 1] * ps; P[i3 + 2] = oz + u16[h + 2] * ps;
    N[i3] = i8[b + 8]; N[i3 + 1] = i8[b + 9]; N[i3 + 2] = i8[b + 10];
    T[i * 2] = ou + u16[h + 6] * us; T[i * 2 + 1] = ov + u16[h + 7] * us;
    for (let k = 0; k < 4; k++) { C[i4 + k] = raw[b + 16 + k]; M[i4 + k] = raw[b + 20 + k]; }
    const cv = raw[b + 11] / 40; S[i4] = cv * cv; S[i4 + 1] = raw[b + 6] / 255; S[i4 + 2] = (raw[b + 7] / 255) * 0.85;
    if (E) { let on = 0; for (let k = 0; k < 4; k++) { const v = e16[i4 + k]; E[i4 + k] = v === 65535 ? 1000 : v / 256; if (v !== 65535) on = 1; } S[i4 + 3] = on; }
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.BufferAttribute(P, 3)); g.setAttribute('normal', new THREE.BufferAttribute(N, 3, true)); g.setAttribute('uv', new THREE.BufferAttribute(T, 2));
  g.setAttribute('s3c', new THREE.BufferAttribute(C, 4, true)); g.setAttribute('s3m', new THREE.BufferAttribute(M, 4, true)); g.setAttribute('s3s', new THREE.BufferAttribute(S, 4));
  if (E) g.setAttribute('s3e', new THREE.BufferAttribute(E, 4));
  g.setIndex(new THREE.BufferAttribute(prim.i, 1)); g.computeBoundingSphere(); g.computeBoundingBox();
  g.userData.layer = prim.layer;
  return g;
}

export function loadBundle(R, group) {
  let b = bundles.get(group);
  if (b) { b.used = epoch; return b.p; }
  b = { used: epoch, models: null };
  const path = `assets/world/${group}.glb`;
  const get = R.assets?.buffer ? R.assets.buffer(path) : fetch(new URL('../' + path, import.meta.url)).then(r => r.arrayBuffer());
  b.p = Promise.all([get, MeshoptDecoder.ready]).then(([buf]) => { R.assets?.release?.('b:' + path); b.models = parse(buf); return b.models; });
  b.p.catch(e => { console.warn('world:', e.message); bundles.delete(group); });
  bundles.set(group, b); R.track?.(b.p);
  return b.p;
}

export const modelName = (kind, vi = 0, lod = 0) => { const v = MANIFEST[kind]?.v[vi]; return kind + (v ? '.' + v : '') + (lod ? '@' + lod : ''); };

// The decoded model, or null while its bundle is loading.
export function getModel(kind, vi = 0, lod = 0) {
  const e = MANIFEST[kind], b = e && bundles.get(e.g); if (!b?.models) return null;
  b.used = epoch;
  const m = (lod && b.models.get(modelName(kind, vi, lod))) || b.models.get(modelName(kind, vi));
  if (m && !m.geos) m.geos = m.parts.map(p => p.prims.map(geometry));
  return m || null;
}

// All parts of a model baked into one geometry per layer, for instancing.
export function merged(m) {
  if (m.merged) return m.merged;
  const by = {};
  m.parts.forEach((p, i) => m.geos[i].forEach(g => (by[g.userData.layer] ||= []).push([g, p.pivot])));
  m.merged = {};
  for (const k in by) {
    const L = by[k];
    if (L.length === 1 && !L[0][1].some(v => v)) { m.merged[k] = L[0][0]; continue; }
    m.merged[k] = mergeGeos(L.map(([g, p]) => ({ g, m: new THREE.Matrix4().makeTranslation(p[0], p[1], p[2]) })));
    m.merged[k].userData.layer = k; m.merged[k].userData.own = true;
  }
  return m.merged;
}

// Joins kit geometries placed by matrices. tint (sRGB bytes) recolours tintable vertices.
export function mergeGeos(list) {
  let nv = 0, ni = 0; for (const { g } of list) { nv += g.attributes.position.count; ni += g.index.count; }
  const P = new Float32Array(nv * 3), N = new Int8Array(nv * 3), T = new Float32Array(nv * 2), C = new Uint8Array(nv * 4), M = new Uint8Array(nv * 4), S = new Float32Array(nv * 4), I = nv > 65535 ? new Uint32Array(ni) : new Uint16Array(ni);
  const v = new THREE.Vector3(), nm = new THREE.Matrix3(); let ov = 0, oi = 0;
  for (const { g, m, tint } of list) {
    const a = g.attributes, n = a.position.count, p = a.position.array, q = a.normal.array; nm.getNormalMatrix(m);
    for (let i = 0; i < n; i++) {
      v.set(p[i * 3], p[i * 3 + 1], p[i * 3 + 2]).applyMatrix4(m); P[(ov + i) * 3] = v.x; P[(ov + i) * 3 + 1] = v.y; P[(ov + i) * 3 + 2] = v.z;
      v.set(q[i * 3], q[i * 3 + 1], q[i * 3 + 2]).applyMatrix3(nm).normalize(); N[(ov + i) * 3] = v.x * 127; N[(ov + i) * 3 + 1] = v.y * 127; N[(ov + i) * 3 + 2] = v.z * 127;
    }
    T.set(a.uv.array, ov * 2); C.set(a.s3c.array, ov * 4); M.set(a.s3m.array, ov * 4); S.set(a.s3s.array, ov * 4);
    for (let i = 0; i < n; i++) { const o = (ov + i) * 4; S[o + 3] = 0; if (tint && M[o + 3] & 1) { C[o] = tint[0]; C[o + 1] = tint[1]; C[o + 2] = tint[2]; C[o + 3] = 255; } }
    const idx = g.index.array; for (let i = 0; i < idx.length; i++) I[oi + i] = idx[i] + ov;
    ov += n; oi += idx.length;
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.BufferAttribute(P, 3)); g.setAttribute('normal', new THREE.BufferAttribute(N, 3, true)); g.setAttribute('uv', new THREE.BufferAttribute(T, 2));
  g.setAttribute('s3c', new THREE.BufferAttribute(C, 4, true)); g.setAttribute('s3m', new THREE.BufferAttribute(M, 4, true)); g.setAttribute('s3s', new THREE.BufferAttribute(S, 4));
  g.setIndex(new THREE.BufferAttribute(I, 1)); g.computeBoundingSphere(); g.computeBoundingBox();
  return g;
}

export function trimBundles(keep = 1) {
  epoch++;
  for (const [k, b] of bundles) if (b.models && epoch - b.used > keep) {
    for (const m of b.models.values()) { m.geos?.forEach(l => l.forEach(g => g.dispose())); if (m.merged) for (const g of Object.values(m.merged)) g.dispose(); }
    bundles.delete(k);
  }
}
