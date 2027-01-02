// Scene layout shared by simulation and rendering: ground height, colliders,
// surface zones, placed props and named anchors.
import { makeNoise, rng, clamp, smooth, hashStr } from './util.js';
import { PROPS } from './proptable.js';

// Models that block with a circle (radius) or not at all (0). Others use their bounds.
const ROUND = { egg: 4.2, flower: 9, tank: 3.8, dish: 4.5, spire: 2.6, thorn: 0.8, bramble: 0, toutpost: 8, dome: 4, well: 1.1, hay: 0.7, crop: 0, streetlamp: 0.2, lamp: 0.2, beacon: 0,
  gen: 1.2, hatch: 2.8, pylon: 2.2, oxybin: 2, barrel: 0.35, mast: 0.8, turret: 1.3, robot: 4, holo: 1.2, gtank: 1.6, rtable: 0.6, pillar: 0.4, planter: 0.6, stool: 0, chair: 0, floorlamp: 0,
  rock1: 0.7, rock2: 0.85, rock3: 0.8, rock4: 0.5, rock5: 0.6, cliff1: 0.8, charge: 0, cache: 0, slab: 0, girder: 0, bridge: 0, door: 0, rackw: 0, grave: 0, bike: 0, plow: 0, broom: 0, airship: 0, drone: 0, tdrone: 0, monorail: 0, tower: 0 };
const TREES = { tree: 0.4, pine: 0.35, palm: 0.3, bare: 0.3, bush: 0, far: 0, farpine: 0 };

export class World {
  constructor(def = {}) {
    this.def = def; this.id = def.id || 'void';
    this.seed = def.seed ?? hashStr(this.id);
    this.noise = makeNoise(this.seed); this.rand = rng(this.seed);
    this.bounds = def.bounds || [-80, -80, 80, 80]; // x0 z0 x1 z1
    this.indoor = !!def.indoor;
    this.gravity = def.g ?? 1;
    this.cols = []; this.props = []; this.zones = []; this.flats = []; this.craters = []; this.paths = []; this.anchors = {}; this.lights = []; this.decks = []; this.spawns = {}; this.geo = []; this.keep = []; this.emitters = [];
    this.water = def.water ?? null;
    const t = this.t = { amp: 0, freq: 0.02, ridge: 0, rim: 0, rimAt: 90, ...def.terrain };
    this.base = t.base || 0;
  }
  // ------------------------------------------------------------ authoring
  flat(x, z, r, h = 0, soft = 12) { this.flats.push({ x, z, r, h, soft }); return this; }
  crater(x, z, r, d) { this.craters.push({ x, z, r, d }); return this; }
  path(pts, w = 4) { this.paths.push({ pts, w }); return this; }
  at(name, x, z, yaw = 0) { this.anchors[name] = { x, z, yaw }; return this; }
  zone(kind, x, z, r, o = {}) { this.zones.push({ kind, x, z, r, ...o }); return this; }
  light(x, y, z, c = 0xffd0a0, i = 20, r = 20) { this.lights.push({ x, y, z, c, i, r }); return this; }
  deck(x0, z0, x1, z1, y) { this.decks.push({ x0, z0, x1, z1, y }); return this; }
  // Keep scatter away from a spot.
  clear(x, z, r, bare = false) { this.keep.push({ x, z, r, bare }); return this; }
  emit(kind, x, y, z, o = {}) { this.emitters.push({ kind, x, y, z, ...o }); return this; }
  // prop(model, x, z, {r: yaw, s: scale, y, col: radius | [hw, hd, h] | 0, ...})
  prop(m, x, z, o = {}) {
    const p = { m, x, z, r: o.r || 0, s: o.s || 1, y: o.y, ...o };
    const P = PROPS[m];
    if (!P && !(m in TREES)) throw new Error('unknown prop ' + m);
    this.props.push(p);
    let c = o.col, ox = 0, oz = 0;
    if (c === undefined) {
      if (!P) c = TREES[m];
      else if (P[0] === 'arms' || P[0] === 'capital' || (o.y || 0) > 2) c = 0;
      else if (m in ROUND) c = ROUND[m];
      else { c = [(P[3] - P[1]) / 2 * 0.92, (P[4] - P[2]) / 2 * 0.92, P[5]]; ox = (P[1] + P[3]) / 2 * p.s; oz = (P[2] + P[4]) / 2 * p.s; }
    }
    const cs = Math.cos(p.r), sn = Math.sin(p.r), cx = x + ox * cs + oz * sn, cz = z - ox * sn + oz * cs;
    if (typeof c === 'number') { if (c > 0) p.c = this.post(x, z, c * p.s, (o.h || (P ? P[5] : 8)) * p.s, { p }); }
    else if (c) p.c = this.block(cx, cz, c[0] * p.s, c[1] * p.s, (c[2] ?? 4) * p.s, p.r, { p });
    return p;
  }
  // Scatter n props inside a rectangle, avoiding paths, clearings and colliders.
  scatter(models, n, [x0, z0, x1, z1], o = {}) {
    const R = this.rand, [s0, s1] = o.s || [0.8, 1.3], out = [];
    for (let i = 0, tries = 0; i < n && tries < n * 8; tries++) {
      const x = R.range(x0, x1), z = R.range(z0, z1), m = R.pick(models), s = R.range(s0, s1), r = R() * 6.283;
      if (this.paths.length && this.pathDist(x, z) < (o.gap ?? 2)) continue;
      if (this.keep.some(k => Math.hypot(x - k.x, z - k.z) < k.r)) continue;
      if (this.inside(x, z, o.pad ?? 1.5)) continue;
      if (o.ok && !o.ok(x, z, this)) continue;
      if (this.water !== null && !o.wet && this.ground(x, z) < this.water + 0.3) continue;
      out.push(this.prop(m, x, z, { r, s, y: o.y, col: o.col, deco: true, v: i, tint: o.tint })); i++;
    }
    return out;
  }

