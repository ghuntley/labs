// Procedural animators for the odder bodies: blobs, worms, tentacles, flyers, rollers and many-legged things.
import * as THREE from './three.js';
import { Limb, ease } from './anim.js';
import { clamp, lerp, damp, smooth, TAU } from '../core/util.js';

const _q = new THREE.Quaternion(), _q2 = new THREE.Quaternion(), _v = new THREE.Vector3(), _w = new THREE.Vector3(), _e = new THREE.Vector3(), _ax = new THREE.Vector3(), UP = new THREE.Vector3(0, 1, 0), _eu = new THREE.Euler(), _o = new THREE.Vector3();

class Base {
  constructor(rig, o = {}) {
    this.rig = rig; this.b = rig.b; this.R = rig.rest; this.o = o;
    this.t = Math.random() * 10; this.phase = Math.random(); this.move = 0; this.act = null; this.flinch = 0; this.dead = 0; this.talk = 0; this.look = 0;
    this.rear = 0; this.strike = 0; this.roar = 0;
  }
  play(name, { dur, lead = 0 } = {}) {
    const D = { windup: [1, 1, true], slam: [0.6, 0.15], throw: [0.5, 0.2], roar: [1.2, 0.3] }[name] || [0.5, 0.4];
    this.act = { name, t: lead * D[1], dur: dur || D[0], hit: D[1], hold: !!D[2] };
    return { dur: this.act.dur, hit: D[1] };
  }
  stop() { this.act = null; }
  get busy() { return !!this.act; }
  hit(s = 1) { this.flinch = Math.min(1.3, this.flinch + s); }
  tick(dt, st, stride = 1) {
    dt = Math.min(dt, 0.1); this.t += dt;
    const sp = st.speed || 0;
    this.move = damp(this.move, sp > 0.3 ? 1 : 0, 8, dt);
    this.phase = (this.phase + dt * sp / stride) % 1;
    this.flinch = damp(this.flinch, 0, 8, dt);
    this.dead = st.dead ? Math.min(1, this.dead + dt / 0.8) : Math.max(0, this.dead - dt * 2);
    this.talk = damp(this.talk, st.talk ? 1 : 0, 8, dt);
    this.look = damp(this.look, clamp(st.look || 0, -1, 1), 5, dt);
    let rear = 0, strike = 0, roar = 0;
    const a = this.act;
    if (a) {
      a.t += dt / a.dur; if (a.t >= 1) { if (a.hold) a.t = 1; else this.act = null; }
      const t = Math.min(1, a.t);
      if (a.hold) rear = ease.out(Math.min(1, t * 1.5));
      else if (a.name === 'roar') roar = Math.sin(t * Math.PI) ** 0.6;
      else {
        const h = a.hit;
        rear = t < h ? (h < 0.3 ? 1 - smooth(t / h) : Math.sin(t / h * Math.PI)) : 0;
        strike = t < h ? smooth((t - h * 0.5) / (h * 0.5)) : 1 - smooth((t - h) / (1 - h));
      }
    }
    this.rear = damp(this.rear, rear, 30, dt); this.strike = strike; this.roar = roar;
    this.dk = smooth(this.dead);
    return dt;
  }
  jaw() { return this.talk * (0.1 + 0.3 * Math.abs(Math.sin(this.t * 12) * Math.sin(this.t * 5))); }
}

/** Slimes, stickers and pupae: squash and stretch. */
export class BlobAnim extends Base {
  update(dt, st) {
    const hop = this.o.hop ?? 1;
    this.tick(dt, st, this.o.stride || 1.6);
    const b = this.b.body, m = this.move, ph = this.phase * TAU;
    const br = Math.sin(this.t * (this.o.rate || 3)) * (this.o.breath ?? 0.05);
    const air = Math.max(0, Math.sin(ph)) * m * hop, land = Math.max(0, -Math.sin(ph)) * m * hop;
    let sy = 1 + br + air * 0.2 - land * 0.25 - this.rear * 0.3 + this.strike * 0.3 - this.flinch * 0.2;
    let sxz = 1 / Math.sqrt(Math.max(0.3, sy));
    const sw = 1 + (st.swell || 0);
    sy = lerp(sy, 0.25, this.dk); sxz = lerp(sxz, 1.35, this.dk);
    b.scale.set(sxz * sw, sy * sw, sxz * sw * (1 + this.strike * 0.25));
    b.position.set(0, this.R.body.y + air * 0.35, this.strike * 0.5 - this.rear * 0.15 - this.flinch * 0.1);
    b.rotation.set(this.strike * 0.3 - this.rear * 0.2 + (this.o.wobble ? Math.sin(this.t * 1.7) * 0.03 : 0), 0, Math.sin(this.t * 2.1) * 0.04 + (st.swell ? Math.sin(this.t * 50) * 0.1 : 0));
  }
}

