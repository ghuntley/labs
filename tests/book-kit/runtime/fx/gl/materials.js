// Effect materials for any mesh: hologram, shield, dissolve, particle, distort.
import * as THREE from '../../three.gl.js';
import { registerMaterial } from '../../core/engine.js';
import { PREMUL, SCENE_GLSL, OUT_GLSL, NOISE_GLSL } from './common.js';
import { rgb, vec } from '../util.js';

// Uniforms shared by every fx material of one engine, created on demand.
const shared = new WeakMap();
let grey = null;
function fallbackNoise() {
  if (grey) return grey;
  const n = 64, d = new Uint8Array(n * n * 4); let s = 1;
  const r = () => ((s = (s * 16807) % 2147483647) / 2147483647);
  const base = Float32Array.from({ length: n * n * 3 }, r);
  for (let y = 0; y < n; y++) for (let x = 0; x < n; x++) for (let c = 0; c < 4; c++) {
    let v = 0; for (let j = -2; j <= 2; j++) for (let i = -2; i <= 2; i++) v += base[(((y + j + n) % n) * n + (x + i + n) % n) * 3 + (c % 3)];
    d[(y * n + x) * 4 + c] = c === 3 ? 255 : Math.max(0, Math.min(255, ((v / 25 - 0.5) * 4 + 0.5) * 255));
  }
  grey = new THREE.DataTexture(d, n, n); grey.wrapS = grey.wrapT = THREE.RepeatWrapping; grey.magFilter = grey.minFilter = THREE.LinearFilter; grey.needsUpdate = true;
  return grey;
}
export function sharedFor(engine) {
  let U = shared.get(engine); if (U) return U;
  const blank = new THREE.DataTexture(new Uint8Array([255, 255, 255, 255]), 1, 1); blank.needsUpdate = true;
  U = { uTime: { value: 0 }, uNoise: { value: fallbackNoise() }, uNoise2: { value: fallbackNoise() }, uRunes: { value: blank }, uFog: { value: new THREE.Vector4() }, uEmit: { value: 1 },
    uSceneDepth: { value: blank }, uSceneColor: { value: blank }, uView: { value: new THREE.Vector4(1, 1, 0, 0) }, uDepth: { value: new THREE.Vector4(0.1, 1000, 0, 0) } };
  if (engine) shared.set(engine, U);
  return U;
}

const VS = /* glsl */`
#include <common>
#include <skinning_pars_vertex>
varying vec3 vW; varying vec3 vN; varying vec3 vL; varying vec2 vT; varying float vZ;
#ifdef GLITCH
uniform float uTime; uniform float uGlitch;
#endif
void main() {
  #include <beginnormal_vertex>
  #include <skinbase_vertex>
  #include <skinnormal_vertex>
  #include <begin_vertex>
  #include <skinning_vertex>
  vL = transformed; vT = uv;
  vec4 w = vec4(transformed, 1.0); vec3 n = objectNormal;
  #ifdef USE_INSTANCING
  w = instanceMatrix * w; n = mat3(instanceMatrix) * n;
  #endif
  w = modelMatrix * w; vN = mat3(modelMatrix) * n;
  #ifdef GLITCH
  float fr = floor(uTime * 14.0), row = floor(w.y * 9.0);
  float hh = fract(sin(fr * 12.9898 + row * 78.233) * 43758.5453);
  w.x += step(1.0 - uGlitch * 0.25, hh) * (fract(hh * 91.7) - 0.5) * 0.3 * uGlitch;
  #endif
  vW = w.xyz; vec4 mv = viewMatrix * w; vZ = -mv.z; gl_Position = projectionMatrix * mv;
}`;
const HEAD = /* glsl */`
uniform float uTime; uniform float uEmit; uniform sampler2D uNoise; uniform sampler2D uNoise2; uniform vec4 uFog;
uniform vec3 uColor; uniform float uIntensity; uniform float uOpacity;
varying vec3 vW; varying vec3 vN; varying vec3 vL; varying vec2 vT; varying float vZ;
${OUT_GLSL}
${NOISE_GLSL}
float fxFogK() { return uFog.a > 0.0 ? exp(-uFog.a * vZ * 0.75) : 1.0; }
`;

