// The basalt golem, in stiff parts. All places are in the whole figure's metres; front is -z.
//
// part        turns at            hangs on    reaches (x, y, z)
// hips        0, 2.20, 0          ground      x ±1.3   y 1.5..2.8   z ±0.8
// chest       0, 2.70, 0          hips        x ±1.9   y 2.5..5.9   z -1.2..1.3
// head        0, 4.75, -0.85      chest       x ±0.6   y 4.5..5.8   z -1.6..-0.5
// pauldron    ±1.95, 4.65, -0.1   chest       x 1.3..3.0  y 4.1..5.9  z ±1.0
// upperarm    ±2.05, 4.45, -0.1   chest       y 3.0..4.7
// forearm     ±2.35, 3.05, -0.1   upperarm    y 0.8..3.3
// thigh       ±0.80, 2.10, 0      hips        y 1.1..2.4
// shin        ±0.95, 1.20, 0      thigh       y 0.4..1.4
// foot        ±1.00, 0.45, 0      shin        y 0..0.7  z -1.0..0.6
import * as K from './kit.mjs';
import { basalt, slag, bronze, AMBER, EMBER } from './stuff.mjs';
const { Piece, hewn, placed, union, minus, both, sphere, egg, box, limb, plane, hull, rough, carved, facing, ease, clamp, mix, blend, hex, strokes, seg, rune, noise, billows, fract, dice, add, sub, scale, smin, smax, cast, cells } = K;
const { abs, sin, cos, max, min, floor, PI, atan2 } = Math;
const hypot = (a, b, c = 0) => Math.sqrt(a * a + b * b + c * c);

export const J = { hips: [0, 2.2, 0], chest: [0, 2.7, 0], head: [0, 4.75, -0.85], pauldron: [1.95, 4.65, -0.1], upperarm: [2.05, 4.45, -0.1], forearm: [2.35, 3.05, -0.1], thigh: [0.8, 2.1, 0], shin: [0.95, 1.2, 0], foot: [1.0, 0.45, 0] };
const want = process.argv.slice(2);
const make = (name, fn) => { if (!want.length || want.includes(name)) fn(); };
const line = (d, w = 0.03) => 1 - ease(w * 0.5, w * 1.4, abs(d));
const glowLine = (d, w = 0.025) => ({ cut: line(d, w * 1.8), glow: line(d, w), halo: 1 - ease(w, w * 4, abs(d)) });
const merge = (...os) => { const r = {}; for (const o of os) for (const k in o) r[k] = typeof o[k] === 'number' ? max(r[k] ?? 0, o[k]) : o[k]; return r; };
const worn = (f, s = 1, a = 0.025) => rough(f, a, 2.2, s, 3);
const stone = (P, f, c, ext, extra, o = {}) => P.cast(f, { c, ext, faces: true, far: max(...ext) * 2.2, res: o.res ?? 56, ...o }, carved(f, basalt, extra, o.r ?? 0.07), { grid: o.grid ?? 9, detail: o.detail ?? 1 });
const joint = (P, c, r, o = {}) => P.cast(rough(egg(c, typeof r === 'number' ? [r, r, r] : r), 0.03, 5, c[1]), { c, far: 1.5, res: 40 }, (p, n) => slag(p, n, o.power ?? 0.45), { grid: [12, 8], detail: 0.45 });

/** One hewn block cast in its own frame. `extra(q, n, p)` works in the block's own frame. */
function block(P, c, h, { rot = [0, 0, 0], seed = 1, cut = null, extra = null, grid = 7, res = 40, detail = 1, wear = 0.012, skip = [], mat = basalt, tone, ...o } = {}) {
  let f = placed(hewn(h, { seed, ...o }), c, rot);
  if (cut) f = cut(f);
  if (wear) f = rough(f, wear, 3, seed, 2);
  const X = K.turned([1, 0, 0], rot), Y = K.turned([0, 1, 0], rot), Z = K.turned([0, 0, 1], rot);
  const loc = (v) => [K.dot(v, X), K.dot(v, Y), K.dot(v, Z)];
  const t = tone ?? (() => { const r = dice(seed * 31); const k = r.of(0.9, 1.1); return [k * r.of(0.97, 1.04), k, k * r.of(0.96, 1.04)]; })();
  const r = clamp(min(...h) * 0.3, 0.03, 0.1);
  const look = carved(f, mat, (p, n) => { const e = extra ? extra(loc(sub(p, c)), loc(n), p, n) ?? {} : {}; return e.c ? e : { tone: t, ...e }; }, r);
  P.cast(f, { c, ext: h, rot, faces: true, far: max(...h) * 2.4, res, skip }, look, { grid, detail });
  return f;
}
/** A band of runes running along x, centred on y = 0. */
function runeBand(x, y, size, seed = 0, w = 0.018) {
  const cell = size * 1.7, i = floor(x / cell), cx = (x / cell - i - 0.5) * cell;
  const d = abs(y) < size * 1.3 ? rune(floor(K.hash(i, seed) * 10), cx / size, y / size) * size : 1;
  const border = abs(abs(y) - size * 1.45);
  return merge(glowLine(d, w), { cut: line(border, w * 1.2) });
}
const hot = (k = 1, g = 0.8) => ({ c: blend(AMBER, EMBER, k * 0.6), r: 0.5, m: 0, g: g * k, h: 0 });

