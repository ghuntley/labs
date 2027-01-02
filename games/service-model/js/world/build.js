// The district builder. One description yields both the collision world used
// by the simulation and the scenery drawn by the renderer.
import { Ground } from '../collide.js';
import { Mesh, MAT, mixc, scalec, rgb, put, card, bounds, CARDS, NEUTRAL, xf } from '../gfx/kit.js';
import * as Nat from '../gfx/nature.js';
import { STYLES } from '../gfx/signs.js';
import { dress } from './dress.js';
import { patina } from './patina.js';
import { crown, rooftop, roofTrim } from './crown.js';
import { Recorder, survey, packTable, albedoField, chamfer } from '../gfx/relief.js';
import { rng, fbm, noise, sstep, clamp, lerp } from '../util.js';

export const N = Math.PI, S = 0, E = Math.PI / 2, Wd = -Math.PI / 2; // facings: N looks toward -z
export const lin = (c, k = 1) => rgb(c).map(v => (v / 255) ** 2 * k);

// Swallows every call when only collision is wanted.
const NULL = new Proxy(function () {}, { get: (t, k) => (k === 'n' || k === 'then' ? (k === 'n' ? 0 : undefined) : k === Symbol.toPrimitive ? () => 0 : k === 'idx' ? [] : NULL), apply: () => NULL, set: () => true });

const matOf = m => (typeof m === 'string' ? (MAT[m] ?? (() => { throw new Error('no material ' + m); })()) : m);
// surface spec: 'mat' or ['mat', '#col', em]
const surf = (s, def) => { s = s ?? def; return Array.isArray(s) ? [matOf(s[0]), s[1] ?? '#808080', s[2] || 0, s[3] || 0] : [matOf(s), '#808080', 0, 0]; };

const NOCOL = new Set(['chandelier', 'sconce', 'strip', 'indlamp', 'vent', 'bunting', 'papers', 'hlamp', 'wlamp', 'pallet', 'bedroll', 'toys', 'lamp', 'panel', 'feast', 'ladder']);

export class Builder {
  constructor(id, { geo = true, det = 2, seed = 1 } = {}) {
    this.id = id; this.geo = geo; this.det = geo ? det : 0; this.r = rng(seed); this.L = rng(seed * 7 + 3); // L drives layout, r only decoration
    this.G = new Ground();
    this.chunks = new Map(); this.groups = {}; this.signs = [];
    this.spots = {}; this.zones = []; this.rooms = []; this.portals = []; this.paths = {};
    this.lights = []; this.lamps = []; this.glows = []; this.emitters = []; this.blobs = []; this.shafts = []; this.beams = []; this.paved = []; this.roads = []; this.wet = []; this.rugs = [];
    this.hung = []; this.stood = []; // what occupies walls and floors, for dressing
    this.extras = []; this.jobs = []; this.movers = []; this.gates = {};
    this.rec = geo && det ? new Recorder() : null;
    this.look = 'day'; this.music = 'manor'; this.amb = 'wind'; this.cur = null; this.room0 = null;
  }
  // ------------------------------------------------------------ plumbing
  m(x = 0, z = 0, layer = 0) {
    if (!this.geo) return NULL;
    if (this.cur) return this.cur;
    const k = `${Math.floor(x / 48)},${Math.floor(z / 48)},${layer}`;
    let m = this.chunks.get(k); if (!m) { m = new Mesh(2048); m.layer = layer; if (layer < 2) m.rec = this.rec; this.chunks.set(k, m); }
    return m;
  }
  far() { return this.m(0, 0, 9); }
  set(m, s, def = 'plain') { const [a, c, e, x] = surf(s, def); m.set(c, a, e, x); return m; }
  // Geometry and collision that a mission can switch on and off.
  group(name, fn, on = false) {
    const g = this.groups[name] ||= { mesh: this.geo ? new Mesh(512) : NULL, on };
    if (this.rec) g.mesh.rec ||= new Recorder();
    const prev = this.cur, pt = this.tag; this.cur = g.mesh; this.tag = name; fn(); this.cur = prev; this.tag = pt;
    this.G.toggle(name, g.on);
  }
  // ------------------------------------------------------------ markers
  spot(name, x, z, yaw = 0, y) { this.spots[name] = { x, z, yaw, y: y ?? this.G.height(x, z) }; return this.spots[name]; }
  // a spot standing in front of a thing at x,z that faces yaw
  front(name, x, z, yaw, d = 1.2) { return this.spot(name, x + Math.sin(yaw) * d, z + Math.cos(yaw) * d, yaw + Math.PI); }
  path(name, pts) { this.paths[name] = pts.map(p => (typeof p === 'string' ? [this.spots[p].x, this.spots[p].z] : p)); }
  area(x0, z0, x1, z1) { this.G.areas.push([x0, z0, x1, z1]); }
  zone(x0, z0, x1, z1, o) { this.zones.push({ x0, z0, x1, z1, ...o }); }
  // walking through `a` arrives at `b` (and back unless one-way)
  portal(a, b, label, back, o = {}) { this.portals.push({ a, b, label, ...o }); if (back) this.portals.push({ a: b, b: a, label: back, ...o }); }
  // background life: an actor that idles or wanders
  extra(kind, x, z, o = {}) { this.extras.push({ kind, x, z, yaw: 0, ...o }); }
  job(x, z, label, o = {}) { this.jobs.push({ x, z, label, ...o }); }

  // ------------------------------------------------------------ collision
  solid(x0, z0, x1, z1, top = 1e9) { return this.G.rect(x0, z0, x1, z1, top, this.tag); }
  post(x, z, r, top = 1e9) { return this.G.circle(x, z, r, top, this.tag); }
  obox(x, z, w, d, ry, top = 1e9) { return this.G.box(x, z, w / 2, d / 2, ry, top, this.tag); }
  y(x, z) { return this.G.height(x, z); }

  // ------------------------------------------------------------ primitives
  box(x0, y0, z0, x1, y1, z1, s, o = {}) {
    if (x0 > x1) [x0, x1] = [x1, x0]; if (z0 > z1) [z0, z1] = [z1, z0];
    if (this.geo) {
      const m = this.set(o.m || this.m((x0 + x1) / 2, (z0 + z1) / 2), s);
      if (o.bevel) m.bevel(x0, y0, z0, x1, y1, z1, o.bevel, o.skip || '');
      else if (o.sub || (this.room0 && !o.skip)) this.subBox(m, x0, y0, z0, x1, y1, z1, o.sub || 1.5);
      else m.box(x0, y0, z0, x1, y1, z1, o.skip || '', o.lo ?? 1);
    }
    if (o.solid) this.solid(x0, z0, x1, z1, y1);
    return this;
  }
  subBox(m, x0, y0, z0, x1, y1, z1, st) {
    const w = x1 - x0, h = y1 - y0, d = z1 - z0, rec = m.rec ? m.rec.solid(m, x0, y0, z0, x1, y1, z1) : null;
    m.patch([x0, y0, z1], [w, 0, 0], [0, h, 0], st); m.patch([x1, y0, z0], [-w, 0, 0], [0, h, 0], st);
    m.patch([x1, y0, z1], [0, 0, -d], [0, h, 0], st); m.patch([x0, y0, z0], [0, 0, d], [0, h, 0], st);
    m.patch([x0, y1, z1], [w, 0, 0], [0, 0, -d], st); m.patch([x0, y0, z0], [w, 0, 0], [0, 0, d], st);
    if (rec) m.rec.close();
  }
  // centred box standing on the ground (or at o.y), optionally turned
  block(x, z, w, h, d, s, o = {}) {
    const y = o.y ?? this.y(x, z), ry = o.ry || 0;
    if (this.geo) { const m = this.set(this.m(x, z), s); m.at(x, y, z, ry, 1, o.rz || 0, o.rx || 0); if (o.bevel) m.bevel(-w / 2, 0, -d / 2, w / 2, h, d / 2, o.bevel); else m.box(-w / 2, 0, -d / 2, w / 2, h, d / 2, o.skip ?? 'd', o.lo ?? 0.75); m.pop(); }
    if (o.solid !== false) this.obox(x, z, w, d, ry, y + h);
  }
  cyl(x, z, r, h, s, o = {}) {
    const y = o.y ?? this.y(x, z);
    if (this.geo) this.set(this.m(x, z), s).cyl(x, y, z, r, o.r1 ?? r, h, o.seg || (this.det > 1 ? 16 : 8), o.caps ?? true, o.flat);
    if (o.solid !== false) this.post(x, z, r, y + h);
  }
  beam(a, b, w, s, d) { if (this.geo) this.set(this.m(a[0], a[2]), s).beam(a, b, w, d ?? w); }
  tube(pts, r, s, r1) { if (this.geo) this.set(this.m(pts[0][0], pts[0][2]), s).tube(pts, r, r1 ?? r, this.det > 1 ? 8 : 5); }
  ball(x, y, z, rx, ry, rz, s, seg = 12) { if (this.geo) this.set(this.m(x, z), s).ball(x, y, z, rx, ry, rz, seg, Math.max(4, seg >> 1)); }
  lathe(x, y, z, prof, s, seg = 16) { if (this.geo) this.set(this.m(x, z), s).lathe(x, y, z, prof, seg); }
  // run fn with a mesh in a local frame
  local(x, y, z, ry, fn, s = 1) { if (!this.geo) return; const m = this.m(x, z); m.at(x, y, z, ry, s); fn(m, (q) => this.set(m, q)); m.pop(); }

