// Set-building kit: a Geo plus lamps, signage, moving parts and reusable fittings.
import * as THREE from './three.js';
import { Geo, lamp, col } from './geo.js';
import { Atlas } from './signs.js';
import { MODELS, CARDS, PROP_MATS, instance } from './models.js';
import { makeSky } from './sky.js';
import { shaft, weather, sprite, holoMat } from './fx.js';
import { rng, hashStr } from '../../core/util.js';
import { inside } from '../../core/layouts.js';

export const N = Math.PI, S = 0, E = Math.PI / 2, W = -Math.PI / 2;
export const NEON = ['#ff2a6a', '#20d0ff', '#ffb020', '#a040ff', '#30ff90', '#ff4020', '#ff60c0', '#4080ff'];

export class Kit {
  constructor(id, variant, L, q) {
    this.id = id; this.v = variant; this.L = L; this.q = q; this.d = q.detail;
    this.g = new Geo(q.detail); this.r = rng(hashStr(id));
    this.atlas = new Atlas(q.detail ? 2048 : 1024, hashStr(id) + 1);
    Object.assign(this.g.custom, PROP_MATS, { sign: this.atlas.mat, add: this.atlas.addMat, cut: this.atlas.cutMat });
    this.lamps = []; this.group = new THREE.Group(); this.ticks = []; this.look = {}; this.spots = {}; this.seats = []; this.hooks = {};
    this.own = []; this.steam = []; this.fires = []; this.crowd = L.crowd || 0; this.amb = 'room'; this.music = 'calm'; this.lifts = [];
    this.camPad = 0.25;
  }
  // ------------------------------------------------------------ basics
  lamp(x, y, z, c = '#ffc890', i = 4, r = 8, o) { const l = lamp(x, y, z, c, i, r, o); this.lamps.push(l); return l; }
  m(name, x, y, z, ry = 0, s = 1, o) { this.g.model(MODELS[name], x, y, z, ry, s, o); return this; }
  // model scaled to a height
  mh(name, x, y, z, h, ry = 0, o) { const md = MODELS[name]; if (md) this.g.model(md, x, y, z, ry, h / md.size[1], o); return this; }
  obj(name, x, y, z, ry = 0, s = 1, o) { const i = instance(name, o); i.position.set(x, y, z); i.rotation.y = ry; i.scale.setScalar(s); this.group.add(i); if (i.userData.mat && !o?.mat && i.userData.mat.userData.u) this.own.push(i.userData.mat); return i; }
  add(o, x = 0, y = 0, z = 0) { o.position.set(x, y, z); this.group.add(o); this.own.push(o); return o; }
  tick(f) { this.ticks.push(f); }
  sky(kind, o) { this.skyMesh = makeSky(kind, o); this.add(this.skyMesh); return this.skyMesh; }
  weather(kind, n, c, box) { return this.add(weather(kind, Math.round(n * this.q.parts), c, box)); }
  shaft(x, y, z, c, r, h, k, top) { if (!this.d) return null; return this.add(shaft(c, r, h, k, top), x, y, z); }
  halo(x, y, z, c, s = 1, k = 1) { return this.add(sprite(c, s, k), x, y, z); }
  holo(geo, c, x, y, z, k = 1, o) { return this.add(new THREE.Mesh(geo, holoMat(c, k, o)), x, y, z); }
  // seat for a sitting actor near x,z; y lifts the figure
  seat(x, z, y = 0) { this.seats.push({ x, z, y }); }
  lift(x0, z0, x1, z1, y) { this.lifts.push([x0, z0, x1, z1, y]); }
  floorAt(x, z) { for (const l of this.lifts) if (x >= l[0] && x <= l[2] && z >= l[1] && z <= l[3]) return typeof l[4] === 'function' ? l[4](x, z) : l[4]; return this.ground ? this.ground(x, z) : 0; }

