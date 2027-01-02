// How matter answers will: dust that trembles and lifts, grit drawn along a current of pressure,
// loose pieces held in the air, ground that splits.
import { S, M, tint, vel, DUST } from './recipes.js';
import { F } from './fields.js';
import { clamp, basis, norm } from './util.js';

// What the ground underfoot gives up.
const GROUNDS = {
  stone: { kind: 'stone', dust: DUST, chip: [0.3, 0.28, 0.26], cracks: true },
  wood: { kind: 'wood', dust: [0.5, 0.43, 0.35], chip: [0.32, 0.24, 0.16], cracks: true },
  metal: { kind: 'metal', dust: [0.4, 0.4, 0.4], chip: [0.25, 0.25, 0.26], cracks: false },
  sand: { kind: null, dust: [0.62, 0.52, 0.38], chip: [0.42, 0.33, 0.22], cracks: false },
  alien: { kind: 'stone', dust: [0.42, 0.5, 0.54], chip: [0.2, 0.24, 0.27], cracks: true, tint: 0x5a6a78 },
  none: { kind: null, dust: DUST, chip: [0.3, 0.3, 0.3], cracks: false, empty: true },
};
export function groundOf(set, surface) {
  if (set === 'shore') return GROUNDS.sand;
  if (set === 'orbit') return GROUNDS.none;
  if (set === 'chamber' || set === 'works') return GROUNDS.alien;
  if (/wood/i.test(surface || '')) return GROUNDS.wood;
  if (/metal/i.test(surface || '')) return GROUNDS.metal;
  return GROUNDS.stone;
}

// Size on screen: metres that cover about `px` pixels of a 720 line frame at p.
export const pxAt = (fx, p, px = 1) => (Math.hypot(p[0] - fx.camPos[0], p[1] - fx.camPos[1], p[2] - fx.camPos[2]) * fx.tanFov * 2 / 720) * px;

