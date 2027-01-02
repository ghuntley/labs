// Geometry for relief: chamfered solids, and the per-vertex description that
// lets a shader know how far each pixel lies from an open edge or how sharply
// the surface curves away.
//
// Per vertex, in the frame of the merged mesh:
//   aQ    quaternion of the face frame (x = A, y = B, z = N); for shells, xyz = axis of least curvature
//   aEdge framed: metres to the edges at -A, +A, -B, +B.  disc: x, y in the frame, radius, sides.
//         shell: curvature across and along the axis.
//   aAux  mode, depth scale, seam pitch (0 = none), wear
import * as THREE from 'three';

export const MODE = { NONE: 0, FACE: 1, DISC: 2, SHELL: 3 };
export const FAR = 1e4;

const _m4 = new THREE.Matrix4(), _q = new THREE.Quaternion();
export function frameQ(A, N, out = [0, 0, 0, 1]) {
  const B = new THREE.Vector3().crossVectors(N, A).normalize(), A2 = new THREE.Vector3().crossVectors(B, N);
  _q.setFromRotationMatrix(_m4.makeBasis(A2, B, N));
  out[0] = _q.x; out[1] = _q.y; out[2] = _q.z; out[3] = _q.w; return out;
}

/** Width of the chamfer for a solid of these proportions. */
export const bevelFor = (a, b, c) => { const m = Math.min(a, b, c); return m < 0.025 ? 0 : Math.min(0.03, Math.max(0.004, m * 0.06), m * 0.25); };

function builder() {
  const P = [], N = [], PN = [], F = [], I = [];
  return {
    P, N, PN, F, I,
    v(p, n, pn, f) { P.push(p[0], p[1], p[2]); N.push(n[0], n[1], n[2]); PN.push(pn[0], pn[1], pn[2]); F.push(f); return F.length - 1; },
    tri(a, b, c) { // wind to agree with the normals
      const ux = P[b * 3] - P[a * 3], uy = P[b * 3 + 1] - P[a * 3 + 1], uz = P[b * 3 + 2] - P[a * 3 + 2], vx = P[c * 3] - P[a * 3], vy = P[c * 3 + 1] - P[a * 3 + 1], vz = P[c * 3 + 2] - P[a * 3 + 2];
      const d = (uy * vz - uz * vy) * (N[a * 3] + N[b * 3] + N[c * 3]) + (uz * vx - ux * vz) * (N[a * 3 + 1] + N[b * 3 + 1] + N[c * 3 + 1]) + (ux * vy - uy * vx) * (N[a * 3 + 2] + N[b * 3 + 2] + N[c * 3 + 2]);
      if (d < 0) I.push(a, c, b); else I.push(a, b, c);
    },
    quad(a, b, c, d) { this.tri(a, b, c); this.tri(a, c, d); },
    done(shape) {
      const g = new THREE.BufferGeometry();
      g.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(N, 3));
      g.setIndex(I); g.userData.shape = { ...shape, pn: PN, face: F }; return g;
    },
  };
}
const mix3 = (a, b, t) => { const x = a[0] + (b[0] - a[0]) * t, y = a[1] + (b[1] - a[1]) * t, z = a[2] + (b[2] - a[2]) * t, l = Math.hypot(x, y, z); return [x / l, y / l, z / l]; };

// faces of a box: [axis, sign]; the two in-plane axes follow
const AX = [[1, 2], [0, 2], [0, 1]];
const unit = (a, s) => { const v = [0, 0, 0]; v[a] = s; return v; };

/** Box centred on the origin with chamfered edges. rows: heights (0..1) at which upright faces are split. */
export function chamferBox(w, h, d, b, rows = [0, 1]) {
  const H = [w / 2, h / 2, d / 2], G = builder(), faces = [];
  for (let a = 0; a < 3; a++) for (const s of [-1, 1]) faces.push({ a, s, n: unit(a, s), u: AX[a][0], v: AX[a][1] });
  const fid = (a, s) => a * 2 + (s > 0 ? 1 : 0);
  const cuts = a => (a === 1 ? rows : [0, 1]).map(t => (t * 2 - 1) * (H[a] - b));
  faces.forEach((f, i) => {
    const cu = cuts(f.u), cv = cuts(f.v), base = G.F.length;
    for (const y of cv) for (const x of cu) { const p = [0, 0, 0]; p[f.a] = f.s * H[f.a]; p[f.u] = x; p[f.v] = y; G.v(p, f.n, f.n, i); }
    for (let j = 0; j < cv.length - 1; j++) for (let k = 0; k < cu.length - 1; k++) { const o = base + j * cu.length + k; G.quad(o, o + 1, o + cu.length + 1, o + cu.length); }
  });
  if (b > 0) {
    // each chamfer belongs to one of its faces: the top first, then the sides
    const rank = (a, s) => (a === 1 ? (s > 0 ? 3 : 0) : a === 2 ? 2 : 1);
    for (let e = 0; e < 3; e++) {
      const [a1, a2] = AX[e], ce = cuts(e);
      for (const s1 of [-1, 1]) for (const s2 of [-1, 1]) {
        const own = rank(a1, s1) >= rank(a2, s2) ? fid(a1, s1) : fid(a2, s2), pn = faces[own].n, n1 = unit(a1, s1), n2 = unit(a2, s2);
        const m1 = mix3(n1, n2, 0.2), m2 = mix3(n2, n1, 0.2), base = G.F.length;
        for (const t of ce) {
          const p = [0, 0, 0], q = [0, 0, 0];
          p[e] = q[e] = t; p[a1] = s1 * H[a1]; p[a2] = s2 * (H[a2] - b); q[a1] = s1 * (H[a1] - b); q[a2] = s2 * H[a2];
          G.v(p, m1, pn, own); G.v(q, m2, pn, own);
        }
        for (let k = 0; k < ce.length - 1; k++) { const o = base + k * 2; G.quad(o, o + 1, o + 3, o + 2); }
      }
    }
    for (const sx of [-1, 1]) for (const sy of [-1, 1]) for (const sz of [-1, 1]) {
      const own = sy > 0 ? fid(1, 1) : fid(2, sz), pn = faces[own].n, c = mix3([sx, sy, sz], [0, 0, 0], 0);
      const at = a => { const p = [sx * (H[0] - b), sy * (H[1] - b), sz * (H[2] - b)]; p[a] = [sx, sy, sz][a] * H[a]; return G.v(p, mix3(unit(a, [sx, sy, sz][a]), c, 0.4), pn, own); };
      G.tri(at(0), at(1), at(2));
    }
  }
  return G.done({ kind: 'box', H, b, faces });
}

