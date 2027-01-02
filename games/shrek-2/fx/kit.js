// Building blocks shared by the effect recipes.
import { FACE, STRETCH, FLAT, UPRIGHT, TUMBLE, AXIS, GLOW, SMOKE, FIRE, SOLID, BUBBLE, MARK, TONGUE, VEIL, DUST, CELL } from './sprites.js';
import { BEAM, WISP, BLADE, STREAM, BOLT, CONE, GLITTER } from './ribbons.js';
import * as M from './util.js';
import { FX_TUNE as T } from './tuning.js';

export { FACE, STRETCH, FLAT, UPRIGHT, TUMBLE, AXIS, GLOW, SMOKE, FIRE, SOLID, BUBBLE, MARK, TONGUE, VEIL, DUST, CELL as C, BEAM, WISP, BLADE, STREAM, BOLT, CONE, GLITTER, T };
export * from './util.js';
const { TAU, clamp, lerp, add, mul, mix, sub, norm, len, basis, color, pale, vivid, hue, palette } = M;

export const UP = [0, 1, 0];
export const MAGIC = color('#ff8ae0');
export const GOLD = color('#ffc850');
export const PARTY = palette(['#ff4a6a', '#ffc83a', '#4ad0ff', '#7ae05a', '#c070ff', '#ff8a3a']);

// Three related tints around a magic colour.
export function tints(c) { const v = vivid(c, 1.35); return [v, vivid(hue(v, 0.07), 1.3), vivid(hue(v, -0.08), 1.3), pale(v, 0.4)]; }

export class Kit {
  constructor(fx) { this.fx = fx; this.r = fx.rand; }
  get S() { return this.fx.sprites; }
  get B() { return this.fx.ribbons; }
  get cam() { return this.fx.camPos; }
  get low() { return this.fx.level === 0; }

  // How many particles to spend.
  n(count) {
    const load = this.S.load, k = this.fx.density * (load > 0.5 ? lerp(1, T.minBudget, clamp((load - 0.5) / 0.3)) : 1);
    const v = count * k; return Math.max(count >= 1 ? 1 : 0, Math.floor(v + this.r()));
  }
  // Steady emission: how many to release this frame at `rate` per second.
  rate(st, rate, dt, key = 'acc') { st[key] = (st[key] || 0) + rate * this.fx.density * dt; const n = Math.floor(st[key]); st[key] -= n; return Math.min(n, 200); }

  ground(p) { return this.fx.ground(p[0], p[1], p[2]); }
  // Half the height of the view at a point, in metres.
  room(p) { return Math.max(0.05, len(sub(this.cam, p)) * this.fx.U.uCam.value.w); }
  // Grows small things seen from far off, so they still read.
  legible(p, s = 1, max = 2.5) { return clamp((this.room(p) / (2.2 * s)) ** 0.6, 1, max); }
  toCam(p) { return norm(sub(this.cam, p), [0, 0, 1]); }
  // Horizontal right and forward as seen from the camera.
  view(p) { const d = this.toCam(p), f = norm([d[0], 0, d[2]], [0, 0, 1]); return { f, r: [f[2], 0, -f[0]], d }; }

