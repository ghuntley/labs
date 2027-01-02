// Shared atmosphere and light for every lit material: haze that thickens with
// depth, away from the focus and below the diorama; light bounced off the
// ground; contact occlusion baked over the floor; and hooks for scattering,
// rim light and the shadows relief casts on itself.
import * as THREE from 'three';

const blank = (r, g, b, a = 255) => { const t = new THREE.DataTexture(new Uint8Array([r, g, b, a]), 1, 1); t.needsUpdate = true; return t; };
const blank3 = () => { const t = new THREE.Data3DTexture(new Uint8Array(4 * 6), 1, 1, 6); t.needsUpdate = true; return t; };
export const BLANK = { occ: blank(0, 0, 0), wear: blank(128, 0, 128), grey: blank(128, 128, 128), gi: blank3() };

export const atmos = {
  uFogCol: { value: new THREE.Color(0.1, 0.1, 0.12) },
  uFogCol2: { value: new THREE.Color(0.2, 0.2, 0.25) },
  uFocus: { value: new THREE.Vector3() },
  uFog: { value: new THREE.Vector4(14, 40, -2, 0.12) }, // radial start, radial end, depth start, depth density
  uFogMax: { value: 1 },
  uHaze: { value: new THREE.Vector4(20, 0, 0.3, 0) }, // depth fog: start, density per metre, most, sun glow
  uTime: { value: 0 },
  uSunDir: { value: new THREE.Vector3(0, 1, 0) },
  uSunCol: { value: new THREE.Color(1, 1, 1) },
  uBounce: { value: new THREE.Color(0, 0, 0) }, // light thrown back up off the ground
  uBounce2: { value: new THREE.Color(0, 0, 0) }, // and back across from sunlit surroundings
  uBounceAt: { value: new THREE.Vector2(0, 0.15) }, // ground height, falloff per metre
  uRimC: { value: new THREE.Color(0.3, 0.35, 0.45) },
  uRimD: { value: new THREE.Vector3(0.6, 0.5, -0.6).normalize() }, // in view space
  uPom: { value: new THREE.Vector4(16, 4, 8, 1.5) }, // march steps, refinement steps, shadow steps, fewest pixels worth marching
  uPomK: { value: new THREE.Vector4(1, 1, 1, 5) }, // depth scale, silhouette clipping, shadow strength, longest slant
  uAge: { value: new THREE.Vector4(0.5, 0, 0, 0) }, // weathering, wetness, snow, soot
  uAge2: { value: new THREE.Vector4(0, 0, 0, 1) }, // moss, dust, ground height, scale of the place
  tWear: { value: BLANK.wear },
  tOcc: { value: BLANK.occ },
  uOcc: { value: new THREE.Vector4(0, 0, 0, 0) }, // centre x, z, 1/span, strength
  uOccY: { value: new THREE.Vector2(0, 16) },
  // baked light: six slabs of probes, one per direction
  tGI: { value: BLANK.gi }, uGILo: { value: new THREE.Vector3() }, uGIHi: { value: new THREE.Vector3(1, 1, 1) }, uGIScale: { value: new THREE.Vector3() }, uGIOff: { value: new THREE.Vector3() },
  uGIK: { value: new THREE.Vector4(0, 0, 0, 1) }, // scale, on, push off the surface, depth of one slab
  uGIAt: { value: new THREE.Vector3() },
};

