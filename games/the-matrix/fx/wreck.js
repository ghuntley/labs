// Masonry coming apart under fire: powder, grit, chips and trailing chunks, and the haze they
// leave hanging over a fight. Sets tune it with `env.fx`.
import { TUNE } from './tuning.js';
import { Haze } from './haze.js';
import { Craters } from './craters.js';
import { Dust, Grit } from './dust.js';
import { SURF, add, mul, mix, unit, clamp, smooth, color, damp } from './util.js';

export const MASONRY = new Set(['stone', 'concrete', 'brick', 'plaster']);

// Built-in settings for sets known to be shot to pieces.
const SETS = {
  'gov-lobby': { haze: 1, craters: 1, follow: 'wreck', debris: 1.3, box: [-8.5, 0, -24, 8.5, 5.4, 12], color: [0.6, 0.66, 0.66], chip: [0.36, 0.4, 0.39], drift: [0.1, -0.04, -0.16],
    shape: (x, y, z) => smooth(12, 5, z) * 0.85 + 0.15, takeover: true, overlays: false, uvScale: 0.91, panelOffset: 0.07, depth: 0.17, panelDepth: 0.09, spin: i => i % 4, centre: [0, 0, 0], interior: [0.23, 0.27, 0.27] },
};

// `env.fx` over the built-in settings. false switches the automatic build-up off.
export function wreckConfig(def) {
  const own = def?.env?.fx, base = SETS[def?.id];
  if (own === false) return { haze: 0, craters: 0, debris: 1, off: true };
  const c = { haze: TUNE.hazeAuto, craters: TUNE.cratersAuto, debris: 1, ...(base || {}), ...(own && typeof own === 'object' ? own : {}) };
  if (own && typeof own === 'object' && !base && ['haze', 'craters', 'follow', 'level', 'debris'].some(k => own[k] != null)) { c.haze = own.haze ?? (own.follow || own.level ? 1 : TUNE.hazeAuto); c.craters = own.craters ?? 0.6; c.staged = true; }
  if (base) c.staged = true;
  if (c.color != null) c.color = color(c.color, [0.62, 0.64, 0.63]);
  if (c.chip != null) c.chip = color(c.chip, null);
  return c;
}

export class Wreck {
  constructor(ctx) {
    this.ctx = ctx; this.cfg = wreckConfig(null); this.level = 0; this.stir = 0; this.snap = true; this.burnt = false; this.trails = 0; this.sources = [];
    const rich = ctx.detail >= 3 && !ctx.q?.handheld;
    ctx.air = this.air = new Haze(ctx);
    this.dust = new Dust(ctx, Math.round(clamp(TUNE.maxDustClouds * ctx.qp, 60, 600)));
    this.grit = new Grit(ctx, Math.round(clamp(TUNE.maxGrit * ctx.qp * (rich ? 1 : 0.4), 600, 30000)), ctx.detail >= 1 ? Math.round(TUNE.ambientGrit * ctx.qp * (rich ? 1 : 0.35)) : 0);
    this.veilT = 0; this.craters = new Craters(ctx, this);
  }
  setWorld(def) {
    for (const s of [...this.sources]) { s.off(); s.off = null; }
    this.sources.length = 0;
    const c = this.cfg = wreckConfig(def);
    this.air.setWorld({ box: c.box, gain: c.haze > 0 ? c.haze : 0, color: c.color, drift: c.drift, shape: c.shape, light: c.light, lamps: c.lamps });
    this.level = 0; this.stir = 0; this.snap = true; this.burnt = false;
    this.craters.setWorld(c, def);
  }
  get amount() { return (this.cfg.debris ?? 1) * (this.ctx.q?.handheld ? 0.7 : 1); }

  dustColor(s, c) { return c || (this.cfg.color ? mix(SURF[s].dust, this.cfg.color, 0.6) : mul(SURF[s].dust, 1.25)); }
  chipColor(s) { return this.cfg.chip && (s === 'stone' || s === 'concrete') ? this.cfg.chip : SURF[s].chip; }

  feed(p, n, amt, r) {
    if (this.cfg.haze <= 0) return;
    this.air.feed(n ? add(p, n, 0.8) : p, amt * TUNE.hazePerHit, r);
    this.stir = Math.min(1, this.stir + amt * 0.04);
  }

  cloud(kind, p, o) { return this.ctx.on('particles') ? this.dust.add(kind, p[0], p[1], p[2], o) : null; }