  // ------------------------------------------------------------ signage
  sign(uv, x, y, z, w, h, ry = 0, e = 1.5, o = {}) { const g = this.g; g.set(o.cut ? 'cut' : 'sign', o.tint || '#ffffff', { e, r: o.r ?? 0.5, m: o.m || 0 }); g.panel(x, y, z, w, h, ry, uv); return this; }
  glowSign(uv, x, y, z, w, h, ry = 0, e = 3, tint = '#ffffff') { const c = col(tint); this.g.set('add', [c[0] * e, c[1] * e, c[2] * e]); this.g.panel(x, y, z, w, h, ry, uv); return this; }
  decal(uv, x, y, z, w, d, e = 0, o = {}) { const g = this.g; g.set(o.cut ? 'cut' : 'sign', o.tint || '#ffffff', { e, r: o.r ?? 0.9 }); g.quad([x - w / 2, y, z + d / 2], [w, 0, 0], [0, 0, -d], { uv }); return this; }
  aspect(uv) { return (uv[2] - uv[0]) / (uv[3] - uv[1]); }
  // neon sign of height h with a backing plate and a lamp
  neon(text, c, x, y, z, h, ry = 0, o = {}) {
    const uv = this.atlas.neon(text, c, o), w = h * this.aspect(uv), g = this.g;
    g.push(x, y, z, ry); g.plain('#0c0c10', 0.5, 0.5).box(-w / 2 - 0.05, -h / 2 - 0.05, -0.1, w / 2 + 0.05, h / 2 + 0.05, 0, ''); this.sign(uv, 0, 0, 0.01, w, h, 0, o.e ?? 3); g.pop();
    if (o.light !== 0) this.lamp(x + Math.sin(ry) * 1.2, y, z + Math.cos(ry) * 1.2, c, o.light ?? 5, o.r ?? 9);
    return w;
  }
  boxSign(text, fg, bg, x, y, z, h, ry = 0, o = {}) {
    const uv = this.atlas.box(text, fg, bg, o), w = h * this.aspect(uv), g = this.g;
    g.push(x, y, z, ry); g.plain('#202024', 0.5, 0.5).box(-w / 2 - 0.04, -h / 2 - 0.04, -0.15, w / 2 + 0.04, h / 2 + 0.04, 0, ''); this.sign(uv, 0, 0, 0.01, w, h, 0, o.e ?? 1.6); g.pop();
    if (o.light) this.lamp(x + Math.sin(ry) * 1.2, y, z + Math.cos(ry) * 1.2, o.lc || bg, o.light, 8);
    return w;
  }
  // two-sided blade sign sticking out of a wall that faces ry
  blade(uv, x, y, z, h, ry) {
    const w = h * this.aspect(uv), g = this.g;
    g.push(x, y, z, ry); g.plain('#15151a', 0.5, 0.6).box(-0.06, -h / 2 - 0.04, 0.3, 0.06, h / 2 + 0.04, 0.38 + w, '');
    g.box(-0.02, h / 2 - 0.3, 0, 0.02, h / 2 - 0.25, 0.3, '').box(-0.02, -h / 2 + 0.25, 0, 0.02, -h / 2 + 0.3, 0.3, '');
    this.sign(uv, 0.07, 0, 0.34 + w / 2, w, h, E, 2.6); this.sign(uv, -0.07, 0, 0.34 + w / 2, w, h, W, 2.6); g.pop();
  }
  frame(uv, x, y, z, w, h, ry = 0, c = '#a08040') {
    const g = this.g; g.push(x, y, z, ry); g.plain(c, 0.35, 0.8).box(-w / 2 - 0.08, -h / 2 - 0.08, 0, w / 2 + 0.08, h / 2 + 0.08, 0.06, 'z'); this.sign(uv, 0, 0, 0.065, w, h, 0, 0.08); g.pop();
  }

