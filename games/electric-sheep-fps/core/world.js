// Walkable space. A level is a set of rooms that never overlap in plan, joined by
// openings and ramps, or an open terrain. Collision, sight lines and path finding
// all read the same description the renderer builds from.
// Marks are {x, z, yaw, y}; yaw 0 faces +z.
import { clamp } from './util.js';

export const N = Math.PI, S = 0, E = Math.PI / 2, W = -Math.PI / 2;
const EPS = 1e-4;

// Footprints of placeable things: [width, depth, height]. Width runs along local x.
export const SIZE = {
  chair: [.45, .55, .95], wchair: [.45, .55, .95], armchair: [.85, .77, 1.05], sofa: [1.8, .82, .75], sofa2: [2.33, .78, .95], lounge: [1, 1.15, 1.1], marm: [.82, .95, 1],
  rtable: [1.09, 1.09, .78], wtable: [1.93, .91, .77], ctable: [.6, 1.2, .39], stable: [.55, .45, .55], desk: [2, .95, .79], drawers: [1.14, .49, 1.88], shelf: [1.37, .58, 2.06],
  rack: [.92, .6, 1.9], chest: [.69, .42, .66], nstand: [.5, .51, .62], cab: [2.44, .52, .68], cab2: [1.19, .62, 1.18], bedframe: [.9, 2, 1.1], stove: [.51, .64, .85],
  tv: [.6, .47, .46], tv2: [.4, .35, .41], util: [.52, .43, 1.12], bin: [.78, .56, .91], bag: [.5, .5, .57], crate: [.82, .4, .35], crate2: [.52, 1.16, .46], mcrate: [1.26, .48, .43],
  barrel: [.56, .56, .88], barrel2: [.64, .64, .93], box: [.39, .51, .34], bench: [1.16, .5, .89], rock: [1.27, 1.81, 1], rock2: [.85, 1.6, .7], rock3: [2.52, 2.49, 1.88], rock4: [2.52, 1.21, .85],
  cliff: [8.27, 4.38, 4.95], trunk: [.3, .3, 2], stump: [1.4, 1.6, .57], case: [.69, .23, .57], plastic: [.64, .63, .88], mstool: [.35, .35, .88], car: [1.8, 4.38, 1.4],
  barrier: [1.54, .64, .83], hydrant: [.27, .3, .8], gen: [.81, .56, .57], tcart: [1.25, .76, .96], htruck: [.59, .69, 1.4], sacks: [1.81, .92, .7], propane: [.34, .34, .55],
  bucket: [.36, .34, .55], wheelchair: [.81, 1.08, 1.1], statue: [1.12, .77, 1.54], cconsole: [1.53, .59, .95], gchair: [.67, .66, 1.06], rocking: [.71, .84, .99],
  ladder: [.96, .5, 1.33], display: [.37, 1.08, 1.55], plant: [.56, .52, .73], slamp: [.3, .3, 3.87],
  hover: [2, 4.7, 1.45], hover2: [2, 4.7, 1.45], patrol: [2, 4.7, 1.5], wreck: [2, 4.7, 1.45], truck: [2.2, 5.5, 2.4],
  organ: [.9, .45, 1], fridge: [.75, .7, 1.75], range: [.62, .62, .92], bed: [1.1, 2.1, .55], mattress: [1, 1.95, .25], consoletv: [1.2, .5, .9], pen: [1.4, 1, 1.28], perch: [.5, .5, 1],
  trough: [1.2, .45, .45], bale: [1, .56, .44], flamp: [.3, .3, 1.6], ochair: [.55, .55, 1], cabinet: [.46, .65, 1.32], locker: [1.2, .5, 1.9], scanner: [1, 1, 1.8],
  seatrow: [2.3, .5, 1.1], vanity: [1.4, .5, 1.8], costumes: [1.6, .5, 1.7], examtable: [1.4, .65, .92], workbench: [2.2, .8, 2], chassis: [.6, .6, 1.9], pod: [1.2, 1.2, 2.6],
  console: [1.6, .6, 1.7], crusher: [5, 7, 6], scrap: [1.9, 3.6, 2.4], booth: [2.2, 2.2, 2.8], floodlight: [.3, .3, 6], watertower: [3.2, 3.2, 7], vent: [1.8, 1.2, 1.2],
  antenna: [.8, .8, 8], dumpster: [1.9, 1.1, 1.3], sandbags: [2.6, .4, .85], deadtree: [.4, .4, 4],
};

