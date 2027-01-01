// Terrain height and the placement of solid scenery. Pure and deterministic,
// shared by movement and rendering.
import { AREAS, ARENA, CAMPS, SPAWNS, openness, roadDist, rng, clamp } from './realm.js';
import { NPCS, NODES } from './data.js';

const sm = (a, b, x) => { const t = clamp((x - a) / (b - a), 0, 1); return t * t * (3 - 2 * t); };
function h2(x, z) { let n = Math.imul(x, 374761393) + Math.imul(z, 668265263); n = Math.imul(n ^ (n >>> 13), 1274126177); return ((n ^ (n >>> 16)) >>> 0) / 4294967296; }
export function noise(x, z) {
  const ix = Math.floor(x), iz = Math.floor(z), fx = x - ix, fz = z - iz;
  const u = fx * fx * (3 - 2 * fx), v = fz * fz * (3 - 2 * fz);
  const a = h2(ix, iz), b = h2(ix + 1, iz), c = h2(ix, iz + 1), d = h2(ix + 1, iz + 1);
  return a + (b - a) * u + (c - a) * v + (a - b - c + d) * u * v;
}
export const fbm = (x, z) => noise(x, z) * 0.55 + noise(x * 2.1 + 7, z * 2.1 + 3) * 0.3 + noise(x * 4.3 + 1, z * 4.3 + 9) * 0.15;

export const WATER_Y = -0.55;
const areaW = (i, x, z, pad = 18) => { const a = AREAS[i]; return 1 - sm(a.r * 0.7, a.r + pad, Math.hypot(x - a.x, z - a.z)); };
export const areaWeights = (x, z) => AREAS.map((_, i) => areaW(i, x, z));

// Broad rise toward the north.
const rise = (x, z) => sm(40, -70, z) * 9 + sm(-80, -104, z) * 3;

export function height(x, z) {
  const open = openness(x, z);
  let y = rise(x, z);
  const fen = areaW(2, x, z, 10), town = areaW(0, x, z, 8), reach = areaW(3, x, z, 14);
  const n = fbm(x * 0.035, z * 0.035) - 0.5;
  y += n * (5 + reach * 7) * (1 - town) * (1 - fen * 0.8);
  // marsh basins
  if (fen > 0) {
    const pool = sm(0.42, 0.62, fbm(x * 0.06 + 40, z * 0.06));
    const road = sm(2, 7, roadDist(x, z));
    y = y + (WATER_Y + 0.75 - pool * 1.9 * road - y) * fen;
  }
  // flatten camps and clearings
  for (const c of CAMPS) {
    const d = Math.hypot(x - c.x, z - c.z);
    if (d < 16) y += (rise(c.x, c.z) + (c.id === 'fen' ? 0.4 : 0) - y) * (1 - sm(7, 16, d));
  }
  const da = Math.hypot(x - ARENA.x, z - ARENA.z);
  y += (12 - y) * (1 - sm(ARENA.r + 2, ARENA.r + 14, da));
  const dh = Math.hypot(x - 92, z + 82);
  y += (rise(92, -82) - y) * (1 - sm(12, 24, dh));
  // valley walls
  const wall = sm(2, -22, open);
  if (wall > 0) {
    const ridge = fbm(x * 0.05 + 11, z * 0.05) ;
    y += wall * (12 + ridge * 24) + sm(-20, -90, open) * 34 * ridge;
  }
  return y;
}

// ---------------------------------------------------------------- scenery solids
export const solids = []; // {x,z,r,h}
export const props = [];

function clear(x, z, r) {
  if (roadDist(x, z) < r + 3) return false;
  for (const c of CAMPS) if (Math.hypot(x - c.x, z - c.z) < r + 10) return false;
  for (const n of NPCS) if (Math.hypot(x - n.x, z - n.z) < r + 5) return false;
  for (const s of SPAWNS) if (Math.hypot(x - s.x, z - s.z) < r + (s.kind === 'boss' ? 30 : 4.5)) return false;
  for (const k in NODES) for (const [nx, nz] of NODES[k].at) if (Math.hypot(x - nx, z - nz) < r + 3) return false;
  for (const s of solids) if (Math.hypot(x - s.x, z - s.z) < r + s.r + 2.5) return false;
  return true;
}
function put(type, x, z, o = {}) {
  const p = { type, x, z, y: height(x, z), rot: 0, s: 1, v: 0, ...o };
  props.push(p);
  if (o.r) solids.push({ x, z, r: o.r, h: o.h ?? 6, cam: o.cam ?? true });
  return p;
}

