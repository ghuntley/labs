// GLSL for surface relief. Identifiers start with `rl`.
//
// rlG, shared:   0 main pass, metres per pixel at 1 m, reach scale, shadow scale
//                1 imperfect, weather, wear, scattering (scales for the set)
//                2 damp, dust, outdoors, floor height
//                3 cutting reach, finish on, debug view, finish reach
// rlO, per draw: x relief scale, y geometry data present, z finish scale, w distance scale
// rlM, per material:
//   0 depth, 1/(hi-lo), lo, shadow        1 reach, cut, cavity, mean height
//   2 imperfect, weather, wear, sss       3 smudge, scratch, grain, wear style
//   4 grime, dust, streak, damp           5 rust, porosity, thin, seed
//   6 wear colour, has wear colour        7 height in blue, library grime kept, library wear kept, has height
//   8 period in texels and height of fine ripple along u, then along v;
//     on library materials, the heights below which 10, 35, 65 and 95% of the surface lies

export const f = v => { const s = (+v).toFixed(5).replace(/0+$/, ''); return s.endsWith('.') ? s + '0' : s; };

export const COMMON_PARS = /* glsl */`
uniform vec4 rlG[4];
uniform vec4 rlM[9];
uniform vec4 rlO;
`;

// ------------------------------------------------------------------ geometry data
export function geoVert(o) {
  return {
    pars: /* glsl */`
attribute vec4 rlA; attribute vec4 rlB;
varying vec4 vRlA; varying vec4 vRlB;
uniform vec4 rlO;
${o.anchor ? 'varying vec3 vRlL;' : ''}
${o.cut ? 'attribute vec4 rlS; attribute vec4 rlK; attribute vec2 rlK2;\nvarying vec4 vRlS; varying vec2 vRlK;' : ''}
`,
    main: /* glsl */`
{
  float rlSc = rlO.w;
  vRlA = rlA * rlSc; vRlB = rlB * rlSc;
  ${o.anchor ? `mat4 rlW = modelMatrix;
  #ifdef USE_INSTANCING
  rlW = modelMatrix * instanceMatrix;
  #endif
  // Position fixed to the object, in metres, so the pattern travels with it. The object's axis
  // nearest to vertical becomes y.
  vec3 sc3 = max(vec3(length(rlW[0].xyz), length(rlW[1].xyz), length(rlW[2].xyz)), vec3(1e-6));
  vec3 lp = transformed * sc3, ul = vec3(rlW[0].y, rlW[1].y, rlW[2].y) / sc3, au = abs(ul);
  if (au.x > au.y && au.x > au.z) lp = vec3(lp.y, lp.x * sign(ul.x), lp.z);
  else if (au.z > au.y) lp = vec3(lp.x, lp.z * sign(ul.z), lp.y);
  vRlL = lp;
  #ifdef USE_INSTANCING
  vRlL += fract(sin(vec3(float(gl_InstanceID)) * vec3(12.9898, 78.233, 37.719)) * 43758.5453) * 17.0;
  #endif` : ''}
  ${o.cut ? `vRlS = rlS; vRlK = vec2(0.0);
  if (rlK.w > 0.0) {
    mat4 rlMV = modelViewMatrix;
    #ifdef USE_INSTANCING
    rlMV = modelViewMatrix * instanceMatrix;
    #endif
    vec3 n = normalize(transformedNormal), d = normalize(mvPosition.xyz);
    vec3 t = d - n * dot(d, n); float tl = length(t);
    vec3 ax = normalize(mat3(rlMV) * rlK.xyz);
    float cs = tl > 1e-4 ? dot(t / tl, ax) : 0.0; cs *= cs;
    vRlK = vec2((rlK.w * cs + rlK2.x * (1.0 - cs)) / rlSc, rlK2.y);
  }` : ''}
}`,
  };
}
export const geoFrag = o => `varying vec4 vRlA; varying vec4 vRlB;\n${o.anchor ? 'varying vec3 vRlL;\n' : ''}${o.cut ? 'varying vec4 vRlS; varying vec2 vRlK;' : ''}\n`;

// ------------------------------------------------------------------ parallax
export function pomPars(T, K, o) {
  const H = o.lib ? 'rlHeight' : 'normalMap', rd = uv => (o.lib ? `dot(textureLod(${H}, ${uv}, lod).rb, vec2(1.0 - rlM[7].x, rlM[7].x))` : `textureLod(${H}, ${uv}, lod).b`);
  return /* glsl */`
${o.lib ? 'uniform sampler2D rlHeight;' : ''}
#define RL_MAX ${T.steps[1]}
#define RL_MIN ${f(T.steps[0])}
vec3 rlJu = vec3(0.0), rlJv = vec3(0.0), rlNw = vec3(0.0, 1.0, 0.0);
vec2 rlUv = vec2(0.0);
float rlDepth = 0.0, rlHit = 1.0, rlLod = 0.0, rlWater = 0.0, rlAmt = 0.0, rlShK = 0.0, rlPx = 0.0;
${o.anti ? 'mat2 rlRa = mat2(1.0), rlRb = mat2(1.0); vec2 rlOa = vec2(0.0), rlOb = vec2(0.0); float rlBl = 0.0;' : ''}
${o.cut ? 'bool rlGone = false; float rlCutK = 0.0, rlKap = 0.0; vec3 rlR0 = vec3(0.0), rlR1 = vec3(0.0); vec4 rlE0 = vec4(0.0), rlE1 = vec4(0.0);' : ''}

float rlRaw(vec2 uv, float lod){
${o.anti ? `  float a = ${rd('rlRa * uv + rlOa')};
  ${T.level >= 3 ? `if (rlBl > 0.0) a = mix(a, ${rd('rlRb * uv + rlOb')}, rlBl);` : ''}
  return a;` : `  return ${rd('uv')};`}
}
float rlNorm(float h){ return clamp((h - rlM[0].z) * rlM[0].y, 0.0, 1.0); }
float rlH(vec2 uv){ return max(rlNorm(rlRaw(uv, rlLod)), rlWater); }
${o.lib ? `// Water level that covers this share of the surface.
float rlLevel(float s){
  vec4 q = rlM[8];
  if (s < 0.1) return q.x * s * 10.0;
  if (s < 0.35) return mix(q.x, q.y, (s - 0.1) * 4.0);
  if (s < 0.65) return mix(q.y, q.z, (s - 0.35) * 3.3333);
  if (s < 0.95) return mix(q.z, q.w, (s - 0.65) * 3.3333);
  return mix(q.w, 1.1, (s - 0.95) * 20.0);
}` : ''}
vec2 rlMap(vec3 o){ return vec2(dot(rlJu, o), dot(rlJv, o)); }

// Maps world offsets on the surface to uv offsets. P is the view-space position, q0 q1 and
// s0 s1 the screen derivatives of position and uv, Ns the shading normal in view space.
bool rlSetup(vec3 P, vec3 q0, vec3 q1, vec2 s0, vec2 s1, vec3 Ns, out vec3 D, out float c){
  D = vec3(0.0, 0.0, -1.0); c = 1.0;
  float dist = length(P);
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
  r0 /= det; r1 /= det;
  rlJu = toW * (r0 * s0.x + r1 * s1.x);
  rlJv = toW * (r0 * s0.y + r1 * s1.y);
  vec3 Dv = isOrthographic ? vec3(0.0, 0.0, -1.0) : P / dist;
  ${o.geo ? `if (rlO.y > 0.5) depth = min(depth, max(vRlB.w * ${f(K.depthPerWidth)}, 0.002));` : ''}
  ${o.cut ? `rlR0 = toW * r0; rlR1 = toW * r1;
  if (rlO.y > 0.5 && vRlK.x > 0.05) {
    // On curved surfaces follow the smooth normal, so facets do not show.
    rlKap = vRlK.x;
    n = normalize(Ns); if (dot(n, Dv) > 0.0) n = -n;
    depth = min(depth, ${f(K.depthPerRadius)} / rlKap);
  }` : ''}
  rlNw = toW * n; D = toW * Dv;
  c = max(-dot(D, rlNw), 0.0);
  if (c <= 1e-4) { ${o.cut ? 'if (rlKap <= 0.0) return false; c = 1e-3;' : 'return false;'} }
  float px = max(rlG[0].y * (isOrthographic ? 1.0 : dist), 1e-6);
  float shift = depth * sqrt(max(1.0 - c * c, 0.0)) / px;
  float amt = (1.0 - smoothstep(reach * ${f(1 - K.fadeShare)}, reach, dist)) * smoothstep(${f(T.fadePx)}, ${f(T.fadePx * 3)}, shift + depth * 0.25 / px);
  if (amt <= 0.01) return false;
  rlAmt = amt; rlDepth = depth * amt; rlPx = shift * amt;
  ${o.cut ? `if (rlM[1].y > 0.5 && rlO.y > 0.5) rlCutK = (1.0 - smoothstep(rlG[3].x * ${f(1 - K.cutFade)}, max(rlG[3].x, 0.01), dist)) * smoothstep(0.3, 0.8, amt);` : ''}
  vec2 ts = vec2(textureSize(${H}, 0));
  vec2 a = s0 * ts, b = s1 * ts;
  float la = dot(a, a), lb = dot(b, b);
  rlLod = max(0.5 * log2(max(max(sqrt(la * lb), max(la, lb) / 16.0), 1e-8)) + ${f(T.lodBias)}, 0.0);
  ${o.lib ? '' : `if (rlM[8].y + rlM[8].w > 0.0) {
    // Fine ripple a few pixels wide would beat against the pixel grid. Fade it out where the
    // shift it causes is a fair share of its period.
    vec2 per = rlM[8].xz, amp = rlM[8].yw;
    vec2 perPx = per / max(vec2(length(vec2(a.x, b.x)), length(vec2(a.y, b.y))), vec2(1e-4));
    vec2 rel = abs(rlMap(D + rlNw * c)) * ts * (rlDepth / max(c, ${f(1 / K.maxSlope)})) * amp / per;
    vec2 k = (1.0 - smoothstep(${f(K.ripplePx[0])}, ${f(K.ripplePx[1])}, perPx)) * smoothstep(${f(K.rippleShift[0])}, ${f(K.rippleShift[1])}, rel);
    vec2 l = mix(vec2(rlLod), max(log2(per), vec2(rlLod)), k);
    rlLod = max(l.x, l.y);
  }`}
  rlShK = rlM[0].w * rlG[0].w * amt * (1.0 - smoothstep(reach * ${f(K.shadowFade * 0.6)}, reach * ${f(K.shadowFade)}, dist));
  return true;
}

int rlSteps(vec2 full){
  float texels = length(full * vec2(textureSize(${H}, 0))) / exp2(rlLod);
  float want = clamp(min(RL_MIN + rlPx / ${f(T.pxPerStep)}, 2.0 + texels * 0.6), 2.0, float(RL_MAX));
  int n = int(want + 0.5);
  // Keep each step within a few texels of the level being read, so fine detail cannot alias.
  rlLod += max(log2(max(texels / float(n), 1.0)) - ${f(K.stepTexels)}, 0.0);
  return n;
}
${o.cut ? `
// Depth in metres at which a ray sinking through the surface leaves it by a convex edge.
// perM: sideways travel per metre sunk.
float rlExit(vec3 perM){
  float best = 1e9;
  for (int i = 0; i < 4; i++) {
    float k = vRlS[i] * 16.0;
    if (k > 8.0) continue;
    float rate = dot(rlR0 * rlE0[i] + rlR1 * rlE1[i], perM) + k;
    if (rate < -1e-4) best = min(best, max(vRlA[i], 0.0) / -rate);
  }
  return best;
}
#define RL_Z(s) ((cc * (s) - 0.5 * kap * (s) * (s)) / rlDepth)
` : ''}
// Marches the view ray and returns the uv offset.
vec2 rlMarch(vec2 uv, vec3 D, float c){
  vec3 side = D + rlNw * c;
  float lim = max(c, ${f(1 / K.maxSlope)});
  ${o.cut ? `float tEnd = 1.0;
  if (rlKap > 0.0) {
    float kap = rlKap, cc = c;
    float zMax = cc * cc / (2.0 * kap) / rlDepth;
    // Partial allowance limits how deep a cut may go, so cutting eases in.
    float allow = clamp((vRlK.y - 0.2) / 0.8, 0.0, 1.0) * rlCutK;
    bool open = false; float sEnd = 0.0;
    if (zMax < 1.0) {
      sEnd = 2.0 * cc / kap;
      if (zMax < allow && sEnd < rlDepth * ${f(K.maxSlope * 2)}) open = true;
      else {
        // No cutting here: flatten the curve until the ray is sure to land.
        cc = max(cc, ${f(1 / K.maxSlope)});
        kap = min(kap, 0.98 * cc * cc / (2.0 * rlDepth));
      }
    }
    if (!open) sEnd = min((cc - sqrt(max(cc * cc - 2.0 * kap * rlDepth, 0.0))) / kap, rlDepth * ${f(K.maxSlope * 2)});
    // the arc runs a little longer than its chord
    vec2 per = rlMap(side) * (1.0 + 0.12 * min(kap * sEnd, 1.5));
    int n = rlSteps(per * sEnd);
    if (open) n = max(n, ${Math.min(T.steps[1], 10)});
    float ds = sEnd / float(n);
    float gap = 1.0 - rlH(uv), s = 0.0, ps = 0.0, pg = gap; bool hit = gap <= 0.002;
    if (!hit) for (int i = 1; i <= MXN(RL_MAX); i++) {
      if (i > n) break;
      s = float(i) * ds;
      gap = (1.0 - RL_Z(s)) - rlH(uv + per * s);
      if (gap <= 0.0) { hit = true; break; }
      ps = s; pg = gap;
    }
    if (hit && s > 0.0) {
      float a = ps, ga = pg, b = s, gb = gap;
      for (int i = 0; i < MXN(${T.refine}); i++) {
        float m = a + (b - a) * clamp(ga / max(ga - gb, 1e-5), 0.15, 0.85);
        float gm = (1.0 - RL_Z(m)) - rlH(uv + per * m);
        if (gm > 0.0) { a = m; ga = gm; } else { b = m; gb = gm; }
      }
      s = a + (b - a) * clamp(ga / max(ga - gb, 1e-5), 0.0, 1.0);
    }
    if (!hit && open) rlGone = true;
    rlHit = clamp(1.0 - RL_Z(s), 0.0, 1.0);
    rlUv = uv + per * s;
    return per * s;
  }
  if (rlCutK > 0.0) tEnd = rlExit(side / lim) / (rlDepth * max(rlCutK, 0.05));` : ''}
  vec2 full = rlMap(side) * (rlDepth / lim);
  int n = rlSteps(full);
  float dt = 1.0 / float(n);
  float t = 0.0, prevT = 0.0, prevGap = 1.0 - rlH(uv), gap = prevGap;
  if (prevGap > 0.002) {
    bool hit = false;
    for (int i = 1; i <= MXN(RL_MAX); i++) {
      if (i > n) break;
      t = ${o.cut ? 'min(float(i) * dt, tEnd)' : 'float(i) * dt'};
      gap = (1.0 - t) - rlH(uv + full * t);
      if (gap <= 0.0) { hit = true; break; }
      prevT = t; prevGap = gap;
      ${o.cut ? 'if (t >= tEnd) break;' : ''}
    }
    ${o.cut ? 'if (!hit && tEnd < 1.0) rlGone = true;' : ''}
    if (hit || ${o.cut ? 'tEnd >= 1.0' : 'true'}) {
      float a = prevT, ga = prevGap, b = t, gb = min(gap, 0.0);
      for (int i = 0; i < MXN(${T.refine}); i++) {
        float m = a + (b - a) * clamp(ga / max(ga - gb, 1e-5), 0.15, 0.85);
        float gm = (1.0 - m) - rlH(uv + full * m);
        if (gm > 0.0) { a = m; ga = gm; } else { b = m; gb = gm; }
      }
      t = a + (b - a) * clamp(ga / max(ga - gb, 1e-5), 0.0, 1.0);
    }
  }
  rlHit = 1.0 - t;
  rlUv = uv + full * t;
  return full * t;
}
${T.shadowSteps ? `
// Visibility of a light in direction L from the point the view ray hit.
float rlShadow(vec3 L){
  if (rlShK <= 0.01 || rlHit > 0.97) return 1.0;
  float nl = dot(L, rlNw);
  if (nl <= 0.02) return 1.0;
  vec2 full = rlMap(L - rlNw * nl) * (rlDepth / max(nl, ${f(1 / K.shadowMaxSlope)}));
  float room = 1.0 - rlHit, occ = 0.0, lod = rlLod + 0.5;
  for (int i = 1; i <= MXN(${T.shadowSteps}); i++) {
    float u = (float(i) - 0.5) / ${f(T.shadowSteps)};
    float rise = room * u * (0.5 + 0.5 * u) + 0.01;
    float over = rlNorm(rlRaw(rlUv + full * rise, lod)) - (rlHit + rise) - 0.015;
    occ = max(occ, over * ${f(K.shadowSoft)} / (0.6 + rise * 2.5));
  }
  return 1.0 - clamp(occ, 0.0, 1.0) * rlShK * smoothstep(0.02, 0.15, nl);
}` : ''}
`;
}

// ------------------------------------------------------------------ lighting seams
export function lightPars(T, K, o) {
  const sh = o.pom && T.shadowSteps > 0, n = sh ? T.lamps : 0;
  return /* glsl */`
${o.sss ? `float rlSSS = 0.0, rlLive = 1.0;
vec3 rlSunC = vec3(-1.0);
vec3 rlTint = vec3(1.0);
// Sunlight reaching the far side of a scattering surface. The stock lookup is offset toward
// the viewer there and would find the surface shadowing itself.
float rlThrough(vec3 L, vec3 N, float vis){
  #ifdef MX_SUNBAKED
  return 0.0;
  #else
  if (rlSSS <= 0.0) return 1.0;
  float fc = dot(N, L);
  if (fc > 0.2) return vis;
  #ifdef MX_SHADOW
  if (receiveShadow && MX_SUN.w > 0.5) {
    float v = mxSunShadow(mxWorldPos + L * mix(0.25, 0.05, rlM[5].z), -N);
    return mix(v, vis, smoothstep(0.0, 0.2, fc));
  }
  #endif
  return 1.0;
  #endif
}` : ''}
${sh ? `float rlSun(vec3 L, vec3 col){ return (rlShK > 0.01 && col.r + col.g + col.b > 0.0) ? rlShadow(L) : 1.0; }` : 'float rlSun(vec3 L, vec3 col){ return 1.0; }'}
${o.sss ? '#define MX_XSUN(L) (rlSunC = rlSSS > 0.0 ? (mxSunVis > 0.05 ? directLight.color / mxSunVis : MX_SUNC.rgb) * rlThrough(L, gNw, mxSunVis) : vec3(0.0), rlSun(L, directLight.color))' : '#define MX_XSUN(L) rlSun(L, directLight.color)'}
${n ? `
ivec4 rlLi = ivec4(-1); vec4 rlLv = vec4(1.0);
float rlLampV(int i){ return i == rlLi.x ? rlLv.x : i == rlLi.y ? rlLv.y : i == rlLi.z ? rlLv.z : 1.0; }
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
}` : 'float rlLampV(int i){ return 1.0; }'}
${o.sss ? `
float rlLampS(int fl){
  rlSunC = vec3(-1.0);
  #ifdef MX_BAKED
  rlLive = (fl & 1) != 0 ? 0.0 : 1.0;
  #endif
  return 1.0;
}
#define MX_XLAMP(L, i) (rlLampV(i) * rlLampS(flags))
// Light carried around the terminator and through the body. N, V and L share one space.
vec3 rlScatter(vec3 N, vec3 V, vec3 L, vec3 alb){
  float nl = dot(N, L), thin = rlM[5].z;
  float w = mix(0.8, 0.4, thin);
  float lit = saturate((nl + w) / (1.0 + w));
  float wrap = max(lit - saturate(nl), 0.0);
  float back = saturate(0.1 - nl) * thin;
  vec3 H = normalize(L + N * 0.35);
  float fwd = pow(saturate(dot(V, -H)), 3.0) * saturate(0.5 - nl);
  float e = wrap * mix(${f(K.sssWrap)}, 0.5, thin) + back * ${f(K.sssThrough)} + fwd * ${f(K.sssForward)} * mix(0.35, 1.0, thin);
  return alb * rlTint * (e * rlSSS * rlLive * RECIPROCAL_PI);
}
#define MX_XAFTER(L) if (rlSSS > 0.0) reflectedLight.directDiffuse += (rlSunC.r >= 0.0 ? rlSunC : directLight.color) * rlScatter(normalize(mix(nonPerturbedNormal, geometryNormal, 0.5)), geometryViewDir, directLight.direction, material.diffuseColor);
` : `#define MX_XLAMP(L, i) rlLampV(i)
#define MX_XAFTER(L)`}
`;
}

// Prepares scattering for this pixel.
export const SSS_SETUP = alb => /* glsl */`
rlSSS = rlM[2].w * rlG[1].w * rlO.z;
if (rlSSS > 0.0) {
  // light that travelled inside comes out more saturated
  vec3 a = ${alb}; float m = max(max(a.r, a.g), max(a.b, 1e-3));
  rlTint = mix(vec3(1.0), a / m, 0.6);
  if (rlM[5].z < 0.5) rlTint *= vec3(1.0, 0.75, 0.62);
}`;
