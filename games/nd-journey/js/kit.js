// Small modelling kit: coloured primitives merged into single meshes.
import * as THREE from '../../skyspine/vendor/three.module.min.js';
export { THREE };

const m4 = new THREE.Matrix4(), q = new THREE.Quaternion(), e = new THREE.Euler(), v = new THREE.Vector3(), sc = new THREE.Vector3(), nm = new THREE.Matrix3();
const col = new THREE.Color();
const cache = new Map();
const cached = (k, f) => { let g = cache.get(k); if (!g) { g = f(); if (g.index) g = g.toNonIndexed(); cache.set(k, g); } return g; };

export const G = {
  box: () => cached('box', () => new THREE.BoxGeometry(1, 1, 1)),
  rbox: (r = 0.15) => cached('rbox' + r, () => roundBox(1, 1, 1, r, 3)),
  ball: (d = 1) => cached('ball' + d, () => new THREE.IcosahedronGeometry(1, d)),
  sphere: (w = 12, h = 8) => cached(`s${w}_${h}`, () => new THREE.SphereGeometry(1, w, h)),
  hemi: (w = 12) => cached('hemi' + w, () => new THREE.SphereGeometry(1, w, 6, 0, Math.PI * 2, 0, Math.PI / 2)),
  cyl: (t = 1, b = 1, n = 10) => cached(`c${t}_${b}_${n}`, () => new THREE.CylinderGeometry(t, b, 1, n)),
  cone: (n = 10) => cached('cone' + n, () => new THREE.ConeGeometry(1, 1, n)),
  torus: (t = 0.25, n = 16, arc = Math.PI * 2) => cached(`t${t}_${n}_${arc}`, () => new THREE.TorusGeometry(1, t, 8, n, arc)),
  capsule: (r, l) => cached(`cap${r}_${l}`, () => new THREE.CapsuleGeometry(r, l, 4, 10)),
  octa: () => cached('octa', () => new THREE.OctahedronGeometry(1, 0)),
  dode: () => cached('dode', () => new THREE.DodecahedronGeometry(1, 0)),
  lathe: (key, pts, n = 14) => cached('lathe' + key, () => new THREE.LatheGeometry(pts.map(p => new THREE.Vector2(p[0], p[1])), n)),
};

// Box with rounded edges, smooth normals.
export function roundBox(w, h, d, r, seg = 3) {
  const n = seg * 2 + 1;
  const g = new THREE.BoxGeometry(1, 1, 1, n, n, n).toNonIndexed();
  const p = g.attributes.position, nr = g.attributes.normal;
  const half = [w / 2, h / 2, d / 2];
  const map = (u, hf) => { // u in -0.5..0.5 → concentrate segments at the corners
    const t = Math.round((u + 0.5) * n); // 0..n
    if (t <= seg) { const a = (1 - t / seg) * Math.PI / 4; return -(hf - r) - Math.tan(a) * r; }
    const a = ((t - seg - 1) / seg) * Math.PI / 4; return (hf - r) + Math.tan(a) * r;
  };
  const a = [0, 0, 0], c = [0, 0, 0];
  for (let i = 0; i < p.count; i++) {
    a[0] = map(p.getX(i), half[0]); a[1] = map(p.getY(i), half[1]); a[2] = map(p.getZ(i), half[2]);
    let l = 0;
    for (let k = 0; k < 3; k++) { c[k] = Math.max(-(half[k] - r), Math.min(half[k] - r, a[k])); l += (a[k] - c[k]) ** 2; }
    l = Math.sqrt(l) || 1;
    const nx = (a[0] - c[0]) / l, ny = (a[1] - c[1]) / l, nz = (a[2] - c[2]) / l;
    p.setXYZ(i, c[0] + nx * r, c[1] + ny * r, c[2] + nz * r); nr.setXYZ(i, nx, ny, nz);
  }
  return g;
}