  // ------------------------------------------------------------ single sprites
  glow(p, c, size, life, o = {}) {
    const s = this.S.emit(o.cell ?? CELL.glow, life).at(p).col(c, o.gain ?? 1.5).size(size, o.to ?? size, o.grow ?? 2);
    s.a = o.a ?? 1; s.fin = o.fin ?? 0.08; s.fout = o.fout ?? 0.7; s.k = o.k ?? 0.6; s.add = o.add ?? 1; s.push = o.push ?? size * 0.3; s.soft = o.soft ?? 0;
    if (o.end) s.to(o.end, o.gain ?? 1.5);
    if (o.delay) s.age = -o.delay;
    return s;
  }
  // A brief burst of light, held back by the flash limit.
  flash(p, c, size, life = 0.25, gain = 2.5, o = {}) {
    const k = this.fx.flashK(size);
    return this.glow(p, c, size * 0.7, life, { to: size, gain: gain * (0.4 + 0.6 * k), a: 0.35 + 0.65 * k, fin: 0.02, fout: 0.9, cell: CELL.halo, ...o });
  }
  glint(p, c, size, life = 0.5, o = {}) {
    const s = this.glow(p, c, size, life, { cell: o.cell ?? CELL.glint, to: size * 0.2, gain: o.gain ?? 2.2, fin: 0.15, fout: 0.5, k: 1, grow: 0, ...o });
    s.pop = Math.min(0.12, life * 0.3); s.rot = o.rot ?? this.r.sym(0.4); s.spin = o.spin ?? this.r.sym(1.5); s.push = o.push ?? 0.1;
    return s;
  }
  spark(p, v, c, size, life, o = {}) {
    size *= 1.5;
    const s = this.S.emit(o.cell ?? CELL.streak, life).at(p).vel(v).col(c, o.gain ?? 2.5).size(size, size * (o.end ?? 0.3));
    s.mode = STRETCH; s.str = o.str ?? 0.05; s.grav = o.grav ?? 6; s.drag = o.drag ?? 2; s.fin = 0; s.fout = 0.5; s.k = 1; s.add = o.add ?? 1;
    if (o.to) s.to(o.to, o.gain ?? 2.5);
    if (o.floor !== undefined) { s.floor = o.floor; s.bounce = 0.4; }
    if (o.delay) s.age = -o.delay;
    return s;
  }
  mote(p, v, c, size, life, o = {}) {
    // the bright part of these cells fills only the middle
    size *= o.cell === undefined || o.cell === CELL.mote ? 1.7 : o.cell === CELL.glint ? 1.3 : 1;
    const s = this.S.emit(o.cell ?? CELL.mote, life).at(p).vel(v).col(c, o.gain ?? 2.4).size(size, size * (o.end ?? 0.4));
    s.drag = o.drag ?? 1.5; s.grav = o.grav ?? 0; s.fin = o.fin ?? 0.1; s.fout = o.fout ?? 0.5; s.k = 0.8; s.twinkle = o.twinkle ?? 0; s.turb = o.turb ?? 0; s.add = o.add ?? 1;
    if (o.to) s.to(o.to, o.gain ?? 2.2);
    if (o.delay) s.age = -o.delay;
    return s;
  }
  puff(p, v, c, size, life, o = {}) {
    size *= 1.3;
    const r = this.r, s = this.S.emit(o.cell ?? (o.dust ? CELL.dust0 + r.int(0, 1) : CELL.smoke0 + r.int(0, 3)), life).at(p).vel(v).col(c, o.gain ?? 1).size(size * (o.from ?? 0.45), size, 2);
    s.style = SMOKE; s.lit = o.lit ?? 1; s.add = o.add ?? 0; s.a = Math.min(1, (o.a ?? 0.6) * 1.25); s.k = o.k ?? 0.55;
    s.fin = o.fin ?? 0.12; s.fout = o.fout ?? 0.6; s.rot = r() * TAU; s.spin = r.sym(o.spin ?? 0.6); s.flip = r() < 0.5 ? 1 : 0;
    s.drag = o.drag ?? 2.5; s.grav = o.grav ?? -0.3; s.soft = o.soft ?? size * 0.4; s.wind = o.wind ?? 0.3; s.turb = o.turb ?? 0; s.push = o.push ?? 0;
    if (o.to) s.to(o.to, o.gain ?? 1);
    if (o.delay) s.age = -o.delay;
    return s;
  }
  flame(p, v, c, size, life, o = {}) {
    size *= 1.25;
    const r = this.r, s = this.S.emit(o.cell ?? CELL.fireball, life).at(p).vel(v).col(c, o.gain ?? 2.2).size(size * (o.from ?? 0.6), size, 2);
    s.style = FIRE; s.add = o.add ?? 0.55; s.a = o.a ?? 0.9; s.k = o.k ?? 0.6; s.fin = o.fin ?? 0.08; s.fout = o.fout ?? 0.4;
    s.rot = r() * TAU; s.spin = r.sym(1.5); s.flip = r() < 0.5 ? 1 : 0; s.drag = o.drag ?? 2; s.grav = o.grav ?? -2; s.soft = size * 0.4; s.push = o.push ?? 0;
    if (o.to) s.to(o.to, o.gain ?? 2.2);
    if (o.delay) s.age = -o.delay;
    return s;
  }
  // A solid cartoon shape.
  shape(cell, p, v, c, size, life, o = {}) {
    const s = this.S.emit(cell, life).at(p).vel(v).col(c, o.gain ?? 1).size(size, o.to ?? size, o.grow ?? 1);
    s.style = SOLID; s.lit = o.lit ?? 0.6; s.add = o.add ?? 0; s.a = o.a ?? 1; s.k = o.k ?? 0.5; s.fin = o.fin ?? 0.05; s.fout = o.fout ?? 0.3;
    s.grav = o.grav ?? 0; s.drag = o.drag ?? 0; s.rot = o.rot ?? 0; s.spin = o.spin ?? 0; s.pop = o.pop ?? 0; s.push = o.push ?? 0;
    if (o.tumble) { s.mode = TUMBLE; s.ax = this.r() * TAU; s.flut = o.tumble * this.r.range(0.7, 1.3); s.str = o.sway ?? 0.5; s.rot = this.r() * TAU; s.spin = this.r.sym(3); }
    if (o.floor !== undefined) { s.floor = o.floor; s.bounce = o.bounce ?? 0.3; s.land = o.land ?? 0; }
    if (o.delay) s.age = -o.delay;
    if (o.aspect) s.aspect = o.aspect;
    if (o.turb) s.turb = o.turb;
    if (o.end) s.to(o.end, o.gain ?? 1);
    return s;
  }
  drop(p, v, c, size, life, o = {}) {
    const s = this.shape(o.cell ?? CELL.drop, p, v, c, size, life, { lit: 0.8, k: 0.8, grav: 9.8, drag: 0.3, fin: 0, fout: 0.2, land: 1, to: size * 0.7, ...o });
    s.mode = STRETCH; s.str = o.str ?? 0.025; if (s.cell === CELL.drop) s.flip = 2; return s;
  }
  bubble(p, v, c, size, life, o = {}) {
    const s = this.S.emit(CELL.bubble, life).at(p).vel(v).col(c, o.gain ?? 1.1).size(size, size * 1.1);
    s.style = BUBBLE; s.lit = 0.35; s.add = 0.6; s.a = o.a ?? 0.9; s.fin = 0.05; s.fout = 0.06; s.pop = 0.25; s.drag = o.drag ?? 1.5; s.grav = o.grav ?? -0.4; s.turb = o.turb ?? 0.3;
    if (o.delay) s.age = -o.delay;
    if (o.pop !== false && this.r() < (o.pops ?? 0.35)) s.onEnd = q => this.ring([q.x, q.y, q.z], pale(c, 0.5), size * 0.9, size * 1.5, 0.15, { a: 0.6, gain: 1.2, push: 0 });
    return s;
  }
  // Expanding ring. n: facing normal, or null to face the camera.
  ring(p, c, r0, r1, life, o = {}) {
    const s = this.S.emit(o.cell ?? CELL.ring, life).at(p).col(c, o.gain ?? 1.6).size(r0, r1, o.grow ?? 3);
    s.a = Math.min(1, (o.a ?? 1) * (o.cell === CELL.shock ? (o.n ? 0.7 : 0.4) : o.style === undefined && !o.lit ? 0.75 : 1)); s.fin = o.fin ?? 0.05; s.fout = o.fout ?? 0.7; s.add = o.add ?? 1; s.lit = o.lit ?? 0; s.k = o.k ?? 0.5; s.rot = o.rot ?? this.r() * TAU; s.spin = o.spin ?? 0;
    if (o.n) { s.mode = FLAT; s.axis(o.n); } else s.push = o.push ?? 0.2;
    if (o.style !== undefined) s.style = o.style;
    if (o.v) s.vel(o.v);
    if (o.delay) s.age = -o.delay;
    if (o.end) s.to(o.end, o.gain ?? 1.6);
    return s;
  }
  mark(cell, p, c, size, life = T.markSec, o = {}) {
    const g = o.y ?? this.ground(p);
    const s = this.S.emit(cell, life).at(o.n ? add(p, o.n, 0.03) : [p[0], g + 0.03 + this.r() * 0.02 + size * 0.01, p[2]]).col(c, o.gain ?? 1).size(size * (o.from ?? 0.5), size, o.grow ?? 4);
    s.mode = FLAT; s.style = MARK; s.axis(o.n || UP); s.lit = o.lit ?? 1; s.add = o.add ?? 0; s.a = o.a ?? 0.7; s.k = o.k ?? 0.2; s.fin = 0.02; s.fout = o.fout ?? 0.4; s.rot = o.rot ?? this.r() * TAU; if (o.end) s.to(o.end, o.gain ?? 1);
    return s;
  }
  // Immediate sprite for this frame.
  now(cell, p, c, size, a = 1, o = {}) {
    const s = this.S.draw(cell).at(p).col(c, o.gain ?? 1.5).size(size);
    s.a = a; s.k = o.k ?? 0.6; s.add = o.add ?? 1; s.lit = o.lit ?? 0; s.style = o.style ?? GLOW; s.rot = o.rot ?? 0; s.push = o.push ?? 0; s.soft = o.soft ?? 0;
    s.age = o.t ?? 0; s.seed = o.seed ?? 0; s.aspect = o.aspect ?? 1; s.flip = o.flip ?? 0;
    if (o.n) { s.mode = FLAT; s.axis(o.n); } else if (o.axis) { s.mode = AXIS; s.axis(o.axis); } else if (o.upright !== undefined) { s.mode = UPRIGHT; s.str = o.upright; }
    return s;
  }

