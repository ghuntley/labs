// The ways a body goes down when struck in a fight. Keyed by hand with the pose solver in
// tests/the-matrix/anim and baked onto this game's 26-bone rig as assets/falls.bin.
//   node tests/electric-sheep-fps/art/falls.mjs [--json out.json]
// Angles are degrees [pitch forward, turn left, lean left]; positions are metres, +X left, +Z forward.
import { readFileSync, writeFileSync } from 'node:fs';
import { inflateSync, deflateSync } from 'node:zlib';
import { anim, P, STAND, W, H, Air, UP, DN, xf, rest, add, mul, Q, lq, B, CH, sk, wp, DEG, despike, clearFeet } from '../../the-matrix/anim/clips/common.mjs';
import { weight } from '../../the-matrix/anim/lib/weight.mjs';

const root = new URL('../../../games/electric-sheep-fps/assets/', import.meta.url);
const raw = inflateSync(readFileSync(new URL('anim.bin', root)));
const BONES = JSON.parse(raw.subarray(8, 8 + raw.readUInt32LE(4)).toString()).bones;

// ------------------------------------------------------------ vocabulary
const JOLT = { all: 'jolt', arm: 'out' };
const LAG = { lag: { hip: 0, spine: 0.02, head: 0.05, arm: 0.04, R: 0.02 } };
const sg = s => (s === 'L' ? 1 : -1);
const body = (o, base = STAND) => P(base, { look: null, lookW: 0, ch: { look: 0 } }, o);
const loose = (o, base) => body({ fit: false, ...o }, base);
// A limp hand carried in chest space. x is outward for either side.
const arm = (s, [x, y, z], o = {}) => H([x * sg(s), y, z], { f: 'relaxed', pole: [0.5 * sg(s), -0.4, -1], wr: [15, 0, 0], ...o });
const arms = (l, r, o) => ({ L: arm('L', l, o), R: arm('R', r, o) });
// A hand lying on the floor.
const flat = (s, at, dir, o = {}) => W(at, { f: 'relaxed', pole: [sg(s), 0.25, 0], dir, palm: UP, ...o });
// A foot off the ground, posed from the shin.
const foot = (at, pole, point = 35, o = {}) => Air(at, { pole, ank: [point, o.turn || 0, o.tilt || 0], ...o });
const stand = (at, yaw = 0, o = {}) => ({ at: [at[0], 0, at[1]], yaw, ...o });
// Lay a pose authored about the origin down at (x, z), turned by `yaw`.
const lay = (s, x, z, yaw = 0) => xf(s, [x, 0, z], yaw);

// ------------------------------------------------------------ where bodies come to rest
// On the back, head toward -Z.
const BACK = loose({ hip: [0, 0.13, 0], rot: [-88, 0, 0], spine: [3, 4, 0], head: [-4, 38, 0],
  L: flat('L', [0.5, 0.05, -0.5], [0.5, 0, -0.85], { pole: [1, 0.2, 0.6] }),
  R: flat('R', [-0.4, 0.05, -0.06], [-0.25, 0, 1], { pole: [-1, 0.2, -0.2] }),
  fL: foot([0.22, 0.09, 0.83], [0.6, 1, 0], 30, { turn: 15 }),
  fR: foot([-0.26, 0.09, 0.76], [-1, 0.7, 0], 25, { turn: 15 }) });
const BACK2 = loose({ hip: [0, 0.13, 0], rot: [-87, 0, -6], spine: [4, -8, -4], head: [-2, -45, 0],
  L: flat('L', [0.42, 0.05, -0.12], [0.35, 0, 1], { pole: [1, 0.2, -0.3] }),
  R: flat('R', [-0.52, 0.05, -0.62], [-0.3, 0, -1], { pole: [-1, 0.2, 0.5] }),
  fL: foot([0.28, 0.09, 0.74], [1, 0.6, 0], 25, { turn: 15 }),
  fR: foot([-0.18, 0.09, 0.84], [-0.5, 1, 0], 30, { turn: 10 }) });
