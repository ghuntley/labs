// Traversal, acrobatics, wire-fu and the powers of the One.
import { def, variant, section, P, mir, STAND, GUARD, GUARD_B, GUARD_A, GUARD_ONE, DOWN, DOWNED, CROUCH, KNEEL, O, W, H, Hd, Mv, Bd, Pv, Air, AirP, UP, DN, FW, BK, LF, RT,
  K, anim, add, sub, mul, mix, solve, mocap, take, live, S, env, bump, smooth, clamp, lerp, gen, concat, hold, path, sym, legs, mx, xf, fwd, at, jit, over, life, texture, built, Q, lq, setL, B, CH, rotY, procGait, nudge, breathe, planted, gest, DEFS } from './common.mjs';
import { G, g, fist, palmS, knife, chamber, chin, open, kickF, pushF, shin, strike, sh, NOLAG, RIGID, arm, leg, arms, bothLegs, fly, TUCK, AIRB, whipArm } from './moves.mjs';
import { JAB, JAB2, CROSS, HOOK, UPPER, PALM, ELBOW, BACKF, KNIFE, HAMMER, FK, SK, ROUND, HIGH, KNEE, SPIN, AXE } from './strikes.mjs';
import { fallBack, HIT_FACE, HIT_BODY, HIT_GUT, HIT_HEAVY, DEAD_B } from './react.mjs';
section('stunts');

const st = (o, base = STAND) => P(base, o);
const AIR = { noik: 1, air: 1 };
const loopK = (m, keys, o = {}) => anim(m.dur, keys, { loop: true, fps: 30, ...o });

// ---------------------------------------------------------------- air
export const JUMP = fly({ hip: [0, 0.98, 0], rot: [8, -8, 0], spine: [8, 6, 0], head: [-8, 0, 0],
  fL: leg([0.13, 0.5, 0.28], { pole: [0, 0.6, 1], pitch: 25 }), fR: leg([-0.12, 0.25, -0.3], { pitch: 55 }),
  L: arm([0.36, 1.25, -0.15], { f: 'loose' }), R: arm([-0.3, 1.45, 0.35], { f: 'loose', pole: [-0.6, -1, 0] }) });
export const FALL = fly({ hip: [0, 0.98, 0], rot: [12, 0, 0], spine: [-6, 0, 0], head: [10, 0, 0],
  ...arms([0.62, 1.72, 0.1], { f: 'open', pole: [0.3, -1, -0.3] }),
  fL: leg([0.2, 0.3, 0.15], { pitch: 40 }), fR: leg([-0.18, 0.2, -0.15], { pitch: 45 }) });
def('fall', m => live(m.dur, FALL, (s, u) => {
  const a = S(u), b = S(u, 1, 0.25);
  nudge(s.L, [0, 0.1 * a, 0.08 * b]); nudge(s.R, [0, -0.1 * a, -0.08 * b]);
  nudge(s.fL, [0, 0.08 * b, 0.12 * a]); nudge(s.fR, [0, -0.08 * b, -0.12 * a]);
  s.spine = add(s.spine, [3 * a, 6 * b, 3 * a]);
}, { fps: 30, life: 0 }), { ...AIR, face: 'fear' });
variant('jump_air', m => live(m.dur, JUMP, (s, u) => { const a = S(u); nudge(s.fL, [0, 0.03 * a, 0]); nudge(s.R, [0, 0.04 * a, 0]); nudge(s.L, [0, -0.04 * a, 0]); }, { fps: 20, life: 0 }), { ...AIR, loop: true, dur: 1 });

const PUSH = st({ hip: [0, 0.86, 0.02], rot: [14, 0, 0], spine: [10, 0, 0], ...sym(H([0.3, 1.0, -0.15], { f: 'loose' })), fL: { at: [0.13, 0, 0.05], pitch: 20 }, fR: { at: [-0.13, 0, -0.1], pitch: 30 } });
def('jump_start', m => K(m, [[0, PUSH], [0.08, fly({ hip: [0, 1.02, 0], rot: [6, 0, 0], spine: [-4, 0, 0], ...arms([0.4, 1.5, 0.25], { f: 'loose' }), fL: leg([0.13, 0.3, 0.15]), fR: leg([-0.12, 0.12, -0.15], { pitch: 60 }) }), 'out'], [m.dur, JUMP]], NOLAG), { ...AIR, fade: 0.06, fadeOut: 0.2 });

// ---------------------------------------------------------------- landings
const DIP = st({ hip: [0, 0.76, -0.03], rot: [16, 0, 0], spine: [14, 0, 0], ...sym(H([0.36, 1.08, 0.2], { f: 'loose' })), ...legs({ at: [0.15, 0, 0], yaw: 10 }) });
const TOUCH = st({ hip: [0, 0.93, 0], rot: [6, 0, 0], ...sym(H([0.4, 1.2, 0.1], { f: 'loose' })), ...legs({ at: [0.15, 0, 0], yaw: 10, pitch: 20 }) });
def('land', m => K(m, [[0, TOUCH], [0.1, DIP, 'out'], [m.dur, STAND]], NOLAG), { fade: 0.05 });
const HARD = st({ hip: [0, 0.5, -0.08], rot: [32, 0, 0], spine: [22, 0, 0], look: [0, 0.6, 3], lookW: 0.8,
  L: W([0.3, 0.1, 0.42], { f: 'flat', dir: FW, palm: DN, pole: [1, 0.3, -0.3] }), R: H([-0.45, 1.15, -0.1], { f: 'open' }),
  fL: { at: [0.2, 0, 0.08], yaw: 12 }, fR: { at: [-0.2, 0, -0.12], yaw: -15, pitch: 35 } });
def('land_hard', m => K(m, [[0, TOUCH], [0.12, HARD, 'out'], [0.4, st({ hip: [0, 0.53, -0.08], spine: [18, 0, 0] }, HARD)], [0.65, st({ hip: [0, 0.75, -0.04], rot: [15, 0, 0], spine: [10, 0, 0], fL: HARD.fL, fR: { at: [-0.2, 0, -0.12], yaw: -15 } })], [m.dur, STAND]], NOLAG), { fade: 0.05, face: 'effort', cancel: 0.55 });
// Three-point landing: one knee down, one fist on the floor, the other arm swept back.
export const HERO = st({ hip: [0, 0.46, -0.05], rot: [30, -12, 0], spine: [25, 5, -6], look: [0, 0.5, 3], lookW: 0.7, head: [10, 0, 0],
  R: W([-0.12, 0.1, 0.45], { f: 'fist', dir: [0, -1, 0.2], palm: [1, 0, 0], pole: [-1, 0.4, -0.2] }),
  L: H([0.62, 1.35, -0.3], { f: 'knife', pole: [0.5, 0.5, -1] }),
  fL: { at: [0.3, 0, 0.2], yaw: 25, pole: [0.6, 0.3, 1] }, fR: Air([-0.2, 0.13, -0.5], { pitch: 70, pole: [-0.2, -1, 0.5], toe: -50 }) });
def('land_hero', m => K(m, [[0, TOUCH], [0.1, HERO, 'out'], [0.22, st({ hip: [0, 0.43, -0.05], spine: [30, 5, -6] }, HERO)],
  [0.6, st({ hip: [0, 0.47, -0.05], look: [0, 1.4, 4], lookW: 1, head: [0, 0, 0] }, HERO)],
  [0.9, st({ hip: [0, 0.75, -0.02], rot: [12, -10, 0], spine: [8, 5, 0], fL: { at: [0.25, 0, 0.15], yaw: 20 }, fR: { at: [-0.18, 0, -0.2], yaw: -20 } })], [m.dur, STAND]], NOLAG), { fade: 0.05, face: 'focus', cancel: 0.7, holdAt: 0.6 });

// ---------------------------------------------------------------- leap, dive
const LEAP = fly({ hip: [0, 1.0, 0], rot: [22, -10, 0], spine: [-8, 10, 0], head: [-15, 0, 0],
  fL: leg([0.13, 0.55, 0.42], { pole: [0, 0.7, 1], pitch: 20 }), fR: leg([-0.12, 0.4, -0.6], { pitch: 60 }),
  L: arm([0.66, 1.5, -0.15], { f: 'open', pole: [0, -1, -0.3] }), R: arm([-0.62, 1.62, 0.2], { f: 'open', pole: [0, -1, -0.3] }) });
def('leap', m => K(m, [[0, PUSH],
  [0.15, fly({ rot: [28, -5, 0], spine: [-5, 5, 0], head: [-20, 0, 0], fL: leg([0.13, 0.45, 0.3], { pole: [0, 0.6, 1] }), fR: leg([-0.12, 0.15, -0.25], { pitch: 65 }), ...arms([0.45, 1.7, 0.3], { f: 'open' }) }), 'out'],
  [0.5, LEAP], [0.9, fly({ rot: [14, -5, 0], L: arm([0.68, 1.6, 0.0], { f: 'open', pole: [0, -1, -0.3] }), R: arm([-0.66, 1.66, 0.1], { f: 'open', pole: [0, -1, -0.3] }) }, LEAP)],
  [m.dur, fly({ rot: [5, 0, 0], spine: [10, 0, 0], head: [5, 0, 0], ...arms([0.55, 1.45, 0.2], { f: 'open' }), fL: leg([0.15, 0.25, 0.3], { pitch: 10 }), fR: leg([-0.15, 0.2, 0.0], { pitch: 20 }) })]], NOLAG)
  .setTravel([0, 0, 6], u => u), { ...AIR, fade: 0.08, holdAt: 1.0 });

const DIVE = fly({ hip: [0, 1.05, 0], rot: [82, 0, 0], spine: [-8, 0, 0], head: [-40, 0, 0],
  ...arms([0.16, 1.98, 0.08], { f: 'flat', pole: [1, 0, 0] }), fL: leg([0.1, 0.12, -0.05], { pitch: 70 }), fR: leg([-0.12, 0.18, -0.15], { pitch: 70 }) });
def('dive', m => K(m, [[0, PUSH], [0.2, fly({ rot: [55, 0, 0], hip: [0, 1.05, 0] }, DIVE), 'out'], [0.45, DIVE], [0.75, fly({ rot: [92, 0, 0], hip: [0, 0.95, 0] }, DIVE)],
  [m.dur, fly({ ...TUCK, hip: [0, 0.6, 0], rot: [110, 0, 0] })]], NOLAG).setTravel([0, 0, 4], u => u), { ...AIR, fade: 0.08, holdAt: 0.75 });

// ---------------------------------------------------------------- rolls and flips
const rollSrc = () => take('u1_Roll', 0.05, 1.25, { face: false, look: 0, hands: 'loose' });
def('roll', m => rollSrc().retime(m.dur, 60).setTravel([0, 0, 3], u => u * (1.3 - 0.3 * u)), { noik: 1, fade: 0.06, cancel: 0.6 });
def('dodge_roll', m => {
  const s = take('u1_Roll', 0.08, 1.15, { face: false, look: 0, hands: 'fist' }).retime(m.dur, 60);
  s.to(solve(G), 0.15); s.from(solve(G), 0.06);
  return s.setTravel([0, 0, 2.6], u => 1 - (1 - u) ** 1.6);
}, { noik: 1, fade: 0.05, cancel: 0.5 });

