// The shape of a place. Play happens on one upright plane: x runs across the screen, y is up,
// and z (depth, negative away from the camera) is only for scenery.
// One description feeds both the simulation and the renderer.
import { T } from './tuning.js';
import { rng, hashStr, clamp } from './util.js';

export const floorY = (f, x) => (f.y0 === f.y1 ? f.y0 : f.y0 + (f.y1 - f.y0) * clamp((x - f.x0) / (f.x1 - f.x0), 0, 1));

export class Level {
  constructor(id, o = {}) {
    this.id = id; this.name = o.name || id; this.seed = hashStr(id); this.r = rng(this.seed);
    this.floors = []; this.walls = []; this.marks = {}; this.geo = []; this.props = []; this.zones = []; this.lights = []; this.fx = [];
    this.crowd = []; this.movers = []; this.spots = []; this.perches = []; this.cover = [];
    this.x0 = o.x0 ?? -30; this.x1 = o.x1 ?? 30; this.home = 'start'; this.cam = o.cam || T.camDistM;
    this.indoor = !!o.indoor; this.ground = null; this.water = null; this.grass = null; this.kill = -30;
    this.view = o.view ?? 0; this.amb = o.amb || 'room'; this.surface = o.surface || 'hard'; this.watcher = o.watcher || 'man';
    this.grade = o.grade || {}; this.extras = {};
    Object.assign(this, o.x || {});
  }

  // ------------------------------------------------------------ collision
  floor(x0, x1, y, o = {}) {
    const f = { i: this.floors.length, x0, x1, y0: y, y1: o.y1 ?? y, solid: o.solid ?? true, thick: o.thick ?? 0.3, kind: o.kind || 'floor', ...o };
    f.y0 = y; f.y1 = o.y1 ?? y; this.floors.push(f); return f;
  }
  wall(x, y0, y1, o = {}) { const w = { x, y0, y1, glass: false, ...o }; this.walls.push(w); return w; }
  mark(n, x, y = 0, o = {}) { this.marks[n] = { x, y, ...o }; return this.marks[n]; }

  // ------------------------------------------------------------ scenery
  // Axis-aligned box from corner to corner.
  box(m, x0, y0, z0, x1, y1, z1, c, o) { const g = { t: 'box', m, a: [Math.min(x0, x1), Math.min(y0, y1), Math.min(z0, z1)], b: [Math.max(x0, x1), Math.max(y0, y1), Math.max(z0, z1)], c, ...o }; this.geo.push(g); return g; }
  // A box of size w,h,d standing on x,y,z.
  blk(m, x, y, z, w, h, d, c, o) { return this.box(m, x - w / 2, y, z - d / 2, x + w / 2, y + h, z + d / 2, c, o); }
  // An upright picture facing the camera.
  quad(m, x, y, z, w, h, c, o) { this.geo.push({ t: 'quad', m, x, y, z, w, h, c, ...o }); }
  // A flat sheet facing up.
  sheet(m, x0, z0, x1, z1, y, c, o) { this.geo.push({ t: 'sheet', m, x0, z0, x1, z1, y, c, ...o }); }
  cyl(m, x, y, z, r, h, c, o) { this.geo.push({ t: 'cyl', m, x, y, z, r, h, c, ...o }); }
  // An outline in xy extruded between z0 and z1.
  slab(m, pts, z0, z1, c, o) { this.geo.push({ t: 'slab', m, pts, z0, z1, c, ...o }); }
  // A displaced grid; f(x, y, u, v) gives [x, y, z, shade].
  rock(m, x0, x1, y0, y1, f, o = {}) { this.geo.push({ t: 'rock', m, x0, x1, y0, y1, f, ...o }); }
  put(m, x, y = 0, z = -1.5, o = {}) { const p = { m, x, y, z, ry: 0, s: 1, ...o }; this.props.push(p); return p; }
  row(m, x0, x1, step, y, z, o = {}) { for (let x = x0; x <= x1 + 1e-6; x += step) this.put(m, x, y, z, typeof o === 'function' ? o(x) : o); }
  scatter(list, n, x0, x1, z0, z1, o = {}) {
    for (let i = 0; i < n; i++) {
      const x = this.r.range(x0, x1), z = this.r.range(z0, z1), m = Array.isArray(list) ? this.r.pick(list) : list;
      if (o.skip?.(x, z)) continue;
      this.put(m, x, (this.height ? this.height(x, z) : o.y || 0) - (o.sink || 0), z, { ry: this.r() * 6.28, s: this.r.range(o.s0 || 0.8, o.s1 || 1.2), many: true, ...(o.tint && { c: o.tint }) });
    }
  }
  light(x, y, z, c = 0xffc890, i = 8, range = 12, flicker = false) { this.lights.push({ x, y, z, c, i, range, flicker }); }
  emit(kind, x, y, z, s = 1, c) { this.fx.push({ kind, x, y, z, s, c }); }
  folk(x, y, z, o = {}) { this.crowd.push({ x, y, z, yaw: this.r.range(-1.2, 1.2), ...o }); }
  mover(m, o) { this.movers.push({ m, ...o }); }