  // Loose chips with a spread of sizes: many small, few large.
  chips(s, p, dir, n, o = {}) {
    const ctx = this.ctx, R = ctx.rng; if (!ctx.on('debris')) return;
    const cnt = R.count(n * ctx.qd), c = o.color || this.chipColor(s), sp = o.speed ?? 4.5, sz = o.size ?? 0.02, box = o.box;
    for (let i = 0; i < cnt; i++) {
      const d = dir ? R.cone(dir, o.spread ?? 0.6) : R.dir(), w = R() ** 3, size = sz * (0.4 + w * 1.6), v = sp * R.range(0.35, 1.25) * (1.15 - w * 0.4);
      const kind = s === 'plaster' || s === 'tile' ? (R() < 0.8 ? 'slab' : 'chip') : R() < 0.6 ? 'slab' : 'chip';
      const t = R() < 0.2 ? R.range(0.45, 0.65) : R.range(0.75, 1.2);
      ctx.debris.add(kind, p[0] + R.sym(box ? box[0] / 2 : 0.04), p[1] + R.sym(box ? box[1] / 2 : 0.04), p[2] + R.sym(box ? box[2] / 2 : 0.04), d[0] * v, d[1] * v + (o.up ?? 0.8), d[2] * v, size, mul(c, t));
    }
  }

  // Heavier pieces that trail powder and kick up more where they land.
  chunks(s, p, dir, n, size, o = {}) {
    const ctx = this.ctx, R = ctx.rng; if (!ctx.on('debris')) return;
    const c = o.color || this.chipColor(s), dc = this.dustColor(s), sp = o.speed ?? 4, box = o.box;
    for (let i = R.count(n * clamp(ctx.qd, 0.4, 1.3)); i > 0; i--) {
      const d = R.cone(dir || [0, 1, 0], o.spread ?? 0.55), sz = size * R.range(0.55, 1.2), v = sp * R.range(0.5, 1.2);
      const b = ctx.debris.add(R() < 0.65 || s === 'plaster' ? 'slab' : 'lump', p[0] + R.sym(box ? box[0] / 2 : 0.08), p[1] + R.sym(box ? box[1] / 2 : 0.08), p[2] + R.sym(box ? box[2] / 2 : 0.08), d[0] * v, d[1] * v + 1, d[2] * v, sz, mul(c, R.range(0.7, 1.15)));
      b.wx *= 0.5; b.wy *= 0.5; b.wz *= 0.5;
      b.land = (bb, hit) => {
        if (hit < 2.5 || !ctx.throttle('land', 0.08)) return;
        this.cloud('burst', [bb.x, bb.y + 0.1, bb.z], { v: [R.sym(0.5), 0.3, R.sym(0.5)], life: R.range(1.2, 2), s0: sz * 3, s1: sz * 8 + 0.35, color: dc, a: 0.18, from: 0.3, fin: 0.15 });
        this.grit.spray([bb.x, bb.y + 0.03, bb.z], [0, 1, 0], 30, dc, { speed: 2.5, spread: 0.8, life: 0.5 });
      };
      if (ctx.detail >= 1 && this.trails < TUNE.maxDustTrails * ctx.qp && (i <= 1 || R() < 0.3)) this.trail(b, sz, dc);
    }
  }
  trail(b, sz, c) {
    const gen = b.gen, R = this.ctx.rng; let acc = 0, len = 0; const o = [b.x, b.y, b.z];
    this.trails++;
    const cl = this.cloud('trail', o, { life: 1.1, s0: sz * 2.5 + 0.07, s1: sz * 4.5 + 0.16, axis: [1, 0, 0], l0: 0.1, l1: 0.1, color: c, a: 0.3, fin: 0.15, fout: 0.6, grow: 0, follow: (p, dt) => {
      const sp = Math.hypot(b.vx, b.vy, b.vz);
      if (b.gen !== gen || b.hits > 0 || sp < 1) { p.follow = null; p.vx = p.ax * 0.3; p.vy = -0.1; p.vz = p.az * 0.3; p.drag = 2; p.l0 = p.l1 = len; p.s0 = p.s0 + (p.s1 - p.s0) * (p.age / p.life); p.life = Math.min(p.life, p.age + 0.5); if (this.trails > 0) this.trails--; return; }
      len = Math.min(Math.hypot(b.x - o[0], b.y - o[1], b.z - o[2]), 0.4 + sp * 0.15, 1.2);
      p.ax = b.vx / sp; p.ay = b.vy / sp; p.az = b.vz / sp; p.l0 = p.l1 = Math.max(len, 0.05);
      p.x = b.x - p.ax * len; p.y = b.y - p.ay * len; p.z = b.z - p.az * len;
      acc += dt * 60 * this.ctx.qp;
      for (; acc >= 1; acc--) this.grit.one(b.x, b.y, b.z, b.vx * 0.3 + R.sym(0.4), b.vy * 0.3 + R.sym(0.4), b.vz * 0.3 + R.sym(0.4), R.range(0.5, 1.2), R.range(0.004, 0.009), 3.5, 3, -1e5, c);
      if (p.age + dt >= p.life) { p.follow = null; if (this.trails > 0) this.trails--; }
    } });
    if (!cl) this.trails--;
  }

