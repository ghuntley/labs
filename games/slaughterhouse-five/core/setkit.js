// Describes a set as plain data: geometry, colliders, anchors, lights and effects.
// The simulation walks on it and the renderer draws it.
import { MODELS } from './modelmeta.js';
import { rng, clamp, smooth } from './util.js';

export const N = Math.PI, S_ = 0, E = Math.PI / 2, W = -Math.PI / 2; // facings: N looks toward -z
const NOSOLID = new Set(['rug', 'rail', 'candle', 'pendant', 'bulb', 'lamp', 'chandelier', 'clanf', 'hooks', 'door', 'windowframe', 'drapes', 'wallframe', 'eyechart', 'cross', 'frame', 'bricks', 'showerhead', 'curtain', 'bigclock', 'wallpaper', 'mattress', 'blanket', 'carcass', 'snowdrift', 'mine', 'golfflag', 'papers', 'stretcher', 'nest', 'velvet', 'blinds', 'sconce', 'domelight', 'tubelight', 'wallcab', 'towelrail', 'pegs', 'wallshelf', 'noticeboard', 'mirror', 'diploma', 'tools', 'pipes', 'valve', 'acoustic', 'bunting', 'garland', 'wires', 'litter', 'toys', 'sleeping', 'hull', 'hullfloor', 'porthole', 'wallclock', 'barndoor', 'footlight']);

export class SetKit {
  constructor(id) {
    this.id = id; this.r = rng(id);
    this.items = []; this.boxes = []; this.cols = []; this.anchors = {}; this.lights = []; this.fx = []; this.signs = []; this.movers = []; this.crowds = []; this.paths = {}; this.extras = [];
    this.bounds = [-10, -10, 10, 10]; this.ground = null; this.indoor = false; this.look = 'day'; this.over = {}; this.surface = 'stone'; this.cam = {}; this.plats = [];
    this.slots = []; this.amb = 'room'; this.music = 'calm';
  }
  // ---- placement
  p(m, x, z, ry = 0, o = {}) {
    const meta = MODELS[m]; if (!meta) throw new Error(`${this.id}: no model ${m}`);
    const it = { m, x, z, ry, ...o, y: (o.y ?? 0) + (o.abs ? 0 : this.h(x, z)) };
    this.items.push(it);
    if (o.solid ?? (!NOSOLID.has(m) && !(o.y > 0.6))) this.solidFor(it, meta, o.solid);
    return it;
  }
  solidFor(it, meta, k) {
    const s = it.s ?? 1, sx = Array.isArray(s) ? s[0] : s, sy = Array.isArray(s) ? s[1] : s, sz = Array.isArray(s) ? s[2] : s, b = meta.b;
    if ((b[4] - b[1]) * sy < 0.45 && !k) return;
    const f = typeof k === 'number' ? k : 0.85;
    const cx = (b[0] + b[3]) / 2 * sx, cz = (b[2] + b[5]) / 2 * sz, c = Math.cos(it.ry), sn = Math.sin(it.ry);
    this.cols.push({ x: it.x + cx * c + cz * sn, z: it.z - cx * sn + cz * c, hw: (b[3] - b[0]) / 2 * sx * f, hd: (b[5] - b[2]) / 2 * sz * f, c, s: sn, top: it.y + b[4] * sy });
  }
  tree(m, x, z, s = 1, o = {}) { const it = this.p(m, x, z, this.r() * 6.28, { s, solid: false, inst: true, tree: true, ...o }); if (o.solid !== false) this.circ(x, z, 0.35 * s); return it; }
  circ(x, z, r) { this.cols.push({ x, z, r }); }
  wall(x, z, w, d, ry = 0) { this.cols.push({ x, z, hw: w / 2, hd: d / 2, c: Math.cos(ry), s: Math.sin(ry), top: 99 }); }
  box(mat, x, y, z, w, h, d, o = {}) { const b = { mat, x, y, z, w, h, d, ...o }; this.boxes.push(b); if (o.solid ?? (h > 0.5 && y < 1.5)) this.wall(x, z, w, d, o.ry || 0); return b; }
  plat(x, z, w, d, y) { this.plats.push({ x0: x - w / 2, x1: x + w / 2, z0: z - d / 2, z1: z + d / 2, y }); }
  at(name, x, z, ry = 0, o = {}) { this.anchors[name] = { x, z, ry, ...o }; return this.anchors[name]; }
  /** Anchor for an object to examine: stand at (x,z), the thing is at height y. */
  spot(name, x, z, y = 1, o = {}) { return this.at(name, x, z, o.ry || 0, { y, use: true, ...o }); }
  seat(name, m, x, z, ry, o = {}) { if (m) this.p(m, x, z, ry, { solid: o.solid ?? 0.6, ...o }); return this.at(name, x, z, ry, { seat: true, pose: o.pose || 'sit' }); }
  face(name, tx, tz) { const a = this.anchors[name]; a.ry = Math.atan2(tx - a.x, tz - a.z); return a; }
  light(x, y, z, color = '#ffd9a0', i = 6, range = 9, o = {}) { this.lights.push({ x, y, z, color, i, range, ...o }); }
  emit(kind, x, y, z, o = {}) { this.fx.push({ kind, x, y, z, ...o }); }
  sign(text, x, y, z, ry, w, h, o = {}) { this.signs.push({ text, x, y, z, ry, w, h, ...o }); }
  mover(m, path, o = {}) { this.movers.push({ m, path, ...o }); }
  crowd(kind, n, area, o = {}) { this.crowds.push({ kind, n, area, ...o }); }
  extra(kind, x, z, ry, pose = 'idle', o = {}) { this.extras.push({ kind, x, z, ry, pose, ...o }); }
  path(name, pts) { this.paths[name] = pts; return pts; }
  fire(x, y, z, k = 1) { this.emit('flames', x, y - 0.12 * k, z, { w: 0.95 * k, h: 0.8 * k }); this.emit('sparks', x, y + 0.1, z, { rate: 3, spread: 0.15 * k, size: [0.02, 0.01], v: [0, 0.6, 0], life: 0.8, jit: 0.2 }); this.light(x, y + 0.5, z, '#ff8a3a', 9 * k, 10 * Math.max(1, k), { flicker: 1, live: true }); }

