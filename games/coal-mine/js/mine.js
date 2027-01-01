// Blackhollow No. 4: the plan of the workings. One description drives
// collision, surfaces, navigation, the shared pit rules and the renderer.
// x east, y up, z south. The shaft is at the origin side; workings run north (-z).

// Nodes: [x, floor y, z]
export const NODES = {
  inset: [0, 0, 2],
  mouth: [0, 0, -4],
  brow1: [0.6, -0.9, -10.5],
  e1: [6.5, -1.2, -12.5],
  j1: [-0.5, -1.9, -17.5],
  // Top Seam
  t1: [-7, -2.2, -18.5],
  t2: [-12.5, -2.5, -22.5],
  t3: [-8.5, -2.5, -25.5],
  // The Long Brow
  brow2: [2.7, -3.5, -24.3],
  brow3: [2.3, -5.1, -31.5],
  j2: [0.3, -5.5, -35.1],
  // Wet Level
  w1: [6.3, -5.8, -36.7],
  w2: [11.9, -6.0, -35.5],
  w3: [17.1, -6.1, -38.3],
  w4: [12.7, -6.1, -41.5],
  // Cannel Drift
  c1: [-6.1, -5.8, -35.9],
  c2: [-10.9, -6.2, -39.9],
  // The Ladder
  l1: [-0.5, -7.4, -42.3],
  l2: [1.1, -9.2, -49.1],
  j3: [1.5, -9.5, -52.7],
  // Low Seam
  s1: [7.1, -9.7, -53.9],
  s2: [11.9, -9.9, -57.9],
  // Deep Hard
  d1: [-3.3, -10.3, -57.5],
  d2: [-5.7, -11.2, -64.5],
  d3: [-5.7, -11.3, -69.5],
};

// Roads: [from, to, halfWidth, height, surface, district]
// surface: 0 rock, 1 sleepers & rail, 2 mud, 3 water, 4 rubble, 5 steps
const R = [
  ['inset', 'mouth', 2.3, 3.3, 1, 0],
  ['mouth', 'brow1', 1.9, 2.7, 1, 0],
  ['brow1', 'j1', 1.9, 2.7, 1, 0],
  ['j1', 't1', 1.7, 2.5, 0, 1],
  ['t1', 't2', 1.7, 2.5, 4, 1],
  ['t1', 't3', 1.6, 2.5, 0, 1],
  ['brow1', 'e1', 1.7, 2.5, 0, 1],
  ['j1', 'brow2', 1.8, 2.6, 1, 0],
  ['brow2', 'brow3', 1.8, 2.6, 1, 0],
  ['brow3', 'j2', 1.9, 2.7, 0, 0],
  ['j2', 'w1', 1.8, 2.5, 2, 2],
  ['w1', 'w2', 1.8, 2.5, 3, 2],
  ['w2', 'w3', 1.7, 2.5, 2, 2],
  ['w2', 'w4', 1.6, 2.5, 3, 2],
  ['j2', 'c1', 1.6, 2.5, 4, 2],
  ['c1', 'c2', 1.6, 2.5, 0, 2],
  ['j2', 'l1', 1.6, 2.6, 5, 0],
  ['l1', 'l2', 1.6, 2.6, 5, 0],
  ['l2', 'j3', 1.8, 2.7, 0, 0],
  ['j3', 's1', 1.6, 1.5, 0, 3],
  ['s1', 's2', 1.6, 1.5, 4, 3],
  ['j3', 'd1', 1.8, 2.7, 4, 4],
  ['d1', 'd2', 1.8, 2.8, 0, 4],
  ['d2', 'd3', 1.8, 2.8, 0, 4],
];
export const SURF = { rock: 0, rail: 1, mud: 2, water: 3, rubble: 4, steps: 5, plank: 6, stone: 7 };
export const SURF_NAMES = ['rock', 'rail', 'mud', 'water', 'rubble', 'steps', 'plank', 'stone'];

// Chambers widen the plan: [node or xyz, rx, rz, height, district]
const ROOMS = [
  [[0, 0, 2.5], 6.2, 5.2, 4.2, 0],
  ['j1', 3.0, 3.0, 3.0, 0],
  ['j2', 3.2, 3.0, 3.0, 0],
  ['j3', 3.0, 3.0, 3.0, 0],
  ['t1', 2.3, 2.3, 2.7, 1],
  ['w2', 2.8, 2.6, 2.6, 2],
  ['d3', 4.2, 3.4, 3.4, 4],
];

