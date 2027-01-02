// Putting hands where a held prop has to be. Moves describe the prop's place; these find the hand.
// In the right hand's frame the fingers run toward -X, the palm faces -Y and the thumb side is +Z.
import { clamp } from './math.js';

export const norm = v => { const l = Math.hypot(v[0], v[1], v[2]) || 1; return [v[0] / l, v[1] / l, v[2] / l]; };
export const cross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
export const add = (a, b, k = 1) => [a[0] + b[0] * k, a[1] + b[1] * k, a[2] + b[2] * k];
export const sub = (a, b) => [a[0] - b[0], a[1] - b[1], a[2] - b[2]];
export const dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
export const perp = (a, b) => norm(add(a, b, -dot(a, b)));
const mix = (a, b, t) => [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, a[2] + (b[2] - a[2]) * t];

/** Angle at which the fingers rise across the back of a page. */
export const PAGE_TILT = 0.75;

// radius, finger curl, centre x, centre y, thumb curl, thumb opposition, spread
const WRAPS = [
  [0.012, 0.82, -0.086, -0.03, 0.3, 0.7, 0.3],
  [0.02, 0.68, -0.088, -0.034, 0.3, 0.8, 0.4],
  [0.03, 0.5, -0.092, -0.044, 0.3, 1.0, 0.5],
  [0.04, 0.4, -0.094, -0.054, 0.6, 0.9, 0.8],
  [0.05, 0.32, -0.098, -0.064, 0.7, 1.0, 0.9],
  [0.06, 0.26, -0.102, -0.074, 0.7, 1.0, 0.9],
];
/** Fingers closed round a cylinder of radius r, and where its axis lies in the right hand. */
export function wrap(r) {
  let i = 0; while (i < WRAPS.length - 2 && WRAPS[i + 1][0] < r) i++;
  const a = WRAPS[i], b = WRAPS[i + 1], t = clamp((r - a[0]) / (b[0] - a[0]), 0, 1), v = a.map((x, j) => x + (b[j] - x) * t);
  const k = v[1];
  return { x: v[2], y: v[3], g: [v[4], k * 0.95, k, k * 1.04, Math.min(1, k * 1.1), v[6], v[5]] };
}

// Stand-ins so that moves still make sense with empty hands.
const NONE = {
  cup: { kind: 'cup', c: [-0.017, -0.024, 0], up: [0, 0, 1], fwd: [-1, 0, 0], r: 0.04, top: 0.05, g: 'glass' },
  club: { kind: 'club', c: [-0.01, 0, 0], up: norm([-0.3, 0, 1]), fwd: norm([-1, 0, -0.3]), r: 0.016, top: 0.5, g: 'grip' },
  sheet: { kind: 'sheet', c: [-0.07, 0, 0.1], up: [-Math.sin(PAGE_TILT), 0, Math.cos(PAGE_TILT)], fwd: [0, -1, 0], W: 0.21, L: 0.28, D: 0.01, top: 0.14, g: 'page' },
  phone: { kind: 'phone', c: [-0.011, -0.004, 0], up: norm([-0.25, 0, 1]), fwd: [0, -1, 0], ear: 0.08, depth: 0.02, g: 'phone' },
  pen: { kind: 'pen', c: [-0.043, -0.032, 0.03], up: norm([-0.7, -0.6, -0.4]), fwd: perp([0, 0, 1], norm([-0.7, -0.6, -0.4])), top: 0.04, g: 'nip' },
};
/** The held prop if it is of one of these kinds, else a stand-in for the first. */
export function heldAs(A, ...kinds) {
  const h = A?.held;
  return h && h.c && kinds.includes(h.kind) ? h : NONE[kinds[0]] || NONE.cup;
}
export const holding = (A, ...kinds) => !!(A?.held?.c && kinds.includes(A.held.kind));

/** Maps a vector in the hand's frame to model space, given where the prop's axes go. */
function frame(h, up, fwd) {
  const U = norm(up), F = perp(fwd, U), R = cross(U, F), r = cross(h.up, h.fwd);
  return v => { const a = dot(v, r), b = dot(v, h.up), c = dot(v, h.fwd); return [R[0] * a + U[0] * b + F[0] * c, R[1] * a + U[1] * b + F[1] * c, R[2] * a + U[2] * b + F[2] * c]; };
}
/** The grip point and hand directions that put the prop's hold point at `at` with its axes along up and fwd. */
export function solve(h, at, up, fwd) {
  const M = frame(h, up, fwd);
  return { to: sub(at, M(h.c)), f: M([-1, 0, 0]), p: M([0, -1, 0]) };
}
/** Moves the right hand so that the prop sits there. */
export function put(P, h, at, up, fwd, o = {}) {
  const s = solve(h, at, up, fwd);
  P.hand(1, s.to, { f: s.f, p: s.p, e: o.e || [-0.6, -1, -0.3], g: o.g || h.g, w: o.w ?? 1, soft: o.soft ?? 0.02 });
  return s;
}
/** The fwd axis for a prop held with axis `up` when the fingers should run roughly along `f`. */
export function fwdFor(h, up, f) {
  const U = norm(up), F = perp(f, U);
  // in the hand: express h.fwd in the frame (h.up, fingers)
  const hf = perp([-1, 0, 0], h.up), hs = cross(h.up, hf);
  return add(add([0, 0, 0], F, dot(h.fwd, hf)), cross(U, F), dot(h.fwd, hs));
}
/** put() with the fingers' general direction given instead of the prop's facing. */
export const grasp = (P, h, at, up, f, o) => put(P, h, at, up, fwdFor(h, up, f), o);
/** A point given in the prop's own axes (right, up, fwd) from its hold point. */
export function onProp(at, up, fwd, v) { const U = norm(up), F = perp(fwd, U), R = cross(U, F); return add(add(add(at, R, v[0]), U, v[1]), F, v[2]); }

