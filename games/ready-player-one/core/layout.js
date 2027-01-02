// Zone layout shared by simulation and renderer: terrain, solids, scenery and named spots.
import { rng, fbm, clamp, lerp, smoothstep, hashStr } from './util.js';
import { MODELS } from './models.js';

const CELL = 8;

export class Layout {
  constructor(id, o = {}) {
    Object.assign(this, { id, name: id, sub: '', look: 'ludus', r: 150, indoor: false, music: 'explore', sector: 1, rules: 'pve', safe: false, real: false, fare: 0 }, o);
    this.rand = rng(hashStr(id));
    this.items = []; this.cols = []; this.spots = {}; this.lamps = []; this.mobs = []; this.npcs = []; this.exits = []; this.flats = []; this.paths = []; this.rooms = []; this.fx = []; this.signs = []; this.keep = []; this.floors = [];
    this.grid = new Map(); this.spawn = { x: 0, z: 0, a: Math.PI };
    this.terrain = o.terrain || null;
  }
  // ------------------------------------------------------------ terrain
  raw(x, z) {
    const t = this.terrain; if (!t) return 0;
    let h = fbm(x / (t.scale || 80), z / (t.scale || 80), t.seed || 1, 4) * (t.amp || 0);
    if (t.edge) { const d = Math.hypot(x, z); h += smoothstep(this.r * 0.85, this.r * 1.9, d) * t.edge * (0.6 + 0.6 * fbm(x / 120, z / 120, 9, 3)); }
    if (t.fn) h += t.fn(x, z);
    return h;
  }
  height(x, z) {
    let h = this.raw(x, z);
    for (const f of this.flats) {
      const d = f.w ? Math.max(Math.abs(x - f.x) - f.w / 2, Math.abs(z - f.z) - f.d / 2) : Math.hypot(x - f.x, z - f.z) - f.r;
      if (d < f.e) h = lerp(h, f.h, 1 - smoothstep(0, f.e, d));
    }
    for (const f of this.hills) { const d = Math.hypot(x - f.x, z - f.z); if (d < f.r) h += f.h * (1 - smoothstep(f.top, f.r, d)); }
    return h;
  }
  hills = [];
  flat(x, z, r, h = this.raw(x, z), e = 12) { this.flats.push({ x, z, r, h, e }); if (r < 100) this.keep.push({ x, z, r }); return h; }
  flatBox(x, z, w, d, h = this.raw(x, z), e = 10) { this.flats.push({ x, z, w, d, h, e }); this.keep.push({ x, z, w, d }); return h; }
  hill(x, z, r, h, top = 0) { this.hills.push({ x, z, r, h, top }); }
  path(pts, w = 4, mat = 'dirt') { this.paths.push({ pts, w, mat }); }
  pathDist(x, z) {
    let best = 1e9, m = null;
    for (const p of this.paths) for (let i = 0; i < p.pts.length - 1; i++) {
      const [ax, az] = p.pts[i], [bx, bz] = p.pts[i + 1], dx = bx - ax, dz = bz - az;
      const t = clamp(((x - ax) * dx + (z - az) * dz) / (dx * dx + dz * dz || 1), 0, 1), d = Math.hypot(x - ax - dx * t, z - az - dz * t) - p.w / 2;
      if (d < best) { best = d; m = p; }
    }
    return { d: best, p: m };
  }
  clear(x, z, r = 0) { this.keep.push({ x, z, r }); }
  free(x, z, pad = 2) {
    for (const k of this.keep) if (k.w ? Math.abs(x - k.x) < k.w / 2 + pad && Math.abs(z - k.z) < k.d / 2 + pad : Math.hypot(x - k.x, z - k.z) < k.r + pad) return false;
    return this.pathDist(x, z).d > pad;
  }

