// One lighting model for the whole scene.
import * as THREE from 'three';

export const U = {
  uSunDir: { value: new THREE.Vector3(0.4, 0.8, 0.3).normalize() },
  uSunCol: { value: new THREE.Color(1, 1, 1) },
  uSkyCol: { value: new THREE.Color(0.6, 0.6, 0.7) },
  uGndCol: { value: new THREE.Color(0.3, 0.25, 0.25) },
  uFogCol: { value: new THREE.Color(0.8, 0.78, 0.78) },
  uFogSun: { value: new THREE.Color(1, 0.9, 0.8) },
  uFog: { value: new THREE.Vector4(0.004, 20, 0.9, 0) }, // density, start, max, height falloff
  uTime: { value: 0 },
  uNight: { value: 0 },
  uShadowK: { value: 0.7 },
  uRefl: { value: new THREE.Color(0.9, 0.9, 0.95) },
  uReflLow: { value: new THREE.Color(0.2, 0.18, 0.18) },
  uWind: { value: 1 },
  uDirect: { value: 0 },
  uLamps: { value: Array.from({ length: 6 }, () => new THREE.Vector4(0, -100, 0, 0)) },
  uLampCol: { value: Array.from({ length: 6 }, () => new THREE.Vector3()) },
};

export const LIGHT_GLSL = /* glsl */`
uniform vec3 uSunDir, uSunCol, uSkyCol, uGndCol, uFogCol, uFogSun, uRefl, uReflLow;
uniform vec4 uFog;
uniform float uTime, uNight, uShadowK, uDirect;
uniform vec4 uLamps[6];
uniform vec3 uLampCol[6];
vec3 ambientAt(vec3 n) { return mix(uGndCol, uSkyCol, n.y * 0.5 + 0.5); }
vec3 fogAt(vec3 col, vec3 wp) {
  vec3 d = wp - cameraPosition;
  float l = length(d);
  float f = 1.0 - exp(-max(l - uFog.y, 0.0) * uFog.x);
  f = min(f, uFog.z);
  float s = max(dot(d / max(l, 0.001), uSunDir), 0.0);
  vec3 fc = mix(uFogCol, uFogSun, pow(s, 6.0) * 0.7);
  return mix(col, fc, f);
}
vec3 lampsAt(vec3 wp, vec3 n) {
  vec3 acc = vec3(0.0);
  for (int i = 0; i < 6; i++) {
    vec4 L = uLamps[i];
    if (L.w <= 0.0) continue;
    vec3 d = L.xyz - wp;
    float r = length(d);
    float a = clamp(1.0 - r / L.w, 0.0, 1.0);
    acc += uLampCol[i] * a * a * (0.35 + 0.65 * max(dot(n, d / max(r, 0.01)), 0.0));
  }
  return acc;
}
vec3 outC(vec3 c) {
  if (uDirect <= 0.0) return c;
  c = max(c * uDirect, 0.0);
  c = clamp((c * (2.51 * c + 0.03)) / (c * (2.43 * c + 0.59) + 0.14), 0.0, 1.0);
  return pow(c, vec3(1.0 / 2.2));
}
vec3 envAt(vec3 r) {
  float h = r.y;
  vec3 c = mix(uReflLow, uRefl, smoothstep(-0.05, 0.25, h));
  c += uRefl * 0.25 * smoothstep(0.3, 0.9, h);
  return c;
}
`;

const VERT_HEAD = /* glsl */`
#include <common>
#include <skinning_pars_vertex>
#include <shadowmap_pars_vertex>
varying vec3 vW; varying vec3 vN; varying vec3 vC; varying vec2 vUv; varying vec4 vM;
attribute vec4 amat;
uniform float uTime, uWind;
`;
const FRAG_HEAD = /* glsl */`
#include <common>
#include <packing>
#include <lights_pars_begin>
#include <shadowmap_pars_fragment>
#include <shadowmask_pars_fragment>
${LIGHT_GLSL}
varying vec3 vW; varying vec3 vN; varying vec3 vC; varying vec2 vUv; varying vec4 vM;
float shadowK() {
  #if defined(USE_SHADOWMAP) && NUM_DIR_LIGHT_SHADOWS > 0
  return mix(1.0, getShadowMask(), uShadowK);
  #else
  return 1.0;
  #endif
}
`;

function make(vs, fs, extra = {}, opts = {}) {
  const uniforms = Object.assign(THREE.UniformsUtils.clone(THREE.UniformsLib.lights), U, extra);
  const m = new THREE.ShaderMaterial({ uniforms, vertexShader: VERT_HEAD + vs, fragmentShader: FRAG_HEAD + fs, lights: true, vertexColors: true, ...opts });
  return m;
}

