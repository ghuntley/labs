// Terrain, trees, grass, rocks and water.
import * as THREE from 'three';
import { lib, surface, tile, grade, setOf, mat } from './materials.js';
import { patch, shared, atmos, FOG_GLSL, FINITE_GLSL } from './atmos.js';
import { loadTex, packRed } from './assets.js';
import { RELIEF } from './manifest.js';
import { marcher, REACH } from './relief.js';
import { Geo } from './geo.js';
import { hasRange, rangeOf } from './range.js';
import { rng, fbm, clamp, lerp, smoothstep } from '../../core/util.js';

// ---------------------------------------------------------------- terrain
export function terrainMats(L) {
  const t = L.terrain; if (!t || t.ground === 'vector') return [];
  return [t.ground, t.alt, t.rock, L.paths[0]?.mat || t.alt].map(setOf);
}
export function buildTerrain(L, q) {
  const t = L.terrain, R = L.r, walled = hasRange(L), wall = walled && rangeOf(L, q);
  const n = q.detail ? 200 : 110, ext = walled ? R * 1.25 : Math.max(900, R * 3.2);
  // dense in the middle, stretched toward the horizon
  const coord = i => { const u = i / n * 2 - 1, a = Math.abs(u), k = walled ? 0.9 : 0.7; const v = a < k ? a / k * R * 1.05 : R * 1.05 + ((a - k) / (1 - k)) ** (walled ? 1.2 : 2.2) * (ext - R * 1.05); return Math.sign(u) * v; };
  const xs = Array.from({ length: n + 1 }, (_, i) => coord(i));
  const H = new Float32Array((n + 1) * (n + 1));
  for (let j = 0; j <= n; j++) for (let i = 0; i <= n; i++) {
    let h = walled ? wall.ground(xs[i], xs[j]) : L.height(xs[i], xs[j]); const d = Math.hypot(xs[i], xs[j]);
    if (walled) h -= smoothstep(wall.r0 + 4, wall.r0 + R * 0.1, d) * 30;
    else if (t.edge && d > R * 1.6) h += smoothstep(R * 1.6, ext * 0.8, d) * t.edge * 2.2 * (0.5 + Math.abs(fbm(xs[i] / 300, xs[j] / 300, 5, 4)) * 2);
    H[j * (n + 1) + i] = h;
  }
  const P = [], Nn = [], Wt = [], I = [];
  for (let j = 0; j <= n; j++) for (let i = 0; i <= n; i++) {
    const k = j * (n + 1) + i, x = xs[i], z = xs[j], h = H[k];
    const i0 = Math.max(0, i - 1), i1 = Math.min(n, i + 1), j0 = Math.max(0, j - 1), j1 = Math.min(n, j + 1);
    const dx = (H[j * (n + 1) + i1] - H[j * (n + 1) + i0]) / (xs[i1] - xs[i0]), dz = (H[j1 * (n + 1) + i] - H[j0 * (n + 1) + i]) / (xs[j1] - xs[j0]);
    const l = Math.hypot(dx, 1, dz); P.push(x, h, z); Nn.push(-dx / l, 1 / l, -dz / l);
    const near = Math.abs(x) < R * 1.3 && Math.abs(z) < R * 1.3;
    const pd = near && L.paths.length ? L.pathDist(x, z).d : 99;
    const alt = smoothstep(0.0, 0.25, fbm(x / 40, z / 40, 3, 3)) * 0.8 + (t.grass ? smoothstep(R, R * 2, Math.hypot(x, z)) * 0.5 : 0);
    const rock = Math.max(smoothstep(0.82, 0.68, 1 / l), t.water !== undefined ? 0 : 0);
    const snow = t.snow ? smoothstep(t.snow, t.snow + 60, h + fbm(x / 50, z / 50, 2) * 40) * smoothstep(0.5, 0.75, 1 / l) : 0;
    Wt.push(clamp(alt + (t.water !== undefined ? smoothstep(t.water + 3, t.water + 1, h) : 0), 0, 1), rock, 1 - smoothstep(-0.5, 1.2, pd), snow);
    if (i < n && j < n) I.push(k, k + n + 1, k + 1, k + 1, k + n + 1, k + n + 2);
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(Nn, 3)); g.setAttribute('aW', new THREE.Float32BufferAttribute(Wt, 4)); g.setIndex(I);
  g.computeBoundingSphere();
  let m;
  if (t.ground === 'vector') m = vectorMat();
  else {
    const names = [t.ground, t.alt, t.rock, L.paths[0]?.mat || t.alt];
    const tintOf = nm => { const c = mat(nm).color; return new THREE.Vector3(c.r, c.g, c.b); };
    const big = t.tex || 1;
    const U = { uK: { value: new THREE.Vector4(...names.map(nm => tile(setOf(nm)) / big)) }, uTint: { value: new THREE.Vector3(...(t.tint || [1, 1, 1])) } };
    names.forEach((nm, i) => { const s = lib.tex[setOf(nm)]; U['tC' + i] = { value: s.c }; U['tN' + i] = { value: s.m || lib.noise }; U['uG' + i] = { value: tintOf(nm) }; });
    m = new THREE.MeshStandardMaterial({ roughness: 0.9, metalness: 0 });
    const det = !!q.detail, steps = det && lib.wear ? Math.min(q.pom || 0, 20) : 0, shadow = steps && q.selfShadow;
    if (steps) {
      const res = steps > 10 ? 512 : 256;
      U.tH = { value: packRed(names.map(nm => lib.tex[setOf(nm)].h), res) }; U.tWear = { value: lib.wear };
      U.uD = { value: new THREE.Vector4(...names.map(nm => Math.min(RELIEF[setOf(nm)] || 0.01, 0.04) * big)) };
      // per layer: how readily it holds water, and how much light passes into it
      const wetOf = nm => (nm === 'wetroad' ? 1.3 : /mud|asphalt|snowroad/.test(nm) ? 1 : /cobble|paving|flag|cfloor|polished|gravel|dirt|burned/.test(nm) ? 0.8 : 0.35);
      const sssOf = nm => (nm === 'snow' ? 0.6 : /grass|leaves|moss|forest/.test(nm) ? 0.25 : 0);
      const seamOf = nm => (/polished|cfloor|concrete/.test(nm) ? 1 : 0);
      U.uWet = { value: new THREE.Vector4(...names.map(wetOf)) }; U.uSss = { value: new THREE.Vector4(...names.map(sssOf)) }; U.uSsm = { value: new THREE.Vector4(...names.map(seamOf)) };
      U.uRes = { value: res };
    }
    const B1 = big.toFixed(1);
    surface(m, 'terrain' + det + big + steps + (shadow ? 'h' : ''), sh => {
      Object.assign(sh.uniforms, U);
      sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\nattribute vec4 aW; varying vec4 vW; varying vec3 vWP; varying vec3 vWN;')
        .replace('#include <begin_vertex>', '#include <begin_vertex>\nvW = aW; vWP = position; vWN = normal;');
      sh.fragmentShader = sh.fragmentShader.replace('#include <common>', `#include <common>
varying vec4 vW; varying vec3 vWP; varying vec3 vWN; uniform vec4 uK; uniform vec3 uTint, uG0, uG1, uG2, uG3; uniform sampler2D tC0, tC1, tC2, tC3, tN0, tN1, tN2, tN3;
const mat2 ROT = mat2(0.8, 0.6, -0.6, 0.8);
vec2 tdx, tdy;
vec3 tap(sampler2D t, vec2 p, float k){ return ${steps ? 'textureGrad(t, p * k, tdx * k, tdy * k)' : 'texture2D(t, p * k)'}.rgb; }
vec3 samp(sampler2D t, vec2 p, float k, float far){ vec3 a = tap(t, p, k); ${det ? `vec3 b = ${steps ? 'textureGrad(t, ROT * p * k * 0.23 + 0.37, ROT * tdx * k * 0.23, ROT * tdy * k * 0.23)' : 'texture2D(t, ROT * p * k * 0.23 + 0.37)'}.rgb; return mix(a, b, 0.35 + far * 0.5);` : 'return a;'} }
${steps ? `uniform sampler2D tH, tWear; uniform vec4 uD, uWet, uSss, uSsm; uniform float uRes;
vec4 gL; float gK, gLod, gSeamK;
float tseam(vec2 p){ vec2 e = (0.5 - abs(fract(p / 4.0) - 0.5)) * 4.0; return min(e.x, e.y); }
float groundH(vec2 p){ float h = dot(textureLod(tH, p * gK, gLod), gL); return gSeamK > 0.5 ? min(0.8 + h * 0.2, smoothstep(0.004, 0.02, tseam(p))) : h; }
${REACH}
${marcher('march', 'groundH', steps)}` : ''}`)
        .replace('#include <map_fragment>', `
vec2 tuv = vWP.xz; float dist = length(vWP - cameraPosition) / ${B1}; float far = smoothstep(20.0, 160.0, dist);
tdx = dFdx(tuv); tdy = dFdy(tuv);
vec2 muv = tuv / ${B1};
vec4 nz = texture2D(tNoise, muv * 0.013); float nz2 = texture2D(tNoise, muv * 0.11).g;
float wa = smoothstep(0.3, 0.7, vW.x + (nz2 - 0.5) * 0.8 * step(0.01, vW.x));
float wr = smoothstep(0.3, 0.6, vW.y + (nz2 - 0.5) * 0.5);
float wp = smoothstep(0.35, 0.65, vW.z + (nz2 - 0.5) * 0.6 * step(0.02, vW.z));
vec3 gN = normalize(vWN);
${steps ? `// layers meet along their own relief: stones poke through soil before soil covers them
if (wa > 0.01 && wa < 0.99) { float h0 = textureGrad(tH, tuv * uK.x, tdx * uK.x, tdy * uK.x).r, h1 = textureGrad(tH, tuv * uK.y, tdx * uK.y, tdy * uK.y).g; wa = mix(smoothstep(0.35, 0.65, wa + (h1 - h0) * 0.5 * (1.0 - abs(wa * 2.0 - 1.0))), wa, far); }
if (wp > 0.01 && wp < 0.99) { float h0 = textureGrad(tH, tuv * uK.x, tdx * uK.x, tdy * uK.x).r, h1 = textureGrad(tH, tuv * uK.w, tdx * uK.w, tdy * uK.w).a; wp = mix(smoothstep(0.35, 0.65, wp + (h1 - h0) * 0.5 * (1.0 - abs(wp * 2.0 - 1.0))), wp, far); }
gL = wr > 0.5 ? vec4(0, 0, 1, 0) : wp > 0.5 ? vec4(0, 0, 0, 1) : wa > 0.5 ? vec4(0, 1, 0, 0) : vec4(1, 0, 0, 0);
gK = dot(uK, gL) * (wr > 0.5 ? 0.5 : 1.0); gSeamK = dot(uSsm, gL);
float gD = dot(uD, gL), gNear = 1.0 - smoothstep(14.0, 30.0, dist);
vec4 lay = vec4((1.0 - wa) * (1.0 - wp), wa * (1.0 - wp), 0.0, wp) * (1.0 - wr) + vec4(0.0, 0.0, wr, 0.0);
{ vec2 a = tdx * gK * uRes, b = tdy * gK * uRes; gLod = max(0.0, 0.5 * log2(max(max(dot(a, a), dot(b, b)), 1e-8)) - 0.5); }
// a crest seen edge-on falls away, so the ray may pass clean through the relief
vec3 dpx = dFdx(vWP), dpy = dFdy(vWP), dnx = dFdx(vWN), dny = dFdy(vWN);
float curv = clamp((dot(dnx, dpx) + dot(dny, dpy)) / max(dot(dpx, dpx) + dot(dpy, dpy), 1e-8), 0.0, 0.5);
if (gNear > 0.01) {
  vec3 ray = normalize(vWP - cameraPosition); float n = -dot(ray, gN); vec2 t2 = ray.xz;
  float D = gD * gNear, k = 0.5 * curv * dot(t2, t2) * 4.0; n = max(n, k > 1e-3 ? 0.03 : 0.12);
  bool esc; float sMax = reach(n, k, D, esc);
  bool hit; float s = march(tuv, vec2(1.0), t2, n, k, D, sMax, floor(mix(${steps}.0, ${Math.max(4, steps >> 2)}.0, n)), hit);
  if (!hit && esc && gNear > 0.5) discard;
  tuv += t2 * s;
  ${shadow ? 'gShade = mix(1.0, marchShadow(tuv, vec2(1.0), uSunDir.xz, dot(uSunDir, gN), D, max(n * s - k * s * s, 0.0)), gNear * 0.8);' : ''}
}
float gH = mix(dot(textureGrad(tH, tuv * gK, tdx * gK, tdy * gK), gL), 0.6, far);
float gSeam = gSeamK > 0.5 ? mix(smoothstep(0.005, 0.025 + length(tdx), tseam(tuv)), 0.97, smoothstep(0.03, 0.3, length(tdx))) : 1.0;` : ''}
vec3 tc = samp(tC0, tuv, uK.x, far) * uG0;
if (wa > 0.01) tc = mix(tc, samp(tC1, tuv, uK.y, far) * uG1, wa);
if (wp > 0.01) tc = mix(tc, tap(tC3, tuv, uK.w) * uG3, wp);
vec3 bw = abs(vWN); bw = pow(bw, vec3(4.0)); bw /= bw.x + bw.y + bw.z;
if (wr > 0.01) { vec3 q = vec3(tuv.x, vWP.y, tuv.y) * uK.z * 0.5; vec3 rc = texture2D(tC2, q.zy).rgb * bw.x + tap(tC2, tuv, uK.z * 0.5) * bw.y + texture2D(tC2, q.xy).rgb * bw.z;
${det ? `if (far > 0.01) { vec3 q2 = q * 0.13 + 0.21; vec3 r2 = texture2D(tC2, q2.zy).rgb * bw.x + texture2D(tC2, q2.xz).rgb * bw.y + texture2D(tC2, q2.xy).rgb * bw.z; rc = mix(rc, r2 * (0.7 + 0.6 * texture2D(tNoise, q2.xy * 0.7 + q2.z * 0.3).g), far * 0.85); }` : ''}
tc = mix(tc, rc * uG2, wr); }
tc *= uTint * (0.75 + 0.5 * nz.r) * mix(vec3(1.0), vec3(1.15, 1.05, 0.8), smoothstep(0.5, 0.8, nz.g) * 0.6);
tc *= mix(1.0, 0.72 + 0.56 * texture2D(tNoise, muv * 0.0031 + 0.5).r, far);
float snowW = smoothstep(0.4, 0.6, vW.w + (nz2 - 0.5) * 0.4);
tc = mix(tc, vec3(0.8, 0.83, 0.9), snowW);
${steps ? `float gRough = 0.0, gPool = 0.0, gWet = 0.0, gAO = mix(1.0, 0.6 + 0.4 * smoothstep(0.0, 0.7, gH), 0.7 * (1.0 - far));
{
  vec3 w1 = tap(tWear, muv, 0.31), w2 = tap(tWear, muv + 7.3, 0.043);
  float smudge = (w1.r - 0.5) * 1.4 + (w2.r - 0.5) * 1.4;
  gRough = smudge * 0.12; tc *= 1.0 + smudge * 0.08;
  tc *= mix(0.55, 1.0, gSeam); gAO *= mix(0.6, 1.0, gSeam);
  float dirt = saturate(uAge.x * (smoothstep(0.5, 0.85, w2.b + (w1.r - 0.5) * 0.4) * 0.6 + (1.0 - gH) * 0.3 + (1.0 - gSeam) * 0.5));
  tc = mix(tc, tc * 0.6 + uGrime * 0.2, dirt * 0.6); gRough += dirt * 0.1;
  if (uAge.y > 0.0) { float mm = smoothstep(0.75, 0.95, w2.r * 0.5 + w1.b * 0.5 + (1.0 - gH) * 0.3 + (uAge.y - 0.5) * 0.4) * (wr + wp * 0.6); tc = mix(tc, vec3(0.07, 0.085, 0.03) * (0.5 + 1.0 * w1.b), mm * 0.7); }
  float wet = uAge.z * dot(uWet, lay);
  if (wet > 0.0) {
    gPool = smoothstep(0.7, 0.76, w2.r * 0.85 + w1.r * 0.15 + (0.5 - gH) * 0.08 + (wet - 0.8) * 0.3) * smoothstep(0.3, 0.6, wet) * smoothstep(0.93, 0.98, gN.y);
    gWet = saturate(wet) * 0.6; tc *= 1.0 - max(gWet, gPool) * 0.35; gShade = mix(gShade, 1.0, gPool);
  }
  gSSS = max(dot(uSss, lay), snowW); gSSSCol = snowW > 0.5 || tc.b > tc.r ? vec3(0.6, 0.8, 1.2) : vec3(0.9, 1.1, 0.4);
}` : ''}
diffuseColor.rgb = tc;`)
        .replace('#include <roughnessmap_fragment>', `vec3 tn = vec3(0.5, 0.5, 0.9);
${det ? `if (far < 0.99) { tn = tap(tN0, tuv, uK.x); if (wa > 0.01) tn = mix(tn, tap(tN1, tuv, uK.y), wa); if (wp > 0.01) tn = mix(tn, tap(tN3, tuv, uK.w), wp); if (wr > 0.01) tn = mix(tn, tap(tN2, tuv, uK.z * 0.5), wr); tn = mix(tn, vec3(0.5, 0.5, 0.9), far); }` : ''}
float roughnessFactor = clamp(tn.b, 0.3, 1.0);
${steps ? 'roughnessFactor = clamp(roughnessFactor + gRough, 0.25, 1.0); roughnessFactor = mix(mix(roughnessFactor, 0.3, gWet), 0.05, gPool);' : ''}`)
        .replace('#include <normal_fragment_maps>', `{ vec2 d = (tn.xy * 2.0 - 1.0) * 1.2${steps ? ' * (1.0 - gPool)' : ''}; vec3 wn = normalize(vWN + vec3(d.x, 0.0, -d.y)); normal = normalize((viewMatrix * vec4(wn, 0.0)).xyz); }`)
        .replace('#include <aomap_fragment>', steps ? 'reflectedLight.indirectDiffuse *= gAO; reflectedLight.indirectSpecular *= gAO; reflectedLight.directDiffuse *= mix(1.0, gAO, 0.4);' : '');
    });
  }
  const mesh = new THREE.Mesh(g, m); mesh.receiveShadow = true; mesh.userData.own = true;
  // height of the drawn surface, which only approximates L.height between vertices
  const cellOf = v => { let a = 0, b = n; while (b - a > 1) { const c = (a + b) >> 1; if (xs[c] <= v) a = c; else b = c; } return a; };
  mesh.userData.at = (x, z) => {
    const i = cellOf(x), j = cellOf(z), u = clamp((x - xs[i]) / (xs[i + 1] - xs[i]), 0, 1), v = clamp((z - xs[j]) / (xs[j + 1] - xs[j]), 0, 1), k = j * (n + 1) + i;
    return u + v < 1 ? H[k] + (H[k + 1] - H[k]) * u + (H[k + n + 1] - H[k]) * v : H[k + n + 2] + (H[k + n + 1] - H[k + n + 2]) * (1 - u) + (H[k + 1] - H[k + n + 2]) * (1 - v);
  };
  return mesh;
}

