// Shader code for temporal coverage, the shadow atlas and the light rigged for a shot.

// Present in every lit fragment shader, and through R.glsl.taa in any other.
export const TAA_PARS = `
#ifndef G_TAA
#define G_TAA
uniform vec4 uTaa; // on, frame 0..63, texture bias, phase 0..1
#define G_TAA_ON (uTaa.x > 0.5)
#define G_FRAME uTaa.y
#define G_LODBIAS uTaa.z
// Noise in 0..1 that walks through its range from frame to frame.
float gDither(vec2 px){ return fract(52.9829189 * fract(dot(floor(px), vec2(0.06711056, 0.00583715))) + uTaa.w); }
// True for a share \`a\` of the pixels over time. Without accumulation, a plain cut.
bool gCover(float a, float cut){ return G_TAA_ON ? a > gDither(gl_FragCoord.xy) : a >= cut; }
bool gCover(float a){ return gCover(a, 0.5); }
#endif
`;

// Gathers a lamp's light into a pool.
export const POOL_PARS = `
uniform vec4 uShape; // how soon spill dies at the edge of a lamp's reach, soft shadows on
float gqPool(int i, float d){
  if (uShape.x <= 0.0 || gL(i, 3).x > 0.5) return 1.0;
  float s = clamp(d / gL(i, 0).w, 0.0, 1.0), w = 1.0 - s * s;
  return mix(1.0, w * w, uShape.x);
}
`;

// Extra facts about each light of the table, and the views of the shadow atlas.
export const extPars = (C) => `
vec4 gqX(int i){ return texelFetch(tLights, ivec2(i, ${C.ext}), 0); } // shadow view + 1 (negative: six faces), bake tag, untouched by the rig, shadow strength
vec4 gqS(int v, int k){ int i = v * 8 + k; return texelFetch(tLights, ivec2(i & 255, ${C.ext + 1} + (i >> 8)), 0); }
`;

