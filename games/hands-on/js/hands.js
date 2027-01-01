import * as THREE from '../../skyspine/vendor/three.module.min.js';
import { T, FX } from './tuning.js';
import { CH, POSE_N, newPose } from './rig.js';
import { xf, copyXf, mixXf, clamp, minJerk, smooth, Spring3, wobble, damp } from './motion.js';

const _t = xf(), _d = new THREE.Vector3(), _q = new THREE.Quaternion(), _e = new THREE.Euler(), _ax = new THREE.Vector3();

// Order in which digits close on a grip: little finger leads slightly, thumb lands last.
const CLOSE_ORDER = [4, 1, 0, 0.5, 0];

/**
 * Drives one hand in seat space. `side` is +1 right, -1 left.
 * Output: `out` transform and `pose`.
 */
export class Hand {
  constructor(side, home, homePose) {
    this.side = side;
    this.base = xf(home.pos, home.quat);
    this.out = xf(home.pos, home.quat);
    this.track = () => home;
    this.move = null;
    this.pose = homePose.slice();
    this.from = homePose.slice();
    this.goal = homePose.slice();
    this.live = null;           // optional per-step pose source
    this.blendT = 1; this.blendDur = 0.2; this.stagger = 0;
    this.shown = homePose.slice();
    this.free = 1;              // 1 = idle hand (sway, drag), 0 = locked to an object
    this.freeGoal = 1;
    this.vel = new THREE.Vector3(); this.prev = home.pos.clone();
    this.drag = new Spring3(T.fingerSpringHz * 0.5, 0.5);
    this.offset = new Spring3(T.holdSpringHz, T.holdDamping);
    this.extra = new Float32Array(5); // additive curl per digit (fidgets)
    this.seed = side > 0 ? 1.7 : 4.2;
    this.pole = new THREE.Vector3(0.55, -1, 0.25);
    this.poleGoal = this.pole.clone();
  }

  /** Start moving toward `target` (an xf or a function returning one). */
  go(target, dur, { arc = null, ease = minJerk, rotEase = null, delay = 0, anticipate = 0 } = {}) {
    const fn = typeof target === 'function' ? target : () => target;
    this.move = { from: xf(this.base.pos, this.base.quat), fn, t: -delay, dur: Math.max(1e-3, dur), arc: arc ? arc.clone() : null, ease, rotEase: rotEase || ease, anticipate };
    return this.move;
  }
  follow(target) { this.move = null; this.track = typeof target === 'function' ? target : () => target; }
  get moving() { return !!this.move; }

  shape(p, dur = 0.2, stagger = 0) {
    this.from.set(this.pose); this.goal.set(p); this.live = null;
    this.blendT = 0; this.blendDur = Math.max(1e-3, dur); this.stagger = FX.stagger ? stagger : 0;
  }
  /** Drive fingers directly from a mutable pose (after the current blend). */
  drive(p, dur = 0.12) { this.shape(p, dur); this.live = p; }

  update(dt, time) {
    const m = this.move;
    if (m) {
      m.t += dt;
      if (m.t >= 0) {
        const u = clamp(m.t / m.dur), tgt = m.fn();
        const e = m.ease(u);
        this.base.pos.lerpVectors(m.from.pos, tgt.pos, e);
        this.base.quat.slerpQuaternions(m.from.quat, tgt.quat, m.rotEase(u));
        if (m.arc) this.base.pos.addScaledVector(m.arc, Math.sin(Math.PI * e) * (1 - 0.3 * e));
        if (m.anticipate && FX.anticipate) {
          // a small counter-move before setting off
          const a = Math.sin(Math.PI * clamp(u / 0.35)) * m.anticipate;
          _d.subVectors(tgt.pos, m.from.pos); const l = _d.length();
          if (l > 1e-4) this.base.pos.addScaledVector(_d, -a / l);
        }
        if (u >= 1) { this.track = m.fn; this.move = null; copyXf(this.base, tgt); }
      }
    } else copyXf(this.base, this.track());

    // fingers
    if (this.live) this.goal.set(this.live);
    this.blendT += dt;
    for (let d = 0; d < 5; d++) {
      const k = smooth((this.blendT - CLOSE_ORDER[d] * this.stagger * 0.5) / this.blendDur);
      for (let c = d * CH; c < d * CH + CH; c++) this.pose[c] = this.from[c] + (this.goal[c] - this.from[c]) * k;
    }
    const k = smooth(this.blendT / this.blendDur);
    this.pose[POSE_N - 1] = this.from[POSE_N - 1] + (this.goal[POSE_N - 1] - this.from[POSE_N - 1]) * k;

    // secondary motion
    this.free = damp(this.free, this.freeGoal, 6, dt);
    if (dt > 0) {
      _d.subVectors(this.base.pos, this.prev).divideScalar(dt);
      this.vel.lerp(_d, 1 - Math.exp(-25 * dt));
    }
    this.prev.copy(this.base.pos);
    // velocity in hand space
    _d.copy(this.vel).applyQuaternion(_q.copy(this.base.quat).invert());
    const g = FX.followThrough ? 1 : 0;
    this.drag.to(clamp(-_d.y * 0.5, -1, 1) * g, clamp(_d.x * 0.5, -1, 1) * g, clamp(_d.z * 0.5, -1, 1) * g);
    const dr = this.drag.step(dt), off = this.offset.step(dt);

    copyXf(this.out, this.base);
    this.out.pos.add(off);
    const f = this.free;
    if (f > 0.001) {
      if (FX.idle) {
        const w = time * T.swayHz * 6.283;
        this.out.pos.x += wobble(w, this.seed) * T.swayM * f;
        this.out.pos.y += (Math.sin(time * T.breathHz * 6.283 + this.seed) * 0.5 + 0.5) * T.breathM * f;
        this.out.pos.z += wobble(w * 0.8, this.seed + 3) * T.swayM * f;
      }
      _e.set(-dr.x * T.wristDragRad * 0.25 * f, -dr.y * T.wristDragRad * 0.2 * f, 0);
      this.out.quat.multiply(_q.setFromEuler(_e));
    }
    this.shown.set(this.pose);
    for (let d = 0; d < 5; d++) {
      let add = this.extra[d];
      if (f > 0.001) {
        add -= dr.x * T.fingerDragRad * f * (d ? 1 + d * 0.15 : 0.4);
        if (FX.idle) add += wobble(time * 0.9, this.seed + d * 1.3) * 0.035 * f;
      }
      if (add) { const o = d * CH; this.shown[o + 2] += add; this.shown[o + 3] += add * 0.8; this.shown[o + 4] += add * 0.5; }
    }
    this.pole.lerp(this.poleGoal, 1 - Math.exp(-6 * dt));
    this.lift = damp(this.lift || 0, this.liftGoal || 0, 6, dt);
  }
}

// ---- coroutine helpers. Each `yield` advances one fixed step.
export const clock = { dt: 1 / T.stepHz };
export function* wait(sec) { for (let t = 0; t < sec; t += clock.dt) yield; }
export function* tween(sec, fn) {
  for (let t = 0; t < sec; t += clock.dt) { fn(t / sec, t); yield; }
  fn(1, sec);
}
export function* until(cond) { while (!cond()) yield; }
export function* all(...gens) {
  let live = gens.filter(Boolean);
  while (live.length) { live = live.filter(g => !g.next().done); if (live.length) yield; }
}
export function* after(sec, gen) { yield* wait(sec); yield* gen; }
export function* arrive(hand) { while (hand.moving) yield; }
