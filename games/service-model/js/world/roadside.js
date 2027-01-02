// What lines a road through a country that has been left behind.
import { fbm, lerp, clamp, Nat, CARDS, scalec, MAT, card } from './build.js';
import { rng } from '../util.js';

const PI = Math.PI, Q = PI / 2;
const seedOf = (x, z) => (Math.abs(Math.round(x * 73.1 + z * 191.7)) % 100000) + 11;

// Walk a polyline in fixed steps: fn(x, z, heading, distance, index).
export function route(pts) {
  const D = [0]; for (let i = 1; i < pts.length; i++) D.push(D[i - 1] + Math.hypot(pts[i][0] - pts[i - 1][0], pts[i][1] - pts[i - 1][1]));
  const len = D[D.length - 1];
  // `off` is to the right of travel, as in alongPath
  const at = (d, off = 0) => {
    d = clamp(d, 0, len); let lo = 0, hi = D.length - 1; while (hi - lo > 1) { const m = (lo + hi) >> 1; if (D[m] <= d) lo = m; else hi = m; }
    const [ax, az] = pts[lo], [bx, bz] = pts[hi], l = D[hi] - D[lo] || 1, u = (d - D[lo]) / l, dx = (bx - ax) / l, dz = (bz - az) / l;
    return [ax + (bx - ax) * u - dz * off, az + (bz - az) * u + dx * off, Math.atan2(dx, dz)];
  };
  const each = (step, fn, from = 0, to = len) => { for (let d = from, i = 0; d <= to; d += step, i++) fn(...at(d), d, i); };
  // distance along the route nearest a point
  const near = (x, z) => { let b = 1e9, o = 0; pts.forEach((p, i) => { const q = Math.hypot(p[0] - x, p[1] - z); if (q < b) { b = q; o = D[i]; } }); return o; };
  return { pts, len, at, each, near };
}
// heading that faces the road from offset `off`
export const inward = (a, off) => a + (off > 0 ? Q : -Q);

// A sagging cable.
export function cable(W, a, b, sag = 1, r = 0.025) {
  if (!W.geo) return;
  const n = W.det > 1 ? 8 : 4, P = [];
  for (let i = 0; i <= n; i++) { const t = i / n; P.push([lerp(a[0], b[0], t), lerp(a[1], b[1], t) - sag * 4 * t * (1 - t), lerp(a[2], b[2], t)]); }
  W.set(W.m(a[0], a[2]), ['rubber', '#141414']).tube(P, r, r, 3);
}

// Timber poles carrying wires along one side of a route.
export function poles(W, R, off, o = {}) {
  const r = rng(o.seed || 5), h = o.h || 8; let prev = null;
  R.each(o.gap || 32, (x0, z0, a, d) => {
    const [x, z] = R.at(d, off), lean = r.range(-1, 1) * (o.lean ?? 0.04), cut = r() < (o.cut ?? 0.15);
    if (o.ok && !o.ok(x, z)) { prev = null; return; }
    const y = W.y(x, z), cx = Math.cos(a), cz = -Math.sin(a), top = [x + Math.sin(a) * lean * h, y + h, z + Math.cos(a) * lean * h];
    W.post(x, z, 0.2).cam = false;
    const ends = [-0.9, 0.9].map(u => [top[0] + cx * u, top[1] - 0.4, top[2] + cz * u]);
    if (W.geo) {
      const m = W.set(W.m(x, z), ['bark', '#5a4c40']);
      m.tube([[x, y - 0.5, z], top], 0.17, 0.11, 6);
      m.beam([top[0] - cx * 1.1, top[1] - 0.6, top[2] - cz * 1.1], [top[0] + cx * 1.1, top[1] - 0.6, top[2] + cz * 1.1], 0.12);
      if (W.det > 1) { W.set(m, ['gloss', '#b8c0b8']); for (const e of ends) m.box(e[0] - 0.06, e[1] - 0.15, e[2] - 0.06, e[0] + 0.06, e[1] + 0.05, e[2] + 0.06); }
    }
    if (prev && W.det) ends.forEach((e, i) => {
      if (cut && i) { const mid = [lerp(prev[i][0], e[0], 0.3), 0, lerp(prev[i][2], e[2], 0.3)]; mid[1] = W.y(mid[0], mid[2]) + 0.05; cable(W, prev[i], mid, 1.2); }
      else cable(W, prev[i], e, 0.9 + i * 0.3);
    });
    prev = ends;
  }, o.from, o.to);
}