  // ------------------------------------------------------------ collision
  col(c) {
    this.cols.push(c);
    const R = c.r ?? Math.hypot(c.hw, c.hd);
    for (let i = Math.floor((c.x - R) / CELL); i <= Math.floor((c.x + R) / CELL); i++) for (let j = Math.floor((c.z - R) / CELL); j <= Math.floor((c.z + R) / CELL); j++) {
      const k = i * 4096 + j; let a = this.grid.get(k); if (!a) this.grid.set(k, a = []); a.push(c);
    }
    return c;
  }
  solid(x, z, w, d, y0, y1, a = 0, o = {}) { return this.col({ x, z, hw: w / 2, hd: d / 2, y0, y1, c: Math.cos(a), s: Math.sin(a), ...o }); }
  post(x, z, r, y0, y1, o = {}) { return this.col({ x, z, r, y0, y1, ...o }); }
  near(x, z) { return this.grid.get(Math.floor(x / CELL) * 4096 + Math.floor(z / CELL)) || NONE; }
  inside(c, x, z, pad = 0) {
    const dx = x - c.x, dz = z - c.z;
    if (c.r !== undefined) return dx * dx + dz * dz < (c.r + pad) ** 2;
    return Math.abs(dx * c.c - dz * c.s) < c.hw + pad && Math.abs(dx * c.s + dz * c.c) < c.hd + pad;
  }
  /** Highest walkable surface at or below y + step. */
  ground(x, z, y = 1e9, step = 0.5) {
    let g = this.void ? -1e4 : this.indoor ? 0 : this.height(x, z);
    for (const c of this.near(x, z)) if (!c.off && !c.wall && c.y1 <= y + step && c.y1 > g && this.inside(c, x, z)) g = c.y1;
    return g;
  }
  /** Push a circle out of solids. */
  push(p, rad, h = 1.7, step = 0.5) {
    let hit = false;
    for (let it = 0; it < 2; it++) {
      for (let ox = -1; ox <= 1; ox += 2) for (let oz = -1; oz <= 1; oz += 2) {
        for (const c of this.near(p.x + ox * rad, p.z + oz * rad)) {
          if (c.off || c.y1 <= p.y + step || c.y0 >= p.y + h) continue;
          const dx = p.x - c.x, dz = p.z - c.z;
          if (c.r !== undefined) {
            const d = Math.hypot(dx, dz), m = c.r + rad;
            if (d < m) { const k = d > 1e-5 ? (m - d) / d : 0; if (k) { p.x += dx * k; p.z += dz * k; } else p.x += m; hit = true; }
          } else {
            let lx = dx * c.c - dz * c.s, lz = dx * c.s + dz * c.c;
            const qx = clamp(lx, -c.hw, c.hw), qz = clamp(lz, -c.hd, c.hd), ex = lx - qx, ez = lz - qz, d = Math.hypot(ex, ez);
            if (d >= rad) continue;
            if (d > 1e-5) { lx = qx + ex / d * rad; lz = qz + ez / d * rad; }
            else if (c.hw - Math.abs(lx) < c.hd - Math.abs(lz)) lx = Math.sign(lx || 1) * (c.hw + rad); else lz = Math.sign(lz || 1) * (c.hd + rad);
            p.x = c.x + lx * c.c + lz * c.s; p.z = c.z - lx * c.s + lz * c.c; hit = true;
          }
        }
      }
    }
    if (!this.indoor && !this.void) { const d = Math.hypot(p.x, p.z); if (d > this.r) { p.x *= this.r / d; p.z *= this.r / d; } }
    return hit;
  }
  blocked(x, z, y, rad = 0.3, h = 1.6) {
    for (const c of this.near(x, z)) if (!c.off && c.y1 > y + 0.5 && c.y0 < y + h && this.inside(c, x, z, rad)) return true;
    return false;
  }
  /** Fraction of the segment a->b that is clear of tall solids (camera). */
  cast(ax, ay, az, bx, by, bz) {
    const L = Math.hypot(bx - ax, by - ay, bz - az), n = Math.ceil(L / 0.3);
    for (let i = 1; i <= n; i++) {
      const t = i / n, x = lerp(ax, bx, t), y = lerp(ay, by, t), z = lerp(az, bz, t);
      if (!this.void && !this.indoor && y < this.height(x, z) + 0.3) return (i - 1) / n;
      for (const c of this.near(x, z)) if (!c.off && !c.thin && y > c.y0 && y < c.y1 + 0.1 && this.inside(c, x, z, 0.2)) return (i - 1) / n;
    }
    return 1;
  }