const HOLO = HEAD + /* glsl */`
uniform sampler2D uMap; uniform float uScan; uniform float uFlicker; uniform float uGlitch; uniform float uReveal; uniform vec2 uRange;
void main() {
  float hgt = (vW.y - uRange.x) / max(uRange.y - uRange.x, 1e-3);
  if (uReveal < 1.0 && hgt > uReveal) discard;
  vec3 N = fxSafeNorm(vN), V = fxSafeNorm(cameraPosition - vW);
  float fr = pow(1.0 - abs(dot(N, V)), 2.0);
  float y = vW.y * 90.0, aa = clamp(1.5 - fwidth(y), 0.0, 1.0);
  float scan = mix(1.0, 0.55 + 0.45 * sin(y - uTime * 6.0), uScan * aa);
  float sweep = exp(-pow(abs(fract(vW.y * 0.4 - uTime * 0.35) - 0.5), 2.0) * 300.0);
  float fl = 1.0 - uFlicker * 0.35 * fxHash(vec2(floor(uTime * 20.0), 1.0));
  vec3 tex = vec3(1.0);
  #ifdef HASMAP
  tex = texture2D(uMap, vT).rgb; tex = vec3(dot(tex, vec3(0.3, 0.6, 0.1))) * 1.6 + 0.2;
  #endif
  float face = gl_FrontFacing ? 1.0 : 0.45;
  float e = (0.18 + fr * 1.3) * scan * fl + sweep * 0.5;
  if (uReveal < 1.0) e += exp(-(uReveal - hgt) * 40.0) * 3.0;
  vec3 c = uColor * tex * e * face * uIntensity * uEmit;
  gl_FragColor = fxOut(vec3(0.0), clamp(uOpacity * 0.25 * face, 0.0, 1.0), c * uOpacity * fxFogK());
}`;

