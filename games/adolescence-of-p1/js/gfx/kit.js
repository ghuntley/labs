// Set-building kit: a Geo plus lamps, signage, moving parts and reusable fittings.
import * as THREE from './three.js';
import { Geo, lamp, col } from './geo.js';
import { Atlas } from './signs.js';
import { MODELS, CARDS, PROP_MATS, instance, geometry, heroMat } from './models.js';
import { makeSky } from './sky.js';
import { shaft, beam, weather, sprite, holoMat } from './fx.js';
import { rng, hashStr } from '../../core/util.js';
import { inside } from '../../core/layouts.js';
import { decalUv } from './surfaces.js';
import { dress } from './dress.js';

export const N = Math.PI, S = 0, E = Math.PI / 2, W = -Math.PI / 2;

export class Kit {
  constructor(id, variant, L, q) {
    this.id = id; this.v = variant; this.L = L; this.q = q; this.d = q.detail;
    this.g = new Geo(q.detail); this.r = rng(hashStr(id));
    this.atlas = new Atlas(q.detail ? 2048 : 1024, hashStr(id) + 1);
    Object.assign(this.g.custom, PROP_MATS, { sign: this.atlas.mat, add: this.atlas.addMat, cut: this.atlas.cutMat });
    this.lamps = []; this.group = new THREE.Group(); this.ticks = []; this.look = {}; this.spots = {}; this.reels = []; this.gates = [];
    this.own = []; this.amb = 'room'; this.lifts = []; this.extras = []; this.spin = 1; this.shots = [];
  }
  lamp(x, y, z, c = '#ffc890', i = 4, r = 8, o) { const l = lamp(x, y, z, c, i, r, o); this.lamps.push(l); return l; }
  m(name, x, y, z, ry = 0, s = 1, o) { this.g.model(MODELS[name], x, y, z, ry, s, o); return this; }
  mh(name, x, y, z, h, ry = 0, o) { const md = MODELS[name]; if (md) this.g.model(md, x, y, z, ry, h / md.size[1], o); return this; }
  obj(name, x, y, z, ry = 0, s = 1, o) { const i = instance(name, o); i.position.set(x, y, z); i.rotation.y = ry; i.scale.setScalar(s); this.group.add(i); if (i.userData.mat && !o?.mat && i.userData.mat.userData.u) this.own.push(i.userData.mat); return i; }
  add(o, x = 0, y = 0, z = 0) { o.position.set(x, y, z); this.group.add(o); this.own.push(o); return o; }
  tick(f) { this.ticks.push(f); }
  sky(kind, o) { this.skyMesh = makeSky(kind, o); this.add(this.skyMesh); return this.skyMesh; }
  weather(kind, n, c, box) { return this.add(weather(kind, Math.round(n * this.q.parts), c, box)); }
  shaft(x, y, z, c, r, h, k, top) { if (!this.d) return null; return this.add(shaft(c, r, h, k, top), x, y, z); }
  halo(x, y, z, c, s = 1, k = 1) { return this.add(sprite(c, s, k), x, y, z); }
  holo(geo, c, x, y, z, k = 1, o) { return this.add(new THREE.Mesh(geo, holoMat(c, k, o)), x, y, z); }
  lift(x0, z0, x1, z1, y) { this.lifts.push([x0, z0, x1, z1, y]); }
  floorAt(x, z) { for (const l of this.lifts) if (x >= l[0] && x <= l[2] && z >= l[1] && z <= l[3]) return l[4]; return this.ground ? this.ground(x, z) : 0; }
  // A machine: its model, with live lamps, a screen and turning reels where the model marks them.
  rig(name, x, z, ry = 0, o = {}) {
    const md = MODELS[name]; if (!md) return this;
    const y = o.y || 0, g = this.g, K = md.marks, c = Math.cos(ry), s = Math.sin(ry);
    const W_ = p => [x + p[0] * c + p[2] * s, y + p[1], z - p[0] * s + p[2] * c];
    g.model(md, x, y, z, ry, 1, o);
    for (const k in K) {
      if (k[0] === 'a') {
        const a = W_(K[k]), b = W_(K['b' + k.slice(1)]), w = Math.hypot(b[0] - a[0], b[2] - a[2]), h = b[1] - a[1];
        const cx = (a[0] + b[0]) / 2, cy = (a[1] + b[1]) / 2, cz = (a[2] + b[2]) / 2;
        // side wings of the big console are turned
        const turn = name === 'bigcon' && k === 'a6' ? 0.6 : name === 'bigcon' && k === 'a7' ? -0.6 : 0;
        if (k === 'as') {
          if (o.main) this.spots.screen = [cx, cy, cz, ry, w, h];
          this.sign(this.atlas.crt(this.r.int(0, 3), o.crt || '#60ff90'), cx, cy, cz, w, h, ry, 1.6);
          if (o.main) this.spots.screen[0] += s * 0.006, this.spots.screen[2] += c * 0.006;
        } else g.lamps(cx, cy, cz, w, h, Math.max(4, Math.round(w / (o.pitch || 0.04))), Math.max(2, Math.round(h / (o.pitch || 0.04))), ry + turn, { e: o.glow ?? 2.2, rate: o.rate ?? 3, share: o.share ?? 0.4, color: o.lc });
      } else if (k[0] === 'r' && k.length === 2) {
        if (this.d && this.reels.length < 24) this.reels.push({ p: W_(K[k]), ry, sp: this.r.range(2, 6) * (k === 'r1' ? 1.3 : 1), ph: this.r() * 6, a: this.r() * 6 });
        else g.model(MODELS.reel, ...W_(K[k]), ry);
      }
    }
    return this;
  }
  // Console in front of a seated mark.
  desk(mark, name = 'console', gap = 0.75, o = { main: true }) {
    const [x, z, ry] = this.L.marks[mark], off = name === 'console' ? 0.1 : 0, fx = Math.sin(ry), fz = Math.cos(ry);
    // the console faces the sitter; its typewriter sits left of centre
    const rx = Math.cos(ry), rz = -Math.sin(ry);
    this.rig(name, x + fx * gap - rx * off, z + fz * gap - rz * off, ry + Math.PI, o);
    this.chair(mark);
  }
  chair(mark, name = 'swivel') { const [x, z, ry] = this.L.marks[mark]; this.m(name, x - Math.sin(ry) * 0.05, 0, z - Math.cos(ry) * 0.05, ry); }
  extra(body, x, z, ry, pose = 'idle') { this.extras.push({ body, x, z, ry, pose }); }

