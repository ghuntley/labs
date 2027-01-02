// Physically based surfaces. Every material shares one atmosphere model
// (height fog with sun in-scattering) patched into three's shader chunks,
// the lighting of lighting.js and the relief of relief.js.
import * as THREE from './three.js';
import { loadImage, pixels } from './assets.js';
import { MATS } from './manifest.js';
import { rng } from '../../core/util.js';
import { T, FEEL } from '../../core/tuning.js';
import { KINDS, GROUND_RELIEF, surface, reliefPars, reliefMarch, reliefRound, reliefShade } from './relief.js';
import { light, rimK, sssK, glf } from './lighting.js';

// Shared uniforms. Fog parameters ride in a tiny float texture-free way:
// three clones uniforms per material, so we smuggle them through Color/Vector
// objects that onBeforeCompile swaps in.
export const U = {
  uTime: { value: 0 }, uSunDir: { value: new THREE.Vector3(0, 1, 0) }, uSunCol: { value: new THREE.Color(1, 1, 1) },
  uFogH: { value: new THREE.Vector4(0.05, 0, 0, 1) }, // x falloff, y base height, z inscatter, w max
  uWind: { value: 1 }, uWet: { value: 0 }, uGlow: { value: 4 },
  uCut: { value: new THREE.Vector4(0, 0, 0, 0) }, // the followed character; foliage in front of it thins out
};
// Thin out whatever stands between the camera and the followed character.
const CUT = `#ifdef USE_FOG
if (uCut.w > 0.0) { vec3 ax = uCut.xyz - cameraPosition; float L = length(ax); ax /= max(L, 1e-3); vec3 rel = vFogW - cameraPosition; float al = dot(rel, ax);
  if (al < L - 0.3) { float off = length(rel - ax * al); float rad = uCut.w * (0.6 + 0.4 * al / L);
    float keep = max(smoothstep(rad * 0.55, rad, off), smoothstep(L - 1.0, L - 0.3, al)); keep = min(keep, smoothstep(0.6, 1.6, length(rel)));
    if (keep < fract(52.9829189 * fract(dot(gl_FragCoord.xy, vec2(0.06711056, 0.00583715))))) discard; } }
#endif
`;
const cutaway = sh => { sh.fragmentShader = 'uniform vec4 uCut;\n' + sh.fragmentShader.replace('#include <clipping_planes_fragment>', '#include <clipping_planes_fragment>\n' + CUT); };

const C = THREE.ShaderChunk;
C.fog_pars_vertex = `#ifdef USE_FOG
varying float vFogDepth; varying vec3 vFogW;
#endif`;
C.fog_vertex = `#ifdef USE_FOG
vFogDepth = - mvPosition.z; vFogW = transpose(mat3(viewMatrix)) * (mvPosition.xyz - viewMatrix[3].xyz);
#endif`;
C.fog_pars_fragment = `#ifdef USE_FOG
uniform vec3 fogColor; varying float vFogDepth; varying vec3 vFogW;
#ifdef FOG_EXP2
uniform float fogDensity;
#else
uniform float fogNear; uniform float fogFar;
#endif
uniform vec3 uSunDir; uniform vec3 uSunCol; uniform vec4 uFogH;
vec3 atmos(vec3 c){
  vec3 d = vFogW - cameraPosition; float L = length(d); vec3 v = d / max(L, 1e-4);
#ifdef FOG_EXP2
  float k = uFogH.x; float h0 = max(cameraPosition.y - uFogH.y, 0.0);
  float dy = v.y * k; float base = fogDensity * exp(-k * h0);
  float f = abs(dy) > 1e-4 ? base * (1.0 - exp(-L * dy)) / dy : base * L;
  f = min(1.0 - exp(-max(f, 0.0)), uFogH.w);
#else
  float f = smoothstep(fogNear, fogFar, L);
#endif
  float s = pow(max(dot(v, uSunDir), 0.0), 8.0) * uFogH.z;
  return mix(c, fogColor + uSunCol * s, f);
}
#endif`;
C.fog_fragment = `#ifdef USE_FOG
gl_FragColor.rgb = atmos(gl_FragColor.rgb);
#endif`;

// Every built-in material picks up the shared uniforms.
const base = THREE.Material.prototype.onBeforeCompile;
THREE.Material.prototype.onBeforeCompile = function (sh, r) { Object.assign(sh.uniforms, U); base.call(this, sh, r); };

export function patch(mat, key, fn) {
  mat.onBeforeCompile = sh => { Object.assign(sh.uniforms, U); fn(sh, mat); };
  mat.customProgramCacheKey = () => key;
  return mat;
}

let Q = { tex: 512, aniso: 4, pom: 16, detail: 2, pomM: 24 };
export function setQuality(q) { Q = q; }
export const quality = () => Q;

// ---------------------------------------------------------------- noise
let noiseTex;
export function noise() {
  if (noiseTex) return noiseTex;
  const N = 256, d = new Uint8Array(N * N * 4), r = rng(7);
  const layer = (cells, oct) => {
    const out = new Float32Array(N * N); let amp = 0.5, tot = 0;
    for (let o = 0; o < oct; o++) {
      const c = cells << o, g = Float32Array.from({ length: c * c }, r);
      for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) {
        const fx = x / N * c, fy = y / N * c, xi = fx | 0, yi = fy | 0; let u = fx - xi, v = fy - yi; u = u * u * (3 - 2 * u); v = v * v * (3 - 2 * v);
        const a = g[yi * c + xi], b = g[yi * c + (xi + 1) % c], e = g[((yi + 1) % c) * c + xi], f = g[((yi + 1) % c) * c + (xi + 1) % c];
        out[y * N + x] += amp * (a + (b - a) * u + (e - a) * v + (a - b - e + f) * u * v);
      }
      tot += amp; amp *= 0.5;
    }
    return out.map(v => Math.min(1, Math.max(0, (v / tot - 0.5) * 1.8 + 0.5)));
  };
  const L = [layer(4, 5), layer(8, 4), layer(32, 3)];
  for (let i = 0; i < N * N; i++) { d[i * 4] = L[0][i] * 255; d[i * 4 + 1] = L[1][i] * 255; d[i * 4 + 2] = L[2][i] * 255; d[i * 4 + 3] = r() * 255; }
  noiseTex = new THREE.DataTexture(d, N, N); noiseTex.wrapS = noiseTex.wrapT = THREE.RepeatWrapping;
  noiseTex.magFilter = THREE.LinearFilter; noiseTex.minFilter = THREE.LinearMipmapLinearFilter; noiseTex.generateMipmaps = true; noiseTex.needsUpdate = true;
  return noiseTex;
}
U.uNoise = { value: null };

// ---------------------------------------------------------------- textures
const flat = (r, g, b, srgb) => { const t = new THREE.DataTexture(new Uint8Array([r, g, b, 255]), 1, 1); if (srgb) t.colorSpace = THREE.SRGBColorSpace; t.needsUpdate = true; return t; };
const FLATN = flat(128, 128, 200);
const pending = new Set();
export const settled = () => Promise.all([...pending]);
export function track(p) { const q = p.catch(e => console.warn(e)).finally(() => pending.delete(q)); pending.add(q); return q; }

export function imageTex(img, { srgb = true, repeat = true } = {}) {
  const t = new THREE.Texture(img);
  t.flipY = false; if (srgb) t.colorSpace = THREE.SRGBColorSpace;
  if (repeat) t.wrapS = t.wrapT = THREE.RepeatWrapping;
  t.anisotropy = Q.aniso || 1; t.needsUpdate = true;
  return t;
}
const texCache = new Map();
// Returns a holder whose texture arrives later.
function lazy(path, srgb, fallback) {
  const k = path + Q.tex;
  if (!texCache.has(k)) {
    const h = { tex: fallback, users: [] };
    h.use = f => { if (h.done) f(h.tex); else h.users.push(f); };
    track(loadImage(path, Q.tex).then(img => { h.tex = imageTex(img, { srgb }); h.done = true; h.users.forEach(f => f(h.tex)); h.users = []; }));
    texCache.set(k, h);
  }
  return texCache.get(k);
}
const toS = v => Math.round(255 * Math.pow(v, 1 / 2.2));
export const colorTex = name => lazy(`mat/${name}.webp`, true, texCache.get(`mat/${name}.webp${Q.tex}`)?.tex || flat(...MATS[name].map(toS), true));
export const detailTex = name => lazy(`mat/${name}_n.webp`, false, FLATN);
const FLATH = flat(255, 255, 128), FLATW = flat(128, 0, 128);
export const reliefTex = name => lazy(`mat/${name}_h.webp`, false, FLATH);

