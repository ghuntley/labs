// Architecture kit shared by the friday and morning acts.
// Geometry is collected per material and merged, so a whole set costs a few dozen draw calls.
// UVs are in metres. Local frames: +Z is the front of a piece, y is up, `y` arguments are the base.
import * as THREE from '../../../../vendor/three.js';
import { random, hash } from '../../../core/math.js';
import { grime } from './mats.js';
import { Atlas } from './art.js';
import { adopt } from './green.js';
import { standIns, gather } from './extras.js';
import { relight } from './light.js';
import { loadPack, trimPacks, packMat, BAKED } from './pack.js';

const TAU = Math.PI * 2;
const _m = new THREE.Matrix4(), _q = new THREE.Quaternion(), _e = new THREE.Euler(), _v = new THREE.Vector3(), _s = new THREE.Vector3(), _n = new THREE.Matrix3(), _c = new THREE.Color();
const UP = new THREE.Vector3(0, 1, 0);

// ---------------------------------------------------------------- primitives as plain arrays
const prims = new Map();
const memo = (k, f) => { let g = prims.get(k); if (!g) { g = f(); prims.set(k, g); } return g; };
class G {
  constructor() { this.p = []; this.n = []; this.uv = []; this.i = []; }
  v(x, y, z, nx, ny, nz, u, w) { this.p.push(x, y, z); this.n.push(nx, ny, nz); this.uv.push(u, w); return this.p.length / 3 - 1; }
  quad(a, b, c, d) { this.i.push(a, b, c, a, c, d); }
  done() { return { p: new Float32Array(this.p), n: new Float32Array(this.n), uv: new Float32Array(this.uv), i: new Uint32Array(this.i) }; }
}
export function fromThree(geo, metre = false) {
  const P = geo.attributes.position, N = geo.attributes.normal, U = geo.attributes.uv, c = P.count;
  const p = new Float32Array(c * 3), n = new Float32Array(c * 3), uv = new Float32Array(c * 2);
  for (let i = 0; i < c; i++) {
    p[i * 3] = P.getX(i); p[i * 3 + 1] = P.getY(i); p[i * 3 + 2] = P.getZ(i);
    if (N) { n[i * 3] = N.getX(i); n[i * 3 + 1] = N.getY(i); n[i * 3 + 2] = N.getZ(i); }
    if (U && !metre) { uv[i * 2] = U.getX(i); uv[i * 2 + 1] = U.getY(i); }
    else boxUV(p, n, uv, i);
  }
  const idx = geo.index ? Uint32Array.from(geo.index.array) : Uint32Array.from({ length: c }, (_, i) => i);
  const C = geo.attributes.color; let col;
  if (C) { col = new Float32Array(c * 3); for (let i = 0; i < c; i++) { col[i * 3] = C.getX(i); col[i * 3 + 1] = C.getY(i); col[i * 3 + 2] = C.getZ(i); } }
  return { p, n, uv, i: idx, c: col };
}
function boxUV(p, n, uv, i) {
  const ax = Math.abs(n[i * 3]), ay = Math.abs(n[i * 3 + 1]), az = Math.abs(n[i * 3 + 2]), x = p[i * 3], y = p[i * 3 + 1], z = p[i * 3 + 2];
  if (ay >= ax && ay >= az) { uv[i * 2] = x; uv[i * 2 + 1] = -z; } else if (ax >= az) { uv[i * 2] = -z * Math.sign(n[i * 3]); uv[i * 2 + 1] = y; } else { uv[i * 2] = x * Math.sign(n[i * 3 + 2] || 1); uv[i * 2 + 1] = y; }
}

// Box centred on x,z with its base at y=0. b = bevel.
function boxG(w, h, d, b = 0, seg = 1, skip = '') {
  const g = new G(), hx = w / 2, hy = h / 2, hz = d / 2; b = Math.min(b, hx * 0.9, hy * 0.9, hz * 0.9);
  const H = [hx, hy, hz];
  // faces: axis, sign, u axis, v axis
  const F = [[0, 1, 2, -1, 1, 'e'], [0, -1, 2, 1, 1, 'w'], [1, 1, 0, 1, 2, 't'], [1, -1, 0, 1, 2, 'b'], [2, 1, 0, 1, 1, 's'], [2, -1, 0, -1, 1, 'n']];
  for (const [a, s, ua, us, va, tag] of F) {
    if (skip.includes(tag)) continue;
    const vs = a === 1 ? -s : 1, o = g.p.length / 3;
    for (const [cu, cv] of [[-1, -1], [1, -1], [1, 1], [-1, 1]]) {
      const P = [0, 0, 0], N = [0, 0, 0]; P[a] = s * H[a]; P[ua] = cu * us * (H[ua] - b); P[va] = cv * vs * (H[va] - b); N[a] = s;
      g.v(P[0], P[1] + hy, P[2], N[0], N[1], N[2], cu * (H[ua] - b) + H[ua], cv * (H[va] - b) + H[va]);
    }
    g.quad(o, o + 1, o + 2, o + 3);
  }
  if (b > 0) {
    const I = [hx - b, hy - b, hz - b];
    const put = (sx, sy, sz, nx, ny, nz) => { const x = sx * I[0] + nx * b, y = sy * I[1] + ny * b + hy, z = sz * I[2] + nz * b; return g.v(x, y, z, nx, ny, nz, x + z, y + z * 0.5); };
    // 12 edges
    for (let a = 0; a < 3; a++) for (const s1 of [-1, 1]) for (const s2 of [-1, 1]) {
      const a1 = (a + 1) % 3, a2 = (a + 2) % 3, o = g.p.length / 3;
      for (let k = 0; k <= seg; k++) {
        const t = k / seg * Math.PI / 2, N = [0, 0, 0]; N[a1] = Math.cos(t) * s1; N[a2] = Math.sin(t) * s2;
        for (const e of [-1, 1]) { const S = [0, 0, 0]; S[a] = e; S[a1] = s1; S[a2] = s2; put(S[0], S[1], S[2], N[0], N[1], N[2]); }
      }
      for (let k = 0; k < seg; k++) { const q = o + k * 2; if (s1 * s2 > 0) g.quad(q, q + 2, q + 3, q + 1); else g.quad(q, q + 1, q + 3, q + 2); }
    }
    for (const sx of [-1, 1]) for (const sy of [-1, 1]) for (const sz of [-1, 1]) {
      const flip = sx * sy * sz < 0, rows = [];
      for (let i = 0; i <= seg; i++) {
        const r = []; const ph = i / seg * Math.PI / 2;
        for (let j = 0; j <= seg - i; j++) {
          const th = seg - i ? j / (seg - i) * Math.PI / 2 : 0;
          r.push(put(sx, sy, sz, sx * Math.cos(ph) * Math.cos(th), sy * Math.sin(ph), sz * Math.cos(ph) * Math.sin(th)));
        }
        rows.push(r);
      }
      const tri = (a, b2, c) => (flip ? g.i.push(a, b2, c) : g.i.push(a, c, b2));
      for (let i = 0; i < seg; i++) for (let j = 0; j < seg - i; j++) { tri(rows[i][j], rows[i][j + 1], rows[i + 1][j]); if (j < seg - i - 1) tri(rows[i][j + 1], rows[i + 1][j + 1], rows[i + 1][j]); }
    }
  }
  return g.done();
}

