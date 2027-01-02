// Lighting shared by every physically based surface, layered over three's BRDF:
// light bounced off the ground and walls, rim light, light scattered beneath the
// surface, per-pixel occlusion and self-shadowing. The lowest tier swaps in a leaner
// energy-conserving BRDF lit by harmonics of the same HDRI.
import * as THREE from './three.js';
import { T, FEEL } from '../../core/tuning.js';

const C = THREE.ShaderChunk;
// Lamps have a size: soften the inverse-square peak so nearby ceilings and walls do not burn out.
C.lights_pars_begin = C.lights_pars_begin.replace('float distanceFalloff = 1.0 / max( pow( lightDistance, decayExponent ), 0.01 );',
  'float distanceFalloff = 1.0 / max( pow( lightDistance, decayExponent ) + 0.9, 0.01 );');
export const LU = {
  uBounce: { value: new THREE.Color(0, 0, 0) },   // irradiance arriving from below
  uBounceDir: { value: new THREE.Vector3(0, -1, 0) },
  uRimCol: { value: new THREE.Color(0, 0, 0) },
  uSH: { value: Array.from({ length: 9 }, () => new THREE.Vector3()) },
  uEnvK: { value: 1 },
  // the baked light field (light/field.js): mean light, then its direction, stacked in one volume
  tField: { value: null }, uFieldLo: { value: new THREE.Vector3() }, uFieldInv: { value: new THREE.Vector3(1, 1, 1) }, uFieldN: { value: new THREE.Vector3(1, 1, 1) },
  uFieldS: { value: new THREE.Vector2(0.5, 0) }, uKeySlot: { value: new THREE.Vector2(-1, 0) }, uLampX: { value: Array.from({ length: 8 }, () => new THREE.Vector2(-1, 0)) }, // per live lamp: visibility slot, downward spread
  // uKeySlot: the live lamp borrowing the spot shadow map, and how strongly
  uProbeC: { value: new THREE.Vector4() }, uProbeLo: { value: new THREE.Vector3() }, uProbeHi: { value: new THREE.Vector3() }, // reflection probe and the box it is corrected against
  uFieldK: { value: new THREE.Vector4() }, // x on, y offset along the normal, z 1 / authored ambient, w indoors
};
{
  const t = new THREE.Data3DTexture(new Uint16Array(8), 1, 1, 2); t.type = THREE.HalfFloatType; t.needsUpdate = true;
  LU.tField.value = LU.tField.none = t;
}
const FIELD_PARS = `
uniform highp sampler3D tField; uniform vec3 uFieldLo, uFieldInv, uFieldN; uniform vec4 uFieldK; uniform vec2 uFieldS, uKeySlot; uniform vec2 uLampX[8];
uniform vec4 uProbeC; uniform vec3 uProbeLo, uProbeHi; vec3 lxWP = vec3(0.0);
vec3 lxF0 = vec3(0.0), lxFD = vec3(0.0); float lxFK = 0.0; vec4 lxV0 = vec4(1.0), lxV1 = vec4(1.0);
void lxField(vec3 P, vec3 N) {
  if (uFieldK.x <= 0.0) return;
  vec3 wp = (vec4(P, 1.0) - viewMatrix[3]).xyz * mat3(viewMatrix), wn = N * mat3(viewMatrix);
  lxWP = wp;
  vec3 q = (wp + wn * uFieldK.y - uFieldLo) * uFieldInv;
  vec3 e = min(q, 1.0 - q);
  lxFK = uFieldK.w > 0.5 ? 1.0 : saturate(min(min(e.x, e.z), e.y + 0.1) * 8.0);
  q = clamp(q, 0.5 / uFieldN, 1.0 - 0.5 / uFieldN); q.z *= uFieldS.x; vec3 dz = vec3(0.0, 0.0, uFieldS.x);
  lxF0 = texture(tField, q).rgb; lxFD = texture(tField, q + dz).xyz;
  if (uFieldS.y > 0.5) { lxV0 = texture(tField, q + dz * 2.0); lxV1 = texture(tField, q + dz * 3.0); }
}
#if defined( USE_ENVMAP ) && defined( ENVMAP_TYPE_PMREM )
vec3 lxProbe(vec3 V, vec3 N, float rough) {
  vec3 r = normalize(mix(reflect(-V, N), N, pow4(rough))) * mat3(viewMatrix);
  vec3 p = clamp(lxWP, uProbeLo + 0.05, uProbeHi - 0.05), s = mix(vec3(-1.0), vec3(1.0), step(0.0, r)) * max(abs(r), vec3(1e-4));
  vec3 t = max((uProbeHi - p) / s, (uProbeLo - p) / s);
  vec3 c = normalize(mix(p + r * min(min(t.x, t.y), t.z) - uProbeC.xyz, r * 4.0, rough * rough));
  return min(textureLod(envMap, c, roughnessToMip(rough)).rgb, vec3(24.0)) * envMapIntensity;
}
#endif
vec3 lxIrr(vec3 n) { return lxF0 * max(1.0 + dot(lxFD, n), 0.0); }
float lxLamp(int i, vec3 L) {
  vec2 x = uLampX[i]; float k = 1.0;
  if (x.y > 0.0) { float up = (L * mat3(viewMatrix)).y; k = mix(1.0, 0.25 + 1.05 * pow(saturate((up + 0.35) / 1.1), 1.5), x.y); }
  if (x.x >= 0.0) { int s = int(x.x + 0.5); vec4 v = s < 4 ? lxV0 : lxV1; s = s - (s / 4) * 4; k *= mix(1.0, s == 0 ? v.x : s == 1 ? v.y : s == 2 ? v.z : v.w, ${T.lampShadowK.toFixed(3)}); }
  return k;
}
`;

