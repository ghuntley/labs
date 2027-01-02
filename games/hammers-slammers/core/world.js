// Seeded battlefields: heightfield, water, a route through the objectives, and obstacles.
import { rng, makeNoise, clamp, lerp, smooth } from './util.js';

export const SIZE = 1800, HALF = SIZE / 2, N = 257, CELL = SIZE / (N - 1);

// amp: relief in metres. layers: [base, alt, slope, road]
export const BIOMES = {
  farm: { amp: 16, scale: 420, layers: ['grass', 'meadow', 'dirt', 'dirt'], trees: ['oak', 380], rocks: 14, props: 'farm', fields: true, rough: 0.3 },
  hills: { amp: 42, scale: 380, layers: ['meadow', 'grass', 'rock', 'dirt'], trees: ['oak', 650], rocks: 40, props: 'village', rough: 0.6 },
  forest: { amp: 34, scale: 340, layers: ['forest', 'grass', 'crag', 'mud'], trees: ['pine', 1500], rocks: 40, props: 'camp', rough: 0.6 },
  jungle: { amp: 20, scale: 300, layers: ['forest', 'grass', 'mud', 'mud'], trees: ['jungle', 1300], rocks: 16, props: 'camp', rough: 0.5 },
  river: { amp: 26, scale: 380, layers: ['grass', 'meadow', 'rock', 'dirt'], trees: ['oak', 600], rocks: 26, props: 'village', river: true, rough: 0.4 },
  delta: { amp: 7, scale: 200, layers: ['mud', 'grass', 'forest', 'mud'], trees: ['swamp', 700], rocks: 0, props: 'huts', water: 0.5, rough: 0.3 },
  desert: { amp: 22, scale: 300, layers: ['sand', 'dune', 'hardpan', 'hardpan'], trees: ['dead', 30], rocks: 50, props: 'camp', dunes: true, rough: 0.2 },
  mesa: { amp: 60, scale: 420, layers: ['hardpan', 'redsand', 'cliff', 'dirt'], trees: ['dead', 40], rocks: 70, props: 'camp', mesa: true, rough: 0.5 },
  mountain: { amp: 80, scale: 420, layers: ['meadow', 'crag', 'rock', 'dirt'], trees: ['pine', 800], rocks: 70, props: 'village', rough: 1 },
  frost: { amp: 34, scale: 400, layers: ['snow', 'snow', 'rock', 'rubble'], trees: ['snowpine', 160], rocks: 60, props: 'camp', rough: 0.7 },
  coast: { amp: 22, scale: 380, layers: ['grass', 'dune', 'rock', 'dirt'], trees: ['palm', 320], rocks: 30, props: 'village', coast: true, rough: 0.4 },
  starport: { amp: 18, scale: 420, layers: ['hardpan', 'dirt', 'rock', 'tarmac'], trees: ['dead', 20], rocks: 24, props: 'port', flat: true, rough: 0.3 },
  city: { amp: 4, scale: 500, layers: ['rubble', 'ash', 'rubble', 'road'], trees: ['dead', 40], rocks: 0, props: 'city', urban: true, rough: 0.1 },
  industry: { amp: 5, scale: 500, layers: ['ash', 'rubble', 'dirt', 'road'], trees: ['dead', 20], rocks: 0, props: 'industry', urban: true, rough: 0.1 },
};

export class World {
  constructor(seed, biome, stops = 5, opts = {}) {
    this.seed = seed; this.biome = biome; this.B = BIOMES[biome] || BIOMES.hills; this.opts = opts;
    const r = this.r = rng(seed), n = this.noise = makeNoise(r.int(1, 1e9));
    this.water = -1e9;
    this.makeRoute(stops);
    this.makeHeights();
    this.solids = []; this.trees = []; this.decor = [];
    this.grid = new Map();
    this.populate();
  }

