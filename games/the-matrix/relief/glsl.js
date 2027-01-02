// GLSL for parallax occlusion mapping. Identifiers start with `rl`.

export const f = v => { const s = (+v).toFixed(5).replace(/0+$/, ''); return s.endsWith('.') ? s + '0' : s; };

// rlG (shared): 0 = main pass on, metres per pixel at 1 m, fade scale, shadow scale
// rlO (per draw): x = relief scale for this mesh
// rlM (per material): 0 = depth, 1/(hi-lo), lo, shadow   1 = reach in metres, cut, cavity, spare
export const COMMON_PARS = /* glsl */`
uniform vec4 rlG[4];
uniform vec4 rlM[6];
uniform vec4 rlO;
`;

export function pomPars(T, K) {
  return /* glsl */`
#define RL_MAX ${T.steps[1]}
#define RL_MIN ${f(T.steps[0])}
vec3 rlJu = vec3(0.0), rlJv = vec3(0.0), rlNw = vec3(0.0, 1.0, 0.0);
vec2 rlUv = vec2(0.0);
float rlDepth = 0.0, rlHit = 1.0, rlLod = 0.0, rlWater = 0.0, rlAmt = 0.0, rlShK = 0.0, rlPx = 0.0;
mat2 rlRa = mat2(1.0), rlRb = mat2(1.0);
vec2 rlOa = vec2(0.0), rlOb = vec2(0.0);
float rlBl = 0.0;

float rlRaw(vec2 uv, float lod){
#ifdef RL_ANTI
  float a = textureLod(normalMap, rlRa * uv + rlOa, lod).b;
  #if ${T.level} >= 3
  if (rlBl > 0.0) a = mix(a, textureLod(normalMap, rlRb * uv + rlOb, lod).b, rlBl);
  #endif
  return a;
#else
  return textureLod(normalMap, uv, lod).b;
#endif
}
float rlH(vec2 uv){ return max(clamp((rlRaw(uv, rlLod) - rlM[0].z) * rlM[0].y, 0.0, 1.0), rlWater); }

// Sets up the mapping from world offsets to uv offsets. Returns false when there is nothing to march.
// P: view-space position. dx, dy: its derivatives. s0, s1: derivatives of uv.
bool rlSetup(vec3 P, vec3 q0, vec3 q1, vec2 s0, vec2 s1, out vec3 D, out float c, out float dist){
  D = vec3(0.0, 0.0, -1.0); c = 1.0; dist = length(P);
  float depth = rlM[0].x * rlO.x * rlG[0].x;
  float reach = rlM[1].x * rlG[0].z;
  if (depth <= 0.0 || dist >= reach) return false;
  vec3 n = cross(q0, q1); float nl = length(n);
  if (nl < 1e-20) return false;
  n /= nl;
  vec3 r0 = cross(q1, n), r1 = cross(n, q0);
  float det = dot(q0, r0);
  if (abs(det) < 1e-24) return false;
  mat3 toW = transpose(mat3(viewMatrix));
  rlJu = toW * ((r0 * s0.x + r1 * s1.x) / det);
  rlJv = toW * ((r0 * s0.y + r1 * s1.y) / det);
  rlNw = toW * n;
  D = toW * (isOrthographic ? vec3(0.0, 0.0, -1.0) : P / dist);
  c = -dot(D, rlNw);
  if (c <= 0.0) return false;
  float px = max(rlG[0].y * (isOrthographic ? 1.0 : dist), 1e-6);
  float shift = depth * sqrt(max(1.0 - c * c, 0.0)) / px;
  float amt = (1.0 - smoothstep(reach * ${f(1 - K.fadeShare)}, reach, dist)) * smoothstep(${f(T.fadePx)}, ${f(T.fadePx * 3)}, shift + depth * 0.25 / px);
  if (amt <= 0.01) return false;
  rlAmt = amt; rlDepth = depth * amt; rlPx = shift * amt;
  vec2 ts = vec2(textureSize(normalMap, 0));
  vec2 a = s0 * ts, b = s1 * ts;
  float la = dot(a, a), lb = dot(b, b);
  rlLod = max(0.5 * log2(max(sqrt(la * lb), max(la, lb) / 16.0)) + ${f(T.lodBias)}, 0.0);
  rlShK = rlM[0].w * rlG[0].w * amt * (1.0 - smoothstep(reach * ${f(K.shadowFade * 0.6)}, reach * ${f(K.shadowFade)}, dist));
  return true;
}

vec2 rlMap(vec3 o){ return vec2(dot(rlJu, o), dot(rlJv, o)); }

// Marches the view ray. Returns the uv offset.
vec2 rlMarch(vec2 uv, vec3 D, float c){
  vec3 side = D + rlNw * c;
  float slope = 1.0 / max(c, ${f(1 / K.maxSlope)});
  vec2 full = rlMap(side) * (rlDepth * slope);
  vec2 ts = vec2(textureSize(normalMap, 0));
  float texels = length(full * ts) / exp2(rlLod);
  float want = clamp(min(RL_MIN + rlPx / ${f(T.pxPerStep)}, 2.0 + texels * 0.6), 2.0, float(RL_MAX));
  int n = int(want + 0.5);
  // Keep each step near a few texels of the level being read, so fine detail cannot alias.
  rlLod += max(log2(max(texels / float(n), 1.0)) - 1.5, 0.0);
  float dt = 1.0 / float(n);
  float h0 = rlH(uv);
  float t = 0.0, prevT = 0.0, prevGap = 1.0 - h0, gap = prevGap;
  if (prevGap > 0.002) {
    for (int i = 1; i <= MXN(RL_MAX); i++) {
      if (i > n) break;
      t = float(i) * dt;
      gap = (1.0 - t) - rlH(uv + full * t);
      if (gap <= 0.0) break;
      prevT = t; prevGap = gap;
    }
    gap = min(gap, 0.0);
    float a = prevT, ga = prevGap, b = t, gb = gap;
    for (int i = 0; i < MXN(${T.refine}); i++) {
      float m = a + (b - a) * clamp(ga / max(ga - gb, 1e-5), 0.15, 0.85);
      float gm = (1.0 - m) - rlH(uv + full * m);
      if (gm > 0.0) { a = m; ga = gm; } else { b = m; gb = gm; }
    }
    t = a + (b - a) * clamp(ga / max(ga - gb, 1e-5), 0.0, 1.0);
  }
  rlHit = 1.0 - t;
  rlUv = uv + full * t;
  return full * t;
}

#if ${T.shadowSteps} > 0
// Visibility of a light in direction L from the point the view ray hit.
float rlShadow(vec3 L){
  if (rlShK <= 0.01 || rlHit > 0.97) return 1.0;
  float nl = dot(L, rlNw);
  if (nl <= 0.02) return 1.0;
  vec2 full = rlMap(L - rlNw * nl) * (rlDepth / max(nl, ${f(1 / K.shadowMaxSlope)}));
  float room = 1.0 - rlHit, occ = 0.0, lod = rlLod + 0.5;
  for (int i = 1; i <= MXN(${T.shadowSteps}); i++) {
    float u = float(i) / ${f(T.shadowSteps)};
    float rise = room * u * (0.4 + 0.6 * u);
    float hs = clamp((rlRaw(rlUv + full * rise, lod) - rlM[0].z) * rlM[0].y, 0.0, 1.0);
    float over = hs - (rlHit + rise) - 0.02;
    occ = max(occ, over * ${f(K.shadowSoft)} / (0.5 + rise * 2.0));
  }
  return 1.0 - clamp(occ, 0.0, 1.0) * rlShK * smoothstep(0.02, 0.15, nl);
}
#endif
`;
}