export function vectorMat() {
  return new THREE.ShaderMaterial({
    uniforms: { uTime: shared.uTime },
    vertexShader: 'varying vec3 vP; void main(){ vP = (modelMatrix * vec4(position,1.0)).xyz; gl_Position = projectionMatrix * viewMatrix * vec4(vP,1.0); }',
    fragmentShader: `varying vec3 vP; uniform float uTime;
void main(){ vec2 g = vP.xz / 8.0; vec2 w = fwidth(g); vec2 l = abs(fract(g - 0.5) - 0.5) / w; float line = 1.0 - min(min(l.x, l.y), 1.0);
float d = length(vP.xz - cameraPosition.xz); float f = exp(-d * 0.006); float pulse = 0.6 + 0.4 * sin(length(vP.xz) * 0.05 - uTime * 2.0);
gl_FragColor = vec4(vec3(0.15, 2.0, 0.5) * line * f * pulse + vec3(0.0, 0.01, 0.004), 1.0); }`,
  });
}

// ---------------------------------------------------------------- foliage
let leafTex = null, leafMat = null;
export async function loadFoliage() { leafTex ||= await loadTex('foliage.webp', { srgb: true }); }
const cellUV = (c, u, v) => [(c % 4 + u) / 4, (Math.floor(c / 4) + 1 - v) / 2];

