// Collision, line of sight, structural support and navigation over the map.
import { getMap, terrain, ground, deck, GX, GZ, CELL, OX, OZ, BX, BZ, WATER, POINTS, BASES } from './map.js';

const CS = 6, CW = Math.ceil(GX * CELL / CS), CD = Math.ceil(GZ * CELL / CS);
const cix = x => { const i = Math.floor((x - OX) / CS); return i < 0 ? 0 : i >= CW ? CW - 1 : i; };
const ciz = z => { const i = Math.floor((z - OZ) / CS); return i < 0 ? 0 : i >= CD ? CD - 1 : i; };

let GRID = null;
function grid() {
  if (GRID) return GRID;
  const m = getMap();
  GRID = Array.from({ length: CW * CD }, () => []);
  const all = [...m.pieces, ...m.solids];
  all.forEach((p, i) => { p.k = i; p.stamp = 0; });
  for (const p of all) for (let j = ciz(p.z0); j <= ciz(p.z1); j++) for (let i = cix(p.x0); i <= cix(p.x1); i++) GRID[j * CW + i].push(p);
  return GRID;
}
let stamp = 1;
// Nearest point of a turned box to (x, z), written to NEAR.
const NEAR = { x: 0, z: 0, inside: false };
function nearTurned(p, x, z) {
  const { c, s, hw, hd } = p.turn, dx = x - p.cx, dz = z - p.cz, u = dx * c + dz * s, v = dz * c - dx * s;
  let a = Math.max(-hw, Math.min(hw, u)), b = Math.max(-hd, Math.min(hd, v));
  NEAR.inside = a === u && b === v;
  if (NEAR.inside) b = v < 0 ? -hd : hd; // leave through a broad face
  NEAR.x = p.cx + a * c - b * s; NEAR.z = p.cz + a * s + b * c;
  return NEAR;
}

// Per-battle mutable state of the world's structures.
export class World {
  constructor() {
    this.map = getMap(); this.grid = grid();
    const n = this.map.pieces.length;
    this.hp = new Float32Array(n); this.dead = new Uint8Array(n);
    this.extra = []; // temporary blockers (mantlets)
    this.version = 0;
    this.reset();
  }
  reset() { this.map.pieces.forEach((p, i) => { this.hp[i] = p.hp; this.dead[i] = 0; }); this.extra.length = 0; this.version++; }
  alive(p) { return p.id === undefined || !this.dead[p.id]; }

  // Visit live boxes overlapping an xz rectangle.
  query(x0, z0, x1, z1, fn) {
    const s = ++stamp, i0 = cix(x0), i1 = cix(x1), j0 = ciz(z0), j1 = ciz(z1);
    for (let j = j0; j <= j1; j++) for (let i = i0; i <= i1; i++) {
      const c = this.grid[j * CW + i];
      for (let k = 0; k < c.length; k++) {
        const p = c[k];
        if (p.stamp === s) continue; p.stamp = s;
        if (p.id !== undefined && this.dead[p.id]) continue;
        if (p.x1 < x0 || p.x0 > x1 || p.z1 < z0 || p.z0 > z1) continue;
        if (fn(p) === false) return;
      }
    }
    for (const p of this.extra) if (!(p.x1 < x0 || p.x0 > x1 || p.z1 < z0 || p.z0 > z1)) if (fn(p) === false) return;
  }

