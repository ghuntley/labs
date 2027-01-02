// Shader side of baked light. The renderer pastes this into its lit materials and calls
// bkBegin, bkVis and bkIndirect. See README.md.

export const PARS = (o = {}) => `
#define BK_SEAM 2
uniform highp sampler3D tBkVol;
uniform vec4 uBkLo;    // grid origin, on
uniform vec4 uBkK;     // 1 / grid size, number of slabs
uniform vec4 uBkN;     // probes per axis, cell size
uniform vec4 uBkG;     // irradiance scale, surface scale, correction scale, correction on
uniform vec4 uBkE;     // 1 / reference gain (0: gain already in uBkG), 0, 0, 0
uniform vec4 uBkA;     // ambient kept, ambient shaping, occlusion on bounce, directionality
uniform vec4 uBkB;     // shadow strength, shadow strength on figures, specular response, debug view
uniform vec4 uBkC;     // visibility slabs in use, outdoors, figure bounce, figure ambient
uniform vec4 uBkD;     // shaping of lamp light on surfaces, on figures, shared shaping on, occlusion on specular
${o.surf ? `uniform highp sampler2D tBkSurf;
uniform vec4 uBkS0;    // origin of the patch grid, cell size
uniform vec4 uBkS1;    // cells per axis, texels per patch side
uniform vec4 uBkS2;    // atlas width, height, first row of patches, patches per row
uniform vec4 uBkS3;    // band height, depth tolerance, on, 0` : ''}

vec3 bkQ; vec3 bkN; vec3 bkP;
float bkWt = 0.0; float bkKind = 0.0;
vec4 bkV0 = vec4(1.0); vec4 bkV1 = vec4(1.0);
vec2 bkUv = vec2(0.0); float bkCov = 0.0; vec4 bkSd = vec4(0.0); vec4 bkB5 = vec4(0.5, 0.5, 0.5, 1.0); float bkPool = 1.0;

vec4 bkSlab(vec3 q, float s){ return textureLod(tBkVol, vec3(q.xy, (q.z + s) / uBkK.w), 0.0); }
${o.surf ? `
vec4 bkBand(float b){ return textureLod(tBkSurf, bkUv + vec2(0.0, b * uBkS3.x / uBkS2.y), 0.0); }
// Finds the patch holding this point of the surface.
float bkFind(vec3 P, int a, float sg){
  vec3 q = (P - uBkS0.xyz) / uBkS0.w;
  vec3 c = floor(q);
  if (any(lessThan(c, vec3(0.0))) || any(greaterThanEqual(c, uBkS1.xyz))) return 0.0;
  vec3 f = q - c;
  vec3 t = a == 0 ? f.xyz : a == 1 ? f.yzx : f.zxy;   // depth, u, v
  float i = ((c.z * uBkS1.y + c.y) * uBkS1.x + c.x) * 6.0 + float(a * 2) + (sg < 0.0 ? 1.0 : 0.0);
  float row = floor((i + 0.5) / uBkS2.x);
  vec4 e = texelFetch(tBkSurf, ivec2(int(i - row * uBkS2.x + 0.5), int(row)), 0) * 255.0;
  float id = floor(e.r + 0.5) + floor(e.g + 0.5) * 256.0 - 1.0;
  if (id < 0.0) return 0.0;
  vec2 zr = (e.ba / 255.0 * 1.5 - 0.25);
  float off = max(max(zr.x - t.x, t.x - zr.y), 0.0) * uBkS0.w;
  float w = 1.0 - smoothstep(uBkS3.y, uBkS3.y * 2.5, off);
  if (w <= 0.0) return 0.0;
  float R = uBkS1.w, T = R + 2.0, py = floor((id + 0.5) / uBkS2.w), px = id - py * uBkS2.w;
  bkUv = (vec2(px, py) * T + vec2(1.0, 1.0 + uBkS2.z) + t.yz * R) / uBkS2.xy;
  return w;
}` : ''}