function foliageMat() {
  if (leafMat) return leafMat;
  const m = leafMat = new THREE.MeshStandardMaterial({ map: leafTex, alphaTest: 0.42, side: THREE.DoubleSide, vertexColors: true, roughness: 0.75 });
  const sway = `vec3 wp0 = (modelMatrix * instanceMatrix * vec4(position, 1.0)).xyz;
float ph = wp0.x * 0.15 + wp0.z * 0.11; float sw = aSway * uWind;
transformed.x += (sin(uTime * 1.3 + ph) * 0.12 + sin(uTime * 3.1 + ph * 3.0 + position.y) * 0.03) * sw; transformed.z += cos(uTime * 1.1 + ph) * 0.08 * sw;`;
  const head = '#include <common>\nattribute float aSway; uniform float uTime, uWind;';
  surface(m, 'leaf', sh => {
    sh.uniforms.uWind = shared.uWind;
    sh.vertexShader = sh.vertexShader.replace('#include <common>', head).replace('#include <begin_vertex>', '#include <begin_vertex>\n' + sway);
    sh.fragmentShader = sh.fragmentShader
      .replace('#ifdef DOUBLE_SIDED\nnormal *= faceDirection;\n#endif', '')
      .replace('#include <map_fragment>', `vec4 tx = texture2D(map, vMapUv); tx.a *= 1.0 + max(0.0, log2(max(length(fwidth(vMapUv)) * 2048.0, 1.0))) * 0.22; diffuseColor *= tx;
gSSS = 0.5; gSSSCol = vec3(1.0, 1.05, 0.55);`)
      .replace('#include <normal_fragment_maps>', `{ // each leaf tilts its own way
  vec2 j = texture2D(tNoise, vMapUv * 9.0).gb - 0.5; normal = normalize(normal + vec3(j.x, j.y, j.x - j.y) * 0.5); roughnessFactor = 0.7 + j.x * 0.3; }`)
      .replace('#include <aomap_fragment>', `#include <aomap_fragment>
{ vec3 vd = normalize(vFogW - cameraPosition); float tr = pow(max(dot(vd, uSunDir), 0.0), 4.0); reflectedLight.directDiffuse += diffuseColor.rgb * uSunCol * (0.22 + tr * 1.2) * vec3(1.0, 1.0, 0.6); }`);
  });
  const d = m.userData.depth = new THREE.MeshDepthMaterial({ depthPacking: THREE.RGBADepthPacking, map: leafTex, alphaTest: 0.42 });
  d.onBeforeCompile = sh => { sh.uniforms.uTime = shared.uTime; sh.uniforms.uWind = shared.uWind; sh.vertexShader = sh.vertexShader.replace('#include <common>', head).replace('#include <begin_vertex>', '#include <begin_vertex>\n' + sway); };
  return m;
}

