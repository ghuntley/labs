// Brawling and slapstick: hits, slashes, stars, dust and broken things.
import { C, BOLT, dot, UP, GOLD, WHITE, SOLID, BEAM, BLADE, T, TAU, clamp, lerp, outCubic, outQuad, add, sub, mul, mix, norm, up, cross, color, pale, hue, palette } from './kit.js';

const HIT = color('#ffc040'), HEAVY = color('#ff8020'), STEEL = color('#bfe0ff'), SPARK = color('#ffb050'), EMBER = color('#ff4010');
const WOOD = palette(['#c89868', '#a87848', '#e0b888']), ROCK = palette(['#a09890', '#807870', '#b8b0a4']), GLASS = palette(['#c8ecff', '#e8f8ff', '#a0d0f0']);
const DUSTS = { stone: '#c8c0b0', wood: '#b89c80', metal: '#a0a0a0', tile: '#d8d0c4', carpet: '#c0b0a0', dirt: '#c0a080', grass: '#b8b088', mud: '#6a5038', sand: '#d8bc88', snow: '#f0f4ff', water: '#d8ecff', food: '#c89860', fabric: '#c0b8b0', paper: '#e8e0d0' };
const DUSTC = Object.fromEntries(Object.entries(DUSTS).map(([k, v]) => [k, color(v)]));
export const dustOf = (K, e) => e.c || DUSTC[e.surface || K.fx.surfaceAt(e.p)] || DUSTC.dirt;
const tinted = (e, pal) => (e.c ? [e.c, mul(e.c, 0.75), pale(e.c, 0.25)] : pal);
// Big things move faster but not in proportion, and take longer.
const sp = s => s ** 0.75;
const tm = s => (s > 1 ? s ** 0.3 : Math.max(0.6, s ** 0.2));

// A flat cartoon burst.
function pop(K, cell, p, c, size, life, o = {}) {
  return K.shape(cell, p, [0, 0, 0], c, size, life, { lit: 0, gain: 1.5, add: 0.1, k: 0.8, fin: 0, fout: 0.6, rot: K.r() * TAU, to: size * 1.25, grow: 3, pop: 0.05, ...o });
}

// Bursts stay inside the frame in a close shot.
const fit = (K, p, s, reach) => s * clamp(K.room(p) * 0.75 / (reach * s), 0.35, 1);

function impact(K, e, heavy) {
  const r = e.r, s = fit(K, e.p, e.s, heavy ? 1.25 : 0.85), c = e.c || (heavy ? HEAVY : HIT), p = e.at('chest'), life = heavy ? T.hitHeavySec : T.hitSec, push = 0.45 * s, k = heavy ? 1.5 : 1;
  const d = e.dir || r.dir();
  pop(K, heavy ? C.burst : C.burst2, p, c, 0.42 * s * k, life * 0.7, { push });
  pop(K, C.burst2, p, WHITE, 0.24 * s * k, life * 0.5, { push: push + 0.03, gain: 2.2, add: 0.3 });
  pop(K, C.spikes, p, pale(c, 0.4), 0.5 * s * k, life, { push, to: 0.85 * s * k, gain: 1.6, add: 0.4, pop: 0 });
  K.glow(p, c, 0.7 * s * k, life, { a: 0.6, gain: 1.6, push, fin: 0 });
  K.sparks(p, pale(c, 0.4), heavy ? 12 : 6, 7 * s * (heavy ? 1.2 : 1), { dir: d, spread: 1.1, size: 0.03 * s, life: life * 1.1, grav: 3, drag: 5, str: 0.04 * s, to: c });
  if (heavy) {
    K.ring(p, pale(c, 0.3), 0.3 * s, 1.4 * s, life, { cell: C.shock, gain: 1.8, push, a: 0.8 });
    if (e.dir) K.ring(p, c, 0.2 * s, 1.1 * s, life * 0.8, { n: e.dir, gain: 1.8 });
    K.cloud(p, DUSTC.stone, 3, 0.4 * s, 2 * s, { dust: true, a: 0.4, life: 0.5, dir: d, spread: 1.2 });
    for (let i = 0, n = K.n(3); i < n; i++) K.shape(C.star, p, mul(r.cone(norm(add(d, UP, 0.6)), 1), 4 * s), GOLD, 0.09 * s, 0.5, { lit: 0.2, gain: 1.5, drag: 3, grav: 4, spin: r.sym(10), pop: 0.08, push });
  }
}

