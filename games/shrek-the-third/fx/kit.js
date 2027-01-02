// Building blocks shared by one-shot effects and emitters.
import { S } from './atlas.js';
import { STRETCH, FLAT, AXIS, UPRIGHT, WAVE, GUST, PRESSURE } from './particles.js';
import { rgb } from '../gfx/looks.js';
import { TUNE, PAL, scaled, boltPath } from './tuning.js';
import { rng } from '../core/math.js';

const cache = new Map();
export const C = c => { if (Array.isArray(c)) return c; if (c?.isColor) return [c.r, c.g, c.b]; let v = cache.get(c); if (!v) { v = rgb(c); if (cache.size < 2000) cache.set(c, v); } return v; };
export const mix = (a, b, t) => [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, a[2] + (b[2] - a[2]) * t];
export const WHITE = [1, 1, 1];
export const TAU = Math.PI * 2;
export const ease = t => 1 - (1 - Math.min(1, Math.max(0, t))) ** 3;
export const clamp01 = t => (t < 0 ? 0 : t > 1 ? 1 : t);
export const sub = (a, b) => [a[0] - b[0], a[1] - b[1], a[2] - b[2]];
export const norm = a => { const l = Math.hypot(a[0], a[1], a[2]) || 1; return [a[0] / l, a[1] / l, a[2] / l]; };
export const cross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
export const along = (p, d, k) => [p[0] + d[0] * k, p[1] + d[1] * k, p[2] + d[2] * k];
// Two axes perpendicular to d.
export const basis = d => { const u = norm(cross(d, Math.abs(d[1]) > 0.95 ? [1, 0, 0] : [0, 1, 0])); return [u, cross(u, d)]; };