// A steel crash barrier, bent and broken in places.
export function guardrail(W, R, off, from, to, o = {}) {
  const r = rng(seedOf(from, off));
  for (let d = from; d < to; d += 4) {
    const k = r(), [ax, az] = R.at(d, off), [bx, bz] = R.at(d + 4, off);
    if (k < (o.gone ?? 0.12)) continue;
    const ay = W.y(ax, az), by = W.y(bx, bz), drop = k < 0.25 ? 0.4 : 0;
    if (W.geo) {
      const m = W.m(ax, az);
      W.set(m, ['iron', '#4a4c4e']).box(ax - 0.06, ay - 0.3, az - 0.06, ax + 0.06, ay + 0.8, az + 0.06, 'd');
      W.set(m, k > 0.7 ? ['rust', '#7a6c60'] : ['metal', '#8a8c8e']).beam([ax, ay + 0.65, az], [bx, by + 0.65 - drop, bz], 0.06, 0.3);
    }
    if (o.solid) W.obox((ax + bx) / 2, (az + bz) / 2, 4, 0.2, Math.atan2(-(bz - az), bx - ax), ay + 0.8).cam = false;
  }
}

// Kerbs and broken pavement either side of a street.
export function pavement(W, R, hw, w = 3, o = {}) {
  if (!W.geo) return;
  const r = rng(o.seed || 9), col = o.col || '#6e6a64';
  for (const s of [-1, 1]) for (let d = o.from || 0; d < (o.to ?? R.len); d += 3) {
    const k = r(), [ax, az] = R.at(d, s * hw), [bx, bz] = R.at(d + 3, s * hw), [cx, cz] = R.at(d + 3, s * (hw + w)), [ex, ez] = R.at(d, s * (hw + w));
    if (k < (o.gone ?? 0.15) || (o.ok && !o.ok(ax, az))) continue;
    const y = (o.y ?? W.y(ax, az)) + 0.14, m = W.m(ax, az, 1), j = k > 0.8 ? 0.05 : 0;
    const P = [[ax, y, az], [bx, y - j, bz], [cx, y - j, cz], [ex, y, ez]]; if (s > 0) P.reverse();
    m.set(scalec(col, 0.85 + k * 0.25), MAT.paving); m.quad(...P, [0, 1, 0]);
    m.set('#8a867e', MAT.concrete);
    const A = [ax, y - 0.3, az], B = [bx, y - 0.3, bz], C = [bx, y - j, bz], D = [ax, y, az];
    if (s > 0) m.quad(B, A, D, C); else m.quad(A, B, C, D);
  }
}

// A mound of fallen masonry with broken slabs in it.
export function rubble(W, x, z, R = 3, o = {}) {
  const y = o.y ?? W.y(x, z), h = o.h ?? R * 0.4, seed = seedOf(x, z);
  if (o.solid !== false && R > 1.5) { const p = W.post(x, z, R * 0.7, y + h); if (h < 2.5) p.cam = false; }
  if (!W.geo) return;
  const r = rng(seed), m = W.m(x, z), col = o.col || '#7a746c';
  m.set(scalec(col, 0.8), MAT.rubble); Nat.lump(m, x, y - h * 0.1, z, R, h, R * r.range(0.8, 1.1), seed % 97, W.det > 1 ? 12 : 8, W.det > 1 ? 7 : 5, 0.4);
  const n = Math.round((W.det > 1 ? 3 : W.det ? 1 : 0.4) * R);
  for (let i = 0; i < n; i++) {
    const a = r() * 6.283, d = R * r.range(0.2, 1.15), s = r.range(0.15, 0.5) * Math.min(1.6, 0.6 + R * 0.25);
    m.set(scalec(o.brick && i % 2 ? '#6e5446' : col, r.range(0.65, 0.95)), o.brick && i % 2 ? MAT.brick : MAT.concrete);
    m.at(x + Math.cos(a) * d, y + h * Math.max(0, 1 - (d / R) ** 2) * 0.85, z + Math.sin(a) * d, r() * 6, 1, r.range(-0.7, 0.7), r.range(-0.7, 0.7));
    if (i % 4 === 0) m.box(-s * 2.2, -s * 0.2, -s * 1.5, s * 2.2, s * 0.2, s * 1.5); else m.box(-s, -s * 0.6, -s * 0.8, s, s * 0.6, s * 0.8, 'd');
    m.pop();
  }
}

