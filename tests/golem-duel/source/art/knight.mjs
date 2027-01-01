// The cobalt knight, in stiff parts. Front is -z. Each part's origin is its joint.
// part      joint (in the figure)     hangs on
// torso     0, 1.00, 0                ground
// head      0, 1.56, 0                torso
// arm       ±0.25, 1.46, 0            torso     (elbow 0.29 below)
// forearm   elbow                     arm       (hand 0.28 below)
// thigh     ±0.11, 0.98, 0            ground/hips (knee 0.45 below)
// shin      knee                      thigh     (sole 0.50 below)
// cloak1..3 0, 1.50, 0.13             torso, each 0.40 below the last
// sword     grip                      hand, blade along -z
import * as K from './kit.mjs';
import { cloth, steel, bronze, leather } from './stuff.mjs';
const { Piece, rings, tube, clothSheet, ease, clamp, mix, blend, hex, scale, noise, billows, fract, strokes, seg, add, sub, mul, tau, ball, cached } = K;
const { abs, sin, cos, max, min, floor, PI, atan2 } = Math;
const want = process.argv.slice(2), make = (n, f) => { if (!want.length || want.includes(n)) f(); };
const line = (d, w = 0.006) => 1 - ease(w * 0.5, w * 1.5, abs(d));
const GOLD = hex(0xc9a04e);
const gold = (p, n, o = {}) => bronze(p, n, { color: GOLD, patina: 0.15, ...o });
const plate = (p, n, o = {}) => steel(p, n, { color: hex(0x8e98aa), r: 0.36, m: 0.8, ...o });
const dark = (p, n) => steel(p, n, { color: hex(0x4a505c), r: 0.45, m: 0.7 });
const mail = (p, n) => { const a = sin(p[0] * 500 + p[2] * 500) * sin(p[1] * 500); return { c: scale(hex(0x5a606c), 0.7 + 0.4 * (a * 0.5 + 0.5)), r: 0.5, m: 0.7, h: a * 0.0015 }; };
const trim = (p, n) => { const l = cloth(p, n, { c0: hex(0xb08a3c), c1: hex(0xd8b45c), cd: hex(0x6a4c20) }); return { ...l, r: 0.5, m: 0.5 }; };
const lining = (p, n) => cloth(p, n, { c0: hex(0x14285e), c1: hex(0x1c3474), cd: hex(0x0a1430) });
const orb = (c, r) => { const f = ball(c, r); f.wrap = true; return f; };

