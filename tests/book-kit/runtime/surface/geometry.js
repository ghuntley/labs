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

// Returns a copy of g carrying relief attributes, or g itself when there is nothing to add.
// o: { depth, cut=true, open, floor, up, scale (object -> metres), blocked }
export function prepareGeometry(g, o = {}) {
  if (g.attributes.relief0) { g.userData.relief ||= { cut: hasCut(g) }; return g; }
  if (!eligible(g)) return g;
  const s = o.scale || 1;
  const pos = read(g.attributes.position, 3, [s, s, s]);
  const nrm = g.attributes.normal ? read(g.attributes.normal, 3) : null;
  const floor = typeof o.floor === 'number' ? o.floor * s : o.floor;
  const r = analyze(pos, nrm, indices(g), { cut: true, ...o, floor, depth: o.depth || 0.02 });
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
