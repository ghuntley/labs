// Layout builder shared by simulation and scenery. Pure data, no rendering.
// Models face +z at rotation 0. Yaw is atan2(dx, dz).
import { rng, hashStr, fbm, clamp, smooth, lerp } from './util.js';

// Collision footprints: radius, or [half width, half depth].
export const SOLID = {
  pod: [0.65, 0.45], podshut: [0.65, 0.45], table: 1.2, console: [0.95, 0.35], rack: [0.6, 0.42], galley: [1.35, 0.38], medbed: [0.5, 1.05], biobench: [1.25, 0.42], tank: 0.5,
  tent: 1.4, tent2: 1.4, fab: [2.5, 1.0], lockers: [1, 0.3], machine: [1.1, 0.6], crate: [0.5, 0.36], keypad: 0.2, strut: 0.35, cage: [1.65, 1.65], gun: 0.9,
  sofa: [1.05, 0.45], loungechair: [0.45, 0.45], armchair: [0.42, 0.42], coffeetable: [0.6, 0.3], sideboard: [1.2, 0.28], dining: [0.85, 0.48], sidetable: [0.25, 0.22], floorlamp: 0.15,
  kitchen: [1.5, 0.33], fridge: [0.4, 0.35], bin: 0.17, shelf: [0.8, 0.18], desk: [0.8, 0.38], houseplant: 0.25, bed: [0.9, 1.05], wardbed: [0.5, 1.1], wardfull: [0.5, 1.1], visitor: 0.25,
  bar: [2.6, 0.45], hightable: 0.4, divan: [0.4, 1], celltable: [0.7, 0.4], swings: [2, 0.6], climber: 2.3, slide: [0.7, 1.2], fence: [1.5, 0.08], bench: [0.9, 0.25], boulder: 1.1,
  tree: 0.4, tree2: 0.4, school: [15, 6], heaven: [20, 8], streetlamp: 0.15, planter: [1.5, 0.6], kiosk: [0.7, 0.2], car: [1, 2.3], barrier: [0.8, 0.3],
};

