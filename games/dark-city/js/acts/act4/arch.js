// Architectural vocabulary: mouldings, casings, windows, ironwork, lamps and machinery.
import { TAU, PI, H, glow } from './build.js';

// Profiles [out, up] for sweep and mould.
export const PROF = {
  skirt: (h = 0.18, d = 0.025) => [[d, 0], [d, h * 0.72], [d * 0.7, h * 0.8], [d * 0.6, h * 0.92], [0, h]],
  rail: (h = 0.07, d = 0.035) => [[0, 0], [d * 0.5, h * 0.1], [d * 0.6, h * 0.4], [d, h * 0.55], [d, h * 0.8], [d * 0.6, h], [0, h]],
  cornice: (h = 0.25, d = 0.2) => [[0, -h], [d * 0.15, -h], [d * 0.15, -h * 0.85], [d * 0.3, -h * 0.8], [d * 0.4, -h * 0.6], [d * 0.6, -h * 0.42], [d * 0.85, -h * 0.35], [d * 0.85, -h * 0.25], [d, -h * 0.2], [d, 0]],
  band: (h = 0.2, d = 0.1) => [[0, 0], [d * 0.6, h * 0.15], [d, h * 0.35], [d, h * 0.85], [d * 0.8, h], [0, h]],
  cap: (h = 0.3, d = 0.3) => [[0, 0], [d * 0.3, 0], [d * 0.3, h * 0.25], [d * 0.5, h * 0.35], [d * 0.9, h * 0.55], [d, h * 0.6], [d, h * 0.9], [d * 0.9, h], [0, h]],
  plinth: (h = 0.5, d = 0.12) => [[d, 0], [d, h * 0.8], [d * 0.5, h * 0.9], [0, h]],
};