// Mocap stunts: travel aligned to +Z (or -Z) and moved into the travel curve.
function stunt(src, a, b, m, o = {}) {
  let s = take(src, a, b, { along: o.along ?? 0, warp: o.warp, dur: m.dur, fps: 60, look: 0, hands: o.hands || 'open', gpct: 0.05 });
  s.extract(0.12);
  const end = s.travel[s.n - 1], d = Math.hypot(end[0], end[2]) || 1;
  s.scaleTravel((o.dist ?? d) / d);
  if (o.from) s.from(o.from, 0.08);
  if (o.to) s.to(o.to, o.fout ?? 0.15);
  return s;
}
def('cartwheel', m => stunt('c49_06', 1.1, 3.2, m, { dist: 2.6, to: solve(G), fout: 0.12 }), { noik: 1, fade: 0.06, cancel: 0.75 });

// Aerial cartwheel for stunts a script carries along +Z: no hand touches the floor.
// The chest turns to +X, the right side leads, and the body wheels once about the X axis.
// The carrier moves at a steady pace, so planted feet slide back under the body.
function aerial(m) {
  const D = 0.9, V = 3.6 / D, T0 = 0.13, T1 = 0.74, R = Math.PI / 180;
  // smooth track through [t, ...values]
  const track = keys => t => {
    const n = keys.length; if (t <= keys[0][0]) return keys[0].slice(1); if (t >= keys[n - 1][0]) return keys[n - 1].slice(1);
    let i = 0; while (keys[i + 1][0] < t) i++;
    const A = keys[i], Z = keys[i + 1], P0 = keys[Math.max(0, i - 1)], P3 = keys[Math.min(n - 1, i + 2)], h = Z[0] - A[0], u = (t - A[0]) / h;
    return A.slice(1).map((a, j) => {
      const k = j + 1, b = Z[k];
      const tan = (p, c, q) => { const s0 = (c[k] - p[k]) / ((c[0] - p[0]) || 1), s1 = (q[k] - c[k]) / ((q[0] - c[0]) || 1); return s0 * s1 <= 0 ? 0 : (s0 + s1) / 2; };
      const ma = tan(P0, A, Z) * h, mb = tan(A, Z, P3) * h, u2 = u * u, u3 = u2 * u;
      return (2 * u3 - 3 * u2 + 1) * a + (u3 - 2 * u2 + u) * ma + (-2 * u3 + 3 * u2) * b + (u3 - u2) * mb;
    });
  };
  // wheel angle: gathers speed off the floor and carries through the landing
  const wheel = t => {
    if (t < T0) return 38 * (t / T0) ** 1.6;
    if (t < T1) { const u = (t - T0) / (T1 - T0); return 38 + 292 * (u + 0.035 * Math.sin(u * Math.PI * 2) * -1); }
    const u = (t - T1) / (D - T1); return 330 + 30 * (1 - (1 - u) ** 2.4);
  };
  const yaw = track([[0, 15], [T0, 62], [0.3, 84], [0.6, 88], [T1, 80], [D, 35]]);
  const lean = track([[0, 14], [T0, 8], [0.4, -4], [T1, 10], [0.82, 22], [D, 12]]);
  const height = t => {
    if (t < T0) return lerp(0.84, 0.96, smooth(t / T0)) - 0.06 * Math.sin(Math.PI * t / T0);
    if (t < T1) { const u = (t - T0) / (T1 - T0); return lerp(0.96, 0.9, u) + 0.3 * 4 * u * (1 - u); }
    const u = (t - T1) / (D - T1); return u < 0.45 ? lerp(0.9, 0.74, 1 - (1 - u / 0.45) ** 2) : lerp(0.74, 0.86, smooth((u - 0.45) / 0.55));
  };
  const spine = track([[0, 12, 0, 0], [T0, 6, 10, -10], [0.3, 4, 0, -8], [0.45, 2, 0, 0], [0.6, 6, 0, 10], [T1, 12, 5, 8], [0.82, 16, 0, 0], [D, 10, -10, 0]]);
  const head = track([[0, -8, -10, 0], [T0, 0, -30, -10], [0.35, 10, 0, -12], [0.55, 12, 0, 10], [T1, 0, 10, 14], [D, -10, -25, 0]]);
  // legs in the body's frame: [out, down, forward] of the ankle from the hip joint. Right leg pushes off, left leg swings through and lands.
  const legR = track([[0, 0.12, 0.72, 0.3], [T0, 0.0, 0.82, 0.0], [0.24, -0.12, 0.8, 0.0], [0.36, 0.3, 0.76, 0.02], [0.46, 0.55, 0.62, 0.03], [0.6, 0.66, 0.5, 0.05], [T1, 0.62, 0.5, 0.1], [0.82, 0.4, 0.55, 0.1], [D, 0.15, 0.74, -0.12]]);
  const legL = track([[0, 0.1, 0.7, -0.3], [T0, 0.5, 0.6, -0.1], [0.28, 0.68, 0.48, 0], [0.44, 0.58, 0.6, 0.03], [0.6, 0.42, 0.72, 0.06], [T1, 0.3, 0.78, 0.08], [0.82, 0.05, 0.66, 0.12], [D, 0.12, 0.74, 0.2]]);
  // arms in chest space, wrist offsets from each shoulder [out, up, forward]
  const armR = track([[0, 0.1, -0.2, 0.42], [T0, 0.4, 0.22, 0.25], [0.3, 0.3, 0.05, 0.44], [0.5, 0.22, 0.0, 0.48], [T1, 0.3, 0.0, 0.42], [D, 0.12, -0.08, 0.48]]);
  const armL = track([[0, 0.15, -0.25, 0.35], [T0, 0.42, 0.1, 0.2], [0.3, 0.46, 0.2, 0.18], [0.5, 0.48, 0.12, 0.2], [T1, 0.45, 0.05, 0.25], [D, 0.2, -0.1, 0.45]]);
  const s = gen(D, t => {
    const th = wheel(t) * R, y = yaw(t)[0] * R, ln = lean(t)[0] * R, hy = height(t);
    const q = Q.mul(Q.x(th), Q.mul(Q.y(y), Q.x(ln)));
    // wheel about the middle of the body
    const c = [0, 0.12, 0], hip = sub([0, hy + 0.12, 0], Q.rot(q, c));
    const air = smooth((t - T0) / 0.08) * (1 - smooth((t - T1 + 0.08) / 0.08));
    const foot = (g, [o, d, f], side) => {
      let at = add(hip, Q.rot(q, [g * (0.095 + o), -0.04 - d, f]));
      // feet on the floor travel back with the ground
      const plant = side ? 1 - smooth((t - T0 + 0.03) / 0.08) : smooth((t - T1 + 0.06) / 0.07) * (1 - smooth((t - 0.84) / 0.06));
      if (plant > 0) {
        const z = side ? 0.3 - V * t : 0.32 - V * (t - T1);
        const gp = [side ? -0.08 : 0.1, 0.1 + (side ? 0.06 * smooth(t / T0) : 0), z];
        at = mix(at, gp, plant);
      }
      at[1] = Math.max(at[1], 0.1);
      const knee = Q.rot(q, [g * 0.25, 0.25, 1]);
      return { at, air: true, pole: knee, ank: [lerp(side ? 30 : 5, 45, air), 0, 0] };
    };
    const hand = (g, [o, u, f], aim) => {
      const at = [g * (0.19 + o), 1.46 + u, -0.01 + f], d = mix([g * o, u, f], [g * 0.1, 0, 1], aim);
      return { at, sp: 'c', dir: d, palm: [-g, -0.2, 0.2 * (1 - aim)], pole: [g * 0.7, -1, -0.3], f: 'trigger' };
    };
    const aim = smooth((t - 0.12) / 0.15);
    return solve(P(AIRB, { hip, rotQ: q, spine: spine(t), head: head(t), ch: { look: 0 },
      fL: foot(1, legL(t), 0), fR: foot(-1, legR(t), 1), L: hand(1, armL(t), aim * 0.6), R: hand(-1, armR(t), aim) }));
  }, 60);
  return s.retime(m.dur, 60).floor(-0.01);
}
variant('cartwheel_air', aerial, { dur: 0.9, noik: 1, air: 1, fade: 0.06, face: 'focus' });

// Backflip, keyed so the tuck and the landing read cleanly.
const FLIP0 = st({ hip: [0, 0.74, -0.05], rot: [18, 0, 0], spine: [12, 0, 0], ...sym(H([0.3, 1.02, -0.15], { f: 'loose', pole: [0.8, -0.3, -0.6] })), ...legs({ at: [0.15, 0, 0], yaw: 8 }) });
const flipAt = (a, y, o = {}) => fly({ ...TUCK, hip: [0, y, 0], rot: [a, 0, 0], ...o });
def('backflip', m => K(m, [[0, FLIP0],
  [0.14, fly({ hip: [0, 1.15, 0], rot: [-15, 0, 0], spine: [-15, 0, 0], head: [-20, 0, 0], ...arms([0.3, 1.88, 0.22], { f: 'open', pole: [1, -0.3, -0.2], arc: 0.9 }), ...bothLegs([0.13, 0.15, 0.05], { pitch: 60 }) }), { all: 'out', arm: 'lin' }],
  [0.3, flipAt(-100, 1.55), 'lin'], [0.45, flipAt(-190, 1.6), 'lin'], [0.6, flipAt(-280, 1.35), 'lin'],
  [0.72, fly({ hip: [0, 1.0, 0], rot: [-345, 0, 0], spine: [15, 0, 0], ...arms([0.45, 1.3, 0.3], { f: 'open' }), ...bothLegs([0.15, 0.2, 0.1], { pitch: 15 }) }), 'lin'],
  [0.82, st({ rot: [-345, 0, 0], hip: [0, 0.72, -0.03] }, DIP), 'out'], [m.dur, st({ rot: [-360, 0, 0] })]], RIGID)
  .setTravel([0, 0, -2], u => smooth(clamp((u - 0.08) / 0.72, 0, 1)) * 0.4 + clamp((u - 0.08) / 0.72, 0, 1) * 0.6), { noik: 1, fade: 0.06, cancel: 0.85 });

// ---------------------------------------------------------------- vault, climb up, slide
// The carrier lifts the origin to the top of the obstacle, so the hand plants near y = 0.
const VAULT = fly({ hip: [0, 0.55, 0], rot: [20, 20, 30], spine: [15, -15, -10], look: [0, 0.8, 4], lookW: 0.8,
  L: W([0.3, -0.05, 0.05], { f: 'flat', dir: FW, palm: DN, pole: [0.5, 0.5, -1] }), R: arm([-0.5, 1.5, 0.2], { f: 'open' }),
  fL: Air([-0.25, 0.3, 0.35], { dir: [0, 0.2, 1], up: [0.3, 1, 0], pole: [-0.3, 1, 0.5] }), fR: Air([-0.4, 0.22, 0.15], { dir: [0, 0, 1], up: [0.5, 1, 0], pole: [-0.5, 1, 0.5] }) });
