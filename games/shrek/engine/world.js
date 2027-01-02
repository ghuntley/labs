// Collision and navigation.
// Colliders: { box: [cx, cy, cz, sx, sy, sz], yaw } | { min, max } | { cyl: [x, y0, z, r, h] }
//            { ramp: [cx, y0, cz, sx, rise, sz], yaw }  rising toward local +Z
// Flags: surface, tag, id, off, ghost (blocks bodies only), pass (bodies pass, camera blocked), nocam.
import { clamp, mix, toSegment } from './math.js';
import { terrainOf } from './terrain.js';

export function collider(c) {
  let o;
  if (c.box) { const [x, y, z, sx, sy, sz] = c.box; o = { k: 'box', x, z, y0: y - sy / 2, y1: y + sy / 2, hx: sx / 2, hz: sz / 2 }; }
  else if (c.min) o = { k: 'box', x: (c.min[0] + c.max[0]) / 2, z: (c.min[2] + c.max[2]) / 2, y0: c.min[1], y1: c.max[1], hx: (c.max[0] - c.min[0]) / 2, hz: (c.max[2] - c.min[2]) / 2 };
  else if (c.cyl) { const [x, y, z, r, h] = c.cyl; o = { k: 'cyl', x, z, y0: y, y1: y + h, r, hx: r, hz: r }; }
  else if (c.ramp) { const [x, y, z, sx, rise, sz] = c.ramp; o = { k: 'ramp', x, z, y0: y, y1: y + rise, hx: sx / 2, hz: sz / 2 }; }
  else throw new Error('unknown collider ' + JSON.stringify(c));
  o.yaw = c.yaw || 0; o.c = Math.cos(o.yaw); o.s = Math.sin(o.yaw);
  o.reach = o.k === 'cyl' ? o.r : Math.hypot(o.hx, o.hz);
  Object.assign(o, { surface: c.surface || 'stone', tag: c.tag || '', id: c.id || '', off: !!c.off, solid: !c.pass, cam: !c.ghost && !c.nocam, src: c });
  return o;
}
const toL = (o, x, z) => [(x - o.x) * o.c - (z - o.z) * o.s, (x - o.x) * o.s + (z - o.z) * o.c];
const toW = (o, x, z) => [x * o.c + z * o.s, -x * o.s + z * o.c];
const top = (o, lz) => (o.k === 'ramp' ? o.y0 + (o.y1 - o.y0) * clamp((lz + o.hz) / (2 * o.hz)) : o.y1);
const CELL = 10;

