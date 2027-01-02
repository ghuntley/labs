// Walking and running for bipeds: captured cycles fitted to each body and speed, with a procedural fallback.
import { clamp, lerp, smooth } from '../../../../../games/shrek-2/core/math.js';
import { C, G, legAt } from './body.js';
import { clip, at, frameBuf, fitTrunk, fitArm, meanOf, M, MG, MA0, MAN, MG0, MGN, MSIZE } from './motion.js';
import { ANIM as T } from './tuning.js';
import { TAU, sin, cos, frac } from './pose.js';

// Variations on the basic gait.
export const GAITS = {
  walk: {},
  sneak: { drop: 0.22, lean: 0.35, lift: 1.8, stride: 0.8, arms: 0, duty: 0.68, clip: 'g_sneak' },
  tiptoe: { drop: -0.0, lean: 0.12, lift: 2.6, stride: 0.75, arms: 0, toe: 0.7, bounce: 1.6, clip: 'g_tiptoe' },
  strut: { lean: -0.1, sway: 1.8, swing: 1.4, twist: 1.6, lift: 1.3, stride: 1.05, clip: 'g_strut', only: 'walk' },
  skip: { bounce: 3, lift: 1.8, swing: 1.5, run: 0.6, stride: 1.1, clip: 'g_skip' },
  limp: { limp: 1, stride: 0.75, lean: 0.12, sway: 1.5, clip: 'g_limp' },
  crouch_walk: { drop: 0.36, lean: 0.4, lift: 1.1, stride: 0.75, arms: 0.3, clip: 'g_crouch' },
  march: { lift: 1.8, swing: 1.3, lean: -0.04, clip: 'g_march' },
  panic: { run: 1, lift: 1.4, arms: 0, cadence: 1.15, clip: 'g_panic' },
  carry: { swing: 0, twist: 0.3, lean: -0.06, stride: 0.9, clip: 'g_carry', only: 'walk' },
  push: { lean: 0.3, drop: 0.1, stride: 0.8, twist: 0.2, arms: 0, clip: 'g_push' },
  sad: { lean: 0.15, stride: 0.85, swing: 0.6, clip: 'g_sad', only: 'walk' },
  angry: { lean: 0.12, swing: 1.3, clip: 'g_angry', only: 'walk' },
  happy: { bounce: 1.6, swing: 1.3, clip: 'g_happy', only: 'walk' },
};
const fA = frameBuf(), fB = frameBuf(), fC = frameBuf(), fL = frameBuf();
// Sample a cycle at phase u, stretching each leg's stance to `duty`.
function cycleAt(c, u, duty, out) {
  at(c, u * c.dur, out);
  if (Math.abs(duty - c.duty) < 0.01) return out;
  for (let k = 0; k < 2; k++) {
    const w = frac(u - k * 0.5), t = w < duty ? (w / duty) * c.duty : c.duty + ((w - duty) / (1 - duty)) * (1 - c.duty);
    at(c, frac(t + k * 0.5) * c.dur, fL);
    const g = MG0 + k * MGN; for (let i = 0; i < MGN; i++) out[g + i] = fL[g + i];
  }
  return out;
}
// Nominal speeds in leg lengths per second, for gaits played on the spot.
export const NOMINAL = { walk: 1.9, jog: 4.2, run: 6.5, sprint: 9, sneak: 1.3, tiptoe: 1.2, strut: 1.7, skip: 3, limp: 1.1, crouch_walk: 1.5 };

export class Gait {
  constructor(B, st) { this.B = B; this.st = st; this.ph = 0; this.run = 0; this.cycle = 1; this.duty = 0.6; this.v = 0; this.sweep = 0; this.ca = this.cb = null; this.cw = 0; this.mood = null; }

  // Choose the captured cycles for this speed.
  pick(g, run, sprint) {
    const set = this.st.gait || 'man', own = n => clip(`g_${set}_${n}`) || clip(`g_man_${n}`);
    let W = own('walk'), Rn = own('run'); const Sp = own('sprint');
    this.ca = null; if (!W || !Rn) return false;
    if (!g.clip && this.mood) g = GAITS[this.mood] || g;
    const sp = g.clip && clip(g.clip);
    if (sp) { if (g.only === 'walk') W = sp; else { this.ca = this.cb = sp; this.cw = 0; return true; } }
    if (run < 0.999 || !Sp) { this.ca = W; this.cb = Rn; this.cw = run; } else { this.ca = Rn; this.cb = Sp; this.cw = sprint; }
    return true;
  }