  // ------------------------------------------------------------ groups
  // Glitter thrown outward.
  glitter(p, tints_, count, speed, o = {}) {
    const r = this.r, n = this.n(count), size = o.size ?? 0.05;
    for (let i = 0; i < n; i++) {
      const d = o.dir ? r.cone(o.dir, o.spread ?? 0.6) : r.dir(), c = r.pick(tints_), at = o.rad ? add(p, r.dir(), o.rad * r()) : p;
      const star = r() < (o.stars ?? 0.25);
      const s = this.mote(at, mul(d, speed * r.range(0.3, 1)), c, size * r.range(0.6, 1.4) * (star ? 2.2 : 1), (o.life ?? 1) * r.range(0.6, 1.3),
        { cell: star ? CELL.glint : CELL.mote, drag: o.drag ?? 3, grav: o.grav ?? 0.6, twinkle: r.range(8, 18), gain: o.gain ?? 2.4, delay: o.delay, turb: o.turb ?? 0 });
      if (star) { s.rot = r() * TAU; s.spin = r.sym(3); }
      if (o.stagger) s.age -= r() * o.stagger;
      o.each?.(s);
    }
    // clusters fill in the fine dust between the sparks
    const reach = speed / (o.drag ?? 3);
    for (let i = 0, m = count >= 12 ? Math.max(1, Math.round(n / 12)) : 0; i < m; i++) {
      const d = o.dir ? r.cone(o.dir, o.spread ?? 0.6) : r.dir();
      const s = this.dust(add(p, d, (o.rad || 0) * 0.7), mul(d, speed * 0.5), r.pick(tints_), Math.max(size * 6, reach * 0.45), (o.life ?? 1) * r.range(0.7, 1.1), { drag: o.drag ?? 3, grav: o.grav ?? 0.6, delay: (o.delay || 0) + (o.stagger ? r() * o.stagger : 0) });
      o.each?.(s);
    }
  }
  // One cluster of fine glitter.
  dust(p, v, c, size, life, o = {}) {
    const s = this.S.emit(CELL.glitter, life).at(p).vel(v).col(c, o.gain ?? 3.2).size(size * 0.6, size * 1.2, 2);
    s.drag = o.drag ?? 2; s.grav = o.grav ?? 0.3; s.fin = 0.1; s.fout = 0.6; s.k = 1; s.a = o.a ?? 0.9; s.rot = this.r() * TAU; s.spin = this.r.sym(1); s.twinkle = o.twinkle ?? 9; s.flip = this.r() < 0.5 ? 1 : 0;
    // drawn speck by speck where there is time for it, so it stays crisp up close
    if (!this.low) { s.style = DUST; s.k = o.fine ?? 0.4; s.twinkle = 0; s.spin *= 0.4; s.col(c, (o.gain ?? 3.2) * 0.9); s.push = o.push ?? 0; }
    if (o.delay) s.age = -o.delay;
    return s;
  }
  cloud(p, c, count, size, speed, o = {}) {
    const r = this.r, n = this.n(count);
    for (let i = 0; i < n; i++) {
      let d = o.dir ? r.cone(o.dir, o.spread ?? 0.7) : r.dir();
      if (o.flat) d = norm([d[0], Math.abs(d[1]) * o.flat, d[2]]);
      const at = add(p, d, (o.rad ?? size * 0.3) * r());
      const s = this.puff(at, mul(d, speed * r.range(0.4, 1)), Array.isArray(c[0]) ? r.pick(c) : c, size * r.range(0.7, 1.25), (o.life ?? 1.2) * r.range(0.7, 1.3), o);
      if (o.stagger) s.age -= r() * o.stagger;
    }
  }
  // Ring of dust rolling outward over the ground.
  dustRing(p, c, count, rad, size, o = {}) {
    const r = this.r, n = this.n(count), life = o.life ?? 0.9, drag = o.drag ?? 3;
    for (let i = 0; i < n; i++) {
      const a = (i + r()) / n * TAU, d = [Math.cos(a), 0, Math.sin(a)], sp = rad * drag * r.range(0.7, 1.1);
      this.puff(add([p[0], p[1] + size * 0.45, p[2]], d, (o.r0 ?? rad * 0.15)), [d[0] * sp, r.range(0.2, 1) * size * (o.lift ?? 1.5), d[2] * sp], c, size * r.range(0.7, 1.2), life * r.range(0.7, 1.3), { dust: true, drag, grav: -0.2, a: 0.45, ...o });
    }
  }
  bits(cell, p, cols, count, speed, size, o = {}) {
    const r = this.r, n = this.n(count), floor = o.floor ?? this.ground(p);
    for (let i = 0; i < n; i++) {
      const d = r.cone(o.dir || UP, o.spread ?? 1.3), at = o.rad ? add(p, r.dir(), o.rad * r()) : p;
      const cl = typeof cell === 'number' ? cell : r.pick(cell);
      const s = this.shape(cl, at, mul(d, speed * r.range(0.4, 1.1)), r.pick(cols), size * 1.5 * r.range(0.6, 1.3), (o.life ?? 1.4) * r.range(0.7, 1.3),
        { grav: 9, drag: 0.5, rot: r() * TAU, spin: r.sym(10), lit: 0.85, ...o, floor: floor + 0.01 });
      if (o.stagger) s.age -= r() * o.stagger;
    }
  }
  // Things that flutter down.
  flutter(cell, p, cols, count, speed, size, o = {}) {
    this.bits(cell, p, cols, count, speed, size, { grav: 1.6, drag: 2.6, tumble: 7, sway: 0.6, life: 2.6, land: 2, spread: 1.6, lit: 0.7, ...o });
  }
  spray(p, c, count, speed, size, o = {}) {
    const r = this.r, n = this.n(count), floor = o.floor ?? this.ground(p);
    for (let i = 0; i < n; i++) {
      const d = r.cone(o.dir || UP, o.spread ?? 0.8);
      const s = this.drop(o.rad ? add(p, r.dir(), o.rad * r()) : p, mul(d, speed * r.range(0.4, 1.1)), Array.isArray(c[0]) ? r.pick(c) : c, size * 1.25 * r.range(0.5, 1.4), (o.life ?? 1.2) * r.range(0.7, 1.2), { ...o, floor });
      if (o.stagger) s.age -= r() * o.stagger;
    }
  }
  sparks(p, c, count, speed, o = {}) {
    const r = this.r, n = this.n(count);
    for (let i = 0; i < n; i++) this.spark(p, mul(o.dir ? r.cone(o.dir, o.spread ?? 0.8) : r.dir(), speed * r.range(0.4, 1.2)), c, (o.size ?? 0.025) * r.range(0.7, 1.3), (o.life ?? 0.5) * r.range(0.5, 1.3), o);
  }