const SHIELD = HEAD + /* glsl */`
uniform float uCells; uniform float uRim; uniform vec4 uHits[6]; uniform float uHitK[6]; uniform float uScale;
vec4 hexCell(vec2 p) { // xy local, z edge distance, w cell hash
  const vec2 s = vec2(1.0, 1.7320508); vec4 c = floor(vec4(p, p - vec2(0.5, 1.0)) / s.xyxy) + 0.5;
  vec4 h = vec4(p - c.xy * s, p - (c.zw + 0.5) * s);
  vec4 r = dot(h.xy, h.xy) < dot(h.zw, h.zw) ? vec4(h.xy, c.xy) : vec4(h.zw, c.zw + 0.5); vec2 a = abs(r.xy);
  return vec4(r.xy, 0.5 - max(dot(a, s * 0.5), a.x), fxHash(r.zw + 17.0));
}
vec3 pattern(vec2 p) { // line, edge distance, cell id
#if PATTERN == 0
  vec4 h = hexCell(p); float aa = fwidth(h.z) + 1e-4; return vec3((1.0 - smoothstep(0.015, 0.04 + aa, h.z)) * clamp(0.08 / aa, 0.3, 1.0), h.z, h.w);
#elif PATTERN == 1
  vec2 g = abs(fract(p) - 0.5); float e = 0.5 - max(g.x, g.y); return vec3(1.0 - smoothstep(0.015, 0.04 + fwidth(e), e), e, fxHash(floor(p)));
#elif PATTERN == 2
  float r = texture2D(uNoise2, p * 0.08 + uTime * 0.02).r; return vec3(r * r * 1.5, 0.3, 0.5);
#else
  return vec3(0.0, 0.3, 0.5);
#endif
}
void main() {
  vec3 N = fxSafeNorm(vN), V = fxSafeNorm(cameraPosition - vW);
  float ndv = abs(dot(N, V)), fr = pow(1.0 - ndv, 4.0) * uRim, edgeL = smoothstep(0.25, 0.0, ndv) * uRim;
  vec3 lp = vL * uCells; vec3 an = abs(fxSafeNorm(vL + 1e-4));
  // one projection per region keeps the lattice crisp; the seams hide in the flow
  vec3 pt = an.x > an.y && an.x > an.z ? pattern(lp.zy) : an.y > an.z ? pattern(lp.xz) : pattern(lp.xy);
  float flow = fxNoise3(vL * 2.0 + vec3(0.0, -uTime * 0.4, uTime * 0.15));
  float sweep = exp(-pow(abs(fract(vL.y * 0.5 - uTime * 0.25) - 0.5), 2.0) * 200.0);
  float twinkle = pow(max(sin(uTime * 1.5 + pt.z * 40.0), 0.0), 12.0) * step(0.8, pt.z);
  float e = fr * 0.9 + edgeL * 0.6 + pt.x * (0.06 + fr * 1.2 + sweep * 0.25) * (0.5 + flow) + twinkle * 0.12 * (0.4 + pt.x) + 0.015 * flow;
  #ifdef PATCH
  e = 0.0;
  #endif
  float hit = 0.0;
  for (int i = 0; i < 6; i++) {
    float age = uTime - uHits[i].w; if (age < 0.0 || age > 1.4 || uHitK[i] <= 0.0) continue;
    float d = distance(vW, uHits[i].xyz) / uScale + (pt.z - 0.5) * 0.25;
    float front = 1.6 * (1.0 - exp(-age * 3.0)), fade = 1.0 - age / 1.4; fade *= fade * uHitK[i];
    float ringv = exp(-(d - front) * (d - front) * 40.0);
    float wake = smoothstep(front + 0.05, front - 0.3, d) * exp(-max(d, 0.0) * 1.6);
    float cellFill = (0.25 + 0.75 * pt.z) * smoothstep(0.0, 0.3, pt.y + 0.1);
    hit += ((ringv * (0.5 + pt.x * 2.0 + cellFill * 0.6)) + wake * (pt.x * 1.8 + cellFill * 0.35) + exp(-max(d, 0.0) * 7.0) * exp(-age * 7.0) * 4.0) * fade;
  }
  float face = gl_FrontFacing ? 1.0 : 0.35;
  vec3 c = (uColor * e * face + mix(uColor, vec3(1.0), clamp(hit * 0.2 - 0.1, 0.0, 0.6)) * hit) * uIntensity * uEmit;
  gl_FragColor = fxOut(uColor * 0.05 * uEmit, clamp((fr * 0.35 + pt.x * 0.06 * face + hit * 0.15) * uOpacity, 0.0, 0.8), c * uOpacity * fxFogK());
}`;

const PART = HEAD + SCENE_GLSL + /* glsl */`
uniform sampler2D uMap; uniform float uAdd; uniform float uSoft; uniform vec3 uLit; uniform vec4 uRect;
void main() {
  vec2 uv = vT; vec4 s;
  #ifdef ATLAS
  vec2 a = uRect.xy + vec2(uv.x, 1.0 - uv.y) * uRect.zw; vec4 t = texture2D(uMap, a);
  #if ATLAS == 1
  s = vec4(vec3(0.4 + t.b * 0.8), t.r);
  #elif ATLAS == 2
  s = vec4(vec3(1.0), t.g);
  #else
  s = vec4(vec3(1.0), t.r);
  #endif
  #elif defined(HASMAP)
  s = texture2D(uMap, uv);
  #else
  float r = length(uv * 2.0 - 1.0); s = vec4(1.0, 1.0, 1.0, pow(max(1.0 - r, 0.0), 2.0));
  #endif
  float a2 = s.a * uOpacity * fxSoft(vZ, uSoft);
  vec3 c = s.rgb * uColor;
  #ifdef LIT
  gl_FragColor = fxOut(c * uLit, a2, vec3(0.0));
  #else
  gl_FragColor = fxOut(vec3(0.0), a2 * (1.0 - uAdd), c * uIntensity * uEmit * a2 * fxFogK());
  #endif
}`;

