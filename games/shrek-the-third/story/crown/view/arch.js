// Architectural and furnishing pieces drawn into a Geo batcher.
// Wall pieces are authored in a local frame: the wall lies in XY, its face looks toward +Z, base at y = 0.
import { archPts, wallShape, archU, circlePts, shift, starPts } from './geo.js';
import { fbm2 } from '../../../core/math.js';
import { rng } from '../../../core/math.js';
const PI = Math.PI;

// Run fn in the frame of each wall of a room. Sides: n (z0, faces +Z), s, w, e. fn(side, width).
export function walls(G, x0, z0, x1, z1, fn, y = 0) {
  const cx = (x0 + x1) / 2, cz = (z0 + z1) / 2, W = x1 - x0, D = z1 - z0;
  for (const [s, x, z, r, w] of [['n', cx, z0, 0, W], ['s', cx, z1, PI, W], ['w', x0, cz, PI / 2, D], ['e', x1, cz, -PI / 2, D]]) G.at(x, y, z, r, () => fn(s, w));
}
// Local x on a wall for a world coordinate.
export const wallX = (side, v, x0, z0, x1, z1) => (side === 'n' ? v - (x0 + x1) / 2 : side === 's' ? (x0 + x1) / 2 - v : side === 'w' ? (z0 + z1) / 2 - v : v - (z0 + z1) / 2);

