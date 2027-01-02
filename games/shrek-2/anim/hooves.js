// Four-legged locomotion: walk, trot and gallop with the body's weight riding on each footfall,
// hooves that stay where they land, and the follow-through of neck, ears and tail.
import { clamp, lerp, damp, smooth, toward } from '../core/math.js';
import { sin, cos, frac, TAU } from './pose.js';
import { QC as C, QL, Q0, QN } from './quadmoves.js';
import { Spring } from './steps.js';
import { ANIM as T } from './tuning.js';

// When each hoof lands in the cycle: front left, front right, hind left, hind right.
// Walk: hind left, fore left, hind right, fore right. Trot: diagonal pairs.
// Gallop: hind right, hind left, fore right, fore left, then all four in the air.
const LAND = [[0.25, 0.75, 0, 0.5], [0, 0.5, 0.5, 0], [0.4, 0.28, 0.11, 0]];
const BOUND = [0.52, 0.47, 0.06, 0];

// How each animal carries itself.
const KINDS = {
  donkey: { weight: 0.9, bounce: 1.35, nod: 1.3, lift: 1.15, cadence: 1.05, sway: 1.3, neck: 0.02, chin: 0, tail: 0, flop: 1.2, lively: 1.3, talk: 1.25 },
  stallion: { weight: 1.1, bounce: 1.1, nod: 0.9, lift: 1.35, cadence: 0.95, sway: 0.9, neck: -0.1, chin: 0.12, tail: 0.05, flop: 0.7, lively: 1.1, talk: 1.1 },
  horse: { weight: 1.25, bounce: 1, nod: 1.1, lift: 1, cadence: 1, sway: 1, neck: 0.06, chin: 0, tail: 0, flop: 0.7, lively: 0.6, talk: 0.7 },
  puppy: { weight: 0.6, bounce: 1.5, nod: 0.8, lift: 1.2, cadence: 1.1, sway: 1.4, neck: 0, chin: 0, tail: 0, flop: 1.5, lively: 1.2, talk: 0.9, bound: 1, wag: 1 },
};
export const kindOf = fig => (fig.look === 'stallion' ? KINDS.stallion : KINDS[fig.id] || KINDS.horse);

// Colouring for named gaits and moods.
const WAYS = {
  sneak: { gait: 0, lift: 1.3, cadence: 0.85, bounce: 0.5, nod: 0.5 },
  crouch_walk: { gait: 0, lift: 0.8, bounce: 0.5, nod: 0.5 },
  tiptoe: { gait: 0, lift: 1.7, cadence: 0.9, bounce: 0.6, toe: 0.5 },
  strut: { gait: 0, lift: 2, cadence: 0.9, bounce: 1.5, sway: 1.6, nod: 1.3 },
  skip: { gait: 1, lift: 1.5, bounce: 2, nod: 1.4 },
  limp: { gait: 0, limp: 1, cadence: 0.9 },
  walk: {}, jog: { gait: 1 }, run: { gait: 2 }, sprint: { gait: 2 },
};
const MOODS = {
  sad: { nod: 0.6, bounce: 0.6, lift: 0.7, neck: 0.3, ears: 0.4, tail: -0.3, cadence: 0.9 },
  angry: { nod: 0.8, bounce: 1.2, lift: 1.3, neck: 0.15, back: 0.6 },
  happy: { nod: 1.3, bounce: 1.6, lift: 1.4, neck: -0.08, tail: 0.4, wag: 1 },
  fear: { nod: 0.6, lift: 1.1, back: 0.7, tail: -0.4, cadence: 1.15 },
};
const MOOD_OF = { sad: 'sad', grief: 'sad', cry: 'sad', angry: 'angry', rage: 'angry', grin: 'happy', laugh: 'happy', fear: 'fear' };
const NONE = {};

// A smooth bump once per cycle, peaking at `at`.
const wave = (ph, at, n = 1) => cos((ph - at) * TAU * n);
// Weight coming onto a hoof: a quick drop and a slower recovery. 1 at its deepest.
const load = (ph, at, n = 1) => { const u = frac((ph - at) * n + 0.3); return u < 0.3 ? smooth(u / 0.3) : 1 - smooth((u - 0.3) / 0.7); };

const hoof = () => ({ x: 0, z: 0, lock: false, held: false, t: -1, dur: 0.25, wx: 0, wz: 0, fy: 0, lift: 0, ox: 0, oz: 0, oy: 0, rel: 0, mx: 0, my: 0, mz: 0, air: 0, free: false });