export class Layout {
  constructor(id, look) {
    this.id = id; this.lookName = look; this.seed = hashStr(id); this.r = rng(this.seed);
    this.items = []; this.solids = []; this.rooms = []; this.walls = []; this.lights = []; this.emitters = []; this.extras = []; this.marks = {}; this.cams = {}; this.crowd = [];
    this.height = () => 0; this.bounds = { x0: -20, x1: 20, z0: -20, z1: 20 };
    this.indoor = false; this.speed = 1; this.reach = 2.2; this.surface = 'grass'; this.amb = null; this.views = {}; this.decals = []; this.clutter = [];
  }
  // o: number (yaw) or { y, dy, s, ry, rx, rz, tint, solid, many, shadow, tag }
  put(m, x, z, o = {}) {
    if (typeof o === 'number') o = { ry: o };
    const s = o.s ?? 1, ry = o.ry ?? 0, y = (o.y ?? this.height(x, z)) + (o.dy || 0);
    const it = { m, x, y, z, ry, s, tint: o.tint, many: o.many, shadow: o.shadow, rx: o.rx, rz: o.rz, tag: o.tag };
    if (o.q) it.q = o.q;
    this.items.push(it);
    const sol = o.solid === undefined ? SOLID[m] : o.solid;
    if (sol && !o.dy) { const b = this.solid(x, z, sol, s, ry); if (o.tag) b.tag = o.tag; if (o.cam) b.cam = true; }
    return it;
  }
  solid(x, z, sol, s = 1, ry = 0) {
    const o = typeof sol === 'number' ? { x, z, r: sol * s } : { x, z, hw: sol[0] * s, hd: sol[1] * s, c: Math.cos(ry), s: Math.sin(ry) };
    this.solids.push(o); return o;
  }
  box(mat, x, y, z, w, h, d, o = {}) {
    this.items.push({ prim: 'box', m: mat, x, y: y + h / 2, z, w, h, d, ry: o.ry || 0, rx: o.rx, rz: o.rz, tint: o.tint, tile: o.tile, tag: o.tag, cast: o.cast, q: o.q });
    if (o.solid) { const b = this.solid(x, z, [w / 2, d / 2], 1, o.ry || 0); b.tag = o.tag; b.cam = o.cam; return b; }
  }
  cyl(mat, x, y, z, r, h, o = {}) {
    this.items.push({ prim: 'cyl', m: mat, x, y: y + h / 2, z, r, r2: o.r2 ?? r, h, n: o.n || 32, ry: o.ry || 0, rx: o.rx, rz: o.rz, tint: o.tint, tile: o.tile, open: o.open, out: o.out, arc: o.arc, arc0: o.arc0, tag: o.tag, cast: o.cast });
    if (o.solid) this.solid(x, z, r);
  }
  ball(mat, x, y, z, r, o = {}) { this.items.push({ prim: 'ball', m: mat, x, y, z, r, sx: o.sx ?? 1, sy: o.sy ?? 1, sz: o.sz ?? 1, tint: o.tint, half: o.half, inside: o.inside, bump: o.bump, tag: o.tag }); }
  light(x, y, z, color = 0xffb060, i = 12, range = 12, o = {}) { const l = { x, y, z, color, i, range, ...(o === true ? { flicker: true } : o) }; this.lights.push(l); return l; }
  emit(kind, x, y, z, s = 1, color) { this.emitters.push({ kind, x, y, z, s, color }); }
  fire(x, y, z, s = 1, i = 14) { this.emit('fire', x, y, z, s); this.light(x, y + 0.7 * s, z, 0xff8030, i * s, 10 + 6 * s, true); }
  extra(k, o) { this.extras.push({ k, ...o }); return o; }
  shaft(x, y, z, tx, ty, tz, r, color = 0xffe0b0, a = 0.12) { this.extra('shaft', { x, y, z, tx, ty, tz, r, color, a }); }

  // A named place. `face` is a yaw or a point [x, z] to look at.
  mark(name, x, z, face, o = {}) {
    const yaw = Array.isArray(face) ? Math.atan2(face[0] - x, face[1] - z) : face;
    this.marks[name] = { x, z, yaw, ...o }; return this.marks[name];
  }
  cam(name, pos, at, fov = 50, tall) { this.cams[name] = { pos, at, fov, tall: tall && { pos: tall[0], at: tall[1], fov: tall[2] || 70 } }; }
  // Something the eye is drawn to.
  view(name, x, y, z) { this.views[name] = { x, y, z }; }
  // A mark laid on a surface. n faces out of it.
  decal(k, x, y, z, size, a = 0.8, n = [0, 1, 0], spin = 0) { this.decals.push({ k, x, y, z, n, up: Math.abs(n[1]) > 0.9 ? [0, 0, -1] : [0, 1, 0], size, a, spin }); }
  // A small thing that does not block the way.
  litter(m, x, z, ry = 0, y) { this.clutter.push({ m, x, y: y ?? this.height(x, z), z, ry, s: 1 }); }
  area(x0, x1, z0, z1) { this.bounds = { x0, x1, z0, z1 }; return this; }
  person(model, x, z, yaw, o = {}) { this.crowd.push({ model, x, z, yaw, ...o }); }

  // Chair with a seat mark on it.
  seat(name, model, x, z, face, o = {}) {
    const yaw = Array.isArray(face) ? Math.atan2(face[0] - x, face[1] - z) : face;
    if (model) this.put(model, x, z, { ry: yaw, tag: o.tag, y: o.y, solid: false });
    return this.mark(name, x, z, yaw, { seat: o.seat ?? 0.46, y: o.y });
  }

