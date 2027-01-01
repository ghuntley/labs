// A tiny modelling kit: coloured primitives baked into one geometry.
import * as THREE from 'three';

const tmpC = new THREE.Color(), tmpC2 = new THREE.Color();
const M = new THREE.Matrix4(), Q = new THREE.Quaternion(), E = new THREE.Euler(), P = new THREE.Vector3(), S = new THREE.Vector3();
const N3 = new THREE.Matrix3(), V = new THREE.Vector3();

function cache() {
  const m = new Map();
  return (key, make) => { let g = m.get(key); if (!g) { g = prep(make()); m.set(key, g); } return g; };
}
const get = cache();
function prep(g) {
  const pos = g.attributes.position, nor = g.attributes.normal;
  return { pos: pos.array, nor: nor.array, idx: g.index ? g.index.array : Array.from({ length: pos.count }, (_, i) => i), n: pos.count };
}

// Rounded box with real proportions so the bevel stays even.
function roundedBox(w, h, d, r, seg = 2) {
  r = Math.min(r, w / 2, h / 2, d / 2);
  const n = seg * 2 + 1;
  const g = new THREE.BoxGeometry(1, 1, 1, n, n, n);
  const pos = g.attributes.position, nor = g.attributes.normal;
  const half = [w / 2, h / 2, d / 2];
  const v = [0, 0, 0], c = [0, 0, 0];
  for (let i = 0; i < pos.count; i++) {
    const src = [pos.getX(i), pos.getY(i), pos.getZ(i)];
    for (let k = 0; k < 3; k++) {
      // Map grid lines so `seg` of them fall inside each bevel.
      const s = Math.round((src[k] + 0.5) * n); // 0..n
      const inner = half[k] - r;
      // Box faces meet at 45 degrees, so each side covers half the bevel.
      const j = s <= seg ? seg - s : s - seg - 1;
      const off = inner + Math.tan((j / seg) * Math.PI / 4) * r;
      v[k] = s <= seg ? -off : off;
      c[k] = Math.max(-inner, Math.min(inner, v[k]));
    }
    let nx = v[0] - c[0], ny = v[1] - c[1], nz = v[2] - c[2];
    const l = Math.hypot(nx, ny, nz) || 1;
    nx /= l; ny /= l; nz /= l;
    pos.setXYZ(i, c[0] + nx * r, c[1] + ny * r, c[2] + nz * r);
    nor.setXYZ(i, nx, ny, nz);
  }
  return g;
}

function lumpy(detail, amt, seed = 1) {
  const g = new THREE.IcosahedronGeometry(1, detail);
  const p = g.attributes.position;
  for (let i = 0; i < p.count; i++) {
    V.fromBufferAttribute(p, i);
    const k = 1 + amt * (Math.sin(V.x * 3.1 + seed) * Math.sin(V.y * 2.7 + seed * 2) + Math.sin(V.z * 3.7 + seed * 3) * 0.6);
    p.setXYZ(i, V.x * k, V.y * k, V.z * k);
  }
  g.computeVertexNormals();
  return g;
}
function smoothLumpy(detail, amt, seed) {
  const g = new THREE.SphereGeometry(1, 9 + detail, 6 + detail);
  const p = g.attributes.position, n = g.attributes.normal;
  for (let i = 0; i < p.count; i++) {
    V.fromBufferAttribute(p, i).normalize();
    const k = 1 + amt * (Math.sin(V.x * 3.1 + seed) * Math.sin(V.y * 2.7 + seed * 2) + Math.sin(V.z * 3.7 + seed * 3) * 0.6);
    p.setXYZ(i, V.x * k, V.y * k, V.z * k);
    n.setXYZ(i, V.x, V.y, V.z);
  }
  return g;
}