const pars = (o = {}) => `${o.pars || ''}
${o.lean || o.noField ? '' : FIELD_PARS}
uniform vec3 uBounce, uBounceDir, uRimCol;
float lxSun = 1.0, lxAO = 1.0, lxRim = 0.0, lxThin = 0.0, lxSunVis = 1.0;
vec3 lxSss = vec3(0.0);
#ifdef LX_LEAN
uniform vec3 uSH[9]; uniform float uEnvK;
vec3 lxSH(vec3 n) { return max(uSH[0] + uSH[1] * n.y + uSH[2] * n.z + uSH[3] * n.x, 0.0) * uEnvK; }
#endif
void lxDirect(const in IncidentLight l${o.cap ? '0' : ''}, const in vec3 P, const in vec3 N, const in vec3 V, const in vec3 Nc, const in PhysicalMaterial m, inout ReflectedLight o) {
  float nl = dot(N, l${o.cap ? '0' : ''}.direction);
${o.cap ? `IncidentLight l = l0; { float e = max(l.color.r, max(l.color.g, l.color.b)), k = ${o.cap}; if (e > k) l.color *= (k + (e - k) / (1.0 + (e - k) / k)) / e; }` : ''}
#ifdef LX_LEAN
  float d = saturate(nl);
  if (d > 0.0) {
    vec3 irr = l.color * d; o.directDiffuse += irr * m.diffuseContribution * RECIPROCAL_PI;
    vec3 h = normalize(l.direction + V); float a = m.roughness * m.roughness, a2 = a * a, nh = saturate(dot(N, h));
    float q = nh * nh * (a2 - 1.0) + 1.0;
    o.directSpecular += irr * m.specularColorBlended * min(a2 / (PI * q * q) * 0.35, 20.0);
  }
#else
  RE_Direct_Physical(l, P, N, V, Nc, m, o);
#endif
${o.direct || ''}
#if defined(LX_SSS) && defined(LX_LEAN)
  o.directDiffuse += l.color * max(saturate((nl + lxSss) / ((1.0 + lxSss) * (1.0 + lxSss))) - d, 0.0) * m.diffuseContribution * RECIPROCAL_PI;
  o.directDiffuse += l.color * (saturate(-nl) * 0.3 + saturate(dot(V, -l.direction)) * saturate(0.5 - nl) * 0.3) * lxThin * m.diffuseContribution * (0.4 + m.diffuseContribution) * RECIPROCAL_PI;
#elif defined(LX_SSS)
  // wrapped diffuse: longer wavelengths travel further under the surface
  vec3 w = lxSss;
  vec3 wrap = max(saturate((nl + w) / (1.0 + w)) / (1.0 + w * 0.6) - saturate(nl), 0.0);
  o.directDiffuse += l.color * wrap * m.diffuseContribution * RECIPROCAL_PI;
  if (lxThin > 0.0) {
    float back = pow(saturate(dot(V, -normalize(l.direction + N * 0.4))), 4.0) * 0.8 * saturate(0.5 - nl) + saturate(-nl) * 0.3;
    o.directDiffuse += l.color * back * lxThin * m.diffuseContribution * (0.4 + m.diffuseContribution) * RECIPROCAL_PI;
  }
#endif
#if defined(LX_RIM) && !defined(LX_LEAN)
  float fr = 1.0 - saturate(dot(N, V)); fr *= fr; fr *= fr;
  o.directSpecular += l.color * fr * lxRim * saturate(nl * 1.5 + 0.1) * saturate(0.5 - dot(V, l.direction)) * (0.15 + m.diffuseContribution) * 0.3;
#endif
}
#undef RE_Direct
#define RE_Direct lxDirect
`;