make('torso', () => {
  const P = new Piece('k_torso', 768, { mat: 'knight' });
  // breastplate
  const body = rings([[-0.12, 0.02, 0.02], [-0.1, 0.15, 0.11], [0.02, 0.165, 0.12], [0.14, 0.15, 0.115], [0.28, 0.19, 0.15, 0.13], [0.40, 0.215, 0.155, 0.135], [0.48, 0.2, 0.12, 0.12], [0.54, 0.1, 0.09], [0.57, 0.02, 0.02]],
    { warp: (a, v) => 1 + 0.08 * ease(0.5, 0, abs(a - PI)) * ease(0.3, 0.6, v) * ease(0.95, 0.75, v) });
  P.sheet(body, (p, n, u, v) => {
    const [x, y, z] = p, front = z < 0;
    if (y < 0.0) return mail(p, n);
    // tabard down the front
    if (front && abs(x) < 0.1 + (0.3 - y) * 0.08 && y < 0.47) {
      const e = abs(x) - (0.1 + (0.3 - y) * 0.08);
      if (e > -0.018) return trim(p, n);
      const em = abs(abs(x) / 0.05 + abs(y - 0.32) / 0.07 - 1) * 0.05;
      if (em < 0.008 || (abs(x) < 0.008 && abs(y - 0.32) < 0.1)) return trim(p, n);
      return cloth(p, n, { fold: sin(x * 60) * 0.4 });
    }
    const lame = y < 0.24 ? line((fract(y / 0.06) - 0.5) * 0.06, 0.005) : 0;
    return plate(p, n, { cut: lame });
  }, { grid: [22, 14] });
  // belt
  P.sheet(rings([[0.03, 0.16, 0.118], [0.04, 0.178, 0.135], [0.10, 0.172, 0.132], [0.11, 0.155, 0.118]]), (p, n) => p[2] < -0.1 && abs(p[0]) < 0.035 ? gold(p, n) : leather(p, n), { grid: [24, 4] });
  // faulds and hanging tabard
  P.sheet(rings([[-0.2, 0.215, 0.165], [-0.1, 0.2, 0.15], [0.04, 0.168, 0.125]], { warp: (a) => 1 + 0.03 * sin(a * 8) }), (p, n) => p[1] < -0.18 ? gold(p, n) : plate(p, n, { cut: max(line(p[1] + 0.08, 0.005), line((fract(atan2(p[0], p[2]) / tau * 8) - 0.5) * 0.15, 0.005)) }), { grid: [32, 5] });
  for (const s of [-1, 1]) {
    const f = (u, v) => { const w = mix(0.1, 0.12, v); return [(u - 0.5) * 2 * w, 0.04 - v * (0.56 - 0.08 * abs(u - 0.5) * 2), s * (0.14 + 0.06 * ease(0, 0.4, v) + 0.02 * v) + 0.008 * sin(u * 9)]; };
    clothSheet(P, f, (u, v) => { const p = f(u, v); return [p[0], p[1], 0]; }, (p, n, u, v) => (u < 0.1 || u > 0.9 || v > 0.93) ? trim(p, n) : cloth(p, n, { fold: sin(u * 9), dirt: ease(0.7, 1, v) * 0.5 }), null, { grid: [6, 10] });
  }
  // mantle: a wrapped cowl
  const mantle = rings([[0.40, 0.25, 0.19, 0.2], [0.46, 0.25, 0.18, 0.2], [0.52, 0.19, 0.15, 0.17], [0.57, 0.14, 0.13, 0.15], [0.62, 0.125, 0.12, 0.14], [0.64, 0.1, 0.1, 0.12], [0.6, 0.07, 0.07]], { warp: (a, v) => 1 + 0.06 * sin(v * 16 + a * 2) + 0.03 * sin(a * 7) });
  const mf = (u, v) => { const p = mantle(u, v); const a = u * tau; p[1] -= (0.1 * max(0, -cos(a)) ** 2 + 0.05 * max(0, cos(a))) * (1 - v) * (1 - v); return p; };
  clothSheet(P, mf, (u, v) => { const m = mantle.middle(v); return [0, m[1] - 0.1, 0]; }, (p, n, u, v) => v < 0.05 ? trim(p, n) : cloth(p, n, { fold: sin(v * 16 + u * tau * 2) }), lining, { grid: [24, 9] });
  for (const s of [-1, 1]) P.sheet(orb([s * 0.13, 0.47, -0.165], [0.03, 0.03, 0.018]), (p, n) => gold(p, n), { grid: [10, 6] });
  // pauldrons: three overlapping lames with a raised ridge
  for (const s of [-1, 1]) for (let i = 0; i < 3; i++) {
    const c = [s * (0.235 + i * 0.04), 0.47 - i * 0.065, 0];
    const f = (u, v) => {
      const a = mix(-1.9, 1.9, u), b = mix(0.25, 1.75, v), r = 0.14 - i * 0.012;
      const ridge = 1 + 0.12 * ease(0.5, 0, abs(a));
      const q = [s * cos(a) * sin(b) * r * ridge, cos(b) * r * 0.8 * ridge + 0.02, sin(a) * sin(b) * r * 1.15];
      return add(c, K.turned(q, [0, 0, -s * (0.25 + i * 0.35)]));
    };
    clothSheet(P, f, () => c, (p, n, u, v) => v > 0.88 || abs(u - 0.5) < 0.02 ? gold(p, n) : plate(p, n, { edge: 0.3, cut: line(v - 0.6, 0.02) * 0.6 }), (p, n) => dark(p, n), { grid: [10, 4], thick: 0.01 });
  }
  P.save({ far: 0.25, dark: 0.7 });
});

