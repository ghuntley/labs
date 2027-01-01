// Geometry kit: bake many coloured primitives into one mesh.
import * as THREE from 'three';

const _m = new THREE.Matrix4(), _q = new THREE.Quaternion(), _e = new THREE.Euler(), _p = new THREE.Vector3(), _s = new THREE.Vector3(), _c = new THREE.Color(), _n = new THREE.Matrix3(), _v = new THREE.Vector3();

// Rounded box via a subdivided box pushed out from an inner box.
export function rbox(w, h, d, r = 0.1, seg = 2) {
  r = Math.min(r, w / 2, h / 2, d / 2);
  const n = seg * 2 + 1, g = new THREE.BoxGeometry(1, 1, 1, n, n, n).toNonIndexed();
  g.deleteAttribute('uv');
  const pos = g.attributes.position, nor = g.attributes.normal, half = [w / 2 - r, h / 2 - r, d / 2 - r];
  for (let i = 0; i < pos.count; i++) {
    const c = [pos.getX(i), pos.getY(i), pos.getZ(i)];
    // map grid lines so `seg` steps cover each rounded edge
    const inner = [], dir = [];
    for (let k = 0; k < 3; k++) {
      const t = (c[k] + 0.5) * n; // 0..n
      let o;
      if (t <= seg) o = -(1 - t / seg) ; else o = (t - seg - 1) / seg;
      if (Math.abs(t - seg) < 1e-6 || Math.abs(t - seg - 1) < 1e-6) o = 0;
      inner.push(t <= seg + 0.5 ? -half[k] : half[k]);
      dir.push(Math.tan(o * Math.PI / 4 * 0.9999) * (Math.abs(c[k]) > 0.4999 ? 1 : 1));
      if (Math.abs(c[k]) > 0.4999) dir[k] = Math.sign(c[k]);
    }
    _v.set(dir[0], dir[1], dir[2]).normalize();
    pos.setXYZ(i, inner[0] + _v.x * r, inner[1] + _v.y * r, inner[2] + _v.z * r);
    nor.setXYZ(i, _v.x, _v.y, _v.z);
  }
  return g;
}
export const box = (w, h, d) => new THREE.BoxGeometry(w, h, d);
export const cyl = (rt, rb, h, n = 16, open = false) => new THREE.CylinderGeometry(rt, rb, h, n, 1, open);
export const sph = (r, n = 16, m = 12) => new THREE.SphereGeometry(r, n, m);
export const hemi = (r, n = 16, m = 8) => new THREE.SphereGeometry(r, n, m, 0, Math.PI * 2, 0, Math.PI / 2);
export const ico = (r, d = 1) => new THREE.IcosahedronGeometry(r, d);
export const cone = (r, h, n = 12) => new THREE.ConeGeometry(r, h, n);
export const tor = (r, t, n = 8, m = 24, arc = Math.PI * 2) => new THREE.TorusGeometry(r, t, n, m, arc);
export const oct = r => new THREE.OctahedronGeometry(r, 0);
export const cap = (r, l, n = 10) => new THREE.CapsuleGeometry(r, l, 4, n);
export const lathe = (pts, n = 20) => new THREE.LatheGeometry(pts.map(p => new THREE.Vector2(p[0], p[1])), n);

