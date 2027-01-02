// Water, potions, milk, mud and other wet things.
import { C, UP, WHITE, tints, UPRIGHT, STRETCH, SOLID, STREAM, T, TAU, clamp, lerp, inQuad, outCubic, add, sub, mul, mix, dist, norm, up, color, pale, vivid, palette } from './kit.js';

export const WATER = color('#a8d4f0'), MILK = color('#fff8ec'), BREW = color('#60ff90');
const MUD = color('#5a3c22'), TEAR = color('#70c0ff');
const sp = s => (s > 1 ? s ** 0.7 : s ** 0.8);
const tm = s => (s > 1 ? s ** 0.3 : Math.max(0.6, s ** 0.25));

function ripples(K, p, c, R, n = 3, o = {}) {
  for (let i = 0; i < n; i++) K.ring(up(p, 0.04 + R * 0.01), c, R * 0.15, R * (1 - i * 0.15), (o.life || 1.2) * (1 + i * 0.1), { n: UP, cell: i ? C.ring : C.ripple, delay: i * 0.18, grow: 2, gain: o.gain ?? 1.4, a: o.a ?? 0.8, lit: o.lit ?? 0.5, add: o.add ?? 0.4, fout: 0.8 });
}

// The crown and column of a splash on a surface, or a burst in mid air.
function splash(K, e, c, o = {}) {
  const r = e.r, s = e.s * (o.k || 1), v = sp(s), t = tm(s), g = 9.8 * (s > 1 ? s ** 0.4 : 1), p0 = e.at('chest');
  const flat = !e.body && e.alt < 0.25 + 0.2 * s, p = flat ? [p0[0], Math.max(e.floor, Math.min(p0[1], e.floor + 0.1)), p0[2]] : p0;
  const look = { lit: o.lit ?? 0.75, gain: o.gain ?? 1.1, add: o.add ?? 0, a: o.a ?? 0.9, k: o.spec ?? 1, str: (o.str ?? 0.025) * Math.min(1, s / v) };
  const cols = o.cols || [c, pale(c, 0.3)];
  const floor = e.alt < 40 ? e.floor : -1e9;
  if (flat) {
    const n = K.low || s > 4 ? 1 : s < 0.3 ? 2 : 3;
    for (let i = 0; i < n; i++) {
      const q = K.shape(C.splash, add(p, r.disc(0.2 * s)), [0, 0, 0], i ? cols[i % cols.length] : pale(c, 0.2), 0.9 * s * (1 - i * 0.2) * (o.lift || 1), 0.6 * t, { ...look, a: look.a * (s > 4 ? 0.5 : 0.85), to: 1.3 * s * (1 - i * 0.2) * (o.lift || 1), grow: 3, fin: 0.1, fout: 0.6, delay: i * 0.05 });
      q.mode = UPRIGHT; q.str = 0.75; q.flip = i % 2; q.aspect = 1.1 - i * 0.25;
    }
    const m = K.n(e.n(o.count || 28));
    for (let i = 0; i < m; i++) {
      const a = r() * TAU, out = r.range(0.8, 3) * v * (o.lift || 1), d = [Math.cos(a), 0, Math.sin(a)];
      K.drop(add(p, d, 0.25 * s), [d[0] * out, r.range(2.5, 7) * v * (o.lift || 1), d[2] * out], r.pick(cols), r.range(0.03, 0.07) * s * (o.fat || 1), 1.3 * t, { ...look, grav: g, floor, cell: o.cell, delay: r() * 0.08 });
    }
    ripples(K, p, pale(c, 0.4), (e.radius || 1.4 * s * (o.lift || 1)), 3, { life: 1.2 * t, ...(o.ripple || {}) });
    if (o.mist !== false) K.cloud(up(p, 0.4 * s), pale(c, 0.5), s > 2 ? 10 : 4, 0.6 * s, 2 * v, { cell: C.mist, a: 0.35, life: 1 * t, flat: 1, grav: 0.5, k: 0.3, ...(o.mist || {}) });
    if (s > 2.5) {
      // a giant's splash throws up a wall of water
      for (let i = 0, w = K.n(14); i < w; i++) {
        const a = i / w * TAU, d = [Math.cos(a), 0, Math.sin(a)];
        K.puff(add(up(p, 0.2 * s), d, 0.4 * s), [d[0] * 2.5 * v, r.range(4, 9) * v, d[2] * 2.5 * v], pale(c, 0.6), 0.55 * s, 1.6 * t, { a: 0.6, grav: 6 * v * 0.6, drag: 1.2, k: 0.6, lit: 0.8 });
      }
    }
  } else {
    const d = e.dir || e.normal;
    if (s < 1.5) K.shape(C.splat0 + r.int(0, 1), p, [0, 0, 0], c, 0.3 * s, 0.3 * t, { ...look, to: 0.5 * s, grow: 3, rot: r() * TAU, fout: 0.7, push: 0.3 * s, a: look.a * (o.splat ?? 0.8) });
    else for (let i = 0, n = K.n(6); i < n; i++) K.shape(C.spray, add(p, r.dir(), 0.15 * s), mul(r.dir(), 2 * v), r.pick(cols), 0.3 * s, 0.6 * t, { ...look, to: 0.7 * s, grow: 3, rot: r() * TAU, fout: 0.7, drag: 3, grav: g * 0.5, push: 0.3 * s });
    K.spray(p, cols, e.n(o.count || 22), 4 * v, 0.05 * s * (o.fat || 1), { ...look, dir: d || UP, spread: d ? 1 : 2.2, grav: g, floor, life: 1.2 * t, cell: o.cell });
    if (o.mist !== false) K.cloud(p, pale(c, 0.5), 3, 0.45 * s, 1.2 * v, { cell: C.mist, a: 0.3, life: 0.7 * t, k: 0.3, ...(o.mist || {}) });
  }
  return { p, flat, s, v, t };
}

