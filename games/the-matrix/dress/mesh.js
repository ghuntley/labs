// Procedural mesh building: bevelled boxes, extrusions, panels, trims, tubes and greebles.
// Pure; geo.js wraps the results as three.js geometry. UVs are in metres.
import { add, sub, mul, madd, dot, cross, len, norm, dist, mix3, rng, clamp, TAU, xform, srgb, basisM } from './util.js';
import { surfCell } from './catalog.js';

const I4 = [1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1];
export const mulM = (a, b) => { const o = new Array(16); for (let c = 0; c < 4; c++) for (let r = 0; r < 4; r++) o[c * 4 + r] = a[r] * b[c * 4] + a[4 + r] * b[c * 4 + 1] + a[8 + r] * b[c * 4 + 2] + a[12 + r] * b[c * 4 + 3]; return o; };

export function boxUv(p, n) {
  const ax = Math.abs(n[0]), ay = Math.abs(n[1]), az = Math.abs(n[2]);
  if (ay >= ax && ay >= az) return [p[0], n[1] > 0 ? -p[2] : p[2]];
  if (ax >= az) return [n[0] > 0 ? -p[2] : p[2], p[1]];
  return [n[2] > 0 ? p[0] : -p[0], p[1]];
}
const perp = d => norm(cross(d, Math.abs(d[1]) < 0.9 ? [0, 1, 0] : [1, 0, 0]));
const area2 = pts => { let a = 0; for (let i = 0; i < pts.length; i++) { const p = pts[i], q = pts[(i + 1) % pts.length]; a += p[0] * q[1] - q[0] * p[1]; } return a / 2; };

// Ear clipping for simple polygons given counter-clockwise.
export function triangulate(pts) {
  const idx = pts.map((_, i) => i), out = [];
  const cr = (a, b, c) => (b[0] - a[0]) * (c[1] - a[1]) - (b[1] - a[1]) * (c[0] - a[0]);
  let guard = pts.length * pts.length + 10;
  while (idx.length > 3 && guard-- > 0) {
    let cut = false;
    for (let i = 0; i < idx.length; i++) {
      const ia = idx[(i + idx.length - 1) % idx.length], ib = idx[i], ic = idx[(i + 1) % idx.length], a = pts[ia], b = pts[ib], c = pts[ic];
      const k = cr(a, b, c);
      if (Math.abs(k) < 1e-12) { idx.splice(i, 1); cut = true; break; }
      if (k < 0) continue;
      let inside = false;
      for (const j of idx) {
        if (j === ia || j === ib || j === ic) continue;
        const p = pts[j];
        if (cr(a, b, p) >= 0 && cr(b, c, p) >= 0 && cr(c, a, p) >= 0) { inside = true; break; }
      }
      if (inside) continue;
      out.push(ia, ib, ic); idx.splice(i, 1); cut = true; break;
    }
    if (!cut) break;
  }
  for (let i = 1; i + 1 < idx.length; i++) out.push(idx[0], idx[i], idx[i + 1]);
  return out;
}

// Offset a counter-clockwise polygon inward by d.
function inset2(pts, d) {
  const n = pts.length;
  return pts.map((p, i) => {
    const a = pts[(i + n - 1) % n], b = pts[(i + 1) % n];
    const e0 = n2([p[0] - a[0], p[1] - a[1]]), e1 = n2([b[0] - p[0], b[1] - p[1]]);
    const m0 = [-e0[1], e0[0]], m1 = [-e1[1], e1[0]], m = n2([m0[0] + m1[0], m0[1] + m1[1]]);
    const k = d / Math.max(0.4, m[0] * m0[0] + m[1] * m0[1]);
    return [p[0] + m[0] * k, p[1] + m[1] * k];
  });
}
const n2 = v => { const l = Math.hypot(v[0], v[1]) || 1; return [v[0] / l, v[1] / l]; };

export function rrect(w, h, r, n = 3) {
  r = Math.min(r, w / 2, h / 2); const pts = [];
  if (r <= 1e-6) return [[-w / 2, -h / 2], [w / 2, -h / 2], [w / 2, h / 2], [-w / 2, h / 2]];
  for (const [sx, sy, a0] of [[1, 1, 0], [-1, 1, 1], [-1, -1, 2], [1, -1, 3]])
    for (let i = 0; i <= n; i++) { const a = (a0 + i / n) * Math.PI / 2; pts.push([sx * (w / 2 - r) + Math.cos(a) * r, sy * (h / 2 - r) + Math.sin(a) * r]); }
  return pts;
}

