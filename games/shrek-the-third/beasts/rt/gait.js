// Procedural gaits. Feet in stance travel backward at exactly ground speed, so they never slide.
import { C, SIDE, arm, pole, grip, foot, wrist, shrug } from './pose.js';
import { TUNE } from './tuning.js';
import { clamp, lerp, sm, sin, cos, PI, TAU, abs } from './clipkit.js';

// Gait flavours: multipliers and posture.
export const GAITS = {
  walk: {},
  run: { run: 1 },
  sprint: { run: 1, stride: 1.1, lean: 0.12, arms: 1.3, lift: 1.2 },
  sneak: { crouch: 0.28, stride: 0.8, lift: 1.5, lean: 0.3, arms: 0, duty: 0.68, sneak: 1, bob: 0.5 },
  tiptoe: { crouch: 0.05, stride: 0.75, lift: 2.2, lean: 0.12, arms: 0, tip: 1, bob: 1.6, duty: 0.55 },
  skip: { skip: 1, lift: 1.8, bob: 3, stride: 1.1, arms: 1.5, duty: 0.4 },
  march: { lift: 2.4, arms: 1.5, lean: -0.06, stride: 0.95, stiff: 1, bob: 0.6, kick: 1 },
  strut: { stride: 0.95, sway: 2.2, twist: 1.8, arms: 1.3, lean: -0.1, bob: 1.3, chest: -0.08 },
  stagger_walk: { stagger: 1, stride: 0.8, sway: 3, arms: 0.4, width: 0.12, lean: 0.1, bob: 1.5 },
  panic_run: { run: 1, panic: 1, stride: 0.85, lift: 1.5, lean: -0.12, arms: 0 },
  carry_walk: { stride: 0.85, arms: 0, lean: -0.1, width: 0.06, carry: 1, bob: 0.7 },
  push: { stride: 0.6, arms: 0, lean: 0.55, crouch: 0.15, push: 1, duty: 0.7 },
  fight_walk: { crouch: 0.12, stride: 0.7, arms: 0, fight: 1, width: 0.1, lean: 0.1 },
  charge_run: { run: 1, lean: 0.3, arms: 0.5, charge: 1, lift: 1.1 },
  crawl: { crawl: 1 },
  heavy: { width: 0.07, sway: 1.8, bob: 1.3, arms: 0.8, twist: 1.2, stride: 0.95, lift: 0.9 },
  swagger: { sway: 1.6, twist: 1.6, arms: 1.25, chest: -0.1, bob: 1.4, stride: 1.05 },
  slouch: { lean: 0.1, arms: 0.6, lift: 0.7, head: 0.08, slouch: 1 },
  preen: { chest: -0.12, lean: -0.05, arms: 0.9, stride: 1.05, twist: 0.8, stiff: 0.5, head: -0.08 },
  lady: { width: -0.04, sway: 1.5, twist: 0.8, arms: 0.6, stride: 0.9 },
  waddle: { width: 0.1, sway: 3, roll: 2.5, stride: 0.75, arms: 0.7, bob: 0.8 },
  old: { lean: 0.18, stride: 0.7, lift: 0.6, arms: 0.5, crouch: 0.06 },
  stiff: { stiff: 1, arms: 0.7, bob: 0.5, lift: 1.2 },
  bouncy: { bob: 2, lift: 1.4, arms: 1.3 },
  toddler: { width: 0.12, sway: 2.5, roll: 2, stride: 0.8, arms: 0, toddler: 1, lift: 1.3 },
};