function stain(K, e, c, R, o = {}) {
  if (e.alt > 2.5 * Math.max(1, e.s) || e.floor < e.p[1] - 40) return;
  // a few drops spilt on a tabletop leave no puddle on the floor below
  if (e.s < 0.5 && e.alt > 0.1) return;
  if (K.fx.surfaceAt(e.p) === 'water' && !o.always) return;
  K.mark(o.cell ?? C.splat0 + e.r.int(0, 1), e.p, c, R, o.life || T.markSec * 0.7, { y: e.floor, a: 0.8, k: 0.6, ...o });
}

export const LIQUID_FX = {
  splash(K, e) { splash(K, e, e.c || WATER, e.c ? { lit: 0.85, a: 0.95 } : {}); },
  ripple(K, e) { ripples(K, e.p, e.c || pale(WATER, 0.5), e.radius || 1.2 * e.s, 3, { life: e.dur || 1.4, a: 0.7 }); },

  mud_splash(K, e) {
    const c = e.c || MUD, q = splash(K, e, c, { cols: [c, mul(c, 1.4), mul(c, 0.7)], lit: 1, gain: 1, a: 1, spec: 0.5, fat: 1.5, lift: 0.8, count: 20, mist: false, ripple: { lit: 1, add: 0, a: 0.5 } });
    K.bits(C.blob, q.p, [c, mul(c, 1.3)], 8, 4 * q.v, 0.06 * q.s, { floor: e.floor, land: 2, life: 1.5, spread: 0.9, lit: 1 });
    if (q.flat) stain(K, e, c, 0.7 * q.s);
  },

  wave_crash(K, e) {
    const r = e.r, s = e.s, c = e.c || WATER, v = sp(s), t = tm(s), p = e.alt < 3 ? e.base : e.p, view = K.view(p), d = e.dir || view.f, side = norm([d[2], 0, -d[0]], [1, 0, 0]);
    const W = (e.radius || 3 * s);
    for (let i = 0, n = K.n(26); i < n; i++) {
      const x = r.sym(W), q = add(p, side, x), h = 1 - Math.abs(x) / W * 0.5;
      K.puff(up(q, 0.3 * s), add(mul(d, r.range(2, 6) * v), [0, r.range(3, 8) * v * h, 0]), pale(c, 0.7), r.range(0.7, 1.3) * s, r.range(1, 1.8) * t, { a: 0.7, grav: 5, drag: 1.3, delay: Math.abs(x) / W * 0.2, lit: 0.85 });
      const f = K.shape(C.splash, q, mul(d, 2 * v), pale(c, 0.6), 1.2 * s * h, 0.9 * t, { lit: 0.8, a: 0.8, to: 1.8 * s * h, grow: 3, fout: 0.6, delay: r() * 0.2 }); f.mode = UPRIGHT; f.str = 0.7; f.flip = i % 2;
    }
    for (let i = 0, n = K.n(70); i < n; i++) K.drop(add(up(p, 0.5 * s), side, r.sym(W)), add(mul(r.cone(norm(add(d, UP, 1.5)), 0.6), r.range(4, 10) * v), [0, 0, 0]), pale(c, 0.5), r.range(0.03, 0.08) * s, 1.5 * t, { floor: e.floor, delay: r() * 0.3, gain: 1.1 });
    for (let i = 0, n = K.n(10); i < n; i++) K.ring(add(add(up(p, 0.05), side, r.sym(W)), d, r() * 2 * s), WHITE, 0.5 * s, 1.5 * s, 2.5, { n: UP, cell: C.foam, style: SOLID, lit: 0.9, add: 0, gain: 1, a: 0.7, v: mul(d, 1.5 * v), delay: 0.3 + r() * 0.4, fin: 0.2 }).drag = 1;
    K.cloud(up(p, 1 * s), pale(c, 0.7), 8, 1.5 * s, 3 * v, { cell: C.mist, a: 0.35, life: 2 * t, rad: W * 0.6, dir: d, k: 0.3 });
  },

  potion_splash(K, e) {
    const c = vivid(e.c || BREW), tn = tints(c), r = e.r;
    const tiny = e.s < 0.5;
    const q = splash(K, e, c, { k: tiny ? 0.6 : 1, lift: tiny ? 0.55 : 1, splat: tiny ? 0.45 : 0.8, cols: [c, tn[3], tn[1]], lit: 0.1, gain: 1.6, add: 0.3, a: 1, fat: 1.3, count: tiny ? 16 : 24, mist: { lit: 0.1, add: 0.7, gain: 1, a: 0.35, grav: -1 }, ripple: { lit: 0, add: 0.8, gain: 1.6 } });
    K.glow(q.p, c, 0.8 * q.s, 0.5, { to: 1.2 * q.s, a: tiny ? 0.5 : 0.7, gain: 1.6 });
    K.glitter(q.p, tn, 18, (tiny ? 2 : 3) * q.v, { size: 0.05 * q.s, life: 0.9, dir: q.flat ? UP : null, spread: 1.2 });
    for (let i = 0, n = K.n(6); i < n; i++) K.bubble(add(q.p, r.dir(), 0.2 * q.s), [r.sym(1) * q.v, r.range(0.5, 1.5) * q.v, r.sym(1) * q.v], c, r.range(0.04, 0.09) * q.s, r.range(0.6, 1.2), { gain: 1.5 });
    stain(K, e, c, 0.6 * q.s, { cell: C.puddle, lit: 0.2, gain: 1.4, add: 0.4, end: mul(c, 0.3), life: 3 });
  },

  potion_burst(K, e) {
    const r = e.r, c = vivid(e.c || color('#d060ff')), tn = tints(c), s = e.radius ? Math.max(e.s, e.radius / 1.5) : e.s;
    const p = e.body ? e.body.mid() : e.near ? up(e.base, 0.5 * s) : e.p;
    K.flash(p, c, 1.6 * s, 0.35, 2.4, { push: 0.4 * s });
    if (e.radius) K.ring(p, c, 0.2 * s, e.radius, 0.4, { cell: C.shock, gain: 2.4, push: 0.4 * s });
    K.cloud(p, [c, tn[1], tn[2]], 12, 0.6 * s, 2.8 * s, { lit: 0.3, add: 0.2, gain: 1.1, a: 0.65, life: 1.1, drag: 4, grav: -0.8 * s, to: mul(tn[1], 0.5), push: 0.3 * s, k: 0.7 });
    K.spray(p, [c, tn[3]], 26, 5.5 * sp(s), 0.055 * s, { dir: UP, spread: 1.8, lit: 0.1, gain: 1.7, add: 0.3, floor: e.floor });
    K.glitter(p, tn, 36, 4 * s, { size: 0.05 * s, life: 1.2 });
    for (let i = 0, n = K.n(10); i < n; i++) K.bubble(add(p, r.dir(), 0.3 * s), mul(r.dir(), 2 * s), r.pick(tn), r.range(0.05, 0.13) * s, r.range(0.7, 1.5), { gain: 1.5, grav: -1 });
    K.bits(C.shard, p, [pale(c, 0.6), WHITE], 8, 5 * sp(s), 0.05 * s, { floor: e.floor, lit: 0.3, gain: 1.3, life: 0.9 });
    stain(K, e, c, 0.8 * s, { cell: C.puddle, lit: 0.2, gain: 1.4, add: 0.4, end: mul(c, 0.3), life: 3 });
    K.light(p, c, 25, 0.5, 8);
  },

  milk_splash(K, e) {
    const c = e.c || MILK, r = e.r;
    const q = splash(K, e, c, { cols: [c, mul(c, 0.92)], lit: 0.8, gain: 1.15, a: 1, spec: 0.5, fat: e.s > 3 ? 1 : 1.5, str: 0.015, count: e.s > 3 ? 80 : 28, mist: { lit: 0.8, a: 0.4, grav: -0.8 }, ripple: { lit: 0.8, add: 0.2 } });
    const { p, s, v, t } = q, g = 9.8 * (s > 1 ? s ** 0.4 : 1);
    // heavy gouts
    const big = s > 3, fat = big ? 0.6 : 1;
    for (let i = 0, n = K.n(big ? 40 : 8); i < n; i++) {
      const d = r.cone(e.dir || UP, q.flat ? 1 : 1.9);
      const b = K.drop(add(p, d, 0.2 * s), mul(d, r.range(2.5, 6) * v), c, r.range(0.05, 0.1) * s * fat, 1.4 * t, { cell: i % 3 ? C.drop : C.blob, lit: 0.8, gain: 1.15, k: 0.5, grav: g, floor: e.floor, str: 0.02, delay: r() * 0.15 });
      b.a = 1;
    }
    if (s > 1.5) for (let i = 0, n = K.n(big ? 16 : 5); i < n; i++) {
      const d = r.cone(UP, 1.6);
      K.puff(add(p, d, 0.3 * s), mul(d, r.range(2, 5) * v), c, r.range(0.3, 0.5) * s, r.range(0.8, 1.5) * t, { a: 0.8, grav: 5 * v * 0.5, drag: 1.5, lit: 0.8, gain: 1.1, k: 0.8 });
    }
    if (q.flat || s < 3) stain(K, e, c, 0.7 * s, { cell: C.puddle, a: 0.85 });
  },

  foam_burst(K, e) {
    const r = e.r, s = e.s, c = e.c || color('#fffaf2'), v = sp(s), t = tm(s), p = e.body ? e.body.mid() : e.near ? up(e.base, 0.4 * s) : e.p;
    for (let i = 0, n = K.n(e.n(34)); i < n; i++) {
      const d = r.dir(); if (e.near) d[1] = Math.abs(d[1]);
      K.shape(C.foam, add(p, d, 0.3 * s * r()), mul(d, r.range(1.5, 5) * v), mix(c, [0.85, 0.9, 1], r() * 0.4), r.range(0.18, 0.4) * s, r.range(1.2, 2.4) * t,
        { lit: 0.9, gain: 1, k: 0.4, drag: 3 / t, grav: 1.2 * v * 0.6, rot: r() * TAU, spin: r.sym(1), pop: 0.2, to: r.range(0.3, 0.5) * s, grow: 2, fout: 0.35, floor: e.floor + 0.1 * s, bounce: 0, delay: r() * 0.15 });
    }
    K.cloud(p, c, 12, 0.7 * s, 3 * v, { a: 0.7, life: 1.6 * t, drag: 3 / t, grav: -0.5, lit: 0.8, gain: 1.1, rad: 0.5 * s });
    for (let i = 0, n = K.n(30); i < n; i++) K.bubble(add(p, r.dir(), 0.4 * s), mul(r.dir(), r.range(1, 4) * v), c, r.range(0.04, 0.12) * s, r.range(1, 2.5) * t, { drag: 2, grav: -0.3, turb: 0.3 * v });
    K.spray(p, c, 24, 6 * v, 0.05 * s, { spread: 2, floor: e.floor, life: 1.3 * t });
  },

  food_splat(K, e) {
    const r = e.r, s = e.s, p = e.at('chest');
    const cols = e.c ? [e.c, mul(e.c, 0.7), pale(e.c, 0.3)] : r.pick([palette(['#e8a040', '#f4e8c8', '#70b040']), palette(['#f4ecd8', '#e8b060', '#d06090']), palette(['#9a6a30', '#e8c070', '#80a030'])]);
    K.shape(C.splat0 + r.int(0, 1), p, [0, -0.3, 0], cols[0], 0.25 * s, 0.35, { to: 0.4 * s, grow: 3, rot: r() * TAU, lit: 0.85, push: 0.35 * s, fout: 0.6, grav: 2 });
    K.spray(p, cols, 16, 4 * sp(s), 0.06 * s, { dir: e.dir || UP, spread: 1.8, floor: e.floor, lit: 0.9, k: 0.6 });
    K.bits([C.blob, C.crumb, C.leaf], p, cols, 12, 4.5 * sp(s), 0.06 * s, { floor: e.floor, spread: 1.6, land: 2, life: 1.8 });
    stain(K, e, cols[0], 0.5 * s);
  },

  tears(K, e) {
    const b = e.body, c = e.c || TEAR, dur = e.dur || 1.8, r = e.r;
    // sized to the face, so wide-eyed cats do not weep boulders; beasts blubber for laughs
    const comic = !!b && (b.quad || b.a.rig === 'custom');
    const face = b ? (comic ? b.head : Math.min(b.head, b.eyeR * 6)) : 0.15 * e.s, size = face * (comic ? 0.36 : 0.15);
    const drops = [], v0 = K.view(e.p);
    const src = sd => (b ? b.eyeAt(sd) : add(e.p, v0.r, sd * face * 0.4));
    K.run(dur + 1.2, (t, dt, u, st) => {
      if (b && !b.shown) return false;
      const F = b ? b.face() : { f: v0.f, l: v0.r, u: UP }, far = K.legible(src(1), face * 5, 1.8);
      st.n = (st.n ?? 0) - dt;
      if (st.n <= 0 && t < dur) {
        st.n = comic ? r.range(0.12, 0.2) : r.range(0.28, 0.45); st.i = (st.i || 0) + 1;
        const d = { sd: st.i % 2 ? 1 : -1, t: 0, life: comic ? 0.9 : r.range(0.8, 1.1), k: r.range(0.8, 1.2), x: r.range(0.05, 0.25), free: null, v: null };
        if (comic) { d.free = src(d.sd); d.v = add(add(mul(F.l, d.sd * face * r.range(2.5, 4)), F.f, face * r.range(2.5, 5)), [0, face * r.range(4, 6), 0]); }
        drops.push(d);
      }
      for (let i = drops.length - 1; i >= 0; i--) {
        const d = drops[i]; d.t += dt; const q = d.t / d.life;
        if (q >= 1) { drops.splice(i, 1); continue; }
        let p;
        if (!d.free) {
          // wells up under the eye, then rolls down the cheek
          const roll = inQuad((q - 0.2) / 0.5) * face * 0.6;
          p = add(add(add(src(d.sd), F.u, -roll), F.l, d.sd * d.x * roll), F.f, roll * 0.25);
          if (q > 0.7) { d.free = p; d.v = add(mul(F.f, face * 0.5), [0, -face * 2, 0]); }
        } else { d.v[1] -= face * 14 * dt; p = d.free = add(d.free, d.v, dt); }
        const z = size * d.k * far * outCubic(q * (comic ? 8 : 4)) * (1 - 0.4 * clamp((q - 0.7) / 0.3)), a = 1 - clamp((q - 0.8) / 0.2);
        const s = K.now(C.drop, p, c, z, 0.9 * a, { style: SOLID, add: comic ? 0.05 : 0.15, lit: 0.35, gain: comic ? 1.5 : 1.3, k: 1.5, push: face * 0.3, aspect: 1.1 });
        if (comic) { s.mode = STRETCH; s.vel(d.v); s.str = 0.03; s.flip = 2; }
      }
      if (t >= dur && !drops.length) return false;
    });
  },

  sweat(K, e) {
    const b = e.body, c = e.c || TEAR, r = e.r, h = b ? Math.max(b.head, 0.03) : 0.18 * e.s, k = Math.sqrt(h / 0.18);
    const p = b ? b.top() : e.p, v = K.view(p);
    for (let i = 0; i < 6; i++) {
      const sd = i % 2 ? 1 : -1, q = add(up(p, -h * 0.4), v.r, sd * h * 0.8);
      const d = K.drop(q, add(mul(v.r, sd * r.range(1, 1.8) * k), [0, r.range(0.8, 1.6) * k, 0]), c, h * r.range(0.24, 0.34), 0.7, { lit: 0.4, gain: 1.2, k: 1.2, grav: 7 * k, delay: Math.floor(i / 2) * 0.25, str: 0.01 });
      d.push = h;
    }
  },

  sneeze(K, e) {
    const b = e.body, p = e.at('mouth'), s = e.s * clamp(K.room(p) / (1.2 * e.s), 0.5, 1), c = e.c || color('#e8f0d8');
    // a bowed head still sprays outward, clear of the chest
    const g = b && b.gaze(), d = e.dir || (b ? norm([g[0] + b.fwd[0] * 0.3, clamp(g[1], -0.2, 0.3) - 0.1, g[2] + b.fwd[2] * 0.3]) : K.view(p).f), push = b ? b.girth * 0.8 : 0.2 * s;
    K.cloud(add(p, d, 0.15 * s), c, 8, 0.28 * s, 5 * s, { dir: d, spread: 0.35, a: 0.4, life: 0.8, drag: 4, grav: 0, from: 0.35, rad: 0.03 * s, dust: true, push });
    K.spray(add(p, d, 0.1 * s), pale(c, 0.3), 28, 6 * s, 0.022 * s, { dir: d, spread: 0.5, drag: 3, grav: 3, life: 0.6, floor: e.floor, push });
  },

  pepper(K, e) {
    const r = e.r, s = e.s, from = e.body ? e.body.hand() : e.p, to = e.to || add(from, e.dir || (e.body ? e.body.fwd : K.view(from).f), 2 * s);
    const L = dist(from, to) || 1, d = norm(sub(to, from)), c = e.c || color('#b0603a'), dur = e.dur || 0.6, fl = clamp(L / 10, 0.15, 0.5);
    const haze = mix(c, color('#c8a080'), 0.5), grain = mul(c, 0.25);
    // in a close shot the cloud stays thin enough to show the face behind it
    const room = clamp(K.room(to) / (0.8 * s), 0.3, 1);
    K.run(dur, (t, dt, u, st) => {
      const head = clamp(t / fl), tail = clamp((t - dur * 0.7) / (dur * 0.3));
      if (head > tail) {
        const pts = []; for (let i = 0; i <= 8; i++) pts.push(mix(from, to, lerp(tail, head, i / 8)));
        K.B.strip(pts, q => (0.015 + 0.1 * lerp(tail, head, q)) * s, 0.5, { color: c, gain: 1.3, style: STREAM, add: 0, k: 0.7, tile: 2 });
      }
      for (let i = 0, n = K.rate(st, 160, dt); i < n; i++) {
        const g = K.shape(C.mote, from, mul(r.cone(d, 0.08), L / fl * r.range(0.8, 1.2)), r() < 0.5 ? c : grain, r.range(0.012, 0.025) * s, fl * 1.3, { lit: 0.7, gain: 1.1, grav: 1, fout: 0.3 });
        g.drag = 0.5;
      }
      for (let i = 0, n = K.rate(st, 24, dt, 'm'); i < n; i++) K.puff(from, mul(r.cone(d, 0.1), L / fl), haze, 0.18 * s, fl * 1.5, { from: 0.2, a: 0.35 * (0.5 + 0.5 * room), drag: 1.5, grav: -0.2, lit: 0.8, cell: C.mist });
      if (t > fl && !st.hit) {
        st.hit = true;
        K.cloud(to, [c, haze], 8, 0.3 * s * (0.5 + 0.5 * room), 1.3 * s, { a: 0.4 * (0.4 + 0.6 * room), life: 1.1, lit: 0.8, push: 0.15, dust: true });
        K.bits(C.mote, to, [grain, c], 30, 2.2, 0.01 * s, { spread: 3, life: 0.9, grav: 3, drag: 2, land: 1 });
      }
    });
  },
};
