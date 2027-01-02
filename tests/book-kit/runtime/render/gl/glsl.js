// The kit lighting library in GLSL. World space, linear HDR, three.js light units.
// Public names are documented in render/README.md; kit_* internals may change.

// Slots of the shared vec4 uniform array.
export const G = {
  TIME: 0,    // time, frame noise offset, exposure, loop guard (0)
  WEATHER: 1, // wind xyz, wet
  WEATHER2: 2,// snow, rain, indoor, groundY
  SUN: 3,     // dir xyz, cascade count
  SUNC: 4,    // rgb*intensity, shadow strength
  SUN2: 5, SUN2C: 6, // second sun dir + angular radius; rgb + shadow range
  SH0: 7, SH1: 8, SH2: 9, SH3: 10, // ambient L1; w of SH0 = fill over volume, SH1.w = ambient gain
  GRID: 11,   // origin xyz, cell size
  GRIDN: 12,  // dims xyz, texels per cell
  LIGHTS: 13, // count, cluster base, direct mode (1 = loop all), max per cell
  VOL0: 14,   // min xyz, intensity
  VOL1: 15,   // 1/extent xyz, enabled
  VOL2: 16,   // dims xyz, normal offset
  VOL3: 17,   // 1/fade, has sun, mean level, margin
  ENV: 18,    // intensity, probe count, rotation, levels-1
  ENV2: 19,   // slot stride v, normalise, sky mean radiance, atlas on
  FOG0: 20,   // density, height, falloff, start
  FOG1: 21,   // rgb, max
  FOG2: 22,   // sun inscatter rgb, exponent
  FOG3: 23,   // aerial, enabled, 0, 0
  REFL0: 24,  // plane normal, d
  REFL1: 25,  // strength, tolerance, distortion, max lod
  SCREEN: 26, // 1/w, 1/h, near, far
  SCREEN2: 27,// ao on, contact on, ssr strength, scene buffers valid
  CHAR: 28,   // rim, fill, light limit (1/limit), min level
  CHARKEY: 29,// fill dir xyz (world), close-up boost
  MISC: 30,   // output mode (0 hdr, 1 tonemap), debug view, specular limit, pass kind
  CONTACT: 31,// contact light index, occlusion on unshadowed lights, glow gain, 0
  SUNMASK: 32,// strength, on, 0, 0
  CUT0: 33,   // cutaway target xyz, radius
  CUT1: 34,   // amount, softness, margin, floor y
  CUT2: 35,   // eye xyz, near
  REFL2: 36,  // stretch, blur, 0, 0
  COUNT: 37,
};
export const DATA_W = 256, LIGHT_TEXELS = 6, MAX_LIGHTS = 128;
export const SHADOW_BASE = MAX_LIGHTS * LIGHT_TEXELS, SHADOW_TEXELS = 6, MAX_SHADOW_TILES = 40, MAX_CASCADES = 4;
export const OBJ_BASE = SHADOW_BASE + MAX_SHADOW_TILES * SHADOW_TEXELS, OBJ_TEXELS = 14, MAX_OBJ = 96;
export const PROBE_BASE = OBJ_BASE + OBJ_TEXELS * MAX_OBJ, PROBE_TEXELS = 4, MAX_PROBES = 8;
export const CLUSTER_BASE = Math.ceil((PROBE_BASE + MAX_PROBES * PROBE_TEXELS) / DATA_W) * DATA_W;
export const ENV_LEVELS = 6;

const defs = Object.entries(G).filter(([k]) => k !== 'COUNT').map(([k, v]) => `#define KG_${k} kitG[${v}]`).join('\n');

