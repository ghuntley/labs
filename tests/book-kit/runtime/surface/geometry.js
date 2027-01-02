// Prepares BufferGeometry for relief and ageing, and makes metric UVs for host geometry.
import * as THREE from '../three.js';
import { analyze } from './analyze.js';

export const RELIEF = ['relief0', 'relief1', 'relief2'];

function read(a, k, s) {
  const n = a.count, out = new Float32Array(n * k);
  for (let i = 0; i < n; i++) for (let j = 0; j < k; j++) out[i * k + j] = a.getComponent(i, j) * (s ? s[j] : 1);
  return out;
}
function indices(g) {
  if (g.index) return g.index.array.subarray(0, g.index.count);
  const n = g.attributes.position.count, I = new Uint32Array(n);
  for (let i = 0; i < n; i++) I[i] = i;
  return I;
}
function remap(a, src, n) {
  const k = a.itemSize, il = a.isInterleavedBufferAttribute, s = il ? a.data.array : a.array;
  const stride = il ? a.data.stride : k, off = il ? a.offset : 0, out = new s.constructor(n * k);
  for (let i = 0; i < n; i++) for (let j = 0; j < k; j++) out[i * k + j] = s[src[i] * stride + off + j];
  const b = new THREE.BufferAttribute(out, k, a.normalized); b.gpuType = a.gpuType; b.name = a.name;
  return b;
}
function shell(g) {
  const o = new THREE.BufferGeometry();
  o.name = g.name; o.userData = { ...g.userData };
  o.groups = g.groups.map(x => ({ ...x }));
  o.drawRange = { ...g.drawRange };
  if (!g.boundingSphere) g.computeBoundingSphere();
  if (!g.boundingBox) g.computeBoundingBox();
  o.boundingSphere = g.boundingSphere.clone(); o.boundingBox = g.boundingBox.clone();
  return o;
}

export function eligible(g) {
  const P = g?.attributes?.position;
  if (!P || P.count < 3 || g.isInstancedBufferGeometry || g.morphAttributes?.position || g.attributes.skinIndex) return false;
  for (const k in g.attributes) { const a = g.attributes[k]; if (a.isInstancedBufferAttribute || a.isGLBufferAttribute) return false; }
  return true;
}

// Analyses the full-detail range of an index buffer. Triangles outside it (lower LODs) get their own
// vertices with neutral data, since edge sets chosen for one tessellation do not fit another.
export function analyzeRange(pos, nrm, I, range, o) {
  const [a, n] = range && (range[0] > 0 || range[1] < I.length) ? range : [0, I.length];
  const r = analyze(pos, nrm, n === I.length ? I : I.subarray(a, a + n), o);
  if (!r || n === I.length) return r;
  const map = new Map(), extra = [];
  const index = new Uint32Array(I.length); index.set(r.index, a);
  for (let i = 0; i < I.length; i++) {
    if (i >= a && i < a + n) continue;
    let v = map.get(I[i]); if (v === undefined) { v = r.count + extra.length; map.set(I[i], v); extra.push(I[i]); }
    index[i] = v;
  }
  const count = r.count + extra.length, src = new Int32Array(count); src.set(r.src); src.set(extra, r.count);
  const grow = (x, fill) => { const y = new Float32Array(count * 4); y.set(x); for (let i = r.count; i < count; i++) y.set(fill, i * 4); return y; };
  return { ...r, src, index, count, r0: grow(r.r0, [30, 30, 30, 30]), r1: grow(r.r1, [8, 8, 8, 8]), r2: grow(r.r2, [30, 30, 30, 1.5]) };
}