export class Hooves {
  constructor(D) {
    this.D = D; this.F = D.F; this.kind = D.kind;
    this.k = Math.sqrt(clamp(this.F.leg / 0.7, 0.12, 8));
    this.span = Math.max(0.3, (this.F.legs[0].rest.z - this.F.legs[2].rest.z) / this.F.leg);
    this.land = [...LAND[0]]; this.u = [0, 0, 0, 0]; this.f = [hoof(), hoof(), hoof(), hoof()];
    this.sp = {}; for (const n of ['pitch', 'dip', 'surge', 'neck', 'nod', 'ear', 'earS', 'tail', 'tailV', 'tail2', 'roll']) this.sp[n] = new Spring();
    this.ph = D.life.rand();
    this.reset();
  }
  reset() {
    Object.assign(this, { g: 0, trot: 0, gallop: 0, duty: T.quadWalkDuty, cyc: 1, sweep: 0, v: 0, on: false, mode: null, was: false, peak: 0, since: 9, settle: 0, lag: 0, pending: false, pivot: 0, drop: [0, 0], mood: null, shift: 0, seen: false, last: 0, told: false });
    for (const n in this.sp) this.sp[n].reset();
    for (const f of this.f) { f.lock = f.held = false; f.t = -1; f.rel = 0; f.air = 0; }
  }

  // ------------------------------------------------------------ choosing a gait
  pick(speed, way) {
    if (way.gait !== undefined) return way.gait;
    const fr = (speed * speed) / (9.81 * this.F.leg), h = T.quadHyst;
    let g = this.g;
    if (g === 0 && fr > T.quadTrotFroude) g = 1;
    else if (g >= 1 && fr < T.quadTrotFroude * h) g = 0;
    if (g === 1 && fr > T.quadGallopFroude) g = 2;
    else if (g === 2 && fr < T.quadGallopFroude * h) g = 1;
    return g;
  }

  advance(dt, speed, name, fresh, going = true, goal = speed) {
    const F = this.F, L = F.leg, K = this.kind, way = (this.way = WAYS[name] || NONE), mood = (this.md = MOODS[this.mood] || NONE);
    if (fresh) this.g = 0;
    if (going || fresh) this.g = this.pick(goal, way);
    const tr = this.g >= 1 ? 1 : 0, gl = this.g === 2 ? 1 : 0, step = dt / (T.quadChangeSec * Math.sqrt(this.k));
    this.trot = fresh ? tr : toward(this.trot, tr, step); this.gallop = fresh ? gl : toward(this.gallop, gl, step);
    const a = smooth(this.trot), b = smooth(this.gallop), mix = (x, y, z) => lerp(lerp(x, y, a), z, b);
    let duty = mix(T.quadWalkDuty, T.quadTrotDuty, T.quadGallopDuty);
    const reach = L * mix(T.quadReachFrac, T.quadTrotReachFrac, T.quadGallopReachFrac);
    const cad = K.cadence * (way.cadence || 1) * (mood.cadence || 1);
    let cyc = (mix(T.quadWalkSec, T.quadTrotSec, T.quadGallopSec) * Math.pow(this.k, 0.8)) / cad;
    // Slow walks take unhurried but full steps.
    if (a < 0.5 && speed > 0.01) cyc = clamp((reach * 0.85) / (speed * duty), cyc * 0.85, T.quadMaxCycleSec * this.k);
    if (speed * cyc * duty > reach) {
      // Quicken first, then shorten the time on the ground.
      cyc = Math.max(cyc * 0.8, reach / (speed * duty));
      if (speed * cyc * duty > reach) { duty = Math.max(mix(0.5, 0.26, 0.2), reach / (speed * cyc)); if (speed * cyc * duty > reach) cyc = Math.max(T.quadMinCycleSec * Math.min(1, this.k), reach / (speed * duty)); }
    }
    this.duty = duty; this.cyc = cyc; this.v = speed;
    this.sweep = Math.min((speed * cyc * duty) / L, 1.5);
    this.ph = frac(this.ph + dt / cyc);
    const G2 = K.bound ? BOUND : LAND[2];
    for (let i = 0; i < 4; i++) {
      const d1 = LAND[1][i] - LAND[0][i], d2 = G2[i] - LAND[1][i];
      this.land[i] = frac(LAND[0][i] + (d1 - Math.round(d1)) * a + (d2 - Math.round(d2)) * b);
      this.u[i] = frac(this.ph - this.land[i]);
    }
  }