  // Highest walkable surface under (x,z) no higher than yMax.
  floor(x, z, yMax, r = 0.2) {
    let f = ground(x, z);
    this.query(x - r, z - r, x + r, z + r, p => { if (!p.tree && p.y1 <= yMax && p.y1 > f) { if (p.turn) { const n = nearTurned(p, x, z); if (!n.inside && Math.hypot(n.x - x, n.z - z) > r) return; } f = p.y1; } });
    return f;
  }
  blocked(x, y, z, r, h, step = 0.5) {
    let hit = null;
    this.query(x - r, z - r, x + r, z + r, p => {
      if (p.y1 <= y + step || p.y0 >= y + h) return;
      let dx = x - Math.max(p.x0, Math.min(x, p.x1)), dz = z - Math.max(p.z0, Math.min(z, p.z1));
      if (p.turn) { const n = nearTurned(p, x, z); dx = n.inside ? 0 : x - n.x; dz = n.inside ? 0 : z - n.z; }
      if (dx * dx + dz * dz < r * r) { hit = p; return false; }
    });
    return hit;
  }
  // Push a vertical cylinder out of boxes. Mutates o.x/o.z. Returns the last box touched.
  collide(o, r, h, step = 0.5) {
    let hit = null;
    for (let it = 0; it < 2; it++) {
      let any = false;
      this.query(o.x - r, o.z - r, o.x + r, o.z + r, p => {
        if (p.y1 <= o.y + step || p.y0 >= o.y + h) return;
        if (p.turn) {
          const n = nearTurned(p, o.x, o.z), ex = o.x - n.x, ez = o.z - n.z, d = Math.hypot(ex, ez);
          if (!n.inside && d >= r) return;
          hit = p; any = true; const k = (n.inside ? -r : r) / (d || 1); o.x = n.x + ex * k; o.z = n.z + ez * k;
          return;
        }
        const cx = Math.max(p.x0, Math.min(o.x, p.x1)), cz = Math.max(p.z0, Math.min(o.z, p.z1));
        let dx = o.x - cx, dz = o.z - cz; const d2 = dx * dx + dz * dz;
        if (d2 >= r * r) return;
        hit = p; any = true;
        if (d2 > 1e-8) { const d = Math.sqrt(d2), k = (r - d) / d; o.x += dx * k; o.z += dz * k; }
        else {
          const l = o.x - p.x0, rr = p.x1 - o.x, t = o.z - p.z0, b = p.z1 - o.z, m = Math.min(l, rr, t, b);
          if (m === l) o.x = p.x0 - r; else if (m === rr) o.x = p.x1 + r; else if (m === t) o.z = p.z0 - r; else o.z = p.z1 + r;
        }
      });
      if (!any) break;
    }
    if (o.x < -BX) o.x = -BX; else if (o.x > BX) o.x = BX;
    if (o.z < -BZ) o.z = -BZ; else if (o.z > BZ) o.z = BZ;
    return hit;
  }

