// Geometry helpers for the parts of each set that are generated at run time.
import * as THREE from './three.js';
import { E, GLSL } from './env.js';
import { BRDF } from './glsl.js';
import { IU } from './interior.js';
import { TX, surfMat, stdMat, wornMat, spawn, instances, quality } from './mat.js';
import { models } from './assets.js';
import { W } from '../world.js';

export const V = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z);
export const U = v => ({ value: v });
const tmpM = new THREE.Matrix4(), tmpQ = new THREE.Quaternion(), tmpE = new THREE.Euler(), tmpS = new THREE.Vector3(), tmpP = new THREE.Vector3();

// Collects many static pieces into one mesh per material.
export class Batch {
  constructor() { this.parts = new Map(); }
  add(mat, geo, x = 0, y = 0, z = 0, rx = 0, ry = 0, rz = 0, sx = 1, sy = sx, sz = sx) {
    const m = x.isMatrix4 ? x : tmpM.compose(tmpP.set(x, y, z), tmpQ.setFromEuler(tmpE.set(rx, ry, rz, 'YXZ')), tmpS.set(sx, sy, sz));
    const g = geo.index ? geo.toNonIndexed() : geo.clone();
    g.applyMatrix4(m);
    if (!this.parts.has(mat)) this.parts.set(mat, []);
    this.parts.get(mat).push(g);
    return this;
  }
  // `open` names sides that abut a neighbour ('x', 'X', 'y', 'Y', 'z', 'Z' for low and high), which get no edge.
  box(mat, w, h, d, x, y, z, ry = 0, rx = 0, rz = 0, open = '') {
    if (!mat.userData.boxed) return this.add(mat, UNIT.box, x, y, z, rx, ry, rz, w, h, d);
    const g = boxGeo(w, h, d, open);
    g.applyMatrix4(tmpM.compose(tmpP.set(x, y, z), tmpQ.setFromEuler(tmpE.set(rx, ry, rz, 'YXZ')), tmpS.set(1, 1, 1)));
    if (!this.parts.has(mat)) this.parts.set(mat, []);
    this.parts.get(mat).push(g); return this;
  }
  cyl(mat, r, h, x, y, z, rx = 0, ry = 0, rz = 0, seg = 12) { return this.add(mat, cylGeo(seg), x, y, z, rx, ry, rz, r, h, r); }
  ball(mat, r, x, y, z, sx = 1, sy = 1, sz = 1) { return this.add(mat, UNIT.ball, x, y, z, 0, 0, 0, r * sx, r * sy, r * sz); }
  // A rod between two points.
  rod(mat, a, b, r, seg = 6) {
    const A = V(...a), B = V(...b), d = B.clone().sub(A), l = d.length();
    const m = new THREE.Matrix4().compose(A.add(B).multiplyScalar(0.5), new THREE.Quaternion().setFromUnitVectors(V(0, 1, 0), d.normalize()), V(r, l, r));
    return this.add(mat, cylGeo(seg), m);
  }
  build(parent, { shadow = true, receive = true } = {}) {
    for (const [mat, list] of this.parts) {
      const mesh = new THREE.Mesh(merge(list), mat);
      mesh.castShadow = shadow && !mat.transparent && !mat.isMeshBasicMaterial; mesh.receiveShadow = receive; mesh.userData.own = true;
      parent.add(mesh);
    }
    this.parts.clear();
    return parent;
  }
}
const UNIT = { box: new THREE.BoxGeometry(1, 1, 1), ball: new THREE.SphereGeometry(1, 16, 12) };
const cyls = {};
export const cylGeo = (n = 12) => (cyls[n] ||= new THREE.CylinderGeometry(1, 1, 1, n));
const FAR = 1e3;
// A box whose faces know how far each point lies from their four sides.
function boxGeo(w, h, d, open) {
  const H = [w / 2, h / 2, d / 2], P = [], N = [], Ed = [], lo = 'xyz', hi = 'XYZ';
  for (let a = 0; a < 3; a++) for (const s of [-1, 1]) {
    const b = (a + 1) % 3, c = (a + 2) % 3;
    const ob = open.includes(lo[b]), oB = open.includes(hi[b]), oc = open.includes(lo[c]), oC = open.includes(hi[c]);
    const quad = s > 0 ? [[-1, -1], [1, -1], [1, 1], [-1, -1], [1, 1], [-1, 1]] : [[-1, -1], [1, 1], [1, -1], [-1, -1], [-1, 1], [1, 1]];
    for (const [i, j] of quad) {
      const p = [0, 0, 0], n = [0, 0, 0]; p[a] = s * H[a]; p[b] = i * H[b]; p[c] = j * H[c]; n[a] = s;
      P.push(...p); N.push(...n);
      Ed.push((i + 1) * H[b] + (ob ? FAR : 0), (1 - i) * H[b] + (oB ? FAR : 0), (j + 1) * H[c] + (oc ? FAR : 0), (1 - j) * H[c] + (oC ? FAR : 0));
    }
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(N, 3)); g.setAttribute('aEdge', new THREE.Float32BufferAttribute(Ed, 4));
  return g;
}
export function merge(list) {
  let n = 0; for (const g of list) n += g.attributes.position.count;
  const P = new Float32Array(n * 3), N = new Float32Array(n * 3), T = new Float32Array(n * 2); let o = 0;
  const Ed = list.some(g => g.attributes.aEdge) ? new Float32Array(n * 4).fill(FAR) : null;
  for (const g of list) {
    const c = g.attributes.position.count;
    P.set(g.attributes.position.array, o * 3); N.set(g.attributes.normal.array, o * 3); if (g.attributes.uv) T.set(g.attributes.uv.array, o * 2);
    if (Ed && g.attributes.aEdge) Ed.set(g.attributes.aEdge.array, o * 4);
    o += c; g.dispose();
  }
  const g = new THREE.BufferGeometry();
  if (Ed) g.setAttribute('aEdge', new THREE.BufferAttribute(Ed, 4));
  g.setAttribute('position', new THREE.BufferAttribute(P, 3)); g.setAttribute('normal', new THREE.BufferAttribute(N, 3)); g.setAttribute('uv', new THREE.BufferAttribute(T, 2));
  g.computeBoundingSphere(); return g;
}

