// Beijing's modern skyline: the looped tower, office towers, ranks of housing slabs, cranes and flyovers.
import { cityOf, F, rect, chamfer, ngon } from '../gfx/exteriors_city.js';
import { rng, lerp } from '../util.js';

const PI = Math.PI;
const GLASS = [0x6a8494, 0x5a7080, 0x7a8a88, 0x4e6272, 0x8a9498, 0x6a7a70, 0x8a8070];
const STONE = [0xb8b0a0, 0xa89c88, 0xc8c0b0, 0x9a948c, 0xb0a090, 0x8a847c];
const FLATS = [0xc8b8a0, 0xb89a80, 0xd0c8b8, 0xa87a68, 0xc0b090, 0x9aa0a0, 0xc8a890];

// The looped headquarters: two leaning towers joined at the foot and again, cantilevered, at the top.
export function loopTower(k, x, y, z, ry = 0, s = 1) {
  if (k.dry) return;
  const C = cityOf(k), col = 0x7c8890, H = 230 * s, A = 80 * s, T = 52 * s, lean = 22 * s, top = 52 * s, foot = 40 * s;
  C.seed = 0.37; C.H = 1e4; C.lit = 0.8;
  C.at(x, y, z, ry, () => {
    // towers stand on opposite corners of a square and lean toward its middle
    const c0 = A - T / 2, at = (sx, h) => sx * (c0 - lean * h / H);
    for (const q of [1, -1]) {
      const sx = q, sz = -q;
      C.prism(rect(at(sx, 0), at(sz, 0), T, T), 0, H, F.brace, col, { ox: at(sx, H) - at(sx, 0), oz: at(sz, H) - at(sz, 0) });
    }
    // L-shaped podium round one free corner, L-shaped overhang round the other
    const L = (q, h0, h1) => {
      const o = c0 - lean * h0 / H + T / 2, i = o - T, far = -o;
      const P = [[o, o], [far, o], [far, i], [i, i], [i, far], [o, far]].map(p => [p[0] * q, p[1] * q]);
      const sh = lean * (h1 - h0) / H, kk = (o - sh) / o;
      C.prism(P, h0, h1, F.brace, col, { k: kk, under: h0 > 0 });
    };
    L(1, 0, foot); L(-1, H - top, H);
    // plant on the roof
    C.box(at(1, H), H, at(-1, H), 20 * s, 5 * s, 20 * s, F.plant, 0x555a60);
    C.box(at(-1, H), H, at(1, H), 16 * s, 4 * s, 24 * s, F.plant, 0x555a60);
  });
  C.lit = 1;
}

