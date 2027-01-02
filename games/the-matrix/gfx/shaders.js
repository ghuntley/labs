// Global lighting injected into every built-in lit material: clustered lights, cascaded soft
// shadows, irradiance volume, box-projected probes, planar and screen-space reflections,
// character fill, height fog and code vision. All injected code is guarded by MX so that
// materials we did not hook compile unchanged.
import * as THREE from '../vendor/three.module.min.js';

export const G = {
  TIME: 0,    // time, wetness, rain, code
  GRID: 1,    // origin x, origin z, 1/cell, cells per side
  LIGHTS: 2,  // count, texels per cell, frame noise, unused
  GI0: 3,     // origin xyz, strength
  GI1: 4,     // 1/extent xyz, enabled
  GI2: 5,     // dims xyz, normal offset
  FOG0: 6,    // density, base height, falloff, start
  FOG1: 7,    // rgb, max opacity
  FOG2: 8,    // sun inscatter rgb, exponent
  SUN: 9,     // dir toward sun xyz, cascade count
  REFL0: 10,  // plane normal, d
  REFL1: 11,  // strength, tolerance, distortion, max lod
  BOX0: 12,   // probe box min, enabled
  BOX1: 13,   // probe box max, specular normalisation
  BOX2: 14,   // probe position, probe mean luminance
  KEY0: 15,   // character key dir (view space), wrap
  KEY1: 16,   // key rgb, 
  RIM: 17,    // rim rgb, power
  AMB0: 18,   // ambient sky irradiance, 
  AMB1: 19,   // ambient ground irradiance
  MISC: 20,   // lit window fraction, window glow, floor height, lightmap scale
  MISC2: 21,  // ssr strength, emissive scale, shadow softness, daylight
  SSRP: 22,    // history texel size xy, near, far
  CASC: 23,   // cascade depth ranges xyz, blend
  TINT: 24,   // lightmap tint rgb, sun specular on lightmaps
  GI3: 25,    // gi tint rgb, exposure estimate
  COUNT: 26,
};
const GDEF = Object.entries(G).filter(([k]) => k !== 'COUNT').map(([k, v]) => `#define MX_${k} mxG[${v}]`).join('\n');
export const LIGHT_TEX_W = 128, LIGHT_ROWS = 4;

export const COMMON = /* glsl */`
#ifndef MX_COMMON
#define MX_COMMON
uniform vec4 mxG[${G.COUNT}];
${GDEF}
#define mxTime MX_TIME.x
float mxLum(vec3 c){ return dot(c, vec3(0.2126, 0.7152, 0.0722)); }
float mxHash(vec2 p){ vec3 p3 = fract(vec3(p.xyx) * 0.1031); p3 += dot(p3, p3.yzx + 33.33); return fract((p3.x + p3.y) * p3.z); }
float mxHash3(vec3 p){ p = fract(p * 0.1031); p += dot(p, p.zyx + 31.32); return fract((p.x + p.y) * p.z); }
float mxIgn(vec2 p){ return fract(52.9829189 * fract(dot(p, vec2(0.06711056, 0.00583715)))); }

// Height fog. Returns in-scattered colour and opacity.
vec4 mxFog(vec3 wp){
  vec3 d = wp - cameraPosition; float dist = length(d); vec3 rd = d / max(dist, 1e-4);
  float len = max(dist - MX_FOG0.w, 0.0);
  float k = MX_FOG0.z, amt;
  if (k > 1e-5) {
    float h0 = cameraPosition.y + rd.y * MX_FOG0.w - MX_FOG0.y;
    float a = MX_FOG0.x * exp(clamp(-k * h0, -40.0, 8.0));
    float t = k * rd.y * len;
    amt = abs(t) > 1e-3 ? a * len * (1.0 - exp(clamp(-t, -40.0, 40.0))) / t : a * len;
  } else amt = MX_FOG0.x * len;
  float f = min(1.0 - exp(-max(amt, 0.0)), MX_FOG1.w);
  float s = pow(max(dot(rd, MX_SUN.xyz), 0.0), MX_FOG2.w);
  return vec4(MX_FOG1.rgb + MX_FOG2.rgb * s, f);
}
#endif
`;