// One wall in a local frame, facing +z, pierced by openings [u0, u1, v0, v1].
function pierced(m, L, h, t, holes, top) {
  const cuts = [...new Set([-L / 2, L / 2, ...holes.flatMap(q => [q[0], q[1]])])].sort((a, b) => a - b);
  for (let i = 0; i < cuts.length - 1; i++) {
    const a = cuts[i], b = cuts[i + 1]; if (b - a < 0.01) continue;
    const H = top ? Math.min(h, top((a + b) / 2)) : h; if (H <= 0.1) continue;
    let v = -0.6;
    for (const q of holes.filter(q => q[0] <= a + 0.01 && q[1] >= b - 0.01).sort((p, q) => p[2] - q[2])) {
      if (q[2] > v) m.box(a, v, -t, b, Math.min(q[2], H), 0, 'd', v < 0 ? 0.7 : 1);
      v = q[3]; if (v >= H) break;
    }
    if (v < H) m.box(a, v, -t, b, H, 0, 'd', v < 0 ? 0.7 : 1);
  }
}

const WALLS = [['brick', '#7e6254'], ['redbrick', '#7c5c50'], ['peel', '#847e74'], ['plaster', '#8a8478'], ['mossbrick', '#7c766c'], ['peel', '#7e7a6e']];
// A suburban house, front facing ry. `ruin` 0..1 takes the roof, then the walls.
export function house(W, x, z, ry, o = {}) {
  const r = rng(o.seed || seedOf(x, z)), w = o.w || r.range(7, 10), d = o.d || r.range(6.5, 8), floors = o.floors || (r() < 0.7 ? 2 : 1), fh = 2.9, h = floors * fh;
  const ruin = o.ruin ?? r.range(0.2, 0.9), burnt = o.burnt ?? r() < 0.25, y = o.y ?? W.y(x, z);
  let wall = o.s || r.pick(WALLS); if (burnt) wall = [wall[0], scalec(wall[1], 0.55)];
  const door = r.pick([-1, 0, 1]) * w * 0.25, side = r() < 0.5 ? 1 : -1, rh = d * 0.36;
  if (o.solid !== false) W.obox(x, z, w, d, ry, y + h);
  if (!W.geo) return { w, d, h };
  const m = W.m(x, z), det = W.det, frame = ['paint', burnt ? '#2a2622' : '#b8b2a4'], timber = ['wood', burnt ? '#1e1a18' : '#4a3a2c'];
  m.at(x, y, z, ry);
  const sd = r() * 50;
  const top = (u, k) => (ruin < 0.55 ? h : h * clamp(1.25 - (ruin - 0.55) * 2.2 * (0.5 + 0.5 * side * u / (w / 2)) - (fbm(u * 0.4 + sd, k * 7, 2) - 0.5) * 1.2, 0.25, 1));
  const faces = [[0, d / 2, 0, w, 1], [w / 2, 0, Q, d - 0.6, 0], [0, -d / 2, PI, w, 0], [-w / 2, 0, -Q, d - 0.6, 0]];
  faces.forEach(([fx, fz, fa, L, front], k) => {
    m.at(fx, 0, fz, fa);
    const holes = [], n = L > 7 ? 3 : 2;
    for (let f = 0; f < floors; f++) for (let i = 0; i < n; i++) {
      const u = (i - (n - 1) / 2) * (L / (n + 0.3)), v = f * fh;
      if (front && !f && Math.abs(u - door) < L / (n + 0.3) / 2) holes.push([u - 0.55, u + 0.55, 0, 2.2, 1]);
      else holes.push([u - 0.65, u + 0.65, v + 0.9, v + 2.3]);
    }
    W.set(m, wall); pierced(m, L, h, 0.3, holes, u => top(k === 2 ? -u : u, k));
    if (det > 1 || (det && front)) for (const [a, b, c, e, isDoor] of holes) {
      if (e > top(k === 2 ? -(a + b) / 2 : (a + b) / 2, k)) continue;
      W.set(m, ['concrete', '#8a867e']).box(a - 0.1, e, -0.3, b + 0.1, e + 0.18, 0.04);
      if (isDoor) { W.set(m, ['concrete', '#7a766e']).box(a - 0.3, -0.3, 0, b + 0.3, 0.15, 0.7, 'd'); if (r() < 0.6) { m.at(a, 0, -0.15, -r.range(0.3, 1.4)); W.set(m, ['paint', r.pick(['#4a5a4a', '#6a3a30', '#3a4a5a'])]).box(0, 0.1, -0.03, 1.05, 2.15, 0.03); m.pop(); } continue; }
      W.set(m, ['concrete', '#8a867e']).box(a - 0.08, c - 0.08, -0.3, b + 0.08, c, 0.1);
      const q = r();
      if (q < 0.2) { W.set(m, ['planks', '#6a5a48']); for (let v = c + 0.1; v < e - 0.2; v += 0.45) m.box(a - 0.1, v, 0.02, b + 0.1, v + 0.3, 0.06, 'b'); }
      else if (q < 0.75) { W.set(m, frame); m.box((a + b) / 2 - 0.03, c, -0.18, (a + b) / 2 + 0.03, e, -0.12); m.box(a, (c + e) / 2 - 0.03, -0.18, b, (c + e) / 2 + 0.03, -0.12); }
    }
    m.pop();
  });
  // a dim inside
  W.set(m, ['plaster', '#3a3632']).top(-w / 2, -d / 2, w / 2, d / 2, 0.12);
  if (floors > 1) W.set(m, timber).box(-w / 2 + 0.3, fh - 0.2, -d / 2 + 0.3, ruin > 0.6 ? 0 : w / 2 - 0.3, fh, d / 2 - 0.3);
  W.set(m, ['plaster', '#4a4640']).box(-w / 2 + 0.3, 0, -0.6, w / 2 - 0.3, Math.min(h, top(0, 0)) - 0.2, -0.45);
  // gables and roof
  const keep = ruin < 0.55 ? 1 : 0;
  for (const s of [-1, 1]) if (top(s * w / 2, 1) > h - 0.3) { m.at(s * w / 2, h, 0, s * Q); W.set(m, wall).prism([[-d / 2, 0], [d / 2, 0], [0, rh]], -0.3, 0); m.pop(); }
  const roofS = ['slate', r.pick(['#4a4c52', '#5a4a44', '#44464a'])], bays = Math.round(w / 1.2), lost = burnt ? 1 : ruin * 1.3;
  if (keep || ruin < 0.7) for (const s of [-1, 1]) for (let i = 0; i < bays; i++) {
    const a = -w / 2 - 0.3 + (w + 0.6) * i / bays, b = a + (w + 0.6) / bays, gone = fbm(i * 0.5 + sd, s * 3, 2) < lost - 0.1;
    const eave = [s * (d / 2 + 0.4), h - 0.28], ridge = [0, h + rh + 0.05];
    if (top(a, 0) < h - 0.5) continue;
    if (!gone) {
      W.set(m, roofS); const P = [[a, eave[1], eave[0]], [b, eave[1], eave[0]], [b, ridge[1], 0], [a, ridge[1], 0]]; if (s < 0) P.reverse();
      m.quad(...P); m.quad(P[3], P[2], P[1], P[0]);
    } else if (det && r() < 0.8) W.set(m, timber).beam([a, eave[1] + 0.1, eave[0] * 0.92], [a + (r() < 0.2 ? 0.6 : 0), r() < 0.2 ? h - 1 : ridge[1] - 0.1, 0], 0.1, 0.16);
  }
  if (keep) W.set(m, roofS).box(-w / 2 - 0.3, h + rh - 0.05, -0.12, w / 2 + 0.3, h + rh + 0.12, 0.12);
  const cx = -side * (w / 2 - 0.5);
  W.set(m, ['brick', burnt ? '#4a403a' : '#7a5e50']).box(cx - 0.45, 0, -0.6, cx + 0.45, h + rh + 0.9, 0.6, 'd');
  W.set(m, ['concrete', '#6e6a64']).box(cx - 0.55, h + rh + 0.9, -0.7, cx + 0.55, h + rh + 1.05, 0.7);
  if (det) {
    W.set(m, ['concrete', '#8a5440']); for (const q of [-0.3, 0.3]) m.cyl(cx, h + rh + 1.05, q, 0.16, 0.12, 0.5, 7);
    if (keep && !burnt) {
      W.set(m, ['iron', '#3a3a3a']);
      for (const s of [-1, 1]) { m.beam([-w / 2 - 0.3, h - 0.32, s * (d / 2 + 0.42)], [w / 2 + 0.3, h - 0.32, s * (d / 2 + 0.42)], 0.12); m.tube([[w / 2 - 0.2, h - 0.32, s * (d / 2 + 0.42)], [w / 2 - 0.2, h - 0.7, s * (d / 2 + 0.1)], [w / 2 - 0.2, 0.1, s * (d / 2 + 0.1)]], 0.05, 0.05, 5); }
      m.beam([-cx * 0.5, h + rh, 0], [-cx * 0.5, h + rh + 1.8, 0], 0.04); for (let i = 0; i < 4; i++) m.beam([-cx * 0.5 - 0.5 + i * 0.3, h + rh + 1.6, -0.4 + i * 0.06], [-cx * 0.5 - 0.5 + i * 0.3, h + rh + 1.6, 0.4 - i * 0.06], 0.025);
      m.beam([-cx * 0.5 - 0.6, h + rh + 1.6, 0], [-cx * 0.5 + 0.6, h + rh + 1.6, 0], 0.03);
    }
  }
  if (o.ivy !== false && det && !burnt) for (let i = 0; i < 2; i++) if (r() < 0.5) { const u = r.range(-w / 3, w / 3), ih = Math.min(top(u, 0), r.range(2.5, 5)); card(m, 'ivy', u, top(u, 0) - ih / 2, d / 2 + 0.08, ih * 0.67, ih, 0, { mat: MAT.leaf, flip: r() < 0.5 }); }
  m.pop();
  if (ruin > 0.55) rubble(W, x + Math.cos(ry) * side * w * 0.4, z - Math.sin(ry) * side * w * 0.4, 2.6, { y, solid: false, brick: true });
  return { w, d, h };
}