  makeRoute(stops) {
    const r = this.r, B = this.B;
    // A winding path from the south edge northwards. Urban maps run on a grid.
    const pts = [];
    const legs = Math.max(3, stops);
    const span = Math.min(1300, 200 + legs * 300);
    let x = r.range(-150, 150), z = span / 2;
    if (B.coast) x = 60;
    pts.push({ x, z });
    let dir = r() < 0.5 ? 1 : -1;
    for (let i = 0; i < legs; i++) {
      const step = span / legs;
      if (B.urban) {
        x = clamp(Math.round((x + dir * r.range(120, 260)) / 120) * 120, -480, 480);
        z -= Math.max(120, Math.round(step / 120) * 120);
      } else {
        x = clamp(x + dir * r.range(160, 340), B.coast ? -40 : -560, 560);
        z -= step;
      }
      if (r() < 0.8 || Math.abs(x) > 380) dir = x > 0 ? -1 : 1;
      pts.push({ x, z });
    }
    if (B.urban) { pts[0].x = Math.round(pts[0].x / 120) * 120; pts[0].z = Math.round(pts[0].z / 120) * 120; for (let i = 1; i < pts.length; i++) if (pts[i].z === pts[i - 1].z && pts[i].x === pts[i - 1].x) pts[i].x += 120; }
    // keep inside the map
    const zmin = Math.min(...pts.map(p => p.z)), zmax = Math.max(...pts.map(p => p.z)), mid = (zmin + zmax) / 2;
    const k = Math.min(1, 1300 / (zmax - zmin || 1));
    for (const p of pts) { p.z = (p.z - mid) * k; if (B.urban) p.z = Math.round(p.z / 120) * 120; }
    if (B.urban) for (let i = 1; i < pts.length; i++) if (pts[i].z >= pts[i - 1].z) { pts[i].z = pts[i - 1].z; pts[i].x = clamp(pts[i - 1].x + (pts[i - 1].x > 0 ? -240 : 240), -600, 600); }
    this.stops = pts;
    // dense road polyline
    const road = [];
    for (let i = 0; i < pts.length - 1; i++) {
      const a = pts[i], b = pts[i + 1];
      if (B.urban) { this.seg(road, a, { x: a.x, z: b.z }, i); this.seg(road, { x: a.x, z: b.z }, b, i); continue; }
      const p0 = pts[Math.max(0, i - 1)], p3 = pts[Math.min(pts.length - 1, i + 2)];
      const m = Math.ceil(Math.hypot(b.x - a.x, b.z - a.z) / 12);
      for (let j = 0; j < m; j++) {
        const t = j / m, t2 = t * t, t3 = t2 * t;
        const cr = (q0, q1, q2, q3) => 0.5 * (2 * q1 + (q2 - q0) * t + (2 * q0 - 5 * q1 + 4 * q2 - q3) * t2 + (3 * q1 - q0 - 3 * q2 + q3) * t3);
        road.push({ x: cr(p0.x, a.x, b.x, p3.x), z: cr(p0.z, a.z, b.z, p3.z), leg: i });
      }
    }
    road.push({ ...pts[pts.length - 1], leg: pts.length - 2 });
    let s = 0; road.forEach((p, i) => { if (i) s += Math.hypot(p.x - road[i - 1].x, p.z - road[i - 1].z); p.s = s; });
    this.road = road; this.length = s;
    this.stopS = pts.map((p, i) => { if (i === pts.length - 1) return s; const q = road.find(q => q.leg >= i); return q ? q.s : s; });
  }
  seg(road, a, b, leg) {
    const m = Math.ceil(Math.hypot(b.x - a.x, b.z - a.z) / 12);
    for (let j = 0; j < m; j++) road.push({ x: lerp(a.x, b.x, j / m), z: lerp(a.z, b.z, j / m), leg });
  }
  at(s) {
    const R = this.road; s = clamp(s, 0, this.length);
    let lo = 0, hi = R.length - 1;
    while (hi - lo > 1) { const m = (lo + hi) >> 1; if (R[m].s <= s) lo = m; else hi = m; }
    const a = R[lo], b = R[hi], t = (s - a.s) / ((b.s - a.s) || 1);
    return { x: lerp(a.x, b.x, t), z: lerp(a.z, b.z, t), dx: (b.x - a.x) / ((b.s - a.s) || 1), dz: (b.z - a.z) / ((b.s - a.s) || 1) };
  }
  nearestS(x, z) { let best = 1e18, s = 0; for (const p of this.road) { const d = (p.x - x) ** 2 + (p.z - z) ** 2; if (d < best) { best = d; s = p.s; } } return s; }

