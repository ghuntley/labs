// Surfaces of the cast: skin that scatters light, cloth with sheen and weave, wet cloth, hair, and the glow of tuning.
import * as THREE from '../vendor/three.js';
import { TUNE } from './tuning.js';
import { skinMaterial, lashMaterial } from './skin.js';
import { lensMaterial } from './lens.js';
import { strandMaterial, HAIR_LIGHT, hairColor, groomColor } from './strands.js';

// Per surface class, in the order of kit.mats: roughness, sheen, metal, weave repeats per metre, weave strength.
const SURF = {
  wool: [0.88, 0.7, 0, 9, 0.8], tweed: [0.92, 0.6, 0, 7, 1.2], cotton: [0.8, 0.35, 0, 12, 0.6], leather: [0.42, 0.1, 0, 6, 0.8],
  satin: [0.34, 0.9, 0, 10, 0.3], knit: [0.95, 0.7, 0, 8, 1.4], felt: [0.9, 0.8, 0, 10, 0.6], metal: [0.32, 0, 1, 8, 0.3],
  skin: [0.5, 0, 0, 14, 0.35], plain: [0.6, 0.2, 0, 10, 0.4], velvet: [0.85, 1.6, 0, 8, 0.5], fur: [1, 1.4, 0, 5, 1.6],
  gloss: [0.22, 0, 0, 8, 0.1], denim: [0.9, 0.4, 0, 9, 1], straw: [0.75, 0.3, 0, 8, 1.2], glass: [0.08, 0, 0, 8, 0],
};

export const shared = {
  uCRim: { value: new THREE.Color(0.55, 0.62, 0.7).multiplyScalar(TUNE.rim) },
  uCFill: { value: new THREE.Color(0.8, 0.85, 0.9).multiplyScalar(TUNE.fill) },
  uCGlow: { value: new THREE.Color(0.75, 0.85, 1.0) },
  uCClock: { value: 0 },
};

// Per-figure state read by every material of that figure.
export function figureUniforms() {
  return { uCFx: { value: new THREE.Vector4(0, 0, 0, 1) }, uCBrow: { value: new THREE.Vector3() } }; // wet, tune, fade, ghostliness
}

const COMMON = `
uniform vec4 uCFx; uniform vec3 uCRim, uCFill, uCGlow, uCBrow; uniform float uCClock;
varying vec3 vRest; varying vec3 vW;
float cSkin = 0.0, cSheen = 0.0, cHair = 0.0, cAO = 1.0, cEye = 0.0, cGlint = 0.0, cRimK = 1.0; vec3 cEyeC = vec3(1.0); vec3 cTan = vec3(0.0, 1.0, 0.0);
float cHash(vec3 p) { p = fract(p * 0.3183099 + 0.1); p *= 17.0; return fract(p.x * p.y * p.z * (p.x + p.y + p.z)); }
float cNoise(vec3 x) { vec3 i = floor(x), f = fract(x); f = f * f * (3.0 - 2.0 * f);
  return mix(mix(mix(cHash(i), cHash(i + vec3(1, 0, 0)), f.x), mix(cHash(i + vec3(0, 1, 0)), cHash(i + vec3(1, 1, 0)), f.x), f.y),
             mix(mix(cHash(i + vec3(0, 0, 1)), cHash(i + vec3(1, 0, 1)), f.x), mix(cHash(i + vec3(0, 1, 1)), cHash(i + vec3(1, 1, 1)), f.x), f.y), f.z); }
`;

