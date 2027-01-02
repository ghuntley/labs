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

// Skirt: a ring of chains around the hips, simulated together in the hips' frame.
// Legs push the cloth out, neighbouring panels drag each other along, and gravity pulls it down.
// def: { chains: [[bone,...]], tips, r, follow, legR, stiff, spread }
export class Skirt {
  constructor(def, bones, J) {
    this.def = def;
    this.chains = def.chains.map((names, i) => new Chain({ bones: names, tip: def.tips[i], stiff: def.stiff ?? 0.12, drag: def.drag ?? 0.15, grav: def.grav ?? 0.8, r: def.r ?? 0.03, limit: def.limit ?? 1.7 }, bones));
    this.hips = this.chains[0].b[0].parent;
    this.n = this.chains.length; this.segs = this.chains[0].b.length;
    this.legs = ['L', 'R'].filter(s => bones['thigh' + s]).map(s => ({ t: bones['thigh' + s], k: bones['shin' + s], f: bones['foot' + s], A: V(), B: V(), C: V(), r0: bones['shin' + s].position.clone().normalize() }));
    this.legR = def.legR ?? 0.09;
    this.rest = this.chains.map(ch => { const pts = [ch.b[0].position.clone()]; for (const o of ch.off) pts.push(pts.at(-1).clone().add(o)); return pts; });
    this.len = this.chains.map(ch => ch.off.map(o => o.length()));
    this.goal = this.rest.map(r => r.map(p => p.clone()));
    this.cur = this.rest.map(r => r.map(p => p.clone()));
    this.vel = this.rest.map(r => r.map(() => V()));
    this.out = this.rest.map(r => new THREE.Vector3(r[1].x, 0, r[1].z).normalize());
    this.gap = this.rest.map((r, i) => r.map((p, j) => p.distanceTo(this.rest[(i + 1) % this.n][j])));
    // never push harder than the bind pose allows
    const R = this.legR + (def.r ?? 0.02);
    this.lim = this.rest.map(r => r.map(p => this.legs.map(L => { const A = L.t.position, B = A.clone().add(L.k.position), C = B.clone().add(L.f.position);
      return [Math.min(R, segDist(p, A, B) * 0.98 + 0.0), Math.min(R * 0.85, segDist(p, B, C) * 0.98)]; })));
    this.inv = new THREE.Matrix4(); this.down = V(); this.lastPos = V(); this.hv = V(); this.init = false;
  }
  reset() { this.init = false; for (const ch of this.chains) for (const bn of ch.b) bn.quaternion.identity(); }
  step(h, s, wind, steps, floor) {
    const { n, segs, goal, cur, vel, rest } = this, D = this.def;
    this.hips.updateWorldMatrix(true, true);
    this.inv.copy(this.hips.matrixWorld).invert();
    this.hips.getWorldQuaternion(pq).invert();
    const down = this.down.set(0, -1, 0).applyQuaternion(pq);
    for (const L of this.legs) { L.A.setFromMatrixPosition(L.t.matrixWorld).applyMatrix4(this.inv); L.B.setFromMatrixPosition(L.k.matrixWorld).applyMatrix4(this.inv); L.C.setFromMatrixPosition(L.f.matrixWorld).applyMatrix4(this.inv); L.sw = clamp(b.subVectors(L.B, L.A).normalize().angleTo(L.r0) * 2.5); }
    const follow_ = D.follow ?? 0.8, hang = D.hang ?? 0.6;
    // 1. target shape: hang under gravity, swing with the legs
    for (let i = 0; i < n; i++) {
      const o = this.out[i], G = goal[i], R0 = rest[i];
      q.identity(); let best = 0;
      for (let l = 0; l < this.legs.length; l++) {
        const L = this.legs[l]; a.subVectors(L.B, L.A).normalize();
        const toward = (a.x - L.r0.x) * o.x + (a.z - L.r0.z) * o.z, side = (l ? -1 : 1) * o.x;
        const w = clamp(toward * 1.6 - 0.05) * clamp(0.65 + side * 0.8) * follow_;
        if (w > best) { best = w; q2.setFromUnitVectors(L.r0, a); q.slerpQuaternions(I, q2, w); }
      }
      G[0].copy(R0[0]);
      for (let j = 1; j <= segs; j++) {
        b.subVectors(R0[j], R0[j - 1]).normalize();
        c.copy(b).applyQuaternion(q);
        // keep the flare while hanging
        const fl = b.x * o.x + b.z * o.z; d.copy(down).addScaledVector(o, fl * 0.8).normalize();
        c.lerp(d, hang * (1 - best * 0.8) * (j / segs)).normalize();
        G[j].copy(G[j - 1]).addScaledVector(c, this.len[i][j - 1]);
      }
    }
    // 2. spring toward the target, with inertia from the hips' motion
    a.setFromMatrixPosition(this.hips.matrixWorld);
    if (!this.init || a.distanceTo(this.lastPos) > 2 * s) { for (let i = 0; i < n; i++) for (let j = 0; j <= segs; j++) { cur[i][j].copy(goal[i][j]); vel[i][j].set(0, 0, 0); } this.lastPos.copy(a); this.hv.set(0, 0, 0); this.init = true; }
    const dt = h * steps;
    if (dt > 0) {
      b.subVectors(a, this.lastPos).divideScalar(dt * s); c.subVectors(b, this.hv).clampLength(0, 4); this.hv.copy(b); this.lastPos.copy(a);
      c.applyQuaternion(pq);
      const k = 60 + (D.stiff ?? 0.12) * 600, damp = Math.exp(-(D.damp ?? 9) * h);
      for (let it = 0; it < steps; it++) for (let i = 0; i < n; i++) for (let j = 1; j <= segs; j++) {
        const p = cur[i][j], v = vel[i][j], f = j / segs;
        if (it === 0) v.addScaledVector(c, -0.25 * f);
        if (wind) v.addScaledVector(d.copy(wind).applyQuaternion(pq), h * 2 * f);
        v.addScaledVector(d.subVectors(goal[i][j], p), k * h).multiplyScalar(damp); p.addScaledVector(v, h);
      }
    }
    // 3. constraints: lengths, legs, neighbours, floor
    const R = this.legR + (D.r ?? 0.02);
    for (let it = 0; it < 5; it++) {
      for (let i = 0; i < n; i++) for (let j = 1; j <= segs; j++) {
        const p = cur[i][j], o = this.out[i];
        for (let l = 0; l < this.legs.length; l++) { const L = this.legs[l], m = this.lim[i][j][l], g = L.sw; this.push(p, L.A, L.B, m[0] + (R - m[0]) * g, o); this.push(p, L.B, L.C, m[1] + (R * 0.85 - m[1]) * g, o); }
        d.subVectors(p, cur[i][j - 1]).setLength(this.len[i][j - 1]); p.copy(cur[i][j - 1]).add(d);
      }
      for (let i = 0; i < n; i++) for (let j = 1; j <= segs; j++) {
        const p = cur[i][j], r = cur[(i + 1) % n][j], g = this.gap[i][j] * (D.spread ?? 1.5); d.subVectors(r, p); const l = d.length();
        if (l > g) { d.multiplyScalar((l - g) / l * 0.5); p.add(d); r.sub(d); }
      }
    }
    if (floor !== undefined) for (let i = 0; i < n; i++) for (let j = 1; j <= segs; j++) {
      const p = cur[i][j]; a.copy(p).applyMatrix4(this.hips.matrixWorld);
      if (a.y < floor - 0.03 * s) { a.y = floor; p.copy(a).applyMatrix4(this.inv); d.subVectors(p, cur[i][j - 1]).addScaledVector(this.out[i], 0.02); p.copy(cur[i][j - 1]).addScaledVector(d.normalize(), this.len[i][j - 1]); }
    }
    // 4. write rotations
    for (let i = 0; i < n; i++) {
      const ch = this.chains[i]; q.identity();
      for (let j = 0; j < segs; j++) {
        b.copy(ch.off[j]).normalize().applyQuaternion(q); d.subVectors(cur[i][j + 1], cur[i][j]).normalize();
        q2.setFromUnitVectors(b, d); ch.b[j].quaternion.copy(q).invert().multiply(q2).multiply(q); q.premultiply(q2);
      }
    }
  }
  push(p, A, B, R, o) {
    e.subVectors(B, A); const l = e.lengthSq(), t = l > 1e-10 ? clamp(c.subVectors(p, A).dot(e) / l) : 0;
    c.copy(A).addScaledVector(e, t); d.subVectors(p, c); const dist = d.length();
    if (dist < R) { if (d.dot(o) < 0 || dist < 1e-5) d.copy(o).addScaledVector(d, 0.5 / (dist || 1)); d.normalize(); p.copy(c).addScaledVector(d, R); }
  }
}
function segDist(p, A, B) { const ab = B.clone().sub(A), t = clamp(p.clone().sub(A).dot(ab) / ab.lengthSq()); return p.distanceTo(A.clone().addScaledVector(ab, t)); }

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
    if (!active || !SWITCH.springs) { if (this.live !== false) { this.reset(); this.live = false; } for (const ch of this.chains) ch.b.forEach((bn, i) => bn.quaternion.copy(ch.goal[i])); if (this.skirt && SWITCH.springs && (this.slow = (this.slow || 0) + 1) % 3 === 1) { this.skirt.init = false; this.skirt.step(TUNE.springStepSec, 1, null, 0); } return; }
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