// Shared detail for modelled props and wear on everything.
U.tWear = { value: FLATW };
function arrayTex(fill, n = 1, depth = 8, data) {
  const t = new THREE.DataArrayTexture(data || new Uint8Array(n * n * depth * 4).map((_, i) => fill[i % 4]), n, n, depth);
  t.wrapS = t.wrapT = THREE.RepeatWrapping; t.magFilter = THREE.LinearFilter; t.minFilter = data ? THREE.LinearMipmapLinearFilter : THREE.LinearFilter; t.generateMipmaps = !!data; t.anisotropy = Q.aniso || 1; t.needsUpdate = true;
  return t;
}
U.tDet = { value: arrayTex([128, 128, 128, 255]) }; U.tDet2 = { value: arrayTex([200, 128, 128, 255]) };
let sharedJob;
export function loadShared() {
  return sharedJob ||= track(Promise.all([loadImage('wear.webp', Q.lite ? 128 : 0), loadImage('detail.webp', Q.lite ? 1024 : 0), loadImage('detail2.webp', Q.lite ? 1024 : 0)]).then(([w, a, b]) => {
    U.tWear.value = imageTex(w, { srgb: false });
    for (const [u, img] of [[U.tDet, a], [U.tDet2, b]]) { const p = pixels(img); u.value = arrayTex(null, p.width, 8, new Uint8Array(p.data.buffer)); }
  }));
}

const NOISE_PARS = 'uniform sampler2D uNoise; uniform sampler2D tWear; uniform float uTime; uniform float uWet; uniform vec4 uEnv; uniform vec3 uScroll; varying vec3 vWP; varying vec3 vWN;\n';
// uEnv: x outdoors, y moss, z dust, w weathering
U.uEnv = { value: new THREE.Vector4(1, 0.3, 0.3, 1) };
U.uScroll = { value: new THREE.Vector3() }; // how far the scenery has slid, so patterns stay put on it
const W_VERT = sh => {
  sh.vertexShader = 'varying vec3 vWP; varying vec3 vWN;\n' + sh.vertexShader.replace('#include <project_vertex>', `#include <project_vertex>
  { vec4 wp = vec4(transformed, 1.0); vec3 wn = objectNormal;
  #ifdef USE_INSTANCING
  wp = instanceMatrix * wp; wn = mat3(instanceMatrix) * wn;
  #endif
  vWP = (modelMatrix * wp).xyz; vWN = normalize(mat3(modelMatrix) * wn); }`);
};
const FRAME = `
vec3 gR1, gR2; float gInv;
void frameInit(vec3 p, vec3 n) { vec3 px = dFdx(p), py = dFdy(p); gR1 = cross(py, n); gR2 = cross(n, px); float d = dot(px, gR1); gInv = abs(d) < 1e-14 ? 0.0 : 1.0 / d; }
#define GRAD(s) ((gR1 * dFdx(s) + gR2 * dFdy(s)) * gInv)
float hash2(vec2 p) { return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
`;
// Explicit gradients keep mips stable across relief; phones sample implicitly.
const FETCH = det => (det > 1 ? '#define FETCH(t, uv, x, y) textureGrad(t, uv, x, y)\n' : '#define FETCH(t, uv, x, y) texture2D(t, uv)\n');
const pomQ = () => ({ steps: Q.pom || 8, refine: Q.refine ?? 2, shade: Q.pomShade || 0 });
const tierKey = () => `${Q.pom}|${Q.detail}|${Q.lite ? 1 : 0}`;

// scans whose normal map is nearly flat take their relief from the height field
const FLATT = { concrete: 0.15, floor: 0.5, paint: 0.12, stucco: 0.15, marble: 0.6, tiles: 0.8, parquet: 0.5, tatami: 0.4, rust: 0.12, wood: 0.15, plaster: 0.1, asphalt: 0.15, palm: 0.3, deck: 0.4, pine: 0.4 };
const MATTE_S = { grass: 1, forest: 1, burnt: 1, thatch: 1, cloth: 0.8, carpet: 1, dirt: 0.8, rubble: 0.8, gravel: 0.8, sand: 0.7, bark: 0.7, rust: 0.8, mossrock: 0.7, stucco: 0.6, plaster: 0.5, brick: 0.6, concrete: 0.4, planks: 0.6, pine: 0.6, deck: 0.4, bamboo: 0.4, roof: 0.5, slate: 0.3, stone: 0.4, fort: 0.5 };
const ROUGH = { sand: 1, grass: 1, marble: 0.32, parquet: 2.8, floor: 0.95, wood: 0.7, panel: 0.85, tiles: 0.45, metal: 0.7, deck: 1.3, planks: 1.25, leather: 0.75, mud: 0.7, church: 0.8 };
const METAL = { metal: 0.6, iron: 0.5, rust: 0.3, paint: 0.2 };
const SSS = { snow: [0.5, 0.7, 1.0], marble: [1.0, 0.8, 0.6], sand: [1, 0.7, 0.4], leather: [1, 0.5, 0.3] };
const surfCache = new Map();

