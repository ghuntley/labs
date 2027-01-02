// One-shot effects. Each recipe gets the context and a resolved event:
// { p:[x,y,z], d:dir, n:normal, hasDir, hasN, s:scale, c:color|null, to, floor, o }
import { S, O, M, D, tint, vel, DUST, SMOKE, SOOT, STEAM, WATER } from './recipes.js';
import { PALETTE, MATTER } from './tuning.js';
import { basis, norm, mixc, clamp } from './util.js';
import { F, pxAt } from './will.js';

const UP = [0, 1, 0];
const near = e => e.p[1] - e.floor < 2.2 * Math.max(1, e.s);
// Where matter flies when nobody says: out of a wall, or loosely up and toward the viewer.
function outward(fx, e) {
  if (e.hasDir) return e.d;
  if (e.hasN) return e.n;
  if (e.buried) return norm([e.buried.n[0], 0.4, e.buried.n[2]]);
  if (e.p[1] - e.floor < 0.3) return UP;
  const t = norm([fx.camPos[0] - e.p[0], 0, fx.camPos[2] - e.p[2]], [0, 0, 1]);
  return norm([t[0] * 0.6, 0.9, t[2] * 0.6]);
}
const onWall = e => e.hasN && Math.abs(e.n[1]) < 0.6;
const big = s => (s > 1 ? 1 + (s - 1) * 0.6 : s); // very large scales grow more gently

// A knot of pressure sent from p to e.to; calls `arrive` there.
function travel(fx, e, c, arrive, { r = 0.5, speed = fx.T.travelMs } = {}) {
  if (!e.to) return arrive(e);
  const [x, y, z] = e.p, dx = e.to[0] - x, dy = e.to[1] - y, dz = e.to[2] - z, L = Math.hypot(dx, dy, dz);
  if (L < 0.05) return arrive(e);
  const d = [dx / L, dy / L, dz / L], t = clamp(L / speed, 0.08, 0.8), v = [dx / t, dy / t, dz / t], { K, W, rand: R } = fx;
  K.wave(D.SWELL, e.p, r * e.s * 1.4, t * 1.15, { v, c, k: 1.0, bend: 0.14, r1: r * e.s * 2, fin: 0.05 });
  const head = W.vapour(x, y, z, r * e.s * 1.3, t, c, 0.35); vel(head, ...v); head.drag = 0; head.fout = 0.2; head.fin = 0.1;
  const steps = clamp(Math.round(L / 1.5), 2, 5);
  for (let i = 0; i < steps; i++) {
    const f = (i + R() * 0.6) / steps, q = [x + dx * f + R.s(0.1), y + dy * f + R.s(0.1), z + dz * f + R.s(0.1)];
    K.wave(D.PULSE, q, r * e.s * (0.9 + f), 0.45, { c, k: 0.15, bend: 0.07, delay: f * t, v: v.map(x => x * 0.12) });
  }
  for (let i = 0, n = K.n(12); i < n; i++) {
    const f = R() * 0.8, b = R.ball(), o = r * e.s * 0.6;
    const m = W.thread(x + dx * f + b[0] * o, y + dy * f + b[1] * o, z + dz * f + b[2] * o, v[0] * 0.3, v[1] * 0.3, v[2] * 0.3, 0.03 * e.s, 0.08, 0.35, mixc(W.ground.dust, c, 0.5), 0.35);
    m.t = -f * t; m.drag = 4; m.emit = 0.3;
  }
  const w0 = fx.waterAt(e.to[0], e.to[2]), g0 = fx.groundAt(e.to[0], e.to[2], e.to[1] + 0.1), floor = w0 && w0.y > g0 ? w0.y : g0;
  fx.after(t, () => arrive({ ...e, p: e.to.slice(), d, hasDir: true, arrived: true, n: e.hasN ? e.n : d.map(v => -v), to: null, floor }));
}

function tuneWave(fx, e, kind, r, life, bend, c, k) {
  const o = { c, k, bend };
  if (e.hasN) { o.n = e.n; return fx.K.wave(kind, [e.p[0] + e.n[0] * 0.04, e.p[1] + e.n[1] * 0.04, e.p[2] + e.n[2] * 0.04], r, life, o); }
  return fx.K.wave(kind, e.p, r, life, o);
}
// Grit sized to stay visible from where it is seen.
const grain = (fx, e, s = 0.025) => Math.max(s * Math.max(1, Math.sqrt(e.s)), pxAt(fx, e.p, 1.5));
// Threads of dust and air thrown out from a point.
function fling(fx, e, count, speed, c, { dir = null, spread = 1, life = 0.4, emit = 0.35, w = 0.02, flat = false } = {}) {
  const { K, W, rand: R } = fx, [x, y, z] = e.p, cc = mixc(W.ground.dust, c, 0.5), sz = grain(fx, e, w);
  for (let i = 0, n = K.n(count, 3); i < n; i++) {
    let v = dir ? K.cone(dir, spread) : R.ball();
    if (flat) v = norm([v[0], v[1] * 0.15, v[2]]);
    const s = speed * R.range(0.4, 1.3);
    const p = W.thread(x + v[0] * 0.1 * e.s, y + v[1] * 0.1 * e.s, z + v[2] * 0.1 * e.s, v[0] * s, v[1] * s, v[2] * s, sz * R.range(0.7, 1.5), 0.06, life * R.range(0.6, 1.4), cc, 0.5);
    p.drag = 3.5; p.grav = 1.5; p.fin = 0.03; p.emit = fx.T.on.shimmer ? emit : 0;
  }
}

function sparks(fx, e, count, speed, c = PALETTE.spark, spread = 0.9) {
  const { K, rand: R, T } = fx, [x, y, z] = e.p, d = e.hasDir ? e.d : e.n;
  for (let i = 0, n = K.n(count, 4); i < n; i++) {
    const v = K.cone(d, e.hasDir || e.hasN ? spread : 3), s = speed * R.range(0.3, 1.2) * Math.sqrt(e.s);
    const p = K.spark(x, y, z, v[0] * s, v[1] * s + 1, v[2] * s, T.sparkLifeS * R.range(0.4, 1.5), c, 0.022 * Math.sqrt(e.s) * R.range(0.7, 1.4));
    p.floor = e.floor; p.bounce = 0.35;
    if (i % 5 === 0) { p.life *= 1.8; p.drag = 3; p.grav = 4; }
  }
}

function dust(fx, e, count, { c = e.c || DUST, size = 0.5, speed = 1.5, a = 0.4, life = 1.8, spread = 0.8 } = {}) {
  const { K, rand: R } = fx, [x, y, z] = e.p, d = e.hasDir ? e.d : e.n;
  for (let i = 0, n = K.n(count, 2); i < n; i++) {
    const v = K.cone(d, spread), s = speed * R.range(0.4, 1.3) * e.s, j = size * 0.3 * e.s;
    const p = K.puff(x + R.s(j), y + R.s(j), z + R.s(j), size * e.s * R.range(0.6, 1.2), life * R.range(0.7, 1.3), c, a * R.range(0.7, 1.1));
    vel(p, v[0] * s, v[1] * s + 0.15, v[2] * s); p.wind = 0.3;
  }
}

function chips(fx, e, count, c, speed = 3, size = 0.025) {
  const { K, rand: R } = fx, [x, y, z] = e.p, d = e.hasDir ? e.d : e.n;
  for (let i = 0, n = K.n(count, 2); i < n; i++) {
    const v = K.cone(d, 0.9), s = speed * R.range(0.3, 1.3);
    const p = K.chip(x, y, z, size * R.range(0.5, 1.5) * Math.sqrt(e.s), R.range(0.8, 1.6), c);
    vel(p, v[0] * s, v[1] * s + 1.2, v[2] * s); p.floor = e.floor + 0.005;
  }
}