export const G = {
  box: () => get('box', () => new THREE.BoxGeometry(1, 1, 1)),
  rbox: (w, h, d, r, seg = 2) => get(`rb${w.toFixed(3)},${h.toFixed(3)},${d.toFixed(3)},${r},${seg}`, () => roundedBox(w, h, d, r, seg)),
  ball: (a = 12, b = 8) => get(`s${a},${b}`, () => new THREE.SphereGeometry(1, a, b)),
  hemi: (a = 12, b = 5) => get(`h${a},${b}`, () => new THREE.SphereGeometry(1, a, b, 0, Math.PI * 2, 0, Math.PI / 2)),
  cyl: (top = 1, seg = 10, open = false) => get(`c${top},${seg},${open}`, () => new THREE.CylinderGeometry(top, 1, 1, seg, 1, open)),
  cone: (seg = 8) => get(`k${seg}`, () => new THREE.ConeGeometry(1, 1, seg)),
  ico: (d = 1) => get(`i${d}`, () => { const g = new THREE.IcosahedronGeometry(1, d); g.computeVertexNormals(); return g; }),
  rock: (s = 1) => get(`r${s}`, () => lumpy(1, 0.16, s)),
  blob: (s = 1) => get(`b${s}`, () => smoothLumpy(1, 0.09, s)),
  torus: (t = 0.25, a = 8, b = 16, arc = Math.PI * 2) => get(`t${t},${a},${b},${arc}`, () => new THREE.TorusGeometry(1, t, a, b, arc)),
  capsule: (r, l, seg = 8) => get(`cap${r},${l},${seg}`, () => new THREE.CapsuleGeometry(r, l, 3, seg)),
  custom: (key, make) => get(key, make),
};

export class Kit {
  constructor() {
    this.pos = []; this.nor = []; this.col = []; this.ext = []; this.idx = [];
    this.n = 0;
    this.stack = [new THREE.Matrix4()];
    this.glow = 0; this.sway = 0; this.swayBase = 0;
    this.ao = null; // [y0, y1, minShade]
  }
  get m() { return this.stack[this.stack.length - 1]; }
  push(x = 0, y = 0, z = 0, ry = 0, rx = 0, rz = 0, s = 1) {
    E.set(rx, ry, rz, 'YXZ');
    Q.setFromEuler(E);
    if (typeof s === 'number') S.set(s, s, s); else S.set(s[0], s[1], s[2]);
    const m = new THREE.Matrix4().compose(P.set(x, y, z), Q, S);
    this.stack.push(m.premultiply(this.m));
    return this;
  }
  pop() { this.stack.pop(); return this; }
  fine(on = true) { this.noHull = on; return this; }
  fx(glow = 0, sway = 0) { this.glow = glow; this.sway = sway; return this; }

