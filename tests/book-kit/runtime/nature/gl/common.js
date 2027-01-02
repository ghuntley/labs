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

// Wind shared by trees and grass. uWindN: xy direction, z speed m/s, w time.
export const WIND = /* glsl */`
uniform vec4 uWindN;
uniform vec4 uPush[8];
float nGust(vec2 p) {
  vec2 q = p / 38.0 - uWindN.xy * uWindN.w * 0.12;
  float a = sin(q.x * 1.7 + sin(q.y * 1.3 + uWindN.w * 0.3) * 1.5) * sin(q.y * 1.1 - q.x * 0.7 + uWindN.w * 0.21);
  return 0.55 + 0.45 * a + 0.2 * sin(dot(p, uWindN.xy) * 0.35 - uWindN.w * 2.2);
}
vec3 nPush(vec3 root, float k) {
  vec3 o = vec3(0.0);
  for (int i = 0; i < 8; i++) {
    if (uPush[i].w <= 0.0) break;
    vec2 d = root.xz - uPush[i].xz; float l = length(d);
    float f = (1.0 - smoothstep(uPush[i].w * 0.3, uPush[i].w + 0.4, l)) * step(abs(root.y - uPush[i].y), 2.0);
    o.xz += d / max(l, 1e-3) * f * k; o.y -= f * k * 0.5;
  }
  return o;
}
`;

// Leaf lighting: wrapped diffuse, light leaking through the canopy and forward-scattered transmission.
// s.custom0: x translucency, y openness (1 on the outer shell), z sun visibility, w leak amount.
export const LEAF_PARS = /* glsl */`
vec3 nLeaf(KitSurface s, vec3 L, vec3 lc) {
  float NoL = dot(s.N, L), wrap = nSat((NoL + 0.4) / 1.4);
  vec3 o = s.albedo * (wrap * wrap * 1.1);
  float tr = s.custom0.x;
  if (tr > 0.0) {
    float VoL = nSat(dot(s.V, -L)), v2 = VoL * VoL, back = nSat(0.5 - NoL * 0.5);
    o += s.albedo * vec3(1.3, 1.35, 0.5) * (tr * back * (0.25 + 2.4 * v2 * v2));
  }
  return o * lc * 0.31831;
}
float nLeak(KitSurface s, vec3 L) {
#ifdef KIT_HOST
return 0.0;
#endif
return s.custom0.w * (0.05 + 0.25 * s.custom0.y * nSat(dot(s.N, L) * 0.5 + 0.6)); }
`;
export const LEAF_LIGHT = {
  // The leaked share is added in `indirect`, because fully shadowed lights never reach `direct`.
  direct: /* glsl */`
if (l.type == KIT_SUN) {
  float lk = nLeak(s, l.L);
  diffuse += nLeaf(s, l.L, l.color * ((1.0 - lk) * s.custom0.z));
} else diffuse += nLeaf(s, l.L, l.color * l.diffuse);
vec3 H = normalize(s.V + l.L); float nh = nSat(dot(s.N, H)); float a = max(s.rough * s.rough, 0.1);
specular += l.color * s.custom0.z * min(kitD_GGX(nh, a), 8.0) * 0.25 * nSat(dot(s.N, l.L)) * 0.04 * s.specular * (1.0 + 4.0 * pow(1.0 - nSat(dot(s.V, H)), 5.0));
`,
  indirect: /* glsl */`
if (s.custom0.w > 0.0) diffuse += nLeaf(s, kitSunDir(), kitSunColor() * (nLeak(s, kitSunDir()) * s.custom0.z));
vec3 E = mix(i.E, kitIrradiance(s.P, vec3(0.0, 1.0, 0.0)), 0.35);
diffuse += s.albedo * E * (i.ao * 0.31831);
diffuse += s.albedo * vec3(1.2, 1.3, 0.6) * kitIrradiance(s.P, -s.N) * (s.custom0.x * 0.35 * i.ao * 0.31831);
vec3 F = kitEnvBRDF(vec3(0.04), s.rough, nSat(dot(s.N, s.V)));
specular += i.radiance * F * i.specOcc * s.specular * 0.35;
`,
};

// Canopy lighting for trees. s.N is the volume normal of the crown; s.custom1.xyz the normal of the single leaf.
// s.custom0: x translucency, y openness, z sun visibility, w relief inside the spray. s.custom1.w: sun reaching this leaf.
export const CANOPY_PARS = /* glsl */`
float nDeep = 1.0; vec3 nSunC = vec3(0.0);
vec3 nCanopy(KitSurface s, vec3 L, vec3 lc, float vis, float deep, inout vec3 spec) {
  vec3 nl = s.custom1.xyz;
  float vol = nSat((dot(s.N, L) + 0.35) / 1.35), lf = dot(nl, L);
  // each leaf catches the sun on its own, inside the broader form of the crown
  float dif = vol * (0.4 + 0.95 * nSat(lf)) * s.custom0.w;
  vec3 o = s.albedo * (dif * vis);
  float tr = s.custom0.x;
  float VoL = nSat(dot(s.V, -L)), v2 = VoL * VoL;
  float back = nSat(0.35 - lf * 0.65);
  o += s.albedo * vec3(1.35, 1.4, 0.45) * (tr * deep * (back * 0.3 + (0.25 + 0.75 * back) * (v2 * 0.6 + v2 * v2 * v2 * 1.6)));
  vec3 H = normalize(s.V + L); float nh = nSat(dot(nl, H)), a = max(s.rough * s.rough, 0.12);
  float fr = 0.04 + 0.5 * pow(1.0 - nSat(dot(s.V, H)), 5.0);
  spec += lc * (min(kitD_GGX(nh, a), 6.0) * fr * 0.12 * nSat(lf) * vis * s.specular * s.custom0.w);
  return o * lc * 0.31831;
}
`;
export const CANOPY_LIGHT = {
  direct: /* glsl */`
#ifdef KIT_HOST
diffuse += nCanopy(s, l.L, l.color * (l.type == KIT_SUN ? s.custom0.z : 1.0), 1.0, 1.0, specular);
#else
if (l.type != KIT_SUN || dot(l.L, kitSunDir()) < 0.9999) diffuse += nCanopy(s, l.L, l.color * l.diffuse, 1.0, 1.0, specular);
#endif
`,
  indirect: /* glsl */`
#ifndef KIT_HOST
{
  // the key light is shaded here so that light filtering through the crown survives full shadow
  vec3 L = kitSunDir(); vec3 sc = nSunC;
  if (sc.r + sc.g + sc.b > 0.0) diffuse += nCanopy(s, L, sc * s.custom0.z, s.custom1.w, nDeep, specular);
}
#endif
vec3 E = mix(i.E, kitIrradiance(s.P, normalize(s.custom1.xyz + vec3(0.0, 0.8, 0.0))), 0.5);
diffuse += s.albedo * E * (i.ao * 0.31831);
// sky light passing through the leaves
diffuse += s.albedo * vec3(1.25, 1.35, 0.55) * kitIrradiance(s.P, vec3(0.0, 1.0, 0.0)) * (s.custom0.x * 0.22 * i.ao * 0.31831 * nSat(0.6 - s.custom1.y * 0.4 + 0.3));
vec3 F = kitEnvBRDF(vec3(0.04), s.rough, nSat(dot(s.custom1.xyz, s.V)));
specular += i.radiance * F * (i.ao * i.ao) * s.specular * 0.25;
`,
};
