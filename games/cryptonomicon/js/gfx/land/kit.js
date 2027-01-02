// Shared helpers for outdoor geometry: lazily loaded textures and a mesh accumulator
// that writes straight into a Batch or into a mesh of its own.
import * as THREE from '../three.js';
import { loadImage } from '../assets.js';
import { imageTex, track, quality } from '../materials.js';
import { FAR } from '../relief.js';
import { budget } from './budget.js';

const held = new Map();
// A uniform whose texture arrives later. `use(fn)` hands the loaded texture to a material slot.
export function lazyTex(path, { srgb = true, repeat = false, fill = [60, 60, 60, 255], max = 0 } = {}) {
  const px = Math.min(max || 4096, budget().atlas), k = `${path}@${px}`;
  if (held.has(k)) return held.get(k);
  const t = new THREE.DataTexture(new Uint8Array(fill), 1, 1); if (srgb) t.colorSpace = THREE.SRGBColorSpace; t.needsUpdate = true;
  const users = [], h = { value: t, done: false, use(f) { f(h.value); if (!h.done) users.push(f); return h; } };
  held.set(k, h);
  if (typeof document !== 'undefined') track(loadImage('ext/land/' + path, px).then(img => { h.value = imageTex(img, { srgb, repeat }); h.done = true; users.splice(0).forEach(f => f(h.value)); }));
  return h;
}
const mats = new Map();
export function cached(key, make) { const k = key + '|' + budget().tier + (quality().lite ? 'L' : ''); if (!mats.has(k)) mats.set(k, make()); return mats.get(k); }

// Accumulates quads and triangles in the frame of a Batch.
export class Acc {
  constructor(extra = {}) { this.p = []; this.n = []; this.uv = []; this.c = []; this.i = []; this.x = {}; for (const [k, s] of Object.entries(extra)) this.x[k] = { s, a: [] }; this.M = null; }
  get count() { return this.p.length / 3; }
  v(x, y, z, nx, ny, nz, u, w, c = [1, 1, 1], ex) {
    if (this.M) {
      const e = this.M.elements;
      this.p.push(e[0] * x + e[4] * y + e[8] * z + e[12], e[1] * x + e[5] * y + e[9] * z + e[13], e[2] * x + e[6] * y + e[10] * z + e[14]);
      const a = e[0] * nx + e[4] * ny + e[8] * nz, b = e[1] * nx + e[5] * ny + e[9] * nz, d = e[2] * nx + e[6] * ny + e[10] * nz, l = Math.hypot(a, b, d) || 1;
      this.n.push(a / l, b / l, d / l);
    } else { this.p.push(x, y, z); this.n.push(nx, ny, nz); }
    this.uv.push(u, w); this.c.push(c[0], c[1], c[2]);
    for (const k in this.x) this.x[k].a.push(...ex[k]);
    return this.count - 1;
  }
  // quad from four corners counter-clockwise from bottom left; rect [u0,v0,u1,v1] with v down
  quad(a, b, c, d, rect = [0, 0, 1, 1], col, ex, n) {
    if (!n) { const ux = b[0] - a[0], uy = b[1] - a[1], uz = b[2] - a[2], vx = d[0] - a[0], vy = d[1] - a[1], vz = d[2] - a[2]; n = [uy * vz - uz * vy, uz * vx - ux * vz, ux * vy - uy * vx]; const l = Math.hypot(...n) || 1; n = n.map(q => q / l); }
    const [u0, v0, u1, v1] = rect, o = this.count;
    this.v(...a, ...n, u0, v1, col, ex); this.v(...b, ...n, u1, v1, col, ex); this.v(...c, ...n, u1, v0, col, ex); this.v(...d, ...n, u0, v0, col, ex);
    this.i.push(o, o + 1, o + 2, o, o + 2, o + 3); return o;
  }
  // upright rectangle facing +z, centred on x, base at y
  face(w, h, x, y, z, rect, col, ex) { return this.quad([x - w / 2, y, z], [x + w / 2, y, z], [x + w / 2, y + h, z], [x - w / 2, y + h, z], rect, col, ex, [0, 0, 1]); }
  geo() {
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(this.p, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(this.n, 3));
    g.setAttribute('uv', new THREE.Float32BufferAttribute(this.uv, 2)); g.setAttribute('color', new THREE.Float32BufferAttribute(this.c, 3));
    for (const k in this.x) g.setAttribute(k, new THREE.Float32BufferAttribute(this.x[k].a, this.x[k].s));
    g.setIndex(this.i); g.computeBoundingSphere(); return g;
  }
  mesh(mat, { shadow = false, receive = true } = {}) {
    if (!this.count) return null;
    const m = new THREE.Mesh(this.geo(), mat); m.castShadow = shadow; m.receiveShadow = receive; m.matrixAutoUpdate = false; return m;
  }
}