  h(x, z) {
    let y = this.ground ? this.ground(x, z) : 0;
    for (const p of this.plats) if (x > p.x0 && x < p.x1 && z > p.z0 && z < p.z1) y = Math.max(y, p.y);
    return y;
  }

  // ---- architecture
  room(w, d, h, { floor = 'floor', wall = 'plaster', ceil = 'ceiling', wains = null, trim = '#d8d0c0', open = '', beams = null, x = 0, z = 0, ...more } = {}) {
    this.indoor = true; this.roomDim = { w, d, h, x, z };
    this.bounds = [x - w / 2 + 0.35, z - d / 2 + 0.35, x + w / 2 - 0.35, z + d / 2 - 0.35];
    this.shell = { w, d, h, x, z, floor, wall, ceil, wains, trim, open, beams, ...more };
    return this;
  }
  /** Position on a wall: side n/s/e/w, t along the wall. Returns [x, z, ry facing inward]. */
  onWall(side, t, inset = 0) {
    const { w, d, x, z } = this.roomDim;
    return { n: [x + t, z - d / 2 + inset, 0], s: [x - t, z + d / 2 - inset, Math.PI], w: [x - w / 2 + inset, z - t, Math.PI / 2], e: [x + w / 2 - inset, z + t, -Math.PI / 2] }[side];
  }
  wp(m, side, t, o = {}) {
    const b = MODELS[m].b, s = o.s ?? 1, depth = o.inset ?? (-b[2] * s + 0.03);
    const [x, z, ry] = this.onWall(side, t, depth); return this.p(m, x, z, ry, o);
  }
  win(side, t, { y = 0.9, s = 1, drapes = null, blinds = false, light = null, i = 5, tint } = {}) {
    const top = this.roomDim.h - 0.12; if (y + 1.9 * s > top) y = Math.max(0.05, top - 1.9 * s);
    this.wp('windowframe', side, t, { y, s, inset: 0.02, solid: false, cast: false, side, ...(tint ? { tint } : {}) });
    if (drapes) {
      const half = (side === 'n' || side === 's' ? this.roomDim.w : this.roomDim.d) / 2 - Math.abs(t) - 0.03;
      this.wp('drapes', side, t, { y: 0, s: [Math.max(s * 0.85, Math.min(s, half / 1.34)), Math.min(this.roomDim.h - 0.2, y + 1.9 * s + 0.22) / 2.7, 1], inset: 0.02, tint: drapes, solid: false, side });
    }
    if (blinds) this.wp('blinds', side, t, { y, s, inset: 0.06, solid: false, side });
    if (light) { const [x, z] = this.onWall(side, t, 1.0); this.light(x, y + 1.2 * s, z, light, i, 9, { win: true, side }); }
  }
  /** An opening in a wall: a vent, an open door, a porthole. */
  hole(side, t, y, w, h, o = {}) {
    const [x, z] = this.onWall(side, t, 0); (this.holes ||= []).push({ side, x, z, y0: y, y1: y + h, w, kind: 'hole', ...o });
  }
  /** A fireplace against a wall, lit or cold. */
  hearth(side, t, lit = true, k = 0.8, m = 'hearthplace', s = 1, o = {}) {
    const it = this.wp(m, side, t, { s, ...o });
    if (lit) { const f = MODELS[m].k.fire; this.fire(it.x + Math.sin(it.ry) * f[2] * s, f[1] * s, it.z + Math.cos(it.ry) * f[2] * s, k); }
    return it;
  }
  /** Something hung on a wall. */
  hangOn(m, side, t, y, o = {}) { const b = MODELS[m].b; return this.wp(m, side, t, { y, inset: -b[2] + 0.01, solid: false, cast: false, side, ...o }); }
  /** A thing standing on furniture. */
  on(m, x, z, y = 0.775, ry = 0, o = {}) { return this.p(m, x, z, ry, { y, solid: false, cast: false, ...o }); }
  /** Telegraph poles with wires strung between them. */
  poles(pts, h = 7.55) {
    pts.forEach(([x, z], i) => {
      const [nx, nz] = pts[i + 1] || pts[i - 1], ry = Math.atan2(nx - x, nz - z);
      this.p('pole', x, z, ry, { solid: false, inst: true }); this.circ(x, z, 0.2);
      if (i + 1 < pts.length) { const y0 = this.h(x, z), y1 = this.h(nx, nz), L = Math.hypot(nx - x, nz - z);
        this.p('wires', (x + nx) / 2, (z + nz) / 2, ry, { y: (y0 + y1) / 2 + h, abs: true, rx: -Math.atan2(y1 - y0, L), s: [1, Math.min(1.2, L / 30), Math.hypot(L, y1 - y0) / 30], solid: false, cast: false, inst: true }); }
    });
  }
  shrub(x, z, s = 1, tint = '#ffffff', cell) { (this.shrubs ||= []).push([x, z, s, tint, cell]); }
  doorway(side, t, name = 'exit', o = {}) {
    this.wp('door', side, t, { inset: 0.05, ...o });
    const [x, z, ry] = this.onWall(side, t, 0.9); this.at(name, x, z, ry);
  }
  hang(x, z, { m = 'pendant', color = '#ffd9a0', i = 7, range = 10, live = false, drop = 0 } = {}) {
    const h = this.roomDim.h; this.p(m, x, z, 0, { y: h - drop - (m === 'lamp' || m === 'chandelier' || m === 'clanf' ? MODELS[m].b[4] : 0), solid: false, cast: false });
    if (drop > 0) this.box('= #1a1a1a 0.5', x, h - drop, z, 0.02, drop, 0.02, { solid: false, cut: 'c' });
    this.light(x, h - drop - (m === 'domelight' || m === 'tubelight' ? 0.4 : 0.9), z, color, i, range, { live });
  }
  table(x, z, ry = 0, seats = [], m = 'wtable', chair = 'wchair') {
    this.p(m, x, z, ry);
    const c = Math.cos(ry), s = Math.sin(ry);
    seats.forEach(([n, ox, oz, pose]) => { const px = x + ox * c + oz * s, pz = z - ox * s + oz * c; this.seat(n, chair, px, pz, Math.atan2(x - px, z - pz), { pose: pose || 'sittable' }); });
  }

