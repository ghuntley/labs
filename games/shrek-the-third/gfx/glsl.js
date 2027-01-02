// Shared GLSL.
import * as THREE from '../vendor/three.module.min.js';

export const COMMON = /* glsl */`
#ifndef S3_COMMON
#define S3_COMMON
#define S3PI 3.14159265
float sat(float x){ return clamp(x, 0., 1.); }
vec3 sat3(vec3 x){ return clamp(x, 0., 1.); }
float luma(vec3 c){ return dot(c, vec3(.2126, .7152, .0722)); }
float ign(vec2 p){ return fract(52.9829189 * fract(dot(p, vec2(.06711056, .00583715)))); }
float hash12(vec2 p){ vec3 p3 = fract(vec3(p.xyx) * .1031); p3 += dot(p3, p3.yzx + 33.33); return fract((p3.x + p3.y) * p3.z); }
float hash13(vec3 p3){ p3 = fract(p3 * .1031); p3 += dot(p3, p3.zyx + 31.32); return fract((p3.x + p3.y) * p3.z); }
vec3 hash33(vec3 p3){ p3 = fract(p3 * vec3(.1031, .1030, .0973)); p3 += dot(p3, p3.yxz + 33.33); return fract((p3.xxy + p3.yxx) * p3.zyx); }
#endif
`;

export const FSQ_VERT = /* glsl */`varying vec2 vUv; void main(){ vUv = position.xy * .5 + .5; gl_Position = vec4(position.xy, 0., 1.); }`;

// Height fog with sun in-scattering. uFogP: density, falloff, base height, max. uFogQ: start distance.
export const FOG = /* glsl */`
uniform vec3 uFogC, uFogS, uSunD; uniform vec4 uFogP; uniform float uFogStart;
float fogAmt(vec3 wp){
  vec3 d = wp - cameraPosition; float L = length(d);
  float k = uFogP.y; float h0 = clamp((cameraPosition.y - uFogP.z) * k, -2., 20.); float dy = clamp(d.y * k, -12., 40.);
  float integ = abs(dy) > 1e-3 ? (1. - exp(-dy)) / dy : 1.;
  return min(1. - exp(-max(uFogP.x * exp(-h0) * integ * max(L - uFogStart, 0.), 0.)), uFogP.w);
}
vec3 fogCol(vec3 rd){ float s = max(dot(rd, uSunD), 0.); return uFogC + uFogS * (pow(s, 6.) * .7 + pow(s, 32.) * .6); }
vec3 applyFog(vec3 c, vec3 wp){ return mix(c, fogCol(normalize(wp - cameraPosition)), fogAmt(wp)); }
`;

// Silhouette parallax occlusion mapping. The caller defines float pomH(vec2 uv): 1 at the shell, 0 at full depth.
// uPom: most steps, reach in metres, shadow steps, shadow strength.
export const POM = /* glsl */`
float pomMarch(vec2 uv, vec2 duv, float c, float q, float D, float tEnd, bool open, float steps, out float hit){
  float dt = tEnd / steps, t0 = 0., g0 = (1. - pomH(uv)) * D, t = 0.;
  hit = 0.;
  if (g0 <= D * .004) return 0.;
  for (int i = 1; i <= POM_MAX; i++) {
    if (float(i) > steps) break;
    t = dt * float(i);
    float g = (1. - pomH(uv + duv * t)) * D - (c * t - q * t * t);
    if (g <= 0.) {
      float t1 = t, g1 = g;
      #if POM_MAX >= 14
      for (int j = 0; j < 3; j++) {
        float tm = .5 * (t0 + t1), gm = (1. - pomH(uv + duv * tm)) * D - (c * tm - q * tm * tm);
        if (gm > 0.) { t0 = tm; g0 = gm; } else { t1 = tm; g1 = gm; }
      }
      #endif
      t = mix(t0, t1, clamp(g0 / max(g0 - g1, 1e-6), 0., 1.));
      hit = clamp((c * t - q * t * t) / D, 0., 1.);
      return t;
    }
    t0 = t; g0 = g;
  }
  if (open) return -1.;
  hit = clamp((c * tEnd - q * tEnd * tEnd) / D, 0., 1.);
  return tEnd;
}
float pomSpan(float c, float q, float D, inout bool open){
  if (q < 1e-4) return D / c;
  float disc = c * c - 4. * q * D;
  if (disc <= 0.) { open = true; return c / q; }
  return 2. * D / (c + sqrt(disc));
}
float pomShadow(vec2 uv, vec2 duv, float c, float D, float hit){
  #if POM_SH > 0
  if (hit < .03) return 1.;
  float d0 = hit * D, span = min(d0 / max(c, .12), D * 6.), occ = 0.;
  for (int i = 1; i <= POM_SH; i++) {
    float f = float(i) / float(POM_SH), t = span * f, d = d0 * (1. - f);
    occ = max(occ, (d - (1. - pomH(uv + duv * t)) * D) / D * (1. - f * .6));
  }
  return 1. - smoothstep(0., .22, occ) * uPom.w;
  #else
  return 1.;
  #endif
}
float pomSteps(float c, float px){ return floor(clamp(mix(uPom.x, uPom.x * .4, c), 4., max(4., min(uPom.x, px * 1.5)))); }
`;

export const glf = v => { const s = String(+(+v).toFixed(5)); return /[.e]/.test(s) ? s : s + '.0'; };

let fsq;
export function fullscreen(renderer) {
  if (!fsq) {
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.BufferAttribute(new Float32Array([-1, -1, 0, 3, -1, 0, -1, 3, 0]), 3));
    const mesh = new THREE.Mesh(g); mesh.frustumCulled = false; fsq = { mesh, cam: new THREE.Camera() };
  }
  return (mat, target) => { fsq.mesh.material = mat; renderer.setRenderTarget(target); renderer.render(fsq.mesh, fsq.cam); };
}
export const pass = (frag, uniforms, extra = {}) => new THREE.ShaderMaterial({ vertexShader: FSQ_VERT, fragmentShader: `precision highp float; varying vec2 vUv;\n${COMMON}\n${frag}`, uniforms, depthTest: false, depthWrite: false, ...extra });