const softPars = (taps, search) => `// Soft shadows that harden where they touch what casts them. The atlas answers only yes or no, so the
// distance to the blocker is found by asking at several depths in front of the receiver.
float gqZ(vec4 A, float w){ w = max(w, A.y); return A.z * (w - A.y) / (w * (A.z - A.y)); }
float gqSoft(int v, vec3 P, vec3 N){
  mat4 M = mat4(gqS(v, 0), gqS(v, 1), gqS(v, 2), gqS(v, 3));
  vec4 R = gqS(v, 4), A = gqS(v, 5), B = gqS(v, 6), S = gqS(v, 7); // S: radius of the lamp in m, depth of the known blocker, bodies only, most penumbra in uv
  float w = dot(vec4(M[0][3], M[1][3], M[2][3], M[3][3]), vec4(P, 1.0));
  if (w <= A.y) return 1.0;
  float tx = A.x * w;
  vec3 Q = P + N * tx * 1.8 * B.y;
  vec4 c = M * vec4(Q, 1.0); c.xyz /= c.w;
  if (c.z >= 1.0 || c.x <= 0.0 || c.y <= 0.0 || c.x >= 1.0 || c.y >= 1.0) return 1.0;
  // slope of the receiving plane across the tile, in 1/depth per uv
  vec3 T1 = normalize(cross(N, abs(N.y) < 0.9 ? vec3(0.0, 1.0, 0.0) : vec3(1.0, 0.0, 0.0))), T2 = cross(N, T1);
  float e = tx * 4.0;
  vec4 c1 = M * vec4(Q + T1 * e, 1.0), c2 = M * vec4(Q + T2 * e, 1.0);
  float iw = 1.0 / c.w;
  vec3 d1 = vec3(c1.xy / max(c1.w, 1e-3) - c.xy, 1.0 / max(c1.w, 1e-3) - iw), d2 = vec3(c2.xy / max(c2.w, 1e-3) - c.xy, 1.0 / max(c2.w, 1e-3) - iw);
  float det = d1.x * d2.y - d1.y * d2.x;
  vec2 g = abs(det) > 1e-12 ? vec2(d2.y * d1.z - d1.y * d2.z, d1.x * d2.z - d2.x * d1.z) / det : vec2(0.0);
  float gl = length(g), gm = 6.0 * (A.x / B.x) * iw; // A.x / B.x = 2 tan
  if (gl > gm) g *= gm / gl;
  float span = A.x / B.x;                       // metres across the tile at one metre
  float k = S.x * A.w / span;                   // penumbra in uv = k * (1/zb - 1/w)
  float rmin = B.x * 1.1, rmax = max(S.w, rmin * 2.0);
  float zb = max(c.w - tx * 1.5 * B.y, A.y);
  float phi = gDither(gl_FragCoord.xy) * 6.2831853;
  vec2 dir = vec2(cos(phi), sin(phi));
  const mat2 turn = mat2(-0.7373688, 0.6754903, -0.6754903, -0.6754903);
  float edge = B.x;
  float rad;
  if (S.y > 0.0) {
    rad = clamp(k * max(1.0 / S.y - iw, 0.0), rmin, rmax);
  } else {
    float rs = clamp(k * iw * 1.5, rmin * 2.0, rmax);
    float qmax = rs / max(k * iw, 1e-6);
    float hit0 = 1.0 - gqTap(R, c.xy, gqZ(A, zb), edge), hit = 0.0, deep = 0.0;
    float jit = fract(phi * 0.37 + gDither(gl_FragCoord.yx + 17.0));
    for (int i = 0; i < ${search}; i++) {
      float f = (float(i) + 0.5) / float(${search});
      vec2 o = dir * sqrt(f) * rs; dir = turn * dir;
      float wi = 1.0 / max(iw + dot(g, o), iw * 0.5) - tx * 1.5 * B.y;
      float h = 1.0 - gqTap(R, c.xy + o, gqZ(A, wi), edge);
      hit += h;
      if (h > 0.0) {
        // one staggered question per blocked tap: is the blocker further off than q?
        float u = fract(float(i) * 0.618034 + jit);
        float q = qmax * u * u;
        deep += (1.0 - gqTap(R, c.xy + o, gqZ(A, wi / (1.0 + q)), edge)) * 2.0 * u * qmax;
      }
    }
    if (hit + hit0 <= 0.0) return 1.0;
    float q = min(deep / max(hit, 1.0), qmax);
    rad = clamp(k * iw * q, rmin, rmax);
    if (hit + hit0 >= float(${search}) + 0.99 && rad < rs * 0.7) return 0.0;
  }
  float s = 0.0;
  for (int i = 0; i < ${taps}; i++) {
    float f = sqrt((float(i) + 0.5) / float(${taps}));
    vec2 o = dir * f * rad; dir = turn * dir;
    float wi = 1.0 / max(iw + dot(g, o), iw * 0.5);
    s += gqTap(R, c.xy + o, gqZ(A, wi - tx * (1.5 + 0.1 * rad / B.x) * B.y), edge);
  }
  s /= float(${taps});
  if (S.z > 0.5) { vec2 b = abs(c.xy - 0.5) * 2.0; s = mix(s, 1.0, smoothstep(0.8, 1.0, max(b.x, b.y))); }
  return s;
}
`;

