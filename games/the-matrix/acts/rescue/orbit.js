// The rooftop bullet-time orbit. Combat runs the prompt, the time ramp and the clip; the camera path
// and the rounds are staged here, fitted to the arch that view/arch.js lays over `matrix_dodge`. Pure simulation code.
import { clamp, lerp, sub, dot, norm, madd, dist, local } from '../../core/util.js';
import { aspect, narrow, extent, fovFor, mark } from './framing.js';
import { TUNE as T } from './tuning.js';

// Points on the held arch (view/arch.js) on a 1.85 m body: [right, up, forward].
// `handUp` is the raised hand on his right late in the move; early on the left hand holds its mirror image.
export const POSE = {
  height: 1.85,
  hips: [0, 0.63, -0.1], chest: [0, 0.67, -0.41], head: [0.01, 0.51, -0.78],
  kneeL: [-0.32, 0.54, 0.3], kneeR: [0.36, 0.54, 0.28], footL: [-0.31, 0.12, 0.21], footR: [0.31, 0.15, 0.1],
  handLow: [-0.6, 0.4, -0.75], handUp: [0.41, 1.05, -0.62],
};

// [progress, bearing°, camera height, frame height, look right, look up, look forward]
// Bearing 0 is in front of him, positive toward his left. Frame height is the metres seen top to bottom at 16:9.
// As in the film: from behind and above, round his right side, across the front, down low on his left.
const PATH = [
  [0.00, -168, 1.3, 1.9, 0, 0.95, -0.25],
  [0.16, -130, 1.5, 1.55, 0, 0.66, -0.36],
  [0.32, -102, 1.35, 1.55, 0, 0.64, -0.33],
  [0.48, -68, 1.15, 1.55, 0, 0.64, -0.3],
  [0.62, 0, 0.7, 1.4, 0, 0.66, -0.2],
  [0.77, 62, 0.8, 1.35, 0, 0.6, -0.28],
  [1.00, 98, 0.72, 1.35, 0, 0.58, -0.28],
];

// [progress at which it passes over his chest, right, up]. Lanes clear the torso, the face and whichever arm is raised,
// and the first arrives once he has dropped into the lean.
const LANES = [
  [0.09, 0.12, 1.02],
  [0.16, 0.0, 1.1],
  [0.24, 0.24, 0.96],
  [0.31, -0.04, 1.0],
  [0.40, 0.2, 0.94],
  [0.48, 0.08, 1.08],
  [0.58, 0.1, 1.02],
  [0.67, -0.04, 0.98],
  [0.75, -0.28, 0.95],
  [0.83, -0.06, 1.1],
  [0.91, 0.66, 0.96],
  [0.99, -0.14, 1.0],
];
const PASS = -0.42;

// Smooth path through unevenly spaced keys.
function along(keys, u) {
  let i = 0; while (i < keys.length - 2 && u > keys[i + 1][0]) i++;
  const a = keys[i], b = keys[i + 1], p = keys[Math.max(0, i - 1)], n = keys[Math.min(keys.length - 1, i + 2)];
  const h = b[0] - a[0], t = clamp((u - a[0]) / h, 0, 1), t2 = t * t, t3 = t2 * t;
  return a.map((v, k) => {
    const m0 = (b[k] - p[k]) / (b[0] - p[0]) * h, m1 = (n[k] - a[k]) / (n[0] - a[0]) * h;
    return (2 * t3 - 3 * t2 + 1) * v + (t3 - 2 * t2 + t) * m0 + (3 * t2 - 2 * t3) * b[k] + (t3 - t2) * m1;
  });
}

const HELD = ['head', 'chest', 'hips', 'kneeL', 'kneeR'];

// The authored view at progress u, and how far back the lens must sit to hold him on this screen.
function view(pos, yaw, u, asp, k) {
  const at = (r, y, f) => local(pos, yaw, r * k, y * k, f * k);
  const [, deg, up, size, lr, lu, lf] = along(PATH, clamp(u, 0, 1));
  const bearing = yaw + deg * Math.PI / 180, n = narrow({ aspect: asp });
  const fov = fovFor(lerp(T.orbitFovDeg, T.orbitTallFovDeg, n), asp), [hx, hy] = extent(fov, asp);
  const out = [Math.sin(bearing), 0, Math.cos(bearing)], side = [out[2], 0, -out[0]];
  let target = at(lr, lu, lf), need = 0;
  const d = size * T.orbitFrameK * k / 2 / hy;
  // Tall screens centre the width of him.
  if (asp < 1.7) {
    const pts = HELD.map(b => at(...POSE[b])), xs = pts.map(p => dot(sub(p, target), side));
    target = madd(target, side, (Math.min(...xs) + Math.max(...xs)) / 2 * n);
    for (const p of pts) { const v = sub(p, target); need = Math.max(need, dot(v, out) + (Math.abs(dot(v, side)) + T.orbitFitPadM * k) / hx); }
  }
  return { target, out, fov, d, need, rise: (up - lu) * k };
}