// One office tower.
export function tower(C, R, x, z, h, { w = R.range(24, 40), ry = 0, y = 0, kind = R.int(0, 6), lo = false } = {}) {
  C.seed = R(); C.H = h; C.lit = R.range(0.6, 1.2);
  const d = w * R.range(0.7, 1.1), g = R.pick(GLASS), st = R.pick(STONE), pod = R.range(10, 20);
  C.at(x, y, z, ry, () => {
    if (h > 50 && R() < 0.7) { const H0 = C.H; C.H = pod + 2; C.box(0, 0, 0, w * 1.5, pod, d * 1.5, R() < 0.5 ? F.bands : F.stone, st); C.H = H0; }
    const crown = (cw, cd, yy, colr = 0xffd8a0) => { if (!lo) C.box(0, yy, 0, cw + 0.6, 1.2, cd + 0.6, F.crown, colr, { cap: null }); };
    switch (kind) {
      case 0: { // chamfered glass shaft with a stepped crown
        C.prism(chamfer(0, 0, w, d, w * 0.15), 0, h, F.curtain, g);
        C.prism(chamfer(0, 0, w * 0.8, d * 0.8, w * 0.12), h, h + h * 0.06, F.plant, 0x6a6e72, { v0: 0 });
        C.prism(chamfer(0, 0, w * 0.5, d * 0.5, w * 0.1), h + h * 0.06, h + h * 0.1, F.curtain, g, { k: 0.7 });
        if (!lo) C.prism(chamfer(0, 0, w + 0.5, d + 0.5, w * 0.15), h - 1.5, h - 0.5, F.crown, 0xc0d8ff, { cap: null });
        break;
      }
      case 1: { // tapering shaft
        C.prism(chamfer(0, 0, w * 1.15, w * 1.15, 4), 0, h, F.curtain, g, { k: 0.72 });
        C.prism(chamfer(0, 0, w * 0.83, w * 0.83, 3), h, h + 8, F.fins, 0x9aa0a4, { k: 0.9 });
        C.strut([0, h + 8, 0], [0, h + 8 + h * 0.15, 0], 0.6, 0xaaaaaa);
        break;
      }
      case 2: { // round tower
        const n = lo ? 12 : 24; C.prism(ngon(0, 0, w * 0.55, n), 0, h, F.curtain, g, { smooth: true });
        C.prism(ngon(0, 0, w * 0.58, n), h, h + 5, F.plant, 0x80848a, { smooth: true, under: true });
        C.prism(ngon(0, 0, w * 0.35, n), h + 5, h + 12, F.curtain, g, { smooth: true, k: 0.6 });
        break;
      }
      case 3: { // stone setbacks in the manner of the 1990s, with a little pavilion on top
        C.box(0, 0, 0, w, h * 0.7, d, F.fins, st); C.box(0, h * 0.7, 0, w * 0.78, h * 0.18, d * 0.78, F.fins, st); C.box(0, h * 0.88, 0, w * 0.55, h * 0.1, d * 0.55, F.stone, st);
        C.box(0, h * 0.98, 0, w * 0.6, h * 0.07, d * 0.6, F.plain, R.pick([0x3e6a5a, 0x8a6a3a, 0x4a5a6a]), { kx: 0.4, kz: 0.2, cap: null });
        crown(w, d, h * 0.7 - 1);
        break;
      }
      case 4: { // slab with a sloping top
        C.box(0, 0, 0, w * 1.3, h, d * 0.7, F.curtain, g);
        C.box(0, h, 0, w * 1.3, h * 0.12, d * 0.7, F.curtain, g, { kx: 0.3, ox: w * 0.45, cap: 0x555555 });
        if (!lo) for (let i = -2; i <= 2; i++) C.box(i * w * 0.3, 0, d * 0.35, 0.8, h, 1.2, F.plain, 0xb0b4b8);
        break;
      }
      case 5: { // banded slab with end cores
        C.box(0, 0, 0, w * 1.5, h * 0.8, d * 0.6, F.bands, st);
        for (const e of [-1, 1]) C.box(e * w * 0.75, 0, 0, 6, h * 0.86, d * 0.4, F.plain, st);
        C.box(0, h * 0.8, 0, w * 0.5, 6, d * 0.35, F.plant, 0x707070);
        break;
      }
      default: { // twin towers on a shared base, bridged
        for (const e of [-1, 1]) { C.prism(chamfer(e * w * 0.55, 0, w * 0.7, w * 0.7, 5), 0, h, F.curtain, g); C.prism(chamfer(e * w * 0.55, 0, w * 0.7, w * 0.7, 5), h, h + 10, F.fins, 0xa0a4a8, { k: 0.6 }); }
        C.box(0, h * 0.6, 0, w * 0.5, 8, 8, F.curtain, g, { under: true });
      }
    }
  });
}

// A housing slab or point block of the kind that fills Beijing's estates.
export function flats(C, R, x, z, { floors = R.int(12, 26), w = R.range(40, 80), ry = 0, y = 0, point = R() < 0.3, lo = false, c = R.pick(FLATS) } = {}) {
  const h = floors * 2.9 + 2; C.seed = R(); C.H = h; C.lit = R.range(0.7, 1.3);
  C.at(x, y, z, ry, () => {
    if (point) {
      const a = 13, b = 6, P = [[-b, a], [b, a], [b, b], [a, b], [a, -b], [b, -b], [b, -a], [-b, -a], [-b, -b], [-a, -b], [-a, b], [-b, b]];
      C.prism(P, 0, h, F.flats, c); C.box(0, h, 0, 8, 5, 8, F.plain, c);
      if (R() < 0.5) C.box(0, h + 5, 0, 10, 4, 10, F.plain, 0x7a4a3a, { k: 0.2, cap: null });
      return;
    }
    const d = 14, n = Math.max(1, Math.round(w / 20)), u = w / n;
    C.box(0, 0, 0, w, h, d, F.flats, c);
    for (let i = 0; i < n; i++) {
      const cx = -w / 2 + (i + 0.5) * u;
      if (!lo) { C.box(cx - u * 0.22, 3, d / 2 + 0.8, u * 0.3, h - 5, 1.6, F.flats, c, { under: true }); C.box(cx + u * 0.22, 3, d / 2 + 0.8, u * 0.3, h - 5, 1.6, F.flats, c, { under: true }); }
      C.box(cx, h, -2, 5, 3.5, 5, F.plain, c);
    }
    C.box(0, h, 0, w + 0.6, 0.8, d + 0.6, F.plain, 0x8a8680);
    if (R() < 0.4) C.box(0, h, 0, w, 3, d, F.plain, 0x6a4a40, { kx: 0.97, kz: 0.1, cap: null });
  });
}

