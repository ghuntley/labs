// A chorus of costumed dancers drawn in one instanced call and animated in the vertex shader.
import * as THREE from '../../../gfx/three.js';

// Collects simple solids, each tagged with the limb it belongs to.
class Build {
  constructor() { this.p = []; this.n = []; this.c = []; this.k = []; this.i = []; }
  add(geo, col, part, m) {
    if (m) geo.applyMatrix4(m);
    const P = geo.attributes.position, N = geo.attributes.normal, o = this.p.length / 3, C = new THREE.Color(col);
    for (let i = 0; i < P.count; i++) { this.p.push(P.getX(i), P.getY(i), P.getZ(i)); this.n.push(N.getX(i), N.getY(i), N.getZ(i)); this.c.push(C.r, C.g, C.b); this.k.push(part); }
    if (geo.index) for (const i of geo.index.array) this.i.push(o + i); else for (let i = 0; i < P.count; i++) this.i.push(o + i);
    geo.dispose(); return this;
  }
  geo() {
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(this.p, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(this.n, 3));
    g.setAttribute('color', new THREE.Float32BufferAttribute(this.c, 3)); g.setAttribute('part', new THREE.Float32BufferAttribute(this.k, 1)); g.setIndex(this.i); return g;
  }
}
const at = (x, y, z, sx = 1, sy = 1, sz = 1, rx = 0, ry = 0, rz = 0) => new THREE.Matrix4().compose(new THREE.Vector3(x, y, z), new THREE.Quaternion().setFromEuler(new THREE.Euler(rx, ry, rz)), new THREE.Vector3(sx, sy, sz));
const lathe = (pts, seg) => new THREE.LatheGeometry(pts.map(([r, y]) => new THREE.Vector2(r, y)), seg);
const PIN = [[0.03, 0], [0.06, 0.1], [0.055, 0.16], [0.025, 0.25], [0.032, 0.32], [0, 0.38]];

// parts: 0 body, 1 left arm, 2 right arm, 3 left leg, 4 right leg, 5 headdress, 6 skirt
function dancer(detail) {
  const B = new Build(), s = detail ? 10 : 6, CREAM = '#efe6d2', WINE = '#7a1424', SKIN = '#d9a888', GOLD = '#c8a048';
  const ball = (r, d = 1) => new THREE.SphereGeometry(r, s, Math.max(4, s - 3 + d));
  // legs in opaque stockings and shoes
  for (const [sg, part] of [[1, 3], [-1, 4]]) {
    B.add(lathe([[0.04, 0.06], [0.05, 0.3], [0.055, 0.5], [0.075, 0.9]], s), '#e8dcc8', part, at(sg * 0.09, 0, 0));
    B.add(ball(0.05), WINE, part, at(sg * 0.09, 0.04, 0.04, 1, 0.8, 2));
  }
  // pleated skirt to the knee with a wine hem
  B.add(lathe([[0.36, 0.5], [0.35, 0.56]], s + 4), WINE, 6);
  B.add(lathe([[0.35, 0.56], [0.26, 0.78], [0.15, 1.0]], s + 4), CREAM, 6);
  B.add(lathe([[0.0, 0.52], [0.35, 0.5]], s), '#b8ae9c', 6);
  // bodice and blouse
  B.add(lathe([[0.15, 0.98], [0.13, 1.1], [0.16, 1.28], [0.15, 1.36]], s), WINE, 0, at(0, 0, 0, 1, 1, 0.75));
  B.add(lathe([[0.155, 1.0], [0.15, 1.05]], s), GOLD, 0, at(0, 0, 0, 1, 1, 0.78));
  B.add(ball(0.17), CREAM, 0, at(0, 1.37, 0, 1.1, 0.5, 0.65));
  B.add(new THREE.CylinderGeometry(0.045, 0.05, 0.12, 6), SKIN, 0, at(0, 1.47, 0));
  // head and hood
  B.add(ball(0.1), SKIN, 0, at(0, 1.6, 0.01, 0.85, 1.1, 0.95));
  B.add(new THREE.SphereGeometry(0.115, s, 6, 0, Math.PI * 2, 0, Math.PI * 0.62), WINE, 0, at(0, 1.61, -0.015, 0.9, 1.1, 1, -0.5));
  if (detail) { for (const sg of [-1, 1]) B.add(new THREE.SphereGeometry(0.012, 4, 3), '#2a1a14', 0, at(sg * 0.032, 1.615, 0.098)); B.add(new THREE.SphereGeometry(0.016, 4, 3), '#a01828', 0, at(0, 1.555, 0.098, 1.3, 0.6, 0.6)); }
  // long sleeves and gloves, hanging from the shoulder
  for (const [sg, part] of [[1, 1], [-1, 2]]) {
    B.add(lathe([[0.035, -0.55], [0.045, -0.3], [0.06, -0.05], [0.03, 0.03]], s), CREAM, part, at(sg * 0.19, 1.38, 0));
    B.add(ball(0.04), WINE, part, at(sg * 0.19, 0.8, 0, 0.8, 1.3, 1));
  }
  // the fan of pins
  const n = detail ? 11 : 7;
  for (let i = 0; i < n; i++) {
    const a = (i / (n - 1) - 0.5) * 3.6, m = at(0, 1.66, -0.08, 1, 1, 1, -0.15, 0, a).multiply(at(0, 0.1, 0, 1.5, 1.5, 1.5));
    B.add(lathe(PIN.slice(0, 3), detail ? 6 : 4), CREAM, 5, m.clone());
    B.add(lathe([[0.055, 0.16], [0.04, 0.2]], detail ? 6 : 4), '#c01828', 5, m.clone());
    B.add(lathe([[0.04, 0.2], ...PIN.slice(3)], detail ? 6 : 4), CREAM, 5, m.clone());
  }
  if (detail) for (let i = 0; i < 7; i++) { const a = (i / 6 - 0.5) * 3.0, m = at(0, 1.66, -0.02, 1, 1, 1, -0.05, 0, a).multiply(at(0, 0.08, 0, 1.0, 1.0, 1.0)); B.add(lathe(PIN, 5), '#f6efe0', 5, m); }
  return B.geo();
}

