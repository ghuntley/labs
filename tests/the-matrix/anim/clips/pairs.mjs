// Paired moves. The partner stands `dist` metres ahead, facing back. Each victim half is
// authored on the same clock so contacts line up; play both with playPair().
import { def, variant, section, P, mir, STAND, GUARD, GUARD_A, DOWN, DOWNED, O, W, H, Hd, Mv, Pv, Air, AirP, UP, DN, FW, BK, LF, RT,
  K, anim, add, sub, mul, mix, solve, live, S, env, smooth, clamp, lerp, gen, path, sym, legs, mx, xf, fwd, at, jit, over, nudge, breathe, planted, CLIPS, Seq, concat, pos, carry, turned, rotY, DEG, orient } from './common.mjs';
import { G, g, fist, palmS, knife, chamber, chin, open, kickF, pushF, foot, strike, sh, NOLAG, RIGID, arm, leg, arms, bothLegs, fly } from './moves.mjs';
import { JAB, JAB2, CROSS, HOOK, UPPER, PALM, ELBOW, BACKF, KNIFE, HAMMER, FK, SK, ROUND, HIGH, KNEE, SPIN, AXE } from './strikes.mjs';
import { fallBack, HIT_FACE, HIT_BODY, HIT_GUT, HIT_HEAVY } from './react.mjs';
section('pairs');

const LAG = { lag: { hip: -0.02, spine: -0.01, head: 0.02 }, fps: 60 };
const grip = (s, p, o = {}) => W(p, { f: 'grip', grip: 1, dir: [0, 0.2, 1], palm: [s === 'L' ? -1 : 1, -0.3, 0], pole: [s === 'L' ? 0.8 : -0.8, -1, -0.2], ...o });
const chins = { L: chin('L'), R: chin('R') };
const loose = { L: O([0.3, 1.2, 0.25], { f: 'open', pole: [1, -1, 0] }), R: O([-0.3, 1.15, 0.15], { f: 'open', pole: [-1, -1, 0] }) };
const flail = { L: arm([0.55, 1.6, 0.3], { f: 'open', pole: [1, -0.5, 0] }), R: arm([-0.55, 1.5, 0.35], { f: 'open', pole: [-1, -0.5, 0] }) };
const splay = { fL: leg([0.18, 0.35, 0.4], { pole: [0.1, 0.5, 1] }), fR: leg([-0.18, 0.22, 0.2], { pole: [-0.1, 0.5, 1] }) };
const HL = g({ hip: [0.04, 0.84, -0.08], rot: [0, -25, 4], spine: [-6, 35, 10], lookW: 0, head: [-12, 50, 18], ...loose });
const HR = g({ hip: [-0.04, 0.84, -0.08], rot: [0, -48, -4], spine: [-6, -20, -10], lookW: 0, head: [-12, -50, -18], ...loose });
const OPEN = g({ hip: [0, 0.86, -0.05], rot: [0, -20, 0], spine: [8, 8, 0], lookW: 0.5, head: [8, 0, 0], ...loose });

// Victim-space conversion of a point given in the attacker's frame.
const V = (d, p) => [-p[0], p[1], d - p[2]];
const VD = v => [-v[0], v[1], -v[2]];
// Re-aim a strike so its striking limb really lands on `p`, carrying the body forward as needed.
const BONE = { L: 'handL', R: 'handR', fL: 'footL', fR: 'footR' };
function aim(spec, limb, p) {
  let s = fwd(spec, p[2] - spec[limb].at[2]);
  s[limb] = { ...s[limb], at: [...p] };
  for (let i = 0; i < 4; i++) {
    const e = at(s, BONE[limb]), gap = p[2] - e[2];
    if (gap < 0.015) break;
    s = fwd(s, gap + 0.02); s[limb] = { ...s[limb], at: [...p] };
  }
  return s;
}
// A point on the victim, in the attacker's frame.
const on = (d, spec, b, o = [0, 0, 0]) => add(V(d, at(spec, b)), o);
// Fall onto the back starting at t.
function down(t, d, from, o = {}) {
  const span = d - t, h = o.h ?? 0.95, land = t + span * (o.land ?? 0.62), yaw = o.yaw || 0, end = P(DOWNED, { rot: [-88, yaw, 0] });
  const r = o.roll || 0;
  return [[t + 0.02, from], [t + 0.02 + Math.min(0.1, span * 0.15), fly({ hip: [0, 0.95, -0.1], rot: [-28, yaw * 0.2, r], spine: [-15, 0, 0], head: [5, 0, 0], ...flail, ...splay }), 'out3'],
    [t + (land - t) * 0.55, fly({ hip: [0, h, -0.1], rot: [-65, yaw * 0.6, r], spine: [10, 0, 0], head: [20, 0, 0], ...flail, ...splay }), 'out'],
    [land, P(end, { rot: [-92, yaw, 0], spine: [0, 0, 0], head: [15, 0, 0], ...splay, L: W([0.5, 0.25, -0.3], { f: 'open' }), R: W([-0.5, 0.25, -0.3], { f: 'open' }) }), 'in'],
    [land + (d - land) * 0.4, P(end, { hip: [0, 0.19, 0], spine: [14, 0, 0], head: [28, 10, 0] }), 'out'], [d, end]];
}
const hitK = (t, pose, hold = 0.1) => [[t + 0.1, pose, 'out3'], [t + 0.1 + hold, pose, 'out']];

// pair(name, dist, {limb, a(m), v(m, D), vdur, travel, hold, up(m, D)})
// `up` is a second victim half that ends back on its feet, for opponents who shrug off knockdowns.
function pair(name, dist, o) {
  const c = CLIPS[name] || o.meta, vn = o.vn || name + '_v', vdur = o.vdur || c.dur + (o.stay ? 0.3 : 0.8);
  const last = c.hits[c.hits.length - 1], un = o.up && name + '_up_v';
  def(name, m => o.a(m, dist), { limb: o.limb, face: 'effort', pair: { clip: vn, dist, yaw: 3.1416, ...(un ? { stand: un } : {}) }, ...(un ? { up: un } : {}), ...(o.meta || {}) });
  if (un) def(un, m => o.up({ ...m, hits: c.hits, hit: c.hits[0], last, fps: 60 }, dist), { dur: +(last + 0.95).toFixed(2), hits: [], hold: false, face: 'pain', fade: 0.06, noik: 1, kind: 'paired', pair: { clip: name, dist, yaw: 3.1416 }, keep: c.hits });
  def(vn, m => {
    const s = o.v({ ...m, hits: c.hits, hit: c.hits[0], last, fps: 60 }, dist);
    if (o.path) s.travel = s.f.map((p, i) => { const v = o.path(s.t(i), last); p.p[0] -= v[0]; p.p[2] -= v[2]; return v; });
    else if (!o.stay && o.travel !== 0) s.setTravel([0, 0, -(o.travel ?? 1.2)], (u, t) => 1 - (1 - clamp((t - last) / 0.7, 0, 1)) ** 2);
    return s;
  }, { dur: vdur, hits: [], hold: !o.stay, face: 'pain', fade: 0.06, noik: 1, kind: 'paired', ...(o.stay ? {} : { end: 'down' }), pair: { clip: name, dist, yaw: 3.1416 }, keep: c.hits, ...(o.vmeta || {}) });
}

