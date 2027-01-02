// Recurring pieces of architecture and machinery, drawn on a Bench.
import { arc2, circle, rect, archway, cog, ringPath, sag, spline, fillet } from './mesh.js';
const TAU = Math.PI * 2, PI = Math.PI;

// ---------------------------------------------------------------- moulding sections [out, up]
export const SEC = {
  skirt: (h = 0.18, d = 0.025) => [[d, 0], [d, h * 0.7], [d * 0.6, h * 0.85], [d * 0.5, h], [0, h]],
  rail: (h = 0.06, d = 0.03) => [[0, 0], [d * 0.6, h * 0.15], [d, h * 0.5], [d * 0.6, h * 0.85], [0, h]],
  cornice: (h = 0.25, d = 0.2) => [[0, -h], [d * 0.15, -h], [d * 0.2, -h * 0.85], [d * 0.3, -h * 0.8], [d * 0.45, -h * 0.55], [d * 0.7, -h * 0.35], [d * 0.95, -h * 0.28], [d, -h * 0.2], [d, 0]],
  cap: (h = 0.1, d = 0.08) => [[0, 0], [d * 0.5, h * 0.3], [d, h * 0.5], [d, h], [0, h]],
  ibeam: (w, h, t = w * 0.12) => [[-w / 2, -h / 2], [w / 2, -h / 2], [w / 2, -h / 2 + t], [t / 2, -h / 2 + t], [t / 2, h / 2 - t], [w / 2, h / 2 - t], [w / 2, h / 2], [-w / 2, h / 2], [-w / 2, h / 2 - t], [-t / 2, h / 2 - t], [-t / 2, -h / 2 + t], [-w / 2, -h / 2 + t]],
  box: (w, h, c = Math.min(w, h) * 0.15) => [[-w / 2 + c, -h / 2], [w / 2 - c, -h / 2], [w / 2, -h / 2 + c], [w / 2, h / 2 - c], [w / 2 - c, h / 2], [-w / 2 + c, h / 2], [-w / 2, h / 2 - c], [-w / 2, -h / 2 + c]],
  // a blade: pointed on the +up side
  blade: (w, h) => [[0, -h / 2], [w / 2, -h * 0.2], [w * 0.35, h * 0.2], [0, h / 2], [-w * 0.35, h * 0.2], [-w / 2, -h * 0.2]],
};

// A structural member swept along a path.
export const girder = (b, path, w, h, o = {}) => b.sweep(path, o.sec || (b.level >= 2 && !o.plain ? SEC.ibeam(w, h) : SEC.box(w, h)), { loop: true, caps: true, crease: 0.5, ...o });
export const bar = (b, path, w, h, o = {}) => b.sweep(path, SEC.box(w, h), { loop: true, caps: true, crease: 0.5, ...o });
export const blade = (b, path, w, h, o = {}) => b.sweep(path, SEC.blade(w, h), { loop: true, crease: 0.9, ...o });

// Quadratic and cubic curves in 3D.
export const q3 = (a, c, d, n = 10) => Array.from({ length: n + 1 }, (_, i) => { const t = i / n, u = 1 - t; return [0, 1, 2].map(k => u * u * a[k] + 2 * u * t * c[k] + t * t * d[k]); });
export const c3 = (a, c, d, e, n = 14) => Array.from({ length: n + 1 }, (_, i) => { const t = i / n, u = 1 - t; return [0, 1, 2].map(k => u * u * u * a[k] + 3 * u * u * t * c[k] + 3 * u * t * t * d[k] + t * t * t * e[k]); });
export const polar = (a, r, y = 0, cx = 0, cz = 0) => [cx + Math.sin(a) * r, y, cz + Math.cos(a) * r];

