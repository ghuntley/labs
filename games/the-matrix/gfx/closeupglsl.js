// GLSL for characters in close-up (closeup.js): what skin and hair leave in two extra targets,
// fine shadows and occlusion traced through the depth buffer, and light spreading under skin.
import { HEAD, DEPTH } from './postshaders.js';

export const MAX_HEADS = 3;

// ---- written by character materials during the main pass
// mxOutA: rgb light that may spread (diffuse / sqrt albedo), a view depth (negative on hair).
// mxOutB: rgb sqrt albedo, a = strength in sixteenths * 2 + share of that light that is direct.
export const OUT_PARS = /* glsl */`
layout(location = 1) out highp vec4 mxOutA;
layout(location = 2) out highp vec4 mxOutB;
float mxScatter = 1.0;   // how freely light spreads under this point of skin, 0..1
float mxCoverA = 1.0;    // coverage of this hair fragment, 0..1
float mxThin = 0.5;      // how thin the flesh is here, 0..1
vec3 mxThrough = vec3(0.0); // light that came through thin flesh, added to the diffuse
float mxMeasured = 0.0;  // 1 when the main light's way through was measured
`;
export const OUT_MAIN = /* glsl */`
#if defined(MX_GEO) && defined(MX_CLOSEUP)
{
  float mxZ = max(-geometryPosition.z, 1e-3);
  float mxDirL = mxLum(max(reflectedLight.directDiffuse, 0.0)), mxAllL = mxDirL + mxLum(max(reflectedLight.indirectDiffuse, 0.0));
  float mxAir = 1.0;
  #ifdef MX_FOG_ON
  if (MX_FOG0.x > 0.0) mxAir = 1.0 - mxFog(mxWorldPos).a;
  #endif
  #if MX_CLOSEUP == 1
  if (mxThrough.r > 0.0) {
    vec3 mxTh = mxThrough * mix(material.diffuseColor, vec3(mxLum(material.diffuseColor)) * vec3(1.5, 0.9, 0.7), 0.5);
    gl_FragColor.rgb += mxTh * mxAir; totalDiffuse += mxTh; mxDirL += mxLum(mxTh); mxAllL += mxLum(mxTh);
  }
  #endif
  float mxShare = mxAllL > 1e-6 ? clamp(mxDirL / mxAllL, 0.0, 1.0) : 0.0;
  #if MX_CLOSEUP == 1
  vec3 mxD = max(totalDiffuse, vec3(0.0)) * mxAir;
  #ifdef USE_SHEEN
  mxD *= sheenEnergyComp;
  #endif
  #ifdef USE_CLEARCOAT
  mxD *= 1.0 - material.clearcoat * Fcc;
  #endif
  mxD = min(mxD, max(gl_FragColor.rgb, vec3(0.0)));
  vec3 mxSq = sqrt(clamp(material.diffuseColor, vec3(0.01), vec3(1.0)));
  float mxK = floor(clamp(mxScatter, 0.0, 1.0) * 15.0 + 0.5);
  mxOutA = vec4(min(mxD / mxSq, vec3(400.0)), mxZ);
  mxOutB = vec4(mxSq, mxK * 2.0 + mxShare);
  #else
  mxOutA = vec4(clamp(mxCoverA, 0.0, 1.0), 0.0, 0.0, -mxZ);
  mxOutB = vec4(0.0, 0.0, 0.0, mxShare);
  #endif
}
#elif defined(MX_CLOSEUP)
mxOutA = vec4(0.0); mxOutB = vec4(0.0);
#endif
`;

const COMMON = HEAD + DEPTH + /* glsl */`
uniform highp sampler2D tA, tB;
uniform vec4 size; // w, h, 1/w, 1/h
ivec2 cl(ivec2 p){ return clamp(p, ivec2(0), ivec2(size.xy) - 1); }
float zf(ivec2 p){ return linZ(texelFetch(tDepth, cl(p), 0).r); }
vec2 uvOf(ivec2 p){ return (vec2(p) + 0.5) * size.zw; }
bool here(float a, float z){ return a != 0.0 && abs(abs(a) - z) < 0.004 * z + 0.0015; }
`;

