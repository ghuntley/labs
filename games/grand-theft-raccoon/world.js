import { T, clamp } from './tuning.js';
import { hash, plan } from './rules.js';

const B = T.blockM;
export const lane = (x) => Math.abs(x - B * Math.round(x / B));
export const street = (p) => Math.min(lane(p.x), lane(p.z)) < 6;
export const floor = (p) => (street(p) ? 0 : 0.13);
export const contains = (b, p, r = 0) => Math.abs(p.x - b.x) < b.w / 2 + r && Math.abs(p.z - b.z) < b.d / 2 + r;
export function district(i, j) {
  return ['Peach Pier', 'Sunset Keys', 'Calico Heights', 'Starfish Point', 'Pandan Grove', 'Marina West'][
    hash(841, Math.floor(i / 3), Math.floor(j / 3)) % 6
  ];
}
export function generate(seed, i, j, c = {}) {
  const a = plan(seed, i, j);
  const { h, point, rotation, vault } = a;
  let n = 0;
  const rand = () => hash(h, ++n, 437) / 4294967296;
  const area = (u, v, w, d) => ({ ...point(u, v), w: rotation % 2 ? d : w, d: rotation % 2 ? w : d });
  const buildings = [],
    trees = [],
    solids = [],
    hiding = [],
    actors = [];
  function building(kind, u, v, w, d, height) {
    const b = { ...area(u, v, w, d), u, v, kind, width: w, depth: d, height, style: Math.floor(rand() * 6) };
    buildings.push(b);
    solids.push(b);
  }
  building('diner', 18, 16.6, 14, 12, 4.45);
  building('shop', 45, 17, 17 + rand() * 3, 12, 4.4 + (h % 3) * 2.7);
  if (h % 4 !== 2) building('hotel', 49, 15, 8, 7, 12 + rand() * 26);
  building('house', 20.8, 39.6, 10 + rand() * 2, 7 + rand(), 3.5 + (h % 2) * 2.8);
  building('house', 21, 50.1, 11, 6 + rand(), 3.4 + (h % 5 === 1 ? 3 : 0));
  if (h & 4 && h % 3 === 1) building('beacon', 37, 49, 4, 4, 12);
  else if (h % 3 === 0) building('kiosk', 37, 49, 5, 5, 3);
  for (const [u, v] of [
    [9.6, 8.5],
    [29, 11],
    [55.5, 18],
    [9.7, 33],
    [10, 54.6],
    [36, 36],
    [54, 54],
    [54, 38],
    [30, 51],
    [40, 52],
    [30, 19],
  ]) {
    const palm = u < 35 || rand() < 0.52;
    const t = {
      ...point(u, v),
      u,
      v,
      palm,
      height: (palm ? 6 : 3) + rand() * (palm ? 6 : 2.5),
      tilt: rand() - 0.5,
      w: 0.46,
      d: 0.46,
    };
    trees.push(t);
    solids.push(t);
  }
  for (const [u, v] of [
    [39, 38],
    [50, 35],
    [40, 45],
    [52, 51],
    [14, 27],
    [30, 39],
  ])
    hiding.push({ ...area(u, v, 2.8, 2.8), u, v, kind: 'bush' });
  hiding.push({ ...area(23, 29, 12, 4), kind: 'alley' }, { ...area(33, 19, 3, 12), kind: 'alley' });
  // Two opposing flows on continuous world lanes. Each block contributes one
  // car to each; phase is a function of lane, not block, so the seam is exact.
  for (let k = 0; k < 2; k++) {
    actors.push({ kind: 'auto', axis: k, speed: k ? 8 : -10, phase: hash(seed, k ? j : i, k) % B });
    actors.push({ kind: 'walker', ...point(k ? 55.6 : 8.9, 30), u: k ? 55.6 : 8.9, v: 30, phase: rand() * 6, style: h % 5 });
  }
  return Object.assign(c, {
    ...a,
    x: i * B,
    z: j * B,
    buildings,
    trees,
    solids,
    hiding,
    actors,
    name: district(i, j),
    lagoon: (h & 4) !== 0,
    venue: vault.venue,
  });
}