export function mesh(geo, mat, x = 0, y = 0, z = 0, parent) {
  const m = new THREE.Mesh(geo, mat); m.position.set(x, y, z); m.userData.own = true;
  m.castShadow = !mat.transparent && !mat.isShaderMaterial; m.receiveShadow = true;
  parent?.add(m); return m;
}
export function put(parent, name, x, y, z, ry = 0, s = 1, o = {}) {
  const m = spawn(name, o); m.position.set(x, y, z); m.rotation.y = ry; m.scale.setScalar(s); parent.add(m); return m;
}
// Group props by model and draw them instanced.
export function scatter(parent, list, o = {}) {
  const by = {};
  for (const it of list) (by[it.k] ||= []).push(it);
  for (const k in by) if (models[k]) parent.add(instances(k, by[k], o));
}

const mats = new Map();
export function M(color, rough = 0.6, metal = 0, emit = 0, o = {}) {
  const k = `${color}|${rough}|${metal}|${emit}|${o.side || 0}|${o.opacity || 1}`;
  if (!mats.has(k)) {
    const p = { color, roughness: rough, metalness: metal, emissive: emit ? color : 0, emissiveIntensity: emit, ...o };
    const plain = emit || o.side || o.transparent || !quality.detail;
    const m = plain ? stdMat(p) : wornMat(p, { boxed: true });
    m.userData.keep = true; m.userData.boxed = !plain; mats.set(k, m);
  }
  return mats.get(k);
}
export function S(name, o = {}) {
  const k = name + JSON.stringify(o);
  if (!o.extra && mats.has(k)) return mats.get(k);
  const m = surfMat(name, o); m.userData.boxed = !!o.boxed; if (!o.extra) { m.userData.keep = true; mats.set(k, m); }
  return m;
}
// The same surface for blocks built with Batch: worn, bevelled edges and a carved outline.
export const SB = (name, o = {}) => S(name, { ...o, boxed: true });
export function dropMats() { for (const m of mats.values()) m.dispose(); mats.clear(); }
// Unlit glow, in HDR units.
export function lamp(r, g, b, o = {}) { return new THREE.MeshBasicMaterial({ color: new THREE.Color(r, g, b), ...o }); }