export class Level {
  constructor(id) {
    this.id = id; this.rooms = []; this.walls = []; this.solids = []; this.props = []; this.doors = {}; this.marks = {}; this.zones = {}; this.gaps = [];
    this.terrain = null; this.bounds = null; this.ox = 0; this.oz = 0; this.oy = 0; this.meta = {};
  }
  // Shift everything declared next.
  at(x, z, y = 0) { this.ox = x; this.oz = z; this.oy = y; return this; }

  // ------------------------------------------------------------ authoring
  room(x0, z0, x1, z1, o = {}) {
    const r = { x0: Math.min(x0, x1) + this.ox, z0: Math.min(z0, z1) + this.oz, x1: Math.max(x0, x1) + this.ox, z1: Math.max(z0, z1) + this.oz, h: 3, style: 'plain', ...o, y: (o.y || 0) + this.oy, i: this.rooms.length };
    if (o.ramp) r.ramp = { ax: o.ramp[0], y1: o.ramp[1] + this.oy };
    this.rooms.push(r); return r;
  }
  // A flight of stairs rising from y0 at the low coordinate to y1 at the high one.
  stairs(x0, z0, x1, z1, ax, y0, y1, o = {}) { return this.room(x0, z0, x1, z1, { ...o, y: y0, ramp: [ax, y1] }); }
  // Opening in the wall between two rooms. `c` is the fixed coordinate, a..b the span.
  gap(ax, c, a, b, o = {}) { const g = { ax, c: c + (ax === 'x' ? this.ox : this.oz), a: a + (ax === 'x' ? this.oz : this.ox), b: b + (ax === 'x' ? this.oz : this.ox), h: 2.3, ...o }; this.gaps.push(g); return g; }
  door(id, ax, c, a, b, o = {}) { return this.gap(ax, c, a, b, { door: id, ...o }); }
  // Free-standing wall or block. y0/y1 relative to the floor beneath.
  block(x0, z0, x1, z1, h, o = {}) {
    x0 += this.ox; x1 += this.ox; z0 += this.oz; z1 += this.oz;
    const f = o.y !== undefined ? o.y + this.oy : this.floorAt((x0 + x1) / 2, (z0 + z1) / 2);
    const s = { x0: Math.min(x0, x1), z0: Math.min(z0, z1), x1: Math.max(x0, x1), z1: Math.max(z0, z1), y0: f + (o.lift || 0), y1: f + (o.lift || 0) + h, kind: 'block', ...o };
    this.solids.push(s); return s;
  }
  // A placed object. Quarter turns keep the footprint exact.
  prop(kind, x, z, ry = 0, o = {}) {
    const s = o.s || 1, d = o.size || SIZE[kind] || [.5, .5, .5];
    x += this.ox; z += this.oz;
    const y = (o.y !== undefined ? o.y + this.oy : this.floorAt(x, z)) + (o.lift || 0);
    const p = { kind, x, y, z, ry, s, ...o }; p.y = y; this.props.push(p);
    if (o.soft) return p;
    const c = Math.abs(Math.cos(ry)), n = Math.abs(Math.sin(ry)), k = (o.k ?? 0.92) * (1 - 0.5 * c * n);
    const hw = (d[0] * c + d[1] * n) * s * k / 2, hd = (d[0] * n + d[1] * c) * s * k / 2;
    this.solids.push({ x0: x - hw, z0: z - hd, x1: x + hw, z1: z + hd, y0: y, y1: y + d[2] * s, kind: 'prop', see: !!o.see, prop: p });
    return p;
  }
  mark(name, x, z, yaw = 0, o = {}) { x += this.ox; z += this.oz; this.marks[name] = { x, z, yaw, y: this.floorAt(x, z), ...o }; return this; }
  // A mark for using something: the player stands at x,z and looks at tx,tz,ty.
  use(name, x, z, tx, tz, ty = 1.1, o = {}) { return this.mark(name, x, z, Math.atan2(tx - x, tz - z), { t: [tx + this.ox, this.floorAt(x + this.ox, z + this.oz) + ty, tz + this.oz], ...o }); }
  zone(name, ...pts) { this.zones[name] = pts.map(([x, z]) => ({ x: x + this.ox, z: z + this.oz, y: this.floorAt(x + this.ox, z + this.oz) })); return this; }

