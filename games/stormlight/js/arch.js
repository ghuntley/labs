// Architectural trim built at load: mouldings, framed panels, seamed slabs, window joinery and roofline detail.
import * as THREE from './three.js';

const shade = (c, k) => new THREE.Color(c).multiplyScalar(k);

/** A run along one wall of a room. side: 0 west, 1 east, 2 south, 3 north. Returns a placer in (along, out, up) terms. */
export function wallRun(B, room, side) {
  const { X, Z } = room, sx = side === 0 ? -1 : side === 1 ? 1 : 0, sz = side === 2 ? 1 : side === 3 ? -1 : 0, len = sx ? Z : X;
  const at = (a, o) => (sx ? [sx * (X - o), a] : [a, sz * (Z - o)]);
  return {
    len, at, nx: -sx, nz: -sz, ry: sx ? -sx * Math.PI / 2 : sz > 0 ? Math.PI : 0,
    /** Box `w` wide along the wall, `h` tall, standing `d` out from it. */
    box(mat, a, y, w, h, d, col, o = 0, opt) { const [x, z] = at(a, o + d / 2); B.box(mat, sx ? d : w, h, sx ? w : d, x, y, z, col, 0, opt); },
  };
}
const sides = room => (room.open ? [0, 1, 2] : [0, 1, 2, 3]);

/** Stepped skirting and cornice with dentils. */
export function mouldings(B, room, mat, col, { fine = true, base = 0.5 } = {}) {
  for (const s of sides(room)) {
    const W = wallRun(B, room, s), L = W.len * 2, h = room.h;
    W.box(mat, 0, 0, L, base * 0.7, 0.16, shade(col, 0.8)); W.box(mat, 0, base * 0.7, L, base * 0.18, 0.11, shade(col, 0.9)); W.box(mat, 0, base * 0.88, L, base * 0.12, 0.06, shade(col, 0.95));
    W.box(mat, 0, h - 0.5, L, 0.1, 0.1, shade(col, 0.95)); W.box(mat, 0, h - 0.4, L, 0.16, 0.18, shade(col, 0.9)); W.box(mat, 0, h - 0.24, L, 0.24, 0.34, shade(col, 1));
    if (fine) for (let a = -W.len + 0.3; a < W.len - 0.2; a += 0.6) W.box(mat, a, h - 0.4, 0.2, 0.14, 0.08, shade(col, 1.05), 0.18, { bevel: 0 });
  }
}

/** Framed wainscot: stiles and rails around raised panels, with a shadow gap between. */
export function wainscot(B, room, mat, col, { h = 1.2, pitch = 1.3, only, trim } = {}) {
  for (const s of only || sides(room)) {
    const W = wallRun(B, room, s), n = Math.max(1, Math.round((W.len * 2) / pitch)), p = (W.len * 2) / n, L = W.len * 2;
    W.box(mat, 0, 0, L, h, 0.04, shade(col, 0.55), 0, { shell: true });
    W.box(mat, 0, 0, L, 0.22, 0.1, shade(col, 0.85)); W.box(mat, 0, h - 0.14, L, 0.14, 0.09, col); W.box(trim || mat, 0, h, L, 0.06, 0.14, shade(col, 1.1));
    for (let i = 0; i <= n; i++) W.box(mat, -W.len + i * p, 0.22, 0.12, h - 0.36, 0.09, col);
    for (let i = 0; i < n; i++) { const a = -W.len + (i + 0.5) * p; W.box(mat, a, 0.3, p - 0.28, h - 0.52, 0.035, shade(col, 1.08), 0.04, { bevel: 0.015 }); }
  }
}

/** Tall framed bays on a wall between heights y0 and y1. */
export function bays(B, room, side, mat, col, y0, y1, pitch, { skip, inset } = {}) {
  const W = wallRun(B, room, side), n = Math.max(1, Math.round((W.len * 2) / pitch)), p = (W.len * 2) / n;
  for (let i = 0; i < n; i++) {
    const a = -W.len + (i + 0.5) * p; if (skip?.(a, side)) continue; const w = p - 0.7, t = 0.12;
    W.box(mat, a, y0, w, t, 0.08, col); W.box(mat, a, y1 - t, w, t, 0.08, col);
    for (const k of [-1, 1]) W.box(mat, a + k * (w / 2 - t / 2), y0 + t, t, y1 - y0 - 2 * t, 0.08, col);
    if (inset) W.box(inset[0], a, y0 + 0.3, w - 0.6, y1 - y0 - 0.6, 0.03, inset[1], 0, { bevel: 0.012 });
  }
}

