// Secondary motion: spring chains for hair, ears, tails and cloth; jiggle; joint helpers; skirts that follow legs.
import * as THREE from '../../vendor/three.module.min.js';
import { TUNE, SWITCH } from './tune.js';
import { clamp } from '../../engine/math.js';

const V = () => new THREE.Vector3(), Q = () => new THREE.Quaternion();
const a = V(), b = V(), c = V(), d = V(), e = V(), q = Q(), q2 = Q(), pq = Q(), m4 = new THREE.Matrix4();

// Colliders: { bone, a:[x,y,z], b:[x,y,z], r } in model bind space -> capsules riding bones.
export function makeColliders(list, bones, J) {
  return (list || []).filter(k => bones[k.bone]).map(k => {
    const o = J[k.bone], A = new THREE.Vector3(...k.a).sub(o), B = new THREE.Vector3(...(k.b || k.a)).sub(o);
    return { bone: bones[k.bone], A, B, r: k.r, wa: V(), wb: V(), tag: k.tag };
  });
}
function placeColliders(cols, s) { for (const k of cols) { k.wa.copy(k.A).applyMatrix4(k.bone.matrixWorld); k.wb.copy(k.B).applyMatrix4(k.bone.matrixWorld); k.wr = k.r * s; } }
function pushOut(p, cols, pad, only) {
  for (const k of cols) {
    if (only && k.tag && !only.includes(k.tag)) continue;
    e.subVectors(k.wb, k.wa); const l = e.lengthSq(), t = l > 1e-10 ? clamp(c.subVectors(p, k.wa).dot(e) / l) : 0;
    c.copy(k.wa).addScaledVector(e, t); d.subVectors(p, c); const dist = d.length(), r = k.wr + pad;
    if (dist < r && dist > 1e-6) p.addScaledVector(d, (r - dist) / dist);
  }
}

// A chain of bones simulated as verlet points in world space.
// def: { bones, tip, stiff 0..1 (pull to rest per step), drag 0..1, grav, r, limit (rad), hit: [tags] }
export class Chain {
  constructor(def, bones) {
    this.def = def; this.b = def.bones.map(n => bones[n]).filter(Boolean);
    this.stiff = def.stiff ?? 0.08; this.drag = def.drag ?? 0.12; this.grav = def.grav ?? 1; this.r = def.r ?? 0.02; this.limit = def.limit ?? 1.6;
    this.off = this.b.map((bn, i) => (i < this.b.length - 1 ? this.b[i + 1].position.clone() : new THREE.Vector3(...def.tip)));
    this.p = this.b.map(() => V()); this.o = this.b.map(() => V()); this.goal = this.b.map(() => Q()); // goal: extra local rotation of the rest pose
    this.init = false; this.wind = def.wind ?? 1;
  }
  reset() { this.init = false; for (const bn of this.b) bn.quaternion.identity(); }
  step(h, s, cols, wind, steps) {
    const B = this.b; if (!B.length) return;
    const par = B[0].parent; par.updateWorldMatrix(true, false);
    par.matrixWorld.decompose(a, pq, c);
    const head = a.copy(B[0].position).applyMatrix4(par.matrixWorld).clone();
    if (!this.init || this.p[0].distanceTo(head) > 3 * s + this.off[0].length() * s * 4) {
      const cur = head.clone(); q.copy(pq);
      for (let i = 0; i < B.length; i++) { q.multiply(this.goal[i]); cur.add(b.copy(this.off[i]).multiplyScalar(s).applyQuaternion(q)); this.p[i].copy(cur); this.o[i].copy(cur); }
      this.init = true;
    }
    const g = -TUNE.gravityMps2 * this.grav * h * h * Math.min(1.5, Math.max(0.3, s * (this.def.gscale ?? 1)));
    for (let it = 0; it < Math.max(1, steps); it++) {
      const cur = this._c || (this._c = V()); cur.copy(head); q.copy(pq);
      for (let i = 0; i < B.length; i++) {
        const len = this.off[i].length() * s, p = this.p[i], o = this.o[i];
        q2.copy(q).multiply(this.goal[i]);
        const rest = b.copy(this.off[i]).normalize().applyQuaternion(q2);
        if (steps) {
          d.subVectors(p, o).multiplyScalar(1 - this.drag); o.copy(p); p.add(d); p.y += g;
          if (wind) p.addScaledVector(wind, h * h * this.wind * TUNE.windGain * 10);
          // pull toward the rest direction
          const k = this.stiff * (this.def.fall ? Math.pow(this.def.fall, i) : 1);
          p.x += (cur.x + rest.x * len - p.x) * k; p.y += (cur.y + rest.y * len - p.y) * k; p.z += (cur.z + rest.z * len - p.z) * k;
        }
        d.subVectors(p, cur).normalize();
        const ang = Math.acos(clamp(d.dot(rest), -1, 1));
        if (ang > this.limit) { d.lerp(rest, 1 - this.limit / ang).normalize(); }
        p.copy(cur).addScaledVector(d, len);
        if (cols.length && this.def.hit !== false) { pushOut(p, cols, this.r * s, this.def.hit); if (this.floor !== undefined && p.y < this.floor) p.y = this.floor; d.subVectors(p, cur).normalize(); p.copy(cur).addScaledVector(d, len); }
        // rotation taking the rest child offset onto d
        const loc = c.copy(this.off[i]).normalize().applyQuaternion(q2);
        const sw = (this._q || (this._q = Q())).setFromUnitVectors(loc, d);
        q2.premultiply(sw);
        if (it === Math.max(1, steps) - 1) B[i].quaternion.copy(q).invert().multiply(q2);
        q.copy(q2); cur.copy(p);
      }
    }
  }
}