  // ------------------------------------------------------------ over time
  // run(dur, (t, dt, u, st) => {}, o) keeps an effect alive. Return false to end early.
  run(dur, fn, o) { return this.fx.run(dur, fn, o); }
  after(sec, fn) { return this.fx.run(sec, null, { end: fn }); }
  // Solid tumbling pieces.
  chunks(kind, p, cols, count, speed, size, o = {}) {
    const r = this.r, n = Math.min(this.n(count), 40), K = this.fx.chunks;
    for (let i = 0; i < n; i++) {
      const d = r.cone(o.dir || UP, o.spread ?? 1.1), k = size * r.range(0.5, 1.4);
      const at = o.box ? [p[0] + r.sym(o.box[0] / 2), p[1] + r.sym(o.box[1] / 2), p[2] + r.sym(o.box[2] / 2)] : o.rad ? add(p, r.dir(), o.rad * r()) : p;
      const ext = kind === 'plank' ? [k * 2.4, k * 0.22, k * 0.6] : kind === 'shard' ? [k * 1.2, k * 1.2, k * 0.12] : [k, k * r.range(0.6, 1), k * r.range(0.7, 1.1)];
      K.add(kind, at, mul(d, speed * r.range(0.4, 1.1)), ext, r.pick(cols), r, o);
    }
  }
  light(p, c, power = 20, dur = 0.4, range = 10) { this.fx.light(p, c, power, dur, range); }

