// Self-animation for creatures on custom rigs: fig.animate(dt, actor, ctx).
import * as THREE from '../../vendor/three.module.min.js';
import { MOVE as T } from '../runtime/tuning.js';
import { rng } from '../runtime/face.js';
import { CHANNELS, blank, clear, once, loop, isAir, walkPose } from './moves.js';
import { DRIVERS } from './drivers.js';

const { sin, cos, abs, max, min, exp, atan2, hypot, PI } = Math;
export const clamp = (x, a = 0, b = 1) => max(a, min(b, x));
const damp = (a, b, k, dt) => a + (b - a) * (1 - exp(-k * dt));
const wrap = a => atan2(sin(a), cos(a));
// head nod that goes with an expression
const BEAR = { sad: 0.6, grief: 0.8, cry: 0.7, pain: 0.4, bored: 0.3, angry: 0.25, rage: 0.3, laugh: -0.5, awe: -0.4, surprise: -0.3, shock: -0.4, smirk: -0.2, disgust: -0.25 };

const _e = new THREE.Euler(), _q = new THREE.Quaternion(), _q2 = new THREE.Quaternion(), _m = new THREE.Matrix4(), _m2 = new THREE.Matrix4();
const _a = new THREE.Vector3(), _b = new THREE.Vector3(), _c = new THREE.Vector3(), _v = new THREE.Vector3();

function basis(d, n, out) { _a.copy(d).normalize(); _b.crossVectors(n, _a).normalize(); _c.crossVectors(_a, _b); return out.makeBasis(_a, _b, _c); }

class Rig {
  constructor(fig, def, o) {
    this.fig = fig; this.def = def; this.H = def.height; this.B = fig.bones; this.R = fig.rest;
    this.rand = rng((o.seed || 1) * 31 + 5); this.seed = o.seed || 1;
    this.K = T[def.id] || T.dronkey; this.drv = DRIVERS[def.id] || DRIVERS.dronkey;
    this.acc = {}; this.world = {};
    for (const [n, , x, y, z] of def.bones) { this.world[n] = new THREE.Vector3(x, y, z); if (this.B[n]) this.acc[n] = [0, 0, 0]; }
    this.chain = p => { const r = []; for (let i = 1; this.B[p + i] || this.B[p + i + '_l']; i++) r.push(p + i); return r; };
    this.neck = this.chain('neck'); this.tail = this.chain('tail');
    this.look = [...this.neck, 'head'];
    this.c = blank(); this.m = blank(); this.l = blank(); this.F = {};
    this.t = this.rand() * 20;
    this.wings = this.B.wing1_l ? [1, -1].map(s => this.makeWing(s)) : [];
    this.reset();
    this.drv.init?.(this);
  }
  reset() {
    Object.assign(this, { fresh: true, px: 0, py: 0, pz: 0, pyaw: 0, speed: 0, vy: 0, turnV: 0, move: 0, fly: 0, air: 0, airT: 0, wasFly: false, phase: 0, flap: this.rand() * 6,
      lookY: 0, lookP: 0, glanceY: 0, glanceP: 0, glanceT: 1 + this.rand() * 3, talk: 0, bear: 0, sq: 0, sqV: 0, puff: 0, got: null, notice: null, gazing: false, off: [0, 0, 0], scale: [1, 1, 1] });
    clear(this.c); clear(this.l);
  }
  // ---- pose building
  rot(n, x = 0, y = 0, z = 0) { const a = this.acc[n]; if (a) { a[0] += x; a[1] += y; a[2] += z; } }
  // mirrored pair: values given for the left side
  pair(n, x = 0, y = 0, z = 0) { this.rot(n + '_l', x, y, z); this.rot(n + '_r', x, -y, -z); }
  side(n, s, x = 0, y = 0, z = 0) { this.rot(n + (s > 0 ? '_l' : '_r'), x, y * s, z * s); }
  head(x = 0, y = 0, z = 0) {
    const L = this.look, n = L.length, w = n > 1 ? 0.6 / (n - 1) : 0;
    for (let i = 0; i < n - 1; i++) this.rot(L[i], x * w, y * w, z * w);
    const h = n > 1 ? 0.4 : 1; this.rot('head', x * h, y * h, z * h);
  }
  move3(x, y, z) { this.off[0] += x * this.H; this.off[1] += y * this.H; this.off[2] += z * this.H; }
  sway(amp, hz, lift = 0, lag = 0.7) {
    const n = this.tail.length;
    for (let i = 0; i < n; i++) this.rot(this.tail[i], lift / max(1, n) * (i < 2 ? 2 : 0.5), sin(this.t * hz * 2 * PI - i * lag) * amp * (0.5 + i / n), 0);
  }

