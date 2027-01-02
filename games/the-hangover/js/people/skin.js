// Shading of fitted heads and their hair. shade.js splices these pieces into its material.

export const VPARS = `
#if defined(PP_FACE)
varying vec3 vPpView; varying vec3 vPpGaze; attribute vec4 ppX; varying float vPpJoin;
uniform vec4 ppGaze;
#elif defined(PP_STRAND)
attribute vec4 ppX; varying vec4 vPpX;
#endif
`;

// After skinning: the view direction in the rest frame of whatever this vertex rides, for refracting the iris.
export const VSKIN = `
#ifdef PP_FACE
vPpJoin = ppX.x;
#endif
#if defined(PP_FACE) && defined(USE_SKINNING)
{
  mat3 sm = mat3(modelMatrix) * mat3(skinMatrix);
  vec3 wp = (modelMatrix * vec4(transformed, 1.0)).xyz;
  vPpView = normalize((cameraPosition - wp) * sm);
  // where this point of the eyeball lies as seen from the head, so that lid shade stays put when the eye turns
  vec3 e = vPpRest - vec3(sign(vPpRest.x) * ppEye.x, ppEye.yz);
  float cy = cos(ppGaze.x), sy = sin(ppGaze.x), cp = cos(ppGaze.y), sp = sin(ppGaze.y);
  e = vec3(e.x, e.y * cp + e.z * sp, e.z * cp - e.y * sp);
  vPpGaze = vec3(e.x * cy + e.z * sy, e.y, e.z * cy - e.x * sy) / ppEye.w;
}
#endif
#ifdef PP_STRAND
vPpX = ppX;
#endif
`;

export const VMOVE = `
#ifdef PP_FACE
// a missing tooth folds away
if (ppMark2.y > 0.5 && mod(vPpK, 16.0) == 12.0 && ppM.w > 0.5) transformed = vec3(0.0);
#endif
`;

export const FPARS = `
#ifdef PP_FACE
varying vec3 vPpView; varying vec3 vPpGaze; varying float vPpJoin;
uniform sampler2D ppCav, ppWrinkle, ppPores; uniform vec4 ppLid, ppGaze, ppFold, ppFold2, ppWear; uniform float ppAim;
float ppCavity = 1.0; float ppCurve = 0.5; float ppIris = 0.0; vec3 ppIrisN = vec3(0.0, 0.0, 1.0);
// Pre-integrated scattering: light that entered the skin leaves a little way past the terminator, red furthest.
vec3 ppScatter(float nl, float ns, float curv) {
  vec3 w = mix(vec3(0.22, 0.08, 0.05), vec3(0.62, 0.26, 0.16), curv);
  vec3 x = vec3(mix(nl, ns, 0.85), mix(nl, ns, 0.5), mix(nl, ns, 0.25));
  vec3 s = saturate((x + w) / (1.0 + w));
  s = s * s * (3.0 - 2.0 * s) * 0.35 + s * 0.65;
  s *= (1.0 + w * 0.25) / (1.0 + w * 0.6);
  // near the join, match the body's skin
  vec3 wb = vec3(0.5, 0.2, 0.12), b = saturate((vec3(mix(nl, ns, 0.8), mix(nl, ns, 0.4), nl) + wb) / (1.0 + wb));
  b = (b * b * (3.0 - 2.0 * b) * 0.5 + b * 0.5) / (1.0 + wb * 0.35);
  return mix(s, b, vPpJoin);
}
#endif
#ifdef PP_STRAND
varying vec4 vPpX; float ppId = 0.5; float ppDepth = 1.0; float ppAlong = 0.5; float ppCover = 1.0;
#endif
`;

