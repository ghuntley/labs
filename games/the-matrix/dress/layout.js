// Reads the structure of a set from its triangles: reachable floor, wall bases, corners,
// ledges and table tops, ceilings, doorways and stairs. Pure.
import { F } from './soup.js';
import { TUNE } from './tuning.js';
import { clamp } from './util.js';

const D4 = [[1, 0], [-1, 0], [0, 1], [0, -1]];
const D8 = [[1, 0], [1, 1], [0, 1], [-1, 1], [-1, 0], [-1, -1], [0, -1], [1, -1]];
const BLOCK = F.SOLID | F.HIDDEN;

export const K = { ROUTE: 1, WALK: 2, ANCHOR: 4, USE: 8, FIGHT: 16, LIE: 32, DOOR: 64, STAIR: 128, COVER: 256, PROP: 512, KEEP: 1024, EDGE: 2048, OUT: 4096, HARD: 8192, NODECAL: 16384, TAKEN: 32768 };

// o: {box, seeds:[[x,y,z]], cell, maxCells, reach, world, clip}
export function analyse(soup, o) {
  const box = o.box, seeds = o.seeds || [];
  const spanX = box[3] - box[0], spanZ = box[5] - box[2];
  const maxCells = o.maxCells || 40000;
  let cell = o.cell || TUNE.cellM;
  // expected coverage: the area within reach of the seeds
  const reach = o.reach || 20;
  const est = Math.min(spanX * spanZ, Math.max(1, seeds.length) * reach * reach * 0.6 + reach * reach * 2);
  while (est / (cell * cell) > maxCells * 1.6 && cell < 1) cell += 0.05;
  const W = Math.max(1, Math.ceil(spanX / cell)), H = Math.max(1, Math.ceil(spanZ / cell));
  const L = { soup, box, cell, W, H, x0: box[0], z0: box[2], nodes: [], cols: new Map(), walls: [], corners: [], tops: [], doors: [], ceils: [], regions: [] };
  const step = Math.max(TUNE.stepM, cell * 0.7);
  const colKey = (i, j) => j * W + i;
  const cx = i => box[0] + (i + 0.5) * cell, cz = j => box[2] + (j + 0.5) * cell;
  const world = o.world;

  const find = (i, j, y, tol = 0.5) => {
    const c = L.cols.get(colKey(i, j)); if (!c) return null;
    let best = null, bd = tol;
    for (const n of c) { const d = Math.abs(n.y - y); if (d <= bd) { bd = d; best = n; } }
    return best;
  };
  L.find = (x, y, z, tol) => find(Math.floor((x - L.x0) / cell), Math.floor((z - L.z0) / cell), y, tol);
  L.near = (x, y, z, r = 1, tol = 1) => {
    const i0 = Math.floor((x - L.x0) / cell), j0 = Math.floor((z - L.z0) / cell), R = Math.ceil(r / cell);
    let best = null, bd = Infinity;
    for (let j = j0 - R; j <= j0 + R; j++) for (let i = i0 - R; i <= i0 + R; i++) {
      const n = find(i, j, y, tol); if (!n) continue;
      const d = Math.hypot(n.x - x, n.z - z) + Math.abs(n.y - y) * 0.5; if (d < bd) { bd = d; best = n; }
    }
    return best;
  };
  // The floor beneath a point, looking a little sideways for points on walls.
  L.under = (x, y, z) => {
    const i0 = Math.floor((x - L.x0) / cell), j0 = Math.floor((z - L.z0) / cell);
    for (let R = 0; R <= 3; R++) {
      let best = null;
      for (let j = j0 - R; j <= j0 + R; j++) for (let i = i0 - R; i <= i0 + R; i++) {
        if (Math.max(Math.abs(i - i0), Math.abs(j - j0)) !== R) continue;
        const c = L.cols.get(colKey(i, j)); if (!c) continue;
        for (const n of c) if (n.y < y + 0.4 && n.y > y - 10 && (!best || n.y > best.y)) best = n;
      }
      if (best) return best;
    }
    return null;
  };
  L.around = (x, y, z, r, fn, tol = 1.2) => {
    const i0 = Math.max(0, Math.floor((x - r - L.x0) / cell)), i1 = Math.min(W - 1, Math.floor((x + r - L.x0) / cell));
    const j0 = Math.max(0, Math.floor((z - r - L.z0) / cell)), j1 = Math.min(H - 1, Math.floor((z + r - L.z0) / cell));
    for (let j = j0; j <= j1; j++) for (let i = i0; i <= i1; i++) {
      const c = L.cols.get(colKey(i, j)); if (!c) continue;
      for (const n of c) if (Math.abs(n.y - y) <= tol && (n.x - x) ** 2 + (n.z - z) ** 2 <= r * r) fn(n);
    }
  };

  // The collision world may hold invisible walls and solid volumes the eye cannot see.
  const colBlocked = (x, y, z) => {
    if (!world) return false;
    for (const c of world.near(x, z, 0)) {
      if (!c.walk || c.type === 'ramp' || c.y1 <= y + 0.45 || c.y0 >= y + 1.2) continue;
      const dx = x - c.x, dz = z - c.z;
      if (c.type === 'cyl') { if (dx * dx + dz * dz < c.r * c.r) return true; continue; }
      if (Math.abs(dx * c.cos - dz * c.sin) < c.hx && Math.abs(dx * c.sin + dz * c.cos) < c.hz) return true;
    }
    return false;
  };

  const floorAt = (x, y, z, up, down) => {
    // topmost upward face in range that has room above it
    const col = soup.column(x, z, y - down, y + up + 0.05, F.SOLID, _col);
    for (let k = 0; k < col.length; k++) {
      const h = col[k];
      if (h.y > y + up) { if (h.ny > 0.5) return null; continue; }
      if (h.ny > 0.6 || (soup.flags[h.t] & F.DOUBLE && Math.abs(h.ny) > 0.6)) return { y: h.y, t: h.t };
      if (h.ny < -0.3 && k + 1 < col.length && col[k + 1].y < h.y - 0.05) return null; // underside of something solid
    }
    return null;
  };

  const addNode = (i, j, y, t, d) => {
    const x = cx(i), z = cz(j);
    const up = soup.above(x, y + 0.3, z, 30, F.SOLID);
    const n = { id: L.nodes.length, i, j, x, y, z, t, s: soup.surf(t), fl: soup.flags[t], ceil: up ? up.y : Infinity, ct: up ? up.t : -1, d, nb: [null, null, null, null], k: 0, clear: 0, wall: null, region: -1, taken: 0 };
    L.nodes.push(n);
    const key = colKey(i, j); let c = L.cols.get(key); if (!c) L.cols.set(key, c = []); c.push(n);
    return n;
  };

  // ---------------------------------------------------------- flood fill
  const queue = [];
  for (const s of seeds) {
    const i = Math.floor((s[0] - L.x0) / cell), j = Math.floor((s[2] - L.z0) / cell);
    if (i < 0 || j < 0 || i >= W || j >= H) continue;
    if (find(i, j, s[1], 0.8)) continue;
    let f = null, fi = i, fj = j;
    for (const [di, dj] of [[0, 0], ...D8, [2, 0], [-2, 0], [0, 2], [0, -2]]) {
      const a = i + di, b = j + dj; if (a < 0 || b < 0 || a >= W || b >= H) continue;
      const h = soup.below(cx(a), s[1] + 0.5, cz(b), 3.5);
      if (!h) continue;
      const up = soup.above(cx(a), h.y + 0.3, cz(b), 1.2);
      if (up) continue;
      f = h; fi = a; fj = b; break;
    }
    if (f && world?.ground) {
      // a seed on a bed, desk or seat: start from the floor beside it
      const gr = world.ground(cx(fi), f.y, cz(fj), 0.1);
      const soft = soup.flags[f.t] & F.SOFT;
      if ((gr && f.y - gr.y > 0.35 && f.y - gr.y < 1.6) || (soft && (!gr || f.y - gr.y > 0.2))) {
        const gy = gr && f.y - gr.y > 0.2 ? gr.y : f.y - 0.5;
        let alt = null;
        for (let R = 1; R <= Math.ceil(1.6 / cell) && !alt; R++) for (const [di, dj] of D8) {
          const a = fi + di * R, b = fj + dj * R; if (a < 0 || b < 0 || a >= W || b >= H) continue;
          const h = soup.below(cx(a), f.y - 0.25, cz(b), 1.4);
          if (h && Math.abs(h.y - gy) < 0.4 && !(soup.flags[h.t] & F.SOFT) && !soup.above(cx(a), h.y + 0.3, cz(b), 1.2)) { alt = h; fi = a; fj = b; break; }
        }
        if (alt) f = alt; else if (soft) f = null;
      }
    }
    if (!f || find(fi, fj, f.y, 0.8)) continue;
    queue.push(addNode(fi, fj, f.y, f.t, 0));
  }
  const maxD = Math.ceil(reach / cell);
  const probeH = [0.45, 1.2];
  for (let q = 0; q < queue.length; q++) {
    const n = queue[q];
    for (let e = 0; e < 4; e++) {
      if (n.nb[e]) continue;
      const i = n.i + D4[e][0], j = n.j + D4[e][1];
      if (i < 0 || j < 0 || i >= W || j >= H) continue;
      const opp = e ^ 1;
      let m = find(i, j, n.y, step);
      if (!m && (n.d >= maxD || L.nodes.length >= maxCells)) { n.k |= K.OUT; continue; }
      let y, t;
      if (m) y = m.y;
      else {
        const f = floorAt(cx(i), n.y, cz(j), step, step);
        if (!f) continue;
        y = f.y; t = f.t;
        if (y - n.y > 0.12 && soup.flags[t] & (F.SOFT | F.NOSTAND)) continue; // bedding and clutter
        if (soup.above(cx(i), y + 0.25, cz(j), TUNE.headroomM - 0.45, F.SOLID)) continue;
        if (colBlocked(cx(i), y, cz(j))) continue;
      }
      const top = Math.max(n.y, y);
      let hit = false;
      for (const h of probeH) if (soup.ray(n.x, top + h, n.z, D4[e][0], 0, D4[e][1], cell, F.SOLID)) { hit = true; break; }
      if (hit) continue;
      if (!m) { m = addNode(i, j, y, t, n.d + 1); queue.push(m); }
      n.nb[e] = m; m.nb[opp] = n;
    }
  }

  // ---------------------------------------------------------- clearance from obstacles
  const front = [];
  for (const n of L.nodes) {
    n.clear = Infinity;
    for (let e = 0; e < 4; e++) if (!n.nb[e]) { n.clear = cell / 2; front.push(n); break; }
  }
  for (let q = 0; q < front.length; q++) {
    const n = front[q];
    for (const m of n.nb) if (m && m.clear > n.clear + cell) { m.clear = n.clear + cell; front.push(m); }
  }
  for (const n of L.nodes) if (n.clear === Infinity) n.clear = 10;

  // regions: connected floor at one level
  for (const n of L.nodes) {
    if (n.region >= 0) continue;
    const R = { id: L.regions.length, nodes: [n], y: n.y, x0: n.x, x1: n.x, z0: n.z, z1: n.z, kinds: {} };
    n.region = R.id; L.regions.push(R);
    for (let q = 0; q < R.nodes.length; q++) {
      const a = R.nodes[q];
      R.x0 = Math.min(R.x0, a.x); R.x1 = Math.max(R.x1, a.x); R.z0 = Math.min(R.z0, a.z); R.z1 = Math.max(R.z1, a.z);
      R.kinds[a.s.kind] = (R.kinds[a.s.kind] || 0) + 1;
      for (const b of a.nb) if (b && b.region < 0 && Math.abs(b.y - a.y) < 0.06) { b.region = R.id; R.nodes.push(b); }
    }
    R.area = R.nodes.length * cell * cell;
    R.kind = Object.entries(R.kinds).sort((a, b) => b[1] - a[1])[0][0];
  }

  // stairs and drops
  const narrow = r => Math.min(r.x1 - r.x0, r.z1 - r.z0) < 0.9 || r.area < 3;
  // which way each narrow region connects: a tread has a step up on one side and down on the other
  for (const R of L.regions) { R.up = false; R.down = false; }
  for (const n of L.nodes) for (const m of n.nb) if (m && m.region !== n.region && Math.abs(m.y - n.y) > 0.08) { if (m.y > n.y) L.regions[n.region].up = true; else L.regions[n.region].down = true; }
  const tread = r => narrow(r) && r.up && r.down && r.area > 0.12 && Math.max(r.x1 - r.x0, r.z1 - r.z0) >= 0.45;
  for (const n of L.nodes) {
    for (const m of n.nb) if (m && Math.abs(m.y - n.y) > 0.08) {
      const ra = L.regions[n.region], rb = L.regions[m.region];
      // a kerb joins two broad areas; stair treads are narrow and climb
      if (tread(ra) || tread(rb)) { n.k |= K.STAIR; m.k |= K.STAIR; }
      else if (!narrow(ra) && !narrow(rb)) n.kerb = m;
    }
    if (Math.abs(soup.N[n.t * 3 + 1]) < 0.97 && !/ground|rock/.test(n.s.kind) && !(n.fl & F.SOFT)) n.k |= K.STAIR;
  }
  for (const R of L.regions) if (tread(R)) for (const n of R.nodes) n.k |= K.STAIR;
  // small landings at the head of a flight belong to the stairs
  for (const R of L.regions) if (tread(R)) for (const n of R.nodes) for (const m of n.nb) if (m && m.y > n.y + 0.08) { const Q = L.regions[m.region]; if (!tread(Q) && Q.area < 8) Q.landing = true; }
  for (const R of L.regions) if (R.landing) for (const n of R.nodes) n.k |= K.STAIR;

  findWalls(L);
  findDoors(L);
  findTops(L, o);
  return L;
}
const _col = [];

