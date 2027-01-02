// GLSL shared by every lit surface and the sky.

export const COMMON = /* glsl */`
#define PI 3.14159265
float sat(float x){ return clamp(x, 0., 1.); }
float sq(float x){ return x * x; }
// Drop invalid values before they can spread through bloom or the light probe.
bool finite1(float x){ return (floatBitsToUint(x) & 0x7f800000u) != 0x7f800000u; }
vec3 safe3(vec3 c){ return finite1(c.r) && finite1(c.g) && finite1(c.b) ? clamp(c, 0., 2000.) : vec3(0.); }
vec2 safe2(vec2 c, float m){ return finite1(c.x) && finite1(c.y) ? clamp(c, -m, m) : vec2(0.); }
vec3 sat3(vec3 x){ return clamp(x, 0., 1.); }
float luma(vec3 c){ return dot(c, vec3(.2126, .7152, .0722)); }
float ign(vec2 p){ return fract(52.9829189 * fract(dot(p, vec2(.06711056, .00583715)))); }
float hash12(vec2 p){ vec3 p3 = fract(vec3(p.xyx) * .1031); p3 += dot(p3, p3.yzx + 33.33); return fract((p3.x + p3.y) * p3.z); }
float hash13(vec3 p3){ p3 = fract(p3 * .1031); p3 += dot(p3, p3.zyx + 31.32); return fract((p3.x + p3.y) * p3.z); }
vec3 hash33(vec3 p3){ p3 = fract(p3 * vec3(.1031, .1030, .0973)); p3 += dot(p3, p3.yxz + 33.33); return fract((p3.xxy + p3.yxx) * p3.zyx); }
`;
export const FSQ_VERT = `varying vec2 vUv; void main(){ vUv=position.xy*.5+.5; gl_Position=vec4(position.xy,0.,1.); }`;

// The microfacet BRDF for surfaces lit by hand-written shaders, matching three.js's standard
// material: GGX distribution, height-correlated Smith visibility, Schlick Fresnel, Lambert diffuse.
// Light is given as irradiance / PI, so that a white diffuse surface returns the light unchanged.
export const BRDF = /* glsl */`
struct Surf { vec3 diff; vec3 f0; float rough; float a; };
Surf surf(vec3 base, float rough, float metal){
  Surf s; s.rough = clamp(rough, .06, 1.); s.a = s.rough * s.rough;
  s.diff = base * (1. - metal); s.f0 = mix(vec3(.04), base, metal); return s;
}
vec3 fresnelS(vec3 f0, float c){ float k = pow(1. - sat(c), 5.); return f0 + (1. - f0) * k; }
// Specular lobe times N.L, in the same units as the diffuse term.
vec3 ggx(Surf s, vec3 n, vec3 v, vec3 l){
  float nl = dot(n, l); if (nl <= 0.) return vec3(0.);
  vec3 h = normalize(l + v + 1e-5);
  float nv = max(dot(n, v), 1e-3), nh = sat(dot(n, h)), a2 = s.a * s.a;
  float d = a2 / (PI * sq(nh * nh * (a2 - 1.) + 1.));
  float vis = .5 / max(nl * sqrt(nv * nv * (1. - a2) + a2) + nv * sqrt(nl * nl * (1. - a2) + a2), 1e-4);
  return min(fresnelS(s.f0, dot(v, h)) * (d * vis * nl * PI), vec3(40.));
}
vec3 brdf(Surf s, vec3 n, vec3 v, vec3 l, vec3 light){
  float nl = max(dot(n, l), 0.);
  return (s.diff * nl + ggx(s, n, v, l)) * light;
}
// Share of the surrounding light reflected toward the eye (Karis' fit of the split sum).
vec3 envBrdf(Surf s, float nv){
  vec4 r = s.rough * vec4(-1., -.0275, -.572, .022) + vec4(1., .0425, 1.04, -.04);
  float a004 = min(r.x * r.x, exp2(-9.28 * sat(nv))) * r.x + r.y;
  vec2 ab = vec2(-1.04, 1.04) * a004 + r.zw;
  return s.f0 * ab.x + ab.y;
}
// Ambient light split between the two lobes so that no energy is made.
vec3 ambient(Surf s, float nv, vec3 irr, vec3 rad){ vec3 f = envBrdf(s, nv); return s.diff * irr * (1. - f) + rad * f; }
`;
