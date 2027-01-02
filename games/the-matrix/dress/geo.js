// Geometry helpers for set authors. Every builder returns a THREE.BufferGeometry with UVs in
// metres, ready for library materials.
import * as THREE from '../vendor/three.module.min.js';
import { MeshBuilder, PROFILES, rrect, fillet, catenary, spline, boxUv } from './mesh.js';
import { chamfer } from './bevel.js';
import { vec, norm, cross, trs, basisM } from './util.js';

export function toGeometry(b) {
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(b.P || b.pos, 3));
  g.setAttribute('normal', new THREE.Float32BufferAttribute(b.N || b.nor, 3));
  const uv = b.UV || b.uv; if (uv) g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
  if (b.col) g.setAttribute('color', new THREE.Float32BufferAttribute(b.col, b.colSize || 3));
  g.setIndex(b.I || b.idx);
  g.userData.mxKeepUv = true;
  g.computeBoundingBox(); g.computeBoundingSphere();
  return g;
}

// Placement shared by the flat builders: {at, yaw, normal, up, matrix}.
function placed(o, fn) {
  const b = new MeshBuilder();
  let m = null;
  if (o.matrix) m = Array.from(o.matrix.elements || o.matrix);
  else if (o.normal) {
    const Z = norm(vec(o.normal)); let up = vec(o.up) || (Math.abs(Z[1]) > 0.9 ? [0, 0, -1] : [0, 1, 0]);
    const X = norm(cross(up, Z)); m = basisM(vec(o.at, [0, 0, 0]), X, cross(Z, X), Z);
  } else if (o.at || o.yaw || o.pitch || o.roll) m = trs(vec(o.at, [0, 0, 0]), o.yaw || 0, 1, o.pitch || 0, o.roll || 0);
  if (m) b.push(m);
  fn(b);
  return toGeometry(b);
}
const path = p => p.map(q => vec(q)).filter(Boolean);

// box(w, h, d, bevel | {bevel, segments, base, skip})
export function box(w, h, d, o = {}) {
  if (Array.isArray(w)) { o = h || {}; [w, h, d] = w; }
  if (typeof o === 'number') o = { bevel: o };
  return placed(o, b => b.box([0, o.base ? h / 2 : 0, 0], [w, h, d], o));
}
// extrude(outline [[x,y]...] | THREE.Shape, depth, {bevel, segments, axis:'z'|'y'|'x', center})
export function extrude(outline, depth = 0.1, o = {}) {
  if (typeof o === 'number') o = { bevel: o };
  let pts = outline;
  if (outline?.getPoints) pts = outline.getPoints(o.curveSegments || 8).map(p => [p.x, p.y]);
  else pts = outline.map(p => (Array.isArray(p) ? p : [p.x, p.y]));
  const z0 = o.center ? -depth / 2 : 0;
  return placed(o, b => {
    if (o.axis === 'y') b.push([1, 0, 0, 0, 0, 0, -1, 0, 0, 1, 0, 0, 0, 0, 0, 1]);       // outline (x, -z), rising in +Y
    else if (o.axis === 'x') b.push([0, 0, -1, 0, 0, 1, 0, 0, 1, 0, 0, 0, 0, 0, 0, 1]); // outline (-z, y), along +X
    b.extrude(pts, z0, z0 + depth, o);
  });
}
export const slab = (w, h, d, r = 0.02, o = {}) => extrude(rrect(w, h, r, o.curve || 3), d, { center: true, ...o });
export const cylinder = (r, h, o = {}) => placed(o, b => b.cyl([0, o.base ? 0 : -h / 2, 0], [0, o.base ? h : h / 2, 0], r, o));
export const lathe = (profile, o = {}) => placed({ ...o, at: undefined }, b => b.lathe(profile, o));
export const tube = (pts, r = 0.02, o = {}) => placed({}, b => b.tube(o.smooth ? spline(path(pts), o.smooth === true ? 6 : o.smooth) : path(pts), r, o));
export const pipe = (pts, r = 0.04, o = {}) => placed({}, b => b.pipe(path(pts), r, o));
export function cable(a, b, o = {}) {
  if (Array.isArray(a) && Array.isArray(a[0])) { o = b || {}; return placed({}, m => m.tube(spline(path(a), 6), o.r ?? 0.01, { sides: o.sides || 6, caps: false })); }
  const A = vec(a), B = vec(b), L = Math.hypot(A[0] - B[0], A[1] - B[1], A[2] - B[2]);
  return placed({}, m => m.tube(catenary(A, B, o.sag ?? L * 0.08, o.segments || Math.max(6, Math.min(24, Math.round(L * 4)))), o.r ?? 0.01, { sides: o.sides || 6, caps: false }));
}
// panels(w, h, {cols, rows, cell, gap, depth, bevel, stagger, jitter, vary, inset, bolts, seed, at, normal})
export const panels = (w, h, o = {}) => placed(o, b => b.panels(w, h, o));
export const seams = (w, h, o = {}) => placed(o, b => b.seams(w, h, o));
export const greebles = (w, h, o = {}) => placed(o, b => b.greebles(w, h, o));
// trim(path, profile, {scale, up, flip, loop, closed})
export const trim = (pts, profile = 'skirting', o = {}) => placed({}, b => b.sweep(path(pts), profile, o));