export class World {
  constructor(def = {}) {
    this.def = def;
    this.bounds = def.bounds || [-60, -20, -60, 60, 60, 60];
    this.terrain = terrainOf(def.terrain);
    this.floor = def.floor === undefined ? (this.terrain ? null : 0) : def.floor;
    this.surface = def.surface || 'grass';
    this.killY = def.killY ?? this.bounds[1] - 15;
    this.water = def.water || [];
    this.list = []; this.cells = new Map(); this.wide = []; this.grove = new Map();
    for (const c of def.colliders || []) this.add(c);
  }
  keys(o, fn) { for (let i = Math.floor((o.x - o.reach) / CELL); i <= Math.floor((o.x + o.reach) / CELL); i++) for (let j = Math.floor((o.z - o.reach) / CELL); j <= Math.floor((o.z + o.reach) / CELL); j++) fn(i * 65536 + j); }
  add(c) { const o = collider(c); this.list.push(o); if (o.reach > 50) this.wide.push(o); else this.keys(o, k => { if (!this.cells.has(k)) this.cells.set(k, []); this.cells.get(k).push(o); }); return o; }
  remove(o) { if (!o) return; o.off = true; const drop = a => { const i = a.indexOf(o); if (i >= 0) a.splice(i, 1); }; drop(this.list); drop(this.wide); this.keys(o, k => this.cells.has(k) && drop(this.cells.get(k))); }
  toggle(id, on) { for (const o of this.list) if (o.id === id || o.tag === id) o.off = !on; }
  near(x, z, r) {
    const out = new Set(this.wide);
    for (let i = Math.floor((x - r) / CELL); i <= Math.floor((x + r) / CELL); i++) for (let j = Math.floor((z - r) / CELL); j <= Math.floor((z + r) / CELL); j++) for (const o of this.cells.get(i * 65536 + j) || []) out.add(o);
    return [...out].filter(o => !o.off);
  }
  base(x, z) { return this.terrain ? this.terrain.height(x, z) : this.floor; }
  // Highest footing at or below y + step: { y, surface, col } or null.
  ground(x, y, z, step = 0.45) {
    let best = null;
    if (this.terrain) best = { y: this.terrain.height(x, z), surface: null, col: null };
    else if (this.floor !== null && this.floor <= y + step) best = { y: this.floor, surface: this.surface, col: null };
    for (const o of this.near(x, z, 0.1)) {
      if (!o.solid) continue;
      const [lx, lz] = toL(o, x, z);
      if (o.k === 'cyl' ? Math.hypot(lx, lz) > o.r + 0.1 : Math.abs(lx) > o.hx + 0.1 || Math.abs(lz) > o.hz + 0.1) continue;
      const t = top(o, lz);
      if (t <= y + step && (!best || t > best.y)) best = { y: t, surface: o.surface, col: o };
    }
    if (best && best.surface === null) best.surface = this.terrain.surface(x, z);
    return best;
  }
  // Ground height for placing things: the terrain or floor, ignoring nothing below `from`.
  heightAt(x, z, from = 1e4) { return this.ground(x, from, z)?.y ?? this.base(x, z) ?? 0; }
  // Water surface over (x, z), or null. water: [{ y, area | disc | ellipse | poly } | { path, width }]
  waterAt(x, z) {
    for (const w of this.water) {
      if (w.kind === 'waterfall') continue;
      if (w.path) {
        const half = (w.width || 4) / 2;
        for (let i = 1; i < w.path.length; i++) {
          const a = w.path[i - 1], b = w.path[i], s = toSegment(x, z, a, b); if (s.d > half) continue;
          return { ...w, y: a.length === 3 ? mix(a[1], b[1], s.t) : w.y ?? (this.base(x, z) ?? 0) + (w.lift ?? 0.15) };
        }
        continue;
      }
      if (w.area && (x < w.area[0] || z < w.area[1] || x > w.area[2] || z > w.area[3])) continue;
      const c = w.disc || w.circle; if (c && Math.hypot(x - c[0], z - c[1]) > c[2]) continue;
      if (w.ellipse && Math.hypot((x - w.ellipse[0]) / w.ellipse[2], (z - w.ellipse[1]) / w.ellipse[3]) > 1) continue;
      if (w.poly) { let inside = false; const P = w.poly; for (let i = 0, j = P.length - 1; i < P.length; j = i++) { const [xi, zi] = [P[i][0], P[i].at(-1)], [xj, zj] = [P[j][0], P[j].at(-1)]; if ((zi > z) !== (zj > z) && x < (xj - xi) * (z - zi) / (zj - zi) + xi) inside = !inside; } if (!inside) continue; }
      return w;
    }
    return null;
  }
  // Push a body out of walls. Mutates p. Returns true on contact.
  push(p, r = 0.3, h = 1.8, step = 0.45) {
    let hit = false;
    for (let n = 0; n < 2; n++) for (const o of this.near(p[0], p[2], r)) {
      if (!o.solid || o.y0 >= p[1] + h) continue;
      const [lx, lz] = toL(o, p[0], p[2]);
      if (top(o, lz) <= p[1] + step + (o.k === 'ramp' ? 0.25 : 0)) continue;
      let nx, nz, depth;
      if (o.k === 'cyl') { const l = Math.hypot(lx, lz); depth = o.r + r - l; if (depth <= 0) continue; nx = l > 1e-6 ? lx / l : 1; nz = l > 1e-6 ? lz / l : 0; }
      else {
        const dx = lx - clamp(lx, -o.hx, o.hx), dz = lz - clamp(lz, -o.hz, o.hz), l = Math.hypot(dx, dz);
        if (l > 1e-6) { depth = r - l; if (depth <= 0) continue; nx = dx / l; nz = dz / l; }
        else if (o.hx - Math.abs(lx) < o.hz - Math.abs(lz)) { nx = Math.sign(lx) || 1; nz = 0; depth = o.hx - Math.abs(lx) + r; }
        else { nx = 0; nz = Math.sign(lz) || 1; depth = o.hz - Math.abs(lz) + r; }
      }
      const [wx, wz] = toW(o, nx, nz); p[0] += wx * depth; p[2] += wz * depth; hit = true;
    }
    return hit;
  }
  // First hit along a unit direction: { t, pos, surface } or null.
  ray(o, d, max = 100, forCam = false) {
    let best = max, hit = null;
    if (!this.terrain && this.floor !== null && d[1] < -1e-6 && o[1] >= this.floor) { const t = (this.floor - o[1]) / d[1]; if (t < best) { best = t; hit = { t, surface: this.surface }; } }
    const list = max < 30 ? this.near(o[0] + d[0] * max / 2, o[2] + d[2] * max / 2, max / 2) : this.list;
    for (const c of list) {
      if (c.off || (forCam ? !c.cam : !c.solid)) continue;
      const [ox, oz] = toL(c, o[0], o[2]), [dx, dz] = toW({ c: c.c, s: -c.s }, d[0], d[2]);
      let t0 = 0, t1 = best;
      if (c.k === 'cyl') {
        const a = dx * dx + dz * dz, b = ox * dx + oz * dz, q = ox * ox + oz * oz - c.r * c.r;
        if (a > 1e-9) { const disc = b * b - a * q; if (disc < 0) continue; const s = Math.sqrt(disc); t0 = Math.max(t0, (-b - s) / a); t1 = Math.min(t1, (-b + s) / a); } else if (q > 0) continue;
        if (!slab(o[1], d[1], c.y0, c.y1)) continue;
      } else if (!slab(ox, dx, -c.hx, c.hx) || !slab(o[1], d[1], c.y0, c.y1) || !slab(oz, dz, -c.hz, c.hz)) continue;
      function slab(p, v, lo, hi) { if (Math.abs(v) < 1e-9) return p >= lo && p <= hi; let a = (lo - p) / v, b = (hi - p) / v; if (a > b) [a, b] = [b, a]; if (a > t0) t0 = a; if (b < t1) t1 = b; return t0 <= t1; }
      if (t0 > t1 || t0 <= 0) continue;
      if (c.k === 'ramp') { let t = t0, found = false; for (let i = 0; i <= 10; i++, t += (t1 - t0) / 10) if (o[1] + d[1] * t <= top(c, oz + dz * t) + 1e-3) { found = true; break; } if (!found) continue; t0 = t; }
      if (t0 < best) { best = t0; hit = { t: t0, surface: c.surface, col: c }; }
    }
    if (this.terrain) {
      const n = Math.min(80, Math.ceil(best / 0.5));
      for (let i = 1; i <= n; i++) { const t = best * i / n; if (o[1] + d[1] * t < this.terrain.height(o[0] + d[0] * t, o[2] + d[2] * t)) { best = t; hit = { t, surface: this.terrain.def.surface || 'grass' }; break; } }
    }
    if (hit) hit.pos = [o[0] + d[0] * hit.t, o[1] + d[1] * hit.t, o[2] + d[2] * hit.t];
    return hit;
  }
  // Things that only matter when choosing where to put a camera: trunks and boulders drawn by the view.
  // list of [x, y0, z, r, h].
  screen(list) {
    this.grove = new Map();
    for (const [x, y0, z, r, h] of list) {
      const o = { x, z, y0, y1: y0 + h, r };
      for (let i = Math.floor((x - r) / CELL); i <= Math.floor((x + r) / CELL); i++) for (let j = Math.floor((z - r) / CELL); j <= Math.floor((z + r) / CELL); j++) { const k = i * 65536 + j; if (!this.grove.has(k)) this.grove.set(k, []); this.grove.get(k).push(o); }
    }
  }
  // How much furniture, trunks and rocks stand between a subject and a lens, 0..1. Walls are left to ray().
  // Whatever the subject sits in or on doesn't count.
  veiled(a, b) {
    const dx = b[0] - a[0], dy = b[1] - a[1], dz = b[2] - a[2], l = Math.hypot(dx, dz); if (l < 0.2) return 0;
    let worst = 0;
    if (this.sight) {
      // Three rays, so a thin post counts for less than a wall.
      const sx = -dz / l * 0.25, sz = dx / l * 0.25; let n = 0;
      for (const k of [0, 1, -1]) if (this.sight.hit([a[0] + sx * k, a[1], a[2] + sz * k], [b[0] + sx * k, b[1], b[2] + sz * k]) >= 0) n += k ? 0.3 : 0.5;
      worst = Math.min(1, n);
    }
    const weigh = (t, r) => { const w = clamp(0.45 + r * 0.8) * (t > 0.6 ? 1 : 0.8); if (w > worst) worst = w; };
    const mx = a[0] + dx / 2, mz = a[2] + dz / 2;
    if (!this.sight) for (const o of this.near(mx, mz, l / 2)) {
      if (o.cam || !o.solid || o.k === 'ramp' || o.y1 - o.y0 < 0.45 || Math.min(o.hx, o.hz) < 0.2 || o.src.see) continue;
      const [ax, az] = toL(o, a[0], a[2]), [bx, bz] = toL(o, b[0], b[2]);
      const inside = (x, z, m) => (o.k === 'cyl' ? Math.hypot(x, z) < o.r + m : Math.abs(x) < o.hx + m && Math.abs(z) < o.hz + m);
      if (inside(ax, az, 0.15)) continue;
      const n = Math.max(4, Math.ceil(l / 0.2));
      for (let i = 1; i <= n; i++) { const t = i / n, y = a[1] + dy * t; if (y > o.y0 && y < o.y1 - 0.05 && inside(ax + (bx - ax) * t, az + (bz - az) * t, i === n ? 0.25 : 0)) { weigh(t, Math.min(o.hx, o.hz) + 0.3); break; } }
    }
    if (this.grove.size) {
      const seen = new Set();
      for (let i = Math.floor((mx - l / 2) / CELL); i <= Math.floor((mx + l / 2) / CELL); i++) for (let j = Math.floor((mz - l / 2) / CELL); j <= Math.floor((mz + l / 2) / CELL); j++) for (const o of this.grove.get(i * 65536 + j) || []) {
        if (seen.has(o)) continue; seen.add(o);
        const t = clamp(((o.x - a[0]) * dx + (o.z - a[2]) * dz) / (l * l)), d = Math.hypot(a[0] + dx * t - o.x, a[2] + dz * t - o.z), y = a[1] + dy * t;
        if (d < o.r + 0.15 && y > o.y0 - 0.5 && y < o.y1 && Math.hypot(a[0] - o.x, a[2] - o.z) > o.r) weigh(t, o.r);
      }
    }
    return worst;
  }
  clear(a, b, forCam = false) { const d = [b[0] - a[0], b[1] - a[1], b[2] - a[2]], l = Math.hypot(...d); return l < 1e-6 || !this.ray(a, d.map(v => v / l), l, forCam); }
  walkable(a, b, r) {
    const n = Math.ceil(Math.hypot(b[0] - a[0], b[2] - a[2]) / 0.4); let y = a[1];
    for (let i = 1; i <= n; i++) { const x = a[0] + (b[0] - a[0]) * i / n, z = a[2] + (b[2] - a[2]) * i / n, g = this.ground(x, y, z, 0.5); if (!g || g.y < y - 1.5 || this.push([x, g.y, z], r * 0.85)) return false; y = g.y; }
    return true;
  }
  // Is there footing all the way, ignoring walls?
  crossable(a, b) {
    if (this.push([...b], 0.25)) return false;
    const n = Math.ceil(Math.hypot(b[0] - a[0], b[2] - a[2]) / 1); let y = a[1];
    for (let i = 1; i <= n; i++) { const g = this.ground(mix(a[0], b[0], i / n), y, mix(a[2], b[2], i / n), 1); if (!g || g.y < y - 1.5) return false; y = g.y; }
    return true;
  }
  // A* on a half-metre lattice. Falls back to a straight line.
  route(a, b, r = 0.3) {
    r = Math.min(r, 0.6);
    if (!this.list.length || this.walkable(a, b, r)) return [[...b]];
    const S = 0.5, gi = Math.round((b[0] - a[0]) / S), gj = Math.round((b[2] - a[2]) / S), key = (i, j) => i * 100000 + j;
    const start = { i: 0, j: 0, y: a[1], g: 0, f: 0, h: Infinity }, open = [start], seen = new Map([[0, start]]);
    let end = start;
    for (let n = 0; open.length && n < 3000; n++) {
      let bi = 0; for (let k = 1; k < open.length; k++) if (open[k].f < open[bi].f) bi = k;
      const cur = open[bi]; open[bi] = open[open.length - 1]; open.pop();
      if (Math.abs(cur.i - gi) + Math.abs(cur.j - gj) <= 1) { end = cur; break; }
      for (let di = -1; di <= 1; di++) for (let dj = -1; dj <= 1; dj++) {
        const i = cur.i + di, j = cur.j + dj, k = key(i, j); if ((!di && !dj) || seen.has(k)) continue;
        const x = a[0] + i * S, z = a[2] + j * S, g = this.ground(x, cur.y, z, 0.5);
        if (!g || g.y < cur.y - 1.2 || this.push([x, g.y, z], r * 0.85)) { seen.set(k, null); continue; }
        const cost = cur.g + Math.hypot(di, dj), h = Math.hypot(gi - i, gj - j), node = { i, j, y: g.y, g: cost, h, f: cost + h * 1.3, up: cur };
        seen.set(k, node); open.push(node); if (h < end.h) end = node;
      }
    }
    const pts = []; for (let c = end; c.up; c = c.up) pts.unshift([a[0] + c.i * S, c.y, a[2] + c.j * S]);
    if (!pts.length) return [[...b]];
    if (Math.abs(end.i - gi) + Math.abs(end.j - gj) <= 1) pts.push([...b]);
    const out = []; let from = a;
    for (let k = 0; k < pts.length;) { let m = Math.min(pts.length - 1, k + 20); while (m > k && !this.walkable(from, pts[m], r)) m--; out.push(from = pts[m]); k = m + 1; }
    return out;
  }
}
