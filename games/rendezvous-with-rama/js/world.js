// Geometry and rotation physics of Rama. Metres and seconds.
// Rama frame: the axis runs along +z from the northern hub (z = 0) to the south.
// Angle a = 0 lies at (0, -r); increasing a turns toward +x.
export const TAU = Math.PI * 2;
export const W = {
  R: 8000,            // radius of the northern plain
  len: 50000,
  period: 240,        // one turn every four minutes
  hubR: 120,          // start of the ladders
  ladderR: 800,       // first terrace
  footZ: 5000,        // where the stairways meet the plain
  sea0: 19500, sea1: 29500,
  seaR: 8050,         // 50 m below the northern plain
  southR: 7550,       // 500 m above the sea
  domeZ: 43500,
  // Stairways Alpha, Beta, Gamma and the Straight Valleys.
  stairs: [0, TAU / 3, 2 * TAU / 3],
  valleyA: 1000 / 8000,
  valleyN: [7000, 18500], valleyS: [30500, 42000],
  valleyW: 100, valleyD: 40,
  terraces: [800, 2000, 3200, 4400, 5600, 6800, 8000],
  ny: { a: 0, z: 24500, len: 10000, wid: 3000 },
  towns: [
    { id: 'paris', name: 'Paris', a: -0.06, z: 12500, s: 700 },
    { id: 'london', name: 'London', a: TAU / 3 + 0.12, z: 8600, s: 650 },
    { id: 'rome', name: 'Rome', a: -1.75, z: 10500, s: 650 },
    { id: 'moscow', name: 'Moscow', a: 1.5, z: 13500, s: 700 },
    { id: 'peking', name: 'Peking', a: 3.3, z: 9500, s: 750 },
    { id: 'tokyo', name: 'Tokyo', a: -2.6, z: 15500, s: 600 },
  ],
  pits: [{ id: 'copernicus', a: 0.32, z: 33500 }, { id: 'tycho', a: 0.32 + TAU / 3, z: 36000 }, { id: 'kepler', a: 0.32 + 2 * TAU / 3, z: 34500 }],
  pitR: 250,
  horn: { tip: 43500, len: 6000, base: 900 },
  little: { r: 3000, tip: 45800, len: 3200, base: 420 },
  cell: 800, // southern chequerboard
};
W.omega = TAU / W.period;
W.valleys = [0, 1, 2].map(i => W.valleyA + i * TAU / 3);

export const clamp = (v, a, b) => (v < a ? a : v > b ? b : v);
export const lerp = (a, b, t) => a + (b - a) * t;
export const smooth = t => { t = clamp(t, 0, 1); return t * t * (3 - 2 * t); };
export const wrapA = a => { a = (a + Math.PI) % TAU; if (a < 0) a += TAU; return a - Math.PI; };

// Centrifugal acceleration at radius r (m/s^2).
export const gravityAt = r => W.omega * W.omega * Math.max(0, r);
export const gAt = r => gravityAt(r) / 9.81;
// Coriolis acceleration in the rotating frame: -2 w x v, with w along +z.
export function coriolis(vx, vy, out = [0, 0, 0]) { out[0] = 2 * W.omega * vy; out[1] = -2 * W.omega * vx; out[2] = 0; return out; }

// Northern dome: depth z of the surface at radius r. Steep near the axis, easing toward the plain.
const DOME_P = 3.0;
export function domeZ(r) {
  if (r <= W.ladderR) return Math.max(0, r - W.hubR) * 0.06;
  const t = clamp((r - W.ladderR) / (W.R - W.ladderR), 0, 1);
  const z0 = (W.ladderR - W.hubR) * 0.06;
  return z0 + (W.footZ - z0) * (0.12 * t + 0.88 * t ** DOME_P);
}
export function domeR(z) { // inverse of domeZ
  let lo = 0, hi = W.R;
  for (let i = 0; i < 40; i++) { const m = (lo + hi) / 2; if (domeZ(m) < z) lo = m; else hi = m; }
  return (lo + hi) / 2;
}
// Southern dome radius at depth z.
export function southDomeR(z) {
  const t = clamp((z - W.domeZ) / (W.len - W.domeZ), 0, 1);
  return W.southR * Math.sqrt(Math.max(0, 1 - t * t));
}
// Radius of the inner surface along the cylindrical section.
export function floorR(z) {
  if (z < W.footZ) return domeR(z);
  if (z < W.sea0) return W.R;
  if (z < W.sea1) return W.seaR;
  if (z < W.domeZ) return W.southR;
  return southDomeR(z);
}

// Stair coordinate s: 0 at the hub, 1 at the first terrace ... 7 at the plain.
export function stairR(s) {
  if (s <= 1) return lerp(W.hubR, W.ladderR, clamp(s, 0, 1));
  const i = Math.min(5, Math.floor(s - 1));
  return lerp(W.terraces[i], W.terraces[i + 1], clamp(s - 1 - i, 0, 1));
}
export function stairS(r) {
  if (r <= W.ladderR) return clamp((r - W.hubR) / (W.ladderR - W.hubR), 0, 1);
  for (let i = 0; i < 6; i++) if (r <= W.terraces[i + 1]) return 1 + i + (r - W.terraces[i]) / (W.terraces[i + 1] - W.terraces[i]);
  return 7;
}

export const toXYZ = (a, r, z, o = [0, 0, 0]) => { o[0] = r * Math.sin(a); o[1] = -r * Math.cos(a); o[2] = z; return o; };
export const angleOf = (x, y) => Math.atan2(x, -y);

// A local frame on the inner surface: x runs around the circumference (toward -a),
// y points to the axis, and -z points south so that looking ahead faces south.
// With `turned`, the frame faces north instead.
export function frame(a, r, z, turned = false) {
  const k = turned ? -1 : 1;
  return {
    a, r, z, turned,
    toLocal(p, o = [0, 0, 0]) {
      const c = Math.cos(a), s = Math.sin(a);
      // rotate by -a about z
      const x = p[0] * c + p[1] * s, y = -p[0] * s + p[1] * c;
      o[0] = -x * k; o[1] = y + r; o[2] = -(p[2] - z) * k; return o;
    },
    toWorld(l, o = [0, 0, 0]) {
      const c = Math.cos(a), s = Math.sin(a), x = -l[0] * k, y = l[1] - r;
      o[0] = x * c - y * s; o[1] = x * s + y * c; o[2] = z - l[2] * k; return o;
    },
  };
}

// A frame whose origin is the point p itself, with up along the inward direction at angle a.
export function frameAt(a, p) {
  const F = frame(a, 0, p[2]), o = F.toLocal(p);
  return { ...F, off: o,
    toLocal(q, out = [0, 0, 0]) { F.toLocal(q, out); out[0] -= o[0]; out[1] -= o[1]; out[2] -= o[2]; return out; },
    toWorld(l, out = [0, 0, 0]) { return F.toWorld([l[0] + o[0], l[1] + o[1], l[2] + o[2]], out); } };
}

// Integrate a free body in the rotating frame (used for thrown objects and the waterfall).
export function fallStep(p, v, dt, drag = 0) {
  const w = W.omega;
  const ax = w * w * p[0] + 2 * w * v[1], ay = w * w * p[1] - 2 * w * v[0];
  v[0] += ax * dt; v[1] += ay * dt;
  if (drag) { const k = Math.exp(-drag * dt); v[0] *= k; v[1] *= k; v[2] *= k; }
  p[0] += v[0] * dt; p[1] += v[1] * dt; p[2] += v[2] * dt;
}