// A front garden: low wall or pickets with a gap for the path.
export function garden(W, x, z, ry, w, depth, o = {}) {
  if (!W.geo) return;
  const r = rng(seedOf(z, x)), m = W.m(x, z), y = W.y(x, z), kind = r();
  m.at(x, y, z, ry);
  for (const [a, b] of [[-w / 2, -0.8], [0.8, w / 2]]) {
    if (kind < 0.5) for (let u = a; u < b - 0.3; u += 1.5) { if (r() < 0.2) continue; W.set(m, ['brick', '#7e6658']).box(u, -0.3, depth - 0.12, Math.min(b, u + 1.5), r() < 0.3 ? 0.4 : 0.8, depth + 0.12, 'd', 0.7); }
    else if (W.det) { W.set(m, ['planks', '#6e6458']); for (let u = a; u < b; u += 0.3) { if (r() < 0.3) continue; m.box(u, -0.1, depth - 0.02, u + 0.12, r.range(0.7, 1), depth + 0.02, 'd'); } m.box(a, 0.6, depth - 0.06, b, 0.68, depth - 0.02); }
  }
  W.set(m, ['paving', '#6a665e']).top(-0.7, 0, 0.7, depth + 0.5, 0.05);
  m.pop();
  const c = Math.cos(ry), s = Math.sin(ry);
  for (let i = 0; i < 3; i++) { const u = (i % 2 ? 1 : -1) * r.range(1.5, w / 2), v = r.range(0.8, depth - 0.5); W.bush(x + u * c + v * s, z - u * s + v * c, r.range(0.6, 1.3), r.pick(['leaf1', 'leaf2', 'leaf3']), o.tint || [150, 150, 130]); }
}

