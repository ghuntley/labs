// Geometry helpers: lofts, tubes, bevelled boxes and static batching.
import * as THREE from 'three';

const _q = new THREE.Quaternion(), _e = new THREE.Euler(), _p = new THREE.Vector3(), _s = new THREE.Vector3();
export const V = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z);

export function mat4(x = 0, y = 0, z = 0, rx = 0, ry = 0, rz = 0, sx = 1, sy = sx, sz = sx) {
  _e.set(rx, ry, rz, 'YXZ'); _q.setFromEuler(_e);
  return new THREE.Matrix4().compose(_p.set(x, y, z), _q, _s.set(sx, sy, sz));
}

// Normalise any geometry to non-indexed-or-indexed with pos/normal/uv/color.
function prep(g, color) {
  if (!g.attributes.normal) g.computeVertexNormals();
  const n = g.attributes.position.count;
  if (!g.attributes.uv) g.setAttribute('uv', new THREE.BufferAttribute(new Float32Array(n * 2), 2));
  if (!g.attributes.color || color) {
    const c = new Float32Array(n * 3), col = new THREE.Color(color ?? 0xffffff);
    const src = g.attributes.color;
    for (let i = 0; i < n; i++) {
      c[i * 3] = col.r * (src ? src.getX(i) : 1); c[i * 3 + 1] = col.g * (src ? src.getY(i) : 1); c[i * 3 + 2] = col.b * (src ? src.getZ(i) : 1);
    }
    g.setAttribute('color', new THREE.BufferAttribute(c, 3));
  }
  return g;
}

export function merge(list) {
  let nv = 0, ni = 0;
  for (const g of list) { prep(g); nv += g.attributes.position.count; ni += g.index ? g.index.count : g.attributes.position.count; }
  const P = new Float32Array(nv * 3), N = new Float32Array(nv * 3), U = new Float32Array(nv * 2), C = new Float32Array(nv * 3);
  const I = nv > 65535 ? new Uint32Array(ni) : new Uint16Array(ni);
  let ov = 0, oi = 0;
  for (const g of list) {
    const a = g.attributes, n = a.position.count;
    for (let i = 0; i < n; i++) {
      P[(ov + i) * 3] = a.position.getX(i); P[(ov + i) * 3 + 1] = a.position.getY(i); P[(ov + i) * 3 + 2] = a.position.getZ(i);
      N[(ov + i) * 3] = a.normal.getX(i); N[(ov + i) * 3 + 1] = a.normal.getY(i); N[(ov + i) * 3 + 2] = a.normal.getZ(i);
      U[(ov + i) * 2] = a.uv.getX(i); U[(ov + i) * 2 + 1] = a.uv.getY(i);
      C[(ov + i) * 3] = a.color.getX(i); C[(ov + i) * 3 + 1] = a.color.getY(i); C[(ov + i) * 3 + 2] = a.color.getZ(i);
    }
    if (g.index) for (let i = 0; i < g.index.count; i++) I[oi++] = g.index.getX(i) + ov;
    else for (let i = 0; i < n; i++) I[oi++] = ov + i;
    ov += n;
  }
  const out = new THREE.BufferGeometry();
  out.setAttribute('position', new THREE.BufferAttribute(P, 3));
  out.setAttribute('normal', new THREE.BufferAttribute(N, 3));
  out.setAttribute('uv', new THREE.BufferAttribute(U, 2));
  out.setAttribute('color', new THREE.BufferAttribute(C, 3));
  out.setIndex(new THREE.BufferAttribute(I, 1));
  out.computeBoundingSphere(); out.computeBoundingBox();
  return out;
}

// Collects static parts per material and emits one mesh each.
export class Batch {
  constructor() { this.groups = new Map(); }
  add(mat, g, m, color, o = {}) {
    if (g.userData.shared) g = g.clone();
    if (m) g.applyMatrix4(m);
    if (o.uv) boxUV(g, o.uv);
    prep(g, color);
    if (o.ao !== undefined) groundAO(g, o.ao, o.aoH ?? 6);
    if (o.shade) shade(g, o.shade);
    const key = mat.uuid + (o.cast === false ? 'n' : 'c') + (o.recv === false ? 'n' : 'r');
    let e = this.groups.get(key);
    if (!e) this.groups.set(key, (e = { mat, list: [], cast: o.cast !== false, recv: o.recv !== false }));
    e.list.push(g);
    return g;
  }
  build(parent) {
    const out = [];
    for (const e of this.groups.values()) {
      e.mat.vertexColors = true;
      const mesh = new THREE.Mesh(merge(e.list), e.mat);
      mesh.castShadow = e.cast; mesh.receiveShadow = e.recv;
      mesh.matrixAutoUpdate = false;
      parent.add(mesh); out.push(mesh);
      for (const g of e.list) g.dispose();
    }
    this.groups.clear();
    return out;
  }
}
export const shared = g => { g.userData.shared = true; return g; };