// A wall slab whose front face is at z = 0.
export function wall(G, spec, w, h, holes = [], t = 0.4, x = 0, z = 0) { const s = wallShape(w, h, holes); G.extrude(spec, s.pts, t, x, 0, z - t / 2, { holes: s.holes }); }
export function frame(G, spec, x, y, w, h, t = 0.15, d = 0.2, o = {}) { G.extrude(spec, archU(w, h, t, o), d, x, y, o.z ?? d / 2 - 0.05, { b: o.b ?? 0.02 }); }
export function panel(G, spec, x, y, w, h, d = 0.05, o = {}) { G.extrude(spec, archPts(w, h, o), d, x, y, o.z ?? 0); }
// Arched panel with 0..1 UVs for a painted texture.
export function archCard(G, mat, x, y, z, w, h, o = {}) {
  const pts = o.kind === 'circle' ? circlePts(w / 2, 24, 0, h / 2, h / 2) : archPts(w, h, o), uv = o.uv || [0, 0, 1, 1];
  G.use(mat); const U = p => [uv[0] + (p[0] / w + 0.5) * (uv[2] - uv[0]), uv[1] + p[1] / h * (uv[3] - uv[1])];
  const c = [0, h * 0.5], ci = G.v(x, y + c[1], z, 0, 0, 1, ...U(c)), i0 = ci + 1;
  for (const p of pts) G.v(x + p[0], y + p[1], z, 0, 0, 1, ...U(p));
  for (let i = 0; i < pts.length; i++) G.tri(ci, i0 + i, i0 + (i + 1) % pts.length);
}
export function window_(G, x, y, w, h, o = {}) {
  const trim = o.trim || 's#d8ccb0', kind = o.kind || 'round', z = o.z ?? -0.2;
  if (o.glass) archCard(G, o.glass, x, y, z, w, h, { kind, uv: o.uv, rise: o.rise });
  frame(G, trim, x, y, w, h, o.t || 0.18, 0.3, { kind, rise: o.rise, z: 0.02 });
  if (y > 0.05) G.box(trim, x, y - 0.14, 0.08, w + 0.6, 0.14, 0.4);
  if (o.bars !== false) {
    const bar = o.bar || 'w#4a3020', n = o.cols || (w > 1.6 ? 3 : 2), top = h - (kind === 'flat' ? 0 : w * 0.3);
    for (let i = 1; i < n; i++) G.box(bar, x - w / 2 + w * i / n, y, z + 0.04, 0.06, i === n / 2 ? h - 0.05 : top + (kind === 'flat' ? 0 : w * 0.15), 0.06, { b: 0 });
    for (let j = 1; j * 0.8 < top; j++) G.box(bar, x, y + j * 0.8, z + 0.04, w, 0.05, 0.06, { b: 0 });
  }
}
export function door(G, x, w, h, o = {}) {
  const kind = o.kind || 'round', wood = o.wood || 'w#6a4024', trim = o.trim || 's#c8b898';
  frame(G, trim, x, 0, w, h, o.t || 0.25, 0.4, { kind, z: 0.05 });
  if (o.open) return;
  panel(G, wood, x, 0, w, h, 0.1, { kind, z: o.z ?? -0.1 });
  const z = (o.z ?? -0.1) + 0.06, n = Math.round(w / 0.3);
  for (let i = 1; i < n; i++) G.box('f#2a1a10', x - w / 2 + w * i / n, 0.05, z, 0.02, h - w * 0.5 * (kind === 'flat' ? 0 : 1) + (kind === 'flat' ? -0.1 : w * 0.5 * Math.sqrt(Math.max(0, 1 - ((i / n) * 2 - 1) ** 2)) - 0.1), 0.02, { b: 0 });
  for (const yy of [0.5, h * 0.6]) G.box('m#2a2a2e', x, yy, z + 0.01, w * 0.9, 0.1, 0.03, { b: 0 });
  if (w > 1.8) { G.box('f#1a100a', x, 0, z + 0.01, 0.04, h - 0.05, 0.03, { b: 0 }); for (const s of [-1, 1]) G.ball('m#d0a040', x + s * 0.18, 1.15, z + 0.06, 0.07); }
  else G.ball('m#d0a040', x + w * 0.32, 1.1, z + 0.06, 0.06);
}
export function column(G, spec, x, z, r, h, o = {}) {
  const y = o.y || 0, cap = o.cap || spec;
  G.box(cap, x, y, z, r * 2.7, r * 0.6, r * 2.7);
  G.lathe(cap, x, y + r * 0.6, z, [[r * 1.3, 0], [r * 1.3, r * 0.2], [r * 1.1, r * 0.35], [r * 1.15, r * 0.5], [r, r * 0.65]]);
  G.cyl(spec, x, y + r * 1.2, z, r, h - r * 2.6, { r2: r * 0.9, open: true, seg: o.seg });
  if (o.bands) for (const b of o.bands) G.cyl(cap, x, y + b, z, r * 1.12, r * 0.3);
  G.lathe(cap, x, y + h - r * 1.45, z, [[r * 0.9, 0], [r * 1.08, r * 0.1], [r, r * 0.25], [r * 1.35, r * 0.9], [r * 1.35, r]]);
  G.box(cap, x, y + h - r * 0.45, z, r * 2.9, r * 0.45, r * 2.9);
}
export function moulding(G, spec, w, y, d = 0.2, h = 0.2, x = 0) { G.box(spec, x, y, d / 2, w, h, d); G.box(spec, x, y - h * 0.5, d * 0.3, w, h * 0.5, d * 0.6, { b: 0 }); }
// Wainscot panelling along a wall, skipping gaps [[x0,x1]].
export function wainscot(G, spec, trim, w, h = 1.2, gaps = []) {
  const segs = []; let a = -w / 2; for (const [g0, g1] of [...gaps].sort((p, q) => p[0] - q[0])) { if (g0 > a) segs.push([a, g0]); a = Math.max(a, g1); } if (a < w / 2) segs.push([a, w / 2]);
  for (const [s0, s1] of segs) {
    const L = s1 - s0, c = (s0 + s1) / 2; if (L < 0.1) continue;
    G.box(spec, c, 0, 0.03, L, h, 0.06, { b: 0 }); G.box(trim, c, h, 0.06, L, 0.08, 0.12); G.box(trim, c, 0, 0.05, L, 0.16, 0.1, { b: 0 });
    const n = Math.max(1, Math.round(L / 1.1));
    if (G.detail >= 1) for (let i = 0; i < n; i++) G.box(trim, s0 + L * (i + 0.5) / n, 0.3, 0.07, L / n - 0.24, h - 0.46, 0.03, { b: 0.012 });
  }
}
export function balustrade(G, spec, x0, z0, x1, z1, y = 0, h = 1) {
  const L = Math.hypot(x1 - x0, z1 - z0), r = Math.atan2(-(z1 - z0), x1 - x0), n = Math.max(2, Math.round(L / 0.4));
  G.at((x0 + x1) / 2, y, (z0 + z1) / 2, r, () => {
    G.box(spec, 0, 0, 0, L, 0.14, 0.3); G.box(spec, 0, h - 0.12, 0, L + 0.06, 0.12, 0.34);
    for (let i = 0; i < n; i++) { const x = -L / 2 + L * (i + 0.5) / n, k = h - 0.26; if (G.detail < 1) G.box(spec, x, 0.14, 0, 0.12, k, 0.12, { b: 0 }); else G.lathe(spec, x, 0.14, 0, [[0.08, 0], [0.06, k * 0.15], [0.11, k * 0.38], [0.05, k * 0.75], [0.08, k]], { seg: 8 }); }
    for (const s of [-1, 1]) G.box(spec, s * L / 2, 0, 0, 0.36, h + 0.08, 0.36);
  });
}
export function crenels(G, spec, w, y, d = 0.6, z = 0) { const n = Math.floor(w / 1.4); for (let i = 0; i < n; i++) G.box(spec, -w / 2 + w * (i + 0.5) / n, y, z, w / n * 0.55, 0.8, d); }
// Round tower with a spire.
export function tower(G, x, y, z, r, h, o = {}) {
  const st = o.stone || 's#d8ccb4', roof = o.roof || 'h#8a3a3a', trim = o.trim || 's#c0b098';
  G.cyl(st, x, y, z, r * 1.05, h, { r2: r, open: true });
  G.lathe(trim, x, y + h - r * 0.5, z, [[r, 0], [r * 1.18, r * 0.35], [r * 1.18, r * 0.6], [0, r * 0.6]]);
  for (const b of o.bands || [0.45]) G.cyl(trim, x, y + h * b, z, r * 1.08, r * 0.15);
  const sh = o.spire ?? r * 3;
  if (o.dome) G.onion(roof, x, y + h, z, r * 1.15, sh); else if (sh > 0) G.spire(roof, x, y + h, z, r * 1.2, sh);
  if (sh > 0) { G.cyl('m#d8a840', x, y + h + sh * 0.95, z, r * 0.04 + 0.03, r * 0.8 + 0.4, { seg: 6 }); G.ball('m#d8a840', x, y + h + sh + 0.1, z, r * 0.1 + 0.05, undefined, undefined, { seg: 8 }); }
  const nw = o.windows ?? 4;
  for (let i = 0; i < nw; i++) G.at(x, y + h * (o.wy || 0.72), z, (o.ry || 0) + i / nw * PI * 2, () => { panel(G, o.lit ? 'e#ffb860' : 'f#2a2430', 0, 0, r * 0.4, r * 0.8, 0.1, { z: r * 0.99 }); G.box(trim, 0, -0.1, r, r * 0.55, 0.12, 0.3, { b: 0 }); });
}
export function picture(S, G, x, y, w, h, draw, o = {}) {
  const f = o.frame || 'm#c89838', t = o.t || Math.max(0.06, w * 0.08);
  G.box(f, x, y - t, 0.04, w + 2 * t, t, 0.1); G.box(f, x, y + h, 0.04, w + 2 * t, t, 0.1);
  for (const s of [-1, 1]) G.box(f, x + s * (w / 2 + t / 2), y, 0.04, t, h, 0.1);
  S.pic(x, y, 0.05, w, h, draw, { G, px: o.px || 192, seed: o.seed });
}
export function hangBanner(S, G, x, y, w, h, draw, o = {}) {
  const uv = S.tile(128, 128 * h / w, draw, o.seed);
  G.rod('m#c89838', [x - w / 2 - 0.15, y + h, 0.15], [x + w / 2 + 0.15, y + h, 0.15], 0.04);
  G.surf(S.atlasMat, 6, 4, (u, v) => [x + (u - 0.5) * w, y + v * h + (v < 0.01 && o.point !== false ? Math.abs(u - 0.5) * w * 0.6 : 0), 0.15 + Math.sin(u * 12) * 0.03], {});
  // remap the UVs just written
  const U = G.b.u, n = 7 * 5; for (let i = U.length - n * 2; i < U.length; i += 2) { U[i] = uv[0] + U[i] * (uv[2] - uv[0]); U[i + 1] = uv[1] + U[i + 1] * (uv[3] - uv[1]); }
}
export function rugOn(S, G, x, z, w, d, draw, y = 0.012, ry = 0) { const k = 256 / Math.max(w, d), uv = S.tile(w * k, d * k, draw); G.at(x, y, z, ry, () => G.floor(S.atlasMat, -w / 2, -d / 2, w / 2, d / 2, 0, uv)); }