def('vault', m => K(m, [[0, PUSH],
  [0.15, fly({ hip: [0, 0.8, 0], rot: [30, 10, 12], spine: [15, 0, 0], L: W([0.28, 0.35, 0.4], { f: 'flat', dir: FW, palm: DN, pole: [0.5, 0.5, -1] }), R: arm([-0.4, 1.3, 0.1], { f: 'open' }), fL: leg([0.1, 0.4, 0.1]), fR: leg([-0.15, 0.3, -0.2], { pitch: 50 }) }), 'out'],
  [0.32, VAULT], [0.45, fly({ hip: [0, 0.6, 0], rot: [15, 10, 15], L: W([0.3, 0.0, -0.25], { f: 'flat', dir: FW, palm: DN, pole: [0.5, 0.5, -1] }), fL: Air([-0.1, 0.3, 0.45], { pole: [0, 1, 0.5] }), fR: Air([-0.3, 0.25, 0.3], { pole: [-0.3, 1, 0.5] }) }, VAULT)],
  [m.dur, fly({ hip: [0, 0.92, 0] }, JUMP)]], NOLAG).setTravel([0, 0, 2.4], u => u), { ...AIR, fade: 0.06 });

// Mantle: reach, pull, knee over the edge, stand. The carrier raises the origin.
const grip2 = (y, z, w = 0.25) => sym(W([w, y, z], { f: 'grip', dir: [0, 0.3, 1], palm: [0, -1, 0.3], pole: [1, -0.5, -0.3] }));
def('climb_up', m => K(m, [[0, fly({ hip: [0, 0.95, -0.05], rot: [0, 0, 0], head: [-20, 0, 0], ...grip2(1.95, 0.35), fL: leg([0.13, 0.3, 0.2]), fR: leg([-0.13, 0.15, 0.05]) })],
  [0.25, fly({ hip: [0, 0.95, -0.05], rot: [10, 0, 0], spine: [5, 0, 0], head: [-10, 0, 0], ...grip2(1.4, 0.35), fL: leg([0.14, 0.5, 0.3], { pole: [0.2, 0.6, 1] }), fR: leg([-0.13, 0.2, 0]) })],
  [0.5, st({ hip: [0, 0.6, -0.05], rot: [40, 0, 0], spine: [15, 0, 0], look: [0, 0.8, 3], fit: false, ...grip2(0.25, 0.3), fL: Air([0.16, 0.25, 0.25], { pole: [0.3, 0.8, 1] }), fR: Air([-0.14, -0.1, -0.15], { pitch: 50 }) })],
  [0.72, st({ hip: [0, 0.62, 0], rot: [25, 0, 0], spine: [15, 0, 0], L: W([0.25, 0.3, 0.2], { f: 'open' }), R: H([-0.3, 1.1, 0.2]), fL: { at: [0.16, 0, 0.15] }, fR: { at: [-0.15, 0, -0.2], pitch: 30 } })],
  [m.dur, STAND]], NOLAG).setTravel([0, 1.6, 0.8], u => smooth(u)), { ...AIR, fade: 0.08, face: 'effort' });

def('slide', m => {
  const a = take('u2_Slide_Start', 0.05, 0.4, { face: false, ground: false, dur: 0.2, floor: false });
  const b = take('u2_Slide_Loop', 0, 0.55, { face: false, ground: false, dur: 0.55, floor: false });
  const c = take('u2_Slide_Exit', 0, 0.4, { face: false, ground: false, dur: 0.25, floor: false });
  const s = concat([a, b, c], 0.05).retime(m.dur, 30).floor().ch('look', 0.5);
  return s.setTravel([0, 0, 5], u => u * (1.4 - 0.4 * u));
}, { noik: 1, fade: 0.06 });

// ---------------------------------------------------------------- turns, stops, stumbles
// The yaw is carried in `turn`; playRoot applies it, and the body steps through it.
function turnClip(m, sgn) {
  const A = 90 * sgn, lead = sgn > 0 ? 'fL' : 'fR', trail = sgn > 0 ? 'fR' : 'fL';
  const end = xf(STAND, [0, 0, 0], A), mid = xf(STAND, [0, 0, 0], A * 0.5);
  const k1 = P(xf(STAND, [0, 0, 0], A * 0.2), { spine: [0, 15 * sgn, 0], look: rotY([0, 1.6, 5], A * Math.PI / 180), [trail]: STAND[trail], [lead]: STAND[lead] });
  const k2 = P(mid, { hip: [0, 0.95, 0], spine: [0, 12 * sgn, 0], look: end.look, [lead]: end[lead], [trail]: STAND[trail] });
  const s = K(m, [[0, STAND], [0.1, k1], [0.32, k2], [0.55, end], [m.dur, end]], NOLAG);
  return unturn(s, A * Math.PI / 180);
}
export const turnCurve = u => smooth(u);
function unturn(s, A) { return s.each((p, t, i, u) => { const a = -A * turnCurve(u); setL(p, 0, Q.mul(Q.y(a), lq(p, 0))); p.p.set(rotY(p.p, a)); }); }
def('turn_l', m => turnClip(m, 1), { turn: 1.571, noik: 1 });
def('turn_r', m => turnClip(m, -1), { turn: -1.571, noik: 1 });

def('stop', m => {
  const s = take('rm_run_stop', 0.1, 1.0, { face: false, dur: m.dur, fps: 60, to: solve(STAND), fout: 0.15 });
  return s.extract(0.1).scaleTravel(0.6);
}, { fade: 0.08 });
// Stumble: pitch forward, catch the weight on a long step, and gather back over the feet.
def('stumble', m => {
  const a = st({ hip: [0.03, 0.82, 0.12], rot: [32, 10, 5], spine: [18, -10, 5], look: [0, 0.3, 2], lookW: 0.6,
    L: H([0.35, 1.15, 0.45], { f: 'open', pole: [1, -0.5, 0] }), R: H([-0.45, 1.2, 0.2], { f: 'open', pole: [-1, -0.5, 0] }),
    fL: { at: [0.15, 0, 0.42] }, fR: { at: [-0.14, 0, -0.25], pitch: 45 } });
  const b = st({ hip: [-0.03, 0.84, 0.14], rot: [22, -10, -5], spine: [14, 10, -5], look: [0, 0.8, 3],
    L: H([0.48, 1.25, 0.15], { f: 'open', pole: [1, -0.5, 0] }), R: H([-0.38, 1.15, 0.4], { f: 'open', pole: [-1, -0.5, 0] }), fL: { at: [0.15, 0, 0.0], pitch: 30 }, fR: { at: [-0.15, 0, 0.45] } });
  return K(m, [[0, PUSH], [0.2, a, 'out'], [0.44, b], [0.62, st({ hip: [0, 0.91, 0.06], rot: [8, 0, 0], spine: [8, 0, 0], fR: { at: [-0.14, 0, 0.15] } })], [m.dur, STAND]], { lag: { hip: 0, spine: 0, head: 0.03, arm: 0.03 } })
    .setTravel([0, 0, 1.2], u => 1 - (1 - u) ** 1.5);
}, { face: 'surprise', fade: 0.06 });

// ---------------------------------------------------------------- wall run
// Wall on the left. The body leans away from the wall and the feet drive off it.
function wallRun(m) {
  const n = 2; // two strides per loop
  return gen(m.dur, (t, u) => {
    const ph = u * n * Math.PI * 2, c = Math.sin(ph), c2 = Math.cos(ph);
    const f = (k, x) => { const s = Math.sin(ph + k), q = Math.cos(ph + k); return Air([x - 0.12 * Math.max(0, q), 0.42 + 0.12 * Math.max(0, q) + 0.05 * s, 0.5 * s], { dir: [0.3, -0.3 * Math.max(0, -s), 1], up: [-1, 0.6, 0.2], pole: [-0.4, 0.3, 1] }); };
    return solve(fly({ hip: [0.02, 1.0 + 0.03 * Math.cos(ph * 2), 0], rot: [14, 8 * c, -38], spine: [6, -16 * c, 8], look: [0, 1.4, 5], lookW: 0.8,
      fL: f(0, 0.36), fR: f(Math.PI, 0.33),
      L: arm([0.3, 1.15 + 0.1 * -c, 0.1 - 0.3 * c], { f: 'loose' }), R: arm([-0.4, 1.2 + 0.12 * c, 0.1 + 0.3 * c], { f: 'loose' }) }));
  }, 40, true).setTravel([0, 0, 6], u => u);
}
def('wall_run_l', wallRun, { ...AIR, fade: 0.1 });
def('wall_run_r', m => wallRun(m).mirror(), { ...AIR, fade: 0.1 });

// ---------------------------------------------------------------- flight
export const FLY = fly({ hip: [0, 1.0, 0], rot: [80, 0, 0], spine: [-12, 0, 0], head: [-50, 0, 0],
  R: arm([-0.14, 2.0, 0.12], { f: 'fist', pole: [-1, 0, 0] }), L: arm([0.26, 0.95, 0.0], { f: 'fist' }),
  fL: leg([0.1, 0.12, -0.04], { pitch: 70 }), fR: leg([-0.11, 0.2, -0.12], { pitch: 70 }) });
export const HOVER = fly({ hip: [0, 1.0, 0], rot: [3, 0, 0], spine: [-2, 0, 0], look: [0, 1.6, 5], lookW: 0.8, ch: { look: 1 },
  ...arms([0.32, 0.98, 0.05], { f: 'relaxed' }), fL: leg([0.12, 0.16, 0.02], { pitch: 55 }), fR: leg([-0.12, 0.24, 0.1], { pitch: 55 }) });
def('fly', m => live(m.dur, FLY, (s, u) => { const a = S(u), b = S(u, 1, 0.25); s.hip[1] += 0.03 * a; s.rot[2] += 4 * b; nudge(s.fL, [0, 0.02 * a, 0.04 * a]); nudge(s.fR, [0, -0.02 * a, -0.04 * a]); nudge(s.L, [0.02 * b, 0, 0.02 * a]); }, { fps: 20, life: 0 }), { ...AIR, face: 'focus' });
def('fly_hover', m => live(m.dur, HOVER, (s, u) => { const a = S(u), b = S(u, 1, 0.25); s.hip[1] += 0.05 * a; breathe(s, u, 1); nudge(s.L, [0.02 * b, 0.02 * b, 0]); nudge(s.R, [-0.02 * b, 0.02 * b, 0]); nudge(s.fL, [0, 0.02 * b, 0.03 * a]); nudge(s.fR, [0, -0.02 * b, -0.03 * a]); }, { fps: 20 }), AIR);

// ---------------------------------------------------------------- water
def('swim', m => { const s = mocap('u1_Swim_Fwd_Loop').center('mean').retime(m.dur, 30).closeLoop(0.3); return s.shift(0, 0.3, 0).ch('look', 0); }, AIR);
def('tread', m => { const s = mocap('u1_Swim_Idle_Loop').center('mean').cut(0, 1.66).retime(m.dur, 30).closeLoop(0.5); return s.ch('look', 0.8); }, AIR);

// ---------------------------------------------------------------- hanging and climbing
const HANG = fly({ hip: [0, 1.02, 0], rot: [-4, 0, 0], spine: [-4, 0, 0], look: [0, 2.4, 2], lookW: 0.6, ch: { look: 0.6 }, sh: [10, 0, 10, 0],
  ...sym(W([0.25, 2.03, 0.27], { f: 'grip', dir: [0, 1, 0.3], palm: [0, -0.3, 1], pole: [1, -0.3, -0.2] })),
  fL: leg([0.12, 0.16, 0.06], { pitch: 45 }), fR: leg([-0.12, 0.2, 0.12], { pitch: 45 }) });