const DIST = /* glsl */`
uniform float uTime; uniform sampler2D uNoise; uniform float uStrength; uniform float uScale; uniform float uSpeed; uniform float uMask;
varying vec3 vW; varying vec3 vN; varying vec3 vL; varying vec2 vT; varying float vZ;
${SCENE_GLSL}
${NOISE_GLSL}
void main() {
  if (uDepth.w < 0.5) discard;
  vec3 p = vW * uScale * 3.0 + vec3(0.0, -uTime * uSpeed * 2.0, 0.0);
  vec2 n = vec2(fxNoise3(p), fxNoise3(p + 17.3)) - 0.5;
  float facing = abs(dot(fxSafeNorm(vN), fxSafeNorm(cameraPosition - vW)));
  float m = mix(1.0, smoothstep(0.1, 0.8, facing), uMask) * fxSoft(vZ, 0.2);
  vec2 uv = fxUv(); vec2 su = clamp(uv + n * 0.03 * uStrength * m / max(1.0, vZ * 0.3), 0.001, 0.999);
  if (uDepth.z > 0.5 && fxDepthAt(su) < vZ - 0.3) su = uv;
  gl_FragColor = vec4(textureLod(uSceneColor, su, 0.0).rgb, clamp(m * 3.0, 0.0, 1.0));
}`;

const col = (c, d) => new THREE.Color().setRGB(...rgb(c, d));

function kitFor(m, map, extra = {}) {
  const kit = {
    set(name, v) {
      const u = m.uniforms[map[name]]; if (!u) return kit;
      if (u.value?.isColor) u.value.setRGB(...rgb(v)); else u.value = v;
      return kit;
    },
    get(name) { return m.uniforms[map[name]]?.value; },
    setLight() { return kit; }, hit() { return kit; }, ...extra,
  };
  Object.defineProperty(m.userData, 'kit', { value: kit, enumerable: false, configurable: true, writable: true });
  return m;
}
function shader(engine, name, fs, own, o = {}) {
  const U = sharedFor(engine);
  const m = new THREE.ShaderMaterial({ ...PREMUL, vertexShader: VS, fragmentShader: fs, uniforms: { ...U, ...own }, ...o });
  m.name = 'fx-' + name;
  m.onBeforeRender = (r, s, cam) => { const b = engine?.services?.fx?.backend; if (b) b.touch(r, cam, name === 'distort'); else U.uTime.value = engine?.time || 0; };
  return m;
}
const base = (p, d) => ({ uColor: { value: col(p.color, d) }, uIntensity: { value: p.intensity ?? 1.5 }, uOpacity: { value: p.opacity ?? 1 } });
const BASEMAP = { color: 'uColor', intensity: 'uIntensity', opacity: 'uOpacity' };

function hologram(p, engine) {
  const map = p.map?.isTexture ? p.map : null;
  return kitFor(shader(engine, 'hologram', HOLO, { ...base(p, [0.15, 0.6, 1]), uMap: { value: map }, uScan: { value: p.scanlines ?? 0.6 }, uFlicker: { value: (p.flicker ?? 0.3) * (engine?.comfort?.flash ?? 1) },
    uGlitch: { value: (p.glitch ?? 0.1) * (engine?.comfort?.motion ?? 1) }, uReveal: { value: p.reveal ?? 1 }, uRange: { value: new THREE.Vector2(...(p.range || [0, 2])) } },
  { defines: { GLITCH: 1, ...(map ? { HASMAP: 1 } : {}) } }), { ...BASEMAP, scanlines: 'uScan', flicker: 'uFlicker', glitch: 'uGlitch', reveal: 'uReveal' });
}