// Fine shadows from the light that matters most on each head, and occlusion at the scale of
// lids, nostrils and folds. Out: r visibility of direct light, g visibility of ambient light.
export const FINE = COMMON + /* glsl */`
uniform vec4 hd[${MAX_HEADS}];  // centre of the head in view space, strength
uniform vec4 hl[${MAX_HEADS}];  // toward its light in view space, share of direct light that lamp gives
uniform vec4 fp;  // ray length (m), occlusion radius (m), frame, heads
uniform vec4 fp2; // shadow strength, occlusion strength, thickness (m)
vec2 toUv(vec3 p){ return p.xy / (-p.z * cam.zw) * 0.5 + 0.5; }
void main(){
  ivec2 ip = ivec2(gl_FragCoord.xy);
  gl_FragColor = vec4(1.0);
  float a = texelFetch(tA, ip, 0).a; if (a == 0.0) return;
  float z = zf(ip); if (!here(a, z)) return;
  vec2 uv = uvOf(ip); vec3 P = vpos(uv, z);
  int best = -1; float bd = 0.6;
  for (int i = 0; i < ${MAX_HEADS}; i++) {
    if (float(i) >= fp.w) break;
    float d = distance(P, hd[i].xyz); if (d < bd) { bd = d; best = i; }
  }
  if (best < 0) return;
  vec4 H = hd[0], Lk = hl[0];
  for (int i = 1; i < ${MAX_HEADS}; i++) if (i == best) { H = hd[i]; Lk = hl[i]; }
  float k = H.w * (1.0 - smoothstep(0.35, 0.6, bd));
  float px = 2.0 * cam.w * z * size.w; // metres per pixel
  ivec2 o1 = ivec2(1, 0), o2 = ivec2(0, 1);
  float zl = zf(ip - o1), zr = zf(ip + o1), zb = zf(ip - o2), zt = zf(ip + o2);
  vec3 ex = abs(zl - z) < abs(zr - z) ? P - vpos(uvOf(ip - o1), zl) : vpos(uvOf(ip + o1), zr) - P;
  vec3 ey = abs(zb - z) < abs(zt - z) ? P - vpos(uvOf(ip - o2), zb) : vpos(uvOf(ip + o2), zt) - P;
  vec3 N = cross(ex, ey); float nl2 = dot(N, N); N = nl2 > 1e-30 ? N * inversesqrt(nl2) : vec3(0.0, 0.0, 1.0);
  float j = ign(gl_FragCoord.xy + fp.z), j2 = ign(gl_FragCoord.yx + 17.0 + fp.z * 1.3);
  bool hair = a < 0.0;
  float vis = 1.0;
  if (Lk.w > 0.01 && fp2.x > 0.0) {
    float ndl = dot(N, Lk.xyz);
    float face = hair ? 1.0 : smoothstep(-0.15, 0.25, ndl);
    if (face > 0.0) {
      float len = fp.x, bias = max(px * 1.5, 0.0006), thick = fp2.z;
      vec3 O = P + N * (hair ? 0.0 : bias);
      float occ = 0.0;
      for (int i = 0; i < STEPS; i++) {
        float t = (float(i) + j) / float(STEPS); t = t * (0.4 + 0.6 * t);
        vec3 q = O + Lk.xyz * (bias * 2.0 + len * t);
        vec2 u = toUv(q);
        float dz = -q.z - zf(ivec2(u * size.xy));
        float th = thick * (0.5 + t);
        if (dz > bias && dz < th) occ = max(occ, smoothstep(bias, bias * 3.0, dz) * (1.0 - smoothstep(th * 0.6, th, dz)) * (1.0 - smoothstep(0.55, 1.0, t)));
      }
      vis = 1.0 - occ * face * Lk.w * fp2.x * k;
    }
  }
  float ao = 1.0;
  if (fp2.y > 0.0) {
    float R = fp.y, rpx = min(R / px, size.y * 0.06);
    if (rpx > 2.0) {
      float occ = 0.0; float ang = j2 * 6.2831853;
      vec2 d = vec2(cos(ang), sin(ang)); const mat2 turn = mat2(-0.7373688, 0.6754903, -0.6754903, -0.7373688);
      for (int i = 0; i < AOTAPS; i++) {
        float t = (float(i) + 0.5) / float(AOTAPS);
        ivec2 s = ip + ivec2(d * (1.5 + rpx * t * t)); d = turn * d;
        vec3 v = vpos(uvOf(s), zf(s)) - P; float l2 = dot(v, v);
        float c = dot(v, N) * inversesqrt(max(l2, 1e-10));
        occ += max(c - 0.1, 0.0) * clamp(1.0 - l2 / (R * R), 0.0, 1.0);
      }
      ao = clamp(1.0 - occ / float(AOTAPS) * 3.2 * fp2.y * k * (hair ? 0.6 : 1.0), 0.0, 1.0);
    }
  }
  gl_FragColor = vec4(vis, ao, 0.0, 1.0);
}`;