// ---------------------------------------------------------------- machinery
// A spoked gear in the XY plane, centred on the origin.
export function gear(b, r, th = r * 0.15, o = {}) {
  const teeth = o.teeth || Math.max(10, Math.round(10 + r * 8)), spokes = o.spokes ?? (r > 0.4 ? 5 : 0), z0 = -th / 2;
  const rim = r * 0.72;
  if (spokes && b.level > 0) {
    b.extrude(cog(r, teeth, Math.min(r * 0.14, r * 5 / teeth)), th, z0, { holes: [circle(rim, 24)], bev: o.bev });
    b.push(0, 0, 0, 0, PI / 2); b.cyl(0, -th * 0.8, 0, r * 0.2, th * 1.6, { bottom: true }); b.pop();
    for (let i = 0; i < spokes; i++) b.at(0, 0, 0, 0, () => b.box(0, r * 0.1, 0, r * 0.1, rim, th * 0.6, { bev: 0 }), 0, i / spokes * TAU);
  } else b.extrude(cog(r, teeth), th, z0);
}
// A pipe with flanges every `every` metres.
export function pipe(b, path, r, o = {}) {
  const pts = o.smooth ? spline(path, 6) : fillet(path, o.bend ?? r * 2.5, b.level < 2 ? 2 : 4);
  b.tube(pts, r, { n: o.n });
  if (o.every !== 0 && b.level > 0) {
    const every = o.every || Math.max(1.2, r * 14); let acc = every * 0.5;
    for (let i = 1; i < pts.length; i++) {
      const p = pts[i - 1], q = pts[i], L = Math.hypot(q[0] - p[0], q[1] - p[1], q[2] - p[2]); if (L < 1e-6) continue;
      while (acc < L) { const t = acc / L, m = [0, 1, 2].map(k => p[k] + (q[k] - p[k]) * t), d = [0, 1, 2].map(k => (q[k] - p[k]) / L * r * 0.3);
        b.rod([m[0] - d[0], m[1] - d[1], m[2] - d[2]], [m[0] + d[0], m[1] + d[1], m[2] + d[2]], r * 1.35, { bottom: true, n: 10 }); acc += every; }
      acc -= L;
    }
  }
}
export function valve(b, x, y, z, r, yaw = 0) {
  b.at(x, y, z, yaw, () => { b.hoop(0, 0, 0.08, r, r * 0.12, { n: 14, m: 4 }); b.rod([0, 0, 0], [0, 0, 0.08], r * 0.12); for (let i = 0; i < 3; i++) b.at(0, 0, 0.08, 0, () => b.box(0, -r, 0, r * 0.1, r * 2, r * 0.1, { bev: 0 }), 0, i * PI / 3); });
}
// Lattice truss between two points.
export function truss(b, a, c, w, h = w, o = {}) {
  const L = b.along(a, c), n = Math.max(1, Math.round(L / (o.bay || Math.max(w, h) * 1.2))), t = o.t || w * 0.08;
  const C = [[-w / 2, -h / 2], [w / 2, -h / 2], [w / 2, h / 2], [-w / 2, h / 2]];
  for (const [x, z] of C) b.box(x, 0, z, t, L, t, { bev: 0 });
  if (b.level > 0) for (let i = 0; i < n; i++) for (let s = 0; s < 4; s++) {
    if (o.sides && !o.sides.includes(s)) continue;
    const p = C[s], q = C[(s + 1) % 4], y0 = i / n * L, y1 = (i + 1) / n * L, f = i % 2;
    b.beam([p[0], f ? y1 : y0, p[1]], [q[0], f ? y0 : y1, q[1]], t * 0.6, t * 0.6, { bev: 0, skip: 'tb' });
  }
  b.pop();
}
// Railing along a path of [x, y, z].
export function railing(b, path, h = 1, o = {}) {
  const r = o.r || 0.025, gap = o.gap || 1.2;
  b.tube(path.map(p => [p[0], p[1] + h, p[2]]), r, { n: 6 });
  if (o.mid !== false) b.tube(path.map(p => [p[0], p[1] + h * 0.5, p[2]]), r * 0.6, { n: 4 });
  let acc = 0;
  for (let i = 1; i < path.length; i++) {
    const p = path[i - 1], q = path[i], L = Math.hypot(q[0] - p[0], q[1] - p[1], q[2] - p[2]);
    while (acc <= L) { const t = L ? acc / L : 0, m = [0, 1, 2].map(k => p[k] + (q[k] - p[k]) * t); b.cyl(m[0], m[1], m[2], r * 0.8, h, { n: 5, open: true }); acc += gap; }
    acc -= L;
  }
}
// A hanging chain, drawn as a twisted bar.
export function chain(b, a, c, r = 0.03, drop = 0) {
  const L = Math.hypot(c[0] - a[0], c[1] - a[1], c[2] - a[2]), n = Math.min(80, Math.max(4, Math.round(L / (r * 5))));
  if (b.level < 2) { b.tube(sag(a, c, drop, 6), r, { n: 4 }); return; }
  b.sweep(sag(a, c, drop, n), [[r, 0], [0, r * 0.4], [-r, 0], [0, -r * 0.4]], { loop: true, twist: n * 1.5, crease: 0.2 });
}
export const cable = (b, a, c, drop, r = 0.02) => b.tube(sag(a, c, drop, b.level < 2 ? 5 : 10), r, { n: 4 });