void bkBegin(vec3 P, vec3 N, vec3 V, float kind){
  bkWt = 0.0; bkCov = 0.0; bkV0 = vec4(1.0); bkV1 = vec4(1.0); bkPool = 1.0;
  if (uBkLo.w <= 0.0) return;
  bkP = P; bkN = N; bkKind = kind;
  // look up a little off the surface, on the side being seen
  vec3 off = kind > 0.5 ? (N * 0.35 + V * 0.25) : N * 0.6;
  vec3 q = (P + off * uBkN.w - uBkLo.xyz) * uBkK.xyz;
  vec3 h = 0.5 / uBkN.xyz;
  vec3 in3 = smoothstep(vec3(-0.08), vec3(0.0), q) * smoothstep(vec3(-0.08), vec3(0.0), 1.0 - q);
  bkWt = uBkLo.w * (uBkC.y > 0.5 ? in3.x * in3.y * in3.z : 1.0);
  bkQ = clamp(q, h, 1.0 - h);
  if (bkWt <= 0.0) return;
  if (uBkC.x > 0.5) bkV0 = bkSlab(bkQ, 2.0);
  if (uBkC.x > 1.5) bkV1 = bkSlab(bkQ, 3.0);
  bkB5 = bkSlab(bkQ, 5.0); bkPool = bkB5.a;
  ${o.surf ? `if (kind < 0.5 && uBkS3.z > 0.5) {
    vec3 an = abs(N);
    int a = an.x > an.y ? (an.x > an.z ? 0 : 2) : (an.y > an.z ? 1 : 2);
    bkCov = bkFind(P, a, a == 0 ? N.x : a == 1 ? N.y : N.z);
    if (bkCov <= 0.0) { // try the next best axis
      int b = a == 0 ? (an.y > an.z ? 1 : 2) : a == 1 ? (an.x > an.z ? 0 : 2) : (an.x > an.y ? 0 : 1);
      float m = b == 0 ? an.x : b == 1 ? an.y : an.z;
      if (m > 0.5) bkCov = bkFind(P, b, b == 0 ? N.x : b == 1 ? N.y : N.z);
    }
    if (bkCov > 0.0) {
      bkSd = bkBand(1.0);
      if (uBkC.x > 0.5 || uBkD.z > 0.5) { vec4 sv = bkBand(2.0); bkV0 = mix(bkV0, vec4(sv.rgb, bkSd.a), bkCov); bkPool = mix(bkPool, sv.a, bkCov); }
    }
  }` : ''}
  float k = (kind > 0.5 ? uBkB.y : uBkB.x) * bkWt;
  bkV0 = 1.0 - (1.0 - bkV0) * k; bkV1 = 1.0 - (1.0 - bkV1) * k;
  bkPool = 1.0 - (1.0 - bkPool) * (kind > 0.5 ? uBkD.y : uBkD.x) * bkWt;
}

float bkVis(float ch){
  if (uBkB.w > 0.5) return 0.0;
  if (ch < 0.5) return 1.0;
  if (ch > 8.5) return bkPool;
  int i = int(ch - 0.5);
  vec4 v = i < 4 ? bkV0 : bkV1; i = i & 3;
  return (i == 0 ? v.x : i == 1 ? v.y : i == 2 ? v.z : v.w) * bkPool;
}

// The same for a point in the air, without bkBegin. For haze and particles.
float bkAir(vec3 P, float ch){
  if (ch < 0.5 || uBkLo.w <= 0.0) return 1.0;
  vec3 q = (P - uBkLo.xyz) * uBkK.xyz;
  if (any(lessThan(q, vec3(0.0))) || any(greaterThan(q, vec3(1.0)))) return 1.0;
  vec3 h = 0.5 / uBkN.xyz; q = clamp(q, h, 1.0 - h);
  float v = 1.0;
  if (ch < 8.5) { int i = int(ch - 0.5); vec4 t = bkSlab(q, i < 4 ? 2.0 : 3.0); i = i & 3; v = 1.0 - (1.0 - (i == 0 ? t.x : i == 1 ? t.y : i == 2 ? t.z : t.w)) * uBkB.x; }
  return mix(1.0, v * (1.0 - (1.0 - bkSlab(q, 5.0).a) * uBkD.x), uBkLo.w);
}

