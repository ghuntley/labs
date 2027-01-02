// Gunplay. A held weapon's barrel runs along the fingers and its top faces the thumb side.
import { def, variant, section, P, mir, STAND, GUARD, DOWN, DOWNED, CROUCH, O, W, H, Hd, Mv, Pv, Air, AirP, UP, DN, FW, BK, LF, RT,
  K, anim, add, sub, mul, mix, cross, norm, Q, solve, live, S, env, smooth, clamp, lerp, gen, path, sym, legs, mx, xf, fwd, at, jit, over, nudge, breathe, planted, built, upper, mocap, texture, B, CH, edit, hq, fixTwist, setHand, sk, wp, wq, UPPER, maskOf } from './common.mjs';
import { G, g, sh, NOLAG, RIGID, arm, leg, arms, bothLegs, fly, strike } from './moves.mjs';
section('guns');

const st = (o, base = STAND) => P(base, o);
// Weapon frame: origin at the grip, fwd along the barrel, up toward the top.
function frame(p, f = FW, u = UP) { const z = norm(f), x = norm(cross(u, z)), y = cross(z, x); return { p, x, y, z, at: v => add(p, add(add(mul(x, v[0]), mul(y, v[1])), mul(z, v[2]))), dir: v => add(add(mul(x, v[0]), mul(y, v[1])), mul(z, v[2])) }; }
// Hand holding a weapon. side 'L'|'R'.
const hold = (side, F, o = {}) => ({ at: F.p, sp: o.sp || 'w', grip: 1, dir: F.z, palm: side === 'R' ? F.x : mul(F.x, -1), f: 'trigger', lim: 2.2, pole: [side === 'R' ? -0.6 : 0.6, -1, -0.2], arc: 0.3, ...o });
// Support hand under the fore-end.
const fore = (F, off, o = {}) => ({ at: F.at(off), sp: o.sp || 'w', grip: 1, dir: F.dir([-0.8, 0.2, 0.6]), palm: F.dir([-0.3, 1, 0]), f: 'grip', pole: [0.5, -1, 0], arc: 0.3, ...o });
// Support hand wrapped round a pistol grip.
const cup = (F, o = {}) => ({ at: F.at([0.035, -0.015, 0.005]), sp: o.sp || 'w', grip: 1, dir: F.dir([-0.3, -0.1, 1]), palm: F.dir([-1, 0.2, 0]), f: 'grip', pole: [0.6, -1, -0.2], arc: 0.3, ...o });
const RIFLE_G = [0, 0.05, 0.29], SMG_G = [0, 0.0, 0.125], MINI_G = [0.05, 0.16, 0.29];
const two = (F, off, o = {}) => ({ R: hold('R', F, o.R), L: off ? fore(F, off, o.L) : cup(F, o.L), ch: { grip: off ? 1 : 0 } });
const dual = (FR, FL, o = {}) => ({ R: hold('R', FR, o), L: hold('L', FL, { ...o, pole: [0.6, -1, -0.2] }) });
const kick = (F, back, rise) => frame(add(F.p, add(mul(F.z, -back), mul(F.y, rise * 0.08))), add(F.z, mul(F.y, rise)), F.y);

const TEX = [B.spine, B.chest, B.upperChest, B.neck, B.head];
const stanceFeet = { fL: { at: [0.15, 0, 0.15], yaw: -5 }, fR: { at: [-0.17, 0, -0.15], yaw: -35 } };
function loop(name, spec, o = {}) {
  (o.hidden ? variant : def)(name, m => planted(live(m.dur, spec, (s, u) => {
    breathe(s, u, o.br ?? 0.8); const a = S(u), b = S(u, 1, 0.25), k = o.k ?? 1;
    s.hip = add(s.hip, [0.006 * a * k, -0.004 * (0.5 + 0.5 * b) * k, 0]);
    for (const h of ['L', 'R']) if (!o.free || o.free !== h) nudge(s[h], [0.004 * a * k, 0.005 * b * k, 0]);
    o.mod?.(s, u);
  }, { fps: o.fps || 15, life: 0 })), { gun: o.gun || 'hold', face: o.face, ...(o.hidden ? { loop: true, dur: o.dur || 3 } : {}), ...(o.meta || {}) });
}

