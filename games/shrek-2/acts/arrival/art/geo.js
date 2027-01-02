// Loading baked geometry and building small pieces at runtime.
import * as THREE from '../../../vendor/three.module.min.js';
import { mergeGeometries } from '../../../vendor/addons/utils/BufferGeometryUtils.js';
import { family, renderer, isLib, tileOf } from './mat.js';

const loaded = new Map();
const NOSHADOW = new Set(['glow', 'glass', 'water', 'lava', 'lamp']);

function toFloat(attr, n = attr.itemSize) {
  const out = new Float32Array(attr.count * n);
  for (let i = 0; i < attr.count; i++) for (let k = 0; k < n; k++) out[i * n + k] = attr.getComponent(i, k);
  return new THREE.BufferAttribute(out, n);
}

// -> { parts: { name: { origin, extras, meshes: [{ geo, mat, fam }] } }, extras }
export function loadKit(name) {
  if (loaded.has(name)) return loaded.get(name);
  const R = renderer();
  const p = R.assets.gltf(`assets/arrival/${name}.glb`).then(async g => {
    const parts = {}; g.scene.updateMatrixWorld(true);
    await Promise.all(g.scene.children.map(async node => {
      const list = []; node.traverse(o => { if (o.isMesh) list.push(o); });
      // The node's own translation is the pivot; quantisation may add scale below or on it.
      const extras = { ...node.userData }, origin = extras.o ? new THREE.Vector3(...extras.o) : node.position.clone();
      const inv = new THREE.Matrix4().makeTranslation(-origin.x, -origin.y, -origin.z);
      const meshes = await Promise.all(list.map(async o => {
        const s = o.geometry, geo = new THREE.BufferGeometry();
        geo.setAttribute('position', toFloat(s.attributes.position)); geo.setAttribute('normal', toFloat(s.attributes.normal));
        const fam = o.material.name, uv = toFloat(s.attributes.uv), lib = isLib(fam), us = (extras.uv?.[fam] || 1) * (lib ? tileOf(fam) : 1), vs = lib ? -us : us;
        for (let i = 0; i < uv.array.length; i += 2) { uv.array[i] *= us; uv.array[i + 1] *= vs; }
        geo.setAttribute('uv', uv); geo.setAttribute('color', toFloat(s.attributes.color, 3)); geo.setIndex(s.index.clone());
        geo.applyMatrix4(new THREE.Matrix4().multiplyMatrices(inv, o.matrixWorld)); geo.computeBoundingSphere(); geo.computeBoundingBox();
        return { geo, fam, mat: await family(fam) };
      }));
      parts[node.name] = { name: node.name, origin, extras, meshes };
    }));
    return { parts, extras: g.scene.userData || {} };
  });
  loaded.set(name, p); p.catch(() => loaded.delete(name)); return p;
}

export function mesh(geo, mat, fam, shadow = true) {
  const m = new THREE.Mesh(geo, mat); m.castShadow = shadow && !NOSHADOW.has(fam); m.receiveShadow = fam !== 'glow'; m.userData.fam = fam; m.userData.keepUv = true; if (fam === 'mirror') m.userData.mirror = true; return m;
}
// A fresh object for one part, pivot at the part's origin.
export function part(kit, name, o = {}) {
  const P = kit.parts[name]; const g = new THREE.Group(); g.name = name;
  if (!P) { console.warn('missing part', name); return g; }
  for (const q of P.meshes) g.add(mesh(q.geo, q.mat, q.fam, o.shadow ?? !P.extras.noshadow));
  if (o.placed !== false) g.position.copy(P.origin);
  g.userData.extras = P.extras; return g;
}
// Every part whose name matches, placed.
export function placeAll(kit, root, filter = n => !n.startsWith('prop_') && !n.startsWith('lib_')) {
  const out = {}; for (const n in kit.parts) if (filter(n)) root.add((out[n] = part(kit, n))); return out;
}