  // ---- wings: each segment is aimed in the chest's frame
  makeWing(s) {
    const sf = s > 0 ? '_l' : '_r', names = ['wing1', 'wing2', 'wing3'].map(n => n + sf), P = names.map(n => this.world[n]);
    const tip = this.def.dims?.wingTip ? new THREE.Vector3(...this.def.dims.wingTip).setX(this.def.dims.wingTip[0] * s) : P[2].clone().add(new THREE.Vector3(s, 0, -0.3).multiplyScalar(P[2].distanceTo(P[1])));
    P.push(tip);
    const up = new THREE.Vector3(0, 1, 0);
    return { s, names, inv: [0, 1, 2].map(i => basis(P[i + 1].clone().sub(P[i]), up, new THREE.Matrix4()).transpose()), rest: [0, 1, 2].map(i => P[i + 1].clone().sub(P[i]).normalize()), q: [0, 1, 2].map(() => new THREE.Quaternion()) };
  }
  // open 0 folded .. 1 spread; beat in rad; fold: [[dir, normal] x3] for the left wing
  wing(open, beat, fold, o = {}) {
    const lag = o.lag ?? 0.7, dih = o.dihedral ?? 0.15, sweep = o.sweep ?? 0;
    for (const W of this.wings) {
      const s = W.s; _q2.identity();
      for (let i = 0; i < 3; i++) {
        const a = dih + beat * (o.wave ? o.wave(i * lag) : 1) * (1 + i * 0.25) + (i === 0 ? 0.1 : i === 1 ? 0.05 : -0.15);
        const r = W.rest[i], hx = abs(r.x), hz = r.z - sweep * (i + 1) * 0.3;
        // spread: rest direction lifted by a
        const hl = hypot(hx, hz) || 1; _v.set(s * hx / hl * cos(a), sin(a), hz / hl * cos(a));
        const n = (this._n ||= new THREE.Vector3()).set(-s * sin(a) * hx / hl, cos(a), -sin(a) * hz / hl);
        const F = fold[i], fd = (this._fd ||= new THREE.Vector3()).set(F[0][0] * s, F[0][1], F[0][2]).normalize(), fn = (this._fn ||= new THREE.Vector3()).set(F[1][0] * s, F[1][1], F[1][2]).normalize();
        const q1 = _q.setFromRotationMatrix(_m.multiplyMatrices(basis(_v, n, _m2), W.inv[i]));
        const q0 = W.q[i].setFromRotationMatrix(_m.multiplyMatrices(basis(fd, fn, _m2), W.inv[i]));
        q0.slerp(q1, clamp(open));
        this.B[W.names[i]].quaternion.copy(_q2).invert().multiply(q0);
        _q2.copy(q0);
      }
    }
  }

  // Aim a limb's segments along directions given for the left side in its parent's frame, blended by w.
  aim(prefix, s, dirs, w, tip) {
    if (w < 0.005) return;
    const key = prefix + s, L = (this.limbs ||= {})[key] ||= (() => {
      const sf = s > 0 ? '_l' : '_r', names = dirs.map((_, i) => prefix + (i + 1) + sf), P = names.map(n => this.world[n]);
      P.push(new THREE.Vector3(tip[0] * s, tip[1], tip[2]));
      return { names, rest: names.map((_, i) => P[i + 1].clone().sub(P[i]).normalize()) };
    })();
    _q2.identity();
    L.names.forEach((n, i) => {
      const d = dirs[i]; _q.setFromUnitVectors(L.rest[i], _v.set(d[0] * s, d[1], d[2]).normalize());
      const loc = (this._lq ||= new THREE.Quaternion()).copy(_q2).invert().multiply(_q); _q2.copy(_q);
      this.B[n].quaternion.slerp(loc, clamp(w));
    });
  }