function shield(p, engine) {
  const hits = Array.from({ length: 6 }, () => new THREE.Vector4(0, 0, 0, -10)), ks = new Array(6).fill(0); let i = 0;
  const pat = { hex: 0, grid: 1, noise: 2, none: 3 }[p.pattern || 'hex'] ?? 0;
  const m = shader(engine, 'shield', SHIELD, { ...base(p, [0.2, 0.55, 1]), uCells: { value: p.cells ?? 6 }, uRim: { value: p.rim ?? 1 }, uHits: { value: hits }, uHitK: { value: ks }, uScale: { value: p.hitScale ?? 1 } },
    { defines: { PATTERN: pat, ...(p.patch ? { PATCH: 1 } : {}) }, side: p.side ?? THREE.DoubleSide });
  return kitFor(m, { ...BASEMAP, cells: 'uCells', rim: 'uRim', hitScale: 'uScale' }, {
    hit(pos, k = 1) { const v = vec(pos); hits[i].set(v.x, v.y, v.z, m.uniforms.uTime.value); ks[i] = k; i = (i + 1) % 6; return m.userData.kit; },
  });
}

function particle(p, engine) {
  const fx = engine?.services?.fx; let map = p.map?.isTexture ? p.map : null; const def = {}; const rect = new THREE.Vector4(0, 0, 1, 1);
  const book = p.flipbook && fx?.books[p.flipbook];
  if (book && fx.backend?.atlasTex) { map = fx.backend.atlasTex; rect.fromArray(book.fr, 0); def.ATLAS = book.mode === 3 ? 3 : book.mode === 1 ? 2 : 1; }
  else if (map) def.HASMAP = 1;
  if (p.lit) def.LIT = 1;
  const L = fx?.light, lit = L ? [0, 1, 2].map(c => (L.sky[c] + L.sun[c] * 0.5) / Math.PI) : [1, 1, 1];
  const add = p.additive === false ? 0 : +(p.additive ?? 1);
  const m = shader(engine, 'particle', PART, { ...base({ intensity: 1, ...p }, [1, 1, 1]), uMap: { value: map }, uAdd: { value: add }, uSoft: { value: p.soft === true ? 0.5 : +p.soft || 0 }, uLit: { value: new THREE.Vector3(...lit) }, uRect: { value: rect } }, { defines: def });
  return kitFor(m, BASEMAP, { setLight(s) { if (s?.sh) { const k = s.keys?.[0]?.col || [0, 0, 0]; m.uniforms.uLit.value.set(...[0, 1, 2].map(c => (s.sh[c] + k[c] * 0.5) / Math.PI)); } return this; } });
}

function distortMat(p, engine) {
  return kitFor(shader(engine, 'distort', DIST, { uStrength: { value: (p.strength ?? 1) * (engine?.comfort?.motion ?? 1) }, uScale: { value: p.scale ?? 1 }, uSpeed: { value: p.speed ?? 1 }, uMask: { value: p.mask ?? 1 } },
    { blending: THREE.NormalBlending, toneMapped: false }), { strength: 'uStrength', scale: 'uScale', speed: 'uSpeed', mask: 'uMask' });
}