// Face down, head toward +Z.
const FRONT = loose({ hip: [0, 0.13, 0], rot: [88, 0, 0], spine: [-4, 0, 0], head: [-10, 65, 0],
  L: flat('L', [0.38, 0.05, 0.66], [-0.3, 0, 1], { pole: [1, 0.2, -0.3], palm: DN }),
  R: flat('R', [-0.36, 0.05, 0.16], [-0.1, 0, -1], { pole: [-1, 0.3, 0.3] }),
  fL: foot([0.2, 0.09, -0.83], [0.8, -0.6, 0], 60, { turn: 20 }),
  fR: foot([-0.28, 0.08, -0.74], [-1, -0.1, 0.2], 55, { turn: 20 }) });
const FRONT2 = loose({ hip: [0, 0.13, 0], rot: [88, 0, 4], spine: [-3, 8, 4], head: [-10, 68, 0],
  L: flat('L', [0.4, 0.05, 0.2], [0.2, 0, -1], { pole: [1, 0.3, 0.4] }),
  R: flat('R', [-0.4, 0.05, 0.62], [0.2, 0, 1], { pole: [-1, 0.2, -0.3], palm: DN }),
  fL: foot([0.3, 0.08, -0.72], [1, -0.1, 0.2], 55, { turn: 20 }),
  fR: foot([-0.18, 0.09, -0.84], [-0.8, -0.6, 0], 60, { turn: 20 }) });

// Landing on the back and settling, from the moment the shoulders strike.
function landBack(end, t, d, k = 1) {
  const hit = P(end, { hip: add(end.hip, [0, 0.01, 0]), rot: add(end.rot, [2, 0, 0]), spine: [8, end.spine[1], 0], head: [18, end.head[1] * 0.4, 0],
    ...arms([0.42, 1.12, 0.26], [0.4, 1.08, 0.24]),
    fL: foot([0.18, 0.1 + 0.14 * k, 0.72], [0.4, 1, 0], 20), fR: foot([-0.2, 0.1 + 0.07 * k, 0.68], [-0.5, 1, 0], 20) });
  const give = P(end, { hip: add(end.hip, [0, 0.025 * k, 0]), spine: [10, end.spine[1], 0], head: [10, end.head[1] * 0.7, 0],
    fL: { ...end.fL, at: add(end.fL.at, [0, 0.05 * k, -0.03]) }, fR: { ...end.fR, at: add(end.fR.at, [0, 0.02 * k, -0.02]) } });
  return (x, z, yaw) => [[t, lay(hit, x, z, yaw), 'lin'], [t + 0.13, lay(give, x, z, yaw), 'out'], [d, lay(end, x, z, yaw)]];
}
function landFront(end, t, d, k = 1) {
  const hit = P(end, { hip: add(end.hip, [0, 0.03, 0]), rot: add(end.rot, [-3, 0, 0]), spine: [-6, 0, 0], head: [-4, 45, 0],
    fL: foot([0.18, 0.1 + 0.14 * k, -0.78], [0.5, -1, 0], 55), fR: foot([-0.22, 0.1 + 0.08 * k, -0.74], [-0.8, -0.6, 0.1], 55) });
  const give = P(end, { hip: add(end.hip, [0, 0.03 * k, 0]), spine: [-10, end.spine[1], 0], head: [-14, 60, 0], fL: { ...end.fL, at: add(end.fL.at, [0, 0.04 * k, 0]) } });
  return (x, z, yaw) => [[t, lay(hit, x, z, yaw), 'lin'], [t + 0.14, lay(give, x, z, yaw), 'out'], [d, lay(end, x, z, yaw)]];
}
const trail = (x, z, o = {}) => foot([x, 0.1, z], [x * 0.5, -0.6, 1], 60, o);

const FALLS = {};
const fall = (name, d, thud, kind, keys, o = {}) => { FALLS[name] = { d, thud, kind, keys, o }; };

