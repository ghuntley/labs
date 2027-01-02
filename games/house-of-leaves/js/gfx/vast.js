// The monumental spaces of the labyrinth: the Spiral Staircase, the Great Hall,
// shafts and pits. Their light is baked into the vertices so that form reads
// far beyond the reach of a torch.
import { Mesh } from './mesh.js';
import { rng, clamp, smooth } from '../util.js';

const TAU = Math.PI * 2, PI = Math.PI;
const COLD = [0.42, 0.52, 0.78], RED = [1, 0.2, 0.1], GREEN = [0.3, 1, 0.45], WARM = [1, 0.7, 0.4];

// A set of point lights plus an ambient field, sampled per vertex.
class Bake {
  constructor(amb) { this.amb = amb; this.L = []; this.c = [0, 0, 0]; }
  add(x, y, z, col, r, k = 1) { this.L.push({ x, y, z, col, r, k }); return this; }
  at(x, y, z, nx, ny, nz) {
    const c = this.c; c[0] = c[1] = c[2] = 0;
    this.amb(c, x, y, z, nx, ny, nz);
    for (const l of this.L) {
      const dx = l.x - x, dy = l.y - y, dz = l.z - z, d2 = dx * dx + dy * dy + dz * dz;
      if (d2 > l.r * l.r) continue;
      const d = Math.sqrt(d2) || 0.01, w = 1 - d / l.r, nl = Math.max(0, (dx * nx + dy * ny + dz * nz) / d) * 0.8 + 0.2;
      const e = l.k * w * w * nl * 3 / (1 + d2 * 0.12);
      c[0] += l.col[0] * e; c[1] += l.col[1] * e; c[2] += l.col[2] * e;
    }
    return c;
  }
}
const mixIn = (c, col, k) => { c[0] += col[0] * k; c[1] += col[1] * k; c[2] += col[2] * k; };

let shaped = false;
const dist3 = (a, b) => Math.hypot(a[0] - b[0], a[1] - b[1], a[2] - b[2]);
// Emits lit stone.
class Stone {
  constructor(m, B) { this.m = m; this.B = B; this.k = 1; if (shaped) m.shaped(0.35, true); this.use('ash'); }
  use(mat, gloss = 0.15, scale = 4) { this.m.stone(mat, gloss, scale); this.s = 1 / scale; return this; }
  v(x, y, z, nx, ny, nz, u, w, k = 1) {
    const c = this.B.at(x, y, z, nx, ny, nz), g = k * this.k;
    this.m.lit(c[0] * g, c[1] * g, c[2] * g);
    if (u === undefined) { const ax = Math.abs(nx), ay = Math.abs(ny), az = Math.abs(nz); if (ay > ax && ay > az) { u = x; w = z; } else if (ax > az) { u = z; w = -y; } else { u = x; w = -y; } }
    return this.m.v(x, y, z, nx, ny, nz, u * this.s, w * this.s);
  }
  // flat quad with an explicit normal
  // rim: [sides, thickness] as for Mesh.rim, sides counted a->b then a->d
  q(a, b, c, d, n, k = 1, uv, rim) {
    const ux = b[0] - a[0], uy = b[1] - a[1], uz = b[2] - a[2], vx = d[0] - a[0], vy = d[1] - a[1], vz = d[2] - a[2];
    let cx = uy * vz - uz * vy, cy = uz * vx - ux * vz, cz = ux * vy - uy * vx;
    if (!n) { const l = Math.hypot(cx, cy, cz) || 1; n = [cx / l, cy / l, cz / l]; }
    const flip = cx * n[0] + cy * n[1] + cz * n[2] < 0;
    const i = [a, b, c, d].map((p, j) => this.v(p[0], p[1], p[2], n[0], n[1], n[2], uv?.[j][0], uv?.[j][1], k));
    flip ? this.m.quadI(i[0], i[3], i[2], i[1]) : this.m.quadI(i[0], i[1], i[2], i[3]);
    if (rim && this.m.shell) this.m.rim4(i[0], dist3(a, b), dist3(a, d), rim[0], rim[1], rim[2] ?? true);
  }
  // subdivided surface. f(i,j) -> [x,y,z,nx,ny,nz,u,v,k]
  grid(ni, nj, f, skip) {
    const m = this.m, base = m.n;
    for (let j = 0; j <= nj; j++) for (let i = 0; i <= ni; i++) { const p = f(i, j); this.v(p[0], p[1], p[2], p[3], p[4], p[5], p[6], p[7], p[8] ?? 1); }
    for (let j = 0; j < nj; j++) for (let i = 0; i < ni; i++) {
      if (skip && skip(i, j)) continue;
      const a = base + j * (ni + 1) + i, b = a + 1, c = b + ni + 1, d = a + ni + 1, F = m.f, A = a * 8, B = b * 8, D = d * 8, o = a * 32 + 12, I = m.i8;
      const ux = F[B] - F[A], uy = F[B + 1] - F[A + 1], uz = F[B + 2] - F[A + 2], vx = F[D] - F[A], vy = F[D + 1] - F[A + 1], vz = F[D + 2] - F[A + 2];
      (uy * vz - uz * vy) * I[o] + (uz * vx - ux * vz) * I[o + 1] + (ux * vy - uy * vx) * I[o + 2] < 0 ? m.quadI(a, d, c, b) : m.quadI(a, b, c, d);
    }
  }
  // axis-aligned rectangle, subdivided. o origin, e1 e2 edges
  rect(o, e1, e2, n, cell = 4, k = 1) {
    const ni = Math.max(1, Math.ceil(Math.hypot(...e1) / cell)), nj = Math.max(1, Math.ceil(Math.hypot(...e2) / cell));
    this.grid(ni, nj, (i, j) => [o[0] + e1[0] * i / ni + e2[0] * j / nj, o[1] + e1[1] * i / ni + e2[1] * j / nj, o[2] + e1[2] * i / ni + e2[2] * j / nj, n[0], n[1], n[2], undefined, undefined, k]);
  }
  box(x0, y0, z0, x1, y1, z1, k = 1) {
    const w = x1 - x0, h = y1 - y0, d = z1 - z0;
    this.q([x0, y1, z0], [x1, y1, z0], [x1, y1, z1], [x0, y1, z1], [0, 1, 0], k, null, [15, h]);
    this.q([x0, y0, z1], [x1, y0, z1], [x1, y1, z1], [x0, y1, z1], [0, 0, 1], k, null, [11, d]);
    this.q([x0, y0, z0], [x1, y0, z0], [x1, y1, z0], [x0, y1, z0], [0, 0, -1], k, null, [11, d]);
    this.q([x1, y0, z0], [x1, y0, z1], [x1, y1, z1], [x1, y1, z0], [1, 0, 0], k, null, [11, w]);
    this.q([x0, y0, z0], [x0, y0, z1], [x0, y1, z1], [x0, y1, z0], [-1, 0, 0], k, null, [11, w]);
  }
}

