// Lighting shared by every lit material in the scene, whoever made it.
// Each built-in material is linked the first time it is drawn: the owner's own onBeforeCompile runs first,
// then the shared light, bounce, rim and fog code is added around whatever chunks remain.
import * as THREE from '../../vendor/three.js';

const U = v => ({ value: v });
const v3 = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z);
const v4 = (x = 0, y = 0, z = 0, w = 0) => new THREE.Vector4(x, y, z, w);
const blank3 = (() => { const t = new THREE.Data3DTexture(new Uint8Array([0, 0, 0, 255, 128, 128, 128, 255]), 1, 2, 1); t.needsUpdate = true; return t; })();
const blank2 = (() => { const t = new THREE.DataTexture(new Uint8Array([128, 128, 128, 255]), 1, 1); t.needsUpdate = true; return t; })();

export const MAX_LIGHTS = 20;
const arr4 = n => Array.from({ length: n }, () => v4());

export const G = {
  hgTime: U(0),
  hgSunDir: U(v3(0, 1, 0)),          // world, toward the sun
  hgSunCol: U(v3()),
  hgEnvK: U(v3(1, 1, 1)),            // scales env irradiance to the wanted ambient
  hgSpecK: U(v3(1, 1, 1)),           // scales env reflections
  hgFill: U(v3()),                   // flat extra irradiance
  hgBounce: U(v3()),                 // irradiance thrown up off the ground
  hgSkyK: U(v4(0, 0, 0, 0)),         // x: indoor, y: wetness, z: global wear, w: ground height
  hgRim: U(v4(0, 0, 0, 3)),          // rim colour, exponent
  hgRimDir: U(v3(0, 0.5, -1)),       // view space
  hgRim2: U(v3(0, 1, 0)),            // view-space direction of the lift on characters
  hgCharFill: U(v3()),               // soft lift on characters outside lit shots
  hgCount: U(0),
  hgLP: U(arr4(MAX_LIGHTS)),         // view position, range
  hgLC: U(arr4(MAX_LIGHTS)),         // colour, cos outer (-2 for point)
  hgLD: U(arr4(MAX_LIGHTS)),         // view direction the light travels, cos inner
  hgLX: U(arr4(MAX_LIGHTS)),         // per lamp: x is the lamp's `tag` for extensions, y keeps it whole under the shot rig
  hgVol: U(blank3),
  hgVolLo: U(v3()), hgVolK: U(v3(1, 1, 1)),
  hgVolP: U(v4(0, 1, 0.5, 0)),       // x: on, y: range, z: slab scale, w: half texel
  hgProbe: U(v4()),                  // probe centre, w on
  hgProbeLo: U(v3()), hgProbeHi: U(v3()),
  hgFog: U(v4(0, 0.02, 0, 1)),       // base height, falloff, start distance, max opacity
  hgFogSun: U(v3()),
  hgCasc: U(v4(0, 0, 1, 1)),         // x: lamp pooling, y: penumbra growth, w: reference irradiance
  hgAmbK: U(v4(1, 1, 1, 0)),         // x: colour kept in indirect light, y: extra directionality of bounce
  hgNoise: U(blank2),
  hgWind: U(new THREE.Vector2(1, 0.3)),
  hgShot: U(arr4(11)),               // the shot rig, see shotrig.js
  hgShotMap: U(blank2), hgShotM: U(new THREE.Matrix4()),
  hgMirror: U(blank2), hgMirrorM: U(new THREE.Matrix4()), hgMirrorP: U(v4(0, 1, 0, 0)), hgMirrorK: U(v4(0, 0, 0, 0)),
};

export const state = { q: null, gen: 0 };

// Lighting extensions from other modules (see R.extend). Each may supply GLSL for these points:
//   uniforms  { name: { value } } shared by every lit material
//   vhead, vmain   vertex declarations and code after projection
//   head      fragment declarations. May define HG_EXT_LAMP(i, att, L) to adjust lamp i.
//   pre       before direct light; may set hgAO, hgSelf and hgLampK
//   indirect  after bounce light; may change E (irradiance), specK, radiance, up, hgAO. wP and wN are in world space.
//   post      after all light; may change reflectedLight
//   edit(v, f, material) -> { v, f }
export const EXT = [];
export const BLANK = blank2;