// ---------------------------------------------------------- walls
function findWalls(L) {
  const { soup, cell } = L;
  const hits = [];
  const reachP = cell * 1.6 + 0.3;
  for (const n of L.nodes) {
    for (let e = 0; e < 4; e++) {
      if (n.nb[e]) continue;
      const [dx, dz] = D4[e];
      if (n.k & K.OUT && n.d > 0) { const i = n.i + dx, j = n.j + dz; if (i >= 0 && j >= 0 && i < L.W && j < L.H && !soup.ray(n.x, n.y + 1, n.z, dx, 0, dz, reachP)) continue; }
      // probe at several heights; furniture and walls differ in how tall they are
      let lo = soup.ray(n.x, n.y + 0.3, n.z, dx, 0, dz, reachP + 0.4), mid = soup.ray(n.x, n.y + 1.1, n.z, dx, 0, dz, reachP + 0.4), hi = soup.ray(n.x, n.y + 1.9, n.z, dx, 0, dz, reachP + 0.6);
      const h = mid || lo || hi;
      if (!h) { n.k |= K.EDGE; continue; }
      if (h.flags & F.THING) continue;
      if (Math.abs(h.n[1]) > 0.35) continue;
      const l = Math.hypot(h.n[0], h.n[2]); if (l < 0.5) continue;
      const nx = h.n[0] / l, nz = h.n[2] / l;
      // only the probe most aligned with the wall speaks for it
      if (Math.abs(nx * dx + nz * dz) < 0.7) continue;
      // the face at chest height is the wall; a plinth or skirting below it only pushes things out
      const base = h, foot = lo && mid && Math.abs(lo.d - mid.d) < 0.3 ? lo : h;
      hits.push({ n, e, h: base, foot, mid, lo, hi, nx, nz, off: base.p[0] * nx + base.p[2] * nz, u: base.p[0] * nz - base.p[2] * nx });
    }
  }
  // group by plane
  const planes = new Map();
  for (const h of hits) {
    const a = Math.round(Math.atan2(h.nx, h.nz) / (Math.PI / 36));
    const key = a + ':' + Math.round(h.off / 0.12) + ':' + Math.round(h.n.y / 1.0);
    let p = planes.get(key); if (!p) planes.set(key, p = []); p.push(h);
  }
  // merge neighbouring offset buckets of the same angle
  const keys = [...planes.keys()].sort();
  for (const k of keys) {
    const p = planes.get(k); if (!p) continue;
    const [a, o, y] = k.split(':').map(Number);
    for (const k2 of [`${a}:${o + 1}:${y}`, `${a}:${o}:${y + 1}`]) { const q = planes.get(k2); if (q) { p.push(...q); planes.delete(k2); } }
  }
  for (const p of planes.values()) {
    p.sort((a, b) => a.u - b.u);
    let run = [p[0]];
    const flush = () => { if (run.length) makeWall(L, run); run = []; };
    for (let i = 1; i < p.length; i++) {
      const a = p[i - 1], b = p[i], gap = b.u - a.u;
      if (gap > cell * 2.2 || Math.abs(b.n.y - run[0].n.y) > 0.3) flush();
      else if (gap > cell * 0.5) {
        // a partition between the two probes splits the wall
        const dx = b.n.x - a.n.x, dz = b.n.z - a.n.z, l = Math.hypot(dx, dz);
        if (l > 1e-3 && soup.ray(a.n.x, a.n.y + 1.1, a.n.z, dx / l, 0, dz / l, l)) flush();
      }
      run.push(b);
    }
    flush();
  }
  L.walls.sort((a, b) => b.len - a.len || a.x - b.x || a.z - b.z);
  L.walls.forEach((w, i) => (w.id = i));
  // inside corners, including T junctions
  for (const A of L.walls) for (const end of [0, 1]) {
    const pa = A.at(end ? A.len : 0), ma = A.at(A.len / 2);
    for (const B of L.walls) {
      if (B === A || Math.abs(B.y - A.y) > 0.4) continue;
      if (Math.abs(A.nx * B.nx + A.nz * B.nz) > 0.5) continue;
      const dA = (pa[0] * B.nx + pa[2] * B.nz) - B.off; if (Math.abs(dA) > cell * 2 + 0.3) continue;
      const det = A.nx * B.nz - A.nz * B.nx;
      const x = (A.off * B.nz - A.nz * B.off) / det, z = (A.nx * B.off - A.off * B.nx) / det;
      const ub = x * B.tx + z * B.tz - B.u0; if (ub < -cell * 2 - 0.3 || ub > B.len + cell * 2 + 0.3) continue;
      // inside corner: A runs out in front of B and B continues in front of A
      if ((ma[0] - x) * B.nx + (ma[2] - z) * B.nz < 0.2) continue;
      const along = A.nx * B.tx + A.nz * B.tz, room = along > 0 ? B.len - ub : ub;
      if (room < 0.4) continue;
      if (L.corners.some(c => Math.abs(c.y - A.y) < 0.5 && Math.hypot(c.x - x, c.z - z) < 0.4 && c.dx * (A.nx + B.nx) + c.dz * (A.nz + B.nz) > 0)) continue;
      const l = Math.hypot(A.nx + B.nx, A.nz + B.nz), dx = (A.nx + B.nx) / l, dz = (A.nz + B.nz) / l;
      const node = L.near(x + dx * 0.5, A.y, z + dz * 0.5, 0.8);
      if (!node) continue;
      const C = { x, y: A.y, z, dx, dz, a: A, b: B, node, h: Math.min(A.h, B.h) };
      L.corners.push(C); A.ends[end] = C;
      if (ub < 0.5) B.ends[0] ||= C; else if (ub > B.len - 0.5) B.ends[1] ||= C;
      break;
    }
  }
}

