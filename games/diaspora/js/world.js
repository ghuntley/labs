// Layout builder shared by simulation and scenery. Pure data, no rendering.
// Models face +z at rotation 0. Yaw is atan2(dx, dz).
import { rng, hashStr, fbm, clamp, smooth, lerp } from './util.js';

// Collision footprints: radius, or [half width, half depth].
const SOLID = {
  fountain: 4.3, cloister: [3.4, 2.4], oak: 0.6, oak2: 0.6, jungle: 1.4, palm: 0.35, tree: 0.35, acacia: 0.4, treefern: 0.3, charred: 0.4,
  boulder: 1.1, mossrock: 1.1, mossrock2: 1.1, moonrock: 0.9, moonrock2: 1.4, redrock: 1.4, log: [3, 0.45],
  house1: [6.5, 4.8], house2: [7.5, 4.8], house3: [5.8, 5.2], house4: [8.8, 4.2], orlhouse: [7.5, 4], ruin: [7, 5], rubble: 2, rotunda: 16, foundry: [13.5, 9],
  telescope: 0.8, sundial: 0.6, statue: 0.6, offal: 1.4, bench: [1, 0.3], table: 1, feast: [2.5, 0.7], vines: [4.8, 0.6], lamp: 0.2, solar: [5.8, 0.8],
  cabin: [3.8, 3.3], plinth: 1.7, sign: 0.5, slab: [4, 0.8], gems: 1.1, gems2: 0.8, cmesa: 12, mesa: 9, janus1: 0.6, janus2: 0.6, janus3: 0.6, janus4: 0.6, burrow: 3.6, crust: 3, debris: 2.2,
};
export { SOLID };
const CLUTTER = {
  tech: { m: ['crate', 'crate', 'canister', 'cables', 'console'], k: [1, 3], spread: 1.1, edge: true, d: ['scuff', 'oil', 'grate', 'stencil', 'hazard'] },
  home: { m: ['books', 'jars', 'basket'], k: [1, 2], spread: 0.7, edge: true, d: ['scuff', 'stain'] },
  town: { m: ['jars', 'basket', 'sacks', 'jars'], k: [1, 3], spread: 1.2, d: ['stain', 'leaves', 'crack'] },
  wood: { m: ['twigs', 'pebbles', 'twigs'], k: [1, 2], spread: 2, sink: -0.02, shadow: false, d: ['leaves', 'moss', 'leaves'] },
  wild: { m: ['pebbles', 'pebbles', 'twigs'], k: [1, 2], spread: 2.5, sink: -0.02, shadow: false, d: ['crack', 'stain'] },
  stone: { m: ['pebbles'], k: [1, 2], spread: 2.5, sink: -0.02, shadow: false, d: ['crack', 'prints'] },
  ruin: { m: ['scrap', 'scrap', 'pebbles'], k: [1, 3], spread: 2, sink: -0.02, d: ['scorch', 'crack', 'puddle'] },
  gem: { m: ['shards'], k: [1, 2], spread: 2, sink: -0.02, d: ['crack', 'glyph'] },
};