  // ------------------------------------------------------------ props
  prop(k, x, z, ry = 0, o = {}) {
    const b = bounds(k); if (!b) throw new Error('no prop ' + k);
    const y = o.y ?? this.y(x, z), s = o.s || 1, sx = (o.sx || 1) * s, sy = (o.sy || 1) * s, sz = (o.sz || 1) * s;
    if (this.geo) put(this.m(x, z, o.layer || 0), k, x, y, z, { ry, lod: this.det < 2, ...o });
    if (this.geo && k === 'shelf' && this.det > 0 && o.stock !== false) this.stock(this.m(x, z, o.layer || 0), x, y, z, ry, s);
    const h = (b[4] - Math.max(0, b[1])) * sy;
    if (this.geo && b[1] > -0.2 && h > 0.3) this.stood.push([x, y, z, Math.max(b[3] - b[0], b[5] - b[2]) * 0.45 * sx, h]);
    if (o.solid ?? (!NOCOL.has(k) && h > 0.45 && (o.y === undefined || o.y - this.y(x, z) < 1))) {
      const cx = (b[0] + b[3]) / 2 * sx, cz = (b[2] + b[5]) / 2 * sz, c = Math.cos(ry), sn = Math.sin(ry), k2 = o.shrink ?? 0.9;
      const wx = x + cx * c + cz * sn, wz = z - cx * sn + cz * c;
      const ob = o.round ? this.post(wx, wz, (b[3] - b[0]) / 2 * sx * k2, y + h) : this.obox(wx, wz, (b[3] - b[0]) * sx * k2, (b[5] - b[2]) * sz * k2, ry, y + h);
      if (h < 2.2) ob.cam = false;
      if (this.geo && this.room0) this.blobs.push([wx, y + 0.02, wz, (b[3] - b[0]) * sx * 0.7 + 0.2, (b[5] - b[2]) * sz * 0.7 + 0.2, -ry]);
    }
    return y + b[4] * sy;
  }
  // cartons, tins and binders on an open steel shelf
  stock(m, x, y, z, ry, s) {
    const r = rng(Math.abs(Math.floor(x * 73 + z * 131)) + 1), C = ['#8a6a48', '#9a7a58', '#7a5e40'], T = ['#5a6a70', '#7a3a30', '#4a5a40', '#8a8070', '#3a4658'];
    m.at(x, y, z, ry, s);
    for (const h of [0.13, 0.64, 1.15, 1.65]) for (let u = -0.48; u < 0.3;) {
      const kind = u > 0.12 ? 3 : r.int(0, 5);
      if (kind < 2) { const w = r.range(0.26, Math.min(0.44, 0.5 - u)), t = r.range(0.2, 0.38), d = r.range(0.3, 0.4); if (w < 0.2) break; m.set(r.pick(C), MAT.matte); m.bevel(u, h, -d / 2, u + w, h + t, d / 2, 0.01, 'd'); m.set('#c8c0a8', MAT.matte); m.rect(u + w * 0.2, h + t * 0.45, u + w * 0.6, h + t * 0.75, d / 2 + 0.003); u += w + 0.04; }
      else if (kind === 2) { const c = r.pick(T); for (let i = 0; i < 3 && u < 0.38; i++, u += 0.13) for (const dz of [-0.08, 0.08]) { m.set(c, MAT.paint); m.cyl(u + 0.06, h, dz, 0.055, 0.055, 0.15, 8); m.set('#a8a8a8', MAT.metal); m.cyl(u + 0.06, h + 0.15, dz, 0.056, 0.056, 0.012, 8); } u += 0.04; }
      else if (kind === 3) { for (let i = 0; i < 5 && u < 0.42; i++, u += 0.075) { m.set(r.pick(T), MAT.satin); m.box(u, h, -0.14, u + 0.065, h + 0.31, 0.14, 'd'); m.set('#d8d4c8', MAT.matte); m.rect(u + 0.015, h + 0.14, u + 0.05, h + 0.26, 0.143); } u += 0.05; }
      else if (kind === 4) { m.set(r.pick(T), MAT.satin); m.bevel(u, h, -0.18, u + 0.36, h + 0.2, 0.18, 0.015, 'd'); m.set('#2a2c2e', MAT.rubber); m.box(u - 0.01, h + 0.2, -0.19, u + 0.37, h + 0.23, 0.19); u += 0.41; }
      else u += r.range(0.15, 0.3);
    }
    m.pop();
  }
  // a prop with a named standing spot in front of it
  station(name, k, x, z, ry = 0, o = {}) { const top = this.prop(k, x, z, ry, o); const b = bounds(k); this.front(name, x, z, ry, b[5] * (o.s || 1) + (o.d ?? 0.9)); return top; }

  // ------------------------------------------------------------ signs and pictures
  sign(text, x, y, z, w, h, ry = 0, style = 'civic', o = {}) {
    if (!this.geo) return;
    const m = this.m(x, z), St = STYLES[style] || STYLES.civic, scr = o.screen ?? !!St.screen;
    const nx = Math.sin(ry), nz = Math.cos(ry);
    this.hung.push([x, y, z, w, h]);
    if (o.back !== false && St.bg) { m.at(x, y, z, ry); m.set(o.frame || '#1c1c1e', MAT.iron); const e = Math.min(0.06, h * 0.06); m.box(-w / 2 - e, -h / 2 - e, -0.06, w / 2 + e, h / 2 + e, -0.005, 'b'); m.pop(); }
    if (o.posts) { const gy = this.y(x, z); for (const s of [-0.4, 0.4]) this.set(m, ['iron', '#444']).box(x + Math.cos(ry) * w * s - 0.04 - nx * 0.08, gy, z - Math.sin(ry) * w * s - 0.04 - nz * 0.08, x + Math.cos(ry) * w * s + 0.04 - nx * 0.08, y, z - Math.sin(ry) * w * s + 0.04 - nz * 0.08); }
    const i = m.n; card(m, [0, 0, 1, 1], x + nx * 0.01, y, z + nz * 0.01, w, h, ry, { mat: scr ? MAT.screen : MAT.sign, em: o.em ?? (scr ? 1.6 : 0), tint: o.tint });
    this.signs.push({ text, style, w, h, m, i });
    if (o.both) { const j = m.n; card(m, [0, 0, 1, 1], x - nx * 0.08, y, z - nz * 0.08, w, h, ry + Math.PI, { mat: scr ? MAT.screen : MAT.sign, em: o.em ?? (scr ? 1.6 : 0) }); this.signs.push({ text, style, w, h, m, i: j }); }
  }
  pic(k, x, y, z, h, ry = 0, o = {}) {
    if (!this.geo) return;
    const c = CARDS[k], w = o.w || h * c[4], m = this.m(x, z);
    this.hung.push([x, y, z, w + 0.2, h + 0.2]);
    if (o.frame !== false) { m.at(x, y, z, ry); this.set(m, o.frame || ['brass', '#a8843c']); const e = 0.06 + h * 0.04; m.bevel(-w / 2 - e, -h / 2 - e, 0, w / 2 + e, h / 2 + e, 0.05, 0.015, 'b'); m.pop(); }
    const d = o.frame !== false ? 0.056 : 0.02;
    card(m, k, x + Math.sin(ry) * d, y, z + Math.cos(ry) * d, w, h, ry, { em: o.em, tint: o.tint, mat: o.mat, flip: o.flip });
  }
  portrait(seed, x, y, z, h, ry = 0) { this.pic('face' + (seed % 8), x, y, z, h, ry); }

  // ------------------------------------------------------------ light and air
  // A practical light: baked into nearby vertices, and the strongest also light dynamically.
  light(x, y, z, col = '#ffc890', k = 1, r = 10, o = {}) {
    if (!this.geo) return;
    const c = lin(col, 1);
    if (o.dyn !== false) this.lights.push([x, y, z, r, c[0] * k * 1.6, c[1] * k * 1.6, c[2] * k * 1.6, this.tag]);
    if (o.bake !== false) this.lamps.push([x, y, z, r, k * (o.bakeK ?? 2.2), this.room0]);
    if (o.glow) this.glows.push([x, y, z, o.glow, c[0] * 1.5, c[1] * 1.5, c[2] * 1.5, o.ga ?? 0.3]);
  }
  glow(x, y, z, s, col = '#ffc890', a = 0.3) { if (this.geo) { const c = lin(col, 1.5); this.glows.push([x, y, z, s, c[0], c[1], c[2], a]); } }
  // continuous particles: fire, smoke, steam, sparks, dust, embers
  emit(kind, x, y, z, s = 1, o = {}) { if (this.geo) this.emitters.push({ kind, x, y, z, s, tag: this.tag, ...o }); }
  fire(x, z, s = 1, y) { y ??= this.y(x, z); this.emit('fire', x, y + 0.2, z, s); this.light(x, y + 1.2 * s, z, '#ff8a3a', 1.6 * s, 12 * s); if (this.geo) this.lights[this.lights.length - 1][8] = 1; }
  shaft(x, y, z, dx, dy, dz, w, col = '#ffe8c0', a = 0.08) { if (this.geo) this.shafts.push([x, y, z, dx, dy, dz, w, ...lin(col), a]); }