  // One round striking masonry.
  impact(s, p, n, out, k, lod, air, tint) {
    const R = this.ctx.rng, S = SURF[s], c = this.dustColor(s, tint), dk = Math.sqrt(k), A = this.amount, q = add(p, n, 0.03);
    const body = Math.min(1.2, 0.4 + S.dusty * 0.5) * TUNE.impactDustOpacity, thin = 0.45 + 0.55 * air;
    // the jet of powder thrown straight out
    this.cloud('jet', q, { axis: unit(R.cone(out, 0.08)), l0: 0.5 * dk, l1: R.range(1.1, 1.7) * dk * (0.7 + 0.3 * A), s0: 0.25 * dk, s1: R.range(0.55, 0.8) * dk, life: R.range(0.7, 1.1), color: c, a: 0.75 * body * thin, grow: 5, fin: 0.02, fout: 0.7 });
    // the burst around the hole, for views along the jet
    this.cloud('burst', add(q, out, 0.15), { v: out, speed: R.range(1.5, 3) * dk, life: R.range(0.9, 1.5), s0: 0.25 * dk, s1: R.range(0.6, 0.85) * dk, color: c, a: 0.6 * body * thin, drag: 4, grow: 4, fin: 0.03 });
    if (R() < 0.55 * lod * thin * Math.min(1, this.ctx.qp + 0.2)) {
      const w = add(q, out, 0.5);
      this.cloud('veil', w, { v: R.cone(out, 0.5), speed: R.range(0.5, 1.2), life: R.range(3, 5), s0: 0.5 * dk, s1: R.range(1.3, 2.0) * dk, color: c, a: 0.26 * body * thin, drag: 1.5, grav: 0.08, fin: 0.2, grow: 2, delay: 0.1 });
    }
    this.grit.spray(q, out, TUNE.impactSpray * S.dusty * dk * lod * A, mul(c, 1.15), { speed: 6.5 * dk, spread: 0.45 });
    this.chips(s, q, out, TUNE.impactChips * 1.0 * S.chips * dk * lod * A, { speed: 5, spread: 0.55, size: (s === 'stone' ? 0.017 : 0.014) * dk });
    this.feed(p, n, S.dusty * dk);
  }

