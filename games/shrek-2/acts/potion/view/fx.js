// Soft effects that belong to act 2's sets and props: smoke plumes, halos, soap bubbles, light beams.
import * as THREE from '../../../vendor/three.module.min.js';
import { G } from './mats.js';

const FALLBACK = { s2SunDir: { value: new THREE.Vector3(0.4, 0.8, 0.3).normalize() }, s2SunColor: { value: new THREE.Color(3, 3, 3) }, s2Ambient: { value: new THREE.Color(0.4, 0.45, 0.5) }, s2Fog: { value: new THREE.Vector4(0.5, 0.6, 0.7, 0.002) } };
const HEAD = `uniform float potT; uniform vec3 s2SunDir, s2SunColor, s2Ambient; uniform vec4 s2Fog;
float h21(vec2 p){ p = fract(p * vec2(123.34, 456.21)); p += dot(p, p + 45.32); return fract(p.x * p.y); }
float vn(vec2 p){ vec2 i = floor(p), f = fract(p); f = f * f * (3. - 2. * f); return mix(mix(h21(i), h21(i + vec2(1, 0)), f.x), mix(h21(i + vec2(0, 1)), h21(i + vec2(1, 1)), f.x), f.y); }
float fb(vec2 p){ return vn(p) * .55 + vn(p * 2.1 + 3.1) * .3 + vn(p * 4.3 + 7.7) * .15; }\n`;

export function shader(R, vert, frag, uni = {}, o = {}) {
  const U = R.uniforms || FALLBACK;
  const m = new THREE.ShaderMaterial({
    uniforms: { potT: G.potT, s2SunDir: U.s2SunDir, s2SunColor: U.s2SunColor, s2Ambient: U.s2Ambient, s2Fog: U.s2Fog, ...uni },
    vertexShader: HEAD + vert, fragmentShader: HEAD + frag, transparent: true, depthWrite: false, ...o,
  });
  m.userData.noshade = true; return m;
}
const u = value => ({ value });

// Smoke rising from points. list: [{ pos, color, size, rise, drift:[x,z], n }]
export function plumes(R, list, o = {}) {
  const P = [], C = [], A = [], B = [], I = []; let n = 0;
  for (const [k, s] of list.entries()) {
    const c = new THREE.Color(s.color || '#cccccc'), N = s.n || 14;
    for (let i = 0; i < N; i++) {
      for (const [x, y] of [[-1, -1], [1, -1], [1, 1], [-1, 1]]) {
        P.push(...s.pos); C.push(c.r, c.g, c.b); A.push(x, y, i / N, (k * 7.13 + i * 3.7) % 50); B.push(s.size || 3, s.rise || 30, ...(s.drift || [30, 5]));
      }
      I.push(n, n + 1, n + 2, n, n + 2, n + 3); n += 4;
    }
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); g.setAttribute('color', new THREE.Float32BufferAttribute(C, 3));
  g.setAttribute('pa', new THREE.Float32BufferAttribute(A, 4)); g.setAttribute('pb', new THREE.Float32BufferAttribute(B, 4)); g.setIndex(I);
  const m = shader(R, `attribute vec4 pa, pb; attribute vec3 color; uniform vec2 pk; varying vec4 vA; varying vec3 vC; varying float vF;
void main(){ float t = fract(pa.z + potT * pk.x); float s = pb.x * (.7 + 3.6 * t);
  vec3 c = position + vec3(pb.z * t * t, pb.y * (1. - (1. - t) * (1. - t)), pb.w * t * t) + vec3(sin(pa.w * 3.), cos(pa.w * 5.), sin(pa.w)) * s * .25;
  vec4 w = modelMatrix * vec4(c, 1.); vec4 v = viewMatrix * w; float a = pa.w + t * 1.5;
  v.xy += mat2(cos(a), sin(a), -sin(a), cos(a)) * pa.xy * s; gl_Position = projectionMatrix * v;
  vA = vec4(pa.xy, t, pa.w); vC = color; vF = min(.8, 1. - exp(-s2Fog.a * length(v.xyz))); }`,
  `uniform vec2 pk; varying vec4 vA; varying vec3 vC; varying float vF;
void main(){ float r = length(vA.xy); float nz = fb(vA.xy * 1.6 + vA.w);
  float a = smoothstep(1., .2, r + (nz - .5) * .9) * smoothstep(0., .08, vA.z) * (1. - smoothstep(.55, 1., vA.z)) * pk.y;
  if (a < .004) discard;
  vec3 base = mix(vC, vec3(.7), .25 + smoothstep(.2, 1., vA.z) * .6);
  vec3 col = base * (s2Ambient * 1.3 + s2SunColor * (.12 + .16 * nz));
  gl_FragColor = vec4(mix(col, s2Fog.rgb, vF), a); }`, { pk: u(new THREE.Vector2(o.speed ?? 0.06, o.opacity ?? 0.75)) });
  const mesh = new THREE.Mesh(g, m); mesh.frustumCulled = false; mesh.renderOrder = 15; mesh.userData.ownMat = true;
  return mesh;
}