function makeWall(L, run) {
  const { soup, cell } = L;
  let nx = 0, nz = 0; for (const h of run) { nx += h.nx; nz += h.nz; }
  const l = Math.hypot(nx, nz); nx /= l; nz /= l;
  const ys = run.map(h => h.n.y).sort((a, b) => a - b), y = ys[ys.length >> 1];
  // snap near-axial walls
  if (Math.abs(nx) > 0.9995) { nx = Math.sign(nx); nz = 0; } else if (Math.abs(nz) > 0.9995) { nz = Math.sign(nz); nx = 0; }
  const offs = run.map(h => h.h.p[0] * nx + h.h.p[2] * nz).sort((a, b) => a - b);
  const off = offs[offs.length >> 1];
  const feet = run.map(h => h.foot.p[0] * nx + h.foot.p[2] * nz).sort((a, b) => a - b);
  const front = Math.max(offs[Math.floor((offs.length - 1) * 0.9)], feet[Math.floor((feet.length - 1) * 0.8)]);
  // tangent: to the right when facing the wall
  const tx = nz, tz = -nx;
  const us = run.map(h => h.h.p[0] * tx + h.h.p[2] * tz);
  let u0 = Math.min(...us) - cell / 2, u1 = Math.max(...us) + cell / 2;
  const P = (u, d = 0, h = 0) => [tx * u + nx * (off + d), y + h, tz * u + nz * (off + d)];
  const onWall = (u, h, tol = 0.12) => { const p = P(u, 0.4, h); const r = soup.ray(p[0], p[1], p[2], -nx, 0, -nz, 0.4 + tol + 0.05); return r && Math.abs(r.d - 0.4) <= tol ? r : null; };
  const midH = run.filter(h => h.mid).length > run.length / 2 ? 1.1 : 0.3;
  // refine the ends
  const refine = (u, dir) => {
    let a = u - dir * cell / 2, b = u + dir * cell * 1.5;
    if (!onWall(a, midH)) return u;
    // stop at a wall that crosses in front
    const s = P(a, 0.15, midH), stop = soup.ray(s[0], s[1], s[2], tx * dir, 0, tz * dir, cell * 2);
    if (stop) b = a + dir * stop.d;
    if (stop && onWall(b - dir * 0.01, midH)) return b;
    for (let i = 0; i < 6; i++) { const m = (a + b) / 2; if (onWall(m, midH)) a = m; else b = m; }
    return a;
  };
  u0 = refine(u0, -1); u1 = refine(u1, 1);
  const len = u1 - u0; if (len < 0.3) return;
  // height profile
  const samples = Math.max(2, Math.min(8, Math.round(len / 1.5)));
  const hs = [];
  for (let s = 0; s < samples; s++) {
    const u = u0 + (s + 0.37) / samples * len;
    let h = 0.3, miss = 0, top = 0;
    const lim = Math.min(8, (run[0].n.ceil - y) + 0.2);
    let st = 0.25;
    while (h < lim) { if (onWall(u, h, 0.25)) { top = h; miss = 0; } else if (++miss > 2 && top > 0) break; else if (miss > 5) break; st = h < 3 ? 0.25 : 0.5; h += st; }
    if (top > 0) {
      if (top + st >= lim - 0.25 && lim < 8 && onWall(u, lim - 0.25, 0.2)) top = lim - 0.2;
      else { let a = top, b = Math.min(top + st, lim); for (let i = 0; i < 3; i++) { const m = (a + b) / 2; if (onWall(u, m, 0.2)) a = m; else b = m; } top = a; }
    }
    hs.push(top);
  }
  hs.sort((a, b) => a - b);
  let height = hs[hs.length >> 1];
  // railings, bars and shelving are mostly holes: find where the solid part ends
  let solid = 1;
  if (height > 0.5) {
    const cols = Math.max(5, Math.min(13, Math.round(len / 0.2))), rows = Math.max(3, Math.min(10, Math.round(height / 0.3)));
    let hit = 0, tot = 0, open = -1;
    for (let j = 0; j < rows; j++) {
      const h = 0.2 + (j + 0.5) / rows * (height - 0.3); let k = 0;
      for (let i = 0; i < cols; i++) if (onWall(u0 + (i + 0.5 + ((i * 7 + j * 3) % 5) * 0.11 - 0.2) / cols * len, h + ((i % 3) - 1) * 0.04, 0.25)) k++;
      hit += k; tot += cols;
      if (open < 0 && k < cols * 0.5) open = h; else if (k >= cols * 0.7) open = -1;
    }
    solid = hit / tot;
    if (solid < 0.6 && open > 0) height = Math.max(0, open - (height - 0.3) / rows / 2);
  }
  const kinds = new Map(); for (const h of run) { const s = (h.mid || h.h).s; kinds.set(s, (kinds.get(s) || 0) + 1); }
  const s = [...kinds.entries()].sort((a, b) => b[1] - a[1])[0][0];
  const c = P((u0 + u1) / 2);
  // a free-standing block, such as a speaker stack or a cabinet, has floor or air close behind it
  const mid = P((u0 + u1) / 2, -1.6, 1.2), back = L.find(mid[0], y, mid[2], 0.5);
  const block = !!back && len < 3.5 && !soup.ray(mid[0], mid[1], mid[2], nx, 0, nz, 0.3);
  // racks and consoles: a short face that stops below the ceiling and carries indicator lights
  let gear = false;
  if (len < 5 && height > 1 && height < 2.7 && run[0].n.ceil - y > height + 0.4 && /metal|painted|generic|plastic|glow|trim/.test(s.kind)) {
    const q = P((u0 + u1) / 2, 0, height / 2 + 0.2);
    gear = !!soup.overlaps(q[0], q[1], q[2], tx, tz, len / 2, Math.max(0.2, height / 2 - 0.2), 0.2, F.GLOW);
  }
  const w = {
    id: 0, nx, nz, tx, tz, off, solid, block, gear, front: front - off, u0, len, y, h: height, x: c[0], z: c[2], s, kind: s.kind, yaw: Math.atan2(nx, nz),
    tall: height >= TUNE.minWallM, nodes: run.map(h => h.n), ends: [null, null], indoor: run[0].n.ceil - y < 12,
    at: (u, d = 0, h = 0) => P(u0 + u, d, h),
    hit: (u, h, tol) => onWall(u0 + u, h, tol),
  };
  for (const h of run) if (!h.n.wall || h.n.wall.len < len) h.n.wall = w;
  L.walls.push(w);
}

