// Fire, smoke, weather and the loose things of the world.
import { C, UP, GOLD, WHITE, PARTY, UPRIGHT, SMOKE, FIRE, SOLID, TONGUE, DUST, BEAM, WISP, BOLT, T, TAU, clamp, lerp, smooth, outCubic, outQuad, env, add, sub, mul, mix, dist, norm, up, basis, color, pale, vivid, hue, palette } from './kit.js';

const sp = s => (s > 1 ? s ** 0.7 : s ** 0.8);
const tm = s => (s > 1 ? s ** 0.3 : Math.max(0.6, s ** 0.25));
const SOOT = color('#3a3430'), GREY = color('#a8a4a0'), STEAM = color('#f4f6f8');
const pal = (e, d) => (e.c ? [e.c, mul(e.c, 0.75), pale(e.c, 0.3), hue(e.c, 0.04)] : d);
const GREENS = palette(['#5a9a30', '#7ab040', '#3e7a28', '#a8b040']), PINKS = palette(['#ff9ac0', '#ffc0d8', '#ff6a9a', '#fff0f4']);
const CRUMB = palette(['#b8742e', '#d89a50', '#8a5424']), WHITES = palette(['#ffffff', '#f0f0f4', '#e4e4ea']), PAPERS = palette(['#f4ecd8', '#e8dcc0', '#fffaf0']);

// Colours of a fire: flame, cooling flame, smoke.
export function fireOf(c) {
  if (!c) return { hot: [1, 0.55, 0.12], cool: [0.9, 0.22, 0.04], smoke: SOOT, spark: color('#ffb050'), magic: false };
  // enchanted fire burns bright: the given hue in its heart, a cooler one in the flames around it
  const v = vivid(c, 1.3), alt = vivid(hue(v, -0.12), 1.5);
  return { hot: v, alt, cool: mul(vivid(hue(v, 0.06)), 0.8), smoke: mix(mul(v, 0.25), [0.14, 0.14, 0.17], 0.7), spark: pale(alt, 0.4), magic: true };
}

// An enchanted blast: a dome of coloured flame over a heart packed with glitter.
function hexBlast(K, e, F, s, R, p, ground, o) {
  const r = e.r, t = tm(s), v = sp(s), D = Math.min(R, 2 * s) * (o.small ? 0.6 : s > 2.5 ? 1.1 : 0.9), life = 1.1 * t, calm = 0.6 + 0.4 * K.fx.calm;
  const g = ground ? [p[0], e.floor, p[2]] : up(p, -D * 0.5), view = K.view(p), tn = [F.hot, F.alt, pale(F.hot, 0.5), pale(F.alt, 0.5)];
  K.flash(p, F.alt, D * 1.8, 0.35 * t, 1.8, { push: D * 0.5, k: 0.2 });
  K.glow(p, F.alt, D * 2.6, life, { a: 0.45, gain: 1.6, push: D * 0.3, k: 0.2 });
  const N = K.low ? 4 : o.small ? 6 : 11, licks = Array.from({ length: N }, (_, i) => ({ x: (i / (N - 1)) * 2 - 1 + r.sym(0.08), z: r.sym(0.5), h: r.range(0.8, 1.25), seed: r(), c: i % 3 ? F.alt : F.hot }));
  const core = Array.from({ length: K.low ? 2 : 6 }, () => ({ o: [r.sym(0.45), r.range(0.15, 0.5), r.sym(0.3)], seed: r(), rot: r() * 6 }));
  K.run(life, (tt, dt, u) => {
    const grow = outCubic(u * 5), fade = 1 - smooth(0.45, 1, u), W = D * (0.4 + 0.6 * grow);
    for (const l of licks) {
      const dome = Math.sqrt(Math.max(0.1, 1 - l.x * l.x * 0.85)), h = D * (0.25 + 0.7 * dome) * l.h * grow * (0.5 + 0.5 * fade);
      const at = add(add(g, view.r, l.x * W * 0.9), view.f, l.z * W);
      K.now(C.glow, at, l.c, h, 0.8 * fade, { style: TONGUE, add: 0.55, gain: 3.4, upright: 0.95, aspect: 0.95, seed: l.seed, k: 1, soft: D * 0.2 });
    }
    const mid = up(g, D * 0.35 * grow);
    K.now(C.dot, up(g, D * 0.3 * grow), mul(F.hot, 0.4), W * 0.6, 0.7 * fade, { gain: 1, add: 0, k: 0, push: D * 0.5, aspect: 1.4 });
    for (const q of core) {
      const at = add(add(up(g, q.o[1] * W), view.r, q.o[0] * W), view.f, q.o[2] * W * 0.5);
      K.now(C.glitter, at, q.seed < 0.6 ? pale(F.hot, 0.3) : F.spark, W * 0.42, fade, { style: K.low ? 0 : DUST, gain: 3.6, k: 0.6, seed: q.seed, rot: q.rot + tt, push: D * 0.6 });
    }
    K.now(C.glow, mid, F.hot, W * 0.9, 0.4 * fade * calm, { gain: 1.6, push: D * 0.55, k: 0.1 });
  });
  for (let i = 0, n = K.n(o.small ? 5 : 12); i < n; i++) {
    const d = r.dir(); if (ground) d[1] = Math.abs(d[1]) * 1.2 + 0.2;
    K.flame(add(p, d, 0.3 * D), mul(d, r.range(1.5, 3) * D / t), i % 2 ? F.alt : F.hot, r.range(0.4, 0.7) * D, r.range(0.5, 0.9) * t, { to: F.cool, drag: 4 / t, grav: -2.5 * v, gain: 3, add: 0.6, delay: r() * 0.08, from: 0.4 });
  }
  K.glitter(p, tn, o.small ? 20 : 90, 4 * D / t, { size: 0.035 * D, life: 1.5 * t, drag: 2.5 / t, grav: 0.5 * v, gain: 3, dir: ground ? UP : null, spread: 1.5, stars: 0.15 });
  K.sparks(p, F.spark, o.small ? 10 : 24, 10 * v, { dir: ground ? UP : null, spread: 1.3, size: 0.03 * Math.sqrt(s) * (s > 1 ? 1.5 : 1), life: 0.8 * t, grav: 8 * v * 0.8, drag: 1.2, to: F.cool, floor: e.floor, str: 0.05 * Math.sqrt(s) });
  if (!o.small) for (let i = 0, n = K.n(7); i < n; i++) K.puff(add(up(g, D * 0.8), r.disc(D * 0.5)), [r.sym(0.5) * v, r.range(1.5, 3) * D / t, r.sym(0.5) * v], mix(F.smoke, F.hot, 0.15), r.range(0.6, 0.9) * D, r.range(1.4, 2.2) * t, { to: F.smoke, a: 0.35, drag: 1.5 / t, grav: -v, delay: 0.35 + r() * 0.3, fin: 0.25 });
  if (ground && !o.small) {
    const q = up(g, 0.08);
    K.ring(q, F.alt, R * 0.2, R * 1.3, 0.45 * t, { n: UP, cell: C.shock, gain: 2.2, a: 0.8 });
    K.ring(q, F.hot, R, R * 1.1, life, { n: UP, cell: C.glow, gain: 1.8, a: 0.7 });
    if (K.fx.surfaceAt(q) !== 'water') K.mark(C.scorch, q, F.hot, R * 0.7, 1.8, { y: e.floor + 0.02, a: 0.7, lit: 0, add: 1, gain: 2, end: mul(F.cool, 0.2), fout: 0.9 });
  }
  K.light(up(p, 0.5 * s), F.alt, 60 * Math.min(4, Math.sqrt(s)), 0.8, 14 * Math.max(1, s * 0.8));
}