const HANGM = { ...AIR, abs: 1.12, face: 'effort' };
// Hanging on: the body swings slowly, the legs search, and now and then the arms haul against the weight.
def('hang', m => live(m.dur, HANG, (s, u) => {
  const a = S(u, 3), b = S(u, 2, 0.3), haul = bump(u, 0.4, 0.7);
  s.hip = add(s.hip, [0.015 * b, 0.01 * S(u, 3, 0.25) + 0.05 * haul, 0.025 * a]); s.rot[0] += 2.5 * a - 3 * haul; s.rot[2] += 1.5 * b; s.rot[1] += 4 * S(u);
  nudge(s.fL, [0.01 * b, 0.08 * haul, 0.06 * a + 0.08 * haul]); nudge(s.fR, [0.01 * b, 0.03 * haul, -0.05 * a]);
  s.look = [1.2 * S(u, 1, 0.2), 2.4 - 1.2 * env(u, 0.75, 0.82, 0.9, 0.97), 2];
}, { fps: 15, life: 0 }), { ...HANGM, dur: 7 });
// Hand-over-hand climb. Each limb holds while the body rises past it.
const climbPh = (u, span) => { u = ((u % 1) + 1) % 1; return u < 0.6 ? [span * (0.5 - u / 0.6), 0] : [span * (-0.5 + smooth((u - 0.6) / 0.4)), Math.sin(Math.PI * (u - 0.6) / 0.4)]; };
def('climb', m => gen(m.dur, (t, u) => {
  const s = P(HANG, { hip: [0, 0.98, -0.02], rot: [6, 0, 0], spine: [4, 0, 0], sh: [0, 0, 0, 0] });
  const c = S(u); s.hip[0] += 0.03 * c; s.rot[1] = 8 * c; s.spine[1] = -10 * c;
  [['L', 'fR', 1, 0], ['R', 'fL', -1, 0.5]].forEach(([h, f, sg, o]) => {
    const [y, k] = climbPh(u + o, 0.45); s[h] = { ...s[h], at: [0.24 * sg, 1.82 + y, 0.28 - 0.1 * k], pole: [sg, -0.6, -0.2] };
    const [fy, fk] = climbPh(u + o + 0.1, 0.45); s[f] = Air([-0.15 * sg, 0.42 + fy, 0.2 - 0.1 * fk], { pitch: 10, pole: [-0.4 * sg, 0.3, 1] });
  });
  return solve(s);
}, 30, true), { ...AIR, face: 'effort' });
def('shimmy', m => gen(m.dur, (t, u) => {
  const s = P(HANG); const c = S(u);
  s.hip = add(s.hip, [0.04 * c, -0.02 * Math.abs(c), 0]); s.rot[2] = 4 * c; s.look = [2, 2.2, 1.5];
  [['L', 1, 0], ['R', -1, 0.5]].forEach(([h, sg, o]) => { const [x, k] = climbPh(u + o, 0.3); s[h] = { ...s[h], at: [0.28 * sg + x, 2.03 - 0.06 * k, 0.27 - 0.06 * k] }; });
  nudge(s.fL, [-0.06 * c, 0, 0]); nudge(s.fR, [-0.06 * c, 0, 0]);
  return solve(s);
}, 30, true), HANGM);

// ---------------------------------------------------------------- combinations
const mv = (name, limb, fn, o = {}) => def(name, fn, { limb, face: 'effort', ...o });
const chins = { L: chin('L'), R: chin('R') };
// Wing chun chain punches down the centre line, finished with a double palm.
mv('flurry', 'handL', m => {
  const base = g({ hip: [0, 0.8, 0.14], rot: [8, -10, 0], spine: [8, 5, 0], fL: { at: [0.18, 0, 0.42], yaw: -5 }, fR: { at: [-0.2, 0, -0.22], yaw: -35, pitch: 20 } });
  const keys = [[0, G]];
  const hs = [1.5, 1.42, 1.52, 1.36, 1.48, 1.4];
  m.hits.slice(0, -1).forEach((t, i) => {
    const L = i % 2 === 0, s = L ? 'L' : 'R', o = L ? 'R' : 'L', k = L ? 1 : -1;
    keys.push([t, g({ hip: [0.01 * k, 0.8 - (i % 2) * 0.015, 0.15 + i * 0.01], rot: [8, -10 - 10 * k, 0], spine: [9, 5 - 16 * k, -3 * k],
      [s]: fist(s, [0.03 * k, hs[i], 0.88], { palm: [-k, 0, 0], arc: 0.2 }), [o]: fist(o, [-0.08 * k, 1.3, 0.42], { palm: [k, 0.3, 0], arc: 0.2 }) }, base), i ? 'hit' : 'out']);
  });
  const last = m.hits[m.hits.length - 1];
  keys.push([last - 0.08, g({ hip: [0, 0.76, 0.1], rot: [6, -20, 0], spine: [6, 5, 0], L: palmS('L', [0.14, 1.25, 0.35]), R: palmS('R', [-0.12, 1.2, 0.3]) }, base), 'io']);
  const fin = g({ hip: [0, 0.74, 0.26], rot: [12, -5, 0], spine: [12, 5, 0], fL: { at: [0.18, 0, 0.6] }, fR: { at: [-0.2, 0, -0.3], yaw: -40, pitch: 15 }, L: palmS('L', [0.1, 1.4, 0.95]), R: palmS('R', [-0.1, 1.3, 0.95]) }, base);
  keys.push([last, fin, 'hit'], [last + 0.08, fin, 'out'], [m.dur, G]);
  return K(m, keys, { lag: { hip: -0.02, spine: -0.01, head: 0.02 } });
});
// Jab, elbow, spinning high kick.
mv('combo3', 'handL', m => {
  const [a, b, c] = m.hits;
  const spinArms = { L: H([0.15, 1.4, 0.25], { f: 'fist' }), R: H([-0.15, 1.4, 0.25], { f: 'fist' }) };
  const sp = (yaw, o) => g({ hip: [0.03, 0.92, 0.15], rot: [10, yaw, 0], spine: [5, -20, 0], lookW: 0, ...spinArms, fL: { at: [0.1, 0, 0.2], yaw: yaw + 20, step: 0 }, fR: AirP([-0.15, 0.35, 0.1], { pitch: 40, pole: [0, 0, 1] }), ...o });
  return K(m, [[0, G], [a, JAB, 'hit'], [a + 0.06, JAB, 'out'],
    [b - 0.08, g({ hip: [0, 0.82, 0.18], rot: [8, -30, 0], spine: [8, 0, 0], fL: { at: [0.14, 0, 0.48] }, R: chamber('R'), L: chin('L') })],
    [b, ELBOW, 'hit'], [b + 0.03, g({ spine: [6, 40, 8] }, ELBOW), 'out'],
    [b + 0.13, sp(-100, { fR: AirP([-0.2, 0.3, -0.05], { pitch: 40, pole: [0, 0, 1] }) }), 'lin'],
    [c - 0.09, sp(-195, { rot: [25, -195, 0], lookW: 0.6, fR: shin([0.3, 0.85, 0.5], [1, 0.5, 0.2], 20) }), 'lin'],
    [c, SPIN, 'lin'], [c + 0.07, g({ rot: [18, -290, -18], fR: { at: [-0.3, 1.38, 0.9] }, fL: { yaw: -260, step: 0 } }, SPIN), 'out'],
    [c + 0.2, sp(-360, { lookW: 1, R: H([-0.25, 1.3, 0.2], { f: 'fist' }), fR: { at: [-0.2, 0, -0.2], yaw: -400 } })],
    [m.dur, g({ rot: [4, -398, 0], fL: { yaw: -372 }, fR: { yaw: -422 } })]], { lag: { hip: -0.02, spine: -0.01, head: 0.02 } });
}, { limbs: ['handL', 'foreArmR', 'footR'] });

// ---------------------------------------------------------------- wire-fu
// `lift` = [t0, t1, metres] of baked height. The runtime gives it back when a script lifts the actor.
const LOAD = g({ hip: [0, 0.68, 0.05], rot: [20, -25, 0], spine: [12, 10, 0], L: H([0.32, 1.05, 0.0], { f: 'fist', pole: [0.6, -0.3, -1] }), R: H([-0.32, 1.05, -0.1], { f: 'fist', pole: [-0.6, -0.3, -1] }), fR: { pitch: 30 } });
const LANDG = g({ hip: [0, 0.7, 0], rot: [14, -30, 0], spine: [14, 12, 0] });
const airG = o => fly({ look: [0, 1.5, 5], lookW: 1, ch: { look: 0.5 }, ...o });

