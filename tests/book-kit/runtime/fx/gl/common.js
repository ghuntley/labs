import * as THREE from '../../three.gl.js';

export const PREMUL = {
  transparent: true, depthWrite: false, forceSinglePass: true, side: THREE.DoubleSide, blending: THREE.CustomBlending,
  blendEquation: THREE.AddEquation, blendSrc: THREE.OneFactor, blendDst: THREE.OneMinusSrcAlphaFactor,
  blendSrcAlpha: THREE.OneFactor, blendDstAlpha: THREE.OneMinusSrcAlphaFactor,
};

export function tag(o, order = 10) {
  Object.assign(o.userData, { fx: true, noAO: true, noShadow: true, noDepth: true, kit: { noShadow: true, noGI: true, noProbe: true, dynamic: true } });
  o.castShadow = o.receiveShadow = false; o.frustumCulled = false; o.matrixAutoUpdate = false; o.renderOrder = order;
  return o;
}

// Scene depth and colour. uView: 1/w, 1/h, offset x, offset y. uDepth: near, far, mode, has colour.
// mode 0 none, 1 hardware depth, 2 reversed, 3 linear metres, 4 orthographic.
export const SCENE_GLSL = /* glsl */`
uniform highp sampler2D uSceneDepth; uniform highp sampler2D uSceneColor; uniform vec4 uView; uniform vec4 uDepth;
vec2 fxUv() { return (gl_FragCoord.xy - uView.zw) * uView.xy; }
float fxDepthAt(vec2 uv) {
  float d = textureLod(uSceneDepth, uv, 0.0).r, n = uDepth.x, f = uDepth.y;
  if (uDepth.z > 3.5) return n + d * (f - n);
  if (uDepth.z > 2.5) return d;
  if (uDepth.z > 1.5) d = 1.0 - d;
  return n * f / max(f - d * (f - n), 1e-5);
}
float fxSoft(float z, float soft) {
  if (uDepth.z < 0.5 || soft <= 0.0) return 1.0;
  return clamp((fxDepthAt(fxUv()) - z) / soft, 0.0, 1.0);
}`;

// Output for premultiplied colour. When drawing straight to an 8-bit canvas the blend happens
// after tone mapping, so light and coverage are transformed separately.
export const OUT_GLSL = /* glsl */`
vec3 fxTone(vec3 c) {
  c = max(c, vec3(0.0));
  #ifdef TONE_MAPPING
  c = toneMapping(c);
  #endif
  return linearToOutputTexel(vec4(c, 1.0)).rgb;
}
vec4 fxOut(vec3 body, float a, vec3 glow) {
  #ifdef TONE_MAPPING
  vec3 base = vec3(0.05);
  vec3 g = max(fxTone(base + glow) - fxTone(base), 0.0) * 1.15;
  // glow that also covers is shown as its own colour
  float cover = clamp(max(g.r, max(g.g, g.b)), 0.0, 1.0);
  vec3 solid = fxTone(body + glow / max(a, 0.05));
  vec3 mixed = fxTone(body) * a + g;
  return vec4(mix(mixed, solid * a + g * (1.0 - a), a * cover), a);
  #else
  return vec4(linearToOutputTexel(vec4(max(body * a + glow, 0.0), 1.0)).rgb, a);
  #endif
}`;

export const NOISE_GLSL = /* glsl */`
float fxHash(vec2 p) { vec3 q = fract(vec3(p.xyx) * 0.1031); q += dot(q, q.yzx + 33.33); return fract((q.x + q.y) * q.z); }
float fxHash3(vec3 p) { p = fract(p * 0.1031); p += dot(p, p.zyx + 31.32); return fract((p.x + p.y) * p.z); }
float fxNoise3(vec3 p) {
  vec3 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f);
  return mix(mix(mix(fxHash3(i), fxHash3(i + vec3(1, 0, 0)), f.x), mix(fxHash3(i + vec3(0, 1, 0)), fxHash3(i + vec3(1, 1, 0)), f.x), f.y),
             mix(mix(fxHash3(i + vec3(0, 0, 1)), fxHash3(i + vec3(1, 0, 1)), f.x), mix(fxHash3(i + vec3(0, 1, 1)), fxHash3(i + vec3(1, 1, 1)), f.x), f.y), f.z);
}
float fxFbm3(vec3 p) { return fxNoise3(p) * 0.55 + fxNoise3(p * 2.03 + 7.1) * 0.3 + fxNoise3(p * 4.1 + 3.7) * 0.15; }
vec3 fxSafeNorm(vec3 v) { float l = length(v); return l > 1e-6 ? v / l : vec3(0.0, 1.0, 0.0); }`;

export function dataTex(data, w, h, { mips = true, type = THREE.UnsignedByteType, repeat = false } = {}) {
  const t = new THREE.DataTexture(data, w, h, THREE.RGBAFormat, type);
  t.magFilter = THREE.LinearFilter; t.minFilter = mips ? THREE.LinearMipmapLinearFilter : THREE.LinearFilter; t.generateMipmaps = mips;
  if (repeat) t.wrapS = t.wrapT = THREE.RepeatWrapping;
  t.needsUpdate = true; return t;
}