  // ---- sensing
  sense(dt, a, ctx) {
    const p = this.fig.root.position, sc = this.fig.root.scale.x || 1, H = this.H, yaw = a.yaw || 0;
    let mx = 0, my = 0, mz = 0, dy = 0;
    if (!this.fresh && dt > 0) {
      mx = (p.x - this.px) / sc; my = (p.y - this.py) / sc; mz = (p.z - this.pz) / sc; dy = wrap(yaw - this.pyaw);
      if (hypot(mx, my, mz) > H * T.teleportBodies + 30 * dt / sc) mx = my = mz = dy = 0;
    }
    if (dt > 0 || this.fresh) { this.px = p.x; this.py = p.y; this.pz = p.z; this.pyaw = yaw; }
    const carried = !!a.mount;
    let sp = carried ? 0 : (a.speed || 0) / sc, vy = 0;
    if (dt > 0 && !carried) { sp = max(sp, hypot(mx, mz) / dt); vy = my / dt; }
    if (!sp && !carried) sp = walkPose(a.pose) * H;
    if (this.fresh) { this.speed = sp; this.vy = 0; }
    else if (dt > 0) { this.speed = damp(this.speed, min(sp, H * 30), T.speedRate, dt); this.vy = damp(this.vy, clamp(vy, -H * 30, H * 30), 14, dt); this.turnV = damp(this.turnV, clamp(dy / dt, -6, 6), 6, dt); }
    const rel = this.speed / H; this.rel = rel;
    // flight
    const D = this.drv; let fly = false;
    if (D.flies) {
      if (a.mode === 'fly') this.wasFly = true; else if (a.mode === 'ground') this.wasFly = false;
      fly = a.mode === 'fly' || isAir(a.pose) || a.move?.name === 'takeoff' || (a.mode === 'fixed' && !carried && (this.wasFly || (D.flyWhenMoved && (rel > 0.5 || abs(this.vy) > H * 0.5 || (this.fly > 0.5 && rel > 0.1)))));
    }
    const k = (v, g, r) => (this.fresh ? g : damp(v, g, r, dt));
    this.fly = k(this.fly, fly ? 1 : 0, T.flyRate);
    this.move = k(this.move, clamp((rel - T.moveMinBodies) / 0.6), T.blendRate);
    // airborne without flying: scripted arcs and falls
    const rising = !carried && !fly && ((a.mode === 'fixed' && abs(this.vy) > H * T.airMinBodies) || (a.mode === 'ground' && a.grounded === false));
    if (rising) this.airT = 0.12; else this.airT -= dt;
    const air = this.airT > 0 ? 1 : 0;
    if (!air && this.airOn) this.sqV -= T.landSquash * 30;
    this.airOn = !!air; this.air = k(this.air, air, 16);
    // landing spring
    const w = T.squashHz * 2 * PI, h = min(dt, 0.05); this.sqV += (-w * w * this.sq - 2 * T.squashDamp * w * this.sqV) * h; this.sq = clamp(this.sq + this.sqV * h, -0.3, 0.3);
    // attention
    let tgt = a.gaze ? (a.gazePoint ? a.gazePoint() : a.gaze.eye || a.gaze) : null, auto = false;
    const g = ctx.g || a.g;
    if (!tgt && g?.actors && rel < 1 && !fly) {
      const spk = g.line?.body, R = max(4, H * sc * T.noticeBodies), near = o => o && o !== a && o.visible !== false && !o.gone && o.pos && hypot(o.pos[0] - p.x, o.pos[2] - p.z) < R;
      const o = near(spk) ? spk : D.watches && near(g.player) ? g.player : null;
      if (o?.eye) { tgt = o.eye; auto = true; }
    }
    let ly = 0, lp = 0, seen = false;
    if (tgt && tgt.length >= 3) {
      const e = this.world.eye_l || this.world.head, dx = (tgt[0] - p.x) / sc, dz = (tgt[2] - p.z) / sc, c = cos(yaw), s = sin(yaw);
      const x = dx * c - dz * s, z = dx * s + dz * c - e.z, y = (tgt[1] - p.y) / sc - e.y;
      ly = atan2(x, z); lp = -atan2(y, hypot(x, z));
      if (abs(ly) > T.gazeGiveUpRad) ly = lp = 0; else seen = true;
      const lim = D.gaze ?? 1; ly = clamp(ly, -T.gazeMaxYawRad, T.gazeMaxYawRad) * lim; lp = clamp(lp, -T.gazeMaxPitchRad, T.gazeMaxPitchRad) * lim;
    }
    if (auto && seen) { this.fig.gaze(tgt); this.gazing = true; } else if (this.gazing) { this.fig.gaze(null); this.gazing = false; }
    this.glanceT -= dt;
    if (this.glanceT < 0) { const [g0, g1] = T.glanceEverySec; this.glanceT = g0 + this.rand() * (g1 - g0); const on = this.rand() < 0.6 && this.fig.faceRig.auto; this.glanceY = on ? (this.rand() * 2 - 1) * T.glanceRad : 0; this.glanceP = on ? (this.rand() - 0.5) * 0.2 : 0; }
    if (!seen) { const q = (1 - this.move) * (1 - this.talk) * (D.gaze ?? 1); ly = this.glanceY * q; lp = this.glanceP * q; }
    this.lookY = k(this.lookY, ly, T.gazeRate); this.lookP = k(this.lookP, lp, T.gazeRate);
    this.talk = k(this.talk, a.line || a.mouth > 0.05 ? 1 : 0, T.talkRate);
    this.bear = k(this.bear, (BEAR[a.face] || 0) * (a.faceW ?? 1), 5);
    // a dronkey that has just been rounded up puffs fire
    const got = !!a.data?.got; if (got && this.got === false) this.puff = T.breathSec; this.got = got; this.puff = max(0, this.puff - dt);
  }

