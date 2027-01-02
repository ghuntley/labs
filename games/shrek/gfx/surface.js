// Surface shading: silhouette parallax occlusion mapping with self-shadowing, anti-tiling,
// macro variation, imperfections, weathering, grime, edge wear, moss, wetness and translucency.

// March through a height field. The caller supplies `float sH(vec2 uv)`.
// Depth below the outer shell after travelling t metres is c*t - q*t*t (q > 0 on convex forms).
export const POM = /* glsl */`
float sMarch(vec2 uv, vec2 duv, float c, float q, float D, float tEnd, bool open, float n, out float hit){
  float dt = tEnd / n, t0 = 0., g0 = (1. - sH(uv)) * D;
  hit = 0.;
  if (g0 <= D * .003) return 0.;
  for (int i = 1; i <= 48; i++) {
    if (float(i) > n) break;
    float t = dt * float(i);
    float g = (1. - sH(uv + duv * t)) * D - (c * t - q * t * t);
    if (g <= 0.) {
      float t1 = t, g1 = g;
      #if GFX_Q >= 3
      for (int j = 0; j < 2; j++) {
        float tm = .5 * (t0 + t1), gm = (1. - sH(uv + duv * tm)) * D - (c * tm - q * tm * tm);
        if (gm > 0.) { t0 = tm; g0 = gm; } else { t1 = tm; g1 = gm; }
      }
      #endif
      t = mix(t0, t1, clamp(g0 / max(g0 - g1, 1e-6), 0., 1.));
      hit = clamp((c * t - q * t * t) / D, 0., 1.);
      return t;
    }
    t0 = t; g0 = g;
  }
  if (open) return -1.;
  hit = clamp((c * tEnd - q * tEnd * tEnd) / D, 0., 1.);
  return tEnd;
}
float sShadow(vec2 uv, vec2 duv, float c, float D, float hit){
  float n = gPom.z; if (n < 1. || hit < .04) return 1.;
  float d0 = hit * D, span = min(d0 / max(c, .15), D * 5.), occ = 0.;
  for (int i = 1; i <= 12; i++) {
    if (float(i) > n) break;
    float f = float(i) / n;
    occ = max(occ, (d0 * (1. - f) - (1. - sH(uv + duv * span * f)) * D) / D * (1. - f * .5));
  }
  return 1. - smoothstep(.02, .25, occ) * gPom.w;
}
`;

export const VERT_HEAD = /* glsl */`
attribute vec4 gEdge; attribute vec2 gForm;
varying vec4 vEdge; varying vec2 vForm; varying vec2 vSUv; varying vec3 vObj;
`;
export const VERT_BODY = /* glsl */`
vEdge = gEdge; vForm = gForm; vSUv = uv; vObj = position;
#ifdef USE_INSTANCING
vForm.x /= max(length(instanceMatrix[0].xyz), 1e-4);
#endif
vForm.x /= max(length(modelMatrix[0].xyz), 1e-4);
`;

// sA: x uv per repeat-scale (1/tile), y relief depth (m), z normal strength, w flip of normal Y
// sR: roughness fit (base, per height, per luma, mean luma)
// sF: x wear, y weather, z imperfect, w moss
// sG: x wet, y sss, z macro variation, w kind (0 stone, 1 wood, 2 metal, 3 cloth, 4 ground, 5 paint, 6 polish)
// sC: rgb worn colour, w grime
// sS: rgb subsurface colour, w transmission
// sM: channel mask for height
// sT: x sheen, y glow, z anti-tiling, w silhouette carving
// sK: x rock strata, y share of crater glow, z strata scale, w share of the flat face normal
// Optional features are switched by uniforms so that materials share programs.
export const FRAG_HEAD = /* glsl */`
varying vec4 vEdge; varying vec2 vForm; varying vec2 vSUv; varying vec3 vObj;
uniform vec4 sA, sR, sF, sG, sC, sS, sM, sT, sK;
#ifdef S_LIB
uniform sampler2D sCol, sDat;
#endif
#ifdef S_HMAP
uniform sampler2D sHmap;
#endif
vec2 sGx, sGy, sOff;
float sH(vec2 uv){
  #if defined(S_LIB)
  return textureGrad(sDat, uv + sOff, sGx, sGy).b;
  #elif defined(S_HMAP)
  return dot(textureGrad(sHmap, uv, sGx, sGy), sM);
  #elif defined(USE_MAP)
  return dot(textureGrad(map, uv, sGx, sGy), sM);
  #else
  return 1.;
  #endif
}
`;