// Pool slots, not coordinates. Rendering owns a single fixed pool of GPU atlas,
// primitive and instance buffers. Per-chunk visual packets have no GL resources.
export class Stream {
  active = new Map();
  free = [];
  created = 0;
  recycled = 0;
  constructor(seed, retire = () => {}) {
    this.seed = seed;
    this.retire = retire;
  }
  release(key, c) {
    this.active.delete(key);
    this.retire(c);
    for (const name of Object.keys(c)) delete c[name];
    this.free.push(c);
    this.recycled++;
  }
  reset(seed) {
    this.seed = seed;
    this.i = this.j = undefined;
    for (const [key, c] of this.active) this.release(key, c);
  }
  update(p) {
    const i = Math.floor(p.x / B),
      j = Math.floor(p.z / B),
      r = T.streamRadiusChunks;
    if (i === this.i && j === this.j) return false;
    this.i = i;
    this.j = j;
    for (const [key, c] of this.active) if (Math.abs(c.i - i) > r || Math.abs(c.j - j) > r) this.release(key, c);
    for (let x = i - r; x <= i + r; x++)
      for (let z = j - r; z <= j + r; z++) {
        const key = `${x},${z}`;
        if (this.active.has(key)) continue;
        if (!this.free.length) {
          this.free.push({});
          this.created++;
        }
        this.active.set(key, generate(this.seed, x, z, this.free.pop()));
      }
    this.local = [...this.active.values()].filter((c) => Math.abs(c.i - i) <= 1 && Math.abs(c.j - j) <= 1);
    this.solids = this.local.flatMap((c) => c.solids);
    this.walls = this.local.flatMap((c) => c.buildings);
    this.objects = this.local.flatMap((c) => c.objects);
    this.cover = this.local.flatMap((c) => c.hiding);
    return true;
  }
}

// Segment / expanded axis-aligned footprint. Return the first entry fraction;
// used by the camera boom, pursuits and the conservative renderer occlusion test.
export function entry(a, b, wall, padding = 0) {
  const dx = b.x - a.x || 1e-10,
    dz = b.z - a.z || 1e-10;
  const tx = (wall.x - a.x) / dx,
    tz = (wall.z - a.z) / dz;
  const halfX = (wall.w * 0.5 + padding) / Math.abs(dx),
    halfZ = (wall.d * 0.5 + padding) / Math.abs(dz);
  const near = Math.max(0, tx - halfX, tz - halfZ),
    far = Math.min(1, tx + halfX, tz + halfZ);
  return near < far ? near : 1;
}
export function obstruction(a, b, walls, padding = 0) {
  let hit = 1;
  for (const wall of walls) hit = Math.min(hit, entry(a, b, wall, padding));
  return hit;
}
export function separate(p, wall, radius) {
  const dx = p.x - wall.x,
    dz = p.z - wall.z;
  const x = wall.w / 2 + radius - Math.abs(dx),
    z = wall.d / 2 + radius - Math.abs(dz);
  if (x <= 0 || z <= 0) return false;
  if (x < z) p.x += (dx < 0 ? -1 : 1) * x;
  else p.z += (dz < 0 ? -1 : 1) * z;
  return true;
}
export function actorAt(c, a, seconds) {
  if (a.kind === 'walker') {
    const s = a.phase + seconds * 0.105;
    return { ...c.point(a.u, a.v + 20 * Math.sin(s)), yaw: (c.rotation * Math.PI) / 2 + (Math.cos(s) > 0 ? Math.PI : 0) };
  }
  const m = a.phase + a.speed * seconds,
    offset = m - Math.floor(m / B) * B;
  return {
    x: c.x + (a.axis ? offset : 2.55),
    z: c.z + (a.axis ? 2.55 : offset),
    yaw: a.axis ? Math.PI / 2 : 0,
    style: hash(83, c.i - (a.axis ? Math.floor(m / B) : 0), c.j - (a.axis ? 0 : Math.floor(m / B))) % 6,
  };
}
export function toCorner(e, p, wall) {
  const sx = wall.w / 2 + 0.9,
    sz = wall.d / 2 + 0.9;
  const x = clamp(e.x - wall.x, -sx, sx),
    z = clamp(e.z - wall.z, -sz, sz);
  return Math.abs(x) / sx > Math.abs(z) / sz
    ? { x: wall.x + Math.sign(x) * sx, z: wall.z + (p.z + e.z > wall.z * 2 ? sz : -sz) }
    : { x: wall.x + (p.x + e.x > wall.x * 2 ? sx : -sx), z: wall.z + Math.sign(z) * sz };
}
