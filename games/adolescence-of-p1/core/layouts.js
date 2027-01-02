// Walkable space, blockers and named marks for every set. The renderer builds
// its scenery around the same numbers. Marks are [x, z, yaw, seat]; yaw 0 faces +z.
// seat: 'table' at a desk, 'sit' on a chair, 'lounge' on a sofa, 'floor' on the ground.
export const N = Math.PI, S = 0, E = Math.PI / 2, W = -Math.PI / 2;

// areas: walkable [x0,z0,x1,z1]; blocks: solid [x0,z0,x1,z1] or [x,z,r]
// watch: patrols for stealth [{path:[[x,z],...], kind}]
const L = o => ({ blocks: [], ceil: 0, ...o, areas: o.areas || [o.area] });

export const LAYOUTS = {
  afd: L({ area: [-6, -6, 6, 6], ceil: 3.2, cam: 3,
    blocks: [[-1.2, -3.4, 2.0, -2.2], [-0.9, -1.9, 0.3, -1.2], [-6, -3, -5.1, 2.5], [4.9, -3.5, 6, 0.5], [2.6, -5.6, 4.0, -4.7], [-4.2, -5.6, -2.4, -4.8], [3.6, 2.6, 4.4, 3.4], [-4.6, 3.6, -3.2, 4.4]],
    marks: { door: [0, 5.2, N], door2: [1.3, 4.6, N - 0.3], console: [-0.4, -0.75, N, 'table'], console2: [0.9, -0.6, N + 0.6], side: [-1.8, -0.3, N - 0.7],
      tapes: [-4.4, -0.5, W], printer: [3.3, -4.0, N], box: [4.0, 2.2, 2.4], log: [-3.9, 3.0, S], lock: [1.6, 5.4, S] } }),
  office: L({ area: [-3.6, -3.4, 3.6, 3.4], ceil: 2.9, cam: 2.6,
    blocks: [[-1.0, -1.7, 1.0, -0.7], [-3.6, -3.4, -2.8, -0.5], [2.9, -3, 3.6, -0.5]],
    marks: { desk: [0, -2.2, S, 'table'], front: [0.2, 0.1, N, 'sit'], side: [-1.6, 0.5, 2.5], side2: [1.8, 0.6, -2.5], back: [-0.9, 2.0, N + 0.2] } }),
  pentagon: L({ area: [-4.5, -4, 4.5, 4], ceil: 3.3, cam: 2.8,
    blocks: [[-1.0, -2.0, 1.0, -1.0], [-4.5, -2.5, -3.6, 1.5], [3.6, -1, 4.5, 2], [2.6, -3.4, 0.4]],
    marks: { desk: [0, -2.5, S, 'table'], front: [-0.6, 0.0, N + 0.15], front2: [0.8, 0.2, N - 0.2], window: [-2.4, -3.4, N], door: [0, 3.4, N] } }),
  chiefs: L({ area: [-5, -5.5, 5, 5.5], ceil: 3.6, cam: 3,
    blocks: [[-1.1, -2.8, 1.1, 2.8]],
    marks: { seat1: [0, -3.25, S, 'table'], seat2: [1.5, -1.6, W, 'table'], seat3: [-1.5, -1.6, E, 'table'], seat4: [1.5, 0, W, 'table'], seat5: [-1.5, 0, E, 'table'], seat6: [-1.5, 1.6, E, 'table'], side: [3.6, 3.2, -2.4, 'sit'] } }),
  diner: L({ area: [-9, -16, 9, 6], cam: 3.6,
    blocks: [[-5, -1, -1.5, 6], [1.6, 1.5, 0.55], [5.5, 3.5, 0.55], [6, -1.5, 0.55]],
    marks: { table: [0.75, 1.5, E, 'table'], table2: [2.45, 1.5, W, 'table'], counter: [-0.9, 3.2, W], hill: [1, -14.5, N], bank: [1.2, -22, S], bank2: [2.3, -21.6, -1.2] } }),
  flat: L({ areas: [[-4, -3.5, 4, 3.5], [4, -1, 7, 1.5]], ceil: 2.7, cam: 2.6,
    blocks: [[-1.6, -3.5, 0.6, -2.6], [-4, 0.1, -3.3, 3.5], [-1.1, -1.9, 0.1, -1.3], [6.3, -0.2, 7, 0.6], [2.4, -3.5, 4, -1.4], [-4, -3.5, -3.3, -2.7]],
    marks: { door: [0.5, 3.0, N], couch: [-0.5, -2.95, S, 'lounge'], fridge: [-2.8, -2.6, -2.2], bath: [5.8, 0.2, E], laundry: [4.8, 1.0, S] } }),
  gallery: L({ areas: [[-3, -14, 3, 8], [3, -2, 8, 4], [3, -13, 8, -8]], ceil: 3.4, cam: 3.2,
    blocks: [[4.5, -2, 7.5, -1.2], [4.5, -13, 7.5, -12.2], [6.8, 1, 8, 3.5]],
    marks: { door: [0, 7.3, N], term: [5.6, -0.75, N, 'table'], window: [-2.5, -4, W], term2: [6, -11.75, N, 'table'], beside: [4.4, 0.2, 2.4], window2: [-2.3, -5.3, W + 0.5], patrol1: [-1, -1, E], patrol2: [1, -9, S] },
    watch: [{ path: [[1.5, -1], [4.6, 1.5], [4.2, 3], [1.2, 0.5], [0, -4]], kind: 'guard' }, { path: [[-1.5, -8], [1.5, -7], [5, -9.2], [1.5, -12], [-1.5, -12.5]], kind: 'guard2' }] }),
  campus: L({ area: [-12, -26, 12, 12], cam: 3.8,
    blocks: [[-6, -4, 0.5], [7, 2, 0.5], [-5.3, 1.2, -4.7, 2.8], [-5.3, -16.8, -4.7, -15.2], [8, -14, 0.5], [-8, -18, 0.5], [4.2, -8.4, 5.8, -7.8]],
    marks: { path: [0, 10, N], bench: [5, -7.0, -1.9], door: [0, -25, N] } }),
  cafe: L({ area: [-6, -5, 6, 5], ceil: 3, cam: 3,
    blocks: [[-6, -5, 6, -3.6], [-0.8, -0.4, 0.8, 0.4], [-4, 1, -2.4, 1.8], [2.4, 1.5, 4, 2.3], [2.6, -2, 4.2, -1.2], [-4.2, -2, -2.6, -1.2]],
    marks: { table: [0, 0.85, N, 'table'], table2: [0, -0.85, S, 'table'] } }),
  bureau: L({ area: [-4.5, -4.5, 4.5, 4.5], ceil: 3, cam: 2.8,
    blocks: [[-1.0, -3.6, 2.2, -2.6], [-0.7, -2.3, 0.5, -1.6], [3.6, -2, 4.5, 1.5], [-4.5, -2.5, -3.6, 0]],
    marks: { door: [-1, 3.9, N], tapes: [3.0, -0.3, E], console: [-0.2, -1.15, N, 'table'] } }),
  vault: L({ area: [-14, -14, 14, 14], ceil: 7, cam: 3.6,
    blocks: [[-3, -9.5, 3, -7.6], [0, 2, 1.7], [-10.5, 0, -8.5, 6], [8.5, 0, 10.5, 6], [4.5, 5.6, 8.1, 6.2], [-7, -12, -4, -10.5], [4, -12, 7, -10.5]],
    marks: { console: [0, -7.15, N, 'table'], console2: [1.3, -6.6, N + 0.7], meters: [6.3, 4.6, S, 'sit'], cryo: [2.4, 1.2, -1.25], side: [-2.4, -5.6, 2.6, 'sit'], door: [0, 13, N], door2: [1.6, 12.4, N], gate: [-4.5, -1.5, 2.4], gate2: [3.6, -2.5, -2.5], run: [3.0, -0.6, -0.4] },
    arena: [-4.6, -2.8, 3.2] }),
  bunker: L({ areas: [[-1.8, -16, 1.8, 16], [1.8, -4, 8, 3], [-7, -12, -1.8, -7], [1.8, 8, 6, 12]], ceil: 3, cam: 2.8,
    blocks: [[1.3, 5, 1.8, 6], [5.4, -1.6, 6.4, 0.4], [3.5, 2.1, 5.7, 3], [-7, -12, -6.3, -7], [-6, -12, -2.5, -11.4], [1.8, 11.2, 6, 12], [5.2, 8, 6, 11.2]],
    marks: { lift0: [0, 14.5, N], start: [0, 14, N], coke: [0.8, 5.5, E], lift: [0, -15.2, N], desk: [6.9, -0.6, W, 'table'], front: [4.6, -0.9, E], front2: [4.4, 0.5, E - 0.3],
      sofa: [4.1, 2.45, N, 'lounge'], sofa2: [5.1, 2.45, N, 'lounge'], vend: [3.4, 10.4, 2.4], vend2: [4.5, 10.0, -1.9], tapes: [-5.6, -9.5, W], phone: [7.3, -3.2, E], stair: [-1.3, 6, W], tapes2: [-3.2, -9.5, E], tapes3: [-3.9, -9.3, W] },
    watch: [{ path: [[4.2, 0.8], [1.0, 1.0], [1.0, 5.5], [0.8, -2.5], [3.5, -2.5]], kind: 'tech' }] }),
  home: L({ area: [-4.5, -3.5, 4.5, 3.5], ceil: 2.8, cam: 2.6,
    blocks: [[-4.5, -3.5, -1.8, -2.8], [-4.5, -2.8, -3.9, -1.8], [3.1, 2.5, 4.5, 3.5], [-3.4, 3.2, -1.4, 3.5], [1.0, -3.5, 3.2, -2.6], [1.5, -1.8, 2.7, -1.2], [3.9, -0.5, 4.5, 2.2], [-3.6, -0.6, 0.55]],
    marks: { door: [0, 3.0, N], kitchen: [-2.6, -2.2, 0.5], stereo: [3.3, 0.8, E], couch: [1.6, -2.95, S, 'lounge'], couch2: [2.6, -2.95, S - 0.2, 'lounge'] } }),
  venice: L({ area: [-4, -3.5, 4, 3.5], ceil: 3, cam: 2.6,
    blocks: [[-0.8, -3.5, 2.4, -2.5], [-0.5, -2.2, 0.7, -1.5], [3.1, -1.5, 4, 1], [-4, -1, -3.0, 1.2], [-3.3, 2.7, -1.9, 3.5]],
    marks: { door: [0.5, 3.0, N], console: [0, -1.05, N, 'table'], console2: [1.3, -0.8, N + 0.7], tapes: [2.5, -0.2, E], desk: [-2.4, 0.1, E - 0.4] } }),
  pool: L({ area: [-8, -7, 8, 7], cam: 3.6,
    blocks: [[-5, -5, 5, 0]],
    marks: { deck: [0.6, 1.6, -2.2], lounger: [-1.0, 2.2, 2.6, 'lounge'], side: [3, 3.5, -1.8], swim: [-0.8, -1.2, 0.8], swim2: [0.4, -1.0, -0.9] } }),
  lab: L({ areas: [[-6, -5, 6, 5], [6, -4, 13, 4]], ceil: 3.4, cam: 3,
    blocks: [[-1.2, -4.6, 2.0, -3.6], [-0.9, -3.3, 0.3, -2.6], [-6, -3, -5.1, 1], [3.5, -5, 5.5, -4.3], [4.2, -3.2, 5, -2], [3.2, 4.2, 4, 5], [-4.5, -5, -3.1, -4.1], [9.5, -1.5, 0.5], [8, -3.2, 0.45], [11.5, -3.2, 0.45], [11.5, 0.5, 0.45], [12.2, 1.8, 13, 4], [7, 3.2, 10, 4]],
    marks: { door: [0, 4.4, N], console: [-0.4, -2.15, N, 'table'], console2: [0.9, -1.9, N + 0.7], files: [4.5, -3.7, N], safe: [11.6, 2.9, E], cryo: [9.5, -0.4, N], cryo2: [10.6, -0.2, N + 0.6],
      side: [3.4, 1.9, -1.2, 'floor'], post: [-3.6, 2.2, 1.2, 'floor'], breaker: [-5.4, 3, W] },
    watch: [{ path: [[-3.6, -1.2], [3.4, -0.6]], kind: 'sweep' }], arena: [0, 0.2, 2.6] }),
  tower: L({ area: [-5, -5, 5, 5], ceil: 3.4, cam: 3,
    blocks: [[-2.5, -4, 2.5, -3]],
    marks: { scope: [0, -2.4, N, 'table'], scope2: [1.1, -2.0, N + 0.8] } }),
  checkpoint: L({ areas: [[-5, 6, 5, 14], [-1.4, -16, 1.4, 6]], ceil: 3, cam: 2.8,
    blocks: [[-4.6, 8, -2.6, 13], [2.6, 8, 4.6, 13], [0.8, 3.6, 1.4, 4.2]],
    marks: { start: [0, 13, N], palm: [0.3, 4.3, 2.2], vent: [-0.8, -5, W], gate: [0, -15, N] },
    gates: [2, -8, -13] }),
  // Places seen only from the camera.
  pantel: L({ area: [-20, -20, 20, 20], vista: 1, marks: {} }),
  labx: L({ area: [-20, -20, 20, 20], vista: 1, marks: {} }),
  road: L({ area: [-20, -20, 20, 20], vista: 1, marks: {} }),
  core: L({ area: [-20, -20, 20, 20], vista: 1, marks: {} }),
  net: L({ area: [-20, -20, 20, 20], vista: 1, marks: {} }),
};
export const ZONES = Object.keys(LAYOUTS);

