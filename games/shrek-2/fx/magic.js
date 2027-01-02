// Fairy magic: glitter, bolts, beams, transformations, bubbles and hearts.
import { C, UP, GOLD, WHITE, tints, SMOKE, BEAM, WISP, BOLT, CONE, T, TAU, clamp, lerp, smooth, outCubic, outQuad, inQuad, env, add, sub, mul, mix, dist, norm, up, basis, color, pale, vivid, hue } from './kit.js';

const FAIRY = color('#ff7ad8');
const BLUE = color('#6aa8ff');
const SUDS = color('#c8d8ff');
const LOVE = color('#ff3c78');


const girthOf = (b, H) => (b.quad ? Math.max(b.length * 0.6, H * 0.4) : Math.max(b.girth * 1.5, H * 0.26));

// A column standing on the ground: where it starts, how tall and how wide.
function column(e, h = 1.8, w = 0.6) {
  const b = e.body;
  if (b) {
    const f = b.feet(), top = b.top(), H = Math.max(top[1] - f[1], b.h * 0.5);
    return { base: f, h: H, w: girthOf(b, H), mid: b.mid() };
  }
  const H = h * e.s, base = e.alt < H * 0.75 ? [e.p[0], e.floor, e.p[2]] : up(e.p, -H / 2);
  return { base, h: H, w: w * e.s, mid: up(base, H / 2) };
}
const onBody = (e, r, spread) => (e.body ? e.body.any(r, 1.2) : add(e.p, r.dir(), spread * Math.cbrt(r())));
const ahead = (K, e, d = 6) => e.to || add(e.at('chest'), e.dir || (e.body ? e.body.fwd : mul(K.view(e.p).f, -1)), d * e.s);

// Stars that fly out and tumble.
function starBurst(K, p, tn, count, speed, size, o = {}) {
  const r = K.r, n = K.n(count);
  for (let i = 0; i < n; i++) {
    const d = o.dir ? r.cone(o.dir, o.spread ?? 0.8) : r.dir();
    K.shape(C.star, p, mul(d, speed * r.range(0.5, 1.1)), r.pick(tn), size * r.range(0.6, 1.3), (o.life ?? 0.8) * r.range(0.7, 1.2),
      { lit: 0.15, gain: 1.6, add: 0.25, k: 0.8, drag: 3.5, grav: o.grav ?? 1.5, rot: r() * TAU, spin: r.sym(8), pop: 0.1, to: size * 0.4, grow: 0, fout: 0.4, delay: o.delay });
  }
}

// The shared burst of a spell landing.
function burst(K, p, tn, s, o = {}) {
  const r = K.r, k = o.k ?? 1, R = o.radius || 1.3 * s, push = 0.4 * s;
  K.flash(p, tn[0], 1.5 * s, 0.35, 2.2, { push });
  K.glow(p, tn[3], 0.45 * s, 0.22, { to: 0.8 * s, gain: 3.5, push });
  K.glow(p, tn[1], 1.1 * s, 0.8, { to: 1.8 * s, gain: 1.2, a: 0.45, push });
  const rays = K.glow(p, tn[0], 0.7 * s, 0.5, { cell: C.rays, to: 2 * s, gain: 2.4, push, grow: 3 }); rays.rot = r() * TAU; rays.spin = 1.2;
  K.glint(p, tn[3], 1.1 * s, 0.4, { cell: C.glint6, push: push + 0.05, gain: 3.5 });
  K.ring(p, tn[0], 0.2 * s, R * 1.1, 0.35, { cell: C.shock, gain: 2.4, push, end: tn[1], a: 0.8 });
  K.ring(p, tn[1], 0.3 * s, R * 1.2, 0.7, { cell: C.swirl, gain: 2.2, push, a: 0.6, spin: 5, grow: 2 });
  K.glitter(p, tn, 60 * k, R * 3.2, { size: 0.045 * s, life: 1.2, grav: 0.8 * s, stars: 0.25 });
  K.sparks(p, tn[3], 12 * k, R * 6, { size: 0.022 * s, life: 0.35, grav: 0, drag: 4, str: 0.05 * Math.sqrt(s), to: tn[0] });
  starBurst(K, p, tn, 5 * k, R * 3, 0.08 * s, { grav: 1.5 * s });
  K.cloud(p, [tn[0], tn[1]], 5 * k, 0.6 * s, 1.6 * s, { lit: 0, add: 0.85, gain: 0.8, a: 0.3, life: 0.9, grav: -0.4 * s, cell: C.wisp });
  if (o.ground !== undefined) {
    const g = [p[0], o.ground + 0.06, p[2]];
    K.ring(g, tn[0], R * 0.2, R * 1.2, 0.55, { n: UP, cell: C.shock, gain: 2.6 });
    K.ring(g, tn[1], R * 0.5, R * 1.15, 1, { n: UP, cell: C.sigil, gain: 2.2, spin: 3 });
    K.ring(g, tn[0], R, R * 1.2, 0.7, { n: UP, cell: C.glow, gain: 1.4, a: 0.7 });
  }
  K.light(p, tn[0], 25 * Math.min(3, s), 0.5, 8 * Math.max(1, s));
}