  near(x, z, pad) {
    for (const k in this.marks) { const m = this.marks[k]; if (Math.hypot(x - m.x, z - m.z) < pad) return true; }
    return false;
  }
  scatter(models, n, [x0, x1, z0, z1], o = {}) {
    const r = this.r, list = [].concat(models), b = this.bounds; let placed = 0;
    for (let i = 0; i < n * 5 && placed < n; i++) {
      const x = r.range(x0, x1), z = r.range(z0, z1), m = r.pick(list), s = r.range(o.s0 ?? 0.8, o.s1 ?? 1.25), ry = r() * 6.283, v = 0.85 + r() * 0.3;
      if (o.skip?.(x, z)) continue;
      const inside = x > b.x0 - 1 && x < b.x1 + 1 && z > b.z0 - 1 && z < b.z1 + 1;
      if (inside && SOLID[m] && (this.near(x, z, o.pad ?? 3) || this.blocked(x, z, 1))) continue;
      this.put(m, x, z, { s, ry, many: true, dy: o.dy ?? -0.05, tint: o.tint ?? [v, v, v], shadow: o.shadow, solid: false });
      if (inside && !o.ghost && SOLID[m]) this.solid(x, z, SOLID[m], s, ry);
      placed++;
    }
  }

  // Rolling ground that stays gentle inside the walkable area.
  land(o = {}) {
    const { amp = 10, freq = 0.01, flat = 25, rim = 0, rimAt = 60, bumps = 0.3, fn } = o, sd = this.seed % 1000;
    const b = this.bounds, cx = (b.x0 + b.x1) / 2, cz = (b.z0 + b.z1) / 2, hx = (b.x1 - b.x0) / 2, hz = (b.z1 - b.z0) / 2;
    this.height = (x, z) => {
      const out = Math.max(Math.abs(x - cx) - hx, Math.abs(z - cz) - hz, 0);
      let h = (fbm(x * 0.08, z * 0.08, sd, 2) - 0.5) * bumps;
      const k = smooth((out - (o.margin ?? 3)) / (flat * 3));
      if (k > 0) h += (fbm(x * freq, z * freq, sd + 7, 4) - 0.35) * amp * 2 * k;
      if (rim) h += rim * smooth((out - rimAt) / 300) * (0.5 + fbm(x * 0.004, z * 0.004, sd + 3, 5));
      return fn ? fn(x, z, h, out) : h;
    };
    this.terrain = { a: 'grass', b: 'soil', rock: 'rock', cx, cz, inner: Math.max(50, hx + 30), innerZ: Math.max(50, hz + 30), ...o.tex };
    if (o.grass) this.grass = { cx, cz, span: Math.min(300, hx * 2 + 60), spanZ: Math.min(500, hz * 2 + 60), ...o.grass };
    return this;
  }