// ------------------------------------------------------------------ head
make('head', () => {
  const O = J.head, P = new Piece('g_head', 640, { origin: O, mat: 'golem_stone' });
  const L = (x, y, z) => [O[0] + x, O[1] + y, O[2] + z];
  // skull
  block(P, L(0, 0.45, -0.1), [0.44, 0.4, 0.42], { seed: 3, taper: 0.8, taperZ: 0.82, chamfer: 0.25, chips: 3, grid: 12, res: 56,
    cut: (f) => minus(0.02, f, box(L(0, 0.36, -0.56), [0.36, 0.09, 0.14], 0.02)),
    extra: (q, n) => {
      if (q[2] < -0.28 && abs(q[1] + 0.09) < 0.1 && abs(q[0]) < 0.37) {
        const ex = abs(q[0]) - 0.19, ey = q[1] + 0.09 - ex * 0.35;
        const eye = max(abs(ex) / 0.12, abs(ey) / (0.035 * (1 - 0.4 * abs(ex) / 0.12)));
        if (eye < 1) return hot(1, 1.0);
        return { c: blend(hex(0x120c0a), hex(0xa04a10), ease(2.2, 1, eye)), r: 0.9, g: ease(2, 1, eye) * 0.25, h: 0 };
      }
      if (n[2] < -0.5 && q[1] > 0.12) return { ...glowLine(rune(7, q[0] / 0.1, (q[1] - 0.25) / 0.09) * 0.1, 0.014), deep: 0.02 };
      if (abs(n[0]) > 0.6) return { ...glowLine(strokes(q[2], q[1], [[[-0.3, -0.05], [-0.1, -0.05], [0.0, 0.08], [0.25, 0.08]]]), 0.014), cut: max(line(q[1] - 0.2, 0.014), line(strokes(q[2], q[1], [[[-0.3, -0.05], [-0.1, -0.05], [0.0, 0.08], [0.25, 0.08]]]), 0.025)), deep: 0.015 };
    } });
  // heavy brow in two angry halves
  for (const s of [-1, 1]) {
    block(P, L(s * 0.25, 0.53, -0.5), [0.27, 0.085, 0.14], { rot: [-0.15, -s * 0.22, s * 0.24], seed: 10 + s, taper: 1.1, chamfer: 0.35, chips: 2, grid: 14, res: 32, extra: (q, n) => ({ cut: n[2] < -0.5 ? line(q[1], 0.012) * 0.7 : 0, deep: 0.015 }) });
    // cheek guards
    block(P, L(s * 0.4, 0.2, -0.36), [0.09, 0.2, 0.2], { rot: [0.1, -s * 0.35, -s * 0.15], seed: 20 + s, taper: 1.3, chamfer: 0.35, chips: 2, grid: 14, res: 32 });
    // horns of basalt
    block(P, L(s * 0.4, 0.74, 0.0), [0.13, 0.24, 0.15], { rot: [0.5, 0, -s * 0.6], seed: 30 + s, sides: 6, taper: 0.45, chamfer: 0.2, chips: 1, grid: 14, res: 28 });
  }
  // nose ridge
  block(P, L(0, 0.36, -0.58), [0.075, 0.17, 0.1], { rot: [0.2, 0, 0], seed: 5, taper: 0.75, chamfer: 0.35, chips: 1, grid: 16, res: 28 });
  // crest
  block(P, L(0, 0.9, -0.05), [0.08, 0.16, 0.34], { rot: [0.2, 0, 0], seed: 7, taper: 0.6, taperZ: 0.55, chamfer: 0.3, chips: 2, grid: 14, res: 32 });
  // jaw
  block(P, L(0, 0.06, -0.3), [0.3, 0.13, 0.3], { seed: 8, taper: 1.25, taperZ: 1.1, chamfer: 0.3, chips: 3, grid: 14, res: 40,
    extra: (q, n) => {
      if (n[2] < -0.5 && abs(q[0]) < 0.26) { const t = line((fract(q[0] / 0.09 + 0.5) - 0.5) * 0.09, 0.012) * ease(-0.06, 0.02, q[1]); return { cut: t, glow: t * ease(0.04, 0.12, q[1]) * 0.6, deep: 0.02 }; }
      return { cut: abs(n[1]) < 0.5 ? line(q[1] + 0.05, 0.012) : 0, deep: 0.015 };
    } });
  joint(P, L(0, 0.14, -0.22), [0.27, 0.14, 0.26], { power: 0.7 });
  P.save({ far: 0.4, dark: 0.8 });
});