export const COMMON = /* glsl */`
#ifndef KIT_COMMON
#define KIT_COMMON
#ifndef KIT_Q
#define KIT_Q 3
#endif
#define KIT_PI 3.14159265
#define KIT_INV_PI 0.31830989
#define KIT_SUN 0
#define KIT_POINT 1
#define KIT_SPOT 2
#define KIT_AREA 3
#define KIT_KEY 4
uniform vec4 kitG[${G.COUNT}];
${defs}
#define KIT_N(n) ((n) + int(KG_TIME.w))
float kitSat(float x){ return clamp(x, 0.0, 1.0); }
float kitLum(vec3 c){ return dot(c, vec3(0.2126, 0.7152, 0.0722)); }
vec3 kitNorm(vec3 v){ float l = dot(v, v); return l > 1e-12 ? v * inversesqrt(l) : vec3(0.0, 1.0, 0.0); }
float kitTime(){ return KG_TIME.x; }
float kitExposure(){ return KG_TIME.z; }
vec3 kitWind(){ return KG_WEATHER.xyz; }
float kitWet(){ return KG_WEATHER.w; }
float kitSnow(){ return KG_WEATHER2.x; }
float kitRain(){ return KG_WEATHER2.y; }
vec3 kitSunDir(){ return KG_SUN.xyz; }
vec3 kitSunColor(){ return KG_SUNC.rgb; }
vec3 kitSH(vec3 c0, vec3 cx, vec3 cy, vec3 cz, vec3 n){ return max(c0 + cx * n.x + cy * n.y + cz * n.z, 0.0); }
float kitIGN(vec2 p){ return fract(52.9829189 * fract(dot(p, vec2(0.06711056, 0.00583715)))); }

uniform highp sampler2D kitData;
vec4 kitFetch(int i){ return texelFetch(kitData, ivec2(i & ${DATA_W - 1}, i >> 8), 0); }

#ifdef KIT_VOLUME
uniform highp sampler3D kitVol;
#endif
// Per-draw: x = object sample slot + 1, y = flags (1 character, 2 no receive, 4 cutaway, 8 never cut)
uniform vec4 kitObj;
int kit_obj = 0; int kit_flags = 0; bool kit_char = false; bool kit_objLive = false; bool kit_recv = true;
vec4 kit_o0 = vec4(0.0); // sun, spec, key count, flags
void kit_begin(){
  kit_obj = int(kitObj.x + 0.5);
  int f = int(kitObj.y + 0.5); kit_flags = f;
  kit_char = (f & 1) != 0; kit_recv = (f & 2) == 0;
  #ifdef KIT_CHAR
  kit_char = true;
  #endif
  if (kit_obj > 0) { kit_obj = ${OBJ_BASE} + (kit_obj - 1) * ${OBJ_TEXELS}; kit_o0 = kitFetch(kit_obj + 4); kit_objLive = kit_o0.w > 0.5; }
}

vec3 kitAmbientE(vec3 n){ return kitSH(KG_SH0.rgb, KG_SH1.rgb, KG_SH2.rgb, KG_SH3.rgb, n); }
float kit_skyVis = 1.0; float kit_volSun = 1.0; float kit_inVol = 0.0;
vec3 kit_vc0 = vec3(0.0), kit_vcx = vec3(0.0), kit_vcy = vec3(0.0), kit_vcz = vec3(0.0);
// Loads the L1 field at P into kit_vc*.
void kit_loadField(vec3 P){
  kit_vc0 = KG_SH0.rgb; kit_vcx = KG_SH1.rgb; kit_vcy = KG_SH2.rgb; kit_vcz = KG_SH3.rgb;
  kit_skyVis = 1.0; kit_volSun = 1.0; kit_inVol = 0.0;
  #ifdef KIT_VOLUME
  if (KG_VOL1.w > 0.5) {
    vec3 u = (P - KG_VOL0.xyz) * KG_VOL1.xyz;
    vec3 dim = KG_VOL2.xyz;
    vec3 out3 = max(max(-u, u - 1.0), 0.0) / KG_VOL1.xyz;
    float w = 1.0 - kitSat((max(out3.x, max(out3.y, out3.z)) - KG_VOL3.w) * KG_VOL3.x);
    if (w > 0.0) {
      vec3 t = (kitSat3(u) * (dim - 1.0) + 0.5) / dim; t.x *= 0.25;
      vec4 r = textureLod(kitVol, t, 0.0), g = textureLod(kitVol, t + vec3(0.25, 0.0, 0.0), 0.0), b = textureLod(kitVol, t + vec3(0.5, 0.0, 0.0), 0.0), v = textureLod(kitVol, t + vec3(0.75, 0.0, 0.0), 0.0);
      float k = KG_VOL0.w, fill = KG_SH0.w;
      kit_vc0 = mix(kit_vc0, vec3(r.x, g.x, b.x) * k + kit_vc0 * fill, w);
      kit_vcx = mix(kit_vcx, vec3(r.y, g.y, b.y) * k + kit_vcx * fill, w);
      kit_vcy = mix(kit_vcy, vec3(r.z, g.z, b.z) * k + kit_vcy * fill, w);
      kit_vcz = mix(kit_vcz, vec3(r.w, g.w, b.w) * k + kit_vcz * fill, w);
      kit_skyVis = mix(1.0, v.x, w); kit_volSun = mix(1.0, v.y, w); kit_inVol = w;
    }
  }
  #endif
  if (kit_obj > 0 && !kit_objLive) {
    kit_vc0 = kitFetch(kit_obj).rgb; kit_vcx = kitFetch(kit_obj + 1).rgb; kit_vcy = kitFetch(kit_obj + 2).rgb; kit_vcz = kitFetch(kit_obj + 3).rgb;
    kit_inVol = 1.0;
  }
}
// Geomerics' reconstruction keeps strongly directional L1 light from clipping to black on the far side.
vec3 kit_field(vec3 n){
  vec3 lin = kitSH(kit_vc0, kit_vcx, kit_vcy, kit_vcz, n);
  #if KIT_Q > 0
  float r0 = kitLum(kit_vc0); vec3 r1 = 0.5 * vec3(kitLum(kit_vcx), kitLum(kit_vcy), kitLum(kit_vcz)); float l1 = length(r1);
  if (r0 > 1e-5 && l1 > r0 * 0.05) {
    float t = min(l1 / r0, 0.95), q = 0.5 + 0.5 * dot(r1 / l1, n), p = 1.0 + 2.0 * t, a = (1.0 - t) / (1.0 + t);
    float g = r0 * (a + (1.0 - a) * (p + 1.0) * pow(max(q, 1e-4), p)), ll = kitLum(lin);
    vec3 hue = mix(kit_vc0 / r0, lin / max(ll, 1e-5), kitSat(ll / (r0 * 0.5)));
    return mix(lin, hue * g, kit_inVol);
  }
  #endif
  return lin;
}
vec3 kit_fieldDir(){ return vec3(kitLum(kit_vcx), kitLum(kit_vcy), kitLum(kit_vcz)) / max(2.0 * kitLum(kit_vc0), 1e-4); }
vec3 kitIrradiance(vec3 P, vec3 N){ kit_loadField(P); return kit_field(N); }
float kitSkyVis(vec3 P){ kit_loadField(P); return kit_skyVis; }

float kitGlow(){ return KG_CONTACT.z; }
// Share of a surface left visible by the camera cutaway (1 = untouched). Mirrors cutawayAt() in core/view.js.
float kitCutaway(vec3 P){
  if (KG_CUT1.x <= 0.0) return 1.0;
  vec3 a = KG_CUT0.xyz - KG_CUT2.xyz, q = P - KG_CUT2.xyz; float len = max(length(a), 1e-4); a /= len;
  float t = dot(q, a), cut = 0.0;
  if (t > 0.0 && t < len) {
    float R = KG_CUT0.w * max(t / len, 0.15), r = length(q - a * t);
    cut = (1.0 - smoothstep(R * (1.0 - KG_CUT1.y), R, r)) * (1.0 - smoothstep(len - KG_CUT1.z * 2.0, len - KG_CUT1.z * 0.5, t));
    cut *= smoothstep(KG_CUT1.w, KG_CUT1.w + 0.3, P.y);
  }
  if (KG_CUT2.w > 0.0) cut = max(cut, 1.0 - smoothstep(KG_CUT2.w * 0.5, KG_CUT2.w, length(q)));
  return 1.0 - cut * KG_CUT1.x;
}

// ---- local lights
int kit_cell = -1; int kit_nLocal = 0; int kit_nKeys = 0;
int kitLightCount(vec3 P){
  kit_nKeys = (kit_obj > 0 && !kit_objLive) ? int(kit_o0.z + 0.5) : 0;
  kit_nLocal = 0; kit_cell = -1;
  int total = int(KG_LIGHTS.x + 0.5);
  if (total > 0) {
    if (KG_LIGHTS.z > 0.5) kit_nLocal = total;
    else {
      vec3 c = floor((P - KG_GRID.xyz) / KG_GRID.w);
      if (all(greaterThanEqual(c, vec3(0.0))) && all(lessThan(c, KG_GRIDN.xyz))) {
        ivec3 ic = ivec3(c), n = ivec3(KG_GRIDN.xyz);
        kit_cell = ${CLUSTER_BASE} + (ic.x + n.x * (ic.z + n.z * ic.y)) * int(KG_GRIDN.w);
        kit_nLocal = int(KG_GRIDN.w) * 4;
      }
    }
  }
  return kit_nKeys + kit_nLocal;
}
int kit_lightIndex(int i){
  if (kit_cell < 0) return i;
  vec4 q = kitFetch(kit_cell + (i >> 2));
  return int(q[i & 3] + 0.5) - 1;
}
float kitAtten(float d2, float range, float radius, float decay){
  float r2 = d2 / max(range * range, 1e-6);
  float w = kitSat(1.0 - r2 * r2);
  float q = max(d2, radius * radius + 0.01);
  return w * w / (decay == 2.0 ? q : pow(q, decay * 0.5));
}
#endif
`.replace('kitSat3(u)', 'clamp(u, 0.0, 1.0)');

const STRUCTS = /* glsl */`
struct KitSurface {
  vec3 P; vec3 N; vec3 Ng; vec3 V;
  vec3 albedo; float rough; float metal; float ao; float alpha; float specular;
  vec3 emissive; float sunVis; float thickness;
  vec3 bakeE; vec3 bakeD; float baked;
  vec4 custom0; vec4 custom1;
};
struct KitLight { vec3 L; vec3 color; vec3 unshadowed; float shadow; float dist; float radius; float diffuse; float specular; int type; };
struct KitIndirect { vec3 E; vec3 radiance; vec3 R; vec3 dir; float ao; float specOcc; };
`;

