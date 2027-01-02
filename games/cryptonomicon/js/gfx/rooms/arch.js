// Architectural pieces for the grand interiors.
import { M, F, G, PI, H, lathe, ball, ring, tube, grid, frame, archPts, spandrel, archivolt, brass, black, fine, seg } from './kit.js';
import { walls } from './fitout.js';
import { sheet } from './art.js';

const nb = { bevel: 0 };
const both = f => { f(-1); f(1); };

// Fluted shaft with entasis.
function shaft(b, mat, r, h, x, y, z, flutes = 16) {
  const nu = fine() > 1 && flutes ? flutes * 4 : seg(28, 10), nv = fine() ? 4 : 1;
  grid(b, mat, (u, v) => { const a = u * PI * 2, rr = r * (1 - 0.14 * v * v) - (fine() > 1 && flutes ? r * 0.06 * Math.pow(Math.abs(Math.sin(a * flutes / 2)), 0.7) : 0); return [x + Math.sin(a) * rr, y + v * h, z + Math.cos(a) * rr]; }, nu, nv, { su: r * 6.28, sv: h, relief: 0 });
}
// Classical column from floor to h.
export function column(S, mat, x, z, h, r = 0.4, o = {}) {
  const b = S.b, cap = o.cap || mat, n = seg(24, 10), base = r * 1.1, topY = h - (o.drop || 0), capH = r * 1.5;
  b.box(o.base || mat, r * 2.9, base * 0.7, r * 2.9, x, 0, z);
  lathe(b, mat, [[r * 1.4, 0], [r * 1.42, r * 0.12], [r * 1.3, r * 0.25], [r * 1.15, r * 0.3], [r * 1.22, r * 0.42], [r * 1.05, r * 0.55], [r, r * 0.6]], x, base * 0.7, z, { n });
  const y0 = base * 0.7 + r * 0.6, y1 = topY - capH;
  shaft(b, mat, r, y1 - y0, x, y0, z, o.flutes ?? 0);
  const r1 = r * 0.86;
  lathe(b, cap, [[r1, 0], [r1 * 1.12, r * 0.05], [r1 * 1.12, r * 0.14], [r1, r * 0.2], [r1 * 1.05, r * 0.6], [r * 1.15, r * 0.95], [r * 1.4, r * 1.15], [r * 1.4, r * 1.2]], x, y1, z, { n });
  b.box(cap, r * 3, capH - r * 1.2, r * 3, x, y1 + r * 1.2, z);
  if (fine() > 1 && o.volutes !== false) for (let i = 0; i < 4; i++) { const a = PI / 4 + i * H; ball(b, cap, r * 0.24, x + Math.cos(a) * r * 1.45, y1 + r * 1.05, z + Math.sin(a) * r * 1.45, { n: 8 }); }
  if (fine() > 1 && o.leaves) for (let i = 0; i < 8; i++) { const a = i / 8 * PI * 2; ball(b, cap, r * 0.3, x + Math.cos(a) * r1, y1 + r * 0.6, z + Math.sin(a) * r1, { n: 6, sx: 0.5, sy: 1.4, sz: 0.8, ry: -a }); }
  if (o.solid !== false) S.post(x, z, r * 1.3);
}
// Flat pilaster on a wall, in wall space.
export function pilaster(b, mat, x, y0, h, w = 0.6, d = 0.14, cap = mat) {
  b.box(mat, w, h, d, x, y0, d / 2);
  b.box(mat, w * 1.2, w * 0.6, d * 1.5, x, y0, d * 0.75);
  b.box(cap, w * 1.1, w * 0.12, d * 1.3, x, y0 + h - w * 0.7, d * 0.65); b.box(cap, w * 1.25, w * 0.3, d * 1.7, x, y0 + h - w * 0.3, d * 0.85);
  if (fine() > 1) for (let i = -1; i <= 1; i++) b.box(mat, w * 0.1, h - w * 1.6, 0.02, x + i * w * 0.25, y0 + w * 0.75, d + 0.01, { k: 0.8, bevel: 0 });
}
// Deep coffered ceiling.
export function coffers(S, mat, step = 2.5, depth = 0.35, o = {}) {
  const { w, d, h } = S.shellOf, b = S.b, t = o.t || 0.3;
  const nx = Math.max(2, Math.round(w / step)), nz = Math.max(2, Math.round(d / step));
  for (let i = 1; i < nx; i++) { const x = -w / 2 + i * w / nx; if (o.skip?.(x)) continue; b.box(mat, t, depth, d, x, h - depth, 0); if (o.line && fine()) b.box(o.line, t * 0.4, 0.02, d, x, h - depth - 0.02, 0, nb); }
  for (let j = 1; j < nz; j++) { const z = -d / 2 + j * d / nz; b.box(mat, w, depth * 0.98, t, 0, h - depth * 0.98, z); if (o.line && fine()) b.box(o.line, w, 0.02, t * 0.4, 0, h - depth * 0.98 - 0.02, z, nb); }
}
// Entablature running round the top of the walls.
export function entablature(S, mat, hgt = 0.8, o = {}) {
  const h = S.ceil;
  walls(S, (b, W) => {
    b.box(mat, W.len, hgt, 0.2, 0, h - hgt, 0.1);
    b.box(mat, W.len, hgt * 0.18, 0.42, 0, h - hgt * 0.18, 0.21); b.box(mat, W.len, hgt * 0.12, 0.3, 0, h - hgt * 0.3, 0.15);
    b.box(o.line || mat, W.len, hgt * 0.1, 0.26, 0, h - hgt, 0.13);
    if (fine() > 1 && o.dentils) for (let x = -W.len / 2 + 0.2; x < W.len / 2; x += 0.4) b.box(mat, 0.16, hgt * 0.12, 0.1, x, h - hgt * 0.42, 0.24, nb);
  });
}
// Arcade between columns along z at x.
export function arcade(S, mat, x, zs, spring, rise, topY, o = {}) {
  const b = S.b, d = o.d || 0.5, r = o.r || 0.4;
  b.at(x, 0, 0, H, () => {
    for (let i = 0; i < zs.length - 1; i++) {
      const c = -(zs[i] + zs[i + 1]) / 2, w = zs[i + 1] - zs[i] - r * 2;
      spandrel(b, mat, w, rise, topY - spring, d, c, spring, 0, { kind: o.kind });
      if (fine()) both(s => archivolt(b, o.line || mat, w, rise, o.t || 0.18, 0.08, c, spring, s * (d / 2 + 0.03), { kind: o.kind }));
      if (fine() && o.key !== false) b.box(o.line || mat, 0.3, 0.45, d + 0.2, c, spring + rise - 0.1, 0);
    }
    for (const z of zs) b.box(mat, r * 2 + 0.02, topY - spring, d, -z, spring, 0);
  });
}
// Arched head over a rectangular window, in wall space.
export function archHead(b, mat, o, kind = 'round', line = mat, d = 0.3) {
  const rise = Math.min(o.w * (kind === 'round' ? 0.5 : 0.65), o.h * 0.4), y = o.y + o.h - rise;
  spandrel(b, mat, o.w + 0.02, rise, rise + 0.02, d, o.x, y, -d / 2 + 0.02, { kind });
  if (fine()) { archivolt(b, line, o.w, rise, 0.16, 0.08, o.x, y, 0.06, { kind }); both(s => b.box(line, 0.16, y - o.y, 0.08, o.x + s * (o.w / 2 + 0.08), o.y, 0.06)); }
  return y;
}
// Blind arch on a wall filled with another finish.
export function niche(b, fill, line, x, y, w, h, kind = 'round', o = {}) {
  const rise = o.rise ?? w * (kind === 'round' ? 0.5 : 0.65), sp = h - rise, pts = [[-w / 2, 0], [w / 2, 0], ...archPts(w, rise, seg(16, 8), kind).reverse().map(([a, c]) => [a, c + sp])];
  b.prism(fill, pts, 0.04, x, y, 0.02 + (o.z || 0));
  const t = o.t || Math.max(0.1, w * 0.07), z = (o.z || 0) + 0.06;
  archivolt(b, line, w, rise, t, 0.12, x, y + sp, z, { kind });
  both(s => b.box(line, t, sp, 0.12, x + s * (w / 2 + t / 2), y, z));
}
// Picture cut to an arch.
export function archPic(b, name, w, h, rise, x, y, z, o = {}) {
  const kind = o.kind || 'round', n = 12, a = archPts(w, rise, 24, kind), sp = h - rise;
  const topAt = u => { const f = u * 24, i = Math.min(23, Math.floor(f)); return sp + a[i][1] + (a[i + 1][1] - a[i][1]) * (f - i); };
  sheet(b, name, (s, t) => [x + (s - 0.5) * w, y + t * topAt(s), z], n, 2, { ...o, uv: (s, t) => [s, 1 - (t * topAt(s)) / h] });
}
// Double doors in a grand surround.
export function portal(b, x, w = 2.2, h = 3.2, o = {}) {
  const m = o.mat || M.walnut, sur = o.sur || M.marble;
  b.box(m, w, h, 0.08, x, 0, 0.06);
  both(s => { b.box(sur, 0.3, h, 0.24, x + s * (w / 2 + 0.15), 0, 0.12); for (const [y, ph] of [[0.3, 0.9], [1.5, h - 1.9]]) frame(b, o.line || m, w / 2 - 0.4, ph, 0.05, 0.03, x + s * w / 4, y + ph / 2, 0.1); b.box(brass(), 0.04, 0.5, 0.05, x + s * 0.1, 1.0, 0.14, nb); });
  b.box(black(), 0.02, h, 0.01, x, 0, 0.105, nb);
  b.box(sur, w + 0.8, 0.35, 0.3, x, h, 0.15); b.box(sur, w + 1.0, 0.12, 0.4, x, h + 0.35, 0.2);
  if (o.pediment) b.prism(sur, [[-w / 2 - 0.5, 0], [w / 2 + 0.5, 0], [0, 0.7]], 0.3, x, h + 0.47, 0.15);
}
// Brass lift doors.
export function lift(b, x, sur = M.darkmarble) {
  const m = F('brushed', { color: 0xd8b888, alb: 0.35, metal: 0.9, rough: 1.1, grime: 0 });
  b.box(m, 1.6, 2.5, 0.06, x, 0, 0.05); b.box(black(), 0.02, 2.5, 0.01, x, 0, 0.085, nb);
  both(s => { b.box(sur, 0.3, 2.5, 0.2, x + s * 0.95, 0, 0.1); if (fine()) for (let i = 0; i < 3; i++) b.box(m, 0.03, 2.1, 0.02, x + s * (0.2 + i * 0.2), 0.2, 0.09, { k: 0.7, bevel: 0 }); });
  b.box(sur, 2.2, 0.6, 0.2, x, 2.5, 0.1);
  b.prism(m, archPts(0.9, 0.4, 10), 0.04, x, 2.6, 0.22); b.rod(black(), [x, 2.62, 0.25], [x + 0.15, 2.9, 0.25], 0.012);
  b.box(m, 0.12, 0.25, 0.03, x + 1.35, 1.1, 0.08, nb);
}
// Lattice screen filling a rectangle.
export function lattice(b, mat, w, h, x, y, z, step = 0.25) {
  if (!fine()) return b.box(mat, w, h, 0.03, x, y, z, { k: 0.6 });
  const t = step * 0.16;
  for (let i = 0; i <= Math.round(w / step); i++) b.box(mat, t, h, 0.04, x - w / 2 + i * w / Math.round(w / step), y, z, nb);
  for (let j = 0; j <= Math.round(h / step); j++) b.box(mat, w, t, 0.04, x, y + j * (h - t) / Math.round(h / step), z, nb);
  if (fine() > 1) { const nx = Math.floor(w / (step * 2)), ny = Math.floor(h / (step * 2)), q = step * 0.8; for (let i = 0; i < nx; i++) for (let j = 0; j < ny; j++) b.prism(mat, [[0, -q], [q, 0], [0, q], [-q, 0]], 0.03, x - w / 2 + (i + 0.5) * w / nx, y + (j + 0.5) * h / ny, z, { holes: [[[0, -q * 0.6], [-q * 0.6, 0], [0, q * 0.6], [q * 0.6, 0]]] }); }
}
// Pierced brass lantern on a chain.
export function hangingLamp(b, x, y, z, ceil, s = 1) {
  b.cyl(brass(), 0.012, ceil - y - 0.5 * s, x, y + 0.5 * s, z, { n: 5 });
  b.at(x, y, z, 0, () => {
    lathe(b, G(0xffb060, 1.6), [[0.05, -0.4], [0.22, -0.2], [0.26, 0], [0.22, 0.2], [0.08, 0.35]], 0, 0, 0, { n: 8 });
    lathe(b, brass(), [[0.1, 0.33], [0.14, 0.36], [0.05, 0.45], [0.01, 0.55]], 0, 0, 0, { n: 8 }); lathe(b, brass(), [[0, -0.6], [0.03, -0.48], [0.08, -0.38]], 0, 0, 0, { n: 8 });
    if (fine()) { ring(b, brass(), 0.265, 0.015, 0, 0, 0, { flat: true, n: 8, m: 4 }); for (let i = 0; i < 8; i++) { const a = i / 8 * PI * 2, c = Math.sin(a), d = Math.cos(a); tube(b, brass(), [[c * 0.06, -0.4, d * 0.06], [c * 0.27, 0, d * 0.27], [c * 0.09, 0.35, d * 0.09]], 0.01, { n: 6, m: 3 }); } }
  }, s);
}
// Balustrade along x.
export function balustrade(b, mat, len, x, y, z, h = 0.9) {
  b.box(mat, len, 0.1, 0.25, x, y + h - 0.1, z); b.box(mat, len, 0.1, 0.22, x, y, z);
  if (!fine()) return b.box(mat, len, h - 0.2, 0.08, x, y + 0.1, z, { k: 0.7 });
  const n = Math.round(len / 0.3);
  for (let i = 0; i < n; i++) lathe(b, mat, [[0.06, 0], [0.05, 0.1], [0.09, 0.3], [0.04, 0.75], [0.06, 1]].map(([r, v]) => [r, v * (h - 0.2)]), x - len / 2 + (i + 0.5) * len / n, y + 0.1, z, { n: 8 });
}
