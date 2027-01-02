// Fighting on four legs: headbutts, bites and kicks that land on their target, and bodies that reel from blows.
import { clamp, lerp, smooth, angle } from '../core/math.js';
import { sin, cos, ease, seg, bump } from './pose.js';
import { QC as C, QL, Q0, QN, QSIZE, QPose, qsample } from './quadmoves.js';
import { Fighter, listen, inside, surface, ZONES, HURT, kick } from './brawl.js';
import { Spring } from './steps.js';
import { mkHit } from './proxy.js';
import { V } from './skel.js';
import { ANIM as T } from './tuning.js';

const t1 = V(), t2 = V(), t3 = V(), t4 = V(), H = mkHit();
const BACKWARD = [C.hz, C.pitch, C.npitch, C.nod];
const BLOWS = {};
const def = (names, E) => { for (const n of names.split(' ')) BLOWS[n] = E; };
def('headbutt belly_bump shove charge', { by: 'head', zone: 'chest' });
def('bite grab', { by: 'mouth', zone: 'chest' });
def('buck kick kick_high kick_spin sweep flying_kick', { by: 'hind', zone: 'gut', lift: 0.5 });
def('punch slash slash3 swing_weapon thrust lunge counter slap', { by: 'fore', k: 1, zone: 'chest' });
def('punch2 hook claw slash2', { by: 'fore', k: 0, zone: 'chest' });

export class QuadBrawl extends Fighter {
  constructor(D) {
    super(D); this.F = D.F;
    this.P = new QPose(D.F, new Float32Array(QSIZE));
    this.tip = V(); this.mid = V(); this.pt = V(); this.n = V(); this.shift = V(); this.now = V(); this.carry = V(); this.go = V(); this.held = V();
    this.o2 = { x: 0, z: 0 }; this.bd = { x: 0, z: 0 };
    this.sp = Array.from({ length: 6 }, () => new Spring());
    this.k = Math.sqrt(clamp(D.F.leg / 0.7, 0.15, 6));
    this.clear();
  }
  clear() {
    this.E = this.M = null; this.seq = -1; this.zone = null; this.gap = Infinity; this.lw = 0; this.fresh = false; this.reel = 0;
    this.turn = this.nt = this.ct = this.neck = this.nn = this.cn = 0; this.spin = 0; this.spinOn = false;
    this.shift?.set(0, 0, 0); this.now?.set(0, 0, 0); this.carry?.set(0, 0, 0);
    if (this.sp) for (const s of this.sp) s.reset();
  }
  reset() { super.reset(); this.clear(); }

  begin(dt, a, g, M, mv, fresh) {
    const D = this.D, c = D.c;
    listen(g, D.reg); this.g = g; this.evT += dt;
    this.steady(dt, a, g, this.F.H, fresh);
    if (this.snapped) { const c2 = cos(-this.snapped), s2 = sin(-this.snapped); for (const o of [this.now, this.carry, this.shift]) { const x = o.x, z = o.z; o.x = x * c2 + z * s2; o.z = -x * s2 + z * c2; } this.snapped = 0; }
    const seq = M ? mv.seq : -1;
    if (seq !== this.seq || M !== this.M) {
      this.carry.copy(this.now); this.ct = this.nt; this.cn = this.nn;
      this.shift.set(0, 0, 0); this.turn = this.neck = 0; this.lw = 0;
      this.seq = seq; this.M = M; this.E = null; this.foe = null; this.zone = null; this.locked = false; this.gap = Infinity;
      if (M && T.on.brawl) {
        const E = BLOWS[M.name];
        if (E && !c.upper && !a.mount && a.mode !== 'fly' && !c.chained) this.start(E, M, mv, a, g);
        if (HURT[M.name] && !fresh) this.struck(HURT[M.name], a);
      }
    }
    if (this.hits.length) {
      if (this.E && !this.locked && !this.hits.includes(this.foe.a)) { const o = D.reg.get(this.hits[0]); if (o?.proxy && !o.life.fresh && this.hits[0] !== a) this.foe = o; }
      this.hits.length = 0;
    }
    if (this.fresh) {
      this.fresh = false;
      if (!fresh && this.evT < 0.2 && !(M && (HURT[M.name] || M.down)) && !this.took) this.struck({ zone: this.ev.zone, k: this.ev.blocked ? 0.35 : this.ev.quiet ? 0.4 : 0.6 }, a, true);
    }
    this.took = false;
  }

