// Procedural walking and running for bipeds.
import { clamp, lerp, smooth } from '../../../../../games/shrek-2/core/math.js';
import { C, G, legAt } from './body.js';
import { ANIM as T } from './tuning.js';
import { TAU, sin, cos, frac } from './pose.js';

// Variations on the basic gait.
export const GAITS = {
  walk: {},
  sneak: { drop: 0.22, lean: 0.35, lift: 1.8, stride: 0.8, arms: 0, duty: 0.68 },
  tiptoe: { drop: -0.0, lean: 0.12, lift: 2.6, stride: 0.75, arms: 0, toe: 0.7, bounce: 1.6 },
  strut: { lean: -0.1, sway: 1.8, swing: 1.4, twist: 1.6, lift: 1.3, stride: 1.05 },
  skip: { bounce: 3, lift: 1.8, swing: 1.5, run: 0.6, stride: 1.1 },
  limp: { limp: 1, stride: 0.75, lean: 0.12, sway: 1.5 },
  crouch_walk: { drop: 0.36, lean: 0.4, lift: 1.1, stride: 0.75, arms: 0.3 },
  march: { lift: 1.8, swing: 1.3, lean: -0.04 },
  panic: { run: 1, lift: 1.4, arms: 0, cadence: 1.15 },
  carry: { swing: 0, twist: 0.3, lean: -0.06, stride: 0.9 },
  push: { lean: 0.3, drop: 0.1, stride: 0.8, twist: 0.2, arms: 0 },
};
// Nominal speeds in leg lengths per second, for gaits played on the spot.
export const NOMINAL = { walk: 1.9, jog: 4.2, run: 6.5, sprint: 9, sneak: 1.3, tiptoe: 1.2, strut: 1.7, skip: 3, limp: 1.1, crouch_walk: 1.5 };

export class Gait {
  constructor(B, st) { this.B = B; this.st = st; this.ph = 0; this.run = 0; this.cycle = 1; this.duty = 0.6; this.v = 0; }

  // Advance by dt at `speed` m/s (model scale).
  advance(dt, speed, g = GAITS.walk) {
    const B = this.B, st = this.st, L = B.leg, n = speed / L;
    // Stylised short legs are judged against a longer notional leg.
    const Ln = Math.max(L, B.H * 0.42), fr = (speed * speed) / (9.8 * Ln);
    let run = g.run ?? smooth((fr - T.runAtFroude * 0.6) / (T.runAtFroude * 1.2));
    this.run = run; this.v = speed;
    const sprint = smooth((fr - 2) / 3);
    let duty = g.duty ?? lerp(lerp(T.walkDuty, T.runDuty, run), T.sprintDuty, sprint);
    const reach = L * lerp(T.walkReachFrac, T.runReachFrac, run) * st.stride * (g.stride || 1);
    // Cadence rises with speed; the planted sweep is capped by leg length.
    const scale = Math.sqrt(clamp(Ln / 0.85, 0.08, 12));
    let cyc = lerp(1.05, 0.62, run) * lerp(1, 0.85, sprint) * Math.pow(scale, 0.75) / (st.cadence * (g.cadence || 1));
    cyc *= lerp(1.25, 1, smooth(n / 1.5));
    if (speed > 1e-4) {
      // Keep the sweep within reach: shorten contact first, then quicken.
      const sweep = (speed * cyc * duty);
      if (sweep > reach) { duty = Math.max(lerp(0.5, 0.16, run), reach / (speed * cyc)); if (speed * cyc * duty > reach) cyc = Math.max(T.minCycleSec * Math.min(1, scale * 1.6), reach / (speed * duty)); }
      else if (run < 0.5) cyc = Math.min(cyc * 1.15, Math.max(cyc * 0.8, (reach / (speed * duty)) * 0.9 + cyc * 0.3));
    }
    cyc = clamp(cyc, T.minCycleSec * 0.8, T.maxCycleSec * Math.max(1, scale));
    this.cycle = cyc; this.duty = duty; this.sweep = Math.min(speed * cyc * duty, L * 1.5);
    this.ph = frac(this.ph + dt / cyc);
  }

