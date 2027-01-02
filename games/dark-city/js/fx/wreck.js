// Destruction: the dust, chips and marks that go with breaking, towers coming down,
// buildings grinding up, and the set pieces of particular scenes.
import { S, M, tint, vel, DUST } from './recipes.js';
import { F } from './fields.js';
import { MATTER } from './tuning.js';
import { clamp, norm, mixc } from './util.js';
import { pxAt } from './will.js';
import { glassBits } from './bursts.js';

const CHIP = { brick: [0.36, 0.17, 0.12], stone: [0.32, 0.3, 0.28], wood: [0.4, 0.29, 0.18], metal: [0.2, 0.2, 0.2], glass: [0.6, 0.7, 0.7] };
const PALE = [0.6, 0.57, 0.52];

export function wreck(fx) {
  const { K, P, rand: R, T } = fx;
  const X = {
    dustOf: kind => mixc(MATTER[kind]?.dust || DUST, PALE, kind === 'brick' ? 0.45 : 0.3),

    // Fine chips of every size, most of them small. Some stay where they land.
    chips(p, d, count, speed, { kind = 'stone', size = 0.02, spread = 0.9, floor = -1e9, box = 0.1, delay = 0, c = null } = {}) {
      const px = pxAt(fx, p, 1.2), cc = c || CHIP[kind] || CHIP.stone, keep = fx.level >= 2;
      for (let i = 0, n = K.n(count, 3); i < n; i++) {
        const v = d ? K.cone(d, spread) : R.ball(), s = speed * R.range(0.25, 1.3), g = Math.max(px, size * (0.35 + R() ** 3 * 2.2));
        const q = K.chip(p[0] + R.s(box), p[1] + R.s(box), p[2] + R.s(box), g, keep && i % 4 === 0 ? R.range(6, 12) : R.range(1, 2.2), i % 5 ? cc : PALE.map(x => x * 0.6));
        vel(q, v[0] * s, v[1] * s + speed * 0.25, v[2] * s); q.floor = floor + g * 0.3; q.drag = 0.4; q.t = -R() * delay; q.fout = 0.15;
      }
    },

    // Dense billows thrown out at the moment of breaking.
    billow(p, d, count, size, { c = DUST, speed = 2, a = 0.4, life = 3, box = size * 0.4, delay = 0.15, spread = 1.2 } = {}) {
      for (let i = 0, n = K.n(count, 2); i < n; i++) {
        const v = d ? K.cone(d, spread) : R.ball(), s = speed * R.range(0.4, 1.3);
        const q = K.puff(p[0] + R.s(box), p[1] + R.s(box), p[2] + R.s(box), size * R.range(0.6, 1.2), life * R.range(0.7, 1.3), c, a * R.range(0.7, 1.1), R.range(2.2, 3.2));
        vel(q, v[0] * s, v[1] * s + 0.2, v[2] * s); q.drag = 2.2; q.seq = i % 3 === 2 ? 1 : 0; q.play = 1; q.wind = 0.4; q.t = -R() * delay; q.erode = 0; q.erode1 = 0.45; q.spin = R.s(0.25); q.grav = -0.05;
      }
    },

    // Fine dust that hangs and drifts long after.
    linger(p, radius, count, { c = DUST, a = 0.12, life = T.dustLingerS, size = radius } = {}) {
      if (fx.level === 0) return;
      for (let i = 0, n = K.n(count, 1); i < n; i++) {
        const q = K.puff(p[0] + R.s(radius), p[1] + R.s(radius * 0.4), p[2] + R.s(radius), size * R.range(0.8, 1.4), life * R.range(0.7, 1.2), c, a, 1.8);
        q.seq = 2 + (i & 1); q.play = 1; q.grow = 0; vel(q, R.s(0.3), R.range(0, 0.15), R.s(0.3)); q.drag = 0.5; q.wind = 0.5; q.turb = 0.15; q.fin = 0.25; q.fout = 0.6; q.t = -R.range(0.2, 0.8); q.spin = R.s(0.08); q.erode1 = 0.4;
      }
      // motes turning in the light
      const g = Math.max(0.012, pxAt(fx, p, 1.3));
      for (let i = 0, n = K.n(count * 5, 2); i < n; i++) {
        const m = fx.W.mote(p[0] + R.s(radius), p[1] + R.s(radius * 0.6), p[2] + R.s(radius), g * R.range(0.6, 1.4), life * R.range(0.5, 1), null);
        vel(m, R.s(0.2), -R.range(0.02, 0.12), R.s(0.2)); m.turb = 0.3; m.wind = 0.4; m.t = -R() * 1; m.a = 0.6;
      }
    },

    // Jets of dust driven out ahead of the heavier pieces, each trailing behind a clod.
    jets(p, d, count, speed, size, { c = DUST, spread = 0.7 } = {}) {
      if (fx.level === 0) return;
      for (let i = 0, n = K.n(count, 1); i < n; i++) {
        const v = d ? K.cone(d, spread) : norm(R.ball()), s = speed * R.range(0.6, 1.2);
        const q = K.streak(p[0], p[1], p[2], v[0] * s, v[1] * s, v[2] * s, size * R.range(0.15, 0.3), 0.12, R.range(0.5, 0.9), c, 0.35);
        q.s1 = q.s0 * 2.5; q.drag = 2.5; q.grav = 4; q.fin = 0.05; q.fout = 0.7;
      }
    },

    // A stream of powder pouring from an edge.
    pour(p, width, along, dur, { c = DUST, floor = p[1] - 5, size = 0.1, rate = 20 } = {}) {
      const fall = Math.min(2.2, Math.sqrt((2 * Math.max(0.3, p[1] - floor)) / 6));
      for (let i = 0, n = K.n(rate * dur, 2); i < n; i++) {
        const o = R.s(width / 2), x = p[0] + along[0] * o, z = p[2] + along[2] * o;
        const q = K.streak(x, p[1], z, R.s(0.1), -R.range(0.5, 1.5), R.s(0.1), size * R.range(0.6, 1.5), 0.15, fall * R.range(0.6, 1), c, R.range(0.1, 0.25));
        q.grav = 6; q.drag = 0.6; q.t = -R() * dur; q.s1 = q.s0 * 2; q.fin = 0.1; q.fout = 0.7;
      }
    },

    // Dust settled on the floor, or soot. Merges with a mark already there.
    mark(p, r, { c = DUST, dark = 0.25, light = 0.35, life = T.markLingerS, n = null, delay = 0.6 } = {}) {
      if (fx.level === 0 || !(p[1] > -1e5) || fx.W.ground.empty) return;
      if (!n) { const w = fx.waterAt(p[0], p[2]); if (w && w.y > p[1] - 0.05) return; }
      for (const f of fx.F.live) if (f.kind === F.STAIN && Math.hypot(f.x - p[0], f.y - p[1], f.z - p[2]) < f.r * 0.7) { if (f.t > 0) f.t = Math.min(f.t, f.fin); return f; }
      return fx.F.add(F.STAIN, p, r, { c, k: 1, q1: dark, q2: light, life, n, delay, fin: 1.5, fout: 0.3, depth: Math.min(0.6, r * 0.3) });
    },

    // Everything that goes with a mass of matter breaking at p.
    burst(p, d, s, kind = 'stone', { floor = fx.groundAt(p[0], p[2], p[1] + 0.1), speed = 3, amt = 1, c = null, box = 0.5 * s } = {}) {
      c = c || X.dustOf(kind);
      const q = Math.sqrt(s), dusty = kind === 'metal' ? 0.25 : kind === 'wood' ? 0.5 : 1;
      X.billow(p, d, 9 * amt * dusty * clamp(q, 0.7, 2), 0.7 * s, { c, speed: speed * 0.6 * q, a: (0.38 * Math.min(1, amt + 0.3)) / Math.max(1, q * 0.8), life: 2.6 + q * 0.8, box });
      X.jets(p, d, 8 * amt * dusty, speed * 2.2 * q, 0.6 * s, { c });
      X.chips(p, d, 60 * amt, speed * 1.3 * q, { kind, size: 0.022 * q, floor, box: box * 0.6, delay: 0.1 });
      X.linger([p[0], Math.max(p[1], floor + 0.6 * s), p[2]], 1.0 * s, 4 * amt * dusty, { c, size: 1.6 * s });
      if (p[1] - floor < 3 * Math.max(1, s) && kind !== 'metal') {
        K.dustRing(p[0], floor, p[2], 0.5 * s, 10 * amt, { c, size: 0.7 * s, speed: 2.5 * q, a: 0.3, life: 2.6 });
        if (s >= 0.8 && dusty === 1) X.mark([p[0], floor, p[2]], clamp(1.6 * s, 1, 12), { c });
      }
    },

    // A building coming down. `b` is { x, y, z, w, d, h, yaw }; `to` the height left; `dur` seconds.
    collapse(b, { to = b.h * 0.4, dur = 3, live = null, k = 1 } = {}) {
      const c = Math.cos(b.yaw || 0), s = Math.sin(b.yaw || 0), W = (lx, lz) => [b.x + lx * c + lz * s, b.z - lx * s + lz * c];
      const y0 = b.y || 0, top = y0 + b.h, drop = Math.max(2, b.h - to), size = clamp(Math.max(b.w, b.d), 6, 40), sc = size / 16;
      const col = [0.46, 0.41, 0.36], D = fx.debris;
      const face = (u, out = 0.5) => { // a point on the perimeter and its outward normal
        const f = R.int(4), nx = [1, -1, 0, 0][f], nz = [0, 0, 1, -1][f];
        const [x, z] = W(nx ? nx * (b.w / 2 + out) : u * b.w / 2, nz ? nz * (b.d / 2 + out) : u * b.d / 2);
        return [x, z, nx * c + nz * s, -nx * s + nz * c];
      };
      const height = t => (live ? y0 + live.h : top - drop * Math.min(1, t / dur) ** 2);
      // the crown bursts apart
      const n = Math.round(T.collapsePieces * k * clamp(D.budget / 60, 0.35, 1.4));
      for (let i = 0; i < n; i++) {
        const [x, z, nx, nz] = face(R.s(0.9), 0.5), f = i / n, y = top - f * drop * 0.8 - R() * 3, sp = R.range(1.5, 7) * Math.sqrt(sc);
        const sz = (1.6 + R() ** 2 * 4.2) * sc * (i < 3 ? 1.3 : 1);
        const body = D.one('stone', [x + nx * sz * 0.4, y, z + nz * sz * 0.4], sz, [nx * sp + R.s(1.5), R.range(-2, 4), nz * sp + R.s(1.5)], { shape: fx.level ? 'facade' : 'stone', spin: 1.6, delay: f * dur * 0.7 + 0.01, life: 9, gravity: 1.6 });
        body.trail = true;
      }
      X.billow([b.x, top - 2, b.z], [0, 1, 0], 14 * k, size * 0.5, { c: col, speed: 8 * sc, a: 0.55, life: 6, box: size * 0.4, spread: 1.5 });
      fx.light([b.x, top - 4, b.z], [1, 0.55, 0.25], 300 * fx.flashK(), 1.2, size * 3);
      for (let i = 0, m = K.n(5 * k, 2); i < m; i++) { const [x, z, nx, nz] = face(R.s(0.8)); const q = K.fireball(x, top - R.range(2, 10) * sc, z, size * 0.3, R.range(0.7, 1.3), 0.5, size * 0.6); vel(q, nx * 6, 3, nz * 6); q.t = -R() * 0.5; }
      X.jets([b.x, top - 3, b.z], [0, 0.6, 0], 10 * k, 24 * sc, size * 0.25, { c: col, spread: 1.6 });
      X.chips([b.x, top - 3, b.z], null, 80 * k, 16 * sc, { size: 0.25 * sc, floor: y0, box: size * 0.4 });
      // storey after storey blows out as it falls
      const steps = Math.max(3, Math.round(dur * 5));
      for (let i = 1; i <= steps; i++) {
        const t = (i / steps) * dur;
        fx.after(t, () => {
          const y = height(t);
          for (let j = 0, m = K.n(6 * k, 2); j < m; j++) {
            const [x, z, nx, nz] = face(R.s(1)), sp = R.range(4, 12) * sc;
            const q = K.puff(x, y - R() * 8 * sc, z, size * R.range(0.35, 0.6), R.range(4, 7), col, 0.5, 2.6);
            vel(q, nx * sp, R.range(-6, 3) * sc, nz * sp); q.drag = 1.3; q.seq = j & 1; q.play = 1; q.wind = 2; q.grav = 0.6; q.erode1 = 0.4; q.spin = R.s(0.15);
          }
          const [x, z, nx, nz] = face(R.s(1));
          X.chips([x, y, z], [nx, 0.3, nz], 14 * k, 10 * sc, { size: 0.2 * sc, floor: y0, box: 2 * sc });
          if (i % 2) X.pour([x, y - 2, z], size * 0.4, [-nz, 0, nx], 0.3, { c: col, floor: y0, size: 0.4 * sc, rate: 12 * k });
          if (i % 3 === 0 && fx.level > 1) for (let j = 0; j < 6; j++) { const g = K.spark(x, y - R() * 6, z, nx * 8 + R.s(5), R.range(0, 8), nz * 8 + R.s(5), R.range(0.6, 1.4), undefined, 0.12 * sc); g.floor = y0; }
        });
      }
      // the surge that rolls out through the streets
      fx.after(Math.min(dur, 1.2), () => {
        for (let i = 0, m = K.n(26 * k, 6); i < m; i++) {
          const [x, z, nx, nz] = face(R.s(1), 1), sp = R.range(8, 20) * sc;
          const q = K.puff(x, y0 + R.range(2, 8) * sc, z, size * R.range(0.5, 0.8), R.range(6, 10), col, 0.5, 2.8);
          vel(q, nx * sp + R.s(3), R.range(1, 6) * sc, nz * sp + R.s(3)); q.drag = 0.8; q.seq = i & 1; q.play = 1; q.t = -R() * dur; q.fin = 0.1; q.wind = 1.5; q.grav = -0.4; q.erode1 = 0.4; q.spin = R.s(0.1);
        }
        X.linger([b.x, y0 + to, b.z], size * 0.6, 6 * k, { c: col, a: 0.2, life: 12, size: size * 1.2 });
      });
      fx.trauma([b.x, top, b.z], 0.5 * k);
    },

    // One breath of dust and grit at the foot of a rising mass, along a stretch of wall.
    grind(x, y, z, nx, nz, len, k = 1, rise = 3) {
      const c = X.dustOf('stone'), tx = -nz, tz = nx, s = clamp(len / 8, 0.6, 2.5);
      for (let i = 0, n = K.n(3 * k, 1); i < n; i++) {
        const o = R.s(len / 2), px = x + tx * o + nx * 0.4, pz = z + tz * o + nz * 0.4, sp = R.range(1.5, 4) * s;
        const q = K.puff(px, y + 0.5 * s, pz, R.range(1.2, 2) * s, R.range(3, 5), c, 0.32, 2.8);
        vel(q, nx * sp, R.range(0.3, 1.5) * s, nz * sp); q.drag = 1.1; q.seq = i & 1; q.play = 0.8; q.wind = 0.6; q.fin = 0.12; q.aspect = 1.3; q.rot = R.s(0.3); q.spin = R.s(0.15);
      }
      // dust dragged upward with the wall
      for (let i = 0, n = K.n(1.5 * k, 0); i < n; i++) {
        const o = R.s(len / 2), q = K.puff(x + tx * o + nx * 0.5, y + 1, z + tz * o + nz * 0.5, 1.2 * s, R.range(2, 3.5), c, 0.22, 2.4);
        vel(q, nx * 0.6, Math.max(1.5, rise) * R.range(0.6, 1.1), nz * 0.6); q.drag = 0.6; q.seq = 2 + (i & 1); q.aspect = 0.8; q.rot = 0; q.spin = 0; q.fin = 0.2;
      }
      X.chips([x + nx * 0.3, y + 0.2, z + nz * 0.3], [nx * 0.6, 1, nz * 0.6], 8 * k, 4 * s, { size: 0.05 * s, floor: y, box: len * 0.3, spread: 0.6 });
    },
  };
  return X;
}

