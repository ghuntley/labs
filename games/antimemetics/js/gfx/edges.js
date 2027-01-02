// Finds the exposed outer edges of the boxes in a set and finishes them:
// micro-bevels in the geometry, and per-vertex edge distances that drive edge wear and silhouette carving.

export const FAR = 4096; // no exposed edge in this direction

// Faces: axis and sign. Order matches the letters used by Kit.box.
const FACES = [[0, 1, 'r'], [0, -1, 'l'], [1, 1, 't'], [1, -1, 'b'], [2, 1, 'f'], [2, -1, 'k']];
const faceOf = (k, s) => k * 2 + (s > 0 ? 0 : 1);
// For each face, the in-plane axes (u to the right, v up) as [axis, sign], matching Kit.box's quads.
const FRAME = [[[2, -1], [1, 1]], [[2, 1], [1, 1]], [[0, 1], [2, -1]], [[0, 1], [2, 1]], [[0, 1], [1, 1]], [[0, -1], [1, 1]]];

// Spatial hash of oriented boxes.
export class Solids {
  constructor(cell = 6) { this.cell = cell; this.map = new Map(); this.big = []; this.all = []; }
  add(s) {
    this.all.push(s);
    const i0 = Math.floor(s.lo[0] / this.cell), i1 = Math.floor(s.hi[0] / this.cell), j0 = Math.floor(s.lo[2] / this.cell), j1 = Math.floor(s.hi[2] / this.cell);
    if ((i1 - i0 + 1) * (j1 - j0 + 1) > 400) { this.big.push(s); return; }
    for (let i = i0; i <= i1; i++) for (let j = j0; j <= j1; j++) { const k = i * 65536 + j; let l = this.map.get(k); if (!l) this.map.set(k, l = []); l.push(s); }
  }
  hit(x, y, z, not) {
    const l = this.map.get(Math.floor(x / this.cell) * 65536 + Math.floor(z / this.cell));
    if (l) for (const s of l) if (s !== not && inside(s, x, y, z)) return s;
    for (const s of this.big) if (s !== not && inside(s, x, y, z)) return s;
    return null;
  }
  near(x, z) { return (this.map.get(Math.floor(x / this.cell) * 65536 + Math.floor(z / this.cell)) || []).concat(this.big); }
}
export function inside(s, x, y, z, pad = 0) {
  if (x < s.lo[0] - pad || x > s.hi[0] + pad || y < s.lo[1] - pad || y > s.hi[1] + pad || z < s.lo[2] - pad || z > s.hi[2] + pad) return false;
  const dx = x - s.c[0], dy = y - s.c[1], dz = z - s.c[2];
  for (let k = 0; k < 3; k++) { const a = s.ax[k]; if (Math.abs(dx * a[0] + dy * a[1] + dz * a[2]) > s.h[k] + pad) return false; }
  return true;
}
// Oriented box from a column-major matrix and a local centre and half size.
export function obb(e, cx, cy, cz, hx, hy, hz, extra) {
  const c = [e[0] * cx + e[4] * cy + e[8] * cz + e[12], e[1] * cx + e[5] * cy + e[9] * cz + e[13], e[2] * cx + e[6] * cy + e[10] * cz + e[14]];
  const ax = [], h = [hx, hy, hz];
  for (let k = 0; k < 3; k++) { const x = e[k * 4], y = e[k * 4 + 1], z = e[k * 4 + 2], l = Math.hypot(x, y, z) || 1; ax.push([x / l, y / l, z / l]); h[k] *= l; }
  const lo = [], hi = [];
  for (let i = 0; i < 3; i++) { const r = Math.abs(ax[0][i]) * h[0] + Math.abs(ax[1][i]) * h[1] + Math.abs(ax[2][i]) * h[2]; lo.push(c[i] - r); hi.push(c[i] + r); }
  return { c, ax, h, lo, hi, ...extra };
}
const toWorld = (s, p) => [0, 1, 2].map(i => s.c[i] + s.ax[0][i] * p[0] + s.ax[1][i] * p[1] + s.ax[2][i] * p[2]);

// The twelve edges: [axis it runs along, sign on the next axis, sign on the one after].
const EDGES = [];
for (let a = 0; a < 3; a++) for (const s1 of [1, -1]) for (const s2 of [1, -1]) EDGES.push([a, s1, s2]);
const edgeId = (a, s1, s2) => a * 4 + (s1 > 0 ? 0 : 2) + (s2 > 0 ? 0 : 1);
// Edge shared by the faces on axes k and m.
function between(k, sk, m, sm) {
  const a = 3 - k - m;
  return (a + 1) % 3 === k ? edgeId(a, sk, sm) : edgeId(a, sm, sk);
}

// Which edges stand free of neighbours, floors and the ground.
export function exposure(s, solids, ground) {
  const out = new Uint8Array(12), p = [0, 0, 0];
  const thin = Math.min(...s.h) * 2, e = Math.min(0.03, Math.max(0.004, thin * 0.3));
  for (let i = 0; i < 12; i++) {
    const [a, s1, s2] = EDGES[i], k = (a + 1) % 3, m = (a + 2) % 3;
    if (!s.has[faceOf(k, s1)] || !s.has[faceOf(m, s2)]) continue;
    const len = s.h[a] * 2, n = len > 6 ? 7 : len > 1 ? 4 : 3; let free = true;
    for (let j = 0; j < n && free; j++) {
      const t = (j + 0.5) / n * 2 - 1; p[a] = t * s.h[a] * 0.96;
      for (let q = 0; q < 3; q++) {
        // in front of each face, and just past the corner
        p[k] = s1 * (s.h[k] + (q === 1 ? -e : e)); p[m] = s2 * (s.h[m] + (q === 0 ? -e : e));
        const w = toWorld(s, p);
        if (solids.hit(w[0], w[1], w[2], s) || (ground && w[1] < ground(w[0], w[2]))) { free = false; break; }
      }
    }
    out[i] = free ? 1 : 0;
  }
  return out;
}