  // Write the gait over P. dx, dz: direction of travel in model space. amt 0..1.
  apply(P, dx, dz, g = GAITS.walk, arms = true) {
    const B = this.B, st = this.st, v = P.v, L = B.leg, run = this.run, ph = this.ph, duty = this.duty;
    const back = dz < -0.3 ? -1 : 1, side = Math.abs(dx);
    const sweep = this.sweep * lerp(1, 0.6, side);
    const lift = L * lerp(T.walkLiftFrac, T.runLiftFrac, run) * (g.lift || 1) * lerp(0.8, 1.15, clamp(st.bounce - 0.5));
    const amp = clamp(this.v / (L * 1.5));
    for (let k = 0; k < 2; k++) {
      const s = k ? -1 : 1, u = frac(ph + k * 0.5), o = legAt(s);
      let along, up = 0, pitch = 0, toe = 0;
      const weak = g.limp && k ? 0.5 : 1;
      if (u < duty) {
        const w = u / duty; along = (0.5 - w) * sweep;
        // heel strike to toe off
        pitch = (w < 0.2 ? lerp(-0.25, 0, w / 0.2) : w > 0.6 ? lerp(0, 0.6, (w - 0.6) / 0.4) : 0) * back * amp;
        if (pitch > 0) { up = Math.sin(pitch) * B.toe.z * 0.9; toe = pitch; }
        if (g.toe) { pitch = g.toe; up = Math.sin(pitch) * B.toe.z; toe = pitch; }
      } else {
        const w = (u - duty) / (1 - duty), e = w * w * (3 - 2 * w);
        // Running feet trail, kick up behind, then drive through.
        const lag = lerp(e, smooth((w - 0.12) / 0.8), run);
        along = (lag - 0.5) * sweep - run * 0.12 * L * sin(Math.PI * clamp(w * 1.6)) * back;
        up = lift * weak * Math.pow(sin(Math.PI * Math.pow(w, lerp(0.9, 0.7, run))), 1.2) * Math.max(0.35, amp);
        pitch = lerp(0.6, -0.25, smooth(w * 1.1)) * back * amp + (g.toe || 0) * 0.6;
        up += Math.max(0, sin(pitch)) * B.toe.z * (1 - w);
      }
      const wide = (st.wide + 0.02 - run * 0.03) * L;
      const bias = -run * 0.08 * L;
      v[o + G.x] = s * (B.ankle.x + wide) + dx * (along + bias);
      v[o + G.y] = B.ankle.y + up;
      v[o + G.z] = B.ankle.z + dz * (along + bias);
      v[o + G.kx] = s * (0.12 + st.wide); v[o + G.ky] = 0.1; v[o + G.kz] = 1;
      v[o + G.pitch] = pitch; v[o + G.yaw] = s * 0.08; v[o + G.roll] = 0; v[o + G.toe] = toe; v[o + G.free] = 0;
    }
    // Body. Left foot lands at ph = 0.
    const c2 = cos(TAU * 2 * (ph - duty / 2)), c1 = cos(TAU * (ph - duty / 2)), s1 = cos(TAU * ph);
    const bob = L * lerp(T.walkBobFrac, T.runBobFrac, run) * st.bounce * (g.bounce || 1) * amp;
    // Walking vaults over the planted leg; running sinks into it.
    v[C.hy] = lerp(c2, -c2, run) * bob - L * (lerp(0.04, 0.1, run) * amp + (g.drop || 0)) - (g.limp ? L * 0.06 * Math.max(0, -c1) : 0);
    v[C.hx] = c1 * L * 0.035 * st.sway * (g.sway || 1) * (1 - run * 0.6) * amp;
    v[C.hz] = 0;
    const tw = (g.twist || 1) * amp * (1 - side * 0.7);
    v[C.hipTwist] = -s1 * T.hipTwistRad * tw * back; v[C.hipTilt] = -c1 * 0.05 * st.sway * amp;
    v[C.twist] = s1 * T.chestTwistRad * tw * lerp(0.7, 1.2, run) * back;
    v[C.lean] = c1 * 0.035 * st.sway * (g.sway || 1) * amp + (g.limp ? 0.08 * c1 : 0);
    v[C.bend] = st.stoop + (g.lean || 0) + (T.runLeanRad * run + 0.04) * amp * Math.max(0, dz) + c2 * 0.02 * run;
    v[C.nod] = st.chin + c2 * 0.025 * run * amp; v[C.turn] = 0; v[C.tilt] = -c1 * 0.02 * st.sway;
    v[C.plant] = 1;
    if (arms && g.arms !== 0) {
      const sw = lerp(T.walkArmSwing, T.runArmSwing, run) * st.swing * (g.swing || 1) * (g.arms ?? 1) * amp * (1 - side * 0.6);
      for (let k = 0; k < 2; k++) {
        const s = k ? -1 : 1, f = -s * cos(TAU * ph - 0.25) * back;   // opposite the leg
        if (run < 0.02) { P.hang(s, f * sw, st.out); continue; }
        const o = B.hangOut + st.out;
        const wx = o, wy = -Math.sqrt(Math.max(0.2, 0.86 - o * o - (f * sw) ** 2)), wz = f * sw + 0.04;
        const rx = o * 0.8 + 0.02 - Math.max(0, f) * 0.12, ry = -0.5 + 0.16 * f + 0.05, rz = 0.12 + f * sw;
        P.arm(s, lerp(wx, rx, run), lerp(wy, ry, run), lerp(wz, rz, run));
        P.elbow(s, 0.3, lerp(0, -0.3, run), -1); P.loose(s); P.grip(s, lerp(0.3, 0.75, run));
      }
    }
    return P;
  }
}