// ---------------------------------------------------------- doorways
// A doorway is a gap between two collinear walls, or a short narrow passage that opens on both sides.
function findDoors(L) {
  const { cell, soup } = L;
  const [wmin, wmax] = TUNE.doorWidthM;
  const add = (x, y, z, w, nx, nz) => {
    if (L.doors.some(d => Math.abs(d.y - y) < 1 && Math.hypot(d.x - x, d.z - z) < 1.2)) return;
    L.doors.push({ x, y, z, w, nx, nz });
  };
  const tall = L.walls.filter(w => w.h > 1.7);
  for (const A of tall) for (const dir of [1, -1]) {
    // look along the wall line for where it resumes
    const end = dir > 0 ? A.len : 0, tx = A.tx * dir, tz = A.tz * dir;
    const s = A.at(end - dir * 0.05, -0.08, 1.1);
    const out = soup.ray(s[0], s[1], s[2], tx, 0, tz, 0.5);
    const from = out ? out.d - 0.05 : 0;
    const o = A.at(end + dir * (from + 0.02), -0.08, 1.1);
    const hit = soup.ray(o[0], o[1], o[2], tx, 0, tz, wmax);
    if (!hit) continue;
    const w = hit.d + 0.02; if (w < wmin) continue;
    const c = A.at(end + dir * (from + w / 2), -0.08, 0);
    // outdoors only gaps with a lintel count
    if (!A.indoor && !soup.above(c[0], A.y + 1.5, c[2], 2.5)) continue;
    const f = L.find(c[0] + A.nx * 0.7, A.y, c[2] + A.nz * 0.7, 0.5), b = L.find(c[0] - A.nx * 0.9, A.y, c[2] - A.nz * 0.9, 0.5);
    if (!f || !b) continue;
    if (soup.ray(f.x, A.y + 1.1, f.z, (b.x - f.x) / Math.hypot(b.x - f.x, b.z - f.z), 0, (b.z - f.z) / Math.hypot(b.x - f.x, b.z - f.z), Math.hypot(b.x - f.x, b.z - f.z))) continue;
    add(c[0], A.y, c[2], w, A.nx, A.nz);
  }
  const runLen = (n, e, cap) => { let k = 0, m = n; while (m.nb[e] && k < cap) { m = m.nb[e]; k++; } return k; };
  const cap = Math.ceil(wmax / cell) + 1;
  const d = Math.max(2, Math.round(1.25 / cell));
  for (const n of L.nodes) {
    if (n.clear > wmax / 2 + cell) continue;
    for (const ax of [0, 2]) {
      const a = runLen(n, ax, cap); if (a >= cap) continue;
      const b = runLen(n, ax + 1, cap); if (b >= cap || Math.abs(a - b) > 1) continue;
      const w = (a + b + 1) * cell;
      if (w < wmin - cell || w > wmax) continue;
      const along = ax === 0 ? 2 : 0;
      const width = m => (runLen(m, ax, cap * 2) + runLen(m, ax + 1, cap * 2) + 1) * cell;
      const walk = e => { let m = n; for (let i = 0; i < d; i++) { if (!m.nb[e]) return null; m = m.nb[e]; } return m; };
      const f = walk(along), g = walk(along + 1);
      if (!f || !g) continue;
      const open = width(f) > w + 0.9, open2 = width(g) > w + 0.9;
      const lintel = n.ceil - n.y < 2.9 && (f.ceil > n.ceil + 0.25 || g.ceil > n.ceil + 0.25);
      if ((open && open2 && (n.ceil - n.y < 12 || lintel)) || (lintel && (open || open2))) add(n.x, n.y, n.z, w, D4[along][0], D4[along][1]);
    }
  }
}