export const DISTRICTS = [
  { name: 'Pit Bottom', rank: 0 },
  { name: 'Top Seam', rank: 0 },
  { name: 'Wet Level', rank: 1 },
  { name: 'Low Seam', rank: 2 },
  { name: 'Deep Hard', rank: 3 },
];

const P = (n) => (typeof n === 'string' ? NODES[n] : n);

// Faces sit across the dead end of a road, or on a chamber wall.
// [id, at, facing-from (direction the miner looks), district, slots]
function endFace(from, to, district, extra = 1.2) {
  const a = P(from), b = P(to);
  let dx = b[0] - a[0], dz = b[2] - a[2];
  const l = Math.hypot(dx, dz);
  dx /= l; dz /= l;
  return { x: b[0] + dx * extra, y: b[1], z: b[2] + dz * extra, nx: -dx, nz: -dz, district, node: to };
}
function hallFace(dx, dz, r) {
  const [x, y, z] = NODES.d3;
  return { x: x + dx * r, y, z: z + dz * r, nx: -dx || 0, nz: -dz || 0, district: 4, node: 'd3' };
}
export const FACES = [
  endFace('brow1', 'e1', 1),
  endFace('t1', 't2', 1),
  endFace('t1', 't3', 1),
  endFace('w2', 'w3', 2),
  endFace('w2', 'w4', 2),
  endFace('c1', 'c2', 2),
  endFace('s1', 's2', 3),
  hallFace(0, -1, 3.3),
  hallFace(-1, 0, 4.1),
  hallFace(1, 0, 4.1),
];
export const FACE_W = 3.6;
export const SLOTS_PER_FACE = 3;
// Slot centres on a face: u across (metres, to the miner's right), v up.
export function slotOffset(face, i) {
  const low = FACES[face].district === 3;
  const u = (i - 1) * 1.18;
  const v = low ? [0.68, 0.8, 0.66][i] : [1.0, 1.42, 0.98][i];
  return { u, v };
}
export const CELL_M = 0.25; // one inventory cell of coal, in the world

export const SLOTS = [];
FACES.forEach((f, fi) => {
  f.id = fi;
  // right-hand axis for someone looking at the face (looking along -n)
  f.rx = f.nz; f.rz = -f.nx;
  f.h = f.district === 3 ? 1.5 : 2.35;
  for (let i = 0; i < SLOTS_PER_FACE; i++) {
    const { u, v } = slotOffset(fi, i);
    SLOTS.push({
      id: SLOTS.length, face: fi, i, u, v, district: f.district,
      x: f.x + f.rx * u, y: f.y + v, z: f.z + f.rz * u,
      // where a freed lump comes to rest
      dx: f.x + f.rx * u + f.nx * 0.75, dz: f.z + f.rz * u + f.nz * 0.75,
    });
  }
});

export const ROADS = R.map(([a, b, w, h, surf, district], id) => {
  const A = NODES[a], B = NODES[b];
  const dx = B[0] - A[0], dz = B[2] - A[2], len = Math.hypot(dx, dz);
  return { id, a, b, A, B, w, h, surf, district, len, ux: dx / len, uz: dz / len, grade: (B[1] - A[1]) / len };
});
export const HALLS = ROOMS.map(([n, rx, rz, h, district]) => {
  const [x, y, z] = P(n);
  return { x, y, z, rx, rz, h, district };
});

// Stations at pit bottom. `r` is the solid footprint, `use` where you stand.
export const STATIONS = {
  scale: { x: 3.3, z: 0.2, r: 0, use: [3.3, 0.2], name: 'Weighbridge' },
  store: { x: -5.3, z: 1.2, r: 0.9, use: [-3.9, 1.2], name: 'Company Store' },
  stone: { x: -3.6, z: -1.2, r: 0.45, use: [-2.8, -1.5], name: 'Grindstone' },
  water: { x: 4.6, z: 3.6, r: 0.4, use: [3.8, 3.3], name: 'Water butt' },
  board: { x: -4.4, z: 4.6, r: 0.4, use: [-3.6, 4.0], name: 'Notice board' },
  cage: { x: 0, z: 7.4, r: 0, use: [0, 5.6], name: 'Cage' },
};
export const SPAWN = { x: 0.4, z: 3.6, yaw: 0 };
// Solid props: [x, z, r]
export const PROPS = [
  [-5.3, 1.2, 0.9], [-5.3, 0.2, 0.7], [-5.3, 2.2, 0.7],
  [-3.6, -1.2, 0.42],
  [4.6, 3.6, 0.4],
  [-4.4, 4.6, 0.35],
  [4.9, 0.2, 0.75], // the tub beside the scale
  [2.2, 6.3, 0.5], [-2.3, 6.2, 0.55],
  [5.2, -1.6, 0.5],
];

