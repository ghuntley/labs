// Every one-shot action, as a function of its own clock so that slow motion and scrubbing work.
//   f(p, u, c): u runs 0..1, c.h is where the blow lands (0..1), c.s seconds elapsed.
//   up: upper body only.  full: always the whole body.  in/out: seconds to blend.  clip: captured motion beneath.
import { S, C, TAU, sm, mix, wob, sat, K, ramp, lin, win, bump, ring, EASE } from './puppet.js';
import { O, onHips, hipsBoth, clasp, crossed, onChest, onBelly, chin, toMouth, toBrow, cheeks, salute, pointAt, fistUp, openOut, coverGroin, pray, stance, supine, prone, squat, fight, kneel1 } from './poses.js';
import { isGun, isBlade, holdOf } from './holds.js';
import { aimGun, twoHand, guardBlade } from './carry.js';
import { faintPose, liePose } from './loops.js';

const PAIN = { frown: 0.8, sad: 0.6, squint: 0.8, grin: 0.6 }, SHOCK = { wide: 1, brow: 0.8, jaw: 0.6 }, JOY = { smile: 1, grin: 0.6, brow: 0.4 }, ANGER = { frown: 1, sneer: 0.5, grin: 0.5 };
// A blow: rest -> wind-up (held through the telegraph) -> strike -> follow-through -> rest.
const blow = (u, h, rest, wind, hit, thru = hit) => K(u, [0, rest, h * 0.55, wind, 'o', h * 0.82, wind, h, hit, 'i', h + (1 - h) * 0.25, thru, 'o', h + (1 - h) * 0.4, thru, 1, rest]);
const lunge = (p, k, d = 0.2) => { p.erect(0.7); p.hipAt(0.84 - k * 0.06, k * d); p.foot('L', 0.13, 0, 0.2 + k * d); p.foot('R', 0.18, 0, -0.25, { y: 0.6, p: k * 0.3 }); };
// A blade stroke through keys of [x, y, z, upx, upy, upz].
function stroke(p, u, c, wind, hit, thru, twist, step = 0.2) {
  const rest = [0.1, -0.3, 0.32, -0.25, 1, 0.55];
  const v = blow(u, c.h, rest, wind, hit, thru), k = blow(u, c.h, 0, -0.4, 1, 1.1), tw = blow(u, c.h, 0, -twist, twist * 0.8, twist);
  if (p.lower) lunge(p, Math.max(0, k), step);
  p.lean(0.1 + k * 0.2, 0, tw); p.head(0, -tw * 0.7);
  const up = [v[3], v[4], v[5]];
  twoHand(p, 'R', v[0], v[1], v[2], up, Math.abs(up[1]) > 0.7 ? [0, -0.4, 1] : [0, 1, 0.3]);
  p.feel(ANGER, 0.8);
}
const unarmed = (c, name) => !c.held || c.held === 'ring';

