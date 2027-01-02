// A chorus of costumed dancers drawn in one instanced call and animated in the vertex shader.
import * as THREE from '../../../gfx/three.js';

// Collects simple solids, each tagged with the limb it belongs to.
class Build {
  constructor() { this.p = []; this.n = []; this.c = []; this.k = []; this.i = []; }
  add(geo, col, part, m) {
    if (m) geo.applyMatrix4(m);
    const P = geo.attributes.position, N = geo.attributes.normal, o = this.p.length / 3, C = new THREE.Color(col);
    for (let i = 0; i < P.count; i++) {
      this.p.push(P.getX(i), P.getY(i), P.getZ(i)); this.n.push(N.getX(i), N.getY(i), N.getZ(i));
      this.c.push(C.r, C.g, C.b); this.k.push(part);
    }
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
const lathe = (pts, seg, a0 = 0, al = Math.PI * 2) => new THREE.LatheGeometry(pts.map(([r, y]) => new THREE.Vector2(r, y)), seg, a0, al);
// A pleated skirt band.
function pleat(pts, n, amp = 0.06) {
  const g = lathe(pts, n), P = g.attributes.position;
  for (let i = 0; i < P.count; i++) {
    const x = P.getX(i), y = P.getY(i), z = P.getZ(i), a = Math.atan2(x, z), f = Math.max(0, (1.0 - y) * 2.2);
    const k = 1 + amp * f * Math.sin(a * n / 2 + 0.4); P.setXYZ(i, x * k, y, z * k);
  }
  g.computeVertexNormals(); return g;
}
const CREAM = '#eadcc0', WINE = '#8a1428', SKIN = '#d8a488', RED = '#c01828', IVORY = '#f2e8d2';
const PIN = [[0.028, 0], [0.058, 0.09], [0.058, 0.14], [0.036, 0.21], [0.024, 0.25], [0.026, 0.285], [0.033, 0.325], [0.024, 0.365], [0, 0.385]];

// The great fan of pins worn behind the head, centred on the origin and opening upward in the XY plane.
function fan(B, detail, part = 5, o = at(0, 0, 0)) {
  const seg = detail ? 5 : 4;
  const pin = (a, r0, s, tilt, z) => {
    const m = o.clone().multiply(at(0, 0, z, 1, 1, 1, 0, 0, a)).multiply(at(0, r0, 0, 1, 1, 1, tilt)).multiply(at(0, 0, 0, s, s, s * 0.8));
    if (detail) {
      B.add(lathe(PIN.slice(0, 5), seg), IVORY, part, m);
      B.add(lathe(PIN.slice(4, 6), seg), RED, part, m);
      B.add(lathe(PIN.slice(5), seg), IVORY, part, m);
    } else {
      B.add(lathe([[0.03, 0], [0.06, 0.12], [0.026, 0.25]], seg), IVORY, part, m);
      B.add(lathe([[0.026, 0.25], [0.03, 0.3]], seg), RED, part, m);
      B.add(lathe([[0.03, 0.3], [0.03, 0.35], [0, 0.39]], seg), IVORY, part, m);
    }
  };
  // a backing so the fan reads as one mass
  const back = new THREE.CircleGeometry(0.46, detail ? 20 : 10, -0.7, Math.PI + 1.4);
  B.add(back, '#c8b898', part, o.clone().multiply(at(0, 0.05, -0.07, 1.1, 1, 1)));
  const rows = detail ? [[15, 0.3, 1.25, -0.12, -0.05, 4.4], [12, 0.2, 1.1, 0.12, 0, 4.2], [9, 0.1, 0.95, 0.35, 0.05, 3.9]] : [[11, 0.28, 1.35, -0.1, -0.04, 4.4], [8, 0.14, 1.15, 0.25, 0.03, 4.0]];
  rows.forEach(([n, r0, s, tilt, z, span], r) => { for (let i = 0; i < n; i++) pin((i / (n - 1) - 0.5) * span + (r % 2 ? 0.05 : 0), r0, s, tilt, z); });
  return B;
}
export const fanGeometry = (detail = true) => fan(new Build(), detail, 0).geo();

// parts: 0 body, 1 left arm, 2 right arm, 3 left leg, 4 right leg, 5 headdress, 6 skirt
function dancer(detail) {
  const B = new Build(), s = detail ? 10 : 6;
  const ball = (r, d = 0) => new THREE.SphereGeometry(r, s, Math.max(4, s - 3 + d));
  // legs in opaque stockings and heeled shoes
  for (const [sg, part] of [[1, 3], [-1, 4]]) {
    B.add(lathe([[0.032, 0.08], [0.04, 0.2], [0.052, 0.34], [0.048, 0.5], [0.07, 0.75], [0.08, 0.95]], s), '#d8b49a', part, at(sg * 0.09, 0, 0));
    B.add(ball(0.045), WINE, part, at(sg * 0.09, 0.05, 0.05, 0.95, 0.8, 2.3, 0.25));
    if (detail) B.add(new THREE.CylinderGeometry(0.012, 0.008, 0.07, 4), WINE, part, at(sg * 0.09, 0.035, -0.03));
  }
  // pleated skirt to the knee with two wine stripes
  const pl = detail ? 32 : 16, r = y => 0.14 + (1.02 - y) * 0.42;
  const band = (a, b, c) => B.add(pleat([[r(a), a], [r((a + b) / 2), (a + b) / 2], [r(b), b]], pl), c, 6);
  band(0.52, 0.56, CREAM); band(0.56, 0.59, WINE); band(0.59, 0.62, CREAM); band(0.62, 0.645, WINE);
  B.add(pleat([[r(0.645), 0.645], [r(0.8), 0.8], [r(0.92), 0.92], [0.135, 1.03]], pl), CREAM, 6);
  // bodice, split wine and cream, with a sash
  const body = [[0.135, 1.0], [0.12, 1.1], [0.145, 1.22], [0.16, 1.3], [0.15, 1.38], [0.07, 1.45]];
  const T = at(0, 0, 0, 1, 1, 0.72);
  B.add(lathe(body, s / 2 + 1, 0, Math.PI), CREAM, 0, T); B.add(lathe(body, s / 2 + 1, Math.PI, Math.PI), WINE, 0, T);
  B.add(lathe([[0.142, 0.99], [0.132, 1.06]], s), WINE, 0, at(0, 0, 0, 1, 1, 0.75));
  B.add(ball(0.16), CREAM, 0, at(0, 1.385, 0, 1.15, 0.42, 0.62));
  B.add(new THREE.CylinderGeometry(0.042, 0.048, 0.14, 6), SKIN, 0, at(0, 1.48, 0));
  // head in a close hood
  B.add(ball(0.1, 1), SKIN, 0, at(0, 1.6, 0.015, 0.84, 1.1, 0.95));
  B.add(new THREE.SphereGeometry(0.114, s, detail ? 8 : 5, 0, Math.PI * 2, 0, Math.PI * 0.7), WINE, 0, at(0, 1.61, -0.012, 0.9, 1.12, 1.02, -0.75));
  if (detail) {
    for (const sg of [-1, 1]) { B.add(new THREE.SphereGeometry(0.012, 5, 3), '#2a1a14', 0, at(sg * 0.031, 1.615, 0.102, 1.3, 0.8, 0.6)); B.add(new THREE.BoxGeometry(0.03, 0.006, 0.01), '#4a2a1a', 0, at(sg * 0.032, 1.64, 0.1, 1, 1, 1, 0, 0, -sg * 0.15)); }
    B.add(new THREE.SphereGeometry(0.018, 6, 3), '#b01020', 0, at(0, 1.555, 0.1, 1.4, 0.55, 0.6));
    B.add(new THREE.SphereGeometry(0.013, 5, 3), '#c89070', 0, at(0, 1.588, 0.112, 0.9, 1.3, 1));
  }
  // sleeves and gloves, hanging from the shoulder
  for (const [sg, part] of [[1, 1], [-1, 2]]) {
    B.add(lathe([[0.03, -0.54], [0.036, -0.4], [0.038, -0.28], [0.046, -0.1], [0.05, -0.02], [0.02, 0.03]], s), sg > 0 ? CREAM : WINE, part, at(sg * 0.19, 1.38, 0));
    B.add(ball(0.038), '#f4eee2', part, at(sg * 0.19, 0.8, 0, 0.6, 1.5, 1.1));
  }
  fan(B, detail, 5, at(0, 1.62, -0.12, 1, 1, 1, -0.12));
  return B.geo();
}

const HEAD = `attribute float part; attribute vec4 iA; attribute vec4 iB; attribute float iC; uniform float uBeat; uniform float uAmp;
mat3 rz(float a){ float c=cos(a), s=sin(a); return mat3(c,s,0.,-s,c,0.,0.,0.,1.); }
mat3 rx(float a){ float c=cos(a), s=sin(a); return mat3(1.,0.,0.,0.,c,s,0.,-s,c); }
mat3 ry(float a){ float c=cos(a), s=sin(a); return mat3(c,0.,-s,0.,1.,0.,s,0.,c); }
`;
// iA: x, y, z, yaw. iB: phase, style, lean, scale. iC: tilt of the fan.
// styles: 0 kick, 1 arms high, 2 arms wide, 3 sway, 4 arch overhead
const BODY = `
  float b = (uBeat + iB.x) * 3.14159; float sw = sin(b), hop = abs(cos(b)); float st = iB.y;
  vec3 P = transformed; mat3 R = mat3(1.); vec3 piv = vec3(0.);
  float side = (part == 1. || part == 3.) ? 1. : -1.;
  if (part == 1. || part == 2.) {
    piv = vec3(side * .19, 1.38, 0.);
    float up = st < .5 ? 1.6 + .15 * sw : st < 1.5 ? 2.5 + .3 * sw * side : st < 2.5 ? 1.45 + .3 * sw * side : st < 3.5 ? 1.9 + .8 * sw * side : 2.7 + .1 * sw;
    float fw = st < .5 ? -.1 : st > 3.5 ? -.5 : -.25 - .25 * hop;
    R = rz(side * mix(.25, up, .35 + .65 * uAmp)) * rx(fw);
  } else if (part == 3. || part == 4.) {
    piv = vec3(side * .09, .92, 0.);
    float k = max(0., sw * side); k = k * k * (3. - 2. * k);
    R = rx(-(st < .5 ? 1.25 : st > 3.5 ? 0. : .22) * k * uAmp) * rz(side * (st > 3.5 ? .28 : .04));
  } else if (part == 5.) { piv = vec3(0., 1.6, -.1); R = rx(-iC) * rz(.1 * sw * uAmp); }
  else if (part == 6.) { float f = clamp((1. - P.y) * 2., 0., 1.); P.xz *= 1. + f * (.1 * hop * uAmp + (st > 3.5 ? .25 : 0.)); P.x += f * .05 * sw * uAmp; }
  P = R * (P - piv) + piv;
  // lean from the hips, so the legs stay planted
  float wgt = (part == 3. || part == 4.) ? 0. : smoothstep(.75, 1.1, P.y);
  mat3 L = rx(iB.z * wgt) * rz(.06 * sw * uAmp * wgt);
  P = L * (P - vec3(0., .95, 0.)) + vec3(0., .95, 0.);
  R = L * R;
  mat3 W = ry(iA.w);
  P.y += .04 * hop * uAmp;
  transformed = W * (P * iB.w) + iA.xyz;
`;
const FRAG = `uniform vec3 uKey; uniform vec3 uLight; uniform vec3 uAmb; uniform vec3 uRim; uniform float uFog; uniform vec4 uPool; varying vec3 vC; varying vec3 vN; varying vec3 vW;
  void main(){ vec3 N = normalize(vN); if (!gl_FrontFacing) N = -N; vec3 V = normalize(cameraPosition - vW);
    float d = max(dot(N, uKey) * .75 + .25, 0.); float rim = pow(1. - max(dot(N, V), 0.), 3.);
    float sp = pow(max(dot(reflect(-uKey, N), V), 0.), 30.) * .15;
    float occ = .55 + .45 * smoothstep(0., 1.3, vW.y - uPool.w);
    vec3 c = vC * (uAmb * (.65 + .35 * N.y) * occ + uLight * d * mix(.7, 1., occ)) + rim * .5 * uRim + sp * uLight;
    float f = exp(-length(cameraPosition - vW) * uFog);
    if (uPool.z > 0.) f *= 1. - smoothstep(uPool.z * .55, uPool.z, length(vW.xz - uPool.xy));
    gl_FragColor = vec4(c * f, 1.);
    #include <tonemapping_fragment>
    #include <colorspace_fragment>
  }`;

export class Chorus {
  constructor(S, n, detail = true) {
    const geo = dancer(detail), g = new THREE.InstancedBufferGeometry();
    g.index = geo.index; for (const k in geo.attributes) g.setAttribute(k, geo.attributes[k]);
    const ia = k => new THREE.InstancedBufferAttribute(new Float32Array(n * k), k).setUsage(THREE.DynamicDrawUsage);
    this.A = ia(4); this.B = ia(4); this.C = ia(1);
    g.setAttribute('iA', this.A); g.setAttribute('iB', this.B); g.setAttribute('iC', this.C); g.instanceCount = n;
    this.u = { uBeat: { value: 0 }, uAmp: { value: 1 }, uKey: { value: new THREE.Vector3(0.3, 0.8, 0.5).normalize() }, uLight: { value: new THREE.Color(1.15, 1.02, 0.9) }, uAmb: { value: new THREE.Color(0.3, 0.26, 0.28) }, uRim: { value: new THREE.Color(0.9, 0.8, 0.7) }, uFog: { value: 0.004 }, uPool: { value: new THREE.Vector4(0, 0, 0, 0) } };
    const mat = new THREE.ShaderMaterial({
      uniforms: this.u, side: THREE.DoubleSide,
      vertexShader: `${HEAD} attribute vec3 color; varying vec3 vC; varying vec3 vN; varying vec3 vW;
        void main(){ vec3 transformed = position; ${BODY}
          vN = W * R * normal; vC = color; vW = transformed; gl_Position = projectionMatrix * viewMatrix * vec4(transformed, 1.); }`,
      fragmentShader: FRAG,
    });
    this.mesh = new THREE.Mesh(g, mat); this.mesh.frustumCulled = false; this.n = n;
    this.list = Array.from({ length: n }, () => ({ x: 0, z: 0, ry: 0, lean: 0, tilt: 0 }));
  }
  set(i, x, y, z, ry, ph = 0, st = 0, lean = 0, s = 1, tilt = 0) { this.A.setXYZW(i, x, y, z, ry); this.B.setXYZW(i, ph, st, lean, s); this.C.setX(i, tilt); }
  flush(count = this.n) { this.A.needsUpdate = this.B.needsUpdate = this.C.needsUpdate = true; this.mesh.geometry.instanceCount = count; }
}

export const OVERHEAD = new Set(['flower', 'star', 'spiral', 'wheel']);

// Where dancer i of n stands in each formation, relative to the stage centre: [x, z, yaw, lean, style, phase, fan tilt].
export function formation(name, i, n, beat) {
  const TAU = Math.PI * 2, side = i % 2 ? 1 : -1, j = i >> 1, per = Math.ceil(n / 2);
  if (name === 'ranks') {
    // massed blocks either side of the throne, with two curving files coming forward
    const file = Math.min(6, Math.floor(per / 4));
    if (j < file) { const u = j / file; return [side * (3.4 + u * 2.6 + Math.sin(u * 3) * 0.5), -5 + u * 8, -side * (1.1 - u * 0.5), 0, 2, j * 0.2, 0]; }
    const k = j - file, cols = 6, r = Math.floor(k / cols), c = k % cols;
    return [side * (3.8 + c * 1.2 + (r % 2) * 0.6), -7 - r * 1.4 + c * 0.5, -side * 0.3, 0, 3, c * 0.15 + r * 0.3, 0];
  }
  if (name === 'wings') {
    // a horseshoe of kick lines opening toward the audience
    const rows = per > 24 ? 3 : 2, r = j % rows, k = Math.floor(j / rows), m = Math.ceil(per / rows);
    const a = 0.3 + (k / m) * 1.9 + r * 0.08, R = 4.4 + r * 1.6;
    return [side * Math.sin(a) * R, -Math.cos(a) * R + 0.5, -side * a * 0.8, 0, r === 0 ? 0 : r === 1 ? 1 : 3, r * 0.5 + (side > 0 ? 1 : 0), 0];
  }
  if (name === 'aisle') {
    const row = j % 3, k = Math.floor(j / 3);
    return [side * (2.4 + row * 1.4 + (k % 2) * 0.3), 9 - k * 1.6 - row * 0.8, -side * (Math.PI / 2 - 0.25), 0.12 + row * -0.03, row ? 1 : 2, k * 0.25, 0];
  }
  if (name === 'ring') {
    const rows = 2, r = i % rows, k = i >> 1, m = Math.ceil(n / rows), dir = r ? -1 : 1, a = k / m * TAU + beat * 0.07 * dir, R = 4.6 + r * 2.0;
    return [Math.sin(a) * R, Math.cos(a) * R, a + dir * Math.PI / 2, 0, r ? 1 : 0, k * 0.25, 0];
  }
  // ---- seen from above: fans turned to the sky
  const open = 0.5 + 0.5 * Math.sin(beat * Math.PI / 4);
  if (name === 'flower') {
    // three rings, each holding as many as fit around it
    const radii = [2.6, 4.3, 6.0], tot = 12.9; let r = 0, k = i, m = Math.round(n * radii[0] / tot);
    while (r < 2 && k >= m) { k -= m; r++; m = r === 2 ? n - Math.round(n * radii[0] / tot) - Math.round(n * radii[1] / tot) : Math.round(n * radii[r] / tot); }
    const dir = r % 2 ? -1 : 1, a = k / m * TAU + beat * 0.05 * dir, petal = Math.cos(a * 6 - beat * 0.3 * dir);
    const R = radii[r] + petal * (0.15 + r * 0.12) + open * 0.25 * (r + 1) * 0.5;
    return [Math.sin(a) * R, Math.cos(a) * R, a + (r % 2 ? Math.PI : 0), 0.1, 2, k * 0.5 + r, 1.25 + 0.2 * Math.sin(beat * 0.8 + k * 0.8)];
  }
  if (name === 'star') {
    const arms = 8, arm = i % arms, q = Math.floor(i / arms), m = Math.ceil(n / arms), u = q / Math.max(1, m - 1);
    const a = arm / arms * TAU + beat * 0.04, R = 2.4 + u * 4.8, o = (q % 2 ? 1 : -1) * (1 - u) * (0.4 + open * 0.5);
    return [Math.sin(a) * R + Math.cos(a) * o, Math.cos(a) * R - Math.sin(a) * o, a + (q % 2 ? 0.5 : -0.5), 0.1, 1, u * 3, 1.3];
  }
  if (name === 'spiral') {
    const arms = 5, arm = i % arms, q = Math.floor(i / arms), m = Math.ceil(n / arms), u = q / Math.max(1, m - 1);
    const a = arm / arms * TAU + u * (2.2 + open * 0.8) + beat * 0.06, R = 2.4 + u * 5;
    return [Math.sin(a) * R, Math.cos(a) * R, a + 1.0, 0.1, 2, u * 4, 1.3];
  }
  // wheel: rosettes orbiting a tight inner ring
  const inner = Math.round(n * 0.25);
  if (i < inner) { const a = i / inner * TAU - beat * 0.08; return [Math.sin(a) * 2.5, Math.cos(a) * 2.5, a, 0.1, 2, i * 0.5, 1.3]; }
  const groups = 6, k = i - inner, gi = k % groups, q = Math.floor(k / groups), m = Math.ceil((n - inner) / groups);
  const ga = gi / groups * TAU + beat * 0.04, a = q / m * TAU + beat * 0.25 * (gi % 2 ? 1 : -1), rr = 0.9 + open * 0.4;
  return [Math.sin(ga) * 5.4 + Math.sin(a) * rr, Math.cos(ga) * 5.4 + Math.cos(a) * rr, a, 0.15, 1, q * 0.5, 1.2];
}