// Revolve a profile [[r, y], ...] listed bottom to top on the outside.
function latheG(prof, seg = 16, a0 = 0, a1 = TAU, crease = 0.6) {
  const g = new G(), n = prof.length, fn = [];
  for (let i = 0; i < n - 1; i++) { const dr = prof[i + 1][0] - prof[i][0], dy = prof[i + 1][1] - prof[i][1], l = Math.hypot(dr, dy) || 1; fn.push([dy / l, -dr / l]); }
  let len = 0; const R = Math.max(...prof.map(p => p[0]), 0.01);
  const avg = (a, b) => { if (!b) return a; if (a[0] * b[0] + a[1] * b[1] < crease) return a; const x = a[0] + b[0], y = a[1] + b[1], l = Math.hypot(x, y) || 1; return [x / l, y / l]; };
  for (let i = 0; i < n - 1; i++) {
    const A = prof[i], B = prof[i + 1], l = Math.hypot(B[0] - A[0], B[1] - A[1]); if (l < 1e-6) continue;
    const na = avg(fn[i], fn[i - 1]), nb = avg(fn[i], fn[i + 1]), o = g.p.length / 3;
    for (let k = 0; k <= seg; k++) {
      const t = a0 + (a1 - a0) * k / seg, s = Math.sin(t), c = Math.cos(t), u = t * R;
      g.v(s * A[0], A[1], c * A[0], s * na[0], na[1], c * na[0], u, len);
      g.v(s * B[0], B[1], c * B[0], s * nb[0], nb[1], c * nb[0], u, len + l);
    }
    for (let k = 0; k < seg; k++) { const q = o + k * 2; g.quad(q, q + 2, q + 3, q + 1); }
    len += l;
  }
  return g.done();
}
function sphereG(r, ws = 12, hs = 8, sy = 1) { const prof = []; for (let i = 0; i <= hs; i++) { const t = -Math.PI / 2 + Math.PI * i / hs; prof.push([Math.max(0, Math.cos(t) * r), Math.sin(t) * r * sy]); } return latheG(prof, ws, 0, TAU, -1); }

// Extrude a 2D outline (x, y) along +Z from 0 to depth.
function extrudeG(pts, depth, holes = [], caps = true) {
  const g = new G();
  let P = pts.map(p => new THREE.Vector2(p[0], p[1])); if (THREE.ShapeUtils.isClockWise(P)) P.reverse();
  const Hs = holes.map(h => { const q = h.map(p => new THREE.Vector2(p[0], p[1])); if (!THREE.ShapeUtils.isClockWise(q)) q.reverse(); return q; });
  if (caps) {
    const tris = THREE.ShapeUtils.triangulateShape(P, Hs), all = P.concat(...Hs);
    for (const [z, s] of [[depth, 1], [0, -1]]) {
      const o = g.p.length / 3; for (const p of all) g.v(p.x, p.y, z, 0, 0, s, p.x * s, p.y);
      for (const [a, b, c] of tris) s > 0 ? g.i.push(o + a, o + b, o + c) : g.i.push(o + a, o + c, o + b);
    }
  }
  for (const ring of [P, ...Hs]) {
    let len = 0; const n = ring.length, nrm = [];
    for (let i = 0; i < n; i++) { const a = ring[i], b = ring[(i + 1) % n], dx = b.x - a.x, dy = b.y - a.y, l = Math.hypot(dx, dy) || 1; nrm.push([dy / l, -dx / l, l]); }
    const sm = (a, b) => { if (a[0] * b[0] + a[1] * b[1] < 0.8) return a; const x = a[0] + b[0], y = a[1] + b[1], l = Math.hypot(x, y) || 1; return [x / l, y / l]; };
    for (let i = 0; i < n; i++) {
      const a = ring[i], b = ring[(i + 1) % n], N = nrm[i], na = sm(N, nrm[(i + n - 1) % n]), nb = sm(N, nrm[(i + 1) % n]);
      const o = g.v(a.x, a.y, 0, na[0], na[1], 0, len, 0); g.v(b.x, b.y, 0, nb[0], nb[1], 0, len + N[2], 0); g.v(b.x, b.y, depth, nb[0], nb[1], 0, len + N[2], depth); g.v(a.x, a.y, depth, na[0], na[1], 0, len, depth);
      g.quad(o, o + 1, o + 2, o + 3); len += N[2];
    }
  }
  return g.done();
}
// A tube through points.
function tubeG(pts, r, seg = 6, closed = false, r1 = r) {
  const g = new G(), n = pts.length, V = pts.map(p => new THREE.Vector3(...p));
  let side = null, len = 0;
  for (let i = 0; i < n; i++) {
    const a = V[Math.max(0, i - 1)], b = V[Math.min(n - 1, i + 1)], t = b.clone().sub(a).normalize();
    if (!side) side = Math.abs(t.y) > 0.9 ? new THREE.Vector3(1, 0, 0) : new THREE.Vector3(0, 1, 0);
    side.addScaledVector(t, -side.dot(t)).normalize(); const bi = new THREE.Vector3().crossVectors(t, side);
    if (i) len += V[i].distanceTo(V[i - 1]);
    const rr = r + (r1 - r) * (i / (n - 1));
    for (let k = 0; k <= seg; k++) { const th = k / seg * TAU, c = Math.cos(th), s = Math.sin(th), nx = side.x * c + bi.x * s, ny = side.y * c + bi.y * s, nz = side.z * c + bi.z * s; g.v(V[i].x + nx * rr, V[i].y + ny * rr, V[i].z + nz * rr, nx, ny, nz, th * r, len); }
    if (i) for (let k = 0; k < seg; k++) { const q = (i - 1) * (seg + 1) + k; g.quad(q, q + 1, q + seg + 2, q + seg + 1); }
  }
  return g.done();
}
// A grid surface from fn(u, v) -> [x, y, z].
function gridG(nu, nv, fn, su = 1, sv = 1, uvf) {
  const g = new G();
  for (let j = 0; j <= nv; j++) for (let i = 0; i <= nu; i++) { const u = i / nu, v = j / nv, p = fn(u, v), t = uvf ? uvf(u, v, p) : [u * su, v * sv]; g.v(p[0], p[1], p[2], 0, 0, 0, t[0], t[1]); }
  for (let j = 0; j < nv; j++) for (let i = 0; i < nu; i++) { const a = j * (nu + 1) + i; g.quad(a, a + 1, a + nu + 2, a + nu + 1); }
  const o = g.done(); smooth(o); return o;
}
function smooth(o) {
  const { p, n, i } = o; n.fill(0);
  for (let k = 0; k < i.length; k += 3) {
    const a = i[k] * 3, b = i[k + 1] * 3, c = i[k + 2] * 3, ux = p[b] - p[a], uy = p[b + 1] - p[a + 1], uz = p[b + 2] - p[a + 2], vx = p[c] - p[a], vy = p[c + 1] - p[a + 1], vz = p[c + 2] - p[a + 2];
    const x = uy * vz - uz * vy, y = uz * vx - ux * vz, z = ux * vy - uy * vx;
    for (const q of [a, b, c]) { n[q] += x; n[q + 1] += y; n[q + 2] += z; }
  }
  for (let k = 0; k < n.length; k += 3) { const l = Math.hypot(n[k], n[k + 1], n[k + 2]) || 1; n[k] /= l; n[k + 1] /= l; n[k + 2] /= l; }
  return o;
}
export const geo = { boxG, latheG, sphereG, extrudeG, tubeG, gridG, G, smooth, memo };

// ---------------------------------------------------------------- Blender-made pieces
const kits = new Map();
export async function loadKit(assets, path) {
  if (kits.has(path)) return kits.get(path);
  const out = {}; kits.set(path, out);
  try {
    const gl = await assets.gltf(path); gl.scene.updateMatrixWorld(true);
    for (const node of gl.scene.children) {
      const parts = [], inv = new THREE.Matrix4().copy(node.matrixWorld).invert();
      // keep the node's own rotation/scale (quantisation), drop its placement
      const base = new THREE.Matrix4().compose(new THREE.Vector3(), node.quaternion, node.scale);
      node.traverse(m => {
        if (!m.isMesh) return;
        const g = fromThree(m.geometry), M = new THREE.Matrix4().multiplyMatrices(base, inv.clone().multiply(m.matrixWorld));
        xform(g, M);
        parts.push({ g, slot: (m.material.name || 'a').replace(/\.\d+$/, ''), color: '#' + m.material.color.getHexString() });
      });
      out[node.name] = parts;
    }
  } catch (e) { console.warn('kit', path, e.message); }
  return out;
}
function xform(g, M) {
  const e = M.elements, N = new THREE.Matrix3().getNormalMatrix(M).elements, { p, n } = g;
  for (let i = 0; i < p.length; i += 3) {
    const x = p[i], y = p[i + 1], z = p[i + 2];
    p[i] = e[0] * x + e[4] * y + e[8] * z + e[12]; p[i + 1] = e[1] * x + e[5] * y + e[9] * z + e[13]; p[i + 2] = e[2] * x + e[6] * y + e[10] * z + e[14];
    const a = n[i], b = n[i + 1], c = n[i + 2], X = N[0] * a + N[3] * b + N[6] * c, Y = N[1] * a + N[4] * b + N[7] * c, Z = N[2] * a + N[5] * b + N[8] * c, l = Math.hypot(X, Y, Z) || 1;
    n[i] = X / l; n[i + 1] = Y / l; n[i + 2] = Z / l;
  }
}