// Jump kick: drive the lead knee up and snap the rear leg through.
{
  const y = 1.45;
  const JK = airG({ hip: [0, y, 0.1], rot: [-18, 5, 0], spine: [14, 0, 0], fR: pushF([-0.03, y + 0.05, 1.0]), fL: kickF([0.14, y - 0.5, 0.05], { dir: [0, -0.7, 0.7], up: [0, 0.7, 0.7], pole: [0, 0.5, 1] }),
    L: O([0.3, y + 0.45, 0.3], { f: 'fist' }), R: O([-0.45, y + 0.25, -0.25], { f: 'knife', pole: [-0.6, -0.6, -0.6] }) });
  mv('jump_kick', 'footR', m => K(m, [[0, G], [0.1, LOAD, 'out'],
    [0.28, airG({ hip: [0, y - 0.1, 0.05], rot: [0, -15, 0], spine: [8, 8, 0], fL: kickF([0.12, y - 0.4, 0.35], { dir: [0, -0.6, 0.8], up: [0, 0.8, 0.6], pole: [0, 1, 1] }), fR: kickF([-0.12, y - 0.6, -0.15], { dir: [0, -0.8, 0.5], up: [0, 0.5, 0.8], pole: [0, 0.3, 1] }),
      L: O([0.25, y + 0.5, 0.3], { f: 'fist' }), R: O([-0.3, y + 0.6, 0.1], { f: 'fist' }) }), 'out'],
    [m.hit, JK, 'hit'], [m.hit + 0.1, g({ hip: [0, y - 0.03, 0.12] }, JK), 'out'],
    [0.72, airG({ hip: [0, 1.15, 0.05], rot: [0, -20, 0], spine: [10, 8, 0], fL: Air([0.13, 0.4, 0.25], { pitch: 20 }), fR: Air([-0.18, 0.45, -0.1], { pitch: 30 }), ...chins })],
    [0.84, LANDG, 'in'], [m.dur, G]], NOLAG).setTravel([0, 0, 2], u => clamp((u - 0.08) / 0.75, 0, 1)), { air: 1, lift: [0.1, 0.84, 0.5] });
}
// Flying side kick, body stretched long behind the heel.
{
  const y = 1.5;
  const FLYK = airG({ hip: [0, y, 0.1], rot: [0, -90, -62], spine: [8, 40, 22],
    fL: shin([0, y + 0.05, 1.02], [1, 0.15, 0], -15, { tilt: 15 }),
    fR: shin([-0.05, y - 0.22, 0.02], [0.3, -0.2, 1], 50),
    L: O([0.15, y + 0.15, 0.35], { f: 'knife', pole: [0.5, -1, 0] }), R: whipArm({ at: [-0.45, 1.9, 0.05], f: 'knife', pole: [-1, -0.2, -0.3] }) });
  mv('flying_kick', 'footL', m => K(m, [[0, G], [0.1, LOAD, 'out'],
    [0.3, airG({ hip: [0, y - 0.08, 0.05], rot: [0, -70, -20], spine: [6, 30, 10], fL: shin([0.02, y - 0.3, 0.35], [0.6, 0.6, 0.6], 0), fR: shin([-0.08, y - 0.55, -0.1], [0.4, 0.1, 1], 50),
      L: O([0.15, y + 0.4, 0.35], { f: 'knife' }), R: O([-0.2, y + 0.5, -0.1], { f: 'fist' }) }), 'out'],
    [m.hit, FLYK, 'hit'], [m.hit + 0.14, g({ hip: [0, y - 0.05, 0.12] }, FLYK), 'out'],
    [0.8, airG({ hip: [0, 1.15, 0.05], rot: [0, -50, -8], spine: [10, 20, 5], fL: Air([0.13, 0.45, 0.35], { pitch: 20 }), fR: Air([-0.18, 0.35, -0.2], { pitch: 30 }), ...chins })],
    [0.92, LANDG, 'in'], [m.dur, G]], NOLAG).setTravel([0, 0, 3.5], u => clamp((u - 0.08) / 0.75, 0, 1)), { air: 1, lift: [0.1, 0.92, 0.55] });
}
// Trinity's crane kick: rise, hang with both knees high, then drive through.
{
  const y = 1.6;
  const HANGC = airG({ hip: [0, y, 0], rot: [6, -15, 0], spine: [6, 8, 0],
    fL: shin([0.16, y - 0.22, 0.34], [0.3, 1, 1], 50),
    fR: shin([-0.2, y - 0.36, 0.18], [-0.5, 0.8, 1], 55),
    L: O([0.6, y + 0.5, 0.25], { f: 'claw', dir: [0.8, 0, 0.6], palm: [-0.3, -1, 0.3], pole: [0.3, -1, -0.3] }),
    R: O([-0.66, y + 0.58, -0.15], { f: 'knife', dir: [-1, -0.1, -0.2], palm: [0, -1, 0], pole: [-0.3, -1, -0.5] }) });
  const CK = airG({ hip: [0, y - 0.1, 0.15], rot: [-25, 10, 0], spine: [15, -5, 0], fR: pushF([0, y - 0.05, 1.05]), fL: kickF([0.15, y - 0.6, 0.0], { dir: [0, -0.7, 0.7], up: [0, 0.7, 0.7], pole: [0, 0.5, 1] }),
    L: O([0.4, y + 0.4, 0.2], { f: 'claw' }), R: O([-0.5, y + 0.3, -0.4], { f: 'knife', pole: [-0.5, 0.3, -1] }) });
  mv('crane_kick', 'footR', m => K(m, [[0, G], [0.14, LOAD, 'out'], [0.45, HANGC, 'out'],
    [0.95, g({ hip: [0, y + 0.04, 0.02], rot: [2, -25, 0], spine: [4, 14, 0], L: { at: [0.62, y + 0.55, 0.27], keep: 1 }, R: { at: [-0.68, y + 0.64, -0.17], keep: 1 } }, HANGC), 'lin'],
    [m.hit, CK, 'hit'], [m.hit + 0.12, g({ hip: [0, y - 0.15, 0.18] }, CK), 'out'], [1.42, LANDG, 'in'], [m.dur, G]], { ...NOLAG, fps: 60 })
    .setTravel([0, 0, 1.5], u => clamp((u - 0.08) / 0.8, 0, 1)), { air: 1, lift: [0.14, 1.42, 0.65], pose: 0.35 });
}
// Wall kick: two steps up the wall ahead, spring off and kick. The turn happens at 40% of the way to contact.
{
  const y = 1.25, t = 0.65, tw = t * 0.4;
  const WK = airG({ hip: [0, y, 0.1], rot: [-20, 15, 8], spine: [14, -8, 0], fR: pushF([0, y, 1.0]), fL: kickF([0.15, y - 0.5, 0.1], { dir: [0, -0.7, 0.7], up: [0, 0.7, 0.7], pole: [0, 0.5, 1] }),
    L: O([0.45, y + 0.45, 0.1], { f: 'knife' }), R: O([-0.45, y + 0.35, -0.35], { f: 'knife', pole: [-0.5, 0.3, -1] }) });
  mv('wall_kick', 'footR', m => K(m, [[0, G],
    [0.12, airG({ hip: [0, 1.05, 0], rot: [-10, 0, 0], spine: [5, 0, 0], fL: pushF([0.12, 0.6, 0.4]), fR: Air([-0.12, 0.3, -0.2], { pitch: 50 }), L: O([0.3, 1.5, 0.2], { f: 'open' }), R: O([-0.3, 1.6, 0.3], { f: 'open' }) }), 'out'],
    [tw, airG({ hip: [0, 1.15, -0.05], rot: [-25, 0, 0], spine: [15, 0, 0], fL: pushF([0.12, 0.75, 0.4]), fR: pushF([-0.12, 0.95, 0.4]), ...arms([0.35, 1.5, 0.3], { f: 'open' }) })],
    [0.45, airG({ hip: [0, y + 0.1, 0], rot: [-10, -20, 0], spine: [15, 10, 0], fR: kickF([-0.1, y - 0.3, 0.4], { dir: [0, -0.3, 1], up: [0, 1, 0.3], pole: [0, 1, 0.6] }), fL: kickF([0.14, y - 0.45, 0.0], { dir: [0, -0.7, 0.7], up: [0, 0.7, 0.7] }), ...arms([0.5, 1.6, 0.1], { f: 'knife' }) })],
    [t, WK, 'hit'], [t + 0.12, g({ hip: [0, y - 0.05, 0.12] }, WK), 'out'], [1.0, LANDG, 'in'], [m.dur, G]], NOLAG), { air: 1, lift: [0.1, 1.0, 0.3] });
}
// Superman punch: fake the knee, throw the leg back and launch the fist.
{
  const y = 1.25;
  const SM = airG({ hip: [0, y, 0.15], rot: [35, 20, 0], spine: [5, 25, 5], R: fist('R', [0, y + 0.3, 1.05], { palm: DN }), L: O([0.35, y + 0.2, -0.2], { f: 'fist', pole: [0.5, 0.3, -1] }),
    fR: Air([-0.15, y - 0.35, -0.6], { pitch: 70, pole: [0, -1, 0.5] }), fL: Air([0.15, y - 0.6, 0.15], { pitch: 50, pole: [0, 0.3, 1] }) });
  mv('superman', 'handR', m => K(m, [[0, G],
    [0.2, airG({ hip: [0, y - 0.1, 0.05], rot: [5, -35, 0], spine: [5, 0, 0], fR: kickF([-0.1, y - 0.5, 0.3], { dir: [0, -0.7, 0.7], up: [0, 0.7, 0.7], pole: [0, 1, 1] }), fL: Air([0.12, y - 0.85, -0.1], { pitch: 50 }),
      L: O([0.15, y + 0.5, 0.45], { f: 'fist' }), R: O([-0.35, y + 0.5, -0.2], { f: 'fist', pole: [-0.5, -0.3, -1] }) }), 'out'],
    [m.hit, SM, 'hit'], [m.hit + 0.1, g({ hip: [0, y - 0.05, 0.17] }, SM), 'out'], [0.72, LANDG, 'in'], [m.dur, G]], NOLAG)
    .setTravel([0, 0, 2], u => clamp((u - 0.05) / 0.75, 0, 1)), { air: 1, lift: [0.08, 0.72, 0.3] });
}
// Ground pound.
{
  const GP = g({ hip: [0, 0.42, 0.05], rot: [40, 5, 0], spine: [25, 10, 5], look: [0, 0.3, 2], lookW: 0.6,
    R: fist('R', [-0.05, 0.1, 0.6], { dir: [0, -1, 0.2], palm: LF, pole: [-1, 0.5, -0.2] }), L: H([0.6, 1.4, -0.3], { f: 'open', pole: [0.5, 0.5, -1] }),
    fL: { at: [0.32, 0, 0.25], yaw: 25, pole: [0.6, 0.3, 1] }, fR: Air([-0.22, 0.13, -0.45], { pitch: 70, pole: [-0.2, -1, 0.5], toe: -50 }) });
  mv('ground_pound', 'handR', m => K(m, [[0, G], [0.1, LOAD, 'out'],
    [0.32, airG({ hip: [0, 1.6, 0.05], rot: [-5, -20, 0], spine: [-15, -10, -5], R: O([-0.2, 2.6, 0.0], { f: 'fist', dir: [0, 1, -0.3], palm: LF, pole: [-0.5, 0.3, 1] }), L: O([0.35, 2.0, 0.35], { f: 'open' }),
      fL: leg([0.18, 0.5, 0.3], { pole: [0.2, 0.8, 1] }), fR: leg([-0.15, 0.4, -0.1], { pitch: 50 }) }), 'out'],
    [m.hit, GP, 'in3'], [m.hit + 0.2, g({ hip: [0, 0.45, 0.05], look: [0, 1.2, 4], lookW: 1 }, GP), 'out'], [m.dur, G]], NOLAG), { noik: 1, lift: [0.1, 0.5, 0.6] });
}

// ---------------------------------------------------------------- heavy single blows
const COCK = g({ hip: [-0.04, 0.74, -0.15], rot: [6, -70, -4], spine: [6, -25, -8], R: fist('R', [-0.5, 1.25, -0.35], { palm: UP, pole: [-0.8, 0.3, -1] }),
  L: O([0.1, 1.4, 0.55], { f: 'knife', dir: [0, 1, 0.3], palm: [-0.5, 0, 1], pole: [0.5, -1, 0] }), fL: { at: [0.15, 0, 0.35] }, fR: { at: [-0.28, 0, -0.4], yaw: -80 } });
const CHARGE = g({ hip: [0.03, 0.72, 0.25], rot: [14, 25, 0], spine: [12, 35, 8], fL: { at: [0.16, 0, 0.62], yaw: 5 }, fR: { at: [-0.18, 0, -0.35], yaw: -20, pitch: 35 },
  R: fist('R', [0, 1.38, 1.0], { palm: [1, -0.3, 0] }), L: chamber('L') });
mv('charge_punch', 'handR', m => {
  const s = K(m, [[0, G], [0.25, COCK, 'out'], [0.4, g({ rot: [6, -76, -5], spine: [6, -30, -10], hip: [-0.05, 0.72, -0.18] }, COCK)], [m.hit, CHARGE, { all: 'hit', L: 'in' }],
    [m.hit + 0.18, g({ spine: [14, 40, 8] }, CHARGE), 'out'], [m.dur, G]], { lag: { hip: -0.03, spine: -0.015, head: 0.02 } });
  over(s, t => env(t, 0.2, 0.28, 0.38, 0.44), (e, k, t) => e.bend([1.5 * jit(t, 18) * k, 2 * jit(t, 15, 2) * k, 0]));
  return s;
}, { face: 'rage' });
// One-inch punch: fingertips on the chest, then the whole body fires through the fist.
{
  const pre = g({ hip: [0, 0.88, 0.08], rot: [2, 5, 0], spine: [3, 15, 0], fL: { at: [0.16, 0, 0.3], yaw: 0 }, fR: { at: [-0.2, 0, -0.2], yaw: -40 },
    R: W([0, 1.36, 0.52], { f: 'knife', dir: FW, palm: LF, pole: [-0.4, -1, -0.3] }), L: H([0.22, 1.2, 0.18], { f: 'knife', dir: FW, palm: [-0.5, 1, 0], pole: [0.4, -0.5, -1] }) });
  const OI = g({ hip: [0.02, 0.86, 0.16], rot: [6, 30, 0], spine: [6, 30, 4], fR: { at: [-0.16, 0, -0.15], yaw: -10, pitch: 35 }, R: fist('R', [0, 1.36, 0.66], { palm: LF, pole: [-0.4, -1, -0.3] }), L: chamber('L') }, pre);
  mv('one_inch', 'handR', m => K(m, [[0, G], [0.16, pre, 'out'], [0.25, g({ rot: [2, -5, 0], spine: [3, 8, 0], R: W([0, 1.36, 0.5], { f: 'fist', dir: [0, 0.8, 0.6], palm: LF, pole: [-0.4, -1, -0.3] }) }, pre)],
    [m.hit, OI, 'drive'], [m.hit + 0.25, OI, 'out'], [m.dur, G]], NOLAG));
}

