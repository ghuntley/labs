// Shared everyday poses for acting loops and one-shots.
import { P, STAND, SIT, KNEEL, Air, UP, DN, FW, hand, pairH, grab, legs, xf, add, sub, mul, cross, norm } from './common.mjs';

export const st = (o, base = STAND) => P(base, o);
// Right-side hand shorthands in chest, head and world space.
export const cR = (at, o = {}) => hand('R', at, { sp: 'c', ...o });
export const cL = (at, o = {}) => hand('L', at, { sp: 'c', ...o });
export const c2 = (at, o = {}) => pairH(at, { sp: 'c', ...o });
export const hR = (at, o = {}) => hand('R', at, { sp: 'h', psp: 'c', ...o });
export const hL = (at, o = {}) => hand('L', at, { sp: 'h', psp: 'c', ...o });
export const h2 = (at, o = {}) => pairH(at, { sp: 'h', psp: 'c', ...o });
export const wR = (at, o = {}) => hand('R', at, o);
export const wL = (at, o = {}) => hand('L', at, o);
export const w2 = (at, o = {}) => pairH(at, o);
// Grip-point versions.
export const gR = (at, o = {}) => grab('R', at, o);
export const gL = (at, o = {}) => grab('L', at, o);
export const g2 = (at, o = {}) => ({ R: grab('R', at, o), L: grab('L', at, o) });
export const feet = (x, z = 0, yaw = 8, o = {}) => legs({ at: [x, 0, z], yaw, ...o });
export const NOLOOK = { look: null, lookW: 0, ch: { look: 0 } };

// Right hand around a vessel standing along `up` (thumb side), fingers reaching toward `dir`.
export function vessel(at, up, dir, o = {}) {
  const u = norm(up), d = norm(sub(dir, mul(u, u[0] * dir[0] + u[1] * dir[1] + u[2] * dir[2])));
  return hand('R', at, { grip: 1, dir: d, palm: cross(u, d), f: 'grip', lim: 1.8, ...o });
}
// Landmarks in rest-body coordinates.
export const MOUTH = [0, 1.612, 0.118];

// ---------------------------------------------------------------- standing holds
// Phone at the right ear. Its long axis runs along the fingers, top at the ear.
export const PHONE_R = hR([-0.105, 1.6, 0.065], { grip: 1, dir: [0.1, 0.7, -0.7], palm: [1, 0, 0.15], f: 'phone', pole: [-0.35, -1, 0.25], lim: 1.8 });
export const PHONE = st({ head: [4, 0, -6], R: PHONE_R, ch: { look: 0.7 } });

export const HANDS_UP = st({ spine: [-2, 0, 0], sh: [6, 0, 6, 0], ...c2([-0.4, 1.62, 0.1], { dir: [-0.1, 1, 0.05], palm: FW, f: 'open', pole: [-1, -0.8, 0] }) });
export const HANDS_HEAD = st({ spine: [-2, 0, 0], head: [6, 0, 0], sh: [4, 0, 4, 0],
  R: hR([-0.09, 1.68, -0.09], { dir: [1, 0.3, -0.2], palm: FW, f: 'flat', pole: [-1, -0.7, 0.6] }),
  L: hL([-0.09, 1.66, -0.105], { dir: [1, 0.3, -0.2], palm: FW, f: 'flat', pole: [-1, -0.7, 0.6] }) });
export const BOUND = st({ spine: [6, 0, 0], head: [8, 0, 0], sh: [0, -8, 0, -8],
  ...pairH([-0.05, 0.99, -0.17], { sp: 'p', dir: [0.8, -0.6, 0], palm: [0.6, 0, -0.8], f: 'loose', pole: [-1, 0, -0.6] }) });
export const OFFER = st({ spine: [4, 0, 0], head: [4, 0, 0], ...w2([-0.22, 1.2, 0.4], { dir: [0.05, 0.05, 1], palm: UP, f: 'cup', pole: [-0.6, -1, -0.4] }) });
export const CARRY = st({ spine: [-5, 0, 0], rot: [-2, 0, 0], ...g2([-0.2, 1.08, 0.36], { sp: 'c', dir: [0.1, 0.1, 1], palm: [1, 0.4, 0], f: 'flat', pole: [-0.5, -1, -0.6] }) });

// ---------------------------------------------------------------- seated
export const SEAT = P(SIT, { hip: [0, 0.58, 0], rot: [-12, 0, 0], spine: [16, 0, 0], look: [0, 1.25, 4], lookW: 0.8,
  ...w2([-0.16, 0.64, 0.22], { dir: [0.15, -0.15, 1], palm: DN, pole: [-0.7, -0.4, -0.8] }),
  fL: { at: [0.14, 0, 0.46], yaw: 14 }, fR: { at: [-0.13, 0, 0.4], yaw: -12 } });
