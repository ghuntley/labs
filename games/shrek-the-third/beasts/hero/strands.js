// Groomed strands on cards: brows, lashes and hair. Coverage comes from the shared strand atlas.
// Cards carry atlas uv, (across, along) in aDuv, the direction of growth in aTan, colour and gloss in aCol,
// and occlusion, a random value and opacity in aSurf.
import * as THREE from '../../vendor/three.module.min.js';

// How partial coverage is drawn. 0: cut out. 1: alpha to coverage under MSAA. 2: dithered per frame for temporal antialiasing.
// A renderer with TAA turns dithering on with `R.taa = true` (or R.q.taa) and may drive uDither.y with its frame index.
export const COVER = { uDither: { value: new THREE.Vector2(0, 0) } };
export function coverMode(R) {
  if (R?.taa || R?.q?.taa) return 2;
  return (R?.q?.msaa || 0) > 1 ? 1 : 0;
}
export function tickCover(R) {
  const u = COVER.uDither.value; u.x = coverMode(R);
  u.y = R?.taaFrame ?? ((u.y + 1) % 64);
}

export const STRAND_VERT_PARS = 'attribute vec4 aCol; varying vec4 vCol;\n';
export const STRAND_VERT = 'vCol = aCol;\n';

export const STRAND_PARS = /* glsl */`
#ifdef CAST_STRAND
uniform sampler2D uStrands; uniform vec2 uDither; uniform vec4 uHair;   // uHair: gloss, shift, softness, self-shadow
varying vec4 vCol;
float cShift, cGloss, cAlong, cDepth;
#ifdef CAST_FIBRE
varying vec2 vFibre;
#endif
float cLobe(vec3 T, vec3 H, float e) { float th = dot(T, H); return pow(max(0.0, 1.0 - th * th), e * 0.5) * smoothstep(-1.0, 0.0, th); }
#endif
`;

export const STRAND_SURF = /* glsl */`
#ifdef CAST_STRAND
{
  #ifdef CAST_FIBRE
  vec3 sa = vec3(1.0, 0.25 + 0.5 * vSurf.z, 0.45 + 0.45 * vFibre.y);
  float cov = saturate(vFibre.x * 1.3);
  if (uDither.x > 1.5) {
    vec2 fc = gl_FragCoord.xy + 5.588238 * mod(uDither.y + floor(vSurf.z * 16.0), 64.0);
    if (cov < fract(52.9829189 * fract(dot(fc, vec2(0.06711056, 0.00583715))))) discard;
  } else if (uDither.x > 0.5) { if (cov < 0.1) discard; diffuseColor.a = cov; }
  else if (cov < 0.4) discard;
  #else
  vec3 sa = texture2D(uStrands, vCUv).rgb;
  float cov = sa.r * vSurf.w;
  #ifdef CAST_SOFT
  if (cov < 0.02) discard;
  diffuseColor.a = cov;
  #else
  // keep thin strands alive in the smaller mips
  vec2 tx = vCUv * vec2(textureSize(uStrands, 0)); vec2 gx = dFdx(tx), gy = dFdy(tx);
  float mip = max(0.0, 0.5 * log2(max(dot(gx, gx), dot(gy, gy))));
  // fading cards thin out strand by strand
  cov = saturate(sa.r * (1.0 + mip * 0.22)) * smoothstep(0.0, 0.3, vSurf.w * 1.3 - fract(sa.g * 3.7 + sa.b * 1.3));
  if (uDither.x > 1.5) {
    vec2 fc = gl_FragCoord.xy + 5.588238 * mod(uDither.y + floor(vSurf.z * 16.0), 64.0);
    if (cov < fract(52.9829189 * fract(dot(fc, vec2(0.06711056, 0.00583715)))) * 0.9 + 0.05) discard;
  } else if (uDither.x > 0.5) {
    cov = saturate((cov - 0.33) / max(fwidth(cov), 1e-3) + 0.5);
    if (cov < 0.02) discard;
    diffuseColor.a = cov;
  } else {
    float ign_ = fract(52.9829189 * fract(dot(gl_FragCoord.xy, vec2(0.06711056, 0.00583715))));
    if (cov < 0.36 + (ign_ - 0.5) * 0.12) discard;
  }
  #endif
  #endif
  cAlong = vDuv.y; cDepth = sa.b; cGloss = vCol.a * 2.0 * uHair.x;
  cShift = (sa.g - 0.5) * 0.6 + (vSurf.z - 0.5) * 0.15;
  vec3 sc = vCol.rgb * vCol.rgb * (vCol.rgb * 0.305 + 0.682) + vCol.rgb * 0.0125;   // sRGB to linear
  alb = sc * uTint * (0.82 + 0.36 * sa.g) * mix(1.0 - 0.4 * uHair.w, 1.08, sa.b);
  rgh = 0.5; cAniso = 1.0; cSpec = 1.0; cSheen = 0.0; cMetal = 0.0; cTrans = 0.0; cSss = 0.0;
}
#endif
`;

export const STRAND_NORMAL = /* glsl */`
#ifdef CAST_STRAND
  normal = normalize(vNormal);   // authored volume normals on both faces
  cStrand = normalize(vTan.xyz);
  cStrand = normalize(cStrand + normal * cShift * uHair.y);
#endif
`;

export const STRAND_LIGHT = /* glsl */`
#ifdef CAST_STRAND
{
  vec3 L = directLight.direction, V = geometryViewDir, N = geometryNormal;
  float nl = dot(N, L), tl = dot(cStrand, L);
  // wrapped diffuse of the volume, blended with the response of single fibres
  float vol = saturate((nl + uHair.z) / (1.0 + uHair.z));
  float fib = sqrt(max(0.0, 1.0 - tl * tl));
  float dif = mix(mix(vol, vol * vol, 0.4), fib * vol, 0.3);
  vec3 alb_ = material.diffuseColor;
  // light filters through the outer layers, so cast shadows stay soft; multiple scattering deepens the colour inside
  vec3 lcs = cShadow < 0.999 ? mix(lc, cRaw, 0.35 * uHair.w) : lc;
  vec3 deep = alb_ * mix(vec3(1.0), saturate(alb_ * 2.0 + 0.55), (1.0 - vol) * 0.5);
  reflectedLight.directDiffuse += lcs * dif * deep * RECIPROCAL_PI;
  vec3 H = normalize(L + V);
  float vis = smoothstep(-0.25, 0.35, nl) * mix(0.5, 1.0, cDepth);
  float s1 = cLobe(normalize(cStrand + N * 0.10), H, 80.0), s2 = cLobe(normalize(cStrand - N * 0.16), H, 20.0);
  float glint = 0.7 + 0.6 * fract(cShift * 7.31);
  // the first highlight takes a little of the hair's colour, as groomed hair in animation does
  vec3 tint1 = mix(vec3(1.0), normalize(alb_ + 0.02) * 1.7, 0.35);
  reflectedLight.directSpecular += lcs * vis * cGloss * (tint1 * s1 * 0.045 + (alb_ * 1.6 + 0.01) * s2 * 0.28 * glint);
  // light passing through the fringe
  float back = pow(saturate(dot(V, -L)), 5.0) * (0.3 + 0.7 * cAlong) * (1.0 - 0.6 * saturate(dot(N, V)));
  reflectedLight.directDiffuse += lcs * back * alb_ * 0.3 * cGloss;
  return;
}
#endif
`;