// Dissolve patches a lit material so the surface keeps its shading.
const DIS_PARS = /* glsl */`
uniform float uDis; uniform float uDisW; uniform vec3 uDisC; uniform float uDisS; uniform vec4 uDisDir; uniform vec2 uDisR;
varying vec3 vDisP;
${NOISE_GLSL}
float fxDis() {
  vec3 p = vDisP * uDisS;
  #if DIS == 1
  vec3 c = floor(p * 8.0); float n = fxHash3(c) * 0.5 + fxNoise3(c * 0.3) * 0.5;
  #elif DIS == 2
  float n = abs(fxNoise3(p * 4.0) - 0.5) * 1.2 + fxNoise3(p * 9.0) * 0.4;
  #else
  float n = fxFbm3(p * 3.0) * 1.5 - 0.25;
  #endif
  n = clamp(n, 0.0, 1.0);
  if (uDisDir.w > 0.0) { float g = clamp((dot(vDisP, uDisDir.xyz) - uDisR.x) / max(uDisR.y - uDisR.x, 1e-3), 0.0, 1.0); n = mix(n, g, uDisDir.w); }
  return n - (uDis * (1.0 + uDisW) );
}`;
function dissolve(p, engine) {
  const U = sharedFor(engine), style = { burn: 0, digital: 1, frost: 2 }[p.style || 'burn'] ?? 0;
  const edge = p.edgeColor || p.edge_color || [[1, 0.35, 0.05], [0.1, 0.8, 1], [0.4, 0.7, 1]][style];
  const gain = (p.edge ?? 4);
  const dir = p.direction ? vec(p.direction).normalize() : new THREE.Vector3(0, 1, 0);
  const u = { uDis: { value: p.amount ?? 0 }, uDisW: { value: p.edgeWidth ?? 0.08 }, uDisC: { value: col(edge).multiplyScalar(gain) }, uDisS: { value: p.noiseScale ?? 1 },
    uDisDir: { value: new THREE.Vector4(dir.x, dir.y, dir.z, p.direction ? 0.7 : 0) }, uDisR: { value: new THREE.Vector2(...(p.range || [0, 2])) } };
  let m;
  if (p.base?.isMaterial) m = p.base.clone();
  else {
    m = new THREE.MeshStandardMaterial({ color: col(p.color, [0.6, 0.6, 0.6]), map: p.map?.isTexture ? p.map : null, normalMap: p.normalMap?.isTexture ? p.normalMap : null, roughness: p.roughness ?? 0.7, metalness: p.metalness ?? 0 });
    if (p.emissive) m.emissive.copy(col(p.emissive));
  }
  m.side = p.side ?? THREE.DoubleSide;
  const lit = !!m.userData.kit?.setBake; // a kit-lit clone chains whatever replaces its hook
  const prev = lit ? () => {} : m.onBeforeCompile, prevKey = lit ? '' : m.customProgramCacheKey();
  m.onBeforeCompile = function (sh, r) {
    prev.call(this, sh, r);
    Object.assign(sh.uniforms, u, { uEmit: U.uEmit });
    sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\nvarying vec3 vDisP;').replace('#include <project_vertex>', '#include <project_vertex>\nvDisP = (modelMatrix * vec4(transformed, 1.0)).xyz;');
    let f = sh.fragmentShader.replace('#include <common>', `#include <common>\n#define DIS ${style}\nuniform float uEmit;\n${DIS_PARS}`)
      .replace('#include <clipping_planes_fragment>', '#include <clipping_planes_fragment>\nfloat fxD = fxDis(); if (uDis > 0.0 && fxD < 0.0) discard;');
    const glow = 'vec3 fxE = uDis > 0.0 ? uDisC * uEmit * pow(1.0 - clamp(fxD / max(uDisW, 1e-3), 0.0, 1.0), 2.0) : vec3(0.0);';
    if (f.includes('#include <emissivemap_fragment>')) f = f.replace('#include <emissivemap_fragment>', `#include <emissivemap_fragment>\n${glow}\ntotalEmissiveRadiance += fxE;\n${style === 0 ? 'if (uDis > 0.0) diffuseColor.rgb *= mix(0.15, 1.0, clamp(fxD / (uDisW * 2.5), 0.0, 1.0));' : ''}`);
    else f = f.replace('#include <opaque_fragment>', `${glow}\noutgoingLight += fxE;\n#include <opaque_fragment>`);
    sh.fragmentShader = f;
  };
  m.customProgramCacheKey = () => prevKey + '|fxdis' + style;
  const map = { amount: 'uDis', edgeWidth: 'uDisW', noiseScale: 'uDisS' };
  const kit = { set(n, v) { if (map[n]) u[map[n]].value = v; else if (n === 'edgeColor') u.uDisC.value.setRGB(...rgb(v)).multiplyScalar(gain); return kit; }, get: n => u[map[n]]?.value, setLight() { return kit; }, hit() { return kit; } };
  m.userData = { ...m.userData };
  Object.defineProperty(m.userData, 'kit', { value: kit, enumerable: false, configurable: true, writable: true });
  return m;
}

export const FAMILIES = { hologram, shield, dissolve, particle, distort: distortMat };
for (const [k, f] of Object.entries(FAMILIES)) registerMaterial('gl', k, (p, e) => f(p || {}, e));