function explode(K, e, o = {}) {
  const r = e.r, F = fireOf(e.c), s = e.radius ? clamp(lerp(e.s, e.radius / 1.6, 0.7), 0.2, 30) : e.s, R = e.radius || 1.6 * s;
  const v = sp(s), t = tm(s), ground = e.alt < R * 0.8;
  let p = ground ? up([e.p[0], e.floor, e.p[2]], Math.max(e.alt, 0.6 * s)) : e.at('chest');
  // a charge set in a wall or ceiling bursts out toward the viewer
  if (!ground && !e.body) p = add(p, K.toCam(p), Math.min(0.6 * s, dist(p, K.cam) * 0.2));
  K.fx.blast = { p, t: K.fx.time, r: R * 2 };
  if (F.magic) return hexBlast(K, e, F, s, R, p, ground, o);
  const big = s > 2.5 ? 1.25 : 1;
  K.flash(p, F.hot, 2.6 * s, 0.4 * t, 2.6, { push: s });
  K.glow(p, pale(F.hot, 0.4), 1 * s, 0.22, { to: 1.6 * s, gain: 4, push: s });
  K.glow(p, F.hot, 2.6 * s * big, 0.9 * t, { a: 0.4, gain: 1.8, push: s * 0.5 });
  for (let i = 0, n = K.n(o.small ? 8 : 18); i < n; i++) {
    const d = r.dir(); if (ground) d[1] = Math.abs(d[1]) * 1.1 + 0.15;
    K.flame(add(p, d, 0.3 * s), mul(d, r.range(2, 5.5) * s * big / t), F.hot, r.range(0.7, 1.2) * s * big, r.range(0.55, 1) * t, { to: F.cool, drag: 4 / t, grav: -2.5 * v, gain: 2.8, add: 0.5, delay: r() * 0.08, from: 0.4, push: ground ? 0 : 0.5 * s });
  }
  if (ground && !o.small && s > 2) {
    // a column of flame climbs out of a large blast
    for (let i = 0, n = K.n(8); i < n; i++) K.flame(add(p, r.disc(0.5 * s)), [r.sym(1) * v, r.range(5, 9) * s / t, r.sym(1) * v], F.hot, r.range(0.7, 1.1) * s, r.range(0.6, 1) * t, { to: F.cool, drag: 3 / t, grav: -2 * v, gain: 2.6, add: 0.55, delay: i * 0.03 });
  }
  for (let i = 0, n = K.n(o.small ? 4 : 12); i < n; i++) {
    const d = r.dir(); if (ground) d[1] = Math.abs(d[1]) + 0.2;
    K.puff(add(p, d, 0.5 * s), mul(d, r.range(1.5, 4) * s / t), mix(F.smoke, F.cool, 0.35), r.range(0.9, 1.5) * s, r.range(1.4, 2.4) * t, { to: F.smoke, a: 0.7, drag: 2.5 / t, grav: -1.2 * v, delay: 0.15 + r() * 0.2, fin: 0.15 });
  }
  K.sparks(p, F.spark, o.small ? 14 : 36, 11 * v, { dir: ground ? UP : null, spread: 1.4, size: 0.035 * Math.sqrt(s) * (s > 1 ? 1.5 : 1), life: 0.9 * t, grav: 8 * v * 0.8, drag: 1.2, to: F.cool, floor: e.floor, str: 0.05 * Math.sqrt(s) });
  K.ring(p, F.hot, 0.4 * s, R * 1.6, 0.35 * t, { cell: C.shock, gain: 2.2, a: 0.4, push: s * 0.5 });
  if (ground && !o.small) {
    const g = [p[0], e.floor + 0.08, p[2]];
    K.ring(g, F.hot, R * 0.2, R * 1.4, 0.45 * t, { n: UP, cell: C.shock, gain: 2.2, a: 0.8 });
    K.dustRing(g, mix(F.smoke, GREY, 0.4), 12, R * 1.3, 0.6 * s, { life: 1.3 * t, drag: 3 / t, a: 0.35 });
    if (K.fx.surfaceAt(g) !== 'water') {
      K.mark(C.scorch, g, [0.03, 0.025, 0.02], R * 0.9, T.markSec, { y: e.floor, a: 0.75 });
      K.mark(C.scorch, g, F.hot, R * 0.7, 1.5, { y: e.floor + 0.02, a: 0.8, lit: 0, add: 1, gain: 2, end: mul(F.cool, 0.2), fout: 0.9 });
    }
    K.chunks('rock', p, palette(['#403830', '#605850']), 8, 8 * v, 0.1 * s, { spread: 1.1 });
  }
  K.light(up(p, 0.5 * s), F.hot, 60 * Math.min(4, Math.sqrt(s)), 0.7, 14 * Math.max(1, s * 0.8));
}