  // A comet flying along a curve, shedding glitter.
  comet(from, to, dur, tn, o = {}) {
    const r = this.r, d = sub(to, from), L = len(d) || 1, [u, v] = basis(norm(d)), bend = (o.bend ?? 0.15) * L, ph = r() * TAU, size = o.size ?? 0.12, turns = o.turns ?? 1.5;
    const at = t => {
      const e = Math.sin(Math.PI * clamp(t)), a = ph + t * turns * TAU, w = bend * e;
      return add(add(mix(from, to, t), u, Math.cos(a) * w), v, Math.sin(a) * w);
    };
    const st = {};
    return this.run(dur + 0.35, (t, dt) => {
      const now = o.src?.(); if (now) from = now;
      const h = clamp(t / dur), tail = clamp((t - 0.3) / dur), fade = 1 - clamp((t - dur) / 0.35);
      if (h > tail) {
        const N = this.B.segs(18), pts = [];
        for (let i = 0; i <= N; i++) pts.push(at(lerp(tail, h, i / N)));
        this.B.strip(pts, q => size * 0.7 * q, q => q * fade, { color: tn[0], gain: 2.2, style: BEAM });
        this.B.strip(pts, q => size * 2.6 * (0.3 + q), q => q * 0.8 * fade, { color: tn[1], gain: 2, style: WISP, k: 2, tile: 1, seed: ph });
      }
      if (t < dur) {
        const p = at(h);
        this.now(CELL.glow, p, tn[0], size * 4, 0.8);
        this.now(CELL.glint, p, tn[3], size * 3.2, 1, { rot: t * 8, gain: 3 });
        if (o.star) this.now(CELL.star, p, tn[3], size * 1.1, 1, { style: SOLID, add: 0.3, rot: t * 10, gain: 2, k: 1 });
        const m = this.rate(st, o.rate ?? 90, dt);
        for (let i = 0; i < m; i++) {
          const q = at(clamp(h - r() * dt / dur)), star = r() < 0.2;
          const s = this.mote(add(q, r.dir(), size * 0.6), mul(r.dir(), 0.6), r.pick(tn), size * (star ? 0.9 : 0.4) * r.range(0.6, 1.3), r.range(0.4, 0.9), { cell: star ? CELL.glint : CELL.mote, grav: 0.8, twinkle: 14 });
          s.rot = r() * 3;
        }
        for (let i = 0, q = this.rate(st, 14, dt, 'cl'); i < q; i++) this.dust(p, mul(r.dir(), 0.4), r.pick(tn), size * 3.5, 0.7, { grav: 0.6 });
      } else if (!st.hit) { st.hit = true; o.hit?.(to); }
    });
  }