const HEAD = `
uniform float hgTime; uniform vec3 hgSunDir, hgSunCol, hgEnvK, hgSpecK, hgFill, hgBounce, hgRimDir, hgRim2, hgCharFill;
uniform vec4 hgSkyK, hgRim, hgVolP, hgProbe, hgCasc, hgAmbK;
uniform vec3 hgVolLo, hgVolK, hgProbeLo, hgProbeHi;
uniform highp sampler3D hgVol;
uniform vec4 hgObj; // x rim, y scatter, z character, w baked
vec3 hgEnvE = vec3(0.0); float hgAO = 1.0; float hgSunVis = 1.0; float hgSelf = 1.0; vec3 hgSSS = vec3(0.0); float hgTrans = 0.0; float hgRimK = 0.0;
vec3 hgWorld(vec3 vp){ return cameraPosition + vp * mat3(viewMatrix); }
#define HG_SHOT
uniform vec4 hgShot[11];
float hgShotW = 0.0; float hgShotM2 = 0.0; float hgShotOwn = 0.0; float hgShotFall = 1.0; vec3 hgShotKey = vec3(0.0, 0.0, 1.0);
// How fully a point belongs to the body under a head.
float hgBody(vec3 p, vec3 h, float r, float reach){
  vec3 q = p - h; float below = max(-q.y - 0.2, 0.0);
  float rad = length(q.xz) / (r * (1.0 + min(below, 0.6) * 0.5));
  return (1.0 - smoothstep(0.75, 1.25, rad)) * (1.0 - smoothstep(0.25, 0.6, q.y)) * (1.0 - smoothstep(reach + 0.6, reach + 1.2, below));
}
`;

const SHOT_PRE = `
if (hgShot[0].w > 0.0) {
  vec3 sp = hgWorld(-vViewPosition);
  float a = hgBody(sp, hgShot[0].xyz, hgShot[8].w, hgShot[7].w);
  float b = hgShot[1].w > 0.0 ? hgBody(sp, hgShot[1].xyz, hgShot[8].w, hgShot[7].w) : 0.0;
  float who = hgObj.z > 0.0 ? hgObj.z : hgShot[4].w;
  // others standing with them share the same light
  vec3 gq = sp - hgShot[10].xyz; float grp = hgShot[10].w > 0.0 && hgObj.z > 0.0 ? (1.0 - smoothstep(hgShot[10].w * 0.7, hgShot[10].w, length(gq.xz))) * step(abs(gq.y + 0.6), 1.6) : 0.0;
  hgShotM2 = b / max(a + b, 1e-3);
  hgShotOwn = max(a, b);
  hgShotW = max(hgShotOwn, grp) * hgShot[0].w * who;
  vec3 h = mix(hgShot[0].xyz, hgShot[1].xyz, step(0.5, hgShotM2));
  hgShotFall = mix(1.0, 0.45, smoothstep(0.15, hgShot[7].w, h.y - sp.y));
  hgShotKey = normalize(mat3(viewMatrix) * mix(hgShot[2].xyz, hgShot[8].xyz, hgShotM2));
  hgLampK *= mix(1.0, hgShot[5].w, hgShotW);
}
`;

const shotShadow = n => n ? `
uniform highp sampler2D hgShotMap; uniform mat4 hgShotM;
float hgShotVis(vec3 wp, vec3 wn){
  vec4 P = hgShot[9]; if (P.x <= 0.0) return 1.0;
  vec3 c = (hgShotM * vec4(wp + wn * P.w, 1.0)).xyz;
  vec2 e = abs(c.xy - 0.5) * 2.0; float edge = max(e.x, e.y); if (edge >= 1.0) return 1.0;
  float a = fract(52.9829189 * fract(dot(gl_FragCoord.xy + HG_JIT, vec2(0.06711056, 0.00583715)))) * 6.2832, s = 0.0;
  for (int i = 0; i < ${n}; i++) { float f = float(i) + 0.5, t = a + f * 2.39996;
    s += step(c.z - P.z, textureLod(hgShotMap, c.xy + vec2(cos(t), sin(t)) * sqrt(f / ${n}.0) * P.y, 0.0).r); }
  return mix(1.0, s / ${n}.0, P.x * (1.0 - smoothstep(0.8, 1.0, edge)));
}` : 'float hgShotVis(vec3 wp, vec3 wn){ return 1.0; }';