  // ------------------------------------------------------------ scenery
  y(x, z, y) { return y ?? (this.indoor || this.void ? 0 : this.height(x, z)); }
  add(k, o) { const it = { k, ...o }; this.items.push(it); return it; }
  /** Everything placed inside fn can be shown or hidden together under one tag. */
  group(tag, fn) {
    const lists = [this.items, this.fx, this.lamps, this.cols], n = lists.map(l => l.length); fn();
    lists.forEach((l, i) => { for (let j = n[i]; j < l.length; j++) l[j].tag = tag; });
  }
  /** Box with base at y. o: a (yaw), c (tint), solid=false, walk */
  box(mat, x, z, w, h, d, o = {}) {
    const y = this.y(x, z, o.y), a = o.a || 0;
    this.add('box', { mat, x, y, z, w, h, d, a, c: o.c, rx: o.rx, rz: o.rz, bev: o.bev, tag: o.tag, ns: o.ns });
    if (o.solid !== false && h > 0.25) this.solid(x, z, w, d, y, y + h, a, { thin: o.thin || (w < 0.8 && d < 0.8), tag: o.tag });
    return this;
  }
  cyl(mat, x, z, r, h, o = {}) {
    const y = this.y(x, z, o.y);
    this.add('cyl', { mat, x, y, z, r, r2: o.r2 ?? r, h, c: o.c, seg: o.seg, tag: o.tag, open: o.open });
    if (o.solid !== false && h > 0.25) this.post(x, z, r, y, y + h, { thin: r < 0.6, tag: o.tag });
    return this;
  }
  /** A Blender model. o: a, s, y, tint, solid (true|false|'post'|[w,d,h]) */
  prop(m, x, z, o = {}) {
    const b = MODELS[m]; if (!b) throw new Error('no model ' + m);
    const s = o.s || 1, a = o.a || 0, y = this.y(x, z, o.y);
    const it = this.add('prop', { m, x, y, z, a, s, tint: o.tint, tag: o.tag, rx: o.rx, rz: o.rz, spin: o.spin, anim: o.anim, far: o.far });
    const w = (b[4] - b[1]) * s, h = (b[5] - Math.max(0, b[2])) * s, d = (b[6] - b[3]) * s;
    const solid = o.solid ?? (h > 0.6 && Math.max(w, d) > 0.5 && b[2] * s > -0.5 && !o.rx && !o.rz);
    if (solid) {
      const cx = (b[1] + b[4]) / 2 * s, cz = (b[3] + b[6]) / 2 * s, ca = Math.cos(a), sa = Math.sin(a);
      const px = x + cx * ca + cz * sa, pz = z - cx * sa + cz * ca, k = o.k || 0.85;
      if (solid === 'post') this.post(x, z, o.r || 0.3 * s, y, y + h, { thin: true, tag: o.tag });
      else if (Array.isArray(solid)) this.solid(x, z, solid[0], solid[1], y, y + (solid[2] || h), a, { tag: o.tag });
      else this.solid(px, pz, w * k, d * k, y, y + h, a, { thin: h < 2.2 || Math.min(w, d) < 1, tag: o.tag });
    }
    return it;
  }
  tree(kind, x, z, s = 1, o = {}) {
    const y = this.y(x, z, o.y);
    this.add('tree', { kind, x, y, z, s, a: this.rand() * 6.28, v: this.rand() });
    if (kind !== 'bush' && kind !== 'fern' && o.solid !== false && Math.hypot(x, z) < this.r + 5) this.post(x, z, 0.35 * s, y - 1, y + 6 * s, { thin: true });
  }
  rock(x, z, s = 1, o = {}) {
    const y = this.y(x, z, o.y);
    this.add('rock', { x, y, z, s, sy: o.sy || 0.7, a: this.rand() * 6.28, v: this.rand(), mat: o.mat || 'rock', c: o.c });
    if (s > 0.7 && o.solid !== false) this.post(x, z, s * 0.85, y - 1, y + s * (o.sy || 0.7) * 1.1, { thin: s < 2 });
  }
  scatter(n, fn, o = {}) {
    const R = this.rand; let k = 0;
    for (let i = 0; i < n * 6 && k < n; i++) {
      let x, z;
      if (o.box) { x = R.range(o.box[0], o.box[2]); z = R.range(o.box[1], o.box[3]); }
      else { const a = R() * 6.283, d = Math.sqrt(lerp(((o.r0 || 0) / (o.r1 || this.r)) ** 2, 1, R())) * (o.r1 || this.r); x = (o.x || 0) + Math.cos(a) * d; z = (o.z || 0) + Math.sin(a) * d; }
      if (!o.any && !this.free(x, z, o.pad ?? 2)) continue;
      if (o.if && !o.if(x, z)) continue;
      fn(x, z, R, k++);
    }
  }
  lamp(x, y, z, c = '#ff9a50', i = 20, r = 16, flicker = false) { this.lamps.push({ x, y, z, c, i, r, flicker }); }
  fire(x, y, z, s = 1, c) { this.fx.push({ k: 'fire', x, y, z, s }); this.lamp(x, y + 0.8 * s, z, c || '#ff8a40', 22 * s, 14 + 6 * s, true); }
  emit(k, x, y, z, o = {}) { this.fx.push({ k, x, y, z, ...o }); }
  sign(text, x, y, z, o = {}) { this.signs.push({ text, x, y, z, a: o.a || 0, w: o.w || 4, h: o.h || 1, c: o.c || '#ffcc66', bg: o.bg, glow: o.glow ?? 1, font: o.font, art: o.art, two: o.two }); }
  brazier(x, z, y) { y = this.y(x, z, y); this.prop('brazier', x, z, { y }); this.fire(x, y + 1.3, z); }
  sconce(x, y, z, a) { this.prop('sconce', x, z, { y, a, solid: false }); this.fire(x + Math.sin(a) * 0.37, y + 0.45, z + Math.cos(a) * 0.37, 0.45); }