export class Layout {
  constructor(id, look) {
    this.id = id; this.lookName = look; this.seed = hashStr(id); this.r = rng(this.seed);
    this.env = {}; this.stage = { x: 0, z: 0, yaw: Math.PI, gap: 1 }; this.spares = 0; this.needs = []; this.bodies = [];
    this.items = []; this.solids = []; this.lights = []; this.emitters = []; this.extras = []; this.marks = {}; this.cams = {}; this.crowd = [];
    this.height = () => 0; this.bounds = { x0: -20, x1: 20, z0: -20, z1: 20 };
    this.decals = []; this.flight = null; this.indoor = false; this.camDist = 4.2; this.speed = 1; this.reach = 2.2; this.surface = 'grass'; this.amb = null;
  }
  // o: number (yaw) or { y, dy, s, ry, rx, rz, tint, solid, many, shadow, tag }
  put(m, x, z, o = {}) {
    if (typeof o === 'number') o = { ry: o };
    const s = o.s ?? 1, ry = o.ry ?? 0, y = (o.y ?? this.height(x, z)) + (o.dy || 0);
    const it = { m, x, y, z, ry, s, tint: o.tint, many: o.many, shadow: o.shadow, rx: o.rx, rz: o.rz, tag: o.tag, room: o.room, slice: o.slice, anim: o.anim, clutter: o.clutter, keep: o.keep, fly: this.inFlight };
    this.items.push(it);
    const sol = o.solid === undefined ? SOLID[m] : o.solid;
    if (sol && !(o.dy > 1)) { const b = this.solid(x, z, sol, s, ry); if (o.tag) b.tag = o.tag; if (o.cam) b.cam = true; }
    return it;
  }
  solid(x, z, sol, s = 1, ry = 0) {
    const o = typeof sol === 'number' ? { x, z, r: sol * s } : { x, z, hw: sol[0] * s, hd: sol[1] * s, c: Math.cos(ry), s: Math.sin(ry) };
    this.solids.push(o); return o;
  }
  box(mat, x, y, z, w, h, d, o = {}) {
    this.items.push({ prim: 'box', m: mat, x, y: y + h / 2, z, w, h, d, ry: o.ry || 0, rx: o.rx, rz: o.rz, tint: o.tint, tile: o.tile, tag: o.tag, cast: o.cast, fly: this.inFlight });
    if (o.solid) { const b = this.solid(x, z, [w / 2, d / 2], 1, o.ry || 0); b.tag = o.tag; b.cam = o.cam; return b; }
  }
  cyl(mat, x, y, z, r, h, o = {}) {
    this.items.push({ prim: 'cyl', m: mat, x, y: y + h / 2, z, r, r2: o.r2 ?? r, h, n: o.n || 32, ry: o.ry || 0, tint: o.tint, tile: o.tile, open: o.open, arc: o.arc, tag: o.tag, cast: o.cast, fly: this.inFlight });
    if (o.solid) this.solid(x, z, r);
  }
  ball(mat, x, y, z, r, o = {}) { this.items.push({ prim: 'ball', m: mat, x, y, z, r, sx: o.sx ?? 1, sy: o.sy ?? 1, sz: o.sz ?? 1, tint: o.tint, half: o.half, inside: o.inside, bump: o.bump, tag: o.tag, fly: this.inFlight }); }
  light(x, y, z, color = 0xffb060, i = 12, range = 12, o = {}) { const l = { x, y, z, color, i, range, ...(o === true ? { flicker: true } : o) }; this.lights.push(l); return l; }
  emit(kind, x, y, z, s = 1, color) { this.emitters.push({ kind, x, y, z, s, color }); }
  fire(x, y, z, s = 1, i = 14) { this.emit('fire', x, y, z, s); this.light(x, y + 0.7 * s, z, 0xff8030, i * s, 10 + 6 * s, true); }
  extra(k, o = {}) { const x = { k, ...o, fly: this.inFlight }; this.extras.push(x); return x; }
  decal(kind, x, z, size, o = {}) { this.decals.push({ kind, x, z, size, ...o }); }
  shaft(x, y, z, tx, ty, tz, r, color = 0xffe0b0, a = 0.12) { this.extra('shaft', { x, y, z, tx, ty, tz, r, color, a }); }

