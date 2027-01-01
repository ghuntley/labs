// Geometry kit: merges coloured primitives into single static meshes.
import * as THREE from '../../skyspine/vendor/three.module.min.js';
export { THREE };

export const V3 = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z);
const _c = new THREE.Color(), _m = new THREE.Matrix4(), _q = new THREE.Quaternion(), _e = new THREE.Euler(), _s = V3(), _p = V3(), _n = new THREE.Matrix3(), _v = V3();

export function col(hex, k = 1) { _c.set(hex); return [_c.r * k, _c.g * k, _c.b * k]; }
export function mixCol(a, b, u) { const A = col(a), B = col(b); return [A[0] + (B[0] - A[0]) * u, A[1] + (B[1] - A[1]) * u, A[2] + (B[2] - A[2]) * u]; }
export function jitter(hex, r, amt = 0.08) {
  _c.set(hex);
  const h = {}; _c.getHSL(h);
  _c.setHSL(h.h + (r() - 0.5) * amt * 0.3, Math.min(1, h.s * (1 + (r() - 0.5) * amt * 2)), Math.min(1, h.l * (1 + (r() - 0.5) * amt * 2.5)));
  return [_c.r, _c.g, _c.b];
}
const rgb = c => (Array.isArray(c) ? c : col(c));

// Cheap deterministic value noise.
export function noise3(x, y, z) {
  return Math.sin(x * 1.7 + Math.sin(z * 1.3 + y)) * 0.5 + Math.sin(y * 2.3 + Math.sin(x * 1.1) * 2 + z * 0.7) * 0.3 + Math.sin(z * 3.1 + x * 2.9 + y * 1.9) * 0.2;
}

const cache = new Map();
function prim(key, make) {
  let g = cache.get(key);
  if (!g) {
    const geo = make();
    const pos = geo.attributes.position, nor = geo.attributes.normal, uv = geo.attributes.uv;
    g = { pos: pos.array, nor: nor.array, uv: uv ? uv.array : null, idx: geo.index ? geo.index.array : null, n: pos.count };
    cache.set(key, g);
  }
  return g;
}

export const P = {
  box: () => prim('box', () => new THREE.BoxGeometry(1, 1, 1)),
  cyl: (seg = 10, top = 1, open = false) => prim(`c${seg}_${top}_${open}`, () => new THREE.CylinderGeometry(top, 1, 1, seg, 1, open)),
  sph: (w = 10, h = 7) => prim(`s${w}_${h}`, () => new THREE.SphereGeometry(1, w, h)),
  dome: (w = 12, h = 5) => prim(`d${w}_${h}`, () => new THREE.SphereGeometry(1, w, h, 0, Math.PI * 2, 0, Math.PI / 2)),
  ico: (d = 1) => prim(`i${d}`, () => { const g = new THREE.IcosahedronGeometry(1, d); return g; }),
  torus: (tube = 0.1, rs = 6, ts = 16, arc = Math.PI * 2) => prim(`t${tube}_${rs}_${ts}_${arc}`, () => new THREE.TorusGeometry(1, tube, rs, ts, arc)),
  plane: () => prim('pl', () => new THREE.PlaneGeometry(1, 1)),
  // Gable prism: 1 wide (x), 1 tall, 1 deep, base at y=0, ridge along z.
  prism: () => prim('prism', () => {
    const a = [-0.5, 0, 0.5], b = [0.5, 0, 0.5], c = [0, 1, 0.5], d = [-0.5, 0, -0.5], e = [0.5, 0, -0.5], f = [0, 1, -0.5];
    const v = [a, b, c, e, d, f, b, e, f, b, f, c, d, a, c, d, c, f, d, e, b, d, b, a].flat();
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(v, 3)); g.computeVertexNormals(); return g;
  }),
  // Hipped roof: base 1x1 at y=0, ridge of length `r` along x at y=1.
  hip: (r = 0.5) => prim(`hip${r}`, () => {
    const a = [-0.5, 0, 0.5], b = [0.5, 0, 0.5], c = [0.5, 0, -0.5], d = [-0.5, 0, -0.5], l = [-r / 2, 1, 0], m = [r / 2, 1, 0];
    const v = [a, b, m, a, m, l, c, d, l, c, l, m, b, c, m, d, a, l].flat();
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(v, 3)); g.computeVertexNormals(); return g;
  }),
  rbox: (r = 0.15) => prim(`rb${r}`, () => roundedBox(r)),
  custom: (key, make) => prim(key, make),
};