  // ------------------------------------------------------------ architecture
  // Boundary segments of the union of areas, pushed outward by pad.
  edges(pad = 0.3, areas = this.L.areas) {
    const A = areas.map(a => [a[0] - pad, a[1] - pad, a[2] + pad, a[3] + pad]);
    const inn = (x, z) => A.some(a => x > a[0] && x < a[2] && z > a[1] && z < a[3]);
    const xs = [...new Set(A.flatMap(a => [a[0], a[2]]))].sort((a, b) => a - b), zs = [...new Set(A.flatMap(a => [a[1], a[3]]))].sort((a, b) => a - b);
    const out = [], e = 0.01;
    const run = (fixed, cuts, horiz, dir) => {
      let s0 = null;
      for (let i = 0; i <= cuts.length - 1; i++) {
        let on = false;
        if (i < cuts.length - 1) { const m = (cuts[i] + cuts[i + 1]) / 2; on = horiz ? inn(m, fixed + dir * e) && !inn(m, fixed - dir * e) : inn(fixed + dir * e, m) && !inn(fixed - dir * e, m); }
        if (on && s0 === null) s0 = cuts[i];
        if (!on && s0 !== null) {
          const s1 = cuts[i], len = s1 - s0, mid = (s0 + s1) / 2;
          // ry: facing into the room
          out.push(horiz ? { x: mid, z: fixed, len, ry: dir > 0 ? S : N, x0: s0, z0: fixed, x1: s1, z1: fixed } : { x: fixed, z: mid, len, ry: dir > 0 ? E : W, x0: fixed, z0: s0, x1: fixed, z1: s1 });
          s0 = null;
        }
      }
    };
    for (const z of zs) { run(z, xs, true, 1); run(z, xs, true, -1); }
    for (const x of xs) { run(x, zs, false, 1); run(x, zs, false, -1); }
    return out;
  }
  // Non-overlapping rectangles covering the union.
  tiles(pad = 0.3, areas = this.L.areas) {
    const A = areas.map(a => [a[0] - pad, a[1] - pad, a[2] + pad, a[3] + pad]);
    const xs = [...new Set(A.flatMap(a => [a[0], a[2]]))].sort((a, b) => a - b), zs = [...new Set(A.flatMap(a => [a[1], a[3]]))].sort((a, b) => a - b), out = [];
    for (let j = 0; j < zs.length - 1; j++) {
      let s0 = null; const mz = (zs[j] + zs[j + 1]) / 2;
      for (let i = 0; i < xs.length; i++) {
        const mx = i < xs.length - 1 ? (xs[i] + xs[i + 1]) / 2 : 0, on = i < xs.length - 1 && A.some(a => mx > a[0] && mx < a[2] && mz > a[1] && mz < a[3]);
        if (on && s0 === null) s0 = xs[i]; if (!on && s0 !== null) { out.push([s0, zs[j], xs[i], zs[j + 1]]); s0 = null; }
      }
    }
    return out;
  }
  // Enclose the layout. floor/wall/ceil: [mat, color]
  shell({ floor = ['cfloor', '#808080'], wall = ['plaster', '#a0a0a0'], ceil = ['plaster', '#808080'], h = this.L.ceil || 3, pad = 0.3, trim = null, wains = null, skip = null, areas = this.L.areas, join = [] } = {}) {
    const g = this.g; this.h = h; this.pad = pad;
    for (const a of this.tiles(pad, areas)) {
      if (floor) g.set(...floor).floor(a[0], a[1], a[2], a[3]);
      if (ceil) g.set(...ceil).ceil(a[0], a[1], a[2], a[3], h);
    }
    const E_ = this.edges(pad, [...areas, ...join]).filter(e => !join.length || areas.some(a => e.x > a[0] - pad - 0.01 && e.x < a[2] + pad + 0.01 && e.z > a[1] - pad - 0.01 && e.z < a[3] + pad + 0.01)); this.walls = E_;
    for (const e of E_) {
      if (skip && skip(e)) continue;
      g.push(e.x, 0, e.z, e.ry);
      const y0 = wains ? wains[2] : 0;
      if (wains) { g.set(wains[0], wains[1]).quad([-e.len / 2, 0, 0], [e.len, 0, 0], [0, y0, 0], { ao: 0.35 }); g.plain(trim || '#2a2018', 0.5).box(-e.len / 2, y0 - 0.03, 0, e.len / 2, y0 + 0.04, 0.04, 'z'); }
      if (wall) g.set(...wall).quad([-e.len / 2, y0, 0], [e.len, 0, 0], [0, h - y0, 0], { ao: wains ? 0 : 0.35 });
      if (trim) { g.plain(trim, 0.5).box(-e.len / 2, 0, 0, e.len / 2, 0.14, 0.03, 'zy'); g.box(-e.len / 2, h - 0.15, 0, e.len / 2, h, 0.08, 'zY'); }
      g.pop();
    }
    return E_;
  }
  // Run f in wall space: x along the wall, z out into the room.
  on(x, z, ry, f) { this.g.push(x, 0, z, ry); f(this.g); this.g.pop(); }
  // doorway drawn on a wall
  door(x, z, ry, { w = 1.1, h = 2.2, c = '#3a3a40', mat = 'metal', frame = '#202024', light = null, double = false } = {}) {
    this.on(x, z, ry, g => {
      g.plain(frame, 0.5, 0.4).box(-w / 2 - 0.1, 0, 0, w / 2 + 0.1, h + 0.1, 0.06, 'zy');
      g.set(mat, c).box(-w / 2, 0, 0, w / 2, h, 0.08, 'zy');
      if (double) g.plain('#080808').box(-0.01, 0, 0.08, 0.01, h, 0.085, 'z');
      else g.chrome().box(w / 2 - 0.2, 1.0, 0.08, w / 2 - 0.08, 1.04, 0.14, 'z');
      if (light) g.glow(light, 4).box(w / 2 + 0.2, 1.2, 0, w / 2 + 0.3, 1.35, 0.04, 'z');
    });
  }
  // lit window on a wall
  win(x, y, z, w, h, ry, c = '#ffc890', { e = 1.5, on = 1, cols = 1, rows = 1, frame = '#1a1a1e', flick = 0 } = {}) {
    const g = this.g; g.push(x, y, z, ry);
    if (frame) g.plain(frame, 0.6).box(-w / 2 - 0.06, -h / 2 - 0.06, 0, w / 2 + 0.06, h / 2 + 0.06, 0.04, 'z');
    const o = Math.floor(this.r() * 50);
    g.set('win', c, { e, r: on, m: flick, w: this.r() * 10 }).panel(0, 0, 0.05, w, h, 0, [o, o, o + cols, o + rows]);
    g.pop();
  }
  // ceiling light panel
  panelLight(x, y, z, w = 1.2, d = 0.4, c = '#e0ecff', i = 4, r = 8, e = 3) { this.g.glow(c, e).box(x - w / 2, y - 0.04, z - d / 2, x + w / 2, y - 0.005, z + d / 2, 'Y'); this.lamp(x, y - 0.4, z, c, i, r); }
  hangLamp(x, y, z, top, c = '#ffc080', i = 4, r = 7) {
    const g = this.g; g.plain('#111', 0.5).rod([x, y + 0.2, z], [x, top, z], 0.01, 4);
    g.plain('#2a2c2e', 0.4, 0.8).lathe(x, y, z, [[0.25, 0], [0.08, 0.18], [0.03, 0.25]], 12); g.lathe(x, y, z, [[0.25, 0], [0.08, 0.18]], 12, { inside: true });
    g.glow(c, 6).sphere(x, y + 0.04, z, 0.07, 8); this.lamp(x, y - 0.3, z, c, i, r);
  }
  sconce(x, y, z, ry, c = '#ffc080', i = 3, r = 6) {
    const g = this.g; g.push(x, y, z, ry); g.plain('#a08040', 0.3, 1).box(-0.06, -0.15, 0, 0.06, 0.15, 0.05, 'z'); g.glow(c, 4).cyl(0, -0.05, 0.15, 0.08, 0.2, 10, 0.06); g.pop();
    this.lamp(x + Math.sin(ry) * 0.6, y, z + Math.cos(ry) * 0.6, c, i, r);
  }
  strip(x0, y, z0, x1, z1, c, e = 4, t = 0.04) { this.g.glow(c, e).box(Math.min(x0, x1) - t / 2, y - t / 2, Math.min(z0, z1) - t / 2, Math.max(x0, x1) + t / 2, y + t / 2, Math.max(z0, z1) + t / 2, ''); }
  pipes(a, b, n = 3, c = '#5a5e64', r = 0.05) {
    const g = this.g; g.plain(c, 0.45, 0.8);
    const alongX = Math.abs(b[0] - a[0]) > Math.abs(b[2] - a[2]);
    for (let i = 0; i < n; i++) { const o = i * r * 3, rr = r * (0.6 + this.r() * 0.8); g.rod([a[0] + (alongX ? 0 : o), a[1], a[2] + (alongX ? o : 0)], [b[0] + (alongX ? 0 : o), b[1], b[2] + (alongX ? o : 0)], rr, 8); }
  }
  rail(x0, z0, x1, z1, y = 0, h = 1, c = '#2a2c30', gap = 1.5) {
    const g = this.g, len = Math.hypot(x1 - x0, z1 - z0), n = Math.max(1, Math.round(len / gap)); g.plain(c, 0.4, 0.8);
    g.rod([x0, y + h, z0], [x1, y + h, z1], 0.03).rod([x0, y + h * 0.5, z0], [x1, y + h * 0.5, z1], 0.015);
    for (let i = 0; i <= n; i++) { const t = i / n, x = x0 + (x1 - x0) * t, z = z0 + (z1 - z0) * t; g.rod([x, y, z], [x, y + h, z], 0.025); }
  }
  // ------------------------------------------------------------ furniture
  table(x, z, w = 1.2, d = 0.8, h = 0.76, mat = 'wood', c = '#ffffff', ry = 0) {
    this.on(x, z, ry, g => { g.set(mat, c).box(-w / 2, h - 0.05, -d / 2, w / 2, h, d / 2, ''); g.plain('#222', 0.5, 0.6); for (const sx of [-1, 1]) for (const sz of [-1, 1]) g.cbox(sx * (w / 2 - 0.06), 0, sz * (d / 2 - 0.06), 0.05, h - 0.05, 0.05); });
  }
  rtable(x, z, r = 0.45, h = 0.76, c = '#e0e0e0') { const g = this.g; g.plain(c, 0.3).cyl(x, h - 0.04, z, r, 0.04, 20, r, 2); g.plain('#222', 0.4, 0.8).cyl(x, 0, z, 0.04, h - 0.04, 8).cyl(x, 0, z, r * 0.55, 0.03, 14); }
  chair(x, z, ry, c = '#6a5040', name = null) {
    if (name) this.m(name, x, 0, z, ry);
    else this.on(x, z, ry, g => { g.set('leather', c).box(-0.23, 0.4, -0.23, 0.23, 0.47, 0.23, '').box(-0.23, 0.47, -0.25, 0.23, 0.95, -0.19, ''); g.plain('#1a1a1a', 0.4, 0.7); for (const sx of [-1, 1]) for (const sz of [-1, 1]) g.cbox(sx * 0.2, 0, sz * 0.2, 0.03, 0.4, 0.03); });
    this.seat(x, z);
  }
  stool(x, z, h = 0.72, c = '#7a2020') { const g = this.g; g.chrome().cyl(x, 0, z, 0.03, h, 8).cyl(x, 0, z, 0.2, 0.03, 12); g.set('leather', c).cyl(x, h, z, 0.19, 0.08, 14, 0.19, 2); }
  counter(x0, z0, x1, z1, h = 1.05, body = ['wood', '#a08070'], top = ['#1c1c20', 0.2, 0]) {
    const g = this.g; g.set(...body).box(x0 + 0.05, 0, z0 + 0.05, x1 - 0.05, h - 0.06, z1 - 0.05, 'yY', { ao: 0.4 }); g.plain(...top).box(x0, h - 0.06, z0, x1, h, z1, '');
  }
  sofa(x, z, ry, w = 2, c = '#6a6a70', mat = 'fabric') {
    this.on(x, z, ry, g => { g.set(mat, c).box(-w / 2, 0.1, -0.45, w / 2, 0.42, 0.45, '').box(-w / 2, 0.42, -0.45, w / 2, 0.85, -0.22, '').box(-w / 2, 0.42, -0.45, -w / 2 + 0.2, 0.62, 0.45, '').box(w / 2 - 0.2, 0.42, -0.45, w / 2, 0.62, 0.45, ''); g.plain('#151515').box(-w / 2 + 0.05, 0, -0.4, w / 2 - 0.05, 0.1, 0.4, 'yY'); });
  }
  crates(x, z, n = 4, spread = 0.8) { for (let i = 0; i < n; i++) this.m(this.r.pick(['box', 'crate', 'box', 'jerry']), x + this.r.range(-spread, spread), 0, z + this.r.range(-spread, spread), this.r() * 6, this.r.range(0.9, 1.4)); }
  trash(x, z, n = 3) { for (let i = 0; i < n; i++) this.m('bag', x + this.r.range(-0.5, 0.5), 0, z + this.r.range(-0.5, 0.5), this.r() * 6, this.r.range(0.9, 1.4)); }
  plant(x, z, s = 1) { const g = this.g; g.plain('#c8c4bc', 0.5).cyl(x, 0, z, 0.25 * s, 0.5 * s, 12, 0.32 * s); this.m('fern', x, 0.45 * s, z, this.r() * 6, 0.9 * s); }
  tree(x, z, h = 7, y = 0, tint = '#ffffff', kind) {
    const k = kind ?? this.r.int(0, 1), a = this.r() * 3, g = this.g;
    g.set('propCut', tint);
    for (let i = 0; i < 2; i++) {
      const c = CARDS[(k ? 'tree2' : 'tree') + i]; if (!c) return;
      const ry = a + i * Math.PI / 2, cx = Math.cos(ry) * h, cz = -Math.sin(ry) * h, b = g.cur.nv;
      g.quad([x - cx / 2, y, z - cz / 2], [cx, 0, cz], [0, h, 0], { uv: c });
      for (let j = b; j < g.cur.nv; j++) { const bb = g.cur.n; bb[j * 3] *= 0.4; bb[j * 3 + 1] = 0.9; bb[j * 3 + 2] *= 0.4; }
    }
  }
  grass(x0, z0, x1, z1, n, s = 0.7, tint = '#ffffff', y = 0) {
    const c = CARDS.grass0, g = this.g; if (!c) return; n = Math.round(n * (this.d ? (this.d > 1 ? 1 : 0.5) : 0.2)); g.set('propCut', tint);
    for (let i = 0; i < n; i++) { const x = this.r.range(x0, x1), z = this.r.range(z0, z1), h = s * this.r.range(0.6, 1.3), ry = this.r() * 3, yy = typeof y === 'function' ? y(x, z) : y; const b = g.cur.nv; g.panel(x, yy + h / 2 - 0.03, z, h, h, ry, c); for (let j = b; j < g.cur.nv; j++) { g.cur.n[j * 3] = 0; g.cur.n[j * 3 + 1] = 1; g.cur.n[j * 3 + 2] = 0; } }
  }
  water(x0, z0, x1, z1, y = 0, c = '#0a1a20', { wave = 0.3, scale = 1, foam = 0, e = 0 } = {}) { this.g.set('water', c, { e, r: wave, m: foam, w: scale }).floor(x0, z0, x1, z1, y, { seg: 20 }); }