  // color: hex, THREE.Color, or [bottom, top] gradient across the primitive.
  add(g, color, x = 0, y = 0, z = 0, sx = 1, sy = sx, sz = sx, rx = 0, ry = 0, rz = 0) {
    E.set(rx, ry, rz, 'YXZ');
    Q.setFromEuler(E);
    M.compose(P.set(x, y, z), Q, S.set(sx, sy, sz)).premultiply(this.m);
    N3.getNormalMatrix(M);
    let grad = null, y0 = 0, y1 = 1;
    if (Array.isArray(color)) {
      grad = [new THREE.Color(color[0]), new THREE.Color(color[1])];
      y0 = Infinity; y1 = -Infinity;
      for (let i = 0; i < g.n; i++) { const v = g.pos[i * 3 + 1]; if (v < y0) y0 = v; if (v > y1) y1 = v; }
    } else if (typeof color !== 'function') tmpC.set(color);
    const e = M.elements, ne = N3.elements;
    for (let i = 0; i < g.n; i++) {
      const px = g.pos[i * 3], py = g.pos[i * 3 + 1], pz = g.pos[i * 3 + 2];
      const wx = e[0] * px + e[4] * py + e[8] * pz + e[12];
      const wy = e[1] * px + e[5] * py + e[9] * pz + e[13];
      const wz = e[2] * px + e[6] * py + e[10] * pz + e[14];
      const a = g.nor[i * 3], b = g.nor[i * 3 + 1], c = g.nor[i * 3 + 2];
      let nx = ne[0] * a + ne[3] * b + ne[6] * c, ny = ne[1] * a + ne[4] * b + ne[7] * c, nz = ne[2] * a + ne[5] * b + ne[8] * c;
      const l = Math.hypot(nx, ny, nz) || 1;
      this.pos.push(wx, wy, wz);
      this.nor.push(nx / l, ny / l, nz / l);
      let col = tmpC;
      if (grad) col = tmpC2.copy(grad[0]).lerp(grad[1], (py - y0) / (y1 - y0 || 1));
      else if (typeof color === 'function') col = color(px, py, pz, tmpC2, ny / l);
      let sh = 1;
      if (this.ao) { const [a0, a1, lo] = this.ao; sh = lo + (1 - lo) * Math.min(1, Math.max(0, (wy - a0) / (a1 - a0))); }
      this.col.push(col.r * sh, col.g * sh, col.b * sh);
      this.ext.push(this.glow, this.sway ? this.sway * Math.max(0, wy - this.swayBase) : 0);
    }
    for (let i = 0; i < g.idx.length; i++) this.idx.push(g.idx[i] + this.n);
    if (this.hull && !this.noHull) for (let i = 0; i < g.idx.length; i++) this.hull.push(g.idx[i] + this.n);
    this.n += g.n;
    return this;
  }
  box(c, x, y, z, w, h, d, rx, ry, rz) { return this.add(G.box(), c, x, y, z, w, h, d, rx, ry, rz); }
  rbox(c, x, y, z, w, h, d, r = 0.08, rx = 0, ry = 0, rz = 0, seg = 2) {
    const q = v => Math.round(v * 100) / 100;
    return this.add(G.rbox(q(w), q(h), q(d), q(r), seg), c, x, y, z, 1, 1, 1, rx, ry, rz);
  }
  ball(c, x, y, z, sx, sy = sx, sz = sx, rx = 0, ry = 0, rz = 0, q = 1) {
    return this.add(q > 1 ? G.ball(18, 12) : q < 1 ? G.ball(7, 5) : G.ball(12, 8), c, x, y, z, sx, sy, sz, rx, ry, rz);
  }
  cyl(c, x, y, z, r, h, top = 1, seg = 10, rx = 0, ry = 0, rz = 0) { return this.add(G.cyl(top, seg), c, x, y, z, r, h, r, rx, ry, rz); }
  cone(c, x, y, z, r, h, seg = 8, rx = 0, ry = 0, rz = 0) { return this.add(G.cone(seg), c, x, y, z, r, h, r, rx, ry, rz); }
  // A limb between two points.
  limb(c, ax, ay, az, bx, by, bz, r0, r1 = r0, seg = 8) {
    const d = new THREE.Vector3(bx - ax, by - ay, bz - az);
    const len = d.length();
    const q = new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), d.normalize());
    const m = new THREE.Matrix4().compose(new THREE.Vector3((ax + bx) / 2, (ay + by) / 2, (az + bz) / 2), q, new THREE.Vector3(1, 1, 1));
    this.stack.push(m.premultiply(this.m));
    this.add(G.cyl(Math.round((r1 / r0) * 20) / 20, seg), c, 0, 0, 0, r0, len, r0);
    this.stack.pop();
    return this;
  }
  // Flat quad on the ground.
  tile(c, x0, z0, x1, z1, y = 0, c2 = c) {
    tmpC.set(c); const a = [tmpC.r, tmpC.g, tmpC.b];
    tmpC.set(c2); const b = [tmpC.r, tmpC.g, tmpC.b];
    const e = this.m.elements;
    const pts = [[x0, z1, a], [x1, z1, a], [x1, z0, b], [x0, z0, b]];
    for (const [px, pz, col] of pts) {
      this.pos.push(px + e[12], y + e[13], pz + e[14]);
      this.nor.push(0, 1, 0); this.col.push(...col); this.ext.push(this.glow, 0);
    }
    const n = this.n;
    this.idx.push(n, n + 1, n + 2, n, n + 2, n + 3);
    this.n += 4;
    return this;
  }
  // Ground quad shading from colour a at x0 to colour b at x1.
  tileX(a, b, x0, z0, x1, z1, y = 0) {
    const n = this.n;
    this.tile(a, x0, z0, x1, z1, y);
    tmpC.set(b);
    for (const i of [1, 2]) this.col.splice((n + i) * 3, 3, tmpC.r, tmpC.g, tmpC.b);
    return this;
  }
  build() {
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(this.pos, 3));
    g.setAttribute('normal', new THREE.Float32BufferAttribute(this.nor, 3));
    g.setAttribute('color', new THREE.Float32BufferAttribute(this.col, 3));
    g.setAttribute('ext', new THREE.Float32BufferAttribute(this.ext, 2));
    g.setIndex(this.n > 65535 ? new THREE.Uint32BufferAttribute(this.idx, 1) : new THREE.Uint16BufferAttribute(this.idx, 1));
    g.computeBoundingSphere();
    g.computeBoundingBox();
    if (this.hull) {
      const h = new THREE.BufferGeometry();
      h.setAttribute('position', g.attributes.position);
      h.setAttribute('normal', g.attributes.normal);
      h.setIndex(this.hull);
      h.boundingSphere = g.boundingSphere;
      g.userData.hull = h;
    }
    return g;
  }
}