// A broad source: part of its light arrives as if from nearer the normal.
const SHOT = `
if (hgShotW > 0.0) {
  mat3 V3 = mat3(viewMatrix);
  float share = mix(1.0, hgShot[1].w, hgShotM2) * hgShotW;
  vec3 wp = hgWorld(geometryPosition);
  vec3 kc = hgShot[3].rgb * share * hgShotFall;
  if (kc.r + kc.g + kc.b > 0.0) {
    vec3 wn = normalize(nonPerturbedNormal * V3);
    float vis = hgShotOwn > 0.0 && dot(wn, normalize(hgShotKey * V3)) > -0.5 ? mix(1.0, hgShotVis(wp, wn), hgShotOwn) : 1.0;
    // light that has passed the terminator through skin keeps a little warmth
    vec3 sh = mix(vec3(vis), vec3(vis, vis * vis, vis * vis) * 0.5 + vis * 0.5, 0.5);
    float soft = hgShot[3].w;
    directLight.visible = true;
    directLight.direction = normalize(mix(hgShotKey, geometryNormal, 0.12 * soft));
    directLight.color = kc * sh;
    RE_Direct(directLight, geometryPosition, geometryNormal, geometryViewDir, geometryClearcoatNormal, material, reflectedLight);
  }
  vec3 fc = hgShot[5].rgb * hgShotW * mix(1.0, hgShotFall, 0.5);
  if (fc.r + fc.g + fc.b > 0.0) {
    vec3 fd = normalize(V3 * hgShot[4].xyz);
    float broad = 0.35 + 0.65 * saturate(dot(geometryNormal, fd) * 0.6 + 0.4);
    directLight.visible = true;
    directLight.direction = normalize(mix(fd, geometryNormal, 0.75));
    vec3 s0 = reflectedLight.directSpecular;
    directLight.color = fc * broad * mix(0.4, 1.0, hgAO);
    RE_Direct(directLight, geometryPosition, geometryNormal, geometryViewDir, geometryClearcoatNormal, material, reflectedLight);
    reflectedLight.directSpecular = mix(s0, reflectedLight.directSpecular, 0.25);
  }
  vec3 rc = hgShot[7].rgb * share * hgShotFall;
  if (rc.r + rc.g + rc.b > 0.0 && hgObj.z > 0.9) {
    vec3 rd = normalize(V3 * hgShot[6].xyz);
    directLight.visible = true; directLight.direction = rd; directLight.color = rc;
    RE_Direct(directLight, geometryPosition, geometryNormal, geometryViewDir, geometryClearcoatNormal, material, reflectedLight);
    // fibres and fine hair catch a back light that plain diffuse misses
    vec3 rn = normalize(mix(nonPerturbedNormal, geometryNormal, 0.4));
    float edge = pow(1.0 - saturate(dot(rn, geometryViewDir)), 3.0) * saturate(dot(rn, rd) * 0.8 + 0.25);
    reflectedLight.directDiffuse += rc * edge * (0.06 + 0.15 * material.diffuseContribution) * (0.5 + hgRimK) * hgAO;
  }
}
`;

const LIGHTS = n => `
uniform int hgCount; uniform vec4 hgLP[${n}]; uniform vec4 hgLC[${n}]; uniform vec4 hgLD[${n}];
float hgLampK = 1.0;
uniform vec4 hgLX[${n}];
`;

const DIRECT = `
void hgDirect(const in IncidentLight directLight, const in vec3 geometryPosition, const in vec3 geometryNormal, const in vec3 geometryViewDir, const in vec3 geometryClearcoatNormal, const in PhysicalMaterial material, inout ReflectedLight reflectedLight){
  RE_Direct_Physical(directLight, geometryPosition, geometryNormal, geometryViewDir, geometryClearcoatNormal, material, reflectedLight);
  #ifdef HG_SSS
  float nl = dot(geometryNormal, directLight.direction);
  vec3 w = hgSSS;
  vec3 wrap = max(saturate((vec3(nl) + w) / ((1.0 + w) * (1.0 + w))) - saturate(nl), 0.0);
  reflectedLight.directDiffuse += directLight.color * wrap * material.diffuseContribution * RECIPROCAL_PI;
  if (hgTrans > 0.0) {
    vec3 H = normalize(directLight.direction + geometryNormal * 0.35);
    float tr = pow(saturate(dot(geometryViewDir, -H)), 3.0) * 0.9 + saturate(-nl) * 0.35;
    reflectedLight.directDiffuse += directLight.color * tr * hgTrans * material.diffuseContribution * (0.4 + hgSSS) * RECIPROCAL_PI;
  }
  #endif
}
`;

