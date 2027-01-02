// Small mesh builder shared by the architecture kit, vehicles and props.
// A vertex is placed at  position * size + (b.x * P.x, b.y * P.y + b.z * P.z, 0) + c,
// so one template stretches to any size while trims and bevels keep their thickness.

export class Mesher {
  constructor() { this.p = []; this.n = []; this.b = []; this.c = []; this.k = []; this.i = []; this.nv = 0; this.slot = 0; this.ao = 1; this.wear = 0; this.aux = 0; this.stack = []; this.m = null; this.mode = 'plain'; this.ref = [1, 1, 1]; }

  // Everything added until pop() is given in metres for a template of reference size `ref`,
  // and scales with the instance.
  set(slot = 0, ao = 1, wear = 0, aux = 0) { this.slot = slot; this.ao = ao; this.wear = wear; this.aux = aux; return this; }

  v(x, y, z, nx, ny, nz, o) {
    let cx = 0, cy = 0, cz = 0, bx = 0, by = 0, bz = 0;
    if (o) { cx = o[0] || 0; cy = o[1] || 0; cz = o[2] || 0; bx = o[3] || 0; by = o[4] || 0; bz = o[5] || 0; }
    if (this.m) {
      const m = this.m;
      [x, y, z] = [m[0] * x + m[3] * y + m[6] * z + m[9], m[1] * x + m[4] * y + m[7] * z + m[10], m[2] * x + m[5] * y + m[8] * z + m[11]];
      [nx, ny, nz] = [m[0] * nx + m[3] * ny + m[6] * nz, m[1] * nx + m[4] * ny + m[7] * nz, m[2] * nx + m[5] * ny + m[8] * nz];
      const l = Math.hypot(nx, ny, nz) || 1; nx /= l; ny /= l; nz /= l;
    }
    this.p.push(x / this.ref[0], y / this.ref[1], z / this.ref[2]);
    this.n.push(nx, ny, nz); this.b.push(bx, by, bz); this.c.push(cx, cy, cz);
    this.k.push(this.slot, this.ao, this.wear, this.aux);
    return this.nv++;
  }
  tri(a, b, c) { this.i.push(a, b, c); }
  quadI(a, b, c, d) { this.i.push(a, b, c, a, c, d); }

  // transform: column-major 3x3 + translation
  push(m) { this.stack.push(this.m); this.m = this.m ? mul(this.m, m) : m; return this; }
  pop() { this.m = this.stack.pop() || null; return this; }
  at(x, y, z, ry = 0, rx = 0, rz = 0, s = 1) { return this.push(mat(x, y, z, ry, rx, rz, s)); }

  // Flat quad, counter-clockwise seen from the front.
  quad(a, b, c, d, n) {
    n = n || fnorm(a, b, c);
    const i = this.v(...a, ...n); this.v(...b, ...n); this.v(...c, ...n); this.v(...d, ...n);
    this.quadI(i, i + 1, i + 2, i + 3); return this;
  }
  face(a, b, c, n) {
    n = n || fnorm(a, b, c);
    const i = this.v(...a, ...n); this.v(...b, ...n); this.v(...c, ...n); this.tri(i, i + 1, i + 2); return this;
  }

  // Axis box from corner to corner. skip: string of faces to omit from 'xXyYzZ' (lower = negative side).
  box(x0, y0, z0, x1, y1, z1, skip = '') {
    if (x0 > x1) [x0, x1] = [x1, x0]; if (y0 > y1) [y0, y1] = [y1, y0]; if (z0 > z1) [z0, z1] = [z1, z0];
    if (!skip.includes('Z')) this.quad([x0, y0, z1], [x1, y0, z1], [x1, y1, z1], [x0, y1, z1], [0, 0, 1]);
    if (!skip.includes('z')) this.quad([x1, y0, z0], [x0, y0, z0], [x0, y1, z0], [x1, y1, z0], [0, 0, -1]);
    if (!skip.includes('X')) this.quad([x1, y0, z1], [x1, y0, z0], [x1, y1, z0], [x1, y1, z1], [1, 0, 0]);
    if (!skip.includes('x')) this.quad([x0, y0, z0], [x0, y0, z1], [x0, y1, z1], [x0, y1, z0], [-1, 0, 0]);
    if (!skip.includes('Y')) this.quad([x0, y1, z1], [x1, y1, z1], [x1, y1, z0], [x0, y1, z0], [0, 1, 0]);
    if (!skip.includes('y')) this.quad([x0, y0, z0], [x1, y0, z0], [x1, y0, z1], [x0, y0, z1], [0, -1, 0]);
    return this;
  }
  // centred in x,z standing on y
  cbox(x, y, z, w, h, d, skip) { return this.box(x - w / 2, y, z - d / 2, x + w / 2, y + h, z + d / 2, skip); }