export function shade(g, fn) {
  const p = g.attributes.position, n = g.attributes.normal, c = g.attributes.color, col = new THREE.Color();
  for (let i = 0; i < p.count; i++) {
    col.setRGB(c.getX(i), c.getY(i), c.getZ(i));
    const r = fn(p.getX(i), p.getY(i), p.getZ(i), n.getX(i), n.getY(i), n.getZ(i), col);
    if (typeof r === 'number') c.setXYZ(i, col.r * r, col.g * r, col.b * r); else c.setXYZ(i, col.r, col.g, col.b);
  }
  return g;
}
export function groundAO(g, base = 0, h = 6, min = 0.45) {
  return shade(g, (x, y) => min + (1 - min) * Math.min(1, Math.max(0, (y - base) / h)) ** 0.7);
}
export function tint(g, fn) { prep(g); return shade(g, fn); }

// World-space box projection, `s` = world units per tile.
export function boxUV(g, s) {
  const p = g.attributes.position, n = g.attributes.normal;
  const uv = new Float32Array(p.count * 2);
  for (let i = 0; i < p.count; i++) {
    const ax = Math.abs(n.getX(i)), ay = Math.abs(n.getY(i)), az = Math.abs(n.getZ(i));
    let u, v;
    if (ay >= ax && ay >= az) { u = p.getX(i); v = p.getZ(i); }
    else if (ax >= az) { u = p.getZ(i); v = p.getY(i); }
    else { u = p.getX(i); v = p.getY(i); }
    uv[i * 2] = u / s; uv[i * 2 + 1] = v / s;
  }
  g.setAttribute('uv', new THREE.BufferAttribute(uv, 2));
  return g;
}
export function scaleUV(g, su, sv = su) {
  const uv = g.attributes.uv;
  for (let i = 0; i < uv.count; i++) uv.setXY(i, uv.getX(i) * su, uv.getY(i) * sv);
  return g;
}

// Box with rounded edges, centred.
export function rbox(w, h, d, r = 0.3, seg = 2) {
  r = Math.min(r, w / 2 - 1e-3, h / 2 - 1e-3, d / 2 - 1e-3);
  const n = seg * 2 + 1;
  const g = new THREE.BoxGeometry(1, 1, 1, n, n, n).toNonIndexed();
  const p = g.attributes.position, nor = g.attributes.normal;
  const half = [w / 2 - r, h / 2 - r, d / 2 - r];
  const v = [0, 0, 0], q = [0, 0, 0];
  for (let i = 0; i < p.count; i++) {
    v[0] = p.getX(i); v[1] = p.getY(i); v[2] = p.getZ(i);
    for (let k = 0; k < 3; k++) {
      // map grid coordinate to bevel layout
      const t = Math.round((v[k] + 0.5) * n); // 0..n
      const side = t <= seg ? -1 : 1, j = t <= seg ? seg - t : t - seg - 1;
      q[k] = side; v[k] = (j / seg);
    }
    // direction on the rounded corner
    let dx = q[0] * Math.tan((v[0] * Math.PI) / 4) , dy = q[1] * Math.tan((v[1] * Math.PI) / 4), dz = q[2] * Math.tan((v[2] * Math.PI) / 4);
    const fn = [nor.getX(i), nor.getY(i), nor.getZ(i)];
    const dir = [dx, dy, dz];
    for (let k = 0; k < 3; k++) if (Math.abs(fn[k]) > 0.5) dir[k] = Math.sign(fn[k]);
    const l = Math.hypot(...dir);
    const nn = dir.map(c => c / l);
    p.setXYZ(i, q[0] * half[0] + nn[0] * r, q[1] * half[1] + nn[1] * r, q[2] * half[2] + nn[2] * r);
    nor.setXYZ(i, nn[0], nn[1], nn[2]);
  }
  return g;
}
export const boxG = (w, h, d) => new THREE.BoxGeometry(w, h, d);
export const cylG = (rt, rb, h, seg = 16, open = false) => new THREE.CylinderGeometry(rt, rb, h, seg, 1, open);
export const sphG = (r, ws = 16, hs = 12) => new THREE.SphereGeometry(r, ws, hs);