  // ------------------------------------------------------------ the stride
  apply(P, dx, dz) {
    const F = this.F, v = P.v, K = this.kind, way = this.way || NONE, mood = this.md || NONE;
    const a = smooth(this.trot), b = smooth(this.gallop), mix = (x, y, z) => lerp(lerp(x, y, a), z, b);
    const duty = this.duty, ph = this.ph, moving = dx || dz ? 1 : 0, sweep = this.sweep * moving;
    const amp = clamp(this.v / F.leg / 1.4) * (moving ? 1 : 0.5);
    const bounce = K.bounce * (way.bounce || 1) * (mood.bounce || 1) * T.quadWeight, nodK = K.nod * (way.nod || 1) * (mood.nod || 1);
    const sway = K.sway * (way.sway || 1), liftK = K.lift * (way.lift || 1) * (mood.lift || 1);
    const lift = mix(T.quadWalkLift, T.quadTrotLift, T.quadGallopLift) * liftK * Math.max(0.45, amp);
    // The hoof keeps travelling back with the ground as it leaves and as it arrives.
    const tan = -Math.min(1.2, (1 - duty) / duty) * mix(0.5, 0.7, 0.8);

    for (let i = 0; i < 4; i++) {
      const u = this.u[i], o = Q0 + i * QN, front = i < 2, s = i % 2 ? -1 : 1;
      let along, up = 0, fold = 0, toe = way.toe || 0, out = 0;
      const lame = way.limp && i === 1 ? 1 : 0;
      if (u < duty) {
        const w = u / duty; along = (0.5 - w) * sweep;
        // The heel peels up before the hoof leaves.
        const peel = smooth((w - 0.72) / 0.28);
        toe += peel * mix(0.45, 0.6, 0.7); up = peel * 0.025;
      } else {
        const w = (u - duty) / (1 - duty), w2 = w * w, w3 = w2 * w;
        const h = -2 * w3 + 3 * w2 + tan * (w3 - 2 * w2 + w) + tan * (w3 - w2);
        along = (h - 0.5) * sweep;
        // Up quickly, down onto the ground with purpose.
        const arc = sin(Math.PI * Math.pow(w, front ? 0.8 : 0.9));
        up = arc * lift * (front ? mix(1, 1.15, 1.2) : mix(0.8, 0.9, 0.85)) * (lame ? 0.6 : 1) + 0.025 * (1 - smooth(w / 0.2));
        const curl = sin(Math.PI * Math.min(1, Math.pow(w, 0.75) * 1.1));
        fold = curl * (front ? mix(0.75, 1.05, 1.2) : mix(0.45, 0.6, 0.8));
        toe += mix(0.45, 0.6, 0.7) * (1 - smooth(w / 0.3)) - 0.15 * smooth((w - 0.7) / 0.2) * (1 - smooth((w - 0.9) / 0.1));
        out = arc * 0.03;
      }
      // Forelegs land ahead of the shoulder; hind legs reach under the belly.
      const bias = (front ? mix(0.02, 0, -0.04) : mix(0.04, 0.04, 0.12)) * amp * moving;
      const narrow = -mix(0.01, 0.04, 0.03) * amp;
      v[o] = s * dx * along + out + narrow; v[o + 1] = up; v[o + 2] = dz * along + bias * dz; v[o + 3] = 0; v[o + 4] = fold; v[o + 5] = toe;
    }

    // ---- the trunk rides on the footfalls
    const mid = duty * 0.5;
    // Walk: each end vaults over its planted leg.
    const wf = wave(ph, 0.25 + mid - 0.07, 2), wh = wave(ph, mid + 0.07, 2);
    // Trot: sinks onto the pair and springs off it.
    const tb = 0.5 - load(ph, mid * 0.9, 2);
    // Gallop: hindquarters take the landing, the forehand follows, then flight.
    const G2 = K.bound ? BOUND : LAND[2], hc = (G2[2] + G2[3]) / 2 + mid, fc = (G2[0] + G2[1]) / 2 + mid, fly = (G2[0] + duty + 1) / 2;
    const gh = load(ph, hc), gf = load(ph, fc), air = wave(ph, fly);
    const W = T.quadWalkBob * bounce, R = T.quadTrotBob * bounce, Gb = T.quadGallopBob * bounce;
    let front = mix(wf * W, tb * R * 2, air * Gb * 0.7 - gf * Gb * 0.8 + gh * Gb * 0.4);
    let hind = mix(wh * W * 1.2, tb * R * 1.8, air * Gb * 0.7 - gh * Gb * 0.8 + gf * Gb * 0.35);
    if (way.limp) { const l = load(ph, 0.75 + mid * 0.6); front += l * 0.05; }
    front *= amp; hind *= amp;
    const crouch = mix(0.035, 0.07, 0.1) * amp;
    v[C.hy] += (front + hind) / 2 - crouch;
    v[C.pitch] += Math.atan2(hind - front, this.span) + mix(0, 0.01, 0.03) * amp;
    v[C.pivot] = 0;
    // The back rounds as the legs gather and stretches as they reach.
    const flex = (wave(ph, fly + 0.05) * T.quadFlexRad * (K.bound ? 1.6 : 1) + 0.04) * b * amp + (0.5 - tb) * 0.03 * a * (1 - b) * amp;
    this.arch(v, flex);
    // Side to side over the supporting legs.
    const side = wave(ph, mid);   // +1 over the left hind
    const wk = (1 - a) * amp;
    v[C.hx] = side * 0.025 * sway * wk;
    v[C.roll] += side * 0.035 * sway * wk + wave(ph, mid, 1) * 0.015 * a * (1 - b) * amp;
    v[C.side] -= side * 0.05 * sway * wk;
    v[C.twist] += wave(ph, 0.25 + mid * 0.5) * 0.06 * sway * wk + wave(ph, mid) * 0.04 * a * (1 - b) * amp;
    v[C.yaw] += -wave(ph, 0.1) * 0.025 * sway * wk;

    // ---- head and neck
    const N = T.quadNodRad * nodK * amp;
    // Walking, the head drops as each foreleg takes weight. Galloping, it pumps with the stride.
    const wn = wave(ph, 0.25 + mid * 0.7, 2), tn = wave(ph, mid * 1.3, 2), gn = wave(ph, fc + 0.04);
    const carry = mix(0.08, 0.04, 0.28) + K.neck + (mood.neck || 0);
    const pump = mix(wn * N, tn * N * 0.45, gn * N * 1.5);
    v[C.npitch] += carry * amp + pump - (b * Math.atan2(hind - front, this.span)) * 0.3;
    v[C.nod] += K.chin * amp - pump * 0.35 - b * 0.18 * amp + (way.limp ? -load(ph, 0.75 + mid * 0.6) * 0.2 : 0);
    v[C.nyaw] += wave(ph, 0.3) * 0.04 * sway * wk;
    v[C.tilt] += wave(ph, 0.35) * 0.03 * sway * (1 - b) * amp;
    v[C.level] = lerp(v[C.level], mix(0.5, 0.7, 0.55), amp);

    // ---- ears and tail
    v[C.earBack] += (b * 0.45 + (mood.back || 0)) * amp; v[C.earDown] += (mood.ears || 0) * amp;
    v[C.tailUp] += (mix(0, 0.2, 0.4) + K.tail + (mood.tail || 0)) * amp + wave(ph, fly + 0.15) * 0.2 * b * amp;
    v[C.tail] += wave(ph, mid + 0.12) * T.quadTailRad * sway * (1 - b * 0.6) * amp;
    if (mood.wag || K.wag) v[C.tail] += sin(this.D.life.t * (K.wag ? 16 : 9)) * 0.25 * amp;
  }

