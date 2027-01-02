// Persistent emitters. Each factory receives the emitter record and returns {update(dt, rdt), stop?(), set?()}.
import { TUNE } from './tuning.js';
import { SPR } from './textures.js';
import { DK } from './distort.js';
import { PROF, boltTree } from './ribbons.js';
import { rainField, moteField } from './weather.js';
import { lightCone, fogLayer } from './beams.js';
import { add, sub, mul, unit, len, cross, clamp, smooth, noise1, hash1, vec, color } from './util.js';

const UP = [0, 1, 0], FIRE = [1, 0.52, 0.2], WATER = [0.75, 0.85, 0.92];

export function emitters(ctx, K) {
  const R = ctx.rng, M = {};
  // number of particles to emit this frame
  const rate = (em, perSec, dt) => { em.acc = (em.acc || 0) + perSec * em.rate * dt * ctx.qp * (ctx.on('particles') ? 1 : 0); const n = Math.floor(em.acc); em.acc -= n; return Math.min(n, 200); };
  const inBox = (em, def = [0, 0, 0]) => { const s = em.size || def; return [em.pos[0] + R.sym(s[0] / 2), em.pos[1] + R.sym(s[1] / 2), em.pos[2] + R.sym(s[2] / 2)]; };
  const lightFor = (em, c, range) => (em.o.light === false ? { p: em.pos, c, I: 0, remove() {} } : ctx.light.hold(em.pos, c, 0, em.o.range || range));

  // ------------------------------------------------------------ weather
  M.rain = em => {
    const o = em.o, f = rainField(ctx, { pos: o.pos, follow: o.follow, size: em.size, extent: o.extent || TUNE.rainBoxM, count: o.count || TUNE.rainDrops, density: o.density ?? o.rate ?? 1, splashCount: TUNE.rainSplashes, splashes: o.splashes, floorY: o.floorY, width: o.width });
    const c = em.color || [0.75, 0.85, 0.9];
    return { update(dt) {
      const w = vec(em.o.wind) || (typeof em.o.wind === 'number' ? [em.o.wind, 0, 0] : ctx.wind), sp = em.o.speed || TUNE.rainSpeedMps;
      const k = em.k * (em.o.intensity ?? 1);
      ctx.rain = Math.max(ctx.rain, k);
      f.update(dt, em.o.pos && em.o.follow !== true ? em.pos : ctx.camPos, [w[0] + 0.6, -sp, w[2] + 0.3], 0.5 * k, em.color || c, ctx.shelters(em.o.shelter));
    }, stop: () => f.dispose() };
  };

  const field = (def) => em => {
    const d = typeof def === 'function' ? def(em) : def, follow = !em.o.pos || em.o.follow;
    const box = em.size || (em.o.radius ? [em.o.radius * 2, d.h || em.o.radius * 2, em.o.radius * 2] : d.box);
    const vol = box[0] * box[1] * box[2], cnt = em.o.count || clamp(d.per ? d.per * vol : d.count, 6, d.max || 2000) * (em.o.rate ?? em.o.density ?? 1);
    const f = moteField(ctx, { ...d, box, count: cnt, size: d.size * em.scale, seed: 1 + R.int(100) });
    return { update(dt) {
      const c = follow ? add(ctx.camPos, ctx.camFwd, box[0] * 0.3) : em.pos, w = d.wind ? ctx.wind : [0, 0, 0], v = d.vel || [0, 0, 0];
      f.update(dt, c, em.k * (em.o.intensity ?? 1), mul(em.color || d.color, d.gain || 1), [v[0] + w[0] * (d.wind || 0), v[1], v[2] + w[2] * (d.wind || 0)]);
    }, stop: () => f.dispose() };
  };
  M.dust_motes = field({ box: [10, 5, 10], per: 4, count: TUNE.dustMotes, max: 1500, size: 0.006, alpha: 0.9, turb: 0.25, freq: 0.25, vel: [0.03, -0.01, 0.02], wind: 0.3, add: 1, lit: 1, twinkle: 0.7, tile: SPR.glow, color: [1, 0.95, 0.85], gain: 3 });
  M.ash = field({ box: [24, 12, 24], per: 0.25, max: 2500, size: 0.018, alpha: 0.8, turb: 0.6, freq: 0.7, vel: [0.3, -0.7, 0.1], wind: 1, add: 0, lit: 1, spin: 2, tile: SPR.chip, color: [0.5, 0.5, 0.5] });
  M.snow = field({ box: [24, 12, 24], per: 0.5, max: 4000, size: 0.02, alpha: 0.9, turb: 0.4, freq: 0.8, vel: [0.2, -1.2, 0], wind: 1, add: 0.2, lit: 1, tile: SPR.glow, color: [1, 1, 1], gain: 1.5 });
  M.bubbles = field(em => ({ box: [1, 1.5, 1], per: 60, max: 600, size: 0.012, alpha: 0.7, turb: 0.03, freq: 5, vel: [0, em.o.speed || 0.5, 0], add: 0.7, lit: 0.8, tile: SPR.bubble, color: [0.8, 0.95, 1], gain: 1.5 }));

  M.flies = em => {
    const n = Math.round((em.o.count || 14) * clamp(ctx.qp, 0.5, 1)), rad = em.o.radius || (em.size ? em.size[0] / 2 : 0.6), s = Array.from({ length: n }, () => [R() * 100, R.range(0.6, 1.6)]);
    return { update() { const t = em.t; for (const [sd, sp] of s) { const q = t * sp; const x = noise1(q + sd, 1) * 1.6 + Math.sin(q * 7 + sd) * 0.08, y = noise1(q * 0.8 + sd, 2), z = noise1(q + sd, 3) * 1.6 + Math.cos(q * 6 + sd) * 0.08; ctx.spr.put(SPR.disc, em.pos[0] + x * rad, em.pos[1] + y * rad * 0.6, em.pos[2] + z * rad, 0.006 * em.scale, 0.02, 0.02, 0.02, em.k, 0); } } };
  };

  // ------------------------------------------------------------ smoke and fire
  // Emitters lit together with a staged blaze hold back while it burns. The blaze may arrive a
  // moment after them; `late` then clears what they have already put out.
  const behindBlaze = (em, late) => {
    let fresh = ctx.blazing(em.pos);
    return () => {
      if (em.o.persistent || !ctx.blazing(em.pos)) return false;
      if (!fresh && em.t < 0.6) { fresh = true; late?.(); }
      return fresh;
    };
  };
  M.smoke = em => {
    // Smoke lit by a blast that is still burning builds up behind it.
    const mine = [];
    const waits = em.o.prewarm == null ? behindBlaze(em, () => { for (const p of mine) p.age = p.life + 1; mine.length = 0; }) : () => false;
    const pre = em.o.prewarm ?? em.o.persistent ?? true;
    const one = (age = 0) => {
      const k = em.scale, q = inBox(em, [0.3 * k, 0, 0.3 * k]), d = em.dir || UP, life = (em.o.life || 6) * R.range(0.75, 1.25), c = em.color ? em.color.map(v => Math.max(v, 0.03)) : [0.22, 0.22, 0.22];
      const p = K.puff(q[0], q[1], q[2], { seq: R() < 0.75 ? 'smoke' : 'wisp', v: R.cone(d, em.o.spread ?? 0.06), speed: (em.o.speed || 1.8) * Math.sqrt(k) * R.range(0.85, 1.15), life, s0: (em.o.radius || 0.35) * k, s1: (em.o.radius ? em.o.radius * 4 : 1.8) * k * R.range(0.8, 1.2), color: c, color1: mul(c, 1.3), a: (em.o.opacity ?? 0.6) * em.k, drag: 0.2, grav: -0.3 * Math.sqrt(k), wind: 1, turb: 0.4 * Math.sqrt(k), fin: 0.08, grow: 1.5, erode: 0.2 });
      const ce = ctx.col.ceiling(q[0], q[1], q[2]); if (ce < Infinity) p.ceil = ce - 0.3 * k;
      if (age) adv(p, age);
      if (em.t < 0.6 && !em.o.persistent) mine.push(p);
      return p;
    };
    const adv = (p, t) => { t = p.age = Math.min(t, p.life * 0.95); const e = Math.exp(-p.drag * t), m = (1 - e) / p.drag, vt = -p.grav / p.drag; p.x += p.vx * m + ctx.wind[0] * (t - m); p.y += p.vy * m + vt * (t - m); p.z += p.vz * m + ctx.wind[2] * (t - m); p.vx = p.vx * e + ctx.wind[0] * (1 - e); p.vy = p.vy * e + vt * (1 - e); p.vz = p.vz * e + ctx.wind[2] * (1 - e); if (p.y > p.ceil) p.y = p.ceil; };
    let first = pre;
    return { update(dt) { if (waits()) { first = false; return; } const r = em.o.perSec || (em.scale > 4 ? 4 : 6); if (first) { first = false; const L = em.o.life || 6, n = Math.round(r * L * ctx.qp * em.rate); for (let i = 0; i < n; i++) one(i / n * L); } for (let i = rate(em, r, dt); i > 0; i--) one(); } };
  };

  M.steam = em => ({ update(dt) {
    const k = em.scale, d = em.dir || UP, pulse = em.o.pulse ? (Math.sin(em.t * em.o.pulse * 6.283) > 0.3 ? 2 : 0.1) : 1;
    for (let i = rate(em, (em.o.perSec || 12) * pulse, dt); i > 0; i--) {
      const q = inBox(em);
      K.puff(q[0], q[1], q[2], { seq: R() < 0.6 ? 'wisp' : 'smoke', v: R.cone(d, em.o.spread ?? 0.07), speed: (em.o.speed || 3.5) * Math.sqrt(k) * R.range(0.8, 1.2), life: (em.o.life || 2.2) * R.range(0.7, 1.3), s0: 0.08 * k + (em.o.radius || 0), s1: R.range(0.6, 1.0) * k, color: em.color || [0.9, 0.92, 0.95], a: (em.o.opacity ?? 0.35) * em.k, drag: 1.6, grav: -0.7, wind: 1, turb: 0.6, erode: 0.4 });
    }
  } });

  M.fire = em => {
    const L = lightFor(em, em.color || FIRE, 9 * em.scale); let acc2 = 0, acc3 = 0; const sd = R() * 50;
    const waits = behindBlaze(em); let seeded = false, vol = null;
    if (em.o.volume === true) ctx.vfx.load();
    return { update(dt) {
      if (waits()) { L.I = 0; return; }
      const k = em.scale * (0.3 + 0.7 * em.k), s = em.size || [(em.o.radius || 0.35) * 2 * em.scale, 0, (em.o.radius || 0.35) * 2 * em.scale];
      const area = clamp(Math.sqrt(s[0] * s[2]) / 0.7, 0.6, 5), I = (em.o.intensity ?? 1);
      // flames that grow with `scale` already cover the extra area
      const many = em.size ? area : Math.min(area, 1 + (area - 1) * 0.3);
      const fl = 0.75 + 0.25 * noise1(em.t * 9, sd | 0) + 0.1 * noise1(em.t * 23, 7);
      L.p = [em.pos[0] + noise1(em.t * 3, 1) * 0.1, em.pos[1] + 0.7 * k, em.pos[2]]; L.I = 22 * k * Math.sqrt(many) * (k > 2 ? Math.sqrt(k / 2) : 1) * fl * em.k * I * (em.o.light ?? 1);
      if (em.o.volume === true && (!vol || vol.dead) && ctx.vfx.use(em.o)) vol = ctx.blasts3d.standing(em, s);
      const marched = vol && !vol.dead;
      // Long-lived looping flames, overlapped so the fire never visibly restarts.
      let n = rate(em, (marched ? 1.2 : 2.6) * many, dt);
      if (!seeded && dt > 0 && ctx.on('particles')) { seeded = true; n += Math.max(2, Math.round(3 * many * ctx.qp)); }
      for (let i = n; i > 0; i--) {
        const x = em.pos[0] + R.sym(s[0] / 2) * 0.8, z = em.pos[2] + R.sym(s[2] / 2) * 0.8, tallOne = R() < 0.35, sz = R.range(0.45, 0.7) * k * (em.o.height || 1) * (tallOne ? 1.35 : 1);
        K.fire(x, em.pos[1] - 0.05 * k + R.sym(s[1] / 2), z, { seq: tallOne ? 'tongue' : 'flame', life: R.range(1.4, 2.2), s0: sz * 0.9, s1: sz * 1.05, v: [(em.pos[0] - x) * 0.2, 0, (em.pos[2] - z) * 0.2], heat: 1.0 * I, cool: 0.2, drag: 1, fin: 0.25, fout: 0.35, grow: 0, aspect: tallOne ? 1 : 1.35, fps: R.range(20, 26) / Math.sqrt(Math.max(1, k * 0.8)) });
      }
      // Big fires also heave up rolling masses of flame.
      if (k * area > 1.5 && !marched) for (let i = (acc3 += dt * 1.6 * many * ctx.qp) | 0; i > 0; i--, acc3--) K.fire(em.pos[0] + R.sym(s[0] / 2) * 0.7, em.pos[1] - 0.05 * k, em.pos[2] + R.sym(s[2] / 2) * 0.7, { seq: R() < 0.5 ? 'pillar' : 'column', life: R.range(1.8, 2.6), s0: 0.55 * k, s1: 0.75 * k * (em.o.height || 1), heat: 0.9 * I, cool: 0.4, fin: 0.2, fout: 0.4, from: 0.1, to: 0.9, fps: 16 });
      ctx.spr.put(SPR.glow, em.pos[0], em.pos[1] + 0.5 * k, em.pos[2], 1.6 * k * Math.sqrt(many), 1, 0.45, 0.15, 0.22 * fl * em.k * I);
      if (em.o.embers !== false) for (let i = R.count(dt * 8 * many * ctx.qp * em.rate); i > 0; i--) K.ember(em.pos[0] + R.sym(s[0] / 2), em.pos[1] + 0.5 * k, em.pos[2] + R.sym(s[2] / 2), R.sym(0.5), R.range(1.5, 3.5) * Math.sqrt(k), R.sym(0.5), { size: R.range(0.012, 0.03) * Math.sqrt(Math.max(1, k)) });
      if (em.o.smoke !== false) { acc2 += dt * 2.5 * Math.sqrt(many) * ctx.qp * em.rate * (typeof em.o.smoke === 'number' ? em.o.smoke : 1); while (acc2 > 1) { acc2--; K.puff(em.pos[0] + R.sym(s[0] / 3), em.pos[1] + 1.3 * k, em.pos[2] + R.sym(s[2] / 3), { v: [0, 1.4, 0], speed: Math.sqrt(k), life: R.range(3, 5), s0: 0.3 * k, s1: 1.4 * k * Math.sqrt(many), color: [0.08, 0.075, 0.07], a: 0.4 * em.k, drag: 0.3, grav: -0.3, wind: 1, fin: 0.25 }); } }
      if (ctx.detail >= 2 && em.k > 0.05) ctx.dist.put(DK.haze, em.pos[0], em.pos[1] + 1.6 * k, em.pos[2], 0.8 * k * Math.sqrt(many), 0.7 * em.k, 0, 0, 0, 0, 1, 0, 1.4, 0.1, 0, 0, 0, 0, sd);
    }, stop: () => { L.remove(); vol?.dispose(); } };
  };

  M.embers = em => ({ update(dt) {
    for (let i = rate(em, em.o.perSec || 14, dt); i > 0; i--) { const q = em.o.pos || em.size ? inBox(em, [2, 0.5, 2]) : add(ctx.camPos, [R.sym(8), R.range(-2, 1), R.sym(8)]); const p = K.ember(q[0], q[1], q[2], R.sym(0.4), R.range(0.5, 1.8), R.sym(0.4), { life: R.range(2, 5), color: em.color || undefined, size: R.range(0.012, 0.03) * em.scale }); p.a = em.k; p.fin = 0.1; }
  } });

  M.sparks = em => {
    let next = 0, left = 0; const L = lightFor(em, em.color || [1, 0.65, 0.3], 6);
    return { update(dt) {
      const steady = em.o.steady || em.o.kind === 'steady' || em.o.kind === 'cut';
      if (!steady) { if ((next -= dt * em.rate) <= 0) { next = (em.o.interval || R.range(0.4, 2.2)); left = R.range(0.1, 0.4); } left -= dt; }
      const on = (steady || left > 0) && em.k > 0.1;
      L.p = em.pos; L.I = on ? 8 * em.scale * (0.5 + R()) : 0;
      if (!on) return;
      const d = em.dir || [0, -1, 0];
      K.sparks(em.pos, em.o.omni ? null : d, (em.o.perSec || (steady ? 60 : 90)) * dt * (steady ? em.rate : 1), { speed: em.o.speed || 4, spread: em.o.spread ?? 0.5, life: 0.9, color: em.color || undefined, color1: em.color ? mul(em.color, 0.4) : undefined });
      const c = em.color || [1, 0.7, 0.4]; ctx.spr.put(SPR.star1, em.pos[0], em.pos[1], em.pos[2], 0.12 * em.scale * (0.6 + R() * 0.6), c[0] * 6, c[1] * 6, c[2] * 6, 1, 1, 0, 0, 1, 0, 0, R() * 6);
      ctx.spr.put(SPR.glow, em.pos[0], em.pos[1], em.pos[2], 0.5 * em.scale, c[0], c[1], c[2], 0.4);
    }, stop: () => L.remove() };
  };

  M.haze = em => ctx.wreck.emitter(em);

  // ------------------------------------------------------------ fog
  M.fog = em => {
    if (em.o.kind === 'haze') return M.haze(em);
    const follow = !em.o.pos, size = em.size || (follow ? [60, 1.5, 60] : [16, 1.2, 16]), f = fogLayer(ctx);
    f.U.uSize.value.set(size[0], size[1], size[2]); let acc = 0;
    return { update(dt) {
      const c = em.color || [0.8, 0.85, 0.88], base = follow ? [ctx.camPos[0], ctx.floorOr(ctx.camPos), ctx.camPos[2]] : em.pos;
      // With a size, `pos` is the centre of the box like every other emitter; without one it sits on the ground.
      let gy = base[1];
      if (!follow && (em.o.center ?? !!em.size)) { const fl = ctx.floorAt(base[0], base[1], base[2]); gy = base[1] - size[1] / 2; if (fl > gy || (em.o.center == null && gy - fl < size[1] * 0.5)) gy = fl; }
      f.mesh.position.set(base[0], gy, base[2]);
      const w = vec(em.o.wind) || ctx.wind, U = f.U; U.uK.value.x = (em.o.density ?? em.o.opacity ?? 0.5) * em.k * (em.o.intensity ?? 1);
      U.uK.value.y += (w[0] * 0.3 + 0.15) * dt * 0.06; U.uK.value.z += (w[2] * 0.3 + 0.05) * dt * 0.06; U.uCol.value.set(c[0], c[1], c[2]);
      const l = ctx.light.at([base[0], gy + 0.5, base[2]]), Lt = ctx.light;
      // Ground fog scatters only part of the light it receives.
      let gk = 1.3; if (Lt.managed) { const mx = Math.max(l[0], l[1], l[2], 1e-4) / Lt.exposure; gk = 0.8 / (1 + mx * 1.5); }
      U.uLit.value.set(l[0] * gk, l[1] * gk, l[2] * gk);
      f.mesh.visible = em.k > 0.001;
      // a few upright wisps give the layer body when seen edge-on
      if (ctx.detail >= 1 && em.o.wisps !== false) { acc += dt * clamp(size[0] * size[2] / 60, 0.5, 4) * ctx.qp; while (acc > 1) { acc--; const sp = Math.min(size[0], 30), sz = Math.min(size[2], 30); const p = K.puff(base[0] + R.sym(sp / 2.4), gy + size[1] * 0.4, base[2] + R.sym(sz / 2.4), { seq: 'wisp', v: [0.3, 0, 0.1], life: 7, s0: 1.5 + size[1], s1: 2.5 + size[1] * 1.5, color: c, a: 0.12 * em.k * (U.uK.value.x * 2), fin: 0.4, fout: 0.5, drag: 0.1, grav: 0, wind: 0.5, grow: 0 }); p.aspect = 0.45; p.rot = 0; p.spin = 0; } }
    }, stop: () => f.dispose() };
  };

  // ------------------------------------------------------------ water
  M.sprinkler = em => {
    const heads = em.o.points ? em.o.points.map(p => vec(p)) : em.size && !em.o.single ? (() => { const out = [], nx = Math.max(1, Math.round(em.size[0] / 3.5)), nz = Math.max(1, Math.round(em.size[2] / 3.5)); for (let i = 0; i < nx; i++) for (let j = 0; j < nz; j++) out.push([em.pos[0] + ((i + 0.5) / nx - 0.5) * em.size[0], em.pos[1], em.pos[2] + ((j + 0.5) / nz - 0.5) * em.size[2]]); return out; })() : null;
    let mist = 0;
    return { update(dt) {
      const H = heads || [em.pos], c = em.color || WATER, per = (em.o.perSec || 260) / Math.sqrt(H.length), rad = em.o.radius || 2.2 * em.scale;
      for (const h of H) {
        const fl = ctx.floorOr([h[0], h[1] - 0.3, h[2]]), fall = Math.max(0.5, h[1] - fl), T = Math.sqrt(2 * fall / 9.8);
        if (ctx.camDist(h) > 45) continue;
        const n = R.count(per * em.rate * em.k * dt * ctx.qp);
        for (let i = 0; i < n; i++) { const a = R() * 6.283, s = rad / T * R.range(0.25, 1.1); K.drop(h[0], h[1] - 0.05, h[2], Math.cos(a) * s, R.range(-0.5, 0.8), Math.sin(a) * s, c, { size: R.range(0.007, 0.013), a: 0.7, add: 0.4, lit: 0.8, k: 2.4, stretch: 0.035, floor: fl, life: T * 1.3, drag: 0.05 }).tile = SPR.streak; }
        if (R() < dt * 12 * ctx.qp) { const a = R() * 6.283, r = R() * rad; const g = K.ring([h[0] + Math.cos(a) * r, fl + 0.01, h[2] + Math.sin(a) * r], UP, 0.02, 0.2, 0.4, c, 1.5, { a: 0.5 }); g.lit = 0.8; }
        mist += dt * 3 * ctx.qp / Math.sqrt(H.length);
        while (mist > 1) { mist--; K.puff(h[0] + R.sym(rad * 0.5), h[1] - R.range(0.3, fall * 0.8), h[2] + R.sym(rad * 0.5), { seq: 'wisp', v: [0, -1, 0], life: 1.6, s0: 0.4, s1: 1.1, color: c, a: 0.1 * em.k, drag: 1, grav: 0.2, fin: 0.3 }); }
      }
      if (H.length && em.k > 0) ctx.rain = Math.max(ctx.rain, 0.6 * em.k);
    } };
  };

  M.drip = em => {
    let next = R() * 0.5;
    return { update(dt) {
      if ((next -= dt * em.rate) > 0 || em.k < 0.1) return;
      next = (em.o.interval || 0.8) * R.range(0.6, 1.4);
      const q = inBox(em), fl = em.o.floorY ?? ctx.floorAt(q[0], q[1] - 0.05, q[2]), c = em.color || WATER;
      K.drop(q[0], q[1], q[2], 0, 0, 0, c, { size: 0.008 * em.scale, a: 0.7, add: 0.6, k: 2, stretch: 0.02, floor: fl, life: 4, drag: 0, die: (p, hit) => {
        if (!hit) return; const r = K.ring([p.x, fl + 0.01, p.z], UP, 0.02, 0.25 * em.scale, 0.8, c, 0.6, { tile: SPR.ripple, a: 0.6 }); r.lit = 0.7;
        for (let i = 0; i < 3; i++) K.drop(p.x, fl + 0.01, p.z, R.sym(0.4), R.range(0.6, 1.2), R.sym(0.4), c, { size: 0.005, a: 0.6, add: 0.6, k: 2, floor: fl, life: 0.4 });
        ctx.rippleSurfaces([p.x, fl, p.z], 0.2, {});
      } });
    } };
  };

  M.waterfall = em => {
    const w = em.o.width || (em.size ? em.size[0] : 1.5 * em.scale); let mist = 0;
    const sheet = ctx.waterSheet?.(em, w);
    return { update(dt) {
      const d = em.dir ? unit([em.dir[0], 0, em.dir[2]], [0, 0, 1]) : [Math.sin(em.o.yaw || 0), 0, Math.cos(em.o.yaw || 0)], side = [-d[2], 0, d[0]];
      const fl = em.o.floorY ?? (em.size && em.size[1] > 0.5 && em.o.height == null ? em.pos[1] - em.size[1] : em.o.height ? em.pos[1] - em.o.height : ctx.floorOr([em.pos[0] + d[0] * 0.5, em.pos[1] - 0.2, em.pos[2] + d[2] * 0.5]));
      const H = Math.max(0.3, em.pos[1] - fl), sp = em.o.speed || 1.5, T = Math.sqrt(2 * H / 9.8), c = em.color || WATER;
      sheet?.update(dt, em.pos, d, w, H, sp, c, em.k * (em.o.intensity ?? 1));
      for (let i = rate(em, 50 * Math.min(4, w), dt); i > 0; i--) { const q = add(em.pos, side, R.sym(w / 2)), s = sp * R.range(0.7, 1.3); K.drop(q[0], q[1], q[2], d[0] * s + R.sym(0.2), R.range(-0.3, 0.3), d[2] * s + R.sym(0.2), c, { size: R.range(0.01, 0.025), a: 0.5 * em.k, add: 0.6, k: 1.8, stretch: 0.04, floor: fl, life: T + 0.2, drag: 0 }); }
      const foot = [em.pos[0] + d[0] * sp * T, fl, em.pos[2] + d[2] * sp * T];
      mist += dt * 8 * Math.min(3, w) * ctx.qp * em.k;
      while (mist > 1) { mist--; const q = add(foot, side, R.sym(w / 2)); K.puff(q[0], fl + 0.2, q[2], { seq: 'wisp', v: [d[0] + R.sym(0.5), 0.8, d[2] + R.sym(0.5)], speed: 1.2, life: R.range(1, 1.8), s0: 0.25 * em.scale, s1: (0.6 + H * 0.12) * em.scale, color: c, a: 0.25, drag: 1.5, grav: -0.1 });
        for (let j = 0; j < 3; j++) K.drop(q[0], fl, q[2], R.sym(1.5), R.range(1, 3), R.sym(1.5), c, { size: 0.015, a: 0.5, add: 0.5, k: 1.5, floor: fl, life: 0.8 }); }
    }, stop: () => sheet?.dispose() };
  };

  // ------------------------------------------------------------ code
  M.code_rain = em => {
    const o = em.o, mode = o.mode || (o.screen ? 'screen' : em.size && em.size.length >= 3 && em.size[2] > 0.05 && !o.w ? 'volume' : o.pos && (o.w || em.size) ? 'plane' : 'volume');
    const opt = { ...o, mode, persist: true, attach: true, seed: o.seed ?? 1 + R.int(90) };
    if (mode === 'plane') { opt.w = o.w || em.size?.[0] || 2; opt.h = o.h || em.size?.[1] || 2; }
    if (mode === 'volume') { opt.size = em.size || [20, 14, 20]; if (!o.pos) opt.follow = true; }
    const h = ctx.codeRain(opt);
    return { inner: h, update() { h.set({ opacity: (em.o.opacity ?? 1) * em.k, pos: mode === 'plane' ? em.pos : undefined }); }, set(p) { const { pos, ...rest } = p; h.set(rest); }, stop: () => h.dispose() };
  };

  // ------------------------------------------------------------ practical lights
  const glowAt = (p, s, c, I, a = 1) => { ctx.spr.put(SPR.glow, p[0], p[1], p[2], s, c[0] * I, c[1] * I, c[2] * I, a); ctx.spr.put(SPR.dot, p[0], p[1], p[2], s * 0.3, c[0] * I * 4 + I, c[1] * I * 4 + I, c[2] * I * 4 + I, a); };
  const safeHz = hz => { const f = ctx.R.settings?.flash ?? 1; return f <= 0 ? 0 : Math.min(hz, TUNE.strobeMaxHz); };

  M.alarm_light = em => {
    const c0 = em.color || [1, 0.06, 0.03], L = lightFor(em, c0, 12), cones = em.o.rotate === false || em.o.kind === 'pulse' ? [] : [lightCone(ctx), lightCone(ctx)];
    return { update() {
      const c = em.color || c0, hz = Math.min(em.o.hz || 1.2, 2.5), I = (em.o.intensity ?? 1) * em.k, fl = 0.3 + 0.7 * (ctx.R.settings?.flash ?? 1);
      let v;
      if (cones.length) {
        const a = em.t * hz * 6.283, len_ = em.o.length || 7;
        cones.forEach((cn, i) => { const d = unit([Math.cos(a + i * Math.PI), -0.15, Math.sin(a + i * Math.PI)]); cn.set(em.pos, d, len_, 0.08, len_ * 0.28, mul(c, 2), 0.9 * I, 0.4); });
        const tc = unit(sub(ctx.camPos, em.pos)); v = 0.35 + 0.65 * Math.abs(tc[0] * Math.cos(a) + tc[2] * Math.sin(a)) ** 4;
        L.p = add(em.pos, [Math.cos(a), -0.3, Math.sin(a)], 0.8);
      } else { v = 0.5 + 0.5 * Math.sin(em.t * hz * 6.283); v = v * v; L.p = em.pos; }
      v = 0.5 + (v - 0.5) * fl; L.c = c; L.I = 30 * v * I * em.scale;
      glowAt(em.pos, 0.6 * em.scale, c, 1.5 * (0.3 + v), I);
    }, stop() { L.remove(); cones.forEach(c => c.dispose()); } };
  };

  M.strobe = em => {
    const c0 = em.color || [0.85, 0.92, 1], L = lightFor(em, c0, 18);
    return { update() {
      const hz = safeHz(em.o.hz || 2.5), c = em.color || c0, fs = ctx.R.settings?.flash ?? 1;
      // Capped at three flashes a second; with flashes off it becomes a dim steady glow.
      const ph = (em.t * hz + (em.o.phase || 0)) % 1, v = hz ? Math.exp(-ph * 9) * fs : 0.15, I = (em.o.intensity ?? 1) * em.k;
      L.p = em.pos; L.c = c; L.I = 80 * v * I * em.scale; if (v > 0.02) glowAt(em.pos, 1.0 * em.scale, c, 1.2 * v, I);
    }, stop: () => L.remove() };
  };

  M.police_lights = em => {
    const A = em.color || [1, 0.05, 0.03], B = color(em.o.color2, [0.05, 0.2, 1]), La = lightFor(em, A, 16), Lb = lightFor(em, B, 16);
    return { update() {
      const fs = ctx.R.settings?.flash ?? 1, I = (em.o.intensity ?? 1) * em.k, t = em.t * Math.min(em.o.hz || 1.4, 1.5) + (em.seed || 0);
      const side = em.dir ? unit(cross(em.dir, UP), [1, 0, 0]) : [Math.cos(em.o.yaw || 0), 0, -Math.sin(em.o.yaw || 0)], w = (em.o.width || 1.1) / 2;
      const ph = t % 1, pat = x => (x < 0.5 ? (Math.sin(x * 4 * Math.PI * 2 - 1.57) * 0.5 + 0.5) ** 2 : 0); // two pulses per side, <= 3 Hz per side
      const soft = x => 0.5 + 0.5 * Math.cos(x * 6.283);
      [[La, A, -1, ph], [Lb, B, 1, (ph + 0.5) % 1]].forEach(([L, c, s, x]) => {
        const v = fs <= 0 ? 0.4 : soft(x) * 0.6 * (1 - fs) + pat(x) * fs, p = add(em.pos, side, s * w);
        L.p = add(p, UP, 0.3); L.I = 45 * v * I * em.scale; glowAt(p, 0.9 * em.scale, c, 0.3 + 2.5 * v, I);
      });
    }, stop() { La.remove(); Lb.remove(); } };
  };

  M.tv_glow = em => {
    const L = lightFor(em, [0.5, 0.65, 1], 6), sd = R.int(1000);
    const pal = [[0.45, 0.6, 1], [0.7, 0.75, 0.9], [0.9, 0.7, 0.55], [0.4, 0.55, 0.9], [0.6, 0.8, 0.7]];
    return { update() {
      const t = em.t, cut = Math.floor(t / 1.7 + hash1(sd) * 3), c = em.color || pal[Math.floor(hash1(cut + sd) * pal.length)];
      const fs = 0.3 + 0.7 * (ctx.R.settings?.flash ?? 1), v = 0.65 + (0.3 * (hash1(cut * 7 + sd) - 0.5) + 0.18 * noise1(t * 6, sd) + 0.06 * noise1(t * 20, sd + 1)) * fs;
      const I = (em.o.intensity ?? 1) * em.k, p = em.dir ? add(em.pos, em.dir, 0.4) : em.pos;
      L.p = p; L.c = c; L.I = 7 * v * I * em.scale;
      if (em.o.glow !== false) ctx.spr.put(SPR.glow, em.pos[0], em.pos[1], em.pos[2], 0.6 * em.scale, c[0], c[1], c[2], 0.35 * v * I);
    }, stop: () => L.remove() };
  };

  M.searchlight = em => {
    const cone = lightCone(ctx), c0 = em.color || [0.85, 0.92, 1], L = lightFor(em, c0, 10); let cur = null;
    return { update(dt) {
      const c = em.color || c0, I = (em.o.intensity ?? 1) * em.k, range = em.o.length || em.o.range || 40, ang = em.o.angle || 0.12;
      let d;
      const tgt = ctx.resolve(em.o.to ?? em.o.target);
      if (tgt) d = unit(sub(tgt, em.pos));
      else {
        const base = em.dir || unit([0, -0.5, 1]), sw = em.o.sweep ?? 0.6, sp = em.o.speed || 0.4;
        const yaw = Math.atan2(base[0], base[2]) + Math.sin(em.t * sp + em.seed) * sw, pit = Math.asin(clamp(base[1], -1, 1)) + Math.sin(em.t * sp * 0.7 + em.seed * 2) * sw * 0.25;
        d = [Math.sin(yaw) * Math.cos(pit), Math.sin(pit), Math.cos(yaw) * Math.cos(pit)];
      }
      if (!cur || !em.o.lag && !tgt) cur = d; else cur = unit(add(cur, sub(d, cur), 1 - Math.exp(-(em.o.lag || 6) * dt)), d);
      const h = ctx.col.ray(add(em.pos, cur, 0.3), cur, range), l = h ? h.t + 0.3 : tgt ? Math.min(range, len(sub(tgt, em.pos)) + 2) : range, r1 = Math.tan(ang) * l;
      cone.set(em.pos, cur, l, em.o.radius || 0.15, r1 + 0.15, mul(c, 1.0), I, 0.5);
      const tc = unit(sub(ctx.camPos, em.pos)), face = Math.max(0, tc[0] * cur[0] + tc[1] * cur[1] + tc[2] * cur[2]) ** 30;
      glowAt(em.pos, (0.5 + face * 3) * em.scale, c, 1 + face * 3 * K.flashK(), I);
      if (h) { const q = add(h.pos, h.normal, 0.05); ctx.spr.put(SPR.glow, q[0], q[1], q[2], r1 * 1.5, c[0], c[1], c[2], 0.5 * I, 1, 2, h.normal[0], h.normal[1], h.normal[2]); L.p = add(h.pos, h.normal, 1.5); L.I = 25 * I; L.range = Math.max(6, r1 * 4); } else L.I = 0;
      L.c = c;
    }, stop() { cone.dispose(); L.remove(); } };
  };

  M.god_rays = em => {
    const n = em.o.count || (em.size ? clamp(Math.round(em.size[0] * em.size[2] / 6), 2, 7) : 1);
    const d0 = em.dir || [0, -1, 0];
    // rays start spread across the upstream face of the box
    const bx = em.size || [2 * em.scale, 0.5, 2 * em.scale], ax = Math.abs(d0[0]) > Math.abs(d0[2]) ? 2 : 0;
    const spread = i => { const o = [0, 1, 2].map(j => R.sym(bx[j] * 0.4) - d0[j] * bx[j] * 0.4); o[ax] = ((i + R.range(0.2, 0.8)) / n - 0.5) * bx[ax]; return o; };
    const rays = Array.from({ length: n }, (_, i) => ({ cone: lightCone(ctx, { tight: 0.3 }), off: n > 1 ? spread(i) : [0, 0, 0], r: R.range(0.6, 1.3), ph: R() * 10 + i }));
    const motes = em.o.motes === false ? null : moteField(ctx, { box: [3, 3, 3], count: 120, size: 0.008, alpha: 1, turb: 0.2, freq: 0.3, vel: [0.02, -0.03, 0.01], add: 1, lit: 0, twinkle: 0.8, tile: SPR.glow });
    return { update(dt) {
      const d = em.dir || (em.o.to ? unit(sub(ctx.resolve(em.o.to) || em.pos, em.pos), [0, -1, 0]) : unit(mul(ctx.light.sunDir, -1))), l = em.o.length || (em.o.to ? len(sub(ctx.resolve(em.o.to) || em.pos, em.pos)) : em.size ? Math.max(4, Math.abs(d[0]) * em.size[0] + Math.abs(d[1]) * em.size[1] + Math.abs(d[2]) * em.size[2]) : 8);
      const r0 = em.o.radius || (n > 1 ? 0.35 : 0.8) * em.scale, S = ctx.light.sun, c = em.color || (S[0] + S[1] > 0.01 ? mul(S, 1 / Math.max(0.01, ...S)) : [1, 0.95, 0.85]), I = (em.o.intensity ?? 1) * em.k;
      for (const r of rays) { const rr = r0 * (n > 1 ? r.r : 1); r.cone.set(add(em.pos, r.off), d, l * 1.3, rr, rr * (em.o.spread || 1.6), mul(c, 0.9), 0.5 * I * (0.8 + 0.2 * noise1(em.t * 0.3 + r.ph, 4)), 0.8); }
      if (motes) { const s = Math.max(r0 * 2, Math.min(l, 6)); motes.U.uBox.value.set(em.size ? em.size[0] : s, Math.min(l, 8) * 0.7, em.size ? em.size[2] : s); motes.update(dt, add(em.pos, d, l * 0.4), I, mul(c, 1.5)); }
    }, stop() { rays.forEach(r => r.cone.dispose()); motes?.dispose(); } };
  };

  // ------------------------------------------------------------ energy
  M.electric_arc = em => {
    const c0 = em.color || [0.45, 0.65, 1], L = lightFor(em, c0, 8); let segs = [], next = 0, gate = 0, on = true;
    return { update(dt) {
      const c = em.color || c0, a = em.pos, b = ctx.resolve(em.o.to) || add(a, em.dir || UP, em.o.length || 1), I = (em.o.intensity ?? 1) * em.k;
      if (em.o.interval || em.o.intermittent) { if ((gate -= dt) <= 0) { on = !on; gate = on ? R.range(0.15, 0.6) : (em.o.interval || 1) * R.range(0.5, 1.5); } }
      if (!on || I < 0.01) { L.I = 0; return; }
      if ((next -= dt) <= 0) { next = 0.045; segs = []; for (let i = 0; i < (em.o.count || 2); i++) segs.push(...boltTree(a, b, R, { jag: em.o.jag ?? 0.12, levels: 6, forks: 2 })); if (R() < 0.3) K.sparks(R() < 0.5 ? a : b, null, 3, { speed: 3, color: [0.8, 0.9, 1], color1: c, life: 0.4 }); }
      const f = (0.6 + 0.4 * R()) * I, w = (em.o.width || 0.025) * em.scale;
      for (const s of segs) ctx.rib.strip(s.pts, w * 2.4 * s.w, mul(c, 3.5), f, PROF.bolt);
      glowAt(a, 0.25 * em.scale, c, 1.0 * f); glowAt(b, 0.25 * em.scale, c, 1.0 * f);
      L.p = mul(add(a, b), 0.5); L.c = c; L.I = 18 * f * em.scale;
    }, stop: () => L.remove() };
  };

  M.laser = em => {
    const c0 = em.color || [1, 0.08, 0.05], L = lightFor(em, c0, 5); let burn = 0;
    return { update(dt) {
      const c = em.color || c0, a = em.pos, I = (em.o.intensity ?? 1) * em.k; if (I < 0.01) { L.I = 0; return; }
      let b = ctx.resolve(em.o.to), n = null; const cut = em.o.cut ?? em.o.kind === 'cut';
      let d = b ? unit(sub(b, a)) : em.dir || [0, 0, 1];
      if (!b || em.o.collide) { const max = b ? len(sub(b, a)) : em.o.length || 60, h = ctx.col.ray(a, d, max); if (h) { b = h.pos; n = h.normal; } else b = b || add(a, d, max); }
      const w = (em.o.width || (cut ? 0.03 : 0.012)) * em.scale, f = I * (0.85 + 0.15 * Math.sin(em.t * 50));
      ctx.rib.seg(a, b, w * 3, w * 3, mul(c, cut ? 8 : 4), f, f, PROF.laser);
      if (cut) ctx.rib.seg(a, b, w * 10, w * 10, c, 0.15 * f, 0.15 * f, PROF.soft);
      glowAt(a, w * 8, c, 1.2, I); glowAt(b, w * (cut ? 12 : 10), c, 1.5, I);
      L.p = add(b, d, -0.3); L.c = c; L.I = (cut ? 25 : 2) * f;
      if (cut) {
        const back = n || mul(d, -1);
        K.sparks(b, back, 70 * dt * I, { speed: 6, spread: 0.7, life: 0.8 });
        if (R() < dt * 10) K.puff(b[0], b[1], b[2], { seq: 'wisp', v: back, speed: 1, life: 1.5, s0: 0.05, s1: 0.5, color: [0.3, 0.3, 0.3], a: 0.3, grav: -0.5 });
        if ((burn -= dt) <= 0) { burn = 0.08; const g = K.glow(b[0], b[1], b[2], w * 3, [1, 0.4, 0.1], 5, 1.5, { tile: SPR.glow }); K.rgb1(g, [0.6, 0.05, 0.01], 1); }
      }
    }, stop: () => L.remove() };
  };

  // ------------------------------------------------------------ wind-blown litter
  M.wind_debris = em => {
    const kind = em.o.kind || 'mixed', items = [], n = Math.round((em.o.count || 60) * clamp(ctx.qp, 0.3, 1.2));
    const box = em.size || [16, 4, 16], follow = !em.o.pos;
    const centre = () => (follow ? [ctx.camPos[0] + ctx.camFwd[0] * box[0] * 0.35, ctx.camPos[1], ctx.camPos[2] + ctx.camFwd[2] * box[2] * 0.35] : em.pos);
    const spawn = (it, init) => {
      const c = centre(), w = wind(), wd = unit([w[0], 0, w[2]], [1, 0, 0]);
      let x = c[0] + R.sym(box[0] / 2), z = c[2] + R.sym(box[2] / 2);
      if (!init) { x = c[0] - wd[0] * box[0] * 0.5 - wd[2] * R.sym(box[2] / 2); z = c[2] - wd[2] * box[2] * 0.5 + wd[0] * R.sym(box[0] / 2); }
      const g = ctx.floorAt(x, (follow ? c[1] : c[1] + box[1] / 2) + 1, z); it.g = isFinite(g) ? g : c[1] - 1;
      it.p = [x, it.g + (R() < 0.5 ? R() * 0.5 : R() * box[1] * 0.7), z]; it.v = [0, 0, 0]; it.ph = R() * 100; it.rot = R() * 6; it.t = 0;
      const r = R(); it.k = kind === 'mixed' ? (r < 0.35 ? 0 : r < 0.8 ? 1 : 2) : kind === 'paper' ? 0 : kind === 'leaves' ? 1 : 2;
      it.s = [R.range(0.1, 0.16), R.range(0.06, 0.1), R.range(0.02, 0.04)][it.k] * em.scale;
      it.c = em.color || [[0.9, 0.88, 0.82], [[0.45, 0.25, 0.06], [0.3, 0.28, 0.08], [0.5, 0.35, 0.1]][R.int(3)], [0.12, 0.11, 0.1]][it.k];
      return it;
    };
    const wind = () => { const w = vec(em.o.wind) || (em.dir ? mul(em.dir, em.o.speed || 5) : ctx.wind); return len(w) < 0.5 ? [4, 0, 1.5] : w; };
    let dust = 0;
    return { update(dt) {
      if (!items.length) for (let i = 0; i < n; i++) items.push(spawn({}, true));
      const w = wind(), gust = 0.6 + 0.6 * Math.max(0, noise1(em.t * 0.35, 5) + 0.3), c = centre();
      for (const it of items) {
        it.t += dt; const lift = noise1(it.t * 1.5 + it.ph, 2), drag = it.k === 2 ? 1.5 : 2.5, kk = 1 - Math.exp(-drag * dt);
        const tv = [w[0] * gust + noise1(it.t + it.ph, 3) * 2, lift * 3 * gust - (it.k === 2 ? 1.5 : 0.3), w[2] * gust + noise1(it.t + it.ph, 4) * 2];
        for (let j = 0; j < 3; j++) { it.v[j] += (tv[j] - it.v[j]) * kk; it.p[j] += it.v[j] * dt; }
        if (it.p[1] < it.g + 0.02) { it.p[1] = it.g + 0.02; it.v[1] = Math.abs(it.v[1]) * 0.3 + (R() < 0.05 ? 2 * gust : 0); it.v[0] *= 0.92; it.v[2] *= 0.92; }
        it.rot += dt * (3 + len(it.v)) * (it.k === 2 ? 0.2 : 1);
        const dx = it.p[0] - c[0], dz = it.p[2] - c[2], far = Math.max(Math.abs(dx) / (box[0] / 2), Math.abs(dz) / (box[2] / 2));
        if (far > 1.15 || it.t > 20) { spawn(it, false); continue; }
        const a = em.k * smooth(0, 0.5, it.t) * (1 - smooth(0.85, 1.15, far));
        const tumble = Math.abs(Math.cos(it.rot * 1.3)) * 0.8 + 0.2;
        ctx.spr.put(it.k === 0 ? SPR.pixel : it.k === 1 ? SPR.leaf : SPR.chip, it.p[0], it.p[1] + it.s * 0.5, it.p[2], it.s, it.c[0], it.c[1], it.c[2], a, 0, 0, 0, 1, 0, 0, it.rot, 1, it.k === 0 ? tumble * 1.3 : tumble);
      }
      if (kind !== 'leaves' && kind !== 'paper') { dust += dt * 1.5 * ctx.qp * gust; while (dust > 1) { dust--; const x = c[0] + R.sym(box[0] / 3), z = c[2] + R.sym(box[2] / 3), g = ctx.floorAt(x, c[1] + 1, z); if (isFinite(g)) { const p = K.puff(x, g + 0.4, z, { seq: 'wisp', v: mul(w, gust), life: 3, s0: 0.8, s1: 2.2, color: [0.5, 0.47, 0.42], a: 0.1 * em.k, drag: 0.2, grav: 0, fin: 0.4, wind: 1 }); p.aspect = 0.5; p.rot = 0; p.spin = 0; } } }
    } };
  };
  return M;
}