  // ------------------------------------------------------------ ground
  // Heightfield. H(x,z) height, mix(x,z) weight of the second layer, col(x,y,z) tint.
  terrain(x0, z0, x1, z1, H, o = {}) {
    this.G.terrain = H; this.H = H; this.land = [x0, z0, x1, z1];
    if (!this.geo) return;
    const step = (o.step || 2) * (this.det > 1 ? 1 : this.det ? 1.5 : 2.5), [mat, col] = surf(o.s || ['meadow', '#6a7a48']);
    const CH = 64, tint = rgb(col), tiles = [];
    for (let cx = x0; cx < x1; cx += CH) for (let cz = z0; cz < z1; cz += CH) {
      const ex = Math.min(x1, cx + CH), ez = Math.min(z1, cz + CH), nx = Math.ceil((ex - cx) / step), nz = Math.ceil((ez - cz) / step);
      const m = this.m(cx + 1, cz + 1, 1), base = m.n; m.set(tint, mat);
      const hs = new Float32Array((nx + 1) * (nz + 1)); tiles.push({ cx, cz, ex, ez, nx, nz, hs });
      for (let j = 0; j <= nz; j++) for (let i = 0; i <= nx; i++) {
        const x = cx + (ex - cx) * i / nx, z = cz + (ez - cz) * j / nz, y = H(x, z), e = step * 0.5;
        hs[j * (nx + 1) + i] = y;
        const dx = (H(x + e, z) - H(x - e, z)) / (2 * e), dz = (H(x, z + e) - H(x, z - e)) / (2 * e), l = Math.hypot(dx, 1, dz);
        if (o.col) m.col = rgb(o.col(x, y, z));
        const v = m.v(x, y, z, -dx / l, 1 / l, -dz / l, o.ao ? o.ao(x, z) : 1);
        m.u8[v * 24 + 21] = clamp(o.mix ? o.mix(x, z, y) : 0, 0, 1) * 255;
      }
      for (let j = 0; j < nz; j++) for (let i = 0; i < nx; i++) {
        if (o.hole && o.hole(cx + (ex - cx) * (i + 0.5) / nx, cz + (ez - cz) * (j + 0.5) / nz)) continue;
        const a = base + j * (nx + 1) + i, b = a + 1, c = a + nx + 1, d = c + 1; m.idx.push(c, d, b, c, b, a);
      }
    }
    // height of the drawn surface, read back from the triangles
    this.drawn = (x, z) => {
      const rows = Math.ceil((z1 - z0) / CH), T = tiles[Math.min(Math.ceil((x1 - x0) / CH) - 1, Math.max(0, Math.floor((x - x0) / CH))) * rows + Math.min(rows - 1, Math.max(0, Math.floor((z - z0) / CH)))];
      const u = clamp((x - T.cx) / (T.ex - T.cx) * T.nx, 0, T.nx - 1e-4), v = clamp((z - T.cz) / (T.ez - T.cz) * T.nz, 0, T.nz - 1e-4), i = Math.floor(u), j = Math.floor(v), a = u - i, b = v - j;
      const k = j * (T.nx + 1) + i, h = q => T.hs[q];
      const h00 = h(k), h10 = h(k + 1), h01 = h(k + T.nx + 1), h11 = h(k + T.nx + 2);
      return a + b < 1 ? h00 + (h10 - h00) * a + (h01 - h00) * b : h11 + (h01 - h11) * (1 - a) + (h10 - h11) * (1 - b);
    };
    this.hole = o.hole;
    // a coarse skirt out to the horizon
    if (o.skirt !== false) {
      const F = o.far || H, m = this.far(), cx = (x0 + x1) / 2, cz = (z0 + z1) / 2, R0 = Math.max(x1 - x0, z1 - z0) / 2;
      m.set(o.farCol ? rgb(o.farCol) : tint, mat);
      const rings = [0.9, 1.1, 1.4, 1.9, 2.7, 4, 6, 9].map(k => k * R0 + (k > 3 ? (k - 3) * 150 : 0)), seg = 72, base = m.n;
      for (const R of rings) for (let i = 0; i <= seg; i++) {
        const a = i / seg * Math.PI * 2, ca = Math.cos(a), sa = Math.sin(a), q = 1 / Math.max(Math.abs(ca), Math.abs(sa));
        const x = cx + ca * q * (x1 - x0) / 2 * (R / R0), z = cz + sa * q * (z1 - z0) / 2 * (R / R0);
        const y = F(x, z) - (R < R0 ? 1.5 : 0.3), e = 10, dx = (F(x + e, z) - F(x - e, z)) / 20, dz = (F(x, z + e) - F(x, z - e)) / 20, l = Math.hypot(dx, 1, dz);
        const v = m.v(x, y, z, -dx / l, 1 / l, -dz / l); m.u8[v * 24 + 21] = clamp(o.mix ? o.mix(x, z, y) : 0, 0, 1) * 255;
      }
      for (let j = 0; j < rings.length - 1; j++) for (let i = 0; i < seg; i++) { const a = base + j * (seg + 1) + i, b = a + seg + 1; m.idx.push(a, a + 1, b + 1, a, b + 1, b); }
    }
  }
  // A paved strip draped over the terrain along a polyline.
  road(pts, w, s = ['road', '#5a5a5a'], o = {}) {
    if (!this.geo) return;
    const P = smoothPath(pts, o.step || 3), lift = o.lift ?? 0.06;
    this.roads.push([P, w / 2, lift, o.y, s[0] !== 'gravel' && s[0] !== 'dirt']);
    if (o.wear !== undefined) { // an ageing road whose edges and paint the shader wears away
      const [mat, col] = surf([s[0] === 'gravel' ? 'track' : 'tarmac', s[1]]), hw = w / 2 + 0.3, Q = [-1, -0.75, -0.4, 0, 0.4, 0.75, 1], nq = Q.length;
      let run = 0; const D = P.map((p, i) => (i ? (run += Math.hypot(p[0] - P[i - 1][0], p[1] - P[i - 1][1])) : 0));
      for (let i = 0; i < P.length - 1; i += 12) {
        const seg = P.slice(i, i + 13), m = this.m(seg[0][0], seg[0][1], 1), base = m.n; m.set(col, mat, 0, Math.round(hw * 10));
        seg.forEach((p, j) => {
          const k = i + j, a = P[Math.max(0, k - 1)], b = P[Math.min(P.length - 1, k + 1)], dx = b[0] - a[0], dz = b[1] - a[1], l = Math.hypot(dx, dz) || 1, nx = -dz / l, nz = dx / l;
          for (const q of Q) { const x = p[0] + nx * q * hw, z = p[1] + nz * q * hw, v = m.vt(x, (o.y ?? this.G.terrain(x, z)) + lift + (1 - Math.abs(q)) * 0.03, z, 0, 1, 0, q * hw, D[k]); m.u8[v * 24 + 21] = clamp(typeof o.wear === 'function' ? o.wear(x, z) : o.wear, 0, 1) * 255; }
        });
        for (let j = 0; j < seg.length - 1; j++) for (let q = 0; q < nq - 1; q++) { const a = base + j * nq + q; m.idx.push(a, a + 1, a + nq + 1, a, a + nq + 1, a + nq); }
        m.aux = 0;
      }
      return;
    }
    for (let i = 0; i < P.length - 1; i += 12) {
      const seg = P.slice(i, i + 13), m = this.set(this.m(seg[0][0], seg[0][1], 1), s), base = m.n;
      seg.forEach((p, j) => {
        const k = i + j, a = P[Math.max(0, k - 1)], b = P[Math.min(P.length - 1, k + 1)], dx = b[0] - a[0], dz = b[1] - a[1], l = Math.hypot(dx, dz) || 1, nx = -dz / l, nz = dx / l;
        for (const q of [-1, -0.5, 0, 0.5, 1]) { const x = p[0] + nx * q * w / 2, z = p[1] + nz * q * w / 2; m.v(x, (o.y ?? this.G.terrain(x, z)) + lift + (1 - Math.abs(q)) * 0.03, z, 0, 1, 0); }
      });
      for (let j = 0; j < seg.length - 1; j++) for (let q = 0; q < 4; q++) { const a = base + j * 5 + q; m.idx.push(a, a + 1, a + 6, a, a + 6, a + 5); }
      if (o.line) for (let j = 0; j < seg.length - 1; j += 2) { const a = seg[j], b = seg[j + 1]; this.set(m, ['marking', o.line]); const dx = b[0] - a[0], dz = b[1] - a[1], l = Math.hypot(dx, dz), nx = -dz / l * 0.08, nz = dx / l * 0.08, ya = this.G.terrain(...a) + lift + 0.05, yb = this.G.terrain(...b) + lift + 0.05; m.quad([a[0] - nx, ya, a[1] - nz], [a[0] + nx, ya, a[1] + nz], [b[0] + nx, yb, b[1] + nz], [b[0] - nx, yb, b[1] - nz], [0, 1, 0]); }
    }
  }
  // flat paved area; walkable at y
  slab(x0, z0, x1, z1, y, s = ['paving', '#777'], o = {}) {
    if (o.walk !== false) this.G.floor(x0, z0, x1, z1, y);
    if (!this.geo) return;
    const m = this.set(this.m((x0 + x1) / 2, (z0 + z1) / 2, 1), s);
    this.paved.push([x0, z0, x1, z1, y, ![MAT.grass, MAT.dirt, MAT.sand, MAT.gravel].includes(m.mat)]);
    m.patch([x0, y, z1], [x1 - x0, 0, 0], [0, 0, z0 - z1], o.sub || 6);
    if (o.side) { this.set(this.m((x0 + x1) / 2, (z0 + z1) / 2), o.sideS || s).box(x0, y - o.side, z0, x1, y, z1, 'td', 0.6); }
  }
  // A worn yard at height y; mix(x,z) lets silt in, col(x,z) tints and shade(x,z) darkens it.
  yard(x0, z0, x1, z1, y, s = ['yard', '#6a6864'], o = {}) {
    if (!this.geo) return;
    const step = (o.step || 2) * (this.det > 1 ? 1 : 2), [mat, col] = surf(s), tint = rgb(col), CH = 48;
    this.paved.push([x0, z0, x1, z1, y, true]);
    for (let cx = x0; cx < x1; cx += CH) for (let cz = z0; cz < z1; cz += CH) {
      const ex = Math.min(x1, cx + CH), ez = Math.min(z1, cz + CH), nx = Math.ceil((ex - cx) / step), nz = Math.ceil((ez - cz) / step);
      const m = this.m(cx + 1, cz + 1, 1), base = m.n; m.set(tint, mat);
      for (let j = 0; j <= nz; j++) for (let i = 0; i <= nx; i++) {
        const x = cx + (ex - cx) * i / nx, z = cz + (ez - cz) * j / nz;
        if (o.col) m.col = rgb(o.col(x, z));
        const v = m.v(x, y, z, 0, 1, 0, o.shade ? o.shade(x, z) : 1);
        m.u8[v * 24 + 21] = clamp(o.mix ? o.mix(x, z) : 0, 0, 1) * 255;
      }
      for (let j = 0; j < nz; j++) for (let i = 0; i < nx; i++) { const a = base + j * (nx + 1) + i, b = a + 1, c = a + nx + 1, d = c + 1; m.idx.push(c, d, b, c, b, a); }
    }
  }
  // stairs or ramp rising from y0 to y1 along axis ('x' or 'z'); y0 at the low coordinate
  stairs(x0, z0, x1, z1, y0, y1, axis = 'z', s = ['stone', '#8a8478'], o = {}) {
    this.G.floor(x0, z0, x1, z1, y0, y1, axis);
    if (!this.geo) return;
    const m = this.set(this.m((x0 + x1) / 2, (z0 + z1) / 2), s), L = axis === 'x' ? x1 - x0 : z1 - z0, base = o.base ?? Math.min(y0, y1) - 0.5;
    if (o.ramp) {
      if (axis === 'x') m.quad([x0, y0, z1], [x1, y1, z1], [x1, y1, z0], [x0, y0, z0]); else m.quad([x0, y1, z1], [x1, y1, z1], [x1, y0, z0], [x0, y0, z0]);
      return;
    }
    const n = Math.max(1, Math.round(Math.abs(y1 - y0) / 0.18));
    for (let i = 0; i < n; i++) {
      const a = i / n, b = (i + 1) / n, y = lerp(y0, y1, (i + 0.5) / n);
      if (axis === 'x') m.box(x0 + L * a, o.thin ? y - 0.3 : base, z0, x0 + L * b, y, z1, 'd', 0.8); else m.box(x0, o.thin ? y - 0.3 : base, z0 + L * a, x1, y, z0 + L * b, 'd', 0.8);
    }
  }
  water(x0, z0, x1, z1, y, col = '#2a3a40', k = 'water') { if (this.geo) this.wet.push([x0, z0, x1, z1, y]); if (this.geo) this.set(this.m((x0 + x1) / 2, (z0 + z1) / 2, 1), [k, col]).top(x0, z0, x1, z1, y); }

