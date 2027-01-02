// Small procedural modelling kit producing merged, vertex-coloured geometry.
import * as THREE from '../vendor/three.module.min.js';
import { fixNormals } from './kit.js';

const _c = new THREE.Color(), _m = new THREE.Matrix4(), _n = new THREE.Matrix3(), _v = new THREE.Vector3(), _q = new THREE.Quaternion(), _e = new THREE.Euler(), _s = new THREE.Vector3();

export class Model {
  constructor() { this.P = []; this.N = []; this.C = []; this.M = []; this.I = []; this.stack = [new THREE.Matrix4()]; }
  get top() { return this.stack[this.stack.length - 1]; }
  push(p = [0, 0, 0], r = [0, 0, 0], s = 1) { const m = new THREE.Matrix4().compose(_v.fromArray(p), _q.setFromEuler(_e.set(r[0], r[1], r[2], r[3] || 'XYZ')), typeof s === 'number' ? _s.set(s, s, s) : _s.fromArray(s)); this.stack.push(this.top.clone().multiply(m)); return this; }
  pop() { this.stack.pop(); return this; }
  /** mat: [color, rough=0.5, metal=0, emit=0, coat=0] */
  add(g, mat, p = [0, 0, 0], r = [0, 0, 0], s = 1) {
    if (!Array.isArray(mat)) mat = [mat];
    r ||= [0, 0, 0]; p ||= [0, 0, 0];
    _m.compose(_v.fromArray(p), _q.setFromEuler(_e.set(r[0], r[1], r[2], r[3] || 'XYZ')), typeof s === 'number' ? _s.set(s, s, s) : _s.fromArray(s)).premultiply(this.top);
    _n.getNormalMatrix(_m); _c.set(mat[0]);
    const P = g.attributes.position, N = g.attributes.normal, o = this.P.length / 3, flip = _m.determinant() < 0;
    for (let i = 0; i < P.count; i++) {
      _v.fromBufferAttribute(P, i).applyMatrix4(_m); this.P.push(_v.x, _v.y, _v.z);
      _v.fromBufferAttribute(N, i).applyMatrix3(_n).normalize(); this.N.push(_v.x, _v.y, _v.z);
      this.C.push(_c.r, _c.g, _c.b, 1); this.M.push(mat[1] ?? 0.5, mat[2] ?? 0, mat[3] ?? 0, mat[4] ?? 0);
    }
    const idx = g.index ? g.index.array : Array.from({ length: P.count }, (_, i) => i);
    for (let i = 0; i < idx.length; i += 3) flip ? this.I.push(o + idx[i], o + idx[i + 2], o + idx[i + 1]) : this.I.push(o + idx[i], o + idx[i + 1], o + idx[i + 2]);
    g.dispose(); return this;
  }
  box(w, h, d, mat, p, r, rad = 0) { return this.add(rad ? rbox(w, h, d, rad) : new THREE.BoxGeometry(w, h, d), mat, p, r); }
  cyl(r0, r1, h, mat, p, r, seg = 16, open = false) { return this.add(new THREE.CylinderGeometry(r0, r1, h, seg, 1, open), mat, p, r); }
  ball(rad, mat, p, s = 1, seg = 16) { return this.add(new THREE.SphereGeometry(rad, seg, Math.max(6, seg >> 1)), mat, p, [0, 0, 0], s); }
  torus(R, t, mat, p, r, arc = Math.PI * 2, seg = 24) { return this.add(new THREE.TorusGeometry(R, t, 8, seg, arc), mat, p, r); }
  lathe(prof, mat, p, r, seg = 20) { return this.add(new THREE.LatheGeometry(prof.map(a => new THREE.Vector2(a[0], a[1])), seg), mat, p, r); }
  tube(pts, rad, mat, seg = 16, rs = 6, closed = false) { return this.add(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts.map(a => (a.isVector3 ? a : new THREE.Vector3(...a))), closed), seg, rad, rs, closed), mat); }
  /** Extrude a 2D outline (x,y) along z, centred. */
  ext(pts, depth, mat, p, r, bevel = 0.001) {
    const sh = pts instanceof THREE.Shape ? pts : new THREE.Shape(pts.map(a => new THREE.Vector2(a[0], a[1])));
    const g = new THREE.ExtrudeGeometry(sh, { depth, bevelEnabled: bevel > 0, bevelSize: bevel, bevelThickness: bevel, bevelSegments: 2, curveSegments: 10 });
    g.translate(0, 0, -depth / 2); return this.add(g, mat, p, r);
  }
  get empty() { return !this.I.length; }
  geometry() {
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(this.P, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(this.N, 3));
    g.setAttribute('aCol', new THREE.Float32BufferAttribute(this.C, 4)); g.setAttribute('aMat', new THREE.Float32BufferAttribute(this.M, 4));
    g.setAttribute('uv', new THREE.Float32BufferAttribute(new Float32Array(this.P.length / 3 * 2), 2));
    g.setIndex(this.I); fixNormals(g); g.computeBoundingSphere(); return g;
  }
}

export function rbox(w, h, d, r, seg = 2) {
  r = Math.min(r, w / 2, h / 2, d / 2) * 0.999;
  const n = seg * 2 + 1, g = new THREE.BoxGeometry(1, 1, 1, n, n, n), P = g.attributes.position, N = g.attributes.normal, half = [w / 2 - r, h / 2 - r, d / 2 - r];
  for (let i = 0; i < P.count; i++) {
    const v = [P.getX(i), P.getY(i), P.getZ(i)].map(c => { const k = Math.round((c + 0.5) * n); return k <= seg ? -(1 - k / seg) * 1 - 1e-3 + (k === seg ? 0 : 0) : (k - seg - 1) / seg + 1e-3; });
    const dir = new THREE.Vector3(...v.map(c => (Math.abs(c) < 0.01 ? 0 : c)));
    const sg = v.map(Math.sign); if (dir.lengthSq() === 0) dir.set(0, 0, 1); dir.normalize();
    P.setXYZ(i, sg[0] * half[0] + dir.x * r, sg[1] * half[1] + dir.y * r, sg[2] * half[2] + dir.z * r); N.setXYZ(i, dir.x, dir.y, dir.z);
  }
  return g;
}

/** Raw grid surface helper: fn(u,v)->[x,y,z]. */
export function surface(nu, nv, fn, closed = false) {
  const P = [], I = [], UV = [];
  for (let j = 0; j <= nv; j++) for (let i = 0; i <= nu; i++) { P.push(...fn(i / nu, j / nv)); UV.push(i / nu, j / nv); }
  for (let j = 0; j < nv; j++) for (let i = 0; i < nu; i++) { const a = j * (nu + 1) + i, b = a + 1, c = a + nu + 1, d = c + 1; I.push(a, b, d, a, d, c); }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(UV, 2)); g.setIndex(I); g.computeVertexNormals(); return g;
}