function bolt(K, a, b, c, w, life, o = {}) {
  const r = K.r, L = dist(a, b), d = norm(sub(b, a)), seed = r() * 100, N = K.B.segs(clamp(L * 1.5, 10, 36));
  const main = K.jag(a, b, N, o.amp ?? 0.1, seed, 0.3), forks = [];
  for (let i = 0; i < (K.low ? 1 : o.forks ?? 4); i++) {
    const f = main[Math.floor(r.range(0.1, 0.75) * N)], to = add(f, r.cone(d, 0.8), L * r.range(0.15, 0.35));
    forks.push(K.jag(f, to, 8, 0.12, seed + i + 1));
  }
  const calm = K.fx.calm;
  K.run(life, (t, dt, u) => {
    // one strike and a softer return stroke
    const k = u < 0.25 ? 1 : u < 0.4 ? lerp(0.8, 0.35, calm) : u < 0.55 ? lerp(0.7, 0.9, calm) : (1 - u) / 0.45 * 0.7;
    K.B.strip(main, w * 5, 0.4 * k, { color: c, gain: 2, style: BEAM, k: 0.2 });
    K.B.strip(main, w, k, { color: c, gain: 4, style: BOLT });
    for (const f of forks) K.B.strip(f, q => w * 0.6 * (1 - q * 0.8), q => k * (1 - q * 0.7), { color: c, gain: 3, style: BOLT });
  });
}

// One firework shell bursting.
export function shell(K, p, c, R, kind) {
  const r = K.r, c1 = vivid(c || r.pick(PARTY)), c2 = r() < 0.5 ? vivid(hue(c1, 0.4)) : pale(GOLD, 0.3);
  kind ??= r.int(0, 3);
  const drag = 2, v = R * drag * 1.1, life = 1.8, sz = R * 0.016, n = K.n(kind === 1 ? 70 : 120);
  K.flash(p, c1, R * 0.9, 0.5, 2.2, { push: 0 });
  K.glow(p, c1, R * 1.3, 1.2, { a: 0.25, gain: 1.2, push: 0 });
  const [u, w] = basis(norm(add(K.toCam(p), r.dir(), 0.6)));
  for (let i = 0; i < n; i++) {
    let d, col = c1, k = 1;
    if (kind === 1) { const a = i / n * TAU; d = add(mul(u, Math.cos(a)), w, Math.sin(a)); }
    else { const y = 1 - 2 * (i + 0.5) / n, q = Math.sqrt(1 - y * y), a = i * 2.39996; d = [q * Math.cos(a), y, q * Math.sin(a)]; }
    if (kind === 2 && i % 2) { col = c2; k = 0.6; }
    if (kind === 3) col = vivid(GOLD);
    const willow = kind === 3;
    K.spark(p, mul(d, v * k * r.range(0.92, 1.05)), pale(col, 0.3), sz * r.range(0.8, 1.3), life * (willow ? 1.5 : 1) * r.range(0.75, 1.15), { drag, grav: R * (willow ? 0.35 : 0.18), str: willow ? 0.4 : 0.22, to: col, gain: 5, end: 0.6 });
    if (i % 3 === 0) { const m = K.mote(add(p, d, R * k * r.range(0.6, 0.95)), [0, -R * 0.1, 0], pale(col, 0.5), sz * 1.6, r.range(0.5, 1), { twinkle: 25, delay: life * r.range(0.4, 0.7), gain: 4 }); m.grav = R * 0.1; }
  }
  if (kind === 1) for (let i = 0, m = K.n(30); i < m; i++) K.spark(p, mul(r.dir(), v * 0.5), c2, sz, life * 0.8, { drag, grav: R * 0.15, str: 0.15, gain: 5 });
  K.puff(p, [0, 0, 0], mix(c1, GREY, 0.7), R * 0.8, 3, { cell: C.mist, a: 0.15, delay: 0.4, fin: 0.3, lit: 0.6, k: 0.2 });
}

