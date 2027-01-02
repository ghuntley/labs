// Builds a set. The same description yields the walkable layout (headless) and the visible world.
import * as THREE from '../gfx/three.js';
import { Kit, disposeTree } from '../gfx/kit.js';
import { loadSurfs, U } from '../gfx/mats.js';
import { model, Fleet, loadModels, MODELS } from '../gfx/models.js';
import { BOUNDS } from '../gfx/modelindex.js';
import { makeWater } from '../gfx/water.js';
import { decalMat, plateMat, aspect, loadDecals } from '../gfx/decals.js';
import { MOODS } from '../gfx/sky.js';
import { Layout } from '../layout.js';
import { loadEnv, envFor } from '../gfx/hdri.js';
import { tier } from '../gfx/relief.js';
import { dress } from './dress.js';
import { lightSet } from './lighting.js';
import { rng, hash } from '../util.js';
import { settle } from '../gfx/exteriors_assets.js';

const PI = Math.PI;
const SOFT = new Set(['rug', 'canopy', 'door', 'keypad', 'wheat', 'husk', 'soldier', 'campfire', 'bird', 'sapling']);
const HAND = new Set('pistol phone notebook radio axe scope torch violin bow mug folder papers tablet monitor laptop crt desklamp tray projector hourglass'.split(' '));
const PAINT = { officechair: 0x2a2c30, chair: 0x3a4450, armchair: 0x5a2e1c, sofa: 0x4a5560, bed: 0x6a7480, bench3: 0x2e5a7a, lockers: 0x4a6a8a, door: 0x6a5a48, cot: 0x4a5040, tray: 0x8a5a3a, rug: 0x6a3a30, car: 0x5a6068, carlo: 0x5a6068, van: 0xd8d8d8, bicycle: 0x203040, container: 0x7a4a30, barrel: 0x2a4a6a, dumpster: 0x2a4a34, rock: 0x8a8680, heli: 0x4a5238, ambulance: 0xe8e8e8, plankbed: 0x5a6048, bunk: 0x5a6048, book: 0x3a6a4a, banner: 0x8a1a14, redflag: 0xb01810, flag: 0xeeeeee, soldier: 0x2a2a2a };

export class Stage {
  constructor(id, R = null) {
    this.id = id; this.R = R; this.dry = !R; this.L = new Layout(id);
    this.k = new Kit({ chunk: 120 }); this.k.dry = this.dry; this.k.lo = R ? !R.q.detail : true; this.rooms = []; this.windows = []; this.marksOn = []; this.lampsAt = [];
    this.rand = rng(hash(id)); this.dens = R ? R.q.dens : 0.5;
    this.group = new THREE.Group(); this.props = []; this.ticks = []; this.fleets = []; this.things = {}; this.layers = {}; this.hooks = []; this.need = new Set();
    this.mood = 'cold'; this.over = {}; this.shadowR = 12; this.water = null; this.refl = 0; this.cur = null; this.t = 0; this.glows = [];
  }
  setMood(m, over = {}) { this.mood = m; this.over = over; const M = { ...MOODS[m], ...over }; this.M = M; this.inside = !!M.inside; this.night = (M.night ?? 0) > 0.6 || (M.inside && M.sunK < 1.3); this.k.night = this.night; if (M.inside) this.shadowR = 9; else this.shadowR = 28; }