  // ---- outdoors
  land(bounds, ground, terrain) { this.bounds = bounds; this.ground = ground; this.terrain = terrain; return this; }
  scatter(n, area, fn, avoid = () => false) {
    let placed = 0;
    for (let i = 0; i < n * 6 && placed < n; i++) { const x = this.r.range(area[0], area[2]), z = this.r.range(area[1], area[3]); if (avoid(x, z)) continue; fn(x, z, placed++); }
  }

  // ---- queries
  blocked(x, z, r = 0.3) {
    const b = this.bounds; if (x < b[0] + r * 0.5 || x > b[2] - r * 0.5 || z < b[1] + r * 0.5 || z > b[3] - r * 0.5) return true;
    for (const c of this.cols) if (hit(c, x, z, r)) return true;
    return false;
  }
  /** Nearest free point to (x,z). */
  free(x, z, r = 0.4) {
    const b = this.bounds; x = clamp(x, b[0] + r, b[2] - r); z = clamp(z, b[1] + r, b[3] - r);
    if (!this.blocked(x, z, r)) return { x, z };
    for (let d = 0.25; d < 12; d += 0.25) for (let i = 0; i < 16; i++) {
      const a = i / 16 * Math.PI * 2, px = x + Math.cos(a) * d, pz = z + Math.sin(a) * d;
      if (!this.blocked(px, pz, r)) return { x: px, z: pz };
    }
    return { x, z };
  }
  finish() {
    const [x0, z0, x1, z1] = this.bounds, cx = (x0 + x1) / 2, cz = (z0 + z1) / 2, w = x1 - x0, d = z1 - z0;
    const def = (n, fx, fz, ry) => { if (!this.anchors[n]) { const f = this.free(x0 + w * fx, z0 + d * fz); this.at(n, f.x, f.z, ry); } };
    def('start', 0.5, 0.85, N); def('mid', 0.5, 0.5, 0); def('far', 0.5, 0.12, 0); def('exit', 0.5, 0.1, N);
    def('a', 0.35, 0.45, 0.6); def('b', 0.65, 0.45, -0.6); def('c', 0.3, 0.65, 1.2); def('d', 0.7, 0.65, -1.2); def('e', 0.5, 0.3, 0); def('f', 0.2, 0.3, 0.8); def('g', 0.8, 0.3, -0.8);
    // well-spread free slots for details and extras
    const r = rng(this.id + 'slots'), cand = [];
    const st = this.anchors.start, reach = this.indoor ? 1e9 : (this.reach || 40);
    for (let i = 0; i < 400; i++) {
      const x = r.range(x0 + 0.4, x1 - 0.4), z = r.range(z0 + 0.4, z1 - 0.4);
      if (Math.hypot(x - cx, z - cz) > reach && Math.hypot(x - st.x, z - st.z) > reach) continue;
      if (!this.blocked(x, z, 0.55)) cand.push({ x, z });
    }
    const taken = Object.values(this.anchors).map(a => ({ x: a.x, z: a.z }));
    const md = cand.map(c => Math.min(...taken.map(t => Math.hypot(t.x - c.x, t.z - c.z))));
    while (this.slots.length < 28 && cand.length) {
      let bi = 0; for (let i = 1; i < cand.length; i++) if (md[i] > md[bi]) bi = i;
      const c = cand[bi]; if (md[bi] < 0.7) break;
      this.slots.push({ x: c.x, z: c.z, ry: Math.atan2(cx - c.x, cz - c.z) });
      for (let i = 0; i < cand.length; i++) md[i] = Math.min(md[i], Math.hypot(cand[i].x - c.x, cand[i].z - c.z));
    }
    if (!this.slots.length) this.slots.push({ ...this.anchors.mid });
    // interleave so the first few are near the start
    this.slots.sort((a, b) => Math.hypot(a.x - st.x, a.z - st.z) - Math.hypot(b.x - st.x, b.z - st.z));
    return this;
  }
}

