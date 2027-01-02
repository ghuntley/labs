// Help for particle and effect shaders: scene light, sun shadow, fog and scene depth.
import * as THREE from '../vendor/three.module.min.js';
import { U, GLSL_UNIFORMS, GLSL_FOG } from './shared.js';

export const FX_LAYER = 8;
const LAMPS = 4;
const u = value => ({ value });

export const FX_U = {
  ...U,
  s2ShadowMap: u(null), s2ShadowM: u(new THREE.Matrix4()), s2ShadowMap2: u(null), s2ShadowM2: u(new THREE.Matrix4()),
  s2Fx: u(new THREE.Vector4()),     // has near map, has far map, shadow strength, 1 when fog is the shader's own job
  s2Depth: u(null), s2View: u(new THREE.Vector4(1, 1, 0.1, 0)), // 1/size, near, far (0: no depth)
  s2Lamp: u(Array.from({ length: LAMPS }, () => new THREE.Vector4())), s2LampC: u(Array.from({ length: LAMPS }, () => new THREE.Color())),
};

// Usable in vertex and fragment shaders alike.
export const GLSL_FX = /* glsl */`${GLSL_UNIFORMS}
#ifndef S2_FX
#define S2_FX
uniform sampler2D s2ShadowMap, s2ShadowMap2, s2Depth;
uniform mat4 s2ShadowM, s2ShadowM2;
uniform vec4 s2Fx, s2View;
uniform vec4 s2Lamp[${LAMPS}]; uniform vec3 s2LampC[${LAMPS}];
float s2Unpack(vec4 v){ return dot(v, vec4(1., 1. / 256., 1. / 65536., 1. / 16777216.) * (255. / 256.)); }
// 1 in sunlight, 0 in shadow, at a world position.
float s2ShadowAt(vec3 w){
  float v = 1.;
  vec3 s = (s2ShadowM * vec4(w, 1.)).xyz;
  if (s2Fx.x > 0. && s.x > 0. && s.y > 0. && s.x < 1. && s.y < 1. && s.z < 1.) v = step(s.z - .001, s2Unpack(textureLod(s2ShadowMap, s.xy, 0.)));
  else if (s2Fx.y > 0.) { s = (s2ShadowM2 * vec4(w, 1.)).xyz; if (s.x > 0. && s.y > 0. && s.x < 1. && s.y < 1. && s.z < 1.) v = step(s.z - .001, s2Unpack(textureLod(s2ShadowMap2, s.xy, 0.))); }
  return mix(1., v, s2Fx.z);
}
// Light arriving at a world position, to multiply with an albedo. n may be vec3(0) for a puff lit from all round.
vec3 s2LightAt(vec3 w, vec3 n){
  bool puff = dot(n, n) < .01;
  vec3 c = s2Ambient * (puff ? 1. : .8 + .3 * n.y) + s2Bounce * (puff ? .3 : clamp(.55 - n.y * .55, 0., 1.));
  c += s2SunColor * .3183 * (puff ? .5 : clamp(dot(n, s2SunDir), 0., 1.)) * s2ShadowAt(w);
  for (int i = 0; i < ${LAMPS}; i++) {
    vec4 L = s2Lamp[i]; if (L.w <= 0.) continue;
    vec3 d = L.xyz - w; float r = length(d), k = clamp(1. - (r / L.w) * (r / L.w), 0., 1.);
    c += s2LampC[i] * .3183 * k * k / (r * r + .8) * (puff ? .6 : clamp(dot(n, d / max(r, 1e-3)), 0., 1.));
  }
  return c;
}
${GLSL_FOG}
// Fog between the camera and a world position: rgb colour, a amount. Zero when the renderer applies fog afterwards.
vec4 s2FogAt(vec3 w){
  if (s2Fx.w <= 0. || s2Fog.a <= 0.) return vec4(0.);
  vec3 d = w - cameraPosition; float l = length(d); d /= max(l, 1e-4);
  return vec4(s2FogColor(d, s2Fog.rgb, s2FogSun, s2SunDir), s2FogAmount(cameraPosition, d, l, s2Fog, s2FogP));
}
vec3 s2ApplyFog(vec3 c, vec3 w){ vec4 f = s2FogAt(w); return mix(c, f.rgb, f.a); }
#endif
`;