  // ------------------------------------------------------------ gameplay anchors
  spot(id, x, z, a = 0, o = {}) { this.spots[id] = { id, x, z, a, y: o.y ?? this.ground(x, z, o.maxY ?? (this.indoor || this.void ? 50 : this.height(x, z) + 0.2)), ...o }; this.keep.push({ x, z, r: o.clear ?? 3 }); return this.spots[id]; }
  start(x, z, a = Math.PI, y) { this.spawn = this.spot('start', x, z, a, y === undefined ? {} : { y }); }
  exit(to, x, z, a = 0, o = {}) { const e = { to, x, z, a, y: this.y(x, z, o.y), label: o.label, at: o.at, need: o.need, until: o.until, kind: o.kind || 'door' }; this.exits.push(e); this.keep.push({ x, z, r: 4 }); return e; }
  mob(type, x, z, n = 3, r = 8, o = {}) { this.mobs.push({ type, x, z, n, r, ...o }); }
  npc(who, x, z, a = 0, o = {}) { this.npcs.push({ who, x, z, a, ...o }); }
  crowd(n, x, z, r, who = 'civ', o = {}) { for (let i = 0; i < n; i++) { const a = this.rand() * 6.283, d = Math.sqrt(this.rand()) * r; this.npcs.push({ who, x: x + Math.cos(a) * d, z: z + Math.sin(a) * d, a: this.rand() * 6.283, wander: o.wander ?? r * 0.6, crowd: i, ...o }); } }