  // ------------------------------------------------------------ architecture
  // A box of scanned material. (x, y, z) is the centre of its base.
  box(mat, x, y, z, w, h, d, o = {}) {
    const g = { k: 'box', mat, x, y, z, w, h, d, r: o.r || 0, ...o };
    this.geo.push(g);
    if (o.col !== false && y < 1.8 && y + h > 0.5 && !o.rx && !o.rz) g.solid = this.block(x, z, w / 2, d / 2, y + h, g.r, o.pass ? { pass: true } : {});
    return g;
  }
  cyl(mat, x, y, z, r, h, o = {}) {
    const g = { k: 'cyl', mat, x, y, z, rad: r, h, ...o };
    this.geo.push(g);
    if (o.col !== false && y < 1.8 && y + h > 0.5 && !o.rx && !o.rz) g.solid = this.post(x, z, r, y + h);
    return g;
  }
  shape(k, mat, x, y, z, o = {}) { const g = { k, mat, x, y, z, ...o }; this.geo.push(g); return g; }
  glow(c, x, y, z, w, h, d, o = {}) { return this.box('glow', x, y, z, w, h, d, { c, col: false, ...o }); }
  // A city block with windows.
  bldg(x, z, w, d, h, o = {}) { const g = { k: 'bldg', x, y: o.y || 0, z, w, h, d, r: o.r || 0, seed: this.rand(), ...o }; this.geo.push(g); if (o.col !== false && !o.y) g.solid = o.round ? this.post(x, z, w / 2, h) : this.block(x, z, w / 2, d / 2, h, g.r); return g; }
  // Columbia's high-rises: a conical jumble of granite with trees on the ledges.
  crag(x, z, r, h, o = {}) {
    const R = rng(hashStr(`${x | 0},${z | 0},crag`)), tiers = o.tiers || 6, cols = o.cols || [0xd8c8b8, 0xc0b4a8, 0xe0d0c0, 0xb0a8a0];
    const mass = (mx, my, mz, mr, mh, taper) => this.bldg(mx, mz, mr * 2, mr * 2, mh, { round: true, seg: R.int(5, 7), top: mr * taper, y: my, abs: true, col: false, r: R() * 3, c: R.pick(cols), k2: 1.8, style: 2, fl: 5, base: 2, cap: false });
    const tree = (tx, ty, tz) => this.prop(R() < 0.35 ? 'farpine' : 'far', tx, tz, { y: ty - 2, abs: true, s: R.range(1.5, 2.6) * (o.ts || 1), v: R.int(0, 2), r: R() * 6, col: 0 });
    let cx = x, cz = z, y = o.y || 0;
    for (let i = 0; i < tiers; i++) {
      const t = i / tiers, rr = r * (1 - t * 0.8), th = h / tiers * R.range(0.8, 1.25), taper = R.range(0.72, 0.86);
      mass(cx, y, cz, rr, th, taper);
      this.cyl('plain', cx, y + th - 1, cz, rr * taper * 1.03, 2, { col: false, abs: true, seg: 7, c: 0x3e5228, rough: 0.95, noshadow: true });
      const n = i < tiers - 1 ? R.int(3, 5) : 1;
      for (let k = 0; k < n; k++) {
        const a = R() * 6.283, d = rr * R.range(0.65, 1.0), w = rr * R.range(0.3, 0.55), bh = th * R.range(0.8, 2.0), bx = cx + Math.cos(a) * d, bz = cz + Math.sin(a) * d;
        mass(bx, y - (i ? th * 0.3 : 0), bz, w, bh, R.range(0.45, 0.7));
        tree(bx, y - (i ? th * 0.3 : 0) + bh, bz);
      }
      for (let k = 0; k < (o.trees ?? 4); k++) { const a = R() * 6.283; tree(cx + Math.cos(a) * rr * taper * 0.92, y + th, cz + Math.sin(a) * rr * taper * 0.92); }
      y += th; cx += R.range(-1, 1) * rr * 0.1; cz += R.range(-1, 1) * rr * 0.1;
    }
    mass(cx, y, cz, r * 0.22, h * 0.16, 0.1);
    return this;
  }
  // An enclosed room centred on (cx, cz).
  room(w, d, h, o = {}) {
    const cx = o.x || 0, cz = o.z || 0, wall = o.wall || 'wall', fl = o.floor || 'floor', ce = o.ceil || wall, t = 0.4;
    this.bounds = [cx - w / 2, cz - d / 2, cx + w / 2, cz + d / 2]; this.ceil = h; this.roomDef = { w, d, h, cx, cz, ...o };
    const F = { col: false, uv: o.uv || 3 };
    this.box(fl, cx, -t, cz, w + t * 2, t, d + t * 2, { ...F, c: o.fc, rough: o.frough });
    if (!o.open) this.box(ce, cx, h, cz, w + t * 2, t, d + t * 2, { ...F, c: o.cc ?? o.wc, noshadow: true });
    const W = { ...F, c: o.wc, noshadow: true, uv: o.wuv || o.uv || 3 };
    this.box(wall, cx - w / 2 - t / 2, 0, cz, t, h, d, W); this.box(wall, cx + w / 2 + t / 2, 0, cz, t, h, d, W);
    this.box(wall, cx, 0, cz - d / 2 - t / 2, w, h, t, W);
    if (o.win) { // glazed far wall
      const [sill, top] = o.win, z = cz + d / 2 + t / 2;
      this.box(wall, cx, 0, z, w, sill, t, W); this.box(wall, cx, top, z, w, h - top, t, W);
      const n = Math.max(2, Math.round(w / 4));
      for (let i = 0; i <= n; i++) this.box(o.trim || 'iron', cx - w / 2 + i * w / n, sill, z, 0.25, top - sill, 0.3, { col: false, c: o.tc });
    } else this.box(wall, cx, 0, cz + d / 2 + t / 2, w, h, t, W);
    if (o.trim) {
      const T = { col: false, c: o.tc, noshadow: true };
      for (const sx of [-1, 1]) { this.box(o.trim, cx + sx * (w / 2 - 0.05), 0, cz, 0.12, 0.9, d, T); this.box(o.trim, cx + sx * (w / 2 - 0.1), h - 0.35, cz, 0.2, 0.35, d, T); }
      for (const sz of [-1, 1]) { this.box(o.trim, cx, 0, cz + sz * (d / 2 - 0.05), w, 0.9, 0.12, T); this.box(o.trim, cx, h - 0.35, cz + sz * (d / 2 - 0.1), w, 0.35, 0.2, T); }
    }
    if (o.ribs) for (let z = cz - d / 2 + o.ribs / 2; z < cz + d / 2; z += o.ribs) {
      const T = { col: false, c: o.tc, noshadow: true }, m = o.trim || 'plate';
      for (const sx of [-1, 1]) this.box(m, cx + sx * (w / 2 - 0.2), 0, z, 0.4, h, 0.5, T);
      this.box(m, cx, h - 0.4, z, w, 0.4, 0.5, T);
      if (o.strip && z + o.ribs / 2 < cz + d / 2 - 0.5) this.fixture(o.strip, cx, h, z + o.ribs / 2, Math.min(w * 0.5, 8), 0.3, o.stripK, h > 6 ? 1.2 : 0);
    }
    if (o.strip && !o.ribs) for (let x = cx - w / 2 + 3; x < cx + w / 2 - 1; x += 5) for (let z = cz - d / 2 + 3; z < cz + d / 2 - 1; z += 5) this.fixture(o.strip, x, h, z, 1.6, 0.6, o.stripK);
    if (o.line) for (const sx of [-1, 1]) this.glow(o.line, cx + sx * (w / 2 - 0.12), 0.92, cz, 0.04, 0.05, d, { k2: 2 });
    if (o.lamps !== false) { const n = Math.max(1, Math.round(d / 12)); for (let i = 0; i < n; i++) { this.light(cx, Math.max(2.2, h * 0.7), cz - d / 2 + (i + 0.5) * d / n, o.strip || 0xffe8d0, o.li || 18, Math.max(w, 14)); this.lights[this.lights.length - 1].fill = true; } }
    return this;
  }
  // ------------------------------------------------------------ dressing (nothing here blocks movement)
  fixture(c, x, y, z, w, d, k2, drop = 0) {
    const N = { col: false, noshadow: true, c: 0x3a3c3e };
    this.box('plain', x, y - drop - 0.1, z, w + 0.12, 0.1, d + 0.12, N); this.glow(c, x, y - drop - 0.13, z, w, 0.04, d, { k2, fixture: true });
    if (drop) for (const s of [-0.4, 0.4]) this.box('plain', x + s * w, y - drop, z, 0.04, drop, 0.04, N);
  }
  // A point on a wall of the room: side 'n' (+z), 's', 'e' (+x) or 'w'; `u` runs along it, `off` comes out from it.
  onWall(side, u, off = 0) {
    const [x0, z0, x1, z1] = this.bounds;
    return side === 'n' ? { x: u, z: z1 - off, r: Math.PI } : side === 's' ? { x: u, z: z0 + off, r: 0 } : side === 'e' ? { x: x1 - off, z: u, r: -Math.PI / 2 } : { x: x0 + off, z: u, r: Math.PI / 2 };
  }
  // A slab fixed flat to a wall, centred at height y.
  mount(side, u, y, w, h, t, mat = 'plain', o = {}) {
    const p = this.onWall(side, u, (o.off || 0) + t / 2), along = side === 'n' || side === 's';
    return this.box(mat, p.x, y - h / 2, p.z, along ? w : t, h, along ? t : w, { col: false, noshadow: true, ...o });
  }
  // A framed window, screen or picture.
  pane(side, u, y, w, h, kind, o = {}) {
    const f = o.f ?? 0.08, t = o.t ?? 0.1, F = { c: o.fc ?? 0x2c2e30 }, p = this.onWall(side, u, (o.off || 0) + 0.03);
    this.shape('pane', '', p.x, y, p.z, { r: p.r, w, h, kind, c: o.c, k2: o.k2, seed: o.seed });
    if (!f) return this;
    const mat = o.fm || 'plain', put = (du, dy, bw, bh, bt = t) => this.mount(side, u + du, y + dy, bw, bh, bt, mat, { ...F, off: o.off });
    put(0, h / 2 + f / 2, w + f * 2, f); put(0, -h / 2 - f / 2, w + f * 2, f, o.sill ? t * 1.8 : t); put(-w / 2 - f / 2, 0, f, h); put(w / 2 + f / 2, 0, f, h);
    for (let i = 1; i < (o.bars || 1); i++) put(-w / 2 + i * w / o.bars, 0, f * 0.6, h, t * 0.7);
    for (let i = 1; i < (o.rows || 1); i++) put(0, -h / 2 + i * h / o.rows, w, f * 0.6, t * 0.7);
    return this;
  }
  // A pipe between two points on one axis.
  pipe(x0, y0, z0, x1, y1, z1, r, c = 0x707478, mat = 'plain') {
    const L = Math.hypot(x1 - x0, y1 - y0, z1 - z0), o = { col: false, noshadow: true, c, seg: 10 };
    if (Math.abs(x1 - x0) > 0.01) return this.cyl(mat, Math.max(x0, x1), y0, z0, r, L, { ...o, rz: Math.PI / 2 });
    if (Math.abs(z1 - z0) > 0.01) return this.cyl(mat, x0, y0, Math.min(z0, z1), r, L, { ...o, rx: Math.PI / 2 });
    return this.cyl(mat, x0, Math.min(y0, y1), z0, r, L, o);
  }
  // Conduits along both long walls under the ceiling, with drops at intervals.
  pipes(n = 3, r = 0.07, cols = [0x6a7078, 0x8a5a30, 0x50606a]) {
    const [x0, z0, x1, z1] = this.bounds, h = this.ceil;
    for (const s of [-1, 1]) {
      const x = s < 0 ? x0 : x1;
      for (let i = 0; i < n; i++) this.pipe(x - s * (0.5 + i * r * 3), h - 0.5 - r, z0, x - s * (0.5 + i * r * 3), h - 0.5 - r, z1, r * (i ? 0.8 : 1.2), cols[i % cols.length]);
      for (let z = z0 + 2; z < z1; z += 4) this.box('plain', x - s * (0.45 + n * r * 1.5), h - 0.55 - r * 2.4, z, n * r * 3 + 0.2, 0.05, 0.08, { col: false, noshadow: true, c: 0x303234 });
    }
    return this;
  }
  vent(side, u, y, w = 1, h = 0.6) {
    this.mount(side, u, y, w, h, 0.05, 'plain', { c: 0x101112 });
    for (let i = 0; i < 6; i++) this.mount(side, u, y - h / 2 + (i + 0.5) * h / 6, w, h / 14, 0.09, 'plain', { c: 0x5a5e62 });
    return this;
  }
  wall(x0, z0, x1, z1, h = 4, o = {}) {
    const c = { x: (x0 + x1) / 2, z: (z0 + z1) / 2, hw: Math.abs(x1 - x0) / 2, hd: Math.abs(z1 - z0) / 2, h, rot: 0, cs: 1, sn: 0, ...o };
    this.cols.push(c); return c;
  }
  block(x, z, hw, hd, h, rot = 0, o = {}) { const c = { x, z, hw, hd, h, rot, cs: Math.cos(rot), sn: Math.sin(rot), ...o }; this.cols.push(c); return c; }
  post(x, z, r, h = 6, o = {}) { const c = { x, z, r, h, ...o }; this.cols.push(c); return c; }

