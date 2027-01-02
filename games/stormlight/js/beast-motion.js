// How the sculpted creatures move: feet planted in the world, weight carried on springs,
// a gathered wind-up, a fast blow and a slow recovery.
import * as THREE from './three.js';

const V = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z), Q = () => new THREE.Quaternion();
const clamp = (x, a, b) => Math.min(b, Math.max(a, x)), lerp = (a, b, t) => a + (b - a) * t;
const damp = (a, b, k, dt) => a + (b - a) * (1 - Math.exp(-k * dt));
const sm = (a, b, x) => { const t = clamp((x - a) / (b - a), 0, 1); return t * t * (3 - 2 * t); };
const TAU = Math.PI * 2, E = new THREE.Euler(), tq = Q(), tq2 = Q(), ta = V(), tb = V(), tc = V(), td = V();
const other = n => n.replace(/\.L$/, '.R');
/** Smooth wandering in -1..1. */
const wander = (t, s = 0) => Math.sin(t + s * 1.7) * 0.6 + Math.sin(t * 2.31 + s * 4.1) * 0.3 + Math.sin(t * 0.53 + s) * 0.3;

class Spring {
  constructor(hz, z = 0.6, x = 0) { this.w = hz * TAU; this.z = z; this.x = x; this.v = 0; }
  step(to, dt) {
    const n = Math.ceil(dt / 0.012), h = dt / n;
    for (let i = 0; i < n; i++) { this.v += ((to - this.x) * this.w * this.w - 2 * this.z * this.w * this.v) * h; this.x += this.v * h; }
    return this.x;
  }
  set(x) { this.x = x; this.v = 0; }
}

// Lengths are in model units. duty is the share of a cycle a foot spends down; windS, hitS and restS time a blow.
export const GAITS = {
  chasmfiend: { kind: 'crab', strideM: 3.4, liftM: 0.9, duty: 0.62, maxHz: 1.6, bobM: 0.12, swayM: 0.12, rollRad: 0.025, soleM: 0.9, massHz: 1.6, windS: 0.7, hitS: 0.16, restS: 0.9, dieS: 1.8, print: [0, 0.5, 4.2, 6.5] },
  chull: { kind: 'crab', strideM: 1.1, reachM: 0.6, rearRatio: 0.4, liftM: 0.28, duty: 0.7, maxHz: 2.2, bobM: 0.05, swayM: 0.06, rollRad: 0.04, soleM: 0.4, massHz: 2.2, windS: 0.7, hitS: 0.18, restS: 0.8, dieS: 1.2, print: [0, 0.2, 2.4, 2.8] },
  thunderclast: { kind: 'biped', strideM: 7.5, liftM: 1.5, duty: 0.62, maxHz: 0.95, turnRadS: 1.6, bobM: 0.45, swayM: 0.7, rollRad: 0.06, soleM: 2.4, massHz: 1.1, windS: 1.0, hitS: 0.22, restS: 1.3, dieS: 2.6, print: [0, 0.5, 6, 5] },
  axehound: { kind: 'hound', strideM: 1.3, liftM: 0.18, duty: 0.4, maxHz: 4.2, bobM: 0.05, swayM: 0.02, rollRad: 0.04, soleM: 0.16, massHz: 4, windS: 0.35, hitS: 0.1, restS: 0.45, dieS: 0.8, print: [0, 0, 0.5, 1.1] },
  whitespine: { kind: 'hound', strideM: 2.1, liftM: 0.32, duty: 0.45, maxHz: 3.2, bobM: 0.1, swayM: 0.06, rollRad: 0.05, soleM: 0.36, massHz: 3, windS: 0.45, hitS: 0.12, restS: 0.6, dieS: 1.1, print: [0, 0, 1.1, 2.0] },
  larkin: { kind: 'fly', massHz: 5, windS: 0.35, hitS: 0.1, restS: 0.4, dieS: 0.7 },
  unmade: { kind: 'ooze', massHz: 1.2, windS: 0.9, hitS: 0.25, restS: 1.2, dieS: 2.2 },
};