const stdVert = (pre = '', body = '') => /* glsl */`
${pre}
void main() {
  #include <beginnormal_vertex>
  #include <skinbase_vertex>
  #include <skinnormal_vertex>
  #include <defaultnormal_vertex>
  #include <begin_vertex>
  #include <skinning_vertex>
  vC = color; vUv = uv; vM = amat;
  ${body}
  #include <project_vertex>
  #include <worldpos_vertex>
  #include <shadowmap_vertex>
  vec4 w4 = vec4(transformed, 1.0);
  #ifdef USE_INSTANCING
  w4 = instanceMatrix * w4;
  #endif
  vW = (modelMatrix * w4).xyz;
  vN = normalize((vec4(transformedNormal, 0.0) * viewMatrix).xyz);
}`;

// World surfaces: texture array, per-vertex emissive / gloss / sway.
export function worldMaterial(texArr) {
  return make(stdVert('', `
    if (amat.w > 0.0) {
      float ph = position.x * 0.35 + position.z * 0.27;
      transformed.x += sin(uTime * 1.3 + ph) * amat.w * 0.08 * uWind;
      transformed.z += cos(uTime * 1.1 + ph * 1.3) * amat.w * 0.06 * uWind;
    }`), /* glsl */`
  uniform highp sampler2DArray uTex;
  uniform sampler2D uMacro;
  void main() {
    vec3 n = normalize(vN);
    vec4 t = texture(uTex, vec3(vUv, floor(vM.x + 0.5)));
    float layer = floor(vM.x + 0.5);
    bool fac = (layer > 12.5 && layer < 14.5) || (layer > 18.5 && layer < 19.5) || (layer > 21.5 && layer < 22.5);
    float glass = fac ? step(0.05, t.a) : 0.0;
    vec3 alb = mix(vC * t.rgb, t.rgb * 1.3, glass);
    // Large-scale variation keeps tiled ground from looking tiled.
    if (n.y > 0.7 && layer > 0.5 && layer < 6.5) {
      vec3 mac = texture2D(uMacro, vW.xz * 0.011).rgb;
      alb *= layer < 1.5 ? 0.9 + 0.2 * mac.r : 0.8 + 0.4 * mac.r;
      if (layer < 1.5) alb *= 0.94 + 0.12 * mac.g;
    }
    float sh = shadowK();
    float ndl = max(dot(n, uSunDir), 0.0);
    vec3 col = alb * (ambientAt(n) + uSunCol * ndl * sh + lampsAt(vW, n));
    float gl = fac ? glass * 0.55 : vM.z;
    if (gl > 0.01) {
      vec3 v = normalize(cameraPosition - vW);
      vec3 r = reflect(-v, n);
      float fr = 0.08 + 0.92 * pow(1.0 - max(dot(n, v), 0.0), 4.0);
      col = mix(col, envAt(r), clamp(gl * (0.25 + fr), 0.0, 0.85));
      col += uSunCol * pow(max(dot(r, uSunDir), 0.0), 60.0) * gl * sh;
    }
    // emissive: >0 always on, <0 only at night
    if (fac) col += vec3(1.0, 0.72, 0.4) * smoothstep(0.5, 0.7, t.a) * t.a * uNight * 1.6;
    else if (vM.y >= 0.0) col += alb * vM.y * (1.0 + uNight * 0.8);
    else col += vec3(1.0, 0.75, 0.45) * -vM.y * uNight * 1.3;
    gl_FragColor = vec4(outC(fogAt(col, vW)), 1.0);
  }`, { uTex: { value: texArr.arr }, uMacro: { value: texArr.macro } });
}

// Alpha-tested foliage and decals.
export function cutoutMaterial(tex, { sway = true, side = THREE.DoubleSide, lit = 1 } = {}) {
  return make(stdVert('', sway ? `
    float ph = position.x * 0.4 + position.z * 0.31 + position.y * 0.7;
    transformed += vec3(sin(uTime * 1.4 + ph), sin(uTime * 2.1 + ph * 2.0) * 0.4, cos(uTime * 1.2 + ph)) * amat.w * 0.09 * uWind;` : ''), /* glsl */`
  uniform sampler2D uMap; uniform float uLit;
  void main() {
    vec4 t = texture2D(uMap, vUv);
    if (t.a < 0.42) discard;
    vec3 n = normalize(vN);
    vec3 alb = vC * t.rgb;
    float sh = mix(0.45, 1.0, shadowK());
    float ndl = clamp(dot(n, uSunDir) * 0.5 + 0.5, 0.0, 1.0) * 0.8;
    vec3 v = normalize(cameraPosition - vW);
    float back = pow(max(dot(-v, uSunDir), 0.0), 4.0) * vM.z;
    vec3 col = alb * (ambientAt(n) * uLit + uSunCol * (ndl * sh + back * 0.3 * sh) + lampsAt(vW, n));
    float e = vM.y >= 0.0 ? vM.y : -vM.y * uNight;
    col += alb * e;
    gl_FragColor = vec4(outC(fogAt(col, vW)), 1.0);
  }`, { uMap: { value: tex }, uLit: { value: lit } }, { side });
}