// Screens narrower than 16:9 stand back to one distance that holds him throughout, so the lens never pumps.
let fitted = { key: '', d: 0 };
function standBack(asp) {
  if (asp >= 1.7) return 0;
  const key = `${asp.toFixed(3)} ${T.orbitFitPadM}`;
  if (fitted.key !== key) { let d = 0; for (let i = 0; i <= 40; i++) d = Math.max(d, view([0, 0, 0], 0, i / 40, asp, 1).need); fitted = { key, d }; }
  return fitted.d;
}

// Camera at progress u around a body standing at `pos` facing `yaw`.
export function orbitCam(pos, yaw, u, asp = 16 / 9, height = POSE.height) {
  const k = height / POSE.height, v = view(pos, yaw, u, asp, k), d = Math.max(v.d, standBack(asp) * k);
  // Standing back keeps the height of the eye, so the lens stays out of the line of fire.
  const eye = madd(v.target, v.out, Math.sqrt(Math.max(0.25, d * d - v.rise * v.rise))); eye[1] = v.target[1] + v.rise;
  return { pos: eye, look: v.target, fov: v.fov, roll: T.orbitRollRad * Math.sin(u * Math.PI) };
}

// Where each round flies: the point it passes over the chest, its direction and when it gets there.
export function orbitRounds(pos, yaw, from, height = POSE.height) {
  const k = height / POSE.height;
  return LANES.map(([u, r, y]) => {
    const at = local(pos, yaw, r * k, y * k, PASS * k), v = sub(at, from);
    // Flatter than the true line from the muzzle, so trails skim the body across the whole frame.
    const dir = norm([v[0], v[1] * T.orbitRoundSlope, v[2]]);
    return { u, at, dir, from: madd(at, dir, -dist(at, from)) };
  });
}

// o: { qte, clear: actors kept out of the shot }. Resolves with him still holding the lean.
export async function bulletOrbit(g, neo, shooter, o = {}) {
  const c = g.combat, rounds = [];
  let stop = null, litter = [];
  const off = g.on('bulletTime', e => {
    if (e.phase !== 'orbit' || e.actor !== neo) return;
    const dur = e.dur, pos = [...neo.pos], yaw = neo.yaw, speed = T.orbitRoundMps * (T.orbitSec / dur);
    const plan = orbitRounds(pos, yaw, shooter.at(0.1, 1.5, 0.65), neo.height);
    let t = 0;
    const held = neo.data.arch = { u: 0 };
    neo.effect('coatPart', 1);
    const fly = () => {
      for (const r of plan) {
        const s = (t - r.u * dur) * speed;      // metres past the chest
        if (s < -T.orbitRoundLeadM) continue;
        if (s > T.orbitRoundPastM) { if (r.b) r.b.alive = false; continue; }
        if (!r.b) {
          r.b = c.fireBullet(madd(r.at, r.dir, s), madd(r.at, r.dir, s + 1), { speed: T.orbitRoundMps / T.orbitScale, harmless: true, hostile: true, staged: true, trail: true, weapon: 'deagle', life: 60, scale: T.orbitRoundScale, trailLength: T.orbitTrailM });
          r.b.from = r.from; rounds.push(r.b);
        }
        r.b.pos = madd(r.at, r.dir, s);
      }
    };
    fly();
    stop = g.every((dt, rdt) => { t += rdt; held.u = Math.min(1, t / dur); fly(); });
    g.cam.aperture = T.orbitAperture; g.cam.focusOverride = undefined;
    g.cam.drive(cam => { Object.assign(cam, orbitCam(pos, yaw, t / dur, aspect(g), neo.height)); });
    mark(g, { fixed: true, lens: false }); g.cam.custom.orbit = true;
    for (const a of o.clear || []) a.show(false);
    // Blown litter would hang in front of the lens.
    litter = [...g.emitters.values()].filter(m => m.name === 'wind_debris'); for (const m of litter) m.set({ on: false });
  });
  const ok = await c.bulletTime({ actor: neo, from: shooter, count: 0, camera: false, dur: T.orbitSec, scale: T.orbitScale, clip: 'matrix_dodge',
    qte: o.qte, onMiss: 'continue', keepCamera: true, holdPose: true });
  off(); stop?.();
  for (const a of o.clear || []) a.show(true);
  for (const m of litter) m.set({ on: true });
  for (const b of rounds) b.alive = false;
  c.bullets = c.bullets.filter(b => b.alive);
  g.cam.roll = 0;
  return ok;
}
