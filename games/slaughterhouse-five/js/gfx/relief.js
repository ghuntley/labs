// GLSL for parallax occlusion mapping with carved silhouettes, self-shadowing,
// worn edges, panel seams and surface imperfections.

/** Shared helpers. `gFr` carries the screen derivatives of the surface so that any travel across it can be mapped. */
export const RELIEF_HEAD = `
uniform vec4 uKey; uniform float uPomK; uniform int uZero;   // always 0; keeps compilers from unrolling the marches
vec3 gRel, gNx, gNy, gGN; float gInv, gFoot;
float gH = 1.0, gCav = 1.0;
vec3 gTilt = vec3(0.0);
void frame(vec3 N) {
  gRel = (vec4(-vViewPosition, 0.0) * viewMatrix).xyz;
  vec3 dx = dFdx(gRel), dy = dFdy(gRel);
  gGN = N; gNx = cross(dy, N); gNy = cross(N, dx);
  float det = dot(dx, gNx); gInv = abs(det) > 1e-14 ? 1.0 / det : 0.0;
  gFoot = max(min(length(dx), length(dy)), 1e-5);
}
vec2 across(vec3 w) { return vec2(dot(gNx, w), dot(gNy, w)) * gInv; }
vec3 gradOf(float a, float b) { return (gNx * a + gNy * b) * gInv; }
float dither() { return fract(52.9829189 * fract(dot(gl_FragCoord.xy, vec2(0.06711056, 0.00583715)))); }
vec3 keyDir() { return uKey.w > 0.5 ? normalize(uKey.xyz - vWPos) : uKey.xyz; }
float h21(vec2 p) { vec3 q = fract(vec3(p.xyx) * 0.1031); q += dot(q, q.yzx + 33.33); return fract((q.x + q.y) * q.z); }
`;

/**
 * A marcher over one height field. `H` is an expression of `q` (vec2) giving height in 0..1.
 * name(uv, duv, steps, e, de, clip, bend, jit, hit) walks from the crests (t = 0) to the floor (t = 1).
 *   e, de: distance to four outer edges and its change over the full walk; clip: which of them open onto air.
 *   bend: how fast a round surface falls away beneath the ray.
 * Returns t, or -1 where the ray leaves the solid without touching it.
 */
export const marcher = (name, H, q) => `
float ${name}H(vec2 q) { return ${H}; }
float ${name}(vec2 uv, vec2 duv, int n, vec4 e, vec4 de, vec4 clip, float bend, float jit, out float hit) {
  float tEnd = 1.0, tSide = 2.0;
  for (int j = 0; j < 4; j++) if (clip[j] > 0.5 && de[j] < -1e-6) tSide = min(tSide, max(e[j], 0.0) / -de[j]);
  bool open = tSide < 1.0 || bend > 1.0;
  if (bend > 1.0) tEnd = 1.0 / bend;
  tEnd = min(tEnd, tSide);
  float st = 1.0 / float(n), t0 = 0.0, g0 = 1.0 - ${name}H(uv), t1 = 0.0, g1 = g0;
  hit = 1.0 - g0;
  if (g0 <= 0.002) return 0.0;
  bool found = false;
  for (int i = 0; i < ${q.pom} + uZero; i++) {
    if (i >= n) break;
    t1 = i == n - 1 ? tEnd : min((float(i) + 0.5 + 0.5 * jit) * st, tEnd);
    g1 = (1.0 - ${name}H(uv + duv * t1)) - (t1 - bend * t1 * t1);
    if (g1 <= 0.0) { found = true; break; }
    t0 = t1; g0 = g1;
    if (t1 >= tEnd) break;
  }
  if (!found) { if (open) return -1.0; hit = clamp(1.0 - g1 - t1, 0.0, 1.0); return t1; }
  ${q.pom >= 16 ? `for (int i = 0; i < ${q.pom >= 24 ? 4 : 3} + uZero; i++) {
    float tm = 0.5 * (t0 + t1); float gm = (1.0 - ${name}H(uv + duv * tm)) - (tm - bend * tm * tm);
    if (gm <= 0.0) { t1 = tm; g1 = gm; } else { t0 = tm; g0 = gm; }
  }` : ''}
  float t = mix(t0, t1, clamp(g0 / max(g0 - g1, 1e-5), 0.0, 1.0));
  hit = clamp(1.0 - (t - bend * t * t), 0.0, 1.0);
  return t;
}
${q.pomShadow ? `float ${name}S(vec2 uv, float t, vec2 luv) {
  float occ = 0.0;
  for (int i = 1; i <= ${q.pomShadow} + uZero; i++) {
    float f = (float(i) - 0.5) / float(${q.pomShadow}); f = f * (0.5 + 0.5 * f);
    float s = t * f, gap = ${name}H(uv + luv * s) - (1.0 - t + s);
    occ = max(occ, gap * (1.0 - f * 0.5) * 10.0);
  }
  return 1.0 - clamp(occ, 0.0, 1.0);
}` : ''}
`;

/**
 * The solid near the corner of a box is what lies beneath the relief of every face that meets there.
 * Each face lays its texture by the same world rule as Batch.quad, so all faces agree on the shape.
 * gSideN: outward normal of the face whose relief was struck, when it is not this one.
 */