/**
 * Round or faceted solid of revolution about y, centred on the origin.
 * Few sides make a prism with flat faces. flutes cut grooves down the shaft.
 */
export function chamferCyl(r1, r0, h, seg, b, o = {}) {
  const G = builder(), UV = [], y0 = -h / 2, y1 = h / 2, faceted = seg <= 8 && !o.round;
  const circ = o.circ || 1, vk = o.vk || 1, uk = o.uk || 1, ox = o.ox || 0, oz = o.oz || 0;
  const slope = (r0 - r1) / h, sl = Math.hypot(1, slope);
  const rAt = y => r0 + (r1 - r0) * ((y - y0) / h);
  const dir = i => { const a = i / seg * Math.PI * 2; return [Math.sin(a), Math.cos(a)]; };
  const bb = o.open ? 0 : b, bt = r1 > bb * 3 ? bb : 0, bB = r0 > bb * 3 ? bb : 0;
  const ya = y0 + bB, yb = y1 - bt;
  const put = (p, n, pn, f, u, v) => { UV.push(u, v); return G.v(p, n, pn, f); };
  const side = (i, y, inset = 0) => { const [x, z] = dir(i), r = rAt(y) - inset; return [x * r, y, z * r]; };
  const sideN = i => { const [x, z] = dir(i); return [x / sl, slope / sl, z / sl]; };
  const faces = [];
  // shaft
  if (faceted) {
    for (let i = 0; i < seg; i++) {
      const [x, z] = dir(i + 0.5), n = [x / sl, slope / sl, z / sl], f = faces.length; faces.push({ n, i });
      const a = put(side(i, ya), n, n, f, i / seg * circ, (ya - y0) * vk), c = put(side(i + 1, ya), n, n, f, (i + 1) / seg * circ, (ya - y0) * vk);
      const d = put(side(i + 1, yb), n, n, f, (i + 1) / seg * circ, (yb - y0) * vk), e = put(side(i, yb), n, n, f, i / seg * circ, (yb - y0) * vk);
      G.quad(a, c, d, e);
    }
  } else {
    const fl = o.flutes || 0, S = fl ? fl * 4 : seg, base = G.F.length;
    const prof = fl ? [[ya, 0], [ya + Math.min(0.12, h * 0.05), 1], [yb - Math.min(0.12, h * 0.05), 1], [yb, 0]] : [[ya, 0], [yb, 0]];
    const depth = fl ? r0 * 0.07 : 0;
    for (const [y, k] of prof) for (let i = 0; i <= S; i++) {
      const a = i / S * Math.PI * 2, x = Math.sin(a), z = Math.cos(a);
      let r = rAt(y), tw = 0;
      if (fl) { const ph = (i % 4) / 4 * Math.PI * 2; r -= depth * k * (0.5 - 0.5 * Math.cos(ph)); tw = -depth * k * 0.5 * Math.sin(ph) * fl / r; }
      let nx = x - z * tw, nz = z + x * tw; const l = Math.hypot(nx, nz); nx /= l; nz /= l;
      const n = [nx / sl, slope / sl, nz / sl];
      put([x * r, y, z * r], n, n, -1, i / S * circ, (y - y0) * vk);
    }
    for (let j = 0; j < prof.length - 1; j++) for (let i = 0; i < S; i++) { const a = base + j * (S + 1) + i; G.quad(a, a + 1, a + S + 2, a + S + 1); }
  }
  const caps = [];
  if (!o.open) for (const [y, s, bv, r] of [[y1, 1, bt, r1], [y0, -1, bB, r0]]) {
    if (r <= 1e-4) continue;
    const n = [0, s, 0], f = 100 + caps.length; caps.push({ f, y, s, r: r - bv, R: r });
    const cuv = p => [(p[0] + ox) * uk, -(p[2] + oz) * uk];
    const c = put([0, y, 0], n, n, f, ...cuv([0, y, 0])), ring = [];
    for (let i = 0; i < seg; i++) { const p = side(i, y, bv); ring.push(put(p, n, n, f, ...cuv(p))); }
    for (let i = 0; i < seg; i++) G.tri(c, ring[i], ring[(i + 1) % seg]);
    if (bv > 0) {
      const base = G.F.length, ys = y - s * bv;
      for (let i = 0; i <= seg; i++) {
        const p = side(i, y, bv), q = side(i, ys), sn = sideN(i);
        put(p, mix3(n, sn, 0.2), n, f, ...cuv(p)); put(q, mix3(sn, n, 0.2), n, f, ...cuv(q));
      }
      for (let i = 0; i < seg; i++) { const a = base + i * 2; G.quad(a, a + 1, a + 3, a + 2); }
    }
  }
  const g = G.done({ kind: 'cyl', r0, r1, h, seg, faceted, faces, caps, ya, yb, open: !!o.open });
  g.setAttribute('uv', new THREE.Float32BufferAttribute(UV, 2));
  return g;
}