  // Box with chamfered edges (fixed size geometry).
  bbox(x0, y0, z0, x1, y1, z1, r = 0.02, skip = '') {
    r = Math.min(r, (x1 - x0) / 2.01, (y1 - y0) / 2.01, (z1 - z0) / 2.01);
    const lo = [x0, y0, z0], hi = [x1, y1, z1], names = 'xXyYzZ';
    const P = (s, ax) => { const q = [0, 0, 0]; for (let a = 0; a < 3; a++) q[a] = s[a] > 0 ? hi[a] - (a === ax ? 0 : r) : lo[a] + (a === ax ? 0 : r); return q; };
    const w0 = this.wear;
    for (let a = 0; a < 3; a++) for (const s of [-1, 1]) {
      if (skip.includes(names[a * 2 + (s > 0 ? 1 : 0)])) continue;
      const u = (a + 1) % 3, v = (a + 2) % 3, n = [0, 0, 0]; n[a] = s;
      const cs = [[-1, -1], [1, -1], [1, 1], [-1, 1]].map(([i, j]) => { const q = [0, 0, 0]; q[a] = s; q[u] = i; q[v] = j * s; return P(q, a); });
      this.quad(...cs, n);
    }
    this.wear = Math.max(w0, 1);
    for (let a = 0; a < 3; a++) {
      const u = (a + 1) % 3, v = (a + 2) % 3;
      for (const su of [-1, 1]) for (const sv of [-1, 1]) {
        if (skip.includes(names[u * 2 + (su > 0 ? 1 : 0)]) || skip.includes(names[v * 2 + (sv > 0 ? 1 : 0)])) continue;
        const s0 = [0, 0, 0], s1 = [0, 0, 0]; s0[a] = -1; s1[a] = 1; s0[u] = s1[u] = su; s0[v] = s1[v] = sv;
        const n = [0, 0, 0]; n[u] = su * Math.SQRT1_2; n[v] = sv * Math.SQRT1_2;
        this.quadOut(P(s0, u), P(s1, u), P(s1, v), P(s0, v), n);
      }
    }
    for (const i of [-1, 1]) for (const j of [-1, 1]) for (const k of [-1, 1]) {
      const s = [i, j, k]; if (s.some((q, a) => skip.includes(names[a * 2 + (q > 0 ? 1 : 0)]))) continue;
      this.triOut(P(s, 0), P(s, 1), P(s, 2), s.map(q => q * 0.57735));
    }
    this.wear = w0; return this;
  }
  quadOut(a, b, c, d, n) { const f = fnorm(a, b, c); return f[0] * n[0] + f[1] * n[1] + f[2] * n[2] < 0 ? this.quad(a, d, c, b, n) : this.quad(a, b, c, d, n); }
  triOut(a, b, c, n) { const f = fnorm(a, b, c); return f[0] * n[0] + f[1] * n[1] + f[2] * n[2] < 0 ? this.face(a, c, b, n) : this.face(a, b, c, n); }