export const cornerMarcher = (name, q) => `
vec3 gSideN = vec3(0.0); vec3 gSideU, gSideV; vec2 gSideUV;
void faceAxes(vec3 n, out vec3 u, out vec3 v) {
  if (n.y > 0.5) { u = vec3(1.0, 0.0, 0.0); v = vec3(0.0, 0.0, -1.0); }
  else if (n.y < -0.5) { u = vec3(1.0, 0.0, 0.0); v = vec3(0.0, 0.0, 1.0); }
  else { v = vec3(0.0, 1.0, 0.0); u = cross(v, n); }
}
vec3 gOut[4];
float ${name}G(vec3 P, vec2 uv, vec4 e, vec4 m, float D, float t, out int who) {
  float g = (1.0 - ${name}H(uv)) - t; who = -1;
  for (int j = 0; j < 4; j++) if (m[j] > 0.5 && e[j] < D) {
    vec3 u, v; faceAxes(gOut[j], u, v);
    float c = (1.0 - ${name}H(vec2(dot(P, u), dot(P, v)) * gM)) - e[j] / D;
    if (c > g) { g = c; who = j; }
  }
  return g;
}
float ${name}K(vec3 P, vec3 W, vec2 uv, vec2 duv, int n, vec4 e, vec4 de, vec4 clip, float D, float jit, out float hit) {
  float tEnd = 1.0; bool open = false;
  for (int j = 0; j < 4; j++) if (clip[j] > 0.5 && de[j] < -1e-6) { float x = max(e[j], 0.0) / -de[j]; if (x < tEnd) { tEnd = x; open = true; } }
  vec4 m = clip * step(min(e, e + de * tEnd), vec4(D));
  int who; float st = tEnd / float(n), t0 = 0.0, g0 = ${name}G(P, uv, e, m, D, 0.0, who), t1 = 0.0, g1 = g0;
  bool found = g0 <= 0.002;
  if (!found) for (int i = 1; i <= ${q.pom} + uZero; i++) {
    if (i > n) break;
    t1 = i == n ? tEnd : (float(i) - 0.5 * jit) * st;
    g1 = ${name}G(P + W * t1, uv + duv * t1, e + de * t1, m, D, t1, who);
    if (g1 <= 0.0) { found = true; break; }
    t0 = t1; g0 = g1;
  }
  if (!found) {
    if (open) { hit = 0.0; return -1.0; }
    // still outside a neighbouring face below this one's floor: follow the ray on until it is through
    float t2 = tEnd; vec4 rest = m * step(e + de, vec4(D)) * step(1e-5, de);
    float lim = 1.0; for (int j = 0; j < 4; j++) if (rest[j] > 0.5) lim = max(lim, min((D - e[j]) / de[j], 6.0));
    for (int i = 1; i <= 8 + uZero; i++) {
      if (lim <= 1.0) break;
      t2 = mix(1.0, lim, float(i) / 8.0);
      float g2 = ${name}G(P + W * t2, uv + duv * t2, e + de * t2, m, D, 1.0, who);
      if (g2 <= 0.0) { t1 = mix(t0, t2, clamp(g0 / max(g0 - g2, 1e-5), 0.0, 1.0)); found = true; break; }
      t0 = t2; g0 = g2;
    }
    if (!found) t1 = t2;
  } else if (t1 > 0.0) {
    for (int i = 0; i < 4 + uZero; i++) {
      float tm = 0.5 * (t0 + t1); int w2; float gm = ${name}G(P + W * tm, uv + duv * tm, e + de * tm, m, D, tm, w2);
      if (gm <= 0.0) { t1 = tm; g1 = gm; who = w2; } else { t0 = tm; g0 = gm; }
    }
    t1 = mix(t0, t1, clamp(g0 / max(g0 - g1, 1e-5), 0.0, 1.0));
  }
  hit = clamp(1.0 - t1, 0.0, 1.0);
  if (who >= 0) {
    vec3 Q = P + W * t1; gSideN = gOut[who]; faceAxes(gSideN, gSideU, gSideV); gSideUV = vec2(dot(Q, gSideU), dot(Q, gSideV)) * gM;
    hit = clamp(1.0 - (e[who] + de[who] * t1) / D, 0.0, 1.0);
  }
  return t1;
}
`;

/** Grooves between panels. Returns coverage of the groove; `tilt` leans the normal into it. p and size in metres. */
export const SEAMS = `
float seams(vec2 p, vec2 size, float w, float foot, out vec2 tilt, out float id) {
  vec2 c = p / max(size, vec2(1e-3));
  if (size.y > 0.0 && size.x > 0.0) c.x += 0.5 * mod(floor(c.y), 2.0) * step(size.y * 1.5, size.x);
  vec2 f = fract(c), d = (0.5 - abs(f - 0.5)) * size;   // metres to the nearest joint on each axis
  if (size.x <= 0.0) d.x = 1e3; if (size.y <= 0.0) d.y = 1e3;
  id = h21(floor(c) + 17.0);
  float ww = max(w, foot * 0.75), fade = clamp(w / ww * 1.5, 0.0, 1.0);
  vec2 g = 1.0 - smoothstep(vec2(ww * 0.4), vec2(ww * 1.6), d);
  vec2 lip = (1.0 - smoothstep(vec2(0.0), vec2(ww * 3.0), d)) * sign(f - 0.5);
  tilt = lip * fade;
  return max(g.x, g.y) * fade;
}
`;

/** Nearest outer edge and the lean of a rounded arris there. */
export const EDGES = `
float nearest(vec4 e) { return min(min(e.x, e.y), min(e.z, e.w)); }
vec3 arris(vec4 e, vec4 ex, vec4 ey, float w) {
  vec3 t = vec3(0.0);
  for (int j = 0; j < 4; j++) if (e[j] < w) { vec3 g = gradOf(ex[j], ey[j]); float l = length(g); if (l > 1e-4) { float k = 1.0 - max(e[j], 0.0) / w; t -= g / l * k * k; } }
  return t;
}
vec4 clipMask(float bits) { return mod(floor(bits / vec4(1.0, 2.0, 4.0, 8.0) + 0.01), 2.0); }
`;