const RE = 'RE_Direct( directLight, geometryPosition, geometryNormal, geometryViewDir, geometryClearcoatNormal, material, reflectedLight );';
function begin() {
  let s = C.lights_fragment_begin;
  s = s.replace('getPointLightInfo( pointLight, geometryPosition, directLight );', 'getPointLightInfo( pointLight, geometryPosition, directLight );\nif (directLight.visible) {');
  s = s.replace(RE, RE + '\n}');
  for (const [kind, l] of [['Sun', 'sunLight'], ['Directional', 'directionalLight']]) {
    const i = s.indexOf(`get${kind}LightInfo( ${l}, directLight );`), j = s.indexOf(RE, i);
    s = s.slice(0, j) + `lxSunVis = saturate(dot(directLight.color, vec3(0.33)) / max(dot(${l}.color, vec3(0.33)), 1e-4)); directLight.color *= lxSun;\n` + s.slice(j);
  }
  return s;
}
const BEGIN = begin();
// The one spot light lends its shadow map to a point light and adds nothing itself.
const KEY_SHADOW = `#if defined( USE_SHADOWMAP ) && NUM_SPOT_LIGHT_SHADOWS > 0 && defined( SHADOWMAP_TYPE_PCF )
float lxKey = 1.0;
if (uKeySlot.y > 0.0) { SpotLightShadow ks = spotLightShadows[0]; vec4 kc = vSpotLightCoord[0];
  if (kc.w > 0.0) { vec2 ke = abs(kc.xy / kc.w - 0.5) * 2.0; lxKey = mix(1.0, getShadow(spotShadowMap[0], ks.shadowMapSize, 1.0, ks.shadowBias, ks.shadowRadius, kc), uKeySlot.y * (1.0 - smoothstep(0.75, 1.0, max(ke.x, ke.y)))); } }
#else
float lxKey = 1.0;
#endif
`;
const BEGIN_F = KEY_SHADOW + BEGIN.replace('if (directLight.visible) {', 'if (directLight.visible) { directLight.color *= lxLamp(UNROLLED_LOOP_INDEX, directLight.direction) * (abs(uKeySlot.x - float(UNROLLED_LOOP_INDEX)) < 0.5 ? lxKey : 1.0);')
  .replace('getSpotLightInfo( spotLight, geometryPosition, directLight );', 'getSpotLightInfo( spotLight, geometryPosition, directLight ); directLight.color = vec3(0.0); if (false) {')
  .replace(/(getSpotLightInfo[\s\S]*?RE_Direct\( directLight, geometryPosition, geometryNormal, geometryViewDir, geometryClearcoatNormal, material, reflectedLight \);)/, '$1 }');

