// Layout builder shared by simulation and scenery. Pure data: no rendering here.
// Forward through a level is -z. Models face +z at rotation 0.
import { rng, hashStr, fbm, noise, clamp, smooth, lerp } from './util.js';

// Collision footprints: r (circle) or [halfW, halfD] (box).
export const SOLID = {
  oak: 0.6, elm: 0.5, olive: 0.4, acacia: 0.4, pine: 0.5, redwood: 3.5, jungle: 1.6, palm: 0.4, deadtree: 0.4, charred: 0.45, tesla: 2, bestos: 0.4,
  rock1: 1.5, rock2: 1.5, rock3: 2.2, spire: 6, anthill: 2.2, log: [3, 0.4],
  house1: [4.6, 4.1], house2: [6.1, 4.6], house3: [5.6, 5.1], house4: [3.1, 4.1], farmhouse: [5, 4.2], college: [13, 6], adobe: [4, 3.5], whitehouse: [3.5, 3],
  stilt: [3, 2.5], shack: [2, 1.7], tent: [2, 2.5], hut: 2.6, pagoda: [5, 5], pillar: 0.7, pillar2: 0.7, gothicpillar: 1.2, colonnade: [9, 0.8], arcade: [10, 0.6],
  ruinwall: [6, 0.6], rubble: 2, temple: [9, 14], chapel: [2.6, 4], tomb: [4.5, 5.5], fountain: 4.3, statue: 1.3, obelisk2: 1.5, bunker: [4, 3], barrier: [1.5, 0.4],
  sandbags: [2, 0.35], fence: [3, 0.15], lamp: 0.2, table: [1.1, 0.55], banquet: [3.5, 0.8], throne: 0.6, desk: [0.9, 0.45], console: [1, 0.4], bed: [0.5, 1.05],
  shelf: [1, 0.25], bar: [3, 0.45], sofa: [1.1, 0.45], pew: [2, 0.3], altar: [1.9, 0.8], brazier: 0.45, campfire: 0.7, crate: 0.6, cargo: [0.8, 0.5], container: [1.25, 3],
  barrel: 0.35, cube: 0.6, device: 0.5, relic: 0.35, machine: [1.5, 1], rack: 0.5, stall: [1.5, 0.6], cart: [0.9, 1.3], tank: [2.6, 3.8], piano: [0.75, 1], dropship: [4, 11],
  pyre: 0.8, grave: [0.6, 1.1], holopit: 1.2, portal: [2.4, 0.5],
};
const FIRE = { brazier: [1.15, 0.8], campfire: [0.25, 1.2], torch: [1.95, 0.45], pyre: [0.3, 1.8] };

