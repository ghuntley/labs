// Projected figures of light, and the carp in the garden ponds.
import * as THREE from '../three.js';
import { U } from '../materials.js';

// Collects transformed pieces into one geometry. `aT` carries a per-piece tint and glow.
class Parts {
  constructor() { this.P = []; this.N = []; this.C = []; this.I = []; this.n = 0; }
  add(geo, { p = [0, 0, 0], r = [0, 0, 0], s = [1, 1, 1], c = [1, 1, 1], k = 1, m } = {}) {
    const M = m || new THREE.Matrix4().compose(new THREE.Vector3(...p), new THREE.Quaternion().setFromEuler(new THREE.Euler(...r)), new THREE.Vector3(...(typeof s === 'number' ? [s, s, s] : s)));
    const NM = new THREE.Matrix3().getNormalMatrix(M), a = geo.attributes, v = new THREE.Vector3();
    for (let i = 0; i < a.position.count; i++) {
      v.fromBufferAttribute(a.position, i).applyMatrix4(M); this.P.push(v.x, v.y, v.z);
      v.fromBufferAttribute(a.normal, i).applyMatrix3(NM).normalize(); this.N.push(v.x, v.y, v.z);
      const cc = typeof c === 'function' ? c(a.position.getX(i), a.position.getY(i), a.position.getZ(i)) : c;
      this.C.push(cc[0], cc[1], cc[2], k);
    }
    if (geo.index) for (const i of geo.index.array) this.I.push(i + this.n); else for (let i = 0; i < a.position.count; i++) this.I.push(i + this.n);
    this.n += a.position.count; geo.dispose(); return this;
  }
  // a rod from a to b
  rod(a, b, r, o = {}, seg = 6) {
    const A = new THREE.Vector3(...a), B = new THREE.Vector3(...b), d = B.clone().sub(A), l = d.length();
    const m = new THREE.Matrix4().compose(A.add(B).multiplyScalar(0.5), new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), d.normalize()), new THREE.Vector3(1, 1, 1));
    return this.add(new THREE.CylinderGeometry(r, r, l, seg, 1, true), { ...o, m });
  }
  build() {
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(this.P, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(this.N, 3)); g.setAttribute('aT', new THREE.Float32BufferAttribute(this.C, 4));
    g.setIndex(this.I); g.computeBoundingSphere(); return g;
  }
}

// A surface over a grid: f(u,v) -> [x,y,z]
function sheet(nu, nv, f) {
  const P = [], I = [];
  for (let j = 0; j <= nv; j++) for (let i = 0; i <= nu; i++) P.push(...f(i / nu, j / nv));
  for (let j = 0; j < nv; j++) for (let i = 0; i < nu; i++) { const a = j * (nu + 1) + i, b = a + nu + 1; I.push(a, b, a + 1, a + 1, b, b + 1); }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); g.setIndex(I); g.computeVertexNormals(); return g;
}
const lathe = (pts, seg = 24) => new THREE.LatheGeometry(pts.map(p => new THREE.Vector2(p[0], p[1])), seg);
const tube = (pts, r, seg = 48, rad = 6, closed = false) => new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts.map(p => new THREE.Vector3(...p)), closed), seg, r, rad, closed);