// The four inner faces of a room whose walls lie on the given lines. fn(len, side) runs in each wall's frame,
// x from -len/2 to len/2, z into the room. Sides n (-z), s (+z), e (+x), w (-x).
export function faces(m, x0, z0, x1, z1, fn, inset = 0.1) {
  const cx = (x0 + x1) / 2, cz = (z0 + z1) / 2, W = x1 - x0 - inset * 2, D = z1 - z0 - inset * 2;
  m.wall(cx, z0 + inset, 0, () => fn(W, 'n'));
  m.wall(cx, z1 - inset, PI, () => fn(W, 's'));
  m.wall(x1 - inset, cz, -H, () => fn(D, 'e'));
  m.wall(x0 + inset, cz, H, () => fn(D, 'w'));
}
// Runs of a wall between gaps [[centre, width], ...].
export function runs(len, gaps = []) {
  const out = []; let a = -len / 2;
  for (const [c, w] of [...gaps].sort((p, q) => p[0] - q[0])) { if (c - w / 2 > a + 0.02) out.push([a, c - w / 2]); a = Math.max(a, c + w / 2); }
  if (len / 2 > a + 0.02) out.push([a, len / 2]);
  return out;
}
// Skirting, dado and cornice around a room. gaps: { n: [[c, w]], ... } in each face's own frame.
export function trimRoom(m, x0, z0, x1, z1, h, o = {}) {
  const wood = o.mat || 'woodDark';
  faces(m, x0, z0, x1, z1, (L, side) => {
    const gaps = o.gaps?.[side] || [];
    for (const [a, b] of runs(L, gaps)) {
      if (o.skirt !== false) m.mould(o.skirtMat || wood, PROF.skirt(o.skirtH || 0.18, 0.03 + (o.dado ? 0.02 : 0)), a, b, 0, 0, { caps: false });
      if (o.dado) {
        const dh = o.dadoH || 1.1;
        m.span(o.dado, a, 0, 0, b, dh, 0.02, { bevel: 0 });
        if (o.panels && !m.min) panels(m, o.dado, a, b, 0.25, dh - 0.1, o.panelW || 0.8);
        m.mould(o.railMat || wood, PROF.rail(0.08, 0.05), a, b, dh - 0.03, 0.01, { caps: false });
      }
    }
    if (o.cornice !== false) m.mould(o.corniceMat || ['plaster', 0x8a8474], PROF.cornice(o.corniceH || 0.22, (o.corniceH || 0.22) * 0.8), -L / 2, L / 2, h, 0, { caps: false });
    if (o.picture) m.mould(wood, PROF.rail(0.05, 0.03), -L / 2, L / 2, o.picture, 0, { caps: false });
  }, o.inset ?? 0.1);
}
// Raised panels across a span.
export function panels(m, mat, a, b, y0, y1, pw = 0.8, z = 0.02) {
  const n = Math.max(1, Math.round((b - a) / pw)), w = (b - a) / n, g = Math.min(0.08, w * 0.12);
  for (let i = 0; i < n; i++) {
    const x = a + (i + 0.5) * w, W = w - g * 2, Hh = y1 - y0 - g;
    m.box(mat, W, Hh, 0.02, x, (y0 + y1) / 2, z + 0.01, { bevel: 0.008 });
    if (!m.lo) m.box(mat, W - 0.1, Hh - 0.1, 0.015, x, (y0 + y1) / 2, z + 0.025, { bevel: 0.007 });
  }
}
// Door or window casing around an opening of w x h standing on y.
export function casing(m, mat, w, h, o = {}) {
  const t = o.t || 0.1, d = o.d || 0.04, y = o.y || 0, x = o.x || 0;
  for (const s of [-1, 1]) {
    m.b(mat, t, h, d, x + s * (w / 2 + t / 2), y, d / 2);
    if (!m.lo) m.b(mat, t * 0.35, h, d * 0.5, x + s * (w / 2 + t * 0.75), y, d * 1.2);
    if (o.plinth !== false && y === 0) m.b(mat, t * 1.15, 0.22, d * 1.6, x + s * (w / 2 + t / 2), 0, d * 0.8);
  }
  m.b(mat, w + t * 2, t, d, x, y + h, d / 2);
  if (o.head !== false) { m.b(mat, w + t * 2.4, 0.05, d * 2, x, y + h + t, d); if (o.grand) { m.b(mat, w + t * 2, 0.16, d * 1.2, x, y + h + t + 0.05, d * 0.6); m.mould(mat, PROF.cap(0.1, 0.12), x - w / 2 - t * 1.4, x + w / 2 + t * 1.4, y + h + t + 0.21); } }
  if (y > 0 && o.sill !== false) m.b(mat, w + t * 2.6, 0.05, d * 3, x, y - 0.05, d * 1.5);
}
// A window drawn on (or in) a wall. Frame at the wall face; opening from y to y+h.
export function windowFrame(m, w, h, y, o = {}) {
  const mat = o.mat || 'woodDark', x = o.x || 0, cols = o.cols || 2, rows = o.rows || 3, z = o.z ?? 0.03, t = 0.06;
  if (o.pane !== false) m.noShadow(() => m.quad(o.pane || ['window', 0x0c1012], w, h, x, y + h / 2, o.pz ?? 0.012));
  m.b(mat, w, t, 0.08, x, y, z); m.b(mat, w, t, 0.08, x, y + h - t, z);
  for (const s of [-1, 1]) m.b(mat, t, h, 0.08, x + s * (w / 2 - t / 2), y, z);
  for (let i = 1; i < cols; i++) m.b(mat, o.bar || 0.035, h, 0.05, x - w / 2 + i * w / cols, y, z);
  for (let j = 1; j < rows; j++) m.box(mat, w, j === Math.round(rows / 2) && o.sash ? 0.06 : o.bar || 0.03, 0.05, x, y + j * h / rows, z);
  if (o.casing !== false) casing(m, o.casingMat || mat, w, h, { x, y, t: 0.09 });
  if (o.bars) for (let i = 1; i < w / 0.13; i++) m.cyl('iron', 0.012, h, x - w / 2 + i * 0.13, y, z + 0.08, { seg: 6 });
  if (o.blinds) blinds(m, w, h * o.blinds, x, y + h, z + 0.09, o.blindMat);
}
export function blinds(m, w, h, x, top, z, mat = ['woodPainted', 0xa89c80]) {
  const n = Math.max(3, Math.round(h / (m.lo ? 0.09 : 0.055)));
  m.box(mat, w, 0.05, 0.07, x, top - 0.02, z);
  for (let i = 1; i < n; i++) m.box(mat, w - 0.02, 0.008, 0.055, x, top - i * h / n, z, { rx: 0.55, bevel: 0 });
  m.box(mat, w, 0.025, 0.06, x, top - h, z);
  if (!m.lo) for (const s of [-0.32, 0.32]) m.box(0x6a6048, 0.02, h, 0.004, x + s * w, top - h / 2, z + 0.03, { bevel: 0 });
}
// Outline of an arch opening.
export function archPts(w, h, o = {}) {
  const n = o.n || 12, r = w / 2, rise = o.rise ?? r, spring = h - rise, pts = [[-r, 0], [r, 0]];
  for (let i = 0; i <= n; i++) { const a = i / n * PI; if (o.pointed) { const s = Math.cos(a); pts.push([s * r, spring + rise * (1 - Math.abs(s) ** 1.6) ** 0.8]); } else pts.push([Math.cos(a) * r, spring + Math.sin(a) * rise]); }
  return pts;
}
// A wall slab w x h with an arched opening, in XY.
export function archWall(m, mat, W, Hh, w, h, depth, o = {}) {
  const a = archPts(w, h, o), x = o.x || 0;
  const hole = [a[0], ...a.slice(2).reverse(), a[1]].map(p => [p[0] + x, p[1]]);
  const pts = [[-W / 2, 0], ...hole, [W / 2, 0], [W / 2, Hh], [-W / 2, Hh]];
  return m.ext(mat, pts, depth, 0, 0, o.z || 0);
}
// Voussoirs around an arch.
export function archRing(m, mat, w, h, t = 0.3, depth = 0.4, o = {}) {
  const n = m.lo ? 7 : o.n || 11, r = w / 2, rise = o.rise ?? r, spring = h - rise, z = o.z || 0, x = o.x || 0;
  for (let i = 0; i < n; i++) {
    const a0 = i / n * PI + 0.006, a1 = (i + 1) / n * PI - 0.006, k = i === (n >> 1) ? 1.25 : 1;
    const P = (a, e) => [x + Math.cos(a) * (r + e), spring + Math.sin(a) * (rise + e)];
    m.ext(mat, [P(a0, 0), P(a0, t * k), P(a1, t * k), P(a1, 0)], depth + (k > 1 ? 0.06 : 0), 0, 0, z, { col: Array(3).fill(0.85 + m.r() * 0.25) });
  }
  if (o.jambs !== false) for (const s of [-1, 1]) m.b(mat, t, spring, depth, x + s * (r + t / 2), 0, z);
}
// Classical column.
export function column(m, mat, r, h, x, y, z, o = {}) {
  const b = r * 1.35;
  m.b(mat, b * 2, r * 0.5, b * 2, x, y, z);
  m.lathe(mat, [[b * 0.95, 0], [b, r * 0.15], [r * 1.12, r * 0.3], [r * 1.18, r * 0.42], [r, r * 0.6], [r, h * 0.4], [r * 0.86, h - r * 1.6], [r * 0.98, h - r * 1.5], [r * 0.9, h - r * 1.4], [r * 1.25, h - r * 0.85]], x, y + r * 0.5, z, { seg: 24 });
  m.b(mat, b * 2.05, r * 0.35, b * 2.05, x, y + h - r * 0.35, z);
  if (o.flutes && !m.lo) for (let i = 0; i < 12; i++) { const a = i / 12 * TAU; m.cyl(mat, r * 0.09, h - r * 3, x + Math.cos(a) * r * 0.93, y + r * 1.2, z + Math.sin(a) * r * 0.93, { seg: 6, r2: r * 0.06 }); }
}
// Pilaster on a wall.
export function pilaster(m, mat, x, w, h, d = 0.15, o = {}) {
  m.b(mat, w, h, d, x, 0, d / 2);
  m.b(o.trim || mat, w * 1.2, 0.4, d + 0.06, x, 0, (d + 0.06) / 2);
  m.b(o.trim || mat, w * 1.1, 0.1, d + 0.04, x, h - 0.45, (d + 0.04) / 2);
  m.b(o.trim || mat, w * 1.3, 0.2, d + 0.12, x, h - 0.3, (d + 0.12) / 2);
  if (!m.lo && o.flutes !== false) for (let i = -1; i <= 1; i++) m.b(mat, w * 0.12, h - 1.3, 0.03, x + i * w * 0.26, 0.65, d + 0.012);
}
// I-beam from a to b.
export function girder(m, mat, a, b, h = 0.3, w = 0.18) {
  m.beam(mat, a, b, w * 0.15, h, { bevel: 0 });
  const dx = b[0] - a[0], dy = b[1] - a[1], dz = b[2] - a[2];
  if (Math.abs(dy) < 1e-3) { // horizontal: flanges above and below
    const L = Math.hypot(dx, dz), yaw = Math.atan2(dx, dz);
    for (const s of [-1, 1]) m.box(mat, w, h * 0.1, L, (a[0] + b[0]) / 2, a[1] + s * h / 2, (a[2] + b[2]) / 2, { ry: yaw, bevel: 0 });
  } else {
    for (const s of [-1, 1]) m.beam(mat, [a[0], a[1], a[2] + s * h / 2], [b[0], b[1], b[2] + s * h / 2], w, h * 0.1, { bevel: 0 });
  }
}
// Lattice truss along local x at height y.
export function truss(m, mat, L, h, x, y, z, o = {}) {
  m.at(x, y, z, o.ry || 0, () => {
    const t = o.t || Math.max(0.05, h * 0.08), n = Math.max(2, Math.round(L / (o.bay || h * 1.2)));
    m.box(mat, L, t * 1.4, t * 1.6, 0, 0, 0, { bevel: 0 }); m.box(mat, L, t * 1.4, t * 1.6, 0, h, 0, { bevel: 0 });
    for (let i = 0; i <= n; i++) {
      const px = -L / 2 + i * L / n;
      if (!m.lo || i % 2 === 0) m.box(mat, t, h, t, px, h / 2, 0, { bevel: 0 });
      if (i < n) { const q = px + L / n; m.beam(mat, [px, i % 2 ? h : 0, 0], [q, i % 2 ? 0 : h, 0], t * 0.8, t * 0.8, { bevel: 0 }); }
    }
  });
}
// Railing along a path of [x, z].
export function railing(m, mat, path, y = 0, h = 1, o = {}) {
  const gap = o.gap || 1.5, t = o.t || 0.05;
  for (let i = 0; i < path.length - 1; i++) {
    const [ax, az] = path[i], [bx, bz] = path[i + 1], L = Math.hypot(bx - ax, bz - az), n = Math.max(1, Math.round(L / gap));
    for (let j = i ? 1 : 0; j <= n; j++) { const px = ax + (bx - ax) * j / n, pz = az + (bz - az) * j / n; if (o.round) m.cyl(mat, t / 2, h, px, y, pz, { seg: 8 }); else m.b(mat, t, h, t, px, y, pz); }
    for (const f of o.rails || [1, 0.5]) { const top = f === 1; if (o.round) m.rod(mat, [ax, y + h * f, az], [bx, y + h * f, bz], t * (top ? 0.5 : 0.35)); else m.beam(o.top && top ? o.top : mat, [ax, y + h * f, az], [bx, y + h * f, bz], t * (top ? 1.4 : 0.8), t * (top ? 1.2 : 0.8)); }
    if (o.balusters && !m.min) { const k = Math.floor(L / (o.balusters * (m.lo ? 2 : 1))); for (let j = 1; j < k; j++) m.b(mat, t * 0.4, h, t * 0.4, ax + (bx - ax) * j / k, y, az + (bz - az) * j / k, { bevel: 0 }); }
  }
}
// Cast-iron radiator against a wall.
export function radiator(m, x, w = 0.9, h = 0.65, mat = ['painted', { color: 0x6e6a5c, seam: false }]) {
  const n = Math.round(w / (m.lo ? 0.12 : 0.065));
  for (let i = 0; i < n; i++) { const px = x - w / 2 + (i + 0.5) * w / n; m.b(mat, w / n * 0.7, h - 0.1, 0.16, px, 0.1, 0.14, { bevel: 0.012 }); }
  m.cyl(mat, 0.035, w, x, 0.16, 0.14, { axis: 'x' }); m.cyl(mat, 0.035, w, x, h - 0.06, 0.14, { axis: 'x' });
  for (const s of [-1, 1]) m.b(mat, 0.05, 0.12, 0.14, x + s * (w / 2 - 0.05), 0, 0.14);
  m.pipe('iron', [[x + w / 2, 0.16, 0.14], [x + w / 2 + 0.1, 0.16, 0.14], [x + w / 2 + 0.1, 0, 0.14]], 0.018);
  m.cyl('brass', 0.03, 0.06, x + w / 2 + 0.1, 0.18, 0.14);
}
// Louvred vent on a wall.
export function vent(m, x, y, w, h, mat = 'iron') {
  m.quad(0x080808, w, h, x, y, 0.01);
  for (const s of [-1, 1]) { m.box(mat, w + 0.08, 0.05, 0.06, x, y + s * h / 2, 0.03); m.box(mat, 0.05, h, 0.06, x + s * w / 2, y, 0.03); }
  const n = Math.max(3, Math.round(h / 0.07));
  for (let i = 0; i < n; i++) m.box(mat, w, 0.012, 0.07, x, y - h / 2 + (i + 0.5) * h / n, 0.03, { rx: 0.7, bevel: 0 });
}
// Industrial pendant. (x, y, z) is the ceiling fixing; returns the bulb position.
export function pendant(m, x, y, z, drop = 0.8, o = {}) {
  const r = o.r || 0.25, by = y - drop, mat = o.mat || ['enamel', { color: 0x2c3a32, side: 'double' }];
  m.cyl('rubber', 0.008, drop, x, by, z, { seg: 5 });
  m.cyl('iron', 0.05, 0.04, x, y - 0.04, z);
  m.lathe(mat, [[r, -0.16], [r * 0.96, -0.12], [r * 0.55, -0.03], [r * 0.22, 0.02], [r * 0.16, 0.1], [0, 0.11]], x, by, z, { seg: 20 });
  m.noShadow(() => m.ball(o.off ? 0x555048 : glow(o.col || 0xffd8a0, o.k || 6), 0.045, x, by - 0.13, z, { seg: 10, s: [1, 1.2, 1] }));
  return [x, by - 0.25, z];
}
// Caged bulkhead lamp on a wall.
export function bulkhead(m, x, y, o = {}) {
  m.cyl('iron', 0.11, 0.04, x, y, 0.02, { axis: 'z' });
  m.noShadow(() => m.ball(o.off ? 0x4a4840 : glow(o.col || 0xffc880, o.k || 4), 0.075, x, y, 0.09, { seg: 10, s: [1, 1.3, 1] }));
  if (!m.min) { for (const a of [-0.6, 0, 0.6]) m.tube('iron', [[Math.sin(a) * 0.09 + x, y + 0.12, 0.03], [Math.sin(a) * 0.1 + x, y + 0.08, 0.15], [Math.sin(a) * 0.1 + x, y - 0.08, 0.15], [Math.sin(a) * 0.09 + x, y - 0.12, 0.03]], 0.007, { seg: 4, cuts: 8 }); m.ring('iron', 0.095, 0.007, x, y, 0.1, { flat: true, seg: 12, sides: 4 }); }
}
// Globe lamp on a post or bracket.
export function globe(m, x, y, z, r = 0.16, o = {}) {
  m.lathe(o.mat || 'iron', [[0.03, -0.12], [0.06, -0.08], [r * 0.6, 0], [r * 0.5, 0.03]], x, y, z, { seg: 12 });
  m.noShadow(() => m.ball(o.off ? 0x8a8478 : glow(o.col || 0xffd8a0, o.k || 3), r, x, y + r * 0.85, z, { seg: 14 }));
}
// Street lamp of cast iron. Returns the light position.
export function streetLamp(m, x, y, z, h = 4.2, o = {}) {
  const mat = o.mat || ['painted', { color: 0x1e2422, seam: false }];
  m.lathe(mat, [[0.2, 0], [0.2, 0.15], [0.15, 0.25], [0.13, 0.8], [0.16, 0.85], [0.09, 1.0], [0.07, 1.2], [0.055, h - 0.5], [0.09, h - 0.45], [0.05, h - 0.35], [0.05, h - 0.3]], x, y, z, { seg: 12 });
  if (o.twin) for (const s of [-1, 1]) { m.tube(mat, [[x, y + h - 0.6, z], [x + s * 0.3, y + h - 0.55, z], [x + s * 0.45, y + h - 0.3, z]], 0.03); globe(m, x + s * 0.45, y + h - 0.25, z, 0.17, o); }
  else globe(m, x, y + h - 0.25, z, 0.2, o);
  if (!m.lo) m.box(mat, 0.6, 0.04, 0.04, x, y + h - 0.9, z);
  return [x, y + h, z];
}
// Toothed wheel in XY.
export function gearPts(R, teeth = 16, depth = 0.12) {
  const pts = [];
  for (let i = 0; i < teeth; i++) for (const [f, k] of [[0, 1 - depth], [0.15, 1], [0.45, 1], [0.6, 1 - depth]]) { const a = (i + f) / teeth * TAU; pts.push([Math.cos(a) * R * k, Math.sin(a) * R * k]); }
  return pts;
}
export const circle = (r, n = 24, cx = 0, cy = 0) => Array.from({ length: n }, (_, i) => [cx + Math.cos(i / n * TAU) * r, cy + Math.sin(i / n * TAU) * r]);
export function gear(m, mat, R, x, y, z, o = {}) {
  const t = o.t || R * 0.18, teeth = o.teeth || Math.max(10, Math.round(R * 14));
  m.at(x, y, z, o.ry || 0, () => {
    m.ext(mat, gearPts(R, m.lo ? Math.min(teeth, 14) : teeth), t, 0, 0, 0, { holes: [circle(R * 0.7, 20)] });
    m.cyl(mat, R * 0.2, t * 1.8, 0, 0, 0, { axis: 'z' });
    const n = o.spokes || 5; for (let i = 0; i < n; i++) { const a = i / n * TAU; m.box(mat, R * 0.6, R * 0.12, t * 0.7, Math.cos(a) * R * 0.45, Math.sin(a) * R * 0.45, 0, { rz: a, bevel: 0 }); }
  }, o.rx || 0);
}
export function valve(m, x, y, z, r = 0.15, o = {}) {
  const mat = o.mat || ['painted', { color: 0x7a2018, seam: false }];
  m.at(x, y, z, o.ry || 0, () => { m.ring(mat, r, r * 0.1, 0, 0, 0, { seg: 16, sides: 6 }); for (let i = 0; i < 4; i++) m.box(mat, r * 2, r * 0.1, r * 0.1, 0, 0, 0, { rz: i * PI / 4, bevel: 0 }); m.cyl('iron', r * 0.12, r, 0, 0, -r / 2, { axis: 'z' }); }, o.rx || 0);
}
// Pressure gauge on a wall.
export function gauge(m, x, y, z, r = 0.1) {
  m.cyl('brass', r, 0.05, x, y, z, { axis: 'z', seg: 16 }); m.cyl(0xc8c0a8, r * 0.82, 0.01, x, y, z + 0.026, { axis: 'z', seg: 16 });
  m.box(0x111111, r * 0.08, r * 0.7, 0.005, x + r * 0.15, y + r * 0.2, z + 0.034, { rz: -0.6 + m.r(), bevel: 0 });
}
// Coffered or beamed ceiling.
export function beams(m, mat, x0, z0, x1, z1, y, gap = 2, o = {}) {
  const alongX = o.alongX ?? (x1 - x0 < z1 - z0), L = alongX ? x1 - x0 : z1 - z0, S = alongX ? z1 - z0 : x1 - x0, n = Math.max(1, Math.round(S / gap));
  for (let i = 1; i < n; i++) { const t = (alongX ? z0 : x0) + i * S / n; m.box(mat, alongX ? L : o.w || 0.2, o.h || 0.25, alongX ? o.w || 0.2 : L, alongX ? (x0 + x1) / 2 : t, y - (o.h || 0.25) / 2, alongX ? t : (z0 + z1) / 2); }
}
// Scattered rubble.
export function rubble(m, mat, x, y, z, R, n, s = 0.15, o = {}) {
  n = m.n_(n);
  for (let i = 0; i < n; i++) {
    const a = m.r() * TAU, d = Math.sqrt(m.r()) * R, k = s * (0.4 + m.r()) * (1.2 - d / R * 0.6), hgt = (o.heap || 0) * (1 - d / R) ** 2;
    const v = 0.7 + m.r() * 0.5;
    m.box(mat, k * (o.long || 1.6), k * 0.6, k, x + Math.cos(a) * d * (o.sx || 1), y + hgt * m.r() + k * 0.2, z + Math.sin(a) * d * (o.sz || 1), { rx: m.r() - 0.5, ry: m.r() * 6, rz: m.r() - 0.5, bevel: 0, col: [v, v, v] });
  }
}
// Loose sheets of paper.
export function sheets(m, x, y, z, R, n, col = 0xb8b0a0) {
  n = m.n_(n);
  for (let i = 0; i < n; i++) m.box(col, 0.21, 0.004, 0.28, x + (m.r() - 0.5) * 2 * R, y + 0.004 + i * 0.0015, z + (m.r() - 0.5) * 2 * R, { ry: m.r() * 6, bevel: 0 });
}
// A stack of planks leaning on a wall.
export function planks(m, x, n = 6, h = 2.4, mat = 'wood') {
  for (let i = 0; i < n; i++) { const v = 0.7 + m.r() * 0.5; m.box(mat, 0.18 + m.r() * 0.1, h * (0.7 + m.r() * 0.3), 0.04, x + i * 0.16 + m.r() * 0.1, h * 0.42, 0.35 + m.r() * 0.2, { rx: -0.25 - m.r() * 0.1, rz: (m.r() - 0.5) * 0.3, col: [v, v, v] }); }
}
// Draped cloth hanging in XY from y=h down to 0.
export function drape(m, mat, w, h, x, y, z, o = {}) {
  const folds = o.folds || Math.max(3, Math.round(w * 6)), amp = o.amp || 0.05;
  m.grid(mat, m.lo ? folds * 2 : folds * 4, 4, (u, v) => { const g = o.gather ? 1 - o.gather * Math.sin(v * PI) * 0.5 : 1; return [x + (u - 0.5) * w * g + (o.pull || 0) * (1 - v) * w * 0.3, y + v * h, z + Math.sin(u * folds * TAU) * amp * (1.2 - v * 0.5)]; }, { su: w, sv: h });
}
// Wooden crate with battens.
export function crate(m, s, x, y, z, ry = 0, mat = 'wood') {
  m.at(x, y, z, ry, () => {
    const v = 0.75 + m.r() * 0.4, col = [v, v, v];
    m.b(mat, s * 0.94, s * 0.94, s * 0.94, 0, s * 0.03, 0, { col });
    if (m.min) return;
    for (const a of [-1, 1]) for (const b of [-1, 1]) { m.b(mat, s * 0.1, s, s * 0.1, a * s * 0.45, 0, b * s * 0.45, { col, bevel: 0 }); m.box(mat, s, s * 0.1, s * 0.1, 0, s / 2 + a * s * 0.45, b * s * 0.45, { col, bevel: 0 }); m.box(mat, s * 0.1, s * 0.1, s, b * s * 0.45, s / 2 + a * s * 0.45, 0, { col, bevel: 0 }); }
  });
}
// Oil drum.
export function drum(m, x, y, z, mat = ['painted', { color: 0x4a3a2a, seam: false, wear: 1.5 }]) {
  m.lathe(mat, [[0, 0], [0.29, 0], [0.3, 0.02], [0.29, 0.05], [0.29, 0.28], [0.305, 0.3], [0.29, 0.32], [0.29, 0.58], [0.305, 0.6], [0.29, 0.62], [0.29, 0.86], [0.3, 0.89], [0.28, 0.88], [0, 0.88]], x, y, z, { seg: 16 });
}
// Bollard.
export function bollard(m, x, y, z, s = 1, mat = 'iron') { m.lathe(mat, [[0.2, 0], [0.2, 0.06], [0.13, 0.12], [0.11, 0.6], [0.17, 0.68], [0.17, 0.74], [0.1, 0.8], [0, 0.82]].map(p => [p[0] * s, p[1] * s]), x, y, z, { seg: 12 }); }