export class Layout {
  constructor(id, o = {}) {
    this.id = id; this.o = o; this.seed = hashStr(id); this.r = rng(this.seed);
    this.items = []; this.solids = []; this.lights = []; this.emitters = []; this.stops = []; this.extras = []; this.movers = [];
    this.height = () => 0;
    this.bounds = { x0: -20, x1: 20, z0: -20, z1: 20 };
    this.spawn = { x: 0, z: 12, yaw: Math.PI };
    this.kind = 'open'; this.focus = { x: 0, y: 4, z: -30 };
  }
  get R() { return this.r; }
  // Place a model. o: { y, s, ry, tint, solid, dy, many, shadow }
  put(m, x, z, o = {}) {
    if (typeof o === 'number') o = { ry: o };
    const s = o.s ?? 1, ry = o.ry ?? 0, y = (o.y ?? this.height(x, z)) + (o.dy || 0);
    const it = { m, x, y, z, ry, s, tint: o.tint, many: o.many, shadow: o.shadow, rx: o.rx, rz: o.rz };
    this.items.push(it);
    const sol = o.solid === undefined ? SOLID[m] : o.solid;
    if (sol && !o.ghost) this.solid(x, z, sol, s, ry);
    if (FIRE[m] && o.fire !== false) this.fire(x, y + FIRE[m][0] * s, z, FIRE[m][1] * s);
    if (m === 'lamp' && o.light !== false) this.light(x, y + 3.9 * s, z, 0xffb060, 14, 16);
    return it;
  }
  solid(x, z, sol, s = 1, ry = 0) {
    if (typeof sol === 'number') this.solids.push({ x, z, r: sol * s });
    else this.solids.push({ x, z, hw: sol[0] * s, hd: sol[1] * s, c: Math.cos(ry), s: Math.sin(ry) });
  }
  // Procedural block with its base at y. Tilted cylinders are placed by their centre.
  box(mat, x, y, z, w, h, d, o = {}) {
    this.items.push({ prim: 'box', m: mat, x, y: y + h / 2, z, w, h, d, ry: o.ry || 0, rx: o.rx, rz: o.rz, tint: o.tint, tile: o.tile });
    if (o.solid) this.solid(x, z, [w / 2, d / 2], 1, o.ry || 0);
  }
  cyl(mat, x, y, z, r, h, o = {}) {
    this.items.push({ prim: 'cyl', m: mat, x, y: o.rx || o.rz ? y : y + h / 2, z, r, r2: o.r2 ?? r, h, n: o.n || 24, ry: o.ry || 0, rx: o.rx, rz: o.rz, tint: o.tint, tile: o.tile, open: o.open, arc: o.arc });
    if (o.solid) this.solid(x, z, r);
  }
  ball(mat, x, y, z, r, o = {}) { this.items.push({ prim: 'ball', m: mat, x, y, z, r, sy: o.sy ?? 1, sx: o.sx ?? 1, sz: o.sz ?? 1, tint: o.tint, half: o.half, inside: o.inside }); }
  light(x, y, z, color = 0xffb060, i = 20, range = 18, flicker = false) { this.lights.push({ x, y, z, color, i, range, flicker }); }
  emit(kind, x, y, z, s = 1, color) { this.emitters.push({ kind, x, y, z, s, color }); }
  fire(x, y, z, s = 1) { this.emit('fire', x, y, z, s); this.light(x, y + 0.8 * s, z, 0xff8030, 18 * s, 14 + 6 * s, true); }
  shaft(x, y, z, tx, ty, tz, r, color = 0xffe0b0, a = 0.12) { this.extras.push({ k: 'shaft', x, y, z, tx, ty, tz, r, color, a }); }
  field(x, y, z, w, h, ry = 0, color = 0x40c0ff) { this.extras.push({ k: 'field', x, y, z, w, h, ry, color }); }
  gate(x, z, ry = 0, color = 0x40c0ff, solid = true) { this.put('portal', x, z, { ry, solid: solid ? undefined : false }); this.field(x, this.height(x, z) + 2.35, z, 3.3, 4, ry, color); }
  mover(m, o) { this.movers.push({ m, ...o }); }

  area(x0, x1, z0, z1) { this.bounds = { x0, x1, z0, z1 }; return this; }
  start(x, z, yaw = Math.PI) { this.spawn = { x, z, yaw }; return this; }
  stop(...pts) { for (let i = 0; i < pts.length; i += 2) this.stops.push({ x: pts[i], z: pts[i + 1] }); return this; }
  look(x, y, z) { this.focus = { x, y, z }; return this; }

  free(x, z, pad = 1) {
    if (Math.hypot(x - this.spawn.x, z - this.spawn.z) < pad + 2) return false;
    for (const s of this.stops) if (Math.hypot(x - s.x, z - s.z) < pad + 2.5) return false;
    for (const s of this.solids) if (Math.hypot(x - s.x, z - s.z) < (s.r ?? Math.max(s.hw, s.hd)) + pad) return false;
    return !(this.keepClear && this.keepClear(x, z));
  }
  scatter(models, n, [x0, x1, z0, z1], o = {}) {
    const r = this.r, list = [].concat(models); let placed = 0;
    for (let i = 0; i < n * 4 && placed < n; i++) {
      const x = r.range(x0, x1), z = r.range(z0, z1), m = r.pick(list), s = r.range(o.s0 ?? 0.8, o.s1 ?? 1.25), ry = r() * 6.283;
      if (o.skip && o.skip(x, z)) continue;
      const inside = x > this.bounds.x0 - 3 && x < this.bounds.x1 + 3 && z > this.bounds.z0 - 3 && z < this.bounds.z1 + 3;
      if (inside && SOLID[m] && !o.ghost && !this.free(x, z, o.pad ?? 1.5)) continue;
      if (!inside && o.avoid && o.avoid(x, z)) continue;
      const v = 0.85 + r() * 0.3;
      this.put(m, x, z, { s, ry, many: true, dy: o.dy ?? -0.1, ghost: o.ghost || !inside, tint: o.tint ?? [v, v, v], shadow: o.shadow });
      placed++;
    }
    return this;
  }
  // A row of buildings facing the street.
  row(models, x, z0, z1, side, o = {}) {
    const r = this.r; let z = z0;
    while (z > z1) {
      const m = r.pick(models), f = SOLID[m], hw = f[0] ?? f, hd = f[1] ?? f;
      const v = 0.8 + r() * 0.3, t = o.tints ? r.pick(o.tints) : [v, v * (0.95 + r() * 0.08), v * (0.9 + r() * 0.1)];
      this.put(m, x + side * hd, z - hw, { ry: side > 0 ? -Math.PI / 2 : Math.PI / 2, tint: t, y: o.y, s: o.s });
      z -= hw * 2 * (o.s || 1) + (o.gap ?? 1) + r() * (o.jit ?? 1);
    }
    return this;
  }