// A scanned surface. Geometry carries UVs in metres / scale, vertex colours that tint
// and darken (baked occlusion), and the `edge` and `shell` attributes of relief.js.
export function surf(name, o = {}) {
  const key = name + JSON.stringify(o) + tierKey();
  if (surfCache.has(key)) return surfCache.get(key);
  const ct = colorTex(name), dt = detailTex(name), ht = reliefTex(name), S = surface(name, o);
  const color = new THREE.Color(o.color ?? 0xffffff);
  if (o.gain) color.multiplyScalar(o.gain);
  if (o.alb) { const m = MATS[name], l = m[0] * 0.3 + m[1] * 0.59 + m[2] * 0.11; color.multiplyScalar(o.alb / l); }
  const metal = o.metal ?? METAL[name] ?? 0;
  const m = new THREE.MeshStandardMaterial({ map: ct.tex, normalMap: dt.tex, color, roughness: o.rough ?? ROUGH[name] ?? 1, metalness: metal, vertexColors: true, side: o.side ?? THREE.FrontSide });
  m.normalScale.set(o.bump ?? 1, -(o.bump ?? 1));
  const matte = metal > 0.2 ? 0 : MATTE_S[name] || 0, lift = FLATT[name] ? FLATT[name] * Math.max(S.depth, 0.003) * Math.min(1.5, Math.max(0.5, o.bump ?? 1)) : 0;
  const uni = { uFin: { value: new THREE.Vector2(matte, lift) }, tRelief: { value: ht.tex }, uSurf: { value: new THREE.Vector4(o.grime ?? 0.25, o.macro ?? 0.3, o.desat || 0, Q.pomM || 20) },
    uAge: { value: new THREE.Vector4(FEEL.weather ? S.age * T.weatherK : 0, S.wear, S.seam, T.imperfK) }, uSss: { value: new THREE.Vector3(...(SSS[name] || [1, 0.9, 0.8])).multiplyScalar(sssK(S.sss)) } };
  ct.use(t => { m.map = t; }); dt.use(t => { m.normalMap = t; }); ht.use(t => { uni.tRelief.value = t; });
  const relief = FEEL.relief ? S.depth * T.reliefScale : 0;
  m.userData.surf = { name, ...S, depth: relief };
  const kind = KINDS[S.kind], det = Q.detail ?? 1, seams = S.seam > 0 && det > 0;
  const deep = relief >= 0.008;
  if (Q.lite) { leanSurf(m, uni, o, deep); surfCache.set(key, m); return m; }
  patch(m, `surf${kind}${o.cut ? 'c' : ''}${seams ? 's' : ''}${deep ? 'd' : ''}${S.sss ? 't' : ''}${tierKey()}`, sh => {
    if (o.cut) cutaway(sh);
    Object.assign(sh.uniforms, uni);
    W_VERT(sh);
    sh.vertexShader = 'attribute vec4 edge; attribute vec4 shell; varying vec4 vEdge; varying vec4 vShell;\n' + sh.vertexShader.replace('#include <begin_vertex>', `#include <begin_vertex>
      vEdge = edge; vShell = shell;
      #ifdef USE_INSTANCING
      { float k = length(instanceMatrix[0].xyz); vEdge *= k; vShell.x *= k; vShell.y /= k; vShell.z *= k; }
      #endif`);
    const q = pomQ(); if (!deep) { q.steps = Math.max(4, q.steps >> 1); q.shade = 0; }
    const march = deep || det > 1;
    sh.fragmentShader = `#define KIND ${kind}\n#define DET ${det}\n` + FETCH(det) + NOISE_PARS + FRAME + reliefPars(q) + reliefRound + `
uniform sampler2D tRelief; uniform vec4 uSurf, uAge; uniform vec3 uSss; uniform vec2 uFin; varying vec4 vEdge; varying vec4 vShell;
float pomMip;
// signed offset in metres from the nearest groove between panels
vec2 seamOff(vec2 p) {
  vec2 sz = vec2(uAge.z * ${kind === 2 ? '1.6' : '1.0'}, uAge.z), c = p / sz;
  ${kind === 2 ? 'c.x += 0.5 * mod(floor(c.y), 2.0);' : ''}
  return (fract(c + 0.5) - 0.5) * sz;
}
float pomH(vec2 uv) { return 1.0 - textureLod(tRelief, uv, pomMip).r; }
` + sh.fragmentShader
      .replace('#include <map_fragment>', `
      vec3 N = normalize(vWN), toP = vWP - cameraPosition; float dist = length(toP); vec3 R = toP / dist;
      vec2 uv0 = vMapUv, gx = dFdx(uv0), gy = dFdy(uv0);
      frameInit(toP, N);
      vec3 gu = GRAD(uv0.x), gv = GRAD(uv0.y);
      vec4 E = vEdge; vec3 gE0 = GRAD(E.x), gE1 = GRAD(E.y), gE2 = GRAD(E.z), gE3 = GRAD(E.w);
      float tsz = float(textureSize(tRelief, 0).x);
      float foot = max(length(gx), length(gy)) * tsz; pomMip = max(0.0, log2(max(foot, 1e-4)) - 0.5);
      float fade = 1.0 - smoothstep(uSurf.w * 0.6, uSurf.w, dist);
      float D = max(vShell.x, 0.0) * fade, curv = max(vShell.y, 0.0), pomLod = 0.5 + 0.5 * fade;
      vec3 an = abs(N);
      vec3 ax = an.y > 0.6 ? vec3(1.0, 0.0, 0.0) : normalize(vec3(N.z, 0.0, -N.x) + 1e-5), ay = an.y > 0.6 ? vec3(0.0, 0.0, 1.0) : vec3(0.0, 1.0, 0.0);
      vec3 sp = vWP - uScroll; vec2 mp = vec2(dot(sp, ax), dot(sp, ay));
      float pxm = max(length(dFdx(toP)), length(dFdy(toP)));
      ${march ? reliefMarch('pomH', { edges: true, round: deep ? '1.2' : '0.0' }) : 'vec2 pomUv = uv0; float pomZ = 0.0, pomK = 0.0; vec3 pomOff = vec3(0.0);'}
      vec3 L = uSunDir;
      ${reliefShade('pomH')}
      vec3 hp = vWP + pomOff; mp += vec2(dot(pomOff, ax), dot(pomOff, ay));
      vec4 Eh = E + vec4(dot(gE0, pomOff), dot(gE1, pomOff), dot(gE2, pomOff), dot(gE3, pomOff));
      float eD = max(min(min(Eh.x, Eh.y), min(Eh.z, Eh.w)), 0.0);
      vec2 rel = FETCH(tRelief, pomUv, gx, gy).rg;
      vec3 dtl = FETCH(normalMap, pomUv, gx, gy).xyz;
      diffuseColor *= FETCH(map, pomUv, gx, gy);
      diffuseColor.rgb = mix(diffuseColor.rgb, diffuse * dot(diffuseColor.rgb / max(diffuse, vec3(1e-3)), vec3(0.3, 0.59, 0.11)), uSurf.z);
      float cav = rel.r, occ = rel.g;
      float deepK = smoothstep(0.004, 0.03, max(vShell.x, 0.0)); occ = mix(1.0, occ, 0.35 + 0.65 * deepK); cav = mix(0.7, cav, 0.3 + 0.7 * deepK);
      vec3 nz = texture2D(uNoise, mp * 0.045).rgb;
      diffuseColor.rgb *= 1.0 + (nz.r - 0.5) * uSurf.y * 1.6;
      float wall = 1.0 - smoothstep(0.5, 0.8, an.y), up = smoothstep(0.5, 0.9, N.y);
      float streak = texture2D(uNoise, vec2(mp.x * 0.35, mp.y * 0.03)).g;
      diffuseColor.rgb *= 1.0 - uSurf.x * smoothstep(0.45, 0.8, streak) * wall;
      float rgh = clamp(max(roughness * dtl.b, uFin.x * 0.95), 0.05, 1.0), mtl = metalness;
      vec2 tilt = vec2(0.0);
      float seam = 0.0;
      ${seams ? `{ vec2 so = seamOff(mp), ad = abs(so); float wdt = 0.008, aa = max(pxm, 0.002);
        vec2 cv = (1.0 - smoothstep(vec2(wdt - aa), vec2(wdt + aa), ad)) * min(1.0, wdt * 1.5 / aa) * vShell.w;
        seam = max(cv.x, cv.y);
        tilt -= sign(so) * (1.0 - smoothstep(vec2(0.0), vec2(wdt * 2.5 + aa), ad)) * 0.5 * vShell.w * min(1.0, 0.02 / aa);
        vec2 cell = floor(mp / vec2(uAge.z * ${kind === 2 ? '1.6' : '1.0'}, uAge.z)); float ch = hash2(cell);
        diffuseColor.rgb *= mix(1.0, 0.95 + 0.1 * ch, vShell.w) * (1.0 - 0.55 * seam); rgh += (ch - 0.5) * 0.1 * vShell.w; occ *= 1.0 - 0.4 * seam; }` : ''}
      // imperfections: smudges and fine scratches
      vec3 wr = texture2D(tWear, mp * 0.37).rgb;
      #if DET > 1
      vec3 wr2 = texture2D(tWear, mp * 1.31 + 0.5).rgb;
      #else
      vec3 wr2 = wr;
      #endif
      float gloss = 1.0 - smoothstep(0.35, 0.95, rgh);
      rgh += ((wr.r - 0.5) * 0.3 + wr2.g * 0.25) * uAge.w * (0.35 + 0.65 * gloss);
      diffuseColor.rgb *= 1.0 + (wr.r - 0.5) * 0.08 * uAge.w;
      float chip = wr2.b * 0.6 + wr.b * 0.4;
      // weathering
      float age = uAge.x * uEnv.w, hgt = vShell.z;
      float damp = (1.0 - smoothstep(0.0, 0.5 + 0.9 * nz.g, hgt + (nz.b - 0.5) * 0.4)) * wall * age;
      diffuseColor.rgb *= mix(vec3(1.0), vec3(0.62, 0.58, 0.52), clamp(damp * (0.45 + 0.4 * uEnv.x), 0.0, 1.0));
      rgh += damp * 0.1;
      float crev = (1.0 - cav) * age * deepK;
      diffuseColor.rgb *= 1.0 - 0.12 * crev;
      #if KIND == 0 || KIND == 3 || KIND == 7 || KIND == 1
      float moss = uEnv.y * age * smoothstep(0.62, 0.9, nz.g * 0.6 + (1.0 - cav) * 0.3 + damp * 0.35 + up * 0.05 + nz.b * 0.15);
      diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.08, 0.1, 0.04) * (0.6 + nz.b), moss * 0.6); rgh = mix(rgh, 1.0, moss);
      #endif
      #if KIND == 1
      // sun-bleached timber
      float lum = dot(diffuseColor.rgb, vec3(0.33));
      diffuseColor.rgb = mix(diffuseColor.rgb, vec3(lum) * vec3(1.05, 1.0, 0.95), uEnv.x * age * 0.35 * smoothstep(0.3, 0.7, nz.r + cav * 0.2));
      #endif
      #if KIND == 2
      float rust = age * smoothstep(0.62, 0.85, streak * 0.5 + chip * 0.35 + nz.g * 0.3 + seam * 0.3 + damp * 0.2) * uEnv.x;
      rust = max(rust, age * 0.5 * smoothstep(0.7, 0.9, chip * 0.6 + nz.g * 0.5 + seam * 0.3));
      diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.16, 0.07, 0.03) * (0.6 + chip), rust * 0.7); mtl *= 1.0 - rust * 0.8; rgh = mix(rgh, 0.9, rust);
      #endif
      float dust = uEnv.z * age * up * smoothstep(0.4, 0.8, nz.g + (1.0 - cav) * 0.3);
      diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.3, 0.27, 0.22), dust * 0.3); rgh = mix(rgh, 1.0, dust * 0.5);
      // edge wear
      float ww = ${glf(T.wearM)} * (0.6 + age * 0.6);
      float wear = (1.0 - smoothstep(0.0, ww, eD - (chip - 0.55) * ww * 1.8)) * step(eD, ww * 2.0);
      wear = smoothstep(0.3, 0.7, wear) * uAge.y * 0.8 * (1.0 - smoothstep(ww * 0.5, ww * 2.0, pxm));
      #if KIND == 2
      diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.55, 0.55, 0.56), wear * 0.8); mtl = mix(mtl, 1.0, wear * 0.8); rgh = mix(rgh, 0.35, wear * 0.8);
      #elif KIND == 1
      diffuseColor.rgb = mix(diffuseColor.rgb, diffuseColor.rgb * 1.4 + vec3(0.03, 0.02, 0.01), wear * 0.6); rgh = mix(rgh, 0.7, wear * 0.5);
      #elif KIND == 3
      diffuseColor.rgb = mix(diffuseColor.rgb, diffuseColor.rgb * vec3(0.72, 0.68, 0.62), wear * 0.7); rgh = mix(rgh, 1.0, wear);
      #elif KIND == 0 || KIND == 6
      diffuseColor.rgb = mix(diffuseColor.rgb, diffuseColor.rgb * 1.35 + 0.02, wear * 0.6); rgh = mix(rgh, 0.85, wear * 0.6);
      #else
      diffuseColor.rgb *= 1.0 + wear * 0.2;
      #endif
      // rain gathers in the hollows
      float wet = uWet * smoothstep(0.35, 0.65, nz.g + 0.15 + (0.5 - cav) * 0.5) * up;
      diffuseColor.rgb *= 1.0 - 0.45 * max(wet, uWet * 0.5);`)
      .replace('#include <roughnessmap_fragment>', 'float roughnessFactor = mix(clamp(rgh, 0.05, 1.0), 0.08, wet);')
      .replace('#include <metalnessmap_fragment>', 'float metalnessFactor = mtl;')
      .replace('#include <normal_fragment_maps>', `{ vec3 mapN = vec3(dtl.xy * 2.0 - 1.0, 0.0); mapN.z = sqrt(max(0.0, 1.0 - dot(mapN.xy, mapN.xy)));
        mapN.xy *= normalScale * (1.0 - wet * 0.9);
        vec3 wn = transformDirectionByInverseViewMatrix(normalize(tbn * mapN), viewMatrix);
        #if DET > 1
        if (uFin.y > 0.0 && dist < 25.0) {
          float lm = pomMip + 1.0, e = exp2(lm) * 1.5 / tsz;
          vec2 g = vec2(textureLod(tRelief, pomUv + vec2(e, 0.0), lm).r - textureLod(tRelief, pomUv - vec2(e, 0.0), lm).r,
                        textureLod(tRelief, pomUv + vec2(0.0, e), lm).r - textureLod(tRelief, pomUv - vec2(0.0, e), lm).r) / (2.0 * e);
          vec3 sl = (gu * g.x + gv * g.y) / max(dot(gu, gu), 1e-6) * uFin.y * 1.5;
          wn -= sl / max(1.0, length(sl) * 2.5) * (1.0 - wet * 0.9) * (1.0 - smoothstep(12.0, 25.0, dist));
        }
        #endif
        wn += (ax * tilt.x + ay * tilt.y);
        // softened arris
        float bw = max(${glf(T.bevelM * 2)}, vShell.x * 1.5);
        vec4 bk = 1.0 - smoothstep(vec4(0.0), vec4(bw), Eh);
        wn -= (gE0 * bk.x + gE1 * bk.y + gE2 * bk.z + gE3 * bk.w) * 0.5 * (1.0 - smoothstep(bw * 0.5, bw * 2.0, pxm));
        normal = normalize((viewMatrix * vec4(wn, 0.0)).xyz); }`);
    light(sh, { sss: S.sss > 0, matte: 'uFin.x * (1.0 - wet)', pre: `lxSun = pomLit; lxAO = mix(1.0, occ, 0.85) * (1.0 - 0.2 * pomZ * fade * deepK);
      ${S.sss > 0 ? `lxSss = uSss; ${S.kind === 'cloth' ? 'lxThin = 0.5 * uSss.r;' : ''}` : ''}` });
    // a little of the cavity shading reaches direct light too, so relief reads in flat light
    sh.fragmentShader = sh.fragmentShader.replace('vec3 totalDiffuse =', `reflectedLight.directDiffuse *= mix(1.0, occ, 0.35);\nvec3 totalDiffuse =`);
  });
  surfCache.set(key, m);
  return m;
}