const LIGHTS = /* glsl */`
uniform highp sampler2D mxLights;
vec4 mxLd(int i, int r){ return texelFetch(mxLights, ivec2(i, r), 0); }
// Index of the first cluster texel for a world position, or -1.
int mxCell(vec3 wp){
  vec2 c = floor((wp.xz - MX_GRID.xy) * MX_GRID.z);
  float n = MX_GRID.w;
  if (c.x < 0.0 || c.y < 0.0 || c.x >= n || c.y >= n) return -1;
  return (int(c.y) * int(n) + int(c.x)) * int(MX_LIGHTS.y);
}
vec4 mxCellFetch(int t){ return texelFetch(mxLights, ivec2(t % ${LIGHT_TEX_W}, ${LIGHT_ROWS} + t / ${LIGHT_TEX_W}), 0); }
float mxAtten(float d2, float range, float rad){
  float r2 = d2 / (range * range);
  float w = clamp(1.0 - r2 * r2, 0.0, 1.0);
  return w * w / max(d2, rad * rad + 0.01);
}
`;

const GI = /* glsl */`
uniform highp sampler3D mxGI;
// L1 irradiance. a.x = constant term, a.yzw = directional term.
void mxGIFetch(vec3 wp, out vec4 r, out vec4 g, out vec4 b){
  vec3 u = clamp((wp - MX_GI0.xyz) * MX_GI1.xyz, 0.0, 1.0);
  vec3 dim = MX_GI2.xyz;
  u = (u * (dim - 1.0) + 0.5) / dim;
  u.x /= 3.0;
  r = texture(mxGI, u); g = texture(mxGI, u + vec3(1.0 / 3.0, 0.0, 0.0)); b = texture(mxGI, u + vec3(2.0 / 3.0, 0.0, 0.0));
}
vec3 mxGIEval(vec4 r, vec4 g, vec4 b, vec3 n){
  return max(vec3(r.x + dot(r.yzw, n), g.x + dot(g.yzw, n), b.x + dot(b.yzw, n)), 0.0);
}
`;

const CODE = /* glsl */`
// Procedural glyph: strokes on a 4x5 lattice.
float mxGlyph(vec2 f, float id){
  vec2 g = (f - vec2(0.14, 0.1)) / vec2(0.72, 0.8);
  if (g.x < 0.0 || g.y < 0.0 || g.x > 1.0 || g.y > 1.0) return 0.0;
  vec2 q = g * vec2(3.0, 4.0);
  vec2 c = floor(q), l = fract(q);
  float h = mxHash(c + id * 17.0);
  float h2 = mxHash(vec2(c.y, id * 3.1)), h3 = mxHash(vec2(c.x, id * 7.7));
  float w = 0.2;
  float hs = step(abs(l.y - 0.5), w) * step(0.55, h2 * 0.6 + h * 0.6);
  float vs = step(abs(l.x - 0.5), w) * step(0.6, h3 * 0.6 + h * 0.6);
  float dg = step(abs(l.x - l.y), w) * step(0.86, h);
  return max(max(hs, vs), dg);
}
vec3 mxCode(vec3 wp, vec3 n, float shade, float boost, float dist){
  vec3 an = abs(n);
  vec2 uv = an.y > max(an.x, an.z) ? wp.xz : (an.x > an.z ? vec2(wp.z, wp.y) : wp.xy);
  float sz = boost > 1.5 ? 0.035 : 0.11;
  sz *= exp2(floor(max(log2(dist / 14.0), 0.0)));
  vec2 p = uv / vec2(sz * 0.8, sz);
  vec2 cell = floor(p), f = fract(p);
  float colH = mxHash(vec2(cell.x, 3.7));
  float speed = 4.0 + colH * 10.0;
  float span = 18.0 + floor(colH * 30.0);
  float head = -mxTime * speed + colH * 100.0;
  float behind = mod(cell.y - head, span);
  float trail = pow(1.0 - behind / span, 2.2);
  float lead = 1.0 - step(1.0, behind);
  float tick = floor(mxTime * (1.0 + 6.0 * step(0.8, mxHash(cell))) + colH * 10.0);
  float id = floor(mxHash(cell + tick * 0.37) * 64.0);
  float px = length(fwidth(p));
  float gl = mix(mxGlyph(f, id), 0.3, smoothstep(0.25, 0.8, px));
  float e = (0.10 + 0.9 * trail) * (0.25 + shade * 1.6) * boost;
  vec3 c = vec3(0.05, 1.0, 0.22) * gl * e + vec3(0.6, 1.0, 0.7) * gl * lead * 1.5 * boost * (0.4 + shade);
  c += vec3(0.0, 0.05, 0.012) * shade * boost;
  return c;
}
`;

