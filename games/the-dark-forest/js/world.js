// Layout builder shared by simulation and scenery. Pure data, no rendering.
// Models face +z at rotation 0. Yaw is atan2(dx, dz).
import { rng, hashStr, fbm, clamp, smooth, lerp } from './util.js';

import { MODELS, BASE } from './manifest.js';
import { SOLIDS } from './areas/index.js';

// Collision footprints: radius, or [half width, half depth]. Other furniture takes its footprint from its bounds.
const SOLID = {
  bunk: [1.06, 0.48], holotable: 1.1, examchair: 0.4, medrig: 0.35, cmdchair: 0.45, campfire: 0.55, bonfire: 0.9, pillar: 0.8, stonebench: [1.3, 0.45], pylon: [0.9, 0.9],
  hearth: [1, 0.3], floorlamp: 0.15, globe: 0.2, barrel: 0.32, drum: 0.32, streetlamp: 0.15, floodlight: 0.2, pole: 0.2, flagpole: 0.15, hydrant: 0.2, bollard: 0.15, litterbin: 0.3,
  maple: 0.4, oak: 0.45, elm: 0.45, appletree: 0.2, blossom: 0.28, greytree: 0.3, birch: 0.3, pine: 0.4, pine2: 0.35, maple2: 0.4, cypress: 0.5, bamboo: 0.8, rock1: 1, rock2: 1.6, rock4: 1.2, rock5: 1.2, log: [2, 0.3], stump: 0.5,
  monolith: 5.5, stalag: 0.9, citytree: 12, citytree2: 10, memorial: 6, kiosk: 3.3, billboard: 0.3, fountain: 1.6, stonelantern: 0.4, fishbowl: 0.3, cup: 0.3, sunlamp: 0.3, cafetable: 0.4, pubtable: 0.4,
  grave1: [0.5, 0.25], grave2: [0.5, 0.25], grave3: [0.5, 0.25], knotgun: [1.2, 0.6], statue: [1, 0.8], obelisk: [0.9, 0.9], monument: [3, 1.5], dais: [7, 5],
  hutong: [4.7, 3.2], hutongwall: [4, 0.3], lodge: [7, 4.5], prefab: [4.2, 3.2], greenhouse: [3, 6], scanner: [1, 0.6], seats: [4.2, 0.7], watertower: 2.5, hedge: [3, 1.2], planter: 0.7,
};
const LOOSE = new Set('kchair oldchair greychair stool chair2 steelchair barstool seatpod cabinseat bucket coatrack rug cycle cone'.split(' '));
const FURNISHED = new Set(['home', 'works', 'things', 'town', 'road']);
export function footprint(m) {
  if (m in SOLIDS) return SOLIDS[m] || null;
  if (SOLID[m]) return SOLID[m];
  // a remodelled piece keeps the footprint the layout was built around
  const b = BASE[m] || MODELS[m];
  if (!b || (BASE[m] && !FURNISHED.has(b[0])) || LOOSE.has(m) || b[5] < 0.6 || b[2] > 0.2 || b[6] - b[3] < 0.25) return null;
  return [(b[4] - b[1]) * 0.46, (b[6] - b[3]) * 0.46];
}

// Cells of the decal atlas, in order.
export const DECALS = ['hazard', 'number', 'chevrons', 'warning', 'fleet', 'label', 'caution', 'vent', 'grime', 'drips', 'cracks', 'scorch', 'moss', 'poster', 'prints', 'scuffs'];

