// One-shot effects. Each recipe gets the context and a resolved event:
// { p:[x,y,z], d:dir, n:normal, hasDir, hasN, s:scale, c:color|null, to, floor, o }
import { S, O, M, D, tint, vel, DUST, SMOKE, SOOT, STEAM, WATER } from './recipes.js';
import { PALETTE, MATTER } from './tuning.js';
import { basis, norm, mixc, clamp } from './util.js';

const UP = [0, 1, 0];
const near = e => e.p[1] - e.floor < 1.2 * Math.max(1, e.s);

// A front of pressure sent from p to e.to; calls `arrive` there.
function travel(fx, e, c, arrive, { r = 0.5, speed = fx.T.travelMs } = {}) {
  if (!e.to) return arrive(e);
  const [x, y, z] = e.p, dx = e.to[0] - x, dy = e.to[1] - y, dz = e.to[2] - z, L = Math.hypot(dx, dy, dz);
  if (L < 0.05) return arrive(e);
  const d = [dx / L, dy / L, dz / L], t = clamp(L / speed, 0.08, 0.8), v = [dx / t, dy / t, dz / t], K = fx.K;
  K.wave(D.SWELL, e.p, r * e.s, t, { v, c, k: 0.5, bend: 0.08, r1: r * e.s * 1.6, fin: 0.05 });
  const steps = clamp(Math.round(L / 0.8), 2, 8);
  for (let i = 0; i < steps; i++) {
    const f = i / steps, q = [x + dx * f, y + dy * f, z + dz * f];
    K.wave(D.PULSE, q, r * e.s * (0.8 + f), 0.45, { n: d, c, k: 0.25, bend: 0.06, delay: f * t });
  }
  for (let i = 0, n = K.n(10); i < n; i++) {
    const m = K.mote(x, y, z, 0.04 * e.s, t * fx.rand.range(0.9, 1.3), c, 2.5);
    m.motion = M.HOME; m.m0 = x; m.m1 = y; m.m2 = z; m.cx = e.to[0]; m.cy = e.to[1]; m.cz = e.to[2]; m.m3 = 0.25 * e.s; m.hold = 1;
    const b = fx.rand.ball(); m.ax = b[0]; m.ay = b[1]; m.az = b[2];
  }
  const floor = fx.groundAt(e.to[0], e.to[2], e.to[1] + 0.1);
  fx.after(t, () => arrive({ ...e, p: e.to.slice(), d, hasDir: true, n: e.hasN ? e.n : d.map(v => -v), to: null, floor }));
}

function tuneWave(fx, e, kind, r, life, bend, c, k) {
  const o = { c, k, bend };
  if (e.hasN) { o.n = e.n; return fx.K.wave(kind, [e.p[0] + e.n[0] * 0.04, e.p[1] + e.n[1] * 0.04, e.p[2] + e.n[2] * 0.04], r, life, o); }
  return fx.K.wave(kind, e.p, r, life, o);
}