// ---------------------------------------------------------------- batches
class Bucket {
  constructor(mat, vc) { this.mat = mat; this.vc = vc; this.cs = vc === 4 ? 4 : 3; this.cap = 1024; this.nv = 0; this.ni = 0; this.alloc(); this.idx = new Uint32Array(3072); }
  alloc() {
    const grow = (A, k) => { const B = new Float32Array(this.cap * k); if (A) B.set(A); return B; };
    this.p = grow(this.p, 3); this.n = grow(this.n, 3); this.uv = grow(this.uv, 2); if (this.vc) this.c = grow(this.c, this.cs);
  }
  add(g, M, col, uvs, uvr, uo = 0) {
    const cnt = g.p.length / 3; if (!cnt) return;
    if (this.nv + cnt > this.cap) { while (this.nv + cnt > this.cap) this.cap *= 2; this.alloc(); }
    if (this.ni + g.i.length > this.idx.length) { const B = new Uint32Array(Math.max(this.idx.length * 2, this.ni + g.i.length)); B.set(this.idx); this.idx = B; }
    const e = M.elements, N = _n.getNormalMatrix(M).elements, { p, n, uv } = g, P = this.p, Q = this.n, U = this.uv;
    for (let i = 0, j = this.nv; i < cnt; i++, j++) {
      const x = p[i * 3], y = p[i * 3 + 1], z = p[i * 3 + 2], o = j * 3;
      P[o] = e[0] * x + e[4] * y + e[8] * z + e[12]; P[o + 1] = e[1] * x + e[5] * y + e[9] * z + e[13]; P[o + 2] = e[2] * x + e[6] * y + e[10] * z + e[14];
      const a = n[i * 3], b = n[i * 3 + 1], c = n[i * 3 + 2], X = N[0] * a + N[3] * b + N[6] * c, Y = N[1] * a + N[4] * b + N[7] * c, Z = N[2] * a + N[5] * b + N[8] * c, l = Math.sqrt(X * X + Y * Y + Z * Z) || 1;
      Q[o] = X / l; Q[o + 1] = Y / l; Q[o + 2] = Z / l;
      if (uvr) { U[j * 2] = uvr[0] + uv[i * 2] * (uvr[2] - uvr[0]); U[j * 2 + 1] = uvr[1] + uv[i * 2 + 1] * (uvr[3] - uvr[1]); }
      else { U[j * 2] = uv[i * 2] * uvs + uo; U[j * 2 + 1] = uv[i * 2 + 1] * uvs; }
      if (this.cs === 4) { const o4 = j * 4; this.c[o4] = col[0]; this.c[o4 + 1] = col[1]; this.c[o4 + 2] = col[2]; this.c[o4 + 3] = col[3]; }
      else if (this.vc) { const C = g.c; if (C) { this.c[o] = C[i * 3] * col[0]; this.c[o + 1] = C[i * 3 + 1] * col[1]; this.c[o + 2] = C[i * 3 + 2] * col[2]; } else { this.c[o] = col[0]; this.c[o + 1] = col[1]; this.c[o + 2] = col[2]; } }
    }
    const flip = M.determinant() < 0, I = g.i, o = this.nv;
    for (let k = 0; k < I.length; k += 3) { this.idx[this.ni++] = I[k] + o; this.idx[this.ni++] = I[k + (flip ? 2 : 1)] + o; this.idx[this.ni++] = I[k + (flip ? 1 : 2)] + o; }
    this.nv += cnt;
  }
  geometry() {
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.BufferAttribute(this.p.slice(0, this.nv * 3), 3));
    g.setAttribute('normal', new THREE.BufferAttribute(this.n.slice(0, this.nv * 3), 3));
    g.setAttribute('uv', new THREE.BufferAttribute(this.uv.slice(0, this.nv * 2), 2));
    if (this.vc) g.setAttribute('color', new THREE.BufferAttribute(this.c.slice(0, this.nv * this.cs), this.cs));
    g.setIndex(new THREE.BufferAttribute(this.nv < 65536 ? Uint16Array.from(this.idx.subarray(0, this.ni)) : this.idx.slice(0, this.ni), 1));
    g.userData.metres = true; g.computeBoundingSphere(); g.computeBoundingBox(); return g;
  }
}

// Vertex-coloured families for small things and anything that comes in many colours.
const shared = new Map();
const FAM = { matte: [0.9, 0, { kind: 'plain', wear: 0.5, dirt: 0.4 }], satin: [0.55, 0, { kind: 'plastic', wear: 0.5, dirt: 0.4 }], gloss: [0.25, 0, { kind: 'polish', wear: 0.3, dirt: 0.3 }],
  metal: [0.35, 1, { kind: 'metal', wear: 0.5, dirt: 0.4 }], leaf: [0.7, 0, { kind: 'foliage', scatter: 0.6, wear: 0, dirt: 0.2 }, 2], cloth: [0.92, 0, { kind: 'curtain', scatter: 0.4, wear: 0, dirt: 0.3 }, 2], far: [0.9, 0, { kind: 'none' }] };
function family(R, kind) {
  const key = kind + R.q.detail; if (shared.has(key)) return shared.get(key);
  let m;
  if (kind === 'glow' || kind === 'glowfar') m = new THREE.MeshBasicMaterial({ vertexColors: true, fog: kind === 'glow' });
  else {
    const [rough, metal, t, two] = FAM[kind] || FAM.satin;
    m = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: rough, metalness: metal, side: two ? THREE.DoubleSide : THREE.FrontSide });
    if (R.q.detail > 0 && kind !== 'far') m.roughnessMap = grime();
    m.userData.avg = new THREE.Color(0.3, 0.28, 0.26);
    R.treat(m, t);
  }
  m.name = 'arch_' + kind; m.userData.shared = true; m.userData.vc = true;
  shared.set(key, m); return m;
}