// What gathers along the walls and over the floor of each kind of place.
const CLUTTER = {
  station: { floor: ['toolbox', 'canisters', 'casebox', 'cablecoil', 'duffel', 'bin'], wall: ['wallbox', 'conduit', 'extinguisher', 'wallvent'], high: ['pipes'], decals: ['label', 'warning', 'vent', 'number', 'caution', 'fleet'], ground: ['scuffs', 'grime', 'hazard', 'chevrons'], stain: ['drips', 'grime'] },
  works: { floor: ['toolbox', 'canisters', 'casebox', 'cablecoil', 'boxes'], wall: ['wallbox', 'conduit', 'extinguisher', 'wallvent'], high: ['pipes'], decals: ['warning', 'vent', 'number', 'poster'], ground: ['scuffs', 'grime', 'hazard'], stain: ['drips', 'grime'] },
  clean: { floor: ['bin', 'casebox'], wall: ['wallvent', 'wallbox'], high: [], decals: ['vent'], ground: ['scuffs'], stain: [] },
  home: { floor: ['books', 'shoes', 'basket', 'plantpot', 'umbrella'], wall: ['switchplate'], high: [], decals: [], ground: ['scuffs'], stain: ['grime'] },
  office: { floor: ['bin', 'books', 'papers', 'plantpot', 'boxes'], wall: ['switchplate', 'extinguisher'], high: [], decals: ['poster'], ground: ['scuffs'], stain: ['grime'] },
  old: { floor: ['rubble', 'candles', 'books', 'bucket', 'boxes', 'sack', 'bottles', 'broom'], wall: [], high: [], decals: [], ground: ['grime', 'cracks'], stain: ['cracks', 'drips', 'grime'] },
  grand: { floor: ['plantpot'], wall: [], high: [], decals: [], ground: ['scuffs'], stain: [] },
};

export class Layout {
  constructor(id, look) {
    this.id = id; this.lookName = look; this.seed = hashStr(id); this.r = rng(this.seed);
    this.items = []; this.solids = []; this.lights = []; this.emitters = []; this.extras = []; this.decals = []; this.walls = []; this.marks = {}; this.cams = {}; this.crowd = [];
    this.height = () => 0; this.bounds = { x0: -20, x1: 20, z0: -20, z1: 20 };
    this.indoor = false; this.camDist = 4.2; this.speed = 1; this.reach = 2.2; this.surface = 'grass'; this.amb = null;
  }
  // o: number (yaw) or { y, dy, s, ry, rx, rz, tint, solid, many, shadow, tag }
  put(m, x, z, o = {}) {
    if (typeof o === 'number') o = { ry: o };
    if (!MODELS[m]) throw new Error(`Unknown model ${m} in ${this.id}`);
    const s = o.s ?? 1, ry = o.ry ?? 0, y = (o.y ?? this.height(x, z)) + (o.dy || 0);
    const it = { ...o, m, x, y, z, ry, s }; delete it.solid; delete it.cam; delete it.dy;
    this.items.push(it);
    const sol = o.solid === undefined ? footprint(m) : o.solid;
    if (sol && !o.dy && (o.y === undefined || o.solid || Math.abs(o.y - this.height(x, z)) < 0.5)) { const b = this.solid(x, z, sol, s, ry); if (o.tag) b.tag = o.tag; if (o.cam) b.cam = true; }
    return it;
  }
  solid(x, z, sol, s = 1, ry = 0) {
    const o = typeof sol === 'number' ? { x, z, r: sol * s } : { x, z, hw: sol[0] * s, hd: sol[1] * s, c: Math.cos(ry), s: Math.sin(ry) };
    this.solids.push(o); return o;
  }
  box(mat, x, y, z, w, h, d, o = {}) {
    this.items.push({ ...o, prim: 'box', m: mat, x, y: y + h / 2, z, w, h, d, ry: o.ry || 0, rx: o.rx, rz: o.rz, tint: o.tint, tile: o.tile, tag: o.tag, cast: o.cast, bevel: o.bevel, open: o.open, flat: o.flat });
    if (o.solid) { const b = this.solid(x, z, [w / 2, d / 2], 1, o.ry || 0); b.tag = o.tag; b.cam = o.cam; return b; }
  }
  cyl(mat, x, y, z, r, h, o = {}) {
    this.items.push({ ...o, prim: 'cyl', m: mat, x, y: y + h / 2, z, r, r2: o.r2 ?? r, h, n: o.n || 32, ry: o.ry || 0, rx: o.rx, rz: o.rz, tint: o.tint, tile: o.tile, open: o.open, arc: o.arc, tag: o.tag, cast: o.cast });
    if (o.solid) this.solid(x, z, r);
  }
  ball(mat, x, y, z, r, o = {}) { this.items.push({ ...o, prim: 'ball', m: mat, x, y, z, r, sx: o.sx ?? 1, sy: o.sy ?? 1, sz: o.sz ?? 1, tint: o.tint, half: o.half, inside: o.inside, bump: o.bump, tag: o.tag }); }
  light(x, y, z, color = 0xffb060, i = 12, range = 12, o = {}) { const l = { x, y, z, color, i, range, ...(o === true ? { flicker: true } : o) }; this.lights.push(l); return l; }
  emit(kind, x, y, z, s = 1, color, tag) { this.emitters.push({ kind, x, y, z, s, color, tag }); }
  // A tagged fire waits for its cue.
  fire(x, y, z, s = 1, i = 14, tag) { this.emit('fire', x, y, z, s, undefined, tag); this.light(x, y + 0.7 * s, z, 0xff8030, i * s, 10 + 6 * s, { flicker: true, tag }); }
  extra(k, o) { this.extras.push({ k, ...o }); return o; }
  // A decal on a wall facing `ry`, or flat on the floor when `ry` is null.
  decal(k, x, y, z, size, ry = null, o = {}) {
    const [w, h] = Array.isArray(size) ? size : [size, size];
    this.decals.push({ k, x, y, z, w, h, ry: ry ?? 0, floor: ry === null, spin: o.spin ?? (ry === null ? this.r() * 6.283 : 0), tint: o.tint, a: o.a ?? 1, ground: o.ground });
  }
  shaft(x, y, z, tx, ty, tz, r, color = 0xffe0b0, a = 0.12) { this.extra('shaft', { x, y, z, tx, ty, tz, r, color, a }); }