const M = (v, s) => [v[0] * s, v[1], v[2]];
/** A carved chevron / meander motif. */
const chevron = (x, y, period, amp) => { const t = abs(fract(x / period) - 0.5) * 2; return y - (t - 0.5) * amp; };
const ring = (x, y, r) => hypot(x, y) - r;
const diamond = (x, y, a, b) => (abs(x) / a + abs(y) / b - 1) * min(a, b) * 0.7;

/** A hexagonal basalt column from a to b. */
function prism(P, a, b, r, { seed = 1, taper = 0.85, extra, grid = 6, res = 28, detail = 0.8, spin = 0 } = {}) {
  const d = sub(b, a), l = K.len(d), c = blend(a, b, 0.5), u = K.unit(d);
  // rotation taking +y to u: turned applies x, then y, then z
  const ax = Math.asin(clamp(u[2], -1, 1)), az = atan2(-u[0], u[1]);
  return block(P, c, [r, l / 2, r], { rot: [ax, 0, az], seed, sides: 6, taper, chamfer: 0.18, chips: 2, chip: 0.3, jitter: 0.08, extra, grid, res, detail });
}

// ------------------------------------------------------------------ chest
make('chest', () => {
  const O = J.chest, P = new Piece('g_chest', 1024, { origin: O, mat: 'golem_stone' });
  // the great torso: wide at the shoulders, narrow at the waist, leaning forward
  const torso = placed(hewn([1.05, 1.05, 0.78], { seed: 41, taper: 1.75, taperZ: 1.3, chamfer: 0.3, chips: 4, chip: 0.15, jitter: 0.04, k: 0.06 }), [0, 3.95, -0.05], [-0.16, 0, 0]);
  const socket = egg([0, 4.05, -1.2], [0.36, 0.46, 0.42]);
  const body = rough(minus(0.06, torso, socket), 0.03, 1.5, 4, 3);
  stone(P, body, [0, 3.95, -0.05], [1.5, 1.1, 0.95], (p, n) => {
    const [x, y, z] = p, ax = abs(x);
    const ds = socket(x, y, z);
    if (ds < 0.05) return { c: blend(hex(0x2a120a), hex(0xc04a08), ease(0.05, -0.03, ds) * 0.6), r: 0.8, g: 0.18, h: 0 };
    const o = { halo: 1 - ease(0.05, 0.4, ds), crack: 0.2 };
    if (n[2] < -0.4) {
      const rr = hypot(x, y - 4.05);
      const rays = abs(fract(atan2(y - 4.05, x) / K.tau * 12) - 0.5) * rr * 0.52;
      return merge(o, { cut: line(rr - 0.62, 0.03) }, rr > 0.5 && rr < 1.1 ? glowLine(rays, 0.022) : {}, rr > 0.66 && rr < 0.8 ? { cut: 0.5 } : {});
    }
    if (n[2] > 0.4) {
      // spine channel
      const sp = glowLine(x, 0.04);
      const ribs = line((fract((y - ax * 0.5) / 0.42) - 0.5) * 0.42, 0.03) * ease(1.2, 1.0, ax) * ease(0.15, 0.25, ax);
      return merge(o, y > 3.1 && y < 4.9 ? sp : {}, { cut: ribs });
    }
    return merge(o, { cut: abs(n[1]) < 0.6 ? line(y - 3.35, 0.03) : 0 });
  }, { res: 80, grid: 7, r: 0.12, rot: [-0.16, 0, 0] });
  // the core
  const gem = hull(Array.from({ length: 12 }, (_, i) => { const a = (i % 6) / 6 * K.tau + (i < 6 ? 0 : 0.5), t = i < 6 ? 0.75 : -0.6; const n = K.unit([cos(a), sin(a) * 0.75, t]); return [...n, 0.24]; }), 0.01);
  P.cast(placed(gem, [0, 4.05, -1.0]), { c: [0, 4.05, -1.0], far: 1, res: 64 },
    (p, n) => { const d = hypot(p[0], (p[1] - 4.05) * 0.8), k = ease(0.3, 0.0, d), f = 0.75 + 0.25 * (n[0] * 0.7 + n[1]); return { c: scale(blend(hex(0xe85a08), EMBER, k), f), r: 0.25, g: (0.35 + 0.5 * k) * f, h: 0 }; }, { grid: [16, 12], detail: 0.8 });
  // pectoral plates framing the core
  for (const s of [-1, 1]) {
    block(P, [s * 0.98, 4.3, -0.92], [0.52, 0.42, 0.2], { rot: [-0.2, -s * 0.32, s * 0.18], seed: 50 + s, taper: 1.25, chamfer: 0.3, chips: 3, grid: 8, res: 48, skip: ['pz'],
      extra: (q, n) => n[2] < -0.5 ? merge(glowLine(strokes(q[0] * s, q[1], [[[-0.45, -0.2], [-0.1, -0.2], [0.1, 0.05], [0.45, 0.05]]]), 0.025), { cut: max(line(diamond(q[0] * s - 0.12, q[1] - 0.22, 0.14, 0.1), 0.02), line(q[1] + 0.32, 0.02)) }) : {} });
    // collar stones beside the head
    block(P, [s * 0.95, 5.0, -0.35], [0.42, 0.26, 0.6], { rot: [-0.1, 0, -s * 0.3], seed: 60 + s, taper: 0.7, chamfer: 0.3, chips: 3, grid: 7 });
    // flank
    block(P, [s * 1.05, 3.45, -0.1], [0.22, 0.4, 0.55], { rot: [0, 0, -s * 0.3], seed: 64 + s, taper: 1.2, chamfer: 0.3, chips: 2, grid: 6, detail: 0.7 });
  }
  // belly plates
  for (let i = 0; i < 3; i++) block(P, [0, 3.42 - i * 0.3, -0.86 + i * 0.1], [0.62 - i * 0.1, 0.13, 0.2], { rot: [0.15, 0, (i - 1) * 0.03], seed: 70 + i, taper: 1.15, chamfer: 0.35, chips: 2, grid: 7, res: 32, skip: ['pz'], detail: 0.8,
    extra: (q, n) => n[2] < -0.5 ? { cut: line(chevron(q[0], q[1], 0.3, 0.1), 0.018) } : {} });
  // the hump and a crown of basalt columns on the back
  block(P, [0, 5.05, 0.45], [1.0, 0.42, 0.6], { rot: [0.25, 0, 0], seed: 80, taper: 0.65, taperZ: 0.7, chamfer: 0.3, chips: 4, grid: 6, res: 48 });
  const cols = [[0, 5.2, 0.6, 0, 6.35, 1.05, 0.3], [0.55, 5.1, 0.6, 0.8, 6.0, 1.0, 0.26], [-0.55, 5.1, 0.65, -0.85, 5.85, 1.15, 0.27], [0.25, 4.5, 0.85, 0.4, 5.2, 1.75, 0.24], [-0.35, 4.4, 0.85, -0.55, 4.95, 1.7, 0.22], [1.0, 4.8, 0.6, 1.45, 5.4, 1.1, 0.2], [-1.0, 4.8, 0.6, -1.4, 5.5, 1.0, 0.2]];
  cols.forEach(([a, b, c, d, e, f, r], i) => prism(P, [a, b - 0.3, c - 0.1], [d, e, f], r, { seed: 90 + i, taper: 0.8, extra: (q, n) => ({ crack: 0.3, ...(n[1] > 0.7 ? glowLine(hypot(q[0], q[2]) - r * 0.4, 0.02) : {}) }) }));
  // bronze collar ring round the core
  for (const s of [-1, 1]) block(P, [0, 4.05 + s * 0.5, -1.08 - (s > 0 ? 0.06 : -0.04)], [0.34, 0.1, 0.14], { rot: [s * 0.3, 0, 0], seed: 100 + s, taper: s > 0 ? 1.3 : 0.7, chamfer: 0.4, chips: 2, grid: 9, res: 24, detail: 0.7 });
  block(P, [0, 2.85, 0], [0.8, 0.35, 0.6], { seed: 105, sides: 8, taper: 1.2, chamfer: 0.3, chips: 2, grid: 6, res: 36, detail: 0.6, extra: (q, n) => abs(n[1]) < 0.5 ? glowLine(q[1] + 0.05, 0.02) : {} });
  joint(P, [0, 4.8, -0.75], [0.4, 0.3, 0.35]);
  P.save({ far: 1.0, dark: 0.8 });
});