  raw(x, z) {
    const B = this.B, n = this.noise, f = 1 / B.scale;
    let h = (n.fbm(x * f + 50, z * f + 50, 5) - 0.5) * 2 * B.amp;
    h += (n.ridge(x * f * 1.7, z * f * 1.7, 3) - 0.4) * B.amp * B.rough;
    if (B.dunes) h = h * 0.6 + Math.sin(x * 0.018 + n(x * 0.004, z * 0.004) * 6) * 5 + (n.ridge(x * 0.01, z * 0.02, 2)) * 6;
    if (B.mesa) { const m = n.fbm(x * 0.004 + 9, z * 0.004, 4); h = h * 0.15 + smooth(0.52, 0.58, m) * 46 + smooth(0.6, 0.64, m) * 18; }
    return h;
  }

  makeHeights() {
    const B = this.B, n = this.noise, r = this.r;
    const H = this.H = new Float32Array(N * N), D = this.D = new Float32Array(N * N).fill(1e9), RH = new Float32Array(N * N);
    // road distance field via splatting
    const rad = B.mesa || B.amp > 50 ? 150 : 90, rc = Math.ceil(rad / CELL);
    // smoothed road profile
    const prof = this.road.map(p => (B.mesa ? this.raw(p.x, p.z) * 0.1 : this.raw(p.x, p.z) * (B.amp > 50 ? 0.45 : 0.8)));
    const sm = prof.map((_, i) => { let s = 0, c = 0; for (let k = -8; k <= 8; k++) { const v = prof[clamp(i + k, 0, prof.length - 1)]; s += v; c++; } return s / c; });
    this.road.forEach((p, i) => {
      p.y = B.water || B.river || B.coast ? Math.max(sm[i], 3) : sm[i];
      const ci = Math.round((p.x + HALF) / CELL), cj = Math.round((p.z + HALF) / CELL);
      for (let j = Math.max(0, cj - rc); j <= Math.min(N - 1, cj + rc); j++) for (let q = Math.max(0, ci - rc); q <= Math.min(N - 1, ci + rc); q++) {
        const d = Math.hypot(q * CELL - HALF - p.x, j * CELL - HALF - p.z), id = j * N + q;
        if (d < D[id]) { D[id] = d; RH[id] = p.y; }
      }
    });
    // river crosses the middle of one leg
    this.bridges = [];
    if (B.river) {
      const leg = Math.min(this.stops.length - 2, this.opts.riverLeg ?? 1);
      const c = this.at((this.stopS[leg] + this.stopS[leg + 1]) / 2);
      this.riverZ = c.z; this.riverX = c.x; this.water = 0;
      this.bridges.push({ x: c.x, z: c.z, yaw: Math.atan2(-c.dx, -c.dz), len: 130, w: 16 });
    }
    if (B.water || B.coast) this.water = 0;
    const port = B.flat ? this.stops[this.stops.length - 1] : null;
    this.port = port;
    for (let j = 0; j < N; j++) for (let i = 0; i < N; i++) {
      const x = i * CELL - HALF, z = j * CELL - HALF, id = j * N + i, d = D[id];
      let h = this.raw(x, z);
      if (B.water) h = h * 0.9 - 0.6 + (n(x * 0.02, z * 0.02) - 0.5) * 2;
      if (B.coast) { const sh = x + 260 + (n(z * 0.004, 3.3) - 0.5) * 220; h = lerp(-14, Math.max(h * 0.8 + 8, 2), smooth(-120, 160, sh)); }
      if (B.river) h = Math.max(h + 8, 2.5);
      // corridor
      const inner = B.urban ? 30 : B.mesa ? 70 : 26, outer = rad;
      if (d < outer && !B.water) h = lerp(RH[id], h, smooth(inner, outer, d));
      if (B.water && d < 60) h = lerp(Math.max(h, -1.5), h, smooth(20, 60, d));
      if (port) { const e = Math.hypot(port.x - x, port.z - z); h = lerp(this.road[this.road.length - 1].y, h, smooth(200, 320, e)); }
      if (B.river) {
        const rz = this.riverZ + Math.sin((x - this.riverX) * 0.006) * 60 * smooth(0, 200, Math.abs(x - this.riverX));
        const e = Math.abs(z - rz); h = lerp(-6, h, smooth(26, 62, e));
      }
      // rim mountains
      const edge = Math.max(Math.abs(x), Math.abs(z));
      if (!B.urban) { const rim = smooth(640, 900, edge); if (!(B.coast && x < -200)) h += rim * rim * (B.water ? 30 : (B.amp > 50 ? 110 : 45) + (B.amp > 50 ? 90 : 70) * n(x * 0.006, z * 0.006)); }
      H[id] = h;
    }
    if (this.bridges[0]) { const b = this.bridges[0]; b.y = Math.max(this.hRaw(b.x - Math.sin(b.yaw) * 70, b.z - Math.cos(b.yaw) * 70), this.hRaw(b.x + Math.sin(b.yaw) * 70, b.z + Math.cos(b.yaw) * 70), 4); }
  }