const LOOP = n => `
for (int i = 0; i < ${n}; i++) {
  if (i >= hgCount) break;
  vec4 lp = hgLP[i]; vec3 lv = lp.xyz - geometryPosition; float d2 = dot(lv, lv);
  if (d2 > lp.w * lp.w) continue;
  float d = sqrt(d2); vec3 L = lv / max(d, 1e-4);
  #ifndef HG_SSS
  if (dot(L, geometryNormal) <= 0.0) continue;
  #endif
  vec4 lc = hgLC[i];
  float win = saturate(1.0 - pow4(d / lp.w)); float att = win * win / (d2 + 0.35);
  if (hgCasc.x > 0.0 && hgLX[i].y < 0.5) { float q = saturate(1.0 - d / lp.w); att *= mix(1.0, q * q * (1.0 + hgCasc.x * 0.6), hgCasc.x); }
  if (lc.w > -1.5) { vec4 ld = hgLD[i]; att *= smoothstep(lc.w, ld.w, dot(-L, ld.xyz)); if (att <= 0.0) continue; }
  #ifdef HG_EXT_LAMP
  HG_EXT_LAMP(i, att, L);
  #endif
  directLight.direction = L; directLight.color = lc.rgb * att * (hgLX[i].y > 0.5 ? 1.0 : hgLampK); directLight.visible = true;
  RE_Direct(directLight, geometryPosition, geometryNormal, geometryViewDir, geometryClearcoatNormal, material, reflectedLight);
}
`;

// Soft sun shadows: a rotated disc of taps, wider the further the blocker (on the upper tiers).
const shadowFn = (n, soft) => `
float hgIgn(vec2 p){ return fract(52.9829189 * fract(dot(p, vec2(0.06711056, 0.00583715)))); }
float hgCmp(sampler2D map, vec2 uv, float z){ return step(z, textureLod(map, uv, 0.0).r); }
float hgShadow(sampler2D map, vec2 size, float bias, float radius, vec4 sc){
  sc.xyz /= sc.w; sc.z += bias;
  if (sc.x < 0.0 || sc.x > 1.0 || sc.y < 0.0 || sc.y > 1.0 || sc.z > 1.0) return 1.0;
  vec2 tx = 1.0 / size; float a = hgIgn(gl_FragCoord.xy) * 6.2832; float r = radius;
  ${soft ? `float bs = 0.0, bn = 0.0;
  for (int i = 0; i < 6; i++) { float f = float(i) + 0.5; float t = a + f * 2.39996; vec2 o = vec2(cos(t), sin(t)) * sqrt(f / 6.0) * tx * radius * 3.0;
    float z = textureLod(map, sc.xy + o, 0.0).r; if (z < sc.z) { bs += z; bn += 1.0; } }
  if (bn < 0.5) return hgCmp(map, sc.xy, sc.z);
  r = clamp((sc.z - bs / bn) * hgCasc.y, radius * 0.6, radius * 3.5);` : ''}
  float s = 0.0;
  for (int i = 0; i < ${n}; i++) { float f = float(i) + 0.5; float t = a + f * 2.39996;
    s += hgCmp(map, sc.xy + vec2(cos(t), sin(t)) * sqrt(f / ${n}.0) * tx * r, sc.z); }
  return s / ${n}.0;
}
float hgSpotShadow(sampler2D map, vec2 size, float k, float bias, float radius, vec4 sc){ return mix(1.0, hgShadow(map, size, bias, radius, sc), k); }
`;