// ------------------------------------------------------------------ hips
make('hips', () => {
  const O = J.hips, P = new Piece('g_hips', 512, { origin: O, mat: 'golem_stone' });
  block(P, [0, 2.25, 0], [0.95, 0.42, 0.66], { seed: 110, taper: 1.2, chamfer: 0.3, chips: 4, grid: 6, res: 48, extra: (q, n) => abs(n[1]) < 0.5 ? { cut: max(line(q[1] - 0.12, 0.025), line(chevron(q[0] + q[2], q[1] + 0.08, 0.4, 0.14), 0.025)) } : {} });
  block(P, [0, 2.36, -0.74], [0.26, 0.2, 0.08], { seed: 111, mat: bronze, taper: 1.2, chamfer: 0.4, chips: 0, grid: 10, res: 24, wear: 0, jitter: 0.01, detail: 1, extra: (q, n) => ({ cut: n[2] < -0.5 ? line(diamond(q[0], q[1], 0.16, 0.12), 0.02) : 0 }) });
  // hanging tasset front and back
  block(P, [0, 1.85, -0.72], [0.36, 0.5, 0.1], { rot: [0.12, 0, 0], seed: 112, taper: 1.4, chamfer: 0.3, chips: 3, grid: 8, res: 40, extra: (q, n) => n[2] < -0.5 ? merge(glowLine(rune(4, q[0] / 0.3, q[1] / 0.3) * 0.3, 0.022), { cut: line(diamond(q[0], q[1], 0.3, 0.42), 0.02) }) : {} });
  block(P, [0, 1.95, 0.72], [0.5, 0.4, 0.1], { rot: [-0.15, 0, 0], seed: 113, taper: 1.3, chamfer: 0.3, chips: 3, grid: 6, res: 32, detail: 0.6 });
  P.save({ far: 0.6, dark: 0.8 });
});