export function fillet(path, r = 0.1, n = 4) {
  if (path.length < 3 || r <= 0) return path.slice();
  const out = [path[0]];
  for (let i = 1; i < path.length - 1; i++) {
    const a = path[i - 1], b = path[i], c = path[i + 1], k = Math.min(r, dist(a, b) / 2, dist(c, b) / 2);
    if (k < 1e-6) { out.push(b); continue; }
    const p0 = madd(b, norm(sub(a, b)), k), p1 = madd(b, norm(sub(c, b)), k);
    for (let j = 0; j <= n; j++) { const t = j / n; out.push(mix3(mix3(p0, b, t), mix3(b, p1, t), t)); }
  }
  out.push(path[path.length - 1]);
  return out;
}
export function catenary(a, b, sag = 0.2, n = 12) {
  const out = [];
  for (let i = 0; i <= n; i++) { const t = i / n, p = mix3(a, b, t); p[1] -= sag * 4 * t * (1 - t); out.push(p); }
  return out;
}
// Smooth curve through points (Catmull-Rom).
export function spline(pts, n = 6) {
  if (pts.length < 3) return pts.slice();
  const out = [];
  for (let i = 0; i < pts.length - 1; i++) {
    const p0 = pts[Math.max(0, i - 1)], p1 = pts[i], p2 = pts[i + 1], p3 = pts[Math.min(pts.length - 1, i + 2)];
    for (let j = 0; j < n; j++) {
      const t = j / n, t2 = t * t, t3 = t2 * t;
      out.push([0, 1, 2].map(k => 0.5 * (2 * p1[k] + (p2[k] - p0[k]) * t + (2 * p0[k] - 5 * p1[k] + 4 * p2[k] - p3[k]) * t2 + (3 * p1[k] - p0[k] - 3 * p2[k] + p3[k]) * t3)));
    }
  }
  out.push(pts[pts.length - 1]);
  return out;
}

// Moulding profiles as [out, up] in metres, from the wall at the bottom round to the wall at the top.
export const PROFILES = {
  skirting: [[0, 0], [0.018, 0], [0.018, 0.1], [0.012, 0.112], [0.012, 0.12], [0, 0.125]],
  rail: [[0, 0], [0.012, 0.004], [0.024, 0.02], [0.024, 0.04], [0.012, 0.056], [0, 0.06]],
  cornice: [[0, -0.16], [0.02, -0.16], [0.025, -0.14], [0.05, -0.12], [0.07, -0.07], [0.11, -0.05], [0.12, -0.04], [0.14, -0.04], [0.14, 0], [0, 0]],
  cove: [[0, -0.1], ...[1, 2, 3, 4, 5].map(a => [0.1 - 0.1 * Math.cos(a / 6 * Math.PI / 2), -0.1 + 0.1 * Math.sin(a / 6 * Math.PI / 2)]), [0.1, 0], [0, 0]],
  ledge: [[0, 0], [0.06, 0.02], [0.08, 0.04], [0.08, 0.1], [0.07, 0.11], [0, 0.12]],
  coping: [[-0.14, 0], [0.14, 0], [0.14, 0.05], [0.12, 0.07], [-0.12, 0.07], [-0.14, 0.05]],
  strip: [[0, 0], [0.01, 0], [0.012, 0.003], [0.012, 0.047], [0.01, 0.05], [0, 0.05]],
  kerb: [[0, 0], [0.15, 0], [0.15, 0.13], [0.13, 0.15], [0, 0.15]],
  beam: [[-0.05, 0], [0.05, 0], [0.05, 0.012], [0.006, 0.012], [0.006, 0.138], [0.05, 0.138], [0.05, 0.15], [-0.05, 0.15], [-0.05, 0.138], [-0.006, 0.138], [-0.006, 0.012], [-0.05, 0.012]],
  channel: [[0, 0], [0.04, 0], [0.04, 0.006], [0.006, 0.006], [0.006, 0.074], [0.04, 0.074], [0.04, 0.08], [0, 0.08]],
  angle: [[0, 0], [0.05, 0], [0.05, 0.006], [0.006, 0.006], [0.006, 0.05], [0, 0.05]],
  frame: [[0, 0], [0.02, 0], [0.025, 0.01], [0.025, 0.06], [0.015, 0.07], [0, 0.07]],
  plinth: [[0, 0], [0.04, 0], [0.04, 0.28], [0.02, 0.3], [0, 0.3]],
  duct: [[-0.25, -0.3], [0.25, -0.3], [0.25, 0], [-0.25, 0]],
};
const CLOSED = new Set(['coping', 'beam', 'duct']);