// ---------------------------------------------------------------- the builder
export class Kit {
  constructor(ctx, o = {}) {
    Object.assign(this, { ctx, R: ctx.R, V: ctx.V, root: ctx.root, def: ctx.def || {}, q: ctx.q || ctx.R.q, variant: ctx.variant || '' });
    this.THREE = THREE; this.d = this.q.detail ?? 2; this.lite = this.d === 0; this.lo = this.d <= 1;
    this.rand = random(o.seed || hash(this.def.id || 'kit'));
    this.real = !!this.R.setEnv; this.windows = []; this.ceilShadow = true;
    this.buckets = new Map(); this.M = new THREE.Matrix4(); this.stack = []; this.layer = '';
    this.layers = {}; this.owned = []; this.ticks = []; this.cues = {}; this.things = {}; this.lights = []; this.mats = new Map();
    this.pieces = o.pieces || {}; this.time = 0; this.chunk = 0; this.reach = 0; this.culled = []; this.inst = new Map(); this.extra = [];
    this.look = ctx.g?.lookId || this.def.look || 'neutral'; if (/^(flashback|cctv|snapshot)$/.test(this.look)) this.look = this.def.look || 'neutral';
    this.night = /night|casino/.test(this.look); this.dusk = /dusk/.test(this.look);
  }
  // ---- materials. A material handle is { mat, col, uvs }.
  m(id, color, o) {
    if (color && typeof color === 'object') { o = color; color = o.color; }
    const p = { ...(o || {}) }; if (color !== undefined && color !== null) p.color = color;
    const key = id + JSON.stringify(p); let h = this.mats.get(key);
    if (!h) { h = { mat: this.R.surface(id, p), uvs: 1, key, src: [id, p] }; this.mats.set(key, h); }
    return h;
  }
  // Vertex-coloured paint. kind: matte satin gloss metal leaf cloth
  c(color, kind = 'satin') { _c.set(color); return { mat: family(this.R, kind), col: [_c.r, _c.g, _c.b], uvs: 1, key: kind }; }
  glow(color, k = 2, far = false) { _c.set(color); return { mat: family(this.R, far ? 'glowfar' : 'glow'), col: [_c.r * k, _c.g * k, _c.b * k], uvs: 1, key: far ? 'glowfar' : 'glow' }; }
  glass(color = '#c8d8dc', opacity = 0.12) { return this.m('glass', { color, opacity }); }
  // A custom material of this place.
  custom(key, make, o = {}) {
    let h = this.mats.get('!' + key); if (h) return h;
    let mat = make(THREE); mat.name = key;
    if (o.treat) mat = this.R.treat(mat, o.treat) || mat;
    this.owned.push(mat); h = { mat, uvs: o.uvs || 1, key: '!' + key, col: o.vc ? [1, 1, 1] : undefined, noShadow: o.noShadow }; this.mats.set('!' + key, h); return h;
  }
  // A library surface tinted per vertex, so many colours of one surface share a draw call.
  mt(id, color, o = {}) {
    const key = id + '#vc' + JSON.stringify(o); let h = this.mats.get(key);
    if (!h) { h = { mat: this.R.surface(id, { color: '#ffffff', ...o, vertexColors: true }), uvs: 1, key }; this.mats.set(key, h); }
    return this.tint(h, color);
  }
  tint(h, color, k = 1) { _c.set(color); return { ...h, col: [_c.r * k, _c.g * k, _c.b * k] }; }
  get atlas() { return (this._atlas ||= new Atlas(this)); }

  // ---- frames
  push(x = 0, y = 0, z = 0, ry = 0, s = 1, rx = 0, rz = 0) {
    this.stack.push(this.M.clone());
    _q.setFromEuler(_e.set(rx, ry, rz, 'YXZ')); if (Array.isArray(s)) _s.set(s[0], s[1], s[2]); else _s.setScalar(s);
    this.M.multiply(_m.compose(_v.set(x, y, z), _q, _s)); return this;
  }
  pop() { this.M = this.stack.pop(); return this; }
  at(x, y, z, ry, fn, s = 1, rx = 0, rz = 0) { this.push(x, y, z, ry, s, rx, rz); fn(this); this.pop(); return this; }
  world(x, y, z) { return _v.set(x, y, z).applyMatrix4(this.M).toArray(); }
  // Collect following geometry into a named group (for toggling or moving).
  in(layer, fn) { const was = this.layer; this.layer = layer; fn(this); this.layer = was; return this; }

  put(h, g, x = 0, y = 0, z = 0, ry = 0, s, rx = 0, rz = 0, uvr) {
    if (!h || !g) return this;
    let M = this.M;
    if (x || y || z || ry || s !== undefined || rx || rz) {
      _q.setFromEuler(_e.set(rx, ry, rz, 'YXZ')); if (s === undefined) _s.set(1, 1, 1); else if (Array.isArray(s)) _s.set(s[0], s[1], s[2]); else _s.setScalar(s);
      M = _m.compose(_v.set(x, y, z), _q, _s).premultiply(this.M);
    }
    let key = this.layer + '|' + h.key;
    let ch = null; if (this.chunk) { const e = M.elements; ch = Math.floor((e[14] + e[2] * g.p[0] + e[6] * g.p[1] + e[10] * g.p[2]) / this.chunk); key += '|' + ch; }
    let b = this.buckets.get(key); if (!b) { b = new Bucket(h.mat, h.col ? h.col.length : 0); b.layer = this.layer; b.h = h; b.ch = ch; this.buckets.set(key, b); }
    b.add(g, M, h.col, h.uvs, uvr, h.uo); return this;
  }