// ---------------------------------------------------------------- pistol
const PB = st({ hip: [0, 0.93, 0], rot: [5, -12, 0], spine: [5, 10, 0], look: [0, 1.5, 10], lookW: 1, ...stanceFeet, ch: { look: 0.3 } });
const PF = frame([-0.06, 1.45, 0.55]);
export const PAIM = st(two(PF), PB);
const PFI = frame([-0.08, 1.12, 0.36], [0.1, -0.7, 0.7], [0, 0.7, 0.7]);
export const PIDLE = st({ ...two(PFI), hip: [0, 0.95, 0], rot: [2, -10, 0], spine: [3, 8, 0], ch: { look: 1 } }, PB);
loop('pistol_aim', PAIM, { gun: 'aim', face: 'focus', k: 0.6 });
loop('pistol_idle', PIDLE);
// One-handed, arm locked out: the Agent's aim.
const AF = frame([-0.1, 1.5, 0.62]);
export const AHOLD = st({ hip: [0, 0.96, 0], rot: [0, 25, 0], spine: [0, 5, 0], look: [0, 1.55, 10], lookW: 1, R: hold('R', AF, { pole: [-0.5, -1, 0] }), L: H([0.25, 0.94, 0.02]),
  fL: { at: [0.15, 0, -0.12], yaw: 40 }, fR: { at: [-0.13, 0, 0.15], yaw: 10 }, ch: { look: 0.3 } });
loop('aim_hold', AHOLD, { gun: 'aim', face: 'focus', k: 0.4, free: 'L' });

// ---------------------------------------------------------------- dual
const DB = st({ hip: [0, 0.92, 0], rot: [5, -8, 0], spine: [5, 8, 0], look: [0, 1.5, 10], lookW: 1, ...stanceFeet, ch: { look: 0.3 } });
const DR = frame([-0.2, 1.45, 0.55], [0.03, 0, 1], [0.25, 1, 0]), DL = frame([0.2, 1.45, 0.55], [-0.03, 0, 1], [-0.25, 1, 0]);
export const DAIM = st(dual(DR, DL), DB);
const DRI = frame([-0.27, 1.05, 0.2], [0, -0.8, 0.6], [0, 0.6, 0.8]), DLI = frame([0.27, 1.05, 0.2], [0, -0.8, 0.6], [0, 0.6, 0.8]);
const DIDLE = st({ ...dual(DRI, DLI), hip: [0, 0.95, 0], rot: [2, -5, 0], spine: [3, 5, 0], ch: { look: 1 } }, DB);
loop('dual_aim', DAIM, { gun: 'aim', face: 'focus', k: 0.6 });
loop('dual_idle', DIDLE, { hidden: 1 });

// ---------------------------------------------------------------- rifle and smg
const RB = st({ hip: [0, 0.91, 0], rot: [6, -35, 0], spine: [8, 5, 0], look: [0, 1.5, 10], lookW: 1, head: [8, 0, -10], fL: { at: [0.14, 0, 0.22], yaw: -15 }, fR: { at: [-0.18, 0, -0.2], yaw: -60 }, ch: { look: 0.2 } });
const RF = frame([-0.12, 1.46, 0.25]);
const RO = { R: { pole: [-0.7, -1, -0.2] } };
export const RAIM = st(two(RF, RIFLE_G, RO), RB);
const RFI = frame([-0.16, 1.15, 0.2], [0.45, -0.5, 0.75], [0.2, 0.8, 0.4]);
export const RIDLE = st({ ...two(RFI, RIFLE_G), hip: [0, 0.95, 0], rot: [3, -25, 0], spine: [4, 8, 0], head: [0, 0, 0], ch: { grip: 1, look: 1 } }, RB);
loop('rifle_aim', RAIM, { gun: 'aim', face: 'focus', k: 0.5 });
loop('rifle_idle', RIDLE);
const SB = st({ hip: [0, 0.92, 0], rot: [6, -20, 0], spine: [7, 8, 0], look: [0, 1.5, 10], lookW: 1, head: [5, 0, -5], ...stanceFeet, ch: { look: 0.2 } });
const SF = frame([-0.1, 1.42, 0.36]);
const SAIM = st(two(SF, SMG_G), SB);
const SIDLE = st({ ...two(frame([-0.14, 1.15, 0.25], [0.3, -0.6, 0.75], [0.1, 0.8, 0.5]), SMG_G), hip: [0, 0.95, 0], rot: [3, -15, 0], spine: [4, 8, 0], head: [0, 0, 0], ch: { grip: 1, look: 1 } }, SB);
loop('smg_aim', SAIM, { gun: 'aim', face: 'focus', k: 0.6 });
loop('smg_idle', SIDLE, { hidden: 1 });