// ---------------------------------------------------------------- telegraphs and taunts
const WL = g({ hip: [-0.03, 0.82, -0.1], rot: [2, -55, 0], spine: [2, -15, -5], R: fist('R', [-0.35, 1.42, -0.25], { palm: LF, pole: [-0.6, -0.4, -1] }), L: O([0.1, 1.4, 0.5], { f: 'fist' }) });
def('windup_light', m => K(m, [[0, G], [0.25, WL, 'out'], [m.dur, g({ rot: [2, -60, 0], spine: [2, -20, -6] }, WL)]], NOLAG), { face: 'angry' });
const WH = g({ hip: [-0.05, 0.72, -0.15], rot: [-4, -70, -6], spine: [-10, -25, -10], R: fist('R', [-0.4, 1.75, -0.4], { dir: [0, 1, -0.3], palm: LF, pole: [-1, 0, -0.5] }),
  L: O([0.15, 1.4, 0.55], { f: 'claw', dir: [0, 0.5, 1], palm: [-0.3, -0.5, 1], pole: [0.5, -1, 0] }), fL: { at: [0.15, 0, 0.35] }, fR: { at: [-0.28, 0, -0.4], yaw: -80 } });
def('windup_heavy', m => over(K(m, [[0, G], [0.35, WH, 'back'], [m.dur, g({ rot: [-6, -78, -8], spine: [-14, -30, -12], hip: [-0.05, 0.7, -0.18] }, WH)]], NOLAG),
  t => env(t, 0.3, 0.4), (e, k, t) => e.bend([2 * jit(t, 16) * k, 2 * jit(t, 13, 1) * k, 0])), { face: 'rage' });
// Telegraphs matched to the blow that follows. The runtime picks one from the pending move.
const WU = (name, like, pose, more, o = {}) => variant(name, m => {
  const heavy = like === 'windup_heavy', t = heavy ? 0.35 : 0.25;
  const s = K(m, [[0, G], [t, pose, heavy ? 'back' : 'out'], [m.dur, g(more, pose)]], NOLAG);
  return heavy ? over(s, tt => env(tt, 0.3, 0.4), (e, k, tt) => e.bend([1.5 * jit(tt, 16) * k, 1.5 * jit(tt, 13, 1) * k, 0]), o.pin) : s;
}, { dur: like === 'windup_heavy' ? 0.7 : 0.45, face: like === 'windup_heavy' ? 'rage' : 'angry' });
// Lead hand drawn back for a hook or jab.
WU('windup_l', 'windup_light', g({ hip: [0.03, 0.82, -0.06], rot: [4, -15, 3], spine: [4, 35, 6], L: fist('L', [0.48, 1.42, 0.05], { dir: [-0.3, 0.2, 1], palm: RT, pole: [1, 0.1, -0.5] }), R: chin('R') }), { rot: [4, -10, 3], spine: [4, 42, 7] });
WU('windup_l_h', 'windup_heavy', g({ hip: [0.05, 0.74, -0.12], rot: [0, 15, 6], spine: [-6, 40, 10], L: fist('L', [0.55, 1.6, -0.3], { dir: [0, 1, -0.2], palm: RT, pole: [1, 0, -0.5] }),
  R: O([-0.12, 1.4, 0.5], { f: 'claw', dir: [0, 0.5, 1], palm: [0.3, -0.5, 1], pole: [-0.5, -1, 0] }), fL: { at: [0.25, 0, 0.25], yaw: 30 }, fR: { at: [-0.22, 0, -0.3], yaw: -20 } }), { rot: [0, 22, 8], spine: [-8, 46, 12], hip: [0.05, 0.72, -0.14] });
// Sinking for an uppercut.
WU('windup_low', 'windup_light', g({ hip: [-0.04, 0.7, -0.05], rot: [14, -50, -6], spine: [14, -10, -10], R: fist('R', [-0.3, 0.85, 0.0], { palm: UP, pole: [-0.4, -0.6, -1] }), L: O([0.12, 1.3, 0.45], { f: 'fist' }) }), { hip: [-0.05, 0.67, -0.06] });
// Raised for a hammer blow.
WU('windup_high', 'windup_light', g({ hip: [0, 0.88, -0.04], rot: [-4, -35, 0], spine: [-8, -8, -6], R: fist('R', [-0.2, 1.9, -0.05], { dir: [0, 0.6, -0.8], palm: LF, pole: [-0.4, 0.5, 1] }), L: O([0.12, 1.4, 0.5], { f: 'fist' }) }), { spine: [-10, -10, -6] });
// Rear knee chambered.
const kickLoad = (o = {}) => g({ hip: [0.05, 0.9, -0.05], rot: [-6, -15, 3], spine: [8, 8, -2], ...chins, fL: { at: [0.12, 0, 0.05], yaw: 15 }, fR: shin([-0.1, 0.5, 0.15], [0, 1, 0.6], 25), ...o });
WU('windup_kick', 'windup_light', kickLoad(), { rot: [-8, -15, 3], fR: { at: [-0.1, 0.56, 0.18] } });
WU('windup_kick_h', 'windup_heavy', kickLoad({ hip: [0.05, 0.88, -0.05], rot: [0, 25, 14], spine: [8, -25, -8], L: O([0.15, 1.45, 0.5], { f: 'fist' }), R: O([-0.5, 1.2, -0.35], { f: 'fist', pole: [-0.6, -0.4, -1] }),
  fL: { at: [0.12, 0, 0.05], yaw: 65 }, fR: shin([-0.45, 0.62, -0.05], [0.6, 0.5, 1], 50) }), { rot: [0, 30, 16], fR: { at: [-0.45, 0.68, -0.02] } });
WU('windup_side', 'windup_heavy', g({ hip: [-0.05, 0.88, -0.12], rot: [0, -80, -12], spine: [6, 32, 10], ...chins, fR: { at: [-0.1, 0, -0.15], yaw: -100 }, fL: shin([0.0, 0.62, 0.1], [0.3, 1, 0.6], 10) }), { rot: [0, -85, -16], fL: { at: [0.0, 0.68, 0.12] } });
// Turning away over the rear shoulder.
WU('windup_spin', 'windup_heavy', g({ hip: [0, 0.8, -0.05], rot: [10, -95, 0], spine: [8, -20, 0], lookW: 1, ...chins, fL: { at: [0.12, 0, 0.15], yaw: -90, pitch: 25 }, fR: { at: [-0.15, 0, -0.2], yaw: -130 } }), { rot: [12, -105, 0] });
WU('windup_sweep', 'windup_heavy', g({ hip: [0.03, 0.52, -0.02], rot: [25, -90, 8], spine: [18, 15, -5], L: W([0.4, 0.12, 0.2], { f: 'flat', dir: FW, palm: DN, pole: [1, 0.5, -0.3] }), R: H([-0.5, 1.3, 0.1], { f: 'knife', pole: [-0.5, -1, -0.3] }),
  fL: { at: [0.15, 0, 0.1], yaw: -40, pitch: 25 }, fR: { at: [-0.5, 0, -0.3], yaw: -110, pitch: 30 } }), { hip: [0.03, 0.48, -0.02], rot: [25, -100, 8] }, { pin: { fL: 1, fR: 1, L: 1 } });
WU('windup_rush', 'windup_heavy', g({ hip: [0, 0.7, -0.1], rot: [28, -15, 0], spine: [12, 8, 0], L: O([0.3, 0.95, 0.45], { f: 'open', pole: [1, -0.5, -0.3] }), R: O([-0.3, 0.95, 0.4], { f: 'open', pole: [-1, -0.5, -0.3] }), fL: { at: [0.2, 0, 0.3] }, fR: { at: [-0.22, 0, -0.45], yaw: -40, pitch: 30 } }), { hip: [0, 0.67, -0.14], rot: [32, -15, 0] });
WU('windup_grab', 'windup_heavy', g({ hip: [0, 0.8, -0.08], rot: [12, -10, 0], spine: [8, 5, 0], L: O([0.45, 1.4, 0.3], { f: 'claw', dir: [0, 0.5, 1], palm: [-0.5, 0, 1] }), R: O([-0.45, 1.4, 0.3], { f: 'claw', dir: [0, 0.5, 1], palm: [0.5, 0, 1] }) }), { L: { at: [0.5, 1.45, 0.3], keep: 1 }, R: { at: [-0.5, 1.45, 0.3], keep: 1 } });
// Taunt: roll the neck, drop the guard and spread the arms.
def('taunt', m => {
  const T0 = g({ hip: [0, 0.92, -0.03], rot: [-3, -20, 0], spine: [-6, 12, 0], head: [-8, 0, 0], ...sym(O([0.55, 1.15, 0.2], { f: 'open', dir: [0.6, 0.2, 0.6], palm: [0, 1, 0.2], pole: [0.5, -1, -0.3] })) });
  return K(m, [[0, G], [0.3, g({ head: [0, 0, 22], L: O([0.3, 1.05, 0.2], { f: 'loose' }), R: O([-0.3, 1.05, 0.1], { f: 'loose' }) }, T0), 'out'], [0.5, g({ head: [10, 0, -20], L: O([0.3, 1.05, 0.2], { f: 'loose' }), R: O([-0.3, 1.05, 0.1], { f: 'loose' }) }, T0)],
    [0.75, T0, 'back'], [1.15, g({ head: [-10, 8, 5], L: { at: [0.58, 1.22, 0.2], keep: 1 }, R: { at: [-0.58, 1.22, 0.2], keep: 1 } }, T0)], [m.dur, G]]);
}, { face: 'smirk' });