export const facesOf = sk => FACES.map(f => !sk.includes(f[2]));

// Emits a finished box. `emit(face, verts)` receives polygons in world space; each vertex is {p, n, uv, edge}.
// uvOf(face, local) maps a local point on a face to texture coordinates.
export function emitBox(s, open, bevel, uvOf, emit) {
  const H = s.h;
  const bev = (k, sk, m, sm) => (bevel > 0 && open[between(k, sk, m, sm)] ? bevel : 0);
  const dir = (k, sg) => s.ax[k].map(v => v * sg);
  const vert = (f, sg) => {
    const [k, sk] = FACES[f], p = [0, 0, 0]; p[k] = sk * H[k];
    for (let m = 0; m < 3; m++) if (m !== k) p[m] = sg[m] * (H[m] - bev(k, sk, m, sg[m]));
    return p;
  };
  const edgeAt = (f, p) => {
    const [k, sk] = FACES[f], [[u, su], [v, sv]] = FRAME[f];
    const d = (m, sm) => (open[between(k, sk, m, sm)] ? H[m] - sm * p[m] : FAR);
    return [d(u, -su), d(u, su), d(v, -sv), d(v, sv)];
  };
  const make = (f, p, n, ef = f) => ({ p: toWorld(s, p), n, uv: uvOf(f, p), edge: ef < 0 ? [0, FAR, FAR, FAR] : edgeAt(ef, p) });
  // wind counter-clockwise about the outward direction
  const poly = (f, vs, out) => {
    const [A, B, C] = vs.map(v => v.p), ux = B[0] - A[0], uy = B[1] - A[1], uz = B[2] - A[2], vx = C[0] - A[0], vy = C[1] - A[1], vz = C[2] - A[2];
    const d = (uy * vz - uz * vy) * out[0] + (uz * vx - ux * vz) * out[1] + (ux * vy - uy * vx) * out[2];
    emit(f, d < 0 ? vs.reverse() : vs);
  };
  for (let f = 0; f < 6; f++) {
    if (!s.has[f]) continue;
    const [k, sk] = FACES[f], [[u, su], [v, sv]] = FRAME[f], n = dir(k, sk);
    const vs = [[-1, -1], [1, -1], [1, 1], [-1, 1]].map(([a, b]) => { const sg = [0, 0, 0]; sg[k] = sk; sg[u] = a * su; sg[v] = b * sv; return make(f, vert(f, sg), n); });
    poly(f, vs, n);
  }
  if (bevel <= 0) return;
  const mix = (a, b, t) => { const r = a.map((x, i) => x * (1 - t) + b[i] * t), l = Math.hypot(...r); return r.map(x => x / l); };
  for (let i = 0; i < 12; i++) {
    if (!open[i]) continue;
    const [a, s1, s2] = EDGES[i], k = (a + 1) % 3, m = (a + 2) % 3, fk = faceOf(k, s1), fm = faceOf(m, s2), nk = dir(k, s1), nm = dir(m, s2);
    // the texture of the broader face runs on over the chamfer
    const wide = H[m] >= H[k], ft = wide ? fk : fm, nt = wide ? k : m, st = wide ? s1 : s2, no = wide ? m : k, so = wide ? s2 : s1;
    const V = (end, other) => {
      const sg = [0, 0, 0]; sg[a] = end; sg[k] = s1; sg[m] = s2;
      const p = vert(other ? faceOf(no, so) : ft, sg), q = p.slice();
      if (other) { q[nt] = st * H[nt]; q[no] = so * (H[no] + bevel * 0.41); }
      const A = other ? (wide ? nm : nk) : (wide ? nk : nm), B = other ? (wide ? nk : nm) : (wide ? nm : nk);
      return { p: toWorld(s, p), n: mix(A, B, 0.12), uv: uvOf(ft, q), edge: [0, FAR, FAR, FAR] };
    };
    poly(ft, [V(-1, 0), V(1, 0), V(1, 1), V(-1, 1)], mix(nk, nm, 0.5));
  }
  for (let c = 0; c < 8; c++) {
    const sg = [c & 1 ? 1 : -1, c & 2 ? 1 : -1, c & 4 ? 1 : -1];
    const cnt = (open[between(0, sg[0], 1, sg[1])] + open[between(1, sg[1], 2, sg[2])] + open[between(2, sg[2], 0, sg[0])]);
    if (cnt === 3) {
      const fs = [0, 1, 2].map(k => faceOf(k, sg[k])), out = [0, 1, 2].map(i => s.ax[0][i] * sg[0] + s.ax[1][i] * sg[1] + s.ax[2][i] * sg[2]);
      poly(fs[0], fs.map((f, k) => ({ p: toWorld(s, vert(f, sg)), n: dir(k, sg[k]), uv: uvOf(fs[0], vert(f, sg)), edge: [0, FAR, FAR, FAR] })), out);
    } else if (cnt === 1) {
      // close the notch left in the third face
      const k = open[between(0, sg[0], 1, sg[1])] ? 2 : open[between(1, sg[1], 2, sg[2])] ? 0 : 1, m = (k + 1) % 3, n = (k + 2) % 3;
      if (!s.has[faceOf(k, sg[k])]) continue;
      const f = faceOf(k, sg[k]), N = dir(k, sg[k]);
      poly(f, [vert(f, sg), vert(faceOf(m, sg[m]), sg), vert(faceOf(n, sg[n]), sg)].map(p => make(f, p, N)), N);
    }
  }
}