// The lowest tier: the same inputs through a shorter path.
function leanSurf(m, uni, o, deep) {
  patch(m, `surfL${o.cut ? 'c' : ''}${deep ? 'd' : ''}`, sh => {
    if (o.cut) cutaway(sh);
    Object.assign(sh.uniforms, uni); W_VERT(sh);
    sh.vertexShader = 'attribute vec4 edge; attribute vec4 shell; varying vec4 vEdge; varying vec4 vShell;\n' + sh.vertexShader.replace('#include <begin_vertex>', '#include <begin_vertex>\nvEdge = edge; vShell = shell;');
    sh.fragmentShader = NOISE_PARS + (deep ? FRAME : '') + `uniform sampler2D tRelief; uniform vec4 uSurf, uAge; uniform vec2 uFin; varying vec4 vEdge; varying vec4 vShell;\n` + sh.fragmentShader
      .replace('#include <map_fragment>', `
      vec2 uv = vMapUv;
      ${deep ? `vec3 N = normalize(vWN), toP = vWP - cameraPosition; float dist = length(toP); vec3 R = toP / dist;
      frameInit(toP, N);
      vec3 gu = GRAD(uv.x), gv = GRAD(uv.y), g0 = GRAD(vEdge.x), g2 = GRAD(vEdge.z);
      float D = vShell.x * (1.0 - smoothstep(uSurf.w * 0.5, uSurf.w, dist)), c = max(-dot(R, N), 0.25);
      if (D > 0.01) {
        vec3 st = (R + N * c) * (D / c / 3.0); vec2 du = vec2(dot(gu, st), dot(gv, st)); float z = 0.0;
        for (int i = 0; i < 3; i++) { if (1.0 - textureLod(tRelief, uv, 0.0).r <= z + 0.1) break; uv += du; z += 1.0; }
        vec3 off = st * z; float a = dot(g0, off), b = dot(g2, off);
        if (min(min(vEdge.x + a, vEdge.y - a), min(vEdge.z + b, vEdge.w - b)) < 0.0) discard;
      }` : ''}
      float occ = texture2D(tRelief, uv).g; vec3 dtl = texture2D(normalMap, uv).xyz;
      diffuseColor *= texture2D(map, uv);
      diffuseColor.rgb = mix(diffuseColor.rgb, diffuse * dot(diffuseColor.rgb / max(diffuse, vec3(1e-3)), vec3(0.3, 0.59, 0.11)), uSurf.z);
      vec3 sp = vWP - uScroll; vec2 mp = abs(vWN.y) > 0.6 ? sp.xz : vec2(sp.x + sp.z, sp.y);
      vec2 nz = texture2D(uNoise, mp * 0.045).rg;
      float damp = (1.0 - smoothstep(0.0, 1.0, vShell.z)) * (1.0 - abs(vWN.y)) * uAge.x * uEnv.w;
      diffuseColor.rgb *= (1.0 + (nz.r - 0.5) * uSurf.y * 1.6) * (1.0 - 0.35 * damp) * (0.85 + 0.15 * occ);
      float wet = uWet * smoothstep(0.35, 0.65, nz.g + 0.15) * smoothstep(0.5, 0.9, vWN.y);
      diffuseColor.rgb *= 1.0 - 0.45 * max(wet, uWet * 0.5);`)
      .replace('#include <roughnessmap_fragment>', 'float roughnessFactor = mix(clamp(max(roughness * dtl.b, uFin.x * 0.95) + (nz.g - 0.5) * 0.15, 0.05, 1.0), 0.1, wet);')
      .replace('#include <normal_fragment_maps>', 'normal = normalize(tbn * vec3((dtl.xy * 2.0 - 1.0) * normalScale, 1.0));');
    light(sh, { lean: true, pre: 'lxAO = occ;' });
  });
}
function leanModel(m) {
  return patch(m, 'modelL', sh => {
    sh.vertexShader = 'attribute vec4 surf; attribute vec4 edge; varying vec4 vSurf; varying float vE; varying vec2 vQ;\n' + sh.vertexShader.replace('#include <begin_vertex>', '#include <begin_vertex>\nvSurf = surf; vE = max(max(edge.x, edge.y), max(edge.z, edge.w)) < 0.001 ? 1.0 : 0.0; vQ = position.xy + position.z * 0.7;');
    sh.fragmentShader = 'uniform sampler2D uNoise; uniform float uGlow; varying vec4 vSurf; varying float vE; varying vec2 vQ;\n' + sh.fragmentShader
      .replace('#include <color_fragment>', `#include <color_fragment>
      float cls = floor(vSurf.z * 255.0 + 0.5), ao = vSurf.w, n1 = texture2D(uNoise, vQ * 1.3).g;
      float amt = cls == 6.0 || cls == 7.0 ? 0.0 : cls == 5.0 ? 0.5 : cls == 0.0 ? 0.12 : 0.3;
      diffuseColor.rgb *= (1.0 + (n1 - 0.5) * amt + 0.15 * vE * step(0.01, amt)) * mix(0.35, 1.0, ao);`)
      .replace('#include <roughnessmap_fragment>', 'float roughnessFactor = clamp(vSurf.x + (n1 - 0.5) * 0.2, 0.05, 1.0);')
      .replace('#include <metalnessmap_fragment>', 'float metalnessFactor = vSurf.y;')
      .replace('#include <emissivemap_fragment>', '#include <emissivemap_fragment>\nif (cls == 6.0) { totalEmissiveRadiance += vColor.rgb * min(uGlow, 2.0); diffuseColor.rgb *= 0.2; }');
    light(sh, { lean: true, pre: 'lxAO = ao;' });
  });
}