// A concrete block of flats with real depth: slabs, piers, balconies, and a
// corner torn away to show the floors inside.
export function flats(W, x, z, ry, o = {}) {
  const r = rng(o.seed || seedOf(x, z)), nx = o.nx || r.int(4, 7), nz = o.nz || 3, nf = o.nf || r.int(5, 11), bw = 3.4, bd = 4, fh = 3.1;
  const w = nx * bw, d = nz * bd, y = o.y ?? W.y(x, z), hurt = o.hurt ?? r.range(0.2, 0.8), lit = o.lit || 0;
  const col = o.col || r.pick(['#76726a', '#6c6a66', '#7a7064', '#6a6e70']), corner = r() < 0.5 ? 1 : -1, sd = r() * 40;
  if (o.solid !== false) W.obox(x, z, w, d, ry, y + nf * fh);
  if (hurt > 0.3 && !o.far) { const u = corner * w * 0.4; rubble(W, x + Math.cos(ry) * u + Math.sin(ry) * (d / 2), z - Math.sin(ry) * u + Math.cos(ry) * (d / 2), 4 + hurt * 3, { y, col: scalec(col, 0.9), solid: o.solid }); }
  if (!W.geo) return;
  const m = o.far ? W.far() : W.m(x, z), det = o.far ? 0 : W.det;
  // how many floors each bay keeps
  const keep = (i, j) => { const u = (corner > 0 ? i : nx - 1 - i) / (nx - 1), bite = clamp((u - (1 - hurt)) / Math.max(hurt, 0.1), 0, 1) * (0.6 + 0.4 * j / (nz - 1)); return Math.max(1, Math.round(nf * (1 - bite * 0.85) - (bite > 0 ? fbm(i * 0.9 + sd, j * 1.3, 2) * 3 : 0))); };
  const K = []; for (let i = 0; i < nx; i++) { K.push([]); for (let j = 0; j < nz; j++) K[i].push(Math.min(nf, keep(i, j))); }
  m.at(x, y, z, ry);
  const C = ['concrete', col], D = ['concrete', scalec(col, 0.8)];
  for (let i = 0; i < nx; i++) for (let j = 0; j < nz; j++) {
    const x0 = -w / 2 + i * bw, x1 = x0 + bw, z0 = -d / 2 + j * bd, z1 = z0 + bd, n = K[i][j];
    // solid core up to where every neighbour stands
    const core = Math.max(0, Math.min(n, i ? K[i - 1][j] : n, i < nx - 1 ? K[i + 1][j] : n, j ? K[i][j - 1] : n, j < nz - 1 ? K[i][j + 1] : n) - (n < nf ? 1 : 0));
    if (core > 0) W.set(m, ['concrete', scalec(col, 0.45)]).box(x0 + 0.25, -1, z0 + 0.25, x1 - 0.25, core * fh, z1 - 0.25, 'd');
    for (let f = core; f <= n; f++) {
      if (f === 0) continue;
      const v = f * fh, hang = f === n && n < nf && r() < 0.35;
      W.set(m, D);
      if (hang) { m.at((x0 + x1) / 2, v - 0.6, (z0 + z1) / 2, 0, 1, r.range(-0.35, 0.35), r.range(-0.3, 0.3)); m.box(-bw / 2, -0.15, -bd / 2, bw / 2, 0.15, bd / 2); m.pop(); }
      else m.box(x0, v - 0.3, z0, x1, v, z1);
      if (f < n) { W.set(m, C); m.box(x0, v, z1 - 0.4, x0 + 0.4, v + fh - 0.3, z1); if (r() < 0.5) W.set(m, ['plaster', r.pick(['#6e6a5e', '#5e6a66', '#7a6a60'])]).box(x0 + 0.2, v, z0 + 1, x1 - r.range(0.2, 1.5), v + fh - 0.3, z0 + 1.15); }
      else if (n < nf && det) { W.set(m, C).box(x0, v, z1 - 0.4, x0 + 0.4, v + r.range(0.5, 2.5), z1, 'd'); W.set(m, ['rust', '#5a4a40']); for (let q = 0; q < 3; q++) m.beam([x1 - 0.2, v - 0.15, z0 + 1 + q], [x1 + r.range(0.4, 1.2) * corner, v + r.range(-0.8, 0.4), z0 + 1 + q + r.range(-0.3, 0.3)], 0.04); }
    }
    // outer skin on each exposed side of the intact part
    for (const [di, dj, fa, L, ox, oz] of [[0, 1, 0, bw, (x0 + x1) / 2, z1], [0, -1, PI, bw, (x0 + x1) / 2, z0], [1, 0, Q, bd, x1, (z0 + z1) / 2], [-1, 0, -Q, bd, x0, (z0 + z1) / 2]]) {
      const out = i + di < 0 || i + di >= nx || j + dj < 0 || j + dj >= nz; if (!out) continue;
      m.at(ox, 0, oz, fa);
      W.set(m, C).box(-L / 2, -1, -0.3, L / 2, 0, 0, 'bd');
      const balc = dj !== 0 && (i + (sd | 0)) % 2 === 0;
      if (det < 2) { // one flat skin with the windows laid on it
        if (core > 0) W.set(m, ['concrete', scalec(col, 0.8 + 0.3 * fbm(i * 0.7 + j + sd, 1, 2))]).rect(-L / 2, 0, L / 2, core * fh, 0, [0.75, 0.75, 1, 1]);
        for (let f = 0; f < core; f++) {
          const v = f * fh, q = r();
          if (q < lit) { m.set(o.lc || (q < lit / 2 ? '#cfe0ff' : '#f0f4ff'), MAT.pane, 1.4, 1 + ((q * 997) | 0) % 190); m.paneF(-L / 2 + 0.5, v + 1, L / 2 - 0.5, v + 2.5, 0.04); m.em = 0; m.aux = 0; }
          else m.set(q < 0.8 ? '#121214' : '#2a2e32', MAT.matte).rect(-L / 2 + 0.5, v + 1, L / 2 - 0.5, v + 2.5, 0.04);
          if (balc && f > 0 && det && dj > 0) W.set(m, D).box(-L / 2 + 0.2, v, 0, L / 2 - 0.2, v + 1.1, 1, 'b');
        }
        if (n === nf) W.set(m, D).rect(-L / 2, nf * fh, L / 2, nf * fh + 0.8, 0);
        m.pop(); continue;
      }
      for (let f = 0; f < core; f++) {
        const v = f * fh, q = r(), soot = fbm(i * 0.7 + j + sd, f * 0.35, 2);
        W.set(m, ['concrete', scalec(col, (0.72 + 0.5 * soot) * (0.8 + 0.2 * Math.min(1, f / 2)))]);
        m.box(-L / 2, v, -0.3, -L / 2 + 0.5, v + fh, 0.05, 'btd'); m.box(L / 2 - 0.5, v, -0.3, L / 2, v + fh, 0.05, 'btd');
        m.box(-L / 2 + 0.5, v, -0.3, L / 2 - 0.5, v + (balc ? 0.3 : 1), 0, 'b'); m.box(-L / 2 + 0.5, v + 2.5, -0.3, L / 2 - 0.5, v + fh, 0, 'bt');
        const lo = v + (balc ? 0.3 : 1);
        if (q < lit) { m.set(o.lc || (q < lit / 2 ? '#cfe0ff' : '#f0f4ff'), MAT.pane, 1.4, 1 + ((q * 997) | 0) % 190); m.paneF(-L / 2 + 0.5, lo, L / 2 - 0.5, v + 2.5, -0.22); m.em = 0; m.aux = 0; }
        else if (q < 0.75 || !det) m.set('#0e0e10', MAT.matte).rect(-L / 2 + 0.5, lo, L / 2 - 0.5, v + 2.5, -0.22);
        else { m.set('#ffffff', MAT.pane, 0, 1 + ((q * 991) | 0) % 190); m.paneF(-L / 2 + 0.5, lo, L / 2 - 0.5, v + 2.5, -0.22); m.aux = 0; }
        if (det > 1 && q > 0.3) W.set(m, ['iron', '#3a3a3a']).box(-0.04, lo, -0.24, 0.04, v + 2.5, -0.16, 'btd');
        else if (q < 0.3 && det) W.set(m, ['planks', '#5e5244']).box(-L / 2 + 0.5, lo, -0.2, L / 2 - 0.5, v + 2.5, -0.15, 'b');
        if (balc && f > 0 && det && q > 0.12) { W.set(m, D).box(-L / 2 + 0.2, v - 0.1, 0, L / 2 - 0.2, v + 0.1, 1.2, 'b'); W.set(m, q < 0.5 ? C : ['corr', '#6a6e70']).box(-L / 2 + 0.2, v + 0.1, 1.1, L / 2 - 0.2, v + 1.1, 1.2); }
      }
      if (n === nf) W.set(m, D).box(-L / 2, nf * fh, -0.3, L / 2, nf * fh + 0.8, 0.1);
      m.pop();
    }
  }
  const ti = corner > 0 ? 0 : nx - 2;
  if (K[ti][1] === nf) W.set(m, D).box(-w / 2 + ti * bw + 1, nf * fh, -2, -w / 2 + ti * bw + 5, nf * fh + 3, 2, 'd');
  m.pop();
}