  // ------------------------------------------------------------ queries
  pathDist(x, z) {
    let best = 1e9;
    for (const { pts, w } of this.paths) for (let i = 0; i < pts.length - 1; i++) {
      const [ax, az] = pts[i], [bx, bz] = pts[i + 1], dx = bx - ax, dz = bz - az;
      const t = clamp(((x - ax) * dx + (z - az) * dz) / (dx * dx + dz * dz || 1), 0, 1);
      best = Math.min(best, Math.hypot(x - ax - dx * t, z - az - dz * t) - w / 2);
    }
    return best;
  }
  raw(x, z) {
    const t = this.t, n = this.noise;
    let h = this.base;
    if (t.amp) h += (n.fbm(x * t.freq + 50, z * t.freq + 50, 4) - 0.5) * 2 * t.amp;
    if (t.ridge) h += n.ridge(x * t.freq * 0.7, z * t.freq * 0.7, 4) * t.ridge;
    if (t.fn) h += t.fn(x, z, n);
    return h;
  }
  ground(x, z) {
    if (this.indoor || this.t.none) return this.base;
    let h = this.raw(x, z);
    for (const f of this.flats) { const d = Math.hypot(x - f.x, z - f.z); if (d < f.r + f.soft) h += (f.h - h) * (1 - smooth((d - f.r) / f.soft)); }
    if (this.t.pathFlat && this.paths.length) { const d = this.pathDist(x, z); if (d < 8) h += (this.base - h) * (1 - smooth(d / 8)) * this.t.pathFlat; }
    for (const c of this.craters) {
      const d = Math.hypot(x - c.x, z - c.z) / c.r;
      if (d < 1.6) h += d < 1 ? -c.d * (1 - d * d) + c.d * 0.25 * smooth((d - 0.7) / 0.3) : c.d * 0.25 * (1 - smooth((d - 1) / 0.6));
    }
    const t = this.t;
    if (t.rim) {
      const [x0, z0, x1, z1] = this.bounds, out = Math.max(x0 - x, x - x1, z0 - z, z - z1);
      if (out > -10 && !(t.rimMask && t.rimMask(x, z))) h += smooth((out + 10) / t.rimAt) * t.rim * (0.45 + this.noise.ridge(x * 0.008, z * 0.008, 4) * 1.1);
    }
    return h;
  }
  height(x, z) {
    let h = this.ground(x, z);
    for (const d of this.decks) if (x >= d.x0 && x <= d.x1 && z >= d.z0 && z <= d.z1 && d.y > h) h = d.y;
    return h;
  }
  zoneAt(x, z) { for (const q of this.zones) if (q.box ? x > q.box[0] && x < q.box[2] && z > q.box[1] && z < q.box[3] : Math.hypot(x - q.x, z - q.z) < q.r) return q; return null; }
  anchor(a) {
    if (Array.isArray(a)) return { x: a[0], z: a[1], yaw: a[2] || 0 };
    if (a && typeof a === 'object') return a;
    const r = this.anchors[a];
    if (!r) throw new Error(`no anchor ${a} in ${this.id}`);
    return r;
  }