// Our additions to each light that falls on the surface.
const EXTRA = `
void cExtra(const in IncidentLight l, const in vec3 N, const in vec3 V, const in PhysicalMaterial m, inout ReflectedLight o) {
  float nl = dot(N, l.direction);
  if (cSkin > 0.0) {
    // light carried under the skin past the terminator, reddest furthest
    vec3 w = mix(vec3(0.2, 0.2, 0.24), vec3(0.32, 0.2, 0.15), smoothstep(0.5, 0.9, cSkin)) * cSkin;   // the Strangers' skin carries no blood
    vec3 sc = max((vec3(nl) + w) / ((1.0 + w) * (1.0 + w)), 0.0) - max(nl, 0.0);
    o.directDiffuse += l.color * max(sc, 0.0) * m.diffuseColor * RECIPROCAL_PI * 1.1 * cAO;
    float back = pow(saturate(dot(V, -normalize(l.direction + N * 0.4))), 5.0);
    o.directDiffuse += l.color * back * cSkin * cSkin * vec3(0.4, 0.14, 0.09) * m.diffuseColor * RECIPROCAL_PI;
  }
  if (cEye > 0.0) {
    // the cornea holds a small bright image of each lamp
    float h = max(dot(N, normalize(l.direction + V)), 0.0);
    o.directSpecular += min(l.color, vec3(8.0)) * (pow(h, 600.0) * 1.2 + pow(h, 60.0) * 0.03) * cEye;
  }
  if (cSheen > 0.0) {
    float f = pow(1.0 - saturate(dot(N, V)), 3.5);
    o.directDiffuse += l.color * f * cSheen * saturate(nl * 0.6 + 0.4) * (m.diffuseColor * 1.6 + 0.025) * RECIPROCAL_PI;
  }
  if (cHair > 0.0) {
    vec3 H = normalize(l.direction + V);
    vec3 t1 = normalize(cTan + N * 0.1), t2 = normalize(cTan - N * 0.16);
    float a = dot(t1, H), b = dot(t2, H), vis = saturate(nl * 0.8 + 0.2);
    o.directSpecular += l.color * vis * cHair * (pow(sqrt(max(0.0, 1.0 - a * a)), 70.0) * 0.022 * mix(vec3(1.0), saturate(m.diffuseColor * 6.0 + 0.3), 0.5) + pow(sqrt(max(0.0, 1.0 - b * b)), 14.0) * 0.16 * (m.diffuseColor * 1.5 + 0.012));
    o.directDiffuse += l.color * max(saturate((nl + 0.5) / 1.5) - saturate(nl), 0.0) * 0.6 * m.diffuseColor * RECIPROCAL_PI;
  }
}
`;
const ARGS = 'const in IncidentLight l, const in vec3 P, const in vec3 N, const in vec3 V, const in vec3 CN, const in PhysicalMaterial m, inout ReflectedLight o';
const DIRECT = `${EXTRA}
void cDirect(${ARGS}) { RE_Direct_Physical(l, P, N, V, CN, m, o); cExtra(l, N, V, m, o); }
#undef RE_Direct
#define RE_Direct cDirect
`;
// The same, wrapped round the renderer's own light function.
const DIRECT_G = `${EXTRA}
void cDirect(${ARGS}) { gDirect(l, P, N, V, CN, m, o); cExtra(l, N, V, m, o); }
#define gDirect cDirect
`;

const GLOW = `
  if (uCFx.y > 0.001) {
    // tuning: a cold light from within the brow, rippling outward and catching the outline of the head and shoulders
    vec3 q = vW - uCBrow; float d = length(q);
    float sp = sin(d * 30.0 - uCClock * 6.0 + atan(q.x, q.z + 1e-4) * 2.0) * 0.5 + 0.5;
    float near = exp(-d * 16.0), edge = pow(1.0 - saturate(dot(nonPerturbedNormal, V)), 4.0);
    totalEmissiveRadiance += uCGlow * uCFx.y * ${TUNE.tuneGlow.toFixed(2)} * (near * (0.5 + 0.5 * sp) * 0.6 + edge * (0.4 + 0.6 * sp) * (0.15 + 0.85 * exp(-d * 2.2)));
  }`;
// A glint that stays in the eye whatever the lamps do, as bright as the light the eye stands in.
// It rides on the iris, so that it shows from any side. The eye is lit as plain grey so that this light is known even over the pupil, and takes its colour back here.
const GLINT = `
  if (cEye > 0.0) {
    float lit = dot(reflectedLight.directDiffuse + reflectedLight.indirectDiffuse, vec3(0.3, 0.59, 0.11)) * 2.0;
    reflectedLight.directDiffuse *= cEyeC; reflectedLight.indirectDiffuse *= cEyeC; diffuseColor.rgb *= cEyeC;
    reflectedLight.indirectSpecular += vec3(1.0, 0.98, 0.95) * cGlint * min(lit, 2.0) * ${TUNE.eyeGlint.toFixed(2)};
  }`;