// ---------------------------------------------------------------- outdoors
// Half of a broken arch springing from x = 0 toward +x. span is the full width it once crossed.
export function brokenArch(m, mat, span, spring, rise, top, depth, reach = 0.45, o = {}) {
  const r = span / 2, n = 10, end = reach * span, pts = [[-(o.pier || 2), 0], [0, 0], [0, spring]];
  let last = [0, spring];
  for (let i = 1; i <= n; i++) { const a = PI - (i / n) * PI, px = r + Math.cos(a) * r, py = spring + Math.sin(a) * rise; if (px > end) break; pts.push(last = [px, py]); }
  const steps = 5; for (let i = 1; i <= steps; i++) { const t = i / steps; pts.push([last[0] + (m.r() - 0.3) * 0.8 - t * (o.lean ?? 0.8), last[1] + (top - last[1]) * t]); }
  pts.push([-(o.pier || 2), top]);
  m.ext(mat, pts, depth);
  if (o.trim) m.mould(o.trim, PROF.cap(0.5, 0.35), -(o.pier || 2), last[0] - 1, top - 0.5, depth / 2, { caps: false });
}
// A full arch bridge across local x, centred.
export function bridge(m, mat, span, spring, rise, top, depth, o = {}) {
  const pier = o.pier || 2;
  archWall(m, mat, span + pier * 2, top, span, spring + rise, depth, { rise, n: 16 });
  if (o.trim) for (const s of [1, -1]) m.at(0, 0, 0, s > 0 ? 0 : PI, () => { archRing(m, o.trim, span, spring + rise, 0.6, 0.3, { rise, z: depth / 2 + 0.05, jambs: false, n: 17 }); m.mould(o.trim, PROF.cap(0.5, 0.4), -span / 2 - pier, span / 2 + pier, top - 0.5, depth / 2, { caps: false }); });
  for (const s of [-1, 1]) { if (o.rail) railing(m, o.rail, [[-span / 2 - pier, s * (depth / 2 - 0.2)], [span / 2 + pier, s * (depth / 2 - 0.2)]], top, 1.1, { gap: 2, round: true, t: 0.07 }); else m.b(mat, span + pier * 2, 1, 0.4, 0, top, s * (depth / 2 - 0.2)); }
}
// Timber mooring post.
export function piling(m, x, y, z, h = 3, r = 0.2, mat = ['wood', { color: 0x3a3028 }]) {
  m.at(x, y, z, m.r() * 6, () => { m.cyl(mat, r, h, 0, 0, 0, { seg: 10, r2: r * 0.9 }); if (!m.lo) { m.cyl('iron', r * 1.04, 0.08, 0, h - 0.5, 0, { seg: 10 }); m.cyl('iron', r * 1.04, 0.08, 0, h - 1.2, 0, { seg: 10 }); } }, (m.r() - 0.5) * 0.12, (m.r() - 0.5) * 0.12);
}
// A wall lantern on a bracket, in a wall frame. Returns nothing; the bulb sits at (x, y, out).
export function bracketLamp(m, x, y, out = 0.8, o = {}) {
  const mat = o.mat || 'iron';
  m.rod(mat, [x, y + 0.4, 0], [x, y + 0.4, out], 0.03); m.rod(mat, [x, y - 0.2, 0], [x, y + 0.4, out * 0.7], 0.02);
  m.rod(mat, [x, y + 0.4, out], [x, y + 0.2, out], 0.015);
  m.cyl(mat, 0.2, 0.12, x, y + 0.12, out, { r2: 0.04, seg: 10 });
  m.noShadow(() => m.ball(o.off ? 0x555555 : glow(o.col || 0xffd890, o.k || 5), 0.13, x, y, out, { seg: 10 }));
}
// Ladder against a wall.
export function ladder(m, x, y0, y1, z = 0.15, mat = 'iron') {
  for (const s of [-0.22, 0.22]) m.b(mat, 0.04, y1 - y0, 0.05, x + s, y0, z, { bevel: 0 });
  for (let y = y0 + 0.2; y < y1; y += m.lo ? 0.6 : 0.32) m.box(mat, 0.44, 0.03, 0.03, x, y, z, { bevel: 0 });
}
// Chimney stack.
export function stack(m, mat, x, y, z, r, h, o = {}) {
  m.cyl(mat, r, h, x, y, z, { r2: r * 0.65, seg: 16 });
  m.cyl(o.trim || mat, r * 0.78, r * 0.5, x, y + h - r * 0.6, z, { seg: 16 }); m.cyl(o.trim || mat, r * 0.72, r * 0.3, x, y + h - r * 1.4, z, { seg: 16 });
  if (!m.lo) for (let t = 0.2; t < 0.9; t += 0.15) m.cyl('iron', r * (1 - 0.35 * t) * 1.02, 0.15, x, y + h * t, z, { seg: 16, open: true });
}
// Rooftop water tank on legs.
export function waterTank(m, x, y, z, s = 1) {
  m.at(x, y, z, 0, () => {
    const wood = ['wood', { color: 0x5a4a3c }];
    for (const a of [-1, 1]) for (const b of [-1, 1]) m.b('iron', 0.2, 3, 0.2, a * 1.3, 0, b * 1.3);
    m.beam('iron', [-1.3, 0, 1.3], [1.3, 3, 1.3], 0.08); m.beam('iron', [1.3, 0, -1.3], [-1.3, 3, -1.3], 0.08);
    m.b('iron', 3.6, 0.2, 3.6, 0, 3, 0); m.cyl(wood, 2, 3.6, 0, 3.2, 0, { seg: 20, r2: 1.9 });
    for (let i = 0; i < 4; i++) m.cyl('iron', 2.02 - i * 0.025, 0.06, 0, 3.6 + i * 0.9, 0, { seg: 20, open: true });
    m.cyl(['roof', 0x3a3a3a], 2.2, 1.4, 0, 6.8, 0, { r2: 0.1, seg: 20 });
  }, 0, 0, s);
}