export class MeshBuilder {
  constructor() { this.P = []; this.N = []; this.UV = []; this.I = []; this.W = []; this.M = []; this.mats = [null]; this.cur = 0; this.stack = [I4]; this.uvOff = [0, 0]; }
  get m() { return this.stack[this.stack.length - 1]; }
  get count() { return this.P.length / 3; }
  get tris() { return this.I.length / 3; }
  push(m) { this.stack.push(this.m === I4 ? m : mulM(this.m, m)); return this; }
  pop() { if (this.stack.length > 1) this.stack.pop(); return this; }
  with(m, fn) { this.push(m); fn(this); return this.pop(); }
  // Surface for what follows when drawn with the kit atlas.
  mat(surface, color, o = {}) {
    const s = surfCell(surface || 'plain');
    this.cur = this.mats.push({ cell: s.cell, size: s.size, col: srgb(color, [0.5, 0.5, 0.5]), rough: o.rough ?? s.rough, metal: o.metal ?? s.metal, wear: o.wear ?? s.wear, ao: o.ao ?? 1 }) - 1;
    return this;
  }
  v(p, n, uv, wear = 0) {
    const m = this.m;
    if (m === I4) { this.P.push(p[0], p[1], p[2]); this.N.push(n[0], n[1], n[2]); }
    else {
      const q = xform(m, p), nn = norm([m[0] * n[0] + m[4] * n[1] + m[8] * n[2], m[1] * n[0] + m[5] * n[1] + m[9] * n[2], m[2] * n[0] + m[6] * n[1] + m[10] * n[2]]);
      this.P.push(q[0], q[1], q[2]); this.N.push(nn[0], nn[1], nn[2]);
    }
    uv ||= boxUv(p, n);
    this.UV.push(uv[0] + this.uvOff[0], uv[1] + this.uvOff[1]); this.W.push(wear); this.M.push(this.cur);
    return this.count - 1;
  }
  // Triangle wound to agree with its vertex normals.
  face(a, b, c) {
    const P = this.P, N = this.N, A = a * 3, B = b * 3, C = c * 3;
    const ux = P[B] - P[A], uy = P[B + 1] - P[A + 1], uz = P[B + 2] - P[A + 2], vx = P[C] - P[A], vy = P[C + 1] - P[A + 1], vz = P[C + 2] - P[A + 2];
    const x = uy * vz - uz * vy, y = uz * vx - ux * vz, z = ux * vy - uy * vx;
    if (x * x + y * y + z * z < 1e-18) return this;
    const d = x * (N[A] + N[B] + N[C]) + y * (N[A + 1] + N[B + 1] + N[C + 1]) + z * (N[A + 2] + N[B + 2] + N[C + 2]);
    if (d < 0) this.I.push(a, c, b); else this.I.push(a, b, c);
    return this;
  }
  quad(a, b, c, d) { this.face(a, b, c); return this.face(a, c, d); }
  poly(pts, n, wear = 0) {
    n ||= norm(cross(sub(pts[1], pts[0]), sub(pts[2], pts[0])));
    const ids = pts.map(p => this.v(p, n, null, wear));
    for (let i = 1; i + 1 < ids.length; i++) this.face(ids[0], ids[i], ids[i + 1]);
    return this;
  }

  // ------------------------------------------------------------ boxes
  // Bevelled box centred at c. With one segment the chamfer borrows the normals of its
  // neighbours, so it shades as a rounded edge and the flat faces stay flat.
  // o: {bevel, segments, skip:['-y', ...], hard}
  box(c, s, o = {}) {
    const h = [s[0] / 2, s[1] / 2, s[2] / 2], mn = Math.min(s[0], s[1], s[2]);
    const b = clamp(o.bevel ?? Math.min(0.012, mn * 0.08), 0, mn * 0.45), seg = clamp(Math.round(o.segments || 1), 1, 6);
    const skip = new Set(o.skip || []);
    const open = (ax, sg) => skip.has((sg > 0 ? '+' : '-') + 'xyz'[ax]);
    const bev = b > 1e-5;
    // extent of the flat part of a face along axis k toward sg
    const ext = (k, sg) => (bev && !open(k, sg) ? h[k] - b : h[k]);
    const put = (p, n, w, uvn) => { const q = [p[0] + c[0], p[1] + c[1], p[2] + c[2]]; return this.v(q, n, boxUv(q, uvn || n), w); };
    const dir = (ax, sg) => { const n = [0, 0, 0]; n[ax] = sg; return n; };
    for (let ax = 0; ax < 3; ax++) for (const sg of [1, -1]) {
      if (open(ax, sg)) continue;
      const u = (ax + 1) % 3, v = (ax + 2) % 3, n = dir(ax, sg);
      const ids = [[-1, -1], [1, -1], [1, 1], [-1, 1]].map(([su, sv]) => { const p = [0, 0, 0]; p[ax] = sg * h[ax]; p[u] = su * ext(u, su); p[v] = sv * ext(v, sv); return put(p, n, 0); });
      this.quad(...ids);
    }
    if (!bev) return this;
    // point on the rounded edge between axes A and B at fraction t
    const edgePt = (A, sa, B, sb, t) => {
      const ang = t * Math.PI / 2, ca = Math.cos(ang), cb = Math.sin(ang);
      const p = [0, 0, 0], n = [0, 0, 0];
      p[A] = sa * (h[A] - b + b * ca); p[B] = sb * (h[B] - b + b * cb);
      n[A] = sa * ca; n[B] = sb * cb;
      return [p, n];
    };
    for (let E = 0; E < 3; E++) {
      const A = (E + 1) % 3, B = (E + 2) % 3;
      for (const sa of [1, -1]) for (const sb of [1, -1]) {
        if (open(A, sa) || open(B, sb)) continue;
        const uvn = h[A] < h[B] ? dir(A, sa) : dir(B, sb);
        let prev = null;
        for (let k = 0; k <= seg; k++) {
          const [p, n0] = edgePt(A, sa, B, sb, k / seg);
          const n = o.hard && seg === 1 ? norm(add(dir(A, sa), dir(B, sb))) : n0;
          const p0 = p.slice(), p1 = p.slice(); p0[E] = -ext(E, -1); p1[E] = ext(E, 1);
          const cur = [put(p0, n, 1, uvn), put(p1, n, 1, uvn)];
          if (prev) this.quad(prev[0], prev[1], cur[1], cur[0]);
          prev = cur;
        }
      }
    }
    for (const sx of [1, -1]) for (const sy of [1, -1]) for (const sz of [1, -1]) {
      if (open(0, sx) || open(1, sy) || open(2, sz)) continue;
      const S = [sx, sy, sz], ctr = [sx * (h[0] - b), sy * (h[1] - b), sz * (h[2] - b)];
      const rows = [];
      for (let i = 0; i <= seg; i++) {
        const row = [];
        for (let j = 0; j <= seg - i; j++) {
          // barycentric blend of the three axes, pushed out to the sphere
          const w = [i / seg, j / seg, (seg - i - j) / seg].map(t => Math.sin(t * Math.PI / 2));
          const n = norm([w[0] * S[0], w[1] * S[1], w[2] * S[2]]);
          row.push(put(madd(ctr, n, b), o.hard && seg === 1 ? norm(S) : n, 1, dir(1, sy)));
        }
        rows.push(row);
      }
      for (let i = 0; i < seg; i++) for (let j = 0; j < seg - i; j++) {
        this.face(rows[i][j], rows[i + 1][j], rows[i][j + 1]);
        if (j < seg - i - 1) this.face(rows[i + 1][j], rows[i + 1][j + 1], rows[i][j + 1]);
      }
    }
    return this;
  }