// Stars circling a head.
export function dizzy(K, at, R, size, t, k, c = GOLD, n = 5) {
  for (let i = 0; i < n; i++) {
    const a = t * 4.5 + i / n * TAU, p = [at[0] + Math.cos(a) * R, at[1] + Math.sin(a * 2 + t) * size * 0.4, at[2] + Math.sin(a) * R];
    K.now(C.star, p, c, size * k, 1, { style: SOLID, add: 0, lit: 0.2, gain: 1.6, k: 0.9, rot: Math.sin(t * 5 + i) * 0.5 });
    K.now(C.glow, p, c, size * 1.8, 0.35 * k, { gain: 1.2 });
    if (!K.low) {
      const pts = []; for (let j = 0; j <= 6; j++) { const b = a - 0.9 + j * 0.15; pts.push([at[0] + Math.cos(b) * R, at[1] + Math.sin(b * 2 + t) * size * 0.4, at[2] + Math.sin(b) * R]); }
      K.B.strip(pts, q => size * 0.35 * q, q => 0.5 * q * k, { color: c, gain: 1.4, style: BEAM });
    }
  }
}
export const crown = b => { const h = Math.max(b.head, b.h * 0.09); return { at: up(b.top(), h * 0.8), R: Math.max(h * 2, b.h * 0.17), size: Math.max(h * 0.6, b.h * 0.055) }; };

function rubble(K, e, kind) {
  const box = e.size, surf = e.surface, W = K.fx.smashed;
  // beside a prop that is breaking for real, add only a little
  const extra = W && K.fx.time - W.t < 0.1 && Math.hypot(W.p[0] - e.p[0], W.p[2] - e.p[2]) < W.r;
  const s = extra ? e.s * 0.7 : e.s;
  if (surf === 'glass') kind = 'shard'; else if (surf === 'wood' && kind === 'rock' && box) kind = 'plank';
  const pal = tinted(e, kind === 'plank' ? WOOD : kind === 'shard' ? GLASS : surf === 'food' ? palette(['#b87838', '#d8a060']) : ROCK);
  const p = e.body ? e.body.chest() : !box && e.near ? up(e.base, 0.3 * s) : e.p;
  const dir = e.dir ? norm(add(e.dir, UP, 0.7)) : UP, v = 6 * sp(s), g = s > 1 ? s ** 0.5 : 1;
  const n = e.n(extra ? 5 : box ? 14 : 10), size = (kind === 'plank' ? 0.16 : 0.17) * s;
  K.chunks(kind, p, pal, n, v, size, { dir, spread: e.dir ? 0.9 : 1.2, box: box ? mul(box, 0.7) : null, rad: 0.3 * s, g, life: T.chunkRestSec * tm(s) });
  const cell = kind === 'plank' ? C.splinter : kind === 'shard' ? C.shard : C.chip;
  K.bits(cell, p, pal, 14, v * 1.1, 0.07 * s, { dir, spread: 1.2, grav: 12 * g, life: 1.2 * tm(s), rad: 0.3 * s, floor: e.floor, lit: kind === 'shard' ? 0.4 : 0.85, gain: kind === 'shard' ? 1.3 : 1 });
  if (kind === 'shard') {
    K.glitter(p, [pal[0], WHITE], 20, 4 * s, { size: 0.05 * s, life: 0.7, grav: 4, stars: 0.5 });
    K.glow(p, pal[0], 0.8 * s, 0.2, { a: 0.5 });
  } else {
    const dc = e.c ? pale(e.c, 0.3) : kind === 'plank' ? DUSTC.wood : DUSTC.stone;
    if (extra) return;
    K.cloud(p, dc, box ? 8 : 5, 0.6 * s, 2 * sp(s), { dust: true, a: 0.5, life: 1.1 * tm(s), rad: 0.5 * s, grav: -0.3 * sp(s) });
    if (e.alt < 3 * s && s > 1.5) K.dustRing([p[0], e.floor, p[2]], dc, 10, 1.8 * s, 0.6 * s, { life: 1.3 * tm(s), drag: 2.5 / tm(s) });
  }
}