  start(E, M, mv, a, g) {
    const D = this.D, F = this.F, c = D.c;
    const foe = this.target(a, g, F.H * (D.life.sc || 1));
    if (!foe) return;
    const live = !!(a.f?.kind || (g?.play?.strike && g.body?.() === a));
    const O = this.O.set(D, foe);
    // Outside a fight a buck only seeks someone standing behind.
    if (E.by === 'hind' && !live && !a.data?.target && O.o.z > 0) return;
    const P = this.P, over = c.over, ow = c.overW, name = c.name;
    P.rest(); qsample(M, P, M.h, c); c.over = over; c.overW = ow; c.name = name;
    F.solve(P.v);
    this.E = E; this.foe = foe; this.live = live; this.h = M.h;
    const real = mv.hitAt !== undefined ? clamp(mv.hitAt, 0.05, 0.9) : M.h, dur = mv.dur / (mv.speed || 1);
    this.pre = real * dur; this.post = (1 - real) * dur;
    this.u0 = c.u < M.h ? Math.max(0, c.u - ((c.dt || 0) / Math.max(0.02, this.pre)) * M.h) : 0; if (this.u0 < M.h * 0.15) this.u0 = 0;
    this.effector(this.tip);
    let zone = E.zone;
    if (foe.B) {
      inside(O, zone, this.mid);
      if (Math.abs(this.mid.y - this.tip.y) > F.leg * 0.5) {
        let bd = Infinity;
        for (const z of ZONES) { inside(O, z, this.mid); const d = Math.abs(this.mid.y - this.tip.y) + (z === 'knee' ? F.leg * 0.2 : 0); if (d < bd) { bd = d; zone = z; } }
      }
    }
    this.zone = zone;
    // Which way to wheel round for a kick.
    const bearing = Math.atan2(O.o.x, O.o.z);
    this.way = Math.abs(this.ct) > 0.3 ? Math.sign(this.ct) : bearing > 0 ? -1 : 1;
    D.proxy.moved();
  }

  effector(out) {
    const F = this.F, E = this.E, h = F.S.j.head;
    if (E.by === 'hind') return out.lerpVectors(F.legs[2].j4.p, F.legs[3].j4.p, 0.5);
    if (E.by === 'fore') return out.copy(F.legs[E.k].j4.p);
    // The front of the face for a butt, the muzzle for a bite.
    const X = this.D.proxy;
    if (!this.brow || this.browOf !== X.caps) {
      X.posed(); this.browOf = X.caps;
      const m = t1.lerpVectors(F.eye, F.mouth, 0.5);
      this.brow = (X.exit(m, V(0, 0, 1), F.H, H, X.heads, true).c ? H.p.clone() : F.mouth.clone()).sub(F.head);
      this.muzzle = (X.exit(m, V(0, -0.5, 1).normalize(), F.H, H, X.heads, true).c ? H.p.clone() : F.mouth.clone()).lerp(F.mouth, 0.5).sub(F.head);
    }
    return out.copy(E.by === 'head' ? this.brow : this.muzzle).applyQuaternion(h.q).add(h.p);
  }

  aim() {
    const O = this.O.set(this.D, this.foe), list = inside(O, this.zone, this.mid);
    if (!list) return false;
    t2.set(0, lerp(this.tip.y, this.mid.y, 0.6), 0);
    surface(O, list, this.mid, t2, this.pt, this.n);
    return true;
  }

  plan() {
    const F = this.F, L = F.leg, E = this.E, go = this.ahead(this.D.a, this.g, this.go);
    const px = this.pt.x - go.x, pz = this.pt.z - go.z;
    let turn = Math.atan2(px, pz);
    if (E.by === 'hind') { turn = angle(turn + Math.PI); if (Math.abs(turn) > 1.5 && Math.sign(turn) !== this.way) turn += this.way * Math.PI * 2; }
    else turn = clamp(turn, -0.9, 0.9);
    this.turn = turn;
    const c = cos(turn), s = sin(turn), tx = this.tip.x * c + this.tip.z * s, tz = -this.tip.x * s + this.tip.z * c;
    const dy = this.pt.y - this.tip.y, hoofed = E.by === 'hind' || E.by === 'fore';
    let sx = px - tx, sz = pz - tz, d = Math.hypot(sx, sz);
    if (hoofed) { const slack = Math.min(d, L * 0.15); if (d > 1e-5) { sx *= (d - slack) / d; sz *= (d - slack) / d; d -= slack; } }
    const max = this.live ? Math.max(L * T.lungeMaxFrac, F.H * T.lungeMaxBodies * 1.2) : L * 0.6;
    this.far = d > max * 1.8;
    const k = d > max ? ((this.far ? 0.4 : 1) * max) / d : 1;
    this.shift.set(sx * k, clamp(dy * (hoofed ? 0.4 : 0.5), -L * 0.3, L * 0.25), sz * k);
    this.neck = hoofed ? 0 : clamp((-dy / (F.H * 0.35)) * 0.5, -0.5, 0.5);
  }