// Light under the skin, gathered over a disc after Burley's normalised diffusion. Samples are
// drawn for the widest channel and reweighted for the others.
// kern[i]: xy offset in units of the widest mean free path; kw[i]: rgb weight.
export const SCATTER = COMMON + /* glsl */`
uniform sampler2D tColor; uniform highp sampler2D tFine;
uniform vec4 kern[TAPS]; // xy offset (in units of d), zw unused
uniform vec4 kw[TAPS];
uniform vec4 sp;  // d of the widest channel (m), strength, frame, most pixels
uniform vec4 sp2; // fine shadows on, show, occlusion on direct light, exposure
uniform vec4 sp3; // share of each channel that spreads, share of the finest relief kept
vec2 fineAt(ivec2 p){
  if (sp2.x < 0.5) return vec2(1.0);
  // a small cross softens the dither of the trace
  vec2 c = texelFetch(tFine, p, 0).rg, s = c * 2.0; float w = 2.0;
  float z = texelFetch(tA, p, 0).a;
  for (int i = 0; i < 4; i++) {
    ivec2 q = cl(p + ivec2(i == 0 ? 1 : i == 1 ? -1 : 0, i == 2 ? 1 : i == 3 ? -1 : 0));
    float b = texelFetch(tA, q, 0).a;
    if (abs(b - z) < 0.01 * abs(z)) { s += texelFetch(tFine, q, 0).rg; w += 1.0; }
  }
  return s / w;
}
vec3 shadeOf(vec2 f, float share){
  vec3 amb = max(vec3(f.g), ((f.g * (2.0404 * vec3(0.9, 0.5, 0.4) - 0.3324) + (-4.7951 * vec3(0.9, 0.5, 0.4) + 0.6417)) * f.g + (2.7552 * vec3(0.9, 0.5, 0.4) + 0.6903)) * f.g);
  return mix(amb, vec3(f.r) * mix(vec3(1.0), amb, sp2.z), share);
}
void main(){
  ivec2 ip = ivec2(gl_FragCoord.xy);
  vec4 C = texelFetch(tColor, ip, 0);
  C.rgb = safe(C.rgb);
  gl_FragColor = vec4(C.rgb, min(C.a, 1.0));
  vec4 A = texelFetch(tA, ip, 0);
  if (A.a == 0.0) return;
  float z = zf(ip);
  if (!here(A.a, z)) return;
  vec4 B = texelFetch(tB, ip, 0);
  float lvl = floor(B.a * 0.5), share = clamp(B.a - lvl * 2.0, 0.0, 1.0);
  vec2 F = fineAt(ip);
  if (A.a < 0.0 && sp2.y > 1.5) { gl_FragColor.rgb = vec3(F, 0.5) * 0.3 / sp2.w; return; }
  if (A.a < 0.0) { gl_FragColor.rgb = C.rgb * mix(F.g, F.r * mix(1.0, F.g, sp2.z), share); return; }
  vec3 L0 = A.rgb, L = L0 * shadeOf(F, share);
  float k = lvl / 15.0;
  float px = 2.0 * cam.w * z * size.w;
  float dpx = sp.x * mix(0.45, 1.0, k) / px;
  dpx = min(dpx, sp.w);
  vec3 outL = L;
  float amt = sp.y * smoothstep(0.0, 0.35, k) * smoothstep(0.25, 0.8, dpx);
  if (amt > 0.0) {
    float ang = ign(gl_FragCoord.xy + sp.z) * 6.2831853; float cs = cos(ang), sn = sin(ang);
    mat2 rot = mat2(cs, sn, -sn, cs);
    vec3 sum = vec3(0.0), wsum = vec3(0.0);
    float reach = dpx * px * 6.0;
    for (int i = 0; i < TAPS; i++) {
      ivec2 q = cl(ip + ivec2(floor(rot * kern[i].xy * dpx + 0.5)));
      vec4 S = texelFetch(tA, q, 0);
      vec3 w = kw[i].rgb;
      if (S.a <= 0.0) { sum += L * w; wsum += w; continue; }
      vec4 T = texelFetch(tB, q, 0);
      float l2 = floor(T.a * 0.5);
      // light does not jump across a gap in depth, nor out of brows and beards
      float keep = (1.0 - smoothstep(reach * 0.5, reach * 1.5, abs(S.a - z))) * smoothstep(0.0, 4.0, l2);
      vec3 s = S.rgb;
      if (sp2.x > 0.5) s *= shadeOf(texelFetch(tFine, q, 0).rg, clamp(T.a - l2 * 2.0, 0.0, 1.0));
      sum += mix(L, s, keep) * w; wsum += w;
    }
    vec3 share3 = sp3.rgb * min(amt, 1.0);
    outL = mix(L, sum / max(wsum, vec3(1e-5)), share3);
    // Pores and fine creases stay readable. Only small swings around the close surroundings
    // count, so the edge of a shadow gains no outline.
    if (sp3.w > 0.0) {
      float rr = clamp(dpx * 0.6, 1.0, 3.0);
      vec3 m = L; float mw = 1.0;
      for (int i = 0; i < 6; i++) {
        float t = float(i) * 1.0472 + ang;
        ivec2 q = cl(ip + ivec2(floor(vec2(cos(t), sin(t)) * rr + 0.5)));
        vec4 S = texelFetch(tA, q, 0);
        if (S.a <= 0.0 || abs(S.a - z) > reach) continue;
        vec3 s = S.rgb;
        if (sp2.x > 0.5) { float b = texelFetch(tB, q, 0).a; s *= shadeOf(texelFetch(tFine, q, 0).rg, clamp(b - floor(b * 0.5) * 2.0, 0.0, 1.0)); }
        m += s; mw += 1.0;
      }
      m /= mw;
      vec3 rel = (L - m) / max(m, vec3(1e-5));
      float big = max(abs(rel.r), max(abs(rel.g), abs(rel.b)));
      outL += (L - m) * share3 * sp3.w * (1.0 - smoothstep(0.12, 0.35, big));
      outL = max(outL, vec3(0.0));
    }
  }
  vec3 c = max(C.rgb + (outL - L0) * B.rgb, vec3(0.0));
  // highlights go with the direct light that made them
  if (sp2.x > 0.5) { vec3 rest = max(C.rgb - L0 * B.rgb, vec3(0.0)); c = max(c - rest * (1.0 - F.r) * 0.8, vec3(0.0)); }
  if (sp2.y > 0.5) c = (sp2.y > 1.5 ? vec3(F, 0.5) : vec3(k, share, 0.0)) * 0.3 / sp2.w;
  gl_FragColor.rgb = c;
}`;