const SUN = `
#if ( NUM_DIR_LIGHTS > 0 ) && defined( RE_Direct )
{
  getDirectionalLightInfo(directionalLights[0], directLight);
  #if defined( USE_SHADOWMAP ) && NUM_DIR_LIGHT_SHADOWS > 0
  if (receiveShadow && (dot(directLight.direction, geometryNormal) > -0.6)) {
    DirectionalLightShadow s0 = directionalLightShadows[0];
    #if NUM_DIR_LIGHT_SHADOWS > 1
    vec2 e = abs(vDirectionalShadowCoord[0].xy - 0.5) * 2.0; float edge = max(e.x, e.y);
    float k = smoothstep(0.75, 0.95, edge);
    float a = k < 1.0 ? HG_SH(directionalShadowMap[0], s0, vDirectionalShadowCoord[0]) : 1.0;
    if (k > 0.0) { DirectionalLightShadow s1 = directionalLightShadows[1];
      vec2 e1 = abs(vDirectionalShadowCoord[1].xy - 0.5) * 2.0;
      float b = mix(HG_SH(directionalShadowMap[1], s1, vDirectionalShadowCoord[1]), 1.0, smoothstep(0.8, 1.0, max(e1.x, e1.y)));
      a = mix(a, b, k); }
    hgSunVis = mix(1.0, a, s0.shadowIntensity);
    #else
    vec2 e = abs(vDirectionalShadowCoord[0].xy - 0.5) * 2.0;
    float a = mix(HG_SH(directionalShadowMap[0], s0, vDirectionalShadowCoord[0]), 1.0, smoothstep(0.8, 1.0, max(e.x, e.y)));
    hgSunVis = mix(1.0, a, s0.shadowIntensity);
    #endif
  }
  #endif
  directLight.color *= hgSunVis * hgSelf * mix(1.0, hgShot[6].w, hgShotW);
  RE_Direct(directLight, geometryPosition, geometryNormal, geometryViewDir, geometryClearcoatNormal, material, reflectedLight);
}
#if NUM_DIR_LIGHTS > HG_NSUN
for (int i = HG_NSUN; i < NUM_DIR_LIGHTS; i++) {
  getDirectionalLightInfo(directionalLights[i], directLight);
  RE_Direct(directLight, geometryPosition, geometryNormal, geometryViewDir, geometryClearcoatNormal, material, reflectedLight);
}
#endif
#endif
`;

const ENV = `
#if defined(USE_ENVMAP) && defined(ENVMAP_TYPE_PMREM)
vec3 hgRadiance(vec3 P, vec3 V, vec3 N, float rough){
  vec3 R = transformDirectionByInverseViewMatrix(normalize(mix(reflect(-V, N), N, pow4(rough))), viewMatrix);
  if (hgProbe.w > 0.5) {
    vec3 Rs = R + vec3(equal(R, vec3(0.0))) * 1e-4;
    vec3 t3 = max((hgProbeHi - P) / Rs, (hgProbeLo - P) / Rs); float t = max(min(min(t3.x, t3.y), t3.z), 0.0);
    R = normalize(mix(P + R * t - hgProbe.xyz, R, rough * rough * 0.7));
  }
  return textureLod(envMap, envMapRotation * R, roughnessToMip(rough)).rgb * envMapIntensity;
}
#endif
`;

// Owners adjust specularColor after the material is filled in; carry that into the blended reflectance.
const SETTLE = 'material.specularColorBlended = mix(material.specularColor, material.diffuseColor, material.metalness);\n';

const INDIRECT = `
{
  vec3 wN = transformNormalByInverseViewMatrix(geometryNormal, viewMatrix);
  vec3 wP = hgWorld(geometryPosition);
  vec3 E = hgEnvE * hgEnvK;
  vec3 specK = hgSpecK;
  #if defined(USE_ENVMAP) && defined(ENVMAP_TYPE_PMREM) && !defined(USE_ANISOTROPY)
  if (hgProbe.w > 0.5) {
    radiance = hgRadiance(wP, geometryViewDir, geometryNormal, material.roughness);
    #ifdef USE_CLEARCOAT
    clearcoatRadiance = hgRadiance(wP, geometryViewDir, geometryClearcoatNormal, material.clearcoatRoughness);
    #endif
  }
  #endif
  #ifdef HG_VOLUME
  if (hgVolP.x > 0.0) {
    vec3 q = clamp((wP + wN * 0.35 - hgVolLo) * hgVolK, 0.0, 1.0);
    float y = clamp(q.y * hgVolP.z, hgVolP.w, hgVolP.z - hgVolP.w);
    vec4 a = texture(hgVol, vec3(q.x, y, q.z)); vec4 b = texture(hgVol, vec3(q.x, y + 0.5, q.z));
    vec3 L = b.xyz * 2.0 - 1.0;
    float face = max(0.15 - hgAmbK.y * 0.1, 1.0 + dot(wN, L) * (1.1 + hgAmbK.y));
    vec3 B = a.rgb * a.rgb * hgVolP.y * face;
    float open = mix(1.0, a.a, hgVolP.x);
    E = E * open + B * hgVolP.x;
    float lvl = dot(E, vec3(0.333)) / max(hgCasc.w, 1e-3);
    specK *= mix(1.0, clamp(lvl, 0.3, 1.8), 0.7 * hgVolP.x);
    radiance += B * RECIPROCAL_PI * 0.25 * material.roughness / max(specK, vec3(0.05));
  }
  #endif
  vec3 up = hgBounce * saturate(0.5 - 0.5 * wN.y);
  if (hgAmbK.x < 1.0) { E = mix(vec3(dot(E, vec3(0.2126, 0.7152, 0.0722))), E, hgAmbK.x); up = mix(vec3(dot(up, vec3(0.2126, 0.7152, 0.0722))), up, hgAmbK.x); }
  HG_EXT_INDIRECT
  vec3 hgF = hgFill;
  if (hgShotW > 0.0) { float kk = mix(1.0, hgShot[5].w, hgShotW); E *= kk; up *= kk; hgF *= kk; specK *= mix(1.0, max(kk, 0.5), 0.7); }
  irradiance += (E + up + hgF) * hgAO;
  float so = hgAO < 0.999 ? computeSpecularOcclusion(saturate(dot(geometryNormal, geometryViewDir)), hgAO, material.roughness) : 1.0;
  radiance = radiance * specK * so + (up + hgF) * RECIPROCAL_PI * 0.5 * so * material.roughness;
  clearcoatRadiance *= specK * so;
  HG_REFLECT
}
`;