export const seat = (o, base = SEAT) => P(base, o);
// At a desk 0.75 m high.
export const DESK = seat({ hip: [0, 0.58, 0.02], rot: [2, 0, 0], spine: [14, 0, 0], look: [0, 1.1, 1.2], lookW: 0.9,
  ...w2([-0.13, 0.8, 0.4], { dir: [0.15, -0.05, 1], palm: DN, f: 'type', pole: [-0.6, -1, -0.5] }),
  fL: { at: [0.15, 0, 0.42], yaw: 8 }, fR: { at: [-0.15, 0, 0.38], yaw: -8 } });
// Slumped forward asleep over the arms.
export const SLUMP = seat({ hip: [0, 0.58, -0.14], rot: [38, 0, 0], spine: [44, 4, 0], ...NOLOOK, head: [-8, 55, 0], sh: [8, 10, 8, 10],
  R: wR([0.1, 0.8, 0.5], { dir: [1, 0, 0.1], palm: DN, pole: [-1, 0, 0.3], f: 'relaxed' }),
  L: wL([0.08, 0.83, 0.45], { dir: [1, 0, 0.2], palm: DN, pole: [-1, 0, 0.3], f: 'relaxed' }),
  fL: { at: [0.17, 0, 0.36], yaw: 12 }, fR: { at: [-0.16, 0, 0.3], yaw: -12, pitch: 15 } });
// Hands cuffed behind the chair back.
export const SBOUND = seat({ hip: [0, 0.58, 0.03], rot: [-4, 0, 0], spine: [14, 0, 0], look: [0, 1.0, 3], lookW: 0.6, head: [10, 0, 0], sh: [0, -10, 0, -10],
  ...w2([-0.06, 0.6, -0.26], { dir: [0.7, -0.7, 0], palm: [0.5, 0, -0.8], f: 'loose', pole: [-1, -0.2, -0.4] }),
  fL: { at: [0.22, 0, 0.4], yaw: 15 }, fR: { at: [-0.22, 0, 0.4], yaw: -15 } });
// Leaning in, palms up: the pills.
export const SOFFER = seat({ hip: [0, 0.58, 0.0], rot: [-2, 0, 0], spine: [14, 0, 0], look: [0, 1.25, 3], lookW: 1,
  ...w2([-0.24, 0.92, 0.36], { dir: [0.05, 0.02, 1], palm: UP, f: 'cup', pole: [-0.5, -1, -0.3] }),
  fL: { at: [0.2, 0, 0.42], yaw: 14 }, fR: { at: [-0.2, 0, 0.42], yaw: -14 } });
export const DRIVE = seat({ hip: [0, 0.58, -0.02], rot: [-10, 0, 0], spine: [14, 0, 0], look: [0, 1.25, 8], lookW: 1,
  ...g2([-0.17, 0.88, 0.46], { dir: [0.1, 0.45, 1], palm: [1, 0, 0.1], f: 'grip', pole: [-0.6, -1, -0.3] }),
  fL: { at: [0.15, 0, 0.55], yaw: 6, pitch: -15 }, fR: { at: [-0.15, 0, 0.58], yaw: -6, pitch: -15 } });

// ---------------------------------------------------------------- floor
// Sitting on the floor, knees up, forearms resting on them.
export const FLOOR = P(STAND, { hip: [0, 0.13, -0.08], rot: [-10, 0, 0], spine: [30, 0, 0], look: [0, 0.8, 4], lookW: 0.9, fit: false,
  ...w2([-0.17, 0.46, 0.3], { dir: [0.3, -0.6, 1], palm: [0.3, -1, 0], pole: [-0.8, -0.2, -0.5] }),
  fL: { at: [0.17, 0, 0.5], yaw: 10, pole: [0.3, 1, 0.3] }, fR: { at: [-0.17, 0, 0.46], yaw: -10, pole: [-0.3, 1, 0.3] } });
// Cross-legged.
export const LOTUS = P(STAND, { hip: [0, 0.13, -0.05], rot: [-4, 0, 0], spine: [8, 0, 0], look: [0, 0.8, 4], lookW: 0.9, fit: false,
  fL: Air([-0.06, 0.09, 0.3], { dir: [-1, 0.05, 0.1], up: [0.2, 0.5, -0.8], pole: [1, 0.15, 0.4] }),
  fR: Air([0.06, 0.13, 0.38], { dir: [1, 0.05, 0.0], up: [-0.2, 0.6, -0.8], pole: [-1, 0.2, 0.4] }),
  ...w2([-0.3, 0.26, 0.2], { dir: [-0.4, -0.1, 1], palm: UP, f: 'cup', pole: [-0.6, -0.3, -1] }) });