// ---------------------------------------------------------------- minigun
const MB = st({ hip: [0, 0.86, -0.03], rot: [4, -30, 0], spine: [6, 10, 0], look: [0, 1.3, 10], lookW: 1, fL: { at: [0.25, 0, 0.25], yaw: -10 }, fR: { at: [-0.25, 0, -0.25], yaw: -55 }, ch: { look: 0.2 } });
const MF = frame([-0.18, 1.02, 0.15]);
const MO = { R: { f: 'grip', pole: [-0.6, -0.3, -1] }, L: { dir: [-0.8, -0.3, 0.5], palm: [0, -1, 0], pole: [1, -0.3, 0] } };
const MAIM = st(two(MF, MINI_G, MO), MB);
loop('minigun_idle', st({ ...two(frame([-0.18, 0.98, 0.15], [0.15, -0.25, 1]), MINI_G, MO), hip: [0, 0.92, 0], ch: { grip: 1, look: 1 } }, MB), { hidden: 1 });
def('minigun_fire', m => planted(live(m.dur, MAIM, (s, u) => {
  const a = S(u, 10), b = S(u, 7, 0.3); const d = [0.006 * b, 0.008 * a, -0.012 * (0.5 + 0.5 * a)];
  nudge(s.L, d); nudge(s.R, d); s.spine = add(s.spine, [1.2 * a, 1 * b, 0]); s.sh = [3 * a, 0, 3 * b, 0]; s.hip[1] += 0.004 * a;
}, { fps: 60, life: 0 })), { gun: 'aim', face: 'effort' });

// ---------------------------------------------------------------- cover
const CF = frame([-0.25, 1.12, 0.15], [0, 1, 0.15], [0, 0.15, -1]);
const COVER = st({ hip: [0, 0.58, -0.08], rot: [15, -15, 0], spine: [15, 10, 0], look: [1, 1.1, 3], lookW: 0.8, R: hold('R', CF, { pole: [-0.5, -1, 0.3] }), L: W([0.18, 0.62, 0.25], { f: 'relaxed', dir: FW, palm: DN }),
  fL: { at: [0.18, 0, 0.2], yaw: 5 }, fR: { at: [-0.17, 0, -0.25], yaw: -25, pitch: 40 } }, CROUCH);
loop('cover_idle', COVER, { br: 2, mod: (s, u) => { s.head = [0, 12 * S(u), 0]; } });
loop('cover_rifle', st({ ...two(frame([-0.15, 0.85, 0.22], [0.4, 0.3, 0.85]), RIFLE_G), rot: [15, -25, 0] }, COVER), { dur: 2, br: 2 });
loop('cover_dual', st(dual(CF, frame([0.25, 1.12, 0.2], [0, 1, 0.15], [0, 0.15, -1])), COVER), { dur: 2, br: 2 });