// Deputy's gates on the first road into each deeper district.
export const GATES = [
  { district: 2, to: 'w1', t: 0.5 },
  { district: 2, to: 'c1', t: 0.5 },
  { district: 3, to: 's1', t: 0.55 },
  { district: 4, to: 'd1', t: 0.5 },
].map((g) => {
  const r = ROADS.find((r) => r.b === g.to);
  return { ...g, road: r.id, x: r.A[0] + r.ux * r.len * g.t, z: r.A[2] + r.uz * r.len * g.t, y: r.A[1] + (r.B[1] - r.A[1]) * g.t, ux: r.ux, uz: r.uz, w: r.w, h: r.h };
});

// ---------------------------------------------------------------- field
function smin(a, b, k) {
  const h = Math.max(k - Math.abs(a - b), 0) / k;
  return Math.min(a, b) - h * h * k * 0.25;
}

// Each dead-end face gets an apron: a squared-off stub reaching the face.
const APRONS = FACES.map((f) => ({ f, depth: 3.2, w: FACE_W / 2 + 0.25 }));

// Signed distance in plan (negative inside), with floor, roof and road.
// Writes into `o` to avoid garbage.
export function field(x, z, o = {}) {
  let d = 1e9, wsum = 0, fy = 0, hh = 0, best = 1e9, road = -1, along = 0, hall = -1;
  for (let i = 0; i < ROADS.length; i++) {
    const r = ROADS[i];
    const px = x - r.A[0], pz = z - r.A[2];
    let t = (px * r.ux + pz * r.uz) / r.len;
    t = t < 0 ? 0 : t > 1 ? 1 : t;
    const qx = px - r.ux * r.len * t, qz = pz - r.uz * r.len * t;
    const dist = Math.sqrt(qx * qx + qz * qz);
    const sd = dist - r.w;
    if (sd > 6) { if (sd < d) d = Math.min(d, sd); continue; }
    d = d > 1e8 ? sd : smin(d, sd, 0.8);
    const wt = 1 / (0.15 + Math.max(0, dist - r.w * 0.4)) ** 4;
    wsum += wt; fy += (r.A[1] + (r.B[1] - r.A[1]) * t) * wt; hh += r.h * wt;
    if (sd < best) { best = sd; road = i; along = t; }
  }
  for (let i = 0; i < HALLS.length; i++) {
    const h = HALLS[i];
    const px = (x - h.x) / h.rx, pz = (z - h.z) / h.rz;
    // superellipse keeps chambers squarish
    const k = Math.sqrt(Math.sqrt(px * px * px * px + pz * pz * pz * pz) * 0.55 + (px * px + pz * pz) ** 2 * 0.45);
    const sd = (k - 1) * Math.min(h.rx, h.rz);
    if (sd > 6) continue;
    d = d > 1e8 ? sd : smin(d, sd, 0.8);
    const wt = 4 / (0.15 + Math.max(0, sd + 1.2)) ** 4;
    wsum += wt; fy += h.y * wt; hh += h.h * wt;
    if (sd < best - 0.3 || (i === 0 && sd < 0)) { if (sd < 0.5) hall = i; }
  }
  for (let i = 0; i < APRONS.length; i++) {
    const { f, depth, w } = APRONS[i];
    const px = x - f.x, pz = z - f.z;
    const out = px * f.nx + pz * f.nz; // >0 in front of the face
    const across = Math.abs(px * f.rx + pz * f.rz);
    if (out < -4 || out > depth + 4 || across > w + 4) continue;
    const bx = across - w, by = Math.max(-out, out - depth);
    const sd = Math.min(Math.max(bx, by), 0) + Math.hypot(Math.max(bx, 0), Math.max(by, 0));
    d = smin(d, sd, 0.3);
    // nothing of the workings extends behind a face near it
    if (across < w + 1.5 && out < 0 && out > -3) d = Math.max(d, -out);
    const wt = 6 / (0.15 + Math.max(0, sd + 1.0)) ** 4;
    wsum += wt; fy += f.y * wt; hh += (f.h + 0.25) * wt;
  }
  o.d = d;
  o.y = wsum ? fy / wsum : 0;
  o.h = wsum ? hh / wsum : 2.5;
  o.road = road;
  o.t = along;
  o.hall = hall;
  return o;
}