  // Surface of revolution about Y. prof: [[r, y], ...] bottom to top (outside on the right).
  lathe(prof, seg = 12, { x = 0, y = 0, z = 0, a0 = 0, a1 = Math.PI * 2, flat = false, sz = 1, crease = 0.6 } = {}) {
    const N = prof.length, en = [];
    for (let i = 0; i < N - 1; i++) { const dr = prof[i + 1][0] - prof[i][0], dy = prof[i + 1][1] - prof[i][1], l = Math.hypot(dr, dy) || 1; en.push([dy / l, -dr / l]); }
    const vn = (i, e) => {
      const o = e === i ? i - 1 : i; // neighbouring edge
      const A = en[e], B = en[o];
      if (!B || flat || A[0] * B[0] + A[1] * B[1] < crease) return A;
      const nx = A[0] + B[0], ny = A[1] + B[1], l = Math.hypot(nx, ny) || 1; return [nx / l, ny / l];
    };
    for (let i = 0; i < N - 1; i++) {
      const n0 = vn(i, i), n1 = vn(i + 1, i), base = this.nv;
      if (prof[i][2] !== undefined) this.slot = prof[i][2];
      if (flat) {
        for (let s = 0; s < seg; s++) {
          const t0 = a0 + (a1 - a0) * s / seg, t1 = a0 + (a1 - a0) * (s + 1) / seg, tm = (t0 + t1) / 2;
          const pt = (q, t) => [x + Math.sin(t) * q[0], y + q[1], z + Math.cos(t) * q[0] * sz];
          const n = [Math.sin(tm) * en[i][0], en[i][1], Math.cos(tm) * en[i][0]];
          const A = pt(prof[i], t0), B = pt(prof[i], t1), C = pt(prof[i + 1], t1), D = pt(prof[i + 1], t0);
          if (prof[i + 1][0] === 0) this.face(A, B, C, n); else if (prof[i][0] === 0) this.face(A, C, D, n); else this.quad(A, B, C, D, n);
        }
        continue;
      }
      for (let s = 0; s <= seg; s++) {
        const t = a0 + (a1 - a0) * s / seg, sn = Math.sin(t), cs = Math.cos(t);
        this.v(x + sn * prof[i][0], y + prof[i][1], z + cs * prof[i][0] * sz, sn * n0[0], n0[1], cs * n0[0]);
        this.v(x + sn * prof[i + 1][0], y + prof[i + 1][1], z + cs * prof[i + 1][0] * sz, sn * n1[0], n1[1], cs * n1[0]);
      }
      for (let s = 0; s < seg; s++) { const q = base + s * 2; this.quadI(q, q + 2, q + 3, q + 1); }
    }
    return this;
  }
  cyl(x, y, z, r0, r1, h, seg = 10, caps = 'tb') {
    const p = []; if (caps.includes('b')) p.push([0, 0]); p.push([r0, 0], [r1, h]); if (caps.includes('t') && r1 > 0) p.push([0, h]);
    return this.lathe(p, seg, { x, y, z, crease: 0.5 });
  }
  ball(x, y, z, r, seg = 8, rings = 6, sy = 1) {
    const p = []; for (let i = 0; i <= rings; i++) { const a = -Math.PI / 2 + Math.PI * i / rings; p.push([Math.max(0, Math.cos(a) * r) * (i === 0 || i === rings ? 0 : 1), Math.sin(a) * r * sy]); }
    return this.lathe(p, seg, { x, y, z, crease: -1 });
  }
  // Round bar between two points.
  rod(a, b, r, seg = 6, r1 = r, caps = false) {
    const d = sub(b, a), L = Math.hypot(...d); if (L < 1e-6) return this;
    this.push(along(a, d));
    this.cyl(0, 0, 0, r, r1, L, seg, caps ? 'tb' : '');
    return this.pop();
  }
  // Square bar between two points.
  beam(a, b, w, h = w, caps = '') {
    const d = sub(b, a), L = Math.hypot(...d); if (L < 1e-6) return this;
    this.push(along(a, d)); this.box(-w / 2, 0, -h / 2, w / 2, L, h / 2, caps === 'c' ? '' : 'yY'); return this.pop();
  }
  tube(pts, r, seg = 6) {
    // smooth-ish polyline tube
    let prev = -1;
    for (let i = 0; i < pts.length; i++) {
      const d = norm(sub(pts[Math.min(i + 1, pts.length - 1)], pts[Math.max(i - 1, 0)]));
      const up = Math.abs(d[1]) > 0.95 ? [1, 0, 0] : [0, 1, 0], u = norm(cross(up, d)), v = cross(d, u), base = this.nv;
      const rr = typeof r === 'function' ? r(i / (pts.length - 1)) : r;
      for (let s = 0; s <= seg; s++) {
        const t = s / seg * Math.PI * 2, c = Math.cos(t), sn = Math.sin(t), n = [u[0] * c + v[0] * sn, u[1] * c + v[1] * sn, u[2] * c + v[2] * sn];
        this.v(pts[i][0] + n[0] * rr, pts[i][1] + n[1] * rr, pts[i][2] + n[2] * rr, ...n);
      }
      if (prev >= 0) for (let s = 0; s < seg; s++) this.quadI(prev + s, prev + s + 1, base + s + 1, base + s);
      prev = base;
    }
    return this;
  }
  // Extrude a 2D outline (counter-clockwise in XY) from z0 to z1.
  extrude(pts, z0, z1, { caps = 'fb', smooth = false } = {}) {
    if (area(pts) < 0) pts = pts.slice().reverse();
    const n = pts.length;
    for (let i = 0; i < n; i++) {
      const a = pts[i], b = pts[(i + 1) % n], dx = b[0] - a[0], dy = b[1] - a[1], l = Math.hypot(dx, dy); if (l < 1e-9) continue;
      this.quad([a[0], a[1], z0], [b[0], b[1], z0], [b[0], b[1], z1], [a[0], a[1], z1], [dy / l, -dx / l, 0]);
    }
    if (caps) {
      const tris = triangulate(pts);
      for (const [side, z, s] of [['f', z1, 1], ['b', z0, -1]]) {
        if (!caps.includes(side)) continue;
        const base = this.nv; for (const p of pts) this.v(p[0], p[1], z, 0, 0, s);
        for (let t = 0; t < tris.length; t += 3) s > 0 ? this.tri(base + tris[t], base + tris[t + 1], base + tris[t + 2]) : this.tri(base + tris[t], base + tris[t + 2], base + tris[t + 1]);
      }
    }
    return this;
  }
  // Extrude an outline given in (z, y) along X from x0 to x1.
  extrudeX(pts, x0, x1, o) { this.push([0, 0, -1, 0, 1, 0, 1, 0, 0, 0, 0, 0]); this.extrude(pts.map(([z, y]) => [-z, y]), x0, x1, o); return this.pop(); }
  // Extrude an outline given in (x, z) along Y.
  extrudeY(pts, y0, y1, o) { this.push([1, 0, 0, 0, 0, -1, 0, 1, 0, 0, 0, 0]); this.extrude(pts.map(([x, z]) => [x, -z]), y0, y1, o); return this.pop(); }
}

