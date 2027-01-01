// The board: three lanes, two jungles, a river and two royal courts.
// One unit is one chess square. Ivory (team 0) holds the high-z end.
export const W = 39, H = 53, N = W * H;
export const CX = 19, CZ = 26;
export const G = { grass: 0, lane: 1, base: 2, court: 3, river: 4, bridge: 5, path: 6, pit: 7, camp: 8, fountain: 9 };

export function rng(seed = 1) {
  let a = seed >>> 0;
  return () => { a = (a + 0x6d2b79f5) >>> 0; let t = a; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
}
export const cellOf = (x, z) => {
  const i = x < 0 ? 0 : x >= W ? W - 1 : x | 0, j = z < 0 ? 0 : z >= H ? H - 1 : z | 0;
  return j * W + i;
};
export const inside = (i, j) => i >= 0 && j >= 0 && i < W && j < H;
export const isDark = (i, j) => ((i + j) & 1) === 1;
const c = v => v + 0.5;

function segDist(px, pz, ax, az, bx, bz) {
  const dx = bx - ax, dz = bz - az, l = dx * dx + dz * dz;
  let t = l ? ((px - ax) * dx + (pz - az) * dz) / l : 0;
  t = t < 0 ? 0 : t > 1 ? 1 : t;
  return Math.hypot(px - ax - dx * t, pz - az - dz * t);
}
export { segDist };
function polyDist(x, z, pts) {
  let d = 1e9;
  for (let i = 0; i < pts.length - 1; i++) d = Math.min(d, segDist(x, z, pts[i][0], pts[i][1], pts[i + 1][0], pts[i + 1][1]));
  return d;
}

// Authored for the top (team 1) half in cell coordinates, then mirrored.
const mirrorZ = z => H - 1 - z;
const mir = pts => pts.map(([x, z]) => [W - 1 - x, z]);
const SIDE = [[12, 11], [8, 12], [5, 14.5], [4, 18], [4, 26]];
const LANE_TOP = [SIDE, [[19, 12], [19, 26]], mir(SIDE)];
const TOWERS_TOP = [[[3, 20], [5, 14]], [[18, 20], [20, 14]], [[35, 20], [33, 14]]];
const P_LEFT = [
  [[6, 16], [10, 16], [14, 15], [17, 16.5]],
  [[10, 16], [11.5, 19.5], [11.5, 22], [14.5, 24.5]],
  [[11.5, 21.5], [8.5, 22.5]],
  [[12, 19.5], [15, 20], [17, 21]],
];
const PATHS_TOP = [...P_LEFT, ...P_LEFT.map(mir)];
const CAMPS_TOP = [[11.5, 19, 0], [26.5, 19, 1]];
const COURT_TOP = [19, 7];
const FOUNT_TOP = [19, 1];
const BASE_END = 12;

function build() {
  const wall = new Uint8Array(N), ground = new Uint8Array(N);
  const lanes = LANE_TOP.map(top => {
    // from team 0's end to team 1's end
    const bottom = top.map(([x, z]) => [x, mirrorZ(z)]);
    return [...bottom, ...top.slice(0, -1).reverse()].map(([x, z]) => [c(x), c(z)]);
  });
  const paths = [];
  for (const p of PATHS_TOP) { paths.push(p.map(([x, z]) => [c(x), c(z)])); paths.push(p.map(([x, z]) => [c(x), c(mirrorZ(z))])); }
  const camps = [];
  for (const [x, z, k] of CAMPS_TOP) { camps.push({ x: c(x), z: c(z), kind: k, side: 1 }); camps.push({ x: c(x), z: c(mirrorZ(z)), kind: 1 - k, side: 0 }); }
  // The Automaton sleeps in the queenside pool; runes surface in the kingside pool.
  const pit = { x: c(11), z: c(CZ) };
  const runes = [{ x: c(27), z: c(CZ) }];
  const courts = [{ i: COURT_TOP[0], j: mirrorZ(COURT_TOP[1]) }, { i: COURT_TOP[0], j: COURT_TOP[1] }].map(o => ({ ...o, x: c(o.i), z: c(o.j) }));
  const fountains = [{ x: c(FOUNT_TOP[0]), z: c(mirrorZ(FOUNT_TOP[1])) }, { x: c(FOUNT_TOP[0]), z: c(FOUNT_TOP[1]) }];

  for (let j = 0; j < H; j++) for (let i = 0; i < W; i++) {
    const x = c(i), z = c(j), k = j * W + i;
    const tz = j <= CZ ? j : mirrorZ(j); // row in top-half terms
    const ax = Math.abs(i - CX);
    let g = G.grass, w = 0;
    const laneD = Math.min(...lanes.map(l => polyDist(x, z, l)));
    const pathD = Math.min(...paths.map(p => polyDist(x, z, p)));
    const campD = Math.min(...camps.map(p => Math.hypot(x - p.x, z - p.z)));
    const pitD = Math.hypot(x - pit.x, z - pit.z);
    const riverD = Math.abs(j - CZ);
    const half = tz < 3 ? 5 + tz : tz < 6 ? 9 + (tz - 3) * 2 : tz <= 10 ? 15 : 15 - (tz - 10) * 2.5;
    const inBase = tz <= BASE_END && ax <= half;
    if (inBase) g = G.base;
    else {
      w = 1;
      if (tz > BASE_END - 1) {
        if (pathD <= 1.0) { w = 0; g = G.path; }
        if (campD <= 2.0) { w = 0; g = G.camp; }
        if (riverD <= 1 && i >= 1 && i <= W - 2) { w = 0; g = G.river; }
        if (riverD === 2 && Math.abs(i - 27) <= 2) { w = 0; g = G.river; }
        if (pitD <= 2.9) { w = 0; g = G.pit; }
      }
      if (laneD <= 2.3) { w = 0; g = riverD <= 1 ? G.bridge : G.lane; }
    }
    if (i === 0 || i === W - 1) w = 1;
    for (const ct of courts) if (Math.abs(i - ct.i) <= 2 && Math.abs(j - ct.j) <= 2) { g = G.court; w = 0; }
    for (const f of fountains) if (Math.hypot(x - f.x, (z - f.z) * 1.5) <= 3.4 && tz <= 2) { g = G.fountain; w = 0; }
    wall[k] = w; ground[k] = g;
  }
  // Remove lone wall cells and lone floor cells for cleaner shapes.
  for (let pass = 0; pass < 2; pass++) {
    const src = wall.slice();
    for (let j = 1; j < H - 1; j++) for (let i = 1; i < W - 1; i++) {
      const k = j * W + i, n = src[k - 1] + src[k + 1] + src[k - W] + src[k + W];
      if (src[k] && n <= 1) wall[k] = 0;
      else if (!src[k] && n >= 4) wall[k] = 1;
    }
  }
  const towers = [];
  for (let team = 0; team < 2; team++) TOWERS_TOP.forEach((pair, lane) => pair.forEach(([x, z], tier) => {
    towers.push({ team, lane, tier, x: c(x), z: c(team ? z : mirrorZ(z)) });
  }));
  // cumulative lane lengths
  const laneLen = lanes.map(l => { const acc = [0]; for (let i = 1; i < l.length; i++) acc.push(acc[i - 1] + Math.hypot(l[i][0] - l[i - 1][0], l[i][1] - l[i - 1][1])); return acc; });
  return { wall, ground, lanes, laneLen, paths, camps, pit, runes, courts, fountains, towers };
}

export const MAP = build();
export const LANE_NAMES = ['Queenside', 'Centre', 'Kingside'];

export const blocked = (x, z) => x < 0 || z < 0 || x >= W || z >= H || MAP.wall[(z | 0) * W + (x | 0)] === 1;
export const blockedCell = (i, j) => !inside(i, j) || MAP.wall[j * W + i] === 1;

export function laneLength(l) { const a = MAP.laneLen[l]; return a[a.length - 1]; }
// Point at distance s along lane l, measured from team 0's end.
export function lanePoint(l, s, out = { x: 0, z: 0 }) {
  const p = MAP.lanes[l], a = MAP.laneLen[l];
  s = Math.max(0, Math.min(a[a.length - 1], s));
  let i = 1; while (i < a.length - 1 && a[i] < s) i++;
  const t = (s - a[i - 1]) / (a[i] - a[i - 1] || 1);
  out.x = p[i - 1][0] + (p[i][0] - p[i - 1][0]) * t; out.z = p[i - 1][1] + (p[i][1] - p[i - 1][1]) * t;
  return out;
}
export function laneProject(l, x, z) {
  const p = MAP.lanes[l], a = MAP.laneLen[l];
  let best = 1e9, bs = 0;
  for (let i = 1; i < p.length; i++) {
    const ax = p[i - 1][0], az = p[i - 1][1], dx = p[i][0] - ax, dz = p[i][1] - az, L = dx * dx + dz * dz;
    let t = ((x - ax) * dx + (z - az) * dz) / L; t = t < 0 ? 0 : t > 1 ? 1 : t;
    const d = Math.hypot(x - ax - dx * t, z - az - dz * t);
    if (d < best) { best = d; bs = a[i - 1] + t * (a[i] - a[i - 1]); }
  }
  return { s: bs, d: best };
}
export function nearestLane(x, z) {
  let b = 0, bd = 1e9;
  for (let l = 0; l < 3; l++) { const d = laneProject(l, x, z).d; if (d < bd) { bd = d; b = l; } }
  return b;
}
// Progress of a point toward the enemy, 0 at own end and 1 at theirs.
export const advance = (team, z) => (team === 0 ? 1 - z / H : z / H);

// ---------------------------------------------------------------- navigation
export function lineClear(ax, az, bx, bz, pad = 0.25) {
  const dx = bx - ax, dz = bz - az, d = Math.hypot(dx, dz);
  const n = Math.ceil(d / 0.3);
  if (!n) return !blocked(bx, bz);
  const nx = -dz / d * pad, nz = dx / d * pad;
  for (let i = 1; i <= n; i++) {
    const x = ax + dx * i / n, z = az + dz * i / n;
    if (blocked(x, z) || (pad && (blocked(x + nx, z + nz) || blocked(x - nx, z - nz)))) return false;
  }
  return true;
}

export function nearestOpen(x, z) {
  x = Math.max(0.3, Math.min(W - 0.3, x)); z = Math.max(0.3, Math.min(H - 0.3, z));
  if (!blocked(x, z)) return { x, z };
  const ci = x | 0, cj = z | 0;
  let best = null, bd = 1e9;
  for (let r = 1; r < 12 && !best; r++) {
    for (let j = cj - r; j <= cj + r; j++) for (let i = ci - r; i <= ci + r; i++) {
      if (Math.max(Math.abs(i - ci), Math.abs(j - cj)) !== r || blockedCell(i, j)) continue;
      const px = Math.max(i + 0.3, Math.min(i + 0.7, x)), pz = Math.max(j + 0.3, Math.min(j + 0.7, z));
      const d = Math.hypot(px - x, pz - z);
      if (d < bd) { bd = d; best = { x: px, z: pz }; }
    }
  }
  return best || { x: c(CX), z: c(CZ) };
}

const DIRS = [[1, 0, 1], [-1, 0, 1], [0, 1, 1], [0, -1, 1], [1, 1, 1.4142], [1, -1, 1.4142], [-1, 1, 1.4142], [-1, -1, 1.4142]];
const gS = new Float32Array(N), fS = new Float32Array(N), from = new Int32Array(N), seen = new Uint32Array(N), done = new Uint32Array(N);
const heap = new Int32Array(N * 4);
let stamp = 0, hn = 0;
const near = new Uint8Array(N);
for (let j = 1; j < H - 1; j++) for (let i = 1; i < W - 1; i++) {
  const k = j * W + i;
  if (!MAP.wall[k] && DIRS.some(([a, b]) => MAP.wall[k + a + b * W])) near[k] = 1;
}
function push(k) { let i = hn++; while (i > 0) { const p = (i - 1) >> 1; if (fS[heap[p]] <= fS[k]) break; heap[i] = heap[p]; i = p; } heap[i] = k; }
function pop() {
  const top = heap[0], last = heap[--hn]; let i = 0;
  for (;;) { let m = i * 2 + 1; if (m >= hn) break; if (m + 1 < hn && fS[heap[m + 1]] < fS[heap[m]]) m++; if (fS[heap[m]] >= fS[last]) break; heap[i] = heap[m]; i = m; }
  heap[i] = last; return top;
}

// Returns a flat list of waypoints [x0,z0,x1,z1,...] ending at the goal.
export function findPath(ax, az, bx, bz) {
  const goal = nearestOpen(bx, bz); bx = goal.x; bz = goal.z;
  if (lineClear(ax, az, bx, bz)) return [bx, bz];
  const s = cellOf(ax, az), e = cellOf(bx, bz);
  if (s === e) return [bx, bz];
  stamp++; hn = 0;
  const ei = e % W, ej = (e / W) | 0;
  gS[s] = 0; fS[s] = 0; seen[s] = stamp; from[s] = -1; push(s);
  let found = false;
  while (hn) {
    const k = pop();
    if (done[k] === stamp) continue;
    done[k] = stamp;
    if (k === e) { found = true; break; }
    const i = k % W, j = (k / W) | 0;
    for (let d = 0; d < 8; d++) {
      const [di, dj, cost] = DIRS[d], ni = i + di, nj = j + dj;
      if (blockedCell(ni, nj)) continue;
      if (d > 3 && (blockedCell(i + di, j) || blockedCell(i, j + dj))) continue;
      const n = nj * W + ni;
      if (done[n] === stamp) continue;
      const g = gS[k] + cost + (near[n] ? 0.35 : 0);
      if (seen[n] === stamp && g >= gS[n]) continue;
      seen[n] = stamp; gS[n] = g; from[n] = k;
      const hx = Math.abs(ni - ei), hz = Math.abs(nj - ej);
      fS[n] = g + Math.max(hx, hz) + 0.4142 * Math.min(hx, hz);
      if (hn < heap.length - 1) push(n);
    }
  }
  if (!found) return [bx, bz];
  const cells = [];
  for (let k = e; k !== s && k >= 0; k = from[k]) cells.push(k);
  cells.reverse();
  const pts = cells.map(k => [c(k % W), c((k / W) | 0)]);
  pts[pts.length - 1] = [bx, bz];
  const out = [];
  let cx = ax, cz = az, i = 0;
  while (i < pts.length) {
    let j = Math.min(pts.length - 1, i + 14);
    while (j > i && !lineClear(cx, cz, pts[j][0], pts[j][1])) j--;
    out.push(pts[j][0], pts[j][1]);
    cx = pts[j][0]; cz = pts[j][1]; i = j + 1;
  }
  return out;
}

// Move a small body, sliding along walls.
const hit = (x, z, r) => blocked(x - r, z - r) || blocked(x + r, z - r) || blocked(x - r, z + r) || blocked(x + r, z + r);
export function slideMove(u, dx, dz, r = 0.2) {
  if (hit(u.x, u.z, r)) { // wedged: allow escape through any open centre
    if (!blocked(u.x + dx, u.z + dz)) { u.x += dx; u.z += dz; }
    else if (blocked(u.x, u.z)) { const o = nearestOpen(u.x, u.z); u.x = o.x; u.z = o.z; }
    return;
  }
  if (!hit(u.x + dx, u.z, r)) u.x += dx;
  if (!hit(u.x, u.z + dz, r)) u.z += dz;
}

// Distance from (x,z) to the nearest lane centre line.
export const laneDist = (x, z) => Math.min(polyDist(x, z, MAP.lanes[0]), polyDist(x, z, MAP.lanes[1]), polyDist(x, z, MAP.lanes[2]));
export const pathDist = (x, z) => { let d = 1e9; for (const p of MAP.paths) d = Math.min(d, polyDist(x, z, p)); return d; };