// ---- furnishings (base at origin, front +Z)
export function table(G, w, d, h = 0.8, wood = 'w#7a4a28', o = {}) {
  G.box(wood, 0, h - 0.07, 0, w, 0.07, d);
  G.box(wood, 0, h - 0.18, 0, w - 0.16, 0.11, d - 0.16, { b: 0 });
  for (const i of [-1, 1]) for (const j of [-1, 1]) {
    if (o.turned && G.detail >= 1) G.lathe(wood, i * (w / 2 - 0.12), 0, j * (d / 2 - 0.12), [[0.05, 0], [0.04, h * 0.2], [0.07, h * 0.45], [0.04, h * 0.7], [0.06, h - 0.1]], { seg: 8 });
    else G.box(wood, i * (w / 2 - 0.12), 0, j * (d / 2 - 0.12), 0.09, h - 0.07, 0.09);
  }
  if (o.cloth) { G.box(o.cloth, 0, h - 0.01, 0, w + 0.06, 0.03, d + 0.06, { b: 0.01 }); G.box(o.cloth, 0, h - (o.drop || 0.3), 0, w + 0.08, o.drop || 0.3, d + 0.08, { top: [0.99, 0.99] }); }
}
export function roundTable(G, r, h = 0.78, wood = 'w#7a4a28', o = {}) {
  if (o.cloth) { const drop = o.drop ?? h * 0.6; G.lathe(o.cloth, 0, h - drop, 0, [[r * 1.12, 0], [r * 1.04, drop * 0.7], [r, drop], [r * 0.97, drop + 0.02], [0, drop + 0.02]], { seg: 20 }); }
  else G.lathe(wood, 0, h - 0.06, 0, [[0, 0], [r, 0], [r, 0.06], [0, 0.06]], { seg: 20 });
  G.lathe(wood, 0, 0, 0, [[r * 0.5, 0], [r * 0.45, 0.05], [0.07, 0.15], [0.1, h * 0.4], [0.06, h * 0.7], [0.08, h - 0.05]], { seg: 10 });
}
export function chair(G, wood = 'w#6a4024', seat, o = {}) {
  const h = o.h || 0.46, w = o.w || 0.46;
  G.box(wood, 0, h - 0.05, 0, w, 0.05, w);
  if (seat) G.box(seat, 0, h, 0, w - 0.04, 0.05, w - 0.04, { b: 0.02 });
  for (const i of [-1, 1]) { G.box(wood, i * (w / 2 - 0.03), 0, w / 2 - 0.03, 0.05, h, 0.05, { b: 0 }); G.box(wood, i * (w / 2 - 0.03), 0, -w / 2 + 0.03, 0.05, h + (o.back || 0.55), 0.05, { b: 0 }); }
  G.box(seat || wood, 0, h + 0.18, -w / 2 + 0.03, w - 0.06, (o.back || 0.55) - 0.2, 0.04);
}
export function stool(G, wood = 'w#6a4024', h = 0.5, r = 0.2) { G.cyl(wood, 0, h - 0.06, 0, r, 0.06, { seg: 12, bottom: true }); for (let i = 0; i < 3; i++) { const a = i * 2.094; G.rod(wood, [Math.sin(a) * r * 0.95, 0, Math.cos(a) * r * 0.95], [Math.sin(a) * r * 0.5, h - 0.05, Math.cos(a) * r * 0.5], 0.025, { seg: 5 }); } }
export function sofa(G, w, cloth = 'c#b08070', wood = 'w#5a3420') {
  G.box(wood, 0, 0.12, 0, w, 0.14, 0.9); G.box(cloth, 0, 0.26, 0.03, w - 0.1, 0.2, 0.84, { b: 0.06 });
  G.box(cloth, 0, 0.3, -0.36, w - 0.1, 0.7, 0.2, { b: 0.07 });
  for (const s of [-1, 1]) { G.box(cloth, s * (w / 2 - 0.1), 0.26, 0, 0.2, 0.4, 0.9, { b: 0.07 }); for (const j of [-1, 1]) G.cyl(wood, s * (w / 2 - 0.08), 0, j * 0.38, 0.03, 0.13, { r2: 0.05, seg: 6 }); }
  const n = Math.max(1, Math.round(w / 0.8)); for (let i = 0; i < n; i++) G.box(cloth, -w / 2 + 0.2 + (w - 0.4) * (i + 0.5) / n, 0.44, 0.06, (w - 0.4) / n - 0.03, 0.06, 0.7, { b: 0.025 });
}
export function throne(G, cloth = 'c#a01c2c', gold = 'm#d0a040', o = {}) {
  const w = o.w || 1.1, h = o.h || 2.4;
  G.box(gold, 0, 0, 0, w, 0.42, 0.9); G.box(cloth, 0, 0.42, 0.05, w - 0.2, 0.12, 0.8, { b: 0.04 });
  G.extrude(gold, archPts(w, h, { kind: 'point' }), 0.14, 0, 0, -0.42, { b: 0.03 });
  G.extrude(cloth, archPts(w - 0.24, h - 0.75, { kind: 'point' }), 0.08, 0, 0.55, -0.33, { b: 0.02 });
  for (const s of [-1, 1]) { G.box(gold, s * (w / 2 - 0.06), 0.42, 0, 0.12, 0.3, 0.85); G.ball(gold, s * (w / 2 - 0.06), 0.78, 0.42, 0.09); G.ball(gold, s * w / 2, h - w * 0.8, -0.42, 0.1); }
  G.ball(gold, 0, h + 0.08, -0.42, 0.12);
}
export function shelf(G, w, h, d = 0.45, wood = 'w#5a3820', fill = 'books', seed = 1) {
  const r = rng(seed), n = Math.max(2, Math.round(h / 0.45));
  G.box(wood, 0, 0, -d / 2 + 0.02, w, h, 0.04, { b: 0 });
  for (const s of [-1, 1]) G.box(wood, s * (w / 2 - 0.03), 0, 0, 0.06, h, d);
  G.box(wood, 0, h, 0, w + 0.1, 0.08, d + 0.06);
  const cols = ['#7a2020', '#2a4a6a', '#3a5a2a', '#8a6a2a', '#5a2a5a', '#a05a2a', '#c8b890'];
  for (let i = 0; i < n; i++) {
    const y = 0.08 + i * (h - 0.1) / n, gap = (h - 0.1) / n; G.box(wood, 0, y - 0.04, 0, w - 0.1, 0.04, d - 0.02, { b: 0 });
    let x = -w / 2 + 0.1;
    while (x < w / 2 - 0.2) {
      if (fill === 'books') { const bw = G.detail < 1 ? 0.3 : r.range(0.04, 0.09), bh = gap * r.range(0.6, 0.85); if (r() < 0.06) { x += 0.15; continue; } G.box('f' + r.pick(cols), x + bw / 2, y, 0.02, Math.min(bw, w / 2 - 0.08 - x), bh, d * 0.7, { b: 0 }); x += bw + 0.005; }
      else if (fill === 'bottles') { bottle(G, x + 0.06, y, r.range(-0.05, 0.08), r.pick(['#2a5a2a', '#6a2a1a', '#3a4a6a', '#8a6a20']), r.range(0.8, 1.2)); x += r.range(0.13, 0.2); }
      else { const s = r.range(0.07, 0.12); G.lathe('g' + r.pick(['#b06a40', '#d8d0c0', '#5a7a8a', '#8a9a50']), x + s, y, 0, [[s * 0.6, 0], [s, s], [s * 0.6, s * 1.8], [s * 0.7, s * 2.1], [0, s * 2.1]], { seg: 8 }); x += s * 2.4; }
    }
  }
}
export function bottle(G, x, y, z, col = '#2a5a2a', s = 1) { G.lathe('g' + col, x, y, z, [[0.045 * s, 0], [0.045 * s, 0.18 * s], [0.016 * s, 0.25 * s], [0.016 * s, 0.32 * s], [0, 0.32 * s]], { seg: 7 }); }
export function mug(G, x, y, z, col = 'w#8a5a30') { G.cyl(col, x, y, z, 0.055, 0.14, { seg: 8 }); G.cyl('f#f0e8d0', x, y + 0.14, z, 0.05, 0.02, { seg: 8 }); G.box(col, x + 0.07, y + 0.03, z, 0.03, 0.08, 0.02, { b: 0 }); }
export function candle(G, x, y, z, h = 0.2, S) { G.cyl('v#f0e4c8', x, y, z, 0.025, h, { seg: 6 }); G.ball('E#ffb040', x, y + h + 0.035, z, 0.016, 0.035, 0.016, { seg: 6 }); if (S) S.glow(G.w(x, y + h + 0.04, z), 0.5, '#ffa040', 0.35); }
export function candelabra(G, S, x, y, z, h = 1.6) {
  G.lathe('m#c89838', x, y, z, [[0.22, 0], [0.18, 0.06], [0.04, 0.2], [0.06, h * 0.5], [0.03, h * 0.6], [0.03, h], [0.08, h + 0.03]], { seg: 8 });
  candle(G, x, y + h + 0.03, z, 0.22, S);
  for (let i = 0; i < 4; i++) { const a = i * PI / 2 + 0.78, cx = x + Math.sin(a) * 0.28, cz = z + Math.cos(a) * 0.28; G.tube('m#c89838', [[x, y + h - 0.25, z], [(x + cx) / 2, y + h - 0.3, (z + cz) / 2], [cx, y + h - 0.1, cz]], 0.015, { seg: 4, steps: 5 }); candle(G, cx, y + h - 0.1, cz, 0.18); }
}
export function chandelier(G, S, x, y, z, r = 1.2, drop = 2, metal = 'm#c89838') {
  G.cyl(metal, x, y, z, 0.03, drop, { seg: 6 });
  G.lathe(metal, x, y - 0.6, z, [[0, 0], [0.12, 0.2], [0.06, 0.4], [0.14, 0.6], [0.04, 0.9]], { seg: 10 });
  for (const [rr, yy, n] of [[r, y, 12], [r * 0.6, y + 0.6, 8]]) {
    G.ring(metal, x, yy, z, rr, 0.04, { seg: 24 });
    for (let i = 0; i < n; i++) { const a = i / n * PI * 2, cx = x + Math.sin(a) * rr, cz = z + Math.cos(a) * rr; candle(G, cx, yy + 0.03, cz, 0.2); if (i % 3 === 0) G.rod(metal, [x, yy - 0.1, z], [cx, yy, cz], 0.02, { seg: 4 }); if (G.detail >= 2) G.ball('g#e8f0ff', cx, yy - 0.16, cz, 0.03, 0.07, 0.03, { seg: 6 }); }
  }
  S?.glow([x, y + 0.4, z], r * 4, '#ffb060', 0.3);
}
export function sconce(G, S, x, y) { G.box('m#3a3430', x, y - 0.15, 0.02, 0.14, 0.3, 0.04); G.rod('m#3a3430', [x, y - 0.05, 0], [x, y, 0.25], 0.02, { seg: 5 }); G.cyl('m#3a3430', x, y - 0.05, 0.25, 0.03, 0.15, { r2: 0.08, seg: 8 }); G.ball('E#ff9a30', x, y + 0.22, 0.25, 0.07, 0.15, 0.07, { seg: 8 }); S?.glow(G.w(x, y + 0.25, 0.3), 1.6, '#ff9030', 0.4); }
export function barrel(G, x, y, z, s = 1, wood = 'w#7a5030') {
  G.lathe(wood, x, y, z, [[0.28 * s, 0], [0.35 * s, 0.3 * s], [0.36 * s, 0.5 * s], [0.35 * s, 0.7 * s], [0.28 * s, s], [0, s * 0.97]], { seg: 14 });
  for (const k of [0.18, 0.78]) G.cyl('m#3a3a3e', x, y + k * s, z, 0.345 * s, 0.05 * s, { r2: (k < 0.5 ? 0.355 : 0.335) * s, seg: 14, open: true });
}
export function crate(G, x, y, z, s = 1, ry = 0, wood = 'w#9a7040') {
  G.at(x, y, z, ry, () => { G.box(wood, 0, 0, 0, s * 0.94, s, s * 0.94); const e = 'w#7a5430'; for (const i of [-1, 1]) for (const j of [-1, 1]) G.box(e, i * s * 0.45, 0, j * s * 0.45, s * 0.1, s, s * 0.1, { b: 0 }); for (const k of [0, 0.9]) { G.box(e, 0, k * s, 0, s, s * 0.1, s, { b: 0 }); } });
}
export function vase(G, x, y, z, s = 1, col = 'g#e8e4f0', flowers) {
  G.lathe(col, x, y, z, [[0.12 * s, 0], [0.1 * s, 0.05 * s], [0.24 * s, 0.3 * s], [0.2 * s, 0.5 * s], [0.1 * s, 0.65 * s], [0.15 * s, 0.75 * s], [0.1 * s, 0.74 * s]], { seg: 14 });
  if (flowers) bouquet(G, x, y + 0.75 * s, z, 0.35 * s, flowers);
}
export function bouquet(G, x, y, z, r = 0.35, cols = ['#e85a7a', '#f4f0f0', '#f0a0b8', '#f0c040'], seed = 2) {
  const R = rng(seed + Math.round(x * 7 + z * 13));
  G.ball('l#4a7a30', x, y + r * 0.3, z, r, r * 0.7, r, { seg: 10, lump: 0.15, seed });
  const n = G.detail < 1 ? 5 : 14;
  for (let i = 0; i < n; i++) { const a = R() * 6.283, e = R() * 1.4; G.ball('k' + R.pick(cols), x + Math.cos(a) * Math.cos(e) * r * 0.95, y + r * 0.3 + Math.sin(e) * r * 0.7, z + Math.sin(a) * Math.cos(e) * r * 0.95, r * 0.24, r * 0.18, r * 0.24, { seg: 6 }); }
}
export function planter(G, x, y, z, s = 1, cols) { G.lathe('s#d8ccb4', x, y, z, [[0.25 * s, 0], [0.15 * s, 0.2 * s], [0.4 * s, 0.5 * s], [0.45 * s, 0.7 * s], [0, 0.68 * s]], { seg: 12 }); bouquet(G, x, y + 0.65 * s, z, 0.5 * s, cols); }
export function bunting(G, a, b, sag = 0.6, cols = ['#c83030', '#f0c040', '#3060b0', '#f0f0f0'], n) {
  const L = Math.hypot(b[0] - a[0], b[2] - a[2]); n ||= Math.max(3, Math.round(L / 0.6));
  const P = u => [a[0] + (b[0] - a[0]) * u, a[1] + (b[1] - a[1]) * u - sag * 4 * u * (1 - u), a[2] + (b[2] - a[2]) * u];
  G.tube('f#e8e0d0', [0, 0.25, 0.5, 0.75, 1].map(P), 0.012, { seg: 3, steps: 8 });
  for (let i = 0; i < n; i++) { const p = P((i + 0.1) / n), q = P((i + 0.9) / n), m = P((i + 0.5) / n); m[1] -= 0.45; const c = 'c' + cols[i % cols.length]; G.face(c, [p, m, q]); G.face(c, [q, m, p]); }
}
export function garland(G, a, b, sag = 0.5, cols = ['#e85a7a', '#f4e8f0', '#c86ad0']) {
  const L = Math.hypot(b[0] - a[0], b[1] - a[1], b[2] - a[2]), n = Math.max(4, Math.round(L / (G.detail < 1 ? 0.6 : 0.28)));
  for (let i = 0; i <= n; i++) { const u = i / n, p = [a[0] + (b[0] - a[0]) * u, a[1] + (b[1] - a[1]) * u - sag * 4 * u * (1 - u), a[2] + (b[2] - a[2]) * u]; G.ball(i % 2 ? 'l#4a7a34' : 'k' + cols[(i >> 1) % cols.length], p[0], p[1], p[2], 0.16, 0.14, 0.16, { seg: 6 }); }
}
export function fireplace(G, S, w = 3, h = 2.2, stone = 's#c8b8a0', o = {}) {
  const ow = w * 0.6, oh = h * 0.62;
  wall(G, stone, w, h, [{ x: 0, w: ow, h: oh, kind: o.kind || 'round' }], 0.8, 0, 0.8);
  G.box('f#1a1210', 0, 0, 0.05, ow + 0.1, oh + 0.1, 0.1, { b: 0 });
  G.box(o.mantel || stone, 0, h, 0.48, w + 0.4, 0.18, 1.05); G.box(stone, 0, 0, 1.0, w + 0.4, 0.08, 0.6);
  if (o.breast) G.box(o.breastMat || stone, 0, h + 0.18, 0.3, w * 0.8, o.breast, 0.6);
  for (let i = 0; i < 3; i++) G.rod('w#3a2414', [-0.45, 0.15 + (i === 2 ? 0.14 : 0), 0.3 + (i % 2) * 0.2 - (i === 2 ? -0.1 : 0)], [0.45, 0.15 + (i === 2 ? 0.14 : 0), 0.35 + (i % 2) * 0.15], 0.09);
  if (o.lit !== false) { G.box('e#ff5010', 0, 0.02, 0.42, 0.9, 0.06, 0.4, { b: 0 }); for (let i = 0; i < 5; i++) G.cone('E#ff8a20', (i - 2) * 0.16, 0.2, 0.42 + (i % 2) * 0.08, 0.1, 0.3 + (i % 3) * 0.12, { seg: 6 }); S?.glow(G.w(0, 0.6, 0.9), 3.5, '#ff7020', 0.45); }
}
export function cake(G, x, y, z, s = 1, icing = 'k#f8e8f0', band = 'k#e87aa0') {
  let yy = y; [[0.3, 0.2], [0.22, 0.18], [0.14, 0.16]].forEach(([r, h]) => { G.cyl(icing, x, yy, z, r * s, h * s, { seg: 16 }); G.cyl(band, x, yy, z, r * s * 1.02, h * s * 0.25, { seg: 16, open: true }); for (let i = 0; i < 10; i++) { const a = i * 0.628; G.ball('k#d02040', x + Math.sin(a) * r * s * 0.85, yy + h * s, z + Math.cos(a) * r * s * 0.85, 0.025 * s, undefined, undefined, { seg: 5 }); } yy += h * s; });
}
export function food(G, x, y, z, w, d, seed = 4) {
  const r = rng(seed), n = Math.round(w * d * 5);
  for (let i = 0; i < n; i++) {
    const px = x + r.range(-w / 2 + 0.15, w / 2 - 0.15), pz = z + r.range(-d / 2 + 0.12, d / 2 - 0.12), k = r.int(0, 5);
    G.cyl('g#f4f0e8', px, y, pz, 0.14, 0.015, { seg: 10 });
    if (k === 0) G.ball('k#a85a20', px, y + 0.09, pz, 0.13, 0.09, 0.1, { seg: 8 });
    else if (k === 1) for (let j = 0; j < 4; j++) G.ball('k' + r.pick(['#c82020', '#80b030', '#f0a020', '#6a2a7a']), px + r.range(-0.06, 0.06), y + 0.06 + (j === 3 ? 0.06 : 0), pz + r.range(-0.06, 0.06), 0.05, undefined, undefined, { seg: 6 });
    else if (k === 2) { G.cyl('k#d8a050', px, y + 0.01, pz, 0.12, 0.05, { r2: 0.13, seg: 10 }); G.cyl('k#a02040', px, y + 0.06, pz, 0.1, 0.01, { seg: 10 }); }
    else if (k === 3) G.ball('k#c89048', px, y + 0.06, pz, 0.14, 0.06, 0.07, { seg: 8 });
    else if (k === 4) { G.cyl('k#c08050', px, y + 0.01, pz, 0.05, 0.07, { r2: 0.07, seg: 8 }); G.ball('k#f0a0c0', px, y + 0.1, pz, 0.07, 0.05, 0.07, { seg: 8 }); }
    else G.lathe('m#d8b050', px, y + 0.01, pz, [[0.04, 0], [0.01, 0.03], [0.01, 0.1], [0.05, 0.14], [0.05, 0.2]], { seg: 8 });
  }
}
export function gift(G, x, y, z, s, col = '#e88aa8', rib = '#f8f0f0', ry = 0, h = s) {
  G.at(x, y, z, ry, () => { G.box('c' + col, 0, 0, 0, s, h, s); G.box('c' + rib, 0, -0.002, 0, s * 0.18, h + 0.01, s + 0.012, { b: 0 }); G.box('c' + rib, 0, -0.002, 0, s + 0.012, h + 0.012, s * 0.18, { b: 0 }); for (const d of [-1, 1]) G.ball('c' + rib, d * s * 0.14, h + s * 0.08, 0, s * 0.15, s * 0.1, s * 0.07, { seg: 8 }); });
}
// ---- nature
export function tree(G, x, y, z, h = 7, o = {}) {
  const r = rng(o.seed || Math.round(x * 31 + z * 17) + 99), leaf = o.leaf || 'l#5a8a34', bark = o.bark || 'w#5a4030', R = o.r || h * 0.36;
  G.tube(bark, [[x, y - 0.5, z], [x + r.range(-0.2, 0.2), y + h * 0.3, z], [x + r.range(-0.3, 0.3), y + h * 0.6, z + r.range(-0.3, 0.3)]], u => h * 0.045 * (1.3 - u * 0.7), { seg: 7, steps: 4 });
  const n = G.detail < 1 ? 3 : 6;
  for (let i = 0; i < n; i++) { const a = i / n * 6.283 + r(), d = i ? R * 0.55 : 0, s = R * (i ? r.range(0.5, 0.7) : 0.8); G.ball(i % 3 === 2 && o.leaf2 ? o.leaf2 : leaf, x + Math.cos(a) * d, y + h * 0.68 + (i ? r.range(-0.3, 0.3) * R : R * 0.25), z + Math.sin(a) * d, s, s * 0.85, s, { seg: G.detail < 1 ? 7 : 12, lump: 0.14, seed: i + x, shade: true }); }
}
export function cypress(G, x, y, z, h = 8, leaf = 'l#3a5a30') { G.cyl('w#4a3424', x, y, z, 0.2, 1, { seg: 6 }); G.lathe(leaf, x, y + 0.6, z, [[0.3, 0], [h * 0.11, h * 0.15], [h * 0.12, h * 0.35], [h * 0.08, h * 0.65], [0, h]], { seg: 10 }); }
export function pine(G, x, y, z, h = 10, leaf = 'l#2f5a34') { G.cyl('w#4a3424', x, y - 0.5, z, h * 0.03, h * 0.4, { seg: 5, open: true }); for (let i = 0; i < 3; i++) G.lathe(leaf, x, y + h * (0.2 + i * 0.22), z, [[h * (0.24 - i * 0.055), 0], [0, h * 0.4]], { seg: 7 }); }
export function palm(G, x, y, z, h = 9, seed = 1) {
  const r = rng(seed), lx = r.range(-0.8, 0.8), lz = r.range(-0.8, 0.8), top = [x + lx, y + h, z + lz];
  G.tube('w#8a7058', [[x, y, z], [x + lx * 0.2, y + h * 0.5, z + lz * 0.2], top], u => 0.28 - u * 0.1, { seg: 7, steps: 6 });
  G.ball('w#6a5440', top[0], top[1], top[2], 0.4, 0.5, 0.4, { seg: 8 });
  const n = G.detail < 1 ? 6 : 10;
  for (let i = 0; i < n; i++) {
    const a = i / n * 6.283 + r() * 0.4, L = r.range(2.6, 3.6), up = r.range(0.3, 1.2), c = Math.cos(a), s = Math.sin(a);
    const f = (u, v) => { const d = v * L, wd = Math.sin(Math.PI * Math.min(1, v * 1.05 + 0.03)) * 0.45 * (u - 0.5) * 2; return [top[0] + c * d - s * wd, top[1] + up * Math.sin(v * 2.2) - v * v * 1.6 - Math.abs(wd) * 0.4, top[2] + s * d + c * wd]; };
    G.surf('l#5a8a3a', 2, 6, f); G.surf('l#4a7a30', 2, 6, f, { flip: true });
  }
}
export function bush(G, x, y, z, r = 0.8, leaf = 'l#4a7a34') { G.ball(leaf, x, y + r * 0.55, z, r, r * 0.75, r, { seg: 10, lump: 0.15, seed: x + z, shade: true }); G.ball(leaf, x + r * 0.6, y + r * 0.4, z + r * 0.3, r * 0.65, r * 0.55, r * 0.65, { seg: 8, lump: 0.15, seed: z, shade: true }); }
export function rock(G, x, y, z, r, spec = 'r#8a8078', sy = 0.7) { G.ball(spec, x, y + r * sy * 0.4, z, r, r * sy, r * 0.85, { seg: 10, lump: 0.22, seed: x * 1.3 + z, shade: true }); }
export function lamppost(G, S, x, y, z, lit) {
  G.lathe('m#2a2c30', x, y, z, [[0.18, 0], [0.14, 0.4], [0.07, 0.6], [0.05, 3.3], [0.12, 3.4]], { seg: 8 });
  G.cyl(lit ? 'E#ffc070' : 'g#d8d0b8', x, y + 3.4, z, 0.14, 0.45, { r2: 0.22, seg: 6, flat: true }); G.cone('m#2a2c30', x, y + 3.85, z, 0.3, 0.3, { seg: 6, flat: true });
  if (lit) S?.glow([x, y + 3.6, z], 3, '#ffb050', 0.45);
}
// A distant fairy-tale castle silhouette.
export function farCastle(G, x, y, z, s = 1, o = {}) {
  const st = o.stone || 'p#e4dccb', rf = o.roof || 'h#a04a48', lit = o.lit;
  G.at(x, y, z, o.ry || 0, () => {
    G.box(st, 0, 0, 0, 40, 18, 16, { b: 0 }); G.box(st, 0, 0, -4, 18, 34, 14, { b: 0 }); G.hip(rf, 0, 34, -4, 19, 10, 15);
    G.box(st, 0, 0, 8, 12, 24, 6, { b: 0 });
    const T = [[-20, 6, 4, 30], [20, 6, 4, 30], [-10, -6, 3.5, 44], [10, -6, 3.5, 46], [0, -4, 4, 56], [-7, 10, 2.5, 30], [7, 10, 2.5, 30], [-30, 0, 3, 22], [30, 0, 3, 22], [4, 4, 2, 50]];
    for (const [tx, tz, r, h] of T) { G.cyl(st, tx, 0, tz, r, h, { seg: 10, open: true }); G.cyl(st, tx, h - 1, tz, r * 1.15, 1.5, { seg: 10 }); G.spire(rf, tx, h + 0.5, tz, r * 1.2, r * 3.6, { seg: 10 }); if (lit) G.box('e#ffc060', tx, h * 0.75, tz + r, r * 0.4, r * 0.8, 0.3, { b: 0 }); }
    G.box(st, 0, 0, 0, 62, 10, 8, { b: 0 });
    for (let i = -4; i <= 4; i++) G.box(lit ? 'e#ffb050' : 'f#4a4450', i * 4, 11, 8.05, 1.4, 3.5, 0.2, { b: 0 });
  }, s);
}
export { archPts, circlePts, shift, starPts, wallShape };
// A rugged cliff face along a path of [x,z] points, rising from y0 to height h(u). The face looks to the left of travel... see `out`.
// A weathered rock face along a polyline. Returns f(u, v) -> point on the face; f.cap draws a grassy top.
export function cliff(G, spec, pts, y0, h, o = {}) {
  const n = o.n || pts.length * 8, m = o.m || 10, lean = o.lean ?? 0.35, amp = o.amp ?? 3, sd = o.seed || 1, out = o.out || 1;
  const P = u => { const f = Math.min(pts.length - 1.0001, u * (pts.length - 1)), i = Math.floor(f), t = f - i; return [pts[i][0] + (pts[i + 1][0] - pts[i][0]) * t, pts[i][1] + (pts[i + 1][1] - pts[i][1]) * t]; };
  const H = typeof h === 'function' ? h : u => h * (0.85 + 0.15 * Math.sin(u * 9 + sd));
  // Buttresses run taller than wide; ledges step back in strata.
  const nz = (x, y) => fbm2(x * 0.07, y * 0.035, 3, sd) * 2.2 + fbm2(x * 0.25, y * 0.2, 2, sd + 7) * 0.7;
  const ledge = (x, y) => { const t = (y + fbm2(x * 0.05, 3, 2, sd + 3) * 8) / 9, f = t - Math.floor(t); return (Math.floor(t) + f * f * f) * 0.35 - t * 0.3; };
  let len = 0; for (let i = 1; i < pts.length; i++) len += Math.hypot(pts[i][0] - pts[i][0], pts[i][1] - pts[i - 1][1]);
  const frame = u => { const a = P(Math.max(0, u - 0.02)), b = P(Math.min(1, u + 0.02)), p = P(u), dx = b[0] - a[0], dz = b[1] - a[1], l = Math.hypot(dx, dz) || 1; return [p[0], p[1], -dz / l * out, dx / l * out]; };
  const top = u => H(u) * (1 + fbm2(u * len * 0.06, 11, 3, sd + 5) * 0.22);
  const f = (u, v) => {
    const [px, pz, nx, nzz] = frame(u), hh = top(u), x = u * len, y = v * hh;
    const back = v * hh * lean - nz(x, y) * amp * (0.3 + v) + ledge(x, y) * amp * 0.4 + (v > 0.85 ? (v - 0.85) * 40 : 0);
    return [px - nx * back, y0 + y, pz - nzz * back];
  };
  const N = G.detail < 1 ? n >> 1 : n, M = G.detail < 1 ? 6 : m;
  G.surf(spec, N, M, f, { su: len, sv: 40, flip: out < 0, k: (u, v) => 0.62 + 0.4 * v + 0.18 * nz(u * len, v * 40) });
  f.cap = (mat, depth = 40) => G.surf(mat, N, 4, (u, v) => { const q = f(u, 0.97 + Math.min(0.03, v * 0.2)), [, , nx, nzz] = frame(u), d = v * depth; return [q[0] - nx * d, q[1] + 0.3 + v * 4, q[2] - nzz * d]; }, { su: len, sv: depth, flip: out < 0 });
  return f;
}
