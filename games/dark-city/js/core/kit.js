// Builds a set. The same calls describe collision for the simulation and
// geometry for the view, so a set can be played with or without a renderer.
//
// Coordinates: metres. For boxes and props, y is the base. Yaw 0 faces +z.
import { World, solid } from './world.js';
import { City } from './city.js';
import { PROPS } from './vocab.js';
import { rng } from './util.js';

const SOFT = new Set(['rug', 'bulb', 'lampTable', 'lampDesk', 'chandelier', 'sconce', 'ceilingLamp', 'curtains', 'beads', 'window', 'windowBlinds', 'frame', 'wallMirror', 'clockWall', 'sheet', 'door', 'doorGlass', 'doorDouble', 'doorCell', 'elevator', 'stairs']);
const WALL = new Set(['frame', 'wallMirror', 'clockWall', 'sconce', 'window', 'windowBlinds']);
const HANG = new Set(['bulb', 'chandelier', 'ceilingLamp']);

export class Kit {
  constructor(def = {}, opts = {}) {
    this.def = def; this.opts = opts;
    this.world = new World();
    this.ops = []; this.into = this.ops;
    this.marks = {}; this.things = {}; this.shots = {}; this.paths = {};
    this.rand = rng(def.id || 'set');
    this.y = 0; // current floor height for helpers that omit y
    this.interior = def.interior ?? true;
    this.surface = def.surface || (this.interior ? 'stepWood' : 'step');
    this.bounds = null; this.ceil = 3.2;
    this.extra = {};
  }

  op(o) { this.into.push(o); return o; }
  // Changes set-level fields (look, lookOpts, env, post, ...) for this build only.
  vary(o) { this.def = { ...this.def, ...o }; if (o.interior !== undefined) this.interior = o.interior; if (o.surface) this.surface = o.surface; return this.def; }
  // Removes drawn entries that match, leaving collision alone. Used when redressing a set.
  strip(pred, list = this.into) { let n = 0; for (const o of list) if (!pred(o)) list[n++] = o; const gone = list.length - n; list.length = n; return gone; }
  // Runs fn with everything it draws going into an existing thing.
  within(name, fn) { const th = this.things[name], prev = this.into, py = this.y; this.into = th.ops; this.y = 0; try { fn(this, th); } finally { this.into = prev; this.y = py; } return th; }

