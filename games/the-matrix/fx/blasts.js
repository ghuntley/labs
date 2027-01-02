// Explosions, fireballs, shockwaves and ground fractures.
import { TUNE } from './tuning.js';
import { SPR } from './textures.js';
import { SURF, surfaceOf, color, add, mul, unit, cross, clamp, basis, smooth } from './util.js';
import { glitterShell } from './glitter.js';
import { blasts3d } from './blasts3d.js';

const UP = [0, 1, 0], FIRE = [1, 0.42, 0.12], SOOT = [0.045, 0.042, 0.04];

export function blasts(ctx, K, E) {
  const R = ctx.rng, X = ctx.blasts3d = blasts3d(ctx);
  // Hero elements thin out less than filler on low tiers.
  const hero = n => (ctx.on('particles') ? Math.max(1, Math.round(n * clamp(0.4 + ctx.qp * 0.6, 0.5, 1.2))) : 0);

  // Burning fragments that arc away trailing smoke.
  function trails(p, n, speed, k, dir) {
    for (let i = 0; i < n; i++) {
      let d = dir ? R.cone(dir, 0.6) : R.dir(); if (!dir) d = unit([d[0], Math.abs(d[1]) * 0.9 + 0.2, d[2]]);
      const pos = [...p], v = mul(d, speed * R.range(0.6, 1.3)), life = R.range(0.7, 1.5); let acc = 0;
      ctx.task(life, (dt, t) => {
        v[1] -= 9.8 * dt; const dr = Math.exp(-0.8 * dt); for (let j = 0; j < 3; j++) { v[j] *= dr; pos[j] += v[j] * dt; }
        if (ctx.col.contact(pos[0], pos[1], pos[2], 0.05)) return true;
        const u = 1 - t / life; ctx.spr.put(SPR.dot, pos[0], pos[1], pos[2], 0.06 * k * (0.5 + u), 6, 2.2, 0.5, 1);
        acc += dt * 22 * ctx.qp;
        while (acc > 1) { acc--; K.puff(pos[0], pos[1], pos[2], { seq: 'wisp', life: R.range(0.7, 1.3), s0: 0.08 * k, s1: 0.4 * k, color: [0.08, 0.075, 0.07], a: 0.45 * u + 0.1, grav: -0.3 }); }
      });
    }
  }

  function aftermath(p, rad, k, o = {}) {
    const n = K.n1((o.n || 8) * Math.min(1.6, Math.sqrt(k)));
    for (let i = 0; i < n; i++) {
      const d = R.dir(), q = add(p, [d[0], Math.abs(d[1]) * 0.8, d[2]], rad * 0.5 * R());
      K.puff(q[0], q[1], q[2], { v: o.dir ? add(R.cone(o.dir, 0.5), UP, 0.6) : [d[0] * 0.5, 1, d[2] * 0.5], speed: R.range(1, 2.5) * Math.sqrt(k), life: TUNE.explosionSmokeSec * R.range(0.6, 1.2) * (o.life || 1), s0: rad * 0.5, s1: rad * R.range(0.9, 1.4), color: o.color || [0.06, 0.057, 0.055], color1: o.color1 || [0.16, 0.16, 0.16], a: o.a ?? 0.7, drag: 1.2, grav: -0.5 * Math.sqrt(k), delay: (o.delay ?? 0.6) + R() * 0.6, fin: 0.2, turb: 0.6, wind: 1 });
    }
  }

  function common(e, p, rad, k, o = {}) {
    const fl = ctx.floorAt(p[0], p[1] + 0.5, p[2]), near = p[1] - fl < rad * 1.2, I = K.flashK();
    ctx.mark('explosion', p);
    const lag = o.lag || 0;
    K.glow(p[0], p[1], p[2], rad * 1.1, o.flashColor || [1, 0.6, 0.3], 2.2 * I * (o.flash ?? 1), ctx.flashLife(0.12), { tile: SPR.glow, s1: rad * 1.8, delay: lag });
    K.glow(p[0], p[1], p[2], rad * 2.4, FIRE, 0.12 * I, 0.9, { s1: rad * 3, delay: lag });
    const light = () => o.noLight || K.light(add(p, o.lightOff || UP, rad * 0.5), e.color || FIRE, TUNE.explosionLight * Math.sqrt(k) * (o.light || 1), TUNE.explosionLightSec * (o.lightDur || 1), rad * 7, { flicker: 0.35 });
    if (lag > 0) ctx.task(lag + 0.1, (dt, t) => { if (t >= lag) { light(); return true; } }); else light();
    if (e.o.wave !== false) {
      K.wave({ kind: 'sphere', pos: p, r0: rad * 0.4, r1: rad * 4, life: 0.5, str: 1.4, param: 0.6, color: [1, 0.8, 0.6], glow: 0.03 });
      if (near) K.wave({ kind: 'ring', pos: [p[0], fl + 0.15, p[2]], normal: UP, r0: rad * 0.5, r1: rad * 4.5, life: 0.7, str: 1.3, width: 0.1 });
      if (ctx.detail >= 2) K.wave({ kind: 'haze', pos: add(p, UP, rad * 0.8), r0: rad * 1.2, r1: rad * 2, life: 2.5, str: 0.7, delay: 0.3 });
    }
    if (e.o.push !== false) ctx.blast(p, rad * 3.5, TUNE.explosionForceMps * Math.sqrt(k));
    const cd = ctx.camDist(p); if (cd < rad * 14 && rad > 1.2) ctx.light.steady(lag + (o.hold || 1.4));
    if (e.o.screen !== false && cd < rad * 8) ctx.screen.push('flash', 0.25 * (1 - cd / (rad * 8)), 0.35, { color: [1, 0.65, 0.35] });
    if (near && e.o.decal !== false && o.scorch !== false) ctx.decals.add('scorch', [p[0], fl, p[2]], UP, { size: rad * 2.2 });
    return { fl, near };
  }

  function explode(e, kind) {
    // `scale` is on one shared scale for every kind; a crash without a scale is sized for a helicopter.
    const k = kind === 'crash' ? (e.o.scale > 0 ? Math.max(e.scale, 1.5) : TUNE.crashScale) : e.scale, rad = (e.o.radius || TUNE.explosionRadiusM * k), p = e.pos;
    const kk = rad / TUNE.explosionRadiusM, sk = Math.sqrt(kk);
    if (kind === 'elevator') { const s = e.scale > 1 ? 1 + (e.scale - 1) * 0.4 : e.scale; return elevator({ ...e, scale: s }, TUNE.explosionRadiusM * s, s); }
    const soot = e.o.smokeColor ? color(e.o.smokeColor, SOOT) : SOOT, ash = e.o.smokeColor ? soot : [0.13, 0.13, 0.13];
    if (kind === 'crash') return crash(e, p, rad, kk, sk, soot);
    const vol = X.can(e, rad);
    const { fl, near } = common(e, p, rad, kk, { noLight: vol, flash: vol ? 0.5 : 1 });
    const ground = kind === 'ground' || (kind !== 'air' && near), floor = ground ? fl + rad * 0.3 : undefined;
    const c = ground ? [p[0], Math.max(p[1], fl + rad * 0.6), p[2]] : p;
    // Bigger blasts unfold more slowly.
    const T = clamp(0.7 + 0.3 * sk, 0.65, 1.6);
    const bias = d => (e.dir ? unit(add(d, e.dir, 0.8)) : d);
    const small = rad < 1.2;

    const H = e.o.heat > 0 ? e.o.heat : 1;
    // one dominant body, a few shoulders, and quick tongues thrown clear
    if (vol) X.explode(e, p, c, rad, { fl, ground: ground && isFinite(fl), T, soot, sk });
    else if (ground && !small) {
      K.fire(p[0], fl, p[2], { seq: 'ground', life: 4.2 * T, s0: rad * 1.0, s1: rad * 1.25, burn: 0.3, heat: 1.15 * H, cool: 0.1, color: soot, color1: ash, fout: 0.4, erode: 0.15, v: e.dir ? [e.dir[0], 0, e.dir[2]] : null, speed: rad * 0.4, drag: 1.5 });
      K.fire(p[0], fl, p[2], { seq: 'burst', life: 1.1 * T, s0: rad * 0.8, s1: rad * 1.05, heat: 1.3 * H, cool: 0.3, to: 0.8, bias: rad * 0.3 });
    } else K.fire(c[0], c[1], c[2], { seq: small ? 'blast' : 'blast1', life: (small ? 2.2 : 4) * T, s0: rad * 0.95, s1: rad * 1.15, burn: 0.32, heat: 1.15 * H, cool: 0.1, color: soot, color1: ash, floor, v: bias(UP), speed: rad * 0.5, drag: 1.5, grav: -0.5 * sk, rot: R.sym(0.5), spin: R.sym(0.06), fout: 0.4, erode: 0.15 });
    const n = small || vol ? 0 : hero(ground ? 3 : 4);
    for (let i = 0; i < n; i++) {
      const a = (i / n) * 6.283 + R.sym(0.5);
      const d = bias(unit([Math.cos(a), ground ? R.range(0.1, 0.7) : R.sym(0.8), Math.sin(a)]));
      const q = add(c, d, rad * 0.3), s = rad * R.range(0.5, 0.68);
      K.fire(q[0], q[1], q[2], { seq: i % 2 ? 'blast2' : 'blast3', v: d, speed: rad * R.range(1.0, 1.8), drag: 3.2, life: R.range(2.6, 3.6) * T, s0: s * 0.8, s1: s, burn: 0.35, from: 0.03, heat: R.range(0.95, 1.2), cool: 0.15, color: soot, color1: ash, floor, delay: R.range(0.03, 0.16), grav: -0.7 * sk, rot: R.sym(1.2), spin: R.sym(0.1), fout: 0.4, erode: 0.2 });
    }
    for (let i = vol ? 0 : K.n(small ? 1 : 4); i > 0; i--) {
      let d = bias(R.dir()); if (ground) d = unit([d[0], Math.abs(d[1]) + 0.1, d[2]]);
      const q = add(c, d, rad * 0.3);
      K.fire(q[0], q[1], q[2], { seq: 'roll', v: d, speed: rad * R.range(2.5, 4), drag: 4, life: R.range(0.5, 0.8) * T, s0: rad * 0.2, s1: rad * R.range(0.35, 0.5), heat: 1.3, cool: 0.4, floor, from: 0.1, delay: R() * 0.08, bias: rad * 0.2 });
    }
    if (!small) aftermath(add(c, UP, rad * 0.5), rad, kk, { dir: e.dir, delay: (vol ? 2.6 : 1.4) * T, n: vol ? 3 : 4, color: soot, a: vol ? 0.35 : 0.5 });

    if (ground) { // dust skirt racing outward
      const m = K.n(16), Sf = SURF[surfaceOf(e.o.surface || ctx.col.groundMat(p[0], fl, p[2]))];
      for (let i = 0; i < m; i++) {
        const a = i / m * 6.283 + R.sym(0.25), d = [Math.cos(a), 0.04, Math.sin(a)];
        const f = K.puff(p[0] + d[0] * rad * 0.4, fl + rad * 0.12, p[2] + d[2] * rad * 0.4, { seq: i % 2 ? 'wisp' : 'smoke', v: d, speed: rad * R.range(2.5, 4.5), life: R.range(1.6, 2.8), s0: rad * 0.3, s1: rad * R.range(0.7, 1.0), color: mul(Sf.dust, 0.4), a: 0.28, drag: 3, grav: -0.1, floor: fl + rad * 0.1, aspect: 0.6, erode: 0.45, delay: 0.05 });
        f.rot = R.sym(0.3); f.spin = 0;
      }
      if (e.o.debris !== false) K.chips('rock', [p[0], fl + 0.3, p[2]], UP, 30 * sk, mul(Sf.chip, 0.5), { speed: 11 * sk, spread: 0.6, size: 0.05 * sk, jitter: rad * 0.3 });
    } else if (e.o.debris !== false) K.chips('flake', c, e.normal || null, 24 * sk, [0.08, 0.08, 0.08], { speed: 14 * sk, size: 0.07 * sk, spread: 0.8, life: 6 });
    K.sparks(c, ground ? UP : null, 50 * sk, { speed: 16 * sk, spread: 0.75, life: 1.0, size: 0.014 * sk, stretch: 0.04 });
    for (let i = K.n(36 * sk); i > 0; i--) { const d = R.dir(), q = add(c, d, rad * 0.5); K.ember(q[0], q[1], q[2], d[0] * 6 * sk, Math.abs(d[1]) * 6 * sk + 1, d[2] * 6 * sk, { size: R.range(0.02, 0.045) * sk, life: R.range(1.2, 3), delay: R() * 0.4 }); }
    if (ctx.detail >= 1) trails(c, Math.round(5 * Math.min(1.6, sk) * ctx.qp), 13 * sk, sk, ground ? null : e.normal);
  }

  // A helicopter into a glass tower: a shell of pulverised glass, a white-hot core inside it,
  // then rolling lobes that char into black smoke within a couple of seconds.
  function crash(e, p, rad, kk, sk, soot) {
    const nrm = e.normal || e.dir, glass = e.o.glass !== false, T = e.o.dur || TUNE.crashBurnSec; // seconds until smoke has the upper hand
    const lag = e.o.lag >= 0 ? e.o.lag : glass ? TUNE.crashLagSec * clamp(T / 2.4, 0.5, 1.25) : 0, vol = X.can(e, rad, true), H = e.o.heat > 0 ? e.o.heat : 1;
    common(e, p, rad, kk, { light: 2, lightDur: 1.8, scorch: false, flash: vol ? 0.3 : 0.6, lag, lightOff: nrm || UP, noLight: vol, hold: T * 1.1, flashColor: [1, 0.9, 0.7] });
    if (glass && lag > 0) K.light(add(p, nrm || UP, rad * 0.6), [0.55, 0.9, 1], TUNE.explosionLight * sk * 1.5, lag + 0.2, rad * 6);
    const c = nrm ? add(p, nrm, rad * 0.3) : p;
    const out = b => (nrm ? unit(add(R.dir(), nrm, b)) : R.dir());
    // directions spread across the face of the wall
    const B = nrm ? basis(nrm, [0, 0, 0, 0, 0, 0]) : null;
    const around = (a, lift) => (B ? unit([B[0] * Math.cos(a) + B[3] * Math.sin(a) + nrm[0] * lift, B[1] * Math.cos(a) + B[4] * Math.sin(a) + nrm[1] * lift, B[2] * Math.cos(a) + B[5] * Math.sin(a) + nrm[2] * lift]) : R.dir());
    if (glass) glassCloud(c, rad, nrm, 1, { heat: 1.6, lag, cold: !vol });
    const dark = e.o.smokeColor ? soot : [0.04, 0.04, 0.042], dark1 = e.o.smokeColor ? soot : [0.075, 0.078, 0.085];
    if (vol) X.crash(e, p, rad, nrm, lag, T, soot);
    else {
      // white-hot core, blooming inside the glass
      for (let i = 0; i < hero(3); i++) {
        const d = around(i * 2.1 + R(), 0.8), q = add(c, d, rad * 0.15);
        K.fire(q[0], q[1], q[2], { seq: 'roll', v: d, speed: rad * 1.0, drag: 2.5, life: T * R.range(0.5, 0.65), s0: rad * 0.4, s1: rad * R.range(0.7, 0.85), heat: 5 * H, cool: 0.7, delay: lag + i * 0.04, grav: -rad * 0.1, grow: 5, bias: rad * 0.3, to: 0.85 });
      }
      // A few large bodies rather than many small ones: one heart and a handful of lobes.
      const body = (q, seq, s, o) => K.fire(q[0], q[1], q[2], { seq, s0: s * 0.8, s1: s, from: 0.05, color: dark, color1: dark1, grav: -rad * 0.06, grow: 4, spin: R.sym(0.06), fout: 0.4, erode: 0.12, cool: 0.3, ...o, heat: (o.heat || 1) * H, burn: (o.burn || T * 0.8) / o.life });
      body(c, 'blast1', rad * 1.05, { life: 7, heat: 2.2, v: nrm || UP, speed: rad * 0.35, drag: 1.2, delay: lag + 0.05, rot: R.sym(0.4), spin: 0.03, bias: rad * 0.1 });
      const n = hero(5), a0 = R() * 6.283;
      for (let i = 0; i < n; i++) {
        const d = around(a0 + (i / n) * 6.283 + R.sym(0.6), R.range(0.2, 0.7)), q = add(c, d, rad * 0.3);
        body(q, ['blast1', 'blast2', 'blast3'][i % 3], rad * R.range(0.5, 0.9), { v: d, speed: rad * R.range(0.9, 2.0), drag: 2.4, life: R.range(5.5, 7), burn: T * R.range(0.6, 1.0), heat: R.range(1.4, 1.9), delay: lag + 0.08 + R() * 0.25, rot: R.sym(1.2) });
      }
      // a couple of late pockets still glowing at the rim
      for (let i = 0; i < hero(3); i++) {
        const d = around(a0 + 1 + i * 2.3 + R.sym(0.5), R.range(0.3, 0.8)), q = add(c, d, rad * R.range(0.6, 0.9));
        body(q, i % 2 ? 'blast2' : 'blast1', rad * R.range(0.45, 0.6), { v: d, speed: rad * 0.35, drag: 1.5, life: R.range(4, 5), burn: T * R.range(0.5, 0.8), heat: 1.1, cool: 0.6, delay: lag + T * R.range(0.35, 0.6), from: 0.2, fin: 0.08, bias: rad * 0.3 });
      }
    }
    aftermath(c, rad * 1.1, kk, { n: vol ? 5 : 8, delay: lag + T * (vol ? 1.8 : 1.1), life: 1.8, color: dark, color1: [0.1, 0.1, 0.11], dir: nrm, a: vol ? 0.4 : 0.6 });
    if (e.o.debris !== false) {
      K.chips('flake', c, nrm || null, 24 * sk, [0.06, 0.06, 0.06], { speed: 16 * sk, size: 0.1 * sk, spread: 0.8, life: 6 });
      for (let i = K.n(30); i > 0; i--) { const d = out(0.7), m = K.mote(SPR.chip, c[0], c[1], c[2], R.range(2, 3.5), R.range(0.08, 0.25) * sk * 0.6, 0.1 * sk * 0.6, [0.05, 0.05, 0.05], { v: d, speed: rad * R.range(1.2, 3), drag: 1.2, grav: 7, spin: R.sym(6), delay: lag * R() }); m.s1 = m.s0; m.aspect = R.range(0.3, 1); }
    }
    K.sparks(c, nrm, 40, { speed: 22 * sk, spread: 0.8, life: 1.0, size: 0.02 * sk, stretch: 0.04, delay: lag });
    for (let i = K.n(40); i > 0; i--) { const d = out(0.6), q = add(c, d, rad * 0.5); K.ember(q[0], q[1], q[2], d[0] * rad, d[1] * rad + 2, d[2] * rad, { size: R.range(0.03, 0.06) * sk, life: R.range(1.5, 3.5), delay: lag + R() * 1.2, turb: 6 }); }
    if (ctx.detail >= 1) trails(c, Math.round(5 * ctx.qp), 14 * sk, sk * 1.3, nrm);
  }

  // A shell of pulverised glass: pale billows wrapped in thousands of glinting specks.
  function glassCloud(c, rad, nrm, amt, o = {}) {
    // one cloud per blast, even when several callers ask for it
    if (ctx.seen('glasscloud', c, rad * 1.5)) { if (o.heat && lastShell && !lastShell.dead) lastShell.heat = o.heat; return; }
    ctx.mark('glasscloud', c);
    const out = b => (nrm ? unit(add(R.dir(), nrm, b)) : R.dir());
    lastShell = glitterShell(ctx, c, rad * (o.heat ? 1.75 : 1.55), nrm, { amount: amt, heat: o.heat || 0, lag: o.lag || 0.3, life: o.heat ? 5 : 4.2 });
    if (o.heat) {
      // the cold flash at the heart of the storm
      const lag = o.lag || 0.3, q = nrm ? add(c, nrm, rad * 0.2) : c;
      K.glow(q[0], q[1], q[2], rad * 0.4, [0.2, 0.9, 1], (o.cold ? 1.0 : 0.35) * K.flashK(), lag + 0.25, { s1: rad * 0.9, grow: 3, fin: 0.15, fout: 0.5 });
      if (o.cold) for (let i = 0; i < hero(4); i++) { const d = out(0.6), f = K.puff(q[0], q[1], q[2], { v: d, speed: rad * 1.6, life: lag + 0.3, s0: rad * 0.3, s1: rad * 0.8, color: [0.3, 0.95, 1], a: 0.45, emis: 1.4, drag: 3, grow: 4, fin: 0.1, fout: 0.5, grav: 0 }); f.bias = rad * 0.2; }
    }
    const B = nrm ? basis(nrm, [0, 0, 0, 0, 0, 0]) : null, n = K.n1(16 * amt);
    for (let i = 0; i < n; i++) {
      const a = (i / n) * 6.283 + R.sym(0.2), lift = o.heat ? R.range(0.0, 0.45) : R.range(0.1, 0.9);
      const d = B ? unit(add([B[0] * Math.cos(a) + B[3] * Math.sin(a), B[1] * Math.cos(a) + B[4] * Math.sin(a), B[2] * Math.cos(a) + B[5] * Math.sin(a)], nrm, lift)) : out(0);
      const g = R.range(0.55, 0.8), q = add(c, d, rad * 0.2);
      // around a fire the billows stay at the rim and behind it, so they frame the flames
      const f = K.puff(q[0], q[1], q[2], { v: d, speed: rad * R.range(2.6, 3.4), life: R.range(2.0, 3.2), s0: rad * 0.3, s1: rad * R.range(0.55, 0.75), color: [g * 0.8, g, g * 0.98], a: o.heat ? 0.3 : 0.4, emis: o.heat ? 0.08 : 0, drag: 2.6, grav: 0.5, grow: 3, fin: 0.04, erode: 0.3, seq: i % 3 ? 'wisp' : 'smoke', dust: 0.8 });
      if (o.heat) { f.bias = -rad * 0.8; f.life *= 1.15; }
    }
    for (let i = K.n(30 * amt); i > 0; i--) {
      const d = out(0.5), q = add(c, d, rad * 0.2);
      const g = K.glow(q[0], q[1], q[2], rad * R.range(0.008, 0.02), [0.85, 1, 1], 2.5, R.range(1.2, 3), { tile: SPR.glint, fout: 0.5 });
      K.velv(g, d, rad * R.range(2.5, 4)); g.drag = 2.6; g.grav = 2; g.flick = 0.9; g.spin = R.sym(8);
    }
  }
  let lastShell = null;
  ctx.glassCloud = (c, rad, nrm, amt = 1) => glassCloud(c, rad, nrm, amt);

  // Fire vomiting out of a lift doorway and rolling along the floor.
  function elevator(e, rad, k) {
    const d = unit(e.dir ? [e.dir[0], 0, e.dir[2]] : e.normal ? [e.normal[0], 0, e.normal[2]] : [0, 0, 1], [0, 0, 1]), side = cross(d, UP);
    const fl = ctx.floorOr(e.pos), base = [e.pos[0], fl, e.pos[2]], w = e.size ? e.size[0] : 2.4 * e.scale, h = e.size ? e.size[1] : 2.6 * Math.min(e.scale, 1.15);
    const dur = e.o.dur || 2.6, reach = e.o.reach || 9 * e.scale, mouth = add(base, UP, h * 0.5);
    const probe = add(add(base, d, 1.5), UP, 1), ceil = ctx.col.ceiling(probe[0], probe[1], probe[2]);
    const room = isFinite(ceil) ? Math.max(2, ceil - fl) : 8;
    // keep the flow inside a corridor
    const wall = s => { const hit = ctx.col.ray(probe, mul(side, s), 12); return hit ? hit.t : 12; };
    const wl = wall(-1), wr = wall(1), half = Math.max(w * 0.5, Math.min(wl, wr));
    ctx.mark('elevator', base);
    // Smoke and fire emitters started alongside wait for this blaze to pass.
    const blaze = ctx.blaze = { p: add(base, d, reach * 0.3), r: Math.max(8, reach), until: ctx.time + dur * 0.8 };
    const vol = X.can(e, rad, true), H = e.o.heat > 0 ? e.o.heat : 1;
    common({ ...e, o: { ...e.o, wave: false } }, add(mouth, d, 1.5), rad, k, { lightDur: 1.6, light: 0.8, flash: 0.4, noLight: vol, hold: dur });
    if (e.o.wave !== false) K.wave({ kind: 'sphere', pos: add(mouth, d, 1.5), r0: rad * 0.3, r1: rad * 2.5, life: 0.45, str: 1.2, param: 0.5, color: [1, 0.8, 0.6], glow: 0.02 });
    const L = vol ? { remove() {} } : ctx.light.hold(add(add(mouth, d, 3), UP, 0.3), FIRE, 0, rad * 8);
    const L2 = ctx.detail >= 2 && !vol ? ctx.light.hold(add(add(mouth, d, reach * 0.55), UP, 0), FIRE, 0, rad * 6) : null;
    let acc = 0, acc2 = 0, acc3 = 0;
    const sk = Math.sqrt(e.scale), q = clamp(ctx.qp, 0.4, 1.2);
    const at = (x, y, z) => [base[0] + side[0] * x + d[0] * z, fl + y, base[2] + side[2] * x + d[2] * z];
    const dirOf = (x, y) => unit([d[0] + side[0] * x, y, d[2] + side[2] * x]);
    const top = fl + room - 0.6;
    // Keep the front short of a camera looking straight down the corridor.
    const toCam = (ctx.camPos[0] - base[0]) * d[0] + (ctx.camPos[2] - base[2]) * d[2];
    const far = toCam > 4 ? Math.min(reach, Math.max(reach * 0.6, toCam - 4)) : reach;

    // the door stays full of fire: a standing column with bursts climbing out of it
    const tall = Math.min(h * 1.3, room * 0.95), wide = Math.max(w, 1.6);
    const col = (life, delay, o = {}) => { const p0 = at(o.x || 0, 0, o.z ?? 0.6); return K.fire(p0[0], fl, p0[2], { seq: 'pillar', life, delay, s0: tall * 0.45, s1: tall * 0.58, grow: 3, cool: 0.25, fin: 0.06, fout: 0.35, ...o, heat: (o.heat ?? 1.15) * H }); };
    if (vol) X.elevator(e, { base, d, side, w, h, dur, far, half, room, sk });
    else {
      col(dur + 1.0, 0, { heat: 1.3 });
      col(dur * 0.95, 0.08, { x: wide * 0.25, z: 1.0, s0: tall * 0.35, s1: tall * 0.45, heat: 1.05 });
      col(dur * 0.8, 0.2, { x: -wide * 0.3, z: 1.3, s0: tall * 0.3, s1: tall * 0.38, heat: 1.1 });
      K.fire(...at(0, 0, 0.9), { seq: 'column', life: 1.3, s0: tall * 0.5, s1: tall * 0.62, heat: 1.6, cool: 0.4, to: 0.75, bias: 0.3 });
    }

    // a body of fire thrown out along the floor; it travels about `dist` metres
    const throwOut = (seq, x, sx, dist, size, life, o = {}) => {
      const drag = o.drag || 2.4, p0 = at(x, o.y || 0, o.z ?? 0.5);
      // limit sideways travel to the free width
      const lim = Math.max(0, half - Math.abs(x) - size * (o.spread || 1.2)) / Math.max(dist, 0.1);
      return K.fire(p0[0], p0[1], p0[2], { seq, v: dirOf(clamp(sx, -lim - 0.03, lim + 0.03), o.sy || 0), speed: dist * drag, drag, life, s0: size * (o.from0 || 0.6), s1: size, heat: (o.heat ?? 1.1) * H, cool: o.cool ?? 0.3, grav: o.grav ?? 0, grow: 3, from: o.from ?? 0.08, to: o.to ?? 0.9, fin: o.fin ?? 0.04, fout: o.fout ?? 0.3, delay: o.delay, aspect: o.aspect, bias: o.bias, ceil: top, fps: o.fps });
    };
    // Half-height of a carpet that spans `span` metres either side.
    const carpetFor = span => Math.min(span / 2.2, 0.85 * sk);
    const spanAt = z => Math.min(half * 0.95, wide * 0.7 + z * 0.4);

    if (!vol) {
      // initial slug: a hot mass bursting from the doorway
      for (let i = 0; i < hero(3); i++) {
        const s = R.range(0.8, 1.05) * sk;
        throwOut('roll', R.sym(w * 0.3), R.sym(0.25), far * R.range(0.2, 0.45), s, R.range(0.9, 1.2), { y: R.range(0.9, h * 0.65), sy: R.range(-0.05, 0.06), heat: 1.5, drag: 3, delay: i * 0.05, grav: -0.4 });
      }
      // the front that rolls down the floor, leaving burning ground behind it
      const rows = hero(5);
      for (let i = 0; i < rows; i++) {
        const u = (i + 1) / rows, z = far * (0.1 + 0.8 * u), s = carpetFor(spanAt(z)) * R.range(0.9, 1.1);
        throwOut('carpet', R.sym(0.2), R.sym(0.08), z, s, dur * R.range(0.85, 1.05) + 0.3, { drag: 2.2, spread: 2.2, from0: 0.5, heat: R.range(1.15, 1.3), cool: 0.3, fin: 0.1, fout: 0.4, delay: 0.1 + u * 0.6, aspect: 1.1 - 0.2 * u, fps: R.range(16, 22) });
      }
      for (let i = 0; i < hero(4); i++) throwOut(i % 2 ? 'surge' : 'burst', R.sym(w * 0.4), R.sym(0.4), far * R.range(0.35, 0.9), R.range(0.75, 1.0) * sk, R.range(1.3, 1.8), { heat: 1.3, drag: 2.6, delay: 0.05 + i * 0.08, to: 0.85 });
    }

    ctx.task(dur, (dt, t) => {
      const u = t / dur, pw = (1 - smooth(0.55, 1, u)) * (0.88 + 0.12 * Math.sin(t * 23));
      const fl2 = 0.8 + 0.2 * Math.sin(t * 31) * Math.sin(t * 17);
      L.I = 55 * pw * sk * fl2; if (L2) L2.I = 35 * pw * sk * smooth(0.05, 0.3, u) * (1.8 - fl2);
      // fresh surges keep pouring out
      if (!vol) acc += dt * 5 * pw * q;
      while (acc >= 1) {
        acc--; const z = far * R.range(0.25, 0.95) * (0.5 + 0.5 * pw);
        if (R() < 0.75) throwOut(R() < 0.6 ? 'surge' : 'burst', R.sym(w * 0.5), R.sym(0.5), z, R.range(0.6, 0.9) * sk, R.range(1.1, 1.6), { heat: R.range(1.1, 1.4), drag: 2.2, to: 0.85 });
        else throwOut('roll', R.sym(w * 0.4), R.sym(0.3), z * 0.5, R.range(0.55, 0.8) * sk, R.range(0.9, 1.3), { y: R.range(0.8, h * 0.75), sy: R.range(0, 0.12), heat: R.range(1.0, 1.25), grav: -0.8 });
      }
      // fuel flaring up off the burning floor
      if (!vol) acc3 += dt * 6 * pw * q * smooth(0.1, 0.3, u);
      while (acc3 >= 1) {
        acc3--; const z = far * R.range(0.15, 0.9), s = R.range(0.45, 0.7) * sk, p0 = at(R.sym(Math.max(0.2, spanAt(z) * 0.7)), 0, z);
        K.fire(p0[0], fl, p0[2], { seq: R() < 0.5 ? 'burst' : 'surge', v: d, speed: 2, drag: 1.5, life: R.range(0.9, 1.4), s0: s * 0.8, s1: s, heat: 1.1, cool: 0.4, from: 0.1, to: 0.85, fin: 0.12, fout: 0.4 });
      }
      acc2 += dt * 20 * pw * ctx.qp;
      while (acc2 >= 1) { acc2--; const p0 = at(R.sym(w), R.range(0.3, h), R() * 3), v = dirOf(R.sym(0.5), R.range(0, 0.5)); K.ember(p0[0], p0[1], p0[2], v[0] * 10, v[1] * 10, v[2] * 10, { size: 0.03 }); }
    }, () => { L.remove(); L2?.remove(); if (ctx.blaze === blaze) ctx.blaze = null; });
    K.sparks(mouth, d, 40, { speed: 16, spread: 0.4, life: 0.9 });
    aftermath(add(mouth, d, far * 0.3), rad * 0.6, k, { n: 4, delay: dur * 0.85, dir: d, a: 0.4 });
    if (ctx.detail >= 2) K.wave({ kind: 'haze', pos: add(add(mouth, d, far * 0.3), UP, 1.2), r0: 2.5 * sk, r1: 3.5 * sk, life: dur + 1.5, str: 0.5 });
    for (let i = 1; i <= 3; i++) if (e.o.decal !== false) ctx.decals.add('scorch', add(base, d, i * far * 0.25), UP, { size: 3.5 * sk, opacity: 0.8 - i * 0.15 });
  }

  E.explosion = e => explode(e, { heli: 'crash', helicopter: 'crash', big: 'crash', lift: 'elevator', door: 'elevator' }[e.o.kind] || e.o.kind || 'default');

  // A slower, smokeless-to-smoky bloom of fuel.
  E.fireball = e => {
    const k = e.scale, rad = e.o.radius || 2.4 * k, p = e.pos, d = e.dir, dur = e.o.dur || 2.2;
    if (e.o.kind === 'elevator') return elevator(e, rad, k);
    // An elevator or crash blast fired in the same instant already fills this space with fire.
    if (ctx.seen('elevator', p, 8) || ctx.seen('glasscloud', p, rad * 2)) return;
    ctx.mark('explosion', p);
    const fl = ctx.floorAt(p[0], p[1] + 0.5, p[2]), low = p[1] - fl < rad * 1.5, floor = low ? fl + rad * 0.35 : undefined;
    const vol = X.can(e, rad), H = e.o.heat > 0 ? e.o.heat : 1;
    if (vol) X.fireball(e, p, rad, dur, fl, low); else K.light(p, e.color || FIRE, 60 * Math.sqrt(k), dur, rad * 7, { flicker: 0.4 });
    K.glow(p[0], p[1], p[2], rad * 2.2, FIRE, 0.12 * K.flashK(), dur * 0.7, { fin: 0.1 });
    if (low && !d) { if (!vol) {
      K.fire(p[0], fl, p[2], { seq: 'column', life: dur, s0: rad * 0.9, s1: rad * 1.3, heat: 1.3 * H, cool: 0.3, grow: 3 });
      K.fire(p[0], fl, p[2], { seq: 'burst', life: dur * 0.8, s0: rad * 0.8, s1: rad * 1.1, heat: 1.2 * H, cool: 0.3, to: 0.85, bias: 0.2 }); }
    } else if (!vol) K.fire(p[0], p[1], p[2], { seq: 'roll', v: d || UP, speed: rad * (d ? 2 : 0.5), drag: 2, life: dur, s0: rad * 0.6, s1: rad * 1.05, heat: 1.3 * H, cool: 0.3, grav: -rad * 0.4, floor, grow: 3 });
    for (let i = vol ? 0 : hero(6); i > 0; i--) {
      const v = d ? R.cone(d, 0.35) : unit(add(R.dir(), UP, 0.6)), q = add(p, R.dir(), rad * 0.25), smoky = i % 3 === 0;
      K.fire(q[0], q[1], q[2], { seq: smoky ? 'blast2' : 'roll', v, speed: rad * R.range(0.8, d ? 3.5 : 1.6), life: dur * (smoky ? 1.6 : R.range(0.6, 1.0)), s0: rad * 0.35, s1: rad * R.range(0.55, 0.8), heat: R.range(1.0, 1.3) * H, cool: 0.3, color: SOOT, color1: [0.14, 0.14, 0.14], drag: 2.2, grav: -rad * 0.5, delay: R() * dur * 0.25, floor, grow: 3, from: 0.08, burn: smoky ? 0.45 : 0, fout: 0.35 });
    }
    for (let i = K.n(24); i > 0; i--) { const v = R.dir(); K.ember(p[0], p[1], p[2], v[0] * 4 * k, Math.abs(v[1]) * 5 * k, v[2] * 4 * k, { size: 0.03 * Math.sqrt(k) }); }
    if (!vol) aftermath(add(p, UP, rad * 0.5), rad * 0.8, k, { n: 4, delay: dur * 0.55, a: 0.55 });
    if (ctx.detail >= 2) K.wave({ kind: 'haze', pos: add(p, UP, rad), r0: rad, r1: rad * 1.8, life: dur * 1.4, str: 0.8 });
  };

  // ------------------------------------------------------------ pressure
  E.shockwave = e => {
    const k = e.scale, rad = e.o.radius || TUNE.shockwaveRadiusM * k, life = e.o.dur || TUNE.shockwaveSec, p = e.pos;
    const fl = ctx.floorAt(p[0], p[1] + 0.3, p[2]);
    const kind = e.o.kind || (e.normal ? 'wall' : e.dir ? 'cone' : p[1] - fl < 0.4 ? 'ground' : 'air');
    // Seen from inside or right beside it, a pressure front would smear the whole frame.
    const close = clamp(ctx.camDist(p) / (rad * 2.5), 0.4, 1);
    const c = e.color || [0.75, 0.88, 1], glow = e.o.glow ?? (e.color ? 0.6 : 0.06), str = (e.o.strength || 1) * 1.8 * close;
    // With refraction the front shows by itself; a drawn ring is only for the fallback or tinted waves.
    const drawn = !!e.color || !ctx.refracts();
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
