// The shape of every journey: roads winding over the land and flight paths through space.
import { fbm, ridge, smooth, lerp, clamp, rng, hashStr } from './util.js';

// ---------------------------------------------------------------- roads
const ROADS = {
  convoy: { len: 1500, w: 7, bend: 70, climb: 0, hills: 14, rim: 160, stops: [0.33, 0.66, 1] },
  snowroad: { len: 1400, w: 5, bend: 90, climb: 60, hills: 8, rim: 260, stops: [0.3, 0.65, 1] },
  lake: { len: 520, w: 40, bend: 60, climb: 0, hills: 0, rim: 0, stops: [0.4, 1], water: true },
  forestroad: { len: 1400, w: 4.5, bend: 80, climb: 110, hills: 10, rim: 320, stops: [0.33, 0.66, 1] },
  desertroad: { len: 1500, w: 6, bend: 80, climb: 20, hills: 10, rim: 200, stops: [0.5, 1] },
};

export function road(set, n = 3, alt = false) {
  const C = ROADS[set], sd = hashStr(set) % 97 + (alt ? 13 : 0), ph = sd * 0.37;
  const stops = C.stops.length === n ? C.stops : Array.from({ length: n }, (_, i) => (i + 1) / n);
  const len = C.len;
  const x = d => (Math.sin(d * 0.0042 + ph) * C.bend + Math.sin(d * 0.011 + ph * 2) * C.bend * 0.25) * smooth(d / 200) * (1 - smooth((d - len + 150) / 150) * 0.6);
  const y = d => (C.water ? 0 : C.climb * smooth((d - len * 0.3) / (len * 0.7)) + Math.sin(d * 0.006 + ph) * C.hills * 0.4 * smooth(d / 150));
  const height = (px, pz) => {
    const d = -pz, off = Math.abs(px - x(d)), base = y(d);
    if (C.water) {
      const shore = Math.min(off - 230 + Math.sin(d * 0.01) * 40, Math.max(d - len - 90, -d - 80) + Math.sin(px * 0.01) * 30);
      const wall = Math.max(0, shore);
      return shore < 0 ? Math.max(-20, shore * 0.3) : wall * 0.12 + Math.min(700, Math.max(0, wall - 60) * 0.9) * (0.35 + ridge(px * 0.0022, pz * 0.0022, sd, 4) * 1.3);
    }
    const k = smooth((off - C.w - 3) / 50);
    if (k <= 0) return base;
    let h = (fbm(px * 0.008, pz * 0.008, sd, 3) - 0.4) * C.hills * 2.5 * k;
    const far = Math.max(0, off - 160);
    if (far > 0) h += Math.min(C.rim * 1.6, far * 0.5) * (0.3 + ridge(px * 0.0025, pz * 0.0025, sd, 4) * 1.4) * (0.4 + 0.8 * clamp(d / len, 0, 1));
    const ahead = Math.max(0, d - len - 150);
    if (ahead > 0) h += Math.min(C.rim * 2, ahead * 0.6) * (0.3 + ridge(px * 0.003, pz * 0.003, sd + 3, 4) * 1.4);
    return base + h;
  };
  return { ...C, set, len, stops: stops.map(s => s * len), x, y, height, at: (d, o = 0) => ({ x: x(d) + o, y: y(d), z: -d }), heading: d => Math.atan2(-(x(d + 5) - x(d)), 5) };
}

// ---------------------------------------------------------------- flights
// craft, scale, speed factor, waypoints [x, y, z] (one per task), and what fills the way.
export const FLIGHTS = {
  swarm: { craft: 'mosquito', s: 1, k: 1, way: [[0, 0, -700], [300, 80, -1900], [100, 0, -2900]], wing: { m: 'mosquito', n: 24, spread: 40 }, rocks: { m: ['asteroid', 'asteroid2', 'shard2'], n: 70, from: 0.3, to: 0.85, r: [6, 16] }, gun: true, end: 'target' },
  ascent: { craft: 'spaceplane', s: 1, k: 1.2, way: [[0, 250, -900], [150, 600, -2000], [100, 900, -3200]], act: { a2: 'Light the engine' }, wind: 1 },
  approach: { craft: 'shuttle', s: 1, k: 0.9, way: [[0, 0, -800], [-200, 60, -1700], [-150, -20, -2500]], fleet: { n: 90, gap: 260, clear: 110, lit: 0.15 }, end: 'hangar', slow: true },
  racer: { craft: 'racer', s: 1, k: 1.4, way: [[0, 0, -1100], [500, 150, -2800], [200, -100, -4600]], rocks: { m: ['asteroid', 'asteroid2'], n: 40, from: 0.1, to: 0.9, r: [8, 22] }, chase: true },
  escape: { craft: 'warship1', s: 1.5, k: 1.5, way: [[0, 50, -1300], [400, 200, -3200], [300, 300, -5200]], fleet: { n: 50, gap: 320, clear: 170, lit: 0.2, to: 0.3 }, moons: true, pursuers: 6, big: true },
  launch: { craft: 'fighter', s: 1, k: 1.2, way: [[0, 0, -1000], [900, 80, -1900], [2600, 120, -1700]], wall: { z: -2500, lit: 1 }, wing: { m: 'fighter', n: 4, spread: 30 } },
  mantis: { craft: 'mantis', s: 1, k: 0.45, way: [[0, 0, -350], [0, 0, -700]], halt: true, behind: true, end: 'droplet' },
  shuttle: { craft: 'shuttle', s: 1, k: 0.9, way: [[100, 40, -700], [0, 0, -1500]], behind: true, end: 'mantis', slow: true },
  quantum: { craft: 'warship2', s: 1, k: 1.6, way: [[0, 0, -1300], [-400, 150, -3300], [-300, 200, -5400]], fleet: { n: 70, gap: 280, clear: 150, lit: 0.6, to: 0.4, dying: 0.5 }, rocks: { m: ['wreck1', 'wreck2', 'wreck3'], n: 60, from: 0.3, to: 0.8, r: [14, 30] }, escort: 'warship3', dragon: 0.6, big: true, fire: true },
  escape2: { craft: 'fighter', s: 1, k: 1.1, way: [[200, 0, -900], [-250, 120, -2000], [200, -60, -3200], [0, 100, -4600]], rescue: ['r1', 'r2'], fleet: { n: 40, gap: 380, clear: 160, lit: 0.3, dying: 0.8, to: 0.8 }, rocks: { m: ['wreck1', 'wreck2', 'wreck3', 'shard'], n: 90, from: 0.05, to: 0.85, r: [7, 20] }, gun: true, dragon: 1, fire: true },
  dark: { craft: 'warship2', s: 1, k: 1.2, way: [[0, 0, -1000], [300, 0, -2300], [0, 0, -3500]], blasts: true, act: { b2: 'Return fire' }, gun: true, big: true, end: 'wrecks', foe: 'warship3' },
};