/** Where the prop's hold point and axes are now. */
export function propNow(P, h) {
  const D = v => P.dir('handR', v[0], v[1], v[2]);
  return { at: add(P.grip(1), D(h.c)), up: D(h.up), fwd: D(h.fwd) };
}

/** A point before the chest that stays level however the torso leans. Offsets in reference metres from between the shoulders. */
export function before(P, x, y, z) {
  const c = P.C(0, 0, 0), r = P.reach;
  // heading of the body, from the chest's side axis so that leaning far back or forward keeps it
  const s = P.dir('upperChest', 1, 0, 0), l = Math.hypot(s[0], s[2]) || 1, sx = s[0] / l, sz = s[2] / l;
  const fx = -sz, fz = sx, fwd = z * r + P.deep * 0.8;
  return [c[0] + sx * x * r + fx * fwd, c[1] + y * r, c[2] + sz * x * r + fz * fwd];
}
/** Heading of the chest in the ground plane: [side, ahead]. */
export function heading(P) {
  const s = P.dir('upperChest', 1, 0, 0), l = Math.hypot(s[0], s[2]) || 1;
  return [[s[0] / l, 0, s[2] / l], [-s[2] / l, 0, s[0] / l]];
}
/** A direction given as (left, up, ahead) of the chest's heading. */
export const dirOf = (P, x, y, z) => { const [s, f] = heading(P); return [s[0] * x + f[0] * z, y, s[2] * x + f[2] * z]; };

// ------------------------------------------------------------ particular holds
export function cupHold(P, A, at, o = {}) {
  const h = heldAs(A, 'cup', 'small');
  return grasp(P, h, at, o.up || [0, 1, 0], o.f || dirOf(P, 0.55, 0, 1), { e: o.e || dirOf(P, -0.5, -1, -0.4), w: o.w });
}

/** A page centred at `at`, its face toward `face`, held in both hands (or the right alone). */
export function pageHold(P, A, at, face, o = {}) {
  const h = heldAs(A, 'sheet', 'small'), N = norm(face);
  let U = o.up || perp([0, 1, 0], N); U = perp(U, N);
  const R = cross(U, N), w = o.w ?? 1;
  put(P, h, at, U, N, { e: o.e || add(R, [0, -1.2, 0], 1), w });
  if (o.both === false || h.kind !== 'sheet' || h.W < 0.13) return;
  const ca = Math.cos(PAGE_TILT), sa = Math.sin(PAGE_TILT), f = add(add([0, 0, 0], R, ca), U, sa);
  const k = P.m.palm[0] / 0.0772, inset = Math.min(0.025, h.W * 0.25);
  const edge = add(add(at, R, -(h.W / 2 - inset)), U, -h.L * 0.15);
  const to = add(add(edge, f, -(0.12 * k - P.m.palm[0])), N, 0.028 * k + h.D / 2 + P.m.palm[1]);
  P.hand(0, to, { f, p: N, e: add(add([0, 0, 0], R, -1), [0, -1.2, 0]), g: h.g, w, soft: 0.02 });
}
/** Reading position: a page before the chest, turned to the eyes. */
export function readHold(P, A, x = 0, y = -0.2, z = 0.36, o = {}) {
  const at = before(P, x, y, z), eye = P.F('nasion', 0, 0, 0);
  pageHold(P, A, at, o.face || mix(norm(sub(eye, at)), dirOf(P, 0, 0, -1), o.upright ?? 0.45), o);
  return at;
}

/** A receiver with its earpiece on the right ear and its mouthpiece by the mouth. */
export function phoneHold(P, A, w = 1) {
  const h = heldAs(A, 'phone'), F = P.m.face, ex = Math.abs(F.ear[0]) + (P.m.hair?.side || 0) * 0.4, d = h.depth ?? 0.04;
  const ear = P.on('head', -ex - d, F.ear[1], F.ear[2] + 0.005);
  const mouth = P.on('head', -0.05 - d, F.mouth[1] - 0.05, F.mouth[2] + 0.01);
  const U = norm(sub(ear, mouth)), N = P.dir('head', 1, 0.2, -0.55);
  put(P, h, add(ear, U, -h.ear), U, N, { e: P.dir('head', -0.7, -1, 0.1), w });
  if (w > 0.5) P.pin = 'phone';
}

/** Both hands on a bar through `at` whose head points along `dir`; `blow` is the way it strikes. */
export function barHold(P, A, at, dir, blow, o = {}) {
  const h = heldAs(A, 'club'), U = norm(dir), F = perp(blow, U), w = o.w ?? 1;
  const s = put(P, h, at, U, F, { e: o.e || [-1, -0.5, 0], w, g: 'grip' });
  // the left hand closes below the right, knuckles the same way
  P.hand(0, add(at, U, -(o.gap ?? 0.1)), { f: s.f, p: cross(s.f, U), e: o.eL || [1, -0.5, 0], g: 'grip', w });
}