  sign(uv, x, y, z, w, h, ry = 0, e = 0.1, o = {}) { const g = this.g; g.set(o.cut ? 'cut' : 'sign', o.tint || '#ffffff', { e, r: o.r ?? 0.6, m: o.m || 0 }); g.panel(x, y, z, w, h, ry, uv); return this; }
  glowSign(uv, x, y, z, w, h, ry = 0, e = 3, tint = '#ffffff') { const c = col(tint); this.g.set('add', [c[0] * e, c[1] * e, c[2] * e]); this.g.panel(x, y, z, w, h, ry, uv); return this; }
  decal(uv, x, y, z, w, d, e = 0, o = {}) { const g = this.g; g.set(o.cut ? 'cut' : 'sign', o.tint || '#ffffff', { e, r: o.r ?? 0.9 }); g.quad([x - w / 2, y, z + d / 2], [w, 0, 0], [0, 0, -d], { uv }); return this; }
  aspect(uv) { return (uv[2] - uv[0]) / (uv[3] - uv[1]); }
  plate(text, x, y, z, h, ry = 0, o = {}) { const uv = this.atlas.plate(text, o.fg, o.bg, o); this.sign(uv, x, y, z, h * this.aspect(uv), h, ry, o.e ?? 0.15); return this; }
  frame(uv, x, y, z, w, h, ry = 0, c = '#4a3020') {
    const g = this.g; g.push(x, y, z, ry); g.plain(c, 0.4, 0.2).box(-w / 2 - 0.06, -h / 2 - 0.06, 0, w / 2 + 0.06, h / 2 + 0.06, 0.05, 'z'); this.sign(uv, 0, 0, 0.055, w, h, 0, 0.05); g.pop();
  }
  // Window with blinds, glowing with the light outside.
  blinds(x, y, z, w, h, ry, sky = '#c8d4e0', low = '#8a98a8', i = 3) {
    const g = this.g; g.push(x, y, z, ry);
    g.plain('#d8d4c8', 0.5).box(-w / 2 - 0.08, -h / 2 - 0.08, 0, w / 2 + 0.08, h / 2 + 0.08, 0.04, 'z').box(-w / 2 - 0.12, -h / 2 - 0.12, 0, w / 2 + 0.12, -h / 2 - 0.07, 0.14, 'z');
    this.sign(this.atlas.blinds(sky, low), 0, 0, 0.045, w, h, 0, 1.3);
    if (this.d) { // casing and a few real slats
      g.plain('#d8d4c8', 0.5).box(-w / 2 - 0.1, h / 2 + 0.02, 0, w / 2 + 0.1, h / 2 + 0.12, 0.1, 'z');
      for (const s of [-1, 1]) g.box(s * (w / 2 + 0.04) - 0.04, -h / 2 - 0.07, 0, s * (w / 2 + 0.04) + 0.04, h / 2 + 0.02, 0.08, 'zyY');
      g.plain('#cfc8b8', 0.5); const n = Math.round(h / 0.09);
      for (let j = 0; j < n; j++) { g.push(0, h / 2 - 0.05 - j * (h - 0.1) / n, 0.065, 0, 1, 0.5); g.box(-w / 2 + 0.01, -0.002, -0.018, w / 2 - 0.01, 0.002, 0.018, 'xX', { bev: 0 }); g.pop(); }
    }
    g.pop();
    if (i) this.lamp(x + Math.sin(ry) * 1.0, y, z + Math.cos(ry) * 1.0, sky, i, 7, { vol: i * 0.5 });
    if (i >= 2) this.beam(x, y, z, w, h, ry, sky, 0.05 * i / 3);
  }
  // A real opening in the north wall (z), with the wall built around it.
  opening(x0, x1, z, h, [a, b, y0, y1], wall, { mull = 1.5, frame = '#2a2a2c', glass = false } = {}) {
    const g = this.g; g.set(...wall);
    g.box(x0, 0, z - 0.25, x1, y0, z, 'y').box(x0, y1, z - 0.25, x1, h, z, '').box(x0, y0, z - 0.25, a, y1, z, 'yY').box(b, y0, z - 0.25, x1, y1, z, 'yY');
    g.plain(frame, 0.4, 0.5); const n = Math.max(1, Math.round((b - a) / mull));
    for (let i = 0; i <= n; i++) { const x = a + (b - a) * i / n; g.box(x - 0.035, y0, z - 0.16, x + 0.035, y1, z - 0.06, 'yY'); }
    g.box(a, y0, z - 0.25, b, y0 + 0.05, z + 0.06, '').box(a, y1 - 0.05, z - 0.2, b, y1, z - 0.04, '');
    if (glass) g.set('glass', '#8090a0').quad([a, y0, z - 0.1], [b - a, 0, 0], [0, y1 - y0, 0], { seg: 1e9 });
  }
  // Daylight slanting in through a window.
  beam(x, y, z, w, h, ry, c, k = 0.05, len = 3.2, drop = 0.75) {
    if (!this.d) return null;
    const m = this.add(beam(c, w, h, len, drop, k), x, y, z); m.rotation.y = ry; return m;
  }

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
    const g = this.g; this.h = h; this.pad = pad; this.skipWall = skip; this.wains = wains ? wains[2] : 0;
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
      if (double) { g.plain('#080808').box(-0.01, 0, 0.08, 0.01, h, 0.085, 'z'); g.chrome(); for (const s of [-1, 1]) g.box(s * 0.12 - 0.015, 0.9, 0.08, s * 0.12 + 0.015, 1.25, 0.13, 'z'); }
      else { g.chrome().box(w / 2 - 0.2, 1.0, 0.08, w / 2 - 0.08, 1.04, 0.14, 'z').box(w / 2 - 0.13, 0.9, 0.08, w / 2 - 0.07, 1.14, 0.09, 'z'); }
      if (this.d) {
        const leaves = double ? 2 : 1, lw = w / leaves, wood = ['walnut', 'oak', 'wood', 'panels'].includes(mat);
        for (let i = 0; i < leaves; i++) {
          const x0 = -w / 2 + i * lw, x1 = x0 + lw, hx = double ? (i ? x1 : x0) : x0;
          if (wood) { g.set(mat, c); for (const [a, b] of [[0.25, 0.95], [1.2, h - 0.2]]) g.box(x0 + 0.14, a, 0.08, x1 - (double ? 0.14 : 0.26), b, 0.095, 'z', { bev: 0.008 }); }
          else { g.plain('#8a8c8e', 0.4, 0.8).box(x0 + 0.03, 0.02, 0.08, x1 - 0.03, 0.28, 0.085, 'z'); if (!double) { g.plain(frame, 0.5, 0.4).box(x0 + 0.25, 1.35, 0.08, x1 - 0.3, 1.9, 0.09, 'z'); g.plain('#1c2428', 0.1, 0.6).box(x0 + 0.28, 1.38, 0.09, x1 - 0.33, 1.87, 0.093, 'z'); } }
          g.chrome(); for (const y of [0.3, 1.1, 1.9]) g.cyl(hx, y, 0.085, 0.012, 0.1, 6);
        }
        g.plain(frame, 0.5, 0.4).box(-w / 2 - 0.13, h + 0.1, 0, w / 2 + 0.13, h + 0.15, 0.09, 'z');
        this.mark('scuff', 0, 0.006, 0.5, w * 1.3, 1.0, null, { a: 0.45 });
      }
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
  panelLight(x, y, z, w = 1.2, d = 0.4, c = '#e0ecff', i = 4, r = 8, e = 3) {
    const g = this.g; g.glow(c, e).box(x - w / 2, y - 0.04, z - d / 2, x + w / 2, y - 0.005, z + d / 2, 'Y'); this.lamp(x, y - 0.4, z, c, i, r);
    if (this.d) { // a louvred frame
      g.plain('#c4c4c0', 0.4, 0.5); const t = 0.025, o = { bev: 0 };
      g.box(x - w / 2 - t, y - 0.05, z - d / 2 - t, x + w / 2 + t, y, z - d / 2, 'Y', o).box(x - w / 2 - t, y - 0.05, z + d / 2, x + w / 2 + t, y, z + d / 2 + t, 'Y', o).box(x - w / 2 - t, y - 0.05, z - d / 2, x - w / 2, y, z + d / 2, 'Y', o).box(x + w / 2, y - 0.05, z - d / 2, x + w / 2 + t, y, z + d / 2, 'Y', o);
      if (w >= d) for (let a = x - w / 2 + 0.2; a < x + w / 2 - 0.1; a += 0.2) g.box(a - 0.006, y - 0.048, z - d / 2, a + 0.006, y - 0.04, z + d / 2, 'Y', o);
      else for (let a = z - d / 2 + 0.2; a < z + d / 2 - 0.1; a += 0.2) g.box(x - w / 2, y - 0.048, a - 0.006, x + w / 2, y - 0.04, a + 0.006, 'Y', o);
    }
  }
  hangLamp(x, y, z, top, c = '#ffc080', i = 4, r = 7) {
    const g = this.g; g.plain('#111', 0.5).rod([x, y + 0.2, z], [x, top, z], 0.01, 4);
    g.plain('#2a2c2e', 0.4, 0.8).lathe(x, y, z, [[0.25, 0], [0.08, 0.18], [0.03, 0.25]], 12); g.lathe(x, y, z, [[0.25, 0], [0.08, 0.18]], 12, { inside: true });
    g.glow(c, 6).sphere(x, y + 0.04, z, 0.07, 8); this.lamp(x, y - 0.3, z, c, i, r);
    this.shaft(x, y, z, c, 1.1, y, 0.05, 0.22);
  }
  sconce(x, y, z, ry, c = '#ffc080', i = 3, r = 6) {
    const g = this.g; g.push(x, y, z, ry); g.plain('#a08040', 0.3, 1).box(-0.06, -0.15, 0, 0.06, 0.15, 0.05, 'z'); g.glow(c, 4).cyl(0, -0.05, 0.15, 0.08, 0.2, 10, 0.06); g.pop();
    this.lamp(x + Math.sin(ry) * 0.6, y, z + Math.cos(ry) * 0.6, c, i, r);
  }
  strip(x0, y, z0, x1, z1, c, e = 4, t = 0.04) { this.g.glow(c, e).box(Math.min(x0, x1) - t / 2, y - t / 2, Math.min(z0, z1) - t / 2, Math.max(x0, x1) + t / 2, y + t / 2, Math.max(z0, z1) + t / 2, ''); }
  pipes(a, b, n = 3, c = '#5a5e64', r = 0.05) {
    const g = this.g; g.plain(c, 0.45, 0.8);
    const alongX = Math.abs(b[0] - a[0]) > Math.abs(b[2] - a[2]);
    const len = Math.hypot(b[0] - a[0], b[2] - a[2]), P = (t, o, y = 0) => [a[0] + (b[0] - a[0]) * t + (alongX ? 0 : o), a[1] + y, a[2] + (b[2] - a[2]) * t + (alongX ? o : 0)];
    for (let i = 0; i < n; i++) {
      const o = i * r * 3, rr = r * (0.6 + this.r() * 0.8); g.plain(c, 0.45, 0.8).rod(P(0, o), P(1, o), rr, 8);
      if (this.d) for (let s = 1 + i * 0.7; s < len; s += 3) { g.plain('#4a4c50', 0.5, 0.8).rod(P(s / len, o), P((s + 0.06) / len, o), rr * 1.3, 8); }
    }
    if (this.d) for (let s = 1.5; s < len; s += 3) { // hangers
      const p = P(s / len, -r * 2, -r * 1.4), q = P(s / len, n * r * 3, -r * 1.4); g.plain('#3a3c40', 0.5, 0.7).rod(p, q, 0.015, 4);
      for (const e of [p, q]) g.rod(e, [e[0], e[1] + 0.5, e[2]], 0.008, 4);
    }
  }
  rail(x0, z0, x1, z1, y = 0, h = 1, c = '#2a2c30', gap = 1.5) {
    const g = this.g, len = Math.hypot(x1 - x0, z1 - z0), n = Math.max(1, Math.round(len / gap)); g.plain(c, 0.4, 0.8);
    g.rod([x0, y + h, z0], [x1, y + h, z1], 0.03).rod([x0, y + h * 0.5, z0], [x1, y + h * 0.5, z1], 0.015);
    for (let i = 0; i <= n; i++) { const t = i / n, x = x0 + (x1 - x0) * t, z = z0 + (z1 - z0) * t; g.rod([x, y, z], [x, y + h, z], 0.025); }
  }
  // Rows of fluorescent fittings.
  fluoro(x0, z0, x1, z1, nx, nz, h, c = '#eef4ff', i = 3, r = 7, every = 1) {
    let n = 0;
    for (let a = 0; a < nx; a++) for (let b = 0; b < nz; b++) {
      const x = x0 + (x1 - x0) * (a + 0.5) / nx, z = z0 + (z1 - z0) * (b + 0.5) / nz, on = n++ % every === 0;
      this.g.plain('#b8b8b4', 0.5).box(x - 0.65, h - 0.03, z - 0.35, x + 0.65, h, z + 0.35, 'Y');
      if (on) this.panelLight(x, h - 0.03, z, 1.2, 0.6, c, i, r, 2.2); else this.g.plain('#8a8a88', 0.6).box(x - 0.6, h - 0.04, z - 0.3, x + 0.6, h - 0.03, z + 0.3, 'Y');
    }
  }
  table(x, z, w = 1.2, d = 0.8, h = 0.76, mat = 'walnut', c = '#ffffff', ry = 0) {
    if (Math.abs(Math.sin(ry * 2)) < 0.01) { const [a, b] = Math.abs(Math.sin(ry)) > 0.5 ? [d, w] : [w, d]; (this.tops ||= []).push([x - a / 2 + 0.05, z - b / 2 + 0.05, x + a / 2 - 0.05, z + b / 2 - 0.05, h, 'table']); }
    this.on(x, z, ry, g => { g.set(mat, c).box(-w / 2, h - 0.05, -d / 2, w / 2, h, d / 2, ''); g.plain('#333', 0.5, 0.6); for (const sx of [-1, 1]) for (const sz of [-1, 1]) g.cbox(sx * (w / 2 - 0.06), 0, sz * (d / 2 - 0.06), 0.05, h - 0.05, 0.05); });
  }
  counter(x0, z0, x1, z1, h = 1.05, body = ['walnut', '#ffffff'], top = ['#d8d0c0', 0.3, 0]) {
    const g = this.g; g.set(...body).box(x0 + 0.05, 0, z0 + 0.05, x1 - 0.05, h - 0.06, z1 - 0.05, 'yY', { ao: 0.4 }); g.plain(...top).box(x0, h - 0.06, z0, x1, h, z1, '');
  }
  taken(x, y, z, r) { (this.busy ||= []).push({ lo: [x - r, y, z - r], hi: [x + r, y + 0.1, z + r] }); }
  // Loose papers, folders and the odd book.
  clutter(x, y, z, n = 5, sp = 0.4) {
    const g = this.g, r = this.r;
    for (let i = 0; i < n; i++) {
      const px = x + r.range(-sp, sp), pz = z + r.range(-sp * 0.5, sp * 0.5), kind = r(), lift = y + i * 0.0015; this.taken(px, y, pz, 0.13);
      g.push(px, lift, pz, r() * 3);
      if (kind < 0.4) { const t = 0.01 + r() * 0.03; g.plain('#d8d4c4', 0.9).box(-0.105, 0, -0.14, 0.105, t, 0.14, 'yY', { bev: 0 }); g.set('sign', '#ffffff', { r: 0.9 }).quad([-0.105, t, 0.14], [0.21, 0, 0], [0, 0, -0.28], { uv: this.atlas.printout(i % 4) }); }
      else if (kind < 0.75) { g.plain(r.pick(['#c8a868', '#b89858', '#a8b8a0', '#c0a080']), 0.8).box(-0.12, 0, -0.15, 0.12, 0.012, 0.15, 'y', { bev: 0 }); g.plain('#e4e0d4', 0.9).box(-0.1, 0.003, -0.13, 0.125, 0.009, 0.13, 'y', { bev: 0 }); }
      else { const t = 0.025 + r() * 0.03; g.plain(r.pick(['#6a2420', '#2a3a5a', '#34402c', '#8a5a2a']), 0.6).box(-0.08, 0, -0.11, 0.08, t, 0.11, 'y'); g.plain('#d8d0b8', 0.9).box(-0.07, 0.004, -0.105, 0.082, t - 0.004, 0.105, 'xyY', { bev: 0 }); }
      g.pop();
    }
  }
  mug(x, y, z, c = '#e8e0d0') {
    const g = this.g; this.taken(x, y, z, 0.06);
    g.plain(c, 0.3).lathe(x, y, z, [[0.036, 0], [0.041, 0.01], [0.042, 0.1], [0.037, 0.1]], 12).lathe(x, y, z, [[0.036, 0.02], [0.037, 0.1]], 12, { inside: true });
    g.tube([[x + 0.04, y + 0.08, z], [x + 0.065, y + 0.075, z], [x + 0.068, y + 0.045, z], [x + 0.04, y + 0.03, z]], 0.007, 5);
    g.plain('#1a0e08', 0.1).disc(x, y + 0.08, z, 0.037, 12);
  }
  boxes(x, z, n = 4, spread = 0.6) { for (let i = 0; i < n; i++) this.m('box', x + this.r.range(-spread, spread), 0, z + this.r.range(-spread, spread), this.r() * 6, this.r.range(0.9, 1.3)); }
  plant(x, z, s = 1.6) { this.m('plant', x, 0, z, this.r() * 6, s); }
  tree(x, z, h = 7, y = 0, tint = '#ffffff', kind = 'tree') {
    const a = this.r() * 3, g = this.g; g.set('propCut', tint);
    for (let i = 0; i < 2; i++) {
      const c = CARDS[kind + i] || CARDS[kind + '0']; if (!c) return;
      const ry = a + i * Math.PI / 2, cx = Math.cos(ry) * h, cz = -Math.sin(ry) * h, b = g.cur.nv;
      g.quad([x - cx / 2, y, z - cz / 2], [cx, 0, cz], [0, h, 0], { uv: c });
      for (let j = b; j < g.cur.nv; j++) { const bb = g.cur.n; bb[j * 3] *= 0.4; bb[j * 3 + 1] = 0.9; bb[j * 3 + 2] *= 0.4; }
    }
  }
  // A bare winter tree.
  bare(x, z, h = 7, y = 0) {
    const g = this.g, r = this.r; g.set('bark', '#8a8078');
    const limb = (p, d, len, rad, depth) => {
      const q = [p[0] + d[0] * len, p[1] + d[1] * len, p[2] + d[2] * len]; g.tube([p, q], rad, depth > 1 ? 6 : 3, rad * 0.65);
      if (depth <= 0) return;
      for (let i = 0; i < 3; i++) { const a = r() * 6.28, t = 0.5 + r() * 0.5; const n = [d[0] + Math.cos(a) * t, d[1] + 0.2, d[2] + Math.sin(a) * t], l = Math.hypot(...n); limb(q, n.map(v => v / l), len * 0.68, rad * 0.6, depth - 1); }
    };
    limb([x, y, z], [0, 1, 0], h * 0.38, h * 0.035, this.d ? 3 : 2);
  }
  grass(x0, z0, x1, z1, n, s = 0.7, tint = '#ffffff') {
    const c = CARDS.grass0, g = this.g; if (!c) return; n = Math.round(n * (this.d ? (this.d > 1 ? 1 : 0.5) : 0.2)); g.set('propCut', tint);
    for (let i = 0; i < n; i++) { const x = this.r.range(x0, x1), z = this.r.range(z0, z1), h = s * this.r.range(0.6, 1.3), ry = this.r() * 3, b = g.cur.nv; g.panel(x, this.floorAt(x, z) + h / 2 - 0.03, z, h, h, ry, c); for (let j = b; j < g.cur.nv; j++) { g.cur.n[j * 3 + 1] = 0.9; } }
  }
  water(x0, z0, x1, z1, y = 0, c = '#0a1a20', { wave = 0.3, scale = 1, foam = 0, e = 0 } = {}) { this.g.set('water', c, { e, r: wave, m: foam, w: scale }).floor(x0, z0, x1, z1, y, { seg: 20 }); }
  // A block of offices with bands of windows.
  block(x, z, w, d, h, { c = '#a09a90', mat = 'facade', lit = '#ffd8a0', on = 0.3, e = 1.2, y = 0, fl = 3.6 } = {}) {
    const g = this.g; g.set(mat, c).box(x - w / 2, y, z - d / 2, x + w / 2, y + h, z + d / 2, 'y', { seg: 1e9 });
    if (this.d) { // setbacks and plant on the roof
      const q = { seg: 1e9 }, s = 0.3 + ((x * 7.1 + z * 3.3) % 1 + 1) % 1 * 0.4, t = h * (0.06 + s * 0.1);
      g.box(x - w * s / 2, y + h, z - d * s / 2, x + w * s / 2, y + h + t, z + d * s / 2, 'y', q);
      g.box(x + w * 0.2, y + h, z - d * 0.4, x + w * 0.4, y + h + t * 0.5, z - d * 0.2, 'y', q);
      if (s > 0.55) g.plain('#333', 0.6).rod([x, y + h + t, z], [x, y + h + t + h * 0.25, z], 0.3, 4);
    }
    const rows = Math.max(1, Math.floor(h / fl)), seed = this.r() * 20;
    g.set('win', lit, { e, r: on, w: seed });
    const face = (fx, fz, fw, ry) => { const cols = Math.max(1, Math.floor(fw / 2.5)); g.panel(fx, y + h / 2, fz, fw - 1.5, rows * fl - 1.2, ry, [0, 0, cols, rows]); };
    face(x, z + d / 2 + 0.05, w, S); face(x, z - d / 2 - 0.05, w, N); face(x + w / 2 + 0.05, z, d, E); face(x - w / 2 - 0.05, z, d, W);
  }
  skyline(cx, cz, r0, r1, n, o = {}) {
    n = Math.round(n * (this.d ? 1 : 0.5));
    for (let i = 0; i < n; i++) {
      const a = (o.a0 ?? 3.4) + this.r() * ((o.a1 ?? 6.0) - (o.a0 ?? 3.4)), d = this.r.range(r0, r1);
      this.block(cx + Math.cos(a) * d, cz + Math.sin(a) * d, this.r.range(14, 30), this.r.range(14, 30), this.r.range(o.h0 ?? 15, o.h1 ?? 60), { y: o.y ?? -5, ...o });
    }
  }