export const BURSTS = {
  // ------------------------------------------------------------ tuning
  ripple(fx, e) {
    travel(fx, e, e.c || PALETTE.tune, e => {
      const { T, K, W, rand: R } = fx, c = e.c || PALETTE.tune, r = T.rippleRadiusM * e.s, L = T.rippleS * clamp(Math.sqrt(e.s), 0.8, 1.6);
      if (e.wet && e.p[1] - e.floor < 0.3 && !e.hasN) { // a ripple laid on water belongs to the water
        fx.waterRing(e.p, 1.2 * clamp(e.s, 0.6, 3)); fx.after(0.3, () => fx.waterRing(e.p, 0.7 * clamp(e.s, 0.6, 3)));
        K.wave(D.RIPPLE, [e.p[0], e.floor + 0.03, e.p[2]], r * 0.8, L, { n: UP, c, k: 0.2, bend: T.rippleBend * 0.6 });
        return;
      }
      tuneWave(fx, e, D.RIPPLE, r, L, T.rippleBend, c, 0.6);
      W.wave(e.p, r * 1.5, L, c, 0.5);
      if (e.wet) fx.waterRing(e.p, e.s, 2 * e.s);
      const g = grain(fx, e, 0.018);
      for (let i = 0, n = K.n(14, 3); i < n; i++) {
        const b = R.ball(), o = r * R.range(0.1, 0.5), m = W.mote(e.p[0] + b[0] * o, e.p[1] + b[1] * o, e.p[2] + b[2] * o, g * R.range(0.6, 1.3), R.range(0.9, 1.8), c, 0.3);
        vel(m, b[0] * 1.2 * e.s, b[1] * 1.2 * e.s, b[2] * 1.2 * e.s); m.drag = 2; m.turb = 1;
      }
      if (near(e) && !e.hasN) W.stir(e.p[0], e.floor, e.p[2], r * 0.7, 20 * Math.min(2, Math.max(1, e.s)), { rise: 0.5 * big(e.s), hang: 1.0, size: g * 1.3, c });
      else if (e.hasN) W.stir(e.p[0], e.p[1], e.p[2], r * 0.5, 16, { rise: 0.3, hang: 0.8, n: e.n, size: g * 1.3, c });
      fx.auraHit?.(e.p, 0.4);
    });
  },

  pulse(fx, e) {
    travel(fx, e, e.c || PALETTE.tune, e => {
      const { T, K, W, rand: R } = fx, c = e.c || PALETTE.tune, r = T.pulseRadiusM * e.s, L = T.pulseS * clamp(Math.sqrt(e.s), 0.8, 1.8), q = big(e.s);
      tuneWave(fx, e, D.PULSE, r, L, T.pulseBend, c, 0.55);
      W.wave(e.p, r * 1.4, L * 1.2, c, 0.45);
      if (e.wet) fx.waterRing(e.p, 1.5 * e.s, 3 * e.s);
      if (e.hasDir && !e.hasN) K.wave(D.SWELL, e.p, r * 0.3, 0.4, { c, k: 0.3, bend: T.pulseBend, r1: r * 0.7, v: e.d.map(v => v * 4 * e.s) });
      fling(fx, e, 10, 4 * q, c, { emit: 0.25 });
      if (near(e)) {
        if (!fx.F.canBend) K.wave(D.PULSE, [e.p[0], e.floor + 0.05 * q, e.p[2]], r * 1.3, L, { n: UP, c, k: 0.2, bend: T.pulseBend });
        if (e.wet) K.dustRing(e.p[0], e.floor, e.p[2], 0.3 * e.s, 10, { size: 0.4 * q, speed: 4 * e.s, a: 0.2, life: 1.3 });
        else for (let i = 0, n = K.n(10, 3); i < n; i++) { const a = R() * 6.283; W.creep(e.p[0] + Math.cos(a) * 0.3 * e.s, e.floor, e.p[2] + Math.sin(a) * 0.3 * e.s, Math.cos(a), Math.sin(a), 0.4 * q, 3.5 * e.s * R.range(0.5, 1.2), 0.16, 1.5); }
        W.stir(e.p[0], e.floor, e.p[2], r * 0.6, 28, { rise: 0.6 * q, hang: 0.6, size: grain(fx, e, 0.025), c });
      }
      fx.debris.world.push(e.p[0], e.p[1], e.p[2], r, 3);
      fx.trauma(e.p, 0.12 * e.s);
    }, { r: 0.7 });
  },

  shockwave(fx, e) {
    travel(fx, e, e.c || PALETTE.tune, e => {
      const { T, K, W, rand: R } = fx, c = e.c || PALETTE.tune, r = T.shockwaveRadiusM * e.s, [x, y, z] = e.p, g = near(e) || y - e.floor < r * 0.4;
      const f = fx.flashK(), L = T.shockwaveS * clamp(Math.sqrt(e.s), 0.8, 2.2), q = big(e.s), gs = grain(fx, e, 0.03);
      if (e.hasDir && !e.hasN && !e.arrived) { // a shove: one mass of pressure rolling out ahead, tearing as it goes
        const d = e.d, reach = r * 0.9, [t1, t2] = basis(d);
        const sp = reach * 1.7;
        K.wave(D.SWELL, e.p, r * 0.14, 0.5, { c, k: 0.6, bend: 0.12, r1: r * 0.5, v: d.map(v => v * sp), fin: 0.05 });
        K.wave(D.SHOCK, e.p, r * 0.12, 0.55, { n: d, c, k: 1.4, extra: 1, bend: T.shockwaveBend * 2, r1: r * 0.6, v: d.map(v => v * sp * 0.9), fin: 0.05 });
        K.wave(D.PULSE, [x + d[0] * 0.5, y + d[1] * 0.5, z + d[2] * 0.5], r * 0.1, 0.45, { n: d, c, k: 0.8, extra: 1, bend: T.shockwaveBend * 1.5, r1: r * 0.4, v: d.map(v => v * sp * 0.7), delay: 0.07 });
        for (let i = 0; i < 2; i++) { // ragged followers, off the line
          const a = R.s(0.5), b = R.s(0.5), s2 = sp * R.range(0.6, 1.1), v = [0, 1, 2].map(k => (d[k] + t1[k] * a * 0.5 + t2[k] * b * 0.4) * s2);
          K.wave(D.PULSE, e.p, r * 0.1, 0.5, { c, k: 0.4, bend: 0.07, r1: r * R.range(0.25, 0.4), v, delay: 0.04 + i * 0.05 });
        }
        for (let i = 0, n = K.n(4, 2); i < n; i++) {
          const v = K.cone(d, 0.35), s2 = sp * R.range(0.8, 1.4);
          const p = W.vapour(x + d[0] * 0.8, y + d[1] * 0.8, z + d[2] * 0.8, 0.4 * e.s, R.range(0.3, 0.45), c, 0.22 * (0.5 + 0.5 * f), 1.4 * e.s);
          vel(p, v[0] * s2, v[1] * s2, v[2] * s2); p.drag = 2.5; p.fin = 0.1;
        }
        fx.light([x + d[0] * 1.5, y, z + d[2] * 1.5], c, 8 * f, 0.3, r * 1.2);
        fling(fx, e, 30, reach * 2.6, c, { dir: d, spread: 0.4, life: 0.4, emit: 0.6, w: 0.03 });
        const mid = [x + d[0] * reach * 0.4, y, z + d[2] * reach * 0.4];
        W.wave([mid[0], g ? e.floor : y, mid[2]], reach * 0.7, 0.6, c, 0.5, { delay: 0.05 });
        if (g && !e.wet) {
          const hd = norm([d[0], 0, d[2]]);
          for (let i = 0, n = K.n(12, 3); i < n; i++) {
            const v = K.cone(hd, 0.45), o = R() * reach * 0.5;
            const p = W.creep(x + v[0] * o, e.floor, z + v[2] * o, v[0], v[2], R.range(0.4, 0.8) * e.s, reach * R.range(1, 2), 0.18, 1.3);
            if (p) p.t = -o / reach * 0.3;
          }
          for (let i = 0, n = W.ground.empty ? 0 : K.n(24, 5); i < n; i++) {
            const v = K.cone(hd, 0.5), o = R.range(0.5, reach * 0.6), s2 = R.range(4, 10);
            const p = K.chip(x + v[0] * o, e.floor + 0.03, z + v[2] * o, gs * R.range(0.5, 1.5), R.range(0.6, 1.2), W.ground.chip);
            vel(p, v[0] * s2, R.range(0.5, 3), v[2] * s2); p.floor = e.floor; p.t = -o / reach * 0.3; p.drag = 1;
          }
        }
        fx.blast(mid, reach * 0.6, 0.5, 25); fx.debris.world.push(x, y, z, reach, T.shockwavePushMs * 0.6);
        fx.waterRing(mid, 1.5 * e.s); fx.trauma(e.p, T.shockwaveTrauma * 0.4);
        return;
      }
      K.wave(D.SHOCK, e.p, r, L, { c, k: e.s > 4 ? 0.45 : 0.8, bend: T.shockwaveBend * 1.3, n: e.hasN ? e.n : null, pull: 0.2 });
      W.wave(e.p, r * 1.2, L * 1.1, c, 0.7, { bend: 0.07 });
      const core = W.vapour(x, y, z, r * 0.25, 0.45 * clamp(q, 1, 2), c, 0.6 * f, r * 0.6); core.fin = 0.02;
      fx.light(e.p, c, 22 * f * Math.min(3, e.s), 0.45, Math.min(60, r * 2.5));
      if (!g && e.s >= 2) { // high in the air the front still needs a body
        K.wave(D.SHOCK, e.p, r * 1.2, L, { n: UP, c, k: 0.3, bend: T.shockwaveBend });
        fling(fx, e, 40, r * 2, c, { flat: true, life: 0.7 * Math.sqrt(q), emit: 0.4, w: 0.05 * Math.sqrt(e.s) });
        for (let i = 0, n = K.n(14, 4); i < n; i++) {
          const a = R() * 6.283, s2 = r * R.range(0.8, 1.6), p = K.puff(x, y, z, r * 0.12, R.range(1, 1.8) * Math.sqrt(q), W.ground.dust, 0.14, 3);
          vel(p, Math.cos(a) * s2, R.s(0.1) * s2, Math.sin(a) * s2); p.drag = 2.2; p.frame = 4 + R.int(4); p.erode = 0.25;
        }
      } else fling(fx, e, 30, r * 1.8, c, { life: 0.5, emit: 0.5, w: 0.03 });
      if (g) {
        if (!fx.F.canBend) K.wave(D.SHOCK, [x, e.floor + 0.08 * q, z], r * 1.25, L * 1.1, { n: UP, c, k: 0.4, bend: T.shockwaveBend * 0.6 });
        K.dustRing(x, e.floor, z, 0.6 * e.s, 22, { c: W.ground.dust, size: 0.9 * q, speed: r * 1.5, a: 0.26, life: 2.6 });
        K.dustRing(x, e.floor, z, r * 0.35, 12, { c: W.ground.dust, size: 0.7 * q, speed: r * 0.6, a: 0.16, life: 2.2 });
        for (let i = 0, n = e.wet || W.ground.empty ? 0 : K.n(50, 8); i < n; i++) {
          const a = R() * 6.283, d = R() * r * 0.5, s = R.range(3, 9) * Math.sqrt(e.s);
          const p = K.chip(x + Math.cos(a) * d, e.floor + 0.05, z + Math.sin(a) * d, gs * R.range(0.6, 1.8), R.range(1, 2), W.ground.chip);
          vel(p, Math.cos(a) * s, R.range(2, 6), Math.sin(a) * s); p.floor = e.floor; p.t = -d / r * 0.4;
        }
        if (e.s >= 1.5 && !e.wet && y - e.floor < 3 * q && fx.level > 0) W.crack([x, e.floor, z], clamp(r * 0.35, 1.5, 10), { c, hot: 0.4 * f, open: 0.35 });
      }
      fx.blast(e.p, r, L, 30);
      fx.debris.world.push(x, y, z, r * 1.2, T.shockwavePushMs);
      fx.waterRing?.(e.p, 2 * e.s, Math.max(3, r * 0.5));
      fx.trauma(e.p, T.shockwaveTrauma * Math.min(1.5, e.s));
    }, { r: 1.2 });
  },

  spiral(fx, e) {
    travel(fx, e, e.c || PALETTE.tune, e => {
      const { T, K, W, rand: R } = fx, c = e.c || PALETTE.tune, r = T.spiralRadiusM * e.s, [x, y, z] = e.p, gs = grain(fx, e, 0.022);
      const w = tuneWave(fx, e, D.SPIRAL, r * 1.15, T.spiralS, 0.09, c, 0.9); if (w) { w.r0 = r * 0.6; w.fin = 0.2; }
      fx.F.add(F.STRAIN, e.p, r * 1.6, { c, k: 0.6, life: T.spiralS, fin: 0.4, fout: 0.5, scale: clamp(r * 1.5, 0.5, 30) });
      if (e.hasN) {
        const [t, b] = basis(e.n);
        for (let i = 0, n = K.n(40, 8); i < n; i++) {
          const f = i / n, a = f * 13 + R.s(0.3), d = r * (0.08 + 0.85 * f) * R.range(0.9, 1.1);
          const m = W.mote(x + (t[0] * Math.cos(a) + b[0] * Math.sin(a)) * d + e.n[0] * 0.03, y + (t[1] * Math.cos(a) + b[1] * Math.sin(a)) * d + e.n[1] * 0.03, z + (t[2] * Math.cos(a) + b[2] * Math.sin(a)) * d + e.n[2] * 0.03, gs * R.range(0.8, 1.6), T.spiralS * 0.6, c, 0.8);
          m.t = -f * T.spiralS * 0.4; vel(m, e.n[0] * 0.08, e.n[1] * 0.08, e.n[2] * 0.08);
        }
      } else {
        for (let i = 0, n = K.n(60, 10); i < n; i++) {
          const f = R(), m = W.mote(x, y, z, gs * R.range(0.6, 1.6), T.spiralS * R.range(0.5, 0.9), c, i % 3 ? 0.35 : 0.9);
          m.motion = M.ORBIT; m.cx = x; m.cy = y + (f - 0.5) * r * 0.9; m.cz = z; m.m0 = f * 9 + R.s(1.2); m.m1 = R.range(2.2, 3.6); m.m2 = r * R.range(0.5, 1.1); m.m3 = -m.m2 / m.life * 0.75; m.vy = 0.25 * e.s * R();
          m.x = x + Math.cos(m.m0) * m.m2; m.y = m.cy; m.z = z + Math.sin(m.m0) * m.m2; m.t = -R() * 0.6;
        }
        for (let i = 0, n = K.n(6, 2); i < n; i++) {
          const m = W.vapour(x, y, z, r * 0.7, T.spiralS * 0.7, c, 0.16);
          m.motion = M.ORBIT; m.cx = x; m.cy = y + R.s(r * 0.3); m.cz = z; m.m0 = R() * 6.283; m.m1 = 2; m.m2 = r * 0.6; m.m3 = -m.m2 / m.life * 0.6;
          m.x = x + Math.cos(m.m0) * m.m2; m.y = m.cy; m.z = z + Math.sin(m.m0) * m.m2;
        }
        if (near(e)) K.grit(x, e.floor, z, r, 20, { swirl: 1.2, hang: T.spiralS * 0.7, rise: T.gritRiseM * big(e.s), size: gs * 1.2, c: W.ground.chip });
      }
    });
  },

  // a violent release of force, as where two wills break against each other
  burst(fx, e) {
    travel(fx, e, e.c || PALETTE.clash, e => {
      const { T, K, W, rand: R } = fx, c = e.c || PALETTE.clash, r = T.blastRadiusM * e.s, [x, y, z] = e.p, f = fx.flashK();
      K.wave(D.SHOCK, e.p, r * 2.2, 0.8, { c, k: 0.45, bend: 0.12 });
      W.wave(e.p, r * 3, 0.9, c, 0.8, { bend: 0.08 });
      K.glow(x, y, z, r * 0.7, 0.18, mixc(c, [1, 1, 1], 0.3), 0.7 * f, r * 1.3);
      fx.light(e.p, c, 26 * f * Math.min(2, e.s), 0.6, r * 5);
      const fk = 0.4 + 0.6 * f;
      K.rays(x, y, z, r * 1.3, 0.6, c, 0.4 * fk, r * 3);
      for (let i = 0, n = K.n(12, 4); i < n; i++) {
        const b = e.hasDir ? K.cone(e.d, 1.2) : R.ball(), s = r * R.range(1.2, 3);
        const p = W.vapour(x + b[0] * r * 0.2, y + b[1] * r * 0.2, z + b[2] * r * 0.2, r * R.range(0.5, 0.9), R.range(0.5, 1.1), c, (fx.pk < 0.5 ? 0.6 : 0.36) * fk, r * 1.4);
        vel(p, b[0] * s, b[1] * s, b[2] * s); p.drag = 3.5; p.fin = 0.03;
      }
      fling(fx, e, 44, r * 5, c, { dir: e.hasDir ? e.d : null, spread: 1.3, life: 0.55, emit: 0.6, w: 0.03 });
      for (let i = 0, n = K.n(10, 3); i < n; i++) {
        const b = R.ball(), p = K.puff(x + b[0] * r * 0.4, y + b[1] * r * 0.4, z + b[2] * r * 0.4, r * 0.6, R.range(1.4, 2.4), W.ground.dust, 0.13, 2.6);
        vel(p, b[0] * r * 1.5, b[1] * r + 0.3, b[2] * r * 1.5); p.t = -0.08; p.frame = 4 + R.int(4); p.erode = 0.2;
      }
      if (!W.ground.empty) chips(fx, { ...e, hasDir: true, d: e.hasDir ? e.d : UP }, 24, W.ground.chip, 6, 0.04);
      if (near(e)) { K.dustRing(x, e.floor, z, r * 0.4, 16, { c: W.ground.dust, size: 0.8 * e.s, speed: r * 2.5, a: 0.28 }); if (!e.wet && fx.level > 0) W.crack([x, e.floor, z], clamp(r, 1, 10), { c, hot: 0.5 * f, open: 0.3 }); }
      fx.blast(e.p, r * 2.5, 0.7, 25);
      fx.debris.world.push(x, y, z, r * 3, 8);
      fx.trauma(e.p, T.blastTrauma * Math.min(1.4, e.s));
    }, { r: 0.9 });
  },

  explosion(fx, e) {
    const { T, K, rand: R } = fx, r = T.blastRadiusM * e.s, [x, y, z] = e.p, f = fx.flashK(), c = e.c || PALETTE.fire;
    K.wave(D.SHOCK, e.p, r * 2.5, 0.6, { bend: 0.1 });
    K.glow(x, y, z, r * 1.6, 0.25, [1, 0.6, 0.3], 2.5 * f, r * 2.5);
    fx.light(e.p, c, 160 * f, 1.0, r * 8);
    for (let i = 0, n = K.n(18, 5); i < n; i++) {
      const b = R.ball(); b[1] = Math.abs(b[1]) * 0.9; const s = r * R.range(1, 3);
      const p = K.fireball(x, y, z, r * 0.8, R.range(0.6, 1.2), 0.6, r * 1.7); if (e.c) tint(p, e.c, 0.6);
      vel(p, b[0] * s, b[1] * s + 1, b[2] * s); p.drag = 3; p.fin = 0.02;
      const q = K.puff(x + b[0] * r * 0.3, y + b[1] * r * 0.3, z + b[2] * r * 0.3, r * 0.8, R.range(2.5, 4.5), SOOT, 0.6, 3);
      vel(q, b[0] * s * 0.8, b[1] * s * 0.8 + 1.5, b[2] * s * 0.8); q.drag = 1.8; q.grav = -0.8; q.t = -R.range(0.1, 0.3); q.wind = 0.6;
    }
    sparks(fx, { ...e, hasDir: true, d: UP }, 50, 12);
    BURSTS.embers(fx, e);
    if (near(e)) { K.dustRing(x, e.floor, z, r * 0.5, 18, { size: e.s, speed: r * 3, a: 0.35, c: [0.3, 0.27, 0.24] }); fx.decal('soot', [x, e.floor, z], UP, r * 1.6); fx.X.mark([x, e.floor, z], Math.min(12, r * 1.3), { dark: 0.7, light: 0, delay: 0.2 }); }
    fx.blast(e.p, r * 3, 0.6, 30); fx.debris.world.push(x, y, z, r * 4, 12);
    fx.trauma(e.p, 0.9);
  },

  tuneHit(fx, e) {
    travel(fx, e, e.c || PALETTE.tune, e => {
      const { T, K, W } = fx, c = e.c || PALETTE.tune, [x, y, z] = e.p, s = e.s, f = fx.flashK();
      const back = e.hasN ? e.n : e.hasDir ? e.d.map(v => -v) : UP, q = Math.sqrt(s), aimed = e.hasDir || e.hasN;
      K.wave(D.PULSE, e.p, 1.3 * s, T.tuneHitS, { c, k: 0.8, bend: 0.11 });
      K.wave(D.MEMBRANE, e.p, 0.9 * s, T.tuneHitS, { c, k: 0.8, bend: 0.08, n: aimed ? back : null });
      if (s > 1.2) W.wave(e.p, 2.5 * s, 0.7, c, 0.5);
      K.glow(x, y, z, 0.5 * s, 0.1, c, 0.9 * f, 0.9 * s);
      fx.light(e.p, c, 14 * f * Math.min(3, s), 0.25, 6 * Math.min(4, s));
      fling(fx, e, 22, 7 * (s > 1 ? s * 0.8 : q), c, { dir: aimed ? (e.hasDir ? e.d : back) : null, spread: 0.8, life: 0.35 * Math.max(1, q * 0.8), emit: 0.7, w: 0.025 });
      for (let i = 0, n = K.n(4, 2); i < n; i++) { const v = K.cone(e.hasDir ? e.d : back, 1); const p = W.vapour(x, y, z, 0.4 * s, 0.45, c, 0.6, 1.0 * s); vel(p, v[0] * 2 * s, v[1] * 2 * s, v[2] * 2 * s); p.fin = 0.05; }
      const ev = { ...e, c: null, d: e.hasDir ? e.d : back, hasDir: true };
      dust(fx, ev, 5, { c: W.ground.dust, size: 0.35, speed: 2.5, a: 0.22, life: 1.1 });
      if (!fx.actorAt?.(e.p) || s > 1.2) chips(fx, ev, 12, W.ground.chip, 4);
      fx.auraHit?.(e.p, 1);
      fx.trauma(e.p, T.tuneHitTrauma * Math.min(1.5, s));
    });
  },

  tuneShieldHit(fx, e) {
    travel(fx, e, e.c || PALETTE.tune, e => {
      const { T, K, W, rand: R } = fx, c = e.c || PALETTE.shield, s = e.s, f = fx.flashK();
      let [x, y, z] = e.p;
      let n = e.hasN ? e.n : e.hasDir ? e.d.map(v => -v) : norm([fx.camPos[0] - x, 0, fx.camPos[2] - z]);
      const on = !e.hasN && fx.auras.surface(e.p);
      if (on) { [x, y, z] = on.p; n = on.n; e = { ...e, p: on.p }; }
      K.wave(D.MEMBRANE, e.p, 1.1 * s, T.shieldHitS, { n, c, k: 1.0, bend: 0.1 });
      K.wave(D.PULSE, e.p, 1.4 * s, T.shieldHitS * 0.8, { c, k: 0.3, bend: 0.07, delay: 0.04 });
      K.glow(x, y, z, 0.45 * s, 0.12, c, 1.0 * f);
      fx.light(e.p, c, 14 * f, 0.25, 6);
      const [t, b] = basis(n), gs = grain(fx, e, 0.018), cc = mixc(W.ground.dust, c, 0.6);
      for (let i = 0, N = K.n(24, 6); i < N; i++) { // deflected sideways across the face of the shield
        const a = R() * 6.283, ca = Math.cos(a), sa = Math.sin(a), sp = R.range(3, 7) * Math.sqrt(s), o = R.range(0.2, 1.5);
        const p = W.thread(x, y, z, (t[0] * ca + b[0] * sa) * sp + n[0] * o, (t[1] * ca + b[1] * sa) * sp + n[1] * o, (t[2] * ca + b[2] * sa) * sp + n[2] * o, gs, 0.06, R.range(0.25, 0.5), cc, 0.6);
        p.emit = T.on.shimmer ? 0.6 : 0; p.grav = 2; p.drag = 3; p.fin = 0.02;
      }
      fx.auraHit?.(e.p, 1);
      fx.trauma(e.p, 0.18 * s);
    });
  },

  // ------------------------------------------------------------ matter
  sparks(fx, e) {
    const c = e.c || PALETTE.spark;
    if (fx.lastShot && fx.time - fx.lastShot.t < 0.05) fx.lastShot.aim?.(e.p);
    sparks(fx, e, 26, fx.T.sparkSpeedMs, c);
    fx.K.glow(e.p[0], e.p[1], e.p[2], 0.35 * e.s, 0.12, c, 3 * fx.flashK(0.3));
    fx.light(e.p, c, 8, 0.15, 4);
  },
  dust(fx, e) {
    if (onWall(e) && e.hasDir) { // shed by a moving wall: broad, thin, slow
      const { K, rand: R } = fx, [t] = basis(e.n), s = e.s;
      for (let i = 0, n = K.n(4, 1); i < n; i++) {
        const o = R.s(1.2 * s), sp = R.range(0.8, 2.2) * s, p = K.puff(e.p[0] + t[0] * o + e.n[0] * 0.4, e.p[1] + R.s(0.4 * s), e.p[2] + t[2] * o + e.n[2] * 0.4, R.range(0.9, 1.6) * s, R.range(2.2, 3.8), e.c || DUST, 0.26, 2.6);
        vel(p, e.n[0] * sp + R.s(0.4), R.range(0, 0.8), e.n[2] * sp + R.s(0.4)); p.drag = 1.4; p.fin = 0.15; p.wind = 0.5; p.frame = 2 + R.int(6); p.erode = 0.12;
      }
      return;
    }
    if (!e.hasDir && !e.hasN && e.p[1] - e.floor < 0.3) fx.K.dustRing(e.p[0], e.floor, e.p[2], 0.15 * e.s, 10, { c: e.c || DUST, size: 0.45 * e.s, speed: 1.6 * e.s });
    else dust(fx, e, 9);
    if (e.s >= 1.5) fx.X.linger(e.p, 0.8 * e.s, 3, { c: e.c || DUST, size: 1.3 * e.s });
  },
  debris(fx, e) {
    if (onWall(e) && e.o.count === undefined) { // grit shaken off a wall
      const kind = MATTER[e.o.kind] ? e.o.kind : 'stone', M = MATTER[kind], d = e.n;
      if (fx.debris.world.count < fx.debris.budget * 0.5) fx.debris.spawn({ pos: [e.p[0] + d[0] * 0.2, e.p[1], e.p[2] + d[2] * 0.2], count: 1.5, kind, size: 0.16 * e.s, vel: [d[0] * 1.5, 0.5, d[2] * 1.5], spread: 0.8 * e.s, life: 5 });
      chips(fx, { ...e, d, hasDir: true }, 12, M.dust.map(v => v * 0.7), 2.5, 0.06);
      dust(fx, { ...e, d, hasDir: true }, 2, { c: e.c || M.dust, size: 0.9, speed: 1, a: 0.25, life: 2.4 });
      return;
    }
    const kind = MATTER[e.o.kind] ? e.o.kind : 'stone', d = outward(fx, e), sp = fx.T.debrisSpeedMs * Math.sqrt(e.s);
    fx.debris.spawn({ pos: e.p, count: e.o.count ?? 12, kind, size: MATTER[kind].size * e.s, vel: [d[0] * sp, d[1] * sp + 1, d[2] * sp], spread: 0.5 * e.s });
    if (kind === 'glass') glassBits(fx, e.p, d, e.s, e.floor, 20);
    else fx.X.burst(e.p, d, e.s * 0.8, kind, { floor: e.floor, speed: 3, amt: 0.8, c: e.c });
  },
  rubble(fx, e) {
    const s = e.s, d = e.hasDir ? e.d : e.buried ? [e.buried.n[0], 0.3, e.buried.n[2]] : null, kind = MATTER[e.o.kind] ? e.o.kind : 'stone';
    const v = d ? [d[0] * 2.5, d[1] * 2.5 + 0.5, d[2] * 2.5] : [0, 1.2, 0];
    fx.debris.spawn({ pos: e.p, count: 12, kind, size: 0.34 * s, vel: v, spread: 1.4 * s, delay: 0.2 });
    fx.debris.spawn({ pos: e.p, count: 10, kind: 'brick', size: 0.23 * Math.min(1.5, s), vel: v, spread: 1.4 * s, delay: 0.3 });
    fx.X.burst(e.p, d, 1.3 * big(s), kind, { floor: e.floor, speed: 3, amt: s > 2 ? 0.8 : 1.2, c: e.c, box: 0.8 * s });
    fx.X.pour([e.p[0], e.p[1] + 0.8 * s, e.p[2]], 1.6 * s, [1, 0, 0], 1.5, { c: e.c || fx.X.dustOf(kind), floor: e.floor, size: 0.08 * big(s), rate: 14 });
    fx.trauma(e.p, 0.3 * s);
  },
  // A whole building coming down. `size` [w, h, d] with pos at the middle of its foot.
  collapse(fx, e) {
    const z = Array.isArray(e.o.size) ? e.o.size : [16 * e.s, 50 * e.s, 16 * e.s], y = e.floor > -1e5 ? e.floor : e.p[1];
    fx.X.collapse({ x: e.p[0], y, z: e.p[2], w: z[0], h: z[1], d: z[2] ?? z[0], yaw: e.o.yaw || 0 }, { to: e.o.to ?? z[1] * 0.4, dur: e.o.dur ?? 3 });
  },
  // A tank's worth of water let go over the floor.
  spill(fx, e) {
    const d = e.hasDir ? e.d : [fx.camPos[0] - e.p[0], 0, fx.camPos[2] - e.p[2]], y = e.floor > -1e5 ? e.floor : e.p[1];
    fx.spills.add([e.p[0], y, e.p[2]], d, { width: e.o.width ?? 2 * e.s, reach: e.o.reach ?? 4 * e.s, height: e.o.height ?? Math.max(0.5, e.p[1] - y), c: e.c });
  },
  crumble(fx, e) {
    // masonry giving way over a second or so, sifting down before the heavier pieces follow
    const { K, rand: R } = fx, [x, y, z] = e.p, s = e.s, kind = MATTER[e.o.kind] ? e.o.kind : 'stone', c = e.c || MATTER[kind].dust;
    const [t] = basis(e.hasN ? e.n : [0, 0, 1]), out = e.hasN ? e.n : [0, 0, 0];
    const share = K.share, steps = share < 0.6 ? 2 : 5;
    for (let i = 0; i < steps; i++) fx.after(i * 0.22, () => { K.share = share; try {
      const o = R.s(0.9 * s), q = [x + t[0] * o + out[0] * 0.15, y + R.s(0.3 * s), z + t[2] * o + out[2] * 0.15];
      if (!e.hasDir || fx.debris.world.count < fx.debris.budget * 0.6) fx.debris.spawn({ pos: q, count: 3, kind, size: R.range(0.1, 0.24) * s, vel: [out[0] * 0.8, -0.5, out[2] * 0.8], spread: 0.4 * s });
      dust(fx, { ...e, p: q, d: [out[0] * 0.5, -1, out[2] * 0.5], hasDir: true }, 3, { c, size: 0.45, speed: 1.2, a: 0.35, life: 2.2 });
      for (let j = 0, n = K.n(10, 2); j < n; j++) {
        const p = K.chip(q[0] + R.s(0.3 * s), q[1], q[2] + R.s(0.3 * s), R.range(0.012, 0.035), 2, c.map(v => v * 0.6));
        vel(p, out[0] * 0.6 + R.s(0.3), -R(), out[2] * 0.6 + R.s(0.3)); p.floor = e.floor; p.t = -R() * 0.4;
      }
      fx.X.pour(q, 0.8 * s, t, 0.3, { c, floor: e.floor, size: 0.08 * s, rate: 14 });
    } finally { K.share = 1; } });
    fx.trauma(e.p, 0.15 * s);
  },
  riseDust(fx, e) {
    // the foot of something heavy grinding up out of the ground
    const { K, rand: R } = fx, [x, , z] = e.p, y = e.p[1] - e.floor < 2 ? Math.max(e.floor, Math.min(e.p[1], e.floor + 0.5)) : e.p[1], s = e.s, c = e.c || DUST;
    if (onWall(e) && !e.o.size) { // one stretch of wall foot
      const [t] = basis(e.n);
      if (fx.level > 0) for (let i = 0; i < 3; i++) fx.after(i * 0.3, () => fx.X.grind(x, y, z, e.n[0], e.n[2], 4 * s, 0.8));
      for (let i = 0, n = K.n(5, 1); i < n; i++) {
        const o = R.s(2 * s), sp = R.range(1, 3) * s, px = x + t[0] * o, pz = z + t[2] * o;
        const p = K.puff(px + e.n[0] * 0.5, y + 0.4 * s, pz + e.n[2] * 0.5, R.range(1.2, 2) * s, R.range(2.5, 4), c, 0.3, 2.8);
        vel(p, e.n[0] * sp + R.s(0.5), R.range(0.5, 2) * s, e.n[2] * sp + R.s(0.5)); p.drag = 1.2; p.t = -R() * 0.4; p.fin = 0.15; p.wind = 0.4; p.frame = 2 + R.int(6);
        if (i % 2 === 0) { const q = K.chip(px, y + 0.1, pz, R.range(0.04, 0.1) * s, 1.6); vel(q, e.n[0] * sp, R.range(2, 5), e.n[2] * sp); q.floor = y; }
      }
      return;
    }
    const w = e.o.size ? (Array.isArray(e.o.size) ? e.o.size : [e.o.size, e.o.size]) : null;
    let hx = w ? w[0] / 2 : 2.5 * s, hz = w ? (w[2] ?? w[1]) / 2 : 2.5 * s;
    if (!w && fx.groundFn && fx.topAt(x, z) > y + 3) { // find the foot of whatever stands here
      const reach = (dx, dz) => { let t = 0.5; while (t < 40 && fx.topAt(x + dx * t, z + dz * t) > y + 3) t += 0.75; return t; };
      hx = Math.max(reach(1, 0), reach(-1, 0)); hz = Math.max(reach(0, 1), reach(0, -1));
    }
    const big = clamp(Math.sqrt(Math.max(hx, hz) / 2.5), 0.5, 4);
    const per = 2 * (hx + hz);
    for (let i = 0, n = K.n(clamp(per * 1.6, 12, 60), 5); i < n; i++) {
      let u = R() * per * 2, px, pz, nx = 0, nz = 0;
      if (u < 2 * hx) { px = u - hx; pz = hz; nz = 1; } else if ((u -= 2 * hx) < 2 * hz) { px = hx; pz = u - hz; nx = 1; } else if ((u -= 2 * hz) < 2 * hx) { px = u - hx; pz = -hz; nz = -1; } else { u -= 2 * hx; px = -hx; pz = u - hz; nx = -1; }
      const sp = R.range(1, 3.5) * big;
      const p = K.puff(x + px, y + 0.4 * big, z + pz, R.range(1.2, 2.2) * big, R.range(3, 5.5), c, 0.36, 2.8);
      vel(p, nx * sp + R.s(0.5), R.range(0.5, 2.5) * big, nz * sp + R.s(0.5)); p.drag = 1.2; p.t = -R() * 1.2; p.fin = 0.15; p.wind = 0.4; p.seq = i % 4 === 3 ? 2 : i & 1; p.play = 1;
      if (i % 2 === 0) { const q = K.chip(x + px, y + 0.1, z + pz, R.range(0.03, 0.08) * big, 1.8); vel(q, nx * sp, R.range(2, 5), nz * sp); q.floor = y; q.t = -R() * 0.6; }
    }
    if (big > 1) fx.X.linger([x, y + 2 * big, z], Math.max(hx, hz), 5, { c, a: 0.14, size: 3 * big });
    fx.trauma(e.p, 0.2 * big);
  },
  splinters(fx, e) {
    const { K, rand: R } = fx, d = outward(fx, e), [x, y, z] = e.p, s = e.s;
    fx.debris.spawn({ pos: e.p, count: e.o.count ?? 9, kind: 'wood', size: 0.35 * s, vel: [d[0] * 4, d[1] * 4 + 1, d[2] * 4], spread: 0.4 * s });
    for (let i = 0, n = K.n(30, 6); i < n; i++) {
      const v = K.cone(d, 0.8), sp = R.range(2, 7);
      const p = fx.P.spawn(S.FLAKE, x, y, z, R.range(0.8, 1.5), R.range(0.03, 0.07) * Math.sqrt(s)); tint(p, e.c || [0.55, 0.4, 0.25], R.range(0.6, 1.2));
      p.aspect = 0.3; vel(p, v[0] * sp, v[1] * sp + 1, v[2] * sp); p.grav = 9.8; p.drag = 1; p.spin = R.s(15); p.floor = e.floor; p.bounce = 0.2; p.fin = 0;
    }
    fx.X.billow(e.p, d, 4, 0.45 * s, { c: MATTER.wood.dust, speed: 1.5, a: 0.25, life: 2 });
    fx.X.chips(e.p, d, 20, 4, { kind: 'wood', size: 0.015 * Math.sqrt(s), floor: e.floor });
  },
  glassShatter(fx, e) {
    const { K } = fx, d = outward(fx, e), [x, y, z] = e.p, s = e.s;
    fx.debris.spawn({ pos: e.p, count: e.o.count ?? 22, kind: 'glass', size: 0.12 * s, vel: [d[0] * 3.5, d[1] * 3.5 + 0.8, d[2] * 3.5], spread: 0.7 * s });
    glassBits(fx, e.p, d, s, e.floor, 50 * Math.min(3, Math.max(1, s)), e.c);
    K.glow(x, y, z, 0.8 * s, 0.12, [0.8, 0.9, 1], 1.2 * fx.flashK(0.3));
  },
  glassDust(fx, e) {
    // a pane letting go all at once and pouring down as glittering powder
    const pane = !e.o.size && !e.hasN && fx.auras.paneAt(e.p);
    if (pane) { fx.glassCurtain(pane.c, pane.u, UP, pane.w, pane.h, e.hasDir ? e.d : [0, 0, 0], e.c); return; }
    const s = e.s; let n = e.hasN ? e.n : e.hasDir ? [-e.d[0], 0, -e.d[2]] : [fx.camPos[0] - e.p[0], 0, fx.camPos[2] - e.p[2]];
    n = norm([n[0], 0, n[2]], [0, 0, 1]);
    const sz = e.o.size, w = Array.isArray(sz) ? sz[0] : (sz || 1.6) * (sz ? 1 : s), h = Array.isArray(sz) ? sz[1] : (sz ? sz : 1.6 * s);
    fx.glassCurtain(e.p, [n[2], 0, -n[0]], UP, w, h, e.hasDir ? e.d : [0, 0, 0], e.c);
  },
  impact(fx, e) {
    const { T, K } = fx, [x, y, z] = e.p, s = e.s, kind = e.o.kind;
    const d = e.hasN ? (e.hasDir ? reflect(e.d, e.n) : e.n) : e.hasDir ? e.d : UP;
    const ev = { ...e, d, hasDir: true };
    if (onWall(e) && e.hasDir && !kind && e.p[1] - e.floor < 1) { // a heavy mass setting down
      K.dustRing(x + d[0], e.floor, z + d[2], 0.8 * s, 8, { size: 1.4 * s, speed: 4 * s, a: 0.3, life: 3 });
      chips(fx, ev, 10, [0.25, 0.23, 0.2], 4, 0.06); fx.trauma(e.p, 0.2 * s); return;
    }
    if (kind === 'metal') sparks(fx, ev, 16, 6);
    else if (kind === 'glass') glassBits(fx, e.p, d, 0.4 * s, e.floor, 14);
    else if (kind === 'flesh' || kind === 'body') { dust(fx, ev, 3, { size: 0.18, speed: 1.2, a: 0.18, life: 0.5, c: e.c || [0.5, 0.48, 0.45] }); }
    else {
      const c = e.c || (MATTER[kind]?.dust ?? DUST);
      dust(fx, ev, 5, { c, size: 0.22, speed: 2.2, a: 0.4, life: 0.9, spread: 0.6 });
      fx.X.chips(e.p, d, 18, 3.5, { kind: MATTER[kind] ? kind : 'stone', size: 0.014 * Math.sqrt(s), floor: e.floor, box: 0.03, spread: 0.7 });
      fx.X.jets(e.p, d, 3, 6, 0.25 * s, { c, spread: 0.5 });
      if (!kind || kind === 'stone') sparks(fx, ev, 4, 4);
    }
    const g = K.glow(x, y, z, 0.3 * s, 0.08, [1, 0.85, 0.65], 1.5 * fx.flashK(0.2)); g.s1 = 0.45 * s;
    if (e.hasN && kind !== 'flesh' && kind !== 'body' && kind !== 'glass') fx.decal(s > 1.5 ? 'crack' : 'scuff', e.p, e.n, 0.25 * s);
    fx.trauma(e.p, T.impactTrauma * s);
  },

  // ------------------------------------------------------------ water and air
  splash(fx, e) {
    // something broad rising through or sinking into the water: it breaks all along the near face
    const w = e.s >= 2 && !e.hasDir && fx.waterAt(e.p[0], e.p[2]);
    if (w && Math.abs(w.y - e.p[1]) < 3) {
      const at = [e.p[0], w.y, e.p[2]];
      let o = fx.unbury(at, fx.camPos, 0.8), n = o?.n;
      if (!o) { // the face may stand just behind the point
        const t = norm([e.p[0] - fx.camPos[0], 0, e.p[2] - fx.camPos[2]], [0, 0, 1]);
        for (let k = 0.5; k <= 3; k += 0.5) if (fx.topAt(e.p[0] + t[0] * k, e.p[2] + t[2] * k) > w.y + 1) { n = [-t[0], 0, -t[2]]; break; }
      }
      if (n) {
        const c = o ? o.p : at, m = Math.min(5, Math.round(e.s) + 1), gap = e.s * 0.9;
        for (let i = 0; i < m; i++) {
          const f = (i - (m - 1) / 2) * gap, q = [c[0] - n[2] * f + n[0] * 0.6, w.y, c[2] + n[0] * f + n[2] * 0.6];
          fx.after(Math.abs(f) * 0.04 + fx.rand() * 0.1, () => fx.splashAt(q[0], q[1], q[2], e.s * fx.rand.range(0.8, 1.05), [n[0] * 0.8, 0, n[2] * 0.8], e.c));
        }
        return;
      }
    }
    fx.splashAt(e.p[0], e.p[1], e.p[2], e.s, e.hasDir ? e.d : null, e.c);
  },
  droplets(fx, e) {
    const { K, rand: R } = fx, [x, y, z] = e.p, d = e.hasDir ? e.d : e.n, w = fx.waterAt(x, z), fl = w ? Math.max(w.y, e.floor) : e.floor;
    for (let i = 0, n = K.n(28, 6); i < n; i++) {
      const v = K.cone(d, e.hasDir ? 0.5 : 1.4), sp = R.range(0.8, 3) * Math.sqrt(e.s);
      const p = K.drop(x + R.s(0.08 * e.s), y + R.s(0.05), z + R.s(0.08 * e.s), v[0] * sp, v[1] * sp, v[2] * sp, R.range(0.008, 0.02) * Math.sqrt(e.s), 1.6, fl);
      if (e.c) tint(p, e.c);
      if (i % 6 === 0) p.onEnd = q => fx.dripLand(q.x, q.y, q.z, 0.5);
    }
  },
  steamPuff(fx, e) {
    const { K, rand: R } = fx, [x, y, z] = e.p, d = e.hasDir ? e.d : e.n, s = e.s;
    for (let i = 0, n = K.n(18, 4); i < n; i++) {
      const v = K.cone(d, 0.35), sp = R.range(2, 5) * s;
      const p = K.puff(x, y, z, 0.3 * s, R.range(1.2, 2.2), e.c || STEAM, 0.3, 5);
      vel(p, v[0] * sp, v[1] * sp, v[2] * sp); p.drag = 2.6; p.grav = -0.5; p.turb = 0.8; p.t = -i / n * 0.25; p.frame = 4 + (i % 4) - (i % 3 === 0 ? 3 : 0); p.erode1 = 0.8;
    }
  },
  smokePuff(fx, e) {
    const { K, rand: R } = fx, [x, y, z] = e.p, d = e.hasDir ? e.d : e.n, s = e.s;
    for (let i = 0, n = K.n(10, 3); i < n; i++) {
      const v = K.cone(d, 0.9), sp = R.range(0.6, 1.8) * s;
      const p = K.puff(x + v[0] * 0.1, y + v[1] * 0.1, z + v[2] * 0.1, 0.4 * s * R.range(0.7, 1.2), R.range(2, 3.4), e.c || SMOKE, 0.5, 3.2);
      vel(p, v[0] * sp, v[1] * sp + 0.3, v[2] * sp); p.drag = 1.8; p.grav = -0.35; p.turb = 0.4; p.wind = 0.6;
    }
  },
  muzzle(fx, e) {
    if (!e.hasDir && !e.to) {
      // Given only a head to fire from: wait a frame in case the strike follows, then fire from arm's length.
      const shot = { t: fx.time, aim: null };
      const fire = to => {
        if (!shot.aim) return; shot.aim = null;
        const d = to ? norm([to[0] - e.p[0], (to[1] - e.p[1]) * 0.5, to[2] - e.p[2]], [0, 0, 1]) : norm([fx.camPos[0] - e.p[0] + fx.camDir[2] * 2, 0, fx.camPos[2] - e.p[2] - fx.camDir[0] * 2], [0, 0, 1]);
        BURSTS.muzzle(fx, { ...e, p: [e.p[0] + d[0] * 0.65, e.p[1] - 0.2 + d[1] * 0.65, e.p[2] + d[2] * 0.65], d, hasDir: true });
      };
      shot.aim = fire; fx.lastShot = shot; fx.after(1e-4, () => fire(null));
      return;
    }
    const { T, K, rand: R, P } = fx, [x, y, z] = e.p, d = e.hasDir ? e.d : norm([e.to[0] - x, e.to[1] - y, e.to[2] - z]), s = e.s, f = fx.flashK(0.5);
    const c = e.c || [1, 0.85, 0.65], L = T.muzzleS, sz = T.muzzleSizeM * s;
    const st = P.spawn(S.STAR, x + d[0] * 0.04, y + d[1] * 0.04, z + d[2] * 0.04, L, sz, sz * 1.2); tint(st, c, 2.2 * f); st.fin = 0; st.fout = 0.6;
    const fl = P.spawn(S.FLAME, x + d[0] * sz * 0.55, y + d[1] * sz * 0.55, z + d[2] * sz * 0.55, L, sz * 1.5, sz * 1.7);
    fl.mode = O.AXIS; fl.ax = d[0]; fl.ay = d[1]; fl.az = d[2]; fl.aspect = 0.5; fl.frame = R() * 32; fl.seed = 0.2; tint(fl, c, 2.5 * f); fl.fin = 0; fl.fout = 0.6;
    K.glow(x, y, z, sz * 2.2, L * 1.3, [1, 0.6, 0.3], 1.2 * f);
    fx.light([x + d[0] * 0.2, y + d[1] * 0.2, z + d[2] * 0.2], [1, 0.65, 0.35], 40 * f, 0.09, 9);
    for (let i = 0, n = K.n(5, 2); i < n; i++) { const v = K.cone(d, 0.25), sp = R.range(6, 14); const p = K.spark(x, y, z, v[0] * sp, v[1] * sp, v[2] * sp, R.range(0.05, 0.15), PALETTE.spark, 0.01, 5); p.grav = 0; }
    for (let i = 0, n = K.n(5, 2); i < n; i++) {
      const v = K.cone(d, 0.3), sp = R.range(0.5, 2.5);
      const p = K.puff(x + d[0] * 0.1, y + d[1] * 0.1, z + d[2] * 0.1, 0.1 * s, R.range(1, 1.8), [0.6, 0.6, 0.62], 0.22, 5);
      vel(p, v[0] * sp, v[1] * sp + 0.1, v[2] * sp); p.drag = 3; p.grav = -0.2; p.frame = 6 + (i & 1); p.wind = 0.5;
    }
    if (e.to) { // a faint tracer to the mark
      const L2 = Math.hypot(e.to[0] - x, e.to[1] - y, e.to[2] - z), t = Math.max(0.04, L2 / 250);
      const p = K.spark(x, y, z, (e.to[0] - x) / t, (e.to[1] - y) / t, (e.to[2] - z) / t, t, [1, 0.8, 0.5], 0.012, 2); p.grav = 0; p.drag = 0; p.aspect = 0.012;
    }
  },
  embers(fx, e) {
    const { K, rand: R } = fx, [x, y, z] = e.p, d = e.hasDir ? e.d : UP;
    for (let i = 0, n = K.n(30, 6); i < n; i++) {
      const v = K.cone(d, 1), sp = R.range(0.8, 3.5) * Math.sqrt(e.s);
      const p = K.mote(x + R.s(0.2 * e.s), y + R.s(0.2 * e.s), z + R.s(0.2 * e.s), R.range(0.02, 0.045), R.range(1.2, 3), e.c || [1, 0.45, 0.1], 5);
      tint(p, e.c || [1, 0.5, 0.12], 5, [0.8, 0.12, 0.02], 1.5);
      vel(p, v[0] * sp, v[1] * sp + 0.8, v[2] * sp); p.drag = 1.4; p.grav = -0.3; p.turb = 3; p.flick = 0.8; p.fin = 0.02; p.wind = 0.8;
    }
  },

  // ------------------------------------------------------------ mind
  flash(fx, e) {
    // a press photographer's bulb, or any hard white pop
    const { T, K } = fx, [x, y, z] = e.p, c = e.c || [0.92, 0.96, 1], f = fx.flashK(), s = e.s;
    K.glow(x, y, z, 1.0 * s, T.flashS * 0.5, c, 5 * f, 1.4 * s);
    K.halo(x, y, z, 4 * s, T.flashS, c, 0.35 * f);
    const g = K.glint(x, y, z, 1.6 * s, T.flashS * 0.5, c, 3 * f); g.fin = 0; g.rot = 0.3;
    fx.light(e.p, c, 150 * f, T.flashS * 0.6, 14 * s);
    const p = K.puff(x, y, z, 0.15 * s, 1.6, STEAM, 0.15, 4); vel(p, 0, 0.4, 0); p.frame = 6; p.t = -0.05;
  },
  memoryFlash(fx, e) {
    // warm overexposed light blooming outward, carrying drifting specks like dust in a projector beam
    const { T, K, rand: R } = fx, [x, y, z] = e.p, c = e.c || PALETTE.memory, f = fx.flashK(), s = e.s, L = T.memoryFlashS;
    const h = K.halo(x, y, z, 2 * s, L, c, 0.45 * f); h.s1 = 7 * s; h.fin = 0.15; h.grow = 1;
    const g = K.glow(x, y, z, 1.5 * s, L * 0.5, mixc(c, [1, 1, 1], 0.5), 1.5 * f, 3 * s); g.fin = 0.1;
    K.wave(D.SWELL, e.p, 2.5 * s, L, { c, k: 1.2, bend: 0.05, r1: 4 * s, fin: 0.2 });
    K.wave(D.RIPPLE, e.p, 3 * s, L, { c, k: 0.5, bend: 0.04 });
    fx.light(e.p, c, 60 * f, L, 12 * s);
    for (let i = 0, n = K.n(60, 10); i < n; i++) {
      const b = R.ball(), r = R() * 1.5 * s;
      const m = K.mote(x + b[0] * r, y + b[1] * r, z + b[2] * r, R.range(0.02, 0.07) * s, L * R.range(0.6, 1.3), c, R.range(1, 3));
      vel(m, b[0] * 1.2 * s, b[1] * 1.2 * s + 0.2, b[2] * 1.2 * s); m.drag = 1.2; m.turb = 0.5;
      if (e.to) { m.motion = M.HOME; m.m0 = m.x; m.m1 = m.y; m.m2 = m.z; [m.cx, m.cy, m.cz] = e.to; m.m3 = R.range(0.2, 0.8); [m.ax, m.ay, m.az] = R.ball(); }
      else if (i % 6 === 0) { m.shape = S.GLINT; m.s0 *= 2.5; }
    }
    for (let i = 0, n = K.n(8, 2); i < n; i++) { // soft out-of-focus discs
      const b = R.ball(), m = K.mote(x + b[0] * s, y + b[1] * s, z + b[2] * s, R.range(0.2, 0.45) * s, L, c, 0.35);
      m.shape = S.HALO; vel(m, b[0] * 0.6, b[1] * 0.6, b[2] * 0.6); m.s1 = m.s0 * 1.5;
    }
  },
  imprint(fx, e) {
    // a borrowed life pressed in through the brow: threads wind inward and are gone
    const { T, K, rand: R } = fx, c = e.c || PALETTE.imprint, s = e.s, L = T.imprintS, f = fx.flashK();
    const at = e.to || e.p, [x, y, z] = at;
    if (e.to) for (let i = 0, n = K.n(30, 8); i < n; i++) {
      const m = K.mote(...e.p, 0.025 * s, 0.6, c, 3); m.motion = M.HOME; [m.m0, m.m1, m.m2] = e.p; [m.cx, m.cy, m.cz] = at; m.m3 = R.range(0.05, 0.3); [m.ax, m.ay, m.az] = R.ball(); m.t = -R() * 0.6;
    }
    const w = K.wave(D.SPIRAL, at, 0.45 * s, L, { c, k: 2.0, bend: 0.08, n: e.hasN ? e.n : null, r1: 0.25 * s, fin: 0.25 }); if (w) w.pull = 0.3;
    for (let i = 0, n = K.n(44, 10); i < n; i++) {
      const m = K.mote(x, y, z, R.range(0.012, 0.025) * s, L * R.range(0.4, 0.7), c, 3);
      m.motion = M.ORBIT; m.cx = x; m.cy = y + R.s(0.15 * s); m.cz = z; m.m0 = R() * 6.283; m.m2 = R.range(0.25, 0.5) * s; m.m1 = 7; m.m3 = -m.m2 / m.life; m.vy = (y - m.cy) / m.life;
      m.x = x + Math.cos(m.m0) * m.m2; m.y = m.cy; m.z = z + Math.sin(m.m0) * m.m2; m.t = -R() * L * 0.35; m.fout = 0.2;
    }
    fx.after(L * 0.6, () => {
      K.glow(x, y, z, 0.5 * s, 0.5, c, 2.5 * f, 0.9 * s);
      K.wave(D.RIPPLE, at, 0.9 * s, 0.9, { c, k: 0.5, bend: 0.06 });
      fx.light(at, c, 12 * f, 0.6, 4);
    });
    fx.light(at, c, 5, L * 0.7, 3);
  },

  alienGlimpsed(fx, e) { fx.aliens.glimpse(e); },
  alienDeath(fx, e) { fx.aliens.death(e); },

  // ------------------------------------------------------------ extras
  arc(fx, e) {
    const { rand: R, K, W } = fx, c = e.c || PALETTE.arc, to = e.to || [e.p[0] + e.d[0] * 2 * e.s, e.p[1] + e.d[1] * 2 * e.s, e.p[2] + e.d[2] * 2 * e.s], f = fx.flashK(0.5);
    // the other will surging in a contest: a heavier shove of pressure down the line
    if (e.to && fx.beams.list.some(B => B.on && B.kind === 'clash' && Math.hypot(B.b[0] - e.p[0], B.b[1] - e.p[1], B.b[2] - e.p[2]) < 1.5)) {
      const cc = e.c || PALETTE.alien, d = [0, 1, 2].map(i => to[i] - e.p[i]), t = 0.3;
      for (let i = 0; i < 3; i++) K.wave(D.SWELL, e.p, 0.6 * e.s, t * 1.2, { v: d.map(v => v / t), c: cc, k: 1.2, bend: 0.14, r1: 1.1 * e.s, delay: i * 0.08 });
      for (let i = 0, n = K.n(8, 3); i < n; i++) { const p = W.vapour(...e.p, 0.6 * e.s, t * 1.3, cc, 0.5, 1.3 * e.s); vel(p, d[0] / t + R.s(1), d[1] / t + R.s(1), d[2] / t + R.s(1)); p.drag = 0.5; p.t = -R() * 0.2; p.fin = 0.1; }
      fx.after(t, () => { K.wave(D.SHOCK, to, 2.2 * e.s, 0.6, { c: cc, k: 0.5, bend: 0.1 }); fling(fx, { ...e, p: to }, 30, 8 * Math.sqrt(e.s), cc, { emit: 0.6 }); fx.light(to, cc, 20 * f, 0.35, 8 * e.s); });
      return;
    }
    for (let i = 0; i < 3; i++) fx.Rb.arc(R, e.p, to, { c, k: 4 * f, w: 0.07 * e.s, life: 0.12, delay: i * 0.07, forks: 2 });
    K.glow(...e.p, 0.5 * e.s, 0.25, c, 3 * f); K.glow(...to, 0.6 * e.s, 0.25, c, 3 * f);
    fx.light(to, c, 30 * f, 0.25, 8);
    sparks(fx, { ...e, p: to, floor: fx.groundAt(to[0], to[2], to[1]) }, 10, 4);
  },
  grit(fx, e) { fx.K.grit(e.p[0], e.hasN ? e.p[1] : Math.max(e.floor, e.p[1] - e.floor < 1 ? e.floor : e.p[1]), e.p[2], 1.2 * e.s, 40, { n: e.hasN ? e.n : null, c: e.c || undefined, size: Math.max(0.03, 0.03 * Math.sqrt(e.s)) }); },
  tuneFail(fx, e) {
    // the will slips: the air stutters and falls in on itself
    const { K, W, rand: R } = fx, c = e.c || [0.8, 0.5, 0.4], [x, y, z] = e.p;
    for (let i = 0; i < 3; i++) K.wave(D.PULSE, [x + R.s(0.1), y + R.s(0.1), z + R.s(0.1)], 0.9 * e.s, 0.25, { c, k: 0.4, bend: 0.06, delay: i * 0.09, r1: 0.4 * e.s });
    for (let i = 0, n = K.n(16, 4); i < n; i++) { const b = R.ball(), m = W.mote(x + b[0] * 0.4, y + b[1] * 0.4, z + b[2] * 0.4, 0.025, 0.7, c, 0.6); vel(m, b[0] * 0.5, 0, b[2] * 0.5); m.grav = 6; }
  },
  crack(fx, e) {
    const n = e.hasN ? e.n : null, p = n ? e.p : [e.p[0], e.floor, e.p[2]];
    fx.W.crack(p, 1.5 * e.s, { c: e.c || PALETTE.clash, hot: e.c ? 0.5 : 0, n, open: e.o.open ?? 0.5, life: e.o.life ?? fx.T.crackLingerS });
    fx.W.stir(p[0], p[1], p[2], e.s, 16, { n, rise: 0.6, hang: 0.3 });
  },
  paper(fx, e) {
    const { K, rand: R } = fx;
    for (let i = 0, n = K.n(16, 4); i < n; i++) {
      const b = K.cone(e.hasDir ? e.d : UP, 1.2), p = fx.P.spawn(S.FLAKE, ...e.p, R.range(2.5, 4), R.range(0.1, 0.2) * e.s);
      tint(p, e.c || [0.8, 0.77, 0.68]); vel(p, b[0] * 3, b[1] * 3 + 1, b[2] * 3); p.grav = 2.5; p.drag = 2.5; p.turb = 3; p.spin = R.s(5); p.floor = e.floor + 0.01; p.bounce = 0; p.fin = 0; p.fout = 0.2; p.aspect = 0.75;
    }
  },
};

