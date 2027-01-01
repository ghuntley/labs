// Procedural modelling kit. Every part is baked into one non-indexed,
// vertex-coloured geometry with a per-vertex (roughness, metalness, glow).
import * as THREE from 'three';

const _m = new THREE.Matrix4(), _q = new THREE.Quaternion(), _e = new THREE.Euler(), _v = new THREE.Vector3(), _s = new THREE.Vector3();
const _c = new THREE.Color(), _n = new THREE.Matrix3();
const cache = new Map();

export function rng(seed = 1) {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function flat(g) {
  const out = g.index ? g.toNonIndexed() : g;
  if (!out.attributes.normal) out.computeVertexNormals();
  return out;
}
function cached(key, make) {
  let g = cache.get(key);
  if (!g) { g = flat(make()); cache.set(key, g); }
  return g;
}

// Chamfered box centred on the origin.
export function bevelBox(w, h, d, b) {
  b = Math.min(b, w / 2.01, h / 2.01, d / 2.01);
  return cached(`bb${w},${h},${d},${b}`, () => {
    const X = w / 2, Y = h / 2, Z = d / 2, x = X - b, y = Y - b, z = Z - b;
    const P = [];
    const quad = (a, bb, c, dd) => P.push(...a, ...bb, ...c, ...a, ...c, ...dd);
    const tri = (a, bb, c) => P.push(...a, ...bb, ...c);
    // faces
    quad([X, -y, z], [X, -y, -z], [X, y, -z], [X, y, z]);
    quad([-X, -y, -z], [-X, -y, z], [-X, y, z], [-X, y, -z]);
    quad([-x, Y, z], [x, Y, z], [x, Y, -z], [-x, Y, -z]);
    quad([-x, -Y, -z], [x, -Y, -z], [x, -Y, z], [-x, -Y, z]);
    quad([-x, -y, Z], [x, -y, Z], [x, y, Z], [-x, y, Z]);
    quad([x, -y, -Z], [-x, -y, -Z], [-x, y, -Z], [x, y, -Z]);
    for (const sx of [1, -1]) for (const sy of [1, -1]) {
      const f = sx * sy > 0 ? quad : (a, bb, c, dd) => quad(dd, c, bb, a);
      f([sx * X, sy * y, z], [sx * X, sy * y, -z], [sx * x, sy * Y, -z], [sx * x, sy * Y, z]);
    }
    for (const sx of [1, -1]) for (const sz of [1, -1]) {
      const f = sx * sz > 0 ? quad : (a, bb, c, dd) => quad(dd, c, bb, a);
      f([sx * X, -y, sz * z], [sx * X, y, sz * z], [sx * x, y, sz * Z], [sx * x, -y, sz * Z]);
    }
    for (const sy of [1, -1]) for (const sz of [1, -1]) {
      const f = sy * sz > 0 ? quad : (a, bb, c, dd) => quad(dd, c, bb, a);
      f([-x, sy * y, sz * Z], [x, sy * y, sz * Z], [x, sy * Y, sz * z], [-x, sy * Y, sz * z]);
    }
    for (const sx of [1, -1]) for (const sy of [1, -1]) for (const sz of [1, -1]) {
      const a = [sx * X, sy * y, sz * z], bb = [sx * x, sy * Y, sz * z], c = [sx * x, sy * y, sz * Z];
      if (sx * sy * sz > 0) tri(a, bb, c); else tri(a, c, bb);
    }
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(P, 3));
    g.computeVertexNormals();
    return g;
  });
}

