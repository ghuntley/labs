// One-shot effects. Each takes the kit and an event:
// { o, p, k (scale), dir, aimed, to, gy (ground height), S (surface), surf, actor, att, follow, rad }
import { S } from './atlas.js';
import { STRETCH, FLAT, AXIS, UPRIGHT } from './particles.js';
import { TUNE, PAL } from './tuning.js';
import { C, mix, WHITE, TAU, ease, clamp01, sub, norm, cross, along, basis } from './kit.js';

const UP = [0, 1, 0];
const up = (p, h) => [p[0], p[1] + h, p[2]];
const onG = e => [e.p[0], e.gy + 0.04, e.p[2]];
const leafPal = (F, o) => (o.variant === 'autumn' || o.autumn || F.autumn > 0.4 ? PAL.autumn : PAL.leaves);

function impact(K, e, heavy) {
  const { p, k } = e, col = K.col(e.o, heavy ? '#ff9020' : PAL.hit), life = heavy ? TUNE.heavyHitSec : TUNE.hitSec;
  const share = K.crowd(p), s = (heavy ? 0.75 : 0.5) * k * (0.7 + 0.3 * share);
  const b = K.sp('burst', p, life * 0.55).s(s * 0.8, s * 1.2).c(col, 1.2); b.rot = K.rr(0, TAU); b.fin = 0; b.fout = 0.6; b.pull = 0.7; b.pop = 0.06; b.a = TUNE.hitAlpha * (0.6 + 0.4 * share);
  const w = K.sp('burst', p, life * 0.4).s(s * 0.45, s * 0.6).c(mix(col, WHITE, 0.75), 1.7); w.rot = b.rot; w.fin = 0; w.pull = 0.75; w.add = 0.2; w.a = 0.5 + 0.5 * share;
  K.glow(p, col, s * 1.4, life * 0.7, 1, TUNE.hitGlow * share);
  if (heavy && share > 0.7) K.wave(p, col, s * 0.6, s * 2, life * 0.7, null, K.PRESSURE, 1.3).a = 0.6;
  const n = K.n((heavy ? 14 : 8) * share);
  for (let i = 0; i < n; i++) {
    const d = K.dir(e.aimed ? e.dir : null, 0.9), q = K.spark(along(p, d, s * 0.3), d, (heavy ? 11 : 8) * k * K.rr(0.6, 1.2), i % 2 ? col : mix(col, WHITE, 0.6), life * K.rr(0.7, 1.2), 0.06 * k, 1.6);
    q.grav = 2; q.drag = 6; q.asp = 0.05; q.pull = 0.5; q.add = 0.4;
  }
  for (let i = K.n((heavy ? 5 : 2) * share); i--;) { const d = K.dir(e.aimed ? [e.dir[0], 0.6, e.dir[2]] : UP, 1); const q = K.vel(K.sp('star', p, life * 1.6).s(0.09 * k, 0.05 * k).c(C(PAL.gold), 1.3), d, 4 * k * K.rr(0.6, 1.1)); q.drag = 4; q.grav = 3; q.spin = K.rr(-8, 8); q.pop = 0.1; q.fin = 0; q.pull = 0.5; }
  if (heavy) { K.cloud(p, 4 * share, C('#b8ac9c'), 0.4 * k, 0.45 * k, 0.5, 0.25); if (share > 0.7) K.F.light(p, col, 12, 5, 0.18); }
}

function dizzy(K, e, dur) {
  const k = e.k, col = K.col(e.o, PAL.gold), rad = (e.actor ? Math.max(0.22, Math.min(0.9, e.actor.radius * 0.9 + 0.1)) : 0.4) * (e.o.scale || 1), n = 5, buf = new Float32Array(3 * 10);
  K.task(dur, (t, dt, u) => {
    if (e.actor && (e.actor.removed || e.actor.visible === false)) return false;
    const c = e.follow(), a = Math.min(1, t * 5) * Math.min(1, (1 - u) * 6), R = rad * ease(t * 3);
    for (let i = 0; i < n; i++) {
      const an = t * 5 + (i / n) * TAU, y = c[1] + 0.12 * k + Math.sin(an * 2 + t * 3) * 0.04 * k;
      const q = K.now('star', c[0] + Math.cos(an) * R, y, c[2] + Math.sin(an) * R, 0.14 * Math.max(0.6, k) * (0.6 + 0.4 * a), col, 1.7, a, 0.1); q.rot = t * 4 + i; q.pull = 0.15;
      for (let j = 0; j < 8; j++) { const b = an - (1 - j / 7) * 0.9; buf[j * 3] = c[0] + Math.cos(b) * R; buf[j * 3 + 1] = y; buf[j * 3 + 2] = c[2] + Math.sin(b) * R; }
      K.F.rib.strip(buf, 8, x => 0.025 * k * x, x => x * a * 0.6, col, 1.5);
    }
  });
}

function dustCol(K, e) { return K.col(e.o, e.S.dust); }
// What a foot or a landing throws up depends on the ground.
function groundBits(K, e, n, power) {
  const { k, S: sf, surf } = e, g = onG(e);
  if (surf === 'water') return R.splash(K, { ...e, p: g, k: k * 0.5 * power });
  if (surf === 'mud') { for (let i = K.n(n); i--;) { const d = K.dir(UP, 1.1); K.drop(up(g, 0.05), C(sf.chip), 0.035 * k, 0.8, e.gy, d, 3 * power * K.rr(0.5, 1.2)); } return; }
  if (sf.bits && n > 1) for (let i = K.n(n * 0.7); i--;) { const q = K.flutter(sf.bits, up(g, 0.1), C(K.pick(surf === 'hay' ? [sf.chip] : leafPal(K.F, e.o))), 0.05 * k, 1, e.gy); K.vel(q, K.dir(UP, 1.2), 3.5 * power); q.drag = 3; }
  if (surf === 'metal' && power > 1) K.sparks(up(g, 0.1), n, C(PAL.fire), 4, UP, 1.2);
}

function shatterGlass(K, e, size) {
  const { p, k } = e, col = K.col(e.o, '#c8ecff'), [w, h, d] = size || [0.5 * k, 0.5 * k, 0.5 * k], big = Math.max(w, h, d);
  K.flash(p, col, 0.6 * Math.max(0.6, big), 0.25);
  const n = K.n(Math.min(70, 22 + big * 18));
  for (let i = 0; i < n; i++) {
    const at = [p[0] + K.rr(-0.5, 0.5) * w, p[1] + K.rr(-0.5, 0.5) * h, p[2] + K.rr(-0.5, 0.5) * d], v = K.dir(e.aimed ? e.dir : UP, e.aimed ? 0.8 : 1.6);
    const q = K.vel(K.bit('shard', at, col, K.rr(0.03, 0.09) * Math.max(0.7, Math.min(1.6, big)), K.rr(1, 1.8), e.gy), v, K.rr(1.5, 5));
    q.lit = 0.4; q.c(col, 1.6); q.add = 0.4; q.flip = K.rr(6, 14); q.a = 0.9;
    if (i % 3 === 0) { const g = K.vel(K.glint(at, WHITE, 0.08, 0.5, 4), v, 2.5); g.grav = 8; g.delay = K.rr(0, 0.15); }
  }
  K.F.debris(p, 'glass', Math.min(24, 8 + big * 8), { k: Math.max(0.5, Math.min(1.5, big)), size: [w, h, d], dir: e.aimed ? e.dir : null, color: e.o.color });
}

function explosion(K, e, k, col) {
  const p = e.p[1] - e.gy < 0.5 ? up(e.p, 0.6 * k) : e.p, near = p[1] - e.gy < 2.5 * k;
  K.flash(p, col, 2.5 * k, 0.2, 'flare', 3); K.glow(p, col, 3.5 * k, 0.5, 1.5, 0.7);
  K.fireBurst(p, 28, col, 1.5 * k, 1.3 * k, 0.9);
  for (let i = K.n(14); i--;) { const d = K.dir(UP, 1.4); const q = K.vel(K.puff(along(p, d, 0.6 * k), C(PAL.soot), 0.7 * k, 2 * k * K.rr(0.8, 1.3), K.rr(1.6, 2.8), 0.7), d, 3.5 * k); q.delay = K.rr(0.1, 0.3); q.grav = -1.2; q.drag = 2; q.wind = 0.6; q.c(C('#6a4030')).c2(C(PAL.soot)); if (near) q.soft = e.gy; }
  K.sparks(p, 30, col, 12 * Math.sqrt(k), UP, 1.5, 0.9, 0.04 * k);
  for (let i = K.n(12); i--;) { const q = K.vel(K.ember(p, col, 0.06 * k, K.rr(1, 2)), K.dir(UP, 1.3), 6 * k); q.drag = 2; q.grav = 2; }
  K.ring(p, col, 0.5 * k, 3.5 * k, 0.25, null, 'shock', 1.2).a = 0.35;
  if (near) { K.wave(onG(e), C('#ffe0b0'), 0.5, 5 * k, 0.45, UP, K.WAVE, 1).a = 0.35; K.dustRing(e.p, 14, dustCol(K, { ...e, o: {} }), 3 * k, 1 * k, 1.3, 0.5, e.gy); K.F.decal({ kind: 'scorch', pos: onG(e), size: 3 * k }); }
  K.F.debris(p, 'stone', 8, { k: 0.6 * k, speed: 8, color: '#3a3028' });
  K.F.light(p, col, 120 * k, 18 * k, 0.7, true); K.F.burst(p, 6 * k, 10);
}