make('head', () => {
  const P = new Piece('k_head', 512, { mat: 'knight' });
  P.sheet(rings([[-0.06, 0.07, 0.07], [0.06, 0.075, 0.075]]), mail, { grid: [12, 2], detail: 0.5 });
  const helm = rings([[0.0, 0.03, 0.03], [0.01, 0.095, 0.13, 0.11], [0.08, 0.112, 0.155, 0.13], [0.17, 0.118, 0.15, 0.135], [0.25, 0.1, 0.12, 0.125], [0.31, 0.055, 0.08, 0.08, 0.01], [0.35, 0.005, 0.01, 0.01, 0.03]],
    { warp: (a, v) => 1 + 0.22 * ease(0.8, 0, abs(a - PI)) * ease(0.95, 0.4, v) });
  P.sheet(helm, (p, n, u, v) => {
    const [x, y, z] = p, front = z < -0.03, sl = y - 0.165 - abs(x) * 0.15;
    if (front && abs(sl) < 0.013 && abs(x) > 0.012 && abs(x) < 0.1) return abs(abs(x) - 0.048) < 0.02 && abs(sl) < 0.006 ? { c: hex(0x9fd0ff), g: 0.6, r: 0.5 } : { c: hex(0x0c0e14), r: 0.9, h: -0.01 };
    if (front && abs(x) < 0.011 && y < 0.3) return gold(p, n);
    if (front && abs(sl - 0.03) < 0.01) return gold(p, n);
    const breath = front && y > 0.06 && y < 0.13 && abs(x) > 0.03 && abs(x) < 0.09 ? line((fract(x / 0.018) - 0.5) * 0.018, 0.003) : 0;
    return plate(p, n, { cut: breath, edge: 0.2 });
  }, { grid: [24, 14] });
  // hood over the helm, open at the face
  const hood = (u, v) => {
    const open = mix(0.75, 0.0, ease(0.55, 0.8, v)), a = mix(-PI + open + 0.25 * (1 - v), PI - open - 0.25 * (1 - v), u);
    const prof = K.through([[0.0, 0.15, 0.17], [0.1, 0.145, 0.175], [0.2, 0.145, 0.18], [0.29, 0.115, 0.15], [0.36, 0.05, 0.09], [0.385, 0.005, 0.01]], v);
    const back = 0.05 * v * v + 0.02, fold = 1 + 0.04 * sin(a * 8 + v * 5);
    return [sin(a) * prof[1] * fold, prof[0] - 0.03 - 0.03 * v * max(0, cos(a)), cos(a) * prof[2] * fold + back - 0.07 * max(0, -cos(a)) * ease(0.1, 0.6, v)];
  };
  clothSheet(P, hood, (u, v) => [0, hood(u, v)[1] - 0.05, 0.02], (p, n, u, v) => (u < 0.03 || u > 0.97) && v < 0.8 ? trim(p, n) : cloth(p, n, { fold: sin(u * 30 + v * 5) * 0.6 }), lining, { grid: [22, 10], thick: 0.012 });
  P.save({ far: 0.15, dark: 0.7 });
});