// Crackling magic lightning between two points.
function beam(K, a, b, tn, w, t, k, o = {}) {
  const L = dist(a, b) || 1, d = norm(sub(b, a)), [u, v] = basis(d), B = K.B;
  const N = B.segs(clamp(L * 5, 14, 48)), step = Math.floor(t * (o.hz || 12)), seed = o.seed || 0;
  const prof = q => 0.5 + 0.5 * Math.sin(Math.PI * clamp(q * 0.9 + 0.05));
  const amp = clamp(w * 2.6 / L, 0.025, 0.1);
  // the main channel wanders slowly and crackles quickly
  const slow = K.jag(a, b, N, amp * 1.4, seed + 3.3, 0.1), fast = K.jag(a, b, N, amp * 0.5, step * 1.37 + seed, 0.6);
  const main = slow.map((p, i) => { const m = mix(a, b, i / N); return add(p, sub(fast[i], m)); });
  B.strip(main, q => w * 6 * prof(q), 0.4 * k, { color: tn[0], gain: 1.6, style: BEAM, k: 0 });
  B.strip(main, q => w * 3.4 * prof(q), 0.7 * k, { color: tn[1], gain: 2, style: WISP, k: 4, tile: 0.4 / (w * 6), seed: 0.3 });
  B.strip(main, q => w * 2.2 * prof(q), k, { color: tn[0], gain: 3.2, style: BOLT });
  if (!K.low) for (let j = 0; j < (o.strands ?? 3); j++) {
    const s = K.jag(a, b, N, amp * 1.1, step * 2.11 + j * 7.3 + 3).map((p, i) => add(main[i], sub(p, mix(a, b, i / N))));
    B.strip(s, q => w * 0.8 * prof(q), 0.75 * k, { color: j % 2 ? tn[2] : tn[0], gain: 2.6, style: BOLT });
  }
  // forks
  if (!K.low) for (let j = 0; j < 5; j++) {
    const h = Math.sin(step * 3.1 + j * 9.7) * 0.5 + 0.5, i = Math.floor((0.1 + h * 0.8) * N), ang = step * 2.4 + j * 2.1;
    const from = main[i], to = add(add(add(from, d, L * 0.1), u, Math.cos(ang) * w * 6), v, Math.sin(ang) * w * 6);
    B.strip(K.jag(from, to, 6, 0.18, step + j), q => w * 0.7 * (1 - q), q => 0.8 * k * (1 - q), { color: tn[0], gain: 2.6, style: BOLT });
  }
}