export const ALIASES = { explode: 'explosion', blast: 'burst', spark: 'sparks', glass: 'glassShatter', shatter: 'glassShatter', smoke: 'smokePuff', steam: 'steamPuff',
  muzzleFlash: 'muzzle', hit: 'impact', water: 'splash', lightning: 'arc', electric: 'arc', alien: 'alienGlimpsed', wave: 'shockwave', shieldHit: 'tuneShieldHit', ember: 'embers' };

function reflect(d, n) { const k = 2 * (d[0] * n[0] + d[1] * n[1] + d[2] * n[2]); return norm([d[0] - k * n[0] + n[0], d[1] - k * n[1] + n[1], d[2] - k * n[2] + n[2]]); }

export function glassBits(fx, p, d, s, floor, count, c) {
  const { K, rand: R } = fx, col = c || [0.75, 0.9, 0.95];
  for (let i = 0, n = K.n(count, 8); i < n; i++) {
    const v = K.cone(d, 0.9), sp = R.range(1, 5) * Math.sqrt(s);
    const x = p[0] + R.s(0.25 * s), y = p[1] + R.s(0.25 * s), z = p[2] + R.s(0.25 * s);
    if (i % 3 === 0) { const g = K.glint(x, y, z, R.range(0.04, 0.1), R.range(0.3, 0.9), col, 2.5); vel(g, v[0] * sp, v[1] * sp + 1, v[2] * sp); g.grav = 9.8; g.t = -R() * 0.15; }
    else { const q = fx.P.spawn(S.FLAKE, x, y, z, i % 5 === 1 && fx.level >= 2 ? R.range(5, 10) : R.range(0.8, 1.6), R.range(0.01, 0.035) * clamp(Math.sqrt(s), 0.7, 2)); tint(q, col, 1.6); q.emit = 0.35; vel(q, v[0] * sp, v[1] * sp + 1, v[2] * sp); q.grav = 9.8; q.drag = 0.4; q.floor = floor + 0.003; q.bounce = 0.25; q.fin = 0; q.fout = 0.3; q.spin = R.s(10); }
  }
}