  // ------------------------------------------------------------ vegetation and scatter
  tree(x, z, H = 9, o = {}) { const y = this.y(x, z); if (this.geo) { const m = this.m(x, z); if (o.far || !this.det) Nat.farTree(m, this.r, x, y, z, H / 10, o.fir ? 'fir' : 'tree', o.tint); else if (o.fir) Nat.fir(m, this.r, x, y, z, H, this.det, o.tint); else if (o.dead) put(m, 'deadtree', x, y, z, { ry: this.r() * 6, s: H / 6, lod: this.det < 2 }); else Nat.tree(m, this.r, x, y, z, H, { det: this.det, ...o }); } if (!o.far) this.post(x, z, H * 0.04 + 0.1).cam = false; }
  bush(x, z, s = 1, k = 'leaf1', tint) { if (this.geo && this.det) Nat.bush(this.m(x, z, 2), this.r, x, this.y(x, z), z, s, k, tint, this.det); }
  hedge(x0, z0, x1, z1, h = 1.2, w = 0.9) { const L = Math.hypot(x1 - x0, z1 - z0), cx = (x0 + x1) / 2, cz = (z0 + z1) / 2, y = this.y(cx, cz); if (this.geo) Nat.hedge(this.m(cx, cz), this.r, x0, z0, x1, z1, y, h, w, undefined, this.det); this.obox(cx, cz, L, w, Math.atan2(-(z1 - z0), x1 - x0), y + h); }
  rock(x, z, s = 1, o = {}) {
    const y = this.y(x, z);
    if (this.geo) { const m = this.set(this.m(x, z), o.s || ['rock', '#7a746c']); Nat.shard(m, x, y + s * 0.2, z, s * (o.sx || 1.2), s * (o.sy || 0.8), s, Math.floor(x * 7 + z * 13) & 1023, { n: this.det > 1 && s > 1.5 ? 5 : 3, smooth: 0.5, skip: ['0,-1,0'] }); }
    if (s > 0.6 && o.solid !== false) this.post(x, z, s * 0.9, y + s);
  }
  // scatter n things in a rectangle where ok(x,z)
  scatter(n, x0, z0, x1, z1, fn, ok) { const r = this.L; for (let i = 0, t = 0; i < n && t < n * 6; t++) { const x = r.range(x0, x1), z = r.range(z0, z1); if (ok && !ok(x, z)) continue; fn(x, z, r); i++; } }
  grass(n, x0, z0, x1, z1, k = 'grass0', ok, s = 1, tint) {
    if (!this.geo || !this.det) return; const r = rng(n + x0);
    // grass grows in drifts of one kind, thicker toward their middles
    const N = n * (this.det > 1 ? 1 : 0.4), many = Array.isArray(k), wide = (x1 - x0) * (z1 - z0) > 400;
    for (let i = 0; i < N; i++) {
      const cx = r.range(x0, x1), cz = r.range(z0, z1); if (ok && !ok(cx, cz)) continue;
      const kind = many ? r.pick(k) : k;
      if (!wide) { Nat.tuft(this.m(cx, cz, 2), r, cx, this.y(cx, cz), cz, kind, s, tint); continue; }
      const c = r.int(3, 8), R = r.range(1, 3.2); i += c - 1;
      for (let j = 0; j < c; j++) {
        const a = r() * 6.283, d = R * Math.sqrt(r()) * r.range(0.6, 1.2), x = cx + Math.cos(a) * d, z = cz + Math.sin(a) * d;
        if (ok && !ok(x, z)) continue;
        Nat.tuft(this.m(x, z, 2), r, x, this.y(x, z), z, many && r() < 0.2 ? r.pick(k) : kind, s * (1.15 - 0.5 * d / R), tint);
      }
    }
  }
  ivy(x, y, z, ry, h = 3) { if (this.geo && this.det) card(this.m(x, z, 2), 'ivy', x, y - h / 2, z, h * 0.67, h, ry, { mat: MAT.leaf, flip: this.r() < 0.5 }); }

  // ------------------------------------------------------------ walls and fences
  wall(x0, z0, x1, z1, h, s = ['stone', '#888'], t = 0.4, o = {}) {
    const L = Math.hypot(x1 - x0, z1 - z0), ry = Math.atan2(-(z1 - z0), x1 - x0), n = Math.max(1, Math.ceil(L / (o.seg || 8)));
    for (let i = 0; i < n; i++) {
      const a = i / n, b = (i + 1) / n, cx = lerp(x0, x1, (a + b) / 2), cz = lerp(z0, z1, (a + b) / 2), y = o.y ?? Math.min(this.y(lerp(x0, x1, a), lerp(z0, z1, a)), this.y(lerp(x0, x1, b), lerp(z0, z1, b)));
      const hh = o.broken ? h * this.r.range(0.35, 1) : h, l = L / n;
      if (this.geo) { const m = this.set(this.m(cx, cz), s); m.at(cx, y, cz, ry); m.box(-l / 2, -1, -t / 2, l / 2, hh, t / 2, 'd', 0.7); if (o.cap) this.set(m, o.cap).box(-l / 2 - 0.01, hh, -t / 2 - 0.06, l / 2 + 0.01, hh + 0.12, t / 2 + 0.06); m.pop(); }
    }
    if (o.solid !== false) this.obox((x0 + x1) / 2, (z0 + z1) / 2, L, t, ry, (o.y ?? this.y(x0, z0)) + h);
  }
  fence(x0, z0, x1, z1, h = 2, k = 'fence', o = {}) {
    const L = Math.hypot(x1 - x0, z1 - z0), c = CARDS[k], n = Math.max(1, Math.round(L / (h * c[4]))), ry = Math.atan2(-(z1 - z0), x1 - x0);
    if (this.geo) for (let i = 0; i <= n; i++) {
      const x = lerp(x0, x1, i / n), z = lerp(z0, z1, i / n), y = o.y ?? this.y(x, z), m = this.set(this.m(x, z), ['iron', o.col || '#3a3c3e']);
      m.box(x - 0.05, y - 0.3, z - 0.05, x + 0.05, y + h + 0.05, z + 0.05, 'd');
      if (i < n) { const X = lerp(x0, x1, (i + 1) / n), Z = lerp(z0, z1, (i + 1) / n), Y = o.y ?? this.y(X, Z); m.set(NEUTRAL, MAT.card); m.card([x, y, z], [X, Y, Z], [X, Y + h, Z], [x, y + h, z], c); }
    }
    if (o.solid !== false) this.obox((x0 + x1) / 2, (z0 + z1) / 2, L, 0.2, ry, this.y(x0, z0) + h).cam = false;
  }
  rail(x0, z0, x1, z1, y, s = ['iron', '#333'], h = 1) {
    const L = Math.hypot(x1 - x0, z1 - z0), n = Math.max(1, Math.round(L / 1.5));
    if (this.geo) { const m = this.set(this.m(x0, z0), s); for (let i = 0; i <= n; i++) { const x = lerp(x0, x1, i / n), z = lerp(z0, z1, i / n); m.box(x - 0.03, y, z - 0.03, x + 0.03, y + h, z + 0.03); } m.beam([x0, y + h, z0], [x1, y + h, z1], 0.06); m.beam([x0, y + h / 2, z0], [x1, y + h / 2, z1], 0.04); }
    this.obox((x0 + x1) / 2, (z0 + z1) / 2, L, 0.15, Math.atan2(-(z1 - z0), x1 - x0), y + h).cam = false;
  }