// Terrain: three scanned layers blended by vertex weights and height, with slope rock.
// Target albedo per terrain layer, so scans of very different exposure sit together.
export const GROUND = { grass: [0.085, 0.115, 0.04], forest: [0.085, 0.075, 0.045], dirt: [0.2, 0.15, 0.1], soil: [0.13, 0.085, 0.055], mud: [0.09, 0.075, 0.055], sand: [0.36, 0.3, 0.21],
  rock: [0.13, 0.125, 0.115], cliff: [0.2, 0.17, 0.14], mossrock: [0.1, 0.12, 0.07], gravel: [0.2, 0.17, 0.13], pebbles: [0.2, 0.19, 0.17], snow: [0.75, 0.78, 0.85], rubble: [0.2, 0.18, 0.16], burnt: [0.07, 0.06, 0.055], cobble: [0.16, 0.15, 0.13], fort: [0.25, 0.24, 0.21], coral: [0.3, 0.26, 0.2] };
export const groundColor = (n, layers = {}) => layers[n] || GROUND[n] || MATS[n] || [0.15, 0.13, 0.1];
// laid paving keeps its true size on terrain; fibrous ground has little sheen
const PAVED = { cobble: 2.5, fort: 4 }, MATTE = { grass: 1, forest: 1, dirt: 0.8, burnt: 1, rubble: 0.8, gravel: 0.8, sand: 0.7, mossrock: 0.7, pebbles: 0.5, rock: 0.5, cliff: 0.5, coral: 0.5, mud: 0.3, snow: 0.4 };
export function terrainMat(a, b, c, scale = 0.25, tint = [1, 1, 1], layers = {}) {
  const det = Q.detail ?? 1, lite = !!Q.lite;
  const gain = n => ({ value: new THREE.Vector3(...groundColor(n, layers).map((v, i) => v / MATS[n][i])) });
  const dep = (n, k) => (FEEL.relief ? Math.min(T.reliefMaxM, surface(n).depth * (GROUND_RELIEF[n] ?? 0.8) * T.reliefScale / (scale * k)) : 0);
  const fit = (n, k) => (PAVED[n] ? 1 / (PAVED[n] * scale) : k);
  const kA = fit(a, 1), kB = fit(b, 0.8), kC = fit(c, 0.6), sc = scale * kA;
  const uni = { uSc: { value: sc }, gA: gain(a), gB: gain(b), gC: gain(c), uDep: { value: new THREE.Vector4(dep(a, kA), dep(b, kB), dep(c, PAVED[c] ? kC : 0.5), (Q.pomM || 20) * 0.8) },
    uLay: { value: new THREE.Vector3(kB / kA, kC / kA, PAVED[a] ? 0 : 1) }, uMatte: { value: new THREE.Vector3(...[a, b, c].map(n => MATTE[n] ?? 0.5)) } };
  for (const [k, n] of [['A', a], ['B', b], ['C', c]]) {
    const ct = colorTex(n); uni['t' + k] = { value: ct.tex }; ct.use(t => uni['t' + k].value = t);
    uni['n' + k] = { value: FLATN }; uni['h' + k] = { value: FLATH };
    if (!lite || k === 'A') { detailTex(n).use(t => uni['n' + k].value = t); reliefTex(n).use(t => uni['h' + k].value = t); }
  }
  const m = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 1 });
  m.color.setRGB(...tint);
  const snow = a === 'snow';
  if (lite) return patch(m, 'terrainL', sh => {
    Object.assign(sh.uniforms, uni); W_VERT(sh);
    sh.vertexShader = 'attribute vec2 splat; varying vec2 vSplat;\n' + sh.vertexShader.replace('#include <begin_vertex>', '#include <begin_vertex>\nvSplat = splat;');
    sh.fragmentShader = NOISE_PARS + 'uniform sampler2D tA, tB, tC, nA, hA; uniform float uSc; uniform vec3 gA, gB, gC, uLay; varying vec2 vSplat;\n' + sh.fragmentShader
      .replace('#include <map_fragment>', `
      vec3 sp = vWP - uScroll; vec2 tuv = sp.xz * uSc; vec3 nz = texture2D(uNoise, sp.xz * 0.02).rgb;
      vec3 an = abs(vWN); vec2 cuv = (an.x > an.z ? sp.zy : sp.xy) * uSc * 0.5; if (an.y > 0.75) cuv = tuv * uLay.y;
      float wb = smoothstep(0.3, 0.7, vSplat.x + (nz.b - 0.5) * 0.6), wc = smoothstep(0.35, 0.65, max(vSplat.y, smoothstep(0.72, 0.55, vWN.y)) + (nz.b - 0.5) * 0.4);
      vec2 rel = texture2D(hA, tuv).rg;
      diffuseColor.rgb *= mix(mix(texture2D(tA, tuv).rgb * gA, texture2D(tB, tuv * uLay.x).rgb * gB, wb), texture2D(tC, cuv).rgb * gC, wc) * (0.78 + 0.44 * nz.r) * (1.0 - 0.4 * uWet);`)
      .replace('#include <roughnessmap_fragment>', 'vec3 dtl = texture2D(nA, tuv).xyz; float roughnessFactor = mix(clamp(dtl.b, 0.8, 1.0), 0.15, uWet * smoothstep(0.4, 0.7, nz.g));')
      .replace('#include <normal_fragment_maps>', '{ vec2 n2 = (dtl.xy * 2.0 - 1.0) * (1.0 - wc); normal = normalize((viewMatrix * vec4(normalize(vWN + vec3(n2.x, 0.0, -n2.y)), 0.0)).xyz); }');
    light(sh, { lean: true, pre: 'lxAO = rel.g;' });
  });
  return patch(m, `terrain${snow}${tierKey()}`, sh => {
    Object.assign(sh.uniforms, uni); W_VERT(sh);
    sh.vertexShader = 'attribute vec2 splat; varying vec2 vSplat;\n' + sh.vertexShader.replace('#include <begin_vertex>', '#include <begin_vertex>\nvSplat = splat;');
    const q = pomQ(); q.steps = Math.max(4, Math.round(q.steps * 0.75));
    sh.fragmentShader = `#define DET ${det}\n` + FETCH(det) + NOISE_PARS + reliefPars(q) + `uniform sampler2D tA, tB, tC, nA, nB, nC, hA, hB, hC; uniform float uSc; uniform vec3 gA, gB, gC; uniform vec4 uDep; uniform vec3 uLay, uMatte; varying vec2 vSplat;
float pomMip; vec3 tw; vec2 kB, kC;
float pomH(vec2 uv) {
  #if DET == 1
  return 1.0 - (tw.x > 0.5 ? textureLod(hA, uv, pomMip).r : tw.y > tw.z ? textureLod(hB, uv * kB, pomMip).r : textureLod(hC, uv * kC, pomMip).r);
  #endif
  float h = 0.0;
  if (tw.x > 0.02) h += tw.x * textureLod(hA, uv, pomMip).r;
  if (tw.y > 0.02) h += tw.y * textureLod(hB, uv * kB, pomMip).r;
  if (tw.z > 0.02) h += tw.z * textureLod(hC, uv * kC, pomMip).r;
  return 1.0 - h / max(tw.x * step(0.02, tw.x) + tw.y * step(0.02, tw.y) + tw.z * step(0.02, tw.z), 1e-3);
}
` + sh.fragmentShader
      .replace('#include <map_fragment>', `
      vec3 N = normalize(vWN), toP = vWP - cameraPosition, sp = vWP - uScroll; float dist = length(toP); vec3 R = toP / dist;
      vec3 nz = texture2D(uNoise, sp.xz * 0.02).rgb; float fine = texture2D(uNoise, sp.xz * 0.21).g;
      vec2 spl = clamp(vSplat, 0.0, 1.0);
      float wb = smoothstep(0.2, 0.8, spl.x + (fine - 0.5) * 0.6);
      float wc = smoothstep(0.25, 0.75, max(spl.y, smoothstep(0.72, 0.55, N.y)) + (fine - 0.5) * 0.4);
      tw = vec3((1.0 - wb) * (1.0 - wc), wb * (1.0 - wc), wc);
      vec3 an = abs(N); bool side = an.y <= 0.75 && wc > 0.5;
      // projection frame for the march
      vec3 fu = vec3(1.0, 0.0, 0.0), fv = vec3(0.0, 0.0, 1.0); float fs = uSc;
      if (side) { fu = an.x > an.z ? vec3(0.0, 0.0, 1.0) : vec3(1.0, 0.0, 0.0); fv = vec3(0.0, -1.0, 0.0); fs = uSc * 0.5; tw = vec3(0.0, 0.0, 1.0); wb = 0.0; wc = 1.0; }
      kB = vec2(uLay.x); kC = vec2(side ? 1.0 : uLay.y);
      vec2 uv0 = vec2(dot(sp, fu), dot(sp, fv)) * fs, gx = dFdx(uv0), gy = dFdy(uv0);
      vec3 gu = (fu - N * dot(fu, N)) * fs, gv = (fv - N * dot(fv, N)) * fs;
      gu /= max(dot(gu, gu) / (fs * fs), 0.3); gv /= max(dot(gv, gv) / (fs * fs), 0.3);
      pomMip = max(0.0, log2(max(max(length(gx), length(gy)) * float(textureSize(hA, 0).x), 1e-4)) - 0.5);
      float fade = 1.0 - smoothstep(uDep.w * 0.5, uDep.w, dist);
      float D = dot(tw, uDep.xyz) * fade, curv = 0.0, pomLod = 0.5 + 0.5 * fade;
      ${reliefMarch('pomH')}
      vec3 L = uSunDir;
      ${reliefShade('pomH')}
      vec2 tuv = pomUv, buv = pomUv * kB, cuv = pomUv * kC;
      vec2 ra = FETCH(hA, tuv, gx, gy).rg, rb = FETCH(hB, buv, gx * kB, gy * kB).rg, rc = FETCH(hC, cuv, gx * kC, gy * kC).rg;
      // the taller layer shows through first
      wb = clamp((wb - 0.5) * 2.2 + 0.5 + (rb.r - ra.r) * 0.9 * (1.0 - abs(wb * 2.0 - 1.0)), 0.0, 1.0);
      if (!side) wc = clamp((wc - 0.5) * 2.0 + 0.5 + (rc.r - mix(ra.r, rb.r, wb)) * 0.9 * (1.0 - abs(wc * 2.0 - 1.0)), 0.0, 1.0);
      // far hillsides read the same scans at a coarser scale, so they keep their structure
      float farK = smoothstep(25.0, 110.0, dist), midK = (1.0 - fade * 0.7) * uLay.z;
      vec3 ca = FETCH(tA, tuv, gx, gy).rgb;
      ca = mix(ca, FETCH(tA, tuv * 0.23 + 0.37, gx * 0.23, gy * 0.23).rgb, 0.45 * midK);
      vec3 cb = FETCH(tB, buv, gx * kB, gy * kB).rgb;
      vec3 cc = FETCH(tC, cuv, gx * kC, gy * kC).rgb;
      vec3 farN = vec3(0.5, 0.5, 1.0);
      #if DET > 1
      if (farK > 0.0) {
        vec2 fuv = uv0 * 0.09 + 0.61, fx = gx * 0.09, fy = gy * 0.09;
        ca = mix(ca, FETCH(tA, fuv, fx, fy).rgb, 0.6 * farK * uLay.z);
        cb = mix(cb, FETCH(tB, fuv, fx, fy).rgb, 0.6 * farK);
        cc = mix(cc, FETCH(tC, fuv * 0.7, fx * 0.7, fy * 0.7).rgb, 0.75 * farK);
        farN = mix(FETCH(nA, fuv, fx, fy).xyz, FETCH(nC, fuv * 0.7, fx * 0.7, fy * 0.7).xyz, wc);
      }
      #endif
      ca *= gA; cb *= gB; cc *= gC;
      vec2 rel = mix(mix(ra, rb, wb), rc, wc);
      vec3 tc = mix(mix(ca, cb, wb), cc, wc) * (0.78 + 0.44 * nz.r);
      vec3 broad = texture2D(uNoise, sp.xz * 0.0031 + sp.y * 0.004).rgb;
      tc *= mix(1.0, 0.72 + 0.56 * broad.g, farK);
      // trodden, sun-dried and damp patches
      tc *= mix(vec3(1.0), vec3(1.12, 1.04, 0.9), smoothstep(0.55, 0.8, mix(nz.b, broad.r, farK)) * 0.6 * uEnv.w);
      tc *= 1.0 - 0.15 * (1.0 - rel.r) * uEnv.w;
      float wet = uWet * smoothstep(0.4, 0.7, nz.g + (0.5 - rel.r) * 0.5);
      float matte = dot(vec3((1.0 - wb) * (1.0 - wc), wb * (1.0 - wc), wc), uMatte) * (1.0 - wet) * (1.0 - uWet * 0.5);
      diffuseColor.rgb *= tc * (1.0 - 0.4 * uWet);`)
      .replace('#include <roughnessmap_fragment>', `
      vec3 dtl = mix(mix(FETCH(nA, tuv, gx, gy).xyz, FETCH(nB, buv, gx * kB, gy * kB).xyz, wb), FETCH(nC, cuv, gx * kC, gy * kC).xyz, wc);
      float roughnessFactor = mix(clamp(max(dtl.b, 0.5 + 0.45 * matte) + (fine - 0.5) * 0.15, 0.3, 1.0), 0.12, wet);`)
      .replace('#include <normal_fragment_maps>', `{ vec2 n2 = (dtl.xy * 2.0 - 1.0) * (1.0 - wet * 0.8) + (farN.xy * 2.0 - 1.0) * farK * 1.6;
      vec3 wn = normalize(N + (fu * n2.x - fv * n2.y));
      normal = normalize((viewMatrix * vec4(wn, 0.0)).xyz); }`);
    light(sh, { sss: snow, matte: 'matte', pre: `lxSun = pomLit; lxAO = mix(1.0, rel.g, 0.8);${snow ? ` lxSss = vec3(0.3, 0.45, 0.6) * ${glf(sssK(1))} * (1.0 - wc);` : ''}` });
    sh.fragmentShader = sh.fragmentShader.replace('vec3 totalDiffuse =', 'reflectedLight.directDiffuse *= mix(1.0, rel.g, 0.45);\nvec3 totalDiffuse =');
  });
}