export const GLSL_FX_DEPTH = /* glsl */`
// Distance from the camera plane to the scene behind this pixel (effects layer only).
float s2SceneDepth(){
  if (s2View.w <= 0.) return 1e5;
  float z = textureLod(s2Depth, gl_FragCoord.xy * s2View.xy, 0.).x * 2. - 1., n = s2View.z, f = s2View.w;
  return 2. * n * f / (f + n - z * (f - n));
}
// 0 where the pixel is hidden, rising to 1 over \`soft\` metres in front of the scene. depth = distance of this pixel from the camera plane.
float s2Soft(float depth, float soft){ return clamp((s2SceneDepth() - depth) / max(soft, 1e-3), 0., 1.); }
`;

export function fxUpdate(shadows, pool, look) {
  const a = shadows.sun, b = shadows.far, s0 = a.castShadow && a.shadow.map, s1 = b.castShadow && b.parent && b.shadow.map;
  FX_U.s2ShadowMap.value = s0 ? a.shadow.map.texture : null; FX_U.s2ShadowMap2.value = s1 ? b.shadow.map.texture : null;
  if (s0) FX_U.s2ShadowM.value.copy(a.shadow.matrix); if (s1) FX_U.s2ShadowM2.value.copy(b.shadow.matrix);
  FX_U.s2Fx.value.set(s0 ? 1 : 0, s1 ? 1 : 0, look.shadow, 0);
  let i = 0;
  for (const s of pool.slots) {
    if (i >= LAMPS) break; if (s.spot || s.l.intensity <= 0) continue;
    FX_U.s2Lamp.value[i].set(s.l.position.x, s.l.position.y, s.l.position.z, s.l.distance); FX_U.s2LampC.value[i].copy(s.l.color).multiplyScalar(s.l.intensity); i++;
  }
  for (; i < LAMPS; i++) FX_U.s2Lamp.value[i].w = 0;
}

// Moves an object and everything under it onto the effects layer and sets blending to suit it.
const KEEP = ['transparent', 'depthTest', 'depthWrite', 'blending', 'blendEquation', 'blendSrc', 'blendDst', 'blendSrcAlpha', 'blendDstAlpha'];
const kept = new WeakMap();
export function fromFxLayer(obj) {
  obj.traverse(n => { n.layers.set(0); for (const m of [].concat(n.material || [])) if (kept.has(m)) { Object.assign(m, kept.get(m)); kept.delete(m); m.needsUpdate = true; } });
}
export function toFxLayer(obj) {
  obj.traverse(n => {
    n.layers.set(FX_LAYER);
    for (const m of [].concat(n.material || [])) {
      if (kept.has(m)) continue;
      kept.set(m, Object.fromEntries(KEEP.map(k => [k, m[k]])));
      m.transparent = true; m.depthTest = false; m.depthWrite = false; m.needsUpdate = true;
      const add = m.blending === THREE.AdditiveBlending, pre = m.premultipliedAlpha;
      if (m.blending === THREE.CustomBlending) continue;
      Object.assign(m, { blending: THREE.CustomBlending, blendEquation: THREE.AddEquation, blendSrc: pre ? THREE.OneFactor : THREE.SrcAlphaFactor, blendDst: add ? THREE.OneFactor : THREE.OneMinusSrcAlphaFactor,
        blendSrcAlpha: add ? THREE.ZeroFactor : THREE.OneFactor, blendDstAlpha: add ? THREE.OneFactor : THREE.OneMinusSrcAlphaFactor });
    }
  });
  return obj;
}
