// The ruined sandstone arena: floor in rings, rim, fluted columns, rubble, a gate and far mesas.
import * as K from './kit.mjs';
import { sandstone, bronze, basalt } from './stuff.mjs';
const { Piece, Model, hewn, placed, union, minus, both, sphere, egg, box, limb, plane, hull, rough, carved, ease, clamp, mix, blend, hex, scale, strokes, seg, rune, noise, billows, fract, dice, add, sub, mul, hash, cells, cells2, tau, rings, tube, cached, through } = K;
const { abs, sin, cos, max, min, floor, PI, atan2, sqrt } = Math;
const hypot = (a, b) => sqrt(a * a + b * b);
const want = process.argv.slice(2), make = (n, f) => { if (!want.length || want.includes(n)) f(); };
const line = (d, w = 0.02) => 1 - ease(w * 0.5, w * 1.4, abs(d));

// ------------------------------------------------------------------ floor
const F0 = hex(0x9c7a5c), F1 = hex(0xb39272), F2 = hex(0x8a6650), F3 = hex(0xa88c74), FD = hex(0x3e2c22), SANDC = hex(0xc09a70), MOSSC = hex(0x6e6a3a), INLAY = hex(0x5a4a44);

/** rings of slabs: [r0, r1, count per full turn, kind] */
const RINGS = [[0, 1.3, 1, 'sun'], [1.3, 2.6, 10, 'slab'], [2.6, 3.1, 20, 'band'], [3.1, 4.6, 16, 'slab'],
  [4.6, 6.0, 24, 'slab'], [6.0, 7.3, 24, 'slab'], [7.3, 8.8, 32, 'slab'], [8.8, 9.3, 48, 'band'], [9.3, 10.6, 40, 'slab'],
  [10.6, 12.0, 48, 'slab'], [12.0, 13.3, 48, 'slab'], [13.3, 14.6, 48, 'kerb']];