// ------------------------------------------------------------------ round things
// Inward-facing cylinder with rectangular openings [{a, y, w, h}].
function shaftWall(S, cx, cz, R, y0, y1, holes = [], o = {}) {
  const seg = o.seg || 72, ys = new Set([y0, y1]), as = new Set();
  for (let i = 0; i <= seg; i++) as.add(+(i / seg * TAU).toFixed(5));
  const step = o.step || 4;
  for (let y = y0; y < y1; y += step) ys.add(+y.toFixed(3));
  const H = holes.map(h => { const half = Math.asin(Math.min(0.99, h.w / 2 / R)), a = ((h.a % TAU) + TAU) % TAU; return { a0: a - half, a1: a + half, y0: h.y, y1: h.y + h.h }; });
  for (const h of H) { for (const a of [h.a0, h.a1]) as.add(+(((a % TAU) + TAU) % TAU).toFixed(5)); for (const y of [h.y0, h.y1]) if (y > y0 && y < y1) ys.add(+y.toFixed(3)); }
  const A = [...as].sort((p, q) => p - q), Y = [...ys].sort((p, q) => p - q);
  const inHole = (a, y) => H.some(h => y > h.y0 && y < h.y1 && [a, a - TAU, a + TAU].some(t => t > h.a0 && t < h.a1));
  S.grid(A.length - 1, Y.length - 1, (i, j) => {
    const a = A[i], c = Math.cos(a), s = Math.sin(a), y = Y[j];
    return [cx + c * R, y, cz + s * R, -c, 0, -s, a * R, -y, o.k ? o.k(a, y) : 1];
  }, H.length ? (i, j) => inHole((A[i] + A[i + 1]) / 2, (Y[j] + Y[j + 1]) / 2) : null);
}
// A flat ring (or disc when r0 = 0).
function annulus(S, cx, cz, y, r0, r1, seg = 72, rings = 4, ny = 1, k) {
  S.grid(seg, rings, (i, j) => {
    const a = i / seg * TAU, t = j / rings, r = r0 + (r1 - r0) * (o2(t, r0, r1)), x = cx + Math.cos(a) * r, z = cz + Math.sin(a) * r;
    return [x, y, z, 0, ny, 0, x, z, k ? k(r, a) : 1];
  });
}
const o2 = (t, r0, r1) => (r1 - r0 > 60 ? t * t * 0.85 + t * 0.15 : t);

// A helical flight. yAt(a) gives the walking height at angle a (unwrapped).
// o: { a0, a1, ri, ro, yAt, steps (per radian), thick, floor, rail, detail }
function flight(S, cx, cz, o) {
  const { a0, a1, ri, ro, yAt } = o, thick = o.thick ?? 0.7, P = (a, r, y) => [cx + Math.cos(a) * r, y, cz + Math.sin(a) * r];
  const n = Math.max(1, Math.round((a1 - a0) * (o.per || 14))), da = (a1 - a0) / n, floor = o.floor ?? -1e9;
  const under = a => Math.max(floor, yAt(a) - thick - (o.solid && yAt(a) - floor < o.solid ? 99 : 0));
  if (o.detail) {
    for (let i = 0; i < n; i++) {
      const b0 = a0 + i * da, b1 = b0 + da, y = yAt(b0 + da / 2), yn = yAt(b1 + da / 2), yp = yAt(b0 - da / 2);
      const mid = b0 + da / 2, tg = [-Math.sin(mid), 0, Math.cos(mid)];
      S.use('ashfloor', 0.35, 3.5);
      const nose = Math.min(0.025 / ri, da * 0.2), up = yn >= yp ? 1 : -1;
      // tread, with a worn lighter nosing on the downhill edge
      const e0 = up > 0 ? b0 : b1, e1 = up > 0 ? b0 + nose : b1 - nose, e2 = up > 0 ? b1 : b0;
      S.q(P(e0, ri, y), P(e0, ro, y), P(e1, ro, y), P(e1, ri, y), [0, 1, 0], 1.5);
      S.q(P(e1, ri, y), P(e1, ro, y), P(e2, ro, y), P(e2, ri, y), [0, 1, 0], 1);
      const low = up > 0 ? Math.min(yp, y) : Math.min(yn, y);
      if (y - low > 0.005) { S.use('ash', 0.1, 3.5); S.q(P(e0, ri, low - 0.02), P(e0, ro, low - 0.02), P(e0, ro, y), P(e0, ri, y), tg.map(v => -v * up), 0.7, null, [8, 0.3, false]); }
    }
  } else {
    S.use('ashfloor', 0.2, 5);
    S.grid(n, 1, (i, j) => { const a = a0 + i * da, p = P(a, j ? ro : ri, yAt(a)); return [...p, 0, 1, 0, p[0], p[2], 1]; });
  }
  S.use('ash', 0.15, 4);
  const m = o.detail ? Math.ceil(n / 2) : n, dm = (a1 - a0) / m, lip = o.detail ? 0.14 : 0;
  // inner face and soffit
  S.grid(m, 1, (i, j) => { const a = a0 + i * dm, y = j ? yAt(a) + lip : under(a), p = P(a, ri, y); return [...p, -Math.cos(a), 0, -Math.sin(a), a * ri, -y, j ? 1.25 : 0.7]; });
  S.grid(m, 2, (i, j) => { const a = a0 + i * dm, r = ri + (ro - ri) * j / 2, p = P(a, r, under(a) + (j === 0 ? 0.25 : j === 2 ? -0.5 : 0)); return [...p, 0, -1, 0, p[0], p[2], 0.6]; });
  if (o.detail) S.grid(m, 1, (i, j) => { const a = a0 + i * dm, y = yAt(a) - thick, p = P(a, ri, y + j * 0.25); return [...p, -Math.cos(a), 0, -Math.sin(a), a * ri, -y, 0.6]; });
  for (const [a, s] of [[a0, -1], [a1, 1]]) { const y = yAt(a), b = under(a) - 0.5; S.q(P(a, ri, b), P(a, ro, b), P(a, ro, y + lip), P(a, ri, y + lip), [-Math.sin(a) * s, 0, Math.cos(a) * s], 0.8); }
  if (o.rail) parapet(S, cx, cz, ri, o.rail[0], o.rail[1], yAt, o.detail);
}
// A plain parapet of the same stone, low enough to see over.
function parapet(S, cx, cz, r, a0, a1, yAt, detail) {
  const n = Math.max(2, Math.round((a1 - a0) * r / (detail ? 0.7 : 2.5))), da = (a1 - a0) / n, P = (a, rr, y) => [cx + Math.cos(a) * rr, y, cz + Math.sin(a) * rr];
  const h = 0.72, w = 0.3, c = 0.05;
  S.use('ash', 0.2, 3);
  const band = (r0, y0, r1, y1, nr, ny, k0, k1 = k0) => S.grid(n, 1, (i, j) => { const a = a0 + i * da, y = yAt(a) + (j ? y1 : y0); return [...P(a, r + (j ? r1 : r0), y), Math.cos(a) * nr, ny, Math.sin(a) * nr, a * r, -y + (j ? r1 : r0), j ? k1 : k0]; });
  band(0, -0.2, 0, h - c, -1, 0, 1.2, 1.3);
  band(0, h - c, c, h, -0.7, 0.7, 1.8);
  band(c, h, w - c, h, 0, 1, 1.6);
  band(w - c, h, w, h - c, 0.7, 0.7, 1.5);
  band(w, -0.2, w, h - c, 1, 0, 0.5, 0.9);
  for (const [a, s] of [[a0, -1], [a1, 1]]) { const y = yAt(a); S.q(P(a, r, y - 0.2), P(a, r + w, y - 0.2), P(a, r + w, y + h), P(a, r, y + h), [-Math.sin(a) * s, 0, Math.cos(a) * s]); }
}