export const FRAG_MAP = /* glsl */`
vec3 sP = -vViewPosition, sV = normalize(vViewPosition);
float sFace = gl_FrontFacing ? 1. : -1.;
vec3 sN = normalize(vNormal);
#ifdef DOUBLE_SIDED
sN *= sFace;
#endif
if (sK.w > 0.) {
  // faceting worked out per pixel, so chiselled rock can ship with shared vertices
  vec3 fn = cross(dFdx(sP), dFdy(sP)); float fl = length(fn);
  if (fl > 1e-12) { fn /= fl; if (dot(fn, sN) < 0.) fn = -fn; sN = normalize(mix(sN, fn, sK.w)); }
}
vec3 sWN = inverseTransformDirection(sN, viewMatrix);
#ifdef S_LIB
vec2 sUv0 = vSUv * sA.x;
#else
#ifdef USE_MAP
vec2 sUv0 = vMapUv;
#elif defined(USE_NORMALMAP)
vec2 sUv0 = vNormalMapUv;
#else
vec2 sUv0 = vSUv;
#endif
#endif
sGx = dFdx(sUv0); sGy = dFdy(sUv0); sOff = vec2(0.);
vec3 sDx = dFdx(sP), sDy = dFdy(sP);
vec3 sC1 = cross(sDy, sN), sC2 = cross(sN, sDx);
vec3 sTu = sC1 * sGx.x + sC2 * sGy.x, sTv = sC1 * sGx.y + sC2 * sGy.y;
float sDet = dot(sN, cross(sDx, sDy));
float sDetI = abs(sDet) > 1e-20 ? 1. / sDet : 0.;
sTu *= sDetI; sTv *= sDetI;                       // uv per metre along each axis
float sPerM = length(sTu);
bool sHasUv = sPerM > 1e-6 && length(sTv) > 1e-6;
float sDist = length(vViewPosition);
float sNear = 1. - smoothstep(gPom.y * .45, gPom.y, sDist);

// edges in metres
vec4 sE = abs(vEdge);
vec4 sHasE = step(vec4(32.), sE) * step(sE, vec4(3000.));
vec4 sClipE = sHasE * step(vec4(0.), vEdge);
#ifdef S_LIB
float sE2M = sA.x / max(sPerM, 1e-5);
#else
float sE2M = 1. / max(sPerM, 1e-5);
#endif
vec4 sEd = mix(vec4(1e3), (sE - 64.) * sE2M, sHasE);

// world-projected coordinates for variation
vec3 sAw = abs(sWN);
vec2 sWp = sAw.y > .7 ? gWP.xz : (sAw.x > sAw.z ? gWP.zy : gWP.xy);
vec4 sN1 = texture(gNoise, (gWP.xz + gWP.y * vec2(.37, .61)) * .045);
vec4 sN2 = texture(gNoise, sWp * .43 + .17);

float sMixB = 0.; vec2 sOffB = vec2(0.);
#if defined(S_LIB) && GFX_Q >= 2
if (sT.z > 0.) {
  float k = sN1.g * 6. + sN2.r * .6, i = floor(k), f = fract(k);
  vec2 oa = sin(vec2(3., 7.) * i), ob = sin(vec2(3., 7.) * (i + 1.));
  sMixB = smoothstep(.3, .7, f);
  sOff = sMixB < .5 ? oa : ob; sOffB = sMixB < .5 ? ob : oa; sMixB = sMixB < .5 ? sMixB : 1. - sMixB;
}
#endif

vec2 sUv = sUv0; float sHit = 0., sHgt = 1., sD = 0.;
#ifdef S_POM
if (sNear > .01 && sHasUv && gPom.x > 0.) {
  float span = min(sEd.x + sEd.z, sEd.y + sEd.w);
  sD = min(sA.y, span * .18) * sNear;
  vec3 rd = -sV; float c = max(dot(sV, sN), .12);
  vec2 duv = vec2(dot(rd, sTu), dot(rd, sTv));
  float q = 0.; bool open = false; float tEnd = sD / c;
  #if GFX_Q >= 3
  float curv = vForm.x;
  if (sT.w <= 0.) {}
  else if (curv > .2 && curv < 60.) {
    sD = min(sD, .25 / curv);
    q = .5 * curv * (1. - c * c);
    float disc = c * c - 4. * q * sD;
    if (disc <= 0.) { open = true; tEnd = min(c / q, sD * 8.); } else tEnd = 2. * sD / (c + sqrt(disc));
  } else if (dot(sClipE, vec4(1.)) > 0.) {
    // distance along the ray to the first outer side
    vec2 m = duv / max(sPerM, 1e-5);
    float tx = m.x > 1e-5 ? (sClipE.z > 0. ? sEd.z / m.x : 1e3) : (m.x < -1e-5 && sClipE.x > 0. ? sEd.x / -m.x : 1e3);
    float ty = m.y > 1e-5 ? (sClipE.w > 0. ? sEd.w / m.y : 1e3) : (m.y < -1e-5 && sClipE.y > 0. ? sEd.y / -m.y : 1e3);
    float te = min(tx, ty);
    if (te < tEnd) { tEnd = max(te, 1e-5); open = true; }
  }
  #endif
  float px = tEnd * sPerM / max(length(sGx) + length(sGy), 1e-6);
  float n = floor(clamp(mix(gPom.x, gPom.x * .4, c), 4., max(4., min(gPom.x, px))));
  vec2 g0 = sGx, g1 = sGy; sGx *= 1.5; sGy *= 1.5;
  float t = sMarch(sUv0, duv, c, q, sD, tEnd, open, n, sHit);
  if (t < 0.) { if (sNear > .6) discard; t = tEnd; }
  sUv = sUv0 + duv * t;
  #if GFX_Q >= 3 && NUM_DIR_LIGHTS > 0
  vec3 L = directionalLights[0].direction; float lc = dot(L, sN);
  if (lc > .02) gSelf = mix(1., sShadow(sUv, vec2(dot(L, sTu), dot(L, sTv)), lc, sD, sHit), sNear);
  #endif
  sGx = g0; sGy = g1;
}
#endif

#ifdef GFX_TIER_TAA
{ float gb = exp2(GFX_LODBIAS); sGx *= gb; sGy *= gb; }
#endif
vec3 sAlb; vec2 sNm = vec2(0.); float sRough = roughness;
#ifdef S_LIB
{
  vec3 col = textureGrad(sCol, sUv + sOff, sGx, sGy).rgb;
  vec3 dat = textureGrad(sDat, sUv + sOff, sGx, sGy).rgb;
  #if GFX_Q >= 2
  if (sMixB > .01) { col = mix(col, textureGrad(sCol, sUv + sOffB, sGx, sGy).rgb, sMixB); dat = mix(dat, textureGrad(sDat, sUv + sOffB, sGx, sGy).rgb, sMixB); }
  #endif
  sHgt = dat.b; sNm = (dat.xy * 2. - 1.) * sA.z; sNm.y *= sA.w;
  sRough = clamp(sR.x + sR.y * (dat.b - .5) + sR.z * (gLuma(col) - sR.w), .04, 1.) * roughness;
  sAlb = col;
  diffuseColor.rgb *= col;
}
#else
#ifdef USE_MAP
{
  vec4 sampledDiffuseColor = textureGrad(map, sUv, sGx, sGy);
  #ifdef S_HALPHA
  sHgt = sampledDiffuseColor.a; sampledDiffuseColor.a = 1.;
  #endif
  diffuseColor *= sampledDiffuseColor;
}
#endif
#if defined(S_HMAP)
sHgt = sH(sUv);
#elif !defined(S_HALPHA)
sHgt = .6;
#endif
sAlb = diffuseColor.rgb;
#endif
`;