// A grid over [x0,x1]x[z0,z1] with heights from f(x,z). `warp` crowds vertices toward the centre.
export function grid(x0, x1, z0, z1, nx, nz, f, warp = 1, cx = (x0 + x1) / 2, cz = (z0 + z1) / 2) {
  const ax = (i, n, a, b, c) => { const t = i / n * 2 - 1, w = Math.sign(t) * Math.abs(t) ** warp; return w < 0 ? c + w * (c - a) : c + w * (b - c); };
  const P = new Float32Array((nx + 1) * (nz + 1) * 3), idx = [];
  for (let j = 0, k = 0; j <= nz; j++) for (let i = 0; i <= nx; i++, k += 3) { const x = ax(i, nx, x0, x1, cx), z = ax(j, nz, z0, z1, cz); P[k] = x; P[k + 1] = f(x, z); P[k + 2] = z; }
  for (let j = 0; j < nz; j++) for (let i = 0; i < nx; i++) { const a = j * (nx + 1) + i, b = a + nx + 1; idx.push(a, b, a + 1, a + 1, b, b + 1); }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(P, 3)); g.setIndex(idx); g.computeVertexNormals();
  return g;
}
export const curveY = (r, x) => r - Math.sqrt(Math.max(0, r * r - x * x));

// Ground of Rama seen up close: the colour of the map, detail from a texture,
// and a dithered fade into the distant shell.
export function groundMat({ tex = 'plain', scale = 5, tint = [1, 1, 1], map = 1, fade = 600, center = [0, 0], rough = null, extra = '', key = '', hole = null, clip = null, uniforms = {}, fhead = '', seams = 0, depth = null, bump = null, normal = '' } = {}) {
  const hard = tex === 'plain'; // the plain is hard and nearly smooth
  return surfMat(tex, {
    scale, rough: rough ?? (hard ? 1.25 : 1), depth: depth ?? (hard ? 1 : 1.6), bump: bump ?? (hard ? 0.55 : 1), key: 'gnd' + key + (hole ? 'h' : ''), macro: 0.18, clip: clip || (hole ? { hole } : null), joints: seams ? [seams, 0.015, 0.5] : null,
    extra: {
      uniforms: { tMap: IU.tMap, uG: U(new THREE.Vector4(center[0], center[1], fade, map)), uT: U(V(...tint)), uHole: U(V(...(hole || [0, 0, 0]))), ...uniforms },
      fhead: 'uniform sampler2D tMap; uniform vec4 uG; uniform vec3 uT, uHole;\n' + fhead,
      normal,
      color: `
float gd = length(vWP.xz - uG.xy);
if (gd > uG.z * .6 && ign(gl_FragCoord.xy) < smoothstep(uG.z * .6, uG.z, gd)) discard;
${hole ? 'if (length(vWP.xz - uHole.xy) < uHole.z) discard;' : ''}
vec3 rp0 = (uToRama * vec4(vWP, 1.)).xyz;
vec2 muv = vec2(fract(angOf(rp0.xy) / 6.2831853), 1. - clamp((rp0.z - ${W.footZ.toFixed(1)}) / ${(W.domeZ - W.footZ).toFixed(1)}, 0., 1.));
vec3 mc = pow(max(textureLod(tMap, muv, 1.5).rgb, vec3(1e-5)), vec3(1.25)) * 1.5;
vec3 det = texture2D(tA, mat2(.8, .6, -.6, .8) * gP.xz / 47.).rgb * 4.6;
float broad = texture2D(tNoise, gP.xz / 310.).r, mid = texture2D(tNoise, gP.xz / 53.).g;
float camd = length(vWP - cameraPosition);
vec3 fine = mix(vec3(1.), texture2D(tA, gP.xz / 1.3).rgb * 4.6, .5 * (1. - smoothstep(4., 20., camd)));
diffuseColor.rgb = diffuseColor.rgb * 4.6 * mix(vec3(1.), det, .45) * fine * (.82 + .36 * broad) * (.9 + .2 * mid) * mix(vec3(.2), mc, uG.w) * uT;
sRough = clamp(sRough * (.75 + .5 * mid), .2, 1.);
${seams ? `{ // each slab of this made world has its own cast and polish
  float cell = hash12(floor(gP.xz / ${seams.toFixed(1)}));
  diffuseColor.rgb *= .96 + .08 * cell; sRough = clamp(sRough + (cell - .5) * .15, .2, 1.); }` : ''}
${extra}`,
    },
  });
}

