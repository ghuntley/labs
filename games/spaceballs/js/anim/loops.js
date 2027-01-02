// Every held pose and repeating motion.
//   clip: captured motion underneath.  up: only the upper body is posed, so the legs may walk.
//   seat: on a 0.45 m seat.  low: on the floor.  gait: captured walk to use instead.  talk: may gesture while speaking.
import { S, C, TAU, sm, mix, wob, sat, hash, K, ramp, win, bump } from './puppet.js';
import { O, o, onHips, hipsBoth, behind, pockets, clasp, crossed, onChest, onBelly, chin, toMouth, toBrow, cheeks, salute, pointAt, fistUp, openOut, hang, coverGroin, pray,
  march, stance, seated, lap, supine, prone, kneel1, kneel2, squat, fight, step } from './poses.js';
import { isGun, isBlade, holdOf } from './holds.js';
import { aimGun, guardBlade, twoHand, scope, carry } from './carry.js';

const br = (t, r = 1.6) => S(t * r);
const jit = (t, s = 0, f = 30) => S(t * f + s * 3) * 0.6 + S(t * f * 1.37 + s) * 0.4;
const PAIN = { frown: 0.8, sad: 0.6, squint: 0.7, grin: 0.6 }, FEAR = { wide: 1, sad: 0.7, jaw: 0.3 }, JOY = { smile: 1, grin: 0.6, brow: 0.4 }, ANGER = { frown: 1, sneer: 0.5, grin: 0.4 };

function faintPose(p, c) {
  supine(p); p.leg('L', 0.05, 0.18, 0.1, 0.5); p.leg('R', 0.5, 0.3, 1.0, 0.3);
  p.arm('L', 1.9, -0.1, 0.5, { side: 1, g: 'relax' }); p.arm('R', 0.7, -0.1, 0.3, { g: 'relax' });
  p.head(-0.1, 0.5, 0.1); p.lean(br(c.t, 1.2) * 0.01);
  p.feel({ blink: 1, aa: 0.4 }); p.nolook();
}
function liePose(p, c) {
  if (c.style?.supine) { // flat on the back, belly up
    supine(p); p.leg('L', 0.05, 0.12, 0.1, 0.5); p.leg('R', 0.1, 0.15, 0.2, 0.5);
    p.arm('L', 0.6, -0.1, 0.4, { g: 'relax' }); p.arm('R', 0.8, -0.1, 0.5, { g: 'relax' });
    p.head(-0.1, 0.3, 0); p.lean(br(c.t, 2) * 0.015); p.feel({ blink: 0.7, aa: 0.5, sad: 0.6 }); p.nolook(); return;
  }
  prone(p, 0.14); p.leg('L', 0, 0.15, 0.05, 0.8); p.leg('R', 0.1, 0.25, 0.5, 0.8);
  p.arm('L', 2.3, 0.1, 0.9, { side: 1, g: 'relax' }); p.arm('R', 1.6, 0.1, 1.2, { side: 1, g: 'relax' });
  p.head(-0.3, 1.1, 0); p.lean(-0.05 + br(c.t, 1.2) * 0.01);
  p.feel({ blink: 1, aa: 0.3 }); p.nolook();
}
export { faintPose, liePose };

// The alien's song and dance: high kicks, a twirling cane, a tipped hat.
function vaudeville(p, c) {
  const b = c.t * 2.2, ph = b % 1, n = Math.floor(b), side = n % 2 ? 'L' : 'R', kick = S(ph * Math.PI), bar = Math.floor(b / 4) % 4, face = c.cheat || 0;
  p.erect(1); p.free();
  if (bar === 3) { // ta-da
    const k = sm((b % 4) * 2);
    p.hipAt(0.86, 0); p.lie(0, face); p.lean(-0.2 * k, 0.1); p.head(-0.2);
    p.leg('L', 0.05, 0.1, 0.1); p.leg('R', 0.45, 0.3, 0.05, -0.3);
    p.hand('R', 0.4, 0.25, 0.15, { at: 'sh', up: [0, 0, 1], fw: [0.7, 0.7, 0], g: 'hold' });
    p.hand('L', 0.4, 0.3, 0.1, { at: 'sh', f: [0.6, 0.8, 0], n: [0, 0, 1], g: 'open', e: [1, -0.5, 0] });
  } else {
    p.hipAt(0.84 + kick * 0.06, 0, (side === 'L' ? -1 : 1) * 0.04);
    p.lie(-0.1 * kick, face, (side === 'L' ? -1 : 1) * 0.12 * kick);
    p.leg(side, 1.5 * kick, 0.25 * kick, 0.15 + (bar === 1 ? 1.2 * kick : 0), 0.3);
    p.leg(side === 'L' ? 'R' : 'L', 0.05, 0.08, 0.25 * (1 - kick), 0);
    const sw = S(b * Math.PI);
    if (bar === 2) { p.lean(0.1, sw * 0.2, sw * 0.4); p.hand('R', 0.3, -0.1 + sw * 0.1, 0.35, { up: [0, 0, 1], fw: [0.8, sw * 0.6, 0.2], g: 'hold' }); p.hand('L', 0.3, -0.1 - sw * 0.1, 0.35, { f: [0.3, 0.5, 1], n: [0, 0.5, 1], g: 'open' }); }
    else {
      p.lean(-0.1, -sw * 0.12, sw * 0.3);
      p.hand('R', 0.3, 0.0 + sw * 0.15, 0.3, { at: 'sh', up: [0, 0, 1], fw: [0.6 + 0.4 * C(b * 6), S(b * 6), 0.3], g: 'hold' });
      if (bar === 1) p.hand('L', 0.1, 0.12, 0.02, { at: 'head', f: [-0.5, 0.5, 0.5], n: [0, -1, 0], g: 'cup', e: [1, 0, 0] });
      else p.hand('L', 0.3, 0.25 - sw * 0.1, 0.2, { at: 'sh', f: [0.5, 1, 0], n: [0, 0, 1], g: 'open', e: [1, -0.5, 0] });
    }
    p.head(-0.1, 0, sw * 0.2);
  }
  p.feel({ smile: 1, grin: 0.6, wide: 0.4 }); p.set('propR', 'cane'); p.set('propL', 'hat'); p.set('wag', 1);
}