function build() {
  const R = rng(9502);
  // Providence: a crescent of tall houses around the fountain square.
  put('fountain', 8, 113, { r: 3.2, h: 3, cam: false });
  const houses = [[-14, 104, 1.9], [-13, 88, 1.3], [-6, 76, 0.75], [24, 75, -0.7], [31, 90, -1.5], [30, 106, -1.9], [20, 119, -2.6], [-4, 119, 2.6]];
  houses.forEach(([x, z, rot], i) => put('house', x, z, { rot, r: 4.6, h: 12, v: i }));
  put('forge', -8, 95.5, { rot: 1.4, r: 1.6, h: 3, cam: false });
  put('chapel', 8, 128, { rot: Math.PI, r: 0 });
  put('gate', 5, 68, { rot: 0.15 });
  solids.push({ x: 0.2, z: 68.7, r: 1.3, h: 9, cam: true }, { x: 9.8, z: 67.3, r: 1.3, h: 9, cam: true });
  for (const [x, z] of [[-3, 99], [19, 106], [0, 80], [16, 80], [19, 93], [-2, 112]]) put('lamp', x, z, { r: 0.3, h: 4, cam: false });
  for (const [x, z, v] of [[22, 100, 0], [23.5, 101.5, 1], [-6, 110, 1], [13, 78, 2], [26, 98, 2]]) put('crate', x, z, { r: 0.8, h: 1.5, v, rot: R() * 3, cam: false });
  put('stall', 22, 112, { rot: -2.2, r: 2, h: 3, cam: false });
  put('stall', -7, 82, { rot: 1.0, r: 2, h: 3, cam: false, v: 1 });

  // camps
  CAMPS.forEach((c, i) => {
    if (i === 0) return;
    put('waystone', c.x + 3.5, c.z + 3, { r: 0.9, h: 4, cam: false, v: i });
    put('campfire', c.x - 1, c.z + 4.5, { r: 0.8, h: 1, cam: false });
    const a = [0, 2.6, -2.4, 2.2, -1.9][i];
    put('tent', c.x + Math.sin(a) * 8, c.z + Math.cos(a) * 8, { rot: a + Math.PI, r: 2.4, h: 3.5, v: i });
    put('banner', c.x + 5, c.z - 3, { v: i });
  });
  put('waystone', -1, 103, { r: 0.9, h: 4, cam: false, v: 0 });

  // landmarks
  put('heartTree', -66, 46, { r: 3.4, h: 20 });
  put('ruinTower', 64, -4, { r: 4.5, h: 18 });
  put('twinSpire', -36, -60, { r: 0 });
  solids.push({ x: -43, z: -60, r: 3.6, h: 30, cam: true }, { x: -29, z: -60, r: 3.6, h: 30, cam: true });
  put('cathedral', ARENA.x, ARENA.z, {});
  for (let i = 0; i < 14; i++) {
    const a = (i / 14) * Math.PI * 2 + Math.PI / 14;
    if (Math.abs(Math.atan2(Math.sin(a), Math.cos(a))) < 0.4) continue;
    solids.push({ x: ARENA.x + Math.sin(a) * (ARENA.r + 1.5), z: ARENA.z + Math.cos(a) * (ARENA.r + 1.5), r: 1.4, h: 16, cam: true });
  }
  put('ouroboros', 93, -88, { r: 2.5, h: 10 });

  const scatter = (type, n, cx, cz, rad, o) => {
    let made = 0;
    for (let t = 0; t < n * 12 && made < n; t++) {
      const a = R() * 6.283, d = Math.sqrt(R()) * rad, x = cx + Math.cos(a) * d, z = cz + Math.sin(a) * d;
      const s = o.s0 + R() * (o.s1 - o.s0), r = (o.r || 0) * s;
      if (openness(x, z) < (o.edge ?? 1)) continue;
      if (!clear(x, z, Math.max(r, 0.8))) continue;
      if (o.dry && height(x, z) < WATER_Y + 0.1) continue;
      put(type, x, z, { s, r, h: (o.h || 5) * s, rot: R() * 6.283, v: Math.floor(R() * 4), cam: !!o.cam });
      made++;
    }
  };
  scatter('redTree', 46, -62, 50, 50, { s0: 0.8, s1: 1.5, r: 0.7, h: 9 });
  scatter('redTree', 16, -20, 50, 26, { s0: 0.8, s1: 1.3, r: 0.7, h: 9 });
  scatter('shroom', 26, -62, 50, 42, { s0: 0.5, s1: 1.0 });
  scatter('deadTree', 30, 60, 2, 48, { s0: 0.8, s1: 1.5, r: 0.5, h: 7 });
  scatter('grave', 22, 62, 0, 36, { s0: 0.8, s1: 1.3, r: 0.5, h: 1.5, dry: true });
  scatter('pillar', 10, 62, 0, 36, { s0: 0.8, s1: 1.4, r: 0.9, h: 5 });
  scatter('crystal', 26, -34, -58, 48, { s0: 0.7, s1: 1.8, r: 0.9, h: 4 });
  scatter('rock', 26, -34, -58, 50, { s0: 0.8, s1: 2.2, r: 1.3, h: 2.5 });
  scatter('pine', 22, -30, -50, 55, { s0: 0.8, s1: 1.5, r: 0.6, h: 10 });
  scatter('rock', 14, 10, 30, 40, { s0: 0.6, s1: 1.4, r: 1.2, h: 2 });
  scatter('pine', 12, 88, -70, 30, { s0: 0.8, s1: 1.3, r: 0.6, h: 10 });
  scatter('grave', 10, 10, -92, 16, { s0: 0.9, s1: 1.3, r: 0.5, h: 1.5 });
  scatter('redTree', 14, 34, 56, 24, { s0: 0.8, s1: 1.3, r: 0.7, h: 9 });
  scatter('pine', 16, -30, 0, 26, { s0: 0.8, s1: 1.4, r: 0.6, h: 10 });
  scatter('rock', 10, -30, 0, 28, { s0: 0.8, s1: 1.8, r: 1.2, h: 2 });
  scatter('grave', 12, 14, -62, 16, { s0: 0.9, s1: 1.4, r: 0.5, h: 1.5 });
  scatter('deadTree', 8, 30, -44, 18, { s0: 0.8, s1: 1.3, r: 0.5, h: 7 });
  // undergrowth: no collision, its own stream so nothing else moves
  const U = rng(4242);
  const tuft = (type, n, cx, cz, rad, vs) => { for (let t = 0, made = 0; t < n * 6 && made < n; t++) {
    const a = U() * 6.283, d = Math.sqrt(U()) * rad, x = cx + Math.cos(a) * d, z = cz + Math.sin(a) * d;
    if (openness(x, z) < -2 || !clear(x, z, -1.2) || roadDist(x, z) < 4) continue;
    const y = height(x, z); if (y < WATER_Y + 0.15) continue;
    props.push({ type, x, z, y: y - 0.05, s: 0.7 + U() * 0.8, rot: U() * 6.28, v: vs[Math.floor(U() * vs.length)], small: true }); made++; } };
  tuft('bush', 40, -60, 50, 48, [0, 1, 2]); tuft('fern', 70, -60, 50, 48, [0, 1, 2]);
  tuft('bush', 18, 0, 40, 40, [1, 2, 0]); tuft('fern', 30, 0, 40, 40, [0, 1]);
  tuft('fern', 40, 60, 2, 44, [3]); tuft('bush', 14, 60, 2, 44, [3]);
  tuft('fern', 30, -34, -58, 46, [2, 3]); tuft('fern', 20, 92, -82, 20, [3]); tuft('bush', 8, 92, -82, 20, [3]);
  // forest wall on the rim, no collision needed
  for (let i = 0; i < 900; i++) {
    const x = -150 + R() * 310, z = -190 + R() * 350, o = openness(x, z);
    if (o > -1 || o < -26) continue;
    if (Math.hypot(x - ARENA.x, z - ARENA.z) < 62 || (z < -140 && Math.abs(x - 14) < 60)) continue;
    const type = z > 20 && x < 0 ? 'redTree' : x > 30 && z > -40 && z < 45 ? 'deadTree' : z > 60 ? 'redTree' : 'pine';
    props.push({ type, x, z, y: height(x, z) - 0.5, s: 1.1 + R() * 1.1, rot: R() * 6.28, v: i & 3, rim: true });
  }
}
build();