  // ---------------------------------------------------------------- shells
  land(o) {
    const { amp = 12, freq = 0.008, flat = 30, rim = 0, rimAt = 60, base = 0, bumps = 0.4, fn, valley } = o, sd = this.seed % 1000;
    const b = this.bounds, cx = (b.x0 + b.x1) / 2, cz = (b.z0 + b.z1) / 2, hx = (b.x1 - b.x0) / 2, hz = (b.z1 - b.z0) / 2;
    this.height = (x, z) => {
      const out = Math.max(Math.abs(x - cx) - hx, Math.abs(z - cz) - hz, 0);
      let h = base + (fbm(x * 0.08, z * 0.08, sd, 2) - 0.5) * bumps;
      const k = smooth((out - (o.margin ?? 4)) / (flat * 3));
      if (k > 0) h += (fbm(x * freq, z * freq, sd + 7, 4) - 0.35) * amp * 2 * k;
      if (rim) h += rim * smooth((out - rimAt) / 300) * (0.5 + fbm(x * 0.004, z * 0.004, sd + 3, 5));
      if (valley) { const w = Math.abs(x - cx) - valley[0]; if (w > 0) h += Math.min(valley[1], w * (valley[2] || 0.8)) * (0.7 + 0.6 * fbm(x * 0.02, z * 0.02, sd + 5, 3)); }
      return fn ? fn(x, z, h, out) : h;
    };
    this.terrain = { a: 'grass', b: 'dirt', rock: 'rock', cx, cz, inner: Math.max(60, hx + 40), innerZ: Math.max(60, hz + 40), ...o.tex };
    if (o.grass) this.grass = { cx, cz, span: Math.min(400, hx * 2 + 80), spanZ: Math.min(700, hz * 2 + 80), ...o.grass };
    return this;
  }
  // An enclosed hall. Walls at ±w/2 and ±d/2 around (0, cz).
  room(w, d, h, o = {}) {
    const cz = o.cz || 0, wall = o.wall || 'plaster', fl = o.floor || 'tiles', t = 0.6;
    this.kind = 'room'; this.height = () => 0; this.ceil = h;
    this.area(-w / 2 + 0.6, w / 2 - 0.6, cz - d / 2 + 0.6, cz + d / 2 - 0.6);
    this.box(fl, 0, -0.5, cz, w + 2, 0.5, d + 2, { tint: o.ftint, tile: o.ftile || 4 });
    if (!o.open) this.box(o.ceil || wall, 0, h, cz, w + 2, 0.5, d + 2, { tint: o.ctint ?? o.wtint, tile: 4 });
    const W = (x, z, ww, dd) => this.box(wall, x, 0, z, ww, h, dd, { tint: o.wtint, tile: o.wtile || 3.5 });
    W(-w / 2 - t / 2, cz, t, d + 1.2); W(w / 2 + t / 2, cz, t, d + 1.2); W(0, cz + d / 2 + t / 2, w, t);
    if (o.window) { // a broad opening in the far wall
      const [ww, y0, y1] = o.window, side = (w - ww) / 2, z = cz - d / 2 - t / 2;
      this.box(wall, -w / 2 + side / 2, 0, z, side, h, t, { tint: o.wtint }); this.box(wall, w / 2 - side / 2, 0, z, side, h, t, { tint: o.wtint });
      if (y0 > 0) this.box(wall, 0, 0, z, ww, y0, t, { tint: o.wtint });
      if (y1 < h) this.box(wall, 0, y1, z, ww, h - y1, t, { tint: o.wtint });
      const n = Math.max(1, Math.round(ww / 3));
      for (let i = 1; i < n; i++) this.box('steel', -ww / 2 + i * ww / n, y0, z, 0.12, y1 - y0, 0.2, { tint: 0x222222 });
    } else W(0, cz - d / 2 - t / 2, w, t);
    if (o.trim !== false) for (const s of [-1, 1]) { this.box(o.trim || 'wood', s * (w / 2 - 0.05), 0, cz, 0.12, 0.25, d, { tint: o.ttint }); this.box(o.trim || 'wood', s * (w / 2 - 0.08), h - 0.3, cz, 0.18, 0.3, d, { tint: o.ttint }); }
    this.roomSize = { w, d, h, cz };
    this.shell = { wall, floor: fl, ceil: o.ceil || wall, wtint: o.wtint, ftint: o.ftint, window: o.window, trim: o.trim, ttint: o.ttint, open: !!o.open, tile: o.wtile || 3.5 };
    return this;
  }
  // A round chamber.
  rotunda(r, h, o = {}) {
    this.kind = 'room'; this.height = () => 0; this.ceil = h; this.circle = r - 0.8;
    this.shell = { wall: o.wall || 'marble', floor: o.floor || 'tiles', wtint: o.wtint, ftint: o.ftint, round: r, arc: o.arc };
    this.area(-r, r, -r, r);
    this.cyl(o.floor || 'tiles', 0, -0.5, 0, r + 0.5, 0.5, { n: 48, tint: o.ftint, tile: 4 });
    this.cyl(o.wall || 'marble', 0, 0, 0, r, h, { n: 48, open: true, tint: o.wtint, tile: 4, arc: o.arc });
    if (o.dome !== false) this.ball(o.ceil || o.wall || 'marble', 0, h, 0, r, { half: true, inside: true, sy: o.domeH ?? 0.6, tint: o.ctint ?? o.wtint });
    return this;
  }
  disc(r, floor, tint) { this.kind = 'stage'; this.circle = r - 0.6; this.area(-r, r, -r, r); this.walk = () => 0; this.cyl(floor, 0, -0.5, 0, r, 0.5, { n: 48, tint, tile: 3 }); return this; }
  ground(x, z) { return (this.walk || this.height)(x, z); }
  // A long corridor or path running toward -z.
  corridor(len, w, h, o = {}) {
    const cz = -len / 2;
    this.room(w, len + 16, h, { ...o, cz: cz + 0 });
    this.kind = 'path'; this.path = { len, w: w / 2 - 0.8, x: () => 0 };
    this.start(0, 4);
    return this;
  }
  trail(len, w, amp = 8) {
    const sd = this.seed % 100;
    const x = z => amp * Math.sin(z * 0.021 + sd) * smooth(-z / 40) + amp * 0.4 * Math.sin(z * 0.05 + sd * 2) * smooth(-z / 40);
    this.kind = 'path'; this.path = { len, w, x };
    this.area(-amp * 1.5 - w, amp * 1.5 + w, -len - 6, 8); this.start(0, 2);
    return this;
  }