  // Round the back about its middle.
  arch(v, x) {
    if (!x) return;
    v[C.bend] += x; v[C.pitch] -= x * 0.5; v[C.hy] += x * this.span * 0.12;
  }

  // ------------------------------------------------------------ starts, stops and turns
  sense(dt, L, a, want, fresh) {
    const F = this.F, K = this.kind, S = this.sp, n = Math.max((a.speed || 0) / (L.sc || 1), 0) / F.leg;
    const hz = (this.hz = T.settleHz / Math.sqrt(this.k * K.weight));
    this.since += dt; this.pivot -= dt; this.settle -= dt;
    // Bodies carried along without a stated speed keep going while they travel.
    if ((a.speed || 0) >= 0.05) this.told = true; else if (!want) this.told = false;
    const go = !!want && (n > T.moveStartFrac || ((a.speed || 0) < 0.05 && (!this.told || L.raw > F.leg * 0.5)));
    if (fresh) { this.was = go; this.peak = n; this.since = 9; return go; }
    if (go && !this.was) {
      this.since = 0; this.peak = n; this.settle = 0; this.pending = true;
      this.mood = (a.faceW ?? 1) > 0.5 ? MOOD_OF[a.face] || null : null;
      // Lead off with a hind hoof.
      if (this.D.moving < 0.3) { this.last ^= 1; this.ph = frac((this.last ? 0.5 : 0) + this.duty + 0.02); }
    } else if (!go && this.was) {
      const k = clamp(this.peak / 7, 0.3, 1.3) * T.quadWeight;
      if (this.since > 0.25) {
        // Sit back on the haunches, then rock forward and settle.
        S.pitch.kick(-T.quadStopRad * 1.3 * k, hz); S.dip.kick(T.quadStopDip * 1.2 * k, hz * 1.2); S.surge.kick(0.1 * k, hz);
        S.neck.kick(0.25 * k, hz * 0.9); S.ear.kick(-0.5 * k, 3); S.tailV.kick(0.3 * k, 2);
      }
      this.settle = 1.4; this.since = 0; this.peak = 0; this.pending = false;
    } else if (go) {
      this.peak = Math.max(n, damp(this.peak, n, 2.5, dt));
      if (Math.abs(L.dyaw || 0) / Math.max(dt, 1e-3) > T.pivotRadps && this.peak > 3 && this.pivot <= 0 && this.since > 0.2) {
        this.pivot = 0.6; S.dip.kick(T.quadStopDip, hz * 1.2); S.pitch.kick(-T.quadStopRad * 0.7, hz); S.roll.kick(Math.sign(L.dyaw) * 0.12, hz);
        for (const f of this.f) if (f.lock) this.release(f);
      }
    }
    if (this.pending && (this.since > 0.05 || a.trip)) {
      this.pending = false;
      const goal = (a.trip?.speed || 0) / (L.sc || 1) / F.leg || n * 1.6, k = clamp(goal / 6, 0.4, 1.2) * T.quadWeight;
      // Gather, then drive off the hind legs.
      S.dip.kick(T.quadStopDip * 0.6 * k, hz * 1.3); S.pitch.kick((goal > 5 ? -0.6 : 0.4) * T.quadStopRad * k, hz);
      S.surge.kick(-0.06 * k, hz); S.neck.kick(0.12 * k, hz * 0.9); S.ear.kick(0.4 * k, 3);
    }
    this.was = go;
    // The hindquarters come round after the forehand.
    if (!go || this.since < 0.4) this.lag = clamp(this.lag - (L.dyaw || 0) * T.turnLagShare, -0.6, 0.6);
    this.lag = damp(this.lag, 0, T.turnLagRate * 0.8 / Math.sqrt(this.k), dt);
    S.pitch.step(0, hz, 0.5, dt); S.dip.step(0, hz * 1.2, 0.55, dt); S.surge.step(0, hz, 0.55, dt); S.roll.step(0, hz, 0.5, dt);
    S.neck.step(0, hz * 0.9, 0.4, dt);
    return go;
  }

