// A small builder for geometry made at load: grids, sweeps and merged parts with colour and occlusion.
import * as THREE from './three.js';

const C = new THREE.Color(), M3 = new THREE.Matrix3(), P = new THREE.Vector3(), N = new THREE.Vector3();
export const rgb = c => (Array.isArray(c) ? c : C.set(c ?? 0xffffff).toArray());

export class Geo {
  constructor() { this.p = []; this.n = []; this.t = []; this.c = []; this.i = []; this.x = {}; }
  get count() { return this.p.length / 3; }
  // Declares an extra attribute of `size` floats.
  attr(name, size) { this.x[name] = { size, a: [] }; return this; }
  v(p, n, t = [0, 0], c = [1, 1, 1], ao = 1, x) {
    this.p.push(p[0], p[1], p[2]); this.n.push(n[0], n[1], n[2]); this.t.push(t[0], t[1]); this.c.push(c[0], c[1], c[2], ao);
    for (const k in this.x) { const A = this.x[k], s = x?.[k]; for (let q = 0; q < A.size; q++) A.a.push(s ? s[q] : 0); }
    return this.count - 1;
  }
  // A grid of (nu+1) x (nv+1) vertices. f(i, j) returns [p, n, t, c, ao, x] or [p, t, c, ao, x] when normals are to be computed.
  grid(nu, nv, f, o = {}) {
    const b = this.count, auto = !!o.auto;
    for (let j = 0; j <= nv; j++) for (let i = 0; i <= nu; i++) { const r = f(i, j); if (auto) this.v(r[0], [0, 1, 0], r[1], r[2], r[3], r[4]); else this.v(...r); }
    const p = this.p, s = this.i.length;
    const at = (i, j) => b + j * (nu + 1) + i;
    let flip = !!o.flip;
    const face = (a, c, d) => { const ux = p[c * 3] - p[a * 3], uy = p[c * 3 + 1] - p[a * 3 + 1], uz = p[c * 3 + 2] - p[a * 3 + 2], vx = p[d * 3] - p[a * 3], vy = p[d * 3 + 1] - p[a * 3 + 1], vz = p[d * 3 + 2] - p[a * 3 + 2]; return [uy * vz - uz * vy, uz * vx - ux * vz, ux * vy - uy * vx]; };
    if (!auto || o.toward) {
      let sum = 0;
      for (let k = 0; k < 5; k++) {
        const i = Math.min(nu - 1, Math.floor((nu * (k + 0.5)) / 5)), j = Math.min(nv - 1, Math.floor((nv * (k + 0.5)) / 5)), a = at(i, j), f1 = face(a, at(i + 1, j), at(i + 1, j + 1)), f2 = face(a, at(i + 1, j + 1), at(i, j + 1));
        const w = auto ? o.toward(p[a * 3], p[a * 3 + 1], p[a * 3 + 2]) : [this.n[a * 3], this.n[a * 3 + 1], this.n[a * 3 + 2]];
        sum += (f1[0] + f2[0]) * w[0] + (f1[1] + f2[1]) * w[1] + (f1[2] + f2[2]) * w[2];
      }
      flip = sum < 0;
    }
    for (let j = 0; j < nv; j++) for (let i = 0; i < nu; i++) {
      const a = at(i, j), c = at(i + 1, j), d = at(i, j + 1), e = at(i + 1, j + 1);
      if (flip) this.i.push(a, d, c, c, d, e); else this.i.push(a, c, d, c, e, d);
    }
    if (auto) this.normals(b, s);
    return this;
  }
  normals(b = 0, s = 0) {
    const p = this.p, n = this.n, I = this.i;
    for (let k = b * 3; k < n.length; k++) n[k] = 0;
    for (let k = s; k < I.length; k += 3) {
      const a = I[k] * 3, c = I[k + 1] * 3, d = I[k + 2] * 3, ux = p[c] - p[a], uy = p[c + 1] - p[a + 1], uz = p[c + 2] - p[a + 2], vx = p[d] - p[a], vy = p[d + 1] - p[a + 1], vz = p[d + 2] - p[a + 2];
      const x = uy * vz - uz * vy, y = uz * vx - ux * vz, z = ux * vy - uy * vx;
      for (const q of [a, c, d]) { n[q] += x; n[q + 1] += y; n[q + 2] += z; }
    }
    for (let k = b * 3; k < n.length; k += 3) { const l = Math.hypot(n[k], n[k + 1], n[k + 2]) || 1; n[k] /= l; n[k + 1] /= l; n[k + 2] /= l; }
    return this;
  }
  // Appends a three geometry under a transform.
  add(g, m, col, ao = 1, x) {
    const b = this.count, pa = g.attributes.position, na = g.attributes.normal, ta = g.attributes.uv, c = rgb(col);
    if (m) M3.getNormalMatrix(m);
    for (let k = 0; k < pa.count; k++) {
      P.fromBufferAttribute(pa, k); N.fromBufferAttribute(na, k); if (m) { P.applyMatrix4(m); N.applyMatrix3(M3).normalize(); }
      this.v([P.x, P.y, P.z], [N.x, N.y, N.z], ta ? [ta.getX(k), ta.getY(k)] : [0, 0], c, ao, x);
    }
    const flip = m && m.determinant() < 0, I = g.index;
    const cnt = I ? I.count : pa.count;
    for (let k = 0; k < cnt; k += 3) { const a = I ? I.getX(k) : k, d = I ? I.getX(k + 1) : k + 1, e = I ? I.getX(k + 2) : k + 2; this.i.push(b + a, b + (flip ? e : d), b + (flip ? d : e)); }
    return this;
  }
  // A tube along points [[x,y,z],...]; r is a number or f(u).
  tube(pts, r, seg = 8, col, o = {}) {
    const c = rgb(col), n = pts.length, T = [], S = [], B = []; let L = 0; const len = [0];
    const V = pts.map(q => new THREE.Vector3(...q));
    for (let k = 0; k < n; k++) { T.push(V[Math.min(n - 1, k + 1)].clone().sub(V[Math.max(0, k - 1)]).normalize()); if (k) len.push(L += V[k].distanceTo(V[k - 1])); }
    let s = new THREE.Vector3().crossVectors(T[0], Math.abs(T[0].y) < 0.9 ? new THREE.Vector3(0, 1, 0) : new THREE.Vector3(1, 0, 0)).normalize();
    for (let k = 0; k < n; k++) { s = s.clone().addScaledVector(T[k], -s.dot(T[k])).normalize(); S.push(s); B.push(new THREE.Vector3().crossVectors(T[k], s)); }
    const tile = o.tile || 1;
    return this.grid(seg, n - 1, (i, j) => {
      const a = i / seg * Math.PI * 2, d = S[j].clone().multiplyScalar(Math.cos(a)).addScaledVector(B[j], Math.sin(a)), rr = typeof r === 'function' ? r(j / (n - 1)) : r;
      const q = V[j].clone().addScaledVector(d, rr);
      return [[q.x, q.y, q.z], [d.x, d.y, d.z], [i / seg * Math.max(1, Math.round(rr * 6.28 / tile)), len[j] / tile], o.col ? o.col(j / (n - 1)) : c, o.ao ? o.ao(j / (n - 1)) : 1, o.x];
    });
  }
  // A surface of revolution about +y through [[r, y], ...].
  lathe(prof, seg = 32, col, o = {}) {
    const c = rgb(col), a0 = o.a0 ?? 0, a1 = o.a1 ?? Math.PI * 2;
    return this.grid(seg, prof.length - 1, (i, j) => { const a = a0 + (a1 - a0) * i / seg, [r, y] = prof[j]; return [[Math.sin(a) * r, y, Math.cos(a) * r], [i / seg * (o.rep || 1), j / (prof.length - 1)], c, o.ao?.[j] ?? 1, o.x]; }, { auto: true, flip: o.flip });
  }
  build() {
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(this.p, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(this.n, 3));
    g.setAttribute('uv', new THREE.Float32BufferAttribute(this.t, 2)); g.setAttribute('color', new THREE.Float32BufferAttribute(this.c, 4));
    for (const k in this.x) g.setAttribute(k, new THREE.Float32BufferAttribute(this.x[k].a, this.x[k].size));
    g.setIndex(this.i); g.computeBoundingSphere(); return g;
  }
}