// An enclosed box seen from inside, open on the sides listed.
function chamber(S, r, open = {}, cell = 2) {
  const { x0, x1, z0, z1, y, h } = r, w = x1 - x0, d = z1 - z0;
  S.use('ashfloor', 0.3, 3.5); S.rect([x0, y, z0], [w, 0, 0], [0, 0, d], [0, 1, 0], cell);
  S.use('ash', 0.1, 3.5);
  if (!open.top) S.rect([x0, y + h, z0], [w, 0, 0], [0, 0, d], [0, -1, 0], cell * 2);
  if (!open.n) S.rect([x0, y, z0], [w, 0, 0], [0, h, 0], [0, 0, 1], cell);
  if (!open.s) S.rect([x0, y, z1], [w, 0, 0], [0, h, 0], [0, 0, -1], cell);
  if (!open.w) S.rect([x0, y, z0], [0, 0, d], [0, h, 0], [1, 0, 0], cell);
  if (!open.e) S.rect([x1, y, z0], [0, 0, d], [0, h, 0], [-1, 0, 0], cell);
}

// ------------------------------------------------------------------ the staircase
function spiral(L, out, env) {
  const Sp = L.spiral, { cx, cz, RI, RO, a0, span, drop } = Sp, dir = Sp.up ? 1 : -1, pitch = drop / span;
  const hiY = Math.max(Sp.y0, Sp.y1), loY = Math.min(Sp.y0, Sp.y1);
  const A = t => a0 + t * span, yWalk = a => Sp.yAt((a - a0) / span), f0 = A(Math.max(0, Sp.t0));
  const yRun = a => { const t = (a - a0) / span; return t < 0 ? Sp.y0 + dir * (a - a0) * pitch : t > 1 ? Sp.y1 + dir * (a - A(1)) * pitch : yWalk(a); };
  const hasFloor = Sp.bottom === 'floor', hasHall = Sp.top === 'hall';
  const bottomY = hasFloor ? loY : loY - 150, topY = hasHall ? hiY : hiY + 110;
  const glowLow = Sp.up ? [0.9, 0.25, 0.15] : [0.5, 0.16, 0.12];

  const B = new Bake((c, x, y, z, nx, ny, nz) => {
    // cold light falling from far above, a dull warmth rising from below
    const above = hasHall ? Math.exp(Math.min(0, y - hiY) / 45) : 0.55 + 0.45 * smooth((y - loY + 40) / 120);
    const face = 0.5 + 0.6 * ny + 0.35 * (nx * 0.6 + nz * 0.5);
    mixIn(c, COLD, 0.2 * above * Math.max(0.12, face));
    if (!hasFloor) mixIn(c, glowLow, 0.45 * smooth((loY + 5 - y) / 60) * (0.6 - 0.4 * ny) * (1 - smooth((loY - 90 - y) / 50)));
    if (y > hiY - 0.5 && Math.hypot(x - cx, z - cz) > RO - 0.5) { c[0] *= 0.5; c[1] *= 0.5; c[2] *= 0.5; }
  });
  for (const l of L.lights) B.add(l.x, l.y, l.z, l.col, l.r * 1.2, l.k * 0.35);

  // where the visible stair runs
  const cont = (k, s) => (k === 'more' ? s * TAU * 5 : 0);
  const ext0 = cont(Sp.startK, -1), ext1 = cont(Sp.endK, 1);
  const w0 = A(Sp.t0), w1 = A(Sp.t1);
  // markers on the turns out of reach
  const marks = [];
  const mark = (a, i) => { const y = yRun(a), col = i % 3 === 1 ? GREEN : RED, x = cx + Math.cos(a) * (RI + 0.6), z = cz + Math.sin(a) * (RI + 0.6); if (y < bottomY + 20 || y > topY - 15) return; marks.push({ x, y: y + 0.2, z, col, s: 0.9 }); B.add(x - Math.cos(a) * 0.8, y + 1.2, z - Math.sin(a) * 0.8, col, 16, 1.6); };
  for (let i = 1; i < 40; i++) { if (ext1) mark(w1 + i * 0.75, i); if (ext0) mark(w0 - i * 0.75, i); }

  const m = new Mesh(16384), S = new Stone(m, B), far = new Mesh(8192), F = new Stone(far, B);
  const ri = RI - 0.25, ro = RO + 0.05;
  // walked flight
  const railFrom = Sp.startK === 'floor' ? A(0.07) : Sp.startK === 'none' ? w0 + 0.1 : w0, railTo = Sp.endK === 'floor' ? A(0.96) : w1;
  flight(S, cx, cz, { a0: f0, a1: A(1), ri, ro, yAt: yWalk, per: drop / span / 0.19, detail: true, floor: hasFloor ? loY : -1e9, solid: hasFloor ? 3.5 : 0, rail: [Math.max(f0, railFrom), Math.min(A(1), railTo)] });
  if (w0 < A(0)) flight(S, cx, cz, { a0: w0, a1: A(0), ri, ro, yAt: yWalk, per: 8, detail: true, rail: [Math.max(w0, railFrom), A(0)] });
  if (w1 > A(1)) flight(S, cx, cz, { a0: A(1), a1: w1, ri, ro, yAt: yWalk, per: 8, detail: true, rail: [A(1), w1] });
  // and onward
  for (const [s, e, from] of [[-1, ext0, w0], [1, ext1, w1]]) {
    if (!e) continue;
    const near = from + s * 2.2, end = from + e, ord = (p, q) => (p < q ? [p, q] : [q, p]);
    let [p, q] = ord(from, near); flight(S, cx, cz, { a0: p, a1: q, ri, ro, yAt: yRun, per: drop / span / 0.22, detail: true, rail: [p, q] });
    [p, q] = ord(near, end);
    // stop where it leaves the shaft
    const lim = a => { while ((yRun(a) < bottomY + 5 || yRun(a) > topY - 3) && Math.abs(a - near) > 0.5) a -= s * 0.25; return a; };
    if (s > 0) q = lim(q); else p = lim(p);
    flight(F, cx, cz, { a0: p, a1: q, ri, ro, yAt: yRun, per: 7, rail: [p, q], thick: 0.9 });
  }
  // a flight that ends in a doorway may still be echoed by others far off
  if (Sp.bottom === 'none' || Sp.bottom === 'room') {
    const st = (Sp.up ? w0 : w1), s = Sp.up ? -1 : 1, f = a => loY - 26 - Math.abs(a - st) * pitch, [p, q] = s > 0 ? [st + 1, st + TAU * 4] : [st - TAU * 4, st - 1];
    for (let i = 0; i < 20; i++) { const a = st + s * (1.5 + i * 1.1), x = cx + Math.cos(a) * (RI + 0.6), z = cz + Math.sin(a) * (RI + 0.6), col = i % 2 ? COLD : RED; marks.push({ x, y: f(a) + 0.3, z, col, s: 0.9 }); B.add(x, f(a) + 1.5, z, col, 16, 1.4); }
    flight(F, cx, cz, { a0: p, a1: q, ri, ro, yAt: f, per: 7, rail: [p, q], thick: 0.9 });
  }

  // shaft wall, with the doorways cut out
  const holes = Sp.doors.map(d => ({ a: d.a, y: d.y - 0.01, w: d.w, h: d.h }));
  const occ = (a, y) => { // shade beneath each turn
    let best = 9; for (let k = -8; k <= 8; k++) { const aa = a0 + ((((a - a0) % TAU) + TAU) % TAU) + k * TAU; if (aa < w0 + ext0 || aa > w1 + ext1) continue; const dy = y - yRun(aa); if (dy < 0 && -dy < best) best = -dy; }
    return 0.55 + 0.45 * smooth(best / 6);
  };
  S.use('ash', 0.12, 5);
  const n0 = Math.max(bottomY, loY - 16), n1 = Math.min(topY, hiY + 16);
  shaftWall(S, cx, cz, RO, n0, n1, holes, { seg: 96, step: 2, k: occ });
  F.use('ash', 0.1, 8);
  if (bottomY < n0) shaftWall(F, cx, cz, RO, bottomY, n0, [], { seg: 48, step: 6, k: (a, y) => occ(a, y) * smooth((y - bottomY) / 50) });
  if (topY > n1) shaftWall(F, cx, cz, RO, n1, topY, [], { seg: 48, step: 6, k: (a, y) => occ(a, y) * smooth((topY - y) / 50) });

  for (const d of Sp.doors) {
    const side = d.dx > 0 ? 'w' : d.dx < 0 ? 'e' : d.dz > 0 ? 'n' : 's', opp = { w: 'e', e: 'w', n: 's', s: 'n' }[side];
    // stretch the passage back to meet the curve of the wall
    const r = { ...d.near }, ext = -0.8;
    if (side === 'w') r.x0 -= ext; if (side === 'e') r.x1 += ext; if (side === 'n') r.z0 -= ext; if (side === 's') r.z1 += ext;
    chamber(S, r, { [side]: 1, [opp]: 1 });
    const f = d.far;
    if (d.kind === 'shaft') {
      S.use('ashfloor', 0.3, 3.5); annulus(S, f.cx, f.cz, f.y, 0, 4.4, 40, 3);
      S.use('ash', 0.12, 4); shaftWall(S, f.cx, f.cz, 4.3, f.y, f.y + 70, [{ a: d.a + PI, y: f.y - 0.01, w: 4, h: 4 }], { seg: 48, step: 3, k: (a, y) => 1 - smooth((y - f.y - 10) / 50) });
      chamber(S, { x0: f.x0, x1: f.x0 + 1, z0: d.near.z0, z1: d.near.z1, y: f.y, h: 4 }, { w: 1, e: 1 });
      out.glows.push({ x: f.cx, y: f.y + 45, z: f.cz, col: COLD, s: 6, a: 0.5 });
    } else {
      chamber(S, f, { [side]: 1 });
      if (f.w !== d.near.w || f.d !== d.near.d) lintel(S, d, f);
    }
  }
  if (hasFloor) {
    S.use('ashfloor', 0.35, 3.5); annulus(S, cx, cz, loY, 0, RO + 0.1, 72, 8, 1, r => 1 - 0.4 * smooth((r - RO + 5) / 5));
  }
  if (hasHall) {
    // the lip of the shaft and the floor of the hall around it
    const lights = farFlares(out, cx, cz, hiY, 40, 150, 26, L.w + 3);
    for (const l of lights) B.add(l.x, hiY + 0.8, l.z, l.col, 22, 2.2);
    if (Sp.endK === 'hall') { // a lit doorway far across the hall
      const ca = Math.round(Math.cos(A(1))), sa = Math.round(Math.sin(A(1))), x = cx + ca * 52, z = cz + sa * 52;
      B.add(x - ca * 4, hiY + 2, z - sa * 4, WARM, 45, 3);
      out.glows.push({ x, y: hiY + 2.5, z, col: WARM, s: 9, a: 0.35 }, { x, y: hiY + 2, z, col: WARM, s: 3, a: 0.5 });
      m.set(null, '#ffd9a8', { emis: 14 }); m.at(x, hiY, z, Math.atan2(-ca, -sa)); m.quad([-1.3, 0, 0], [2.6, 0, 0], [0, 4.2, 0]); m.pop();
      out.glows.push({ x: x - ca * 8, y: hiY + 0.05, z: z - sa * 8, col: WARM, s: 1, a: 0.5, spill: [ca, sa] });
    }
    F.use('ashfloor', 0.45, 5); annulus(F, cx, cz, hiY, RO, RO + 260, 96, 22, 1, r => 1 - smooth((r - 120) / 140));
    // a worn arris around the mouth
    S.use('ash', 0.3, 3);
    S.grid(96, 1, (i, j) => { const a = i / 96 * TAU, r = RO + j * 0.5, x = cx + Math.cos(a) * r, z = cz + Math.sin(a) * r; return [x, hiY + 0.004, z, 0, 1, 0, x, z, 2.2]; });
  }
  if (!hasFloor) out.glows.push({ x: cx, y: loY - 75, z: cz, col: glowLow, s: 22, a: 0.35, flat: true });
  if (!hasHall) out.glows.push({ x: cx, y: hiY + 70, z: cz, col: COLD, s: 20, a: 0.3, flat: true });
  for (const k of marks) out.glows.push({ ...k, a: 0.9, core: true });
  for (const p of L.props) if (p.name === 'glowstick') { const l = L.lights.find(q => Math.hypot(q.x - p.x, q.z - p.z) < 0.1); if (l) out.glows.push({ x: p.x, y: p.y + 0.1, z: p.z, col: l.col, s: 0.45, a: 0.7, core: true }); }
  out.meshes.push({ m }, { m: far, o: { noShadow: true } });
  out.env = { abyss: [loY - 4, 30, 40, hasHall ? 0.8 : 0.25], deepCol: [0.008, 0.0095, 0.014], vast: [1, 0.4, 0.5, 0.25], fog: 0.014, amb: 0.6 };
  // where the camera may go
  out.air = (x, y, z) => {
    const d = Math.hypot(x - cx, z - cz);
    if (hasHall && y > hiY + 0.2) return true;
    if (d < RO - 0.4) return !hasFloor || y > loY;
    return Sp.doors.some(D => [D.near, D.far].some(r => x > r.x0 + 0.2 && x < r.x1 - 0.2 && z > r.z0 + 0.2 && z < r.z1 - 0.2 && y > r.y && y < r.y + r.h - 0.2)) || Sp.doors.some(D => d < RO + 1.5 && y > D.y && y < D.y + D.h - 0.2 && Math.abs((x - cx) * -D.dz + (z - cz) * D.dx) < 1.8 && (x - cx) * D.dx + (z - cz) * D.dz > 0);
  };
}
function lintel(S, d, f) {
  const n = d.near, y0 = f.y, y1 = f.y + f.h;
  S.use('ash', 0.1, 3.5);
  if (d.dx) { const x = d.dx > 0 ? f.x0 : f.x1, N = [d.dx, 0, 0]; S.q([x, y0, f.z0], [x, y0, n.z0], [x, y1, n.z0], [x, y1, f.z0], N); S.q([x, y0, n.z1], [x, y0, f.z1], [x, y1, f.z1], [x, y1, n.z1], N); S.q([x, y0 + n.h, n.z0], [x, y0 + n.h, n.z1], [x, y1, n.z1], [x, y1, n.z0], N); }
  else { const z = d.dz > 0 ? f.z0 : f.z1, N = [0, 0, d.dz]; S.q([f.x0, y0, z], [n.x0, y0, z], [n.x0, y1, z], [f.x0, y1, z], N); S.q([n.x1, y0, z], [f.x1, y0, z], [f.x1, y1, z], [n.x1, y1, z], N); S.q([n.x0, y0 + n.h, z], [n.x1, y0 + n.h, z], [n.x1, y1, z], [n.x0, y1, z], N); }
}