// Outside lit shots characters keep a faint edge and a soft lift from above, enough to read in play.
const AFTER = `
if (hgRimK > 0.0 && hgShotW < 1.0) {
  float k = hgRimK * (1.0 - hgShotW);
  vec3 rn = normalize(mix(nonPerturbedNormal, geometryNormal, 0.5));
  float nv = saturate(dot(rn, geometryViewDir));
  float fr = pow(1.0 - nv, hgRim.w);
  float side = saturate(dot(rn, hgRimDir) * 0.9 + 0.1);
  vec3 alb = mix(vec3(1.0), diffuseColor.rgb * 2.0 + 0.15, 0.6);
  reflectedLight.indirectDiffuse += hgRim.rgb * side * fr * alb * k * hgAO;
  float lift = saturate(dot(rn, hgRim2) * 0.6 + 0.4);
  reflectedLight.indirectDiffuse += hgCharFill * material.diffuseContribution * lift * k * RECIPROCAL_PI * mix(0.5, 1.0, hgAO);
}
`;

const FOG_PARS = `
#ifdef USE_FOG
uniform vec3 fogColor; varying float vFogDepth; varying vec3 vHgFog;
#ifdef FOG_EXP2
uniform float fogDensity; uniform vec4 hgFog; uniform vec3 hgFogSun; uniform vec3 hgFogDir;
#else
uniform float fogNear; uniform float fogFar;
#endif
#endif
`;
const FOG = `
#ifdef USE_FOG
#ifdef FOG_EXP2
{ float fd = length(vHgFog); vec3 rd = vHgFog / max(fd, 1e-4);
  float d = max(fd - hgFog.z, 0.0); float b = hgFog.y; float h0 = max(cameraPosition.y - hgFog.x, -20.0);
  float k = rd.y * b; float integ = abs(k) > 1e-5 ? (1.0 - exp(clamp(-d * k, -20.0, 20.0))) / k : d;
  float fogFactor = min(1.0 - exp(-fogDensity * exp(-b * h0) * integ), hgFog.w);
  float s = max(dot(rd, hgFogDir), 0.0); s = s * s; s = s * s * s;
  gl_FragColor.rgb = HG_FOGMIX; }
#else
float fogFactor = smoothstep(fogNear, fogFar, vFogDepth);
gl_FragColor.rgb = mix(gl_FragColor.rgb, fogColor, fogFactor);
#endif
#endif
`;
G.hgFogDir = G.hgSunDir;

// ------------------------------------------------------------------ linking
const links = new WeakMap();
export const linkOf = m => links.get(m);
const proto = THREE.Material.prototype;

function lit(m) { return m.isMeshStandardMaterial; }
function foggy(m) { return !m.isShaderMaterial && !m.isRawShaderMaterial && (m.isMeshBasicMaterial || m.isMeshLambertMaterial || m.isMeshPhongMaterial || m.isMeshToonMaterial || m.isPointsMaterial || m.isLineBasicMaterial || m.isSpriteMaterial || m.isMeshMatcapMaterial); }

