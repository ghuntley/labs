// Stock shapes of loose debris, several of each kind. Pure geometry.
// Each is { soup, half: [x, y, z], pts, col? }.
import { Soup, prism, strip } from './fracture.js';
import { boxHull, slice, hullSoup, rubbleHull, extremes, voronoi3, seedsIn } from './cells.js';
import { chunk } from './masonry.js';

const nrm = a => { const l = Math.hypot(...a) || 1; return a.map(v => v / l); };
const swapYZ = (T, S = new Soup()) => {
  for (let i = 0; i < T.p.length; i += 3) { S.p.push(T.p[i], T.p[i + 2], -T.p[i + 1]); S.n.push(T.n[i], T.n[i + 2], -T.n[i + 1]); }
  S.uv.push(...T.uv); S.e.push(...T.e); return S;
};
function bounds(S) {
  const half = [0.004, 0.004, 0.004], pts = [];
  for (let i = 0; i < S.p.length; i += 3) { pts.push([S.p[i], S.p[i + 1], S.p[i + 2]]); for (let k = 0; k < 3; k++) half[k] = Math.max(half[k], Math.abs(S.p[i + k])); }
  return { soup: S, half, pts: extremes(pts) };
}
const fromHull = (h, o) => { const m = hullSoup(h, o); return { soup: m.soup, half: m.he, pts: m.pts }; };

// A brick: whole with chipped arrises, snapped across, or two still mortared together.
function brick(i, r, det) {
  const hx = 0.115, hy = 0.036, hz = 0.052, o = det ? { amp: 0.008, freq: 40, rings: det > 1 ? 2 : 1 } : {};
  const chip = (h, n, d = 0.12) => { for (let k = 0; k < n; k++) { const v = nrm([r() < 0.5 ? -1 : 1, r.s(1.5), r.s(1.5)]); const reach = Math.abs(v[0]) * hx + Math.abs(v[1]) * hy + Math.abs(v[2]) * hz; h = slice(h, v, reach * (1 - d * r.range(0.5, 1.2))) || h; } return h; };
  if (i === 0) return fromHull(chip(boxHull(hx, hy, hz), det ? 5 : 2), o);
  if (i === 1) return fromHull(chip(slice(boxHull(hx, hy, hz), nrm([1, r.s(0.5), r.s(0.7)]), r.range(0, 0.04)), 3), o);
  if (i === 2) return fromHull(chip(slice(slice(boxHull(hx, hy, hz), nrm([1, 0.3, 0.8]), 0.03), nrm([-1, -0.4, 0.5]), 0.05), 2), o);
  // two courses still bonded
  const a = chip(slice(boxHull(hx, hy, hz), nrm([1, 0.2, 0.4]), 0.07), 3), b = slice(boxHull(hx, hy, hz, [-0.06, hy * 2 + 0.01, 0]), nrm([-1, 0.3, -0.3]), 0.1) || boxHull(hx, hy, hz);
  const S = new Soup();
  for (const h of [a, chip(b, 2)]) { const m = hullSoup(h, o).soup, c = hullSoup(h).c; for (let k = 0; k < m.p.length; k++) S.p.push(m.p[k] + c[k % 3] - [0, hy, 0][k % 3]); S.n.push(...m.n); S.uv.push(...m.uv); S.e.push(...m.e); }
  return bounds(S);
}

// Stone and concrete: cells cut from a fractured block, so that each has one dressed face and raw breaks.
function stone(i, r, det) {
  const o = det ? { amp: 0.02, freq: 14, rings: det > 1 ? 2 : 1 } : {};
  if (i === 3) return fromHull(rubbleHull(0.13, 0.035, 0.1, r, 8, 0.4), o); // a flake of slab
  if (i === 0 || !det) return fromHull(rubbleHull(0.11, 0.08, 0.1, r, det ? 12 : 6, 0.4), o);
  const cells = voronoi3(boxHull(0.3, 0.3, 0.3), seedsIn([0.3, 0.3, 0.3], 40, r)).filter(Boolean);
  const want = cells.filter(c => c.some(f => !f.inner) && c.filter(f => !f.inner).length <= (i === 1 ? 1 : 2));
  return fromHull(want[(i * 5) % want.length] || cells[0], o);
}

function wood(i, r) {
  const L = [0.25, 0.18, 0.3, 0.12][i % 4], W = [0.045, 0.02, 0.06, 0.05][i % 4], T = [0.024, 0.02, 0.03, 0.04][i % 4];
  const edge = s => Array.from({ length: 7 }, (_, k) => [s * (L + (k % 2 ? r.range(0, 0.07) : -r.range(0, 0.05))), -W + (2 * W * k) / 6]);
  const S = new Soup(); strip(S, edge(-1), edge(1), T);
  return bounds(swapYZ(S));
}

function glass(i, r) {
  const S = new Soup(), k = 0.05;
  const poly = i % 3 === 0 ? [[-1, -0.4], [1.2, -0.1], [-0.2, 0.7]] : i % 3 === 1 ? [[-1.3, -0.15], [1.3, 0.05], [-0.9, 0.3]] : [[-0.8, -0.6], [0.7, -0.5], [1, 0.3], [-0.3, 0.8]];
  prism(S, poly.map(p => [p[0] * k * r.range(0.85, 1.15), p[1] * k * r.range(0.85, 1.15)]), 0.006);
  return bounds(swapYZ(S));
}

function metal(i, r) {
  const T = new Soup();
  if (i % 2 === 0) {
    prism(T, [[-0.1, -0.07], [0.08, -0.06], [0.11, 0.03], [0.02, 0.07], [-0.09, 0.05]].map(p => [p[0] * r.range(0.8, 1.2), p[1] * r.range(0.8, 1.2)]), 0.012);
    for (let k = 0; k < T.p.length; k += 3) T.p[k + 2] += T.p[k] * T.p[k] * 3;
    return bounds(swapYZ(T));
  }
  // a length of angle iron, bent
  const seg = 4, L = 0.3, w = 0.025;
  for (let s = 0; s < seg; s++) {
    const at = (q, a, b) => { const x = (q / seg - 0.5) * L; return [x, a + x * x * 2.5, b]; };
    for (const [a0, b0, a1, b1] of [[0, 0, w, 0], [0, 0, 0, w]]) {
      const A = at(s, a0, b0), B = at(s + 1, a0, b0), C = at(s + 1, a1, b1), D = at(s, a1, b1), u = [[0, 0], [0.1, 0], [0.1, 0.03], [0, 0.03]];
      T.quad(A, B, C, D, ...u); T.quad(D, C, B, A, ...u);
    }
  }
  return bounds(T);
}

// A torn piece of building, for falls on the scale of towers. One unit across.
function facade(i, r, det) {
  const B = chunk([0, 2, 4, 3, 1, 5][i % 6], r, det > 1 ? 1 : 0).fit(0.5);
  const b = bounds(B.S);
  // soot and distance take the colour out of it
  b.col = B.c.map((v, k) => { const o = k - (k % 3), l = (B.c[o] + B.c[o + 1] + B.c[o + 2]) / 3; return (l + (v - l) * 0.4) * 0.8; }); b.half = b.half.map(v => v * 0.75);
  return b;
}

const MAKERS = { brick, stone, wood, glass, metal, facade };
export function piece(kind, i, rand, det = 1) { return (MAKERS[kind] || stone)(i, rand, det); }