const heartAt = t => [16 * Math.sin(t) ** 3 / 16, (13 * Math.cos(t) - 5 * Math.cos(2 * t) - 2 * Math.cos(3 * t) - Math.cos(4 * t) + 2) / 16];

function scatter(K, e, cell, cols, o) {
  const s = e.s, v = sp(s), p = e.body ? e.at(o.at || 'chest') : e.near && !o.low ? up(e.base, 0.3 * s) : e.p;
  const size = o.size * (s > 1 ? s ** 0.6 : s ** 0.8), n = e.n(o.n * (s > 1 ? Math.min(3, s ** 0.6) : 1));
  K.flutter(cell, p, pal(e, cols), n, (o.v || 4) * v, size, { floor: e.floor, rad: (o.rad || 0.3) * s, dir: e.dir || UP, spread: o.spread ?? 1.8, grav: (o.g || 1.6) * Math.sqrt(v), sway: 0.6 * v, life: (o.life || 2.8) * tm(s), drag: 2.6, ...o.x });
  return p;
}

export const WORLD_FX = {
  explosion(K, e) { explode(K, e); },

  fireball(K, e) {
    if (!e.to) return explode(K, e, { small: true });
    const r = e.r, F = fireOf(e.c), s = e.s, from = e.body ? e.body.hand() : e.p, dur = e.dur || clamp(dist(from, e.to) / 18, 0.3, 1.5), arc = dist(from, e.to) * 0.12;
    const at = u => up(mix(from, e.to, u), Math.sin(Math.PI * u) * arc);
    K.run(dur, (t, dt, u, st) => {
      const p = at(u);
      K.now(C.glow, p, F.hot, 1.4 * s, 0.8, { gain: 2 }); K.now(C.fireball, p, F.hot, 0.5 * s, 1, { style: FIRE, add: 0.6, gain: 3, rot: t * 8, t: 0.1 });
      for (let i = 0, n = K.rate(st, 70, dt); i < n; i++) K.flame(at(Math.max(0, u - r() * dt / dur)), mul(r.dir(), 0.5 * s), F.hot, 0.45 * s, 0.4, { to: F.cool, from: 1 });
      if (K.rate(st, 15, dt, 'm')) K.puff(p, [0, 0.5, 0], F.smoke, 0.5 * s, 1, { a: 0.4 });
    }, { end: () => { const fl = K.ground(e.to); explode(K, { ...e, p: e.to, body: null, floor: fl, alt: e.to[1] - fl, at: () => e.to }); } });
  },

  fire_breath(K, e) {
    const r = e.r, F = fireOf(e.c), b = e.body, dur = e.dur || T.breathSec;
    // a hatchling's puff is still a good mouthful
    const s = b ? Math.max(e.s, b.k * 0.9, 0.3) : e.s, reach = e.radius || (e.to ? dist(e.at('mouth'), e.to) : 4 * s);
    const src = () => (b ? b.mouth() : e.p);
    K.light(add(src(), b ? b.fwd : UP, reach * 0.4), F.hot, 30, dur, reach * 3 + 4);
    // the jet travels and turns with a breather on the move
    const aim = () => (b ? norm(add(b.gaze(), [0, 0.12, 0])) : K.view(e.p).r), head = d => Math.atan2(d[0], d[2]);
    const live = [...src(), head(e.dir || aim())], ride = q => { if (b && !e.to) q.ride(live); return q; };
    if (b && !e.to) K.run(dur + 1.3, () => { if (!b.alive) return false; const p = src(); live[0] = p[0]; live[1] = p[1]; live[2] = p[2]; if (!e.dir) live[3] = head(aim()); });
    K.run(dur, (t, dt, u, st) => {
      if (b && !b.shown) return false;
      const p = src(), d = e.to ? norm(sub(e.to, p)) : e.dir || aim(), k = env(u, 0.1, 0.25);
      const life = 0.55, v = reach / life * 1.5;
      K.now(C.glow, add(p, d, 0.1 * s), F.hot, 0.5 * s, 0.8 * k, { gain: 2.5, push: 0.1 * s });
      // an unbroken jet out of the mouth
      const L = reach * 0.75 * outCubic(t / 0.3), jet = [0, 0.25, 0.5, 0.75, 1].map(q => add(p, d, L * q));
      K.B.strip(jet, q => reach * (0.02 + 0.13 * q) * k, q => k * (1 - q * q) * 0.9, { color: F.hot, colorAt: q => mix(F.hot, F.cool, q), gain: 2.6, style: WISP, k: -6, tile: 2 / reach, add: 0.7 });
      K.B.strip(jet, q => reach * (0.015 + 0.05 * q) * k, q => k * (1 - q), { color: pale(F.hot, 0.3), gain: 2.6, style: BEAM });
      for (let i = 0, n = K.rate(st, 130 * k + 10, dt); i < n; i++) {
        const vel = mul(r.cone(d, 0.14), v * r.range(0.8, 1.1));
        ride(K.flame(add(p, vel, r() * dt), vel, F.hot, reach * r.range(0.09, 0.16), life * r.range(0.8, 1.2), { from: 0.15, to: F.cool, drag: 1.5, grav: -reach * 0.4, gain: 2.5, add: 0.55, a: 0.75 }));
      }
      for (let i = 0, n = K.rate(st, 30, dt, 's'); i < n; i++) ride(K.spark(p, mul(r.cone(d, 0.3), v), F.spark, 0.02 * Math.max(s, 0.5), 0.7, { grav: -1, drag: 1.5, to: F.cool }));
      if (K.rate(st, 12, dt, 'm')) ride(K.puff(add(p, d, reach * 0.8), mul(d, v * 0.2), F.smoke, reach * 0.22, 1.2, { a: 0.4, grav: -1.5 * s, fin: 0.3 }));
    });
  },

  lightning(K, e) {
    const c = vivid(e.c || color('#a8c0ff')), s = e.s;
    let a, b, hit = true;
    if (e.to) { a = e.at('chest'); b = e.to; }
    else if (e.alt > 15) {
      // called high in the sky: a bolt through that point
      hit = e.alt < 49; a = up(e.p, 25); b = hit ? [e.p[0] + e.r.sym(6), e.floor, e.p[2]] : [e.p[0] + e.r.sym(10), e.p[1] - 30, e.p[2]];
    }
    else { b = e.p; a = [b[0] + e.r.sym(10), b[1] + 70, b[2] + e.r.sym(10)]; }
    const L = dist(a, b), far = dist(K.cam, b), w = Math.max(0.12 * s * (e.to ? 1 : 2), far * 0.006, L * 0.006);
    bolt(K, a, b, c, w, e.dur || 0.6);
    K.flash(mix(a, b, 0.3), c, L * 0.4, 0.5, 1.5, { push: 0, cell: C.glow });
    if (hit) {
      const k = e.to ? s : Math.max(s, 2);
      K.flash(b, c, 3 * k, 0.5, 3); K.sparks(b, pale(c, 0.5), 30, 10 * sp(k), { dir: UP, spread: 1.4, size: 0.04 * k, life: 0.7, to: c });
      K.ring(up(b, 0.1), c, 0.5 * k, 4 * k, 0.5, { n: e.to ? null : UP, cell: C.shock, gain: 2 });
      K.light(up(b, 3), c, 120, 0.5, 30 * k);
    }
  },

  flash(K, e) {
    // a press photographer's bulb
    const s = e.s, c = e.c || color('#eef4ff'), p = e.at('chest'), F = K.fx;
    const busy = F.clock - (F.lastBulb ?? -9) < 0.12, k = (0.25 + 0.75 * F.calm) * (busy ? 0.5 : 1); F.lastBulb = F.clock;
    const life = e.dur || 0.22, z = Math.max(s, 0.3) * 1.3;
    K.glow(p, c, 0.4 * z, life, { cell: C.halo, gain: 4 * k + 0.5, a: 0.4 + 0.6 * k, fin: 0, fout: 0.9, to: 0.7 * z });
    K.glow(p, c, 1.1 * z, life * 0.8, { cell: C.flare, gain: 4 * k + 0.5, a: 0.4 + 0.6 * k, fin: 0, fout: 0.9, k: 1 }).rot = e.r.sym(0.2);
    K.glow(p, c, 1.4 * z, life * 1.6, { gain: 1.4, a: 0.3 * k, fin: 0 });
    if (s >= 1.5) K.light(p, c, 40 * s, 0.25, 15 * s);
  },

  smoke_puff(K, e) {
    const s = e.s, t = tm(s), p = e.body ? e.body.mid() : e.near ? up(e.base, 0.4 * s) : e.p;
    // smoke called with a blast waits for the fire to burn down
    const B = K.fx.blast, after = !e.c && B && K.fx.time - B.t < 0.2 && dist(B.p, p) < B.r + s, c = e.c || (after ? mix(GREY, SOOT, 0.6) : GREY);
    K.cloud(p, [c, mul(c, 0.85), pale(c, 0.2)], e.n(10), 0.65 * s, 1.8 * s / t, { a: after ? 0.55 : 0.7, life: 1.5 * t, drag: 3 / t, grav: -0.7 * sp(s), dir: e.dir, lit: e.c ? 0.7 : 1, push: 0.2 * s, delay: after ? 0.4 : 0 });
  },
  steam_puff(K, e) {
    const s = e.s, c = e.c || STEAM, t = tm(s), p = e.at('mouth'), d = e.dir || (e.body ? e.body.fwd : UP);
    K.cloud(p, c, e.n(10), 0.55 * s, 4 * s / t, { dir: d, spread: e.dir || e.body || e.near ? 0.4 : 1.2, a: 0.55, life: 1.1 * t, drag: 3.5 / t, grav: -1.2 * sp(s), from: 0.25, stagger: 0.15, lit: 0.85, rad: 0.1 * s });
  },
  snow_puff(K, e) {
    const s = e.s, c = e.c || color('#f4f8ff'), p = e.at('feet');
    K.cloud(up(p, 0.2 * s), c, 8, 0.5 * s, 2.2 * sp(s), { flat: 0.8, a: 0.7, life: 1, grav: 0.5, lit: 0.9 });
    K.bits([C.flake, C.mote], up(p, 0.2 * s), [c], e.n(20), 4 * sp(s), 0.04 * s, { floor: e.floor, grav: 5, drag: 1.5, spread: 1.1, lit: 0.7, gain: 1.2 });
  },
  flour_puff(K, e) {
    const s = e.s, c = e.c || color('#fbf6ec'), t = tm(s), p = e.body ? e.body.mid() : e.near ? up(e.base, 0.4 * s) : e.p;
    K.cloud(p, [c, mul(c, 0.9)], 14, 0.75 * s, 2.6 * s / t, { a: 0.8, life: 1.8 * t, drag: 3 / t, grav: 0.15, lit: 0.9, rad: 0.4 * s, dir: e.dir });
    K.cloud(p, c, 5, 1.2 * s, 1.2 * s / t, { cell: C.mist, a: 0.35, life: 2.6 * t, k: 0.3, grav: 0.1 });
    K.bits(C.mote, p, [c], e.n(30), 4 * sp(s), 0.025 * Math.sqrt(s), { floor: e.floor, grav: 3, drag: 2, spread: 1.8, life: 1.6, land: 1 });
  },

  smoke_heart(K, e) {
    const r = e.r, c = e.c || color('#ff80b0'), s = e.s;
    // sit on a heart the scene already draws, when there is one
    const twin = K.fx.near(e.p, 1.5, t => /heart/.test(t.kind || t.model || ''));
    let ctr = e.at('chest'), W = 0.5 * s, H = 0.47 * s, side = K.view(ctr).r, grow = 0.9;
    if (twin) { ctr = up(twin.pos, 2.5); W = 2.8; H = 2.6; side = [Math.cos(twin.yaw || 0), 0, -Math.sin(twin.yaw || 0)]; grow = 1.5; }
    else ctr = up(ctr, H * 0.5);
    const dur = e.dur || (twin ? 5 : 3.2), fwd = [side[2], 0, -side[0]], from = up(ctr, -H * 1.6);
    const at = (a, k = 1) => { const [x, y] = heartAt(a); return add(add(ctr, side, x * W * k), UP, y * H * k); };
    // a dragon standing by breathes it out
    const dr = !e.body && K.fx.near(e.p, 8 + W * 4, t => t.char === 'dragon' && t.visible !== false, 'actors');
    if (dr) {
      const D = K.fx.body(dr), tip = at(Math.PI), warm = color('#ffa070');
      K.run(grow * 1.1, (t, dt, u, st) => {
        if (!D.shown) return false;
        const m = D.mouth(), L = dist(m, tip) || 1, fl = 0.45, k = env(u, 0.1, 0.3);
        for (let i = 0, n = K.rate(st, 60 * k, dt); i < n; i++) {
          const to = at(Math.PI + r.sym(1.2), r.range(0.5, 1)), v = mul(sub(to, m), 1 / fl * r.range(0.9, 1.1));
          K.puff(add(m, v, r() * dt), v, warm, W * 0.28, fl * 1.3, { from: 0.25, to: pale(c, 0.2), a: 0.6, drag: 0, grav: 0, lit: 0.3, gain: 1.8, add: 0.2, wind: 0, fin: 0.1, fout: 0.4 });
        }
        for (let i = 0, n = K.rate(st, 30 * k, dt, 'f'); i < n; i++) K.flame(m, mul(r.cone(norm(sub(tip, m)), 0.15), L / fl), warm, W * 0.16, fl * 0.6, { from: 0.3, to: c, drag: 0, grav: 0, gain: 2.4 });
        K.now(C.glow, m, warm, W * 0.4, 0.6 * k, { gain: 2, push: 0.5 });
      });
    }
    const n = Math.max(18, K.n(44)), puffs = [];
    for (let i = 0; i < n; i++) puffs.push({ a: Math.PI + (i / n - 0.5) * TAU, k: i % 5 ? r.range(0.95, 1.05) : r.range(0.4, 0.8), z: r.sym(0.12) * W, sz: W * r.range(0.24, 0.34), rot: r() * 6, cell: C.smoke0 + (i % 4), ph: r() * 6, d: r.dir() });
    // puffs stream up from below and take their places, from the tip outward
    K.run(dur, (t, dt, u, st) => {
      const out = smooth(0.7, 1, u), beat = 1 + 0.04 * Math.sin(t * 5);
      for (const q of puffs) {
        const lag = Math.abs(q.a - Math.PI) / Math.PI * grow * 0.5, g = outCubic((t - lag) / grow);
        if (g <= 0) continue;
        let p = add(at(q.a, q.k * beat * (1 + out * 0.3)), fwd, q.z);
        p = twin ? mix(dr ? at(Math.PI) : from, p, 0.3 + 0.7 * g) : mix(from, p, g);
        p = add(up(p, out * H * 0.5 + Math.sin(t * 1.5 + q.ph) * 0.02 * W), q.d, out * W * 0.3);
        K.now(q.cell, p, mix(c, WHITE, 0.15 + 0.15 * Math.sin(q.ph)), q.sz * (0.4 + 0.6 * g) * (1 + out * 0.6), (twin ? 0.45 : 0.85) * (1 - out) * Math.min(1, g * 3), { style: SMOKE, add: 0.1, lit: 0.4, gain: 1.9, rot: q.rot + t * 0.3, k: 0.6, t: 0.15 + out * 0.8 });
      }
      const k = smooth(0.3, 1, t / grow) * (1 - out);
      K.now(C.glow, ctr, c, W * 1.8, 0.3 * k, { gain: 1.2 });
      if (!twin) {
        const pts = []; for (let i = 0; i <= 40; i++) pts.push(at(i / 40 * TAU, beat));
        K.B.strip(pts, W * 0.1, 0.35 * k, { color: pale(c, 0.3), gain: 2, style: BEAM });
      }
      for (let i = 0, m = K.rate(st, 25 * k, dt); i < m; i++) K.mote(at(r() * TAU, r.range(0.9, 1.2)), mul(r.dir(), W * 0.3), r() < 0.5 ? pale(c, 0.5) : WHITE, W * r.range(0.03, 0.08), 1, { cell: r() < 0.4 ? C.glint : C.mote, twinkle: 12, grav: -W * 0.2 });
      if (K.rate(st, 10 * k, dt, 'w')) K.puff(at(r() * TAU), [0, W * 0.3, 0], pale(c, 0.3), W * 0.3, 1.5, { a: 0.25, lit: 0.5, cell: C.mist, k: 0.3 });
    });
    if (!twin) for (let i = 0; i < 6; i++) K.puff(from, [r.sym(0.3) * W, H * 2, r.sym(0.3) * W], c, W * 0.35, 0.8, { a: 0.5, lit: 0.5, delay: i * 0.06, drag: 1.5 });
  },

  stink(K, e) {
    const r = e.r, s = e.s, c = e.c || color('#9ab83a'), p = e.body ? e.body.mid() : e.near ? up(e.base, 0.3 * s) : e.p, dur = e.dur || 1.6;
    const room = clamp(K.room(p) / (1.6 * s), 0.4, 1);
    K.cloud(up(p, 0.2 * s), [c, hue(c, 0.05, 0.8), mul(c, 0.7)], 9, 0.55 * s * room, 1.2 * s * room, { a: 0.4 * (0.5 + 0.5 * room), life: 2, grav: -0.4 * s, lit: 0.6, gain: 1.1, rad: 0.4 * s * room, stagger: 0.3 });
    for (let i = 0, n = Math.max(3, K.n(6)); i < n; i++) {
      const q = K.shape(C.stink, add(p, r.disc(0.5 * s * room)), [0, 0.6 * s * room, 0], pale(c, 0.15), 0.3 * s * room, 1.6, { lit: 0.4, gain: 1.3, a: 0.85, fin: 0.25, fout: 0.5, delay: i * dur / n * 0.6, to: 0.42 * s * room, aspect: 0.8 });
      q.mode = UPRIGHT; q.str = 0.8; q.flip = i % 2;
    }
    flies(K, up(p, 0.5 * s), 0.5 * s, 0.05 * Math.max(s, 0.6), 4, dur + 1);
  },

  firework(K, e) {
    const R = e.radius || 4.5 * e.s;
    if (e.to) {
      const from = e.p, dur = e.dur || 1;
      K.run(dur, (t, dt, u, st) => { const p = mix(from, e.to, outQuad(u)); for (let i = 0, n = K.rate(st, 80, dt); i < n; i++) K.spark(p, [e.r.sym(1), -2, e.r.sym(1)], GOLD, R * 0.02, 0.5, { grav: 3 }); K.now(C.glow, p, GOLD, R * 0.15, 1, { gain: 3 }); }, { end: () => shell(K, e.to, e.c, R) });
    } else shell(K, e.alt < R * 0.5 && !e.radius ? up(e.p, R * 2.5) : e.p, e.c, R);
    K.light(e.to || e.p, e.c || GOLD, 300, 1, R * 5);
  },

  confetti(K, e) {
    const s = e.s, p = e.body ? up(e.body.top(), 0.2) : e.near ? up(e.base, 0.3 * s) : e.p, v = sp(s);
    const cols = e.c ? [e.c, pale(e.c, 0.4), hue(e.c, 0.08), WHITE] : PARTY;
    K.flutter(C.confetti, p, cols, e.n(70 * Math.min(3, Math.max(0.6, s))), 6 * v, 0.045 * (s > 1 ? s ** 0.6 : Math.max(s, 0.6)), { floor: e.floor, spread: e.near ? 0.7 : 1.9, dir: e.dir || UP, grav: 2.4 * Math.sqrt(v), drag: 2.8, tumble: 12, sway: 0.5 * v, life: 3 * tm(s), rad: 0.3 * s, lit: 0.5, gain: 1.2 });
    K.glitter(p, [GOLD, WHITE], 14, 4 * v, { size: 0.04 * v, life: 0.8 });
  },
  leaves(K, e) { scatter(K, e, [C.leaf, C.leaf2], GREENS, { n: 26, size: 0.1, v: 3.5 }); },
  petals(K, e) { const p = scatter(K, e, C.petal, PINKS, { n: 40, size: 0.06, v: 3, g: 1.1, life: 3.4, rad: 0.6, x: { lit: 0.55, gain: 1.15, stagger: 0.3 } }); K.glitter(p, [color('#ffc0d8'), WHITE], 10, 2 * e.s, { size: 0.035 * e.s }); },
  feathers(K, e) {
    const p = scatter(K, e, C.feather, WHITES, { n: 18, size: 0.1, v: 3.5, g: 0.9, life: 3.2, spread: 3, x: { sway: 0.9, tumble: 4, drag: 3.5 } });
    K.cloud(p, e.c || WHITE, 4, 0.4 * e.s, 1.5 * e.s, { a: 0.4, life: 0.6 });
  },
  paper_burst(K, e) { scatter(K, e, [C.paper, C.paper, C.confetti], PAPERS, { n: 18, size: 0.13, v: 5, g: 2.2, spread: 1.3, x: { lit: 0.8 } }); },

  coins(K, e) {
    const r = e.r, s = e.s, c = e.c || GOLD, p0 = e.at('chest');
    // in a close shot they hop out and settle on whatever lies beneath
    const small = s < 0.8, v = small ? Math.sqrt(s) * 0.75 : sp(s), floor = small ? Math.max(e.floor, p0[1] - 0.5 * s) : e.floor;
    // spill out on the near side of the purse that held them
    const p = small ? add(p0, K.view(p0).f, 0.45 * s) : p0;
    for (let i = 0, n = K.n(e.n(16)); i < n; i++) {
      const q = K.shape(C.coin, p, mul(r.cone(e.dir || (small ? norm(add(UP, K.view(p0).f, 0.6)) : UP), small ? 1.2 : 0.7), r.range(3, 6) * v), c, 0.08 * s, r.range(1.6, 2.4), { grav: 12, drag: 0.3, lit: 0.4, gain: 1.4, k: 1, floor: floor + 0.03 * Math.min(1, s), bounce: 0.45, tumble: 16, sway: 0, delay: r() * 0.1 });
      q.spin = 0;
    }
    K.glitter(up(p, 0.4 * s), [c, WHITE], small ? 10 : 14, 3 * s, { size: 0.05 * s, stars: 0.6, life: 0.8 });
    K.glow(p, c, 0.6 * s, 0.4, { a: small ? 0.3 : 0.5 });
  },

  crumbs(K, e) {
    const s = e.s, v = sp(s), cols = pal(e, CRUMB), p = e.body ? e.body.mouth() : e.p;
    K.bits([C.crumb, C.chip], p, cols, e.n(18 * Math.min(3, Math.max(1, s * 0.6))), 3.5 * v, 0.045 * (s > 1 ? s ** 0.75 : Math.max(s, 0.5)), { floor: e.floor, spread: e.dir ? 0.8 : 1.5, dir: e.dir || UP, grav: 10 * (s > 1 ? s ** 0.4 : 1), life: 1.4 * tm(s), rad: 0.15 * s });
    if (s >= 1.5) {
      K.chunks('lump', p, cols, 6 + s * 2, 5 * v, 0.07 * s, { rad: 0.3 * s, spread: 1.5, dir: e.dir || UP, g: s ** 0.3, life: 3 });
      K.cloud(p, pale(cols[0], 0.3), 6, 0.4 * s, 1.5 * v, { dust: true, a: 0.4, life: 1.2 * tm(s), rad: 0.3 * s });
    } else K.puff(p, [0, 0.2, 0], pale(cols[0], 0.4), 0.2 * s, 0.5, { dust: true, a: 0.3 });
  },

  doves(K, e) {
    const r = e.r, s = e.s, c = e.c || WHITE, p = e.at('chest'), n = Math.round(clamp(e.n(5 + 4 * s) * Math.max(0.5, K.fx.density), 3, 30));
    const birds = [], size = 0.3 * clamp(s, 0.6, 1.6) * K.legible(p, 1.5, 1.8);
    // released off to one side, the flock crosses the view
    const F = K.fx.camFwd, D = dist(p, K.cam), near = sub(add(K.cam, F, D), p), off = !e.dir && Math.hypot(near[0], near[2]) > K.room(p) * 0.6;
    const to = sub(add(K.cam, F, Math.max(D * 1.6, 12)), p), base = off ? Math.atan2(to[2], to[0]) : r() * TAU;
    for (let i = 0; i < n; i++) {
      const a = base + r.sym(off ? 0.6 : 1.6), d = e.dir ? r.cone(e.dir, 0.6) : norm([Math.cos(a), off ? r.range(0.3, 0.7) : r.range(0.5, 1.2), Math.sin(a)]);
      birds.push({ p: add(p, r.dir(), 0.4 * s * r()), v: mul(d, r.range(3, 5.5) * (off ? 1.5 : 1)), ph: r() * 6, f: r.range(16, 22), wait: r() * 0.5, turn: r.sym(1.2), k: r.range(0.8, 1.2) });
    }
    const dur = e.dur || 4;
    K.run(dur, (t, dt, u) => {
      for (const b of birds) {
        if (t < b.wait) continue;
        const cs = Math.cos(b.turn * dt), sn = Math.sin(b.turn * dt), acc = 1 + 0.5 * dt;
        b.v = [(b.v[0] * cs - b.v[2] * sn) * acc, b.v[1] + Math.sin(t * 2 + b.ph) * dt, (b.v[0] * sn + b.v[2] * cs) * acc];
        b.p = add(b.p, b.v, dt);
        const fl = Math.sin(t * b.f + b.ph), k = Math.min(1, (t - b.wait) * 6) * clamp((1 - u) * 4);
        const q = K.now(fl > 0 ? C.bird0 : C.bird1, b.p, c, size * b.k * (0.5 + 0.5 * k), k, { style: SOLID, add: 0, lit: 0.7, gain: 1.2, k: 0.3, aspect: 0.8 + 0.3 * Math.abs(fl) });
        q.rot = Math.sin(t * 3 + b.ph) * 0.25;
      }
    });
    K.flutter(C.feather, p, [c], 8, 2.5, 0.08, { floor: e.floor, grav: 0.9, spread: 3 });
  },
};

export function flies(K, c, R, size, n, dur) {
  const ph = Array.from({ length: n }, () => K.r() * 10);
  K.run(dur, (t, dt, u) => { for (let i = 0; i < n; i++) fly(K, c, R, size, t, ph[i], env(u, 0.1, 0.2)); });
}
export function fly(K, c, R, size, t, ph, k) {
  const p = [c[0] + Math.sin(t * 3.1 + ph) * R + Math.sin(t * 7.3 + ph * 2) * R * 0.3, c[1] + Math.sin(t * 4.3 + ph * 3) * R * 0.5, c[2] + Math.cos(t * 2.7 + ph * 1.3) * R];
  K.now(C.fly, p, [0.05, 0.05, 0.05], size * k, 1, { style: SOLID, add: 0, lit: 0.5, gain: 1, k: 1.5, aspect: 0.8 + 0.3 * Math.sin(t * 90 + ph) });
}