/** The Ball of Swine. */
export class BallAnim extends Base {
  constructor(rig, o) { super(rig, o); this.spin = 0; }
  update(dt, st) {
    dt = this.tick(dt, st, 6);
    const b = this.b.body, sp = st.speed || 0;
    this.spin += dt * (sp / 1.0 + this.rear * 14 + 0.3);
    b.rotation.set(this.spin, 0, Math.sin(this.t * 2) * 0.1);
    const wob = Math.sin(this.t * 9) * 0.03 + this.flinch * 0.06 + this.roar * 0.1;
    const bounce = Math.abs(Math.sin(this.spin * 1.5)) * 0.06 * this.move;
    b.position.set(this.rear * Math.sin(this.t * 60) * 0.03, this.R.body.y + bounce - this.dk * 0.5, 0);
    b.scale.set((1 + wob) * (1 + this.dk * 0.3), (1 - wob) * (1 - this.dk * 0.6), 1 + wob);
  }
}

/** Grubs: a travelling wave down the segments. */
export class WormAnim extends Base {
  constructor(rig, o) { super(rig, o); this.seg = [0, 1, 2, 3, 4, 5].map(i => this.b['s' + i]); }
  update(dt, st) {
    this.tick(dt, st, 1.2);
    const amp = 0.06 + this.move * 0.16, ph = this.phase * TAU + this.t * 2;
    this.seg.forEach((s, i) => {
      const r = s.userData.rest, w = Math.sin(ph - i * 1.1);
      s.position.set(r.x, r.y + (i ? Math.abs(w) * 0.03 * this.move : 0), r.z * (i ? 1 + w * 0.18 * this.move : 1));
      s.rotation.set(i === 0 ? -this.rear * 0.6 + this.strike * 0.2 - this.flinch * 0.3 : i < 3 ? this.rear * 0.3 : w * 0.05, Math.sin(ph * 0.7 - i) * amp * (1 - this.dk), 0);
    });
    this.seg[0].position.z += this.strike * 0.5;
    this.seg[0].position.y += this.rear * 0.25;
    this.b.root.scale.set(1 + this.dk * 0.3, 1 - this.dk * 0.6, 1);
  }
}

/** A single upright tentacle. */
export class TentacleAnim extends Base {
  constructor(rig, o) { super(rig, o); this.seg = [0, 1, 2, 3, 4, 5].map(i => this.b['s' + i]); this.rise = 0; }
  update(dt, st) {
    dt = this.tick(dt, st);
    this.rise = Math.min(1, this.rise + dt * 1.5);
    this.b.root.position.y = -3 * (1 - ease.out(this.rise)) - this.dk * 1.5;
    this.seg.forEach((s, i) => {
      const k = i / 5;
      const sway = Math.sin(this.t * 1.8 - i * 0.7) * (0.08 + k * 0.14), sway2 = Math.cos(this.t * 1.3 - i * 0.6) * (0.06 + k * 0.12);
      const bend = -this.rear * (i < 2 ? 0.15 : 0.3) + this.strike * (i < 3 ? 0.42 : 0.05) - this.flinch * 0.08 + this.dk * 0.3;
      s.rotation.set(sway * (1 - this.strike) + bend, 0, sway2 * (1 - this.strike * 0.8));
    });
  }
}

