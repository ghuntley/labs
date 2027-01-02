// GLSL for library materials.

export const VERT_PARS = /* glsl */`
varying vec3 vMxW;
varying vec3 vMxN;
varying vec2 vMxUv;
uniform vec4 mxObj; // per draw: uv mode and scale for stock primitives, flags
#ifdef MX_VCOL
varying vec4 vMxCol;
#endif
`;
export const VERT_MAIN = /* glsl */`
{
  vec4 mw = vec4(transformed, 1.0);
  #ifdef USE_INSTANCING
  mw = instanceMatrix * mw;
  #endif
  #ifdef USE_BATCHING
  mw = batchingMatrix * mw;
  #endif
  vMxW = (modelMatrix * mw).xyz;
  vMxUv = uv;
  if (mxObj.x > 0.5) {
    mat4 om = modelMatrix;
    #ifdef USE_INSTANCING
    om = modelMatrix * instanceMatrix;
    #endif
    vec3 sc = vec3(length(om[0].xyz), length(om[1].xyz), length(om[2].xyz));
    vec3 an = abs(normal);
    bool cap = an.y > 0.9;
    if (mxObj.x < 1.5 || (mxObj.x < 2.5 && cap)) {
      vec3 q = position * sc;
      if (an.y >= an.x && an.y >= an.z) vMxUv = vec2(q.x, normal.y > 0.0 ? -q.z : q.z);
      else if (an.x >= an.z) vMxUv = vec2(normal.x > 0.0 ? -q.z : q.z, q.y);
      else vMxUv = vec2(normal.z > 0.0 ? q.x : -q.x, q.y);
    } else if (mxObj.x < 3.5) vMxUv = uv * mxObj.yz * vec2((sc.x + sc.z) * 0.5, sc.y);
    else vMxUv = uv * sc.xy;
  }
  vMxN = inverseTransformDirection(transformedNormal, viewMatrix);
  #ifdef MX_VCOL
  vMxCol = mxCol;
  #endif
}
`;

export const FRAG_PARS = /* glsl */`
varying vec3 vMxW;
varying vec3 vMxN;
varying vec2 vMxUv;
#ifdef MX_VCOL
varying vec4 vMxCol;
#endif
uniform vec4 mxM[12];
uniform sampler2D mxNoise;
// 0: uv scale xy, v sign, normal k     1: mean albedo, desaturate
// 2: rough target, rough mean, rough variation, metal override
// 3: macro, grime, wet, wear           4: wear rgb, wear metal
// 5: porosity, sheen, glow, sss        6..8: kind specific     9: uv offset xy, rotation, wet receptivity
// 10: anti-tiling mode, world uv, facade style or screen fit, spare
float mxAO = 1.0, mxH = 0.5, mxPuddle = 0.0, mxWetK = 0.0;
vec3 mxEmit = vec3(0.0);
vec3 mxNw; vec2 mxUvM; // world geometric normal, uv in metres

#ifdef MX_VBAKE
vec3 mxVBake;
#endif
#define mxSSS mxM[5].w

float mxH12(vec2 p){ vec3 p3 = fract(vec3(p.xyx) * 0.1031); p3 += dot(p3, p3.yzx + 33.33); return fract((p3.x + p3.y) * p3.z); }
vec2 mxH22(vec2 p){ vec3 p3 = fract(vec3(p.xyx) * vec3(0.1031, 0.1030, 0.0973)); p3 += dot(p3, p3.yzx + 33.33); return fract((p3.xx + p3.yz) * p3.zy); }

vec2 mxPlanar(vec3 p, vec3 n){
  vec3 a = abs(n);
  if (a.y > a.x && a.y > a.z) return vec2(p.x, -p.z);
  return a.x > a.z ? vec2(-p.z * sign(n.x), p.y) : vec2(p.x * sign(n.z), p.y);
}

vec2 mxRipple(vec2 p, float t){
  vec2 acc = vec2(0.0);
  for (int i = 0; i < 2; i++) {
    vec2 q = p * (3.0 + float(i) * 1.7) + float(i) * 7.3;
    vec2 c = floor(q), f = fract(q) - 0.5;
    vec2 h = mxH22(c);
    float ph = fract(t * 1.3 + h.x * 7.0);
    vec2 d = f - (h - 0.5) * 0.5;
    float r = length(d);
    float w = sin((r - ph * 0.45) * 60.0) * (1.0 - ph) * (1.0 - smoothstep(0.0, 0.12, abs(r - ph * 0.45)));
    acc += d / max(r, 1e-3) * w;
  }
  return acc;
}
`;