export class Kit {
  constructor() {
    this.p = []; this.n = []; this.c = []; this.s = [];
    this.stack = [new THREE.Matrix4()];
    this.mat = [0.6, 0.1, 0];
    this.ao = 0; // height over which vertex colour darkens toward the ground
  }
  get M() { return this.stack[this.stack.length - 1]; }
  // Surface: roughness, metalness, glow.
  surf(r = 0.6, m = 0.1, glow = 0) { this.mat = [r, m, glow]; return this; }
  paint() { return this.surf(0.48, 0.15); }
  metal() { return this.surf(0.32, 0.75); }
  matte() { return this.surf(0.85, 0); }
  glow(k = 1.5) { return this.surf(0.5, 0, k); }
  push(x = 0, y = 0, z = 0, ry = 0, rx = 0, rz = 0, s = 1) {
    _m.compose(_v.set(x, y, z), _q.setFromEuler(_e.set(rx, ry, rz, 'YXZ')), typeof s === 'number' ? _s.set(s, s, s) : _s.set(...s));
    this.stack.push(this.M.clone().multiply(_m));
    return this;
  }
  pop() { this.stack.pop(); return this; }
  add(g, color, x = 0, y = 0, z = 0, sx = 1, sy = 1, sz = 1, rx = 0, ry = 0, rz = 0) {
    g = flat(g);
    const m = this.M.clone().multiply(_m.compose(_v.set(x, y, z), _q.setFromEuler(_e.set(rx, ry, rz, 'YXZ')), _s.set(sx, sy, sz)));
    _n.getNormalMatrix(m);
    const pos = g.attributes.position, nor = g.attributes.normal, col = g.attributes.color, sm = g.attributes.surf;
    _c.set(color);
    const flip = sx * sy * sz < 0;
    for (let i = 0; i < pos.count; i++) {
      const j = flip ? i - (i % 3) + [0, 2, 1][i % 3] : i;
      _v.fromBufferAttribute(pos, j).applyMatrix4(m);
      this.p.push(_v.x, _v.y, _v.z);
      let k = 1;
      if (this.ao && !this.mat[2]) k = 0.62 + 0.38 * Math.min(1, Math.max(0, _v.y / this.ao));
      _v.fromBufferAttribute(nor, j).applyMatrix3(_n).normalize();
      this.n.push(_v.x, _v.y, _v.z);
      if (col) this.c.push(col.getX(j) * _c.r * k, col.getY(j) * _c.g * k, col.getZ(j) * _c.b * k);
      else this.c.push(_c.r * k, _c.g * k, _c.b * k);
      if (sm) this.s.push(sm.getX(j), sm.getY(j), sm.getZ(j)); else this.s.push(...this.mat);
    }
    return this;
  }
  // Boxes are placed by their base centre (y = bottom).
  box(w, h, d, x, y, z, color, b = 0.04, ry = 0) {
    const g = b > 0 ? bevelBox(w, h, d, b) : cached('box', () => new THREE.BoxGeometry(1, 1, 1));
    return b > 0 ? this.add(g, color, x, y + h / 2, z, 1, 1, 1, 0, ry) : this.add(g, color, x, y + h / 2, z, w, h, d, 0, ry);
  }
  // Centred box with free rotation.
  cbox(w, h, d, x, y, z, color, rx = 0, ry = 0, rz = 0, b = 0) {
    if (b > 0) return this.add(bevelBox(w, h, d, b), color, x, y, z, 1, 1, 1, rx, ry, rz);
    return this.add(cached('box', () => new THREE.BoxGeometry(1, 1, 1)), color, x, y, z, w, h, d, rx, ry, rz);
  }
  // Vertical cylinder by base centre.
  cyl(rt, rb, h, x, y, z, color, seg = 12) {
    const g = cached(`c${rt},${rb},${seg}`, () => new THREE.CylinderGeometry(rt, rb, 1, seg));
    return this.add(g, color, x, y + h / 2, z, 1, h, 1);
  }
  // Centred cylinder along an axis.
  ccyl(r, h, x, y, z, color, axis = 'y', seg = 12, r2 = r) {
    const g = cached(`c${r},${r2},${seg}`, () => new THREE.CylinderGeometry(r, r2, 1, seg));
    return this.add(g, color, x, y, z, 1, h, 1, axis === 'z' ? Math.PI / 2 : 0, 0, axis === 'x' ? -Math.PI / 2 : 0);
  }
  ball(r, x, y, z, color, sx = 1, sy = 1, sz = 1, det = 1) {
    const g = cached(`s${det}`, () => {
      const s = new THREE.SphereGeometry(1, 6 + det * 6, 4 + det * 4);
      return s;
    });
    return this.add(g, color, x, y, z, r * sx, r * sy, r * sz);
  }
  rock(r, x, y, z, color, sx = 1, sy = 1, sz = 1, seed = 0, det = 0) {
    const g = cached(`r${seed % 6},${det}`, () => rockGeo(seed % 6, det));
    return this.add(g, color, x, y, z, r * sx, r * sy, r * sz, 0, seed * 1.7);
  }
  torus(r, t, x, y, z, color, axis = 'y', seg = 16, arc = Math.PI * 2) {
    const g = cached(`t${r},${t},${seg},${arc}`, () => new THREE.TorusGeometry(r, t, 6, seg, arc));
    return this.add(g, color, x, y, z, 1, 1, 1, axis === 'y' ? Math.PI / 2 : 0, axis === 'x' ? Math.PI / 2 : 0, 0);
  }
  lathe(pts, x, y, z, color, seg = 16, a0 = 0, al = Math.PI * 2) {
    const g = new THREE.LatheGeometry(pts.map(([r, h]) => new THREE.Vector2(r, h)), seg, a0, al);
    return this.add(g, color, x, y, z);
  }
  // Beam between two points.
  beam(a, b, t, color, round = false, t2 = t) {
    const A = new THREE.Vector3(...a), B = new THREE.Vector3(...b), d = B.clone().sub(A), len = d.length();
    const q = new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), d.normalize());
    const m = new THREE.Matrix4().compose(A.add(B).multiplyScalar(0.5), q, new THREE.Vector3(t, len, t2));
    this.stack.push(this.M.clone().multiply(m));
    const g = round ? cached('rc', () => new THREE.CylinderGeometry(0.5, 0.5, 1, 6, 1, true)) : cached('box', () => new THREE.BoxGeometry(1, 1, 1));
    this.add(g, color);
    return this.pop();
  }
  pipe(pts, r, color, seg = 6) {
    const curve = new THREE.CatmullRomCurve3(pts.map((p) => new THREE.Vector3(...p)), false, 'catmullrom', 0.2);
    return this.add(new THREE.TubeGeometry(curve, pts.length * 4, r, seg), color);
  }
  // Extrude a 2D outline [[x,y],...] along z, centred.
  prism(pts, depth, x, y, z, color, b = 0, ry = 0, rx = 0) {
    const shape = new THREE.Shape(pts.map(([a, c]) => new THREE.Vector2(a, c)));
    const g = new THREE.ExtrudeGeometry(shape, { depth: Math.max(0.001, depth - 2 * b), bevelEnabled: b > 0, bevelSize: b, bevelThickness: b, bevelSegments: 1, bevelOffset: -b * 0.5, curveSegments: 6 });
    g.translate(0, 0, -(depth - 2 * b) / 2);
    return this.add(g, color, x, y, z, 1, 1, 1, rx, ry, 0);
  }
  // Lofted hull through cross-sections: [{x, pts:[[z,y],...]}] with equal counts.
  loft(sections, color, cap = true) {
    const P = [], n = sections[0].pts.length;
    const v = (s, i) => [s.x, s.pts[i % n][1], s.pts[i % n][0]];
    const idx = [];
    for (const s of sections) for (let i = 0; i < n; i++) P.push(...v(s, i));
    for (let k = 0; k < sections.length - 1; k++) for (let i = 0; i < n; i++) {
      const a = k * n + i, b = k * n + ((i + 1) % n), c = a + n, d = b + n;
      idx.push(a, c, b, b, c, d);
    }
    if (cap) for (const [k, f] of [[0, 0], [sections.length - 1, 1]]) {
      const s = sections[k], ci = P.length / 3;
      P.push(s.x, s.pts.reduce((t, p) => t + p[1], 0) / n, s.pts.reduce((t, p) => t + p[0], 0) / n);
      for (let i = 0; i < n; i++) P.push(...v(s, i));
      for (let i = 0; i < n; i++) f ? idx.push(ci, ci + 1 + ((i + 1) % n), ci + 1 + i) : idx.push(ci, ci + 1 + i, ci + 1 + ((i + 1) % n));
    }
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(P, 3));
    g.setIndex(idx);
    g.computeVertexNormals();
    // Ensure outward winding.
    const pos = g.attributes.position, nor = g.attributes.normal;
    g.computeBoundingBox();
    const ctr = g.boundingBox.getCenter(new THREE.Vector3());
    let dot = 0;
    for (let i = 0; i < pos.count; i++) dot += (pos.getY(i) - ctr.y) * nor.getY(i) + (pos.getZ(i) - ctr.z) * nor.getZ(i);
    if (dot < 0) {
      for (let i = 0; i < idx.length; i += 3) [idx[i + 1], idx[i + 2]] = [idx[i + 2], idx[i + 1]];
      g.setIndex(idx); g.computeVertexNormals();
    }
    return this.add(g, color);
  }
  build() {
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(this.p, 3));
    g.setAttribute('normal', new THREE.Float32BufferAttribute(this.n, 3));
    g.setAttribute('color', new THREE.Float32BufferAttribute(this.c, 3));
    g.setAttribute('surf', new THREE.Float32BufferAttribute(this.s, 3));
    g.computeBoundingSphere();
    g.computeBoundingBox();
    return g;
  }
}

