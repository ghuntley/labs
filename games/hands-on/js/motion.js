import * as THREE from '../../skyspine/vendor/three.module.min.js';

export const clamp = (x, a = 0, b = 1) => (x < a ? a : x > b ? b : x);
export const lerp = (a, b, t) => a + (b - a) * t;
export const smooth = t => { t = clamp(t); return t * t * (3 - 2 * t); };
/** Minimum-jerk profile: the velocity curve of a natural human reach. */
export const minJerk = t => { t = clamp(t); return t * t * t * (10 + t * (-15 + 6 * t)); };
export const easeOut = t => 1 - (1 - clamp(t)) ** 3;
export const easeIn = t => clamp(t) ** 3;
export const easeInOut = t => { t = clamp(t); return t < 0.5 ? 4 * t * t * t : 1 - (-2 * t + 2) ** 3 / 2; };
export const backOut = (t, s = 1.2) => { t = clamp(t) - 1; return 1 + t * t * ((s + 1) * t + s); };
export const damp = (a, b, rate, dt) => a + (b - a) * (1 - Math.exp(-rate * dt));
export const approach = (a, b, step) => (a < b ? Math.min(b, a + step) : Math.max(b, a - step));
export const window01 = (t, a, b) => clamp((t - a) / (b - a));

/** Cheap smooth 1D noise in [-1, 1]. */
export function wobble(t, seed = 0) {
  return Math.sin(t * 1.0 + seed * 12.9898) * 0.5 + Math.sin(t * 2.31 + seed * 78.233) * 0.3 + Math.sin(t * 4.17 + seed * 37.719) * 0.2;
}

export function rng(seed = 1) {
  let s = seed >>> 0 || 1;
  return () => { s ^= s << 13; s >>>= 0; s ^= s >>> 17; s ^= s << 5; s >>>= 0; return s / 4294967296; };
}

/** Damped spring on a scalar. Semi-implicit Euler, stable for our step sizes. */
export class Spring {
  constructor(hz = 4, zeta = 0.7, x = 0) { this.hz = hz; this.zeta = zeta; this.x = x; this.v = 0; this.target = x; }
  step(dt) {
    const w = this.hz * Math.PI * 2;
    this.v += ((this.target - this.x) * w * w - 2 * this.zeta * w * this.v) * dt;
    this.x += this.v * dt;
    return this.x;
  }
  reset(x = 0) { this.x = this.target = x; this.v = 0; }
}
export class Spring3 {
  constructor(hz = 4, zeta = 0.7) { this.s = [new Spring(hz, zeta), new Spring(hz, zeta), new Spring(hz, zeta)]; this.v = new THREE.Vector3(); }
  kick(x, y, z) { this.s[0].v += x; this.s[1].v += y; this.s[2].v += z; }
  to(x, y, z) { this.s[0].target = x; this.s[1].target = y; this.s[2].target = z; }
  step(dt) { return this.v.set(this.s[0].step(dt), this.s[1].step(dt), this.s[2].step(dt)); }
  reset() { for (const s of this.s) s.reset(); this.v.set(0, 0, 0); }
}

// ---- rigid transforms {pos, quat}
export const xf = (pos, quat) => ({ pos: pos ? pos.clone() : new THREE.Vector3(), quat: quat ? quat.clone() : new THREE.Quaternion() });
export const xfAt = (x, y, z, rx = 0, ry = 0, rz = 0) => ({ pos: new THREE.Vector3(x, y, z), quat: new THREE.Quaternion().setFromEuler(new THREE.Euler(rx, ry, rz, 'YXZ')) });
export const copyXf = (o, a) => { o.pos.copy(a.pos); o.quat.copy(a.quat); return o; };
/** o = parent * child */
export function mulXf(o, parent, child) {
  _v.copy(child.pos).applyQuaternion(parent.quat).add(parent.pos);
  o.quat.multiplyQuaternions(parent.quat, child.quat); o.pos.copy(_v); return o;
}
export function invXf(o, a) { o.quat.copy(a.quat).invert(); o.pos.copy(a.pos).negate().applyQuaternion(o.quat); return o; }
export function mixXf(o, a, b, t) { o.pos.lerpVectors(a.pos, b.pos, t); o.quat.slerpQuaternions(a.quat, b.quat, t); return o; }
export function mirrorXf(o, a) { o.pos.set(-a.pos.x, a.pos.y, a.pos.z); o.quat.set(a.quat.x, -a.quat.y, -a.quat.z, a.quat.w); return o; }
export const toLocal = (o, frame, p) => o.copy(p).sub(frame.pos).applyQuaternion(_q.copy(frame.quat).invert());
export const toWorld = (o, frame, p) => o.copy(p).applyQuaternion(frame.quat).add(frame.pos);
const _v = new THREE.Vector3(), _q = new THREE.Quaternion();

/** Quadratic arc between two points, bulging by `lift`. */
export function arc(o, a, b, t, lift) {
  o.lerpVectors(a, b, t);
  return o.addScaledVector(lift, 4 * t * (1 - t));
}