export const ACTS = {
  // ------------------------------------------------------------ conversation
  nod: { up: 1, f(p, u) { const k = Math.max(0, S(u * TAU * 2 - 0.3)) * (1 - u * 0.4); p.head(0.32 * k - 0.04); p.lean(0.03 * k); p.feel({ brow: 0.3, smile: 0.2 }); } },
  shake: { up: 1, f(p, u) { p.head(0.06, S(u * TAU * 2.5) * 0.45 * (1 - u * 0.5)); p.feel({ frown: 0.3, blink: 0.3 }); p.nolook(0.3); } },
  shrug: { up: 1, f(p, u) { const k = K(u, [0, 0, 0.1, -0.2, 0.3, 1, 'b', 0.7, 1, 1, 0]); p.shrug(0.3 * k); p.head(0.05 * k, 0, 0.18 * k); openOut(p, 0.4, -0.22, 0.25, sat(k)); p.feel({ brow: 0.9, sad: 0.3, pout: 0.2 }, sat(k)); } },
  wave: { up: 1, f(p, u, c) { const s = S(c.s * 14); p.hand('R', 0.25 + s * 0.1, 0.32, 0.15, { at: 'sh', f: [s * 0.5, 1, 0], n: [0, 0, 1], g: 'open', e: [1, -1, 0] }); p.head(0, 0, -0.08); p.feel({ smile: 0.8, brow: 0.4 }); p.set('wag', 1); } },
  point: { up: 1, f(p, u, c) { const k = K(u, [0, 0, 0.1, -0.3, c.h, 1.1, 'o', 0.4, 1, 1, 1]); p.lean(0.06 * k, 0, 0.2 * k); p.head(0, -0.15 * k); if (c.held === 'remote') p.hand('R', 0.05, 0.0, 0.4 + 0.15 * k, { at: 'sh', up: [0, 1, 0], fw: [-0.1, 0.05, 1], g: 'gun' }); else pointAt(p, 'R', 1, 0.0, 0.05, 0.45 + 0.2 * k); p.feel({ brow: 0.5 }); } },
  facepalm: { up: 1, f(p, u, c) { const k = K(u, [0, 0, c.h * 0.6, -0.3, c.h, 1, 'i', 1, 1]); p.head(0.3 * k + ring(c.s - c.hs) * 0.08, S(c.s * 5) * 0.12 * ramp(u, 0.4, 0.6)); p.lean(0.1 * k); p.shrug(-0.05 * k);
    p.hand('R', 0.01, 0.0, 0.07, { at: 'head', f: [-0.4, 1, 0], n: [0, 0, -1], g: 'relax', e: [0.3, -1, 0.5], w: sat(k) }); p.feel({ blink: 0.9, frown: 0.5 }, sat(k)); p.nolook(); } },
  // glance, look away, freeze, whip back
  doubletake: { up: 1, in: 0.1, f(p, u, c) {
    const y = K(u, [0, 0, 0.12, 0.15, 0.3, -0.9, 0.42, -0.95, c.h, 0.12, 'B', 0.65, 0, 1, 0]), k = K(u, [0, 0, 0.44, 0, c.h + 0.03, 1, 'B', 0.85, 0.9, 1, 0.6]);
    p.nolook(); p.lean(-0.18 * k, 0, y * 0.35); p.head(-0.12 * k, y * 0.75); p.shrug(0.2 * k);
    if (p.lower) { p.move(0, 0.04 * bump(u, 0.45, 0.62), -0.06 * k); }
    p.both(0.32, -0.05, 0.25, { ...O.fwd, g: 'open', w: sat(k) }); p.feel({ wide: 1, brow: 1, jaw: 0.8 }, sat(k)); p.set('squash', -0.15 * bump(u, 0.46, 0.65)); p.set('ears', k);
  } },
  gasp: { up: 1, in: 0.06, f(p, u, c) { const k = K(u, [0, 0, c.h, 1, 'b', 1, 0.9]); p.lean(-0.14 * k); p.head(-0.12 * k); p.shrug(0.2 * k); toMouth(p, 'R', sat(k), 0.07); onChest(p, 'L', sat(k)); p.feel({ wide: 1, brow: 0.8, oo: 0.6, jaw: 0.4 }); } },
  recoil: { up: 1, in: 0.05, f(p, u, c) { const k = K(u, [0, 0, c.h, 1, 'o', 0.5, 0.8, 1, 0]); p.move(0, -0.04 * k, -0.15 * k); p.lean(-0.3 * k, 0, 0.3 * k); p.head(-0.1 * k, 0.4 * k); p.shrug(0.2 * k);
    p.both(0.15, 0.05, 0.3, { ...O.fwd, g: 'open', w: k }); p.feel({ wide: 0.8, frown: 0.5, grin: 0.5 }, k); } },
  bow: { f(p, u, c) { const k = K(u, [0, 0, c.h, 1, 0.65, 1, 1, 0]); p.move(0, -0.03 * k, -0.1 * k); p.tilt(0.3 * k); p.lean(0.6 * k); p.head(0.2 * k);
    onBelly(p, 'R', k); p.hand('L', 0.45, -0.2, -0.1, { ...O.up, g: 'open', w: k }); p.nolook(1 - k); } },
  saluteOnce: { up: 1, in: 0.08, f(p, u, c) { const k = K(u, [0, 0, c.h, 1, 'b', 0.75, 1, 1, 0]); p.lean(-0.07 * k); p.head(-0.06 * k); salute(p, sat(k)); p.arm('L', 0.1, 0, 0.05, { w: sat(k), g: 'fist' }); } },
  laugh: { up: 1, f(p, u, c) { const b = S(c.s * 18), k = K(u, [0, 0, 0.15, -1, 'o', 0.5, -0.6, 0.75, 0.8, 1, 0.3]); p.lean(0.25 * k + b * 0.03); p.shrug(0.05 + b * 0.06); p.head(0.3 * k + b * 0.05);
    onBelly(p, 'L'); p.hand('R', 0.15, -0.4 + Math.abs(S(c.s * 7)) * 0.15, 0.25, { ...O.down, g: 'open' }); p.feel({ smile: 1, grin: 0.7, jaw: 0.4 + b * 0.25, squint: 0.9 }); } },

  // ------------------------------------------------------------ blows
  slap: { up: 1, in: 0.05, f(p, u, c) { const v = blow(u, c.h, [0.25, -0.3, 0.25], [0.6, 0.15, 0.05], [0.0, 0.1, 0.6], [-0.35, 0.0, 0.4]), tw = blow(u, c.h, 0, -0.5, 0.4, 0.6);
    p.lean(0.1, 0, tw); p.head(0, -tw * 0.6); p.hand('R', ...v, { f: [-0.3, 0.6, 1], n: [-1, 0, 0.3], g: 'flat', e: [1, -0.5, -0.3] }); p.feel(ANGER, 0.7); } },
  punch: { in: 0.05, f(p, u, c) { const s = c.n % 2 ? 'R' : 'L', g = s === 'R' ? 1 : -1; const v = blow(u, c.h, [0.12, 0.0, 0.25], [0.2, -0.02, 0.05], [0.0, 0.05, 0.68], [0.0, 0.05, 0.66]), k = blow(u, c.h, 0, -0.3, 1);
    if (p.lower) lunge(p, Math.max(0, k), 0.15);
    p.lean(0.1 + k * 0.12, 0, g * k * 0.6); p.head(0.05, -g * k * 0.5);
    p.hand(s, ...v, { at: 'body', f: [0, 0, 1], n: [0, -1, 0], g: 'fist', e: [1, -0.6, -0.3] }); p.hand(s === 'R' ? 'L' : 'R', 0.12, 0.02, 0.22, { f: [0, 1, 0.3], n: [-1, 0, 0], g: 'fist' }); p.feel(ANGER, 0.8); } },
  kick: { full: 1, in: 0.05, f(p, u, c) { const k = blow(u, c.h, 0, 0.4, 1, 0.9), ext = blow(u, c.h, 0, 0, 1, 0.9);
    p.erect(0.8); p.hipAt(0.88, -0.05 * ext); p.tilt(-0.3 * ext, 0.2 * ext); p.foot('L', 0.1, 0, 0, { y: 0.4 });
    p.leg('R', 1.7 * k, 0.1, 1.9 * k * (1 - ext) + 0.1, 0.3 * ext, sat(k * 3));
    p.lean(0.15 * ext); p.head(0.15 * ext, -0.2 * ext); p.arms2(0.6 + 0.6 * k, 0.5, 1.2, { g: 'fist' }); p.feel(ANGER, 0.8); } },
  shove: { in: 0.05, f(p, u, c) { const k = blow(u, c.h, 0, -0.5, 1, 1); if (p.lower) lunge(p, Math.max(0, k), 0.25); p.lean(0.1 + 0.25 * k); p.head(-0.15 * k);
    p.both(0.16, -0.12, 0.35 + 0.28 * k, { ...O.fwd, g: 'open', e: [1, -0.8, -0.3] }); p.feel(ANGER, 0.7); } },
  hit: { up: 1, in: 0.03, f(p, u, c) { const k = K(u, [0, 0.3, c.h, 1, 'o', 1, 0]), g = c.n % 2 ? 1 : -1; p.move(0, -0.04 * k, -0.1 * k); p.lean(-0.3 * k, 0.1 * g * k, 0.4 * g * k); p.head(-0.35 * k + ring(c.s) * 0.1, 0.5 * g * k, 0.2 * g * k);
    p.arms2(0.5, 0.5, 0.8, { w: k * 0.8, g: 'open' }); p.feel(PAIN, k); p.set('squash', 0.12 * k); } },
  bump: { up: 1, in: 0.04, f(p, u, c) { const k = K(u, [0, 0.2, c.h, 1, 'o', 1, 0]), r = ring(c.s, 14, 5); p.move(0, -0.05 * k, -0.15 * k); p.lean(-0.25 * k + r * 0.15, r * 0.1); p.head(0.2 * k - r * 0.3);
    p.arm('L', 1.2 + r, 0.8, 0.5, { w: k, g: 'open' }); p.arm('R', 1.0 - r, 0.6, 0.6, { w: k, g: 'open' }); p.feel({ wide: 0.8, oo: 0.6, frown: 0.3 }, k); } },
  bonk: { in: 0.03, f(p, u, c) { const k = K(u, [0, 0.4, c.h, 1, 'o', 0.3, 0.3, 1, 0.2]), r = ring(c.s, 16, 3.5), d = ramp(u, 0.15, 0.3);
    p.move(r * 0.04, -0.08 * k, -0.08 * k); p.lean(-0.25 * k + 0.1 * d, r * 0.15); p.head(-0.5 * k + r * 0.2, S(c.s * 6) * 0.3 * d, C(c.s * 6) * 0.3 * d);
    p.both(0.06, 0.13, 0.0, { at: 'head', f: [-0.8, 0.3, 0.3], n: [0, -1, 0], g: 'claw', e: [1, 0, 0.3], w: d });
    p.feel(u < 0.2 ? { squint: 1, grin: 0.8, frown: 0.6 } : { blink: 0.5, sad: 0.5, oo: 0.4 }); p.set('squash', 0.35 * K(u, [0, 0.5, 0.06, 1, 0.25, 0])); p.nolook(); } },

  // ------------------------------------------------------------ pratfalls
  // Feet fly up, flat on the back.
  knock: { full: 1, in: 0.04, stay: 1, f(p, u, c) {
    const h = c.h, a = K(u, [0, 0.15, h, 1, 'I', 1, 1]), air = bump(u, 0, h), bo = Math.abs(ring(c.s - c.hs, 14, 9));
    if (u > h + 0.25) { faintPose(p, c); p.move(0, bo * 0.05, 0); return; }
    p.free(); p.erect(1, true); p.hipAt(mix(0.88, 0.12, a) + air * 0.25 + bo * 0.06, mix(0, 0.1, a)); p.lie(-1.52 * a - air * 0.2);
    const fl = air + (u > h ? 0.3 * (1 - ramp(u, h, h + 0.25)) : 0);
    p.leg('L', 0.05 + 1.0 * fl, 0.18, 0.1 + 0.4 * fl, 0.5); p.leg('R', 0.5 * a + 0.8 * fl, 0.3, 0.6 + 0.4 * a, 0.3);
    p.arm('L', mix(2.4, 1.9, a) + S(c.s * 30) * 0.3 * air, 0.6 * air - 0.1, 0.5, { side: 1, g: 'open' }); p.arm('R', mix(2.2, 0.7, ramp(u, h, h + 0.25)), 0.8 * air - 0.1, 0.3, { g: 'open' });
    p.head(0.3 * air - 0.1, 0.5 * ramp(u, h, h + 0.25)); p.feel(u < h ? SHOCK : { blink: 1, aa: 0.4 }); p.set('squash', 0.2 * bump(u, h - 0.03, h + 0.15)); p.nolook();
  } },
  // A teeter, then over like a felled tree.
  fall: { full: 1, in: 0.08, stay: 1, f(p, u, c) {
    const h = c.h, a = K(u, [0, 0, h * 0.3, -0.05, h, 1, 'i', 1, 1]), bo = Math.abs(ring(c.s - c.hs, 13, 8)), set = ramp(u, h, h + 0.3);
    if (set >= 1) { faintPose(p, c); return; }
    p.free(); p.erect(1, true);
    const ang = -1.52 * a + bo * 0.12, L = 0.9;
    // pivot about the heels, sliding so the hips end over the mark
    p.hipAt(Math.max(0.12, 0.1 + (L - 0.1) * C(ang) * (1 - a * 0.1)) , 0.1 * a - 0.5 * S(-ang) * (1 - a) * 0.5 + 0.0); p.lie(ang);
    const pre = 1 - sat(a * 2);
    p.leg('L', 0.05 + bo * 0.5, 0.18 * set + 0.05, 0.1 + bo, 0.5 * a); p.leg('R', 0.5 * set + bo * 0.6, 0.3 * set + 0.05, set, 0.3);
    p.arm('L', mix(1.5 + S(c.s * 20) * 0.8 * pre, 1.9, set), 0.5 * pre, 0.5, { side: 1 }); p.arm('R', mix(1.5 - S(c.s * 20) * 0.8 * pre, 0.7, set), 0.5 * pre, 0.3);
    p.head(-0.1, 0.5 * set); p.feel(u < h ? SHOCK : { blink: 1, aa: 0.4 }); p.nolook();
  } },
  // Stumble and go down on the face.
  trip: { full: 1, in: 0.05, stay: 1, f(p, u, c) {
    const h = c.h, a = K(u, [0, 0.1, h * 0.4, 0.3, h, 1, 'i', 1, 1]), bo = Math.abs(ring(c.s - c.hs, 13, 8)), set = ramp(u, h, h + 0.3);
    if (set >= 1) { liePose(p, c); return; }
    p.free(); p.erect(1, true); const ang = 1.52 * a - bo * 0.1;
    p.hipAt(Math.max(0.14, 0.12 + 0.78 * C(ang)), -0.1 * a + 0.15 * bump(u, 0, h)); p.lie(ang);
    const pre = 1 - sat(a);
    p.leg('L', -0.5 * pre * (1 - set) + bo * 0.0, 0.15, 0.05 + 0.8 * pre + bo, 0.8); p.leg('R', 0.6 * pre + 0.1, 0.25, 0.5 + 0.5 * pre, 0.8);
    p.arm('L', mix(2.2, 2.3, set), 1.2 * pre + S(c.s * 25) * 0.5 * pre, 0.9 * set + 0.2, { side: 1, g: 'open' }); p.arm('R', mix(2.0, 1.6, set), 1.2 * pre - S(c.s * 25) * 0.5 * pre, 1.2 * set + 0.2, { side: 1, g: 'open' });
    p.head(-0.5 * a - 0.3 * set, 1.1 * set); p.feel(u < h ? SHOCK : { blink: 1, aa: 0.3 }); p.nolook();
  } },
  getup: { full: 1, in: 0.15, out: 0.25, clip: c => (c.was === 'lie' && !c.style.supine ? null : 'getup'), f(p, u, c) {
    if (c.was !== 'lie' || c.style.supine) return;
    // from the face: push up to hands and knees, then stand
    const a = ramp(u, 0, 0.4), b = ramp(u, 0.4, 0.95);
    p.free(); p.erect(1, true); p.hipAt(mix(mix(0.14, 0.5, a), 0.9, b), mix(mix(-0.1, -0.15, a), 0, b)); p.lie(mix(mix(1.52, 1.3, a), 0, b));
    p.foot('L', 0.14, 0, mix(-0.7, 0, ramp(u, 0.1, 0.7)), { k: [0, -1 + b, 0.5 + b], p: 1.2 * (1 - b) }); p.foot('R', 0.14, 0, mix(-0.6, 0.05, ramp(u, 0.2, 0.6)), { k: [0, -1 + b, 0.5 + b], p: 1.2 * (1 - b) });
    p.both(0.22, 0.04, 0.4, { at: 'ground', ...O.down, g: 'flat', w: 1 - ramp(u, 0.4, 0.6), e: [0.6, 0.5, -1] }); p.head(-0.5 * (1 - b));
  } },
  jump: { full: 1, in: 0.05, f(p, u, c) {
    const crouch = K(u, [0, 0, 0.15, 1, 0.25, 0, 0.8, 0, 0.88, 0.8, 1, 0]), air = bump(u, 0.2, 0.85);
    p.erect(0.7); p.hipAt(0.9 - crouch * 0.25 + (c.airborne ? 0 : air * 0.45), 0); p.lean(0.4 * crouch - 0.1 * air);
    if (air > 0.05) { p.free(); p.leg('L', 0.9 * air, 0.1, 1.5 * air, 0.5); p.leg('R', 0.3 * air, 0.1, 1.0 * air, 0.6); } else p.feet(0.13, 0, 0);
    p.arms2(0.3 + 2.0 * air, -0.6 * crouch + 0.3 * air, 0.4, { g: 'open' }); p.set('squash', 0.15 * crouch - 0.12 * bump(u, 0.2, 0.4)); p.feel({ brow: 0.6, oo: 0.3 }, air);
  } },
  land: { full: 1, in: 0.03, f(p, u, c) { const k = K(u, [0, 0.6, c.h, 1, 'o', 1, 0]); p.erect(0.6); p.hipAt(0.9 - 0.3 * k, -0.05 * k); p.foot('L', 0.16, 0, 0.1); p.foot('R', 0.16, 0, -0.12); p.lean(0.5 * k); p.head(-0.3 * k);
    p.arms2(0.3 + 0.9 * k, 0.4 * k, 0.3); p.set('squash', 0.25 * k); } },
  roll: { full: 1, in: 0.04, out: 0.12, clip: 'roll', span: [0.1, 0.95], f(p, u) { p.nolook(); } },
  dive: { full: 1, in: 0.05, out: 0.3, f(p, u, c) {
    const a = K(u, [0, 0.2, 0.3, 0.85, 'o', c.h, 1, 1, 1]), air = c.airborne ? 0 : bump(u, 0, c.h);
    p.free(); p.erect(1, true); p.hipAt(mix(0.85, 0.16, ramp(u, 0.2, c.h)) + air * 0.4, 0); p.lie(1.5 * a);
    p.legs2(-0.1, 0.15, 0.3 + 0.3 * air, 0.8); p.arms2(2.8, 0.2, 0.15, { g: 'open' }); p.head(-0.7); p.feel(SHOCK); p.nolook();
  } },
  dodge: { full: 1, in: 0.04, f(p, u, c) { const k = K(u, [0, 0, c.h, 1, 'o', 0.6, 0.9, 1, 0]), g = c.side || 1; p.erect(0.6); p.hipAt(0.88 - 0.25 * k, -0.05 * k, 0.1 * g * k); p.feet(0.15 + 0.15 * k, 0, 0);
    p.lean(0.3 * k, 0.4 * g * k); p.head(-0.2 * k, 0, -0.2 * g * k);
    if (isBlade(c.held)) guardBlade(p, c); else p.both(0.15, -0.1, 0.28, { f: [0, 1, 0.3], n: [-1, 0, 0], g: 'fist', w: k }); } },
  spin: { full: 1, in: 0.05, f(p, u, c) { const k = bump(u, 0, 1); p.erect(0.8); p.free(); p.hipAt(0.9 + k * 0.08, 0); p.lie(0, EASE.s(u) * TAU * 2, 0.15 * k);
    p.leg('L', 0.1, 0.1, 0.2); p.leg('R', 0.6 * k, 0.4 * k, 0.8 * k);
    if (isBlade(c.held) || c.held) { p.hand('R', 0.55, 0, 0.15, { at: 'sh', up: [1, 0.1, 0.3], fw: [0, 0, 1], g: 'hold' }); p.arm('L', 1.4, 0, 0.3); } else p.arms2(1.5, 0.1, 0.2, { g: 'fist' });
    p.nolook(); } },
  twirl: { full: 1, f(p, u, c) { const k = bump(u, 0, 1);
    if (isBlade(c.held)) { const a = u * TAU * 2; p.hand('R', 0.3, -0.15, 0.35, { up: [0.2, C(a), S(a)], fw: [0, -S(a), C(a)], g: 'hold' }); p.feel({ smirk: 1 }); return; }
    p.erect(0.8); p.free(); p.hipAt(0.93 + k * 0.03, 0); p.lie(0, EASE.s(u) * TAU); p.leg('L', 0, 0.03, 0, 0.6 * k); p.leg('R', 0.5 * k, 0.2, 1.2 * k, 0.6);
    p.arm('L', 0.4 + 2.2 * k, 0.2, 0.6, { side: 1, g: 'open' }); p.arm('R', 0.4 + 1.0 * k, 0.2, 0.3, { g: 'open' }); p.head(-0.15 * k); p.feel(JOY); p.nolook(); } },

  // ------------------------------------------------------------ handling things
  throw: { in: 0.06, f(p, u, c) { const v = blow(u, c.h, [0.25, -0.3, 0.2], [0.35, 0.25, -0.3], [0.15, 0.2, 0.55], [0.0, -0.3, 0.4]), k = blow(u, c.h, 0, -0.8, 0.8, 0.9);
    if (p.lower) lunge(p, Math.max(0, k), 0.2); p.lean(0.25 * k, 0, 0.45 * k); p.head(0, -0.4 * k);
    p.hand('R', ...v, { f: [0, 1 - k * 0.8, 0.3 + 0.7 * Math.max(0, k)], n: [0, -Math.max(0, k), 1], g: u < c.h ? 'hold' : 'open', e: [1, 0, -0.3] }); p.hand('L', 0.2, -0.1 - 0.2 * k, 0.3 - 0.3 * k, { g: 'open' }); p.feel({ frown: 0.6 }); } },
  toss: { up: 1, in: 0.05, f(p, u, c) { const v = K(u, [0, [0.25, -0.5, -0.05], c.h, [0.15, -0.15, 0.5], 'o', 0.5, [0.12, 0.0, 0.55], 1, [0.2, -0.3, 0.3]]); p.lean(0.1 * bump(u, 0, 0.8), 0, 0.2 * bump(u, 0, 0.8));
    p.hand('R', ...v, { f: [0, 0.3, 1], n: [0, 1, 0], g: u < c.h ? 'cup' : 'open' }); } },
  catch: { up: 1, in: 0.04, f(p, u, c) { const k = K(u, [0, 1, c.h, 1, 0.5, 0, 'o', 1, 0]); p.lean(-0.1 * (1 - k) * bump(u, 0, 1)); p.both(0.1, -0.2 + 0.15 * k, 0.28 + 0.22 * k, { f: [0, 0.5, 1], n: [-1, 0.5, 0], g: u < c.h ? 'open' : 'cup' }); p.feel({ wide: 0.5 }, k); } },
  grab: { up: 1, in: 0.05, f(p, u, c) { const k = K(u, [0, 0, c.h, 1, 'o', 0.55, 1, 1, 0.1]); p.lean(0.15 * k, 0, 0.2 * k); p.hand('R', 0.15, -0.25 + 0.1 * k, 0.25 + 0.35 * k, { f: [0, 0, 1], n: [-0.5, -1, 0], g: u < c.h ? 'claw' : 'fist' }); } },
  reach: { up: 1, f(p, u, c) { const k = K(u, [0, 0, c.h, 1, 0.7, 1, 1, 0.2]); p.lean(0.12 * k, 0, 0.15 * k); p.hand('R', 0.12, -0.3 + 0.2 * k, 0.25 + 0.35 * k, { f: [0, 0.1, 1], n: [-0.4, -1, 0], g: 'claw' }); } },
  press: { up: 1, in: 0.06, f(p, u, c) { const k = K(u, [0, 0, c.h * 0.7, 0.8, 'o', c.h, 1.1, 'i', 0.7, 0.85, 1, 0.3]); p.lean(0.1 * k); p.head(0.15 * k); if (c.held === 'glove') p.hand('R', 0.1, -0.3, 0.3 + 0.25 * k, { up: [0, 1, 0], fw: [-1, 0, 0], g: 'hold' });
    else if (c.held === 'keycard' || c.held === 'remote') p.hand('R', 0.1, -0.25, 0.3 + 0.25 * k, { up: [0, 1, 0], fw: [0, 0, 1], g: 'hold' });
    else p.hand('R', 0.1, -0.25, 0.3 + 0.28 * k, { f: [0, 0, 1], n: [0, -1, 0], g: 'point' }); } },
  pullLever: { f(p, u, c) { const k = K(u, [0, 0, 0.25, 0, c.h + 0.1, 1, 'b', 1, 1]); if (p.lower) { p.move(0, -0.08 * k, -0.08 * k); } p.lean(mix(0.25, -0.15, k));
    p.both(0.06, mix(0.15, -0.35, k), mix(0.5, 0.3, k), { up: [-1, 0, 0], fw: [0, 0.3, 1], g: 'fist', e: [1, -0.6, -0.3] }); p.feel({ frown: 0.6, grin: 0.4 }, bump(u, 0.2, 0.7)); } },
  pickup: { f(p, u, c) { const k = K(u, [0, 0, c.h, 1, c.h + 0.1, 1, 0.9, 0]);
    if (p.lower) { p.erect(0.6 * k); p.move(0, -0.5 * k, -0.1 * k); p.foot('L', 0.16, 0, 0.12, { w: k }); p.foot('R', 0.16, 0, -0.1, { w: k }); }
    p.lean(1.1 * k); p.head(-0.3 * k);
    p.hand('R', 0.15, -0.3, 0.3, { ...O.hold }); p.hand('R', 0.12, 0.08, 0.35, { at: 'ground', f: [0, -1, 0.3], n: [0, 0, -1], g: u < c.h ? 'open' : 'hold', w: p.lower ? k : 0 }); } },
  give: { up: 1, f(p, u, c) { const k = K(u, [0, 0, c.h, 1, 0.7, 1, 1, 0]); p.lean(0.1 * k); p.hand('R', 0.15 - 0.08 * k, -0.28 + 0.08 * k, 0.28 + 0.3 * k, { up: [0, 1, 0], fw: holdOf(c.held)?.kind === 'show' ? [-1, 0, 0.3] : [-0.3, 0, 1], g: u < c.h || c.held ? 'hold' : 'open' }); } },
  drink: { up: 1, f(p, u, c) { const k = win(u, 0.05, 0.3, 0.75, 0.95), t = win(u, 0.3, 0.45, 0.7, 0.8); p.head(-0.35 * t + S(c.s * 12) * 0.02 * t); p.lean(-0.08 * t);
    p.hand('R', 0.17, -0.27, 0.3, { ...O.hold }); p.hand('R', 0.05, -0.07 + 0.04 * t, 0.12, { at: 'mouth', up: [-0.2, 1 - t * 0.6, -t * 0.8], fw: [-0.6, 0.2 * t, 0.6], g: 'hold', w: k, e: [0.8, -1, 0.3] });
    p.set('propR', 'mug'); p.feel({ blink: 0.5, oo: 0.5 }, t); } },
  spit: { up: 1, in: 0.05, f(p, u, c) { const pre = K(u, [0, 0, c.h * 0.8, 1, c.h, 0]), k = K(u, [0, 0, c.h * 0.8, 0, c.h + 0.05, 1, 'o', 0.7, 0.8, 1, 0]);
    p.lean(-0.15 * pre + 0.4 * k); p.head(-0.2 * pre - 0.1 * k); p.shrug(0.2 * pre); p.arms2(0.3 + 0.6 * k, -0.3 * k, 0.5, { w: Math.max(pre, k), g: 'open' });
    p.feel({ puff: 1, wide: 1 }, pre); p.feel({ oo: 1, jaw: 0.3, squint: 0.8, frown: 0.4 }, k); } },
  yawn: { up: 1, in: 0.3, out: 0.4, f(p, u, c) { const k = win(u, 0.05, 0.35, 0.65, 0.95); p.lean(-0.15 * k); p.head(-0.35 * k); p.shrug(0.15 * k);
    p.hand('L', 0.3, 0.45, -0.05, { at: 'sh', f: [0.3, 1, 0], n: [0, 0, 1], g: 'fist', w: k, e: [1, 0, 0] }); toMouth(p, 'R', k, 0.1); p.feel({ jaw: 1, aa: 0.6, squint: 1, sad: 0.4 }, k); p.nolook(); } },
  visor: { up: 1, in: 0.06, f(p, u, c) { const k = ramp(u, c.h * 0.6, 0.6), r = p.def.meta?.faceK || 1, dir = c.visorUp ? 1 : -1;
    p.both(0.1 * r, -0.02 + dir * (k - 0.5) * 0.14, 0.1 * r, { at: 'head', f: [-0.3, 1, 0], n: [-0.5, 0, -1], g: 'cup', e: [1, -1, 0.3] }); p.head(-0.08 * dir * k); } },

  // ------------------------------------------------------------ slapstick
  groin: { in: 0.04, out: 0.35, f(p, u, c) {
    const k = K(u, [0, 0, c.h, 1, 'B', 0.85, 1, 1, 0.5]), hop = Math.abs(S(c.s * 9)) * ramp(u, 0.3, 0.4), sq = sat(k);
    if (p.lower) { p.erect(0.8); p.hipAt(0.9 - 0.18 * sq + hop * 0.05, -0.14 * sq); p.tilt(0.4 * k); p.foot('L', 0.12, 0, 0, { k: [-1, 0, 1], y: -0.4 }); p.foot('R', 0.12, hop * 0.08, 0.03, { k: [-1, 0, 1], y: -0.4 }); }
    p.lean((p.lower ? 0.8 : 0.6) * k, S(c.s * 4.5) * 0.12); p.shrug(0.25 * sq); p.head(-0.8 * k);
    coverGroin(p, sq); p.feel(u < 0.3 ? { wide: 1, oo: 1, brow: 1 } : { squint: 1, sad: 1, oo: 0.8, frown: 0.3 }); p.set('squash', 0.2 * bump(u, 0, 0.15));
  } },
  stomp: { full: 1, in: 0.06, f(p, u, c) { const k = K(u, [0, 0, c.h * 0.7, 1, 'o', c.h, 0, 'i', 1, 0]), im = bump(u, c.h, c.h + 0.3);
    p.erect(0.7); p.hipAt(0.9 - 0.06 * im, 0, 0.05 * k); p.foot('L', 0.12, 0, 0); p.foot('R', 0.15, 0.35 * k, 0.1 * k + 0.03, { k: [0.2, 0.5, 1] });
    p.lean(-0.1 * k + 0.2 * im); p.both(0.3, -0.4 + 0.15 * k, 0.1, { f: [0, -1, 0.3], n: [-1, 0, 0], g: 'fist', e: [1, 0, -0.5] }); p.feel(ANGER); p.set('squash', 0.15 * im); } },
  tantrum: { in: 0.08, f(p, u, c) { const t = c.s * 16, s = S(t);
    if (p.lower) { p.erect(0.8); p.hipAt(0.86 + Math.abs(s) * 0.04, 0, s * 0.04); p.foot('L', 0.14, Math.max(0, s) * 0.2, 0.05); p.foot('R', 0.14, Math.max(0, -s) * 0.2, 0.05); }
    p.lean(0.15, s * 0.12, S(t * 0.5) * 0.3); p.shrug(0.2); p.head(-0.2, S(t * 0.7) * 0.5, s * 0.1);
    p.hand('L', 0.3, -0.1 + s * 0.25, 0.25, { f: [0, 1, 0.5], n: [-1, 0, 0], g: 'fist', e: [1, -1, 0] }); p.hand('R', 0.3, -0.1 - s * 0.25, 0.25, { f: [0, 1, 0.5], n: [-1, 0, 0], g: 'fist', e: [1, -1, 0] });
    p.feel({ frown: 1, squint: 0.8, jaw: 0.6 + s * 0.2, sad: 0.4 }); } },
  startle: { in: 0.03, f(p, u, c) { const k = K(u, [0, 0, c.h, 1, 'B', 0.6, 0.8, 1, 0]), j = bump(u, 0, 0.4);
    if (p.lower) { p.move(0, j * 0.15, -0.05 * k); if (j > 0.1) { p.free(); p.legs2(0.3 * j, 0.15 * j, 0.6 * j, 0.4); } }
    p.lean(-0.15 * k); p.shrug(0.3 * k); p.head(-0.1 * k); p.both(0.35, 0.15, 0.2, { ...O.fwd, g: 'open', w: sat(k), e: [1, -1, 0] });
    p.feel(SHOCK, sat(k)); p.set('squash', -0.25 * j); p.set('ears', 1); } },
  // Partners 0.8 m apart.
  highfive: { up: 1, f(p, u, c) { const k = K(u, [0, 0, c.h * 0.6, 0.5, c.h, 1, 'i', c.h + 0.15, 0.9, 1, 0]); p.lean(0.08 * k, 0, 0.15 * k);
    p.hand('R', 0.1, 1.75, mix(0.1, c.half(0.4), k), { at: 'real', f: [0, 1, 0.1], n: [0, 0, 1], g: 'open', e: [1, -1, 0] }); p.feel(JOY); } },
  // Partners 0.95 m apart.
  handshake: { up: 1, f(p, u, c) { const k = win(u, 0, c.h, 0.8, 1), pump = S((c.s - c.hs) * 16) * 0.04 * ramp(u, c.h, c.h + 0.1); p.lean(0.08 * k, 0, 0.1 * k);
    p.hand('R', 0.03, (c.meetY || 1.05) + pump, mix(0.25, c.half(0.475), k), { at: 'real', f: [-0.2, 0, 1], n: [-1, 0, 0], g: u > c.h ? 0.5 : 0.1 }); p.feel({ smile: 0.6 }); } },
  smooch: { up: 1, f(p, u, c) { const k = K(u, [0, 0, 0.2, -0.2, c.h, 1, 'o', 0.6, 1, 1, 0]); p.lean(0.3 * k); p.head(-0.2 * k, 0, 0.25 * k); p.both(0.15, -0.05, 0.4, { ...O.in, g: 'cup', w: sat(k) }); p.feel({ pout: 1, blink: 1 }, sat(k)); } },

  // ------------------------------------------------------------ the Schwartz
  cast: { in: 0.05, f(p, u, c) { const k = blow(u, c.h, 0, -0.6, 1, 1);
    if (p.lower) { p.erect(0.7); p.hipAt(0.85, k * 0.08); p.foot('R', 0.13, 0, 0.2 + Math.max(0, k) * 0.1); p.foot('L', 0.18, 0, -0.22, { y: 0.6 }); }
    p.lean(0.15 * k, 0, 0.5 * k); p.head(0, -0.4 * k);
    p.hand('R', 0.15 - 0.08 * k, -0.1 + 0.08 * k, 0.35 + 0.3 * k, { at: 'body', f: [0, 0.7, 1], n: [0, -0.5, 1], g: k > 0.5 ? 'claw' : 'fist', e: [1, -1, -0.2] });
    p.hand('L', 0.3, -0.3, 0.1 - 0.2 * k, { g: 'claw' }); p.feel(ANGER, 0.8); p.set('glow', sat(k) * 0.3); } },
  slash: { in: 0.04, f(p, u, c) { if (unarmed(c)) return ACTS.punch.f(p, u, c); stroke(p, u, c, [0.4, 0.15, 0.05, 0.6, 0.6, -0.6], [0.0, -0.15, 0.5, -0.3, 0.1, 1], [-0.3, -0.35, 0.3, -1, -0.4, 0.2], 0.6); } },
  slash2: { in: 0.04, f(p, u, c) { if (unarmed(c)) return ACTS.punch.f(p, u, { ...c, n: c.n + 1 }); stroke(p, u, c, [-0.3, -0.1, 0.2, -0.8, 0.4, -0.5], [0.05, -0.15, 0.5, 0.3, 0.1, 1], [0.4, -0.05, 0.25, 1, 0.3, 0.1], -0.6); } },
  slash3: { in: 0.05, f(p, u, c) { if (unarmed(c)) return ACTS.kick.f(p, u, c); stroke(p, u, c, [0.05, 0.4, 0.0, 0, 0.5, -1], [0.02, -0.1, 0.5, 0, 0.2, 1], [0.02, -0.45, 0.4, 0, -0.6, 1], 0.1, 0.3);
    if (p.lower) p.move(0, 0.12 * bump(u, c.h * 0.5, c.h), 0); } },
  thrust: { in: 0.04, f(p, u, c) { if (unarmed(c)) return ACTS.punch.f(p, u, c); stroke(p, u, c, [0.25, -0.3, -0.05, -0.1, 0.1, 1], [0.05, -0.12, 0.65, 0, 0.05, 1], [0.05, -0.12, 0.66, 0, 0.05, 1], 0.5, 0.4); } },
  parry: { up: 1, in: 0.03, f(p, u, c) { const k = K(u, [0, 0.5, c.h, 1, 'o', 0.6, 1, 1, 0.3]), r = ring(c.s - c.hs, 30, 10) * 0.03; p.lean(-0.1 * k, 0, -0.2 * k);
    if (isBlade(c.held) || (c.held && !isGun(c.held))) twoHand(p, 'R', 0.12 + r, -0.12, 0.38, [-0.7, 1, 0.2], [0, 0, 1], { w: sat(k * 1.5) });
    else if (isGun(c.held)) aimGun(p, c, 1, k); else p.both(0.05, 0.05, 0.3, { f: [-0.5, 1, 0], n: [0, 0, 1], g: 'fist', w: k });
    p.feel({ frown: 0.8, grin: 0.4 }); } },
  shoot: { up: 1, in: 0.02, out: 0.15, f(p, u, c) { const k = K(u, [0, 0.3, 0.15, 1, 'o', 1, 0]); p.lean(-0.06 * k); aimGun(p, c, 1, k); p.set('fire', u < 0.3 ? 1 : 0); p.set('recoil', k); p.feel({ frown: 0.6, squint: 0.4 }); } },

  // ------------------------------------------------------------ business
  cheerOnce: { f(p, u, c) { const k = K(u, [0, 0, 0.12, -0.3, c.h, 1, 'B', 0.8, 1, 1, 0]), j = bump(u, 0.15, 0.5);
    if (p.lower) { p.move(0, (k < 0 ? k * 0.3 : 0) + j * 0.15, 0); if (j > 0.1) { p.free(); p.legs2(0.2 * j, 0.1, 0.7 * j, 0.5); } }
    p.lean(-0.12 * k); p.head(-0.2 * k); fistUp(p, 'L', 0.22, 0.45 + S(c.s * 14) * 0.04, 0.1, sat(k)); fistUp(p, 'R', 0.22, 0.45 - S(c.s * 14) * 0.04, 0.1, sat(k)); p.feel({ ...JOY, jaw: 0.5 }, sat(k)); p.set('wag', 1); } },
  flex: { up: 1, f(p, u, c) { const k = K(u, [0, 0, 0.2, 1, 'b', 0.85, 1, 1, 0]), tw = S(c.s * 4) * 0.35;
    if (c.style.roar) { // a beast rears up and roars
      p.lean(0.15 * k + S(c.s * 30) * 0.02 * k); p.head(-0.3 * k, S(c.s * 12) * 0.15 * k);
      p.both(0.35, 0.3, 0.25, { at: 'sh', f: [0, 1, 0.4], n: [-0.3, -0.2, 1], g: 'claw', e: [1, -0.5, 0], w: sat(k) }); p.feel({ jaw: 1, aa: 1, frown: 1, sneer: 1 }, sat(k)); return; } p.lean(-0.1 * k, 0, tw * k); p.head(0.05, -tw * 1.5 * k); if (p.lower) stance(p, 0.2, 0.04);
    p.both(0.3, 0.25 + S(c.s * 10) * 0.015, 0.05, { at: 'sh', f: [-0.4, 1, 0], n: [-1, -0.3, 0], g: 'fist', e: [1, -0.4, 0], w: sat(k) }); p.feel({ grin: 0.7, smile: 0.6, frown: 0.4 }); } },
  curtsy: { full: 1, f(p, u, c) { const k = K(u, [0, 0, c.h, 1, 0.65, 1, 1, 0]); p.erect(0.7); p.hipAt(0.9 - 0.2 * k, 0); p.foot('L', 0.08, 0, 0.08); p.foot('R', -0.05 * k + 0.08, 0.02 * k, -0.25 * k, { p: 0.5 * k });
    p.lean(0.2 * k); p.head(0.25 * k); p.both(0.4, -0.05, 0.1, { at: 'hips', f: [0.5, -1, 0], n: [0, 0, -1], g: 'pinch', w: k, e: [1, 0, -0.3] }); p.feel({ smile: 0.5 }); } },
  sniff: { up: 1, f(p, u, c) { const s = Math.max(0, S(c.s * 22)) * (S(c.s * 5) > -0.3 ? 1 : 0); p.lean(0.25); p.shrug(0.05 * s); p.head(-0.35 - s * 0.06, S(c.s * 3) * 0.35); p.feel({ sneer: 0.3 + 0.4 * s, squint: 0.5, brow: 0.3 }); p.set('ears', 1); p.set('wag', 0.6); p.nolook(); } },
  howl: { up: 1, in: 0.2, out: 0.35, f(p, u, c) { const k = K(u, [0, 0, 0.1, -0.3, c.h, 1, 'o', 0.85, 1, 1, 0]); p.lean(-0.25 * k); p.head(-0.75 * k, 0, S(c.s * 3) * 0.08); p.shrug(0.1 * k);
    p.both(0.12, -0.2, 0.25, { f: [0, -0.8, 1], n: [0, -1, -0.5], g: 'cup', w: sat(k) }); p.feel({ oo: 1, jaw: 0.5 + S(c.s * 8) * 0.08, blink: 0.7, sad: 0.5 }, sat(k)); p.set('ears', -0.6); p.nolook(); } },
  scratch: { up: 1, f(p, u, c) { const s = S(c.s * 30) * 0.015;
    if (c.style.dog && p.lower && !c.held) { // behind the ear, the way a dog would if it could
      p.lean(0.1, -0.2); p.head(0.1, 0, -0.4); p.hand('R', 0.1, 0.06 + s, -0.08, { at: 'head', f: [-0.5, 1, 0], n: [-1, 0, 0], g: 'claw', e: [1, 0, 0.3] });
      p.foot('R', 0.15, 0.05 + Math.abs(S(c.s * 25)) * 0.08, 0.05); p.feel({ smile: 0.7, blink: 0.6, aa: 0.3 }); p.set('tongue', 0.8); return; }
    p.head(0.1, 0, -0.15); p.hand('R', 0.08, 0.1 + s, -0.06, { at: 'head', f: [-0.7, 0.7, 0], n: [-0.7, -0.7, 0], g: 'claw', e: [1, 0, 0.4] }); p.feel({ frown: 0.3, smirk: 0.3 }); } },
  // The famous nerve pinch, on the shoulder of whoever stands in front.
  pinch: { f(p, u, c) { const k = K(u, [0, 0, c.h, 1, 0.8, 1, 1, 0]), sq = u > c.h ? 1 : 0, j = S(c.s * 30) * 0.006 * sq;
    if (p.lower && c.reach) p.move(0, 0, Math.max(0, Math.min(0.35, c.reach.d - 0.6)) * k); p.lean(0.2 * k, 0, 0.35 * k); p.head(0.05, -0.25 * k);
    const o = { f: [-0.2, -0.3, 1], n: [0, -1, -0.3], g: sq ? [0.75, 0.7] : [0.35, 0.35], e: [1, -0.5, 0] };
    if (c.reach) p.hand('R', 0.12, mix(1.1, c.reach.y, k) + j, mix(0.3, Math.min(c.reach.d - 0.05, 0.85), k), { at: 'real', ...o });
    else p.hand('R', 0.12, mix(-0.3, 0.02, k) + j, mix(0.3, 0.6, k), o);
    p.feel({ frown: 0.5, squint: 0.4, smirk: 0.3 }); } },
  holdNose: { up: 1, f(p, u, c) { p.head(-0.15, 0.3); p.lean(-0.1); p.hand('R', 0.02, -0.05, 0.09, { at: 'head', f: [-0.3, 1, -0.3], n: [-0.5, 0, -1], g: 'pinch', e: [0.6, -1, 0.4] });
    p.hand('L', 0.2 + S(c.s * 12) * 0.06, 0.0, 0.3, { ...O.fwd, g: 'open' }); p.feel({ sneer: 1, squint: 0.6 }); } },
  spray: { up: 1, f(p, u, c) { const on = win(u, c.h - 0.1, c.h, 0.8, 0.9), sw = S(c.s * 7) * 0.12 * on;
    if (holdOf(c.held)?.kind === 'pistol' || holdOf(c.held)?.kind === 'rifle') { aimGun(p, c, 1, 0.2 * on); p.lean(0, 0, sw); }
    else { p.hand('R', 0.15 + sw, -0.05, 0.45, { up: [0, 1, 0.1], fw: [-0.2, 0, 1], g: 'hold' }); p.set('propR', 'shaving'); p.lean(-0.08 * on); p.head(-0.05, 0.2 * on); }
    p.set('fire', on); p.feel({ squint: 0.5 }); } },
  wake: { in: 0.2, out: 0.3, f(p, u, c) {
    if (c.wasLow && p.lower) { const a = ramp(u, 0, 0.5); p.free(); p.erect(1, true); p.hipAt(mix(0.12, 0.9, ramp(u, 0.5, 1)), 0); p.lie(mix(-1.5, -0.1, a) * (1 - ramp(u, 0.5, 1))); p.legs2(mix(0, 1.4, a) * (1 - ramp(u, 0.5, 1)), 0.1, 0.3); }
    const k = win(u, 0.3, 0.55, 0.75, 1); p.lean(-0.12 * k); p.head(-0.2 * k, S(c.s * 5) * 0.2 * (1 - k)); p.both(0.25, 0.45, 0, { at: 'sh', f: [0.3, 1, 0], n: [0, 0, 1], g: 'open', w: k, e: [1, 0, 0] });
    p.feel({ blink: 1 - ramp(u, 0.1, 0.5), jaw: 0.6 * k, squint: 0.6 * k }); } },
  wipe: { up: 1, f(p, u, c) { const k = ramp(u, 0.2, 0.7); p.head(0.1 - 0.15 * k); p.hand('R', mix(-0.08, 0.14, k), 0.05, 0.08, { at: 'head', f: [-1, 0.2, 0], n: [0, 0, 1], g: 'relax', e: [1, -0.3, 0.4] }); p.feel({ blink: 0.5, sad: 0.3, oo: 0.3 * k }); } },
  taunt: { up: 1, f(p, u, c) { const v = c.n % 3;
    if (v === 0 || c.held) { // come and get it
      const b = Math.max(0, S(c.s * 12)); p.lean(-0.1); p.head(-0.12); onHips(p, 'R', c.held ? 0 : 1); p.hand('L', 0.15, -0.1, 0.5, { f: [0, 0.2 + b * 0.5, 1], n: [0, 1, 0], g: [0.2 + b * 0.8, 0.1 + b * 0.9] }); }
    else if (v === 1) { p.lean(0.15, S(c.s * 8) * 0.1); p.both(0.14, 0.03, -0.06, { at: 'head', f: [1, 0.3 + S(c.s * 16) * 0.3, 0], n: [0, 0, 1], g: 'open', e: [1, -0.5, 0.3] }); p.set('tongue', 1); p.feel({ aa: 0.4 }); }
    else { p.lean(0.2); p.both(0.1, -0.15, 0.2, { ...O.self, g: 'fist' }); p.hand('R', 0.1, -0.15, 0.2 + Math.abs(S(c.s * 10)) * 0.1, { ...O.self, g: 'fist' }); p.hand('L', 0.1, -0.15, 0.2 + Math.abs(C(c.s * 10)) * 0.1, { ...O.self, g: 'fist' }); }
    p.feel({ smirk: 1, grin: 0.4, brow: 0.5 }); } },

  // ------------------------------------------------------------ additions
  beckon: { up: 1, f(p, u, c) { const b = 0.5 + 0.5 * S(c.s * 10); p.hand('R', 0.2, -0.05, 0.45 - b * 0.12, { f: [0, 0.3 + b, 1 - b], n: [0, 1, -b], g: 'relax' }); p.head(-0.05, 0.2 * b); } },
  present: { up: 1, f(p, u, c) { p.lean(0.05, 0, -0.2); p.hand('R', 0.5, -0.1, 0.35, { f: [1, 0.1, 0.6], n: [0, 1, 0.3], g: 'open' }); p.head(0, -0.3); p.feel({ smile: 0.7, brow: 0.5 }); } },
  dismiss: { up: 1, f(p, u, c) { const k = ramp(u, 0.2, 0.5); p.head(-0.1, 0.4 * k); p.hand('R', 0.15 + 0.3 * k, -0.1, 0.35, { f: [k, 1 - k, 0.5], n: [k, 0, 1 - k], g: 'relax' }); p.feel({ blink: 0.4, smirk: 0.4 }); } },
  fistpump: { up: 1, f(p, u, c) { const k = K(u, [0, 0, 0.2, 1, 0.4, 0, 'i', 1, 0]); p.lean(0.15 * (1 - k)); p.hand('R', 0.2, -0.3 + 0.5 * k, 0.25, { f: [0, 1, 0.3], n: [-0.5, 0, -1], g: 'fist' }); p.feel({ grin: 0.8, smile: 0.6 }); } },
  shush: { up: 1, f(p, u, c) { p.lean(0.1); p.hand('R', 0.01, -0.06, 0.05, { at: 'mouth', f: [0, 1, 0], n: [-1, 0, 0], g: 'point' }); p.feel({ oo: 0.7, frown: 0.4 }); } },
  lick: { up: 1, f(p, u, c) { p.lean(0.3); p.head(-0.1 + S(c.s * 14) * 0.15); p.set('tongue', 1); p.set('wag', 1); p.feel({ aa: 0.5, blink: 0.5, smile: 0.6 }); } },
  dizzy: { f(p, u, c) { const a = c.s * 6; p.move(C(a) * 0.05, -0.03, S(a) * 0.05); p.lean(S(a) * 0.15, C(a) * 0.15); p.head(S(a + 1) * 0.2, 0, C(a + 1) * 0.3); p.arms2(0.5, 0.2, 0.3); p.feel({ blink: 0.5, oo: 0.4, sad: 0.4 }); p.nolook(); } },
};