// A carp two units long, nose toward +z. Fins are marked with a lower glow so the shader can treat them apart.
function carp(B, { body = [1, 1, 1], fin = [1, 1, 1], detail = 1, long = 1 } = {}) {
  const prof = t => { // t 0 nose .. 1 tail root
    const w = Math.sin(Math.PI * Math.min(1, 0.08 + t * 0.95)) ** 0.8;
    return [0.2 * w * (1 - 0.45 * t) + 0.025, 0.27 * w * (1 - 0.3 * t) + 0.04];
  };
  const z = t => 1 - t * 1.7;
  B.add(sheet(Math.round(16 * detail) + 4, Math.round(24 * detail) + 6, (u, v) => {
    const a = u * Math.PI * 2, [w, h] = prof(v), cap = v < 0.04 ? Math.sqrt(v / 0.04) : 1;
    return [Math.cos(a) * w * cap, Math.sin(a) * h * cap * (Math.sin(a) < 0 ? 0.85 : 1) + 0.03 * Math.sin(v * 3), z(v)];
  }), { c: body, k: 1 });
  const F = { c: fin, k: 0.5 };
  // forked tail
  B.add(sheet(8, 10, (u, v) => { const s = u * 2 - 1, l = (0.45 + 0.35 * Math.abs(s) ** 1.5) * long; return [Math.sin(v * 3 + s) * 0.03 * v, s * (0.06 + v * 0.36 * long), -0.66 - v * l]; }), F);
  // dorsal
  B.add(sheet(10, 4, (u, v) => { const t = 0.3 + u * 0.42, h = prof(t)[1]; return [0, h * 0.9 + v * (0.2 - u * 0.1) * long * Math.sin(Math.min(1, u * 4) * 1.57), z(t) - v * 0.12]; }), F);
  for (const s of [-1, 1]) {
    // pectoral and pelvic fins
    for (const [t, L, sp] of [[0.27, 0.42, 1], [0.55, 0.26, 0.7]]) B.add(sheet(6, 6, (u, v) => {
      const [w, h] = prof(t), a = (u - 0.5) * 1.3, l = L * long * v * (0.6 + 0.4 * Math.cos(a * 1.5));
      return [s * (w * 0.8 + Math.cos(a) * l * 0.8 * sp), -h * 0.55 - l * 0.35, z(t) - l * (0.6 + Math.sin(a) * 0.7)];
    }), F);
    if (detail > 0.6) B.add(tube([[s * 0.06, -0.06, 0.95], [s * 0.14, -0.1, 1.0], [s * 0.2, -0.16, 0.94]], 0.008, 6, 4), F); // barbels
  }
  return B;
}