  // ---- shapes
  seg(n) { return this.lite ? Math.max(4, n >> 1) : this.lo ? Math.max(5, Math.round(n * 0.7)) : n; }
  // Box with base at y. o: number (bevel) or { b, ry, rx, rz, seg, skip }
  box(h, w, ht, d, x = 0, y = 0, z = 0, o) {
    if (typeof o === 'number') o = { b: o }; o ||= {};
    let b = o.b ?? Math.min(0.012, Math.min(w, ht, d) * 0.15);
    if (this.lite || (this.lo && b < 0.02) || Math.min(w, ht, d) < 0.015) b = 0;
    const seg = o.seg ? (this.lo ? 1 : o.seg) : 1, r = v => Math.round(v * 1000) / 1000;
    const g = memo(`b${r(w)},${r(ht)},${r(d)},${r(b)},${seg},${o.skip || ''}`, () => boxG(w, ht, d, b, seg, o.skip || ''));
    return this.put(h, g, x, y, z, o.ry || 0, undefined, o.rx || 0, o.rz || 0);
  }
  // Box from corner to corner.
  span(h, x0, y0, z0, x1, y1, z1, o) { return this.box(h, Math.abs(x1 - x0), Math.abs(y1 - y0), Math.abs(z1 - z0), (x0 + x1) / 2, Math.min(y0, y1), (z0 + z1) / 2, o); }
  soft(h, w, ht, d, x, y, z, r = 0.06, o = {}) { return this.box(h, w, ht, d, x, y, z, { b: r, seg: 3, ...o }); }
  cyl(h, r, ht, x = 0, y = 0, z = 0, o = {}) {
    const r2 = o.r2 ?? r, seg = this.seg(o.seg || (r > 1 ? 32 : r > 0.3 ? 20 : r > 0.08 ? 12 : 8));
    const g = memo(`c${r},${r2},${ht},${seg},${o.open ? 1 : 0}`, () => latheG(o.open ? [[r, 0], [r2, ht]] : [[0, 0], [r, 0], [r2, ht], [0, ht]], seg));
    return this.put(h, g, x, y, z, o.ry || 0, undefined, o.rx || 0, o.rz || 0);
  }
  ball(h, r, x, y, z, s, seg = 12) { const n = this.seg(seg); return this.put(h, memo(`s${n}`, () => sphereG(1, n, Math.max(4, n * 0.66 | 0))), x, y, z, 0, s ? [r * s[0], r * s[1], r * s[2]] : r); }
  lathe(h, prof, x = 0, y = 0, z = 0, o = {}) {
    const seg = this.seg(o.seg || 20), make = () => latheG(prof, seg, o.a0 ?? 0, o.a1 ?? TAU, o.crease);
    return this.put(h, o.key ? memo(`l${o.key}${seg}`, make) : make(), x, y, z, o.ry || 0, o.s, o.rx || 0, o.rz || 0);
  }
  torus(h, R, r, x, y, z, o = {}) {
    const seg = this.seg(o.seg || 24), n = this.seg(8);
    const g = memo(`t${R},${r},${seg},${o.arc || 0}`, () => { const prof = []; for (let i = 0; i <= n; i++) { const t = -Math.PI / 2 + TAU * i / n; prof.push([R + Math.cos(t) * r, Math.sin(t) * r]); } return latheG(prof, seg, 0, o.arc || TAU, -1); });
    return this.put(h, g, x, y, z, o.ry || 0, o.s, o.rx || 0, o.rz || 0);
  }
  // Outline in the XY plane extruded along Z, centred on z unless o.front.
  ext(h, pts, depth, x = 0, y = 0, z = 0, o = {}) {
    const g = o.key ? memo('e' + o.key, () => extrudeG(pts, depth, o.holes)) : extrudeG(pts, depth, o.holes);
    this.push(x, y, z, o.ry || 0, o.s ?? 1, o.rx || 0, o.rz || 0); this.put(h, g, 0, 0, o.front ? 0 : -depth / 2); return this.pop();
  }
  // Outline in plan (x, z) extruded upward from y.
  slab(h, pts, ht, y = 0, o = {}) { return this.ext(h, pts.map(p => [p[0], -p[1]]), ht, 0, y, 0, { rx: -Math.PI / 2, front: true, holes: o.holes?.map(q => q.map(p => [p[0], -p[1]])) }); }
  tube(h, pts, r, o = {}) {
    let P = pts; if (o.smooth && pts.length > 2) P = new THREE.CatmullRomCurve3(pts.map(p => new THREE.Vector3(...p))).getPoints(o.smooth).map(v => v.toArray());
    return this.put(h, tubeG(P, r, this.seg(o.seg || 6), false, o.r1 ?? r));
  }
  rod(h, a, b, r, seg = 6) { return this.put(h, tubeG([a, b], r, this.seg(seg))); }
  grid(h, nu, nv, fn, su, sv, uvf) { return this.put(h, gridG(nu, nv, fn, su, sv, uvf)); }
  // Flat quad facing +Z, centred at x, with base y. Metre UVs.
  quad(h, w, ht, x = 0, y = 0, z = 0, ry = 0, rx = 0) {
    const g = new G(); g.v(-w / 2, 0, 0, 0, 0, 1, 0, 0); g.v(w / 2, 0, 0, 0, 0, 1, w, 0); g.v(w / 2, ht, 0, 0, 0, 1, w, ht); g.v(-w / 2, ht, 0, 0, 0, 1, 0, ht); g.quad(0, 1, 2, 3);
    return this.put(h, g.done(), x, y, z, ry, undefined, rx);
  }
  // Horizontal rectangle. down = facing downward (ceiling).
  floor(h, x0, z0, x1, z1, y = 0, down = false) {
    const g = new G(), s = down ? -1 : 1;
    g.v(x0, y, z1, 0, s, 0, x0, -z1); g.v(x1, y, z1, 0, s, 0, x1, -z1); g.v(x1, y, z0, 0, s, 0, x1, -z0); g.v(x0, y, z0, 0, s, 0, x0, -z0);
    down ? g.quad(0, 3, 2, 1) : g.quad(0, 1, 2, 3); return this.put(h, g.done());
  }
  // A picture from the atlas, centred at (x, y, z), facing +Z.
  pic(cell, w, ht, x, y, z, ry = 0, o = {}) {
    if (!cell) return this;
    const g = memo('unit', () => { const g = new G(); g.v(-0.5, -0.5, 0, 0, 0, 1, 0, 0); g.v(0.5, -0.5, 0, 0, 0, 1, 1, 0); g.v(0.5, 0.5, 0, 0, 0, 1, 1, 1); g.v(-0.5, 0.5, 0, 0, 0, 1, 0, 1); g.quad(0, 1, 2, 3); return g.done(); });
    return this.put(o.glow ? this.atlas.lit(o.glow) : this.atlas.mat, g, x, y, z, ry, [w, ht, 1], o.rx || 0, o.rz || 0, cell);
  }
  // Stamp a Blender piece. slots maps material slot names to handles.
  has(name) { return !!(this.pieces[name] || this.swap?.[name]); }
  piece(name, x, y, z, ry = 0, slots = {}, s = 1, rx = 0, rz = 0) {
    if (this.swap?.[name]) { this.push(x, y, z, ry, s, rx, rz); this.swap[name](this, slots); this.pop(); return true; }
    const parts = this.pieces[name]; if (!parts) return false;
    this.push(x, y, z, ry, s, rx, rz);
    if (parts.pack) for (const p of parts) { const h = this.packSlot(p, slots); if (h) this.put(h, p.g); }
    else for (const p of parts) { const h = slots[p.slot] ?? slots['*'] ?? this.slot(p.slot, p.color); if (h) this.put(h, p.g); }
    this.pop(); return true;
  }
  // Material for one part of an authored piece. slots.tint recolours its baked atlas; slots[name] fills a slot.
  packSlot(p, slots) {
    if (BAKED.includes(p.slot)) {
      if (slots[p.slot] !== undefined) return slots[p.slot];
      const h = packMat(this, this.packs[p.pack], p.slot, this.packOpts?.[p.pack]);
      return slots.tint ? this.tint(h, slots.tint, slots.k ?? 1) : slots.k ? this.tint(h, '#ffffff', slots.k) : h;
    }
    const h = slots[p.slot] ?? this.slots2?.[p.slot] ?? slots['*'] ?? this.slot(p.slot);
    return h && p.g.c ? this.shaded(h) : h;
  }
  // The same surface carrying baked occlusion in its vertex colours.
  shaded(h) {
    if (h.col || !h.src || h.mat.transparent) return h;
    const key = h.key + '#ao'; let v = this.mats.get(key);
    if (!v) { v = { mat: this.R.surface(h.src[0], { ...h.src[1], vertexColors: true }), uvs: h.uvs, key, col: [1, 1, 1] }; this.mats.set(key, v); }
    return v;
  }
  // Bounds of an authored piece: { lo, hi, ...extras }.
  info(name) { return this.pieces[name]?.info; }
  // Stand an authored piece on the floor with a contact shadow under it.
  stand(name, x, z, ry = 0, slots = {}, s = 1, ao = 0.5) {
    if (!this.piece(name, x, 0, z, ry, slots, s)) return false;
    const I = this.info(name);
    if (ao && I?.lo && !this.noAO) {
      const [sx, , sz] = Array.isArray(s) ? s : [s, s, s], cx = (I.lo[0] + I.hi[0]) / 2 * sx, cz = (I.lo[2] + I.hi[2]) / 2 * sz, c = Math.cos(ry), n = Math.sin(ry);
      this.ao(x + cx * c + cz * n, z - cx * n + cz * c, (I.hi[0] - I.lo[0]) * sx * 0.9, (I.hi[2] - I.lo[2]) * sz * 0.9, ao, ry);
    }
    return true;
  }
  slot(name, color) {
    const S = this.slots ||= { wood: this.m('wood_dark'), wood2: this.m('wood_light'), metal: this.m('chrome'), gold: this.m('gold'), brass: this.m('brass'), iron: this.m('iron'), steel: this.m('steel'),
      cloth: this.m('upholstery', '#a89c8c'), cloth2: this.m('fabric', '#b5652f'), linen: this.m('linen', '#eeeae2'), leather: this.m('leather'), stone: this.m('marble', '#e6e0d6'), stone2: this.m('limestone'),
      shade: this.night || this.def.indoor ? this.glow('#ffd9a8', this.night ? 1.6 : 0.9) : this.c('#efe6d6', 'matte'), glass: this.glass(), leaf: this.c('#4c6a2a', 'leaf'), leaf2: this.c('#6a7a34', 'leaf'), bark: this.m('palm_bark'),
      white: this.c('#ece8e0', 'gloss'), dark: this.c('#1c1a1a', 'gloss'), ceramic: this.c('#e8e4dc', 'gloss'), terra: this.c('#a85a38', 'matte'), soil: this.c('#3a2a1e', 'matte') };
    return S[name] || this.c(color || '#888888');
  }
  // Instanced repeats for heavy scatter. Collected and built at the end.
  many(key, make, x, y, z, ry = 0, s = 1, color) {
    let I = this.inst.get(key); if (!I) { I = { make, list: [] }; this.inst.set(key, I); }
    I.list.push([x, y, z, ry, s, color]); return this;
  }
  // Record kit calls as loose parts [{ g, h }] for instancing.
  capture(fn) {
    const saved = [this.buckets, this.M, this.stack, this.layer, this.chunk, this.noAO];
    this.buckets = new Map(); this.M = new THREE.Matrix4(); this.stack = []; this.layer = ''; this.chunk = 0; this.noAO = true;
    fn(this); const out = [];
    for (const b of this.buckets.values()) if (b.ni) out.push({ h: b.h, g: { p: b.p.slice(0, b.nv * 3), n: b.n.slice(0, b.nv * 3), uv: b.uv.slice(0, b.nv * 2), i: b.idx.slice(0, b.ni), c: b.vc ? b.c.slice(0, b.nv * 3) : undefined } });
    [this.buckets, this.M, this.stack, this.layer, this.chunk, this.noAO] = saved; return out;
  }
  rep(key, fn, x, y, z, ry = 0, s = 1, color) { return this.many(key, () => this.capture(fn), x, y, z, ry, s, color); }
  // The same, merged into the static batches: fewer draw calls when there are many variants.
  copy(key, fn, x, y, z, ry = 0, s = 1) { const C = this.copies ||= new Map(); if (!C.has(key)) C.set(key, this.capture(fn)); return this.stamp(C.get(key), x, y, z, ry, s); }
  // Place captured parts merged.
  stamp(parts, x, y, z, ry = 0, s = 1) { this.push(x, y, z, ry, s); for (const { g, h } of parts) this.put(h, g); return this.pop(); }