const FINISH = `
{${GLINT}
  reflectedLight.indirectDiffuse *= cAO; reflectedLight.indirectSpecular *= cAO * cAO; reflectedLight.directSpecular *= mix(0.4, 1.0, cAO);
  vec3 V = normalize(vViewPosition); float fr = pow(1.0 - saturate(dot(normal, V)), 3.0);
  vec3 got = reflectedLight.directDiffuse + reflectedLight.indirectDiffuse;
  reflectedLight.indirectDiffuse += (uCRim + got * 0.6) * fr * (0.25 + diffuseColor.rgb) * cAO * (cHair > 0.0 ? 0.35 : 1.0) * cRimK;
  reflectedLight.indirectDiffuse += uCFill * diffuseColor.rgb * (0.65 + 0.35 * dot(normal, V)) * cAO;${GLOW}
}
`;
const FINISH_G = `
{${GLINT}
  reflectedLight.directSpecular *= mix(0.4, 1.0, cAO);
  vec3 V = normalize(vViewPosition);${GLOW}
}
`;

// A fading figure turns pale and thin, holding on longest at its edges and letting go from the feet up.
const FADE = `if (uCFx.z > 0.001) {
  float k = uCFx.z, g = smoothstep(0.0, 0.4, k) * uCFx.w;
  float rimF = pow(1.0 - saturate(dot(nonPerturbedNormal, normalize(vViewPosition))), 2.0);
  float lum = dot(outgoingLight, vec3(0.3, 0.59, 0.11));
  float drift = cNoise(vRest * vec3(6.0, 14.0, 6.0) + vec3(0.0, -uCClock * 0.5, 0.0));
  outgoingLight = mix(outgoingLight, mix(outgoingLight, vec3(lum), 0.8) * vec3(0.85, 0.95, 1.1) + uCGlow * (0.03 + 0.22 * rimF) * (0.7 + 0.6 * drift), g * 0.85);
  float feet = mix(1.0, 0.35 + 0.65 * smoothstep(0.0, 1.1, vRest.y), g);
  diffuseColor.a *= (1.0 - k) * mix(1.0, (0.75 + 0.9 * rimF) * (0.85 + 0.3 * drift), g) * feet;
  diffuseColor.a = min(diffuseColor.a, 1.0);
}`;

const VERT_PARS = `varying vec3 vRest; varying vec3 vW;`;
const VERT_MAIN = `vRest = position; vW = (modelMatrix * vec4(transformed, 1.0)).xyz;`;

function patch(src, inc, code, mode = 'after') {
  const tag = `#include <${inc}>`;
  if (!src.includes(tag)) return src;
  return src.replace(tag, mode === 'after' ? `${tag}\n${code}` : mode === 'before' ? `${code}\n${tag}` : code);
}

// A surface with its own answer to each lamp keeps the rim that lamps behind it give.
const own = (light, host) => `${light}
void cDirect(${ARGS}) {
  cLight(l, N, V, m, o);
  ${host ? `if (gRimK > 0.0) { PhysicalMaterial none = m; none.diffuseColor = vec3(0.0); none.specularColor = vec3(0.0); none.specularF90 = 0.0;
    ReflectedLight r = ReflectedLight(vec3(0.0), vec3(0.0), vec3(0.0), vec3(0.0)); gDirect(l, P, N, V, CN, none, r); o.directDiffuse += r.directDiffuse * (1.0 + m.diffuseColor * 4.0); }` : ''}
}
${host ? '#define gDirect cDirect' : '#undef RE_Direct\n#define RE_Direct cDirect'}
`;