function shape(kind, r) {
  const B = new Parts(), W = [1, 1, 1], warm = [1.6, 1.5, 1.2];
  const TAU = Math.PI * 2;
  switch (kind) {
    case 'fish': { const C = carp(new Parts(), { long: 1.5, fin: [1.5, 1.3, 1.1] }); for (let i = 0; i < C.P.length; i += 3) { C.P[i] *= 1.5; C.P[i + 1] *= 1.5; C.P[i + 2] *= 1.25; } return C.build(); }
    case 'knot': {
      B.add(new THREE.TorusKnotGeometry(1, 0.16, 160, 12));
      for (let i = 0; i < 3; i++) B.add(new THREE.TorusGeometry(1.55 + i * 0.12, 0.012, 4, 96, TAU * (0.55 + i * 0.12)), { r: [i * 1.1, i * 0.7, 0], c: warm });
      break;
    }
    case 'dna': {
      const at = (t, s) => [Math.cos(t * 12 + s) * 0.5, t * 3 - 1.5, Math.sin(t * 12 + s) * 0.5];
      for (const s of [0, Math.PI]) B.add(tube(Array.from({ length: 60 }, (_, i) => at(i / 59, s)), 0.045, 120, 8));
      for (let i = 0; i <= 36; i++) {
        const t = i / 36, a = at(t, 0), b = at(t, Math.PI), m = [0, a[1], 0];
        B.rod(a, m, 0.018, { c: i % 3 ? W : [1.8, 0.8, 1.6] }); B.rod(m, b, 0.018, { c: i % 2 ? [0.8, 1.4, 1.6] : warm });
        B.add(new THREE.SphereGeometry(0.07, 10, 8), { p: a }); B.add(new THREE.SphereGeometry(0.07, 10, 8), { p: b });
      }
      break;
    }
    case 'castle': {
      const tower = (x, z, h, rad) => {
        B.add(lathe([[rad * 1.25, 0], [rad, 0.2], [rad * 0.95, h - 0.15], [rad * 1.2, h - 0.08], [rad * 1.2, h + 0.05], [rad, h + 0.05]], 14), { p: [x, 0, z] });
        B.add(lathe([[rad * 1.35, h + 0.05], [rad * 0.8, h + 0.25], [rad * 0.35, h + 0.55], [0, h + 0.9]], 14), { p: [x, 0, z], c: [1.5, 1.6, 1.2] });
        B.rod([x, h + 0.85, z], [x, h + 1.15, z], 0.012, { c: warm });
        B.add(sheet(4, 1, (u, v) => [x + u * 0.25, h + 1.13 - v * 0.1 * (1 - u) - u * 0.05, z + Math.sin(u * 5) * 0.02]), { c: warm, k: 2 });
        for (let i = 0; i < 3; i++) { const a = i * 2.1 + x; B.add(new THREE.BoxGeometry(0.05, 0.12, 0.05), { p: [x + Math.cos(a) * rad, h * (0.4 + i * 0.18), z + Math.sin(a) * rad], c: [3, 3, 2], k: 3 }); }
      };
      tower(0, 0, 1.5, 0.3); tower(0.25, -0.2, 1.9, 0.14);
      const C = [[0.8, 0.6], [-0.8, 0.6], [-0.8, -0.6], [0.8, -0.6]];
      C.forEach(([x, z], i) => {
        tower(x, z, 0.9 + (i % 2) * 0.2, 0.17);
        const [x2, z2] = C[(i + 1) % 4], l = Math.hypot(x2 - x, z2 - z), ry = -Math.atan2(z2 - z, x2 - x);
        B.add(new THREE.BoxGeometry(l, 0.5, 0.1), { p: [(x + x2) / 2, 0.25, (z + z2) / 2], r: [0, ry, 0], k: 0.7 });
        for (let j = 1; j < 9; j++) B.add(new THREE.BoxGeometry(0.09, 0.09, 0.12), { p: [x + (x2 - x) * j / 9, 0.54, z + (z2 - z) * j / 9], r: [0, ry, 0] });
      });
      B.add(lathe([[0, -0.7], [0.5, -0.45], [1.0, -0.15], [1.25, 0], [0, 0]], 9), { k: 0.6, s: [1, 1, 0.85] }); // floating rock
      break;
    }
    case 'city': {
      for (let i = -4; i <= 4; i++) for (let j = -4; j <= 4; j++) {
        const d = Math.hypot(i, j) / 4.5; if (d > 1 || r() < 0.25) continue;
        const h = (0.15 + r() * 0.5 + (1 - d) ** 2 * 1.3), x = i * 0.24, z = j * 0.24, w = r.range(0.12, 0.19), y0 = -0.6;
        B.add(new THREE.BoxGeometry(w, h, w), { p: [x, y0 + h / 2, z], k: 0.8 });
        if (h > 0.8) { B.add(new THREE.BoxGeometry(w * 0.6, h * 0.25, w * 0.6), { p: [x, y0 + h * 1.12, z] }); B.rod([x, y0 + h * 1.2, z], [x, y0 + h * 1.5, z], 0.01, { c: warm, k: 2 }); }
      }
      B.add(new THREE.CylinderGeometry(1.2, 1.2, 0.03, 40), { p: [0, -0.62, 0], k: 0.5 });
      B.add(new THREE.TorusGeometry(1.25, 0.015, 4, 64), { p: [0, -0.6, 0], r: [Math.PI / 2, 0, 0], k: 2 });
      break;
    }
    case 'ball': {
      B.add(new THREE.SphereGeometry(0.85, 32, 20), { k: 0.8 });
      for (let i = -2; i <= 2; i++) { const y = i * 0.3, rr = Math.sqrt(0.87 ** 2 - y * y); B.add(new THREE.TorusGeometry(rr, 0.012, 4, 48), { p: [0, y, 0], r: [Math.PI / 2, 0, 0], k: 1.8 }); }
      for (let i = 0; i < 4; i++) B.add(new THREE.TorusGeometry(0.87, 0.012, 4, 48), { r: [0, i * Math.PI / 4, 0], k: 1.8 });
      B.add(new THREE.RingGeometry(1.15, 1.6, 64, 1), { r: [1.2, 0, 0], k: 0.5 });
      B.add(new THREE.TorusGeometry(1.6, 0.02, 4, 64), { r: [1.2, 0, 0], k: 2, c: warm });
      B.add(new THREE.SphereGeometry(0.14, 12, 8), { p: [1.6, 0.3, 0.2], c: warm, k: 1.5 });
      break;
    }
    case 'spindle': {
      const X = [0, 0, Math.PI / 2];
      B.add(lathe([[0, -3], [0.25, -2.8], [0.6, -2.2], [0.9, -1.5], [1, -1], [1, 1], [0.9, 1.5], [0.6, 2.2], [0.3, 2.7], [0.12, 3.3], [0, 3.7]], 36), { r: X, k: 0.8 });
      for (let i = -5; i <= 5; i++) { const x = i * 0.45, a = Math.abs(x), rr = a <= 1 ? 1.02 : a <= 1.5 ? 1.02 - (a - 1) * 0.2 : 0.92 - (a - 1.5) * 0.43; B.add(new THREE.TorusGeometry(rr, 0.02, 4, 40), { p: [x, 0, 0], r: [0, Math.PI / 2, 0], k: 1.8 }); }
      for (let i = 0; i < 8; i++) { const a = i / 8 * TAU; B.rod([-1, Math.cos(a) * 1.02, Math.sin(a) * 1.02], [1, Math.cos(a) * 1.02, Math.sin(a) * 1.02], 0.015, { k: 1.6 }); }
      B.add(new THREE.TorusGeometry(1.5, 0.05, 6, 64), { p: [2.6, 0, 0], r: [0, Math.PI / 2, 0], c: warm, k: 1.5 });
      for (let i = 0; i < 6; i++) { const a = i / 6 * TAU; B.rod([2.6, 0, 0], [2.6, Math.cos(a) * 1.5, Math.sin(a) * 1.5], 0.02, { c: warm }); }
      B.add(new THREE.TorusGeometry(3.9, 0.015, 4, 96), { r: [Math.PI / 2, 0, 0], k: 1.2 });
      break;
    }
    case 'horror': { // a knot of writhing limbs around a core
      B.add(new THREE.IcosahedronGeometry(0.45, 3), { s: [1, 1.3, 1], k: 1.2 });
      for (let i = 0; i < 11; i++) {
        const a = i / 11 * TAU, up = r.range(-1.2, 1.4), pts = [];
        for (let j = 0; j <= 8; j++) { const t = j / 8, rr = 0.3 + t * 1.1, b = a + Math.sin(t * 4 + i) * 0.6; pts.push([Math.cos(b) * rr, up * t + Math.sin(t * 6 + i * 2) * 0.25, Math.sin(b) * rr]); }
        const g = tube(pts, 0.12, 32, 6), P = g.attributes.position, cur = g.parameters.path;
        for (let j = 0; j <= 32; j++) { const c = cur.getPointAt(j / 32), k = 1 - j / 34; for (let q = 0; q <= 6; q++) { const n = j * 7 + q; P.setXYZ(n, c.x + (P.getX(n) - c.x) * k, c.y + (P.getY(n) - c.y) * k, c.z + (P.getZ(n) - c.z) * k); } }
        B.add(g);
      }
      for (let i = 0; i < 5; i++) B.add(new THREE.SphereGeometry(0.07, 8, 6), { p: [Math.cos(i * 1.3) * 0.42, (i - 2) * 0.15, Math.sin(i * 1.3) * 0.42], c: [3, 2, 1], k: 3 });
      break;
    }
    case 'ruins': { // broken spires of a drowned city
      for (let i = 0; i < 16; i++) {
        const a = r() * TAU, d = Math.sqrt(r()) * 0.8, h = r.range(0.4, 1.8) * (1.2 - d * 0.6), w = r.range(0.06, 0.14), x = Math.cos(a) * d, z = Math.sin(a) * d, tilt = [r.range(-0.2, 0.2), r() * 3, r.range(-0.2, 0.2)];
        B.add(lathe([[w * 1.3, 0], [w, h * 0.3], [w * 0.9, h * 0.6], [w * 0.6, h * 0.62], [w * 0.55, h * 0.85], [w * 0.2, h], [0, h * 1.05]], i % 2 ? 4 : 8), { p: [x, 0, z], r: tilt });
        if (i % 4 === 0) B.add(new THREE.TorusGeometry(0.25, 0.025, 4, 16, Math.PI), { p: [x * 0.6, h * 0.4, z * 0.6], r: [0, a, 0] });
      }
      B.add(new THREE.RingGeometry(0.2, 1.1, 48, 1), { r: [-Math.PI / 2, 0, 0], k: 0.3 });
      B.add(new THREE.TorusGeometry(1.1, 0.012, 4, 64), { r: [Math.PI / 2, 0, 0], k: 1.6 });
      break;
    }
    default: return null;
  }
  return B.build();
}