// ---------------------------------------------------------------- signature dodges
// The backward bullet dodge. Deepest lean from 45% to about 62%.
{
  const feet = { fL: { at: [0.36, 0, 0.12], yaw: 35, pole: [0.8, 0.2, 1] }, fR: { at: [-0.36, 0, 0.05], yaw: -35, pole: [-0.8, 0.2, 1] } };
  const MD = st({ hip: [0, 0.58, -0.15], rot: [-55, 8, 6], spine: [-32, 12, 8], look: null, lookW: 0, head: [28, 10, 0], ch: { look: 0 }, ...feet,
    R: O([-0.3, 1.25, -0.45], { f: 'open', pole: [-1, -0.3, 0] }), L: O([0.62, 0.5, -0.6], { f: 'open', pole: [0.5, -0.5, -0.5] }) });
  const MD2 = st({ hip: [0.02, 0.54, -0.17], rot: [-58, 12, 8], spine: [-35, 16, 10], head: [30, 18, 0], R: { at: [-0.36, 1.22, -0.55], keep: 1 }, L: { at: [0.64, 0.42, -0.68], keep: 1 } }, MD);
  const M0 = st({ hip: [0, 0.9, 0], rot: [0, 0, 0], ...sym(O([0.3, 1.1, 0.2], { f: 'open' })), fL: { at: [0.2, 0, 0.05], yaw: 15 }, fR: { at: [-0.2, 0, 0], yaw: -15 } });
  def('matrix_dodge', m => K(m, [[0, M0],
    [0.45, st({ hip: [0, 0.72, -0.08], rot: [-18, 4, 3], spine: [-15, 6, 4], head: [12, 5, 0], R: O([-0.35, 1.45, 0.0], { f: 'open', pole: [-1, -0.5, 0] }), L: O([0.5, 1.0, -0.1], { f: 'open', pole: [0.5, -0.5, -0.5] }) }, MD), 'out'],
    [1.08, MD, 'out'], [1.5, MD2, 'lin'],
    [1.95, st({ hip: [0, 0.75, -0.05], rot: [5, 0, 0], spine: [12, 0, 0], look: [0, 1.5, 4], lookW: 0.8, head: [0, 0, 0], ...sym(O([0.35, 1.1, 0.25], { f: 'open' })), ...feet })],
    [m.dur, M0]], { fps: 60, lag: { hip: -0.03, spine: 0, head: 0.05, arm: 0.04 } }), { pose: 0.45, face: 'effort', noik: 1 });
}
// Agent dodge: sharp, economical slips of the upper body.
def('agent_dodge', m => {
  const A = o => g(o, GUARD_A);
  return K(m, [[0, GUARD_A], [0.1, A({ hip: [0.12, 0.86, -0.05], rot: [0, -20, 10], spine: [-8, 10, 25], head: [0, 0, -10] }), 'snap'], [0.22, A({ hip: [0.13, 0.86, -0.05], rot: [0, -20, 10], spine: [-8, 10, 26], head: [0, 0, -10] })],
    [0.34, A({ hip: [-0.12, 0.84, -0.08], rot: [-4, -30, -10], spine: [-14, 5, -25], head: [5, 0, 10] }), 'snap'], [0.48, A({ hip: [-0.12, 0.84, -0.08], rot: [-4, -30, -10], spine: [-14, 5, -26], head: [5, 0, 10] })], [m.dur, GUARD_A]], RIGID);
}, { fade: 0.04, face: 'focus' });

// ---------------------------------------------------------------- more reactions
const flail = { L: arm([0.55, 1.6, 0.3], { f: 'open', pole: [1, -0.5, 0] }), R: arm([-0.55, 1.5, 0.35], { f: 'open', pole: [-1, -0.5, 0] }) };
const splay = { fL: leg([0.18, 0.35, 0.4], { pole: [0.1, 0.5, 1] }), fR: leg([-0.18, 0.22, 0.2], { pole: [-0.1, 0.5, 1] }) };
// Thrown: hurled backward through the air, twisting, onto the back.
def('thrown', m => fallBack(m, { h: 0.4, drop: 0.1, land: 0.7, roll: 35, spin: -60, travel: 2.5, mirror: false }), { face: 'pain', fade: 0.05, end: 'down', noik: 1, thud: 0.7 });
// Slammed back into a wall, pinned for a beat, sagging, then peeling off.
{
  const WS = st({ hip: [0, 0.95, -0.15], rot: [-6, 0, 0], spine: [-8, 0, 0], look: null, lookW: 0, head: [-15, 10, 5], ch: { look: 0 },
    L: W([0.55, 1.45, -0.2], { f: 'open', pole: [0.5, -1, 0] }), R: W([-0.55, 1.32, -0.2], { f: 'open', pole: [-0.5, -1, 0] }),
    fL: Air([0.18, 0.14, 0.05], { pitch: 30 }), fR: Air([-0.18, 0.12, -0.05], { pitch: 30 }) });
  const sag = st({ hip: [0, 0.8, -0.14], rot: [4, 0, 3], spine: [14, 0, 4], head: [22, 8, 5], L: W([0.45, 1.05, -0.18], { f: 'open', pole: [0.5, -1, 0] }), R: W([-0.42, 0.98, -0.15], { f: 'open', pole: [-0.5, -1, 0] }),
    fL: { at: [0.18, 0, 0.15] }, fR: { at: [-0.18, 0, 0.05] } }, WS);
  const off = st({ hip: [0, 0.76, -0.06], rot: [16, -12, 0], spine: [26, 5, 0], look: null, lookW: 0, head: [12, 0, 0], L: H([0.25, 1.05, 0.3], { f: 'loose' }), R: H([-0.22, 1.08, 0.28], { f: 'loose' }), fL: { at: [0.16, 0, 0.22] }, fR: { at: [-0.18, 0, -0.2] } });
  const lag = { lag: { hip: 0, spine: 0, head: 0.02, arm: 0 } };
  def('wall_slam', m => K(m, [[0, G], [0.09, WS, 'out3'], [0.17, st({ head: [22, 5, 0], spine: [6, 0, 0] }, WS), 'out'], [0.4, sag, 'in'], [0.62, off], [m.dur, G]], lag), { face: 'pain', fade: 0.04 });
  // Shoulder first, twisted against the wall.
  const WT = st({ rot: [-4, -35, 4], spine: [-6, -25, 6], head: [-10, -35, 8], L: W([0.2, 1.35, 0.05], { f: 'open', pole: [0.5, -1, 0] }), R: W([-0.45, 1.5, -0.22], { f: 'open', pole: [-0.5, -1, 0] }) }, WS);
  variant('wall_slam2', m => K(m, [[0, G], [0.09, WT, 'out3'], [0.17, st({ head: [18, -25, 5], spine: [8, -20, 6] }, WT), 'out'],
    [0.42, st({ rot: [8, -30, 4], spine: [18, -10, 4], head: [20, -10, 5], L: H([0.2, 1.1, 0.25], { f: 'loose' }) }, sag), 'in'], [0.64, off], [m.dur, G]], lag), { dur: 1, face: 'pain', fade: 0.04 });
}
// Convulsions.
export function convulse(m, base, o = {}) {
  const k = o.k ?? 1, w = o.w || (t => env(t, 0, 0.08, m.dur - 0.35, m.dur));
  const s = gen(m.dur, (t, u) => {
    const e = w(t, u) * k, sp = structuredClone(base), j = (f, sd) => (o.loop ? Math.sin(TAU2 * (Math.round(f * m.dur) * u) + sd) : jit(t, f, sd)) * e;
    sp.hip = add(sp.hip, [0.02 * j(9, 1), 0.015 * j(11, 2), 0.02 * j(8, 3)]);
    sp.spine = add(sp.spine, [8 * j(10, 4) + 6 * j(2, 5), 12 * j(7, 6) + 10 * j(1.5, 7), 8 * j(9, 8)]);
    sp.head = add(sp.head || [0, 0, 0], [14 * j(8, 9), 20 * j(6, 10) + 15 * j(1.3, 11), 10 * j(9, 12)]);
    sp.sh = [10 * j(10, 13), 6 * j(8, 14), 10 * j(11, 15), 6 * j(7, 16)];
    nudge(sp.L, [0.06 * j(9, 17), 0.08 * j(7, 18) + 0.08 * j(2, 19), 0.06 * j(8, 20)]);
    nudge(sp.R, [0.06 * j(8, 21), 0.08 * j(9, 22) + 0.08 * j(2.3, 23), 0.06 * j(10, 24)]);
    sp.ch = { ...sp.ch, mouth: clamp(0.5 + 0.4 * j(5, 3), 0, 1) * Math.min(1, e) };
    return solve(sp);
  }, 40, !!o.loop);
  return s;
}
const TAU2 = Math.PI * 2;
export const ZAP = st({ hip: [0, 0.97, 0], rot: [-6, 0, 0], spine: [-18, 0, 0], look: null, lookW: 0, head: [-25, 0, 0], ch: { look: 0 },
  ...sym(H([0.5, 1.3, 0.15], { f: 'claw', pole: [0.5, -1, -0.3] })), ...legs({ at: [0.16, 0, 0], yaw: 12, pitch: 15 }) });
def('electrocute', m => convulse(m, ZAP).from(solve(STAND), 0.06).to(solve(STAND), 0.3), { face: 'pain', fade: 0.05, alt: { sit: 'spasm_sit', sitbound: 'spasm_sitb', lie: 'spasm_lie', down: 'spasm_down', chair: 'spasm_chair' } });
variant('electrocute_loop', m => convulse(m, ZAP, { loop: 1, w: () => 1 }), { dur: 1.5, loop: true, face: 'pain', fade: 0.05 });
// Juggled in the air by combat.
variant('launched_air', m => live(m.dur, fly({ hip: [0, 1.0, -0.1], rot: [-60, -8, 5], spine: [8, 5, 0], head: [15, 0, 0], ...flail, ...splay }), (s, u) => {
  const a = S(u), b = S(u, 1, 0.25); nudge(s.L, [0, 0.08 * a, 0.06 * b]); nudge(s.R, [0, -0.08 * a, -0.06 * b]); nudge(s.fL, [0, 0.06 * b, 0.1 * a]); nudge(s.fR, [0, -0.06 * b, -0.1 * a]); s.spine = add(s.spine, [5 * a, 0, 0]);
}, { fps: 20, life: 0 }), { dur: 1, loop: true, ...AIR, face: 'pain' });

// ---------------------------------------------------------------- the One
const CALM = st({ hip: [0, 0.965, 0], ...legs({ at: [0.14, 0, 0], yaw: 10 }) });
export const STOP = st({ rot: [0, 8, 0], spine: [-2, 8, 0], R: W([-0.14, 1.5, 0.56], { f: 'open', dir: [0, 1, 0.15], palm: FW, pole: [-0.6, -1, 0] }),
  fL: { at: [0.14, 0, -0.06], yaw: 15 }, fR: { at: [-0.14, 0, 0.1], yaw: -5 } }, CALM);