// Lamp self-shadowing: the strongest few lamps at this pixel are traced before lighting.
export function lightPars(T) {
  if (!T.shadowSteps) return '';
  const n = T.lamps;
  return /* glsl */`
float rlSun(vec3 L, vec3 col){ return (rlShK > 0.01 && col.r + col.g + col.b > 0.0) ? rlShadow(L) : 1.0; }
#define MX_XSUN(L) rlSun(L, directLight.color)
${n ? `
ivec4 rlLi = ivec4(-1); vec4 rlLv = vec4(1.0);
float rlLamp(int i){ return i == rlLi.x ? rlLv.x : i == rlLi.y ? rlLv.y : i == rlLi.z ? rlLv.z : 1.0; }
#define MX_XLAMP(L, i) rlLamp(i)
void rlLamps(vec3 wp){
  if (rlShK <= 0.01 || rlHit > 0.97 || MX_LIGHTS.x < 0.5) return;
  int cell = mxCell(wp); if (cell < 0) return;
  vec4 w = vec4(0.0); vec4 ids = vec4(0.0);
  int cnt = int(MX_LIGHTS.y) * 4;
  for (int j = 0; j < cnt; j++) {
    if ((j & 3) == 0) ids = mxCellFetch(cell + (j >> 2));
    float fid = ids.x; ids = ids.yzwx;
    if (fid < 0.5) break;
    int li = int(fid) - 1;
    vec4 A = mxLd(li, 0); vec3 Lw = A.xyz - wp; float d2 = dot(Lw, Lw);
    if (d2 > A.w * A.w) continue;
    float nl = dot(Lw, rlNw) * inversesqrt(max(d2, 1e-6));
    if (nl <= 0.02) continue;
    vec4 B = mxLd(li, 1);
    int fl = int(B.w + 0.5);
    if ((fl & 4) != 0) continue;
    #ifdef MX_BAKED
    if ((fl & 1) != 0) continue;
    #endif
    float e = mxLum(B.rgb) * mxAtten(d2, A.w, 0.1) * nl;
    if (e > w.x) { w = vec4(e, w.xyz); rlLi = ivec4(li, rlLi.xyz); }
    else if (e > w.y) { w = vec4(w.x, e, w.yz); rlLi = ivec4(rlLi.x, li, rlLi.yz); }
    else if (e > w.z) { w = vec4(w.xy, e, w.z); rlLi = ivec4(rlLi.xy, li, rlLi.z); }
    else if (e > w.w) { w.w = e; rlLi.w = li; }
  }
  // Fade each lamp against the first one left out, so a change of rank never pops.
  float cutW = w[${n}];
  for (int k = 0; k < MXN(${n}); k++) {
    if (rlLi[k] < 0) break;
    vec3 L = normalize(mxLd(rlLi[k], 0).xyz - wp);
    float fadeK = clamp((w[k] - cutW) / max(w[k] * 0.5, 1e-6), 0.0, 1.0);
    rlLv[k] = mix(1.0, rlShadow(L), fadeK);
  }
}
` : '#define MX_XLAMP(L, i) 1.0'}
`;
}