  // ------------------------------------------------------------ extrusion
  // Extrude a 2D outline in XY from z0 to z1, with bevelled rims.
  extrude(outline, z0, z1, o = {}) {
    let pts = outline.filter((p, i) => { const q = outline[(i + 1) % outline.length]; return Math.hypot(p[0] - q[0], p[1] - q[1]) > 1e-7; });
    if (pts.length < 3) return this;
    if (area2(pts) < 0) pts = pts.slice().reverse();
    if (z1 < z0) [z0, z1] = [z1, z0];
    let minE = Infinity; for (let i = 0; i < pts.length; i++) { const q = pts[(i + 1) % pts.length]; minE = Math.min(minE, Math.hypot(q[0] - pts[i][0], q[1] - pts[i][1])); }
    const xs = pts.map(p => p[0]), ys = pts.map(p => p[1]), span = Math.min(Math.max(...xs) - Math.min(...xs), Math.max(...ys) - Math.min(...ys));
    const b = clamp(o.bevel ?? Math.min(0.01, span * 0.08), 0, Math.min((z1 - z0) * 0.45, span * 0.3));
    const seg = clamp(Math.round(o.segments || 1), 1, 5), n = pts.length;
    const en = pts.map((p, i) => { const q = pts[(i + 1) % n], e = n2([q[0] - p[0], q[1] - p[1]]); return [e[1], -e[0]]; });
    const smoothCos = Math.cos((o.smooth ?? 35) * Math.PI / 180);
    const vn = (i, e) => { const a = en[(i + n - 1) % n], c = en[i]; return a[0] * c[0] + a[1] * c[1] > smoothCos ? n2([a[0] + c[0], a[1] + c[1]]) : en[e]; };
    const us = [0]; for (let i = 0; i < n; i++) { const q = pts[(i + 1) % n]; us.push(us[i] + Math.hypot(q[0] - pts[i][0], q[1] - pts[i][1])); }
    const back = o.back !== false, front = o.front !== false;
    // profile of the rim: [inset, z, tilt]
    const prof = [];
    const bb = back && o.bevelBack !== false ? b : 0, bf = front ? b : 0;
    if (bb > 0) for (let k = 0; k <= seg; k++) { const a = k / seg * Math.PI / 2; prof.push([bb - bb * Math.sin(a), z0 + bb - bb * Math.cos(a), -Math.cos(a), Math.sin(a)]); }
    else prof.push([0, z0, 0, 1]);
    if (bf > 0) for (let k = 0; k <= seg; k++) { const a = k / seg * Math.PI / 2; prof.push([bf - bf * Math.cos(a), z1 - bf + bf * Math.sin(a), Math.sin(a), Math.cos(a)]); }
    else prof.push([0, z1, 0, 1]);
    const rings = prof.map(([ins]) => (ins > 1e-7 ? inset2(pts, ins) : pts));
    for (let r = 0; r + 1 < prof.length; r++) {
      const rim = prof[r][2] !== 0 || prof[r + 1][2] !== 0;
      for (let i = 0; i < n; i++) {
        const j = (i + 1) % n;
        const mk = (rr, vi, u) => { const [, z, tilt, flat] = prof[rr], d = vn(vi, i), p = rings[rr][vi]; return this.v([p[0], p[1], z], norm([d[0] * flat, d[1] * flat, tilt]), [u, z + prof[rr][0] * Math.sign(tilt)], rim ? 1 : 0); };
        this.quad(mk(r, i, us[i]), mk(r, j, us[i + 1]), mk(r + 1, j, us[i + 1]), mk(r + 1, i, us[i]));
      }
    }
    const cap = (ring, z, sg) => { const ids = ring.map(p => this.v([p[0], p[1], z], [0, 0, sg], [p[0] * sg, p[1]])); const t = triangulate(ring); for (let i = 0; i < t.length; i += 3) this.face(ids[t[i]], ids[t[i + 1]], ids[t[i + 2]]); };
    if (front) cap(rings[rings.length - 1], z1, 1);
    if (back) cap(rings[0], z0, -1);
    return this;
  }