// Damped spring offset driven by the acceleration of its parent.
export class Jiggle {
  constructor(def, bone) { Object.assign(this, { def, bone, rest: bone.position.clone(), x: V(), v: V(), last: V(), vel: V(), init: false }); }
  reset() { this.init = false; this.x.set(0, 0, 0); this.v.set(0, 0, 0); this.bone.position.copy(this.rest); }
  step(dt, s) {
    if (!SWITCH.jiggle || dt <= 0) return;
    const D = this.def, par = this.bone.parent; par.updateWorldMatrix(true, false);
    a.copy(this.rest).applyMatrix4(par.matrixWorld);
    if (!this.init || a.distanceTo(this.last) > 2 * s + 0.5) { this.last.copy(a); this.vel.set(0, 0, 0); this.init = true; return; }
    b.subVectors(a, this.last).divideScalar(dt); this.last.copy(a);
    c.subVectors(b, this.vel); this.vel.lerp(b, 0.6);
    const max = (D.max ?? 0.03) * s, gain = (D.gain ?? 1) * TUNE.jiggleGain;
    this.v.addScaledVector(c, -0.35 * gain);
    const w = (D.hz ?? TUNE.jiggleHz) * Math.PI * 2, z = D.damp ?? TUNE.jiggleDamp, n = Math.ceil(dt / 0.017), h = dt / n;
    for (let i = 0; i < n; i++) { this.v.addScaledVector(this.x, -w * w * h).multiplyScalar(Math.exp(-2 * z * w * h)); this.x.addScaledVector(this.v, h); }
    if (this.x.length() > max) { this.x.setLength(max); this.v.multiplyScalar(0.5); }
    par.getWorldQuaternion(q).invert(); d.copy(this.x).applyQuaternion(q).divideScalar(s);
    if (D.axes) d.set(d.x * D.axes[0], d.y * D.axes[1], d.z * D.axes[2]);
    this.bone.position.copy(this.rest).add(d);
    if (D.rot) this.bone.quaternion.setFromEuler(eul.set(d.z / (D.max ?? 0.03) * D.rot, 0, -d.x / (D.max ?? 0.03) * D.rot));
  }
}
const eul = new THREE.Euler(), I = Q();

// Joint helpers: take a share of another bone's rotation, optionally only its twist about an axis.
export function applyHelpers(list) {
  if (!SWITCH.helpers) return;
  for (const h of list) {
    const s = h.src.quaternion;
    if (h.axis) { const ax = h.axis, p = s.x * ax.x + s.y * ax.y + s.z * ax.z; q.set(ax.x * p, ax.y * p, ax.z * p, s.w).normalize(); h.bone.quaternion.slerpQuaternions(I, q, h.k); }
    else h.bone.quaternion.slerpQuaternions(I, s, h.k);
    if (h.push) { const ang = 2 * Math.acos(clamp(Math.abs(s.w), 0, 1)); h.bone.position.copy(h.rest).addScaledVector(h.push, Math.min(1.5, ang)); }
  }
}

