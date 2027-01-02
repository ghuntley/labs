// Shading of fitted heads and their hair. shade.js splices these pieces into its material.

export const VPARS = `
#if defined(PP_FACE)
varying vec3 vPpView; varying vec3 vPpGaze; attribute vec4 ppX; varying float vPpJoin; varying float vPpCurve;
uniform vec4 ppGaze;
#ifdef PP_SOFTSH
varying vec3 vPpShK;
#endif
#elif defined(PP_STRAND)
attribute vec4 ppX; varying vec4 vPpX;
#endif
`;

// After skinning: the view direction in the rest frame of whatever this vertex rides, for refracting the iris.
export const VSKIN = `
#ifdef PP_FACE
vPpJoin = ppX.x; vPpCurve = ppX.y;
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
varying vec3 vPpView; varying vec3 vPpGaze; varying float vPpJoin; varying float vPpCurve;
uniform sampler2D ppCav, ppWrinkle, ppPores; uniform vec4 ppLid, ppGaze, ppFold, ppFold2, ppWear; uniform float ppAim, ppIrisR;
float ppCavity = 1.0; float ppCurve = 0.5; float ppIris = 0.0; float ppTear = 0.0; vec3 ppIrisN = vec3(0.0, 0.0, 1.0); vec3 ppEyeAt = vec3(0.0); vec3 ppEyeV = vec3(0.0, 0.0, 1.0); float ppGlint = 1.0; vec3 ppKey = vec3(0.0); float ppSunVis = 1.0; float ppSunOn = 0.0;
// Pre-integrated scattering: light that entered the skin leaves a little way past the terminator, red furthest.
vec3 ppScatter(float nl, float ns, float curv) {
  vec3 w = mix(vec3(0.16, 0.08, 0.06), vec3(0.34, 0.17, 0.12), curv);
  vec3 x = vec3(mix(nl, ns, 0.8), mix(nl, ns, 0.5), mix(nl, ns, 0.3));
  vec3 s = saturate((x + w) / (1.0 + w));
  s = s * s * (3.0 - 2.0 * s) * 0.5 + s * 0.5;
  s *= (1.0 + w * 0.3) / (1.0 + w * 0.6);
  // near the join, match the body's skin
  vec3 wb = vec3(0.5, 0.2, 0.12), b = saturate((vec3(mix(nl, ns, 0.8), mix(nl, ns, 0.4), nl) + wb) / (1.0 + wb));
  b = (b * b * (3.0 - 2.0 * b) * 0.5 + b * 0.5) / (1.0 + wb * 0.35);
  return mix(s, b, vPpJoin);
}
#endif
#ifdef PP_STRAND
#ifndef PP_FIBRE
varying vec4 vPpX; float ppId = 0.5; float ppDepth = 1.0; float ppAlong = 0.5; float ppCover = 1.0;
#endif
#endif
`;