  // ---- architecture
  // A wall face from (x0,z0) to (x1,z1).
  // Runs along local +X with its face toward local +Z. holes: [{ at (centre from start), w, y0, y1 }]
  wall(h, x0, z0, x1, z1, ht, o = {}) {
    const len = Math.hypot(x1 - x0, z1 - z0), ry = Math.atan2(-(z1 - z0), x1 - x0), t = o.t ?? 0.2, y = o.y || 0;
    this.push(x0, y, z0, ry);
    const holes = (o.holes || []).slice().sort((a, b) => a.at - b.at); let a = 0;
    const seg = (s0, s1, y0, y1) => { if (s1 - s0 > 0.005 && y1 - y0 > 0.005) this.box(h, s1 - s0, y1 - y0, t, (s0 + s1) / 2, y0, -t / 2, { b: 0 }); };
    const runs = [];
    for (const H of holes) {
      const s0 = H.at - H.w / 2, s1 = H.at + H.w / 2, y0 = H.y0 || 0, y1 = H.y1 ?? 2.2;
      seg(a, s0, 0, ht); if (s0 - a > 0.01) runs.push([a, s0]);
      seg(s0, s1, 0, y0); seg(s0, s1, y1, ht); a = s1;
      if (o.frame) this.frame(o.frame, H.at, y0, H.w, y1 - y0, { sill: y0 > 0.05, w: o.fw, d: t, ...(o.fo || {}) });
      if (y0 > 0.3) { runs.push([s0, s1, true]); this.windows.push({ pos: this.world(H.at, (y0 + y1) / 2, 0.6), radius: Math.max(3, H.w * 2) }); }
    }
    seg(a, len, 0, ht); if (len - a > 0.01) runs.push([a, len]);
    for (const [s0, s1, low] of runs) {
      const L = s1 - s0, c = (s0 + s1) / 2;
      if (o.base) { const bh = o.bh || 0.14; this.box(o.base, L, bh, 0.025, c, 0, 0.012, 0.006); if (!this.lo) this.box(o.base, L, 0.02, 0.035, c, bh - 0.02, 0.017, 0.006); }
      if (low) continue;
      if (o.wains) { const wh = o.wh || 0.95; this.box(o.wains, L, wh, 0.015, c, 0, 0.007, 0); this.box(o.rail || o.base || o.wains, L, 0.05, 0.04, c, wh, 0.02, 0.012); if (o.panels !== false && !this.lite) this.panels(o.rail || o.wains, s0, s1, 0.22, wh - 0.1, 0.015, o.pw || 0.9); }
      if (o.seams && !this.lite) { const n = Math.max(1, Math.round(L / o.seams)); for (let i = 1; i < n; i++) this.box(o.seamM || this.c('#1a1410', 'matte'), 0.012, ht - 0.3, 0.006, s0 + L * i / n, 0.15, 0.003, 0); }
    }
    if (o.crown) { this.box(o.crown, len, 0.1, 0.06, len / 2, ht - 0.1, 0.03, 0.015); this.box(o.crown, len, 0.05, 0.12, len / 2, ht - 0.05, 0.06, 0.015); if (!this.lo) this.box(o.crown, len, 0.04, 0.03, len / 2, ht - 0.16, 0.015, 0.01); }
    if (o.each) o.each(this, len, runs);
    this.pop(); return this;
  }
  // Raised moulding rectangles on a wall.
  panels(h, s0, s1, y0, y1, z = 0.01, pw = 0.9) {
    const L = s1 - s0, n = Math.max(1, Math.round(L / pw)), w = L / n, m = 0.08, t = 0.03;
    if (w < 0.3) return;
    for (let i = 0; i < n; i++) { const c = s0 + w * (i + 0.5), W = w - m * 2; this.box(h, W, t, 0.015, c, y0, z + 0.007, 0); this.box(h, W, t, 0.015, c, y1 - t, z + 0.007, 0); this.box(h, t, y1 - y0, 0.015, c - W / 2 + t / 2, y0, z + 0.007, 0); this.box(h, t, y1 - y0, 0.015, c + W / 2 - t / 2, y0, z + 0.007, 0); }
  }
  // Architrave around an opening in the current wall frame.
  frame(h, cx, y0, w, ht, o = {}) {
    const f = o.w || 0.09, d = o.d || 0.2;
    for (const s of [-1, 1]) { this.box(h, f, ht + f, 0.04, cx + s * (w / 2 + f / 2), y0, 0.02, 0.01); this.box(h, 0.02, ht, d, cx + s * (w / 2 - 0.01), y0, -d / 2, 0); }
    this.box(h, w + f * 2, f, 0.045, cx, y0 + ht, 0.022, 0.01); this.box(h, w, 0.02, d, cx, y0 + ht - 0.02, -d / 2, 0);
    if (o.sill) this.box(h, w + f * 2 + 0.06, 0.04, d + 0.08, cx, y0 - 0.02, -d / 2 + 0.04, 0.01);
  }
  // Four inward-facing walls. doors: [{ side, at (world coord), w, h, y0 }]
  room(h, x0, z0, x1, z1, ht, o = {}) {
    const sides = { n: [x0, z0, x1, z0, a => a - x0], s: [x1, z1, x0, z1, a => x1 - a], w: [x0, z1, x0, z0, a => z1 - a], e: [x1, z0, x1, z1, a => a - z0] };
    for (const [k, [ax, az, bx, bz, f]] of Object.entries(sides)) {
      if ((o.skip || '').includes(k)) continue;
      const holes = (o.doors || []).filter(d => d.side === k).map(d => ({ at: f(d.at), w: d.w ?? 1.2, y0: d.y0 || 0, y1: d.h ?? 2.2 }));
      this.wall(o[k] || h, ax, az, bx, bz, ht, { ...o, ...(o.per?.[k] || {}), holes });
    }
    if (o.floor) this.floor(o.floor, x0, z0, x1, z1, (o.y || 0) + (o.fy || 0));
    if (o.ceil) this.in(o.ceilLayer ?? 'ceil', () => this.floor(o.ceil, x0, z0, x1, z1, (o.y || 0) + ht, true));
    return this;
  }
  // Place something against a wall of a room: side n/s/e/w, `a` along it, facing inward.
  on(side, plane, a, fn, off = 0) {
    const T = { n: [a, plane + off, 0], s: [a, plane - off, Math.PI], w: [plane + off, a, Math.PI / 2], e: [plane - off, a, -Math.PI / 2] }[side];
    return this.at(T[0], 0, T[1], T[2], fn);
  }
  // Glazing with mullions in the current frame.
  glazing(w, ht, x, y, z, o = {}) {
    const fr = o.frame || this.m('iron'), n = o.n || Math.max(1, Math.round(w / (o.bay || 1.5))), rows = o.rows || 1, t = o.t || 0.05;
    if (o.glass !== false) this.quad(o.glass || this.glass(), w, ht, x, y, z);
    for (let i = 0; i <= n; i++) this.box(fr, t, ht, t * 1.4, x - w / 2 + w * i / n, y, z, 0.005);
    for (let j = 0; j <= rows; j++) this.box(fr, w + t, t, t * 1.4, x, y + (ht - t) * j / rows, z, 0.005);
    return this;
  }
  // Hanging cloth with folds.
  drape(h, w, ht, x, y, z, o = {}) {
    const folds = o.folds || Math.max(3, Math.round(w * 7)), amp = o.amp ?? 0.05, n = this.lite ? 4 : folds * 4, tie = o.tie || 0;
    this.push(x, y, z, o.ry || 0);
    const f = (u, v, dz) => { const pinch = tie ? 1 - tie * Math.exp(-((v - 0.38) ** 2) / 0.03) : 1; const X = o.side ? o.side * w / 2 + (u - 0.5 - o.side * 0.5) * w * pinch : (u - 0.5) * w * pinch; return [X, v * ht, Math.sin(u * folds * TAU) * amp * (1.2 - v * 0.5) + dz]; };
    const nv = this.lite || !tie ? 1 : 8;
    this.grid(h, n, nv, (u, v) => f(u, v, 0), w, ht);
    if (!h.mat.side) this.grid(h, n, nv, (u, v) => f(1 - u, v, -0.01), w, ht);
    return this.pop();
  }