// ---------------------------------------------------------- ledges and tops
function findTops(L, o) {
  const { soup, cell } = L;
  const [hmin, hmax] = o.topRange || TUNE.topRangeM;
  const seen = new Set(), tops = [];
  const res = clamp(cell * 0.5, 0.1, 0.25);
  const key = (x, y, z) => `${Math.round(x / res)},${Math.round(y / 0.05)},${Math.round(z / res)}`;
  const stride = L.nodes.length > 20000 ? 2 : 1;
  let budget = o.topBudget || 30000;
  for (let q = 0; q < L.nodes.length; q += stride) {
    const n = L.nodes[q];
    if (n.clear > cell) continue;
    for (let e = 0; e < 4; e++) {
      if (n.nb[e]) continue;
      for (const d of [0.6, 1.2, 2]) {
        const x = n.x + D4[e][0] * (cell * d + 0.1), z = n.z + D4[e][1] * (cell * d + 0.1);
        const lim = Math.min(n.y + hmax, n.ceil - 0.3);
        const h = soup.below(x, lim, z, lim - (n.y + hmin));
        if (!h) continue;
        const gx = Math.round(x / res) * res, gz = Math.round(z / res) * res;
        if (seen.has(key(gx, h.y, gz))) break;
        if (soup.flags[h.t] & (F.NOSTAND | F.MOVING) || Math.abs(soup.N[h.t * 3 + 1]) < 0.97) break;
        if (L.find(x, h.y, z, 0.2)) break;
        const T = growTop(L, gx, h.y, gz, res, seen, key, n, Math.min(budget, 1500));
        budget -= T.cells.length;
        if (T.area >= 0.06) tops.push(T);
        break;
      }
    }
    if (budget <= 0) break;
  }
  L.tops = tops.sort((a, b) => b.area - a.area);
}