export function will(fx) {
  const { P, K, rand: R, T } = fx;
  const W = {
    ground: GROUNDS.stone,

    // A speck of dust hanging in disturbed air. It is lit by the scene and carries a trace of the will's own light.
    mote(x, y, z, size, life, c, k = 0.25) {
      const p = P.spawn(S.SPECK, x, y, z, life, size, size);
      tint(p, c ? [0.6 + c[0] * 0.3, 0.58 + c[1] * 0.3, 0.55 + c[2] * 0.3] : [0.7, 0.68, 0.64]);
      p.emit = c && T.on.shimmer ? k : 0; p.fin = 0.25; p.fout = 0.4; p.flick = 0.35; p.a = 0.8;
      return p;
    },

    // A thread of dust drawn out along its motion.
    thread(x, y, z, vx, vy, vz, w, len, life, c = W.ground.dust, a = 0.2) {
      const p = K.streak(x, y, z, vx, vy, vz, w, len, life, c, a);
      p.fin = 0.25; p.fout = 0.6; return p;
    },

    // A ribbon of blown sand or dust, for where light alone would be lost against a bright sky.
    drift(x, y, z, vx, vy, vz, size, life, a = 0.3) {
      const p = K.puff(x, y, z, size, life, W.ground.dust, a, 1.8);
      vel(p, vx, vy, vz); p.drag = 0.6; p.frame = 5 + R.int(3); p.erode = 0.3; p.erode1 = 0.8; p.fin = 0.3; p.fout = 0.6;
      return p;
    },

    // Vapour of compressed air, lit from within. Used sparingly, where two wills grind.
    vapour(x, y, z, size, life, c, k = 0.5, size1 = size * 1.6) {
      const p = P.spawn(S.VAPOUR, x, y, z, life, size, size1);
      tint(p, c, T.on.shimmer ? k : 0); p.fin = 0.2; p.fout = 0.7; p.spin = R.s(0.8); p.erode = 0.1; p.erode1 = 0.7; p.drag = 2.5; p.grow = 1;
      return p;
    },

    // Dust shaken up off a floor or out of a wall, hanging and trembling.
    stir(x, y, z, radius, count, { n = null, rise = 0.6, hang = 1.4, size = 0.02, c = null, k = 0.2, pull = null } = {}) {
      if (!T.on.grit || !(y > -1e5) || W.ground.empty) return;
      if (!n) { const w = fx.waterAt(x, z); if (w && Math.abs(w.y - y) < 0.6) return; }
      const up = n || [0, 1, 0], [t, b] = n ? basis(n) : [[1, 0, 0], [0, 0, 1]], G = W.ground;
      for (let i = 0, N = K.n(count, 1); i < N; i++) {
        const a = R() * 6.283, r = radius * Math.sqrt(R()), ca = Math.cos(a) * r, sa = Math.sin(a) * r;
        const px = x + t[0] * ca + b[0] * sa, py = y + t[1] * ca + b[1] * sa, pz = z + t[2] * ca + b[2] * sa;
        const h = hang * R.range(0.6, 1.4), v = rise * 3 * R.range(0.2, 1.2);
        let p;
        if (i % 3 === 0) { p = K.chip(px, py + 0.01, pz, size * R.range(0.6, 1.8), h + 1.3, G.chip); p.spin = R.s(4); if (!n) p.floor = y; }
        else p = W.mote(px, py + 0.01, pz, size * R.range(0.5, 1.2), h + 0.6, c, k);
        p.motion = M.HANG; p.m0 = h; p.m1 = 0.1 + size * 4; p.t = -R() * 0.3;
        vel(p, up[0] * v + (pull ? pull[0] : 0), up[1] * v + (pull ? pull[1] : 0), up[2] * v + (pull ? pull[2] : 0));
        if (p.shape === S.SPECK) { p.grav = 1.5; p.drag = 1; }
      }
    },

    // A low breath of dust creeping over the ground.
    creep(x, y, z, dx, dz, size, speed, a = 0.14, life = 1.8, c = W.ground.dust) {
      if (W.ground.empty || !(y > -1e5)) return null;
      const p = K.puff(x, y + size * 0.25, z, size * R.range(0.7, 1.2), life * R.range(0.7, 1.3), c, a * R.range(0.6, 1.2), 2.6);
      vel(p, dx * speed, R.range(0.05, 0.3) * size, dz * speed); p.drag = 1.8; p.frame = 4 + R.int(4); p.erode = 0.25; p.erode1 = 0.8;
      p.aspect = 1.6; p.rot = R.s(0.25); p.spin *= 0.2; p.fin = 0.2;
      return p;
    },

    // Surfaces around p strain and ripple.
    strain(p, r, c, k, a, age, seed, bend = 0.05) {
      return fx.F.sprite(F.STRAIN, p, r, { c, k, a, age, seed, bend, scale: clamp(r * 1.1, 0.5, 30) });
    },
    wave(p, r, life, c, k, o = {}) {
      return fx.F.add(F.WAVE, p, r, { c, k, life, bend: 0.06, scale: clamp(r * 0.8, 0.5, 40), ...o });
    },

    // The floor splits. Returns the field, or null where the ground does not crack.
    crack(p, r, { c = null, hot = 0, open = 0.5, life = 16, held = false, n = null, along = null, aspect = 1 } = {}) {
      if (!W.ground.cracks || !(p[1] > -1e5)) return null;
      if (!n) { const w = fx.waterAt(p[0], p[2]); if (w && w.y > p[1] - 0.3) return null; }
      return fx.F.add(F.CRACK, p, r, { c, k: 1, q1: T.on.shimmer ? hot : 0, open, life, held, n, along, aspect, fin: 0.05, fout: 0.25, phase: 0 });
    },

    // Loose pieces torn up and held trembling in the air about a point.
    // Returns a handle; move it with `at`, let go with `drop`.
    hold(n, size, kind = W.ground.kind) {
      const H = { list: [], kind, size, n: kind && T.on.grit ? Math.round(n * clamp(fx.debris.budget / 60, 0.25, 1.3)) : 0 };
      H.add = (from, off, s = 1) => {
        if (H.list.length >= H.n) return null;
        const b = fx.debris.lift(kind, from, size * s * (0.35 + R() ** 2 * 1.1), W.ground.tint);
        if (!b) return null;
        H.list.push({ b, u: b.user, off, ph: R() * 100, lag: R.range(1.5, 4), spin: R.range(0.3, 1.5) });
        return b;
      };
      // `at` is the anchor; `frame` optionally maps offsets [x, y, z] into the world
      H.step = (at, dt, t, shake = 1, frame = null, floor = -1e9) => {
        for (let i = H.list.length - 1; i >= 0; i--) {
          const h = H.list[i], b = h.b;
          if (!b.on || b.user !== h.u || !b.lift) { H.list.splice(i, 1); continue; }
          let ox = h.off[0], oy = h.off[1], oz = h.off[2];
          if (frame) [ox, oy, oz] = frame(h.off);
          const j = size * 0.12 * shake, dr = size * 1.5;
          let tx = at[0] + ox + Math.sin(t * 0.7 + h.ph) * dr, ty = at[1] + oy + Math.sin(t * 0.9 + h.ph * 2) * dr, tz = at[2] + oz + Math.cos(t * 0.6 + h.ph) * dr;
          if (ty < floor + b.rad) ty = floor + b.rad * 1.5;
          const g = h.lag;
          b.vx += ((tx - b.x) * g * 2 - b.vx * 2.5) * dt + Math.sin(t * 53 + h.ph) * j * 30 * dt;
          b.vy += ((ty - b.y) * g * 2 - b.vy * 2.5) * dt + Math.sin(t * 47 + h.ph * 3) * j * 30 * dt;
          b.vz += ((tz - b.z) * g * 2 - b.vz * 2.5) * dt + Math.sin(t * 59 + h.ph * 5) * j * 30 * dt;
        }
      };
      H.drop = (from = null, speed = 0) => {
        for (const h of H.list) {
          const b = h.b; if (!b.on || b.user !== h.u) continue;
          fx.debris.letGo(b);
          if (from && speed) { const d = norm([b.x - from[0], b.y - from[1] + 0.3, b.z - from[2]]); const s = speed * R.range(0.5, 1.3); b.vx += d[0] * s; b.vy += d[1] * s; b.vz += d[2] * s; }
        }
        H.list.length = 0;
      };
      return H;
    },
  };
  return W;
}
export { F };