// Models built in Blender and plain painted parts: vertex colour, baked occlusion and a
// per-vertex surface class. `edge` holds distances to exposed edges; `mfx` holds height
// above the base, panel size, detail scale and exposure to weather.
// Classes: 0 matte 1 paint 2 wood 3 metal 4 cloth 5 stone 6 glow 7 glass 8 leaf 9 hide.
let propMat, propKey;
export function modelMat() {
  const key = tierKey();
  if (propMat && propKey === key) return propMat;
  propKey = key;
  const det = Q.detail ?? 1, lite = !!Q.lite;
  const m = new THREE.MeshStandardMaterial({ vertexColors: true });
  if (lite) return propMat = leanModel(m);
  propMat = patch(m, 'model' + key, sh => {
    W_VERT(sh);
    sh.vertexShader = 'attribute vec4 surf; attribute vec4 edge; attribute vec4 mfx; varying vec4 vSurf; varying vec4 vEdge; varying vec4 vMfx; varying vec3 vOP; varying vec3 vON;\n' + sh.vertexShader.replace('#include <begin_vertex>', '#include <begin_vertex>\nvSurf = surf; vEdge = edge; vMfx = mfx; vOP = position; vON = normal;');
    sh.fragmentShader = `#define DET ${det}\nprecision highp sampler2DArray;\n` + (det > 1 ? '#define FETCH3(t, uv) textureGrad(t, uv, gx, gy)\n' : '#define FETCH3(t, uv) texture(t, uv)\n') + NOISE_PARS + FRAME + `uniform float uGlow; uniform sampler2DArray tDet, tDet2; varying vec4 vSurf, vEdge, vMfx; varying vec3 vOP, vON;
vec2 mSeam(vec2 p, float s) { vec2 sz = vec2(s * 1.5, s), c = p / sz; c.x += 0.5 * mod(floor(c.y), 2.0); return (fract(c + 0.5) - 0.5) * sz; }
` + sh.fragmentShader
      .replace('#include <color_fragment>', `#include <color_fragment>
      // multisampling can carry varyings past their range
      float cls = floor(vSurf.z * 255.0 + 0.5); float ao = clamp(vSurf.w, 0.0, 1.0);
      vec3 on = normalize(vON), oa = abs(on), N = normalize(vWN);
      vec3 toP = vWP - cameraPosition; float dist = length(toP);
      vec3 tu, tv;
      if (oa.y > oa.x && oa.y > oa.z) { tu = vec3(1.0, 0.0, 0.0); tv = vec3(0.0, 0.0, 1.0); }
      else if (oa.x > oa.z) { tu = vec3(0.0, 0.0, 1.0); tv = vec3(0.0, 1.0, 0.0); }
      else { tu = vec3(1.0, 0.0, 0.0); tv = vec3(0.0, 1.0, 0.0); }
      vec2 mp = vec2(dot(vOP, tu), dot(vOP, tv));
      float lay = cls < 5.5 ? cls : cls > 8.5 ? 6.0 : cls > 7.5 ? 4.0 : 0.0;
      float sc = (cls == 2.0 ? 1.1 : cls == 4.0 ? 2.2 : cls == 5.0 ? 0.6 : cls == 9.0 ? 3.0 : 1.3) * vMfx.z;
      vec2 duv = mp * sc;
      float amt = cls == 6.0 || cls == 7.0 ? 0.0 : cls == 5.0 ? 0.55 : cls == 2.0 ? 0.45 : cls == 0.0 ? 0.14 : cls == 4.0 ? 0.3 : cls == 9.0 ? 0.4 : 0.22;
      float bumpK = cls == 6.0 || cls == 7.0 ? 0.0 : cls == 5.0 ? 1.0 : cls == 4.0 ? 0.7 : cls == 9.0 ? 0.8 : cls == 2.0 ? 0.5 : cls == 0.0 ? 0.25 : 0.35;
      vec2 gx = dFdx(duv), gy = dFdy(duv); float pxm = max(length(gx), length(gy)) / sc;
      frameInit(toP, N);
      vec3 gu = GRAD(mp.x), gv = GRAD(mp.y);
      #if DET > 1
      if (amt > 0.3 && dist < 12.0) { // shallow parallax in the coarser grains
        vec3 R = toP / dist; float c = max(-dot(R, N), 0.3); vec2 st = vec2(dot(gu, R), dot(gv, R)) / c * 0.006 * sc * (1.0 - smoothstep(6.0, 12.0, dist)) / 4.0;
        float z = 0.0; for (int i = 0; i < 4; i++) { float h = 1.0 - FETCH3(tDet2, vec3(duv, lay)).r; if (h <= z) break; duv += st; z += 0.25; }
      }
      #endif
      vec3 dd = FETCH3(tDet, vec3(duv, lay)).rgb; vec2 d2 = FETCH3(tDet2, vec3(duv, lay)).rg;
      float n1 = texture2D(uNoise, mp * 0.9 * vMfx.z + vOP.y * 0.13).g;
      vec3 wr = texture2D(tWear, mp * 0.8 * vMfx.z).rgb;
      diffuseColor.rgb *= 1.0 + ((dd.b - 0.5) * 1.2 + (n1 - 0.5) * 0.6) * amt;
      float rgh = clamp(vSurf.x, 0.0, 1.0) + ((d2.g - 0.5) * 0.3 + (wr.r - 0.5) * 0.25 + wr.g * 0.2) * ${glf(T.imperfK)} * (cls == 6.0 ? 0.0 : cls == 7.0 ? 0.5 : 1.0);
      float mtl = clamp(vSurf.y, 0.0, 1.0);
      diffuseColor.rgb *= mix(0.35, 1.0, ao);
      float live = cls == 6.0 || cls == 7.0 || cls > 7.5 ? 0.0 : 1.0;
      float age = max(vMfx.w, 0.0) * uEnv.w * live * ${glf(FEEL.weather ? T.weatherK : 0)};
      float seam = 0.0; vec2 tilt = (dd.rg * 2.0 - 1.0) * bumpK;
      if (vMfx.y > 0.0 && (cls == 1.0 || cls == 3.0)) {
        float s = vMfx.y, k = 1.0 - smoothstep(s * 20.0, s * 60.0, dist), wdt = s * 0.006 + 0.002, aa = max(pxm, 0.001);
        vec2 so = mSeam(mp, s), ad = abs(so), cv = (1.0 - smoothstep(vec2(wdt - aa), vec2(wdt + aa), ad)) * min(1.0, wdt * 1.5 / aa) * k;
        seam = max(cv.x, cv.y); tilt -= sign(so) * (1.0 - smoothstep(vec2(0.0), vec2(wdt * 2.5 + aa), ad)) * 0.5 * k * min(1.0, wdt * 3.0 / aa);
        vec2 cell = floor(mp / vec2(s * 1.5, s)); diffuseColor.rgb *= (1.0 - 0.55 * seam) * mix(1.0, 0.94 + 0.12 * hash2(cell), k);
        rgh += (hash2(cell + 7.0) - 0.5) * 0.15 * k;
      }
      // grime climbs from the ground and settles in creases; dust lies on top
      float up = smoothstep(0.5, 0.95, N.y);
      float grime = age * clamp((1.0 - smoothstep(0.0, 0.45, vMfx.x + (n1 - 0.5) * 0.3)) * 0.7 + (1.0 - ao) * 0.6 + seam * 0.4, 0.0, 1.0);
      diffuseColor.rgb = mix(diffuseColor.rgb, diffuseColor.rgb * vec3(0.55, 0.48, 0.4), grime * 0.7); rgh += grime * 0.2; mtl *= 1.0 - grime * 0.4;
      float dust = age * up * uEnv.z * smoothstep(0.3, 0.8, n1 + wr.r * 0.3);
      diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.32, 0.29, 0.24), dust * 0.35); rgh = mix(rgh, 0.95, dust * 0.6); mtl *= 1.0 - dust * 0.5;
      #if DET > 1
      if (cls == 1.0 || cls == 3.0) {
        float st = texture2D(uNoise, vec2(mp.x * 0.4, mp.y * 0.08) * vMfx.z).g;
        float rust = age * uEnv.x * smoothstep(0.68, 0.95, st * 0.55 + wr.b * 0.3 + n1 * 0.15 + seam * 0.2 + (1.0 - ao) * 0.3) * (1.0 - up);
        if (vSurf.y > 0.9 && vSurf.x < 0.4) rust = 0.0;
        diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.14, 0.06, 0.025), rust * 0.3); rgh = mix(rgh, 0.85, rust * 0.6); mtl *= 1.0 - rust * 0.6;
      }
      #endif
      // edge wear
      float eD = min(min(vEdge.x, vEdge.y), min(vEdge.z, vEdge.w));
      float span = min(vEdge.x + vEdge.z, vEdge.y + vEdge.w);
      float ww = clamp(span * 0.05, 0.008, 0.03) / max(vMfx.z, 0.25);
      float wear = eD < ww * 2.0 ? smoothstep(0.45, 0.8, 1.0 - (eD - (wr.b - 0.6) * ww * 2.2 - (n1 - 0.5) * ww) / ww) * live * (0.35 + 0.5 * clamp(vMfx.w, 0.0, 1.0)) : 0.0;
      if (cls == 1.0) { diffuseColor.rgb = mix(diffuseColor.rgb, mix(diffuseColor.rgb * 1.4 + 0.03, vec3(0.4), 0.4), wear * 0.7); mtl = mix(mtl, 0.8, wear * 0.6); rgh = mix(rgh, 0.4, wear * 0.6); }
      else if (cls == 3.0) { diffuseColor.rgb = mix(diffuseColor.rgb, min(diffuseColor.rgb * 1.4 + 0.08, 1.0), wear * 0.6); rgh = mix(rgh, 0.25, wear * 0.6); }
      else if (cls == 2.0) { diffuseColor.rgb = mix(diffuseColor.rgb, diffuseColor.rgb * 1.5 + vec3(0.05, 0.035, 0.02), wear * 0.6); }
      else diffuseColor.rgb *= 1.0 + wear * 0.3;
      float wet = uWet * live * (0.4 + 0.6 * up);
      diffuseColor.rgb *= 1.0 - 0.3 * wet * (1.0 - mtl); rgh = mix(rgh, 0.15, wet * 0.6);`)
      .replace('#include <roughnessmap_fragment>', 'float roughnessFactor = clamp(rgh, 0.05, 1.0);')
      .replace('#include <metalnessmap_fragment>', 'float metalnessFactor = clamp(mtl, 0.0, 1.0);')
      .replace('#include <normal_fragment_maps>', `{ float l1 = length(gu), l2 = length(gv);
        if (l1 > 1e-4 && l2 > 1e-4) normal = normalize((viewMatrix * vec4(normalize(N + (gu / l1 * tilt.x + gv / l2 * tilt.y) * 0.8), 0.0)).xyz); }`)
      .replace('#include <emissivemap_fragment>', `#include <emissivemap_fragment>\nif (cls == 6.0) { totalEmissiveRadiance += vColor.rgb * uGlow; diffuseColor.rgb *= 0.2; }`);
    light(sh, { sss: true, rim: true, pre: `lxAO = ao; lxRim = ${glf(rimK(0.5))} * step(0.5, 1.0 - step(5.5, cls) * step(cls, 7.5));
      if (cls == 4.0) { lxSss = vec3(0.3) * ${glf(sssK(1))}; lxThin = 0.35 * ${glf(sssK(1))}; }
      else if (cls == 8.0) { lxSss = vec3(0.3, 0.4, 0.2) * ${glf(sssK(1))}; lxThin = 0.8 * ${glf(sssK(1))}; }
      else if (cls == 9.0) lxSss = vec3(0.5, 0.25, 0.15) * ${glf(sssK(1))};
      else if (cls == 0.0 && vSurf.x > 0.75) lxSss = vec3(0.15) * ${glf(sssK(1))};` });
  });
  return propMat;
}