export class Kit {
  constructor() { this.pos = []; this.nor = []; this.col = []; this.stack = [new THREE.Matrix4()]; }
  get M() { return this.stack[this.stack.length - 1]; }
  push(x = 0, y = 0, z = 0, ry = 0, rx = 0, rz = 0, s = 1) {
    const m = new THREE.Matrix4().compose(v.set(x, y, z), q.setFromEuler(e.set(rx, ry, rz, 'YXZ')), sc.setScalar(s));
    this.stack.push(this.M.clone().multiply(m)); return this;
  }
  pop() { this.stack.pop(); return this; }
  // add(geometry, colour, x,y,z, sx,sy,sz, rx,ry,rz)
  add(g, color, x = 0, y = 0, z = 0, sx = 1, sy = sx, sz = sx, rx = 0, ry = 0, rz = 0) {
    m4.compose(v.set(x, y, z), q.setFromEuler(e.set(rx, ry, rz, 'YXZ')), sc.set(sx, sy, sz)).premultiply(this.M);
    nm.getNormalMatrix(m4);
    const P = g.attributes.position, N = g.attributes.normal;
    const fn = typeof color === 'function' ? color : null;
    if (!fn) col.set(color);
    for (let i = 0; i < P.count; i++) {
      v.fromBufferAttribute(P, i);
      if (fn) col.set(fn(v, i));
      v.applyMatrix4(m4); this.pos.push(v.x, v.y, v.z);
      v.fromBufferAttribute(N, i).applyMatrix3(nm).normalize(); this.nor.push(v.x, v.y, v.z);
      this.col.push(col.r, col.g, col.b);
    }
    return this;
  }
  box(c, x, y, z, w, h, d, rx, ry, rz) { return this.add(G.box(), c, x, y, z, w, h, d, rx, ry, rz); }
  rbox(c, x, y, z, w, h, d, r = 0.08, rx = 0, ry = 0, rz = 0) {
    const key = `rb${w.toFixed(2)}_${h.toFixed(2)}_${d.toFixed(2)}_${r}`;
    return this.add(cached(key, () => roundBox(w, h, d, Math.min(r, w / 2, h / 2, d / 2), 2)), c, x, y, z, 1, 1, 1, rx, ry, rz);
  }
  ball(c, x, y, z, sx, sy = sx, sz = sx, d = 2) { return this.add(G.ball(d), c, x, y, z, sx, sy, sz); }
  cyl(c, x, y, z, rt, rb, h, n = 12, rx = 0, ry = 0, rz = 0) {
    const k = Math.round(rt / rb * 100) / 100;
    return this.add(G.cyl(k || 0.001, 1, n), c, x, y, z, rb, h, rb, rx, ry, rz);
  }
  cone(c, x, y, z, r, h, n = 10, rx = 0, ry = 0, rz = 0) { return this.add(G.cone(n), c, x, y, z, r, h, r, rx, ry, rz); }
  // A limb from a to b.
  limb(c, a, b, r0, r1 = r0, n = 8) {
    const A = new THREE.Vector3(...a), B = new THREE.Vector3(...b), d = B.clone().sub(A), L = d.length();
    const k = Math.round(r1 / r0 * 100) / 100 || 0.001;
    const g = G.cyl(k, 1, n);
    const mm = new THREE.Matrix4().compose(A.add(B).multiplyScalar(0.5), new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), d.normalize()), new THREE.Vector3(r0, L, r0));
    this.stack.push(this.M.clone().multiply(mm)); this.add(g, c); this.stack.pop();
    return this;
  }
  get empty() { return !this.pos.length; }
  geometry() {
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(this.pos, 3));
    g.setAttribute('normal', new THREE.Float32BufferAttribute(this.nor, 3));
    g.setAttribute('color', new THREE.Float32BufferAttribute(this.col, 3));
    g.computeBoundingSphere();
    return g;
  }
  mesh(mat) { return new THREE.Mesh(this.geometry(), mat); }
}

// Soft lit material with a coloured rim, shared look for the whole cast.
export const shared = { uRim: { value: new THREE.Color('#ff9ad5') }, uRimK: { value: 0.55 }, uTime: { value: 0 } };
export function litMaterial(o = {}) {
  const m = new THREE.MeshLambertMaterial({ vertexColors: true, ...o });
  m.onBeforeCompile = sh => {
    sh.uniforms.uRim = shared.uRim; sh.uniforms.uRimK = shared.uRimK;
    sh.fragmentShader = 'uniform vec3 uRim; uniform float uRimK;\n' + sh.fragmentShader.replace('#include <opaque_fragment>',
      `{ float fr = 1.0 - max(dot(normalize(normal), normalize(vViewPosition)), 0.0);
         outgoingLight += uRim * (smoothstep(0.55, 0.95, fr) * uRimK) * (0.35 + 0.65 * diffuseColor.rgb); }
       #include <opaque_fragment>`);
  };
  m.customProgramCacheKey = () => 'lit';
  return m;
}

export function canvasTex(w, h, draw, srgb = true) {
  const c = document.createElement('canvas'); c.width = w; c.height = h;
  draw(c.getContext('2d'), w, h);
  const t = new THREE.CanvasTexture(c);
  if (srgb) t.colorSpace = THREE.SRGBColorSpace;
  return t;
}

let glow;
export function glowTex() {
  return glow ??= canvasTex(128, 128, (g, w) => {
    const r = g.createRadialGradient(w / 2, w / 2, 0, w / 2, w / 2, w / 2);
    r.addColorStop(0, 'rgba(255,255,255,1)'); r.addColorStop(0.2, 'rgba(255,255,255,.55)'); r.addColorStop(0.5, 'rgba(255,255,255,.14)'); r.addColorStop(1, 'rgba(255,255,255,0)');
    g.fillStyle = r; g.fillRect(0, 0, w, w);
  });
}
export function glowSprite(color, size, opacity = 1) {
  const s = new THREE.Sprite(new THREE.SpriteMaterial({ map: glowTex(), color, transparent: true, opacity, blending: THREE.AdditiveBlending, depthWrite: false, fog: false }));
  s.scale.setScalar(size); return s;
}