// ------------------------------------------------------------------ watched in the scene

// Buildings of the city that are being destroyed or driven up out of the street.
export function cityWatch(fx, ctx) {
  const city = ctx.city; if (!city?.list || fx.level === 0 || !fx.T.on.setPieces) return null;
  const seen = new Map(); let acc = 0, budget = 0;
  return {
    take(what, e) {
      // the game's own token blast on a falling tower gives way to the collapse itself
      if (what !== 'explosion' && what !== 'debris') return false;
      for (const [b, s] of seen) if (s.falling && Math.abs(e.pos[0] - b.x) < b.w && Math.abs(e.pos[2] - b.z) < b.d && e.pos[1] > b.top - 6) return what === 'debris' || e.scale >= 4;
      for (const b of city.list) if (falling(b) && Math.abs(e.pos[0] - b.x) < b.w && Math.abs(e.pos[2] - b.z) < b.d && e.pos[1] > b.top - 6) { start(b); return what === 'debris' || e.scale >= 4; }
      return false;
    },
    update(dt) {
      if (dt <= 0) return;
      budget = Math.min(6, budget + dt * 6 * fx.pk);
      for (const [b, s] of seen) { s.t -= dt; if (s.t <= 0) seen.delete(b); }
      for (const b of city.list) if (b.anim && !seen.has(b) && falling(b)) start(b);
      if ((acc -= dt) > 0) return;
      acc = 0.25;
      const cam = fx.camPos, R = fx.rand;
      for (const b of city.list) {
        if (!(b.vel?.[1] > 1.2) || b.moving < 0.2 || seen.has(b) || b.h < 1 || b.damage > 0.3) continue;
        if (Math.abs(b.x - cam[0]) > 90 || Math.abs(b.z - cam[2]) > 90 || cam[1] - b.y > 60) continue;
        if (budget < 1) break;
        // the face toward the eye
        const [lx, lz] = b.local(cam[0], cam[2]), ax = Math.abs(lx) / b.w > Math.abs(lz) / b.d;
        const nx = ax ? Math.sign(lx) || 1 : 0, nz = ax ? 0 : Math.sign(lz) || 1, len = ax ? b.d : b.w, seg = Math.min(len, 10);
        const u = clamp(ax ? lz : lx, -len / 2 + seg / 2, len / 2 - seg / 2) + R.s(len * 0.15);
        const [x, z] = b.world(ax ? nx * b.w / 2 : u, ax ? u : nz * b.d / 2), [ox, oz] = b.world(nx, nz);
        const g = fx.groundAt(x + (ox - b.x) * 1.5, z + (oz - b.z) * 1.5, b.y + 1);
        if (!(Math.abs(g - b.y) < 3)) continue;
        budget--;
        fx.X.grind(x, g, z, ox - b.x, oz - b.z, seg, 1, b.vel[1]);
        if (fx.level >= 2 && R() < 0.3 && fx.debris.world.count < fx.debris.budget * 0.5) fx.debris.one('stone', [x + (ox - b.x) * 0.5, g + 0.3, z + (oz - b.z) * 0.5], R.range(0.2, 0.5), [(ox - b.x) * 2.5, R.range(3, 6), (oz - b.z) * 2.5], { life: 6 });
      }
    },
  };
  function falling(b) { const a = b.anim; return !!a && a.t >= 0 && a.goal.damage > (a.from.damage ?? 0) + 0.1 && a.goal.h !== undefined && a.from.h - a.goal.h > 6; }
  function start(b) {
    const a = b.anim; seen.set(b, { falling: true, t: a.dur + 1 });
    const many = [...seen.values()].length;
    fx.X.collapse({ x: b.x, y: b.y, z: b.z, w: b.w, d: b.d, h: a.from.h, yaw: b.yaw }, { to: a.goal.h, dur: clamp(a.dur, 1, 6), live: b, k: (many > 2 ? 0.5 : 1) * clamp(a.goal.damage - (a.from.damage ?? 0) + 0.2, 0.4, 1) });
  }
}