function sparks(fx, e, count, speed, c = PALETTE.spark, spread = 0.9) {
  const { K, rand: R, T } = fx, [x, y, z] = e.p, d = e.hasDir ? e.d : e.n;
  for (let i = 0, n = K.n(count, 4); i < n; i++) {
    const v = K.cone(d, e.hasDir || e.hasN ? spread : 3), s = speed * R.range(0.3, 1.2) * Math.sqrt(e.s);
    const p = K.spark(x, y, z, v[0] * s, v[1] * s + 1, v[2] * s, T.sparkLifeS * R.range(0.4, 1.5), c, 0.016 * Math.sqrt(e.s) * R.range(0.7, 1.4));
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
      const { T, K, rand: R } = fx, c = e.c || PALETTE.tune, r = T.rippleRadiusM * e.s;
      tuneWave(fx, e, D.RIPPLE, r, T.rippleS, T.rippleBend, c, 0.35);
      const w = tuneWave(fx, e, D.RIPPLE, r * 0.7, T.rippleS * 0.9, T.rippleBend * 0.6, c, 0.2); if (w) { w.t = -0.18; w.extra = 1; }
      for (let i = 0, n = K.n(8, 2); i < n; i++) {
        const b = R.ball(), m = K.mote(e.p[0] + b[0] * r * 0.3, e.p[1] + b[1] * r * 0.3, e.p[2] + b[2] * r * 0.3, 0.025 * Math.sqrt(e.s), R.range(0.8, 1.5), c, 1.5);
        vel(m, b[0] * 0.8 * e.s, b[1] * 0.8 * e.s, b[2] * 0.8 * e.s); m.drag = 1.5;
      }
      if (near(e) && !e.hasN) K.grit(e.p[0], e.floor, e.p[2], r * 0.6, 10, { rise: 0.4, hang: 0.8 });
      fx.auraHit?.(e.p, 0.4);
    });
  },

  pulse(fx, e) {
    travel(fx, e, e.c || PALETTE.tune, e => {
      const { T, K } = fx, c = e.c || PALETTE.tune, r = T.pulseRadiusM * e.s;
      tuneWave(fx, e, D.PULSE, r, T.pulseS, T.pulseBend, c, 0.4);
      if (e.hasDir && !e.hasN) for (let i = 1; i <= 3; i++) K.wave(D.PULSE, [e.p[0] + e.d[0] * i * 0.5 * e.s, e.p[1] + e.d[1] * i * 0.5 * e.s, e.p[2] + e.d[2] * i * 0.5 * e.s], r * (0.3 + i * 0.15), T.pulseS * 0.7, { n: e.d, c, k: 0.3, bend: T.pulseBend, delay: i * 0.05 });
      if (near(e)) {
        K.wave(D.PULSE, [e.p[0], e.floor + 0.05, e.p[2]], r * 1.3, T.pulseS, { n: UP, c, k: 0.25, bend: T.pulseBend });
        K.dustRing(e.p[0], e.floor, e.p[2], 0.3 * e.s, 10, { size: 0.35 * e.s, speed: 3.5 * e.s, a: 0.22, life: 1.2 });
        K.grit(e.p[0], e.floor, e.p[2], r * 0.5, 12, { rise: 0.5, hang: 0.5 });
      }
      fx.debris.world.push(e.p[0], e.p[1], e.p[2], r, 3);
      fx.trauma(e.p, 0.12 * e.s);
    }, { r: 0.7 });
  },

  shockwave(fx, e) {
    travel(fx, e, e.c || PALETTE.tune, e => {
      const { T, K, rand: R } = fx, c = e.c || PALETTE.tune, r = T.shockwaveRadiusM * e.s, [x, y, z] = e.p, g = near(e) || y - e.floor < r * 0.4;
      K.wave(D.SHOCK, e.p, r, T.shockwaveS, { c, k: 0.45, bend: T.shockwaveBend, n: e.hasN ? e.n : null });
      K.wave(D.RIPPLE, e.p, r * 0.6, T.shockwaveS * 1.2, { c, k: 0.25, bend: T.shockwaveBend * 0.6, delay: 0.08 });
      const f = fx.flashK();
      K.glow(x, y, z, r * 0.5, 0.35, c, 1.6 * f, r * 0.9);
      fx.light(e.p, c, 60 * f * Math.min(2, e.s), 0.5, r * 2.5);
      if (g) {
        K.wave(D.SHOCK, [x, e.floor + 0.08, z], r * 1.25, T.shockwaveS * 1.1, { n: UP, c, k: 0.4, bend: T.shockwaveBend });
        K.ring(x, e.floor + 0.06, z, UP, 0.5, r, T.shockwaveS * 0.8, c, 0.5, 1, 0.15);
        K.dustRing(x, e.floor, z, 0.6 * e.s, 26, { size: 0.9 * e.s, speed: r * 1.5, a: 0.35, life: 2.4 });
        K.dustRing(x, e.floor, z, r * 0.35, 14, { size: 0.7 * e.s, speed: r * 0.6, a: 0.2, life: 2 });
        for (let i = 0, n = K.n(40, 6); i < n; i++) {
          const a = R() * 6.283, d = R() * r * 0.5, s = R.range(3, 9) * Math.sqrt(e.s);
          const p = K.chip(x + Math.cos(a) * d, e.floor + 0.05, z + Math.sin(a) * d, R.range(0.02, 0.06) * Math.sqrt(e.s), R.range(1, 2));
          vel(p, Math.cos(a) * s, R.range(2, 6), Math.sin(a) * s); p.floor = e.floor; p.t = -d / r * 0.4;
        }
      }
      fx.blast(e.p, r, T.shockwaveS, 30);
      fx.debris.world.push(x, y, z, r * 1.2, T.shockwavePushMs);
      fx.waterRing?.(e.p, 2 * e.s);
      fx.trauma(e.p, T.shockwaveTrauma * Math.min(1.5, e.s));
    }, { r: 1.2 });
  },

  spiral(fx, e) {
    travel(fx, e, e.c || PALETTE.tune, e => {
      const { T, K, rand: R } = fx, c = e.c || PALETTE.tune, r = T.spiralRadiusM * e.s, [x, y, z] = e.p;
      const w = tuneWave(fx, e, D.SPIRAL, r, T.spiralS, 0.05, c, 0.7); if (w) { w.r0 = r * 0.6; w.fin = 0.2; }
      if (e.hasN) {
        const [t, b] = basis(e.n);
        for (let i = 0, n = K.n(36, 8); i < n; i++) {
          const f = i / n, a = f * 15, d = r * (0.08 + 0.85 * f);
          const m = K.mote(x + (t[0] * Math.cos(a) + b[0] * Math.sin(a)) * d + e.n[0] * 0.03, y + (t[1] * Math.cos(a) + b[1] * Math.sin(a)) * d + e.n[1] * 0.03, z + (t[2] * Math.cos(a) + b[2] * Math.sin(a)) * d + e.n[2] * 0.03, 0.035 * Math.sqrt(e.s), T.spiralS * 0.6, c, 2);
          m.t = -f * T.spiralS * 0.4; vel(m, e.n[0] * 0.08, e.n[1] * 0.08, e.n[2] * 0.08);
        }
      } else {
        for (let i = 0, n = K.n(40, 8); i < n; i++) {
          const f = i / n, m = K.mote(x, y, z, 0.035 * Math.sqrt(e.s), T.spiralS * R.range(0.6, 0.9), c, 2);
          m.motion = M.ORBIT; m.cx = x; m.cy = y + (f - 0.5) * r * 0.8; m.cz = z; m.m0 = f * 12; m.m1 = 3.2; m.m2 = r * (0.9 - f * 0.5); m.m3 = -m.m2 / m.life * 0.8; m.vy = 0.25 * e.s;
          m.x = x + Math.cos(m.m0) * m.m2; m.y = m.cy; m.z = z + Math.sin(m.m0) * m.m2; m.t = -f * 0.5;
        }
        if (near(e)) K.grit(x, e.floor, z, r, 16, { swirl: 1.2, hang: T.spiralS * 0.7 });
      }
    });
  },

  // a violent blossoming of force, as where two wills break against each other
  burst(fx, e) {
    travel(fx, e, e.c || PALETTE.clash, e => {
      const { T, K, rand: R } = fx, c = e.c || PALETTE.clash, r = T.blastRadiusM * e.s, [x, y, z] = e.p, f = fx.flashK();
      K.wave(D.SHOCK, e.p, r * 2.2, 0.8, { c, k: 0.5, bend: 0.1 });
      K.glow(x, y, z, r * 1.6, 0.4, mixc(c, [1, 1, 1], 0.5), 4 * f, r * 2.4);
      K.halo(x, y, z, r * 5, 0.9, c, 0.5 * f);
      fx.light(e.p, c, 120 * f * Math.min(2, e.s), 0.8, r * 6);
      for (let i = 0, n = K.n(22, 5); i < n; i++) {
        const b = e.hasDir ? K.cone(e.d, 1.2) : R.ball(), s = r * R.range(1, 3.2);
        const p = K.energy(x + b[0] * r * 0.2, y + b[1] * r * 0.2, z + b[2] * r * 0.2, r * R.range(0.5, 0.9), R.range(0.5, 1.1), c, 1.3 * (0.4 + 0.6 * f), r * 1.5);
        vel(p, b[0] * s, b[1] * s, b[2] * s); p.drag = 3.5; p.fin = 0.03;
      }
      for (let i = 0, n = K.n(36, 8); i < n; i++) {
        const b = e.hasDir ? K.cone(e.d, 1.3) : R.ball(), s = r * R.range(3, 7);
        const p = K.spark(x, y, z, b[0] * s, b[1] * s, b[2] * s, R.range(0.25, 0.7), c, 0.025 * Math.sqrt(e.s), 4);
        tint(p, c, 4, c, 1); p.grav = 1; p.drag = 3; p.aspect = 0.06;
      }
      for (let i = 0, n = K.n(10, 3); i < n; i++) {
        const b = R.ball(), p = K.puff(x + b[0] * r * 0.4, y + b[1] * r * 0.4, z + b[2] * r * 0.4, r * 0.7, R.range(1.4, 2.4), [0.6, 0.62, 0.65], 0.3, 2.4);
        vel(p, b[0] * r * 1.5, b[1] * r + 0.3, b[2] * r * 1.5); p.t = -0.08;
      }
      if (T.on.arcs) for (let i = 0; i < 5; i++) { const b = R.ball(), L = r * R.range(0.8, 1.6); fx.Rb.arc(R, e.p, [x + b[0] * L, y + b[1] * L, z + b[2] * L], { c, k: 3 * f, w: 0.06 * e.s, life: 0.18, delay: i * 0.03 }); }
      if (near(e)) K.dustRing(x, e.floor, z, r * 0.4, 16, { size: 0.8 * e.s, speed: r * 2.5, a: 0.3 });
      fx.blast(e.p, r * 2.5, 0.7, 25);
      fx.debris.world.push(x, y, z, r * 3, 8);
      fx.trauma(e.p, T.blastTrauma * Math.min(1.4, e.s));
    }, { r: 0.9 });
  },

  explosion(fx, e) {
    const { T, K, rand: R } = fx, r = T.blastRadiusM * e.s, [x, y, z] = e.p, f = fx.flashK(), c = e.c || PALETTE.fire;
    K.wave(D.SHOCK, e.p, r * 2.5, 0.6, { bend: 0.1 });
    K.glow(x, y, z, r * 2, 0.3, [1, 0.7, 0.4], 5 * f, r * 3);
    fx.light(e.p, c, 200 * f, 1.0, r * 8);
    for (let i = 0, n = K.n(18, 5); i < n; i++) {
      const b = R.ball(); b[1] = Math.abs(b[1]) * 0.9; const s = r * R.range(1, 3);
      const p = K.energy(x, y, z, r * 0.8, R.range(0.5, 1.0), [1, 0.5, 0.15], 2.2, r * 1.6); tint(p, [1, 0.55, 0.2], 2.4, [0.8, 0.15, 0.03], 0.8);
      vel(p, b[0] * s, b[1] * s + 1, b[2] * s); p.drag = 3; p.fin = 0.02;
      const q = K.puff(x + b[0] * r * 0.3, y + b[1] * r * 0.3, z + b[2] * r * 0.3, r * 0.8, R.range(2.5, 4.5), SOOT, 0.6, 3);
      vel(q, b[0] * s * 0.8, b[1] * s * 0.8 + 1.5, b[2] * s * 0.8); q.drag = 1.8; q.grav = -0.8; q.t = -R.range(0.1, 0.3); q.wind = 0.6;
    }
    sparks(fx, { ...e, hasDir: true, d: UP }, 50, 12);
    BURSTS.embers(fx, e);
    if (near(e)) { K.dustRing(x, e.floor, z, r * 0.5, 18, { size: e.s, speed: r * 3, a: 0.35, c: [0.3, 0.27, 0.24] }); fx.decal('soot', [x, e.floor, z], UP, r * 1.6); }
    fx.blast(e.p, r * 3, 0.6, 30); fx.debris.world.push(x, y, z, r * 4, 12);
    fx.trauma(e.p, 0.9);
  },

  tuneHit(fx, e) {
    travel(fx, e, e.c || PALETTE.tune, e => {
      const { T, K, rand: R } = fx, c = e.c || PALETTE.tune, [x, y, z] = e.p, s = e.s, f = fx.flashK();
      const back = e.hasN ? e.n : e.hasDir ? e.d.map(v => -v) : UP;
      K.wave(D.PULSE, e.p, 1.3 * s, T.tuneHitS, { c, k: 0.6, bend: 0.09 });
      K.wave(D.RIPPLE, e.p, 1.0 * s, T.tuneHitS * 1.3, { c, k: 0.4, bend: 0.06, n: e.hasN || e.hasDir ? back : null });
      K.glow(x, y, z, 0.9 * s, 0.18, c, 2.5 * f, 1.4 * s);
      fx.light(e.p, c, 25 * f, 0.3, 6 * s);
      for (let i = 0, n = K.n(16, 5); i < n; i++) {
        const v = K.cone(e.hasDir ? e.d : back, 0.8), sp = R.range(3, 8) * Math.sqrt(s);
        const p = K.spark(x, y, z, v[0] * sp, v[1] * sp, v[2] * sp, R.range(0.2, 0.45), c, 0.018 * s, 3); tint(p, c, 3, c, 0.8); p.grav = 2; p.drag = 4;
      }
      for (let i = 0, n = K.n(4, 1); i < n; i++) { const v = K.cone(back, 1); const p = K.energy(x, y, z, 0.4 * s, 0.45, c, 0.8, 0.9 * s); vel(p, v[0] * 1.5, v[1] * 1.5, v[2] * 1.5); }
      const ev = { ...e, c: null, d: back, hasDir: true };
      dust(fx, ev, 5, { size: 0.35, speed: 2, a: 0.25, life: 1.1 });
      chips(fx, ev, 10, [0.25, 0.23, 0.2], 3.5);
      fx.auraHit?.(e.p, 1);
      fx.trauma(e.p, T.tuneHitTrauma * Math.min(1.5, s));
    });
  },

  tuneShieldHit(fx, e) {
    travel(fx, e, e.c || PALETTE.tune, e => {
      const { T, K, rand: R } = fx, c = e.c || mixc(PALETTE.tune, PALETTE.clash, 0.5), [x, y, z] = e.p, s = e.s, f = fx.flashK();
      const n = e.hasN ? e.n : e.hasDir ? e.d.map(v => -v) : norm([fx.camPos[0] - x, 0, fx.camPos[2] - z]);
      K.wave(D.MEMBRANE, e.p, 1.3 * s, T.shieldHitS, { n, c, k: 1.1, bend: 0.07 });
      K.wave(D.RIPPLE, e.p, 1.6 * s, T.shieldHitS, { n, c, k: 0.4, bend: 0.05, delay: 0.06 });
      K.ring(x, y, z, n, 0.1 * s, 1.2 * s, 0.45, c, 1.2 * f, 1, 0.06);
      K.glow(x, y, z, 0.7 * s, 0.2, c, 2.5 * f);
      fx.light(e.p, c, 25 * f, 0.3, 6);
      const [t, b] = basis(n);
      for (let i = 0, N = K.n(22, 6); i < N; i++) { // deflected sideways across the face of the shield
        const a = R() * 6.283, ca = Math.cos(a), sa = Math.sin(a), sp = R.range(3, 7), o = R.range(0.2, 1.5);
        const p = K.spark(x, y, z, (t[0] * ca + b[0] * sa) * sp + n[0] * o, (t[1] * ca + b[1] * sa) * sp + n[1] * o, (t[2] * ca + b[2] * sa) * sp + n[2] * o, R.range(0.2, 0.5), c, 0.016 * s, 3.5);
        tint(p, c, 3.5, c, 1); p.grav = 3; p.drag = 3;
      }
      fx.auraHit?.(e.p, 1.5);
      fx.trauma(e.p, 0.18 * s);
    });
  },

  // ------------------------------------------------------------ matter
  sparks(fx, e) {
    const c = e.c || PALETTE.spark;
    sparks(fx, e, 26, fx.T.sparkSpeedMs, c);
    fx.K.glow(e.p[0], e.p[1], e.p[2], 0.35 * e.s, 0.12, c, 3 * fx.flashK(0.3));
    fx.light(e.p, c, 8, 0.15, 4);
  },
  dust(fx, e) {
    if (!e.hasDir && !e.hasN && e.p[1] - e.floor < 0.3) fx.K.dustRing(e.p[0], e.floor, e.p[2], 0.15 * e.s, 10, { c: e.c || DUST, size: 0.45 * e.s, speed: 1.6 * e.s });
    else dust(fx, e, 9);
  },
  debris(fx, e) {
    const kind = MATTER[e.o.kind] ? e.o.kind : 'stone', d = e.hasDir ? e.d : e.n, sp = fx.T.debrisSpeedMs * Math.sqrt(e.s);
    fx.debris.spawn({ pos: e.p, count: e.o.count ?? 12, kind, size: MATTER[kind].size * e.s, vel: [d[0] * sp, d[1] * sp + 1, d[2] * sp], spread: 0.5 * e.s });
    dust(fx, e, 8, { c: e.c || MATTER[kind].dust, size: 0.6 });
    chips(fx, e, 20, MATTER[kind].dust.map(v => v * 0.6), 4);
  },
  rubble(fx, e) {
    const { rand: R } = fx, s = e.s, d = e.hasDir ? e.d : [0, 0.3, 0];
    const v = [d[0] * 2.5, d[1] * 2.5 + 0.5, d[2] * 2.5];
    fx.debris.spawn({ pos: e.p, count: 14, kind: e.o.kind || 'stone', size: 0.32 * s, vel: v, spread: 1.4 * s });
    fx.debris.spawn({ pos: e.p, count: 10, kind: 'brick', size: 0.23 * Math.min(1.5, s), vel: v, spread: 1.4 * s });
    for (let i = 0; i < 3; i++) dust(fx, { ...e, p: [e.p[0] + R.s(0.8 * s), e.p[1] + R() * 0.5 * s, e.p[2] + R.s(0.8 * s)] }, 5, { size: 1.0, speed: 1.4, a: 0.45, life: 3, spread: 1.5 });
    if (near(e)) fx.K.dustRing(e.p[0], e.floor, e.p[2], 0.8 * s, 14, { size: 0.8 * s, speed: 2.5 * s, a: 0.35, life: 2.8 });
    chips(fx, e, 40, [0.28, 0.26, 0.24], 3.5, 0.04);
    fx.trauma(e.p, 0.3 * s);
  },
  crumble(fx, e) {
    // masonry giving way over a second or so, sifting down before the heavier pieces follow
    const { K, rand: R } = fx, [x, y, z] = e.p, s = e.s, kind = MATTER[e.o.kind] ? e.o.kind : 'stone', c = e.c || MATTER[kind].dust;
    const [t] = basis(e.hasN ? e.n : [0, 0, 1]), out = e.hasN ? e.n : [0, 0, 0];
    for (let i = 0; i < 5; i++) fx.after(i * 0.22, () => {
      const o = R.s(0.9 * s), q = [x + t[0] * o + out[0] * 0.15, y + R.s(0.3 * s), z + t[2] * o + out[2] * 0.15];
      fx.debris.spawn({ pos: q, count: 3, kind, size: R.range(0.1, 0.24) * s, vel: [out[0] * 0.8, -0.5, out[2] * 0.8], spread: 0.4 * s });
      dust(fx, { ...e, p: q, d: [out[0] * 0.5, -1, out[2] * 0.5], hasDir: true }, 3, { c, size: 0.45, speed: 1.2, a: 0.35, life: 2.2 });
      for (let j = 0, n = K.n(10, 2); j < n; j++) {
        const p = K.chip(q[0] + R.s(0.3 * s), q[1], q[2] + R.s(0.3 * s), R.range(0.012, 0.035), 2, c.map(v => v * 0.6));
        vel(p, out[0] * 0.6 + R.s(0.3), -R(), out[2] * 0.6 + R.s(0.3)); p.floor = e.floor; p.t = -R() * 0.4;
      }
      for (let j = 0, n = K.n(3); j < n; j++) { const p = K.streak(q[0] + R.s(0.4 * s), q[1], q[2] + R.s(0.4 * s), 0, -2.5, 0, 0.08 * s, 0.35, Math.min(1.5, Math.sqrt(Math.max(0.2, y - e.floor) / 3)), c, 0.3); p.grav = 5; p.t = -R() * 0.3; }
    });
    fx.trauma(e.p, 0.15 * s);
  },
  riseDust(fx, e) {
    // the foot of something heavy grinding up out of the ground
    const { K, rand: R } = fx, [x, , z] = e.p, y = e.p[1] - e.floor < 2 ? Math.max(e.floor, Math.min(e.p[1], e.floor + 0.5)) : e.p[1], s = e.s, c = e.c || DUST;
    const w = e.o.size ? (Array.isArray(e.o.size) ? e.o.size : [e.o.size, e.o.size]) : null;
    const hx = w ? w[0] / 2 : 2.5 * s, hz = w ? (w[2] ?? w[1]) / 2 : 2.5 * s, big = clamp(Math.sqrt(Math.max(hx, hz) / 2.5), 0.5, 4);
    const per = 2 * (hx + hz);
    for (let i = 0, n = K.n(clamp(per * 1.6, 12, 60), 5); i < n; i++) {
      let u = R() * per * 2, px, pz, nx = 0, nz = 0;
      if (u < 2 * hx) { px = u - hx; pz = hz; nz = 1; } else if ((u -= 2 * hx) < 2 * hz) { px = hx; pz = u - hz; nx = 1; } else if ((u -= 2 * hz) < 2 * hx) { px = u - hx; pz = -hz; nz = -1; } else { u -= 2 * hx; px = -hx; pz = u - hz; nx = -1; }
      const sp = R.range(1, 3.5) * big;
      const p = K.puff(x + px, y + 0.4 * big, z + pz, R.range(1.2, 2.2) * big, R.range(2.5, 4.5), c, 0.4, 2.8);
      vel(p, nx * sp + R.s(0.5), R.range(0.5, 2.5) * big, nz * sp + R.s(0.5)); p.drag = 1.2; p.t = -R() * 0.8; p.fin = 0.15; p.wind = 0.4;
      if (i % 2 === 0) { const q = K.chip(x + px, y + 0.1, z + pz, R.range(0.03, 0.08) * big, 1.8); vel(q, nx * sp, R.range(2, 5), nz * sp); q.floor = y; q.t = -R() * 0.6; }
    }
    fx.trauma(e.p, 0.2 * big);
  },
  splinters(fx, e) {
    const { K, rand: R } = fx, d = e.hasDir ? e.d : e.n, [x, y, z] = e.p, s = e.s;
    fx.debris.spawn({ pos: e.p, count: e.o.count ?? 9, kind: 'wood', size: 0.35 * s, vel: [d[0] * 4, d[1] * 4 + 1, d[2] * 4], spread: 0.4 * s });
    for (let i = 0, n = K.n(30, 6); i < n; i++) {
      const v = K.cone(d, 0.8), sp = R.range(2, 7);
      const p = fx.P.spawn(S.FLAKE, x, y, z, R.range(0.8, 1.5), R.range(0.03, 0.07) * Math.sqrt(s)); tint(p, e.c || [0.55, 0.4, 0.25], R.range(0.6, 1.2));
      p.aspect = 0.3; vel(p, v[0] * sp, v[1] * sp + 1, v[2] * sp); p.grav = 9.8; p.drag = 1; p.spin = R.s(15); p.floor = e.floor; p.bounce = 0.2; p.fin = 0;
    }
    dust(fx, e, 5, { c: MATTER.wood.dust, size: 0.4, a: 0.3 });
  },
  glassShatter(fx, e) {
    const { K } = fx, d = e.hasDir ? e.d : e.n, [x, y, z] = e.p, s = e.s;
    fx.debris.spawn({ pos: e.p, count: e.o.count ?? 22, kind: 'glass', size: 0.12 * s, vel: [d[0] * 3.5, d[1] * 3.5 + 0.8, d[2] * 3.5], spread: 0.7 * s });
    glassBits(fx, e.p, d, s, e.floor, 50, e.c);
    K.glow(x, y, z, 0.8 * s, 0.12, [0.8, 0.9, 1], 1.2 * fx.flashK(0.3));
  },
  glassDust(fx, e) {
    // a pane letting go all at once and pouring down as glittering powder
    const s = e.s; let n = e.hasN ? e.n : e.hasDir ? [-e.d[0], 0, -e.d[2]] : [fx.camPos[0] - e.p[0], 0, fx.camPos[2] - e.p[2]];
    n = norm([n[0], 0, n[2]], [0, 0, 1]);
    const sz = e.o.size, w = Array.isArray(sz) ? sz[0] : (sz || 1.6) * (sz ? 1 : s), h = Array.isArray(sz) ? sz[1] : (sz ? sz : 1.6 * s);
    fx.glassCurtain(e.p, [n[2], 0, -n[0]], UP, w, h, e.hasDir ? e.d : [0, 0, 0], e.c);
  },
  impact(fx, e) {
    const { T, K } = fx, [x, y, z] = e.p, s = e.s, kind = e.o.kind;
    const d = e.hasN ? (e.hasDir ? reflect(e.d, e.n) : e.n) : e.hasDir ? e.d : UP;
    const ev = { ...e, d, hasDir: true };
    if (kind === 'metal') sparks(fx, ev, 16, 6);
    else if (kind === 'glass') glassBits(fx, e.p, d, 0.4 * s, e.floor, 14);
    else if (kind === 'flesh' || kind === 'body') { dust(fx, ev, 3, { size: 0.18, speed: 1.2, a: 0.18, life: 0.5, c: e.c || [0.5, 0.48, 0.45] }); }
    else {
      const c = e.c || (MATTER[kind]?.dust ?? DUST);
      dust(fx, ev, 5, { c, size: 0.22, speed: 2.2, a: 0.4, life: 0.9, spread: 0.6 });
      chips(fx, ev, 10, c.map(v => v * 0.55), 3.5, 0.018);
      if (!kind || kind === 'stone') sparks(fx, ev, 4, 4);
    }
    const g = K.glow(x, y, z, 0.3 * s, 0.08, [1, 0.85, 0.65], 1.5 * fx.flashK(0.2)); g.s1 = 0.45 * s;
    if (e.hasN && kind !== 'flesh' && kind !== 'body' && kind !== 'glass') fx.decal(s > 1.5 ? 'crack' : 'scuff', e.p, e.n, 0.25 * s);
    fx.trauma(e.p, T.impactTrauma * s);
  },

  // ------------------------------------------------------------ water and air
  splash(fx, e) { fx.splashAt(e.p[0], e.p[1], e.p[2], e.s, e.hasDir ? e.d : null, e.c); },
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
    for (let i = 0, n = K.n(14, 4); i < n; i++) {
      const v = K.cone(d, 0.35), sp = R.range(2, 5) * s;
      const p = K.puff(x, y, z, 0.25 * s, R.range(1.2, 2.2), e.c || STEAM, 0.4, 5);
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
    const { T, K, rand: R, P } = fx, [x, y, z] = e.p, d = e.hasDir ? e.d : e.to ? norm([e.to[0] - x, e.to[1] - y, e.to[2] - z]) : [0, 0, 1], s = e.s, f = fx.flashK(0.5);
    const c = e.c || [1, 0.85, 0.65], L = T.muzzleS, sz = T.muzzleSizeM * s;
    const st = P.spawn(S.STAR, x + d[0] * 0.04, y + d[1] * 0.04, z + d[2] * 0.04, L, sz, sz * 1.2); tint(st, c, 3 * f); st.fin = 0; st.fout = 0.6;
    const fl = P.spawn(S.FLAME, x + d[0] * sz * 0.55, y + d[1] * sz * 0.55, z + d[2] * sz * 0.55, L, sz * 1.5, sz * 1.7);
    fl.mode = O.AXIS; fl.ax = d[0]; fl.ay = d[1]; fl.az = d[2]; fl.aspect = 0.5; fl.frame = R() * 32; fl.seed = 0.2; tint(fl, c, 3.5 * f); fl.fin = 0; fl.fout = 0.6;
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
      const p = K.mote(x + R.s(0.2 * e.s), y + R.s(0.2 * e.s), z + R.s(0.2 * e.s), R.range(0.015, 0.035), R.range(1.2, 3), e.c || [1, 0.45, 0.1], 5);
      tint(p, e.c || [1, 0.5, 0.12], 5, [0.8, 0.12, 0.02], 1.5);
      vel(p, v[0] * sp, v[1] * sp + 0.8, v[2] * sp); p.drag = 1.4; p.grav = -0.3; p.turb = 3; p.flick = 0.8; p.fin = 0.02; p.wind = 0.8;
    }
  },

  // ------------------------------------------------------------ mind
  flash(fx, e) {
    // a press photographer's bulb, or any hard white pop
    const { T, K } = fx, [x, y, z] = e.p, c = e.c || [0.92, 0.96, 1], f = fx.flashK(), s = e.s;
    K.glow(x, y, z, 1.2 * s, T.flashS * 0.5, c, 8 * f, 1.6 * s);
    K.halo(x, y, z, 5 * s, T.flashS, c, 0.8 * f);
    const g = K.glint(x, y, z, 1.6 * s, T.flashS * 0.5, c, 3 * f); g.fin = 0; g.rot = 0.3;
    fx.light(e.p, c, 150 * f, T.flashS * 0.6, 14 * s);
    const p = K.puff(x, y, z, 0.15 * s, 1.6, STEAM, 0.15, 4); vel(p, 0, 0.4, 0); p.frame = 6; p.t = -0.05;
  },
  memoryFlash(fx, e) {
    // warm overexposed light blooming outward, carrying drifting specks like dust in a projector beam
    const { T, K, rand: R } = fx, [x, y, z] = e.p, c = e.c || PALETTE.memory, f = fx.flashK(), s = e.s, L = T.memoryFlashS;
    const h = K.halo(x, y, z, 2 * s, L, c, 0.9 * f); h.s1 = 7 * s; h.fin = 0.15; h.grow = 1;
    const g = K.glow(x, y, z, 1.5 * s, L * 0.5, mixc(c, [1, 1, 1], 0.5), 2.5 * f, 3 * s); g.fin = 0.1;
    K.wave(D.SWELL, e.p, 2.5 * s, L, { c, k: 0.8, bend: 0.05, r1: 4 * s, fin: 0.2 });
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
    const w = K.wave(D.SPIRAL, at, 0.45 * s, L, { c, k: 1.0, bend: 0.07, n: e.hasN ? e.n : null, r1: 0.25 * s, fin: 0.25 }); if (w) w.pull = 0.3;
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
    const { rand: R } = fx, c = e.c || PALETTE.arc, to = e.to || [e.p[0] + e.d[0] * 2 * e.s, e.p[1] + e.d[1] * 2 * e.s, e.p[2] + e.d[2] * 2 * e.s], f = fx.flashK(0.5);
    for (let i = 0; i < 3; i++) fx.Rb.arc(R, e.p, to, { c, k: 4 * f, w: 0.07 * e.s, life: 0.12, delay: i * 0.07, forks: 2 });
    fx.K.glow(...e.p, 0.5 * e.s, 0.25, c, 3 * f); fx.K.glow(...to, 0.6 * e.s, 0.25, c, 3 * f);
    fx.light(to, c, 30 * f, 0.25, 8);
    sparks(fx, { ...e, p: to, floor: fx.groundAt(to[0], to[2], to[1]) }, 10, 4);
  },
  grit(fx, e) { fx.K.grit(e.p[0], e.hasN ? e.p[1] : Math.max(e.floor, e.p[1] - e.floor < 1 ? e.floor : e.p[1]), e.p[2], 1.2 * e.s, 40, { n: e.hasN ? e.n : null, c: e.c || undefined }); },
  tuneFail(fx, e) {
    // the will slips: a ripple that stutters and collapses inward
    const { K, rand: R } = fx, c = e.c || [0.8, 0.5, 0.4], [x, y, z] = e.p;
    for (let i = 0; i < 3; i++) K.wave(D.PULSE, [x + R.s(0.1), y + R.s(0.1), z + R.s(0.1)], 0.9 * e.s, 0.25, { c, k: 0.4, bend: 0.06, delay: i * 0.09, r1: 0.4 * e.s });
    for (let i = 0, n = K.n(14, 4); i < n; i++) { const b = R.ball(), m = K.mote(x + b[0] * 0.4, y + b[1] * 0.4, z + b[2] * 0.4, 0.03, 0.7, c, 1.5); vel(m, b[0] * 0.5, 0, b[2] * 0.5); m.grav = 6; }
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
    else { const q = fx.P.spawn(S.FLAKE, x, y, z, R.range(0.8, 1.6), R.range(0.012, 0.03)); tint(q, col, 1.6); q.emit = 0.35; vel(q, v[0] * sp, v[1] * sp + 1, v[2] * sp); q.grav = 9.8; q.drag = 0.4; q.floor = floor + 0.003; q.bounce = 0.25; q.fin = 0; q.fout = 0.3; q.spin = R.s(10); }
  }
}