// A builder for assembling several pieces into one geometry.
export function builder() {
  const b = new MeshBuilder();
  b.build = () => toGeometry(b);
  b.at = (pos, yaw, fn) => b.with(trs(vec(pos), yaw || 0), fn);
  return b;
}

// Merge geometries (optionally transformed) into one.
export function merge(list) {
  const out = { pos: [], nor: [], uv: [], idx: [] };
  const v = new THREE.Vector3(), nm = new THREE.Matrix3();
  for (const e of list) {
    const g = e.geometry || e.geo || e, m = e.matrix ? (e.matrix.isMatrix4 ? e.matrix : new THREE.Matrix4().fromArray(e.matrix)) : e.at || e.yaw ? new THREE.Matrix4().fromArray(trs(vec(e.at, [0, 0, 0]), e.yaw || 0, e.scale || 1, e.pitch || 0, e.roll || 0)) : null;
    if (m) nm.getNormalMatrix(m);
    const P = g.attributes.position, N = g.attributes.normal, U = g.attributes.uv, base = out.pos.length / 3;
    for (let i = 0; i < P.count; i++) {
      v.fromBufferAttribute(P, i); if (m) v.applyMatrix4(m); out.pos.push(v.x, v.y, v.z);
      if (N) { v.fromBufferAttribute(N, i); if (m) v.applyMatrix3(nm).normalize(); out.nor.push(v.x, v.y, v.z); } else out.nor.push(0, 1, 0);
      out.uv.push(U ? U.getX(i) : 0, U ? U.getY(i) : 0);
    }
    const n = g.index ? g.index.count : P.count;
    for (let i = 0; i < n; i++) out.idx.push(base + (g.index ? g.index.getX(i) : i));
  }
  return toGeometry(out);
}

function read(a, n = a.itemSize) { const o = new Float32Array(a.count * n), get = ['getX', 'getY', 'getZ', 'getW']; for (let i = 0; i < a.count; i++) for (let k = 0; k < n; k++) o[i * n + k] = a[get[k]](i); return o; }