  // Take away what an earlier builder placed. Solids stay unless `solids` is given.
  strip(f, solids) { this.items = this.items.filter(i => !f(i)); if (solids) { this.solids = this.solids.filter(s => !solids(s)); this.grid = null; } return this; }
  // Show another model wherever `from` stands, keeping its place and collision.
  swap(from, to, o) { if (!MODELS[to]) throw new Error(`Unknown model ${to} in ${this.id}`); for (const i of this.items) if (i.m === from && !i.prim) Object.assign(i, { m: to }, o); return this; }

  // A named place. `face` is a yaw or a point [x, z] to look at.
  mark(name, x, z, face, o = {}) {
    const yaw = Array.isArray(face) ? Math.atan2(face[0] - x, face[1] - z) : face;
    this.marks[name] = { x, z, yaw, ...o }; return this.marks[name];
  }
  cam(name, pos, at, fov = 50, tall) { this.cams[name] = { pos, at, fov, tall: tall && { pos: tall[0], at: tall[1], fov: tall[2] || 70 } }; }
  // Where the player starts, looking toward [x, z].
  start(x, z, face = [0, 0], y) { this.spawn = { x, z, y, face }; return this; }
  // A place to go for a task. o: { h, reach, auto, gaze: [x, y, z], work, hazard }
  goal(id, x, z, o = {}) { this.marks[id] = { x, z, ...o, goal: true }; return this.marks[id]; }
  // A place for one of the cast, or for anyone.
  spot(id, x, z, face, o = {}) { return this.mark('@' + id, x, z, face, o); }
  // A point in the air, for weightless scenes and things to look at.
  at(id, x, y, z, o = {}) { this.marks[id] = { x, y, z, ...o, goal: true }; return this.marks[id]; }
  area(x0, x1, z0, z1) { this.bounds = { x0, x1, z0, z1 }; return this; }
  person(model, x, z, yaw, o = {}) { this.crowd.push({ model, x, z, yaw, ...o }); }

