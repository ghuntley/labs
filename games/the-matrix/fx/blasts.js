// Explosions, fireballs, shockwaves and ground fractures.
import { TUNE } from './tuning.js';
import { SPR } from './textures.js';
import { SURF, surfaceOf, color, add, mul, unit, sub, len, cross, clamp, basis, smooth } from './util.js';

const UP = [0, 1, 0], FIRE = [1, 0.55, 0.22], SOOT = [0.07, 0.065, 0.06];

export function blasts(ctx, K, E) {
  const R = ctx.rng;

  // Burning fragments that arc away trailing smoke.
  function trails(p, n, speed, k, dir) {
    for (let i = 0; i < n; i++) {
      let d = dir ? R.cone(dir, 0.6) : R.dir(); if (!dir) d = unit([d[0], Math.abs(d[1]) * 0.9 + 0.2, d[2]]);
      const pos = [...p], v = mul(d, speed * R.range(0.6, 1.3)), life = R.range(0.8, 1.8); let acc = 0;
      ctx.task(life, (dt, t) => {
        v[1] -= 9.8 * dt; const dr = Math.exp(-0.8 * dt); for (let j = 0; j < 3; j++) { v[j] *= dr; pos[j] += v[j] * dt; }
        if (ctx.col.contact(pos[0], pos[1], pos[2], 0.05)) return true;
        const u = 1 - t / life; ctx.spr.put(SPR.dot, pos[0], pos[1], pos[2], 0.08 * k * (0.5 + u), 8, 3.5, 1, 1);
        acc += dt * 14 * ctx.qp;
        while (acc > 1) { acc--; K.puff(pos[0], pos[1], pos[2], { seq: 'wisp', life: R.range(0.8, 1.4), s0: 0.1 * k, s1: 0.45 * k, color: [0.12, 0.11, 0.1], a: 0.5 * u + 0.1, grav: -0.3 }); }
      });
    }
  }

  function aftermath(p, rad, k, o = {}) {
    const n = K.n1((o.n || 8) * Math.min(1.6, Math.sqrt(k)));
    for (let i = 0; i < n; i++) {
      const d = R.dir(), q = add(p, [d[0], Math.abs(d[1]) * 0.8, d[2]], rad * 0.5 * R());
      K.puff(q[0], q[1], q[2], { v: o.dir ? add(R.cone(o.dir, 0.5), UP, 0.6) : [d[0] * 0.5, 1, d[2] * 0.5], speed: R.range(1, 2.5) * Math.sqrt(k), life: TUNE.explosionSmokeSec * R.range(0.6, 1.2) * (o.life || 1), s0: rad * 0.4, s1: rad * R.range(0.9, 1.4), color: o.color || [0.1, 0.095, 0.09], color1: o.color1 || [0.2, 0.2, 0.2], a: 0.75, drag: 1.2, grav: -0.5, delay: (o.delay ?? 0.35) + R() * 0.6, fin: 0.15, turb: 0.6, wind: 1 });
    }
  }

  function common(e, p, rad, k, o = {}) {
    const fl = ctx.floorAt(p[0], p[1] + 0.5, p[2]), near = p[1] - fl < rad * 1.2, I = K.flashK();
    ctx.mark('explosion', p);
    K.glow(p[0], p[1], p[2], rad * 1.0, [1, 0.7, 0.4], 3 * I * (o.flash ?? 1), ctx.flashLife(0.14), { tile: SPR.glow, s1: rad * 1.6 });
    K.glow(p[0], p[1], p[2], rad * 2.5, FIRE, 0.25 * I, 0.8, { s1: rad * 3.2 });
    K.light(add(p, UP, rad * 0.4), e.color || FIRE, TUNE.explosionLight * Math.sqrt(k) * (o.light || 1), TUNE.explosionLightSec * (o.lightDur || 1), rad * 7, { flicker: 0.35 });
    if (e.o.wave !== false) {
      K.wave({ kind: 'sphere', pos: p, r0: rad * 0.4, r1: rad * 4, life: 0.55, str: 1.6, param: 0.6, color: [1, 0.8, 0.6], glow: 0.08 });
      if (near) K.wave({ kind: 'ring', pos: [p[0], fl + 0.15, p[2]], normal: UP, r0: rad * 0.5, r1: rad * 4.5, life: 0.7, str: 1.5, width: 0.1 });
      if (ctx.detail >= 2) K.wave({ kind: 'haze', pos: add(p, UP, rad * 0.6), r0: rad * 1.2, r1: rad * 2, life: 2.5, str: 0.8, delay: 0.2 });
    }
    if (e.o.push !== false) ctx.blast(p, rad * 3.5, TUNE.explosionForceMps * Math.sqrt(k));
    const cd = ctx.camDist(p); if (e.o.screen !== false && cd < rad * 8) ctx.screen.push('flash', 0.35 * (1 - cd / (rad * 8)), 0.4, { color: [1, 0.7, 0.4] });
    if (near && e.o.decal !== false && o.scorch !== false) ctx.decals.add('scorch', [p[0], fl, p[2]], UP, { size: rad * 2.2 });
    return { fl, near };
  }

  function explode(e, kind) {
    // `scale` is on one shared scale for every kind; a crash without a scale is sized for a helicopter.
    const k = kind === 'crash' ? (e.o.scale > 0 ? Math.max(e.scale, 1.5) : TUNE.crashScale) : e.scale, rad = (e.o.radius || TUNE.explosionRadiusM * k), p = e.pos;
    const kk = rad / TUNE.explosionRadiusM, sk = Math.sqrt(kk);
    if (kind === 'elevator') { const s = e.scale > 1 ? 1 + (e.scale - 1) * 0.4 : e.scale; return elevator({ ...e, scale: s }, TUNE.explosionRadiusM * s, s); }
    const { fl, near } = common(e, p, rad, kk, kind === 'crash' ? { light: 2, lightDur: 2.5, scorch: false, flash: 0.4 } : {});
    const ground = kind === 'ground' || (kind !== 'air' && near), floor = ground ? fl + rad * 0.25 : undefined;
    const c = ground ? [p[0], Math.max(p[1], fl + rad * 0.45), p[2]] : p;
    const soot = e.o.smokeColor ? color(e.o.smokeColor, SOOT) : SOOT;

    if (kind === 'crash') {
      // fuel-air fireball: a white-hot bloom, many rolling lobes, then heavy black smoke
      const nrm = e.normal || e.dir, glass = e.o.glass !== false, lag = glass ? 0.5 : 0;
      const out = b => (nrm ? unit(add(R.dir(), nrm, b)) : R.dir());
      for (let i = K.n1(4); i > 0; i--) { const d = nrm ? R.cone(nrm, 0.8) : R.dir(); K.fire(c[0], c[1], c[2], { seq: 'roll', v: d, speed: rad * 1.2, life: R.range(1.8, 2.6), s0: rad * 0.25, s1: rad * R.range(0.6, 0.9), heat: 1.0, color: soot, delay: lag * 0.5 + 0.05 + i * 0.08 }); }
      for (let i = K.n1(18); i > 0; i--) {
        const d = out(0.9), q = add(c, d, rad * 0.3 * R());
        K.fire(q[0], q[1], q[2], { v: d, speed: rad * R.range(1.3, 2.8), life: R.range(2.5, 4), s0: rad * 0.2, s1: rad * R.range(0.45, 0.8), heat: R.range(0.75, 1.05), cool: 0.2, color: [0.05, 0.045, 0.04], drag: 2.5, grav: -rad * 0.25, delay: lag + 0.1 + R() * 0.9 });
      }
      // glittering cloud of pulverised glass ahead of the fire, as when the tower is struck
      if (glass) glassCloud(c, rad, out, 1);
      aftermath(c, rad * 1.1, kk, { n: 12, delay: 1.2, life: 1.8, color: [0.05, 0.05, 0.05], color1: [0.13, 0.13, 0.14] });
    } else {
      K.fire(c[0], c[1], c[2], { life: 1.9, s0: rad * 0.45, s1: rad * 1.35, heat: 1.0, color: soot, floor, v: UP, speed: rad * 0.4, grav: -1 });
      for (let i = K.n1(7 * Math.min(1.6, sk)); i > 0; i--) {
        let d = e.dir ? R.cone(e.dir, 0.6) : R.dir(); if (ground) d = unit([d[0], Math.abs(d[1]) + 0.15, d[2]]);
        K.fire(c[0] + d[0] * rad * 0.2, c[1] + d[1] * rad * 0.2, c[2] + d[2] * rad * 0.2, { v: d, speed: rad * R.range(1.8, 3.4), life: R.range(1.3, 2.2), s0: rad * 0.25, s1: rad * R.range(0.6, 0.95), heat: R.range(0.8, 1.05), color: soot, floor, delay: R() * 0.12, seq: i % 3 ? 'blast' : 'roll' });
      }
      aftermath(c, rad, kk, { dir: e.dir });
    }
    if (ground) { // dust skirt racing outward
      const n = K.n(12), S = SURF[surfaceOf(e.o.surface || ctx.col.groundMat(p[0], fl, p[2]))];
      for (let i = 0; i < n; i++) { const a = i / n * 6.283 + R.sym(0.2), d = [Math.cos(a), 0.05, Math.sin(a)]; K.puff(p[0] + d[0] * rad * 0.5, fl + rad * 0.15, p[2] + d[2] * rad * 0.5, { v: d, speed: rad * R.range(3, 4.5), life: R.range(1.8, 3), s0: rad * 0.25, s1: rad * 0.8, color: mul(S.dust, 0.45), a: 0.35, drag: 3, grav: -0.1, floor: fl + rad * 0.12 }); }
      if (e.o.debris !== false) { K.chips('rock', [p[0], fl + 0.3, p[2]], UP, 30 * sk, mul(S.chip, 0.5), { speed: 11 * sk, spread: 0.6, size: 0.05 * sk, jitter: rad * 0.3 }); }
    } else if (e.o.debris !== false) K.chips('flake', c, e.normal || null, 24 * sk, [0.08, 0.08, 0.08], { speed: 14 * sk, size: 0.07 * sk, spread: 0.8, life: 6 });
    K.sparks(c, ground ? UP : null, 50 * sk, { speed: 16 * sk, spread: 0.75, life: 1.1, size: 0.014 * sk, stretch: 0.04 });
    for (let i = K.n(30 * sk); i > 0; i--) { const d = R.dir(); K.ember(c[0], c[1], c[2], d[0] * 6 * sk, Math.abs(d[1]) * 6 * sk + 1, d[2] * 6 * sk, { size: R.range(0.02, 0.05) * sk, life: R.range(1.5, 3.5) }); }
    if (ctx.detail >= 1) trails(c, Math.round(5 * Math.min(1.6, sk) * ctx.qp), 13 * sk, sk, ground ? null : e.normal);
  }

  // A shell of pulverised glass: pale billows wrapped in thousands of glinting specks.
  function glassCloud(c, rad, out, amt) {
    const sk = clamp(Math.sqrt(rad / 3), 0.7, 1.6);
    // one cloud per blast, even when several callers ask for it
    if (ctx.seen('glasscloud', c, rad * 1.5)) return; ctx.mark('glasscloud', c);
    for (let i = K.n1(22 * amt); i > 0; i--) {
      const d = out(0.5), g = R.range(0.4, 0.8);
      K.puff(c[0] + d[0] * rad * 0.2, c[1] + d[1] * rad * 0.2, c[2] + d[2] * rad * 0.2, { v: d, speed: rad * R.range(1.8, 3.4), life: R.range(1.8, 3.2), s0: rad * 0.25, s1: rad * R.range(0.55, 0.9), color: [g * 0.92, g, g], a: 0.5, drag: 2.4, grav: 0.6, grow: 3, fin: 0.03, erode: 0.45, seq: i % 3 ? 'smoke' : 'wisp' });
    }
    for (let i = K.n(900 * amt); i > 0; i--) {
      const d = out(0.5), big = i % 9 === 0, q = add(c, d, rad * 0.25 * R());
      const g = K.glow(q[0], q[1], q[2], (big ? R.range(0.08, 0.16) : R.range(0.015, 0.04)) * sk, [0.85, 0.97, 1], big ? 2.5 : R.range(0.6, 1.6), R.range(1.5, 3.5), { tile: big ? SPR.glint : i % 3 ? SPR.dot : SPR.shard, fout: 0.5 });
      K.velv(g, d, rad * R.range(1.2, 4.2)); g.drag = 2.2; g.grav = 2.5; g.flick = 0.8; g.spin = R.sym(8);
    }
    for (let i = K.n1(16 * amt); i > 0; i--) { const d = out(0.5); const m = K.glow(c[0], c[1], c[2], rad * 0.25, [0.85, 0.97, 1], 1.6, R.range(1.6, 3), { tile: i, s1: rad * R.range(0.6, 0.9), grow: 2.5, fout: 0.6, fin: 0.03 }); m.soft = 2; K.velv(m, d, rad * R.range(1.5, 3.2)); m.drag = 2.3; m.grav = 1.5; }
    for (let i = K.n(30 * amt); i > 0; i--) { const d = out(0.6); const m = K.mote(SPR.chip, c[0], c[1], c[2], R.range(1.5, 3), R.range(0.05, 0.15) * sk, 0.08 * sk, [0.08, 0.09, 0.09], { v: d, speed: rad * R.range(1.5, 3.5), drag: 1.2, grav: 6, spin: R.sym(6) }); m.aspect = R.range(0.4, 1); }
  }
  ctx.glassCloud = (c, rad, nrm, amt = 1) => glassCloud(c, rad, b => (nrm ? unit(add(R.dir(), nrm, b)) : R.dir()), amt);

  // Fire vomiting out of a lift doorway and rolling along the floor.
  function elevator(e, rad, k) {
    const d = unit(e.dir ? [e.dir[0], 0, e.dir[2]] : e.normal ? [e.normal[0], 0, e.normal[2]] : [0, 0, 1], [0, 0, 1]), side = cross(d, UP);
    const fl = ctx.floorOr(e.pos), base = [e.pos[0], fl, e.pos[2]], w = e.size ? e.size[0] : 2.4 * e.scale, h = e.size ? e.size[1] : 2.6 * Math.min(e.scale, 1.15);
    const dur = e.o.dur || 2.6, reach = e.o.reach || 9 * e.scale, mouth = add(base, UP, h * 0.5), ceil = ctx.col.ceiling(base[0] + d[0] * 2, fl + 1, base[2] + d[2] * 2) - 0.8 * e.scale;
    ctx.mark('elevator', base);
    common(e, add(mouth, d, 1.5), rad, k, { lightDur: 2.2, light: 1.3 });
    const L = ctx.light.hold(add(add(mouth, d, 3), UP, 0.5), FIRE, 0, rad * 8);
    let acc = 0, acc2 = 0;
    const sk = Math.sqrt(e.scale);
    // initial slug
    for (let i = K.n1(8); i > 0; i--) { const q = add(add(base, side, R.sym(w / 2)), UP, R.range(0.4, h)); K.fire(q[0], q[1], q[2], { seq: 'roll', v: unit(add(d, side, R.sym(0.3))), speed: reach * R.range(1.5, 2.6), life: R.range(1.4, 2), s0: 0.6 * sk, s1: R.range(1.2, 1.8) * sk, heat: 0.9, drag: 2.4, grav: -0.4, floor: fl + 0.5 * sk, color: [0.12, 0.08, 0.06] }); }
    ctx.task(dur, (dt, t) => {
      const u = t / dur, pw = (1 - smooth(0.45, 1, u)) * (0.85 + 0.15 * Math.sin(t * 23));
      L.I = 60 * pw * sk * (0.8 + 0.2 * Math.sin(t * 31));
      acc += dt * 40 * pw * clamp(ctx.qp, 0.35, 1.2);
      while (acc >= 1) {
        acc--; const low = R() < 0.75, q = add(add(base, side, R.sym(w / 2)), UP, low ? R.range(0.3, 0.8) * sk : R.range(0.8, h * 0.8));
        const v = unit(add(add(d, side, R.sym(low ? 0.7 : 0.25)), UP, low ? 0.01 : R.range(0, 0.15)));
        const f = K.fire(q[0], q[1], q[2], { seq: R() < 0.8 ? 'roll' : 'blast', v, speed: reach * R.range(1.2, 2.4) * (0.5 + 0.5 * pw), life: R.range(1.1, 1.9), s0: R.range(0.45, 0.7) * sk, s1: R.range(1.0, 1.8) * sk, heat: R.range(0.9, 1.2), cool: 0.4, drag: 2.2, grav: low ? -0.25 : -1.2, floor: fl + 0.4 * sk, color: [0.1, 0.07, 0.05], a: 0.9, grow: 2.5 });
        f.turb = 2; f.ceil = ceil; if (low) { f.aspect = 0.75; f.rot = R.sym(0.4); f.spin = R.sym(0.2); }
      }
      acc2 += dt * 20 * pw * ctx.qp;
      while (acc2 >= 1) { acc2--; const q = add(mouth, d, R() * 2), v = unit(add(d, [R.sym(0.5), R.range(0, 0.6), R.sym(0.5)])); K.ember(q[0], q[1], q[2], v[0] * 9, v[1] * 9, v[2] * 9, { size: 0.03 }); }
    }, () => L.remove());
    K.sparks(mouth, d, 60, { speed: 18, spread: 0.4, life: 1 });
    aftermath(add(mouth, d, reach * 0.4), rad * 0.7, k, { n: 6, delay: dur * 0.6, dir: d });
    if (ctx.detail >= 2) K.wave({ kind: 'haze', pos: add(add(mouth, d, reach * 0.4), UP, 1), r0: 3 * sk, r1: 4 * sk, life: dur + 1.5, str: 1 });
    for (let i = 1; i <= 3; i++) if (e.o.decal !== false) ctx.decals.add('scorch', add(base, d, i * reach * 0.25), UP, { size: 3.5 * sk, opacity: 0.8 - i * 0.15 });
  }

  E.explosion = e => explode(e, { heli: 'crash', helicopter: 'crash', big: 'crash', lift: 'elevator', door: 'elevator' }[e.o.kind] || e.o.kind || 'default');

  // A slower, smokeless-to-smoky bloom of fuel.
  E.fireball = e => {
    const k = e.scale, rad = e.o.radius || 2.4 * k, p = e.pos, d = e.dir, dur = e.o.dur || 2.2;
    if (e.o.kind === 'elevator') return elevator(e, rad, k);
    // An elevator blast fired in the same instant already fills this space with fire.
    if (ctx.seen('elevator', p, 8)) return;
    ctx.mark('explosion', p);
    const fl = ctx.floorAt(p[0], p[1] + 0.5, p[2]), floor = p[1] - fl < rad * 1.5 ? fl + rad * 0.3 : undefined;
    K.light(p, e.color || FIRE, 60 * Math.sqrt(k), dur, rad * 7, { flicker: 0.4 });
    K.glow(p[0], p[1], p[2], rad * 2.2, FIRE, 0.25 * K.flashK(), dur * 0.7, { fin: 0.1 });
    for (let i = K.n1(12 * Math.min(1.8, Math.sqrt(k))); i > 0; i--) {
      const v = d ? R.cone(d, 0.35) : unit(add(R.dir(), UP, 0.5)), q = add(p, R.dir(), rad * 0.25);
      K.fire(q[0], q[1], q[2], { seq: i % 4 ? 'roll' : 'blast', v, speed: rad * R.range(1, d ? 4 : 2.4), life: dur * R.range(0.6, 1.1), s0: rad * 0.3, s1: rad * R.range(0.7, 1.1), heat: R.range(0.8, 1.05), cool: 0.35, drag: 2.2, grav: -rad * 0.6, delay: R() * dur * 0.25, floor, grow: 3 });
    }
    for (let i = K.n(24); i > 0; i--) { const v = R.dir(); K.ember(p[0], p[1], p[2], v[0] * 4 * k, Math.abs(v[1]) * 5 * k, v[2] * 4 * k, { size: 0.03 * Math.sqrt(k) }); }
    aftermath(add(p, UP, rad * 0.5), rad * 0.8, k, { n: 5, delay: dur * 0.45 });
    if (ctx.detail >= 2) K.wave({ kind: 'haze', pos: add(p, UP, rad), r0: rad, r1: rad * 1.8, life: dur * 1.4, str: 0.9 });
  };

  // ------------------------------------------------------------ pressure
  E.shockwave = e => {
    const k = e.scale, rad = e.o.radius || TUNE.shockwaveRadiusM * k, life = e.o.dur || TUNE.shockwaveSec, p = e.pos;
    const fl = ctx.floorAt(p[0], p[1] + 0.3, p[2]);
    const kind = e.o.kind || (e.normal ? 'wall' : e.dir ? 'cone' : p[1] - fl < 0.4 ? 'ground' : 'air');
    const c = e.color || [0.75, 0.88, 1], glow = e.o.glow ?? (e.color ? 0.6 : 0.06), str = (e.o.strength || 1) * 1.8;
    // With refraction the front shows by itself; a drawn ring is only for the fallback or tinted waves.
    const drawn = !!e.color || ctx.detail < 1 || !ctx.on('distortion');
    if (kind === 'ground') {
      const g = [p[0], (isFinite(fl) ? fl : p[1]) + 0.1, p[2]];
      K.wave({ kind: 'ring', pos: g, normal: UP, r0: rad * 0.1, r1: rad * 1.25, life, str, width: 0.1, param: 2, color: c, glow });
      K.wave({ kind: 'sphere', pos: g, r0: rad * 0.1, r1: rad * 0.8, life: life * 0.7, str: str * 0.6, param: 0.3, color: c, glow: glow * 0.5 });
      if (drawn) K.ring(g, UP, rad * 0.1, rad * 1.2, life, c, 1, { tile: SPR.shock, a: 0.12 + glow * 0.6 });
      if (e.o.dust !== false) {
        const S = SURF[surfaceOf(e.o.surface || ctx.col.groundMat(g[0], g[1], g[2]))], n = K.n(clamp(rad * 4, 8, 28));
        for (let i = 0; i < n; i++) { const a = i / n * 6.283 + R.sym(0.15), d = [Math.cos(a), 0.04, Math.sin(a)]; K.puff(g[0] + d[0] * 0.4, g[1] + 0.15, g[2] + d[2] * 0.4, { seq: i % 2 ? 'wisp' : 'smoke', v: d, speed: rad * R.range(2.2, 3), life: R.range(1, 1.8), s0: 0.2 + rad * 0.04, s1: 0.4 + rad * 0.16, color: S.dust, a: 0.35, drag: 3.2, grav: -0.1, floor: g[1] + 0.1 }); }
      }
      ctx.blast(g, rad, 6 * Math.sqrt(k));
    } else if (kind === 'air') {
      K.wave({ kind: 'sphere', pos: p, r0: rad * 0.08, r1: rad, life, str, param: 0.5, color: c, glow });
      K.wave({ kind: 'ring', pos: p, r0: rad * 0.1, r1: rad * 1.2, life: life * 0.9, str: str * 0.8, width: 0.08, param: 3, color: c, glow });
      if (drawn) K.ring(p, null, rad * 0.1, rad * 1.15, life * 0.8, c, 1, { tile: SPR.shock, a: 0.08 + glow * 0.5 });
      if (p[1] - fl < rad && e.o.dust !== false) E.land_dust({ ...e, pos: [p[0], fl, p[2]], scale: clamp(rad / 3, 0.6, 2.5), color: null });
      ctx.blast(p, rad, 6 * Math.sqrt(k));
    } else {
      const n = e.normal || e.dir || UP, push = kind === 'cone';
      for (let i = 0; i < (push ? 3 : 1); i++) K.wave({ kind: 'ring', pos: add(p, n, 0.05), normal: n, r0: rad * 0.08, r1: rad * (1.2 - i * 0.2), life, str, width: 0.1, param: 3, color: c, glow: glow + (drawn ? 0.1 : 0.03), delay: i * 0.07, vel: push ? mul(n, rad * 1.5) : null });
      if (drawn) K.ring(add(p, n, 0.05), n, rad * 0.1, rad, life * 0.8, c, 1, { tile: SPR.shock, a: 0.1 + glow * 0.5 });
      if (push) ctx.blast(add(p, n, rad * 0.5), rad, 6 * Math.sqrt(k));
    }
  };

  E.ground_crack = e => {
    const k = e.scale, n = e.normal || UP; let p = e.pos;
    if (!e.normal) p = [p[0], ctx.floorOr(p), p[2]];
    const s = surfaceOf(e.o.surface || (e.normal ? 'concrete' : ctx.col.groundMat(p[0], p[1], p[2]))), S = SURF[s] === SURF.water ? SURF.concrete : SURF[s];
    const size = (e.o.radius ? e.o.radius * 2 : 4 * k);
    if (e.o.decal !== false) { ctx.decals.add('crack', p, n, { size, grow: 0.12 }); if (k > 0.8) ctx.decals.add('crack', p, n, { size: size * 0.55, opacity: 0.8 }); }
    const [tx, ty, tz, bx, by, bz] = basis(n, [0, 0, 0, 0, 0, 0]);
    const radial = a => [tx * Math.cos(a) + bx * Math.sin(a), ty * Math.cos(a) + by * Math.sin(a), tz * Math.cos(a) + bz * Math.sin(a)];
    // slabs heaved up around the crater
    const cnt = Math.min(18, K.nd(9 * Math.sqrt(k)));
    for (let i = 0; i < cnt; i += 6) ctx.destr.chunks(add(p, n, 0.08), n, Math.min(6, cnt - i), 0.07 * clamp(k, 0.6, 2), S.chip, s === 'wood' ? 'wood' : 'concrete', 4 * Math.sqrt(k), 0.55, [size * 0.3 * (1 - Math.abs(n[0])), size * 0.3 * (1 - Math.abs(n[1])), size * 0.3 * (1 - Math.abs(n[2]))]);
    K.chips(s === 'wood' ? 'splinter' : 'rock', add(p, n, 0.05), n, 24 * k, S.chip, { speed: 6, spread: 0.6, size: 0.025, jitter: size * 0.15 });
    const m = K.n(10 * Math.sqrt(k) + 2);
    for (let i = 0; i < m; i++) {
      const r = radial(i / m * 6.283 + R.sym(0.3)), q = add(add(p, r, size * R.range(0.1, 0.4)), n, 0.15);
      K.puff(q[0], q[1], q[2], { v: unit(add(r, n, 0.5)), speed: R.range(1.5, 4) * Math.sqrt(k), life: R.range(1.4, 2.6), s0: 0.2 * k + 0.1, s1: R.range(0.6, 1.1) * (0.5 + k * 0.5), color: e.color || S.dust, a: 0.45, drag: 3, delay: R() * 0.08 });
    }
    // dust spurting from the running cracks
    for (let i = K.n(8); i > 0; i--) { const r = radial(R() * 6.283); for (let j = 1; j <= 3; j++) { const q = add(p, r, size * 0.14 * j); const f = K.mote(SPR.jet, q[0], q[1], q[2], 0.4, 0.08, 0.2, S.dust, { a: 0.5, delay: j * 0.04, grow: 2 }); K.axis(f, n, 0.2, 0.7 * Math.sqrt(k), 3); } }
  };
}
