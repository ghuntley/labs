// Hand-keyed fight choreography: stances, strikes, reactions, knockdowns and
// paired grapples. Every pose is written for a 1.8 m body facing +z, with +x
// to its left. See engine/GUIDE.md ("Choreography") for the format.
import { mirror } from './rig.js';

// ---- shorthand ----
const c = (o, u, f) => ({ c: [o, u, f] });          // offset from the joint, in trunk axes
const d = (a, b) => ({ d: [a, b ?? a] });            // bone directions, in trunk axes
const g = (a, b) => ({ g: [a, b ?? a] });            // bone directions, in fighter axes
const o = (x, y, z) => ({ o: [x, y, z] });           // offset from the joint, in fighter axes
const w = (x, y, z) => ({ w: [x, y, z] });           // a point shared by both bodies of a pair
const P = (base, over) => ({ ...base, ...over });

// arms
const GUARD = c(-0.1, -0.1, 0.34), CHIN = c(-0.15, -0.08, 0.2), CHAMBER = c(-0.04, -0.34, 0.02), COCK = c(0.12, -0.06, -0.12);
const OPEN = c(0.12, -0.2, 0.36), LOW = c(0.1, -0.36, 0.22), BACK = d([0.55, -0.6, -0.6], [0.4, -0.5, -0.75]), WIDE = d([1, -0.1, 0.1], [1, 0, 0.25]);
const OUT = d([0.8, -0.3, 0.5], [0.7, -0.1, 0.7]), FLAIL = d([0.7, 0.2, 0.65], [0.6, 0.5, 0.6]), HANG = d([0.2, -1, 0.15], [0.1, -1, 0.3]);
const REACH = d([0.1, -0.05, 1], [-0.15, 0, 1]), TUCK = c(-0.2, -0.2, 0.2), UP = d([0.3, 1, 0.1], [0.1, 1, 0.15]);
// legs
const HANG_L = d([0.12, -1, 0.15], [0.08, -1, -0.2]), TUCK_L = c(0.06, -0.38, 0.12), KNEE_L = c(0.04, -0.3, 0.3), TRAIL_L = d([0.12, -0.8, -0.55], [0.1, -0.7, -0.7]);
const STRAIGHT_L = d([0.1, -1, 0], [0.08, -1, -0.05]), SPLIT_F = d([0.15, -0.75, 0.65], [0.1, -1, 0.1]), SPLIT_B = d([0.15, -0.8, -0.55], [0.1, -0.75, -0.65]);
const AIR_A = { l: d([0.15, -0.8, 0.55], [0.08, -0.95, -0.3]), r: d([0.12, -1, -0.1], [0.08, -0.95, -0.35]) };
const AIR_B = { l: d([0.15, -0.95, 0.15], [0.1, -0.9, -0.45]), r: d([0.15, -0.85, 0.5], [0.1, -0.95, -0.3]) };

const ST = { l: [0.2, 0.32], r: [-0.26, -0.32] };            // orthodox stance
const DEEP = { l: [0.22, 0.42], r: [-0.26, -0.6] };          // long lunge
const SQ = { l: [0.4, 0.12], r: [-0.4, -0.08] };             // square and wide

export const STANCES = {
  guard: { at: [0, 0.8, 0], body: [6, -28, 0], bend: [12, 10, 0], L: GUARD, R: CHIN, ...ST },
  guard2: { at: [0, 0.77, 0.01], body: [7, -26, 0], bend: [14, 10, 0], L: c(-0.1, -0.13, 0.35), R: c(-0.15, -0.11, 0.21), ...ST },
  // the low, wide stance a strike settles into
  settle: { at: [0, 0.64, 0.02], body: [10, -30, 0], bend: [20, 14, 0], L: OPEN, R: c(0.08, -0.3, -0.08), l: [0.32, 0.42], r: [-0.38, -0.4], fist: [0.4, 1] },
  settle2: { at: [0, 0.62, 0], body: [12, 20, 0], bend: [22, -10, 0], L: c(0.15, -0.32, 0.1), R: c(0.05, -0.22, 0.4), l: [0.42, 0.2], r: [-0.36, 0.3] },
  land: { at: [0, 0.5, 0], body: [18, -10, 0], bend: [28, 5, 0], L: c(0.3, -0.25, -0.15), R: [-0.2, 0.12, 0.42], l: [0.36, 0.3], r: [-0.3, -0.4] },
  // waiting opponents
  thug: { at: [0, 0.8, 0], body: [8, -15, 0], bend: [16, 6, 0], L: c(0.02, -0.12, 0.36), R: c(0.0, -0.16, 0.28), l: [0.3, 0.24], r: [-0.32, -0.24] },
  thug2: { at: [0.03, 0.77, 0.02], body: [9, -12, 3], bend: [18, 4, 0], L: c(0.04, -0.16, 0.34), R: c(0.02, -0.12, 0.3), l: [0.3, 0.24], r: [-0.32, -0.24] },
  brute: { at: [0, 0.78, 0], body: [12, 0, 0], bend: [18, 0, 0], L: c(0.2, -0.34, 0.24), R: c(0.2, -0.34, 0.24), eL: { c: [1, 0, -0.5] }, eR: { c: [1, 0, -0.5] }, ...SQ },
  brute2: { at: [-0.04, 0.75, 0], body: [14, 4, -3], bend: [20, 0, 0], L: c(0.22, -0.3, 0.26), R: c(0.18, -0.36, 0.22), eL: { c: [1, 0, -0.5] }, eR: { c: [1, 0, -0.5] }, ...SQ },
};
const S = STANCES;
Object.assign(S, {
  // lying on the back, head toward -z; and face down, head toward +z
  lieBack: { at: [0, 0.13, 0], body: [-90, 0, 0], bend: [4, 0, 0], neck: [8, 30, 0], L: d([0.9, -0.2, -0.05], [0.8, 0.5, 0]), R: d([0.75, -0.65, -0.05], [0.6, -0.8, 0.1]),
    l: d([0.22, -1, 0.22], [0.18, -1, -0.22]), r: d([0.2, -1, 0], [0.16, -1, 0]), fl: 25, fr: 25, fist: 0.3 },
  lieFront: { at: [0, 0.14, 0], body: [90, 0, 0], bend: [-6, 0, 0], neck: [-10, -60, 0], L: d([0.9, 0.3, 0], [0.2, 1, 0.05]), R: d([0.6, -0.8, 0], [0.4, -0.9, 0.05]),
    l: d([0.25, -1, 0.05], [0.05, -1, -0.05]), r: d([0.15, -1, 0], [0.12, -1, -0.05]), fl: 60, fr: 60, fist: 0.3 },
  // in flight after a blow
  thrown: { at: [0, 0.85, 0], body: [-55, 0, 0], bend: [18, 0, 0], neck: [15, 0, 0], L: FLAIL, R: d([0.6, -0.1, 0.8], [0.5, 0.3, 0.8]),
    l: d([0.2, -0.8, 0.6], [0.15, -1, 0.1]), r: d([0.2, -0.95, 0.3], [0.15, -1, -0.1]), fist: 0.3 },
  thrownFold: { at: [0, 0.8, -0.1], body: [-10, 0, 0], bend: [55, 0, 0], neck: [20, 0, 0], L: d([0.3, 0.1, 1], [0.2, 0.3, 1]), R: d([0.35, -0.1, 1], [0.25, 0.1, 1]),
    l: d([0.15, -0.7, 0.7], [0.1, -0.9, 0.4]), r: d([0.15, -0.8, 0.6], [0.1, -1, 0.2]), fist: 0.3 },
  duck: { at: [0, 0.66, 0], body: [15, 0, 0], bend: [28, 0, 0], neck: [25, 0, 0], L: c(-0.12, 0.16, 0.18), R: c(-0.12, 0.18, 0.16), l: [0.32, 0.2], r: [-0.32, -0.15], fist: 0.5 },
  brace: { at: [0, 0.82, -0.06], body: [-4, -10, 0], bend: [-4, 5, 0], L: c(-0.08, 0.02, 0.3), R: c(-0.1, -0.05, 0.26), ...ST, fist: 0.6 },
  block: { at: [0, 0.76, -0.04], body: [8, -10, 0], bend: [16, 5, 0], L: [-0.02, 1.42, 0.36], R: [0.02, 1.45, 0.4], ...ST },
  daze: { at: [0.05, 0.84, 0], body: [6, 0, -6], bend: [20, 0, -8], neck: [25, 15, -12], L: HANG, R: c(-0.12, 0.2, 0.16), l: [0.22, 0.15], r: [-0.22, -0.12], fist: 0.3 },
  daze2: { at: [-0.06, 0.82, -0.03], body: [4, 8, 7], bend: [14, 8, 10], neck: [15, -20, 14], L: d([0.35, -1, 0.1], [0.25, -1, 0.25]), R: c(-0.1, 0.16, 0.18), l: [0.22, 0.15], r: [-0.22, -0.12], fist: 0.3 },
  hover: { at: [0, 0.97, 0], body: [4, -15, 0], bend: [8, 5, 0], L: GUARD, R: CHIN, ...AIR_A },
  hover2: { at: [0, 0.97, 0], body: [2, -12, 0], bend: [6, 5, 0], L: c(-0.1, -0.14, 0.34), R: c(-0.14, -0.12, 0.22), ...AIR_B },
  // an opponent's committed swing, caught mid-way
  swing: { at: [0, 0.8, 0.04], body: [10, 20, 0], bend: [12, 30, 0], R: [-0.05, 1.42, 0.68], L: CHAMBER, ...DEEP },
  cock: { at: [0, 0.8, -0.08], body: [0, -40, 0], bend: [0, -30, 0], R: c(0.3, 0.08, -0.2), eR: { c: [1, 0.3, -0.6] }, L: REACH, ...ST },
});

// ---- strike builders ----
/** wind -> contact -> follow-through held -> settle. */
function blow(limb, aim, react, wind, hit, follow, x = {}) {
  const { lead = 0.22, hold = 0.18, end = 0.62, rest = S.settle, pre = [], mid = [], post = [], ...rest2 } = x;
  const f = follow ? P(hit, follow) : hit;
  return { limb, aim, react, alt: true, ...rest2,
    keys: [...pre, [-lead, wind, 'out'], ...mid, [0, hit, 'in'], [0.08, f, 'snap'], [hold, P(f, { at: [f.at[0], f.at[1] - 0.015, f.at[2]] }), 'lin'], ...post, [end, rest, 'io']] };
}
const G = S.guard;
const up = (pose, y = 0.97) => ({ ...pose, at: [pose.at[0], y, pose.at[2]] });

// Shared contact shapes
const crossHit = { at: [0, 0.8, 0.0], body: [6, 25, 0], bend: [10, 35, 0], R: [-0.02, 1.52, 0.66], pR: [0, -1, 0], L: CHAMBER, ...DEEP };
const crossWind = { at: [0, 0.8, -0.06], body: [6, -38, 0], bend: [10, -22, 0], R: CHAMBER, L: c(-0.05, -0.08, 0.42), ...ST };
const hookHit = { at: [0.02, 0.8, -0.04], body: [6, 30, 0], bend: [10, 40, 0], R: [0.02, 1.52, 0.56], eR: [-1, 0.4, 0.2], pR: [0, -1, 0], L: CHIN, ...DEEP };
const hookThru = { body: [6, 42, 0], bend: [12, 50, 0], R: [0.3, 1.5, 0.45] };
const hookWind = { at: [-0.05, 0.78, -0.04], body: [8, -40, 0], bend: [12, -25, 0], R: d([0.9, -0.1, -0.3], [0.2, 0.1, 1]), L: GUARD, ...ST };
const gutHit = { at: [0, 0.68, 0.0], body: [12, 25, 0], bend: [14, 35, 0], R: [-0.02, 1.08, 0.66], L: CHIN, ...DEEP };
const elbowHit = { at: [0, 0.82, 0.04], body: [6, 35, 0], bend: [8, 45, 0], R: g([-0.2, 0.45, 1], [0.6, 0.05, -0.8]), L: CHAMBER, ...DEEP };
const kneeHit = { at: [0, 0.98, 0.12], body: [-14, 8, 0], bend: [22, 6, 0], r: g([0.05, 0.35, 1], [0, -0.9, -0.45]), l: [0.14, -0.12], L: [0.14, 1.25, 0.55], R: [-0.14, 1.25, 0.55], fist: 0.7 };
const kneeWind = { at: [0, 0.84, 0], body: [6, -10, 0], bend: [8, 0, 0], L: [0.15, 1.55, 0.5], R: [-0.15, 1.55, 0.5], ...ST, fist: 0.5 };
const roundHit = { at: [0.04, 0.9, 0], body: [0, 100, 0], lean: [-42, 8], bend: [8, -35, 0], r: [0, 1.58, 0.95], kr: [0.3, 1, 0], l: [0.08, -0.04], yl: 130,
  L: c(0.0, -0.2, 0.3), R: d([0.8, -0.6, -0.2], [0.8, -0.5, 0.2]) };
