// Layout of every place. Pure data shared by movement, battles and scenery.
// The default camera looks toward -z, so tall scenery stands behind and beside the clearing.
import { rng, hashStr, fbm, noise, clamp, smooth, lerp } from './util.js';
import { T } from './tuning.js';
import { GODS } from './data.js';
import { SITES } from '../story/index.js';

// Footprints: radius or [half width, half depth].
const SOLID = {
  tree1: 1.1, tree2: 0.9, tree3: 0.4, tree4: 0.4, deadtree: 0.35, palm1: 0.3, palm2: 0.3, rock1: 1.1, rock2: 1.2, rock3: 0.9, rock4: 1, boulder: 0.6, boulder2: 1.1, cliffrock: 2, log: [1.9, 0.4], stump: 0.6, roots: 1.4,
  spire: 1.6, crag: 4.5, coral: 0.6, thorns: [2.2, 0.8], ribs: [3, 5], bigskull: [1.3, 2.2], nest: 1.2, vent: 1.3, bamboo: 1,
  barrel: 0.38, crate: [0.4, 0.2], crate2: [0.26, 0.58], crates: [1, 0.6], table: [0.74, 0.46], armchair: 0.42, cabinet: [0.86, 0.56], cannon: [0.6, 1.1], firepit: 0.7, chest: [0.57, 0.31],
  lantern: 0.15, shelf: [0.69, 0.29], desk: [0.9, 0.46], hearth: [1.4, 0.6], stall: [1.6, 1], stall2: [1.6, 1], house1: [4, 3.5], house2: [3.5, 3.3], house3: [4.5, 3.5], house4: [3, 3], house5: [3.7, 3],
  dome: 4.8, hut: 2.6, shack: [2, 1.9], tent: [1.4, 1.7], seatlog: [1, 0.22], palisade: [3, 0.3], tower: [2, 2], banner: 0.15, cart: [1, 1.4], minecart: [0.9, 1.2], fountain: 2.4, brazier: 0.5, well: 1.2,
  sacks: 0.7, weaponrack: [0.9, 0.25], signpost: 0.2, cage: [0.9, 0.9], wreck: [2.5, 7], goblinhut: 1.6, statue: 0.8, idol: 0.7, shrine: [1.3, 0.9], kingstatue: [2.5, 2.5],
  clock: [0.38, 0.26], gate: [1.9, 0.2], gstatue: 1.1, pillar: 0.8, brokenpillar: 0.9, rubble: 1.1, door: [2.1, 0.55], stairs: [2.1, 1.8], sarcophagus: [0.9, 1.6], obelisk: [1.7, 1.7], pedestal: 0.5,
  altar: [1.7, 1], devilface: [2, 0.7], urn: 0.6, amphora: 0.3, hoard: 2.6, throne: [1.3, 1.1], mirror: [1.1, 0.4], crystal: 0.8, console: [0.9, 0.45], orrery: 1.5, anvil: [0.8, 0.4], forge: [1.7, 1.2],
  cauldron: 0.9, candlestand: 0.25, tablet: [0.9, 0.4], pool: 2, bottle: 0.35, dolls: [0.8, 0.25], chariot: [1.1, 1.2], mastodon: [1.5, 2.3], warrior: 0.4, crocman: [3, 3], ziggurat: [12, 12], ruinwall: [4, 0.5], skullpile: 0.9,
  vase: 0.25, ladder: 0.5, windtotem: 0.3, planter: [1.7, 0.8], crane: 1.2, jollyroger: 0.2, logpen: [2.1, 2.1], phylacteries: [3, 0.5], maskguard: 1.0, rockpool: 2.1, belvedere: 6.5,
};
// Set pieces of the wilds, kept in a kit of their own.
export const WILDS = new Set('firefinger gorgebridge gorgecliff coralcliff maskguard seabones ammonite dragonbones rockpool skullgate ruinhut haghut longship iceshards mezrotemple sunkendome frogshrine belvedere omuruin tombgate cradle'.split(' '));
for (const g of Object.values(GODS)) SOLID[g.idol] = 0.95;
const MARKS = { vent: ['smoke', 0, 1.2, 0], lantern: ['light', 0.55, 2.33, 0], desk: ['light', 0.5, 1.24, -0.2], hearth: ['fire', 0, 0.3, 0.2], brazier: ['fire', 0, 1.1, 0], forge: ['fire', 0, 1.2, 0.1], cauldron: ['fire', 0, 0.1, 0], torch: ['fire', 0, 0.42, 0.3], candlestand: ['light', 0, 1.9, 0], firepit: ['fire', 0, 0.15, 0], hulltavern: ['smoke', -2, 6.3, -0.8] };

// What stands at each kind of story spot: [model, scale, extra]. Anything else is a living figure.
export const PROPS = {
  anvil: ['anvil'], beacon: ['brazier', 1.6], boat: ['boat', 1.3], bones: ['bones', 1.6], bonethrone: ['throne'], books: ['shelf', 1.2], bottle: ['bottle'], brazier: ['brazier'], cage: ['cage'],
  candles: ['candlestand'], cart: ['cart'], chariot: ['chariot'], chest: ['chest', 1.2], chests: ['chest', 1.2, 'trio'], clock: ['clock'], console: ['console'], coral: ['coral', 1.6], crystal: ['crystal'],
  devilface: ['devilface', 0.8], dolls: ['dolls', 1.2], dome: ['dome', 0.35], door: ['door', 0.8], exit: ['signpost'], fountain: ['fountain', 0.7], frogstatue: ['idol_frog', 1.2], gate: ['gate'],
  hedge: ['thorns'], hoard: ['hoard', 0.6], ladder: ['ladder', 1.3], lake: ['pool', 1, 'dark'], log: ['log', 1.3], mastodon: ['mastodon', 0.8], mirror: ['mirror', 0.8], monkeystatue: ['idol_monkey', 1.2],
  nest: ['nest', 1.2], obelisk: ['obelisk', 0.5], orrery: ['orrery', 0.9], paths: ['tiles3'], pedestal: ['pedestal', 1, 'cube'], pool: ['pool', 0.8], rift: ['vent', 1.3], ring: ['gravityring', 0.6],
  rubble: ['rubble'], sarcophagus: ['sarcophagus', 0.9], seals: ['door', 1, 'seals'], shrine: ['shrine'], snailstatue: ['idol_snail', 1.2], stairs: ['stairs', 0.8], stall: ['stall'], statue: ['statue', 0.7],
  statues: ['warrior', 1, 'trio'], tablet: ['tablet'], tent: ['tent'], terracotta: ['warrior', 1, 'trio'], tiles: ['tiles'], tracks: ['tracks'], urn: ['urn'], vent: ['vent'], wardrobe: ['cabinet'],
  water: ['pool', 0.8, 'water'], waterfall: ['falls'], wreck: ['wreck', 0.5],
};
const FIGURE_AT = { rex: 'kingfeathers', axebeak: 'chick' };
const COMPANION_OF = { faroul: 'gondolo', artus: 'dragonbait', qawasha: 'chwinga' };
export const figureFor = look => (PROPS[look] ? null : FIGURE_AT[look] || look);

export class Layout {
  constructor(id, theme) {
    this.id = id; this.theme = theme; this.seed = hashStr(id); this.r = rng(this.seed);
    this.items = []; this.ops = []; this.solids = []; this.lights = []; this.emitters = []; this.extras = []; this.open = []; this.spots = {}; this.crowd = []; this.seats = [];
    this.height = () => 0; this.bounds = { x0: -13, x1: 13, z0: -11, z1: 11 };
    this.start = { x: 0, z: 8, yaw: Math.PI }; this.arena = { x: 0, z: 0 };
    this.indoor = false; this.surface = 'grass'; this.amb = 'jungle'; this.music = 'jungle'; this.env = 'jungle'; this.cover = 'boulder'; this.torch = 0xff8a3a;
  }
  put(m, x, z, o = {}) {
    if (typeof o === 'number') o = { ry: o };
    const s = o.s ?? 1, ry = o.ry ?? 0, y = (o.y ?? this.height(x, z)) + (o.dy || 0);
    const it = { m, x, y, z, ry, s, tint: o.tint, many: o.many, shadow: o.shadow, rx: o.rx, rz: o.rz, tag: o.tag, spin: o.spin, axis: o.axis, clutter: o.clutter, bob: o.bob };
    this.items.push(it);
    const sol = o.solid === undefined ? SOLID[m] : o.solid;
    if (sol && o.y === undefined) this.solid(x, z, sol, s, ry);
    const k = MARKS[m];
    if (k && o.lit !== false) {
      const c = Math.cos(ry), sn = Math.sin(ry), mx = x + (k[1] * c + k[3] * sn) * s, mz = z + (-k[1] * sn + k[3] * c) * s, my = y + k[2] * s;
      if (k[0] === 'fire') this.fire(mx, my, mz, (m === 'torch' ? 0.35 : m === 'firepit' ? 1.1 : m === 'cauldron' ? 0.5 : 0.7) * s, o.flame);
      else if (k[0] === 'light') this.light(mx, my, mz, 0xffb060, m === 'lantern' ? 10 : 5, 10, true);
      else this.emit('smoke', mx, my, mz, 0.6 * s, 0x6a6460);
    }
    return it;
  }
  solid(x, z, sol, s = 1, ry = 0) {
    const o = typeof sol === 'number' ? { x, z, r: sol * s } : { x, z, hw: sol[0] * s, hd: sol[1] * s, c: Math.cos(ry), s: Math.sin(ry) };
    this.solids.push(o); return o;
  }
  // Architecture, replayed into the Builder.
  op(k, ...a) { this.ops.push([k, ...a]); return this; }
  box(mat, x, y, z, w, h, d, c, o = {}) {
    this.op('box', mat, x, y, z, w, h, d, c, { bev: 0.03, ...o, nosolid: true });
    if (o.solid ?? (h > 0.5 && y < 1.5)) this.solid(x, z, [w / 2, d / 2], 1, o.ry || 0);
    return this;
  }
  cyl(mat, x, y, z, r, h, c, o = {}) { this.op('cyl', mat, x, y, z, r, h, c, { ...o, solid: false }); if (o.solid ?? (h > 0.5 && y < 1.5)) this.solid(x, z, r * 0.95); return this; }
  floor(mat, x, y, z, w, d, c) { return this.op('floor', mat, x, y, z, w, d, c); }
  decal(kind, x, y, z, s, o) { return this.op('decal', kind, x, y, z, s, o); }
  light(x, y, z, color = 0xffb060, i = 12, range = 12, flicker = false) { this.lights.push({ x, y, z, color, i, range, flicker }); }
  emit(kind, x, y, z, s = 1, color) { this.emitters.push({ kind, x, y, z, s, color }); }
  fire(x, y, z, s = 1, color) { this.emit('fire', x, y, z, s, color); this.light(x, y + 0.8 * s + 0.3, z, color ?? this.torch, 16 * Math.max(0.6, s), 11 + 5 * s, true); }
  extra(k, o = {}) { this.extras.push({ k, ...o }); }
  shaft(x, z, r = 1.5, color = 0xffe0b0, a = 0.06) { this.extra('shaft', { x: x - 4, y: 14, z: z - 5, tx: x, ty: 0, tz: z, r, color, a }); }
  person(look, x, z, yaw = 0, o = {}) { this.crowd.push({ look, x, z, yaw, ...o }); }
  // Keep trees out of the way of a landmark.
  clearAround(x, z, r) { this.open.push([x, z, r]); return this; }
  // The establishing shot on arrival.
  view(pos, look, fov = 55, o = {}) { this.vista = { pos, look, fov, ...o }; return this; }
  area(w, d) { this.bounds = { x0: -w, x1: w, z0: -d, z1: d }; this.start.z = d - 2.5; return this; }

  inArena(x, z, pad = 0) { return Math.abs(x - this.arena.x) < T.gridW * T.cellM / 2 + pad && Math.abs(z - this.arena.z) < T.gridH * T.cellM / 2 + pad; }
  nearSpot(x, z, pad) { for (const k in this.spots) { const s = this.spots[k]; if (Math.hypot(x - s.x, z - s.z) < pad + s.r) return true; } return Math.hypot(x - this.start.x, z - this.start.z) < pad + 1.5; }
  scatter(models, n, [x0, x1, z0, z1], o = {}) {
    const r = this.r, list = [].concat(models), b = this.bounds; let placed = 0;
    for (let i = 0; i < n * 6 && placed < n; i++) {
      const x = r.range(x0, x1), z = r.range(z0, z1), m = r.pick(list), s = r.range(o.s0 ?? 0.8, o.s1 ?? 1.25), ry = r() * 6.283, v = 0.85 + r() * 0.3;
      if (o.skip?.(x, z)) continue;
      if (!o.flat && this.keep?.some(k => Math.hypot(k[0] - x, k[1] - z) < k[2])) continue;
      const inside = x > b.x0 - 1.5 && x < b.x1 + 1.5 && z > b.z0 - 1.5 && z < b.z1 + 1.5;
      if (inside && !o.flat && (this.inArena(x, z, 1) || this.nearSpot(x, z, 1.2) || this.blocked(x, z, 0.8))) continue;
      if (o.tall && z > b.z1 - 4 && Math.abs(x) < b.x1 + 10) continue; // keep the near side open to the camera
      if (o.out && inside) continue;
      const y = this.height(x, z); if (o.minY !== undefined && y < o.minY) continue;
      this.put(m, x, z, { s, ry, many: true, dy: o.dy ?? -0.04, tint: o.tint ? o.tint.map(c => c * v) : [v, v, v], shadow: o.shadow, solid: false, clutter: o.flat });
      if (inside && SOLID[m] && !o.flat) this.solid(x, z, SOLID[m], s, ry);
      placed++;
    }
  }
  // Small debris gathered in drifts, thicker along edges and around larger things.
  clutter(models, n, o = {}) {
    if (!models.length) return;
    const r = this.r, b = this.bounds; let placed = 0;
    for (let i = 0; i < n * 4 && placed < n; i++) {
      let x = r.range(b.x0 - 2, b.x1 + 2), z = r.range(b.z0 - 2, b.z1 + 2);
      if (o.edge && r() < 0.7) { if (r() < 0.5) x = (r() < 0.5 ? b.x0 : b.x1) * r.range(0.85, 1); else z = b.z0 * r.range(0.85, 1); }
      if (noise(x * 0.25, z * 0.25, this.seed % 97) < (o.cut ?? 0.4)) continue;
      const k = r.int(1, 3);
      for (let j = 0; j < k; j++) {
        const px = x + r.range(-0.8, 0.8), pz = z + r.range(-0.8, 0.8), v = r.range(0.8, 1.15);
        this.put(r.pick(models), px, pz, { s: r.range(o.s0 ?? 0.6, o.s1 ?? 1.2), ry: r() * 6.283, many: true, solid: false, shadow: false, clutter: true, tint: [v, v, v], dy: o.dy ?? 0 });
        placed++;
      }
    }
  }
  decals(kinds, n, o = {}) {
    const r = this.r, b = this.bounds;
    for (let i = 0; i < n; i++) this.decal(r.pick(kinds), r.range(b.x0, b.x1), (o.y || 0) + 0.005 + i * 0.0004, r.range(b.z0, b.z1), r.range(o.s0 ?? 1.2, o.s1 ?? 3), { ry: r() * 6.283, c: o.c });
  }

  // ---- open country
  land(o = {}) {
    const { amp = 14, freq = 0.012, rim = 60, fn } = o, sd = this.seed % 1000, b = this.bounds;
    this.height = (x, z) => {
      const out = Math.max(Math.abs(x) - b.x1, Math.abs(z) - b.z1, 0);
      let h = out > 0 ? (fbm(x * 0.1, z * 0.1, sd, 2) - 0.5) * 0.8 * smooth(out / 6) : 0;
      const k = smooth((out - (o.margin ?? 6)) / 60);
      if (k > 0) h += (fbm(x * freq, z * freq, sd + 7, 4) - 0.3) * amp * 2 * k;
      if (rim) h += rim * smooth((out - 90) / 350) * (0.4 + fbm(x * 0.004, z * 0.004, sd + 3, 5));
      return fn ? fn(x, z, h, out) : h;
    };
    const path = (x, z) => 1 - smooth((Math.abs(x - Math.sin(z * 0.15) * 2.5) - 1) / 2.5);
    const clearing = (x, z) => 1 - smooth((Math.hypot(x * 0.8, z) - 1 - noise(x * 0.25, z * 0.25, sd) * 6) / 4);
    this.terrain = { a: 'grass', b: 'leaves', rock: 'rock', inner: 45, size: 900, n: 150, forest: 0.8, tintA: [0.72, 0.78, 0.7], tintB: [0.75, 0.78, 0.7], mask: o.mask || ((x, z) => clamp(Math.max(clearing(x, z) * (o.worn ?? 0.75), z > 0 ? path(x, z) * 0.9 : 0) + (noise(x * 0.3, z * 0.3, sd + 1) - 0.5) * 0.6, 0, 1)), shade: (x, z) => 1 - 0.35 * smooth((Math.max(Math.abs(x) - b.x1, Math.abs(z) - b.z1) + 2) / 10), ...o.tex };
    if (o.grass !== false) this.grass = { span: 90, radius: 26, tall: 0.4, density: 0.8, color: 0x2c4418, tip: 0x6a7c3a, mask: (x, z) => (this.height(x, z) < (o.grassMin ?? -0.5) ? 0 : 1 - this.terrain.mask(x, z)), ...o.grass };
    return this;
  }
  jungle(o = {}) {
    this.keep = this.items.filter(i => !i.many && SOLID[i.m]).map(i => { const s = SOLID[i.m]; return [i.x, i.z, (typeof s === 'number' ? s : Math.max(...s)) * i.s + 3]; }).concat(this.ops.filter(p => p[0] === 'box' && p[6] > 1).map(p => [p[2], p[4], Math.max(p[5], p[7]) / 2 + 2])).concat(this.open);
    const k = o.k ?? 1, b = this.bounds, near = [-b.x1 - 14, b.x1 + 14, -b.z1 - 14, b.z1 + 10], minY = o.minY, n = v => Math.round(v * k);
    const edge = (x, z) => Math.max(Math.abs(x) - b.x1, Math.abs(z) - b.z1);
    this.scatter(['tree1', 'tree2'], n(18), [-45, 45, -50, 16], { out: true, tall: true, minY, s0: 0.8, s1: 1.2, skip: (x, z) => edge(x, z) < 5 });
    this.scatter(['treefar'], n(70), [-160, 160, -180, 60], { out: true, tall: true, minY, s0: 1, s1: 1.6, shadow: false, skip: (x, z) => Math.abs(x) < 45 && z > -50 });
    this.scatter(o.mid || ['tree3', 'tree3', 'palm1', 'palm2', 'banana', 'bamboo'], n(30), near, { out: true, tall: true, minY, s0: 0.9, s1: 1.4, skip: (x, z) => edge(x, z) < 1.5 });
    this.scatter(['shrub', 'shrub2', 'shrub', 'bloom', 'banana'], n(46), near, { out: true, minY, s0: 0.8, s1: 1.5, skip: (x, z) => (z > b.z1 - 1 && Math.abs(x) < b.x1) || edge(x, z) > 9 });
    this.scatter(['fern', 'fern2', 'elephant', 'fern', 'elephant'], n(110), [-b.x1 - 6, b.x1 + 6, -b.z1 - 6, b.z1 + 6], { minY, s0: 0.7, s1: 1.5, shadow: false });
    this.scatter(['rock1', 'rock2', 'rock3', 'rock4', 'log', 'stump', 'roots'], n(9), near, { out: true, minY, skip: (x, z) => edge(x, z) > 6 });
    this.scatter(['boulder', 'stump', 'rock3', 'log'], n(5), [-b.x1, b.x1, -b.z1, b.z1 - 3], { minY, s0: 0.6, s1: 0.9 });
    this.scatter(['shrub', 'shrub2', 'bloom', 'banana'], n(16), [-b.x1 - 1, b.x1 + 1, -b.z1 - 1, b.z1 - 4], { minY, s0: 0.5, s1: 0.9, skip: (x, z) => edge(x, z) < -3.5 });
    this.clutter(['pebbles', 'twigs', 'twigs', 'fern2', 'fern2'], 60, { s0: 0.5, s1: 1.1 });
    return this;
  }