export function layout(id) { const l = LAYOUTS[id]; if (!l) throw new Error('no layout ' + id); return l; }

export function inside(l, x, z, r = 0) {
  if (l.round && Math.hypot(x, z) > l.round - r) return false;
  for (const a of l.areas) if (x >= a[0] + r && x <= a[2] - r && z >= a[1] + r && z <= a[3] - r) return true;
  // seams between areas
  if (r > 0) {
    const raw = (px, pz) => l.areas.some(a => px >= a[0] && px <= a[2] && pz >= a[1] && pz <= a[3]);
    return raw(x - r, z) && raw(x + r, z) && raw(x, z - r) && raw(x, z + r);
  }
  return false;
}
export function blocked(l, x, z, r) {
  for (const b of l.blocks) {
    if (b.length === 3) { if (Math.hypot(x - b[0], z - b[1]) < b[2] + r) return b; }
    else if (x > b[0] - r && x < b[2] + r && z > b[1] - r && z < b[3] + r) return b;
  }
  return null;
}
export const free = (l, x, z, r = 0.3) => inside(l, x, z, r) && !blocked(l, x, z, r);

// Slide along walls and around blockers.
export function moveBody(l, p, dx, dz, r = 0.3) {
  const n = Math.max(1, Math.ceil(Math.hypot(dx, dz) / 0.2)); dx /= n; dz /= n;
  for (let i = 0; i < n; i++) {
    if (free(l, p.x + dx, p.z + dz, r)) { p.x += dx; p.z += dz; continue; }
    if (!free(l, p.x, p.z, r)) { // started inside something: walk out freely
      if (inside(l, p.x + dx, p.z + dz, 0)) { p.x += dx; p.z += dz; } continue;
    }
    if (free(l, p.x + dx, p.z, r)) p.x += dx;
    else if (free(l, p.x, p.z + dz, r)) p.z += dz;
    else { // nudge around round blockers
      const b = blocked(l, p.x + dx, p.z + dz, r);
      if (b && b.length === 3) {
        let nx = p.x - b[0], nz = p.z - b[1]; const d = Math.hypot(nx, nz) || 1; nx /= d; nz /= d;
        let tx = -nz, tz = nx; if (tx * dx + tz * dz < 0) { tx = -tx; tz = -tz; }
        const s = Math.hypot(dx, dz); if (free(l, p.x + tx * s, p.z + tz * s, r)) { p.x += tx * s; p.z += tz * s; }
      }
    }
  }
}