// Plain coloured material with optional glow. Batched geometry folds these into modelMat.
const flatCache = new Map();
export function plain(color, rough = 0.6, metal = 0, glow = 0) {
  const k = [color, rough, metal, glow, tierKey()].join();
  if (!flatCache.has(k)) {
    const m = new THREE.MeshStandardMaterial({ color, roughness: rough, metalness: metal });
    if (glow) { m.emissive = new THREE.Color(color); m.emissiveIntensity = Q.lite ? Math.min(glow, 1.5) : glow; }
    else {
      m.userData.plain = { rough, metal, cls: metal >= 0.5 ? 3 : rough < 0.2 ? 7 : rough >= 0.9 ? 4 : 1 };
      finish(m);
    }
    flatCache.set(k, m);
  }
  return flatCache.get(k);
}
// Gives a bare standard material the shared lighting and a little surface breakup.
export function finish(m) {
  const lite = !!Q.lite;
  return patch(m, 'finish' + lite, sh => {
    W_VERT(sh);
    sh.fragmentShader = NOISE_PARS + sh.fragmentShader.replace('#include <roughnessmap_fragment>', `#include <roughnessmap_fragment>
      vec3 wr = texture2D(tWear, (vWP.xy + vWP.z * 0.7) * 0.7).rgb; roughnessFactor = clamp(roughnessFactor + (wr.r - 0.5) * 0.2 + wr.g * 0.2, 0.05, 1.0);`);
    light(sh, { lean: lite });
  });
}