  overlay(v, w, L) {
    if (w <= 0.01) return;
    const S = this.sp, F = this.F, m = this.D.moving * w;
    const p = clamp(S.pitch.x, -0.35, 0.35) * w, d = clamp(S.dip.x, -0.08, 0.3) * w;
    v[C.pitch] += p; v[C.hy] -= d + Math.abs(p) * this.span * 0.3; v[C.hz] += clamp(S.surge.x, -0.2, 0.2) * w; v[C.roll] += S.roll.x * w;
    v[C.npitch] += clamp(S.neck.x, -0.5, 0.5) * w; v[C.nod] += clamp(S.neck.x, -0.5, 0.5) * 0.4 * w;
    const lag = this.lag * w;
    v[C.yaw] += lag * 0.6; v[C.twist] -= lag * 0.6; v[C.nyaw] -= lag * 0.5;
    // Lean into turns and bends, and into changes of pace.
    const bank = clamp(L.turn * T.turnLeanPerRadps * 1.3 * clamp(L.speed / (F.leg * 5)), -T.maxTurnLeanRad, T.maxTurnLeanRad) * m;
    v[C.roll] += bank; v[C.tilt] -= bank * 0.4;
    const bendIn = clamp(L.turn * 0.12, -0.45, 0.45) * m; v[C.twist] += bendIn; v[C.nyaw] += bendIn * 0.7; v[C.yaw] -= bendIn * 0.4;
    const acc = clamp(L.accel * T.leanPerAccel, -0.15, 0.15) * m;
    v[C.pitch] -= acc * 0.5; v[C.npitch] += acc;
  }