const roundWind = { at: [0.06, 0.9, 0], body: [0, 50, 0], lean: [-15, 5], bend: [10, -15, 0], r: g([-0.7, 0.3, 0.65], [-0.3, -0.5, -0.8]), l: [0.08, -0.04], L: GUARD, R: c(0.1, -0.3, 0.1) };
const sideHit = { at: [0, 0.9, 0.04], body: [0, 95, 0], lean: [-48, 0], bend: [10, -25, 0], r: [0, 1.25, 1.1], kr: [0, 1, 0], fr: 0, l: [0.04, -0.06], yl: 120,
  L: c(0.05, -0.2, 0.3), R: d([0.9, -0.4, 0.1], [0.9, -0.3, 0.3]) };
const sideWind = { at: [0.04, 0.9, -0.04], body: [0, 80, 0], lean: [-18, 0], bend: [12, -20, 0], r: g([-0.2, 0.35, 0.9], [0, -0.6, -0.8]), l: [0.04, -0.06], L: GUARD, R: CHIN };
const backHit = { at: [0, 0.88, 0.04], body: [0, -150, 0], lean: [-45, 0], bend: [5, 30, 0], look: [0, -40, 0], r: [0, 1.25, 1.1], kr: [0, -1, 0.2], fr: 10, l: [0.06, -0.05], yl: -150,
  L: c(0.2, -0.3, 0.2), R: d([0.8, -0.5, 0.2], [0.7, -0.4, 0.5]) };
const upperHit = { at: [0.06, 0.96, 0.04], body: [-6, 25, 0], bend: [-10, 35, 0], look: [-15, 0, 0], R: [0, 1.55, 0.52], eR: [-0.3, -1, 0.3], pR: [0, 0, -1], L: CHAMBER, l: [0.18, 0.0], r: KNEE_L };
const upperThru = { at: [0.06, 1.1, 0.06], R: [0, 1.95, 0.5], l: HANG_L };
const upperWind = { at: [-0.06, 0.62, 0], body: [14, -30, 0], lean: [0, -10], bend: [22, -20, 0], R: c(0.05, -0.45, 0.15), L: GUARD, l: [0.25, 0.35], r: [-0.3, -0.3] };
const palmHit = { at: [0, 0.74, 0.02], body: [8, 30, 0], bend: [10, 38, 0], R: [-0.02, 1.3, 0.7], pR: [0, -1, 0], wR: 70, L: d([0.5, -0.5, -0.7], [0.3, 0.2, 0.9]), ...DEEP, fist: [1, 0] };
const palmWind = { at: [0, 0.7, -0.1], body: [6, -45, 0], bend: [10, -30, 0], R: c(0.1, -0.3, -0.15), L: REACH, l: [0.25, 0.4], r: [-0.35, -0.4], fist: [0.4, 0] };
const hammerHit = { at: [0, 0.8, 0.02], body: [10, 0, 0], bend: [20, 0, 0], L: [0.04, 1.45, 0.66], R: [-0.04, 1.45, 0.66], l: [0.25, 0.4], r: [-0.28, -0.5] };
const hammerWind = { at: [0, 0.92, 0], body: [-8, 0, 0], bend: [-20, 0, 0], L: [0.04, 1.95, -0.2], R: [-0.04, 1.95, -0.2], eL: [1, 0.3, 0.3], eR: [-1, 0.3, 0.3], l: [0.25, 0.3], r: [-0.28, -0.3] };
const flyKick = { at: [0, 1.15, 0], body: [0, 70, 0], lean: [-62, 0], bend: [22, -30, 0], r: [0, 1.3, 1.1], kr: [0, 1, 0], fr: -10, l: c(0.05, -0.3, 0.2),
  L: d([0.3, 0, 1], [0, 0.4, 0.9]), R: d([0.8, -0.5, -0.4], [0.8, -0.5, -0.3]) };
const flyWind = { at: [0, 1.1, 0], body: [0, 50, 0], lean: [-40, 0], bend: [25, -20, 0], r: g([-0.1, 0.4, 0.9], [0, -0.6, -0.8]), l: TUCK_L, L: GUARD, R: BACK };
const takeoff = { at: [0, 0.7, 0.05], body: [25, -10, 0], bend: [15, 0, 0], L: BACK, R: BACK, l: [0.18, 0.3], r: [-0.2, -0.45] };
const leapPunch = { at: [0, 1.05, -0.12], body: [30, 25, 0], bend: [5, 35, 0], R: [-0.02, 1.5, 0.72], pR: [0, -1, 0], L: BACK, l: SPLIT_F, r: TRAIL_L };
const leapWind = { at: [0, 1.1, -0.15], body: [25, -35, 0], bend: [5, -25, 0], R: COCK, eR: { c: [1, 0.2, -0.8] }, L: REACH, l: KNEE_L, r: TRAIL_L };
const spinA = { at: [0, 0.82, 0], body: [8, 0, 0], bend: [15, 0, 0], L: TUCK, R: TUCK, l: [0.2, 0.15], r: [-0.2, -0.15] };
const spinB = { at: [0, 0.86, 0], body: [15, 0, 0], bend: [20, 0, 0], neck: [0, -60, 0], L: TUCK, R: TUCK, l: d([0.1, -1, 0]), r: c(0.05, -0.4, 0.25) };