// Surface of revolution from [[r, y], ...].
export function lathe(pts, seg = 24, uvScale = 0) {
  const g = new THREE.LatheGeometry(pts.map(([r, y]) => new THREE.Vector2(Math.max(r, 0.0001), y)), seg);
  if (uvScale) {
    let len = 0, rmax = 0;
    for (let i = 1; i < pts.length; i++) len += Math.hypot(pts[i][0] - pts[i - 1][0], pts[i][1] - pts[i - 1][1]);
    for (const p of pts) rmax = Math.max(rmax, p[0]);
    scaleUV(g, Math.max(1, Math.round((rmax * 6.283) / uvScale)), len / uvScale);
  }
  return g;
}

// Grid surface from fn(u, v, out:Vector3) over [0,1]^2.
export function sheet(nu, nv, fn, { flip = false, closeV = false, color } = {}) {
  const P = [], U = [], C = [], I = [], p = V(), c = new THREE.Color();
  for (let i = 0; i <= nu; i++) for (let j = 0; j <= nv; j++) {
    const u = i / nu, v = j / nv;
    fn(u, v, p); P.push(p.x, p.y, p.z); U.push(u, v);
    if (color) { color(u, v, c, p); C.push(c.r, c.g, c.b); }
  }
  const w = nv + 1;
  for (let i = 0; i < nu; i++) for (let j = 0; j < nv; j++) {
    const a = i * w + j, b = a + w, c2 = a + 1, d = b + 1;
    if (flip) I.push(a, c2, b, b, c2, d); else I.push(a, b, c2, b, d, c2);
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(P, 3));
  g.setAttribute('uv', new THREE.Float32BufferAttribute(U, 2));
  if (color) g.setAttribute('color', new THREE.Float32BufferAttribute(C, 3));
  g.setIndex(I); g.computeVertexNormals();
  if (closeV) {
    const n = g.attributes.normal;
    for (let i = 0; i <= nu; i++) {
      const a = i * w, b = a + nv;
      p.set(n.getX(a) + n.getX(b), n.getY(a) + n.getY(b), n.getZ(a) + n.getZ(b)).normalize();
      n.setXYZ(a, p.x, p.y, p.z); n.setXYZ(b, p.x, p.y, p.z);
    }
  }
  return g;
}

// Lofted body along z. prof(t) -> {z, w, h, y, hb?} ; cross-section superellipse.
export function loft(nu, nv, prof, o = {}) {
  const e = o.e ?? 2;
  return sheet(nu, nv, (u, v, p) => {
    const s = prof(u), a = v * Math.PI * 2 + Math.PI / 2 * (o.seam ?? -1);
    const ca = Math.cos(a), sa = Math.sin(a);
    const ex = Math.sign(ca) * Math.abs(ca) ** (2 / e), ey = Math.sign(sa) * Math.abs(sa) ** (2 / e);
    p.set((s.x || 0) + ex * s.w, s.y + ey * (sa < 0 ? (s.hb ?? s.h) : s.h), s.z);
  }, { closeV: true, flip: o.flip ?? true, color: o.color });
}

// Tapered tube through points. rad: number | fn(t)
export function tube(pts, rad, seg = 8, rs = 6, o = {}) {
  const curve = pts.getPointAt ? pts : new THREE.CatmullRomCurve3(pts.map(p => (p.isVector3 ? p : V(...p))), false, 'catmullrom', o.tension ?? 0.5);
  const fr = curve.computeFrenetFrames(seg, false);
  const R = typeof rad === 'function' ? rad : () => rad;
  const P = [], N = [], U = [], I = [], C = [], c = new THREE.Color(), p = V(), n = V();
  const len = curve.getLength();
  for (let i = 0; i <= seg; i++) {
    const t = i / seg; curve.getPointAt(t, p);
    const r = R(t);
    for (let j = 0; j <= rs; j++) {
      const a = (j / rs) * Math.PI * 2;
      n.copy(fr.normals[i]).multiplyScalar(Math.cos(a)).addScaledVector(fr.binormals[i], Math.sin(a));
      P.push(p.x + n.x * r, p.y + n.y * r, p.z + n.z * r); N.push(n.x, n.y, n.z);
      U.push(o.uvs ? (j / rs) * Math.max(1, Math.round((r * 6.28) / o.uvs)) : j / rs, o.uvs ? (t * len) / o.uvs : t);
      if (o.color) { o.color(t, c); C.push(c.r, c.g, c.b); }
    }
  }
  for (let i = 0; i < seg; i++) for (let j = 0; j < rs; j++) {
    const a = i * (rs + 1) + j, b = a + rs + 1;
    I.push(a, a + 1, b, b, a + 1, b + 1);
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(P, 3));
  g.setAttribute('normal', new THREE.Float32BufferAttribute(N, 3));
  g.setAttribute('uv', new THREE.Float32BufferAttribute(U, 2));
  if (o.color) g.setAttribute('color', new THREE.Float32BufferAttribute(C, 3));
  g.setIndex(I);
  return g;
}