// Sampling with optional stochastic tiling. Leaves alb (vec4), orm (vec3), nrm (vec3: xy, height).
export const SAMPLE = /* glsl */`
mxNw = normalize(vMxN) * (gl_FrontFacing ? 1.0 : -1.0);
vec2 mxPl = mxPlanar(vMxW, mxNw);
mxUvM = mxM[10].y > 0.5 ? mxPl : vec2(vMxUv.x, vMxUv.y * mxM[0].z);
if (mxM[9].z != 0.0) { float cs = cos(mxM[9].z), sn = sin(mxM[9].z); mxUvM = mat2(cs, sn, -sn, cs) * mxUvM; }
mxUvM += mxM[9].xy;
vec2 tuv = mxUvM * mxM[0].xy;
/*mx:uv*/
float mxDist = length(vViewPosition);
vec4 alb = vec4(1.0); vec3 orm = vec3(1.0, mxM[2].y, 0.0); vec3 nrm = vec3(0.0, 0.0, 0.5);
vec3 nz = vec3(0.5), nz2 = vec3(0.5);
#if MX_Q >= 1
nz = texture(mxNoise, mxPl * 0.043 + 0.17).rgb;
nz2 = texture(mxNoise, mxPl * 0.21 + 0.61).rgb;
#endif
#ifdef MX_TEXC
  #if defined(MX_UBER) && MX_Q >= 2
  vec2 dx = dFdx(tuv), dy = dFdy(tuv);
  if (mxM[10].x > 0.5) {
    float k = textureLod(mxNoise, tuv * 0.11, 0.0).r * 6.0;
    float ia = floor(k), f = fract(k);
    vec2 oa = mxH22(vec2(ia, 1.7)), ob = mxH22(vec2(ia + 1.0, 1.7));
    mat2 ra = mat2(1.0), rb = mat2(1.0);
    if (mxM[10].x > 1.5) {
      float aa = floor(oa.x * 4.0) * 1.5707963, ab = floor(ob.x * 4.0) * 1.5707963;
      ra = mat2(cos(aa), sin(aa), -sin(aa), cos(aa)); rb = mat2(cos(ab), sin(ab), -sin(ab), cos(ab));
    }
    vec2 ua = ra * tuv + oa, ub = rb * tuv + ob;
    vec2 ax = ra * dx, ay = ra * dy, bx = rb * dx, by = rb * dy;
    vec4 ca = textureGrad(map, ua, ax, ay), cb = textureGrad(map, ub, bx, by);
    float bl = smoothstep(0.25, 0.75, f + 0.3 * dot(ca.rgb - cb.rgb, vec3(1.0)) / max(dot(mxM[1].rgb, vec3(1.0)), 0.05) * 0.5);
    alb = mix(ca, cb, bl);
    vec3 na = textureGrad(normalMap, ua, ax, ay).xyz, nb = textureGrad(normalMap, ub, bx, by).xyz;
    na.xy = (na.xy * 2.0 - 1.0) * ra; nb.xy = (nb.xy * 2.0 - 1.0) * rb;
    nrm = mix(na, nb, bl);
    orm = mix(textureGrad(roughnessMap, ua, ax, ay).rgb, textureGrad(roughnessMap, ub, bx, by).rgb, bl);
  } else {
    alb = textureGrad(map, tuv, dx, dy);
    nrm = textureGrad(normalMap, tuv, dx, dy).xyz; nrm.xy = nrm.xy * 2.0 - 1.0;
    orm = textureGrad(roughnessMap, tuv, dx, dy).rgb;
  }
  #else
  alb = texture2D(map, tuv);
  #ifdef MX_TEXN
  nrm = texture2D(normalMap, tuv).xyz; nrm.xy = nrm.xy * 2.0 - 1.0;
  #endif
  #ifdef MX_TEXO
  orm = texture2D(roughnessMap, tuv).rgb;
  #endif
  #endif
#elif defined(MX_TEXN)
  nrm = texture2D(normalMap, tuv).xyz; nrm.xy = nrm.xy * 2.0 - 1.0;
#endif
`;