const PARS = /* glsl */`
#ifdef MX
#define MX_LIT
${COMMON}
${LIGHTS}
${GI}
${CODE}
#ifdef MX_REFL
uniform sampler2D mxRefl;
uniform mat4 mxReflMat;
#endif
#ifdef MX_SSR
uniform sampler2D mxHist;
uniform mat4 mxPrevVP;
#endif
float mxSunVis = 1.0;
vec3 mxWorldPos = vec3(0.0);
vec3 mxWorldN = vec3(0.0, 1.0, 0.0);
float mxReflK = 1.0;
float mxAmb = 1.0;
#endif
`;

// Soft cascaded shadows. Replaces getShadow for our cascades.
const SHADOW = /* glsl */`
#if defined(MX) && defined(MX_LIT) && defined(USE_SHADOWMAP) && NUM_DIR_LIGHT_SHADOWS > 0
float mxPcf(sampler2D sm, vec2 uv, float z, vec2 texel, float radius, float rot){
  float s = 0.0;
  #if MX_TAPS <= 1
  return texture2DCompare(sm, uv, z);
  #else
  float a = rot * 6.2831853;
  for (int i = 0; i < MX_TAPS; i++) {
    float r = sqrt((float(i) + 0.5) / float(MX_TAPS));
    float t = float(i) * 2.39996323 + a;
    s += texture2DCompare(sm, uv + vec2(cos(t), sin(t)) * r * radius * texel, z);
  }
  return s / float(MX_TAPS);
  #endif
}
float mxCascade(sampler2D sm, DirectionalLightShadow sh, vec4 coord, float rot, float scale, out float edge){
  vec3 c = coord.xyz / coord.w;
  vec2 e = abs(c.xy - 0.5) * 2.0;
  edge = max(e.x, e.y);
  if (edge >= 1.0 || c.z >= 1.0) { edge = 2.0; return 1.0; }
  vec2 texel = 1.0 / sh.shadowMapSize;
  float z = c.z + sh.shadowBias;
  float radius = sh.shadowRadius * scale;
  #if MX_TAPS >= 12
  // contact hardening: estimate blocker distance
  float bs = 0.0, bn = 0.0;
  for (int i = 0; i < 6; i++) {
    float t = float(i) * 2.39996323 + rot * 6.2831853;
    float d = unpackRGBAToDepth(texture2D(sm, c.xy + vec2(cos(t), sin(t)) * (float(i) + 1.0) * 1.6 * scale * texel));
    if (d < z) { bs += d; bn += 1.0; }
  }
  if (bn < 0.5) {
    // nothing found nearby; one centre tap keeps thin casters
    return mix(1.0, texture2DCompare(sm, c.xy, z), sh.shadowIntensity);
  }
  float pen = (z - bs / bn) * MX_CASC.x;
  radius = clamp(radius * (0.5 + pen * 1.5), 0.8, 9.0 * max(scale, 0.5));
  #endif
  return mix(1.0, mxPcf(sm, c.xy, z, texel, radius, rot), sh.shadowIntensity);
}
float mxSunShadow(){
  float rot = mxIgn(gl_FragCoord.xy + MX_LIGHTS.z);
  float edge, s = 1.0;
  s = mxCascade(directionalShadowMap[0], directionalLightShadows[0], vDirectionalShadowCoord[0], rot, 1.0, edge);
  #if NUM_DIR_LIGHT_SHADOWS > 1
  if (MX_SUN.w > 1.5 && edge > 0.85) {
    float e2; float s2 = mxCascade(directionalShadowMap[1], directionalLightShadows[1], vDirectionalShadowCoord[1], rot, 0.6, e2);
    #if NUM_DIR_LIGHT_SHADOWS > 2
    if (MX_SUN.w > 2.5 && e2 > 0.85) {
      float e3; float s3 = mxCascade(directionalShadowMap[2], directionalLightShadows[2], vDirectionalShadowCoord[2], rot, 0.4, e3);
      s3 = mix(s3, 1.0, smoothstep(0.85, 1.0, e3));
      s2 = mix(s2, s3, smoothstep(0.85, 1.0, e2)); e2 = 0.0;
    }
    #endif
    s2 = mix(s2, 1.0, smoothstep(0.85, 1.0, e2));
    s = mix(s, s2, smoothstep(0.85, 1.0, edge));
  }
  #else
  s = mix(s, 1.0, smoothstep(0.85, 1.0, edge));
  #endif
  return s;
}
#endif
`;