/** Pilaster with plinth, fluted shaft and capital. */
export function pilaster(B, room, side, a, mat, col, { w = 1, d = 0.5, h = room.h, cap = mat } = {}) {
  const W = wallRun(B, room, side);
  W.box(mat, a, 0, w + 0.3, 0.5, d + 0.15, shade(col, 0.85)); W.box(mat, a, 0.5, w + 0.14, 0.15, d + 0.07, col);
  W.box(mat, a, 0.65, w, h - 1.45, d - 0.06, shade(col, 0.8));
  const n = Math.max(2, Math.round(w / 0.25));
  for (let i = 0; i < n; i++) W.box(mat, a - w / 2 + (i + 0.5) * (w / n), 0.65, w / n - 0.04, h - 1.45, 0.06, col, d - 0.06, { bevel: 0.015 });
  W.box(cap, a, h - 0.8, w + 0.12, 0.14, d + 0.06, col); W.box(cap, a, h - 0.66, w + 0.26, 0.2, d + 0.13, col); W.box(mat, a, h - 0.46, w + 0.4, 0.46, d + 0.2, col);
}

/** Floor laid as separate slabs with open seams over a dark bed. */
export function slabs(B, mat, x0, z0, x1, z1, size, col, R, { y = 0, gap = 0.025, vary = 0.08 } = {}) {
  const nx = Math.max(1, Math.round((x1 - x0) / size)), nz = Math.max(1, Math.round((z1 - z0) / size)), w = (x1 - x0) / nx, d = (z1 - z0) / nz;
  B.box('plain', x1 - x0, 0.004, z1 - z0, (x0 + x1) / 2, y, (z0 + z1) / 2, '#15110e', 0, { shell: true });
  for (let i = 0; i < nx; i++) for (let j = 0; j < nz; j++) B.box(mat, w - gap, 0.02, d - gap, x0 + (i + 0.5) * w, y, z0 + (j + 0.5) * d, shade(col, 1 + R.range(-vary, vary)), 0, { bevel: 0.008 });
}

/** Ceiling beam on stepped corbels. */
export function beam(B, room, z, col, t = 0.38) {
  const { X, h } = room; B.box('wood', X * 2, t, t, 0, h - t, z, col);
  for (const s of [-1, 1]) { B.box('wood', 0.9, 0.22, t * 0.8, s * (X - 0.45), h - t - 0.22, z, shade(col, 0.85)); B.box('wood', 0.5, 0.22, t * 0.7, s * (X - 0.25), h - t - 0.44, z, shade(col, 0.8)); B.box('wood', 0.25, 0.3, t * 0.6, s * (X - 0.125), h - t - 0.74, z, shade(col, 0.75)); }
}

/** A window set into a side wall: deep jambs, sill, lintel with keystone, mullions and transoms. */
export function windowBay(B, room, side, a, y, w, h, color, o = {}) {
  (B.openings ||= []).push({ side, a, y, w, h, color, nv: Math.max(1, Math.round(w / 0.8)), nh: Math.max(1, Math.round(h / 1.1)) });
  if (room.inner) return room.inner.bay(side, a, y, w, h, color, o);
  const { mat = 'stone', col = '#d0c8b8', bars = 'iron', arch = false } = o;
  const W = wallRun(B, room, side), g = new THREE.Color(color);
  for (let i = 0; i < 4; i++) W.box(B.pane || 'glow', a, y + (i * h) / 4, w, h / 4, 0.03, g.clone().multiplyScalar(0.36 + i * 0.05));
  for (const k of [-1, 1]) { W.box(mat, a + k * (w / 2 + 0.12), y, 0.24, h, 0.3, col); W.box(mat, a + k * (w / 2 + 0.3), y, 0.1, h, 0.16, shade(col, 0.9)); }
  W.box(mat, a, y - 0.16, w + 0.8, 0.16, 0.42, col); W.box(mat, a, y - 0.34, w + 0.4, 0.18, 0.2, shade(col, 0.85));
  W.box(mat, a, y + h, w + 0.8, 0.24, 0.36, col); W.box(mat, a, y + h + 0.24, w + 1.0, 0.1, 0.44, shade(col, 1.05)); W.box(mat, a, y + h - 0.06, 0.3, 0.46, 0.48, shade(col, 1.1));
  if (arch) for (let i = 0; i < 4; i++) W.box(mat, a, y + h + 0.34 + i * 0.16, (w + 0.6) * (1 - i * 0.24), 0.16, 0.24 - i * 0.03, shade(col, 0.95));
  const nv = Math.max(1, Math.round(w / 0.8)), nh = Math.max(1, Math.round(h / 1.1));
  for (let i = 1; i <= nv; i++) W.box(bars, a - w / 2 + (i * w) / (nv + 1), y, 0.06, h, 0.08, '#ffffff', 0.03, { bevel: 0.01 });
  for (let i = 1; i < nh + 1; i++) W.box(bars, a, y + (i * h) / (nh + 1), w, 0.05, 0.07, '#ffffff', 0.03, { bevel: 0.01 });
}

/** Alternating corner stones. */
export function quoins(B, x, z, h, mat, col, ry = 0, s = 0.5) {
  for (let i = 0, y = 0; y < h - 0.2; i++, y += 0.5) B.box(mat, i % 2 ? s : s * 1.5, 0.46, i % 2 ? s * 1.5 : s, x, y, z, shade(col, 0.9 + (i % 3) * 0.06), ry, { bevel: 0.03 });
}