// ------------------------------------------------------------ back: struck square in the chest
{
  const d = 1.25, t = 0.68;
  fall('back', d, t, 'back', [
    [0, STAND],
    [0.09, body({ hip: [0.02, 0.93, -0.1], rot: [-6, 10, 3], spine: [-18, 18, 6], head: [-22, 14, 8], sh: [10, -12, 4, 0],
      ...arms([0.42, 1.12, -0.04], [0.3, 1.1, 0.24], { f: 'open' }), fR: stand([-0.14, -0.3], -15, { step: 0.08 }) }), JOLT],
    [0.27, body({ hip: [0.0, 0.8, -0.3], rot: [4, 14, 6], spine: [14, 12, 8], head: [16, 10, 8],
      ...arms([0.36, 1.04, 0.2], [0.26, 1.02, 0.26]), fL: stand([0.16, -0.22], 20, { step: 0.08 }), fR: stand([-0.14, -0.3], -15, { pitch: 15 }) })],
    [0.43, loose({ hip: [-0.04, 0.5, -0.54], rot: [-22, 16, 8], spine: [18, 8, 6], head: [18, 12, 6],
      ...arms([0.4, 1.12, 0.3], [0.3, 1.1, 0.32]),
      fL: foot([0.18, 0.12, -0.12], [0.3, 0.8, 1], 10), fR: foot([-0.16, 0.1, -0.24], [-0.3, 0.8, 1], 10) }), 'in'],
    [0.55, loose({ hip: [-0.08, 0.2, -0.66], rot: [-54, 16, 6], spine: [16, 6, 4], head: [20, 14, 4],
      ...arms([0.42, 1.14, 0.32], [0.36, 1.12, 0.3]),
      fL: foot([0.22, 0.14, -0.04], [0.3, 1, 0.2], 15), fR: foot([-0.2, 0.11, -0.1], [-0.4, 1, 0.2], 15) }), 'lin'],
    ...landBack(BACK, t, d)(-0.1, -0.7, 16),
  ]);
}

// ------------------------------------------------------------ reel: a step back, a twist, and down onto the back
{
  const d = 1.35, t = 0.77;
  fall('reel', d, t, 'back', [
    [0, STAND],
    [0.1, body({ hip: [-0.02, 0.92, -0.08], rot: [-4, -14, -4], spine: [-16, -24, -8], head: [-20, -18, -10], sh: [4, 0, 10, -14],
      ...arms([0.3, 1.14, 0.26], [0.44, 1.14, -0.08], { f: 'open' }) }), JOLT],
    [0.3, body({ hip: [-0.08, 0.86, -0.28], rot: [6, -24, -6], spine: [12, -12, -8], head: [14, -8, -10],
      ...arms([0.28, 1.04, 0.24], [0.36, 1.02, 0.12]), fR: stand([-0.26, -0.42], -40, { step: 0.1 }), fL: stand([0.12, 0], -5, { pitch: 20 }) })],
    [0.5, loose({ hip: [-0.16, 0.58, -0.52], rot: [-14, -30, -8], spine: [18, -8, -6], head: [20, -10, -8],
      ...arms([0.3, 1.08, 0.3], [0.4, 1.1, 0.26]),
      fL: foot([0.04, 0.14, -0.12], [0.2, 0.6, 1], 20), fR: foot([-0.28, 0.1, -0.36], [-0.6, 0.6, 0.8], 10) }), 'in'],
    [0.64, loose({ hip: [-0.22, 0.2, -0.64], rot: [-54, -32, -6], spine: [16, -8, -4], head: [22, -16, -4],
      ...arms([0.36, 1.12, 0.32], [0.42, 1.14, 0.3]),
      fL: foot([-0.4, 0.14, -0.02], [0.1, 1, 0.2], 15), fR: foot([-0.7, 0.11, -0.26], [-0.6, 1, 0.2], 15) }), 'lin'],
    ...landBack(BACK2, t, d)(-0.24, -0.68, -32),
  ]);
}

// ------------------------------------------------------------ knock: hurled back by a heavy blow
{
  const d = 1.25, t = 0.62;
  fall('knock', d, t, 'knock', [
    [0, STAND],
    [0.08, body({ hip: [0, 0.9, -0.16], rot: [10, 8, 0], spine: [24, 12, 4], head: [10, 10, 6], sh: [10, 12, 10, 12],
      ...arms([0.3, 1.2, 0.38], [0.28, 1.16, 0.36], { f: 'open' }), fL: stand([0.12, 0], 8, { pitch: -15 }) }), JOLT],
    [0.26, loose({ hip: [0.02, 0.78, -0.55], rot: [-28, 12, 6], spine: [16, 10, 6], head: [18, 10, 6],
      ...arms([0.42, 1.3, 0.36], [0.38, 1.22, 0.38], { f: 'open' }),
      fL: foot([0.16, 0.36, -0.02], [0.2, 1, 0.4], 20), fR: foot([-0.16, 0.16, -0.3], [-0.2, 0.8, 0.6], 20) }), 'out'],
    [0.46, loose({ hip: [0.04, 0.36, -0.9], rot: [-62, 14, 6], spine: [14, 8, 4], head: [22, 12, 4],
      ...arms([0.44, 1.26, 0.34], [0.42, 1.2, 0.34]),
      fL: foot([0.2, 0.4, -0.3], [0.3, 1, 0], 20), fR: foot([-0.18, 0.22, -0.36], [-0.3, 1, 0], 20) }), 'in'],
    ...landBack(BACK, t, d, 1.6)(0.05, -1.02, 14),
  ]);
}