  // ------------------------------------------------------------ building
  build() {
    if (this.rooms.length) this.makeWalls();
    if (!this.bounds) {
      const R = this.rooms; this.bounds = [Math.min(...R.map(r => r.x0)), Math.min(...R.map(r => r.z0)), Math.max(...R.map(r => r.x1)), Math.max(...R.map(r => r.z1))];
    }
    this.index();
    for (const m of Object.values(this.marks)) { const y = this.floorAt(m.x, m.z); if (m.t) m.t[1] += y - m.y; m.y = y; }
    for (const z of Object.values(this.zones)) for (const p of z) { Object.assign(p, this.snap(p.x, p.z, 0.4)); p.y = this.floorAt(p.x, p.z); }
    return this;
  }
  makeWalls() {
    const R = this.rooms;
    for (const r of R) {
      // each side: [ax, c, a, b, inward sign]
      const sides = [['x', r.x0, r.z0, r.z1, 1], ['x', r.x1, r.z0, r.z1, -1], ['z', r.z0, r.x0, r.x1, 1], ['z', r.z1, r.x0, r.x1, -1]];
      for (const [ax, c, a, b, dir] of sides) {
        const nb = R.filter(o => o !== r && Math.abs((ax === 'x' ? (dir > 0 ? o.x1 : o.x0) : (dir > 0 ? o.z1 : o.z0)) - c) < EPS && (ax === 'x' ? o.z0 < b - EPS && o.z1 > a + EPS : o.x0 < b - EPS && o.x1 > a + EPS));
        const gaps = this.gaps.filter(g => g.ax === ax && Math.abs(g.c - c) < EPS && g.a < b - EPS && g.b > a + EPS);
        const cuts = new Set([a, b]);
        const cut = v => { if (v > a + EPS && v < b - EPS) cuts.add(v); };
        for (const o of nb) { cut(ax === 'x' ? o.z0 : o.x0); cut(ax === 'x' ? o.z1 : o.x1); }
        for (const g of gaps) { cut(g.a); cut(g.b); }
        const C = [...cuts].sort((p, q) => p - q);
        for (let i = 0; i < C.length - 1; i++) {
          const s0 = C[i], s1 = C[i + 1], m = (s0 + s1) / 2; if (s1 - s0 < EPS) continue;
          const o = nb.find(o => (ax === 'x' ? o.z0 < m && o.z1 > m : o.x0 < m && o.x1 > m));
          const g = gaps.find(g => g.a < m && g.b > m);
          const P = (s, d) => (ax === 'x' ? [c + d, s] : [s, c + d]);
          const f0 = roomY(r, ...P(s0, 0)), f1 = roomY(r, ...P(s1, 0)), fm = (f0 + f1) / 2;
          const w = { ax, c, a: s0, b: s1, dir, room: r, f0, f1, top: Math.max(f0, f1) + r.h, lo: Math.min(f0, f1) };
          if (!o) { if (r.open && !(r.keep || '').includes(sideName(ax, dir))) { if (r.edge) this.walls.push({ ...w, top: w.lo + r.edge, edge: true }); continue; } this.walls.push({ ...w, outer: true, gap: g }); continue; }
          const g0 = roomY(o, ...P(s0, 0)), g1 = roomY(o, ...P(s1, 0));
          const joined = g || ((r.join && r.join === o.join) || (r.link && o.link) || r.to === o.name && o.name || o.to === r.name && r.name);
          const step = Math.max(Math.abs(f0 - g0), Math.abs(f1 - g1));
          if (!joined || step > 0.6) { this.walls.push({ ...w, other: o }); continue; }
          const otop = Math.max(g0, g1) + o.h;
          if (g) {
            const gt = fm + g.h;
            if (gt < w.top - EPS) this.walls.push({ ...w, lo: gt, lintel: true, other: o });
            if (g.door && !this.doors[g.door]) {
              const t = 0.06, d = { id: g.door, ax, c, a: g.a, b: g.b, y0: fm, y1: gt, open: !!g.open, kind: 'door', style: g.style,
                x0: ax === 'x' ? c - t : g.a, x1: ax === 'x' ? c + t : g.b, z0: ax === 'x' ? g.a : c - t, z1: ax === 'x' ? g.b : c + t };
              this.doors[g.door] = d; this.solids.push(d);
            }
            (this.openings ||= []).push({ ...w, g, gt });
          } else if (otop < w.top - EPS) this.walls.push({ ...w, lo: otop, lintel: true, other: o });
        }
      }
    }
  }
  index() {
    const [x0, z0, x1, z1] = this.bounds; this.cs = 4;
    this.gw = Math.max(1, Math.ceil((x1 - x0) / this.cs)); this.gh = Math.max(1, Math.ceil((z1 - z0) / this.cs));
    this.cells = Array.from({ length: this.gw * this.gh }, () => []); this.rcells = Array.from({ length: this.gw * this.gh }, () => []);
    const put = (G, o, pad) => {
      for (let j = this.cj(o.z0 - pad); j <= this.cj(o.z1 + pad); j++) for (let i = this.ci(o.x0 - pad); i <= this.ci(o.x1 + pad); i++) G[j * this.gw + i].push(o);
    };
    for (const r of this.rooms) put(this.rcells, r, 0.01);
    for (const w of this.walls) {
      const t = 0.05;
      Object.assign(w, w.ax === 'x' ? { x0: w.c - t, x1: w.c + t, z0: w.a, z1: w.b } : { x0: w.a, x1: w.b, z0: w.c - t, z1: w.c + t });
      w.y0 = w.lintel ? w.lo : w.lo - 1; w.y1 = w.edge ? w.lo + 3 : w.top + (w.lintel ? 0 : 1); w.kind = 'wall';
      put(this.cells, w, 0.6);
    }
    for (const s of this.solids) put(this.cells, s, 0.6);
  }
  ci(x) { return clamp(Math.floor((x - this.bounds[0]) / this.cs), 0, this.gw - 1); }
  cj(z) { return clamp(Math.floor((z - this.bounds[1]) / this.cs), 0, this.gh - 1); }
  near(x, z) { return this.cells[this.cj(z) * this.gw + this.ci(x)]; }

