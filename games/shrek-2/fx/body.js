// Points on a character, read from the drawn skeleton when there is one.
import * as THREE from '../vendor/three.module.min.js';
import { SOCKETS } from '../core/rig.js';
import { clamp } from './util.js';

const V = new THREE.Vector3(), Q = new THREE.Quaternion();
const arr = v => [v.x, v.y, v.z];
const M4 = new THREE.Matrix4(), skins = new WeakMap(), LOBES = 9;

// Points spread evenly over a figure's surface, each riding on its strongest bone.
function skinOf(f) {
  let s = skins.get(f); if (s) return s;
  const meshes = (f.meshes || []).filter(m => m.isSkinnedMesh && m.visible && !m.userData.fur && !/wing|glass/.test(m.name) && m.geometry.attributes.skinIndex && m.geometry.index);
  if (!meshes.length) return null;
  const H = f.height || 1.8, cell = H / 14, seen = new Set(), pts = [], v = new THREE.Vector3(), n = new THREE.Vector3();
  for (const m of meshes) {
    const g = m.geometry, P = g.attributes.position, N = g.attributes.normal, I = g.attributes.skinIndex, W = g.attributes.skinWeight, idx = g.index;
    const rg = m.userData.ranges, [o, c] = rg ? (rg[2]?.[1] ? rg[2] : rg[0]) : [0, idx.count], step = 3 * Math.max(1, Math.floor(c / 3 / 1500));
    for (let i = o; i < o + c; i += step) {
      const k = idx.getX(i); v.fromBufferAttribute(P, k);
      const key = Math.floor(v.x / cell) + ',' + Math.floor(v.y / cell) + ',' + Math.floor(v.z / cell);
      if (seen.has(key)) continue; seen.add(key);
      let b = 0, bw = -1; for (let j = 0; j < 4; j++) { const w = W.getComponent(k, j); if (w > bw) { bw = w; b = I.getComponent(k, j); } }
      const bone = m.skeleton.bones[b], inv = m.skeleton.boneInverses[b]; if (!bone) continue;
      if (N) n.fromBufferAttribute(N, k); else n.set(0, 0, 0);
      M4.multiplyMatrices(inv, m.bindMatrix);
      const p = v.clone().applyMatrix4(M4), q = n.clone().transformDirection(M4);
      pts.push({ bone, p, q, o: v.clone() });
    }
  }
  if (pts.length < 12) return null;
  // a handful of parts of the body, each to be covered by one patch of light
  const seeds = [pts[0].o], far = pts.map(() => 1e9);
  for (let i = 0; i < LOBES; i++) {
    let best = 0; const o = seeds[i];
    pts.forEach((q, j) => { const d = q.o.distanceToSquared(o); if (d < far[j]) { far[j] = d; q.lobe = i; } if (far[j] > far[best]) best = j; });
    seeds.push(pts[best].o);
  }
  skins.set(f, s = { pts, stamp: -1 }); return s;
}

export class Body {
  constructor(actor, find, fig = null, clock = null) { this.a = actor; this.find = find; this.fig0 = fig; this.clock = clock; }
  get fig() {
    const f = this.find?.(this.a) || this.fig0;
    return f && f.root && f.root.parent && (f.root.visible !== false || this.ghost) ? f : null;
  }
  // Keeps reading a figure the scene hid in the same instant, to take its shape one last time.
  linger() { this.ghost = true; return this; }
  get h() { return this.a.height || 1.8; }
  // size relative to a grown person
  get k() { return clamp(this.h / 1.8, 0.12, 14); }
  get r() { return this.a.radius || this.h * 0.18; }
  // Half the width of the torso.
  get girth() {
    const f = this.fig, g = f?.body?.girth, k = this.a.size || 1;
    if (typeof g === 'number') return g * k;
    if (Array.isArray(g) && g.length) { if (this.gw?.f !== f) this.gw = { f, w: Math.max(...g.map(r => Math.max(r[1] || 0, r[2] || 0))) }; if (this.gw.w > 0) return this.gw.w * k; }
    return this.r * 0.8;
  }
  get length() { const l = this.fig?.body?.length; return l ? l * (this.a.size || 1) : this.h * 0.8; }
  get eyeR() { return (this.fig?.def?.eyes?.r || 0) * (this.a.size || 1) || this.head * 0.18; }
  get quad() { return this.a.rig === 'quad'; }
  get alive() { return !this.a.gone; }
  get shown() { return !this.a.gone && this.a.visible !== false; }
  // half the width of the head
  get head() {
    const f = this.fig, s = f?.body?.faceSize;
    if (s) return s * (this.a.size || 1) * (this.quad ? 0.3 : 0.36);
    return this.h * (this.quad ? 0.16 : this.h < 1 ? 0.2 : 0.11);
  }
  get fwd() { const y = this.a.yaw || 0; return [Math.sin(y), 0, Math.cos(y)]; }
  get left() { const y = this.a.yaw || 0; return [Math.cos(y), 0, -Math.sin(y)]; }