// ---------------------------------------------------------------- counters
// Footing of the guard shifted by (x, z), for recoveries authored in place before travel is removed.
const fL_ = (x, z, o = {}) => ({ at: [0.13 + x, 0, 0.3 + z], yaw: -12, ...o });
const fR_ = (x, z, o = {}) => ({ at: [-0.2 + x, 0, -0.3 + z], yaw: -62, ...o });
const back = (z, o, x = 0, base = G) => g(o, fwd(base, z, x));
// Catch the balance and settle into guard.
const settle = (t, d, z, x = 0, turn = 0) => {
  const T_ = s => (turn ? turned(s, turn) : s);
  return [[t, T_(back(z, { hip: [x, 0.77, z - 0.04], rot: [12, -34, 0], spine: [14, 12, 0], head: [6, 0, 0], lookW: 0.8, L: O([0.1, 1.22, 0.5], { f: 'knife' }), R: O([-0.1, 1.15, 0.28], { f: 'knife' }) }, x)), 'out'],
    [t + (d - t) * 0.55, T_(back(z, { hip: [x, 0.85, z - 0.01], spine: [4, 14, 0], head: [-3, 0, 0] }, x))], [d, T_(fwd(G, z, x))]];
};
// A: slip outside the incoming right, catch the wrist, drive an uppercut through the chin.
const punchA = d => g({ R: fist('R', V(d, [0.05, 1.48, 0.45]), { palm: DN }) }, fwd(CROSS, -0.12));
const pulledA = d => { const p = punchA(d); return g({ hip: sh(p.hip, -0.03, -0.02, 0.0), rot: [8, 20, 0], spine: [6, 25, 0], R: fist('R', V(d, [0.25, 1.3, 0.42])) }, p); };
pair('counter_a', 1.0, { limb: 'handR',
  a: (m, d) => {
    const slip = g({ hip: [0.14, 0.8, 0.12], rot: [10, -30, 8], spine: [10, 10, 10], fL: { at: [0.25, 0, 0.45] }, L: grip('L', [0.12, 1.45, 0.58]), R: fist('R', [-0.1, 1.0, 0.35], { palm: UP }) });
    const up = aim(UPPER, 'R', on(d, pulledA(d), 'head', [0, -0.06, -0.1]));
    return K(m, [[0, G], [0.12, slip, 'out'], [0.24, g({ hip: [0.1, 0.74, 0.2], L: grip('L', [0.3, 1.3, 0.42]) }, slip)], [m.hit, up, 'hit'],
      [m.hit + 0.12, g({ hip: sh(up.hip, 0, 0.04, 0), R: { at: sh(up.R.at, 0.01, 0.18, -0.03), keep: 1 } }, up), 'out'], [m.dur, G]], LAG);
  },
  v: (m, d) => {
    const punch = punchA(d), pulled = pulledA(d);
    return K(m, [[0, g({}, CROSS)], [0.1, punch, 'out'], [0.25, pulled], [m.hit, pulled], ...down(m.hit, m.dur, pulled, { h: 1.05 })], NOLAG);
  },
  // the chin snaps up, two stumbling steps back, a shake of the head
  up: (m, d) => {
    const punch = punchA(d), pulled = pulledA(d), t = m.hit, Z = -0.7;
    const snap = g({ hip: [0, 0.9, -0.15], rot: [-12, -10, 0], spine: [-24, 15, 6], lookW: 0, head: [-40, 15, 8], ch: { look: 0 },
      L: O([0.5, 1.4, 0.25], { f: 'open' }), R: O([-0.45, 1.45, 0.3], { f: 'open' }), fL: Air([0.14, 0.16, 0.3], { pitch: -15 }), fR: fR_(0, -0.1) });
    const reel = g({ hip: [0.03, 0.84, -0.5], rot: [-6, -25, 4], spine: [-10, 20, 8], lookW: 0, head: [-18, 20, 10], ch: { look: 0 },
      L: O([0.55, 1.3, 0.1], { f: 'open' }), R: O([-0.5, 1.2, 0.0], { f: 'open' }), fL: fL_(0, -0.45), fR: fR_(0, Z) });
    const keys = settle(t + 0.52, m.dur, Z);
    keys[0][1] = g({ head: [10, -25, 0], lookW: 0.3 }, keys[0][1]); keys[1][1] = g({ head: [0, 12, 0], lookW: 0.7 }, keys[1][1]);
    return carry(K(m, [[0, CROSS], [0.1, punch, 'out'], [0.25, pulled], [t, pulled], [t + 0.02, pulled], [t + 0.1, snap, 'out3'], [t + 0.3, reel], ...keys], NOLAG), t, [0, 0, Z], 0.55);
  } });
// B: check the incoming kick with both forearms and answer with a spinning heel kick.
const offB = g({ hip: [0.1, 0.9, 0.1], rot: [-5, 40, 0], spine: [5, -10, 0], fR: kickF([0.4, 0.7, 0.7]), ...loose });
const offB2 = g({ fR: { at: [0.0, 0, 0.4], yaw: 30 } }, offB);
pair('counter_b', 1.15, { limb: 'footR',
  a: (m, d) => {
    const chk = g({ hip: [0.1, 0.82, -0.02], rot: [8, -50, 0], spine: [12, -10, 0], L: knife('L', [0.05, 1.2, 0.4], [-0.5, -0.6, 0.5], [-1, 0, 0]), R: knife('R', [-0.02, 1.3, 0.38], [0.5, -0.8, 0.3], [-1, 0, 0]) });
    const sp = (yaw, o) => g({ hip: [0.05, 0.92, 0.1], rot: [10, yaw, 0], spine: [5, -20, 0], lookW: 0, ...chins, fL: { at: [0.1, 0, 0.12], yaw: yaw + 20, step: 0 }, fR: AirP([-0.15, 0.4, 0.1], { pitch: 40, pole: [0, 0, 1] }), ...o });
    const hit = aim(SPIN, 'fR', on(d, offB2, 'head', [0.05, 0.05, -0.12]));
    return K(m, [[0, G], [0.08, chk, 'snap'], [0.17, sp(-140, { fR: { at: [-0.1, 0, -0.05], yaw: -160, step: 0 } }), 'in'],
      [0.27, sp(-220, { rot: [25, -220, 0], lookW: 0.6, fR: foot([0.2, 0.8, 0.4], [0, -0.5, 1], [0, 1, 0.3], [0, 1, 0.3]) }), 'lin'],
      [m.hit, hit, 'lin'], [m.hit + 0.1, g({ rot: [18, -295, -18], fR: { at: sh(hit.fR.at, -0.4, -0.07, -0.1) }, fL: { yaw: -265, step: 0 } }, hit), 'out'],
      [m.dur, g({ rot: [4, -398, 0], fL: { yaw: -372 }, fR: { yaw: -422 } })]], NOLAG);
  },
  v: (m, d) => {
    const k = g({ fR: pushF(V(d, [0.02, 1.2, 0.42])) }, fwd(FK, -0.2));
    const off = offB;
    return K(m, [[0, k], [0.08, k], [0.25, off, 'out'], [m.hit, offB2], ...down(m.hit, m.dur, offB2, { yaw: 360, roll: 15 })], NOLAG);
  },
  // spun a full turn on the spot and staggering away
  up: (m, d) => {
    const k = g({ fR: pushF(V(d, [0.02, 1.2, 0.42])) }, fwd(FK, -0.2)), t = m.hit, Z = -0.8;
    const whirl = (yaw, z, y, o = {}) => g({ hip: [0.05, y, z], rot: [4, yaw, 8], spine: [4, 25, 10], lookW: 0, head: [-8, 45, 15], ch: { look: 0 }, fit: false,
      L: arm([0.6, 1.35, 0.2], { f: 'open', pole: [1, -0.5, 0] }), R: arm([-0.55, 1.25, -0.1], { f: 'open', pole: [-1, -0.5, 0] }),
      fL: { at: [0.18, 0, 0.1], sp: 'b', yaw: 20, pitch: 20, step: 0 }, fR: { at: [-0.18, 0, -0.1], sp: 'b', yaw: -20, pitch: 20, step: 0 }, ...o });
    return carry(K(m, [[0, k], [0.08, k], [0.25, offB, 'out'], [t, offB2], [t + 0.02, offB2],
      [t + 0.1, whirl(110, -0.2, 0.9, { fR: leg([-0.2, 0.25, 0.1]) }), 'out'], [t + 0.24, whirl(220, -0.5, 0.88, { fL: leg([0.2, 0.22, 0.15]) }), 'lin'],
      [t + 0.4, whirl(300, Z + 0.08, 0.82, { spine: [12, 15, 5], head: [5, 20, 5], lookW: 0.4, fL: fL_(0, Z, { yaw: 348 }), fR: fR_(0, Z, { yaw: 298 }) }), 'out'],
      ...settle(t + 0.56, m.dur, Z, 0, 360)], NOLAG), t, [0, 0, Z], 0.55);
  } });