// Chamfer the hard edges of an existing geometry. Returns a new geometry, or the original when
// there is nothing suitable to bevel.
export function bevel(g, width = 0.005, o = {}) {
  if (typeof width === 'object') { o = width; width = o.width ?? o.bevel ?? 0.005; }
  if (!g?.attributes?.position || g.morphAttributes?.position) return g;
  const s = o.scale || [1, 1, 1];
  if (g.type === 'BoxGeometry' && g.parameters && !o.keepUv) {
    const { width: w, height: h, depth: d } = g.parameters, U = g.attributes.uv;
    let stock = true; for (let i = 0; i < U.count; i++) if (U.getX(i) < -0.01 || U.getX(i) > 1.01 || U.getY(i) < -0.01 || U.getY(i) > 1.01) { stock = false; break; }
    if (stock && !g.attributes.color) return unscale(box(w * s[0], h * s[1], d * s[2], { bevel: width, segments: o.segments }), s);
  }
  const A = g.attributes;
  const src = { pos: read(A.position, 3), nor: A.normal ? read(A.normal, 3) : null, uv: A.uv ? read(A.uv, 2) : null, col: A.color ? read(A.color) : null, colSize: A.color?.itemSize, idx: g.index ? Array.from(g.index.array) : null };
  if (s[0] !== 1 || s[1] !== 1 || s[2] !== 1) {
    for (let i = 0; i < src.pos.length; i++) src.pos[i] *= s[i % 3];
    if (src.nor) for (let i = 0; i < src.nor.length; i += 3) { const n = norm([src.nor[i] / s[0], src.nor[i + 1] / s[1], src.nor[i + 2] / s[2]]); src.nor.set(n, i); }
  }
  const r = chamfer(src, { ...o, width });
  return r ? unscale(toGeometry(r), s) : g;
}
function unscale(g, s) {
  if (s[0] === 1 && s[1] === 1 && s[2] === 1) return g;
  g.applyMatrix4(new THREE.Matrix4().makeScale(1 / s[0], 1 / s[1], 1 / s[2]));
  g.computeBoundingBox(); g.computeBoundingSphere();
  return g;
}

// Bevel every simple hard-edged mesh under root, within a triangle budget.
// Returns {count, tris, undo()}.
export function autoBevel(root, o = {}) {
  const width = o.width ?? 0.006, budget = o.budget ?? 30000, minSize = o.minSize ?? 0.08, maxSize = o.maxSize ?? 30;
  const done = [], cache = new Map(), cand = [], sc = new THREE.Vector3(), sz = new THREE.Vector3();
  root.updateMatrixWorld(true);
  root.traverse(m => {
    if (!m.isMesh || m.isSkinnedMesh || m.isInstancedMesh || Array.isArray(m.material) || m.userData.dress || m.userData.noBevel) return;
    const mat = m.material, g = m.geometry;
    if (!mat || mat.transparent || mat.isShaderMaterial || mat.isMeshBasicMaterial || mat.lightMap || g.attributes.uv1) return;
    if (o.filter && !o.filter(m)) return;
    if (!o.all && g.type !== 'BoxGeometry' && g.type !== 'ExtrudeGeometry' && !o.filter) return;
    if (!g.boundingBox) g.computeBoundingBox();
    m.getWorldScale(sc); g.boundingBox.getSize(sz).multiply(sc);
    const big = Math.max(sz.x, sz.y, sz.z), small = Math.min(sz.x, sz.y, sz.z);
    if (big < minSize || big > maxSize || small < width * 3) return;
    cand.push({ m, s: [sc.x, sc.y, sc.z], big });
  });
  cand.sort((a, b) => Math.abs(Math.log(a.big)) - Math.abs(Math.log(b.big)));
  let tris = 0;
  const count = g => (g.index ? g.index.count : g.attributes.position.count) / 3;
  for (const { m, s } of cand) {
    const key = m.geometry.uuid + s.map(v => v.toFixed(3)).join();
    let g = cache.get(key);
    if (!g) { if (tris > budget) break; g = bevel(m.geometry, width, { scale: s, segments: o.segments, angle: o.angle, maxTris: o.maxTris ?? 2000 }); cache.set(key, g); }
    if (g === m.geometry) continue;
    tris += count(g) - count(m.geometry);
    done.push([m, m.geometry, g]); m.geometry = g;
  }
  return { count: done.length, tris, undo() { for (const [m, a, b] of done) { if (m.geometry === b) m.geometry = a; b.dispose(); } done.length = 0; } };
}

export const geo = { box, extrude, slab, cylinder, lathe, tube, pipe, cable, panels, seams, greebles, trim, builder, merge, bevel, autoBevel, rrect, fillet, catenary, spline, boxUv, profiles: PROFILES, toGeometry };
export default geo;