// ---------------------------------------------------------------- running with a weapon
function armedRun(m, spec, mask = UPPER) {
  const s = built('run'); const v = 0;
  const r = s.retime(m.dur, 30); r.loop = true;
  const p = solve(spec);
  // carry the weapon pose in model space over the running hips
  const src = solve(st({ rot: [0, spec.rot[1] * 0.5, 0] }, spec));
  r.each((q, t, i, u) => {
    sk.fk(q); const hq0 = wq(0);
    q.blend(src, 1, mask, false);
    // restore the source chest orientation
    sk.fk(src); const want = wq(B.upperChest); sk.fk(q);
    const d = Q.mul(want, Q.inv(wq(B.upperChest)));
    for (const b of [B.spine, B.chest, B.upperChest]) { sk.addWorld(q, b, Q.scale(d, 1 / (4 - b))); sk.fk(q, b); }
    q.c[CH.grip] = src.c[CH.grip];
  });
  return r;
}
import { DEFS } from './common.mjs';
function runDef(name, spec) {
  def(name, m => { const d = DEFS.run, mm = structuredClone(d.m); mm.info = {}; const s = d.build(mm); m.info.v = +(mm.info.v * s.dur / m.dur).toFixed(3); return armedRun(m, spec); }, { gun: 'hold' });
}
runDef('pistol_run', st(two(frame([-0.1, 1.2, 0.32], [0.05, -0.3, 1])), PIDLE));
runDef('rifle_run', st(two(frame([-0.18, 1.15, 0.2], [0.6, 0.35, 0.7]), RIFLE_G), RIDLE));

// ---------------------------------------------------------------- firing
function fire(name, base, mk, o = {}) {
  def(name, m => {
    const k = mk(1), k2 = mk(0.4);
    return K(m, [[0, base], [Math.min(0.04, m.dur * 0.25), k, 'snap'], [m.dur * 0.5, k2, 'out'], [m.dur, base]], RIGID);
  }, { gun: 'fire', upper: true, face: 'focus', ...(o.dur ? { dur: o.dur } : {}) });
}
const rec = (base, hands, k, a = 1) => st({ ...hands, spine: add(base.spine, [-3 * k * a, 0, 0]), head: add(base.head, [-2 * k * a, 0, 0]) }, base);
fire('pistol_fire', PAIM, k => rec(PAIM, two(kick(PF, 0.05 * k, 0.3 * k)), k));
fire('deagle_fire', PAIM, k => rec(PAIM, two(kick(PF, 0.08 * k, 0.55 * k)), k, 2), { dur: 0.35 });
fire('aim_hold_fire', AHOLD, k => rec(AHOLD, { R: hold('R', kick(AF, 0.06 * k, 0.45 * k), { pole: [-0.5, -1, 0] }) }, k), { dur: 0.3 });
fire('dual_fire', DAIM, k => rec(DAIM, dual(kick(DR, 0.05 * k, 0.3 * k), kick(DL, 0.03 * k, 0.15 * k)), k));
fire('dual_fire2', DAIM, k => rec(DAIM, dual(kick(DR, 0.03 * k, 0.15 * k), kick(DL, 0.05 * k, 0.3 * k)), k), { dur: 0.25 });
fire('rifle_fire', RAIM, k => rec(RAIM, two(kick(RF, 0.04 * k, 0.08 * k), RIFLE_G, RO), k));
fire('shotgun_fire', RAIM, k => rec(RAIM, two(kick(RF, 0.08 * k, 0.3 * k), RIFLE_G, RO), k, 3), { dur: 0.45 });
fire('smg_fire', SAIM, k => rec(SAIM, two(kick(SF, 0.03 * k, 0.12 * k), SMG_G), k));