export const KNEEL1 = P(KNEEL, { look: [0, 1.15, 4], lookW: 0.9 });
// On both knees, upright.
export const KNEEL2 = P(STAND, { hip: [0, 0.6, 0], rot: [0, 0, 0], spine: [4, 0, 0], look: [0, 1.2, 4], fit: false,
  fL: Air([0.14, 0.08, -0.4], { dir: [0, -0.1, -1], up: [0, -1, 0.1], pole: [0.1, -0.3, 1] }), fR: Air([-0.14, 0.08, -0.4], { dir: [0, -0.1, -1], up: [0, -1, 0.1], pole: [-0.1, -0.3, 1] }) });
export const FOURS = P(STAND, { hip: [0, 0.52, -0.15], rot: [78, 0, 0], spine: [8, 0, 0], ...NOLOOK, head: [-10, 0, 0], fit: false,
  ...w2([-0.2, 0.06, 0.36], { dir: [0.1, 0, 1], palm: DN, f: 'flat', pole: [-0.6, 0, -1] }),
  fL: Air([0.15, 0.08, -0.56], { dir: [0, -0.1, -1], up: [0, -1, 0.1], pole: [0.1, -1, 0.4] }), fR: Air([-0.15, 0.08, -0.56], { dir: [0, -0.1, -1], up: [0, -1, 0.1], pole: [-0.1, -1, 0.4] }) });

// ---------------------------------------------------------------- lying
export const BED = 0.5;
// On the back in bed, head toward -Z, slightly raised as on a pillow.
export const LIE = P(STAND, { hip: [0, BED + 0.12, -0.08], rot: [-89, 0, 0], spine: [5, 0, 0], look: null, lookW: 0, head: [14, 0, 0], fit: false, ch: { look: 0.6 },
  R: wR([-0.27, BED + 0.06, -0.08], { dir: [0.05, 0, 1], palm: DN, pole: [-1, 0.2, 0] }),
  L: wL([0.02, BED + 0.27, -0.2], { dir: [1, 0, 0.3], palm: DN, pole: [-1, -0.3, 0] }),
  fL: Air([0.14, BED + 0.1, 0.82], { dir: [0.3, 1, 0.45], up: [0, 0.45, -1], pole: [0.2, 1, 0] }),
  fR: Air([-0.14, BED + 0.1, 0.81], { dir: [-0.3, 1, 0.45], up: [0, 0.45, -1], pole: [-0.2, 1, 0] }) });
// Face down, head toward -Z as core expects.
export const LIEF = xf(P(STAND, { hip: [0, BED + 0.12, 0.08], rot: [90, 0, 0], spine: [-5, 0, 0], look: null, lookW: 0, head: [-8, 70, 0], fit: false, ch: { look: 0.3 },
  R: wR([-0.12, BED + 0.06, 0.82], { dir: [1, 0, 0.3], palm: DN, pole: [-1, 0.2, -0.2] }),
  L: wL([-0.28, BED + 0.06, 0.12], { dir: [0, 0, -1], palm: UP, pole: [-1, 0.3, 0] }),
  fL: Air([0.15, BED + 0.1, -0.83], { dir: [0.3, -0.6, -1], up: [0, -1, 0.6], pole: [0.2, -1, 0] }),
  fR: Air([-0.16, BED + 0.1, -0.81], { dir: [-0.3, -0.6, -1], up: [0, -1, 0.6], pole: [-0.2, -1, 0] }) }), [0, 0, 0], 180);
// Jack chair: seat 0.6, back 25 degrees above horizontal, arm rests at x 0.36, y 0.79.
export const CHAIR = P(STAND, { hip: [0, 0.7, -0.08], rot: [-68, 0, 0], spine: [4, 0, 0], look: null, lookW: 0, head: [12, 0, 0], fit: false, ch: { look: 0.6 },
  ...w2([-0.36, 0.83, 0.0], { dir: [0, -0.15, 1], palm: DN, pole: [-0.5, -1, -0.6] }),
  fL: Air([0.13, 0.52, 0.79], { dir: [0.15, 1, 0.5], up: [0, 0.5, -1], pole: [0.15, 1, 0.2] }),
  fR: Air([-0.13, 0.52, 0.79], { dir: [-0.15, 1, 0.5], up: [0, 0.5, -1], pole: [-0.15, 1, 0.2] }) });