// ---------------------------------------------------------------- interiors
// A wall slab in the current frame, x from -L/2 to L/2, its face at z = 0 and thickness behind.
// gaps: [[centre, width, height, sill = 0]]
export function slab(m, mat, L, h, th = 0.2, gaps = [], o = {}) {
  let a = -L / 2 - (o.ext || 0);
  for (const [c, w, gh = 2.2, sill = 0] of [...gaps].sort((p, q) => p[0] - q[0])) {
    m.span(mat, a, 0, -th, c - w / 2, h, 0, o); if (sill > 0) m.span(mat, c - w / 2, 0, -th, c + w / 2, sill, 0, o); m.span(mat, c - w / 2, sill + gh, -th, c + w / 2, h, 0, o); a = c + w / 2;
  }
  m.span(mat, a, 0, -th, L / 2 + (o.ext || 0), h, 0, o);
}
// Converts gaps given as offsets from the room centre (as k.room takes them) into each face's frame.
export const faceGaps = (side, gaps = []) => (gaps || []).map(([c, ...r]) => [side === 's' || side === 'e' ? -c : c, ...r]);
// The shell of a room whose inner faces lie on x0..x1, z0..z1. o: wall, floor, ceil, th, n/s/e/w gaps (false omits), each(L, side, gaps).
export function shell(m, x0, z0, x1, z1, h, o = {}) {
  const th = o.th || 0.2;
  if (o.floor !== null) m.span(o.floor || 'floorboards', x0 - th, -0.2, z0 - th, x1 + th, 0, z1 + th, { bevel: 0 });
  if (o.ceil !== null) m.span(o.ceil || ['plaster', 0x8a867a], x0 - th, h, z0 - th, x1 + th, h + 0.2, z1 + th, { bevel: 0 });
  faces(m, x0, z0, x1, z1, (L, side) => {
    if (o[side] === false) return;
    const gaps = faceGaps(side, o[side]);
    if (o.wall !== null) slab(m, o.walls?.[side] || o.wall || 'plaster', L, h, th, gaps, { ext: side === 'n' || side === 's' ? th : 0, bevel: 0 });
    o.each?.(L, side, gaps);
  }, 0);
}
// A panelled door leaf standing in the frame, hinged look only.
export function doorLeaf(m, mat, w = 1, h = 2.15, o = {}) {
  const t = 0.05;
  if (o.glass) {
    for (const s of [-1, 1]) m.b(mat, 0.12, h, t, s * (w / 2 - 0.06), 0, 0);
    m.b(mat, w, 1.0, t, 0, 0, 0); m.b(mat, w, 0.14, t, 0, h - 0.14, 0);
    m.noShadow(() => m.box(o.glass === true ? 'glassFrosted' : o.glass, w - 0.24, h - 1.14, 0.015, 0, 1.0 + (h - 1.14) / 2, 0, { bevel: 0 }));
    panels(m, mat, -w / 2 + 0.08, w / 2 - 0.08, 0.15, 0.9, 1, t / 2);
  } else {
    m.b(mat, w, h, t, 0, 0, 0);
    if (o.plain) { m.box(o.inset || 0x101010, 0.3, 0.2, 0.01, 0, 1.6, t / 2 + 0.005, { bevel: 0 }); for (let i = -1; i <= 1; i++) m.box('iron', 0.02, 0.2, 0.02, i * 0.09, 1.6, t / 2 + 0.015, { bevel: 0 }); }
    else { panels(m, mat, -w / 2 + 0.06, w / 2 - 0.06, 0.15, 0.95, w / 2, t / 2); panels(m, mat, -w / 2 + 0.06, w / 2 - 0.06, 1.1, h - 0.12, w / 2, t / 2); }
  }
  m.ball('brass', 0.03, w / 2 - 0.08, 1.0, t / 2 + 0.05, { seg: 8 }); m.box('brass', 0.05, 0.16, 0.01, w / 2 - 0.08, 1.0, t / 2 + 0.005, { bevel: 0 });
}
// A closed door on a wall face.
export function wallDoor(m, x, o = {}) {
  const w = o.w || 1, h = o.h || 2.15, mat = o.mat || 'woodDark';
  m.at(x, 0, 0, 0, () => { m.at(0, 0, 0.03, 0, () => doorLeaf(m, mat, w, h, o)); casing(m, o.frame || mat, w, h, { t: 0.1, d: 0.07, grand: o.grand }); if (o.transom) { m.noShadow(() => m.quad(o.transom, w, 0.4, 0, h + 0.35, 0.02)); m.b(o.frame || mat, w + 0.2, 0.08, 0.07, 0, h + 0.55, 0.035); for (const s of [-1, 1]) m.b(o.frame || mat, 0.1, 0.5, 0.07, s * (w / 2 + 0.05), h + 0.1, 0.035); } });
}
// A moulded picture frame on a wall; the picture itself goes at z = 0.03.
export function frameOn(m, mat, x, y, w, h, t = 0.06) {
  m.box(mat, w + t * 2, t, 0.05, x, y + h / 2 + t / 2, 0.025); m.box(mat, w + t * 2, t, 0.05, x, y - h / 2 - t / 2, 0.025);
  for (const s of [-1, 1]) m.box(mat, t, h, 0.05, x + s * (w / 2 + t / 2), y, 0.025);
}
// Hanging schoolhouse globe.
export function schoolLamp(m, x, y, z, drop = 0.5, o = {}) {
  m.cyl('brass', 0.012, drop, x, y - drop, z, { seg: 6 }); m.cyl('brass', 0.07, 0.08, x, y - drop - 0.06, z, { seg: 10 }); m.cyl('brass', 0.08, 0.03, x, y - 0.03, z, { seg: 10 });
  const r = o.r || 0.17;
  m.noShadow(() => m.lathe(o.off ? 0x777770 : glow(o.col || 0xffe8c0, o.k || 2.2), [[0, -r * 1.9], [r * 0.6, -r * 1.8], [r, -r * 1.3], [r, -r * 0.8], [r * 0.5, -r * 0.3], [r * 0.4, 0]], x, y - drop - 0.05, z, { seg: 16 }));
}
// Bars across an opening.
export function bars(m, x0, x1, y0, y1, z = 0, o = {}) {
  const mat = o.mat || 'iron', gap = o.gap || 0.13, n = Math.max(1, Math.round((x1 - x0) / gap));
  for (let i = 0; i <= n; i++) m.cyl(mat, o.r || 0.014, y1 - y0, x0 + (x1 - x0) * i / n, y0, z, { seg: 6 });
  for (const y of o.rails || [y0 + 0.1, (y0 + y1) / 2, y1 - 0.05]) m.box(mat, x1 - x0 + 0.04, 0.05, 0.02, (x0 + x1) / 2, y, z, { bevel: 0 });
}
// Coffers in a ceiling.
export function coffers(m, mat, x0, z0, x1, z1, y, nx, nz, w = 0.3, d = 0.3) {
  for (let i = 1; i < nx; i++) m.box(mat, w, d, z1 - z0, x0 + (x1 - x0) * i / nx, y - d / 2, (z0 + z1) / 2);
  for (let j = 1; j < nz; j++) m.box(mat, x1 - x0, d * 0.98, w, (x0 + x1) / 2, y - d / 2, z0 + (z1 - z0) * j / nz);
}