  // ------------------------------------------------------------ interiors
  // A room with inward-facing walls. doors/windows: { n|s|e|w: [[centre, width, height?, sill?], ...] }
  // where centre is the absolute x (for n,s) or z (for e,w).
  room(name, x0, z0, x1, z1, o = {}) {
    const y = o.y || 0, h = o.h || 4, R = { name, x0, z0, x1, z1, y, h, label: o.label || name, ...o };
    this.rooms.push(R); this.G.floor(x0, z0, x1, z1, y); this.G.areas.push([x0, z0, x1, z1]);
    const sides = { n: [x0, x1, z0, 'x', 1], s: [x0, x1, z1, 'x', -1], w: [z0, z1, x0, 'z', 1], e: [z0, z1, x1, 'z', -1] };
    const prev = this.room0; this.room0 = R;
    const st = this.det > 1 ? 1 : 2;
    const m = this.m((x0 + x1) / 2, (z0 + z1) / 2);
    if (this.geo) {
      m.aoFn = (px, py, pz) => { const e = [px - x0, x1 - px, pz - z0, z1 - pz, py - y, y + h - py].map(q => Math.max(0, q)).sort((p, q) => p - q)[1]; return 0.55 + 0.45 * sstep(0, 1.6, e); };
      if (o.floor !== null) this.set(m, o.floor, ['cfloor', '#777']).patch([x0, y, z1], [x1 - x0, 0, 0], [0, 0, z0 - z1], st);
      if (o.ceil !== null) this.set(m, o.ceil, ['ceil', '#b8b4ac']).patch([x0, y + h, z0], [x1 - x0, 0, 0], [0, 0, z1 - z0], st);
    }
    for (const [sd, [a0, a1, c, ax, dir]] of Object.entries(sides)) {
      if (o.open?.includes(sd)) continue;
      const holes = [...(o.doors?.[sd] || []).map(d => ({ a: d[0] - d[1] / 2, b: d[0] + d[1] / 2, lo: 0, hi: Math.min(h, d[2] || 2.8), door: 1 })), ...(o.win?.[sd] || []).map(d => ({ a: d[0] - d[1] / 2, b: d[0] + d[1] / 2, lo: d[3] ?? 1, hi: (d[3] ?? 1) + (d[2] || 2) }))].sort((p, q) => p.a - q.a);
      // local frame: u along the wall as seen from inside, facing +z into the room
      const ry = { n: 0, s: Math.PI, w: Math.PI / 2, e: -Math.PI / 2 }[sd], flip = sd === 's' || sd === 'w';
      const P = (u, d = 0) => (ax === 'x' ? [u, c + dir * d] : [c + dir * d, u]);
      const seg = (a, b, lo, hi, s, d = 0) => {
        if (!this.geo || b - a < 0.01 || hi - lo < 0.01) return;
        const [px, pz] = P(flip ? b : a, d), L = b - a, ux = Math.cos(ry) * L, uz = -Math.sin(ry) * L;
        this.set(m, s, ['plaster', '#a8a49c']).patch([px, y + lo, pz], [ux, 0, uz], [0, hi - lo, 0], st);
      };
      const strip = (a, b, lo, hi, s, d) => { if (!this.geo || b - a < 0.01) return; const [px, pz] = P((a + b) / 2); m.at(px, y, pz, ry); this.set(m, s); m.box(-(b - a) / 2, lo, 0, (b - a) / 2, hi, d, 'b'); m.pop(); };
      const full = (a, b) => {
        if (b - a < 0.01) return;
        if (o.dado) { seg(a, b, 0, o.dadoH || 1.1, o.dado); seg(a, b, o.dadoH || 1.1, h, o.wall); strip(a, b, (o.dadoH || 1.1) - 0.03, (o.dadoH || 1.1) + 0.04, o.trim || ['wood', '#4a2c1c'], 0.04); }
        else seg(a, b, 0, h, o.wall);
        if (o.trim) { strip(a, b, 0, 0.18, o.trim, 0.03); if (o.cornice !== false) strip(a, b, h - 0.22, h, o.cornice || o.trim, 0.12); }
        const [p, q] = [P(a, 0), P(b, -0.3)]; this.solid(Math.min(p[0], q[0]), Math.min(p[1], q[1]), Math.max(p[0], q[0]), Math.max(p[1], q[1]), y + h + 5);
      };
      let u = a0;
      for (const H of holes) {
        full(u, H.a); u = H.b;
        seg(H.a, H.b, H.hi, h, o.wall); if (o.trim && o.cornice !== false) strip(H.a, H.b, h - 0.22, h, o.cornice || o.trim, 0.12);
        if (H.lo > 0) seg(H.a, H.b, 0, H.lo, o.dado || o.wall);
        const mid = (H.a + H.b) / 2, w = H.b - H.a, [px, pz] = P(mid), dep = o.depth || 0.3;
        if (this.geo) {
          m.at(px, y, pz, ry); this.set(m, o.reveal || o.wall, ['plaster', '#a8a49c']);
          m.quad([-w / 2, H.lo, 0], [-w / 2, H.lo, -dep], [-w / 2, H.hi, -dep], [-w / 2, H.hi, 0]); m.quad([w / 2, H.lo, -dep], [w / 2, H.lo, 0], [w / 2, H.hi, 0], [w / 2, H.hi, -dep]);
          m.quad([-w / 2, H.hi, -dep], [w / 2, H.hi, -dep], [w / 2, H.hi, 0], [-w / 2, H.hi, 0]);
          if (H.door) this.set(m, o.floor, ['cfloor', '#777']).top(-w / 2, -dep, w / 2, 0, 0); else m.top(-w / 2, -dep, w / 2, 0, H.lo);
          if (o.trim && H.door) { this.set(m, o.trim); m.box(-w / 2 - 0.15, 0, 0, -w / 2, H.hi + 0.15, 0.05, 'bd'); m.box(w / 2, 0, 0, w / 2 + 0.15, H.hi + 0.15, 0.05, 'bd'); m.box(-w / 2, H.hi, 0, w / 2, H.hi + 0.15, 0.05, 'b'); }
          if (!H.door) {
            if (o.view !== null) this.set(m, o.view || ['vista', NEUTRAL]).rect(-w / 2, H.lo, w / 2, H.hi, -dep);
            this.set(m, o.mullion || ['wood', '#2a2420']);
            const nb = Math.max(1, Math.round(w / (o.pane || 1.2))); for (let i = 0; i <= nb; i++) { const q = -w / 2 + w * i / nb; m.box(q - 0.04, H.lo, -dep, q + 0.04, H.hi, -dep + 0.08); }
            const nr = Math.max(1, Math.round((H.hi - H.lo) / (o.pane || 1.3))); for (let i = 0; i <= nr; i++) { const q = H.lo + (H.hi - H.lo) * i / nr; m.box(-w / 2, q - 0.04, -dep, w / 2, q + 0.04, -dep + 0.08); }
            m.box(-w / 2 - 0.1, H.lo - 0.06, -0.05, w / 2 + 0.1, H.lo + 0.02, 0.1);
            if (o.drape) for (const s of [-1, 1]) drape(m, s * (w / 2 + 0.1) - 0.4, s * (w / 2 + 0.1) + 0.4, 0.02, Math.min(h - 0.25, H.hi + 0.5), 0.2, o.drape, this.det);
          }
          m.pop();
          if (!H.door && o.daylight !== false) { const [lx, lz] = P(mid, 1.5); this.lamps.push([lx, y + (H.lo + H.hi) / 2, lz, 7, o.daylight ?? 1.2, R]); const [sx, sz] = P(mid, 0); const [ex, ez] = P(mid, 3.5); if (o.shafts) this.shaft(sx, y + (H.lo + H.hi) / 2, sz, ex - sx, -(H.lo + H.hi) / 2, ez - sz, w * 0.45, o.shafts === true ? '#ffe8c0' : o.shafts);
            else if (o.view !== null && o.shafts !== false) this.beams.push([sx, y + (H.lo + H.hi) / 2, sz, ex - sx, -(H.lo + H.hi) / 2, ez - sz, Math.min(w, H.hi - H.lo) * 0.5, ...lin('#fff0d8'), 0.05, 1]); }
        }
        if (H.door) { const [p, q] = [P(H.a, 0.2), P(H.b, -(o.gap || 1.2))]; const f = [Math.min(p[0], q[0]), Math.min(p[1], q[1]), Math.max(p[0], q[0]), Math.max(p[1], q[1])]; this.G.floor(...f, y); this.G.areas.push(f); }
        else { const [p, q] = [P(H.a, 0), P(H.b, -0.3)]; this.solid(Math.min(p[0], q[0]), Math.min(p[1], q[1]), Math.max(p[0], q[0]), Math.max(p[1], q[1]), y + h + 5); }
      }
      full(u, a1);
    }
    if (this.geo) m.aoFn = null;
    // ceiling beams and a default grid of lamps
    if (o.beams && this.geo) { const alongX = x1 - x0 > z1 - z0; this.set(m, o.beamS || o.trim || ['wood', '#3a2618']); if (alongX) for (let x = x0 + o.beams; x < x1 - 0.5; x += o.beams) m.box(x - 0.15, y + h - 0.35, z0, x + 0.15, y + h, z1, 't'); else for (let z = z0 + o.beams; z < z1 - 0.5; z += o.beams) m.box(x0, y + h - 0.35, z - 0.15, x1, y + h, z + 0.15, 't'); }
    if (o.lamp !== null) {
      const kind = o.lamp || 'strip', gap = o.gapL || 6, nx = Math.max(1, Math.round((x1 - x0) / gap)), nz = Math.max(1, Math.round((z1 - z0) / gap));
      const col = o.lc || { strip: '#e8f0ff', chandelier: '#ffc080', indlamp: '#ffd8a0', hlamp: '#ffd8a0', panelL: '#f0f4ff', brazier: '#ff9040' }[kind] || '#ffe0b0';
      for (let i = 0; i < nx; i++) for (let j = 0; j < nz; j++) {
        const x = x0 + (x1 - x0) * (i + 0.5) / nx, z = z0 + (z1 - z0) * (j + 0.5) / nz, top = y + h;
        let ly = top - 0.6;
        if (kind === 'panelL') { if (this.geo) { this.set(m, ['glow', col, 1.6]).quad([x - 0.6, top - 0.02, z - 0.6], [x + 0.6, top - 0.02, z - 0.6], [x + 0.6, top - 0.02, z + 0.6], [x - 0.6, top - 0.02, z + 0.6]); } }
        else if (kind === 'none') ly = y + Math.min(h - 0.5, 3);
        else { const drop = o.drop || 0; if (drop && this.geo) this.set(m, ['iron', '#222']).box(x - 0.01, top - drop, z - 0.01, x + 0.01, top, z + 0.01); this.prop(kind, x, z, 0, { y: top - drop, solid: false, s: o.ls || 1, glowCol: o.lc }); ly = top - drop + bounds(kind)[1] * (o.ls || 1) - 0.2; }
        const many = nx * nz;
        if (this.geo && (kind === 'indlamp' || kind === 'hlamp' || kind === 'strip') && ly - y > 2.5) this.beams.push([x, ly + 0.1, z, 0, -(ly - y), 0, Math.min(2.2, (ly - y) * 0.3), ...lin(col), kind === 'strip' ? 0.025 : 0.06, 0]);
        this.light(x, ly, z, col, (o.lk ?? 1) * (many > 4 ? 0.8 : 1), Math.max(7, gap * 1.3), { glow: kind === 'none' || kind === 'panelL' ? 0 : 1.2, ga: 0.18, dyn: (i + j) % (many > 6 ? 2 : 1) === 0 });
      }
    }
    this.room0 = prev;
    R.in = fn => { const p = this.room0; this.room0 = R; fn(R); this.room0 = p; return R; };
    // place against a wall: side, position along it, inset
    R.at = (sd, u, inset = 0) => ({ n: [u, z0 + inset, 0], s: [u, z1 - inset, Math.PI], w: [x0 + inset, u, Math.PI / 2], e: [x1 - inset, u, -Math.PI / 2] })[sd];
    R.put = (k, sd, u, o2 = {}) => { const b = bounds(k); if (!b) throw new Error('no prop ' + k); const [x, z, ry] = R.at(sd, u, -b[2] * (o2.s || 1) + (o2.gap ?? 0.05)); R.in(() => this.prop(k, x, z, ry, o2)); return [x, z, ry, (o2.y ?? y) + b[4] * (o2.s || 1)]; };
    R.station = (nm, k, sd, u, o2 = {}) => { const b = bounds(k); const [x, z, ry] = R.at(sd, u, -b[2] * (o2.s || 1) + (o2.gap ?? 0.05)); R.in(() => this.station(nm, k, x, z, ry, o2)); return [x, z, ry]; };
    R.pic = (k, sd, u, py = 2, ph = 1.2, o2) => { const [x, z, ry] = R.at(sd, u); this.pic(k, x, y + py, z, ph, ry, o2); };
    R.sign = (t, sd, u, py, w, ph, style, o2) => { const [x, z, ry] = R.at(sd, u, 0.07); this.sign(t, x, y + py, z, w, ph, ry, style, o2); };
    R.face = (seed, sd, u, py = 2, ph = 1.1) => { const [x, z, ry] = R.at(sd, u); this.portrait(seed, x, y + py, z, ph, ry); };
    R.sconce = (sd, u, py = 2.2, col = '#ffc080') => { const [x, z, ry] = R.at(sd, u); this.hung.push([x, y + py, z, 0.4, 0.5]); R.in(() => { this.prop('sconce', x, z, ry, { y: y + py, solid: false }); const [lx, lz] = R.at(sd, u, 0.7); this.light(lx, y + py, lz, col, 0.7, 6, { dyn: false }); const [gx, gz] = R.at(sd, u, 0.2); this.glow(gx, y + py + 0.12, gz, 0.7, col, 0.3); }); };
    R.spot = (nm, sd, u, d = 1.2) => { const [x, z, ry] = R.at(sd, u, d); return this.spot(nm, x, z, ry + Math.PI); };
    R.rug = (cx, cz, w, d, s) => { if (this.geo) R.in(() => this.rug(cx, cz, w, d, y + 0.015, s, m)); };
    R.cx = (x0 + x1) / 2; R.cz = (z0 + z1) / 2;
    if (o.label !== null && name) this.spot(name, R.cx, R.cz, 0);
    return R;
  }
  // A rug: one woven design stretched to fit, or a runner of repeated lengths when it is long.
  rug(cx, cz, w, d, y, s = ['rug', [160, 156, 152]], m = this.m(cx, cz)) {
    this.set(m, s);
    const x0 = cx - w / 2, z1 = cz + d / 2;
    this.rugs.push([x0, cz - d / 2, x0 + w, z1]);
    if (m.mat !== MAT.rug) { m.patch([x0, y, z1], [w, 0, 0], [0, 0, -d], 1); return; }
    const alongX = w > d, L = alongX ? w : d, B = alongX ? d : w;
    // slice along the long axis: [from, to] in metres and in texture space
    const cut = [[0, L, 0, 1]];
    if (L / B > 1.7) {
      const e = B * 0.14, n = Math.max(1, Math.round((L - 2 * e) / (B * 0.72))), q = (L - 2 * e) / n;
      cut.length = 0; cut.push([0, e, 0, 0.14]);
      for (let i = 0; i < n; i++) cut.push([e + i * q, e + (i + 1) * q, 0.14, 0.86]);
      cut.push([L - e, L, 0.86, 1]);
    }
    for (const [a, b, t0, t1] of cut) {
      if (alongX) m.patch([x0 + a, y, z1], [b - a, 0, 0], [0, 0, -d], 1, [t0, 0, t1, 1]);
      else m.patch([x0, y, z1 - a], [w, 0, 0], [0, 0, a - b], 1, [0, t0, 1, t1]);
    }
    this.set(m, ['cloth', '#3a2420']).box(x0, y - 0.015, cz - d / 2, x0 + w, y, z1, 'td');
  }
  // A closed door drawn on a wall, usable as a portal.
  door(name, x, z, ry, o = {}) {
    const y = o.y ?? this.y(x, z), w = o.w || 1.4, h = o.h || 2.5;
    this.hung.push([x, y + h / 2, z, w + 0.4, h + 0.6]);
    this.local(x, y, z, ry, (m, set) => {
      set(o.frame || ['wood', '#3a2618']).box(-w / 2 - 0.15, 0, -0.1, w / 2 + 0.15, h + 0.15, 0.08, 'bd');
      set(o.s || ['wood', '#5a3622']);
      if (w > 1.8) { m.bevel(-w / 2, 0, 0, -0.01, h, 0.13, 0.02, 'b'); m.bevel(0.01, 0, 0, w / 2, h, 0.13, 0.02, 'b'); } else m.bevel(-w / 2, 0, 0, w / 2, h, 0.13, 0.02, 'b');
      set(['brass', '#c8a050']); for (const s of w > 1.8 ? [-0.15, 0.15] : [w / 2 - 0.15]) m.box(s - 0.03, 1.0, 0.13, s + 0.03, 1.2, 0.2);
      if (o.lamp) set(['glow', o.lamp, 2]).box(-0.3, h + 0.25, 0, 0.3, h + 0.4, 0.12);
    });
    if (o.sign) this.sign(o.sign, x + Math.sin(ry) * 0.08, y + h + 0.55, z + Math.cos(ry) * 0.08, Math.max(1.6, w), 0.4, ry, o.style || 'civic');
    if (name) this.front(name, x, z, ry, 1.1);
  }
  // A barrier that missions open and close.
  gate(name, x0, z0, x1, z1, h = 3, s = ['plate', '#666'], closed = true) {
    const y = this.y((x0 + x1) / 2, (z0 + z1) / 2);
    this.group(name, () => this.box(x0, y, z0, x1, y + h, z1, s, { solid: true }), closed);
  }