  // ------------------------------------------------------------ architecture
  /** Gabled house facing +z (rotated by a). */
  house(x, z, w, d, h, o = {}) {
    const y = this.y(x, z, o.y), a = o.a || 0;
    this.add('house', { x, y, z, w, d, h, a, wall: o.wall || 'clapboard', roof: o.roof || 'roof', c: o.c, rc: o.rc, floors: o.floors || (h > 4.5 ? 2 : 1), style: o.style || 'home', lit: o.lit ?? 0.3, seed: this.rand.int(1e6), door: o.door });
    if (o.solid !== false) this.solid(x, z, w, d, y - 2, y + h + d * 0.3, a);
    this.keep.push({ x, z, w: Math.abs(Math.cos(a)) * w + Math.abs(Math.sin(a)) * d + 2, d: Math.abs(Math.sin(a)) * w + Math.abs(Math.cos(a)) * d + 2 });
    return { x: x + Math.sin(a) * (d / 2 + 2), z: z + Math.cos(a) * (d / 2 + 2) };
  }
  tower(x, z, w, d, h, o = {}) {
    const y = this.y(x, z, o.y);
    this.add('tower', { x, y, z, w, d, h, a: o.a || 0, style: o.style || 'glass', c: o.c, glow: o.glow, seed: this.rand.int(1e6), mat: o.mat });
    if (o.solid !== false) this.solid(x, z, w, d, y - 2, y + h, o.a || 0);
    this.keep.push({ x, z, w: w + 2, d: d + 2 });
  }
  keepT(x, z, r, h, o = {}) { // round castle tower
    const y = this.y(x, z, o.y);
    this.add('turret', { x, y, z, r, h, mat: o.mat || 'castle', roof: o.roof, c: o.c, rc: o.rc, glow: o.glow });
    if (o.solid !== false) this.post(x, z, r, y - 2, y + h);
    this.keep.push({ x, z, r: r + 1 });
  }
  wall(x0, z0, x1, z1, h, o = {}) {
    const L = Math.hypot(x1 - x0, z1 - z0), a = Math.atan2(-(z1 - z0), x1 - x0), x = (x0 + x1) / 2, z = (z0 + z1) / 2, t = o.t || 1.5;
    const y = o.y ?? Math.min(this.y(x0, z0), this.y(x1, z1)) - (this.indoor ? 0 : 1);
    const H = h + (this.indoor || o.y !== undefined ? 0 : 1);
    this.box(o.mat || 'castle', x, z, L, H, t, { y, a, c: o.c, solid: o.solid, tag: o.tag });
    if (o.crenel) this.add('crenel', { x, y: y + H, z, w: L, d: t, a, mat: o.mat || 'castle', c: o.c });
  }
  /** Interior room centred at x,z. doors: {n:[off,w], s:, e:, w:} or arrays of them. n is -z. */
  room(x, z, w, d, h, o = {}) {
    const R = { x, z, w, d, h, y: o.y || 0, floor: o.floor || 'floor', wall: o.wall || 'plaster', ceil: o.ceil || 'plaster', c: o.c, fc: o.fc, cc: o.cc, doors: {}, open: o.open, name: o.name, trim: o.trim, style: o.style, bare: o.bare };
    for (const k of 'nsew') { const v = o[k]; R.doors[k] = !v ? [] : Array.isArray(v[0]) ? v : [v]; }
    this.rooms.push(R); this.add('room', R);
    const t = 0.4;
    for (const k of 'nsew') {
      if (o.open?.includes(k)) continue;
      const horiz = k === 'n' || k === 's', L = horiz ? w : d, fixed = horiz ? z + (k === 'n' ? -d / 2 : d / 2) : x + (k === 'w' ? -w / 2 : w / 2), mid = horiz ? x : z;
      for (const [a0, a1] of spans(L, R.doors[k])) {
        const c = mid + (a0 + a1) / 2, len = a1 - a0;
        if (horiz) this.solid(c, fixed, len, t, R.y, R.y + h); else this.solid(fixed, c, t, len, R.y, R.y + h);
      }
    }
    if (R.y > 0) this.solid(x, z, w, d, R.y - 0.5, R.y);
    return R;
  }
  /** Corridor between two axis-aligned points. */
  hall(x0, z0, x1, z1, w = 4, h = 4, o = {}) {
    const horiz = Math.abs(x1 - x0) > Math.abs(z1 - z0), L = horiz ? Math.abs(x1 - x0) : Math.abs(z1 - z0);
    return this.room((x0 + x1) / 2, (z0 + z1) / 2, horiz ? L : w, horiz ? w : L, h, { ...o, open: horiz ? 'ew' : 'ns', hall: 1 });
  }
  roomAt(x, z) { return this.rooms.find(r => Math.abs(x - r.x) <= r.w / 2 && Math.abs(z - r.z) <= r.d / 2); }