  // Ray against boxes. Returns distance or maxD; this.hitBox holds the box.
  // `side` lets a shot pass through its own side's mantlets
  rayBoxes(ox, oy, oz, dx, dy, dz, maxD, skipTrees = false, side = -1) {
    let best = maxD, hit = null;
    const s = ++stamp;
    const ix = 1 / (dx || 1e-9), iy = 1 / (dy || 1e-9), iz = 1 / (dz || 1e-9);
    const test = p => {
      let t0 = (p.x0 - ox) * ix, t1 = (p.x1 - ox) * ix; if (t0 > t1) { const t = t0; t0 = t1; t1 = t; }
      let u0 = (p.y0 - oy) * iy, u1 = (p.y1 - oy) * iy; if (u0 > u1) { const t = u0; u0 = u1; u1 = t; }
      if (u0 > t0) t0 = u0; if (u1 < t1) t1 = u1;
      u0 = (p.z0 - oz) * iz; u1 = (p.z1 - oz) * iz; if (u0 > u1) { const t = u0; u0 = u1; u1 = t; }
      if (u0 > t0) t0 = u0; if (u1 < t1) t1 = u1;
      if (t1 >= t0 && t1 >= 0 && t0 < best) {
        if (p.kind === 'fence' && skipTrees) return;
        best = Math.max(0, t0); hit = p;
      }
    };
    // walk the grid
    let i = Math.floor((ox - OX) / CS), j = Math.floor((oz - OZ) / CS);
    const si = dx > 0 ? 1 : -1, sj = dz > 0 ? 1 : -1;
    const tdx = Math.abs(CS * ix), tdz = Math.abs(CS * iz);
    let tmx = ((i + (si > 0 ? 1 : 0)) * CS + OX - ox) * ix, tmz = ((j + (sj > 0 ? 1 : 0)) * CS + OZ - oz) * iz;
    for (let n = 0; n < 200; n++) {
      if (i >= 0 && j >= 0 && i < CW && j < CD) {
        const c = this.grid[j * CW + i];
        for (let k = 0; k < c.length; k++) {
          const p = c[k];
          if (p.stamp === s) continue; p.stamp = s;
          if ((p.id !== undefined && this.dead[p.id]) || (skipTrees && p.tree)) continue;
          test(p);
        }
      }
      const tn = tmx < tmz ? tmx : tmz;
      if (tn > best) break;
      if (tmx < tmz) { i += si; tmx += tdx; } else { j += sj; tmz += tdz; }
    }
    for (const p of this.extra) {
      if (side >= 0 && p.gad?.team === side) continue;
      if (!p.turn) { test(p); continue; }
      const { c, s, hw, hd } = p.turn, rx = ox - p.cx, rz = oz - p.cz;
      let t0 = -1e9, t1 = 1e9;
      const slab = (o, d, lo, hi) => { const k = 1 / (d || 1e-9), a = (lo - o) * k, b = (hi - o) * k; t0 = Math.max(t0, Math.min(a, b)); t1 = Math.min(t1, Math.max(a, b)); };
      slab(rx * c + rz * s, dx * c + dz * s, -hw, hw); slab(rz * c - rx * s, dz * c - dx * s, -hd, hd); slab(oy, dy, p.y0, p.y1);
      if (t1 >= t0 && t1 >= 0 && t0 < best) { best = Math.max(0, t0); hit = p; }
    }
    this.hitBox = hit;
    return best;
  }
  rayGround(ox, oy, oz, dx, dy, dz, maxD) {
    let t = 0, prev = 0;
    const stepLen = maxD > 80 ? 2 : 1;
    while (t < maxD) {
      t = Math.min(maxD, t + stepLen);
      const x = ox + dx * t, y = oy + dy * t, z = oz + dz * t;
      if (y < ground(x, z)) {
        let a = prev, b = t;
        for (let k = 0; k < 6; k++) { const m = (a + b) / 2; if (oy + dy * m < ground(ox + dx * m, oz + dz * m)) b = m; else a = m; }
        return b;
      }
      prev = t;
    }
    return maxD;
  }
  ray(ox, oy, oz, dx, dy, dz, maxD, side = -1) {
    const b = this.rayBoxes(ox, oy, oz, dx, dy, dz, maxD, false, side);
    const g = this.rayGround(ox, oy, oz, dx, dy, dz, b);
    if (g < b) { this.hitBox = null; return g; }
    return b;
  }
  sees(ax, ay, az, bx, by, bz, side = -1) {
    const dx = bx - ax, dy = by - ay, dz = bz - az, d = Math.hypot(dx, dy, dz);
    if (d < 0.01) return true;
    const ux = dx / d, uy = dy / d, uz = dz / d;
    if (this.rayBoxes(ax, ay, az, ux, uy, uz, d, true, side) < d) return false;
    const n = Math.min(8, Math.floor(d / 8));
    for (let k = 1; k <= n; k++) { const t = k / (n + 1); if (ay + dy * t < terrain(ax + dx * t, az + dz * t)) return false; }
    return true;
  }