  // ---------------------------------------------------------------- shapes
  // A box standing on y. o: yaw, rx, rz, solid, cam, color, round, mat options in m.
  box(x, y, z, w, h, d, mat = 'plaster', o = {}) {
    const s = (o.solid ?? (h > 0.25 || o.floor)) && this.into === this.ops ? this.world.add(solid(x, y, z, w, h, d, o)) : null;
    if (mat) this.op({ ...o, t: 'box', x, y, z, w, h, d, mat });
    return s;
  }
  // Invisible wall.
  block(x, y, z, w, h, d, o = {}) { return this.world.add(solid(x, y, z, w, h, d, { cam: false, see: true, ...o })); }
  cyl(x, y, z, r, h, mat = 'iron', o = {}) {
    if (o.solid && this.into === this.ops) this.world.add(solid(x, y, z, r * 1.7, h, r * 1.7, o));
    return this.op({ ...o, t: 'cyl', x, y, z, r, r2: o.r2 ?? r, h, mat });
  }
  ball(x, y, z, r, mat = 'brass', o = {}) { return this.op({ ...o, t: 'ball', x, y, z, r, mat }); }
  // A floor slab whose top is at y.
  floor(x0, z0, x1, z1, mat = 'floorboards', o = {}) {
    const y = o.y ?? this.y, th = o.th ?? 0.3;
    return this.box((x0 + x1) / 2, y - th, (z0 + z1) / 2, Math.abs(x1 - x0), th, Math.abs(z1 - z0), mat, { solid: true, floor: true, cam: true, ...o });
  }
  // A wall from (x0,z0) to (x1,z1). gaps: [[centre along wall, width, height=2.2, sill=0], ...]
  wall(x0, z0, x1, z1, mat = 'plaster', o = {}) {
    const L = Math.hypot(x1 - x0, z1 - z0), ux = (x1 - x0) / L, uz = (z1 - z0) / L;
    const h = o.h ?? this.ceil, th = o.th ?? 0.2, y = o.y ?? this.y, yaw = Math.atan2(-uz, ux);
    const seg = (a, b, y0, y1, extra = {}) => {
      if (b - a < 0.01 || y1 - y0 < 0.01) return;
      const m = (a + b) / 2;
      this.box(x0 + ux * m, y + y0, z0 + uz * m, b - a, y1 - y0, th, mat, { yaw, m: o.m, color: o.color, cam: true, solid: o.solid ?? true, ...extra });
      if (o.trim && y0 === 0) this.box(x0 + ux * m, y, z0 + uz * m, b - a, o.trimH ?? 0.9, th + 0.05, o.trim, { yaw, solid: false });
    };
    let at = 0;
    for (const [c, w, gh = 2.2, sill = 0] of [...(o.gaps || [])].sort((p, q) => p[0] - q[0])) {
      seg(at, c - w / 2, 0, h);
      if (sill > 0) seg(c - w / 2, c + w / 2, 0, sill);
      seg(c - w / 2, c + w / 2, sill + gh, h);
      at = c + w / 2;
    }
    seg(at, L, 0, h);
  }
  // Four walls, floor and ceiling. gaps per side: { n: [...], s, e, w } where n is -z, s +z, e +x, w -x,
  // and gap centres are measured from the room's centre along that wall.
  room(x0, z0, x1, z1, o = {}) {
    const h = o.h ?? 3.2, y = o.y ?? this.y, wall = o.wall || 'wallpaper', W = x1 - x0, D = z1 - z0;
    this.ceil = h;
    const g = (side, len) => (o[side] || []).map(([c, w = 1.1, gh, sill]) => [c + len / 2, w, gh, sill]);
    const wo = { h, y, trim: o.trim, trimH: o.trimH, m: o.m, color: o.color, th: o.th };
    if (o.floor !== null) this.floor(x0, z0, x1, z1, o.floor || 'floorboards', { y });
    if (o.ceil !== null) this.box((x0 + x1) / 2, y + h, (z0 + z1) / 2, W, 0.2, D, o.ceil || 'plaster', { solid: true, cam: true, walk: false, roof: true });
    if (o.n !== false) this.wall(x0, z0, x1, z0, wall, { ...wo, gaps: g('n', W) });
    if (o.s !== false) this.wall(x0, z1, x1, z1, wall, { ...wo, gaps: g('s', W) });
    if (o.w !== false) this.wall(x0, z0, x0, z1, wall, { ...wo, gaps: g('w', D) });
    if (o.e !== false) this.wall(x1, z0, x1, z1, wall, { ...wo, gaps: g('e', D) });
    this.grow(x0, y, z0, x1, y + h, z1);
    return this;
  }
  grow(x0, y0, z0, x1, y1, z1) {
    const b = this.bounds;
    this.bounds = b ? [Math.min(b[0], x0), Math.min(b[1], y0), Math.min(b[2], z0), Math.max(b[3], x1), Math.max(b[4], y1), Math.max(b[5], z1)] : [x0, y0, z0, x1, y1, z1];
  }
  // Stairs rising `rise` over `run` metres from (x, y, z) in direction yaw.
  stairs(x, y, z, w, run, rise, yaw = 0, mat = 'wood', o = {}) {
    const cx = x + Math.sin(yaw) * run / 2, cz = z + Math.cos(yaw) * run / 2;
    this.world.add(solid(cx, y - 0.3, cz, w, rise + 0.3, run, { yaw, ramp: rise, cam: false }));
    if (mat) {
      const n = Math.max(2, Math.round(rise / 0.18));
      for (let i = 0; i < n; i++) {
        const d = (i + 0.5) * run / n, top = (i + 1) * rise / n, th = o.open ? 0.06 : top;
        this.op({ t: 'box', x: x + Math.sin(yaw) * d, y: y + top - th, z: z + Math.cos(yaw) * d, w, h: th, d: run / n, mat, yaw });
      }
    }
  }