export function hit(c, x, z, r) {
  const dx = x - c.x, dz = z - c.z;
  if (c.r !== undefined) return dx * dx + dz * dz < (c.r + r) ** 2;
  const lx = dx * c.c - dz * c.s, lz = dx * c.s + dz * c.c;
  const qx = Math.max(Math.abs(lx) - c.hw, 0), qz = Math.max(Math.abs(lz) - c.hd, 0);
  return qx * qx + qz * qz < r * r;
}

/** Push a circle out of every collider. */
export function collide(set, p, r) {
  for (let it = 0; it < 2; it++) for (const c of set.cols) {
    const dx = p.x - c.x, dz = p.z - c.z;
    if (c.r !== undefined) { const d = Math.hypot(dx, dz), m = c.r + r; if (d < m && d > 1e-6) { p.x = c.x + dx / d * m; p.z = c.z + dz / d * m; } continue; }
    if (Math.abs(dx) > c.hw + c.hd + r || Math.abs(dz) > c.hw + c.hd + r) continue;
    let lx = dx * c.c - dz * c.s, lz = dx * c.s + dz * c.c;
    const qx = clamp(lx, -c.hw, c.hw), qz = clamp(lz, -c.hd, c.hd), ex = lx - qx, ez = lz - qz, d = Math.hypot(ex, ez);
    if (d >= r) continue;
    if (d > 1e-6) { lx = qx + ex / d * r; lz = qz + ez / d * r; }
    else if (c.hw - Math.abs(lx) < c.hd - Math.abs(lz)) lx = Math.sign(lx || 1) * (c.hw + r); else lz = Math.sign(lz || 1) * (c.hd + r);
    p.x = c.x + lx * c.c + lz * c.s; p.z = c.z - lx * c.s + lz * c.c;
  }
  const b = set.bounds; p.x = clamp(p.x, b[0], b[2]); p.z = clamp(p.z, b[1], b[3]);
  return p;
}