  // Take the ground out from under a building.
  cut(x0, x1) {
    const out = [];
    for (const f of this.floors) {
      if (f.kind !== 'ground' || f.x1 <= x0 || f.x0 >= x1) { out.push(f); continue; }
      if (f.x0 < x0) out.push({ ...f, x1: x0, y1: floorY(f, x0) });
      if (f.x1 > x1) out.push({ ...f, x0: x1, y0: floorY(f, x1) });
    }
    this.floors = out;
  }
  // A walkable slab with its visible floor.
  deck(x0, x1, y, m = 'concrete', o = {}) {
    const th = o.thick ?? 0.3, z0 = o.z0 ?? -3, z1 = o.z1 ?? 1.4;
    this.box(m, x0, y - th, z0, x1, y, z1, o.c);
    return this.floor(x0, x1, y, { thick: th, ...o.f });
  }
  // Open ground along the lane.
  land(x0, x1, m, o = {}) {
    this.box(m, x0 - (o.ext ?? 200), (o.y || 0) - 3, o.z0 ?? -120, x1 + (o.ext ?? 200), o.y || 0, o.z1 ?? 30, o.c);
    return this.floor(x0, x1, o.y || 0, { kind: 'ground', thick: 3, ...o.f });
  }
  // Terrain that is level along the lane and rises or falls behind it.
  terrain(x0, x1, o) {
    const back = o.back || (() => 0), flat = o.flat ?? 6, blend = o.blend ?? 30, lane = o.lane || (() => 0);
    this.height = (x, z) => {
      const d = Math.max(0, Math.abs(z) - flat), k = Math.min(1, d / blend), s = k * k * (3 - 2 * k);
      const base = lane(x);
      return base + (z < 0 ? back(x, -z, base) - base : (o.front ? o.front(x, z, base) - base : 0)) * s;
    };
    this.ground = { a: 'grass', b: 'dirt', inner: 70, cx: (x0 + x1) / 2, cz: 0, n: 150, ...o.g };
    const step = o.step || 2;
    for (let x = x0; x < x1 - 1e-6; x += step) {
      const xb = Math.min(x1, x + step); this.floor(x, xb, lane(x), { y1: lane(xb), kind: 'ground', thick: 4, surf: o.surf || 'dirt' });
    }
  }
  stairs(x0, y0, x1, y1, m = 'wood', o = {}) {
    const n = Math.max(2, Math.round(Math.abs(y1 - y0) / 0.2)), z0 = o.z0 ?? -1.6, z1 = o.z1 ?? -0.5;
    for (let i = 0; i < n; i++) {
      const a = x0 + (x1 - x0) * i / n, b = x0 + (x1 - x0) * (i + 1) / n, y = y0 + (y1 - y0) * (i + 0.5) / n;
      this.box(m, a, o.fill ? Math.min(y0, y1) : y - 0.25, z0, b, y, z1, o.c);
    }
    if (!o.fill) this.slab(o.rail || 'steel', [[x0, y0 - 0.3], [x1, y1 - 0.3], [x1, y1 - 0.05], [x0, y0 - 0.05]], z0 - 0.05, z0, 0x333333);
    const [a, b, ya, yb] = x0 < x1 ? [x0, x1, y0, y1] : [x1, x0, y1, y0];
    return this.floor(a, b, ya, { y1: yb, solid: !!o.fill, kind: 'stairs', thick: 0.25 });
  }