const SWIM = `vec3 swim(vec3 p, float t, float k){ float s = clamp((0.8-p.z)/2.2,0.0,1.0); p.x += sin(t-s*5.0)*k*(0.06+s*s*1.4); return p; }`;

// Light thrown into the air: bright rims, contour lines over the form, a scan climbing through it and the odd slip.
export function holoMaterial(color, k, { scale = 1, fill = 0.1, swim = 0, writhe = 0, seed = 0, pattern = 0 } = {}) {
  return new THREE.ShaderMaterial({
    transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, side: THREE.DoubleSide,
    uniforms: { uC: { value: new THREE.Color(color) }, uK: { value: k }, uTime: U.uTime, uP: { value: new THREE.Vector4(fill, swim, writhe, seed) }, uS: { value: new THREE.Vector2(scale, pattern) } },
    vertexShader: `attribute vec4 aT; uniform float uTime; uniform vec4 uP; varying vec3 vN, vV, vO, vW; varying vec4 vT; ${SWIM}
      float h(float x){ return fract(sin(x*91.7)*43758.5); }
      void main(){ vec3 p = position; vO = position; vT = aT;
        if (uP.y>0.0) p = swim(p, uTime*4.0+uP.w, uP.y);
        if (uP.z>0.0) { float l = length(p); p += sin(p.yzx*4.0+uTime*vec3(2.1,1.7,2.6))*uP.z*l*l; }
        float slot = floor(uTime*7.0+uP.w), slip = step(0.93, h(slot));
        float band = step(abs(fract(p.y*0.7+h(slot+1.0))-0.5), 0.06);
        p.x += slip*band*0.15;
        vec4 w = modelMatrix*vec4(p,1.0); vW = w.xyz; vN = normalize(mat3(modelMatrix)*normal); vV = cameraPosition-w.xyz; gl_Position = projectionMatrix*viewMatrix*w; }`,
    fragmentShader: `uniform vec3 uC; uniform float uK, uTime; uniform vec4 uP; uniform vec2 uS; varying vec3 vN, vV, vO, vW; varying vec4 vT;
      float h(vec2 p){ return fract(sin(dot(p,vec2(12.9898,78.233)))*43758.5453); }
      float line(float x, float w){ float f = abs(fract(x)-0.5), aa = fwidth(x); return (1.0-smoothstep(w, w+aa, 0.5-f))*(1.0-smoothstep(0.3,0.8,aa)); }
      void main(){ vec3 N = normalize(vN), V = normalize(vV); float nv = abs(dot(N,V));
        float rim = pow(1.0-nv, 2.5);
        float scan = 0.75+0.25*sin(vW.y/uS.x*90.0-uTime*4.0);
        float sw = (fract(vO.y*0.25-uTime*0.25+uP.w)-0.5)*9.0, sweep = exp(-sw*sw);
        float pat = 0.0;
        if (uS.y>1.5) { // windows
          vec2 q = vec2(vO.x+vO.z, vO.y)*vec2(28.0,22.0); vec2 c = floor(q), f = fract(q);
          pat = step(0.55,h(c))*step(0.25,f.x)*step(0.3,f.y)*step(abs(N.y),0.5)*0.9;
        } else if (uS.y>0.5) { // scales
          vec2 q = vec2(vO.z*14.0, atan(vO.y,abs(vO.x)+1e-4)*5.0); q.y += mod(floor(q.x),2.0)*0.5;
          pat = vT.a>0.75 ? smoothstep(0.35,0.5,length(fract(q)-0.5))*0.5 : line(atan(vO.y,vO.z+0.6)*12.0,0.08)*0.6;
        } else pat = line(vO.y*8.0, 0.03)*0.5+line(atan(vO.z,vO.x)*3.82, 0.03)*0.25;
        float flick = 0.92+0.08*sin(uTime*31.0+uP.w)*sin(uTime*17.0);
        vec3 c = uC*vT.rgb;
        vec3 o = c*(uP.x+rim*1.5+pat*0.6+sweep*0.35)*vT.a*scan + mix(c,vec3(1.0),0.6)*pow(rim,3.0)*0.8*vT.a;
        gl_FragColor = vec4(min(o*uK*flick, vec3(30.0)), 1.0); }`,
  });
}

