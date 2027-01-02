// GLSL for baked light. Custom shaders may include LIGHT_GLSL and bind light.uniforms().
//   vec3  klIrradiance(vec3 P, vec3 N)   irradiance at world point P for normal N
//   float klSunVis(vec3 P)               0..1 visibility of the sun
//   float klSkyVis(vec3 P)               0..1 visibility of the sky

export const VOLUME_GLSL = /* glsl */`
#ifndef KL_VOLUME
#define KL_VOLUME
uniform highp sampler3D klVol;
uniform vec3 klVolMin, klVolInv, klVolDim;
uniform vec4 klVolK;      // x gain, y slabs, z 1 when occlusion is used, w normal offset in cells
uniform vec3 klOutside;   // irradiance used when no volume is bound (klVolK.y == 0)
uniform vec4 klFar;       // rgb sky irradiance beyond the volume, w 1 to fade to it
uniform vec3 klFarDown;

vec3 klSlab(vec3 g, float s) { return vec3((g.x + 0.5) / klVolDim.x, (g.y + 0.5) / klVolDim.y, (g.z + 0.5 + s * klVolDim.z) / (klVolDim.z * klVolK.y)); }

float klReach(ivec3 c, vec3 d) {
  ivec3 z = ivec3(0, 0, int(klVolDim.z));
  float px = texelFetch(klVol, c + z * 2, 0).a, nx = texelFetch(klVol, c + z * 3, 0).a;
  vec4 o = texelFetch(klVol, c + z * 4, 0);
  vec3 f = vec3(d.x >= 0.0 ? px : nx, d.y >= 0.0 ? o.x : o.y, d.z >= 0.0 ? o.z : o.w);
  vec3 over = abs(d) - f;
  return clamp(1.0 - (max(over.x, max(over.y, over.z)) - 0.02) / 0.2, 0.0, 1.0);
}

// Grid coordinate to read, pulled toward the probes that can see this point.
vec3 klLocate(vec3 P, vec3 N) {
  vec3 g = clamp((P - klVolMin) * klVolInv + N * klVolK.w, vec3(0.0), klVolDim - 1.0);
#ifdef KL_OCC
  vec3 b = min(floor(g), klVolDim - 2.0), f = g - b, acc = vec3(0.0); float sum = 0.0;
  for (int i = 0; i < 8; i++) {
    vec3 c = vec3(float(i & 1), float((i >> 1) & 1), float(i >> 2));
    vec3 t = mix(1.0 - f, f, c);
    float w = (t.x * t.y * t.z + 1e-3) * klReach(ivec3(b + c), f - c);
    acc += c * w; sum += w;
  }
  if (sum > 1e-4) g = b + acc / sum;
#endif
  return g;
}

struct KlSH { vec3 c0, cx, cy, cz; float sky, sun; };
KlSH klFetch(vec3 g) {
  vec4 a = textureLod(klVol, klSlab(g, 0.0), 0.0), b = textureLod(klVol, klSlab(g, 1.0), 0.0);
  KlSH s; s.c0 = a.rgb * klVolK.x; s.sky = a.a; s.cx = b.rgb * klVolK.x; s.sun = b.a;
  s.cy = textureLod(klVol, klSlab(g, 2.0), 0.0).rgb * klVolK.x; s.cz = textureLod(klVol, klSlab(g, 3.0), 0.0).rgb * klVolK.x;
  return s;
}
// Geomerics' reconstruction keeps strong directional light from ringing below zero.
float klGeo(float r0, vec3 r1, vec3 n) {
  float l = length(r1); if (r0 <= 1e-6 || l <= 1e-7) return max(r0, 0.0);
  float q = 0.5 * (1.0 + dot(r1 / l, n)), R = min(l / r0 * 0.5, 0.999);
  float p = 1.0 + 2.0 * R, a = (1.0 - R) / (1.0 + R);
  return r0 * (a + (1.0 - a) * (p + 1.0) * pow(max(q, 1e-5), p));
}
vec3 klEval(KlSH s, vec3 n) {
#ifdef KL_CHEAP
  return max(s.c0 + s.cx * n.x + s.cy * n.y + s.cz * n.z, vec3(0.0));
#else
  return vec3(klGeo(s.c0.r, vec3(s.cx.r, s.cy.r, s.cz.r), n), klGeo(s.c0.g, vec3(s.cx.g, s.cy.g, s.cz.g), n), klGeo(s.c0.b, vec3(s.cx.b, s.cy.b, s.cz.b), n));
#endif
}
KlSH klAt(vec3 P, vec3 N) {
  KlSH s = klFetch(klLocate(P, N));
  if (klFar.w > 0.0) {
    vec3 g = (P - klVolMin) * klVolInv, o = max(max(-g, g - (klVolDim - 1.0)) - 0.5, 0.0) / klVolInv;
    float f = smoothstep(0.5, 4.0, max(o.x, max(o.y, o.z)));
    if (f > 0.0) {
      s.c0 = mix(s.c0, (klFar.rgb + klFarDown) * 0.5 * klVolK.x, f); s.cy = mix(s.cy, (klFar.rgb - klFarDown) * 0.5 * klVolK.x, f);
      s.cx *= 1.0 - f; s.cz *= 1.0 - f; s.sky = mix(s.sky, 1.0, f); s.sun = mix(s.sun, 1.0, f);
    }
  }
  return s;
}
vec3 klIrradiance(vec3 P, vec3 N) { if (klVolK.y < 1.0) return klOutside; return klEval(klAt(P, N), N); }
float klSunVis(vec3 P) { if (klVolK.y < 1.0) return 1.0; return textureLod(klVol, klSlab(klLocate(P, vec3(0.0)), 1.0), 0.0).a; }
float klSkyVis(vec3 P) { if (klVolK.y < 1.0) return 1.0; return textureLod(klVol, klSlab(klLocate(P, vec3(0.0)), 0.0), 0.0).a; }
#endif
`;
export const LIGHT_GLSL = VOLUME_GLSL;

export const COMMON_GLSL = /* glsl */`
float klLum(vec3 c) { return dot(c, vec3(0.2126, 0.7152, 0.0722)); }
vec3 klToWorld(vec3 v) { return normalize((vec4(v, 0.0) * viewMatrix).xyz); }
vec3 klToView(vec3 v) { return normalize((viewMatrix * vec4(v, 0.0)).xyz); }
`;
