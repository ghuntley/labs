// Building blocks shared by bursts, emitters, beams and auras.
import { S, O, M, tint, vel } from './particles.js';
import { D } from './distort.js';
import { basis, norm } from './util.js';

export const DUST = [0.55, 0.5, 0.44], SMOKE = [0.36, 0.35, 0.34], SOOT = [0.12, 0.115, 0.11], STEAM = [0.9, 0.92, 0.94], WATER = [0.8, 0.88, 0.92];

export function kit(fx) {
  const { P, rand: R } = fx;
  const K = {
    // count scaled by quality, never dropping a visible effect to nothing
    share: 1,
    n: (x, min = 1) => Math.max(min, R.n(x * fx.pk * K.share * (P.room < 0.15 ? 0.4 : 1))),

    // direction in a cone of half angle `spread` (0..1 ~ 0..90deg) about d
    cone(d, spread, out = [0, 0, 0]) {
      R.ball(out);
      out[0] = d[0] + out[0] * spread; out[1] = d[1] + out[1] * spread; out[2] = d[2] + out[2] * spread;
      return norm(out, d);
    },

    puff(x, y, z, size, life, c = DUST, a = 0.4, grow = 2.2) {
      const p = P.spawn(S.SMOKE, x, y, z, life, size, size * grow);
      tint(p, c); p.a = a; p.drag = 2.5; p.grow = 1; p.spin = R.s(0.5); p.fin = 0.08; p.fout = 0.7; p.erode = 0.0; p.erode1 = 0.5; p.play = 0.7;
      return p;
    },
    glow(x, y, z, size, life, c, k = 2, size1 = size) {
      const p = P.spawn(S.GLOW, x, y, z, life, size, size1); tint(p, c, k); p.fin = 0; p.fout = 1; p.erode = p.erode1 = 0.5; return p;
    },
    halo(x, y, z, size, life, c, k = 0.5) { const p = P.spawn(S.HALO, x, y, z, life, size, size * 1.2); tint(p, c, k); p.fin = 0.05; p.fout = 0.95; return p; },
    spark(x, y, z, vx, vy, vz, life = 0.5, c = [1, 0.6, 0.22], size = 0.018, k = 6) {
      const p = P.spawn(S.SPARK, x, y, z, life, size, size * 0.5); vel(p, vx, vy, vz);
      tint(p, c, k, [c[0], c[1] * 0.45, c[2] * 0.3], k * 0.4); p.grav = 9.8; p.drag = 1.2; p.aspect = 0.035; p.fout = 0.5; return p;
    },
    mote(x, y, z, size, life, c, k = 2) {
      const p = P.spawn(S.GLOW, x, y, z, life, size, size * 0.6); tint(p, c, k); p.fin = 0.2; p.fout = 0.5; p.erode = p.erode1 = 1; p.flick = 0.5; return p;
    },
    chip(x, y, z, size, life, c = [0.2, 0.18, 0.16]) {
      const p = P.spawn(S.CHIP, x, y, z, life, size); tint(p, c, R.range(0.6, 1.3)); p.grav = 9.8; p.spin = R.s(12); p.fin = 0; p.fout = 0.25; p.bounce = 0.3; return p;
    },
    drop(x, y, z, vx, vy, vz, size = 0.02, life = 1, floor = -1e9) {
      const p = P.spawn(S.DROP, x, y, z, life, size); vel(p, vx, vy, vz); tint(p, WATER); p.a = 0.75; p.grav = 9.8; p.drag = 0.3;
      p.mode = O.STRETCH; p.aspect = 0.025; p.fin = 0; p.fout = 0.2; p.floor = floor; return p;
    },
    glint(x, y, z, size, life, c = [0.9, 0.97, 1], k = 3) {
      const p = P.spawn(S.GLINT, x, y, z, life, size, size * 0.3); tint(p, c, k); p.fin = 0.3; p.fout = 0.7; p.rot = R.s(0.4); return p;
    },
    energy(x, y, z, size, life, c, k = 1.5, size1 = size * 1.5) {
      const p = P.spawn(S.ENERGY, x, y, z, life, size, size1); tint(p, c, k); p.fin = 0.15; p.fout = 0.7; p.spin = R.s(2); p.erode1 = 0.6; p.drag = 2; return p;
    },
    rays(x, y, z, size, life, c, k = 1, size1 = size * 1.6) {
      const p = P.spawn(S.RAYS, x, y, z, life, size, size1); tint(p, c, k); p.fin = 0.05; p.fout = 0.8; p.grow = 1; p.spin = R.s(0.6); return p;
    },
    fireball(x, y, z, size, life, k = 1, size1 = size * 2) {
      const p = P.spawn(S.FIREBALL, x, y, z, life, size, size1); tint(p, [1, 1, 1], k); p.fin = 0.04; p.fout = 0.5; p.grow = 1; p.erode1 = 1; p.spin = R.s(1.5); p.drag = 3; return p;
    },
    ring(x, y, z, n, r0, r1, life, c, k = 1, emit = 1, width = 0.1) {
      const p = P.spawn(S.RING, x, y, z, life, r0 * 2.5, r1 * 2.5); p.mode = O.PLANE; p.ax = n[0]; p.ay = n[1]; p.az = n[2];
      tint(p, c, k); p.emit = emit; p.grow = 1; p.fin = 0.05; p.fout = 0.9; p.erode = width; p.erode1 = width * 1.5; return p;
    },
    flame(x, y, z, size, life, k = 1) {
      const p = P.spawn(S.FLAME, x, y, z, life, size, size * 0.8); p.mode = O.AXIS; p.aspect = 0.6; p.frame = R() * 32; p.fps = R.range(24, 34);
      tint(p, [1, 1, 1], k, [1, 0.55, 0.35], k * 0.6); p.fin = 0.2; p.fout = 0.5; p.erode1 = 0.6; return p;
    },
    streak(x, y, z, vx, vy, vz, w, len, life, c, a = 0.5) {
      const p = P.spawn(S.STREAK, x, y, z, life, w); vel(p, vx, vy, vz); p.mode = O.STRETCH; p.aspect = len; tint(p, c); p.a = a; p.fin = 0.1; p.fout = 0.5; return p;
    },

    // grit shaken loose and drawn upward, hanging for a moment before it drops
    grit(x, y, z, radius, count, { rise = fx.T.gritRiseM, hang = fx.T.gritHangS, c = [0.42, 0.39, 0.35], size = 0.03, n = null, swirl = 0 } = {}) {
      if (!fx.T.on.grit || !(y > -1e5)) return;
      if (!n) { const w = fx.waterAt(x, z); if (w && Math.abs(w.y - y) < 0.6) return; }
      const N = K.n(count, 2), [t, b] = n ? basis(n) : [[1, 0, 0], [0, 0, 1]], up = n || [0, 1, 0];
      for (let i = 0; i < N; i++) {
        const a = R() * 6.283, r = radius * Math.sqrt(R()), ca = Math.cos(a) * r, sa = Math.sin(a) * r;
        const px = x + t[0] * ca + b[0] * sa, py = y + t[1] * ca + b[1] * sa, pz = z + t[2] * ca + b[2] * sa;
        const h = hang * R.range(0.6, 1.3), p = K.chip(px, py + 0.01, pz, size * R.range(0.5, 1.6), h + 1.2, c);
        const v = rise * 3 * R.range(0.3, 1.2);
        p.motion = M.HANG; p.m0 = h; p.m1 = 0.08; p.t = -R() * 0.25 * (r / radius + 0.2);
        vel(p, up[0] * v - Math.sin(a) * swirl, up[1] * v, up[2] * v + Math.cos(a) * swirl);
        p.spin = R.s(3); if (!n) p.floor = y;
      }
    },

    // dust rolling outward along the ground
    dustRing(x, y, z, radius, count, { c = DUST, a = 0.35, size = 0.6, life = 1.8, speed = 3 } = {}) {
      if (!(y > -1e5)) return;
      const w = fx.waterAt(x, z); if (w && Math.abs(w.y - y) < 0.6) { c = [0.85, 0.9, 0.92]; a *= 0.8; }
      const N = K.n(count, 3);
      for (let i = 0; i < N; i++) {
        const an = ((i + R()) / N) * 6.283, ca = Math.cos(an), sa = Math.sin(an), s = speed * R.range(0.5, 1.3), rr = radius * R.range(0.6, 1.3);
        const p = K.puff(x + ca * rr, y + size * R.range(0.2, 0.5), z + sa * rr, size * R.range(0.6, 1.4), life * R.range(0.7, 1.3), c, a * R.range(0.6, 1.1), 2.8);
        p.t = -R() * 0.08;
        vel(p, ca * s, R.range(0.1, 0.6), sa * s); p.drag = 2.2; p.frame = 3 + R.int(5); p.erode = 0.2; p.aspect = 1.3; p.rot = R.s(0.4); p.spin *= 0.3; p.a *= 0.8;
      }
    },

    wave(kind, p, r, life, o) { return fx.T.on.distortion || o?.c ? fx.Dz.add(kind, p, r, life, fx.T.on.shimmer ? o : { ...o, c: null }) : null; },
  };
  return K;
}
export { S, O, M, D, tint, vel };