// A riveted band or a row of studs.
export function studs(b, a, c, n, r, nrm = [0, 0, 1]) {
  if (b.level < 2) return;
  for (let i = 0; i < n; i++) { const t = n > 1 ? i / (n - 1) : 0.5, p = [0, 1, 2].map(k => a[k] + (c[k] - a[k]) * t); b.along(p, [p[0] + nrm[0], p[1] + nrm[1], p[2] + nrm[2]]); b.cyl(0, 0, 0, r, r * 0.6, { r2: r * 0.5, n: 6 }); b.pop(); }
}

// ---------------------------------------------------------------- masonry
// A rough block of broken stone.
export function chunk(b, x, y, z, s, r, o = {}) {
  const n = o.n || 5, pts = [];
  for (let i = 0; i < n; i++) { const a = i / n * TAU + r() * 0.6, k = s * (0.6 + r() * 0.5); pts.push([Math.cos(a) * k, Math.sin(a) * k * (o.flat || 0.8)]); }
  b.push(x, y, z, r() * TAU, (r() - 0.5) * (o.tilt ?? 0.8), (r() - 0.5) * (o.tilt ?? 0.8));
  const keep = b.col; b.col = keep.map(v => v * (0.75 + r() * 0.4));
  b.prism(pts, -s * 0.3, s * (o.h || 0.6), { bev: s * 0.08, back: !!o.back, crease: 0.3 });
  b.col = keep; b.pop();
}
export function rubble(b, x, y, z, R, n, r, s = 0.4) {
  n = Math.max(2, Math.round(n * b.detail));
  for (let i = 0; i < n; i++) { const a = r() * TAU, d = Math.sqrt(r()) * R, k = s * (0.4 + r() * 1.1) * (1.2 - d / R * 0.6); chunk(b, x + Math.cos(a) * d, y + (1 - d / R) * s * 0.6, z + Math.sin(a) * d, k, r); }
}
// A fluted or plain column with base and capital.
export function column(b, x, y, z, r, h, o = {}) {
  const n = b.seg(20, 8);
  if (o.square) { b.box(x, y, z, r * 2.6, r * 0.6, r * 2.6); b.box(x, y + h - r * 0.5, z, r * 2.7, r * 0.5, r * 2.7); }
  b.lathe(x, y, z, [[r * 1.35, 0], [r * 1.35, r * 0.5], [r * 1.2, r * 0.6], [r * 1.25, r * 0.75], [r * 1.05, r * 0.95], [r, r * 1.1], [r * 0.9, h - r * 1.3], [r * 1.02, h - r * 1.25], [r * 1.02, h - r * 1.1], [r * 0.92, h - r * 1.05], [r * 1.1, h - r * 0.7], [r * 1.4, h - r * 0.4], [r * 1.4, h], [0, h]], { n, crease: 0.7 });
}

// ---------------------------------------------------------------- rooms
// Runs fn in the frame of a wall: x along the wall from its middle, y up, +z into the room.
// side: 'n' | 's' | 'e' | 'w' of the rectangle [x0, z0, x1, z1] (inner faces).
export function wallFrame(R, side, inset = 0) {
  const [x0, z0, x1, z1] = R, cx = (x0 + x1) / 2, cz = (z0 + z1) / 2;
  return { n: [cx, z0 + inset, 0, x1 - x0], s: [cx, z1 - inset, PI, x1 - x0], w: [x0 + inset, cz, PI / 2, z1 - z0], e: [x1 - inset, cz, -PI / 2, z1 - z0] }[side];
}
export function onWall(b, R, side, fn, y = 0, inset = 0) { const [x, z, yaw, L] = wallFrame(R, side, inset); b.push(x, y, z, yaw); fn(L, yaw); b.pop(); }
// World position of a point given in a wall's frame.
export function wallPt(R, side, u, y, d = 0) { const [x, z, yaw] = wallFrame(R, side), c = Math.cos(yaw), s = Math.sin(yaw); return [x + u * c + d * s, y, z - u * s + d * c]; }