const HEAD = `attribute float part; attribute vec4 iA; attribute vec4 iB; uniform float uBeat; uniform float uAmp;
mat3 rz(float a){ float c=cos(a), s=sin(a); return mat3(c,s,0.,-s,c,0.,0.,0.,1.); }
mat3 rx(float a){ float c=cos(a), s=sin(a); return mat3(1.,0.,0.,0.,c,s,0.,-s,c); }
mat3 ry(float a){ float c=cos(a), s=sin(a); return mat3(c,0.,-s,0.,1.,0.,s,0.,c); }
`;
// iA: x, y, z, yaw. iB: phase, style, lean, scale.
const BODY = `
  float b = (uBeat + iB.x) * 3.14159; float sw = sin(b), hop = abs(cos(b)); float st = iB.y;
  vec3 P = transformed; mat3 R = mat3(1.); vec3 piv = vec3(0.);
  float side = (part == 1. || part == 3.) ? 1. : -1.;
  if (part == 1. || part == 2.) {
    piv = vec3(side * .19, 1.38, 0.);
    float up = st < .5 ? 1.9 + .7 * sw * side : st < 1.5 ? 2.5 + .35 * sw : st < 2.5 ? 1.4 + .25 * sw : .5 + .3 * hop;
    R = rz(side * up * uAmp + side * .15) * rx(-.3 - .3 * hop);
  } else if (part == 3. || part == 4.) {
    piv = vec3(side * .09, .9, 0.);
    float k = max(0., sw * side); R = rx(-(st < .5 ? .9 : .25) * k * uAmp);
  } else if (part == 5.) { piv = vec3(0., 1.6, 0.); R = rz(.12 * sw * uAmp); }
  else if (part == 6.) { float f = clamp((1. - P.y) * 2., 0., 1.); P.xz *= 1. + f * (.12 * hop * uAmp); P.x += f * .06 * sw * uAmp; }
  P = R * (P - piv) + piv;
  mat3 W = ry(iA.w) * rx(iB.z) * rz(.07 * sw * uAmp);
  P.y += .05 * hop * uAmp;
  transformed = W * (P * iB.w) + iA.xyz;
`;