// Signage atlas.
export function signMaterial(tex) {
  return make(stdVert(), /* glsl */`
  uniform sampler2D uMap;
  void main() {
    vec4 t = texture2D(uMap, vUv);
    if (t.a < 0.4) discard;
    vec3 n = normalize(vN);
    if (!gl_FrontFacing) n = -n;
    vec3 alb = vC * t.rgb;
    float sh = shadowK();
    float ndl = max(dot(n, uSunDir), 0.0);
    vec3 col = alb * (ambientAt(n) + uSunCol * ndl * sh + lampsAt(vW, n));
    float e = vM.y >= 0.0 ? vM.y * (1.0 + uNight) : -vM.y * (0.15 + uNight);
    col = mix(col, alb * (1.0 + e), clamp(e, 0.0, 1.0) * 0.8) + alb * max(e - 1.0, 0.0);
    gl_FragColor = vec4(outC(fogAt(col, vW)), 1.0);
  }`, { uMap: { value: tex } }, { side: THREE.DoubleSide });
}

// Characters and props: soft wrapped light, rim, optional texture.
export function actorMaterial({ map = null, rim = 0.35, wrapK = 0.35, skin = 0 } = {}) {
  return make(stdVert('', `
    #ifdef USE_INSTANCING_COLOR
    vC *= mix(vec3(1.0), instanceColor, step(0.5, amat.x));
    #endif`), /* glsl */`
  uniform sampler2D uMap; uniform float uHasMap, uRim, uWrap, uFlash, uAlpha, uSkin;
  uniform vec3 uTint, uFlashCol;
  void main() {
    vec3 n = normalize(vN);
    if (!gl_FrontFacing) n = -n;
    vec3 alb = vC * uTint;
    if (uHasMap > 0.5) alb *= texture2D(uMap, vUv).rgb;
    vec3 v = normalize(cameraPosition - vW);
    float sh = shadowK();
    float d = dot(n, uSunDir);
    float ndl = clamp((d + uWrap) / (1.0 + uWrap), 0.0, 1.0);
    vec3 diff = uSunCol * ndl * sh;
    // warm bleed across the terminator on skin
    float sk = uSkin * vM.x;
    diff += uSunCol * vec3(0.35, 0.08, 0.03) * sk * smoothstep(-0.5, 0.1, d) * (1.0 - smoothstep(0.1, 0.6, d)) * sh;
    vec3 col = alb * (ambientAt(n) + diff + lampsAt(vW, n));
    float nv = max(dot(n, v), 0.0);
    float fr = pow(1.0 - nv, 3.0);
    col += (uSkyCol * 0.9 + uSunCol * 0.25) * fr * uRim * (0.4 + 0.6 * (n.y * 0.5 + 0.5)) * (0.5 + alb);
    vec3 r = reflect(-v, n);
    float gl = vM.z;
    if (gl > 0.01) {
      float f2 = 0.06 + 0.94 * pow(1.0 - nv, 4.0);
      col = mix(col, envAt(r) * (0.6 + 0.4 * sh), clamp(gl * (0.1 + f2 * 0.7), 0.0, 0.7));
      col += uSunCol * pow(max(dot(r, uSunDir), 0.0), mix(12.0, 90.0, gl)) * gl * 1.2 * sh;
    }
    col += alb * vM.y * (1.0 + uNight);
    col = mix(col, uFlashCol, uFlash);
    gl_FragColor = vec4(outC(fogAt(col, vW)), uAlpha);
  }`, {
    uMap: { value: map }, uHasMap: { value: map ? 1 : 0 }, uRim: { value: rim }, uWrap: { value: wrapK }, uSkin: { value: skin },
    uFlash: { value: 0 }, uAlpha: { value: 1 }, uTint: { value: new THREE.Color(1, 1, 1) }, uFlashCol: { value: new THREE.Color(1, 1, 1) },
  });
}
export { make as makeMaterial, stdVert };