// Flares burning far out across an endless floor.
function farFlares(out, cx, cz, y, r0, r1, n, seed, col = RED, keep) {
  const R = rng(seed * 7 + 1), list = [];
  for (let i = 0; i < n; i++) {
    const a = i * 2.39996 + R() * 0.4, r = r0 + (r1 - r0) * Math.sqrt((i + R()) / n), x = cx + Math.cos(a) * r, z = cz + Math.sin(a) * r;
    if (keep && !keep(x, z)) continue;
    const g = { x, y: y + 0.15, z, col, s: 1.1 + r * 0.012, a: col === RED ? 1 : 0.5, core: true, flare: true, k: 1 - 0.6 * (r - r0) / (r1 - r0) };
    out.glows.push(g); list.push(g);
  }
  return list;
}

// ------------------------------------------------------------------ pits
function pit(q, out, B) {
  const m = new Mesh(8192), S = new Stone(m, B), R = q.r, depth = 130, ri = R * 0.68, pitch = (R * 1.5) / TAU;
  const yAt = a => -0.05 - (a - q.a0) * pitch;
  for (let i = 0; i < 26; i++) { const a = q.a0 + 0.8 + i * 0.8, y = yAt(a); if (y < -depth + 20) break; const col = i % 3 === 2 ? GREEN : RED, x = q.x + Math.cos(a) * (ri + 0.4), z = q.z + Math.sin(a) * (ri + 0.4); B.add(x, y + 1, z, col, R * 1.3, 1.5); out.glows.push({ x, y: y + 0.2, z, col, s: 0.6, a: 0.9, core: true }); }
  const end = q.a0 + (depth - 10) / pitch;
  flight(S, q.x, q.z, { a0: q.a0, a1: q.a0 + TAU, ri, ro: R + 0.05, yAt, per: 14, detail: true, thick: 0.5, rail: [q.a0 + 0.5, q.a0 + TAU] });
  flight(S, q.x, q.z, { a0: q.a0 + TAU, a1: end, ri, ro: R + 0.05, yAt, per: 7, thick: 0.6, rail: [q.a0 + TAU, end] });
  S.use('ash', 0.12, 5); shaftWall(S, q.x, q.z, R, -depth, 0, [], { seg: 72, step: 4, k: (a, y) => smooth((y + depth) / 50) });
  S.use('ash', 0.3, 3); S.grid(72, 1, (i, j) => { const a = i / 72 * TAU, r = R + j * 0.45, x = q.x + Math.cos(a) * r, z = q.z + Math.sin(a) * r; return [x, 0.004, z, 0, 1, 0, x, z, 2.2]; });
  out.glows.push({ x: q.x, y: -70, z: q.z, col: [0.8, 0.2, 0.12], s: R * 1.6, a: 0.4, flat: true });
  out.meshes.push({ m });
}