function floorLook(x, z, seed, wrapA) {
  // wrapA: angular period for noise continuity across repeated sectors
  const r = hypot(x, z), a = atan2(z, x);
  let ri = RINGS.findIndex((q) => r < q[1]); if (ri < 0) ri = RINGS.length - 1;
  const [r0, r1, n, kind] = RINGS[ri];
  // noise coordinates that repeat with the sector
  let nx = x + seed * 17, nz = z + seed * 5, edgeFade = 1;
  if (wrapA) { const t = ((a / wrapA) % 1 + 1) % 1; edgeFade = ease(0, 0.12, min(t, 1 - t)); }
  const wob = (noise(nx * 3, 1, nz * 3) - 0.5) * 0.03;
  const per = wrapA ? Math.round(n * wrapA / tau) : n;
  let k = (a / tau) * n + (wrapA ? 0 : (ri % 2) * 0.5);
  // uneven slab widths inside a sector, keeping its borders on joints
  if (wrapA && kind !== 'band') { const t = k - floor(k / per + 1e-9) * per, base = k - t; k = base + t + 0.28 * sin(t / per * PI * (1 + (ri % 2)) ) * (ri % 2 ? 1 : -1) * sin(t / per * PI); }
  let id = floor(k), fk = k - id; id = ((id % per) + per) % per;
  const arc = tau * r / n;
  let dj = min(r - r0, r1 - r);
  if (r0 === 0) dj = r1 - r;
  if (n > 1) dj = min(dj, min(fk, 1 - fk) * arc);
  dj += wob;
  const sid = hash(id, ri, seed), sid2 = hash(id, ri, seed + 40);
  const big = mix(0.5, billows(nx * 0.35, 2, nz * 0.35, 3), edgeFade), mid = billows(nx * 2.2, 5, nz * 2.2, 3), fine = noise(nx * 22, 1, nz * 22), grit = noise(nx * 60, 3, nz * 60);
  const jw = 0.018 + 0.02 * mid;
  const joint = 1 - ease(jw * 0.4, jw * 1.3, dj), bevel = ease(jw, jw + 0.07, dj);
  let c = blend(blend(F0, F1, sid), sid2 > 0.6 ? F2 : F3, 0.5 * fract(sid2 * 7));
  c = scale(c, 0.86 + 0.26 * big + (mid - 0.5) * 0.22 + (fine - 0.5) * 0.12 + (grit - 0.5) * 0.08);
  let h = bevel * 0.03 + (sid - 0.5) * 0.012 + (mid - 0.5) * 0.012 + (fine - 0.5) * 0.004 + (grit - 0.5) * 0.002;
  let rgh = 0.82 + 0.12 * fine, cut = 0, metal = 0;
  // local coords in the slab
  const lu = (fk - 0.5) * arc, lv = r - (r0 + r1) / 2;
  if (kind === 'sun') {
    const ray = abs(fract(a / tau * 16) - 0.5) * 2, star = r - (0.55 + 0.6 * (1 - ray) ** 2 * (floor(a / tau * 16 + 16) % 2 ? 0.6 : 1));
    cut = max(line(r - 1.18, 0.025), line(r - 0.3, 0.02), line(star, 0.02));
    if (star < 0 && r > 0.3) { c = blend(c, hex(0xb08a50), 0.55); rgh = 0.5; metal = 0.4; }
    if (r < 0.3) c = blend(c, INLAY, 0.6);
  } else if (kind === 'band') {
    c = blend(c, INLAY, 0.55);
    const d = abs(abs(lu) / (arc * 0.32) + abs(lv) / 0.16 - 1) * 0.14;
    cut = line(d, 0.018);
    if (abs(lu) / (arc * 0.32) + abs(lv) / 0.16 < 1) { c = blend(hex(0xa07c48), c, 0.35 + 0.4 * mid); rgh = 0.55; metal = 0.35; }
  } else {
    if (ri === 1) cut = max(line(rune(id, lu / 0.32, -lv / 0.36) * 0.34, 0.025), 0);
    if (ri === 3 && id % 2 === 0) cut = line(abs(lu) * 0.8 + abs(lv) - 0.45, 0.025);
    if (kind === 'kerb') cut = line(lv + 0.35, 0.03);
    // cracks in some slabs
    if (sid2 < 0.3) {
      const ang = sid * 6.28, ca = cos(ang), sa = sin(ang), q = lu * ca + lv * sa + (noise(lu * 4 + sid * 50, lv * 4, 1) - 0.5) * 0.25 + (noise(lu * 13, lv * 13, sid * 9) - 0.5) * 0.06;
      cut = max(cut, line(q, 0.014));
    }
    // chipped corner
    if (sid > 0.7) { const cc = hypot(abs(lu) - arc / 2, abs(lv) - (r1 - r0) / 2); if (lu * (sid2 - 0.5) > 0 && cc < 0.18 + mid * 0.1) { h -= 0.02; c = scale(c, 0.8); } }
  }
  // worn smooth where feet pass
  const worn = ease(0.45, 0.7, big) * bevel;
  rgh -= worn * 0.2;
  c = blend(c, scale(c, 1.12), (1 - bevel) * (1 - joint) * 0.8);
  c = blend(c, FD, clamp(cut * 0.7 + joint * 0.85));
  h -= cut * 0.02;
  // sand drifted into joints, more toward the rim; a little dry moss
  const outer = ease(8, 14.5, r);
  const drift = ease(0.55 - outer * 0.25, 0.75 - outer * 0.2, mix(0.5, billows(nx * 0.5 + 30, 7, nz * 0.5, 3), edgeFade) + (1 - ease(0, 0.25, dj)) * 0.12) * (0.25 + 0.75 * outer);
  const moss = (1 - ease(0.0, 0.12 + 0.1 * mid, dj)) * ease(0.5, 0.65, billows(nx * 1.2, 11, nz * 1.2, 2)) * ease(5, 11, r) * edgeFade;
  c = blend(c, MOSSC, moss * 0.7);
  const ripple = sin((x + z * 0.6) * 18 + mid * 8) * 0.5 + 0.5;
  c = blend(c, scale(SANDC, 0.9 + 0.1 * ripple + (grit - 0.5) * 0.1), drift * 0.8);
  h = mix(h, 0.03 + ripple * 0.004, drift * 0.8); rgh = mix(rgh, 0.95, drift);
  return { c, r: rgh, m: metal * (1 - drift), h, o: 1 - joint * 0.5 * (1 - drift) - cut * 0.3 };
}