THREE.ShaderChunk.fog_pars_vertex = '#ifdef USE_FOG\nvarying vec3 vFogW;\n#endif';
THREE.ShaderChunk.fog_vertex = '#ifdef USE_FOG\nvFogW = transpose(mat3(viewMatrix)) * (mvPosition.xyz - viewMatrix[3].xyz);\n#endif';
export const FOG_PARS = 'uniform vec3 uFogCol, uFogCol2, uFocus, uSunDir, uSunCol; uniform vec4 uFog, uHaze; uniform float uFogMax;';
export const FOG_GLSL = `
vec4 atmosFog(vec3 w) {
  vec3 d = w - uFocus;
  float r = smoothstep(uFog.x, uFog.y, length(d.xz));
  float h = 1.0 - exp(-max(uFog.z - w.y, 0.0) * uFog.w);
  vec3 ray = w - cameraPosition; float dist = length(ray);
  float z = min(1.0 - exp(-max(dist - uHaze.x, 0.0) * uHaze.y), uHaze.z);
  float f = min(1.0 - (1.0 - r) * (1.0 - h) * (1.0 - z), uFogMax);
  vec3 c = mix(uFogCol2, uFogCol, clamp(h + r * 0.5, 0.0, 1.0));
  float g = max(dot(ray / max(dist, 1e-3), uSunDir), 0.0);
  c += uSunCol * (g * g * g * g) * uHaze.w;
  return vec4(c, f);
}`;
// One NaN or infinite pixel would spread through bloom, so test the exponent bits.
export const FINITE_GLSL = `
vec3 finite3(vec3 c, vec3 alt) {
  uvec3 e = floatBitsToUint(c) & uvec3(0x7f800000u);
  return any(equal(e, uvec3(0x7f800000u))) ? alt : clamp(c, 0.0, 1000.0);
}`;
THREE.ShaderChunk.fog_pars_fragment = `#ifdef USE_FOG
varying vec3 vFogW; uniform vec3 fogColor; ${FOG_PARS}
#ifdef FOG_EXP2
uniform float fogDensity;
#else
uniform float fogNear, fogFar;
#endif
${FOG_GLSL}
#endif`;
THREE.ShaderChunk.fog_fragment = '#ifdef USE_FOG\n{ vec4 fg = atmosFog(vFogW); gl_FragColor.rgb = mix(gl_FragColor.rgb, fg.rgb, fg.a); }\n#endif';

// ------------------------------------------------------------------ quality tier
/** 0 bare, 1 light, 2 full, 3 finest. Materials recompile when it changes. */
export const look = { tier: 2 };
const live = new Set();
export function setTier(t) {
  if (t === look.tier) return;
  look.tier = t;
  for (const m of live) m.needsUpdate = true;
}

const LOOK_PARS = `
uniform vec3 uBounce, uBounce2, uRimC, uRimD; uniform vec2 uBounceAt, uOccY; uniform vec4 uPom, uPomK, uAge, uAge2, uOcc;
uniform sampler2D tWear, tOcc;
#ifndef USE_FOG
uniform vec3 uSunDir, uSunCol;
#endif
float gSunVis = 1.0;   // how much of the key light reaches into the relief
float gOcc = 1.0;      // occlusion in the hollows of the relief
vec3 gSSS = vec3(0.0); // how far each colour of light creeps under the surface
float gThin = 0.0;     // light passing through thin stuff
float gRim = 0.0;
vec3 toWorld(vec3 v) { return (vec4(v, 0.0) * viewMatrix).xyz; }
vec3 toView(vec3 v) { return (viewMatrix * vec4(v, 0.0)).xyz; }
vec3 worldAt() { return toWorld(-vViewPosition - viewMatrix[3].xyz); }
uniform highp sampler3D tGI; uniform vec3 uGILo, uGIHi, uGIScale, uGIOff, uGIAt; uniform vec4 uGIK;
vec3 giTap(vec3 q, float s) { vec3 c = textureLod(tGI, vec3(q.xy, (q.z + s) / 6.0), 0.0).rgb; return c * c; }
vec3 giAt(vec3 p, vec3 n) {
  vec3 q = clamp((p - uGILo) * uGIScale, vec3(0.0), 1.0 - 2.0 * uGIOff) + uGIOff, w = n * n;
  return (giTap(q, n.x > 0.0 ? 0.0 : 1.0) * w.x + giTap(q, n.y > 0.0 ? 2.0 : 3.0) * w.y + giTap(q, n.z > 0.0 ? 4.0 : 5.0) * w.z) * uGIK.x;
}
float hash12(vec2 p) { vec3 q = fract(vec3(p.xyx) * 0.1031); q += dot(q, q.yzx + 33.33); return fract((q.x + q.y) * q.z); }
`;