const LIGHTFN = /* glsl */`
vec3 kit_lightPos = vec3(0.0); int kit_lightId = -1; int kit_lightFlags = 0; int kit_shadowTile = -1;
float kit_bakedHere = 0.0; vec3 kit_bakeE = vec3(0.0); vec3 kit_Ng = vec3(0.0, 1.0, 0.0);
KitLight kit_noLight(){ return KitLight(vec3(0.0, 1.0, 0.0), vec3(0.0), vec3(0.0), 1.0, 1e4, 0.0, 1.0, 1.0, KIT_POINT); }

// Unshadowed evaluation of light record li.
bool kit_evalLight(int li, vec3 P, out KitLight l){
  l = kit_noLight();
  int b = li * ${LIGHT_TEXELS};
  vec4 A = kitFetch(b), B = kitFetch(b + 1), C = kitFetch(b + 2), D = kitFetch(b + 3), E = kitFetch(b + 4);
  int flags = int(B.w + 0.5);
  int type = flags & 7;
  if ((flags & (kit_char ? 32 : 16)) != 0) return false;
  vec3 lp = A.xyz;
  if (type == 5) { // tube
    vec3 ax = kitFetch(b + 5).xyz; float h = length(ax);
    vec3 an = ax / max(h, 1e-4);
    lp += an * clamp(dot(P - lp, an), -h, h);
  }
  vec3 d = lp - P; float d2 = dot(d, d);
  if (d2 >= A.w * A.w) return false;
  float att = kitAtten(d2, A.w, D.y, E.x);
  l.dist = sqrt(max(d2, 1e-8)); l.L = d / l.dist;
  if (type == 2) att *= smoothstep(C.w, max(D.x, C.w + 1e-4), dot(-l.L, C.xyz));
  else if (type == 3) att *= kitSat(dot(-l.L, C.xyz));
  if (att <= 0.0) return false;
  l.type = type == 5 ? KIT_AREA : type;
  l.radius = D.y; l.specular = D.z; l.diffuse = E.y;
  l.unshadowed = B.rgb * att; l.color = l.unshadowed;
  kit_lightPos = lp; kit_lightId = li; kit_lightFlags = flags; kit_shadowTile = int(D.w + 0.5) - 1;
  if ((flags & 8) != 0) {
    if (kit_obj > 0 && !kit_objLive) return false;
    if (kit_bakedHere > 0.5) {
      l.diffuse = 0.0;
      // only where the bake says this light arrives
      l.specular *= kitSat(kitLum(kit_bakeE) / max(kitLum(l.color) * max(dot(kit_Ng, l.L), 0.25), 1e-4));
    }
  }
  return true;
}
bool kit_evalKey(int i, out KitLight l){
  l = kit_noLight();
  vec4 d = kitFetch(kit_obj + 6 + i * 2), c = kitFetch(kit_obj + 7 + i * 2);
  l.L = d.xyz; l.color = c.rgb; l.unshadowed = c.rgb; l.type = KIT_KEY; l.dist = 4.0; l.radius = 0.3;
  kit_lightId = -1; kit_shadowTile = -1; kit_lightFlags = 0;
  return true;
}
vec3 kitLightSum(vec3 P){
  int n = kitLightCount(P); vec3 s = vec3(0.0); KitLight l;
  for (int i = 0; i < KIT_N(20); i++) {
    if (i >= n) break;
    if (i < kit_nKeys) { kit_evalKey(i, l); s += l.color; continue; }
    int li = kit_lightIndex(i - kit_nKeys); if (li < 0) break;
    if (kit_evalLight(li, P, l)) s += l.color * l.diffuse;
  }
  return s;
}
`;

const SHADOWS = /* glsl */`
#ifdef KIT_SHADOWS
uniform highp sampler2DShadow kitShadowMap;
vec3 kit_shCoord(int t, vec3 P){
  int o = ${SHADOW_BASE} + t * ${SHADOW_TEXELS};
  vec4 c = mat4(kitFetch(o), kitFetch(o + 1), kitFetch(o + 2), kitFetch(o + 3)) * vec4(P, 1.0);
  return c.w > 0.0 ? c.xyz / c.w : vec3(-1.0);
}
float kit_pcf(int t, vec3 c, float noise, int taps, float spread){
  int o = ${SHADOW_BASE} + t * ${SHADOW_TEXELS};
  vec4 r = kitFetch(o + 4), p = kitFetch(o + 5);
  float z = c.z - p.x, rad = p.z * spread;
  vec2 lo = vec2(p.w), hi = vec2(1.0 - p.w);
  #if KIT_TAPS <= 1
  return texture(kitShadowMap, vec3(r.xy + clamp(c.xy, lo, hi) * r.zw, z));
  #else
  float a = noise * 6.2831853; vec2 d = vec2(cos(a), sin(a));
  const mat2 turn = mat2(-0.7373688, 0.6754903, -0.6754903, -0.7373688);
  float s = 0.0, inv = 1.0 / float(taps);
  for (int i = 0; i < taps; i++) {
    float k = sqrt((float(i) + 0.5) * inv) * rad;
    s += texture(kitShadowMap, vec3(r.xy + clamp(c.xy + d * k, lo, hi) * r.zw, z));
    d = turn * d;
  }
  return s * inv;
  #endif
}
#endif
`;

export const VERTEX_LIB = COMMON + STRUCTS + LIGHTFN + /* glsl */`
float kitSunShadow(vec3 P, vec3 N){ return 1.0; }
`;