// ------------------------------------------------------------------ occupancy
/** The solids of a set, for asking whether a point is buried in one. */
export class Solids {
  constructor(cell = 4) { this.cell = cell; this.grid = new Map(); this.big = []; this.list = []; }
  /** lo, hi: bounds in the solid's own frame; W: its world matrix. test(x,y,z) narrows the bounds. */
  add(W, lo, hi, test = null, tag = null) {
    const inv = W.clone().invert(), box = new THREE.Box3(new THREE.Vector3(...lo), new THREE.Vector3(...hi)).applyMatrix4(W);
    const s = { inv: inv.elements, W, lo, hi, test, box, tag, id: this.list.length };
    this.list.push(s);
    const c = this.cell, x0 = Math.floor(box.min.x / c), x1 = Math.floor(box.max.x / c), z0 = Math.floor(box.min.z / c), z1 = Math.floor(box.max.z / c);
    if ((x1 - x0 + 1) * (z1 - z0 + 1) > 400) { this.big.push(s); return s; }
    for (let i = x0; i <= x1; i++) for (let j = z0; j <= z1; j++) { const k = i * 4096 + j; let l = this.grid.get(k); if (!l) this.grid.set(k, l = []); l.push(s); }
    return s;
  }
  static has(s, x, y, z) {
    const b = s.box; if (x < b.min.x || x > b.max.x || y < b.min.y || y > b.max.y || z < b.min.z || z > b.max.z) return false;
    const e = s.inv, lx = e[0] * x + e[4] * y + e[8] * z + e[12], ly = e[1] * x + e[5] * y + e[9] * z + e[13], lz = e[2] * x + e[6] * y + e[10] * z + e[14];
    if (lx < s.lo[0] || lx > s.hi[0] || ly < s.lo[1] || ly > s.hi[1] || lz < s.lo[2] || lz > s.hi[2]) return false;
    return !s.test || s.test(lx, ly, lz);
  }
  near(x, z) { return this.grid.get(Math.floor(x / this.cell) * 4096 + Math.floor(z / this.cell)) || []; }
  hit(x, y, z, skip = null, filter = null) {
    for (const s of this.near(x, z)) if (s !== skip && (!filter || filter(s)) && Solids.has(s, x, y, z)) return s;
    for (const s of this.big) if (s !== skip && (!filter || filter(s)) && Solids.has(s, x, y, z)) return s;
    return null;
  }
}

export function inPoly(pts, x, y) {
  let c = false;
  for (let i = 0, j = pts.length - 1; i < pts.length; j = i++) {
    const [xi, yi] = pts[i], [xj, yj] = pts[j];
    if ((yi > y) !== (yj > y) && x < (xj - xi) * (y - yi) / (yj - yi) + xi) c = !c;
  }
  return c;
}

// ------------------------------------------------------------------ curvature
/**
 * Principal curvatures at each vertex of a smooth mesh. Returns per vertex
 * [ax, ay, az, k1, k2]: k2 along the axis (ax, ay, az), k1 across it. Positive is convex.
 */
