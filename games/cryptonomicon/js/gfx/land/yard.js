// A builder's kit over a Batch: scanned surfaces tinted per piece, so that many colours of
// one material share a draw call, and the shapes that ships, camps and ruins are made of.
import * as THREE from '../three.js';
import { plain } from '../build.js';
import { Pen } from './kit.js';
import { tinted } from './surfaces.js';

const PI = Math.PI;
// A tinted scanned surface. x: extra surface options.
export function mat(n, color = 0xffffff, alb = 0.25, x) { const [spec, tint] = tinted(n, color, alb, x ? { x, desat: x.desat } : {}); return { spec, tint }; }
export const raw = (n, alb = 0.25, x = {}) => mat(n, 0xffffff, alb, { desat: 0, ...x });

export class Yard {
  constructor(b, lod = 2) { this.b = b; this.lod = lod; }
  n(k) { return Math.max(4, Math.round(k * [0.5, 0.7, 1][Math.min(2, this.lod)])); }
  pen(m, k = 1, o) { const p = new Pen(this.b, m, o); if (k !== 1) p.k(k); return p; }
  at(x, y, z, ry, fn, s = 1) { this.b.at(x, y, z, ry, () => fn(this), s); return this; }
  box(m, w, h, d, x, y, z, o = {}) {
    if (!m.tint) { this.b.box(m, w, h, d, x, y, z, o); return this; }
    this.b.box(m.spec, w, h, d, x, y, z, o); const k = o.k ?? 1; this.b.boxes[this.b.boxes.length - 1].P.col.setRGB(m.tint[0] * k, m.tint[1] * k, m.tint[2] * k); return this;
  }
  // cheap unbevelled box
  bit(m, w, h, d, x, y, z, k = 1, skip = '') { this.pen(m, k).box(w, h, d, x, y, z, skip); return this; }
  add(m, geo, o = {}) {
    if (!m.tint) { this.b.add(geo, m, o); return this; }
    const P = this.b.piece(m.spec, o), g = P.g, from = g.c.length, k = o.k ?? 1;
    this.b.add(geo, m.spec, { ...o, k: 1 });
    for (let i = from; i < g.c.length; i += 3) { g.c[i] *= m.tint[0] * k; g.c[i + 1] *= m.tint[1] * k; g.c[i + 2] *= m.tint[2] * k; }
    return this;
  }
  tube(m, pts, r, n = 6, r1 = r, k = 1) { this.pen(m, k, { relief: 0 }).tube(pts, r, n, r1); return this; }
  rod(m, a, c, r, n = 6, r1 = r, k = 1) { return this.tube(m, [a, c], r, n, r1, k); }
  lathe(m, prof, x, y, z, n = 12, k = 1) { this.pen(m, k).lathe(prof, x, y, z, this.n(n)); return this; }
  cyl(m, r, h, x, y, z, n = 12, r2 = r, k = 1) { return this.lathe(m, [[r, 0], [r2, h], [r2, h], [0, h]], x, y, z, n, k); }
  // cylinder lying along x (axis 'x') or z, centred
  drum(m, r, len, x, y, z, axis = 'x', n = 12, k = 1) {
    this.b.push(x, y, z, 0, axis === 'z' ? PI / 2 : 0, axis === 'x' ? PI / 2 : 0);
    this.pen(m, k).lathe([[0, -len / 2], [r, -len / 2], [r, -len / 2], [r, len / 2], [r, len / 2], [0, len / 2]], 0, 0, 0, this.n(n)); this.b.pop(); return this;
  }
  ball(m, r, x, y, z, s = [1, 1, 1], k = 1, n = 10) { return this.add(m, new THREE.SphereGeometry(r, this.n(n), Math.max(4, this.n(n) >> 1)).scale(...s).translate(x, y, z), { k, relief: 0 }); }
  ring(m, R, r, x, y, z, { flat = false, k = 1, n = 16, arc = PI * 2, rz = 0 } = {}) {
    const g = new THREE.TorusGeometry(R, r, this.lod > 1 ? 6 : 4, this.n(n), arc); if (rz) g.rotateZ(rz); if (flat) g.rotateX(PI / 2);
    return this.add(m, g.translate(x, y, z), { k, relief: 0 });
  }
  grid(m, nu, nv, f, o = {}) { this.pen(m, o.k ?? 1, o.relief === undefined ? {} : { relief: o.relief }).grid(nu, nv, f, o); return this; }
  cable(m, a, c, sag = 0.5, r = 0.02, n = 6) {
    const pts = []; for (let i = 0; i <= n; i++) { const t = i / n; pts.push([a[0] + (c[0] - a[0]) * t, a[1] + (c[1] - a[1]) * t - sag * 4 * t * (1 - t), a[2] + (c[2] - a[2]) * t]); }
    return this.tube(m, pts, r, 4);
  }
  rail(m, pts, h = 1, step = 1.8, r = 0.025, rows = [0.5, 1]) {
    for (const k of rows) this.tube(m, pts.map(p => [p[0], p[1] + h * k, p[2]]), r * 0.85, 4);
    for (let j = 0; j < pts.length - 1; j++) {
      const a = pts[j], c = pts[j + 1], n = Math.max(1, Math.round(Math.hypot(c[0] - a[0], c[2] - a[2]) / step));
      for (let i = j ? 1 : 0; i <= n; i++) { const t = i / n, x = a[0] + (c[0] - a[0]) * t, y = a[1] + (c[1] - a[1]) * t, z = a[2] + (c[2] - a[2]) * t; this.rod(m, [x, y, z], [x, y + h, z], r, 4); }
    }
    return this;
  }
  // Walls swept around a plan outline [[x,z],...] (clockwise seen from above or not), with a lid.
  // prof: [[inset, y], ...] from bottom to top.
  sweep(m, plan, prof, { lid = true, k = 1, floor = false, lidM = m } = {}) {
    let area = 0; const N = plan.length;
    for (let i = 0; i < N; i++) { const [x0, z0] = plan[i], [x1, z1] = plan[(i + 1) % N]; area += x0 * z1 - x1 * z0; }
    const P = area > 0 ? plan : plan.slice().reverse(); // counter-clockwise in (x,z)
    const nrm = P.map((p, i) => { const a = P[(i + N - 1) % N], c = P[(i + 1) % N]; const e1 = [p[0] - a[0], p[1] - a[1]], e2 = [c[0] - p[0], c[1] - p[1]]; const l1 = Math.hypot(...e1) || 1, l2 = Math.hypot(...e2) || 1;
      const n1 = [e1[1] / l1, -e1[0] / l1], n2 = [e2[1] / l2, -e2[0] / l2]; let nx = n1[0] + n2[0], nz = n1[1] + n2[1]; const l = Math.hypot(nx, nz) || 1; nx /= l; nz /= l; const s = 1 / Math.max(0.5, nx * n1[0] + nz * n1[1]); return [nx, nz, s, n1[0] * n2[0] + n1[1] * n2[1] > 0.8]; });
    const at = (i, ins) => [P[i][0] - nrm[i][0] * ins * nrm[i][2], P[i][1] - nrm[i][1] * ins * nrm[i][2]];
    const pen = this.pen(m, k), sc = pen.P.scale;
    for (let j = 0; j < prof.length - 1; j++) {
      const [i0, y0] = prof[j], [i1, y1] = prof[j + 1], dy = y1 - y0, di = i1 - i0, l = Math.hypot(dy, di) || 1; let run = 0;
      for (let i = 0; i < N; i++) {
        const q = (i + 1) % N, a = at(i, i0), b = at(q, i0), c = at(q, i1), d = at(i, i1);
        const ex = P[q][0] - P[i][0], ez = P[q][1] - P[i][1], L = Math.hypot(ex, ez) || 1e-6, fx = ez / L, fz = -ex / L;
        const na = nrm[i][3] ? nrm[i] : [fx, fz], nb = nrm[q][3] ? nrm[q] : [fx, fz];
        const V = (p, y, n, u) => pen.v(p[0], y, p[1], n[0] * dy / l, di / l, n[1] * dy / l, u / sc, -y / sc);
        const o = V(a, y0, na, -run); V(b, y0, nb, -run - L); V(c, y1, nb, -run - L); V(d, y1, na, -run);
        pen.t(o, o + 2, o + 1); pen.t(o, o + 3, o + 2); run += L;
      }
    }
    const cap = (mm, [ins, y], up) => {
      const p = this.pen(mm, k), pts = P.map((_, i) => at(i, ins)), tri = THREE.ShapeUtils.triangulateShape(pts.map(q => new THREE.Vector2(q[0], q[1])), []);
      const o = p.P.g.count; for (const [x, z] of pts) p.v(x, y, z, 0, up ? 1 : -1, 0);
      for (const [a, b, c] of tri) { const cr = (pts[b][0] - pts[a][0]) * (pts[c][1] - pts[a][1]) - (pts[b][1] - pts[a][1]) * (pts[c][0] - pts[a][0]); ((cr < 0) === up) ? p.t(o + a, o + b, o + c) : p.t(o + a, o + c, o + b); }
    };
    if (lid) cap(lidM, prof[prof.length - 1], true);
    if (floor) cap(m, prof[0], false);
    return this;
  }
  // a block with rounded corners in plan
  house(m, w, h, d, x, y, z, r = 0.5, o = {}) {
    const t = o.taper || 0, e = o.lip || 0;
    return this.sweep(m, rounded(w, d, x, z, r, o.back ?? r, this.lod ? 4 : 2), e ? [[0, y], [t, y + h - e], [t + e, y + h]] : [[0, y], [t, y + h]], o);
  }
  // cloth stretched over a frame, sagging between its edges
  sheet(m, a, b, c, d, sag = 0.1, n = 6, k = 1) {
    const f = (u, v) => { const p = [0, 1, 2].map(i => (a[i] * (1 - u) + b[i] * u) * (1 - v) + (d[i] * (1 - u) + c[i] * u) * v); p[1] -= sag * Math.sin(u * PI) * Math.sin(v * PI); return p; };
    const q = this.lod ? n : 2; return this.grid(m, q, q, f, { two: true, k, relief: 0, uv: (u, v, p) => [(p[0] + p[2] * 0.3) / 2, (p[2] + p[1]) / 2] });
  }
  // a tarpaulin thrown over a stack
  tarp(m, w, h, d, x, y, z, seed = 0, k = 1) {
    const s = this.lod ? 10 : 4, g = new THREE.BoxGeometry(w, h, d, s, Math.max(2, s >> 1), s), p = g.attributes.position;
    for (let i = 0; i < p.count; i++) {
      const px = p.getX(i), py = p.getY(i), pz = p.getZ(i), t = (py + h / 2) / h, top = t > 0.99;
      const wr = Math.sin(px * 5 + pz * 4 + seed) * 0.05 + Math.sin(px * 11 - pz * 9 + seed * 2) * 0.02, f = 1.1 - t * 0.14 + wr * (1 - t * 0.7);
      const dome = Math.max(0, 1 - (px / w * 2) ** 2) * Math.max(0, 1 - (pz / d * 2) ** 2);
      p.setXYZ(i, px * f + x, y + t * h + (top ? dome * h * 0.12 - 0.05 : 0) + wr * 0.5, pz * f + z);
    }
    g.deleteAttribute('normal'); g.deleteAttribute('uv');
    const mg = mergeV(g); mg.computeVertexNormals(); return this.add(m, mg, { k, relief: 0 });
  }
  coil(m, x, y, z, r = 0.35, turns = 4) {
    const pts = [], n = this.lod ? 14 : 8;
    for (let i = 0; i <= turns * n; i++) { const a = i / n * PI * 2, t = i / (turns * n); pts.push([x + Math.cos(a) * r * (1 - t * 0.12), y + 0.035 + t * turns * 0.06, z + Math.sin(a) * r * (1 - t * 0.12)]); }
    return this.rope(m, pts, 0.035);
  }
  rope(m, pts, r = 0.03) { // tube with the lay of the strands running along it
    const p = this.pen(m, 1, { relief: 0 }), n = this.lod > 1 ? 6 : 4, o = p.P.g.count, V = pts.map(q => new THREE.Vector3(...q)); let a = null, len = 0;
    for (let j = 0; j < V.length; j++) {
      const d = V[Math.min(j + 1, V.length - 1)].clone().sub(V[Math.max(j - 1, 0)]).normalize();
      if (!a) a = Math.abs(d.y) < 0.9 ? new THREE.Vector3(0, 1, 0) : new THREE.Vector3(1, 0, 0);
      a.addScaledVector(d, -a.dot(d)).normalize(); const b = d.clone().cross(a); if (j) len += V[j].distanceTo(V[j - 1]);
      for (let i = 0; i <= n; i++) { const t = i / n * PI * 2, c = Math.cos(t), s = Math.sin(t), nx = a.x * c + b.x * s, ny = a.y * c + b.y * s, nz = a.z * c + b.z * s; p.v(V[j].x + nx * r, V[j].y + ny * r, V[j].z + nz * r, nx, ny, nz, i / n, len / (r * 8)); }
    }
    for (let j = 0; j < V.length - 1; j++) for (let i = 0; i < n; i++) { const q = o + j * (n + 1) + i; p.t(q, q + 1, q + n + 1); p.t(q + 1, q + n + 2, q + n + 1); }
    return this;
  }
  // braced packing case
  crate(m, x, y, z, w, h, d, ry = 0, k = 1) {
    return this.at(x, y, z, ry, () => {
      this.box(m, w, h, d, 0, 0, 0, { k }); if (!this.lod) return;
      const p = this.pen(m, k * 0.78), e = Math.min(0.12, w * 0.1);
      for (const s of [-1, 1]) {
        for (const t of [0, h - e]) { p.box(w + 0.04, e, 0.04, 0, t, s * d / 2); p.box(0.04, e, d + 0.04, s * w / 2, t, 0); }
        for (const t of [-1, 1]) p.box(e, h, e, s * (w / 2 - e / 2 + 0.02), 0, t * (d / 2 - e / 2 + 0.02));
      }
    });
  }
  ladder(m, x, y, z, h, ry = 0, w = 0.5) {
    return this.at(x, y, z, ry, () => { for (const s of [-1, 1]) this.rod(m, [s * w / 2, 0, 0], [s * w / 2, h, 0], 0.025, 5); for (let t = 0.3; t < h; t += 0.32) this.rod(m, [-w / 2, t, 0], [w / 2, t, 0], 0.016, 4); });
  }
  // inclined stair from (0,0,0) rising h over run toward -z
  stair(m, x, y, z, ry, h, run, w = 0.8) {
    return this.at(x, y, z, ry, () => {
      const n = Math.round(h / 0.28);
      for (const s of [-1, 1]) { this.rod(m, [s * w / 2, 0, 0], [s * w / 2, h, -run], 0.05, 4); this.rod(m, [s * w / 2, 0.95, 0], [s * w / 2, h + 0.95, -run], 0.022, 4); this.rod(m, [s * w / 2, 0, 0], [s * w / 2, 0.95, 0], 0.022, 4); }
      const p = this.pen(m, 0.85); for (let i = 1; i < n; i++) p.box(w, 0.03, run / n * 1.1, 0, i / n * h, -i / n * run);
    });
  }
}