function beamFx(K, e, reflect) {
  const r = e.r, c = e.c || color('#9060ff'), tn = tints(c), s = e.s, dur = e.dur || T.beamSec;
  tn[1] = vivid(hue(tn[0], -0.06), 1.3); tn[2] = vivid(hue(tn[0], 0.06), 1.2);
  const a0 = e.body ? e.body.tip() : e.p, b0 = ahead(K, e, 8), w = (reflect ? 0.15 : 0.13) * s;
  // keep hold of whoever casts and whoever is struck
  const find = p => K.fx.near(p, 2.5, t => t.visible !== false && dist(t.chest, p) < 1.3 * Math.max(1, t.height / 1.8), 'actors');
  const src = e.body ? e.actor : reflect ? find(a0) : null, dst = find(b0);
  const srcOff = src && sub(a0, src.chest), dstOff = dst && sub(b0, dst.chest);
  const A = () => (e.body ? e.body.tip() : src && !src.gone ? add(src.chest, srcOff) : a0);
  const Z = () => (dst && !dst.gone ? add(dst.chest, dstOff) : b0);
  const reach = reflect ? 0.12 : 0.18;
  K.flash(a0, tn[0], (reflect ? 2.2 : 1.2) * s, 0.45, 2.6);
  if (reflect) {
    const d = norm(sub(b0, a0));
    K.glint(a0, WHITE, 2.4 * s, 0.5, { cell: C.flare, gain: 4, rot: 0, spin: 0, push: 0.5 });
    K.glint(a0, tn[3], 1.8 * s, 0.5, { cell: C.glint6, gain: 3.5, push: 0.5 });
    K.ring(a0, tn[0], 0.2 * s, 2.2 * s, 0.45, { cell: C.shock, gain: 2.6, push: 0.4 });
    K.ring(a0, tn[3], 0.2 * s, 1.4 * s, 0.45, { n: d, gain: 2.5, delay: 0.05 });
    K.sparks(a0, pale(GOLD, 0.5), 40, 9 * s, { dir: d, spread: 1.3, size: 0.025 * s, life: 0.6, to: tn[0] });
    K.light(a0, tn[3], 60, 0.6, 14);
  }
  K.run(dur, (t, dt, u, st) => {
    const a = A(), z = Z(), k = env(u, 0.05, 0.2), b = mix(a, z, outCubic(t / reach));
    const pulse = 1 + 0.12 * Math.sin(t * 23) * K.fx.calm;
    beam(K, a, b, tn, w * (0.4 + 0.6 * k) * pulse, t, k, { strands: reflect ? 4 : 3, seed: reflect ? 11 : 0 });
    K.now(C.glow, a, tn[0], w * 8, 0.8 * k, { gain: 2.2, push: 0.2 });
    K.now(C.glint6, a, tn[3], w * 5 * pulse, k, { gain: 3.5, rot: t * 3, push: 0.3 });
    K.now(C.glow, b, tn[0], w * 11, 0.85 * k, { gain: 2.2, push: 0.4 * s });
    K.now(C.halo, b, tn[3], w * 3.5 * pulse, k, { gain: 4, push: 0.5 * s });
    K.now(C.rays, b, tn[0], w * 12, 0.9 * k, { gain: 2.6, rot: -t * 2, push: 0.45 * s });
    K.now(C.glint, b, tn[3], w * 6 * pulse, k, { gain: 3.5, rot: t * 5, push: 0.5 * s });
    if (reflect) {
      const d = norm(sub(z, a));
      K.now(C.swirl, add(a, d, 0.25 * s), tn[3], 0.9 * s * k, 0.8 * k, { n: d, rot: t * 6, gain: 2.4 });
      K.now(C.flare, a, tn[3], 1.8 * s * pulse, 0.7 * k, { gain: 3, push: 0.5 });
    }
    // arcs crawling over the one struck
    if (t >= reach && !K.low) {
      const sd = Math.floor(t * 12);
      for (let i = 0; i < 4; i++) { const an = sd * 2.4 + i * 1.7, o = [Math.cos(an), Math.sin(an * 1.3), Math.sin(an)]; K.B.strip(K.jag(b, add(b, o, 0.9 * s), 6, 0.2, sd + i), q => w * 0.8 * (1 - q), k, { color: tn[0], gain: 2.6, style: BOLT }); }
    }
    const n = K.rate(st, 110, dt);
    for (let i = 0; i < n; i++) {
      const q = mix(a, b, r()), star = r() < 0.2;
      K.mote(add(q, r.dir(), w * 2.5), mul(r.dir(), 1.5 * s), r.pick(tn), (star ? 0.1 : 0.04) * s, r.range(0.3, 0.8), { cell: star ? C.glint : C.mote, twinkle: 16, grav: 0.5 });
    }
    for (let i = 0, m = K.rate(st, 50, dt, 'm'); i < m; i++) K.spark(b, mul(r.dir(), r.range(3, 8) * s), r.pick(tn), 0.025 * s, r.range(0.2, 0.5), { grav: 4 });
    if (t >= reach && !st.hit) { st.hit = true; burst(K, z, tn, s * (reflect ? 1.2 : 0.8), { k: 0.8 }); }
    if (t > (st.next || 0)) { st.next = t + 0.4; K.light(mix(a, b, 0.6), tn[0], 30, 0.45, 12); }
  }, { end: () => { const z = Z(); K.glitter(z, tn, 40, 4 * s, { size: 0.05 * s, life: 1.2 }); K.glow(z, tn[0], 1.3 * s, 0.5, { to: 0.3, gain: 2.2 }); } });
}

// A bubble's skin bursting.
function popBubble(K, p, c, R) {
  const r = K.r, tn = [c, color('#ff9ae0'), color('#8ae8ff'), color('#fff0a0')];
  const skin = K.bubble(p, [0, 0, 0], c, R, 0.12, { pop: false, grav: 0, turb: 0 }); skin.pop = 0; skin.s1 = R * 1.25; skin.fin = 0; skin.fout = 0.8; skin.push = R * 0.5;
  K.ring(p, pale(c, 0.5), R * 1.05, R * 1.4, 0.2, { cell: C.shock, gain: 1.8, a: 0.8, push: R * 0.5 });
  K.glint(add(p, [R * 0.4, R * 0.5, 0]), WHITE, R * 0.8, 0.25, { push: R * 0.5 });
  const n = K.n(22);
  for (let i = 0; i < n; i++) {
    const d = r.dir();
    K.spark(add(p, d, R * 0.95), mul(d, R * r.range(2, 5)), r.pick(tn), R * 0.04, r.range(0.2, 0.45), { grav: 5 * R, drag: 3, gain: 1.6, str: 0.03 });
  }
  K.glitter(p, tn, 16, R * 3, { size: R * 0.06, life: 0.8, rad: R * 0.8 });
}

function heart(K, p, v, c, size, life, o = {}) {
  const s = K.shape(C.heart, p, v, c, size, life, { lit: 0.35, gain: 1.3, k: 0.9, pop: 0.25, drag: 1.2, grav: -1.2 * size * 4, fout: 0.35, rot: K.r.sym(0.35), spin: K.r.sym(0.4), turb: size * 2, to: size * 1.2, ...o });
  return s;
}