  // ---- halls
  hall(o = {}) {
    const b = this.bounds, W = b.x1 + 1, D = b.z1 + 1, H = o.h || 7, wall = o.wall || 'temple', trim = o.trim || 'carved', c = o.c ?? 0xffffff, r = this.r;
    this.indoor = true; this.surface = o.surface || 'stone'; this.amb = o.amb || 'tomb'; this.music = o.music || 'tomb'; this.cover = o.cover || 'brokenpillar'; this.ceil = H;
    this.floor(o.floor || 'slabs', 0, 0, 0, W * 2 + 2, D * 2 + 2, o.fc ?? 0xffffff);
    if (o.inlay !== false) { this.floor(o.inlay || 'tiles', 0, 0.004, 0, 12, 9, o.ic ?? 0xd8d0c0); for (const s of [-1, 1]) { this.box(trim, 0, 0, s * 4.6, 12.4, 0.03, 0.25, c, { solid: false, bev: 0.01 }); this.box(trim, s * 6.1, 0, 0, 0.25, 0.03, 9.4, c, { solid: false, bev: 0.01 }); } }
    const run = (len, place) => {
      const n = Math.max(2, Math.round(len / 5)), w = len / n;
      for (let i = 0; i < n; i++) {
        const t = -len / 2 + w * (i + 0.5);
        place('box', wall, t, 0, 0.5, w, H, 1, c, { open: 0, vary: 0.05 });
        place('box', trim, t, 0, -0.08, w, 0.5, 0.3, c); // plinth
        place('box', trim, t, H - 1.2, -0.15, w, 0.45, 0.45, c); // cornice
        place('box', trim, t, H - 0.75, -0.3, w, 0.75, 0.7, c);
        place('box', wall, t - w / 2, 0, -0.25, 0.9, H - 1.2, 0.6, c); // pilaster
        place('box', trim, t - w / 2, 0, -0.3, 1.15, 0.7, 0.75, c);
        place('box', trim, t - w / 2, H - 1.7, -0.3, 1.15, 0.5, 0.75, c);
        if (o.panels !== false) place('box', trim, t, 1.6, -0.04, w - 2, 2.6, 0.12, o.pc ?? c);
        place('bay', t, i, w);
      }
    };
    const side = (ox, oz, ry, len, shut) => {
      const cs = Math.cos(ry), sn = Math.sin(ry), P = (x, z) => [ox + x * cs + z * sn, oz - x * sn + z * cs];
      run(len, (k, ...a) => {
        if (k === 'bay') {
          const [t, i, w] = a;
          if (shut && i % 2 === 0) { if (o.torches !== false) { const [x, z] = P(t, -0.08), dw = Math.min(2.4, w * 0.45); this.box('plain', x, 0, z, dw, 3.4, 0.14, 0x0a0908, { ry, solid: false, bev: 0.02 }); const [lx, lz] = P(t, -0.2); this.box(trim, lx, 3.4, lz, dw + 0.9, 0.5, 0.4, c, { ry, solid: false }); for (const s of [-1, 1]) { const [jx, jz] = P(t + s * (dw / 2 + 0.2), -0.2); this.box(trim, jx, 0, jz, 0.4, 3.4, 0.4, c, { ry, solid: false }); } } }
          else if (i % 2 === 0 && o.torches !== false) { const [x, z] = P(t, -0.12); this.put('torch', x, z, { y: 2.6, ry, s: 1.5, flame: o.flame }); }
          else if (o.wallDecals) { const [x, z] = P(t, -0.11); this.decal(r.pick(o.wallDecals), x, 2.9, z, 2.2, { wall: true, ry, c: o.dc, glow: !!o.glowDecals }); }
          if (r() < 0.5 && o.decals?.length !== 0) { const [x, z] = P(t + r.range(-1, 1), -0.02); this.decal(r.pick(['drip', 'crack', 'mold']), x + 1.6 * cs, 1.2, z - 1.6 * sn, 1.6, { wall: true, ry }); }
          return;
        }
        const [mat, x, y, z, w, h, d, col, opt] = a, [px, pz] = P(x, -z);
        this.box(mat, px, y, pz, w, h, d, col, { ry, solid: false, bev: 0.04, ...opt });
      });
    };
    side(0, -D, 0, W * 2); side(-W, 0, Math.PI / 2, D * 2); side(W, 0, -Math.PI / 2, D * 2);
    // the near wall is cut low so the camera sees in
    this.box(wall, 0, 0, D + 0.5, W * 2 + 2, 0.8, 1, c, { solid: false }); this.box(trim, 0, 0.8, D + 0.5, W * 2 + 2, 0.15, 1.2, c, { solid: false });
    // ...and closes again, with a roof, while people talk
    this.shell = { z: D + 0.6, y: H, ops: [] };
    this.enclose(() => {
      const keep = this.r; this.r = rng(this.seed + 77);
      side(0, D + 0.6, Math.PI, W * 2 + 2, true);
      this.r = keep;
      this.op('face', o.roof || wall, [-W - 1, H, -D - 1], [W * 2 + 2, 0, 0], [0, 0, D * 2 + 3], c, { open: [0, 0, 0, 0], ao: [0.6, 0.6] });
      for (let x = -W + 2; x < W - 1; x += 4) this.box(trim, x, H - 0.4, 0.3, 0.5, 0.4, D * 2 + 0.6, c, { solid: false, bottom: true });
    });
    this.decals(o.decals || ['crack', 'crack', 'mold'], 16);
    this.clutter(o.clutter || ['shards', 'pebbles', 'bones', 'shards'], 36, { edge: true });
    if (o.decals?.length !== 0) for (const x of [-1, 1]) this.decal('web', x * (W - 1.3), H - 2.4, -D + 0.02, 2.4, { wall: true, ry: 0 });
    return this;
  }
  // Architecture gathered here shows only from inside the room, in conversation.
  enclose(fn) { const keep = this.ops; this.ops = this.shell.ops; fn(this); this.ops = keep; return this; }
  cave(o = {}) {
    const b = this.bounds, r = this.r, tint = o.tint || [0.8, 0.75, 0.7];
    this.indoor = true; this.surface = 'stone'; this.amb = 'cave'; this.music = o.music || 'fane'; this.cover = 'rock3'; this.ceil = 12;
    this.terrain = { a: o.a || 'ash', b: o.b || 'mud', rock: 'cliff', inner: 40, size: 80, n: 100, tintA: o.ta, tintB: o.tb, farAt: 3 };
    this.height = (x, z) => { const out = Math.max(Math.abs(x) - b.x1 - 1, Math.abs(z) - b.z1 - 1, 0); return out > 0 && z < b.z1 ? out * 1.5 : 0; };
    for (let i = 0; i < 26; i++) {
      const a = lerp(-2.1, 2.1, i / 25), d = 1.25 + r() * 0.15, x = Math.sin(a) * (b.x1 + 6) * d * 0.95, z = -Math.cos(a) * (b.z1 + 6) * d * 0.95;
      this.put(o.wall || 'crag', x, z, { y: -2, s: r.range(1.1, 1.8), ry: r() * 6, tint, many: true });
    }
    this.scatter(['boulder', 'boulder2', 'rock3'], 16, [-b.x1 - 5, b.x1 + 5, -b.z1 - 5, b.z1], { out: true, tint, s0: 1, s1: 2 });
    this.clutter(o.clutter || ['pebbles', 'pebbles', 'bones'], 50);
    return this;
  }

  // ---- placing the story
  place(spots) {
    const list = spots.filter(s => s.id !== 'enter' && !s.hidden && s.look);
    const b = this.bounds, exits = list.filter(s => s.look === 'exit'), rest = list.filter(s => s.look !== 'exit');
    // main business stands at the back, the rest down either side
    rest.sort((p, q) => (q.main ? 1 : 0) - (p.main ? 1 : 0));
    const fixed = rest.filter(s => this.fixed?.[s.id]).map(s => this.fixed[s.id]), loose = rest.filter(s => !this.fixed?.[s.id]);
    let slots = this.ring(loose.length);
    for (let n = loose.length; fixed.length && n < 40; n++) { slots = this.ring(n).filter(([x, z]) => fixed.every(([a, b]) => Math.hypot(a - x, b - z) > 4.5)); if (slots.length >= loose.length) break; }
    for (const s of rest) if (this.fixed?.[s.id]) this.spot(s, ...this.fixed[s.id]);
    loose.forEach((s, i) => this.spot(s, ...slots[i % slots.length]));
    exits.forEach((s, i) => { const [x, z] = [[b.x0 + 1, b.z1 - 1.5], [b.x1 - 1, b.z1 - 1.5], [b.x1 - 1, 0]][i % 3]; this.spot(s, x, z); });
  }
  ring(n) {
    const b = this.bounds, out = [], ax = T.gridW * T.cellM / 2, az = T.gridH * T.cellM / 2;
    const back = Math.min(n, n <= 2 ? n : Math.ceil(n * 0.4)), zb = Math.max(b.z0 + 1.6, -az - 2.2);
    for (let i = 0; i < back; i++) out.push([back === 1 ? 0 : lerp(-b.x1 + 4, b.x1 - 4, back === 2 ? 0.25 + i * 0.5 : i / (back - 1)), zb]);
    // centre first
    out.sort((p, q) => Math.abs(p[0]) - Math.abs(q[0]));
    const left = n - back, per = Math.ceil(left / 2);
    for (let i = 0; i < left; i++) { const s = i % 2 ? 1 : -1, j = i >> 1; out.push([s * Math.min(b.x1 - 1.6, ax + 2.6), per === 1 ? 0 : lerp(-az + 1, az - 1, j / (per - 1))]); }
    return out;
  }
  spot(s, x, z) {
    const yaw = Math.atan2(-x * 0.8, 6 - z), P = PROPS[s.look], y = this.height(x, z);
    const sp = this.spots[s.id] = { id: s.id, x, z, y, yaw, r: 0.5, h: 2.1, look: s.look };
    if (!P) {
      sp.fig = this.swap?.[s.id]?.[0] || figureFor(s.look); if (COMPANION_OF[s.look]) sp.with = COMPANION_OF[s.look];
      if (/rex|turtle|hydra|ankylo|juggernaut|tinder|soulmonger/.test(s.look)) { sp.r = 2.2; sp.h = 4.5; }
      this.solid(x, z, Math.min(sp.r, 1.5) * 0.8);
      if (this.aloft?.[s.id]) Object.assign(sp, this.aloft[s.id]);
      return sp;
    }
    let [m, k = 1, extra] = this.swap?.[s.id] || P;
    if (m === 'cart' && this.indoor) m = 'minecart';
    if (s.look === 'obelisk' && s.id === 'shrines') { m = 'idol'; k = 1; }
    const cs = Math.cos(yaw), sn = Math.sin(yaw), off = (dx, dz) => [x + dx * cs + dz * sn, z - dx * sn + dz * cs];
    if (m === 'tiles' || m === 'tiles3' || m === 'tracks') {
      sp.r = 1.2; sp.h = 1.2; sp.flat = true;
      if (m === 'tracks') for (let i = 0; i < 6; i++) this.decal('steps', x + Math.sin(i) * 0.3, y + 0.03 + i * 0.002, z - 1.5 + i * 0.6, 1, { ry: 0.2 });
      else if (m === 'tiles3') [0x803030, 0x907030, 0x604080].forEach((c, i) => this.box('marble', x + (i - 1) * 1.3, y, z, 1, 0.06, 3.4, c, { solid: false, bev: 0.02 }));
      else for (let i = 0; i < 9; i++) { const [px, pz] = off((i % 3 - 1) * 0.95, (Math.floor(i / 3) - 1) * 0.95); this.box('carved', px, y, pz, 0.9, 0.08, 0.9, i % 2 ? 0xd8c8a8 : 0xa89878, { ry: yaw, solid: false, bev: 0.02 }); }
      if (m === 'tiles') this.decal('glyph', x, y + 0.09, z, 2.4, { ry: yaw, glow: true, c: 0xc08030 });
      return sp;
    }
    if (m === 'falls') { sp.r = 1.5; sp.h = 3; this.extra('falls', { x, z, w: 3, h: 5, ry: yaw }); this.put('pool', x, z, { s: 0.8, tint: [0.5, 0.6, 0.9] }); return sp; }
    if (m === 'pool' && extra) {
      const tint = extra === 'dark' ? [0.15, 0.2, 0.3] : [0.45, 0.6, 1.0];
      this.put(m, x, z, { s: k, tint }); sp.r = 2 * k; sp.h = 1.3; return sp;
    }
    if (m === 'stairs') { const [px, pz] = off(0, 1.4 * k); this.put(m, px, pz, { ry: yaw, s: k, solid: false }); this.solid(x, z, [1.7, 1.4], 1, yaw); sp.r = 1.6; sp.h = 2.8; return sp; }
    const sol = SOLID[m] ?? 0.6, rad = (typeof sol === 'number' ? sol : Math.max(sol[0], sol[1]) * 0.8) * k;
    this.put(m, x, z, { ry: yaw + (m === 'cart' || m === 'boat' || m === 'chariot' ? 1.2 : 0), s: k, solid: m === 'boat' || m === 'gravityring' || m === 'ladder' ? 0.8 : undefined, tint: m === 'pool' ? [0.6, 0.6, 0.7] : undefined });
    sp.r = clamp(rad, 0.5, 2.6); sp.h = clamp(1.4 + rad * 1.1, 1.5, 4.5); if (/obelisk|statue|devilface|door|gate|mirror|clock|orrery/.test(m)) sp.h = 3.6;
    if (extra === 'trio') for (const d of [-1, 1]) { const [px, pz] = off(d * 1.5, -0.4); this.put(m, px, pz, { ry: yaw - d * 0.3, s: k }); }
    if (extra === 'cube') { this.put('cube', x, z, { y: y + 1.75, tag: 'cube:' + s.id, spin: 1 }); this.emit('sparkle', x, y + 1.8, z, 0.4); }
    if (extra === 'seals') for (let i = 0; i < 5; i++) { const [px, pz] = off((i - 2) * 0.6, 0.6); this.op('ball', 'glow', px, y + 2.2 + Math.abs(i - 2) * -0.2 + 0.4, pz, 0.12, 0x60ff90); }
    if (m === 'candlestand') { const [px, pz] = off(0.8, 0.3); this.put('candlepile', px, pz, { s: 1.5 }); }
    if (m === 'throne') { const [px, pz] = off(1.8, 0.3); this.put('skullpile', px, pz); }
    if (m === 'bones') this.put('skullpile', x + 0.6, z - 0.5, { s: 0.7 });
    if (m === 'chest') this.put('coins', x + 0.8, z + 0.3, { s: 0.7 });
    return sp;
  }