// Scanned props sharing one atlas: colour, tangent normals, occlusion/roughness/metal.
export function propMatFor(map, nrm, arm) {
  const lite = !!Q.lite;
  const m = new THREE.MeshStandardMaterial({ map, normalMap: nrm, aoMap: arm, roughnessMap: arm, metalnessMap: arm, roughness: 1, metalness: 1, alphaTest: 0.5, side: THREE.DoubleSide });
  m.normalScale.set(1, -1);
  return patch(m, 'prop' + tierKey(), sh => {
    W_VERT(sh);
    sh.fragmentShader = NOISE_PARS + sh.fragmentShader
      .replace('#include <map_fragment>', `#include <map_fragment>
      vec3 wr = texture2D(tWear, vMapUv * 9.0).rgb; float up = smoothstep(0.5, 0.95, vWN.y);
      float pao = texture2D(aoMap, vAoMapUv).r;
      diffuseColor.rgb *= mix(1.0, 0.75 + 0.25 * pao, uEnv.w * ${glf(FEEL.weather ? T.weatherK : 0)});
      diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.32, 0.29, 0.24), up * uEnv.z * uEnv.w * smoothstep(0.4, 0.8, wr.r) * 0.25);
      diffuseColor.rgb *= 1.0 - 0.3 * uWet;`)
      .replace('#include <roughnessmap_fragment>', `#include <roughnessmap_fragment>
      roughnessFactor = clamp(mix(roughnessFactor + (wr.r - 0.5) * 0.2 * ${glf(T.imperfK)} + wr.g * 0.15, 0.2, uWet * (0.3 + 0.5 * up)), 0.08, 1.0);`);
    light(sh, { lean: lite, sss: true, rim: true, pre: `lxAO = pao; lxRim = ${glf(rimK(0.5))};
      float leafy = smoothstep(0.02, 0.08, diffuseColor.g - max(diffuseColor.r, diffuseColor.b));
      lxSss = vec3(0.25, 0.35, 0.15) * leafy * ${glf(sssK(1))}; lxThin = leafy * 0.6 * ${glf(sssK(1))};` });
  });
}

// Alpha-tested foliage that sways. `sway` attribute scales displacement.
export function leafMat(map, { sway = 0.08, color = 0xffffff, key = 'leaf', nrm = null } = {}) {
  const lite = !!Q.lite;
  const m = new THREE.MeshStandardMaterial({ map, color, alphaTest: lite ? 0.45 : 0.4, side: THREE.DoubleSide, vertexColors: true, roughness: 0.7 });
  if (!lite && Q.msaa) m.alphaToCoverage = true;
  return patch(m, key + tierKey(), sh => {
    sh.uniforms.uSway = { value: sway }; sh.uniforms.tLeaf = { value: nrm || flat(128, 128, 128) }; cutaway(sh);
    sh.vertexShader = 'uniform float uTime; uniform float uWind; uniform float uSway; attribute float sway;\n' + sh.vertexShader.replace('#include <begin_vertex>', `#include <begin_vertex>
      vec3 ip = vec3(0.0);
      #ifdef USE_INSTANCING
      ip = instanceMatrix[3].xyz;
      #endif
      float ph = dot(ip.xz + position.xz, vec2(0.37, 0.21));
      float w = sway * uSway * uWind;
      transformed.x += (sin(uTime * 1.3 + ph) + 0.4 * sin(uTime * 3.1 + ph * 2.3)) * w;
      transformed.z += cos(uTime * 1.1 + ph * 1.7) * w * 0.7;`);
    sh.fragmentShader = 'uniform sampler2D tLeaf;\n' + FRAME + sh.fragmentShader
      .replace('#include <roughnessmap_fragment>', lite ? 'vec3 lf = vec3(0.5); float roughnessFactor = 0.8;' : `vec3 lf = texture2D(tLeaf, vMapUv).rgb; float roughnessFactor = mix(0.5, 0.85, lf.b);`)
      .replace('#include <normal_fragment_begin>', '#include <normal_fragment_begin>\nnormal = normalize(vNormal);')
      .replace('#include <normal_fragment_maps>', lite ? '' : `{ frameInit(-vViewPosition, normal); vec3 a = GRAD(vMapUv.x), b = GRAD(vMapUv.y); float la = length(a), lb = length(b);
        if (la > 1e-5 && lb > 1e-5) { vec2 t = lf.rg * 2.0 - 1.0; normal = normalize(normal + (a / la * t.x + b / lb * t.y) * 0.6); } }`);
    light(sh, { lean: lite, sss: true, pre: `lxSss = vec3(0.35, 0.45, 0.2) * ${glf(sssK(1))}; lxThin = mix(1.3, 0.6, lf.b) * ${glf(sssK(1))}; lxAO = mix(1.0, 0.8, lf.b);` });
  });
}
export function initShared() { U.uNoise.value = noise(); }
