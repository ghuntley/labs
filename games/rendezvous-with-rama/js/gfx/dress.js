// Set dressing: decals, soft contact shadows and procedurally scattered clutter.
import * as THREE from './three.js';
import { TX, patch, RAMA_FILL, instances } from './mat.js';
import { models } from './assets.js';
import { spread } from '../layout.js';

// Cells of assets/decals.webp.
export const DECAL = { grime: 0, oil: 1, steps: 2, crack: 3, scorch: 4, gouge: 5, scuff: 6, hazard: 7, roundel: 8, name: 9, stencil: 10, warn: 11, mark: 12, drip: 13, glyph: 14, dust: 15 };

let decalM = null, blobM = null, blobT = null;
function decalMat() {
  if (decalM) return decalM;
  const m = new THREE.MeshStandardMaterial({ map: TX.decals, vertexColors: true, transparent: true, depthWrite: false, roughness: 0.7, metalness: 0, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -4 });
  decalM = patch(m, {
    key: 'decal', uniforms: { tDN: { value: TX.decalsN } }, fhead: 'uniform sampler2D tDN;\n',
    vhead: 'attribute float aA; varying float vA;\n', vbody: 'vA = aA;\n',
    color: 'vec3 dn = texture2D(tDN, vMapUv).rgb; diffuseColor.a *= vA; gRim = 0.;',
    pbr: 'roughnessFactor = dn.b;',
    normal: `{ vec3 dp1 = dFdx(-vViewPosition), dp2 = dFdy(-vViewPosition); vec2 du1 = dFdx(vMapUv), du2 = dFdy(vMapUv);
  vec3 p2 = cross(dp2, normal), p1 = cross(normal, dp1); vec3 T = p2 * du1.x + p1 * du2.x, B = p2 * du1.y + p1 * du2.y;
  float im = inversesqrt(max(max(dot(T, T), dot(B, B)), 1e-14)); vec2 nn = dn.rg * 2. - 1.;
  normal = normalize(normal + (T * nn.x + B * nn.y) * im); }`,
    light: RAMA_FILL,
  });
  const prev = decalM.onBeforeCompile;
  decalM.onBeforeCompile = sh => { prev(sh); sh.fragmentShader = 'varying float vA;\n' + sh.fragmentShader; };
  decalM.userData.keep = true;
  return decalM;
}