// C: trap the punching arm, lock the elbow and hammer the victim down.
const punchC = d => g({ R: fist('R', V(d, [0.12, 1.42, 0.45]), { palm: DN }) }, fwd(CROSS, -0.12));
const lockedC = d => g({ hip: [0, 0.82, 0.0], rot: [14, 20, -10], spine: [14, 20, -10], lookW: 0, head: [-10, 0, 0], R: fist('R', V(d, [0.22, 1.25, 0.48]), { pole: [0, 1, 0] }), L: O([0.35, 1.0, 0.2], { f: 'open' }) }, punchC(d));
pair('counter_c', 1.0, { limb: 'handR',
  a: (m, d) => {
    const trap = g({ hip: [0.08, 0.82, 0.15], rot: [8, -20, 0], spine: [8, 10, 0], fL: { at: [0.2, 0, 0.5] }, L: grip('L', [0.15, 1.4, 0.55]), R: grip('R', [0.05, 1.42, 0.75], { palm: DN, dir: [0.5, 0, 1] }) });
    const lock = g({ hip: [0.08, 0.78, 0.18], rot: [15, -10, 0], spine: [15, 15, 0], L: grip('L', [0.25, 1.25, 0.48]), R: fist('R', [-0.25, 1.85, 0.3], { dir: [0, 0.6, -0.8], palm: LF, pole: [-0.4, 0.5, 1] }) }, trap);
    const hp = on(d, lockedC(d), 'neck', [0, 0.1, -0.1]);
    const hit = aim(g({ hip: [0.05, 0.74, 0.22], rot: [22, 10, 0], spine: [22, 20, 4], L: grip('L', [0.25, 1.1, 0.4]), R: fist('R', [0, 1.25, d - 0.2], { dir: [0, 0.3, 1], palm: LF }) }, trap), 'R', hp);
    return K(m, [[0, G], [0.12, trap, 'snap'], [0.28, lock, 'out'], [m.hit, hit, 'hit'], [m.hit + 0.12, g({ R: { at: sh(hp, 0, -0.25, 0), keep: 1 }, L: chin('L') }, hit), 'out'], [m.dur, G]], LAG);
  },
  v: (m, d) => {
    const punch = punchC(d), locked = lockedC(d);
    return K(m, [[0, CROSS], [0.1, punch, 'out'], [0.28, locked], [m.hit, locked], ...down(m.hit, m.dur, locked, { h: 0.7, land: 0.5 })], NOLAG);
  }, travel: 0.8,
  // driven down onto one knee, then pushes back up
  up: (m, d) => {
    const punch = punchC(d), locked = lockedC(d), t = m.hit, Z = -0.4;
    const kneel = g({ hip: [0, 0.5, Z], rot: [25, -20, 0], spine: [28, 10, -6], lookW: 0, head: [20, -10, 0], ch: { look: 0 }, fit: false,
      fL: { at: [0.18, 0, Z + 0.38], yaw: 0 }, fR: Air([-0.16, 0.13, Z - 0.42], { pitch: 75, yaw: -10, pole: [0, -1, 0.6], toe: -60 }),
      L: W([0.25, 0.06, Z + 0.5], { f: 'flat', dir: FW, palm: DN, pole: [0.6, 0.3, -1] }), R: O([-0.3, 0.75, 0.2], { f: 'loose' }) });
    return carry(K(m, [[0, CROSS], [0.1, punch, 'out'], [0.28, locked], [t, locked], [t + 0.02, locked],
      [t + 0.08, g({ hip: [0, 0.72, -0.12], rot: [25, 10, -6], spine: [25, 15, -8], lookW: 0, head: [25, 0, 0], ch: { look: 0 }, ...loose, fL: fL_(0, -0.1), fR: fR_(0, -0.2) }), 'out3'],
      [t + 0.24, kneel, 'in'], [t + 0.34, g({ hip: [0, 0.47, Z], spine: [32, 10, -6] }, kneel), 'out'],
      [t + 0.52, g({ hip: [0, 0.56, Z], rot: [18, -25, 0], spine: [15, 10, 0], lookW: 0.8, head: [0, 0, 0], L: O([0.2, 0.75, 0.4], { f: 'knife' }) }, kneel)],
      ...settle(t + 0.72, m.dur, Z)], NOLAG), t, [0, 0, Z], 0.3);
  } });

