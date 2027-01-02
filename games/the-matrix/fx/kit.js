// Building blocks shared by one-shot effects and emitters.
import { TUNE } from './tuning.js';
import { vel, velv, rgb, rgb1, axis, flat } from './particles.js';
import { SPR } from './textures.js';
import { clamp } from './util.js';

export const HOT = [1, 0.62, 0.28], EMBER = [1, 0.22, 0.03], WARM = [1, 0.58, 0.26];
const _d = [0, 0, 0];

export function kit(ctx) {
  const R = ctx.rng, K = {};
  // Bursts of several particles never vanish entirely on lighter tiers.
  K.n = n => (ctx.on('particles') ? (n >= 3 ? Math.max(1, R.count(n * ctx.qp)) : R.count(n * ctx.qp)) : 0);
  K.n1 = n => (ctx.on('particles') ? Math.max(n > 0 ? 1 : 0, R.count(n * ctx.qp)) : 0); // at least one
  K.nd = n => (n >= 3 ? Math.max(1, R.count(n * ctx.qd)) : R.count(n * ctx.qd));

  // Lit smoke or dust puff.
  K.puff = (x, y, z, o = {}) => {
    // With fewer puffs in the air each one is a little larger and denser.
    const fill = ctx.fill || 1, grow = 1 + (fill - 1) * 0.25, a0 = o.a ?? 0.5;
    const p = ctx.vol.add(o.seq || 'smoke', x, y, z, o.life ?? 2, (o.s0 ?? 0.2) * grow, (o.s1 ?? 0.8) * grow);
    if (o.v) velv(p, o.v, o.speed ?? 1);
    rgb(p, o.color || [0.6, 0.6, 0.6], o.k ?? 1); if (o.color1) rgb1(p, o.color1);
    p.a = fill > 1 && a0 < 1 ? 1 - (1 - a0) ** fill : a0; p.drag = o.drag ?? 2; p.grav = o.grav ?? -0.15; p.wind = o.wind ?? 0.5; p.turb = o.turb ?? 0.3;
    p.erode = o.erode ?? 0.35; if (o.fin != null) p.fin = o.fin; if (o.fout != null) p.fout = o.fout; if (o.delay) p.age = -o.delay;
    if (o.floor != null) p.floor = o.floor; if (o.grow != null) p.grow = o.grow; if (o.spin != null) p.spin = o.spin; if (o.emis) p.emis = o.emis;
    if (o.aspect) p.aspect = o.aspect;
    if (o.dust) p.dust = o.dust;
    return p;
  };
  // A baked fire element. Sizes are the radius of a free-floating body at its peak, or half the
  // height of one that stands on its base ('ground', 'column', 'surge', 'burst', 'pillar', 'carpet', 'flame', 'tongue').
  // The flipbooks carry their own expansion, so s0 and s1 default to the same size.
  K.fire = (x, y, z, o = {}) => {
    const s1 = o.s1 ?? o.s ?? 1.5, s0 = o.s0 ?? o.s ?? s1;
    const p = ctx.vol.add(o.seq || 'blast', x, y, z, o.life ?? 1.5, s0, s1);
    if (o.v) velv(p, o.v, o.speed ?? 1);
    rgb(p, o.color || [0.08, 0.075, 0.07]); if (o.color1) rgb1(p, o.color1);
    p.a = o.a ?? 1; p.heat = o.heat ?? 1; p.cool = o.cool ?? 0.2; p.drag = o.drag ?? 3; p.grav = o.grav ?? (p.upright ? 0 : -1);
    p.grow = o.grow ?? 4; p.wind = o.wind ?? (p.upright ? 0 : 0.3); if (o.delay) p.age = -o.delay; if (o.floor != null) p.floor = o.floor; if (o.spin != null) p.spin = o.spin;
    if (o.fout != null) p.fout = o.fout; if (o.fin != null) p.fin = o.fin;
    if (o.from != null && !p.fps) p.hold = o.from; if (o.to != null) p.end = o.to; if (o.cover != null) p.cover = o.cover;
    if (o.fps && p.fps) p.fps = o.fps;
    if (o.warp) p.warp = o.warp;
    // `burn`: share of the life spent before the flames have mostly given way to smoke
    if (o.burn && p.seq?.burn) { const b = clamp((p.seq.burn - p.hold) / Math.max(p.end - p.hold, 0.01), 0.05, 0.95); p.warp = Math.log(b) / Math.log(clamp(o.burn, 0.05, 0.95)); }
    if (o.rot != null) p.rot = o.rot; if (o.aspect) p.aspect = o.aspect; if (o.bias) p.bias = o.bias; if (o.erode) p.erode = o.erode;
    if (o.flip) p.flip = o.flip; if (o.turb) p.turb = o.turb; if (o.ceil != null) p.ceil = o.ceil;
    return p;
  };
  K.glow = (x, y, z, s, c, k = 1, life = 0.1, o = {}) => {
    const p = ctx.spr.add(o.tile ?? SPR.glow, x, y, z, life, s, o.s1 ?? s); rgb(p, c, k); p.a = o.a ?? 1; p.fout = o.fout ?? 1; p.fin = o.fin ?? 0; p.rot = o.rot ?? R() * 6.28;
    if (o.delay) p.age = -o.delay; if (o.grow) p.grow = o.grow; if (o.add != null) p.add = o.add; return p;
  };
  // Hot spark with a motion streak.
  K.spark = (x, y, z, vx, vy, vz, o = {}) => {
    const wk = ctx.qp < 1 ? 1 + (1 - ctx.qp) * 0.4 : 1;
    const p = ctx.spr.add(SPR.streak, x, y, z, o.life ?? R.range(0.25, 0.7), (o.size ?? R.range(0.006, 0.012)) * wk, (o.size ?? 0.008) * 0.5 * wk);
    vel(p, vx, vy, vz); p.mode = 1; p.stretch = o.stretch ?? 0.035; rgb(p, o.color || HOT, o.k ?? 5); rgb1(p, o.color1 || EMBER, (o.k ?? 5) * 0.4);
    p.grav = o.grav ?? 9.8; p.drag = o.drag ?? 1.2; p.bounce = o.bounce ?? 0.4; p.coll = ctx.detail >= 1 ? 1 : 0; p.floor = o.floor ?? ctx.floorAt(x, y, z); p.fout = 0.5; p.flick = 0.4;
    if (o.delay) p.age = -o.delay; return p;
  };
  K.sparks = (pos, dir, n, o = {}) => {
    const fl = ctx.floorAt(pos[0], pos[1] + 0.05, pos[2]), sp = o.speed ?? 6;
    for (let i = K.n(n); i > 0; i--) { const d = dir ? R.cone(dir, o.spread ?? 0.6, _d) : R.dir(_d), s = sp * (0.3 + R() * R() * 1.4); K.spark(pos[0], pos[1], pos[2], d[0] * s, d[1] * s + (o.up || 0), d[2] * s, { floor: fl, ...o, life: (o.life ?? 0.5) * R.range(0.4, 1.4) }); }
  };
  K.ember = (x, y, z, vx, vy, vz, o = {}) => {
    const p = ctx.spr.add(SPR.dot, x, y, z, o.life ?? R.range(1, 3), o.size ?? R.range(0.012, 0.03), 0.005);
    vel(p, vx, vy, vz); rgb(p, o.color || [1, 0.45, 0.1], o.k ?? 5); rgb1(p, [0.8, 0.12, 0.02], 2); p.drag = o.drag ?? 1.5; p.grav = o.grav ?? -0.4; p.turb = o.turb ?? 3; p.wind = 0.8; p.flick = 0.7; p.fout = 0.5;
    if (o.delay) p.age = -o.delay; return p;
  };
  // Lit droplet (blood, water, goo).
  K.drop = (x, y, z, vx, vy, vz, c, o = {}) => {
    const s = o.size ?? R.range(0.006, 0.016), p = ctx.spr.add(SPR.drop, x, y, z, o.life ?? 1.5, s, s);
    vel(p, vx, vy, vz); rgb(p, c, o.k ?? 1); p.add = o.add ?? 0; p.lit = o.lit ?? 1; p.a = o.a ?? 0.95; p.grav = o.grav ?? 9.8; p.drag = o.drag ?? 0.4; p.mode = 1; p.stretch = o.stretch ?? 0.012;
    p.floor = o.floor ?? -Infinity; p.fout = 0.15; if (o.die) p.die = o.die; if (o.coll) { p.coll = 1; p.bounce = 0; } if (o.delay) p.age = -o.delay; return p;
  };
  // Flat-coloured, lit sprite (grit, mist, chips in the sprite batch).
  K.mote = (tile, x, y, z, life, s0, s1, c, o = {}) => {
    const p = ctx.spr.add(tile, x, y, z, life, s0, s1); rgb(p, c, o.k ?? 1); p.add = o.add ?? 0; p.lit = o.lit ?? 1; p.a = o.a ?? 1; p.rot = R() * 6.28; p.spin = o.spin ?? 0;
    if (o.v) velv(p, o.v, o.speed ?? 1); p.grav = o.grav ?? 0; p.drag = o.drag ?? 0; p.fout = o.fout ?? 0.5; p.fin = o.fin ?? 0; if (o.grow) p.grow = o.grow; if (o.delay) p.age = -o.delay;
    if (o.floor != null) { p.floor = o.floor; p.bounce = o.bounce ?? -1; } return p;
  };
  // A spray of single grains: heavier flecks arc and fall, finer powder hangs and drifts down.
  K.grit = (pos, dir, n, c, o = {}) => {
    const cnt = K.n(n), sp = o.speed ?? 4, sz = (o.size ?? 0.009) * (ctx.qp < 1 ? 1 + (1 - ctx.qp) * 0.5 : 1), box = o.box;
    const fl = o.floor ?? ctx.floorAt(pos[0], pos[1] + 0.05, pos[2]);
    for (let i = 0; i < cnt; i++) {
      const d = dir ? R.cone(dir, o.spread ?? 0.45, _d) : R.dir(_d), w = R() * R(), s = sp * (0.25 + R() * 0.6 + w * 0.5), size = sz * (0.6 + w * 1.3);
      const p = ctx.spr.add(w > 0.45 ? SPR.chip : SPR.disc, pos[0] + (box ? R.sym(box[0] / 2) : 0), pos[1] + (box ? R.sym(box[1] / 2) : 0), pos[2] + (box ? R.sym(box[2] / 2) : 0), R.range(0.6, 1.5) * (o.life ?? 1) * (1.2 - w * 0.4), size, size * 0.7);
      vel(p, d[0] * s, d[1] * s + (o.up || 0), d[2] * s); rgb(p, c, R.range(0.8, 1.7));
      p.add = 0; p.lit = 1; p.a = R.range(0.75, 1); p.drag = 3.2 - w * 2.4; p.grav = 2 + w * 7; p.fout = 0.4; p.floor = fl; p.rot = R() * 6.28; p.spin = R.sym(10); p.aspect = R.range(0.6, 1);
      if (w > 0.3) { p.tile = SPR.drop; p.mode = 1; p.stretch = 0.006 * clamp(ctx.timeScale, 0.2, 1); }
    }
  };
  K.ring = (pos, n, r0, r1, life, c, k = 1, o = {}) => {
    const p = K.glow(pos[0], pos[1], pos[2], r0, c, k, life, { tile: o.tile ?? SPR.ring, s1: r1, grow: o.grow ?? 2, a: o.a ?? 1, delay: o.delay, fout: o.fout ?? 1, fin: o.fin });
    if (n) flat(p, n); return p;
  };
  K.chips = (kind, pos, dir, n, c, o = {}) => {
    const cnt = K.nd(n), sp = o.speed ?? 4, sz = o.size ?? 0.02;
    for (let i = 0; i < cnt; i++) {
      const d = dir ? R.cone(dir, o.spread ?? 0.6, _d) : R.dir(_d), s = sp * R.range(0.3, 1.3), v = R.range(0.7, 1.15), j = o.jitter ?? 0.03;
      const b = ctx.debris.add(kind, pos[0] + R.sym(o.box ? o.box[0] / 2 : j), pos[1] + R.sym(o.box ? o.box[1] / 2 : j), pos[2] + R.sym(o.box ? o.box[2] / 2 : j), d[0] * s, d[1] * s + (o.up || 0), d[2] * s, sz * (0.4 + R() * R() * 1.6), [c[0] * v, c[1] * v, c[2] * v]);
      if (o.life) b.life = o.life * R.range(0.6, 1.4);
    }
  };
  K.light = (pos, c, I, dur, range, o) => ctx.light.flash(pos, c, I, dur, range, o);
  K.wave = o => ctx.dist.add(o);
  K.axis = axis; K.flat = flat; K.vel = vel; K.velv = velv; K.rgb = rgb; K.rgb1 = rgb1;
  K.flashK = () => 0.35 + 0.65 * (ctx.R.settings?.flash ?? 1);
  return K;
}
