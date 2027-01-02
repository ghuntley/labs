// Silhouette parallax occlusion mapping. Each pixel marches its view ray down
// into a height field. Where the ray leaves through an open edge, or comes back
// out of a curved shell without striking anything, the pixel is dropped, so the
// relief cuts into the outline of the object. A second march toward the sun
// lets the relief shadow itself.

/** Per quality level: [steps, refinement, shadow steps, fewest pixels], [depth, clipping, shadow, longest slant]. */
export const POM_LEVELS = {
  min: { tier: 0, pom: [0, 0, 0, 99], k: [0, 0, 0, 4] },
  low: { tier: 1, pom: [8, 2, 0, 3.0], k: [0.9, 1, 0, 3.5] },
  medium: { tier: 1, pom: [12, 3, 4, 2.2], k: [1, 1, 0.8, 4] },
  high: { tier: 2, pom: [24, 5, 10, 1.2], k: [1, 1, 1, 5] },
  ultra: { tier: 3, pom: [40, 6, 16, 0.8], k: [1.1, 1, 1, 6] },
};

/** GLSL for the march. `height` must define `float pomH(vec2 uv)`, 1 at the top of the relief. */
export const pomGLSL = (height, tier) => {
  // Loop bounds come from the uniform, so that compilers keep them as loops.
  const MAX = `min(int(uPom.x), ${[0, 12, 24, 40][tier]})`, REF = `min(int(uPom.y), ${[0, 3, 5, 6][tier]})`, SH = `min(int(uPom.z), ${[0, 4, 10, 16][tier]})`;
  return `
${height}
struct Pom { vec2 uv; float t; float z; float D; float on; float miss; };
// uv per metre travelled along the surface, from screen derivatives
void pomFrame(vec3 dp1, vec3 dp2, vec2 du1, vec2 du2, out vec3 gu, out vec3 gv, out float px) {
  vec3 n = cross(dp1, dp2); float a = dot(n, n);
  px = sqrt(max(min(dot(dp1, dp1), dot(dp2, dp2)), 1e-12));
  if (a < 1e-24) { gu = vec3(0.0); gv = vec3(0.0); return; }
  vec3 r1 = cross(dp2, n) / a, r2 = cross(n, dp1) / a;
  gu = r1 * du1.x + r2 * du2.x; gv = r1 * du1.y + r2 * du2.y;
}
float pomZ(float t, float c, float q) { return c * t - 0.5 * q * t * t; }
// The faces round an open corner carve into this one as well, so that the
// outline breaks up even when the face is seen head on.
int gSides = 0;
vec4 gSideA = vec4(0.0), gSideB = vec4(0.0); // distance to the edge, its change per metre of ray, uv per metre outward
vec2 gSideO = vec2(0.0);                      // uv where the ray enters
void pomSide(float d, float rate, vec2 outward, float reach) {
  if (d > reach && d + rate * reach > reach) return;
  vec4 s = vec4(d, rate, outward);
  if (gSides == 0) { gSideA = s; gSides = 1; }
  else if (gSides == 1) { gSideB = s; gSides = 2; }
  else if (d < gSideB.x) { if (d < gSideA.x) { gSideB = gSideA; gSideA = s; } else gSideB = s; }
}
float pomCarve(vec4 s, float t, float z, float D) {
  float d = s.x + s.y * t;
  if (d >= D) return -1.0;
  // fold the mapping over the edge and down the far face
  return (1.0 - pomH(gSideO + s.zw * (s.x + z))) * D * 0.85 - d;
}
float pomGap(vec2 uv, float t, float z, float D) {
  float g = (1.0 - pomH(uv)) * D - z;
  if (gSides > 0) { g = max(g, pomCarve(gSideA, t, z, D)); if (gSides > 1) g = max(g, pomCarve(gSideB, t, z, D)); }
  return g;
}
/**
 * R: unit ray into the surface. N: surface normal. gu, gv: uv gradients.
 * D: depth of the relief in metres. k: curvature (1/m) along the ray's path.
 * tExit: distance along the ray at which it leaves through an open edge.
 */
Pom pomMarch(vec2 uv, vec3 R, vec3 N, vec3 gu, vec3 gv, float D, float px, float k, float tExit) {
  Pom o = Pom(uv, 0.0, 0.0, 0.0, 0.0, 0.0);
#if LOOK_TIER > 0
  D *= uPomK.x;
  float on = smoothstep(uPom.w, uPom.w * 2.5, D / px);
  if (on <= 0.0 || uPom.x < 1.0) return o;
  D *= on;
  float c = -dot(R, N);
  vec3 T = R + N * c; float tl = length(T);
  bool clip = uPomK.y > 0.5;
  float q = clip ? max(k, 0.0) * tl * tl : 0.0;
  if (!clip) tExit = 1e9;
  c = max(c, 0.02);
  // on long slants the relief is made shallower, which keeps rays true to their edges;
  // curved shells keep their full depth, since there the ray soon leaves anyway
  float slant = tl / c, shell = q > 1e-4 ? smoothstep(0.5, 2.0, 2.0 * q * D / (c * c)) : 0.0;
  D *= mix(min(1.0, uPomK.w / max(slant, 1e-3)), 1.0, shell);
  float tEnd; bool open = false;
  if (q > 1e-4) {
    float disc = c * c - 2.0 * q * D;
    if (disc < 0.0) { tEnd = 2.0 * c / q; open = true; } else tEnd = 2.0 * D / (c + sqrt(disc));
  } else tEnd = D / c;
  if (open) tEnd = min(tEnd, D * 24.0 + 1e-4);
  if (tExit < tEnd) { tEnd = max(tExit, 0.0); open = true; }
  vec2 duv = vec2(dot(gu, T), dot(gv, T));
  float travel = tEnd * tl / px;
  float n = clamp(ceil(travel * 0.75), min(4.0, uPom.x), uPom.x);
  float dt = tEnd / n;
  gSideO = uv;
  float t0 = 0.0, g0 = pomGap(uv, 0.0, 0.0, D), t1 = 0.0, g1 = 0.0; bool hit = g0 <= 1e-5;
  if (!hit) {
    int steps = min(${MAX}, int(n));
    for (int i = 1; i <= steps; i++) {
      t1 = dt * float(i);
      g1 = pomGap(uv + duv * t1, t1, pomZ(t1, c, q), D);
      if (g1 <= 0.0) { hit = true; break; }
      t0 = t1; g0 = g1;
    }
    if (hit) {
      int refine = ${REF};
      for (int i = 0; i < refine; i++) {
        float tm = 0.5 * (t0 + t1), gm = pomGap(uv + duv * tm, tm, pomZ(tm, c, q), D);
        if (gm <= 0.0) { t1 = tm; g1 = gm; } else { t0 = tm; g0 = gm; }
      }
      t1 = mix(t0, t1, clamp(g0 / max(g0 - g1, 1e-6), 0.0, 1.0));
    } else if (open || (gSides > 0 && g1 > D * 1e-3 && clip)) { o.miss = 1.0; return o; }
    else t1 = tEnd;
  }
  o.uv = uv + duv * t1; o.t = t1; o.z = clamp(pomZ(t1, c, q), 0.0, D); o.D = D; o.on = on;
#endif
  return o;
}
/** Distance along the ray to where it crosses an edge lying d metres away in direction E. */
float pomExit(float d, vec3 E, vec3 R) { float s = dot(R, E); return s > 1e-3 ? max(d, 0.0) / s : 1e9; }
/** Soft shadow the relief throws on the point struck. L points at the light. */
float pomShadow(Pom o, vec3 L, vec3 N, vec3 gu, vec3 gv) {
#if LOOK_TIER > 0
  float lc = dot(L, N);
  if (o.on <= 0.0 || uPom.z < 1.0 || lc <= 0.02 || o.z < o.D * 0.04) return 1.0;
  vec3 T = L - N * lc; float tl = length(T);
  float run = min(o.z / lc * tl, o.D * 6.0);
  vec2 duv = vec2(dot(gu, T), dot(gv, T)) / max(tl, 1e-4) * run;
  float occ = 0.0;
  int steps = ${SH};
  for (int i = 1; i <= steps; i++) {
    float f = (float(i) - 0.5) / uPom.z; f *= f * 0.6 + f * 0.4;
    float over = (o.z * (1.0 - f)) - (1.0 - pomH(o.uv + duv * f)) * o.D;
    occ = max(occ, over / o.D * (1.0 - f * 0.7));
  }
  return 1.0 - smoothstep(0.03, 0.4, occ) * 0.7 * uPomK.z * o.on;
#else
  return 1.0;
#endif
}
`;
};