// ---------------------------------------------------------------- grabs, throws, disarms
// Throw: seize lapel and sleeve, load the hip under, and heave the body over and away.
pair('throw_hip', 0.8, { limb: 'handR', travel: 2.2, vdur: 1.7, meta: { dir: 0, throws: ['throw_side', 'throw_shoulder'] },
  a: (m, d) => {
    const grab = g({ hip: [0, 0.84, 0.2], rot: [8, -10, 0], spine: [8, 5, 0], fL: { at: [0.18, 0, 0.45] }, fR: { at: [-0.18, 0, -0.05], yaw: -30 }, L: grip('L', [0.2, 1.35, d - 0.12]), R: grip('R', [-0.1, 1.35, d - 0.15]) });
    const load = g({ hip: [0.05, 0.68, 0.3], rot: [25, 60, 0], spine: [15, -20, 0], fL: { at: [0.15, 0, 0.5], yaw: 70 }, fR: { at: [-0.12, 0, 0.3], yaw: 50 }, L: grip('L', [0.3, 1.2, 0.55]), R: grip('R', [0.0, 1.15, 0.72], { pole: [-0.5, -1, 0] }) }, grab);
    const heave = g({ hip: [0.05, 0.8, 0.3], rot: [35, 40, 10], spine: [20, -10, 10], L: grip('L', [0.35, 1.35, 0.75]), R: open('R', [0.1, 1.5, 0.9]) }, load);
    const fin = g({ hip: [0.03, 0.76, 0.28], rot: [25, 0, 0], spine: [18, 0, 0], fL: { at: [0.18, 0, 0.55], yaw: 0 }, fR: { at: [-0.18, 0, 0.0], yaw: -30 }, L: open('L', [0.2, 1.0, 0.85]), R: open('R', [-0.1, 1.05, 0.85]) });
    return K(m, [[0, G], [0.22, grab, 'out'], [0.5, load], [m.hit, heave, 'hit'], [m.hit + 0.15, fin, 'out'], [m.dur, G]], LAG);
  },
  v: (m, d) => {
    const held = g({ hip: [0, 0.88, 0.05], rot: [5, -10, 0], spine: [8, 5, 0], L: grip('L', V(d, [-0.15, 1.4, 0.4])), R: grip('R', V(d, [0.15, 1.4, 0.4])) });
    const loaded = fly({ hip: [-0.05, 1.05, 0.1], rot: [30, 30, -20], spine: [15, 0, 0], head: [-10, 0, 0], ...flail, fL: leg([0.15, 0.2, -0.1], { pitch: 50 }), fR: leg([-0.15, 0.3, 0.1], { pitch: 50 }) });
    const over_ = fly({ hip: [-0.1, 1.35, 0.0], rot: [-20, 20, -60], spine: [10, 0, 0], head: [15, 0, 0], ...flail, ...splay });
    return K(m, [[0, G], [0.22, held, 'out'], [0.5, loaded], [m.hit, over_, 'in'], ...down(m.hit, m.dur, over_, { h: 1.3, roll: -30 }).slice(1)], NOLAG);
  } });