  // A named place. `face` is a yaw or a point [x, z] to look at.
  mark(name, x, z, face, o = {}) {
    const yaw = Array.isArray(face) ? Math.atan2(face[0] - x, face[1] - z) : face;
    this.marks[name] = { x, z, yaw, ...o }; return this.marks[name];
  }
  cam(name, pos, at, fov = 50, tall) { this.cams[name] = { pos, at, fov, tall: tall && { pos: tall[0], at: tall[1], fov: tall[2] || 70 } }; }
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
      if (inside && (this.near(x, z, SOLID[m] ? o.pad ?? 3 : 1.2) || Math.hypot(x - this.stage.x, z - this.stage.z) < (SOLID[m] ? 5 : 2.5) || (SOLID[m] && this.blocked(x, z, 1)))) continue;
      this.put(m, x, z, { s, ry, many: true, dy: o.dy ?? -0.05, y: o.y ? r.range(o.y[0], o.y[1]) : undefined, tint: o.tint ?? [v, v, v], shadow: o.shadow, solid: false, slice: o.slice, anim: o.anim });
      if (inside && !o.ghost && SOLID[m]) this.solid(x, z, SOLID[m], s, ry);
      placed++;
    }
  }

  // Procedural clutter: small things gathered in clusters along edges and beside larger objects,
  // and the marks of use on the ground around them.
  clutter(kind, n = 12, o = {}) {
    const K = CLUTTER[kind], r = this.r, b = this.bounds, y = o.y;
    const free = (x, z, pad) => {
      if (o.skip?.(x, z)) return false;
      if (this.near(x, z, pad + 0.8) || Math.hypot(x - this.stage.x, z - this.stage.z) < (o.clear ?? 3.5)) return false;
      const [cx, cz] = this.rel(1.5, 0); if (Math.hypot(x - cx, z - cz) < (o.clear ?? 3.5)) return false;
      return !this.blocked(x, z, pad);
    };
    const spot = () => {
      if (o.at) return o.at(r);
      if (K.edge) { // hug the walls
        if (this.circle) { const a = r() * 6.283, d = this.circle - r.range(0.2, 1.4); return [Math.cos(a) * d, Math.sin(a) * d]; }
        const t = r(), m = r.range(0.3, 1.2), s = r.int(0, 3);
        return s === 0 ? [lerp(b.x0, b.x1, t), b.z0 + m] : s === 1 ? [lerp(b.x0, b.x1, t), b.z1 - m] : s === 2 ? [b.x0 + m, lerp(b.z0, b.z1, t)] : [b.x1 - m, lerp(b.z0, b.z1, t)];
      }
      const pad = o.pad ?? 8; return [r.range(b.x0 - pad, b.x1 + pad), r.range(b.z0 - pad, b.z1 + pad)];
    };
    let made = 0;
    for (let i = 0; i < n * 6 && made < n; i++) {
      const [x, z] = spot(); if (!free(x, z, 0.4)) continue; made++;
      const k = r.int(K.k[0], K.k[1]);
      for (let j = 0; j < k; j++) {
        const m = r.pick(K.m), px = x + (j ? r.range(-1, 1) * K.spread : 0), pz = z + (j ? r.range(-1, 1) * K.spread : 0);
        if (j && !free(px, pz, 0.3)) continue;
        const v = r.range(0.8, 1.1), t = o.tint || [1, 1, 1];
        this.put(m, px, pz, { s: r.range(0.8, 1.3) * (o.s || 1), ry: r() * 6.283, many: true, clutter: true, y: y ?? this.ground(px, pz), dy: K.sink ?? 0, tint: [t[0] * v, t[1] * v, t[2] * v], solid: false, shadow: K.shadow });
      }
      if (K.d.length && r() < 0.7) this.decal(r.pick(K.d), x + r.range(-1, 1), z + r.range(-1, 1), r.range(1.4, 3.2) * (o.ds || 1), { ry: r() * 6.283, a: r.range(0.5, 0.9), y, tint: o.dtint });
    }
    return this;
  }
  // Marks alone, strewn over the floor.
  stains(kinds, n, o = {}) {
    const r = this.r, b = this.bounds;
    for (let i = 0; i < n; i++) {
      let x = r.range(b.x0, b.x1), z = r.range(b.z0, b.z1);
      if (this.circle) { const a = r() * 6.283, d = Math.sqrt(r()) * this.circle * 0.9; x = Math.cos(a) * d; z = Math.sin(a) * d; }
      if (o.skip?.(x, z)) continue;
      this.decal(r.pick(kinds), x, z, r.range(o.s0 ?? 1.2, o.s1 ?? 3), { ry: r() * 6.283, a: o.a ?? r.range(0.4, 0.85), y: o.y, tint: o.tint });
    }
    return this;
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
    this.terrain = { a: 'grass', b: 'soil', rock: 'cliff', cx, cz, inner: Math.max(50, hx + 30), innerZ: Math.max(50, hz + 30), ...o.tex };
    if (o.grass) this.grass = { cx, cz, span: Math.min(300, hx * 2 + 60), spanZ: Math.min(500, hz * 2 + 60), ...o.grass };
    return this;
  }

  // ---- interiors
  inside(h, o = {}) { this.indoor = true; this.ceil = h; this.camDist = o.cam ?? 3.4; this.speed = o.speed ?? 0.75; this.reach = o.reach ?? 2; this.surface = o.surface || 'wood'; return this; }
  disc(r) { this.circle = r; this.area(-r, r, -r, r); return this; }
  // A place with no floor, where everyone drifts.
  drift(r = 24, o = {}) { this.float = true; this.disc(r); this.speed = o.speed ?? 1.5; this.reach = o.reach ?? 3.5; this.camDist = o.cam ?? 6; this.surface = 'none'; this.amb = 'cosmos'; return this; }
  // Where the conversation gathers. yaw is the way the player faces.
  meet(x, z, yaw = Math.PI, gap = 1) { this.stage = { x, z, yaw, gap }; return this; }
  // A point `f` ahead and `s` to the right of the meeting place.
  rel(f, s) { const { x, z, yaw } = this.stage, c = Math.cos(yaw), n = Math.sin(yaw); return [x + n * f - c * s, z + c * f + n * s]; }
  open(x, z, r = 0.5) { const p = { x, z }; for (let i = 0; i < 3; i++) this.confine(p, r); return p; }
  // Fill in the standing places every scene relies on.
  finish() {
    const { x, z, yaw, gap: g } = this.stage, C = this.rel(1.3 * g, 0);
    const slots = { start: [0, 0], near: [2.3, 0.5], near2: [1.7, -1.5], near3: [0.9, 2.1], near4: [0.2, -2.3], near5: [3.2, -0.6], group: [9, 0], group2: [10, -1.4], group3: [10.2, 1.3], side1: [3.4, -2.6], side2: [3.2, 2.8] };
    for (const [n, [f, s]] of Object.entries(slots)) {
      if (this.marks[n]) continue;
      const [px, pz] = this.rel(f * (n.startsWith('group') ? 1 : g), s * g), p = this.float ? { x: px, z: pz } : this.open(px, pz, 0.4);
      const to = n === 'start' ? yaw : n.startsWith('group') ? this.rel(9.7, 0) : n === 'near' ? [x, z] : C;
      this.mark(n, p.x, p.z, to);
    }
    this.hops ||= [[8, -6], [-9, -10], [-12, 4], [2, 12], [12, 6], [0, -14]].map(([a, b]) => { const p = this.open(x + a, z + b, 1); return [p.x, p.z]; });
    return this;
  }
  // Somewhere free beside the player for a newcomer.
  beside(p, actors) {
    if (!p) return { x: this.stage.x, z: this.stage.z, yaw: this.stage.yaw };
    for (const d of [2.4, 3, 1.8]) for (const o of [0.7, -0.7, 1.3, -1.3, 0, 2, -2, 2.6, -2.6]) {
      const a = p.yaw + o, x = p.x + Math.sin(a) * d, z = p.z + Math.cos(a) * d, q = this.confine({ x, z }, 0.4);
      if (Math.hypot(q.x - x, q.z - z) < 0.1 && !actors.some(b => !b.hidden && b.mark && Math.hypot(b.x - x, b.z - z) < 1.1 + b.r)) return { x, z, yaw: a + Math.PI };
    }
    return { x: p.x + 1.5, z: p.z, yaw: 0 };
  }
  spare(sp) {
    const i = this.spares++, b = this.bounds, R = Math.min(14, (b.x1 - b.x0) * 0.35), a = 0.8 + i * 2.4, p = this.open(this.stage.x + Math.sin(a) * R, this.stage.z + Math.cos(a) * R, 1);
    this.missing = (this.missing || []).concat(sp.at);
    return this.mark(sp.at, p.x, p.z);
  }

  pad(x, z, y, size) { (this.pads ||= []).push(typeof size === 'number' ? { x, z, y, r: size } : { x, z, y, hw: size[0], hd: size[1] }); }
  ground(x, z) { let y = this.height(x, z); if (this.pads) for (const p of this.pads) if (p.r ? Math.hypot(x - p.x, z - p.z) < p.r : Math.abs(x - p.x) < p.hw && Math.abs(z - p.z) < p.hd) y = Math.max(y, p.y); return y; }
  // Tagged pieces appear and vanish with the story.
  toggle(tag, on) { for (const s of this.solids) if (s.tag === tag) s.off = !on; this.grid = null; }
  camBlocked(x, z) {
    for (const s of this.solids) {
      if (!s.cam || s.off) continue;
      const dx = x - s.x, dz = z - s.z;
      if (s.r !== undefined ? dx * dx + dz * dz < (s.r + 0.2) ** 2 : Math.abs(dx * s.c - dz * s.s) < s.hw + 0.15 && Math.abs(dx * s.s + dz * s.c) < s.hd + 0.15) return true;
    }
    return false;
  }

  // Keep a point inside the walkable space.
  confine(p, rad = 0.3) {
    if (this.shape) this.shape(p);
    else if (this.path) {
      p.z = clamp(p.z, this.path.z0, this.path.z1);
      const c = this.path.x(p.z), w = this.path.w(p.z) - rad; p.x = clamp(p.x, c - w, c + w);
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
    for (let i = 1; i < n; i++) { const t = i / n; if (this.blocked(lerp(ax, bx, t), lerp(az, bz, t), rad)) return false; }
    return true;
  }
  // Waypoints around obstacles, found on a coarse grid.
  route(ax, az, bx, bz) {
    if (this.via) { // shaped ground: go by way of a junction when the straight line leaves it
      const ok = (x0, z0, x1, z1) => { for (let i = 1; i < 20; i++) if (!this.inside2(lerp(x0, x1, i / 20), lerp(z0, z1, i / 20))) return false; return true; };
      return ok(ax, az, bx, bz) ? [{ x: bx, z: bz }] : [...this.via.map(v => ({ ...v })), { x: bx, z: bz }];
    }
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