const _n = new THREE.Vector3(), _t = new THREE.Vector3(), _b = new THREE.Vector3(), _c = new THREE.Vector3(), _o = new THREE.Vector3(), _q = new THREE.Vector3();
// Collects decals into a single mesh.
export class Decals {
  constructor(ground = null) { this.P = []; this.N = []; this.T = []; this.C = []; this.A = []; this.ground = ground; }
  // A decal centred at p facing n, `w` wide and `h` tall, turned by `rot`. Its top points along `up`.
  add(kind, p, n, w, h = w, { rot = 0, a = 1, col = [1, 1, 1], up = null, seg = 1, lift = 0.01, drape = false } = {}) {
    const i = DECAL[kind] ?? kind, cu = (i % 4) / 4, cv = 1 - (Math.floor(i / 4) + 1) / 4;
    _n.fromArray(n).normalize(); _c.fromArray(p);
    const U = up ? new THREE.Vector3(...up) : Math.abs(_n.y) > 0.9 ? new THREE.Vector3(0, 0, -1) : new THREE.Vector3(0, 1, 0);
    _t.crossVectors(U, _n).normalize(); _b.crossVectors(_n, _t);
    if (rot) { _t.applyAxisAngle(_n, rot); _b.applyAxisAngle(_n, rot); }
    const at = (s, t) => {
      const x = _c.x + _t.x * (s - 0.5) * w + _b.x * (t - 0.5) * h, z = _c.z + _t.z * (s - 0.5) * w + _b.z * (t - 0.5) * h;
      let y = _c.y + _t.y * (s - 0.5) * w + _b.y * (t - 0.5) * h;
      if (drape && this.ground) y = this.ground(x, z);
      this.P.push(x + _n.x * lift, y + _n.y * lift, z + _n.z * lift); this.N.push(_n.x, _n.y, _n.z);
      this.T.push(cu + 0.004 + s * 0.242, cv + 0.004 + t * 0.242); this.C.push(...col); this.A.push(a);
    };
    for (let j = 0; j < seg; j++) for (let k = 0; k < seg; k++) {
      const s0 = k / seg, s1 = (k + 1) / seg, t0 = j / seg, t1 = (j + 1) / seg;
      at(s0, t0); at(s1, t0); at(s1, t1); at(s0, t0); at(s1, t1); at(s0, t1);
    }
    return this;
  }
  // Paints a decal onto the triangles of a model that lie within `depth` of the plane through p.
  // Only the first part of the model is used, so that the paint stays put.
  onto(name, kind, p, n, w, h = w, { depth = Math.max(w, h) * 0.3, rot = 0, a = 1, col = [1, 1, 1], up = null, lift = 0.01 } = {}) {
    const i = DECAL[kind] ?? kind, cu = (i % 4) / 4, cv = 1 - (Math.floor(i / 4) + 1) / 4;
    const N = new THREE.Vector3(...n).normalize(), C = new THREE.Vector3(...p);
    const U = up ? new THREE.Vector3(...up) : Math.abs(N.y) > 0.9 ? new THREE.Vector3(0, 0, -1) : new THREE.Vector3(0, 1, 0);
    const T = new THREE.Vector3().crossVectors(U, N).normalize(), B = new THREE.Vector3().crossVectors(N, T);
    if (rot) { T.applyAxisAngle(N, rot); B.applyAxisAngle(N, rot); }
    const part = models[name].parts[0], { pos, nor, idx, mat } = part.raw, [ox, oy, oz] = part.pivot;
    const v = k => { const x = pos[k * 3] + ox - C.x, y = pos[k * 3 + 1] + oy - C.y, z = pos[k * 3 + 2] + oz - C.z;
      return [(x * T.x + y * T.y + z * T.z) / w, (x * B.x + y * B.y + z * B.z) / h, (x * N.x + y * N.y + z * N.z) / depth, nor[k * 3], nor[k * 3 + 1], nor[k * 3 + 2]]; };
    const reach = Math.hypot(w, h, depth) / 2, cx = C.x - ox, cy = C.y - oy, cz = C.z - oz;
    const out1 = (k, c, o) => { const d = pos[k * 3 + c] - o; return d > reach ? 1 : d < -reach ? 2 : 0; };
    for (let f = 0; f < idx.length; f += 3) {
      const k0 = idx[f], k1 = idx[f + 1], k2 = idx[f + 2];
      if ((out1(k0, 0, cx) & out1(k1, 0, cx) & out1(k2, 0, cx)) || (out1(k0, 1, cy) & out1(k1, 1, cy) & out1(k2, 1, cy)) || (out1(k0, 2, cz) & out1(k1, 2, cz) & out1(k2, 2, cz))) continue;
      const sf = mat[k0 * 4 + 3]; if (mat[k0 * 4 + 2] > 0 || sf === 6 || sf === 8 || sf === 9) continue;
      let poly = [v(k0), v(idx[f + 1]), v(idx[f + 2])];
      if ([0, 1, 2].some(c => poly.every(q => q[c] > 0.5) || poly.every(q => q[c] < -0.5))) continue;
      // faces turned away take no paint
      const [A0, A1, A2] = poly, face = (A1[0] - A0[0]) * (A2[1] - A0[1]) - (A1[1] - A0[1]) * (A2[0] - A0[0]);
      if (face <= 1e-9 || (A0[3] + A1[3] + A2[3]) * N.x + (A0[4] + A1[4] + A2[4]) * N.y + (A0[5] + A1[5] + A2[5]) * N.z < 1.2) continue;
      for (let c = 0; c < 3 && poly.length; c++) for (const s of [1, -1]) {
        const out = [];
        for (let j = 0; j < poly.length; j++) {
          const P = poly[j], Q = poly[(j + 1) % poly.length], dp = 0.5 - P[c] * s, dq = 0.5 - Q[c] * s;
          if (dp >= 0) out.push(P);
          if ((dp >= 0) !== (dq >= 0)) { const t = dp / (dp - dq); out.push(P.map((x, m) => x + (Q[m] - x) * t)); }
        }
        poly = out;
      }
      for (let j = 2; j < poly.length; j++) for (const q of [poly[0], poly[j - 1], poly[j]]) {
        _q.set(q[3], q[4], q[5]).normalize();
        _o.copy(C).addScaledVector(T, q[0] * w).addScaledVector(B, q[1] * h).addScaledVector(N, q[2] * depth).addScaledVector(_q, lift);
        this.P.push(_o.x, _o.y, _o.z); this.N.push(_q.x, _q.y, _q.z);
        this.T.push(cu + 0.004 + (q[0] + 0.5) * 0.242, cv + 0.004 + (q[1] + 0.5) * 0.242); this.C.push(...col); this.A.push(a);
      }
    }
    return this;
  }
  floor(kind, x, z, w, o = {}) { return this.add(kind, [x, o.y ?? (this.ground ? this.ground(x, z) : 0), z], [0, 1, 0], w, o.h ?? w, { seg: w > 6 ? 4 : 1, lift: 0.015 + w * 0.002, drape: o.y === undefined, ...o }); }
  // A trail of prints or scuffs from a to b.
  trail(kind, a, b, w, R, { a: k = 0.6, ...o } = {}) {
    const dx = b[0] - a[0], dz = b[1] - a[1], L = Math.hypot(dx, dz), n = Math.max(1, Math.round(L / (w * 0.9))), rot = Math.atan2(-dx, -dz);
    for (let i = 0; i < n; i++) { const t = (i + 0.5) / n; this.floor(kind, a[0] + dx * t + R.range(-0.06, 0.06) * w, a[1] + dz * t, w, { rot: rot + R.range(-0.1, 0.1), a: k * R.range(0.5, 1), ...o }); }
    return this;
  }
  build(parent) {
    const g = this.geometry(); if (!g) return null;
    const m = decalMesh(g); m.userData.own = true; parent.add(m);
    return m;
  }
  geometry() {
    if (!this.P.length) return null;
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(this.P, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(this.N, 3));
    g.setAttribute('uv', new THREE.Float32BufferAttribute(this.T, 2)); g.setAttribute('color', new THREE.Float32BufferAttribute(this.C, 3)); g.setAttribute('aA', new THREE.Float32BufferAttribute(this.A, 1));
    return g;
  }
}
export function decalMesh(g) { const m = new THREE.Mesh(g, decalMat()); m.receiveShadow = true; m.renderOrder = 2; return m; }