// ------------------------------------------------------------ twist: the right shoulder is knocked back and the body spins down onto its face
{
  const d = 1.4, t = 0.88, yaw = -120, at = (x, z, s, y = yaw) => lay(s, x, z, y);
  fall('twist', d, t, 'twist', [
    [0, STAND],
    [0.1, body({ hip: [-0.04, 0.93, -0.08], rot: [-2, -30, -6], spine: [-10, -32, -8], head: [-16, -26, -12], sh: [0, 6, 12, -16],
      ...arms([0.16, 1.1, 0.3], [0.42, 1.12, -0.1], { f: 'open' }), fL: stand([0.12, 0], -10, { pitch: 20 }) }), JOLT],
    [0.3, at(-0.14, -0.2, body({ hip: [0, 0.84, 0], rot: [10, 0, -8], spine: [16, -20, -8], head: [14, -14, -10],
      ...arms([0.24, 1.02, 0.26], [0.36, 1.02, 0.06]),
      fR: stand([-0.14, 0.12], -10, { step: 0.1 }), fL: stand([0.12, -0.16], 15, { pitch: 30, step: 0.06 }) }), -80)],
    [0.5, at(-0.28, -0.3, loose({ hip: [0, 0.6, 0], rot: [26, 0, -8], spine: [18, -10, -6], head: [22, 0, -8],
      ...arms([0.28, 1.04, 0.26], [0.32, 1.02, 0.22]),
      fL: foot([0.14, 0.14, -0.3], [0.2, -0.4, 1], 45), fR: foot([-0.14, 0.12, -0.16], [-0.3, -0.3, 1], 40) }), -108), 'in'],
    [0.7, at(-0.42, -0.4, loose({ hip: [0, 0.38, 0], rot: [56, 0, -4], spine: [8, -4, -4], head: [10, 25, 0],
      ...arms([0.32, 1.16, 0.34], [0.3, 1.1, 0.3]), fL: trail(0.15, -0.6), fR: trail(-0.17, -0.52) })), 'lin'],
    ...landFront(FRONT, t, d)(-0.52, -0.46, yaw),
  ]);
}

// ------------------------------------------------------------ front: struck from behind, or carried on by a run
{
  const d = 1.3, t = 0.76;
  fall('front', d, t, 'front', [
    [0, STAND],
    [0.08, body({ hip: [0, 0.94, 0.08], rot: [4, -6, 0], spine: [-12, -12, 4], head: [-22, -10, 5], ...arms([0.36, 1.08, -0.05], [0.38, 1.12, -0.12]) }), JOLT],
    [0.3, body({ hip: [0.03, 0.82, 0.2], rot: [12, 8, 6], spine: [20, 8, 6], head: [22, 12, 6], ...arms([0.28, 1.0, 0.15], [0.22, 1.0, 0.22]),
      fL: stand([0.14, 0.26], 8), fR: stand([-0.12, 0.0], -8, { pitch: 35, pole: [-0.4, 0, 1] }) }), 'out'],
    [0.52, loose({ hip: [0.04, 0.58, 0.4], rot: [45, 10, 6], spine: [8, 6, 4], head: [8, 20, 5], ...arms([0.32, 1.15, 0.4], [0.28, 1.05, 0.3]),
      fL: foot([0.14, 0.12, -0.1], [0.2, -0.8, 1], 45), fR: foot([-0.15, 0.14, -0.22], [-0.1, -0.8, 1], 50) }), 'in'],
    ...landFront(FRONT, t, d)(0.08, 0.6, 10),
  ]);
}