/** Bodies ringed with tentacles: the Mind Horror and the Krakaren. */
export class OctoAnim extends Base {
  constructor(rig, o) {
    super(rig, o); this.arms = [];
    for (let i = 0; this.b[`t${i}_0`]; i++) {
      const seg = []; for (let j = 0; this.b[`t${i}_${j}`]; j++) seg.push(this.b[`t${i}_${j}`]);
      const d = this.R[`t${i}_0`].clone().sub(this.R.body); d.y = 0; d.normalize();
      this.arms.push({ seg, ax: new THREE.Vector3().crossVectors(d, UP).normalize(), i });
    }
  }
  update(dt, st) {
    this.tick(dt, st, 3);
    const b = this.b.body, hang = !!this.o.hang, t = this.t;
    const pulse = Math.sin(t * 2.4) * 0.04 + this.rear * 0.12 + this.roar * 0.1 - this.flinch * 0.06;
    b.scale.set(1 + pulse, (1 + pulse * 0.6) * (1 - this.dk * (hang ? 0.1 : 0.45)), 1 + pulse);
    b.position.set(0, this.R.body.y + Math.sin(t * 1.8) * (hang ? 0.08 : 0.05) + this.rear * 0.2 - (hang ? this.dk * 0.9 : this.dk * 0.3), this.strike * 0.2);
    b.rotation.set((hang ? this.move * 0.25 : 0) + this.strike * 0.15 - this.rear * 0.12 + (hang ? this.dk * 1.2 : 0), Math.sin(t * 0.7) * 0.15, 0);
    for (const a of this.arms) a.seg.forEach((s, j) => {
      const w = Math.sin(t * (hang ? 3 : 2.2) - j * 0.9 + a.i * 1.7) * (hang ? 0.22 : 0.16);
      const lift = hang ? this.rear * 0.5 + this.strike * -0.1 + this.move * 0.1 : (this.rear * 0.35 + this.roar * 0.3 - this.strike * 0.3) * (j < 2 ? 1 : 0.3) - this.dk * 0.2;
      s.quaternion.setFromAxisAngle(a.ax, w + lift);
      _q.setFromAxisAngle(UP, Math.cos(t * 1.6 - j + a.i) * 0.15); s.quaternion.multiply(_q);
    });
  }
}

/** Vespa. */
export class FlyAnim extends Base {
  update(dt, st) {
    this.tick(dt, st, 3);
    const b = this.b, t = this.t, flap = Math.sin(t * 55) * 0.6 * (1 - this.dk);
    b.body.position.set(0, this.R.body.y + Math.sin(t * 3) * 0.1 - this.dk * 0.8, this.strike * 0.5);
    b.body.rotation.set(this.move * 0.3 - this.rear * 0.4 + this.strike * 0.3 - this.flinch * 0.3, 0, Math.sin(t * 1.7) * 0.08 + this.dk * 1.4);
    b.wingL.rotation.set(0, 0, flap + 0.2 - this.dk * 0.6); b.wingR.rotation.set(0, 0, -flap - 0.2 + this.dk * 0.6);
    b.abd.rotation.x = -0.1 - Math.sin(t * 3) * 0.08 - this.rear * 0.5 - this.strike * 0.7;
    b.head.rotation.x = Math.sin(t * 2) * 0.1;
    b.armL.rotation.x = -this.rear * 0.8 - this.strike * 0.5 + Math.sin(t * 4) * 0.1; b.armR.rotation.x = -this.rear * 0.8 - this.strike * 0.5 + Math.cos(t * 4) * 0.1;
  }
}

/** Mongo: a two-legged raptor chick. */
export class RaptorAnim extends Base {
  constructor(rig, o) {
    super(rig, o);
    this.legs = ['L', 'R'].map((s, i) => ({ l: new Limb(rig, 'bl1' + s, 'bl2' + s, 'bl3' + s).hinge(_v.set(0, 0, 1)), rest: this.R['bl3' + s], off: i * 0.5 }));
    this.H = this.R.hips.y;
  }
  update(dt, st) {
    const H = this.H, stride = H * 1.8;
    this.tick(dt, st, stride);
    const b = this.b, m = this.move, ph = this.phase * TAU, t = this.t;
    const peck = Math.max(0, Math.sin(t * 1.3)) ** 8;
    _v.set(0, H - 0.04 + Math.abs(Math.sin(ph)) * 0.08 * m - this.rear * 0.1, this.strike * 0.4);
    b.hips.position.copy(_v);
    _q.setFromEuler(_eu.set(0.15 * m + this.strike * 0.3 - this.rear * 0.3 + peck * 0.3, 0, Math.sin(ph) * 0.08 * m)); b.hips.quaternion.copy(_q);
    b.chest.rotation.x = Math.sin(t * 3) * 0.03;
    b.neck.rotation.set(Math.sin(ph * 2) * 0.12 * m + this.strike * 0.4 - this.rear * 0.4 - this.roar * 0.5 - this.flinch * 0.3, this.look * 0.5, 0);
    b.head.rotation.set(-0.1 * m - this.strike * 0.3, this.look * 0.5 + Math.sin(t * 0.9) * 0.3 * (1 - m), Math.sin(t * 0.7) * 0.2 * (1 - m));
    b.jaw.rotation.x = this.jaw() + this.roar * 0.6 + this.rear * 0.5 + this.strike * 0.2;
    for (let i = 1; i <= 3; i++) b['tail' + i].rotation.set(Math.sin(ph + i) * 0.06 * m, Math.sin(t * 3 - i) * 0.2, 0);
    b.armL.rotation.set(-this.strike - this.roar, 0, this.roar * 0.6 + Math.sin(t * 20) * this.roar * 0.4); b.armR.rotation.set(-this.strike - this.roar, 0, -this.roar * 0.6);
    b.root.rotation.z = this.dk * 1.5; b.root.position.set(this.dk * H * 0.7, this.dk * 0.15, 0);
    for (const L of this.legs) {
      const u = (this.phase + L.off) % 1, reach = Math.min(stride * 0.25, L.l.len * 0.6);
      let along, up = 0;
      if (u < 0.5) along = lerp(reach, -reach, u * 2); else { const w = u * 2 - 1; along = lerp(-reach, reach, smooth(w)); up = Math.sin(w * Math.PI) * 0.3 * H; }
      _w.set(L.rest.x, L.rest.y + up * m, L.rest.z + along * m);
      const sh = _e.copy(L.l.a.position).applyQuaternion(_q).add(_v);
      L.l.solve(sh, _q, _w, _ax.set(0, 0, 1), _q2, _o);
      L.l.c.quaternion.copy(_q2).invert();
    }
  }
}