  // ------------------------------------------------------------ follow-through
  // Neck, ears and tail lag behind the body that carries them.
  follow(dt, v, L, fresh, w = 1) {
    const S = this.sp, K = this.kind, F = this.F;
    const y = v[C.hy] - (v[C.pitch] + v[C.bend] * 0.5) * this.span * 0.5 - v[C.npitch] * 0.3, x = v[C.hx] + v[C.roll] * 0.5 + (v[C.nyaw] + v[C.turn] + v[C.yaw]) * 0.3 + v[C.tilt] * 0.3;
    const yb = v[C.hy] + v[C.pitch] * this.span * 0.5, xb = v[C.hx] - v[C.yaw] * 0.4;
    if (fresh || !this.seen || dt > 0.2) { this.seen = true; this.py = y; this.px = x; this.pyb = yb; this.pxb = xb; this.vy = this.vx = this.vyb = this.vxb = 0; S.tail.x = S.tail2.x = v[C.tail]; S.nod.x = v[C.npitch]; return; }
    if (dt <= 0) { this.lay(v, w); return; }
    const rate = (now, was) => clamp((now - was) / dt, -6, 6);
    const vy = damp(this.vy, rate(y, this.py), 30, dt), vx = damp(this.vx, rate(x, this.px), 30, dt), vyb = damp(this.vyb, rate(yb, this.pyb), 30, dt), vxb = damp(this.vxb, rate(xb, this.pxb), 30, dt);
    this.py = y; this.px = x; this.pyb = yb; this.pxb = xb;
    const g = K.flop * T.quadFlop, q = 1 / Math.sqrt(this.k);
    // A change in speed throws the loose parts the other way.
    S.ear.v += clamp(vy - this.vy, -2, 2) * 5 * g; S.earS.v += clamp(vx - this.vx, -2, 2) * 5 * g;
    S.tailV.v -= clamp(vyb - this.vyb, -2, 2) * 4 * g;
    S.tail.v -= clamp(vxb - this.vxb, -2, 2) * 5 * g;
    this.vy = vy; this.vx = vx; this.vyb = vyb; this.vxb = vxb;
    S.ear.step(0, 3.4 * q, 0.3, dt); S.earS.step(0, 3 * q, 0.3, dt); S.tailV.step(0, 2.6 * q, 0.35, dt);
    S.tail.step(v[C.tail] - clamp(L.turn * 0.1, -0.4, 0.4), 3.6 * q, 0.55, dt); S.tail2.step(S.tail.x, 3 * q, 0.4, dt);
    S.nod.step(v[C.npitch], 5 * q, 0.5, dt);
    for (const s of [S.ear, S.earS, S.tailV]) { s.x = clamp(s.x, -0.8, 0.8); s.v = clamp(s.v, -30, 30); }
    this.lay(v, w);
  }
  lay(v, w) {
    const S = this.sp, F = this.F;
    v[C.earBack] += clamp(S.ear.x, -0.6, 0.6) * 0.6 * w; v[C.earDown] += clamp(S.ear.x, -0.6, 0.6) * 0.5 * w;
    const e = clamp(S.earS.x, -0.6, 0.6) * 0.6 * w; v[C.earL] += e; v[C.earR] -= e;
    v[C.nod] += clamp(S.nod.x - v[C.npitch], -0.3, 0.3) * 0.6 * w;
    v[C.tail] = lerp(v[C.tail], clamp(S.tail.x, -1.5, 1.5), w); v[C.tailUp] += clamp(S.tailV.x, -0.4, 0.4) * 0.5 * w;
    F.tailLag = clamp(S.tail2.x - S.tail.x, -0.8, 0.8) * w;
  }

  // ------------------------------------------------------------ planted hooves
  release(f) { f.ox = f.cx || 0; f.oz = f.cz || 0; f.oy = f.cy || 0; f.lock = false; f.t = -1; f.rel = 1; }