export const SURFACE = /* glsl */`
{
  vec3 c = alb.rgb;
  if (mxM[1].w > 0.0) {
    c = mix(c, vec3(dot(c, vec3(0.2126, 0.7152, 0.0722))), mxM[1].w);
  }
  diffuseColor = vec4(diffuse * c, opacity * alb.a);
}
mxAO = orm.r; mxH = nrm.z;
float roughnessFactor = clamp(roughness + (orm.g - mxM[2].y) * mxM[2].z, 0.03, 1.0);
#ifdef MX_TEXO
float metalnessFactor = mxM[2].w >= 0.0 ? metalness : clamp(orm.b + metalness - mxM[8].x, 0.0, 1.0);
#else
float metalnessFactor = metalness;
#endif
nrm.xy *= mxM[0].w;
/*mx:surface*/
#ifdef MX_VBAKE
mxVBake = vMxCol.rgb * mxM[8].w;
#endif
`;

export const WEATHER = /* glsl */`
#if MX_Q >= 1
{
  float up = mxNw.y, wall = 1.0 - abs(up);
  // macro variation
  float mac = (nz.r - 0.5) * 1.3 + (nz2.g - 0.5) * 0.7;
  diffuseColor.rgb *= max(0.2, 1.0 + mac * mxM[3].x * 0.75);
  diffuseColor.rgb *= mix(vec3(1.0), vec3(1.04, 1.0, 0.95), clamp(mac * 2.0 + 0.5, 0.0, 1.0) * mxM[3].x);
  roughnessFactor = clamp(roughnessFactor + (nz2.r - 0.5) * 0.25 * mxM[3].x + (nz.g - 0.5) * 0.12 * mxM[3].x, 0.03, 1.0);

  float grime = mxM[3].y, wear = mxM[3].w, wetM = mxM[3].z;
  #ifdef MX_MASKS
  wear = max(wear, 0.0) * 0.3 + vMxCol.r * (0.4 + wear); grime += vMxCol.g; wetM = max(wetM, vMxCol.b);
  #endif
  if (grime > 0.001) {
    float hgt = vMxW.y - MX_MISC.z;
    float rising = (1.0 - smoothstep(0.0, 0.5 + nz2.r * 0.9, hgt)) * step(-0.5, hgt) * wall;
    float streak = 0.0;
    #if MX_Q >= 2
    streak = smoothstep(0.55, 0.85, texture(mxNoise, vec2(mxPl.x * 0.9, mxPl.y * 0.06)).g) * wall;
    #endif
    float cav = (1.0 - smoothstep(0.1, 0.55, mxH)) * 0.6 + (1.0 - mxAO);
    float blot = smoothstep(0.45, 0.8, nz.b * 0.6 + nz2.b * 0.5);
    float g = clamp(grime * (cav * 0.9 + blot * 0.8 + rising * 1.3 + streak * 0.9), 0.0, 0.85);
    diffuseColor.rgb = mix(diffuseColor.rgb, diffuseColor.rgb * vec3(0.42, 0.39, 0.34), g);
    roughnessFactor = mix(roughnessFactor, 0.92, g * 0.7);
    metalnessFactor *= 1.0 - g * 0.7;
  }
  if (wear > 0.001) {
    // convexity from screen derivatives of the geometric normal (catches bevels and rounded edges)
    vec3 dpx = dFdx(vMxW), dpy = dFdy(vMxW);
    vec3 dnx = dFdx(vMxN), dny = dFdy(vMxN);
    float curv = (dot(dnx, dpx) + dot(dny, dpy)) / max(dot(dpx, dpx) + dot(dpy, dpy), 1e-8);
    float edge = smoothstep(4.0, 30.0, curv);
    #ifdef MX_MASKS
    edge = max(edge * 0.5, vMxCol.r);
    #endif
    float chip = texture(mxNoise, mxPl * 1.7).g;
    float w = smoothstep(0.55, 0.7, edge * wear * 1.2 + (chip - 0.5) * 0.9 + (mxH - 0.5) * 0.5 * wear + wear * 0.25 * smoothstep(0.6, 0.9, mxH));
    diffuseColor.rgb = mix(diffuseColor.rgb, mxM[4].rgb, w);
    metalnessFactor = mix(metalnessFactor, mxM[4].w, w);
    roughnessFactor = mix(roughnessFactor, mxM[4].w > 0.5 ? 0.35 : 0.8, w);
  }
  float wet = max(wetM, MX_TIME.y * mxM[9].w);
  if (wet > 0.001) {
    float expo = smoothstep(-0.6, 0.2, up);           // undersides stay dry
    float wk = wet * max(mix(0.5, 1.0, expo) * smoothstep(-0.9, -0.5, up), step(0.001, wetM) * 0.8);
    wk = clamp(wk * (0.75 + 0.5 * nz.g), 0.0, 1.0);
    float por = mxM[5].x * (1.0 - metalnessFactor);
    diffuseColor.rgb *= mix(1.0, 0.45, wk * por);
    roughnessFactor = mix(roughnessFactor, min(roughnessFactor, mix(0.12, 0.32, por * 0.6)), wk);
    mxWetK = wk;
    if (up > 0.85) {
      float lvl = (nz.b * 0.55 + nz.r * 0.25 + nz2.b * 0.2) + (mxH - 0.5) * 0.12;
      float cover = mix(0.8, 0.6, wet) - mxM[8].z;
      mxPuddle = smoothstep(cover, cover + 0.05, 1.0 - lvl + 0.0) * smoothstep(0.85, 0.97, up) * smoothstep(0.2, 0.6, wet);
      float damp = smoothstep(cover - 0.12, cover, 1.0 - lvl) * wet;
      diffuseColor.rgb *= 1.0 - 0.3 * damp * por;
      roughnessFactor = mix(roughnessFactor, 0.04, max(mxPuddle, damp * 0.4));
      nrm.xy *= 1.0 - max(mxPuddle, wk * 0.35);
      mxAO = mix(mxAO, 1.0, mxPuddle);
    }
  }
}
#else
{
  float wet = max(mxM[3].z, MX_TIME.y * mxM[9].w);
  diffuseColor.rgb *= mix(1.0, 0.55, wet * mxM[5].x);
  roughnessFactor = mix(roughnessFactor, 0.25, wet);
}
#endif
`;