  // ------------------------------------------------------------ navigation grid
  nav() {
    if (this._nav) return this._nav;
    let x0, z0, x1, z1, cs;
    if (this.rooms.length && this.indoor) { x0 = Math.min(...this.rooms.map(r => r.x - r.w / 2)); x1 = Math.max(...this.rooms.map(r => r.x + r.w / 2)); z0 = Math.min(...this.rooms.map(r => r.z - r.d / 2)); z1 = Math.max(...this.rooms.map(r => r.z + r.d / 2)); cs = 0.5; }
    else { const R = this.navR || this.r; x0 = z0 = -R; x1 = z1 = R; cs = Math.max(1, (2 * R) / 220); }
    const W = Math.ceil((x1 - x0) / cs), H = Math.ceil((z1 - z0) / cs), g = new Uint8Array(W * H);
    for (let j = 0; j < H; j++) for (let i = 0; i < W; i++) {
      const x = x0 + (i + 0.5) * cs, z = z0 + (j + 0.5) * cs;
      let ok;
      if (this.indoor && this.rooms.length) { const r = this.roomAt(x, z); ok = !!r && !this.blocked(x, z, r.y, 0.3); }
      else if (this.void) { const y = this.ground(x, z); ok = y > -1e3; }
      else ok = Math.hypot(x, z) < this.r && !this.blocked(x, z, this.height(x, z), 0.4);
      g[j * W + i] = ok ? 1 : 0;
    }
    return this._nav = { x0, z0, cs, W, H, g };
  }
  findPath(ax, az, bx, bz) {
    const N = this.nav(), { W, H, g, cs } = N;
    const cell = (x, z) => {
      const i = clamp(Math.floor((x - N.x0) / cs), 0, W - 1), j = clamp(Math.floor((z - N.z0) / cs), 0, H - 1);
      if (g[j * W + i]) return j * W + i;
      for (let r = 1; r < 14; r++) { let best = -1, bd = 1e9; for (let dj = -r; dj <= r; dj++) for (let di = -r; di <= r; di++) { const a = i + di, b = j + dj; if (a >= 0 && b >= 0 && a < W && b < H && g[b * W + a] && di * di + dj * dj < bd) { bd = di * di + dj * dj; best = b * W + a; } } if (best >= 0) return best; }
      return -1;
    };
    const s = cell(ax, az), e = cell(bx, bz);
    if (s < 0 || e < 0) return null;
    const G = new Float32Array(W * H).fill(Infinity), from = new Int32Array(W * H).fill(-1), heap = [[0, s]]; G[s] = 0;
    const ei = e % W, ej = (e / W) | 0;
    const push = (f, n) => { heap.push([f, n]); let i = heap.length - 1; while (i > 0) { const p = (i - 1) >> 1; if (heap[p][0] <= f) break; [heap[p], heap[i]] = [heap[i], heap[p]]; i = p; } };
    const pop = () => { const top = heap[0], last = heap.pop(); if (heap.length) { heap[0] = last; let i = 0; for (;;) { const l = 2 * i + 1, r = l + 1; let m = i; if (l < heap.length && heap[l][0] < heap[m][0]) m = l; if (r < heap.length && heap[r][0] < heap[m][0]) m = r; if (m === i) break; [heap[m], heap[i]] = [heap[i], heap[m]]; i = m; } } return top; };
    let found = false;
    while (heap.length) {
      const [, n] = pop(); if (n === e) { found = true; break; }
      const i = n % W, j = (n / W) | 0;
      for (let dj = -1; dj <= 1; dj++) for (let di = -1; di <= 1; di++) {
        if (!di && !dj) continue; const a = i + di, b = j + dj; if (a < 0 || b < 0 || a >= W || b >= H) continue;
        const m = b * W + a; if (!g[m] || (di && dj && (!g[j * W + a] || !g[b * W + i]))) continue;
        const c = G[n] + (di && dj ? 1.414 : 1);
        if (c < G[m]) { G[m] = c; from[m] = n; const dx = Math.abs(a - ei), dz = Math.abs(b - ej); push(c + Math.max(dx, dz) + 0.414 * Math.min(dx, dz), m); }
      }
    }
    if (!found) return null;
    const pts = []; for (let n = e; n !== -1; n = from[n]) pts.push(n); pts.reverse();
    const P = n => ({ x: N.x0 + (n % W + 0.5) * cs, z: N.z0 + (((n / W) | 0) + 0.5) * cs });
    const los = (p, q) => { const L = Math.hypot(q.x - p.x, q.z - p.z), k = Math.ceil(L / (cs * 0.5)); for (let i = 1; i < k; i++) { const x = lerp(p.x, q.x, i / k), z = lerp(p.z, q.z, i / k); if (!g[Math.floor((z - N.z0) / cs) * W + Math.floor((x - N.x0) / cs)]) return false; } return true; };
    const out = []; let cur = 0;
    while (cur < pts.length - 1) { let nx = Math.min(pts.length - 1, cur + 60); while (nx > cur + 1 && !los(P(pts[cur]), P(pts[nx]))) nx--; out.push(P(pts[nx])); cur = nx; }
    out.push({ x: bx, z: bz });
    return out;
  }
}
const NONE = [];
export function spans(L, doors) {
  const out = []; let a = -L / 2;
  for (const [off, w] of [...doors].sort((p, q) => p[0] - q[0])) { if (off - w / 2 > a) out.push([a, off - w / 2]); a = off + w / 2; }
  if (a < L / 2) out.push([a, L / 2]);
  return out;
}