// Camera-facing additive halo.
const quad = new THREE.PlaneGeometry(2, 2);
export function halo(R, color, size = 1, k = 1) {
  const m = shader(R, `uniform float hs; varying vec2 vU; void main(){ vU = position.xy; vec4 v = modelViewMatrix * vec4(0, 0, 0, 1); v.xy += position.xy * hs * length(modelMatrix[0].xyz); gl_Position = projectionMatrix * v; }`,
    `uniform vec3 hc; uniform float hk; varying vec2 vU; void main(){ float r = length(vU); float a = pow(max(0., 1. - r), 2.5); gl_FragColor = vec4(hc * a * hk, 1.); }`,
    { hs: u(size), hc: u(new THREE.Color(color)), hk: u(k) }, { blending: THREE.AdditiveBlending });
  const mesh = new THREE.Mesh(quad, m); mesh.frustumCulled = false; mesh.renderOrder = 16; mesh.userData.k = m.uniforms.hk; return mesh;
}

// Iridescent soap film.
export function bubbleMat(R, color = '#c0a0ff') {
  return shader(R, `varying vec3 vN, vV, vP; void main(){ vP = position; vec3 p = position * (1. + .015 * sin(potT * 3. + position.y * 4. + position.x * 3.)); vec4 v = modelViewMatrix * vec4(p, 1.); vN = normalMatrix * normal; vV = -v.xyz; gl_Position = projectionMatrix * v; }`,
    `uniform vec3 bc; uniform float bk; varying vec3 vN, vV, vP;
void main(){ vec3 n = normalize(vN), v = normalize(vV); float f = 1. - abs(dot(n, v));
  float w = fb(vP.xy * 2. + vP.z + potT * .2); vec3 ir = .5 + .5 * cos(6.283 * (f * 1.3 + w * 1.2 + vec3(0., .33, .67)));
  float sp = pow(max(dot(reflect(-v, n), normalize(vec3(-.5, .7, .5))), 0.), 60.) + .4 * pow(max(dot(reflect(-v, n), normalize(vec3(.6, -.3, .7))), 0.), 30.);
  vec3 col = mix(ir, bc, .45) * (.15 + 1.6 * pow(f, 2.5)) + vec3(sp * 3.);
  gl_FragColor = vec4(col * bk * (.6 + dot(s2Ambient, vec3(.33)) * 1.5), 1.); }`, { bc: u(new THREE.Color(color)), bk: u(1) }, { blending: THREE.AdditiveBlending });
}

// Additive beam along +Y from 0 to 1, radius 1 at the far end.
export function beam(R, color, k = 1, r0 = 0.3) {
  const g = new THREE.CylinderGeometry(1, r0, 1, 16, 1, true).translate(0, 0.5, 0);
  const m = shader(R, `varying vec3 vN, vV; varying vec2 vU; void main(){ vU = uv; vec4 v = modelViewMatrix * vec4(position, 1.); vN = normalMatrix * normal; vV = -v.xyz; gl_Position = projectionMatrix * v; }`,
    `uniform vec3 bc; uniform float bk; varying vec3 vN, vV; varying vec2 vU;
void main(){ float f = abs(dot(normalize(vN), normalize(vV))); float s = .6 + .6 * vn(vec2(vU.x * 24., vU.y * 2. - potT * .8));
  gl_FragColor = vec4(bc * bk * pow(f, 2.) * s * (1. - vU.y) * smoothstep(0., .05, vU.y), 1.); }`, { bc: u(new THREE.Color(color)), bk: u(k) }, { blending: THREE.AdditiveBlending, side: THREE.DoubleSide });
  const mesh = new THREE.Mesh(g, m); mesh.renderOrder = 16; mesh.userData.k = m.uniforms.bk; mesh.userData.ownMat = true; return mesh;
}