  // Ribbons winding up around a vertical axis.
  helix(center, rad, height, t, o) {
    const N = this.B.segs(o.segs || 28), arms = o.arms || 3;
    for (let j = 0; j < arms; j++) {
      const pts = [], span = o.span ?? 0.6, head = o.head ?? ((t * (o.speed ?? 0.8) + j / arms) % 1) * (1 + span);
      for (let i = 0; i <= N; i++) {
        const q = clamp(head - span + span * i / N), a = j / arms * TAU + q * (o.turns ?? 1.5) * TAU + t * (o.spin ?? 4);
        const w = rad * (o.profile ? o.profile(q) : 1);
        pts.push([center[0] + Math.cos(a) * w, center[1] + q * height, center[2] + Math.sin(a) * w]);
      }
      const c = o.tints[j % 3];
      this.B.strip(pts, q => (o.width ?? 0.08) * Math.sin(Math.PI * q), q => (o.a ?? 1) * q, { color: c, gain: o.gain ?? 2, style: o.style ?? BEAM, k: o.k ?? 0.6, seed: j * 0.37, tile: o.style === WISP || o.style === GLITTER ? (o.tile ?? 1.5) : 0, add: o.add });
    }
  }

  // Jagged path between two points: broad bends with finer kinks on them.
  jag(a, b, n, amp, seed, rough = 0.35) {
    const d = sub(b, a), L = len(d) || 1, [u, v] = basis(norm(d)), pts = [];
    const h = i => { const s = Math.sin(i * 127.1 + seed * 311.7) * 43758.5453; return (s - Math.floor(s)) * 2 - 1; };
    const vn = (x, o) => { const i = Math.floor(x), f = x - i; return lerp(h(i + o), h(i + 1 + o), f); };
    for (let i = 0; i <= n; i++) {
      const t = i / n, e = Math.sin(Math.PI * t) ** 0.7 * amp * L;
      const x = vn(t * 5, 0) * 0.9 + vn(t * 13, 40) * 0.45 + h(i + 90) * rough, y = vn(t * 5, 130) * 0.9 + vn(t * 13, 170) * 0.45 + h(i + 220) * rough;
      pts.push(add(add(mix(a, b, t), u, x * e), v, y * e));
    }
    return pts;
  }
}