  // ---------------------------------------------------------------- layout shorthands
  zone(...a) { return this.L.zone(...a); }
  spot(n, x, z, y = 1.2, o = {}) { return this.L.spot(n, x, z, { y, ...o }); }
  mark(n, x, z, a, o = {}) { return this.L.spot(n, x, z, { a, y: 1.5, ...o }); }
  start(x, z, a = PI, o) { return this.mark('start', x, z, a, o); }
  // A seat: the sitter's hips go over (x,z).
  seat(n, x, z, a, chair = 'chair', o = {}) {
    if (chair) this.prop(chair, x, z, a, o.c, { y: o.y, solid: false });
    return this.mark(n, x + Math.sin(a) * 0.25, z + Math.cos(a) * 0.25, a, { pose: 'sit', y: 1.1, ...o });
  }
  cam(n, p, l, fov = 40, o = {}) { this.L.cams[n] = { p, l, fov, ...o }; }
  extra(body, x, z, a = 0, clip, o = {}) { this.L.extras.push({ body, x, z, a, clip, y: o.y ?? this.L.ground(x, z), ...o }); }
  solid(x, z, w, d, a = 0) { return this.L.solid(x, z, w, d, a); }

  // ---------------------------------------------------------------- props
  prop(name, x, z, ry = 0, c, o = {}) {
    const b = BOUNDS[name]; if (!b) throw new Error('no model ' + name);
    const s = o.s || 1, y = o.y ?? 0;
    const p = { name, x, y, z, ry, c: c ?? PAINT[name] ?? 0x808080, s, layer: this.cur, ...o };
    if ((o.solid ?? (!SOFT.has(name) && !HAND.has(name) && b[4] * s > 0.4 && !o.rx && !o.rz && !this.cur && y - this.L.ground(x, z) < 1))) {
      const cx = (b[0] + b[3]) / 2 * s, cz = (b[2] + b[5]) / 2 * s, co = Math.cos(ry), si = Math.sin(ry);
      this.L.solid(x + cx * co + cz * si, z - cx * si + cz * co, (b[3] - b[0]) * s * 0.92, (b[5] - b[2]) * s * 0.92, ry, b[4] * s);
    }
    this.props.push(p); return p;
  }
  on(name, x, y, z, ry = 0, c, o = {}) { return this.prop(name, x, z, ry, c, { ...o, y, solid: false }); }
  live(id, name, x, y, z, ry = 0, c, s = 1, o = {}) { const p = this.prop(name, x, z, ry, c, { y, s, live: true, solid: false, ...o }); this.things[id] = p; return p; }
  tick(f) { if (!this.dry) this.ticks.push(f); }
  after(f) { if (!this.dry) this.hooks.push(f); }
  add(o) { (this.cur ? this.layers[this.cur].group : this.group).add(o); return o; }
  // Geometry that appears (or vanishes) when the story says so.
  layer(name, f, o = {}) {
    const L = this.layers[name] ||= { name, k: new Kit({ chunk: 400 }), group: new THREE.Group(), on: !!o.on, hide: !!o.hide, v: o.on ? 1 : 0, ...o };
    if (o.on) (this.L.shown ||= []).push(name);
    L.k.dry = this.dry; L.k.lo = this.k.lo;
    const k0 = this.k, c0 = this.cur; this.k = L.k; this.cur = name; f(L.k); this.k = k0; this.cur = c0;
  }
  show(name, on = true, now) { const L = this.layers[name]; if (!L) return; L.on = on; if (now) L.v = on ? 1 : 0; if (L.group) L.group.visible = L.v > 0 || on; L.cb?.(on, now); }
  // How far a layer has come in, 0..1.
  lv(name) { return this.layers[name]?.v || 0; }
  style(s, age) { this.dressing = [s, age]; }
  light(x, y, z, c = 0xfff0e0, r = 8, i = 1, o = {}) { return this.k.light(x, y, z, c, r, i, { p: 10, ...o }); }