  // Push a circle out of colliders. Returns true on contact.
  collide(p, rad, feet = 0) {
    let hit = false;
    for (const c of this.cols) {
      if (c.off || (c.top !== undefined && feet >= c.top)) continue;
      const dx = p.x - c.x, dz = p.z - c.z;
      if (c.r !== undefined) {
        const m = c.r + rad; if (Math.abs(dx) > m || Math.abs(dz) > m) continue;
        const d = Math.hypot(dx, dz);
        if (d < m) { const k = d > 1e-5 ? (m - d) / d : 0; p.x += d > 1e-5 ? dx * k : m; p.z += dz * k; hit = true; }
      } else {
        const m = c.hw + c.hd + rad; if (Math.abs(dx) > m || Math.abs(dz) > m) continue;
        // into box space (rotation about y, same sense as three.js)
        let lx = dx * c.cs - dz * c.sn, lz = dx * c.sn + dz * c.cs;
        const qx = clamp(lx, -c.hw, c.hw), qz = clamp(lz, -c.hd, c.hd), ex = lx - qx, ez = lz - qz, d = Math.hypot(ex, ez);
        if (d >= rad) continue;
        if (d > 1e-5) { lx = qx + ex / d * rad; lz = qz + ez / d * rad; }
        else if (c.hw - Math.abs(lx) < c.hd - Math.abs(lz)) lx = Math.sign(lx || 1) * (c.hw + rad); else lz = Math.sign(lz || 1) * (c.hd + rad);
        p.x = c.x + lx * c.cs + lz * c.sn; p.z = c.z - lx * c.sn + lz * c.cs; hit = true;
      }
    }
    const [x0, z0, x1, z1] = this.bounds;
    if (p.x < x0 + rad || p.x > x1 - rad || p.z < z0 + rad || p.z > z1 - rad) { p.x = clamp(p.x, x0 + rad, x1 - rad); p.z = clamp(p.z, z0 + rad, z1 - rad); hit = true; }
    return hit;
  }
  inside(x, z, pad = 0) {
    for (const c of this.cols) {
      if (c.off) continue;
      const dx = x - c.x, dz = z - c.z;
      if (c.r !== undefined) { if (Math.hypot(dx, dz) < c.r + pad) return c; }
      else if (Math.abs(dx * c.cs - dz * c.sn) < c.hw + pad && Math.abs(dx * c.sn + dz * c.cs) < c.hd + pad) return c;
    }
    return null;
  }
  // Distance along a ray to the first collider or the ground.
  raycast(o, d, max, ground = true) {
    let best = max;
    for (const c of this.cols) {
      if (c.off || c.pass) continue;
      const dx = o.x - c.x, dz = o.z - c.z, ext = (c.r ?? c.hw + c.hd);
      const along = -(dx * d.x + dz * d.z);
      if (along < -ext || along > best + ext) continue;
      let t = -1;
      if (c.r !== undefined) {
        const a = d.x * d.x + d.z * d.z; if (a < 1e-9) continue;
        const b = dx * d.x + dz * d.z, q = b * b - a * (dx * dx + dz * dz - c.r * c.r);
        if (q < 0) continue; t = (-b - Math.sqrt(q)) / a;
      } else {
        const lx = dx * c.cs - dz * c.sn, lz = dx * c.sn + dz * c.cs, vx = d.x * c.cs - d.z * c.sn, vz = d.x * c.sn + d.z * c.cs;
        let t0 = -1e9, t1 = 1e9;
        for (const [p, v, h] of [[lx, vx, c.hw], [lz, vz, c.hd]]) {
          if (Math.abs(v) < 1e-9) { if (Math.abs(p) > h) { t1 = -1; break; } continue; }
          let a = (-h - p) / v, b = (h - p) / v; if (a > b) [a, b] = [b, a];
          t0 = Math.max(t0, a); t1 = Math.min(t1, b);
        }
        if (t0 <= t1) t = t0;
      }
      if (t < 0 || t >= best) continue;
      const base = c.y0 ??= this.ground(c.x, c.z), y = o.y + d.y * t;
      if (y > base + c.h || y < base - 2) continue;
      best = t;
    }
    if (ground && !this.indoor) {
      let prev = 0;
      for (let t = 1; t < best + 2; t += t < 30 ? 1 : 2.5) {
        const tt = Math.min(t, best);
        if (o.y + d.y * tt < this.height(o.x + d.x * tt, o.z + d.z * tt)) {
          let a = prev, b = tt;
          for (let i = 0; i < 6; i++) { const m = (a + b) / 2; if (o.y + d.y * m < this.height(o.x + d.x * m, o.z + d.z * m)) b = m; else a = m; }
          return b;
        }
        prev = tt; if (tt >= best) break;
      }
    } else if (ground && d.y < 0) { const t = (this.base - o.y) / d.y; if (t < best) best = t; }
    return best;
  }
  sees(a, b) {
    const dx = b.x - a.x, dy = b.y - a.y, dz = b.z - a.z, L = Math.hypot(dx, dy, dz);
    return L < 0.5 || this.raycast(a, { x: dx / L, y: dy / L, z: dz / L }, L, false) >= L - 0.3;
  }
  // A free spot near (x,z).
  free(x, z, rad = 0.6) {
    const p = { x, z };
    for (let i = 0; i < 4; i++) if (!this.collide(p, rad)) break;
    return p;
  }
}