const FRAG = /* glsl */`
float kitNoise(){ return kitIGN(gl_FragCoord.xy + KG_TIME.y * 5.588238); }
// Discards fragments the cutaway removes. Built-in and lit() materials call it themselves.
void kitApplyCutaway(vec3 P){
  if ((kit_flags & 4) == 0 || KG_CUT1.x <= 0.0) return;
  float v = kitCutaway(P);
  if (v < 1.0 && v <= kitIGN(gl_FragCoord.xy * 1.0 + 31.0 + KG_TIME.y * 5.588238)) discard;
}
vec2 kitScreenUv(){ return gl_FragCoord.xy * KG_SCREEN.xy; }
float kitViewDepth(vec3 P){ return -(viewMatrix * vec4(P, 1.0)).z; }
${SHADOWS}
#ifdef KIT_SUNMASK
uniform sampler2D kitSunMaskTex; uniform mat4 kitSunMaskMat;
#endif
float kit_cascade = -1.0;
// x = visibility, y = coverage by cascades
vec2 kit_sunShadow2(vec3 P, vec3 N){
  vec2 res = vec2(1.0, 0.0);
  #ifdef KIT_SHADOWS
  int cnt = int(KG_SUN.w + 0.5);
  if (cnt > 0) {
    float noise = kitNoise(), acc = 0.0, left = 1.0;
    for (int i = 0; i < KIT_N(${MAX_CASCADES}); i++) {
      if (i >= cnt) break;
      float nb = kitFetch(${SHADOW_BASE} + i * ${SHADOW_TEXELS} + 5).y;
      float slope = 1.0 - kitSat(dot(N, KG_SUN.xyz));
      vec3 c = kit_shCoord(i, P + N * nb * (0.6 + slope));
      vec2 e = abs(c.xy - 0.5) * 2.0; float edge = max(e.x, e.y);
      if (edge >= 0.98 || c.z >= 1.0 || c.z <= 0.0) continue;
      if (kit_cascade < 0.0) kit_cascade = float(i);
      float w = left * (1.0 - smoothstep(0.8, 0.98, edge));
      acc += w * kit_pcf(i, c, noise, KIT_N(KIT_TAPS), 1.0);
      left -= w;
      if (left < 0.02) break;
    }
    res = vec2(acc + left, 1.0 - left);
    res.x = mix(1.0, res.x, KG_SUNC.w);
  }
  #endif
  return res;
}
float kit_sunMask(vec3 P){
  #ifdef KIT_SUNMASK
  vec4 m = kitSunMaskMat * vec4(P, 1.0);
  return mix(1.0, textureLod(kitSunMaskTex, m.xy, 0.0).r, KG_SUNMASK.x);
  #else
  return 1.0;
  #endif
}
float kitSunShadow(vec3 P, vec3 N){ return kit_sunShadow2(P, N).x * kit_sunMask(P); }

// ---- screen-space terms, reprojected from the last frame
vec4 kit_scr = vec4(1.0, 1.0, 1.0, 0.0);
#ifdef KIT_SCREEN
uniform sampler2D kitScreenTex; uniform mat4 kitPrevVP;
void kit_loadScreen(vec3 P){
  if (KG_SCREEN2.x + KG_SCREEN2.y <= 0.0) return;
  vec4 c = kitPrevVP * vec4(P, 1.0);
  if (c.w <= 0.0) return;
  vec2 uv = c.xy / c.w * 0.5 + 0.5;
  if (any(lessThan(uv, vec2(0.0))) || any(greaterThan(uv, vec2(1.0)))) return;
  vec4 s = textureLod(kitScreenTex, uv, 0.0);
  float ok = 1.0 - smoothstep(0.03, 0.1, abs(s.a - c.w) / c.w);
  kit_scr = vec4(mix(vec3(1.0), s.rgb, ok), ok);
}
#endif

KitLight kitSun(vec3 P, vec3 N){
  KitLight l = kit_noLight();
  l.type = KIT_SUN; l.L = KG_SUN.xyz; l.unshadowed = KG_SUNC.rgb * kit_sunMask(P); l.radius = 0.0;
  float far = kit_obj > 0 ? kit_o0.x : (KG_VOL3.y > 0.5 ? kit_volSun : 1.0);
  vec2 s = kit_recv ? kit_sunShadow2(P, N) : vec2(1.0);
  // beyond the cascades fall back to the baked or per-object visibility
  l.shadow = kit_recv ? clamp(s.x - (1.0 - s.y) * (1.0 - far), 0.0, 1.0) : 1.0;
  #ifdef KIT_SCREEN
  if (kit_recv) l.shadow = min(l.shadow, kit_scr.g);
  #endif
  l.color = l.unshadowed * l.shadow;
  return l;
}

float kit_localShadow(int t, vec3 P, vec3 N, float dist){
  #ifdef KIT_SHADOWS
  if ((kit_lightFlags & 64) != 0) { // six faces
    vec3 d = P - kit_lightPos, a = abs(d);
    t += a.x >= a.y && a.x >= a.z ? (d.x > 0.0 ? 0 : 1) : a.y >= a.z ? (d.y > 0.0 ? 2 : 3) : (d.z > 0.0 ? 4 : 5);
  }
  float nb = kitFetch(${SHADOW_BASE} + t * ${SHADOW_TEXELS} + 5).y;
  vec3 c = kit_shCoord(t, P + N * nb * dist);
  if (c.x <= 0.0 || c.y <= 0.0 || c.x >= 1.0 || c.y >= 1.0 || c.z >= 1.0) return 1.0;
  return kit_pcf(t, c, kitNoise(), KIT_N(KIT_TAPS > 8 ? 8 : 4), 1.0);
  #else
  return 1.0;
  #endif
}

bool kitGetLight(int i, vec3 P, vec3 N, out KitLight l){
  if (i < kit_nKeys) return kit_evalKey(i, l);
  int li = kit_lightIndex(i - kit_nKeys);
  l = kit_noLight();
  if (li < 0) { l.type = -1; return false; }
  if (!kit_evalLight(li, P, l)) return false;
  #ifndef KIT_BACKLIGHT
  if (dot(N, l.L) <= -0.05 && dot(kit_Ng, l.L) <= 0.0) return false;
  #endif
  if (kit_shadowTile >= 0 && kit_recv) l.shadow = kit_localShadow(kit_shadowTile, P, kit_Ng, l.dist);
  #ifdef KIT_SCREEN
  else if (kit_recv) {
    // Lights without a shadow map still darken in creases, less so close to the source.
    l.shadow = mix(1.0, kit_scr.r, KG_CONTACT.y * smoothstep(0.3, 1.5, l.dist));
    if (float(li) == KG_CONTACT.x) l.shadow = min(l.shadow, kit_scr.b);
  }
  #endif
  l.color = l.unshadowed * l.shadow;
  return l.shadow > 0.001;
}

// ---- environment
#ifdef KIT_ENV
uniform sampler2D kitEnvTex; uniform vec4 kitEnvL[${ENV_LEVELS}];
vec3 kit_envTap(float slot, vec2 uv, float lv){
  vec4 r = kitEnvL[int(lv)];
  return textureLod(kitEnvTex, vec2(r.x + uv.x * r.z, r.y + slot * KG_ENV2.x + uv.y * r.w), 0.0).rgb;
}
vec3 kit_envAt(float slot, vec3 R, float rough){
  vec2 uv = vec2(atan(R.z, R.x + 1e-7) * 0.15915494 + 0.5, asin(clamp(R.y, -1.0, 1.0)) * KIT_INV_PI + 0.5);
  float f = kitSat(rough) * KG_ENV.w;
  #if KIT_Q <= 1
  return kit_envTap(slot, uv, floor(f + 0.5));
  #else
  float a = floor(f); return mix(kit_envTap(slot, uv, a), kit_envTap(slot, uv, min(a + 1.0, KG_ENV.w)), f - a);
  #endif
}
#endif
vec3 kit_rotY(vec3 d, float a){ float c = cos(a), s = sin(a); return vec3(c * d.x - s * d.z, d.y, s * d.x + c * d.z); }
vec3 kit_fieldRad(vec3 R, float rough){
  float k = mix(1.5, 1.0, rough);
  return max(kit_vc0 + k * (kit_vcx * R.x + kit_vcy * R.y + kit_vcz * R.z), 0.0) * KIT_INV_PI;
}
vec3 kitEnv(vec3 R, float rough){
  #ifdef KIT_ENV
  return kit_envAt(0.0, kit_rotY(R, KG_ENV.z), rough) * KG_ENV.x;
  #else
  return max(KG_SH0.rgb + 1.5 * (KG_SH1.rgb * R.x + KG_SH2.rgb * R.y + KG_SH3.rgb * R.z), 0.0) * KIT_INV_PI;
  #endif
}
float kit_probeW = 0.0; float kit_probeRef = 0.0;
vec3 kitReflection(vec3 P, vec3 R, float rough){
  kit_probeW = 0.0; kit_probeRef = KG_ENV2.z;
  #ifdef KIT_ENV
  int n = int(KG_ENV.y + 0.5);
  vec3 acc = vec3(0.0); float left = 1.0, ref = 0.0;
  for (int i = 0; i < KIT_N(${MAX_PROBES}); i++) {
    if (i >= n || left < 0.02) break;
    int o = ${PROBE_BASE} + i * ${PROBE_TEXELS};
    vec4 pp = kitFetch(o), lo = kitFetch(o + 1), hi = kitFetch(o + 2), ex = kitFetch(o + 3);
    vec3 din = min(P - lo.xyz, hi.xyz - P);
    float inside = min(din.x, min(din.y, din.z));
    float w = kitSat(inside / max(lo.w, 1e-3) + 1.0);
    if (ex.z > 0.5) w = kitSat(1.0 - length(P - pp.xyz) / ex.w) ;
    if (w <= 0.0) continue;
    w *= left;
    vec3 d = R;
    if (hi.w > 0.5) {
      vec3 Rs = R + vec3(equal(R, vec3(0.0))) * 1e-5;
      vec3 t3 = max((hi.xyz - P) / Rs, (lo.xyz - P) / Rs);
      float t = max(min(t3.x, min(t3.y, t3.z)), 0.0);
      d = kitNorm(mix(kitNorm(P + R * t - pp.xyz), R, rough * rough * 0.5));
    }
    acc += kit_envAt(pp.w, d, rough) * ex.x * w; ref += ex.y * ex.x * w; left -= w;
  }
  kit_probeW = 1.0 - left; kit_probeRef = ref + KG_ENV2.z * KG_ENV.x * left;
  return left > 0.02 ? acc + kitEnv(R, rough) * left : acc / max(1.0 - left, 1e-3);
  #else
  return kit_fieldRad(R, rough);
  #endif
}

#ifdef KIT_PLANAR
uniform sampler2D kitReflTex; uniform mat4 kitReflMat;
#endif
vec4 kitPlanarReflection(vec3 P, vec3 N, float rough){
  #ifdef KIT_PLANAR
  if (KG_REFL1.x <= 0.0) return vec4(0.0);
  float pd = abs(dot(KG_REFL0.xyz, P) + KG_REFL0.w);
  if (pd > KG_REFL1.y) return vec4(0.0);
  vec4 c = kitReflMat * vec4(P, 1.0);
  vec2 uv = c.xy / c.w;
  vec3 dn = mat3(viewMatrix) * (N - KG_REFL0.xyz * dot(N, KG_REFL0.xyz));
  uv += dn.xy * vec2(0.6, 1.0) * 0.12 * KG_REFL1.z / (1.0 + c.w * 0.08);
  // Blur width follows the GGX lobe: about 2*alpha radians across, in texels of the reflection.
  float spread = rough * rough * 1.6 * exp2(KG_REFL1.w) * 0.8 * KG_REFL2.y;
  float lod = clamp(log2(max(spread, 1.0)) - 0.5, 0.0, KG_REFL1.w - 2.0);
  vec3 col = textureLod(kitReflTex, uv, lod).rgb;
  #if KIT_Q >= 2
  if (KG_REFL2.x > 1.01) { // long vertical smear of wet asphalt
    float st = max(exp2(lod), 3.0) / exp2(KG_REFL1.w) * KG_REFL2.x * (0.6 + rough * 2.0), j = kitNoise() - 0.5; vec3 acc = col;
    for (int i = 1; i <= 4; i++) { float o = (float(i) + j) * st * 0.5; acc += min(textureLod(kitReflTex, uv + vec2(0.0, o), lod).rgb, vec3(32.0)) + min(textureLod(kitReflTex, uv - vec2(0.0, o), lod).rgb, vec3(32.0)); }
    col = acc / 9.0;
  } else if (lod > 0.5) { // stretched along the view, as rough floors smear reflections
    float st = exp2(lod) / exp2(KG_REFL1.w) * 0.9; vec2 o = vec2(st * 0.6, st * 1.6);
    col = col * 0.28 + 0.18 * (textureLod(kitReflTex, uv + vec2(o.x, o.y), lod).rgb + textureLod(kitReflTex, uv + vec2(-o.x, o.y * 0.5), lod).rgb
      + textureLod(kitReflTex, uv + vec2(o.x * 0.5, -o.y), lod).rgb + textureLod(kitReflTex, uv + vec2(-o.x, -o.y * 0.6), lod).rgb);
  }
  #endif
  vec2 e = smoothstep(vec2(0.0), vec2(0.03), uv) * smoothstep(vec2(0.0), vec2(0.03), 1.0 - uv);
  return vec4(min(col, vec3(32.0)), KG_REFL1.x * e.x * e.y * (1.0 - smoothstep(0.45, 0.8, rough)));
  #else
  return vec4(0.0);
  #endif
}

#ifdef KIT_SSR
uniform sampler2D kitHistTex;
vec4 kit_ssr(vec3 o, vec3 d, float rough){
  float stepL = 0.2 + 0.02 * length(o - cameraPosition), t = stepL * (0.5 + kitNoise()), prev = 0.0;
  for (int i = 0; i < KIT_N(KIT_SSR); i++) {
    vec4 c = kitPrevVP * vec4(o + d * t, 1.0);
    if (c.w <= 0.0) break;
    vec2 uv = c.xy / c.w * 0.5 + 0.5;
    if (any(lessThan(uv, vec2(0.0))) || any(greaterThan(uv, vec2(1.0)))) break;
    float dz = c.w - textureLod(kitHistTex, uv, 0.0).a;
    if (dz > 0.02 && dz < max(0.25, stepL * 1.5)) {
      float a = prev, b = t;
      for (int k = 0; k < KIT_N(5); k++) {
        float m = 0.5 * (a + b); vec4 cm = kitPrevVP * vec4(o + d * m, 1.0); vec2 um = cm.xy / cm.w * 0.5 + 0.5;
        if (cm.w > textureLod(kitHistTex, um, 0.0).a) { b = m; uv = um; } else a = m;
      }
      vec2 e = smoothstep(vec2(0.0), vec2(0.1), uv) * smoothstep(vec2(0.0), vec2(0.1), 1.0 - uv);
      float fade = e.x * e.y * (1.0 - smoothstep(0.6, 1.0, float(i) / float(KIT_SSR)));
      return vec4(min(textureLod(kitHistTex, uv, rough * 8.0).rgb, vec3(16.0)), fade);
    }
    prev = t; t += stepL; stepL *= 1.25;
  }
  return vec4(0.0);
}
#endif

// ---- BRDF
float kitD_GGX(float NoH, float a){ float a2 = a * a, d = NoH * NoH * (a2 - 1.0) + 1.0; return a2 / max(KIT_PI * d * d, 1e-7); }
float kitV_Smith(float NoV, float NoL, float a){ float a2 = a * a; float gv = NoL * sqrt(NoV * NoV * (1.0 - a2) + a2), gl = NoV * sqrt(NoL * NoL * (1.0 - a2) + a2); return 0.5 / max(gv + gl, 1e-5); }
vec3 kitF_Schlick(vec3 f0, float VoH){ float f = pow(1.0 - kitSat(VoH), 5.0); return f0 + (kitSat(f0.g * 50.0) - f0) * f; }
vec2 kitEnvAB(float rough, float NoV){
  const vec4 c0 = vec4(-1.0, -0.0275, -0.572, 0.022); const vec4 c1 = vec4(1.0, 0.0425, 1.04, -0.04);
  vec4 r = rough * c0 + c1; float a004 = min(r.x * r.x, exp2(-9.28 * NoV)) * r.x + r.y;
  return vec2(-1.04, 1.04) * a004 + r.zw;
}
vec3 kitEnvBRDF(vec3 f0, float rough, float NoV){ vec2 ab = kitEnvAB(rough, NoV); return f0 * ab.x + ab.y * kitSat(f0.g * 50.0); }
vec3 kitF0(KitSurface s){ return mix(vec3(0.04 * s.specular), s.albedo, s.metal); }
float kitSpecOcc(float NoV, float ao, float rough){ return kitSat(pow(max(NoV + ao, 1e-4), exp2(-16.0 * rough - 1.0)) - 1.0 + ao); }

// Optional lobes of the built-in family.
vec4 kit_lobe = vec4(0.0);   // clearcoat, clearcoat rough, translucency, wrap
vec4 kit_sheen = vec4(0.0);  // rgb, rough

KitSurface kitSurface(vec3 P, vec3 N, vec3 albedo, float rough, float metal){
  KitSurface s;
  s.P = P; s.N = N; s.Ng = N; s.V = kitNorm(cameraPosition - P);
  s.albedo = albedo; s.rough = rough; s.metal = metal; s.ao = 1.0; s.alpha = 1.0; s.specular = 1.0;
  s.emissive = vec3(0.0); s.sunVis = 1.0; s.thickness = 1.0;
  s.bakeE = vec3(0.0); s.bakeD = vec3(0.0); s.baked = 0.0; s.custom0 = vec4(0.0); s.custom1 = vec4(0.0);
  return s;
}

void kitBRDF(KitSurface s, KitLight l, inout vec3 diffuse, inout vec3 specular){
  float nl = dot(s.N, l.L), NoL = kitSat(nl);
  vec3 dc = s.albedo * (1.0 - s.metal);
  #if KIT_Q == 0
  diffuse += dc * l.color * (NoL * l.diffuse * KIT_INV_PI);
  specular += s.albedo * s.metal * l.color * (NoL * 0.5 * KIT_INV_PI);
  #else
  float dif = NoL;
  if (kit_lobe.w > 0.0) { float w = kitSat((nl + kit_lobe.w) / (1.0 + kit_lobe.w)); dif = w * w * (1.0 + kit_lobe.w) / (1.0 + kit_lobe.w * 0.5) * 0.9 + 0.1 * NoL; dif = min(dif, 1.0); }
  if (kit_lobe.z > 0.0) {
    float back = pow(kitSat(dot(s.V, -kitNorm(l.L + s.N * 0.3))), 4.0) * 0.8 + kitSat(-nl) * 0.35 + 0.1;
    diffuse += dc * s.albedo * 1.5 * l.color * (back * kit_lobe.z * (1.0 - 0.7 * s.thickness * 0.5) * l.diffuse * KIT_INV_PI);
  }
  if (dif <= 0.0 && kit_lobe.x <= 0.0) return;
  vec3 Ls = l.L; float a = max(s.rough * s.rough, 0.002), norm = 1.0;
  if (l.radius > 0.0 && l.type != KIT_KEY) {
    // representative point of a spherical source
    vec3 R = reflect(-s.V, s.N), Lv = l.L * l.dist, cr = dot(Lv, R) * R - Lv;
    Ls = kitNorm(Lv + cr * kitSat(l.radius / max(length(cr), 1e-4)));
    float a1 = kitSat(a + l.radius / (3.0 * max(l.dist, 0.1)));
    norm = (a * a) / (a1 * a1); norm = mix(norm, 1.0, 0.5); a = mix(a, a1, 0.5);
  } else if (l.type == KIT_KEY) a = max(a, 0.08);
  else if (l.type == KIT_SUN) a = max(a, 0.006);
  float NoV = max(dot(s.N, s.V), 1e-3);
  vec3 H = kitNorm(s.V + Ls);
  float NoH = kitSat(dot(s.N, H)), VoH = kitSat(dot(s.V, H));
  vec3 f0 = kitF0(s), F = kitF_Schlick(f0, VoH);
  vec2 ab = kitEnvAB(s.rough, NoV);
  vec3 comp = 1.0 + f0 * (1.0 / max(ab.x + ab.y, 0.2) - 1.0);
  vec3 spec = F * (kitD_GGX(NoH, a) * kitV_Smith(NoV, max(NoL, 1e-3), a) * norm * NoL) * comp;
  float fd = 1.0 - kitF_Schlick(vec3(0.04 * s.specular), VoH).g;
  vec3 dd = dc * (dif * fd * KIT_INV_PI);
  if (kit_sheen.r + kit_sheen.g + kit_sheen.b > 0.0) {
    float sr = max(kit_sheen.a, 0.07), inv = 1.0 / (sr * sr), s2 = max(1.0 - NoH * NoH, 0.0078125);
    float D = (2.0 + inv) * pow(s2, inv * 0.5) / (2.0 * KIT_PI);
    spec += kit_sheen.rgb * (D / (4.0 * (NoL + NoV - NoL * NoV) + 1e-3)) * NoL;
  }
  if (kit_lobe.x > 0.0) {
    float ca = max(kit_lobe.y * kit_lobe.y, 0.003), Fc = kitF_Schlick(vec3(0.04), VoH).g * kit_lobe.x;
    float cl = kitSat(dot(s.Ng, l.L));
    spec = spec * (1.0 - Fc) + Fc * kitD_GGX(kitSat(dot(s.Ng, H)), ca) * 0.25 / max(VoH * VoH, 0.1) * cl;
    dd *= 1.0 - Fc;
  }
  diffuse += dd * l.color * l.diffuse;
  specular += min(spec * l.color * l.specular, vec3(KG_MISC.z));
  #endif
}

float kit_bakeAO = 0.5;
KitIndirect kitGatherIndirect(KitSurface s){
  KitIndirect i;
  float NoV = max(dot(s.N, s.V), 1e-3);
  i.ao = min(s.ao, kit_scr.r) * mix(1.0, max(s.ao, kit_scr.r), 0.5);
  if (s.baked > 0.5) {
    float lam = (dot(s.N, s.bakeD) * 0.5 + 0.5) / max(dot(s.Ng, s.bakeD) * 0.5 + 0.5, 0.25);
    i.E = s.bakeE * clamp(lam, 0.4, 1.8); i.dir = s.bakeD;
    i.ao = mix(1.0, s.ao, kit_bakeAO) * mix(1.0, kit_scr.r, 0.6);
  } else { i.E = kit_field(s.N); i.dir = kit_fieldDir(); }
  vec3 R = reflect(-s.V, s.N);
  float r2 = s.rough * s.rough;
  i.R = kitNorm(mix(R, s.N, r2 * r2));
  i.specOcc = kitSpecOcc(NoV, i.ao, s.rough);
  #if KIT_Q == 0
  i.radiance = i.E * KIT_INV_PI;
  #else
  vec3 rad = kitReflection(s.P, i.R, s.rough);
  #ifdef KIT_ENV
  if (s.baked > 0.5 || kit_inVol > 0.0) {
    // keep reflections in step with the light that reaches this point
    float here = (s.baked > 0.5 ? kitLum(s.bakeE) : kitLum(kit_vc0)) * KIT_INV_PI;
    float k = clamp((here + 0.002) / (kit_probeRef + 0.002), 0.05, kit_probeW > 0.5 ? 2.0 : 1.5);
    float w = (s.baked > 0.5 ? 1.0 : kit_inVol) * KG_ENV2.y * mix(0.6, 1.0, s.rough);
    if (kit_obj > 0 && !kit_objLive) w *= 0.5;
    rad *= mix(1.0, k, w);
    if (s.baked > 0.5) rad = mix(rad, i.E * KIT_INV_PI, smoothstep(0.5, 1.0, s.rough) * 0.6);
  }
  #endif
  if (kit_obj > 0) rad *= kit_o0.y;
  float hor = kitSat(1.0 + 1.2 * dot(R, s.Ng)); rad *= hor * hor;
  float pw = 0.0;
  #ifdef KIT_PLANAR
  if (dot(s.Ng, KG_REFL0.xyz) > 0.85) { vec4 p = kitPlanarReflection(s.P, s.N, s.rough); rad = mix(rad, p.rgb, p.a); pw = p.a; }
  #endif
  #ifdef KIT_SSR
  if (KG_SCREEN2.z > 0.0 && s.rough < 0.4 && pw < 0.5 && !kit_char) {
    vec4 q = kit_ssr(s.P + s.Ng * 0.03, R, s.rough);
    rad = mix(rad, q.rgb, q.a * KG_SCREEN2.z * (1.0 - smoothstep(0.2, 0.4, s.rough)));
  }
  #endif
  i.radiance = rad;
  #endif
  return i;
}

vec3 kitMultiBounce(float v, vec3 alb){ vec3 a = 2.0404 * alb - 0.3324, b = -4.7951 * alb + 0.6417, c = 2.7552 * alb + 0.6903; return max(vec3(v), ((v * a + b) * v + c) * v); }

void kitAmbient(KitSurface s, KitIndirect i, inout vec3 diffuse, inout vec3 specular){
  vec3 dc = s.albedo * (1.0 - s.metal);
  #if KIT_Q == 0
  diffuse += dc * i.E * (KIT_INV_PI * i.ao);
  specular += kitF0(s) * i.radiance * i.ao * (1.0 - 0.5 * s.rough * (1.0 - s.metal));
  #else
  float NoV = max(dot(s.N, s.V), 1e-3);
  vec3 f0 = kitF0(s); vec2 ab = kitEnvAB(s.rough, NoV);
  vec3 Fss = f0 * ab.x + ab.y * kitSat(f0.g * 50.0);
  float Ess = ab.x + ab.y, Ems = 1.0 - Ess;
  vec3 Favg = f0 + (1.0 - f0) / 21.0, Fms = Fss * Favg / max(1.0 - Ems * Favg, vec3(1e-3));
  vec3 irr = i.E * KIT_INV_PI;
  vec3 occ = kitMultiBounce(i.ao, dc);
  vec3 d = dc * irr * (1.0 - Fss - Fms * Ems) * occ;
  vec3 sp = (i.radiance * Fss + irr * Fms * Ems) * i.specOcc;
  if (s.baked > 0.5) {
    float dl = length(s.bakeD);
    if (dl > 0.05) {
      vec3 L = s.bakeD / dl; float k = kitSat(dl * 1.2), a = max(s.rough, mix(0.6, 0.3, k)); a *= a;
      vec3 H = kitNorm(s.V + L);
      sp += min(kitF_Schlick(f0, dot(s.V, H)) * kitD_GGX(kitSat(dot(s.N, H)), a) * kitV_Smith(NoV, max(dot(s.N, L), 0.01), a) * kitSat(dot(s.N, L))
        * s.bakeE * k / max(dot(s.Ng, L), 0.35), vec3(8.0)) * 0.5 * smoothstep(0.15, 0.5, s.rough) * i.ao;
    }
  }
  if (kit_lobe.z > 0.0) d += dc * kit_field(-s.N) * (KIT_INV_PI * 0.3 * kit_lobe.z);
  sp += kit_sheen.rgb * irr * pow(1.0 - NoV, 4.0) * 0.5 * i.ao;
  if (kit_lobe.x > 0.0) {
    float Fc = (0.04 + 0.96 * pow(1.0 - kitSat(dot(s.Ng, s.V)), 5.0)) * kit_lobe.x;
    vec3 cr = kitReflection(s.P, reflect(-s.V, s.Ng), kit_lobe.y);
    cr *= clamp(kitLum(i.radiance) / max(kitLum(cr), 1e-3), 0.25, 4.0) ;
    d *= 1.0 - Fc; sp = sp * (1.0 - Fc) + cr * Fc * i.specOcc;
  }
  diffuse += d; specular += sp;
  #endif
}

void kit_hookDirect(KitSurface s, KitLight l, inout vec3 d, inout vec3 sp);
void kit_hookIndirect(KitSurface s, KitIndirect i, inout vec3 d, inout vec3 sp);

vec3 kit_limit(vec3 c, float inv){ float x = kitLum(c) * inv; if (x <= 0.5) return c; float e = x - 0.5; return c * ((0.5 + e / (1.0 + 2.0 * e)) / x); }

// Prepares per-fragment state. Call once before evaluating lights yourself.
void kitBeginSurface(KitSurface s){
  kit_Ng = s.Ng; kit_bakedHere = s.baked; kit_bakeE = s.bakeE;
  kit_loadField(s.P + (s.Ng * 0.8 + s.V * 0.3) * KG_VOL2.w);
  #ifdef KIT_SCREEN
  kit_loadScreen(s.P);
  #endif
}
float kit_dbgShadow = 1.0; vec3 kit_dbgE = vec3(0.0);
void kitShadeSplit(KitSurface s, out vec3 diffuse, out vec3 specular){
  diffuse = vec3(0.0); specular = vec3(0.0);
  kitBeginSurface(s);
  if (KG_SUNC.r + KG_SUNC.g + KG_SUNC.b > 0.0) {
    #ifdef KIT_BACKLIGHT
    bool face = true;
    #else
    bool face = dot(s.N, KG_SUN.xyz) > -0.05 - kit_lobe.w || kit_lobe.z > 0.0;
    #endif
    if (face) {
      KitLight l = kitSun(s.P, dot(s.Ng, KG_SUN.xyz) < 0.0 ? KG_SUN.xyz : s.Ng);
      l.shadow *= s.sunVis; l.color *= s.sunVis; kit_dbgShadow = l.shadow;
      if (l.shadow > 0.001) kit_hookDirect(s, l, diffuse, specular);
    }
  }
  if (KG_SUN2C.r + KG_SUN2C.g + KG_SUN2C.b > 0.0) {
    KitLight l = kit_noLight(); l.type = KIT_SUN; l.L = KG_SUN2.xyz; l.color = l.unshadowed = KG_SUN2C.rgb;
    kit_hookDirect(s, l, diffuse, specular);
  }
  int n = kitLightCount(s.P);
  for (int i = 0; i < KIT_N(24); i++) {
    if (i >= n) break;
    KitLight l;
    if (!kitGetLight(i, s.P, s.N, l)) { if (l.type < 0) break; continue; }
    if (kit_char && KG_CHAR.z > 0.0 && (kit_lightFlags & 128) == 0) l.color = kit_limit(l.color, KG_CHAR.z);
    kit_hookDirect(s, l, diffuse, specular);
  }
  KitIndirect ind = kitGatherIndirect(s);
  kit_dbgE = ind.E;
  vec3 id = vec3(0.0), is = vec3(0.0);
  kit_hookIndirect(s, ind, id, is);
  #if KIT_Q > 0 && !defined(KIT_NOASSIST)
  if (kit_char) {
    vec3 dc = s.albedo * (1.0 - s.metal);
    float lvl = clamp(kitLum(ind.E), KG_CHAR.w, KG_CHAR.w * 6.0);
    float kd = kitSat(dot(s.N, KG_CHARKEY.xyz) * 0.6 + 0.4);
    float close = 1.0 + KG_CHARKEY.w * (1.0 - smoothstep(1.5, 6.0, length(cameraPosition - s.P)));
    id += dc * (lvl * KG_CHAR.y * close * kd * kd * KIT_INV_PI) * mix(vec3(1.0), ind.E / max(kitLum(ind.E), 1e-4), 0.5);
    vec3 rn = kitNorm(mix(s.Ng, s.N, 0.4));
    float fr = pow(1.0 - kitSat(dot(rn, s.V)), 4.0);
    vec3 rc = kit_field(kitNorm(rn - s.V)) * KG_CHAR.x;
    if (kit_obj > 0) { vec4 o = kitFetch(kit_obj + 5); if (o.w > 0.5) rc = o.rgb; }
    float up = kitSat(rn.y * 0.5 + 0.7);
    is += min(rc, vec3(KG_CHAR.w * 8.0 + 0.5)) * (fr * up * KIT_INV_PI) * (0.35 + 0.65 * s.albedo) * ind.ao * 2.0;
  }
  #endif
  diffuse += id; specular += is;
}
vec3 kitShade(KitSurface s){ vec3 d, sp; kitShadeSplit(s, d, sp); return d + sp + s.emissive; }

// ---- atmosphere
vec4 kitFog(vec3 P){
  if (KG_FOG0.x <= 0.0) return vec4(0.0);
  vec3 d = P - cameraPosition; float dist = length(d); vec3 rd = d / max(dist, 1e-4);
  float len = max(dist - KG_FOG0.w, 0.0), k = KG_FOG0.z, amt = KG_FOG0.x * len;
  if (k > 1e-5) {
    float h0 = cameraPosition.y + rd.y * KG_FOG0.w - KG_FOG0.y;
    float a = KG_FOG0.x * exp(clamp(-k * h0, -30.0, 6.0)), t = k * rd.y * len;
    amt = abs(t) > 1e-3 ? a * len * (1.0 - exp(clamp(-t, -30.0, 30.0))) / t : a * len;
  }
  float f = min(1.0 - exp(-max(amt, 0.0)), KG_FOG1.w);
  vec3 c = KG_FOG1.rgb;
  #if defined(KIT_ENV) && KIT_Q >= 2
  if (KG_FOG3.x > 0.0) c = mix(c, kitEnv(kitNorm(vec3(rd.x, max(rd.y, 0.05), rd.z)), 0.6), KG_FOG3.x);
  #endif
  c += KG_FOG2.rgb * pow(max(dot(rd, KG_SUN.xyz), 1e-4), KG_FOG2.w);
  return vec4(c, f);
}
vec3 kitApplyFog(vec3 c, vec3 P){ vec4 f = kitFog(P); return mix(c, f.rgb, f.a); }

vec3 kit_aces(vec3 c){
  c *= KG_TIME.z / 0.6;
  c = mat3(0.59719, 0.07600, 0.02840, 0.35458, 0.90834, 0.13383, 0.04823, 0.01566, 0.83777) * c;
  c = (c * (c + 0.0245786) - 0.000090537) / (c * (0.983729 * c + 0.4329510) + 0.238081);
  c = clamp(mat3(1.60475, -0.10208, -0.00327, -0.53108, 1.10813, -0.07276, -0.07367, -0.00605, 1.07602) * c, 0.0, 1.0);
  return mix(c * 12.92, 1.055 * pow(c, vec3(1.0 / 2.4)) - 0.055, step(0.0031308, c));
}
vec3 kit_out(vec3 c){
  if (any(equal(floatBitsToUint(c) & uvec3(0x7f800000u), uvec3(0x7f800000u)))) c = vec3(0.0);
  c = clamp(c, vec3(0.0), vec3(256.0));
  return KG_MISC.x > 0.5 ? kit_aces(c) : c;
}
vec4 kitFinish(vec3 c, float alpha, vec3 P){
  #ifdef KIT_ADDITIVE
  c *= 1.0 - kitFog(P).a;
  #else
  c = kitApplyFog(c, P);
  #endif
  return vec4(kit_out(c), alpha);
}

// ---- copies of the opaque scene
#ifdef KIT_SCENE
uniform highp sampler2D kitDepthTex; uniform sampler2D kitColorTex;
#endif
bool kitHasScene(){
  #ifdef KIT_SCENE
  return KG_SCREEN2.w > 0.5;
  #else
  return false;
  #endif
}
float kitSceneDepth(vec2 uv){
  #ifdef KIT_SCENE
  if (KG_SCREEN2.w < 0.5) return 1e5;
  float z = textureLod(kitDepthTex, uv, 0.0).r, n = KG_SCREEN.z, f = KG_SCREEN.w;
  return KG_SCREEN2.w > 1.5 ? z : n * f / (f - z * (f - n));
  #else
  return 1e5;
  #endif
}
vec3 kitSceneColor(vec2 uv, float lod){
  #ifdef KIT_SCENE
  return KG_SCREEN2.w > 0.5 ? textureLod(kitColorTex, uv, lod).rgb : vec3(0.0);
  #else
  return vec3(0.0);
  #endif
}
`;

export const FRAGMENT_LIB = COMMON + STRUCTS + LIGHTFN + FRAG;
export const DEFAULT_HOOKS = `
void kit_hookDirect(KitSurface s, KitLight l, inout vec3 d, inout vec3 sp){ kitBRDF(s, l, d, sp); }
void kit_hookIndirect(KitSurface s, KitIndirect i, inout vec3 d, inout vec3 sp){ kitAmbient(s, i, d, sp); }
`;
export const VOLUME_LIB = COMMON + STRUCTS + LIGHTFN + SHADOWS;