// Coarse grid path for followers, chasers and the autopilot.
const grids = new Map();
function grid(l) {
  if (grids.has(l)) return grids.get(l);
  const x0 = Math.min(...l.areas.map(a => a[0])), z0 = Math.min(...l.areas.map(a => a[1])), x1 = Math.max(...l.areas.map(a => a[2])), z1 = Math.max(...l.areas.map(a => a[3]));
  const c = Math.max(0.4, Math.max(x1 - x0, z1 - z0) / 220), w = Math.ceil((x1 - x0) / c) + 1, h = Math.ceil((z1 - z0) / c) + 1, ok = new Uint8Array(w * h);
  for (let j = 0; j < h; j++) for (let i = 0; i < w; i++) ok[j * w + i] = free(l, x0 + i * c, z0 + j * c, 0.36) ? 1 : 0;
  const g = { x0, z0, c, w, h, ok }; grids.set(l, g); return g;
}
export function clearLine(l, ax, az, bx, bz, r = 0.33) {
  const d = Math.hypot(bx - ax, bz - az), n = Math.ceil(d / 0.3);
  for (let i = 1; i < n; i++) { const t = i / n; if (!free(l, ax + (bx - ax) * t, az + (bz - az) * t, r)) return false; }
  return true;
}
export function findPath(l, ax, az, bx, bz) {
  if (clearLine(l, ax, az, bx, bz)) return [[bx, bz]];
  const g = grid(l), cell = (x, z) => {
    let i = Math.max(0, Math.min(g.w - 1, Math.round((x - g.x0) / g.c))), j = Math.max(0, Math.min(g.h - 1, Math.round((z - g.z0) / g.c)));
    if (g.ok[j * g.w + i]) return j * g.w + i;
    for (let r = 1; r < 12; r++) for (let dj = -r; dj <= r; dj++) for (let di = -r; di <= r; di++) {
      const a = i + di, b = j + dj; if (a >= 0 && b >= 0 && a < g.w && b < g.h && g.ok[b * g.w + a]) return b * g.w + a;
    }
    return j * g.w + i;
  };
  const s = cell(ax, az), t = cell(bx, bz), prev = new Int32Array(g.w * g.h).fill(-1), q = [s]; prev[s] = s;
  for (let k = 0; k < q.length; k++) {
    const u = q[k]; if (u === t) break; const i = u % g.w, j = (u / g.w) | 0;
    for (const [di, dj] of [[1, 0], [-1, 0], [0, 1], [0, -1], [1, 1], [1, -1], [-1, 1], [-1, -1]]) {
      const a = i + di, b = j + dj; if (a < 0 || b < 0 || a >= g.w || b >= g.h) continue; const v = b * g.w + a;
      if (prev[v] >= 0 || !g.ok[v]) continue; prev[v] = u; q.push(v);
    }
  }
  if (prev[t] < 0) return [[bx, bz]];
  const pts = []; for (let u = t; u !== s; u = prev[u]) pts.push([g.x0 + (u % g.w) * g.c, g.z0 + ((u / g.w) | 0) * g.c]);
  pts.reverse();
  const out = []; let cx = ax, cz = az, k = 0;
  while (k < pts.length) {
    let m = Math.min(pts.length - 1, k + 40); while (m > k && !clearLine(l, cx, cz, pts[m][0], pts[m][1])) m--;
    out.push(pts[m]); [cx, cz] = pts[m]; k = m + 1;
  }
  out.push([bx, bz]); return out;
}