// A smooth path through the origin and the waypoints, sampled by distance.
export function flightPath(way) {
  const P = [[0, 0, 0], ...way], pts = [];
  const get = i => P[clamp(i, 0, P.length - 1)];
  for (let i = 0; i < P.length - 1; i++) {
    const a = get(i - 1), b = get(i), c = get(i + 1), d = get(i + 2);
    for (let j = 0; j < 24; j++) {
      const u = j / 24;
      pts.push([0, 1, 2].map(k => 0.5 * (2 * b[k] + (c[k] - a[k]) * u + (2 * a[k] - 5 * b[k] + 4 * c[k] - d[k]) * u * u + (3 * b[k] - a[k] - 3 * c[k] + d[k]) * u * u * u)));
    }
  }
  pts.push(P.at(-1));
  const S = [0]; for (let i = 1; i < pts.length; i++) S.push(S[i - 1] + Math.hypot(pts[i][0] - pts[i - 1][0], pts[i][1] - pts[i - 1][1], pts[i][2] - pts[i - 1][2]));
  const len = S.at(-1);
  const at = d => {
    d = clamp(d, 0, len); let i = 1; while (i < S.length - 1 && S[i] < d) i++;
    const u = (d - S[i - 1]) / (S[i] - S[i - 1] || 1);
    return { x: lerp(pts[i - 1][0], pts[i][0], u), y: lerp(pts[i - 1][1], pts[i][1], u), z: lerp(pts[i - 1][2], pts[i][2], u) };
  };
  const dir = d => { const a = at(d - 10), b = at(d + 10), l = Math.hypot(b.x - a.x, b.y - a.y, b.z - a.z) || 1; return { x: (b.x - a.x) / l, y: (b.y - a.y) / l, z: (b.z - a.z) / l }; };
  const gap = q => { let m = 1e9; for (const p of pts) m = Math.min(m, Math.hypot(p[0] - q.x, p[1] - q.y, p[2] - q.z)); return m; };
  return { len, at, dir, gap, marks: way.map((_, i) => S[(i + 1) * 24]) };
}

// Obstacles and bystanders along a flight.
export function populate(F, path, seed) {
  const r = rng(seed), rocks = [], ships = [];
  if (F.rocks) for (let i = 0; i < F.rocks.n; i++) {
    const R = F.rocks, d = lerp(R.from, R.to, (i + r()) / R.n) * path.len, c = path.at(d), rad = r.range(...R.r);
    if (path.marks.some(m => Math.abs(m - d) < 120)) continue;
    const a = r() * 6.283, off = (i % 4 === 0 && F.gun ? r.range(0, 12) : r.range(F.gun ? 20 : 45, 180) + rad) + (F.big ? 30 : 0);
    rocks.push({ x: c.x + Math.cos(a) * off, y: c.y + Math.sin(a) * off * 0.7, z: c.z, r: rad, m: r.pick(R.m), seed: r() * 10, hp: rad > 12 ? 8 : 4, d });
  }
  if (F.fleet) for (let i = 0; i < F.fleet.n * 3 && ships.length < F.fleet.n; i++) {
    const Q = F.fleet, d = r.range(-0.1, Q.to ?? 1) * path.len, c = path.at(Math.max(0, d));
    const a = r() * 6.283, off = r.range(Q.clear, Q.clear + 900);
    const q = { x: c.x + Math.cos(a) * off, y: c.y + Math.sin(a) * off * 0.5, z: c.z + (d < 0 ? -d : 0), s: r.range(2.2, 3.2), m: r.int(1, 3), yaw: Math.PI + r.range(-0.15, 0.15) + (Q.dying ? r.range(-1, 1) : 0), lit: Q.lit, dying: r() < (Q.dying || 0), seed: r() * 100 };
    if (path.gap(q) < Q.clear || ships.some(o => Math.hypot(o.x - q.x, o.y - q.y, o.z - q.z) < Q.gap * 0.6)) continue;
    ships.push(q);
  }
  return { rocks, ships };
}