const LEAN_MAPS = `{
  vec3 wn = transformDirectionByInverseViewMatrix(geometryNormal, viewMatrix);
  vec3 irr = lxSH(wn) + irradiance * RECIPROCAL_PI;
  float f = 1.0 - saturate(dot(geometryNormal, geometryViewDir)); f *= f; f *= f * (1.0 - material.roughness);
  vec3 F = material.specularColorBlended + (1.0 - material.specularColorBlended) * f;
  vec3 rv = normalize(mix(reflect(-transformDirectionByInverseViewMatrix(geometryViewDir, viewMatrix), wn), wn, material.roughness));
  reflectedLight.indirectDiffuse += irr * material.diffuseContribution * (1.0 - F);
  reflectedLight.indirectSpecular += (lxSH(rv) + irradiance * RECIPROCAL_PI) * F;
}`;

// o: { sss, rim, lean, pre, matte } pre runs before lighting with geometry* available;
// matte is a GLSL expression damping the sheen of fibrous ground. pars, direct, mat and maps
// add GLSL of the caller's own to the declarations, each direct light, the material and the ambient light.
export function light(sh, o = {}) {
  const defs = (o.sss && FEEL.sss ? '#define LX_SSS\n' : '') + (o.rim && FEEL.rim ? '#define LX_RIM\n' : '') + (o.lean ? '#define LX_LEAN\n' : '');
  Object.assign(sh.uniforms, LU);
  const F = !o.lean && !o.noField;
  sh.fragmentShader = defs + sh.fragmentShader
    .replace('#include <lights_physical_pars_fragment>', '#include <lights_physical_pars_fragment>\n' + pars(o))
    .replace('#include <lights_fragment_begin>', (o.pre || '') + (F ? '\nlxField(-vViewPosition, nonPerturbedNormal);' : '') + '\n' + (F ? BEGIN_F : BEGIN))
    .replace('#include <lights_fragment_maps>', (o.lean ? '' : '#include <lights_fragment_maps>\n') + (FEEL.bounce ? `{
      vec3 wn = transformDirectionByInverseViewMatrix(geometryNormal, viewMatrix);
      irradiance += uBounce * saturate(dot(wn, uBounceDir) * 0.6 + 0.4);
    }` : '') + (F ? `if (lxFK > 0.0) {
      vec3 wn = transformDirectionByInverseViewMatrix(geometryNormal, viewMatrix);
      irradiance = mix(irradiance, lxIrr(wn) * PI, lxFK);
      // reflections follow the light that actually reaches here
      vec3 rv = transformDirectionByInverseViewMatrix(reflect(-geometryViewDir, geometryNormal), viewMatrix), ri = lxIrr(rv);
      float rel = dot(ri, vec3(0.2126, 0.7152, 0.0722)) * uFieldK.z;
      vec3 rs = radiance * clamp(rel, uFieldK.w > 0.5 ? 0.25 : 0.3, uFieldK.w > 0.5 ? 1.8 : 1.15);
      rs = mix(rs, ri, uFieldK.w * smoothstep(0.3, 0.9, material.roughness) * 0.7);
      #if defined( USE_ENVMAP ) && defined( ENVMAP_TYPE_PMREM )
      if (uProbeC.w > 0.5) rs = mix(lxProbe(geometryViewDir, geometryNormal, material.roughness) * mix(1.0, clamp(rel, 0.5, 1.6), 0.5) * (1.0 + 0.8 * metalnessFactor), ri, smoothstep(0.5, 1.0, material.roughness) * 0.6);
      #endif
      radiance = mix(radiance, rs, lxFK);
    }` : '') + (o.maps || '') + (o.lean ? LEAN_MAPS : ''))
    .replace('#include <lights_fragment_end>', o.lean ? '' : '#include <lights_fragment_end>')
    .replace('#include <lights_physical_fragment>', '#include <lights_physical_fragment>\n' + (o.mat || '') + (o.matte ? `{ float mk = ${o.matte}; material.specularColorBlended *= mix(1.0, 0.5, mk); material.specularColor *= mix(1.0, 0.5, mk); material.specularF90 = mix(1.0, 0.25, mk); }` : ''))
    .replace('#include <aomap_fragment>', o.lean ? `lxAO = saturate(lxAO); reflectedLight.indirectDiffuse *= lxAO; reflectedLight.indirectSpecular *= lxAO;
      #ifdef LX_RIM
      { float fr = 1.0 - saturate(dot(geometryNormal, geometryViewDir)); fr *= fr; fr *= fr; reflectedLight.indirectSpecular += uRimCol * fr * lxRim * (0.15 + material.diffuseContribution); }
      #endif` : `{
      float nv = saturate(dot(geometryNormal, geometryViewDir)); lxAO = saturate(lxAO);
      // multi-bounce occlusion keeps creases from going grey
      vec3 al = saturate(material.diffuseContribution), a = 2.0404 * al - 0.3324, b = -4.7951 * al + 0.6417, c = 2.7552 * al + 0.6903;
      reflectedLight.indirectDiffuse *= max(vec3(lxAO), ((lxAO * a + b) * lxAO + c) * lxAO);
      reflectedLight.indirectSpecular *= saturate(pow(max(nv + lxAO, 1e-4), exp2(-16.0 * material.roughness - 1.0)) - 1.0 + lxAO);
      #ifdef LX_RIM
      float fr = 1.0 - nv; fr *= fr; fr *= fr;
      float up = saturate(transformDirectionByInverseViewMatrix(geometryNormal, viewMatrix).y * 0.5 + 0.7);
      reflectedLight.indirectSpecular += uRimCol * fr * lxRim * up * lxAO * (0.15 + material.diffuseContribution);
      #endif
    }`);
}