// Shoulder throw: turn in under the victim and heave them over the right shoulder, behind the thrower.
// The victim's path is authored in the thrower's frame; travel after release carries it on.
{
  const D = 0.8, T1 = 0.7, LAND = 1.12, FAR = 2.4;
  // victim body given in the thrower's frame
  const body = (p, up, fw, o = {}) => fly({ hip: V(D, p), rotQ: orient(VD(up), VD(fw)), ...flail, ...splay, ...o });
  const reach = { R: arm([-0.1, 1.5, 0.5], { f: 'grip' }), L: arm([0.3, 1.4, 0.4], { f: 'open' }) };
  const drag = { fL: leg([0.15, 0.15, -0.15], { pitch: 60 }), fR: leg([-0.15, 0.2, -0.05], { pitch: 60 }) };
  const whip = { fL: leg([0.2, 0.25, 0.3], { pitch: 40 }), fR: leg([-0.22, 0.15, -0.05], { pitch: 50 }) };
  const held = g({ hip: [0, 0.88, 0.05], rot: [8, -10, 0], spine: [8, 5, 0], L: grip('L', V(D, [-0.15, 1.4, 0.45])), R: grip('R', V(D, [0.2, 1.38, 0.5])) });
  const pulled = body([0, 0.95, 0.62], [0.05, 1, -0.45], [0, -0.3, -1], { spine: [10, 0, 0], head: [-10, 0, 0], ...reach, ...drag });
  const caught = p => W(V(D, p), { f: 'grip', pole: [-1, 0, 0] });
  const loaded = body([0.1, 1.0, 0.42], [0.1, 0.62, -0.78], [0, -0.78, -0.62], { spine: [15, 0, 0], head: [-10, 0, 0], ...reach, R: caught([-0.1, 1.2, -0.1]), ...drag });
  const over_ = body([0.12, 1.3, 0.12], [0.15, 0.0, -1], [0.1, -1, 0], { spine: [15, 0, 0], head: [10, 0, 0], R: caught([-0.05, 0.98, -0.4]), ...whip });
  const flip = body([0.1, 1.3, -0.75], [0.1, -0.8, -0.6], [0, -0.6, 0.8], { spine: [20, 0, 0], head: [20, 0, 0], ...whip });
  const fall = body([0.05, 0.75, -1.7], [0, -0.2, 1], [0, 1, 0.2], { spine: [15, 0, 0], head: [25, 0, 0] });
  const end = fwd(DOWNED, D + FAR);
  const zAt = t => (t <= T1 ? 0 : (D + FAR) * (1 - (1 - clamp((t - T1) / (LAND + 0.25 - T1), 0, 1)) ** 1.8));
  pair('throw_shoulder', D, { limb: 'handR', vdur: 1.6, meta: { dur: 1.2, hits: [T1], reach: D, dir: 3.1416 }, path: t => [0, 0, zAt(t)],
    a: m => {
      const grab = g({ hip: [0, 0.84, 0.15], rot: [8, -10, 0], spine: [8, 5, 0], fL: { at: [0.18, 0, 0.4] }, fR: { at: [-0.18, 0, -0.05], yaw: -30 }, L: grip('L', [0.2, 1.36, 0.58]), R: grip('R', [-0.08, 1.36, 0.66]) });
      const turnIn = g({ hip: [0, 0.78, 0.22], rot: [10, 70, 0], spine: [8, -10, 0], lookW: 0, fL: { at: [-0.12, 0, 0.15], yaw: 90 }, fR: { at: [0.1, 0, 0.38], yaw: 100 },
        L: grip('L', [0.15, 1.4, 0.2]), R: grip('R', [0.12, 1.35, 0.45], { pole: [0, -1, 0.5] }) }, grab);
      const feet = { fL: { at: [-0.22, 0, 0.2], yaw: 165 }, fR: { at: [0.2, 0, 0.3], yaw: 175 } };
      const load = g({ hip: [0, 0.66, 0.25], rot: [25, 160, 0], spine: [15, 10, 0], lookW: 0, head: [10, 20, 0], ...feet,
        L: grip('L', [-0.12, 1.2, -0.12], { dir: [0, 0, -1], palm: [-0.5, -1, 0], pole: [-1, -1, 0] }), R: grip('R', [0.18, 1.3, 0.08], { dir: [-0.5, 0.5, -0.5], palm: [0, 0, 1], pole: [0.5, -0.5, -1] }) }, grab);
      const heave = g({ hip: [0, 0.78, 0.22], rot: [50, 175, 0], spine: [25, 15, 5], head: [15, 20, 0], fL: { ...feet.fL, pitch: 15 }, fR: { ...feet.fR, pitch: 25 },
        L: grip('L', [-0.05, 0.95, -0.4], { dir: [0, -0.5, -1], palm: [0, -1, 0], pole: [-1, 0, 0] }), R: grip('R', [0.15, 1.1, -0.35], { dir: [0, 0, -1], palm: [0, -1, 0], pole: [1, 0, 0] }) }, load);
      const fin = g({ hip: [0, 0.74, 0.15], rot: [35, 180, 0], spine: [20, 10, 0], look: [0, 0.3, -2.5], lookW: 1, head: [0, 0, 0], fL: { at: [-0.2, 0, 0.3], yaw: 170 }, fR: { at: [0.2, 0, -0.05], yaw: 180 },
        L: open('L', [-0.15, 0.85, -0.5], { pole: [-1, -0.5, 0] }), R: open('R', [0.15, 0.9, -0.5], { pole: [1, -0.5, 0] }) }, heave);
      const out = g({ hip: [0, 0.8, 0.08], rot: [12, 80, 0], spine: [10, -25, 0], lookW: 0.5, fL: { at: [0.1, 0, 0.3], yaw: 80 }, fR: { at: [-0.12, 0, -0.1], yaw: 60 }, ...chins });
      return K(m, [[0, G], [0.18, grab, 'out'], [0.34, turnIn], [0.5, load], [T1, heave, 'in'], [0.82, fin, 'out'], [0.9, g({ rot: [30, 175, 0] }, fin)], [1.05, out], [m.dur, G]], LAG);
    },
    v: m => K(m, [[0, G], [0.18, held, 'out'], [0.34, pulled], [0.5, loaded], [T1, over_, 'in'], [0.84, flip, 'lin'], [0.99, fall, 'lin'],
      [LAND, P(end, { rot: [-92, 0, 0], spine: [0, 0, 0], head: [15, 0, 0], ...splay, L: W([0.5, 0.25, D + FAR - 0.3], { f: 'open' }), R: W([-0.5, 0.25, D + FAR - 0.3], { f: 'open' }) }), 'in'],
      [LAND + 0.16, P(end, { hip: [0, 0.2, D + FAR], spine: [14, 0, 0], head: [28, 10, 0] }), 'out'], [m.dur, end]], NOLAG) });
}
// Side throw: step across, load the hip and sweep the victim out to the thrower's left.
{
  const D = 0.8, T1 = 0.7, LAND = 1.1, FAR = 2.8, FZ = 0.5;
  const body = (p, up, fw, o = {}) => fly({ hip: V(D, p), rotQ: orient(VD(up), VD(fw)), ...flail, ...splay, ...o });
  const reach = { R: arm([-0.1, 1.5, 0.5], { f: 'grip' }), L: arm([0.3, 1.4, 0.4], { f: 'open' }) };
  const drag = { fL: leg([0.15, 0.15, -0.15], { pitch: 60 }), fR: leg([-0.15, 0.2, -0.05], { pitch: 60 }) };
  const whip = { fL: leg([0.2, 0.25, 0.3], { pitch: 40 }), fR: leg([-0.22, 0.15, -0.05], { pitch: 50 }) };
  const held = g({ hip: [0, 0.88, 0.05], rot: [8, -10, 0], spine: [8, 5, 0], L: grip('L', V(D, [-0.15, 1.4, 0.45])), R: grip('R', V(D, [0.2, 1.38, 0.5])) });
  const pulled = body([0.1, 0.95, 0.65], [0.35, 1, -0.3], [-0.2, -0.2, -1], { spine: [10, 0, 0], ...reach, ...drag });
  const caught = p => W(V(D, p), { f: 'grip', pole: [-1, 0, 0] });
  const loaded = body([0.05, 1.02, 0.5], [0.8, 0.55, -0.25], [-0.45, -0.8, -0.4], { spine: [15, 0, 0], ...reach, R: caught([0.55, 1.2, 0.27]), ...drag });
  const over_ = body([0.4, 1.3, 0.42], [1, 0.0, -0.1], [0, -1, -0.2], { spine: [15, 0, 0], head: [10, 0, 0], R: caught([0.85, 1.02, 0.3]), ...whip });
  const flip = body([1.4, 1.2, 0.5], [0.6, -0.6, 0.5], [-0.5, -0.2, 0.8], { spine: [20, 0, 0], head: [20, 0, 0], ...whip });
  const fall = body([2.2, 0.7, 0.5], [0.2, -0.1, 1], [0, 1, 0.1], { spine: [15, 0, 0], head: [25, 0, 0] });
  const E_ = V(D, [FAR, 0, FZ]), end = fwd(DOWNED, E_[2], E_[0]);
  pair('throw_side', D, { limb: 'handR', vdur: 1.6, meta: { dur: 1.2, hits: [T1], reach: D, dir: 1.5708 },
    path: t => { const u = t <= T1 ? 0 : 1 - (1 - clamp((t - T1) / (LAND + 0.25 - T1), 0, 1)) ** 1.8; return [E_[0] * u, 0, E_[2] * u]; },
    a: m => {
      const grab = g({ hip: [0, 0.84, 0.15], rot: [8, -10, 0], spine: [8, 5, 0], fL: { at: [0.18, 0, 0.4] }, fR: { at: [-0.18, 0, -0.05], yaw: -30 }, L: grip('L', [0.2, 1.36, 0.58]), R: grip('R', [-0.08, 1.36, 0.66]) });
      const pull = g({ hip: [0.1, 0.8, 0.22], rot: [10, 40, 0], spine: [8, 10, 0], lookW: 0.3, fL: { at: [0.25, 0, 0.15], yaw: 60 }, fR: { at: [0.05, 0, 0.4], yaw: 50 }, L: grip('L', [0.4, 1.35, 0.45]), R: grip('R', [0.2, 1.35, 0.62]) }, grab);
      const feet = { fL: { at: [0.2, 0, 0.12], yaw: 95 }, fR: { at: [0.12, 0, 0.5], yaw: 100 } };
      const load = g({ hip: [0.15, 0.68, 0.3], rot: [22, 90, 0], spine: [15, 10, 0], lookW: 0, head: [10, 15, 0], ...feet,
        L: grip('L', [0.55, 1.2, 0.25], { dir: [1, 0, 0], palm: [0, -1, 0.5], pole: [0, -1, -1] }), R: grip('R', [0.4, 1.3, 0.5], { dir: [0.5, 0.5, -0.5], palm: [-1, 0, 0], pole: [1, -0.5, 0.5] }) }, grab);
      const heave = g({ hip: [0.2, 0.78, 0.3], rot: [45, 95, 0], spine: [25, 10, 0], head: [10, 10, 0], fL: { ...feet.fL, pitch: 15 }, fR: { ...feet.fR, pitch: 25 },
        L: grip('L', [0.85, 1.0, 0.3], { dir: [1, -0.4, 0], palm: DN, pole: [0, 0, -1] }), R: grip('R', [0.8, 1.12, 0.5], { dir: [1, 0, 0], palm: DN, pole: [0, 0, 1] }) }, load);
      const fin = g({ hip: [0.25, 0.75, 0.3], rot: [30, 90, 0], spine: [20, 5, 0], look: [3, 0.4, 0.5], lookW: 1, head: [0, 0, 0], fL: { at: [0.1, 0, 0.12], yaw: 80 }, fR: { at: [0.45, 0, 0.45], yaw: 90 },
        L: open('L', [0.9, 0.9, 0.2], { pole: [0, -0.5, -1] }), R: open('R', [0.9, 0.95, 0.5], { pole: [0, -0.5, 1] }) }, heave);
      return K(m, [[0, G], [0.18, grab, 'out'], [0.34, pull], [0.5, load], [T1, heave, 'in'], [0.84, fin, 'out'], [0.95, g({ rot: [25, 85, 0] }, fin)], [m.dur, G]], LAG);
    },
    v: m => K(m, [[0, G], [0.18, held, 'out'], [0.34, pulled], [0.5, loaded], [T1, over_, 'in'], [0.83, flip, 'lin'], [0.97, fall, 'lin'],
      [LAND, P(end, { rot: [-92, 0, 0], spine: [0, 0, 0], head: [15, 0, 0], ...splay, L: W(add(E_, [0.5, 0.25, -0.3]), { f: 'open' }), R: W(add(E_, [-0.5, 0.25, -0.3]), { f: 'open' }) }), 'in'],
      [LAND + 0.16, P(end, { hip: add(E_, [0, 0.2, 0]), spine: [14, 0, 0], head: [28, 10, 0] }), 'out'], [m.dur, end]], NOLAG) });
}
// Disarm: step off the line, clamp the gun wrist, twist it out and strike.
const aimD = d => g({ hip: [0, 0.92, 0], rot: [2, -15, 0], spine: [3, 10, 0], R: W(V(d, [0.08, 1.42, 0.4]), { f: 'trigger', dir: FW, palm: LF, pole: [-0.5, -1, 0] }), L: W(V(d, [0.04, 1.4, 0.42]), { f: 'grip', dir: FW, palm: RT }) }, GUARD_A);
const bentD = d => g({ hip: [0, 0.88, -0.05], rot: [8, 20, -10], spine: [10, 20, -12], lookW: 0.3, head: [10, 0, -10], R: W(V(d, [0.3, 1.28, 0.45]), { f: 'open', dir: FW, palm: UP, pole: [0, 1, 0] }), L: O([0.3, 1.2, 0.2], { f: 'open' }) }, aimD(d));
pair('disarm', 0.9, { limb: 'handR', stay: true, vdur: 1.2, meta: { events: [[0.4, 'disarm']] },
  a: (m, d) => {
    const clampP = g({ hip: [-0.12, 0.82, 0.12], rot: [8, -15, -6], spine: [8, 10, -6], fL: { at: [0.05, 0, 0.45] }, fR: { at: [-0.3, 0, -0.1] }, L: grip('L', [0.1, 1.42, 0.45]), R: grip('R', [0.06, 1.38, 0.5], { palm: [0, 1, 0] }) });
    const twist = g({ hip: [-0.1, 0.8, 0.15], rot: [10, 10, 0], spine: [10, 20, 0], L: grip('L', [0.35, 1.3, 0.4]), R: grip('R', [0.25, 1.25, 0.45]) }, clampP);
    const hit = aim(g({ hip: [-0.05, 0.82, 0.22], rot: [10, 20, 0], spine: [10, 30, 5], fL: { at: [0.08, 0, 0.5] }, L: grip('L', [0.3, 1.25, 0.35]), R: fist('R', [0.0, 1.5, d - 0.15], { dir: [0.3, 0.3, 1], palm: [-0.3, 0.5, -0.6] }) }, clampP), 'R', on(d, bentD(d), 'head', [0, 0.02, -0.14]));
    return K(m, [[0, G], [0.15, clampP, 'out'], [0.28, twist], [m.hit, hit, 'hit'], [m.hit + 0.15, g({ R: grip('R', [-0.2, 1.3, 0.4]) }, hit), 'out'], [m.dur, G]], LAG);
  },
  v: (m, d) => {
    const aimP = aimD(d), bent = bentD(d);
    return K(m, [[0, aimP], [0.15, aimP], [0.3, bent], [m.hit, bent], ...hitK(m.hit, HIT_HEAVY, 0.1), [0.85, fwd(OPEN, -0.15)], [m.dur, G]], NOLAG);
  } });