// ---------------------------------------------------------------- reloads
{
  const F1 = frame([-0.1, 1.3, 0.35], [0.2, 0.5, 0.85], [-0.4, 0.8, -0.4]);
  const base = st({ look: [-0.1, 1.3, 0.4], lookW: 0.8, ch: { look: 0 } }, PB);
  const r = (L, F = F1, o = {}) => st({ R: hold('R', F), L, ...o }, base);
  const belt = W([0.18, 1.0, 0.12], { f: 'grip', pole: [0.8, -0.3, -1] });
  const mag = (dy = 0) => W(F1.at([0.02, -0.14 + dy, -0.02]), { f: 'grip', grip: 1, dir: F1.dir([-0.3, 0.5, 0.8]), palm: F1.y, pole: [0.6, -1, 0] });
  const slide = dz => W(F1.at([0.03, 0.08, 0.08 + dz]), { f: 'claw', grip: 1, dir: F1.dir([-1, 0, 0.2]), palm: mul(F1.y, -1), pole: [1, -0.2, 0] });
  def('reload', m => K(m, [[0, PAIM], [0.2, r(mag(-0.1))], [0.45, r(belt)], [0.7, r(mag(-0.06))], [0.8, r(mag(0.02), kick(F1, 0, 0.1)), 'in'], [0.95, r(slide(0))], [1.05, r(slide(-0.08)), 'out'], [m.dur, PAIM]]), { gun: 'reload', upper: true, events: [[0.8, 'mag'], [1.05, 'rack']] });
  // dual: drop both magazines, seat new ones at the belt
  const up = (x, y = 1.5, z = 0.25) => frame([x * 1.1, y + 0.05, z], [x * 0.8, 1, 0.15], [0, 0.15, -1]);
  const dn = (x, y = 1.05) => frame([x, y, 0.15], [0, -0.3, 1], [0, 1, 0.3]);
  def('dual_reload', m => K(m, [[0, DAIM], [0.25, st(dual(up(-0.25), up(0.25)), DB), 'out'], [0.5, st(dual(up(-0.27, 1.55), up(0.27, 1.55)), DB)], [0.85, st(dual(dn(-0.2), dn(0.2)), DB)], [1.0, st(dual(dn(-0.2, 1.0), dn(0.2, 1.0)), DB), 'in'], [m.dur, DAIM]]), { dur: 1.3, gun: 'reload', upper: true, events: [[1.0, 'mag']] });
}
{
  const F1 = frame([-0.14, 1.25, 0.25], [0.35, 0.3, 0.9], [-0.4, 0.9, 0]);
  const base = st({ look: [0, 1.2, 0.5], lookW: 0.8, head: [0, 0, 0], ch: { look: 0 } }, RB);
  const r = (L, F = F1, gr = 0) => st({ R: hold('R', F), L, ch: { grip: gr, look: 0 } }, base);
  const mag = dy => W(F1.at([0.02, -0.1 + dy, 0.12]), { f: 'grip', grip: 1, dir: F1.dir([-0.8, 0, 0.5]), palm: F1.dir([-0.5, 0.3, -0.8]), pole: [0.6, -1, 0] });
  const pouch = H([0.12, 1.15, 0.18], { f: 'grip', pole: [1, -0.5, 0] });
  const bolt = dz => W(F1.at([0.05, 0.07, 0.1 + dz]), { f: 'claw', grip: 1, dir: F1.dir([-1, 0, 0.2]), palm: mul(F1.y, -1), pole: [1, -0.3, 0] });
  def('rifle_reload', m => K(m, [[0, RAIM], [0.25, r(mag(0))], [0.4, r(mag(-0.15)), 'out'], [0.65, r(pouch)], [0.95, r(mag(-0.1))], [1.05, r(mag(0.02), kick(F1, 0, 0.08)), 'in'], [1.22, r(bolt(0))], [1.32, r(bolt(-0.1)), 'out'], [m.dur, RAIM]]), { gun: 'reload', upper: true, events: [[1.05, 'mag'], [1.32, 'rack']] });
}