  // A mass breaking loose.
  burst(s, o, air) {
    const R = this.ctx.rng, S = SURF[s], k = o.scale || 1, p = o.pos, box = o.size, d = o.dir, A = this.amount;
    const c = this.dustColor(s, o.color), area = Math.sqrt(box[0] * box[1] + box[1] * box[2] + box[0] * box[2]);
    const sz = clamp(0.45 + area * 0.5, 0.45, 2.6) * (o.chip ? 0.7 : 1), thin = 0.45 + 0.55 * air, qp = this.ctx.qp;
    const fl = this.ctx.floorAt(p[0], p[1] + 0.1, p[2]);
    const at = () => [p[0] + R.sym(box[0] / 2), p[1] + R.sym(box[1] / 2), p[2] + R.sym(box[2] / 2)];
    if (air > 0) {
      if (d) for (let i = Math.max(1, R.count((1 + area * 2) * qp)); i > 0; i--) this.cloud('jet', at(), { axis: unit(R.cone(d, 0.3)), l0: sz, l1: sz * R.range(2.2, 3.2), s0: sz * 0.5, s1: sz * 1.3, life: R.range(0.9, 1.4), color: c, a: 0.6 * thin, grow: 4, fin: 0.03 });
      for (let i = R.count(clamp(1.5 + area * 2.5, 1.5, 8) * S.dusty * qp * (o.chip ? 0.6 : 1) * thin); i > 0; i--)
        this.cloud('burst', at(), { v: d ? R.cone(d, 0.5) : R.dir(), speed: R.range(1, 3.5), life: R.range(1.4, 2.6), s0: sz * 0.6, s1: sz * R.range(1.3, 2), color: c, a: 0.4 * thin, drag: 3, grav: 0.25, floor: fl + sz * 0.3, delay: R() * 0.1 });
      for (let i = R.count(clamp(1 + area * 1.5, 1, 5) * qp * thin); i > 0; i--)
        this.cloud('veil', d ? add(at(), d, sz * 0.8) : at(), { v: d ? R.cone(d, 0.6) : R.dir(), speed: R.range(0.5, 1.3), life: R.range(3.5, 6), s0: sz, s1: sz * R.range(2.4, 3.4), color: c, a: 0.18 * thin, drag: 1.2, grav: 0.06, fin: 0.2, grow: 2, delay: 0.15, floor: fl + sz * 0.5 });
      this.feed(p, d, (o.chip ? 0.8 : 1.5 + area * 3) * S.dusty, 1.6 + area);
    }
    this.grit.spray(p, d, clamp(150 + area * 350, 150, 1200) * (o.chip ? 0.5 : 1) * A * (0.5 + 0.5 * air), mul(c, 1.15), { speed: o.speed || 6.5, spread: 0.65, box, floor: fl, size: 0.0065, life: 1.1, over: 0.12 });
    // powder sifting down after the blow
    if (d && air > 0 && R() < 0.5 * A) this.grit.spray(add(p, d, 0.1), [0, -1, 0], 60 * A, mul(c, 1.2), { speed: 0.8, spread: 0.3, box: [0.3, 0.1, 0.3], floor: fl, over: 1.2, delay: 0.2, heavy: 0.8 });
    this.load = (this.load || 0) + 1; const crowd = this.crowd = clamp(1.2 - this.load / 12, 0.35, 1);
    this.chips(s, p, d, clamp(8 + area * 18, 8, 70) * Math.max(0.4, S.chips) * A * crowd * (o.chip ? 0.6 : 1), { speed: o.speed || 5, spread: 0.65, size: 0.02 * clamp(Math.sqrt(k), 0.7, 1.6), box, color: o.chipColor });
  }

  // A plain cloud of dust.
  puff(e, s, air) {
    const R = this.ctx.rng, k = e.scale, c = this.dustColor(s, e.color), d = e.dir || e.normal;
    const fl = this.ctx.floorAt(e.pos[0], e.pos[1] + 0.1, e.pos[2]), low = e.pos[1] - fl < 0.3;
    const n = Math.max(1, R.count((e.o.count || 5) * 0.6 * Math.sqrt(k) * (0.5 + 0.5 * air) * this.ctx.qp)), a = e.o.opacity ?? 0.42 * air;
    for (let i = 0; i < n; i++) {
      let v = d ? R.cone(d, 0.5) : R.dir(); if (!d && low) v = unit([v[0], Math.abs(v[1]) * 0.4, v[2]]);
      const j = e.size ? [R.sym(e.size[0] / 2), R.sym(e.size[1] / 2), R.sym(e.size[2] / 2)] : [R.sym(0.15 * k), R.sym(0.1 * k), R.sym(0.15 * k)];
      this.cloud(i % 2 ? 'veil' : 'burst', [e.pos[0] + j[0], e.pos[1] + j[1] + (low ? 0.2 * k : 0), e.pos[2] + j[2]], { v, speed: R.range(0.6, 2) * k, life: (e.o.dur || 2.4) * R.range(0.8, 1.5), s0: 0.35 * k, s1: R.range(0.9, 1.4) * k, color: c, a: a * 1.2, drag: 2.5, grav: 0, floor: fl + 0.15, fin: 0.1, from: 0.15 });
    }
    if (e.o.opacity == null) this.feed(e.pos, d, 1.2 * k, 1.5 + k * 0.5);
  }