export const DIRECT = `
  #if defined(PP_STRAND)
    // Marschner-like response: a white highlight shifted toward the root, a coloured one toward the tip,
    // and light passing through thin edges.
    vec3 alb = M.diffuseContribution;
    float w = saturate((nl + 0.5) / 1.5);
    float occ = mix(0.55, 1.0, ppDepth);
    vec3 T = ppTan;
    float tl = dot(T, L.direction);
    float kl = sqrt(max(0.0, 1.0 - tl * tl));
    // strong sun is held back so that dark hair does not wash out
    vec3 soft = irr / (1.0 + dot(irr, vec3(0.333)) * 0.12);
    out_.directDiffuse += soft * mix(w * w, kl * w, 0.3) * occ * alb * RECIPROCAL_PI * 1.25;
    vec3 H = normalize(L.direction + V);
    float sh = (ppId - 0.5) * 0.22;
    vec3 T1 = normalize(T + N * (0.1 + sh)), T2 = normalize(T - N * (0.16 - sh));
    float a1 = dot(T1, H), a2 = dot(T2, H);
    float s1 = exp(-a1 * a1 * 110.0), s2 = exp(-a2 * a2 * 28.0);
    float vis = smoothstep(-0.2, 0.45, nl) * occ * occ;
    float glint = 0.4 + 1.2 * ppId;
    out_.directSpecular += soft * vis * glint * (s1 * 0.014 * vec3(1.0, 0.95, 0.9) + s2 * 0.14 * (alb + 0.005)) * ppSpecK;
    float back = pow(saturate(dot(V, -L.direction)), 3.0);
    out_.directDiffuse += irr * back * (alb * 0.35 + 0.002) * mix(0.3, 1.0, ppAlong) * ppDepth * ppSpecK;
  #elif defined(PP_FACE)
    float sv = 1.0;
    if (ppSunOn > 0.5) { sv = ppSunVis; ppSunOn = 0.25; }
    if (ppSSS > 0.0) {
      vec3 alb = M.diffuseContribution;
      float ns = dot(ppSoftN, L.direction);
      vec3 sc = ppScatter(nl, ns, ppCurve);
      // red light creeps furthest into a shadow's edge
      sc *= pow(vec3(sv), vec3(0.75, 1.05, 1.15));
      irr *= sv;
      // creases hold back some direct light too
      out_.directDiffuse += L.color * ppDirect * sc * mix(vec3(1.0), pow(vec3(ppCavity), vec3(0.5, 0.8, 0.9)), 0.6) * alb * RECIPROCAL_PI;
      if (ppTrans > 0.0) {
        // a little warmth through the thin rim of an ear held against the light; never brighter than lit skin
        float tr = pow(saturate(dot(V, -normalize(L.direction + ppSoftN * 0.3))), 4.0) * saturate(0.6 - ns);
        vec3 li = irr / (1.0 + dot(irr, vec3(0.333)) * 0.5);
        out_.directDiffuse += li * tr * ppTrans * vec3(1.0, 0.42, 0.3) * alb * RECIPROCAL_PI;
      }
      float sp = d * ppCavity * ppCavity;
      #if PP_Q >= 2
      PhysicalMaterial M2 = M; M2.roughness = max(0.12, M.roughness * 0.68);
      PhysicalMaterial M1 = M; M1.roughness = min(1.0, M.roughness * 1.12);
      out_.directSpecular += irr * sp * (BRDF_GGX(L.direction, V, N, M1) * 0.82 + BRDF_GGX(L.direction, V, N, M2) * 0.18);
      #else
      out_.directSpecular += irr * sp * BRDF_GGX(L.direction, V, N, M);
      #endif
    } else if (ppTear > 0.0) {
      irr *= sv;
      out_.directDiffuse += irr * saturate((nl + 0.3) / 1.3) * M.diffuseContribution * RECIPROCAL_PI;
      out_.directSpecular += irr * min(BRDF_GGX(L.direction, V, N, M), vec3(8.0)) * saturate(nl + 0.3) * ppTear;
    } else if (ppWet > 0.0) {
      irr *= sv;
      // the iris is a bowl: light focused by the cornea gathers on the side away from the source
      float il = mix(saturate((nl + 0.3) / 1.3), saturate(dot(ppIrisN, L.direction) * 0.9 + 0.4) * 1.15, ppIris);
      out_.directDiffuse += irr * il * M.diffuseContribution * RECIPROCAL_PI;
      ppKey += L.direction * dot(irr, vec3(0.333));
      out_.directSpecular += irr * min(BRDF_GGX(L.direction, V, N, M), vec3(8.0)) * d * mix(0.5, 1.0, ppIris);
    } else {
      irr *= sv;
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
  ppCavity = ppC.r; ppTrans = ppC.g * 0.4;
  ppAO *= mix(1.0, ppC.r, 0.85);
  #if PP_Q >= 2
  // how tightly the surface curves decides how far light spreads
  ppCurve = saturate(vPpCurve * 0.8 + 0.15 + ppC.g * 0.4);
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
  // two scales, turned against each other, keep the tile from repeating
  vec3 pr = texture2D(ppPores, ppUV * vec2(26.0, 21.0)).rgb;
  vec3 pr2 = texture2D(ppPores, mat2(0.8, 0.6, -0.6, 0.8) * ppUV * 15.0).rgb;
  float dk = ppC.b * ppNear * (1.0 - vPpJoin) * (0.65 + 0.7 * ppBroad);
  ppMapN += ((pr.xy * 2.0 - 1.0) * 0.36 + (pr2.xy * 2.0 - 1.0) * 0.2) * vec2(1.0, -1.0) * dk;
  float pit = saturate(0.6 - min(pr.z, pr2.z + 0.08));
  ppRough += pit * 0.3 * dk;
  ppCavity *= 1.0 - pit * 0.3 * dk;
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
  vec3 e = (vPpRest - c) / ppEye.w;          // in eyeball radii
  e.y -= ppAim * e.z;
  float r = length(e.xy), ir = r / ppIrisR;
  ppIris = (1.0 - smoothstep(0.93, 1.08, ir)) * step(0.0, e.z);
  ppEyeAt = e;
  ppEyeV = normalize(vPpView); ppEyeV.y -= ppAim * ppEyeV.z;
  #if PP_Q >= 1
  if (ppIris > 0.0) {
    // through the cornea (index 1.376) onto the iris, a shallow dish about 3 mm behind its apex
    vec3 cn = normalize(e - vec3(0.0, 0.0, 0.45));
    vec3 rd = refract(-ppEyeV, cn, 0.727);
    float plane = 0.88 - 0.03 * (1.0 - saturate(ir));
    float hit = max(e.z - plane, 0.0) / max(-rd.z, 0.35);
    vec2 at = e.xy + rd.xy * hit;
    // keep what is seen inside the limbus
    float ar = length(at), lim = ppIrisR * 1.02; if (ar > lim) at *= lim / ar;
    at = mix(e.xy, at, 1.0 - smoothstep(0.7, 1.05, ir));
    // the eye's tile spans 2.26 radii over 0.168 of the texture
    vec2 k = vec2(sign(vPpRest.x), -1.0) * (0.168 / 2.26);
    diffuseColor.rgb = mix(diffuseColor.rgb, texture2D(map, ppUV + (at - e.xy) * k).rgb, ppIris);
  }
  #endif
  // shade from the lids and the corners
  vec3 g = vPpGaze; g.x *= sign(vPpRest.x);
  float top = mix(ppLid.x, ppLid.y + 0.1, ppGaze.z) + ppGaze.w, bot = ppLid.y;
  float u = (g.x - (ppLid.z + ppLid.w) * 0.5) / ((ppLid.w - ppLid.z) * 0.5);
  float arch = sqrt(max(0.0, 1.0 - u * u));
  float mid = (top + bot) * 0.5 - 0.1;
  float hi = mid + (top - mid) * arch, lo = mid + (bot - mid) * arch;
  float under = smoothstep(-0.03, 0.3, hi - g.y);
  float occ = mix(0.22, 1.0, under) * mix(0.55, 1.0, smoothstep(-0.03, 0.14, g.y - lo)) * mix(1.0, 0.4, smoothstep(0.45, 1.05, abs(u)));
  ppAO = occ; ppDirect = mix(0.25, 0.85, occ);
  ppGlint = smoothstep(0.0, 0.1, hi - g.y) * smoothstep(-0.02, 0.06, g.y - lo) * (1.0 - ppGaze.z);
  ppRough = mix(0.16, 0.05, ppIris); ppSpecK = mix(0.6, 1.0, ppIris); ppWet = 1.0; ppMapN = vec2(0.0);
  diffuseColor.rgb *= mix(vec3(1.0), vec3(1.0, 0.78, 0.75), saturate(ppMark.z + ppWear.x * 0.5) * (1.0 - ppIris) * 0.7);
} else if (ppKind == 14.0) {
  // moisture along the lower lid: mostly reflection, broken up along its length
  float br = 0.5 + 0.5 * sin(vPpRest.x * 1400.0 + sin(vPpRest.x * 530.0) * 2.0);
  ppTear = max(0.01, br * (1.0 - ppGaze.z) * (1.0 - abs(vPpM.w * 2.0 - 0.8) * 0.6));
  diffuseColor.rgb = mix(vec3(0.36, 0.17, 0.15), vec3(0.3, 0.25, 0.23), vPpM.w);
  ppRough = 0.06; ppSpecK = 1.5 * ppTear; ppAO = 0.7; ppDirect = 0.8; ppMapN = vec2(0.0);
} else if (ppKind == 5.0 || ppKind == 12.0) {
  // the mouth is lit by what gets past the lips
  float open = 0.7 + 0.3 * ppFold.w;
  ppAO *= open; ppDirect = ppAO * 0.85; ppSpecK = 0.5 * ppAO;
  ppRough = ppKind == 12.0 ? 0.3 : 0.35; ppMapN = vec2(0.0);
  if (ppKind == 12.0) { ppFuzz = 0.4; }
  totalEmissiveRadiance += diffuseColor.rgb * 0.04 * ppAO;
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
  // bowl normal of the iris and the tighter curve of the cornea, in view space
  #ifdef USE_NORMALMAP
  vec2 o = ppEyeAt.xy / ppIrisR; o.x *= sign(vPpRest.x);
  ppIrisN = normalize(tbn * vec3(-o.x * 0.8, o.y * 0.8, 1.0));
  vec3 cn = normalize(vec3(o * ppIrisR, max(ppEyeAt.z - 0.45, 0.1)));
  normal = normalize(mix(normal, normalize(tbn * cn), ppIris));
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
  ppAO = mix(0.6, 1.0, ppDepth) * vPpM.y;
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

// After lighting: what wet eyes mirror.
export const AFTER = `
#ifdef PP_FACE
if (ppWet > 0.0 || ppTear > 0.0) {
  vec3 r = reflect(-geometryViewDir, geometryNormal);
  vec3 alb = max(material.diffuseContribution, vec3(0.05));
  vec3 amb = reflectedLight.indirectDiffuse / alb / max(ppAO, 0.3), sun = reflectedLight.directDiffuse / alb;
  float lum = max(dot(amb + sun * 0.25, vec3(0.333)), 0.02);
  float fr = 0.025 + 0.975 * pow(1.0 - saturate(dot(geometryNormal, geometryViewDir)), 5.0);
  float sky = smoothstep(-0.2, 0.5, r.y);
  vec3 tint = mix(vec3(1.0), normalize(amb + sun * 0.25 + 0.02) * 1.73, 0.6);
  if (ppWet > 0.0) {
    // A soft window of light up and to one side of the viewer. Its image on the cornea slides with the view
    // but is held inside the opening, so that eyes stay alive from any angle.
    vec2 slide = clamp(ppEyeV.xy * 0.6, -0.25, 0.25);
    vec2 side = vec2(ppKey.x < -0.05 ? -0.3 : 0.3, 0.2);
    vec2 q = ppEyeAt.xy / ppIrisR - slide - side;
    float px = max(fwidth(q.x), 0.02);
    float win = 1.0 - smoothstep(0.08 - px * 0.5, 0.15 + px, length(q * vec2(1.0, 1.2)));
    float fill = 1.0 - smoothstep(0.05, 0.16 + px, length(q + side * 2.2));
    float on = ppIris * ppGlint;
    reflectedLight.indirectSpecular += tint * lum * ((win * 2.6 + fill * 0.4) * on + sky * fr * 1.2 * ppAO * mix(0.4, 1.0, ppIris));
  } else reflectedLight.indirectSpecular += tint * lum * (0.5 + sky * 0.6) * ppTear;
}
#endif
`;

// Skin looks up the sun's shadow a little off the surface, further where light grazes it, and learns how
// many metres one unit of the shadow map spans.
export const VSHADOW = `
#if defined(PP_FACE) && defined(USE_SHADOWMAP) && NUM_DIR_LIGHT_SHADOWS > 0
#pragma unroll_loop_start
for ( int i = 0; i < NUM_DIR_LIGHT_SHADOWS; i ++ ) {
  vDirectionalShadowCoord[ i ] = directionalShadowMatrix[ i ] * (worldPosition + vec4(shadowWorldNormal * (directionalLightShadows[ i ].shadowNormalBias * 2.0 + 0.005), 0.0));
}
#pragma unroll_loop_end
#ifdef PP_SOFTSH
{
  mat4 m = directionalShadowMatrix[0];
  vPpShK = vec3(length(vec3(m[0][0], m[1][0], m[2][0])), length(vec3(m[0][2], m[1][2], m[2][2])), 0.0);
  #if NUM_DIR_LIGHT_SHADOWS > 1
  mat4 m1 = directionalShadowMatrix[1]; vPpShK.z = length(vec3(m1[0][0], m1[1][0], m1[2][0]));
  #endif
}
#endif
#endif
`;

// Light spreads under the skin, so shadows on a face have soft, warm edges. The shared lighting asks for
// the sun's shadow through HG_SH; here that records a wide lookup and leaves the light whole, and
// ppDirectLight applies it.
export const SHADOW = `
#if defined(PP_SOFTSH) && defined(HG_SH) && defined(USE_SHADOWMAP) && NUM_DIR_LIGHT_SHADOWS > 0
varying vec3 vPpShK;
float ppTaps(sampler2D map, DirectionalLightShadow S, vec4 sc, float k, float kz, float wide) {
  sc.xyz /= sc.w; sc.z += S.shadowBias;
  if (sc.x < 0.0 || sc.x > 1.0 || sc.y < 0.0 || sc.y > 1.0 || sc.z > 1.0) return 1.0;
  float tx = 1.0 / S.shadowMapSize.x;
  float r = clamp(wide * k, tx * max(S.shadowRadius, 1.5), tx * 14.0);
  float a = fract(52.9829189 * fract(dot(gl_FragCoord.xy, vec2(0.06711056, 0.00583715)))) * 6.2832, s = 0.0;
  for (int i = 0; i < PP_TAPS; i++) {
    float f = float(i) + 0.5, t = a + f * 2.39996, q = sqrt(f / float(PP_TAPS));
    // outer taps forgive the slope of the surface itself
    float z = sc.z - q * r / k * kz * 0.6;
    s += step(z, textureLod(map, sc.xy + vec2(cos(t), sin(t)) * q * r, 0.0).r);
  }
  return s / float(PP_TAPS);
}
float ppSunShadow() {
  float ns = dot(ppSoftN, directionalLights[0].direction);
  float wide = mix(0.014, 0.007, smoothstep(0.0, 0.6, ns));
  DirectionalLightShadow s0 = directionalLightShadows[0];
  vec2 e = abs(vDirectionalShadowCoord[0].xy - 0.5) * 2.0; float edge = max(e.x, e.y);
  #if NUM_DIR_LIGHT_SHADOWS > 1
  float a;
  if (edge < 0.85) a = ppTaps(directionalShadowMap[0], s0, vDirectionalShadowCoord[0], vPpShK.x, vPpShK.y, wide);
  else {
    vec2 e1 = abs(vDirectionalShadowCoord[1].xy - 0.5) * 2.0;
    a = mix(ppTaps(directionalShadowMap[1], directionalLightShadows[1], vDirectionalShadowCoord[1], vPpShK.z, vPpShK.y, wide), 1.0, smoothstep(0.8, 1.0, max(e1.x, e1.y)));
  }
  #else
  float a = mix(ppTaps(directionalShadowMap[0], s0, vDirectionalShadowCoord[0], vPpShK.x, vPpShK.y, wide), 1.0, smoothstep(0.8, 1.0, edge));
  #endif
  ppSunVis = mix(1.0, a, s0.shadowIntensity); ppSunOn = 1.0;
  return 1.0;
}
#undef HG_SH
#define HG_SH(M, S, C) (ppSunOn > 0.0 ? 1.0 : ppSunShadow())
#endif
`;
