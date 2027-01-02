// One-shot combat and environment effects. Each takes a normalised event `e` (see index.js).
import { TUNE } from './tuning.js';
import { SPR } from './textures.js';
import { HOT, WARM } from './kit.js';
import { MASONRY } from './wreck.js';
import { SURF, surfaceOf, add, mul, mix, unit, sub, len, cross, dot, clamp, hex } from './util.js';

const UP = [0, 1, 0];
const BLOOD = [0.16, 0.004, 0.004], BLOOD_MIST = [0.2, 0.008, 0.006];
const WATER = [0.75, 0.85, 0.9];
const BRASS = [1.0, 0.72, 0.32];
const GUNS = { // size, length, petals, smoke, light
  pistol: [0.8, 0.8, 0, 1, 0.8], deagle: [1.35, 1.3, 1, 1.6, 1.4], smg: [0.85, 1, 0, 0.6, 0.8], rifle: [1.15, 1.5, 1, 0.8, 1.1],
  shotgun: [1.6, 1.4, 0, 2.5, 1.6], minigun: [1.3, 1.7, 1, 0.35, 1.2],
};
const reflect = (d, n) => add(d, n, -2 * dot(d, n));
const chipKind = s => (s === 'wood' ? 'splinter' : s === 'glass' ? 'shard' : s === 'plaster' || s === 'tile' || s === 'metal' ? 'flake' : s === 'paper' ? 'paper' : 'rock');