  // A mark laid on a surface: on a wall facing ry, or flat on the floor when ry is null.
  mark(name, x, y, z, w, h = w, ry = null, { a = 1, tint = '#ffffff', r = 0.85, spin = 0 } = {}) {
    if (!this.d) return this;
    const g = this.g, uv = decalUv(name); g.set('decal', tint, { r, w: a });
    if (ry === null) { g.push(x, y + 0.004, z, spin); g.quad([-w / 2, 0, h / 2], [w, 0, 0], [0, 0, -h], { uv }); g.pop(); }
    else if (ry === 'down') g.quad([x - w / 2, y - 0.004, z - h / 2], [w, 0, 0], [0, 0, h], { uv });
    else { g.push(x, y, z, ry); g.push(0, 0, 0.004, 0, 1, 0, spin); g.quad([-w / 2, -h / 2, 0], [w, 0, 0], [0, h, 0], { uv }); g.pop(); g.pop(); }
    return this;
  }

  async finish() {
    await this.pending;
    dress(this);
    const A = this.L.areas, pad = (this.pad ?? 0.3) + 1.5, out = !this.L.ceil;
    const box = this.L.vista ? null : [Math.min(...A.map(a => a[0])) - pad, Math.min(...A.map(a => a[1])) - pad, Math.max(...A.map(a => a[2])) + pad, Math.max(...A.map(a => a[3])) + pad];
    const S = this.look.sun, sun = S && S[1] > 1 ? { dir: new THREE.Vector3(...S[2]).normalize().toArray(), c: col(S[0]).map(v => v * S[1] * 0.25 / (this.look.bake ?? 3)) } : null;
    const mesh = await this.g.build(this.lamps, { contact: this.d && !this.ground ? box : null, bounce: this.look.gi3 ?? (out ? 0.5 : 0.6), sun });
    this.group.add(mesh); this.static = mesh; this.bounce = mesh.userData.bounce;
    const C = mesh.userData.contact;
    if (C) { const t = new THREE.DataTexture(C.data, C.w, C.h); t.magFilter = t.minFilter = THREE.LinearFilter; t.needsUpdate = true; this.look.contact = { ...C, tex: t }; this.contactTex = t; }
    if (this.reels.length) {
      const geo = geometry('reel')[0].g, mat = heroMat({ baked: false, wear: 0.3 }), im = new THREE.InstancedMesh(geo, mat, this.reels.length), M = new THREE.Matrix4(), q = new THREE.Quaternion(), e = new THREE.Euler(0, 0, 0, 'YXZ'), p = new THREE.Vector3(), one = new THREE.Vector3(1, 1, 1);
      const L = this.lightAt(...this.reels[0].p); mat.userData.u.uLoc.value.set(L[0], L[1], L[2]);
      im.frustumCulled = false; this.add(im);
      this.tick((dt, t) => {
        this.reels.forEach((R, i) => { const go = Math.sin(t * 0.9 + R.ph) + Math.sin(t * 2.3 + R.ph * 3); R.a += dt * R.sp * this.spin * (go > 0.2 ? 1 : go < -1 ? -0.7 : 0); e.set(0, R.ry, R.a); im.setMatrixAt(i, M.compose(p.fromArray(R.p), q.setFromEuler(e), one)); });
        im.instanceMatrix.needsUpdate = true;
      });
      this.own.pop(); this.own.push(mat); this.inst = im;
    }
    for (const o of this.group.children) { const u = o.userData.mat?.userData.u; if (u) { u.uLoc.value.fromArray(this.lightAt(o.position.x, o.position.y + 1, o.position.z)); this.lightDir(o.position.x, o.position.y + 1, o.position.z, u.uLocK.value); } }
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
    for (const l of this.bounce || []) {
      const dx = l.x - x, dy = l.y - y, dz = l.z - z, d2 = dx * dx + dy * dy + dz * dz, R2 = l.r * l.r; if (d2 > R2) continue;
      const w = 1 - d2 / R2, f = w * w / (1 + d2 * 0.25) * 0.6 * k;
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
    this.static?.traverse(o => o.geometry?.dispose()); this.extraGeo?.traverse(o => o.geometry?.dispose()); this.inst?.dispose();
    for (const o of this.own) { if (o.isMaterial) o.dispose(); else o.traverse(c => { if (c.geometry && !c.isSprite) c.geometry.dispose(); if (c.material) c.material.dispose(); }); }
    this.atlas.dispose(); this.contactTex?.dispose();
  }
}