// A transform placing +y along `up` at `at`.
export function frameAt(at, up, spin = 0, s = 1) {
  const q = new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), new THREE.Vector3(...up).normalize());
  if (spin) q.multiply(new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 1, 0), spin));
  return new THREE.Matrix4().compose(new THREE.Vector3(...at), q, Array.isArray(s) ? new THREE.Vector3(...s) : new THREE.Vector3(s, s, s));
}
export const xf = (x = 0, y = 0, z = 0, rx = 0, ry = 0, rz = 0, s = 1) => new THREE.Matrix4().compose(new THREE.Vector3(x, y, z), new THREE.Quaternion().setFromEuler(new THREE.Euler(rx, ry, rz, 'YXZ')), Array.isArray(s) ? new THREE.Vector3(...s) : new THREE.Vector3(s, s, s));

// A box with rounded edges, centred.
export function rbox(w, h, d, r = 0.03, n = 2) {
  r = Math.min(r, w / 2, h / 2, d / 2); const S = [w / 2, h / 2, d / 2], I = S.map(s => s - r), G = new Geo();
  const ax = s => { const e = []; for (let k = 0; k <= n; k++) e.push(s - r + r * Math.tan(k / n * Math.PI / 4)); return [...e.map(x => -x).reverse(), ...e]; };
  const A = S.map(ax);
  for (let a = 0; a < 3; a++) for (const sg of [-1, 1]) {
    const u = (a + 1) % 3, v = (a + 2) % 3;
    G.grid(A[u].length - 1, A[v].length - 1, (i, j) => {
      const p = [0, 0, 0]; p[a] = sg * S[a]; p[u] = A[u][i]; p[v] = A[v][j];
      const q = p.map((x, k) => Math.max(-I[k], Math.min(I[k], x))), d3 = p.map((x, k) => x - q[k]), l = Math.hypot(...d3) || 1, nn = d3.map(x => x / l);
      return [q.map((x, k) => x + nn[k] * r), nn, [p[u], p[v]]];
    });
  }
  return G.build();
}