export const DIRECT = `
  #if defined(PP_STRAND)
    // Marschner-like response: a white highlight shifted toward the root, a coloured one toward the tip,
    // and light passing through thin edges.
    vec3 alb = M.diffuseContribution;
    float w = saturate((nl + 0.5) / 1.5);
    float occ = mix(0.5, 1.0, ppDepth);
    vec3 T = ppTan;
    float tl = dot(T, L.direction);
    float kl = sqrt(max(0.0, 1.0 - tl * tl));
    out_.directDiffuse += irr * mix(w * w, kl * w, 0.3) * occ * alb * RECIPROCAL_PI * 1.1;
    vec3 H = normalize(L.direction + V);
    float sh = (ppId - 0.5) * 0.22;
    vec3 T1 = normalize(T + N * (0.1 + sh)), T2 = normalize(T - N * (0.16 - sh));
    float a1 = dot(T1, H), a2 = dot(T2, H);
    float s1 = exp(-a1 * a1 * 110.0), s2 = exp(-a2 * a2 * 28.0);
    float vis = smoothstep(-0.2, 0.45, nl) * occ * occ;
    float glint = 0.4 + 1.2 * ppId;
    out_.directSpecular += irr * vis * glint * (s1 * 0.016 * vec3(1.0, 0.95, 0.9) + s2 * 0.16 * (alb + 0.006)) * ppSpecK;
    float back = pow(saturate(dot(V, -L.direction)), 3.0);
    out_.directDiffuse += irr * back * (alb * 0.35 + 0.002) * mix(0.3, 1.0, ppAlong) * ppDepth * ppSpecK;
  #elif defined(PP_FACE)
    if (ppSSS > 0.0) {
      vec3 alb = M.diffuseContribution;
      float ns = dot(ppSoftN, L.direction);
      vec3 sc = ppScatter(nl, ns, ppCurve);
      // creases hold back some direct light too
      out_.directDiffuse += irr * sc * mix(vec3(1.0), pow(vec3(ppCavity), vec3(0.5, 0.8, 0.9)), 0.6) * alb * RECIPROCAL_PI;
      if (ppTrans > 0.0) {
        float tr = pow(saturate(dot(V, -normalize(L.direction + ppSoftN * 0.35))), 3.0) + saturate(-ns) * 0.12;
        out_.directDiffuse += irr * tr * ppTrans * vec3(1.0, 0.28, 0.12) * alb * RECIPROCAL_PI;
      }
      float sp = d * ppCavity * ppCavity;
      #if PP_Q >= 2
      PhysicalMaterial M2 = M; M2.roughness = max(0.12, M.roughness * 0.68);
      PhysicalMaterial M1 = M; M1.roughness = min(1.0, M.roughness * 1.12);
      out_.directSpecular += irr * sp * (BRDF_GGX(L.direction, V, N, M1) * 0.82 + BRDF_GGX(L.direction, V, N, M2) * 0.18);
      #else
      out_.directSpecular += irr * sp * BRDF_GGX(L.direction, V, N, M);
      #endif
    } else if (ppWet > 0.0) {
      // the iris is a bowl: light gathers on the side away from the source
      float il = mix(saturate((nl + 0.3) / 1.3), saturate(dot(ppIrisN, L.direction) * 0.8 + 0.35), ppIris);
      out_.directDiffuse += irr * il * M.diffuseContribution * RECIPROCAL_PI;
      out_.directSpecular += irr * min(BRDF_GGX(L.direction, V, N, M), vec3(6.0)) * d;
    } else {
      float wrap = ppFuzz * 0.3;
      out_.directDiffuse += irr * saturate((nl + wrap) / (1.0 + wrap)) * M.diffuseContribution * RECIPROCAL_PI;
      out_.directSpecular += irr * d * BRDF_GGX(L.direction, V, N, M);
    }
  #endif
`;