export const STRIKES = {
  // ---- close, light ----
  jab: blow('handL', 'head', 'snapBack',
    P(G, { at: [0, 0.8, -0.03], L: c(-0.08, -0.12, 0.26) }),
    { at: [0, 0.8, 0.02], body: [6, -32, 0], bend: [10, -18, 0], L: [0.02, 1.52, 0.66], pL: [0, -1, 0], R: CHIN, ...DEEP },
    { L: [0.02, 1.52, 0.62] }, { lead: 0.16, hold: 0.14, end: 0.5, rest: G }),
  cross: blow('handR', 'head', 'snapBack', crossWind, crossHit, { bend: [12, 42, 0], at: [0, 0.79, 0.04], R: [-0.02, 1.52, 0.72] }, { hold: 0.16, end: 0.55 }),
  hook: blow('handR', 'head', 'snapSide', hookWind, hookHit, hookThru, { hold: 0.16, end: 0.55 }),
  bodyBlow: blow('handR', 'gut', 'fold', P(crossWind, { at: [0, 0.68, -0.04], bend: [20, -20, 0] }), gutHit, { at: [0, 0.67, 0.05], bend: [16, 42, 0], R: [-0.02, 1.08, 0.72] }, { hold: 0.16, end: 0.55 }),
  elbow: blow('elbowR', 'head', 'snapSide', hookWind, elbowHit, { body: [6, 48, 0], R: g([0.3, 0.45, 1], [0.9, 0, -0.5]) }, { hold: 0.16, end: 0.55 }),
  knee: blow('kneeR', 'gut', 'fold', kneeWind, kneeHit, { at: [0, 1.0, 0.14], r: g([0.05, 0.5, 1], [0, -0.9, -0.4]) }, { hold: 0.16, end: 0.55, contact: 0.62 }),
  backfist: blow('handR', 'head', 'snapSide~',
    { at: [0, 0.8, -0.05], body: [8, 50, 0], bend: [10, 45, 0], R: c(-0.4, 0.02, 0.15), eR: { c: [0, 0.2, 1] }, L: CHAMBER, l: [0.25, -0.3], r: [-0.2, 0.3] },
    { at: [0, 0.8, 0.02], body: [6, 40, 0], bend: [10, 25, 0], R: [0, 1.52, 0.66], eR: [0.3, -1, 0], L: CHAMBER, l: [0.26, -0.55], r: [-0.2, 0.4] },
    { body: [6, 25, 0], bend: [10, 10, 0], R: [-0.3, 1.5, 0.6] }, { hold: 0.16, end: 0.55, rest: mirror(S.settle) }),
  frontKick: blow('footR', 'gut', 'fold',
    { at: [0.04, 0.9, 0], body: [-5, 0, 0], bend: [12, 0, 0], r: g([0, 0.3, 1], [0, -0.8, -0.6]), l: [0.12, -0.05], L: GUARD, R: CHIN },
    { at: [0.04, 0.92, 0.06], body: [-18, 5, 0], bend: [14, 0, 0], r: [0, 1.15, 1.1], fr: -10, l: [0.12, -0.05], L: GUARD, R: c(0.15, -0.35, -0.1) },
    { r: [0, 1.18, 1.05] }, { hold: 0.14, end: 0.55, post: [[0.3, { at: [0.04, 0.9, 0], body: [-5, 0, 0], bend: [12, 0, 0], r: g([0, 0.2, 1], [0, -0.9, -0.4]), l: [0.12, -0.05], L: GUARD, R: CHIN }]] }),
  lowKick: blow('footR', 'legs', 'buckle',
    { at: [0.06, 0.86, 0], body: [0, 40, 0], lean: [-8, 0], bend: [12, -15, 0], r: g([-0.7, -0.4, 0.5], [-0.3, -0.8, -0.5]), l: [0.1, 0], L: GUARD, R: CHIN },
    { at: [0.06, 0.86, 0.02], body: [0, 80, 0], lean: [-18, 5], bend: [12, -35, 0], r: [0, 0.55, 1.0], kr: [0.5, 1, 0], l: [0.1, 0], L: GUARD, R: d([0.8, -0.6, -0.2]) },
    { body: [0, 95, 0], r: [0.25, 0.5, 0.9] }, { hold: 0.14, end: 0.55 }),

  // ---- closing in, light ----
  dashPunch: blow('handR', 'head', 'reel', leapWind, leapPunch, { at: [0, 0.92, -0.06], body: [22, 30, 0], bend: [12, 40, 0], R: [-0.02, 1.48, 0.78], l: [0.22, 0.35], r: [-0.24, -0.6] },
    { lead: 0.3, pre: [[-0.5, takeoff]], hold: 0.2, end: 0.6, hop: 0.35, air: true }),
  leapKick: blow('footR', 'chest', 'reel', flyWind, P(flyKick, { lean: [-45, 0], at: [0, 1.08, 0] }), { at: [0, 1.02, 0.02] },
    { lead: 0.3, pre: [[-0.5, takeoff]], hold: 0.16, end: 0.62, hop: 0.4, air: true, post: [[0.34, P(sideWind, { at: [0.04, 0.86, 0] })]] }),
  dashKnee: blow('kneeR', 'chest', 'fold',
    { at: [0, 1.05, 0], body: [15, 0, 0], bend: [10, 0, 0], L: REACH, R: REACH, l: KNEE_L, r: TRAIL_L, fist: 0.6 },
    P(kneeHit, { at: [0, 1.15, 0.1], l: TRAIL_L, r: g([0.05, 0.5, 1], [0, -0.9, -0.45]), L: [0.14, 1.5, 0.55], R: [-0.14, 1.5, 0.55] }),
    { at: [0, 1.12, 0.12] }, { lead: 0.3, pre: [[-0.5, takeoff]], hold: 0.16, end: 0.62, hop: 0.45, air: true, contact: 0.66 }),

  // ---- power, close ----
  roundhouse: blow('footR', 'head', 'snapSide', roundWind, roundHit, { body: [0, 118, 0], r: [0.4, 1.55, 0.85], lean: [-45, 0] },
    { fall: 'fallSpin', hold: 0.22, end: 0.7, lead: 0.24, post: [[0.42, P(roundWind, { body: [0, 90, 0], r: g([0.1, 0.1, 1], [0.1, -0.9, -0.4]) })]], tossAngle: 25 }),
  sideKick: blow('footR', 'chest', 'fold', sideWind, sideHit, { at: [0, 0.9, 0.1], lean: [-52, 0], r: [0, 1.28, 1.15] },
    { fall: 'fallFold', hold: 0.24, end: 0.7, lead: 0.24, post: [[0.42, sideWind]] }),
  spinKick: { limb: 'footR', aim: 'chest', react: 'fold', fall: 'fallFold', alt: true, keys: [
    [-0.34, spinA], [-0.2, spinB, { spin: -150, e: 'in' }], [-0.2, P(spinB, { body: [15, -150, 0] }), { spin: 0 }],
    [-0.08, { at: [0, 0.88, 0], body: [0, -150, 0], lean: [-25, 0], bend: [10, 30, 0], look: [0, -50, 0], r: g([0, 0.2, 1], [0, -0.7, -0.7]), l: [0.05, -0.05], L: TUCK, R: TUCK }, 'lin'],
    [0, backHit, 'in'],
    [0.1, P(backHit, { at: [0, 0.88, 0.1], lean: [-50, 0], r: [0, 1.28, 1.2] }), 'snap'],
    [0.26, P(backHit, { at: [0, 0.87, 0.1], lean: [-50, 0], r: [0, 1.25, 1.2] }), 'lin'],
    [0.46, P(spinB, { at: [0, 0.8, 0], body: [15, -250, 0] })], [0.72, S.settle]] },
  hookKick: { limb: 'footR', aim: 'head', react: 'snapSide~', fall: 'fallSpin~', alt: true, tossAngle: -25, keys: [
    [-0.34, spinA], [-0.18, spinB, { spin: -140, e: 'in' }], [-0.18, P(spinB, { body: [15, -140, 0] }), { spin: 0 }],
    [-0.07, { at: [0, 0.9, 0], body: [0, -160, 0], lean: [-35, 0], bend: [5, 30, 0], look: [0, -40, 0], r: [0.6, 1.4, 0.7], kr: [0, -1, 0], l: [0.06, -0.05], L: TUCK, R: OUT }, 'lin'],
    [0, P(backHit, { body: [0, -200, 0], lean: [-48, 0], r: [0, 1.55, 0.95], look: [0, 40, 0], bend: [5, -30, 0], yl: 160 }), 'lin'],
    [0.1, P(backHit, { body: [0, -230, 0], lean: [-45, 0], r: [-0.5, 1.5, 0.8], look: [0, 30, 0], bend: [5, -20, 0], yl: 130 }), 'snap'],
    [0.24, P(backHit, { body: [0, -235, 0], lean: [-43, 0], r: [-0.55, 1.45, 0.78], look: [0, 30, 0], bend: [5, -20, 0], yl: 130 }), 'lin'],
    [0.7, S.settle]] },
  spinBackfist: { limb: 'handR', aim: 'head', react: 'snapSide~', fall: 'fallSpin~', alt: true, tossAngle: -20, keys: [
    [-0.3, spinA], [-0.14, P(spinA, { at: [0, 0.78, 0], R: c(-0.3, 0, 0.25), neck: [0, -60, 0] }), { spin: -180, e: 'in' }],
    [-0.05, { at: [0, 0.78, 0], body: [8, 0, 0], bend: [10, 10, 0], R: d([0.5, 0.2, 0.8], [0.1, 0.2, 1]), L: CHAMBER, l: [0.25, 0.1], r: [-0.25, 0.1] }, { spin: -280, e: 'lin' }],
    [0, { at: [0, 0.78, 0.02], body: [8, 45, 0], bend: [10, 30, 0], R: [0, 1.52, 0.68], eR: [0.3, -1, 0], L: CHAMBER, l: [0.26, -0.55], r: [-0.2, 0.4] }, { spin: -360, e: 'lin' }],
    [0.1, { at: [0, 0.76, 0.04], body: [10, 15, 0], bend: [12, 0, 0], R: [-0.45, 1.48, 0.55], L: CHAMBER, l: [0.26, -0.55], r: [-0.2, 0.4] }, 'snap'],
    [0.24, { at: [0, 0.75, 0.04], body: [10, 10, 0], bend: [12, -5, 0], R: [-0.5, 1.45, 0.5], L: CHAMBER, l: [0.26, -0.55], r: [-0.2, 0.4] }, 'lin'],
    [0.7, mirror(S.settle)]] },
  palm: blow('handR', 'chest', 'fold', palmWind, palmHit, { at: [0, 0.7, 0.1], bend: [14, 46, 0], R: [-0.02, 1.32, 0.82] }, { fall: 'fallFold', hold: 0.26, end: 0.72, lead: 0.24 }),
  haymaker: blow('handR', 'head', 'snapSide', P(S.cock, { at: [-0.05, 0.74, -0.12] }), P(hookHit, { at: [0.04, 0.76, -0.02], bend: [14, 45, 0], R: [0.02, 1.5, 0.62] }),
    { at: [0.08, 0.7, 0.04], body: [12, 55, 0], bend: [20, 60, 0], R: [0.5, 1.4, 0.4], L: BACK }, { fall: 'fallSpin', hold: 0.24, end: 0.72, lead: 0.26, tossAngle: 20 }),
  uppercut: blow('handR', 'head', 'lift', upperWind, upperHit, upperThru, { fall: 'fallUp', hold: 0.22, end: 0.7, lead: 0.24, contact: 0.68 }),
  hammer: blow('both', 'head', 'crush', hammerWind, hammerHit, { at: [0, 0.64, 0.06], body: [20, 0, 0], bend: [40, 0, 0], L: [0.04, 0.85, 0.66], R: [-0.04, 0.85, 0.66] },
    { fall: 'fallDown', hold: 0.26, end: 0.72, lead: 0.26, alt: false }),
  axeKick: { limb: 'footR', aim: 'head', react: 'crush', fall: 'fallDown', alt: true, keys: [
    [-0.3, { at: [0.05, 0.92, 0], body: [-10, 0, 0], bend: [10, 0, 0], r: g([-0.5, 0.6, 0.6]), l: [0.1, 0], L: OUT, R: OUT }],
    [-0.12, { at: [0.05, 0.94, -0.02], body: [-25, 0, 0], bend: [15, 0, 0], r: g([-0.1, 1, 0.5]), l: [0.1, 0], L: OUT, R: BACK }],
    [0, { at: [0.05, 0.92, 0.02], body: [-12, 0, 0], bend: [18, 0, 0], r: [0, 1.55, 0.9], fr: 0, l: [0.1, 0], L: OUT, R: BACK }, 'in'],
    [0.12, { at: [0.05, 0.84, 0.06], body: [8, 0, 0], bend: [25, 0, 0], r: [0, 0.5, 0.85], l: [0.1, 0], L: BACK, R: BACK }, 'out'],
    [0.28, { at: [0.02, 0.7, 0.1], body: [12, 0, 0], bend: [25, 0, 0], r: [-0.2, 0.55], l: [0.2, -0.4], L: BACK, R: c(0.1, -0.3, 0.3) }],
    [0.7, mirror(S.settle)]] },
  sweep: { limb: 'footR', aim: 'legs', react: 'buckle', fall: 'fallSweep', alt: true, contact: 0.95, keys: [
    [-0.26, { at: [0, 0.5, 0], body: [30, 20, 0], bend: [30, 10, 0], L: [0.3, 0.1, 0.35], R: c(0.2, -0.3, 0.1), l: [0.25, 0.1], r: [-0.5, -0.3], fist: 0.3 }],
    [-0.1, { at: [0, 0.4, 0], body: [35, 40, 0], bend: [30, 0, 0], L: [0.35, 0.1, 0.3], R: [0.1, 0.1, 0.45], l: [0.25, 0.1], r: [-0.85, 0.2, 0.2], fist: 0.3 }],
    [0, { at: [0, 0.4, 0.05], body: [35, 80, 0], bend: [30, -20, 0], L: [0.4, 0.1, 0.1], R: [0.25, 0.1, 0.4], l: [0.25, 0.1], r: [0, 0.25, 1.0], fist: 0.3 }, 'lin'],
    [0.14, { at: [0, 0.4, 0.05], body: [35, 120, 0], bend: [30, -40, 0], L: [0.4, 0.1, 0.0], R: [0.3, 0.1, 0.35], l: [0.25, 0.1], r: [0.6, 0.25, 0.75], fist: 0.3 }, 'out'],
    [0.3, { at: [0, 0.42, 0.05], body: [30, 110, 0], bend: [30, -40, 0], L: [0.4, 0.1, 0.0], R: [0.3, 0.15, 0.35], l: [0.25, 0.1], r: [0.5, 0.2, 0.7], fist: 0.3 }, 'lin'],
    [0.72, S.settle2]] },
  doublePalm: blow('both', 'chest', 'fold',
    { at: [0, 0.7, -0.1], body: [8, 0, 0], bend: [10, 0, 0], L: CHAMBER, R: CHAMBER, ...SQ, fist: 0 },
    { at: [0, 0.72, 0.06], body: [12, 0, 0], bend: [14, 0, 0], L: [0.1, 1.3, 0.7], R: [-0.1, 1.3, 0.7], pL: [0, -1, 0], pR: [0, -1, 0], wL: 70, wR: 70, ...DEEP, fist: 0 },
    { at: [0, 0.7, 0.14], L: [0.1, 1.32, 0.82], R: [-0.1, 1.32, 0.82] }, { fall: 'fallFold', hold: 0.26, end: 0.72, lead: 0.24, alt: false }),
  shoulder: blow('chest', 'chest', 'reel',
    { at: [0, 0.7, -0.1], body: [20, 40, 0], bend: [15, 20, 0], L: TUCK, R: TUCK, ...ST },
    { at: [0, 0.72, 0.3], body: [10, 70, 0], lean: [35, 0], bend: [10, 10, 0], L: TUCK, R: c(-0.25, -0.2, 0.2), l: [0.2, -0.45], r: [-0.1, 0.6] },
    { at: [0, 0.7, 0.4], lean: [40, 0] }, { fall: 'fallBack', hold: 0.22, end: 0.7, contact: 0.75 }),

  // ---- power, from range ----
  flyingKick: blow('footR', 'chest', 'fold', flyWind, flyKick, { at: [0, 1.12, 0.06], lean: [-66, 0] },
    { fall: 'fallFold', lead: 0.32, pre: [[-0.55, takeoff]], hold: 0.2, end: 0.72, hop: 0.5, air: true, rest: S.land, post: [[0.4, P(sideWind, { at: [0.04, 0.8, 0] })]] }),
  dropKick: blow('footR', 'chest', 'fold',
    { at: [0, 1.1, 0], body: [-50, 0, 0], bend: [30, 0, 0], l: KNEE_L, r: KNEE_L, L: OUT, R: OUT },
    { at: [0, 1.15, 0.05], body: [-72, 0, 0], bend: [30, 0, 0], l: [0.12, 1.3, 1.1], r: [-0.12, 1.3, 1.1], fl: -10, fr: -10, L: WIDE, R: WIDE },
    { at: [0, 1.1, 0.0], l: [0.12, 1.35, 1.1], r: [-0.12, 1.35, 1.1] },
    { fall: 'fallFold', lead: 0.3, pre: [[-0.55, takeoff]], hold: 0.16, end: 0.75, hop: 0.5, air: true, alt: false, rest: S.land,
      post: [[0.36, { at: [0, 0.8, -0.1], body: [-20, 0, 0], bend: [30, 0, 0], l: KNEE_L, r: KNEE_L, L: OUT, R: OUT }]] }),
  superman: blow('handR', 'head', 'snapBack', P(leapWind, { body: [45, -30, 0], at: [0, 1.15, -0.25] }), P(leapPunch, { at: [0, 1.15, -0.25], body: [50, 25, 0], R: [-0.02, 1.5, 0.75] }),
    { at: [0, 0.92, -0.08], body: [30, 35, 0], bend: [15, 45, 0], R: [0, 1.42, 0.82], l: [0.22, 0.35], r: [-0.24, -0.65] },
    { fall: 'fallBack', lead: 0.32, pre: [[-0.55, takeoff]], hold: 0.22, end: 0.72, hop: 0.5, air: true }),
  flyingKnee: blow('kneeR', 'head', 'snapBack',
    { at: [0, 1.15, 0], body: [20, 0, 0], bend: [10, 0, 0], L: REACH, R: REACH, l: KNEE_L, r: TRAIL_L, fist: 0.6 },
    { at: [0, 1.3, 0.1], body: [-20, 10, 0], bend: [20, 5, 0], r: g([0.05, 0.6, 1], [0, -0.9, -0.45]), l: TRAIL_L, L: [0.15, 1.6, 0.55], R: [-0.15, 1.6, 0.55], fist: 0.7 },
    { at: [0, 1.28, 0.14], body: [-24, 10, 0] }, { fall: 'fallBack', lead: 0.3, pre: [[-0.55, takeoff]], hold: 0.18, end: 0.72, hop: 0.6, air: true, contact: 0.68, rest: S.land }),
  tornadoKick: { limb: 'footR', aim: 'head', react: 'snapSide', fall: 'fallSpin', alt: true, hop: 0.5, air: true, tossAngle: 25, keys: [
    [-0.55, takeoff], [-0.36, { at: [0, 1.05, 0], body: [10, 0, 0], bend: [15, 0, 0], L: TUCK, R: TUCK, l: KNEE_L, r: TUCK_L }, { spin: -200 }],
    [-0.12, P(roundWind, { at: [0.05, 1.15, 0], l: TUCK_L }), { spin: 0, e: 'lin' }],
    [0, P(roundHit, { at: [0.04, 1.15, 0], r: [0, 1.6, 1.0], l: TUCK_L }), 'lin'],
    [0.1, P(roundHit, { at: [0.04, 1.12, 0], body: [0, 125, 0], r: [0.5, 1.55, 0.85], l: TUCK_L }), 'snap'],
    [0.22, P(roundHit, { at: [0.04, 1.08, 0], body: [0, 130, 0], r: [0.55, 1.5, 0.8], l: TUCK_L }), 'lin'],
    [0.45, P(S.land, { body: [18, 60, 0] })], [0.75, S.settle]] },
  diveHammer: blow('both', 'head', 'crush', P(hammerWind, { at: [0, 1.35, 0], L: [0.04, 2.4, -0.2], R: [-0.04, 2.4, -0.2], l: KNEE_L, r: TRAIL_L }),
    P(hammerHit, { at: [0, 1.1, 0.04], L: [0.04, 1.55, 0.68], R: [-0.04, 1.55, 0.68], l: SPLIT_F, r: SPLIT_B }),
    { at: [0, 0.62, 0.08], body: [22, 0, 0], bend: [42, 0, 0], L: [0.04, 0.6, 0.68], R: [-0.04, 0.6, 0.68], l: [0.3, 0.4], r: [-0.3, -0.5] },
    { fall: 'fallDown', lead: 0.3, pre: [[-0.55, takeoff]], hold: 0.26, end: 0.75, hop: 0.7, air: true, alt: false }),
  lariat: blow('elbowR', 'head', 'snapBack',
    { at: [0.1, 0.95, -0.1], body: [25, -40, 0], bend: [10, -30, 0], R: d([1, 0.1, -0.3], [1, 0.1, 0.1]), L: REACH, l: KNEE_L, r: TRAIL_L },
    { at: [0.3, 0.98, 0.1], body: [15, 20, 0], bend: [5, 20, 0], R: g([-0.8, 0.3, 0.6], [-0.9, 0.2, 0.4]), L: BACK, l: SPLIT_F, r: TRAIL_L },
    { at: [0.3, 0.78, 0.25], body: [15, 60, 0], bend: [15, 40, 0], R: g([-0.2, 0.1, 1], [0.3, 0, 1]), l: [0.45, -0.1], r: [0.15, 0.65] },
    { fall: 'fallBack', lead: 0.3, pre: [[-0.55, takeoff]], hold: 0.22, end: 0.72, hop: 0.3, air: true, contact: 0.62 }),

  // ---- in flight ----
  airCross: blow('handR', 'head', 'snapBack', up(P(crossWind, AIR_A)), P(crossHit, { at: [0, 0.97, -0.1], body: [20, 25, 0], l: TRAIL_L, r: SPLIT_F, R: [-0.02, 1.6, 0.68] }), { bend: [16, 44, 0] }, { air: true, rest: S.hover, end: 0.55 }),
  airHook: blow('handR', 'head', 'snapSide', up(P(hookWind, AIR_A)), up(P(hookHit, { body: [15, 35, 0], R: [0.02, 1.62, 0.6], ...AIR_B })), P(hookThru, { body: [15, 50, 0], R: [0.3, 1.6, 0.45] }), { air: true, rest: S.hover, end: 0.55, fall: 'fallSpin' }),
  airElbow: blow('elbowR', 'head', 'snapSide', up(P(hookWind, AIR_B)), up(P(elbowHit, { body: [15, 35, 0], l: TRAIL_L, r: KNEE_L })), { body: [15, 50, 0], R: g([0.3, 0.3, 1], [0.9, 0, -0.5]) }, { air: true, rest: S.hover, end: 0.55 }),
  airKnee: blow('kneeR', 'gut', 'fold', up(P(kneeWind, { ...AIR_A, L: REACH, R: REACH })), P(kneeHit, { l: TRAIL_L }), { at: [0, 1.02, 0.14] }, { air: true, rest: S.hover, end: 0.55, contact: 0.62 }),
  airRound: blow('footR', 'head', 'snapSide', up(P(roundWind, { l: TUCK_L })), P(roundHit, { at: [0.04, 1.0, 0], r: [0, 1.62, 0.95], l: TUCK_L }), { body: [0, 120, 0], r: [0.4, 1.6, 0.85] }, { air: true, rest: S.hover, fall: 'fallSpin', hold: 0.2, tossAngle: 25 }),
  airSide: blow('footR', 'chest', 'fold', up(P(sideWind, { l: TUCK_L })), P(sideHit, { at: [0, 1.0, 0.04], r: [0, 1.35, 1.1], l: TUCK_L }), { at: [0, 1.0, 0.1], r: [0, 1.38, 1.15] }, { air: true, rest: S.hover, fall: 'fallFold', hold: 0.22 }),
  airUpper: blow('handR', 'head', 'lift', up(P(upperWind, AIR_A), 0.85), P(upperHit, { l: HANG_L }), upperThru, { air: true, rest: S.hover, fall: 'fallUp', hold: 0.22, contact: 0.66 }),
  airHammer: blow('both', 'head', 'crush', P(hammerWind, { at: [0, 1.05, 0], L: [0.04, 2.1, -0.2], R: [-0.04, 2.1, -0.2], ...AIR_A }), P(hammerHit, { at: [0, 0.97, 0.02], L: [0.04, 1.6, 0.66], R: [-0.04, 1.6, 0.66], ...AIR_B }),
    { body: [25, 0, 0], bend: [40, 0, 0], L: [0.04, 1.05, 0.66], R: [-0.04, 1.05, 0.66] }, { air: true, rest: S.hover, fall: 'fallDown', hold: 0.24, alt: false }),
  airPalm: blow('handR', 'chest', 'fold', up(P(palmWind, AIR_A)), P(palmHit, { at: [0, 0.97, -0.08], body: [20, 30, 0], R: [-0.02, 1.42, 0.7], l: TRAIL_L, r: SPLIT_F }), { at: [0, 0.97, 0.0], R: [-0.02, 1.44, 0.8] }, { air: true, rest: S.hover, fall: 'fallFold', hold: 0.24 }),
  airDash: blow('handR', 'head', 'reel', P(leapWind, { at: [0, 0.97, -0.3], body: [60, -30, 0] }), P(leapPunch, { at: [0, 0.97, -0.3], body: [55, 25, 0], R: [-0.02, 1.4, 0.75] }), { body: [40, 30, 0] }, { air: true, rest: S.hover, fall: 'fallBack', lead: 0.3, hold: 0.2 }),
  airFlyKick: blow('footR', 'chest', 'fold', up(flyWind, 1.0), P(flyKick, { at: [0, 1.05, 0] }), { at: [0, 1.05, 0.06], lean: [-66, 0] }, { air: true, rest: S.hover, fall: 'fallFold', lead: 0.3, hold: 0.2 }),
  airFlipKick: { limb: 'footR', aim: 'head', react: 'lift', fall: 'fallUp', air: true, contact: 0.8, keys: [
    [-0.3, { at: [0, 0.9, 0], body: [30, 0, 0], bend: [30, 0, 0], l: TUCK_L, r: TUCK_L, L: BACK, R: BACK }],
    [-0.1, { at: [0, 1.0, 0], body: [-40, 0, 0], bend: [10, 0, 0], r: g([0, -0.3, 1]), l: TUCK_L, L: OUT, R: OUT }, 'in'],
    [0, { at: [0, 1.05, 0], body: [-80, 0, 0], bend: [10, 0, 0], r: g([0, 0.6, 1]), l: TUCK_L, L: OUT, R: OUT }, 'lin'],
    [0.14, { at: [0, 1.1, 0], body: [-80, 0, 0], bend: [15, 0, 0], r: d([0.1, -0.8, 0.6]), l: TUCK_L, L: OUT, R: OUT }, { flip: -60, e: 'out' }],
    [0.4, { at: [0, 1.05, 0], body: [-80, 0, 0], bend: [30, 0, 0], l: TUCK_L, r: TUCK_L, L: TUCK, R: TUCK }, { flip: -200, e: 'lin' }],
    [0.62, S.hover, { flip: -360, e: 'out' }]] },

  // ---- stun, beatdown and its enders ----
  stunSweep: { limb: 'handR', aim: 'head', react: 'dazed', contact: 1.05, alt: true, keys: [
    [-0.22, { at: [0, 0.74, -0.05], body: [10, -50, 0], bend: [15, -35, 0], R: d([0.8, 0, -0.6], [0.7, 0.1, -0.7]), L: REACH, l: [0.25, 0.4], r: [-0.35, -0.35], fist: 0.2 }],
    [-0.07, { at: [0, 0.74, 0.05], body: [10, -10, 0], bend: [15, -10, 0], R: d([0.8, 0.2, 0.6]), L: CHAMBER, ...DEEP, fist: 0.2 }, 'in'],
    [0, { at: [0, 0.74, 0.12], body: [10, 30, 0], bend: [15, 30, 0], R: g([0, 0.3, 1]), L: BACK, ...DEEP, fist: 0.1 }, 'lin'],
    [0.12, { at: [0, 0.72, 0.14], body: [12, 60, 0], bend: [18, 45, 0], R: g([0.9, 0.3, 0.4]), L: BACK, ...DEEP, fist: 0.1 }, 'snap'],
    [0.3, { at: [0, 0.71, 0.14], body: [12, 62, 0], bend: [18, 47, 0], R: g([0.92, 0.25, 0.35]), L: BACK, ...DEEP, fist: 0.2 }, 'lin'],
    [0.65, G]] },
  stunPalm: blow('both', 'chest', 'dazed',
    { at: [0, 0.74, -0.08], body: [8, 0, 0], bend: [10, 0, 0], L: CHAMBER, R: CHAMBER, ...SQ, fist: 0 },
    { at: [0, 0.74, 0.12], body: [10, 0, 0], bend: [12, 0, 0], L: [0.18, 1.4, 0.8], R: [-0.18, 1.4, 0.8], pL: [0, -1, 0], pR: [0, -1, 0], wL: 75, wR: 75, ...DEEP, fist: 0 },
    { L: [0.25, 1.45, 0.85], R: [-0.25, 1.45, 0.85] }, { contact: 1.0, hold: 0.25, end: 0.62, rest: G, alt: false }),
  pummel: blow('handR', 'head', 'jolt', { at: [0, 0.8, -0.04], body: [8, -20, 0], bend: [10, -20, 0], R: c(0.05, -0.15, 0.05), L: [0.1, 1.35, 0.55], l: [0.22, 0.32], r: [-0.26, -0.45], fist: [0.8, 1] },
    { at: [0, 0.8, 0.0], body: [8, 20, 0], bend: [10, 30, 0], R: [-0.02, 1.5, 0.6], L: [0.12, 1.32, 0.52], l: [0.22, 0.32], r: [-0.26, -0.45], fist: [0.8, 1] },
    { bend: [11, 34, 0], R: [-0.02, 1.5, 0.64] }, { lead: 0.1, hold: 0.1, end: 0.4, rest: G, alt: false, contact: 0.76 }),
  pummelHook: blow('handL', 'head', 'joltSide', { at: [0, 0.8, -0.04], body: [8, 25, 0], bend: [10, 25, 0], L: d([0.9, -0.1, 0], [0.2, 0.1, 1]), R: [0, 1.35, 0.5], l: [0.22, 0.32], r: [-0.26, -0.45] },
    { at: [0, 0.8, -0.02], body: [8, -25, 0], bend: [10, -40, 0], L: [-0.02, 1.5, 0.56], eL: [1, 0.4, 0.2], R: CHAMBER, l: [0.22, 0.32], r: [-0.26, -0.45] },
    { L: [-0.2, 1.5, 0.5] }, { lead: 0.1, hold: 0.1, end: 0.4, rest: G, alt: false, contact: 0.74 }),
  pummelGut: blow('handR', 'gut', 'joltGut', { at: [0, 0.76, -0.04], body: [10, -20, 0], bend: [14, -20, 0], R: CHAMBER, L: [0.12, 1.35, 0.55], l: [0.22, 0.32], r: [-0.26, -0.45] },
    { at: [0, 0.74, 0.0], body: [10, 20, 0], bend: [14, 32, 0], R: [-0.02, 1.1, 0.58], L: [0.12, 1.3, 0.52], l: [0.22, 0.32], r: [-0.26, -0.45] },
    { bend: [15, 36, 0], R: [-0.02, 1.1, 0.62] }, { lead: 0.1, hold: 0.1, end: 0.4, rest: G, alt: false, contact: 0.76 }),
  pummelElbow: blow('elbowL', 'head', 'joltSide', { at: [0, 0.8, -0.02], body: [8, 30, 0], bend: [10, 25, 0], L: d([0.9, 0.1, -0.2], [0, 0.2, 1]), R: CHIN, l: [0.22, 0.32], r: [-0.26, -0.45] },
    { at: [0, 0.8, 0.04], body: [8, -30, 0], bend: [8, -45, 0], L: g([0.2, 0.45, 1], [-0.6, 0.05, -0.8]), R: CHAMBER, l: [0.22, 0.32], r: [-0.26, -0.45] },
    { L: g([-0.2, 0.45, 1], [-0.9, 0, -0.5]) }, { lead: 0.1, hold: 0.1, end: 0.4, rest: G, alt: false, contact: 0.72 }),
  enderUpper: blow('handR', 'head', 'lift', P(upperWind, { at: [-0.08, 0.55, 0] }), P(upperHit, { at: [0.06, 1.02, 0.04], l: HANG_L }), { at: [0.06, 1.3, 0.06], R: [0, 2.2, 0.45], L: BACK },
    { fall: 'fallUp', lead: 0.3, hold: 0.3, end: 0.85, contact: 0.68, rest: S.land, alt: false }),
  enderKick: blow('footR', 'chest', 'fold', P(sideWind, { at: [0.04, 0.95, -0.1] }), P(sideHit, { at: [0, 1.0, 0.0], lean: [-58, 0], r: [0, 1.25, 1.0], l: TUCK_L }), { at: [0, 0.98, 0.1], lean: [-62, 0], r: [0, 1.3, 1.15] },
    { fall: 'fallFold', lead: 0.28, hold: 0.3, end: 0.85, rest: S.land, alt: false, post: [[0.5, sideWind]] }),
  enderHook: blow('handR', 'head', 'snapSide', P(S.cock, { at: [-0.08, 0.7, -0.14], body: [0, -55, 0] }), P(hookHit, { at: [0.05, 0.78, 0.0], R: [0.02, 1.5, 0.62] }),
    { at: [0.1, 0.68, 0.06], body: [14, 60, 0], bend: [20, 60, 0], R: [0.55, 1.4, 0.4], L: BACK }, { fall: 'fallSpin', lead: 0.3, hold: 0.3, end: 0.85, alt: false }),

  // ---- on a fallen foe ----
  groundPound: blow('handR', 'chest', 'crush', { at: [0, 1.0, 0], body: [10, -30, 0], bend: [0, -25, 0], R: c(0.2, 0.35, -0.1), L: d([0.2, -0.5, 0.8]), l: KNEE_L, r: TRAIL_L },
    { at: [0, 0.5, 0.1], body: [35, 20, 0], bend: [35, 25, 0], look: [50, 0, 0], R: [0, 0.3, 0.7], L: BACK, l: [0.3, 0.3], r: [-0.25, -0.5] },
    { at: [0, 0.46, 0.12], R: [0, 0.25, 0.72] }, { lead: 0.26, hold: 0.28, end: 0.75, contact: 0.7, rest: S.land }),
  stomp: blow('footR', 'chest', 'crush', { at: [0.05, 0.95, 0], body: [-8, 0, 0], bend: [10, 0, 0], look: [40, 0, 0], r: g([0, 0.5, 1], [0, -1, 0.2]), l: [0.12, 0], L: OUT, R: OUT },
    { at: [0.03, 0.85, 0.08], body: [5, 0, 0], bend: [18, 0, 0], look: [50, 0, 0], r: [-0.05, 0.3, 0.6], fr: 0, l: [0.12, 0], L: OUT, R: BACK },
    { at: [0.03, 0.8, 0.1] }, { lead: 0.24, hold: 0.25, end: 0.7, contact: 0.62 }),

  // ---- opponents' swings: big, readable wind-ups ----
  thugSwing: blow('handR', 'head', 'snapSide', S.cock, P(hookHit, { R: [0.02, 1.5, 0.64] }), { body: [12, 55, 0], bend: [20, 55, 0], R: [0.5, 1.4, 0.4] }, { lead: 0.14, hold: 0.2, end: 0.6, rest: S.thug }),
  thugJab: blow('handR', 'head', 'snapBack', P(crossWind, { at: [0, 0.8, -0.1], R: COCK, eR: { c: [0.6, -0.4, -1] }, L: REACH }), crossHit, { bend: [18, 45, 0] }, { lead: 0.14, hold: 0.2, end: 0.6, rest: S.thug }),
  thugKick: blow('footR', 'chest', 'fold', roundWind, P(roundHit, { lean: [-30, 5], r: [0, 1.3, 1.0] }), { body: [0, 118, 0], r: [0.4, 1.25, 0.9] }, { lead: 0.16, hold: 0.2, end: 0.65, rest: S.thug }),
  thugSmash: blow('both', 'head', 'crush', hammerWind, hammerHit, { at: [0, 0.62, 0.06], body: [20, 0, 0], bend: [40, 0, 0], L: [0.04, 0.7, 0.66], R: [-0.04, 0.7, 0.66] }, { lead: 0.16, hold: 0.3, end: 0.8, rest: S.brute, alt: false }),
};