// A wall face in the current frame (x from -L/2 to L/2, facing +z) with rectangular holes [cx, w, y0, y1].
export function wallFace(b, L, h, holes = [], o = {}) {
  const xs = [-L / 2, L / 2], ys = [0, h];
  for (const [c, w, y0, y1] of holes) { xs.push(Math.max(-L / 2, c - w / 2), Math.min(L / 2, c + w / 2)); ys.push(Math.max(0, y0), Math.min(h, y1)); }
  const U = a => [...new Set(a.map(v => +v.toFixed(4)))].sort((p, q) => p - q), X = U(xs), Y = U(ys), z = o.z || 0, off = o.off || 0;
  for (let i = 0; i < X.length - 1; i++) for (let j = 0; j < Y.length - 1; j++) {
    const mx = (X[i] + X[i + 1]) / 2, my = (Y[j] + Y[j + 1]) / 2;
    if (holes.some(([c, w, y0, y1]) => Math.abs(mx - c) < w / 2 && my > y0 && my < y1)) continue;
    if (o.only && (my < o.only[0] || my > o.only[1])) continue;
    b.quad([X[i], Y[j], z], [X[i + 1], Y[j], z], [X[i + 1], Y[j + 1], z], [X[i], Y[j + 1], z], { uv: [X[i] + off, Y[j], X[i + 1] + off, Y[j + 1]], lim: o.lim ?? 0.05 });
  }
}
// Stretches of a wall left free at height y.
export function freeRuns(L, holes, y, y1 = y) {
  const cut = holes.filter(h => h[2] < y1 + 0.01 && h[3] > y - 0.01).map(h => [h[0] - h[1] / 2 - (h[4] || 0), h[0] + h[1] / 2 + (h[4] || 0)]).sort((a, b) => a[0] - b[0]);
  const out = []; let at = -L / 2;
  for (const [a, c] of cut) { if (a > at + 0.02) out.push([at, a]); at = Math.max(at, c); }
  if (L / 2 > at + 0.02) out.push([at, L / 2]);
  return out;
}
// A moulding along the wall in the current frame, broken by holes.
export function run(b, L, y, sec, holes = []) {
  const lo = Math.min(...sec.map(s => s[1])), hi = Math.max(...sec.map(s => s[1]));
  for (const [a, c] of freeRuns(L, holes, y + lo, y + hi)) b.mould([[c, 0], [a, 0]], y, sec, { caps: true });
}
// Raised or sunk panels between y0 and y1.
export function wainscot(b, L, y0, y1, holes = [], o = {}) {
  const pw = o.w || 0.8, st = o.stile || 0.08, d = o.d || 0.02;
  for (const [a, c] of freeRuns(L, holes, y0, y1)) {
    const len = c - a; b.box((a + c) / 2, y0, d / 2 - 0.005, len, y1 - y0, d, { bev: 0, skip: 'kb' });
    const n = Math.max(1, Math.round(len / pw)), w = len / n;
    if (b.level > 0 && w > 0.25) for (let i = 0; i < n; i++) panel(b, a + w * (i + 0.5), y0 + st, d - 0.005, w - st, y1 - y0 - st * 2, o.depth || 0.018);
  }
}
// One raised panel on a wall plane.
export function panel(b, x, y, z, w, h, d = 0.02) {
  const m = Math.min(0.05, w * 0.15, h * 0.15), x0 = x - w / 2, x1 = x + w / 2, y1 = y + h, z1 = z + d;
  const A = [x0, y, z], B = [x1, y, z], C = [x1, y1, z], D = [x0, y1, z], a = [x0 + m, y + m, z1], bb = [x1 - m, y + m, z1], c = [x1 - m, y1 - m, z1], e = [x0 + m, y1 - m, z1];
  b.quad(a, bb, c, e, { edges: true }); b.quad(A, B, bb, a); b.quad(B, C, c, bb); b.quad(C, D, e, c); b.quad(D, A, a, e);
}
// Casing around an opening in the current wall frame, with reveals going back `depth`.
export function casing(b, cx, w, y0, y1, o = {}) {
  const t = o.t || 0.1, d = o.d || 0.03, depth = o.depth ?? 0.2, sill = y0 > 0.05;
  const x0 = cx - w / 2, x1 = cx + w / 2;
  if (depth > 0) {
    b.quad([x0, y0, 0], [x0, y0, -depth], [x0, y1, -depth], [x0, y1, 0]);
    b.quad([x1, y0, -depth], [x1, y0, 0], [x1, y1, 0], [x1, y1, -depth]);
    b.quad([x0, y1, 0], [x0, y1, -depth], [x1, y1, -depth], [x1, y1, 0]);
    if (sill) b.quad([x0, y0, 0], [x1, y0, 0], [x1, y0, -depth], [x0, y0, -depth]);
  }
  if (o.none) return;
  for (const s of [-1, 1]) { b.box(cx + s * (w / 2 + t / 2), y0, d / 2, t, y1 - y0, d, { skip: 'k' }); if (b.level > 1) b.box(cx + s * (w / 2 + t - 0.015), y0, d + 0.006, 0.03, y1 - y0, 0.012, { skip: 'k' }); if (!sill) b.box(cx + s * (w / 2 + t / 2), 0, d, t + 0.02, 0.22, d * 1.6, { skip: 'kb' }); }
  b.box(cx, y1, d / 2, w + t * 2, t, d, { skip: 'k' });
  if (o.head !== false) b.box(cx, y1 + t, d, w + t * 2 + 0.06, 0.04, d * 2.2, { skip: 'k' });
  if (sill) { b.box(cx, y0 - 0.04, 0.03, w + t * 2 + 0.08, 0.04, 0.12 + depth * 0.5, {}); b.box(cx, y0 - 0.14, d / 2, w + t, 0.1, d, { skip: 'k' }); }
}
// Glazing bars for a window in the current frame.
export function sash(b, cx, w, y0, y1, z, o = {}) {
  const t = o.t || 0.05, d = 0.05, h = y1 - y0, nx = o.nx || 2, ny = o.ny || 2;
  b.box(cx - w / 2 + t / 2, y0, z, t, h, d); b.box(cx + w / 2 - t / 2, y0, z, t, h, d); b.box(cx, y0, z, w, t, d); b.box(cx, y1 - t, z, w, t, d);
  for (let i = 1; i < nx; i++) b.box(cx - w / 2 + w * i / nx, y0, z, t * 0.5, h, d * 0.7, { bev: 0 });
  for (let j = 1; j < ny; j++) b.box(cx, y0 + h * j / ny - t * 0.25, z, w, t * (j * 2 === ny ? 0.9 : 0.5), d * 0.8, { bev: 0 });
}
export function blinds(b, cx, w, y1, drop, z, tilt = 0.5) {
  const n = Math.max(2, Math.round(drop / 0.055));
  b.box(cx, y1 - 0.05, z, w, 0.05, 0.06);
  for (let i = 0; i < n; i++) b.box(cx, y1 - 0.08 - i * 0.055, z, w - 0.04, 0.006, 0.05, { c: true, rx: tilt, bev: 0 });
  for (const s of [-0.3, 0.3]) b.box(cx + s * w, y1 - drop - 0.08, z + 0.02, 0.02, drop, 0.004, { bev: 0 });
  b.box(cx, y1 - drop - 0.12, z, w - 0.04, 0.025, 0.055);
}
// Folded cloth hanging in the current frame.
export function drape(b, x, y, z, w, h, o = {}) {
  const folds = o.folds || Math.max(3, Math.round(w / 0.12)), amp = o.amp ?? 0.04, nu = b.seg(folds * 5, 8), nv = b.level > 1 ? 6 : 2, ph = o.ph || x * 3.1;
  b.grid(nu, nv, (u, v) => {
    const tie = o.tie ? 1 - o.tie * Math.exp(-(((v - 0.38) / 0.18) ** 2)) : 1, gather = (o.side || 0) * (1 - tie) * w * 0.5;
    const f = Math.sin(u * folds * TAU + ph + Math.sin(v * 3 + u * 5) * 0.6);
    return [x + (u - 0.5) * w * tie + gather, y + v * h, z + f * amp * (1.3 - v * 0.5), 0.7 + 0.3 * (f * 0.5 + 0.5), u * w, v * h];
  });
}
// Coffered or beamed ceiling.
export function beams(b, R, y, o = {}) {
  const [x0, z0, x1, z1] = R, along = o.along || 'x', gap = o.gap || 1.5, w = o.w || 0.16, h = o.h || 0.2;
  const L = along === 'x' ? z1 - z0 : x1 - x0, n = Math.max(1, Math.round(L / gap));
  for (let i = 1; i < n; i++) { const t = i / n; if (along === 'x') b.box((x0 + x1) / 2, y - h, z0 + L * t, x1 - x0, h, w, { skip: 'tlr' }); else b.box(x0 + L * t, y - h, (z0 + z1) / 2, w, h, z1 - z0, { skip: 'tfk' }); }
}
// A whole room shell. sides: { n: holes, ... } where holes are [cx, w, y0, y1] in each wall's own frame.
// o: wall, floor, ceil, dado [mat, h], trim, skirt, cornice, rail, panels.
export function shell(b, R, h, sides = {}, o = {}) {
  const y = o.y || 0, [x0, z0, x1, z1] = R;
  if (o.floor) { b.use(o.floor); b.quad([x0, y, z1], [x1, y, z1], [x1, y, z0], [x0, y, z0], { uv: [x0, -z1, x1, -z0] }); }
  if (o.ceil) { b.use(o.ceil); b.quad([x0, y + h, z0], [x1, y + h, z0], [x1, y + h, z1], [x0, y + h, z1], { uv: [x0, z0, x1, z1] }); }
  let off = 0;
  for (const s of ['n', 'e', 's', 'w']) {
    if (sides[s] === false) continue;
    const holes = sides[s] || [], cut = holes.map(q => [q[0], q[1], q[2], q[3], q[4] ?? 0.1]);
    onWall(b, R, s, L => {
      const dh = o.dado ? o.dado[1] : 0, hs = dh ? [...holes, [0, 0, dh, dh]] : holes;
      b.use(o.walls?.[s] || o.wall || 'plaster'); wallFace(b, L, h, hs, { off, only: dh ? [dh, h] : null });
      if (dh) { b.use(o.dado[0]); if (o.panels) wainscot(b, L, 0, dh, cut, { w: o.panels === true ? 0.7 : o.panels }); else wallFace(b, L, h, hs, { off, only: [0, dh] }); }
      if (o.trim) {
        b.use(o.trim);
        if (o.skirt !== false) run(b, L, 0, SEC.skirt(o.skirt || 0.18), cut);
        if (dh) run(b, L, dh - 0.03, SEC.rail(0.07, 0.045), cut);
        if (o.rail) run(b, L, o.rail, SEC.rail(0.04, 0.025), cut);
        for (const q of holes) if (q[4] !== 0) casing(b, q[0], q[1], q[2], q[3], { t: q[4] || 0.1, depth: o.depth ?? 0.2 });
      } else for (const q of holes) casing(b, q[0], q[1], q[2], q[3], { none: true, depth: o.depth ?? 0.2 });
      if (o.cornice) { b.use(o.corniceMat || o.ceil || 'plaster'); run(b, L, h, SEC.cornice(o.cornice, o.cornice * 0.8), holes); }
      off += L;
    }, y);
  }
}