export const SURFACE = `
float ppNear = 1.0 - smoothstep(1.0, 3.5, ppDist);
vec3 ppC = vec3(0.9, 0.15 * vPpM.z, 0.5);
float ppSide = smoothstep(-0.012, 0.012, vPpRest.x);
float ppWr = 0.0;
#if PP_Q >= 2
ppC = texture2D(ppCav, ppUV).rgb;
#endif
float ppBroad = 0.5;
#if PP_Q >= 1
ppBroad = texture2D(ppDetail, (vPpRest.xy + vPpRest.z * vec2(0.7, 0.4)) * 9.0).a;
#endif
if (ppKind == 1.0) {
  diffuseColor.rgb *= ppSkin;
  ppSSS = 1.0; ppSpecK = 0.72;
  ppCavity = ppC.r; ppTrans = ppC.g * 0.5;
  ppAO *= mix(1.0, ppC.r, 0.85);
  #if PP_Q >= 2
  // how tightly the surface curves decides how far light spreads
  ppCurve = saturate(length(fwidth(vPpN)) / max(length(fwidth(vPpRest)), 1e-5) / 90.0) * 0.6 + 0.25 + ppC.g * 0.4;
  ppCurve = saturate(ppCurve);
  // folds raised by the expression
  vec3 fold = mix(ppFold2.xyz, ppFold.xyz, ppSide);
  vec3 wr = texture2D(ppWrinkle, ppUV).rgb;
  ppWr = dot(wr, fold);
  vec2 tx = vec2(1.5 / 1024.0, 0.0);
  float wx = dot(texture2D(ppWrinkle, ppUV + tx).rgb, fold) - ppWr, wy = dot(texture2D(ppWrinkle, ppUV + tx.yx).rgb, fold) - ppWr;
  ppMapN += vec2(wx, -wy) * 1.5;
  diffuseColor.rgb *= 1.0 - ppWr * vec3(0.07, 0.11, 0.11);
  ppCavity *= 1.0 - ppWr * 0.25;
  // pores
  vec3 pr = texture2D(ppPores, ppUV * vec2(22.0, 18.0)).rgb;
  float dk = ppC.b * ppNear * (1.0 - vPpJoin);
  ppMapN += (pr.xy * 2.0 - 1.0) * vec2(1.0, -1.0) * 0.55 * dk;
  ppRough += (0.6 - pr.z) * 0.25 * dk;
  ppCavity *= 1.0 - saturate(0.6 - pr.z) * 0.5 * dk;
  #else
  ppCurve = 0.5;
  #endif
  // wear a variant adds: tired eyes, flush, grime, extra stubble is baked
  float burnK = max(ppMark.z, ppWear.y);
  if (burnK > 0.0) {
    float b = saturate(burnK * vPpM.z * mix(0.7 + 0.6 * ppBroad, 1.0, vPpJoin));
    diffuseColor.rgb *= mix(vec3(1.0), mix(vec3(1.08, 0.52, 0.47), vec3(1.1, 0.55, 0.48), vPpJoin), b);
    ppRough -= 0.06 * b;
  }
  float br = ppMark.w * vPpM.w;
  if (br > 0.0) {
    float e = saturate(vPpM.w + (ppBroad - 0.5) * 0.5);
    vec3 bc = mix(vec3(0.85, 0.85, 0.6), mix(vec3(0.62, 0.42, 0.6), vec3(0.42, 0.3, 0.45), smoothstep(0.5, 0.9, e)), smoothstep(0.1, 0.5, e));
    diffuseColor.rgb *= mix(vec3(1.0), bc, saturate(br * 1.8));
    ppRough -= 0.08 * br;
  }
  if (ppMark.x > 0.0) {
    float wet = ppMark.x * saturate(0.4 + ppBroad + vPpM.z * 0.3);
    #if PP_Q >= 2
    float bead = smoothstep(0.3, 0.12, texture2D(ppDetail, ppUV * 6.0).b) * smoothstep(0.45, 0.7, texture2D(ppDetail, ppUV * 3.0).a);
    #else
    float bead = 0.0;
    #endif
    ppRough = mix(ppRough, 0.26, wet * 0.8); ppRough = mix(ppRough, 0.07, bead * ppMark.x);
    ppH += bead * 0.0005 * ppMark.x; ppSpecK = mix(ppSpecK, 1.4, wet);
    diffuseColor.rgb *= 1.0 - 0.1 * wet;
  }
  if (ppMark.y > 0.0) {
    float g = smoothstep(0.45, 0.85, ppBroad * 0.7 + (1.0 - ppC.r) * 0.8 + ppMark.y * 0.2) * min(1.0, ppMark.y * 1.2) * 0.55;
    diffuseColor.rgb = mix(diffuseColor.rgb, diffuseColor.rgb * vec3(0.55, 0.47, 0.4) + vec3(0.02, 0.015, 0.01), g);
    ppRough = mix(ppRough, 0.9, g);
  }
} else if (ppKind == 4.0) {
  vec3 c = vec3(sign(vPpRest.x) * ppEye.x, ppEye.yz);
  vec3 e = (vPpRest - c) / ppEye.w;          // in eyeball radii; the iris spans 0.4
  e.y -= ppAim * e.z;
  float r = length(e.xy);
  ppIris = (1.0 - smoothstep(0.36, 0.43, r)) * step(0.0, e.z);
  #if PP_Q >= 1
  if (ppIris > 0.0) {
    // look through the cornea onto the iris behind it
    vec3 rd = refract(-normalize(vPpView), normalize(vPpN), 0.72);
    float depth = 0.16 * ppEye.w * (1.0 - smoothstep(0.0, 0.42, r));
    vec2 off = rd.xy / max(-rd.z, 0.35) * depth;
    // the eye's tile spans 2.26 radii over 0.168 of the texture
    vec2 k = vec2(sign(vPpRest.x), -1.0) * (0.168 / (2.26 * ppEye.w));
    diffuseColor.rgb = mix(diffuseColor.rgb, texture2D(map, ppUV + off * k).rgb, ppIris);
  }
  #endif
  // shade from the lids and the corners
  vec3 g = vPpGaze; g.x *= sign(vPpRest.x);
  float top = mix(ppLid.x, ppLid.y + 0.1, ppGaze.z) + ppGaze.w, bot = ppLid.y;
  float u = (g.x - (ppLid.z + ppLid.w) * 0.5) / ((ppLid.w - ppLid.z) * 0.5);
  float arch = sqrt(max(0.0, 1.0 - u * u));
  float mid = (top + bot) * 0.5 - 0.1;
  float hi = mid + (top - mid) * arch, lo = mid + (bot - mid) * arch;
  float occ = mix(0.3, 1.0, smoothstep(-0.02, 0.22, hi - g.y)) * mix(0.6, 1.0, smoothstep(-0.02, 0.12, g.y - lo)) * mix(1.0, 0.45, smoothstep(0.55, 1.05, abs(u)));
  ppAO = occ; ppDirect = mix(0.35, 0.9, occ);
  ppRough = 0.07; ppSpecK = 0.9; ppWet = 1.0; ppMapN = vec2(0.0);
  diffuseColor.rgb *= mix(vec3(1.0), vec3(1.0, 0.78, 0.75), saturate(ppMark.z + ppWear.x * 0.5) * (1.0 - ppIris) * 0.7);
} else if (ppKind == 5.0 || ppKind == 12.0) {
  // the mouth is lit by what gets past the lips
  float open = 0.7 + 0.3 * ppFold.w;
  ppAO *= open; ppDirect = ppAO * 0.85; ppSpecK = 0.6 * ppAO;
  ppRough = ppKind == 12.0 ? 0.28 : 0.35; ppMapN = vec2(0.0);
  if (ppKind == 12.0) { ppFuzz = 0.6; }
  totalEmissiveRadiance += diffuseColor.rgb * 0.05 * ppAO;
} else if (ppKind == 6.0) { ppRough = 0.75; ppSpecK = 0.3; ppFuzz = 0.6; }
else if (ppKind == 3.0) { ppMetal = 1.0; ppRough = max(ppRough, 0.22); }
else if (ppKind == 8.0) { ppSpecK = 1.0; }
else { ppFuzz = 0.5; ppSpecK = 0.45; }
roughnessFactor = clamp(ppRough, 0.05, 1.0); metalnessFactor = ppMetal;
`;