// ------------------------------------------------------------------ the Great Hall
function greatHall(L, out, env) {
  const G = L.great, r = G.room, q = L.pits?.[0], cx = q ? q.x : r.cx, cz = q ? q.z : r.cz;
  const B = new Bake((c, x, y, z, nx, ny, nz) => {
    if (y < -0.3) { mixIn(c, COLD, 0.22 * Math.exp(y / 30) * (0.6 + 0.4 * ny)); mixIn(c, [0.6, 0.15, 0.1], 0.4 * smooth(-y / 60) * (0.6 - 0.4 * ny)); return; }
    mixIn(c, COLD, (G.walls ? 0.16 : 0.045) * (0.6 + 0.4 * Math.max(ny, 0)) * (G.walls ? Math.exp(-Math.max(0, y - 4) / 30) : 1));
  });
  for (const l of L.lights) B.add(l.x, l.y, l.z, l.col, l.r * 1.5, l.k * 0.3);
  const m = new Mesh(16384), S = new Stone(m, B);
  const gate = G.gates.find(g => g.nz < 0);
  if (!G.walls) {
    const n = G.lights === 'few' ? 10 : G.lights === 'cold' ? 16 : 30, col = G.lights === 'cold' ? [0.3, 0.45, 1] : RED;
    const list = farFlares(out, r.cx, r.cz, 0, 30, 190, n, L.h, col, (x, z) => (!gate || z < gate.z - 6) && (!q || Math.hypot(x - q.x, z - q.z) > q.r + 8) && Math.hypot(x - r.cx, (z - r.cz) * 0.6) > 22);
    // a receding avenue of markers gives the emptiness its scale
    if (G.lights === 'red') for (let i = 0; i < 9; i++) for (const s of [-1, 1]) { const g = { x: r.cx + s * (16 + i * 1.5), y: 0.15, z: (q ? q.z - q.r - 14 : r.z0) - i * 18, col, s: 1.2 + i * 0.2, a: 1, core: true, flare: true, k: 1 - i * 0.08 }; out.glows.push(g); list.push(g); }
    for (const l of list) B.add(l.x, 0.8, l.z, l.col, 20, 2 * l.k);
    S.use('ashfloor', 0.45, 5);
    annulus(S, cx, cz, 0, q ? q.r : 0, 300, 128, 30, 1, d => 1 - smooth((d - 150) / 140));
  } else {
    for (const [x, z] of [[r.x0 + 3, r.cz - 12], [r.x1 - 3, r.cz + 8], [r.x0 + 3, r.z1 - 8], [r.x1 - 3, r.z0 + 10], [r.cx - 8, r.z0 + 3], [r.cx + 8, r.z0 + 3]]) { B.add(x, 1.5, z, [0.75, 0.85, 1], 34, 1.6); out.glows.push({ x, y: 0.2, z, col: [0.8, 0.9, 1], s: 1.2, a: 1, core: true, flare: true, k: 1 }); }
    S.use('ashfloor', 0.5, 5); S.rect([r.x0, 0, r.z0], [r.w, 0, 0], [0, 0, r.d], [0, 1, 0], 3);
  }
  // walls rising out of sight
  const H = 90, wall = (x0, z0, x1, z1, nx, nz, g) => {
    S.use('ash', 0.1, 6);
    const len = Math.hypot(x1 - x0, z1 - z0), ux = (x1 - x0) / len, uz = (z1 - z0) / len;
    const piece = (s0, s1, y0, y1) => { if (s1 - s0 < 0.01) return; const ni = Math.max(1, Math.ceil((s1 - s0) / 6)), nj = y1 - y0 > 20 ? 12 : 2;
      S.grid(ni, nj, (i, j) => { const s = s0 + (s1 - s0) * i / ni, t = j / nj, y = y0 + (y1 - y0) * (y1 - y0 > 20 ? t * t * 0.8 + t * 0.2 : t); return [x0 + ux * s, y, z0 + uz * s, nx, 0, nz, s, -y, (1 - smooth(y / H)) * (y < 0.1 ? 0.7 : 1)]; }); };
    if (!g) return piece(0, len, 0, H);
    const c = (g.x - x0) * ux + (g.z - z0) * uz; piece(0, c - g.w / 2, 0, H); piece(c + g.w / 2, len, 0, H); piece(c - g.w / 2, c + g.w / 2, g.h, H);
    // the mouth is framed by a deep reveal
    for (const s of [-1, 1]) { const x = g.x + s * (g.w / 2 + 0.6); S.box(x - 0.6, 0, Math.min(g.z, g.z + g.nz * 0.8), x + 0.6, g.h + 1.2, Math.max(g.z, g.z + g.nz * 0.8), 1.6); }
    S.box(g.x - g.w / 2 - 1.2, g.h, Math.min(g.z, g.z + g.nz * 0.8), g.x + g.w / 2 + 1.2, g.h + 1.2, Math.max(g.z, g.z + g.nz * 0.8), 1.6);
  };
  if (G.walls) {
    wall(r.x0, r.z1, r.x1, r.z1, 0, -1, gate); wall(r.x0, r.z0, r.x1, r.z0, 0, 1, G.gates.find(g => g.nz > 0));
    wall(r.x0, r.z0, r.x0, r.z1, 1, 0); wall(r.x1, r.z0, r.x1, r.z1, -1, 0);
  } else if (gate) wall(r.cx - 260, gate.z, r.cx + 260, gate.z, 0, -1, gate);
  out.meshes.push({ m, o: { noShadow: !G.walls } });
  if (q) pit(q, out, B);
  out.env = { abyss: [-1, 40, 60, G.walls ? 0.5 : 1], deepCol: G.lights === 'red' ? [0.011, 0.008, 0.009] : [0.008, 0.0095, 0.014], vast: [1, 0.3, 0.6, 0.3], fog: 0.014, amb: 0.45 };
  out.air = (x, y, z) => {
    if (G.walls ? x > r.x0 + 0.3 && x < r.x1 - 0.3 && z > r.z0 + 0.3 && z < r.z1 - 0.3 : !gate || z < gate.z - 0.3) return true;
    const o = L.roomAt(x, z); return !!o && !o.own && y < o.y + o.h - 0.15;
  };
}