  apply(dt, v, a, fresh) {
    const F = this.F, D = this.D, c = D.c, L = F.leg, N = this.now;
    let turn, neck, w = 0, before = false;
    if (this.E) {
      const foe = this.foe, u = c.u, h = this.h, gone = !foe || foe.a.gone || D.reg.get(foe.a) !== foe;
      const dtC = (this.dtC = u < h ? -(1 - u / h) * this.pre : ((u - h) / (1 - h)) * this.post);
      before = dtC < 0;
      if (!gone && !this.locked) {
        if (this.aim()) { this.plan(); D.life.publish(this.pt, (this.wp ||= [0, 0, 0])); } else this.E = null;
        if (dtC >= 0) this.locked = true;
      } else if (this.locked && this.wp) {
        const l = D.life.local(this.wp, (this.lp ||= [0, 0, 0]));
        this.held.set(l[0], l[1], l[2]);
        if (!gone && dtC < 0.15 && this.E.by !== 'head' && this.E.by !== 'mouth' && this.aim()) { t1.subVectors(this.pt, this.held).clampLength(0, F.H * 0.12); this.pt.copy(this.held).add(t1); } else this.pt.copy(this.held);
      }
      if (this.E) {
        const inU = clamp((u - this.u0) / (h - this.u0));
        w = before ? smooth(inU) * 0.6 + inU * 0.4 : 1 - ease(seg(dtC, T.contactHoldSec, Math.max(0.2, this.post * 0.95)));
        const hold = Math.min(T.blowHoldSec, this.post * 0.3), out = Math.min(T.blowOutSec, this.post * 0.6), inn = Math.min(0.14, Math.max(0.04, this.pre * (1 - this.u0 / h)) * 0.8);
        this.lw = this.far ? 0 : before ? smooth(1 + dtC / inn) : 1 - smooth((dtC - hold) / out);
      }
    }
    if (this.E && before) { t1.lerpVectors(this.carry, this.shift, w); turn = lerp(this.ct, this.turn, w); neck = lerp(this.cn, this.neck, w); }
    else if (this.E) { t1.copy(this.shift).multiplyScalar(w); turn = this.turn * w; neck = this.neck * w; }
    else { const f = Math.exp(-T.lungeOutRate * dt); t1.copy(N).multiplyScalar(f); if (t1.lengthSq() < 1e-8) t1.set(0, 0, 0); turn = this.nt * f; neck = this.nn * f; if (Math.abs(turn) + Math.abs(neck) < 1e-3) turn = neck = 0; }
    const cap = F.H * T.lungeBodiesPerSec * 1.3 * dt;
    t1.sub(N); if (t1.length() > cap) t1.setLength(cap); N.add(t1);
    const rc = T.spinMaxRadps * dt;
    this.nt = turn = this.nt + clamp(turn - this.nt, -rc, rc); this.nn = neck = this.nn + clamp(neck - this.nn, -rc * 0.5, rc * 0.5);

    const busy = (this.busy = N.lengthSq() > 1e-6 || Math.abs(turn) > 1e-3);
    if (busy) {
      spin(v, F, turn);
      v[C.hx] += N.x / L; v[C.hz] += N.z / L; v[C.hy] += N.y / L;
      const s = Math.hypot(N.x, N.z) / L, hop = this.E && before ? bump(clamp((c.u - this.u0) / (this.h - this.u0)), 0, 1) * 0.2 * clamp(s + Math.abs(this.turn) * 0.3) : 0;
      for (let i = 0; i < 4; i++) {
        const o = Q0 + i * QN, held = 1 - clamp(v[o + QL.free]); if (held <= 0) continue;
        const f = (i < 2 === (this.E?.by !== 'hind') ? 1 : lerp(1, 0.7, clamp(s))) * held;
        v[o] += (F.legs[i].s * N.x * f) / L; v[o + 2] += (N.z * f) / L; v[o + 1] += hop + Math.max(0, N.y) / L; v[o + QL.fold] += hop * 2;
      }
    }
    v[C.npitch] += neck; v[C.nod] -= neck * 0.4;

    this.react(dt, v);
    if (this.lag) { spin(v, F, this.lag); v[C.nyaw] -= clamp(this.lag, -1, 1) * 0.4; }
    this.limit(dt, v, fresh);
    if (this.jx || this.jz) {
      const o = this.hop(a, this.o2); v[C.hx] += o.x / L; v[C.hz] += o.z / L; this.busy = true;
      for (let i = 0; i < 4; i++) { const q = Q0 + i * QN; if (v[q + QL.free] < 0.5) { v[q] += (F.legs[i].s * o.x) / L; v[q + 2] += o.z / L; } }
    }
  }