// ---------------------------------------------------------------- small things
export function books(b, x, y, z, w, r, o = {}) {
  let at = -w / 2; const keep = b.col, pal = o.pal || [[0.5, 0.12, 0.1], [0.15, 0.25, 0.18], [0.14, 0.16, 0.3], [0.45, 0.35, 0.2], [0.25, 0.16, 0.1], [0.6, 0.55, 0.42]];
  while (at < w / 2 - 0.03) {
    const t = 0.02 + r() * 0.035, h = (o.h || 0.24) * (0.75 + r() * 0.3), d = (o.d || 0.16) * (0.85 + r() * 0.2);
    if (r() < (o.gaps ?? 0.06)) { at += 0.08; continue; }
    b.col = r.pick(pal).map(v => v * (0.7 + r() * 0.6));
    b.box(x + at + t / 2, y, z + (r() - 0.5) * 0.02, t * 0.96, h, d, { bev: 0, skip: 'bk' }); at += t;
  }
  b.col = keep;
}
export function bottle(b, x, y, z, h = 0.28, r = 0.04) { b.lathe(x, y, z, [[r, 0], [r, h * 0.6], [r * 0.35, h * 0.78], [r * 0.33, h], [0, h]], { n: 8 }); }
export function jar(b, x, y, z, h = 0.15, r = 0.05) { b.lathe(x, y, z, [[r, 0], [r, h * 0.85], [r * 0.8, h * 0.9], [r * 0.85, h], [0, h]], { n: 8 }); }
export function cup(b, x, y, z, r = 0.04) { b.lathe(x, y, z, [[r * 0.6, 0], [r, r * 1.6], [r * 0.9, r * 1.6], [r * 0.5, r * 0.3], [0, r * 0.3]], { n: 10 }); }
export function plate(b, x, y, z, r = 0.12) { b.lathe(x, y, z, [[r * 0.6, 0], [r, r * 0.15], [r * 0.65, r * 0.05], [0, r * 0.05]], { n: 14 }); }
// Loose sheets of paper.
export function sheets(b, x, y, z, R, n, r, o = {}) {
  for (let i = 0; i < n; i++) { const a = r() * TAU, d = Math.sqrt(r()) * R; b.at(x + Math.cos(a) * d, y + 0.004 + i * 0.0015, z + Math.sin(a) * d, r() * TAU, () => b.flat(0, 0, 0, o.w || 0.21, o.h || 0.28, { uv: o.uv ? o.uv(i) : [0, 0, 1, 1] }), (r() - 0.5) * 0.05); }
}
// A picture in a moulded frame, facing +z, centred.
export function framed(b, mat, uv, x, y, z, w, h, o = {}) {
  const keep = b.mat, t = o.t ?? Math.min(0.06, w * 0.1), d = o.d || 0.035;
  if (t > 0) {
    b.use(o.frame || keep);
    b.box(x, y - h / 2 - t, z + d / 2, w + t * 2, t, d, { skip: 'k' }); b.box(x, y + h / 2, z + d / 2, w + t * 2, t, d, { skip: 'k' });
    b.box(x - w / 2 - t / 2, y - h / 2, z + d / 2, t, h, d, { skip: 'ktb' }); b.box(x + w / 2 + t / 2, y - h / 2, z + d / 2, t, h, d, { skip: 'ktb' });
  }
  b.use(mat); b.face(x, y, z + (t > 0 ? d * 0.4 : 0.006), w, h, { uv: uv || [0, 0, 1, 1] }); b.use(keep);
}
// Pendant lamp with an enamel shade; returns the bulb position.
export function pendant(b, x, top, z, drop, o = {}) {
  const r = o.r || 0.22, y = top - drop, keep = b.mat, col = b.col;
  b.use(o.cord || 'rubber'); b.cyl(x, y + r * 0.5, z, 0.008, drop - r * 0.5, { n: 4, open: true });
  b.use(o.mat || keep);
  b.lathe(x, y, z, [[r, 0], [r * 0.96, r * 0.08], [r * 0.55, r * 0.4], [r * 0.22, r * 0.55], [r * 0.18, r * 0.75], [0, r * 0.78]], { n: 16 });
  b.lathe(x, y, z, [[r * 0.2, r * 0.5], [r * 0.55, r * 0.37], [r * 0.97, 0.005]], { n: 16 });
  if (o.glow !== false) { b.glow(o.glow || 0xffd9a0, o.k || 5); b.ball(x, y + r * 0.12, z, r * 0.24, { rows: 5 }); }
  b.use(keep); b.col = col;
  return [x, y - 0.05, z];
}
// A flight of steps in the current frame, rising toward -z from the origin.
export function steps(b, w, n, rise, tread, o = {}) {
  for (let i = 0; i < n; i++) b.box(0, o.open ? (i + 1) * rise - 0.05 : 0, -(i + 0.5) * tread + 0.01, w, o.open ? 0.05 : (i + 1) * rise, tread + 0.02, { skip: o.open ? '' : 'bk' });
}
export { arc2, circle, rect, archway, cog, ringPath, sag, spline, fillet, TAU, PI };