class Cards {
  constructor() { this.p = []; this.n = []; this.uv = []; this.c = []; this.s = []; this.i = []; }
  v(p, n, uv, c, s) { this.p.push(...p); const l = Math.hypot(...n) || 1; this.n.push(n[0] / l, n[1] / l, n[2] / l); this.uv.push(...uv); this.c.push(...c); this.s.push(s); return this.p.length / 3 - 1; }
  quad(a, b, c, d) { this.i.push(a, b, c, a, c, d); }
  card(cell, o, size, R, center, col, sway, shade) {
    const th = R() * 6.283, ph = Math.acos(R() * 2 - 1), f = new THREE.Vector3(Math.sin(ph) * Math.cos(th), Math.cos(ph) * 0.8, Math.sin(ph) * Math.sin(th)).normalize();
    const t = new THREE.Vector3().crossVectors(f, Math.abs(f.y) > 0.9 ? new THREE.Vector3(1, 0, 0) : new THREE.Vector3(0, 1, 0)).normalize(), b = new THREE.Vector3().crossVectors(f, t);
    const ids = [[-1, -1], [1, -1], [1, 1], [-1, 1]].map(([x, y]) => {
      const p = [o[0] + (t.x * x + b.x * y) * size, o[1] + (t.y * x + b.y * y) * size, o[2] + (t.z * x + b.z * y) * size];
      const n = [p[0] - center[0], p[1] - center[1] + 0.5, p[2] - center[2]];
      const k = shade * (0.75 + 0.35 * clamp(n[1] / 3 + 0.5, 0, 1));
      return this.v(p, n, cellUV(cell, x * 0.5 + 0.5, y * 0.5 + 0.5), col.map(c => c * k), sway);
    });
    this.quad(...ids);
  }
  build() {
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(this.p, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(this.n, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(this.uv, 2));
    g.setAttribute('color', new THREE.Float32BufferAttribute(this.c, 3)); g.setAttribute('aSway', new THREE.Float32BufferAttribute(this.s, 1)); g.setIndex(this.i); g.computeBoundingSphere(); return g;
  }
}

const TREES = {
  oak: { h: 9, r: 3.6, trunk: 3.2, cell: 0, col: [0.16, 0.27, 0.07], n: 70 },
  maple: { h: 10, r: 3.0, trunk: 3.5, cell: 1, col: [0.2, 0.3, 0.07], n: 64 },
  autumn: { h: 9, r: 3.2, trunk: 3.2, cell: 1, col: [0.85, 0.36, 0.05], n: 60 },
  red: { h: 8, r: 3.0, trunk: 3, cell: 1, col: [0.6, 0.1, 0.04], n: 60 },
  bare: { h: 9, r: 3, trunk: 3, cell: 6, col: [0.2, 0.17, 0.14], n: 16, bare: 1 },
  pine: { h: 13, r: 2.8, fir: 1, col: [0.08, 0.17, 0.08] },
  spruce: { h: 15, r: 2.4, fir: 1, col: [0.07, 0.15, 0.11] },
  bush: { h: 1.6, r: 1.1, trunk: 0, cell: 7, col: [0.14, 0.24, 0.07], n: 14 },
  fern: { h: 1, r: 0.8, fern: 1, col: [0.16, 0.3, 0.07] },
};
const treeCache = {};
function treeGeo(kind, lod) {
  const key = kind + lod; if (treeCache[key]) return treeCache[key];
  const T = TREES[kind], R = rng(kind.length * 977 + kind.charCodeAt(1)), B = new Geo(tile('bark')).relief(null), C = new Cards();
  const vary = () => { const k = R.range(0.8, 1.2); return [T.col[0] * k * R.range(0.9, 1.15), T.col[1] * k, T.col[2] * k]; };
  if (T.fir) {
    if (lod) B.cyl(0, -0.5, 0, 0.3, 0.03, T.h, 4, { open: true }); else B.lathe([[0.5, -0.5], [0.32, 0.4], [0.27, 1.5], [0.03, T.h - 0.5]], 9);
    const tiers = lod ? 6 : 12;
    for (let t = 0; t < tiers; t++) {
      const u = t / tiers, y = T.h * (0.18 + 0.8 * u), len = T.r * (1 - u) ** 0.9 + 0.5, n = lod ? 5 : Math.round(8 - u * 3), a0 = R() * 6;
      for (let i = 0; i < n; i++) {
        const a = a0 + i / n * 6.283 + R.range(-0.2, 0.2), ca = Math.cos(a), sa = Math.sin(a), L = len * R.range(0.85, 1.15), w = L * (lod ? 0.6 : 0.45), col = vary();
        for (let q = 0; q < (lod ? 1 : 2); q++) {
          const tilt = q ? 1.2 : 0.3, sx = -sa * Math.cos(tilt) * w, sy = Math.sin(tilt) * w, sz = ca * Math.cos(tilt) * w, base = C.p.length / 3;
          for (let k = 0; k <= 2; k++) { const f = k / 2; for (const s of [-1, 1]) C.v([ca * L * f + sx * s, y - L * (0.4 - u * 0.4) * f * f + sy * s, sa * L * f + sz * s], [ca, 0.7, sa], cellUV(2, f, s * 0.5 + 0.5), col.map(c => c * (0.45 + 0.35 * k) * (0.7 + 0.4 * u)), f * 0.6); }
          C.quad(base, base + 2, base + 3, base + 1); C.quad(base + 2, base + 4, base + 5, base + 3);
        }
      }
    }
  } else if (T.fern) {
    for (let i = 0; i < 3; i++) { const a = i * 1.047, x = Math.cos(a) * 0.8, z = Math.sin(a) * 0.8, col = vary(); const ids = [[-1, 0], [1, 0], [1, 1], [-1, 1]].map(([u, v]) => C.v([x * u, v * 1.1 - 0.05, z * u], [x * u * 0.5, 1, z * u * 0.5], cellUV(3, u * 0.5 + 0.5, v), col.map(c => c * (0.5 + v * 0.6)), v * 0.5)); C.quad(...ids); }
  } else {
    const cy = T.trunk + (T.h - T.trunk) / 2, ry = (T.h - T.trunk) / 2, ctr = [0, cy, 0], clumps = [];
    if (T.trunk) {
      const tr = T.h * 0.035;
      B.tube([[0, -0.6, 0], [0.05, T.trunk * 0.5, 0], [0, T.trunk, 0.05], [0.2, cy + ry * 0.4, 0]], u => tr * (1.5 - u * 1.3) * (u === 0 ? 1.3 : 1), lod ? 4 : 8);
      if (!lod) { const Q = rng(kind.length * 31); for (let i = 0; i < 5; i++) { const a = i * 1.2566 + Q(), c = Math.cos(a), s = Math.sin(a), l = tr * Q.range(2.6, 3.8); // roots flare into the ground
        B.tube([[c * tr * 0.5, tr * 1.6, s * tr * 0.5], [c * tr * 1.5, tr * 0.45, s * tr * 1.5], [c * l, -0.15, s * l]], u => tr * (0.5 - u * 0.38), 5); } }
      const nb = lod ? 0 : T.bare ? 9 : 6;
      for (let i = 0; i < nb; i++) {
        const a = i * 2.4, y0 = T.trunk * R.range(0.8, 1.3), e = [Math.cos(a) * T.r * 0.65, cy + R.range(-0.4, 0.6) * ry, Math.sin(a) * T.r * 0.65];
        B.tube([[0, y0, 0], [e[0] * 0.5, lerp(y0, e[1], 0.6), e[2] * 0.5], e], u => tr * 0.55 * (1 - u * 0.8), 5); clumps.push(e);
        if (!T.bare) for (let k = 0; k < 2; k++) { const m0 = [e[0] * 0.6, lerp(y0, e[1], 0.68), e[2] * 0.6], b = a + (k ? 0.7 : -0.7); B.tube([m0, [Math.cos(b) * T.r * 0.8, e[1] + 0.4 + k * 0.5, Math.sin(b) * T.r * 0.8]], u => tr * 0.2 * (1 - u * 0.8), 4); }
        if (T.bare) for (let k = 0; k < 3; k++) B.tube([e, [e[0] * 1.4 + R.range(-1, 1), e[1] + R.range(0.5, 2), e[2] * 1.4 + R.range(-1, 1)]], u => 0.05 * (1 - u * 0.9), 3);
      }
      clumps.push([0, cy + ry * 0.6, 0]);
    } else clumps.push([0, cy, 0]);
    const n = lod ? Math.ceil(T.n / 4) : T.n;
    for (let i = 0; i < n; i++) {
      const c = clumps[i % clumps.length], sp = T.trunk ? (lod ? T.r : T.r * 0.55) : T.r * 0.8, o0 = lod ? ctr : c;
      const d = new THREE.Vector3(R.range(-1, 1), R.range(-0.7, 1), R.range(-1, 1)).normalize().multiplyScalar(sp * R.range(0.4, 1));
      const o = [o0[0] + d.x, Math.max(0.4, o0[1] + d.y * (lod ? ry / T.r : 0.8)), o0[2] + d.z];
      const out = clamp(Math.hypot(o[0], (o[1] - cy) * T.r / ry, o[2]) / T.r, 0, 1.2);
      C.card(T.cell, o, (T.trunk ? 1.25 : 0.6) * (lod ? 1.9 : 1) * R.range(0.8, 1.2) * (T.bare ? 1.4 : 1), R, [0, cy - ry * 0.3, 0], vary(), T.trunk ? 1 : 0.4, 0.45 + 0.6 * out);
    }
  }
  return treeCache[key] = { bark: B.count ? B.build() : null, leaf: C.build() };
}

/** Stand scenery that lies out on the mountain wall on its surface. */
function seated(items, L, q) {
  if (!hasRange(L)) return items;
  const G = rangeOf(L, q);
  return items.map(t => (Math.hypot(t.x, t.z) > L.r * 1.04 ? { ...t, y: G.ground(t.x, t.z) - (t.k === 'tree' ? 0.5 : 0) } : t));
}

export function buildTrees(items, L, q) {
  const grp = new THREE.Group(); if (!items.length) return grp;
  items = seated(items, L, q);
  const fm = foliageMat(), M = new THREE.Matrix4(), Q = new THREE.Quaternion(), V = new THREE.Vector3(), S = new THREE.Vector3(), up = new THREE.Vector3(0, 1, 0), col = new THREE.Color();
  const buckets = new Map();
  items.forEach((t, i) => {
    const small = t.kind === 'bush' || t.kind === 'fern', far = Math.hypot(t.x, t.z) > L.r * 1.05;
    if ((far || small) && (i * 0.618) % 1 > q.trees) return;
    if (!q.detail && small) return;
    const lod = far || !q.detail ? 1 : 0, ch = 120, key = `${t.kind}|${lod}|${Math.floor(t.x / ch)}|${Math.floor(t.z / ch)}`;
    if (!buckets.has(key)) buckets.set(key, []); buckets.get(key).push(t);
  });
  for (const [key, list] of buckets) {
    const [kind, lod] = key.split('|'), G = treeGeo(kind, +lod);
    for (const [g, m] of [[G.bark, mat('bark')], [G.leaf, fm]]) {
      if (!g) continue;
      const im = new THREE.InstancedMesh(g, m, list.length);
      list.forEach((t, i) => { M.compose(V.set(t.x, t.y, t.z), Q.setFromAxisAngle(up, t.a), S.set(t.s, t.s * (0.9 + t.v * 0.25), t.s)); im.setMatrixAt(i, M); im.setColorAt(i, col.setScalar(0.8 + t.v * 0.4)); });
      im.castShadow = lod === '0' && kind !== 'fern'; im.receiveShadow = true; if (m === fm) im.customDepthMaterial = fm.userData.depth;
      im.computeBoundingSphere(); im.userData.shared = true; grp.add(im);
    }
  }
  return grp;
}

/** Clipped hedges: a dark core dressed in leaves. Each item is a box. */
export function buildHedges(items, q) {
  const grp = new THREE.Group(); if (!items.length) return grp;
  const t0 = items[0], len = Math.max(t0.w, t0.d), th = Math.min(t0.w, t0.d), h = t0.h, key = `hedge${len}|${th}|${h}|${q.trees}`;
  let G = treeCache[key];
  if (!G) {
    const R = rng(31), B = new Geo(tile('moss')), C = new Cards(), col = [0.1, 0.2, 0.06];
    B.block(0, -0.2, 0, len - 0.3, h, th - 0.3, 0.25, { lo: 0.5 });
    const f = new THREE.Vector3(), a = new THREE.Vector3(), b = new THREE.Vector3(), up = new THREE.Vector3(0, 1, 0), n = Math.round(len * h * 9 * Math.max(0.35, q.trees)), size = 0.42 / Math.sqrt(Math.max(0.35, q.trees));
    for (let i = 0; i < n; i++) {
      const u = R(), x = R.range(-len / 2, len / 2); let o, N;
      if (u < 0.72) { const s = R() < 0.5 ? -1 : 1; o = [x, R.range(0.1, h), s * (th / 2 - 0.12)]; N = [0, 0.15, s]; }
      else if (u < 0.9) { o = [x, h - 0.12, R.range(-th / 2, th / 2)]; N = [0, 1, o[2] / th]; }
      else { const s = R() < 0.5 ? -1 : 1; o = [s * (len / 2 - 0.12), R.range(0.1, h), R.range(-th / 2, th / 2)]; N = [s, 0.15, 0]; }
      f.set(N[0] + R.range(-0.8, 0.8), N[1] + R.range(-0.8, 0.8), N[2] + R.range(-0.8, 0.8)).normalize();
      a.crossVectors(f, Math.abs(f.y) > 0.9 ? new THREE.Vector3(1, 0, 0) : up).normalize().applyAxisAngle(f, R() * 6.28); b.crossVectors(f, a);
      const sz = size * R.range(0.8, 1.25), k = (0.45 + 0.6 * clamp(o[1] / h, 0, 1)) * R.range(0.8, 1.2), c = [col[0] * k * R.range(0.9, 1.2), col[1] * k, col[2] * k], cell = R() < 0.7 ? 7 : 0;
      C.quad(...[[-1, -1], [1, -1], [1, 1], [-1, 1]].map(([s, t]) => C.v([o[0] + (a.x * s + b.x * t) * sz, o[1] + (a.y * s + b.y * t) * sz, o[2] + (a.z * s + b.z * t) * sz], [N[0] + (a.x * s + b.x * t) * 0.4, N[1] + 0.3 + (a.y * s + b.y * t) * 0.4, N[2] + (a.z * s + b.z * t) * 0.4], cellUV(cell, s * 0.5 + 0.5, t * 0.5 + 0.5), c, 0.08)));
    }
    G = treeCache[key] = { core: B.build(), leaf: C.build() };
  }
  const fm = foliageMat(), M = new THREE.Matrix4();
  for (const [g, m] of [[G.core, mat('hedge')], [G.leaf, fm]]) {
    const im = new THREE.InstancedMesh(g, m, items.length);
    items.forEach((t, i) => im.setMatrixAt(i, M.makeRotationY(t.w >= t.d ? 0 : Math.PI / 2).setPosition(t.x, t.y, t.z)));
    im.castShadow = im.receiveShadow = true; if (m === fm) im.customDepthMaterial = fm.userData.depth;
    im.computeBoundingSphere(); im.userData.shared = true; grp.add(im);
  }
  return grp;
}

/** Grass tufts that follow the camera, placed on the GPU-free side in a wrapping grid. */
export class Grass {
  constructor(L, q) {
    const t = L.terrain, n = this.n = Math.round(9000 * q.grass * (t.grass || 0)); this.L = L; this.R = 26 + q.grass * 10;
    if (!n) return;
    const C = new Cards(), base = t.ground === 'forest' ? [0.16, 0.2, 0.07] : [0.12, 0.22, 0.05];
    for (let i = 0; i < 2; i++) { const a = i * 1.57, x = Math.cos(a) * 0.45, z = Math.sin(a) * 0.45; C.quad(...[[-1, 0], [1, 0], [1, 1], [-1, 1]].map(([u, v]) => C.v([x * u, v * 0.5 - 0.05, z * u], [0, 1, 0], cellUV(4, u * 0.5 + 0.5, v), base.map(c => c * (0.45 + v * 0.75)), v * 0.6))); }
    this.mesh = new THREE.InstancedMesh(C.build(), foliageMat(), n); this.mesh.frustumCulled = false; this.mesh.receiveShadow = true;
    this.mesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
    const R = rng(5); this.seeds = Array.from({ length: n }, () => [R() * 2 * this.R, R() * 2 * this.R, R(), R()]);
    this.cells = new Map(); this.at = null;
    const c = new THREE.Color(); for (let i = 0; i < n; i++) this.mesh.setColorAt(i, c.setRGB(0.75 + R() * 0.4, 0.85 + R() * 0.3, 0.8));
  }
  sample(x, z) {
    const k = Math.round(x * 2) * 100000 + Math.round(z * 2); let v = this.cells.get(k);
    if (v === undefined) {
      const L = this.L; v = L.height(x, z);
      if ((L.paths.length && L.pathDist(x, z).d < 0.3) || L.blocked(x, z, v, 0.2) || (L.terrain.water !== undefined && v < L.terrain.water + 2) || L.noGrass?.(x, z)) v = NaN;
      if (this.cells.size > 60000) this.cells.clear(); this.cells.set(k, v);
    }
    return v;
  }
  update(p) {
    if (!this.n || (this.at && Math.hypot(p.x - this.at.x, p.z - this.at.z) < 4)) return;
    this.at = { x: p.x, z: p.z }; const a = this.mesh.instanceMatrix.array, D = this.R * 2;
    for (let i = 0; i < this.n; i++) {
      const [sx, sz, r, s] = this.seeds[i];
      const x = Math.round((sx + Math.floor((p.x - sx) / D + 0.5) * D) * 2) / 2, z = Math.round((sz + Math.floor((p.z - sz) / D + 0.5) * D) * 2) / 2;
      const y = this.sample(x, z), d = Math.hypot(x - p.x, z - p.z), k = Number.isNaN(y) ? 0 : (0.6 + s * 0.9) * (1 - smoothstep(this.R * 0.7, this.R, d));
      const c = Math.cos(r * 6.28) * k, n = Math.sin(r * 6.28) * k, o = i * 16;
      a[o] = c; a[o + 2] = -n; a[o + 5] = k; a[o + 8] = n; a[o + 10] = c; a[o + 12] = x; a[o + 13] = y || 0; a[o + 14] = z;
    }
    this.mesh.instanceMatrix.needsUpdate = true;
  }
}

// ---------------------------------------------------------------- rocks
const rockCache = [];
export function rockGeo(v) {
  v %= 6; if (rockCache[v]) return rockCache[v];
  const g = new THREE.IcosahedronGeometry(1, 3), p = g.attributes.position, R = rng(v + 11), P = new THREE.Vector3();
  const cuts = Array.from({ length: 7 }, () => [new THREE.Vector3(R.range(-1, 1), R.range(-0.4, 1), R.range(-1, 1)).normalize(), R.range(0.6, 0.9)]);
  for (let i = 0; i < p.count; i++) {
    P.fromBufferAttribute(p, i);
    for (const [n, d] of cuts) { const t = P.dot(n) - d; if (t > 0) P.addScaledVector(n, -t); }
    P.multiplyScalar(1 + fbm(P.x * 1.8 + v * 9 + P.y, P.z * 1.8 - P.y, v, 3) * 0.25);
    if (P.y < -0.3) P.y = -0.3 + (P.y + 0.3) * 0.3;
    p.setXYZ(i, P.x, P.y + 0.15, P.z);
  }
  g.deleteAttribute('uv'); g.deleteAttribute('normal');
  // weld for smooth-ish normals
  const map = new Map(), pos = [], idx = [];
  for (let i = 0; i < p.count; i++) { const k = `${p.getX(i).toFixed(3)},${p.getY(i).toFixed(3)},${p.getZ(i).toFixed(3)}`; if (!map.has(k)) { map.set(k, pos.length / 3); pos.push(p.getX(i), p.getY(i), p.getZ(i)); } idx.push(map.get(k)); }
  const o = new THREE.BufferGeometry(); o.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); o.setIndex(idx); o.computeVertexNormals();
  o.setAttribute('color', new THREE.Float32BufferAttribute(pos.map((_, i) => (i % 3 ? 0 : 0.55 + 0.45 * clamp(pos[i + 1] + 0.3, 0, 1))).flatMap((c, i) => (i % 3 ? [] : [c, c, c])), 3));
  return rockCache[v] = o;
}
const triCache = {};
/** Triplanar rock material, so stretched rocks keep their texel density. Relief is marched along the dominant axis. */
export function rockMat(name) {
  const s = lib.tex[setOf(name)], det = !!s.m, steps = det && s.h && lib.wear ? Math.min(lib.q.pom || 0, 20) : 0;
  const key = name + det + steps; if (triCache[key]) return triCache[key];
  const base = mat(name), set = setOf(name), shadow = steps && lib.q.selfShadow;
  const m = new THREE.MeshStandardMaterial({ color: base.color.clone(), roughness: 0.9, vertexColors: true });
  surface(m, 'tri' + det + steps + (shadow ? 'h' : ''), sh => {
    sh.uniforms.tC = { value: s.c }; sh.uniforms.tN = { value: s.m || lib.noise }; sh.uniforms.uK = { value: tile(set) * 1.3 };
    if (steps) Object.assign(sh.uniforms, { tH: { value: s.h }, tWear: { value: lib.wear }, uD: { value: new THREE.Vector2((RELIEF[set] || 0.05) / 1.3, s.h.image.width) } });
    sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\nvarying vec3 vTP; varying vec3 vTN; varying float vTS;')
      .replace('#include <begin_vertex>', `#include <begin_vertex>
mat4 mm = modelMatrix;
#ifdef USE_INSTANCING
mm = mm * instanceMatrix;
#endif
vTP = (mm * vec4(position, 1.0)).xyz; vTN = normalize(mat3(mm) * normal); vTS = (length(mm[0].xyz) + length(mm[1].xyz) + length(mm[2].xyz)) / 3.0;`);
    const T3 = (t, p) => (steps ? `textureGrad(${t}, ${p}, ${p.endsWith('zy') ? 'qx.zy, qy.zy' : p.endsWith('xz') ? 'qx.xz, qy.xz' : 'qx.xy, qy.xy'})` : `texture2D(${t}, ${p})`);
    sh.fragmentShader = sh.fragmentShader.replace('#include <common>', `#include <common>\nvarying vec3 vTP; varying vec3 vTN; varying float vTS; uniform sampler2D tC, tN; uniform float uK;
${steps ? `uniform sampler2D tH, tWear; uniform vec2 uD; float gLod;
float rockH(vec2 uv){ return textureLod(tH, uv, gLod).r; }
${REACH}
${marcher('march', 'rockH', steps)}` : ''}`)
      .replace('#include <map_fragment>', `vec3 gN = normalize(vTN); vec3 bw = pow(abs(gN), vec3(4.0)); bw /= bw.x + bw.y + bw.z; vec3 q = vTP * uK;
${steps ? `vec3 qx = dFdx(q), qy = dFdy(q); float gAO = 1.0, gH = 0.6;
{
  vec3 A = bw.x > bw.y && bw.x > bw.z ? vec3(0, 0, 1) : vec3(1, 0, 0), Bv = bw.y > bw.x && bw.y > bw.z ? vec3(0, 0, 1) : vec3(0, 1, 0);
  vec2 uv = vec2(dot(q, A), dot(q, Bv)), ax = vec2(dot(qx, A), dot(qx, Bv)) * uD.y, ay = vec2(dot(qy, A), dot(qy, Bv)) * uD.y;
  gLod = max(0.0, 0.5 * log2(max(max(dot(ax, ax), dot(ay, ay)), 1e-8)) - 0.5);
  vec3 ray = vTP - cameraPosition; float dist = length(ray); ray /= dist;
  float near = 1.0 - smoothstep(25.0, 50.0, dist / uReach), D = min(uD.x * 1.3, vTS * 0.08) * near;
  if (D > 1e-4) {
    vec2 t = vec2(dot(ray, A), dot(ray, Bv)); float k = 0.6 / max(vTS, 0.2) * dot(t, t), n = max(-dot(ray, gN), 0.03);
    bool esc; float sMax = reach(n, k, D, esc);
    bool hit; float s = march(uv, vec2(uK), t, n, k, D, sMax, floor(mix(${steps}.0, ${Math.max(4, steps >> 2)}.0, n)), hit);
    if (!hit && esc && near > 0.5) discard;
    vec3 off = (A * t.x + Bv * t.y) * s * uK; q += off; uv += t * s * uK;
    ${shadow ? 'gShade = mix(1.0, marchShadow(uv, vec2(uK), vec2(dot(uSunDir, A), dot(uSunDir, Bv)), dot(uSunDir, gN), D, max(n * s - k * s * s, 0.0)), near);' : ''}
  }
  vec3 rel = textureGrad(tH, uv, ax / uD.y, ay / uD.y).rgb; gH = rel.r; gAO = mix(1.0, rel.g, 0.8);
}` : ''}
diffuseColor.rgb *= ${T3('tC', 'q.zy')}.rgb * bw.x + ${T3('tC', 'q.xz')}.rgb * bw.y + ${T3('tC', 'q.xy')}.rgb * bw.z;`)
      .replace('#include <color_fragment>', `#include <color_fragment>
${steps ? `float gRough = 0.0, gFlat = 0.0;
{ vec2 wp2 = (vTP.xz + vTP.y * vec2(0.37, 0.61)); vec3 w1 = texture2D(tWear, wp2 * 0.4).rgb, w2 = texture2D(tWear, wp2 * 0.09 + 0.2).rgb;
  float dirt = saturate(uAge.x * ((1.0 - gH) * 0.5 + (w2.r - 0.5)));
  diffuseColor.rgb = mix(diffuseColor.rgb, diffuseColor.rgb * 0.6 + uGrime * 0.2, dirt * 0.6);
  diffuseColor.rgb *= 1.0 + smoothstep(0.7, 1.0, gH) * 0.25 * (0.5 + w1.b); // crests bleach
  if (uAge.y > 0.0) { float mm = smoothstep(0.68, 0.9, w2.r * 0.5 + w1.b * 0.4 + saturate(gN.y) * 0.25 + (1.0 - gH) * 0.15 + (uAge.y - 0.6) * 0.5);
    diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.07, 0.085, 0.03) * (0.5 + 1.0 * w1.b), mm * 0.75); gFlat = mm * 0.4; gRough += mm * 0.3; gSSS = mm * 0.5; gSSSCol = vec3(0.8, 1.1, 0.4); }
  if (uAge.w > 0.0) { float mm = smoothstep(0.6, 0.8, w2.r * 0.5 + w1.b * 0.5 + (uAge.w - 0.5) * 0.6) * smoothstep(0.5, 0.85, gN.y) * min(uAge.w * 2.0, 0.9); diffuseColor.rgb = mix(diffuseColor.rgb, uDust, mm); gFlat = max(gFlat, mm * 0.6); }
  if (uAge.z > 0.0) { diffuseColor.rgb *= 1.0 - uAge.z * 0.35; gRough -= uAge.z * 0.45; }
}` : ''}`)
      .replace('#include <normal_fragment_maps>', det ? `{ vec3 a = ${T3('tN', 'q.zy')}.xyz, b = ${T3('tN', 'q.xz')}.xyz, c = ${T3('tN', 'q.xy')}.xyz;
vec3 off = vec3(0.0, 0.5 - a.y, a.x - 0.5) * bw.x + vec3(b.x - 0.5, 0.0, 0.5 - b.y) * bw.y + vec3(c.x - 0.5, 0.5 - c.y, 0.0) * bw.z;
normal = normalize((viewMatrix * vec4(normalize(vTN + off * ${steps ? '2.4 * (1.0 - gFlat)' : '2.0'}), 0.0)).xyz); roughnessFactor = clamp((a.b * bw.x + b.b * bw.y + c.b * bw.z)${steps ? ' + gRough, 0.2' : ', 0.4'}, 1.0); }` : '')
      .replace('#include <aomap_fragment>', steps ? 'reflectedLight.indirectDiffuse *= gAO; reflectedLight.indirectSpecular *= gAO; reflectedLight.directDiffuse *= mix(1.0, gAO, 0.4);' : '');
  }, { rim: !!steps });
  return triCache[key] = m;
}
export function buildRocks(items, L, q) {
  if (L) items = seated(items, L, q);
  const grp = new THREE.Group(), by = new Map(), M = new THREE.Matrix4(), Q = new THREE.Quaternion(), up = new THREE.Vector3(0, 1, 0), c = new THREE.Color();
  for (const r of items) { const k = r.mat + '|' + Math.floor(r.v * 6); if (!by.has(k)) by.set(k, []); by.get(k).push(r); }
  for (const [k, list] of by) {
    const [m, v] = k.split('|'), im = new THREE.InstancedMesh(rockGeo(+v), rockMat(m), list.length);
    list.forEach((r, i) => { im.setMatrixAt(i, M.compose(new THREE.Vector3(r.x, r.y, r.z), Q.setFromAxisAngle(up, r.a), new THREE.Vector3(r.s * 1.1, r.s * r.sy * 1.15, r.s * 1.1))); im.setColorAt(i, r.c ? c.setRGB(...r.c) : c.setScalar(0.8 + r.v * 0.4)); });
    im.castShadow = im.receiveShadow = true; im.computeBoundingSphere(); im.userData.shared = true; grp.add(im);
  }
  return grp;
}