// After vertex colours and roughness are known.
export const FRAG_FINISH = /* glsl */`
float sWearK = 0., sGrime = 0., sMossK = 0.; vec2 sBend = vec2(0.);
#ifdef S_LIB
roughnessFactor = sRough;
#endif
#ifdef S_FINISH
{
  float kind = sG.w;
  bool metal = kind > 1.5 && kind < 2.5, cloth = kind > 2.5 && kind < 3.5, ground = kind > 3.5 && kind < 4.5, paint = kind > 4.5 && kind < 5.5;
  float fine = texture(gNoise, sWp * 2.3 + .5).g;
  float mid = sN2.r, cav = 1. - sHgt;
  // macro variation
  float mv = sG.z;
  diffuseColor.rgb *= 1. + (sN1.r - .5) * .5 * mv + (mid - .5) * .22 * mv;
  diffuseColor.rgb *= mix(vec3(1.), mix(vec3(1.06, 1., .92), vec3(.94, 1., 1.06), sN1.g), mv * .8);
  // imperfections: smudges and fine scratches break up roughness
  float imp = sF.z;
  float smudge = smoothstep(.45, .8, sN2.g);
  float scr = 0.;
  #if GFX_Q >= 2
  if (imp > 0. && !cloth && !ground) {
    vec2 sp = mat2(.8, .6, -.6, .8) * sWp;
    scr = smoothstep(.72, .8, texture(gNoise, sp * vec2(.6, 9.)).g) * smoothstep(.5, .7, mid) * sNear;
  }
  #endif
  roughnessFactor += ((sN2.g - .5) * .22 + (fine - .5) * .12 + smudge * .1) * imp + scr * .15 * imp;
  diffuseColor.rgb *= 1. - smudge * .06 * imp;

  // weathering and grime: streaks down walls, dirt near the ground and in crevices
  float wall = 1. - smoothstep(.45, .8, sAw.y);
  float streak = smoothstep(.5, .8, texture(gNoise, vec2(sWp.x * .7, sWp.y * .05)).g) * wall;
  float low = (1. - smoothstep(0., 1.3, gWP.y - gGnd.w + (mid - .5) * 1.1)) * wall;
  sGrime = clamp((streak * .45 + low * .7 + cav * .4 * sNear + smoothstep(.55, .9, sN1.g) * .3) * sF.y, 0., 1.);
  vec3 dirtC = diffuseColor.rgb * vec3(.52, .47, .4);
  diffuseColor.rgb = mix(diffuseColor.rgb, dirtC, sGrime * .65);
  diffuseColor.rgb = mix(diffuseColor.rgb, vec3(gLuma(diffuseColor.rgb)) * 1.05, saturate(sWN.y) * sF.y * .18);
  roughnessFactor += sGrime * .15;
  if (metal) metalnessFactor *= 1. - sGrime * .5;

  // edge wear and rounded arrises
  float eMin = min(min(sEd.x, sEd.z), min(sEd.y, sEd.w));
  float eW = min(.035, min(sEd.x + sEd.z, sEd.y + sEd.w) * .2);
  float fade = 1. - smoothstep(14., 35., sDist);
  vec2 ex = vec2(min(sEd.x, sEd.z), min(sEd.y, sEd.w));
  sBend = vec2(sEd.z < sEd.x ? 1. : -1., sEd.w < sEd.y ? 1. : -1.) * (1. - smoothstep(vec2(0.), vec2(max(eW * .6, 1e-4)), ex)) * fade;
  float edgeK = max(1. - smoothstep(0., eW * (1.5 + 2.5 * mid), eMin + (fine - .5) * eW * 3.), vForm.y * smoothstep(.25, .6, fine + mid * .4));
  edgeK = max(edgeK, smoothstep(.75, 1., sHgt) * smoothstep(.5, .75, mid) * .5 * sNear * (ground ? 0. : 1.));
  sWearK = clamp(edgeK * sF.x, 0., 1.) * fade;
  if (sWearK > 0.) {
    vec3 worn = paint ? sC.rgb * (.7 + .6 * fine) : metal ? mix(diffuseColor.rgb, sC.rgb, .7) : diffuseColor.rgb * sC.rgb + .015;
    diffuseColor.rgb = mix(diffuseColor.rgb, worn, sWearK * .8);
    roughnessFactor += (metal ? -.2 : paint ? .25 : -.1) * sWearK;
    if (metal) metalnessFactor = mix(metalnessFactor, 1., sWearK);
  }

  // moss settles on upward faces and in joints
  if (sF.w > 0.) {
    float m = sF.w * 1.3 + sWN.y * .35 + (sN1.r - .5) * .9 + (mid - .5) * .7 + cav * .35 - .55;
    sMossK = smoothstep(.25, .5, m + (fine - .5) * .3);
    vec3 mc = mix(vec3(.045, .075, .012), vec3(.13, .17, .03), fine * .7 + sN2.g * .3);
    diffuseColor.rgb = mix(diffuseColor.rgb, mc, sMossK);
    roughnessFactor = mix(roughnessFactor, .92, sMossK); metalnessFactor *= 1. - sMossK;
    sNm = mix(sNm, (vec2(fine, sN2.b) - .5) * .8, sMossK * .7);
  }
  // wetness pools in the hollows
  float wet = max(sG.x, gAmb.w * (ground || kind < .5 ? 1. : .5));
  if (wet > 0.) {
    float pool = smoothstep(wet * .9 + .1, wet * .9 - .15, sHgt + (mid - .5) * .4);
    float w = clamp(wet * .8 + pool * wet, 0., 1.);
    diffuseColor.rgb *= mix(1., metal ? .9 : .55, w);
    roughnessFactor = mix(roughnessFactor, mix(.3, .06, pool), w);
    sNm *= 1. - pool * wet * .8;
  }
}
#endif
roughnessFactor = clamp(roughnessFactor, .04, 1.);
gSss = sG.y; gSssCol = sS.rgb; gTrans = sS.w; gEdgeK = smoothstep(.35, .85, sHgt) * .7; gEmberK = sK.y;
vec3 sStrata = vec3(0.);
#if defined(S_LIB) && GFX_Q >= 1
if (sK.x > 0.) {
  float steep = (1. - smoothstep(.55, .9, sAw.y)) * sK.x;
  vec3 sn = sWN; float sh = gStrata(gWP, sn, steep, sK.z, sDist);
  sStrata = (sn - sWN);
  diffuseColor.rgb *= mix(1., .7 + .9 * sh, steep);
  gEdgeK = mix(gEdgeK, smoothstep(.3, .8, sh) * (.7 + .5 * sHgt), steep);
  gOcc *= mix(1., .55 + .45 * sh, steep);
}
#endif
`;

