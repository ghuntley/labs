// Broken pieces of building, about one unit in radius: brickwork torn along its courses,
// dressed stone, cornice, a window jamb, floor slab with joists. Pure geometry.
import { Soup, chamferBox, prism, area } from './fracture.js';

// A soup that also remembers a colour per vertex.
export class Rubble {
  constructor() { this.S = new Soup(); this.c = []; this.m = null; }
  // Runs `fn(soup)` and paints what it adds. `m` maps points [x,y,z] -> [x,y,z].
  add(col, fn, m = this.m) {
    const S = this.S, i0 = S.count; fn(S);
    for (let i = i0; i < S.count; i++) {
      this.c.push(col[0], col[1], col[2]);
      if (m) {
        const p = m([S.p[i * 3], S.p[i * 3 + 1], S.p[i * 3 + 2]]), o = m([0, 0, 0]), n = m([S.n[i * 3], S.n[i * 3 + 1], S.n[i * 3 + 2]]);
        S.p[i * 3] = p[0]; S.p[i * 3 + 1] = p[1]; S.p[i * 3 + 2] = p[2];
        const nx = n[0] - o[0], ny = n[1] - o[1], nz = n[2] - o[2], l = Math.hypot(nx, ny, nz) || 1;
        S.n[i * 3] = nx / l; S.n[i * 3 + 1] = ny / l; S.n[i * 3 + 2] = nz / l;
      }
    }
    return this;
  }
  box(col, x, y, z, hx, hy, hz, { bev = 0, chip = 0, rand = null, rot = null } = {}) {
    const base = this.m;
    const m = p => { let q = rot ? rot(p) : p; q = [q[0] + x, q[1] + y, q[2] + z]; return base ? base(q) : q; };
    return this.add(col, S => chamferBox(S, hx, hy, hz, bev, { chip, rand, uvo: rand ? [rand() * 3, rand() * 3] : [x, y] }), m);
  }
  // A slab with a ragged outline in xy, extruded along z.
  slab(col, poly, th, z = 0, { rand = null, rough = 0 } = {}) {
    const base = this.m;
    return this.add(col, S => prism(S, poly, th, [0, 0], { rough, rand, uvo: rand ? [rand() * 3, rand() * 3] : [0, 0] }), p => { const q = [p[0], p[1], p[2] + z]; return base ? base(q) : q; });
  }
  // A bent rod through points.
  rod(col, pts, r, sides = 4) {
    return this.add(col, S => {
      for (let i = 0; i < pts.length - 1; i++) {
        const a = pts[i], b = pts[i + 1], d = norm(sub(b, a)), t = norm(cross(d, Math.abs(d[1]) < 0.9 ? [0, 1, 0] : [1, 0, 0])), u = cross(d, t);
        const ring = (c, k) => { const an = (k / sides) * 6.2832, cs = Math.cos(an) * r, sn = Math.sin(an) * r; return [c[0] + t[0] * cs + u[0] * sn, c[1] + t[1] * cs + u[1] * sn, c[2] + t[2] * cs + u[2] * sn]; };
        for (let k = 0; k < sides; k++) S.quad(ring(a, k), ring(a, k + 1), ring(b, k + 1), ring(b, k), [0, 0], [0.05, 0], [0.05, 0.3], [0, 0.3]);
      }
    });
  }
  // A snapped timber from a to b with a splintered far end.
  timber(col, a, b, w, h, rand) {
    const d = sub(b, a), L = Math.hypot(...d), x = norm(d), y = norm(cross(Math.abs(x[1]) < 0.9 ? [0, 1, 0] : [1, 0, 0], x)), z = cross(x, y);
    const base = this.m, m = p => { const q = [0, 1, 2].map(i => a[i] + x[i] * p[0] + y[i] * p[1] + z[i] * p[2]); return base ? base(q) : q; };
    const body = L * 0.8;
    this.add(col, S => { const T = new Soup(); chamferBox(T, body / 2, w, h, 0); for (let i = 0; i < T.p.length; i += 3) T.p[i] += body / 2; append(S, T); }, m);
    for (let k = 0; k < 4; k++) { // splinters
      const oy = rand.s(w * 0.7), oz = rand.s(h * 0.7), l = L * rand.range(0.08, 0.25), r = Math.min(w, h) * rand.range(0.3, 0.6);
      this.add(col.map(v => v * 1.5), S => {
        const A = [body - 0.01, oy - r, oz - r], B = [body - 0.01, oy + r, oz - r], C = [body - 0.01, oy + r, oz + r], D = [body - 0.01, oy - r, oz + r], E = [body + l, oy + rand.s(r), oz + rand.s(r)], uv = [0, 0];
        S.tri(A, B, E, uv, uv, uv); S.tri(B, C, E, uv, uv, uv); S.tri(C, D, E, uv, uv, uv); S.tri(D, A, E, uv, uv, uv);
      }, m);
    }
    return this;
  }
  // Centre on the middle of the bounds and scale to radius 1.
  fit(R = 1) {
    const P = this.S.p, lo = [1e9, 1e9, 1e9], hi = [-1e9, -1e9, -1e9];
    for (let i = 0; i < P.length; i++) { const k = i % 3; lo[k] = Math.min(lo[k], P[i]); hi[k] = Math.max(hi[k], P[i]); }
    const c = lo.map((v, k) => (v + hi[k]) / 2); let r = 0;
    for (let i = 0; i < P.length; i += 3) r = Math.max(r, Math.hypot(P[i] - c[0], P[i + 1] - c[1], P[i + 2] - c[2]));
    const s = R / (r || 1);
    for (let i = 0; i < P.length; i++) P[i] = (P[i] - c[i % 3]) * s;
    return this;
  }
}
const sub = (a, b) => [a[0] - b[0], a[1] - b[1], a[2] - b[2]];
const cross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
const norm = a => { const l = Math.hypot(...a) || 1; return [a[0] / l, a[1] / l, a[2] / l]; };
function append(S, T) { for (const k of ['p', 'n', 'uv', 'e']) for (const v of T[k]) S[k].push(v); }
export const rotX = a => { const c = Math.cos(a), s = Math.sin(a); return p => [p[0], p[1] * c - p[2] * s, p[1] * s + p[2] * c]; };
export const rotY = a => { const c = Math.cos(a), s = Math.sin(a); return p => [p[0] * c + p[2] * s, p[1], -p[0] * s + p[2] * c]; };
export const rotZ = a => { const c = Math.cos(a), s = Math.sin(a); return p => [p[0] * c - p[1] * s, p[0] * s + p[1] * c, p[2]]; };
const chain = (...f) => p => f.reduce((q, g) => g(q), p);
const move = (x, y, z) => p => [p[0] + x, p[1] + y, p[2] + z];
const vary = (c, rand, k = 0.18) => { const t = 1 + rand.s(k); return [c[0] * t * (1 + rand.s(0.06)), c[1] * t, c[2] * t * (1 + rand.s(0.06))]; };