  update(dt, a, ctx = {}) {
    dt = clamp(+dt || 0, 0, 0.25); this.t += dt; this.a = a;
    this.sense(dt, a, ctx);
    // channels
    const L = clear(this._l ||= blank()); this.poseKind = loop(L, a.pose, this.t);
    for (const k of CHANNELS) this.l[k] = this.fresh ? L[k] : damp(this.l[k], L[k], T.blendRate, dt);
    const c = this.c, m = clear(this.m); this.kind = a.move ? once(m, a.move, T) : null;
    // scripted arcs already carry the body up
    if (this.air > 0.1 || (a.mode === 'fixed' && abs(this.vy) > 0.01)) m.lift *= 1 - max(this.air, 0.8);
    if (this.fly > 0.5) m.lift *= 0.4;
    for (const k of CHANNELS) c[k] = this.l[k] + m[k];
    // face
    const F = this.F; for (const k in F) delete F[k];
    const base = a.face || 'neutral', bw = a.faceW ?? 1, src = m.face && m.faceW > 0.02 ? m : L.face ? L : null;
    if (src) { const w = base !== 'neutral' && src === L ? src.faceW * 0.5 : src.faceW; F[src.face] = clamp(w); if (base !== 'neutral' && base !== src.face) F[base] = bw * (1 - w * 0.8); }
    else if (base !== 'neutral') F[base] = bw;
    let jaw = c.jaw; if (this.puff > 0) jaw = max(jaw, sin(PI * this.puff / T.breathSec) * 1.2);
    if (jaw > 0.01) F.jawOpen = clamp(jaw, 0, 1.2);
    if (this.talk > 0.05) F.browUpL = F.browUpR = 0.2 * this.talk * (0.5 + 0.5 * sin(this.t * 5));
    this.fig.face(F); this.fig.mouth(a.mouth || 0, a.line?.viseme);

    for (const n in this.acc) { const r = this.acc[n]; r[0] = r[1] = r[2] = 0; }
    this.off[0] = this.off[1] = this.off[2] = 0; this.scale[0] = this.scale[1] = this.scale[2] = 1;
    this.breath = sin(this.t * 2 * PI * (this.K.breathHz || 0.4));
    this.nodK = this.K.nodRad || 0.3;
    // shared head motion
    const tk = this.talk * T.talkNodRad;
    this.head(this.lookP + (c.nod + this.bear) * this.nodK + (this.K.restNodRad || 0) * (1 - this.fly) + tk * (sin(this.t * 7) * 0.6 + (a.mouth || 0)), this.lookY + c.turn + tk * sin(this.t * 2.3), c.tilt + tk * sin(this.t * 3.1));
    this.drv.pose(this, c, dt, a);
    for (const n in this.acc) {
      if (n.startsWith('wing') || n.startsWith('eye') || n === 'jaw') continue;
      const r = this.acc[n]; this.B[n].quaternion.setFromEuler(_e.set(r[0], r[1], r[2], 'YXZ'));
    }
    const hb = this.B.hips; hb.position.copy(this.R.hips); hb.position.x += this.off[0]; hb.position.y += this.off[1]; hb.position.z += this.off[2];
    this.drv.after?.(this, c, dt, a);
    hb.scale.set(this.scale[0], this.scale[1], this.scale[2]);
    if (this.B.sac) this.B.sac.scale.setScalar(this.sac || 1);
    this.fresh = false;
  }
}

export function animate(fig, def, o = {}) {
  if (def.rig !== 'custom') return;
  const rig = fig.rigAnim = new Rig(fig, def, o);
  fig.animate = (dt, a, ctx) => { if (!a) return; fig.actor = a; rig.update(dt, a, ctx || {}); };
  const reset = fig.reset; fig.reset = () => { rig.reset(); reset(); };
}
