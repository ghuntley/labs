// GLSL shared by nature's materials.
export const NOISE = /* glsl */`
float nHash(vec2 p) { vec3 q = fract(vec3(p.xyx) * 0.1031); q += dot(q, q.yzx + 33.33); return fract((q.x + q.y) * q.z); }
float nHash3(vec3 p) { p = fract(p * 0.1031); p += dot(p, p.zyx + 31.32); return fract((p.x + p.y) * p.z); }
float nSat(float x) { return clamp(x, 0.0, 1.0); }
float nLum(vec3 c) { return dot(c, vec3(0.2126, 0.7152, 0.0722)); }
`;

// Weather on any surface. `up` is how much the surface faces the sky, `cav` how deep in a crevice.
export const WEATHER = /* glsl */`
uniform vec4 uWeatherN;   // dust, extra wet, extra snow, sparkle
void nWet(inout vec3 alb, inout float rough, float w, float porous) {
  alb *= mix(1.0, mix(0.75, 0.45, porous), w);
  rough = mix(rough, 0.12, w * 0.85);
}
float nSnowMask(float amount, float up, float n) { return amount <= 0.0 ? 0.0 : smoothstep(0.0, 0.25, amount * 1.3 - (1.0 - up) * 1.1 - n * 0.45); }
`;

// Tangent frame from screen derivatives; returns the perturbed normal. t = tangent-space xy (OpenGL).
export const TBN = /* glsl */`
vec3 nPerturb(vec3 N, vec3 P, vec2 uv, vec2 t) {
  vec3 dp1 = dFdx(P), dp2 = dFdy(P); vec2 d1 = dFdx(uv), d2 = dFdy(uv);
  vec3 a = cross(dp2, N), b = cross(N, dp1);
  vec3 T = a * d1.x + b * d2.x, B = a * d1.y + b * d2.y;
  float m = max(dot(T, T), dot(B, B)); if (m < 1e-20) return N;
  float k = inversesqrt(m);
  return normalize(N * sqrt(max(1.0 - dot(t, t), 0.05)) + (T * t.x - B * t.y) * k);
}
`;