  // After solving: close what gap is left.
  finish(v, yaw, pitch) {
    const w = this.lw; if (!this.E || w <= 0.01) return;
    const F = this.F, E = this.E, L = F.leg;
    if (E.by === 'hind' || E.by === 'fore') {
      const legs = E.by === 'hind' ? [2, 3] : [E.k];
      t1.set(this.n.z, 0, -this.n.x).normalize();
      let gap = 0; this.effector(t4);
      for (const i of legs) {
        const g = F.legs[i], o = Q0 + i * QN;
        t2.copy(this.pt).addScaledVector(this.n, g.rest.y * 0.5);
        if (legs.length > 1) { t3.subVectors(g.j4.p, t4); t2.addScaledVector(t1, clamp(t3.dot(t1), -F.girth * 0.5, F.girth * 0.5)); }
        t3.subVectors(t2, g.j4.p).clampLength(0, L * 0.6);
        t2.copy(g.j4.p).addScaledVector(t3, w);
        const keep = this.keep ||= new Float32Array(QN); keep.set(v.subarray(o, o + QN));
        v[o] = (g.s * (t2.x - g.rest.x)) / L; v[o + 1] = (t2.y - g.rest.y - (g.lift || 0)) / L; v[o + 2] = (t2.z - g.rest.z) / L; v[o + QL.free] = 0; v[o + QL.fold] *= 1 - w * 0.7;
        F.solveLeg(g, v, o); v.set(keep, o);
        gap += g.j4.p.distanceTo(t2) / legs.length;
      }
      this.gap = gap; F.S.write();
    } else {
      const d = t3.subVectors(this.pt, this.effector(t2)).clampLength(0, L * 0.35).multiplyScalar(w);
      v[C.hx] += d.x / L; v[C.hz] += d.z / L; v[C.hy] += clamp(d.y / L, -0.2, 0.2);
      for (let i = 0; i < 4; i++) { const o = Q0 + i * QN; if (v[o + QL.free] < 0.5) { v[o] += (F.legs[i].s * d.x * 0.6) / L; v[o + 2] += (d.z * 0.6) / L; } }
      F.solve(v, yaw, pitch);
      this.gap = this.effector(t2).distanceTo(this.pt);
    }
    this.D.proxy.moved();
  }

  struck(hurt, a, light = false) {
    const bd = this.bd, e = this.blowDir(bd, a);
    this.took = !light;
    const k = hurt.k * T.reelAmt * clamp(1 / Math.sqrt(this.D.kind.weight), 0.8, 1.2) * (e?.heavy && hurt.k < 1.5 ? 1.3 : 1);
    const hz = (this.hz = T.reelHz / Math.sqrt(this.k));
    const [px, pz, hx, hz2, tw, dip] = this.sp;
    let dx = bd.x, dz = bd.z; const sweep = e ? e.sweep : 0;
    if (sweep) { dx += bd.z * sweep * 0.7; dz -= bd.x * sweep * 0.7; const l = Math.hypot(dx, dz); dx /= l; dz /= l; }
    kick(px, dx * k, hz); kick(pz, dz * k, hz);
    kick(hx, dx * k, hz * 1.3); kick(hz2, dz * k - (e?.lift ? 0.6 * k : 0), hz * 1.3);
    kick(tw, (e ? -sweep * 0.8 + dx * 0.5 : this.D.life.rand() < 0.5 ? 0.5 : -0.5) * k, hz * 1.1);
    kick(dip, (e?.down || e?.zone === 'gut' ? 1.2 : 0.7) * k, hz);
    this.keyed = clamp(-bd.z);
    this.reel = 1.5; this.rt = 0; this.rx = bd.x; this.rz = bd.z; this.rk = k; this.rstep = !light;
  }