export function curvature(P, N, I, nv, o = {}) {
  // weld vertices split along uv seams
  const weld = new Int32Array(nv), map = new Map(); let nw = 0;
  const q = o.weld || 2000;
  for (let i = 0; i < nv; i++) {
    const key = `${Math.round(P[i * 3] * q)},${Math.round(P[i * 3 + 1] * q)},${Math.round(P[i * 3 + 2] * q)},${Math.round(N[i * 3] * 4)},${Math.round(N[i * 3 + 1] * 4)},${Math.round(N[i * 3 + 2] * 4)}`;
    let w = map.get(key); if (w === undefined) { map.set(key, w = nw++); } weld[i] = w;
  }
  const rep = new Int32Array(nw).fill(-1); for (let i = 0; i < nv; i++) if (rep[weld[i]] < 0) rep[weld[i]] = i;
  const T = new Float32Array(nw * 6), M = new Float64Array(nw * 6); // tangent frame; normal equations
  for (let w = 0; w < nw; w++) {
    const i = rep[w] * 3, nx = N[i], ny = N[i + 1], nz = N[i + 2];
    let tx, ty, tz; if (Math.abs(ny) < 0.9) { tx = nz; ty = 0; tz = -nx; } else { tx = 0; ty = -nz; tz = ny; }
    const l = Math.hypot(tx, ty, tz) || 1; tx /= l; ty /= l; tz /= l;
    T.set([tx, ty, tz, ny * tz - nz * ty, nz * tx - nx * tz, nx * ty - ny * tx], w * 6);
  }
  const edge = (i, j) => {
    const a = i * 3, b = j * 3, ex = P[b] - P[a], ey = P[b + 1] - P[a + 1], ez = P[b + 2] - P[a + 2], ee = ex * ex + ey * ey + ez * ez;
    if (ee < 1e-10) return;
    const k = ((N[b] - N[a]) * ex + (N[b + 1] - N[a + 1]) * ey + (N[b + 2] - N[a + 2]) * ez) / ee;
    for (const w of [weld[i], weld[j]]) {
      const t = w * 6; let u = ex * T[t] + ey * T[t + 1] + ez * T[t + 2], v = ex * T[t + 3] + ey * T[t + 4] + ez * T[t + 5];
      const l = u * u + v * v; if (l < 1e-12) continue; u *= u / l; v *= v / l;
      const uv = Math.sqrt(u * v) * Math.sign((ex * T[t] + ey * T[t + 1] + ez * T[t + 2]) * (ex * T[t + 3] + ey * T[t + 4] + ez * T[t + 5]));
      const m = w * 6; M[m] += u * u; M[m + 1] += u * uv; M[m + 2] += u * v; M[m + 3] += uv * uv; M[m + 4] += uv * v; M[m + 5] += v * v;
      R[w * 3] += u * k; R[w * 3 + 1] += uv * k; R[w * 3 + 2] += v * k;
    }
  };
  const R = new Float64Array(nw * 3);
  const n = I ? I.length : nv;
  for (let t = 0; t < n; t += 3) { const a = I ? I[t] : t, b = I ? I[t + 1] : t + 1, c = I ? I[t + 2] : t + 2; edge(a, b); edge(b, c); edge(c, a); }
  let K = new Float32Array(nw * 5);
  for (let w = 0; w < nw; w++) {
    const m = w * 6, reg = 1e-3 * (M[m] + M[m + 5] + 1e-6);
    const a = M[m] + reg, b = M[m + 1], c = M[m + 2], d = M[m + 3] + reg, e = M[m + 4], f = M[m + 5] + reg;
    const A = d * f - e * e, B = c * e - b * f, C = b * e - c * d, det = a * A + b * B + c * C;
    if (Math.abs(det) < 1e-12) continue;
    const r0 = R[w * 3], r1 = R[w * 3 + 1], r2 = R[w * 3 + 2];
    const s0 = (A * r0 + B * r1 + C * r2) / det, s1 = (B * r0 + (a * f - c * c) * r1 + (b * c - a * e) * r2) / det, s2 = (C * r0 + (b * c - a * e) * r1 + (a * d - b * b) * r2) / det;
    const mid = (s0 + s2) / 2, rad = Math.hypot((s0 - s2) / 2, s1), th = 0.5 * Math.atan2(2 * s1, s0 - s2) + Math.PI / 2; // direction of least curvature
    const cu = Math.cos(th), cv = Math.sin(th), t = w * 6;
    let x = T[t] * cu + T[t + 3] * cv, y = T[t + 1] * cu + T[t + 4] * cv, z = T[t + 2] * cu + T[t + 5] * cv;
    if (x * 0.31 + y * 0.93 + z * 0.17 < 0) { x = -x; y = -y; z = -z; }
    K.set([x, y, z, mid + rad, mid - rad], w * 5);
  }
  for (let it = 0; it < (o.smooth || 0); it++) {
    const S = new Float32Array(nw * 3);
    for (let t = 0; t < n; t += 3) for (let k = 0; k < 3; k++) {
      const a = weld[I ? I[t + k] : t + k], b = weld[I ? I[t + (k + 1) % 3] : t + (k + 1) % 3];
      S[a * 3] += K[b * 5 + 3]; S[a * 3 + 1] += K[b * 5 + 4]; S[a * 3 + 2]++; S[b * 3] += K[a * 5 + 3]; S[b * 3 + 1] += K[a * 5 + 4]; S[b * 3 + 2]++;
    }
    for (let w = 0; w < nw; w++) if (S[w * 3 + 2]) { K[w * 5 + 3] = 0.5 * K[w * 5 + 3] + 0.5 * S[w * 3] / S[w * 3 + 2]; K[w * 5 + 4] = 0.5 * K[w * 5 + 4] + 0.5 * S[w * 3 + 1] / S[w * 3 + 2]; }
  }
  const out = new Float32Array(nv * 5);
  for (let i = 0; i < nv; i++) out.set(K.subarray(weld[i] * 5, weld[i] * 5 + 5), i * 5);
  return out;
}

// ------------------------------------------------------------------ flat-faced solids
/**
 * Describe the faces of a triangle soup (9 floats a triangle, world space).
 * free(px,py,pz) says whether a point just outside an edge is open air.
 * Calls emit(tri, q, edges[3][4], size) for every triangle on a usable face.
 */