function magicBurst(K, e, k, col) {
  const p = e.p, c2 = e.o.color ? mix(col, WHITE, 0.5) : C(PAL.magic2);
  K.flash(p, col, 1.4 * k, 0.3); K.glow(p, col, 2 * k, 0.5, 2.5);
  K.ring(p, col, 0.2 * k, 1.8 * k, 0.4, null, 'shock', 2).a = 0.6;
  const sp = K.sp('spiral', p, 0.5).s(0.3 * k, 1.3 * k).c(col, 2.5); sp.add = 1; sp.spin = 9; sp.fin = 0; sp.pull = 0.5;
  K.glints(p, 22, () => (K.r() < 0.25 ? c2 : col), 0.4 * k, 0.16 * k, 0.9, 5 * k, 0.05);
  for (let i = K.n(12); i--;) { const q = K.spark(p, K.dir(), 7 * k, col, 0.4, 0.04 * k); q.grav = 0; q.drag = 5; }
  K.swirl(up(p, -0.6 * k), col, 0.8 * k, 1.4 * k, 0.7, 3, 0.1 * k, 1, c2);
  K.cloud(p, 6, mix(col, WHITE, 0.5), 0.5 * k, 0.7 * k, 0.8, 0.35);
  K.F.light(p, col, 30 * k, 8 * k, 0.4);
}

function poof(K, e, k, col, magic) {
  const p = e.p;
  for (let i = K.n(16); i--;) { const d = K.dir(); const q = K.vel(K.puff(along(p, d, 0.25 * k), col, 0.25 * k, K.rr(0.6, 0.95) * k, K.rr(0.6, 1.1), 0.9), d, K.rr(2, 4) * k); q.drag = 5; q.grav = -0.6; q.pop = 0.15; q.fin = 0; q.ero = 0.8; q.lit = magic ? 0.6 : 0.9; }
  K.ring(p, col, 0.3 * k, 1.5 * k, 0.3, null, 'shock', 1).a = 0.5;
  if (magic) { K.glints(p, 16, col, 0.6 * k, 0.14 * k, 0.9, 4 * k, 0.1); K.glow(p, col, 1.6 * k, 0.35, 2); for (let i = K.n(5); i--;) { const q = K.vel(K.sp('star', p, 0.8).s(0.09 * k, 0.02).c(mix(col, WHITE, 0.6), 2), K.dir(), 4 * k); q.drag = 4; q.spin = 6; q.add = 0.5; } }
}

function firework(K, e, p, k, col, kind) {
  const c2 = e.o.color ? mix(col, WHITE, 0.5) : C(K.pick(PAL.fireworks)), n = K.n(110), sp = 13 * k;
  K.flash(p, col, 3 * k, 0.2); K.glow(p, col, 6 * k, 0.6, 1, 0.4);
  const [u, v] = basis(K.dir());
  for (let i = 0; i < n; i++) {
    let d, c = col, s = sp;
    if (kind === 1) { const a = (i / n) * TAU; d = [0, 1, 2].map(j => u[j] * Math.cos(a) + v[j] * Math.sin(a)); if (i % 3 === 0) { d = K.dir(); s = sp * 0.5; c = c2; } }
    else { const y = 1 - (2 * (i + 0.5)) / n, rr = Math.sqrt(1 - y * y), a = i * 2.39996; d = [Math.cos(a) * rr, y, Math.sin(a) * rr]; if (kind === 2 && i % 2) { s = sp * 0.55; c = c2; } }
    const willow = kind === 3;
    const q = K.spark(p, d, s * K.rr(0.9, 1.05), willow ? C('#ffc060') : c, willow ? K.rr(2, 2.8) : K.rr(1.1, 1.6), 0.2 * k, 5); q.add = 0.8;
    q.drag = willow ? 1.8 : 1.6; q.grav = willow ? 3 : 2.5; q.asp = willow ? 0.12 : 0.06; q.flick = 0.4; q.c2(willow ? C('#ff7020') : c2, 3);
    if (i % 4 === 0) { const g = K.vel(K.glint(p, WHITE, 0.3 * k, 1.4, 4), d, s * 0.8); g.drag = 1.6; g.grav = 2.5; g.flick = 0.9; }
  }
  for (let i = K.n(5); i--;) { const q = K.puff(K.jit(p, 2 * k), mix(col, C('#807880'), 0.7), 1.5 * k, 4 * k, 2.5, 0.25); q.delay = 0.3; q.wind = 1; }
  K.F.light(p, col, 150 * k, 45 * k, 0.8, true);
}

function splat(K, e, col, kind, n = 16) {
  const { p, k } = e, near = p[1] - e.gy < 3;
  for (let i = K.n(n); i--;) { const d = K.dir(e.aimed ? [-e.dir[0], 0.5, -e.dir[2]] : UP, 1.3); const q = K.drop(p, col, K.rr(0.05, 0.11) * k, 1.2, e.gy, d, K.rr(2, 5.5) * Math.sqrt(k)); q.lit = 1; q.a = 1; if (i % 5 === 0) q.onLand = z => K.F.decal({ kind, pos: [z.x, z.y, z.z], size: 0.25 * k, color: col, life: 5 }); }
  const b = K.sp('splat', p, 0.25).s(0.3 * k, 0.6 * k).c(col); b.lit = 1; b.rot = K.rr(0, TAU); b.fin = 0; b.pull = 0.4; b.pop = 0.08;
  if (e.o.normal) K.F.decal({ kind, pos: p, normal: e.o.normal, size: 0.9 * k, color: col });
  else if (near) K.F.decal({ kind, pos: onG(e), size: (e.rad || 1) * k, color: col });
}

function floaters(K, e, cells, n, pal, s, life = 1.6, rise = 1) {
  const wide = e.rad && e.rad > 2.5, m = wide ? Math.round(n * 2.5) : n, dur = e.o.dur || 0.6;
  for (let i = 0; i < Math.max(Math.min(n, 3), K.n(m)); i++) {
    const a = K.rr(0, TAU), d = wide ? K.rr(0.5, e.rad) : K.rr(0.1, 0.4) * e.k;
    const at = [e.p[0] + Math.cos(a) * d, e.p[1] + K.rr(-0.1, 0.3) * e.k, e.p[2] + Math.sin(a) * d];
    const q = K.sp(K.pick(cells), at, life * K.rr(0.8, 1.2)).s(s * e.k * K.rr(0.75, 1.25)).c(K.pal(e.o, pal), 1.4);
    q.v(Math.cos(a) * 0.5 * e.k, rise * e.k * K.rr(0.8, 1.3), Math.sin(a) * 0.5 * e.k); q.drag = 0.8; q.turb = 0.5; q.pop = 0.25; q.fin = 0; q.fout = 0.35; q.delay = (i / m) * dur; q.rot = K.rr(-0.3, 0.3); q.pull = 0.4;
  }
  if (wide) K.ring(onG(e), K.pal(e.o, pal), 0.5, e.rad, 0.7, UP, 'shock', 1.5);
}

function flurry(K, e, cell, pal, n, s, life = 3) {
  const R0 = e.rad || 0.6 * e.k, wide = R0 > 2;
  for (let i = K.n(wide ? n * 2.2 : n); i--;) {
    const a = K.rr(0, TAU), d = wide ? K.rr(0, 1) : K.rr(0, R0), at = [e.p[0] + Math.cos(a) * d, e.p[1] + K.rr(-0.3, 0.6) * e.k, e.p[2] + Math.sin(a) * d];
    const q = K.flutter(typeof cell === 'function' ? cell() : cell, at, K.pal(e.o, pal), s * Math.min(1.5, e.k) * K.rr(0.7, 1.3), life * K.rr(0.7, 1.3), e.gy);
    const v = wide ? R0 * 2.2 * K.rr(0.4, 1.1) : K.rr(1.5, 4.5) * e.k;
    q.v(Math.cos(a) * v + (e.aimed ? e.dir[0] * 3 : 0), K.rr(1, 4), Math.sin(a) * v + (e.aimed ? e.dir[2] * 3 : 0));
  }
}

function stink(K, e, p, n, k, d) {
  const col = K.col(e.o, PAL.stink);
  for (let i = K.n(n); i--;) { const v = K.dir(d || UP, 0.9); const q = K.vel(K.puff(K.jit(p, 0.15 * k), col, 0.15 * k, K.rr(0.45, 0.75) * k, K.rr(1.2, 2), 0.5), v, K.rr(0.8, 2.2) * k); q.drag = 2.5; q.grav = -0.3; q.turb = 0.4; q.delay = K.rr(0, 0.25); q.lit = 0.8; }
}
function stinkLines(K, e, n, k) {
  const col = K.col(e.o, '#b8c860');
  for (let i = 0; i < n; i++) { const a = (i / n) * TAU + K.r(); const q = K.sp('wisp', [e.p[0] + Math.cos(a) * 0.4 * k, e.p[1] + 0.2, e.p[2] + Math.sin(a) * 0.4 * k], 1.6).s(0.3 * k, 0.5 * k).c(col, 1.2); q.rot = Math.PI / 2; q.vy = 0.8; q.a = 0.7; q.delay = i * 0.15; q.turb = 0.5; q.fin = 0.3; }
}