// Returns a copy of g carrying relief attributes, or g itself when there is nothing to add.
// o: { depth, cut=true, open, floor, up, scale (object -> metres), blocked }
export function prepareGeometry(g, o = {}) {
  if (g.attributes.relief0) { g.userData.relief ||= { cut: hasCut(g) }; return g; }
  if (!eligible(g)) return g;
  const s = o.scale || 1;
  const pos = read(g.attributes.position, 3, [s, s, s]);
  const nrm = g.attributes.normal ? read(g.attributes.normal, 3) : null;
  const floor = typeof o.floor === 'number' ? o.floor * s : typeof o.floor === 'function' && s !== 1 ? (x, y, z) => o.floor(x / s, y / s, z / s) * s : o.floor;
  const I = indices(g), lods = g.userData.lods;
  const range = lods?.length > 1 ? lods[0] : g.drawRange && (g.drawRange.start > 0 || g.drawRange.count < I.length) ? [g.drawRange.start, Math.min(g.drawRange.count, I.length - g.drawRange.start)] : null;
  const r = analyzeRange(pos, nrm, I, range, { cut: true, ...o, floor, depth: o.depth || 0.02 });
  if (!r) return g;
  if (s !== 1) rescale(r, 1 / s);
  const out = shell(g);
  for (const k in g.attributes) out.setAttribute(k, remap(g.attributes[k], r.src, r.count));
  out.setIndex(new THREE.BufferAttribute(r.count > 65535 ? r.index : Uint16Array.from(r.index), 1));
  [r.r0, r.r1, r.r2].forEach((a, i) => out.setAttribute(RELIEF[i], new THREE.BufferAttribute(a, 4)));
  out.userData.relief = { cut: r.cut, stats: r.stats };
  return out;
}

// Converts stored lengths by f (curvatures by 1/f).
export function rescale(r, f) {
  for (let i = 0; i < r.count * 4; i += 4) {
    for (let k = 0; k < 3; k++) if (r.r2[i + k] < 29) r.r2[i + k] *= f;
    if (r.r2[i + 3] < 0) { for (let k = 0; k < 4; k++) r.r0[i + k] /= f; r.r1[i] /= f; r.r1[i + 1] /= f; r.r1[i + 3] /= f; r.r2[i + 3] = -1 - (-1 - r.r2[i + 3]) * f; }
    else { for (let k = 0; k < 4; k++) if (r.r0[i + k] < 29) r.r0[i + k] *= f; r.r2[i + 3] *= f; }
  }
}

export function hasCut(g) {
  const a = g.attributes.relief1, b = g.attributes.relief2;
  if (!a || !b) return false;
  for (let i = 0; i < a.count; i++) {
    if (b.getW(i) < 0) { if (a.getZ(i) > 0.5) return true; }
    else if (Math.min(a.getX(i), a.getY(i), a.getZ(i), a.getW(i)) < 4) return true;
  }
  return false;
}

// Planar UVs in metres along each triangle's dominant axis. glTF orientation: v runs down walls.
export function boxUv(g, scale = new THREE.Vector3(1, 1, 1)) {
  const src = g.index ? g.toNonIndexed() : g.clone();
  if (!src.attributes.normal) src.computeVertexNormals();
  const P = src.attributes.position, n = P.count, uv = new Float32Array(n * 2);
  const a = new THREE.Vector3(), b = new THREE.Vector3(), c = new THREE.Vector3(), f = new THREE.Vector3();
  for (let i = 0; i + 2 < n; i += 3) {
    a.fromBufferAttribute(P, i).multiply(scale); b.fromBufferAttribute(P, i + 1).multiply(scale); c.fromBufferAttribute(P, i + 2).multiply(scale);
    f.crossVectors(b.clone().sub(a), c.clone().sub(a));
    const ax = Math.abs(f.x), ay = Math.abs(f.y), az = Math.abs(f.z);
    [a, b, c].forEach((p, k) => {
      let u, v;
      if (ay >= ax && ay >= az) { u = p.x; v = f.y > 0 ? p.z : -p.z; }
      else if (ax >= az) { u = f.x > 0 ? -p.z : p.z; v = -p.y; }
      else { u = f.z > 0 ? p.x : -p.x; v = -p.y; }
      uv[(i + k) * 2] = u; uv[(i + k) * 2 + 1] = v;
    });
  }
  src.setAttribute('uv', new THREE.BufferAttribute(uv, 2));
  src.deleteAttribute('tangent');
  src.userData = { ...g.userData, boxUv: true };
  return src;
}