// The last wall: bricks knocked loose blow by blow, then the whole plug drawn out into the void.
export function breachWatch(fx, ctx) {
  const g = ctx.game, th = g.things?.plug;
  if (g.setId !== 'edge' || !th || fx.level === 0 || !fx.T.on.setPieces) return null;
  const { K, rand: R, X, debris: D } = fx, W = D.world;
  const cx = th.pos[0] - 0.5, cy = th.pos[1] + (th.lift || 1.85), wz = th.pos[2], col = X.dustOf('brick'), cold = [0.5, 0.55, 0.62];
  let last = th.v, hitAt = th.v, open = th.v > 1.5, t = open ? 99 : 0, acc = 0;
  const inHole = (k = 1) => { const a = R() * 6.283, r = Math.sqrt(R()) * k; return [cx + Math.cos(a) * 1.4 * r, Math.max(0.3, cy + Math.sin(a) * 1.55 * r), wz]; };
  const rim = () => { const a = R() * 6.283; return [cx + Math.cos(a) * 1.4, Math.max(0.3, cy + Math.sin(a) * 1.55), wz]; };

  const blow = v => {
    const p = inHole(0.3 + v * 0.5); p[2] = wz + 0.1;
    const d = norm([R.s(0.5), 0.2, 1]);
    for (let i = 0, n = K.n(4, 1); i < n; i++) D.one('brick', [p[0] + R.s(0.3), p[1] + R.s(0.3), wz + 0.15], R.range(0.14, 0.3), [R.s(1.5), R.range(0, 2), R.range(0.8, 3)], { life: 30, c: [0.8, 0.75, 0.75] });
    X.chips(p, d, 40, 4, { kind: 'brick', floor: 0, box: 0.25 });
    X.billow(p, d, 6, 0.6, { c: col, speed: 2, a: 0.4, life: 2.8 });
    X.jets(p, d, 5, 6, 0.4, { c: col });
    X.pour([p[0], p[1] + 0.3, wz + 0.1], 0.8, [1, 0, 0], 0.8, { c: col, floor: 0, size: 0.06, rate: 14 });
    X.linger([cx, 1.2, wz + 1], 1.2, 1, { c: col, a: 0.08 });
  };
  const burst = () => {
    open = true; t = 0;
    W.field = (b, h) => { // air rushing out
      if (b.z < wz - 0.3) { b.gscale = 0.05; b.ghost = true; b.vz -= 1.5 * h * Math.max(0, 1 - t / 4); return; }
      if (t < 3 && !b.sleep && b.z < wz + 3) { const k = 14 * (1 - t / 3) * h; b.vx += (cx - b.x) * k * 0.3; b.vy += (cy - b.y) * k * 0.3 + 4 * h; b.vz -= k; }
    };
    const n = Math.round(clamp(D.budget * 0.8, 12, 70));
    for (let i = 0; i < n; i++) {
      const p = inHole(0.95), out = i % 5 !== 0, big = i % 6 === 0;
      const b = D.one('brick', [p[0], p[1], wz - 0.25], big ? R.range(0.4, 0.6) : R.range(0.15, 0.32), out ? [(p[0] - cx) * 1.2 + R.s(1), (p[1] - cy) * 1.2 + R.s(1), -R.range(3, 12)] : [R.s(2), R.range(0, 2), R.range(1, 3)],
        { life: out ? 14 : 30, delay: R() * 0.25, c: [0.8, 0.75, 0.75], spin: 5 });
      if (out) { b.ghost = true; b.gscale = 0.05; b.adrag = 0; b.drag = 0.02; b.z = b.pz = wz - 0.4; }
    }
    for (let i = 0; i < 6; i++) {
      const p = inHole(0.8);
      X.billow([p[0], p[1], wz - 0.3], [0, 0, -1], 4, 1.0, { c: mixc(col, cold, 0.5), speed: 5, a: 0.4, life: 4, spread: 0.5, delay: 0.3 });
      X.billow([p[0], p[1], wz + 0.2], [0, 0.2, 1], 2, 0.7, { c: mixc(col, cold, 0.4), speed: 2.5, a: 0.3, life: 2.2, spread: 0.8 });
      X.jets(p, [0, 0, -1], 5, 14, 0.6, { c: cold, spread: 0.4 });
    }
    for (let i = 0, m = K.n(160, 30); i < m; i++) {
      const p = inHole(1), q = K.chip(p[0], p[1], wz, R.range(0.01, 0.05), R.range(3, 7), i % 3 ? [0.35, 0.25, 0.22] : [0.5, 0.52, 0.58]);
      vel(q, (p[0] - cx) * 1.5 + R.s(1), (p[1] - cy) * 1.5 + R.s(1), -R.range(2, 12)); q.grav = 0.1; q.drag = 0.1; q.t = -R() * 0.4;
    }
    // air and dust in the hall stream toward the hole
    for (let i = 0, m = K.n(60, 10); i < m; i++) {
      const a = [cx + R.s(4), R.range(0.1, 4), wz + R.range(1, 7)], b = inHole(0.8);
      const q = K.streak(a[0], a[1], a[2], 0, 0, -1, R.range(0.01, 0.03), 0.08, R.range(0.6, 1.4), cold, 0.4);
      q.motion = M.HOME; [q.m0, q.m1, q.m2] = a; q.cx = b[0]; q.cy = b[1]; q.cz = wz - 4; q.m3 = 0.3; q.ax = 0; q.ay = 1; q.az = 0; q.t = -R() * 1.5;
    }
    for (let i = 0, m = K.n(14, 4); i < m; i++) {
      const q = fx.P.spawn(S.FLAKE, cx + R.s(2.5), R.range(0.2, 2.5), wz + R.range(0.5, 3), R.range(1.5, 3), R.range(0.08, 0.2));
      tint(q, i % 2 ? [0.3, 0.5, 0.7] : [0.65, 0.6, 0.5]); vel(q, (cx - q.x) * 0.8, (cy - q.y) * 0.8, -R.range(4, 8)); q.spin = R.s(8); q.turb = 4; q.t = -R() * 0.5; q.fin = 0;
    }
    X.billow([cx, 0.4, wz + 0.6], [0, 0.3, 1], 8, 0.9, { c: col, speed: 2.5, a: 0.3, life: 3, box: 1 });
    X.pour([cx, cy + 1.5, wz - 0.1], 2, [1, 0, 0], 3, { c: col, floor: 0.2, size: 0.08, rate: 16 });
    X.linger([cx, 1.5, wz + 1.5], 1.8, 4, { c: mixc(col, cold, 0.5), a: 0.08, life: 8 });
    X.mark([cx, 0, wz + 1.3], 2.6, { c: col, life: 120 });
  };
  const near = p => Math.abs(p[0] - cx) < 2.5 && Math.abs(p[2] - wz) < 1.5;
  return {
    take(what, e) {
      if (!near(e.pos)) return false;
      if (what === 'rubble') return true;
      if (what === 'debris' && e.kind === 'brick') { if (th.v <= 1.5) { blow(th.v); hitAt = th.v; } return true; }
      return false;
    },
    update(dt) {
      const v = th.v;
      if (!open) {
        if (v > 1.5) { if (last > 0 || fx.time > 0.5) burst(); else { open = true; t = 99; } }
        else if (v - hitAt > 0.12) { hitAt = v; blow(v); }
        else if (v < hitAt) hitAt = v;
      } else {
        t += dt;
        if (th.show !== false && g.things.voidlight?.show !== false) {
          // grit still sifts from the rim and drifts away
          acc += dt * (t < 6 ? 14 : 3) * fx.pk;
          while (acc >= 1) {
            acc--; const p = rim();
            if (R() < 0.7) { const q = K.chip(p[0], p[1], wz - 0.2, R.range(0.008, 0.025), R.range(3, 6), [0.4, 0.36, 0.34]); vel(q, R.s(0.3), R.s(0.3), -R.range(0.5, 2)); q.grav = 0.05; q.spin = R.s(3); }
            else { const q = K.puff(p[0], p[1], wz - 0.2, 0.4, 4, cold, 0.08, 3); vel(q, 0, 0, -1.2); q.drag = 0.3; q.seq = 3; q.fin = 0.3; }
          }
        }
      }
      last = v;
    },
    dispose() { W.field = null; },
  };
}