export class Kit {
  constructor() { this.P = []; this.N = []; this.C = []; this.G = []; this.stack = [new THREE.Matrix4()]; }
  get M() { return this.stack[this.stack.length - 1]; }
  push(x = 0, y = 0, z = 0, ry = 0, s = 1, rx = 0, rz = 0) {
    const m = new THREE.Matrix4().compose(_p.set(x, y, z), _q.setFromEuler(_e.set(rx, ry, rz, 'YXZ')), typeof s === 'number' ? _s.set(s, s, s) : _s.set(...s));
    this.stack.push(this.M.clone().multiply(m)); return this;
  }
  pop() { this.stack.pop(); return this; }
  // o: { p:[x,y,z], r:[x,y,z], s:n|[x,y,z], glow:0..n, flat, jit, top:color }
  add(geo, color, o = {}) {
    const g = geo.index ? geo.toNonIndexed() : geo;
    if (o.flat) g.computeVertexNormals();
    const p = o.p || [0, 0, 0], r = o.r || [0, 0, 0], s = o.s ?? 1;
    _m.compose(_p.set(p[0], p[1], p[2]), _q.setFromEuler(_e.set(r[0], r[1], r[2], o.order || 'XYZ')), typeof s === 'number' ? _s.set(s, s, s) : _s.set(s[0], s[1], s[2]));
    _m.premultiply(this.M); _n.getNormalMatrix(_m);
    const pos = g.attributes.position, nor = g.attributes.normal;
    _c.set(color); const cr = _c.r, cg = _c.g, cb = _c.b;
    let tr = cr, tg = cg, tb = cb, y0 = 0, y1 = 1;
    if (o.top !== undefined) { _c.set(o.top); tr = _c.r; tg = _c.g; tb = _c.b; g.computeBoundingBox(); y0 = g.boundingBox.min.y; y1 = g.boundingBox.max.y - y0 || 1; }
    const glow = o.glow || 0;
    let j = 1;
    for (let i = 0; i < pos.count; i++) {
      const ly = pos.getY(i);
      _v.fromBufferAttribute(pos, i).applyMatrix4(_m); this.P.push(_v.x, _v.y, _v.z);
      _v.fromBufferAttribute(nor, i).applyMatrix3(_n).normalize(); this.N.push(_v.x, _v.y, _v.z);
      if (o.jit && i % 3 === 0) j = 1 + (Math.sin(this.P.length * 12.9898 + i) * 0.5) * o.jit;
      const t = o.top !== undefined ? (ly - y0) / y1 : 0;
      this.C.push((cr + (tr - cr) * t) * j, (cg + (tg - cg) * t) * j, (cb + (tb - cb) * t) * j);
      this.G.push(glow);
    }
    geo.dispose(); if (g !== geo) g.dispose();
    return this;
  }
  get empty() { return !this.P.length; }
  build() {
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(this.P, 3));
    g.setAttribute('normal', new THREE.Float32BufferAttribute(this.N, 3));
    g.setAttribute('color', new THREE.Float32BufferAttribute(this.C, 3));
    g.setAttribute('glow', new THREE.Float32BufferAttribute(this.G, 1));
    g.computeBoundingSphere(); g.computeBoundingBox();
    return g;
  }
}

// Standard lit material with vertex colours, per-vertex glow, rim light and hit flash.
export function kitMaterial({ rough = 0.55, metal = 0.1, rim = 0.35, rimColor = 0xbfd8ff, flat = false, sway = 0, unique = false } = {}) {
  const m = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: rough, metalness: metal, flatShading: flat });
  const u = { uFlash: { value: 0 }, uFlashCol: { value: new THREE.Color(1, 1, 1) }, uRim: { value: new THREE.Color(rimColor).multiplyScalar(rim) }, uGlow: { value: 1 }, uTime: shared.uTime, uTint: { value: new THREE.Color(1, 1, 1) } };
  m.userData.u = u;
  m.onBeforeCompile = sh => {
    Object.assign(sh.uniforms, u);
    sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\nattribute float glow; varying float vGlow; uniform float uTime;')
      .replace('#include <begin_vertex>', `#include <begin_vertex>\nvGlow = glow;${sway ? `
      float ph = position.x * 0.35 + position.z * 0.27;
      float sw = max(0.0, -glow) ; vGlow = max(glow, 0.0);
      transformed.x += sin(uTime * 1.7 + ph) * ${sway.toFixed(3)} * sw; transformed.z += cos(uTime * 1.3 + ph * 1.3) * ${(sway * 0.7).toFixed(3)} * sw;` : ''}`);
    sh.fragmentShader = sh.fragmentShader.replace('#include <common>', '#include <common>\nvarying float vGlow; uniform float uFlash, uGlow; uniform vec3 uRim, uFlashCol, uTint;')
      .replace('#include <color_fragment>', '#include <color_fragment>\ndiffuseColor.rgb *= uTint;')
      .replace('#include <emissivemap_fragment>', `#include <emissivemap_fragment>
      totalEmissiveRadiance += vColor.rgb * vGlow * uGlow;
      float rimF = 1.0 - saturate(dot(normalize(normal), normalize(vViewPosition)));
      totalEmissiveRadiance += uRim * rimF * rimF * rimF + uFlashCol * uFlash;`);
  };
  m.customProgramCacheKey = () => `kit${sway}${flat}`;
  return m;
}
export const shared = { uTime: { value: 0 } };

export function mesh(geo, mat, cast = true, recv = false) {
  const m = new THREE.Mesh(geo, mat); m.castShadow = cast; m.receiveShadow = recv; return m;
}