const LOOK_LIGHT = `
#ifdef LOOK_CUSTOM
void lookDirect(const in IncidentLight l, const in vec3 N, const in vec3 V, const in PhysicalMaterial m, inout ReflectedLight r);
void lookIndirect(const in vec3 E, const in vec3 N, const in vec3 V, const in PhysicalMaterial m, inout ReflectedLight r);
#endif
void RE_Direct_Look(const in IncidentLight directLight, const in vec3 geometryPosition, const in vec3 geometryNormal, const in vec3 geometryViewDir, const in vec3 geometryClearcoatNormal, const in PhysicalMaterial material, inout ReflectedLight reflectedLight) {
#ifdef LOOK_CUSTOM
  lookDirect(directLight, geometryNormal, geometryViewDir, material, reflectedLight); return;
#endif
  RE_Direct_Physical(directLight, geometryPosition, geometryNormal, geometryViewDir, geometryClearcoatNormal, material, reflectedLight);
#ifdef LOOK_SSS
  float nl = dot(geometryNormal, directLight.direction);
  // wrapped diffuse, per colour: red travels furthest through skin
  vec3 wrapped = saturate((vec3(nl) + gSSS) / (1.0 + gSSS));
  wrapped *= wrapped * (3.0 - 2.0 * wrapped) * 0.5 + wrapped * 0.5;
  vec3 under = max(wrapped - saturate(nl), 0.0) * step(0.001, gSSS.r + gSSS.g + gSSS.b);
  float through = pow(saturate(dot(geometryViewDir, -normalize(directLight.direction + geometryNormal * 0.35))), 3.0) * 0.8 + saturate(-nl) * 0.35;
  reflectedLight.directDiffuse += (under + through * gThin) * directLight.color * material.diffuseColor * RECIPROCAL_PI;
#endif
}
#undef RE_Direct
#define RE_Direct RE_Direct_Look
`;

const DIR_CALL = 'getDirectionalLightInfo( directionalLight, directLight );';
const CALL = 'RE_Direct( directLight, geometryPosition, geometryNormal, geometryViewDir, geometryClearcoatNormal, material, reflectedLight );';
const LIGHTS = (() => {
  const s = THREE.ShaderChunk.lights_fragment_begin, i = s.indexOf(DIR_CALL), j = s.indexOf(CALL, i);
  if (i < 0 || j < 0) return s;
  return s.slice(0, j) + 'directLight.color *= gSunVis;\n' + s.slice(j);
})();