  // mode: 'walk', 'stand' or null.
  plant(dt, v, root, yaw, sc, mode, fresh) {
    const F = this.F, L = F.leg;
    if (!mode || !T.on.steps) {
      if (this.on) for (const f of this.f) { if (f.lock || f.t >= 0) this.release(f); f.held = false; }
      this.on = false; this.mode = null;
      // Let go gently.
      for (let i = 0; i < 4; i++) { const f = this.f[i]; if (f.rel > 0 && !fresh) { f.rel = Math.max(0, f.rel - dt / T.releaseSec); const r = smooth(f.rel), o = Q0 + i * QN; v[o] += (F.legs[i].s * f.ox * r) / L; v[o + 2] += (f.oz * r) / L; } else f.rel = 0; }
      return;
    }
    const c = cos(yaw), s = sin(yaw), rx = root.x, rz = root.z;
    const wx = (x, z) => rx + (x * c + z * s) * sc, wz = (x, z) => rz + (-x * s + z * c) * sc;
    const lx = (x, z) => ((x - rx) * c - (z - rz) * s) / sc, lz = (x, z) => ((x - rx) * s + (z - rz) * c) / sc;
    const first = fresh || !this.on, prev = this.mode; this.on = true; this.mode = mode;
    const err = this.err ||= [0, 0, 0, 0];
    let busy = 0;
    for (let i = 0; i < 4; i++) {
      const f = this.f[i], g = F.legs[i], o = Q0 + i * QN;
      const x = (f.tx = g.rest.x + g.s * v[o] * L), y = (f.ty = v[o + 1] * L), z = (f.tz = g.rest.z + v[o + 2] * L);
      if (first) { f.x = wx(x, z); f.z = wz(x, z); f.lock = mode === 'stand'; f.held = false; f.t = -1; f.rel = 0; f.mx = x; f.my = y; f.mz = z; f.cx = f.cz = f.cy = 0; f.air = 0; f.free = false; }
      err[i] = 0;
      if (mode !== 'stand') continue;
      if (prev === 'walk' && !first) { f.x = wx(f.mx, f.mz); f.z = wz(f.mx, f.mz); f.rel = 0; f.t = -1; f.lock = true; f.air = Math.max(0, f.my); f.free = false; }
      // A hoof the pose lifts goes where it is told.
      if ((y > L * 0.04 && this.D.moving < 0.1) || v[o + QL.free] > 0.05) { f.free = true; f.t = -1; f.lock = false; continue; }
      if (f.free) { f.free = false; f.x = wx(x, z); f.z = wz(x, z); f.lock = true; f.air = 0; }
      if (f.t >= 0) { busy |= 1 << i; continue; }
      const e = Math.hypot(lx(f.x, f.z) - x, lz(f.x, f.z) - z);
      if (e > L * 1.6) { f.x = wx(x, z); f.z = wz(x, z); f.air = 0; continue; }
      err[i] = e / L + (f.air > L * 0.06 ? 1 : 0);
    }
    let pick = -1;
    if (mode === 'stand') {
      const lim = this.settle > 0 ? T.stepSettleFrac : T.stepAfterFrac;
      for (let i = 0; i < 4; i++) {
        if (err[i] <= lim || (pick >= 0 && err[i] <= err[pick])) continue;
        // Only a diagonal partner may be in the air at the same time.
        if (busy && busy !== 1 << (3 - i)) continue;
        if (busy && err[i] < lim * 1.5) continue;
        pick = i;
      }
    }
    let shift = 0;
    for (let i = 0; i < 4; i++) {
      const f = this.f[i], g = F.legs[i], o = Q0 + i * QN, x = f.tx, y = f.ty, z = f.tz;
      let ox = x, oy = y, oz = z;
      if (mode === 'walk') {
        const q = this.u[i], down = q < this.duty * 0.9 && q > 0.005;
        if (prev === 'stand' && !first) {
          f.cx = f.mx - x; f.cz = f.mz - z; f.cy = f.my - y; this.release(f); f.held = false;
          // Hooves already down stay down until their turn to step.
          if (down) { f.x = wx(f.mx, f.mz); f.z = wz(f.mx, f.mz); f.lock = f.held = true; f.rel = 0; }
        }
        if (down && !f.lock && !f.held) { const r = smooth(f.rel); f.x = wx(x + f.ox * r, z + f.oz * r); f.z = wz(x + f.ox * r, z + f.oz * r); f.lock = f.held = true; f.rel = 0; }
        if (!down) { f.held = false; if (f.lock) this.release(f); }
        if (f.lock) {
          let ex = lx(f.x, f.z) - x, ez = lz(f.x, f.z) - z; const e = Math.hypot(ex, ez), max = L * T.lockSlipFrac * 1.3 * clamp(this.since / 0.5, 0.5, 1);
          if (e > max) { ex *= max / e; ez *= max / e; f.x = wx(x + ex, z + ez); f.z = wz(x + ex, z + ez); }
          ox = x + ex; oz = z + ez;
        }
      } else if (!f.free) {
        f.held = false;
        if (i === pick) {
          f.lock = false; f.t = 0; f.fy = f.air; f.air = 0; f.wx = f.x; f.wz = f.z;
          const d = Math.min(1, err[i] * 1.5);
          f.dur = lerp(T.stepSec[0], T.stepSec[1], d) * Math.sqrt(this.k) * (this.settle > 0 ? 0.8 : 1); f.lift = L * lerp(0.06, 0.16, d);
        }
        if (f.t >= 0) {
          f.t = Math.min(1, f.t + dt / f.dur);
          const e = smooth(f.t), arc = sin(Math.PI * f.t);
          ox = lerp(lx(f.wx, f.wz), x, e); oz = lerp(lz(f.wx, f.wz), z, e); oy = (this.D.moving < 0.1 ? y : 0) + arc * f.lift * (f.fy > f.lift ? 0.3 : 1) + f.fy * (1 - f.t) ** 2;
          v[o + QL.fold] = Math.max(v[o + QL.fold] * e, arc * 0.5); v[o + QL.toe] *= e;
          shift += -g.s * arc;
          if (f.t >= 1) { f.t = -1; f.lock = true; f.x = wx(x, z); f.z = wz(x, z); }
        } else {
          ox = lx(f.x, f.z); oz = lz(f.x, f.z);
          if (this.settle > 0 || f.air > 0) { f.air = Math.max(0, f.air - (dt * L * 4)); oy = (this.D.moving < 0.1 ? y : 0) + f.air; v[o + QL.fold] = Math.min(v[o + QL.fold], f.air / L * 2); v[o + QL.toe] *= 0.3; }
        }
      }
      if (f.rel > 0) { f.rel = Math.max(0, f.rel - dt / T.releaseSec); const r = smooth(f.rel); ox += f.ox * r; oz += f.oz * r; oy += f.oy * r; }
      else f.ox = f.oz = f.oy = 0;
      f.cx = ox - x; f.cz = oz - z; f.cy = oy - y;
      f.mx = ox; f.my = oy; f.mz = oz;
      v[o] = (g.s * (ox - g.rest.x)) / L; v[o + 1] = Math.max(0, oy) / L; v[o + 2] = (oz - g.rest.z) / L;
    }
    this.shift = damp(this.shift, shift, 12, dt);
    v[C.hx] += this.shift * 0.025; v[C.roll] += this.shift * 0.02;
  }