  // Advance by dt at `speed` m/s (model scale).
  advance(dt, speed, g = GAITS.walk) {
    const B = this.B, st = this.st, L = B.leg, n = speed / L;
    // Stylised short legs are judged against a longer notional leg.
    const Ln = Math.max(L, B.H * 0.42), big = B.H > 3 ? B.H / 2.2 : 1, fr = ((speed / big) ** 2) / (9.8 * (Ln / big));
    let run = g.run ?? smooth((fr - T.runAtFroude * 0.6) / (T.runAtFroude * 1.2));
    this.run = run; this.v = speed;
    const sprint = smooth((fr - 2) / 3);
    if (this.pick(g, run, sprint)) {
      const a = this.ca, b = this.cb, w = this.cw, scale = Math.sqrt(clamp(Ln / 0.85, 0.08, 12));
      let duty = lerp(a.duty, b.duty, w);
      const native = lerp(a.cycle, b.cycle, w), nat = lerp(a.sweep, b.sweep, w);
      // Short legs take relatively longer, quicker steps.
      const stretch = (1 + B.short * T.shortStrideGain) * (B.skirt ? lerp(0.95, 0.8, run) : 1);
      let cyc = clamp(native, lerp(0.85, 0.55, run), lerp(1.35, 0.85, run)) * Math.pow(scale, 0.75) / (lerp(1, st.cadence, 0.6) * (g.cadence || 1));
      const reach = L * clamp(nat * 1.25, lerp(0.8, 0.95, run), lerp(1.0, 1.15, run)) * lerp(1, st.stride, 0.6) * (g.stride || 1) * stretch;
      if (speed > 1e-4) {
        // Match the stride to the speed: lengthen it first, then quicken.
        const want = (reach * lerp(0.95, 0.95, run)) / (speed * duty);
        cyc = clamp(lerp(cyc, want, 0.5), cyc * 0.75, cyc * 1.35);
        if (speed * cyc * duty > reach) { duty = Math.max(lerp(0.5, 0.18, run), Math.min(duty, reach / (speed * cyc))); if (speed * cyc * duty > reach) cyc = Math.max(T.minCycleSec * Math.min(1, scale * 1.6), reach / (speed * duty)); }
      }
      cyc = clamp(cyc, T.minCycleSec * 0.8, T.maxCycleSec * Math.max(1, scale));
      this.cycle = cyc; this.duty = duty; this.sweep = Math.min(speed * cyc * duty, L * 1.5 * stretch);
      this.ph = frac(this.ph + dt / cyc);
      return;
    }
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
    if (this.ca) return this.captured(P, dx, dz, g, arms);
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

  captured(P, dx, dz, g, arms) {
    const B = this.B, st = this.st, v = P.v, L = B.leg, run = this.run, ph = this.ph, duty = this.duty, a = this.ca, b = this.cb, w = this.cw;
    const side = Math.abs(dx), back = clamp(-dz * 1.5);
    // Walking backward plays the cycle in reverse.
    const u = back > 0.5 ? frac(duty - ph) : ph;
    let m = cycleAt(w > 0.999 ? b : a, u, duty, fA);
    if (w > 0.001 && w < 0.999) { cycleAt(b, u, duty, fB); for (let i = 0; i < MSIZE; i++) fA[i] += (fB[i] - fA[i]) * w; }
    const sweep = this.sweep * lerp(1, 0.6, side), amp = clamp(this.v / (L * 1.5));
    const bias = lerp(a.bias, b.bias, w) * L * 0.7 - run * T.runBiasFrac * sweep, width = clamp(lerp(a.width, b.width, w), -0.06, 0.2);
    const lift = (g.clip ? 1 : lerp(0.85, 1.2, clamp(st.bounce - 0.5))) * Math.max(0.35, amp) * (B.skirt ? lerp(0.8, T.skirtLift, run) : 1) * (1 - B.short * 0.25);
    const wide = (st.wide + width * 0.8) * L;
    for (let k = 0; k < 2; k++) {
      const s = k ? -1 : 1, o = legAt(s), c = MG0 + k * MGN, q = frac(ph - k * 0.5);
      let al = q < duty ? (0.5 - q / duty) * sweep : clamp(m[c + 2], B.skirt ? -1 : -1.12, 1.08) * 0.5 * sweep;
      al += bias * amp;
      const lat = m[c] * L, pitch = clamp(m[c + MG.pitch], -0.5, 1.2) * amp * (1 - back * 0.6);
      let up = m[c + 1] * L * lift;
      // A raised heel keeps the toes on the floor.
      if (q < duty) up = Math.max(0, Math.sin(pitch)) * B.toe.z * 0.95;
      else up = Math.max(up, Math.max(0, Math.sin(pitch)) * B.toe.z * 0.8);
      if (g.toe) up += Math.sin(g.toe) * B.toe.z * 0.8;
      v[o] = s * (B.ankle.x + wide) + dx * al + dz * lat; v[o + 1] = B.ankle.y + up; v[o + 2] = B.ankle.z + dz * al - dx * lat;
      v[o + G.kx] = m[c + MG.kx] + s * st.wide; v[o + G.ky] = m[c + MG.ky]; v[o + G.kz] = m[c + MG.kz];
      v[o + G.pitch] = g.toe ? Math.max(pitch, g.toe) : pitch; v[o + G.yaw] = m[c + MG.yaw] * 0.8 + s * 0.05; v[o + G.roll] = m[c + MG.roll] * 0.5;
      v[o + G.toe] = q < duty ? clamp(v[o + G.pitch], 0, 1) : 0; v[o + G.free] = 0;
      const sw = (q - duty) / (1 - duty); v[o + G.air] = q < duty ? 0 : smooth(sw / 0.15) * (1 - smooth((sw - 0.85) / 0.15));
    }
    // Trunk, faded toward stillness at a crawl.
    const k = (0.35 + 0.65 * amp) * (1 - side * 0.5) * (1 - back * 0.5);
    fitTrunk(P, m, TRUNK); 
    const mu = meanOf(w > 0.5 ? b : a);
    const sway = g.clip ? 1 : lerp(1, st.sway, 0.5), bob = g.clip ? 1 : lerp(1, st.bounce, 0.4);
    // Captured cycles often lack the sideways shift of weight.
    const c1 = cos(TAU * (ph - duty / 2));
    v[C.hx] = m[M.hx] * L * sway * amp + c1 * L * T.gaitSwayFrac * sway * (1 - run * 0.6) * amp;
    v[C.hy] = (mu[M.hy] * (g.clip ? 1 : 0.6) + (m[M.hy] - mu[M.hy]) * bob * amp) * L - (g.clip ? 0 : (g.drop || 0) * L);
    v[C.hz] = m[M.hz] * L * amp;
    for (const i of TRUNK_CH) v[i] *= k;
    v[C.hipTilt] -= c1 * 0.03 * sway * amp; v[C.lean] += c1 * 0.025 * sway * amp;
    v[C.bend] += st.stoop * 0.6 + (g.clip ? 0 : g.lean || 0); v[C.nod] += st.chin;
    v[C.plant] = 1;
    if (arms && (g.arms !== 0 || g.clip)) {
      const sw = (g.clip ? 1 : lerp(1, st.swing, 0.5)) * (0.3 + 0.7 * amp) * (1 - side * 0.6) * (1 - back * 0.6);
      for (let i = 0; i < 2; i++) {
        const o = MA0 + i * MAN;
        for (let j = 0; j < MAN; j++) fC[o + j] = m[o + j];
        for (let j = 0; j < 3; j++) fC[o + j] = mu[o + j] + (m[o + j] - mu[o + j]) * sw;
        ARM.out = st.out; ARM.grip = run > 0.5 ? Math.max(0.6, m[o + 12]) : undefined;
        fitArm(P, i, fC, ARM);
      }
    }
    return P;
  }
}
const TRUNK = {}, ARM = { aim: 0.7, head: 0, out: 0 };
const TRUNK_CH = [C.hipPitch, C.hipTwist, C.hipTilt, C.bend, C.twist, C.lean, C.nod, C.turn, C.tilt];