// Hands the material to the renderer for its lighting, keeping our own changes.
function extend(R, m, key, U, fn, o = {}) {
  const apply = (s) => {
    Object.assign(s.uniforms, shared, U);
    const host = s.fragmentShader.includes('void gDirect(') && s.fragmentShader.includes('gRimK');
    s.vertexShader = patch(patch(s.vertexShader, 'common', VERT_PARS), 'project_vertex', VERT_MAIN);
    s.fragmentShader = patch(s.fragmentShader, 'common', COMMON);
    s.fragmentShader = patch(s.fragmentShader, 'opaque_fragment', FADE, 'before');
    fn(s);
    if (host) {
      s.fragmentShader = patch(s.fragmentShader, 'transmission_pars_fragment', o.light ? own(o.light, true) : DIRECT_G, 'before');
      s.fragmentShader = patch(s.fragmentShader, 'lights_fragment_begin', `gAO = cAO; gRimK = ${(o.rim ?? 1).toFixed(2)} * mix(0.3, 1.0, cAO) * cRimK; gFill = ${(o.fill ?? 1).toFixed(2)} * cAO;`, 'before');
      s.fragmentShader = patch(s.fragmentShader, 'aomap_fragment', FINISH_G);
    } else if (s.fragmentShader.includes('#include <lights_physical_pars_fragment>')) {
      s.fragmentShader = patch(s.fragmentShader, 'lights_physical_pars_fragment', o.light ? own(o.light, false) : DIRECT);
      s.fragmentShader = patch(s.fragmentShader, 'aomap_fragment', FINISH);
    }
  };
  m.userData.cast = key; m.userData.noBatch = true;
  let out = m;
  if (R.extend) out = R.extend(m, 'cast-' + key, apply, { shadow: false, actor: true, kind: 'none' }) || m;
  else { m.onBeforeCompile = apply; m.customProgramCacheKey = () => 'cast-' + key; }
  return out;
}