// Skirt: a ring of chains around the hips. Each is pushed out by the legs and hangs under gravity.
// def: { chains: [[bone,...]], tips, legs: [[thigh, shin, foot]], r, follow }
export class Skirt {
  constructor(def, bones, J) {
    this.def = def; this.cols = [];
    this.chains = def.chains.map((names, i) => new Chain({ bones: names, tip: def.tips[i], stiff: def.stiff ?? 0.12, drag: def.drag ?? 0.15, grav: def.grav ?? 0.8, r: def.r ?? 0.03, limit: def.limit ?? 1.7, fall: 0.8 }, bones));
    for (const s of 'LR') {
      const t = 'thigh' + s, k = 'shin' + s, f = 'foot' + s; if (!bones[t]) continue;
      const r = def.legR ?? 0.09;
      this.cols.push(...makeColliders([{ bone: t, a: J[t].toArray(), b: J[k].toArray(), r }, { bone: k, a: J[k].toArray(), b: J[f].toArray(), r: r * 0.8 }], bones, J));
    }
    this.legs = ['L', 'R'].map(s => bones['thigh' + s]); this.az = this.chains.map(ch => { const p = ch.b[0].position; return Math.atan2(p.x, p.z); });
    this.dirs = this.chains.map(ch => ch.off[0].clone().normalize());
  }
  reset() { for (const ch of this.chains) ch.reset(); }
  step(h, s, wind, steps, floor) {
    placeColliders(this.cols, s);
    const follow_ = this.def.follow ?? 0.75;
    this.chains.forEach((ch, i) => {
      // lean the rest direction with whichever thigh swings toward this panel
      const az = this.az[i], ox = Math.sin(az), oz = Math.cos(az); let best = 0; const g = ch.goal[0].identity();
      for (let l = 0; l < 2; l++) {
        const th = this.legs[l]; if (!th) continue;
        a.set(0, -1, 0).applyQuaternion(th.quaternion);
        const toward = a.x * ox + a.z * oz, side = (l ? -1 : 1) * ox;
        const w = clamp(toward * 1.6 + 0.15) * clamp(0.55 + side * 0.9) * follow_;
        if (w > best) { best = w; g.slerpQuaternions(I, th.quaternion, w); }
      }
      ch.floor = floor; ch.step(h, s, this.cols, wind, steps);
    });
  }
}

export class Secondary {
  constructor(meta, bones, J) {
    this.cols = makeColliders(meta.colliders, bones, J);
    this.chains = (meta.springs || []).map(d => new Chain(d, bones)).filter(ch => ch.b.length);
    this.byName = Object.fromEntries(this.chains.map(ch => [ch.def.bones[0], ch]));
    this.jiggles = (meta.jiggle || []).filter(d => bones[d.bone]).map(d => new Jiggle(d, bones[d.bone]));
    this.helpers = (meta.helpers || []).filter(d => bones[d.bone] && bones[d.src]).map(d => ({ ...d, bone: bones[d.bone], src: bones[d.src], rest: bones[d.bone].position.clone(), axis: d.axis && new THREE.Vector3(...d.axis).normalize(), push: d.push && new THREE.Vector3(...d.push) }));
    this.skirt = meta.skirt ? new Skirt(meta.skirt, bones, J) : null;
    this.acc = 0; this.wind = V(); this.t = Math.random() * 10;
  }
  reset() { for (const x of [...this.chains, ...this.jiggles]) x.reset(); this.skirt?.reset(); }
  update(dt, root, ctx, active = true) {
    applyHelpers(this.helpers);
    if (!this.chains.length && !this.jiggles.length && !this.skirt) return;
    if (!active || !SWITCH.springs) { if (this.live !== false) { this.reset(); this.live = false; } for (const ch of this.chains) ch.b.forEach((bn, i) => bn.quaternion.copy(ch.goal[i])); return; }
    this.live = true;
    root.updateMatrixWorld(true);
    const s = root.matrixWorld.getMaxScaleOnAxis() || 1;
    placeColliders(this.cols, s);
    this.acc = Math.min(this.acc + dt, TUNE.springStepSec * TUNE.springMaxSteps); const n = Math.floor(this.acc / TUNE.springStepSec + 1e-6); this.acc -= n * TUNE.springStepSec;
    this.t += dt; const w = ctx?.wind; const gust = 0.6 + 0.4 * Math.sin(this.t * 1.7) * Math.sin(this.t * 0.63);
    if (w) this.wind.set((w[0] ?? w.x ?? 0) * gust, 0, (w[1] ?? w.z ?? 0) * gust); else this.wind.set(0, 0, 0);
    for (const j of this.jiggles) j.step(dt, s);
    for (const ch of this.chains) ch.step(TUNE.springStepSec, s, this.cols, w ? this.wind : null, n);
    if (this.skirt) this.skirt.step(TUNE.springStepSec, s, w ? this.wind : null, n, root.matrixWorld.elements[13] + 0.02);
  }
}