// A working traffic signal.
export function signal(W, x, z, ry, phase = 0) {
  const y = W.y(x, z); W.post(x, z, 0.15).cam = false;
  W.cyl(x, z, 0.09, 4.6, ['iron', '#2e3032'], { solid: false });
  W.local(x, y, z, ry, (m, set) => {
    set(IRONC).beam([0, 4.4, 0], [3.2, 4.6, 0], 0.1);
    for (const [u, v] of [[0, 2.6], [3, 3.6]]) {
      set(['paint', '#1c1e1c']).box(u - 0.22, v, 0.05, u + 0.22, v + 1.1, 0.35);
      ['#ff2010', '#ff9010', '#20ff50'].forEach((c, i) => { const on = (phase ? 2 : 0) === i; set(on ? ['glow', c, 4] : ['gloss', '#1a1a1a']).box(u - 0.12, v + 0.78 - i * 0.34, 0.35, u + 0.12, v + 1.02 - i * 0.34, 0.38, 'b'); });
      m.em = 0;
    }
  });
  const c = phase ? '#20ff50' : '#ff2010';
  W.glow(x + Math.sin(ry) * 0.5, y + (phase ? 2.8 : 3.5), z + Math.cos(ry) * 0.5, 1.4, c, 0.4);
  W.light(x + Math.sin(ry) * 1.5, y + 3, z + Math.cos(ry) * 1.5, c, 0.8, 9, { bake: false });
}
const IRONC = ['iron', '#2e3032'];

