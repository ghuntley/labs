// Uniforms shared by every material of one renderer, and the height fog laid into three's chunks.
import * as THREE from '../vendor/three.js';
import { RIG_N } from './glsl2.js';

export const U = v => ({ value: v });
const V3 = (x = 0, y = 0, z = 0) => U(new THREE.Vector3(x, y, z));
const V4 = (x = 0, y = 0, z = 0, w = 0) => U(new THREE.Vector4(x, y, z, w));
const C = (r = 0, g = 0, b = 0) => U(new THREE.Color(r, g, b));

export function solid(r, g, b, a = 255, srgb = false) {
  const t = new THREE.DataTexture(new Uint8Array([r, g, b, a]), 1, 1);
  t.wrapS = t.wrapT = THREE.RepeatWrapping; if (srgb) t.colorSpace = THREE.SRGBColorSpace; t.needsUpdate = true; return t;
}
export function blank3() { const t = new THREE.Data3DTexture(new Uint8Array([0, 0, 0, 255]), 1, 1, 1); t.needsUpdate = true; return t; }
export function blankArray() {
  const t = new THREE.DataArrayTexture(new Uint8Array([128, 0, 128, 255, 128, 128, 128, 255, 128, 128, 128, 255]), 1, 1, 3); t.needsUpdate = true; return t;
}

export function makeShared() {
  return {
    uTime: U(0), uWet: U(0), uRain: U(0), uNight: U(1),
    uSunDir: V3(0, 1, 0), uSunCol: C(), uAmbCol: C(0.1, 0.1, 0.1), uAmbient: C(0.05, 0.05, 0.05), uFogCol: C(), uFog: V4(0, 0.05, 0, 0),
    uWind: U(new THREE.Vector2(0.6, 0.2)), uExposure: U(1), uNoise: U(null),
    uWear: V4(0.5, 0, 0, 0), uOn: V4(1, 0.85, 1, 1), uOn2: V4(1, 1, 0, 0),
    tWear: U(blankArray()),
    tLights: U(null), uGrid: V4(1, 1, 1, 1), uGridZ: V4(0.5, 0.2, 1, 1), uFall: V4(1.8, 0.35, 0, 0),
    uSpotG: U([new THREE.Vector4(), new THREE.Vector4(), new THREE.Vector4(), new THREE.Vector4()]),
    uKey: V4(0, 0, 0, 0),
    uRim: V4(), uStreak: V3(0.5, 0.004, 0.25), uFillL: V4(),
    tVol: U(blank3()), uVolLo: V3(), uVolK: V3(1, 1, 1), uVolP: V4(4, 0.3, 1, 0),
    uSkyAmb: C(), uGndAmb: C(), uBounce: C(), uInd: V4(1, 1, 0, 0),
    uProbe: V4(), uProbeLo: V3(), uProbeHi: V3(1, 1, 1), uProbeE: V3(1, 1, 1),
    tRefl: U(null), uReflM: U(new THREE.Matrix4()), uReflP: V4(0, 1, 0, 0), uReflK: V4(),
    uTaa: V4(0, 0, 0, 0), uShape: V4(0, 0, 0, 0), tShade: U(null), uRig: U(Array.from({ length: RIG_N }, () => new THREE.Vector4())),
    gFogX: V4(0, 0.05, 0, 0), gFogSun: C(), gFogDir: V3(0, 1, 0),
  };
}

// Height fog. gFogX: base height, falloff per metre, even haze per metre, 1 + ceiling (0 = not linked: stock fog).
export const FOG_FN = `
float gFogAmount(vec3 ray, float density, vec4 X){
  float d = length(ray); float ry = ray.y / max(d, 1e-4);
  float b = max(X.y, 1e-4); float h0 = max(cameraPosition.y - X.x, -20.0);
  float k = clamp(ry * b * d, -30.0, 30.0);
  float integ = abs(k) > 1e-3 ? (1.0 - exp(-k)) / k : 1.0;
  float f = 1.0 - exp(-(density * exp(-b * h0) * integ + X.z) * d);
  return min(f, X.w - 1.0);
}`;

let installed = false;

export function installFog() {
  if (installed) return; installed = true;
  const S = THREE.ShaderChunk;
  S.fog_pars_vertex = '#ifdef USE_FOG\nvarying float vFogDepth; varying vec3 vFogRay;\n#endif';
  S.fog_vertex = '#ifdef USE_FOG\nvFogDepth = - mvPosition.z; vFogRay = (vec4(mvPosition.xyz, 0.0) * viewMatrix).xyz;\n#endif';
  S.fog_pars_fragment += `\n#ifdef USE_FOG\nvarying vec3 vFogRay; uniform vec4 gFogX; uniform vec3 gFogSun; uniform vec3 gFogDir;\n${FOG_FN}\n#endif`;
  S.fog_fragment = `#ifdef USE_FOG
#ifdef FOG_EXP2
if (gFogX.w > 0.5) {
  float fogFactor = gFogAmount(vFogRay, fogDensity, gFogX);
  #ifdef G_FOG_ADD
  gl_FragColor.rgb *= 1.0 - fogFactor;
  #else
  float fs = pow(max(dot(normalize(vFogRay + vec3(0.0, 1e-5, 0.0)), gFogDir), 0.0), 6.0);
  gl_FragColor.rgb = mix(gl_FragColor.rgb, fogColor + gFogSun * fs, fogFactor);
  #endif
} else {
  float fogFactor = 1.0 - exp(-fogDensity * fogDensity * vFogDepth * vFogDepth);
  gl_FragColor.rgb = mix(gl_FragColor.rgb, fogColor, fogFactor);
}
#else
float fogFactor = smoothstep(fogNear, fogFar, vFogDepth);
gl_FragColor.rgb = mix(gl_FragColor.rgb, fogColor, fogFactor);
#endif
#endif`;
}