export const FRAG_NORMAL = /* glsl */`
float faceDirection = gl_FrontFacing ? 1.0 : - 1.0;
vec3 normal = sN;
#ifdef S_LIB
if (sHasUv) {
  vec3 T = normalize(sTu - sN * dot(sTu, sN)), B = normalize(sTv - sN * dot(sTv, sN));
  vec2 nm = sNm + sBend * .9;
  vec3 mn = vec3(nm, sqrt(max(1. - dot(nm, nm), .08)));
  normal = normalize(T * mn.x + B * mn.y + sN * mn.z);
}
#else
#if defined( USE_NORMALMAP_TANGENTSPACE )
#ifdef USE_TANGENT
mat3 tbn = mat3( normalize( vTangent ), normalize( vBitangent ), normal );
#else
mat3 tbn = getTangentFrame( - vViewPosition, normal, vNormalMapUv );
#endif
#if defined( DOUBLE_SIDED ) && ! defined( FLAT_SHADED )
tbn[0] *= faceDirection; tbn[1] *= faceDirection;
#endif
vec3 mapN = textureGrad( normalMap, vNormalMapUv + (sUv - sUv0), sGx, sGy ).xyz * 2.0 - 1.0;
mapN.xy = mapN.xy * normalScale + sBend * .9 + sNm * sMossK;
normal = normalize( tbn * mapN );
#elif defined( USE_BUMPMAP )
normal = perturbNormalArb( - vViewPosition, normal, dHdxy_fwd(), faceDirection );
#else
if (sHasUv) { vec3 T = normalize(sTu), B = normalize(sTv); vec2 nm = sBend * .9 + sNm; normal = normalize(T * nm.x + B * nm.y + sN); }
else normal = normalize(sN + (vec3(sN2.r, sN2.g, sN1.g) - .5) * .12 * sF.z);
#endif
#endif
normal = normalize(normal + mat3(viewMatrix) * sStrata);
vec3 nonPerturbedNormal = sN;
`;

