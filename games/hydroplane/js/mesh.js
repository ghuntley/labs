import * as T from '../vendor/three.module.min.js';

export function group(parent, x = 0, y = 0, z = 0) {
  const g = new T.Group();
  g.position.set(x, y, z);
  parent.add(g);
  return g;
}
export function surface(w, h, paint) {
  const c = document.createElement('canvas');
  c.width = w;
  c.height = h;
  const ctx = c.getContext('2d');
  // Safari may deny additional canvas backing stores. A plain surface is
  // enough for the signs and pavement; keep the course playable.
  if (!ctx) {
    const plain = new T.DataTexture(new Uint8Array([150, 150, 150, 0]), 1, 1);
    plain.needsUpdate = true;
    return plain;
  }
  paint(ctx, w, h);
  const tex = new T.CanvasTexture(c);
  tex.colorSpace = T.SRGBColorSpace;
  tex.anisotropy = 4;
  return tex;
}
const colors = new Map();
function material(c) {
  if (c.isMaterial) return c;
  if (!colors.has(c)) colors.set(c, new T.MeshLambertMaterial({ color: c, side: T.DoubleSide }));
  return colors.get(c);
}
export function mesh(parent, geo, mat, x = 0, y = 0, z = 0) {
  const m = new T.Mesh(geo, material(mat));
  m.position.set(x, y, z);
  parent.add(m);
  return m;
}
const cube = new T.BoxGeometry(), flat = new T.PlaneGeometry(), cylinders = new Map();
export function box(parent, mat, x, y, z, w, h, l) {
  const m = mesh(parent, cube, mat, x, y, z);
  m.scale.set(w, h, l);
  return m;
}
export function panel(parent, mat, x, y, z, w, h) {
  const m = mesh(parent, flat, mat, x, y, z);
  m.scale.set(w, h, 1);
  return m;
}
export function cyl(parent, mat, x, y, z, radius, length, axis = 'y', sides = 12) {
  if (!cylinders.has(sides)) cylinders.set(sides, new T.CylinderGeometry(1, 1, 1, sides));
  const m = mesh(parent, cylinders.get(sides), mat, x, y, z);
  m.scale.set(radius, length, radius);
  if (axis === 'x') m.rotation.z = Math.PI / 2;
  if (axis === 'z') m.rotation.x = Math.PI / 2;
  return m;
}
export function beam(parent, mat, from, to, w, depth = w) {
  const a = new T.Vector3(...from), b = new T.Vector3(...to);
  const m = box(parent, mat, 0, 0, 0, w, a.distanceTo(b), depth);
  m.position.lerpVectors(a, b, .5);
  m.quaternion.setFromUnitVectors(new T.Vector3(0, 1, 0), b.sub(a).normalize());
  return m;
}
export function patch(parent, mat, points, indices) {
  const g = new T.BufferGeometry();
  g.setAttribute('position', new T.Float32BufferAttribute(points.flat(), 3));
  g.setIndex(indices ?? Array.from({ length: points.length - 2 }, (_, i) => [0, i + 1, i + 2]).flat());
  g.computeVertexNormals();
  return mesh(parent, g, mat);
}
// Bake the small procedural solids into one draw per finish. Each detachable
// part keeps its own local coordinates and can subsequently move on its own.
const diffuse = new T.MeshLambertMaterial({ vertexColors: true, side: T.DoubleSide });
export function bake(root) {
  root.updateWorldMatrix(true, true);
  const inv = root.matrixWorld.clone().invert(), batches = new Map();
  const p = new T.Vector3(), n = new T.Vector3();
  root.traverse(m => {
    if (!m.isMesh) return;
    const mat = m.material.isMeshLambertMaterial && !m.material.map ? diffuse : m.material;
    if (!batches.has(mat)) batches.set(mat, { position: [], normal: [], uv: [], color: [], index: [] });
    const batch = batches.get(mat), off = batch.position.length / 3;
    const local = new T.Matrix4().multiplyMatrices(inv, m.matrixWorld);
    const norm = new T.Matrix3().getNormalMatrix(local);
    const { index, attributes: a } = m.geometry;
    for (let i = 0; i < a.position.count; i++) {
      p.fromBufferAttribute(a.position, i).applyMatrix4(local).toArray(batch.position, batch.position.length);
      n.fromBufferAttribute(a.normal, i).applyNormalMatrix(norm).toArray(batch.normal, batch.normal.length);
      if (a.uv) batch.uv.push(a.uv.getX(i), a.uv.getY(i));
      if (mat === diffuse) m.material.color.toArray(batch.color, batch.color.length);
    }
    for (let i = 0; i < (index?.count ?? a.position.count); i++) batch.index.push(off + (index ? index.getX(i) : i));
  });
  root.clear();
  for (const [mat, batch] of batches) {
    const geo = new T.BufferGeometry();
    for (const key of ['position', 'normal', 'uv', 'color']) {
      if (batch[key].length) geo.setAttribute(key, new T.Float32BufferAttribute(batch[key], key === 'uv' ? 2 : 3));
    }
    geo.setIndex(batch.index);
    mesh(root, geo, mat);
  }
  return root;
}
export function rng(seed) {
  return () => ((seed = Math.imul(1664525, seed) + 1013904223 >>> 0) / 4294967296);
}