// Unit rounded box with smooth corners.
export function roundedBox(r = 0.15, seg = 3) {
  const g = new THREE.BoxGeometry(1, 1, 1, seg, seg, seg);
  const p = g.attributes.position, n = g.attributes.normal, inner = 0.5 - r;
  for (let i = 0; i < p.count; i++) {
    // Push the grid lines toward the edges so the bevel gets the segments.
    const f = v => { const a = Math.abs(v) * 2; const k = a < 0.99 ? inner * 2 * (a / (1 - 2 / seg) > 1 ? 1 : a / (1 - 2 / seg)) : 1; return Math.sign(v) * k * 0.5; };
    const x = seg >= 3 ? f(p.getX(i)) : p.getX(i), y = seg >= 3 ? f(p.getY(i)) : p.getY(i), z = seg >= 3 ? f(p.getZ(i)) : p.getZ(i);
    const cx = Math.max(-inner, Math.min(inner, x)), cy = Math.max(-inner, Math.min(inner, y)), cz = Math.max(-inner, Math.min(inner, z));
    _v.set(x - cx, y - cy, z - cz);
    if (_v.lengthSq() < 1e-9) _v.set(n.getX(i), n.getY(i), n.getZ(i));
    _v.normalize();
    p.setXYZ(i, cx + _v.x * r, cy + _v.y * r, cz + _v.z * r);
    n.setXYZ(i, _v.x, _v.y, _v.z);
  }
  return g;
}

export class Kit {
  constructor() {
    this.pos = []; this.nor = []; this.col = []; this.ext = []; this.uv = []; this.idx = [];
    this.n = 0;
    this.stack = [new THREE.Matrix4()];
    this.sway = 0; this.glow = 0; this.ao = null;
  }
  get m() { return this.stack[this.stack.length - 1]; }
  push(x = 0, y = 0, z = 0, ry = 0, s = 1, rx = 0, rz = 0) {
    const l = new THREE.Matrix4().compose(_p.set(x, y, z), _q.setFromEuler(_e.set(rx, ry, rz, 'YXZ')), typeof s === 'number' ? _s.set(s, s, s) : _s.set(...s));
    this.stack.push(this.m.clone().multiply(l));
    return this;
  }
  pop() { this.stack.pop(); return this; }