export function effects(ctx, K) {
  const R = ctx.rng, E = {};
  const _d = [0, 0, 0];

  // ------------------------------------------------------------ guns
  function muzzle(e, big) {
    const w = String(e.o.weapon || e.actor?.weapon || '').replace('dual_', '');
    if (w === 'lightning_rifle') return ctx.spawn('electric', { ...e.o, kind: 'rifle' });
    const G = GUNS[w] || (big ? GUNS.deagle : [1, 1, 0, 1, 1]);
    const k = (GUNS[w] ? G[0] * (big && w !== 'minigun' ? 1.1 : 1) : big ? 1.5 : 1) * e.scale * R.range(0.85, 1.15);
    const p = ctx.muzzleOf(e) || e.pos, d = e.dir || [0, 0, 1], c = e.color || [1, 0.5, 0.16];
    const s = TUNE.muzzleSizeM * k, L = s * 1.9 * G[1], life = ctx.flashLife(TUNE.muzzleFlashSec * (big ? 1.3 : 1)), I = 4 * K.flashK();
    const [x, y, z] = p;
    // side flame, front star, hot core, halo
    K.axis(K.glow(x, y, z, s * 0.55, c, I, life, { tile: R() < 0.5 ? SPR.flame1 : SPR.flame2, fout: 0.7 }), d, L, L * 1.15, 3);
    K.axis(K.glow(x, y, z, s * 0.25, [1, 0.75, 0.4], I * 1.2, life, { tile: SPR.flame1, fout: 0.7 }), d, L * 0.6, L * 0.7, 3);
    const q = add(p, d, s * 0.25);
    K.glow(q[0], q[1], q[2], s * 0.75, c, I * 0.8, life, { tile: R() < 0.5 ? SPR.star1 : SPR.star2, fout: 0.7 });
    K.glow(q[0], q[1], q[2], s * 0.25, [1, 0.85, 0.6], I * 1.5, life, { tile: SPR.dot });
    K.glow(q[0], q[1], q[2], s * 2.2, c, 0.5 * K.flashK(), life * 1.3);
    if (G[2]) { // muzzle brake side jets
      const side = unit(cross(d, UP), [1, 0, 0]);
      for (const sg of [-1, 1]) K.axis(K.glow(x, y, z, s * 0.22, c, I * 0.7, life, { tile: SPR.flame1 }), unit(add(mul(side, sg), d, 0.5)), s * 0.9, s, 3);
    }
    K.light(add(p, d, 0.3), c, TUNE.muzzleLight * G[4] * e.scale, Math.max(life, 0.06), TUNE.muzzleLightRangeM * (0.7 + 0.3 * k));
    for (let i = K.n(TUNE.muzzleSmoke * G[3]); i > 0; i--)
      K.puff(q[0], q[1], q[2], { seq: 'wisp', v: R.cone(d, 0.08), speed: R.range(1.5, 4), life: R.range(0.8, 1.6), s0: 0.05 * k, s1: R.range(0.25, 0.45) * k, color: [0.75, 0.75, 0.75], a: 0.22, drag: 4, grav: -0.3 });
    if (big || R() < 0.3) K.sparks(q, d, big ? 6 : 2, { speed: 12, spread: 0.12, life: 0.12, size: 0.006, grav: 2 });
    if (big && ctx.detail >= 2) K.wave({ kind: 'ring', pos: add(p, d, 0.2), normal: d, r0: 0.05, r1: 0.45 * k, life: ctx.flashLife(0.18), str: 0.8, width: 0.15 });
    if (e.o.shell) E.shell({ ...e, pos: add(p, d, -0.25), dir: unit(add(unit(cross(d, UP), [1, 0, 0]), UP, 0.6)) });
  }
  E.muzzle = e => muzzle(e, false);
  E.muzzle_big = e => muzzle(e, true);

  E.shell = e => {
    if (!ctx.on('shells')) return;
    const w = String(e.o.weapon || ''); const d = e.dir || unit([R.sym(), 0.8, R.sym()]);
    const v = mul(R.cone(d, 0.06), TUNE.shellSpeedMps * R.range(0.8, 1.25));
    const shot = /shotgun/.test(w), sz = /rifle|minigun/.test(w) ? 0.05 : shot ? 0.065 : 0.03;
    const b = ctx.debris.add('shell', e.pos[0], e.pos[1], e.pos[2], v[0], v[1] + 0.8, v[2], sz, shot ? [0.6, 0.05, 0.04] : BRASS);
    if (shot) { b.sx *= 1.4; b.sy *= 1.4; }
  };
  E.brass_rain = e => {
    const n = Math.round((e.o.count || 40 * clamp(e.scale, 0.1, 3)) * clamp(ctx.qd, 0.3, 1.2)), sz = e.size || [1.5 * e.scale, 0.5, 1.5 * e.scale], dur = e.o.dur ?? 1.5;
    for (let i = 0; i < n; i++) { const b = ctx.debris.add('shell', e.pos[0] + R.sym(sz[0] / 2), e.pos[1] + R.sym(sz[1] / 2), e.pos[2] + R.sym(sz[2] / 2), R.sym(1), R.range(-1, 1.5), R.sym(1), 0.04, BRASS); b.age = -R() * dur; }
  };

  E.tracer = e => {
    const a = e.pos; let b = e.to;
    if (!b) { const d = e.dir || [0, 0, 1], h = ctx.col.ray(a, d, 80); b = h ? h.pos : add(a, d, 80); }
    const D = len(sub(b, a)); if (D < 0.3) return;
    const d = unit(sub(b, a)), c = e.color || (e.o.hostile ? [1, 0.4, 0.18] : [1, 0.7, 0.38]);
    const sp = e.o.speed || TUNE.tracerSpeedMps, L = Math.min(D, (e.o.length || TUNE.tracerLengthM) * e.scale), w = TUNE.tracerWidthM * e.scale;
    // In deep slow motion a hitscan tracer would crawl; keep it brief in real time.
    const speed = sp / Math.max(0.05, Math.min(1, ctx.timeScale * 1.5)) ;
    const dur = (D + L) / speed; let t = Math.min(D, L) * 0.6 / speed; // visible on the first frame
    ctx.task(dur, dt => {
      t += dt; const head = Math.min(D, t * speed), tail = Math.max(0, t * speed - L); if (tail >= D) return true;
      const m = (head + tail) / 2, hl = (head - tail) / 2;
      ctx.spr.put(SPR.streak, a[0] + d[0] * m, a[1] + d[1] * m, a[2] + d[2] * m, w, c[0] * 8, c[1] * 8, c[2] * 8, 1, 1, 1, d[0], d[1], d[2], hl);
      ctx.spr.put(SPR.glow, a[0] + d[0] * m, a[1] + d[1] * m, a[2] + d[2] * m, w * 4, c[0], c[1], c[2], 0.35, 1, 1, d[0], d[1], d[2], hl);
    });
    // faint vapour line left in the air
    if (ctx.detail >= 2 && e.o.wake !== false && D > 3 && R() < 0.5) {
      const l = Math.min(D, 25), p = K.glow(a[0], a[1], a[2], 0.02, [0.8, 0.8, 0.8], 1, 0.35, { tile: SPR.bar, s1: 0.05, a: 0.05 }); K.axis(p, d, l, l, 3);
    }
  };

  // ------------------------------------------------------------ impacts
  function hole(e, s, n) {
    const S = SURF[s]; if (!S.hole || e.o.decal === false) return;
    if (ctx.dup('hole', e.pos)) return;
    const tint = s === 'brick' ? [1.0, 0.62, 0.5] : undefined;
    ctx.decals.add(S.hole, e.pos, n, { scale: e.scale * R.range(0.8, 1.25) * (TUNE.holeSizeM / 0.11), color: tint, owner: e.owner });
  }
  E.bullet_hole = e => { const h = ctx.surface(e); hole({ ...e, pos: h.pos, owner: h.owner }, h.surf, h.n); };

  E.impact = e => {
    const h = ctx.surface(e), s = h.surf, S = SURF[s], n = h.n, p = h.pos, k = e.scale;
    const d = e.dir || mul(n, -1), out = unit(mix(reflect(d, n), n, 0.55), n), q = add(p, n, 0.03);
    if (s === 'flesh') return E.blood({ ...e, pos: p, dir: d });
    if (s === 'water') return E.splash({ ...e, pos: p, scale: k * 0.45 });
    ctx.mark('impact', p);
    // Under sustained fire thin out each hit so the frame stays readable and affordable.
    const lod = ctx.crowd(p) * (ctx.camDist(p) > 40 ? 0.5 : 1);
    const dust = e.color || S.dust, chip = S.chip;
    if (S.spark) {
      K.sparks(q, out, TUNE.impactSparks * S.spark * k * lod, { speed: 7, spread: 0.55, life: 0.45 });
      if (S.spark > 0.5 || R() < 0.5) { K.glow(q[0], q[1], q[2], 0.16 * k * (0.5 + S.spark * 0.5), HOT, 6, 0.07, { tile: SPR.star1 }); K.glow(q[0], q[1], q[2], 0.4 * k, WARM, 0.8 * Math.min(1, S.spark + 0.2), 0.08); }
      if (s === 'metal') { K.light(add(p, n, 0.2), WARM, 5, 0.08, 4); const g = K.glow(q[0], q[1], q[2], 0.025 * k, [1, 0.4, 0.1], 5, 0.8, { tile: SPR.dot }); K.flat(g, n); }
    }
    if (MASONRY.has(s)) {
      ctx.wreck.impact(s, p, n, out, k, lod, ctx.haze(S.dusty), e.color);
      if (ctx.wreck.craters.strike(h, p, n, d, k, e.o)) return;
    } else if (S.dusty > 0.05) {
      // fast jet of pulverised material, then a slower hanging cloud
      const air = ctx.haze(S.dusty), dk = Math.sqrt(k), body = Math.min(1, 0.4 + S.dusty * 0.5);
      const jet = K.mote(SPR.jet, q[0], q[1], q[2], 0.28, 0.1 * k, 0.24 * k, dust, { a: 0.7 * Math.min(1, S.dusty) * (0.5 + 0.5 * air), grow: 2, fout: 0.8, k: 1.15 });
      K.axis(jet, out, 0.25 * k, R.range(0.6, 1.0) * k * (0.6 + S.dusty * 0.4), 3);
      // the dense heart of the burst, gone in a moment
      K.puff(q[0], q[1], q[2], { v: R.cone(out, 0.2), speed: R.range(3, 5) * dk, life: R.range(0.45, 0.7), s0: 0.08 * k, s1: R.range(0.3, 0.42) * dk, color: dust, k: 1.1, a: TUNE.impactDustOpacity * 1.3 * body * (0.4 + 0.6 * air), drag: 6, grav: 0.4, grow: 5, fin: 0.03, dust: 0.5, erode: 0.4 });
      for (let i = K.n1(TUNE.impactDust * S.dusty * lod * (0.4 + 0.6 * air)); i > 0; i--)
        K.puff(q[0], q[1], q[2], { v: R.cone(out, 0.4), speed: R.range(1, 4) * dk, life: R.range(1.2, 2.4), s0: 0.12 * dk, s1: R.range(0.45, 0.8) * dk * (0.7 + S.dusty * 0.3), color: dust, k: 1.1, a: TUNE.impactDustOpacity * (0.6 + 0.4 * lod) * body * air, drag: 4.5, grav: 0.2, grow: 4, fin: 0.05, fout: 0.7, seq: i % 2 ? 'wisp' : 'smoke', dust: 0.9, erode: 0.3 });
      // sustained fire on masonry fills the air with a hanging haze
      if (S.dusty >= 1 && ctx.throttle('haze', 0.3 / Math.max(0.3, ctx.qp))) K.puff(q[0] + out[0] * 0.3, q[1] + out[1] * 0.3, q[2] + out[2] * 0.3, { seq: 'wisp', v: out, speed: 0.8, life: R.range(4, 6), s0: 0.5 * dk, s1: R.range(1.6, 2.4) * dk, color: dust, a: 0.2 * S.dusty, drag: 1.5, grav: -0.03, fin: 0.25, erode: 0.1, dust: 1 });
      if (S.hard > 0.3 && lod > 0.4) {
        K.grit(q, out, TUNE.impactGrit * S.dusty * dk * lod * (0.4 + 0.6 * air), mix(chip, dust, 0.6).map(v => v * 1.6), { speed: 5 * dk, spread: 0.4 });
      }
    }
    if (S.chips > 0 && s !== 'fabric' && s !== 'carpet' && !MASONRY.has(s)) {
      const big = s === 'stone' ? 1.8 : s === 'glass' ? 1.6 : 1;
      K.chips(chipKind(s), q, out, TUNE.impactChips * S.chips * k * lod, chip, { speed: 4.5, spread: 0.5, size: (s === 'paper' ? 0.05 : 0.016) * big * Math.sqrt(k), up: 0.8 });
    }
    if (s === 'glass') { for (let i = K.n(4); i > 0; i--) { const g = K.glow(q[0], q[1], q[2], 0.05, [0.8, 1, 1], 3, R.range(0.2, 0.5), { tile: SPR.glint }); K.velv(g, R.cone(out, 0.7), R.range(1, 3)); g.grav = 9; } }
    if (s === 'fabric' || s === 'carpet' || s === 'paper') for (let i = K.n(5); i > 0; i--) { const f = K.mote(SPR.chip, q[0], q[1], q[2], R.range(0.6, 1.2), 0.012, 0.01, chip, { v: R.cone(out, 0.6), speed: R.range(1, 3), drag: 4, grav: 2, spin: 8 }); f.flutter = 3; }
    if (h.hit || e.normal) hole({ ...e, pos: p, owner: h.owner }, s, n);
    if (h.col || e.o.obj) ctx.chipAt(h, p, n, d, e.o);
  };

  E.sparks = e => {
    const d = e.dir || e.normal || UP, k = e.scale, c = e.color;
    const dupd = ctx.seen('impact', e.pos);
    K.sparks(e.pos, e.o.omni ? null : d, (e.o.count || 22) * k * (dupd ? 0.4 : 1), { speed: e.o.speed || 6 * Math.sqrt(k), spread: e.o.spread ?? 0.6, life: e.o.dur || 0.7, color: c, color1: c ? mul(c, 0.5) : undefined });
    if (dupd) return;
    const [x, y, z] = e.pos; K.glow(x, y, z, 0.25 * k, c || HOT, 6, 0.1, { tile: SPR.star2 }); K.glow(x, y, z, 0.7 * k, c || WARM, 0.8, 0.15);
    K.light(add(e.pos, d, 0.2), c || WARM, 10 * k, 0.2, 6, { flicker: 0.5 });
    for (let i = K.n(4 * k); i > 0; i--) { const v = R.cone(d, 0.7); K.ember(x, y, z, v[0] * 2, v[1] * 2, v[2] * 2, { grav: 3, life: R.range(0.6, 1.4), color: c }); }
  };

  E.crater = e => ctx.wreck.craters.open(e);
  E.dust = e => {
    if (e.o.kind === 'crater') return E.crater(e);
    const k = e.scale, s = surfaceOf(e.o.surface, 'concrete'), c = e.color || SURF[s].dust, d = e.dir || e.normal;
    const fl = ctx.floorAt(e.pos[0], e.pos[1] + 0.1, e.pos[2]), low = e.pos[1] - fl < 0.3;
    const air = e.o.opacity != null ? 1 : ctx.haze(2 * k);
    if (MASONRY.has(s)) return ctx.wreck.puff(e, s, air);
    for (let i = K.n1((e.o.count || 5) * Math.sqrt(k) * (0.5 + 0.5 * air)); i > 0; i--) {
      let v = d ? R.cone(d, 0.5) : R.dir(); if (!d && low) v = unit([v[0], Math.abs(v[1]) * 0.4, v[2]]);
      const j = e.size ? [R.sym(e.size[0] / 2), R.sym(e.size[1] / 2), R.sym(e.size[2] / 2)] : [R.sym(0.15 * k), R.sym(0.1 * k), R.sym(0.15 * k)];
      K.puff(e.pos[0] + j[0], e.pos[1] + j[1] + (low ? 0.15 * k : 0), e.pos[2] + j[2], { seq: i % 3 ? 'wisp' : 'smoke', v, speed: R.range(0.6, 2.2) * k, life: (e.o.dur || 2.4) * R.range(0.7, 1.3), s0: 0.18 * k, s1: R.range(0.6, 1.0) * k, color: c, a: e.o.opacity ?? 0.42 * air, drag: 2.5, grav: -0.05, floor: fl + 0.1, fin: 0.1, fout: 0.7, dust: 1 });
    }
  };

  E.land_dust = e => {
    const k = e.scale, [x, , z] = e.pos, fl = ctx.floorAt(x, e.pos[1] + 0.3, z), y = isFinite(fl) ? fl : e.pos[1];
    const s = surfaceOf(e.o.surface || ctx.col.groundMat(x, y, z));
    if (s === 'water' || ctx.wet > 0.5) E.splash({ ...e, pos: [x, y, z], scale: k * 0.6 });
    if (s === 'water') return;
    const c = e.color || SURF[s].dust, n = K.n1(8 + 4 * k), amt = clamp(0.4 + SURF[s].dusty * 0.5, 0.4, 1.1) * (ctx.wet > 0.5 ? 0.3 : 1);
    for (let i = 0; i < n; i++) {
      const a = (i / n) * 6.283 + R.sym(0.3), v = [Math.cos(a), 0.12, Math.sin(a)];
      K.puff(x + v[0] * 0.25 * k, y + 0.12 * k, z + v[2] * 0.25 * k, { seq: i % 2 ? 'wisp' : 'smoke', v, speed: R.range(1.8, 3.2) * k, life: R.range(0.9, 1.6) * (0.8 + k * 0.3), s0: 0.12 * k, s1: R.range(0.4, 0.65) * k, color: c, a: 0.34 * amt, drag: 3.5, grav: -0.1, floor: y + 0.08, dust: 0.8 });
    }
    if (k > 1.1) K.chips(chipKind(s), [x, y + 0.05, z], UP, 8 * k, SURF[s].chip, { speed: 3.5 * k * 0.7, spread: 0.6, size: 0.015, jitter: 0.3 });
  };

  E.footstep = e => {
    const [x, , z] = e.pos, fl = ctx.floorAt(x, e.pos[1] + 0.3, z), y = isFinite(fl) ? fl : e.pos[1], k = e.scale;
    const s = surfaceOf(e.o.surface || e.actor?.surface || ctx.col.groundMat(x, y, z));
    if (s === 'water' || ctx.wet > 0.3 || e.o.wet) {
      K.ring([x, y + 0.01, z], UP, 0.05, 0.35 * k, 0.7, WATER, 0.25, { tile: SPR.ripple });
      for (let i = K.n(5); i > 0; i--) K.drop(x + R.sym(0.08), y + 0.02, z + R.sym(0.08), R.sym(0.8), R.range(0.8, 1.8) * k, R.sym(0.8), WATER, { size: 0.008, a: 0.5, add: 0.4, floor: y, life: 0.6 });
      return;
    }
    const S = SURF[s]; if (S.dusty < 0.5 && !e.o.force) { if (R() < 0.6) return; }
    for (let i = K.n1(1.5 * S.dusty + 0.5); i > 0; i--) K.puff(x + R.sym(0.08), y + 0.06, z + R.sym(0.08), { seq: 'wisp', v: [R.sym(1), 0.4, R.sym(1)], speed: 0.5, life: R.range(0.6, 1), s0: 0.05, s1: 0.22 * k, color: e.color || S.dust, a: 0.16, drag: 3 });
  };

  // ------------------------------------------------------------ breakage
  function burst(s, o) {
    const S = SURF[s] || SURF.concrete, k = o.scale || 1, p = o.pos, box = o.size || [0.5 * k, 0.5 * k, 0.5 * k], d = o.dir;
    const c = o.color || S.dust, fl = ctx.floorAt(p[0], p[1], p[2]);
    const vol = box[0] * box[1] * box[2], area = Math.sqrt(box[0] * box[1] + box[1] * box[2] + box[0] * box[2]);
    const at = () => [p[0] + R.sym(box[0] / 2), p[1] + R.sym(box[1] / 2), p[2] + R.sym(box[2] / 2)];
    const dirn = () => (d ? R.cone(d, 0.55) : R.dir());
    if (s === 'glass') {
      const n = clamp(area * 30, 10, 120);
      K.chips('shard', p, d, n * (o.shattered ? 0.6 : 1), [1, 1, 1], { speed: 3, spread: 0.6, size: 0.035 * clamp(k, 0.6, 1.5), box, up: 0.5 });
      for (let i = K.n(clamp(area * 14, 8, 60)); i > 0; i--) { const q = at(), g = K.glow(q[0], q[1], q[2], R.range(0.03, 0.09), [0.75, 0.95, 1], 4, R.range(0.4, 1.1), { tile: SPR.glint, delay: R() * 0.15 }); K.velv(g, dirn(), R.range(0.5, 3.5)); g.grav = 9.8; g.flick = 0.9; }
      for (let i = K.n(clamp(area * 3, 2, 10)); i > 0; i--) { const q = at(); K.mote(SPR.mist, q[0], q[1], q[2], R.range(0.5, 1), 0.2 * k, 0.7 * k, [0.8, 0.95, 1], { v: dirn(), speed: 1.5, drag: 2, grav: 3, a: 0.5, add: 0.5, grow: 2 }); }
      return;
    }
    if (s === 'water') return E.splash({ pos: p, scale: k, o: {} });
    const air = o.shattered ? 1 : ctx.blazing(p) ? 0 : ctx.haze(o.chip ? 0.7 : 1 + area * 2);
    if (MASONRY.has(s)) return ctx.wreck.burst(s, { ...o, size: box }, air);
    const nd = clamp(3 + area * 4, 3, 22) * S.dusty * (o.chip ? 0.35 : 1) * (o.chip ? ctx.crowd(p) : 1) * (0.5 + 0.5 * air);
    for (let i = K.n(nd); i > 0; i--) {
      const q = at(), sz = clamp(0.35 + area * 0.35, 0.35, 2.2) * (o.chip ? 0.6 : 1);
      K.puff(q[0], q[1], q[2], { seq: i % 3 ? 'wisp' : 'smoke', v: dirn(), speed: R.range(0.8, 3.5), life: R.range(1.6, 3.4), s0: sz * 0.3, s1: sz * R.range(1.0, 1.7), color: c, a: (o.chip ? 0.42 : 0.5) * air, drag: 2.5, grav: 0.1, floor: fl + sz * 0.3, delay: R() * 0.12, fout: 0.7, dust: 0.9 });
    }
    if (S.hard >= 0.5 || s === 'dirt') K.grit(p, d, clamp(30 + area * 50, 30, 220) * (o.chip ? 0.5 : 1) * (0.4 + 0.6 * air), mix(S.chip, c, 0.5).map(v => v * 1.5), { speed: 5.5, spread: 0.6, box, floor: fl, size: 0.01 * clamp(Math.sqrt(k), 0.8, 1.5), life: 1.3 });
    const kind = s === 'fabric' || s === 'carpet' ? null : chipKind(s);
    if (kind) K.chips(kind, p, d, clamp(10 + area * 14 + vol * 6, 8, 70) * Math.max(0.4, S.chips), o.chipColor || S.chip, { speed: o.speed || 4.5, spread: 0.6, size: (kind === 'paper' ? 0.12 : 0.03) * clamp(k, 0.6, 1.8), box, up: 1 });
    if (s === 'metal') K.sparks(p, d, 30 * k, { speed: 8, life: 0.8 });
    if (s === 'wood' && !o.shattered) K.chips('splinter', p, d, 10, S.chip, { speed: 5, size: 0.05, box });
  }
  ctx.burstFor = burst;
  ctx.thud = (p, s, k) => { if (!ctx.throttle('thud', 0.06)) return; const S = SURF[s] || SURF.concrete; if (S.dusty < 0.4) return; for (let i = K.n(2); i > 0; i--) K.puff(p[0], p[1], p[2], { seq: 'wisp', v: [R.sym(1), 0.3, R.sym(1)], speed: 1.2 * k + 0.5, life: R.range(1, 1.8), s0: 0.15 * k + 0.05, s1: 0.5 * k + 0.2, color: S.dust, a: 0.3, drag: 3, dust: 1 }); };

  E.debris = e => {
    if (e.o.kind === 'crater') return E.crater(e);
    const s = surfaceOf(e.o.surface, 'concrete'), k = e.scale, d = e.dir || e.normal;
    if (s === 'glass') return E.glass_shatter(e);
    const box = e.size || [0.5 * k, 0.5 * k, 0.5 * k];
    burst(s, { pos: e.pos, size: box, dir: d, scale: k, color: e.color });
    if (MASONRY.has(s)) {
      if (e.o.chunks !== false) ctx.wreck.chunks(s, add(e.pos, d || UP, 0.1), d || UP, Math.min(12, (e.o.count || 3.5) * k * (e.o.count ? 1 : ctx.wreck.crowd ?? 1)), 0.036 * clamp(Math.sqrt(k), 0.6, 1.8), { speed: e.o.speed || 4, spread: d ? 0.5 : 1, box });
      if (d) ctx.wreck.craters.blow(e.pos, e.normal || d, k, s, e.o);
      return;
    }
    if (e.o.chunks !== false && !['paper', 'fabric', 'carpet', 'water', 'flesh'].includes(s)) {
      const n = Math.min(24, K.nd((e.o.count || 7) * Math.sqrt(k)));
      ctx.destr.chunks(add(e.pos, d || UP, 0.1), d || UP, n, 0.055 * clamp(k, 0.4, 2.5), SURF[s].chip, s, e.o.speed || 4.5, d ? 0.5 : 1, box);
    }
  };
  E.splinters = e => {
    const k = e.scale, d = e.dir || e.normal, c = e.color || SURF.wood.chip, box = e.size || [0.3 * k, 0.3 * k, 0.3 * k];
    K.chips('splinter', e.pos, d, (e.o.count || 22) * k, c, { speed: 5.5, spread: 0.55, size: 0.045 * clamp(k, 0.6, 2), box, up: 1 });
    K.chips('splinter', e.pos, d, 16 * k, mul(c, 1.2), { speed: 7, spread: 0.7, size: 0.015, box });
    for (let i = K.n1(3 * k); i > 0; i--) K.puff(e.pos[0], e.pos[1], e.pos[2], { seq: 'wisp', v: d ? R.cone(d, 0.5) : R.dir(), speed: 2, life: 1.4, s0: 0.1, s1: 0.6 * k, color: SURF.wood.dust, a: 0.35, drag: 3, dust: 1 });
  };
  E.glass_shatter = e => {
    const k = e.scale; let box = e.size, n = e.normal, w, h;
    if (e.o.obj?.isObject3D) return void ctx.destr.shatter(e.o.obj, { ...e.o, surface: 'glass' });
    if (box) { const ax = box.indexOf(Math.min(...box)); n = n || [ax === 0 ? 1 : 0, ax === 1 ? 1 : 0, ax === 2 ? 1 : 0]; [w, h] = ax === 0 ? [box[2], box[1]] : ax === 1 ? [box[0], box[2]] : [box[0], box[1]]; }
    else { w = e.o.w || 1.2 * k; h = e.o.h || 1.4 * k; n = n || (e.dir ? mul(e.dir, -1) : unit(sub(ctx.camPos, e.pos), [0, 0, 1])); if (!e.normal && Math.abs(n[1]) < 0.7) n = unit([n[0], 0, n[2]], [0, 0, 1]); box = [Math.abs(n[0]) > 0.7 ? 0.05 : w, h, Math.abs(n[0]) > 0.7 ? w : 0.05]; }
    // A whole building face reads as a glittering cloud; a few metres of shards would vanish.
    if (w * h > 60 && e.o.pane !== true) {
      const out = e.dir || n; ctx.glassCloud(e.pos, Math.sqrt(w * h) * 0.4, out, 0.8);
      if (e.o.pane !== false && !e.o.prop) ctx.destr.shatterPane(e.pos, n, w * 0.6, h * 0.6, { dir: out, force: e.o.force || 14, point: e.o.point, color: e.o.color });
      return;
    }
    if (e.o.pane !== false && !e.o.prop) ctx.destr.shatterPane(e.pos, n, w, h, { dir: e.dir || mul(n, -1), force: e.o.force, point: e.o.point, color: e.o.color });
    burst('glass', { pos: e.pos, size: box, dir: e.dir, scale: k, shattered: true });
  };

  // ------------------------------------------------------------ flesh and melee
  function bloodSpray(e, heavy) {
    if (!ctx.on('blood')) return E.hit({ ...e, scale: 0.6 });
    const k = e.scale * (heavy ? 1.4 : 1), p = e.pos, d = e.dir || unit([R.sym(), 0.2, R.sym()]), c = e.color || BLOOD;
    const fl = ctx.floorAt(p[0], p[1], p[2]), lod = ctx.crowd(p);
    // exit spray along the shot and a smaller back-spatter
    K.mote(R() < 0.5 ? SPR.burst1 : SPR.burst2, p[0] + d[0] * 0.1, p[1] + d[1] * 0.1, p[2] + d[2] * 0.1, 0.22, 0.08 * k, 0.32 * k, c, { v: d, speed: 1.5, drag: 5, grow: 3, a: 0.85, k: 1.0 });
    for (let i = K.n1((heavy ? 5 : 2) * lod); i > 0; i--) K.puff(p[0], p[1], p[2], { seq: 'wisp', v: R.cone(i === 1 && !heavy ? mul(d, -1) : d, 0.3), speed: R.range(1.5, 4) * k, life: R.range(0.35, 0.7) * (heavy ? 1.5 : 1), s0: 0.05 * k, s1: R.range(0.25, 0.45) * k * (heavy ? 1.3 : 1), color: e.color || BLOOD_MIST, a: 0.6, drag: 6, grav: 1.2, fin: 0.05 });
    let marks = 0;
    const mark = (q, hit) => { if (hit && marks < 3 && R() < 0.5) { marks++; ctx.decals.add('blood', [q.x, fl, q.z], UP, { size: R.range(0.08, 0.22) * k, color: e.color ? mul(e.color, 0.6) : undefined }); } };
    for (let i = K.n(TUNE.bloodDrops * k * lod * (heavy ? 1.5 : 1)); i > 0; i--) {
      const back = i % 5 === 0, v = R.cone(back ? mul(d, -1) : d, back ? 0.5 : 0.28, _d), s = R.range(1.5, 6) * (back ? 0.5 : 1);
      K.drop(p[0], p[1], p[2], v[0] * s, v[1] * s + 0.8, v[2] * s, c, { size: R.range(0.006, 0.018) * clamp(k, 0.7, 1.5), floor: fl, die: i % 3 === 0 ? mark : null, k: 1.4 });
    }
    if (e.o.decal !== false && R() < TUNE.bloodDecalChance * (heavy ? 1.5 : 1) * lod) {
      const h = ctx.col.ray(add(p, d, 0.3), unit(add(d, [0, -0.25, 0])), 3.5);
      if (h) ctx.decals.add(R() < 0.5 ? 'blood_dir' : 'blood', h.pos, h.normal, { size: R.range(0.5, 0.9) * k * (1 - h.t / 6), dir: d, color: e.color ? mul(e.color, 0.6) : undefined });
    }
  }
  E.blood = e => (e.o.kind === 'pool' ? void ctx.decals.add('blood_pool', [e.pos[0], ctx.floorOr(e.pos), e.pos[2]], UP, { scale: e.scale, grow: e.o.dur || 4 }) : bloodSpray(e, false));
  E.blood_mist = e => bloodSpray(e, true);

  function hit(e, heavy) {
    const k = e.scale * (heavy ? 1.5 : 1), p = e.pos, [x, y, z] = p, life = heavy ? TUNE.hitHeavySec : TUNE.hitSec;
    const toCam = unit(sub(ctx.camPos, p), [0, 0, 1]), d = e.dir || unit(cross(toCam, UP), [1, 0, 0]);
    const c = e.color || [1, 0.95, 0.88], tinted = !!e.color, I = (tinted ? 2.2 : 1.3) * K.flashK();
    const q = add(p, toCam, 0.25); // sit in front of the body
    K.glow(q[0], q[1], q[2], 0.16 * k, c, I * (tinted ? 1.4 : 0.6), ctx.flashLife(0.08), { tile: SPR.spikes, s1: 0.3 * k, grow: 2 });
    K.glow(q[0], q[1], q[2], 0.3 * k, c, I * 0.35, ctx.flashLife(0.12), { s1: 0.45 * k });
    // sweat and dust thrown off along the blow
    const n = K.n1((heavy ? 16 : 8) * Math.min(1.5, e.scale + 0.2));
    for (let i = 0; i < n; i++) {
      const v = R.cone(d, heavy ? 0.5 : 0.4), s = R.range(2.5, 7) * (heavy ? 1.3 : 1);
      const m = K.drop(x, y, z, v[0] * s, v[1] * s + 0.5, v[2] * s, tinted ? c : [0.9, 0.92, 0.95], { size: R.range(0.005, 0.011), life: R.range(0.2, 0.45), drag: 3, grav: 7, a: 0.7, add: 0.6, lit: tinted ? 0 : 0.6, k: tinted ? 2 : 1.5, stretch: 0.02 });
      m.fout = 0.6;
    }
    for (let i = K.n(heavy ? 4 : 1.5); i > 0; i--) K.puff(x, y, z, { seq: 'wisp', v: R.cone(d, 0.5), speed: R.range(1.5, 3.5), life: R.range(0.35, 0.6) * (heavy ? 1.4 : 1), s0: 0.06 * k, s1: 0.3 * k, color: [0.8, 0.8, 0.78], a: 0.22, drag: 6, grav: 0 });
    K.wave({ kind: 'ring', pos: q, r0: 0.08 * k, r1: (heavy ? 0.9 : 0.5) * k, life: ctx.flashLife(life), str: heavy ? 1.6 : 1.0, width: 0.14, color: c, glow: tinted ? 0.25 : 0.06 });
    if (heavy) {
      K.wave({ kind: 'ring', pos: p, normal: d, r0: 0.1, r1: 1.1 * k, life: ctx.flashLife(life * 1.2), str: 1.4, width: 0.12, param: 2, vel: mul(d, 2) });
      for (let i = K.n(6); i > 0; i--) { const v = R.cone(d, 0.8); const s = K.glow(q[0], q[1], q[2], 0.008, c, I * 2, 0.16, { tile: SPR.streak }); s.mode = 1; s.stretch = 0.04; K.velv(s, v, R.range(6, 11)); s.drag = 6; }
    }
  }
  E.hit = e => hit(e, false);
  E.hit_heavy = e => hit(e, true);

  // ------------------------------------------------------------ smoke, steam, water, goo
  E.smoke_puff = e => {
    if (ctx.seen('explosion', e.pos, 1.5)) return; // explosions bring their own smoke
    const k = e.scale, c = e.color || [0.42, 0.42, 0.42], d = e.dir || e.normal;
    for (let i = K.n1((e.o.count || 7) * Math.sqrt(k)); i > 0; i--) {
      const v = d ? R.cone(d, 0.4) : unit([R.sym(), R.range(0, 1), R.sym()]);
      K.puff(e.pos[0] + R.sym(0.15 * k), e.pos[1] + R.sym(0.15 * k), e.pos[2] + R.sym(0.15 * k), { v, speed: R.range(0.8, 2.5) * k, life: (e.o.dur || 3) * R.range(0.7, 1.2), s0: 0.25 * k, s1: R.range(0.8, 1.3) * k, color: c, a: e.o.opacity ?? 0.6, drag: 2.2, grav: -0.35, seq: i % 3 ? 'smoke' : 'wisp' });
    }
  };
  E.steam_puff = e => {
    const k = e.scale, d = e.dir || e.normal || UP, c = e.color || [0.9, 0.92, 0.95];
    for (let i = K.n1((e.o.count || 9) * Math.sqrt(k)); i > 0; i--)
      K.puff(e.pos[0], e.pos[1], e.pos[2], { seq: i % 2 ? 'wisp' : 'smoke', v: R.cone(d, 0.12), speed: R.range(3, 7) * k, life: (e.o.dur || 1.6) * R.range(0.7, 1.3), s0: 0.08 * k, s1: R.range(0.6, 1.0) * k, color: c, a: 0.35, drag: 3, grav: -0.6, delay: i * 0.025, erode: 0.5 });
    if (ctx.detail >= 2) K.wave({ kind: 'haze', pos: add(e.pos, d, 0.6 * k), r0: 0.4 * k, r1: 0.9 * k, life: 1, str: 0.6 });
  };

  E.splash = e => {
    const k = e.scale, [x, , z] = e.pos, fl = ctx.floorAt(x, e.pos[1] + 0.2, z), pool = ctx.liquidAt(e.pos), y = e.o.y ?? (pool && Math.abs(pool.y - e.pos[1]) < 0.6 ? pool.y : Math.abs(fl - e.pos[1]) < 0.3 ? fl : e.pos[1]);
    const c = e.color || WATER, d = e.dir && e.dir[1] > -0.2 ? unit(add(e.dir, UP, 1)) : UP;
    for (let i = K.n1(2); i > 0; i--) { const cr = K.mote(SPR.crown, x + R.sym(0.1 * k), y + 0.35 * k, z + R.sym(0.1 * k), 0.55, 0.25 * k, 0.6 * k, c, { a: 0.4, add: 0.3, grow: 3, k: 1.2, delay: i * 0.04 }); cr.rot = 0; cr.aspect = 1.1; }
    for (let i = K.n(50 * Math.sqrt(k) + 8); i > 0; i--) { const v = R.cone(d, 0.3), s = R.range(1.5, 5) * Math.sqrt(k); K.drop(x + R.sym(0.15 * k), y + 0.03, z + R.sym(0.15 * k), v[0] * s, v[1] * s, v[2] * s, c, { size: R.range(0.004, 0.011) * clamp(Math.sqrt(k), 0.7, 3), a: 0.55, add: 0.5, floor: y, life: 1.6 * Math.sqrt(Math.max(1, k)), k: 1.6, stretch: 0.025 }); }
    // central jet
    for (let i = K.n(8); i > 0; i--) K.drop(x, y, z, R.sym(0.3), R.range(3, 6) * Math.sqrt(k), R.sym(0.3), c, { size: 0.012 * clamp(Math.sqrt(k), 0.7, 3), a: 0.55, add: 0.5, floor: y, delay: 0.08 + i * 0.015, stretch: 0.03, k: 1.5 });
    for (let i = K.n(3 * Math.sqrt(k)); i > 0; i--) K.puff(x + R.sym(0.2 * k), y + 0.25 * k, z + R.sym(0.2 * k), { seq: 'wisp', v: [R.sym(1), 1.5, R.sym(1)], speed: 1.2 * k, life: R.range(0.6, 1.1), s0: 0.15 * k, s1: 0.6 * k, color: c, a: 0.14, drag: 3, grav: 1.5, fin: 0.2 });
    for (let i = K.n(4); i > 0; i--) K.mote(SPR.grit, x, y + 0.2 * k, z, R.range(0.4, 0.7), 0.15 * k, 0.6 * k, c, { v: R.cone(d, 0.4), speed: 2.5 * Math.sqrt(k), drag: 2, grav: 6, a: 0.6, add: 0.5, grow: 2, k: 1.5 });
    E.ripple({ ...e, pos: [x, y, z], normal: UP, scale: k * 1.2, o: { ...e.o, kind: 'water' } });
  };

  E.ripple = e => {
    const n = e.normal || (e.dir && Math.abs(e.dir[1]) < 0.7 && e.o.kind !== 'water' ? e.dir : UP), k = e.scale;
    const vertical = Math.abs(n[1]) < 0.7, kind = e.o.kind || (vertical ? (e.o.surface === 'mirror' || e.o.surface === 'chrome' ? 'mirror' : 'air') : 'water');
    if (ctx.rippleSurfaces(e.pos, k, e.o)) { if (kind !== 'air') return; }
    const p = add(e.pos, n, 0.012), cnt = e.o.count || 3;
    if (kind === 'water') {
      for (let i = 0; i < cnt; i++) { const r = K.ring(p, n, 0.05 * k, (0.7 + i * 0.25) * k, (e.o.dur || 1.3) + i * 0.2, e.color || WATER, 0.5, { tile: i ? SPR.ring : SPR.ripple, delay: i * 0.16, a: 0.6, grow: 1.5 }); r.lit = 0.7; }
      if (ctx.detail >= 1) K.wave({ kind: 'ring', pos: p, normal: n, r0: 0.1 * k, r1: 1.1 * k, life: 1.2, str: 0.8, param: 3, width: 0.1, noSoft: 1 });
    } else if (kind === 'mirror') {
      const c = e.color || [0.75, 0.9, 1];
      K.wave({ kind: 'ring', pos: add(e.pos, n, 0.03), normal: n, r0: 0.1 * k, r1: 0.9 * k, life: e.o.dur || 1.6, str: 2.5, param: 5, speed: 1.5, width: 0.06, color: c, glow: 0.12, noSoft: 1 });
      for (let i = 0; i < cnt; i++) K.ring(add(e.pos, n, 0.02), n, 0.03 * k, (0.5 + 0.15 * i) * k, 1.2, c, 0.35, { delay: i * 0.18, a: 0.6 });
    } else {
      const c = e.color || [0.4, 0.65, 1];
      K.wave({ kind: 'arcs', pos: e.pos, normal: n, r0: 0.3 * k, r1: 1.3 * k, life: e.o.dur || 1.1, str: 1.4, speed: 0.8, color: c, glow: 0.8 });
      K.wave({ kind: 'ring', pos: e.pos, normal: n, r0: 0.1 * k, r1: 1.2 * k, life: 0.8, str: 1.2, param: 3, width: 0.08, color: c, glow: 0.2 });
    }
  };

  E.goo = e => {
    const kind = e.o.kind || 'goo', k = e.scale;
    if (kind === 'water') return E.splash(e);
    const chrome = kind === 'chrome' || kind === 'mercury', c = e.color || (chrome ? [0.8, 0.85, 0.9] : hex(0xa8304e));
    const d = e.dir || e.normal || UP, p = e.pos, pool = ctx.liquidAt(p), fl = pool ? pool.y : ctx.floorAt(p[0], p[1] + 0.1, p[2]);
    if (pool) pool.s.ripple(p, { strength: k });
    ctx.blobs.burst(p, d, Math.round(clamp((e.o.count || 14) * k * clamp(ctx.qp, 0.4, 1), 4, 60)), { color: c, chrome, size: 0.025 * clamp(k, 0.5, 3), speed: (e.o.speed || 3) * Math.sqrt(k), spread: e.o.spread ?? 0.45 });
    let marks = 0;
    for (let i = K.n(18 * k); i > 0; i--) {
      const v = R.cone(d, 0.5), s = R.range(1, 4.5) * Math.sqrt(k);
      K.drop(p[0], p[1], p[2], v[0] * s, v[1] * s, v[2] * s, c, { size: R.range(0.01, 0.025) * clamp(k, 0.6, 2), floor: fl, stretch: 0.03, drag: 0.8, a: chrome ? 1 : 0.85, add: chrome ? 0.3 : 0.1,
        die: !chrome && !pool && i % 6 === 0 ? (q, h) => { if (h && marks++ < 3 && e.o.decal !== false) ctx.decals.add('wet', [q.x, fl, q.z], UP, { size: R.range(0.3, 0.6) * k, color: mul(c, 0.5), opacity: 0.7 }); } : null });
    }
    if (!chrome) for (let i = K.n(2); i > 0; i--) K.puff(p[0], p[1], p[2], { seq: 'wisp', v: d, speed: 1.5, life: 0.6, s0: 0.1 * k, s1: 0.4 * k, color: c, a: 0.35, drag: 4, grav: 3 });
    // strands
    if (e.to) ctx.blobs.strand(p, e.to, { color: c, chrome, dur: e.o.dur || 1.2, size: 0.02 * k });
  };

  // ------------------------------------------------------------ loose matter
  E.paper_burst = e => {
    const k = e.scale, d = e.dir || UP, c = e.color || [0.85, 0.84, 0.8];
    K.chips('paper', e.pos, d, (e.o.count || 24) * k, c, { speed: 5, spread: e.dir ? 0.5 : 0.8, size: 0.16, box: e.size || [0.4, 0.3, 0.4], up: 1.5 });
    const fl = ctx.floorAt(e.pos[0], e.pos[1], e.pos[2]);
    for (let i = K.n(20 * k); i > 0; i--) { const m = K.mote(SPR.pixel, e.pos[0], e.pos[1], e.pos[2], R.range(2, 4), 0.02, 0.02, c, { v: R.cone(d, 0.8), speed: R.range(2, 6), drag: 3, grav: 2.5, spin: R.sym(10), floor: fl + 0.01, bounce: 0 }); m.flutter = 6; m.aspect = 0.6; }
  };
  E.feathers = e => {
    const k = e.scale, d = e.dir, c = e.color || [0.9, 0.9, 0.88], fl = ctx.floorAt(e.pos[0], e.pos[1], e.pos[2]);
    for (let i = K.n1((e.o.count || 26) * k); i > 0; i--) {
      const s = R.range(0.025, 0.06), m = K.mote(SPR.feather, e.pos[0] + R.sym(0.15), e.pos[1] + R.sym(0.15), e.pos[2] + R.sym(0.15), R.range(3, 6), s, s, mul(c, R.range(0.75, 1)), { v: d ? R.cone(d, 0.6) : R.dir(), speed: R.range(1.5, 5), drag: 3.5, grav: 1.6, spin: R.sym(4), floor: fl + 0.01, bounce: 0, fout: 0.25 });
      m.flutter = 5; m.wind = 1;
    }
    for (let i = K.n(3); i > 0; i--) K.puff(e.pos[0], e.pos[1], e.pos[2], { seq: 'wisp', v: R.dir(), speed: 1, life: 1.2, s0: 0.1, s1: 0.5 * k, color: c, a: 0.25, drag: 3 });
  };

  E.flash = e => {
    const k = e.scale, c = e.color || [1, 0.97, 0.92], [x, y, z] = e.pos, life = ctx.flashLife(e.o.dur || 0.25), I = K.flashK() * (e.o.intensity ?? 1);
    K.glow(x, y, z, 0.5 * k, c, 8 * I, life, { tile: SPR.dot, s1: 0.7 * k });
    K.glow(x, y, z, 1.6 * k, c, 1.2 * I, life * 1.4, { s1: 2.2 * k });
    K.glow(x, y, z, 0.9 * k, c, 3 * I, life, { tile: SPR.glint, rot: 0 });
    const f = K.glow(x, y, z, 2.5 * k, c, 1.5 * I, life, { tile: SPR.flare, rot: 0 }); f.aspect = 0.25;
    K.light(e.pos, c, 40 * k * (e.o.intensity ?? 1), Math.max(0.1, e.o.dur || 0.25), 14 * Math.sqrt(k));
    if (e.o.screen || (e.o.screen !== false && k >= 1)) ctx.screen.push('flash', (e.o.screen === true ? 0.8 : typeof e.o.screen === 'number' ? e.o.screen : 0.5 * k) * clamp(1.5 - ctx.camDist(e.pos) / 20), Math.max(0.3, (e.o.dur || 0.25) * 2), { color: c });
  };

  return E;
}