make('arm', () => {
  const P = new Piece('k_arm', 256, { mat: 'knight' });
  P.sheet(rings([[-0.31, 0.01, 0.01], [-0.29, 0.055, 0.055], [-0.15, 0.068, 0.068], [0.0, 0.075, 0.075], [0.05, 0.01, 0.01]]), (p, n) => p[1] < -0.1 && p[1] > -0.25 ? plate(p, n) : mail(p, n), { grid: [14, 8] });
  P.save({ far: 0.1 });
});
make('forearm', () => {
  const P = new Piece('k_forearm', 256, { mat: 'knight' });
  P.sheet(orb([0, 0, 0.01], [0.062, 0.062, 0.066]), (p, n) => plate(p, n, { edge: 0.4 }), { grid: [12, 8] });
  P.sheet(rings([[-0.25, 0.01, 0.01], [-0.24, 0.05, 0.05], [-0.2, 0.046, 0.046], [-0.08, 0.064, 0.064], [-0.02, 0.06, 0.06], [0, 0.01, 0.01]]), (p, n) => (p[1] < -0.2 || p[1] > -0.06) ? gold(p, n) : plate(p, n), { grid: [14, 8] });
  P.sheet(rings([[-0.36, 0.01, 0.01], [-0.35, 0.04, 0.05], [-0.29, 0.048, 0.058], [-0.23, 0.04, 0.045]], { square: 3 }), (p, n) => p[1] > -0.31 ? dark(p, n) : leather(p, n), { grid: [12, 6] });
  P.save({ far: 0.1 });
});
make('thigh', () => {
  const P = new Piece('k_thigh', 256, { mat: 'knight' });
  P.sheet(rings([[-0.48, 0.01, 0.01], [-0.45, 0.072, 0.075], [-0.25, 0.095, 0.1], [-0.05, 0.108, 0.11], [0.06, 0.08, 0.08], [0.08, 0.01, 0.01]]), (p, n) => p[2] < 0.02 && p[1] < -0.12 ? plate(p, n, { cut: line(p[1] + 0.3, 0.005) }) : cloth(p, n, { c0: hex(0x1a2440), c1: hex(0x26325a), cd: hex(0x0c1020) }), { grid: [14, 10] });
  P.save({ far: 0.1 });
});
make('shin', () => {
  const P = new Piece('k_shin', 384, { mat: 'knight' });
  P.sheet(orb([0, 0, -0.035], [0.078, 0.085, 0.075]), (p, n) => abs(p[1]) < 0.012 && p[2] < -0.05 ? gold(p, n) : plate(p, n, { edge: 0.4 }), { grid: [12, 8] });
  P.sheet(rings([[-0.44, 0.01, 0.01], [-0.43, 0.06, 0.064], [-0.3, 0.064, 0.066, 0.076], [-0.15, 0.08, 0.082, 0.095], [-0.03, 0.074, 0.078], [0, 0.01, 0.01]], { warp: (a) => 1 + 0.1 * ease(0.5, 0, abs(a - PI)) }), (p, n) => p[1] > -0.07 ? gold(p, n) : plate(p, n), { grid: [14, 10] });
  P.sheet(tube([[0, -0.40, 0.03, 0.055, 0.055], [0, -0.45, 0.04, 0.064, 0.052], [0, -0.465, -0.06, 0.066, 0.042], [0, -0.475, -0.16, 0.056, 0.03], [0, -0.485, -0.23, 0.012, 0.01]], { square: 3 }), (p, n) => p[1] < -0.49 ? leather(p, n) : dark(p, n), { grid: [12, 10] });
  P.save({ far: 0.1 });
});