// ---------------------------------------------------------------- handling
const HOLSTER = frame([-0.24, 1.0, 0.0], [0, -1, 0.1], [0, 0.1, 1]);
const atHip = st({ R: hold('R', HOLSTER, { pole: [-0.5, 0, -1] }), spine: [0, -8, 0] });
def('draw', m => K(m, [[0, STAND], [0.12, atHip, 'out'], [0.25, st({ R: hold('R', frame([-0.22, 1.2, 0.2], [0, -0.2, 1])) })], [m.dur, PIDLE]], NOLAG), { gun: 'draw', upper: true, events: [[0.12, 'draw']] });
def('holster', m => K(m, [[0, PIDLE], [0.3, atHip], [m.dur, STAND]], NOLAG), { gun: 'draw', upper: true, events: [[0.3, 'holster']] });
def('quickdraw', m => K(m, [[0, atHip], [0.1, st({ R: hold('R', frame([-0.2, 1.2, 0.25], [0, 0, 1])) }, atHip), 'in'], [0.22, st(two(kick(PF, 0, 0.12)), PAIM), 'out'], [m.dur, PAIM]], NOLAG), { gun: 'aim', upper: true, face: 'focus', end: 'pistol_aim', events: [[0.05, 'draw']] });
// Standoff: hand hovers at the hip, then the gun comes up in one motion.
def('standoff', m => {
  const hover = st({ hip: [0, 0.95, 0], spine: [2, 0, 0], R: W([-0.32, 1.02, 0.05], { f: 'claw', dir: [0, -1, 0.2], palm: LF, pole: [-1, 0, -0.5] }), L: W([0.3, 1.0, 0.05], { f: 'claw', dir: [0, -1, 0.2], palm: RT, pole: [1, 0, -0.5] }), ...legs({ at: [0.2, 0, 0], yaw: 12 }) });
  const s = K(m, [[0, hover], [0.9, st({ R: { at: [-0.3, 1.04, 0.04], keep: 1 }, head: [4, 0, 0] }, hover)], [1.05, P(atHip, { fL: hover.fL, fR: hover.fR }), 'in'], [1.25, st({ R: hold('R', kick(AF, 0, 0.1), { pole: [-0.5, -1, 0] }) }, AHOLD), 'out'], [m.dur, AHOLD]], NOLAG);
  return s;
}, { gun: 'aim', face: 'focus', end: 'aim_hold', events: [[1.05, 'draw'], [1.25, 'ready']] });

// Pistol whip.
def('pistol_whip', m => {
  const wind = st({ hip: [0, 0.9, 0.1], rot: [6, -40, 0], spine: [6, -15, 0], R: hold('R', frame([-0.45, 1.6, 0.05], [0.3, 0.8, 0.3], [0, 0.3, -1]), { pole: [-1, 0, -0.3] }), L: O([0.15, 1.35, 0.35], { f: 'fist' }) }, PB);
  const hit = st({ hip: [0.02, 0.86, 0.25], rot: [12, 20, 0], spine: [12, 30, 6], fL: { at: [0.15, 0, 0.5] }, fR: { at: [-0.15, 0, -0.1], yaw: -10, pitch: 35 },
    R: hold('R', frame([0.0, 1.5, 0.9], [1, 0.1, 0.3], [0, 0.3, -1]), { pole: [-1, 0.2, 0], via: [-0.15, 0.05, 0.1] }), L: O([0.25, 1.25, 0.1], { f: 'fist' }) }, PB);
  return strike(m, { base: PAIM, wind, windT: 0.08, hit, after: st({ R: hold('R', frame([0.2, 1.4, 0.8], [1, -0.2, -0.2], [0, 0.3, -1]), { pole: [-1, 0.2, 0] }) }, hit) });
}, { limb: 'handR', face: 'effort', gun: 'melee' });