  // ------------------------------------------------------------ exteriors
  // A building mass with windows. Faces are dressed according to o.style.
  building(x0, z0, x1, z1, h, o = {}) {
    const y = o.y ?? Math.min(this.y(x0, z0), this.y(x1, z1), this.y(x0, z1), this.y(x1, z0)), s = o.s || ['concrete', '#8a8680'];
    if (o.solid !== false) this.solid(x0, z0, x1, z1, y + h);
    if (!this.geo) return;
    const m = o.far ? this.far() : this.m((x0 + x1) / 2, (z0 + z1) / 2);
    if (o.fac) { this.set(m, [o.fac, o.tint || NEUTRAL, 0, Math.floor(this.r() * 200)]); const t = { facA: 24, facC: 26, facD: 30, ruinA: 20, ruinB: 20 }[o.fac]; m.walls(x0, y - 1, z0, x1, y + h, z1, t / 4, t, this.r.int(0, 3), '', 0.7); this.set(m, ['concrete', '#555']).box(x0, y + h, z0, x1, y + h + 0.6, z1, 'd'); if (h > 30 && this.r() < 0.6) this.set(m, ['concrete', '#666']).box(lerp(x0, x1, 0.3), y + h, lerp(z0, z1, 0.3), lerp(x0, x1, 0.6), y + h + 4, lerp(z0, z1, 0.6), 'd'); if (o.crown !== false) rooftop(this, m, x0, z0, x1, z1, y + h + 0.6, { far: o.far, ruined: o.fac.startsWith('ruin') }); return; }
    this.set(m, s).box(x0, y - 2, z0, x1, y + h, z1, 'd', 0.65);
    const trim = o.trim || ['trim', '#a8a294'];
    if (o.roof === 'gable' || o.roof === 'hip') this.roof(x0, z0, x1, z1, y + h, o.rh || Math.min(x1 - x0, z1 - z0) * 0.35, o.roofS || ['slate', '#4a4e56'], o.roof === 'hip', s, m);
    else if (o.roof !== null) { this.set(m, trim).box(x0 - 0.2, y + h - 0.3, z0 - 0.2, x1 + 0.2, y + h + 0.4, z1 + 0.2); }
    if (o.plinth !== false) this.set(m, o.plinth || trim).box(x0 - 0.1, y - 2, z0 - 0.1, x1 + 0.1, y + 0.6, z1 + 0.1, 'd');
    crown(this, m, x0, z0, x1, z1, y, h, o);
    if (o.win === false || o.far) return;
    const fh = o.fh || 3.6, bay = o.bay || 3.2, ww = o.ww || 1.3, wh = o.wh || 2, floors = Math.max(1, Math.floor((h - 0.5) / fh));
    for (const [sd, L, cx, cz, ry] of [['s', x1 - x0, (x0 + x1) / 2, z1, 0], ['n', x1 - x0, (x0 + x1) / 2, z0, Math.PI], ['e', z1 - z0, x1, (z0 + z1) / 2, Math.PI / 2], ['w', z1 - z0, x0, (z0 + z1) / 2, -Math.PI / 2]]) {
      if (o.sides && !o.sides.includes(sd)) continue;
      const n = Math.floor((L - 1) / bay); if (n < 1) continue;
      m.at(cx, y, cz, ry);
      for (let f = 0; f < floors; f++) {
        if (o.bands && f) this.set(m, trim).box(-L / 2 - 0.1, f * fh, 0, L / 2 + 0.1, f * fh + 0.2, 0.12, 'b');
        for (let i = 0; i < n; i++) {
          const u = (i - (n - 1) / 2) * bay, v = f * fh + (o.sill ?? 1.0);
          if (f === 0 && o.skipMid && Math.abs(u) < o.skipMid && (o.skipSide || 's').includes(sd)) continue;
          const lit = this.r() < (o.lit || 0);
          if (o.broken && this.r() < o.broken) m.set('#0c0c0c', MAT.matte).rect(u - ww / 2, v, u + ww / 2, v + wh, 0.02);
          else { m.set(lit ? (o.lc || '#ffc890') : '#ffffff', MAT.pane, lit ? 1.2 : 0, 1 + this.r.int(0, 190)); m.paneF(u - ww / 2, v, u + ww / 2, v + wh, 0.02); }
          if (this.det) {
            this.set(m, trim); m.box(u - ww / 2 - 0.12, v - 0.12, 0, u + ww / 2 + 0.12, v, 0.15, 'b'); m.box(u - ww / 2 - 0.12, v + wh, 0, u + ww / 2 + 0.12, v + wh + 0.18, 0.1, 'b');
            if (this.det > 1) { m.box(u - ww / 2 - 0.1, v, 0, u - ww / 2, v + wh, 0.07, 'b'); m.box(u + ww / 2, v, 0, u + ww / 2 + 0.1, v + wh, 0.07, 'b'); this.set(m, o.mullion || ['paint', '#d8d4c8']); m.box(u - 0.03, v, 0, u + 0.03, v + wh, 0.05, 'b'); m.box(u - ww / 2, v + wh * 0.55, 0, u + ww / 2, v + wh * 0.55 + 0.05, 0.05, 'b'); }
          }
        }
      }
      m.pop();
    }
  }
  roof(x0, z0, x1, z1, y, rh, s, hip, gs, m) {
    const o = 0.4; x0 -= o; z0 -= o; x1 += o; z1 += o;
    const alongX = x1 - x0 >= z1 - z0, cx = (x0 + x1) / 2, cz = (z0 + z1) / 2, half = (alongX ? z1 - z0 : x1 - x0) / 2, ins = hip ? half : 0;
    this.set(m, s);
    if (alongX) {
      const a = [x0 + ins, y + rh, cz], b = [x1 - ins, y + rh, cz];
      m.quad([x0, y, z1], [x1, y, z1], b, a); m.quad([x1, y, z0], [x0, y, z0], a, b);
      if (hip) { m.tri([x1, y, z1], [x1, y, z0], b); m.tri([x0, y, z0], [x0, y, z1], a); }
      else { this.set(m, gs); m.tri([x1 - o, y, z1 - o], [x1 - o, y, z0 + o], [x1 - o, y + rh, cz]); m.tri([x0 + o, y, z0 + o], [x0 + o, y, z1 - o], [x0 + o, y + rh, cz]); }
    } else {
      const a = [cx, y + rh, z0 + ins], b = [cx, y + rh, z1 - ins];
      m.quad([x1, y, z1], [x1, y, z0], a, b); m.quad([x0, y, z0], [x0, y, z1], b, a);
      if (hip) { m.tri([x0, y, z1], [x1, y, z1], b); m.tri([x1, y, z0], [x0, y, z0], a); }
      else { this.set(m, gs); m.tri([x0 + o, y, z1 - o], [x1 - o, y, z1 - o], [cx, y + rh, z1 - o]); m.tri([x1 - o, y, z0 + o], [x0 + o, y, z0 + o], [cx, y + rh, z0 + o]); }
    }
    this.set(m, ['wood', '#2a2420']).quad([x0, y, z0], [x1, y, z0], [x1, y, z1], [x0, y, z1]);
    if (m.layer !== 9) roofTrim(this, m, x0, z0, x1, z1, y, alongX ? [x0 + ins, y + rh, cz] : [cx, y + rh, z0 + ins], alongX ? [x1 - ins, y + rh, cz] : [cx, y + rh, z1 - ins], s, hip);
  }
  // The shell of a ruined building: broken walls, rubble, a few beams.
  ruin(x0, z0, x1, z1, h, o = {}) {
    const s = o.s || ['mossbrick', '#a09888'], r = rng(Math.floor(x0 * 31 + z0 * 17) + 5), y = o.y ?? this.y((x0 + x1) / 2, (z0 + z1) / 2);
    const edges = [[x0, z0, x1, z0], [x1, z0, x1, z1], [x1, z1, x0, z1], [x0, z1, x0, z0]];
    edges.forEach(([ax, az, bx, bz], e) => {
      const L = Math.hypot(bx - ax, bz - az), n = Math.max(2, Math.round(L / 2.5)), gap = r.int(0, n - 1);
      for (let i = 0; i < n; i++) {
        const k = r(); const hh = h * (0.25 + 0.75 * fbm(e * 3.1 + i * 0.4 + x0, z0));
        if (i === gap || k < (o.gone ?? 0.15)) continue;
        const px = lerp(ax, bx, i / n), pz = lerp(az, bz, i / n), qx = lerp(ax, bx, (i + 1) / n), qz = lerp(az, bz, (i + 1) / n);
        const t = 0.25, bx0 = Math.min(px, qx) - t, bx1 = Math.max(px, qx) + t, bz0 = Math.min(pz, qz) - t, bz1 = Math.max(pz, qz) + t;
        if (this.geo) {
          const m = this.set(this.m(px, pz), s);
          if (hh > 3.2 && k > 0.5) { // a window hole
            const mx = (f, g) => [lerp(px, qx, f), lerp(pz, qz, f), lerp(px, qx, g), lerp(pz, qz, g)], B = (f, g, lo, hi) => { const [a, b, c, d] = mx(f, g); m.box(Math.min(a, c) - t, y + lo, Math.min(b, d) - t, Math.max(a, c) + t, y + hi, Math.max(b, d) + t, 'd', 0.7); };
            B(0, 1, -1.5, 1); B(0, 0.25, 1, 2.6); B(0.75, 1, 1, 2.6); B(0, 1, 2.6, hh);
          } else m.box(bx0, y - 1.5, bz0, bx1, y + hh, bz1, 'd', 0.65);
          if (o.ivy !== false && (k * 7.31) % 1 < 0.3 && this.det) { const ry = [Math.PI, Math.PI / 2, 0, -Math.PI / 2][e]; this.ivy((px + qx) / 2 + Math.sin(ry) * 0.3, y + hh, (pz + qz) / 2 + Math.cos(ry) * 0.3, ry, Math.min(hh, 3.5)); }
        }
        if (o.solid !== false) this.solid(bx0, bz0, bx1, bz1, y + hh);
      }
    });
    if (this.geo) {
      const m = this.m((x0 + x1) / 2, (z0 + z1) / 2);
      for (let i = 0; i < 4; i++) { const x = r.range(x0 + 1, x1 - 1), z = r.range(z0 + 1, z1 - 1); this.set(m, ['rubble', '#7a746c']); Nat.lump(m, x, y, z, r.range(1, 2.2), r.range(0.4, 1), r.range(1, 2), i + x0, 8, 5); }
      for (let i = 0; i < 3; i++) { this.set(m, o.beamS || ['wood', '#3a2c22']); const x = r.range(x0 + 1, x1 - 1); m.beam([x, y + h * 0.6, z0], [x + r.range(-2, 2), y + 0.2, lerp(z0, z1, r.range(0.4, 0.9))], 0.25); }
    }
  }
  column(x, z, h, r = 0.4, s = ['stone', '#b0a898'], o = {}) {
    const y = o.y ?? this.y(x, z);
    if (this.geo) { const m = this.set(this.m(x, z), s); m.box(x - r * 1.35, y, z - r * 1.35, x + r * 1.35, y + r * 0.7, z + r * 1.35, 'd'); m.lathe(x, y, z, [[r * 1.25, r * 0.7], [r * 1.05, r], [r, r * 1.2], [r * 0.85, h - r * 1.2], [r * 1.05, h - r], [r * 1.3, h - r * 0.5]], this.det > 1 ? 16 : 8); m.box(x - r * 1.4, y + h - r * 0.5, z - r * 1.4, x + r * 1.4, y + h, z + r * 1.4); }
    this.post(x, z, r * 1.1, y + h);
  }
  // an arch spanning w, in a local frame facing ry
  arch(x, z, w, h, d, ry, s = ['stone', '#999'], t = 0.8, y) {
    y ??= this.y(x, z);
    this.local(x, y, z, ry, (m, set) => {
      set(s); const R = w / 2, sp = h - R;
      m.box(-R - t, 0, -d / 2, -R, sp, d / 2, 'd'); m.box(R, 0, -d / 2, R + t, sp, d / 2, 'd');
      const n = 12;
      for (let i = 0; i < n; i++) {
        const a = Math.PI * i / n, b = Math.PI * (i + 1) / n, P = (q, rr, zz) => [Math.cos(q) * rr, sp + Math.sin(q) * rr, zz];
        m.quad(P(a, R, d / 2), P(a, R + t, d / 2), P(b, R + t, d / 2), P(b, R, d / 2)); m.quad(P(b, R, -d / 2), P(b, R + t, -d / 2), P(a, R + t, -d / 2), P(a, R, -d / 2));
        m.quad(P(a, R, -d / 2), P(a, R, d / 2), P(b, R, d / 2), P(b, R, -d / 2)); m.quad(P(a, R + t, d / 2), P(a, R + t, -d / 2), P(b, R + t, -d / 2), P(b, R + t, d / 2));
      }
    });
    for (const sg of [-1, 1]) { const u = sg * (w / 2 + t / 2); this.obox(x + Math.cos(ry) * u, z - Math.sin(ry) * u, t, d, ry, y + h); }
  }
  container(x, z, ry, col = '#7a4a3a', o = {}) {
    const y = o.y ?? this.y(x, z), L = o.L || 6;
    this.local(x, y, z, ry, (m, set) => { set([o.rusty ? 'corrust' : 'corr', col]).box(-L / 2, 0.05, -1.2, L / 2, 2.55, 1.2); set(['iron', scalec(col, 0.6)]); for (const a of [-1, 1]) for (const b of [-1, 1]) { m.box(a * L / 2 - 0.08, 0, b * 1.2 - 0.08, a * L / 2 + 0.08, 2.6, b * 1.2 + 0.08); } for (const b of [-1, 1]) for (const v of [0, 2.5]) m.box(-L / 2, v, b * 1.2 - 0.06, L / 2, v + 0.12, b * 1.2 + 0.06); });
    if (o.solid !== false && y - this.y(x, z) < 2) this.obox(x, z, L, 2.4, ry, y + 2.6);
  }
  lamppost(x, z, ry = 0, on = true, k = 'lamppost') {
    const y = this.y(x, z); this.prop(k, x, z, ry, { glow: on ? 1 : 0, solid: false }); this.post(x, z, 0.2).cam = false;
    if (on) { const d = k === 'lamppost' ? 1.4 : 0, h = k === 'lamppost' ? 5.2 : 3.3; this.light(x + Math.sin(ry) * d, y + h - 0.3, z + Math.cos(ry) * d, '#ffc888', 1.2, 14, { glow: 2, bake: false });
      if (this.geo) this.beams.push([x + Math.sin(ry) * d, y + h - 0.2, z + Math.cos(ry) * d, 0, -(h - 0.2), 0, h * 0.3, ...lin('#ffc888'), 0.06, 2]); }
  }
  // moving scenery drawn by the view: {kind:'spin'|'slide', ...}
  mover(o, fn) { if (!this.geo) return; const m = new Mesh(256), prev = this.cur; if (this.rec) m.rec = new Recorder(); this.cur = m; fn(m); this.cur = prev; this.movers.push({ ...o, mesh: m }); }