const LOOK_INDIRECT = `
{
  vec3 wn = toWorld(geometryNormal), wp = worldAt();
  float up = max(wp.y - uBounceAt.x, 0.0), near = exp(-up * uBounceAt.y);
  // one bounce off the sunlit ground, and one off whatever the sun strikes across the way
  float below = 0.5 - 0.5 * wn.y;
  float across = saturate(dot(wn, -normalize(vec3(uSunDir.x, -0.25, uSunDir.z) + 1e-4)) * 0.6 + 0.4) * (1.0 - abs(wn.y) * 0.6);
  float occK = 1.0;
  if (uGIK.x > 0.0) {
    vec3 gn = toWorld(nonPerturbedNormal), gp = wp + gn * uGIK.z;
    irradiance = giAt(gp, wn);
    occK = 0.5;
    #if defined( USE_ENVMAP ) && defined( ENVMAP_TYPE_PMREM ) && defined( RE_IndirectSpecular )
    {
      // reflections come from the panorama of this room, projected onto its walls
      vec3 rd = toWorld(normalize(mix(reflect(-geometryViewDir, geometryNormal), geometryNormal, material.roughness * material.roughness)));
      #if LOOK_TIER > 0
      vec3 inv = 1.0 / (rd + (vec3(equal(rd, vec3(0.0))) * 1e-4));
      vec3 far = max((uGIHi - wp) * inv, (uGILo - wp) * inv);
      vec3 hit = wp + rd * max(min(min(far.x, far.y), far.z), 0.0) - uGIAt;
      rd = normalize(mix(hit / max(length(hit), 1e-3), rd, material.roughness));
      #endif
      vec3 here = giAt(gp, rd), there = giAt(uGIAt, rd);
      float rel = clamp((dot(here, vec3(0.333)) + 0.05) / (dot(there, vec3(0.333)) + 0.05), 0.25, 2.5);
      radiance = textureLod(envMap, envMapRotation * rd, roughnessToMip(material.roughness)).rgb * envMapIntensity * rel;
      #ifdef USE_CLEARCOAT
      clearcoatRadiance *= rel;
      #endif
    }
    #endif
  } else irradiance += uBounce * below * below * 1.6 * mix(0.35, 1.0, near) + uBounce2 * across;
  if (uOcc.w > 0.0) {
    vec2 oq = (wp.xz - uOcc.xy) * uOcc.z + 0.5;
    vec4 oc = textureLod(tOcc, oq, 0.0);
    float edge = 1.0 - smoothstep(0.42, 0.5, max(abs(oq.x - 0.5), abs(oq.y - 0.5)));
    float above = wp.y - (uOccY.x + oc.b * uOccY.y);
    float k = edge * uOcc.w * occK * step(-0.6, above);
    float tight = oc.r * (1.0 - smoothstep(0.0, 0.5 * uAge2.w, above)) * k;
    float wide = oc.g * (1.0 - smoothstep(0.0, 2.6 * uAge2.w, above)) * k;
    float o = clamp(1.0 - tight * 0.75 - wide * 0.5, 0.2, 1.0);
    gOcc *= o;
    reflectedLight.directDiffuse *= 1.0 - tight * 0.45; reflectedLight.directSpecular *= 1.0 - tight * 0.6;
  }
}`;
const LOOK_AO = `
#ifdef LOOK_CUSTOM
lookIndirect(irradiance, geometryNormal, geometryViewDir, material, reflectedLight);
#endif
reflectedLight.indirectDiffuse *= gOcc;
#if defined( USE_ENVMAP ) && defined( STANDARD )
reflectedLight.indirectSpecular *= computeSpecularOcclusion(saturate(dot(geometryNormal, geometryViewDir)), gOcc, material.roughness);
#endif
#ifdef LOOK_RIM
{
  float fr = 1.0 - saturate(dot(geometryNormal, geometryViewDir));
  float side = saturate(dot(geometryNormal, uRimD) * 0.7 + 0.45);
  reflectedLight.directDiffuse += uRimC * gRim * fr * fr * fr * side * (0.3 + 0.7 * diffuseColor.rgb) * mix(0.5, 1.0, gOcc);
}
#endif
`;

/**
 * Give a built-in material the shared atmosphere and light, plus optional extra patching.
 * o: { sss, rim } switch on scattering and rim light; { custom } hands lighting to lookDirect and lookIndirect
 * declared through pars(); { plain } leaves the lighting alone.
 */
export function patch(mat, key = '', fn = null, o = {}) {
  const lit = mat.isMeshStandardMaterial && !o.plain;
  mat.onBeforeCompile = (sh, r) => {
    Object.assign(sh.uniforms, atmos);
    if (lit) live.add(mat);
    if (lit) {
      const defs = `#define LOOK_TIER ${look.tier}\n${o.sss ? '#define LOOK_SSS\n' : ''}${o.rim ? '#define LOOK_RIM\n' : ''}${o.custom ? '#define LOOK_CUSTOM\n' : ''}`;
      sh.fragmentShader = sh.fragmentShader
        .replace('#include <clipping_planes_pars_fragment>', '#include <clipping_planes_pars_fragment>\n' + defs + LOOK_PARS + LOOK_LIGHT + '//LOOK_PARS\n')
        .replace('#include <lights_fragment_begin>', LIGHTS)
        .replace('#include <lights_fragment_maps>', '#include <lights_fragment_maps>\n' + LOOK_INDIRECT)
        .replace('#include <aomap_fragment>', '#include <aomap_fragment>\n' + LOOK_AO);
    }
    if (fn) fn(sh, r, look.tier);
  };
  mat.customProgramCacheKey = () => 'atmos|' + key + (lit ? `|${look.tier}${o.sss ? 's' : ''}${o.rim ? 'r' : ''}${o.custom ? 'c' : ''}` : '');
  if (lit) { live.add(mat); mat.addEventListener('dispose', () => live.delete(mat)); }
  return mat;
}
/** Declare helpers after the shared lighting code. */
export const pars = (sh, code) => { sh.fragmentShader = sh.fragmentShader.replace('//LOOK_PARS', () => code + '\n//LOOK_PARS'); };