// Makes sure a material receives the shared lighting. `own` is a per-material extension from surfaces/treat.
export function link(m, own) {
  if (!m || m.userData?.hgSkip) return null;
  let L = links.get(m);
  if (L) { relink(m, L); if (own) { L.own = own; m.needsUpdate = true; } return L; }
  if (!lit(m) && !foggy(m)) return null;
  L = { own: own || null, user: m.onBeforeCompile, userKey: m.customProgramCacheKey, obj: U(v4(0, 0, 0, 0)), depth: 0, chain: [] };
  const hasUser = () => L.user && L.user !== proto.onBeforeCompile;
  L.compile = function (shader, renderer) {
    // An owner may have wrapped this hook and call back into it; run the hook it replaced.
    if (L.depth > 0) { const prev = L.chain[L.chain.length - L.depth]; L.depth++; try { if (prev && prev !== proto.onBeforeCompile) prev.call(this, shader, renderer); } finally { L.depth--; } return; }
    L.depth = 1;
    try { if (hasUser()) L.user.call(this, shader, renderer); } finally { L.depth = 0; }
    patch(this, L, shader);
  };
  L.key = function () {
    if (L.inKey) return '';
    L.inKey = true;
    let k; try { k = L.userKey && L.userKey !== proto.customProgramCacheKey ? L.userKey.call(this) : hasUser() ? L.user.toString() : ''; } finally { L.inKey = false; }
    return `${k}|hg${state.gen}|${L.own ? L.own.key : ''}|${fogMode(this)}`;
  };
  m.onBeforeCompile = L.compile; m.customProgramCacheKey = L.key;
  links.set(m, L);
  m.needsUpdate = true;
  return L;
}

// Picks up hooks an owner assigned after the material was linked.
function relink(m, L) {
  if (m.onBeforeCompile !== L.compile) { L.chain.push(L.user); L.user = m.onBeforeCompile; m.onBeforeCompile = L.compile; m.needsUpdate = true; }
  if (m.customProgramCacheKey !== L.key) { L.userKey = m.customProgramCacheKey; m.customProgramCacheKey = L.key; m.needsUpdate = true; }
}

function fogMode(m) {
  if (m.blending === THREE.AdditiveBlending) return 'a';
  if (m.blending === THREE.MultiplyBlending || m.blending === THREE.SubtractiveBlending) return 'm';
  if (m.premultipliedAlpha || (m.blending === THREE.CustomBlending && m.blendSrc === THREE.OneFactor)) return 'p';
  return 'n';
}
const FOGMIX = { n: 'mix(gl_FragColor.rgb, fogColor + hgFogSun * s, fogFactor)', a: 'gl_FragColor.rgb * (1.0 - fogFactor)', m: 'mix(gl_FragColor.rgb, vec3(1.0), fogFactor)', p: 'mix(gl_FragColor.rgb, (fogColor + hgFogSun * s) * gl_FragColor.a, fogFactor)' };

const inc = n => `#include <${n}>`;
const after = (s, n, code) => s.replace(inc(n), `${inc(n)}\n${code}`);
const before = (s, n, code) => s.replace(inc(n), `${code}\n${inc(n)}`);