  // ---- light and dressing
  light(pos, color = '#ffd8a8', power = 10, range = 10, o = {}) {
    const L = { type: o.type || (o.at ? 'spot' : 'point'), pos: this.world(...pos), at: o.at && this.world(...o.at), color, power, range, angle: o.angle, penumbra: o.penumbra, shadow: !!o.shadow, flicker: o.flicker, glow: o.glow, priority: o.pri ? 1 + o.pri / 20 : 1, keep: o.keep, motivate: o.motivate, bake: o.bake };
    this.lights.push(L); return L;
  }
  // A soft pool from a ceiling fitting.
  down(x, y, z, color = '#ffd8a8', power = 14, range = 9, o = {}) { return this.light([x, y, z], color, power, range, { type: 'area', at: [x, 0, z], glow: 0.3, ...o }); }
  shaft(from, to, radius = 1, color = '#fff0d8', power = 1, o = {}) { if (this.lite) return null; const s = this.R.shaft({ from, to, ...(Array.isArray(radius) ? { size: radius } : { radius }), color, power, ...o }); this.extra.push(s); return s; }
  // Decal in the current frame; the normal defaults to the frame's +Z when `wall` is used.
  decal(kind, pos, normal = [0, 1, 0], o = {}) {
    if (this.lite) return null;
    const n = new THREE.Vector3(...normal).transformDirection(this.M).toArray();
    return this.R.decal(kind, this.world(...pos), n, o);
  }
  wdecal(kind, x, y, o = {}, z = 0.005) { return this.decal(kind, [x, y, z], [0, 0, 1], o); }
  clutter(theme, area, o = {}) { return this.lite ? null : this.R.clutter(theme, area, o); }
  // Soft contact shadow under furniture.
  ao(x, z, w, d, k = 0.5, ry = 0, y = 0.012) { if (this.lite) return; this.atlas.blob(this, x, y, z, w, d, k, ry); }
  tick(fn) { this.ticks.push(fn); return fn; }
  add(obj) { this.root.add(obj); return obj; }
  // A shared model from props, placed as scenery.
  prop(model, x, y, z, ry = 0, o = {}) {
    const P = this.ctx.props || this.V?.props; if (!P?.has?.(model)) return null;
    const t = { id: 'scenery' + this.extra.length, model, pos: [x, y, z], heading: ry, size: o.size || [1, 1, 1], state: o.state || '', open: 0, data: o.data || {}, def: {}, visible: true, speed: 0, steer: 0 };
    const h = P.create(t); if (!h) return null;
    h.root.position.set(x, y, z); h.root.rotation.y = ry; if (o.s) h.root.scale.setScalar(o.s);
    this.root.add(h.root); this.extra.push({ remove: () => h.dispose() }); h.update?.(0, t); if (!o.still) this.tick(dt => h.update?.(dt, t)); return h.root;
  }
  // Background extras. With spots [[x, y, z, heading, clip, seat]] each is pinned in place.
  // o.dress picks a wardrobe ('school', 'staff', 'valet', ...); o.avoid [[x, z, r]] keeps a loose crowd off those spots.
  // Stand-in figures fill in only if `people.crowd` cannot.
  crowd(n, o = {}, spots) {
    const P = this.ctx.people; if (this.lite || (spots && !spots.length)) return null;
    if (spots) n = Math.min(n, spots.length); n = Math.max(1, Math.round(n * (this.lo ? 0.5 : 1)));
    const { dress, avoid, far, roam, ...ask } = o;
    if (dress === 'school') ask.kind = 'school';
    // waiters and valets borrow the waistcoat that a casino crowd keeps for its dealers
    const livery = spots && (dress === 'staff' || dress === 'valet');
    if (livery) ask.kind = 'casino';
    const seated = spots?.find(s => s[5] != null && /^sit/.test(s[4]));
    if (seated && ask.seat === undefined) ask.seat = seated[5];
    if (spots && !ask.area) { const xs = spots.map(s => s[0]), zs = spots.map(s => s[2]); ask.area = [Math.min(...xs) - 1, Math.min(...zs) - 1, Math.max(...xs) + 1, Math.max(...zs) + 1]; }
    const pins = spots || (avoid && o.area ? gather(this, n, o, random((o.seed || 1) * 7919)) : null);
    let c = null;
    try { c = P?.crowd?.(spots || !pins ? n : pins.length, ask) || null; } catch (err) { console.warn('crowd', err); }
    const root = new THREE.Group(); root.name = 'crowd'; this.root.add(root);
    if (c) {
      if (pins && c.set) for (let i = 0; i < Math.min(n, pins.length); i++) {
        const [x, y, z, h, clip = 'idle', seat] = pins[i];
        // a pinned extra who walks would march on the spot, and one who carries holds nothing
        const act = clip === 'walk' ? ['idle', 'look_out', 'phone', 'arms_crossed'][i % 4] : clip === 'carry' ? ['idle', 'hands_hips', 'listen'][i % 3] : clip;
        if (livery) c.set(i, [x, y, z], h, 'deal');
        const lift = seat == null ? 0 : /^lie/.test(act) ? seat : /^sit/.test(act) ? seat - (ask.seat ?? seat) : 0;
        c.set(i, [x, y + lift, z], h, act);
      }
      if (c.root) root.add(c.root);
      this.tick((dt, t, g) => c.update?.(dt, g)); this.extra.push({ remove: () => c.dispose?.() });
    }
    const filled = () => { let any = false; c?.root?.traverse(m => { if (m.isMesh) any = true; }); return any; };
    const q = { n, o, spots, root, c, filled };
    if (c?.ready?.then) c.ready.then(() => { if (!filled() && !this.gone) { const s = standIns(this, [q]); if (s) root.add(s); } });
    else if (!filled()) (this.standIns ||= []).push(q);
    return { root, crowd: c };
  }
  // A live reflection on whatever `fn` draws in one plane. Only one mirror is live at a time.
  mirror(fn, o = {}) {
    const M = this.M.clone(), g = this.object(() => { this.M.copy(M); fn(this); });
    this.root.add(g);
    if (!this.lo && g.children[0]) { const n = new THREE.Vector3(...(o.normal || [0, 0, 1])).transformDirection(M).toArray(); g.children[0].userData.hg_mirror = { ...o, normal: n }; }
    return g;
  }
  // Build a separate object from kit calls.
  object(fn) {
    const saved = [this.buckets, this.M, this.stack, this.layer, this.chunk];
    this.buckets = new Map(); this.M = new THREE.Matrix4(); this.stack = []; this.layer = ''; this.chunk = 0;
    fn(this); const g = new THREE.Group(); this.flush(g);
    [this.buckets, this.M, this.stack, this.layer, this.chunk] = saved; return g;
  }
  flush(into) {
    for (const b of this.buckets.values()) {
      if (!b.ni) continue;
      const mesh = new THREE.Mesh(b.geometry(), b.mat); mesh.name = b.h.key;
      const clear = b.mat.transparent || b.mat.isMeshBasicMaterial || b.h.noShadow;
      const far = /^far/.test(b.layer);
      mesh.castShadow = !clear && !far && !/^noshadow/.test(b.layer) && (this.ceilShadow || !/^ceil/.test(b.layer));
      mesh.receiveShadow = !clear && !far;
      if (far) mesh.userData.hgIgnore = true;
      if (b.mat.transparent) mesh.renderOrder = 2;
      let parent = into;
      if (b.layer) { parent = this.layers[b.layer] ||= Object.assign(new THREE.Group(), { name: b.layer }); if (!parent.parent) into.add(parent); }
      if (b.ch !== null && this.reach) this.culled.push([mesh, (b.ch + 0.5) * this.chunkSize]);
      parent.add(mesh); this.owned.push(mesh.geometry);
    }
    this.buckets.clear();
  }