export function facets(P, ntri, free, emit) {
  const V = (t, k) => new THREE.Vector3(P[t * 9 + k * 3], P[t * 9 + k * 3 + 1], P[t * 9 + k * 3 + 2]);
  const key = v => `${Math.round(v.x * 500)},${Math.round(v.y * 500)},${Math.round(v.z * 500)}`;
  const ids = new Map(), wid = v => { const k = key(v); let i = ids.get(k); if (i === undefined) ids.set(k, i = ids.size); return i; };
  const tris = [], edges = new Map();
  for (let t = 0; t < ntri; t++) {
    const v = [V(t, 0), V(t, 1), V(t, 2)], n = new THREE.Vector3().subVectors(v[1], v[0]).cross(new THREE.Vector3().subVectors(v[2], v[0])), area = n.length() / 2;
    if (area < 1e-8) { tris.push(null); continue; }
    n.normalize();
    const T = { t, v, n, area, w: v.map(wid), d: n.dot(v[0]), c: v[0].clone().add(v[1]).add(v[2]).divideScalar(3), f: -1 };
    tris.push(T);
    for (let k = 0; k < 3; k++) { const a = T.w[k], b = T.w[(k + 1) % 3], e = a < b ? a * 1e6 + b : b * 1e6 + a; let l = edges.get(e); if (!l) edges.set(e, l = []); l.push({ T, k }); }
  }
  const ek = (T, k) => { const a = T.w[k], b = T.w[(k + 1) % 3]; return a < b ? a * 1e6 + b : b * 1e6 + a; };
  const faces = [];
  for (const T of tris) {
    if (!T || T.f >= 0) continue;
    const F = { id: faces.length, n: T.n, tris: [T], area: T.area, bound: [] }; faces.push(F); T.f = F.id;
    for (let i = 0; i < F.tris.length; i++) {
      const U = F.tris[i];
      for (let k = 0; k < 3; k++) for (const { T: O } of edges.get(ek(U, k))) if (O.f < 0 && O.n.dot(F.n) > 0.999 && Math.abs(O.d - T.d) < 0.01) { O.f = F.id; F.tris.push(O); F.area += O.area; }
    }
  }
  for (const F of faces) {
    // boundary edges, merged along straight runs
    const runs = new Map();
    for (const T of F.tris) for (let k = 0; k < 3; k++) {
      const others = edges.get(ek(T, k)).filter(e => e.T !== T);
      if (others.some(e => e.T.f === F.id)) continue;
      const a = T.v[k], b = T.v[(k + 1) % 3], dir = new THREE.Vector3().subVectors(b, a), len = dir.length(); dir.divideScalar(len);
      const out = new THREE.Vector3().crossVectors(dir, F.n).normalize();
      if (out.dot(new THREE.Vector3().subVectors(a, T.c)) < 0) out.negate();
      const O = others[0]?.T;
      // only crisp convex corners count
      const sharp = !!O && O.n.dot(F.n) < 0.75 && O.n.dot(out) > 0.5;
      const off = out.dot(a), rk = `${Math.round(out.x * 50)},${Math.round(out.y * 50)},${Math.round(out.z * 50)},${Math.round(off * 100)},${sharp}`;
      let r = runs.get(rk); if (!r) runs.set(rk, r = { out, dir, off, sharp, segs: [], len: 0 });
      r.segs.push([a, b]); r.len += len;
    }
    const list = [...runs.values()];
    if (!list.length) continue;
    // split runs into connected pieces
    const pieces = [];
    for (const r of list) {
      const iv = r.segs.map(([a, b]) => { const s = r.dir.dot(a), e = r.dir.dot(b); return s < e ? [s, e, a, b] : [e, s, b, a]; }).sort((x, y) => x[0] - y[0]);
      let cur = null;
      for (const s of iv) { if (cur && s[0] - cur.s1 < 0.01) { if (s[1] > cur.s1) { cur.s1 = s[1]; cur.b = s[3]; } } else pieces.push(cur = { out: r.out, dir: r.dir, off: r.off, sharp: r.sharp, s0: s[0], s1: s[1], a: s[2], b: s[3] }); }
    }
    let best = pieces[0]; for (const p of pieces) if (p.s1 - p.s0 > best.s1 - best.s0) best = p;
    const A = best.dir.clone(), B = new THREE.Vector3().crossVectors(F.n, A), q = frameQ(A, F.n);
    const D = [A.clone().negate(), A, B.clone().negate(), B];
    const p3 = new THREE.Vector3();
    for (const p of pieces) {
      p.slot = D.findIndex(d => d.dot(p.out) > 0.995);
      p.open = false;
      if (p.slot < 0 || !p.sharp) continue;
      const L = p.s1 - p.s0, n = Math.min(7, Math.max(2, Math.ceil(L / 1.5)));
      p.open = true;
      for (let i = 0; i < n && p.open; i++) {
        p3.lerpVectors(p.a, p.b, (i + 0.5) / n).addScaledVector(p.out, 0.04).addScaledVector(F.n, -0.03);
        if (!free(p3.x, p3.y, p3.z)) p.open = false;
      }
    }
    // extent of the whole face
    let a0 = 1e9, a1 = -1e9, b0 = 1e9, b1 = -1e9;
    for (const T of F.tris) for (const v of T.v) { const x = A.dot(v), y = B.dot(v); a0 = Math.min(a0, x); a1 = Math.max(a1, x); b0 = Math.min(b0, y); b1 = Math.max(b1, y); }
    const size = Math.min(a1 - a0, b1 - b0), open = pieces.filter(p => p.open);
    for (const T of F.tris) {
      const pick = [null, null, null, null], dist = [FAR, FAR, FAR, FAR];
      for (const p of open) {
        const d = p.off - p.out.dot(T.c); if (d < -0.01 || d >= dist[p.slot]) continue;
        let s0 = 1e9, s1 = -1e9; for (const v of T.v) { const s = p.dir.dot(v); s0 = Math.min(s0, s); s1 = Math.max(s1, s); }
        // the edge must span this triangle, or clipping would cut into solid face beyond its end
        if (p.s0 > s0 + 0.02 || p.s1 < s1 - 0.02) continue;
        // and nothing of the face may lie between
        pick[p.slot] = p; dist[p.slot] = d;
      }
      // a nearer closed boundary in the same direction hides the open one
      for (const p of pieces) if (!p.open && p.slot >= 0 && pick[p.slot]) {
        const d = p.off - p.out.dot(T.c), s = p.dir.dot(T.c);
        if (d > 0 && d < dist[p.slot] && s > p.s0 && s < p.s1) { pick[p.slot] = null; dist[p.slot] = FAR; }
      }
      emit(T.t, q, T.v.map(v => pick.map(p => (p ? p.off - p.out.dot(v) : FAR))), size);
    }
  }
}