  // Lower whichever end of the body is too high for its planted hooves to reach.
  ground(dt, v, w, fresh) {
    const F = this.F, L = F.leg, need = [0, 0];
    if (w > 0.01) {
      F.place(v);
      for (let i = 0; i < 4; i++) {
        const g = F.legs[i], o = Q0 + i * QN;
        if (v[o + QL.free] > 0.1) continue;
        const up = v[o + 1], hold = 1 - smooth(up / 0.12); if (hold <= 0) continue;
        const p = F.carry(this.tp ||= F.hip.clone(), g.top.x, g.top.y, g.top.z);
        const dx = g.rest.x + g.s * v[o] * L - p.x, dz = g.rest.z + v[o + 2] * L - p.z, dy = p.y - (g.rest.y + (g.lift || 0));
        const max = g.span0 * (g.front ? 1.03 : 1.05), h2 = dx * dx + dz * dz;
        const over = dy - Math.sqrt(Math.max(max * max * 0.25, max * max - h2));
        const e = i < 2 ? 0 : 1; need[e] = Math.max(need[e], Math.min(over, L * 0.22) * hold * w);
      }
    }
    for (let e = 0; e < 2; e++) this.drop[e] = fresh ? need[e] : damp(this.drop[e], need[e], need[e] > this.drop[e] ? 30 : 10, dt);
    const [f, b] = this.drop;
    if (f + b < 1e-5) return;
    v[C.hy] -= (f + b) / 2 / L; v[C.pitch] += Math.atan2((f - b) / L, this.span);
  }
}