  // ---- collision and paths
  confine(p, rad = T.bodyRadiusM) {
    const b = this.bounds;
    for (let it = 0; it < 2; it++) {
      for (const s of this.solids) {
        const dx = p.x - s.x, dz = p.z - s.z;
        if (s.r !== undefined) {
          const m = s.r + rad, d2 = dx * dx + dz * dz;
          if (d2 < m * m) { const d = Math.sqrt(d2) || 1e-3; p.x = s.x + (d2 ? dx / d : 1) * m; p.z = s.z + dz / d * m; }
        } else {
          if (Math.abs(dx) > s.hw + s.hd + rad || Math.abs(dz) > s.hw + s.hd + rad) continue;
          let lx = dx * s.c - dz * s.s, lz = dx * s.s + dz * s.c;
          const ox = s.hw + rad - Math.abs(lx), oz = s.hd + rad - Math.abs(lz);
          if (ox > 0 && oz > 0) { if (ox < oz) lx += Math.sign(lx || 1) * ox; else lz += Math.sign(lz || 1) * oz; p.x = s.x + lx * s.c + lz * s.s; p.z = s.z - lx * s.s + lz * s.c; }
        }
      }
      p.x = clamp(p.x, b.x0 + rad, b.x1 - rad); p.z = clamp(p.z, b.z0 + rad, b.z1 - rad);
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
  clear(ax, az, bx, bz, rad = 0.28) {
    const n = Math.ceil(Math.hypot(bx - ax, bz - az) / 0.3);
    for (let i = 1; i <= n; i++) { const t = i / n; if (this.blocked(lerp(ax, bx, t), lerp(az, bz, t), rad)) return false; }
    return true;
  }
  route(ax, az, bx, bz) {
    const end = this.confine({ x: bx, z: bz });
    if (this.clear(ax, az, end.x, end.z)) return [end];
    const G = this.grid ||= this.makeGrid(), { n, m, c, x0, z0, free } = G;
    const cell = (x, z) => {
      const i = clamp(Math.round((x - x0) / c), 0, n - 1), j = clamp(Math.round((z - z0) / c), 0, m - 1);
      if (free[j * n + i]) return j * n + i;
      let best = -1, bd = 1e9;
      for (let dj = -8; dj <= 8; dj++) for (let di = -8; di <= 8; di++) { const a = i + di, b = j + dj; if (a >= 0 && b >= 0 && a < n && b < m && free[b * n + a] && di * di + dj * dj < bd) { bd = di * di + dj * dj; best = b * n + a; } }
      return best;
    };
    const s = cell(ax, az), g = cell(end.x, end.z);
    if (s < 0 || g < 0) return [end];
    const prev = new Int32Array(n * m).fill(-1), q = [s]; prev[s] = s;
    for (let h = 0; h < q.length && prev[g] < 0; h++) {
      const k = q[h], i = k % n, j = (k / n) | 0;
      for (const [di, dj] of NB) { const a = i + di, b = j + dj, t = b * n + a; if (a < 0 || b < 0 || a >= n || b >= m || !free[t] || prev[t] >= 0) continue; if (di && dj && (!free[j * n + a] || !free[b * n + i])) continue; prev[t] = k; q.push(t); }
    }
    if (prev[g] < 0) return [end];
    const pts = []; for (let k = g; k !== s; k = prev[k]) pts.push({ x: x0 + (k % n) * c, z: z0 + ((k / n) | 0) * c });
    pts.reverse();
    const out = []; let cx = ax, cz = az, i = 0;
    while (i < pts.length) { let j = pts.length - 1; while (j > i && !this.clear(cx, cz, pts[j].x, pts[j].z, 0.25)) j--; out.push(pts[j]); cx = pts[j].x; cz = pts[j].z; i = j + 1; }
    return out.length ? out : [end];
  }
  makeGrid() {
    const b = this.bounds, c = 0.5, n = Math.ceil((b.x1 - b.x0) / c) + 1, m = Math.ceil((b.z1 - b.z0) / c) + 1, free = new Uint8Array(n * m);
    for (let j = 0; j < m; j++) for (let i = 0; i < n; i++) { const x = b.x0 + i * c, z = b.z0 + j * c; free[j * n + i] = this.blocked(x, z, 0.36) || x < b.x0 + 0.3 || x > b.x1 - 0.3 || z < b.z0 + 0.3 || z > b.z1 - 0.3 ? 0 : 1; }
    return { n, m, c, x0: b.x0, z0: b.z0, free };
  }
  // Where to stand to use a spot.
  approach(sp, from) {
    const d = Math.hypot(from.x - sp.x, from.z - sp.z) || 1, k = sp.r + 1.1;
    for (let i = 0; i < 12; i++) {
      const a = Math.atan2(from.x - sp.x, from.z - sp.z) + (i % 2 ? 1 : -1) * Math.ceil(i / 2) * 0.5;
      const p = { x: sp.x + Math.sin(a) * k, z: sp.z + Math.cos(a) * k }, q = this.confine({ ...p });
      if (Math.hypot(p.x - q.x, p.z - q.z) < 0.2 && d) return q;
    }
    return this.confine({ x: sp.x, z: sp.z + k });
  }
  cellPos(i, j) { return { x: this.arena.x + (i - (T.gridW - 1) / 2) * T.cellM, z: this.arena.z + (j - (T.gridH - 1) / 2) * T.cellM }; }
}
const NB = [[1, 0], [-1, 0], [0, 1], [0, -1], [1, 1], [1, -1], [-1, 1], [-1, -1]];

// ------------------------------------------------------------------ themes
const HOUSES = ['house1', 'house2', 'house3', 'house4', 'house5'];
const shore = (at, depth = 6, soft = 14) => (x, z, h) => { const k = smooth((at - z + Math.sin(x * 0.05) * 3) / soft); return lerp(h, -depth, k); };
const SEA = { y: -0.8, color: 0x06404e, shallow: 0x1a9a98, wave: 0.12, chop: 0.9, sky: 0x6a8aa8 };
function street(L, z, x0, x1, ry = 0) { let x = x0, i = L.r.int(0, 4); while (x < x1) { const m = HOUSES[i++ % 5], w = SOLID[m][0]; L.put(m, x + w, z, { ry, solid: false }); x += w * 2 + 0.6; } }
function flank(L, x, z0, z1) { let z = z0, i = L.r.int(0, 4); while (z < z1) { const m = HOUSES[i++ % 5], w = SOLID[m][0]; L.put(m, x, z + w, { ry: x < 0 ? Math.PI / 2 : -Math.PI / 2, solid: false }); z += w * 2 + 0.6; } }
function town(L, floor = 'cobble') {
  L.area(13, 10.5); L.env = 'city'; L.surface = 'stone'; L.amb = 'city'; L.music = 'port'; L.cover = 'crates';
  L.floor(floor, 0, 0, -10, 90, 70, 0xe8d8c0);
  L.land({ amp: 30, rim: 120, grass: false, margin: 40, fn: (x, z, h) => h - 0.3, tex: { a: 'grass', b: 'soil' } });
}
function folk(L, n) { for (let i = 0; i < n; i++) { const x = L.r.range(-11, 11), z = L.r.range(-8, 8); if (!L.blocked(x, z, 1) && !L.nearSpot(x, z, 2)) L.person('folk' + (i % 6), x, z, L.r() * 6.28, { roam: i % 2 ? 5 : 0, pose: i % 3 === 0 ? 'talk' : undefined }); } }
function goods(L, pts) { pts.forEach(([x, z], i) => { L.put(['crates', 'barrel', 'sacks', 'amphora', 'basket'][i % 5], x, z, { ry: L.r() * 3, s: i % 5 === 4 ? 1.6 : 1 }); L.put(i % 2 ? 'pot' : 'amphora', x + 1.1, z + 0.5, { ry: i }); }); }
function bunting(L, z, y = 6) { L.extra('bunting', { x0: -14, z0: z, x1: 14, z1: z + 2, y }); }
function paving(L, mat = 'slabs', c = 0xd8c8b0) { L.cyl('terra', 0, 0, -1, 5.4, 0.01, 0xc8b0a0, { seg: 48, solid: false, bev: 0 }); L.cyl(mat, 0, 0, -1, 4.8, 0.016, c, { seg: 48, solid: false, bev: 0 }); L.decal('maze', 0, 0.02, -1, 5, { c: 0x8a7860 }); }
function ruins(L, n = 1) {
  L.scatter(['brokenpillar', 'rubble', 'ruinwall', 'pillar'], Math.round(12 * n), [-26, 26, -24, 14], { out: true, tall: true });
  L.clutter(['pebbles', 'shards', 'rubble'], 10, { s0: 0.3, s1: 0.6, edge: true });
}
function colonnade(L, m = 'pillar', o = {}) { for (const s of [-1, 1]) for (const z of [-6, 0, 6]) if (!L.nearSpot(s * 12.6, z, 1.5)) L.put(m, s * (o.x || 12.8), z, { s: o.s || 1.1, tint: o.tint }); }
const wild = (env = 'jungle', o = {}) => L => { L.env = env; L.land(o); };
// A balustrade of turned posts between two points.
function rail(L, x0, z0, x1, z1, mat = 'blocks', c = 0xd8ccb4, broken = 0) {
  const len = Math.hypot(x1 - x0, z1 - z0), n = Math.max(1, Math.round(len / 3.5)), ry = -Math.atan2(z1 - z0, x1 - x0), w = len / n, o = { ry, solid: false };
  for (let i = 0; i <= n; i++) { const x = lerp(x0, x1, i / n), z = lerp(z0, z1, i / n); L.box(mat, x, 0, z, 0.6, 1.25, 0.6, c, o); L.box(mat, x, 1.25, z, 0.75, 0.14, 0.75, c, o); L.op('ball', mat, x, 1.58, z, 0.22, c); }
  for (let i = 0; i < n; i++) {
    if (L.r() < broken) continue;
    const x = lerp(x0, x1, (i + 0.5) / n), z = lerp(z0, z1, (i + 0.5) / n);
    L.box(mat, x, 0, z, w, 0.2, 0.45, c, o); L.box(mat, x, 0.95, z, w, 0.16, 0.42, c, { ...o, bottom: true });
    for (let j = 1; j < 7; j++) { const t = (i + j / 7) / n; L.op('lathe', mat, lerp(x0, x1, t), 0.2, lerp(z0, z1, t), [[0.1, 0], [0.14, 0.2], [0.07, 0.5], [0.1, 0.75]], c, { seg: 8 }); }
  }
}
// Forest far below a high place.
function below(L, y, n = 160) {
  L.scatter(['treefar'], n, [-260, 260, -320, 40], { out: true, s0: 1.4, s1: 2.4, shadow: false, dy: -6, flat: true });
  L.extra('below', { y: y - 20 });
}
// Ubtao's labyrinth inlaid in the floor.
function maze(L, x, z, R, mat, c) {
  for (let i = 0; i < 6; i++) {
    const r = R * (1 - i * 0.16), a0 = i * 1.7, w = R * 0.025;
    L.op('lathe', mat, x, 0, z, [[r + w, 0], [r + w, 0.035], [r + w - 0.001, 0.035], [r - w + 0.001, 0.035], [r - w, 0.035], [r - w, 0]], c, { seg: 40, a0, a1: a0 + 5.6 });
    if (i < 5) { const a = a0 + 5.6, m = r - R * 0.08; L.box(mat, x + Math.sin(a) * m, 0, z + Math.cos(a) * m, w * 2, 0.035, R * 0.16, c, { ry: a, solid: false, bev: 0 }); }
  }
}
function brazierRing(L, n, r, cz = 0) { for (let i = 0; i < n; i++) { const a = (i + 0.5) / n * 6.283; L.decal('glyph', Math.sin(a) * r, 0.03, cz + Math.cos(a) * r, 1.1, { ry: a, glow: true, c: 0x2a6a80 }); } }

const THEMES = {
  study: [L => { L.area(6, 5); L.env = 'study'; L.hall({ h: 5, wall: 'plaster', trim: 'darkwood', floor: 'floor', roof: 'planks', inlay: false, torches: false, panels: false, surface: 'wood', amb: 'room', music: 'fane', decals: [], clutter: [], c: 0x9a8070 }); L.start = { x: 0.6, z: 0.8, yaw: Math.PI + 0.4 }; },
    L => {
      L.extra('carpet', { x: 0, z: 0.2, w: 6.4, d: 4.8, color: 0xd8d0c8 });
      L.put('hearth', 0, -5.6); for (const x of [-5, -3.4, 3.4, 5]) L.put('shelf', x, -5.6);
      for (const z of [-3.8, -2.2, 2.2, 3.8]) L.put('shelf', -6.6, z, Math.PI / 2);
      L.put('cabinet', 6.3, -4.3, -Math.PI / 2); L.put('clock', 6.6, 1.3, -Math.PI / 2); L.put('desk', 4.2, -3.6, -0.3);
      L.put('candlestand', 2.2, -4.6); L.put('candlestand', -5.8, 0.9); L.put('candlestand', 5.6, 5.2);
      L.put('gstatue', -5.9, -4.9, { s: 0.5, ry: 0.7 }); L.put('chest', -5.9, -0.9, 1.57); L.put('vase', 6.3, 5.4); 
      // wine for the guests
      L.put('table', -4.2, 1.2, 1.57); L.put('jug', -4.2, 1.0, { y: 1.02, solid: false }); L.put('jug', -4.1, 1.5, { y: 1.02, s: 0.6, ry: 2, solid: false });
      // a window on the sleeping city
      L.extra('casement', { x: 6.96, y: 2.35, z: 3.3, w: 1.5, h: 2.3, ry: -Math.PI / 2 });
      for (const d of [-0.8, 0, 0.8]) L.box('darkwood', 6.9, 1.15, 3.3 + d, 0.14, 2.4, d ? 0.14 : 0.07, 0xffffff, { solid: false });
      for (const y of [1.1, 2.7, 3.5]) L.box('darkwood', 6.9, y, 3.3, y === 1.1 ? 0.3 : 0.16, y === 2.7 ? 0.07 : 0.12, 1.9, 0xffffff, { solid: false });
      for (const d of [-1.15, 1.15]) L.extra('drape', { x: 6.75, y: 2.0, z: 3.3 + d, w: 0.7, h: 3.6, ry: -Math.PI / 2, tie: true, folds: 4, color: 0x4a1620 });
      L.op('beam', 'bronze', 6.75, 3.82, 1.7, 6.75, 3.82, 4.9, 0.03, 0xffffff);
      L.light(5.8, 2.6, 3.3, 0x7090ff, 7, 9); L.extra('shaft', { x: 6.9, y: 2.8, z: 3.3, tx: 3.6, ty: 0, tz: 2.6, r: 0.7, color: 0x6080e0, a: 0.03 });
      // charts of a life at sea
      const chart = (x, y, z, w, h, ry, n, shut) => {
        L.extra('chart', { x: x + Math.sin(ry) * 0.07, y, z: z + Math.cos(ry) * 0.07, w, h, ry, n, shut });
        L.box('darkwood', x, y - h / 2 - 0.08, z, w + 0.16, h + 0.16, 0.12, 0xffffff, { ry, solid: false });
      };
      chart(0, 2.95, -5.38, 1.5, 1.12, 0, 0); chart(6.95, 2.5, -1.9, 1.6, 1.2, -Math.PI / 2, 1);
      L.enclose(() => {
        for (const x of [-4.6, 4.6]) chart(x, 2.3, 6.55, 2, 1.5, Math.PI, x > 0 ? 2 : 1, true);
        L.box('darkwood', 0, 0, 6.5, 2.2, 3.1, 0.2, 0xc0a890, { solid: false }); for (const s of [-1, 1]) { L.box('darkwood', s * 0.52, 0.3, 6.4, 0.8, 1.1, 0.06, 0xffffff, { solid: false }); L.box('darkwood', s * 0.52, 1.6, 6.4, 0.8, 1.2, 0.06, 0xffffff, { solid: false }); L.op('ball', 'gold', s * 0.12, 1.5, 6.35, 0.05, 0xd0a050); }
        L.box('darkwood', 0, 3.1, 6.45, 2.6, 0.2, 0.3, 0xffffff, { solid: false });
      });
      // Syndra waits in her chair beside the fire
      const cx = -1.9, cz = -3.5, yaw = 0.45, fx = Math.sin(yaw), fz = Math.cos(yaw);
      L.put('armchair', cx, cz, { ry: yaw, s: 1.15 });
      L.person('syndra', cx - fx * 0.3, cz - fz * 0.3, yaw, { who: 'syndra', pose: 'sit', seat: 0.56 });
      L.light(-0.6, 2.4, -1.6, 0xffc890, 4, 6);
      L.light(0, 3.5, 1, 0xffc890, 8, 14);
    }],
  harbor: [L => {
    L.area(13, 10.5); L.env = 'city'; L.surface = 'stone'; L.amb = 'harbor'; L.music = 'port'; L.cover = 'crates';
    L.box('cobble', 0, -4, 20.5, 120, 4, 64, 0xe8d8c0, { solid: false, open: 0 }); L.box('blocks', 0, -4, -11.8, 120, 4.15, 0.8, 0xd8c8b0, { solid: false }); L.floor('planks', 0, 0.008, -9.6, 120, 3.6, 0xffffff);
    L.land({ amp: 30, rim: 90, grass: false, margin: 50, fn: (x, z, h) => (z < -12 ? lerp(-8, h + 6, smooth((Math.abs(x) - 130 + z * 0.3) / 160)) : h - 0.5), tex: { a: 'grass', b: 'leaves', slope: 0.5, forest: 1 } });
    L.water = { ...SEA, y: -1.6 };
    L.fixed = { statue: [0, -8.6], ship: [-8, -9], rampage: [9.5, -3], zindar: [-9.5, 1], volo: [6, -8] };
  }, L => {
    for (const x of [-22, -8, 8, 22]) L.put('dock', x, -16, { y: -0.2, s: 1.1 });
    L.put('ship', -26, -34, { y: -1.8, ry: 1.3, s: 0.8 }); L.put('ship', 30, -48, { y: -1.8, ry: -1.9, s: 0.8 });
    L.cyl('blocks', 4, -4, -40, 5, 6, 0xc8b8a0, { solid: false }); L.put('kingstatue', 4, -40, { y: 2, s: 1.2 });
    for (let i = 0; i < 5; i++) L.put('boat', -18 + i * 9 + 3, -24 - (i % 2) * 5, { y: -1.7, ry: i * 1.3, s: 1.4 });
    flank(L, -17.5, -8, 16); flank(L, 17.5, -8, 16);
    for (let i = 0; i < 12; i++) L.put(HOUSES[i % 5], -70 + i * 12 + (i > 5 ? 30 : -30), -40 - (i % 3) * 8, { y: -1, ry: i, s: 1.3 });
    goods(L, [[-12, -9], [11.5, -9], [12, 5], [-12, 5.5], [3, -10], [-4, -10]]);
    for (const x of [-12, -5.5, 4.5, 12]) L.put('lantern', x, -10.8);
    L.put('cannon', 9.5, -9.5, { ry: Math.PI }); L.put('stall2', -12, -4.5, Math.PI / 2); L.put('cart', 12, 1.5, 0.3); L.put('weaponrack', -12.5, -1, 1.57);
    L.decals(['crack'], 10); L.clutter(['shards', 'pebbles'], 16, { edge: true });
    for (const x of [-16, 16, -26, 26]) L.put('palm1', x, -10, { ry: x, solid: false });
    folk(L, 10);
  }],
  market: [L => town(L), L => {
    street(L, -15.5, -26, 24); flank(L, -17.5, -12, 16); flank(L, 17.5, -12, 16); paving(L);
    for (let x = -10; x <= 10; x += 5) L.put(x % 4 ? 'stall' : 'stall2', x, -11.6, { solid: false });
    for (const s of [-1, 1]) for (const z of [-6, 0, 6]) L.put(z ? 'stall2' : 'stall', s * 14, z, { ry: -s * 1.57, solid: false });
    bunting(L, -10); bunting(L, -5, 6.5);
    goods(L, [[-12.3, -9.5], [12, -9.5], [-12.3, 8], [12, 8]]);
    L.decals(['crack'], 8); L.clutter(['shards', 'basket'], 12, { edge: true });
    for (const x of [-13.5, 13.5]) L.put('palm2', x, -11.5, { solid: false });
    L.person('herald', 2.5, -10, 0); folk(L, 12);
  }],
  palace: [L => { town(L, 'slabs'); L.env = 'golden'; }, L => {
    L.put('dome', 0, -22, { s: 1.5, solid: false }); L.put('dome', -20, -20, { s: 1, solid: false }); L.put('dome', 20, -20, { s: 1, solid: false });
    L.box('marble', 0, 0, -13.5, 60, 1.2, 3, 0xf0e8d8, { solid: false }); L.op('stairs', 'marble', 0, 0, -11.6, 10, 4, 0.3, 0.3, 0xf0e8d8);
    for (const x of [-12, -6, 6, 12]) { L.put('pillar', x, -13.5, { y: 1.2 }); L.put('banner', x * 0.8, -11, { tint: x < 0 ? [1, 0.4, 0.3] : [0.3, 0.7, 0.9] }); }
    for (const s of [-1, 1]) { L.box('marble', s * 16, 0, 0, 2, 0.8, 26, 0xf0e8d8, { solid: false }); for (let z = -10; z <= 10; z += 5) L.put(z % 10 ? 'palm1' : 'bloom', s * 18, z, { solid: false, ry: z }); L.put('brazier', s * 12.3, -9.8); }
    paving(L, 'marble', 0xd8ccb8);
    L.decals(['crack'], 6); folk(L, 6);
  }],
  slum: [L => { L.area(13, 10.5); L.env = 'dusk'; L.amb = 'city'; L.music = 'port'; L.cover = 'crates'; L.surface = 'dirt'; L.land({ tex: { a: 'mud', b: 'cobble', tintA: [1.1, 1.1, 1.2], tintB: [0.9, 0.9, 0.9] }, grass: { density: 0.25 }, fn: (x, z, h) => lerp(h, -18, smooth((-z - 16) / 5) * (1 - smooth((-z - 40) / 6))) }); },
    L => {
      L.put('ziggurat', -14, -62, { y: 4, s: 1.4 }); L.put('ziggurat', 30, -70, { y: 6, s: 1.1, ry: 0.5 });
      L.put('bridge', 4, -22, { y: 0.5, s: 1.6 }); L.put('bridge', -10, -24, { y: 2, s: 1.8, ry: 0.2 });
      for (const [x, z] of [[-16, -6], [-16, 3], [16, -8], [16, 2], [-9, -13.5], [11, -13.5]]) L.put('shack', x, z, { ry: Math.atan2(-x, -z), solid: false });
      L.put('ruinwall', -17, 10, { ry: 1.57, solid: false }); L.put('tower', 20, 10, { solid: false });
      goods(L, [[-12, -9.5], [12, -9.5], [0, -10.3]]); L.put('firepit', 12, 6.5); L.clutter(['pebbles', 'twigs', 'shards'], 30);
      L.scatter(['fern', 'shrub'], 20, [-24, 24, -14, 16], { out: true }); folk(L, 5);
    }],
  sea: [L => { L.area(3.6, 7); L.env = 'bay'; L.surface = 'wood'; L.amb = 'harbor'; L.music = 'fane'; L.water = { ...SEA, y: -2.2, wave: 0.6 }; L.start = { x: -0.4, z: -1, yaw: Math.PI }; },
    L => {
      L.put('sloop', 0, 0, { y: 0 }); L.solid(0, 4.5, 0.5);
      L.put('cannon', -2.9, -4.5, { ry: -1.57 }); L.put('cannon', 2.9, -4.5, { ry: 1.57 }); L.put('cannon', 2.9, 2, { ry: 1.57 });
      L.put('barrel', -3, 4); L.put('barrel', -3.1, 4.9); L.put('crates', 2.6, 6.3, 0.2); L.put('chest', 1.4, -7.4, { ry: 0.4, solid: false }); L.put('coins', 2.1, -7, { s: 0.6 });
      for (const [x, z] of [[-2.8, 1], [2.8, -1.5], [-1.5, 6.5], [-1.2, -8]]) L.put('coil', x, z, { ry: x, s: 1.2 });
      L.put('sacks', -2.8, 6.6); L.decals(['mud'], 4, { s0: 1, s1: 2 });
      // Aremag rises off the starboard bow
      const ax = 25, az = -24, yaw = -1.35;
      L.person('aremag', ax, az, yaw, { y: -3.6, who: 'aremag', cam: { shots: [[[-1, 3.2, -3], [15, 3.4, -21]], [[-2.5, 6.5, 1], [17, 3, -22]]] } });
      L.extra('foam', { x: ax, y: -1.6, z: az, r: 9, rz: 11, ry: yaw, a: 0.6 }); L.extra('foam', { x: 0, y: -1.6, z: 0, r: 9, rz: 26, a: 0.35 });
      L.view([-3, 5.5, 3], [15, 2, -21], 55);
      for (const [x, z, s] of [[-110, -170, 2.2], [-150, -90, 1.8], [60, -260, 2.4], [260, -120, 2], [-30, -330, 1.6]]) L.put('seastack', x, z, { y: -3, s, ry: x });
      L.put('ship', -70, -120, { y: -2.4, ry: 1.1, s: 0.8 });
      L.person('shark', -11, -6, 0.4, { y: -2.6, fly: 1, orbit: 5 });
    }],

  jungle: [L => { wild()(L); if (L.id === 'vorn') L.swap = { wake: ['vorn'] }; }, L => {
    if (L.id === 'narwhal') {
      L.put('galleon', 5, -22, { y: -0.6, s: 1.1, ry: 0.45, rx: 0.12, rz: 0.04 }); L.clearAround(4, -22, 18).clearAround(-12, -16, 8).clearAround(0, -14, 9); L.view([-3, 3.5, 12], [3, 4, -22], 55);
      L.scatter(['mushrooms', 'roots', 'barrel', 'crate2'], 12, [-14, 14, -13, 10]); L.put('coil', -6, -9.5, { s: 1.4 }); L.shaft(4, -14, 3);
      L.person('vegepygmy', -4, -10.5, 0.4); L.person('vegepygmy', 5, -11, -0.4);
    }
    if (L.id === 'vorn') { const v = L.spots.wake || { x: 8, z: -9 }; L.person('vorn', v.x, v.z, v.yaw ?? -0.5, { under: 'wake', still: 1 }); L.put('basket', v.x + 1.2, v.z + 0.8, { s: 1.5 }); L.put('orchid', v.x - 1.2, v.z + 0.6); L.shaft(v.x, v.z, 2); }
    L.shaft(-4, -2, 2.2); L.jungle();
  }],
  canopy: [wild('jungle'), L => {
    L.put('skyship', -1, -21, { y: 9.5, s: 1.1, ry: -0.25, rz: 0.12, rx: 0.22 }); L.put('cradle', -1, -22, { y: 9, s: 1.05, ry: -0.25 }); L.clearAround(0, -21, 16).clearAround(0, -12, 10).clearAround(-12, -10, 7).clearAround(12, -10, 7);
    L.op('cord', 'leather', [[2, 8.5, -18.5], [2.3, 4.5, -16], [2.5, 0.05, -12.5], [1.5, 0.05, -11.5]], 0.04, 0xc8b088);
    L.person('folk2', 4.2, -19.6, 0, { y: 12.7, still: 1, pose: 'cheer' });
    L.scatter(['crates', 'crate2', 'barrel'], 6, [-13, 13, -11, 10]); L.shaft(0, -3, 2.5); L.view([3, 6, 13], [-1, 10, -20], 55); L.jungle({ k: 1.2 });
  }],
  rivercamp: [wild('jungle', { fn: (x, z, h) => lerp(h, -3, smooth((x - 17 + Math.sin(z * 0.08) * 2) / 5) * (1 - smooth((x - 40) / 8))), tex: { a: 'grass', b: 'mud' } }), L => {
    L.water = { y: -0.9, color: 0x1e2a18, shallow: 0x4a5a30, wave: 0.05, flow: [0, 1.5] };
    L.box('mossy', -3, 0, -17, 9, 2, 7, 0xffffff, { solid: false }); L.put('crocman', -3, -17, { s: 1.3, y: 2 }); L.clearAround(-3, -18, 14).clearAround(-3, -12, 8); L.view([3, 2.4, 14], [-3, 7, -17], 58); L.op('stairs', 'mossy', -3, 0, -11.5, 4, 8, 0.25, 0.25, 0xffffff);
    for (const [x, z, a] of [[-16, -4, 1.2], [-15, 5, 2], [8, -14, -0.4]]) L.put('tent', x, z, { ry: a, rz: 0.25, tint: [0.6, 0.55, 0.5], solid: false });
    L.put('firepit', -11.5, 8, { lit: false }); L.put('logpen', -16, 10, { ry: 1.9, s: 0.8, solid: false }); L.decal('scorch', 5, 0.03, -8, 5); L.put('banner', 11, -9, { rz: 0.3 }); L.clutter(['crate', 'twigs', 'bones'], 10, { edge: true });
    L.scatter(['reeds'], 20, [15, 19, -30, 20], { out: true }); L.jungle({ k: 0.8, minY: -0.3 });
  }],
  fort: [L => { wild(L.id === 'vengeance' ? 'grey' : 'jungle', { tex: { a: 'mud', b: 'soil' }, worn: 0.5 })(L); L.music = 'ruins'; L.cover = 'crates'; L.surface = 'dirt'; }, L => {
    for (let x = -15; x <= 15; x += 6) L.put('palisade', x, -13, { solid: false });
    for (const s of [-1, 1]) { for (let z = -10; z <= 12; z += 6) L.put('palisade', s * 16, z, { ry: 1.57, solid: false }); L.put('tower', s * 15, -13, { solid: false }); L.put('banner', s * 4, -12, { tint: L.id === 'beluarian' ? [1, 0.35, 0.25] : [0.9, 0.9, 1] }); }
    L.put('tent', -11, -10.5, { ry: 0.6, s: 1.2 }); if (!L.nearSpot(11, -10, 2.5)) L.put('tent', 11, -10.5, { ry: -0.6, s: 1.2 });
    L.put('weaponrack', 12.5, 8, -1.57); L.put('firepit', -12, 8.5); goods(L, [[-12.5, 4.5], [12.5, -6]]); L.put('cannon', 9, -12, { ry: 3.14 });
    L.person('soldier', -6, -11.5, 0.3); L.person('soldier', 6.5, -11.5, -0.3); L.clutter(['pebbles', 'twigs'], 30); L.jungle({ k: 0.6 });
  }],
  goblinvillage: [wild('jungle'), L => {
    L.put('catapult', 4, -22, { y: 0 }); L.clearAround(4, -22, 14).clearAround(-14, -25, 9).clearAround(14, -20, 7).clearAround(2, -13, 8);
    L.person('goblin', 2, -17.5, 0.2, { y: 5.6, still: 1 }); L.person('goblin', 7, -18, -0.3, { y: 5.6, still: 1 }); L.view([4, 3.5, 12], [-1, 9, -22], 58);
    for (const [x, z] of [[-16, -6], [-16, 4], [16, -5], [16, 5]]) L.put('goblinhut', x, z, { ry: -Math.sign(x) * 1.57, solid: false });
    L.put('cauldron', 11.5, 8); L.put('skullpile', -11.5, 8.5); L.person('goblin', -8, -12, 0.4); L.person('goblin', 9, -12, -0.4); L.jungle({ k: 0.8 });
  }],
  beach: [L => { L.env = L.id === 'castigliar' ? 'grey' : 'beach'; L.amb = 'harbor'; L.surface = 'sand'; L.music = L.id === 'turtle' ? 'jungle' : 'ruins'; L.land({ tex: { a: 'sand', b: 'grass', tintA: [1.25, 1.2, 1.1] }, mask: (x, z) => smooth((z - 12 + (noise(x * 0.1, z * 0.1) - 0.5) * 12) / 10), fn: shore(-13, 8, 25), grass: { density: 0.5, color: 0x4a4a28, tip: 0x8a8450, mask: (x, z) => smooth((z - 14 + (noise(x * 0.2, z * 0.2) - 0.5) * 10) / 10) } }); L.water = SEA; if (L.id === 'turtle') { L.fixed = { toba: [0, -9] }; L.aloft = { toba: { ax: 0, az: -15, k: 2.6, r: 2.6, h: 5 } }; L.terrain.tintA = [1.5, 1.45, 1.35]; } },
    L => {
      if (L.id === 'hvalspyd') {
        L.put('longship', 6, -58, { y: -1.2, ry: -0.35, s: 1.25 }); L.env = 'frost'; L.view([-5, 2.6, 14], [3, 9, -50], 58);
        for (let i = 0; i < 10; i++) L.put('iceshards', (i % 2 ? 1 : -1) * L.r.range(11, 24), L.r.range(-15, 4), { s: L.r.range(0.4, 1.0), ry: i, solid: false });
        L.person('wolf', -5, -10.5, 0.4); L.person('wolf', 5.5, -10, -0.4);
      }
      if (L.id === 'castigliar') { for (const [x, z] of [[-18, -4], [18, -6], [-17, 6], [18, 5]]) L.put('shack', x, z, { ry: -Math.sign(x) * 1.4, rz: 0.08, tint: [0.7, 0.7, 0.7], solid: false }); for (let i = 0; i < 8; i++) L.box('stone', -8 + i * 2.2, 0, -10.8, 0.7, 1, 0.2, 0xaaaaaa, { rz: L.r.range(-0.2, 0.2), solid: false }); }
      if (L.id === 'turtle') {
        L.env = 'ashbay'; L.view([-6, 3, 14], [1, 3.5, -15], 55);
        for (let i = 0; i < 8; i++) L.put('crystal', (i % 2 ? 1 : -1) * L.r.range(10, 22), L.r.range(-14, 6), { s: L.r.range(0.5, 1.3), ry: i, solid: false });
        for (const [x, z, s] of [[-70, -120, 1.6], [80, -140, 2], [-120, -60, 2.2], [130, -50, 2.4], [40, -200, 1.4]]) L.put('seastack', x, z, { y: -2, s, ry: x });
        L.extra('volcano', { x: -220, z: -800 });
      }
      L.scatter(['palm1', 'palm2'], 18, [-40, 40, -10, 25], { out: true, tall: true }); L.scatter(['boulder', 'boulder2', 'log'], 10, [-30, 30, -14, 10], { out: true });
      L.scatter(['tree1', 'tree2', 'shrub'], 20, [-60, 60, 14, 50], { out: true, skip: x => Math.abs(x) < 25 }); L.clutter(['pebbles', 'twigs'], 24);
    }],
  cove: [L => { L.env = 'cove'; L.amb = 'harbor'; L.music = 'fane'; L.surface = 'wood'; L.cover = 'crates'; L.water = { ...SEA, y: -1.5, color: 0x06181e, shallow: 0x12343c, sky: 0x3a4a50, chop: 0.6 };
    L.fixed = { elok: [-4.5, -8.5], laskilar: [5, -8.5], warehouse: [-10.5, 0] }; },
    L => {
      const deck = (x, z, w, d) => {
        L.box('planks', x, -0.35, z, w, 0.35, d, 0xd8c8b8, { solid: false, bottom: true });
        for (const s of [-1, 1]) { L.box('darkwood', x, -0.5, z + s * d / 2, w + 0.3, 0.6, 0.3, 0xffffff, { solid: false }); L.box('darkwood', x + s * w / 2, -0.5, z, 0.3, 0.6, d + 0.3, 0xffffff, { solid: false }); }
        const nx = Math.max(1, Math.round(w / 4)), nz = Math.max(1, Math.round(d / 4));
        for (let i = 0; i <= nx; i++) for (let j = 0; j <= nz; j++) {
          if (i && j && i < nx && j < nz) continue;
          const px = x - w / 2 + i * w / nx, pz = z - d / 2 + j * d / nz, h = 0.7 + L.r() * 0.6;
          L.cyl('darkwood', px, -5, pz, 0.22, 5 + h, 0xffffff, { solid: false, seg: 8 }); L.cyl('leather', px, h - 0.35, pz, 0.25, 0.18, 0xb0a080, { solid: false, seg: 8 });
        }
      };
      deck(0, 0, 28, 24); deck(-19.5, 0, 11, 14); deck(20, -3, 12, 22); deck(0, -16, 4, 8);
      for (let i = 0; i < 26; i++) { const x = L.r.range(-12, 12), z = L.r.range(-10, 10), v = L.r.int(0x90, 0xe0); L.box('planks', x, -0.01, z, L.r.range(1.5, 4), 0.025, 0.3, (v << 16) | ((v * 0.9 | 0) << 8) | (v * 0.8 | 0), { solid: false, bev: 0.008 }); }
      L.box('darkwood', 0, -0.01, 0, 4.4, 0.03, 3.4, 0xffffff, { solid: false, bev: 0.01 }); L.floor('plain', 0, 0.022, 0, 4, 3, 0x080808);
      for (let i = 0; i < 13; i++) L.box('wood', -1.8 + i * 0.3, 0, 0, 0.1, 0.04, 3, 0x8a6a48, { solid: false, bev: 0.01 });
      for (let i = 0; i < 10; i++) L.box('wood', 0, 0.005, -1.35 + i * 0.3, 4, 0.04, 0.1, 0x8a6a48, { solid: false, bev: 0.01 });
      for (const [x, z] of [[-9, 6], [9, 2], [-8.5, -3.5]]) { L.put('barrel', x, z); L.put('barrel', x + 0.8, z + 0.3); }
      // the sea cave, open to the misty bay
      L.op('vault', 'cragrock', 0, -6, -15, 75, 46, 0x8a8478, { gap: 0.42 });
      for (const s of [-1, 1]) { L.put('crag', s * 17, -78, { y: -8, s: 2.6, ry: s, tint: [0.6, 0.6, 0.6] }); L.put('seastack', s * 60, -260, { y: -4, s: 3, ry: s }); }
      for (let i = 0; i < 12; i++) { const a = lerp(0.6, 2.6, (i % 6) / 5) * (i < 6 ? 1 : -1); L.put('crag', Math.sin(a) * 62, -15 - Math.cos(a) * 62, { y: -6, s: L.r.range(1.8, 2.8), ry: i, tint: [0.55, 0.55, 0.55] }); }
      for (const [x, z] of [[-30, -40], [28, -45], [-40, 0], [42, -5], [0, -30], [-15, 15]]) L.put('stalactites', x, z, { y: 34 - Math.hypot(x, z + 15) * 0.25, s: 1.4, ry: x });
      L.put('ship', 14, -36, { y: -2, ry: 1.25, s: 0.9 }); L.put('ship', -34, -44, { y: -2, ry: 0.5, s: 0.8 }); L.put('ship', 10, -190, { y: -2, ry: 1.4, s: 1 });
      L.op('cord', 'leather', [[3, 0.8, -20], [8, 1.5, -26], [12, 4, -31]], 0.06, 0xb0a080); L.op('cord', 'leather', [[13.5, 0.9, -12], [20, 1.2, -22], [26, 4, -30]], 0.06, 0xb0a080);
      for (const [x, z, a] of [[-8, -17, 1.2], [-13, -15, 1.8], [8, -16, -1.3]]) L.put('boat', x, z, { y: -1.75, ry: a, s: 1.5 });
      // warehouse, tavern, watchtower, pen
      L.put('warehouse', -19.5, 0, { y: 0, ry: 1.57 }); L.put('hulltavern', 20.5, -5, { y: 0, ry: -1.57 }); L.put('tower', 21, 5.5, { y: 0, s: 1.1 });
      L.put('crane', -11, -10.5, { ry: 3.14 + 0.5 }); L.put('logpen', 11, 8.5, { ry: -1.9, s: 0.9 }); L.person('folk4', 11, 8.5, -1.9, { pose: 'kneel' });
      for (const [x, z, a] of [[-7.5, -11.6, 0.2], [0.5, -19.5, -0.2], [8.5, -11.6, 0.1]]) L.put('jollyroger', x, z, { ry: a, s: 0.9, solid: z > -12 ? undefined : false });
      for (const [x, z] of [[-13.3, -6], [13.3, 3], [-13.3, 10], [3, -11.6], [13.3, -11.4]]) L.put('lantern', x, z, { ry: x < 0 ? 0 : 3.14 });
      goods(L, [[-12.3, -5], [-12.3, 4.5], [12.3, -9], [-11.5, 9.5], [12.4, 0.5], [-2.5, -11.3]]);
      L.put('cannon', 10.5, -11, { ry: 3.14 }); L.put('table', 12.2, -4, 1.57); L.put('stool', 11.3, -3.2); L.put('stool', 11.4, -5); L.put('weaponrack', -13.3, -2.8, 1.57);
      for (const [x, z] of [[-7, 5], [7.5, -3], [-3, 9], [6, 9.5], [-9, -6]]) L.put('coil', x, z, { ry: z, s: 1.3 });
      L.decals(['mud', 'moss', 'mud', 'scorch'], 14); L.clutter(['shards', 'twigs', 'coins'], 10, { edge: true, s0: 0.4, s1: 0.8 });
      L.person('pirate', 11.5, -1.5, -1.5); L.person('pirate', -11.8, 6.5, 1.5); L.person('thug', 14.5, -6, -1.4, { pose: 'talk' });
      L.light(14, 2.5, -4, 0xff9040, 20, 16, true); L.light(-14, 3, 0, 0xff9040, 12, 14, true);
      L.extra('shaft', { x: 0, y: 26, z: -80, tx: 0, ty: 0, tz: -10, r: 9, color: 0xa0c0d0, a: 0.05 });
      L.emit('mist', 0, 0, -60, 5, 0x8090a0);
    }],
  ruins: [L => {
    const flood = L.id === 'mezro';
    wild(L.id === 'hisari' ? 'mist' : 'ruins', { tex: { a: 'grass', b: 'cobble' }, worn: 1, fn: flood ? (x, z, h, out) => lerp(h, -1.6 + (fbm(x * 0.08, z * 0.08, 5) - 0.5) * 1.5, smooth((out - 1) / 5) * (1 - smooth((out - 45) / 20)) * (z < 6 ? 1 : 0)) : undefined })(L);
    L.music = 'ruins'; L.cover = 'brokenpillar';
    if (flood) L.water = { y: -0.6, color: 0x1c2c20, shallow: 0x4a6a48, wave: 0.02, chop: 0.5 };
  }, L => {
    if (L.id === 'mezro' || L.id === 'hisari') {
      const mz = L.id === 'mezro';
      if (mz) { L.put('mezrotemple', 2, -29, { y: -0.8, ry: -0.2, s: 1.1 }); L.put('ziggurat', -42, -62, { s: 1.3, ry: 0.6, solid: false }); L.put('omuruin', 26, -16, { y: -1, ry: -0.9, s: 1.1 }); L.put('omuruin', -26, -22, { y: -1, ry: 0.8 }); }
      else { L.put('sunkendome', 3, -25, { y: 0, ry: -0.3, s: 1.2 }); L.put('sunkendome', -28, -40, { y: -2, ry: 1.2, s: 1.1 }); L.put('dome', 34, -48, { y: -3, s: 1.4, rz: 0.15, tint: [0.8, 0.9, 0.7] }); }
      L.clearAround(2, -26, 17).clearAround(0, -14, 10).clearAround(24, -16, 8).clearAround(-24, -20, 8).clearAround(-38, -55, 18);
      for (const s of [-1, 1]) {
        for (let i = 0; i < 4; i++) L.put(i % 2 ? 'brokenpillar' : 'pillar', s * (15.5 + i * 0.3), 6 - i * 6, { y: -0.6, s: 1.2, ry: i });
        L.put(mz ? 'statue' : 'idol_serpent', s * 8.5, -13, { y: -0.2, s: mz ? 1.3 : 1.8, ry: -s * 0.3, solid: false });
      }
      for (let i = 0; i < 6; i++) L.box('slabs', L.r.range(-8, 8), -0.05, L.r.range(-6, 6), L.r.range(2, 4), 0.08, L.r.range(2, 3), 0xd0c8b8, { ry: L.r(), solid: false });
      L.decals(['moss', 'leaves', mz ? 'maze' : 'glyph'], 8, { y: 0.04 }); L.clutter(['pebbles', 'shards', 'rubble'], 10, { s0: 0.3, s1: 0.6, edge: true });
      if (mz) L.scatter(['reeds'], 40, [-30, 30, -30, 4], { out: true, s0: 1.2, s1: 1.8, shadow: false });
      L.shaft(0, -6, 2.5); L.view([-5, 3, 14], [2, 7, -28], 58); L.jungle({ k: 0.8, minY: -0.8 });
      return;
    }
    L.put('arch', 0, -15, { s: 1.3, solid: false }); for (const s of [-1, 1]) { L.put('ziggurat', s * 30, -45, { s: 1.2, ry: s }); L.put('statue', s * 7, -14, { solid: false }); }
    for (let i = 0; i < 6; i++) L.box('slabs', L.r.range(-8, 8), -0.05, L.r.range(-6, 6), L.r.range(2, 4), 0.08, L.r.range(2, 3), 0xd0c8b8, { ry: L.r(), solid: false });
    L.decals(['moss', 'leaves', 'maze'], 8, { y: 0.04 }); ruins(L, 1.3); L.shaft(0, -6, 2.5); L.jungle({ k: 0.8 });
  }],
  spire: [L => { wild('ruins', { amp: 8 })(L); L.music = 'ruins'; L.fixed = { climb: [-3, -9], top: [5, -8.5] }; }, L => {
    L.put('firefinger', 2, -30, { y: -1, s: 0.9, ry: -0.1 }); L.clearAround(2, -30, 17).clearAround(0, -16, 11);
    L.emit('fire', 2.45, 55, -30, 6); L.emit('smoke', 2.45, 60, -30, 4); L.extra('halo', { x: 2.45, y: 57, z: -30, r: 9, color: 0xff7020, a: 0.5 });
    L.put('cliffrock', -13, -15, { s: 2.2, solid: false }); L.put('cliffrock', 14, -16, { s: 2, ry: 2, solid: false });
    L.put('nest', 11, 8); L.clutter(['bones', 'pebbles'], 14, { edge: true });
    for (const [y, o] of [[30, 16], [42, -20], [22, 22]]) L.person('pterafolk', 2, -30, 0, { y, fly: 1, orbit: o, k: 1.6 });
    L.view([-4, 2, 20], [2, 24, -30], 68); L.jungle({ k: 0.9 });
  }],
  gorge: [L => {
    const dead = L.id === 'kahakla';
    wild('ruins', { amp: 6, tex: { a: dead ? 'sand' : 'soil', b: dead ? 'coral' : 'mud', rock: dead ? 'cragrock' : 'cliff', tintR: dead ? [1.2, 1.05, 0.9] : undefined, tintB: dead ? [1.1, 1, 0.9] : undefined }, fn: (x, z, h) => h + smooth((Math.abs(x) - 22) / 12) * 34 * (0.8 + noise(z * 0.05, x * 0.05) * 0.4) - (dead ? 0 : smooth(1 - Math.abs(x - 4 - Math.sin(z * 0.07) * 4) / 5) * smooth((-z - 13) / 6) * 1.5), grass: dead ? false : {} })(L);
    L.music = 'ruins'; L.surface = 'dirt';
    if (!dead) { L.swap = { shrine: ['maskguard', 1] }; L.water = { y: -0.7, color: 0x1e3a30, shallow: 0x4a7a60, wave: 0.03, flow: [0, 1.2] }; }
  }, L => {
    const dead = L.id === 'kahakla';
    for (let i = 0; i < 4; i++) for (const s of [-1, 1]) L.put(dead ? 'coralcliff' : 'gorgecliff', s * (24 + (i % 2) * 3), 8 - i * 32, { y: -2, ry: -s * 1.57 + (i % 2 ? 0.15 : -0.1), s: 1.1 + (i % 2) * 0.15 });
    if (dead) {
      L.put('seabones', -6, -24, { y: 0.5, ry: -0.3, s: 1.25 }); L.put('seabones', 17, -52, { y: 6, ry: 3.4, s: 1.6, rz: 0.2 });
      for (const [x, y, z, s] of [[-19, 9, -8, 1.6], [19.5, 13, -20, 2], [-20, 16, -40, 2.2], [19, 6, 2, 1.2], [8, 1.5, -14, 0.8]]) L.put('ammonite', x, z, { y, s, ry: x < 0 ? 1.2 : -1.2, rz: x });
      L.scatter(['coral'], 34, [-19, 19, -40, 14], { s0: 1, s1: 3, out: true }); L.put('ribs', 12, -34, { ry: 0.5, s: 1.2, solid: false });
      L.view([4, 3, 14], [-2, 7, -26], 58);
    } else {
      L.put('gorgebridge', 0, -30, { y: -2, s: 0.85, ry: 0.12 });
      L.scatter(['tree3', 'shrub', 'fern', 'banana'], 40, [-19, 19, -70, -13], { out: true, minY: -0.3, skip: (x, z) => Math.abs(x) < 9 && z > -40 });
      L.scatter(['treefar'], 30, [-60, 60, -160, -70], { out: true, s0: 1.2, s1: 1.8, shadow: false });
      for (const s of [-1, 1]) L.put('brokenpillar', s * 9, -13, { solid: false });
      L.emit('mist', 0, 1, -40, 3, 0xb0c0b0); L.view([-4, 3, 13], [0, 9, -30], 58);
    }
    for (let i = 0; i < 10; i++) L.put(i % 3 ? 'boulder2' : 'rock1', (i % 2 ? 1 : -1) * L.r.range(16, 19), -30 + i * 4.5, { s: L.r.range(1.5, 2.6), ry: i, solid: false });
    L.clutter(['pebbles', 'bones'], 30);
  }],
  swamp: [L => { wild('swamp', { amp: 3, rim: 20, tex: { a: 'mud', b: 'grass', tintB: [0.5, 0.5, 0.36] }, worn: 0.6, grass: { density: 0.4, color: 0x2a3018, tip: 0x5a5a30 }, fn: (x, z, h, out) => (out > 2 ? lerp(h, -1.2 + (fbm(x * 0.05, z * 0.05, 3) - 0.5) * 4, smooth((out - 2) / 6)) : h) })(L); L.water = { y: -0.5, color: 0x141c10, shallow: 0x3a4a20, wave: 0.02, chop: 0.4 }; L.amb = 'swamp'; L.music = 'ruins'; },
    L => {
      if (L.id === 'dungrunglung') { L.put('frogshrine', 0, -27, { y: -0.6, s: 1.05 }); L.view([-4, 3, 14], [0, 6.5, -26], 58); for (let i = 0; i < 13; i++) { const a = lerp(-2.1, 2.1, i / 12); if (Math.abs(a) > 0.3) L.put('thorns', Math.sin(a) * 17, -Math.cos(a) * 15, { ry: -a, s: 1.5, solid: false }); } for (const s of [-1, 1]) L.put('goblinhut', s * 15, -16, { y: -0.5, ry: -s * 0.6, s: 1.3, solid: false }); L.person('grung', -9, -11.5, 0.5); L.person('grung', 9, -11.5, -0.5); }
      else if (L.id === 'aldani') { L.put('heartmote', 30, -150, { y: 55, s: 2.2, spin: 0.02, shadow: false }); L.view([-3, 2.5, 14], [12, 16, -60], 58); }
      L.scatter(['reeds'], 60, [-30, 30, -30, 20], { out: true, s0: 0.8, s1: 1.5, shadow: false }); L.scatter(['deadtree', 'tree2', 'tree3'], 24, [-60, 60, -60, 10], { out: true, tall: true, skip: (x, z) => L.id === 'dungrunglung' && Math.hypot(x, z + 26) < 16 });
      L.clutter(['twigs', 'mushrooms', 'fern2'], 20, { edge: true }); L.emit('mist', 0, 0.5, -14, 3, 0x90a080);
    }],
  bones: [L => {
    wild('swamp', { fn: (x, z, h, out) => { const k = z < 8 ? 1 : 0.3; return lerp(h, -2.2, smooth((out - 0.5) / 4) * (z < 8 ? 1 : 0)) + smooth((out - 24) / 10) * 20 * k; }, tex: { a: 'grass', b: 'mud' } })(L);
    L.music = 'ruins'; L.water = { y: -0.5, color: 0x10281e, shallow: 0x2e5a40, wave: 0.02, chop: 0.5 }; L.swap = { pool: ['rockpool', 0.9] }; L.fixed = { pool: [-5, -8.5], door: [-10, -2] };
  }, L => {
    L.put('dragonbones', -3, -22, { y: -1.2, s: 1.05, ry: -0.15 });
    for (let i = 0; i < 6; i++) { const a = lerp(-1.9, 1.9, i / 5); L.put('gorgecliff', Math.sin(a) * 42, -Math.cos(a) * 40, { y: -3, ry: -a, s: 0.9 }); }
    L.put('boulder2', -14.5, -6, { y: -1, s: 2.5, ry: 1 }); L.put('ruinwall', -12.6, -3.4, { y: -1, ry: 1.1, s: 1.2, solid: false }); L.put('vines', -11.5, -3, { y: 4.5, s: 1.2, ry: 1.1 });
    L.extra('falls', { x: -24, y: -0.5, z: -30, w: 3, h: 18, ry: 0.7 });
    L.clutter(['bones', 'pebbles'], 24); L.scatter(['fern', 'shrub', 'mushrooms', 'reeds'], 40, [-16, 16, -14, 14], { out: true }); L.shaft(-3, -18, 4); L.shaft(0, -4, 3);
    L.view([-4, 3, 14], [0, 6, -22], 58);
  }],
  plateau: [L => { wild('dusk', { tex: { a: 'soil', b: 'mud', tintA: [0.8, 0.85, 0.9], tintB: [0.8, 0.85, 0.9] }, grass: { density: 0.35, color: 0x4a4028, tip: 0x7a6c48 }, fn: (x, z, h, out) => h - smooth((out - 12) / 8) * 60, rim: 0 })(L); L.music = 'fane'; L.amb = 'wind'; L.fixed = { pupu: [-6, -8], nest: [6, -8] }; }, L => {
    L.put('skullgate', 5, -16, { y: 0, ry: -0.15, s: 1.25 }); L.put('haghut', -11, -15, { y: 0, ry: 0.6, s: 1.2 });
    for (const [x, z] of [[-19, -4], [-18, 6], [19, -6], [18, 5]]) L.put('ruinhut', x, z, { ry: Math.atan2(-x, -z), solid: false, s: 1.1 });
    L.put('cauldron', -8.5, -11.5, { s: 1.3, solid: false }); L.emit('smoke', -8.5, 1.5, -11.5, 0.4, 0x3a5a40);
    L.scatter(['deadtree'], 7, [-22, 22, -22, 0], { out: true, skip: (x, z) => Math.abs(x - 2) < 16 && z < -10 }); L.clutter(['bones', 'pebbles', 'twigs'], 30);
    L.put('well', 11.5, 7);
    L.scatter(['treefar'], 160, [-260, 260, -320, 40], { out: true, s0: 1.4, s1: 2.4, shadow: false, dy: -6, flat: true });
    L.extra('below', { y: -60 }); L.extra('clouds', { y: -30, color: 0xd0a0a0, a: 0.4 });
    L.person('pterafolk', 0, -30, 0, { y: 16, fly: 1, orbit: 18, k: 1.4 });
    L.view([0, 3, 11], [1, 4.5, -16], 58);
  }],
  ziggurat: [L => { wild('mist', { tex: { a: 'grass', b: 'slabs' } })(L); L.music = 'ruins'; }, L => {
    L.put('ziggurat', 0, -28, { s: 1.3, solid: false }); for (const s of [-1, 1]) { L.put('thorns', s * 8, -13, { s: 1.5, ry: s * 0.3 }); L.put('idol', s * 4, -12.5, { solid: false }); L.put('brazier', s * 12, -10); }
    L.scatter(['orchid', 'bloom'], 14, [-16, 16, -14, 12], { out: true }); L.shaft(0, -8, 3, 0xc0e0ff); L.jungle({ k: 0.9 });
  }],
  monastery: [L => { L.env = 'aerie'; L.music = 'ruins'; L.amb = 'wind'; L.surface = 'stone'; L.cover = 'brokenpillar';
    L.land({ amp: 25, rim: 160, grass: false, fn: (x, z, h) => h - 90, tex: { a: 'grass', b: 'leaves', rock: 'cragrock', forest: 1, shade: () => 1, tintR: [0.7, 0.65, 0.6] } });
    L.fixed = { asharra: [-3.5, -8.5], dance: [4.5, -8.5], mwax: [-10, -1], gargoyles: [10, -1] }; },
    L => {
      const air = L.height; L.height = () => 0;
      const stone = 0xd8ccb4;
      // the terrace and the crag that carries it
      L.box('slabs', 0, -3, -6, 30, 3, 38, 0xe0d4c0, { solid: false, open: 0 }); L.box('blocks', 0, -1.2, -6, 30.8, 0.9, 38.8, stone, { solid: false });
      L.box('blocks', 0, -9, -6, 29, 8, 37, 0xb8ac98, { solid: false, bottom: true });
      for (let i = 0; i < 8; i++) for (const s of [-1, 1]) L.box('blocks', s * 15, -7, -22 + i * 4.6, 1.4, 6, 1.2, stone, { solid: false, bottom: true });
      L.put('crag', 0, -8, { y: -62, s: 3.6, ry: 1 }); L.put('crag', -6, 2, { y: -50, s: 2.8, ry: 3 }); L.put('crag', 8, -16, { y: -48, s: 2.8, ry: 5 });
      L.put('monastery', 0, -21.5, { y: 0, s: 0.95 });
      for (const s of [-1, 1]) {
        L.put('crag', s * 27, -26, { y: -40, s: 2.6, ry: s * 2 }); L.cyl('blocks', s * 26, -4, -25, 5, 4.5, stone, { solid: false }); L.put('eyrie', s * 26, -25, { y: 0.5, ry: -s * 0.6, s: s < 0 ? 1 : 0.85 });
        L.put('bridge', s * 18.5, -19.5, { y: 0.3, ry: s * 2.2, s: 1.25 });
        rail(L, s * 14.2, -11, s * 14.2, 12.5, 'blocks', stone, 0.15);
        for (const z of [-8, 6]) L.put('planter', s * 12.6, z, { ry: 1.57 });
        L.put('windtotem', s * 7.5, -12.2, { solid: false }); L.put('windtotem', s * 13.3, 2.5); L.put('brazier', s * 10, -11.5);
        L.put('idol_cat', s * 12.5, -11.8, { ry: -s * 0.5, s: 0.9, solid: false, tint: [1.1, 0.85, 0.6] });
      }
      rail(L, -14.2, 12.6, 14.2, 12.6, 'blocks', stone, 0.3);
      L.put('crag', 44, -70, { y: -70, s: 5, ry: 2 }); L.put('eyrie', 45, -70, { y: 8, s: 1.4, ry: -0.5 }); L.put('crag', -60, -90, { y: -80, s: 5, ry: 4 }); L.put('eyrie', -58, -90, { y: -2, s: 1.5, ry: 0.5 });
      // the floor of the seven winds
      L.cyl('terra', 0, 0, 0, 6.2, 0.012, 0xc8b0a0, { seg: 48, solid: false, bev: 0 }); L.cyl('tiles', 0, 0, 0, 5.7, 0.02, 0xe8dcc8, { seg: 48, solid: false, bev: 0 });
      maze(L, 0, 0, 4.2, 'bronze', 0xd0b890); brazierRing(L, 7, 5.0);
      for (const s of [-1, 1]) L.floor('cobble', s * 9.5, 0.008, 0, 1.4, 24, 0xc8b8a0);
      L.floor('weave', -10, 0.01, -1, 3, 4, 0xe0b0a0); L.put('armchair', -11.6, -2.6, 1.2); L.put('vase', -11.8, 0.8); L.put('table', -11.8, 2.2, 1.57);
      for (const s of [-1, 1]) L.extra('bunting', { x0: s * 8, z0: -17, x1: s * 24, z1: -24, y: 9 });
      L.put('crag', 90, -40, { y: -95, s: 7, ry: 1, tint: [0.8, 0.75, 0.7] }); L.put('crag', 110, 10, { y: -95, s: 8, ry: 3, tint: [0.8, 0.75, 0.7] });
      L.person('aarakocra', 0, -22, 0, { y: 16, fly: 1, orbit: 20 }); L.person('aarakocra2', -6, -30, 0, { y: 24, fly: 1, orbit: -26 }); L.person('aarakocra', 10, -18, 0, { y: 11, fly: 1, orbit: 14 });
      L.person('aarakocra2', 11.5, -6, -1.2); L.person('aarakocra', -9, -11, 0.5);
      L.decals(['crack', 'crack', 'moss', 'leaves'], 14, { y: 0.01 }); L.clutter(['pebbles', 'shards', 'twigs'], 18, { edge: true });
      for (const [x, z] of [[-15, -5], [15, 4], [-8, 13.3], [9, 13.3], [15, -14]]) L.put('vines', x, z, { y: -0.5, s: 1.8, ry: x });
      L.put('heartmote', -150, -260, { y: 10, s: 2, spin: 0.02, shadow: false });
      L.height = air; below(L, -90); L.extra('clouds', { y: -40, color: 0xffe0c0, a: 0.55 });
      L.view([-6, 4.5, 16], [1, 7, -20], 60);
    }],
  garden: [L => { wild('garden', { tex: { a: 'grass', b: 'slabs', tintB: [0.85, 0.8, 0.72] }, worn: 0.8 })(L); L.music = 'love'; L.cover = 'brokenpillar'; L.swap = { dome: ['belvedere', 0.32] }; }, L => {
    for (let i = 0; i < 3; i++) {
      const w = 46 - i * 10, z = -17 - i * 5, y = i * 3;
      L.box('mossy', 0, y, z - 6, w, 3, 18, 0xffffff, { solid: false }); L.box('blocks', 0, y + 2.8, z + 3, w + 0.4, 0.35, 0.6, 0xd8ccb8, { solid: false });
      for (let x = -w / 2 + 2; x <= w / 2 - 2; x += 4) {
        if (Math.abs(x) < 3) continue;
        L.box('blocks', x, y, z + 3.1, 0.7, 2.8, 0.5, 0xc8bca8, { solid: false });
        L.put(L.r.pick(['bloom', 'shrub', 'bloom', 'tree4']), x + 1.5, z + 1.5, { y: y + 3, s: 0.9, ry: x }); L.put('vines', x + 2, z + 3.3, { y: y + 3, s: 0.9 });
      }
      L.op('stairs', 'slabs', 0, y, z + 6, 5, 10, 0.3, 0.3, 0xd8ccb8);
    }
    L.put('belvedere', 0, -36, { y: 9, s: 1.05 });
    for (const s of [-1, 1]) { L.extra('falls', { x: s * 12, z: -14.2, w: 2.5, h: 3, ry: 0 }); L.extra('falls', { x: s * 8, y: 3, z: -19.2, w: 2, h: 3, ry: 0 }); L.put('idol', s * 4, -12.5, { solid: false }); }
    for (const [x, z] of [[-15, -6], [15, -5], [-15, 4], [15, 5]]) L.put(L.r.pick(['statue', 'gstatue']), x, z, { ry: -Math.sign(x) * 1.3, s: 0.8, solid: false });
    L.scatter(['bloom', 'orchid', 'fern', 'elephant'], 50, [-22, 22, -12, 16], { out: true }); L.scatter(['tree4', 'tree1'], 14, [-45, 45, -20, 10], { out: true, tall: true, skip: (x, z) => z > 0 || Math.abs(x) < 24 });
    L.scatter(['treefar'], 30, [-120, 120, -140, -50], { out: true, s0: 1.2, s1: 1.8, shadow: false });
    if (L.id === 'nangalore') L.view([-5, 3, 15], [0, 10, -32], 58);
  }],
  blight: [L => { wild('blight', { tex: { a: 'ash', b: 'mud', tintA: [0.8, 0.8, 0.9] }, grass: { color: 0x3a3a2a, tip: 0x6a6450, density: 0.3 } })(L); L.music = 'tomb'; L.amb = 'wind'; }, L => {
    const home = L.id === 'wastes';
    if (home) { L.env = 'wastes'; L.put('shellpalace', 8, -30, { y: -0.3, ry: -0.75, s: 1.0 }); L.put('shellpalace', -42, -55, { y: -2, ry: 0.9, s: 0.9, rz: 0.12 }); L.view([-5, 4, 13], [3, 7, -28], 55); L.light(6, 13, -26, 0x3050ff, 40, 30); }
    else L.put('ribs', -14, -20, { s: 1.6, ry: 0.6 });
    const clear = (x, z) => home && (Math.hypot(x - 6, z + 28) < 22 || (Math.abs(x) < 14 && z < -10 && z > -30));
    L.scatter(['deadtree'], 40, [-50, 50, -50, 10], { out: true, tall: true, s0: 0.8, s1: 1.6, skip: clear });
    L.scatter(['brokenpillar', 'rubble', 'ruinwall'], 10, [-26, 26, -24, 14], { out: true, tall: true, skip: clear });
    for (const s of [-1, 1]) { L.put('tablet', s * 11.5, -11.5, { s: 1.5, ry: -s * 0.3, solid: false }); L.decal('tri', s * 11.5 - s * 0.08, 2.3, -11.5 + 0.26, 1.5, { wall: true, ry: -s * 0.3, glow: true, c: 0x2040e0 }); }
    L.decal('scorch', 0, 0.02, 0, 11); L.decal('tri', 0, 0.03, -1, 4.5, { glow: true, c: 0x101c70 });
    for (let i = 0; i < 7; i++) { const a = i / 7 * 6.283; L.put(i % 2 ? 'bones' : 'candlepile', Math.sin(a) * 4.6, Math.cos(a) * 4.6 - 1, { s: i % 2 ? 1 : 1.6, ry: a, solid: false }); }
    L.clutter(['bones', 'skullpile', 'twigs'], 24, { s0: 0.5, s1: 1, edge: true }); L.emit('mist', 0, 0.5, -10, 3, 0x606878);
  }],
  earthmote: [L => { L.area(11, 10); L.env = 'mote'; L.music = 'fane'; L.amb = 'wind'; L.surface = 'stone';
    L.land({ amp: 6, rim: 120, grass: false, fn: (x, z, h) => (z > 0 ? h * (1 - smooth((z - 60) / 100)) : h) - 70, tex: { a: 'grass', b: 'mud', forest: 1, shade: () => 1, tintA: [0.6, 0.65, 0.5], size: 1200 } }); L.water = { y: -71, color: 0x1a2418, shallow: 0x3a4a30, wave: 0.02 };
    L.fixed = { valindra: [0, -6.5] }; },
    L => {
      const air = L.height; L.height = () => 0;
      // a ledge hollowed into the flank of the Heart
      L.op('lathe', 'cragrock', 0, -34, -6, [[1, 0], [5, 8], [11, 18], [16, 26], [18.5, 31], [18.5, 33.6], [17.5, 33.95], [0, 33.95]], 0xa89888, { seg: 40 });
      L.cyl('slabs', 0, -0.1, -3, 13.5, 0.1, 0xb8b0a8, { seg: 40, solid: false, bev: 0 });
      L.put('stonetree', 0, -21, { y: -0.5, s: 1.15 });
      for (let i = 0; i < 11; i++) { const a = lerp(-1.75, 1.75, i / 10), d = 19 + L.r() * 2; L.put(i % 3 ? 'cliffrock' : 'crag', Math.sin(a) * d, -4 - Math.cos(a) * d * 0.85, i % 3 ? { y: -1, s: L.r.range(2.2, 3.2), ry: -a } : { y: -6, s: 0.9, ry: i, tint: [0.8, 0.75, 0.7] }); }
      for (let i = 0; i < 9; i++) { const a = lerp(1.9, 4.4, i / 8); L.put(i % 2 ? 'boulder2' : 'rock1', Math.sin(a) * 16.5, -4 - Math.cos(a) * 15.5, { y: -0.3, s: 1.3, ry: i }); }
      for (const s of [-1, 1]) { L.put('roots', s * 12.5, -6, { s: 2.2, ry: s, solid: false, tint: [0.9, 0.9, 0.9] }); L.put('roots', s * 13, 3, { s: 1.8, ry: s * 2, solid: false }); L.put('crag', s * 15, -14, { y: -24, s: 1.3, ry: s, tint: [0.8, 0.72, 0.68] }); }
      // Valindra's study
      for (let i = 0; i < 9; i++) { const a = (i - 4) * 0.2, x = Math.sin(a) * 12.5, z = -1 - Math.cos(a) * 11.5; if (i !== 4) L.put('shelf', x, z, { ry: -a, s: 1.5, solid: false }); }
      L.box('velvet', 0, 0, -5, 7, 0.03, 6, 0x8a2020, { solid: false, bev: 0.01 }); L.box('weave', 0, 0.01, -5, 5.6, 0.03, 4.6, 0xc08070, { solid: false, bev: 0.01 });
      L.put('desk', -4.5, -8.5, { ry: 0.4, s: 1.2 }); L.put('armchair', 4.6, -8.8, { ry: -0.5, s: 1.2 }); L.put('table', 6.5, -6.5, -0.8); L.put('brasspot', 6.5, -6.5, { y: 0.98, s: 0.8 });
      for (const s of [-1, 1]) { L.put('candlestand', s * 2.6, -10); L.put('candlepile', s * 7.5, -9, { s: 2 }); L.put('banner', s * 8.5, -10.5, { tint: [1, 0.25, 0.2], ry: -s * 0.5, solid: false }); }
      L.put('cage', 9.5, -2, { ry: -1.4 }); L.put('crates', 9.8, 1.5, 1.4); L.put('pool', -8.5, -3.5, { s: 0.8, tint: [0.3, 0.3, 0.4] });
      L.cyl('marble', -5, 0, 3.5, 3, 0.015, 0x6a6060, { seg: 32, solid: false, bev: 0 }); L.decal('rune', -5, 0.02, 3.5, 5.5, { glow: true, c: 0x601008 }); L.emit('sparkle', -5, 0.8, 3.5, 1.6, 0xff5030); L.light(-5, 1.5, 3.5, 0xff4020, 10, 10);
      L.light(0, 4, -6, 0xffb070, 14, 18);
      for (const [x, z] of [[-8, -8], [8.5, -5], [-10, 1], [9, 5]]) L.person('zombie', x, z, Math.atan2(-x, -z));
      L.person('girallonz', -11, -11, 0.7, { still: 1 });
      L.decals(['crack', 'mud'], 10); L.clutter(['pebbles', 'shards'], 16, { edge: true });
      for (let i = 0; i < 12; i++) { const a = i * 0.9 + 2, d = L.r.range(26, 60); L.put('shard', Math.sin(a) * d, -Math.cos(a) * d - 10, { y: L.r.range(-12, 14), s: L.r.range(0.8, 2.6), ry: i, bob: 0.8, spin: 0.05, shadow: false }); }
      for (const s of [-1, 1]) L.extra('falls', { x: s * 12, y: -50, z: 6, w: 1.2, h: 49, ry: s * 0.8, color: 0xc06048, fade: true });
      L.height = air; below(L, -70, 120); L.extra('clouds', { y: -35, color: 0xd0d8d0, a: 0.5 });
      // seen whole from the swamp on arrival
      L.put('heartmote', 0, 420, { y: 0, s: 2.2, spin: 0.03, shadow: false, tag: 'vista' });
      L.extra('falls', { x: 3, y: -80, z: 421, w: 2.5, h: 40, ry: 0, color: 0xc06048, fade: true, tag: 'vista2' });
      L.scatter(['treefar'], 200, [-180, 180, 250, 500], { out: true, s0: 1.0, s1: 1.7, shadow: false, dy: -4, flat: true });
      L.view([-22, -28, 540], [0, 0, 420], 55, { only: true });
    }],
  volcanic: [L => { wild('volcanic', { amp: 30, rim: 160, grass: false, tex: { a: 'ash', b: 'cliff', rock: 'cliff', tintA: [0.7, 0.65, 0.65], forest: 0 }, fn: (x, z, h) => lerp(h, -3, smooth((-z - 14) / 3) * (1 - smooth((-z - 30) / 4))) })(L); L.music = 'fane'; L.amb = 'fire'; L.surface = 'stone'; L.cover = 'rock3'; },
    L => {
      L.floor('lava', 0, -1.5, -22, 400, 20); for (const x of [-10, 0, 10]) L.light(x, 1, -14, 0xff5010, 30, 22, true);
      L.scatter(['spire', 'crag', 'cliffrock', 'cliffrock'], Math.round(L.id === 'yklwazi' ? 30 : 16), [-40, 40, -60, 10], { out: true, tall: true, s0: 0.5, s1: 1.3, tint: [0.6, 0.55, 0.55], skip: (x, z) => z < -13 && z > -34 });
      if (L.id === 'shilku') for (let i = 0; i < 6; i++) L.put(HOUSES[i % 5], (i % 2 ? 1 : -1) * (19 + (i % 3) * 3), -8 + i * 3, { y: -2.5, ry: i, rz: 0.15, tint: [0.4, 0.38, 0.38] });
      L.scatter(['vent', 'rock1', 'boulder2'], 12, [-30, 30, -12, 14], { out: true, tint: [0.5, 0.45, 0.45] }); L.clutter(['pebbles', 'bones'], 30);
      L.extra('volcano', { x: 60, z: -420 }); L.emit('smoke', -20, 0, -24, 3); L.emit('smoke', 25, 0, -22, 3);
    }],
  sunken: [L => { L.env = 'under'; L.amb = 'under'; L.music = 'ruins'; L.surface = 'sand'; L.land({ amp: 10, rim: 40, tex: { a: 'sand', b: 'coral', rock: 'coral' }, grass: { color: 0x1e4a3a, tip: 0x4a8a6a, tall: 0.8, density: 0.25 } }); }, L => {
    for (const [x, z] of [[-18, -8], [-8, -18], [9, -18], [18, -6]]) L.put('hut', x, z, { ry: x, rz: 0.12, tint: [0.5, 0.7, 0.7], solid: false });
    L.scatter(['coral'], 50, [-30, 30, -30, 14], { s0: 0.8, s1: 2.5 }); ruins(L, 0.7); for (let i = 0; i < 5; i++) L.shaft(-10 + i * 5, L.r.range(-6, 6), 1.5, 0x80e0ff, 0.12);
    L.person('shark', -6, -16, 1, { y: 5, fly: 1 });
  }],
  forge: [L => { L.env = 'forge'; L.hall({ h: 9, wall: 'blocks', trim: 'bronze', floor: 'slabs', c: 0x9a9088, fc: 0x8a8078, music: 'fane', amb: 'fire', cover: 'anvil', decals: ['scorch', 'crack'], wallDecals: ['glyph', 'band'] }); }, L => {
    L.put('forge', -8, -10.8, { s: 1.2, solid: false }); L.put('forge', 8, -10.8, { s: 1.2, solid: false }); L.floor('lava', 0, 0.02, -11.3, 26, 0.8);
    for (const s of [-1, 1]) { L.box('blocks', s * 13.5, 0, -11.3, 1, 9, 1.4, 0x8a8078, { solid: false }); for (let i = 0; i < 3; i++) L.put('chains', s * (4 + i * 3), -8, { y: 9, s: 1.5 }); }
    L.put('weaponrack', -12.5, 9, 1.57); L.put('minecart', 12, 9); L.light(0, 5, 0, 0xffa060, 14, 24);
  }],
  mine: [L => { L.env = 'lair'; L.cave({ tint: [0.7, 0.55, 0.5], clutter: ['pebbles', 'pebbles', 'bones', 'coins'] }); L.fixed = { tinder: [0, -9.5], kobolds: [-8, -4] }; }, L => {
    L.put('hoard', 0, -14, { s: 1.8, y: 0 }); L.put('hoard', -9, -13, { s: 1.2, y: 0, ry: 2 }); L.put('hoard', 10, -13, { s: 1.3, y: 0, ry: 4 });
    L.floor('lava', 17, 0.05, 0, 5, 40); L.light(14, 2, 0, 0xff5010, 40, 26, true); L.light(0, 6, -8, 0xffb050, 25, 24);
    for (let i = 0; i < 4; i++) { L.box('darkwood', -14, 0, -9 + i * 6, 0.5, 6, 0.5, 0xffffff, { solid: false }); L.put('torch', -13.7, -9 + i * 6, { y: 3, ry: 1.57, s: 1.5 }); }
    L.box('darkwood', -14, 6, 0, 0.6, 0.5, 20, 0xffffff, { solid: false });
  }],

  omu: [L => { L.area(16, 12); wild('omu', { tex: { a: 'grass', b: 'cobble' }, worn: 1, fn: (x, z, h, out) => { const rift = smooth(1 - Math.abs(z + 24 + Math.sin(x * 0.1) * 3) / 6), far = smooth(1.3 - Math.abs(z + 78 + Math.sin(x * 0.06) * 8) / 11); return lerp(h, -8, Math.max(rift, far)) + smooth((out - 120) / 40) * 110; } })(L); L.terrain.inner = 90; L.terrain.n = 190; L.music = 'omu'; L.cover = 'brokenpillar'; L.fixed = { rift: [0, -10.5], falls: [-13, -9], fane: [12, -9.5], obelisk: [6.5, -10], shrines: [-6.5, -10] }; },
    L => {
      L.floor('lava', 0, -3.5, -24, 300, 16); L.floor('lava', 0, -3.5, -78, 400, 50, 0xffc0a0); L.light(0, 0, -17, 0xff5010, 50, 30, true); L.emit('smoke', -15, -3, -24, 3); L.emit('smoke', 20, -3, -24, 3);
      for (const x of [-60, 10, 70]) L.emit('smoke', x, -3, -78, 4);
      L.put('ziggurat', 30, -112, { s: 1.8, ry: -0.3, solid: false }); L.put('obelisk', -14, -118, { s: 3, solid: false }); L.put('dome', -50, -105, { s: 2, tint: [0.8, 0.85, 0.7] });
      L.put('ziggurat', -24, -50, { s: 0.9, ry: 0.4, solid: false }); L.put('ziggurat', 80, -60, { s: 1.2, ry: -0.8, solid: false });
      const city = [[18, -40], [40, -46], [-4, -58], [-48, -44], [55, -36], [0, -104], [60, -100], [-80, -60], [-30, -100], [5, -42]];
      city.forEach(([x, z], i) => { L.put('omuruin', x, z, { dy: -0.3, ry: i * 1.3, s: 1 + (i % 3) * 0.2, solid: false }); L.clearAround(x, z, 8); });
      L.clearAround(-24, -50, 16).clearAround(30, -112, 26).clearAround(-14, -118, 12).clearAround(-50, -105, 14).clearAround(80, -60, 20);
      L.scatter(['treefar'], 80, [-130, 130, -135, -32], { out: true, s0: 0.7, s1: 1.1, shadow: false, minY: -1, skip: (x, z) => Math.abs(z + 78 + Math.sin(x * 0.06) * 8) < 18 || L.open.some(k => Math.hypot(k[0] - x, k[1] - z) < k[2]) });
      L.extra('falls', { x: -78, y: 0, z: -128, w: 12, h: 70, ry: 0.5, color: 0x8090a0 });
      L.view([-10, 42, 30], [5, 4, -75], 58, { hold: 2 });
      for (let i = 0; i < 6; i++) L.put(i % 2 ? 'arch' : 'ruinwall', (i % 2 ? 1 : -1) * 20, -10 + i * 4, { ry: 1.57, solid: false });
      for (const s of [-1, 1]) L.person('gargoyle', s * 17, -14, -s * 0.5, { y: 6, still: 1 });
      for (const s of [-1, 1]) L.put('pillar', s * 17, -14, { solid: false });
      ruins(L, 1.2); L.decals(['moss', 'leaves', 'crack'], 10, { y: 0.03 }); L.jungle({ k: 0.9, minY: -1 });
    }],
  shrine: [L => { const g = SITES[L.id]?.god; L.env = { moa: 'volcanic', obolaka: 'dusk', kubazan: 'swamp', wongo: 'dusk', unkh: 'golden' }[g] || 'omu'; L.music = 'omu'; L.cover = 'brokenpillar'; L.land({ tex: { a: g === 'moa' ? 'ash' : 'grass', b: 'slabs' }, worn: 1, grass: g === 'moa' ? false : {} }); L.fixed = { trial: [0, -8.5] }; },
    L => {
      const g = GODS[SITES[L.id]?.god] || GODS.unkh, col = parseInt(g.color.slice(1), 16);
      // a stepped temple front
      for (let i = 0; i < 3; i++) L.box('temple', 0, i * 0.6, -17 - i, 26 - i * 3, 0.6, 10 - i * 2, 0xd8d0c0, { solid: false });
      L.box('temple', 0, 1.8, -20, 16, 7, 5, 0xd0c8b8, { solid: false }); L.box('carved', 0, 8.8, -20, 18, 1.2, 6.5, 0xe0d8c8, { solid: false }); L.box('carved', 0, 10, -20, 12, 1.5, 5, 0xd0c8b8, { solid: false }); L.box('temple', 0, 11.5, -20, 7, 2, 4, 0xc8c0b0, { solid: false });
      L.box('plain', 0, 1.8, -17.45, 4, 5, 0.1, 0x050505, { solid: false });
      for (const x of [-7, -3.5, 3.5, 7]) L.put('pillar', x, -16.5, { y: 1.8, s: 1.15 });
      L.put(g.idol, 0, -20, { y: 13.5, s: 2.2 }); for (const s of [-1, 1]) { L.put(g.idol, s * 11, -12, { s: 1.5, ry: -s * 0.5, solid: false }); L.put('brazier', s * 4, -11.5, { flame: col, solid: false }); L.decal('glyph', s * 5.2, 5, -17.48, 2.4, { wall: true, glow: true, c: col }); }
      L.op('stairs', 'slabs', 0, 0, -10.8, 6, 6, 0.3, 0.3, 0xd0c8b8);
      L.floor('tiles', 0, 0.02, -2, 8, 8, 0xc8c0b0); L.decal('rune', 0, 0.03, -2, 6, { glow: true, c: col });
      if (SITES[L.id]?.god === 'moa') { L.floor('lava', -24, 0.05, -5, 10, 60); L.floor('lava', 24, 0.05, -5, 10, 60); L.scatter(['cliffrock', 'palm1', 'spire'], 16, [-40, 40, -40, 5], { out: true, tall: true }); }
      else { ruins(L, 0.7); L.jungle({ k: 0.8 }); }
    }],
  fane: [L => { L.env = 'fane'; L.torch = 0x50ff80; L.hall({ h: 8, wall: 'temple', c: 0x8a9a80, fc: 0x8a9080, flame: 0x50ff80, music: 'fane', wallDecals: ['tri', 'glyph'], glowDecals: true, dc: 0x30c060 }); L.fixed = { ras: [0, -8.5], fenthaza: [-7, -8.5] }; }, L => {
    L.put('throne', 0, -11, { s: 1.3, solid: false, tint: [0.6, 0.9, 0.6] }); for (const s of [-1, 1]) { L.put('idol_serpent', s * 3.5, -11, { s: 1.6, solid: false }); L.put('brazier', s * 12.5, 9.5, { flame: 0x50ff80 }); }
    L.decal('rune', 0, 0.02, 0, 6, { glow: true, c: 0x1840b0 }); colonnade(L, 'pillar', { tint: [0.7, 0.8, 0.7], x: 13.3 });
  }],
  obelisk: [L => { wild('gloom', { tex: { a: 'leaves', b: 'mud', tintA: [0.7, 0.8, 0.7] }, fn: (x, z, h) => h + smooth((-z - 30) / 10) * 50 })(L); L.music = 'tomb'; L.amb = 'wind'; L.fixed = { warn: [0, -6], door: [7, -9.5], false: [-7, -9.5] }; }, L => {
    L.put('tombgate', 0, -24, { y: -0.5, s: 1 }); L.clearAround(0, -22, 22).clearAround(-20, -22, 12).clearAround(20, -22, 12);
    L.put('obelisk', 0, -15.5, { s: 1.1, solid: false }); for (let i = 0; i < 3; i++) L.put('vines', Math.sin(i * 2.1 + 2) * 1.0, -15.5 + Math.cos(i * 2.1 + 2) * 1.0, { y: 8 + i, s: 1.0, ry: i });
    for (const s of [-1, 1]) { L.put('cliffrock', s * 17, -15, { s: 2.6, ry: s, solid: false }); L.put('devilface', s * 12.5, -14, { s: 1.1, ry: -s * 0.4, solid: false }); L.put('brazier', s * 4.5, -20, { flame: 0x50ff90, s: 1.2, solid: false }); }
    L.clutter(['bones', 'skullpile'], 8, { edge: true, s0: 0.6, s1: 1 }); L.view([-5, 3, 14], [0, 10, -24], 60); L.jungle({ k: 0.8 });
  }],
  tomb: [L => { L.area(14, 11); L.env = 'tomb'; L.hall({ wall: 'mossy', c: 0xb0a898, wallDecals: ['maze', 'glyph'] }); }, L => {
    for (let i = 0; i < 8; i++) L.put(i % 2 ? 'vines' : 'roots', -12 + i * 3.4, -11.5, i % 2 ? { y: 7, s: 1.3 } : { s: 0.8, ry: i, solid: false });
    colonnade(L, 'pillar', { x: 14.2 }); L.shaft(-3, -2, 1.8, 0xc0d0a0, 0.08);
  }],
  tomb2: [L => { L.area(14, 11); L.env = 'tomb2'; L.hall({ wall: 'stone', trim: 'bronze', floor: 'tiles', inlay: 'marble', ic: 0x8a8070, c: 0xc0a890, wallDecals: ['sun', 'band'], clutter: ['shards', 'amphora', 'coins'] }); }, L => { colonnade(L, 'pillar', { x: 14.2 }); for (const s of [-1, 1]) L.put('gstatue', s * 13, -10.5, { ry: -s * 0.7, solid: false }); }],
  tomb3: [L => { L.area(14, 11); L.env = 'tomb3'; L.torch = 0xb070ff; L.hall({ wall: 'temple', c: 0xa898c0, fc: 0xa098b0, flame: 0xb070ff, decals: ['mold', 'crack', 'rune'], wallDecals: ['rune', 'maze'], glowDecals: true, dc: 0x8040ff, clutter: ['mushrooms', 'shards', 'pebbles'] }); }, L => { colonnade(L, 'crystal', { x: 14, s: 1.6, tint: [1.2, 0.6, 1.6] }); }],
  tomb4: [L => { L.area(15, 12); L.env = 'tomb4'; L.hall({ wall: 'blocks', c: 0x8a8078, fc: 0x908880, floor: 'cobble', wallDecals: ['scorch', 'tri'], clutter: ['bones', 'skullpile', 'pebbles'] }); }, L => { colonnade(L, 'pillar', { x: 15.2, tint: [0.7, 0.65, 0.6] }); for (let i = 0; i < 6; i++) L.put('chains', -10 + i * 4, -10, { y: 8, s: 1.4 }); }],
  gears: [L => { L.area(14, 11); L.env = 'gears'; L.indoor = true; L.surface = 'stone'; L.amb = 'gears'; L.music = 'tomb'; L.cover = 'gear'; L.water = { y: -6, color: 0x020408, shallow: 0x0a1018, wave: 0.05 }; }, L => {
    L.cyl('blocks', 0, -8, 0, 19, 8, 0x9a9488, { seg: 48, solid: false }); L.cyl('bronze', 0, -0.02, 0, 8, 0.03, 0x8a8070, { seg: 40, solid: false });
    for (let i = 0; i < 36; i++) { const a = i / 36 * 6.283; L.box('blocks', Math.sin(a) * 19.5, -3, Math.cos(a) * 19.5, 1.8, 3, 1.8, 0x9a9488, { ry: a, solid: false }); }
    for (const [x, y, z, s] of [[-16, 8, -26, 3], [4, 12, -32, 4], [22, 6, -22, 2.5], [-30, 4, -6, 2.5], [30, 10, -4, 3]]) L.put('gear', x, z, { y, s, ry: -x * 0.03, spin: x > 0 ? 0.15 : -0.15, axis: 'z' });
    for (const s of [-1, 1]) { L.put('brazier', s * 13, -10, { flame: 0x60a0ff }); L.put('brazier', s * 13, 10, { flame: 0x60a0ff }); L.put('chains', s * 8, -14, { y: 20, s: 4 }); }
    L.decals(['crack', 'scorch'], 10, { y: 0.02 }); L.clutter(['pebbles', 'shards'], 20, { edge: true, dy: 0.01 });
  }],
  cradle: [L => { L.env = 'cradle'; L.torch = 0x60ff90; L.hall({ wall: 'stone', c: 0x8a9080, fc: 0x8a8a80, flame: 0x60ff90, wallDecals: ['tri', 'web'], decals: ['scorch', 'mold', 'crack'], clutter: ['bones', 'candlepile', 'shards'] }); L.fixed = { gate: [0, -9.5], trials: [-7, -9] }; }, L => {
    // the skeleton gate in its arch
    for (const s of [-1, 1]) { L.box('blocks', s * 2.8, 0, -10.6, 1.3, 5, 1.6, 0x70786c, { solid: false }); L.put('skullpile', s * 3.6, -9.3, { s: 1.4, solid: false }); L.put('candlestand', s * 2.8, -9.4, { s: 1.3, solid: false }); }
    L.box('carved', 0, 5, -10.6, 7.4, 1, 1.8, 0xa0a898, { solid: false }); L.box('plain', 0, 0, -11.3, 4.4, 5, 0.1, 0x020302, { solid: false });
    for (let i = 0; i < 9; i++) { const a = Math.PI * (i + 0.5) / 9; L.op('ball', 'bone', Math.cos(a) * 2.3, 3.2 + Math.sin(a) * 1.5, -9.75, 0.24, 0xffffff); }
    // the five trials, each marked by its figure
    for (let i = 0; i < 5; i++) { const x = -11.5 + i * 2.1; L.box('blocks', x, 0, -11.6, 1.8, 3.6, 0.5, 0x60685c, { solid: false }); L.box('plain', x, 0, -11.33, 1.2, 2.6, 0.05, 0x030403, { solid: false }); L.op('cyl', 'bronze', x, 2.9, -11.3, 0.35, 0.2, 0xffffff, { seg: 3 + i }); L.op('ball', 'glow', x, 3.1, -11.2, 0.12, [0x80c0ff, 0xe0e0e0, 0xffa040, 0xffd080, 0xc080ff][i]); }
    // the sisters' hearth
    L.put('cauldron', 9.5, 5, { s: 1.8 }); L.light(9.5, 4, 5, 0x60ff90, 16, 16, true); L.emit('smoke', 9.5, 2.6, 5, 0.6, 0x40a060); L.emit('mist', 9, 0.4, 4, 1.2, 0x50a070);
    L.op('annulus', 'blocks', 9.5, 0, 5, 2.2, 2.7, 0.25, 0x70786c, 24);
    for (let i = 0; i < 3; i++) { const a = i * 2.1; L.op('beam', 'steel', 9.5 + Math.sin(a) * 2.4, 0, 5 + Math.cos(a) * 2.4, 9.5, 5.5, 5, 0.07, 0x303034, 6); }
    L.put('chains', 9.5, 5, { y: 5.5 });
    L.put('table', 11.5, -2, 1.57); L.put('shelf', 12.8, -6, -1.57); L.put('shelf', 9.5, -11.4); L.put('shelf', 11.2, -11.4); L.put('cabinet', -12.8, 5, 1.57);
    for (let i = 0; i < 5; i++) L.put(i % 2 ? 'urn' : 'amphora', -11 + i * 1.3, 10.6, { s: 0.8, ry: i, solid: false });
    for (let i = 0; i < 7; i++) L.put('chains', -9 + i * 3, -7 - (i % 2) * 2, { y: 8, s: 1.3 });
    L.put('dolls', 7.5, -10.6, { solid: false }); L.light(0, 5, -3, 0xc8d0b0, 10, 22);
    L.decal('rune', 0, 0.02, 0, 7, { glow: true, c: 0x0c3018 });
  }],
  nursery: [L => { L.env = 'nursery'; L.indoor = true; L.surface = 'stone'; L.amb = 'fire'; L.music = 'boss'; L.cover = 'crystal'; L.fixed = { monger: [0, -9.5], library: [-11, 4], out: [11, 4] };
    L.aloft = { monger: { ax: 0, ay: 2, az: -24, k: 2.6, h: 4 } }; }, L => {
    const dark = 0x5a5458;
    L.floor('lava', 0, -10, 0, 400, 400);
    L.op('vault', 'cragrock', 0, -14, -10, 80, 62, 0x4a3c3a, { seed: 8 });
    // the black dais
    L.box('cragrock', 0, -12, 0, 28, 12, 24, 0x5a5050, { solid: false }); L.floor('slabs', 0, 0.01, 0, 27, 23, 0x7a7274);
    L.box('cragrock', 0, -12, 30, 8, 12, 40, 0x5a5050, { solid: false }); L.floor('marble', 0, 0.01, 30, 7, 40, 0x4a4448);
    for (const s of [-1, 1]) {
      L.box('marble', s * 13.8, 0, 0, 0.5, 0.5, 24.4, dark, { solid: false }); L.box('marble', s * 9, 0, 12, 10, 0.5, 0.5, dark, { solid: false }); L.box('marble', s * 9.5, 0, -12, 9, 0.5, 0.5, dark, { solid: false });
      for (const z of [-12, -4, 4, 12]) { L.box('blocks', s * 13.9, 0, z, 1.1, 1.6, 1.1, 0x6a6264, { solid: false }); L.put('crystal', s * 13.9, z, { y: 1.6, s: 0.5, ry: z }); }
      L.put('brazier', s * 5.5, -11.3, { flame: 0x60a0ff, s: 1.3, solid: false });
    }
    L.cyl('tiles', 0, 0, 0, 6, 0.02, 0x6a6468, { seg: 48, solid: false, bev: 0 }); L.op('annulus', 'bronze', 0, 0, 0, 5.8, 6.1, 0.035, 0xa09080); L.op('annulus', 'bronze', 0, 0, 0, 2.6, 2.75, 0.035, 0xa09080);
    for (let i = 0; i < 9; i++) { const a = i / 9 * 6.283; L.decal('glyph', Math.sin(a) * 4.3, 0.025, Math.cos(a) * 4.3, 1.5, { ry: a, glow: true, c: 0x14285a }); }
    L.decal('rune', 0, 0.025, 0, 5, { glow: true, c: 0x183070 }); L.decals(['scorch', 'crack'], 12, { y: 0.02 });
    L.clutter(['bones', 'shards', 'pebbles'], 16, { edge: true });
    // adamantine struts hold the Soulmonger over the fire
    for (const [x, z] of [[-20, -26], [20, -30], [-12, -42], [13, -42]]) {
      const dx = -x, dz = -24 - z, d = Math.hypot(dx, dz), rise = 13, len = Math.hypot(d - 2, rise);
      L.cyl('blocks', x, -12, z, 2.6, 12.2, 0x6a6064, { solid: false, r2: 2 });
      L.put('strut', x, z, { y: 0, ry: Math.atan2(dx, dz), rx: Math.atan2(d - 2, rise), s: len / 20 });
    }
    for (let i = 0; i < 4; i++) { const a = 0.78 + i * 1.57; L.put('chains', Math.sin(a) * 6.5, -24 + Math.cos(a) * 6.5, { y: 42, s: 9 }); }
    // balconies of soul jars and Acererak's gallery
    for (const s of [-1, 1]) {
      L.box('marble', s * 30, 5, -8, 6, 1, 22, dark, { solid: false, bottom: true }); L.box('blocks', s * 32, -12, -8, 4, 17, 20, 0x5a5254, { solid: false });
      for (const z of [-15, -8, -1]) L.put('phylacteries', s * 27.8, z, { y: 6, ry: 1.57 });
      for (const z of [-18.5, -11.5, -4.5, 2.5]) L.put('pillar', s * 31.5, z, { y: 6, s: 1.4, tint: [0.4, 0.4, 0.45] });
      L.box('carved', s * 31.5, 14.4, -8, 2.4, 1.2, 24, 0x6a6468, { solid: false, bottom: true });
    }
    L.box('marble', 0, 8, -52, 20, 1.2, 8, dark, { solid: false, bottom: true }); L.box('blocks', 0, -12, -54, 16, 20, 6, 0x5a5254, { solid: false });
    for (const x of [-9, -3.5, 3.5, 9]) L.put('pillar', x, -50, { y: 9.2, s: 1.6, tint: [0.4, 0.4, 0.45] });
    L.box('carved', 0, 18.8, -51, 22, 1.6, 6, 0x6a6468, { solid: false, bottom: true }); L.put('devilface', 0, -54, { y: 9.2, s: 2 }); L.put('throne', 0, -51, { y: 9.2, s: 1.5 });
    for (let i = 0; i < 14; i++) { const a = lerp(-2.2, 2.2, i / 13); if (Math.abs(a) > 1.2 && Math.abs(a) < 1.9) continue; L.put('crag', Math.sin(a) * 60, -10 - Math.cos(a) * 60, { y: -12, s: L.r.range(2.5, 4), ry: i, tint: [0.35, 0.3, 0.3] }); }
    for (const [x, z] of [[-25, -30], [25, -32], [0, -5], [-35, 10], [35, 12]]) L.put('stalactites', x, z, { y: 40 - Math.hypot(x, z + 10) * 0.3, s: 1.6, ry: z });
    for (const [x, z] of [[-15.5, -8], [15.5, -8], [-15.5, 6], [15.5, 6]]) L.light(x, 1.5, z, 0xff5010, 40, 24, true);
    L.light(0, 9, -17, 0x60a0ff, 40, 30);
    L.extra('swirl', { x: 0, y: 4, z: -24, r: 3.0, h: 10, color: 0x60a0ff, a: 0.5, tag: 'monger' }); L.extra('swirl', { x: 0, y: -10, z: -24, r: 5, h: 16, color: 0x7060ff, a: 0.3, tag: 'monger2' });
    L.extra('halo', { x: 0, y: 9, z: -24, r: 12, color: 0x3060c0, a: 0.35, tag: 'monger3' });
    if (L.spots.monger) { L.person('atropal', 8, -21, -0.5, { y: 2.5, who: 'atropal', k: 2 }); L.view([-4, 2.4, 15], [1.5, 8, -24], 58); }
    for (const s of [-1, 1]) L.emit('smoke', s * 24, -8, -30, 4);
  }],
  camp: [L => { L.area(8, 7); L.env = 'night'; L.amb = 'night'; L.music = 'camp'; L.land({ tex: { a: 'grass', b: 'soil' } }); L.start = { x: 0, z: 4.5, yaw: Math.PI }; }, L => {
    L.put('firepit', 0, 0, { s: 1.1 }); L.light(0, 2.5, 0.5, 0xff9040, 14, 18, true);
    ['tamsin', 'dengo', 'sable', 'bram', 'ione'].forEach((c, i) => {
      const a = Math.PI + (i - 2) * 0.85, x = Math.sin(a) * 3.2, z = Math.cos(a) * 3.2, yaw = Math.atan2(-x, -z);
      L.put('seatlog', x + Math.sin(yaw) * 0.05, z + Math.cos(yaw) * 0.05, { ry: yaw, s: 0.9, solid: false }); L.solid(x, z, 0.5);
      L.spots[c] = { id: c, x, z, y: 0, yaw, r: 0.5, h: 1.9, look: c, fig: c, pose: 'sit', seat: 0.4 };
    });
    for (const [x, z] of [[-6.5, -5], [6.5, -5], [0, -8]]) L.put('tent', x, z, { ry: Math.atan2(-x, -z), solid: false });
    L.put('bedroll', -5, 3, 0.6); L.put('bedroll', 5.2, 2.5, -0.5); L.put('sacks', 6.5, -1); L.put('lantern', -6.5, 0.5);
    L.jungle({ k: 0.9 });
  }],
};

// Courses for the moving challenges run toward -z.
function course(L, kind) {
  L.bounds = { x0: -8, x1: 8, z0: -900, z1: 20 }; L.course = kind; L.start = { x: 0, z: 0, yaw: Math.PI };
  const len = kind === 'flight' ? 900 : 640;
  if (kind === 'flight') {
    L.env = 'flight'; L.music = 'race'; L.amb = 'wind';
    L.height = (x, z) => -75 + (fbm(x * 0.006, z * 0.006, 5) - 0.5) * 50;
    L.terrain = { a: 'grass', b: 'leaves', rock: 'cliff', cz: -450, inner: 200, innerZ: 600, size: 1500, forest: 1, farAt: 0.2, tintA: [0.4, 0.5, 0.4], tintB: [0.4, 0.5, 0.4], mask: () => 0 };
    L.scatter(['treefar'], 1400, [-200, 200, -1100, 50], { s0: 1.6, s1: 2.6, shadow: false, flat: true, dy: -4 });
    for (let i = 0; i < 10; i++) L.put('crag', (i % 2 ? 1 : -1) * L.r.range(90, 180), -i * 100, { y: -75, s: L.r.range(4, 7), ry: i });
    L.extra('volcano', { x: -250, z: -1700 }); return;
  }
  const inside = kind === 'cart';
  L.music = 'race'; L.amb = inside ? 'cave' : kind === 'race' ? 'city' : 'wind';
  L.env = inside ? 'lair' : kind === 'race' ? 'city' : 'dusk';
  L.height = (x, z) => { const o = Math.max(0, Math.abs(x) - 7 - noise(z * 0.05, x > 0 ? 3 : 9) * 2); return kind === 'race' ? 0 : Math.min(o * (inside ? 1.2 : 0.55), inside ? 30 : 7) * (0.6 + fbm(z * 0.1, x * 0.1, 3, 3) * 0.9); };
  if (kind === 'race') {
    L.floor('sand', 0, 0, -len / 2, 12, len + 80, 0xa89880); L.floor('cobble', 0, -0.02, -len / 2, 120, len + 200, 0xd8c8b0);
    for (const s of [-1, 1]) { L.box('blocks', s * 6.1, 0, -len / 2, 0.3, 0.15, len + 80, 0xc8b8a0, { solid: false }); for (let z = 0; z > -len; z -= 23) L.put(L.r.pick(['crates', 'barrel', 'sacks', 'stall2']), s * 8.2, z + s * 5, { ry: -s * 1.57, many: true, solid: false }); }
    for (let z = 10, i = 0; z > -len - 40; z -= 10, i++) for (const s of [-1, 1]) {
      L.put(HOUSES[(i + (s > 0 ? 2 : 0)) % 5], s * 13, z, { ry: -s * 1.57, many: true, solid: false });
      L.put(i % 3 ? 'banner' : 'palm1', s * 7.5, z + 4, { many: true, solid: false, tint: i % 3 ? [[1, 0.4, 0.3], [0.3, 0.8, 0.8], [1, 0.8, 0.3]][(i >> 1) % 3] : undefined, ry: i });
      if (i % 2 === 0 && s > 0) L.extra('bunting', { x0: -10, z0: z, x1: 10, z1: z, y: 9 });
    }
    L.put('arch', 0, -T.raceLenM, { s: 2.2, y: 0 });
  } else {
    L.terrain = { a: inside ? 'ash' : 'sand', b: inside ? 'cliff' : 'soil', rock: inside ? 'cliff' : 'rock', tintR: inside ? [0.8, 0.7, 0.65] : [0.45, 0.4, 0.36], tintA: inside ? [0.7, 0.65, 0.65] : [0.6, 0.58, 0.55], tintB: inside ? [0.7, 0.65, 0.65] : [0.7, 0.8, 0.9], cz: -len / 2, inner: 30, innerZ: len / 2 + 60, size: 500, n: 200 };
    for (let z = 0; z > -len; z -= 9) L.put(L.r.pick(['rock1', 'rock2', 'boulder2']), (L.r() < 0.5 ? -1 : 1) * L.r.range(8, 11), z, { s: L.r.range(1, 2), ry: z, many: true, solid: false, shadow: false });
    if (!inside) for (let z = 10; z > -len - 40; z -= 7) for (const s of [-1, 1]) {
      L.put('cliffrock', s * L.r.range(11, 14), z + s * 3, { s: L.r.range(1.2, 1.8), ry: z * 0.7, many: true, solid: false, shadow: false, tint: [0.75, 0.7, 0.65] });
      if (L.r() < 0.5) L.put(L.r.pick(['shrub', 'shrub2', 'thorns']), s * L.r.range(8.5, 10), z, { s: L.r.range(0.8, 1.3), ry: z, many: true, solid: false, shadow: false });
    }
    L.indoor = inside;
    for (let z = 10; z > -len - 40; z -= 12) for (const s of [-1, 1]) {
      if (inside) { L.put('crag', s * 14, z, { y: -3, s: 1.3, ry: z, many: true, tint: [0.7, 0.55, 0.5] }); if ((z / 12 | 0) % 3 === 0) { L.box('darkwood', s * 5.5, 0, z, 0.4, 6, 0.4, 0xffffff, { solid: false }); L.op('ball', 'glow', s * 5.2, 4, z, 0.12, 0xc06020); if (s > 0) { L.box('darkwood', 0, 6, z, 11.5, 0.4, 0.4, 0xffffff, { solid: false }); L.light(0, 4.5, z, 0xff9040, 14, 24); } } }
      else { L.put(L.r.pick(['shack', 'palisade', 'deadtree', 'ruinwall']), s * 21, z, { ry: -s * 1.57, many: true, solid: false }); L.put(L.r.pick(['bones', 'bones', 'skullpile', 'boulder']), s * L.r.range(6, 7.5), z + 5, { many: true, solid: false, ry: z }); }
    }
    if (inside) for (const l of [-1, 0, 1]) for (const s of [-0.5, 0.5]) L.box('steel', l * T.laneM + s, 0, -len / 2, 0.08, 0.12, len + 80, 0x777777, { solid: false, bev: 0 });
    if (inside) for (let z = 10; z > -len - 20; z -= 1.5) for (const l of [-1, 0, 1]) L.box('darkwood', l * T.laneM, 0, z, 1.6, 0.05, 0.25, 0x999999, { solid: false, bev: 0 });
  }
}

export const THEME_NAMES = Object.keys(THEMES);
// site: { id, theme, spots }
export function buildLayout(site) {
  const L = new Layout(site.id, site.theme);
  if (site.theme.startsWith('course:')) { course(L, site.theme.slice(7)); return L; }
  const [pre, post] = THEMES[site.theme] || THEMES.jungle;
  pre(L);
  if (site.id === 'epilogue') { L.env = 'golden'; L.fixed = {}; }
  L.place(site.spots || []);
  post(L);
  if (site.id === 'epilogue') { L.music = 'finale'; L.person('syndraFree', -1.5, -3, 0.2, { who: 'syndra' }); L.person('wakanga', 1.5, -3.4, -0.2, { who: 'wakanga' }); }
  // nothing solid may sit on the battlefield or the starting point
  L.solids = L.solids.filter(s => site.theme === 'study' || site.theme === 'sea' || site.theme === 'camp' || L.course || !(L.inArena(s.x, s.z, -0.5) && !Object.values(L.spots).some(p => p.x === s.x && p.z === s.z)));
  return L;
}