  // ---------------------------------------------------------------- architecture
  box(mat, c, x, y, z, w, h, d, o = {}) {
    this.k.box(mat, c, x, y, z, w, h, d, o);
    if (o.solid) this.L.solid(x, z, w, d, o.ry || 0, h);
  }
  // A wall from (x0,z0) to (x1,z1) with openings [{at, w, y0, y1, glass}]. `at` is measured from the start.
  wall(mat, c, x0, z0, x1, z1, h, { t = 0.2, y = 0, holes = [], solid = false, frame = 0x2a2c30, later } = {}) {
    const len = Math.hypot(x1 - x0, z1 - z0), a = Math.atan2(-(z1 - z0), x1 - x0), k = this.k;
    const seg = (s0, s1, b0, b1) => { if (s1 - s0 < 0.01 || b1 - b0 < 0.01) return; const m = (s0 + s1) / 2 / len, X = x0 + (x1 - x0) * m, Z = z0 + (z1 - z0) * m, o = { ry: a, skip: b0 > 0 ? '' : 'b' };
    if (later) later.push({ X, Z, y: y + b0, w: s1 - s0, h: b1 - b0, o }); else k.box(mat, c, X, y + b0, Z, s1 - s0, b1 - b0, t, o); if (solid && b0 < 1) this.L.solid(x0 + (x1 - x0) * m, z0 + (z1 - z0) * m, s1 - s0, t, a, h); };
    let s = 0;
    for (const o of holes.slice().sort((p, q) => p.at - q.at)) {
      const s0 = o.at - o.w / 2, s1 = o.at + o.w / 2, b0 = o.y0 ?? 0, b1 = o.y1 ?? 2.2;
      seg(s, s0, 0, h); seg(s0, s1, 0, b0); seg(s0, s1, b1, h); s = s1;
      if (o.glass !== false && b0 > 0) {
        const m = o.at / len, X = x0 + (x1 - x0) * m, Z = z0 + (z1 - z0) * m;
        if (solid) this.L.solid(X, Z, o.w, t, a, h);
        if (!this.dry) this.windows.push({ x: X, y: y + b0, z: Z, w: o.w, h: b1 - b0, a, floor: y });
        k.at(X, y, Z, a, () => {
          const f = 0.06, n = Math.max(1, Math.round(o.w / 1.6));
          for (let i = 0; i <= n; i++) k.box('satin', frame, -o.w / 2 + i * o.w / n, b0, 0, f, b1 - b0, t * 0.6);
          k.box('satin', frame, 0, b0, 0, o.w, f, t * 1.2); k.box('satin', frame, 0, b1 - f, 0, o.w, f, t * 0.6, { skip: '' });
          if (o.bar) k.box('satin', frame, 0, b0 + (b1 - b0) * o.bar, 0, o.w, f, t * 0.5, { skip: '' });
        });
      }
    }
    seg(s, len, 0, h);
  }
  // An enclosed room centred on (cx,cz). Sides: n (-z), s (+z), w (-x), e (+x).
  room(w, d, h, o = {}) {
    const { cx = 0, cz = 0, y = 0, wall = 'plaster', wc = 0xc8c8c0, floor = 'carpet', fc = 0x808080, ceil = 'ceiling', cc = 0xb0b0b0, holes = {}, open = '', trim = 0x3a3a3a, walk = true, t = 0.2 } = o;
    const x0 = cx - w / 2, x1 = cx + w / 2, z0 = cz - d / 2, z1 = cz + d / 2, k = this.k;
    if (walk) this.zone(x0, z0, x1, z1, y, y, 'z', { h, room: true });
    if (floor) { if (y === 0) k.floor(floor, fc, cx, 0, cz, w, d); else k.floor(floor, fc, cx, y, cz, w, d); }
    if (ceil) k.ceil(ceil, cc, cx, y + h, cz, w, d);
    const H = s => (holes[s] || []).map(q => ({ ...q, at: q.at + t / 2 }));
    const W = { t, y, frame: o.frame, solid: !!o.solid }, walls = {};
    const side = (s, ...ends) => { if (!open.includes(s)) this.wall(wall, wc, ...ends, h, { ...W, holes: H(s), later: this.dry || this.cur ? null : walls[s] = [] }); };
    side('n', x0 - t / 2, z0 - t / 2, x1 + t / 2, z0 - t / 2); side('s', x0 - t / 2, z1 + t / 2, x1 + t / 2, z1 + t / 2);
    side('w', x0 - t / 2, z0 - t / 2, x0 - t / 2, z1 + t / 2); side('e', x1 + t / 2, z0 - t / 2, x1 + t / 2, z1 + t / 2);
    const r = { x0, x1, z0, z1, w, d, h, y, cx, cz };
    if (!this.dry && !this.cur) this.rooms.push({ r, wall, wc, floor, fc, ceil, cc, holes, open, trim, walk, dado: o.dado, t, walls });
    if (trim !== null && !this.dry) for (const s of 'nswe') {
      if (open.includes(s)) continue;
      const len = s === 'n' || s === 's' ? w : d; let p = 0;
      const gaps = (holes[s] || []).filter(q => !q.y0).sort((a, b) => a.at - b.at).concat([{ at: len, w: 0 }]);
      for (const g of gaps) {
        const e = g.at - g.w / 2; if (e - p > 0.05) {
          const [X, Z, a] = this.side(r, s, (p + e) / 2, 0.012);
          k.box('satin', trim, X, y, Z, e - p, 0.1, 0.025, { ry: a });
          if (o.dado) { k.box('satin', o.dado, X, y + 0.95, Z, e - p, 0.06, 0.04, { ry: a, skip: '' }); if (o.dadoM) { const [X2, Z2] = this.side(r, s, (p + e) / 2, 0.006); k.panel(o.dadoM, o.dadoC ?? 0xffffff, X2, y, Z2, e - p, 0.95, a); } }
        }
        p = g.at + g.w / 2;
      }
      const [X, Z, a] = this.side(r, s, len / 2);
      this.edge(X, y, Z, len, a);
    }
    return r;
  }
  // Raises the walls of every room. Where two rooms meet, each keeps its own half of the wall between them,
  // so that neither face fights the other, and a sill closes the floor under the doorway.
  raiseWalls() {
    const IN = { n: [0, 1], s: [0, -1], w: [1, 0], e: [-1, 0] }, half = new Set();
    const meet = (A, B, sa, sb, gapAB, over) => {
      if (Math.abs(gapAB - A.t) > 0.02 || over <= 0 || !A.walls[sa] || !B.walls[sb]) return;
      half.add(A.walls[sa]); half.add(B.walls[sb]);
      for (const g of A.holes[sa] || []) if (!g.y0 && A.floor) {
        const [x, z] = this.side(A.r, sa, g.at, -A.t / 2), ew = sa === 'e' || sa === 'w';
        this.k.floor(A.floor, A.fc, x, A.r.y, z, ew ? A.t : g.w, ew ? g.w : A.t);
      }
    };
    for (const A of this.rooms) for (const B of this.rooms) if (A !== B && Math.abs(A.r.y - B.r.y) < 0.05) {
      meet(A, B, 'e', 'w', B.r.x0 - A.r.x1, Math.min(A.r.z1, B.r.z1) - Math.max(A.r.z0, B.r.z0));
      meet(A, B, 's', 'n', B.r.z0 - A.r.z1, Math.min(A.r.x1, B.r.x1) - Math.max(A.r.x0, B.r.x0));
    }
    for (const R of this.rooms) for (const s in R.walls) {
      const q = half.has(R.walls[s]) ? R.t / 2 : R.t, off = (R.t - q) / 2;
      for (const b of R.walls[s]) this.k.box(R.wall, R.wc, b.X + IN[s][0] * off, b.y, b.Z + IN[s][1] * off, b.w, b.h, q, b.o);
      R.walls[s].length = 0;
    }
  }
  // Point on the inside of a room wall, `at` metres along it, facing inward.
  side(r, s, at, off = 0) {
    return s === 'n' ? [r.x0 + at, r.z0 + off, 0] : s === 's' ? [r.x0 + at, r.z1 - off, PI] : s === 'w' ? [r.x0 + off, r.z0 + at, PI / 2] : [r.x1 - off, r.z0 + at, -PI / 2];
  }
  // Soft contact shadow where wall meets floor.
  edge(x, y, z, len, a, wdt = 0.7) {
    if (this.dry) return;
    const key = this.decalKey('edge'); this.k.push(x, y + 0.006, z, a); this.k.quiet = true;
    this.k.quad(key, 0xffffff, [-len / 2, 0, wdt], [len / 2, 0, wdt], [len / 2, 0, 0], [-len / 2, 0, 0], [0, 0, 1, 0, 1, 1, 0, 1]);
    this.k.quad(key, 0x888888, [-len / 2, 0, 0.004], [len / 2, 0, 0.004], [len / 2, wdt * 0.8, 0.004], [-len / 2, wdt * 0.8, 0.004], [0, 1, 1, 1, 1, 0, 0, 0]);
    this.k.pop(); this.k.quiet = false;
  }
  decalKey(kind, v = 0) { const key = `d:${kind}:${v}`; this.k.custom[key] ||= decalMat(kind, v); return key; }
  // Picture on a wall. (x,y,z) is its centre.
  pic(kind, x, y, z, w, a = 0, { h = w / aspect(kind), frame = null, v = 0, c = 0xffffff } = {}) {
    if (this.dry) return;
    const key = this.decalKey(kind, v); this.k.push(x, y, z, a);
    if (frame !== null) this.k.box('satin', frame, 0, -h / 2 - 0.04, 0.015, w + 0.08, h + 0.08, 0.03, { skip: '' });
    const o = frame !== null ? 0.034 : 0.012;
    this.k.quad(key, c, [-w / 2, -h / 2, o], [w / 2, -h / 2, o], [w / 2, h / 2, o], [-w / 2, h / 2, o], [0, 0, 1, 0, 1, 1, 0, 1]);
    this.k.pop();
  }
  wallPic(r, s, at, y, kind, w, o) { const [x, z, a] = this.side(r, s, at); this.pic(kind, x, r.y + y, z, w, a, o); }
  flat(kind, x, y, z, w, d = w / aspect(kind), a = 0, v = 0) {
    if (this.dry) return;
    const key = this.decalKey(kind, v); this.k.push(x, y + 0.008, z, a);
    this.k.quad(key, 0xffffff, [-w / 2, 0, d / 2], [w / 2, 0, d / 2], [w / 2, 0, -d / 2], [-w / 2, 0, -d / 2], [0, 0, 1, 0, 1, 1, 0, 1]); this.k.pop();
  }
  plate(text, x, y, z, w, a = 0, o = {}) {
    if (this.dry) return;
    const wide = o.wide || 3, h = w / wide, key = `p:${text}:${o.bg}:${o.fg}:${o.glow}:${wide}`;
    this.k.custom[key] ||= plateMat(text, o); this.k.push(x, y, z, a);
    this.k.quad(key, 0xffffff, [-w / 2, -h / 2, 0.015], [w / 2, -h / 2, 0.015], [w / 2, h / 2, 0.015], [-w / 2, h / 2, 0.015], [0, 0, 1, 0, 1, 1, 0, 1]); this.k.pop();
  }
  wallPlate(r, s, at, y, text, w = 0.6, o) { const [x, z, a] = this.side(r, s, at); this.plate(text, x, r.y + y, z, w, a, o); }
  // Furniture against a wall.
  against(r, s, at, name, c, gap = 0.03, o) { const b = BOUNDS[name], [x, z, a] = this.side(r, s, at, -b[2] * (o?.s || 1) + gap); return this.prop(name, x, z, a, c, { y: r.y, ...o }); }
  door(r, s, at, c, label) {
    const [x, z, a] = this.side(r, s, at, 0.02); this.prop('door', x, z, a, c, { y: r.y });
    if (label) { const [X, Z] = this.side(r, s, at, 0.05); this.plate(label, X, r.y + 1.65, Z, 0.4, a); }
    const [X, Z] = this.side(r, s, at, 0.6); return { x: X, z: Z, a };
  }
  lamp(x, y, z, c = 0xfff0e0, { w = 1.2, d = 0.3, r = 7, i = 1, p = 9, gain = 3, ...o } = {}) {
    this.lampsAt.push({ x, y, z, w, d, c });
    this.k.box('satin', 0x555555, x, y - 0.04, z, w + 0.06, 0.04, d + 0.06, { skip: 't' });
    this.k.box(gain, c, x, y - 0.05, z, w, 0.012, d, { skip: 't' });
    return this.light(x, y - 0.5, z, c, r, i, { p, ...o });
  }
  lamps(r, nx, nz, c, o = {}) { for (let i = 0; i < nx; i++) for (let j = 0; j < nz; j++) this.lamp(r.x0 + (i + 0.5) * r.w / nx, r.y + r.h, r.z0 + (j + 0.5) * r.d / nz, c, { r: Math.max(r.w / nx, r.d / nz) * 1.3 + 2, ...o, ...(o.each?.(i, j) || {}) }); }
  bulb(x, y, z, c = 0xffc080, { drop = 0.6, r = 6, i = 1, p = 8, ...o } = {}) {
    this.k.rod('matte', 0x111111, [x, y, z], [x, y - drop, z], 0.008, 3);
    this.k.cyl('satin', 0x2a302a, x, y - drop - 0.12, z, 0.2, 0.14, { r2: 0.05, n: 12, open: true });
    this.k.ball(5, c, x, y - drop - 0.13, z, 0.05);
    return this.light(x, y - drop - 0.4, z, c, r, i, { p, ...o });
  }
  // A pool of daylight under a window.
  daylight(x, y, z, c = 0xd8e8ff, r = 7, i = 1) { return this.light(x, y, z, c, r, i, { p: 8 }); }
  stairs(mat, c, x, z0, z1, w, y0, y1, { axis = 'z', walk = true, h = 3 } = {}) {
    const n = Math.max(2, Math.round(Math.abs(y1 - y0) / 0.18)), lo = Math.min(y0, y1);
    for (let i = 0; i < n; i++) {
      const t = (i + 0.5) / n, top = y0 + (y1 - y0) * ((i + (y1 > y0 ? 1 : 0)) / n), m = z0 + (z1 - z0) * t, d = Math.abs(z1 - z0) / n;
      if (axis === 'z') this.k.box(mat, c, x, lo - 0.2, m, w, top - lo + 0.2, d, { skip: 'b', deck: true }); else this.k.box(mat, c, m, lo - 0.2, x, d, top - lo + 0.2, w, { skip: 'b', deck: true });
    }
    if (!walk) return;
    const flip = z1 < z0, a = flip ? y1 : y0, b = flip ? y0 : y1;
    if (axis === 'z') this.zone(x - w / 2, z0, x + w / 2, z1, a, b, 'z', { h }); else this.zone(z0, x - w / 2, z1, x + w / 2, a, b, 'x', { h });
  }
  pipes(x0, y, z0, x1, z1, n = 3) {
    const len = Math.hypot(x1 - x0, z1 - z0), nx = -(z1 - z0) / len, nz = (x1 - x0) / len;
    const ux = (x1 - x0) / len, uz = (z1 - z0) / len, fine = !this.dry && !this.k.lo;
    for (let i = 0; i < n; i++) {
      const o = i * 0.22, r = [0.07, 0.04, 0.05, 0.03][i % 4], X = x0 + nx * o, Z = z0 + nz * o, Y = y - i * 0.03;
      this.k.rod(i % 2 ? 'metal' : 'satin', [0x8a8a88, 0xb0b0b0, 0x7a3a2a, 0x3a5a7a][i % 4], [X, Y, Z], [x1 + nx * o, Y, z1 + nz * o], r, 8);
      // collars where the lengths join
      if (fine) for (let s = 1 + i * 0.7; s < len - 0.5; s += 3.2) this.k.rod('metal', 0x6a6a68, [X + ux * s, Y, Z + uz * s], [X + ux * (s + 0.06), Y, Z + uz * (s + 0.06)], r * 1.3, 8);
    }
    if (fine) for (let s = 0.6; s < len; s += 2.4) {
      const m = (n - 1) * 0.11, X = x0 + ux * s + nx * m, Z = z0 + uz * s + nz * m;
      this.k.box('metal', 0x555555, X, y - 0.16, Z, n * 0.22 + 0.1, 0.03, 0.04, { ry: Math.atan2(-nz, nx), skip: '' });
      for (const q of [-1, 1]) this.k.rod('metal', 0x555555, [X + nx * q * (m + 0.12), y - 0.15, Z + nz * q * (m + 0.12)], [X + nx * q * (m + 0.12), y + 0.4, Z + nz * q * (m + 0.12)], 0.008, 4);
    }
  }
  scatter(n, x0, z0, x1, z1, f) { const m = Math.round(n * (this.dry ? 1 : this.dens)); for (let i = 0; i < m; i++) f(this.rand.range(x0, x1), this.rand.range(z0, z1), i); }
  // Loose paper on the floor.
  litter(n, x0, z0, x1, z1, y = 0) { if (this.dry) return; const R = rng(n * 7 + 1); for (let i = 0; i < n * this.dens; i++) { const x = R.range(x0, x1), z = R.range(z0, z1); this.k.box('matte', R.pick([0xd8d4c8, 0xc8c0a8, 0xc0a870]), x, y + 0.004 + i * 0.0002, z, 0.21, 0.003, 0.29, { ry: R() * 6, skip: 'bfklr' }); } }
  clutter(x, y, z, n = 3, w = 1) { const R = this.rand; for (let i = 0; i < n; i++) this.on(R.pick(['papers', 'folder', 'folder', 'mug', 'notebook']), x + R.range(-w, w) / 2, y + 0.002, z + R.range(-0.2, 0.2), R() * 6, undefined, {}); }
  workstation(x, z, a = 0, { screen = 'monitor', chair = true, c } = {}) {
    this.prop('desk', x, z, a);
    const f = (dx, dz) => [x + dx * Math.cos(a) + dz * Math.sin(a), z - dx * Math.sin(a) + dz * Math.cos(a)];
    if (screen) { const [X, Z] = f(-0.1, -0.15); this.on(screen, X, 0.76, Z, a); }
    const [X, Z] = f(0.5, 0.05); this.on(this.rand.pick(['papers', 'folder', 'mug']), X, 0.76, Z, a + this.rand());
    if (chair) { const [cx, cz] = f(-0.1, 0.75); this.prop('officechair', cx, cz, a + PI + this.rand.range(-0.5, 0.5), c); }
  }

