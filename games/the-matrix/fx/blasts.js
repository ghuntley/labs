// Explosions, fireballs, shockwaves and ground fractures.
import { TUNE } from './tuning.js';
import { SPR } from './textures.js';
import { SURF, surfaceOf, color, add, mul, unit, cross, clamp, basis, smooth } from './util.js';
import { glitterShell } from './glitter.js';

const UP = [0, 1, 0], FIRE = [1, 0.42, 0.12], SOOT = [0.045, 0.042, 0.04];
// Baked fire fills about two thirds of its tile.
const FILL = 1.45;

export function blasts(ctx, K, E) {
  const R = ctx.rng;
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
    K.glow(p[0], p[1], p[2], rad * 1.1, [1, 0.6, 0.3], 2.2 * I * (o.flash ?? 1), ctx.flashLife(0.12), { tile: SPR.glow, s1: rad * 1.8, delay: lag });
    K.glow(p[0], p[1], p[2], rad * 2.4, FIRE, 0.12 * I, 0.9, { s1: rad * 3, delay: lag });
    const light = () => K.light(add(p, o.lightOff || UP, rad * 0.5), e.color || FIRE, TUNE.explosionLight * Math.sqrt(k) * (o.light || 1), TUNE.explosionLightSec * (o.lightDur || 1), rad * 7, { flicker: 0.35 });
    if (lag > 0) ctx.task(lag + 0.1, (dt, t) => { if (t >= lag) { light(); return true; } }); else light();
    if (e.o.wave !== false) {
      K.wave({ kind: 'sphere', pos: p, r0: rad * 0.4, r1: rad * 4, life: 0.5, str: 1.4, param: 0.6, color: [1, 0.8, 0.6], glow: 0.03 });
      if (near) K.wave({ kind: 'ring', pos: [p[0], fl + 0.15, p[2]], normal: UP, r0: rad * 0.5, r1: rad * 4.5, life: 0.7, str: 1.3, width: 0.1 });
      if (ctx.detail >= 2) K.wave({ kind: 'haze', pos: add(p, UP, rad * 0.8), r0: rad * 1.2, r1: rad * 2, life: 2.5, str: 0.7, delay: 0.3 });
    }
    if (e.o.push !== false) ctx.blast(p, rad * 3.5, TUNE.explosionForceMps * Math.sqrt(k));
    const cd = ctx.camDist(p); if (e.o.screen !== false && cd < rad * 8) ctx.screen.push('flash', 0.25 * (1 - cd / (rad * 8)), 0.35, { color: [1, 0.65, 0.35] });
    if (near && e.o.decal !== false && o.scorch !== false) ctx.decals.add('scorch', [p[0], fl, p[2]], UP, { size: rad * 2.2 });
    return { fl, near };
  }

  function explode(e, kind) {
    // `scale` is on one shared scale for every kind; a crash without a scale is sized for a helicopter.
    const k = kind === 'crash' ? (e.o.scale > 0 ? Math.max(e.scale, 1.5) : TUNE.crashScale) : e.scale, rad = (e.o.radius || TUNE.explosionRadiusM * k), p = e.pos;
    const kk = rad / TUNE.explosionRadiusM, sk = Math.sqrt(kk);
    if (kind === 'elevator') { const s = e.scale > 1 ? 1 + (e.scale - 1) * 0.4 : e.scale; return elevator({ ...e, scale: s }, TUNE.explosionRadiusM * s, s); }
    const soot = e.o.smokeColor ? color(e.o.smokeColor, SOOT) : SOOT;
    if (kind === 'crash') return crash(e, p, rad, kk, sk, soot);
    const { fl, near } = common(e, p, rad, kk);
    const ground = kind === 'ground' || (kind !== 'air' && near), floor = ground ? fl + rad * 0.3 : undefined;
    const c = ground ? [p[0], Math.max(p[1], fl + rad * 0.55), p[2]] : p;
    // Bigger blasts unfold more slowly.
    const T = clamp(0.75 + 0.25 * sk, 0.7, 1.5), S = rad * FILL;
    const bias = d => (e.dir ? unit(add(d, e.dir, 0.8)) : d);

    // one dominant body, a few shoulders, and quick tongues thrown clear
    K.fire(c[0], c[1], c[2], { life: 2.6 * T, s0: S * 0.55, s1: S * 1.15, heat: 1.15, cool: 0.15, color: soot, floor, v: bias(UP), speed: rad * 0.5, drag: 1.5, grav: -0.6 * sk, grow: 5, rot: R.sym(0.5), spin: R.sym(0.08), fout: 0.35 });
    const n = hero(5);
    for (let i = 0; i < n; i++) {
      const a = (i / n) * 6.283 + R.sym(0.4);
      let d = bias(unit([Math.cos(a), ground ? R.range(0.05, 0.9) : R.sym(0.8), Math.sin(a)]));
      const q = add(c, d, rad * 0.25);
      K.fire(q[0], q[1], q[2], { v: d, speed: rad * R.range(1.2, 2.2), drag: 3.2, life: R.range(1.8, 2.6) * T, s0: S * 0.3, s1: S * R.range(0.6, 0.8), heat: R.range(0.95, 1.2), cool: 0.2, color: soot, floor, delay: R.range(0.02, 0.14), grav: -0.8 * sk, grow: 4, rot: R.sym(1.2), fout: 0.35 });
    }
    for (let i = K.n(5); i > 0; i--) {
      let d = bias(R.dir()); if (ground) d = unit([d[0], Math.abs(d[1]) + 0.1, d[2]]);
      K.fire(c[0], c[1], c[2], { seq: 'roll', v: d, speed: rad * R.range(3, 5), drag: 4, life: R.range(0.5, 0.8) * T, s0: S * 0.15, s1: S * R.range(0.3, 0.45), heat: 1.3, cool: 0.4, floor, from: 0.15, delay: R() * 0.06 });
    }
    aftermath(add(c, UP, rad * 0.3), rad, kk, { dir: e.dir, delay: 0.9 * T, n: 6, color: soot });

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
  // then rolling lobes that char into black smoke.
  function crash(e, p, rad, kk, sk, soot) {
    const nrm = e.normal || e.dir, glass = e.o.glass !== false, lag = glass ? 0.35 : 0;
    common(e, p, rad, kk, { light: 2, lightDur: 2.5, scorch: false, flash: 0.5, lag, lightOff: nrm || UP });
    const c = nrm ? add(p, nrm, rad * 0.25) : p, S = rad * FILL;
    const out = b => (nrm ? unit(add(R.dir(), nrm, b)) : R.dir());
    // directions spread across the face of the wall
    const B = nrm ? basis(nrm, [0, 0, 0, 0, 0, 0]) : null;
    const around = (a, lift) => (B ? unit([B[0] * Math.cos(a) + B[3] * Math.sin(a) + nrm[0] * lift, B[1] * Math.cos(a) + B[4] * Math.sin(a) + nrm[1] * lift, B[2] * Math.cos(a) + B[5] * Math.sin(a) + nrm[2] * lift]) : R.dir());
    if (glass) glassCloud(c, rad, nrm, 1, { heat: 1.6, lag });

    // white-hot core
    for (let i = 0; i < hero(4); i++) {
      const d = around(i * 1.7 + R(), 0.8), q = add(c, d, rad * 0.15);
      K.fire(q[0], q[1], q[2], { seq: 'roll', v: d, speed: rad * 0.9, drag: 2.5, life: R.range(1.3, 1.8), s0: S * 0.25, s1: S * R.range(0.6, 0.75), heat: 2.2, cool: 0.55, delay: lag + i * 0.05, grav: -rad * 0.1, grow: 5, bias: rad * 0.2 });
    }
    // main bodies
    K.fire(c[0], c[1], c[2], { life: 5.5, s0: S * 0.45, s1: S * 1.15, heat: 1.5, cool: 0.3, color: soot, v: nrm || UP, speed: rad * 0.35, drag: 1.2, grav: -rad * 0.08, grow: 4, delay: lag + 0.1, rot: R.sym(0.4), spin: 0.03, fout: 0.4 });
    const n = hero(9);
    for (let i = 0; i < n; i++) {
      const d = around((i / n) * 6.283 + R.sym(0.3), R.range(0.3, 1.1)), q = add(c, d, rad * 0.2);
      K.fire(q[0], q[1], q[2], { v: d, speed: rad * R.range(0.9, 1.7), drag: 2.2, life: R.range(3.6, 5.2), s0: S * 0.25, s1: S * R.range(0.6, 0.85), heat: R.range(1.2, 1.6), cool: 0.3, color: soot, grav: -rad * 0.1, delay: lag + 0.1 + R() * 0.6, grow: 3.5, rot: R.sym(1.5), spin: R.sym(0.1), fout: 0.4 });
    }
    // late pockets flaring through the smoke
    for (let i = 0; i < hero(6); i++) {
      const d = around(R() * 6.283, R.range(0.4, 1.2)), q = add(c, d, rad * R.range(0.4, 0.8));
      K.fire(q[0], q[1], q[2], { v: d, speed: rad * 0.4, drag: 1.5, life: R.range(2.2, 3.2), s0: S * 0.25, s1: S * R.range(0.45, 0.6), heat: 1.2, cool: 0.3, color: soot, grav: -rad * 0.1, delay: lag + R.range(1.0, 2.4), from: 0.2, fin: 0.1, fout: 0.4 });
    }
    aftermath(c, rad * 1.1, kk, { n: 10, delay: lag + 1.8, life: 1.8, color: soot, color1: [0.12, 0.12, 0.13], dir: nrm, a: 0.75 });
    if (e.o.debris !== false) {
      K.chips('flake', c, nrm || null, 30 * sk, [0.06, 0.06, 0.06], { speed: 16 * sk, size: 0.12 * sk, spread: 0.8, life: 6 });
      for (let i = K.n(40); i > 0; i--) { const d = out(0.7), m = K.mote(SPR.chip, c[0], c[1], c[2], R.range(2, 3.5), R.range(0.08, 0.3) * sk * 0.6, 0.1 * sk * 0.6, [0.05, 0.05, 0.05], { v: d, speed: rad * R.range(1.2, 3), drag: 1.2, grav: 7, spin: R.sym(6), delay: lag * R() }); m.s1 = m.s0; m.aspect = R.range(0.3, 1); }
    }
    K.sparks(c, nrm, 60, { speed: 22 * sk, spread: 0.8, life: 1.2, size: 0.02 * sk, stretch: 0.04, delay: lag });
    for (let i = K.n(60); i > 0; i--) { const d = out(0.6), q = add(c, d, rad * 0.5); K.ember(q[0], q[1], q[2], d[0] * rad, d[1] * rad + 2, d[2] * rad, { size: R.range(0.03, 0.07) * sk, life: R.range(1.5, 4), delay: lag + R() * 1.5, turb: 6 }); }
    if (ctx.detail >= 1) trails(c, Math.round(7 * ctx.qp), 14 * sk, sk * 1.3, nrm);
  }

  // A shell of pulverised glass: pale billows wrapped in thousands of glinting specks.
  function glassCloud(c, rad, nrm, amt, o = {}) {
    // one cloud per blast, even when several callers ask for it
    if (ctx.seen('glasscloud', c, rad * 1.5)) { if (o.heat && lastShell && !lastShell.dead) lastShell.heat = o.heat; return; }
    ctx.mark('glasscloud', c);
    const out = b => (nrm ? unit(add(R.dir(), nrm, b)) : R.dir());
    lastShell = glitterShell(ctx, c, rad * 1.55, nrm, { amount: amt, heat: o.heat || 0, lag: o.lag || 0.3, life: 5 });
    const B = nrm ? basis(nrm, [0, 0, 0, 0, 0, 0]) : null, n = K.n1(18 * amt);
    for (let i = 0; i < n; i++) {
      const a = (i / n) * 6.283 + R.sym(0.2), lift = R.range(0.1, 0.9);
      const d = B ? unit(add([B[0] * Math.cos(a) + B[3] * Math.sin(a), B[1] * Math.cos(a) + B[4] * Math.sin(a), B[2] * Math.cos(a) + B[5] * Math.sin(a)], nrm, lift)) : out(0);
      const g = R.range(0.55, 0.85), q = add(c, d, rad * 0.2);
      K.puff(q[0], q[1], q[2], { v: d, speed: rad * R.range(2.4, 3.2), life: R.range(2.2, 3.6), s0: rad * 0.3, s1: rad * R.range(0.6, 0.85), color: [g * 0.85, g, g * 0.98], a: 0.32, drag: 2.6, grav: 0.5, grow: 3, fin: 0.04, erode: 0.5, seq: i % 2 ? 'smoke' : 'wisp' });
    }
    for (let i = K.n(60 * amt); i > 0; i--) {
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
    common(e, add(mouth, d, 1.5), rad, k, { lightDur: 2.2, light: 1.2, flash: 0.6 });
    const L = ctx.light.hold(add(add(mouth, d, 3), UP, 0.3), FIRE, 0, rad * 8);
    const L2 = ctx.detail >= 2 ? ctx.light.hold(add(add(mouth, d, reach * 0.6), UP, 0), FIRE, 0, rad * 6) : null;
    let acc = 0, acc2 = 0, acc3 = 0;
    const sk = Math.sqrt(e.scale), q = clamp(ctx.qp, 0.4, 1.2);
    const at = (x, y, z) => [base[0] + side[0] * x + d[0] * z, fl + y, base[2] + side[2] * x + d[2] * z];
    const dirOf = (x, y) => unit([d[0] + side[0] * x, y, d[2] + side[2] * x]);
    const top = fl + room - 0.6;

    // a tongue of fire thrown out along the floor; it travels about `dist` metres
    const tongue = (x, y, sx, sy, dist, size, life, o = {}) => {
      const drag = o.drag || 2.6, p0 = at(x, y, o.z ?? 0.3), S = size * FILL;
      // limit sideways travel to the free width
      const lim = Math.max(0, half - Math.abs(x) - size * 0.3) / Math.max(dist, 0.1);
      const f = K.fire(p0[0], p0[1], p0[2], { seq: 'roll', v: dirOf(clamp(sx, -lim - 0.05, lim + 0.05), sy), speed: dist * drag, drag, life, s0: S * 0.45, s1: S, heat: o.heat ?? 1.25, cool: o.cool ?? 0.35, grav: o.grav ?? -0.5, floor: fl + size * 0.45, grow: 3, from: o.from ?? 0.1, to: o.to ?? 0.95, fout: 0.25, delay: o.delay });
      f.ceil = top; f.turb = 1.2;
      if (o.flat) { f.aspect = o.flat; f.rot = R.sym(0.25); f.spin = R.sym(0.15); }
      return f;
    };
    // the door itself stays full of fire
    const plug = (life, delay, heat = 1.5) => {
      for (let i = 0; i < 3; i++) { const p0 = at(R.sym(w * 0.25), h * (0.25 + i * 0.28), 0.5); K.fire(p0[0], p0[1], p0[2], { seq: 'roll', v: d, speed: 1.5, drag: 2, life, s0: h * 0.45 * FILL, s1: h * 0.62 * FILL, heat, cool: 0.3, grav: -0.4, from: 0.15, to: 0.8, fin: 0.08, delay, floor: fl + 0.5 }); }
    };
    // initial slug
    plug(1.3, 0, 1.9);
    for (let i = 0; i < hero(9); i++) tongue(R.sym(w * 0.4), R.range(0.4, h * 0.8), R.sym(0.35), R.range(-0.05, 0.1), reach * R.range(0.5, 1.05), R.range(1.0, 1.5) * sk, R.range(1.2, 1.8), { heat: 1.6, drag: 3, delay: i * 0.015 });
    let plugT = 0.5;
    ctx.task(dur, (dt, t) => {
      const u = t / dur, pw = (1 - smooth(0.5, 1, u)) * (0.88 + 0.12 * Math.sin(t * 23));
      const fl2 = 0.8 + 0.2 * Math.sin(t * 31) * Math.sin(t * 17);
      L.I = 70 * pw * sk * fl2; if (L2) L2.I = 45 * pw * sk * smooth(0.05, 0.3, u) * (1.8 - fl2);
      if ((plugT -= dt) <= 0 && u < 0.75) { plugT = 0.45; plug(1.2, 0, 1.2 + 0.4 * pw); }
      acc += dt * 22 * pw * q;
      while (acc >= 1) {
        acc--; const low = R() < 0.7, far = reach * R.range(0.35, 1.0) * (0.45 + 0.55 * pw);
        if (low) tongue(R.sym(w * 0.5), R.range(0.3, 0.7), R.sym(0.6), 0.01, far, R.range(0.9, 1.5) * sk, R.range(1.1, 1.7), { heat: R.range(1.1, 1.5), grav: -0.2, flat: 0.72, drag: 2.4 });
        else tongue(R.sym(w * 0.4), R.range(0.8, h * 0.85), R.sym(0.3), R.range(0, 0.15), far * 0.7, R.range(0.8, 1.3) * sk, R.range(1.0, 1.5), { heat: R.range(1.0, 1.4), grav: -1.2 });
      }
      // flames licking up off the burning floor
      acc3 += dt * 14 * pw * q * smooth(0.05, 0.25, u);
      while (acc3 >= 1) {
        acc3--; const z = reach * R.range(0.1, 0.85), spread = Math.min(half - 0.4, w * 0.5 + z * 0.45), s = R.range(0.7, 1.3) * sk, p0 = at(R.sym(Math.max(0.2, spread)), s * 0.8, z);
        const f = K.fire(p0[0], p0[1], p0[2], { seq: 'flame', v: d, speed: 2.5, drag: 1.5, life: R.range(0.6, 1.1), s0: s, s1: s * 1.2, heat: 1.2, cool: 0.5, grav: 0, fin: 0.2, fout: 0.5 }); f.aspect = 1.1;
      }
      acc2 += dt * 24 * pw * ctx.qp;
      while (acc2 >= 1) { acc2--; const p0 = at(R.sym(w), R.range(0.3, h), R() * 3), v = dirOf(R.sym(0.5), R.range(0, 0.5)); K.ember(p0[0], p0[1], p0[2], v[0] * 10, v[1] * 10, v[2] * 10, { size: 0.03 }); }
    }, () => { L.remove(); L2?.remove(); });
    K.sparks(mouth, d, 60, { speed: 18, spread: 0.4, life: 1 });
    aftermath(add(mouth, d, reach * 0.35), rad * 0.6, k, { n: 5, delay: dur * 0.7, dir: d, a: 0.5 });
    if (ctx.detail >= 2) K.wave({ kind: 'haze', pos: add(add(mouth, d, reach * 0.4), UP, 1), r0: 3 * sk, r1: 4 * sk, life: dur + 1.5, str: 0.8 });
    for (let i = 1; i <= 3; i++) if (e.o.decal !== false) ctx.decals.add('scorch', add(base, d, i * reach * 0.25), UP, { size: 3.5 * sk, opacity: 0.8 - i * 0.15 });
  }

  E.explosion = e => explode(e, { heli: 'crash', helicopter: 'crash', big: 'crash', lift: 'elevator', door: 'elevator' }[e.o.kind] || e.o.kind || 'default');

  // A slower, smokeless-to-smoky bloom of fuel.
  E.fireball = e => {
    const k = e.scale, rad = e.o.radius || 2.4 * k, p = e.pos, d = e.dir, dur = e.o.dur || 2.2;
    if (e.o.kind === 'elevator') return elevator(e, rad, k);
    // An elevator or crash blast fired in the same instant already fills this space with fire.
    if (ctx.seen('elevator', p, 8) || ctx.seen('glasscloud', p, rad * 2)) return;
    ctx.mark('explosion', p);
    const fl = ctx.floorAt(p[0], p[1] + 0.5, p[2]), floor = p[1] - fl < rad * 1.5 ? fl + rad * 0.35 : undefined, S = rad * FILL;
    K.light(p, e.color || FIRE, 60 * Math.sqrt(k), dur, rad * 7, { flicker: 0.4 });
    K.glow(p[0], p[1], p[2], rad * 2.2, FIRE, 0.12 * K.flashK(), dur * 0.7, { fin: 0.1 });
    K.fire(p[0], p[1], p[2], { seq: 'roll', v: d || UP, speed: rad * (d ? 2 : 0.5), drag: 2, life: dur, s0: S * 0.5, s1: S * 1.05, heat: 1.3, cool: 0.3, grav: -rad * 0.4, floor, grow: 3 });
    for (let i = hero(7); i > 0; i--) {
      const v = d ? R.cone(d, 0.35) : unit(add(R.dir(), UP, 0.5)), q = add(p, R.dir(), rad * 0.25);
      K.fire(q[0], q[1], q[2], { seq: i % 3 ? 'roll' : 'blast', v, speed: rad * R.range(0.8, d ? 3.5 : 1.8), life: dur * R.range(0.6, 1.1), s0: S * 0.3, s1: S * R.range(0.55, 0.8), heat: R.range(1.0, 1.3), cool: 0.3, color: SOOT, drag: 2.2, grav: -rad * 0.5, delay: R() * dur * 0.25, floor, grow: 3, from: 0.08 });
    }
    for (let i = K.n(24); i > 0; i--) { const v = R.dir(); K.ember(p[0], p[1], p[2], v[0] * 4 * k, Math.abs(v[1]) * 5 * k, v[2] * 4 * k, { size: 0.03 * Math.sqrt(k) }); }
    aftermath(add(p, UP, rad * 0.5), rad * 0.8, k, { n: 4, delay: dur * 0.55, a: 0.55 });
    if (ctx.detail >= 2) K.wave({ kind: 'haze', pos: add(p, UP, rad), r0: rad, r1: rad * 1.8, life: dur * 1.4, str: 0.8 });
  };

  // ------------------------------------------------------------ pressure
  E.shockwave = e => {
    const k = e.scale, rad = e.o.radius || TUNE.shockwaveRadiusM * k, life = e.o.dur || TUNE.shockwaveSec, p = e.pos;
    const fl = ctx.floorAt(p[0], p[1] + 0.3, p[2]);
    const kind = e.o.kind || (e.normal ? 'wall' : e.dir ? 'cone' : p[1] - fl < 0.4 ? 'ground' : 'air');
    const c = e.color || [0.75, 0.88, 1], glow = e.o.glow ?? (e.color ? 0.6 : 0.06), str = (e.o.strength || 1) * 1.8;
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