  // ------------------------------------------------------------ queries
  roomAt(x, z) {
    const L = this.rcells ? this.rcells[this.cj(z) * this.gw + this.ci(x)] : this.rooms;
    for (const r of L) if (x >= r.x0 && x <= r.x1 && z >= r.z0 && z <= r.z1) return r;
    return null;
  }
  floorAt(x, z) {
    if (this.rooms.length) { const r = this.roomAt(x, z); if (r) return roomY(r, x, z); }
    return this.terrain ? this.terrain(x, z) : 0;
  }
  ceilAt(x, z) { const r = this.rooms.length ? this.roomAt(x, z) : null; return r && !r.open ? roomY(r, x, z) + r.h : Infinity; }
  inside(x, z) {
    const b = this.bounds; if (x < b[0] || x > b[2] || z < b[1] || z > b[3]) return false;
    return this.terrain ? true : !!this.roomAt(x, z);
  }
  // Push a circle out of everything solid. Returns true if it touched anything.
  collide(p, r = 0.32, h = 1.7) {
    let hit = false;
    const b = this.bounds;
    if (p.x < b[0] + r) { p.x = b[0] + r; hit = true; } if (p.x > b[2] - r) { p.x = b[2] - r; hit = true; }
    if (p.z < b[1] + r) { p.z = b[1] + r; hit = true; } if (p.z > b[3] - r) { p.z = b[3] - r; hit = true; }
    for (let it = 0; it < 2; it++) {
      for (const s of this.near(p.x, p.z)) {
        if (s.open || s.y1 <= p.y + 0.3 || s.y0 >= p.y + h) continue;
        const cx = clamp(p.x, s.x0, s.x1), cz = clamp(p.z, s.z0, s.z1);
        let dx = p.x - cx, dz = p.z - cz; const d2 = dx * dx + dz * dz;
        if (d2 >= r * r) continue;
        hit = true;
        if (d2 > 1e-10) { const d = Math.sqrt(d2); p.x += dx / d * (r - d); p.z += dz / d * (r - d); }
        else {
          const l = p.x - s.x0, rr = s.x1 - p.x, t = p.z - s.z0, bt = s.z1 - p.z, m = Math.min(l, rr, t, bt);
          if (m === l) p.x = s.x0 - r; else if (m === rr) p.x = s.x1 + r; else if (m === t) p.z = s.z0 - r; else p.z = s.z1 + r;
        }
      }
    }
    return hit;
  }
  move(p, dx, dz, r = 0.32, h = 1.7) {
    const n = Math.max(1, Math.ceil(Math.hypot(dx, dz) / (r * 0.8)));
    for (let i = 0; i < n; i++) {
      const ox = p.x, oz = p.z; p.x += dx / n; p.z += dz / n; this.collide(p, r, h);
      if (!this.inside(p.x, p.z)) { p.x = ox; p.z = oz; }
    }
  }
  free(x, z, r = 0.32) {
    if (!this.inside(x, z)) return false;
    const y = this.floorAt(x, z), b = this.bounds;
    if (x < b[0] + r || x > b[2] - r || z < b[1] + r || z > b[3] - r) return false;
    for (const s of this.near(x, z)) {
      if (s.open || s.y1 <= y + 0.3 || s.y0 >= y + 1.6) continue;
      const dx = x - clamp(x, s.x0, s.x1), dz = z - clamp(z, s.z0, s.z1);
      if (dx * dx + dz * dz < r * r) return false;
    }
    return true;
  }
  // Distance along a ray to the first solid, floor or ceiling. `out` receives the normal.
  ray(ox, oy, oz, dx, dy, dz, max = 200, out = null) {
    let best = max, nx = 0, ny = 0, nz = 0, what = null;
    const seen = this.stamp = (this.stamp || 0) + 1;
    // walk the grid
    const cs = this.cs, b = this.bounds;
    let i = this.ci(ox), j = this.cj(oz);
    const si = dx > 0 ? 1 : -1, sj = dz > 0 ? 1 : -1;
    const tdx = Math.abs(dx) > 1e-9 ? Math.abs(cs / dx) : Infinity, tdz = Math.abs(dz) > 1e-9 ? Math.abs(cs / dz) : Infinity;
    let tx = Math.abs(dx) > 1e-9 ? ((b[0] + (i + (si > 0 ? 1 : 0)) * cs) - ox) / dx : Infinity, tz = Math.abs(dz) > 1e-9 ? ((b[1] + (j + (sj > 0 ? 1 : 0)) * cs) - oz) / dz : Infinity;
    for (let guard = 0; guard < 400; guard++) {
      const k = j * this.gw + i;
      for (const s of this.cells[k]) {
        if (s.st === seen) continue; s.st = seen;
        if (s.open || s.see) continue;
        const y1 = s.edge ? s.top : s.y1;
        let t0 = 0, t1 = best, ax = -1;
        for (let a = 0; a < 3; a++) {
          const o = a === 0 ? ox : a === 1 ? oy : oz, d = a === 0 ? dx : a === 1 ? dy : dz, lo = a === 0 ? s.x0 : a === 1 ? s.y0 : s.z0, hi = a === 0 ? s.x1 : a === 1 ? y1 : s.z1;
          if (Math.abs(d) < 1e-9) { if (o < lo || o > hi) { t0 = Infinity; break; } continue; }
          let u = (lo - o) / d, v = (hi - o) / d; if (u > v) { const q = u; u = v; v = q; }
          if (u > t0) { t0 = u; ax = a; } if (v < t1) t1 = v;
          if (t0 > t1) { t0 = Infinity; break; }
        }
        if (t0 < best && ax >= 0) { best = t0; what = s; nx = ax === 0 ? -Math.sign(dx) : 0; ny = ax === 1 ? -Math.sign(dy) : 0; nz = ax === 2 ? -Math.sign(dz) : 0; }
      }
      for (const r of this.rcells[k]) {
        // floor and ceiling planes, clipped to the room
        let slope = 0, base = r.y;
        if (r.ramp) { const X = r.ramp.ax === 'x', len = X ? r.x1 - r.x0 : r.z1 - r.z0; slope = (r.ramp.y1 - r.y) / len; base = r.y - slope * (X ? r.x0 : r.z0); }
        const X = r.ramp?.ax === 'x', ds = X ? dx : dz, os = X ? ox : oz;
        const den = dy - slope * ds;
        if (Math.abs(den) < 1e-9) continue;
        for (let f = 0; f < 2; f++) {
          if (f && r.open) break;
          if ((f === 0) !== (den < 0)) continue;
          const t = (base + (f ? r.h : 0) + slope * os - oy) / den;
          if (t < 0 || t >= best) continue;
          const px = ox + dx * t, pz = oz + dz * t;
          if (px < r.x0 || px > r.x1 || pz < r.z0 || pz > r.z1) continue;
          best = t; what = r; const sg = f ? -1 : 1, l = Math.hypot(slope, 1);
          nx = X ? -slope / l * sg : 0; ny = sg / l; nz = X ? 0 : -slope / l * sg;
        }
      }
      if (Math.min(tx, tz) > best) break;
      if (tx < tz) { i += si; tx += tdx; } else { j += sj; tz += tdz; }
      if (i < 0 || j < 0 || i >= this.gw || j >= this.gh) break;
    }
    if (this.terrain) {
      let t = 0, prev = 0;
      while (t < best) {
        const h = oy + dy * t - this.terrain(ox + dx * t, oz + dz * t);
        if (h < 0) {
          let a = prev, c = t; for (let q = 0; q < 6; q++) { const m = (a + c) / 2; if (oy + dy * m < this.terrain(ox + dx * m, oz + dz * m)) c = m; else a = m; }
          best = c; what = this.terrain; const px = ox + dx * c, pz = oz + dz * c, e = 0.5;
          nx = this.terrain(px - e, pz) - this.terrain(px + e, pz); ny = 2 * e; nz = this.terrain(px, pz - e) - this.terrain(px, pz + e);
          const l = Math.hypot(nx, ny, nz); nx /= l; ny /= l; nz /= l; break;
        }
        prev = t; t += Math.max(0.25, h * 0.6);
      }
    }
    if (out) { out.nx = nx; out.ny = ny; out.nz = nz; out.what = what; out.t = best; }
    return best;
  }
  sees(ax, ay, az, bx, by, bz) {
    const dx = bx - ax, dy = by - ay, dz = bz - az, d = Math.hypot(dx, dy, dz); if (d < 1e-3) return true;
    return this.ray(ax, ay, az, dx / d, dy / d, dz / d, d) >= d - 0.05;
  }