// ---- reactions: the victim faces the attacker (+z) ----
const V = S.thug;
const hitR = (peak, mid, end = 0.6, rest = V) => ({ keys: [[0, P(V, { at: [0, 0.82, 0] })], [0.09, { fist: 0.4, ...peak }, 'out'], [0.28, { fist: 0.4, ...peak, ...mid }, 'out'], [end, rest]] });
const jolt = (peak, mid) => ({ keys: [[0, S.daze], [0.07, { fist: 0.3, l: [0.22, 0.15], r: [-0.22, -0.12], ...peak }, 'out'], [0.3, { fist: 0.3, ...S.daze, ...mid }, 'out']] });
const snapBack = { at: [0, 0.86, -0.1], body: [-10, -8, 0], bend: [-28, 8, 0], neck: [-40, 10, 0], L: FLAIL, R: d([0.6, -0.4, 0.7], [0.4, 0.2, 0.9]), l: [0.25, 0.25], r: [-0.28, -0.4] };
// A right hook travels toward the attacker's left, which is the victim's right (-x): the victim turns right.
const snapSide = { at: [-0.06, 0.84, -0.06], body: [-6, -25, 0], lean: [-6, -12], bend: [-14, -45, 0], neck: [-15, -60, 15], L: d([0.5, -0.2, 0.85], [0.1, 0.2, 1]), R: d([0.8, -0.4, -0.4], [0.7, 0, 0.6]), l: [0.28, 0.2], r: [-0.32, -0.3] };
const fold = { at: [0, 0.76, -0.22], body: [18, 0, 0], bend: [48, 0, 0], neck: [10, 0, 0], L: c(-0.15, -0.35, 0.25), R: c(-0.18, -0.3, 0.28), l: [0.25, 0.1], r: [-0.25, -0.2] };
const reel = { at: [0, 0.86, -0.15], body: [-16, 0, 0], bend: [-18, 0, 0], neck: [-15, 0, 0], L: FLAIL, R: d([0.8, 0.3, 0.4], [0.6, 0.6, 0.5]), l: [0.22, 0.3, 0.35], r: [-0.25, -0.45], fl: 10 };