  // Damage a piece. Returns a list of destroyed ids (including collapses) or null.
  damage(id, amt) {
    const p = this.map.pieces[id];
    if (!p || this.dead[id] || !isFinite(p.hp) || amt <= 0) return null;
    this.hp[id] -= amt;
    if (this.hp[id] > 0) return null;
    this.dead[id] = 1; this.version++;
    const out = [id];
    this.settle(p.g, out);
    return out;
  }
  blast(x, y, z, r, amt, out = []) {
    const hitG = new Set(), ids = [];
    this.query(x - r, z - r, x + r, z + r, p => { if (p.id !== undefined && isFinite(p.hp)) ids.push(p); });
    for (const p of ids) {
      const dx = x - Math.max(p.x0, Math.min(x, p.x1)), dy = y - Math.max(p.y0, Math.min(y, p.y1)), dz = z - Math.max(p.z0, Math.min(z, p.z1));
      const d = Math.hypot(dx, dy, dz);
      if (d > r) continue;
      this.hp[p.id] -= amt * (1 - 0.6 * d / r);
      if (this.hp[p.id] <= 0) { this.dead[p.id] = 1; out.push(p.id); hitG.add(p.g); }
    }
    if (hitG.size) { this.version++; for (const g of hitG) this.settle(g, out); }
    return out;
  }
  // Drop whatever has lost its footing.
  settle(gid, out) {
    const g = this.map.groups[gid], P = this.map.pieces;
    if (g.kind === 'scatter' || !g.n) return;
    const a = g.first, b = a + g.n;
    let roots = 0, lost = 0;
    for (let i = a; i < b; i++) if (P[i].rooted) { roots++; if (this.dead[i]) lost++; }
    const doomed = (g.kind === 'house' || g.kind === 'tower' || g.kind === 'watch' || g.kind === 'abbey') && roots >= 4 && lost / roots > 0.6;
    // hop[i]: lateral distance from vertical support
    const hop = new Map(), q = [];
    for (let i = a; i < b; i++) if (!this.dead[i] && P[i].rooted && (!doomed || !isFinite(P[i].hp))) { hop.set(i, 0); q.push(i); }
    const above = g.above || (g.above = (() => { const m = new Map(); for (let i = a; i < b; i++) for (const k of P[i].below) { if (!m.has(k)) m.set(k, []); m.get(k).push(i); } return m; })());
    const maxHop = g.kind === 'curtain' ? 3 : 2;
    while (q.length) {
      q.sort((m, n) => hop.get(n) - hop.get(m));
      const i = q.pop(), h = hop.get(i);
      for (const k of above.get(i) || []) if (!this.dead[k] && !(hop.get(k) <= 0)) { hop.set(k, 0); q.push(k); }
      if (h < maxHop) for (const k of P[i].beside) if (!this.dead[k] && !(hop.get(k) <= h + 1)) {
        // walls only lean on neighbours when hanging (lintels); roofs span
        if (P[k].below.length && !P[k].roof) continue;
        if (g.kind === 'curtain' && !P[k].lintel) continue;
        hop.set(k, h + 1); q.push(k);
      }
    }
    for (let i = a; i < b; i++) if (!this.dead[i] && !hop.has(i)) { this.dead[i] = 1; out.push(i); }
  }
}

// ------------------------------------------------------------------ navigation
export const navIndex = (x, z) => {
  let i = Math.floor((x - OX) / CELL), j = Math.floor((z - OZ) / CELL);
  i = i < 0 ? 0 : i >= GX ? GX - 1 : i; j = j < 0 ? 0 : j >= GZ ? GZ - 1 : j;
  return j * GX + i;
};
export const navX = k => OX + ((k % GX) + 0.5) * CELL;
export const navZ = k => OZ + (((k / GX) | 0) + 0.5) * CELL;
const DIRS = [[1, 0, 10], [-1, 0, 10], [0, 1, 10], [0, -1, 10], [1, 1, 14], [1, -1, 14], [-1, 1, 14], [-1, -1, 14]];

let BASECOST = null, GH = null;
function baseCost() {
  if (BASECOST) return BASECOST;
  BASECOST = new Uint8Array(GX * GZ); GH = new Float32Array(GX * GZ);
  for (let k = 0; k < GX * GZ; k++) {
    const x = navX(k), z = navZ(k), h = ground(x, z); GH[k] = h;
    let c = 10;
    if (Math.abs(x) > BX - 1 || Math.abs(z) > BZ - 1) c = 0;
    else if (h < WATER - 0.7) c = 70; else if (h < WATER - 0.2) c = 22;
    BASECOST[k] = c;
  }
  // keep off the lips of bridges from the side
  return BASECOST;
}