make('floor_c', () => {
  const P = new Piece('floor_c', 1024, { mat: 'arena_floor' });
  // a disc mapped from a square
  const R = 4.6;
  const f = (u, v) => { const a = u * 2 - 1, b = v * 2 - 1; return [a * sqrt(1 - b * b / 2) * R, 0, b * sqrt(1 - a * a / 2) * R]; };
  f.middle = (v, u) => { const p = f(u, v); return [p[0], -1, p[2]]; }; f.wrap = false;
  P.sheet(f, (p) => floorLook(p[0], p[2], 1, 0), { grid: [16, 16], aspect: [1, 1] });
  P.save({ far: 0.1, dark: 0 }, { crease: 0 });
});
function sector(name, r0, r1, count, seed, W, H) {
  make(name, () => {
    const P = new Piece(name, W, { mat: 'arena_floor', high: H });
    const A = tau / count, rm = (r0 + r1) / 2;
    // built around the origin; the game puts it at radius rm. Local -z points outward.
    const f = (u, v) => { const a = (u - 0.5) * A, r = mix(r0, r1, v); return [sin(a) * r, 0, -cos(a) * r + rm]; };
    f.middle = (v, u) => { const p = f(u, v); return [p[0], -1, p[2]]; }; f.wrap = false;
    P.sheet(f, (p) => { const x = p[0], z = p[2] - rm; const a = atan2(x, -z) + A / 2, r = hypot(x, z); return floorLook(cos(a) * r, sin(a) * r, seed, A); }, { grid: [12, 6], aspect: [W, H] });
    P.save({ far: 0.1, dark: 0 }, { crease: 0 });
  });
}
sector('floor_m1', 4.6, 9.3, 8, 2, 1024, 768);
sector('floor_m2', 4.6, 9.3, 8, 3, 1024, 768);
sector('floor_o1', 9.3, 14.6, 8, 4, 1024, 640);
sector('floor_o2', 9.3, 14.6, 8, 5, 1024, 640);

// ------------------------------------------------------------------ shared stone helpers
const TONE = [1.0, 0.97, 0.94];
function blockS(P, c, h, { rot = [0, 0, 0], seed = 1, extra = null, grid = 5, res = 32, detail = 1, skip = [], cut = null, o = {} } = {}) {
  let f = placed(hewn(h, { seed, chamfer: 0.18, chips: 3, chip: 0.2, jitter: 0.03, ...o }), c, rot);
  if (cut) f = cut(f);
  f = rough(f, min(0.02, min(...h) * 0.06), 2.5, seed, 2);
  const r = dice(seed), k = r.of(0.9, 1.06), tone = [k, k * r.of(0.97, 1.02), k * r.of(0.94, 1.02)];
  P.cast(f, { c, ext: h, rot, faces: true, far: max(...h) * 2.4, res, skip }, carved(f, sandstone, (p, n) => ({ tone, foot: 0.6, ...(extra ? extra(sub(p, c), n, p) : {}) }), clamp(min(...h) * 0.3, 0.03, 0.1)), { grid, detail });
  return f;
}
function rubble(P, n, R, seed, { size = 0.18, at = [0, 0, 0], inner = 0.6, grid = [7, 5] } = {}) {
  const r = dice(seed);
  for (let i = 0; i < n; i++) {
    const a = r() * tau, d = mix(inner, R, r() ** 0.8), s = size * r.of(0.4, 1.3) * (1.2 - 0.5 * d / R);
    const c = [at[0] + cos(a) * d, at[1] + s * 0.25, at[2] + sin(a) * d];
    const f = placed(hewn([s, s * 0.6, s * 0.8], { seed: seed * 10 + i, chamfer: 0.3, chips: 4, chip: 0.35, jitter: 0.2 }), c, [r.of(-0.4, 0.4), r() * 3, r.of(-0.4, 0.4)]);
    const k = r.of(0.85, 1.05);
    P.cast(f, { c, far: s * 3, res: 20 }, carved(f, sandstone, () => ({ tone: [k, k, k], foot: 0.5, k: 2 }), 0.03), { grid, detail: 0.6 });
  }
}