function bird(K, p, col, s, life) { const q = K.sp('bird0', p, life).s(s).c(col, 1.1); q.cell2 = S.bird1; q.fps = K.rr(12, 18); q.lit = 0.7; q.fin = 0.05; q.fout = 0.2; return q; }

function target(e, range) { return e.to || along(e.p, e.dir, range); }

export const R = {
  // ------------------------------------------------------------ combat
  hit: (K, e) => impact(K, e, false),
  hit_heavy: (K, e) => impact(K, e, true),
  bonk(K, e) {
    const { p, k } = e, col = K.col(e.o, PAL.gold);
    const b = K.sp('burst', p, 0.25).s(0.3 * k, 0.5 * k).c(C('#fff0b0'), 1.5); b.fin = 0; b.pop = 0.08; b.pull = 0.7; b.rot = K.r() * 6;
    for (let i = 0; i < 5; i++) { const a = (i / 5) * TAU; const q = K.sp('star', p, 0.7).s(0.13 * k, 0.06 * k).c(col, 1.6).v(Math.cos(a) * 2.5 * k, K.rr(2.5, 4) * k, Math.sin(a) * 2.5 * k); q.grav = 9; q.drag = 1; q.spin = K.rr(-9, 9); q.pop = 0.1; q.fin = 0; q.pull = 0.5; }
    for (let i = 0; i < 3; i++) { const q = K.sp('arc', p, 0.3).s(0.3 * k, 0.6 * k).c(WHITE, 1.5); q.rot = 0.6 + i * 1.0; q.fin = 0; q.pull = 0.6; q.delay = i * 0.03; }
    if (e.actor) dizzy(K, e, e.o.dur || 1.2);
  },
  ko_stars(K, e) { dizzy(K, e, e.o.dur || TUNE.dizzySec); },
  clang(K, e) {
    const { p, k } = e, col = K.col(e.o, '#ffc060');
    K.flash(p, C('#fff0d0'), 0.6 * k, 0.16, 'flare', 2); K.glow(p, col, 0.7 * k, 0.22, 1.2, 0.4);
    K.ring(p, C('#e0ecff'), 0.1, 0.8 * k, 0.22, null, 'shock', 1.5).a = 0.6;
    for (let i = K.n(22); i--;) { const q = K.spark(p, K.dir(e.aimed ? e.dir : null, 1.2), K.rr(4, 11) * k, col, K.rr(0.25, 0.6), 0.045 * k, 5); q.floor = e.gy; q.bounce = 0.4; q.grav = 12; }
    K.F.light(p, col, 20, 6, 0.15);
  },
  sparks(K, e) {
    const col = K.col(e.o, '#ffb050'), k = e.k;
    K.glow(e.p, col, 0.5 * k, 0.2, 2);
    for (let i = K.n(e.o.count || 24); i--;) { const q = K.spark(e.p, K.dir(e.o.normal || (e.aimed ? e.dir : UP), 1), K.rr(2, 8) * k, col, K.rr(0.4, 1), 0.04 * k, 5); q.floor = e.gy; q.bounce = 0.4; q.drag = 1; q.c2(C(PAL.fireDeep), 3); }
    K.F.light(e.p, col, 10, 5, 0.2);
  },
  slash(K, e) {
    const k = e.k * (e.actor ? Math.max(0.6, Math.min(1.6, e.actor.height / 1.8)) : 1), col = K.col(e.o, '#d8ecff');
    const f = norm([e.dir[0], 0, e.dir[2]]), side = cross(f, UP), tilt = (K.F.flip = -(K.F.flip || 1)) * K.rr(0.5, 1.0);
    const ax = norm([side[0] * Math.cos(tilt), Math.sin(tilt), side[2] * Math.cos(tilt)]), sg = K.F.flip;
    const rad = 1.1 * k, c = along(e.p, f, -rad * 0.7), m = 16, buf = new Float32Array(m * 3), sd = [0, 0, 0];
    let a0 = 0, a1 = 0;
    const at = (u, out) => { const a = (a0 + (a1 - a0) * u) * sg; for (let j = 0; j < 3; j++) out[j] = f[j] * Math.cos(a) + ax[j] * Math.sin(a); return out; };
    K.task(e.o.dur || TUNE.slashSec, (t, dt, u) => {
      a1 = -1.4 + 2.8 * ease(u * 2.2 + 0.15); a0 = -1.4 + 2.8 * clamp01(u * 1.3 - 0.3);
      for (let i = 0; i < m; i++) { at(i / (m - 1), sd); for (let j = 0; j < 3; j++) buf[i * 3 + j] = c[j] + sd[j] * rad; }
      K.F.rib.strip(buf, m, x => 0.32 * k * Math.sin(Math.PI * Math.min(1, x * 0.8 + 0.05)) + 0.01, x => Math.min(1, (1 - u) * 1.6) * (0.2 + 0.8 * x), col, 2.4, 2, x => at(x, sd));
      K.F.rib.strip(buf, m, x => 0.08 * k * x, x => (1 - u) * x, col, 2);
    });
  },
  shockwave(K, e) {
    const rad = e.rad || 3 * e.k, tinted = e.o.color != null || e.o.tint != null, col = K.col(e.o, '#e8d8c0'), g = onG(e), air = e.p[1] - e.gy > 1.5;
    if (air) {
      for (let i = 0; i < 2; i++) { const q = K.wave(e.p, col, Math.min(0.3, rad * 0.2), rad * (1 - i * 0.25), 0.5, null, K.PRESSURE, 1.2); q.a = 0.75 - i * 0.25; q.delay = i * 0.08; }
      K.wave(e.p, col, Math.min(0.3, rad * 0.2), rad, 0.5, UP, K.WAVE, 1.2).a = 0.6;
      return;
    }
    const dust = dustCol(K, { ...e, o: {} });
    K.quake(g, e.gy, rad, tinted ? mix(dust, col, 0.4) : dust, tinted ? col : mix(dust, col, 0.7));
    for (let i = K.n(10); i--;) { const a = K.rr(0, TAU), d = [Math.cos(a), 0.05, Math.sin(a)]; const q = K.spark(up(g, 0.15), d, rad * 4, tinted ? col : dust, 0.28, 0.05, 1.2); q.grav = 0; q.drag = 3; q.a = 0.5; q.add = tinted ? 0.8 : 0.3; q.lit = tinted ? 0 : 0.8; }
    groundBits(K, e, 8, 1.5);
    K.F.burst(g, rad * 1.3, 8);
  },
  roar(K, e) {
    const k = e.k, dur = e.o.dur || TUNE.roarSec, range = e.rad || TUNE.roarRangeM * Math.sqrt(k), col = K.col(e.o, '#fff4e0');
    let acc = 0, acc2 = 0, n = 0;
    const d0 = e.to && !e.o.dir ? norm(sub(e.to, e.p)) : e.dir;
    K.task(dur, (t, dt, u) => {
      const p = e.follow(), d = e.actor && !e.o.dir && !e.to ? [Math.sin(e.actor.yaw), 0, Math.cos(e.actor.yaw)] : d0, pw = Math.min(1, t * 8) * (1 - u * u);
      acc += dt * 8; acc2 += dt * 40 * K.F.density;
      while (acc >= 1) {
        acc--; n++;
        const q = K.vel(K.wave(along(p, d, 0.2), col, 0.15 * k, range * 0.38, 0.55, d, n % 2 ? K.PRESSURE : K.WAVE, 1.5), d, range * 2.2);
        q.drag = 1.2; q.add = 0.5; q.a = TUNE.roarAlpha * pw; q.fin = 0.15; q.fout = 0.8;
      }
      while (acc2 >= 1) { acc2--; const v = K.dir(d, 0.45); const q = K.spark(along(p, v, 0.4), v, range * K.rr(2, 3.2), col, 0.35, 0.055 * k, 1.2); q.grav = 0; q.drag = 1; q.asp = 0.06; q.a = 0.6 * pw; q.add = 0.4; }
      if (K.r() < dt * 14) { const at = along(p, K.dir([d[0], 0, d[2]], 0.4), K.rr(1, range * 0.8)); at[1] = e.gy + 0.3; const q = K.vel(K.puff(at, dustCol(K, { ...e, o: {} }).map(v => v * TUNE.dustGain), 0.3, 0.9 * k, 0.9, 0.25), d, 6); q.soft = e.gy; }
      K.now('glow', p[0] + d[0] * 0.3, p[1] + d[1] * 0.3, p[2] + d[2] * 0.3, 0.6 * k, col, 1, 0.1 * pw);
    });
    for (let i = K.n(10); i--;) { const at = along(e.p, K.dir([d0[0], 0, d0[2]], 0.5), K.rr(1, range * 0.7)); at[1] = e.gy + 0.2; const q = K.flutter('leaf', at, C(K.pick(leafPal(K.F, e.o))), 0.07, 1.6, e.gy); K.vel(q, [d0[0], 0.5, d0[2]], 9); q.delay = K.rr(0, 0.4); }
    K.F.burst(along(e.p, d0, range * 0.4), range * 0.7, 7);
  },
  ground_crack(K, e) {
    const g = onG(e), col = dustCol(K, e), sf = e.surf === 'grass' || e.surf === 'leaves' ? 'dirt' : e.S.n ? e.surf : 'stone';
    if (e.to) { // a fissure racing along the ground
      const d = sub(e.to, g), L = Math.hypot(d[0], d[2]), n = Math.max(2, Math.ceil(L / 1.2));
      for (let i = 0; i <= n; i++) K.after((i / n) * Math.min(0.6, L / 18), () => {
        const x = g[0] + (d[0] * i) / n, z = g[2] + (d[2] * i) / n, y = K.F.ground(x, g[1] + 1, z) ?? g[1], at = [x, y + 0.1, z];
        K.F.decal({ kind: 'crack', pos: at, size: 1.8 * e.k });
        K.cloud(up(at, 0.3), 3, col, 0.4, 0.8 * e.k, 0.9, 0.55, 1.5);
        K.F.debris(at, sf, 3, { k: 0.8 * e.k, speed: 6, up: 1 });
      });
      return;
    }
    const rad = e.rad || 2.5 * e.k;
    K.F.decal({ kind: 'crack', pos: g, size: rad * 2, life: 12 }); K.F.decal({ kind: 'crack', pos: g, size: rad * 1.3, life: 12 });
    K.F.decal({ kind: 'soot', pos: g, size: rad * 1.2, color: '#2a2018', opacity: 0.5 });
    K.quake(g, e.gy, rad * 1.1, col, mix(col, C('#e8d8c0'), 0.4));
    K.F.debris(up(g, 0.2), sf, 16, { k: e.k, speed: 7, up: 1, size: [rad, 0.1, rad] });
    K.F.burst(g, rad * 1.5, 9);
  },

  // ------------------------------------------------------------ movement and ground
  dust(K, e) {
    const k = e.k, low = e.p[1] - e.gy < 0.6;
    if (e.surf === 'water' && low) return R.splash(K, { ...e, k: k * 0.5 });
    if (low) { K.dustRing(e.p, 9, dustCol(K, e), 0.9 * k, 0.6 * k, 0.9, 0.7, e.gy); groundBits(K, e, 5, 0.8); }
    else K.cloud(e.p, 9, dustCol(K, e), 0.5 * k, 0.7 * k, 1, 0.65);
  },
  land_dust(K, e) {
    const k = e.k;
    if (e.surf === 'water') return R.splash(K, e);
    K.dustRing(e.p, 8 + 4 * k, dustCol(K, e), 1.2 * k, 0.65 * k, 0.7 + 0.3 * k, e.surf === 'carpet' || e.surf === 'metal' ? 0.35 : 0.7, e.gy);
    groundBits(K, e, 6, 1 + k * 0.3);
    if (k > 1.3) K.wave(onG(e), dustCol(K, e), 0.3, 2 * k, 0.6, UP, K.GUST).a = 0.35;
  },
  footstep(K, e) {
    const k = e.k, g = onG(e);
    if (e.surf === 'water') return R.ripple(K, { ...e, k: 0.5 * k });
    if (e.surf === 'mud' || e.surf === 'sand' || e.surf === 'dirt' || e.o.print) K.F.decal({ kind: 'footprint', pos: g, size: 0.3 * k, rot: Math.atan2(e.dir[0], e.dir[2]), life: 6, color: e.surf === 'mud' ? '#2a1e14' : undefined });
    if (e.surf === 'mud') return groundBits(K, e, 2, 0.5);
    if (e.surf === 'metal' || e.surf === 'glass') return;
    for (let i = K.n(2); i--;) { const q = K.puff(up(g, 0.1 * k), dustCol(K, e), 0.1 * k, 0.35 * k, 0.6, e.surf === 'stone' || e.surf === 'wood' ? 0.3 : 0.45); q.v(K.rr(-0.4, 0.4), 0.4, K.rr(-0.4, 0.4)); q.soft = e.gy; }
  },
  skid(K, e) {
    const k = e.k, g = onG(e), d = e.aimed ? e.dir : [0, 0, 0];
    for (let i = K.n(7); i--;) { const q = K.puff(K.jit(up(g, 0.15), 0.2, 0.05), dustCol(K, e), 0.2 * k, 0.75 * k, K.rr(0.6, 1), 0.65); q.v(d[0] * 2 + K.rr(-1, 1), K.rr(0.3, 1), d[2] * 2 + K.rr(-1, 1)); q.delay = i * 0.03; q.soft = e.gy; }
    groundBits(K, e, 5, 0.8);
  },
  speed_lines(K, e) {
    const k = e.k, dur = e.o.dur || 0.6, col = K.col(e.o, '#ffffff'), h = e.actor ? e.actor.height : 1.6; let acc = 0;
    K.task(dur, (t, dt) => {
      acc += dt * 50 * Math.max(0.4, K.F.density); const c = e.follow();
      let d = e.dir; if (e.actor && !e.o.dir) { const v = e.actor.vel; d = Math.hypot(v[0], v[2]) > 1 ? norm(v) : [Math.sin(e.actor.yaw), 0, Math.cos(e.actor.yaw)]; }
      while (acc >= 1) { acc--; const a = K.rr(0, TAU), rr = K.rr(0.4, 1) * k; const at = [c[0] + Math.cos(a) * rr - d[0] * 0.5, c[1] + K.rr(-0.5, 0.5) * h, c[2] + Math.sin(a) * rr - d[2] * 0.5]; const q = K.spark(at, [-d[0], -d[1], -d[2]], 12, col, 0.3, 0.05 * k, 1.5); q.grav = 0; q.drag = 0; q.asp = 0.09; q.a = 0.85; q.add = 0.5; q.fin = 0.2; }
    });
  },

  // ------------------------------------------------------------ destruction
  debris(K, e) {
    const k = e.k, sf = e.o.surface ? e.surf : 'stone', size = e.o.size, n = e.o.count || 12;
    if (sf === 'glass') return shatterGlass(K, e, size);
    K.F.debris(e.p, sf, n, { k, size, dir: e.aimed ? e.dir : null, color: e.o.color, speed: 5 });
    K.cloud(e.p, 8, dustCol(K, e), 0.5 * k, 0.8 * k, 1.1, 0.55);
    K.burstBits(sf === 'wood' ? 'chip' : 'rock', e.p, 12, C(e.o.color || e.S.chip), 0.05 * k, 5, e.gy, e.aimed ? e.dir : null);
  },
  splinters(K, e) {
    const k = e.k, col = K.col(e.o, '#b08050');
    K.burstBits('chip', e.p, 26, () => mix(col, C('#6a4424'), K.r()), 0.09 * k, 6 * Math.sqrt(k), e.gy, e.aimed ? [e.dir[0], 0.6, e.dir[2]] : null, 1.6);
    if (!e.o.prop) K.F.debris(e.p, 'wood', 6, { k: 0.7 * k, dir: e.aimed ? e.dir : null, color: e.o.color });
    K.cloud(e.p, 6, C('#c0a080'), 0.4 * k, 0.6 * k, 0.9, 0.45);
  },
  shatter(K, e) { if (e.o.prop && e.surf !== 'glass') return R.debris(K, e); shatterGlass(K, e, e.o.size); },
  crumble(K, e) {
    const k = e.k, rad = e.rad || 1.2 * k, col = dustCol(K, e), sf = e.o.surface ? e.surf : 'stone', dur = e.o.dur || 0.8, top = Math.max(e.p[1], e.gy + 1.5 * k);
    for (let i = 0; i < 6; i++) K.after((i / 6) * dur, () => {
      const at = [e.p[0] + K.rr(-rad, rad) * 0.6, top - (i / 6) * (top - e.gy) * 0.7, e.p[2] + K.rr(-rad, rad) * 0.6];
      K.F.debris(at, sf, 4, { k, speed: 2, size: [rad, 0.5, rad], color: e.o.color });
      K.cloud(at, 4, col, rad * 0.5, 1 * k, 1.6, 0.55, 0.3);
    });
    K.after(dur * 0.6, () => K.dustRing(e.p, 14, col, rad * 1.8, 1.1 * k, 1.8, 0.55, e.gy));
  },
  high_note(K, e) { // a sung note so high that glass gives way
    const dur = e.o.dur || 1.2, rad = e.rad || 8, col = K.col(e.o, '#c8e8ff'); let acc = 0;
    K.task(dur, (t, dt, u) => { acc += dt * 6; while (acc >= 1) { acc--; const p = e.follow(); const q = K.wave(p, col, 0.2, rad * (0.4 + u * 0.5), 0.6, null, K.PRESSURE, 1.2); q.a = 0.35; if (K.r() < 0.5) { const n = K.vel(K.sp('note', p, 0.9).s(0.15).c(col, 1.5), K.dir(e.dir, 1), 4); n.drag = 2; n.turb = 2; } } });
    const pts = e.o.targets || Array.from({ length: 6 }, (_, i) => { const a = (i / 6) * TAU + K.r(); return [e.p[0] + Math.cos(a) * rad * 0.5, e.p[1] - 0.5, e.p[2] + Math.sin(a) * rad * 0.5]; });
    pts.forEach((p, i) => K.after(dur * 0.5 + i * 0.12, () => shatterGlass(K, { ...e, p, k: 0.6, aimed: false, o: {}, gy: K.F.ground(p[0], p[1], p[2]) ?? e.gy })));
  },

  // ------------------------------------------------------------ fire
  explosion(K, e) { explosion(K, e, e.rad ? Math.max(0.5, e.rad / 2.5) : e.k, K.col(e.o, PAL.fire)); },
  cannon(K, e) {
    const { p, k } = e, d = e.to && !e.o.dir ? norm(sub(e.to, p)) : e.dir, col = K.col(e.o, PAL.fire);
    K.flash(along(p, d, 0.4), col, 1.8 * k, 0.15, 'flare', 5);
    for (let i = K.n(12); i--;) { const q = K.vel(K.flame(along(p, d, 0.2), col, 0.3 * k, 0.9 * k, K.rr(0.15, 0.3), 3), K.dir(d, 0.25), K.rr(6, 16) * k); q.drag = 6; }
    K.sparks(p, 24, col, 16 * k, d, 0.35, 0.6, 0.035 * k);
    for (let i = K.n(22); i--;) { const s = K.rr(1, 12); const q = K.vel(K.puff(along(p, d, 0.3), C(i % 3 ? '#d8d4cc' : '#a8a49c'), 0.3 * k, K.rr(1.2, 2.2) * k, K.rr(1.8, 3.2), 0.75), K.dir(d, 0.3), s * k); q.drag = 3.2; q.grav = -0.4; q.wind = 0.8; q.turb = 0.3; q.fin = 0.03; }
    const [u, v] = basis(d), c = along(p, d, 1.5 * k); // smoke ring
    for (let i = 0, n = K.n(14); i < n; i++) { const a = (i / n) * TAU, o = [0, 1, 2].map(j => u[j] * Math.cos(a) + v[j] * Math.sin(a)); const q = K.puff(along(c, o, 0.4 * k), C('#eeeeea'), 0.2 * k, 0.6 * k, 1.8, 0.6); q.v(d[0] * 5 + o[0] * 1.5, d[1] * 5 + o[1] * 1.5, d[2] * 5 + o[2] * 1.5); q.drag = 2; }
    K.F.light(along(p, d, 1), col, 80 * k, 14, 0.3, true);
  },
  fireball(K, e) {
    const k = e.k, col = K.col(e.o, PAL.fire), to = target(e, 8); let acc = 0;
    K.flash(e.p, col, 0.8 * k, 0.2);
    K.fly(e.p, to, e.o.speed || TUNE.fireballSpeedMps, (p, u, dt, at) => {
      K.now('glow', ...p, 1.1 * k, col, 2.5, 0.8); const c = K.now('fire0', ...p, 0.5 * k, col, 2.4, 1, 0.4); c.fire = 1.2; c.rot = u * 20;
      K.trail(at, u, 0.3, 0.35 * k, col, 2.2, 1);
      acc += dt * 70 * Math.max(0.4, K.F.density);
      while (acc >= 1) { acc--; const q = K.flame(K.jit(at(Math.max(0, u - K.r() * 0.08)), 0.12 * k), col, 0.45 * k, 0.2 * k, 0.4); q.vy = 1; if (K.r() < 0.25) { const s = K.puff(p, C(PAL.soot), 0.2 * k, 0.6 * k, 0.9, 0.35); s.vy = 0.8; } if (K.r() < 0.3) K.vel(K.ember(p, col, 0.04, 0.6), K.dir(), 2); }
    }, p => { const gy = K.F.ground(p[0], p[1] + 0.5, p[2]) ?? p[1] - 5; explosion(K, { ...e, p, gy, o: {} }, 0.7 * k, col); }, e.o.arc || 0);
  },
  fire_breath(K, e) {
    const k = e.k, col = K.col(e.o, PAL.fire), dur = e.o.dur || TUNE.breathSec, acc = {};
    const big = e.actor ? Math.max(0.5, Math.min(3, e.actor.height / 2.2)) : 1;
    const L = K.F.holdLight(e.p, col, 40 * big, 14 * big);
    K.task(dur, (t, dt, u) => {
      const p = e.follow(); let d = e.dir, range = e.rad || e.o.range || TUNE.breathRangeM * (e.actor ? Math.max(0.4, big * 0.8) : 1) * Math.sqrt(k);
      if (e.to) { const v = sub(e.to, p); range = Math.max(1, Math.hypot(...v)); d = norm(v); } else if (e.actor && !e.o.dir) d = norm([Math.sin(e.actor.yaw), -0.12 * big, Math.cos(e.actor.yaw)]);
      const pw = Math.min(1, t * 6) * Math.min(1, (1 - u) * 5);
      K.breath(p, d, range, k * Math.sqrt(big), col, dt, acc, Math.max(0.05, pw));
      if (L) { L.position.set(p[0] + d[0] * range * 0.5, p[1] + d[1] * range * 0.5 + 0.5, p[2] + d[2] * range * 0.5); L.intensity = 50 * big * pw; }
    }, () => L?.remove());
  },
  flame_puff(K, e) {
    const k = e.k, col = K.col(e.o, PAL.fire);
    K.glow(e.p, col, 1.3 * k, 0.35, 2);
    if (e.aimed) for (let i = K.n(12); i--;) { const q = K.vel(K.flame(e.p, col, 0.15 * k, 0.6 * k, K.rr(0.3, 0.55)), K.dir(e.dir, 0.35), K.rr(3, 7) * k); q.drag = 4; q.grav = -2; }
    else K.fireBurst(e.p, 12, col, 0.5 * k, 0.55 * k, 0.55);
    for (let i = K.n(4); i--;) { const q = K.puff(K.jit(e.p, 0.2), C(PAL.soot), 0.3 * k, 0.8 * k, 1.2, 0.4); q.vy = 1.5; q.delay = 0.2; }
    K.sparks(e.p, 10, col, 5, e.aimed ? e.dir : UP, 1, 0.6);
    K.F.light(e.p, col, 30 * k, 8, 0.4);
  },
  fireworks(K, e) {
    const n = e.o.count || 3, k = e.k, high = e.p[1] - e.gy > 8;
    for (let i = 0; i < n; i++) {
      const col = K.pal(e.o, PAL.fireworks), kind = (K.r() * 4) | 0, spread = e.rad || 6 * k;
      const off = i ? [K.rr(-spread, spread), K.rr(-2, 3), K.rr(-spread, spread) * 0.5] : [0, 0, 0];
      const top = [e.p[0] + off[0], e.p[1] + (high ? 0 : e.o.height || 14 * k) + off[1], e.p[2] + off[2]];
      K.after(i * 0.45 + (i ? K.rr(0, 0.2) : 0), () => {
        if (high) return firework(K, e, top, k, col, kind);
        const from = [e.p[0] + off[0] * 0.3, e.p[1], e.p[2] + off[2] * 0.3];
        K.fly(from, top, 22, (p, u, dt, at) => { K.now('glow', ...p, 0.5 * k, C('#ffd090'), 4); K.trail(at, u, 0.3, 0.08 * k, C('#ffb060'), 3); if (K.r() < 0.7) K.spark(p, K.dir([0, -1, 0], 0.5), 3, C('#ffb060'), 0.4, 0.04); }, p => firework(K, e, p, k, col, kind));
      });
    }
  },

  // ------------------------------------------------------------ magic
  smoke_puff(K, e) { poof(K, e, e.k, K.col(e.o, '#d8d4d0'), false); },
  poof(K, e) { poof(K, e, e.k, K.col(e.o, '#d8c0ff'), true); },
  magic_burst(K, e) { magicBurst(K, e, e.rad ? Math.max(0.6, e.rad > 3 ? 1.67 + (e.rad - 3) / 5 : e.rad / 1.8) : e.k, K.col(e.o, PAL.magic)); if (e.rad) K.ring(onG(e), K.col(e.o, PAL.magic), 0.3, e.rad * 1.1, 0.5, UP, 'shock', 2.5); },
  magic_bolt(K, e) {
    const k = e.k, col = K.col(e.o, PAL.magic), to = target(e, 8);
    K.flash(e.p, col, 0.7 * k, 0.2);
    K.fly(e.p, to, e.o.speed || TUNE.boltSpeedMps, (p, u, dt, at) => {
      K.now('glow', ...p, 0.7 * k, col, 3); const s = K.now('sparkle', ...p, 0.35 * k, WHITE, 3); s.rot = u * 15;
      K.trail(at, u, 0.4, 0.16 * k, col, 3); K.trail(at, u, 0.5, 0.3 * k, col, 1.5, 1);
      if (K.r() < 0.8 * K.F.density + 0.2) K.vel(K.glint(K.jit(p, 0.1), col, 0.1 * k, 0.5), K.dir(), 1);
    }, p => magicBurst(K, { ...e, p }, 0.7 * k, col), e.o.arc || 0);
  },
  sparkle(K, e) {
    const k = e.k, col = K.col(e.o, '#ffe080');
    if (e.rad && e.rad > 2.5) { K.ring(onG(e), col, 0.5, e.rad, 0.7, UP, 'shock', 2); for (let i = K.n(50); i--;) { const a = K.rr(0, TAU), d = Math.sqrt(K.r()) * e.rad; const q = K.glint([e.p[0] + Math.cos(a) * d, e.gy + K.rr(0.2, 2.2), e.p[2] + Math.sin(a) * d], col, 0.2, 1); q.vy = 1.2; q.delay = (d / e.rad) * 0.4; } }
    const h = e.actor ? e.actor.height : 1;
    for (let i = K.n(14 * Math.min(2, k)); i--;) { const at = e.actor && e.lifted ? [e.p[0] + K.rr(-0.5, 0.5) * k, e.actor.pos[1] + K.rr(0.1, 1.1) * h, e.p[2] + K.rr(-0.5, 0.5) * k] : K.jit(e.p, 0.45 * k); const q = K.glint(at, i % 3 ? col : WHITE, K.rr(0.08, 0.2) * Math.sqrt(k), K.rr(0.5, 1)); q.vy = K.rr(0.2, 1); q.delay = K.rr(0, e.o.dur || 0.4); q.pull = 0.4; }
    K.glow(e.p, col, 0.9 * k, 0.4, 1.2, 0.5);
    if (e.actor && k >= 1.5) K.swirl(() => e.actor.pos, col, 0.7, h * 1.1, 0.9, 3, 0.07);
  },
  zap(K, e) {
    const k = e.k, col = K.col(e.o, '#90b8ff'), to = target(e, 5);
    K.bolt(e.p, to, col, 0.07 * k, e.o.dur || 0.35, 0.1, 3);
    K.flash(e.p, col, 0.6 * k, 0.25); K.flash(to, col, 1.2 * k, 0.3); K.glow(to, col, 1.8 * k, 0.4, 2.5);
    K.sparks(to, 18, col, 8, null, 1, 0.4);
    K.F.light(to, col, 50, 10, 0.3, true);
  },
  lightning(K, e) {
    const k = e.k, col = K.col(e.o, '#b8c8ff'), hitAt = onG(e), top = e.o.from || [hitAt[0] + K.rr(-6, 6), hitAt[1] + (e.o.height || 40), hitAt[2] + K.rr(-6, 6)];
    K.bolt(top, hitAt, col, 0.35 * k, 0.5, 0.09, 6);
    K.after(0.12, () => K.bolt(top, hitAt, col, 0.25 * k, 0.3, 0.09, 3));
    K.F.skyFlash(1);
    K.flash(up(hitAt, 0.5), col, 4 * k, 0.4); K.glow(up(hitAt, 1), col, 6 * k, 0.6, 3);
    K.ring(up(hitAt, 0.05), col, 0.5, 5 * k, 0.5, UP, 'shock', 2.5);
    K.sparks(up(hitAt, 0.2), 30, col, 12, UP, 1.3, 0.7, 0.05);
    K.cloud(up(hitAt, 0.5), 8, C('#605c60'), 1, 1.4 * k, 1.8, 0.5, 1);
    if (e.surf !== 'water') K.F.decal({ kind: 'scorch', pos: hitAt, size: 3 * k });
    K.F.light(up(hitAt, 3), col, 400, 40, 0.5, true);
  },
  // Merlin's magic: a promising glow that sputters, coughs sparks and dies in a curl of smoke.
  fizzle(K, e) {
    const k = e.k, col = K.col(e.o, PAL.magic), dur = e.o.dur || 1.3; let next = 0.25;
    K.task(dur, (t, dt, u) => {
      const p = e.follow(), on = u < 0.3 ? 1 : Math.sin(t * 37) + Math.sin(t * 23) > 0.6 + u ? 0.8 : 0.1, s = (u < 0.3 ? ease(u / 0.3) : 1 - (u - 0.3)) * k;
      K.now('glow', ...p, 0.9 * s + 0.1, col, 3, on); const q = K.now('sparkle', ...p, 0.45 * s * on + 0.04, WHITE, 3); q.rot = t * 8;
      if (t > next && u < 0.85) { next = t + K.rr(0.12, 0.25); for (let i = K.n(7); i--;) { const z = K.spark(p, K.dir(UP, 1.2), K.rr(1.5, 4), i % 2 ? col : C(PAL.magic2), 0.6, 0.04 * k); z.grav = 9; z.drag = 1; } const w = K.puff(p, C('#8a8490'), 0.12 * k, 0.45 * k, 0.9, 0.6); w.vy = 0.8; }
      if (u > 0.3 && u < 0.7 && K.r() < 0.3) { const g = K.glint(p, col, 0.08 * k, 0.8); g.v(K.rr(-0.5, 0.5), 0.5, K.rr(-0.5, 0.5)); g.grav = 5; g.drag = 0.5; }
    }, () => { const p = e.follow(); for (let i = 0; i < 5; i++) { const w = K.puff(p, C('#55505a'), 0.1 * k, 0.4 * k, 1.4, 0.55); w.v(K.rr(-0.2, 0.2), 1 + i * 0.2, K.rr(-0.2, 0.2)); w.delay = i * 0.06; w.turb = 0.5; } const g = K.glint(p, col, 0.12 * k, 0.7); g.grav = 6; g.drag = 0; g.vy = 1; });
  },
  // Swirling ribbons wind up the body, a flash, and a column of light.
  teleport(K, e) {
    const k = e.k, col = K.col(e.o, '#8c8cff'), c2 = e.o.color ? mix(col, WHITE, 0.5) : C(PAL.magic2), h = (e.actor ? e.actor.height : 1.8) * (e.actor ? 1 : k), rad = (e.rad || (e.actor ? e.actor.radius + 0.5 : 0.9)) * (e.rad ? 1 : k);
    const one = (g, inward) => {
      K.swirl(g, col, rad, h * 1.3, 1.1, 6, 0.16 * k, 1.6, c2);
      const rn = K.sp('rune', up(g, 0.05), 1.3).s(rad * 0.6, rad * 1.6).c(col, 2.5); rn.axis(FLAT, 0, 1, 0); rn.add = 1; rn.spin = 3; rn.fin = 0.2;
      for (let i = K.n(30); i--;) { const a = K.rr(0, TAU); const q = K.glint([g[0] + Math.cos(a) * rad, g[1] + K.rr(0, h), g[2] + Math.sin(a) * rad], i % 4 ? col : c2, 0.13 * k, 0.9); q.vy = 2.5; q.delay = K.rr(0, 0.7); }
      K.after(inward ? 0.05 : 0.55, () => {
        const c = up(g, h * 0.5);
        K.flash(c, col, 1.6 * k, 0.3); K.glow(c, col, 2.4 * k, 0.6, 1.8);
        const b = K.sp('beam', up(g, 4), 0.7).s(rad * 0.9, 0.05).c(mix(col, WHITE, 0.4), 3); b.axis(AXIS, 0, 5, 0); b.add = 1; b.fin = 0.1;
        K.ring(up(g, 0.06), col, 0.3, rad * 3, 0.5, UP, 'shock', 2.5);
        poof(K, { ...e, p: c }, 0.8 * k, mix(col, WHITE, 0.35), true);
        K.F.light(c, col, 50, 12, 0.6, true);
      });
    };
    one([e.p[0], e.p[1] - e.gy < 2.5 ? e.gy : e.p[1], e.p[2]], !!e.o.arrive);
    if (e.to) K.after(0.7, () => one([e.to[0], K.F.ground(e.to[0], e.to[1] + 0.5, e.to[2]) ?? e.to[1], e.to[2]], true));
  },
  // Streams of sorcery from the caster's hands into a target.
  spell_cast(K, e) {
    const k = e.k, col = K.col(e.o, PAL.magic), c2 = e.o.color ? mix(col, WHITE, 0.5) : C(PAL.magic2), to = target(e, 5), dur = e.o.dur || 1.2;
    K.swirl(up(to, -0.9), col, 0.9 * k, 2.2, dur + 0.3, 4, 0.12 * k, 1.5, c2);
    K.task(dur, (t, dt, u) => {
      const p = e.follow(), al = Math.min(1, t * 5) * Math.min(1, (1 - u) * 4);
      K.stream(p, to, col, 0.14 * k, t, al, 4, 0.35 * k, ease(t * 4), c2);
      K.now('glow', ...p, 0.6 * k, col, 3, al); K.now('flare', ...p, 0.5 * k, WHITE, 2, al * 0.8).rot = t * 3;
      if (t > 0.2) { K.now('glow', ...to, 1.4 * k, col, 2, al * 0.8); if (K.r() < 0.6) K.vel(K.glint(K.jit(to, 0.5), K.r() < 0.3 ? c2 : col, 0.14, 0.6), K.dir(), 2); }
    }, () => magicBurst(K, { ...e, p: to }, k, col));
  },

  // ------------------------------------------------------------ comedy and emotes
  hearts(K, e) { floaters(K, e, ['heart'], e.o.count || 7, ['#ff4a78', '#ff6a90', '#ff3060'], 0.2); },
  music_notes(K, e) { floaters(K, { ...e, o: { dur: 1.2, ...e.o } }, ['note', 'notes'], e.o.count || 6, PAL.notes, 0.22, 1.8, 1.1); },
  zzz(K, e) {
    const wide = e.rad > 2.5;
    if (wide) { floaters(K, e, ['zee', 'note'], 8, ['#b8c8ff', '#d8c0ff'], 0.2, 2, 0.8); K.cloud(e.p, 10, C('#a8b0ff'), e.rad * 0.4, 1.5, 1.5, 0.25); return; }
    const n = e.o.count || Math.max(3, Math.round((e.o.dur || 1.8) / 0.6)), col = K.col(e.o, '#c8d8ff');
    for (let i = 0; i < n; i++) { const q = K.icon('zee', e.p, col, 0.1, 1.8, e.att); q.s(0.12 * e.k, 0.28 * e.k); q.lin = true; q.delay = i * 0.6; const ph = i; q.fn = (z, dt, u) => { z.x = (0.15 + u * 0.4 + Math.sin(u * 6 + ph) * 0.08) * e.k + (e.att ? 0 : e.p[0]); z.y = u * 1.1 * e.k + (e.att ? 0 : e.p[1]); z.rot = Math.sin(u * 5 + ph) * 0.25; }; }
  },
  sweat(K, e) {
    const col = K.col(e.o, '#90c8ff'), k = e.k;
    for (let i = 0; i < 5; i++) { const a = (i / 5) * TAU + K.r(); const q = K.sp('sweat', [e.p[0] + Math.cos(a) * 0.15 * k, e.p[1] - 0.1 * k, e.p[2] + Math.sin(a) * 0.15 * k], 0.6).s(0.1 * k).c(col, 1.3).v(Math.cos(a) * 1.6 * k, K.rr(1, 2) * k, Math.sin(a) * 1.6 * k); q.grav = 8; q.pop = 0.1; q.fin = 0; q.delay = (i % 3) * 0.12; q.pull = 0.5; q.rot = -Math.cos(a) * 0.6; }
  },
  tears(K, e) {
    const col = K.col(e.o, '#80c0ff'), k = e.k, dur = e.o.dur || 1.5; let acc = 0;
    K.task(dur, (t, dt) => {
      acc += dt * 22 * Math.max(0.5, K.F.density); const p = e.follow(), yaw = e.actor ? e.actor.yaw : Math.atan2(e.dir[0], e.dir[2]), sx = Math.cos(yaw), sz = -Math.sin(yaw), f = [Math.sin(yaw), Math.cos(yaw)];
      while (acc >= 1) { acc--; for (const s of [-1, 1]) { const at = [p[0] + sx * s * 0.08 * k + f[0] * 0.12, p[1] + 0.06 * k, p[2] + sz * s * 0.08 * k + f[1] * 0.12]; const q = K.drop(at, col, 0.05 * k, 0.9, e.gy, norm([sx * s + f[0] * 0.4, 0.9 + K.rr(-0.1, 0.1), sz * s + f[1] * 0.4]), 2.6 * k); q.c(col, 1.4); q.lit = 0.3; q.grav = 9; } }
    });
  },
  anger(K, e) {
    const col = K.col(e.o, '#ff3020'), k = e.k, dur = e.o.dur || TUNE.emoteSec, b = e.att ? [0, 0, 0] : e.p;
    const q = K.icon('anger', e.p, col, 0.2 * k, dur, e.att); q.fn = z => { const s = 0.26 * k * (1 + 0.18 * Math.max(0, Math.sin(z.t * 14))); z.s0 = z.s1 = s; z.x = b[0] + 0.22 * k; z.y = b[1] + 0.15 * k; };
    for (let i = 0; i < 6; i++) { const s = i % 2 ? 1 : -1; const w = K.puff(e.p, WHITE, 0.06 * k, 0.25 * k, 0.6, 0.7); w.v(s * 1.8 * k, 1.2, 0); w.x += s * 0.2 * k; w.delay = i * 0.15; }
  },
  idea(K, e) {
    const col = K.col(e.o, '#ffe060'), k = e.k, b = e.att ? [0, 0, 0] : e.p, dur = e.o.dur || TUNE.emoteSec;
    const q = K.icon('bulb', e.p, col, 0.3 * k, dur, e.att); q.c(col, 1.8); q.fn = z => { z.y = b[1] + (0.35 + Math.sin(z.t * 5) * 0.03) * k; };
    const g = K.glow(up(b, 0.4 * k), col, 0.6 * k, dur, 1.5, 0.6); g.att = e.att; g.s(0.6 * k); g.fout = 0.3;
    K.glints(up(e.p, 0.4 * k), 8, col, 0.3 * k, 0.1 * k, 0.6, 1.5);
  },
  alert(K, e) { const k = e.k, b = e.att ? [0, 0, 0] : e.p; const q = K.icon('bang', e.p, K.col(e.o, '#ffb020'), 0.3 * k, e.o.dur || 1, e.att); q.fn = z => { z.y = b[1] + 0.35 * k + Math.abs(Math.sin(z.t * 9)) * 0.08 * Math.max(0, 1 - z.t * 2); }; },
  stink(K, e) { stink(K, e, e.p, 10, e.k); stinkLines(K, e, 4, e.k); for (let i = 0; i < 3; i++) { const c = e.p, ph = i * 2; const q = K.sp('bug', c, e.o.dur || 2.2).s(0.05 * e.k); q.fn = z => { const t = z.t * 5 + ph; z.x = c[0] + Math.cos(t) * 0.5 * e.k; z.y = c[1] + 0.4 + Math.sin(t * 1.7) * 0.25; z.z = c[2] + Math.sin(t * 1.3) * 0.5 * e.k; }; } },
  burp(K, e) {
    const k = e.k, d = e.dir; stink(K, e, along(e.p, d, 0.2), 9, k * 0.9, d);
    for (let i = 0; i < 3; i++) { const q = K.vel(K.ring(along(e.p, d, 0.2), K.col(e.o, '#c8d880'), 0.08 * k, 0.5 * k, 0.5, d, 'ring', 1), d, 2.5 * k); q.delay = i * 0.1; q.a = 0.6; q.add = 0.3; }
  },
  fart(K, e) {
    const k = e.k, d = e.o.dir ? e.dir : [-e.dir[0], 0.1, -e.dir[2]];
    for (let i = K.n(12); i--;) { const q = K.vel(K.puff(e.p, K.col(e.o, '#a0a050'), 0.1 * k, K.rr(0.4, 0.7) * k, K.rr(1, 1.8), 0.6), K.dir(d, 0.6), K.rr(1.5, 3.5) * k); q.drag = 3.5; q.grav = -0.3; q.pop = 0.1; q.turb = 0.3; }
  },

  // ------------------------------------------------------------ liquids
  splash(K, e) {
    const k = e.k, col = K.col(e.o, PAL.water), wy = K.F.pool(e.p[0], e.p[1], e.p[2]), y = wy != null && Math.abs(wy - e.p[1]) < 3 ? wy : e.p[1] - e.gy < 1 ? e.gy : e.p[1], c = [e.p[0], y + 0.03, e.p[2]];
    for (let i = K.n(36 * Math.min(2, 0.5 + k * 0.5)); i--;) { const a = K.rr(0, TAU), o = K.rr(0.15, 0.6); const q = K.drop([c[0] + Math.cos(a) * 0.25 * k, c[1], c[2] + Math.sin(a) * 0.25 * k], col, K.rr(0.04, 0.09) * k, 1.6, y, norm([Math.cos(a) * o, 1, Math.sin(a) * o]), K.rr(3, 7.5) * Math.sqrt(k)); q.c(col, 1.3); q.lit = 0.6; }
    for (let i = 0; i < 2; i++) { const q = K.sp('crown', up(c, 0.4 * k), 0.6).s(0.5 * k, (1.1 - i * 0.3) * k).c(mix(col, WHITE, 0.5), 1.2); q.mode = UPRIGHT; q.asp = i ? -1.3 : 1.3; q.a = 0.6; q.lit = 0.7; q.delay = i * 0.08; q.fin = 0.05; q.vy = 0.8; q.ero = 0.6; }
    for (let i = K.n(8); i--;) { const q = K.puff(K.jit(up(c, 0.3 * k), 0.3 * k, 0.1), mix(col, WHITE, 0.6), 0.25 * k, 0.8 * k, K.rr(0.6, 1.1), 0.5); q.v(K.rr(-1.5, 1.5) * k, K.rr(1.5, 4) * k, K.rr(-1.5, 1.5) * k); q.grav = 3; q.soft = y; }
    const col2 = K.puff(up(c, 0.2), WHITE, 0.2 * k, 0.5 * k, 0.8, 0.7); col2.vy = 6 * Math.sqrt(k); col2.grav = 9; col2.drag = 1; col2.delay = 0.12;
    R.ripple(K, { ...e, p: c, k: k * 1.3 });
    const f = K.sp('foam', c, 2).s(0.5 * k, 1.6 * k).c(WHITE); f.axis(FLAT, 0, 1, 0); f.lit = 1; f.a = 0.7; f.rot = K.r() * 6;
  },
  ripple(K, e) {
    const k = e.k, col = K.col(e.o, '#e0f0ff'), wy = K.F.pool(e.p[0], e.p[1], e.p[2]), y = (wy != null && Math.abs(wy - e.p[1]) < 3 ? wy : e.p[1]) + 0.03;
    for (let i = 0; i < 3; i++) { const q = K.sp('ring', [e.p[0], y, e.p[2]], 1.4).s(0.15 * k, (e.rad || 1.3 * k) * (1 - i * 0.2)).c(col, 1.1); q.axis(FLAT, 0, 1, 0); q.a = 0.7; q.lit = 0.6; q.add = 0.3; q.delay = i * 0.22; q.fout = 0.9; }
  },
  mud_splat(K, e) { splat(K, e, K.col(e.o, PAL.mud), 'mud', 20); K.F.debris(e.p, 'mud', 5, { k: 0.5 * e.k, speed: 4, color: e.o.color }); },
  goo(K, e) {
    const col = K.col(e.o, PAL.goo); splat(K, e, col, 'goo', 18);
    for (let i = K.n(8); i--;) { const q = K.vel(K.sp('dot', e.p, 0.9).s(0.08 * e.k, 0.05 * e.k).c(col, 1.2), K.dir(UP, 1), K.rr(2, 4)); q.grav = 10; q.lit = 0.6; q.floor = e.gy + 0.02; q.stick = true; }
    for (let i = K.n(5); i--;) { const q = K.sp('bubble', K.jit(onG(e), 0.4 * e.k, 0), 0.8).s(0.03, 0.1 * e.k).c(col, 1.5); q.y += 0.08; q.delay = K.rr(0.2, 0.8); q.fout = 0.1; }
  },
  food_splat(K, e) {
    const kind = e.o.kind || K.F.lastShot(e.p), col = K.col(e.o, { pie: '#fff0d8', apple: '#d8c060', tomato: '#d8301e', cake: '#ffd0e0', egg: '#ffc830' }[kind] || '#d8402a');
    splat(K, e, col, 'splat', 16);
    K.burstBits('dot', e.p, 8, kind === 'pie' ? C('#d8a060') : mix(col, WHITE, 0.3), 0.04 * e.k, 4, e.gy);
  },

  // ------------------------------------------------------------ celebrations and nature
  confetti(K, e) {
    const k = e.k, d = e.aimed ? e.dir : UP;
    for (let i = K.n(e.o.count || 70); i--;) { const q = K.flutter(i % 4 ? 'confetti' : 'square', e.p, K.pal(e.o, PAL.confetti), K.rr(0.05, 0.08) * k, K.rr(2.2, 3.5), e.gy); K.vel(q, K.dir(d, 0.75), K.rr(5, 10) * Math.sqrt(k)); q.drag = 3; q.grav = 3; q.flip = K.rr(6, 12); q.spin = K.rr(-8, 8); q.lit = 0.6; }
    K.ring(e.p, WHITE, 0.1, 1 * k, 0.25, null, 'shock', 1).a = 0.5;
  },
  petals(K, e) { flurry(K, e, 'petal', e.o.variant === 'blossom' ? PAL.blossom : PAL.petals, e.o.count || 44, 0.085); },
  leaves(K, e) { const pal = leafPal(K.F, e.o); flurry(K, e, pal === PAL.autumn ? () => (K.r() < 0.5 ? 'maple' : 'leaf') : 'leaf', pal, e.o.count || 30, 0.11); },
  feathers(K, e) {
    for (let i = K.n(e.o.count || 16); i--;) { const q = K.flutter('feather', K.jit(e.p, 0.15), K.col(e.o, '#f4f0e8'), K.rr(0.1, 0.16) * e.k, K.rr(2.5, 4), e.gy); K.vel(q, K.dir(UP, 1.5), K.rr(2, 5)); q.drag = 4; q.grav = 1.6; q.turb = 1.2; q.spin = K.rr(-1.5, 1.5); }
    K.cloud(e.p, 4, WHITE, 0.3, 0.4 * e.k, 0.6, 0.4);
  },
  straw(K, e) {
    for (let i = K.n(e.o.count || 40); i--;) { const q = K.flutter('straw', K.jit(e.p, 0.3 * e.k), K.col(e.o, K.pick(['#e0c060', '#c8a040', '#f0d888'])), K.rr(0.08, 0.14) * e.k, K.rr(1.5, 2.5), e.gy); K.vel(q, K.dir(e.aimed ? e.dir : UP, 1.2), K.rr(3, 7)); q.grav = 5; q.drag = 2.5; q.spin = K.rr(-10, 10); }
    K.cloud(e.p, 6, C('#d8c088'), 0.5 * e.k, 0.7 * e.k, 1, 0.4);
  },
  coins(K, e) {
    const col = K.col(e.o, PAL.gold);
    for (let i = K.n(e.o.count || 14); i--;) { const q = K.bit('coin', e.p, col, 0.09 * e.k, K.rr(0.9, 1.4), e.gy); K.vel(q, K.dir(UP, 0.7), K.rr(4, 7)); q.c(col, 1.8); q.lit = 0.3; q.spin = 0; q.rot = 0; q.flip = K.rr(8, 14); q.bounce = 0.45; if (i % 3 === 0) K.glint(K.jit(e.p, 0.5), col, 0.15, 0.6).delay = K.rr(0, 0.4); }
    K.glow(e.p, col, 0.8 * e.k, 0.3, 1.5, 0.6);
  },
  pickup(K, e) {
    const kind = e.o.kind, col = K.col(e.o, kind === 'heart' ? '#ff4060' : kind === 'secret' ? '#ffd040' : kind && kind !== 'coin' ? '#a0e8ff' : PAL.gold), k = e.k * (kind === 'secret' ? 1.8 : 1);
    K.ring(e.p, col, 0.15 * k, 0.7 * k, 0.3, null, 'ring', 2); K.glow(e.p, col, 0.7 * k, 0.25, 1.5, 0.7);
    K.glints(e.p, 10, col, 0.2 * k, 0.18 * k, 0.55, 3.5 * k, 0.05);
    if (kind === 'heart') floaters(K, e, ['heart'], 5, ['#ff4060', '#ff7090'], 0.12, 1);
    if (kind === 'secret') { K.swirl(up(e.p, -0.8), col, 0.7, 2.2, 1.2, 4, 0.1); const b = K.sp('beam', up(e.p, 2), 1).s(0.6, 0.1).c(col, 2); b.axis(AXIS, 0, 3, 0); b.add = 1; }
    const s = K.sp('star', e.p, 0.45).s(0.14 * k, 0.02).c(col, 2); s.vy = 2.5; s.drag = 3; s.spin = 8; s.add = 0.5; s.pop = 0.1;
  },
  crumbs(K, e) {
    const col = K.col(e.o, '#c08848');
    K.burstBits('rock', e.p, e.o.count || 16, () => mix(col, C('#7a4a20'), K.r() * 0.7), 0.04 * e.k, 3 * Math.sqrt(e.k), e.gy, e.aimed ? e.dir : null, 1.2);
    if (e.rad > 2.5) K.dustRing(e.p, 12, C('#d8b080'), e.rad, 0.6, 0.8, 0.4, e.gy);
  },
  birds_burst(K, e) {
    const n = Math.max(5, K.n(e.o.count || (e.rad ? 40 : 18))), c = e.p, R0 = e.rad || 6, gull = e.o.variant === 'gull' || e.o.kind === 'gull';
    for (let i = 0; i < n; i++) {
      const a = K.rr(0, TAU), sp = K.rr(5, 9), rise = K.rr(1, 4), turn = K.rr(0.8, 1.8) * (e.rad ? 1 : K.r() < 0.5 ? -1 : 1), ph = K.rr(0, 6), out = e.aimed && !e.rad;
      const q = bird(K, c, gull && !e.o.color ? C('#f0f0f0') : K.pal(e.o, PAL.birds), K.rr(0.2, 0.3) * Math.min(1.5, e.k), K.rr(1.8, 2.8));
      q.delay = K.rr(0, 0.35); const d0 = out ? Math.atan2(e.dir[2], e.dir[0]) + K.rr(-0.7, 0.7) : a;
      q.fn = (z, dt, u) => { const t = z.t, an = d0 + (out ? 0.2 : turn) * t * (e.rad ? 1.5 : 0.5), d = e.rad ? R0 * ease(t / 1.6) * (0.6 + 0.4 * Math.sin(ph)) : sp * t; z.x = c[0] + Math.cos(an) * d; z.z = c[2] + Math.sin(an) * d; z.y = c[1] + rise * t * (e.rad ? 0.4 + u : 1) + Math.sin(t * 6 + ph) * 0.2; z.rot = Math.sin(t * 3 + ph) * 0.3; };
    }
    R.feathers(K, { ...e, o: { count: 10, color: e.o.color || (gull ? '#ffffff' : '#8ab0f0') } });
  },
};