  hRaw(x, z) {
    const fx = clamp((x + HALF) / CELL, 0, N - 1.001), fz = clamp((z + HALF) / CELL, 0, N - 1.001);
    const i = fx | 0, j = fz | 0, u = fx - i, v = fz - j, id = j * N + i, H = this.H;
    const a = H[id], b = H[id + 1], c = H[id + N], d = H[id + N + 1];
    return a + (b - a) * u + (c - a) * v + (a - b - c + d) * u * v;
  }
  onBridge(x, z) {
    for (const b of this.bridges) {
      const dx = x - b.x, dz = z - b.z, c = Math.cos(b.yaw), s = Math.sin(b.yaw);
      const lx = dx * c - dz * s, lz = dx * s + dz * c;
      if (Math.abs(lx) < b.w / 2 && Math.abs(lz) < b.len / 2 + 8) return b;
    }
    return null;
  }
  // ground a vehicle rests on
  h(x, z) { const g = this.hRaw(x, z); if (this.bridges.length) { const b = this.onBridge(x, z); if (b) return Math.max(g, b.y); } return g; }
  surf(x, z) { return Math.max(this.h(x, z), this.water); }
  depth(x, z) { return this.water - this.h(x, z); }
  roadDist(x, z) { const i = clamp(Math.round((x + HALF) / CELL), 0, N - 1), j = clamp(Math.round((z + HALF) / CELL), 0, N - 1); return this.D[j * N + i]; }
  slope(x, z) { const e = 4; return Math.hypot(this.hRaw(x + e, z) - this.hRaw(x - e, z), this.hRaw(x, z + e) - this.hRaw(x, z - e)) / (2 * e); }