  // ------------------------------------------------------------ revolution and tubes
  // Revolve [radius, y] pairs about +Y, walking bottom to top on the outside.
  lathe(prof, o = {}) {
    const n = o.sides || 16, c = o.at || [0, 0, 0];
    let acc = 0; const rmax = Math.max(...prof.map(p => p[0]));
    const segN = prof.slice(1).map((p, i) => n2([p[1] - prof[i][1], -(p[0] - prof[i][0])]));
    const cosL = Math.cos((o.smooth ?? 40) * Math.PI / 180);
    for (let i = 0; i + 1 < prof.length; i++) {
      const L = Math.hypot(prof[i + 1][0] - prof[i][0], prof[i + 1][1] - prof[i][1]); if (L < 1e-7) continue;
      const pick = (k, other) => { const a = segN[k], b = segN[other]; return b && a[0] * b[0] + a[1] * b[1] > cosL ? n2([a[0] + b[0], a[1] + b[1]]) : a; };
      const na = pick(i, i - 1), nb = pick(i, i + 1);
      let prev = null;
      for (let j = 0; j <= n; j++) {
        const a = j / n * TAU, sx = Math.sin(a), sz = Math.cos(a), u = j / n * TAU * rmax;
        const A = this.v([c[0] + sx * prof[i][0], c[1] + prof[i][1], c[2] + sz * prof[i][0]], [sx * na[0], na[1], sz * na[0]], [u, acc]);
        const B = this.v([c[0] + sx * prof[i + 1][0], c[1] + prof[i + 1][1], c[2] + sz * prof[i + 1][0]], [sx * nb[0], nb[1], sz * nb[0]], [u, acc + L]);
        if (prev) this.quad(prev[0], A, B, prev[1]);
        prev = [A, B];
      }
      acc += L;
    }
    return this;
  }
  // Cylinder between two points with bevelled ends.
  cyl(a, b, r, o = {}) {
    const d = sub(b, a), L = len(d); if (L < 1e-6) return this;
    const Y = mul(d, 1 / L), X = perp(Y), Z = cross(X, Y), r2 = o.r2 ?? r;
    const bv = clamp(o.bevel ?? Math.min(r, L) * 0.12, 0, Math.min(r, r2, L) * 0.4);
    const prof = o.caps === false ? [[r, 0], [r2, L]] : bv > 1e-5 ? [[0, 0], [r - bv, 0], [r, bv], [r2, L - bv], [r2 - bv, L], [0, L]] : [[0, 0], [r, 0], [r2, L], [0, L]];
    return this.with(basisM(a, X, Y, Z), () => this.lathe(prof, { sides: o.sides || 16 }));
  }
  tube(path, r = 0.02, o = {}) {
    let P = path.filter((p, i) => i === 0 || dist(p, path[i - 1]) > 1e-6);
    if (o.bend) P = fillet(P, o.bend, o.bendSegs || 4);
    if (P.length < 2) return this;
    const n = o.sides || 8, T = P.map((p, i) => norm(sub(P[Math.min(P.length - 1, i + 1)], P[Math.max(0, i - 1)])));
    let N = perp(T[0]), acc = 0, prev = null; const first = [], last = [];
    for (let i = 0; i < P.length; i++) {
      if (i) { acc += dist(P[i], P[i - 1]); N = norm(madd(N, T[i], -dot(N, T[i])), perp(T[i])); }
      const B = cross(T[i], N), rr = Array.isArray(r) ? r[i] : o.r2 !== undefined ? r + (o.r2 - r) * i / (P.length - 1) : r;
      const ring = [];
      for (let j = 0; j <= n; j++) {
        const a = j / n * TAU, d = add(mul(N, Math.cos(a)), mul(B, Math.sin(a))), p = madd(P[i], d, rr);
        ring.push(this.v(p, d, [j / n * TAU * rr, acc]));
        if (j < n) { if (i === 0) first.push(p); if (i === P.length - 1) last.push(p); }
      }
      if (prev) for (let j = 0; j < n; j++) this.quad(prev[j], prev[j + 1], ring[j + 1], ring[j]);
      prev = ring;
    }
    if (o.caps !== false) { this.poly(first, mul(T[0], -1)); this.poly(last, T[T.length - 1]); }
    return this;
  }