export const GOALS = [...POINTS.map(p => ({ x: p.x, z: p.z, r: 6 })), ...BASES.map((b, t) => ({ x: b.x + (t ? -8 : 8), z: b.z, r: 6 }))];

export class Nav {
  constructor(world) {
    this.world = world; baseCost();
    this.cost = new Uint8Array(GX * GZ);
    this.fields = GOALS.map(() => null);
    this.stale = GOALS.map(() => true);
    this.built = -1;
    this.heap = new Int32Array(GX * GZ * 4); this.keys = new Int32Array(GX * GZ * 4);
    this.rebuild();
  }
  rebuild() {
    const c = this.cost; c.set(BASECOST);
    const mark = (p, v) => {
      const i0 = Math.max(0, Math.floor((p.x0 - 0.3 - OX) / CELL)), i1 = Math.min(GX - 1, Math.floor((p.x1 + 0.3 - OX) / CELL));
      const j0 = Math.max(0, Math.floor((p.z0 - 0.3 - OZ) / CELL)), j1 = Math.min(GZ - 1, Math.floor((p.z1 + 0.3 - OZ) / CELL));
      for (let j = j0; j <= j1; j++) for (let i = i0; i <= i1; i++) {
        const k = j * GX + i, x = OX + (i + 0.5) * CELL, z = OZ + (j + 0.5) * CELL, g = GH[k];
        if (p.y1 < g + 0.6 || p.y0 > g + 1.6) continue;
        const ox = Math.min(p.x1, x + 1) - Math.max(p.x0, x - 1), oz = Math.min(p.z1, z + 1) - Math.max(p.z0, z - 1);
        if (ox > 0.15 && oz > 0.15) { if (v === 0) c[k] = 0; else if (c[k]) c[k] = Math.max(c[k], v); }
      }
    };
    const w = this.world;
    for (const p of w.map.pieces) if (!w.dead[p.id]) mark(p, p.kind === 'fence' ? 60 : 0);
    for (const s of w.map.solids) if (s.rock) mark(s, 0);
    this.built = w.version;
    this.stale.fill(true);
  }
  open(x, z) { return this.cost[navIndex(x, z)] !== 0; }
  nearestOpen(x, z) {
    const k = navIndex(x, z);
    if (this.cost[k] && this.cost[k] < 60) return k;
    const ci = k % GX, cj = (k / GX) | 0;
    for (let r = 1; r < 12; r++) {
      let best = -1, bd = 1e9;
      for (let j = cj - r; j <= cj + r; j++) for (let i = ci - r; i <= ci + r; i++) {
        if (Math.max(Math.abs(i - ci), Math.abs(j - cj)) !== r || i < 0 || j < 0 || i >= GX || j >= GZ) continue;
        const q = j * GX + i; if (!this.cost[q] || this.cost[q] >= 60) continue;
        const d = (i - ci) ** 2 + (j - cj) ** 2; if (d < bd) { bd = d; best = q; }
      }
      if (best >= 0) return best;
    }
    return k;
  }
  compute(tx, tz, r = 3, out) {
    const D = out || new Int32Array(GX * GZ); D.fill(0x3fffffff);
    const heap = this.heap, keys = this.keys, cost = this.cost; let n = 0;
    const push = (k, d) => {
      if (n >= heap.length) return;
      let i = n++;
      while (i > 0) { const p = (i - 1) >> 1; if (keys[p] <= d) break; heap[i] = heap[p]; keys[i] = keys[p]; i = p; }
      heap[i] = k; keys[i] = d;
    };
    const c0 = this.nearestOpen(tx, tz), ci = c0 % GX, cj = (c0 / GX) | 0, rc = Math.ceil(r / CELL);
    for (let j = cj - rc; j <= cj + rc; j++) for (let i = ci - rc; i <= ci + rc; i++) {
      const k = j * GX + i; if (i < 0 || j < 0 || i >= GX || j >= GZ || !cost[k]) continue;
      if ((i - ci) ** 2 + (j - cj) ** 2 <= rc * rc || k === c0) { D[k] = 0; push(k, 0); }
    }
    while (n) {
      const k = heap[0], d = keys[0];
      n--; const lk = heap[n], ld = keys[n];
      let i = 0;
      for (;;) { let c = 2 * i + 1; if (c >= n) break; if (c + 1 < n && keys[c + 1] < keys[c]) c++; if (keys[c] >= ld) break; heap[i] = heap[c]; keys[i] = keys[c]; i = c; }
      heap[i] = lk; keys[i] = ld;
      if (d > D[k]) continue;
      const ci2 = k % GX, cj2 = (k / GX) | 0;
      for (let e = 0; e < 8; e++) {
        const [di, dj, w] = DIRS[e], a = ci2 + di, b = cj2 + dj;
        if (a < 0 || b < 0 || a >= GX || b >= GZ) continue;
        const q = b * GX + a, cc = cost[q]; if (!cc) continue;
        if (e > 3 && (!cost[cj2 * GX + a] || !cost[b * GX + ci2])) continue;
        if (Math.abs(GH[q] - GH[k]) > 1.6) continue;
        const nd = d + ((w * cc / 10) | 0);
        if (nd < D[q]) { D[q] = nd; push(q, nd); }
      }
    }
    return D;
  }
  field(i) {
    if (!this.fields[i]) { this.fields[i] = this.compute(GOALS[i].x, GOALS[i].z, GOALS[i].r); this.stale[i] = false; }
    return this.fields[i];
  }
  // Refresh at most one stale field per call.
  refresh() {
    if (this.built !== this.world.version) this.rebuild();
    const i = this.stale.findIndex((s, k) => s && this.fields[k]);
    if (i >= 0) { this.compute(GOALS[i].x, GOALS[i].z, GOALS[i].r, this.fields[i]); this.stale[i] = false; }
  }
  // Direction to walk from x,z along field D. Writes into out {x,z}; false at goal/unreachable.
  dir(D, x, z, out) {
    let k = navIndex(x, z);
    if (D[k] === 0) return false;
    if (D[k] >= 0x3fffffff) {
      // stranded inside an obstacle cell: head for the best neighbour
      const ci = k % GX, cj = (k / GX) | 0; let best = -1, bd = 0x3fffffff;
      for (let r = 1; r <= 3 && best < 0; r++) for (let j = cj - r; j <= cj + r; j++) for (let i = ci - r; i <= ci + r; i++) {
        if (i < 0 || j < 0 || i >= GX || j >= GZ) continue; const q = j * GX + i; if (D[q] < bd) { bd = D[q]; best = q; }
      }
      if (best < 0) return false;
      return toward(x, z, navX(best), navZ(best), out);
    }
    // look two cells ahead for smoother paths
    for (let s = 0; s < 3; s++) {
      const ci = k % GX, cj = (k / GX) | 0; let best = k, bd = D[k];
      for (let e = 0; e < 8; e++) {
        const a = ci + DIRS[e][0], b = cj + DIRS[e][1];
        if (a < 0 || b < 0 || a >= GX || b >= GZ) continue;
        if (e > 3 && (!this.cost[cj * GX + a] || !this.cost[b * GX + ci])) continue;
        const q = b * GX + a; if (D[q] < bd) { bd = D[q]; best = q; }
      }
      if (best === k) break;
      k = best;
    }
    return toward(x, z, navX(k), navZ(k), out);
  }
  clearLine(ax, az, bx, bz) {
    const d = Math.hypot(bx - ax, bz - az), n = Math.ceil(d / 1.5);
    for (let i = 1; i <= n; i++) { const t = i / n; const c = this.cost[navIndex(ax + (bx - ax) * t, az + (bz - az) * t)]; if (!c || c >= 60) return false; }
    return true;
  }
}
function toward(x, z, tx, tz, out) { const dx = tx - x, dz = tz - z, d = Math.hypot(dx, dz); if (d < 1e-4) return false; out.x = dx / d; out.z = dz / d; return true; }
export { deck };