// ------------------------------------------------------------------ cloth
export function clothMaterial(R, kit, atlas, weave, U) {
  const lvl = R.q?.level ?? 2;
  if (!atlas) {
    const m = new THREE.MeshLambertMaterial({ vertexColors: true });
    return m;
  }
  const m = new THREE.MeshStandardMaterial({ vertexColors: true, normalMap: atlas.b, roughness: 0.8, metalness: 0 });
  m.normalScale.set(1, -1);
  const A = kit.mats.map((k) => new THREE.Vector4(...(SURF[k] || SURF.plain).slice(0, 4))), B = kit.mats.map((k) => (SURF[k] || SURF.plain)[4]);
  const skinI = kit.mats.indexOf('skin');
  const pom = lvl >= 3 ? 10 : lvl === 2 ? 6 : 0;
  const uni = { ...U, tA: { value: atlas.a }, tWeave: { value: weave }, uSurf: { value: A }, uWeaveK: { value: B } };
  return extend(R, m, `cloth${lvl}`, uni, (s) => {
    s.vertexShader = patch(s.vertexShader, 'common', `attribute vec4 aK; attribute vec2 aM; attribute vec3 aT1; attribute vec3 aT2; attribute vec4 aRect;
      varying vec4 vK; varying vec2 vM; varying vec3 vT1; varying vec3 vT2; varying vec4 vRect;`);
    s.vertexShader = patch(s.vertexShader, 'begin_vertex', `vK = aK; vM = aM; vT1 = aT1; vT2 = aT2; vRect = aRect;`);
    let f = s.fragmentShader;
    f = patch(f, 'common', `uniform sampler2D tA, tWeave; uniform vec4 uSurf[16]; uniform float uWeaveK[16];
      varying vec4 vK; varying vec2 vM; varying vec3 vT1; varying vec3 vT2; varying vec4 vRect;`);
    f = patch(f, 'color_fragment', `#include <color_fragment>
      int ci = int(vK.x * 255.0 + 0.5); vec4 sf = uSurf[ci];
      vec2 cuv = vNormalMapUv; float has = vRect.z;
      vec3 cB = vec3(0.5); vec3 cA = vec3(0.5, 0.0, 0.0);
      float cdist = length(vViewPosition);
      ${pom ? `if (has > 0.0 && cdist < 6.0) {
        // parallax through the baked relief (8 mm across the full range)
        vec3 gN = normalize(vNormal); vec3 V0 = normalize(vViewPosition);
        vec3 q0 = dFdx(-vViewPosition), q1 = dFdy(-vViewPosition); vec2 s0 = dFdx(cuv), s1 = dFdy(cuv);
        vec3 p1 = cross(q1, gN), p0 = cross(gN, q0); vec3 T = p1 * s0.x + p0 * s1.x, Bt = p1 * s0.y + p0 * s1.y;
        float det = dot(q0, p1);
        if (abs(det) > 1e-12) {
          // uv per metre along T and B
          vec3 gU = T / det, gV = Bt / det; float vz = max(dot(V0, gN), 0.25);
          vec2 dir = -vec2(dot(gU, V0), dot(gV, V0)) / vz * 0.006 * (1.0 - smoothstep(3.5, 6.0, cdist));
          vec2 lo = vRect.xy, hi = vRect.xy + vRect.z; float st = 1.0 / ${pom}.0; vec2 cur = cuv - dir * 0.5; float dep = 0.0;
          float h = 1.0 - textureGrad(normalMap, clamp(cur, lo, hi), s0, s1).b; float ph = h;
          for (int i = 0; i < ${pom}; i++) { if (dep >= h) break; ph = h; cur += dir * st; dep += st; h = 1.0 - textureGrad(normalMap, clamp(cur, lo, hi), s0, s1).b; }
          float a1 = h - dep, a0 = ph - dep + st; cuv = clamp(cur - dir * st * clamp(a1 / min(a1 - a0, -1e-4), 0.0, 1.0), lo, hi);
        }
      }` : ''}
      if (has > 0.0) { cA = texture2D(tA, cuv).rgb; cB = texture2D(normalMap, cuv).rgb; }
      vec3 base = mix(mix(diffuseColor.rgb, vT1, cA.g), vT2, cA.b);
      float shade = cA.r * 2.0;
      // fine weave, fading with distance
      vec3 wv = vec3(0.5); float nearK = (1.0 - smoothstep(1.5, 6.0, cdist)) * uWeaveK[ci];
      ${lvl >= 1 ? `if (nearK > 0.01) { vec2 cell = vec2(float(ci % 4), float(ci / 4)); vec2 w = vM * sf.w;
        wv = textureGrad(tWeave, (cell + 0.02 + fract(w) * 0.96) * 0.25, dFdx(w) * 0.24, dFdy(w) * 0.24).rgb; }` : ''}
      float isSkin = ci == ${skinI} ? 1.0 : 0.0;
      diffuseColor.rgb = base * pow(shade, 1.6) * (1.0 + (wv.b - 0.5) * 1.2 * nearK) * mix(0.55, 1.0, vK.y);
      cAO = clamp(vK.y * mix(0.5, 1.0, smoothstep(0.3, 1.0, shade)), 0.0, 1.0);
      cSkin = isSkin; cSheen = sf.y;
      // rain soaks in from the shoulders down, in runs
      float wet = uCFx.x;
      if (wet > 0.001) { float run = cNoise(vRest * vec3(18.0, 3.0, 18.0)); wet = saturate(wet * 1.5 - 0.5 * run + 0.25 * (vRest.y - 1.0)); }
      diffuseColor.rgb *= 1.0 - wet * mix(0.45, 0.12, max(isSkin, sf.z)) * (1.0 - 0.6 * step(sf.x, 0.5));
      cSheen *= 1.0 - 0.7 * wet;`, 'replace');
    f = patch(f, 'roughnessmap_fragment', `float roughnessFactor = sf.x + (wv.b - 0.5) * 0.25 * nearK + (0.5 - cB.b) * 0.15;
      roughnessFactor = clamp(mix(roughnessFactor, mix(0.4, 0.36, isSkin), wet * 0.8), 0.05, 1.0);`, 'replace');
    f = patch(f, 'metalnessmap_fragment', `float metalnessFactor = sf.z;`, 'replace');
    f = patch(f, 'normal_fragment_maps', `{ vec3 mapN; mapN.xy = ((cB.xy * 2.0 - 1.0) * 1.3 + (wv.xy * 2.0 - 1.0) * nearK) * normalScale;
      mapN.z = sqrt(max(0.05, 1.0 - dot(mapN.xy, mapN.xy))); normal = normalize(tbn * mapN); }`, 'replace');
    f = patch(f, 'lights_physical_fragment', `material.specularF90 = mix(1.0, 0.45, saturate(cSheen)); if (isSkin > 0.5) material.specularColor = vec3(0.028);`);
    s.fragmentShader = f;
  });
}

// ------------------------------------------------------------------ head
// A sun's shadow map spread over a street is too coarse for a face and mottles it. Look up the shadow a head's breadth
// nearer the sun: buildings still shade the face, its own features no longer do.
const LIFT = `
      #if defined( USE_SHADOWMAP ) && NUM_DIR_LIGHT_SHADOWS > 0
      #pragma unroll_loop_start
      for ( int i = 0; i < NUM_DIR_LIGHT_SHADOWS; i ++ ) {
        { mat4 cM = directionalShadowMatrix[ i ];
        float cTexel = 1.0 / max(length(vec3(cM[0][0], cM[1][0], cM[2][0])) * directionalLightShadows[ i ].shadowMapSize.x, 1e-3);
        vDirectionalShadowCoord[ i ].z -= min(cTexel * 6.0, ${TUNE.sunShadowLiftM.toFixed(2)}) * smoothstep(0.008, 0.02, cTexel) * length(vec3(cM[0][2], cM[1][2], cM[2][2])); }
      }
      #pragma unroll_loop_end
      #endif`;