const _m = new THREE.Matrix4(), _q = new THREE.Quaternion(), _e = new THREE.Euler(), _p = new THREE.Vector3(), _s = new THREE.Vector3();
export function xf(x, y, z, yaw = 0, s = 1, rx = 0, rz = 0) {
  _e.set(rx, yaw, rz, 'YXZ'); _q.setFromEuler(_e); if (typeof s === 'number') _s.setScalar(s); else _s.fromArray(s);
  return new THREE.Matrix4().compose(_p.set(x, y, z), _q, _s);
}

// Instanced copies of a part. list: [Matrix4 | {m, c}]
export function instances(kit, name, list, o = {}) {
  const P = kit.parts[name], g = new THREE.Group(); if (!P || !list.length) return g;
  for (const q of P.meshes) {
    const im = new THREE.InstancedMesh(q.geo, q.mat, list.length);
    list.forEach((e, i) => { im.setMatrixAt(i, e.m || e); if (e.c) im.setColorAt(i, e.c); });
    im.userData.keepUv = true; im.userData.fam = q.fam; im.castShadow = (o.shadow ?? true) && !NOSHADOW.has(q.fam); im.receiveShadow = true; im.computeBoundingSphere(); g.add(im);
  }
  return g;
}

// Collects transformed copies and merges them per material.
export class Batch {
  constructor() { this.by = new Map(); }
  add(geo, mat, m, fam = '', tint) {
    let g = new THREE.BufferGeometry(); for (const k of ['position', 'normal', 'uv', 'color']) g.setAttribute(k, geo.attributes[k].clone()); g.setIndex(geo.index.clone()); if (m) g.applyMatrix4(m);
    if (tint) { const c = g.attributes.color, t = new THREE.Color(tint); for (let i = 0; i < c.count; i++) c.setXYZ(i, c.getX(i) * t.r, c.getY(i) * t.g, c.getZ(i) * t.b); }
    if (!this.by.has(mat)) this.by.set(mat, { fam, list: [] }); this.by.get(mat).list.push(g); return this;
  }
  put(kit, name, m, tint) { const P = kit.parts[name]; if (!P) { console.warn('missing part', name); return this; } for (const q of P.meshes) this.add(q.geo, q.mat, m || _m.identity(), q.fam, tint); return this; }
  build(o = {}) {
    const g = new THREE.Group();
    for (const [mat, { fam, list }] of this.by) { const geo = list.length === 1 ? list[0] : mergeGeometries(list, false); const m = mesh(geo, mat, fam, o.shadow ?? true); m.userData.own = true; g.add(m); }
    this.by.clear(); return g;
  }
}