// Grass, scrub and stones gathered along the verges of a route.
export function verge(W, R, hw, o = {}) {
  if (!W.geo || !W.det) return;
  const r = rng(o.seed || 21), from = o.from || 0, to = o.to ?? R.len, n = (to - from) * (o.density ?? 3) * (W.det > 1 ? 1 : 0.35), kinds = o.k || ['grass0', 'grass1'], depth = o.depth || 10;
  for (let i = 0; i < n;) {
    const d = r.range(from, to), s = r() < 0.5 ? -1 : 1, off = hw + 0.2 + depth * r() ** 1.8, [cx, cz] = R.at(d, s * off), kind = r.pick(kinds), c = r.int(3, 7); i += c;
    if (o.ok && !o.ok(cx, cz)) continue;
    for (let j = 0; j < c; j++) { const [x, z] = R.at(d + r.range(-2.5, 2.5), s * Math.max(hw - 0.2, off + r.range(-1.2, 1.2))); Nat.tuft(W.m(x, z, 2), r, x, W.y(x, z), z, kind, (o.s || 1) * r.range(0.6, 1.2), o.tint); }
    if (r() < (o.bush ?? 0.06)) { const [x, z] = R.at(d, s * (off + 3)); if (!o.ok || o.ok(x, z)) W.bush(x, z, r.range(0.6, 1.5), r.pick(o.leaves || ['leaf1', 'leaf2']), o.bushTint || [160, 165, 145]); }
    if (r() < (o.stones ?? 0.08)) { const m = W.m(cx, cz, 2); m.set(scalec('#77706a', r.range(0.8, 1.1)), MAT.rock); for (let j = 0; j < 3; j++) { const x = cx + r.range(-1, 1), z = cz + r.range(-1, 1), q = r.range(0.1, 0.35); Nat.lump(m, x, W.y(x, z), z, q * 1.3, q * 0.8, q, i + j, 6, 4); } }
  }
}