export const sub = (a, b) => [a[0] - b[0], a[1] - b[1], a[2] - b[2]];
export const cross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
export const norm = a => { const l = Math.hypot(a[0], a[1], a[2]) || 1; return [a[0] / l, a[1] / l, a[2] / l]; };
export const fnorm = (a, b, c) => norm(cross(sub(b, a), sub(c, a)));
const area = p => { let s = 0; for (let i = 0; i < p.length; i++) { const a = p[i], b = p[(i + 1) % p.length]; s += a[0] * b[1] - b[0] * a[1]; } return s / 2; };

export function mat(x, y, z, ry = 0, rx = 0, rz = 0, s = 1) {
  const [sx, sy, sz] = Array.isArray(s) ? s : [s, s, s];
  const cy = Math.cos(ry), ny = Math.sin(ry), cx = Math.cos(rx), nx = Math.sin(rx), cz = Math.cos(rz), nz = Math.sin(rz);
  // R = Ry * Rx * Rz
  const Ry = [cy, 0, -ny, 0, 1, 0, ny, 0, cy, x, y, z], Rx = [1, 0, 0, 0, cx, nx, 0, -nx, cx, 0, 0, 0], Rz = [cz * sx, nz * sx, 0, -nz * sy, cz * sy, 0, 0, 0, sz, 0, 0, 0];
  return mul(mul(Ry, Rx), Rz);
}
export function mul(a, b) {
  const o = new Array(12);
  for (let c = 0; c < 4; c++) for (let r = 0; r < 3; r++) o[c * 3 + r] = a[r] * b[c * 3] + a[3 + r] * b[c * 3 + 1] + a[6 + r] * b[c * 3 + 2] + (c === 3 ? a[9 + r] : 0);
  return o;
}
// Frame whose +Y runs along d from a.
export function along(a, d) {
  const y = norm(d), t = Math.abs(y[1]) > 0.99 ? [0, 0, 1] : [0, 1, 0];
  const x = norm(cross(y, t)), z = cross(x, y);
  return [...x, ...y, ...z, ...a];
}

// Ear clipping for simple counter-clockwise polygons.
export function triangulate(p) {
  const idx = p.map((_, i) => i), out = [];
  const cr = (a, b, c) => (b[0] - a[0]) * (c[1] - a[1]) - (b[1] - a[1]) * (c[0] - a[0]);
  let guard = 0;
  while (idx.length > 3 && guard++ < 5000) {
    let cut = false;
    for (let i = 0; i < idx.length; i++) {
      const ia = idx[(i + idx.length - 1) % idx.length], ib = idx[i], ic = idx[(i + 1) % idx.length], a = p[ia], b = p[ib], c = p[ic];
      if (cr(a, b, c) <= 1e-12) continue;
      let ok = true;
      for (const j of idx) { if (j === ia || j === ib || j === ic) continue; const q = p[j]; if (cr(a, b, q) >= 0 && cr(b, c, q) >= 0 && cr(c, a, q) >= 0) { ok = false; break; } }
      if (!ok) continue;
      out.push(ia, ib, ic); idx.splice(i, 1); cut = true; break;
    }
    if (!cut) break;
  }
  for (let i = 1; i < idx.length - 1; i++) out.push(idx[0], idx[i], idx[i + 1]);
  return out;
}