  // Split a long road into stretches and hide those beyond `reach` metres.
  stretch(size, reach, near) { this.chunk = this.chunkSize = size; this.reach = reach; this.reachNear = near; }

  // Keep a distant layer centred on the camera (long roads).
  follow(layer, k = 1) { this.tick(() => { const l = this.layers[layer]; if (l) l.position.z = this.R.camera.position.z * k; }); }

  // ---- finish
  done(api = {}) {
    for (const f of this.late || []) f();
    this.flush(this.root);
    // stand-in extras of every crowd in the place share one mesh, unless a crowd moves on its own
    const groups = this.standIns || [], fixed = groups.filter(q => !q.o.roam);
    for (const set of [fixed, ...groups.filter(q => q.o.roam).map(q => [q])]) {
      if (!set.length) continue;
      const s = standIns(this, set); if (!s) continue;
      (set === fixed ? this.root : set[0].root).add(s);
      if (set.some(q => q.c)) { let wait = 0; this.tick(dt => { if (s.visible && (wait -= dt) <= 0) { wait = 0.5; if (set.some(q => q.c && q.filled())) s.visible = false; } }); }
    }
    for (const I of this.inst.values()) {
      const src = I.make(this), groups = new Map();
      for (const it of I.list) { const c = this.reach ? Math.floor(it[2] / this.chunkSize) : 0; if (!groups.has(c)) groups.set(c, []); groups.get(c).push(it); }
      for (const { g, h } of src) {
        const b = new Bucket(h.mat, g.c ? 3 : 0); b.add(g, new THREE.Matrix4(), [1, 1, 1], h.uvs || 1);
        const geom = b.geometry(); this.owned.push(geom);
        for (const [c, list] of groups) {
          const im = new THREE.InstancedMesh(geom, h.mat, list.length), clear = h.mat.transparent || h.mat.isMeshBasicMaterial || h.noShadow;
          list.forEach(([x, y, z, ry, s, col], i) => {
            _q.setFromAxisAngle(UP, ry); Array.isArray(s) ? _s.set(...s) : _s.setScalar(s); im.setMatrixAt(i, _m.compose(_v.set(x, y, z), _q, _s));
            if (col !== undefined && h.col) im.setColorAt(i, _c.set(col)); else if (h.col && !g.c) im.setColorAt(i, _c.setRGB(...h.col));
          });
          im.castShadow = !clear && !this.lo; im.receiveShadow = !clear; im.computeBoundingSphere(); im.userData.hgIgnore = true;
          if (this.reach) this.culled.push([im, (c + 0.5) * this.chunkSize, this.reachNear || this.reach]);
          this.root.add(im); this.owned.push(im);
        }
      }
    }
    if (this.culled.length) {
      let last = 1e9; const cull = () => { const z = this.R.camera.position.z; if (Math.abs(z - last) < 20) return; last = z; for (const [o, c, r] of this.culled) o.visible = Math.abs(c - z) < (r || this.reach) + this.chunkSize / 2; };
      cull(); this.tick(cull);
    }
    this._atlas?.finish();
    const env = relight(this, { ...(api.env || {}) });
    let list = this.lights;
    if (!this.real) list = list.slice().sort((a, b) => b.power * b.priority - a.power * a.priority).slice(0, 6);
    for (const L of list) { const d = { ...L }; for (const f in d) if (d[f] === undefined) delete d[f]; L.h = this.R.light(d); this.extra.push(L.h); }
    if (this.windows.length && !env.windows && this.def.indoor && !this.night) env.windows = this.windows;
    if (this.real) this.R.setEnv(env);
    const self = this;
    return {
      ...api, kit: this, things: { ...this.things, ...api.things }, cues: { ...this.cues, ...api.cues },
      update(dt, g, rdt) { self.time += dt; for (const f of self.ticks) f(dt, self.time, g); api.update?.(dt, g, rdt); },
      dispose() {
        api.dispose?.(); self.gone = true;
        for (const e of self.extra) e?.remove?.();
        for (const o of self.owned) { if (o.map && o.userData?.ownMap) o.map.dispose(); o.dispose?.(); }
        self._atlas?.dispose();
      },
    };
  }
}

export const KIT = 'assets/morning/kit.glb';
// Entry for place views: export const build = place(async (k, ctx) => ({ ... })).
export function place(fn, o = {}) {
  return async ctx => {
    const want = ctx.q.detail > (o.packMin ?? 0) ? (typeof o.packs === 'function' ? o.packs(ctx) : o.packs || []) : [];
    trimPacks(want, ctx.assets);
    const loading = Promise.all(want.map(p => loadPack(ctx, p, fromThree, xform)));
    let pieces = ctx.q.detail === 0 && !o.always ? {} : await loadKit(ctx.assets, KIT);
    if (o.more && ctx.q.detail > 0) pieces = Object.assign({}, pieces, ...(await Promise.all(o.more.map(p => loadKit(ctx.assets, p)))));
    const packs = await loading;
    if (packs.length) pieces = Object.assign({}, pieces, ...packs.map(p => p.pieces));
    const k = new Kit(ctx, { ...o, pieces }); adopt(k);
    k.packs = Object.fromEntries(packs.map(p => [p.path, p]));
    for (const p of packs) for (const n in p.pieces) if (k.swap) delete k.swap[n];
    const api = (await fn(k, ctx)) || {};
    return k.done(api);
  };
}
export const arch = (w, h, n = 10, rise = w / 2) => { const p = [[-w / 2, 0], [w / 2, 0]]; for (let i = 0; i <= n; i++) { const t = i / n * Math.PI; p.push([Math.cos(t) * w / 2, h - rise + Math.sin(t) * rise]); } return p; };
export const rrect = (w, h, r, n = 4) => { const p = []; for (const [cx, cy, a] of [[w / 2 - r, -h / 2 + r, -1], [w / 2 - r, h / 2 - r, 0], [-w / 2 + r, h / 2 - r, 1], [-w / 2 + r, -h / 2 + r, 2]]) for (let i = 0; i <= n; i++) { const t = (a + i / n) * Math.PI / 2; p.push([cx + Math.cos(t) * r, cy + Math.sin(t) * r]); } return p; };
export const circle = (r, n = 24, cx = 0, cy = 0) => Array.from({ length: n }, (_, i) => [cx + Math.cos(i / n * TAU) * r, cy + Math.sin(i / n * TAU) * r]);
export const heartPts = (s, n = 32) => Array.from({ length: n }, (_, i) => { const t = i / n * Math.PI * 2; return [16 * Math.sin(t) ** 3 * s / 16, (13 * Math.cos(t) - 5 * Math.cos(2 * t) - 2 * Math.cos(3 * t) - Math.cos(4 * t) + 2.5) * s / 16]; });