  // ------------------------------------------------------------ finish
  finish() {
    // interiors parked beyond the terrain must not show its horizon
    if (this.land) for (const z of this.zones) { const [x0, z0, x1, z1] = this.land; if (z.x1 < x0 || z.x0 > x1 || z.z1 < z0 || z.z0 > z1) z.apart = true; }
    dress(this);
    if (this.rec) this.survey();
    if (this.geo) bake(this);
    return this;
  }
  survey() {
    const G = this.G, A = G.areas, reach = this.det > 1 ? 45 : 25;
    const near = A.length ? (x, z, r) => A.some(a => rectDist(x, z, a[0], a[1], a[2], a[3]) - r < reach) : null;
    // terrain buries what is sunk in it; a floor only counts where it is level underfoot
    const ground = (x, z) => {
      const c = G.fgrid.get((Math.floor(x / 8) + 4096) * 8192 + Math.floor(z / 8) + 4096);
      if (c) for (let i = c.length - 1; i >= 0; i--) { const f = c[i]; if (!f.axis && x >= f.x0 && x <= f.x1 && z >= f.z0 && z <= f.z1) return f.y; }
      return this.land && x > this.land[0] && x < this.land[2] && z > this.land[1] && z < this.land[3] ? this.drawn(x, z) : -1e4;
    };
    const S = survey(this.rec, { ground, near, budget: this.det > 1 ? 14000 : 3500, q: 4 });
    patina(this, S);
    this.chamfers = chamfer(S, this.det > 1 ? 6000 : 800);
    let count = S.count;
    for (const g of Object.values(this.groups)) if (g.mesh.rec) { const s = survey(g.mesh.rec, { ground, base: count, table: S.table }); chamfer(s, 400); count = s.count; }
    for (const v of this.movers) if (v.mesh.rec) { const s = survey(v.mesh.rec, { base: count, table: S.table }); chamfer(s, 400); count = s.count; }
    this.relief = packTable(S.table); this.rec = null; this.hole = null;
    for (const m of this.chunks.values()) m.rec = null;
    this.albedo = albedoField([...this.chunks.values()]);
  }
}