// The great wave: x offset of the crest and height scale along its length.
const SWELL = `vec2 swellAt(float z){ return vec2(sin(z * .021 + uTime * .3) * 7. + sin(z * .067 - uTime * .5) * 2.5 + z * z * 4e-5, .78 + .16 * sin(z * .034 + 1. + uTime * .4) + .08 * sin(z * .11 - uTime * .7)); }
float swellD(float x){ float d = x / uSwell.z; return d * (d < 0. ? 2.4 : .7); }
`;
// Near water that matches the distant sea.
export function waterMat({ green = 1, fade = 900 } = {}) {
  return new THREE.ShaderMaterial({
    uniforms: { ...E, tWater: U(TX.waterN), tMap: IU.tMap, uSea: IU.uSea, uOff: U(new THREE.Vector2()), uSwell: U(new THREE.Vector4(0, 0, 30, 0)), uFade: U(fade), uG: U(green), uC: U(new THREE.Vector2()), uWake: U(new THREE.Vector4(0, -1, 0, 0)) },
    side: THREE.DoubleSide,
    vertexShader: `uniform vec2 uOff; uniform vec4 uSwell; uniform float uTime; varying vec3 vWP; varying vec2 vQ;
` + SWELL + `
void main(){ vec4 w = modelMatrix * vec4(position, 1.); vQ = w.xz + uOff;
  if (uSwell.y > 0.){ vec2 o = swellAt(w.z); float d = swellD(w.x - uSwell.x - o.x), h = exp(-d * d); w.y += h * uSwell.y * o.y;
    w.x -= h * h * h * uSwell.y * o.y * .3 * uSwell.w; } // the crest pitches forward
  w.y += (sin(vQ.x * .21 + uTime * 1.1) + sin(vQ.y * .17 - uTime * .9)) * .05;
  vWP = w.xyz; gl_Position = projectionMatrix * viewMatrix * w; }`,
    fragmentShader: GLSL + BRDF + `uniform sampler2D tWater, tMap; uniform vec4 uSea, uSwell, uWake; uniform float uFade, uG; uniform vec2 uC; varying vec3 vWP; varying vec2 vQ;
` + SWELL + `
void main(){
  float cd = length(vWP.xz - uC);
  if (cd > uFade * .55 && ign(gl_FragCoord.xy) < smoothstep(uFade * .55, uFade, cd)) discard;
  vec3 V = cameraPosition - vWP; float dist = length(V); V /= dist;
  vec2 a = texture2D(tWater, vQ / 61. + uTime * vec2(.012, .008)).xy - .5;
  vec2 b = texture2D(tWater, vQ / 17. - uTime * vec2(.03, .02)).xy - .5;
  vec2 c = texture2D(tWater, vQ / 4.1 + uTime * vec2(.05, -.06)).xy - .5;
  float nk = 1. - smoothstep(30., 500., dist);
  vec2 sl = (a * .7 + b * .7 + c * .6 * nk) * (.55 + uSea.w);
  vec3 N = normalize(vec3(sl.x * .4, 1., sl.y * .4));
  vec2 so = swellAt(vWP.z); float sx = vWP.x - uSwell.x - so.x, sk = sx < 0. ? 2.4 : .7, sd = swellD(sx);
  float sh = exp(-sd * sd);
  if (uSwell.y > 0.){ float bend = (swellAt(vWP.z + 2.).x - so.x) * .5, g = 2. * sd * sk / uSwell.z * sh * uSwell.y * so.y;
    N = normalize(N + vec3(sl.x, 0., sl.y) * sh * uSwell.w * .5 + vec3(g, 0., -g * bend)); }
  vec3 p = (uToRama * vec4(vWP, 1.)).xyz; vec3 rn = normalize(mat3(uToRama) * N);
  vec3 up = normalize(vec3(-p.xy, 0.));
  vec3 deep = mix(vec3(.004, .035, .11), vec3(.018, .05, .028), uG), shal = mix(vec3(.02, .16, .26), vec3(.07, .13, .05), uG);
  float sw = texture2D(tCloud, vQ / 400.).b;
  vec3 body = mix(deep, shal, sat(.25 + (sw - .5) * .9));
  vec3 L = sunsLight(p, up) + uDayCol * uDay * .25 + uAmb + localLights(p, up);
  float fr = .02 + .98 * pow(clamp(1. - dot(N, V), 0., 1.), 5.);
  vec3 R = reflect(-(mat3(uToRama) * V), rn);
  float A = dot(R.xy, R.xy), B = dot(p.xy, R.xy), C = min(dot(p.xy, p.xy) - RR * RR, -1.);
  vec3 h = p + R * clamp((-B + sqrt(max(B * B - A * C, 0.))) / max(A, 1e-5), 0., 60000.);
  float an = angOf(h.xy);
  vec3 alb = textureLod(tMap, vec2(fract(an / 6.2831853), 1. - clamp((h.z - ${W.footZ.toFixed(1)}) / ${(W.domeZ - W.footZ).toFixed(1)}, 0., 1.)), 5.).rgb;
  vec3 env = alb * (uDayCol * uDay * .9 + uAmb);
  for (int i = 0; i < 3; i++){ float dd = abs(mod(an - VA - float(i) * 2.0943951 + PI, 2. * PI) - PI) * RR;
    float inV = step(VN.x, h.z) * step(h.z, VN.y) + step(VS.x, h.z) * step(h.z, VS.y);
    env += uDayCol * uDay * inV * (exp(-dd / 300.) * 6. + exp(-dd / 1500.) * .5); }
  env = mix(env, uHaze.rgb, .35 * uDay);
  vec3 col = body * L * (1. - fr) + env * fr * 1.1;
  // ripples too fine to draw widen the lobe with distance
  Surf ws = surf(vec3(0.), mix(.12, .3, smoothstep(20., 600., dist)), 0.); ws.f0 = vec3(.02);
  col += min(ggx(ws, N, V, uSunDir), vec3(12.)) * uSunCol * .5;
  // light scattered forward through the thin tops of the chop
  float thru = pow(sat(dot(V, -normalize(uSunDir + N * .5))), 4.) * sat(length(sl) * 2.5);
  col += shal * L * thru * 1.5;
  float foam = 0.;
  if (uSwell.y > 0.){ // light through the face, white water along the crest and streaking down behind
    float brk = uSwell.w, front = 1. - smoothstep(-.1, .3, sd), lit = .7 + .5 * sat(dot(N, uSunDir));
    float hgt = sh * uSwell.y * so.y;
    float big = texture2D(tNoise, vec2(vQ.y / 160., uTime * .04)).g, mid = texture2D(tNoise, vec2(sx / 50. + uTime * .2, vQ.y / 30.)).g;
    // water drawn up the face in long streaks
    float along = sx + hgt * 1.2 * (sx < 0. ? 1. : -1.);
    vec2 fq = vec2(along, vQ.y) + (mid - .5) * 5.;
    float streak = texture2D(tNoise, fq / vec2(40., 30.) - vec2(uTime * .2, 0.)).g * .5 + texture2D(tNoise, fq / vec2(15., 13.) - vec2(uTime * .5, 0.)).b * .4 + texture2D(tNoise, fq / 4.3 - vec2(uTime * 1.2, 0.)).g * .25;
    float churn = texture2D(tNoise, fq / 13. + uTime * vec2(.3, .05)).g * .6 + texture2D(tNoise, fq / 5.3 + uTime * vec2(.7, 0.)).b * .5;
    col *= 1. - .5 * brk * front * smoothstep(-2.6, -1.2, sd) * (1. - sh);
    vec3 thru = mix(vec3(.015, .06, .045), vec3(.1, .3, .2), sh * sh * (.4 + streak)) * L * lit;
    col = mix(col, thru + env * fr * .6, front * smoothstep(.05, .6, sh) * brk * .85);
    float lump = texture2D(tNoise, fq / 60. - vec2(uTime * .08, 0.)).g * .6 + texture2D(tNoise, fq / 23. - vec2(uTime * .2, 0.)).r * .4;
    float crest = smoothstep(.55, .95, sh + (big - .5) * .25 + (lump - .5) * .7);
    float trail = sd > 0. ? exp(-sd * .8) * .5 : smoothstep(.15, .95, sh) * .65 * (.1 + lump * 1.5);
    float lace = smoothstep(-2.2, -1., sd) * (1. - smoothstep(-1.2, -.6, sd)) * .5 * mid;
    foam = smoothstep(.35, .8, (crest * .9 + trail + lace) * (.25 + mix(streak, churn, crest) * 1.15) * (.35 + .75 * brk));
  }
  if (uWake.z > .01){ // churned water and spreading arms behind the raft
    vec2 f = uWake.xy; float al = -dot(vWP.xz, f), ac = abs(dot(vWP.xz, vec2(-f.y, f.x)));
    float ab = max(al, 0.), behind = smoothstep(-2., 2.5, al) * exp(-ab / 30.);
    float core = exp(-sq(ac / (.8 + ab * .07))) * exp(-ab / 14.);
    vec2 wq = vec2(dot(vQ, vec2(-f.y, f.x)), dot(vQ, f));
    float nz = texture2D(tNoise, wq / vec2(5., 14.)).g * .5 + texture2D(tNoise, vQ / 2.7).b * .35 + texture2D(tNoise, vQ / .9).g * .25;
    float wob = texture2D(tNoise, vQ / 11.).r - .5;
    float arm = exp(-sq((ac - 1.5 - ab * .3 + wob * (.6 + ab * .08)) / (.4 + ab * .09))) * (.5 + .5 * sin(ab * 1.3 - ac * 2. + wob * 6.)) * exp(-ab / 25.);
    float wk = (core * .95 + arm * .55) * behind * min(uWake.z, 1.);
    col = mix(col, shal * L * 1.6, sat(wk * .8));
    foam = max(foam, smoothstep(.35, .9, wk * (nz * 1.6 - .05)) * .7);
  }
  col = mix(col, vec3(.8) * L * (uSwell.y > 0. ? .75 + .4 * sat(dot(N, uSunDir)) : 1.), foam);
  if (!gl_FrontFacing) col = body * L * 1.5 + vec3(.3, .5, .3) * uDay * pow(max(V.y * -1., 0.), 3.);
  gl_FragColor = vec4(atmos(col, vWP), 1.); }`,
  });
}