export const shade = (hex, k) => new THREE.Color(hex).multiplyScalar(k);
export const blend = (a, b, t) => new THREE.Color(a).lerp(new THREE.Color(b), t);

// Shared uniforms for every toy material.
export const U = {
  uTime: { value: 0 },
  uWind: { value: 1 },
  uGlow: { value: 1 },
  uRim: { value: new THREE.Color(0.25, 0.25, 0.3) },
};

// Soft wrapped lighting, a sky rim, vertex glow and wind sway.
export function toyMaterial({ rim = 1, key = 'toy', extra } = {}) {
  const mat = new THREE.MeshLambertMaterial({ vertexColors: true });
  mat.onBeforeCompile = sh => {
    Object.assign(sh.uniforms, U, extra?.uniforms ?? {});
    sh.vertexShader = sh.vertexShader
      .replace('#include <common>', `#include <common>
attribute vec2 ext; varying vec2 vExt; uniform float uTime; uniform float uWind;`)
      .replace('#include <begin_vertex>', `#include <begin_vertex>
vExt = ext;
if (ext.y > 0.0) {
  vec4 wp0 = modelMatrix * vec4(transformed, 1.0);
  float ph = wp0.x * 0.7 + wp0.z * 0.45;
  transformed.x += (sin(uTime * 1.9 + ph) * 0.6 + sin(uTime * 3.7 + ph * 1.7) * 0.25) * ext.y * uWind;
  transformed.z += cos(uTime * 1.5 + ph) * 0.3 * ext.y * uWind;
}`);
    sh.fragmentShader = sh.fragmentShader
      .replace('#include <common>', `#include <common>
varying vec2 vExt; uniform float uGlow; uniform vec3 uRim;`)
      .replace('#include <emissivemap_fragment>', `#include <emissivemap_fragment>
totalEmissiveRadiance += diffuseColor.rgb * vExt.x * uGlow;`)
      .replace('#include <opaque_fragment>', `
{ float fr = 1.0 - saturate(dot(normalize(vViewPosition), normal));
  outgoingLight += uRim * (fr * fr * fr) * ${rim.toFixed(2)} * (0.4 + 0.6 * saturate(normal.y + 0.6)); }
#include <opaque_fragment>`);
    extra?.patch?.(sh);
  };
  mat.customProgramCacheKey = () => key;
  return mat;
}