// ---------------------------------------------------------------- runtime builder
// Accumulates vertex-coloured primitives per family, matching the baked format.
const _c = new THREE.Color();
export class Geo {
  constructor() { this.by = {}; this.fam = 'paint'; this.col = [1, 1, 1]; this.M = new THREE.Matrix4(); this.stack = []; this.tile = 1; }
  m(fam, color = 0xffffff, tile = 1) { this.fam = fam; _c.set(color); this.col = [_c.r, _c.g, _c.b]; this.tile = tile; return this; }
  push(x = 0, y = 0, z = 0, yaw = 0, s = 1, rx = 0, rz = 0) { this.stack.push(this.M); this.M = this.M.clone().multiply(xf(x, y, z, yaw, s, rx, rz)); return this; }
  pushM(m) { this.stack.push(this.M); this.M = this.M.clone().multiply(m); return this; }
  pop() { this.M = this.stack.pop(); return this; }
  buf() { return (this.by[this.fam] ||= { p: [], n: [], uv: [], c: [], i: [] }); }
  // Add any three geometry.
  add(geo, o = {}) {
    const b = this.buf(), base = b.p.length / 3, P = geo.attributes.position, N = geo.attributes.normal, U = geo.attributes.uv, C = geo.attributes.color;
    const nm = new THREE.Matrix3().getNormalMatrix(this.M), v = new THREE.Vector3(), w = new THREE.Vector3();
    for (let i = 0; i < P.count; i++) {
      v.fromBufferAttribute(P, i).applyMatrix4(this.M); w.fromBufferAttribute(N, i).applyMatrix3(nm).normalize();
      b.p.push(v.x, v.y, v.z); b.n.push(w.x, w.y, w.z);
      if (o.uv && U) b.uv.push(U.getX(i) * (o.su || 1), U.getY(i) * (o.sv || 1));
      else { const ax = Math.abs(w.x), ay = Math.abs(w.y), az = Math.abs(w.z), t = 1 / this.tile; if (ay >= ax && ay >= az) b.uv.push(v.x * t, v.z * t); else if (ax >= az) b.uv.push(v.z * t, v.y * t); else b.uv.push(v.x * t, v.y * t); }
      const k = o.shade ? o.shade(v, w, i) : 1;
      if (C) b.c.push(C.getX(i) * this.col[0], C.getY(i) * this.col[1], C.getZ(i) * this.col[2]);
      else if (Array.isArray(k)) b.c.push(this.col[0] * k[0], this.col[1] * k[1], this.col[2] * k[2]); else b.c.push(this.col[0] * k, this.col[1] * k, this.col[2] * k);
    }
    if (geo.index) for (let i = 0; i < geo.index.count; i++) b.i.push(base + geo.index.getX(i)); else for (let i = 0; i < P.count; i++) b.i.push(base + i);
    if (!o.keep) geo.dispose(); return this;
  }
  box(x, y, z, w, h, d, o) { return this.add(new THREE.BoxGeometry(w, h, d).translate(x, y + h / 2, z), o); }
  cyl(x, y, z, r, h, r2 = r, n = 12, o) { return this.add(new THREE.CylinderGeometry(r2, r, h, n).translate(x, y + h / 2, z), o); }
  ball(x, y, z, r, sy = 1, sz = 1, n = 10, o) { return this.add(new THREE.SphereGeometry(r, n, Math.max(4, n >> 1)).scale(1, sy, sz).translate(x, y, z), o); }
  lathe(prof, x = 0, y = 0, z = 0, n = 14, o) { return this.add(new THREE.LatheGeometry(prof.map(([r, h]) => new THREE.Vector2(r, h)), n).translate(x, y, z), o); }
  rod(a, b, r, r2 = r, n = 6) {
    const A = new THREE.Vector3(...a), B = new THREE.Vector3(...b), d = B.clone().sub(A), L = d.length();
    const g = new THREE.CylinderGeometry(r2, r, L, n, 1); g.applyQuaternion(new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), d.normalize())); g.translate((a[0] + b[0]) / 2, (a[1] + b[1]) / 2, (a[2] + b[2]) / 2); return this.add(g);
  }
  tube(pts, r, n = 6, seg) { const c = new THREE.CatmullRomCurve3(pts.map(p => new THREE.Vector3(...p))); return this.add(new THREE.TubeGeometry(c, seg || pts.length * 4, r, n)); }
  geos() {
    const out = [];
    for (const [fam, b] of Object.entries(this.by)) {
      if (!b.i.length) continue; const g = new THREE.BufferGeometry();
      g.setAttribute('position', new THREE.Float32BufferAttribute(b.p, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(b.n, 3));
      if (!isLib(fam)) for (let i = 0; i < b.uv.length; i += 2) { b.uv[i] /= 2; b.uv[i + 1] /= -2; }
      g.setAttribute('uv', new THREE.Float32BufferAttribute(b.uv, 2)); g.setAttribute('color', new THREE.Float32BufferAttribute(b.c, 3)); g.setIndex(b.i); g.computeBoundingSphere();
      out.push({ fam, geo: g });
    }
    return out;
  }
  async build(o = {}) { const g = new THREE.Group(); for (const { fam, geo } of this.geos()) { const m = mesh(geo, await family(fam), fam, o.shadow ?? true); m.userData.own = true; g.add(m); } return g; }
}

export function disposeOwn(root) { root.traverse(o => { if (o.userData.own) o.geometry?.dispose(); if (o.userData.ownMat) { o.material.map?.dispose(); o.material.dispose(); } if (o.isInstancedMesh) o.dispose(); }); }