// A dry-stone wall wandering beside the road.
export function stonewall(W, R, off, from, to, o = {}) {
  const r = rng(seedOf(from, to));
  for (let d = from; d < to; d += 2.5) {
    const k = r(), [ax, az] = R.at(d, off), [bx, bz] = R.at(d + 2.5, off), cx = (ax + bx) / 2, cz = (az + bz) / 2;
    if (fbm(d * 0.05, off, 2) < (o.gone ?? 0.4)) continue;
    const y = W.y(cx, cz), h = 0.7 + k * 0.4, ry = Math.atan2(-(bz - az), bx - ax);
    if (W.geo) { const m = W.m(cx, cz); m.set(scalec('#7e786e', 0.85 + k * 0.25), MAT.stone); m.at(cx, y, cz, ry); m.box(-1.3, -0.8, -0.3, 1.3, h, 0.3, 'd', 0.6); if (W.det > 1) for (let u = -1.2; u < 1.2; u += 0.4) m.box(u, h, -0.25, u + 0.32, h + 0.1 + Math.abs(Math.sin(u * 9 + d)) * 0.12, 0.25, 'd'); m.pop(); }
    if (o.solid) W.obox(cx, cz, 2.6, 0.6, ry, y + h).cam = false;
  }
}

// A clipped cone of yew.
export function topiary(W, x, z, h = 2.4) {
  const y = W.y(x, z); W.post(x, z, 0.7, y + h).cam = false;
  if (!W.geo) return;
  const m = W.m(x, z), r = rng(seedOf(x, z));
  m.set('#2c3c20', MAT.foliage); m.lathe(x, y, z, [[0.5, 0], [0.85, 0.3], [0.8, h * 0.35], [0.45, h * 0.7], [0.02, h]], 10);
  if (W.det) for (let i = 0; i < (W.det > 1 ? 16 : 7); i++) { const t = r(), a = r() * 6.283, R = 0.85 * (1 - t * 0.85); m.set(scalec([140, 160, 130], r.range(0.8, 1.1)), MAT.leaf); Nat.leafCard(m, CARDS.leaf0, [x + Math.cos(a) * R, y + 0.3 + t * (h - 0.5), z + Math.sin(a) * R], [Math.cos(a), 0.4, Math.sin(a)], 0.45 * (1 - t * 0.5), r() * 6, [x, y + t * h - 0.5, z], 8); }
}