// cloak in three lengths; each hangs from its top edge
const CW = [0.21, 0.31, 0.39, 0.47], CZ = [0.0, 0.07, 0.11, 0.15], CB = [0.12, 0.15, 0.17, 0.19];
for (let i = 0; i < 3; i++) make('cloak' + (i + 1), () => {
  const P = new Piece('k_cloak' + (i + 1), 512, { mat: 'knight_cloth' });
  const fold = (u, t) => sin(u * PI * 7 + 0.6) * 0.7 + sin(u * PI * 13 + 2) * 0.3;
  const f = (u, v) => {
    const t = (i + v * 1.12 - 0.06) / 3, k = clamp(t) * 3, j = min(floor(k), 2), m = k - j;
    const w = mix(CW[j], CW[j + 1], m), z = mix(CZ[j], CZ[j + 1], m) - CZ[i], b = mix(CB[j], CB[j + 1], m);
    const s = u * 2 - 1, amp = 0.012 + 0.035 * clamp(t);
    let y = -(v * 1.12 - 0.06) * 0.4;
    if (i === 2) y += v * v * v * (0.1 * abs(sin(u * PI * 5 + 0.4)) ** 3 + 0.05 * noise(u * 20, 3)) - 0.06 * v;
    return [s * w, y, z - b * s * s + fold(u, t) * amp - 0.012 * ease(0.1, 0, v) * (i > 0 ? 1 : 0)];
  };
  const look = (p, n, u, v) => {
    const t = (i + v * 1.12 - 0.06) / 3;
    if (u < 0.035 || u > 0.965 || (i === 2 && v > 0.84 && v < 0.89)) return trim(p, n);
    // a sun sigil across the back
    const X = p[0], Y = (t - 0.36) * 1.2, r = Math.sqrt(X * X + Y * Y), a = atan2(Y, X);
    if (abs(r - 0.075) < 0.011 || (r > 0.1 && r < 0.15 && abs(fract(a / tau * 8) - 0.5) < 0.12 * (1 - (r - 0.1) / 0.06)) || r < 0.03) return trim(p, n);
    return cloth([p[0], p[1] - i * 0.4, p[2]], n, { fold: fold(u, t) * 0.8, dirt: ease(0.75, 1, t) * 0.6 });
  };
  clothSheet(P, f, (u, v) => { const p = f(u, v); return [p[0] * 0.8, p[1], p[2] - 0.3]; }, look, (p, n, u, v) => lining(p, n), { grid: [28, 8] });
  P.save({ far: 0.15, dark: 0.5 }, { crease: 0.3 });
});

make('sword', () => {
  const P = new Piece('k_sword', 512, { mat: 'knight_steel' });
  // blade: diamond section, edges along y, flat facing x
  const L = 1.15;
  for (const [sx, sy] of [[1, 1], [1, -1], [-1, 1], [-1, -1]]) {
    const f = (u, v) => { const t = v, w = (t < 0.85 ? mix(0.052, 0.04, t / 0.85) : mix(0.04, 0.002, (t - 0.85) / 0.15)), th = mix(0.011, 0.004, t); return [sx * th * (1 - u) + sx * 0.0005, sy * w * u, -0.14 - t * L]; };
    f.middle = (v) => [0, 0, -0.14 - v * L]; f.wrap = false;
    P.sheet(f, (p, n, u, v) => {
      const fuller = u < 0.3 && v < 0.7 ? 1 : 0, edge = ease(0.7, 0.95, u);
      const l = steel(p, n, { color: hex(0xe2e8f0), r: 0.22, m: 0.55, edge, cut: fuller * 0.3 });
      const gl = fuller ? 0.3 : edge * 0.12;
      return { ...l, c: fuller ? blend(l.c, hex(0x8cc4ff), 0.7) : l.c, g: gl + 0.1 };
    }, { grid: [2, 16], detail: 1.5 });
  }
  P.sheet(tube([[0, -0.17, -0.17, 0.008], [0, -0.15, -0.15, 0.02], [0, -0.05, -0.125, 0.026, 0.03], [0, 0.05, -0.125, 0.026, 0.03], [0, 0.15, -0.15, 0.02], [0, 0.17, -0.17, 0.008]].map((r) => r)), (p, n) => gold(p, n), { grid: [10, 14] });
  P.sheet(tube([[0, 0, -0.12, 0.02], [0, 0, 0.0, 0.022], [0, 0, 0.12, 0.019]]), (p, n, u, v) => { const l = leather(p, n, { color: hex(0x1c2c66) }); return { ...l, h: sin((v * 10 + u) * tau) * 0.002 }; }, { grid: [10, 8] });
  P.sheet(orb([0, 0, 0.15], [0.035, 0.04, 0.04]), (p, n) => gold(p, n), { grid: [10, 8] });
  P.save({ far: 0.08 });
});