function patch(m, L, sh) {
  const q = state.q;
  Object.assign(sh.uniforms, G, { hgObj: L.obj }, L.own?.uniforms);
  for (const x of EXT) Object.assign(sh.uniforms, x.uniforms);
  let v = sh.vertexShader, f = sh.fragmentShader;
  if (v.includes(inc('fog_vertex')) && f.includes(inc('fog_fragment')) && f.includes(inc('fog_pars_fragment')) && v.includes(inc('fog_pars_vertex'))) {
    v = after(after(v, 'fog_pars_vertex', '#ifdef USE_FOG\nvarying vec3 vHgFog;\n#endif'), 'fog_vertex', '#ifdef USE_FOG\nvHgFog = mvPosition.xyz * mat3(viewMatrix);\n#endif');
    f = f.replace(inc('fog_pars_fragment'), FOG_PARS).replace(inc('fog_fragment'), FOG.replace('HG_FOGMIX', FOGMIX[fogMode(m)]));
  }
  if (lit(m) && f.includes(inc('lights_physical_pars_fragment')) && f.includes(inc('lights_fragment_begin')) && f.includes(inc('lights_fragment_end'))) {
    let own = L.own; const n = Math.max(1, q.lights);
    if (own?.fits && !own.fits(v, f)) own = null;
    const defs = (own?.sss ? '#define HG_SSS\n' : '') + (q.volume ? '#define HG_VOLUME\n' : '') + `#define HG_NSUN ${q.cascades > 1 ? 2 : 1}\n#define HG_JIT vec2(0.0)\n`;
    // Character code written against r180 reads the diffuse albedo as M.diffuseColor. Code that names
    // M.diffuseContribution itself is left alone.
    if (f.includes('void ppDirectLight(') && !f.includes('M.diffuseContribution')) f = f.replace(/\bM\.diffuseColor\b/g, 'M.diffuseContribution');
    const sh2 = q.pcf ? shadowFn(q.pcf, q.detail >= 3) + '#define HG_SH(M, S, C) hgShadow(M, S.shadowMapSize, S.shadowBias, S.shadowRadius, C)\n'
      : '#define HG_SH(M, S, C) getShadow(M, S.shadowMapSize, 1.0, S.shadowBias, S.shadowRadius, C)\n';
    f = defs + f;
    const X = k => EXT.map(x => x[k] || '').join('\n');
    f = after(f, 'lights_physical_pars_fragment', `${HEAD}\n${LIGHTS(n)}\n${ENV}\n${shotShadow(q.shotShadow ? (q.detail >= 3 ? 12 : 8) : 0)}\n${X('head')}\n${own?.sss ? DIRECT + '#undef RE_Direct\n#define RE_Direct hgDirect\n' : ''}`);
    f = after(f, 'shadowmap_pars_fragment', `#ifdef USE_SHADOWMAP\n${sh2}#endif`);
    let chunk = THREE.ShaderChunk.lights_fragment_begin;
    const a = chunk.indexOf('#if ( NUM_DIR_LIGHTS > 0 )'), b = chunk.indexOf('#if ( NUM_RECT_AREA_LIGHTS > 0 )');
    let head = chunk.slice(0, a).replace(/#if \( NUM_SUN_LIGHTS > 0 \|\|[^\n]*\)\n([\s\S]*?)#endif/, '$1');
    if (q.pcf) head = head.replaceAll('getShadow( spotShadowMap', 'hgSpotShadow( spotShadowMap');
    head = head.replaceAll('RE_Direct( directLight,', 'directLight.color *= hgLampK; RE_Direct( directLight,');
    chunk = SETTLE + head + LOOP(n) + SUN + SHOT + chunk.slice(b);
    f = f.replace(inc('lights_fragment_begin'), `hgRimK = hgObj.x;\n${own?.pre || ''}\n${X('pre')}\n${q.flat ? '' : SHOT_PRE}\n${chunk}`);
    f = f.replace(inc('lights_fragment_maps'), THREE.ShaderChunk.lights_fragment_maps.replace('irradiance += getIBLIrradiance( geometryNormal );', 'hgEnvE = getIBLIrradiance( geometryNormal );'));
    f = before(f, 'lights_fragment_end', INDIRECT.replace('HG_REFLECT', own?.reflect || '').replace('HG_EXT_INDIRECT', X('indirect')));
    f = after(f, 'lights_fragment_end', AFTER + (own?.post || '') + X('post'));
    if (own?.edit) ({ v, f } = own.edit(v, f));
    for (const x of EXT) {
      if (x.vhead) v = after(v, 'common', x.vhead);
      if (x.vmain) v = after(v, 'project_vertex', x.vmain);
      if (x.edit) ({ v, f } = x.edit(v, f, m));
    }
  }
  sh.vertexShader = v; sh.fragmentShader = f;
}

// Hooks the renderer so that nothing is drawn unlinked.
export function install(renderer, onDraw) {
  const draw = renderer.renderBufferDirect;
  renderer.renderBufferDirect = function (camera, scene, geometry, material, object, group) {
    if (scene) { const L = links.get(material); if (!L) link(material); else if (material.onBeforeCompile !== L.compile || material.customProgramCacheKey !== L.key) relink(material, L); }
    if (onDraw && scene) { const g = onDraw(object, geometry, material); if (g) geometry = g; }
    return draw.call(this, camera, scene, geometry, material, object, group);
  };
  const compile = renderer.compile;
  renderer.compile = function (scene, camera, target) {
    scene.traverse(o => { if (o.material) for (const m of [].concat(o.material)) { link(m); if (onDraw && o.geometry) onDraw(o, o.geometry, m); } });
    return compile.call(this, scene, camera, target);
  };
}