/** Odette and the Rage Elemental: a body on splayed legs with arms. */
export class CrawlerAnim extends Base {
  constructor(rig, o) {
    super(rig, o); this.legs = [];
    for (const s of 'LR') for (let i = 0; this.b[`l${i}a${s}`]; i++) {
      const d = this.R[`l${i}b${s}`].clone().sub(this.R[`l${i}a${s}`]); d.y = 0; d.normalize();
      this.legs.push({ a: this.b[`l${i}a${s}`], b: this.b[`l${i}b${s}`], ax: new THREE.Vector3().crossVectors(d, UP).normalize(), off: ((i + (s === 'L' ? 0 : 1)) % 2) * 0.5, sx: s === 'L' ? 1 : -1, i });
    }
  }
  update(dt, st) {
    const H = this.R.body.y, big = !this.b.chest;
    this.tick(dt, st, H * 1.8);
    const b = this.b, m = this.move, ph = this.phase * TAU, t = this.t;
    b.body.position.set(0, H + Math.sin(t * 2) * 0.02 * H + Math.abs(Math.sin(ph)) * 0.06 * H * m - this.dk * H * 0.6 + this.roar * 0.1 * H, this.strike * 0.3 * H);
    b.body.rotation.set(this.strike * 0.15 - this.rear * 0.15 - this.roar * 0.15, 0, Math.sin(ph) * 0.05 * m);
    for (const L of this.legs) {
      const u = (this.phase + L.off) * TAU, idle = Math.max(0, Math.sin(t * 1.1 + L.i * 2 + L.sx) - 0.9) * 2;
      L.a.quaternion.setFromAxisAngle(L.ax, Math.max(0, Math.sin(u)) * 0.35 * m + idle * 0.3 + this.dk * 0.3);
      _q.setFromAxisAngle(UP, -Math.cos(u) * 0.3 * m * L.sx); L.a.quaternion.premultiply(_q);
      L.b.quaternion.setFromAxisAngle(L.ax, -Math.max(0, Math.sin(u)) * 0.2 * m);
    }
    const g = this.talk;
    if (b.chest) b.chest.rotation.set(Math.sin(t * 1.5) * 0.02 + g * 0.04, this.look * 0.3 + Math.sin(t * 0.8) * 0.1 * g, 0);
    b.head.rotation.set(Math.sin(t * 3) * 0.05 * g - this.roar * 0.3 + this.strike * 0.2, this.look * 0.6, big ? Math.sin(t * 7) * 0.05 : Math.sin(t * 1.3) * 0.05);
    b.jaw.rotation.x = this.jaw() + this.roar * 0.6 + this.rear * 0.4 + (big ? 0.1 + Math.sin(t * 5) * 0.08 : 0);
    for (const [s, sx] of [['L', 1], ['R', -1]]) {
      if (big) {
        const sw = Math.sin(ph + (sx > 0 ? 0 : Math.PI)) * 0.35 * m;
        b['arm' + s].rotation.set(sw - this.rear * 0.7 + this.strike * 0.5 - this.roar * 0.6 + Math.sin(t * 3 + sx) * 0.08, 0, sx * this.roar * 0.4);
        b['fore' + s].rotation.x = -this.rear * 0.4 + this.strike * 0.3;
      } else {
        const w = Math.sin(t * 2.4 + sx * 1.5);
        b['arm' + s].rotation.set(-g * (0.3 + w * 0.2) - this.roar * 0.8, 0, sx * (g * 0.25 + this.roar * 0.8));
        b['fore' + s].rotation.set(-g * (0.4 + w * 0.3) - this.roar * 0.5, sx * g * 0.3, 0);
      }
    }
  }
}