// An irregular convex outline.
export function ragged(rand, rx, ry, n = 9, j = 0.25) {
  const out = [], a0 = rand() * 6.28;
  for (let i = 0; i < n; i++) { const a = a0 + ((i + rand.s(0.3)) / n) * 6.2832, r = 1 - rand() * j; out.push([Math.cos(a) * rx * r, Math.sin(a) * ry * r]); }
  return area(out) < 0 ? out.reverse() : out;
}

// Brickwork in running bond wherever `inside(x, y)` holds. Courses break along their joints.
function brickwork(B, rand, { w, h, bw = 0.36, bh = 0.13, th = 0.46, col, mortar, inside, detail = 1 }) {
  const rows = Math.round(h / bh), gap = 0.007;
  for (let r = 0; r < rows; r++) {
    const y = -h / 2 + (r + 0.5) * bh;
    let run0 = null, run1 = null;
    const flush = () => { if (run0 !== null) B.box(mortar, (run0 + run1) / 2, y, 0, (run1 - run0) / 2 - 0.01, bh / 2, th / 2 - 0.008); run0 = null; };
    for (let x = -w / 2 - (r % 2) * bw / 2; x < w / 2; x += bw) {
      const cx = x + bw / 2;
      if (!inside(cx, y)) { flush(); continue; }
      const edge = !inside(cx + bw, y) || !inside(cx - bw, y) || !inside(cx, y + bh) || !inside(cx, y - bh);
      let len = bw / 2 - gap, ox = 0;
      if (edge && rand() < 0.5) { const cut = rand.range(0.2, 0.6) * len; len -= cut; ox = inside(cx + bw, y) ? cut : -cut; }
      if (run0 === null) run0 = cx + ox - len; run1 = cx + ox + len;
      const loose = edge && rand() < 0.15;
      B.box(vary(col, rand, 0.22), cx + ox, y, loose ? rand.s(0.03) : rand.s(0.006), len, bh / 2 - gap, th / 2,
        { bev: detail > 1 || (detail && edge) ? 0.012 : 0, chip: edge && detail ? 0.35 : 0, rand, rot: loose ? chain(rotZ(rand.s(0.08)), rotY(rand.s(0.1))) : null });
    }
    flush();
  }
}