export function headMaterial(R, face, weave, U, o = {}) {
  const lvl = R.q?.level ?? 2;
  if (!face.map) return new THREE.MeshLambertMaterial({ color: new THREE.Color('#' + face.meta.skin) });
  if (face.parts) return skinMaterial(R, face, U, o, { extend, patch, lift: LIFT });
  const m = new THREE.MeshStandardMaterial({ map: face.map, normalMap: face.nrm, roughness: 0.5, metalness: 0 });
  m.normalScale.set(1, -1);
  const L = face.head.lash;
  const uni = { ...U, tWeave: { value: weave }, uLash: { value: new THREE.Vector4(L[0], L[1], L[2], L[3]) }, uSkinK: { value: o.alien ? 0.45 : 1 }, uLashK: { value: o.alien ? 0.3 : { f: 0.85, k: 0.55 }[face.meta.fr] ?? 0.4 } };
  return extend(R, m, `head${lvl}`, uni, (s) => {
    s.vertexShader = patch(s.vertexShader, 'common', `attribute float aKind; varying float vKind;`);
    s.vertexShader = patch(s.vertexShader, 'begin_vertex', `vKind = aKind;`);
    s.vertexShader = patch(s.vertexShader, 'shadowmap_vertex', LIFT);
    let f = s.fragmentShader;
    const lit = f.includes('#include <aomap_fragment>') && ((f.includes('void gDirect(') && f.includes('gRimK')) || f.includes('#include <lights_physical_pars_fragment>'));
    f = patch(f, 'common', `uniform sampler2D tWeave; uniform vec4 uLash; uniform float uSkinK; uniform float uLashK; varying float vKind;`);
    f = patch(f, 'map_fragment', `
      float kind = floor(vKind + 0.5);
      vec2 l = (vMapUv - uLash.xy - 0.004) / (uLash.zw - 0.008); float ls = l.x * 64.0 - l.y * 3.0, lfar = smoothstep(0.5, 1.2, fwidth(ls));
      if (kind == 4.0) {
        // a solid line at the root breaking into fine strands; from afar only the line is kept
        float n = fract(sin(floor(ls) * 12.9898) * 43758.5453), x = abs(fract(ls) - 0.5) * 2.0;
        float len = uLashK * smoothstep(0.05, 0.4, l.x) * smoothstep(1.0, 0.9, l.x), far = lfar;
        float y = l.y / max(len, 0.01);
        if (y > mix(0.6 + 0.4 * n, 0.45, far) || (far < 0.5 && x > 1.3 - y * 1.2)) discard;
        diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.06, 0.035, 0.025), 1.0 - uLashK);
      }
      vec3 cB = texture2D(normalMap, vNormalMapUv).xyz;
      cSkin = kind == 0.0 ? uSkinK : 0.0;
      float cdist = length(vViewPosition); float nearK = (1.0 - smoothstep(0.6, 2.5, cdist)) * step(kind, 0.5);
      vec3 pv = vec3(0.5);
      ${lvl >= 2 ? `if (nearK > 0.01) { vec2 w = vMapUv * 22.0; pv = textureGrad(tWeave, (vec2(0.0, 2.0) + 0.02 + fract(w) * 0.96) * 0.25, dFdx(w) * 0.24, dFdy(w) * 0.24).rgb; }` : ''}
      if (kind == 2.0) { cAO = 0.25; diffuseColor.rgb *= 0.5; cRimK = 0.0; }
      if (kind == 3.0) { cAO = 0.5; diffuseColor.rgb *= 0.8; cRimK = 0.0; }
      if (kind == 1.0) { cAO = 0.85; cEye = 1.0; cGlint = smoothstep(0.0038, 0.0022, length(vMapUv - vec2(0.6665, 0.898))) * smoothstep(0.2, 0.5, dot(normalize(vNormal), normalize(vViewPosition))); cRimK = 0.2; ${lit ? 'cEyeC = diffuseColor.rgb * 2.0; diffuseColor.rgb = vec3(0.5);' : ''} }
      if (kind == 4.0) cRimK = 0.0;
      float wet = uCFx.x * step(kind, 0.5);
      if (wet > 0.001) { float bead = smoothstep(0.62, 0.8, cNoise(vRest * vec3(160.0, 60.0, 160.0))); wet *= 0.6 + 0.4 * bead; diffuseColor.rgb *= 1.0 - 0.1 * wet; }`);
    f = patch(f, 'roughnessmap_fragment', `float roughnessFactor = clamp(mix(cB.b + (pv.b - 0.5) * 0.8 * nearK, 0.22, wet * 0.8), 0.06, 1.0);`, 'replace');
    f = patch(f, 'normal_fragment_maps', `{ vec3 mapN; mapN.xy = ((cB.xy * 2.0 - 1.0) + (pv.xy * 2.0 - 1.0) * 0.2 * nearK) * normalScale;
      mapN.z = sqrt(max(0.05, 1.0 - dot(mapN.xy, mapN.xy))); normal = normalize(tbn * mapN); }`, 'replace');
    f = patch(f, 'lights_physical_fragment', `if (kind == 0.0) material.specularColor = vec3(0.03); if (kind == 1.0) { material.specularColor = vec3(0.05); }`);
    s.fragmentShader = f;
  });
}