/** Roofline and facade detail for a placed house: parapet merlons, finials, string courses, shutters and awnings. */
const HOUSE = { house: [6, 6, 3.6], house2: [7, 7, 6.6], house3: [8, 8, 6.6, true], house4: [5, 5, 9.5] };
export function houseDetail(B, name, x, y, z, ry, s, R, tint) {
  const H = HOUSE[name]; if (!H) return; const [w, d, h, dome] = H, c = Math.cos(ry), sn = Math.sin(ry);
  const P = (lx, lz) => [x + (lx * c + lz * sn) * s, z + (-lx * sn + lz * c) * s];
  const bx = (mat, bw, bh, bd, lx, ly, lz, col, bev) => { const [px, pz] = P(lx, lz); B.box(mat, bw * s, bh * s, bd * s, px, y + ly * s, pz, col, ry, bev ? { bevel: Math.max(0, bev) * s } : {}); };
  const stone = '#c8c0b0', fz = d / 2;
  // string course at each storey and quoins up the corners
  for (let f = 1; f < Math.floor(h / 3); f++) bx('stone', w + 0.16, 0.18, 0.3, 0, f * 3 + 0.55, fz + 0.05, stone);
  for (const k of [-1, 1]) for (let i = 0, yy = 0.5; yy < h - 0.4; i++, yy += 0.7) bx('stone', i % 2 ? 0.35 : 0.6, 0.64, 0.16, k * (w / 2 - (i % 2 ? 0.17 : 0.3)), yy, fz + 0.04, i % 2 ? '#b8b0a0' : stone, -1);
  // parapet
  if (!dome) {
    const n = Math.floor(w / 1.1);
    for (let i = 0; i < n; i++) bx('stone', 0.6, 0.5 + (i % 2) * 0.15, 0.4, -w / 2 + (i + 0.5) * (w / n), h + 0.15, fz, stone, 0.04);
    for (const k of [-1, 1]) { const [px, pz] = P(k * w / 2, fz); finial(B, px, y + (h + 0.15) * s, pz, s); }
  } else { const [px, pz] = P(0, d * 0.15); finial(B, px, y + (h + 0.6 + w * 0.32 + 1.1) * s, pz, s * 1.3); }
  // shutters beside the windows
  const wood = R.pick(['#7a5a40', '#5a6a58', '#6a4a48']);
  for (let fl = 0; fl < Math.floor(h / 3); fl++) for (let i = 0; i < Math.floor(w / 2.2); i++) {
    const wx = -w / 2 + 1.2 + i * 2.2; if (fl === 0 && Math.abs(wx + w * 0.2) < 1.2) continue;
    if (R() < 0.6) for (const k of [-1, 1]) bx('wood', 0.36, 1.2, 0.06, wx + k * 0.62, 1.1 + fl * 3, fz + 0.06, wood, -1);
    if (fl > 0 && R() < 0.25) { // balcony
      bx('stone', 1.8, 0.14, 0.9, wx, fl * 3 + 0.75, fz + 0.45, stone);
      bx('iron', 1.8, 0.05, 0.05, wx, fl * 3 + 1.75, fz + 0.87, '#ffffff');
      for (let b = 0; b < 7; b++) bx('iron', 0.03, 0.86, 0.03, wx - 0.85 + b * 0.283, fl * 3 + 0.89, fz + 0.87, '#ffffff');
      for (const k of [-1, 1]) bx('stone', 0.16, 0.3, 0.6, wx + k * 0.6, fl * 3 + 0.45, fz + 0.3, '#a8a090');
    }
  }
  // awning over the door
  if (R() < 0.6) {
    const g = new THREE.PlaneGeometry(2.2 * s, 1.3 * s, 4, 2); g.rotateX(-Math.PI / 2 + 0.35); g.translate(-w * 0.2 * s, 2.75 * s, (fz + 0.6) * s); g.rotateY(ry); g.translate(x, y, z); B.geo('cloth', g, tint || '#8a3a2a');
    for (const k of [-1, 1]) bx('wood', 0.05, 0.05, 1.2, -w * 0.2 + k * 1.05, 2.5, fz + 0.6, '#806048');
  }
  // doorstep
  bx('stone', 1.8, 0.15, 0.6, -w * 0.2, 0, fz + 0.3, '#a8a090');
}
export function finial(B, x, y, z, s = 1) {
  const g = new THREE.LatheGeometry([[0.22, 0], [0.22, 0.3], [0.12, 0.4], [0.16, 0.6], [0.05, 0.9], [0.01, 1.5]].map(p => new THREE.Vector2(p[0] * s, p[1] * s)), 8); g.translate(x, y, z); B.geo('stone', g, '#c8c0b0');
}

/** Broken stones jutting from a plateau rim. */
export function rimStones(B, R, rad, n, y = 0) {
  for (let i = 0; i < n; i++) { const a = R() * 6.283, r = rad(a) * R.range(0.95, 0.99); B.add(R() < 0.3 ? 'boulder' : 'rocks', Math.cos(a) * r, y - R.range(0.3, 0.8), Math.sin(a) * r, R() * 6, R.range(0.7, 1.5)); }
}