  // A room with its front cut away. left/right: 'wall' | 'door' | 'glass' | 'open' | 'bars'.
  room(x0, x1, y, o = {}) {
    const h = o.h ?? 3.2, d = o.d ?? 3.2, zf = o.zf ?? 1.3, wall = o.wall || 'plaster', wc = o.wc ?? 0xd8d0c0, th = 0.3;
    if (y < 1 && y > -1) this.cut(x0, x1);
    (this.rooms ||= []).push({ x0, x1, y, h, d });
    const fx1 = o.floorTo ?? x1;
    const f = this.floor(x0, fx1, y, { thick: th, surf: o.surf || 'wood', room: this.zones.length });
    this.box(o.floor || 'floor', x0, y - 0.08, -d, fx1, y, zf, o.fc);
    this.box('plain', x0 - 0.1, y - th, -d - 0.2, fx1 + (o.floorTo ? 0 : 0.1), y - 0.08, zf, o.cut ?? 0x1c1a18);
    if (o.back !== false) this.box(wall, x0, y, -d - 0.2, x1, y + h, -d, wc);
    if (o.wains) { this.box(o.wains, x0, y, -d, x1, y + (o.wainsH || 1), -d + 0.04, o.wainsc); this.box('wood', x0, y + (o.wainsH || 1), -d, x1, y + (o.wainsH || 1) + 0.05, -d + 0.07, 0x806050); }
    if (o.back !== false && o.trim !== false) this.box('plain', x0, y, -d, x1, y + 0.12, -d + 0.03, o.trimc ?? 0x4a3c30);
    if (o.ceil !== false) {
      this.box(o.ceil || 'plaster', x0, y + h, -d, x1, y + h + 0.06, zf, o.cc ?? 0xe8e4dc);
      if (o.roof !== false) this.box('plain', x0 - 0.1, y + h + 0.06, -d - 0.2, x1 + 0.1, y + h + th, zf, o.cut ?? 0x1c1a18);
    }
    for (const [side, x, s] of [['left', x0, -1], ['right', x1, 1]]) {
      const k = o[side] ?? 'wall'; if (k === 'open' || k === 'none') continue;
      const xa = x - 0.1, xb = x + 0.1, ext = o.ext || wall, ec = o.ec ?? wc;
      if (k === 'wall') { this.box(ext, xa, y, -d, xb, y + h, zf, ec); this.box('plain', xa, y, zf, xb, y + h, zf + 0.01, o.cut ?? 0x1c1a18); this.wall(x, y, y + h); }
      else if (k === 'door' || k === 'locked') {
        // a doorway in the lane, with wall behind and above it
        this.box(ext, xa, y, -d, xb, y + h, -0.9, ec); this.box(ext, xa, y + 2.2, -0.9, xb, y + h, zf, ec);
        this.box('plain', xa, y + 2.2, zf, xb, y + h, zf + 0.01, o.cut ?? 0x1c1a18);
        if (k === 'locked') { this.box('wood', x - 0.04, y, -0.9, x + 0.04, y + 2.2, 0.9, 0x8a6a50); this.wall(x, y, y + h, { door: true }); }
        else this.wall(x, y + 2.2, y + h);
      } else if (k === 'glass' || k === 'bars') {
        this.box(ext, xa, y, -d, xb, y + h, -1.2, ec); this.box(ext, xa, y + 2.5, -1.2, xb, y + h, zf, ec);
        if (k === 'glass') { this.box('clear', x - 0.02, y, -1.2, x + 0.02, y + 2.5, zf, 0x9ac0d0); this.box('steel', x - 0.04, y, zf - 0.06, x + 0.04, y + 2.5, zf, 0x555a60); }
        else for (let z = -1.1; z < zf; z += 0.25) this.box('steel', x - 0.02, y, z, x + 0.02, y + 2.5, z + 0.04, 0x404448);
        this.wall(x, y, y + h, { glass: true });
      }
    }
    for (const w of o.win || []) {
      const [wx, ww = 1.4, wh = 1.5, wy = 0.9] = Array.isArray(w) ? w : [w];
      this.window(wx, y + wy, -d, ww, wh, o.frame);
    }
    if (o.ceil !== false && !o.nofloorAbove) this.floor(x0, x1, y + h + th, { thick: th, kind: 'roof', walk: o.roofWalk ?? false });
    const n = Math.max(1, Math.round((x1 - x0) / 7));
    this.zones.push({ x0, x1, y0: y - 0.05, y1: y + h + 0.03, c: o.lamp ?? 0xffd2a0, i: o.li ?? 1, fill: o.fill, day: o.day, span: n > 1 ? (x1 - x0) / n : 0, lx: x0 + (x1 - x0) / n / 2, ly: y + h - 0.4 });
    if (o.fixture !== false && o.ceil !== false) for (let i = 0; i < n; i++) {
      const lx = x0 + (x1 - x0) / n * (i + 0.5);
      if (o.fixture === 'tube') this.blk('lamp', lx, y + h - 0.06, -1.2, 1.3, 0.06, 0.3, 0xe8f0ff);
      else if (o.fixture) this.put(o.fixture, lx, y + h - (o.fixture === 'chandelier' ? 0.8 : 0.95), -1.2);
      else this.cyl('lamp', lx, y + h - 0.1, -1.2, 0.22, 0.1, 0xffd8a8);
    }
    return f;
  }
  window(x, y, z, w, h, frame = 0xe8e4dc) {
    this.quad('pane', x, y, z + 0.02, w, h);
    const t = 0.07;
    this.box('plain', x - w / 2 - t, y - t, z, x + w / 2 + t, y, z + 0.12, frame); this.box('plain', x - w / 2 - t, y + h, z, x + w / 2 + t, y + h + t, z + 0.06, frame);
    this.box('plain', x - w / 2 - t, y, z, x - w / 2, y + h, z + 0.06, frame); this.box('plain', x + w / 2, y, z, x + w / 2 + t, y + h, z + 0.06, frame);
    const n = Math.max(1, Math.round(w / 1.3));
    for (let i = 1; i < n; i++) this.box('plain', x - w / 2 + w * i / n - 0.025, y, z, x - w / 2 + w * i / n + 0.025, y + h, z + 0.05, frame);
    if (h > 1.2 && h < 2.4) this.box('plain', x - w / 2, y + h / 2 - 0.025, z, x + w / 2, y + h / 2 + 0.025, z + 0.05, frame);
  }
  // A pitched roof over a cutaway house.
  gable(x0, x1, y, h, m = 'roof', c, d = 3.4) {
    const mid = (x0 + x1) / 2;
    this.slab(m, [[x0 - 0.5, y - 0.1], [mid, y + h], [x1 + 0.5, y - 0.1], [x1 + 0.5, y + 0.15], [mid, y + h + 0.3], [x0 - 0.5, y + 0.15]], -d - 0.4, 1.6, c);
    this.slab('plain', [[x0, y], [x1, y], [mid, y + h]], -d, -d + 0.1, 0x2a2420);
  }
  // A building front standing behind the lane.
  front(x0, x1, h, m = 'brick', o = {}) {
    const z = o.z ?? -5, y = o.y || 0, d = o.d ?? 10;
    this.box(m, x0, y - 0.5, z - d, x1, y + h, z, o.c);
    this.box('stone', x0 - 0.1, y + h - 0.4, z - 0.2, x1 + 0.1, y + h, z + 0.3, 0xa09888);
    const cols = Math.max(1, Math.floor((x1 - x0) / 2.8)), rows = Math.floor((h - (o.base ?? 1)) / 3.2);
    for (let j = 0; j < rows; j++) for (let i = 0; i < cols; i++) {
      const x = x0 + (i + 0.5) * (x1 - x0) / cols, wy = y + (o.base ?? 1) + j * 3.2;
      const lit = this.r() < (o.lit ?? 0.3);
      this.quad('win', x, wy, z + 0.04, 1.2, 1.8, lit ? this.r.pick([0xc89050, 0xb08048, 0x7080a0]) : 0x101418); this.box('plain', x - 0.6, wy + 0.88, z, x + 0.6, wy + 0.93, z + 0.07, 0x222222);
      this.box('stone', x - 0.75, wy - 0.12, z, x + 0.75, wy, z + 0.15, 0xb0a898);
    }
  }
  // Pavement along the lane and a road in front of it.
  street(x0, x1, o = {}) {
    const k = o.kerb ?? 2.2;
    this.box('asphalt', x0 - 300, -3, -60, x1 + 300, -0.15, 60);
    this.box(o.m || 'paving', x0 - 300, -0.5, o.back ?? -8, x1 + 300, 0, k, o.c);
    this.box('concrete', x0 - 300, -0.5, k, x1 + 300, 0.005, k + 0.25, 0xb0aca4);
    for (let x = x0 - 60; x < x1 + 60; x += 6) this.box('plain', x, -0.15, k + 5, x + 3, -0.14, k + 5.12, 0xc8b060);
    return this.floor(x0, x1, 0, { kind: 'ground', thick: 3 });
  }