  // ---------------------------------------------------------------- furniture
  // A shared prop. Wall props hang with their base at o.y; hanging lamps hang from o.y or the ceiling.
  prop(id, x, z, yaw = 0, o = {}) {
    const [w, h, d] = PROPS[id] || [0.5, 0.5, 0.5], k = o.s || 1;
    let y = o.y ?? this.y;
    if (HANG.has(id)) y = (o.y ?? this.y + this.ceil) - h * k;
    else if (WALL.has(id) && o.y === undefined) y = this.y + (id.startsWith('window') ? 0.9 : 1.3);
    if ((o.solid ?? (!SOFT.has(id) && h * k > 0.4 && y < this.y + 0.5)) && this.into === this.ops) this.world.add(solid(x, y, z, w * k * 0.9, h * k, d * k * 0.9, { yaw, cam: h > 1.5 }));
    return this.op({ ...o, t: 'prop', id, x, y, z, yaw });
  }
  // A prop resting on top of another.
  on(base, id, dx = 0, dz = 0, yaw = 0, o = {}) {
    const h = (PROPS[base.id]?.[1] ?? base.h ?? 0.75) * (base.s || 1), c = Math.cos(base.yaw || 0), s = Math.sin(base.yaw || 0);
    return this.prop(id, base.x + dx * c + dz * s, base.z - dx * s + dz * c, (base.yaw || 0) + yaw, { ...o, y: base.y + (o.top ?? h), solid: false });
  }
  street(id, x, z, yaw = 0, o = {}) {
    if (o.solid ?? !/fireEscape|billboard/.test(id)) this.world.add(solid(x, o.y ?? this.y, z, o.w || (id === 'newsstand' || id === 'subwayEntrance' ? 2.4 : id === 'bench' ? 1.6 : 0.5), 1.5, o.d || (id === 'subwayEntrance' ? 4 : 0.6), { yaw, cam: false }));
    return this.op({ ...o, t: 'street', id, x, y: o.y ?? this.y, z, yaw });
  }
  car(kind, x, z, yaw = 0, o = {}) {
    const [w, h, d] = { bus: [2.5, 3, 10], truck: [2.3, 2.8, 6.5], train: [3, 3.6, 16], boat: [1.4, 0.6, 3.6], ferry: [10, 8, 40] }[kind] || [1.9, 1.6, 4.8];
    if ((o.solid ?? true) && this.into === this.ops) this.world.add(solid(x, o.y ?? this.y, z, w, h, d, { yaw, cam: true }));
    return this.op({ ...o, t: 'car', id: kind, x, y: o.y ?? this.y, z, yaw });
  }
  model(path, x, y, z, yaw = 0, o = {}) { return this.op({ ...o, t: 'model', path, x, y, z, yaw }); }
  clutter(theme, x0, z0, x1, z1, o = {}) { return this.op({ t: 'clutter', theme, area: [x0, z0, x1, z1], y: this.y, ...o }); }
  // Lettering on a sign. Faces +z before yaw.
  sign(text, x, y, z, yaw = 0, o = {}) { return this.op({ ...o, t: 'sign', text, x, y, z, yaw }); }
  // A painted picture drawn by the view: kind is one of the built-in pictures or a function(ctx, w, h).
  picture(kind, x, y, z, w, h, yaw = 0, o = {}) { return this.op({ ...o, t: 'pic', kind, x, y, z, w, h, yaw }); }

  // ---------------------------------------------------------------- light and air
  light(x, y, z, o = {}) { return this.op({ t: 'light', type: o.target ? 'spot' : 'point', pos: [x, y, z], color: 0xffc890, intensity: 12, range: 10, ...o }); }
  // A lamp prop with its light.
  lamp(id, x, z, o = {}) {
    const p = this.prop(id, x, z, o.yaw || 0, o);
    const h = PROPS[id][1], ly = HANG.has(id) ? p.y - 0.1 : p.y + h * 0.8;
    this.light(x, ly, z, { intensity: o.i ?? 10, range: o.range ?? 9, color: o.glow ?? 0xffc080, flicker: o.flicker, shadow: o.shadow, priority: o.priority });
    return p;
  }
  shaft(pos, dir, o = {}) { return this.op({ t: 'shaft', pos, dir, length: 6, radius: 1, color: 0xbfd0ff, intensity: 0.5, ...o }); }
  decal(kind, x, y, z, size = 1, o = {}) { return this.op({ ...o, t: 'decal', kind, pos: [x, y, z], normal: o.n || [0, 1, 0], size }); }
  emit(kind, x, y, z, o = {}) { return this.op({ t: 'emit', kind, pos: [x, y, z], ...o }); }
  water(kind, x, y, z, w, d, o = {}) { return this.op({ t: 'water', kind, pos: [x, y, z], size: [w, d], ...o }); }
  crowd(n, x0, z0, x1, z1, o = {}) { return this.op({ t: 'crowd', n, area: [x0, z0, x1, z1], ...o }); }
  vista(kind, o = {}) { return this.op({ t: 'vista', kind, ...o }); }
  // Custom three.js content: fn(ctx) where ctx = { THREE, R, root, fx, props, cast, city, game, thing }.
  // May return { update(dt, t), set(v, thing), dispose() } or a promise of one.
  draw(fn) { return this.op({ t: 'draw', fn }); }