  // ------------------------------------------------------------ navigation
  nav() {
    if (this.nv) return this.nv;
    const [x0, z0, x1, z1] = this.bounds, c = Math.max(0.5, Math.sqrt((x1 - x0) * (z1 - z0) / 40000));
    const w = Math.ceil((x1 - x0) / c), h = Math.ceil((z1 - z0) / c), ok = new Uint8Array(w * h), Y = new Float32Array(w * h);
    for (let j = 0; j < h; j++) for (let i = 0; i < w; i++) { const x = x0 + (i + 0.5) * c, z = z0 + (j + 0.5) * c; ok[j * w + i] = this.free(x, z, 0.3) ? 1 : 0; Y[j * w + i] = this.floorAt(x, z); }
    return this.nv = { c, w, h, ok, Y, x0, z0, g: new Float32Array(w * h), from: new Int32Array(w * h), seen: new Uint32Array(w * h), gen: 0 };
  }
  setDoor(id, open) { const d = this.doors[id]; if (d && d.open !== open) { d.open = open; this.nv = null; } }
  cell(x, z) {
    const n = this.nav(), i = clamp(Math.floor((x - n.x0) / n.c), 0, n.w - 1), j = clamp(Math.floor((z - n.z0) / n.c), 0, n.h - 1);
    if (n.ok[j * n.w + i]) return j * n.w + i;
    let best = -1, bd = 1e9;
    for (let r = 1; r < 8 && best < 0; r++) for (let b = -r; b <= r; b++) for (let a = -r; a <= r; a++) {
      const I = i + a, J = j + b; if (I < 0 || J < 0 || I >= n.w || J >= n.h || !n.ok[J * n.w + I]) continue;
      const d = a * a + b * b; if (d < bd) { bd = d; best = J * n.w + I; }
    }
    return best;
  }
  clear(ax, az, bx, bz, r = 0.28) {
    const d = Math.hypot(bx - ax, bz - az), n = Math.ceil(d / 0.25); let py = this.floorAt(ax, az);
    for (let i = 1; i <= n; i++) { const x = ax + (bx - ax) * i / n, z = az + (bz - az) * i / n; if (!this.free(x, z, r)) return false; const y = this.floorAt(x, z); if (Math.abs(y - py) > 0.5) return false; py = y; }
    return true;
  }
  // A* over the grid, then pulled tight. Returns [{x,z}] or null.
  path(ax, az, bx, bz) {
    if (this.clear(ax, az, bx, bz)) return [{ x: bx, z: bz }];
    const n = this.nav(), s = this.cell(ax, az), t = this.cell(bx, bz); if (s < 0 || t < 0) return null;
    const { w, h, ok, g, from, seen, Y } = n, gen = ++n.gen, ti = t % w, tj = (t / w) | 0;
    const heap = [[0, s]]; g[s] = 0; from[s] = -1; seen[s] = gen;
    const push = (f, k) => { let i = heap.length; heap.push([f, k]); while (i > 0) { const p = (i - 1) >> 1; if (heap[p][0] <= f) break; heap[i] = heap[p]; i = p; } heap[i] = [f, k]; };
    const pop = () => { const top = heap[0], last = heap.pop(); if (heap.length) { let i = 0; for (;;) { let c = 2 * i + 1; if (c >= heap.length) break; if (c + 1 < heap.length && heap[c + 1][0] < heap[c][0]) c++; if (heap[c][0] >= last[0]) break; heap[i] = heap[c]; i = c; } heap[i] = last; } return top[1]; };
    let found = false, count = 0;
    while (heap.length && count++ < 30000) {
      const k = pop(); if (k === t) { found = true; break; }
      const i = k % w, j = (k / w) | 0;
      for (let b = -1; b <= 1; b++) for (let a = -1; a <= 1; a++) {
        if (!a && !b) continue; const I = i + a, J = j + b; if (I < 0 || J < 0 || I >= w || J >= h) continue;
        const q = J * w + I; if (!ok[q] || Math.abs(Y[q] - Y[k]) > 0.7) continue;
        if (a && b && (!ok[j * w + I] || !ok[J * w + i])) continue;
        const ng = g[k] + (a && b ? 1.414 : 1);
        if (seen[q] === gen && ng >= g[q]) continue;
        seen[q] = gen; g[q] = ng; from[q] = k;
        const di = Math.abs(I - ti), dj = Math.abs(J - tj); push(ng + Math.max(di, dj) + 0.414 * Math.min(di, dj), q);
      }
    }
    if (!found) return null;
    const pts = []; for (let k = t; k >= 0; k = from[k]) pts.push({ x: n.x0 + (k % w + 0.5) * n.c, z: n.z0 + (((k / w) | 0) + 0.5) * n.c });
    pts.reverse(); if (this.free(bx, bz, 0.25)) pts.push({ x: bx, z: bz });
    const out = []; let cx = ax, cz = az, i = 0;
    while (i < pts.length) {
      let j = Math.min(pts.length - 1, i + 24);
      while (j > i && !this.clear(cx, cz, pts[j].x, pts[j].z)) j--;
      out.push(pts[j]); cx = pts[j].x; cz = pts[j].z; i = j + 1;
    }
    return out;
  }
  // Nearest free point to x,z.
  snap(x, z, r = 0.35) {
    if (this.free(x, z, r)) return { x, z };
    for (let d = 0.25; d < 8; d += 0.25) for (let a = 0; a < 16; a++) { const X = x + Math.cos(a / 16 * 6.283) * d, Z = z + Math.sin(a / 16 * 6.283) * d; if (this.free(X, Z, r)) return { x: X, z: Z }; }
    return { x, z };
  }
}

export function roomY(r, x, z) {
  if (!r.ramp) return r.y;
  const t = r.ramp.ax === 'x' ? (x - r.x0) / (r.x1 - r.x0) : (z - r.z0) / (r.z1 - r.z0);
  return r.y + (r.ramp.y1 - r.y) * clamp(t, 0, 1);
}
export const sideName = (ax, dir) => (ax === 'x' ? (dir > 0 ? 'w' : 'e') : (dir > 0 ? 'n' : 's'));