export const glassMaterial = (R, U) => lensMaterial(R, U, { extend, patch });
export const lashesMaterial = (R, face, U, o) => lashMaterial(R, face, U, o, { extend, patch });

// ------------------------------------------------------------------ hair
// soft: the blended fringe drawn after the solid core, which softens edges and stray strands.
export const strandsMaterial = (R, color, U, G) => strandMaterial(R, color, U, G, { extend, patch });

// Cards cut from groomed strands.
function groomMaterial(R, tex, color, U, soft, core, G) {
  const lvl = R.q?.level ?? 2, cut = soft || core ? 0.55 : 0.4;
  const m = new THREE.MeshStandardMaterial({ map: tex, color: groomColor(color, G), roughness: 0.55, metalness: 0, side: THREE.DoubleSide, alphaTest: soft ? 0.02 : cut });
  if (soft) Object.assign(m, { transparent: true, depthWrite: false, forceSinglePass: true });
  else m.alphaToCoverage = !core && (R.q?.msaa || 0) > 0;
  m.shadowSide = THREE.DoubleSide;
  const alpha = soft ? `if (ha >= ${cut}) discard; diffuseColor.a = ha / ${cut};`
    : m.alphaToCoverage ? `diffuseColor.a = clamp((ha - ${cut}) / max(fwidth(ha), 1e-3) + 0.5, 0.0, 1.0);` : `diffuseColor.a = ha;`;
  const uni = { ...U, uGroom: { value: new THREE.Vector2(G.gloss ?? 1, 1) } };
  const out = extend(R, m, `groom${lvl}${soft ? 's' : core ? 'c' : ''}`, uni, (s) => {
    s.vertexShader = patch(s.vertexShader, 'common', `attribute float aAO; attribute float aOp; attribute vec3 aTan; varying float vAO; varying float vOp; varying vec3 vTan;`);
    s.vertexShader = patch(s.vertexShader, 'skinnormal_vertex', `vAO = aAO; vOp = aOp; vTan = normalize(normalMatrix * normalize((skinMatrix * vec4(aTan, 0.0)).xyz));`);
    let f = s.fragmentShader;
    f = patch(f, 'common', `uniform vec2 uGroom; varying float vAO; varying float vOp; varying vec3 vTan;`);
    f = patch(f, 'map_fragment', `vec4 tx = texture2D(map, vMapUv);
      float card = step(0.6667, vMapUv.y);
      float lodB = 1.0 + 0.2 * card * max(0.0, log2(max(length(fwidth(vMapUv)) * 1024.0, 1.0)));
      float ha = min(tx.a * lodB, 1.0) * vOp;
      diffuseColor = vec4(diffuse * pow(tx.r * 2.0, 1.2) * (0.9 + 0.2 * tx.g) * mix(0.6, 1.1, vAO) * uGroom.y * (1.0 - 0.3 * uCFx.x), tx.a);
      ${alpha}
      cAO = mix(0.3, 1.0, vAO); cHair = 1.0; cTan = normalize(vTan);`, 'replace');
    f = patch(f, 'normal_fragment_begin', `float faceDirection = 1.0; vec3 normal = normalize(vNormal); vec3 nonPerturbedNormal = normal;`, 'replace');
    f = patch(f, 'lights_physical_fragment', `material.specularColor = vec3(0.01); material.specularF90 = 0.15; hShift = (tx.g - 0.5) * 0.14; hOcc = mix(0.35, 1.0, vAO); hGloss = (0.7 + 0.6 * tx.b) * (1.0 + uCFx.x) * uGroom.x * uGroom.y * 0.8;`);
    s.fragmentShader = f;
  }, { light: HAIR_LIGHT, rim: 0.3 });
  out.userData.groom = uni.uGroom.value; return out;
}