export function drape(m, x0, x1, y0, y1, z, col, det = 2) {
  m.set(col, MAT.velvet);
  const n = Math.max(4, Math.round((x1 - x0) / (det > 1 ? 0.045 : 0.2))), base = m.n, rows = 3;
  for (let j = 0; j <= rows; j++) for (let i = 0; i <= n; i++) {
    const u = i / n, v = j / rows, ph = u * (x1 - x0) * 34, amp = 0.035 + 0.02 * (1 - v), dz = Math.sin(ph) * amp, sl = Math.cos(ph) * amp * 34, l = Math.hypot(sl, 1);
    m.v(x0 + (x1 - x0) * u, y0 + (y1 - y0) * v, z + dz, -sl / l, 0, 1 / l, (0.65 + 0.35 * (Math.sin(ph) * 0.5 + 0.5)) * (0.75 + 0.25 * v));
  }
  for (let j = 0; j < rows; j++) for (let i = 0; i < n; i++) { const a = base + j * (n + 1) + i; m.idx.push(a, a + 1, a + n + 2, a, a + n + 2, a + n + 1); }
}
export function smoothPath(pts, step = 3) {
  const out = [];
  for (let i = 0; i < pts.length - 1; i++) {
    const p0 = pts[Math.max(0, i - 1)], p1 = pts[i], p2 = pts[i + 1], p3 = pts[Math.min(pts.length - 1, i + 2)], n = Math.max(1, Math.ceil(Math.hypot(p2[0] - p1[0], p2[1] - p1[1]) / step));
    for (let j = 0; j < n; j++) { const t = j / n, f = k => 0.5 * (2 * p1[k] + (p2[k] - p0[k]) * t + (2 * p0[k] - 5 * p1[k] + 4 * p2[k] - p3[k]) * t * t + (3 * p1[k] - p0[k] - 3 * p2[k] + p3[k]) * t * t * t); out.push([f(0), f(1)]); }
  }
  out.push(pts[pts.length - 1]); return out;
}
// distance from a point to a polyline
export function pathDist(pts, x, z) {
  let best = 1e9;
  for (let i = 0; i < pts.length - 1; i++) { const [ax, az] = pts[i], [bx, bz] = pts[i + 1], dx = bx - ax, dz = bz - az, t = clamp(((x - ax) * dx + (z - az) * dz) / (dx * dx + dz * dz || 1), 0, 1); best = Math.min(best, Math.hypot(x - ax - dx * t, z - az - dz * t)); }
  return best;
}
export const rectDist = (x, z, x0, z0, x1, z1) => Math.hypot(Math.max(x0 - x, 0, x - x1), Math.max(z0 - z, 0, z - z1));

// lamp lookup shared by the bake and by actors
export function lampField(lamps) {
  const bins = new Map(), C = 8;
  for (const l of lamps) for (let i = Math.floor((l[0] - l[3]) / C); i <= Math.floor((l[0] + l[3]) / C); i++) for (let j = Math.floor((l[2] - l[3]) / C); j <= Math.floor((l[2] + l[3]) / C); j++) { const k = i * 65536 + j; let b = bins.get(k); if (!b) bins.set(k, b = []); b.push(l); }
  return (x, y, z, nx, ny, nz) => {
    const L = bins.get(Math.floor(x / C) * 65536 + Math.floor(z / C)); if (!L) return 0;
    let s = 0;
    for (const l of L) {
      const dx = l[0] - x, dy = l[1] - y, dz = l[2] - z, d2 = dx * dx + dy * dy + dz * dz, R = l[3];
      if (d2 > R * R) continue;
      const B = l[5]; if (B && (x < B.x0 - 0.7 || x > B.x1 + 0.7 || z < B.z0 - 0.7 || z > B.z1 + 0.7)) continue;
      const d = Math.sqrt(d2) + 1e-4, w = 1 - d2 / (R * R), nd = nx === undefined ? 0.8 : Math.max(0, ((dx * nx + dy * ny + dz * nz) / d) * 0.7 + 0.3);
      s += l[4] * w * w * nd / (1 + d2 * 0.12);
    }
    return s;
  };
}
function bake(B) {
  B.field = lampField(B.lamps);
  if (!B.lamps.length) return;
  for (const m of [...B.chunks.values(), ...Object.values(B.groups).map(g => g.mesh), ...(B.decals ? B.decals.chunks.values() : [])]) {
    if (m.layer === 9 || (m.layer === 2 && !B.decals)) continue;
    for (let i = 0; i < m.n; i++) { const o = i * 24; if (m.layer === 2 && (m.u8[o + 20] === MAT.leaf || m.u8[o + 20] === MAT.card)) continue; const s = B.field(m.f[i * 6], m.f[i * 6 + 1], m.f[i * 6 + 2], m.i8[o + 12] / 127, m.i8[o + 13] / 127, m.i8[o + 14] / 127); if (s) m.i8[o + 15] = Math.min(127, s * 40); }
  }
}
export { fbm, noise, sstep, clamp, lerp, mixc, scalec, rgb, MAT, NEUTRAL, put, card, CARDS, Nat, xf, bounds };