export const MAGIC_FX = {
  sparkle(K, e) {
    const r = e.r, s = e.s, tn = tints(e.c || color('#ffd890'));
    if (!e.c) tn[1] = vivid(FAIRY);
    const go = p => {
      const n = K.n(e.n(e.body ? 12 : 7));
      for (let i = 0; i < n; i++) {
        const q = p ? add(p, r.dir(), 0.35 * s * r()) : onBody(e, r, 0.45 * s);
        K.glint(q, r.pick(tn), r.range(0.14, 0.3) * s, r.range(0.35, 0.7), { delay: i ? r() * 0.45 : 0, cell: i % 3 ? C.glint : C.glint6, push: 0.25 * s });
      }
      const c = p || e.at('chest');
      K.glow(c, tn[0], 0.6 * s, 0.6, { to: 0.9 * s, a: 0.35, gain: 1.2, fin: 0.2 });
      if (e.body && !p) for (let i = 0, m = K.n(24); i < m; i++) K.mote(e.body.any(r, 1.3), [r.sym(0.3) * s, r.range(0.2, 0.8) * s, r.sym(0.3) * s], r.pick(tn), 0.035 * s, r.range(0.6, 1.2), { twinkle: 14, delay: r() * 0.4 });
      if (e.body && !p) for (let i = 0, m = K.n(4); i < m; i++) K.dust(e.body.any(r, 1.2), [0, 0.3 * s, 0], r.pick(tn), 0.35 * s, 1, { delay: r() * 0.3 });
      else K.glitter(c, tn, 16, 1.6 * s, { size: 0.035 * s, life: 0.8, grav: 0.3 * s, rad: 0.2 * s });
    };
    if (e.to) K.comet(e.at('chest'), e.to, e.dur || clamp(dist(e.p, e.to) / 12, 0.3, 0.8), tn, { size: 0.07 * s, bend: 0.12, rate: 60, hit: go });
    else go(null);
  },

  glitter(K, e) {
    const r = e.r, s = e.s, tn = tints(e.c || FAIRY); if (!e.c) tn[2] = vivid(GOLD);
    const shower = (p, body) => {
      const n = K.n(e.n(80));
      for (let i = 0; i < n; i++) {
        const q = body ? body.any(r, 1.4) : add(p, r.dir(), 0.5 * s * r()), star = r() < 0.2;
        const m = K.mote(q, [r.sym(1.2) * s, r.range(0, 1.8) * s, r.sym(1.2) * s], r.pick(tn), (star ? 0.1 : 0.04) * s * r.range(0.6, 1.4), r.range(0.9, 1.8),
          { cell: star ? C.glint : C.mote, drag: 2.5, grav: 1.1 * s, twinkle: r.range(10, 20), delay: r() * 0.3, turb: 0.3 * s });
        m.rot = r() * 3; m.spin = r.sym(3);
      }
      for (let i = 0, m = K.n(8); i < m; i++) K.dust(body ? body.any(r, 1.2) : add(p, r.dir(), 0.4 * s), [r.sym(0.4) * s, 0.4 * s, r.sym(0.4) * s], r.pick(tn), 0.4 * s, r.range(1, 1.6), { grav: 0.8 * s, delay: r() * 0.3 });
      K.glow(p, tn[0], 0.8 * s, 0.8, { to: 1.3 * s, a: 0.3, gain: 1.3 });
      for (let i = 0; i < 4; i++) K.glint(add(p, r.dir(), 0.5 * s), tn[3], 0.25 * s, 0.5, { delay: i * 0.12, push: 0.3 * s });
    };
    if (e.to) {
      const from = e.at('chest'), d = e.dur || clamp(dist(from, e.to) / 10, 0.4, 0.9);
      K.comet(from, e.to, d, tn, { size: 0.08 * s, bend: 0.1, turns: 2, rate: 140, hit: p => shower(p) });
      K.comet(from, e.to, d * 1.1, [tn[1], tn[2], tn[0], tn[3]], { size: 0.06 * s, bend: 0.14, turns: -1.5, rate: 80 });
    } else shower(e.at('chest'), e.body);
  },

  fairy_dust(K, e) {
    const r = e.r, s = e.s, tn = tints(e.c || color('#ffc860')); if (!e.c) { tn[1] = vivid(FAIRY); tn[2] = vivid(color('#a8d0ff')); }
    const dur = e.dur || 1.2, col = column(e, 1.2, 0.6), c = e.body ? col.mid : e.p;
    K.glow(c, tn[0], 0.9 * s, dur + 0.4, { a: 0.4, gain: 1.2, fin: 0.2 });
    K.run(dur, (t, dt, u, st) => {
      const k = env(u, 0.15, 0.4);
      K.helix(up(c, -0.6 * s), 0.55 * s, 1.4 * s, t, { tints: tn, arms: 2, width: 0.18 * s, a: 0.9 * k, speed: 1.1, profile: q => 1 - q * 0.5, style: WISP, k: 2, gain: 2.2 });
      K.helix(up(c, -0.6 * s), 0.55 * s, 1.4 * s, t, { tints: tn, arms: 2, width: 0.03 * s, a: 0.8 * k, speed: 1.1, profile: q => 1 - q * 0.5, gain: 2.6 });
      for (let i = 0, m = K.rate(st, 10, dt, 'cl'); i < m; i++) K.dust(add(c, r.dir(), 0.5 * s), [0, 0.5 * s, 0], r.pick(tn), 0.4 * s, 1.3, { grav: 0.4 * s }).around(c, 2);
      const n = K.rate(st, 90, dt);
      for (let i = 0; i < n; i++) {
        const a = r() * TAU, w = 0.6 * s * r.range(0.4, 1.2), star = r() < 0.15;
        const m = K.mote([c[0] + Math.cos(a) * w, c[1] + r.sym(0.5) * s, c[2] + Math.sin(a) * w], [0, r.range(0.2, 1.2) * s, 0], r.pick(tn), (star ? 0.11 : 0.04) * s * r.range(0.6, 1.3), r.range(1, 2),
          { cell: star ? C.glint : C.mote, drag: 1, grav: 0.5 * s, twinkle: r.range(8, 18), turb: 0.25 * s });
        m.around(c, 3);
      }
    });
  },

  magic_burst(K, e) {
    const tn = tints(e.c || FAIRY); if (!e.c) tn[2] = vivid(GOLD);
    let s = e.s; if (e.radius) s = clamp(lerp(s, e.radius / 1.5, 0.6), 0.2, 20);
    const p = e.body ? e.body.mid() : e.near ? up(e.base, 0.7 * s) : e.p;
    const g = e.alt < 2.5 * s ? e.floor : undefined;
    burst(K, p, tn, s, { radius: e.radius || undefined, ground: g, k: s < 0.7 ? 0.7 : 1 });
    if (e.near && !e.body) {
      // a spout of light where a spell strikes the ground
      K.sparks(e.base, tn[3], 16, 8 * s, { dir: UP, spread: 0.5, size: 0.03 * s, life: 0.6, grav: 8 * s, to: tn[0] });
      K.run(0.5, (t, dt, u) => { const k = 1 - u; K.B.strip([e.base, up(e.base, 1.2 * s), up(e.base, 3 * s)], q => 0.6 * s * (1 - q * 0.6) * k, q => k * (1 - q), { color: tn[0], gain: 2, style: BEAM }); });
    }
  },

  wand_bolt(K, e) {
    const tn = tints(e.c || FAIRY); if (!e.c) tn[2] = vivid(GOLD);
    const s = e.s, from = e.body ? e.body.tip() : e.p, to = ahead(K, e), dur = e.dur || T.boltSec;
    K.glint(from, tn[3], 0.6 * s, 0.3, { gain: 3 }); K.ring(from, tn[0], 0.05 * s, 0.5 * s, 0.3, { gain: 2 });
    K.glitter(from, tn, 12, 2 * s, { size: 0.04 * s, life: 0.5 });
    K.comet(from, to, dur, tn, { size: 0.13 * s, bend: 0.1, turns: 1.2, star: true, rate: 140, hit: p => burst(K, p, tn, 0.8 * s, { k: 0.8 }) });
    K.comet(from, to, dur, [tn[2], tn[1], tn[0], tn[3]], { size: 0.06 * s, bend: 0.16, turns: -2, rate: 60 });
  },

  wand_beam(K, e) { beamFx(K, e, false); },
  reflect_beam(K, e) { beamFx(K, e, true); },

  transform(K, e) {
    const r = e.r, tn = tints(e.c || BLUE), dur = Math.max(0.5, e.dur || T.transformSec), b = e.body;
    // the film's whirlwind is one deep hue shot through with other colours of glitter
    const deep = vivid(e.c || BLUE, 1.5);
    tn[0] = deep; tn[1] = vivid(hue(deep, -0.05), 1.4); tn[2] = vivid(hue(deep, 0.06), 1.3); tn[3] = pale(deep, 0.45);
    const flecks = [tn[0], tn[3], tn[2], tn[3], vivid(GOLD), vivid(color('#ff70c0')), vivid(color('#60ffc0'))];
    const c0 = column(e, 1.6, 0.55), live = [...c0.base];
    let H = c0.h, W = c0.w;
    const s = H / 1.8, half = dur / 2, calm = 0.55 + 0.45 * K.fx.calm;
    K.ring(up(live, 0.05), tn[0], W * 0.3, W * 2.4, 0.6, { n: UP, cell: C.shock, gain: 2.4 });
    K.light(c0.mid, tn[0], 20, half, 8 * Math.max(1, s));
    K.run(dur, (t, dt, u, st) => {
      if (b && b.alive) {
        const f = b.feet(); live[0] = f[0]; live[1] = f[1]; live[2] = f[2];
        // the new body may be another size
        const nh = Math.max(b.h, 0.2), nw = girthOf(b, nh), q = 1 - Math.exp(-6 * dt);
        H = lerp(H, nh, q); W = lerp(W, nw, q);
      }
      const k = env(u, 0.2, 0.3), peak = Math.exp(-(((u - 0.5) / 0.16) ** 2)), mid = up(live, H * 0.5);
      st.spin = (st.spin || 0) + dt * (4 + 6 * peak);
      const spin = st.spin, open = u > 0.5 ? 1 + inQuad((u - 0.5) * 2) * 1.3 : lerp(1.7, 1, outQuad(u * 2));
      const prof = q => (0.8 + 0.35 * Math.sin(Math.PI * q) + 0.35 * q) * open;
      const HH = H * 1.3 * (0.4 + 0.6 * outCubic(u * 3));
      // whirlwind of broad silky bands
      K.helix(live, W * 1.15, HH, spin / 6, { tints: tn, arms: K.low ? 3 : 5, width: 0.42 * s, a: 0.9 * k, style: WISP, k: 3, gain: 2.2, turns: 1.1, spin: 6, span: 0.8, head: 1.4, profile: prof, tile: 1.2 / s });
      K.helix(live, W * 1.5, HH * 1.1, spin / 6 + 0.4, { tints: [tn[1], tn[2], tn[0]], arms: K.low ? 1 : 3, width: 0.3 * s, a: 0.6 * k, style: WISP, k: 2, gain: 2, turns: 0.8, spin: 4.5, span: 0.6, speed: 0.9, profile: prof, tile: 1.2 / s });
      K.helix(live, W * 1.25, HH * 1.05, t + 0.3, { tints: [tn[3], tn[2], tn[3]], arms: K.low ? 1 : 3, width: 0.035 * s, a: 0.8 * k, gain: 2.6, turns: 1.6, spin: 8, span: 0.45, speed: 1.3, profile: prof });
      K.now(C.sigil, up(live, 0.05), tn[0], W * 2.6, 0.8 * k, { n: UP, rot: spin * 0.5, gain: 2.2 });
      K.now(C.swirl, up(live, 0.08), tn[1], W * 2.6, 0.6 * k, { n: UP, rot: -spin, gain: 2 });
      K.now(C.glow, mid, tn[0], H * 1.3, 0.4 * k + 0.3 * peak, { gain: 1.6, push: -W * 0.5 });
      K.now(C.glow, mid, tn[0], H * 0.9, 0.25 * k, { gain: 1.4, push: W });
      // the veil that hides the swap
      const veil = smooth(0.3, 0.46, u) * (1 - smooth(0.54, 0.72, u));
      if (veil > 0.01) {
        const push = Math.max(W, H * 0.35) * 1.3;
        for (let i = 0; i < 5; i++) {
          const q = i / 4, p = up(live, H * (0.1 + 0.85 * q)), sz = Math.max(W * 1.5, H * 0.42) * (0.8 + 0.3 * Math.sin(Math.PI * q));
          K.now(C.smoke0 + (i % 4), p, mix(tn[i % 3], tn[3], 0.25), sz * 1.2, veil, { style: SMOKE, add: 0.1, gain: 1.5 * calm + 0.5, push, rot: spin * (i % 2 ? 0.3 : -0.3) + i, k: 0, t: 0.1 });
          K.now(C.dot, p, mix(tn[0], tn[3], 0.4), sz * 1.05, veil, { add: 0.15, gain: 1.6 * calm + 0.5, push: push * 0.95, k: 0.3 });
        }
        K.now(C.glow, mid, tn[3], H * 1.1, veil * 0.8 * calm, { gain: 2.6, push: push * 1.05 });
        K.now(C.rays, mid, tn[3], H * 1.8, veil * 0.9 * calm, { gain: 2.4, push: push * 1.1, rot: t * 1.2 });
        K.now(C.swirl, mid, tn[1], H * 1.1, veil * 0.6, { gain: 2.4, push: push * 1.08, rot: -spin });
        K.now(C.glitter, mid, tn[3], H * 1.1, veil, { gain: 3, push: push * 1.12, rot: spin * 0.4 });
      }
      const n = K.rate(st, 170 * (0.5 + k), dt);
      for (let i = 0; i < n; i++) {
        const a = r() * TAU, q = r(), w = W * prof(q) * r.range(0.7, 1.5), star = r() < 0.15;
        const m = K.mote([live[0] + Math.cos(a) * w, live[1] + q * HH, live[2] + Math.sin(a) * w], [0, r.range(0.8, 2.5) * s, 0], r.pick(flecks), (star ? 0.11 : 0.04) * s * r.range(0.6, 1.4), r.range(0.4, 0.9),
          { cell: star ? C.glint : C.mote, drag: 0.5, twinkle: 15 });
        m.around([0, 0, 0], r.range(6, 10), 0, live); m.rot = r() * 3;
      }
      for (let i = 0, m = K.rate(st, 22 * k, dt, 'cl'); i < m; i++) {
        const a = r() * TAU, w = W * 1.1 * open;
        K.dust([live[0] + Math.cos(a) * w, live[1] + r() * H, live[2] + Math.sin(a) * w], [0, 1.2 * s, 0], r() < 0.7 ? tn[3] : r.pick(flecks), 0.45 * s, 0.7, { drag: 0.5, grav: 0 }).around([0, 0, 0], 6, 0, live);
      }
      for (let i = 0, m = K.rate(st, 14 * k, dt, 'mi'); i < m; i++) {
        const a = r() * TAU, w = W * 1.2 * open;
        K.puff([live[0] + Math.cos(a) * w, live[1] + r() * H, live[2] + Math.sin(a) * w], [0, 1 * s, 0], r.pick([tn[0], tn[1]]), 0.6 * s, 0.8, { cell: C.wisp, lit: 0, add: 1, gain: 1.4, a: 0.5, drag: 0.5, grav: 0, fin: 0.3, wind: 0 }).around([0, 0, 0], 5, 0, live);
      }
      if (t >= half && !st.swap) {
        st.swap = true;
        K.flash(mid, tn[0], H * 1.4, 0.6, 2.6, { push: W * 1.5 });
        K.ring(up(live, 0.06), tn[0], W, W * 4, 0.7, { n: UP, cell: C.shock, gain: 2.4 });
        K.glitter(mid, flecks, 100, 5 * s, { size: 0.045 * s, life: 1.5, rad: W, grav: 0.8 * s });
        starBurst(K, mid, tn, 8, 4.5 * s, 0.09 * s);
        K.light(mid, tn[0], 50, 0.8, 12 * Math.max(1, s));
      }
    }, { key: b ? 'tf' + (b.a.uid ?? b.a.id) : undefined });
  },

  conjure(K, e) {
    const r = e.r, tn = tints(e.c || FAIRY), col = column(e, 1.8, 0.6), s = col.h / 1.8, { base, h, w, mid } = col;
    if (!e.c) tn[2] = vivid(GOLD);
    K.ring(up(base, 0.05), tn[0], w * 0.4, w * 2.3, 1, { n: UP, cell: C.sigil, gain: 2, spin: 3, fout: 0.5 });
    K.ring(up(base, 0.06), tn[3], w * 0.5, w * 2.6, 0.5, { n: UP, cell: C.shock, gain: 2 });
    K.flash(mid, tn[0], h * 0.9, 0.45, 2.2, { push: w });
    K.glint(mid, tn[3], h * 0.8, 0.4, { push: w * 1.2, gain: 3 });
    K.cloud(mid, [tn[0], tn[1]], 7, 0.55 * s, 1.8 * s, { lit: 0, add: 0.6, gain: 1.1, a: 0.45, life: 0.7, rad: w * 0.6, push: w * 0.5 });
    K.glitter(mid, tn, 30, 3 * s, { size: 0.04 * s, life: 1, rad: w });
    for (let i = 0, n = K.n(60); i < n; i++) {
      const a = r() * TAU, rr = w * r.range(0.8, 1.6), star = r() < 0.25;
      K.mote([base[0] + Math.cos(a) * rr, base[1] + r() * h * 0.6, base[2] + Math.sin(a) * rr], [0, r.range(1, 3) * s, 0], r.pick(tn), (star ? 0.13 : 0.05) * s, r.range(0.6, 1.2),
        { cell: star ? C.glint : C.mote, drag: 1.5, twinkle: 14, delay: r() * 0.3 }).around(base, 6);
    }
    starBurst(K, mid, tn, 6, 3.5 * s, 0.09 * s);
    K.run(0.8, (t, dt, u) => {
      const k = env(u, 0.1, 0.5);
      K.helix(base, w * 1.3, h * 1.2, t, { tints: tn, arms: 3, width: 0.25 * s, a: k, head: outQuad(u) * 1.6, span: 0.7, turns: 1.2, spin: 6, style: WISP, k: 3, gain: 2.2, tile: 1.2 / s });
      K.helix(base, w * 1.3, h * 1.2, t, { tints: [tn[3], tn[0], tn[2]], arms: 3, width: 0.04 * s, a: k, head: outQuad(u) * 1.6, span: 0.7, turns: 1.2, spin: 6, gain: 2.6 });
      K.B.strip([base, up(base, h * 0.6), up(base, h * 1.6)], q => w * 1.1 * (1 - q * 0.4), q => 0.5 * (1 - u) * (1 - q), { color: tn[0], gain: 1.8, style: CONE });
    });
    K.light(mid, tn[0], 20, 0.5, 8);
  },

  dispel(K, e) {
    const r = e.r, tn = tints(e.c || FAIRY), col = column(e, 1.8, 0.6), s = col.h / 1.8, { base, h, w, mid } = col;
    // everything is drawn in to a point, then winks out
    for (let i = 0, n = K.n(50); i < n; i++) {
      const d = r.dir(), p = [base[0] + d[0] * w * 1.8, base[1] + r() * h * 1.1, base[2] + d[2] * w * 1.8], life = r.range(0.25, 0.4), star = r() < 0.25;
      K.mote(p, mul(sub(mid, p), 1 / life), r.pick(tn), (star ? 0.13 : 0.05) * s, life, { cell: star ? C.glint : C.mote, drag: 0, fout: 0.2, end: 0.6 });
    }
    K.ring(mid, tn[0], h * 0.8, 0.05, 0.3, { cell: C.swirl, spin: -10, grow: 0, fout: 0.2, gain: 2.6, push: w });
    K.ring(up(base, 0.05), tn[1], w * 2.2, w * 0.2, 0.35, { n: UP, cell: C.swirl, grow: 0, spin: -8, gain: 1.8, fout: 0.3 });
    K.run(0.4, (t, dt, u) => K.helix(base, w * 1.4 * (1 - u * 0.9), h, t, { tints: tn, arms: 3, width: 0.07 * s, a: 1 - u * 0.5, head: 1.3, span: 0.8, spin: -12, profile: q => 0.4 + 0.8 * Math.sin(Math.PI * q) }));
    K.after(0.28, () => {
      K.flash(mid, tn[0], h * 0.7, 0.3, 2.4);
      K.glint(mid, tn[3], h * 0.7, 0.35, { cell: C.glint6, gain: 3 });
      K.ring(mid, tn[3], 0.1 * s, h * 0.6, 0.3, { gain: 2 });
      K.cloud(mid, [tn[0], tn[1]], 6, 0.5 * s, 1.5 * s, { lit: 0, add: 0.6, gain: 1.1, a: 0.4, life: 0.7 });
      K.glitter(mid, tn, 36, 3 * s, { size: 0.045 * s, life: 1.1, grav: 1.2 * s });
    });
  },

  poof(K, e) {
    const s = e.s, magic = !!e.c, c = e.c || color('#f4f0f8'), p = e.body ? e.body.mid() : e.near && !e.body ? up(e.base, 0.5 * s) : e.p;
    const cols = magic ? [pale(c, 0.35), pale(c, 0.6), c] : [c, color('#e4e0ee')];
    K.cloud(p, cols, 12, 0.6 * s, 2.6 * s, { a: 0.85, life: 0.75, drag: 5, grav: -0.6 * s, from: 0.5, fin: 0.05, k: 0.7, rad: 0.35 * s, lit: magic ? 0.6 : 0.8, push: 0.3 * s });
    K.ring(p, pale(c, 0.5), 0.3 * s, 1.3 * s, 0.3, { cell: C.shock, a: 0.5, gain: 1.2, push: 0.4 * s });
    if (magic) { const tn = tints(c); K.glitter(p, tn, 30, 3.5 * s, { size: 0.05 * s, life: 0.9 }); K.glow(p, tn[0], 1.2 * s, 0.35, { a: 0.6 }); starBurst(K, p, tn, 4, 3.5 * s, 0.08 * s); }
    else for (let i = 0; i < 3; i++) K.glint(add(p, e.r.dir(), 0.6 * s), WHITE, 0.18 * s, 0.35, { delay: 0.05 + i * 0.07, push: 0.5 * s, gain: 1.5 });
  },

  bubble_pop(K, e) { popBubble(K, e.at('mid'), e.c || SUDS, e.radius || 0.6 * e.s); },

  bubble_burst(K, e) {
    const r = e.r, c = e.c || SUDS, b = e.body, s = e.s, tn = tints(e.c || color('#c0a0ff'));
    tn[1] = vivid(color('#ff9ae0')); tn[2] = vivid(color('#80e0ff'));
    const p = b ? b.mid() : e.p, R = b ? Math.max(b.h * 0.6, 0.5) : 0.7 * s, k = b ? b.k * Math.sqrt(Math.max(1, s / b.k)) : s;
    popBubble(K, p, c, R);
    K.flash(p, tn[3], R * 2, 0.5, 2);
    K.glow(p, tn[0], R * 1.4, 1.2, { to: R * 2, a: 0.3, gain: 1.3 });
    const n = K.n(e.n(70));
    for (let i = 0; i < n; i++) {
      const q = b ? b.any(r, 1.1) : add(p, r.dir(), R * Math.cbrt(r()) * 0.8), out = norm(sub(q, p));
      const big = r() < 0.15, size = (big ? r.range(0.16, 0.26) : r.range(0.05, 0.14)) * k;
      K.bubble(q, add(mul(out, r.range(0.6, 2.6) * k), [0, r.range(0.3, 1.4) * k, 0]), r.pick([c, tn[1], tn[2]]), size, r.range(1.4, 3.4),
        { drag: 1.6, grav: -r.range(0.4, 1.1) * k, turb: 0.35 * k, delay: i < n * 0.6 ? 0 : r() * 0.5, pops: 0.4 });
    }
    K.glitter(p, tn, 70, 3.5 * k, { size: 0.05 * k, life: 1.8, rad: R * 0.6, grav: -0.2, turb: 0.4 });
    K.run(1.2, (t, dt, u) => K.helix(up(p, -R), R * (0.6 + u), R * 3, t, { tints: tn, arms: 3, width: 0.2 * k, a: 0.8 * (1 - u), head: outQuad(u) * 1.6, span: 0.6, spin: 5, style: WISP, k: 2, gain: 2 }));
    K.light(p, tn[0], 25, 0.8, 10);
  },

  hearts(K, e) {
    const r = e.r, s = e.s, c = e.c || LOVE, cols = [c, hue(c, 0.03, 0.9, 1.15), pale(c, 0.25), hue(c, -0.03)];
    const p = e.body ? up(e.body.top(), 0.05 * s) : e.p, n = Math.max(3, K.n(e.n(7))), v = K.view(p);
    heart(K, up(p, 0.2 * s), [0, 0.7 * s, 0], c, 0.17 * s, 1.5, { pop: 0.3, rot: 0, spin: 0, turb: 0, push: 0.2 * s });
    for (let i = 0; i < n; i++) {
      const side = (i % 2 ? 1 : -1) * r.range(0.3, 1), q = add(add(p, v.r, side * 0.3 * s), v.f, r.sym(0.2) * s);
      heart(K, q, add(mul(v.r, side * 0.9 * s), [0, r.range(0.5, 1.2) * s, 0]), r.pick(cols), r.range(0.07, 0.12) * s, r.range(1.1, 1.7), { delay: 0.05 + i / n * 0.6, push: 0.2 * s });
    }
    K.glow(up(p, 0.3 * s), c, 0.6 * s, 0.9, { a: 0.3, gain: 1.4, fin: 0.2 });
    K.glitter(up(p, 0.3 * s), [pale(c, 0.4), WHITE], 12, 1.5 * s, { size: 0.03 * s, life: 1, grav: -0.3, stagger: 0.4 });
  },
};