// Stride length (metres per full cycle) and blend toward running for a given speed.
export function gaitParams(R, speed, G = {}, out = {}) {
  const L = R.L * (R.scaleW || 1), v = speed / L; // leg lengths per second
  const runAt = (G.runAt || TUNE.runAt) * (R.style.runAt || 1);
  let run = G.run ? Math.max(sm(runAt * 0.5, runAt, v), G.forceRun ? 1 : sm(0.8, 2, v) * 0.85) : sm(runAt * 0.8, runAt * 1.35, v);
  if (G.duty && G.duty > 0.55 || G.noRun) run = 0;
  const k = (G.stride || 1) * (R.style.stride || 1);
  let stride = lerp(TUNE.walkStride * (Math.max(v, 0.3) / 1.6) ** TUNE.strideExp, TUNE.runStride * (Math.max(v, 1) / 5) ** TUNE.strideExp, run) * k;
  let cad = v / stride; const maxC = TUNE.maxCadenceHz * (R.style.cadence || 1) * clamp(0.9 / Math.sqrt(L), 0.8, 1.5);
  if (cad > maxC) { cad = maxC; stride = v / cad; }
  if (cad < TUNE.minCadenceHz && v > 0.05) { cad = Math.max(cad, Math.min(TUNE.minCadenceHz, v / 0.5)); stride = v / cad; }
  let duty = G.duty && !run ? G.duty : lerp(G.duty || TUNE.dutyWalk, TUNE.dutyRun, run);
  // stance travel can't exceed what the legs span
  const span = lerp(1.15, 1.25, run) * (R.style.span || 1);
  if (stride * duty > span) { const c2 = Math.min(maxC * 1.25, v * duty / span); if (c2 > cad) { cad = c2; stride = v / cad; } duty = Math.max(0.18, Math.min(duty, span / stride)); }
  out.v = v; out.run = run; out.stride = stride; out.cad = cad; out.duty = duty; return out;
}

// Foot path for phase p in [0,1): stance first. Returns [along (-0.5..0.5 of stance travel), lift 0..1, stance u or -1, swing u].
export function stepCycle(p, duty, o) {
  p -= Math.floor(p);
  if (p < duty) { const u = p / duty; o.a = 0.5 - u; o.lift = 0; o.st = u; o.sw = -1; }
  else { const u = (p - duty) / (1 - duty); const e = u * u * (3 - 2 * u); o.a = lerp(-0.5, 0.5, lerp(u, e, 0.6)); o.lift = sin(PI * u ** 0.8); o.st = -1; o.sw = u; }
  return o;
}
const sc = { a: 0, lift: 0, st: 0, sw: 0 };