// The great tank of the aquarium: water slops over as it tips, then glass and water go together.
export function tankWatch(fx, ctx) {
  const g = ctx.game, th = g.things?.bigTank;
  if (g.setId !== 'aquarium' || !th || fx.level === 0 || !fx.T.on.setPieces) return null;
  const { K, rand: R, debris: D } = fx, pz = -3.35, w = 2.3, d = 1.3, y0 = 0.85, h = 1.5;
  let broke = th.v > 0.9, acc = 0, t = 99;
  const at = (x, y, z, a) => [x, y * Math.cos(a) - (z - d / 2) * Math.sin(a), pz + y * Math.sin(a) + (z - d / 2) * Math.cos(a)];
  const burst = () => {
    broke = true; t = 0;
    const a = 1.35, c = at(0, y0 + h / 2, 0, a);
    fx.spills.add([0, 0, c[2] - 0.3], [0, 0, 1], { width: w, reach: 4.2, height: 1.1, c: [0.35, 0.7, 0.65] });
    fx.spills.add([0, 0, c[2]], [0, 0, -1], { width: w, reach: 1.6, height: 0.4, c: [0.35, 0.7, 0.65], spread: 1.3 });
    const n = Math.round(clamp(D.budget * 0.9, 10, 80));
    for (let i = 0; i < n; i++) {
      const side = i % 4, u = R.s(0.5), v = R();
      const p = side < 2 ? at(u * w, y0 + v * h, side ? d / 2 : -d / 2, a) : at(side === 2 ? w / 2 : -w / 2, y0 + v * h, u * d, a);
      p[1] = Math.max(0.15, p[1]);
      D.one('glass', p, (0.05 + R() ** 2 * 0.25) * (i % 9 ? 1 : 1.5), [p[0] * 1.8 + R.s(1), R.range(0.5, 3.5), R.range(0.5, 5)], { life: 40, spin: 12 });
    }
    for (let i = 0; i < 5; i++) glassBits(fx, [(i - 2) * 0.5, 0.6, c[2]], [0, 0.6, 1], 1, 0, 30);
    for (let i = 0; i < 6; i++) D.one('stone', [R.s(1), 0.5, c[2]], R.range(0.1, 0.22), [R.s(1.5), R.range(1, 2.5), R.range(1, 4)], { life: 30, c: [0.8, 0.75, 0.7] });
    fx.trauma(c, 0.4);
  };
  return {
    take(what, e) {
      if (Math.abs(e.pos[0]) > 3 || e.pos[2] < -6 || e.pos[2] > 1) return false;
      if (what === 'glassShatter' || what === 'splash' || what === 'droplets' || (what === 'debris' && e.kind === 'glass')) return !broke || t < 2;
      return false;
    },
    update(dt) {
      const v = th.v, tip = g.vista?.tip || 0; t += dt;
      if (v > 0.9 && !broke) burst();
      else if (v < 0.5 && broke) broke = false;
      if (broke) {
        if (t < 4 && R() < dt * 10 * (1 - t / 4)) { const p = at(R.s(w / 2), y0 + R() * h, R.s(d / 2), 1.5); const q = K.drop(p[0], p[1], p[2], 0, -0.5, 0, 0.012, 1, 0); q.onEnd = fx.dripLandP; }
        return;
      }
      const a = v * 1.5 + tip * 0.16;
      if (a < 0.05) return;
      acc += dt * (20 + a * 200) * fx.pk;
      while (acc >= 1) { // slopping over the lip
        acc--; const p = at(R.s(w / 2), y0 + h, d / 2, a), sp = R.range(0.3, 1.5) + a * 2;
        const q = K.drop(p[0], p[1], p[2], R.s(0.2), R.range(0, 1), sp, R.range(0.012, 0.03), 1.5, 0);
        if (R() < 0.15) q.onEnd = fx.dripLandP;
        if (a > 0.4 && R() < 0.3) { const s = K.streak(p[0], p[1], p[2], 0, 0, sp, 0.08, 0.1, 1, [0.8, 0.88, 0.92], 0.3); s.grav = 9.8; s.floor = 0; }
      }
    },
  };
}