// ------------------------------------------------------------ knees: clutching the wound, down to the knees, then over
{
  const d = 1.6, t = 1.14, yaw = -35;
  const K = loose({ hip: [0, 0.5, -0.05], rot: [4, 0, 3], spine: [14, 4, 4], head: [28, 10, 8], ...arms([0.25, 0.95, 0.12], [0.24, 0.96, 0.16]),
    fL: trail(0.14, -0.44), fR: trail(-0.14, -0.42) });
  const F = s => lay(s, -0.04, -0.12, yaw);
  fall('knees', d, t, 'knees', [
    [0, STAND],
    [0.11, body({ hip: [0, 0.93, -0.08], rot: [6, -10, 0], spine: [14, -12, -4], head: [10, -8, -4],
      L: H([0.04, 1.16, 0.18], { pole: [1, -0.5, 0] }), R: H([-0.08, 1.2, 0.2], { pole: [-1, -0.5, 0] }) }), JOLT],
    [0.32, F(body({ hip: [0, 0.78, -0.02], rot: [10, 8, 4], spine: [20, -4, 5], head: [20, 5, 5],
      L: H([0.1, 1.1, 0.18], { pole: [1, -0.5, 0] }), R: H([-0.1, 1.16, 0.18], { pole: [-1, -0.5, 0] }),
      fL: stand([0.14, -0.12], 5, { pitch: 35 }), fR: stand([-0.14, -0.18], -5, { pitch: 45 }) })), 'in'],
    [0.52, F(K), 'lin'],
    [0.63, F(P(K, { hip: [0, 0.47, -0.07], spine: [22, 4, 6], head: [34, 10, 8] })), 'out'],
    [0.74, F(P(K, { hip: [0.02, 0.5, -0.0], rot: [16, 4, 5], spine: [18, 6, 6], head: [25, 15, 8] }))],
    [0.96, F(loose({ hip: [0.03, 0.38, 0.14], rot: [50, 4, 5], spine: [10, 6, 4], head: [10, 25, 5], ...arms([0.3, 1.15, 0.35], [0.26, 1.05, 0.25]),
      fL: trail(0.15, -0.48), fR: trail(-0.17, -0.44) })), 'in'],
    ...landFront(FRONT2, t, d, 0.8)(-0.04 + Math.sin(yaw * DEG) * 0.32, -0.12 + Math.cos(yaw * DEG) * 0.32, yaw),
  ]);
}

// ------------------------------------------------------------ crumple: the legs go and the body folds down where it stood
{
  const d = 1.15, t = 0.6;
  const end = loose({ hip: [0, 0.13, 0], rot: [-86, 0, 0], spine: [5, 6, 0], head: [0, 40, 0],
    L: flat('L', [0.4, 0.05, -0.2], [0.3, 0, 1], { pole: [1, 0.2, -0.4] }),
    R: flat('R', [-0.42, 0.05, -0.4], [-0.5, 0, -0.8], { pole: [-1, 0.2, 0.6] }),
    fL: foot([0.28, 0.09, 0.72], [1, 0.6, 0], 25, { turn: 15 }), fR: foot([-0.24, 0.09, 0.8], [-0.8, 1, 0], 25, { turn: 15 }) });
  fall('crumple', d, t, 'crumple', [
    [0, STAND],
    [0.08, body({ hip: [0, 0.88, -0.03], rot: [8, 8, 4], spine: [16, 10, 8], head: [18, 10, 10], sh: [10, 5, 10, 5], ...arms([0.3, 1.14, 0.26], [0.28, 1.1, 0.22]) }), JOLT],
    [0.28, loose({ hip: [0.02, 0.5, -0.12], rot: [4, 8, 6], spine: [28, 8, 8], head: [24, 10, 10], ...arms([0.34, 1.2, 0.32], [0.34, 1.14, 0.28]),
      fL: foot([0.16, 0.1, 0.12], [0.3, 0.6, 1], 10), fR: foot([-0.18, 0.12, 0.04], [-0.4, 0.6, 1], 20) }), 'in'],
    [0.45, loose({ hip: [0.02, 0.19, -0.2], rot: [-48, 8, 4], spine: [18, 6, 5], head: [24, 12, 5], ...arms([0.4, 1.16, 0.28], [0.4, 1.12, 0.24]),
      fL: foot([0.2, 0.12, 0.38], [0.5, 1, 0.3], 10), fR: foot([-0.2, 0.11, 0.4], [-0.5, 1, 0.3], 10) }), 'lin'],
    ...landBack(end, t, d, 0.6)(0.02, -0.22, 8),
  ]);
}