  // ---- obstacles: oriented boxes {x,z,hw,hd,yaw,h,y}
  addSolid(o) {
    o.c = Math.cos(o.yaw || 0); o.s = Math.sin(o.yaw || 0); o.yaw ||= 0;
    o.y ??= this.hRaw(o.x, o.z); o.rad = Math.hypot(o.hw, o.hd); o.id = this.solids.length; o.alive = true;
    this.solids.push(o);
    const R = Math.ceil(o.rad / 60);
    const ci = Math.floor(o.x / 60), cj = Math.floor(o.z / 60);
    for (let i = -R; i <= R; i++) for (let j = -R; j <= R; j++) { const k = (ci + i) * 1000 + cj + j; let a = this.grid.get(k); if (!a) this.grid.set(k, a = []); a.push(o); }
    return o;
  }
  near(x, z) { return this.grid.get(Math.floor(x / 60) * 1000 + Math.floor(z / 60)) || EMPTY; }
  clear(x, z, m) {
    for (const o of this.solids) if (Math.abs(o.x - x) < o.rad + m && Math.abs(o.z - z) < o.rad + m && Math.hypot(o.x - x, o.z - z) < o.rad + m) return false;
    return true;
  }
  // push a circle out of solids; returns the push normal or null
  collide(p, r) {
    let hit = null;
    for (const o of this.near(p.x, p.z)) {
      if (!o.alive) continue;
      const dx = p.x - o.x, dz = p.z - o.z;
      if (dx * dx + dz * dz > (o.rad + r) ** 2) continue;
      const lx = dx * o.c - dz * o.s, lz = dx * o.s + dz * o.c;
      const qx = clamp(lx, -o.hw, o.hw), qz = clamp(lz, -o.hd, o.hd);
      let nx = lx - qx, nz = lz - qz, d = Math.hypot(nx, nz), push;
      if (d >= r) continue;
      if (d < 1e-4) { const ex = o.hw - Math.abs(lx), ez = o.hd - Math.abs(lz); if (ex < ez) { nx = Math.sign(lx) || 1; nz = 0; push = ex + r; } else { nx = 0; nz = Math.sign(lz) || 1; push = ez + r; } }
      else { nx /= d; nz /= d; push = r - d; }
      const wx = nx * o.c + nz * o.s, wz = -nx * o.s + nz * o.c;
      p.x += wx * push; p.z += wz * push; hit = { nx: wx, nz: wz, o };
    }
    return hit;
  }
  // distance along a ray to the first solid or terrain, or maxD
  ray(ox, oy, oz, dx, dy, dz, maxD, out) {
    let best = maxD, what = null;
    // terrain march
    let t = 0, prev = 0;
    const stepLen = 6;
    while (t < best) {
      t = Math.min(best, t + stepLen);
      const x = ox + dx * t, y = oy + dy * t, z = oz + dz * t;
      if (y < this.surf(x, z)) {
        let a = prev, b = t;
        for (let i = 0; i < 6; i++) { const m = (a + b) / 2; if (oy + dy * m < this.surf(ox + dx * m, oz + dz * m)) b = m; else a = m; }
        best = b; what = 'ground'; break;
      }
      prev = t;
      if (y > 400 && dy > 0) break;
    }
    // solids along the ray's cells
    const seen = this._seen || (this._seen = new Set()); seen.clear();
    for (let s = 0; s <= best + 30; s += 30) {
      const x = ox + dx * Math.min(s, best), z = oz + dz * Math.min(s, best);
      for (const o of this.near(x, z)) {
        if (!o.alive || seen.has(o.id) || o.noBlock) continue; seen.add(o.id);
        const rx = ox - o.x, rz = oz - o.z;
        const lx = rx * o.c - rz * o.s, lz = rx * o.s + rz * o.c, vx = dx * o.c - dz * o.s, vz = dx * o.s + dz * o.c;
        let t0 = 0, t1 = best;
        const ax = (p, v, lo, hi) => { if (Math.abs(v) < 1e-9) return p >= lo && p <= hi; let a = (lo - p) / v, b = (hi - p) / v; if (a > b) [a, b] = [b, a]; if (a > t0) t0 = a; if (b < t1) t1 = b; return t0 <= t1; };
        if (ax(lx, vx, -o.hw, o.hw) && ax(lz, vz, -o.hd, o.hd) && ax(oy, dy, o.y - 20, o.y + o.h) && t0 < best) { best = t0; what = o; }
      }
    }
    if (out) { out.t = best; out.what = what; }
    return best;
  }
  los(ax, ay, az, bx, by, bz) {
    const dx = bx - ax, dy = by - ay, dz = bz - az, d = Math.hypot(dx, dy, dz);
    if (d < 1) return true;
    return this.ray(ax, ay, az, dx / d, dy / d, dz / d, d) >= d - 0.5;
  }