const DIRECT = /* glsl */`
#ifdef MX_LIT
#define MX_GEO
mxWorldPos = cameraPosition + transpose(mat3(viewMatrix)) * geometryPosition;
mxWorldN = inverseTransformDirection(geometryNormal, viewMatrix);
#if defined(RE_Direct)
{
  int cell = MX_LIGHTS.x > 0.5 ? mxCell(mxWorldPos) : -1;
  if (cell >= 0) {
    #ifdef STANDARD
    vec3 Rv = reflect(-geometryViewDir, geometryNormal);
    #endif
    int nt = int(MX_LIGHTS.y);
    bool more = true;
    for (int t = 0; t < 4; t++) {
      if (t >= nt || !more) break;
      vec4 ids = mxCellFetch(cell + t);
      for (int j = 0; j < 4; j++) {
        float fid = ids[j];
        if (fid < 0.5) { more = false; break; }
        int li = int(fid) - 1;
        vec4 A = mxLd(li, 0);
        vec3 Lw = A.xyz - mxWorldPos;
        float d2 = dot(Lw, Lw);
        if (d2 > A.w * A.w) continue;
        vec4 B = mxLd(li, 1), C = mxLd(li, 2), Dd = mxLd(li, 3);
        int flags = int(B.w + 0.5);
        #if defined(MX_CHAR)
        if ((flags & 8) != 0) continue;
        #else
        if ((flags & 4) != 0) continue;
        #endif
        vec3 L = Lw * inversesqrt(max(d2, 1e-6));
        float att = mxAtten(d2, A.w, Dd.y);
        if (C.w > -1.5) att *= smoothstep(C.w, Dd.x, dot(-L, C.xyz));
        if (att <= 0.0) continue;
        vec3 Lv = mat3(viewMatrix) * L;
        directLight.color = B.rgb * att;
        directLight.direction = Lv;
        directLight.visible = true;
        #ifdef STANDARD
        // representative point for sized sources widens highlights
        vec3 specL = Lv;
        if (Dd.y > 0.02) {
          vec3 Lvv = mat3(viewMatrix) * Lw;
          vec3 cr = dot(Lvv, Rv) * Rv - Lvv;
          specL = normalize(Lvv + cr * clamp(Dd.y / max(length(cr), 1e-4), 0.0, 1.0));
        }
        float nl = saturate(dot(geometryNormal, Lv));
        #ifdef MX_CHAR
        float wr = saturate((dot(geometryNormal, Lv) + 0.25) / 1.25);
        float dif = mix(nl, wr * wr, 0.6);
        #else
        float dif = nl;
        #endif
        #ifdef MX_BAKED
        if ((flags & 1) != 0) dif = 0.0;
        #endif
        reflectedLight.directDiffuse += directLight.color * dif * BRDF_Lambert(material.diffuseColor);
        if (nl > 0.0) {
          float r0 = material.roughness;
          float a0 = r0 * r0, a1 = saturate(a0 + Dd.y * 0.5 * inversesqrt(max(d2, 0.01)));
          material.roughness = sqrt(a1);
          vec3 sp = BRDF_GGX(specL, geometryViewDir, geometryNormal, material);
          material.roughness = r0;
          reflectedLight.directSpecular += min(sp * nl, vec3(40.0)) * directLight.color * Dd.z;
          #ifdef USE_CLEARCOAT
          clearcoatSpecularDirect += directLight.color * saturate(dot(geometryClearcoatNormal, Lv)) * BRDF_GGX_Clearcoat(specL, geometryViewDir, geometryClearcoatNormal, material);
          #endif
        }
        #ifdef USE_SHEEN
        sheenSpecularDirect += directLight.color * nl * BRDF_Sheen(Lv, geometryViewDir, geometryNormal, material.sheenColor, material.sheenRoughness);
        #endif
        #ifdef MX_SSS
        reflectedLight.directDiffuse += directLight.color * material.diffuseColor * mxSSS * (0.25 * saturate(0.5 - 0.5 * dot(geometryNormal, Lv)) + 0.5 * pow(saturate(dot(geometryViewDir, -Lv)), 4.0)) * RECIPROCAL_PI;
        #endif
        #else
        #ifdef MX_BAKED
        if ((flags & 1) != 0) continue;
        #endif
        RE_Direct(directLight, geometryPosition, geometryNormal, geometryViewDir, geometryClearcoatNormal, material, reflectedLight);
        #endif
      }
    }
  }
}
#endif
#endif
`;

