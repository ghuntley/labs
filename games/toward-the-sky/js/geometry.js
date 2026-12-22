import * as T from 'three';
import { softSpot } from './textures.js';
export const V = (x = 0, y = 0, z = 0) => new T.Vector3(x, y, z);
export const TAU = Math.PI * 2;
export function place(parent, object, x = 0, y = 0, z = 0) {
  object.position.set(x, y, z);
  parent.add(object);
  return object;
}
export const group = (parent, ...pos) => place(parent, new T.Group(), ...pos);
const colors = new Map();
export function mat(color) {
  if (color.isMaterial) return color;
  if (!colors.has(color)) colors.set(color, new T.MeshStandardMaterial({ color, roughness: 0.68 }));
  return colors.get(color);
}
export function mesh(parent, geo, material, x, y, z, shadow = true) {
  const m = place(parent, new T.Mesh(geo, mat(material)), x, y, z);
  m.castShadow = shadow;
  m.receiveShadow = true;
  return m;
}
export const box = (g, m, x, y, z, w, h, d) => mesh(g, new T.BoxGeometry(w, h, d), m, x, y, z);
export const plane = (g, m, x, y, z, w, h) => mesh(g, new T.PlaneGeometry(w, h), m, x, y, z, false);
export function cyl(g, m, x, y, z, r, h, r2 = r, n = 32) {
  return mesh(g, new T.CylinderGeometry(r, r2, h, n), m, x, y, z);
}
export function torus(g, m, x, y, z, r, t, flat = true) {
  const o = mesh(g, new T.TorusGeometry(r, t, 8, 40), m, x, y, z);
  if (flat) o.rotation.x = Math.PI / 2;
  return o;
}
export function beam(g, m, a, b, r, r2 = r, n = 10) {
  const start = V(...a),
    end = V(...b),
    center = start.clone().lerp(end, 0.5);
  const o = cyl(g, m, ...center.toArray(), r2, start.distanceTo(end), r, n);
  o.quaternion.setFromUnitVectors(V(0, 1, 0), end.sub(start).normalize());
  return o;
}
export function hose(g, m, points, r, segments = 32) {
  return mesh(g, new T.TubeGeometry(new T.CatmullRomCurve3(points.map((p) => V(...p))), segments, r, 8), m);
}
export function lathe(g, m, profile, x = 0, y = 0, z = 0, n = 56) {
  return mesh(
    g,
    new T.LatheGeometry(
      profile.map((p) => new T.Vector2(...p)),
      n,
    ),
    m,
    x,
    y,
    z,
  );
}
export function plate(g, m, points, depth, x = 0, y = 0, z = 0, bevel = 0.003) {
  const shape = new T.Shape(points.map(([a, b]) => new T.Vector2(a, b)));
  const geo = new T.ExtrudeGeometry(shape, {
    depth,
    bevelSegments: 2,
    bevelSize: bevel,
    bevelThickness: bevel,
    bevelEnabled: bevel > 0,
  });
  return mesh(g, geo, m, x, y, z - depth / 2);
}
let contact;
export function ao(g, x, y, z, w, d, opacity = 0.55, wall = false) {
  contact ||= softSpot();
  const o = plane(
    g,
    new T.MeshBasicMaterial({ color: 0x180f05, map: contact, transparent: true, opacity, depthWrite: false }),
    x,
    y,
    z,
    w,
    d,
  );
  if (!wall) o.rotation.x = -Math.PI / 2;
  return o;
}
// Bake transforms once for scenery, then draw one indexed geometry per material.
export function batch(root) {
  root.updateWorldMatrix(true, true);
  const inv = root.matrixWorld.clone().invert(),
    sets = new Map();
  root.traverse((o) => {
    if (!o.isMesh || o.isInstancedMesh || o.material.transparent) return;
    const key = o.material.id + ':' + o.castShadow;
    if (!sets.has(key)) sets.set(key, []);
    sets.get(key).push(o);
  });
  for (const objects of sets.values()) {
    if (objects.length === 1) continue;
    let vertices = 0,
      indices = 0;
    for (const { geometry: g } of objects) {
      vertices += g.attributes.position.count;
      indices += g.index?.count ?? g.attributes.position.count;
    }
    const p = new Float32Array(vertices * 3),
      n = new Float32Array(vertices * 3),
      u = new Float32Array(vertices * 2);
    const ix = vertices < 65536 ? new Uint16Array(indices) : new Uint32Array(indices);
    let a = 0,
      b = 0;
    for (const o of objects) {
      const g = o.geometry.clone().applyMatrix4(new T.Matrix4().multiplyMatrices(inv, o.matrixWorld));
      const attr = g.attributes;
      p.set(attr.position.array, a * 3);
      n.set(attr.normal.array, a * 3);
      u.set(attr.uv.array, a * 2);
      const start = b;
      if (g.index) for (const i of g.index.array) ix[b++] = a + i;
      else for (let i = 0; i < attr.position.count; i++) ix[b++] = a + i;
      if (o.matrixWorld.determinant() < 0) for (let i = start; i < b; i += 3) [ix[i], ix[i + 2]] = [ix[i + 2], ix[i]];
      a += attr.position.count;
      o.removeFromParent();
      g.dispose();
    }
    const geo = new T.BufferGeometry();
    geo.setAttribute('position', new T.BufferAttribute(p, 3));
    geo.setAttribute('normal', new T.BufferAttribute(n, 3));
    geo.setAttribute('uv', new T.BufferAttribute(u, 2));
    geo.setIndex(new T.BufferAttribute(ix, 1));
    mesh(root, geo, objects[0].material, 0, 0, 0, objects[0].castShadow);
  }
  const prune = (g) => {
    for (const o of [...g.children])
      if (o.isGroup) {
        prune(o);
        if (!o.children.length) g.remove(o);
      }
  };
  prune(root);
}