  // ------------------------------------------------------------ city
  // A tower block with window bands.
  tower(x, z, w, d, h, { c = '#3a3e46', mat = 'concrete', lit = '#ffc890', on = 0.4, e = 1.2, y = 0, beacon = true, fl = 3.5 } = {}) {
    const g = this.g; g.set(mat, c).box(x - w / 2, y, z - d / 2, x + w / 2, y + h, z + d / 2, 'y', { seg: 1e9 });
    const rows = Math.max(1, Math.floor(h / fl)), seed = this.r() * 20;
    g.set('win', lit, { e, r: on, w: seed });
    if (on > 0) { const face = (fx, fz, fw, ry) => { const cols = Math.max(1, Math.floor(fw / 2.5)); g.panel(fx, y + h / 2, fz, fw - 1, rows * fl - 1, ry, [0, 0, cols, rows]); };
    face(x, z + d / 2 + 0.05, w, S); face(x, z - d / 2 - 0.05, w, N); face(x + w / 2 + 0.05, z, d, E); face(x - w / 2 - 0.05, z, d, W); }
    else { g.plain('#3a4450', 0.2, 0.8); for (let yy = y + 3; yy < y + h - 3; yy += fl * 1.5) g.box(x - w / 2 - 0.05, yy, z - d / 2 - 0.05, x + w / 2 + 0.05, yy + fl * 0.6, z + d / 2 + 0.05, 'yY', { seg: 1e9 }); }
    if (beacon && h > 30) g.glow('#ff2010', 8, this.r()).cbox(x, y + h, z, 0.8, 0.8, 0.8);
  }
  skyline(cx, cz, r0, r1, n, o = {}) {
    n = Math.round(n * (this.d ? 1 : 0.5));
    for (let i = 0; i < n; i++) {
      const a = (o.a0 ?? 0) + this.r() * ((o.a1 ?? 6.283) - (o.a0 ?? 0)), d = this.r.range(r0, r1), h = this.r.range(o.h0 ?? 30, o.h1 ?? 140) * (0.6 + d / r1 * 0.6);
      this.tower(cx + Math.cos(a) * d, cz + Math.sin(a) * d, this.r.range(15, 35), this.r.range(15, 35), h, { y: o.y ?? -5, fl: 5, ...o });
    }
  }
  // One street frontage in wall space. kind: shop | shutter | door | blank
  front(x, z, ry, w, h, { kind = 'shop', mat = 'concrete', c = '#707070', glow = '#ffc890', i = 0, sign = null, neon = null, nc = '#ff3070', lit = 1, upper = true, awning = null, goods = true } = {}) {
    const g = this.g, r = this.r, gh = 3.4, D = 8;
    g.push(x, 0, z, ry);
    g.set(mat, c).box(-w / 2, 0, -D, w / 2, h, 0, 'yz', { seg: 3 });
    g.plain('#2a2a2e', 0.6).box(-w / 2, gh, 0, w / 2, gh + 0.25, 0.25, 'z');
    const iw = w - 0.8;
    if (kind === 'shop') {
      g.plain('#151518', 0.5, 0.5).box(-iw / 2 - 0.08, 0, 0, iw / 2 + 0.08, 2.7, 0.08, 'zy');
      if (goods) this.sign(this.atlas.goods(i % 6, i % 3 > 0), 0, 1.5, 0.09, iw, 2.2, 0, 0.9 * lit, { r: 0.15 });
      else { const o = r.int(0, 40); g.set('win', glow, { e: 1.6 * lit, r: 1, w: i }).panel(0, 1.5, 0.09, iw, 2.2, 0, [o, o, o + 1, o + 1]); }
      g.plain('#151518', 0.5, 0.5); for (let k = 1; k < Math.round(iw / 1.5); k++) { const px = -iw / 2 + k * iw / Math.round(iw / 1.5); g.box(px - 0.03, 0.4, 0.08, px + 0.03, 2.6, 0.12, 'z'); }
    } else if (kind === 'shutter') g.set('shutter', r.pick(['#6a7078', '#7a5a50', '#5a6a60', '#808080'])).box(-iw / 2, 0, 0, iw / 2, 2.7, 0.06, 'zy');
    else if (kind === 'door') { g.plain('#101012', 0.5).box(-0.8, 0, 0, 0.8, 2.5, 0.05, 'zy'); g.glow(glow, 1.2 * lit).box(-0.65, 0, 0.05, 0.65, 2.35, 0.06, 'z'); g.plain('#1a1a1a').box(-0.03, 0, 0.06, 0.03, 2.35, 0.08, 'z'); }
    if (awning) { g.set('fabric', awning); g.quad([-iw / 2, 2.5, 1.1], [iw, 0, 0], [0, 0.5, -1.1]); g.quad([iw / 2, 2.5, 1.1], [-iw, 0, 0], [0, 0.5, -1.1]); }
    if (upper) for (let y = gh + 1.6; y < h - 1; y += 3.2) {
      const n = Math.max(1, Math.floor(w / 2.4));
      for (let k = 0; k < n; k++) {
        const px = -w / 2 + (k + 0.5) * w / n, o = r.int(0, 60);
        g.plain('#1a1a1c', 0.6).box(px - 0.75, y - 0.8, 0, px + 0.75, y + 0.8, 0.05, 'z');
        g.set('win', r.pick(['#ffc890', '#ffd8a8', '#a8c8ff', '#ff9060']), { e: 1.3 * lit, r: 0.45, w: r() * 9 }).panel(px, y, 0.06, 1.35, 1.45, 0, [o, o, o + 1, o + 1]);
        if (this.d && r() < 0.25) { g.plain('#8a8c88', 0.6, 0.3).box(px - 0.4, y - 1.5, 0, px + 0.4, y - 0.95, 0.4, 'z'); g.plain('#222').box(px - 0.3, y - 1.42, 0.4, px + 0.15, y - 1.03, 0.41, 'z'); }
      }
      if (this.d && r() < 0.3) { g.plain('#333', 0.5, 0.7).box(-w / 2 + 0.3, y - 1.1, 0, w / 2 - 0.3, y - 1.0, 0.8, 'z'); g.box(-w / 2 + 0.3, y - 0.1, 0.76, w / 2 - 0.3, y - 0.05, 0.8, ''); for (let px = -w / 2 + 0.3; px < w / 2 - 0.2; px += 0.5) g.box(px, y - 1, 0.77, px + 0.03, y - 0.1, 0.8, 'yY'); }
    }
    if (sign) this.boxSign(sign[0], sign[1], sign[2], 0, gh + 0.75, 0.3, 0.8, 0, { e: 1.5 * lit });
    if (neon) this.neon(neon, nc, 0, gh + 0.8, 0.3, 0.9, 0, { light: 0, e: 3 * lit });
    g.pop();
    const ox = Math.sin(ry), oz = Math.cos(ry);
    if (lit > 0.2 && (kind === 'shop' || kind === 'door')) this.lamp(x + ox * 1.5, 2.2, z + oz * 1.5, glow, 2.5 * lit, 7);
    if (lit > 0.2 && neon) this.lamp(x + ox * 1.8, gh + 0.8, z + oz * 1.8, nc, 6 * lit, 10);
  }