const INDIRECT = /* glsl */`
#ifdef MX_GEO
{
  vec3 gN = inverseTransformDirection(nonPerturbedNormal, viewMatrix);
  float hemi = mxWorldN.y * 0.5 + 0.5;
  vec3 amb = mix(MX_AMB1.rgb, MX_AMB0.rgb, hemi);
  vec4 gr = vec4(0.0), gg = vec4(0.0), gb = vec4(0.0);
  bool useGI = MX_GI1.w > 0.5;
  vec3 irr = amb;
  if (useGI) {
    mxGIFetch(mxWorldPos + gN * MX_GI2.w, gr, gg, gb);
    irr = mxGIEval(gr, gg, gb, mxWorldN) * MX_GI0.w * MX_GI3.rgb + amb * MX_AMB0.w;
  }
  #if defined(USE_LIGHTMAP)
    vec3 lm = lightMapTexel.rgb * lightMapIntensity * MX_MISC.w * MX_TINT.rgb;
    #ifdef STANDARD
    // give flat bakes some response to the normal map
    float bumpK = clamp(1.0 + dot(mxWorldN - gN, normalize(vec3(0.3, 0.9, 0.3) + (useGI ? gg.yzw / max(gg.x, 1e-3) : vec3(0.0)))) * 0.8, 0.6, 1.4);
    lm *= bumpK;
    #endif
    irr = lm;
    irradiance = vec3(0.0);
  #elif defined(MX_VBAKE)
    irr = mxVBake * PI * MX_MISC.w * MX_TINT.rgb;
    irradiance = vec3(0.0);
  #endif
  irr *= mxAmb;

  #if defined(STANDARD)
    iblIrradiance = irr + irradiance;
    irradiance = vec3(0.0);
    #if defined(USE_ENVMAP) && defined(ENVMAP_TYPE_CUBE_UV)
    {
      vec3 R = inverseTransformDirection(reflect(-geometryViewDir, geometryNormal), viewMatrix);
      R = normalize(mix(R, mxWorldN, material.roughness * material.roughness));
      vec3 Rs = R;
      #ifndef MX_OWNENV
      if (MX_BOX0.w > 0.5) {
        vec3 rmax = (MX_BOX1.xyz - mxWorldPos) / R, rmin = (MX_BOX0.xyz - mxWorldPos) / R;
        vec3 fm = max(rmax, rmin);
        float fd = min(min(fm.x, fm.y), fm.z);
        if (fd > 0.0) Rs = normalize(mix(mxWorldPos + R * fd - MX_BOX2.xyz, R, material.roughness * 0.5));
      }
      #endif
      vec3 rad = textureCubeUV(envMap, envMapRotation * Rs, material.roughness).rgb * envMapIntensity;
      float norm = 1.0;
      #ifndef MX_OWNENV
      if (MX_BOX1.w > 0.0) {
        // scale probe radiance by local irradiance so dark corners do not mirror a bright room
        float local = mxLum(irr) * RECIPROCAL_PI;
        #if !defined(USE_LIGHTMAP) && !defined(MX_VBAKE)
        local += mxLum(reflectedLight.directDiffuse) / max(mxLum(material.diffuseColor), 0.05) * 0.5;
        if (useGI) local = max(local, mxLum(vec3(gr.x, gg.x, gb.x)) * MX_GI0.w * RECIPROCAL_PI);
        #endif
        norm = mix(1.0, clamp(local / max(MX_BOX2.w, 1e-4), 0.08, 2.5), MX_BOX1.w);
      }
      #endif
      rad *= norm;
      float horizon = saturate(1.0 + 1.2 * dot(R, gN));
      rad *= horizon * horizon;
      float onPlane = 0.0;
      #ifdef MX_REFL
      if (MX_REFL1.x > 0.0 && abs(dot(MX_REFL0.xyz, mxWorldPos) + MX_REFL0.w) < MX_REFL1.y && dot(gN, MX_REFL0.xyz) > 0.9) onPlane = 1.0;
      #endif
      #ifdef MX_SSR
      if (MX_MISC2.x > 0.0 && material.roughness < 0.35 && onPlane < 0.5) {
        vec4 ss = mxTraceSSR(mxWorldPos + gN * 0.03, R, material.roughness);
        rad = mix(rad, ss.rgb, ss.a * MX_MISC2.x * (1.0 - smoothstep(0.15, 0.35, material.roughness)));
      }
      #endif
      #ifdef MX_REFL
      if (MX_REFL1.x > 0.0) {
        float pd = abs(dot(MX_REFL0.xyz, mxWorldPos) + MX_REFL0.w);
        float facing = dot(gN, MX_REFL0.xyz);
        if (pd < MX_REFL1.y && facing > 0.9) {
          vec4 pc = mxReflMat * vec4(mxWorldPos, 1.0);
          vec2 ruv = pc.xy / pc.w;
          vec3 dn = (viewMatrix * vec4(mxWorldN - gN, 0.0)).xyz;
          ruv += dn.xy * MX_REFL1.z * vec2(1.0, 1.6) / (1.0 + pc.w * 0.05);
          float lod = material.roughness * MX_REFL1.w * 1.3;
          vec3 pr = textureLod(mxRefl, ruv, lod).rgb;
          #if MX_Q >= 3
          if (lod > 0.5) { // vertical streak, as on wet asphalt
            float st = lod * 0.006;
            pr = pr * 0.4 + 0.3 * textureLod(mxRefl, ruv + vec2(0.0, st), lod).rgb + 0.3 * textureLod(mxRefl, ruv - vec2(0.0, st), lod).rgb;
          }
          #endif
          vec2 ef = smoothstep(vec2(0.0), vec2(0.04), ruv) * smoothstep(vec2(0.0), vec2(0.04), 1.0 - ruv);
          float k = MX_REFL1.x * ef.x * ef.y * (1.0 - smoothstep(0.45, 0.8, material.roughness)) * mxReflK;
          rad = mix(rad, pr, k);
        }
      }
      #endif
      radiance = rad * mxAmb;
      #ifdef USE_CLEARCOAT
      clearcoatRadiance = textureCubeUV(envMap, envMapRotation * Rs, material.clearcoatRoughness).rgb * envMapIntensity * norm;
      #endif
    }
    #endif
    #ifdef MX_CHAR
    {
      // camera-relative key and rim, scaled to the light already on the character
      float here = mxLum(iblIrradiance) + mxLum(reflectedLight.directDiffuse) / max(mxLum(material.diffuseColor), 0.08);
      float lvl = clamp(here, MX_KEY1.w, MX_KEY1.w * 6.0);
      float kd = saturate((dot(geometryNormal, MX_KEY0.xyz) + MX_KEY0.w) / (1.0 + MX_KEY0.w));
      reflectedLight.directDiffuse += MX_KEY1.rgb * lvl * kd * kd * material.diffuseColor * RECIPROCAL_PI;
      float fr = pow(1.0 - saturate(dot(geometryNormal, geometryViewDir)), MX_RIM.w);
      float side = saturate(dot(geometryNormal, normalize(vec3(-MX_KEY0.x, 0.5, -0.6))) * 0.7 + 0.4);
      vec3 rimC = MX_RIM.rgb * lvl * fr * side;
      reflectedLight.directDiffuse += rimC * (material.diffuseColor * 0.6 + 0.04) * RECIPROCAL_PI * 2.0;
      reflectedLight.directSpecular += rimC * 0.02 * (1.0 - material.roughness * 0.6);
    }
    #endif
  #else
    irradiance += irr;
  #endif
}
#endif
`;