// Soft additive light shaft along -y from the origin.
export function shaft(r0, r1, len, col = [1, 0.95, 0.85], k = 0.1) {
  const g = new THREE.CylinderGeometry(r0, r1, len, 32, 1, true); g.translate(0, -len / 2, 0);
  const m = new THREE.Mesh(g, new THREE.ShaderMaterial({
    uniforms: { uC: U(V(...col)), uK: U(k), uTime: E.uTime, tNoise: E.tNoise }, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, side: THREE.DoubleSide,
    vertexShader: `varying vec2 vUv; varying float vF; varying float vD; void main(){ vUv = uv; vec4 mv = modelViewMatrix * vec4(position, 1.); vD = length(mv.xyz); vF = abs(dot(normalize(normalMatrix * normal), normalize(-mv.xyz))); gl_Position = projectionMatrix * mv; }`,
    fragmentShader: `uniform vec3 uC; uniform float uK, uTime; uniform sampler2D tNoise; varying vec2 vUv; varying float vF; varying float vD;
void main(){ float n = .7 + .6 * texture2D(tNoise, vec2(vUv.x * 2., vUv.y * 3. - uTime * .02)).r;
  gl_FragColor = vec4(uC * uK * vF * vF * n * smoothstep(0., .25, vUv.y) * smoothstep(1., .9, vUv.y) * smoothstep(1., 12., vD), 1.); }`,
  }));
  m.userData.own = true; m.renderOrder = 15; return m;
}
// Point a shaft from a to b.
export function aimShaft(s, a, b, len) { s.position.copy(a); const d = b.clone().sub(a); const l = d.length(); s.quaternion.setFromUnitVectors(V(0, -1, 0), d.normalize()); s.scale.y = l / len; }