  populate() {
    const r = this.r, B = this.B, n = this.noise;
    const farFromStops = (x, z, m) => this.stops.every(s => Math.hypot(s.x - x, s.z - z) > m);
    const spot = (minRoad, fn, tries = 30) => { for (let i = 0; i < tries; i++) { const x = r.range(-760, 760), z = r.range(-760, 760); if (this.roadDist(x, z) >= minRoad && fn(x, z)) return true; } return false; };
    const nearRoad = (off0, off1) => { const p = this.at(r.range(0, this.length)), side = r() < 0.5 ? -1 : 1, o = r.range(off0, off1) * side; return { x: p.x - p.dz * o, z: p.z + p.dx * o, yaw: Math.atan2(-p.dx, -p.dz) }; };
    const dry = (x, z) => this.depth(x, z) < -1;

    if (B.urban) {
      const ind = B.props === 'industry';
      for (let gx = -7; gx < 7; gx++) for (let gz = -7; gz < 7; gz++) {
        const cx = gx * 120 + 60, cz = gz * 120 + 60;
        const plaza = this.stops.some(s => Math.hypot(s.x - cx, s.z - cz) < 100);
        if (plaza) { // rubble and low cover around an intersection
          for (let k = 0; k < 3; k++) { const x = cx + r.range(-35, 35), z = cz + r.range(-35, 35); if (farFromStops(x, z, 55)) this.addSolid({ kind: r() < 0.5 ? 'ruin' : 'barrier', x, z, hw: r.range(4, 8), hd: r.range(3, 6), h: r.range(3, 6), yaw: r.range(0, 3), v: r() }); }
          continue;
        }
        const outer = Math.max(Math.abs(cx), Math.abs(cz)) > 700;
        if (ind) {
          const k = r();
          if (k < 0.35) for (let i = 0; i < 4; i++) { const x = cx + (i % 2 ? 20 : -20), z = cz + (i < 2 ? 20 : -20); if (r() < 0.8) this.addSolid({ kind: 'silo', x, z, hw: 11, hd: 11, h: r.range(16, 30), v: r(), round: true }); }
          else if (k < 0.8) this.addSolid({ kind: 'factory', x: cx, z: cz, hw: r.range(26, 38), hd: r.range(18, 34), h: r.range(12, 24), v: r() });
          else { this.addSolid({ kind: 'stack', x: cx - 15, z: cz, hw: 5, hd: 5, h: r.range(50, 80), v: r(), round: true }); this.addSolid({ kind: 'ruin', x: cx + 18, z: cz + 10, hw: 12, hd: 14, h: 8, v: r() }); }
        } else {
          const split = r() < 0.5 ? 2 : r() < 0.5 ? 1 : 4;
          const cells = split === 1 ? [[0, 0, 42]] : split === 2 ? [[-22, 0, 20, 42], [22, 0, 20, 42]] : [[-22, -22, 20], [22, -22, 20], [22, 22, 20], [-22, 22, 20]];
          for (const [ox, oz, w, d] of cells) {
            if (r() < 0.15) continue;
            const tall = r() < (outer ? 0.5 : 0.22);
            const ruined = !tall && r() < 0.4;
            this.addSolid({ kind: ruined ? 'ruin' : 'block', x: cx + ox, z: cz + oz, hw: w * r.range(0.85, 1), hd: (d || w) * r.range(0.85, 1), h: ruined ? r.range(6, 14) : tall ? r.range(40, 90) : r.range(12, 30), v: r() });
          }
        }
      }
      if (this.opts.arcology) for (let i = 0; i < 3; i++) this.decor.push({ kind: 'arcology', x: -500 + i * 500 + r.range(-80, 80), z: -1150 - r.range(0, 200), s: r.range(0.8, 1.3) });
      for (let i = 0; i < 70; i++) { const p = nearRoad(9, 16); this.decor.push({ kind: r() < 0.5 ? 'wreckcar' : 'debris', x: p.x, z: p.z, yaw: r.range(0, 6.3), s: r.range(0.7, 1.4) }); }
    } else {
      // set dressing by the road
      const cluster = (count, fn) => { for (let i = 0; i < count; i++) for (let t = 0; t < 12; t++) { const p = nearRoad(70, 170); if (dry(p.x, p.z) && this.slope(p.x, p.z) < 0.35 && farFromStops(p.x, p.z, 90) && this.roadDist(p.x, p.z) > 45 && this.clear(p.x, p.z, 30)) { fn(p); break; } } };
      const put = (kind, x, z, hw, hd, h, yaw, extra) => { if (this.roadDist(x, z) > Math.max(hw, hd) + 22 && this.clear(x, z, Math.max(hw, hd))) return this.addSolid({ kind, x, z, hw, hd, h, yaw, v: r(), ...extra }); };
      if (B.props === 'farm' || B.props === 'village') cluster(7, p => {
        for (let k = 0; k < 5; k++) put(B.props === 'farm' && k === 0 ? 'barn' : 'house', p.x + r.range(-40, 40), p.z + r.range(-40, 40), r.range(4, 7), r.range(5, 9), r.range(5, 8), p.yaw + (r() < 0.5 ? 0 : 1.57), { crush: true });
        if (B.props === 'farm') put('silo', p.x + 20, p.z - 25, 4, 4, 16, 0, { round: true });
      });
      if (B.props === 'camp') cluster(5, p => { for (let k = 0; k < 4; k++) put(k ? 'container' : 'tent', p.x + r.range(-25, 25), p.z + r.range(-25, 25), k ? 1.6 : 5, k ? 6 : 7, k ? 3 : 4.5, r.range(0, 3), { crush: !k }); });
      if (B.props === 'huts') for (let i = 0; i < 26; i++) { const p = nearRoad(50, 220); if (this.clear(p.x, p.z, 12)) this.addSolid({ kind: 'hut', x: p.x, z: p.z, hw: 4, hd: 4, h: 7, yaw: r.range(0, 3), v: r(), y: Math.max(0, this.hRaw(p.x, p.z)), crush: true }); }
      if (B.props === 'port') {
        const P = this.port;
        for (let i = 0; i < 9; i++) { const a = i / 9 * 6.283 + 0.3, d = r.range(150, 230), x = P.x + Math.cos(a) * d, z = P.z + Math.sin(a) * d; if (Math.abs(x) > 800 || Math.abs(z) > 800) continue; put(i % 3 === 0 ? 'tower' : i % 3 === 1 ? 'hangar' : 'silo', x, z, i % 3 === 1 ? 22 : i % 3 ? 10 : 7, i % 3 === 1 ? 16 : i % 3 ? 10 : 7, i % 3 === 0 ? 46 : i % 3 === 1 ? 16 : 22, -a, { round: i % 3 !== 1 }); }
        for (let i = 0; i < 24; i++) { const a = r.range(0, 6.28), d = r.range(90, 200); put('container', P.x + Math.cos(a) * d, P.z + Math.sin(a) * d, 1.6, 6, 3, Math.round(r() * 2) * 1.57); }
        this.decor.push({ kind: 'ship', x: P.x + 60, z: P.z - 330, yaw: 0.6, s: 1 });
        cluster(4, p => { for (let k = 0; k < 3; k++) put('container', p.x + k * 6, p.z, 1.6, 6, 3, p.yaw); });
      }
      // firebase at the start
      const s0 = this.stops[0];
      if (!B.water) for (let i = 0; i < 6; i++) { const a = 0.3 + i * 0.5; const x = s0.x + Math.cos(a) * 70, z = s0.z + Math.sin(a) * 50 + 20; if (dry(x, z)) put(i % 2 ? 'tent' : 'container', x, z, i % 2 ? 5 : 1.6, i % 2 ? 7 : 6, i % 2 ? 4.5 : 3, a); }
      // cover near each arena
      for (let i = 1; i < this.stops.length; i++) {
        const s = this.stops[i];
        for (let k = 0; k < 5; k++) {
          const a = r.range(0, 6.28), d = r.range(60, 150), x = s.x + Math.cos(a) * d, z = s.z + Math.sin(a) * d;
          if (!dry(x, z) || this.roadDist(x, z) < 30 || !this.clear(x, z, 14)) continue;
          if (B.rocks && r() < 0.65) { const w = r.range(5, 10); this.addSolid({ kind: 'rock', x, z, hw: w, hd: w * 0.8, h: w * r.range(0.8, 1.3), yaw: r.range(0, 3), v: r() }); }
          else this.addSolid({ kind: r() < 0.5 ? 'barrier' : 'wreck', x, z, hw: 5, hd: 2.5, h: 3.2, yaw: r.range(0, 3), v: r() });
        }
      }
      for (let i = 0; i < B.rocks; i++) spot(50, (x, z) => { if (!dry(x, z) || !this.clear(x, z, 20) || !farFromStops(x, z, 80)) return false; const w = r.range(5, 16); this.addSolid({ kind: 'rock', x, z, hw: w, hd: w * 0.8, h: w * r.range(0.7, 1.4), yaw: r.range(0, 3), v: r() }); return true; }, 8);
      for (let i = 0; i < 10; i++) { const p = nearRoad(16, 30); if (dry(p.x, p.z) && farFromStops(p.x, p.z, 60)) this.decor.push({ kind: 'wreck', x: p.x, z: p.z, yaw: r.range(0, 6.3), s: 1, burn: r() < 0.5 }); }
    }
    // landmarks
    const end = this.stops[this.stops.length - 1];
    const mark = (kind, dx, dz, s = 1) => this.decor.push({ kind, x: clamp(end.x + dx, -700, 700), z: Math.max(end.z + dz, -820), s, yaw: 0 });
    if (this.opts.shrine) { mark('shrine', 0, -260); for (let i = 0; i < 8; i++) { const p = nearRoad(60, 160); this.addSolid({ kind: 'spire', x: p.x, z: p.z, hw: 4, hd: 4, h: r.range(25, 50), v: r(), shrine: true, round: true }); } }
    if (this.opts.castle) { const s = this.stops[1]; let best = null; for (let i = 0; i < 16; i++) { const a = i / 16 * 6.28, x = s.x + Math.cos(a) * 150, z = s.z + Math.sin(a) * 150; if (this.roadDist(x, z) > 85 && Math.abs(x) < 760 && Math.abs(z) < 760) { best = { x, z }; break; } } if (best) { this.solids.forEach(o => { if (Math.hypot(o.x - best.x, o.z - best.z) < 70) o.alive = false; }); this.addSolid({ kind: 'castle', ...best, hw: 32, hd: 32, h: 30, yaw: r.range(0, 1), v: 0.5 }); } }
    if (this.opts.fort) mark('fortress', 150, -420, 1);
    if (this.opts.drop) { const s = this.stops[0]; this.decor.push({ kind: 'ship', x: s.x, z: s.z + 150, yaw: 1.57, s: 1 }); }

    // trees in clumps
    const [tk, count] = B.trees;
    let placed = 0;
    for (let i = 0; i < count * 6 && placed < count; i++) {
      const x = r.range(-860, 860), z = r.range(-860, 860);
      const clump = n(x * 0.008 + 31, z * 0.008 + 7);
      if (count > 100 && clump < (count > 600 ? 0.36 : 0.5)) continue;
      const d = this.roadDist(x, z);
      if (d < (B.urban ? 200 : 20) || !farFromStops(x, z, 70)) continue;
      const dep = this.depth(x, z);
      if (tk === 'swamp' ? dep > 2.5 : dep > -1) continue;
      if (this.slope(x, z) > 0.8 || (this.near(x, z).length && !this.clear(x, z, 4))) continue;
      this.trees.push({ x, z, y: this.hRaw(x, z), s: r.range(0.7, 1.4), v: r(), kind: tk, alive: true }); placed++;
    }
    // denser stands lining the route
    if (count > 200) for (let i = 0; i < count * 0.5; i++) {
      const { x, z } = nearRoad(count > 1000 ? 24 : 32, 200);
      if (n(x * 0.012 + 5, z * 0.012) < (count > 1000 ? 0.3 : 0.5) || this.roadDist(x, z) < 22 || !farFromStops(x, z, 75)) continue;
      const dep = this.depth(x, z); if (tk === 'swamp' ? dep > 2.5 : dep > -1) continue;
      if (this.near(x, z).length && !this.clear(x, z, 4)) continue;
      this.trees.push({ x, z, y: this.hRaw(x, z), s: r.range(0.7, 1.4), v: r(), kind: tk, alive: true });
    }
  }
}
const EMPTY = [];