// ------------------------------------------------------------------ other open and round rooms
function roundRoom(L, r, out) {
  const R = r.round + 0.3, shaft = !!r.shaft, door = r.doors[0];
  const B = new Bake((c, x, y, z, nx, ny) => { if (shaft) mixIn(c, COLD, (0.12 + 0.5 * smooth(y / 60)) * (1 - smooth((y - 90) / 60)) * (0.7 + 0.3 * ny)); });
  for (const l of L.lights) B.add(l.x, l.y, l.z, l.col, l.r * 1.4, l.k * 0.5);
  const m = new Mesh(8192), S = new Stone(m, B);
  if (shaft) {
    const a0 = PI / 2 + 0.9, pitch = 16 / TAU, yAt = a => (a - a0) * pitch, ri = R - 3.6;
    B.add(r.cx, 6, r.cz, [0.5, 0.65, 1], 22, 0.7);
    const s0 = a0 + 5 / pitch;
    for (let i = 1; i < 22; i++) { const a = s0 + i * 1.1, y = yAt(a), col = i % 2 ? GREEN : RED, x = r.cx + Math.cos(a) * (ri + 0.3), z = r.cz + Math.sin(a) * (ri + 0.3); B.add(x, y + 1, z, col, 9, 0.9); out.glows.push({ x, y: y + 0.2, z, col, s: 0.7, a: 0.9, core: true }); }
    // the stair begins overhead, out of reach
    flight(S, r.cx, r.cz, { a0: s0, a1: s0 + TAU, ri, ro: R + 0.05, yAt, per: 12, detail: true, thick: 0.6, rail: [s0, s0 + TAU] });
    flight(S, r.cx, r.cz, { a0: s0 + TAU, a1: a0 + 140 / pitch, ri, ro: R + 0.05, yAt, per: 7, thick: 0.7, rail: [s0 + TAU, a0 + 140 / pitch] });
    S.use('ash', 0.12, 5);
    shaftWall(S, r.cx, r.cz, R, 0, 150, [{ a: PI / 2, y: -0.01, w: 4, h: 3.4 }], { seg: 80, step: 4, k: (a, y) => 1 - smooth((y - 80) / 70) });
    chamber(S, { x0: Math.floor(r.cx) - 2, x1: Math.floor(r.cx) + 2, z0: r.cz + R - 0.6, z1: r.z1, y: 0, h: 3.4 }, { n: 1, s: 1 });
    out.mouth = { x: r.cx, y: 60, z: r.cz, r: R };
  }
  S.use('ashfloor', 0.35, 3.5); annulus(S, r.cx, r.cz, 0, 0, R + 0.1, 64, 6, 1, d => (shaft ? 1 - 0.4 * smooth((d - R + 4) / 4) : 1));
  if (!shaft) {
    // a lone disc of stone adrift in the dark
    S.use('ash', 0.1, 4);
    S.grid(64, 4, (i, j) => { const a = i / 64 * TAU, t = j / 4, rr = (R + 0.1) * (1 - t * t * 0.9), y = -t * 9 - (j ? 0.6 : 0); return [r.cx + Math.cos(a) * rr, y, r.cz + Math.sin(a) * rr, Math.cos(a), -0.3, Math.sin(a), a * R, -y, 1]; });
    if (door) { S.use('ashfloor', 0.3, 3.5); S.rect([Math.floor(r.cx) - 2, 0, r.cz + R - 1], [4, 0, 0], [0, 0, r.z1 - (r.cz + R - 1)], [0, 1, 0], 2); }
  }
  out.meshes.push({ m });
  if (shaft) { out.env = { abyss: [-1, 30, 60, 0.2], deepCol: [0.008, 0.01, 0.015], vast: [1, 0.4, 0.5, 0.2], fog: 0.014, amb: 0.7 }; out.air = (x, y, z) => Math.hypot(x - r.cx, z - r.cz) < R - 0.4 || (!!L.roomAt(x, z) && L.roomAt(x, z) !== r && y < L.roomAt(x, z).h - 0.15) || (Math.abs(x - r.cx) < 1.8 && z > r.cz && y < 3.2); }
}