  // ------------------------------------------------------------ trim
  // Sweep a profile along a path with mitred corners. The profile stands out to the left of
  // travel seen from above (side = up x direction), or to the right with o.flip.
  sweep(path, profile = 'skirting', o = {}) {
    let prof = typeof profile === 'string' ? PROFILES[profile] || PROFILES.skirting : profile;
    const closed = o.closed ?? (typeof profile === 'string' && CLOSED.has(profile));
    const sc = o.scale || 1, up = norm(o.up || [0, 1, 0]);
    let P = path.filter((p, i) => i === 0 || dist(p, path[i - 1]) > 1e-6);
    if (P.length < 2) return this;
    if (o.loop && dist(P[0], P[P.length - 1]) > 1e-6) P = [...P, P[0]];
    if (area2(prof) < 0) prof = prof.slice().reverse();
    const fl = o.flip ? -1 : 1;
    const side = d => { const s = cross(up, d); return mul(len(s) > 1e-6 ? norm(s) : perp(d), fl); };
    const n = P.length, m = prof.length, frames = [];
    let acc = 0;
    for (let i = 0; i < n; i++) {
      const a = i > 0 ? P[i - 1] : o.loop ? P[n - 2] : null, b = i < n - 1 ? P[i + 1] : o.loop ? P[1] : null;
      let d0 = a && norm(sub(P[i], a)), d1 = b && norm(sub(b, P[i])); d0 ||= d1; d1 ||= d0;
      const s0 = side(d0), s1 = side(d1), s = norm(add(s0, s1), s0), k = 1 / Math.max(0.35, dot(s, s0));
      const dm = norm(add(d0, d1), d0); let u = norm(cross(dm, s)); if (dot(u, up) < 0) u = mul(u, -1);
      if (i) acc += dist(P[i], P[i - 1]);
      frames.push({ p: P[i], s, u, k, acc, d0, d1 });
    }
    const at = (f, q) => madd(madd(f.p, f.s, q[0] * sc * f.k), f.u, q[1] * sc);
    let vAcc = 0;
    for (let j = 0; j < (closed ? m : m - 1); j++) {
      const q0 = prof[j], q1 = prof[(j + 1) % m], e = n2([q1[0] - q0[0], q1[1] - q0[1]]), L = Math.hypot(q1[0] - q0[0], q1[1] - q0[1]) * sc;
      const on = [e[1], -e[0]];
      for (let i = 0; i + 1 < n; i++) {
        const f0 = frames[i], f1 = frames[i + 1], d = norm(sub(f1.p, f0.p)), s = side(d);
        let u = norm(cross(d, s)); if (dot(u, up) < 0) u = mul(u, -1);
        const nn = norm(add(mul(s, on[0]), mul(u, on[1])));
        this.quad(this.v(at(f0, q0), nn, [f0.acc, vAcc], 0.3), this.v(at(f1, q0), nn, [f1.acc, vAcc], 0.3), this.v(at(f1, q1), nn, [f1.acc, vAcc + L], 0.3), this.v(at(f0, q1), nn, [f0.acc, vAcc + L], 0.3));
      }
      vAcc += L;
    }
    if (o.caps !== false && !o.loop && m > 2) {
      const t = triangulate(prof);
      for (const [f, nn] of [[frames[0], mul(frames[0].d1, -1)], [frames[n - 1], frames[n - 1].d0]]) {
        const ids = prof.map(q => this.v(at(f, q), nn, [q[0] * sc, q[1] * sc]));
        for (let i = 0; i < t.length; i += 3) this.face(ids[t[i]], ids[t[i + 1]], ids[t[i + 2]]);
      }
    }
    return this;
  }