export class Chorus {
  constructor(S, n, detail = true) {
    const geo = dancer(detail), g = new THREE.InstancedBufferGeometry();
    g.index = geo.index; for (const k in geo.attributes) g.setAttribute(k, geo.attributes[k]);
    this.A = new THREE.InstancedBufferAttribute(new Float32Array(n * 4), 4).setUsage(THREE.DynamicDrawUsage);
    this.B = new THREE.InstancedBufferAttribute(new Float32Array(n * 4), 4).setUsage(THREE.DynamicDrawUsage);
    g.setAttribute('iA', this.A); g.setAttribute('iB', this.B); g.instanceCount = n;
    this.u = { uBeat: { value: 0 }, uAmp: { value: 1 }, uKey: { value: new THREE.Vector3(0.3, 0.8, 0.5).normalize() }, uLight: { value: new THREE.Color(1.1, 1.0, 0.95) }, uAmb: { value: new THREE.Color(0.28, 0.24, 0.32) }, uFog: { value: 0.004 } };
    const mat = new THREE.ShaderMaterial({
      uniforms: this.u, side: THREE.DoubleSide,
      vertexShader: `${HEAD} attribute vec3 color; varying vec3 vC; varying vec3 vN; varying vec3 vW;
        void main(){ vec3 transformed = position; ${BODY}
          vN = W * R * normal; vC = color; vW = transformed; gl_Position = projectionMatrix * viewMatrix * vec4(transformed, 1.); }`,
      fragmentShader: `uniform vec3 uKey; uniform vec3 uLight; uniform vec3 uAmb; uniform float uFog; varying vec3 vC; varying vec3 vN; varying vec3 vW;
        void main(){ vec3 N = normalize(vN); if (!gl_FrontFacing) N = -N; vec3 V = normalize(cameraPosition - vW);
          float d = max(dot(N, uKey) * .7 + .3, 0.); float rim = pow(1. - max(dot(N, V), 0.), 3.);
          float sp = pow(max(dot(reflect(-uKey, N), V), 0.), 24.) * .12;
          vec3 c = vC * (uAmb * (.6 + .4 * N.y) + uLight * d) + (rim * .35 + sp) * uLight;
          float f = exp(-length(cameraPosition - vW) * uFog);
          gl_FragColor = vec4(c * f, 1.);
          #include <tonemapping_fragment>
          #include <colorspace_fragment>
        }`,
    });
    this.mesh = new THREE.Mesh(g, mat); this.mesh.frustumCulled = false; this.n = n;
    this.list = Array.from({ length: n }, (_, i) => ({ x: 0, y: 0, z: 0, ry: 0, ph: 0, st: 0, lean: 0, s: 1, tx: 0, tz: 0, tr: 0, tl: 0 }));
  }
  set(i, x, y, z, ry, ph = 0, st = 0, lean = 0, s = 1) { this.A.setXYZW(i, x, y, z, ry); this.B.setXYZW(i, ph, st, lean, s); }
  flush(count = this.n) { this.A.needsUpdate = this.B.needsUpdate = true; this.mesh.geometry.instanceCount = count; }
}

// Where dancer i of n stands in each formation, relative to the stage centre: [x, z, yaw, lean, style, phase].
export function formation(name, i, n, beat) {
  const TAU = Math.PI * 2;
  if (name === 'ranks' || name === 'wings' || name === 'aisle') {
    const side = i % 2 ? 1 : -1, j = i >> 1, per = Math.ceil(n / 2), cols = Math.max(3, Math.round(Math.sqrt(per * 1.2))), r = Math.floor(j / cols), c = j % cols;
    if (name === 'aisle') { const row = j % 2, k = j >> 1; return [side * (2.2 + row * 1.3), 8 - k * 1.5 - row * 0.7, -side * Math.PI / 2, 0.1, 1, k * 0.25]; }
    if (name === 'wings') { const a = 0.5 + (c / cols) * 1.9, R = 6 + r * 1.7; return [side * Math.sin(a) * R, -Math.cos(a) * R + 1, -side * a * 0.5, 0, 0, r * 0.5 + (side > 0 ? 1 : 0)]; }
    return [side * (3.6 + c * 1.25 + (r % 2) * 0.5), -10 + r * 1.6 + c * 0.35, -side * 0.35, 0, 2, c * 0.2];
  }
  const rings = 3, ring = i % rings, k = Math.floor(i / rings), per = Math.ceil(n / rings), dir = ring % 2 ? -1 : 1;
  let a = k / per * TAU + beat * 0.06 * dir, R = 3.6 + ring * 3.6, face = 0, lean = 0, st = 1;
  if (name === 'ring') { face = a + dir * Math.PI / 2; st = 0; }
  else if (name === 'flower') { R = 3.2 + ring * 3.4 + Math.sin(a * 6 + beat * 0.4) * 0.7; face = a + Math.PI; lean = 0.5 + 0.25 * Math.sin(beat * 0.8 + ring); st = 2; }
  else if (name === 'star') { const arms = 8, arm = i % arms, q = Math.floor(i / arms) / Math.ceil(n / arms); a = arm / arms * TAU + beat * 0.05; R = 3 + q * 10; const o = (q * 1.6) * (i % 16 < 8 ? 1 : -1) * 0.5; face = a; lean = 0.35; return [Math.sin(a) * R + Math.cos(a) * o, Math.cos(a) * R - Math.sin(a) * o, face, lean, 1, q * 2]; }
  else if (name === 'spiral') { const q = i / n, arm = i % 4; a = arm / 4 * TAU + q * 3.2 + beat * 0.08; R = 3 + q * 10.5; face = a + 1.2; lean = 0.3; st = 2; }
  return [Math.sin(a) * R, Math.cos(a) * R, face, lean, st, k * 0.25 + ring];
}
