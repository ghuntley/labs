// Carved relief: a height field over the XY plane, shaped with soft lumps and strokes.
import { lerp, noise, fbm } from './geo.js';

const sat = v => (v < 0 ? 0 : v > 1 ? 1 : v);
export const sstep = (a, b, v) => { const t = sat((v - a) / (b - a)); return t * t * (3 - 2 * t); };
// A round lump of radius rx, ry.
export const lump = (x, y, cx, cy, rx, ry, rot = 0) => {
  let dx = x - cx, dy = y - cy;
  if (rot) { const c = Math.cos(rot), s = Math.sin(rot); [dx, dy] = [dx * c + dy * s, -dx * s + dy * c]; }
  const q = (dx / rx) ** 2 + (dy / ry) ** 2; return q >= 1 ? 0 : (1 - q) ** 1.5;
};
export const dome = (x, y, cx, cy, rx, ry, p = 0.5) => { const q = ((x - cx) / rx) ** 2 + ((y - cy) / ry) ** 2; return q >= 1 ? 0 : (1 - q) ** p; };
export const smax = (a, b, k = 0.2) => { const h = Math.max(k - Math.abs(a - b), 0) / k; return Math.max(a, b) + h * h * k * 0.25; };
// Distance to a polyline, and how far along it the nearest point lies (0..1).
export function along(pts) {
  const seg = []; let L = 0;
  for (let i = 0; i < pts.length - 1; i++) { const [ax, ay] = pts[i], [bx, by] = pts[i + 1], l = Math.hypot(bx - ax, by - ay) || 1e-6; seg.push([ax, ay, (bx - ax) / l, (by - ay) / l, l, L]); L += l; }
  const out = { d: 0, t: 0, s: 0 };
  const f = (x, y) => {
    let best = 1e9;
    for (const [ax, ay, ux, uy, l, l0] of seg) {
      const px = x - ax, py = y - ay, t = Math.max(0, Math.min(l, px * ux + py * uy)), d = Math.hypot(px - ux * t, py - uy * t);
      if (d < best) { best = d; out.t = (l0 + t) / L; out.s = ux * py - uy * px > 0 ? 1 : -1; }
    }
    out.d = best; return out;
  };
  // A ridge of width w along the line; w may be a function of t.
  f.ridge = (x, y, w, p = 0.6) => { const o = f(x, y), r = typeof w === 'function' ? w(o.t) : w, q = o.d / r; return q >= 1 ? 0 : (1 - q * q) ** p; };
  return f;
}

// Draws f(x, y) -> z over a rectangle. Hollows are darkened. o.skip(x, y) leaves cells out; o.tone(x, y, z, cav).
export function relief(g, x0, y0, x1, y1, nu, nv, f, o = {}) {
  const H = [], G = [];
  for (let i = 0; i <= nv; i++) { const r = [], h = []; for (let j = 0; j <= nu; j++) { const x = lerp(x0, x1, j / nu), y = lerp(y0, y1, i / nv), z = f(x, y); r.push([x, y, z]); h.push(z); } G.push(r); H.push(h); }
  const at = (i, j) => H[Math.max(0, Math.min(nv, i))][Math.max(0, Math.min(nu, j))];
  const cell = (x1 - x0) / nu, R = Math.max(1, Math.round((o.reach || 0.4) / cell));
  const cav = H.map((r, i) => r.map((z, j) => {
    let s = 0; for (const [a, b] of [[R, 0], [-R, 0], [0, R], [0, -R], [R, R], [-R, -R], [R, -R], [-R, R]]) s += at(i + a, j + b);
    return (s / 8 - z) / (R * cell);
  }));
  const k = (i, j, p) => { const c = cav[i][j], base = Math.max(0.25, Math.min(1.35, 1 - c * (o.contrast ?? 1.6))); return base * (o.tone ? o.tone(p[0], p[1], p[2], c) : 1); };
  const occ = (i, j) => Math.min(0.8, Math.max(0, cav[i][j] * 1.2));
  if (!o.skip) return g.grid(G, { out: [0, 0, 1], k, occ, uv: (i, j, p) => [p[0], p[1]], lim: 0.01 });
  // keep only the cells wanted, sharing vertices
  const s0 = g.b.k; g._begin();
  for (let i = 0; i <= nv; i++) for (let j = 0; j <= nu; j++) {
    const p = G[i][j], dx = (at(i, j + 1) - at(i, j - 1)) / (2 * cell), dy = (at(i + 1, j) - at(i - 1, j)) / (2 * (y1 - y0) / nv);
    g.v(p[0], p[1], p[2], -dx, -dy, 1, p[0], p[1], undefined, 0.01, 0, occ(i, j), k(i, j, p));
  }
  for (let i = 0; i < nv; i++) for (let j = 0; j < nu; j++) {
    const a = G[i][j], c = G[i + 1][j + 1]; if (o.skip((a[0] + c[0]) / 2, (a[1] + c[1]) / 2, Math.max(a[2], c[2]))) continue;
    const q = s0 + i * (nu + 1) + j; g.q(q, q + 1, q + nu + 2, q + nu + 1);
  }
  return g;
}

// A carved lock of hair along a path, fluted lengthwise.
export function lock(g, path, r0, r1 = r0 * 0.3, o = {}) {
  const fl = o.flutes || 5;
  return g.tube(path, t => lerp(r0, r1, t) * (o.swell ? 1 + o.swell * Math.sin(t * Math.PI) : 1) * (t > 0.92 ? (1 - t) / 0.08 * 0.8 + 0.2 : 1), {
    seg: o.seg || (g.hi ? 10 : 6), flat: o.flat ?? 0.7, up: o.up || [0, 0, 1],
    bump: g.hi ? (t, a) => 1 + 0.1 * Math.sin(a * fl + t * (o.twist ?? 6)) : undefined,
    k: (t, a) => (g.hi ? 0.85 + 0.25 * Math.sin(a * fl + t * (o.twist ?? 6)) : 1) * (1 - 0.2 * t),
  });
}
export { noise, fbm };