export function hologram(f, r) {
  const g = shape(f.shape, r); if (!g) return null;
  const s = f.s || 1;
  const mat = holoMaterial(f.c || '#40c0ff', (f.i || 1.2) * 0.9, { scale: s, fill: f.fill ?? (f.shape === 'fish' ? 0.3 : 0.1), swim: f.shape === 'fish' ? 0.22 : 0, writhe: f.shape === 'horror' ? 0.08 : 0, seed: r() * 10, pattern: f.shape === 'fish' ? 1 : f.shape === 'city' ? 2 : 0 });
  const o = new THREE.Mesh(g, mat); o.renderOrder = 12; return o;
}

// Carp circling in a pond, one draw for the school.
export function school(f, light, r) {
  const n = f.n || 6, B = carp(new Parts(), { detail: 0.5, long: 0.9 }), g = B.build();
  const ig = new THREE.InstancedBufferGeometry(); ig.index = g.index; for (const k in g.attributes) ig.setAttribute(k, g.attributes[k]);
  const S = []; for (let i = 0; i < n; i++) S.push(i * 1.7 + r(), 0.45 + (i % 6) * 0.1, r.range(0.8, 1.2), r());
  ig.setAttribute('aS', new THREE.InstancedBufferAttribute(new Float32Array(S), 4)); ig.instanceCount = n;
  const m = new THREE.ShaderMaterial({ side: THREE.DoubleSide, uniforms: { uTime: U.uTime, uR: { value: new THREE.Vector2(f.r[0], f.r[1]) }, uL: { value: new THREE.Vector3(...light) } },
    vertexShader: `attribute vec4 aS, aT; uniform float uTime; uniform vec2 uR; varying vec3 vO, vN; varying vec2 vK; ${SWIM}
      vec2 at(float a){ return vec2(cos(a)*uR.x*aS.y+sin(a*2.3+aS.w*6.0)*0.2, sin(a)*uR.y*(0.7+0.3*aS.y)+cos(a*1.7+aS.w*4.0)*0.15); }
      void main(){ float a = uTime*0.22*aS.z+aS.x+sin(uTime*0.3+aS.w*9.0)*0.15; vec2 c = at(a), d = normalize(at(a+0.05)-c);
        vO = position; vK = vec2(aT.a, aS.w);
        vec3 p = swim(position, uTime*5.0*aS.z+aS.w*20.0, 0.16)*(0.2+0.08*aS.w);
        vec3 fw = vec3(d.x,0.0,d.y), rt = vec3(d.y,0.0,-d.x);
        vec3 w = vec3(c.x, sin(aS.w*30.0)*0.06, c.y)+rt*p.x+vec3(0.0,p.y,0.0)+fw*p.z;
        vN = normalize(rt*normal.x+vec3(0.0,normal.y,0.0)+fw*normal.z);
        gl_Position = projectionMatrix*viewMatrix*modelMatrix*vec4(w,1.0); }`,
    fragmentShader: `uniform vec3 uL; varying vec3 vO, vN; varying vec2 vK;
      float h(vec3 p){ return fract(sin(dot(p,vec3(12.9898,78.233,37.719)))*43758.5453); }
      float n(vec3 p){ vec3 i=floor(p), f=fract(p); f=f*f*(3.0-2.0*f);
        return mix(mix(mix(h(i),h(i+vec3(1,0,0)),f.x),mix(h(i+vec3(0,1,0)),h(i+vec3(1,1,0)),f.x),f.y),mix(mix(h(i+vec3(0,0,1)),h(i+vec3(1,0,1)),f.x),mix(h(i+vec3(0,1,1)),h(i+vec3(1,1,1)),f.x),f.y),f.z); }
      void main(){ vec3 q = vO*vec3(4.0,4.0,3.0)+vK.y*40.0; float a = n(q), b = n(q*1.7+9.0);
        vec3 white = vec3(0.85,0.8,0.72), red = vec3(0.85,0.16,0.03), gold = vec3(0.9,0.5,0.08);
        vec3 c = vK.y<0.25 ? gold*(0.8+0.3*a) : mix(white, red, smoothstep(0.48,0.54,a)*step(-0.12,vO.y));
        if (vK.y>0.7) c = mix(c, vec3(0.03), smoothstep(0.62,0.66,b));
        if (vK.x<0.75) c = mix(c, white, 0.6)*0.8;
        float l = 0.35+0.65*max(normalize(vN).y,0.0);
        gl_FragColor = vec4(c*uL*l,1.0); }` });
  const o = new THREE.Mesh(ig, m); o.frustumCulled = false; o.userData.noRefl = true; return o;
}
