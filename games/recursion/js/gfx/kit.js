// Set-building kit: a Geo plus lamps, signage, moving parts and reusable fittings.
import * as THREE from './three.js';
import { Geo, lamp, col } from './geo.js';
import { Atlas } from './signs.js';
import { MODELS, CARDS, PROP_MATS, instance } from './models.js';
import { makeSky } from './sky.js';
import { shaft, weather, sprite, holoMat } from './fx.js';
import { rng, hashStr } from '../../core/util.js';
import { inside } from '../../core/nav.js';
import { dress } from './dress.js';
import { Sight } from './sight.js';
import { decalMat } from './materials.js';

export const N = Math.PI, S = 0, E = Math.PI / 2, W = -Math.PI / 2;

const h2 = (x, y) => { const q = Math.sin(x * 127.1 + y * 311.7) * 43758.5453; return q - Math.floor(q); };
export function vnoise(x, y) { const i = Math.floor(x), j = Math.floor(y); let u = x - i, v = y - j; u = u * u * (3 - 2 * u); v = v * v * (3 - 2 * v); const a = h2(i, j), b = h2(i + 1, j), c = h2(i, j + 1), d = h2(i + 1, j + 1); return a + (b - a) * u + (c - a) * v + (a - b - c + d) * u * v; }
// Sharp crests between soft valleys, roughly 0 to 1.
export function ridged(x, y) { let s = 0, a = 0.55; for (let i = 0; i < 4; i++) { const r = 1 - Math.abs(vnoise(x, y) * 2 - 1); s += r * r * a; a *= 0.5; x = x * 2.03 + 17; y = y * 2.03 + 9; } return s; }