export const REACTIONS = {
  snapBack: hitR(snapBack, { at: [0, 0.8, -0.12], bend: [-8, 5, 0], neck: [5, 5, 0], L: LOW, R: LOW }),
  snapSide: hitR(snapSide, { at: [-0.05, 0.8, -0.08], bend: [5, -25, 0], neck: [10, -30, 5], L: LOW, R: LOW }),
  fold: hitR(fold, { at: [0, 0.74, -0.2], bend: [40, 0, 0], neck: [0, 0, 0] }, 0.7),
  reel: hitR(reel, { at: [0, 0.78, -0.15], body: [5, -10, 0], bend: [15, 0, 0], neck: [0, 0, 0], l: [0.25, 0.1], fl: undefined, L: LOW, R: OPEN }, 0.7),
  buckle: hitR({ at: [-0.08, 0.7, -0.05], body: [10, -20, 0], lean: [5, -12], bend: [20, -15, 0], neck: [10, 0, 0], L: OUT, R: LOW, l: [0.1, 0.1], r: [-0.3, -0.2] }, { at: [-0.05, 0.74, -0.05] }),
  lift: hitR({ at: [0, 1.02, -0.08], body: [-14, 0, 0], bend: [-30, 0, 0], neck: [-45, 0, 0], L: d([0.6, -0.7, 0.4], [0.5, -0.6, 0.6]), R: d([0.6, -0.7, 0.4], [0.5, -0.6, 0.6]), l: HANG_L, r: STRAIGHT_L },
    { at: [0, 0.78, -0.12], body: [5, 0, 0], bend: [15, 0, 0], neck: [10, 0, 0], l: [0.25, 0.15], r: [-0.25, -0.3] }, 0.7),
  crush: hitR({ at: [0, 0.6, -0.05], body: [20, 0, 0], bend: [40, 0, 0], neck: [30, 0, 0], L: d([0.6, 0.2, 0.7], [0.4, 0.5, 0.7]), R: d([0.6, 0.2, 0.7], [0.4, 0.5, 0.7]), l: [0.3, 0.2], r: [-0.3, -0.2] }, { at: [0, 0.62, -0.05], bend: [32, 0, 0] }, 0.7),
  dazed: { keys: [[0, V], [0.08, { ...snapBack, L: c(-0.1, 0.15, 0.2), R: c(-0.1, 0.18, 0.2), fist: 0.3 }, 'snap'], [0.3, { at: [0.06, 0.8, -0.1], body: [-4, 15, -8], bend: [5, 15, -10], neck: [-10, 25, -15], L: c(-0.1, 0.18, 0.18), R: c(-0.12, 0.2, 0.16), l: [0.22, 0.15], r: [-0.22, -0.12], fist: 0.3 }], [0.6, S.daze]] },
  jolt: jolt({ at: [0, 0.86, -0.1], body: [-8, 0, 0], bend: [-22, 10, 0], neck: [-38, 15, 0], L: d([0.5, -0.6, 0.6], [0.4, -0.2, 0.9]), R: d([0.5, -0.7, 0.5], [0.4, -0.3, 0.9]) }),
  joltSide: jolt({ at: [0.06, 0.84, -0.06], body: [-4, 20, 0], lean: [-4, 10], bend: [-10, 40, 0], neck: [-12, 55, -15], L: d([0.7, -0.6, -0.3], [0.6, -0.4, 0.5]), R: d([0.4, -0.5, 0.8], [0, -0.2, 1]) }),
  joltGut: jolt({ at: [0, 0.78, -0.18], body: [15, 0, 0], bend: [42, 0, 0], neck: [10, 0, 0], L: d([0.3, -0.6, 0.7], [0.1, -0.4, 0.9]), R: d([0.3, -0.6, 0.7], [0.1, -0.4, 0.9]) }),
  dazeLoop: { loop: true, keys: [[0, S.daze], [0.7, S.daze2], [1.4, S.daze]] },
  stumble: { keys: [[0, S.swing], [0.2, { at: [0, 0.7, 0.25], body: [30, 30, 0], bend: [30, 30, 0], neck: [10, -20, 0], R: g([0.4, -0.6, 0.7]), L: BACK, l: [0.25, 0.6], r: [-0.2, -0.4], fist: 0.6 }, 'out'],
    [0.45, { at: [0, 0.72, 0.15], body: [20, 10, 0], bend: [25, 10, 0], R: LOW, L: OUT, l: [0.28, 0.4], r: [-0.28, -0.3] }], [0.8, V]] },
};