export class Rig {
  constructor(P, bones, scale) {
    this.P = P; this.G = GAITS[P.name]; this.scale = scale; this.out = bones; this.ix = {};
    this.b = P.bones.map(([n, p, x, y, z], i) => { this.ix[n] = i; return { n, p, r: V(x, y, z), q: Q(), o: V(), P: V(x, y, z), Q: Q(), s: 1, S: 1 }; });
    this.legs = []; this.arms = [];
    for (const side of [1, -1]) {
      const f = n => this.ix[side > 0 ? n : other(n)], m = a => V(a[0] * side, a[1], a[2]);
      (P.legs || []).forEach((l, i) => {
        const b = l.b.map(f), home = m(l.toe), hip = this.b[b[0]].r, knee = this.b[b[1]].r, ank = b[2] !== undefined ? this.b[b[2]].r : home;
        const pole = knee.clone().sub(hip.clone().lerp(ank, 0.5)).normalize();
        this.legs.push({ b, i, side, home, pole, l1: hip.distanceTo(knee), l2: knee.distanceTo(ank), len: hip.distanceTo(knee) + knee.distanceTo(ank), off: ank.clone().sub(home),
          ph: (l.ph + (side > 0 ? 0 : l.alt ?? 0.5)) % 1, foot: home.clone(), from: V(), to: V(), sw: -1, lift: 0, plant: 0 });
      });
      (P.arms || []).forEach((a, i) => {
        const b = a.b.map(f), s = this.b[b[0]].r, e = this.b[b[1]].r, w = this.b[b[2]].r;
        const cu = a.curl || [1, 0, 0];
        this.arms.push({ b, i, side, tip: m(a.tip), curl: side > 0 ? V(...cu) : V(cu[0], -cu[1], -cu[2]), l1: s.distanceTo(e), l2: e.distanceTo(w), pole: e.clone().sub(s.clone().lerp(w, 0.5)).normalize() });
      });
    }
    this.tail = (P.tail || []).map(n => this.ix[n]);
    this.chains = (P.chains || []).map(c => ({ ...c, b: c.b.map(n => this.ix[n]) }));
    this.sole = this.G.soleM || 0; this.footprint = [...(this.G.print || [0, 0, 1, 1])];
    this.reset();
  }
  reset() {
    const hz = this.G.massHz;
    Object.assign(this, { ph: 0, walk: 0, wind: 0, hitT: 9, hit: 0, was: 0, die: 0, heat: 1, vel: V(), last: null, lastYaw: 0, turn: 0, blows: 0, driven: false, struck: true, held: 0 });
    this.sp = { y: new Spring(hz, 0.45), x: new Spring(hz * 0.8, 0.6), z: new Spring(hz, 0.55), pitch: new Spring(hz, 0.5), roll: new Spring(hz * 0.8, 0.5), yaw: new Spring(hz * 0.7, 0.7), head: new Spring(hz * 1.3, 0.5), lag: new Spring(hz * 0.6, 0.35) };
    this.tailS = this.tail.map((_, i) => [new Spring(hz * (1.2 - i * 0.08), 0.4), new Spring(hz * (1.2 - i * 0.08), 0.4)]);
    for (const l of this.legs) { l.foot.copy(l.home); l.sw = -1; l.lift = 0; }
  }
  /** Sets a bone's turn from its parent: pitch (+x tips the nose down), yaw, roll. */
  rot(n, x = 0, y = 0, z = 0) { const b = this.b[typeof n === 'number' ? n : this.ix[n]]; if (b) b.q.setFromEuler(E.set(x, y, z, 'YXZ')); return b; }
  fk(i) {
    const b = this.b[i];
    if (b.p < 0) { b.P.copy(b.r).add(b.o); b.Q.copy(b.q); b.S = b.s; return b; }
    const p = this.b[b.p]; b.P.copy(b.r).sub(p.r).add(b.o).multiplyScalar(p.S).applyQuaternion(p.Q).add(p.P); b.Q.multiplyQuaternions(p.Q, b.q); b.S = p.S * b.s; return b;
  }
  solve() { for (let i = 0; i < this.b.length; i++) this.fk(i); }
  /** Where a rest-space point carried by bone i is now. */
  carry(i, r, out) { const b = this.b[i]; return out.copy(r).sub(b.r).applyQuaternion(b.Q).add(b.P); }

  /** Bends two bones so the end of the second reaches `T`, the joint pointing along `pole`. */
  reach(i1, i2, endRest, l1, l2, T, pole, bend = pole) {
    const A = this.fk(i1), Bn = this.b[i2], par = this.b[A.p];
    const d = ta.copy(T).sub(A.P); let L = d.length(); d.divideScalar(L || 1); L = clamp(L, Math.abs(l1 - l2) + 1e-3, (l1 + l2) * 0.995);
    const a = (l1 * l1 - l2 * l2 + L * L) / (2 * L), h = Math.sqrt(Math.max(0, l1 * l1 - a * a));
    const pl = tb.copy(bend).applyQuaternion(par.Q); pl.addScaledVector(d, -pl.dot(d)).normalize();
    const K = tc.copy(A.P).addScaledVector(d, a).addScaledVector(pl, h), end = td.copy(A.P).addScaledVector(d, L);
    // turn the whole limb as one frame so it cannot twist
    const r0 = _r0.copy(endRest).sub(A.r).normalize(), n0 = _n0.crossVectors(r0, pole).normalize(), n1 = _n1.crossVectors(d, pl).normalize();
    frame(tq, r0, n0); frame(tq2, d, n1); tq2.multiply(tq.invert());
    _u.copy(Bn.r).sub(A.r).normalize().applyQuaternion(tq2); _w.copy(K).sub(A.P).normalize();
    A.Q.setFromUnitVectors(_u, _w).multiply(tq2);
    _u.copy(endRest).sub(Bn.r).normalize().applyQuaternion(tq2); _w.copy(end).sub(K).normalize();
    Bn.Q.setFromUnitVectors(_u, _w).multiply(tq2); Bn.P.copy(K); Bn.S = 1;
    return end;
  }