  // ---- interiors
  inside(h, o = {}) { this.indoor = true; this.ceil = h; this.speed = o.speed ?? 0.8; this.reach = o.reach ?? 1.8; this.surface = o.surface || 'wood'; return this; }
  // A wall from (x0,z0) to (x1,z1), axis aligned, with door gaps given as [centre, width, height].
  wall(mat, x0, z0, x1, z1, h, o = {}) {
    const t = o.t ?? 0.2, alongX = Math.abs(x1 - x0) > Math.abs(z1 - z0), a0 = alongX ? Math.min(x0, x1) : Math.min(z0, z1), a1 = alongX ? Math.max(x0, x1) : Math.max(z0, z1);
    const seg = (a, b, y = 0, hh = h, solid = true) => {
      if (b - a < 0.01) return; const c = (a + b) / 2, opt = { tint: o.tint, tile: o.tile || 2.5, solid: solid && o.solid !== false, cam: true };
      const first = this.items.length;
      if (alongX) this.box(mat, c, y, z0, b - a, hh, t, opt); else this.box(mat, x0, y, c, t, hh, b - a, opt);
      if (y === 0) this.walls.push({ mat, alongX, a, b, at: alongX ? z0 : x0, t: t + (o.dado ? 0.03 : 0), h, dado: o.dado ? 1 : 0 });
      if (o.trim && y === 0) { const tr = { tint: o.trim }, tm = o.trimMat || 'wood'; if (alongX) this.box(tm, c, 0, z0, b - a, 0.16, t + 0.05, tr); else this.box(tm, x0, 0, c, t + 0.05, 0.16, b - a, tr); }
      if (o.dado && y === 0) { const tr = { tint: o.dadoTint, tile: 1.5 }; if (alongX) this.box(o.dado, c, 0, z0, b - a, 0.95, t + 0.03, tr); else this.box(o.dado, x0, 0, c, t + 0.03, 0.95, b - a, tr); }
      const tm = o.trimMat || 'wood', strip = (yy, hh, e, tint) => { if (alongX) this.box(tm, c, yy, z0, b - a, hh, t + e, { tint }); else this.box(tm, x0, yy, c, t + e, hh, b - a, { tint }); };
      if (o.dado && y === 0) strip(0.95, 0.05, 0.07, o.trim ?? o.dadoTint);
      if (o.crown) strip(h - 0.12, 0.12, 0.1, o.crown);
      for (let i = first; i < this.items.length; i++) this.items[i].wall = true;
    };
    let a = a0 - t / 2;
    for (const [c, w, gh = 2.3] of (o.gaps || []).slice().sort((p, q) => p[0] - q[0])) { seg(a, c - w / 2); seg(c - w / 2, c + w / 2, gh, h - gh, false); a = c + w / 2; }
    seg(a, a1 + t / 2);
  }
  shell(x0, x1, z0, z1, h, o = {}) {
    const cx = (x0 + x1) / 2, cz = (z0 + z1) / 2, w = x1 - x0, d = z1 - z0, g = o.gaps || {};
    this.rooms.push({ x0, x1, z0, z1, h, floor: o.floor || 'floor', ceil: o.ceil !== false, dress: o.dress });
    this.box(o.floor || 'floor', cx, -0.3, cz, w + 0.4, 0.3, d + 0.4, { tint: o.ftint, tile: o.ftile || 2.5 });
    if (o.ceil !== false) this.box(o.ceil || 'plaster', cx, h, cz, w + 0.4, 0.3, d + 0.4, { tint: o.ctint ?? 0xd8d0c0, tile: o.tile || 3 });
    const W = (k, ...p) => { if (g[k] !== null) this.wall(o.wall || 'plaster', ...p, h, { ...o, gaps: g[k] }); };
    W('n', x0, z0, x1, z0); W('s', x0, z1, x1, z1); W('w', x0, z0, x0, z1); W('e', x1, z0, x1, z1);
    return this;
  }
  room(w, d, h, o = {}) { this.inside(h, o); this.area(-w / 2, w / 2, -d / 2, d / 2); this.shell(-w / 2, w / 2, -d / 2, d / 2, h, o); return this; }
  round(r, h, o = {}) {
    this.inside(h, o); this.circle = r - 0.4; this.area(-r, r, -r, r);
    this.cyl(o.floor || 'marble', 0, -0.3, 0, r + 0.5, 0.3, { n: 64, tint: o.ftint, tile: o.ftile || 4 });
    if (o.wall) this.cyl(o.wall, 0, 0, 0, r, h, { n: 64, open: true, tint: o.tint, tile: o.tile || 4 });
    return this;
  }

