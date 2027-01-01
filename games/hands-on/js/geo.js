import * as THREE from '../../skyspine/vendor/three.module.min.js';
import { meshSDF } from './sdf.js';

export function sdfGeo(f, min, max, h, opts) {
  const m = meshSDF(f, min, max, h, opts);
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.BufferAttribute(m.position, 3));
  g.setAttribute('normal', new THREE.BufferAttribute(m.normal, 3));
  g.setIndex(new THREE.BufferAttribute(m.index, 1));
  g.computeBoundingSphere(); g.computeBoundingBox();
  return g;
}

/** Rounded box with smooth normals. */
export function rbox(w, h, d, r = 0.005, seg = 3) {
  r = Math.min(r, w / 2, h / 2, d / 2);
  const n = seg * 2 + 1;
  const g = new THREE.BoxGeometry(1, 1, 1, n, n, n);
  const p = g.attributes.position, nr = g.attributes.normal;
  const half = [w / 2 - r, h / 2 - r, d / 2 - r];
  const v = [0, 0, 0], c = [0, 0, 0];
  for (let i = 0; i < p.count; i++) {
    const q = [p.getX(i), p.getY(i), p.getZ(i)];
    for (let k = 0; k < 3; k++) {
      // remap uniform grid so that `seg` cells fall in each rounded edge
      const s = Math.round((q[k] + 0.5) * n); // 0..n
      if (s <= seg) { c[k] = -half[k]; v[k] = -Math.tan((1 - s / seg) * (Math.PI / 4)); }
      else { c[k] = half[k]; v[k] = Math.tan(((s - seg - 1) / seg) * (Math.PI / 4)); }
    }
    const l = Math.hypot(v[0], v[1], v[2]) || 1;
    nr.setXYZ(i, v[0] / l, v[1] / l, v[2] / l);
    p.setXYZ(i, c[0] + (v[0] / l) * r, c[1] + (v[1] / l) * r, c[2] + (v[2] / l) * r);
  }
  return g;
}

export function lathe(points, seg = 48, phiStart = 0, phiLen = Math.PI * 2) {
  return new THREE.LatheGeometry(points.map(p => new THREE.Vector2(p[0], p[1])), seg, phiStart, phiLen);
}
/** Smooth a lathe profile through control points. */
export function smoothProfile(points, n = 40) {
  const c = new THREE.SplineCurve(points.map(p => new THREE.Vector2(p[0], p[1])));
  return c.getPoints(n).map(v => [Math.max(0, v.x), v.y]);
}

export function tube(points, r, seg = 32, radial = 10, closed = false) {
  const c = new THREE.CatmullRomCurve3(points.map(p => new THREE.Vector3(...p)), closed, 'centripetal');
  return new THREE.TubeGeometry(c, seg, r, radial, closed);
}

/** Extrude a 2D shape (array of [x,y]) with bevel, centred on z. */
export function slab(shape, depth, bevel = 0.001, seg = 12) {
  const s = shape instanceof THREE.Shape ? shape : new THREE.Shape(shape.map(p => new THREE.Vector2(p[0], p[1])));
  const g = new THREE.ExtrudeGeometry(s, { depth: Math.max(1e-5, depth - bevel * 2), bevelEnabled: bevel > 0, bevelSize: bevel, bevelThickness: bevel, bevelOffset: -bevel, bevelSegments: 3, curveSegments: seg });
  g.translate(0, 0, -(depth - bevel * 2) / 2);
  return g;
}
export function roundRect(w, h, r, cx = 0, cy = 0) {
  const s = new THREE.Shape(), x = cx - w / 2, y = cy - h / 2;
  s.moveTo(x + r, y); s.lineTo(x + w - r, y); s.quadraticCurveTo(x + w, y, x + w, y + r);
  s.lineTo(x + w, y + h - r); s.quadraticCurveTo(x + w, y + h, x + w - r, y + h);
  s.lineTo(x + r, y + h); s.quadraticCurveTo(x, y + h, x, y + h - r);
  s.lineTo(x, y + r); s.quadraticCurveTo(x, y, x + r, y);
  return s;
}

export function mesh(geo, mat, x = 0, y = 0, z = 0, parent) {
  const m = new THREE.Mesh(geo, mat);
  m.position.set(x, y, z); m.castShadow = true; m.receiveShadow = true;
  if (parent) parent.add(m);
  return m;
}

/** Merge geometries (non-indexed or indexed) into one, with optional per-part transforms. */
export function merge(list) {
  let nv = 0, ni = 0;
  const parts = list.map(it => {
    const g = (it.geo || it).clone();
    if (it.m) g.applyMatrix4(it.m);
    nv += g.attributes.position.count; ni += g.index ? g.index.count : g.attributes.position.count;
    return { g, color: it.color };
  });
  const hasColor = parts.some(p => p.color);
  const P = new Float32Array(nv * 3), N = new Float32Array(nv * 3), U = new Float32Array(nv * 2), C = hasColor ? new Float32Array(nv * 3) : null;
  const I = nv > 65535 ? new Uint32Array(ni) : new Uint16Array(ni);
  let ov = 0, oi = 0; const col = new THREE.Color();
  for (const { g, color } of parts) {
    const n = g.attributes.position.count;
    if (!g.attributes.normal) g.computeVertexNormals();
    P.set(g.attributes.position.array, ov * 3); N.set(g.attributes.normal.array, ov * 3);
    if (g.attributes.uv) U.set(g.attributes.uv.array, ov * 2);
    if (C) { col.set(color ?? 0xffffff); for (let i = 0; i < n; i++) C.set([col.r, col.g, col.b], (ov + i) * 3); }
    if (g.index) for (let i = 0; i < g.index.count; i++) I[oi++] = g.index.array[i] + ov;
    else for (let i = 0; i < n; i++) I[oi++] = i + ov;
    ov += n;
  }
  const out = new THREE.BufferGeometry();
  out.setAttribute('position', new THREE.BufferAttribute(P, 3));
  out.setAttribute('normal', new THREE.BufferAttribute(N, 3));
  out.setAttribute('uv', new THREE.BufferAttribute(U, 2));
  if (C) out.setAttribute('color', new THREE.BufferAttribute(C, 3));
  out.setIndex(new THREE.BufferAttribute(I, 1));
  out.computeBoundingSphere();
  return out;
}
export function mat4(x = 0, y = 0, z = 0, rx = 0, ry = 0, rz = 0, s = 1) {
  const sc = typeof s === 'number' ? new THREE.Vector3(s, s, s) : new THREE.Vector3(...s);
  return new THREE.Matrix4().compose(new THREE.Vector3(x, y, z), new THREE.Quaternion().setFromEuler(new THREE.Euler(rx, ry, rz, 'YXZ')), sc);
}