// ---- knockdowns over the flight of a toss, 0..1 ----
const landBack = { at: [0, 0.16, 0], body: [-85, 0, 0], bend: [15, 0, 0], neck: [25, 0, 0], L: d([0.8, 0, 0.6], [0.7, 0.3, 0.6]), R: d([0.8, -0.2, 0.55], [0.7, 0, 0.7]), l: d([0.2, -0.8, 0.6], [0.15, -1, 0.1]), r: d([0.2, -0.9, 0.45], [0.15, -1, 0]), fist: 0.3 };
const landFront = { at: [0, 0.18, 0], body: [85, 0, 0], bend: [-5, 0, 0], neck: [-20, -30, 0], L: d([0.8, 0.4, 0.4], [0.3, 1, 0.1]), R: d([0.8, 0.1, 0.5], [0.4, 0.8, 0.2]), l: d([0.2, -1, -0.2], [0.15, -0.8, -0.6]), r: d([0.15, -1, -0.1], [0.1, -1, -0.3]), fist: 0.3 };
const fall = (keys, lie = 'lieBack') => ({ lie, keys: [...keys, [1, lie === 'lieBack' ? landBack : landFront, 'in']] });
export const FALLS = {
  fallBack: fall([[0, { ...snapBack, fist: 0.4 }], [0.2, { at: [0, 0.95, -0.1], body: [-35, 0, 0], bend: [-20, 0, 0], neck: [-30, 0, 0], L: FLAIL, R: FLAIL, l: d([0.2, -0.9, 0.4], [0.1, -1, 0]), r: HANG_L, fist: 0.3 }, 'snap'], [0.6, S.thrown]]),
  fallFold: fall([[0, { ...fold, fist: 0.4 }], [0.2, S.thrownFold, 'snap'], [0.65, P(S.thrown, { body: [-45, 0, 0], bend: [35, 0, 0], l: d([0.2, -0.6, 0.8], [0.1, -1, 0.3]), r: d([0.2, -0.7, 0.7], [0.1, -1, 0.2]) })]]),
  fallUp: fall([[0, { ...REACTIONS.lift.keys[1][1], fist: 0.4 }], [0.3, { at: [0, 1.25, -0.1], body: [-40, 0, 0], bend: [-25, 0, 0], neck: [-35, 0, 0], L: WIDE, R: WIDE, l: HANG_L, r: d([0.2, -1, 0.3], [0.1, -1, -0.2]), fist: 0.3 }, 'out'], [0.7, P(S.thrown, { at: [0, 0.95, 0], body: [-75, 0, 0] })]]),
  fallSpin: fall([[0, { ...snapSide, fist: 0.4 }], [0.25, { at: [0, 0.9, -0.1], body: [20, 0, 0], bend: [10, -20, 0], neck: [-10, -40, 0], L: WIDE, R: FLAIL, l: SPLIT_F, r: HANG_L, fist: 0.3 }, { spin: -110, e: 'out' }],
    [0.65, { at: [0, 0.7, 0], body: [55, 0, 0], bend: [0, 0, 0], neck: [-20, -20, 0], L: d([0.6, 0.5, 0.6], [0.4, 0.8, 0.5]), R: d([0.7, 0.2, 0.7], [0.5, 0.6, 0.6]), l: d([0.2, -1, -0.1], [0.1, -0.8, -0.6]), r: d([0.2, -1, 0.3], [0.1, -1, -0.3]), fist: 0.3 }, { spin: -180 }]], 'lieFront'),
  fallDown: fall([[0, { ...REACTIONS.crush.keys[1][1], fist: 0.4 }], [0.4, { at: [0, 0.45, -0.1], body: [-20, 0, 0], bend: [35, 0, 0], neck: [20, 0, 0], L: FLAIL, R: FLAIL, l: d([0.25, -0.3, 1], [0.15, -1, 0.2]), r: d([0.25, -0.4, 1], [0.15, -1, 0.1]), fist: 0.3 }, 'out']]),
  fallSweep: fall([[0, { at: [0, 0.8, 0], body: [-15, 0, 0], bend: [15, 0, 0], L: FLAIL, R: FLAIL, l: d([0.2, -0.7, 0.7]), r: d([0.2, -0.8, 0.6]), fist: 0.4 }],
    [0.45, { at: [0, 0.85, 0], body: [-80, 0, 0], bend: [15, 0, 0], neck: [20, 0, 0], L: FLAIL, R: WIDE, l: d([0.2, -0.7, 0.7]), r: d([0.2, -0.85, 0.5]), fist: 0.3 }, 'out']]),
};
// Settling after the landing, and getting back up.
const bounce = (land, lie) => ({ keys: [[0, land], [0.1, P(land, { at: [0, 0.22, 0] }), 'out'], [0.24, S[lie], 'in'], [0.5, S[lie]]] });
FALLS.restBack = bounce(landBack, 'lieBack');
FALLS.restFront = bounce(landFront, 'lieFront');
FALLS.restFront.keys.forEach(k => { k[2] = { e: k[2], spin: 180 }; });
FALLS.riseBack = { keys: [[0, S.lieBack], [0.35, { at: [0, 0.2, -0.05], body: [-30, 0, 0], bend: [35, 0, 0], neck: [0, 0, 0], L: [0.3, 0.08, -0.3], R: [ -0.3, 0.08, -0.3], l: [0.2, 0.4], r: [-0.2, 0.5], fist: 0.3 }],
  [0.7, { at: [0, 0.5, 0], body: [20, 0, 0], bend: [30, 0, 0], L: c(0, -0.4, 0.3), R: [-0.25, 0.1, 0.3], l: [0.25, 0.3], r: [-0.2, 0.12, -0.4], fr: 50 }], [1, V]] };
FALLS.riseFront = { keys: [[0, S.lieFront, { spin: 180 }], [0.35, { at: [0, 0.4, 0], body: [70, 0, 0], bend: [10, 0, 0], neck: [-20, 0, 0], L: [0.28, 0.08, 0.4], R: [-0.28, 0.08, 0.4], l: [0.15, 0.1, -0.4], r: [-0.15, 0.1, -0.45], kl: [0, -1, 0.5], kr: [0, -1, 0.5], fl: 60, fr: 60, fist: 0.3 }],
  [0.7, { at: [0, 0.55, 0], body: [20, 0, 0], bend: [30, 0, 0], L: c(0, -0.4, 0.3), R: c(0.1, -0.4, 0.2), l: [0.25, 0.3], r: [-0.25, -0.3] }, { spin: 90 }], [1, V, { spin: 0 }]] };

// ---- vaults and rolls over 0..1 ----
const tuck = { at: [0, 0.95, 0], body: [0, 0, 0], bend: [40, 0, 0], neck: [25, 0, 0], l: c(0.08, -0.2, 0.25), r: c(0.08, -0.22, 0.25), L: c(-0.05, -0.35, 0.3), R: c(-0.05, -0.35, 0.3), fist: 0.5 };
const hands = { at: [0, 0.9, 0], body: [50, 0, 0], bend: [15, 0, 0], neck: [-30, 0, 0], L: [0.2, 0.7, 0.55], R: [-0.2, 0.7, 0.55], l: KNEE_L, r: TRAIL_L, fist: 0.3 };
const plant = { at: [0, 0.95, 0], body: [95, 0, 0], bend: [20, 0, 0], neck: [-20, 0, 0], L: [0.2, 0.4, 0.4], R: [-0.2, 0.4, 0.4], l: d([0.25, -0.8, 0.5], [0.1, -1, -0.3]), r: d([0.25, -0.9, 0.3], [0.1, -1, -0.4]), fist: 0.3 };
const over = { at: [0, 0.95, 0], body: [10, 0, 0], bend: [25, 0, 0], neck: [-10, 0, 0], L: d([0.2, 0.9, 0.4], [0.1, 1, 0.3]), R: d([0.2, 0.9, 0.4], [0.1, 1, 0.3]), l: d([0.35, -0.1, 1], [0.1, -1, -0.3]), r: d([0.35, -0.3, 1], [0.1, -1, -0.3]), fist: 0.4 };
const sideVault = { at: [0, 0.95, 0], body: [0, 0, 0], bend: [25, 0, 0], neck: [-15, 0, 0], R: d([1, 0.2, 0.1], [1, 0.2, 0.1]), L: d([0.9, -0.2, 0.3], [0.8, -0.3, 0.5]), l: d([0.1, -0.75, 0.65], [0.05, -1, 0.1]), r: d([0.0, -0.9, 0.45], [0.05, -1, 0.0]), fist: 0.4 };
export const MOTIONS = {
  // Vaults pass over the foe's head at 0.5. `hold` pins hands to their shoulders.
  vaultFlip: { hold: [0.22, 0.42], keys: [[0, takeoff], [0.2, hands, 'out'], [0.36, plant, 'lin'], [0.52, over, { flip: 170, e: 'lin' }], [0.7, tuck, { flip: 270, e: 'lin' }],
    [0.86, { at: [0, 0.9, 0], bend: [15, 0, 0], l: SPLIT_F, r: d([0.2, -1, 0.3], [0.1, -1, 0]), L: OUT, R: OUT }, { flip: 345, e: 'lin' }], [1, S.land, { flip: 360, e: 'out' }]] },
  vaultSide: { hold: [0.22, 0.5], keys: [[0, takeoff], [0.2, hands, 'out'],
    [0.36, P(plant, { body: [60, 0, 0], R: [-0.15, 0.45, 0.45], L: WIDE, l: d([0.5, -0.5, 0.7], [0.2, -1, 0.3]), r: d([-0.2, -0.6, 0.8], [0, -1, 0.3]) }), { tilt: -25 }],
    [0.52, sideVault, { tilt: -75, spin: -20, e: 'lin' }],
    [0.7, P(sideVault, { bend: [20, 0, 0], R: OUT, L: OUT }), { tilt: -35, spin: -10, e: 'lin' }],
    [0.86, { at: [0, 0.9, 0], body: [10, 0, 0], bend: [15, 0, 0], L: OUT, R: OUT, l: SPLIT_F, r: KNEE_L }, { tilt: 0, spin: 0 }], [1, S.land, 'out']] },
  roll: { keys: [[0, takeoff], [0.2, P(tuck, { at: [0, 0.56, 0] }), { flip: 60, e: 'out' }], [0.45, P(tuck, { at: [0, 0.52, 0] }), { flip: 180, e: 'lin' }], [0.7, P(tuck, { at: [0, 0.52, 0] }), { flip: 300, e: 'lin' }], [1, P(S.settle, { at: [0, 0.58, 0] }), { flip: 360, e: 'out' }]] },
  airRoll: { air: true, keys: [[0, S.hover], [0.25, tuck, { flip: 90 }], [0.7, tuck, { flip: 300, e: 'lin' }], [1, S.hover, { flip: 360, e: 'out' }]] },
};

// ---- paired moves. The pair frame has the attacker at the origin facing +z. ----
const hit = { hit: 1 };
const grab = { at: [0, 0.8, 0], body: [8, -10, 0], bend: [12, 5, 0], L: REACH, R: REACH, l: [0.22, 0.3], r: [-0.26, -0.4], fist: 0.7 };
const catchArm = { at: [0.05, 0.78, -0.05], body: [6, -30, 0], bend: [10, -10, 0], L: [0.08, 1.42, 0.4], R: CHAMBER, ...ST, fist: [0.7, 1] };
const held = { ...S.swing, fist: [0.5, 0.8] };
const clinched = { at: [0, 0.84, 0], body: [8, 0, 0], bend: [15, 0, 0], L: c(0, -0.15, 0.35), R: c(0, -0.15, 0.35), l: [0.22, 0.15], r: [-0.22, -0.25], fist: 0.5 };
const limp = (o2 = {}) => ({ at: [0, 0.95, 0], body: [0, 0, 0], bend: [15, 0, 0], neck: [10, 0, 0], L: OUT, R: OUT, l: HANG_L, r: d([0.15, -0.95, 0.3], [0.1, -1, -0.1]), fist: 0.3, ...o2 });
const F4 = (o2) => ({ fist: 0.4, ...o2 });
const approach = [-0.3, { at: [0, 0.85, 0], body: [30, 0, 0], bend: [10, 0, 0], L: REACH, R: REACH, l: KNEE_L, r: TRAIL_L, fist: 0.4 }];
const slamDown = { at: [0, 0.55, 0.05], body: [30, 0, 0], bend: [35, 0, 0], look: [40, 0, 0], L: [0.15, 0.45, 0.65], R: [-0.15, 0.45, 0.65], l: [0.3, 0.3], r: [-0.3, -0.45], fist: 0.5 };
const throwThru = { at: [0, 0.62, 0.1], body: [35, 20, 0], bend: [35, 20, 0], look: [35, 0, 0], L: [0.2, 0.6, 0.7], R: [0, 0.55, 0.75], l: [0.3, 0.35], r: [-0.3, -0.4], fist: 0.6 };
const load = { at: [0, 0.62, 0], body: [20, 0, 0], bend: [20, 0, 0], L: c(-0.2, 0.05, 0.25), R: c(-0.15, 0.1, 0.25), ...SQ, fist: 0.8 };
const overBack = (pitch, o2 = {}) => limp({ body: [pitch, 0, 0], ...o2 });