  // ------------------------------------------------------------ queries
  // Slice the ground away in front of cut-open buildings, as in an architect's section.
  section() {
    const low = (this.rooms || []).filter(r => r.y < 1);
    if (!low.length || this.sectioned === false) return;
    const zc = 1.3, bottom = Math.min(...low.map(r => r.y)) - 0.3;
    if (this.height) {
      this.clip = [Math.min(...low.map(r => r.x0)), Math.max(...low.map(r => r.x1)), -Math.max(...low.map(r => r.d)), zc];
      if (this.grass) { const m = this.grass.mask; this.grass.mask = (x, z) => (z > zc - 0.5 || this.rooms.some(r => r.y < 1 && x > r.x0 - 1 && x < r.x1 + 1 && z > -r.d - 1) ? 0 : m ? m(x, z) : 1); }
      this.props = this.props.filter(p => p.z < zc || !p.many);
    }
    for (const g of this.geo) {
      if (g.t === 'box' && g.a[1] < 0.1 && g.b[1] < 0.5 && g.b[2] > zc && g.a[2] < zc) g.b[2] = zc;
      if (g.t === 'sheet' && g.z1 > zc && g.z0 < zc) g.z1 = zc;
    }
    this.props = this.props.filter(p => p.z < zc + 0.5);
    this.movers = this.movers.filter(m => (m.z || 0) < zc);
    const a = this.x0 - 400, b = this.x1 + 400;
    const spans = []; let x = a;
    for (const r of low.slice().sort((p, q) => p.x0 - q.x0)) { if (r.x0 > x) spans.push([x, r.x0]); x = Math.max(x, r.x1); }
    spans.push([x, b]);
    for (const [s0, s1] of spans) this.box('section', s0, bottom - 60, zc - 0.3, s1, 0, zc, 0x6a5a4c);
    this.box('section', a, bottom - 60, zc - 0.3, b, bottom, zc - 0.01, 0x6a5a4c);
    this.sectioned = true;
  }
  finish() {
    this.section();
    if (this.grass) {
      const m = this.grass.mask, paved = this.geo.filter(g => g.t === 'box' && g.b[1] > -0.1 && g.b[1] < 0.6 && g.a[1] < 0.3);
      this.grass.mask = (x, z) => (paved.some(g => x > g.a[0] - 0.8 && x < g.b[0] + 0.8 && z > g.a[2] - 0.8 && z < g.b[2] + 0.8) ? 0 : m ? m(x, z) : 1);
    }
    this.floors.forEach((f, i) => { f.i = i; });
    this.walkable = this.floors.filter(f => f.walk !== false);
    if (!this.marks.start) { const f = this.walkable[0]; this.mark('start', f.x0 + Math.min(2, (f.x1 - f.x0) / 2), floorY(f, f.x0 + 2)); }
    for (const m of Object.values(this.marks)) {
      if (m.air) continue;
      const f = this.floorAt(m.x, m.y, 1.5); if (f) { m.y = floorY(f, m.x); m.f = f.i; }
    }
    if (!this.spots.length) this.autoSpots();
    return this;
  }
  autoSpots() {
    for (const f of this.walkable) {
      if (f.kind === 'stairs' || f.nospot) continue;
      const w = f.x1 - f.x0; if (w < 1.2) continue;
      const n = Math.max(1, Math.floor(w / 4));
      for (let i = 0; i < n; i++) { const x = f.x0 + w * (i + 0.5) / n; this.spots.push({ x, y: floorY(f, x), f: f.i }); }
    }
  }
  // The walkable floor nearest below or just above a point.
  floorAt(x, y, up = T.stepUpM, down = Infinity) {
    let best = null, by = -Infinity;
    for (const f of this.walkable || this.floors) {
      if (f.walk === false || x < f.x0 - 1e-6 || x > f.x1 + 1e-6) continue;
      const fy = floorY(f, x);
      if (fy <= y + up && fy >= y - down && fy > by) { by = fy; best = f; }
    }
    return best;
  }
  // Where someone aiming at (x, y) would land.
  landing(x, y, snap = T.snapM) {
    let best = null, score = Infinity;
    for (const f of this.walkable) {
      const m = Math.min(T.radiusM, (f.x1 - f.x0) / 2), cx = clamp(x, f.x0 + m, f.x1 - m), fy = floorY(f, cx);
      const dy = y - fy, dx = Math.abs(x - cx);
      if (dy < -snap * 0.6 || dy > snap * 1.6 || dx > snap) continue;
      const s = dx * 1.5 + (dy < 0 ? -dy * 1.6 : dy * 0.7);
      if (s < score && this.clear(cx, fy)) { score = s; best = { x: cx, y: fy, f }; }
    }
    return best;
  }
  // Room to stand.
  clear(x, y) {
    for (const w of this.walls) if (!w.off && Math.abs(w.x - x) < T.radiusM * 0.8 && w.y0 < y + 1.5 && w.y1 > y + 0.3) return false;
    for (const f of this.floors) if (f.solid && x > f.x0 && x < f.x1) { const fy = floorY(f, x); if (fy - f.thick < y + 1.6 && fy > y + 0.5 && f.kind !== 'ground') return false; }
    return true;
  }
  // Is the straight line between two points free? Glass and bars let sight through.
  sees(ax, ay, bx, by, solidOnly = false) {
    for (const w of this.walls) {
      if (w.off || (w.glass && !solidOnly)) continue;
      if ((ax - w.x) * (bx - w.x) < 0) { const y = ay + (by - ay) * (w.x - ax) / (bx - ax); if (y > w.y0 && y < w.y1) return false; }
    }
    for (const f of this.floors) {
      if (!f.solid) continue;
      // crossing the slab anywhere along the shared span
      const lo = Math.max(f.x0, Math.min(ax, bx)), hi = Math.min(f.x1, Math.max(ax, bx));
      if (lo > hi) continue;
      const at = x => (Math.abs(bx - ax) < 1e-6 ? null : ay + (by - ay) * (x - ax) / (bx - ax));
      let ya = at(lo), yb = at(hi); if (ya === null) { ya = ay; yb = by; }
      const fa = floorY(f, lo), fb = floorY(f, hi);
      const da = ya - fa, db = yb - fb;
      if ((da > 0.01 && db < -0.01) || (da < -0.01 && db > 0.01)) return false;
      if (f.kind !== 'ground' && ((da <= 0 && da > -f.thick && db <= 0.01 && Math.max(da, db) > -f.thick))) return false;
    }
    return true;
  }
  // Can someone standing at a see a place to land at b? The lip of a ledge is enough.
  sight(ax, ay, bx, by, pad = 0) {
    // aboard a ship whose plans Davy knows, the next deck up or down is within reach
    if (this.through && Math.abs(by - ay) > 2 && Math.abs(by - ay) < this.through && Math.abs(bx - ax) < 8 - pad) return true;
    const e = ay + T.eyeM;
    if (this.sees(ax, e, bx, by + 1.2) || this.sees(ax, e, bx, by + 1.9)) return true;
    const d = Math.sign(ax - bx) * 0.6;
    return by > ay + 1 && this.sees(ax, e, bx + d, by + 2.2);
  }
  // The next place to stand when walking from (x, y) to nx. `prefer` picks the way at a fork: 1 up, -1 down, 0 keep going.
  stepTo(x, y, nx, cur, prefer = 0) {
    let best = null, bs = Infinity;
    for (const f of this.walkable) {
      if (nx < f.x0 - 1e-6 || nx > f.x1 + 1e-6) continue;
      const fy = floorY(f, nx), dy = fy - y; if (Math.abs(dy) > T.stepUpM) continue;
      let s = Math.abs(dy) * 0.5;
      if (f === cur) s -= 0.3;
      if (prefer > 0) s -= (f.kind === 'stairs' && this.rises(f, nx - x) ? 1 : 0) + dy;
      else if (prefer < 0) s -= (f.kind === 'stairs' && !this.rises(f, nx - x) ? 1 : 0) - dy;
      else if (f.kind === 'stairs' && cur && cur.kind !== 'stairs' && cur.x0 < nx - 0.01 && cur.x1 > nx + 0.01) s += 1; // walk past the foot of a stair
      if (s < bs) { bs = s; best = f; }
    }
    return best;
  }
  rises(f, dir) { return (f.y1 - f.y0) * dir > 0; }
  // Places a route can pass through.
  get nodes() {
    if (this._nodes) return this._nodes;
    const N = this._nodes = [];
    for (const f of this.walkable) {
      const w = f.x1 - f.x0, m = Math.min(0.4, w / 2), n = Math.max(1, Math.ceil((w - 2 * m) / 3));
      const xs = w < 1 ? [(f.x0 + f.x1) / 2] : Array.from({ length: n + 1 }, (_, i) => f.x0 + m + (w - 2 * m) * i / n);
      for (const o of this.walkable) if (o !== f && o.kind === 'stairs') for (const ex of [o.x0, o.x1]) if (ex > f.x0 && ex < f.x1) xs.push(ex);
      for (const x of xs) { const y = floorY(f, x); if (x >= this.x0 - 0.01 && x <= this.x1 + 0.01 && this.clear(x, y)) N.push({ x, y, f, i: N.length }); }
    }
    for (const a of N) {
      a.walk = [];
      for (const b of N) if (a !== b && Math.abs(a.x - b.x) < 4.5 && Math.abs(a.y - b.y) < 3.5 && this.walks(a, b)) a.walk.push(b);
    }
    return N;
  }
  walks(a, b) {
    if (a.f === b.f) return !this.blocked(a.x, b.x, a.y) && !this.blocked(a.x, b.x, b.y);
    const d = b.x - a.x, n = Math.max(1, Math.ceil(Math.abs(d) / 0.2)), pref = b.y > a.y + 0.1 ? 1 : b.y < a.y - 0.1 ? -1 : 0;
    let x = a.x, y = a.y, f = a.f;
    for (let i = 1; i <= n; i++) {
      const nx = a.x + d * i / n; if (this.blocked(x, nx, y)) return false;
      f = this.stepTo(x, y, nx, f, pref); if (!f) return false; x = nx; y = floorY(f, x);
    }
    return Math.abs(y - b.y) < 0.3;
  }
  nearest(x, y) {
    let best = null, bs = Infinity;
    for (const n of this.nodes) { const s = Math.abs(n.x - x) + Math.abs(n.y - y) * 4; if (s < bs) { bs = s; best = n; } }
    return best;
  }
  // A way from a to b: [{x, y, jump}]. Jumps cost more than walking unless `hasty`.
  route(a, b, o = {}) {
    const N = this.nodes, s = this.nearest(a.x, a.y), g = this.nearest(b.x, b.y); if (!s || !g) return [];
    const range = o.range ?? T.jumpRangeM, key = `${range}|${o.blind ? 1 : 0}|${o.rise || 0}`;
    const cost = new Map([[s, 0]]), prev = new Map(), open = [s], done = new Set();
    const hops = n => {
      n.hops ||= {};
      return n.hops[key] ||= o.noJump ? [] : N.filter(m => m !== n && (m.i % 2 === 0 || m.f.x1 - m.f.x0 < 8 || m.f !== n.f) && Math.hypot(m.x - n.x, m.y - n.y) <= range && Math.hypot(m.x - n.x, m.y - n.y) > 2.5 && (!o.rise || m.y - n.y <= o.rise) && (o.blind || this.sight(n.x, n.y, m.x, m.y, 1.6)));
    };
    while (open.length) {
      let bi = 0; for (let i = 1; i < open.length; i++) if (cost.get(open[i]) < cost.get(open[bi])) bi = i;
      const n = open.splice(bi, 1)[0]; if (done.has(n)) continue; done.add(n);
      if (n === g) break;
      const go = (m, c, jump) => { const t = cost.get(n) + c; if (t < (cost.get(m) ?? Infinity)) { cost.set(m, t); prev.set(m, { n, jump }); open.push(m); } };
      for (const m of n.walk) go(m, Math.abs(m.x - n.x) + 0.01, false);
      if (!o.noJump) for (const m of hops(n)) go(m, (o.hasty ? 1 : 14) + Math.hypot(m.x - n.x, m.y - n.y) * 0.1, true);
    }
    if (!done.has(g)) return null;
    const out = []; for (let n = g; n !== s; n = prev.get(n).n) out.unshift({ x: n.x, y: n.y, jump: prev.get(n).jump });
    if (out.length && out[0].jump) out.unshift({ x: s.x, y: s.y, jump: false });
    out.push({ x: b.x, y: b.y, jump: false });
    return out;
  }
  // Can a walker pass from x to nx at height y?
  blocked(x, nx, y) {
    for (const w of this.walls) {
      if (w.off || w.y0 > y + 1.4 || w.y1 < y + 0.4) continue;
      const r = T.radiusM;
      if ((x <= w.x && nx > w.x - r && nx > x) || (x >= w.x && nx < w.x + r && nx < x)) return w;
    }
    return null;
  }
  // The stretch a walker can cover from here without leaving the ground.
  span(x, y) {
    const walk = dir => {
      let cx = x, cy = y;
      for (let i = 0; i < 400; i++) {
        const nx = cx + dir * 0.25; if (nx < this.x0 || nx > this.x1 || this.blocked(cx, nx, cy)) break;
        const f = this.floorAt(nx, cy, T.stepUpM, T.stepUpM); if (!f) break;
        cx = nx; cy = floorY(f, nx);
      }
      return cx;
    };
    return [walk(-1), walk(1)];
  }
  zoneAt(x, y) { return this.zones.find(z => x >= z.x0 && x <= z.x1 && y >= z.y0 - 0.1 && y <= z.y1) || null; }
  place(n, near) {
    if (this.marks[n]) return { ...this.marks[n] };
    const base = near || this.marks[this.home] || this.marks.start;
    const m = /^(near|rim|island|lounge|table|patio|bar|door|side|back|bed|gate|bench|corner|alley|down|post|beach|dock|spot)(\d*)$/.exec(n);
    if (n.startsWith('near') || (m && m[2] && this.marks[m[1]])) {
      const b = n.startsWith('near') ? base : this.marks[m[1]], k = +(n.replace(/\D/g, '') || 1);
      const [a, c] = this.span(b.x, b.y); let dir = c - b.x > b.x - a ? 1 : -1;
      let off = (n.startsWith('near') ? 1.6 : 0.2) + (k - 1) * 1.3;
      if (k % 2 === 0 && (dir > 0 ? b.x - a : c - b.x) > off) dir = -dir;
      const x = clamp(b.x + dir * off, a, c), f = this.floorAt(x, b.y, 3, 3);
      return { x, y: f ? floorY(f, x) : b.y, f: f?.i };
    }
    const s = this.spots[hashStr(n) % this.spots.length];
    return { ...s, auto: true };
  }
}
