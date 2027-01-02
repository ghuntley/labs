// The lead between a telephone receiver in someone's hand and its base.
import * as THREE from './three.js';
import { heroMat } from './models.js';

const SEG = 28, SIDE = 6;
const _a = new THREE.Vector3(), _b = new THREE.Vector3(), _q = new THREE.Vector3();
const _t = new THREE.Vector3(), _n = new THREE.Vector3(), _m = new THREE.Vector3(), _o = new THREE.Vector3(), _r = new THREE.Vector3(), _f = new THREE.Vector3();

// Points of a lead hanging from `a` (the receiver) to `b` (the base), kept clear of the caller.
// body: { x, z, yaw, floor }. rest: { y, r }, the top a desk phone stands on, for r metres around its base.
export function hang(out, a, b, body, rest = null) {
  const rx = -Math.cos(body.yaw), rz = Math.sin(body.yaw), fx = Math.sin(body.yaw), fz = Math.cos(body.yaw);
  const span = Math.hypot(b.x - a.x, b.z - a.z), low = Math.max(body.floor + 0.3, Math.min(a.y, b.y) - 0.3 - Math.max(0, 1.4 - span) * 0.25);
  // leave the handset downward and outward, then swing toward the base
  _r.set(rx, 0, rz); _f.set(fx, 0, fz);
  _a.copy(a).addScaledVector(_r, 0.22).addScaledVector(_f, 0.1); _a.y = low - 0.15;
  _b.lerpVectors(_a, b, 0.7); _b.y = low - 0.05;
  const n = out.length;
  for (let i = 0; i < n; i++) {
    const t = i / (n - 1), u = 1 - t, p = out[i];
    p.set(0, 0, 0).addScaledVector(a, u * u * u).addScaledVector(_a, 3 * u * u * t).addScaledVector(_b, 3 * u * t * t).addScaledVector(b, t * t * t);
    // stay outside the torso once clear of the face
    const clear = 0.24 * Math.min(1, t * 5), dx = p.x - body.x, dz = p.z - body.z, d = Math.hypot(dx, dz);
    if (d < clear) { const k = d > 1e-4 ? clear / d : 0; if (k) { p.x = body.x + dx * k; p.z = body.z + dz * k; } else p.addScaledVector(_r, clear); }
    if (rest) { const e = Math.max(0, Math.hypot(p.x - b.x, p.z - b.z) - rest.r); p.y = Math.max(p.y, rest.y + 0.012 - e * 2.5); }
  }
  return out;
}

export class Cord {
  constructor({ steel = false, tint } = {}) {
    const nv = (SEG + 1) * SIDE, col = new THREE.Color(steel ? '#6c7076' : tint || '#202024').multiplyScalar(steel ? 1 : 0.6), C = new Float32Array(nv * 3), M = new Float32Array(nv * 4), I = [];
    for (let i = 0; i < nv; i++) { col.toArray(C, i * 3); M.set([0, steel ? 0.45 : 0.5, steel ? 0.6 : 0, 0], i * 4); }
    for (let i = 0; i < SEG; i++) for (let j = 0; j < SIDE; j++) {
      const a = i * SIDE + j, b = i * SIDE + (j + 1) % SIDE, c = a + SIDE, d = b + SIDE; I.push(a, c, b, b, c, d);
    }
    const g = this.geo = new THREE.BufferGeometry();
    this.P = new THREE.BufferAttribute(new Float32Array(nv * 3), 3).setUsage(THREE.DynamicDrawUsage);
    this.N = new THREE.BufferAttribute(new Float32Array(nv * 3), 3).setUsage(THREE.DynamicDrawUsage);
    g.setAttribute('position', this.P); g.setAttribute('normal', this.N); g.setAttribute('color', new THREE.BufferAttribute(C, 3)); g.setAttribute('aMat', new THREE.BufferAttribute(M, 4)); g.setIndex(I);
    this.mat = heroMat({ baked: false, wear: 0 });
    this.mesh = new THREE.Mesh(g, this.mat); this.mesh.frustumCulled = false; this.mesh.visible = false; this.mesh.userData.mat = this.mat;
    this.pts = Array.from({ length: SEG + 1 }, () => new THREE.Vector3()); this.r = 0.0045;
  }
  set(a, b, body, rest) {
    const pts = hang(this.pts, a, b, body, rest), P = this.P.array, N = this.N.array;
    _n.set(1, 0, 0);
    for (let i = 0; i <= SEG; i++) {
      _t.subVectors(pts[Math.min(SEG, i + 1)], pts[Math.max(0, i - 1)]).normalize();
      _n.addScaledVector(_t, -_n.dot(_t)); if (_n.lengthSq() < 1e-6) _n.set(_t.y, -_t.x, 0.3); _n.normalize(); _m.crossVectors(_t, _n);
      for (let j = 0; j < SIDE; j++) {
        const an = j / SIDE * Math.PI * 2, k = (i * SIDE + j) * 3;
        _o.copy(_n).multiplyScalar(Math.cos(an)).addScaledVector(_m, Math.sin(an));
        _o.toArray(N, k); _q.copy(pts[i]).addScaledVector(_o, this.r).toArray(P, k);
      }
    }
    this.P.needsUpdate = this.N.needsUpdate = true;
  }
  dispose() { this.mesh.removeFromParent(); this.geo.dispose(); this.mat.dispose(); }
}