  // color: hex, [r,g,b] or fn(x,y,z,nx,ny,nz) in local primitive space.
  add(g, color, x, y, z, sx = 1, sy = sx, sz = sx, rx = 0, ry = 0, rz = 0, o) {
    _m.compose(_p.set(x, y, z), _q.setFromEuler(_e.set(rx, ry, rz, 'YXZ')), _s.set(sx, sy, sz));
    _m.premultiply(this.m);
    _n.getNormalMatrix(_m);
    const fn = typeof color === 'function' ? color : null, c = fn ? null : rgb(color);
    const e = _m.elements, ne = _n.elements;
    const sway = o?.sway ?? this.sway, glow = o?.glow ?? this.glow, warp = o?.warp, soft = o?.soft;
    const flip = _m.determinant() < 0;
    for (let i = 0; i < g.n; i++) {
      let px = g.pos[i * 3], py = g.pos[i * 3 + 1], pz = g.pos[i * 3 + 2];
      let nx = g.nor[i * 3], ny = g.nor[i * 3 + 1], nz = g.nor[i * 3 + 2];
      if (warp) { const w = warp(px, py, pz); px = w[0]; py = w[1]; pz = w[2]; }
      const wx = e[0] * px + e[4] * py + e[8] * pz + e[12], wy = e[1] * px + e[5] * py + e[9] * pz + e[13], wz = e[2] * px + e[6] * py + e[10] * pz + e[14];
      let ax = ne[0] * nx + ne[3] * ny + ne[6] * nz, ay = ne[1] * nx + ne[4] * ny + ne[7] * nz, az = ne[2] * nx + ne[5] * ny + ne[8] * nz;
      if (soft) { // bend normals toward a shared canopy centre
        const dx = wx - soft[0], dy = wy - soft[1], dz = wz - soft[2], dl = Math.hypot(dx, dy, dz) || 1, al = Math.hypot(ax, ay, az) || 1, k = soft[3] ?? 0.6;
        ax = ax / al * (1 - k) + dx / dl * k; ay = ay / al * (1 - k) + dy / dl * k; az = az / al * (1 - k) + dz / dl * k;
      }
      let l = Math.hypot(ax, ay, az);
      if (!(l > 1e-4)) { ax = 0; ay = 1; az = 0; l = 1; } // opposed normals can cancel out
      ax /= l; ay /= l; az /= l;
      this.pos.push(wx, wy, wz); this.nor.push(ax, ay, az);
      const cc = fn ? fn(px, py, pz, ax, ay, az, wx, wy, wz) : c;
      let k = 1;
      if (this.ao) k = this.ao(wx, wy, wz);
      this.col.push(cc[0] * k, cc[1] * k, cc[2] * k);
      this.ext.push(typeof sway === 'function' ? sway(wx, wy, wz) : sway, glow);
      if (g.uv) this.uv.push(g.uv[i * 2], g.uv[i * 2 + 1]); else this.uv.push(0, 0);
    }
    const cnt = g.idx ? g.idx.length : g.n;
    for (let i = 0; i < cnt; i += 3) {
      const a = g.idx ? g.idx[i] : i, b = g.idx ? g.idx[i + 1] : i + 1, d = g.idx ? g.idx[i + 2] : i + 2;
      if (flip) this.idx.push(this.n + a, this.n + d, this.n + b); else this.idx.push(this.n + a, this.n + b, this.n + d);
    }
    this.n += g.n;
    return this;
  }
  box(c, x, y, z, w, h, d, ry = 0, rx = 0, rz = 0) { return this.add(P.box(), c, x, y, z, w, h, d, rx, ry, rz); }
  // Box sitting on y.
  blk(c, x, y, z, w, h, d, ry = 0) { return this.add(P.box(), c, x, y + h / 2, z, w, h, d, 0, ry, 0); }
  cyl(c, x, y, z, r, h, seg = 10, top = 1) { return this.add(P.cyl(seg, top), c, x, y + h / 2, z, r, h, r); }
  ball(c, x, y, z, rx, ry = rx, rz = rx, w = 10, h = 7) { return this.add(P.sph(w, h), c, x, y, z, rx, ry, rz); }
  // Cylinder between two points.
  rod(c, a, b, r0, r1 = r0, seg = 6) {
    const d = V3(b[0] - a[0], b[1] - a[1], b[2] - a[2]), len = d.length();
    const q = new THREE.Quaternion().setFromUnitVectors(V3(0, 1, 0), d.normalize());
    const top = Math.round((r1 / r0) * 10) / 10;
    const l = new THREE.Matrix4().compose(V3((a[0] + b[0]) / 2, (a[1] + b[1]) / 2, (a[2] + b[2]) / 2), q, V3(1, 1, 1));
    this.stack.push(this.m.clone().multiply(l));
    this.add(P.cyl(seg, top, true), c, 0, 0, 0, r0, len, r0);
    this.stack.pop();
    return this;
  }
  // Raw quad with explicit corners (counter-clockwise) and uv rect.
  quad(c, a, b, d, e, uv = [0, 0, 1, 1], nrm, sway = this.sway) {
    const cc = rgb(c);
    let n = nrm;
    if (!n) { const u = V3(b[0] - a[0], b[1] - a[1], b[2] - a[2]), v = V3(e[0] - a[0], e[1] - a[1], e[2] - a[2]); n = u.cross(v).normalize().toArray(); }
    const uvs = [[uv[0], uv[1]], [uv[2], uv[1]], [uv[2], uv[3]], [uv[0], uv[3]]];
    [a, b, d, e].forEach((p, i) => {
      _v.set(p[0], p[1], p[2]).applyMatrix4(this.m);
      this.pos.push(_v.x, _v.y, _v.z);
      const nn = Array.isArray(n[0]) ? n[i] : n;
      _p.set(nn[0], nn[1], nn[2]).transformDirection(this.m);
      this.nor.push(_p.x, _p.y, _p.z);
      const k = Array.isArray(cc[0]) ? cc[i] : cc;
      this.col.push(k[0], k[1], k[2]);
      this.ext.push(Array.isArray(sway) ? sway[i] : sway, this.glow);
      this.uv.push(uvs[i][0], uvs[i][1]);
    });
    this.idx.push(this.n, this.n + 1, this.n + 2, this.n, this.n + 2, this.n + 3);
    this.n += 4;
    return this;
  }
  geometry() {
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(this.pos, 3));
    g.setAttribute('normal', new THREE.Float32BufferAttribute(this.nor, 3));
    g.setAttribute('color', new THREE.Float32BufferAttribute(this.col, 3));
    g.setAttribute('ext', new THREE.Float32BufferAttribute(this.ext, 2));
    g.setAttribute('uv', new THREE.Float32BufferAttribute(this.uv, 2));
    g.setIndex(this.n > 65535 ? new THREE.Uint32BufferAttribute(this.idx, 1) : new THREE.Uint16BufferAttribute(this.idx, 1));
    g.computeBoundingSphere(); g.computeBoundingBox();
    return g;
  }
  mesh(mat, cast = true, receive = true) {
    const m = new THREE.Mesh(this.geometry(), mat);
    m.castShadow = cast; m.receiveShadow = receive; m.matrixAutoUpdate = false;
    return m;
  }
}