export const NORMAL = `
ppSoftN = normal;
#ifdef USE_NORMALMAP
{ vec3 mn = vec3(ppMapN, sqrt(max(0.05, 1.0 - dot(ppMapN, ppMapN)))); normal = normalize(tbn * mn); }
#endif
#if PP_Q >= 2
{ vec3 bn = ppBump(-vViewPosition, normal, ppH); if (ppH != 0.0) normal = bn; }
#endif
if (ppWet > 0.0) {
  // bowl normal of the iris, in view space
  vec3 e = (vPpRest - vec3(sign(vPpRest.x) * ppEye.x, ppEye.yz)) / ppEye.w; e.y -= ppAim * e.z;
  #ifdef USE_NORMALMAP
  vec2 o = e.xy / 0.4; o.x *= sign(vPpRest.x);
  ppIrisN = normalize(tbn * vec3(-o.x * 0.7, o.y * 0.7, 1.0));
  #else
  ppIrisN = normal;
  #endif
}
`;

export const HAIR = `
{
  vec4 tx = sampledDiffuseColor;
  float g = tx.r * tx.r / 0.336;
  ppId = tx.b; ppAlong = vPpX.x; ppDepth = vPpX.y;
  bool beard = ppSlot > 1.5 && ppSlot < 2.5, brow = ppSlot > 3.5;
  vec3 tint = beard || brow ? ppBeard : ppSlot > 0.5 ? ppHair : vec3(0.01, 0.008, 0.007);
  // roots are darker; each lock and strand has its own shade
  float tone = g * mix(0.85, 1.06, smoothstep(0.0, 0.7, ppAlong)) * (0.88 + 0.24 * vPpX.z) * (0.92 + 0.16 * ppId);
  vec3 col = tint * tone;
  col = mix(col, col * vec3(1.12, 1.0, 0.88), smoothstep(0.5, 1.0, ppAlong) * 0.5);
  diffuseColor.rgb = ppSlot > 0.5 ? col : tint;
  ppSpecK = beard ? 0.4 : brow ? 0.2 : ppSlot > 0.5 ? 1.0 : 0.0;
  ppAO = mix(0.55, 1.0, ppDepth) * vPpM.y;
  vec2 ts = vec2(textureSize(map, 0)); vec2 dx = dFdx(vMapUv * ts), dy = dFdy(vMapUv * ts);
  float lod = max(0.0, 0.5 * log2(max(dot(dx, dx), dot(dy, dy))));
  float a = min(tx.g * (1.0 + min(lod, 4.0) * 0.2), 1.0) * (1.0 - vPpM.w);
  if (ppSlot > 0.5 && !brow) {
    vec3 fn = normalize(cross(dFdx(vViewPosition), dFdy(vViewPosition)));
    a *= mix(0.3, 1.0, smoothstep(0.03, 0.25, abs(dot(fn, ppV))));
  }
  #if defined(PP_SOFT)
  diffuseColor.a = saturate(a * 1.15); if (a < 0.03) discard;
  #elif defined(PP_TAA)
  ppCover = a; diffuseColor.a = 1.0;
  #elif defined(PP_A2C)
  diffuseColor.a = saturate((a - ppCut.x) / max(fwidth(a), 0.15) + 0.5); if (diffuseColor.a < 0.02) discard;
  #else
  if (a < ppCut.x) discard; diffuseColor.a = 1.0;
  #endif
  if (ppMark.x > 0.0) { diffuseColor.rgb *= 1.0 - 0.25 * ppMark.x; ppSpecK *= 1.0 + ppMark.x; }
  if (ppMark.y > 0.0) diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.2, 0.16, 0.11), ppMark.y * 0.3);
}
`;