  // Chair with a seat mark on it.
  seat(name, model, x, z, face, o = {}) {
    const yaw = Array.isArray(face) ? Math.atan2(face[0] - x, face[1] - z) : face;
    if (model) this.put(model, x, z, { ry: yaw, tag: o.tag, y: o.y, solid: false });
    return this.mark('@' + name, x, z, yaw, { seat: o.seat ?? 0.46, y: o.y, pose: 'sit', stay: true });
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
      if (inside && footprint(m) && (this.near(x, z, o.pad ?? 3) || this.blocked(x, z, 1))) continue;
      this.put(m, x, z, { s, ry, many: true, dy: o.dy ?? -0.05, tint: o.tint ?? [v, v, v], shadow: o.shadow, solid: false });
      if (inside && !o.ghost && footprint(m)) this.solid(x, z, footprint(m), s, ry);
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
  inside(h, o = {}) { this.indoor = true; this.ceil = h; this.camDist = o.cam ?? 3.2; this.speed = o.speed ?? 0.7; this.reach = o.reach ?? 1.7; this.surface = o.surface || 'wood'; return this; }
  // A wall from (x0,z0) to (x1,z1), axis aligned, with door gaps given as [centre, width, height].
  wall(mat, x0, z0, x1, z1, h, o = {}) {
    const t = o.t ?? 0.2, alongX = Math.abs(x1 - x0) > Math.abs(z1 - z0), a0 = alongX ? Math.min(x0, x1) : Math.min(z0, z1), a1 = alongX ? Math.max(x0, x1) : Math.max(z0, z1);
    const seg = (a, b, y = 0, hh = h, solid = true) => {
      if (b - a < 0.01) return; const c = (a + b) / 2, opt = { tint: o.tint, tile: o.tile || 2.5, solid: solid && o.solid !== false, cam: true, flat: true };
      if (alongX) this.box(mat, c, y, z0, b - a, hh, t, opt); else this.box(mat, x0, y, c, t, hh, b - a, opt);
      if (y === 0 && !o.bare) this.walls.push({ alongX, a, b, at: alongX ? z0 : x0, t, h, rib: o.tech ? 2.4 : 0, out: o.tech ? 0.012 : o.dado ? 0.02 : 0.006 });
      if (o.trim && y === 0) { const tr = { tint: o.trim }; if (alongX) this.box('wood', c, 0, z0, b - a, 0.16, t + 0.05, tr); else this.box('wood', x0, 0, c, t + 0.05, 0.16, b - a, tr); }
      const band = (mat, yy, hh, e, tint) => { if (alongX) this.box(mat, c, yy, z0, b - a, hh, t + e, { tint }); else this.box(mat, x0, yy, c, t + e, hh, b - a, { tint }); };
      if (o.tech && y === 0) { // kick plate, rail and a line of light
        band('metal', 0, 0.22, 0.08, o.tech); band('metal', 1.0, 0.06, 0.06, o.tech); band('metal', h - 0.3, 0.3, 0.12, o.tech);
        if (o.strip) band('glow', h - 0.34, 0.03, 0.1, o.strip);
        for (let u = a + 1.2; u < b - 0.6; u += 2.4) { if (alongX) this.box('metal', u, 0.22, z0, 0.12, h - 0.52, t + 0.07, { tint: o.tech }); else this.box('metal', x0, 0.22, u, t + 0.07, h - 0.52, 0.12, { tint: o.tech }); }
      }
      if (o.dado && y === 0) { const tr = { tint: o.dadoTint, tile: 1.5 }; if (alongX) this.box(o.dado, c, 0, z0, b - a, 0.95, t + 0.03, tr); else this.box(o.dado, x0, 0, c, t + 0.03, 0.95, b - a, tr); }
      const strip = (yy, hh, e, tint) => { if (alongX) this.box('wood', c, yy, z0, b - a, hh, t + e, { tint }); else this.box('wood', x0, yy, c, t + e, hh, b - a, { tint }); };
      if (o.dado && y === 0) strip(0.95, 0.05, 0.07, o.trim ?? o.dadoTint);
      if (o.crown) strip(h - 0.12, 0.12, 0.1, o.crown);
    };
    let a = a0 - t / 2;
    for (const [c, w, gh = 2.3] of (o.gaps || []).slice().sort((p, q) => p[0] - q[0])) { seg(a, c - w / 2); seg(c - w / 2, c + w / 2, gh, h - gh, false); a = c + w / 2; }
    seg(a, a1 + t / 2);
  }
  shell(x0, x1, z0, z1, h, o = {}) {
    const cx = (x0 + x1) / 2, cz = (z0 + z1) / 2, w = x1 - x0, d = z1 - z0, g = o.gaps || {};
    this.box(o.floor || 'floor', cx, -0.3, cz, w + 0.4, 0.3, d + 0.4, { tint: o.ftint, tile: o.ftile || 2.5, flat: true });
    if (o.ceil !== false) this.box(o.ceil || 'plaster', cx, h, cz, w + 0.4, 0.3, d + 0.4, { tint: o.ctint ?? 0xd8d0c0, tile: 3, flat: true });
    const W = (k, ...p) => { if (g[k] !== null) this.wall(o.wall || 'plaster', ...p, h, { ...o, gaps: g[k] }); };
    W('n', x0, z0, x1, z0); W('s', x0, z1, x1, z1); W('w', x0, z0, x0, z1); W('e', x1, z0, x1, z1);
    return this;
  }
  room(w, d, h, o = {}) { this.inside(h, o); this.area(-w / 2, w / 2, -d / 2, d / 2); this.shell(-w / 2, w / 2, -d / 2, d / 2, h, o); return this; }
  round(r, h, o = {}) {
    this.inside(h, o); this.circle = r - 0.4; this.area(-r, r, -r, r);
    this.cyl(o.floor || 'marble', 0, -0.3, 0, r + 0.5, 0.3, { n: 64, tint: o.ftint, tile: 4 });
    if (o.wall) this.cyl(o.wall, 0, 0, 0, r, h, { n: 64, open: true, tint: o.tint, tile: o.tile || 4 });
    return this;
  }

  // Furnish the leftover edges of a room: small things along the walls, fittings on them, wear over them.
  dress(kind, k = 1) {
    const C = CLUTTER[kind], r = rng(this.seed + 101), b = this.bounds; if (!C) return this;
    const taken = this.items.filter(i => !i.prim && !i.clutter).map(i => ({ x: i.x, z: i.z, y: i.y, r: footprint(i.m) ? (typeof footprint(i.m) === 'number' ? footprint(i.m) : Math.max(...footprint(i.m))) * (i.s || 1) : 0.7 }));
    const clear = (x, z, pad) => !taken.some(t => Math.hypot(t.x - x, t.z - z) < t.r + pad) && !this.near(x, z, 0.9) && !this.decals.some(d => !d.floor && Math.hypot(d.x - x, d.z - z) < d.w / 2 + pad);
    for (const w of this.walls) for (const s of [-1, 1]) {
      const face = w.at + s * w.t / 2, mid = (w.a + w.b) / 2;
      const at = (u, d) => (w.alongX ? [u, face + s * d] : [face + s * d, u]);
      const [mx, mz] = at(mid, 0.5); if (mx < b.x0 || mx > b.x1 || mz < b.z0 || mz > b.z1) continue;
      const ry = w.alongX ? (s > 0 ? 0 : Math.PI) : s * Math.PI / 2, len = w.b - w.a;
      for (let u = w.a + r.range(0.5, 1.2); u < w.b - 0.5; u += r.range(0.9, 2.2) / k) {
        if (w.rib) { const q = (u - w.a) % w.rib; if (Math.abs(q - 1.2) < 0.55) u += 1.8 - q; if (u > w.b - 0.5) break; }
        const roll = r(), [x, z] = at(u, 0.3), [fx, fz] = at(u, 0.012), [px, pz] = at(u, w.out);
        if (!clear(x, z, 0.35) || this.blocked(x, z, 0.15)) continue;
        if (roll < 0.4 && C.floor.length) { this.put(r.pick(C.floor), x, z, { ry: ry + r.range(-0.3, 0.3), solid: false, clutter: true, many: true }); taken.push({ x, z, r: 0.4 }); }
        else if (roll < 0.62 && C.wall.length) { const wm = r.pick(C.wall); this.put(wm, fx, fz, { y: wm === 'conduit' ? 1.4 : wm === 'wallbox' ? 1.35 : wm === 'switchplate' ? 1.25 : r.range(1.2, 1.45), ry, solid: false, clutter: true, many: true }); taken.push({ x, z, r: 0.3 }); }
        else if (roll < 0.85 && C.decals.length) { const d = r.pick(C.decals); this.decal(d, px, r.range(1.5, Math.max(1.55, Math.min(2.0, w.h - 0.75))), pz, d === 'poster' ? 1.0 : r.range(0.4, 0.7), ry, { a: 0.85 }); taken.push({ x, z, r: 0.3 }); }
        else if (C.stain.length) { const s2 = Math.min(r.range(0.9, 1.6), w.rib ? 1.2 : 1.6, len - 0.4); if (s2 > 0.5 && u - s2 / 2 > w.a && u + s2 / 2 < w.b) this.decal(r.pick(C.stain), px, Math.max(s2 / 2, r.range(0.6, 1.6)), pz, s2, ry, { a: r.range(0.35, 0.7) }); }
      }
      if (C.high.length && len > 4.5 && w.h >= 3.2) for (let u = w.a + 2.2; u < w.b - 2; u += 4) if (r() < 0.6) { const [x, z] = at(u, 0.06); this.put(r.pick(C.high), x, z, { y: w.h - 0.75, ry, s: 1, sv: [1, 0.7, 0.8], solid: false, clutter: true, many: true }); }
    }
    const n = Math.round(Math.min(24, (b.x1 - b.x0) * (b.z1 - b.z0) / 8) * k);
    for (let i = 0; i < n && C.ground.length; i++) {
      const d = r.pick(C.ground), x = r.range(b.x0 + 0.6, b.x1 - 0.6), z = r.range(b.z0 + 0.6, b.z1 - 0.6), paint = d === 'hazard' || d === 'chevrons';
      if (paint && r() < 0.6) continue;
      this.decal(d, x, 0.004, z, paint ? 1.2 : r.range(1, 2.4), null, { a: paint ? 0.7 : r.range(0.3, 0.6), spin: paint ? Math.round(r() * 4) * Math.PI / 2 : undefined });
    }
    return this;
  }
  // Small debris gathered in drifts over open ground.
  litter(models, n, area, o = {}) {
    const r = rng(this.seed + 202 + this.items.length), [x0, x1, z0, z1] = area;
    for (let c = 0; c < Math.ceil(n / 6); c++) {
      const cx = r.range(x0, x1), cz = r.range(z0, z1), m = r.pick([].concat(models)), sp = r.range(0.6, 2);
      for (let i = 0; i < 6; i++) {
        const x = cx + r.range(-sp, sp), z = cz + r.range(-sp, sp), s = r.range(o.s0 ?? 0.5, o.s1 ?? 1.3), v = r.range(0.8, 1.15);
        if (o.skip?.(x, z) || this.blocked(x, z, 0.2) || this.near(x, z, 0.6)) continue;
        this.put(m, x, z, { s, ry: r() * 6.283, dy: -0.02, many: true, shadow: false, solid: false, clutter: true, tint: [v, v, v] });
      }
    }
    for (let i = 0; i < (o.decals ? Math.round(n / 8) : 0); i++) {
      const x = r.range(x0, x1), z = r.range(z0, z1); if (o.skip?.(x, z)) continue;
      this.decal(r.pick(o.decals), x, 0, z, r.range(1.5, 3.5), null, { a: r.range(0.4, 0.8), ground: true });
    }
    return this;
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
    const n = Math.ceil(Math.hypot(bx - ax, bz - az) / 0.3), q = { x: 0, z: 0 };
    for (let i = 1; i < n; i++) {
      const t = i / n, x = lerp(ax, bx, t), z = lerp(az, bz, t);
      if (this.blocked(x, z, rad)) return false;
      if (this.shape || this.path) { q.x = x; q.z = z; this.confine(q, 0.2); if (Math.abs(q.x - x) + Math.abs(q.z - z) > 0.05) return false; }
    }
    return true;
  }
  // Waypoints around obstacles, found on a coarse grid.
  route(ax, az, bx, bz) {
    if (!this.shape && !this.path && this.clear(ax, az, bx, bz)) return [{ x: bx, z: bz }];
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