// A tower crane.
export function crane(C, x, z, h, ry = 0, jib = 60, lo = false) {
  const Y = 0xc89a28, G = 0x8a8a88; C.H = 1e4; C.seed = 0.1;
  C.at(x, 0, z, ry, () => {
    const m = 1.2;
    if (lo) C.box(0, 0, 0, 2, h, 2, F.plain, Y);
    else {
      for (const [i, j] of [[1, 1], [1, -1], [-1, 1], [-1, -1]]) C.strut([i * m, 0, j * m], [i * m, h, j * m], 0.18, Y);
      for (let y = 0, i = 0; y < h - 4; y += 4, i++) { const s = i % 2 ? 1 : -1; C.strut([-m * s, y, m], [m * s, y + 4, m], 0.1, Y); C.strut([m, y, -m * s], [m, y + 4, m * s], 0.1, Y); C.strut([-m, y, -m], [m, y, -m], 0.1, Y); }
    }
    C.box(0, h, 0, 3, 2, 3, F.plain, Y); C.box(1.5, h - 2.5, 2, 2, 2.5, 2, F.plain, 0xd8d8d0, { under: true });
    const y0 = h + 2;
    for (const e of [-1, 1]) C.strut([0, y0, e], [jib, y0, e * 0.6], 0.15, Y);
    C.strut([0, y0 + 2.2, 0], [jib, y0 + 0.8, 0], 0.15, Y);
    if (!lo) for (let t = 0; t < jib - 3; t += 3) { const a = lerp(2.2, 0.8, t / jib); for (const e of [-1, 1]) { C.strut([t, y0, e * 0.8], [t + 1.5, y0 + a, 0], 0.07, Y); C.strut([t + 1.5, y0 + a, 0], [t + 3, y0, e * 0.8], 0.07, Y); } }
    C.box(-9, y0 - 0.5, 0, 18, 1, 2.4, F.plain, Y, { under: true }); C.box(-15, y0 - 3.5, 0, 4, 3, 2.6, F.plain, G, { under: true });
    C.box(0, y0, 0, 2.4, 9, 2.4, F.plain, Y, { k: 0.2 });
    C.strut([0, y0 + 9, 0], [jib * 0.65, y0 + 1.3, 0], 0.08, 0x333333); C.strut([0, y0 + 9, 0], [-17, y0 + 0.5, 0], 0.08, 0x333333);
    C.strut([jib * 0.6, y0, 0], [jib * 0.6, y0 - h * 0.4, 0], 0.06, 0x222222); C.box(jib * 0.6, y0 - h * 0.4 - 1.5, 0, 1, 1.5, 1, F.plain, Y, { under: true });
  });
}

// A concrete frame going up, wrapped in green safety netting.
export function frameUp(C, R, x, z, w, d, h, ry = 0) {
  C.seed = R(); C.H = h; C.lit = 0;
  C.at(x, 0, z, ry, () => {
    const done = h * 0.5;
    C.box(0, 0, 0, w, done, d, F.curtain, 0x6a7a84);
    C.box(0, done, 0, w * 0.4, h - done + 8, d * 0.4, F.plain, 0x8a8884);
    for (let y = done; y < h; y += 4) C.box(0, y, 0, w, 0.5, d, F.plain, 0x8a8884, { under: true });
    for (let i = 0; i <= 4; i++) for (const e of [-1, 1]) C.box(-w / 2 + 0.5 + i * (w - 1) / 4, done, e * (d / 2 - 0.5), 1, h - done, 1, F.plain, 0x807e7a);
    C.box(0, done + 4, 0, w + 1, (h - done) * 0.35, d + 1, F.plant, 0x4a5e52, { cap: null });
  });
  C.lit = 1;
}