export const NORMAL = /* glsl */`
{
  #if defined(MX_TEXN)
  vec3 mapN = vec3(nrm.xy, sqrt(max(1.0 - dot(nrm.xy, nrm.xy), 0.05)));
  vec3 q0 = dFdx(-vViewPosition), q1 = dFdy(-vViewPosition);
  vec2 s0 = dFdx(mxUvM), s1 = dFdy(mxUvM);
  vec3 q1p = cross(q1, normal), q0p = cross(normal, q0);
  vec3 T = q1p * s0.x + q0p * s1.x, B = q1p * s0.y + q0p * s1.y;
  float det = max(dot(T, T), dot(B, B));
  float sc = det > 1e-30 ? inversesqrt(det) : 0.0;
  normal = normalize(mat3(T * sc, B * sc, normal) * mapN);
  #endif
  #if MX_Q >= 2
  if (MX_TIME.z > 0.0 && mxWetK > 0.2 && mxNw.y > 0.85 && mxDist < 30.0) {
    vec2 rp = mxRipple(vMxW.xz, mxTime) * MX_TIME.z * (0.08 + 0.3 * mxPuddle) * (1.0 - mxDist / 30.0);
    normal = normalize(normal + (viewMatrix * vec4(rp.x, 0.0, rp.y, 0.0)).xyz);
  }
  #endif
}
`;

export const POSTLIGHT = /* glsl */`
#ifdef MX_LITE
if (mxM[5].z > 0.0) totalEmissiveRadiance += diffuseColor.rgb * mxM[5].z * (0.35 + 0.65 * MX_MISC2.w);
totalEmissiveRadiance = totalEmissiveRadiance * MX_MISC2.y + mxEmit;
#else
{
  reflectedLight.indirectDiffuse *= mxAO;
  float nv = saturate(dot(geometryNormal, geometryViewDir));
  reflectedLight.indirectSpecular *= mix(computeSpecularOcclusion(nv, mxAO, material.roughness), 1.0, mxPuddle);
  reflectedLight.directDiffuse *= mix(1.0, mxAO, 0.35);
  if (mxM[5].y > 0.0) {
    float s = pow(1.0 - nv, 3.0) * mxM[5].y;
    reflectedLight.indirectDiffuse += (reflectedLight.indirectDiffuse + reflectedLight.directDiffuse) * s * 1.5 + iblIrradiance * s * 0.01;
  }
  if (mxM[5].z > 0.0) totalEmissiveRadiance += diffuseColor.rgb * mxM[5].z * (0.35 + 0.65 * MX_MISC2.w + mxLum(iblIrradiance) * 0.3);
  totalEmissiveRadiance = totalEmissiveRadiance * MX_MISC2.y + mxEmit;
}
#endif
`;