// Open floors that run off into the dark: the plateau of Exploration #5 and boundless halls.
function plateau(L, rooms, out, env) {
  const x0 = Math.min(...rooms.map(r => r.x0)), x1 = Math.max(...rooms.map(r => r.x1)), z0 = Math.min(...rooms.map(r => r.z0)), z1 = Math.max(...rooms.map(r => r.z1));
  const edge = L.kind === 'run', cx = (x0 + x1) / 2;
  const B = new Bake((c, x, y, z, nx, ny) => mixIn(c, COLD, 0.07 * (0.6 + 0.4 * Math.max(ny, 0))));
  for (const l of L.lights) B.add(l.x, l.y, l.z, l.col, l.r * 1.5, l.k * 0.5);
  const m = new Mesh(8192), S = new Stone(m, B);
  if (edge) {
    // twelve flares set out in a ring, and the brink beyond them
    for (let i = 0; i < 12; i++) { const a = i / 12 * TAU, x = cx + Math.cos(a) * 34, z = (z0 + z1) / 2 + 6 + Math.sin(a) * 30; if (z < z0 + 4 || z > z1 - 4) continue; B.add(x, 0.8, z, RED, 20, 1.8); out.glows.push({ x, y: 0.15, z, col: RED, s: 1.3, a: 1, core: true, flare: true, k: 1 }); }
    for (const l of farFlares(out, cx, (z0 + z1) / 2, 0, 60, 170, 24, 5, RED, (x, z) => z > z0 + 8 && z < z1 - 8)) B.add(l.x, 0.8, l.z, RED, 20, 1.6);
  } else for (const l of farFlares(out, cx, (z0 + z1) / 2, 0, 35, 150, 22, 9, [0.4, 0.6, 1])) B.add(l.x, 0.8, l.z, l.col, 20, 1.5);
  const E = 220, za = edge ? z0 : z0 - E, zb = edge ? z1 : z1 + E;
  S.use('ashfloor', 0.45, 5);
  const ni = 60, nj = Math.ceil((zb - za) / 6);
  S.grid(ni, nj, (i, j) => { const u = i / ni * 2 - 1, x = cx + Math.sign(u) * (Math.abs(u) ** 1.6) * E, z = za + (zb - za) * j / nj; return [x, -0.002, z, 0, 1, 0, x, z, Math.max(0, 1 - smooth((Math.abs(x - cx) - 100) / 110) - (edge ? 0 : smooth((Math.max(z0 - z, z - z1) - 100) / 110)))]; });
  if (edge) {
    S.use('ash', 0.2, 5);
    S.grid(ni, 1, (i, j) => { const u = i / ni * 2 - 1, x = cx + Math.sign(u) * (Math.abs(u) ** 1.6) * E; return [x, 0.005, z0 + j * 0.25, 0, 1, 0, x, z0, 2 * (1 - smooth((Math.abs(x - cx) - 60) / 100))]; });
    S.grid(20, 4, (i, j) => { const x = cx + (i / 20 * 2 - 1) * E, y = -j * 15; return [x, y, z0, 0, 0, -1, x, -y, 1 - j / 4]; });
    // the wall the corridor comes out of
    const prev = L.rooms.filter(r => !r.open && Math.abs(r.z0 - z1) < 0.1)[0];
    if (prev) for (const [a, b, y] of [[cx - E, prev.x0, 0], [prev.x1, cx + E, 0], [prev.x0, prev.x1, prev.h]]) S.rect([a, y, z1], [b - a, 0, 0], [0, 80 - y, 0], [0, 0, -1], 12);
    out.glows.push({ x: cx, y: -50, z: z0 - 30, col: [0.3, 0.4, 0.8], s: 70, a: 0.3, flat: true });
  }
  out.meshes.push({ m, o: { noShadow: true } });
  out.env = { abyss: [-1, 40, 60, 0.9], deepCol: [0.008, 0.0095, 0.014], vast: [1, 0.3, 0.8, 0.3], fog: Math.min(env.fog[0], 0.016), amb: 0.7 };
  out.air = (x, y, z) => { const o = L.roomAt(x, z); if (o && !o.open) return y < o.h - 0.15; return edge ? z < zb - 0.3 : z > z0 - 60; };
}