  react(dt, v) {
    if (this.reel <= 0) return;
    const F = this.F, c = this.D.c, hz = this.hz, [px, pz, hx, hz2, tw, dip] = this.sp;
    this.reel -= dt; this.rt += dt;
    px.step(0, hz, T.reelDamp, dt); pz.step(0, hz, T.reelDamp, dt); dip.step(0, hz, T.reelDamp, dt);
    hx.step(0, hz * 1.3, T.reelDamp * 0.9, dt); hz2.step(0, hz * 1.3, T.reelDamp * 0.9, dt); tw.step(0, hz * 1.1, T.reelDamp, dt);
    const fade = clamp(this.reel / 0.3), g = s => clamp(s.x, -2, 2) * fade;
    if (this.rstep && this.keyed < 1 && this.M && HURT[this.M.name]) { const b0 = this.D.base; for (const i of BACKWARD) v[i] = b0[i] + (v[i] - b0[i]) * this.keyed; }
    const cy = cos(v[C.yaw]), sy = sin(v[C.yaw]);
    const x = g(px) * cy - g(pz) * sy, z = g(px) * sy + g(pz) * cy, mx = g(hx) * cy - g(hz2) * sy, mz = g(hx) * sy + g(hz2) * cy;
    v[C.npitch] += mz * 0.3; v[C.nod] += mz * 0.25; v[C.nyaw] += mx * 0.35 + g(tw) * 0.3; v[C.turn] += mx * 0.25 + g(tw) * 0.3; v[C.tilt] += mx * 0.25;
    v[C.earBack] += Math.min(1, Math.abs(g(dip)) + Math.abs(mz)) * 0.6;
    if (c.locked) return;
    v[C.roll] += x * 0.14; v[C.pitch] += z * 0.1; v[C.twist] += x * 0.2 + g(tw) * 0.1;
    if (c.upper && this.M) return;
    v[C.hx] += g(px) * 0.16; v[C.hz] += g(pz) * 0.16; v[C.hy] -= clamp(g(dip), -0.3, 1.5) * 0.08;
    if (this.rstep) {
      // The pair on the far side steps out to catch the weight.
      const t = this.rt / (0.55 * Math.sqrt(this.k)), s = ease(t / 0.35) * (1 - ease((t - 0.6) / 0.6));
      if (s > 0) {
        this.busy = true;
        const d = 0.3 * Math.min(1.5, this.rk) * s, up = (bump(t, 0, 0.35) + bump(t, 0.7, 1.15) * 0.6) * 0.15;
        const pair = Math.abs(this.rx) > 0.6 ? (this.rx > 0 ? [0, 2] : [1, 3]) : this.rz < 0 ? [2, 3] : [0, 1];
        for (const i of pair) { const o = Q0 + i * QN; if (v[o + QL.free] > 0.5) continue; v[o] += F.legs[i].s * this.rx * d; v[o + 2] += this.rz * d; v[o + 1] += up; }
      }
    }
  }

  limit(dt, v, fresh) {
    const on = this.fighting && !this.M?.down;
    if (fresh || !T.on.brawl || (!on && !this.spinOn)) { this.spin = v[C.yaw]; this.spinOn = false; return; }
    if (dt <= 0) { if (this.spinOn) spin(v, this.F, angle(this.spin - v[C.yaw])); return; }
    const was = this.spin - (this.fighting ? this.dyaw : 0), d = angle(v[C.yaw] - was), max = T.turnMaxRadps * dt;
    if (Math.abs(d) > max) { this.spin = was + clamp(d, -max, max); spin(v, this.F, angle(this.spin - v[C.yaw])); this.spinOn = true; }
    else { this.spin = v[C.yaw]; this.spinOn = false; }
  }
}

// Turn the whole animal about the origin, planted hooves and all.
function spin(v, F, a) {
  if (Math.abs(a) < 1e-4) return;
  const c = cos(a), s = sin(a), L = F.leg;
  let placed = false;
  for (let i = 0; i < 4; i++) {
    const g = F.legs[i], o = Q0 + i * QN, free = clamp(v[o + QL.free]); if (free >= 0.999) continue;
    let fx = g.rest.x + g.s * v[o] * L, fz = g.rest.z + v[o + 2] * L;
    if (free > 0.001) {
      // Settle a half-lifted hoof into ground space first.
      if (!placed) { F.place(v); placed = true; }
      const fy = g.rest.y + v[o + 1] * L; F.carry(t1, fx, fy, fz);
      fx = lerp(fx, t1.x, free); fz = lerp(fz, t1.z, free); v[o + 1] = (lerp(fy + (g.lift || 0), t1.y, free) - g.rest.y - (g.lift || 0)) / L; v[o + QL.free] = 0;
    }
    v[o] = (g.s * (fx * c + fz * s - g.rest.x)) / L; v[o + 2] = (-fx * s + fz * c - g.rest.z) / L;
  }
  // The body turns about its pivot; carry that round the origin too.
  const pz = (F.mid.z + v[C.pivot] * F.len * 0.5) / L;
  const x = v[C.hx], z = v[C.hz] + pz;
  v[C.yaw] += a; v[C.hx] = x * c + z * s; v[C.hz] = -x * s + z * c - pz;
}