  // Keep a point inside the walkable space.
  confine(p, rad = 0.35) {
    if (this.path && this.path.x && !this.roomSize) {
      p.z = clamp(p.z, -this.path.len - 4, 6);
      const c = this.path.x(p.z); p.x = clamp(p.x, c - this.path.w + rad, c + this.path.w - rad);
    } else if (this.circle) {
      const d = Math.hypot(p.x, p.z), m = this.circle - rad; if (d > m) { p.x *= m / d; p.z *= m / d; }
    } else {
      const b = this.bounds; p.x = clamp(p.x, b.x0 + rad, b.x1 - rad); p.z = clamp(p.z, b.z0 + rad, b.z1 - rad);
    }
    for (let it = 0; it < 2; it++) for (const s of this.solids) {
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
      const dx = x - s.x, dz = z - s.z;
      if (s.r !== undefined) { if (dx * dx + dz * dz < (s.r + rad) ** 2) return true; }
      else if (Math.abs(dx * s.c - dz * s.s) < s.hw + rad && Math.abs(dx * s.s + dz * s.c) < s.hd + rad) return true;
    }
    return false;
  }
  // n well-spread stops, using authored ones first.
  stopsFor(n) {
    const out = this.stops.slice(0, n).map(s => ({ ...s }));
    const b = this.bounds, r = rng(this.seed + n);
    let guard = 0;
    while (out.length < n && guard++ < 4000) {
      const i = out.length, t = (i + 0.7) / n;
      let x, z;
      if (this.circle) { const a = i * 2.4 + r(), d = this.circle * (0.35 + r() * 0.5); x = Math.cos(a) * d; z = Math.sin(a) * d; }
      else { x = lerp(b.x0 + 2, b.x1 - 2, 0.15 + 0.7 * ((i * 0.618 + r() * 0.3) % 1)); z = lerp(this.spawn.z - 5, b.z0 + 3, clamp(t + (r() - 0.5) * 0.2, 0, 1)); }
      const p = this.confine({ x, z }, 1.2);
      const gap = guard > 2000 ? 1.5 : 4;
      if (this.blocked(p.x, p.z, 0.8) && guard < 3000) continue;
      if (out.some(s => Math.hypot(s.x - p.x, s.z - p.z) < gap) || Math.hypot(p.x - this.spawn.x, p.z - this.spawn.z) < 3 && guard < 3000) continue;
      out.push(p);
    }
    while (out.length < n) out.push({ x: this.spawn.x + out.length, z: this.spawn.z - 3 });
    return out;
  }
}
export { fbm, noise, smooth, clamp, lerp };