// ------------------------------------------------------------------ resolving a placed piece
const _v = new THREE.Vector3(), _w = new THREE.Vector3();

/**
 * Fill Q, E, X (4 floats a vertex) for one placed piece.
 * pc: { shape, W, L (local positions), P, N (world), I (indices, local), nv, base, scale, seam, wear }
 * free(x, y, z): is that point open air?
 */
export function resolve(pc, Q, E, X, free) {
  const { shape, W, nv, base } = pc, o4 = base * 4, scale = pc.scale ?? 1, wear = pc.wear ?? 1;
  const set = (i, q, e, mode, s = scale, seam = 0) => { const o = o4 + i * 4; Q[o] = q[0]; Q[o + 1] = q[1]; Q[o + 2] = q[2]; Q[o + 3] = q[3]; E[o] = e[0]; E[o + 1] = e[1]; E[o + 2] = e[2]; E[o + 3] = e[3]; X[o] = mode; X[o + 1] = s; X[o + 2] = seam; X[o + 3] = wear; };
  const nm = new THREE.Matrix3().getNormalMatrix(W);
  const wdir = a => new THREE.Vector3(...a).transformDirection(W), wnrm = a => new THREE.Vector3(...a).applyMatrix3(nm).normalize();
  const wpos = (a, out = new THREE.Vector3()) => out.set(a[0], a[1], a[2]).applyMatrix4(W);
  const wlen = (a, l) => _w.set(...a).multiplyScalar(l).applyMatrix4(W).distanceTo(wpos([0, 0, 0], _v));
  const edgeOpen = (a, b, out, n) => { // world-space test along an edge
    const L = a.distanceTo(b), k = Math.min(9, Math.max(2, Math.ceil(L / 1.2))), p = new THREE.Vector3();
    for (let i = 0; i < k; i++) {
      p.lerpVectors(a, b, (i + 0.5) / k).addScaledVector(out, 0.04).addScaledVector(n, -0.03);
      if (!free(p.x, p.y, p.z)) return false;
    }
    return true;
  };
  const seamFor = (su, sv) => (pc.seam && Math.min(su, sv) > pc.seam * 0.9 ? pc.seam : 0);
  const NONE = [0, 0, 0, 0];

  if (shape?.kind === 'box') {
    const { H, b, faces } = shape, L = pc.L;
    const dims = [0, 1, 2].map(a => wlen(unit(a, 1), H[a] * 2)), thin = Math.min(...dims);
    const s = scale * Math.min(1, thin * 0.3 / Math.max(pc.depth || 0.05, 1e-3));
    const cache = new Map();
    const isOpen = (f, g) => { // the box edge shared by faces f and g
      const key = Math.min(f, g) * 8 + Math.max(f, g); if (cache.has(key)) return cache.get(key);
      const F1 = faces[f], F2 = faces[g], e = 3 - F1.a - F2.a, p = [0, 0, 0], q = [0, 0, 0];
      p[F1.a] = q[F1.a] = F1.s * H[F1.a]; p[F2.a] = q[F2.a] = F2.s * H[F2.a]; p[e] = -H[e] * 0.98; q[e] = H[e] * 0.98;
      const A = wpos(p), B = wpos(q), r = edgeOpen(A, B, wnrm(F2.n), wnrm(F1.n)) && edgeOpen(A, B, wnrm(F1.n), wnrm(F2.n));
      cache.set(key, r); return r;
    };
    const info = faces.map((f, i) => {
      const N = wnrm(f.n), A = wdir(unit(f.u, 1)), B = new THREE.Vector3().crossVectors(N, A), sv = B.dot(wdir(unit(f.v, 1))) < 0 ? -1 : 1;
      const ku = dims[f.u] / (H[f.u] * 2), kv = dims[f.v] / (H[f.v] * 2);
      const nb = (a, sg) => isOpen(i, a * 2 + (sg > 0 ? 1 : 0));
      const open = pc.clip === false ? [0, 0, 0, 0] : [nb(f.u, -1), nb(f.u, 1), nb(f.v, -sv), nb(f.v, sv)];
      return { q: frameQ(A, N), ku, kv, sv, open, seam: seamFor(dims[f.u], dims[f.v]) };
    });
    for (let i = 0; i < nv; i++) {
      const fi = shape.face[i], f = faces[fi], I = info[fi], u = L[i * 3 + f.u], v = L[i * 3 + f.v] * I.sv, hu = H[f.u] - b, hv = H[f.v] - b;
      set(i, I.q, [I.open[0] ? (u + hu) * I.ku : FAR, I.open[1] ? (hu - u) * I.ku : FAR, I.open[2] ? (v + hv) * I.kv : FAR, I.open[3] ? (hv - v) * I.kv : FAR], MODE.FACE, s, I.seam);
    }
    return;
  }

  if (shape?.kind === 'cyl') {
    const { r0, r1, h, seg, faceted, faces, caps, ya, yb } = shape, L = pc.L;
    const kr = wlen([1, 0, 0], 1), ky = wlen([0, 1, 0], 1), R = Math.max(r0, r1) * kr;
    const s = scale * Math.min(1, Math.min(R * 0.22, h * ky * 0.3) / Math.max(pc.depth || 0.05, 1e-3));
    const axis = wdir([0, 1, 0]), X0 = wdir([1, 0, 0]);
    const capInfo = caps.map(c => {
      const N = wnrm([0, c.s, 0]), ctr = wpos([0, c.y, 0]), B = new THREE.Vector3().crossVectors(N, X0);
      let open = pc.clip !== false;
      for (let i = 0; i < 12 && open; i++) {
        const a = i / 12 * Math.PI * 2, p = ctr.clone().addScaledVector(X0, Math.cos(a) * (c.R * kr + 0.04)).addScaledVector(B, Math.sin(a) * (c.R * kr + 0.04)).addScaledVector(N, -0.03);
        if (!free(p.x, p.y, p.z)) open = false;
      }
      return { ...c, q: frameQ(X0, N), ctr, B, open };
    });
    const topOpen = capInfo.find(c => c.s > 0)?.open, botOpen = capInfo.find(c => c.s < 0)?.open;
    const rAt = y => r0 + (r1 - r0) * ((y + h / 2) / h);
    let faceInfo = [];
    if (faceted) faceInfo = faces.map(f => {
      const N = wnrm(f.n), a = (f.i + 0.5) / seg * Math.PI * 2, A = wdir([Math.cos(a), 0, -Math.sin(a)]), B = new THREE.Vector3().crossVectors(N, A);
      const up = B.dot(axis) > 0, half = y => rAt(y) * Math.sin(Math.PI / seg) * kr;
      const ctr = wpos([Math.sin(a) * rAt(0) * Math.cos(Math.PI / seg), 0, Math.cos(a) * rAt(0) * Math.cos(Math.PI / seg)]);
      const len = (yb - ya) * ky * Math.hypot(1, (r0 - r1) / h);
      // corners between facets are too blunt to cut through cleanly
      return { q: frameQ(A, N), ctr, B, up, len, half: half(0) };
    });
    for (let i = 0; i < nv; i++) {
      const f = shape.face[i], p = new THREE.Vector3(pc.P[i * 3], pc.P[i * 3 + 1], pc.P[i * 3 + 2]);
      if (f >= 100) {
        const c = capInfo[f - 100], d = p.sub(c.ctr);
        // polygon phase: corners of the cylinder sit at angle 0 from +z
        const ph = Math.atan2(wdir([0, 0, 1]).dot(c.B), wdir([0, 0, 1]).dot(X0));
        set(i, c.q, [d.dot(X0), d.dot(c.B), c.open ? c.r * kr : -c.r * kr, faceted ? seg + (((ph / (Math.PI * 2)) % 1) + 1) % 1 * 0.999 : 0], MODE.DISC, s, seamFor(c.r * kr * 2, c.r * kr * 2));
      } else if (f >= 0) {
        const F = faceInfo[f], y = p.sub(F.ctr).dot(F.B), lo = y + F.len / 2, hi = F.len / 2 - y;
        const top = F.up ? hi : lo, bot = F.up ? lo : hi, dt = topOpen ? top : FAR, db = botOpen ? bot : FAR;
        set(i, F.q, [FAR, FAR, F.up ? db : dt, F.up ? dt : db], MODE.FACE, s, seamFor(F.half * 2, F.len));
      } else {
        const k = shape.open || pc.clip === false ? 0 : 1 / Math.max(rAt(L[i * 3 + 1]) * kr, 0.02);
        set(i, [axis.x, axis.y, axis.z, 0], [k, 0, 0, 0], MODE.SHELL, s, R > 1.5 && h * ky > 1 ? seamFor(R * 3, h * ky) : 0);
      }
    }
    return;
  }

  if (shape?.kind === 'facets') {
    const I = pc.I, ntri = (I ? I.length : nv) / 3, soup = new Float32Array(ntri * 9);
    for (let t = 0; t < ntri * 3; t++) { const i = I ? I[t] : t; soup.set([pc.P[i * 3], pc.P[i * 3 + 1], pc.P[i * 3 + 2]], t * 3); }
    for (let i = 0; i < nv; i++) set(i, NONE, NONE, MODE.SHELL);
    const s = scale * Math.min(1, (shape.thick || 1) * 0.3 / Math.max(pc.depth || 0.05, 1e-3));
    facets(soup, ntri, pc.clip === false ? () => false : free, (t, q, e, size) => { for (let k = 0; k < 3; k++) set(I ? I[t * 3 + k] : t * 3 + k, q, e[k], MODE.FACE, s, seamFor(size, size)); });
    return;
  }

  // smooth shells and everything else
  const lim = shape?.max || 0;
  let s = scale; if (lim) s *= Math.min(1, lim / Math.max(pc.depth || 0.05, 1e-3));
  if (shape?.kind === 'shell' && pc.clip !== false) {
    const K = curvature(pc.P, pc.N, pc.I, nv, { smooth: shape.smooth || 0 });
    const gain = shape.gain ?? 1, cap = shape.cap || 40;
    for (let i = 0; i < nv; i++) {
      let k1 = Math.min(cap, Math.max(0, K[i * 5 + 3] * gain)), k2 = Math.min(cap, Math.max(0, K[i * 5 + 4] * gain));
      if (shape.iso || k1 - k2 < k1 * 0.25) { const m = (k1 + k2) / 2; set(i, NONE, [m, m, 0, 0], MODE.SHELL, s); }
      else set(i, [K[i * 5], K[i * 5 + 1], K[i * 5 + 2], 0], [k1, k2, 0, 0], MODE.SHELL, s);
    }
    return;
  }
  for (let i = 0; i < nv; i++) set(i, NONE, NONE, MODE.SHELL, s, shape?.seam ? pc.seam || 0 : 0);
}