// ---------------------------------------------------------------- dives
// Airborne shooting. Each variant travels its own way while the guns stay on +Z.
const gunsAt = (c, o = {}) => dual(frame(add(c, [-0.18, 0, 0]), FW, [0.3, 1, 0]), frame(add(c, [0.18, 0.02, 0]), FW, [-0.3, 1, 0]), o);
function diveClip(m, pose, o = {}) {
  const drift = st({ hip: add(pose.hip, [0, -0.08, 0]), rot: add(pose.rot, o.drift || [0, 0, 0]) }, pose);
  for (const h of ['L', 'R']) drift[h] = { ...pose[h], at: add(pose[h].at, [0, -0.08, 0]) };
  const land = o.land || P(DOWNED, { ...gunsAt([0, 0.55, 0.1]), head: [30, 0, 0] });
  const keys = [[0, st({ hip: [0, 0.8, 0], rot: [15, -8, 0] }, DAIM)], [0.22, pose, 'out'], [o.holdTo ?? 0.95, drift, 'lin']];
  if (o.land !== false) keys.push([m.dur, land, 'in']); else keys.push([m.dur, drift]);
  const s = K(m, keys, NOLAG);
  // recoil chatter while airborne
  over(s, t => env(t, 0.2, 0.3, (o.holdTo ?? 0.95) - 0.1, o.holdTo ?? 0.95), (e, k, t) => {
    const a = Math.max(0, Math.sin(t * 40)) * 0.03 * k, b = Math.max(0, Math.sin(t * 40 + 2)) * 0.03 * k;
    e.reach('R', add(e.saved.R.at, [0, a * 0.5, -a])); e.reach('L', add(e.saved.L.at, [0, b * 0.5, -b]));
  }, {});
  return o.travel ? s.setTravel(o.travel, u => u * (1.3 - 0.3 * u)) : s;
}
const dAir = o => fly({ look: [0, 1.4, 10], lookW: 1, ...o });
// Forward: the mirrored subway dive, stretched long with the trailing leg straight.
// Chest up over a long split, the right gun leading and the left arm swept out for balance.
const DFWD = dAir({ hip: [0, 1.1, -0.1], rot: [48, 12, 0], spine: [-26, 8, 0],
  R: hold('R', frame([-0.1, 1.45, 0.85], FW, [0.3, 1, 0]), { pole: [-0.6, -1, 0] }),
  L: hold('L', frame([0.5, 1.45, -0.05], [0.5, 0.2, 1], [0, 1, -0.2]), { pole: [0.6, -0.6, -0.6] }),
  fL: Air([0.14, 0.62, 0.12], { ank: [35, 0, 0], pole: [0, 0.4, 1] }), fR: Air([-0.14, 0.85, -0.92], { ank: [60, 0, 0], pole: [0, -1, 0.3] }) });
// Sideways to the right: laid out on the side, head leading.
const DSIDE = dAir({ hip: [0, 1.0, 0], rot: [10, 0, -70], spine: [10, 0, 20], ...gunsAt([-0.3, 1.2, 0.55]),
  fL: leg([0.15, 0.2, 0.0], { pitch: 50 }), fR: leg([-0.15, 0.4, 0.3], { pole: [0, 0.5, 1], pitch: 40 }) });
// Backward: falling away onto the back, still firing.
const DBACK = dAir({ hip: [0, 0.95, 0], rot: [-60, 0, 0], spine: [25, 0, 0], ...gunsAt([0, 1.35, 0.15]),
  fL: leg([0.15, 0.35, 0.35], { pole: [0, 0.5, 1] }), fR: leg([-0.15, 0.2, 0.15]) });
const DLANDB = P(DOWNED, { rot: [-70, 0, 0], spine: [30, 0, 0], hip: [0, 0.18, 0], ...gunsAt([0, 0.6, 0.2]), look: [0, 1.2, 10], lookW: 1, head: [0, 0, 0] });
def('dive_shoot', m => diveClip(m, DSIDE, { drift: [0, 0, -8], land: DLANDB, travel: [-4, 0, 0] }), { gun: 'aim', air: 1, noik: 1, face: 'focus', fade: 0.06 });
variant('dive_shoot_r', m => diveClip(m, DSIDE, { drift: [0, 0, -8], land: false }), { dur: 1.2, gun: 'aim', air: 1, noik: 1, face: 'focus', fade: 0.06 });
def('dive_shoot_f', m => diveClip(m, DFWD, { drift: [8, 0, 0], land: false, travel: [0, 0, 4] }), { dur: 1.2, gun: 'aim', air: 1, noik: 1, face: 'focus', fade: 0.06 });
def('dive_shoot_b', m => diveClip(m, DBACK, { drift: [-8, 0, 0], land: false, travel: [0, 0, -4] }), { dur: 1.2, gun: 'aim', air: 1, noik: 1, face: 'focus', fade: 0.06 });

