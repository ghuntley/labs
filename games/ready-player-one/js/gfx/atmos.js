// Shared atmosphere: height fog with sun in-scattering, patched into every lit material.
import * as THREE from 'three';

export const atmos = {
  uSunDir: { value: new THREE.Vector3(0, 1, 0) },
  uSunCol: { value: new THREE.Color(1, 0.8, 0.6) },
  uFogCol: { value: new THREE.Color(0.5, 0.4, 0.35) },
  uFog: { value: new THREE.Vector4(0.006, 0.045, 0, 0.85) }, // density, height falloff, base, max
};

// Lamps (marked by a decay of 1.5) fall off gently up close, so a bulb near a ceiling leaves no hot spot.
THREE.ShaderChunk.lights_pars_begin = THREE.ShaderChunk.lights_pars_begin.replace('float distanceFalloff = 1.0 / max( pow( lightDistance, decayExponent ), 0.01 );',
  'float distanceFalloff = 1.0 / max( pow( lightDistance, decayExponent ), 0.01 );\n\tif ( decayExponent == 1.5 ) distanceFalloff = 1.5 / pow( lightDistance * lightDistance + 5.0, 0.8 );');
THREE.ShaderChunk.fog_pars_vertex = '#ifdef USE_FOG\nvarying vec3 vFogW;\n#endif';
THREE.ShaderChunk.fog_vertex = '#ifdef USE_FOG\nvFogW = transpose(mat3(viewMatrix)) * (mvPosition.xyz - viewMatrix[3].xyz);\n#endif';
THREE.ShaderChunk.fog_pars_fragment = `#ifdef USE_FOG
varying vec3 vFogW; uniform vec3 fogColor; uniform vec3 uSunDir, uSunCol, uFogCol; uniform vec4 uFog;
#ifdef FOG_EXP2
uniform float fogDensity;
#else
uniform float fogNear, fogFar;
#endif
#endif`;
export const FOG_GLSL = `
vec4 atmosFog(vec3 w, vec3 cam) {
  vec3 d = w - cam; float L = length(d); vec3 v = d / max(L, 1e-3);
  float k = uFog.y, h0 = max(cam.y - uFog.z, 0.0), dy = d.y * k;
  float integ = abs(dy) > 1e-3 ? (1.0 - exp(-dy)) / dy : 1.0;
  float amt = uFog.x * exp(-h0 * k) * integ * L + uFog.x * 0.12 * L;
  float f = min(1.0 - exp(-max(amt, 0.0)), uFog.w);
  float s = max(dot(v, uSunDir), 0.0);
  vec3 c = uFogCol + uSunCol * (pow(s, 6.0) * 0.35 + pow(s, 32.0) * 0.4);
  return vec4(c, f);
}`;
// One NaN or infinite pixel would spread through bloom, so test the exponent bits.
export const FINITE_GLSL = `
vec3 finite3(vec3 c, vec3 alt) {
  uvec3 e = floatBitsToUint(c) & uvec3(0x7f800000u);
  return any(equal(e, uvec3(0x7f800000u))) ? alt : clamp(c, 0.0, 1000.0);
}`;
THREE.ShaderChunk.fog_pars_fragment = THREE.ShaderChunk.fog_pars_fragment.replace('#endif\n#endif', '#endif\n' + FOG_GLSL + '\n#endif');
THREE.ShaderChunk.fog_fragment = '#ifdef USE_FOG\n{ vec4 fg = atmosFog(vFogW, cameraPosition); gl_FragColor.rgb = mix(gl_FragColor.rgb, fg.rgb, fg.a); }\n#endif';

/** Give a built-in material the shared atmosphere, plus optional extra patching. */
export function patch(mat, key = '', fn = null) {
  const prev = mat.onBeforeCompile;
  const hadPrev = Object.prototype.hasOwnProperty.call(mat, 'onBeforeCompile');
  const prevKey = hadPrev ? mat.customProgramCacheKey() : '';
  mat.onBeforeCompile = (sh, r) => {
    if (hadPrev) prev.call(mat, sh, r);
    Object.assign(sh.uniforms, atmos);
    if (fn) fn(sh);
  };
  mat.customProgramCacheKey = () => prevKey + '|atmos|' + key;
  return mat;
}

export const shared = {
  uRim: { value: new THREE.Color(0.5, 0.6, 0.8) },
  uRimDir: { value: new THREE.Vector3(0, 0.5, -1).normalize() },
  uTime: { value: 0 },
  uKey: { value: new THREE.Color(0.3, 0.3, 0.3) },
  uWind: { value: 1 },
};