// Cheap 3D value noise for displacing rocks.
function h3(x, y, z) { let h = Math.imul(x, 374761393) ^ Math.imul(y, 668265263) ^ Math.imul(z, 2147483647); h = Math.imul(h ^ (h >>> 13), 1274126177); return ((h ^ (h >>> 16)) >>> 0) / 4294967296; }
export function noise3(x, y, z) {
  const xi = Math.floor(x), yi = Math.floor(y), zi = Math.floor(z);
  let fx = x - xi, fy = y - yi, fz = z - zi;
  fx = fx * fx * (3 - 2 * fx); fy = fy * fy * (3 - 2 * fy); fz = fz * fz * (3 - 2 * fz);
  const l = (a, b, t) => a + (b - a) * t;
  return l(l(l(h3(xi, yi, zi), h3(xi + 1, yi, zi), fx), l(h3(xi, yi + 1, zi), h3(xi + 1, yi + 1, zi), fx), fy),
    l(l(h3(xi, yi, zi + 1), h3(xi + 1, yi, zi + 1), fx), l(h3(xi, yi + 1, zi + 1), h3(xi + 1, yi + 1, zi + 1), fx), fy), fz);
}
export function fbm3(x, y, z, o = 4) { let s = 0, a = 0.5, f = 1; for (let i = 0; i < o; i++) { s += a * noise3(x * f, y * f, z * f); f *= 2.03; a *= 0.5; } return s / (1 - 2 * a) ; }

// Lumpy rock, unit-ish radius, flat-bottomed.
export function rock(seed = 1, detail = 3, amp = 0.35, flat = 0.6) {
  let g = new THREE.IcosahedronGeometry(1, detail);
  g.deleteAttribute('normal'); g.deleteAttribute('uv');
  g = weld(g);
  const p = g.attributes.position, v = V();
  for (let i = 0; i < p.count; i++) {
    v.fromBufferAttribute(p, i);
    const n = fbm3(v.x * 1.3 + seed * 7.1, v.y * 1.3 + seed, v.z * 1.3, 4);
    const r = 1 + (n - 0.5) * 2 * amp * 1.6;
    v.multiplyScalar(r);
    if (v.y > flat) v.y = flat + (v.y - flat) * 0.35;
    p.setXYZ(i, v.x, v.y, v.z);
  }
  g.computeVertexNormals();
  const uv = new Float32Array(p.count * 2);
  for (let i = 0; i < p.count; i++) { const x = p.getX(i), y = p.getY(i), z = p.getZ(i); uv[i * 2] = (x + z * 0.7) * 0.9; uv[i * 2 + 1] = (y * 1.2 + z * 0.7 - x * 0.4) * 0.9; }
  g.setAttribute('uv', new THREE.BufferAttribute(uv, 2));
  return g;
}
export function weld(g) {
  const p = g.attributes.position, map = new Map(), P = [], I = [];
  for (let i = 0; i < p.count; i++) {
    const k = `${Math.round(p.getX(i) * 1e4)},${Math.round(p.getY(i) * 1e4)},${Math.round(p.getZ(i) * 1e4)}`;
    let j = map.get(k);
    if (j === undefined) { j = P.length / 3; map.set(k, j); P.push(p.getX(i), p.getY(i), p.getZ(i)); }
    I.push(j);
  }
  const o = new THREE.BufferGeometry();
  o.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); o.setIndex(I);
  return o;
}
export function lumpy(g, amp, freq, seed = 0) {
  const p = g.attributes.position, n = g.attributes.normal;
  for (let i = 0; i < p.count; i++) {
    const x = p.getX(i), y = p.getY(i), z = p.getZ(i);
    const d = (fbm3(x * freq + seed, y * freq, z * freq, 3) - 0.5) * 2 * amp;
    p.setXYZ(i, x + n.getX(i) * d, y + n.getY(i) * d, z + n.getZ(i) * d);
  }
  g.computeVertexNormals();
  return g;
}