  // ------------------------------------------------------------ stepping
  track(dt, speed, root) {
    root.updateWorldMatrix(true, false); const e = root.matrixWorld.elements, x = e[12], z = e[14], yaw = Math.atan2(e[8], e[10]), s = this.scale;
    let dx = 0, dz = 0, dyaw = 0;
    if (this.last && dt > 0) {
      const wx = (x - this.last.x) / s, wz = (z - this.last.z) / s, c = Math.cos(this.lastYaw), n = Math.sin(this.lastYaw);
      dx = wx * c - wz * n; dz = wx * n + wz * c; dyaw = Math.atan2(Math.sin(yaw - this.lastYaw), Math.cos(yaw - this.lastYaw));
      if (Math.hypot(dx, dz) > 4 / Math.min(1, s) + this.G.strideM) { dx = dz = dyaw = 0; for (const l of this.legs) { l.foot.copy(l.home); l.sw = -1; } }
    }
    (this.last ||= { x, z }).x = x; this.last.z = z; this.lastYaw = yaw;
    // walking on the spot, as when posed for a portrait
    const moved = Math.hypot(dx, dz);
    if (moved > 1e-3) this.driven = true; else if (speed > 0.05 && !this.driven) dz = (speed / s) * dt;
    // the game can whip a body round faster than legs allow; past that the feet skid with it
    const lim = (this.G.turnRadS || 2.5) * dt; if (Math.abs(dyaw) > lim) dyaw = Math.sign(dyaw) * lim;
    if (dt > 0) { this.vel.x = damp(this.vel.x, dx / dt, 10, dt); this.vel.z = damp(this.vel.z, dz / dt, 10, dt); this.turn = damp(this.turn, dyaw / dt, 8, dt); }
    const c = Math.cos(-dyaw), n = Math.sin(-dyaw);
    const back = p => { const px = p.x - dx, pz = p.z - dz; p.x = px * c + pz * n; p.z = -px * n + pz * c; };
    for (const l of this.legs) { back(l.foot); if (l.sw >= 0) back(l.from); }
    return moved;
  }

  step(dt) {
    const G = this.G, v = Math.hypot(this.vel.x, this.vel.z) + Math.abs(this.turn) * (this.legs[0] ? Math.hypot(this.legs[0].home.x, this.legs[0].home.z) * 0.7 : 0);
    const going = v > G.strideM * 0.08 && this.die === 0;
    this.walk = damp(this.walk, going ? clamp(v / (G.strideM * G.maxHz * 0.7), 0.35, 1.2) : 0, 5, dt);
    const hz = Math.min(G.maxHz, Math.max(v / G.strideM, G.maxHz * 0.45)), cyc = 1 / hz, swing = cyc * (1 - G.duty);
    if (going) this.ph = (this.ph + dt * hz) % 1;
    let busy = this.legs.filter(l => l.sw >= 0).length;
    const lead = Math.min(1, (G.strideM * 1.25) / Math.max(1e-3, Math.hypot(this.vel.x, this.vel.z) * cyc));
    for (const l of this.legs) {
      const ahead = (cyc * G.duty * 0.5 + swing * 0.5) * lead, ang = clamp(this.turn * ahead, -0.5, 0.5) * lead;
      const hx = l.home.x * Math.cos(ang) + l.home.z * Math.sin(ang), hz2 = -l.home.x * Math.sin(ang) + l.home.z * Math.cos(ang);
      l.to.set(hx + this.vel.x * ahead, 0, hz2 + this.vel.z * ahead);
      const err = Math.hypot(l.foot.x - l.home.x, l.foot.z - l.home.z), u = (this.ph + l.ph) % 1;
      if (l.sw < 0 && this.die === 0) {
        const due = going ? u > G.duty && u < G.duty + (1 - G.duty) * 0.6 && l.plant > cyc * 0.3 : err > G.strideM * 0.12 && busy < Math.max(1, this.legs.length / 3);
        if (due || err > G.strideM * 0.75) { l.sw = 0; l.from.copy(l.foot); l.dur = going ? swing : Math.max(swing, 0.25) * 1.1; busy++; }
      }
      if (l.sw >= 0) {
        l.sw = Math.min(1, l.sw + dt / l.dur); const k = l.sw, e = k * k * (3 - 2 * k);
        l.foot.lerpVectors(l.from, l.to, e);
        const dist = Math.hypot(l.to.x - l.from.x, l.to.z - l.from.z);
        // up quickly, down hard
        l.lift = G.liftM * clamp(0.35 + dist / G.strideM, 0, 1.1) * Math.sin(Math.PI * Math.pow(k, 0.8));
        if (k >= 1) { l.sw = -1; l.lift = 0; l.plant = 0; this.sp.y.v -= G.bobM * (this.legs.length > 4 ? 2.5 : 9); this.sp.roll.v += l.side * G.rollRad * (this.legs.length > 4 ? 1 : 5); }
      } else l.plant += dt;
    }
  }