export const LOOPS = {
  idle: { talk: 1, up: 1, idle: 1 },
  sit: { seat: 1, drape: 0.5, talk: 1, clip: 'seated', f(p, c) { seated(p, c); p.lean(0.03 + br(c.t) * 0.01); lap(p, 0.85); c.style.sit?.(p, c); } },
  drive: { seat: 1, drape: 0.5, talk: 0.4, f(p, c) {
    seated(p, c, { fz: 0.12 }); const s = wob(c.t * 0.7, 3) * 0.5;
    p.lean(0.08, -s * 0.1, 0);
    for (const [sd, g] of [['L', 1], ['R', -1]]) p.hand(sd, 0.17 * C(s), -0.2 + g * 0.17 * S(s), 0.4, { up: [-0.3, 1, 0.3], fw: [0, 0, 1], g: 'hold', e: [0.8, -1, -0.2] });
  } },
  lie: { low: 1, drape: 0.7, f: liePose },
  faint: { low: 1, drape: 0.7, f: faintPose },
  sleep: { low: 1, drape: 0.7, f(p, c) {
    supine(p); const b = br(c.t, 1.3);
    p.lean(b * 0.025); p.leg('L', 0.05, 0.08, 0.1, 0.4); p.leg('R', 0.25, 0.15, 0.5, 0.4);
    p.hand('L', 0.05, -0.3 + b * 0.005, 0.17, { ...O.self, g: 'relax', e: [1, -0.3, -0.3] }); p.hand('R', 0.08, -0.25, 0.19, { ...O.self, g: 'relax', e: [1, -0.3, -0.3] });
    p.head(0.1, 0.25, 0.15); p.feel({ blink: 1, aa: 0.15 + 0.15 * b }); p.nolook();
  } },
  kneel: { f(p, c) { kneel1(p); p.lean(0.1 + br(c.t) * 0.01); p.hand('L', 0.14, 0.12, 0.36, { at: 'hips', ...O.down, g: 'relax' }); p.hand('R', 0.16, 0.02, 0.12, { at: 'hips', ...O.down, g: 'relax' }); }, talk: 0.6 },
  crouch: { gait: 'sneak', f(p, c) { if (c.mv > 0.5) return; squat(p, 0.52); p.lean(0.45 + br(c.t) * 0.01); p.head(-0.35); p.both(0.18, -0.42, 0.25, { ...O.down, g: 'relax' }); }, walk: 1 },
  cower: { f(p, c) {
    squat(p, 0.5, 0.16); const j = jit(c.t, 1) * 0.02;
    p.lean(0.55 + j, j, 0); p.shrug(0.25); p.head(0.2, 0.4, 0);
    p.hand('L', 0.06, 0.1, 0.1, { at: 'head', f: [-0.6, 0.6, -0.5], n: [0, -0.5, -1], g: 'open', e: [0.3, -0.5, 1] });
    p.hand('R', 0.08, 0.04, 0.14, { at: 'head', f: [-0.8, 0.5, 0], n: [0, 0, 1], g: 'open', e: [0.5, -0.8, 0.6] });
    p.feel(FEAR); p.set('ears', -1);
  } },
  guard: { up: 1, f(p, c) {
    if (c.mv < 0.5) fight(p, c.t); else { p.lean(0.1); }
    if (isBlade(c.held)) guardBlade(p, c);
    else if (isGun(c.held)) aimGun(p, c, 0.5);
    else {
      const b = S(c.t * 5) * 0.015;
      p.hand('L', 0.1, -0.02 + b, 0.36, { f: [-0.2, 0.8, 0.6], n: [-0.6, 0, -0.8], g: 'fist' });
      p.hand('R', 0.12, 0.04 - b, 0.22, { f: [-0.2, 1, 0.3], n: [-0.8, 0, -0.5], g: 'fist' });
    }
    p.feel({ frown: 0.6, squint: 0.2 });
  } },
  aim: { up: 1, f(p, c) {
    if (c.mv < 0.5) { p.erect(0.6); stance(p, 0.16, 0.04, 0.1); p.tilt(0, -0.25); p.lean(0.06, 0, 0.1); p.head(0.05, 0.15); }
    if (isBlade(c.held)) guardBlade(p, c, 1); else aimGun(p, c, 1);
    p.feel({ frown: 0.5, squint: 0.4 });
  } },
  cover: { up: 1, talk: 0.3, f(p, c) {
    if (c.mv < 0.5) { p.move(0, -0.05, -0.03); p.foot('L', 0.07, 0, 0, { k: [-0.5, 0, 1], y: -0.3 }); p.foot('R', 0.07, 0, 0.02, { k: [-0.5, 0, 1], y: -0.3 }); }
    p.lean(0.18); p.shrug(0.15); p.head(-0.1); coverGroin(p); p.feel({ wide: 0.6, sad: 0.5, grin: 0.3 });
  } },
  salute: { up: 1, f(p, c) { if (c.mv < 0.5) { p.erect(0.8); stance(p, 0.08, 0); } p.lean(-0.06); p.head(-0.05); salute(p); p.arm('L', 0.12, 0, 0.05, { g: 'flat' }); } },
  attention: { up: 1, talk: 0.3, f(p, c) { if (c.mv < 0.5) { p.erect(1); stance(p, 0.07, 0); } p.lean(-0.07 + br(c.t) * 0.005); p.head(-0.06); p.shrug(-0.02, -0.12); p.arms2(0.1, 0, 0.03, { g: 'fist' }); } },
  crossed: { up: 1, talk: 0.2, f(p, c) { p.lean(-0.06, 0.03); p.head(-0.04, 0, 0.05); crossed(p); } },
  hips: { up: 1, talk: 0.4, f(p, c) { if (c.mv < 0.5) stance(p, 0.17, 0.01); p.lean(-0.08); p.head(-0.06); hipsBoth(p); } },
  carry: { up: 1, f(p, c) { p.lean(-0.06);
    if (holdOf(c.held)?.kind === 'cup') { // a full cup, steadied with both hands
      const j = jit(c.t, 1, 18) * 0.006; p.head(0.25); p.hand('R', 0.06, -0.25 + j, 0.36, { ...O.hold }); p.hand('L', 0.04, -0.29 + j, 0.38, { f: [-0.6, 0, 1], n: [-0.4, 1, 0], g: 'cup' }); return; } p.both(0.2, -0.32, 0.36, { f: [0, 0, 1], n: [-1, 0.3, 0], g: 'cup', e: [0.6, -1, -0.3] }); } },
  carryHeavy: { up: 1, gait: 'haul', f(p, c) {
    const j = jit(c.t, 2, 20) * 0.01;
    if (holdOf(c.held)?.kind === 'hang') { // a heavy case in each hand
      p.lean(0.05 + j); p.shrug(-0.1); if (c.mv < 0.5) stance(p, 0.18, 0.06);
      for (const s of ['L', 'R']) p.hand(s, 0.36, -0.56 + j, 0.03, { up: [0, 0, 1], fw: [0, -1, 0], g: 'hold', e: [0.5, 0, -1] });
    } else if (c.load) { // a load shared at one side
      const s = c.load; p.lean(0.12, (s === 'L' ? -1 : 1) * 0.12);
      p.hand(s, 0.3, 0.02 + j, 0.05, { at: 'hips', f: [0.3, -1, 0.2], n: [0, -0.3, 1], g: 'hold', e: [0.5, 0, -1] });
      p.arm(s === 'L' ? 'R' : 'L', 0.7, 0.1, 0.4, { g: 'open' });
    } else {
      if (c.mv < 0.5) stance(p, 0.18, 0.1);
      p.lean(-0.2 + j); p.shrug(-0.05); p.both(0.24, -0.42 + j, 0.36, { f: [0, 0, 1], n: [-0.3, 1, 0], g: 'cup', e: [0.6, -1, -0.3] });
    }
    p.feel({ frown: 0.6, grin: 0.5, squint: 0.4 });
  } },
  // The one carried rides at (0, 0.9, 0.35), turned a quarter.
  carryPerson: { up: 1, f(p, c) {
    const y = c.rider ? c.rider.y : 0.9, z = c.rider ? c.rider.z : 0.35;
    if (z < 0) { // piggyback
      p.lean(0.3); p.head(-0.25); p.both(0.24, y - 0.1, z + 0.1, { at: 'real', f: [0, 0, -1], n: [0, 1, 0], g: 'cup', e: [1, 0, 0.5] });
    } else {
      p.lean(-0.12);
      p.hand('L', 0.22, y + 0.02, z + 0.07, { at: 'real', f: [0, 0.3, 1], n: [0, 1, 0], g: 'cup', e: [0.6, -1, -0.3] });
      p.hand('R', 0.22, y + 0.05, z + 0.07, { at: 'real', f: [0, 0.3, 1], n: [0, 1, 0], g: 'cup', e: [0.6, -1, -0.3] });
    }
    p.feel({ frown: 0.4, grin: 0.3 });
  } },
  carried: { low: 1, drape: 1, f(p, c) {
    p.free(); p.erect(1, true); p.hipAt(0.1, 0.05, 0, true); p.lie(-1.35);
    const b = S(c.t * 6) * 0.06;
    p.lean(0.35); p.head(0.1, -0.3, 0.2);
    p.leg('L', 0.75, 0.05, 1.5 + b, 0.5); p.leg('R', 0.7, 0.08, 1.6 - b, 0.5);
    p.arm('L', 0.5, -0.9 + b, 0.2, { g: 'relax' }); p.hand('R', 0.05, -0.3, 0.17, { ...O.self, g: 'relax' });
    p.feel({ blink: 1, aa: 0.2 }); p.nolook();
  } },
  push: { up: 1, f(p, c) {
    if (c.mv < 0.5) { p.erect(0.8); p.hipAt(0.78, -0.1); p.foot('L', 0.14, 0, 0.15); p.foot('R', 0.14, 0.03, -0.45, { p: 0.5, toe: 0.5 }); }
    p.lean(0.5 + S(c.t * 3) * 0.03); p.head(-0.4);
    p.both(0.2, -0.1, 0.48, { ...O.fwd, g: 'open', e: [0.6, -1, 0] }); p.feel({ frown: 0.6, grin: 0.4 });
  } },
  pull: { up: 1, f(p, c) {
    const h = S(c.t * 4) * 0.04;
    if (c.mv < 0.5) { p.erect(0.8); p.hipAt(0.76, -0.15 + h); p.foot('L', 0.13, 0, 0.3, { p: -0.2 }); p.foot('R', 0.15, 0, -0.2); }
    p.lean(-0.35 + h); p.head(0.25);
    p.hand('L', -0.02, -0.3, 0.5, { ...O.in, g: 'fist' }); p.hand('R', 0.02, -0.3, 0.36, { ...O.in, g: 'fist' });
    p.feel({ frown: 0.7, grin: 0.6, squint: 0.5 });
  } },
  dance: { clip: c => (c.style.vaude ? null : ['dance', 'dance2', 'dance3'][Math.floor(c.seed * 3) % 3]), f(p, c) {
    if (c.style.vaude) return vaudeville(p, c);
    const b = c.t * 2.2 * Math.PI; p.move(S(b) * 0.04, -Math.abs(C(b)) * 0.04, 0); p.lean(0, S(b) * 0.1, S(b) * 0.2); p.head(0.1 * Math.abs(S(b)), 0, S(b) * 0.12);
    p.feel(JOY); p.set('wag', 1);
  } },
  jig: { f(p, c) {
    if (c.style.vaude) return vaudeville(p, c);
    const b = c.t * 2.6, ph = b % 1, s = Math.floor(b) % 2 ? 'L' : 'R', k = S(ph * Math.PI), sw = S(b * Math.PI);
    p.erect(1); p.free(); p.hipAt(0.86 + k * 0.1, 0); p.tilt(0, sw * 0.4, sw * 0.1);
    p.leg(s, 0.9 * k, 0.2, 1.3 * (1 - k * 0.6), 0.4); p.leg(s === 'L' ? 'R' : 'L', 0, 0.05, 0.3 * (1 - k));
    hipsBoth(p); p.head(-0.1, -sw * 0.3, sw * 0.15); p.feel(JOY);
  } },
  cheer: { clip: c => (c.seed > 0.5 ? 'cheer' : 'cheer2'), f(p, c) {
    const b = c.t * 9; p.move(0, Math.abs(S(b * 0.5)) * 0.05 - 0.03, 0); p.lean(-0.08); p.head(-0.15);
    fistUp(p, 'L', 0.2, 0.42 + S(b) * 0.08, 0.1); fistUp(p, 'R', 0.2, 0.42 - S(b) * 0.08, 0.1); p.feel({ ...JOY, jaw: 0.4 }); p.set('wag', 1);
  } },
  clap: { up: 1, f(p, c) {
    const k = Math.abs(S(c.t * 9)) ** 0.7; p.lean(-0.03);
    p.both(0.025 + k * 0.13, -0.15, 0.34, { f: [-0.2, 0.6, 1], n: [-1, 0, 0], g: 'flat', e: [1, -1, 0] }); p.feel({ smile: 0.8 });
  } },
  panic: { up: 1, gait: 'scamper', f(p, c) {
    const t = c.t; if (c.mv < 0.5) { p.erect(0.8); p.hipAt(0.86 + Math.abs(S(t * 10)) * 0.04, 0); step(p, t * 2.5, 0.05, 0.18, 0.14); }
    p.lean(-0.05, S(t * 7) * 0.1, S(t * 5) * 0.3); p.head(-0.1, S(t * 6) * 0.6);
    p.hand('L', 0.25 + S(t * 13) * 0.12, 0.4 + S(t * 11) * 0.12, 0.1, { at: 'sh', ...O.fwd, g: 'open', e: [1, -0.5, 0] });
    p.hand('R', 0.25 + S(t * 12 + 1) * 0.12, 0.4 + S(t * 10 + 2) * 0.12, 0.1, { at: 'sh', ...O.fwd, g: 'open', e: [1, -0.5, 0] });
    p.feel({ wide: 1, sad: 0.6, jaw: 0.6 });
  } },
  strain: { up: 1, f(p, c) {
    const j = jit(c.t, 3, 35) * 0.012;
    if (c.mv < 0.5) { p.erect(0.8); p.hipAt(0.78, -0.05); p.foot('L', 0.14, 0, 0.28); p.foot('R', 0.16, 0, -0.35, { y: 0.5 }); }
    p.lean(0.3 + j * 2, j); p.shrug(0.12); p.head(-0.2);
    if (isBlade(c.held)) twoHand(p, 'R', -0.08, -0.12 + j, 0.42, [-0.6, 1, 0.5], [0, -0.3, 1]);
    else p.both(0.14, -0.08 + j, 0.5, { ...O.fwd, g: 'claw' });
    p.feel({ frown: 1, grin: 0.8, squint: 0.6 }); p.set('glow', 0.08);
  } },
  float: { air: 1, talk: 0.6, f(p, c) {
    const t = c.t; p.free(); p.erect(1, true); p.hipAt(1.15 + S(t * 1.5) * 0.06, 0); p.tilt(S(t) * 0.06, 0, S(t * 0.8) * 0.06);
    p.leg('L', 0.35 + S(t * 1.3) * 0.1, 0.1, 0.6, 0.6); p.leg('R', 0.1 + S(t * 1.1) * 0.1, 0.12, 0.3, 0.6);
    p.arms2(0.9 + S(t * 1.5) * 0.12, 0.3, 0.4, { g: 'relax' }); p.head(-0.08);
  } },
  dangle: { air: 1, f(p, c) {
    const t = c.t, k = S(t * 7); p.free(); p.erect(1, true); p.hipAt(1.0, 0); p.tilt(0.05, S(t * 1.3) * 0.3, S(t * 2) * 0.06);
    p.leg('L', 0.3 + k * 0.3, 0.05, 0.5 + k * 0.3, 0.6); p.leg('R', 0.3 - k * 0.3, 0.05, 0.5 - k * 0.3, 0.6);
    p.shrug(0.3); p.both(0.12, 0.6, 0.05, { f: [0, 1, 0], n: [0, 0, 1], g: 'fist', e: [1, 0, 0] }); p.head(-0.2); p.feel(FEAR);
  } },
  climb: { air: 1, f(p, c) {
    const ph = c.climb, k = S(ph * TAU); p.free(); p.erect(1, true); p.hipAt(0.85 + Math.abs(k) * 0.03, -0.1); p.lean(0.12, k * 0.05); p.head(-0.35);
    p.foot('L', 0.14, 0.15 + Math.max(0, -k) * 0.3, 0.2, { k: [0.3, 0.3, 1] }); p.foot('R', 0.14, 0.15 + Math.max(0, k) * 0.3, 0.2, { k: [0.3, 0.3, 1] });
    p.hand('L', 0.2, 0.25 + k * 0.18, 0.35, { f: [0, 1, 0.3], n: [0, 0, 1], g: 'hold', e: [1, -1, 0] });
    p.hand('R', 0.2, 0.25 - k * 0.18, 0.35, { f: [0, 1, 0.3], n: [0, 0, 1], g: 'hold', e: [1, -1, 0] });
  } },
  sneak: { gait: 'sneak', walk: 1, f(p, c) {
    if (c.mv < 0.5) { squat(p, 0.66, 0.16); p.lean(0.4); p.head(-0.3, S(c.t * 0.8) * 0.5); }
    p.both(0.16, -0.2, 0.32, { f: [0, -0.6, 1], n: [0, -1, -0.4], g: 'claw', w: 0.85 }); p.feel({ squint: 0.4, smirk: 0.4 });
  } },
  work: { up: 1, f(p, c) {
    if (c.held === 'cane') { // putting practice
      const sw = S(c.t * 2.5) * 0.12; p.erect(0.7); stance(p, 0.18, 0.05); p.lean(0.55); p.head(0.2);
      twoHand(p, 'R', 0.02 - sw, -0.45, 0.3, [0, 0, 1], [-sw * 2, -1, 0.6], { g2: [0, 0, 0.08], e: [0.5, -1, -0.3] }); p.nolook(0.2); return;
    }
    const t = c.t * 5; p.lean(0.25); p.head(0.3);
    p.hand('L', 0.12, -0.42, 0.4, { ...O.down, g: 'cup' });
    p.hand('R', 0.08 + C(t) * 0.06, -0.38 + Math.abs(S(t)) * 0.06, 0.42 + S(t) * 0.04, { up: [-0.3, 0.3, 1], fw: [-0.5, -1, 0], g: 'hold' });
  } },
  type: { seat: 1, talk: 0.3, f(p, c) {
    if (c.stand) { p.lean(0.2); } else { seated(p, c); p.lean(0.15); }
    p.head(0.15);
    const y = c.stand ? -0.4 : -0.22;
    for (const [s, i] of [['L', 0], ['R', 5]]) p.hand(s, 0.12 + wob(c.t * 2, i) * 0.04, y + Math.abs(S(c.t * 17 + i)) * 0.02, 0.4, { f: [-0.2, -0.2, 1], n: [0, -1, 0], g: [0.3 + 0.2 * S(c.t * 20 + i), 0.3 + 0.2 * C(c.t * 23 + i)] });
  } },
  think: { up: 1, f(p, c) { p.head(0.08 + S(c.t) * 0.03, 0.1, 0.1); chin(p, 'R'); p.hand('L', -0.08, -0.3, 0.22, { f: [-1, 0, 0.2], n: [0, 1, 0], g: 'cup' }); p.feel({ frown: 0.3, squint: 0.3, pout: 0.2 }); p.set('lookUp', 0.6); } },
  fret: { clip: 'nervy', up: 1, f(p, c) { const s = S(c.t * 8) * 0.025; p.shrug(0.12); p.lean(0.06, S(c.t * 2) * 0.05); p.head(0.05, wob(c.t * 1.5) * 0.4);
    p.hand('L', 0.04, -0.25 + s, 0.26, { ...O.in, g: 'cup' }); p.hand('R', 0.04, -0.24 - s, 0.27, { ...O.in, g: 'cup' }); p.feel({ sad: 0.7, wide: 0.4, grin: 0.3 }); } },
  mourn: { up: 1, f(p, c) { p.lean(0.15 + br(c.t, 1) * 0.02); p.shrug(-0.06, 0.15); p.head(0.45); clasp(p, -0.48, 0.18); p.feel({ sad: 1, blink: 0.4 }); p.nolook(0.3); } },
  seethe: { clip: 'angry', up: 1, f(p, c) { const j = jit(c.t, 1, 25) * 0.01, b = S(c.t * 4); p.lean(0.15 + b * 0.03); p.shrug(0.12 + b * 0.05); p.head(-0.05);
    p.both(0.3 + j, -0.42, 0.12, { f: [0, -1, 0.3], n: [-1, 0, 0], g: 'fist', e: [1, 0, -0.5] }); p.feel(ANGER); } },
  look: { clip: 'look', up: 1, f(p, c) { const y = S(c.t * 0.9) * 0.8; p.lean(0.08, 0, y * 0.4); p.head(-0.05, y * 0.6); p.hand(c.held ? 'L' : 'R', 0.03, 0.06, 0.1, { at: 'head', f: [-1, 0, 0.2], n: [0, -1, 0], g: 'flat', e: [1, -0.2, 0.3] }); p.nolook(0.2); } },
  shiver: { up: 1, f(p, c) { const j = jit(c.t, 4, 40); if (c.mv < 0.5) stance(p, 0.08, 0.06); p.lean(0.2, j * 0.02); p.shrug(0.25 + j * 0.03); p.head(0.1, j * 0.03);
    const r = S(c.t * 10) * 0.05;
    p.hand('L', -0.2, -0.15 + r, 0.12, { f: [-0.5, 0.3, -1], n: [0, 0, -1], g: 'cup', e: [0.3, -1, 1] }); p.hand('R', -0.2, -0.2 - r, 0.14, { f: [-0.5, 0.3, -1], n: [0, 0, -1], g: 'cup', e: [0.3, -1, 1] });
    p.feel({ sad: 0.6, grin: 0.6 + j * 0.2, squint: 0.4 }); } },
  exhausted: { up: 1, gait: 'trudge', f(p, c) { const b = S(c.t * 5);
    if (c.mv < 0.5) { p.erect(0.7); p.hipAt(0.8, -0.12); p.feet(0.18, 0, 0.05); p.lean(0.95 + b * 0.04); p.head(-0.5); p.both(0.16, -0.36, 0.2, { at: 'hips', ...O.down, g: 'cup', e: [1, 0, -0.5] }); }
    else { p.lean(0.35 + b * 0.03); p.head(0.2); p.shrug(-0.08); p.arms2(0.1, 0.3, 0.1, { g: 'relax' }); }
    p.feel({ sad: 0.6, blink: 0.4, aa: 0.4 + b * 0.2 }); p.set('tongue', 0.8); p.set('ears', -1); } },
  tied: { seat: 1, talk: 0.1, f(p, c) { seated(p, c, { wide: -0.03 }); const s = S(c.t * 5) * sat(S(c.t * 0.9) * 2); p.lean(0, s * 0.08, s * 0.2); p.shrug(0.1 + Math.abs(s) * 0.08); behind(p); p.feel({ frown: 0.5, sad: 0.4 }); } },
  handsUp: { up: 1, f(p, c) { p.lean(-0.06); p.shrug(0.1); p.both(0.22, 0.3 + jit(c.t, 1) * 0.005, 0.05, { at: 'sh', ...O.fwd, g: 'open', e: [1, -1, 0] }); p.feel({ wide: 0.7, sad: 0.5 }); } },
  beg: { f(p, c) { kneel2(p, 0.5); const b = S(c.t * 8) * 0.03; p.lean(0.05 + b); p.head(-0.3); pray(p, -0.02 + b, 0.32); p.feel({ sad: 1, wide: 0.5 }); } },
  laughLoop: { clip: 'guffaw', up: 1, f(p, c) { const b = S(c.t * 16), sw = S(c.t * 1.5); p.lean(sw * 0.2 + b * 0.03); p.shrug(b * 0.06); p.head(-0.25 + sw * 0.2 + b * 0.04);
    onBelly(p, 'L'); p.hand('R', 0.2, -0.35 + Math.abs(S(c.t * 6)) * 0.12, 0.25, { ...O.down, g: 'open' }); p.feel({ smile: 1, grin: 0.6, jaw: 0.35 + b * 0.2, squint: 0.8 }); } },
  cry: { up: 1, f(p, c) { const b = Math.max(0, S(c.t * 9)) * sat(S(c.t * 2) + 0.5); p.lean(0.25); p.shrug(0.1 + b * 0.1); p.head(0.3);
    p.both(0.04, -0.02, 0.08, { at: 'head', f: [-0.2, 1, 0], n: [0, 0, -1], g: 'relax', e: [0.3, -1, 0.4] }); p.feel({ sad: 1, blink: 0.8, grin: 0.4 }); p.nolook(); } },
  // Astride a mount: the saddle is at the mark's own height plus 0.45 m, like any seat; use o.seat or place the mark 0.45 m below the saddle.
  ride: { seat: 1, talk: 0.4, f(p, c) {
    const b = Math.abs(S(c.t * 7)) * (0.1 + Math.min(1, c.gallop ?? c.mv)); p.erect(0.8); p.hipAt(0.56 + b * 0.04, 0, 0, true); p.lean(0.12 + b * 0.05);
    p.feet(0.36, -0.62, 0.12, { rel: 1, k: [1, 0.3, 1], y: 0.3 });
    p.both(0.1, -0.32 + b * 0.03, 0.38, { ...O.hold });
  } },
  binoculars: { up: 1, f(p, c) { p.lean(0.05, 0, S(c.t * 0.5) * 0.3); p.held = 'binoculars'; scope(p); p.set('propR', 'binoculars'); } },
  phone: { up: 1, talk: 0.5, f(p, c) { p.head(0.03, 0, -0.1); p.hand('R', 0.11, -0.05, -0.04, { at: 'head', up: [0, 1, -0.6], fw: [0, 0.6, 1], g: 'hold', e: [0.6, -1, 0.3] }); p.set('propR', 'phone'); } },
  comb: { f(p, c) { const s = S(c.t * 4); kneel2(p, 0.42); p.tilt(0.5); p.lean(0.75); p.head(-0.5);
    p.hand('L', 0.2, 0.08, 0.5, { at: 'ground', ...O.down, g: 'open' });
    p.hand('R', 0.1, 0.08, 0.55 + s * 0.12, { at: 'ground', up: [0, 0, 1], fw: [0, -1, 0], g: 'hold' }); p.set('propR', 'minicomb'); } },
  hold: { up: 1, talk: 0.3, f(p, c) { p.both(0.1, -0.22, 0.36, { f: [-0.3, 0.2, 1], n: [-0.6, 1, 0], g: 'cup' }); } },
  castHold: { up: 1, f(p, c) { const j = jit(c.t, 5, 30) * 0.008;
    if (c.mv < 0.5) { p.erect(0.8); p.hipAt(0.84, 0); p.tilt(0, 0.35); p.foot('R', 0.12, 0, 0.22); p.foot('L', 0.18, 0, -0.2, { y: 0.6 }); p.head(0, -0.35); }
    p.hand('R', 0.12 + j, -0.02, 0.62, { at: 'body', f: [0, 0.6, 1], n: [0, -0.6, 1], g: 'claw', e: [1, -1, 0] });
    p.hand('L', 0.3, -0.3, -0.05, { f: [0.5, -0.5, 0.5], n: [0, -1, 0], g: 'claw' }); p.feel({ frown: 0.8, squint: 0.3 }); p.set('glow', 0.15); } },
  shield: { up: 1, f(p, c) { if (c.mv < 0.5) fight(p, c.t, 0.5);
    if (isBlade(c.held)) twoHand(p, 'R', 0.15, -0.05, 0.35, [-1, 0.35, 0.1], [0, 0.3, 1]);
    else { p.hand('L', -0.05, 0.08, 0.28, { f: [-0.7, 0.7, 0], n: [0, 0, -1], g: 'fist', e: [0.3, -1, 0.6] }); p.hand('R', -0.05, 0.05, 0.32, { f: [-0.7, 0.7, 0], n: [0, 0, -1], g: 'fist', e: [0.3, -1, 0.6] }); }
    p.head(0.15); p.feel({ frown: 0.7, squint: 0.5 }); } },
  wounded: { up: 1, gait: 'limp', f(p, c) { p.lean(0.3, 0.08); p.head(0.1); p.shrug(0.1); onBelly(p, 'R'); p.hand('L', 0.02, -0.3, 0.22, { ...O.self, g: 'claw' }); p.feel(PAIN); } },
  limp: { up: 1, gait: 'limp', f(p, c) { const k = S(c.ph * TAU) * c.mv; p.lean(0.12, 0.12 + k * 0.1); onHips(p, 'R', 0.8); p.feel({ frown: 0.4, sad: 0.4, grin: 0.3 }); } },
  stagger: { up: 1, gait: 'drunk', f(p, c) { const a = S(c.t * 2.3), b = C(c.t * 1.7);
    if (c.mv < 0.5) { p.move(a * 0.08, -0.05, b * 0.05); p.feet(0.18, 0, 0); }
    p.lean(0.1 + b * 0.15, a * 0.22, a * 0.2); p.head(b * 0.2, a * 0.3, -a * 0.3);
    p.arm('L', 0.7 + a * 0.3, 0.3, 0.4, { g: 'relax' }); p.arm('R', 0.7 - a * 0.3, 0.3, 0.4, { g: 'relax' }); p.feel({ blink: 0.45, sad: 0.4, aa: 0.3 }); p.nolook(0.3); } },
  crawl: { low: 1, f(p, c) { const ph = c.mv > 0.1 ? c.ph * TAU : c.t * 2, k = S(ph) * (0.3 + 0.7 * c.mv);
    p.free(); p.erect(1, true); p.hipAt(0.5, -0.2); p.lie(1.45, 0, k * 0.05); p.head(-0.9);
    p.foot('L', 0.14, 0, -0.62 + k * 0.12, { k: [0, -1, 0.4], p: 1.6 }); p.foot('R', 0.14, 0, -0.62 - k * 0.12, { k: [0, -1, 0.4], p: 1.6 });
    p.hand('L', 0.2, 0.03 + Math.max(0, C(ph)) * 0.06, 0.38 - k * 0.14, { at: 'ground', f: [0, 0, 1], n: [0, -1, 0], g: 'flat', e: [0.5, 0, -1] });
    p.hand('R', 0.2, 0.03 + Math.max(0, -C(ph)) * 0.06, 0.38 + k * 0.14, { at: 'ground', f: [0, 0, 1], n: [0, -1, 0], g: 'flat', e: [0.5, 0, -1] }); } },
  // Partners stand 0.4 m apart, face to face.
  hug: { f(p, c) { const s = S(c.t * 1.5) * 0.04; p.erect(0.8); p.move(0, 0, c.gap(0.4)); p.lean(0.08, s); p.head(0.1, 0.6, 0.1);
    p.hand('L', -0.08, -0.02, 0.52, { f: [-1, 0, -0.3], n: [0, 0, -1], g: 'relax', e: [1, 0, 0.3] }); p.hand('R', -0.1, -0.22, 0.52, { f: [-1, 0, -0.3], n: [0, 0, -1], g: 'relax', e: [1, -0.5, 0.3] });
    p.feel({ smile: 0.7, blink: 0.8 }); p.nolook(); } },
  // Partners stand 0.42 m apart.
  kiss: { f(p, c) { const up = Math.max(0, -(c.tall || 0)), dn = Math.max(0, c.tall || 0), rise = Math.min(0.08, up * 0.4);
    p.erect(0.8); p.move(0, 0, c.gap(0.42)); p.lean(0.14 + up * 0.9 + dn * 0.3); p.head(-0.05 + dn * 1.2 - up * 2.2, 0, -0.3);
    if (rise) { p.move(0, rise, 0); p.feet(0.08, rise, 0, { p: 0.6, toe: 0.6 }); }
    if (c.mateD && p.lower) { // lips meet halfway
      const m = p.k.point(5, p.mouth), fix = Math.max(-0.15, Math.min(0.15, c.mateD / 2 - 0.005 - m[2] * p.scale)) / (p.u * p.scale);
      p.move(0, 0, fix); if (rise) p.feet(0.08, rise, fix, { p: 0.6, toe: 0.6 });
    }
    if (c.female) { p.both(0.12, 0.08, 0.36, { f: [-0.5, 0.3, 1], n: [0, -1, 0], g: 'relax', e: [1, -1, 0] }); }
    else p.both(0.17, -0.3, 0.4, { f: [0, 0, 1], n: [-1, 0, 0], g: 'relax', e: [1, -1, 0] });
    p.feel({ blink: 1, pout: 1 }); p.nolook(); } },
  play: { f(p, c) { kneel2(p, 0.36); const t = c.t * 3; p.lean(0.2); p.head(0.25, S(t) * 0.3);
    p.hand('L', 0.14 + S(t) * 0.06, -0.25 + Math.abs(S(t * 1.3)) * 0.12, 0.38, { up: [0, 1, 0], fw: [-1, 0, 0.6], g: 'hold' }); p.hand('R', 0.14 + C(t) * 0.06, -0.25 + Math.abs(C(t * 1.1)) * 0.12, 0.38, { up: [0, 1, 0], fw: [-1, 0, 0.6], g: 'hold' });
    p.set('propR', 'doll'); p.set('propL', 'doll2'); p.feel({ smile: 0.7, grin: 0.3 }); } },
  // Timpani are played standing, mallets about 0.9 m up and 0.6 m ahead.
  drums: { f(p, c) { p.erect(0.7); stance(p, 0.18, 0.03); p.lean(0.2, S(c.t * 3) * 0.05); p.head(0.2);
    for (const [s, i] of [['L', 0], ['R', Math.PI]]) { const k = Math.max(0, S(c.t * 12 + i)); p.hand(s, 0.25, -0.42 + k * 0.18, 0.4, { up: [-0.3, 0.2 + k * 0.6, 1], fw: [-0.5, -1, 0.3], g: 'hold', e: [1, -0.5, -0.3] }); }
    p.set('propR', 'mallet'); p.set('propL', 'mallet'); } },
  organ: { seat: 1, f(p, c) { seated(p, c); const s = S(c.t * 1.2); p.lean(0.08, s * 0.08); p.head(-0.1 + s * 0.05, 0, s * 0.1);
    for (const [sd, i] of [['L', 0], ['R', 3]]) p.hand(sd, 0.2 + wob(c.t, i) * 0.1, -0.25 + Math.abs(S(c.t * 6 + i)) * 0.03, 0.42, { f: [0, -0.3, 1], n: [0, -1, 0], g: [0.4 + 0.2 * S(c.t * 9 + i), 0.4 + 0.2 * C(c.t * 11)] }); } },
  read: { up: 1, f(p, c) { p.head(0.35, S(c.t * 2) * 0.06); const id = c.held || 'book', k = holdOf(id).kind;
    if (k === 'read2') carry(p, c, 'R', id);
    else if (k === 'read') twoHand(p, 'R', 0.1, -0.24, 0.34, [0, 0.7, 0.7], [-1, 0, 0], { g2: [0, 0, id === 'book' ? 0.2 : id === 'notepad' ? 0.06 : 0.15], fw2: [-1, 0, 0] });
    else { carry(p, c, 'R', id); p.hand('L', 0.05, -0.25, 0.34, { f: [-0.5, 0.3, 1], n: [-0.5, 1, 0], g: 'cup' }); }
    p.set('propR', 'book'); p.nolook(0.3); } },
  eat: { seat: 1, talk: 0.3, f(p, c) { seated(p, c); const u = (c.t * 0.45) % 1, k = win(u, 0.1, 0.35, 0.45, 0.7); p.lean(0.15); p.head(0.15 * (1 - k));
    p.hand('L', 0.18, -0.25, 0.4, { ...O.down, g: 'cup' });
    p.hand('R', 0.1, -0.25, 0.42, { ...O.hold }); p.hand('R', 0.08, -0.05, 0.1, { at: 'mouth', up: [-0.6, 0.4, -0.7], fw: [0, 1, 0], g: 'hold', w: k }); p.set('propR', 'spoon');
    p.feel({ aa: u > 0.5 ? 0.25 * Math.abs(S(c.t * 12)) : k * 0.5 }); } },
  choke: { up: 1, f(p, c) { const j = S(c.t * 12); if (c.mv < 0.5) { stance(p, 0.14, 0.06 + j * 0.01); } p.lean(0.15 + j * 0.06, S(c.t * 3) * 0.1); p.shrug(0.2); p.head(-0.25 + j * 0.08);
    p.both(0.07, -0.17, 0.06, { at: 'head', f: [-1, 0.2, 0.3], n: [0, 0, -1], g: 'claw', e: [1, -0.6, 0.5] }); p.feel({ wide: 1, frown: 0.4, jaw: 0.5 + j * 0.2 }); p.set('tongue', 0.6); } },
  hop: { f(p, c) { const u = (c.t * 2.4) % 1, h = S(u * Math.PI); p.erect(0.8); p.hipAt(0.82 + h * 0.14, 0);
    p.foot('R', 0.06, Math.max(0, h - 0.3) * 0.15, 0, { p: h * 0.4 }); p.leg('L', 1.25, 0.15, 0.9, -0.5 + h * 0.2); p.lean(0.3);
    p.hand('L', 0.16, -0.12, 0.36, { at: 'hips', ...O.down, g: 'cup' }); p.hand('R', -0.08, -0.14, 0.38, { at: 'hips', ...O.down, g: 'cup' });
    p.head(-0.4); p.feel({ ...PAIN, jaw: 0.4 }); } },
  flail: { up: 1, f(p, c) { const t = c.t * 11; if (c.mv < 0.5) { p.erect(0.8); p.hipAt(0.86, 0); p.tilt(-0.1, S(t * 0.3) * 0.3, S(t * 0.4) * 0.1); step(p, c.t * 2, 0.3, 0.15, 0.15); }
    p.lean(-0.1, S(t * 0.5) * 0.15);
    p.arm('L', 1.6 + S(t) * 1.1, 0.6 + C(t) * 0.9, 0.4, { g: 'open' }); p.arm('R', 1.6 + S(t + 2.5) * 1.1, 0.6 + C(t + 2.5) * 0.9, 0.4, { g: 'open' });
    p.head(-0.15, S(t * 0.6) * 0.4); p.feel({ wide: 1, jaw: 0.6, frown: 0.3 }); } },
  brace: { up: 1, f(p, c) { const j = jit(c.t, 2, 25) * 0.008; if (c.mv < 0.5) { p.erect(0.8); p.hipAt(0.72, -0.05); p.tilt(0, 0.5); p.foot('R', 0.15, 0, 0.25); p.foot('L', 0.2, 0, -0.35, { y: 0.6 }); }
    p.lean(0.4 + j); p.head(-0.3, -0.4); p.hand('R', 0.0, -0.15, 0.25, { f: [-1, 0.5, 0], n: [0, 0, -1], g: 'fist', e: [1, 0, 0.5] }); p.hand('L', 0.25, -0.35, -0.1, { g: 'fist' }); p.feel(ANGER); } },
  tumble: { air: 1, f(p, c) { const t = c.t; p.free(); p.erect(1, true); p.hipAt(0.9, 0); p.lie(-t * 7, 0, S(t * 2) * 0.5);
    p.leg('L', 0.6 + S(t * 9) * 0.5, 0.3, 0.8); p.leg('R', 0.6 - S(t * 9) * 0.5, 0.3, 0.8); p.arm('L', 1.8 + S(t * 8), 0.3, 0.5, { g: 'open' }); p.arm('R', 1.8 - S(t * 8), 0.3, 0.5, { g: 'open' });
    p.feel({ wide: 1, jaw: 0.7 }); p.nolook(); } },
  swagger: { up: 1, gait: 'cool', talk: 0.6, f(p, c) { const k = S(c.ph * TAU) * c.mv;
    if (c.mv < 0.5) { p.move(0.04, -0.02, 0); p.foot('L', 0.2, 0, 0.08, { y: 0.4 }); p.foot('R', 0.12, 0, -0.05); hipsBoth(p); }
    else { p.arm('L', 0.4, -k * 0.6, 0.4, { g: 'fist', w: 0.8 }); p.arm('R', 0.4, k * 0.6, 0.4, { g: 'fist', w: 0.8 }); }
    p.lean(-0.12, k * 0.08, k * 0.3); p.head(-0.1, -k * 0.2, 0.06); p.feel({ smirk: 0.8 }); } },
};