export function rockGeo(seed, det = 0) {
  const g = new THREE.IcosahedronGeometry(1, shared.lite ? 0 : det);
  const r = rng(seed * 977 + 13), p = g.attributes.position, seen = new Map();
  for (let i = 0; i < p.count; i++) {
    const k = `${p.getX(i).toFixed(3)},${p.getY(i).toFixed(3)},${p.getZ(i).toFixed(3)}`;
    if (!seen.has(k)) seen.set(k, 0.72 + r() * 0.5);
    const s = seen.get(k);
    p.setXYZ(i, p.getX(i) * s, Math.max(-0.6, p.getY(i) * s), p.getZ(i) * s);
  }
  g.deleteAttribute('normal');
  g.computeVertexNormals();
  return g;
}

// Shared physically based material driven by the baked surface channel.
export const shared = { uTime: { value: 0 }, uGlow: { value: 1 }, lite: false };
export function surfaceMaterial({ sway = false, instGlow = false, coat = false, ...o } = {}) {
  if (shared.lite) {
    const m = new THREE.MeshLambertMaterial({ vertexColors: true, ...o });
    m.onBeforeCompile = (sh) => {
      sh.uniforms.uGlow = shared.uGlow;
      sh.vertexShader = sh.vertexShader.replace('#include <common>', `#include <common>
attribute vec3 surf; varying float vGlow; ${instGlow ? 'attribute float iglow;' : ''}`)
        .replace('#include <begin_vertex>', `#include <begin_vertex>
vGlow = surf.z${instGlow ? ' * iglow' : ''};`);
      sh.fragmentShader = sh.fragmentShader.replace('#include <common>', '#include <common>\nvarying float vGlow; uniform float uGlow;')
        .replace('#include <emissivemap_fragment>', '#include <emissivemap_fragment>\ntotalEmissiveRadiance += vColor.rgb * vGlow * uGlow;');
    };
    m.customProgramCacheKey = () => `lite${instGlow}`;
    return m;
  }
  const base = { vertexColors: true, roughness: 1, metalness: shared.lite ? 0.15 : 1, ...o };
  const m = coat && !shared.lite ? new THREE.MeshPhysicalMaterial({ ...base, clearcoat: 1, clearcoatRoughness: 0.06 }) : new THREE.MeshStandardMaterial(base);
  m.onBeforeCompile = (sh) => {
    sh.uniforms.uTime = shared.uTime;
    sh.uniforms.uGlow = shared.uGlow;
    sh.vertexShader = sh.vertexShader
      .replace('#include <common>', `#include <common>
attribute vec3 surf; varying vec3 vSurf; uniform float uTime;
${instGlow ? 'attribute float iglow;' : ''}`)
      .replace('#include <begin_vertex>', `#include <begin_vertex>
vSurf = surf;
${instGlow ? 'vSurf.z *= iglow;' : ''}
${sway ? `{ vec4 wp = modelMatrix * instanceMatrix * vec4(position,1.);
  float k = max(position.y - .4, 0.) * .035;
  transformed.x += sin(uTime*1.7 + wp.x*.35 + wp.z*.2) * k; transformed.z += cos(uTime*1.3 + wp.z*.4) * k*.6; }` : ''}`);
    sh.fragmentShader = sh.fragmentShader
      .replace('#include <common>', '#include <common>\nvarying vec3 vSurf; uniform float uGlow;')
      .replace('#include <roughnessmap_fragment>', 'float roughnessFactor = vSurf.x * roughness;')
      .replace('#include <metalnessmap_fragment>', 'float metalnessFactor = vSurf.y * metalness;')
      .replace('#include <emissivemap_fragment>', '#include <emissivemap_fragment>\ntotalEmissiveRadiance += vColor.rgb * vSurf.z * uGlow;');
  };
  m.customProgramCacheKey = () => `surf${sway}${instGlow}`;
  return m;
}