  plant(l, tilt = 0, spread = 0) {
    const [a, b, c] = l.b, T = _t.copy(l.foot); T.y = l.home.y + l.lift;
    if (spread) { T.x += l.side * spread; }
    if (c === undefined) { this.reach(a, b, l.home, l.l1, l.l2, T, l.pole); return; }
    // the foot trails as it lifts and reaches as it lands
    const pitch = tilt + (l.sw >= 0 ? Math.sin(TAU * l.sw * 0.75) * (this.G.kind === 'crab' ? 0.35 : 0.7) * (1 - l.sw * 0.3) : 0);
    const fq = _fq.setFromEuler(E.set(pitch, 0, 0));
    _a.copy(l.off).applyQuaternion(fq).add(T);
    const end = this.reach(a, b, this.b[c].r, l.l1, l.l2, _a, l.pole), C = this.b[c];
    C.P.copy(end); C.Q.copy(fq); C.S = 1;
  }

  // ------------------------------------------------------------ frame
  update(dt, t, speed, windup, dead, root) {
    const G = this.G; dt = Math.min(dt, 0.1); this.t = t;
    if (this.legs.length) { this.track(dt, dead ? 0 : speed, root); }
    else { this.walk = damp(this.walk, clamp(speed / 3, 0, 1.2), 4, dt); if (root) { const e = root.matrixWorld.elements, yaw = Math.atan2(e[8], e[10]); if (this.last && dt > 0) this.turn = damp(this.turn, Math.atan2(Math.sin(yaw - this.lastYaw), Math.cos(yaw - this.lastYaw)) / dt, 6, dt); this.last = 1; this.lastYaw = yaw; } }
    // wind-up, blow, recovery
    if (windup > 0.5 && !dead) { if (!this.was) { this.blows++; this.hitT = 9; } this.wind = Math.min(1, this.wind + dt / G.windS); this.was = 1; }
    else { if (this.was && !dead && this.wind > 0.15) { this.hitT = 0; this.held = this.wind; this.struck = false; } this.was = 0; }
    this.hitT += dt;
    if (!this.was) {
      if (this.hitT < G.hitS) { const k = this.hitT / G.hitS; this.wind = this.held * (1 - k * k); this.hit = k * k; }
      else {
        if (this.struck === false) { this.struck = true; this.sp.y.v -= (G.bobM || 0.05) * 14; this.sp.pitch.v += 1.2; }
        this.wind = 0; this.hit = 1 - sm(G.hitS + G.restS * 0.25, G.hitS + G.restS, this.hitT);
      }
    } else this.hit = damp(this.hit, 0, 12, dt);
    this.W = sm(0, 1, this.wind);
    if (dead) this.die = Math.min(1, this.die + dt / G.dieS); else this.die = 0;
    this.heat = damp(this.heat, dead ? 0 : 1 + this.W * 0.9 + this.hit * 0.6, dead ? 1.5 : 8, dt);
    for (const b of this.b) { b.q.identity(); b.o.set(0, 0, 0); b.s = 1; }
    if (this.legs.length) this.step(dt);
    POSE[G.kind](this, dt, t);
    for (let i = 0; i < this.b.length; i++) { const b = this.b[i], o = this.out[i]; o.position.copy(b.P); o.quaternion.copy(b.Q); o.scale.setScalar(b.S); }
  }

  /** A tail that trails the body's turns and swings with its own lag. */
  swingTail(dt, t, amp, lift, rate = 1) {
    let prev = -this.turn * 0.25 + this.sp.yaw.x * -2, prevP = lift;
    this.tail.forEach((i, k) => {
      const f = (k + 1) / this.tail.length, [sy, sx] = this.tailS[k];
      const y = sy.step(clamp(prev, -0.5, 0.5) + Math.sin(t * rate - k * 0.6) * amp * (0.4 + f), dt), x = sx.step(prevP + Math.sin(t * rate * 0.7 - k * 0.5) * amp * 0.3, dt);
      this.rot(i, x, y, 0); prev = y * 0.8; prevP = x * 0.9;
    });
  }
  bend(a, ang) { const i = a.b[3]; if (i === undefined) return; this.b[i].q.setFromAxisAngle(a.curl, ang); this.fk(i); }
  /** Puts a hand or claw at `T` (model space). */
  arm(a, T, bend) { const end = this.reach(a.b[0], a.b[1], this.b[a.b[2]].r, a.l1, a.l2, T, a.pole, bend); const C = this.b[a.b[2]]; C.P.copy(end); return C; }
}
const _ax = V(), YUP = V(0, 1, 0), _g = V(), _k = V(), _p = V(), _r0 = V(), _n0 = V(), _n1 = V(), _u = V(), _w = V(), _t = V(), _a = V(), _h = V(), _fq = Q(), _m = new THREE.Matrix4(), _x = V(), _y = V();
function frame(q, d, n) { _x.crossVectors(n, d); _y.crossVectors(d, _x); return q.setFromRotationMatrix(_m.makeBasis(_x, _y, d)); }