  bone(n) { const b = this.fig?.bones?.[n]; return b?.isObject3D ? b : null; }
  sock(n) {
    const f = this.fig; if (!f?.socket) return null;
    if (!(SOCKETS[f.rig]?.[n] || f.def?.sockets?.[n])) return null;
    try { const s = f.socket(n); return s?.isObject3D ? s : null; } catch { return null; }
  }
  // A node's world position, trusted only near the actor.
  read(node, off) {
    if (!node) return null;
    node.updateWorldMatrix(true, false);
    if (off) { V.set(off[0], off[1], off[2]); node.localToWorld(V); } else V.setFromMatrixPosition(node.matrixWorld);
    const p = this.a.pos, lim = this.h * 2 + 1;
    return Math.abs(V.x - p[0]) < lim && Math.abs(V.y - p[1]) < lim && Math.abs(V.z - p[2]) < lim ? arr(V) : null;
  }
  rel(l, u, f, from = this.feet()) { const L = this.left, F = this.fwd; return [from[0] + L[0] * l + F[0] * f, from[1] + u, from[2] + L[2] * l + F[2] * f]; }

  feet() {
    const f = this.fig, p = this.a.pos;
    if (f && this.a.mount) { const q = f.root.position; if (Math.hypot(q.x - p[0], q.y - p[1], q.z - p[2]) < 6) return arr(q); }
    return [p[0], p[1], p[2]];
  }
  eye() {
    const l = this.read(this.bone('eye_l')), r = l && this.read(this.bone('eye_r'));
    if (l && r) return [(l[0] + r[0]) / 2, (l[1] + r[1]) / 2, (l[2] + r[2]) / 2];
    const hd = this.a.rig !== 'custom' && this.read(this.bone('head'));
    if (hd) return this.rel(0, this.head * 0.6, this.head * 0.6, hd);
    return [...(this.a.eye || this.rel(0, this.h * 0.9, 0))];
  }
  // The frame of the head as drawn: left, up and forward.
  face() {
    const b = this.bone('head');
    if (b) {
      b.updateWorldMatrix(true, false); b.getWorldQuaternion(Q);
      const F = arr(V.set(0, 0, 1).applyQuaternion(Q)), A = this.fwd;
      if (F[0] * A[0] + F[2] * A[2] > -0.3) return { f: F, l: arr(V.set(1, 0, 0).applyQuaternion(Q)), u: arr(V.set(0, 1, 0).applyQuaternion(Q)) };
    }
    return { f: this.fwd, l: this.left, u: [0, 1, 0] };
  }
  // Just below one eye. side 1 left, -1 right
  eyeAt(side) {
    const er = this.eyeR, e = this.read(this.bone(side > 0 ? 'eye_l' : 'eye_r')), { f, l, u } = this.face();
    const o = e || this.eye(), wide = this.quad || this.a.rig === 'custom';
    const [x, y, z] = e ? [side * er * (wide ? 1.3 : 0.3), -er * 1.15, er * (wide ? 0.8 : 1.15)] : [side * this.head * 0.4, -er, this.head * 0.5];
    return [0, 1, 2].map(i => o[i] + l[i] * x + u[i] * y + f[i] * z);
  }
  top() {
    const s = this.read(this.sock('head'));
    if (s) return s;
    const e = this.eye(); return [e[0], e[1] + this.head * 1.1, e[2]];
  }
  mouth() {
    const s = this.read(this.sock('mouth'));
    if (s) return s;
    if (this.a.rig === 'custom') {
      const j = this.read(this.bone('jaw') || this.bone('mouth') || this.bone('snout'));
      if (j) return j;
      const e = this.eye(); return this.rel(0, -this.h * 0.12, this.h * 0.3, e);
    }
    return this.rel(0, -this.head * 0.6, this.head * 0.4, this.eye());
  }
  // Which way the face points.
  gaze() {
    const b = this.bone('head');
    if (b) { b.getWorldQuaternion(Q); V.set(0, 0, 1).applyQuaternion(Q); const F = this.fwd; if (V.x * F[0] + V.z * F[2] > 0.2) return arr(V); }
    return this.fwd;
  }
  chest() {
    const c = this.read(this.bone('chest') || this.bone('spine'));
    if (c) return c;
    return [...(this.a.chest || this.rel(0, this.h * 0.65, 0))];
  }
  mid() { const f = this.feet(), c = this.chest(); return [f[0] + (c[0] - f[0]) * 0.5, f[1] + (c[1] - f[1]) * 0.8, f[2] + (c[2] - f[2]) * 0.5]; }
  hand() { return this.read(this.sock('hand_r')) || this.rel(-this.r, this.h * 0.7, this.h * 0.25); }
  // Tip of a held wand.
  tip() {
    const H = this.a.held || {}, side = Object.keys(H).find(k => /wand/.test(H[k])) || (H.hand_l && !H.hand_r ? 'hand_l' : 'hand_r');
    const s = this.sock(side), held = s?.children?.find(c => c.userData?.tip) || s?.children?.[0];
    if (held && this.a.held?.[side]) {
      const t = held.userData?.tip?.isObject3D && this.read(held.userData.tip);
      if (t) return t;
      const b = new THREE.Box3().setFromObject(held);
      if (!b.isEmpty()) { const o = this.read(s), c = arr(b.getCenter(V)); if (o) return [c[0] + (c[0] - o[0]) * 0.9, c[1] + (c[1] - o[1]) * 0.9, c[2] + (c[2] - o[2]) * 0.9]; }
    }
    return (side !== 'hand_r' && this.read(s)) || this.hand();
  }
  // A random point on the drawn surface, lifted off it by `lift` metres. Falls back to any().
  skin(r, lift = 0) {
    const f = this.fig, s = f && skinOf(f);
    if (!s) return this.any(r, 1.1 + lift / Math.max(this.girth, 0.05));
    const now = this.clock ? this.clock.frame : -2;
    if (s.stamp !== now || now === -2) { f.root.updateWorldMatrix(true, true); s.stamp = now; }
    const q = s.pts[Math.floor(r() * s.pts.length)], k = lift / (this.a.size || 1);
    V.copy(q.p).addScaledVector(q.q, k).applyMatrix4(q.bone.matrixWorld);
    const p = this.a.pos, lim = this.h * 2 + 1;
    return Math.abs(V.x - p[0]) < lim && Math.abs(V.y - p[1]) < lim && Math.abs(V.z - p[2]) < lim ? arr(V) : this.any(r, 1.1);
  }
  // Patches that together cover the drawn body as seen from `cam`, laid on the plane through `c`.
  // Returns { lobes: [[x, y, halfW, halfH]], near } with x, y along `right` and `upv`, or null.
  cover(c, right, upv, deep, cam) {
    const f = this.fig, s = f && skinOf(f); if (!s) return null;
    const now = this.clock ? this.clock.frame : -2;
    if (s.stamp !== now || now === -2) { f.root.updateWorldMatrix(true, true); s.stamp = now; }
    const dot = (x, y, z, a) => x * a[0] + y * a[1] + z * a[2];
    const ex = cam[0] - c[0], ey = cam[1] - c[1], ez = cam[2] - c[2], D = dot(ex, ey, ez, deep), cx = dot(ex, ey, ez, right), cy = dot(ex, ey, ez, upv);
    if (D < 0.2) return null;
    const lim = this.h * 2 + 1, step = Math.max(1, Math.floor(s.pts.length / 240)), B = [], P = [];
    let near = 0;
    for (let i = 0; i < s.pts.length; i += step) {
      const q = s.pts[i]; V.copy(q.p).applyMatrix4(q.bone.matrixWorld);
      const x = V.x - c[0], y = V.y - c[1], z = V.z - c[2];
      if (Math.abs(x) + Math.abs(y) + Math.abs(z) > lim * 2) continue;
      const d = dot(x, y, z, deep), k = D / Math.max(D - d, D * 0.4);
      const u = cx + (dot(x, y, z, right) - cx) * k, v = cy + (dot(x, y, z, upv) - cy) * k;
      near = Math.max(near, d); P.push(u, v, q.lobe);
      const b = B[q.lobe] ||= [u, u, v, v, 1];
      b[0] = Math.min(b[0], u); b[1] = Math.max(b[1], u); b[2] = Math.min(b[2], v); b[3] = Math.max(b[3], v);
    }
    if (P.length < 30) return null;
    const min = this.h * 0.06, L = B.map(b => b && [(b[0] + b[1]) / 2, (b[2] + b[3]) / 2, Math.max((b[1] - b[0]) / 2, min), Math.max((b[3] - b[2]) / 2, min), 1]);
    // widen each ellipse until every point of its part lies inside
    for (let i = 0; i < P.length; i += 3) { const l = L[P[i + 2]]; l[4] = Math.max(l[4], Math.hypot((P[i] - l[0]) / l[2], (P[i + 1] - l[1]) / l[3])); }
    return { lobes: L.filter(Boolean).map(l => [l[0], l[1], l[2] * l[4], l[3] * l[4]]), near };
  }
  // A random point over the body.
  any(r, pad = 1) {
    const f = this.feet(), t = this.top(), u = r(), a = r() * 6.283, w = Math.max(this.girth, this.h * 0.12) * pad * (0.6 + 0.5 * r());
    const along = this.quad ? (r() - 0.4) * this.length : 0, F = this.fwd;
    const y = this.quad ? f[1] + this.h * (0.25 + 0.6 * u) : f[1] + (t[1] - f[1]) * u;
    const cx = this.quad ? f[0] + F[0] * along : f[0] + (t[0] - f[0]) * u, cz = this.quad ? f[2] + F[2] * along : f[2] + (t[2] - f[2]) * u;
    const ww = this.quad ? w : w * (u > 0.8 ? 0.7 : 1);
    return [cx + Math.cos(a) * ww, y, cz + Math.sin(a) * ww];
  }
}