// ------------------------------------------------------------ bake
const MAP = { hips: 'hips', spine: 'spine', chest: 'chest', chest2: 'upperChest', neck: 'neck', head: 'head' };
for (const s of 'LR') Object.assign(MAP, { ['clav' + s]: 'shoulder' + s, ['ua' + s]: 'upperArm' + s, ['fa' + s]: 'foreArm' + s, ['hand' + s]: 'hand' + s,
  ['th' + s]: 'thigh' + s, ['sh' + s]: 'shin' + s, ['ft' + s]: 'foot' + s, ['toe' + s]: 'toe' + s });
const HIP = 0.94; // this rig's hips sit between the thighs
const r3 = v => Math.round(v * 1000) / 1000;

const Qs = [], Hs = [], clips = {}, json = {};
let o = 0;
for (const [name, F] of Object.entries(FALLS)) {
  const seq = rest(anim(F.d, F.keys, { fps: 60, ...LAG, ...(F.o.lag ? { lag: F.o.lag } : {}) }));
  despike(seq, []);
  weight(seq, { k: 1, arms: [1.2, 1.2], own: 0.5, freq: 13, zeta: 0.45, head: 0.7, spine: 0.3, hips: 0, armMax: 0.1 });
  clearFeet(seq);
  const s = seq.retime(F.d, 30), q = [], h = [];
  s.f.forEach((p, i) => {
    BONES.forEach((b, bi) => {
      let v;
      if (MAP[b]) v = lq(p, B[MAP[b]]);
      else { const g = b.endsWith('L') ? 1 : -1, c = p.c[(g > 0 ? CH.handL : CH.handR) + 2]; v = Q.z(-g * c * (b.startsWith('fing2') ? 1.2 : 0.9)); }
      if (i) { const a = (i - 1) * BONES.length * 4 + bi * 4; if (q[a] * v[0] + q[a + 1] * v[1] + q[a + 2] * v[2] + q[a + 3] * v[3] < 0) v = v.map(x => -x); }
      q.push(...v);
    });
    h.push(...mul(add(Array.from(p.p), Q.rot(lq(p, 0), [0, -0.04, 0])), 1 / HIP));
  });
  // the floor the body covers once down, in hip heights
  const end = s.f[s.n - 1]; sk.fk(end);
  const at = b => mul(wp(typeof b === 'string' ? B[b] : b), 1 / HIP);
  const hip = at(0), head = at('head'), top = add(head, mul([head[0] - hip[0], 0, head[2] - hip[2]], 0.25));
  const flat2 = v => [r3(v[0]), r3(v[2])], cover = [hip, top, at('footL'), at('footR'), at('handL'), at('handR')].flatMap(flat2);
  // and where the trunk passes on the way down
  const path = [0.15, 0.4, 0.7].flatMap(u => { sk.fk(s.f[s.i(F.thud * u)]); return [r3(u), ...flat2(at(0)), ...flat2(at('head'))]; });
  clips[name] = { o, n: s.n, d: F.d, thud: F.thud, kind: F.kind, dir: r3(Math.atan2(top[0], top[2])), cover, path };
  json[name] = { n: s.n, d: F.d, q: q.map(v => +v.toFixed(4)), h: h.map(v => +v.toFixed(4)) };
  Qs.push(...q); Hs.push(...h); o += s.n;
  console.log(name, F.d, 'dir', Math.round(clips[name].dir / DEG), 'hip', hip.map(r3).join(','), 'top', top.map(r3).join(','));
}
const qi = process.argv.indexOf('--json');
if (qi > 0) writeFileSync(process.argv[qi + 1], JSON.stringify(json));
else {
  const enc = (a, k, step) => Buffer.from(Int16Array.from(a, v => Math.max(-32767, Math.min(32767, Math.round(v * k / step) * step))).buffer);
  const qb = enc(Qs, 32767, 8), hb = enc(Hs, 32767 / 4, 1);
  let head = JSON.stringify({ bones: BONES, clips, q: [0, Qs.length], h: [qb.length, Hs.length] });
  while (head.length % 4) head += ' ';
  const len = Buffer.alloc(4); len.writeUInt32LE(head.length);
  const out = deflateSync(Buffer.concat([Buffer.from('NMR1'), len, Buffer.from(head), qb, hb]), { level: 9 });
  writeFileSync(new URL('falls.bin', root), out);
  console.log(Object.keys(clips).length, 'falls,', o, 'frames,', out.length, 'bytes');
}