  async finish() {
    const mesh = await this.g.build(this.lamps);
    this.group.add(mesh); this.static = mesh;
    // give movable props the baked light where they stand
    for (const o of this.group.children) { const u = o.userData.mat?.userData.u; if (u) u.uLoc.value.fromArray(this.lightAt(o.position.x, o.position.y + 1, o.position.z)); }
    this.g = null;
    return this;
  }
  lightAt(x, y, z, out = [0, 0, 0]) {
    out[0] = out[1] = out[2] = 0; const k = (this.look.bake ?? 3) * 0.6;
    for (const l of this.lamps) {
      const dx = l.x - x, dy = l.y - y, dz = l.z - z, d2 = dx * dx + dy * dy + dz * dz, R2 = l.r * l.r; if (d2 > R2) continue;
      let w = 1 - d2 / R2; w *= w; const f = l.i * w / (1 + d2 * (l.f ?? 0.35)) * k;
      out[0] += l.c[0] * f; out[1] += l.c[1] * f; out[2] += l.c[2] * f;
    }
    return out;
  }
  // The direction most of the lamp light at a point comes from; its length says how one-sided it is.
  lightDir(x, y, z, out) {
    let X = 0, Y = 0, Z = 0, W = 0;
    for (const l of this.lamps) {
      const dx = l.x - x, dy = l.y - y, dz = l.z - z, d2 = dx * dx + dy * dy + dz * dz, R2 = l.r * l.r; if (d2 > R2 || d2 < 1e-4) continue;
      let w = 1 - d2 / R2; w *= w; const f = l.i * w / (1 + d2 * (l.f ?? 0.35)), d = Math.sqrt(d2);
      X += dx / d * f; Y += dy / d * f; Z += dz / d * f; W += f;
    }
    return W > 0 ? out.set(X / W, Y / W, Z / W) : out.set(0, 0, 0);
  }
  camFree(x, z) { return this.open || inside(this.L, x, z, 0) || (this.camAreas && this.camAreas.some(a => x > a[0] && x < a[2] && z > a[1] && z < a[3])); }
  dispose() {
    this.group.removeFromParent();
    this.static?.traverse(o => o.geometry?.dispose());
    for (const o of this.own) { if (o.isMaterial) o.dispose(); else o.traverse(c => { if (c.geometry && !c.isSprite) c.geometry.dispose(); if (c.material) c.material.dispose(); }); }
    this.atlas.dispose();
  }
}
