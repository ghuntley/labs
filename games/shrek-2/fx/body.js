// Points on a character, read from the drawn skeleton when there is one.
import * as THREE from '../vendor/three.module.min.js';
import { SOCKETS } from '../core/rig.js';
import { clamp } from './util.js';

const V = new THREE.Vector3(), Q = new THREE.Quaternion();
const arr = v => [v.x, v.y, v.z];

export class Body {
  constructor(actor, find, fig = null) { this.a = actor; this.find = find; this.fig0 = fig; this.last = [...actor.pos]; }
  get fig() {
    const f = this.find?.(this.a) || this.fig0;
    return f && f.root && f.root.parent && f.root.visible !== false ? f : null;
  }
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
  // side 1 left, -1 right
  eyeAt(side) {
    const er = this.eyeR, e = this.read(this.bone(side > 0 ? 'eye_l' : 'eye_r'));
    if (e) return this.rel(side * er * (this.quad ? 1.1 : 0.4), -er * 1.1, er * (this.quad ? 0.5 : 1.2), e);
    return this.rel(side * this.head * 0.4, 0, this.head * 0.5, this.eye());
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
    const b = this.a.rig !== 'custom' && this.bone('head');
    if (b) { b.getWorldQuaternion(Q); V.set(0, 0, 1).applyQuaternion(Q); const F = this.fwd; if (V.x * F[0] + V.z * F[2] > 0.2) return arr(V); }
    return this.fwd;
  }
  chest() {
    const c = this.a.rig !== 'custom' && this.read(this.bone('chest') || this.bone('spine'));
    if (c) return c;
    return [...(this.a.chest || this.rel(0, this.h * 0.65, 0))];
  }
  mid() { const f = this.feet(), c = this.chest(); return [f[0] + (c[0] - f[0]) * 0.5, f[1] + (c[1] - f[1]) * 0.8, f[2] + (c[2] - f[2]) * 0.5]; }
  hand() { return this.read(this.sock('hand_r')) || this.rel(-this.r, this.h * 0.7, this.h * 0.25); }
  // Tip of a held wand.
  tip() {
    const s = this.sock('hand_r'), held = s?.children?.[0];
    if (held && this.a.held?.hand_r) {
      const b = new THREE.Box3().setFromObject(held);
      if (!b.isEmpty()) { const o = this.read(s), c = arr(b.getCenter(V)); if (o) return [c[0] + (c[0] - o[0]) * 0.9, c[1] + (c[1] - o[1]) * 0.9, c[2] + (c[2] - o[2]) * 0.9]; }
    }
    return this.hand();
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