// Irradiance toward n relative to the mean, from an L1 probe (after Geomerics' reconstruction).
float bkL1(vec3 d, vec3 n){
  float l = length(d); if (l < 1e-3) return 1.0;
  float r = min(l * 0.5, 0.95), q = 0.5 + 0.5 * dot(d / l, n);
  float p = 1.0 + 2.0 * r, a = (1.0 - r) / (1.0 + r);
  return a + (1.0 - a) * (p + 1.0) * pow(q, p);
}

float bkIndirect(vec3 wN, vec3 R, float rough, inout vec3 E, inout vec3 amb, inout float ao, out float spec){
  spec = 1.0;
  if (bkWt <= 0.0) return 0.0;
  bool fig = bkKind > 0.5;
  vec4 s0 = bkSlab(bkQ, 0.0), s1 = bkSlab(bkQ, 1.0);
  float gk = uBkE.x > 0.0 ? uVolP.w * uOn2.x * uBkE.x : 1.0;
  vec3 c0 = s0.rgb * s0.rgb * uBkG.x * gk;
  vec3 d = (s1.xyz - 0.5) * 3.2 * uBkA.w;
  vec3 bent = bkB5.xyz * 2.0 - 1.0;
  float open = s0.a;
  vec3 e = c0 * bkL1(d, wN);
  float occ = open, wide = uBkC.y > 0.5 ? s1.a : open;
  vec3 ld = d;
  ${o.surf ? `if (bkCov > 0.0) {
    vec4 t = bkBand(0.0);
    vec3 se = t.rgb * t.rgb * uBkG.y * gk;
    if (uBkG.w > 0.5) { vec4 cr = bkSlab(bkQ, 4.0); se = se * (cr.a * 2.0) + cr.rgb * cr.rgb * uBkG.z * gk; }
    vec3 sd = bkSd.xyz * 2.0 - 1.0; float sl = length(sd);
    if (sl > 0.02) {
      vec3 L = sd / sl; float k = min(sl * 1.6, 1.0) * uBkA.w;
      float resp = (dot(wN, L) * 0.5 + 0.5) / max(dot(bkN, L) * 0.5 + 0.5, 0.25);
      se *= mix(1.0, clamp(resp, 0.4, 1.8), min(k, 1.0));
    }
    e = mix(e, se, bkCov); occ = mix(occ, t.a, bkCov); wide = mix(wide, t.a, bkCov);
    ld = mix(d, sd * 1.4, bkCov);
    bent = mix(bent, sd, bkCov * 0.7);
  }` : ''}
  // the look's flat ambient takes the shape of the space
  float bl = length(bent);
  float facing = bl > 1e-3 ? dot(wN, bent / bl) : 0.0;
  float shapeA = clamp(1.0 + facing * min(bl, 1.0) * 0.9, 0.35, 1.5);
  float ambK = mix(1.0, wide * shapeA, uBkA.y) * (fig ? uBkC.w : uBkA.x);
  vec3 a2 = amb * ambK;
  e *= fig ? uBkC.z : mix(1.0, occ, uBkA.z * (1.0 - bkCov));
  // reflections follow the light that is really here
  float ll = length(ld);
  float toward = ll > 1e-3 ? dot(R, ld / ll) : 0.0;
  float sp = mix(1.0, clamp(1.0 + toward * min(ll, 1.2) * 0.6, 0.5, 1.6), uBkB.z);
  if (uBkB.w > 0.5) { // debug views
    float m = uBkB.w;
    vec3 dbg = m < 1.5 ? e : m < 2.5 ? vec3(occ) * 0.5 : m < 3.5 ? vec3(bkV0.rgb) * 0.5 : m < 4.5 ? (ld * 0.5 + 0.5) * 0.5 : m < 5.5 ? vec3(1.0 - bkCov, bkCov, 0.1) * 0.5 : m < 6.5 ? a2 : vec3(bkPool) * 0.5;
    E = dbg * (m < 1.5 || (m > 5.5 && m < 6.5) ? 12.0 : 3.0); amb = vec3(0.0); ao = 1.0; spec = 0.0; return 1.0;
  }
  E = mix(E, e, bkWt); amb = mix(amb, a2, bkWt); spec = mix(1.0, sp, bkWt);
  ao *= mix(1.0, occ, bkWt * uBkD.w);
  return bkWt;
}
`;