/**
 * Per-vertex shape of an arbitrary model: [curvature (1/unit, convex > 0), edge wear 0..1].
 * size: half the model's extent.
 */
export function modelShape(P, N, I, nv, size) {
  const out = new Float32Array(nv * 2), acc = new Float32Array(nv * 2), wide = new Float32Array(nv).fill(1e9);
  // weld by position to find creases
  const q = 1500 / Math.max(size, 1e-3), map = new Map(), weld = new Int32Array(nv), sum = [];
  for (let i = 0; i < nv; i++) {
    const a = i * 3, key = (Math.round(P[a] * q) + 4096) * 67108864 + (Math.round(P[a + 1] * q) + 4096) * 8192 + (Math.round(P[a + 2] * q) + 4096);
    let w = map.get(key); if (w === undefined) { map.set(key, w = sum.length / 4); sum.push(0, 0, 0, 0); }
    weld[i] = w; sum[w * 4] += N[a]; sum[w * 4 + 1] += N[a + 1]; sum[w * 4 + 2] += N[a + 2]; sum[w * 4 + 3]++;
  }
  const nw = sum.length / 4, bend = new Float32Array(nw * 2);
  for (let t = 0; t < I.length; t += 3) {
    let longest = 0; const i0 = I[t] * 3, i1 = I[t + 1] * 3, i2 = I[t + 2] * 3;
    const ux = P[i1] - P[i0], uy = P[i1 + 1] - P[i0 + 1], uz = P[i1 + 2] - P[i0 + 2], vx = P[i2] - P[i0], vy = P[i2 + 1] - P[i0 + 1], vz = P[i2 + 2] - P[i0 + 2];
    const area2 = Math.hypot(uy * vz - uz * vy, uz * vx - ux * vz, ux * vy - uy * vx);
    for (let k = 0; k < 3; k++) {
      const i = I[t + k], j = I[t + (k + 1) % 3], a = i * 3, b = j * 3;
      const ex = P[b] - P[a], ey = P[b + 1] - P[a + 1], ez = P[b + 2] - P[a + 2], ee = ex * ex + ey * ey + ez * ez;
      if (ee < 1e-12) continue; longest = Math.max(longest, ee);
      const c = ((N[b] - N[a]) * ex + (N[b + 1] - N[a + 1]) * ey + (N[b + 2] - N[a + 2]) * ez) / ee;
      acc[i * 2] += c; acc[i * 2 + 1]++; acc[j * 2] += c; acc[j * 2 + 1]++;
      const wa = weld[i] * 4, wb = weld[j] * 4, la = Math.hypot(sum[wa], sum[wa + 1], sum[wa + 2]) || 1, lb = Math.hypot(sum[wb], sum[wb + 1], sum[wb + 2]) || 1, l = Math.sqrt(ee);
      const s = ((sum[wb] / lb - sum[wa] / la) * ex + (sum[wb + 1] / lb - sum[wa + 1] / la) * ey + (sum[wb + 2] / lb - sum[wa + 2] / la) * ez) / l;
      bend[weld[i] * 2] += s; bend[weld[i] * 2 + 1]++; bend[weld[j] * 2] += s; bend[weld[j] * 2 + 1]++;
    }
    const width = area2 / Math.sqrt(longest || 1);
    for (let k = 0; k < 3; k++) { const i = I[t + k]; wide[i] = wide[i] === 1e9 ? width : Math.max(wide[i], width); }
  }
  const lim = size * 0.06;
  for (let i = 0; i < nv; i++) {
    out[i * 2] = acc[i * 2 + 1] ? acc[i * 2] / acc[i * 2 + 1] : 0;
    const w = weld[i], spread = 1 - Math.hypot(sum[w * 4], sum[w * 4 + 1], sum[w * 4 + 2]) / sum[w * 4 + 3];
    const s = bend[w * 2 + 1] ? bend[w * 2] / bend[w * 2 + 1] : 0;
    const narrow = 1 - Math.min(1, Math.max(0, (wide[i] - lim) / (lim * 2)));
    out[i * 2 + 1] = Math.min(1, Math.max(0, (s - 0.08) * 2.5 + (s > 0 ? spread * 6 : 0))) * narrow;
  }
  return out;
}