// Tall enclosed chambers of ash, faintly lit so that their size can be felt.
function greatRooms(L, rooms, out, env) {
  const col = env.name === 'red' ? [0.9, 0.3, 0.25] : env.name === 'vhs' ? [0.6, 0.6, 0.6] : COLD;
  const B = new Bake((c, x, y, z, nx, ny, nz) => mixIn(c, col, 0.13 * (0.55 + 0.45 * ny + 0.3 * (nx * 0.7 + nz * 0.4)) * Math.exp(-Math.max(0, y - 6) / 28)));
  for (const l of L.lights) B.add(l.x, l.y, l.z, l.col, l.r * 1.4, l.k * 0.4);
  for (const a of L.arches || []) B.add(a.x - a.dx * 8, 3, a.z - a.dz * 8, col, 40, 2.2).add(a.x + a.dx * 6, 14, a.z + a.dz * 6, col, 40, 1.6);
  const m = new Mesh(8192), S = new Stone(m, B);
  for (const r of rooms) {
    const H = Math.max(r.h, 30), cell = (i, j) => L.at(i + 0.5, j + 0.5) === r.i;
    S.use('ashfloor', 0.4, 4);
    for (let j = r.z0; j < r.z1; j += 2) for (let i = r.x0; i < r.x1; i += 2) {
      const w = Math.min(2, r.x1 - i), d = Math.min(2, r.z1 - j);
      if (cell(i, j) && cell(i + w - 1, j + d - 1) && cell(i, j + d - 1) && cell(i + w - 1, j)) S.rect([i, r.y, j], [w, 0, 0], [0, 0, d], [0, 1, 0], 2);
      else for (let b = 0; b < d; b++) for (let a = 0; a < w; a++) if (cell(i + a, j + b)) S.rect([i + a, r.y, j + b], [1, 0, 0], [0, 0, 1], [0, 1, 0], 1);
    }
    S.use('ash', 0.12, 5);
    const rows = [0, 1.5, 4, 8, 14, 22, 34, 50, 80].filter(y => y < H).concat(H);
    for (const [dx, dz] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
      const A0 = dx ? r.x0 : r.z0, A1 = dx ? r.x1 : r.z1, B0 = dx ? r.z0 : r.x0, B1 = dx ? r.z1 : r.x1;
      for (let a = A0; a < A1; a++) {
        let run = null;
        const flush = () => {
          if (!run) return;
          const e = a + (dx + dz > 0 ? 1 : 0), ys = [run.y, ...rows.filter(y => y > run.y + 0.5)], n = Math.ceil((run.b1 - run.b0) / 3), { b0, b1 } = run;
          S.grid(n, ys.length - 1, (i, j) => { const s = b0 + (b1 - b0) * i / n, y = ys[j]; return [dx ? e : s, r.y + y, dx ? s : e, -dx, 0, -dz, s, -y, (j === 0 && !run.y ? 0.7 : 1) * (1 - smooth((y - H * 0.5) / (H * 0.5)))]; });
          run = null;
        };
        for (let b = B0; b <= B1; b++) {
          const i = dx ? a : b, j = dx ? b : a; let y = -1;
          if (b < B1 && cell(i, j)) { const o = L.roomAt(i + dx + 0.5, j + dz + 0.5); if (!o) y = 0; else if (o !== r && !o.open && o.h < H) y = o.h; }
          if (run && run.y !== y) flush();
          if (y >= 0) { if (run) run.b1 = b + 1; else run = { y, b0: b, b1: b + 1 }; }
        }
      }
    }
  }
  for (const a of L.arches || []) arch(S, a);
  out.meshes.push({ m });
  out.env ||= { abyss: [-1, 40, 60, 0.35], deepCol: env.name === 'red' ? [0.014, 0.004, 0.004] : [0.008, 0.0095, 0.014], vast: [1, 0.35, 0.6, 0.2], fog: Math.min(env.fog[0], 0.024), amb: 0.9 };
}
// A freestanding arch whose crown is lost overhead.
function arch(S, a) {
  const { x, z, dx, dz, w, h, t, d } = a, px = -dz, pz = dx;
  const P = (u, y, v) => [x + px * u + dx * v, y, z + pz * u + dz * v], N = (u, y, v) => [px * u + dx * v, y, pz * u + dz * v];
  const spring = h - w, n = 16;
  // inner and outer outlines from the left foot over the crown to the right foot
  const line = r => { const o = [[-r, 0], [-r, spring * 0.5]]; for (let i = 0; i <= n; i++) { const g = PI - i / n * PI; o.push([Math.cos(g) * r, spring + Math.sin(g) * r]); } o.push([r, spring * 0.5], [r, 0]); return o; };
  const I = line(w), O = line(w + t);
  S.use('ash', 0.15, 5);
  const k = y => 1.3 - 0.8 * smooth((y - 10) / 30);
  for (const s of [-1, 1]) { const b = S.m.n; S.grid(I.length - 1, 1, (i, j) => { const p = (j ? O : I)[i]; return [...P(p[0], p[1], s * d), ...N(0, 0, s), p[0], -p[1], k(p[1])]; }); S.m.rim(b, 40, t, 12, d * 2, I.length - 1, 1); }
  for (const [Ln, sg] of [[I, -1], [O, 1]]) { const b = S.m.n; S.grid(Ln.length - 1, 1, (i, j) => { const p = Ln[i], q = Ln[Math.min(i + 1, Ln.length - 1)], o = Ln[Math.max(i - 1, 0)], tu = q[0] - o[0], ty = q[1] - o[1], l = Math.hypot(tu, ty) || 1; return [...P(p[0], p[1], (j * 2 - 1) * d), ...N(-ty / l * sg, tu / l * sg, 0), i * 2, j * d * 2, k(p[1]) * (sg < 0 ? 0.7 : 1.2)]; }); S.m.rim(b, 40, d * 2, 12, t, Ln.length - 1, 1); }
}

// Doors without handles lining the passages.
function doors(L, out) {
  out.doors = [];
  const R = rng(L.w * 13 + L.h);
  for (const r of L.rooms) {
    if (r.isDoor || r.style !== 'ash') continue;
    const sides = [[r.x0, r.z0, 1, 0, r.w, 0, 1], [r.x0, r.z1, 1, 0, r.w, 0, -1], [r.x0, r.z0, 0, 1, r.d, 1, 0], [r.x1, r.z0, 0, 1, r.d, -1, 0]];
    for (const [x, z, ax, az, len, nx, nz] of sides) {
      if (len < 4) continue;
      const n = Math.floor((len - 1) / 2.6);
      for (let i = 0; i < n; i++) {
        const s = (i + 0.5) * len / n, px = x + ax * s, pz = z + az * s;
        if ([-1, 0, 1].some(k => L.at(px + ax * k - nx * 0.5, pz + az * k - nz * 0.5) >= 0 || L.at(px + ax * k + nx * 0.5, pz + az * k + nz * 0.5) < 0)) continue;
        if (L.props.some(p => Math.hypot(p.x - px, p.z - pz) < 1.5)) continue;
        out.doors.push({ x: px, y: r.y, z: pz, yaw: Math.atan2(nx, nz), ajar: R() < 0.3 ? R.range(0.3, 1.2) : 0 });
      }
    }
  }
}

export function buildVast(L, env, q = {}) {
  shaped = !!q.surf;
  const out = { meshes: [], glows: [], env: null, air: null, doors: [], mouth: null };
  if (L.spiral) spiral(L, out, env);
  else if (L.great) greatHall(L, out, env);
  else {
    for (const r of L.rooms) if (r.round && (r.shaft || r.open) && r.style === 'ash') { r.own = true; roundRoom(L, r, out); }
    const open = L.rooms.filter(r => r.open && !r.void && !r.own && !r.round);
    if (open.length) { for (const r of open) r.own = true; plateau(L, open, out, env); }
    const tall = L.rooms.filter(r => r.style === 'ash' && !r.own && !r.open && !r.corr && !r.isDoor && !r.pit && r.h >= 12 && Math.min(r.w, r.d) >= 12);
    if (tall.length && env.dark) { for (const r of tall) r.own = true; greatRooms(L, tall, out, env); }
    for (const q of L.pits || []) { const B = new Bake((c, x, y) => mixIn(c, COLD, 0.3 * Math.exp(y / 30))); pit(q, out, B); }
  }
  if (L.spec?.doors) doors(L, out);
  // every flare set down in the dark burns
  for (const p of L.props) if (p.name === 'flare') out.glows.push({ x: p.x, y: p.y + 0.12, z: p.z, col: RED, s: 1, a: 1, core: true, flare: true, k: 1, near: true });
  return out;
}

// A door of the labyrinth and the black behind it.
export function doorMeshes(R) {
  const f = new Mesh(64), d = new Mesh(64); if (R.q.surf) { f.shaped(0.4); d.shaped(0.4); }
  f.set(null, '#000000', { rough: 1 }); f.quad([-0.6, 0, 0.015], [1.2, 0, 0], [0, 2.4, 0]);
  f.set('ash', undefined, { gain: 3.2 }); f.box(-0.72, 0, 0, -0.6, 2.52, 0.08, 20); f.box(0.6, 0, 0, 0.72, 2.52, 0.08, 20); f.box(-0.72, 2.4, 0, 0.72, 2.52, 0.08, 16);
  d.set('ash', undefined, { gain: 2.6 }); d.box(0, 0, -0.03, 1.18, 2.38, 0.03, 0);
  d.set('ash', undefined, { gain: 1.8 }); d.box(0.15, 0.2, 0.03, 1.03, 1.05, 0.04, 16); d.box(0.15, 1.25, 0.03, 1.03, 2.2, 0.04, 16);
  return { frame: R.mesh(f), leaf: R.mesh(d) };
}