// An elevated expressway along local x.
export function flyover(C, x, z, len, ry = 0, { y = 9, w = 24, lamps = true } = {}) {
  C.H = 1e4; C.seed = 0.2; C.lit = 1;
  C.at(x, 0, z, ry, () => {
    C.box(0, y, 0, len, 1.6, w, F.plain, 0x9a9890, { under: true, cap: 0x3a3a3a });
    C.box(0, y - 1.2, 0, len, 1.2, w * 0.6, F.plain, 0x8a8880, { under: true, cap: null });
    for (const e of [-1, 1]) C.box(0, y + 1.6, e * (w / 2 - 0.2), len, 1.1, 0.4, F.plain, 0xa8a69e);
    for (let t = -len / 2; t <= len / 2; t += 32) { for (const e of [-1, 1]) C.box(t, 0, e * w * 0.2, 2.4, y - 1, 2.4, F.plain, 0x8a8880, { cap: null }); }
    if (lamps) for (let t = -len / 2; t <= len / 2; t += 40) { C.strut([t, y + 1.6, 0], [t, y + 12, 0], 0.15, 0x888888); C.strut([t, y + 12, -3], [t, y + 12, 3], 0.12, 0x888888); for (const e of [-3, 3]) C.box(t, y + 11.6, e, 1.2, 0.4, 0.6, F.crown, 0xffb060, { under: true }); }
  });
}

/* Fill an arc with city. Towers gather around `cores` [[x, z, r, h]]; elsewhere stand estates of flats. */
export function skyline(k, { cx = 0, cz = 0, r0 = 150, r1 = 900, n = 120, arc = [-PI, PI], cores = [], h0 = 20, h1 = 60, seed = 5, avoid, y = 0, ry = 0, mix = 0.25 } = {}) {
  if (k.dry) return;
  const C = cityOf(k), R = rng(seed), lo = !!k.lo, placed = [], N = lo ? Math.round(n * 0.6) : n;
  for (let i = 0, tries = 0; i < N && tries < N * 8; tries++) {
    let x, z, core = null;
    if (cores.length && R() < 0.45) { core = R.pick(cores); const a = R() * 6.28, r = Math.sqrt(R()) * core[2]; x = core[0] + Math.cos(a) * r; z = core[1] + Math.sin(a) * r; }
    else { const a = R.range(arc[0], arc[1]), r = lerp(r0, r1, R() ** 0.8); x = cx + Math.sin(a) * r; z = cz + Math.cos(a) * r; }
    const dist = Math.hypot(x - cx, z - cz), gapR = 28 + dist * 0.03;
    if (avoid?.(x, z) || placed.some(p => Math.hypot(p[0] - x, p[1] - z) < gapR + p[2])) continue;
    placed.push([x, z, gapR * 0.5]); i++;
    const far = lo || dist > 700, a = ry + (R() < 0.8 ? 0 : PI / 2) + R.range(-0.05, 0.05);
    if (core) { const f = 1 - Math.hypot(x - core[0], z - core[1]) / core[2]; tower(C, R, x, z, core[3] * (0.35 + 0.65 * f * R.range(0.5, 1.1)), { ry: a, y, lo: far }); }
    else if (R() < mix) tower(C, R, x, z, R.range(h0, h1) * 1.3, { ry: a, y, lo: far, kind: R.pick([3, 5, 0, 5]) });
    else flats(C, R, x, z, { floors: Math.max(5, Math.round(R.range(h0, h1) / 2.9)), ry: a, y, lo: far });
  }
  return C;
}
// Low blocks and podiums packing the ground between the towers, laid out on a street grid.
export function infill(k, { box, pitch = 90, seed = 4, avoid, y = 0 } = {}) {
  if (k.dry) return;
  const C = cityOf(k), R = rng(seed), step = k.lo ? pitch * 1.6 : pitch;
  for (let x = box[0]; x < box[2]; x += step) for (let z = box[1]; z < box[3]; z += step) {
    const n = R.int(1, 3);
    for (let i = 0; i < n; i++) {
      const w = step * R.range(0.25, 0.6) / (n > 1 ? 1.4 : 1), d = step * R.range(0.2, 0.4), px = x + R.range(0.2, 0.8) * step, pz = z + (i + 0.5) / n * step * 0.8, h = R.range(8, 24), q = R();
      if (q < 0.15 || avoid?.(px, pz)) continue;
      C.seed = R(); C.H = h; C.lit = R.range(0.6, 1.2);
      C.at(px, y, pz, 0, () => { C.box(0, 0, 0, w, h, d, q < 0.6 ? F.flats : F.curtain, q < 0.6 ? R.pick(FLATS) : 0x6a747c); C.box(w * 0.2, h, 0, w * 0.2, 3, d * 0.4, F.plain, 0x7a7874); });
    }
  }
  C.lit = 1;
}
export { cityOf, F, rect, chamfer, ngon };