// Nine harmonics of an equirectangular HDRI (row 0 at the top), as cosine-convolved radiance.
export function harmonics(rgb, w, h) {
  const sh = Array.from({ length: 9 }, () => [0, 0, 0]); let tot = 0;
  const step = Math.max(1, w >> 6);
  for (let y = 0; y < h; y += step) {
    const el = (0.5 - (y + 0.5) / h) * Math.PI, ce = Math.cos(el), dy = Math.sin(el);
    for (let x = 0; x < w; x += step) {
      const az = ((x + 0.5) / w - 0.5) * Math.PI * 2, dx = ce * Math.cos(az), dz = ce * Math.sin(az), i = (y * w + x) * 3;
      const B = [1, dy, dz, dx, dx * dy, dy * dz, 3 * dz * dz - 1, dx * dz, dx * dx - dy * dy];
      for (let k = 0; k < 9; k++) for (let c = 0; c < 3; c++) sh[k][c] += rgb[i + c] * B[k] * ce;
      tot += ce;
    }
  }
  // projection norm * cosine lobe / pi
  const K = [1, 3 * 2 / 3, 3 * 2 / 3, 3 * 2 / 3, 15 / 4, 15 / 4, 5 / 16, 15 / 4, 15 / 16];
  return sh.map((v, k) => v.map(c => c / tot * K[k]));
}

export const rimK = k => (FEEL.rim ? k * T.rimK : 0);
export const sssK = k => (FEEL.sss ? k * T.sssK : 0);
export const glf = v => (Number.isInteger(v) ? v.toFixed(1) : (+v).toFixed(4));