function growTop(L, x, y, z, res, seen, key, from, cap) {
  const { soup } = L;
  const cells = [], h0 = soup.below(x, y + 0.04, z, 0.08);
  const T = { cells, y, x, z, res, area: 0, floor: from.y, from, s: h0 ? soup.surf(h0.t) : from.s, x0: x, x1: x, z0: z, z1: z };
  seen.add(key(x, y, z));
  if (!h0) return T;
  cells.push([x, z]);
  for (let q = 0; q < cells.length && cells.length < cap; q++) {
    const [cx, cz] = cells[q];
    T.x0 = Math.min(T.x0, cx); T.x1 = Math.max(T.x1, cx); T.z0 = Math.min(T.z0, cz); T.z1 = Math.max(T.z1, cz);
    for (const [dx, dz] of D4) {
      const nx = cx + dx * res, nz = cz + dz * res, k = key(nx, y, nz);
      if (seen.has(k)) continue;
      const h = soup.below(nx, y + 0.3, nz, 0.34);
      if (!h || Math.abs(h.y - y) > 0.025 || soup.flags[h.t] & (F.NOSTAND | F.MOVING)) continue;
      if (soup.ray(cx, y + 0.06, cz, dx, 0, dz, res)) continue;
      seen.add(k); cells.push([nx, nz]);
    }
  }
  T.area = cells.length * res * res;
  let sx = 0, sz = 0; for (const c of cells) { sx += c[0]; sz += c[1]; }
  T.x = sx / cells.length; T.z = sz / cells.length;
  T.w = T.x1 - T.x0 + res; T.d = T.z1 - T.z0 + res;
  T.h = y - from.y;
  T.set = new Set(cells.map(c => Math.round(c[0] / res) + ',' + Math.round(c[1] / res)));
  T.has = (px, pz) => T.set.has(Math.round(px / res) + ',' + Math.round(pz / res));
  T.kind = T.s.kind;
  // facing: toward the floor it was found from
  T.yaw = Math.atan2(from.x - T.x, from.z - T.z);
  T.ledge = Math.min(T.w, T.d) < 0.4;
  return T;
}

export { BLOCK, D4, D8 };