// ------------------------------------------------------------------ arms
for (const s of [1, -1]) {
  const S = s > 0 ? 'r' : 'l', sd = s > 0 ? 0 : 50;
  make('pauldron_' + S, () => {
    const O = M(J.pauldron, s), P = new Piece('g_pauldron_' + S, 640, { origin: O, mat: 'golem_stone' });
    const L = (x, y, z) => [O[0] + x * s, O[1] + y, O[2] + z], R = (a, b, c) => [a, b * s, c * s];
    block(P, L(0.2, 0.35, 0), [0.78, 0.42, 0.85], { rot: R(0, 0, -0.28), seed: 120 + sd, taper: 0.72, taperZ: 0.75, chamfer: 0.3, chips: 4, grid: 7, res: 56,
      extra: (q, n) => {
        if (abs(n[1]) > 0.7) return n[1] > 0 ? merge(glowLine(ring(q[0], q[2], 0.3), 0.025), { cut: line(ring(q[0], q[2], 0.42), 0.025) }) : {};
        const u = abs(n[0]) > abs(n[2]) ? q[2] : q[0];
        return merge({ cut: max(line(q[1] + 0.2, 0.025), line(q[1] - 0.2, 0.025), line(chevron(u, q[1], 0.4, 0.16), 0.025)) });
      } });
    block(P, L(0.72, -0.12, 0), [0.3, 0.36, 0.72], { rot: R(0, 0, -0.35), seed: 121 + sd, taper: 1.1, chamfer: 0.3, chips: 3, grid: 7, res: 40, extra: (q, n) => n[0] * s > 0.5 ? merge(glowLine(rune(6 + sd, q[2] / 0.2, q[1] / 0.2) * 0.2, 0.022), { cut: line(abs(q[2]) - 0.3, 0.02) }) : {} });
    block(P, L(0.3, -0.02, 0), [0.74, 0.16, 0.8], { rot: R(0, 0, -0.4), seed: 122 + sd, taper: 1.1, chamfer: 0.35, chips: 3, grid: 6, res: 32, detail: 0.7 });
    const spikes = s > 0 ? [[0.1, 0.6, 0.1, 0.45, 1.55, 0.3, 0.24], [0.5, 0.5, -0.3, 0.95, 1.15, -0.35, 0.18], [-0.1, 0.6, 0.5, 0.0, 1.2, 0.85, 0.17]] : [[0.15, 0.6, 0.0, 0.6, 1.35, 0.1, 0.26], [0.3, 0.55, 0.45, 0.6, 1.05, 0.8, 0.18]];
    spikes.forEach(([a, b, c, d, e, f, r], i) => prism(P, L(a, b, c), L(d, e, f), r, { seed: 125 + i + sd, taper: 0.55, extra: () => ({ crack: 0.4 }) }));
    P.save({ far: 0.7, dark: 0.8 });
  });
  make('upperarm_' + S, () => {
    const O = M(J.upperarm, s), E = M(J.forearm, s), P = new Piece('g_upperarm_' + S, 384, { origin: O, mat: 'golem_stone' });
    joint(P, O, 0.45);
    block(P, blend(O, E, 0.5), [0.44, 0.66, 0.46], { rot: [0, 0.3 * s, 0.2 * s], seed: 140 + sd, sides: 6, taper: 1.15, chamfer: 0.2, chips: 3, grid: 7, res: 40, extra: (q, n) => ({ crack: 0.2, cut: abs(n[1]) < 0.5 ? max(line(q[1] - 0.25, 0.025), line(q[1] + 0.25, 0.025)) : 0 }) });
    P.save({ far: 0.5, dark: 0.8 });
  });
  make('forearm_' + S, () => {
    const O = M(J.forearm, s), P = new Piece('g_forearm_' + S, 768, { origin: O, mat: 'golem_stone' });
    const L = (x, y, z) => [O[0] + x * s, O[1] + y, O[2] + z], R = (a, b, c) => [a, b * s, c * s];
    joint(P, O, 0.36);
    // massive forearm, widening to the wrist
    block(P, L(0.08, -0.8, 0), [0.62, 0.8, 0.64], { rot: R(0, 0.2, 0.06), seed: 150 + sd, sides: 6, taper: 0.68, chamfer: 0.22, chips: 4, grid: 8, res: 64,
      extra: (q, n) => {
        if (abs(n[1]) > 0.7) return {};
        const a = atan2(q[2], q[0]), face = round6(a), u = face.u * hypot(q[0], q[2]);
        const o = { crack: 0.15, cut: max(line(q[1] - 0.45, 0.025), line(q[1] + 0.5, 0.025)) };
        if (face.i % 2 === 0) return merge(o, glowLine(rune(face.i + sd + 2, u / 0.26, (q[1] + 0.02) / 0.3) * 0.28, 0.024));
        return merge(o, { cut: line(strokes(u, q[1], [[[0, 0.4], [0, 0.1], [0.1, 0], [0.1, -0.45]]]), 0.025) });
      } });
    // outer guard slab
    block(P, L(0.66, -0.8, 0.05), [0.14, 0.62, 0.42], { rot: R(0, 0, -0.12), seed: 151 + sd, taper: 1.0, taperZ: 0.7, chamfer: 0.35, chips: 3, grid: 8, res: 40, extra: (q, n) => n[0] * s > 0.5 ? { cut: max(line(diamond(q[2], q[1], 0.25, 0.45), 0.025), line(diamond(q[2], q[1], 0.12, 0.25), 0.02)) } : {} });
    prism(P, L(0.5, -0.4, 0.3), L(0.95, 0.25, 0.6), 0.16, { seed: 152 + sd, taper: 0.5 });
    // bronze wrist band
    block(P, L(0.1, -1.58, 0), [0.56, 0.08, 0.58], { rot: R(0, 0.2, 0), seed: 153 + sd, sides: 6, mat: bronze, chamfer: 0.3, chips: 0, grid: 6, res: 32, wear: 0, jitter: 0.01, detail: 0.6 });
    // fist
    block(P, L(0.1, -1.95, -0.02), [0.52, 0.4, 0.6], { rot: R(0.05, 0, 0), seed: 154 + sd, taper: 0.9, chamfer: 0.3, chips: 3, grid: 8, res: 48, extra: () => ({ crack: 0.35 }) });
    for (let i = 0; i < 4; i++) block(P, L(0.28, -2.3, -0.45 + i * 0.3), [0.36, 0.17, 0.14], { rot: R(0, 0, 0.1 + (i % 2) * 0.08), seed: 160 + i + sd, chamfer: 0.4, chips: 2, grid: 9, res: 24, detail: 0.7, extra: (q, n) => n[1] < -0.3 || n[0] * s > 0.5 ? { ...glowLine(q[0] - 0.05, 0.02) } : {} });
    block(P, L(-0.3, -1.95, -0.6), [0.2, 0.3, 0.16], { rot: R(0.3, 0, 0.3), seed: 170 + sd, chamfer: 0.4, chips: 2, grid: 9, res: 24, detail: 0.7 });
    P.save({ far: 0.7, dark: 0.8 });
  });
}
function round6(a) { const k = a / (PI / 3), i = Math.round(k); return { i: ((i % 6) + 6) % 6, u: (k - i) * (PI / 3) }; }

