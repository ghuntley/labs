// Accumulates many small solids into one vertex buffer.
import * as THREE from 'three';
import { noise3 } from './noise.js';

export const L = { rock: 0, coal: 1, floor: 2, wood: 3, iron: 4, cloth: 5, brick: 6, mud: 7, flat: 8 };
const _m = new THREE.Matrix4(), _v = new THREE.Vector3(), _q = new THREE.Quaternion(), _e = new THREE.Euler(), _s = new THREE.Vector3(), _p = new THREE.Vector3();

export const rgb = (hex) => { const c = new THREE.Color(hex); return [c.r, c.g, c.b]; };

export class Builder {
  constructor() {
    this.pos = []; this.nor = []; this.uv = []; this.col = []; this.surf = []; this.idx = [];
    this.stack = [new THREE.Matrix4()];
    this.mat(L.flat, 0xffffff);
    this.uvScale = 1;
  }
  bind(w) { if (!this.bi) { this.bi = []; this.bw = []; } this.skin = w; return this; }
  get m() { return this.stack[this.stack.length - 1]; }
  get count() { return this.pos.length / 3; }
  // tint multiplies the texture; 0x808080-ish keeps textures near native for wood/iron
  mat(layer, color = 0xffffff, rough = 0.8, metal = 0, emit = 0) {
    this.cur = { layer, c: Array.isArray(color) ? color : rgb(color), rough, metal, emit };
    return this;
  }
  push(x = 0, y = 0, z = 0, ry = 0, rx = 0, rz = 0, s = 1) {
    _e.set(rx, ry, rz, 'YXZ');
    _m.compose(_p.set(x, y, z), _q.setFromEuler(_e), typeof s === 'number' ? _s.set(s, s, s) : _s.set(...s));
    this.stack.push(this.m.clone().multiply(_m));
    return this;
  }
  pushM(mat) { this.stack.push(this.m.clone().multiply(mat)); return this; }
  pop() { this.stack.pop(); return this; }
  vert(x, y, z, nx, ny, nz, u, v, shade = 1) {
    _v.set(x, y, z).applyMatrix4(this.m);
    this.pos.push(_v.x, _v.y, _v.z);
    _v.set(nx, ny, nz).transformDirection(this.m);
    this.nor.push(_v.x, _v.y, _v.z);
    this.uv.push(u, v);
    const c = this.cur;
    this.col.push(c.c[0] * shade, c.c[1] * shade, c.c[2] * shade);
    this.surf.push(c.layer, c.rough, c.metal, c.emit);
    if (this.skin) {
      const n = this.pos.length, w = typeof this.skin === 'function' ? this.skin(this.pos[n - 3], this.pos[n - 2], this.pos[n - 1]) : this.skin;
      this.bi.push(w[0], w[1] || 0, 0, 0); this.bw.push(w[1] === undefined ? 1 : 1 - w[2], w[1] === undefined ? 0 : w[2], 0, 0);
    }
    return this.count - 1;
  }
  // Generic grid patch: fn(u,v) -> [x,y,z]; normals computed.
  grid(nu, nv, fn, { uv = [1, 1], flip = false, wrap = false, shade = null, uvFn = null } = {}) {
    const base = this.count, P = [];
    for (let j = 0; j <= nv; j++) for (let i = 0; i <= nu; i++) P.push(fn(i / nu, j / nv));
    const at = (i, j) => P[Math.min(nv, Math.max(0, j)) * (nu + 1) + (wrap ? (i + nu) % nu : Math.min(nu, Math.max(0, i)))];
    for (let j = 0; j <= nv; j++) for (let i = 0; i <= nu; i++) {
      const a = at(i - 1, j), b = at(i + 1, j), c = at(i, j - 1), d = at(i, j + 1), p = at(i, j);
      let ux = b[0] - a[0], uy = b[1] - a[1], uz = b[2] - a[2], vx = d[0] - c[0], vy = d[1] - c[1], vz = d[2] - c[2];
      let nx = uy * vz - uz * vy, ny = uz * vx - ux * vz, nz = ux * vy - uy * vx;
      let l = Math.hypot(nx, ny, nz);
      if (l < 1e-10) {
        const a2 = at(i - 1, j === 0 ? 1 : j - 1), b2 = at(i + 1, j === 0 ? 1 : j - 1);
        ux = b2[0] - a2[0]; uy = b2[1] - a2[1]; uz = b2[2] - a2[2];
        nx = uy * vz - uz * vy; ny = uz * vx - ux * vz; nz = ux * vy - uy * vx; l = Math.hypot(nx, ny, nz) || 1;
      }
      const sg = flip ? -1 : 1;
      const t = uvFn ? uvFn(i / nu, j / nv, p) : [(i / nu) * uv[0], (j / nv) * uv[1]];
      this.vert(p[0], p[1], p[2], (nx / l) * sg, (ny / l) * sg, (nz / l) * sg, t[0], t[1], shade ? shade(i / nu, j / nv, p) : 1);
    }
    for (let j = 0; j < nv; j++) for (let i = 0; i < nu; i++) {
      const a = base + j * (nu + 1) + i, b = a + 1, c = a + nu + 1, d = c + 1;
      if (flip) this.idx.push(a, c, b, b, c, d); else this.idx.push(a, b, c, b, d, c);
    }
    return this;
  }
  // Box with optional bevel-less subdivisions; grain (v) runs along the longest axis.
  box(w, h, d, x = 0, y = 0, z = 0, ry = 0, rx = 0, rz = 0, o = {}) {
    this.push(x, y, z, ry, rx, rz);
    const s = o.uvs || this.uvScale * 0.8, off = o.off ?? (x * 0.37 + y * 0.71 + z * 0.13);
    const dims = [w, h, d];
    const long = o.grain ?? dims.indexOf(Math.max(w, h, d));
    const seg = o.seg || 0;
    for (let ax = 0; ax < 3; ax++) for (const sg of [1, -1]) {
      let a1 = (ax + 1) % 3, a2 = (ax + 2) % 3;
      if (a1 === long) [a1, a2] = [a2, a1];
      // ensure a1 x a2 = ax*sg
      const cr = [0, 0, 0]; const e1 = [0, 0, 0], e2 = [0, 0, 0]; e1[a1] = 1; e2[a2] = 1;
      cr[0] = e1[1] * e2[2] - e1[2] * e2[1]; cr[1] = e1[2] * e2[0] - e1[0] * e2[2]; cr[2] = e1[0] * e2[1] - e1[1] * e2[0];
      const flip = cr[ax] * sg < 0;
      const n1 = seg ? Math.max(1, Math.ceil(dims[a1] / seg)) : 1, n2 = seg ? Math.max(1, Math.ceil(dims[a2] / seg)) : 1;
      const base = this.count;
      for (let j = 0; j <= n2; j++) for (let i = 0; i <= n1; i++) {
        const p = [0, 0, 0], n = [0, 0, 0];
        p[ax] = (sg * dims[ax]) / 2; p[a1] = (i / n1 - 0.5) * dims[a1]; p[a2] = (j / n2 - 0.5) * dims[a2]; n[ax] = sg;
        let sh = 1;
        if (o.jit) { const k = o.jit; const q = [p[0] + x, p[1] + y, p[2] + z]; for (let e = 0; e < 3; e++) p[e] += noise3(q[0] * 9 + e * 5, q[1] * 9, q[2] * 9) * k; }
        if (o.shade) sh = o.shade(p, n);
        this.vert(p[0], p[1], p[2], n[0], n[1], n[2], p[a1] * s + off + ax * 0.31, p[a2] * s + off * 1.7, sh);
      }
      for (let j = 0; j < n2; j++) for (let i = 0; i < n1; i++) {
        const a = base + j * (n1 + 1) + i, b = a + 1, c = a + n1 + 1, dd = c + 1;
        if (flip) this.idx.push(a, c, b, b, c, dd); else this.idx.push(a, b, c, b, dd, c);
      }
    }
    return this.pop();
  }
  // Chamfered beam along its local Y, for timbers that catch light on edges.
  beam(w, len, d, x, y, z, ry = 0, rx = 0, rz = 0, o = {}) {
    this.push(x, y, z, ry, rx, rz);
    const c = Math.min(w, d) * (o.ch ?? 0.18), hw = w / 2, hd = d / 2;
    const ring = o.round ? null : [[hw, -hd + c], [hw, hd - c], [hw - c, hd], [-hw + c, hd], [-hw, hd - c], [-hw, -hd + c], [-hw + c, -hd], [hw - c, -hd]];
    const segs = o.segs || Math.max(1, Math.round(len / 0.6));
    const off = (x * 0.37 + z * 0.61 + y * 0.2) % 1, jit = o.jit ?? 0.006, seed = x + z * 3.1 + y;
    const taper = o.taper || 0;
    const prof = ring || Array.from({ length: o.round }, (_, i) => { const a = (i / o.round) * Math.PI * 2; return [Math.cos(a) * hw, Math.sin(a) * hd]; });
    const n = prof.length;
    let per = [0];
    for (let i = 0; i < n; i++) { const a = prof[i], b = prof[(i + 1) % n]; per.push(per[i] + Math.hypot(b[0] - a[0], b[1] - a[1])); }
    const P = (i, t) => {
      const [px, pz] = prof[i % n], k = 1 - taper * t, yy = (t - 0.5) * len;
      const j1 = 1 + noise3(seed + i * 0.7, t * len * 2, 0.5) * jit * 8 * (o.round ? 1 : 0.3);
      return [px * k * j1 + noise3(seed, t * 3, 1) * jit, yy, pz * k * j1 + noise3(seed, t * 3, 7) * jit];
    };
    const uvs = o.uvs || 0.9;
    if (o.round) {
      this.grid(n, segs, (u, v) => P(Math.round(u * n), v), { wrap: true, flip: true, uvFn: (u, v) => [(u * per[n]) * uvs + off, v * len * uvs * 0.6 + off] });
    } else {
      for (let i = 0; i < n; i++) {
        const base = this.count;
        const a = prof[i], b = prof[(i + 1) % n];
        let nx = b[1] - a[1], nz = -(b[0] - a[0]); const l = Math.hypot(nx, nz); nx /= l; nz /= l;
        for (let j = 0; j <= segs; j++) {
          const t = j / segs, A = P(i, t), B = P(i + 1, t);
          this.vert(A[0], A[1], A[2], nx, 0, nz, per[i] * uvs + off, t * len * uvs * 0.6 + off);
          this.vert(B[0], B[1], B[2], nx, 0, nz, per[i + 1] * uvs + off, t * len * uvs * 0.6 + off);
        }
        for (let j = 0; j < segs; j++) { const q = base + j * 2; this.idx.push(q, q + 2, q + 1, q + 1, q + 2, q + 3); }
      }
    }
    if (o.caps !== false) for (const t of [0, 1]) {
      const base = this.count, ny = t ? 1 : -1;
      this.vert(0, (t - 0.5) * len, 0, 0, ny, 0, 0.5, 0.5, 0.8);
      for (let i = 0; i < n; i++) { const p = P(i, t); this.vert(p[0], p[1], p[2], 0, ny, 0, p[0] * 2 + 0.5, p[2] * 2 + 0.5, 0.8); }
      for (let i = 0; i < n; i++) { const a = base + 1 + i, b = base + 1 + ((i + 1) % n); if (t) this.idx.push(base, b, a); else this.idx.push(base, a, b); }
    }
    return this.pop();
  }
  // Beam between two points.
  strut(a, b, w, d = w, o = {}) {
    const A = new THREE.Vector3(...a), B = new THREE.Vector3(...b), dir = B.clone().sub(A), len = dir.length();
    const q = new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), dir.normalize());
    if (o.roll) q.multiply(new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 1, 0), o.roll));
    this.pushM(new THREE.Matrix4().compose(A.add(B).multiplyScalar(0.5), q, new THREE.Vector3(1, 1, 1)));
    this.beam(w, len, d, 0, 0, 0, 0, 0, 0, o);
    return this.pop();
  }
  // Surface of revolution about Y. prof: [[r, y], ...] bottom to top.
  lathe(prof, x = 0, y = 0, z = 0, o = {}) {
    this.push(x, y, z, o.ry || 0, o.rx || 0, o.rz || 0, o.s || 1);
    const n = o.n || 12, sx = o.sx || 1, sz = o.sz || 1;
    let len = 0; const acc = [0];
    for (let i = 1; i < prof.length; i++) { len += Math.hypot(prof[i][0] - prof[i - 1][0], prof[i][1] - prof[i - 1][1]); acc.push(len); }
    const rmax = Math.max(...prof.map((p) => p[0]));
    const k = o.uvs || 1.5;
    this.grid(n, prof.length - 1, (u, v) => {
      const [r, py] = prof[Math.round(v * (prof.length - 1))], a = u * Math.PI * 2 + (o.a0 || 0);
      let rr = r;
      if (o.bump) rr *= 1 + o.bump(u, v, a);
      return [Math.cos(a) * rr * sx, py, Math.sin(a) * rr * sz];
    }, { wrap: true, flip: true, uvFn: (u, v) => [u * Math.max(0.2, rmax * 6.28 * k), acc[Math.round(v * (prof.length - 1))] * k], shade: o.shade });
    return this.pop();
  }
  cyl(r, h, x, y, z, o = {}) {
    const r2 = o.r2 ?? r;
    return this.lathe(o.open ? [[r, -h / 2], [r2, h / 2]] : [[0, -h / 2], [r, -h / 2], [r, -h / 2], [r2, h / 2], [r2, h / 2], [0, h / 2]], x, y, z, o);
  }
  ball(r, x, y, z, o = {}) {
    const n = o.n || 10, m = o.m || Math.max(4, (n * 0.6) | 0), prof = [];
    for (let j = 0; j <= m; j++) { const a = -Math.PI / 2 + (j / m) * Math.PI; prof.push([Math.max(0, Math.cos(a)) * r, Math.sin(a) * r * (o.sy || 1)]); }
    return this.lathe(prof, x, y, z, { ...o, n });
  }
  // Tube along points.
  tube(pts, r, o = {}) {
    const n = o.n || 6, curve = new THREE.CatmullRomCurve3(pts.map((p) => new THREE.Vector3(...p)), !!o.closed, 'catmullrom', o.tension ?? 0.5);
    const segs = o.segs || Math.max(2, pts.length * 4), len = curve.getLength();
    const fr = curve.computeFrenetFrames(segs, !!o.closed);
    const P = curve.getSpacedPoints(segs);
    return this.grid(n, segs, (u, v) => {
      const j = Math.round(v * segs), a = u * Math.PI * 2, rr = typeof r === 'function' ? r(v) : r;
      const c = Math.cos(a) * rr, s = Math.sin(a) * rr * (o.flat || 1), N = fr.normals[j], B = fr.binormals[j];
      return [P[j].x + N.x * c + B.x * s, P[j].y + N.y * c + B.y * s, P[j].z + N.z * c + B.z * s];
    }, { wrap: true, flip: !!o.flip, uvFn: (u, v) => [u * 0.3, v * len * (o.uvs || 1)] });
  }
  // Irregular rock.
  rock(r, x, y, z, o = {}) {
    const seed = o.seed ?? x * 3.1 + z * 1.7, n = o.n || 7, m = o.m || 5;
    const sx = o.sx || 1, sy = o.sy || 0.7, sz = o.sz || 1;
    this.push(x, y, z, o.ry ?? seed, o.rx || 0, o.rz || 0);
    // faceted: cut an ellipsoid by random planes
    const cuts = [];
    for (let i = 0; i < (o.cuts || 7); i++) {
      const a = noise3(seed, i * 1.3, 0.2) * 9 + i * 2.4, b = Math.sin(i * 12.9 + seed) * 1.2;
      cuts.push([Math.cos(a) * Math.cos(b), Math.sin(b), Math.sin(a) * Math.cos(b), 0.62 + 0.25 * Math.abs(Math.sin(seed * 7 + i * 3.3))]);
    }
    const g = (u, v) => {
      const th = u * Math.PI * 2, ph = (v - 0.5) * Math.PI;
      let dx = Math.cos(ph) * Math.cos(th), dy = Math.sin(ph), dz = Math.cos(ph) * Math.sin(th), k = 1.15;
      for (const c of cuts) { const d = dx * c[0] + dy * c[1] + dz * c[2]; if (d > 0.05) k = Math.min(k, c[3] / d); }
      k *= 1 + noise3(dx * 2 + seed, dy * 2, dz * 2) * 0.12;
      return [dx * k * r * sx, dy * k * r * sy, dz * k * r * sz];
    };
    this.faceted(n, m, g, o.uvs || r * 2.5);
    return this.pop();
  }
  // Flat-shaded grid, for chipped stone and coal.
  faceted(nu, nv, fn, uvs = 1, shade) {
    for (let j = 0; j < nv; j++) for (let i = 0; i < nu; i++) {
      const a = fn(i / nu, j / nv), b = fn((i + 1) / nu, j / nv), c = fn(i / nu, (j + 1) / nv), d = fn((i + 1) / nu, (j + 1) / nv);
      this.tri(a, c, b, uvs, shade); this.tri(b, c, d, uvs, shade);
    }
    return this;
  }
  tri(a, b, c, uvs = 1, shade) {
    const ux = b[0] - a[0], uy = b[1] - a[1], uz = b[2] - a[2], vx = c[0] - a[0], vy = c[1] - a[1], vz = c[2] - a[2];
    let nx = uy * vz - uz * vy, ny = uz * vx - ux * vz, nz = ux * vy - uy * vx;
    const l = Math.hypot(nx, ny, nz);
    if (l < 1e-12) return this;
    nx /= l; ny /= l; nz /= l;
    const ax = Math.abs(nx), ay = Math.abs(ny), az = Math.abs(nz);
    for (const p of [a, b, c]) {
      const [u, v] = ax > ay && ax > az ? [p[2], p[1]] : ay > az ? [p[0], p[2]] : [p[0], p[1]];
      this.idx.push(this.vert(p[0], p[1], p[2], nx, ny, nz, u * uvs, v * uvs, shade ? shade(p, [nx, ny, nz]) : 1));
    }
    return this;
  }
  quad(a, b, c, d, uv = [0, 0, 1, 1]) {
    const ux = b[0] - a[0], uy = b[1] - a[1], uz = b[2] - a[2], vx = d[0] - a[0], vy = d[1] - a[1], vz = d[2] - a[2];
    const nx = uy * vz - uz * vy, ny = uz * vx - ux * vz, nz = ux * vy - uy * vx;
    const i = this.vert(...a, nx, ny, nz, uv[0], uv[3]);
    this.vert(...b, nx, ny, nz, uv[2], uv[3]); this.vert(...c, nx, ny, nz, uv[2], uv[1]); this.vert(...d, nx, ny, nz, uv[0], uv[1]);
    this.idx.push(i, i + 1, i + 2, i, i + 2, i + 3);
    return this;
  }
  geometry(bake) {
    const g = new THREE.BufferGeometry();
    const n = this.count;
    g.setAttribute('position', new THREE.Float32BufferAttribute(this.pos, 3));
    g.setAttribute('normal', new THREE.Float32BufferAttribute(this.nor, 3));
    g.setAttribute('uv', new THREE.Float32BufferAttribute(this.uv, 2));
    g.setAttribute('aCol', new THREE.Float32BufferAttribute(this.col, 3));
    g.setAttribute('aSurf', new THREE.Float32BufferAttribute(this.surf, 4));
    g.setAttribute('aBake', new THREE.BufferAttribute(bake ? bake(this.pos, this.nor) : new Float32Array(n * 3), 3));
    if (this.bi) { g.setAttribute('skinIndex', new THREE.Uint16BufferAttribute(this.bi, 4)); g.setAttribute('skinWeight', new THREE.Float32BufferAttribute(this.bw, 4)); }
    g.setIndex(n > 65535 ? new THREE.Uint32BufferAttribute(this.idx, 1) : new THREE.Uint16BufferAttribute(this.idx, 1));
    g.computeBoundingSphere(); g.computeBoundingBox();
    return g;
  }
}