// ---------------------------------------------------------------- water
export function waterMat(look, o = {}) {
  return new THREE.ShaderMaterial({
    transparent: true, uniforms: { ...atmos, uTime: shared.uTime, tNoise: { value: lib.noise }, uDeep: { value: new THREE.Color(o.deep || '#0a2a30') }, uSky: { value: look.hor.clone().lerp(look.zen, 0.4) }, uFall: { value: o.jet ? 2 : o.fall ? 1 : 0 } },
    side: o.fall ? THREE.DoubleSide : THREE.FrontSide,
    vertexShader: 'varying vec3 vW; varying vec2 vUv; void main(){ vUv = uv; vW = (modelMatrix * vec4(position,1.0)).xyz; gl_Position = projectionMatrix * viewMatrix * vec4(vW,1.0); }',
    fragmentShader: `uniform vec3 uSunDir, uSunCol, uFogCol, uDeep, uSky; uniform vec4 uFog; uniform float uTime, uFall; uniform sampler2D tNoise; varying vec3 vW; varying vec2 vUv;
${FOG_GLSL}
${FINITE_GLSL}
void main(){
  vec3 V = normalize(cameraPosition - vW); vec4 fg = atmosFog(vW, cameraPosition);
  if (uFall > 1.5) { float n = texture2D(tNoise, vec2(vUv.x + vW.x * 0.37 + vW.z * 0.21, vUv.y * 0.5 - uTime * 1.6)).g;
    float n2 = texture2D(tNoise, vec2(vUv.x * 2.0 + vW.z, vUv.y * 1.3 - uTime * 3.1)).b; vec3 c = uSky * 1.1 + uSunCol * 0.12; gl_FragColor = vec4(mix(c, fg.rgb, fg.a), (0.06 + 0.3 * smoothstep(0.4, 0.75, n * 0.7 + n2 * 0.4)) * smoothstep(0.0, 0.15, vUv.y)); }
  if (uFall > 0.5) { float n = texture2D(tNoise, vec2(vUv.x * 1.5, vUv.y * 0.25 + uTime * 0.5)).g + texture2D(tNoise, vec2(vUv.x * 4.0, vUv.y * 0.6 + uTime * 0.9)).b * 0.6;
    float e = smoothstep(0.0, 0.15, vUv.x) * smoothstep(1.0, 0.85, vUv.x);
    vec3 c = mix(uDeep * 3.0, vec3(0.9, 0.95, 1.0) * (0.4 + uSky), smoothstep(0.5, 1.1, n)); gl_FragColor = vec4(mix(c, fg.rgb, fg.a), e * (0.55 + 0.4 * n)); return; }
  vec2 p = vW.xz; float a = texture2D(tNoise, p * 0.05 + uTime * 0.01).g, b = texture2D(tNoise, p * 0.13 - uTime * 0.017).g, c = texture2D(tNoise, p * 0.4 + vec2(uTime * 0.03, 0.0)).b;
  vec3 N = normalize(vec3((a - 0.5) * 0.25 + (c - 0.5) * 0.15, 1.0, (b - 0.5) * 0.25 + (c - 0.5) * 0.1));
  float fr = 0.03 + 0.97 * pow(1.0 - max(dot(N, V), 0.0), 5.0);
  vec3 col = mix(uDeep, uSky * 1.1, fr) + uSunCol * pow(max(dot(reflect(-V, N), uSunDir), 0.0), 300.0) * 6.0;
  gl_FragColor = vec4(finite3(mix(col, fg.rgb, fg.a), uDeep), 0.88 + fr * 0.12); }`,
  });
}