export function makeKit(F) {
  const K = F.K = { S, C, mix, WHITE, TAU };
  K.reseed = s => { K.r = rng(s); K.forget?.(); };
  K.reseed(11);
  const r = (a = 0, b = 1) => a + (b - a) * K.r();
  K.rr = r; K.pick = l => l[Math.floor(K.r() * l.length)];
  K.n = n => scaled(n, F.density);
  K.col = (o, d) => C(o.color ?? o.tint ?? d);
  K.pal = (o, l) => (o.color != null ? C(o.color) : C(K.pick(Array.isArray(o.colors) ? o.colors : l)));
  // random unit vector, optionally in a cone around d
  K.dir = (d, spread = 1) => {
    const z = r(-1, 1), a = r(0, TAU), q = Math.sqrt(1 - z * z), v = [q * Math.cos(a), z, q * Math.sin(a)];
    return d ? norm([d[0] + v[0] * spread, d[1] + v[1] * spread, d[2] + v[2] * spread]) : v;
  };
  const sp = (pool, cell, p, life) => { const q = pool.spawn(p[0], p[1], p[2]); q.cell = typeof cell === 'string' ? S[cell] ?? 0 : cell; q.life = life; q.seed = K.r() * 10; return q; };
  K.sp = (cell, p, life = 1) => sp(F.fx, cell, p, life);      // front layer
  K.bk = (cell, p, life = 1) => sp(F.smoke, cell, p, life);   // sorted smoke layer
  K.now = (cell, x, y, z, s, col, k = 1, a = 1, add = 1) => { const q = F.fx.once(x, y, z); q.cell = typeof cell === 'string' ? S[cell] : cell; q.s0 = s; q.c(col, k); q.a = a; q.add = add; return q; };
  K.nowSoft = (cell, x, y, z, s, col, a = 1) => { const q = F.smoke.once(x, y, z); q.cell = typeof cell === 'string' ? S[cell] : cell; q.s0 = s; q.c(col); q.a = a; q.lit = 1; return q; };
  K.vel = (q, d, s) => q.v(d[0] * s, d[1] * s, d[2] * s);
  K.jit = (p, j, jy = j) => [p[0] + r(-j, j), p[1] + r(-jy, jy), p[2] + r(-j, j)];

  // ---- primitives
  K.glow = (p, col, s, life = 0.3, k = 2, a = 1) => { const q = K.sp('glow', p, life).s(s, s * 1.3).c(col, k); q.add = 1; q.a = a; q.fin = 0; q.fout = 1; q.pull = 0.5; return q; };
  K.flash = (p, col, s, life = 0.2, cell = 'flare', k = 3) => { const q = K.sp(cell, p, life).s(s, s * 1.4).c(col, k * (0.5 + 0.5 * F.flashK)); q.add = 1; q.fin = 0; q.fout = 0.8; q.rot = r(0, TAU); q.pull = 0.6; return q; };
  K.ring = (p, col, s0, s1, life = 0.4, n = null, cell = 'ring', k = 1.5) => {
    // a wide ring drawn from a sprite turns into a broad glowing band, so wide ones get a thin front
    if (s1 > TUNE.bigRingM && (cell === 'shock' || cell === 'ring')) { const q = K.wave(p, col, s0, s1, life, n, WAVE, Math.min(k, TUNE.bigRingGain)); q.a = TUNE.bigRingAlpha; return q; }
    const q = K.sp(cell, p, life).s(s0, s1).c(col, k); q.add = 0.75; q.fin = 0; q.fout = 0.8; if (n) q.axis(FLAT, n[0], n[1], n[2]); else q.pull = 0.5; return q;
  };
  // A front spreading from s0 to s1 metres. kind: WAVE thin line, GUST swept dust, PRESSURE soft arcs of air.
  K.WAVE = WAVE; K.GUST = GUST; K.PRESSURE = PRESSURE;
  K.wave = (p, col, s0, s1, life, n, kind = WAVE, k = 1) => {
    const q = (kind === GUST ? K.bk : K.sp)('shock', p, life).s(s0, s1 * 1.08).c(col, k);
    q.wave = kind; q.rot = r(0, TAU); q.fin = 0; q.fout = 0.6;
    if (kind === GUST) { q.lit = 1; q.fin = 0.08; } else q.add = 0.5;
    if (n) q.axis(FLAT, n[0], n[1], n[2]); else q.pull = 0.5;
    return q;
  };
  // 1 for a lone hit, less for each further hit landing close by at the same moment.
  const recent = []; K.forget = () => { recent.length = 0; };
  K.crowd = p => {
    for (let i = recent.length - 1; i >= 0; i--) if (F.time - recent[i][3] > TUNE.hitCrowdSec || recent[i][3] > F.time) recent.splice(i, 1);
    let n = 0; for (const h of recent) if (Math.hypot(h[0] - p[0], h[2] - p[2]) < TUNE.hitCrowdM) n++;
    recent.push([p[0], p[1], p[2], F.time]);
    return 1 / (1 + n * 0.35);
  };
  K.puff = (p, col, s0, s1, life = 1, a = 0.6) => { const q = K.bk(S.puff0 + ((K.r() * 4) | 0), p, life).s(s0, s1).c(col, r(0.85, 1.1)); q.a = a; q.lit = 1; q.rot = r(0, TAU); q.spin = r(-0.8, 0.8); q.ero = 0.6; q.drag = 2.5; q.fin = 0.1; q.fout = 0.6; return q; };
  K.flame = (p, col, s0, s1, life = 0.6, k = 2.4) => { const q = K.sp(S.fire0 + ((K.r() * 2) | 0), p, life).s(s0, s1).c(col, k * 0.8); q.add = 0.35; q.fire = 1.05; q.a = 0.9; q.ero = 0.7; q.rot = r(0, TAU); q.spin = r(-2, 2); q.fin = 0.1; q.fout = 0.5; q.drag = 2; return q; };
  K.tongue = (p, col, s, life = 0.5, k = 2.6) => { const q = K.sp(S.flame0 + ((K.r() * 2) | 0), p, life).s(s, s * 0.5).c(col, k * 0.8); q.mode = UPRIGHT; q.asp = 0.8; q.add = 0.3; q.fire = 1.1; q.ero = 0.6; q.rot = r(-0.25, 0.25); q.fin = 0.15; q.fout = 0.5; return q; };
  K.spark = (p, d, speed, col, life = 0.4, s = 0.03, k = 4) => { const q = K.vel(K.sp('streak', p, life).s(s, s * 0.3).c(col, k), d, speed); q.mode = STRETCH; q.asp = 0.035; q.add = 1; q.grav = 9; q.drag = 2; q.fin = 0; q.fout = 0.6; return q; };
  K.ember = (p, col, s = 0.04, life = 1.2, k = 4) => { const q = K.sp('ember', p, life).s(s, s * 0.3).c(col, k); q.add = 1; q.turb = 1; q.flick = 0.5; q.fin = 0.05; return q; };
  K.glint = (p, col, s = 0.15, life = 0.6, k = 3) => { const q = K.sp('sparkle', p, life).s(s, s * 0.2).c(col, k); q.add = 0.85; q.pop = 0.12; q.fin = 0; q.fout = 0.5; q.spin = r(-2, 2); q.drag = 3; return q; };
  K.bit = (cell, p, col, s, life, floor) => { const q = K.sp(cell, p, life).s(s).c(col, r(0.8, 1.15)); q.lit = 1; q.rot = r(0, TAU); q.spin = r(-10, 10); q.grav = 12; q.fin = 0; q.fout = 0.25; if (floor != null) { q.floor = floor + s * 0.3; q.bounce = 0.3; } return q; };
  K.flutter = (cell, p, col, s, life, floor) => { const q = K.sp(cell, p, life).s(s).c(col, r(0.85, 1.15)); q.lit = 0.85; q.rot = r(0, TAU); q.spin = r(-3, 3); q.flip = r(2, 5); q.grav = 2.2; q.drag = 2.6; q.turb = 0.9; q.wind = 0.6; q.fin = 0.03; q.fout = 0.2; if (floor != null) { q.floor = floor + 0.02; q.stick = true; } return q; };
  K.drop = (p, col, s, life, floor, d, speed) => { const q = K.vel(K.sp('drop', p, life).s(s, s * 0.7).c(col), d, speed); q.mode = STRETCH; q.asp = 0.02; q.lit = 0.7; q.grav = 12; q.fin = 0; q.fout = 0.2; q.a = 0.9; if (floor != null) { q.floor = floor; q.bounce = -1; } return q; };
  // a comic icon that pops in and bobs
  K.icon = (cell, p, col, s, life = TUNE.emoteSec, att) => { const q = K.sp(cell, att ? [0, 0, 0] : p, life).s(s).c(col, 1.3); q.pop = 0.25; q.fin = 0; q.fout = 0.2; q.pull = 0.8; q.att = att || null; return q; };

  // ---- compound
  K.sparks = (p, n, col, speed = 6, d = null, spread = 0.8, life = 0.4, s = 0.03) => { for (let i = K.n(n); i--;) K.spark(p, K.dir(d, spread), speed * r(0.4, 1.2), col, life * r(0.6, 1.3), s * r(0.7, 1.3)); };
  K.cloud = (p, n, col, rad, s, life = 1, a = 0.6, up = 0.5) => { for (let i = K.n(n); i--;) { const d = K.dir(); const q = K.puff(along(p, d, rad * r(0, 0.5)), col, s * 0.5, s * r(0.9, 1.4), life * r(0.7, 1.2), a); q.v(d[0] * rad * 3, d[1] * rad * 2 + up, d[2] * rad * 3); q.drag = 3.5; } };
  K.dustRing = (p, n, col, rad, s, life = 0.8, a = 0.5, gy = p[1]) => {
    const m = K.n(n);
    for (let i = 0; i < m; i++) { const an = (i / m) * TAU + r(-0.2, 0.2), sp2 = rad * r(2.6, 3.6); const q = K.puff([p[0] + Math.cos(an) * rad * 0.15, gy + s * 0.35, p[2] + Math.sin(an) * rad * 0.15], col, s * 0.4, s * r(0.9, 1.4), life * r(0.7, 1.2), a); q.v(Math.cos(an) * sp2, r(0.2, 0.8), Math.sin(an) * sp2); q.drag = 3.5; q.soft = gy; }
  };
  // What a blow to the ground sends out: a thin front, dust swept along the floor and a low skirt of puffs.
  K.quake = (p, gy, rad, dust, col, power = 1) => {
    const g = [p[0], gy + 0.06, p[2]], up = [0, 1, 0], d = dust.map(v => v * TUNE.dustGain);
    const w = K.wave(g, col, Math.min(0.4, rad * 0.2), rad, TUNE.waveSec, up, WAVE, TUNE.waveGain); w.a = TUNE.waveAlpha * power;
    const s = K.wave([p[0], gy + 0.04, p[2]], d, rad * 0.25, rad * 1.02, TUNE.gustSec, up, GUST); s.a = TUNE.gustAlpha * power;
    const size = Math.min(TUNE.waveDustMaxM, 0.35 + rad * 0.13), m = K.n(Math.min(28, 8 + rad * TUNE.waveDustPerM));
    for (let i = 0; i < m; i++) {
      const an = (i / m) * TAU + r(-0.25, 0.25), reach = rad * r(0.55, 0.95), sp2 = reach * 4.2;
      const q = K.puff([p[0] + Math.cos(an) * rad * 0.12, gy + size * 0.3, p[2] + Math.sin(an) * rad * 0.12], d, size * 0.35, size * r(0.8, 1.3), r(0.6, 1.0), TUNE.waveDustAlpha * power);
      q.v(Math.cos(an) * sp2, r(0.3, 1.1), Math.sin(an) * sp2); q.drag = 4.6; q.soft = gy; q.asp = 1.3; q.rot = r(-0.3, 0.3); q.spin = r(-0.4, 0.4); q.ero = 0.75; q.delay = r(0, 0.05);
    }
    return w;
  };
  K.burstBits = (cell, p, n, col, s, speed, floor, d = null, life = 1.2) => { for (let i = K.n(n); i--;) { const v = K.dir(d || [0, 1, 0], d ? 0.9 : 1.3); K.vel(K.bit(cell, K.jit(p, 0.1), typeof col === 'function' ? col() : col, s * r(0.6, 1.4), life * r(0.7, 1.3), floor), v, speed * r(0.4, 1.1)); } };
  K.glints = (p, n, col, rad, s = 0.15, life = 0.7, speed = 2, spreadT = 0.2) => { for (let i = K.n(n); i--;) { const d = K.dir(); const q = K.vel(K.glint(along(p, d, rad * r(0.2, 1)), typeof col === 'function' ? col() : col, s * r(0.6, 1.4), life * r(0.6, 1.3)), d, speed * r(0.3, 1.2)); q.delay = r(0, spreadT); } };
  K.fireBurst = (p, n, col, rad, s, life = 0.7) => { for (let i = K.n(n); i--;) { const d = K.dir(); d[1] = d[1] * 0.7 + 0.3; const q = K.vel(K.flame(along(p, d, rad * 0.2), col, s * 0.5, s * r(1, 1.6), life * r(0.6, 1.2)), d, rad * r(2, 4.5)); q.drag = 4; q.grav = -1.5; } };

  // ---- timed effects: fn(t, dt, u) each frame
  K.task = (dur, fn, end) => { const t = { t: 0, dur, fn, end, keep: F.keeping, dead: false }; F.tasks.push(t); return t; };
  K.after = (sec, fn) => K.task(sec, null, fn);

  const buf = new Float32Array(3 * 128);
  K.buf = buf;
  // Lightning between two points with forks.
  K.bolt = (a, b, col, w = 0.08, life = 0.35, jag = 0.12, forks = 3) => {
    let paths = [], next = -1;
    const build = () => {
      const main = boltPath(a, b, K.r, jag, 5); paths = [[main, 1]]; const n = main.length / 3, L = Math.hypot(...sub(b, a)), d = norm(sub(b, a));
      for (let i = 0; i < forks; i++) { const j = Math.floor(r(0.15, 0.75) * n) * 3, s0 = [main[j], main[j + 1], main[j + 2]]; paths.push([boltPath(s0, along(s0, K.dir(d, 0.9), L * r(0.15, 0.35)), K.r, 0.15, 3), 0.5]); }
    };
    build();
    return K.task(life, (t, dt, u) => {
      if (t > next + 0.07) { next = t; if (t > 0.05) build(); }
      const al = (1 - u * u) * (0.7 + 0.3 * Math.sin(t * 60));
      for (const [pts, k] of paths) { F.rib.strip(pts, pts.length / 3, x => w * k * (k < 1 ? 1 - x * 0.8 : 1), () => al, col, 4); F.rib.strip(pts, pts.length / 3, () => w * k * 4, () => al * 0.25, col, 2); }
    });
  };
  // Wispy strands spiralling around a centre.
  K.swirl = (c, col, rad, h, life = 1, n = 4, w = 0.12, turns = 1.5, col2) => {
    const m = 20, get = typeof c === 'function' ? c : () => c;
    return K.task(life, (t, dt, u) => {
      const o = get(), head = ease(u * 1.3), tail = clamp01(u * 1.3 - 0.3), al = Math.min(1, u * 6) * (1 - u * u);
      for (let s = 0; s < n; s++) {
        for (let i = 0; i < m; i++) {
          const f = tail + (head - tail) * (i / (m - 1)), an = (s / n) * TAU + f * turns * TAU + t * 3, rr = rad * (1 - f * 0.55) * (0.8 + 0.2 * Math.sin(f * 9 + s));
          buf[i * 3] = o[0] + Math.cos(an) * rr; buf[i * 3 + 1] = o[1] + f * h; buf[i * 3 + 2] = o[2] + Math.sin(an) * rr;
        }
        F.rib.strip(buf, m, x => w * Math.sin(x * Math.PI) + 0.005, x => al * (0.3 + 0.7 * x), col2 && s % 2 ? col2 : col, 2.5, 1, null, 3);
      }
    });
  };
  // A crackling, wavering stream from a to b, drawn for one frame.
  K.stream = (a, b, col, w, t, al = 1, n = 3, amp = 0.25, reach = 1, col2) => {
    const d = sub(b, a), L = Math.hypot(...d) || 1, [u, v] = basis(norm(d)), m = Math.min(40, Math.max(10, (L * 4) | 0));
    for (let s = 0; s < n; s++) {
      for (let i = 0; i < m; i++) {
        const f = (i / (m - 1)) * reach, env = Math.sin(Math.PI * Math.min(1, f)) * amp * (s ? 1 : 0.3), an = f * 9 - t * 12 + s * 2.1;
        const wob = Math.sin(f * 23 + t * 31 + s * 5) * 0.3;
        const x = Math.cos(an) * env + wob * env, y = Math.sin(an) * env;
        for (let k = 0; k < 3; k++) buf[i * 3 + k] = a[k] + d[k] * f + u[k] * x + v[k] * y;
      }
      const cc = col2 && s === n - 1 ? col2 : col;
      F.rib.strip(buf, m, x => w * (s ? 0.7 : 1) * (0.5 + 0.8 * Math.sin(Math.PI * Math.min(0.98, x * 0.9 + 0.05))), () => al, cc, 2.6, s ? 1 : 0, null, L);
    }
  };
  // Travelling projectile drawn by a task.
  K.fly = (a, b, speed, each, end, arc = 0) => {
    const L = Math.hypot(...sub(b, a)), dur = Math.max(0.08, L / speed), at = u => [a[0] + (b[0] - a[0]) * u, a[1] + (b[1] - a[1]) * u + arc * 4 * u * (1 - u), a[2] + (b[2] - a[2]) * u];
    return K.task(dur, (t, dt, u) => each(at(u), u, dt, at), () => end?.(b));
  };
  K.trail = (at, u, span, w, col, k = 3, style = 0) => { const m = 12; for (let i = 0; i < m; i++) { const p = at(Math.max(0, u - span * (1 - i / (m - 1)))); buf[i * 3] = p[0]; buf[i * 3 + 1] = p[1]; buf[i * 3 + 2] = p[2]; } F.rib.strip(buf, m, x => w * x, x => x, col, k, style, null, 2); };

  // Jet of flame for one frame.
  K.breath = (p, d, range, k, col, dt, acc, power = 1) => {
    const speed = range * 2.3, [u, v] = basis(d);
    acc.f = (acc.f || 0) + dt * 70 * Math.max(0.35, F.density) * power; acc.s = (acc.s || 0) + dt * 14 * F.density * power; acc.e = (acc.e || 0) + dt * 40 * F.density * power;
    const gy = F.ground(p[0] + d[0] * range * 0.7, p[1], p[2] + d[2] * range * 0.7);
    while (acc.f >= 1) {
      acc.f--; const a = r(0, TAU), j = r(0, 0.16), cu = Math.cos(a) * j, cv = Math.sin(a) * j, dd = [d[0] + u[0] * cu + v[0] * cv, d[1] + u[1] * cu + v[1] * cv, d[2] + u[2] * cu + v[2] * cv];
      const s = (0.25 + range * 0.11) * Math.sqrt(k);
      const q = K.vel(K.flame(along(p, d, r(0, speed * dt)), col, 0.08 * k + range * 0.01, s * r(0.8, 1.4), r(0.55, 0.8), 2.6), dd, speed * r(0.8, 1.15));
      q.drag = 1.9; q.grav = -2.5; q.turb = 0.8; q.fin = 0.03; q.fire = 1.2; q.add = 0.3; q.a = 0.8;
      if (gy != null) { q.floor = gy + 0.1; q.bounce = 0.1; q.soft = gy - 0.2; }
    }
    while (acc.s >= 1) { acc.s--; const q = K.vel(K.puff(along(p, d, range * r(0.5, 0.9)), C(PAL.soot), 0.4 * k, (0.8 + range * 0.15) * k, r(1.2, 2), 0.4), d, speed * 0.25); q.vy += 1.5; q.delay = 0.2; q.drag = 1.5; }
    while (acc.e >= 1) { acc.e--; const q = K.spark(p, K.dir(d, 0.3), speed * r(0.6, 1.2), col, r(0.4, 0.9), 0.025 * k); q.grav = 1; q.drag = 1.2; }
    K.now('glow', p[0] + d[0] * 0.2, p[1] + d[1] * 0.2, p[2] + d[2] * 0.2, 0.5 * k * power, col, 1.5, 0.6);
    const L = range * 0.22, core = K.now('beam', p[0] + d[0] * L, p[1] + d[1] * L, p[2] + d[2] * L, 0.16 * k + range * 0.02, mix(col, WHITE, 0.3), 1.6, 0.5 * power);
    core.axis(AXIS, d[0] * L, d[1] * L, d[2] * L);
  };
  return K;
}