const BRICK = [0.7, 0.27, 0.17], BRICK2 = [0.5, 0.3, 0.2], MORTAR = [0.5, 0.48, 0.44], STONE = [0.8, 0.74, 0.64], PLASTER = [0.86, 0.8, 0.66], IRON = [0.16, 0.15, 0.15], WOOD = [0.4, 0.27, 0.16], CONC = [0.62, 0.6, 0.56], SLATE = [0.36, 0.38, 0.42];

// Six kinds of wreckage. `detail` 0..2.
export const CHUNKS = 6;
export function chunk(i, rand, detail = 1) {
  const B = new Rubble(), k = [1.7, 1.25, 1][detail];
  const blob = (rx, ry, ph = rand() * 6) => (x, y) => { const a = Math.atan2(y / ry, x / rx); return Math.hypot(x / rx, y / ry) < 0.85 + 0.18 * Math.sin(a * 3 + ph) + 0.1 * Math.sin(a * 5 + ph * 2); };
  switch (i % CHUNKS) {
    case 0: { // a torn panel of brick with plaster clinging to its back
      const ins = blob(1.05, 0.8);
      brickwork(B, rand, { w: 2.4, h: 1.9, bw: 0.36 * k, bh: 0.13 * k, col: BRICK, mortar: MORTAR, inside: ins, detail });
      B.slab(PLASTER, ragged(rand, 0.62, 0.45, 8, 0.35), 0.05, -0.25, { rand });
      B.box(vary(STONE, rand), 0.1, -0.1, 0.26, 0.7, 0.07, 0.08, { bev: 0.02, chip: 0.6, rand }); // string course
      break;
    }
    case 1: { // the corner of a building, quoined
      const ins = (x, y) => x > -0.9 && x < 0.9 - Math.abs(y) * 0.9 + 0.2 * Math.sin(y * 7) && Math.abs(y) < 0.85;
      brickwork(B, rand, { w: 2, h: 1.8, bw: 0.42 * k, bh: 0.16 * k, col: BRICK2, mortar: MORTAR, inside: ins, detail });
      B.m = chain(rotY(Math.PI / 2), move(-0.85, 0, -0.95));
      brickwork(B, rand, { w: 2, h: 1.8, bw: 0.42 * k, bh: 0.16 * k, col: BRICK2, mortar: MORTAR, inside: (x, y) => ins(x * 1.3 + 0.3, y), detail });
      B.m = null;
      for (let q = 0; q < 5; q++) B.box(vary(STONE, rand), -0.82 + (q % 2) * 0.08, -0.68 + q * 0.34, 0.0 - (q % 2 ? 0 : 0.08), q % 2 ? 0.36 : 0.28, 0.16, q % 2 ? 0.28 : 0.36, { bev: 0.02, chip: 0.3, rand });
      break;
    }
    case 2: { // cornice over a course of ashlar
      B.m = rotY(Math.PI / 2); // profile in xy, run along x
      // split into convex bands so that each extrudes cleanly
      const bands = [[[-0.3, -0.5], [0.2, -0.5], [0.2, -0.1], [-0.3, -0.1]], [[-0.3, -0.1], [0.2, -0.1], [0.32, 0.05], [-0.3, 0.05]], [[-0.3, 0.05], [0.32, 0.05], [0.62, 0.25], [-0.3, 0.25]], [[-0.3, 0.25], [0.62, 0.25], [0.62, 0.4], [-0.3, 0.4]]];
      bands.forEach((p, j) => B.slab(vary(STONE, rand, 0.08), p, 1.5 + j * 0.18 + rand.s(0.1), rand.s(0.08), { rand, rough: detail ? 0.12 : 0 }));
      B.m = null;
      if (detail) for (let d = -4; d <= 4; d++) if (rand() < 0.85) B.box(vary(STONE, rand, 0.1), d * 0.17, -0.16, -0.24, 0.05, 0.06, 0.06, { rand }); // dentils
      for (let d = -1; d <= 1; d++) if (d !== 1 || rand() < 0.5) B.box(vary(CONC, rand), d * 0.55, -0.72, 0.05, 0.27, 0.21, 0.25, { bev: 0.03, chip: 0.7, rand, rot: rotZ(rand.s(0.05)) });
      break;
    }
    case 3: { // a window jamb: brick pier, stone sill and lintel, the remains of a frame
      const ins = (x, y) => (x < -0.15 || y < -0.45 || y > 0.55) && Math.hypot(x / 1.1, y / 1.0) < 0.95 + 0.1 * Math.sin(x * 5 + y * 3);
      brickwork(B, rand, { w: 2.4, h: 2.1, bw: 0.36 * k, bh: 0.13 * k, col: BRICK, mortar: MORTAR, inside: ins, detail });
      B.box(vary(STONE, rand), 0.3, -0.47, 0.06, 0.62, 0.08, 0.3, { bev: 0.02, chip: 0.5, rand });
      B.box(vary(STONE, rand), 0.2, 0.66, 0.02, 0.55, 0.12, 0.26, { bev: 0.02, chip: 0.5, rand });
      B.box([0.3, 0.36, 0.32], -0.12, 0.07, 0, 0.05, 0.48, 0.06, { rand });
      B.timber([0.3, 0.36, 0.32], [-0.1, 0.1, 0], [0.55, 0.02, 0.05], 0.03, 0.03, rand);
      B.timber([0.3, 0.36, 0.32], [0.2, -0.4, 0], [0.28, -0.05, -0.04], 0.025, 0.025, rand);
      break;
    }
    case 4: { // floor slab on splintered joists, boards still on top
      B.m = rotX(-Math.PI / 2);
      B.slab(CONC, ragged(rand, 1.0, 0.8, 10, 0.3), 0.26, 0, { rand, rough: detail ? 0.1 : 0 });
      B.m = null;
      for (let j = -1; j <= 1; j++) B.timber(vary(WOOD, rand), [-0.7 + rand() * 0.3, -0.25, j * 0.42], [1.0 + rand() * 0.4, -0.25 - rand() * 0.1, j * 0.42 + rand.s(0.1)], 0.05, 0.12, rand);
      if (detail) for (let j = -3; j <= 3; j++) { const l = 0.75 - Math.abs(j) * 0.13 - rand() * 0.2; if (l > 0.15) B.box(vary([0.5, 0.36, 0.24], rand), rand.s(0.1), 0.15, j * 0.17, l, 0.02, 0.08, { rand }); }
      break;
    }
    default: { // a lump of dark stonework with bent iron and a pipe
      B.slab(vary(SLATE, rand), ragged(rand, 0.95, 0.75, 9, 0.3), 0.5, 0, { rand, rough: detail ? 0.15 : 0 });
      B.m = move(0.15, 0.1, 0);
      B.slab(vary(CONC, rand), ragged(rand, 0.6, 0.5, 7, 0.3), 0.3, 0.35, { rand, rough: detail ? 0.15 : 0 });
      B.m = null;
      for (let j = 0; j < (detail ? 5 : 2); j++) {
        const a = rand() * 6.28, c = Math.cos(a), s = Math.sin(a), z = rand.s(0.15);
        B.rod(IRON, [[c * 0.5, s * 0.4, z], [c * 1.0, s * 0.8, z], [c * 1.25 + rand.s(0.2), s * 1.0 + rand.s(0.2), z + rand.s(0.3)]], 0.025);
      }
      B.rod([0.35, 0.25, 0.18], [[-0.9, -0.3, -0.33], [0.5, -0.3, -0.33], [0.8, -0.1, -0.45]], 0.08, detail ? 8 : 5);
      for (let j = 0; j < 3; j++) B.box(vary(STONE, rand), -0.5 + j * 0.45, 0.55 - Math.abs(j - 1) * 0.15, 0, 0.2, 0.14, 0.28, { bev: 0.02, chip: 0.8, rand, rot: rotZ(rand.s(0.3)) });
    }
  }
  return B.fit(1.15);
}