export const COMBAT_FX = {
  hit: { fast: true, fn: (K, e) => impact(K, e, false) },
  hit_heavy: { fast: true, fn: (K, e) => impact(K, e, true) },

  bonk: { fast: true, fn(K, e) {
    const r = e.r, c = e.c || GOLD, p = e.body ? e.body.top() : e.p, s = fit(K, p, e.s, 1.3), push = 0.4 * s;
    pop(K, C.burst, p, c, 0.45 * s, 0.22, { push });
    pop(K, C.spikes, p, WHITE, 0.55 * s, 0.25, { push, to: 0.9 * s, add: 0.6, pop: 0 });
    K.ring(p, pale(c, 0.4), 0.2 * s, 0.9 * s, 0.3, { push, gain: 1.5 });
    for (let i = 0, n = Math.max(3, K.n(6)); i < n; i++) {
      const d = r.cone(UP, 1.3);
      K.shape(C.star, p, mul(d, r.range(2.5, 4.5) * s), i % 2 ? c : pale(c, 0.4), r.range(0.08, 0.14) * s, r.range(0.5, 0.8), { lit: 0.2, gain: 1.5, k: 0.9, drag: 3, grav: 5 * s, spin: r.sym(12), rot: r() * 3, pop: 0.1, push });
    }
  } },

  stars(K, e) {
    const b = e.body, dur = e.dur || T.starsSec, c = e.c || GOLD, s = e.s;
    K.run(dur, (t, dt, u) => {
      if (b && !b.shown) return b.alive ? undefined : false;
      const k = Math.min(outCubic(t / 0.2), clamp((dur - t) / 0.25));
      if (b) { const q = crown(b), z = K.legible(q.at, Math.max(b.k, 0.5), b.k < 0.8 ? 2.2 : 1.5); dizzy(K, q.at, q.R * z, q.size * z, t, k, c); }
      else dizzy(K, e.p, 0.35 * s, 0.1 * s, t, k, c);
    }, { key: b ? 'st' + (b.a.uid ?? b.a.id) : undefined });
  },

  impact(K, e) {
    const s = e.s, c = e.c || color('#fff0d0'), p = e.at('chest'), dc = dustOf(K, e);
    pop(K, C.spikes, p, c, 0.6 * s, 0.25, { to: 1.1 * s, push: 0.4 * s, add: 0.6, pop: 0 });
    K.glow(p, c, 0.8 * s, 0.2, { a: 0.6, push: 0.4 * s });
    K.ring(p, c, 0.2 * s, (e.radius || 1.3 * s), 0.35, { cell: C.shock, n: e.near ? UP : e.normal || e.dir, gain: 1.8, a: 0.8 });
    if (e.near) K.dustRing(e.base, dc, 8, 1.2 * s, 0.4 * s, { life: 0.8 * tm(s) });
    else K.cloud(p, dc, 5, 0.45 * s, 2.5 * sp(s), { dust: true, a: 0.45, life: 0.7 });
    K.bits(C.chip, p, [dc, mul(dc, 0.7)], 8, 5 * sp(s), 0.05 * s, { dir: e.normal || UP, floor: e.floor, life: 0.9 });
  },

  arrow_hit: { fast: true, fn(K, e) {
    const s = e.s, p = e.at('chest'), c = e.c || color('#fff0c0');
    pop(K, C.burst2, p, c, 0.3 * s, 0.15, { push: 0.3 * s });
    K.ring(p, c, 0.1 * s, 0.6 * s, 0.2, { push: 0.3 * s, a: 0.8 });
    K.bits(C.splinter, p, WOOD, 6, 4 * s, 0.07 * s, { floor: e.floor, life: 0.8, dir: e.normal || (e.dir ? mul(e.dir, -1) : UP) });
    K.cloud(p, DUSTC.wood, 2, 0.3 * s, 1 * s, { dust: true, a: 0.4, life: 0.5 });
  } },

  sparks: { fast: true, fn(K, e) {
    const s = e.s, c = e.c || SPARK, p = e.at('chest'), d = e.normal || e.dir;
    K.glow(p, c, 0.5 * s, 0.15, { gain: 2.5, fin: 0, push: 0.2 * s });
    K.glint(p, pale(c, 0.5), 0.5 * s, 0.15, { push: 0.25 * s });
    K.sparks(p, pale(c, 0.3), e.n(22), 7 * sp(s), { dir: d || UP, spread: d ? 1 : 1.8, size: 0.025 * Math.max(s, 0.6), life: 0.6 * tm(s), grav: 9, drag: 1.5, floor: e.floor, to: e.c ? mul(c, 0.6) : EMBER, str: 0.04, gain: 4, add: 0.7 });
  } },

  slash: { fast: true, fn(K, e) {
    const r = e.r, s = e.s, c = e.c || STEEL, p = e.at('chest'), life = T.slashSec * (e.dir ? 1 : 1.4);
    let ctr, A, Bv, R, sweep, a0;
    if (e.dir) {
      const f = norm([e.dir[0], e.dir[1] * 0.5, e.dir[2]], [0, 0, 1]), side = norm(cross(UP, f), [1, 0, 0]), upv = cross(f, side);
      const tilt = r.range(0.5, 1.2) * (r() < 0.5 ? 1 : -1) + (r() < 0.5 ? 0 : Math.PI);
      A = f; Bv = add(mul(side, Math.cos(tilt)), upv, Math.sin(tilt));
      // turn the sweep toward the viewer so it never shows edge on
      const toC = K.toCam(p), face = norm(sub(cross(toC, f), mul(f, dot(cross(toC, f), f))), Bv);
      Bv = norm(mix(Bv, mul(face, dot(face, Bv) < 0 ? -1 : 1), 0.65), Bv); R = 1.15 * s; ctr = add(p, f, -R * 0.75); sweep = 2.8; a0 = -1.4;
    } else {
      // a full spin
      const tilt = r.sym(0.15); A = norm([1, tilt, 0]); Bv = norm([0, -tilt, 1]); R = 1.1 * s; ctr = p; sweep = TAU * 1.05; a0 = r() * TAU;
    }
    const seed = r(), N = K.B.segs(e.dir ? 14 : 24);
    K.run(life, (t, dt, u) => {
      const head = outCubic(u * 1.8), tail = outQuad((u - 0.15) / 0.85), inner = [], outer = [], k = 1 - u * u;
      for (let i = 0; i <= N; i++) {
        const q = i / N, a = a0 + sweep * lerp(tail, head, q), d = add(mul(A, Math.cos(a)), Bv, Math.sin(a));
        const w = R * (0.12 + 0.5 * Math.sin(Math.PI * q * 0.85)) * (1 - u * 0.5);
        outer.push(add(ctr, d, R)); inner.push(add(ctr, d, R - w));
      }
      K.B.band(inner, outer, q => k * (0.2 + 0.8 * q), { color: c, gain: 2.6, style: BLADE, seed, add: 0.6 });
    });
  } },

  claw_marks(K, e) {
    const s = e.s, c = e.c || color('#fff4e0'), p = e.body ? e.body.chest() : e.near ? up(e.base, 0.35 * s) : e.p, v = K.view(p), flip = e.r() < 0.5 ? 1 : -1;
    const along = norm(add(mul(v.r, 0.7 * flip), UP, -0.7)), across = norm(cross(along, v.d));
    for (let i = -1; i <= 1; i++) {
      const o = add(add(p, across, i * 0.13 * s), v.d, 0.35 * s), L = (i ? 0.4 : 0.5) * s;
      K.run(0.4, (t, dt, u) => {
        const h = outCubic(u * 4), pts = [];
        for (let j = 0; j <= 8; j++) { const q = j / 8 * h; pts.push(add(add(o, along, (q - 0.5) * 2 * L), across, Math.sin(q * Math.PI) * 0.06 * s * flip)); }
        K.B.strip(pts, q => 0.045 * s * Math.sin(Math.PI * q) + 0.002, 1 - u * u, { color: c, gain: 2.4, style: BOLT, add: 0.7 });
      }, { delay: (i + 1) * 0.025 });
    }
    K.sparks(p, c, 8, 5 * s, { dir: along, spread: 0.6, size: 0.02 * s, life: 0.25, grav: 2 });
  },

  pickup: { fast: true, fn(K, e) {
    const r = e.r, s = e.s, c = e.c || GOLD, p = e.at('chest'), life = T.pickupSec;
    K.glow(p, c, 0.45 * s, life * 0.7, { to: 0.7 * s, a: 0.7, gain: 1.6, fin: 0 });
    K.glint(p, pale(c, 0.5), 0.55 * s, life * 0.7, { gain: 2.5, spin: 3 });
    K.ring(p, c, 0.15 * s, 0.6 * s, life * 0.7, { gain: 1.8, a: 0.9 });
    for (let i = 0, n = K.n(7); i < n; i++) {
      const d = r.dir(), star = i < 2;
      K.mote(p, [d[0] * 2.2 * s, Math.abs(d[1]) * 2.5 * s + 0.5, d[2] * 2.2 * s], i % 2 ? c : pale(c, 0.6), (star ? 0.13 : 0.06) * s, life * r.range(0.8, 1.4), { cell: star ? C.glint : C.mote, drag: 4, grav: 1.5, fin: 0 });
    }
  } },

  land_dust: { fast: true, fn(K, e) {
    const s = e.s, c = dustOf(K, e), p = e.at('feet'), big = s > 2.5;
    K.dustRing(p, c, e.n(big ? 12 : 7), 0.9 * s, 0.36 * s, { life: T.landSec * tm(s), a: big ? 0.55 : 0.5, drag: 3.5 / tm(s), r0: 0.2 * s });
    if (big) {
      K.ring(up(p, 0.1), pale(c, 0.3), 0.3 * s, 1.4 * s, 0.5, { n: UP, cell: C.shock, a: 0.35, gain: 0.8, lit: 0.6, add: 0.5 });
      K.bits(C.chip, up(p, 0.3), [mul(c, 0.7), mul(c, 0.5)], 8, 6 * sp(s), 0.04 * s, { floor: e.floor, rad: 0.3 * s, grav: 14 * sp(s) * 0.6, life: 1.2 });
    }
  } },

  dust(K, e) {
    const s = e.s, c = dustOf(K, e), p = e.at('feet'), t = tm(s);
    if (e.near || e.body) {
      K.dustRing(p, c, e.n(10), (e.radius || 1.4 * s), 0.5 * s, { life: 1.1 * t, a: 0.5, drag: 3 / t });
      K.cloud(up(p, 0.3 * s), c, 4, 0.6 * s, 1.2 * sp(s), { dust: true, flat: 0.8, a: 0.45, life: 1.2 * t, grav: -0.4 * sp(s), dir: e.dir });
    } else K.cloud(p, c, e.n(9), 0.55 * s, 2 * sp(s), { dust: true, a: 0.5, life: 1.1 * t, dir: e.dir, grav: -0.2 * sp(s) });
  },

  debris(K, e) { rubble(K, e, 'rock'); },
  splinters(K, e) { rubble(K, e, 'plank'); },
  shatter(K, e) { rubble(K, e, e.surface && e.surface !== 'glass' ? (e.surface === 'wood' ? 'plank' : 'rock') : 'shard'); },

  shockwave(K, e) {
    const R = e.radius || 3 * e.s, c = e.c || color('#fff0d8'), g = e.alt < 3 + R * 0.2 ? [e.p[0], e.floor + 0.08 + R * 0.005, e.p[2]] : null;
    const p = g || e.at('chest'), n = g ? UP : e.normal || null;
    if (e.dur && e.c && g) {
      // a warning on the ground that fills until the blow lands
      K.run(e.dur, (t, dt, u) => {
        const k = Math.min(1, t / 0.15), pulse = 0.75 + 0.25 * Math.sin(t * 14) * K.fx.calm;
        K.now(C.ring, p, c, R * 1.18, k * pulse, { n: UP, gain: 2.5, add: 0.6 });
        K.now(C.disc, p, c, R * 1.1, 0.25 * k, { n: UP, gain: 1.2, add: 0.5 });
        K.now(C.disc, up(p, 0.01), c, R * 1.1 * u, 0.4 * k, { n: UP, gain: 2, add: 0.6 });
      }, { end: () => K.ring(p, c, R * 0.6, R * 1.5, 0.35, { n: UP, cell: C.shock, gain: 2 }) });
      return;
    }
    const life = e.dur || clamp(0.35 + R * 0.03, 0.4, 1.4);
    K.ring(p, c, R * 0.1, R * 1.12, life, { n, cell: C.shock, gain: 2.2, a: 1.3, grow: 2 });
    K.ring(p, pale(c, 0.5), R * 0.1, R * 0.95, life * 0.9, { n, gain: 1.6, a: 0.6, grow: 2, delay: 0.05 });
    if (g) {
      const dc = e.c ? mix(dustOf(K, { ...e, c: null }), e.c, 0.3) : dustOf(K, e), sz = clamp(R * 0.16, 0.25, 8);
      K.dustRing(g, dc, clamp(8 + R * 1.5, 8, 28), R * 0.9, sz, { life: life * 1.8, drag: 3 / Math.max(0.6, life * 1.6), a: 0.45, r0: R * 0.08 });
      // a low wall of air riding the front
      const N = K.B.segs(32);
      K.run(life, (t, dt, u) => {
        const rr = R * (0.1 + 0.9 * outQuad(u)), h = sz * 1.6 * (1 - u * 0.6), lo = [], hi = [];
        for (let i = 0; i <= N; i++) { const a = i / N * TAU, x = g[0] + Math.cos(a) * rr, z = g[2] + Math.sin(a) * rr; hi.push([x, g[1], z]); lo.push([x, g[1] + h, z]); }
        K.B.band(lo, hi, 0.45 * (1 - u), { color: c, gain: 1.3, style: BLADE });
      });
    }
  },

  crack(K, e) {
    const s = e.s, R = e.radius || 1.3 * s, c = e.c || color('#1a1410'), n = e.normal;
    const p = n ? e.p : [e.p[0], e.near || e.alt < 3 ? e.floor : e.p[1], e.p[2]];
    K.mark(C.crack, p, c, R, e.dur || T.markSec, { y: p[1], n, a: 0.9, lit: e.c ? 0.3 : 1, gain: e.c ? 1.5 : 1, add: e.c ? 0.5 : 0 });
    if (!n) { K.dustRing(p, DUSTC.stone, 8, R, 0.35 * s * Math.max(1, R / s / 1.5)); K.chunks('rock', up(p, 0.1), ROCK, 6, 4 * sp(s), 0.1 * s, { rad: R * 0.4 }); }
  },

  roar(K, e) {
    const b = e.body, s = e.s, c = e.c || color('#fff4e0'), dur = e.dur || T.roarSec * tm(s), R = e.radius || 5 * s, r = e.r;
    const src = () => (b ? b.mouth() : e.p), dir = () => e.dir || (e.to ? norm(sub(e.to, src())) : b ? b.fwd : K.view(e.p).f);
    const waves = 5;
    // waves stop short of the lens, so a roar aimed at the camera stays readable
    const reach = (p, d) => {
      const toC = sub(K.cam, p), along = dot(toC, d), far = Math.min(R, 4 * s + R * 0.2);
      return along > 0 ? clamp(along * 0.55, 0.5 * s, Math.max(far, 0.5 * s)) : far;
    };
    for (let i = 0; i < waves; i++) K.after(i * dur / waves * 0.8 + 0.001, () => {
      const p = src(), d = dir(), life = 0.5 * tm(s), far = reach(p, d);
      const wide = Math.min(R * 0.4, 1.6 * s + R * 0.08, K.room(add(p, d, far * 0.7)) * 0.75 + 0.1 * s);
      const v = K.view(p), sx = d[0] * v.r[0] + d[2] * v.r[2], facing = Math.abs(dot(d, v.d));
      K.ring(add(p, d, 0.2 * s), c, 0.15 * s, wide, life, { n: d, cell: C.shock, v: mul(d, far / life), gain: 1.5, a: 0.2 + 0.55 * facing, grow: 2, add: 0.8 }).drag = 1;
      // seen side on, the wave reads as a curved front
      if (facing < 0.8) K.ring(add(p, d, 0.1 * s), c, 0.3 * s, wide * 1.3, life, { cell: C.arc, rot: Math.atan2(d[1], sx) - Math.PI / 2, v: mul(d, far / life), gain: 2, a: 0.8 * (1 - facing * 0.6), grow: 2, push: 0.2 * s }).drag = 1;
    });
    K.run(dur, (t, dt, u, st) => {
      const p = src(), d = dir(), n = K.rate(st, 40, dt), far = reach(p, d), life = 0.35 * tm(s);
      for (let i = 0; i < n; i++) { const m = K.spark(add(p, d, 0.2 * s), mul(r.cone(d, 0.45), far / life * r.range(0.8, 1.3)), c, 0.015 * s, life, { grav: 0, drag: 1, gain: 1.6, str: 0.04 * tm(s) }); m.a = 0.5; }
      if (K.rate(st, 10, dt, 'm')) K.puff(add(p, d, 0.3 * s), mul(r.cone(d, 0.3), Math.min(5 * sp(s), far * 1.5)), WHITE, 0.5 * s, 0.6, { cell: C.mist, a: 0.18, grav: 0 });
    });
    if (e.radius && e.alt < 30) { const g = [e.p[0], e.floor, e.p[2]]; K.dustRing(g, dustOf(K, { ...e, c: null }), 14, Math.min(R, 40) * 0.7, clamp(R * 0.1, 0.3, 5), { life: 1.4 * tm(s), drag: 2 / tm(s), a: 0.35 }); }
  },

  sound_rings(K, e) {
    const s = e.s, c = e.c || color('#ffe8a0'), p = e.body ? e.body.mouth() : e.near ? up(e.base, 0.3 * s) : e.p, r = e.r;
    const d = e.dir || (e.to ? norm(sub(e.to, p)) : null);
    const v = K.view(p);
    for (let i = 0; i < 3; i++) {
      if (d || i === 0) K.ring(p, c, 0.2 * s, (e.radius || 1.3 * s), 0.8, { delay: i * 0.16, n: d, v: d ? mul(d, 2.5 * s) : null, gain: 1.6, a: d ? 0.7 : 0.25, grow: 2, push: 0.4 * s });
      if (!d) for (const sd of [-1, 1]) K.shape(C.arc, add(p, v.r, sd * 0.15 * s), mul(v.r, sd * 1.3 * s), c, 0.2 * s, 0.6, { to: 0.5 * s, grow: 2, rot: -sd * Math.PI / 2, lit: 0, gain: 1.5, add: 0.5, a: 0.75, delay: i * 0.18, drag: 1.5, push: 0.4 * s, fout: 0.6 });
    }
    for (let i = 0, n = Math.max(2, K.n(4)); i < n; i++) K.shape(C.note, p, [r.sym(1.2) * s, r.range(1, 1.8) * s, r.sym(1.2) * s], i % 2 ? c : hue(c, 0.5, 0.7), 0.17 * s, 1.3, { lit: 0.2, gain: 1.5, drag: 1, pop: 0.2, delay: i * 0.15, rot: r.sym(0.3), turb: 0.4 * s, push: 0.4 * s });
  },
};