// Choke: a two-handed hold at the throat, 0.75 m apart. The runtime keeps hands on the throat.
const CD = 0.75;
const CHOKED0 = P(STAND, { hip: [0, 0.99, 0.04], rot: [-3, 0, 0], spine: [-6, 0, 0], look: null, lookW: 0, head: [-14, 0, 0], ch: { look: 0, mouth: 0.5 }, fit: false,
  fL: Air([0.14, 0.14, 0.1], { pitch: 50 }), fR: Air([-0.14, 0.13, -0.04], { pitch: 50 }) });
const throat = on(CD, CHOKED0, 'neck', [0, 0.03, -0.02]);
export const CHOKE = g({ hip: [0, 0.9, 0.24], rot: [10, -10, 0], spine: [8, 8, 0], fL: { at: [0.16, 0, 0.45], yaw: -5 }, fR: { at: [-0.18, 0, -0.1], yaw: -35 },
  L: grip('L', sh(throat, 0.07, 0, -0.02), { dir: [-0.2, 0.4, 1], palm: [-1, 0, 0.3] }), R: grip('R', sh(throat, -0.07, 0, -0.02), { dir: [0.2, 0.4, 1], palm: [1, 0, 0.3] }) });
const wl = V(CD, at(CHOKE, 'handR')), wr = V(CD, at(CHOKE, 'handL'));
export const CHOKED = P(CHOKED0, { L: grip('L', sh(wl, 0.02, -0.01, 0.05), { dir: [-0.3, 0.8, 0.5], palm: [-0.6, -0.6, 0], pole: [1, -1, 0] }), R: grip('R', sh(wr, -0.02, -0.01, 0.05), { dir: [0.3, 0.8, 0.5], palm: [0.6, -0.6, 0], pole: [-1, -1, 0] }) });
def('grab', m => K(m, [[0, G], [0.1, g({ hip: [0, 0.82, 0.05], L: open('L', [0.25, 1.4, 0.5]), R: open('R', [-0.25, 1.4, 0.45]) })], [m.hit, CHOKE, 'hit'], [m.dur, CHOKE]], LAG),
  { limb: 'handR', face: 'angry', end: 'choke', pair: { clip: 'choked', dist: CD, yaw: 3.1416 } });
const squeeze = (s, u, k = 1) => { const a = S(u, 2), b = S(u); s.hip = add(s.hip, [0.02 * b * k, 0.01 * a * k, 0.02 * a * k]); s.spine = add(s.spine, [3 * a * k, 5 * b * k, 3 * b * k]); nudge(s.L, [0.015 * b, 0.01 * a, 0.02 * a]); nudge(s.R, [0.015 * b, 0.01 * a, 0.02 * a]); };
const writhe = (s, u, k = 1, kick = 1) => { const a = S(u, 2), b = S(u); s.hip = add(s.hip, [-0.02 * b * k, 0.01 * a * k, -0.02 * a * k]); s.spine = add(s.spine, [4 * a * k, 10 * b * k, 5 * b * k]); s.head = add(s.head, [6 * a * k, 20 * S(u, 1, 0.2) * k, 8 * b * k]);
  if (kick) { nudge(s.fL, [0, 0.04 * Math.max(0, a) * kick, 0.1 * a * kick]); nudge(s.fR, [0, 0.04 * Math.max(0, -a) * kick, -0.1 * a * kick]); } s.ch.mouth = 0.5 + 0.3 * a; };
def('choke', m => planted(live(m.dur, CHOKE, (s, u) => squeeze(s, u), { fps: 30, life: 0 })),
  { face: 'rage', pair: { clip: 'choked', dist: CD, yaw: 3.1416 } });