/** A fluted shaft from y0 to y1. `top(a)` gives the broken height if any. */
function shaft(P, y0, y1, r0, r1, { flutes = 16, broken = null, seed = 1, drums = 1.6, nv = 16 } = {}) {
  const H = y1 - y0;
  const rad = (a, y) => {
    const t = (y - y0) / H, base = mix(r0, r1, t) + 0.03 * sin(t * PI);
    const fl = abs(fract(a / tau * flutes) - 0.5) * 2; // 0 mid flute, 1 arris
    const flute = 0.045 * sqrt(max(0, 1 - (fl * 1.15) ** 2)) ;
    const ends = ease(0.05, 0.25, y - y0) * (broken ? 1 : ease(0.05, 0.25, y1 - y));
    const chipd = ease(0.62, 0.8, noise(cos(a) * 2 + seed, y * 1.5, sin(a) * 2)) * 0.06;
    return base - flute * ends - chipd;
  };
  const topAt = (a) => broken ? broken(a) : y1;
  const f = (u, v) => { const a = u * tau, y = mix(y0, topAt(a), v), r = rad(a, y); return [cos(a) * r, y, sin(a) * r]; };
  f.middle = (v) => [0, mix(y0, y1, v), 0]; f.wrap = true;
  const g = cached(f, flutes * 8, 64, true);
  P.sheet(g, (p, n, u, v) => {
    const a = u * tau, fl = abs(fract(u * flutes) - 0.5) * 2, y = p[1];
    const dj = abs(fract((y - y0) / drums + 0.5) - 0.5) * drums;
    const drum = floor((y - y0) / drums), k = 0.93 + 0.12 * hash(drum, seed);
    return sandstone(p, n, { tone: [k, k, k * 0.98], cut: (y - y0 > 0.2 ? line(dj, 0.02) : 0), hollow: (1 - fl) * 0.35, edge: ease(0.8, 1, fl) * 0.6, foot: 0.7 });
  }, { grid: [flutes * 4, nv] });
  if (broken) {
    const cap = (u, v) => { const a = u * tau, R = rad(a, topAt(a)), rr = R * (1 - v * 0.98), x = cos(a) * rr, z = sin(a) * rr; return [x, mix(topAt(a), broken.mid ?? y1, v) + (billows(x * 4 + seed, 1, z * 4, 3) - 0.5) * 0.25 * sin(v * PI), z]; };
    cap.middle = () => [0, y0, 0]; cap.wrap = true;
    P.sheet(cached(cap, flutes * 4, 12, true), (p, n) => sandstone(p, n, { tone: [1.08, 1.05, 1.0], moss: 0.2, k: 1.5 }), { grid: [flutes * 2, 4], detail: 0.7 });
  }
}
function columnBase(P, seed) {
  blockS(P, [0, 0.2, 0], [0.95, 0.25, 0.95], { seed, grid: 4, skip: ['ny'] });
  const prof = [[0.42, 0.86], [0.5, 0.9], [0.6, 0.86], [0.66, 0.76], [0.74, 0.74], [0.8, 0.8], [0.88, 0.76], [0.95, 0.68]];
  const f = (u, v) => { const q = through(prof, v), a = u * tau, r = q[1] - ease(0.65, 0.8, noise(cos(a) * 3 + seed, v * 3, sin(a) * 3)) * 0.05; return [cos(a) * r, q[0], sin(a) * r]; };
  f.middle = (v) => [0, mix(0.42, 0.95, v), 0]; f.wrap = true;
  P.sheet(f, (p, n, u, v) => sandstone(p, n, { foot: 0.6, hollow: line(v - 0.5, 0.1) * 0.6 }), { grid: [32, 10], detail: 0.8 });
}