def('stop_bullets', m => K(m, [[0, CALM], [0.35, st({ R: { at: [-0.14, 1.52, 0.6], keep: 1 }, spine: [0, 10, 0] }, STOP), 'out3'], [0.6, STOP], [m.dur, STOP]]), { face: 'focus', events: [[0.3, 'stop']] });
def('inspect_bullet', m => {
  const look = [0, 1.55, 0.4];
  const reachB = st({ R: W([-0.08, 1.5, 0.6], { f: 'pinch', dir: [0, 0.5, 1], palm: [1, 0, 0], pole: [-0.6, -1, 0] }), look: [-0.05, 1.6, 0.7], lookW: 1, ch: { look: 0 } }, STOP);
  const hold1 = st({ rot: [0, 5, 0], spine: [2, 5, 0], R: W([-0.06, 1.45, 0.36], { f: 'pinch', dir: [0.2, 1, 0.3], palm: [0.6, 0, -0.8], pole: [-0.5, -1, 0] }), look: look, lookW: 1, head: [5, 0, 6], ch: { look: 0 } }, STOP);
  const hold2 = st({ R: W([-0.04, 1.47, 0.36], { f: 'pinch', dir: [0.3, 1, 0.2], palm: [1, 0, 0.2], pole: [-0.7, -1, 0] }), head: [5, 0, -5] }, hold1);
  const drop = st({ R: W([-0.1, 1.4, 0.38], { f: 'open', dir: [0.3, 0.6, 0.6], palm: [0.5, -0.5, 0.5], pole: [-0.6, -1, 0] }), look: [0, 1.0, 0.6], lookW: 1, head: [0, 0, 0] }, hold1);
  return K(m, [[0, STOP], [0.4, reachB], [0.55, reachB], [1.0, hold1], [1.6, hold2], [1.85, hold2], [2.0, drop, 'out'], [m.dur, CALM]]);
}, { face: 'focus', events: [[0.5, 'take'], [1.95, 'drop']] });
def('absorb_dive', m => {
  const AD = fly({ hip: [0, 1.2, 0], rot: [78, 0, 0], spine: [-6, 0, 0], head: [-40, 0, 0], ...arms([0.2, 1.98, 0.15], { f: 'open', pole: [1, 0, 0] }),
    fL: leg([0.12, 0.12, -0.05], { pitch: 70 }), fR: leg([-0.14, 0.25, -0.2], { pitch: 70 }) });
  return K(m, [[0, CALM], [0.12, st({ hip: [0, 0.78, 0.05], rot: [25, 0, 0], spine: [10, 0, 0], ...sym(H([0.3, 1.05, -0.25], { f: 'open' })) }, CALM), 'out'],
    [0.35, fly({ rot: [60, 0, 0], hip: [0, 1.15, 0] }, AD), 'out'], [0.6, AD], [m.dur, fly({ rot: [84, 0, 0] }, AD)]], NOLAG).setTravel([0, 0, 5], u => u * u);
}, { ...AIR, face: 'focus', fade: 0.06 });
def('burst_out', m => {
  const BO = st({ hip: [0, 0.97, 0], rot: [-5, 0, 0], spine: [-18, 0, 0], look: null, lookW: 0, head: [-30, 0, 0], ch: { look: 0, mouth: 0.6 },
    ...sym(H([0.72, 1.42, -0.08], { f: 'open', dir: [1, -0.1, 0], palm: [0, -0.3, 1], pole: [0, -1, -0.3] })), ...legs({ at: [0.22, 0, 0], yaw: 15 }) });
  const curl = st({ hip: [0, 0.85, 0], rot: [15, 0, 0], spine: [30, 0, 0], look: null, lookW: 0, head: [25, 0, 0], ch: { look: 0 }, ...sym(H([-0.05, 1.25, 0.25], { f: 'fist', pole: [1, -0.5, 0] })), ...legs({ at: [0.22, 0, 0], yaw: 15 }) });
  const settle = st({ look: [0, 0.6, 1.5], lookW: 0.8, ...sym(H([0.3, 0.98, 0.12], { f: 'open' })) }, CALM);
  return K(m, [[0, curl], [0.18, BO, 'snap'], [0.8, st({ spine: [-14, 0, 0], head: [-22, 0, 0], ch: { mouth: 0.2 } }, BO)], [1.4, settle], [m.dur, CALM]], NOLAG);
}, { face: 'effort', fade: 0.05 });
// Held open while light tears a body apart from inside: arms flung wide, chest driven forward,
// head only a little back. The runtime lays the tremor over this (anim/strain.js).
const SPLAY = [0.12, 0.14, 0.12, 0.16, 0.2, 1, 0.25];
const TORN = st({ hip: [0, 0.95, 0.05], rot: [8, 0, 0], spine: [-24, 0, 0], look: null, lookW: 0, head: [6, 0, 0], sh: [6, -18, 6, -18], ch: { look: 0, mouth: 0.75, face: 1 },
  L: W([0.73, 1.34, -0.1], { f: SPLAY, dir: [1, -0.1, -0.2], palm: [0.2, -0.5, 1], pole: [0, -1, -0.5], lim: 1.6 }),
  R: W([-0.73, 1.38, -0.08], { f: SPLAY, dir: [-1, -0.06, -0.2], palm: [-0.2, -0.5, 1], pole: [0, -1, -0.5], lim: 1.6 }),
  fL: { at: [0.2, 0, 0.06], yaw: 14 }, fR: { at: [-0.2, 0, -0.06], yaw: -14 } });
variant('torn', m => live(m.dur, TORN, (s, u) => {
  const a = S(u), b = S(u, 2, 0.2), c = S(u, 1, 0.4);
  s.spine = add(s.spine, [-2.5 * a, 2 * c, 1.2 * b]); s.head = add(s.head, [1.5 * a - 1 * b, 3 * c, 2 * b]);
  s.hip = add(s.hip, [0.006 * c, 0.004 * a, 0.008 * a]);
  s.sh = [6 + 2 * a, -18 - 3 * a, 6 + 2 * b, -18 - 3 * a];
  nudge(s.L, [0, 0.025 * a + 0.01 * b, -0.02 * a]); nudge(s.R, [0, 0.02 * a - 0.012 * b, -0.02 * a]);
  s.ch.mouth = 0.7 + 0.15 * b;
}, { fps: 20, life: 0 }), { dur: 2, loop: true, face: 'rage', full: 1 });
// Takeoff: gather, look up, launch.
const LAUNCH = fly({ hip: [0, 1.05, 0], rot: [0, 0, 0], spine: [-5, 0, 0], head: [-35, 0, 0], R: arm([-0.15, 2.0, 0.1], { f: 'fist', pole: [-1, 0, 0] }), L: arm([0.27, 0.95, 0.0], { f: 'fist' }),
  fL: leg([0.1, 0.12, -0.03], { pitch: 70 }), fR: leg([-0.12, 0.3, 0.1], { pitch: 60 }) });
def('takeoff', m => K(m, [[0, CALM], [0.3, st({ hip: [0, 0.78, -0.03], rot: [15, 0, 0], spine: [8, 0, 0], look: [0, 5, 2], lookW: 1, ...sym(H([0.32, 1.0, -0.05], { f: 'fist' })), ...legs({ at: [0.18, 0, 0], yaw: 12 }) }, CALM)],
  [0.45, LAUNCH, 'out'], [0.8, LAUNCH], [m.dur, HOVER]], NOLAG), { ...AIR, face: 'focus', events: [[0.4, 'launch']] });
def('takeoff_air', m => K(m, [[0, fly({}, JUMP)], [0.2, LAUNCH, 'out'], [0.8, LAUNCH], [m.dur, HOVER]], NOLAG), { ...AIR, dur: 1.2, face: 'focus' });
// Rise: the body lifts from the floor as one piece, pivoting on the heels.
def('rise', m => {
  // heels travel from z = 0.85 to the origin as the body comes upright
  const body = a => { const r = -a * Math.PI / 180, hz = 0.85 * (-a / 88); return fly({ hip: [0, 0.08 + 0.9 * Math.cos(r), hz - 0.9 * Math.sin(r)], rot: [a, 0, 0], ...arms([0.3, 0.98, 0.0]), ...bothLegs([0.12, 0.1, 0], { pitch: 10 }) }); };
  const lying = P(DOWN, { head: [0, 0, 0], ch: { look: 0 } });
  const s = K(m, [[0, lying], [0.5, P(body(-86), { hip: [0, 0.16, 0], head: [0, 0, 0] })], [1.0, body(-65), 'in'], [1.5, body(-35), 'lin'], [2.0, body(-5), 'out'], [m.dur, CALM]], RIGID);
  return s.floor();
}, { start: 'down', noik: 1, full: 1 });
def('power_up', m => {
  const gather = st({ hip: [0, 0.85, 0], rot: [10, 0, 0], spine: [20, 0, 0], look: null, lookW: 0, head: [25, 0, 0], ch: { look: 0 }, ...sym(H([0.12, 1.15, 0.25], { f: 'fist', pole: [1, -0.5, 0] })), ...legs({ at: [0.25, 0, 0], yaw: 20 }) });
  const burst = st({ hip: [0, 0.84, 0], rot: [-4, 0, 0], spine: [-16, 0, 0], look: null, lookW: 0, head: [-25, 0, 0], ch: { look: 0, mouth: 1 }, sh: [8, -8, 8, -8], ...sym(H([0.45, 1.08, -0.05], { f: 'fist', pole: [1, 0, -0.5] })), ...legs({ at: [0.28, 0, 0], yaw: 20 }) });
  const s = K(m, [[0, G], [0.4, gather], [0.55, burst, 'snap'], [1.15, st({ spine: [-12, 0, 0], head: [-15, 0, 0] }, burst)], [m.dur, G]], NOLAG);
  return over(s, t => env(t, 0.55, 0.6, 1.05, 1.2), (e, k, t) => e.bend([2.5 * jit(t, 14) * k, 2 * jit(t, 11, 2) * k, 2 * jit(t, 12, 4) * k]));
}, { face: 'rage' });

// One-handed strikes used while the guard is `guard_one`.
{
  const one = o => g(o, GUARD_ONE);
  const P1 = one({ hip: [0, 0.9, 0.12], rot: [4, -45, 0], spine: [4, -8, 0], fL: { at: [0.12, 0, 0.35] }, fR: { pitch: 20 }, L: palmS('L', [0.02, 1.4, 0.85]) });
  def('one_palm', m => strike(m, { base: GUARD_ONE, hit: P1, hold: 0.12 }), { dur: 0.45, hits: [0.16], limb: 'handL' });
  const F1 = one({ hip: [0, 0.91, 0.1], rot: [3, -40, 0], spine: [3, 5, 0], fL: { at: [0.12, 0, 0.32] }, L: fist('L', [0.06, 1.55, 0.82], { dir: [0.1, 0.4, 1], palm: [-0.6, 0.7, -0.3], pole: [0.5, -1, 0] }) });
  def('one_flick', m => strike(m, { base: GUARD_ONE, wind: one({ hip: [0, 0.92, 0.05], L: fist('L', [-0.04, 1.45, 0.34], { dir: [-0.4, 0.9, 0.2], palm: [-0.5, 0, -0.8], pole: [0.4, -1, 0.4] }) }), windT: 0.07, windE: 'io', hit: F1, after: g({ L: { at: [0.16, 1.5, 0.8], keep: 1 } }, F1) }), { dur: 0.45, hits: [0.17], limb: 'handL' });
  const I0 = one({ hip: [0, 0.92, 0.1], rot: [2, -40, 0], spine: [2, 0, 0], fL: { at: [0.12, 0, 0.3] }, L: W([0, 1.38, 0.52], { f: 'knife', dir: FW, palm: RT, pole: [0.4, -1, -0.3] }) });
  const I1 = one({ hip: [0, 0.9, 0.18], rot: [5, -60, 0], spine: [5, -15, 0], fL: { at: [0.12, 0, 0.35] }, L: fist('L', [0, 1.38, 0.68], { palm: RT }) });
  def('one_inch1', m => K(m, [[0, GUARD_ONE], [0.16, I0, 'out'], [0.25, I0], [0.3, I1, 'in'], [0.55, I1, 'out'], [m.dur, GUARD_ONE]], NOLAG), { dur: 0.8, hits: [0.3], limb: 'handL' });
}