// ---------------------------------------------------------------- contact shadows
function blob() {
  if (blobM) return blobM;
  const n = 64, d = new Uint8Array(n * n * 4);
  for (let y = 0; y < n; y++) for (let x = 0; x < n; x++) {
    const r = Math.hypot((x + 0.5) / n * 2 - 1, (y + 0.5) / n * 2 - 1), a = Math.max(0, 1 - r);
    const v = Math.round(255 * a * a * (3 - 2 * a)); d.set([v, v, v, 255], (y * n + x) * 4);
  }
  blobT = new THREE.DataTexture(d, n, n); blobT.magFilter = blobT.minFilter = THREE.LinearFilter; blobT.needsUpdate = true;
  blobM = new THREE.MeshBasicMaterial({ color: 0x000000, alphaMap: blobT, transparent: true, opacity: 0.6, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -3, polygonOffsetUnits: -6, fog: false });
  blobM.userData.keep = true;
  return blobM;
}
const blobGeo = new THREE.PlaneGeometry(1, 1).rotateX(-Math.PI / 2);
export function contact(parent, w, d = w) {
  const m = new THREE.Mesh(blobGeo, blob()); m.scale.set(w, 1, d); m.renderOrder = 1; m.position.y = 0.02;
  parent.add(m); return m;
}
// Shadows pooled under many static things: [{x, y, z, w, d, ry}].
export function contacts(parent, list, k = 0.55) {
  if (!list.length) return null;
  const mat = blob().clone(); mat.opacity = k; mat.userData.keep = false;
  const im = new THREE.InstancedMesh(blobGeo, mat, list.length), M = new THREE.Matrix4(), q = new THREE.Quaternion(), up = new THREE.Vector3(0, 1, 0);
  list.forEach((c, i) => im.setMatrixAt(i, M.compose(new THREE.Vector3(c.x, (c.y || 0) + 0.02 + c.w * 0.002, c.z), q.setFromAxisAngle(up, c.ry || 0), new THREE.Vector3(c.w, 1, c.d ?? c.w))));
  im.renderOrder = 1; im.computeBoundingSphere(); parent.add(im);
  return im;
}
// Footprint of a model on the ground.
export function footprint(name, s = 1) {
  const M = models[name]; if (!M) return null;
  return { w: M.ext[0] * s, d: M.ext[2] * s, h: M.ext[1] * s, cx: (M.lo[0] + M.ext[0] / 2) * s, cz: (M.lo[2] + M.ext[2] / 2) * s };
}
export function contactFor(p, k = 1.5) {
  const f = footprint(p.k, p.s || 1); if (!f) return null;
  const c = Math.cos(p.ry || 0), s = Math.sin(p.ry || 0), w = Math.min(f.w, f.d * 2.5), d = Math.min(f.d, f.w * 2.5);
  return { x: p.x + f.cx * c + f.cz * s, y: p.y, z: p.z - f.cx * s + f.cz * c, w: Math.max(0.5, w * k), d: Math.max(0.5, d * k), ry: p.ry || 0 };
}

// ---------------------------------------------------------------- clutter
// Scatters small things in loose groups (see layout.js).
export function clutter(parent, { shadow = true, mat = null, ...o }) {
  const list = spread({ ...o, size: k => { const f = footprint(k); return f ? Math.max(f.w, f.d) * 0.5 : 0; } });
  return draw(parent, list, { shadow, mat });
}
export function draw(parent, list, { shadow = true, mat = null } = {}) {
  const by = {};
  for (const it of list) (by[it.k] ||= []).push(it);
  for (const k in by) parent.add(instances(k, by[k], { shadow, ...(mat ? { mat } : {}) }));
  return list;
}
export const dropDress = () => { decalM?.dispose(); decalM = null; };