export const shadePars = (taps, search = 0) => `
uniform highp sampler2DShadow tShade;
float gqTap(vec4 R, vec2 uv, float z, float edge){ return texture(tShade, vec3(R.xy + clamp(uv, edge, 1.0 - edge) * R.zw, z)); }
// Visibility through view v of the atlas. N: world normal, or zero for a point in the air.
float gqShade(int v, vec3 P, vec3 N, float soft){
  mat4 M = mat4(gqS(v, 0), gqS(v, 1), gqS(v, 2), gqS(v, 3));
  vec4 R = gqS(v, 4), A = gqS(v, 5), B = gqS(v, 6);
  float w = dot(vec4(M[0][3], M[1][3], M[2][3], M[3][3]), vec4(P, 1.0));
  if (w <= A.y) return 1.0;
  float rad = max(1.0, A.w * soft * 1.6);            // filter radius in texels
  float tx = A.x * w;                                 // metres per texel here
  vec3 Q = P + N * tx * (0.8 + rad * 0.7) * B.y;
  vec4 c = M * vec4(Q, 1.0); c.xyz /= c.w;
  if (c.z >= 1.0 || c.x <= 0.0 || c.y <= 0.0 || c.x >= 1.0 || c.y >= 1.0) return 1.0;
  float zb = max(c.w - tx * 1.2 * B.y, A.y);
  float z = A.z * (zb - A.y) / (zb * (A.z - A.y));
  float edge = B.x;
  ${taps > 1 ? `float phi = gDither(gl_FragCoord.xy) * 6.2831853, s = 0.0;
  for (int i = 0; i < ${taps}; i++) {
    float f = sqrt((float(i) + 0.5) / ${taps}.0), a = float(i) * 2.39996323 + phi;
    s += gqTap(R, c.xy + vec2(cos(a), sin(a)) * f * rad * B.x, z, edge);
  }
  return s / ${taps}.0;` : 'return gqTap(R, c.xy, z, edge);'}
}
int gqFace(vec3 d){ vec3 a = abs(d); return a.x >= a.y && a.x >= a.z ? (d.x > 0.0 ? 0 : 1) : a.y >= a.z ? (d.y > 0.0 ? 2 : 3) : (d.z > 0.0 ? 4 : 5); }
// Shadow on a face, filtered over a radius in metres. Returns visibility over the inner and the outer half of that disc.
vec2 gqFaceShade(int v, vec3 P, vec3 N, float metres){
  mat4 M = mat4(gqS(v, 0), gqS(v, 1), gqS(v, 2), gqS(v, 3));
  vec4 R = gqS(v, 4), A = gqS(v, 5), B = gqS(v, 6);
  float w = dot(vec4(M[0][3], M[1][3], M[2][3], M[3][3]), vec4(P, 1.0));
  if (w <= A.y) return vec2(1.0);
  float tx = A.x * w, rad = max(1.2, metres / tx);
  vec3 Q = P + N * (tx * 1.5 + metres * 0.35);
  vec4 c = M * vec4(Q, 1.0); c.xyz /= c.w;
  if (c.z >= 1.0 || c.x <= 0.0 || c.y <= 0.0 || c.x >= 1.0 || c.y >= 1.0) return vec2(1.0);
  float zb = max(c.w - tx * 1.5 - metres * 0.5, A.y);
  float z = A.z * (zb - A.y) / (zb * (A.z - A.y));
  float phi = gDither(gl_FragCoord.xy) * (G_TAA_ON ? 6.2831853 : 1.5); vec2 s = vec2(0.0);
  const int NT = ${Math.max(8, taps + 8)};
  for (int i = 0; i < NT; i++) {
    float f = sqrt((float(i) + 0.5) / float(NT)), a = float(i) * 2.39996323 + phi;
    float t = gqTap(R, c.xy + vec2(cos(a), sin(a)) * f * rad * B.x, z, B.x);
    if (i < NT / 2) s.x += t; else s.y += t;
  }
  s /= float(NT / 2);
  return vec2(s.x, (s.x + s.y) * 0.5);
}
${search ? softPars(taps + 4, search) : ''}
// Shadow of a table light. L points toward the light.
float gqLampShade(vec4 X, vec3 P, vec3 N, vec3 L){
  int v = X.x > 0.0 ? int(X.x) - 1 : int(-X.x) - 1 + gqFace(-L);
  ${search ? 'if (uShape.y > 0.0 || gqS(v, 7).z > 0.5) return mix(1.0, gqSoft(v, P, N), X.w);' : ''}
  return mix(1.0, gqShade(v, P, N, 1.0), X.w);
}
`;