export function hairMaterial(R, tex, color, U, soft = false, core = false, groomed = false) {
  const lvl = R.q?.level ?? 2;
  if (!tex) return new THREE.MeshLambertMaterial({ color, side: THREE.DoubleSide });
  if (groomed) return groomMaterial(R, tex, color, U, soft, core, groomed);
  const cut = soft || core ? 0.6 : 0.4;
  // the darkest hair still shows its form, and the fairest is not chalk
  color = hairColor(color);
  const m = new THREE.MeshStandardMaterial({ map: tex, color, roughness: 0.55, metalness: 0, side: THREE.DoubleSide, alphaTest: soft ? 0.02 : cut });
  if (soft) Object.assign(m, { transparent: true, depthWrite: false, forceSinglePass: true });
  else m.alphaToCoverage = !core && (R.q?.msaa || 0) > 0;
  m.shadowSide = THREE.DoubleSide;
  const alpha = soft ? `if (ha >= ${cut}) discard; diffuseColor.a = ha / ${cut};`
    : m.alphaToCoverage ? `diffuseColor.a = clamp((ha - ${cut}) / max(fwidth(ha), 1e-3) + 0.5, 0.0, 1.0);` : `diffuseColor.a = ha;`;
  return extend(R, m, `hair${lvl}${soft ? 's' : core ? 'c' : ''}`, U, (s) => {
    s.vertexShader = patch(s.vertexShader, 'common', `attribute float aAO; attribute float aOp; attribute vec3 aTan; varying float vAO; varying float vOp; varying vec3 vTan;`);
    s.vertexShader = patch(s.vertexShader, 'skinnormal_vertex', `vAO = aAO; vOp = aOp; vTan = normalize(normalMatrix * normalize((skinMatrix * vec4(aTan, 0.0)).xyz));`);
    let f = s.fragmentShader;
    f = patch(f, 'common', `varying float vAO; varying float vOp; varying vec3 vTan;`);
    f = patch(f, 'map_fragment', `vec4 tx = texture2D(map, vMapUv);
      float lodB = 1.0 + 0.25 * max(0.0, log2(max(length(fwidth(vMapUv)) * 1024.0, 1.0)));
      // thin edges break up along the strands
      float ha = min(tx.a * lodB, 1.0) * clamp(vOp + (tx.b - 0.5 + (tx.g - 0.5) * 0.4) * 1.2 * vOp * (1.0 - vOp) * 2.0, 0.0, 1.0);
      diffuseColor = vec4(diffuse * pow(tx.r * 2.0, 1.25) * (0.85 + 0.3 * tx.g) * mix(0.5, 1.0, vAO), tx.a);
      ${alpha}
      cAO = mix(0.3, 1.0, vAO); cHair = max(0.01, vAO * (0.7 + 0.5 * uCFx.x) * (0.6 + 0.8 * tx.b)); cTan = normalize(vTan + (tx.g - 0.5) * 0.25);
      diffuseColor.rgb *= 1.0 - 0.3 * uCFx.x;`, 'replace');
    f = patch(f, 'normal_fragment_begin', `float faceDirection = 1.0; vec3 normal = normalize(vNormal); vec3 nonPerturbedNormal = normal;`, 'replace');
    f = patch(f, 'roughnessmap_fragment', `float roughnessFactor = mix(0.65, 0.45, uCFx.x);`, 'replace');
    f = patch(f, 'lights_physical_fragment', `material.specularColor = vec3(0.012); material.specularF90 = 0.25;`);
    s.fragmentShader = f;
  }, { rim: 0.3 });
}