// Fast writer into a Batch group, for many small pieces. Coordinates go through b.M.
// Works with scanned surfaces and plain colours alike.
const _v = new THREE.Vector3(), _n = new THREE.Vector3(), _c = new THREE.Color(), _uv = [0, 0], NOE = [FAR, FAR, FAR, FAR];
export class Pen {
  constructor(b, mat, o = {}) {
    this.b = b; const tint = mat.tint; this.P = b.piece(tint ? mat.spec : mat, o); if (tint) this.P.col.setRGB(...tint); this.base = this.P.col.clone(); this.depth = o.relief === 0 ? 0 : this.P.depth; }
  col(c, k = 1) { this.P.col.copy(this.base).multiply(_c.set(c)).multiplyScalar(k); return this; }
  k(k) { this.P.col.copy(this.base).multiplyScalar(k); return this; }
  v(x, y, z, nx, ny, nz, u, w, ao = 1) {
    const e = this.b.M.elements;
    _v.set(e[0] * x + e[4] * y + e[8] * z + e[12], e[1] * x + e[5] * y + e[9] * z + e[13], e[2] * x + e[6] * y + e[10] * z + e[14]);
    _n.set(e[0] * nx + e[4] * ny + e[8] * nz, e[1] * nx + e[5] * ny + e[9] * nz, e[2] * nx + e[6] * ny + e[10] * nz).normalize();
    if (u === undefined) { this.b.proj(this.P, _v, _n, _uv); u = _uv[0]; w = _uv[1]; }
    const r = this.P.col.r, g = this.P.col.g, bl = this.P.col.b;
    if (ao !== 1) this.P.col.multiplyScalar(ao);
    const i = this.b.vert(this.P, _v, _n, u, w, NOE, this.depth, 0, 0);
    this.P.col.setRGB(r, g, bl); return i;
  }
  t(a, b, c) { this.P.g.i.push(a, b, c); }
  q(a, b, c, d, ao = 1, ao2 = ao) {
    const ux = b[0] - a[0], uy = b[1] - a[1], uz = b[2] - a[2], vx = d[0] - a[0], vy = d[1] - a[1], vz = d[2] - a[2];
    let nx = uy * vz - uz * vy, ny = uz * vx - ux * vz, nz = ux * vy - uy * vx; const l = Math.hypot(nx, ny, nz) || 1; nx /= l; ny /= l; nz /= l;
    const i = this.v(a[0], a[1], a[2], nx, ny, nz, undefined, undefined, ao); this.v(b[0], b[1], b[2], nx, ny, nz, undefined, undefined, ao);
    this.v(c[0], c[1], c[2], nx, ny, nz, undefined, undefined, ao2); this.v(d[0], d[1], d[2], nx, ny, nz, undefined, undefined, ao2);
    this.P.g.i.push(i, i + 1, i + 2, i, i + 2, i + 3);
  }
  // box centred on x,z with base y; `skip` lists faces to leave out: b(ack) f t(op) d(own) l r
  box(w, h, d, x, y, z, skip = '', ao = 1) {
    const x0 = x - w / 2, x1 = x + w / 2, y0 = y, y1 = y + h, z0 = z - d / 2, z1 = z + d / 2;
    if (!skip.includes('f')) this.q([x0, y0, z1], [x1, y0, z1], [x1, y1, z1], [x0, y1, z1], ao);
    if (!skip.includes('b')) this.q([x1, y0, z0], [x0, y0, z0], [x0, y1, z0], [x1, y1, z0], ao);
    if (!skip.includes('r')) this.q([x1, y0, z1], [x1, y0, z0], [x1, y1, z0], [x1, y1, z1], ao);
    if (!skip.includes('l')) this.q([x0, y0, z0], [x0, y0, z1], [x0, y1, z1], [x0, y1, z0], ao);
    if (!skip.includes('t')) this.q([x0, y1, z1], [x1, y1, z1], [x1, y1, z0], [x0, y1, z0], ao);
    if (!skip.includes('d')) this.q([x0, y0, z0], [x1, y0, z0], [x1, y0, z1], [x0, y0, z1], ao * 0.8);
  }
  // a moulding run along x: profile of [out, up] points from bottom to top, against the wall at z
  mould(prof, x0, x1, y, z = 0, ends = true) {
    for (let i = 0; i < prof.length - 1; i++) {
      const [a, b] = prof[i], [c, d] = prof[i + 1];
      this.q([x0 - a, y + b, z + a], [x1 + a, y + b, z + a], [x1 + c, y + d, z + c], [x0 - c, y + d, z + c], d < b + 0.001 || c > a ? 0.8 : 1);
      if (ends) { this.q([x1 + a, y + b, z + a], [x1 + a, y + b, z], [x1 + c, y + d, z], [x1 + c, y + d, z + c]); this.q([x0 - a, y + b, z], [x0 - a, y + b, z + a], [x0 - c, y + d, z + c], [x0 - c, y + d, z]); }
    }
  }
  // surface of revolution about y; prof [r, y]
  lathe(prof, x, y, z, n = 12, a0 = 0, arc = Math.PI * 2) {
    const o = this.P.g.count, m = prof.length;
    for (let j = 0; j < m; j++) {
      const [r, h] = prof[j]; let A = prof[Math.max(0, j - 1)], B = prof[Math.min(m - 1, j + 1)];
      // a doubled point makes a crease
      if (A[0] === r && A[1] === h) A = prof[j]; if (B[0] === r && B[1] === h) B = prof[j];
      const dr = B[0] - A[0], dh = B[1] - A[1], l = Math.hypot(dr, dh) || 1;
      for (let i = 0; i <= n; i++) { const a = a0 + arc * i / n, c = Math.cos(a), s = Math.sin(a); this.v(x + c * r, y + h, z + s * r, c * dh / l, -dr / l, s * dh / l, i / n * Math.max(1, Math.round(r * 3)), -h / this.P.scale); }
    }
    for (let j = 0; j < m - 1; j++) if (prof[j][0] !== prof[j + 1][0] || prof[j][1] !== prof[j + 1][1]) for (let i = 0; i < n; i++) { const a = o + j * (n + 1) + i; this.t(a, a + n + 1, a + 1); this.t(a + 1, a + n + 1, a + n + 2); }
  }
  // tube along points
  tube(pts, r, n = 6, r1 = r) {
    const o = this.P.g.count, P = pts.map(p => new THREE.Vector3(...p)); let a = null, len = 0;
    for (let j = 0; j < P.length; j++) {
      const d = P[Math.min(j + 1, P.length - 1)].clone().sub(P[Math.max(j - 1, 0)]).normalize();
      if (!a) a = Math.abs(d.y) < 0.9 ? new THREE.Vector3(0, 1, 0) : new THREE.Vector3(1, 0, 0);
      a.addScaledVector(d, -a.dot(d)).normalize(); const b = d.clone().cross(a), rr = r + (r1 - r) * j / (P.length - 1);
      if (j) len += P[j].distanceTo(P[j - 1]);
      for (let i = 0; i <= n; i++) { const t = i / n * Math.PI * 2, c = Math.cos(t), s = Math.sin(t), nx = a.x * c + b.x * s, ny = a.y * c + b.y * s, nz = a.z * c + b.z * s; this.v(P[j].x + nx * rr, P[j].y + ny * rr, P[j].z + nz * rr, nx, ny, nz, i / n, -len / 2); }
    }
    for (let j = 0; j < P.length - 1; j++) for (let i = 0; i < n; i++) { const q = o + j * (n + 1) + i; this.t(q, q + 1, q + n + 1); this.t(q + 1, q + n + 2, q + n + 1); }
  }
  // grid surface f(u,v)->[x,y,z]; faces toward cross(du,dv)
  grid(nu, nv, f, { uv = null, ao = null, two = false } = {}) {
    const G = []; for (let j = 0; j <= nv; j++) for (let i = 0; i <= nu; i++) G.push(f(i / nu, j / nv));
    for (const side of two ? [1, -1] : [1]) {
      const o = this.P.g.count;
      for (let j = 0; j <= nv; j++) for (let i = 0; i <= nu; i++) {
        const p = G[j * (nu + 1) + i], A = G[j * (nu + 1) + Math.max(0, i - 1)], B = G[j * (nu + 1) + Math.min(nu, i + 1)], C = G[Math.max(0, j - 1) * (nu + 1) + i], D = G[Math.min(nv, j + 1) * (nu + 1) + i];
        const ux = B[0] - A[0], uy = B[1] - A[1], uz = B[2] - A[2], vx = D[0] - C[0], vy = D[1] - C[1], vz = D[2] - C[2];
        let nx = uy * vz - uz * vy, ny = uz * vx - ux * vz, nz = ux * vy - uy * vx; const l = (Math.hypot(nx, ny, nz) || 1) * side;
        const t = uv ? uv(i / nu, j / nv, p) : [undefined, undefined];
        this.v(p[0], p[1], p[2], nx / l, ny / l, nz / l, t[0], t[1], ao ? ao(i / nu, j / nv, p) : 1);
      }
      for (let j = 0; j < nv; j++) for (let i = 0; i < nu; i++) { const a = o + j * (nu + 1) + i; if (side > 0) { this.t(a, a + 1, a + nu + 2); this.t(a, a + nu + 2, a + nu + 1); } else { this.t(a, a + nu + 2, a + 1); this.t(a, a + nu + 1, a + nu + 2); } }
    }
  }
}