const SSR = /* glsl */`
#if defined(MX_LIT) && defined(MX_SSR)
// Trace against the previous frame. History alpha holds view depth.
vec4 mxTraceSSR(vec3 o, vec3 d, float rough){
  float stepL = 0.25 + 0.02 * length(o - cameraPosition);
  float t = stepL * (0.75 + 0.5 * mxIgn(gl_FragCoord.xy));
  float prevT = 0.0;
  for (int i = 0; i < MX_SSR; i++) {
    vec3 p = o + d * t;
    vec4 c = mxPrevVP * vec4(p, 1.0);
    if (c.w <= 0.0) break;
    vec2 uv = c.xy / c.w * 0.5 + 0.5;
    if (uv.x < 0.0 || uv.y < 0.0 || uv.x > 1.0 || uv.y > 1.0) break;
    float hz = textureLod(mxHist, uv, 0.0).a;
    float dz = c.w - hz;
    if (dz > 0.02 && dz < max(0.3, stepL * 1.2)) {
      float a = prevT, b = t;
      for (int k = 0; k < 5; k++) {
        float m = 0.5 * (a + b);
        vec4 cm = mxPrevVP * vec4(o + d * m, 1.0);
        vec2 um = cm.xy / cm.w * 0.5 + 0.5;
        if (cm.w > textureLod(mxHist, um, 0.0).a) { b = m; uv = um; } else a = m;
      }
      vec2 e = smoothstep(vec2(0.0), vec2(0.1), uv) * smoothstep(vec2(0.0), vec2(0.1), 1.0 - uv);
      float fade = e.x * e.y * (1.0 - smoothstep(0.6, 1.0, float(i) / float(MX_SSR)));
      return vec4(min(textureLod(mxHist, uv, 0.5 + rough * 10.0).rgb, vec3(12.0)), fade);
    }
    prevT = t; t += stepL; stepL *= 1.22;
  }
  return vec4(0.0);
}
#endif
`;