make('column', () => {
  const P = new Piece('column', 1024, { mat: 'sandstone_col' });
  columnBase(P, 3);
  shaft(P, 0.93, 7.4, 0.66, 0.54, { seed: 3, nv: 20 });
  const prof = [[7.38, 0.54], [7.45, 0.6], [7.52, 0.56], [7.7, 0.66], [7.9, 0.86], [7.95, 0.88]];
  const f = (u, v) => { const q = through(prof, v), a = u * tau; return [cos(a) * q[1], q[0], sin(a) * q[1]]; };
  f.middle = (v) => [0, mix(7.3, 7.9, v), 0]; f.wrap = true;
  P.sheet(f, (p, n, u, v) => sandstone(p, n, { cut: line((fract(u * 16) - 0.5) * 0.25, 0.03) * ease(0.4, 0.6, v) }), { grid: [32, 8], detail: 0.7 });
  blockS(P, [0, 8.15, 0], [0.95, 0.2, 0.95], { seed: 4, grid: 3, detail: 0.6 });
  rubble(P, 7, 1.9, 5, { inner: 1.15 });
  P.save({ far: 0.8, dark: 0.7, ground: 0 });
});
const brk = (h, tilt, seed) => { const f = (a) => h + tilt * cos(a + seed) + (noise(cos(a) * 2.5 + seed, sin(a) * 2.5, seed) - 0.5) * 0.7 + (noise(cos(a) * 7, sin(a) * 7, seed) - 0.5) * 0.15; f.mid = h; return f; };
make('column_b', () => {
  const P = new Piece('column_b', 1024, { mat: 'sandstone_col' });
  columnBase(P, 7);
  shaft(P, 0.93, 4.2, 0.66, 0.6, { seed: 7, broken: brk(4.2, 0.6, 2), nv: 14 });
  rubble(P, 10, 2.3, 8, { inner: 1.15, size: 0.24 });
  P.save({ far: 0.8, dark: 0.7, ground: 0 });
});
make('column_c', () => {
  const P = new Piece('column_c', 768, { mat: 'sandstone_col' });
  columnBase(P, 9);
  shaft(P, 0.93, 2.0, 0.66, 0.64, { seed: 9, broken: brk(2.0, 0.35, 5), nv: 8 });
  rubble(P, 9, 2.2, 11, { inner: 1.15, size: 0.22 });
  P.save({ far: 0.8, dark: 0.7, ground: 0 });
});
make('drum', () => {
  // a fallen drum lying along x
  const P = new Piece('drum', 512, { mat: 'sandstone_col' });
  const f0 = (x, y, z) => { const a = atan2(z, y), fl = abs(fract(a / tau * 16) - 0.5) * 2, r = 0.6 - 0.04 * sqrt(max(0, 1 - (fl * 1.15) ** 2)); return K.smax(hypot(y, z) - r, abs(x) - 0.75 + 0.1 * y, 0.04); };
  const f = rough(both(0.05, placed(f0, [0, 0.5, 0], [0.3, 0, 0.06]), plane([0.8, 0.6, 0.3], 0.95)), 0.02, 3, 1, 2);
  P.cast(f, { a: [-0.4, 0.5, 0], b: [0.4, 0.5, 0], r: 0.6, far: 2, res: 128 }, carved(f, sandstone, () => ({ foot: 0.8 })), { grid: [64, 16] });
  rubble(P, 6, 1.5, 12, { inner: 0.9, size: 0.16 });
  P.save({ far: 0.6, dark: 0.7, ground: 0 });
});
make('rubble', () => {
  const P = new Piece('rubble', 512, { mat: 'sandstone_col' });
  rubble(P, 12, 1.3, 21, { inner: 0.1, size: 0.3 });
  blockS(P, [0.2, 0.2, 0.1], [0.45, 0.25, 0.32], { rot: [0.15, 0.5, 0.2], seed: 22, grid: 6 });
  P.save({ far: 0.5, dark: 0.7, ground: 0 });
});