  // `haze` emitter.
  emitter(em) {
    const ctx = this.ctx, follow = !em.o.pos && !em.src;
    const size = em.size || [12 * em.scale, 5, 12 * em.scale];
    const boxOf = () => follow ? null : [em.pos[0] - size[0] / 2, em.pos[1] - size[1] / 2, em.pos[2] - size[2] / 2, em.pos[0] + size[0] / 2, em.pos[1] + size[1] / 2, em.pos[2] + size[2] / 2];
    const src = { box: boxOf(), density: 0, color: em.color, grit: 0, off: null };
    const attach = () => { src.off = this.air.source(src); this.sources.push(src); };
    const detach = () => { if (!src.off) return; src.off(); src.off = null; this.sources.splice(this.sources.indexOf(src), 1); };
    attach();
    return { update() {
      if (!src.off) attach(); // back from a parked set
      const den = clamp(em.o.density ?? em.o.intensity ?? 0.6, 0, 2) * em.k * TUNE.hazeFull;
      if (Math.abs(den - src.density) > 0.005 || (den === 0 && src.density !== 0)) { src.density = den; if (ctx.air.field) ctx.air.field.dirty = true; }
      src.color = em.color; src.grit = em.o.grit === false ? 0 : (em.o.grit ?? 1) * clamp(den / TUNE.hazeFull);
      if (!follow && (em.src || em.moved)) { src.box = boxOf(); if (this.air.field) this.air.field.dirty = true; }
    }, stop: detach };
  }

  update(dt, rdt) {
    const ctx = this.ctx, c = this.cfg;
    let want = 0;
    if (c.haze > 0) {
      const g = ctx.game(), pr = c.follow ? g?.props?.get?.(c.follow) : null;
      const st = clamp(+(pr?.state ?? c.level ?? 0) || 0);
      // dust is in the air from the first shots and thickens as the fight goes on
      want = (st > 0 ? TUNE.hazeFull * (0.25 + 0.75 * Math.sqrt(st)) * smooth(0, 0.08, st) : 0) * c.haze;
      if (c.staged && g?.combat?.enc) want = Math.max(want, TUNE.hazeFull * 0.3 * c.haze);
      if (c.staged) want += this.stir * 0.25 * TUNE.hazeFull * c.haze;
      // a staged blaze burns the air clear around it
      if (ctx.blaze && ctx.time < ctx.blaze.until + 1) this.burnt = true;
      if (this.burnt) want *= 0.2;
    }
    this.stir = Math.max(0, this.stir - dt / 20); this.load = Math.max(0, (this.load || 0) - Math.max(dt, rdt * 0.5) * 8);
    if (this.snap || (Math.abs(want - this.level) > 0.5 * TUNE.hazeFull && ctx.R.capture)) { this.level = want; if (ctx.game() || !c.follow) this.snap = false; }
    else this.level = damp(this.level, want, want > this.level ? 0.8 : 0.5, Math.max(dt, rdt * 0.5));
    this.air.level = this.level;
    this.air.update(dt);

    let gk = clamp(this.level / TUNE.hazeFull + this.stir * 0.5) * (c.grit ?? 1), col = c.color || [0.7, 0.7, 0.68];
    for (const s of this.sources) if (s.grit > 0) { gk = Math.max(gk, s.grit); if (s.color) col = s.color; }
    if (!this.air.field) gk = 0;
    this.grit.ambient(clamp(gk), mul(col, 1.2), 0);
    if (ctx.stoneFill) ctx.stoneFill.value.copy(this.air.uniforms.uAirL.value).multiplyScalar(TUNE.chipFill);

    // Without a marched volume a few broad veils carry the standing haze.
    const stand = Math.max(this.level, ...this.sources.map(s => s.density));
    if (stand > 0.05 && !this.air.marched && ctx.R.renderer && ctx.detail >= 1 && dt > 0 && (this.veilT -= dt) <= 0) {
      this.veilT = 0.7;
      const R = ctx.rng, f = ctx.camFwd, p = add(ctx.camPos, [f[0], 0, f[2]], R.range(5, 16)); p[0] += R.sym(5); p[2] += R.sym(5); p[1] = ctx.floorOr(p) + R.range(1, 2.5);
      if (this.air.at(p) > 0.05) this.cloud('veil', p, { v: this.air.drift, life: 6, s0: 3, s1: 4, color: col, a: 0.22 * clamp(stand / TUNE.hazeFull), fin: 0.4, fout: 0.5, drag: 0.1, grav: 0 });
    }
    if (dt > 0) this.dust.update(dt);
    this.grit.update(dt);
    this.craters.update(dt);
  }
  draw() { this.dust.draw(); }
  trim() { this.air.trim(); this.craters.trim(); }
  clear() { this.air.clear(); this.dust.clear(); this.grit.clear(); this.stir = 0; this.level = 0; this.air.level = 0; this.burnt = false; this.load = 0; this.crowd = 1; this.trails = 0; this.snap = true; this.craters.clear(); }
  dispose() { this.craters.dispose(); this.air.dispose(); this.dust.batch.dispose(); this.grit.batch.dispose(); }
}