export const FRAG_LIGHT = /* glsl */`
#ifdef S_LIB
{
  float ao = mix(1., .55 + .45 * smoothstep(0., .8, sHgt), .8);
  reflectedLight.indirectDiffuse *= ao; reflectedLight.indirectSpecular *= ao;
  reflectedLight.directDiffuse *= mix(1., ao, .35);
}
#endif
#if GFX_Q >= 1
if (sT.x > 0.) { float f = pow(1. - saturate(dot(normal, normalize(vViewPosition))), 3.);
  reflectedLight.indirectDiffuse += (reflectedLight.directDiffuse + reflectedLight.indirectDiffuse) * f * sT.x + diffuseColor.rgb * gAmb.rgb * f * sT.x * .5; }
#endif
totalEmissiveRadiance += sAlb * sT.y * gMisc.x;
#ifdef S_CAUSTIC
if (gMisc.w > 0. && gWP.y < gWater.x) {
  float d = gWater.x - gWP.y; vec2 p = gWP.xz * .35;
  float a = texture(gNoise, p + gSun.w * vec2(.03, .02)).b, b = texture(gNoise, p * 1.3 - gSun.w * vec2(.025, .03)).b;
  reflectedLight.directDiffuse += diffuseColor.rgb * gSunRaw * smoothstep(.55, .9, min(a, b) * 1.3) * gMisc.w * exp(-d * .6) * .5;
}
#endif
`;