  // ------------------------------------------------------------ panels
  // A w x h field of plates in the XY plane facing +Z, centred on the origin (or from its
  // lower left corner with o.corner). Gaps between plates read as seams.
  panels(w, h, o = {}) {
    const r = rng(o.seed ?? 1), cell = o.cell || [1.2, 1.2];
    const cw = Array.isArray(cell) ? cell[0] : cell, ch = Array.isArray(cell) ? cell[1] : cell;
    const cols = o.cols || Math.max(1, Math.round(w / cw)), rows = o.rows || Math.max(1, Math.round(h / ch));
    const gap = o.gap ?? 0.01, depth = o.depth ?? 0.02, bevel = o.bevel ?? Math.min(0.005, depth * 0.4), jit = o.jitter || 0;
    const ox = o.corner ? 0 : -w / 2, oy = o.corner ? 0 : -h / 2;
    const cuts = (n, total) => [0, ...Array.from({ length: n - 1 }, (_, i) => (i + 1 + r.jit(jit)) / n * total), total];
    const ys = cuts(rows, h), shared = cuts(cols, w);
    for (let j = 0; j < rows; j++) {
      let xs = jit ? cuts(cols, w) : shared;
      if (o.stagger && j % 2) { const s = o.stagger * w / cols; xs = [0, ...xs.slice(0, -1).map(x => x + s).filter(x => x > 0.05 && x < w - 0.05), w]; }
      for (let i = 0; i + 1 < xs.length; i++) {
        const x0 = ox + xs[i] + gap / 2, x1 = ox + xs[i + 1] - gap / 2, y0 = oy + ys[j] + gap / 2, y1 = oy + ys[j + 1] - gap / 2;
        const pw = x1 - x0, ph = y1 - y0; if (pw < 0.01 || ph < 0.01) continue;
        const d = depth * (1 + (o.vary ? r.jit(o.vary) : 0)), cx = (x0 + x1) / 2, cy = (y0 + y1) / 2;
        if (o.each) o.each(this, i, j, r);
        if (o.inset) {
          // frame around a recessed centre
          const f = Math.min(pw, ph) * (o.frame ?? 0.12), rec = Math.min(o.inset, d * 0.8);
          this.frameRect(cx, cy, pw, ph, f, d, rec, bevel);
        } else this.box([cx, cy, d / 2], [pw, ph, d], { bevel, skip: ['-z'], segments: o.segments });
        if (o.bolts) {
          const br = Math.min(0.012, Math.min(pw, ph) * 0.03), m = br * 3;
          for (const sx of [-1, 1]) for (const sy of [-1, 1]) this.cyl([cx + sx * (pw / 2 - m), cy + sy * (ph / 2 - m), d], [cx + sx * (pw / 2 - m), cy + sy * (ph / 2 - m), d + br * 0.6], br, { sides: 6, bevel: 0 });
        }
      }
    }
    if (o.back !== false) {
      if (o.backing) o.backing(this);
      this.poly([[ox, oy, 0], [ox + w, oy, 0], [ox + w, oy + h, 0], [ox, oy + h, 0]], [0, 0, 1]);
    }
    return this;
  }
  // Raised plate with a recessed centre.
  frameRect(cx, cy, w, h, f, d, rec, b = 0.003) {
    const ring = (ins, z) => [[-1, -1], [1, -1], [1, 1], [-1, 1]].map(([sx, sy]) => [cx + sx * (w / 2 - ins), cy + sy * (h / 2 - ins), z]);
    const R = [ring(0, 0), ring(0, d - b), ring(b, d), ring(f - b, d), ring(f, d - b), ring(f, d - rec)];
    const out = [[0, -1, 0], [1, 0, 0], [0, 1, 0], [-1, 0, 0]];
    for (let k = 0; k + 1 < R.length; k++) for (let i = 0; i < 4; i++) {
      const j = (i + 1) % 4, o = out[i];
      const n = k === 0 ? o : k === 1 ? norm(add(o, [0, 0, 1])) : k === 2 ? [0, 0, 1] : k === 3 ? norm(add(mul(o, -1), [0, 0, 1])) : mul(o, -1);
      this.poly([R[k][i], R[k][j], R[k + 1][j], R[k + 1][i]], n, k === 1 || k === 3 ? 1 : 0);
    }
    this.poly(R[5], [0, 0, 1]);
    return this;
  }
  // Flat w x h sheet in XY facing +Z with V-grooves cut at the given positions.
  seams(w, h, o = {}) {
    const gw = o.width ?? 0.01, gd = o.depth ?? 0.006;
    const list = (v, total, every) => v || (every ? Array.from({ length: Math.max(0, Math.round(total / every) - 1) }, (_, i) => (i + 1) * total / Math.round(total / every)) : []);
    const xs = list(o.x, w, o.everyX ?? o.every ?? 1.2).map(x => x - w / 2), ys = list(o.y, h, o.everyY ?? o.every ?? 0).map(y => y - h / 2);
    // stations along an axis: [pos, z]
    const st = (cuts, total) => { const s = [[-total / 2, 0]]; for (const c of cuts.slice().sort((a, b) => a - b)) s.push([c - gw / 2, 0], [c, -gd], [c + gw / 2, 0]); s.push([total / 2, 0]); return s; };
    const X = st(xs, w), Y = st(ys, h);
    for (let i = 0; i + 1 < X.length; i++) for (let j = 0; j + 1 < Y.length; j++) {
      const q = [[X[i], Y[j]], [X[i + 1], Y[j]], [X[i + 1], Y[j + 1]], [X[i], Y[j + 1]]].map(([a, b]) => [a[0], b[0], Math.min(a[1], b[1])]);
      const n = norm(cross(sub(q[2], q[0]), sub(q[3], q[1])), [0, 0, 1]);
      const ids = q.map(p => this.v(p, n[2] < 0 ? mul(n, -1) : n, [p[0], p[1]]));
      this.quad(...ids);
    }
    return this;
  }

