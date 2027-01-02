// Choreography of the ray-marched blasts. blasts.js calls these when volumes are available and
// adds the sparks, debris and shock around them.
import { TUNE } from './tuning.js';
import { add, mul, unit, cross, clamp, smooth, basis } from './util.js';

const UP = [0, 1, 0], FIRE = [1, 0.45, 0.14];

export function blasts3d(ctx) {
  const R = ctx.rng, V = ctx.vfx, X = {};
  const heatOf = e => (e.o.heat > 0 ? e.o.heat : 1);
  // Staged blasts are marched by default; ordinary ones when asked for or enabled in tuning.
  X.can = (e, rad, staged) => e.o.volume === true ? V.use(e.o) : (staged || TUNE.volumeForAllBlasts) && rad >= TUNE.volumeMinRadiusM && V.use(e.o);
  // A body of gasoline fire that tears apart as it dies.
  const fuel = (g, o) => g.add({ seq: 'fuel', from: 0.08, to: 0.85, smoke: 0.25, die: 0.3, fout: 0.3, fin: 0.05, ...o });

  // ------------------------------------------------------------ ordinary blasts
  X.explode = (e, p, c, rad, o) => {
    const { fl, ground, T, soot, sk } = o, H = heatOf(e), life = 4.6 * T;
    const look = { soot: mul(soot, 1.5), gain: 0.9 * H, glow: 0.8, contrast: 0.9, knee: 1.5, pow: 1.15, patch: 0.3, ab: 10, det: 0.4, detB: 0.35, detF: 0.7 };
    const hot = a => 1 + 1.0 * Math.exp(-a * 5);
    if (ground) {
      const u = rad * 1.1;
      const g = V.group({ pos: [p[0], fl, p[2]], unit: u, floor: true, look, aspect: [1, 1.2, 1], heart: { pos: [0, rad * 0.6, 0], size: [rad * 1.1, rad * 1.2, rad * 1.1], peak: 1.25, rest: 0.9 }, light: TUNE.explosionLight * 1.2 * sk, lightColor: e.color || FIRE, lightRange: rad * 8, drift: [0, 0.35, 0] });
      g.add({ seq: 'ground', s0: u * 1.05, s1: u * 1.3, life, from: 0.05, burn: 0.34, heatFn: hot, die: 0, fout: 0.35, v: e.dir ? [e.dir[0] * rad * 0.3, 0, e.dir[2] * rad * 0.3] : null, drag: 1.5 });
      // shoulders rolling out of the column
      const a0 = R() * 6.283;
      for (let i = 0; i < 3; i++) {
        const a = a0 + i * 2.1 + R.sym(0.4), d = [Math.cos(a), 0, Math.sin(a)], s = rad * R.range(0.5, 0.65);
        g.add({ seq: 'burst', pos: [d[0] * rad * 0.35, rad * 0.4, d[2] * rad * 0.35], v: [d[0] * rad * 1.3, rad * R.range(0.6, 1.3), d[2] * rad * 1.3], drag: 3, s0: s * 0.6, s1: s, grow: 5, life: life * 0.7, from: 0.04, burn: 0.42, heatFn: hot, smoke: 0.7, delay: 0.03 + i * 0.05, grav: -0.7 * sk, die: 0, fout: 0.4, up: unit(add(d, UP, 1.2)) });
      }
      return g;
    }
    const u = rad * 0.95;
    const g = V.group({ pos: c, unit: u, look, light: TUNE.explosionLight * 1.2 * sk, lightColor: e.color || FIRE, lightRange: rad * 8 });
    const push = e.dir ? mul(e.dir, rad * 0.6) : [0, 0, 0];
    g.add({ seq: 'burst', s0: u * 0.6, s1: u * 1.15, grow: 6, life, burn: 0.32, heatFn: hot, die: 0, fout: 0.35, v: add(push, UP, rad * 0.3), drag: 1.5, grav: -0.6 * sk });
    for (let i = 0; i < 3; i++) {
      let d = R.dir(); if (e.dir) d = unit(add(d, e.dir, 0.8));
      const q = { pos: mul(d, rad * 0.3), v: mul(d, rad * R.range(1.2, 1.8)), drag: 3.2, s0: rad * 0.35, s1: rad * R.range(0.55, 0.7), delay: R.range(0.03, 0.15), grav: -0.8 * sk, up: unit(add(d, UP, 1)) };
      if (i < 2) g.add({ seq: 'burst', ...q, life: life * 0.8, burn: 0.36, from: 0.04, die: 0, fout: 0.4 });
      else fuel(g, { ...q, life: 1.7 * T, to: 0.9 });
    }
    return g;
  };

  X.fireball = (e, p, rad, dur, fl, low) => {
    const H = heatOf(e), k = Math.sqrt(rad / 2.4), d = e.dir, look = { gain: 0.95 * H, glow: 0.6, fold: 0.2, foldAt: 0.3 };
    if (low && !d) {
      const g = V.group({ pos: [p[0], fl, p[2]], unit: rad, floor: true, look, aspect: [1, 1.3, 1], light: 60 * k, lightColor: e.color || FIRE, lightRange: rad * 7, drift: [0, 0.5, 0] });
      g.add({ seq: 'ground', s0: [rad, rad * 1.1, rad], s1: [rad * 1.2, rad * 1.5, rad * 1.2], life: dur * 2, burn: 0.5, from: 0.05, smoke: 0.7, die: 0, fout: 0.4 });
      fuel(g, { pos: [0, rad * 0.6, 0], v: [0, rad * 0.5, 0], drag: 1.5, s0: rad * 0.6, s1: rad * 0.95, life: dur, to: 0.9 });
      return g;
    }
    const g = V.group({ pos: p, unit: rad, look, light: 60 * k, lightColor: e.color || FIRE, lightRange: rad * 7 });
    g.add({ seq: 'burst', s0: rad * 0.6, s1: rad * 1.05, life: dur * 1.8, burn: 0.55, v: mul(d || UP, rad * (d ? 2 : 0.5)), drag: 2, grav: -rad * 0.4, smoke: 0.7, die: 0, fout: 0.4 });
    for (let i = 0; i < 3; i++) {
      const v = d ? R.cone(d, 0.35) : unit(add(R.dir(), UP, 0.6));
      fuel(g, { pos: mul(v, rad * 0.25), v: mul(v, rad * R.range(0.8, d ? 3 : 1.5)), drag: 2.2, s0: rad * 0.45, s1: rad * 0.8, life: dur * R.range(0.8, 1.1), delay: R() * dur * 0.2, grav: -rad * 0.5, up: d ? unit(add(d, UP, 0.5)) : null });
    }
    return g;
  };

  // ------------------------------------------------------------ helicopter into a tower
  // Timeline at dur 2.4: cold burst in the glass until `lag`, white-yellow core to 1.4, break-up to 3.
  X.crash = (e, p, R0, nrm, lag, T, soot) => {
    const H = heatOf(e), n = nrm || [0, 0, 1], k = T / 2.4, rad = R0 * 0.9;
    // group frame: +z out of the wall, +y up the wall
    let y = Math.abs(n[1]) > 0.9 ? [1, 0, 0] : unit(add(UP, n, -n[1])); const x = cross(y, n);
    const frame = [x, y, n], c = nrm ? add(p, n, rad * 0.1) : p;
    const core = 1.0 * k, end = 2.4 * k; // seconds after ignition
    // Smoke against a facade is lit from the open side, whichever way the sun stands.
    const sd = ctx.light.sunDir, facing = sd[0] * n[0] + sd[1] * n[1] + sd[2] * n[2];
    const sunDir = nrm && facing < 0.35 ? unit(add(add(sd, n, 0.45 - facing), UP, 0.4)) : null;

    if (lag > 0.05) {
      // the cold flash inside the storm of glass: a small, fierce heart in torn cyan vapour
      const g = V.group({ pos: c, basis: frame, unit: rad * 0.5, look: { tint: [0.03, 0.7, 1.0], tintK: 1, gain: 0.8, knee: 0, body: 2.5, tk: 8, ab: 6, sheet: 0.8, cover: 0.4, contrast: 0.8, det: 0.35, detB: 0.4, detE: 0.8, soot: [0.3, 0.7, 0.75], ext: 5, glow: 0.5, fog: 0.2, patch: 0.5, soft: 0.35, halo: 0.3, spread: 1.6 },
        light: 160, lightColor: [0.55, 0.9, 1], lightRange: rad * 6, res: 0.6, aspect: [1.3, 1, 0.7], glowAt: [0, 0, rad * 0.3], glowColor: [0.2, 1.0, 1.3], glowRange: rad * 0.6, sunDir });
      g.add({ seq: 'fuel', pos: [0, 0, rad * 0.3], s0: [rad * 0.25, rad * 0.22, rad * 0.2], s1: [rad * 0.5, rad * 0.45, rad * 0.4], grow: 4, life: lag + 0.3, from: 0.2, to: 0.55, heat: 1, smoke: 0.3, die: 0.5, fout: 0.6, rot: [0, 0, 0] });
      for (let i = 0; i < 3; i++) {
        const a = i * 2.1 + R(), d = [Math.cos(a), Math.sin(a) * 0.8, 0.3];
        g.add({ seq: 'fuel', pos: mul(d, rad * 0.2), v: mul(d, rad * 2.2), drag: 4, s0: rad * 0.2, s1: rad * 0.4, grow: 4, life: lag + 0.3, from: 0.4, to: 0.75, heat: 0.7, smoke: 0.2, die: 0.6, fout: 0.7, fin: 0.1 });
      }
    }

    const look = { soot: e.o.smokeColor ? soot : [0.05, 0.055, 0.065], gain: 0.9 * H, glow: 0.9, contrast: 0.8, body: 2, fog: 0.3, knee: 0, detF: 0.75, det: 0.5, detB: 0.3, detS: 0.35, detE: 0.6, scontrast: 0.8, relief: 3, fold: 0, foldAt: 0.4, patch: 0.4 };
    const g = V.group({ pos: c, basis: frame, unit: rad * 0.8, look, aspect: [1.35, 1.1, 0.8], centre: [0, 0, rad * 0.3], expand: 0.5, drift: [0, 0.12, 0.1], sunDir,
      light: 260, lightColor: [1, 0.72, 0.4], lightRange: rad * 8, res: 1.4, heart: { pos: [0, 0, rad * 0.5], size: [rad * 1.1, rad * 0.9, rad], peak: 1.8, rest: 0.6 } });
    g.lightAt = [0, 0, rad * 1.0];
    // overdriven while the core burns, then falling back to orange
    const blaze = (peak, hold) => a => 1 + peak * (1 - smooth(hold * 0.5, hold * 1.15, a));
    g.tick = (g, dt, t) => {
      const a = t - lag, w = 1 - smooth(core * 0.6, core * 1.25, a);
      g.lightCol = [1, 0.45 + 0.35 * w, 0.14 + 0.36 * w];
      g.look.body = 1.5 + 3 * w; g.look.contrast = 1.0 - 0.8 * w; g.look.ab = 10 - 5 * w;
      g.look.det = 0.55 - 0.3 * w; g.look.detB = 0.3 - 0.1 * w; g.look.pow = 1.4 - 0.4 * w;
      g.look.soft = 0.4 * w; g.look.halo = 0.3 * w; g.look.spread = 1 + 1.0 * w; g.look.cover = 1 - 0.2 * w;
      g.look.fold = 0.5 * (1 - w); g.look.knee = 1.5 + 12 * w * w;
      g.heart.peak = 1 + 0.8 * w; g.heart.rest = 1 - 0.3 * w;
    };
    const life = end + 5;
    // the heart, flattened against the wall and thrown off centre; it chars first
    const lean = R() < 0.5 ? -1 : 1;
    g.add({ seq: 'burst', pos: [lean * rad * 0.08, 0, rad * 0.35], v: [lean * rad * 0.1, rad * 0.05, rad * 0.2], drag: 1.5, s0: [rad * 0.45, rad * 0.4, rad * 0.3], s1: [rad * 1.0, rad * 0.85, rad * 0.65], grow: 7,
      life, delay: lag, burn: (core * 1.3) / life, heatFn: blaze(2.6, core), breakup: 0, breakup1: 0.9, bkAt: [core * 0.7, core * 1.5], char: 0, char1: 0.7, chAt: [core * 0.7, core * 1.3], die: 0, fout: 0.45, grav: -rad * 0.04, rot: [0, R() * 6.28, 0] });
    // lobes of unequal size racing out across the facade
    const a0 = R() * 6.283, lobes = [[0, 1.0, 0.72], [1.3, 0.65, 0.58], [2.5, 1.1, 0.66], [3.6, 0.6, 0.52], [4.9, 0.85, 0.62]];
    lobes.forEach(([a, reach, s], i) => {
      const an = a0 + a + R.sym(0.3), d = unit([Math.cos(an) * 1.25, Math.sin(an) * 0.85, R.range(0.2, 0.45)]), L = life * R.range(0.75, 1);
      const hold = core * R.range(0.85, 1.3);
      g.add({ seq: 'burst', pos: add(mul(d, rad * 0.2), [0, 0, rad * 0.25]), v: mul(d, rad * 1.7 * reach), drag: 3, s0: rad * s * 0.45, s1: rad * s * 1.1, grow: 6,
        life: L, delay: lag + 0.03 + i * 0.035 * k, from: 0.03, burn: (hold * 1.4) / L, heatFn: blaze(2.2, core * R.range(0.8, 1.05)), up: unit(add(d, UP, 0.5)), die: 0, fout: 0.45, grav: -rad * 0.05,
        breakup1: 0.9, bkAt: [hold * 0.8, hold * 1.5], char1: 0.6, chAt: [hold * 0.8, hold * 1.4] });
    });
    // pockets that keep burning at the rim while the rest chars
    for (let i = 0; i < 4; i++) {
      const an = a0 + 0.7 + i * 1.7 + R.sym(0.4), d = unit([Math.cos(an) * 1.2, Math.sin(an) * 0.8 - 0.25, R.range(0.5, 0.8)]), L = R.range(1.5, 2.3) * k + 0.3;
      fuel(g, { pos: add(mul(d, rad * R.range(0.65, 0.85)), [0, 0, rad * 0.35]), v: mul(d, rad * 0.2), drag: 1.5, s0: rad * 0.26, s1: rad * R.range(0.32, 0.44),
        life: L, delay: lag + core * R.range(0.8, 1.2), from: 0.3, to: 0.85, heat: 0.95, fin: 0.2, die: 0.4, fout: 0.3, smoke: 0.3, up: d });
    }
    return g;
  };

  // ------------------------------------------------------------ fire out of a lift
  X.elevator = (e, o) => {
    const { base, d, side, w, h, dur, far, half, room, sk } = o, H = heatOf(e);
    const u = clamp(Math.min(half, 3) * 0.55, 0.8, 1.8) * clamp(sk, 0.8, 1.3);
    const top = Math.min(room - 0.1, Math.max(h * 1.5, 3.4)), span = Math.min(half, w * 0.5 + far * 0.45), reach = far * 0.9;
    // group frame: +z along the flow
    const g = V.group({ pos: base, basis: [mul(side, -1), UP, d], unit: u, floor: true, bounds: [-span - 0.2, 0, -0.4, span + 0.2, top, reach + u * 1.4],
      wall: [span + 0.2, top, 0.4], heart: { pos: [0, 1.2, 1.5], size: [span * 0.7, 1.8, reach * 0.4], peak: 1.7, rest: 0.85 },
      look: { gain: 0.8 * H, glow: 1.0, contrast: 0.9, knee: 2.2, pow: 1.35, patch: 0.5, body: 1.5, ab: 11, sheet: 1.3, tk: 8, soot: [0.06, 0.04, 0.03], clear: 0.9, clearAt: 0.6, fog: 0.2, fold: 0.4, foldAt: 0.35, det: 0.45, detB: 0.45, detF: 0.8, detE: 0.6 },
      drift: [0, 0.4, 1.4], expand: 0.1, centre: [0, 0.5, 0], res: 1.6, light: 40 * sk, lightColor: e.color || FIRE, lightRange: 12 * sk, merge: 0.04 });
    const wide = z => Math.max(0.3, Math.min(span - u * 0.8, w * 0.4 + z * 0.45));
    // a flattened mass of burning fuel rolling along the floor
    const lobe = (x, z, s, life, q = {}) => {
      const drag = q.drag || 2.6, z0 = q.z0 ?? 0.5, tall = q.tall || 0.75;
      return fuel(g, { pos: [x * 0.4, s * tall * 0.35, z0], v: [x * 0.6 * drag, 0, (z - z0) * drag], drag, s0: [s * 0.6, s * tall * 0.6, s * 0.7], s1: [s * 1.1, s * tall, s * 1.3], grow: 3.5,
        life, from: q.from ?? 0.1, to: q.to ?? 0.8, heat: q.heat ?? 1.1, smoke: q.smoke ?? 0.2, fin: q.fin ?? 0.05, die: 0.35, fout: 0.3, delay: q.delay || 0, heatFn: q.heatFn, rot: [R.sym(0.15), R() * 6.283, R.sym(0.15)] });
    };
    // the doorway stays full: tall masses heaving upward
    const colH = Math.min(h * 0.62, top * 0.42), colW = Math.max(w * 0.75, colH * 0.8);
    const column = (delay, life, q = {}) => fuel(g, { pos: [R.sym(w * 0.15), colH * 0.85, 0.6], v: [0, 0.25, 0.8], drag: 1.5, s0: [colW * 0.9, colH * 1.15, colW * 0.9], s1: [colW * 1.05, colH * 1.25, colW], life, delay, from: 0.12, to: 0.6, heat: 1.6, smoke: 0.15, fin: 0.08, die: 0.35, fout: 0.3, ...q });
    column(0, 1.3, { fin: 0 }); column(0.75, 1.4, { fin: 0.2 }); column(1.5, Math.max(0.8, dur - 1.0), { heat: 1.3, fin: 0.2, to: 0.8 });
    // the first slug bursts out at chest height
    for (let i = 0; i < 2; i++) fuel(g, { pos: [R.sym(w * 0.2), h * (0.4 + i * 0.15), 0.6], v: [R.sym(2), -0.6, reach * (1.0 - i * 0.3)], drag: 3.2, s0: u * 0.55, s1: u * 1.15, life: 1.1, delay: i * 0.07, from: 0.1, to: 0.7, heat: 1.5, smoke: 0.1, fin: 0, die: 0.4, fout: 0.3, up: [0, 0.6, 1] });
    // the front rolls down the floor in overlapping tongues
    const N = 7, lanes = [0.2, -0.8, 0.7, 0, -0.6, 0.9, -0.1];
    for (let i = 0; i < N; i++) {
      const f = (i + 1) / N, z = reach * (0.1 + 0.9 * f) + R.sym(0.4), x = lanes[i] * wide(z) * R.range(0.7, 1.1);
      lobe(x, z, Math.min(u * R.range(0.95, 1.2) * (1.1 - f * 0.15), span * 0.8), dur * R.range(0.9, 1.1) + 0.6, { delay: 0.02 + f * 0.3, drag: 3.2, heat: 1.3 - f * 0.25, tall: 1.05 - f * 0.35 + R.sym(0.1), smoke: 0.12 + f * 0.15, to: 0.68 });
    }
    // later surges keep it churning
    let next = 0.5;
    const L2 = ctx.light.hold(add(add(base, d, 2), UP, 1.4), e.color || FIRE, 0, 10 * sk);
    g.extra = L2;
    g.tick = (g, dt, t) => {
      while (t >= next && next < dur * 0.8) {
        const z = reach * R.range(0.25, 0.85); lobe(R.sym(wide(z)), z, u * R.range(0.8, 1.05), R.range(1.0, 1.4), { z0: Math.max(0.5, z - reach * 0.35), fin: 0.15, from: 0.15, heat: 1.3, tall: 0.9 });
        next += 0.35;
      }
      if (g.items.length > 16) g.items = g.items.filter(it => it.age < it.life);
      g.heart.pos[2] = 1.5 + reach * 0.3 * (1 - Math.exp(-t * 2.5));
      const pw = 1 - smooth(dur * 0.6, dur + 0.3, t);
      L2.I = 35 * sk * pw * (0.85 + 0.15 * Math.sin(t * 29) * Math.sin(t * 17));
    };
    return g;
  };

  // ------------------------------------------------------------ standing fire
  X.standing = (em, s) => {
    const k = em.scale, u = clamp(Math.max(0.6 * k, Math.min(s[0], s[2]) * 0.5), 0.5, 8), tall = em.o.height || 1;
    const g = V.group({ pos: em.pos, unit: u, floor: true, keep: true, look: { gain: 1.1 * (em.o.intensity ?? 1), glow: 0.6, contrast: 0.7 }, drift: [0, 0.9, 0], expand: 0, res: 0.6,
      bounds: [-s[0] / 2 - u * 1.6, 0, -s[2] / 2 - u * 1.6, s[0] / 2 + u * 1.6, u * 3.4 * tall, s[2] / 2 + u * 1.6] });
    g.owner = em.object; let acc = 1;
    const n = clamp(Math.round((s[0] * s[2]) / (u * u * 2)), 1, 4);
    const one = (age = 0) => { const it = g.add({ seq: 'ground', pos: [R.sym(s[0] * 0.35), 0, R.sym(s[2] * 0.35)], s0: [u * 0.8, u * tall, u * 0.8], s1: [u, u * 1.5 * tall, u], life: R.range(1.6, 2.2), from: 0.08, to: 0.4, heat: 1.1, smoke: em.o.smoke === false ? 0 : 0.35, fin: 0.2, die: 0.45, fout: 0.4 }); it.age = age; };
    for (let i = 0; i < n * 2; i++) one(i / (n * 2) * 1.6);
    g.tick = (g, dt) => { acc -= dt * n * 1.5; while (acc <= 0) { acc += 1; one(); } g.opacity = em.k; };
    return g;
  };
  return X;
}