// Additions beyond the shared vocabulary.
Object.assign(LOOPS, {
  behind: { up: 1, talk: 0.2, f(p, c) { p.lean(-0.06); p.head(-0.05); behind(p); } },
  pockets: { up: 1, talk: 0.3, f(p, c) { p.lean(-0.04, 0.04); pockets(p); } },
  clasp: { up: 1, talk: 0.3, f(p) { clasp(p, -0.4, 0.2); } },
  lounge: { seat: 1, talk: 0.6, clip: 'lounge', f(p, c) { seated(p, c, { fz: 0.15, wide: 0.06, z: 0.05 }); p.tilt(-0.2); p.head(0.15); p.both(0.25, 0.12, 0.1, { at: 'hips', ...O.down, g: 'relax', e: [1, 0, -0.5] }); } },
  march: { f: (p, c) => march(p, c) },
  sulk: { up: 1, f(p, c) { p.lean(0.1, 0, 0.4); p.shrug(0.12); p.head(0.25, 0.5); crossed(p); p.feel({ frown: 0.8, pout: 0.7, sad: 0.3 }); p.nolook(); } },
  // Pressed flat by impossible acceleration.
  ludicrous: { f(p, c) { const j = jit(c.t, 1, 45) * 0.015; p.erect(0.8); p.hipAt(0.85, -0.1); p.tilt(-0.25, 0, j); p.foot('L', 0.2, 0, 0.25); p.foot('R', 0.2, 0, 0.1);
    p.lean(-0.2 + j); p.head(-0.15 + j, j * 2); p.both(0.4 + j, -0.1 + j, 0.1, { f: [1, 0.3, 0.3], n: [0, 0, -1], g: 'claw', e: [0.5, -1, -0.5] }); p.feel({ wide: 1, grin: 1, jaw: 0.5, sad: 0.5 }); p.nolook(); } },
  sitGround: { talk: 0.7, f(p, c) { p.erect(0.8); p.hipAt(0.13, 0); p.lean(0.2); p.feet(0.2, 0, 0.45, { k: [0.4, 1, 0.3] }); p.both(0.2, 0.32, 0.38, { at: 'hips', ...O.down, g: 'relax', e: [1, 0, 0] }); } },
  dogBeg: { f(p, c) { kneel2(p, 0.5); const b = S(c.t * 6) * 0.02; p.lean(-0.05); p.head(-0.25, 0, S(c.t * 2) * 0.15); p.both(0.1, -0.12 + b, 0.25, { f: [0, -1, 0.6], n: [0, -0.5, -1], g: 'cup' }); p.feel({ wide: 0.6, sad: 0.6, smile: 0.4 }); p.set('tongue', 1); p.set('wag', 1); } },
});