// spatial hash for collision
const grid = new Map(), CELL = 12;
const key = (i, j) => i * 1000 + j;
for (const s of solids) {
  for (let i = Math.floor((s.x - s.r - 1) / CELL); i <= Math.floor((s.x + s.r + 1) / CELL); i++)
    for (let j = Math.floor((s.z - s.r - 1) / CELL); j <= Math.floor((s.z + s.r + 1) / CELL); j++) {
      const k = key(i, j); if (!grid.has(k)) grid.set(k, []); grid.get(k).push(s);
    }
}
export const solidsNear = (x, z) => grid.get(key(Math.floor(x / CELL), Math.floor(z / CELL))) || [];

export function collide(p, rad = 0.45) {
  for (const s of solidsNear(p.x, p.z)) {
    const dx = p.x - s.x, dz = p.z - s.z, d = Math.hypot(dx, dz), m = s.r + rad;
    if (d < m) { const k = d > 1e-4 ? m / d : 0; if (k) { p.x = s.x + dx * k; p.z = s.z + dz * k; } else p.x += m; }
  }
  const o = openness(p.x, p.z);
  if (o < 0.5) {
    const e = 0.5, gx = openness(p.x + e, p.z) - openness(p.x - e, p.z), gz = openness(p.x, p.z + e) - openness(p.x, p.z - e);
    const g = Math.hypot(gx, gz) || 1;
    p.x += (gx / g) * (0.5 - o); p.z += (gz / g) * (0.5 - o);
  }
  return p;
}