export const PAIRS = {
  // ---- counters ----
  catchStrike: { dur: 0.6, release: 'toss', toss: 2.2, fall: 'fallFold', limb: 'handR',
    path: [[0, 0, 0, 0.95, 180], [0.2, 0.05, 0, 0.8, 190, hit], [0.4, 0.05, 0, 0.78, 185], [0.6, 0, 0.05, 0.95, 180]],
    grips: [['a', 'handL', 'handR', 0, 0.16]],
    a: [[-0.15, G], [0, catchArm, 'snap'], [0.12, P(catchArm, { body: [6, -40, 0], bend: [10, -25, 0], R: CHAMBER })],
      [0.2, P(gutHit, { at: [0, 0.72, 0.05], R: w(0.05, 1.1, 0.62), L: [0.3, 1.2, 0.1] }), 'in'],
      [0.4, P(palmWind, { at: [0, 0.72, -0.05], L: [0.3, 1.2, 0.15], fist: [0.7, 0] })],
      [0.6, P(palmHit, { at: [0, 0.74, 0.1], R: w(0, 1.3, 0.78) }), 'in'], [0.82, P(palmHit, { at: [0, 0.72, 0.12], R: [0, 1.32, 0.85] })], [1.2, S.settle]],
    v: [[0, held], [0.14, P(held, { body: [18, 30, 0], bend: [18, 30, 0] })], [0.26, F4(fold), 'snap'], [0.45, F4({ ...fold, bend: [35, 0, 0] })], [0.6, F4({ ...fold, at: [0, 0.82, -0.1], bend: [30, 0, 0] })]] },
  hipThrow: { dur: 0.8, release: 'down', lie: 'lieBack', limb: 'handR',
    path: [[0, 0, 0, 0.95, 180], [0.25, 0.05, 0, 0.42, 180, { a: [0, 0, 0.1, 150] }], [0.42, 0.1, 0.6, 0.2, 180], [0.6, 0.2, 0.75, -0.4, 180], [0.8, 0.25, 0, -1.25, 180]],
    grips: [['a', 'handL', 'handR', 0, 0.55], ['a', 'handR', 'upperArmR', 0.2, 0.65]],
    a: [[-0.15, G], [0, catchArm, 'snap'], [0.25, load], [0.42, P(load, { at: [0, 0.78, 0.02], body: [40, 0, 0], bend: [30, 0, 0] })], [0.62, throwThru, 'out'], [0.8, throwThru], [1.0, throwThru], [1.35, S.settle]],
    v: [[0, held], [0.25, P(held, { at: [0, 0.9, 0.05], body: [40, 10, 0], bend: [20, 10, 0], R: REACH, L: OUT, l: [0.2, 0.0], r: [-0.2, -0.3] })],
      [0.42, overBack(90, { l: d([0.15, -1, -0.1]), r: d([0.15, -0.95, 0.3]) }), 'lin'], [0.6, overBack(180, { bend: [20, 0, 0] }), 'lin'], [0.8, landBack, 'in']] },
  armDrag: { dur: 0.65, release: 'toss', toss: 2.2, fall: 'fallSpin', limb: 'handL',
    path: [[0, 0, 0, 0.95, 180], [0.25, 0.45, 0, 0.45, 200, { a: [-0.2, 0, 0.1, 60] }], [0.45, 0.5, 0, -0.1, 220, { a: [-0.15, 0, 0.15, 130], hit: 1 }], [0.65, 0.45, 0, -0.6, 200, { a: [-0.1, 0, 0.15, 150] }]],
    grips: [['a', 'handL', 'handR', 0, 0.4], ['a', 'handR', 'back', 0.3, 0.6]],
    a: [[-0.15, G], [0, catchArm, 'snap'], [0.25, { at: [0, 0.74, 0], body: [10, 30, 0], bend: [15, 30, 0], L: c(0.1, -0.2, 0.3), R: REACH, ...SQ, fist: 0.7 }],
      [0.45, { at: [0, 0.72, 0.05], body: [12, 20, 0], bend: [15, 25, 0], L: CHAMBER, R: REACH, ...DEEP, fist: 0.4 }],
      [0.65, P(palmHit, { R: [0, 1.25, 0.7] }), 'in'], [0.85, P(palmHit, { R: [0, 1.25, 0.75] })], [1.2, S.settle]],
    v: [[0, held], [0.25, P(held, { at: [0, 0.78, 0.15], body: [25, 20, 0], bend: [25, 25, 0], L: OUT })], [0.45, F4({ at: [0, 0.75, 0.2], body: [35, 10, 0], bend: [25, 10, 0], L: FLAIL, R: REACH, l: [0.2, 0.5], r: [-0.2, -0.4] })], [0.65, F4({ ...snapSide, body: [30, -20, 0] })]] },
  duckSweep: { dur: 0.7, release: 'down', lie: 'lieBack', limb: 'footR',
    path: [[0, 0, 0, 1.0, 180], [0.3, 0, 0, 0.95, 180, hit], [0.5, 0, 0.35, 1.05, 180], [0.7, 0, 0, 1.3, 180]],
    a: [[-0.15, G], [0, P(S.duck, { L: GUARD, R: CHIN, neck: undefined, fist: 1 }), 'snap'], ...STRIKES.sweep.keys.slice(1).map(([t, p, e]) => [t + 0.3, p, e])],
    v: [[0, held], [0.25, P(held, { body: [12, 50, 0], bend: [18, 50, 0], R: g([0.6, 0.1, 0.8]) })], [0.5, FALLS.fallSweep.keys[1][1], 'out'], [0.7, landBack, 'in']] },
  kneeCounter: { dur: 0.7, release: 'toss', toss: 2.0, fall: 'fallUp', limb: 'kneeR',
    path: [[0, 0, 0, 0.9, 180], [0.2, 0, 0, 0.72, 180, hit], [0.45, 0, 0, 0.75, 180], [0.7, 0, 0.1, 0.8, 180]],
    grips: [['a', 'handL', 'neck', 0.02, 0.4], ['a', 'handR', 'neck', 0.02, 0.3]],
    a: [[-0.15, G], [0, grab, 'snap'], [0.1, P(kneeWind, { L: REACH, R: REACH })], [0.2, P(kneeHit, { at: [0, 0.96, 0.12] }), 'in'], [0.45, upperWind], [0.7, upperHit, 'in'], [0.85, P(upperHit, upperThru), 'snap'], [1.0, P(upperHit, upperThru)], [1.35, S.settle]],
    v: [[0, held], [0.15, clinched], [0.27, F4(fold), 'snap'], [0.55, F4({ ...fold, bend: [35, 0, 0] })], [0.7, F4(REACTIONS.lift.keys[1][1]), 'in']] },
  clothesline: { dur: 0.6, release: 'down', lie: 'lieBack', limb: 'elbowR',
    path: [[0, -0.1, 0, 0.95, 180], [0.25, -0.25, 0, 0.6, 180, { a: [0.2, 0, 0.15, 0], hit: 1 }], [0.42, -0.25, 0.35, 0.65, 180], [0.6, -0.25, 0, 0.75, 180]],
    a: [[-0.15, G], [0, P(S.cock, { R: d([1, 0.1, -0.3], [1, 0.1, 0]) }), 'snap'], [0.25, { at: [0, 0.85, 0.1], body: [12, 20, 0], bend: [8, 20, 0], R: g([-0.9, 0.35, 0.5], [-0.9, 0.2, 0.5]), L: BACK, ...DEEP }, 'in'],
      [0.5, { at: [0, 0.62, 0.2], body: [25, 50, 0], bend: [30, 40, 0], R: g([-0.5, -0.8, 0.5]), L: BACK, ...DEEP }, 'out'], [0.8, { at: [0, 0.6, 0.2], body: [25, 50, 0], bend: [30, 40, 0], R: g([-0.5, -0.8, 0.5]), L: BACK, ...DEEP }], [1.15, S.settle]],
    v: [[0, held], [0.25, F4({ ...snapBack, at: [0, 0.85, 0] })], [0.42, P(S.thrown, { body: [-80, 0, 0], l: d([0.2, -0.8, 0.6]), r: d([0.2, -0.9, 0.4]) }), 'out'], [0.6, landBack, 'in']] },

  // ---- two at once: the second victim mirrors the first ----
  twinThrow: { dur: 0.75, release: 'toss', toss: 1.8, tossAngle: 90, count: 2, fall: 'fallBack', limb: 'both',
    path: [[0, 1.0, 0, 0.05, -90], [0.3, 0.78, 0, 0.05, -90], [0.55, 0.8, 0, 0.05, -90, hit], [0.75, 1.05, 0.1, 0.05, -90]],
    a: [[-0.15, G], [0, { at: [0, 0.75, 0], body: [10, 0, 0], bend: [15, 0, 0], L: TUCK, R: TUCK, ...SQ }, 'snap'],
      [0.35, { at: [0, 0.52, 0], body: [15, 0, 0], bend: [30, 0, 0], L: c(-0.35, -0.1, 0.25), R: c(-0.35, -0.15, 0.28), l: [0.45, 0.1], r: [-0.45, -0.05] }],
      [0.55, { at: [0, 0.72, 0], body: [5, 0, 0], bend: [0, 0, 0], L: [0.8, 1.3, 0.08], R: [-0.8, 1.3, 0.08], l: [0.45, 0.1], r: [-0.45, -0.05], fist: 0.2 }, 'in'],
      [0.75, { at: [0, 0.7, 0], body: [5, 0, 0], bend: [-5, 0, 0], L: [0.9, 1.35, 0.08], R: [-0.9, 1.35, 0.08], l: [0.45, 0.1], r: [-0.45, -0.05], fist: 0.2 }, 'out'],
      [1.0, { at: [0, 0.68, 0], body: [5, 0, 0], bend: [0, 0, 0], L: [0.9, 1.3, 0.08], R: [-0.9, 1.3, 0.08], l: [0.45, 0.1], r: [-0.45, -0.05], fist: 0.3 }], [1.35, S.settle2]],
    v: [[0, held], [0.3, P(held, { body: [20, 20, 0], bend: [25, 25, 0], R: [0, 1.2, 0.6] })], [0.55, F4({ ...snapBack, at: [0, 0.85, 0] })], [0.75, P(S.thrown, { body: [-35, 0, 0] }), 'out']] },
  twinFlip: { dur: 0.95, release: 'down', lie: 'lieBack', count: 2, limb: 'both',
    path: [[0, 0.95, 0, 0.2, -100], [0.3, 0.65, 0, 0.15, -90], [0.55, 0.15, 0.85, 0.35, -90, hit], [0.75, -0.6, 0.8, 0.35, -90], [0.95, -1.4, 0, 0.35, -90]],
    grips: [['a', 'handL', 'upperArmL', 0.15, 0.5], ['a', 'handR', 'upperArmR', 0.15, 0.5, 1]],
    a: [[-0.15, G], [0, { at: [0, 0.75, 0], body: [10, 0, 0], bend: [15, 0, 0], L: OUT, R: OUT, ...SQ, fist: 0.7 }, 'snap'],
      [0.3, { at: [0, 0.55, 0], body: [15, 0, 0], bend: [20, 0, 0], L: c(0.3, 0, 0.2), R: c(0.3, 0, 0.2), ...SQ, fist: 0.8 }],
      [0.55, { at: [0, 0.8, 0], body: [-5, 0, 0], bend: [-10, 0, 0], L: c(-0.1, 0.5, 0.1), R: c(-0.1, 0.5, 0.1), ...SQ, fist: 0.6 }, 'out'],
      [0.8, { at: [0, 0.6, 0], body: [15, 0, 0], bend: [25, 0, 0], L: d([1, -0.5, 0.2]), R: d([1, -0.5, 0.2]), l: [0.45, 0.1], r: [-0.45, -0.05], fist: 0.4 }], [1.15, S.settle2], [1.5, S.settle2]],
    v: [[0, held], [0.3, P(clinched, { body: [30, 0, 0] })], [0.55, overBack(110), 'lin'], [0.75, overBack(200), 'lin'], [0.95, landBack, 'in']] },
  twinClash: { dur: 0.8, release: 'toss', toss: 1.8, count: 2, fall: 'fallBack', limb: 'both',
    path: [[0, 0.9, 0, 0.3, -110], [0.3, 0.6, 0, 0.55, -100], [0.48, 0.28, 0, 0.7, -90, hit], [0.62, 0.4, 0, 0.7, -110], [0.8, 0.7, 0.05, 0.85, -130]],
    grips: [['a', 'handL', 'head', 0.2, 0.52], ['a', 'handR', 'head', 0.2, 0.52, 1]],
    a: [[-0.15, G], [0, { at: [0, 0.78, 0], body: [10, 0, 0], bend: [15, 0, 0], L: OUT, R: OUT, ...SQ, fist: 0.5 }, 'snap'], [0.3, P(grab, { body: [10, 0, 0], L: OUT, R: OUT, ...SQ })],
      [0.48, P(grab, { body: [12, 0, 0], ...SQ }), 'in'], [0.62, P(grab, { at: [0, 0.72, -0.05], body: [8, 0, 0], ...SQ })],
      [0.8, { at: [0, 0.72, 0.1], body: [15, 0, 0], bend: [15, 0, 0], L: [0.6, 1.3, 0.7], R: [-0.6, 1.3, 0.7], ...DEEP, fist: 0 }, 'in'], [1.0, { at: [0, 0.7, 0.1], body: [15, 0, 0], bend: [15, 0, 0], L: [0.62, 1.3, 0.72], R: [-0.62, 1.3, 0.72], ...DEEP, fist: 0 }], [1.35, S.settle]],
    v: [[0, held], [0.3, clinched], [0.48, P(clinched, { body: [25, 0, 0], bend: [20, 0, 0] }), 'in'], [0.6, F4(snapBack), 'snap'], [0.8, F4(reel)]] },

  // ---- throws from a strike ----
  shoulderThrow: { dur: 0.95, release: 'down', lie: 'lieBack', limb: 'handR',
    path: [[0, 0, 0, 0.75, 180], [0.2, 0, 0, 0.6, 180, hit], [0.4, 0.05, 0, 0.4, 180, { a: [0, 0, 0.1, 160] }], [0.58, 0.1, 0.7, 0.15, 180], [0.76, 0.15, 0.8, -0.45, 180], [0.95, 0.2, 0, -1.3, 180]],
    grips: [['a', 'handL', 'upperArmR', 0, 0.85], ['a', 'handR', 'neck', 0.35, 0.8]],
    a: [approach, [0, grab, 'out'], [0.2, P(gutHit, { R: w(0, 1.1, 0.45) }), 'in'], [0.4, load], [0.58, P(load, { at: [0, 0.82, 0.02], body: [40, 0, 0], bend: [30, 0, 0] })], [0.78, throwThru, 'out'], [1.15, throwThru], [1.5, S.settle]],
    v: [[0, clinched], [0.26, F4(fold), 'snap'], [0.4, F4({ ...fold, at: [0, 0.9, 0.05], body: [40, 0, 0], bend: [20, 0, 0], R: REACH })], [0.58, overBack(95), 'lin'], [0.76, overBack(185, { bend: [20, 0, 0] }), 'lin'], [0.95, landBack, 'in']] },

  // ---- takedowns ----
  bodySlam: { dur: 1.6, release: 'down', lie: 'lieFront', limb: 'handR', cam: 'low',
    path: [[0, 0, 0, 0.75, 180], [0.2, 0, 0, 0.68, 180, hit], [0.45, 0, 0, 0.6, 180, hit], [0.7, 0, 0.5, 0.45, 190], [0.95, 0, 1.15, 0.2, 200], [1.1, 0, 1.2, 0.25, 200], [1.28, 0, 0, 1.1, 215, hit], [1.6, 0, 0, 1.1, 215]],
    grips: [['a', 'handL', 'chest', 0.5, 1.25], ['a', 'handR', 'hips', 0.55, 1.25]],
    a: [approach, [0, grab, 'out'], [0.2, P(gutHit, { R: w(0, 1.1, 0.52) }), 'in'], [0.33, P(kneeWind, { L: REACH, R: REACH })], [0.45, P(kneeHit, { at: [0, 0.96, 0.1] }), 'in'],
      [0.65, { at: [0, 0.55, 0.1], body: [25, 0, 0], bend: [25, 0, 0], L: REACH, R: LOW, ...SQ, fist: 0.8 }],
      [0.95, { at: [0, 0.92, 0], body: [-8, 0, 0], bend: [-12, 0, 0], look: [-30, 0, 0], L: UP, R: UP, ...SQ, fist: 0.6 }, 'out'], [1.1, { at: [0, 0.94, 0], body: [-10, 0, 0], bend: [-15, 0, 0], look: [-30, 0, 0], L: UP, R: UP, ...SQ, fist: 0.6 }],
      [1.28, slamDown, 'in'], [1.42, { at: [0, 0.62, 0.05], body: [20, -20, 0], bend: [20, -25, 0], look: [40, 0, 0], R: c(0.2, 0.3, -0.1), L: [0.15, 0.45, 0.65], l: [0.3, 0.3], r: [-0.3, -0.45] }],
      [1.6, { at: [0, 0.5, 0.3], body: [35, 20, 0], bend: [35, 25, 0], look: [50, 0, 0], R: w(0.1, 0.3, 1.0), L: BACK, l: [0.3, 0.5], r: [-0.3, -0.3] }, 'in'],
      [1.9, { at: [0, 0.5, 0.3], body: [35, 20, 0], bend: [35, 25, 0], look: [50, 0, 0], R: [0.1, 0.3, 1.0], L: BACK, l: [0.3, 0.5], r: [-0.3, -0.3] }], [2.3, S.settle]],
    v: [[0, clinched], [0.26, F4(fold), 'snap'], [0.4, F4({ ...fold, bend: [35, 0, 0] })], [0.5, F4({ ...fold, bend: [55, 0, 0] }), 'snap'], [0.7, limp({ body: [60, 0, 0], bend: [30, 0, 0] })],
      [0.95, limp({ body: [90, 0, 0], bend: [-15, 0, 0], neck: [-30, 0, 0], L: d([0.7, 0.3, 0.6]), R: d([0.7, 0.3, 0.6]), l: d([0.2, -0.9, 0.4], [0.1, -0.8, 0.6]), r: d([0.2, -1, 0.2], [0.1, -0.8, 0.6]) })],
      [1.1, limp({ body: [90, 0, 0], bend: [-15, 0, 0], neck: [-30, 0, 0], L: d([0.7, 0.3, 0.6]), R: d([0.7, 0.3, 0.6]) })], [1.28, landFront, 'in'], [1.4, P(landFront, { at: [0, 0.24, 0] })], [1.55, S.lieFront], [1.6, landFront]] },
  comboBreaker: { dur: 1.5, release: 'toss', toss: 3.5, fall: 'fallFold', limb: 'footR', cam: 'low',
    path: [[0, 0, 0, 0.8, 180], [0.15, 0, 0, 0.78, 180, hit], [0.35, 0.05, 0, 0.8, 170, { ...hit, a: [0, 0, 0.05, 0] }], [0.55, 0, 0, 0.85, 185, { ...hit, a: [0, 0, 0.12, 0] }], [0.8, 0, 0.5, 1.0, 180, { ...hit, a: [0, 0, 0.2, 0] }],
      [1.05, 0, 0.75, 1.15, 180, { a: [0, 0.3, 0.2, 0] }], [1.3, 0, 0.7, 1.25, 180, { a: [0, 0.5, 0.25, 0] }], [1.5, 0, 0.6, 1.4, 180, { a: [0, 0.4, 0.35, 0] }]],
    a: [approach, [0, crossWind, 'out'], [0.15, crossHit, 'in'], [0.25, mirror(hookWind)], [0.35, mirror(hookHit), 'in'], [0.45, P(kneeWind, { L: REACH, R: REACH })], [0.55, kneeHit, 'in'], [0.68, upperWind], [0.8, upperHit, 'in'],
      [0.95, P(upperHit, upperThru), 'snap'], [1.25, up(flyWind, 0.9)], [1.5, P(flyKick, { at: [0, 0.95, 0], r: [0, 1.3, 1.1] }), 'in'], [1.75, P(flyKick, { at: [0, 0.95, 0.05], r: [0, 1.3, 1.15] })], [2.0, S.land], [2.3, S.settle]],
    v: [[0, S.brace], [0.15, S.brace], [0.21, F4(snapBack), 'snap'], [0.35, F4({ ...snapBack, bend: [-10, 0, 0] })], [0.41, mirror(F4(snapSide)), 'snap'], [0.55, F4({ ...snapSide, bend: [0, 0, 0] })], [0.61, F4(fold), 'snap'], [0.8, F4(fold)],
      [0.9, F4(REACTIONS.lift.keys[1][1]), 'snap'], [1.3, limp({ body: [-20, 0, 0], bend: [-15, 0, 0], neck: [-20, 0, 0] })], [1.5, S.thrownFold, 'in']] },
  suplex: { dur: 1.4, release: 'down', lie: 'lieBack', limb: 'both', cam: 'low',
    path: [[0, 0, 0, 0.7, 180], [0.25, 0, 0, 0.6, 180, hit], [0.5, 0, 0, 0.5, 180], [0.75, 0, 0.8, 0.15, 180], [0.95, 0, 1.0, -0.5, 180, { a: [0, 0, -0.2, 0] }], [1.15, 0, 0, -1.6, 180, { ...hit, a: [0, 0, -0.25, -150] }], [1.4, 0, 0, -1.6, 180, { a: [0, 0, -0.25, -180] }]],
    grips: [['a', 'handL', 'hips', 0.35, 0.95], ['a', 'handR', 'hips', 0.35, 0.95]],
    a: [approach, [0, grab, 'out'], [0.12, hookWind], [0.25, elbowHit, 'in'], [0.5, { at: [0, 0.6, 0.1], body: [20, 0, 0], bend: [20, 0, 0], L: REACH, R: REACH, ...SQ, fist: 0.8 }],
      [0.75, { at: [0, 0.9, -0.05], body: [-30, 0, 0], bend: [-25, 0, 0], neck: [-20, 0, 0], L: REACH, R: REACH, l: [0.3, 0.2], r: [-0.3, 0.2], fist: 0.8 }],
      [0.95, { at: [0, 0.8, -0.1], body: [-50, 0, 0], bend: [-25, 0, 0], neck: [-20, 0, 0], L: UP, R: UP, l: [0.3, 0.3], r: [-0.3, 0.3], fist: 0.6 }],
      [1.2, P(throwThru, { L: [0.25, 0.7, 0.7], R: [-0.1, 0.65, 0.75] }), 'out'], [1.6, throwThru], [2.0, S.settle]],
    v: [[0, clinched], [0.3, F4(snapSide), 'snap'], [0.5, F4({ ...fold, at: [0, 0.85, 0.05], body: [30, 0, 0], bend: [30, 0, 0], L: d([0.4, -0.8, 0.4]), R: d([0.4, -0.8, 0.4]) })],
      [0.75, overBack(80, { L: FLAIL, R: FLAIL }), 'lin'], [0.95, overBack(170, { L: FLAIL, R: FLAIL }), 'lin'], [1.15, landBack, 'in'], [1.27, P(landBack, { at: [0, 0.24, 0] })], [1.4, S.lieBack]] },
  airDriver: { dur: 1.4, release: 'toss', toss: 4, fall: 'fallDown', limb: 'both', air: true, cam: 'low',
    path: [[0, 0, 0, 0.8, 180], [0.2, 0, 0.1, 0.78, 180, hit], [0.45, 0, 0.8, 0.9, 180, { ...hit, a: [0, 0.4, 0.1, 0] }], [0.8, 0, 1.6, 1.1, 180, { a: [0, 1.9, 0.3, 0] }], [1.1, 0, 1.6, 1.2, 180, { ...hit, a: [0, 1.65, 0.25, 0] }], [1.4, 0, 1.4, 1.2, 180, { a: [0, 1.6, 0.4, 0] }]],
    a: [approach, [0, up(P(crossWind, AIR_A)), 'out'], [0.2, STRIKES.airCross.keys[1][1], 'in'], [0.33, STRIKES.airUpper.keys[0][1]], [0.45, STRIKES.airUpper.keys[1][1], 'in'], [0.8, STRIKES.airRound.keys[0][1]], [1.1, STRIKES.airRound.keys[1][1], 'in'],
      [1.25, STRIKES.airHammer.keys[0][1]], [1.4, STRIKES.airHammer.keys[1][1], 'in'], [1.55, STRIKES.airHammer.keys[2][1], 'snap'], [1.75, STRIKES.airHammer.keys[2][1]], [2.1, S.hover]],
    v: [[0, up(P(S.brace, AIR_A))], [0.26, F4({ ...snapBack, ...AIR_A, at: [0, 0.97, -0.1] }), 'snap'], [0.45, F4({ ...snapBack, ...AIR_A, at: [0, 0.97, -0.1], bend: [-10, 0, 0] })], [0.55, F4(REACTIONS.lift.keys[1][1]), 'snap'],
      [1.1, limp({ body: [-15, 0, 0] })], [1.18, limp({ body: [0, -60, 0], bend: [-10, -40, 0], neck: [-10, -50, 0] }), 'snap'], [1.4, limp({ body: [20, 0, 0], bend: [40, 0, 0], L: FLAIL, R: FLAIL }), 'in']] },
};
