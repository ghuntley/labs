// GLSL shared by the sky, water and post passes.

export const COMMON = /* glsl */`
#define PI 3.14159265
float sat(float x){ return clamp(x, 0., 1.); }
vec3 sat3(vec3 x){ return clamp(x, 0., 1.); }
float luma(vec3 c){ return dot(c, vec3(.2126, .7152, .0722)); }
float ign(vec2 p){ return fract(52.9829189 * fract(dot(p, vec2(.06711056, .00583715)))); }
float hash12(vec2 p){ vec3 p3 = fract(vec3(p.xyx) * .1031); p3 += dot(p3, p3.yzx + 33.33); return fract((p3.x + p3.y) * p3.z); }
float hash13(vec3 p3){ p3 = fract(p3 * .1031); p3 += dot(p3, p3.zyx + 31.32); return fract((p3.x + p3.y) * p3.z); }
vec3 hash33(vec3 p3){ p3 = fract(p3 * vec3(.1031, .1030, .0973)); p3 += dot(p3, p3.yxz + 33.33); return fract((p3.xxy + p3.yxx) * p3.zyx); }
`;
// Microfacet specular: GGX distribution, Smith visibility, Schlick Fresnel.
export const BRDF = /* glsl */`
vec3 ggx(vec3 N, vec3 V, vec3 L, float rough, vec3 f0){
  vec3 H = normalize(V + L);
  float nl = max(dot(N, L), 0.), nv = max(dot(N, V), 1e-3), nh = max(dot(N, H), 0.), vh = max(dot(V, H), 0.);
  float a = rough * rough, a2 = a * a, d = nh * nh * (a2 - 1.) + 1.;
  float D = a2 / (3.14159265 * d * d);
  float vis = .5 / max(nl * sqrt(nv * nv * (1. - a2) + a2) + nv * sqrt(nl * nl * (1. - a2) + a2), 1e-4);
  vec3 F = f0 + (1. - f0) * pow(1. - vh, 5.);
  return D * vis * F * nl;
}
`;
export const FSQ_VERT = 'varying vec2 vUv; void main(){ vUv = position.xy * .5 + .5; gl_Position = vec4(position.xy, 0., 1.); }';
