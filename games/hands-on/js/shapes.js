// Collision/visual shapes for the props, in metres. The same fields drive the
// visible meshes and the grip solver, so fingers rest on what you see.
import { smin, smax, box, box2, capsule, cone, ellipsoid, cyl, extrude, len2, len3, clamp, mix, torus } from './sdf.js';

// ---------------------------------------------------------------- controller
// x right, y out of the face, -z toward the triggers.
export const PAD = {
  stick: [0.0255, 0.0095, 0.012],        // pivot of the right stick (mirror for left)
  stickTop: 0.0175,                     // cap surface above pivot
  stickTilt: 0.38,                      // radians at full deflection
  face: [0.053, 0.018, -0.016],         // centre of the face-button cluster
  faceGap: 0.0105,
  trig: [0.0505, 0.003, -0.034],        // trigger hinge
  trigTip: [0, -0.012, -0.0185],        // finger contact relative to hinge
  trigSwing: 0.30,
  bumper: [0.0505, 0.0105, -0.0445],
};

const smooth = (a, b, x) => { const t = clamp((x - a) / (b - a), 0, 1); return t * t * (3 - 2 * t); };

// Grip centreline (mm), right side.
const G0 = [54, -10], G1 = [66, 50];
const GD = [G1[0] - G0[0], G1[1] - G0[1]], GL2 = GD[0] * GD[0] + GD[1] * GD[1];

export function padTop(x, z) { // mm
  const ax = Math.abs(x), b = ax / 80;
  return 20 - 5 * b * b - 2.5 * smooth(-28, -48, z) - 1.0 * smooth(0, 25, z);
}

function padMM(x, y, z) {
  const ax = Math.abs(x);
  // ---- footprint of the whole shell in plan
  let foot = box2(ax, z + 15, 60, 31, 18);
  foot = smin(foot, len2(ax - 53, z + 17) - 26, 10);
  const t = clamp(((ax - G0[0]) * GD[0] + (z - G0[1]) * GD[1]) / GL2, 0, 1);
  const cx = G0[0] + GD[0] * t, cz = G0[1] + GD[1] * t;
  const rw = mix(22, 13.6, Math.pow(t, 0.8));
  const grip2 = len2(ax - cx, z - cz) - rw;
  foot = smin(foot, grip2, 16);
  foot = smin(foot, len2(ax - 25.5, z - 12) - 15.5, 8);
  foot = smin(foot, box2(ax, z - 8, 20, 12, 6), 6);

  // ---- vertical profile
  const gw = smooth(28, 48, ax);                 // how much this column belongs to a grip
  const tg = clamp((z - G0[1]) / GD[1], 0, 1.2) * gw;
  const drop = 20 * (tg * tg * 0.55 + tg * 0.45);
  const top = padTop(x, z) - drop;
  const thick = 27 + 9 * smooth(18, 46, ax) * (1 - 0.5 * smooth(10, 50, z)) - 2 * tg;
  const bot = top - thick;
  const mid = (top + bot) / 2, hh = thick / 2, yy = y - mid;
  // blend edge radius smoothly between top and bottom
  const rTop = mix(7, 12, clamp(tg * 1.6, 0, 1)), rBot = Math.min(hh, 15);
  const k = smooth(-6, 6, yy);
  const r = Math.min(mix(rBot, rTop, k), hh);
  let d = extrude(foot, yy, hh, r);
  // slight belly on the underside of the grips
  d = smin(d, ellipsoid(ax - 58, y + 12, z - 12, 13, 12, 26), 8);
  // trigger housings
  d = smin(d, ellipsoid(ax - 50.5, y + 7, z + 31, 14, 13, 16), 7);
  d = smax(d, -(z + 47 - 0.002 * ax * ax * 0.5), 6);
  // stick wells
  d = smax(d, -cyl(ax - 25.5, y - 24, z - 12, 12.4, 10, 1), 1.5);
  return d;
}
export const padSDF = (x, y, z) => padMM(x * 1000, y * 1000, z * 1000) / 1000;
export const PAD_BOUNDS = [[-0.088, -0.045, -0.052], [0.088, 0.026, 0.07]];

/** Collision field including sticks and triggers at rest. */
export function padCollide(x, y, z) {
  let d = padSDF(x, y, z);
  const ax = Math.abs(x);
  d = Math.min(d, cyl(ax - PAD.stick[0], y - (PAD.stick[1] + 0.009), z - PAD.stick[2], 0.0095, 0.0085, 0.002));
  d = Math.min(d, box(ax - PAD.trig[0], y - (PAD.trig[1] - 0.009), z - (PAD.trig[2] - 0.012), 0.0095, 0.011, 0.007, 0.004));
  return d;
}

// ---------------------------------------------------------------- mug
// Origin at the centre of the base; handle toward +x.
export const MUG = { r: 0.041, h: 0.098, wall: 0.004 };
export const MUG_HANDLE = [[0.038, 0.082], [0.058, 0.085], [0.073, 0.074], [0.076, 0.054], [0.072, 0.034], [0.058, 0.022], [0.038, 0.021]];
export function mugBodySDF(x, y, z) { return cyl(x, y - MUG.h / 2, z, MUG.r, MUG.h / 2, 0.004); }
export function mugHandleSDF(x, y, z) {
  let d = 1;
  for (let i = 0; i < MUG_HANDLE.length - 1; i++) {
    const a = MUG_HANDLE[i], b = MUG_HANDLE[i + 1];
    d = Math.min(d, capsule(x, y, z * 0.8, a[0], a[1], 0, b[0], b[1], 0, 0.0062));
  }
  return d;
}
export const mugSDF = (x, y, z) => Math.min(mugBodySDF(x, y, z), mugHandleSDF(x, y, z));

// ---------------------------------------------------------------- ball
export const BALL = { r: 0.034 };
export const ballSDF = (x, y, z) => len3(x, y, z) - BALL.r;

// ---------------------------------------------------------------- drawer pull
// A bar handle. Origin at the bar centre, bar along x, drawer front at z = -gap.
export const PULL = { half: 0.062, r: 0.0075, gap: 0.04, post: 0.054 };
export function pullSDF(x, y, z) {
  let d = capsule(x, y, z, -PULL.half, 0, 0, PULL.half, 0, 0, PULL.r);
  d = Math.min(d, capsule(Math.abs(x), y, z, PULL.post, 0, 0, PULL.post, 0, -PULL.gap, 0.0055));
  return Math.min(d, z + PULL.gap);
}