/** Grid A* over a set, built lazily. */
export function navGrid(set) {
  if (set.nav) return set.nav;
  const [x0, z0, x1, z1] = set.bounds, cs = Math.max(0.4, Math.max(x1 - x0, z1 - z0) / 160);
  const nx = Math.ceil((x1 - x0) / cs) + 1, nz = Math.ceil((z1 - z0) / cs) + 1, g = new Uint8Array(nx * nz);
  for (const c of set.cols) {
    const R = (c.r ?? Math.hypot(c.hw, c.hd)) + 0.3;
    for (let j = Math.max(0, Math.floor((c.z - R - z0) / cs)); j <= Math.min(nz - 1, Math.ceil((c.z + R - z0) / cs)); j++)
      for (let i = Math.max(0, Math.floor((c.x - R - x0) / cs)); i <= Math.min(nx - 1, Math.ceil((c.x + R - x0) / cs)); i++)
        if (hit(c, x0 + i * cs, z0 + j * cs, 0.28)) g[j * nx + i] = 1;
  }
  return (set.nav = { g, nx, nz, cs, x0, z0 });
}
export function clearLine(set, ax, az, bx, bz, r = 0.3) {
  const n = Math.ceil(Math.hypot(bx - ax, bz - az) / 0.3);
  for (let i = 1; i < n; i++) { const x = ax + (bx - ax) * i / n, z = az + (bz - az) * i / n; for (const c of set.cols) if (hit(c, x, z, r)) return false; }
  return true;
}
export function findPath(set, ax, az, bx, bz) {
  if (clearLine(set, ax, az, bx, bz)) return [[bx, bz]];
  const { g, nx, nz, cs, x0, z0 } = navGrid(set);
  const cell = (x, z) => {
    const ci = clamp(Math.round((x - x0) / cs), 0, nx - 1), cj = clamp(Math.round((z - z0) / cs), 0, nz - 1);
    for (let r = 0; r < 12; r++) for (let j = -r; j <= r; j++) for (let i = -r; i <= r; i++) {
      if (Math.max(Math.abs(i), Math.abs(j)) !== r) continue; const a = ci + i, b = cj + j;
      if (a >= 0 && b >= 0 && a < nx && b < nz && !g[b * nx + a]) return b * nx + a;
    }
    return cj * nx + ci;
  };
  const s = cell(ax, az), t = cell(bx, bz), G = new Float32Array(nx * nz).fill(1e9), from = new Int32Array(nx * nz).fill(-1);
  const heap = [[0, s]]; G[s] = 0;
  const push = (f, i) => { heap.push([f, i]); let k = heap.length - 1; while (k) { const p = (k - 1) >> 1; if (heap[p][0] <= heap[k][0]) break; [heap[p], heap[k]] = [heap[k], heap[p]]; k = p; } };
  const pop = () => { const top = heap[0], l = heap.pop(); if (heap.length) { heap[0] = l; let k = 0; for (;;) { let m = k; const a = 2 * k + 1, b = a + 1; if (a < heap.length && heap[a][0] < heap[m][0]) m = a; if (b < heap.length && heap[b][0] < heap[m][0]) m = b; if (m === k) break; [heap[m], heap[k]] = [heap[k], heap[m]]; k = m; } } return top[1]; };
  const ti = t % nx, tj = (t / nx) | 0; let found = false, steps = 0;
  while (heap.length && steps++ < 30000) {
    const c = pop(); if (c === t) { found = true; break; }
    const ci = c % nx, cj = (c / nx) | 0;
    for (let dj = -1; dj <= 1; dj++) for (let di = -1; di <= 1; di++) {
      if (!di && !dj) continue; const a = ci + di, b = cj + dj; if (a < 0 || b < 0 || a >= nx || b >= nz) continue;
      const n = b * nx + a; if (g[n] || (di && dj && (g[cj * nx + a] || g[b * nx + ci]))) continue;
      const ng = G[c] + (di && dj ? 1.414 : 1);
      if (ng < G[n]) { G[n] = ng; from[n] = c; push(ng + Math.hypot(a - ti, b - tj), n); }
    }
  }
  if (!found) return null;
  const pts = []; for (let c = t; c !== s && c >= 0; c = from[c]) pts.push([x0 + (c % nx) * cs, z0 + ((c / nx) | 0) * cs]);
  pts.reverse(); pts.push([bx, bz]);
  // string pulling
  const out = []; let cx = ax, cz = az, i = 0;
  while (i < pts.length) { let j = pts.length - 1; while (j > i && !clearLine(set, cx, cz, pts[j][0], pts[j][1], 0.25)) j--; out.push(pts[j]); [cx, cz] = pts[j]; i = j + 1; }
  return out;
}

export const flatten = (fn, x0, z0, x1, z1, fall = 10, y = 0) => (x, z) => {
  const d = Math.max(x0 - x, x - x1, z0 - z, z - z1, 0); return y + (fn(x, z) - y) * smooth(d / fall);
};
