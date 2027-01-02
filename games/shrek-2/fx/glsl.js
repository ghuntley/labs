// Shader pieces and the material setup shared by every effect batch.
import * as THREE from '../vendor/three.module.min.js';

const u = value => ({ value });

// Uniforms owned by fx. Light and fog come from the renderer when it offers them.
export function shared(R) {
  const G = R.fx?.uniforms || R.uniforms || {};
  const own = {
    tAtlas: u(null), tNoise: u(null),
    uTime: u(0),
    uGain: u(new THREE.Vector4(1, 0.2, 1, 0.2)), // glow gain, floor for lit particles, flash, how much pure light covers
    uCam: u(new THREE.Vector4(0, 0, 0, 1)),    // camera position, tan(fov/2)
  };
  const fallback = {
    s2Time: u(0), s2SunDir: u(new THREE.Vector3(0.4, 0.8, 0.3).normalize()), s2SunColor: u(new THREE.Color(3, 3, 3)), s2Ambient: u(new THREE.Color(0.4, 0.45, 0.5)),
    s2Bounce: u(new THREE.Color(0.1, 0.08, 0.05)), s2Wind: u(new THREE.Vector4(0.8, 0.6, 1, 0)), s2Fill: u(new THREE.Color(0.1, 0.1, 0.1)), s2Air: u(new THREE.Vector4()),
  };
  return { ...fallback, ...G, ...own };
}

const PLAIN = `
uniform vec3 s2SunDir, s2SunColor, s2Ambient, s2Bounce, s2Fill; uniform vec4 s2Wind, s2Air;
float s2ShadowAt(vec3 w){ return 1.; }
vec3 s2LightAt(vec3 w, vec3 n){ return s2Ambient + s2SunColor * .16; }
vec4 s2FogAt(vec3 w){ return vec4(0.); }
float s2SceneDepth(){ return 1e5; }
float s2Soft(float d, float s){ return 1.; }
`;

export const head = R => (R.fx?.glsl || R.glsl?.fx ? R.glsl.fx : PLAIN) + `
uniform sampler2D tAtlas, tNoise; uniform float uTime; uniform vec4 uGain, uCam;
// Light on a particle: the scene's, lifted a little so effects stay readable in the dark.
vec3 fxLight(vec3 w){
#ifdef FX_LIT
  vec3 l = s2LightAt(w, vec3(0.));
#else
  vec3 l = s2Ambient + s2SunColor * .16;
#endif
  float y = dot(l, vec3(.2126, .7152, .0722));
  return l + (s2Fill * .5 + vec3(.5, .5, .55) * .5) * max(uGain.y - y, 0.) * 1.6;
}
`;
export const fragHead = R => (R.fx?.glsl ? R.fx.glsl : PLAIN) + `
uniform sampler2D tAtlas, tNoise; uniform float uTime; uniform vec4 uGain, uCam;
vec3 fxRainbow(float h){ return .5 + .5 * cos(6.2832 * (h + vec3(0., .33, .67))); }
vec3 fxHash(vec2 p){ vec3 q = fract(vec3(p.xyx) * vec3(.1031, .1030, .0973)); q += dot(q, q.yxz + 33.33); return fract((q.xxy + q.yzz) * q.zyx); }
// One layer of twinkling specks, at most one per unit cell. px: size of a pixel in cells.
float fxSpecks(vec2 p, float keep, float px){
  vec2 i = floor(p), f = fract(p); vec3 h = fxHash(i);
  vec2 d = f - (.25 + .5 * h.xy);
  float tw = .55 + .45 * sin(uTime * (6. + 10. * h.z) + h.x * 40.);
  float r = length(d), w = max(.16, min(px, .3));
  return step(h.z, keep) * (smoothstep(w, 0., r) * 1.4 + exp(-r * r * 18.) * .5 * smoothstep(.5, .25, r)) * tw;
}
`;

// Premultiplied output. `add` 1 is pure light, 0 covers what is behind.
export const OUT = `
vec4 fxOut(vec3 c, float a, float add, vec4 fog){
  a = clamp(a, 0., 1.);
  c = mix(c, fog.rgb, fog.a * (1. - add)) * (1. - fog.a * add);
  // light keeps its hue as it brightens, and holds a little colour against bright backgrounds
  float top = max(max(c.r, c.g), c.b);
  if (add > 0. && top > 1.) { vec3 held = c / (1. + (top - 1.) * .45); c = mix(c, mix(held, vec3(top / (1. + (top - 1.) * .45)), clamp((top - 3.) * .12, 0., .5)), add); }
#ifndef FX_LAYER
  // drawn straight to the screen, where stacked light clips to white: keep its hue and lay it on more like paint
  float pk = max(max(c.r, c.g), c.b);
  vec3 e = pow(max(c * 1.6 / (1. + c * 1.3), 0.), vec3(.4545));
  vec3 l = pow(c / max(pk, 1.), vec3(.4545));
  float hot = smoothstep(1.6, 3., pk / max(uGain.x, .1) * .62), la = min(1., a * clamp(pk * 1.5, .5, 1.) * (.85 + .6 * hot));
  return vec4(mix(e * a, l * la * (1. + .5 * hot), add), mix(a, la * (.5 - .4 * hot), add));
#else
  return vec4(c * a, a * (1. - add * (1. - uGain.w)));
#endif
}
`;

export function material(R, U, tier, { vert, frag, defines = {}, side = THREE.DoubleSide }) {
  const d = { ...defines };
  if (tier.lit) d.FX_LIT = 1;
  if (tier.soft) d.FX_SOFT = 1;
  if (tier.layer) d.FX_LAYER = 1;
  const m = new THREE.ShaderMaterial({
    uniforms: U, defines: d, vertexShader: head(R) + vert, fragmentShader: fragHead(R) + OUT + frag,
    transparent: true, depthWrite: false, depthTest: !tier.layer, side, forceSinglePass: true,
    blending: THREE.CustomBlending, blendEquation: THREE.AddEquation, blendSrc: THREE.OneFactor, blendDst: THREE.OneMinusSrcAlphaFactor,
    blendSrcAlpha: THREE.OneFactor, blendDstAlpha: THREE.OneMinusSrcAlphaFactor, fog: false, toneMapped: false,
  });
  m.userData.noshade = true;
  return m;
}