// Flat ring marker lying on the ground.
export function ring(r, w, col, k = 1) {
  const g = new THREE.RingGeometry(r - w, r, 64); g.rotateX(-Math.PI / 2);
  const m = new THREE.Mesh(g, new THREE.MeshBasicMaterial({ color: new THREE.Color(...col).multiplyScalar(k), transparent: true, opacity: 0.8, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide }));
  m.userData.own = true; m.renderOrder = 12; return m;
}
// A gate to fly or sail through, facing +z.
export function gate(r, col = [1, 0.7, 0.3]) {
  const mat = new THREE.ShaderMaterial({
    uniforms: { uC: U(V(...col)), uR: U(r), uTime: E.uTime, uO: U(0.85) }, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, side: THREE.DoubleSide,
    vertexShader: `uniform float uR; varying vec2 vP; varying float vF; void main(){ vP = position.xy; vec4 c = modelViewMatrix * vec4(0., 0., 0., 1.);
  float s = length(modelMatrix[0].xyz); vF = smoothstep(.6, 3., length(c.xyz) / (uR * s)); gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.); }`,
    fragmentShader: `uniform vec3 uC; uniform float uR, uTime, uO; varying vec2 vP; varying float vF;
void main(){ float d = length(vP) / uR, a = atan(vP.y, vP.x);
  float seg = smoothstep(.0, .08, abs(fract(a * 1.90986 + uTime * .1) - .5) * 2. - .15);
  float e = (d - 1.) * 70.; float core = exp(-e * e) * seg * 2.2, halo = exp(-abs(d - 1.) * 14.) * .3 + smoothstep(.7, 1., d) * step(d, 1.) * .08;
  gl_FragColor = vec4(uC * (core + halo) * uO * vF, 1.); }`,
  });
  Object.defineProperty(mat, 'opacity', { get: () => mat.uniforms.uO.value, set: v => { mat.uniforms.uO.value = v; } });
  const m = new THREE.Mesh(new THREE.RingGeometry(r * 0.7, r * 1.3, 96), mat);
  m.userData.own = true; m.renderOrder = 12;
  return m;
}

export function dispose(root) {
  root.traverse(o => {
    if (o.userData.own) { o.geometry?.dispose(); for (const m of [].concat(o.material || [])) if (!m.userData.keep) m.dispose(); }
    if (o.isInstancedMesh) o.dispose();
    if (o.isSkinnedMesh) { o.skeleton.dispose(); o.material.dispose(); }
    if (o.isSprite) o.material.dispose();
  });
  root.parent?.remove(root);
}