  // ---------------------------------------------------------------- places
  mark(name, x, z, yaw = 0, y = this.y) { this.marks[name] = { p: [x, y, z], yaw }; return this.marks[name]; }
  // A mark on the roof of a building, following it as it moves.
  roof(name, b, dx = 0, dz = 0, yaw = 0) { this.marks[name] = { b, dx, dz, yaw, p: [0, 0, 0] }; return this.marks[name]; }
  path(name, pts) { this.paths[name] = pts.map(p => (p.length === 2 ? [p[0], this.y, p[1]] : p)); return this.paths[name]; }
  shot(name, pos, at, o = {}) { this.shots[name] = { pos, at, ...o }; return this.shots[name]; }
  // Limits where the player may walk.
  area(x0, z0, x1, z1) { this.world.bounds = [x0, z0, x1, z1]; this.grow(x0, this.y, z0, x1, this.y + 20, z1); }

  // ---------------------------------------------------------------- things that change
  // build(k) draws the thing around its own origin. As v goes 0..1 the thing
  // moves by `move`, turns by `turn` [rx, ry, rz] and scales toward `scale`.
  // o: at [x,y,z], yaw, v, show, solid [w,h,d], solidWhen 'off'|'on'|'always', size (for aiming), lift (aim height), on (building id).
  thing(name, o, build) {
    const th = { name, pos: (o.at || [0, this.y, 0]).slice(), yaw: o.yaw || 0, v: o.v || 0, show: o.show ?? true, ops: [], size: o.size || 0.5, lift: o.lift ?? 0, ...o };
    th.pos = (o.at || [0, this.y, 0]).slice(); th.home = th.pos.slice(); th.v0 = th.v; th.show0 = th.show;
    if (o.solid) {
      const [w, h, d] = o.solid;
      th.body = this.world.add(solid(th.pos[0], th.pos[1], th.pos[2], w, h, d, { yaw: th.yaw, cam: o.cam ?? h > 1.5, tag: name }));
      th.bodyH = h;
    }
    if (build) { const prev = this.into, py = this.y; this.into = th.ops; this.y = 0; build(this, th); this.into = prev; this.y = py; }
    this.things[name] = th; syncThing(th);
    return th;
  }
  // Shorthand: a single prop as a thing.
  item(name, id, x, y, z, yaw = 0, o = {}) {
    const [w, h, d] = PROPS[id] || [0.4, 0.4, 0.4];
    return this.thing(name, { at: [x, y, z], yaw, lift: h / 2, size: Math.max(w, h, d) / 2, prop: id, ...o }, k => k.prop(id, 0, 0, 0, { y: HANG.has(id) ? h : 0, solid: false, variant: o.variant, color: o.color, s: o.s }));
  }
  // A door hinged at its left edge; v = 1 swings it open.
  door(name, x, z, yaw = 0, o = {}) {
    const id = o.id || 'door', [w, h] = PROPS[id];
    return this.thing(name, { at: [x, o.y ?? this.y, z], yaw, solid: [w, h, 0.2], solidWhen: 'off', lift: 1.2, size: 0.8, swing: o.swing ?? 1.7, hinge: w / 2, ...o },
      k => k.prop(id, 0, 0, 0, { y: 0, variant: o.variant, color: o.color }));
  }

  city(def) {
    this.world.city = new City(def);
    if (def.ground !== undefined) this.world.ground = def.ground;
    this.cityOpts = def.view || {};
    return this.world.city;
  }
}

// Keeps a thing's collider with it.
export function syncThing(th) {
  const b = th.body; if (!b) return;
  const m = th.move || [0, 0, 0], v = th.v;
  b.x = th.pos[0] + m[0] * v; b.z = th.pos[2] + m[2] * v;
  b.y0 = th.pos[1] + m[1] * v; b.y1 = b.y0 + th.bodyH;
  const when = th.solidWhen || 'always';
  b.on = th.show && (when === 'always' || (when === 'off' ? v < 0.5 : v >= 0.5));
}
export function thingPos(th, out = [0, 0, 0]) {
  const m = th.move, v = th.v;
  out[0] = th.pos[0] + (m ? m[0] * v : 0); out[1] = th.pos[1] + (m ? m[1] * v : 0); out[2] = th.pos[2] + (m ? m[2] * v : 0);
  return out;
}

export function buildSet(def, opts) {
  const k = new Kit(def, opts);
  def.build(k, opts || {});
  if (def.bounds) k.bounds = def.bounds;
  k.bounds ||= [-30, 0, -30, 30, 30, 30];
  return k;
}