const OUT = /* glsl */`
#ifdef MX_GEO
#ifdef MX_PRE_OUT
MX_PRE_OUT
#endif
if (MX_TIME.w > 0.0) {
  float dist = length(vViewPosition);
  float facing = saturate(dot(geometryNormal, geometryViewDir));
  float sh = mxLum(outgoingLight) * MX_GI3.w;
  sh = sh / (1.0 + sh);
  #ifdef MX_CHAR
  vec3 cc = mxCode(mxWorldPos, mxWorldN, 0.35 + sh + (1.0 - facing) * 0.8, 2.6, dist);
  cc += vec3(0.05, 0.9, 0.25) * (0.12 + 0.5 * pow(1.0 - facing, 2.0)) ;
  #else
  vec3 cc = mxCode(mxWorldPos, inverseTransformDirection(nonPerturbedNormal, viewMatrix), 0.12 + sh * 1.5 + mxLum(totalEmissiveRadiance) * 0.5, 1.0, dist);
  #endif
  float rv = MX_TIME.w >= 0.999 ? 1.0 : smoothstep(0.0, 0.15, MX_TIME.w * 1.3 - mxHash(floor(mxWorldPos.xz * 6.0)) * 0.3 - clamp(dist / 60.0, 0.0, 0.8));
  outgoingLight = mix(outgoingLight, cc, rv);
}
outgoingLight = min(outgoingLight, vec3(200.0));
#endif
`;