// ------------------------------------------------------------------ rim: one eighth of the platform edge and parapet
function rim(name, seed, heights) {
  make(name, () => {
    const R0 = 14.6, rm = 15.2, A = tau / 8;
    const P = new Piece(name, 1024, { mat: 'sandstone_rim', high: 512 });
    const r = dice(seed), N = 8;
    const at = (a, R, y) => [sin(a) * R, y, -cos(a) * R + rm];
    for (let i = 0; i < N; i++) {
      const a = ((i + 0.5) / N - 0.5) * A, w = R0 * A / N / 2;
      // kerb
      blockS(P, at(a, 15.15, -0.25), [w * 1.02, 0.4, 0.6], { rot: [0, -a, r.of(-0.01, 0.01)], seed: seed * 20 + i, grid: 3, res: 24, skip: ['ny'], o: { chips: 2, chip: 0.15 } });
      const h = heights[i];
      if (h > 0) {
        blockS(P, at(a, 15.3, 0.15 + h / 2), [w * 0.98, h / 2, 0.36], { rot: [r.of(-0.03, 0.03), -a + r.of(-0.03, 0.03), r.of(-0.03, 0.03)], seed: seed * 20 + i + 9, grid: 4, res: 28, skip: ['ny'],
          cut: h > 0.5 && r() < 0.6 ? ((f) => { const c = at(a, 15.3, 0.15 + h); const n = K.unit([r.of(-1, 1), 1.2, r.of(-0.5, 0.5)]); return both(0.04, f, plane(n, K.dot(n, c) - 0.12)); }) : null,
          extra: (q, n) => ({ cut: abs(n[1]) < 0.5 ? line(q[1] - h / 2 + 0.18, 0.025) : 0, foot: 0.5 }) });
      }
    }
    P.save({ far: 0.6, dark: 0.7 });
  });
}
rim('rim1', 1, [0.7, 0.75, 0.7, 0.45, 0, 0, 0.4, 0.7]);
rim('rim2', 2, [0.5, 0, 0, 0.35, 0.8, 0.8, 0.55, 0]);

// ------------------------------------------------------------------ lintel spanning two columns  (span along x)
make('lintel', () => {
  const P = new Piece('lintel', 1024, { mat: 'sandstone_col', high: 512 });
  for (let i = 0; i < 3; i++) blockS(P, [(i - 1) * 2.75, 0.45, 0], [1.37, 0.45, 0.7], { seed: 40 + i, grid: 3, res: 40, rot: [0, 0, (i - 1) * 0.01],
    extra: (q, n) => abs(n[2]) > 0.6 ? { cut: max(line(q[1] + 0.2, 0.03), line((fract(q[0] / 0.45) - 0.5) * 0.45, 0.05) * (q[1] > -0.1 && q[1] < 0.3 ? 1 : 0)), foot: 0 } : { foot: 0 } });
  blockS(P, [-0.6, 1.05, 0], [3.6, 0.16, 0.85], { seed: 45, grid: 2.5, res: 40, extra: () => ({ foot: 0 }) });
  P.save({ far: 0.6, dark: 0.7 });
});

// ------------------------------------------------------------------ brazier
make('brazier', () => {
  const P = new Piece('brazier', 512, { mat: 'brazier' });
  blockS(P, [0, 0.5, 0], [0.4, 0.55, 0.4], { seed: 50, grid: 6, o: { taper: 0.75, sides: 8 }, skip: ['ny'], extra: (q, n) => ({ cut: abs(n[1]) < 0.5 ? line(q[1] - 0.1, 0.03) : 0 }) });
  const prof = [[0.02, 1.0], [0.3, 1.02], [0.55, 1.2], [0.68, 1.42], [0.64, 1.45], [0.5, 1.3], [0.02, 1.25]];
  const f = (u, v) => { const q = through(prof, v), a = u * tau; return [cos(a) * max(q[0], 0.01), q[1], sin(a) * max(q[0], 0.01)]; };
  f.middle = (v, u) => v < 0.55 ? [0, 1.6, 0] : [cos(u * tau) * 0.9, 0.9, sin(u * tau) * 0.9]; f.wrap = true;
  P.sheet(f, (p, n, u, v) => {
    if (v > 0.62) { const [, cb, id] = cells(p[0] * 12, p[1] * 12, p[2] * 12); const g = 1 - ease(0, 0.15, cb); return { c: blend(hex(0x2a1a14), hex(0xff7a20), max(g, id * 0.5)), g: max(g, id * 0.4) * 0.7, r: 0.9, h: cb * 0.05 }; }
    return bronze(p, n, { cut: line((fract(u * 12) - 0.5) * 0.3, 0.02) });
  }, { grid: [24, 12] });
  rubble(P, 5, 1.0, 51, { inner: 0.55, size: 0.13 });
  P.save({ far: 0.4, dark: 0.7, ground: 0 });
});