// Write locomotion into P. g: {phase, speed, gp, G, dx, dz (local move dir), w}
export function locomote(P, R, g) {
  const G = g.G, st = R.style, { run, stride, duty, v } = g.gp, ph = g.phase;
  const m = (k, d = 1) => (G[k] ?? d) * (st[k] ?? d), a_ = (k) => (G[k] || 0) + (st[k] || 0);
  const travel = stride * duty, dx = g.dx, dz = g.dz;
  const amt = clamp(v / 1.2, 0, 1);
  const lift = lerp(TUNE.stepH, TUNE.runStepH, run) * m('lift') * (0.4 + 0.6 * amt);
  const crouch = a_('crouch'), width = a_('width') + (R.wide || 0) * 0.04 - run * 0.03;
  for (let i = 0; i < 2; i++) {
    const s = i ? 'R' : 'L', k = i ? -1 : 1, ch = SIDE[s];
    let p = ph + i * 0.5; if (G.skip) p = ph + i * 0.5 + 0.08 * sin(ph * TAU * 2);
    stepCycle(p, duty, sc);
    const along = sc.a * travel;
    let y = sc.lift * lift, pitch = 0, z = along * dz, x = along * dx * k;
    if (sc.st >= 0) { pitch = lerp(-0.25, 0, sm(0, 0.2, sc.st)) * (1 - run * 0.6) + sm(0.6, 1, sc.st) * lerp(0.55, 0.8, run); if (G.stiff || st.stiff) pitch *= 0.6; }
    else { pitch = lerp(0.7, -0.25, sm(0.1, 0.9, sc.sw)); z -= run * 0.25 * sin(PI * Math.min(1, sc.sw * 1.6)) * dz; y += run * 0.12 * sin(PI * sc.sw); if (G.kick || G.tip) { z += 0.1 * sin(PI * sc.sw); } }
    if (G.tip) { pitch = 0.75; y += 0.02; }
    if (G.skip && sc.sw >= 0) y += 0.25 * sin(PI * sc.sw);
    pitch *= amt * clamp(dz + 0.3, 0, 1) ;
    P[ch.fx] = x + width + 0.02; P[ch.fy] = y; P[ch.fz] = z + (G.fight ? (i ? -0.15 : 0.15) : 0); P[ch.fp] = G.tip ? 0.7 : pitch; P[ch.fw] = lerp(0.12, 0.03, run) + (st.toeOut || 0); P[ch.kn] = 0.12 + width * 2 + (st.knees || 0);
  }
  const c2 = ph * TAU, s1 = sin(c2), c1 = cos(c2);
  // pelvis: lowest at contact when walking, lowest mid-stance when running
  const bobW = -cos(2 * c2 - 0.3), bobR = -cos(2 * (c2 - duty * PI)) ;
  const bob = lerp(bobW * TUNE.bobWalk, bobR * TUNE.bobRun, run) * m('bob') * amt;
  const drop = -(0.03 + 0.1 * Math.min(1, travel) * (1 - run * 0.5)) * amt - run * 0.08 - crouch;
  P[C.hy] = drop + bob + (G.tip ? 0.06 : 0) + (G.skip ? 0.12 * abs(sin(c2)) : 0);
  const sway = TUNE.hipSway * m('sway') * (1 - run * 0.5) * amt;
  P[C.hx] = sway * sin(c2 - duty * PI + PI / 2) ; // toward the stance leg (left stance first)
  P[C.hz] = 0;
  const tw = TUNE.hipTwist * m('twist') * amt * (1 + run *0.3);
  P[C.hry] = -tw * cos(c2); // left leg forward at phase 0 => pelvis turns right (negative)
  P[C.hrz] = 0.04 * m('roll') * (G.sway ? 1.5 : 1) * sin(c2) * amt * (st.roll ? 1.5 : 1);
  const lean = (0.04 + run * 0.2 + clamp(v - 6, 0, 6) * 0.015) * amt + a_('lean');
  P[C.hrx] = lean * 0.4 * (dz >= 0 ? 1 : -0.5);
  P[C.sx] = lean * 0.6; P[C.sy] = tw * 1.8 * cos(c2); P[C.sz] = -P[C.hrz] * 0.8;
  P[C.cx] = a_('chest') + (G.slouch || st.slouch ? 0.12 : 0); P[C.cy] = tw * 0.5 * cos(c2); P[C.cz] = 0;
  P[C.nx] = -lean * 0.7 - P[C.cx] * 0.6 + a_('head') + bob * 0.5; P[C.ny] = -tw * 1.2 * cos(c2); P[C.nz] = 0;
  if (G.stagger) { const w = sin(g.t * 1.7) + 0.5 * sin(g.t * 2.9); P[C.hx] += w * 0.08; P[C.sz] += w * 0.15; P[C.nz] -= w * 0.2; P[C.sx] += 0.1 * sin(g.t * 1.3); P[C.hrz] += w * 0.06; }
  // arms
  const sw = TUNE.armSwing * m('arms', 1) * amt * lerp(0.75, 1.25, run);
  for (let i = 0; i < 2; i++) {
    const s = i ? 'R' : 'L', f = (i ? 1 : -1) * cos(c2 - 0.25); // right arm forward when left leg is
    const ch = SIDE[s];
    if (G.arms === 0) continue;
    const ang = f * sw * 1.1 + run * 0.25, ext = lerp(0.93, 0.62, run);
    let x = lerp(0.17, 0.12, run) + (st.armOut || 0) - run * 0.12 * Math.max(0, f), y = -cos(ang) * ext + run * 0.12 * Math.max(0, f), z = sin(ang) * ext + 0.05 + run * 0.22;
    if (G.stiff) { x = 0.12; }
    P[ch.ax] = x; P[ch.ay] = y; P[ch.az] = z; P[ch.ex] = 0.3; P[ch.ey] = -0.2; P[ch.ez] = -1;
    P[ch.cu] = lerp(0.4, 0.85, run); P[ch.wb] = 0.1; P[ch.wt] = 0; P[ch.pt] = 0; P[ch.aw] = 0;
  }
  P[C.shrugL] = P[C.shrugR] = (st.shrug || 0);
  if (G.sneak) sneakArms(P, R, g.t, s1);
  if (G.tip) for (const s of 'LR') { const f = s === 'L' ? s1 : -s1; arm(P, s, 0.35, -0.25 + f * 0.12, 0.5); pole(P, s, 0.6, -1, -0.2); wrist(P, s, 1.1, 0, 0); grip(P, s, 0.5); }
  if (G.panic) { for (const s of 'LR') { const f = sin(g.t * 17 + (s === 'L' ? 0 : 2)); arm(P, s, 0.45 + f * 0.15, 0.75 + f * 0.15, 0.15 + 0.2 * cos(g.t * 13 + (s === 'L' ? 1 : 0))); pole(P, s, 1, -0.3, 0); grip(P, s, 0); wrist(P, s, -0.3, f * 0.5); } P[C.jaw] = 0.7; P[C.ny] = sin(g.t * 5) * 0.4; }
  if (G.carry) carryArms(P, R);
  if (G.push) { for (const s of 'LR') { arm(P, s, 0.05, 0.05, 0.92); wrist(P, s, -1.2, 0); grip(P, s, 0.1); pole(P, s, 0.6, -1, 0); } P[C.nx] = -0.5; P[C.hz] = -0.15; }
  if (G.fight) guardArms(P, R, g.t);
  if (G.charge) { P[C.cx] = 0.15; for (const s of 'LR') grip(P, s, 1); }
  if ((G.toddler || st.toddler) && !G.carry) for (const s of 'LR') { arm(P, s, 0.6, -0.35 + 0.1 * sin(c2 * 2), 0.35); grip(P, s, 0.3); pole(P, s, 0.5, -1, -0.3); }
  P[C.wag] = 0.5 * amt; P[C.ear] = -run * 0.5;
}
export function sneakArms(P, R, t, s1 = 0) { for (const s of 'LR') { const f = s === 'L' ? s1 : -s1; arm(P, s, 0.3, -0.5 + f * 0.05, 0.5 + f * 0.1); pole(P, s, 0.7, -0.6, -0.5); grip(P, s, 0.45); wrist(P, s, 0.5, 0); } P[C.nx] -= 0.25; shrug(P, 0.12); }
export function carryArms(P, R) { for (const s of 'LR') { const a = R.at(s, 'mid', 0.36, -0.55 + R.wide * 0.1, 0.55 - R.wide * 0.2); arm(P, s, a[0], a[1], a[2]); P[SIDE[s].aw] = 1; pole(P, s, 0.6, -1, -0.3); grip(P, s, 0.6); wrist(P, s, 0, -1.2 * 1); } }
// Brawlers hoist grabbed foes and props overhead.
export function carryOver(P, R) { for (const s of 'LR') { arm(P, s, 0.3, 0.85, 0.2); P[SIDE[s].aw] = 1; pole(P, s, 1, -0.3, 0); grip(P, s, 0.6); wrist(P, s, -0.6, 0); } }
export function guardArms(P, R, t) {
  const b = sin(t * 5) * 0.02;
  arm(P, 'L', -0.12, -0.12 + b, 0.62); arm(P, 'R', -0.18, -0.1 - b, 0.42);
  for (const s of 'LR') { pole(P, s, 0.4, -1, -0.2); grip(P, s, 1, 0, 0.9); wrist(P, s, 0.1, 0.3); P[SIDE[s].aw] = 0.6; }
}