// ------------------------------------------------------------------ legs (one set serves both sides closely enough, mirrored)
for (const s of [1, -1]) {
  const S = s > 0 ? 'r' : 'l', sd = s > 0 ? 0 : 50;
  make('thigh_' + S, () => {
    const O = M(J.thigh, s), E = M(J.shin, s), P = new Piece('g_thigh_' + S, 384, { origin: O, mat: 'golem_stone' });
    joint(P, O, 0.4);
    block(P, blend(O, E, 0.5), [0.5, 0.55, 0.54], { rot: [0, 0, 0.15 * s], seed: 200 + sd, taper: 1.15, chamfer: 0.3, chips: 3, grid: 7, res: 40, extra: (q, n) => ({ crack: 0.3, cut: abs(n[1]) < 0.5 ? line(chevron(q[0] + q[2], q[1], 0.35, 0.14), 0.025) : 0 }) });
    P.save({ far: 0.5, dark: 0.8 });
  });
  make('shin_' + S, () => {
    const O = M(J.shin, s), P = new Piece('g_shin_' + S, 512, { origin: O, mat: 'golem_stone' });
    const L = (x, y, z) => [O[0] + x * s, O[1] + y, O[2] + z];
    joint(P, O, 0.36);
    block(P, L(0.03, -0.4, 0.02), [0.56, 0.48, 0.58], { seed: 210 + sd, sides: 6, taper: 0.8, chamfer: 0.25, chips: 3, grid: 7, res: 48, extra: (q, n) => ({ foot: 0.5, cut: abs(n[1]) < 0.5 ? line(q[1] + 0.2, 0.025) : 0 }) });
    block(P, L(0.02, -0.12, -0.48), [0.36, 0.4, 0.14], { rot: [-0.15, 0, 0], seed: 211 + sd, taper: 1.3, chamfer: 0.35, chips: 3, grid: 8, res: 36, extra: (q, n) => n[2] < -0.5 ? glowLine(rune(s > 0 ? 0 : 5, q[0] / 0.24, q[1] / 0.24) * 0.24, 0.022) : {} });
    P.save({ far: 0.5, dark: 0.8 });
  });
  make('foot_' + S, () => {
    const O = M(J.foot, s), P = new Piece('g_foot_' + S, 512, { origin: O, mat: 'golem_stone' });
    const L = (x, y, z) => [O[0] + x * s, O[1] + y, O[2] + z];
    joint(P, O, 0.34);
    block(P, L(0, -0.22, -0.1), [0.58, 0.24, 0.7], { seed: 220 + sd, taper: 0.8, taperZ: 0.7, chamfer: 0.3, chips: 3, grid: 7, res: 44, skip: ['ny'], extra: () => ({ foot: 0.7 }) });
    for (let i = -1; i <= 1; i++) block(P, L(i * 0.38, -0.3, -0.85 + abs(i) * 0.1), [0.18, 0.16, 0.26], { rot: [0, -i * 0.15 * s, 0], seed: 225 + i + sd, taper: 0.8, chamfer: 0.35, chips: 2, grid: 8, res: 24, skip: ['ny'], detail: 0.7, extra: () => ({ foot: 0.7 }) });
    P.save({ far: 0.5, dark: 0.8, ground: 0 });
  });
}