def('choked', m => live(m.dur, CHOKED, (s, u) => writhe(s, u), { fps: 30, life: 0 }),
  { face: 'pain', noik: 1, pair: { clip: 'choke', dist: CD, yaw: 3.1416 } });
variant('struggle_choked', m => live(m.dur, CHOKED, (s, u) => { writhe(s, u, 2.2, 1.6); s.sh = [12 * S(u), 8, -12 * S(u), 8]; }, { fps: 30, life: 0 }), { dur: 0.8, loop: true, face: 'effort', noik: 1, full: 1 });
// Rear choke, as on the subway tracks. The victim stands 0.35 m ahead facing the same way.
{
  const RD = 0.35;
  const CV0 = P(STAND, { hip: [0, 0.9, 0.08], rot: [-12, 0, 0], spine: [-8, 0, 0], look: null, lookW: 0, head: [-12, 0, 8], ch: { look: 0, mouth: 0.5 },
    fL: { at: [0.16, 0, 0.36] }, fR: { at: [-0.16, 0, 0.22] } });
  const nk = add(at(CV0, 'neck'), [0, 0.02, RD]), hd = add(at(CV0, 'head'), [0, 0.08, RD]);
  // forearm across the throat, the other hand locked behind the head
  const CR = P(STAND, { hip: [0.04, 0.88, -0.04], rot: [-4, 10, 0], spine: [-2, 10, 6], look: null, lookW: 0, head: [8, -25, 10], ch: { look: 0.3 }, fL: { at: [0.24, 0, 0.12], yaw: 15 }, fR: { at: [-0.2, 0, -0.3], yaw: -30 },
    R: W(sh(nk, 0.13, 0.0, 0.1), { f: 'grip', dir: [0.6, 0.1, -0.8], palm: [0, 0, -1], pole: [-0.5, -0.1, 1] }),
    L: W(sh(hd, 0.02, 0.02, -0.13), { f: 'flat', grip: 1, dir: [-0.8, 0.5, 0.2], palm: FW, pole: [1, -0.2, 0.2] }) });
  const fa = add(mix(at(CR, 'handR'), at(CR, 'foreArmR'), 0.25), [0, 0, -RD]), fb = add(mix(at(CR, 'handR'), at(CR, 'foreArmR'), 0.7), [0, 0, -RD]);
  const CV = P(CV0, { L: grip('L', sh(fa, 0, -0.01, 0.03), { dir: [-0.2, 1, -0.3], palm: BK, pole: [1, -0.8, 0.3] }), R: grip('R', sh(fb, 0, -0.01, 0.03), { dir: [0.2, 1, -0.3], palm: BK, pole: [-1, -0.8, 0.3] }) });
  def('choke_rear', m => planted(live(m.dur, CR, (s, u) => squeeze(s, u, 1.2), { fps: 30, life: 0 })), { dur: 1.2, loop: true, face: 'rage', pair: { clip: 'choked_rear', dist: RD, yaw: 0 } });
  def('choked_rear', m => live(m.dur, CV, (s, u) => writhe(s, u, 1, 0), { fps: 30, life: 0 }), { dur: 1.2, loop: true, face: 'pain', noik: 1, pair: { clip: 'choke_rear', dist: -RD, yaw: 0 } });
  variant('struggle_rear', m => live(m.dur, CV, (s, u) => { writhe(s, u, 2.2, 0); s.sh = [12 * S(u), 8, -12 * S(u), 8]; nudge(s.fL, [0.03 * S(u), 0.06 * Math.max(0, S(u, 2)), 0.06 * S(u)]); }, { fps: 30, life: 0 }), { dur: 0.8, loop: true, face: 'effort', noik: 1, full: 1 });
}

// ---------------------------------------------------------------- finishers
// A: hook to the head, knee to the body, then a two-handed palm that launches.
pair('finisher_a', 1.0, { limb: 'handL', travel: 2.5,
  a: (m, d) => {
    const [t1, t2, t3] = m.hits;
    const h1 = aim(HOOK, 'L', on(d, OPEN, 'head', [0.08, 0.06, -0.1]));
    const cl = fwd(g({ hip: [0, 0.86, 0.12], spine: [14, 10, 0], L: grip('L', [0.12, 1.5, 0.7]), R: grip('R', [-0.12, 1.5, 0.7]) }), 0.15);
    const h2 = fwd(g({ L: grip('L', [0.12, 1.35, 0.68]), R: grip('R', [-0.12, 1.35, 0.68]) }, KNEE), 0.2);
    const gather = g({ hip: [0, 0.76, 0.1], rot: [6, -40, 0], spine: [6, -10, 0], fL: { at: [0.18, 0, 0.45] }, L: palmS('L', [0.0, 1.2, 0.3]), R: palmS('R', [-0.25, 1.15, 0.1]) });
    const h3 = g({ hip: [0, 0.74, 0.3], rot: [12, -5, 0], spine: [12, 5, 0], fL: { at: [0.18, 0, 0.65] }, fR: { at: [-0.2, 0, -0.25], yaw: -40, pitch: 15 }, L: palmS('L', [0.1, 1.3, d - 0.12]), R: palmS('R', [-0.1, 1.22, d - 0.12]) });
    return K(m, [[0, G], [0.22, g({ rot: [6, -20, 0], spine: [6, 25, 4], hip: [0.02, 0.82, 0.2], fL: h1.fL, L: fist('L', [0.45, 1.42, 0.55], { dir: [-0.2, 0, 1], palm: [-1, 0, 0], pole: [1, 0.2, -0.3] }) }), 'out'],
      [t1, g({ L: { via: [0.12, 0, 0.1], keep: 1 } }, h1), 'hit'], [t1 + 0.08, h1, 'out'], [t2 - 0.14, cl], [t2, h2, 'hit'], [t2 + 0.08, h2, 'out'],
      [t3 - 0.14, gather, 'out'], [t3, h3, 'hit'], [t3 + 0.18, h3, 'out'], [m.dur, G]], LAG);
  },
  v: (m, d) => {
    const [t1, t2, t3] = m.hits, gut = fwd(HIT_GUT, 0.15);
    return K(m, [[0, G], [t1 - 0.15, OPEN], [t1, OPEN], ...hitK(t1, HL, 0.08), [t2, fwd(HIT_BODY, 0.18)], ...hitK(t2, gut, 0.12), [t3, OPEN], ...down(t3, m.dur, OPEN, { h: 1.3 })], NOLAG);
  } });