  // ------------------------------------------------------------ greebles
  greebles(w, h, o = {}) {
    const r = rng(o.seed ?? 1), depth = o.depth ?? 0.08, minC = o.minCell ?? Math.max(0.08, Math.min(w, h) / 6), dens = o.density ?? 1;
    const kinds = o.kinds || ['box', 'box', 'vent', 'pipe', 'cyl', 'stack', 'ribs'], bev = o.bevel ?? 0.004;
    const cells = [];
    const split = (x, y, cw, ch, l) => {
      if (Math.max(cw, ch) < minC * 2 || (l > 1 && r() < 0.28) || l > 6) { cells.push([x, y, cw, ch]); return; }
      const t = r.range(0.3, 0.7);
      if (cw > ch) { split(x, y, cw * t, ch, l + 1); split(x + cw * t, y, cw * (1 - t), ch, l + 1); } else { split(x, y, cw, ch * t, l + 1); split(x, y + ch * t, cw, ch * (1 - t), l + 1); }
    };
    split(-w / 2, -h / 2, w, h, 0);
    const bx = (x, y, sx, sy, d, z = 0, b = bev) => this.box([x, y, z + d / 2], [sx, sy, d], { bevel: Math.min(b, d * 0.4), skip: ['-z'] });
    for (const [x, y, cw, ch] of cells) {
      if (r() > dens) continue;
      const g = Math.min(cw, ch) * 0.08, W = cw - 2 * g, H = ch - 2 * g, cx = x + cw / 2, cy = y + ch / 2, d = depth * r.range(0.3, 1), kind = r.pick(kinds);
      if (o.each) o.each(this, kind, r);
      if (kind === 'box') bx(cx, cy, W, H, d);
      else if (kind === 'stack') { bx(cx, cy, W, H, d * 0.5); bx(cx + r.jit(0.1) * W, cy, W * 0.55, H * 0.55, d * 0.5, d * 0.5); }
      else if (kind === 'vent') { bx(cx, cy, W, H, d * 0.3); const k = clamp(Math.floor(H / 0.035), 2, 7); for (let i = 0; i < k; i++) bx(cx, y + g + H * (i + 0.5) / k, W * 0.86, H / k * 0.5, d * 0.3, d * 0.3, 0); }
      else if (kind === 'ribs') { const k = clamp(Math.floor(W / 0.045), 2, 6); for (let i = 0; i < k; i++) bx(x + g + W * (i + 0.5) / k, cy, W / k * 0.45, H, d, 0, 0); }
      else if (kind === 'cyl') this.cyl([cx, cy, 0], [cx, cy, d], Math.min(W, H) / 2, { sides: 12, bevel: d * 0.2 });
      else if (kind === 'pipe') {
        const pr = Math.min(Math.min(W, H) * 0.18, depth * 0.4), k = r.int(1, 3);
        for (let i = 0; i < k; i++) {
          const s = (i - (k - 1) / 2) * pr * 2.6; if (Math.abs(s) + pr > Math.min(W, H) / 2) continue;
          const [a, b] = cw > ch ? [[x + g, cy + s], [x + cw - g, cy + s]] : [[cx + s, y + g], [cx + s, y + ch - g]];
          this.tube([[a[0], a[1], 0], [a[0], a[1], d * 0.7], [b[0], b[1], d * 0.7], [b[0], b[1], 0]], pr, { sides: 6, caps: false, bend: pr * 1.5, bendSegs: 2 });
        }
      }
    }
    return this;
  }

  // Pipe with bends, flange collars and optional stand-off brackets toward `wall`.
  pipe(path, r = 0.04, o = {}) {
    const sides = o.sides || 10, every = o.flanges ?? 1.5;
    this.tube(path, r, { sides, bend: o.bend ?? r * 2.5, caps: o.caps });
    for (let s = 1; s < path.length; s++) {
      const a = path[s - 1], b = path[s], L = dist(a, b); if (L < 1e-4) continue;
      const d = mul(sub(b, a), 1 / L), k = every ? Math.floor(L / every) : 0;
      for (let i = 0; i < k; i++) {
        const c = madd(a, d, L * (i + 0.5) / k);
        this.tube([madd(c, d, -r * 0.4), madd(c, d, r * 0.4)], r * 1.3, { sides });
        if (o.wall && o.standoff) { const e = madd(c, d, r * 2); this.tube([e, madd(e, norm(o.wall), o.standoff + r)], r * 0.3, { sides: 4, caps: false }); }
      }
    }
    return this;
  }

  bounds() {
    const b = [Infinity, Infinity, Infinity, -Infinity, -Infinity, -Infinity];
    for (let i = 0; i < this.P.length; i += 3) for (let k = 0; k < 3; k++) { b[k] = Math.min(b[k], this.P[i + k]); b[k + 3] = Math.max(b[k + 3], this.P[i + k]); }
    return b;
  }

  // Same layout as unpacked kit geometry.
  toKit(name = 'run') {
    if (!this.mats[0]) { const s = surfCell('plain'); this.mats[0] = { cell: s.cell, size: s.size, col: [0.5, 0.5, 0.5], rough: s.rough, metal: s.metal, wear: s.wear, ao: 1 }; }
    const n = this.count, q = v => Math.round(clamp(v) * 255);
    const out = { name, n, pos: Float32Array.from(this.P), nor: new Int8Array(n * 3), uv: new Float32Array(n * 2), col: new Uint8Array(n * 4), srf: new Uint8Array(n * 4), idx: Uint32Array.from(this.I), b: this.bounds() };
    for (let i = 0; i < n; i++) {
      const m = this.mats[this.M[i]];
      for (let k = 0; k < 3; k++) { out.nor[i * 3 + k] = Math.round(this.N[i * 3 + k] * 127); out.col[i * 4 + k] = q(m.col[k]); }
      out.col[i * 4 + 3] = q(m.ao);
      out.uv[i * 2] = this.UV[i * 2] / m.size; out.uv[i * 2 + 1] = this.UV[i * 2 + 1] / m.size;
      out.srf[i * 4] = m.cell; out.srf[i * 4 + 1] = q(m.rough); out.srf[i * 4 + 2] = q(m.metal); out.srf[i * 4 + 3] = Math.round(clamp(this.W[i] * m.wear) * 127) << 1;
    }
    return out;
  }
}