let installed = false;
export function installChunks() {
  if (installed) return; installed = true;
  const C = THREE.ShaderChunk;
  const rep = (name, a, b) => { if (!C[name].includes(a)) { console.warn('gfx: chunk mismatch', name); return; } C[name] = C[name].replace(a, b); };

  C.lights_pars_begin += PARS + SSR;
  C.shadowmap_pars_fragment += SHADOW;

  // Sun: cascade selection replaces the stock lookup for light 0; helper cascades add no light.
  const stock = 'directLight.color *= ( directLight.visible && receiveShadow ) ? getShadow( directionalShadowMap[ i ], directionalLightShadow.shadowMapSize, directionalLightShadow.shadowIntensity, directionalLightShadow.shadowBias, directionalLightShadow.shadowRadius, vDirectionalShadowCoord[ i ] ) : 1.0;';
  rep('lights_fragment_begin', stock, `
#if defined(MX_LIT)
  #if UNROLLED_LOOP_INDEX == 0
  #ifdef MX_SSS
  mxSunVis = receiveShadow ? mxSunShadow() : 1.0;
  #else
  mxSunVis = (receiveShadow && dot(geometryNormal, directLight.direction) > -0.1) ? mxSunShadow() : 1.0;
  #endif
  if (MX_SUN.w < 0.5) { mxSunVis = 1.0; ${stock} } else
  directLight.color *= mxSunVis;
  #else
  if (float(UNROLLED_LOOP_INDEX) >= MX_SUN.w) { ${stock} }
  #endif
#else
  ${stock}
#endif`);
  const dl = 'getDirectionalLightInfo( directionalLight, directLight );';
  rep('lights_fragment_begin', dl, `${dl}
#if defined(MX_LIT) && defined(MX_SUNBAKED) && UNROLLED_LOOP_INDEX == 0
  vec3 mxSunKeep = reflectedLight.directDiffuse;
#endif`);
  const reDir = /(getDirectionalLightInfo[\s\S]*?)RE_Direct\( directLight, geometryPosition, geometryNormal, geometryViewDir, geometryClearcoatNormal, material, reflectedLight \);/;
  C.lights_fragment_begin = C.lights_fragment_begin.replace(reDir, `$1
#if defined(MX_LIT) && UNROLLED_LOOP_INDEX > 0
  if (float(UNROLLED_LOOP_INDEX) < MX_SUN.w) directLight.color = vec3(0.0); else
#endif
  RE_Direct( directLight, geometryPosition, geometryNormal, geometryViewDir, geometryClearcoatNormal, material, reflectedLight );
#if defined(MX_LIT) && defined(MX_SUNBAKED) && UNROLLED_LOOP_INDEX == 0
  reflectedLight.directDiffuse = mxSunKeep;
#endif
#if defined(MX_LIT) && defined(MX_SSS) && UNROLLED_LOOP_INDEX == 0
  reflectedLight.directDiffuse += directLight.color * material.diffuseColor * mxSSS * 0.4 * pow(saturate(dot(geometryViewDir, -directLight.direction)), 3.0) * RECIPROCAL_PI;
#endif`);
  rep('lights_fragment_begin', '#if defined( RE_IndirectDiffuse )', DIRECT + '\n#if defined( RE_IndirectDiffuse )');
  C.lights_fragment_maps += INDIRECT;
  C.opaque_fragment = OUT + C.opaque_fragment;

  // Fog
  C.fog_pars_vertex += '\n#if defined(MX) && defined(USE_FOG)\nvarying vec3 vMxFogW;\n#endif\n';
  C.fog_vertex += '\n#if defined(MX) && defined(USE_FOG)\nvMxFogW = cameraPosition + transpose(mat3(viewMatrix)) * mvPosition.xyz;\n#endif\n';
  C.fog_pars_fragment += `\n#if defined(MX) && defined(USE_FOG)\nvarying vec3 vMxFogW;\n${COMMON}\n#define MX_FOG_ON\n#endif\n`;
  C.fog_fragment = `#if defined(MX_FOG_ON)
  { vec4 fg = mxFog(vMxFogW);
  #ifdef MX_ADDITIVE
  gl_FragColor.rgb *= 1.0 - fg.a;
  #else
  gl_FragColor.rgb = mix(gl_FragColor.rgb, fg.rgb * (1.0 - MX_TIME.w), fg.a);
  #endif
  }
#else
${C.fog_fragment}
#endif`;
}
export { LIGHTS as LIGHTS_GLSL, GI as GI_GLSL, CODE as CODE_GLSL };