  pad(x, z, y, size) { (this.pads ||= []).push(typeof size === 'number' ? { x, z, y, r: size } : { x, z, y, hw: size[0], hd: size[1] }); }
  ground(x, z) { let y = this.height(x, z); if (this.pads) for (const p of this.pads) if (p.r ? Math.hypot(x - p.x, z - p.z) < p.r : Math.abs(x - p.x) < p.hw && Math.abs(z - p.z) < p.hd) y = Math.max(y, p.y); return y; }
  // Tagged pieces appear and vanish with the story.
  toggle(tag, on) { for (const s of this.solids) if (s.tag === tag) s.off = !on; this.grid = null; }
  // Walkable ground made of overlapping rectangles [x0, x1, z0, z1] and circles { x, z, r }.
  regions(list) {
    this.zones = list.map(z => (Array.isArray(z) ? { x0: z[0], x1: z[1], z0: z[2], z1: z[3] } : z));
    const ext = z => (z.r ? [z.x - z.r, z.x + z.r, z.z - z.r, z.z + z.r] : [z.x0, z.x1, z.z0, z.z1]);
    const E = this.zones.map(ext);
    this.area(Math.min(...E.map(e => e[0])), Math.max(...E.map(e => e[1])), Math.min(...E.map(e => e[2])), Math.max(...E.map(e => e[3])));
    return this;
  }
  within(x, z) { return !this.zones || this.zones.some(q => (q.r ? Math.hypot(x - q.x, z - q.z) <= q.r : x >= q.x0 && x <= q.x1 && z >= q.z0 && z <= q.z1)); }