export const BOUNDS = { x0: -18, x1: 23, z0: -77, z1: 13 };

// Cached raster for fast queries.
const RES = 0.25;
const GW = Math.ceil((BOUNDS.x1 - BOUNDS.x0) / RES) + 1, GH = Math.ceil((BOUNDS.z1 - BOUNDS.z0) / RES) + 1;
let grid = null;
export function raster() {
  if (grid) return grid;
  const n = GW * GH;
  grid = { w: GW, h: GH, res: RES, d: new Float32Array(n), y: new Float32Array(n), roof: new Float32Array(n), road: new Int8Array(n), hall: new Int8Array(n) };
  const o = {};
  // Bucket roads for speed: evaluate lazily only near workings.
  grid.d.fill(6);
  grid.road.fill(-1);
  grid.hall.fill(-1);
  const mark = new Uint8Array(n);
  const stamp = (x0, z0, x1, z1) => {
    const i0 = Math.max(0, Math.floor((x0 - BOUNDS.x0) / RES)), i1 = Math.min(GW - 1, Math.ceil((x1 - BOUNDS.x0) / RES));
    const j0 = Math.max(0, Math.floor((z0 - BOUNDS.z0) / RES)), j1 = Math.min(GH - 1, Math.ceil((z1 - BOUNDS.z0) / RES));
    for (let j = j0; j <= j1; j++) for (let i = i0; i <= i1; i++) mark[j * GW + i] = 1;
  };
  for (const r of ROADS) stamp(Math.min(r.A[0], r.B[0]) - r.w - 2, Math.min(r.A[2], r.B[2]) - r.w - 2, Math.max(r.A[0], r.B[0]) + r.w + 2, Math.max(r.A[2], r.B[2]) + r.w + 2);
  for (const h of HALLS) stamp(h.x - h.rx - 2.5, h.z - h.rz - 2.5, h.x + h.rx + 2.5, h.z + h.rz + 2.5);
  for (const f of FACES) stamp(f.x - 5, f.z - 5, f.x + 5, f.z + 5);
  for (let j = 0; j < GH; j++) for (let i = 0; i < GW; i++) {
    const k = j * GW + i;
    if (!mark[k]) continue;
    field(BOUNDS.x0 + i * RES, BOUNDS.z0 + j * RES, o);
    grid.d[k] = Math.min(6, o.d); grid.y[k] = o.y; grid.roof[k] = o.h; grid.road[k] = o.road; grid.hall[k] = o.hall;
  }
  return grid;
}
function sample(arr, x, z) {
  let fx = (x - BOUNDS.x0) / RES, fz = (z - BOUNDS.z0) / RES;
  fx = fx < 0 ? 0 : fx > GW - 1.001 ? GW - 1.001 : fx;
  fz = fz < 0 ? 0 : fz > GH - 1.001 ? GH - 1.001 : fz;
  const i = fx | 0, j = fz | 0, u = fx - i, v = fz - j, k = j * GW + i;
  const a = arr[k], b = arr[k + 1], c = arr[k + GW], d = arr[k + GW + 1];
  return a + (b - a) * u + (c - a) * v + (a - b - c + d) * u * v;
}
const cellAt = (x, z) => {
  const i = Math.min(GW - 1, Math.max(0, Math.round((x - BOUNDS.x0) / RES)));
  const j = Math.min(GH - 1, Math.max(0, Math.round((z - BOUNDS.z0) / RES)));
  return j * GW + i;
};
export const sdf = (x, z) => sample(raster().d, x, z);
export const floorAt = (x, z) => sample(raster().y, x, z);
export const roofAt = (x, z) => sample(raster().roof, x, z);
export const roadAt = (x, z) => ROADS[raster().road[cellAt(x, z)]] || null;
export function grad(x, z) {
  const e = 0.15;
  const gx = sdf(x + e, z) - sdf(x - e, z), gz = sdf(x, z + e) - sdf(x, z - e);
  const l = Math.hypot(gx, gz) || 1;
  return [gx / l, gz / l];
}

// Push a disc out of walls and props. Mutates p.
export function collide(p, r) {
  for (let it = 0; it < 3; it++) {
    const d = sdf(p.x, p.z);
    if (d > -r) {
      const [gx, gz] = grad(p.x, p.z);
      p.x -= gx * (d + r); p.z -= gz * (d + r);
    }
    if (p.z > -4) for (const [x, z, pr] of PROPS) {
      const dx = p.x - x, dz = p.z - z, m = pr + r, dd = Math.hypot(dx, dz);
      if (dd < m && dd > 1e-5) { p.x = x + (dx / dd) * m; p.z = z + (dz / dd) * m; }
    }
  }
  return p;
}