// B: low kick buckles the leg, then a leaping spinning kick to the head.
const buck = g({ hip: [0.05, 0.68, 0], rot: [10, -10, 10], spine: [15, 10, 8], lookW: 0.3, head: [10, 0, 0], ...loose, fR: { at: [-0.05, 0, -0.15], pole: [0.8, 0, 1] } });
const buck2 = g({ hip: [0.03, 0.8, 0] }, buck);
pair('finisher_b', 1.2, { limb: 'footR', travel: 2.2,
  a: (m, d) => {
    const [t1, t2] = m.hits;
    const low = g({ hip: [0.06, 0.88, 0.25], rot: [5, 60, 14], spine: [10, -30, -6], fL: { at: [0.1, 0, 0.2], yaw: 110 }, fR: foot([0.0, 0.5, d - 0.2], [0.8, -0.2, 0.6], [-0.3, 0.5, -1], [-0.6, 0.8, 0.2]),
      L: O([0.15, 1.4, 0.2], { f: 'fist' }), R: O([-0.45, 1.15, -0.35], { f: 'fist', pole: [-0.5, 0.5, -1] }) });
    const sp = (yaw, y, o) => fly({ hip: [0.03, y, 0.15], rot: [10, yaw, 0], spine: [5, -20, 0], ...chins, fL: leg([0.12, 0.45, 0.25], { pole: [0, 0.8, 1] }), fR: leg([-0.15, 0.4, 0.05]), ...o });
    const y = 1.3;
    const hit = aim(sp(-265, y, { rot: [15, -265, -30], spine: [10, 30, 15], look: [0, 1.5, 4], lookW: 1, fR: foot([0.05, 1.5, d - 0.12], [0.7, 0.3, 0.6], [-0.2, 0.2, -1], [0.5, 0.8, 0]), L: O([0.3, y + 0.35, -0.35], { f: 'fist' }), R: O([-0.2, y + 0.45, 0.25], { f: 'fist' }) }), 'fR', on(d, buck2, 'head', [0.05, 0.06, -0.1]));
    return K(m, [[0, G], [0.3, g({ hip: [0.05, 0.9, 0.15], rot: [0, 25, 10], fL: { at: [0.1, 0, 0.2], yaw: 60 }, fR: foot([-0.4, 0.35, 0.1], [-0.3, -0.5, -0.8], [0, 0.6, 0.8], [0.2, 0.6, 1]), ...chins }), 'out'],
      [t1, low, 'hit'], [t1 + 0.08, g({ fR: { at: [0.2, 0.5, d - 0.25] } }, low), 'out'],
      [0.75, g({ hip: [0, 0.72, 0.15], rot: [18, -60, 0], spine: [10, -10, 0], fL: { at: [0.1, 0, 0.2], yaw: -40, step: 0 }, fR: { at: [-0.15, 0, 0.0], yaw: -90 }, ...chins })],
      [0.9, sp(-150, y - 0.05), 'in'], [1.0, sp(-215, y, { rot: [20, -215, 0], fR: foot([0.25, 1.1, 0.5], [0, -0.5, 1], [0, 1, 0.3], [0, 1, 0.3]) }), 'lin'],
      [t2, hit, 'lin'], [t2 + 0.1, g({ rot: [15, -300, -25], hip: [0.03, y - 0.05, 0.15], fR: { at: sh(hit.fR.at, -0.45, -0.1, -0.15) } }, hit), 'out'],
      [1.4, g({ hip: [0, 0.72, 0.05], rot: [14, -390, 0], fL: { yaw: -372 }, fR: { yaw: -422 } }), 'in'], [m.dur, g({ rot: [4, -398, 0], fL: { yaw: -372 }, fR: { yaw: -422 } })]], NOLAG);
  },
  v: (m, d) => {
    const [t1, t2] = m.hits;
    return K(m, [[0, G], [t1 - 0.15, OPEN], [t1, OPEN], ...hitK(t1, buck, 0.15), [t2, buck2], ...down(t2, m.dur, buck2, { h: 1.1, yaw: 360, roll: 15 })], NOLAG);
  } });
// C: body blow, hoist overhead as in the subway, and drive the victim into the floor.
pair('finisher_c', 0.95, { limb: 'handR', travel: 0, vdur: 2.2,
  a: (m, d) => {
    const [t1, t2, t3] = m.hits;
    const h1 = aim(g({ hip: [0.02, 0.74, 0.16], rot: [16, 15, 0], spine: [14, 28, 6] }, CROSS), 'R', on(d, OPEN, 'spine', [0, 0.05, -0.2]));
    const lift = g({ hip: [0, 0.96, 0.2], rot: [-8, 0, 0], spine: [-10, 0, 0], look: [0, 2.6, 2.5], fL: { at: [0.22, 0, 0.35], yaw: 10 }, fR: { at: [-0.22, 0, 0.0], yaw: -15 },
      L: grip('L', [0.25, 1.95, 0.45], { dir: [0, 1, 0.3], palm: [0, 0.5, 1], pole: [1, -0.5, 0] }), R: grip('R', [-0.25, 1.95, 0.45], { dir: [0, 1, 0.3], palm: [0, 0.5, 1], pole: [-1, -0.5, 0] }) });
    const dip = g({ hip: [0, 0.68, 0.3], rot: [25, 0, 0], spine: [15, 0, 0], look: [0, 1.0, 3], L: grip('L', [0.2, 1.05, d - 0.15]), R: grip('R', [-0.2, 1.0, d - 0.15]) }, lift);
    const slam = g({ hip: [0, 0.6, 0.3], rot: [35, 0, 0], spine: [25, 0, 0], look: [0, 0.3, 1.5], L: open('L', [0.2, 0.6, 0.95]), R: open('R', [-0.2, 0.6, 0.95]) }, lift);
    return K(m, [[0, G], [0.22, g({ hip: [0, 0.78, 0.1], rot: [12, -45, 0], R: chamber('R') }), 'out'], [t1, h1, 'hit'], [t1 + 0.08, h1, 'out'], [0.68, dip], [t2, lift, 'out'],
      [1.2, g({ hip: [0, 0.97, 0.18], spine: [-14, 0, 0], L: { at: [0.25, 2.0, 0.4], keep: 1 }, R: { at: [-0.25, 2.0, 0.4], keep: 1 } }, lift)], [t3, slam, 'in3'], [t3 + 0.15, slam, 'out'], [m.dur, G]], LAG);
  },
  v: (m, d) => {
    const [t1, t2, t3] = m.hits, gut = fwd(HIT_GUT, 0.1);
    // hoisted face up, lying across the lifter's hands
    const up = (y, z) => fly({ hip: [0, y, z], rot: [-85, 90, 0], spine: [-10, 0, 0], head: [-15, 0, 0], L: arm([0.5, 1.5, -0.3], { f: 'open' }), R: arm([-0.5, 1.4, -0.3], { f: 'open' }), fL: leg([0.2, 0.3, -0.1]), fR: leg([-0.2, 0.25, 0.15]) });
    const end = DOWNED;
    return K(m, [[0, G], [t1 - 0.15, OPEN], [t1, OPEN], ...hitK(t1, gut, 0.1), [0.7, fly({ hip: [0, 0.95, 0.1], rot: [20, 40, 0], spine: [20, 0, 0], ...flail, ...splay })],
      [t2, up(2.0, d - 0.42), 'out'], [1.2, up(2.04, d - 0.4)],
      [t3, P(end, { rot: [-92, 0, 0], spine: [0, 0, 0], head: [15, 0, 0], ...splay, L: W([0.5, 0.25, -0.3], { f: 'open' }), R: W([-0.5, 0.25, -0.3], { f: 'open' }) }), 'in3'],
      [t3 + 0.15, P(end, { hip: [0, 0.25, 0], spine: [18, 0, 0], head: [30, 10, 0] }), 'out'], [t3 + 0.35, end, 'in'], [m.dur, end]], NOLAG);
  } });