export class Kit {
  constructor(id, variant, L, q) {
    this.id = id; this.v = variant; this.L = L; this.q = q; this.d = q.detail;
    this.g = new Geo(q.detail); this.r = rng(hashStr(id)); this.dr = rng(hashStr(id) + 5); this.tops = []; this.fronts = [];
    if (id.startsWith('course-')) this.g.plainOnly = true;
    this.g.focus = L.areas.reduce((m, a) => [Math.min(m[0], a[0]), Math.min(m[1], a[1]), Math.max(m[2], a[2]), Math.max(m[3], a[3])], [1e9, 1e9, -1e9, -1e9]);
    this.atlas = new Atlas(q.detail ? 2048 : 1024, hashStr(id) + 1);
    Object.assign(this.g.custom, PROP_MATS, { sign: this.atlas.mat, add: this.atlas.addMat, cut: this.atlas.cutMat, decal: this.decalM = decalMat() });
    this.lamps = []; this.group = new THREE.Group(); this.ticks = []; this.look = {}; this.spots = {}; this.seats = []; this.hooks = {};
    this.own = []; this.steam = []; this.fires = []; this.crowd = L.crowd || 0; this.amb = 'room'; this.music = 'calm'; this.lifts = [];
    this.camPad = 0.25; this.layers = {}; this.extras = []; this.flames = [];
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
  seat(x, z, y = 0, swivel = false) { this.seats.push({ x, z, y, swivel }); }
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
    const E_ = this.edges(pad, [...areas, ...join]).filter(e => !join.length || areas.some(a => e.x > a[0] - pad - 0.01 && e.x < a[2] + pad + 0.01 && e.z > a[1] - pad - 0.01 && e.z < a[3] + pad + 0.01)); this.walls = wall ? E_.filter(e => !(skip && skip(e))) : [];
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
      if (this.d) { // raised panels and a kick plate
        const leaves = double ? 2 : 1, lw = w / leaves;
        for (let i = 0; i < leaves; i++) { const a = -w / 2 + i * lw; g.set(mat, c).box(a + 0.14, 0.3, 0.08, a + lw - 0.14, 0.9, 0.095, 'z').box(a + 0.14, 1.15, 0.08, a + lw - 0.14, h - 0.18, 0.095, 'z'); }
        g.plain(frame, 0.5, 0.4).box(-w / 2 - 0.14, h + 0.1, 0, w / 2 + 0.14, h + 0.16, 0.1, 'z');
      }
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
    g.glow(c, 6).sphere(x, y + 0.04, z, 0.07, 8); this.lamp(x, y - 0.3, z, c, i, r); if (y > 1.5 && y < 8) this.shaft(x, y + 0.05, z, c, y * 0.55, y, 0.035, 0.22);
  }
  sconce(x, y, z, ry, c = '#ffc080', i = 3, r = 6) {
    const g = this.g; g.push(x, y, z, ry); g.plain('#a08040', 0.3, 1).box(-0.06, -0.15, 0, 0.06, 0.15, 0.05, 'z'); g.glow(c, 4).cyl(0, -0.05, 0.15, 0.08, 0.2, 10, 0.06); g.pop();
    this.lamp(x + Math.sin(ry) * 0.6, y, z + Math.cos(ry) * 0.6, c, i, r);
  }
  strip(x0, y, z0, x1, z1, c, e = 4, t = 0.04) { this.g.glow(c, e).box(Math.min(x0, x1) - t / 2, y - t / 2, Math.min(z0, z1) - t / 2, Math.max(x0, x1) + t / 2, y + t / 2, Math.max(z0, z1) + t / 2, ''); }
  pipes(a, b, n = 3, c = '#5a5e64', r = 0.05) {
    const g = this.g; g.plain(c, 0.45, 0.8);
    const alongX = Math.abs(b[0] - a[0]) > Math.abs(b[2] - a[2]);
    for (let i = 0; i < n; i++) {
      const o = i * r * 3, rr = r * (0.6 + this.r() * 0.8), A = [a[0] + (alongX ? 0 : o), a[1], a[2] + (alongX ? o : 0)], B = [b[0] + (alongX ? 0 : o), b[1], b[2] + (alongX ? o : 0)];
      g.rod(A, B, rr, 8);
      if (this.d) { const len = Math.hypot(B[0] - A[0], B[1] - A[1], B[2] - A[2]), at = t => A.map((v, k) => v + (B[k] - v) * t / len); for (let t = 0.7 + i * 0.4; t < len - 0.2; t += 2.4) g.rod(at(t), at(t + 0.06), rr * 1.45, 8); } // flanges
    }
  }
  rail(x0, z0, x1, z1, y = 0, h = 1, c = '#2a2c30', gap = 1.5) {
    const g = this.g, len = Math.hypot(x1 - x0, z1 - z0), n = Math.max(1, Math.round(len / gap)); g.plain(c, 0.4, 0.8);
    g.rod([x0, y + h, z0], [x1, y + h, z1], 0.03).rod([x0, y + h * 0.5, z0], [x1, y + h * 0.5, z1], 0.015);
    for (let i = 0; i <= n; i++) { const t = i / n, x = x0 + (x1 - x0) * t, z = z0 + (z1 - z0) * t; g.rod([x, y, z], [x, y + h, z], 0.025); }
  }
  // ------------------------------------------------------------ furniture
  table(x, z, w = 1.2, d = 0.8, h = 0.76, mat = 'wood', c = '#ffffff', ry = 0) {
    this.tops.push({ x, z, w, d, y: h, ry });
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
    if (this.d && h > 0.7) { // pilasters break up the long faces
      const alongX = x1 - x0 > z1 - z0, len = alongX ? x1 - x0 : z1 - z0, n = Math.max(1, Math.round(len / 1.1)); g.set(...body);
      for (let i = 0; i <= n; i++) { const t = 0.1 + (len - 0.2) * i / n; for (const s of [0, 1]) {
        if (alongX) { const z = s ? z1 - 0.05 : z0 + 0.05; g.box(x0 + t - 0.04, 0.1, z - 0.025, x0 + t + 0.04, h - 0.06, z + 0.025, 'yY'); } else { const x = s ? x1 - 0.05 : x0 + 0.05; g.box(x - 0.025, 0.1, z0 + t - 0.04, x + 0.025, h - 0.06, z0 + t + 0.04, 'yY'); } } }
    }
  }
  sofa(x, z, ry, w = 2, c = '#6a6a70', mat = 'fabric') {
    this.on(x, z, ry, g => { g.set(mat, c).box(-w / 2, 0.1, -0.45, w / 2, 0.42, 0.45, '').box(-w / 2, 0.42, -0.45, w / 2, 0.85, -0.22, '').box(-w / 2, 0.42, -0.45, -w / 2 + 0.2, 0.62, 0.45, '').box(w / 2 - 0.2, 0.42, -0.45, w / 2, 0.62, 0.45, ''); g.plain('#151515').box(-w / 2 + 0.05, 0, -0.4, w / 2 - 0.05, 0.1, 0.4, 'yY'); });
  }
  crates(x, z, n = 4, spread = 0.8) { for (let i = 0; i < n; i++) this.m(this.r.pick(['box', 'crate', 'box']), x + this.r.range(-spread, spread), 0, z + this.r.range(-spread, spread), this.r() * 6, this.r.range(0.9, 1.4)); }
  trash(x, z, n = 3) { for (let i = 0; i < n; i++) this.m('bag', x + this.r.range(-0.5, 0.5), 0, z + this.r.range(-0.5, 0.5), this.r() * 6, this.r.range(0.9, 1.4)); }
  plant(x, z, s = 1) { const g = this.g; g.plain('#c8c4bc', 0.5).cyl(x, 0, z, 0.25 * s, 0.5 * s, 12, 0.32 * s); this.m('fern', x, 0.45 * s, z, this.r() * 6, 0.9 * s); }
  tree(x, z, h = 7, y = 0, tint = '#ffffff', kind) {
    const k = kind ?? this.r.pick(['tree', 'tree2']), a = this.r() * 3, g = this.g;
    g.set('propCut', tint);
    for (let i = 0; i < 2; i++) {
      const c = CARDS[k + i] || CARDS[k + '0']; if (!c) return;
      const ry = a + i * Math.PI / 2, cx = Math.cos(ry) * h, cz = -Math.sin(ry) * h, b = g.cur.nv;
      g.quad([x - cx / 2, y, z - cz / 2], [cx, 0, cz], [0, h, 0], { uv: c });
      for (let j = b; j < g.cur.nv; j++) { const bb = g.cur.n; bb[j * 3] *= 0.4; bb[j * 3 + 1] = 0.9; bb[j * 3 + 2] *= 0.4; }
    }
  }
  // Geometry that exists in only one timeline: 'echo' or 'live'.
  layer(name, f) {
    let L = this.layers[name]; if (!L) { L = this.layers[name] = new Geo(this.d); Object.assign(L.custom, this.g.custom); }
    const keep = this.g; this.g = L; f(L); this.g = keep;
  }
  // A bystander placed by the set.
  extra(x, z, yaw, pose = '', o = {}) { this.extras.push({ x, z, yaw, pose, ...o }); }
  at(m) { return this.L.marks[m]; }
  // A window drawn on a wall, showing a painted view.
  view(kind, x, y, z, w, h, ry, { e = 1, frame = '#e0dcd4', cols = 2, light = null, i = 3, curtain = null } = {}) {
    const g = this.g; g.push(x, y, z, ry);
    g.plain(frame, 0.5).box(-w / 2 - 0.08, -h / 2 - 0.08, 0, w / 2 + 0.08, h / 2 + 0.08, 0.04, 'z').box(-w / 2 - 0.12, -h / 2 - 0.12, 0, w / 2 + 0.12, -h / 2 - 0.07, 0.14, 'z');
    this.sign(this.atlas.view(kind), 0, 0, 0.045, w, h, 0, e, { r: 0.1 });
    g.plain(frame, 0.5); for (let c = 1; c < cols; c++) { const px = -w / 2 + c * w / cols; g.box(px - 0.025, -h / 2, 0.04, px + 0.025, h / 2, 0.07, 'z'); }
    g.box(-w / 2, -0.02, 0.04, w / 2, 0.02, 0.07, 'z');
    if (curtain) { g.set('fabric', curtain); for (const s of [-1, 1]) g.box(s * (w / 2 + 0.15) - 0.22, -h / 2 - 0.5, 0.1, s * (w / 2 + 0.15) + 0.22, h / 2 + 0.25, 0.18, 'z'); }
    g.pop();
    if (light) this.lamp(x + Math.sin(ry) * 1.2, y, z + Math.cos(ry) * 1.2, light, i, 8);
    // daylight falling through the pane
    const beam = { day: '#fff0d8', peaks: '#e8f0ff', dawn: '#ffb890', dusk: '#ff9a60', sea: '#d8e4f0', snow: '#d0dcf0', red: '#ff7040' }[kind];
    if (beam && this.d && (light || e >= 0.8)) { const s = this.shaft(x, y + h * 0.2, z, beam, Math.max(w, h) * 0.9, y * 1.5, 0.03, Math.min(w, h) * 0.45); s.rotation.set(-0.85, ry, 0, 'YXZ'); }
  }
  // A wall of glass with mullions, in place of a skipped wall.
  glazing(x0, z0, x1, z1, h = this.h, { c = '#1a1c20', gap = 1.6, sill = 0, glass = true } = {}) {
    const g = this.g, len = Math.hypot(x1 - x0, z1 - z0), n = Math.max(1, Math.round(len / gap)), ry = Math.atan2(-(z1 - z0), x1 - x0);
    g.push((x0 + x1) / 2, 0, (z0 + z1) / 2, ry); g.plain(c, 0.4, 0.7);
    for (let i = 0; i <= n; i++) { const px = -len / 2 + i * len / n; g.box(px - 0.04, 0, -0.06, px + 0.04, h, 0.06, 'yY'); }
    g.box(-len / 2, 0, -0.08, len / 2, Math.max(0.08, sill), 0.08, 'y').box(-len / 2, h - 0.1, -0.08, len / 2, h, 0.08, 'Y');
    if (glass && this.d) g.set('glass', '#8090a0').panel(0, h / 2, 0, len, h, 0, null, { seg: 1e9 });
    g.pop();
  }
  tv(x, y, z, w, ry, uv, e = 1.4) {
    const h = w * 0.5625, g = this.g; g.push(x, y, z, ry); g.plain('#0c0c0e', 0.4, 0.3).box(-w / 2 - 0.03, -h / 2 - 0.03, -0.05, w / 2 + 0.03, h / 2 + 0.03, 0, '');
    if (uv) this.sign(uv, 0, 0, 0.005, w, h, 0, e, { r: 0.2 }); g.pop();
    return [x + Math.sin(ry) * 0.012, y, z + Math.cos(ry) * 0.012, ry, w, h];
  }
  monitor(x, y, z, ry, uv) { this.m('flat', x, y, z, ry); this.sign(uv || this.atlas.data(this.r.int(0, 7)), x + Math.sin(ry) * 0.017, y + 0.3, z + Math.cos(ry) * 0.017, 0.56, 0.33, ry, 1.3, { r: 0.2 }); }
  station(x, z, ry, c = '#40c0ff') {
    this.m('station', x, 0, z, ry); const g = this.g; g.push(x, 0, z, ry);
    [-0.35, 0.35].forEach((a, i) => { g.push((i - 0.5) * 0.66, 1.18, -0.2, -a); this.sign(this.atlas.data(this.r.int(0, 7), c), 0, 0, 0.02, 0.6, 0.36, 0, 1.3); g.pop(); }); g.pop();
    this.lamp(x + Math.sin(ry) * 0.6, 1.3, z + Math.cos(ry) * 0.6, c, 1.2, 4, { noReal: true });
  }
  desk(x, z, w = 1.8, d = 0.9, ry = 0, mat = 'walnut', c = '#ffffff') {
    this.tops.push({ x, z, w, d, y: 0.78, ry });
    this.on(x, z, ry, g => { g.set(mat, c).box(-w / 2, 0.72, -d / 2, w / 2, 0.78, d / 2, '').box(-w / 2 + 0.05, 0, -d / 2 + 0.05, -w / 2 + 0.5, 0.72, d / 2 - 0.05, 'yY').box(w / 2 - 0.5, 0, -d / 2 + 0.05, w / 2 - 0.05, 0.72, d / 2 - 0.05, 'yY').box(-w / 2 + 0.5, 0.3, d / 2 - 0.12, w / 2 - 0.5, 0.72, d / 2 - 0.08, ''); });
  }
  shelf(x, z, ry, w = 1.6, h = 2.2, i = 0, mat = 'wood') {
    this.on(x, z, ry, g => { g.set(mat).box(-w / 2 - 0.05, 0, 0, w / 2 + 0.05, h + 0.05, 0.35, 'zy'); this.sign(this.atlas.books(i), 0, h / 2 + 0.02, 0.355, w, h - 0.04, 0, 0.02, { r: 0.8 }); });
  }
  photos(x, y, z, ry, n = 4, o = {}) { for (let i = 0; i < n; i++) { const u = (i - (n - 1) / 2) * 0.5; this.frame(this.atlas.photo(i + (o.i || 0), o), x + Math.cos(ry) * u, y + (i % 2) * 0.12, z - Math.sin(ry) * u, 0.36, 0.27, ry, '#2a2420'); } }
  tlamp(x, y, z, i = 3) { this.m('tablelamp', x, y, z); this.lamp(x, y + 0.5, z, '#ffc080', i, 6); }
  flamp(x, z, i = 3) { this.m('floorlamp', x, 0, z); this.lamp(x, 1.5, z, '#ffc080', i, 7); }
  rug(x, z, w, d, i = 0) { this.decal(this.atlas.rug(i), x, 0.012, z, w, d); }
  papers(x, y, z, n = 4) { for (let i = 0; i < n; i++) { this.g.push(x + this.r.range(-0.4, 0.4), y + 0.004 + i * 0.002, z + this.r.range(-0.2, 0.2), this.r.range(-0.6, 0.6)); this.decal(this.atlas.paper(i), 0, 0, 0, 0.21, 0.28); this.g.pop(); } }
  sitAt(m, name = 'chair', lift = 0, c) { const [x, z, ry] = this.at(m); if (name) this.chair(x, z, ry, c, name === 'plain' ? null : name); this.seat(x, z, lift); }
  kitchen(x0, x1, z, c = '#d8d4cc', top = '#3a3a3c') { // along a north wall at z
    const g = this.g; g.plain(c, 0.5).box(x0, 0.1, z, x1, 0.88, z + 0.6, 'yYz', { ao: 0.3 }); g.plain('#222').box(x0, 0, z, x1, 0.1, z + 0.55, 'yYz');
    g.plain(top, 0.25).box(x0, 0.88, z, x1, 0.92, z + 0.64, 'z'); g.plain(c, 0.5).box(x0, 1.5, z, x1, 2.25, z + 0.35, 'z');
    g.set('tiles', '#ffffff').panel((x0 + x1) / 2, 1.21, z + 0.01, x1 - x0, 0.58);
    for (let x = x0 + 0.5; x < x1 - 0.1; x += 0.5) { g.plain('#555', 0.5).box(x - 0.005, 0.12, z + 0.6, x + 0.005, 0.86, z + 0.605, 'z').box(x - 0.005, 1.52, z + 0.35, x + 0.005, 2.23, z + 0.355, 'z'); g.chrome().box(x - 0.08, 0.7, z + 0.6, x - 0.06, 0.82, z + 0.62, 'z').box(x - 0.08, 1.55, z + 0.35, x - 0.06, 1.67, z + 0.37, 'z'); }
    g.plain('#111', 0.2).box(x0 + 0.4, 0.92, z + 0.08, x0 + 1.0, 0.93, z + 0.56, 'y'); g.chrome('#999', 0.3).box(x1 - 1.0, 0.92, z + 0.12, x1 - 0.5, 0.925, z + 0.5, 'y'); g.rod([x1 - 0.75, 0.92, z + 0.08], [x1 - 0.75, 1.15, z + 0.12], 0.015);
    this.m('kettle', x0 + 1.4, 0.92, z + 0.3, 0.4); this.m('mug', x1 - 1.3, 0.92, z + 0.4);
  }
  // Rolling ground outside a flat walkable rectangle.
  terrain(mat, c, { R = 300, amp = 20, flat = this.L.areas[0], soft = 40, n = 64, fn = null, y = 0, shade } = {}) {
    const f = this.r() * 10, H = (x, z) => {
      const dx = Math.max(flat[0] - x, x - flat[2], 0), dz = Math.max(flat[1] - z, z - flat[3], 0), d = Math.hypot(dx, dz), k = Math.min(1, d / soft);
      const w = Math.sin(x * 0.021 + f) * Math.cos(z * 0.017 + f * 2) + 0.5 * Math.sin(x * 0.053 + z * 0.041 + f) + 0.25 * Math.sin(x * 0.11 - z * 0.09);
      if (fn) return y + fn(x, z, d, w);
      // gullies and spurs cut into the slopes
      return y + ((w * 0.5 + 0.6) * 0.8 + (ridged(x * 0.012 + f, z * 0.012) - 0.35) * 0.7) * amp * k * k;
    };
    const cx = (flat[0] + flat[2]) / 2, cz = (flat[1] + flat[3]) / 2; n = this.d > 1 ? n * 1.5 | 0 : this.d ? n : n >> 1;
    // denser near the middle
    const warp = u => { const s = u * 2 - 1; return Math.sign(s) * Math.abs(s) ** 1.8 * R; };
    // patchy growth, and darker ground in the hollows
    const tint = (x, z) => { const p = vnoise(x * 0.05 + f, z * 0.05) * 0.6 + vnoise(x * 0.21, z * 0.21 + f) * 0.4, e = 6, h = H(x, z), hollow = (H(x + e, z) + H(x - e, z) + H(x, z + e) + H(x, z - e)) / 4 - h; return (0.78 + 0.4 * p) * Math.max(0.7, Math.min(1.15, 1 - hollow * 0.12)); };
    this.g.set(mat, c).surf(n, n, (u, v) => { const x = cx + warp(u), z = cz + warp(v); return [x, H(x, z), z]; }, { su: 1, sv: 1, flip: true, shade: (u, v) => { const x = cx + warp(u), z = cz + warp(v); return (shade ? shade(x, z) : 1) * (this.d ? tint(x, z) : 1); } });
    const b = this.g.cur, s = 1 / this.g.size; for (let i = b.nv - (n + 1) ** 2; i < b.nv; i++) { b.uv[i * 2] = b.p[i * 3] * s; b.uv[i * 2 + 1] = b.p[i * 3 + 2] * s; }
    this.H = H; return H;
  }
  // A ring of distant mountains.
  peaks(R = 600, h = 150, c = '#5a6070', { snow = null, a0 = 0, a1 = 6.283, y = -10, mat = 'rock', cx = 0, cz = 0 } = {}) {
    const f = this.r() * 20, n = this.d > 1 ? 320 : this.d ? 160 : 80, rows = this.d ? 10 : 6;
    const ridge = a => h * (0.3 + 0.25 * Math.sin(a * 5 + f) + 0.12 * Math.sin(a * 13 + f * 2) + 0.55 * ridged(Math.cos(a) * 4 + f, Math.sin(a) * 4));
    const spur = (a, v) => ridged(Math.cos(a) * 14 + v * 1.5, Math.sin(a) * 14 + f);
    const P = (u, v, o = 0) => { const a = a0 + (a1 - a0) * u, q = spur(a, v), rr = R - 120 * (1 - v) - o - q * 60 * Math.sin(Math.PI * Math.min(1, v)); return [cx + Math.cos(a) * rr, y + ridge(a) * v ** 1.3 * (0.85 + 0.3 * q), cz + Math.sin(a) * rr]; };
    this.g.set(mat, c, { size: 60 }).surf(n, rows, (u, v) => P(u, v), { su: R * (a1 - a0), sv: h, shade: (u, v) => (0.6 + 0.4 * v) * (0.7 + 0.6 * spur(a0 + (a1 - a0) * u, v)) });
    if (snow) this.g.set('snow', snow, { size: 60 }).surf(n, 4, (u, v) => { const l = 0.6 + 0.15 * (spur(a0 + (a1 - a0) * u, 0.7) - 0.4); return P(u, l + v * (1 - l), 5); }, { su: R * (a1 - a0), sv: h * 0.4 });
  }
  house(x, z, ry, { w = 9, d = 7, h = 3, c = '#b8b0a0', mat = 'siding', roof = '#a0a0a0', lit = 0, y = 0, floors = 1 } = {}) {
    const g = this.g, H = h * floors; g.push(x, y, z, ry);
    g.set(mat, c).box(-w / 2, -1, -d / 2, w / 2, H, d / 2, 'yY', { ao: 0.3 });
    const rh = d * 0.35, o = 0.4; g.set('roof', roof);
    g.quad([-w / 2 - o, H - 0.2, d / 2 + o], [w + 2 * o, 0, 0], [0, rh + 0.2, -d / 2 - o]); g.quad([w / 2 + o, H - 0.2, -d / 2 - o], [-w - 2 * o, 0, 0], [0, rh + 0.2, d / 2 + o]);
    g.set(mat, c); for (const s of [-1, 1]) { const a = g.v(s * w / 2, H, d / 2, s, 0, 0, 0, 0), b = g.v(s * w / 2, H, -d / 2, s, 0, 0, d / 3, 0), t = g.v(s * w / 2, H + rh, 0, s, 0, 0, d / 6, -rh / 3); s > 0 ? g.tri(a, b, t) : g.tri(b, a, t); }
    g.plain('#3a2a22', 0.6).box(-0.5, 0, d / 2, 0.5, 2.1, d / 2 + 0.06, 'zy');
    for (let f = 0; f < floors; f++) for (const px of [-w / 3, w / 3, ...(f ? [0] : [])]) for (const s of [1, -1]) {
      const q = Math.floor(this.r() * 40); g.plain('#e8e4dc', 0.5).box(px - 0.65, f * h + 0.95, s * d / 2 - 0.05, px + 0.65, f * h + 2.35, s * d / 2 + 0.05, '');
      g.set('win', '#ffc080', { e: 1.4, r: lit, w: q }).panel(px, f * h + 1.65, s * (d / 2 + 0.06), 1.1, 1.2, s > 0 ? 0 : N, [q, q, q + 1, q + 1]);
    }
    g.set('brick').box(w / 4, H, -1, w / 4 + 0.8, H + rh + 0.8, -0.2, 'y');
    if (this.d) {
      const q = this.dr, near = Math.hypot(x, z) < 60;
      g.plain('#5a5650', 0.8).box(w / 4 - 0.08, H + rh + 0.8, -1.08, w / 4 + 0.88, H + rh + 0.95, -0.12, '');
      g.set('roof', roof).box(-w / 2 - o, H + rh - 0.08, -0.15, w / 2 + o, H + rh + 0.08, 0.15, 'y', { bevel: 0 });
      g.plain('#d8d4cc', 0.6); for (const s of [-1, 1]) g.box(-w / 2 - o, H - 0.36, s * (d / 2 + o) - 0.06, w / 2 + o, H - 0.18, s * (d / 2 + o) + 0.06, '', { bevel: 0 });
      g.set('concrete', '#6a6864').box(-w / 2 - 0.04, -1, -d / 2 - 0.04, w / 2 + 0.04, 0.4, d / 2 + 0.04, 'y', { bevel: 0 });
      g.box(-1.1, 0, d / 2, 1.1, 0.18, d / 2 + 1, 'yz');
      if (q() < 0.6) { g.set('roof', roof).box(-1.2, 2.4, d / 2, 1.2, 2.52, d / 2 + 1.1, 'z'); g.plain('#e8e4dc', 0.5); for (const s of [-1, 1]) g.cbox(s * 1.05, 0.18, d / 2 + 0.95, 0.1, 2.22, 0.1); }
      if (q() < 0.4) { g.plain('#333', 0.5, 0.8).rod([-w / 4, H + rh - 0.2, 0], [-w / 4, H + rh + 1.6, 0], 0.02, 4); for (let i = 0; i < 4; i++) g.rod([-w / 4 - 0.5 + i * 0.08, H + rh + 1 + i * 0.18, 0], [-w / 4 + 0.5 - i * 0.08, H + rh + 1 + i * 0.18, 0], 0.012, 3); }
      if (near) { const sc = q.pick(['#2a3a4a', '#3a2a24', '#2a4034', '#e8e4dc']); g.plain(sc, 0.6);
        for (let f = 0; f < floors; f++) for (const px of [-w / 3, w / 3, ...(f ? [0] : [])]) { for (const s of [-1, 1]) g.box(px + s * 0.85 - 0.18, f * h + 1, d / 2, px + s * 0.85 + 0.18, f * h + 2.3, d / 2 + 0.04, 'z', { bevel: 0 }); g.box(px - 0.75, f * h + 0.88, d / 2, px + 0.75, f * h + 0.96, d / 2 + 0.14, 'z', { bevel: 0 }); }
        g.plain('#e8e4dc', 0.5); for (const s of [-1, 1]) g.box(s * w / 2 - 0.08, 0.4, d / 2 - 0.08, s * w / 2 + 0.08, H, d / 2 + 0.08, 'yY', { bevel: 0 }); }
    }
    g.pop();
  }
  car(x, z, ry, kind, tint) { kind ||= this.r.pick(['sedan', 'sedan', 'taxi', 'suv', 'van']); this.m(kind, x, 0, z, ry, 1, { tint: tint || (kind === 'sedan' ? this.r.pick(['#ffffff', '#404850', '#803030', '#304060', '#a0a0a0']) : '#ffffff') }); }
  post(x, z, ry, i = 5, c = '#ffc890') { this.m('lamppost', x, 0, z, ry); const lx = x + Math.sin(ry) * 2, lz = z + Math.cos(ry) * 2; this.lamp(lx, 5.5, lz, c, i, 16, { f: 0.08 }); this.shaft(lx, 7.1, lz, c, 3.5, 7, 0.05, 0.2); }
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
    g.set('win', on > 0 ? lit : c, { e: on > 0 ? e : 0, r: on, w: seed });
    { const face = (fx, fz, fw, ry) => { const cols = Math.max(1, Math.floor(fw / 2.5)); g.panel(fx, y + h / 2, fz, fw - 1, rows * fl - 1, ry, [0, 0, cols, rows]); };
    face(x, z + d / 2 + 0.05, w, S); face(x, z - d / 2 - 0.05, w, N); face(x + w / 2 + 0.05, z, d, E); face(x - w / 2 - 0.05, z, d, W); }
    if (h > 60 && this.r() < 0.5) g.set(mat, c).box(x - w / 4, y + h, z - d / 4, x + w / 4, y + h + h * 0.08, z + d / 4, 'y', { seg: 1e9 });
    if (beacon && h > 30) g.glow('#ff2010', 8, this.r()).cbox(x, y + h, z, 0.8, 0.8, 0.8);
    if (this.d) { // plant rooms, masts and parapets break the roofline
      const q = this.dr, T = y + h, o = { seg: 1e9, bevel: 0 }; g.set(mat, c);
      g.box(x - w / 2 - 0.4, T - 1.2, z - d / 2 - 0.4, x + w / 2 + 0.4, T + 0.6, z + d / 2 + 0.4, '', o);
      for (let i = 0, n = q.int(1, this.d > 1 ? 3 : 1); i < n; i++) { const bw = w * q.range(0.1, 0.25), bd = d * q.range(0.1, 0.25), bx = x + q.range(-0.3, 0.3) * w, bz = z + q.range(-0.3, 0.3) * d; g.box(bx - bw / 2, T, bz - bd / 2, bx + bw / 2, T + q.range(2, 7), bz + bd / 2, 'y', o); }
      if (q() < 0.35) g.box(x + w * 0.2 - 0.3, T, z - 0.3, x + w * 0.2 + 0.3, T + h * q.range(0.1, 0.25), z + 0.3, 'y', o);
      if (this.d > 1 && q() < 0.5) for (const sx of [-1, 1]) for (const sz of [-1, 1]) g.box(x + sx * w / 2 - 0.7, y, z + sz * d / 2 - 0.7, x + sx * w / 2 + 0.7, T, z + sz * d / 2 + 0.7, 'y', o);
    }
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
    this.fronts.push({ x, z, ry, w, h });
    if (this.d) { // cornice, parapet, piers and rooftop clutter
      const q = this.dr, o = { seg: 1e9, bevel: 0 }; g.set(mat, c);
      g.box(-w / 2, h - 0.9, 0, w / 2, h - 0.5, 0.35, 'z', o).box(-w / 2, h - 0.5, 0, w / 2, h - 0.2, 0.6, 'z', o).box(-w / 2, h, -0.4, w / 2, h + 0.8, 0, 'y', o);
      for (const s of [-1, 1]) g.box(s * (w / 2 - 0.2) - 0.2, gh + 0.25, 0, s * (w / 2 - 0.2) + 0.2, h - 0.9, 0.18, 'zyY', o);
      if (q() < 0.25 && MODELS.watertower) this.m('watertower', q.range(-2, 2), h, -4.5, q() * 6, 0.8);
      else { g.plain('#4a4c50', 0.7, 0.3); for (let i = 0; i < 2; i++) g.cbox(q.range(-3.5, 3.5), h, q.range(-6, -2), q.range(1, 2.5), q.range(1, 2.6), 1.5); }
      if (q() < 0.5) g.plain('#2a2a2a', 0.5, 0.7).rod([w / 2 - 0.5, 0, 0.3], [w / 2 - 0.5, h - 0.9, 0.3], 0.06, 6);
    }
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
        if (this.d) g.plain('#8a847a', 0.8).box(px - 0.88, y - 0.92, 0, px + 0.88, y - 0.8, 0.2, 'z', { bevel: 0 }).box(px - 0.85, y + 0.8, 0, px + 0.85, y + 0.98, 0.12, 'z', { bevel: 0 });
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
    const lamps = [...this.lamps, ...dress(this)];
    if (!this.id.includes('-') && !this.fixedCam && !this.hideP && !this.float) { const F = this.g.focus; this.sight = new Sight(this.g.bufs.values(), [F[0] - 6, F[1] - 6, F[2] + 6, F[3] + 6]); }
    const mesh = await this.g.build(lamps);
    this.group.add(mesh); this.static = mesh; this.layerG = {};
    for (const [n, L] of Object.entries(this.layers)) { const m = await L.build(lamps); m.visible = n === 'live'; this.group.add(m); this.layerG[n] = m; }
    this.layers = {};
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
    for (const m of [this.static, ...Object.values(this.layerG || {})]) m?.traverse(o => o.geometry?.dispose());
    for (const o of this.own) { if (o.isMaterial) o.dispose(); else o.traverse(c => { if (c.geometry && !c.isSprite) c.geometry.dispose(); if (c.material) c.material.dispose(); }); }
    this.atlas.dispose(); this.decalM?.dispose();
  }
}