// The rig that lights the people in a shot. Two subjects, each with its own key.
export const RIG_N = 16;
export const RIG_PARS = `
#ifndef G_RIG
#define G_RIG
uniform vec4 uRig[${RIG_N}];
// 0 subject, strength          1 axis down the body, radius      2 key position, reach
// 3 key colour, shadow view+1  4 fill colour, fill direction..   5 fill direction, specular
// 6 rim direction, rim power   7 rim colour, shadow strength     8 kept: lamps, sun, ambient, reflections
// 9 second subject, strength   10 its key position, reach        11 its key colour, share
// 12 share of the rim drawn as an outline, kept rim and fill, gobo id, gobo count    13 gobo scale, softness, eye light
// 14 direction of the eye light, warmth of shadow edges in skin    15 0
float gSkin = 0.0;   // what this fragment is, for those who say: skin, eye, hair
float gEye = 0.0;
float gHair = 0.0;
float gRigW = 0.0;   // how far the rig governs this fragment
float gRigB = 0.0;   // 1 on the second subject
float gRigBody(vec3 P, vec3 H, vec3 ax, float r){
  vec3 d = P - H; float t = clamp(dot(d, ax), -0.15, 1.7);
  return 1.0 - smoothstep(r, r + 0.35, length(d - ax * t));
}
// Finds how far the rig governs world point P. fig: 1 for a figure, 0 for the set around it.
void gRigBegin(vec3 P, float fig){
  gRigW = 0.0; gRigB = 0.0;
  if (uRig[0].w <= 0.0) return;
  float r = uRig[1].w * mix(0.55, 1.0, fig);
  float a = gRigBody(P, uRig[0].xyz, uRig[1].xyz, r);
  float b = uRig[9].w > 0.0 ? gRigBody(P, uRig[9].xyz, vec3(0.0, -1.0, 0.0), r) : 0.0;
  if (b > a) { gRigB = 1.0; gRigW = b * uRig[9].w; } else gRigW = a * uRig[0].w;
}
float gRigKeep(float k){ return mix(1.0, k, gRigW); }
// Light of the rig's key arriving at P, before shadow. L points toward the key.
vec3 gRigKey(vec3 P, out vec3 L){
  vec4 K = gRigB > 0.5 ? uRig[10] : uRig[2]; vec3 C = gRigB > 0.5 ? uRig[11].rgb : uRig[3].rgb;
  vec3 H = gRigB > 0.5 ? uRig[9].xyz : uRig[0].xyz;
  vec3 v = K.xyz - P; float d = length(v); L = v / max(d, 1e-4);
  float d0 = length(K.xyz - H);
  float fall = clamp((d0 * d0) / (d * d + 0.02), 0.0, 2.0); fall = mix(1.0, fall, 0.6);
  float down = length(P - H);
  fall *= mix(1.0, 0.1, smoothstep(0.16, K.w, down));
  return C * fall;
}
// Light from behind that catches the edge of head and shoulders. L points toward it.
vec3 gRigEdge(vec3 P, out vec3 L){
  L = uRig[6].xyz;
  vec3 H = gRigB > 0.5 ? uRig[9].xyz : uRig[0].xyz;
  return uRig[7].rgb * mix(1.0, 0.15, smoothstep(0.2, 0.9, distance(P, H))) * (gRigB > 0.5 ? uRig[11].w : 1.0);
}
// Ambient light as the rig leaves it, with its fill. N world normal.
vec3 gRigAmb(vec3 E, vec3 N){
  if (gRigW <= 0.0) return E;
  float k = 0.35 + 0.65 * clamp(dot(N, uRig[5].xyz) * 0.5 + 0.5, 0.0, 1.0);
  return E * gRigKeep(uRig[8].z) + uRig[4].rgb * k * gRigW * (gRigB > 0.5 ? uRig[11].w : 1.0);
}
#endif
`;
