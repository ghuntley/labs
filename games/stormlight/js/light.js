// Lighting shared by every lit surface: bounce, rim, subsurface scattering and the scene's weathering.
import * as THREE from './three.js';

const U = v => ({ value: v });
const blank = new THREE.DataTexture(new Uint8Array([0, 0, 0, 0]), 1, 1); blank.needsUpdate = true;

export const LIGHT = {
  uSunW: U(new THREE.Vector3(0, 1, 0)),
  uBounce: U(new THREE.Color(0, 0, 0)), uFill: U(new THREE.Color(0, 0, 0)), uFillW: U(new THREE.Vector3(0, 0, 1)),
  uRimC: U(new THREE.Color(0.3, 0.3, 0.3)),
  // weathering of the current place: x grime, y dust on top, z growth, w age
  uAge: U(new THREE.Vector4(0.5, 0.3, 0, 0.5)), uGrimeC: U(new THREE.Color(0.2, 0.16, 0.12)), uDustC: U(new THREE.Color(0.5, 0.45, 0.38)), uGrowC: U(new THREE.Color(0.12, 0.16, 0.05)),
  // top-down field over the play area: rgb spilled bounce light, a contact occlusion
  tField: U(blank), uField: U(new THREE.Vector4(0, 0, 0, 0)),
  // a soft key from beside the camera that keeps faces readable in conversation
  uKeyC: U(new THREE.Color(0, 0, 0)),
  // distance within which foliage is cleared from the view
  uClear: U(0),
  // how far enclosing rock shuts out the sky from reflections
  uShut: U(0),
  // interior shell for corner occlusion: half x, height, half z, strength
  uRoom: U(new THREE.Vector4(0, 0, 0, 0)),
};

export const LIGHT_PARS = `
uniform vec3 uSunW, uBounce, uFill, uFillW, uRimC, uGrimeC, uDustC, uGrowC;
uniform float uShut; uniform vec4 uAge, uField, uRoom; uniform sampler2D tField;
vec3 gScatter = vec3(0.0); float gThrough = 0.0; float gSunVis = 1.0;
vec4 fieldAt(vec3 w){ vec2 f = (w.xz - uField.xy)*uField.z + 0.5; return (uField.w > 0.0 && f.x > 0.0 && f.y > 0.0 && f.x < 1.0 && f.y < 1.0) ? textureLod(tField, f, 0.0) : vec4(0.0); }
`;

// Wraps three's direct light so that light bleeds past the terminator and shines through thin parts.
const SCATTER = `
void RE_Direct_Scatter(const in IncidentLight L, const in vec3 P, const in vec3 N, const in vec3 V, const in vec3 CN, const in PhysicalMaterial m, inout ReflectedLight out_) {
  RE_Direct_Physical(L, P, N, V, CN, m, out_);
  float nl = dot(N, L.direction);
  vec3 wrap = clamp((vec3(nl) + gScatter) / (1.0 + gScatter), 0.0, 1.0);
  wrap = wrap*wrap*(3.0 - 2.0*wrap)*0.5 + wrap*0.5;
  vec3 bleed = max(wrap - clamp(nl, 0.0, 1.0), 0.0);
  vec3 H = normalize(L.direction + N*0.4);
  float back = pow(clamp(dot(V, -H), 0.0, 1.0), 4.0)*gThrough + clamp(-nl, 0.0, 1.0)*gThrough*0.35;
  out_.directDiffuse += L.color*m.diffuseContribution*RECIPROCAL_PI*(bleed + back*min(gScatter*2.0, vec3(1.0)));
}
#undef RE_Direct
#define RE_Direct RE_Direct_Scatter
`;

/** Adds scattering and relief self-shadowing to a standard material's fragment shader. */
export function litShader(fs, scatter) {
  if (scatter) fs = fs.replace('#include <lights_physical_pars_fragment>', '#include <lights_physical_pars_fragment>\n' + SCATTER);
  const begin = THREE.ShaderChunk.lights_fragment_begin.replace('getDirectionalLightInfo( directionalLight, directLight );', 'getDirectionalLightInfo( directionalLight, directLight ); directLight.color *= gSunVis;');
  return fs.replace('#include <lights_fragment_begin>', begin);
}

/** Indirect bounce, to follow lights_fragment_maps. Needs wN (world normal), wP (world position) and fld. */
export const BOUNCE = `
{ float down = clamp(0.55 - 0.6*wN.y, 0.0, 1.0);
  float nearG = 1.0 - smoothstep(0.0, 9.0, wP.y)*0.6;
  irradiance += uBounce*down*nearG;
  irradiance += uFill*clamp(dot(wN, uFillW)*0.6 + 0.4, 0.0, 1.0);
  irradiance += fld.rgb*(1.0 - smoothstep(0.5, 6.0, wP.y))*(0.65 - 0.35*wN.y)*uField.w; }
`;

/** Fill for faces near the camera, from above and to one side of the lens. */
export const KEY = `
if (uKeyC.r > 0.0) { float kd = clamp(dot(normal, normalize(vec3(-0.55, 0.45, 0.7)))*0.7 + 0.3, 0.0, 1.0);
  reflectedLight.directDiffuse += uKeyC*material.diffuseContribution*kd*kd*(1.0 - smoothstep(4.0, 9.0, vViewPosition.z)); }
`;

/** Rim light from behind the subject, opposite the camera and off to one side. */
export const rim = k => `
{ vec3 rv = normalize(vViewPosition); float fr = 1.0 - clamp(dot(normal, rv), 0.0, 1.0);
  vec3 rd = normalize(vec3(0.55, 0.6, -0.6)); float side = 0.35 + 0.65*clamp(dot(nonPerturbedNormal, rd) + 0.3, 0.0, 1.0) + 0.3*clamp(-nonPerturbedNormal.x, 0.0, 1.0);
  float rr = smoothstep(0.5, 1.0, fr)*side;
  reflectedLight.directDiffuse += uRimC*rr*${k.toFixed(2)}*(0.25 + material.diffuseContribution*1.5); }
`;