  // Keep a point inside the walkable space.
  confine(p, rad = 0.3) {
    if (this.net) this.net.confine(p, rad);
    else if (this.zones) {
      let bx = p.x, bz = p.z, bd = 1e9;
      for (const q of this.zones) {
        let x = p.x, z = p.z;
        if (q.r) { const d = Math.hypot(x - q.x, z - q.z), m = Math.max(0, q.r - rad); if (d > m) { x = q.x + (x - q.x) * m / d; z = q.z + (z - q.z) * m / d; } }
        else { x = clamp(x, Math.min(q.x0 + rad, (q.x0 + q.x1) / 2), Math.max(q.x1 - rad, (q.x0 + q.x1) / 2)); z = clamp(z, Math.min(q.z0 + rad, (q.z0 + q.z1) / 2), Math.max(q.z1 - rad, (q.z0 + q.z1) / 2)); }
        const d = (x - p.x) ** 2 + (z - p.z) ** 2; if (d < bd) { bd = d; bx = x; bz = z; if (!d) break; }
      }
      p.x = bx; p.z = bz;
    } else if (this.circle) {
      const d = Math.hypot(p.x, p.z), m = this.circle - rad; if (d > m) { p.x *= m / d; p.z *= m / d; }
    } else { const b = this.bounds; p.x = clamp(p.x, b.x0 + rad, b.x1 - rad); p.z = clamp(p.z, b.z0 + rad, b.z1 - rad); }
    for (let it = 0; it < 2; it++) for (const s of this.solids) {
      if (s.off) continue;
      const dx = p.x - s.x, dz = p.z - s.z;
      if (s.r !== undefined) {
        const m = s.r + rad, d2 = dx * dx + dz * dz;
        if (d2 < m * m) { const d = Math.sqrt(d2) || 1e-3; p.x = s.x + (d2 ? dx / d : 1) * m; p.z = s.z + dz / d * m; }
      } else {
        if (Math.abs(dx) > s.hw + s.hd + rad || Math.abs(dz) > s.hw + s.hd + rad) continue;
        let lx = dx * s.c - dz * s.s, lz = dx * s.s + dz * s.c;
        const ox = s.hw + rad - Math.abs(lx), oz = s.hd + rad - Math.abs(lz);
        if (ox > 0 && oz > 0) {
          if (ox < oz) lx += Math.sign(lx || 1) * ox; else lz += Math.sign(lz || 1) * oz;
          p.x = s.x + lx * s.c + lz * s.s; p.z = s.z - lx * s.s + lz * s.c;
        }
      }
    }
    return p;
  }
  blocked(x, z, rad = 0) {
    for (const s of this.solids) {
      if (s.off) continue;
      const dx = x - s.x, dz = z - s.z;
      if (s.r !== undefined) { if (dx * dx + dz * dz < (s.r + rad) ** 2) return true; }
      else if (Math.abs(dx * s.c - dz * s.s) < s.hw + rad && Math.abs(dx * s.s + dz * s.c) < s.hd + rad) return true;
    }
    return false;
  }
  // Is the straight way between two points clear?
  clear(ax, az, bx, bz, rad = 0.25) {
    const n = Math.ceil(Math.hypot(bx - ax, bz - az) / 0.3);
    for (let i = 1; i < n; i++) {
      const t = i / n, x = lerp(ax, bx, t), z = lerp(az, bz, t);
      if (this.blocked(x, z, rad)) return false;
      if (this.zones && !(this.within(x - rad, z) && this.within(x + rad, z) && this.within(x, z - rad) && this.within(x, z + rad))) return false;
    }
    return true;
  }
  // Waypoints around obstacles, found on a coarse grid.
  route(ax, az, bx, bz) {
    if (this.net) return this.net.route(ax, az, bx, bz);
    if (this.clear(ax, az, bx, bz)) return [{ x: bx, z: bz }];
    const G = this.grid ||= this.makeGrid(), { n, m, c, x0, z0, free } = G;
    const cell = (x, z) => {
      let i = clamp(Math.round((x - x0) / c), 0, n - 1), j = clamp(Math.round((z - z0) / c), 0, m - 1);
      if (free[j * n + i]) return j * n + i;
      let best = -1, bd = 1e9;
      for (let dj = -6; dj <= 6; dj++) for (let di = -6; di <= 6; di++) { const a = i + di, b = j + dj; if (a >= 0 && b >= 0 && a < n && b < m && free[b * n + a] && di * di + dj * dj < bd) { bd = di * di + dj * dj; best = b * n + a; } }
      return best;
    };
    const s = cell(ax, az), g = cell(bx, bz);
    if (s < 0 || g < 0) return [{ x: bx, z: bz }];
    const prev = new Int32Array(n * m).fill(-1), q = [s]; prev[s] = s;
    for (let h = 0; h < q.length && prev[g] < 0; h++) {
      const k = q[h], i = k % n, j = (k / n) | 0;
      for (const [di, dj] of NB) { const a = i + di, b = j + dj, t = b * n + a; if (a < 0 || b < 0 || a >= n || b >= m || !free[t] || prev[t] >= 0) continue; if (di && dj && (!free[j * n + a] || !free[b * n + i])) continue; prev[t] = k; q.push(t); }
    }
    if (prev[g] < 0) return [{ x: bx, z: bz }];
    const pts = []; for (let k = g; k !== s; k = prev[k]) pts.push({ x: x0 + (k % n) * c, z: z0 + ((k / n) | 0) * c });
    pts.reverse(); pts.push({ x: bx, z: bz });
    const out = []; let cx = ax, cz = az, i = 0;
    while (i < pts.length) { let j = pts.length - 1; while (j > i && !this.clear(cx, cz, pts[j].x, pts[j].z, 0.2)) j = j - i > 8 ? Math.max(i, j - Math.ceil((j - i) / 3)) : j - 1; out.push(pts[j]); cx = pts[j].x; cz = pts[j].z; i = j + 1; }
    return out;
  }
  makeGrid() {
    const b = this.bounds, c = Math.max(0.3, Math.max(b.x1 - b.x0, b.z1 - b.z0) / 220), n = Math.ceil((b.x1 - b.x0) / c) + 1, m = Math.ceil((b.z1 - b.z0) / c) + 1, free = new Uint8Array(n * m);
    for (let j = 0; j < m; j++) for (let i = 0; i < n; i++) { const x = b.x0 + i * c, z = b.z0 + j * c, p = this.confine({ x, z }, 0.28); free[j * n + i] = Math.abs(p.x - x) + Math.abs(p.z - z) < 0.01 ? 1 : 0; }
    return { n, m, c, x0: b.x0, z0: b.z0, free };
  }
}
const NB = [[1, 0], [-1, 0], [0, 1], [0, -1], [1, 1], [1, -1], [-1, 1], [-1, -1]];