const POSE = {
  fly(R, dt, t) {
    const S = R.sp, W = R.W, H = R.hit, D = sm(0, 1, R.die), w = R.walk;
    R.ph = (R.ph + dt * (7 + 3 * w + 3 * W) * (1 - D)) % 1; const c = R.ph * TAU, beat = Math.sin(c);
    const root = R.b[0];
    root.o.set(wander(t * 0.9, 1) * 0.03, -beat * 0.018 + wander(t * 1.3, 2) * 0.03 + W * 0.06, S.z.step(-W * 0.12 + H * 0.25, dt));
    R.rot(0, S.pitch.step(-0.25 + 0.3 * w - W * 0.4 + H * 0.5, dt) + beat * 0.04, wander(t * 0.7, 3) * 0.25, S.roll.step(clamp(-R.turn * 0.3, -0.7, 0.7) + wander(t * 0.8, 4) * 0.15, dt) + D * 2.6);
    R.rot('head', 0.15 - 0.2 * w + wander(t, 5) * 0.1, wander(t * 1.1, 6) * 0.35, 0); R.rot('jaw', 0.05 + W * 0.5 + H * 0.3, 0, 0);
    for (const s of [1, -1]) {
      const k = s > 0 ? '.L' : '.R', up = lerp(0.25 + beat * 0.75, 1.1, D), fold = lerp(Math.sin(c - 1.1) * 0.55, 0.6, D);
      R.rot('wing0' + k, Math.cos(c) * 0.25, s * (Math.cos(c) * 0.2 + H * 0.5), s * up); R.rot('wing1' + k, 0, s * (0.1 + Math.max(0, Math.cos(c)) * 0.3), s * fold);
    }
    R.swingTail(dt, t, 0.14, -0.08 + 0.06 * w + beat * 0.03, 3);
    R.solve();
  },
  ooze(R, dt, t) {
    const S = R.sp, W = R.W, H = R.hit, D = R.die, w = R.walk, melt = sm(0, 1, D), br = Math.sin(t * 1.1);
    const lean = S.pitch.step(0.05 * w + br * 0.03 - W * 0.22 + H * 0.3, dt), sway = S.roll.step(wander(t * 0.5, 1) * 0.06, dt);
    const root = R.b[0]; root.o.set(0, -melt * 3.5 - W * 0.2, S.z.step(-W * 0.5 + H * 1.4, dt)); root.s = 1 + br * 0.015 + W * 0.06 - melt * 0.3;
    R.rot('mid', lean * 0.5, wander(t * 0.4, 2) * 0.1, sway); R.rot('chest', lean * 0.7 + melt * 0.5, wander(t * 0.4, 3) * 0.12, sway);
    R.b[R.ix.chest].s = 1 + 0.03 * Math.sin(t * 1.1 - 0.8) + W * 0.08;
    const look = S.head.step(wander(t * 0.5, 4) * 0.4 * (1 - W), dt);
    R.rot('neck', -lean * 0.4 - W * 0.2 + H * 0.2, look * 0.5, 0); R.rot('head', -lean * 0.5 + 0.1 * Math.sin(t * 0.7), look * 0.6, wander(t * 0.6, 5) * 0.2 + W * 0.2);
    for (const c of R.chains) {
      const d = c.dir, n = c.b.length, front = clamp(d[2] * 0.5 + 0.5, 0, 1);
      // axis that lifts this chain
      _ax.set(d[2], 0, -d[0]).normalize();
      c.b.forEach((i, k) => {
        const f = (k + 1) / n, ph = t * (c.kind === 'crawl' ? 1.3 + w : 1.0) - k * 0.8 + c.seed * 2.4; let lift, side;
        if (c.kind === 'crawl') { lift = (k > 1 ? 0.06 + 0.08 * Math.sin(ph) : 0.02 * Math.sin(ph)) * (0.5 + f) + W * 0.12 * f - H * 0.05; side = Math.sin(ph * 0.8) * 0.13 * (0.4 + f) * (1 + w); }
        else { lift = Math.sin(ph) * 0.14 + W * (k < 2 ? 0.45 : -0.1) - H * (0.35 - 0.1 * f) * (0.5 + front) - melt * 0.3; side = Math.sin(ph * 0.7 + 1) * 0.16 + (d[0] > 0 ? -1 : 1) * H * 0.25 * front; }
        const q = R.b[i].q.setFromAxisAngle(_ax, -lift); q.premultiply(tq.setFromAxisAngle(YUP, side));
      });
    }
    R.solve();
  },
  hound(R, dt, t) {
    const G = R.G, S = R.sp, W = R.W, H = R.hit, D = R.die, w = R.walk, cyc = R.ph * TAU, u = R.b[0].r.y, br = Math.sin(t * (2.6 - u * 0.5));
    const pant = Math.sin(t * 9) * 0.5 + 0.5, buckle = sm(0, 0.5, D), roll = sm(0.3, 1, D), heavy = R.P.name === 'whitespine';
    const root = R.b[0], flex = Math.sin(cyc) * w;
    root.o.set(S.x.step(Math.sin(cyc) * G.swayM * w, dt),
      S.y.step(-0.06 * u - 0.04 * u * w + Math.cos(cyc * (heavy ? 2 : 1)) * G.bobM * w + br * 0.006 * u - W * 0.15 * u + H * 0.02 * u, dt) - buckle * 0.4 * u - roll * 0.2 * u,
      S.z.step(-W * 0.25 * u + H * 0.55 * u, dt));
    R.rot(0, S.pitch.step(flex * (heavy ? 0.03 : 0.07) + W * 0.1 - H * 0.14, dt), S.yaw.step(flex * 0.05 + clamp(R.turn * 0.05, -0.15, 0.15), dt), S.roll.step(Math.cos(cyc) * G.rollRad * w, dt) + roll * 1.35);
    R.rot('chest', -flex * (heavy ? 0.03 : 0.09) + W * 0.08 - H * 0.08 + br * 0.01, -flex * 0.08 + clamp(R.turn * 0.12, -0.3, 0.3), 0);
    const look = S.head.step(wander(t * 0.6, 1) * 0.5 * (1 - W) * (1 - Math.min(1, w) * 0.7) + clamp(R.turn * 0.2, -0.4, 0.4), dt);
    R.rot('neck', 0.12 * w + W * 0.2 - H * 0.25 - flex * 0.05 + roll * 0.2, look * 0.5, 0);
    R.rot('head', -0.08 * w - W * 0.3 + H * 0.05 + wander(t * 0.8, 3) * 0.06, look * 0.6 + (H > 0 ? Math.sin(R.hitT * 40) * 0.15 * H : 0), wander(t * 0.5, 6) * 0.12 * (1 - W));
    const snap = R.hitT < G.hitS + 0.05 ? 0.6 : 0;
    R.rot('jaw', Math.max(snap, 0.05 + pant * 0.06 * (0.4 + w) + W * 0.4 + roll * 0.3) * (R.hitT > G.hitS + 0.05 && R.hitT < 0.4 ? 0 : 1), 0, 0);
    R.swingTail(dt, t, 0.12 + 0.06 * w, -0.06 * w + 0.12 * W - 0.1 * H, heavy ? 1.6 : 3.2);
    feelers(R, t, W, H, roll);
    R.solve();
    for (const l of R.legs) {
      if (D > 0) {
        // legs fold, then go limp with the body
        l.sw = -1; R.carry(R.b[l.b[0]].p, l.home, _k); _k.lerp(R.carry(R.b[l.b[0]].p, R.b[l.b[0]].r, _h), 0.3); _k.y = Math.max(_k.y, 0.05 * u);
        _g.copy(l.foot); l.foot.lerp(_k, sm(0.1, 0.8, D)); l.lift = Math.max(0, l.foot.y - l.home.y); R.plant(l, roll * 0.6); l.foot.copy(_g); l.lift = 0;
      } else R.plant(l);
    }
    for (const a of R.arms) {
      const s = a.side, lag = a.i * 1.7 + s; R.carry(R.b[a.b[0]].p, R.b[a.b[2]].r, _h);
      const k = u * (a.i ? 0.7 : 1);
      _h.x += s * (W * 0.15 - H * 0.12) * k; _h.y += (wander(t * 1.5, lag) * 0.03 + W * 0.35 - H * 0.1 + Math.sin(cyc + lag) * 0.05 * w) * k; _h.z += (-W * 0.1 + H * 0.4) * k;
      const C = R.arm(a, _h); C.Q.copy(R.b[a.b[1]].Q); C.S = 1; R.bend(a, 0.1 + W * 0.5 - H * 0.2);
    }
  },
  biped(R, dt, t) {
    const G = R.G, S = R.sp, W = R.W, H = R.hit, D = R.die, w = R.walk, cyc = R.ph * TAU, br = Math.sin(t * 0.9);
    // weight rides over whichever foot is down
    let sup = 0; for (const l of R.legs) sup += l.side * (l.sw < 0 ? 1 : 0);
    const kneel = sm(0, 0.45, D), topple = sm(0.35, 0.85, D), crash = topple * topple;
    const one = R.blows % 3 === 2 ? 1 : 0; // every third blow is a one-armed sweep
    const root = R.b[0];
    root.o.set(S.x.step(sup * G.swayM * Math.min(1, w * 1.5) + wander(t * 0.3) * 0.15, dt),
      S.y.step(-0.5 - 0.3 * w + Math.cos(cyc * 2) * G.bobM * 0.6 * w + br * 0.06 + W * 0.5 - H * 1.8, dt) - kneel * 3.2 - crash * 2.6,
      S.z.step(-W * 0.8 + H * 1.6, dt) + crash * 2.5);
    const pitch = S.pitch.step(0.1 + 0.08 * w - W * 0.22 + H * 0.4, dt);
    R.rot(0, pitch * 0.4 + crash * 1.15, S.yaw.step(Math.sin(cyc) * 0.12 * w + one * (W * 0.4 - H * 0.5), dt), S.roll.step(-sup * G.rollRad * w, dt) + crash * 0.15);
    R.rot('spine', pitch * 0.5 + br * 0.015 + kneel * 0.2, -Math.sin(cyc) * 0.1 * w, -S.roll.x * 0.6);
    R.rot('chest', pitch * 0.6 - W * 0.15 + br * 0.02 + kneel * 0.25 - crash * 0.3, -Math.sin(cyc) * 0.14 * w + one * (W * 0.3 - H * 0.4), -S.roll.x * 0.5);
    const look = S.head.step(wander(t * 0.35, 2) * 0.4 * (1 - W) * (1 - H), dt);
    R.rot('neck', -pitch * 0.5 - W * 0.1, look * 0.4, 0);
    R.rot('head', -pitch * 0.5 + 0.1 - W * 0.2 + H * 0.1 + wander(t * 0.5, 4) * 0.05, look * 0.6 - one * (W * 0.5 - H * 0.6), 0);
    R.rot('jaw', 0.08 + 0.06 * br + W * 0.5 + H * 0.35 + kneel * 0.3, 0, 0);
    const lag = S.lag.step(S.y.v * 0.3 + S.z.v * 0.2, dt);
    R.solve();
    for (const l of R.legs) {
      if (D > 0) { l.sw = -1; l.lift = 0; l.foot.z = lerp(l.foot.z, l.home.z - 2.5 * crash - (l.side > 0 ? 0.8 : 0) * kneel, 1 - Math.exp(-6 * dt)); }
      R.plant(l, crash * 0.9);
    }
    for (const a of R.arms) {
      const s = a.side, rest = R.b[a.b[2]].r, act = one && s < 0 ? 0.25 : 1, sw = Math.sin(cyc + (s > 0 ? 0 : Math.PI)) * w;
      R.carry(R.ix.chest, rest, _h);
      _h.z += sw * 2.2 + lag; _h.y += 0.6 + Math.max(0, sw) * 0.8 + br * 0.1 + Math.abs(lag) * 0.5; _h.x += s * 0.3;
      // overhead for the hammer, flung wide for the sweep
      if (one) _k.set(s * 9.5, 13, -2.5); else _k.set(s * 4.2, 21, 1.5);
      _h.lerp(_k, W * act); const arc = Math.sin(Math.PI * W) * act; _h.x += s * arc * 3.5; _h.z += arc * 3;
      if (one) _k.set(-s * 2.5, 5, 9); else _k.set(s * 2.6, 2.6, 9.5);
      _h.lerp(_k, H * act);
      if (D > 0) { _k.set(s * 5.5, 1.5, 6 + crash * 6); _h.lerp(_k, kneel); }
      _h.y = Math.max(_h.y, 1.6);
      _p.set(s * 0.8, -0.2 + W * 0.6, -0.6 + W * 1.0).normalize().lerp(a.pole, 0.3).normalize();
      const C = R.arm(a, _h, _p);
      C.Q.copy(R.b[a.b[1]].Q); C.Q.multiply(tq.setFromEuler(E.set(-0.2 * W + 0.3 * H, 0, 0))); C.S = 1;
      R.bend(a, 0.25 + 0.15 * Math.sin(t * 0.8 + s) - W * 0.35 + H * 0.5);
    }
  },
  crab(R, dt, t) {
    const G = R.G, S = R.sp, W = R.W, H = R.hit, D = R.die, w = R.walk, u = (G.reachM || G.strideM) / 3.4, cyc = R.ph * TAU;
    const fall = sm(0.15, 0.75, D), slump = D > 0 ? fall * fall : 0, big = R.P.name === 'chasmfiend';
    const br = Math.sin(t * 1.3);
    const root = R.b[0], drop = root.r.y * (big ? 0.55 : 0.4);
    root.o.set(S.x.step(Math.sin(cyc) * G.swayM * w, dt), S.y.step(-G.bobM * 0.8 * w + Math.cos(cyc * 2) * G.bobM * w + br * 0.03 * u + W * 0.7 * u - H * 0.45 * u, dt) - slump * drop - 0.12 * u,
      S.z.step(-W * 0.9 * u + H * 1.3 * u, dt));
    R.rot(0, S.pitch.step((-W * 0.2 + H * 0.1) * (G.rearRatio || 1) + Math.sin(cyc * 2) * 0.012 * w, dt) + slump * 0.06, S.yaw.step(Math.sin(cyc) * 0.03 * w, dt), S.roll.step(Math.sin(cyc) * G.rollRad * w, dt) + slump * 0.12);
    R.rot('chest', (-W * 0.1 + H * 0.08) * (G.rearRatio || 1) + br * 0.012, Math.sin(cyc + 1) * 0.03 * w, 0);
    const look = S.head.step(wander(t * 0.45, 1) * 0.35 * (1 - W) + clamp(R.turn * 0.4, -0.4, 0.4), dt);
    R.rot('neck', -W * 0.15 + H * 0.15 + br * 0.02 + slump * 0.15, look * 0.5, 0);
    R.rot('head', -W * 0.12 + H * 0.12 + wander(t * 0.6, 3) * 0.05 + slump * 0.2, look * 0.6, wander(t * 0.5, 5) * 0.05);
    const gape = 0.06 + 0.05 * Math.sin(t * 2.1) + W * 0.45 + (R.hitT < 0.5 ? -0.05 : 0) + slump * 0.25;
    R.rot('jaw', gape, 0, 0);
    const ch = 0.1 + 0.12 * Math.max(0, Math.sin(t * 5)) * sm(0.2, 0.8, wander(t * 0.8, 2)) + W * 0.5 - H * 0.15;
    R.rot('mand.L', 0, ch, 0); R.rot('mand.R', 0, -ch, 0);
    R.swingTail(dt, t, 0.07 + 0.05 * w, -0.03 * W + 0.03 * H + slump * 0.05, 1.1);
    feelers(R, t, W, H, slump);
    R.solve();
    for (const l of R.legs) {
      if (D > 0) { l.lift = damp(l.lift, 0, 8, dt); l.sw = -1; }
      R.plant(l, 0, slump * 0.9 * u);
    }
    for (const a of R.arms) {
      const s = a.side, k = a.i ? 0.6 : 1, rest = R.b[a.b[2]].r, lag = a.i * 1.3 + (s > 0 ? 0 : 2);
      R.carry(R.b[a.b[0]].p, rest, _h);
      const alt = (R.blows + (s > 0 ? 0 : 1)) % 2 ? 1 : 0.7;
      _h.x += s * (wander(t * 0.7, lag) * 0.15 + W * 0.9 * alt - H * 1.0) * u * k;
      _h.y += (wander(t * 0.9, lag + 1) * 0.15 + Math.sin(cyc + lag) * 0.2 * w + W * 2.6 * alt - H * 1.5) * u * k;
      _h.z += (Math.sin(cyc + lag) * 0.35 * w - W * 0.8 + H * 1.6) * u * k;
      if (D > 0) { _h.y = lerp(_h.y, 0.7 * u * k + 0.2 * u, slump); _h.x += s * slump * 0.8 * u; }
      _h.y = Math.max(_h.y, 0.75 * u * k);
      const C = R.arm(a, _h);
      C.Q.copy(R.b[a.b[1]].Q).slerp(R.b[R.b[a.b[0]].p].Q, 0.5); C.Q.multiply(tq.setFromEuler(E.set(-W * 0.5 + H * 0.3, -s * H * 0.3, 0))); C.S = 1;
      const open = 0.12 + 0.1 * Math.sin(t * 1.7 + lag) + W * 0.5 - H * 0.15;
      R.bend(a, open);
    }
  },
};

/** Antennae and other loose chains. */
function feelers(R, t, W, H, slump) {
  for (const c of R.chains) {
    if (c.kind !== 'feeler') continue;
    const s = c.side || 1, n = c.b.length, tw = Math.max(0, wander(t * 1.3, c.seed || s)) ;
    c.b.forEach((i, k) => {
      const f = (k + 1) / n;
      R.rot(i, (Math.sin(t * 2.2 - k * 0.8 + s) * 0.08 + tw * 0.1 - W * 0.25 + H * 0.2 + slump * 0.3 - R.walk * 0.12) * (0.5 + f), s * (Math.sin(t * 1.4 - k * 0.7 + s * 2) * 0.12 + W * 0.1) * (0.5 + f), 0);
    });
  }
}