  // ---------------------------------------------------------------- finishing
  async finish(more = []) {
    const kits = [this.k, ...Object.values(this.layers).map(l => l.k)];
    const T = tier();
    for (const k of kits) { k.bevel = T.wear > 1 ? 2 : T.wear ? 1 : 0; k.carve = T.carve ? Math.max(0.012, T.least) : 0; k.unit = this.L.scale; }
    if (!T.wear) for (const k of kits) for (const s of k.boxes) s.o = { ...s.o, flat: true };
    // in daylit rooms the walls keep the sun out, so that it falls through the windows
    this.sunlit = (this.mood === 'office' || this.inside && this.sunIn) && this.windows.length > 0 && this.rooms.length > 0 && (this.R.q.look || 0) >= 2;
    if (this.k.ext) await settle(this);
    dress(this);
    await Promise.all([loadSurfs(kits.flatMap(k => [...k.need])), loadModels([...this.props.map(p => p.name), ...this.need, ...more]), loadEnv(envFor(this.mood, this.over)), loadDecals()]);
    const R = this.R;
    R.setMood(this.mood, this.sunlit ? { ...this.over, sunK: this.M.sunK * (this.M.cloud > 0.6 ? 1.6 : 2.6), amb: this.M.amb * 1.3, env: this.M.env * 1.3 } : this.over);
    if (this.sunlit) for (const { r, t } of this.rooms) this.k.box('concrete', 0x777777, r.cx, r.y + r.h + 0.02, r.cz, r.w + t * 2, 0.3, r.d + t * 2, { skip: '', sharp: true });
    const shadow = this.castShadow ?? (!this.inside || this.sunlit);
    this.k.build(this.group, { shadow });
    if (this.sunlit) {
      const r = this.rooms[0].r; this.shadowR = Math.min(18, Math.max(r.w, r.d) * 0.6 + 2); R.anchor = new THREE.Vector3(r.cx, r.y, r.cz);
      for (const m of this.group.children) if (m.name === 'leaf' || m.name === 'bark' || m.name === 'grass') m.castShadow = false;
    } else R.anchor = null;
    for (const l of Object.values(this.layers)) { l.k.build(l.group, { shadow: false }); l.group.visible = l.on; this.group.add(l.group); }
    const by = {};
    for (const p of this.props) {
      const parent = p.layer ? this.layers[p.layer].group : this.group;
      if (p.live) { const o = p.obj = model(p.name, p.c, { own: !!p.own, shadow: p.shadow ?? true }); o.position.set(p.x, p.y, p.z); o.rotation.set(p.rx || 0, p.ry, p.rz || 0, 'YXZ'); o.scale.setScalar(p.s); parent.add(o); }
      else (by[p.name + '|' + (p.layer || '')] ||= []).push(p);
    }
    for (const list of Object.values(by)) {
      const n = list[0].name, f = new Fleet(n, list.length, { shadow: list[0].shadow ?? (MODELS[n].size[1] * list[0].s < 80 && MODELS[n].size[1] > 0.05) });
      for (const p of list) f.add(p.x, p.y, p.z, p.ry, p.c, p.s, p.rx || 0, p.rz || 0, p.glow ?? 1);
      f.end(); f.mesh.computeBoundingSphere(); f.mesh.frustumCulled = true;
      (list[0].layer ? this.layers[list[0].layer].group : this.group).add(f.mesh); this.fleets.push(f);
    }
    let b = [Infinity, Infinity, -Infinity, -Infinity];
    for (const q of this.L.zones) b = [Math.min(b[0], q.x0 - 8), Math.min(b[1], q.z0 - 8), Math.max(b[2], q.x1 + 8), Math.max(b[3], q.z1 + 8)];
    for (const l of this.k.lights) b = [Math.min(b[0], l.x - l.r), Math.min(b[1], l.z - l.r), Math.max(b[2], l.x + l.r), Math.max(b[3], l.z + l.r)];
    if (!isFinite(b[0])) b = [-10, -10, 10, 10];
    U.uFieldY.value = this.fieldY || 0;
    R.bakeField(this.k.lights, ...b);
    lightSet(this, R);
    if (this.water) this.sea = this.add(makeWater(R, this.water));
    R.water = !!this.water; R.reflY = this.water ? this.water.y || 0 : this.refl; R.shadowR = this.shadowR;
    for (const h of this.hooks) h();
    R.scene.add(this.group);
    return this;
  }
  update(dt, cam, fx, g) {
    this.t += dt;
    if (this.sea) this.sea.userData.follow(cam);
    for (const l of Object.values(this.layers)) {
      const tgt = l.on ? 1 : 0; if (l.v !== tgt) l.v = l.on ? Math.min(1, l.v + dt * (l.rate || 1.2)) : Math.max(0, l.v - dt * 2);
      l.group.visible = l.v > 0.01; l.anim?.(l.v, l.group);
    }
    for (const f of this.ticks) f(dt, this.t, cam, fx, g);
  }
  dispose() {
    for (const f of this.fleets) { f.mesh.removeFromParent(); f.dispose(); }
    disposeTree(this.group);
  }
}