export function rounded(w, d, x, z, r, back = r, n = 4) {
  const out = [];
  for (const [sx, sz, a0, rr0] of [[1, 1, 0, r], [-1, 1, 1, r], [-1, -1, 2, back], [1, -1, 3, back]]) {
    const rr = Math.max(0.01, Math.min(rr0, w / 2 - 0.01, d / 2 - 0.01));
    for (let i = 0; i <= n; i++) { const a = (a0 + i / n) * PI / 2; out.push([x + sx * (w / 2 - rr) + rr * Math.cos(a), z + sz * (d / 2 - rr) + rr * Math.sin(a)]); }
  }
  return out;
}
function mergeV(g) {
  const P = g.attributes.position, I = g.index.array, map = new Map(), pos = [], idx = [];
  for (let i = 0; i < I.length; i++) {
    const j = I[i], x = P.getX(j), y = P.getY(j), z = P.getZ(j), k = `${x.toFixed(3)},${y.toFixed(3)},${z.toFixed(3)}`;
    if (!map.has(k)) { map.set(k, pos.length / 3); pos.push(x, y, z); } idx.push(map.get(k));
  }
  const o = new THREE.BufferGeometry(); o.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); o.setIndex(idx); return o;
}
export const glass = () => plain(0x101820, 0.08, 0.6);
export const iron = () => plain(0x2c2e30, 0.55, 0.6);
export const chrome = () => plain(0xb0b4b8, 0.28, 0.95);
export const brass = () => plain(0x9a7a40, 0.35, 0.9);