// Patches break up long roads so that a surface is something you meet.
export function surfaceAt(x, z, works = 0) {
  const k = cellAt(x, z), g = raster();
  if (g.hall[k] === 0) return SURF.stone;
  const r = ROADS[g.road[k]];
  if (!r) return SURF.rock;
  if (g.hall[k] > 0) return r.surf === SURF.water || (g.hall[k] === 5) ? (works >= 1 ? SURF.plank : SURF.mud) : SURF.rock;
  const t = ((x - r.A[0]) * r.ux + (z - r.A[2]) * r.uz) / r.len;
  const across = (x - r.A[0]) * -r.uz + (z - r.A[2]) * r.ux;
  if (r.surf === SURF.rail) return Math.abs(across - RAIL_OFFSET) < 0.75 ? SURF.rail : SURF.rock;
  if (r.surf === SURF.mud || r.surf === SURF.water) {
    if (works >= 1 && Math.abs(across) < 0.6) return SURF.plank;
    return r.surf;
  }
  if (r.surf === SURF.rubble) return (t * r.len) % 5 < 3.2 ? SURF.rubble : SURF.rock;
  return r.surf;
}
export const RAIL_OFFSET = 0.75;

export function districtAt(x, z) {
  if (z > -4) return 0;
  const r = roadAt(x, z);
  return r ? r.district : 0;
}
export function placeName(x, z) {
  if (z > -4) return 'Pit Bottom';
  const r = roadAt(x, z);
  if (!r) return 'The Workings';
  if (r.district === 2 && r.A[0] <= 0 && r.B[0] < 0) return 'Cannel Drift';
  if (r.district) return DISTRICTS[r.district].name;
  if (r.id <= 2) return 'Main Drift';
  if (r.id <= 9) return 'The Long Brow';
  return 'The Ladder';
}

// ---------------------------------------------------------------- routes
const adj = {};
for (const r of ROADS) {
  (adj[r.a] ||= []).push([r.b, r]);
  (adj[r.b] ||= []).push([r.a, r]);
}
export function nearestNode(x, z) {
  const r = roadAt(x, z);
  if (z > -3) return x * x + (z - 3) ** 2 < 30 ? 'inset' : 'mouth';
  if (!r) return 'inset';
  const da = Math.hypot(r.A[0] - x, r.A[2] - z), db = Math.hypot(r.B[0] - x, r.B[2] - z);
  return da < db ? r.a : r.b;
}
const routeCache = new Map();
export function route(from, to) {
  const key = from + '>' + to;
  if (routeCache.has(key)) return routeCache.get(key);
  const dist = { [from]: 0 }, prev = {}, todo = new Set([from]);
  while (todo.size) {
    let n = null;
    for (const m of todo) if (n === null || dist[m] < dist[n]) n = m;
    todo.delete(n);
    if (n === to) break;
    for (const [m, r] of adj[n]) {
      const nd = dist[n] + r.len;
      if (nd < (dist[m] ?? Infinity)) { dist[m] = nd; prev[m] = n; todo.add(m); }
    }
  }
  const path = [to];
  while (path[0] !== from) path.unshift(prev[path[0]]);
  const out = { nodes: path, len: dist[to] };
  routeCache.set(key, out);
  return out;
}
// Waypoints from a point to a point.
export function pathTo(x, z, tx, tz) {
  const ra = roadAt(x, z), rb = roadAt(tx, tz);
  if ((ra && ra === rb) || Math.hypot(tx - x, tz - z) < 5) return [[tx, tz]];
  let best = null;
  const ends = (r, px, pz) => (pz > -3 || !r ? ['inset', 'mouth'] : [r.a, r.b]);
  for (const a of ends(ra, x, z)) for (const b of ends(rb, tx, tz)) {
    const rt = route(a, b);
    const len = rt.len + Math.hypot(NODES[a][0] - x, NODES[a][2] - z) + Math.hypot(NODES[b][0] - tx, NODES[b][2] - tz);
    if (!best || len < best.len) best = { len, nodes: rt.nodes };
  }
  return [...best.nodes.map((n) => [NODES[n][0], NODES[n][2]]), [tx, tz]];
}
export function pathLength(x, z, pts) {
  let l = 0;
  for (const [px, pz] of pts) { l += Math.hypot(px - x, pz - z); x = px; z = pz; }
  return l;
}