// Getting back up after each dive, guns still forward.
{
  const R_ = (name, fn) => variant(name, fn, { dur: 0.6, gun: 'aim', noik: 1, face: 'focus', fade: 0.05 });
  const drift = (pose, d) => { const s = st({ hip: add(pose.hip, [0, -0.08, 0]), rot: add(pose.rot, d) }, pose); for (const h of ['L', 'R']) s[h] = { ...pose[h], at: add(pose[h].at, [0, -0.08, 0]) }; return s; };
  const low = (o = {}) => st({ hip: [0, 0.62, 0], rot: [18, -8, 0], spine: [10, 8, 0], ...gunsAt([0, 1.12, 0.55]), fL: { at: [0.18, 0, 0.25], yaw: -5 }, fR: { at: [-0.2, 0, -0.3], yaw: -35, pitch: 40 }, ...o }, DAIM);
  // Forward: catch the weight on the lead knee and push up.
  R_('dive_up_f', m => K(m, [[0, drift(DFWD, [8, 0, 0])],
    [0.14, dAir({ hip: [0, 0.5, -0.05], rot: [40, -8, 0], spine: [-15, 8, 0], ...gunsAt([0, 0.95, 0.65]), fL: { at: [0.16, 0, 0.25], yaw: -5, pole: [0.1, 0.3, 1] }, fR: Air([-0.18, 0.13, -0.5], { pitch: 70, pole: [-0.1, -1, 0.6], toe: -50 }) }), 'in'],
    [0.3, low({ hip: [0, 0.55, 0] })], [m.dur, DAIM]], NOLAG));
  // Sideways: land on the hip and swing the legs under.
  R_('dive_up_r', m => K(m, [[0, drift(DSIDE, [0, 0, -8])],
    [0.14, dAir({ hip: [0, 0.3, 0], rot: [0, 10, -45], spine: [15, -5, 25], ...gunsAt([-0.15, 0.75, 0.5]), fL: Air([0.5, 0.15, 0.4], { ank: [20, 0, 0], pole: [0.3, 1, 0.3] }), fR: Air([0.2, 0.1, 0.45], { ank: [20, 0, 0], pole: [-0.2, 1, 0.3] }) }), 'in'],
    [0.34, low({ hip: [0, 0.55, 0], rot: [15, 0, -8], spine: [12, 5, 6], fL: { at: [0.3, 0, 0.2], yaw: 10 }, fR: { at: [-0.2, 0, -0.15], yaw: -30, pitch: 30 } })], [m.dur, DAIM]], NOLAG));
  // Backward: touch down on the back, rock forward and spring up.
  R_('dive_up_b', m => K(m, [[0, drift(DBACK, [-8, 0, 0])],
    [0.12, dAir({ hip: [0, 0.25, -0.05], rot: [-60, 0, 0], spine: [30, 0, 0], ...gunsAt([0, 0.75, 0.3]), fL: Air([0.16, 0.3, 0.5], { ank: [20, 0, 0], pole: [0.2, 1, 0.3] }), fR: Air([-0.16, 0.2, 0.55], { ank: [20, 0, 0], pole: [-0.2, 1, 0.3] }) }), 'in'],
    [0.34, low({ hip: [0, 0.55, 0.05], rot: [22, -8, 0] })], [m.dur, DAIM]], NOLAG));
}

// Shoot-dodge: drop into a low sideways slide and come back up firing.
def('shoot_dodge', m => {
  const low = st({ hip: [0, 0.4, 0], rot: [-25, 20, -25], spine: [20, -15, 15], look: [0, 1.3, 10], lookW: 1, fit: false, ...gunsAt([-0.1, 0.85, 0.5]),
    fL: Air([0.45, 0.1, 0.55], { dir: [0.5, 0.5, 1], up: [0, 1, -0.5], pole: [0.3, 1, 0.3] }), fR: Air([0.0, 0.1, 0.5], { dir: [0.3, 0.3, 1], up: [0, 1, -0.3], pole: [-0.3, 1, 0.3] }) });
  return K(m, [[0, DAIM], [0.25, low, 'out'], [0.65, st({ hip: [0, 0.38, 0] }, low)], [m.dur, DAIM]], NOLAG).setTravel([-2.5, 0, 0], u => 1 - (1 - u) ** 2);
}, { gun: 'aim', noik: 1, face: 'focus', fade: 0.06 });
