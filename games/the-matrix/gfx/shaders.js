// Global lighting injected into every built-in lit material: clustered lights, cascaded soft
// shadows, irradiance volume, box-projected probes, planar and screen-space reflections,
// character fill, height fog and code vision. All injected code is guarded by MX so that
// materials we did not hook compile unchanged.
import * as THREE from '../vendor/three.module.min.js';

export const G = {
  TIME: 0,    // time, wetness, rain, code
  GRID: 1,    // origin x, origin z, 1/cell, cells per side
  LIGHTS: 2,  // count, texels per cell, frame noise, loop guard (always 0)
  GI0: 3,     // origin xyz, strength
  GI1: 4,     // 1/extent xyz, enabled
  GI2: 5,     // dims xyz, normal offset
  FOG0: 6,    // density, base height, falloff, start
  FOG1: 7,    // rgb, max opacity
  FOG2: 8,    // sun inscatter rgb, exponent
  SUN: 9,     // dir toward sun xyz, live cascade count
  REFL0: 10,  // plane normal, d
  REFL1: 11,  // strength, tolerance, distortion, max lod
  BOX0: 12,   // probe box min, enabled
  BOX1: 13,   // probe box max, specular normalisation
  BOX2: 14,   // probe position, probe mean luminance
  KEY0: 15,   // character key dir (view space), wrap
  KEY1: 16,   // key rgb, 
  RIM: 17,    // rim rgb, power; read by cast/skinlight.js, which lights skin itself
  AMB0: 18,   // ambient sky irradiance, 
  AMB1: 19,   // ambient ground irradiance, exp2 fog
  MISC: 20,   // lit window fraction, window glow, floor height, lightmap scale
  MISC2: 21,  // ssr strength, emissive scale, shadow softness, daylight
  SSRP: 22,    // history texel size xy, near, far
  SUNC: 23,   // sun rgb * intensity, shadow strength
  TINT: 24,   // lightmap tint rgb, sun specular on lightmaps
  GI3: 25,    // gi tint rgb, exposure
  EXT0: 26,   // 1/limit for lamp highlights, the same on characters, 1/limit for lamp light on characters, min light radius on characters
  EXT1: 27,   // atmosphere cards (see cards.js)
  EXT2: 28,
  EXT3: 29,
  LAYERS: 30, // light grid layers: base height, 1/height, index of the last (0 = flat grid)
  ENV0: 31,   // photographed environment shaping the ambient fill, per channel: direction xyz, constant
  ENV1: 32,
  ENV2: 33,
  RIM2: 34,   // rim rgb as the renderer draws it, power
  // Shot lighting (shotlight.js).
  SHOT0: 35,  // centre of the lit subject, strength
  SHOT1: 36,  // from that centre down the body, radius of full effect
  SHOT2: 37,  // share kept of lamps, of the sun, of ambient light, of reflections
  SHOT3: 38,  // fill irradiance rgb, share of the standing character key and rim kept
  SHOT4: 39,  // direction the fill comes from, how directional it is
  SHOT5: 40,  // direction the rim comes from, its tightness
  SHOT6: 41,  // rim rgb (irradiance / pi), metres over which the key eases off down the body
  SHOT7: 42,  // centre of a second subject, radius (0 = none)
  SHOT8: 43,  // first index of the rig's own lights, how many, warmth left in the key's shadow, shadow strength
  SKIN: 44,   // how far skin gives up its own correction: colour, level, shaping; w = shaping given up inside the rig
  SKIN2: 45,  // the same for colour and level inside the rig; z, w unused
  TAA: 46,    // frame index, noise phase, 1 while temporal antialiasing runs, texture lod bias
  SHOT9: 47,  // how firmly the key models form, share of it left below the chest, gain on skin in its fill, where the falloff starts
  CLOSE: 48,  // share of screen-space scattering in this frame, wrapped diffuse kept under it, light through thin flesh, unused
  VIEW: 49,   // size of the drawn frame in pixels, thinnest strand in pixels, 1 while the face shadow serves the sun
  COUNT: 50,
};
// Shadow atlas: tiles 0..2 are sun cascades, 3..6 spots, 7 the face in close-up. Per tile: mat4, atlas rect, params.
export const SH_TILES = 8, SH_STRIDE = 6, SH_SPOT0 = 3, SH_FACE = 7;
const GDEF = Object.entries(G).filter(([k]) => k !== 'COUNT').map(([k, v]) => `#define MX_${k} mxG[${v}]`).join('\n');
export const LIGHT_TEX_W = 128, LIGHT_ROWS = 6;

export const COMMON = /* glsl */`
#ifndef MX_COMMON
#define MX_COMMON
uniform vec4 mxG[${G.COUNT}];
${GDEF}
#define mxTime MX_TIME.x
#define MX_EXPOSURE MX_GI3.w
#define MXN(n) ((n) + int(MX_LIGHTS.w)) // loop bound the compiler cannot unroll
float mxLum(vec3 c){ return dot(c, vec3(0.2126, 0.7152, 0.0722)); }
float mxHash(vec2 p){ vec3 p3 = fract(vec3(p.xyx) * 0.1031); p3 += dot(p3, p3.yzx + 33.33); return fract((p3.x + p3.y) * p3.z); }
float mxHash3(vec3 p){ p = fract(p * 0.1031); p += dot(p, p.zyx + 31.32); return fract((p.x + p.y) * p.z); }
float mxIgn(vec2 p){ return fract(52.9829189 * fract(dot(p, vec2(0.06711056, 0.00583715)))); }
// Leaves c alone below half of 1/inv, then eases toward 1/inv. inv = 0 disables it.
float mxKneeK(float x, float inv){
  float t = x * inv;
  if (t <= 0.5) return 1.0;
  float e = t - 0.5;
  return (0.5 + e / (1.0 + 2.0 * e)) / t;
}
vec3 mxKnee(vec3 c, float inv){ return c * mxKneeK(max(c.r, max(c.g, c.b)), inv); }
// Compresses highlights above 0.25/inv on a log scale, so their shape survives, and caps them near 1/inv.
float mxSoftK(float x, float inv){
  float t = x * inv * 4.0;
  if (t <= 1.0) return 1.0;
  float o = 1.0 + 1.1 * log(t);
  return o / (1.0 + max(o - 1.0, 0.0) * 0.12) / t;
}

// Temporal antialiasing. mxDither() is noise in 0..1 that changes every frame while it runs.
#define MX_TAA_ON (MX_TAA.z > 0.5)
#define MX_LODBIAS MX_TAA.w
float mxDither(vec2 px){ return fract(mxIgn(px) + MX_TAA.y); }
// True when a fragment of coverage a (0..1) is drawn this frame. Without temporal antialiasing
// it is a plain cut at cut.
bool mxCover(float a, float cut, vec2 px){ return MX_TAA.z > 0.5 ? a > mxDither(px) * 0.96 + 0.02 : a >= cut; }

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
  amt = max(amt, 0.0);
  amt = mix(amt, amt * amt, MX_AMB1.w); // MX_AMB1.w: 1 = FogExp2 curve
  float f = min(1.0 - exp(-amt), MX_FOG1.w);
  float s = pow(max(dot(rd, MX_SUN.xyz), 0.0), MX_FOG2.w);
  return vec4(MX_FOG1.rgb + MX_FOG2.rgb * s, f);
}
#ifdef MX_LITE
vec4 mxFogLite(float d){
  d = max(d, 0.0);
  float a = mix(d, d * d, MX_AMB1.w);
  return vec4(MX_FOG1.rgb, min(a * (1.0 + 0.5 * a) / (1.0 + a * (1.0 + 0.5 * a)), MX_FOG1.w));
}
#endif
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
  int at = int(c.y) * int(n) + int(c.x);
  if (MX_LAYERS.z > 0.5) at += int(clamp(floor((wp.y - MX_LAYERS.x) * MX_LAYERS.y), 0.0, MX_LAYERS.z)) * int(n) * int(n);
  return at * int(MX_LIGHTS.y);
}
vec4 mxCellFetch(int t){ return texelFetch(mxLights, ivec2(t % ${LIGHT_TEX_W}, ${LIGHT_ROWS} + t / ${LIGHT_TEX_W}), 0); }
float mxAtten(float d2, float range, float rad){
  float r2 = d2 / (range * range);
  float w = clamp(1.0 - r2 * r2, 0.0, 1.0);
  return w * w / max(d2, rad * rad + 0.01);
}
// ---- shot lighting. Code that meters light for a character calls mxShotBegin(p) first; lamps
// read through mxAttenL then arrive as that character receives them.
#define MX_SHOTRIG
float mxShotW = 0.0;
float mxShotAt(vec3 p){
  if (MX_SHOT0.w <= 0.0) return 0.0;
  vec3 d = p - MX_SHOT0.xyz, ax = MX_SHOT1.xyz;
  float t = clamp(dot(d, ax) / max(dot(ax, ax), 1e-4), 0.0, 1.0);
  float w = 1.0 - smoothstep(MX_SHOT1.w, MX_SHOT1.w + 0.7, length(d - ax * t));
  if (MX_SHOT7.w > 0.0) {
    vec3 e = p - MX_SHOT7.xyz; e.y -= clamp(e.y, -1.4, 0.0);
    w = max(w, 1.0 - smoothstep(MX_SHOT7.w, MX_SHOT7.w + 0.7, length(e)));
  }
  return w * MX_SHOT0.w;
}
float mxShotBegin(vec3 p){ mxShotW = mxShotAt(p); return mxShotW; }
bool mxShotOwn(int li){ float i = float(li) - MX_SHOT8.x; return i > -0.5 && i < MX_SHOT8.y - 0.5; }
float mxShotSun(){ return mix(1.0, MX_SHOT2.y, mxShotW); }
// Ambient irradiance as the subject receives it, with the rig's fill.
vec3 mxShotAmb(vec3 irr, vec3 n){
  if (mxShotW <= 0.0) return irr;
  float k = mix(1.0, 0.25 + 1.5 * clamp(dot(n, MX_SHOT4.xyz) * 0.5 + 0.5, 0.0, 1.0), MX_SHOT4.w);
  return irr * mix(1.0, MX_SHOT2.z, mxShotW) + MX_SHOT3.rgb * (k * mxShotW);
}
// Share of a character's own correction that stays: colour balance, level, shaping.
vec3 mxSkinKeep(){
  vec3 r = max(MX_SKIN.xyz, vec3(MX_SKIN2.xy, MX_SKIN.w) * mxShotW);
  return 1.0 - clamp(r, 0.0, 1.0);
}
// Row 4: decay exponent; yzw are left to baked lighting. Row 5 belongs to the renderer:
// x distance from a rig light to its subject, y share of a lamp the rig leaves alone, z reach of a rig light,
// w gain on skin for a rig's key, -1 for a rim drawn as a lamp (0 for its other lights).
float mxAttenL(int li, float d2, float range, float rad){
  float r2 = d2 / (range * range);
  float w = clamp(1.0 - r2 * r2, 0.0, 1.0);
  if (MX_SHOT8.y > 0.5 && mxShotOwn(li)) {
    // the rig's lights are 1 at their subject and fall off gently around it
    float s = mxLd(li, 5).x;
    return w * w * min(pow((s * s) / max(d2, 0.01), 0.6), 1.7);
  }
  float q = max(d2, rad * rad + 0.01), e = mxLd(li, 4).x;
  float a = w * w * (e == 2.0 ? 1.0 / q : pow(max(q, 0.01), -0.5 * e));
  if (mxShotW > 0.0) a *= mix(mix(1.0, MX_SHOT2.x, mxShotW), 1.0, mxLd(li, 5).y);
  return a;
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

const SHADOW_COMMON = /* glsl */`
uniform highp sampler2DShadow mxShadow;
uniform vec4 mxSh[${SH_TILES * SH_STRIDE}];
vec3 mxShCoord(int t, vec3 wp){
  int o = t * ${SH_STRIDE};
  vec4 c = mat4(mxSh[o], mxSh[o + 1], mxSh[o + 2], mxSh[o + 3]) * vec4(wp, 1.0);
  return c.w > 0.0 ? c.xyz / c.w : vec3(-1.0);
}
float mxShTap(vec4 r, vec2 uv, float z){ return texture(mxShadow, vec3(r.xy + uv * r.zw, z)); }
`;

const PARS = /* glsl */`
#ifdef MX
#define MX_LIT
${COMMON}
${LIGHTS}
${GI}
uniform vec4 mxObj; // per draw: uv mode, uv scale xy, flags (1 character, 2 character without limits)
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
bool mxChar = false;
bool mxLim = false;
#ifdef MX_SCREEN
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
  sz *= exp2(floor(max(log2(max(dist, 1e-3) / 14.0), 0.0)));
  vec2 p = uv / vec2(sz * 0.8, sz);
  vec2 cell = floor(p), f = fract(p);
  float colH = mxHash(vec2(cell.x, 3.7));
  float speed = 4.0 + colH * 10.0;
  float span = 18.0 + floor(colH * 30.0);
  float head = -mxTime * speed + colH * 100.0;
  float behind = mod(cell.y - head, span);
  float trail = pow(max(1.0 - behind / span, 0.0), 2.2);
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
#endif
vec3 mxRoll(vec3 c, float inv){ return c / (1.0 + max(c.r, max(c.g, c.b)) * inv); }
#endif
`;

// Soft shadows from the shared atlas. One call site serves every cascade.
const SHADOW = /* glsl */`
#if defined(MX_LIT) && defined(MX_SHADOW)
${SHADOW_COMMON}
float mxPcf(int t, vec3 c, float rot, int taps){
  vec4 r = mxSh[t * ${SH_STRIDE} + 4], P = mxSh[t * ${SH_STRIDE} + 5];
  float z = c.z - P.x, rad = P.z;
  vec2 lo = vec2(P.w), hi = vec2(1.0 - P.w);
  float a = rot * 6.2831853;
  vec2 d = vec2(cos(a), sin(a));
  const mat2 turn = mat2(-0.7373688, 0.6754903, -0.6754903, -0.7373688);
  float s = 0.0, inv = 1.0 / float(taps);
  for (int i = 0; i < taps; i++) {
    float k = sqrt((float(i) + 0.5) * inv) * rad;
    s += mxShTap(r, clamp(c.xy + d * k, lo, hi), z);
    d = turn * d;
  }
  return s * inv;
}
float mxSunShadow(vec3 wp, vec3 n){
  int cnt = int(MX_SUN.w);
  float rot = mxIgn(gl_FragCoord.xy + MX_LIGHTS.z);
  float acc = 0.0, left = 1.0;
  for (int i = 0; i < cnt; i++) {
    vec3 c = mxShCoord(i, wp + n * mxSh[i * ${SH_STRIDE} + 5].y);
    vec2 e = abs(c.xy - 0.5) * 2.0;
    float edge = max(e.x, e.y);
    if (edge >= 0.98 || c.z >= 1.0) continue;
    float w = left * (1.0 - smoothstep(0.82, 0.98, edge));
    acc += w * mxPcf(i, c, rot, MXN(MX_TAPS));
    left -= w;
    if (left < 0.02) break;
  }
  return mix(1.0, acc + left, MX_SUNC.w);
}
// The dedicated shadow of the face in close-up. P: depth bias, normal offset in metres, radius, texel.
float mxFaceShadow(vec3 wp, vec3 n, vec3 L){
  vec4 P = mxSh[${SH_FACE * SH_STRIDE + 5}];
  float slope = 1.0 - clamp(dot(n, L), 0.0, 1.0);
  vec3 c = mxShCoord(${SH_FACE}, wp + n * (P.y * (0.6 + slope)) + L * (P.y * 0.5));
  if (c.x <= 0.0 || c.y <= 0.0 || c.x >= 1.0 || c.y >= 1.0 || c.z >= 1.0 || c.z <= 0.0) return 1.0;
  float rot = mxIgn(gl_FragCoord.xy + MX_LIGHTS.z), v;
  #if defined(MX_Q) && MX_Q >= 3
  {
    // crisp where a brow or nose meets the skin it shades, softer further off
    vec4 r = mxSh[${SH_FACE * SH_STRIDE + 4}];
    float z = c.z - P.x, zm = P.x / (P.y - 0.0006); // depth per metre
    float wide = P.z * 2.6, a = rot * 6.2831853;
    vec2 d = vec2(cos(a), sin(a)), lo = vec2(P.w), hi = vec2(1.0 - P.w);
    const mat2 turn = mat2(-0.7373688, 0.6754903, -0.6754903, -0.7373688);
    float hits = 0.0, gap = 0.0;
    for (int i = 0; i < MXN(6); i++) {
      vec2 uv = clamp(c.xy + d * (i == 0 ? 0.0 : sqrt(float(i) / 6.0) * wide), lo, hi);
      d = turn * d;
      float o = 1.0 - mxShTap(r, uv, z);
      if (o > 0.02) {
        float o1 = 1.0 - mxShTap(r, uv, z - 0.012 * zm), o2 = o1 > 0.02 ? 1.0 - mxShTap(r, uv, z - 0.05 * zm) : 0.0;
        hits += o; gap += o * (0.004 + o1 * 0.022 + o2 * 0.09);
      }
    }
    if (hits <= 0.0) v = 1.0;
    else {
      gap /= hits;
      float rad = max(P.w * 1.2, P.z * clamp(0.45 + gap * 22.0, 0.5, 2.6));
      if (hits > 5.98 && rad < wide * 0.8) v = 0.0;
      else {
        v = 0.0;
        for (int i = 0; i < MXN(12); i++) { v += mxShTap(r, clamp(c.xy + d * (sqrt((float(i) + 0.5) / 12.0) * rad), lo, hi), z); d = turn * d; }
        v /= 12.0;
      }
    }
  }
  #else
  v = mxPcf(${SH_FACE}, c, rot, MXN(MX_TAPS > 8 ? 12 : 6));
  #endif
  vec2 e = abs(c.xy - 0.5) * 2.0;
  return mix(v, 1.0, max(smoothstep(0.85, 1.0, max(e.x, e.y)), 1.0 - MX_SHOT8.w));
}
// Share of the face light that passes through what lies in front of wp, for hair and thin
// flesh that absorb k per metre. The depth crossed is bracketed with a few comparisons.
float mxFaceThrough(vec3 wp, float k, float spread){
  vec4 P = mxSh[${SH_FACE * SH_STRIDE + 5}], r = mxSh[${SH_FACE * SH_STRIDE + 4}];
  vec3 c = mxShCoord(${SH_FACE}, wp);
  if (c.x <= 0.0 || c.y <= 0.0 || c.x >= 1.0 || c.y >= 1.0 || c.z >= 1.0 || c.z <= 0.0) return 1.0;
  float zm = P.x / (P.y - 0.0006), a = mxIgn(gl_FragCoord.xy + MX_LIGHTS.z) * 6.2831853;
  vec2 d = vec2(cos(a), sin(a)), lo = vec2(P.w), hi = vec2(1.0 - P.w);
  const mat2 turn = mat2(-0.7373688, 0.6754903, -0.6754903, -0.7373688);
  float s0 = 0.7 / k, t = 0.0;
  for (int i = 0; i < MXN(4); i++) {
    vec2 uv = clamp(c.xy + d * (P.z * spread * (0.5 + float(i) * 0.4)), lo, hi); d = turn * d;
    float v = mxShTap(r, uv, c.z - P.x);
    if (v < 1.0) {
      float v1 = mxShTap(r, uv, c.z - s0 * zm), v2 = v1 < 1.0 ? mxShTap(r, uv, c.z - s0 * 2.5 * zm) : 1.0, v3 = v2 < 1.0 ? mxShTap(r, uv, c.z - s0 * 5.0 * zm) : 1.0;
      v += (v1 - v) * 0.7 + (v2 - v1) * 0.33 + (v3 - v2) * 0.08;
    }
    t += v;
  }
  vec2 e = abs(c.xy - 0.5) * 2.0;
  return mix(t * 0.25, 1.0, max(smoothstep(0.85, 1.0, max(e.x, e.y)), 1.0 - MX_SHOT8.w));
}
#define MX_FACETHROUGH
// Light that crosses thin flesh to reach wp, per unit of light arriving. Red goes furthest.
#ifdef MX_CLOSEUP
vec3 mxFlesh(vec3 wp, vec3 n, vec3 L, vec3 V){
  mxMeasured = 1.0;
  float back = clamp(0.2 - dot(n, L) * 1.5, 0.0, 1.0) * mxThin;
  if (back <= 0.0 || MX_CLOSE.z <= 0.0) return vec3(0.0);
  float t = mxFaceThrough(wp - n * 0.003, 90.0, 1.2);
  if (t <= 0.001) return vec3(0.0);
  float fwd = 0.6 + 0.8 * pow(clamp(dot(V, -L) * 0.5 + 0.5, 0.0, 1.0), 3.0);
  return vec3(t, t * t * 0.4, t * t * t * 0.2) * (back * fwd * MX_CLOSE.z);
}
#endif
#endif
`;

// Minimal path for software rendering, where every branch is paid for.
const LITE = /* glsl */`
#if defined(MX_LIT) && defined(MX_LITE)
#define MX_GEO
mxWorldN = inverseTransformDirection(geometryNormal, viewMatrix);
#if defined(RE_Direct)
#ifdef STANDARD
#ifdef MX_SUNPATCH
directLight.color = MX_SUNC.rgb; directLight.direction = mat3(viewMatrix) * MX_SUN.xyz; directLight.visible = true; /*mxsun*/
reflectedLight.directDiffuse += directLight.color * (saturate(dot(mxWorldN, MX_SUN.xyz)) * RECIPROCAL_PI) * (material.diffuseColor + material.specularColor * 0.5);
#else
reflectedLight.directDiffuse += MX_SUNC.rgb * (saturate(dot(mxWorldN, MX_SUN.xyz)) * RECIPROCAL_PI) * (material.diffuseColor + material.specularColor * 0.5);
#endif
#else
directLight.color = MX_SUNC.rgb; directLight.direction = mat3(viewMatrix) * MX_SUN.xyz; directLight.visible = true; /*mxsun*/
RE_Direct(directLight, geometryPosition, geometryNormal, geometryViewDir, geometryClearcoatNormal, material, reflectedLight);
#endif
#if defined(MX_LLIGHTS)
mxWorldPos = cameraPosition + transpose(mat3(viewMatrix)) * geometryPosition;
{
  int cell = mxCell(mxWorldPos);
  if (cell >= 0) {
    vec4 ids = mxCellFetch(cell);
    for (int j = 0; j < 2; j++) {
      if (ids[j] < 0.5) break;
      int li = int(ids[j]) - 1;
      vec4 A = mxLd(li, 0), B = mxLd(li, 1), C = mxLd(li, 2);
      vec3 Lw = A.xyz - mxWorldPos; float d2 = dot(Lw, Lw);
      vec3 L = Lw * inversesqrt(max(d2, 1e-4));
      float att = mxAttenL(li, d2, A.w, 0.3) * (C.w > -1.5 ? smoothstep(C.w, C.w + 0.15, dot(-L, C.xyz)) : 1.0);
      #ifdef MX_BAKED
      if (mod(B.w, 2.0) > 0.5) att = 0.0;
      #endif
      reflectedLight.directDiffuse += B.rgb * (att * saturate(dot(mxWorldN, L) * 0.85 + 0.15) * RECIPROCAL_PI) * material.diffuseColor;
    }
  }
}
#endif
#endif
#endif
`;
const LITE_IND = /* glsl */`
#if defined(MX_GEO) && defined(MX_LITE)
{
  float hemi = mxWorldN.y * 0.5 + 0.5;
  vec3 irr = mix(MX_AMB1.rgb, MX_AMB0.rgb, hemi);
  #if defined(USE_LIGHTMAP)
  irr = lightMapTexel.rgb * lightMapIntensity * MX_MISC.w * MX_TINT.rgb; irradiance = vec3(0.0);
  #elif defined(MX_VBAKE)
  irr = mxVBake * PI * MX_MISC.w * MX_TINT.rgb; irradiance = vec3(0.0);
  #endif
  #ifdef STANDARD
  iblIrradiance = irr + irradiance; irradiance = vec3(0.0);
  reflectedLight.indirectDiffuse += iblIrradiance * RECIPROCAL_PI * material.diffuseColor;
  reflectedLight.indirectSpecular += iblIrradiance * RECIPROCAL_PI * material.specularColor * (1.2 - material.roughness * 0.5);
  if (mxObj.w > 0.5) reflectedLight.directDiffuse += MX_KEY1.rgb * MX_KEY1.w * saturate(dot(geometryNormal, MX_KEY0.xyz) * 0.5 + 0.5) * material.diffuseColor * RECIPROCAL_PI;
  #else
  irradiance += irr;
  #endif
}
#endif
`;

const DIRECT = /* glsl */`
#if defined(MX_LIT) && !defined(MX_LITE)
#define MX_GEO
mxWorldPos = cameraPosition + transpose(mat3(viewMatrix)) * geometryPosition;
mxWorldN = inverseTransformDirection(geometryNormal, viewMatrix);
mxChar = mxObj.w > 0.5;
mxLim = mxChar && mxObj.w < 1.5;
mxShotW = mxChar ? mxShotAt(mxWorldPos) : 0.0;
#ifdef MX_BLIGHT
MX_BSETUP
#endif
#if defined(RE_Direct)
{
  mat3 toView = mat3(viewMatrix);
  vec3 gNw = inverseTransformDirection(nonPerturbedNormal, viewMatrix);
  // sun
  if (MX_SUNC.r + MX_SUNC.g + MX_SUNC.b > 0.0) {
    directLight.color = MX_SUNC.rgb;
    directLight.direction = toView * MX_SUN.xyz;
    directLight.visible = true; /*mxsun*/
    if (mxShotW > 0.0) directLight.color *= mxShotSun();
    #ifdef MX_SHADOW
    float facing = dot(gNw, MX_SUN.xyz);
    #if defined(MX_SSS) || defined(MX_HAIRMAT)
    bool lit = true;
    #elif defined(MX_OWNBRDF)
    bool lit = facing > -0.5;
    #else
    bool lit = dot(mxWorldN, MX_SUN.xyz) > -0.1 || (mxChar && facing > -0.4);
    #endif
    if (lit && receiveShadow && MX_SUN.w > 0.5) mxSunVis = mxSunShadow(mxWorldPos, gNw);
    #if defined(MX_CLOSEUP) || defined(MX_FINECHAR)
    // the nearest head has a finer shadow of its own
    if (MX_VIEW.w > 0.5 && mxChar && receiveShadow && mxSunVis > 0.0) {
      #if defined(C_HAIR) || defined(MX_HAIRMAT)
      mxSunVis *= mix(1.0, mxFaceThrough(mxWorldPos, 60.0, 1.5), MX_SUNC.w);
      #else
      #if defined(MX_CLOSEUP) && MX_CLOSEUP == 1
      mxThrough += directLight.color * mxSunVis * mxFlesh(mxWorldPos, gNw, MX_SUN.xyz, normalize(cameraPosition - mxWorldPos)) * (0.3183 * 0.5 * mxScatter);
      #endif
      mxSunVis *= mix(1.0, mxFaceShadow(mxWorldPos, gNw, MX_SUN.xyz), MX_SUNC.w);
      #endif
    }
    #endif
    directLight.color *= mxSunVis;
    #endif
    #ifdef MX_BLIGHT
    directLight.color *= MX_BSUN(MX_SUN.xyz);
    #endif
    #ifdef MX_XLIGHT
    directLight.color *= MX_XSUN(MX_SUN.xyz);
    #endif
    #ifdef MX_SUNBAKED
    vec3 keepD = reflectedLight.directDiffuse;
    #endif
    RE_Direct(directLight, geometryPosition, geometryNormal, geometryViewDir, geometryClearcoatNormal, material, reflectedLight);
    #ifdef MX_SUNBAKED
    reflectedLight.directDiffuse = keepD;
    #endif
    #ifdef MX_XLIGHT
    MX_XAFTER(MX_SUN.xyz)
    #endif
    #ifdef MX_SSS
    if (mxSSS > 0.0) reflectedLight.directDiffuse += directLight.color * material.diffuseColor * mxSSS * 0.4 * pow(saturate(dot(geometryViewDir, -directLight.direction)), 3.0) * RECIPROCAL_PI;
    #endif
  }
  int cell = MX_LIGHTS.x > 0.5 ? mxCell(mxWorldPos) : -1;
  if (cell >= 0) {
    #ifdef STANDARD
    vec3 Rv = reflect(-geometryViewDir, geometryNormal);
    #endif
    int nl4 = int(MX_LIGHTS.y) * 4;
    vec4 ids = vec4(0.0);
    vec3 sunD = reflectedLight.directDiffuse, sunS = reflectedLight.directSpecular;
    #ifdef USE_CLEARCOAT
    vec3 sunCC = clearcoatSpecularDirect;
    #endif
    float specLim = mxLim ? MX_EXT0.y : mxChar ? 0.0 : MX_EXT0.x;
    vec3 rigD = vec3(0.0), rigS = vec3(0.0);
    #if defined(C_SKIN)
    vec3 rigD2 = vec3(1.0); float rigS2 = 1.0;
    #endif
    for (int j = 0; j < nl4; j++) {
      if ((j & 3) == 0) ids = mxCellFetch(cell + (j >> 2));
      float fid = ids.x; ids = ids.yzwx;
      if (fid < 0.5) break;
      int li = int(fid) - 1;
      vec4 A = mxLd(li, 0);
      vec3 Lw = A.xyz - mxWorldPos;
      float d2 = dot(Lw, Lw);
      if (d2 > A.w * A.w) continue;
      vec4 B = mxLd(li, 1), C = mxLd(li, 2), Dd = mxLd(li, 3);
      int flags = int(B.w + 0.5);
      if ((flags & (mxChar ? 8 : 4)) != 0) continue;
      float inv = inversesqrt(max(d2, 1e-6));
      vec3 L = Lw * inv;
      float att = mxAttenL(li, d2, A.w, mxLim ? max(Dd.y, MX_EXT0.w) : Dd.y);
      if (C.w > -1.5) att *= smoothstep(C.w, Dd.x, dot(-L, C.xyz));
      if (att <= 0.0) continue;
      bool own = MX_SHOT8.y > 0.5 && mxShotOwn(li);
      #if defined(C_SKIN)
      rigD2 = vec3(1.0); rigS2 = 1.0;
      #endif
      if (own) {
        vec4 E = mxLd(li, 5);
        // eases off away from the face
        if (E.w > 0.0) {
          vec3 off = mxWorldPos - (A.xyz + C.xyz * E.x);
          // hands held out in front keep more of it than the body below
          float away = length(vec3(off.x * 0.8, off.y, off.z * 0.8));
          att *= mix(1.0, MX_SHOT9.y, smoothstep(MX_SHOT9.w, E.z + 0.25, away));
          // and across the head, as from a source held close
          att *= clamp(1.0 - dot(off, C.xyz) * 2.2 * MX_SHOT9.x, 0.6, 1.25);
          // a firmer turn from light into shade than wrapped diffuse gives
          float nlK = dot(normalize(mix(gNw, mxWorldN, 0.3)), L);
          #if defined(C_SKIN)
          // red carries furthest past the edge, as it does under skin
          #ifdef MX_WRAPSKIN
          rigD2 = mix(vec3(1.0), (vec3(0.1, 0.07, 0.06) + 1.2 * smoothstep(vec3(-0.28, -0.14, -0.1), vec3(0.62, 0.6, 0.6), vec3(nlK))), MX_SHOT9.x) * E.w;
          #else
          rigD2 = mix(vec3(1.0), (0.35 + 0.75 * smoothstep(vec3(-0.3, -0.15, -0.1), vec3(0.6), vec3(nlK))), MX_SHOT9.x) * E.w;
          #endif
          rigS2 = mix(1.0, E.w, 0.35);
          // keeps the colour of skin that a strong key and the tone curve would drain
          rigD2 *= vec3(1.1, 0.98, 0.93);
          #elif defined(C_EYE)
          att *= mix(1.0, 0.25 + 0.8 * smoothstep(-0.3, 0.5, nlK), MX_SHOT9.x);
          #elif defined(MX_HAIRMAT)
          #elif defined(C_HAIR)
          att *= mix(1.0, 0.3 + 0.85 * smoothstep(-0.4, 0.6, nlK), MX_SHOT9.x);
          #elif !defined(C_LENS)
          att *= mix(1.0, 0.35 + 0.8 * smoothstep(-0.15, 0.7, nlK), MX_SHOT9.x);
          #endif
        } else if (E.w < 0.0) att *= mix(1.0, 0.5, smoothstep(0.5, E.z + 0.6, distance(mxWorldPos, A.xyz + C.xyz * E.x)));
        else att *= mix(1.0, 0.4, smoothstep(0.35, E.z + 0.3, distance(mxWorldPos, A.xyz + C.xyz * E.x)));
        #ifdef MX_SHADOW
        if (flags >= 16) {
          #if defined(MX_CLOSEUP) && MX_CLOSEUP == 1
          if (receiveShadow && E.w > 0.0) mxThrough += B.rgb * att * E.w * mxFlesh(mxWorldPos, gNw, L, normalize(cameraPosition - mxWorldPos)) * (0.3183 * 0.5 * mxScatter);
          #endif
          #if defined(MX_HAIRMAT) || (defined(C_HAIR) && defined(MX_CLOSEUP))
          // light sinks some way into hair before it is lost
          float v = receiveShadow ? mxFaceThrough(mxWorldPos, 70.0, 1.5) : 1.0;
          #else
          float v = receiveShadow ? mxFaceShadow(mxWorldPos, gNw, L) : 1.0;
          #endif
          #if defined(C_SKIN)
          // light creeps on under the skin, red furthest; highlights stop at the edge
          vec3 edgeV = vec3(pow(v, 0.7), v, v * v * 0.5 + v * 0.5);
          #ifdef MX_CLOSEUP
          edgeV = mix(edgeV, vec3(v), MX_CLOSE.x * 0.7); // spreading on screen does this now
          #endif
          rigD2 *= mix(vec3(0.1, 0.05, 0.035) * MX_SHOT8.z, vec3(1.0), edgeV);
          rigS2 *= v;
          #else
          att *= mix(0.04, 1.0, v);
          #endif
          flags &= 15;
        }
        #endif
      }
      #ifdef MX_SHADOW
      if (flags >= 16 && receiveShadow) {
        int t = (flags >> 4) - 1;
        vec3 sc = mxShCoord(t, mxWorldPos + gNw * (mxSh[t * ${SH_STRIDE} + 5].y / inv));
        if (sc.x > 0.0 && sc.y > 0.0 && sc.x < 1.0 && sc.y < 1.0 && sc.z < 1.0) att *= mxPcf(t, sc, mxIgn(gl_FragCoord.xy), MXN(MX_TAPS > 8 ? 8 : 4));
        if (att <= 0.0) continue;
      }
      #endif
      #ifdef MX_BLIGHT
      if (!own) att *= MX_BLAMP(L, li, A, flags);
      if (att <= 0.0) continue;
      #endif
      #ifdef MX_XLIGHT
      att *= MX_XLAMP(L, li);
      if (att <= 0.0) continue;
      #endif
      vec3 Lv = toView * L;
      directLight.color = B.rgb * att;
      #ifdef USE_CLEARCOAT
      vec3 rigC = clearcoatSpecularDirect;
      #endif
      if (own) { rigD -= reflectedLight.directDiffuse; rigS -= reflectedLight.directSpecular; }
      // lamps placed close to actors behave like soft boxes; flashes keep their punch
      else if (mxLim) directLight.color *= mxKneeK(mxLum(directLight.color) * RECIPROCAL_PI, (flags & 2) == 0 ? MX_EXT0.z : MX_EXT0.z * 0.35);
      directLight.direction = Lv;
      directLight.visible = true;
      #if defined(STANDARD) && !defined(MX_OWNBRDF)
      // representative point for sized sources widens highlights
      vec3 specL = Lv;
      if (Dd.y > 0.02) {
        vec3 Lvv = toView * Lw;
        vec3 cr = dot(Lvv, Rv) * Rv - Lvv;
        specL = normalize(Lvv + cr * clamp(Dd.y / max(length(cr), 1e-4), 0.0, 1.0));
      }
      float ndl = dot(geometryNormal, Lv);
      float nl = saturate(ndl);
      float dif = nl;
      if (mxChar) { float wr = saturate((ndl + 0.25) / 1.25); dif = mix(nl, wr * wr, 0.6); }
      #ifdef MX_BAKED
      if ((flags & 1) != 0) dif = 0.0;
      #endif
      #ifdef MX_BLIGHT
      dif *= MX_BDIFF(li, A, flags);
      #endif
      reflectedLight.directDiffuse += directLight.color * dif * BRDF_Lambert(material.diffuseColor);
      if (nl > 0.0) {
        float r0 = material.roughness;
        float a0 = r0 * r0, a1 = saturate(a0 + Dd.y * 0.5 * inv);
        material.roughness = sqrt(a1);
        vec3 sp = BRDF_GGX(specL, geometryViewDir, geometryNormal, material) * nl;
        material.roughness = r0;
        sp *= directLight.color * Dd.z;
        reflectedLight.directSpecular += mxChar ? sp : mxRoll(sp, specLim);
        #ifdef USE_CLEARCOAT
        vec3 ccs = directLight.color * Dd.z * saturate(dot(geometryClearcoatNormal, Lv)) * BRDF_GGX_Clearcoat(specL, geometryViewDir, geometryClearcoatNormal, material);
        clearcoatSpecularDirect += mxChar ? ccs : mxRoll(ccs, specLim);
        #endif
      }
      #ifdef USE_SHEEN
      sheenSpecularDirect += directLight.color * nl * BRDF_Sheen(Lv, geometryViewDir, geometryNormal, material.sheenColor, material.sheenRoughness);
      #endif
      #ifdef MX_SSS
      if (mxSSS > 0.0) reflectedLight.directDiffuse += directLight.color * material.diffuseColor * mxSSS * (0.25 * saturate(0.5 - 0.5 * ndl) + 0.5 * pow(saturate(dot(geometryViewDir, -Lv)), 4.0)) * RECIPROCAL_PI;
      #endif
      #else
      #ifdef MX_BAKED
      if ((flags & 1) != 0) continue;
      #endif
      #ifdef STANDARD
      vec3 keepS = reflectedLight.directSpecular; reflectedLight.directSpecular = vec3(0.0);
      float r0 = material.roughness, a0 = r0 * r0, wide = min(Dd.y, 0.5) * 0.5 * inv;
      material.roughness = sqrt(saturate(a0 + wide));
      #ifdef USE_CLEARCOAT
      vec3 keepC = clearcoatSpecularDirect; clearcoatSpecularDirect = vec3(0.0);
      float c0 = material.clearcoatRoughness; material.clearcoatRoughness = sqrt(saturate(c0 * c0 + wide));
      #endif
      RE_Direct(directLight, geometryPosition, geometryNormal, geometryViewDir, geometryClearcoatNormal, material, reflectedLight);
      material.roughness = r0;
      vec3 sp = reflectedLight.directSpecular * Dd.z;
      reflectedLight.directSpecular = keepS + (mxChar ? sp : mxRoll(sp, specLim));
      #ifdef USE_CLEARCOAT
      material.clearcoatRoughness = c0;
      vec3 ccs = clearcoatSpecularDirect * Dd.z;
      clearcoatSpecularDirect = keepC + (mxChar ? ccs : mxRoll(ccs, specLim));
      #endif
      #else
      RE_Direct(directLight, geometryPosition, geometryNormal, geometryViewDir, geometryClearcoatNormal, material, reflectedLight);
      #endif
      #endif
      #ifdef MX_XLIGHT
      MX_XAFTER(L)
      #endif
      if (own) {
        #if defined(C_SKIN)
        reflectedLight.directDiffuse = -rigD + (reflectedLight.directDiffuse + rigD) * rigD2;
        reflectedLight.directSpecular = -rigS + (reflectedLight.directSpecular + rigS) * rigS2;
        #endif
        #if defined(STANDARD) && !defined(MX_OWNBRDF)
        float rigKind = mxLd(li, 5).w;
        if (MX_EXT0.y > 0.0 && rigKind != 0.0) {
          // highlights of the key on clothes stay below the face and ease off down the body
          float tail = rigKind < 0.0 ? 0.8 : mix(0.7, 0.25, smoothstep(MX_SHOT9.w, MX_SHOT9.w + 0.35, distance(mxWorldPos, A.xyz + C.xyz * mxLd(li, 5).x)));
          vec3 was = -rigS, ks = (reflectedLight.directSpecular - was) * tail;
          #ifdef USE_CLEARCOAT
          vec3 kc = (clearcoatSpecularDirect - rigC) * tail, kt = ks + kc;
          float kk = mxSoftK(max(kt.r, max(kt.g, kt.b)), MX_EXT0.y * (rigKind < 0.0 ? 1.2 : 2.5));
          clearcoatSpecularDirect = rigC + kc * kk;
          #else
          float kk = mxSoftK(max(ks.r, max(ks.g, ks.b)), MX_EXT0.y * (rigKind < 0.0 ? 1.2 : 2.5));
          #endif
          reflectedLight.directSpecular = was + ks * kk;
        }
        #endif
        rigD += reflectedLight.directDiffuse; rigS += reflectedLight.directSpecular;
      }
    }
    sunD += rigD; sunS += rigS;
    #ifdef STANDARD
    if (mxLim) {
      // several lamps together get a little more room than one
      vec3 ld = reflectedLight.directDiffuse - sunD;
      float alb = max(mxLum(material.diffuseColor), 0.25);
      reflectedLight.directDiffuse = sunD + ld * mxKneeK(mxLum(ld) / alb, MX_EXT0.z * 0.75);
      vec3 ls = reflectedLight.directSpecular - sunS;
      #ifdef USE_CLEARCOAT
      vec3 lc = clearcoatSpecularDirect - sunCC, lt = ls + lc;
      float ks = mxSoftK(max(lt.r, max(lt.g, lt.b)), MX_EXT0.y);
      clearcoatSpecularDirect = sunCC + lc * ks;
      #else
      float ks = mxSoftK(max(ls.r, max(ls.g, ls.b)), MX_EXT0.y);
      #endif
      reflectedLight.directSpecular = sunS + ls * ks;
    }
    #endif
  }
}
#endif
#endif
`;
const INDIRECT = /* glsl */`
#if defined(MX_GEO) && !defined(MX_LITE)
{
  vec3 gN = inverseTransformDirection(nonPerturbedNormal, viewMatrix);
  float hemi = mxWorldN.y * 0.5 + 0.5;
  vec3 amb = mix(MX_AMB1.rgb, MX_AMB0.rgb, hemi);
  if (MX_ENV0.w > 0.0) amb *= max(vec3(MX_ENV0.w + dot(MX_ENV0.xyz, mxWorldN), MX_ENV1.w + dot(MX_ENV1.xyz, mxWorldN), MX_ENV2.w + dot(MX_ENV2.xyz, mxWorldN)), vec3(0.2));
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
  #ifdef MX_BLIGHT
  MX_BIRR(irr, amb)
  #endif
  irr *= mxAmb;
  vec3 irr0 = irr;
  if (mxShotW > 0.0) {
    irr = mxShotAmb(irr, mxWorldN);
    #if defined(C_SKIN)
    // light that reaches the shaded side of a face has mostly bounced off warm things
    irr *= mix(vec3(1.0), vec3(1.1, 0.98, 0.92) * MX_SHOT9.z, mxShotW);
    #endif
  }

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
        vec3 Rd = R + vec3(equal(R, vec3(0.0))) * 1e-6;
        vec3 rmax = (MX_BOX1.xyz - mxWorldPos) / Rd, rmin = (MX_BOX0.xyz - mxWorldPos) / Rd;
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
        float local = mxLum(irr0) * RECIPROCAL_PI;
        #if !defined(USE_LIGHTMAP) && !defined(MX_VBAKE)
        local += mxLum(reflectedLight.directDiffuse) / max(mxLum(material.diffuseColor), 0.05) * 0.5;
        if (useGI) local = max(local, mxLum(vec3(gr.x, gg.x, gb.x)) * MX_GI0.w * RECIPROCAL_PI);
        #endif
        norm = mix(1.0, clamp(local / max(MX_BOX2.w, 1e-4), 0.08, 2.5), MX_BOX1.w);
      }
      #elif defined(MX_FITENV)
      if (MX_EXT1.w > 0.0) {
        // a studio environment brought by a material is dimmed to suit the light around it
        float own = (mxLum(textureCubeUV(envMap, vec3(0.0, 1.0, 0.0), 1.0).rgb) + mxLum(textureCubeUV(envMap, vec3(1.0, 0.0, 0.0), 1.0).rgb) + mxLum(textureCubeUV(envMap, vec3(-0.7, 0.0, 0.7), 1.0).rgb)) / 3.0;
        float local = max(mxLum(irr) * RECIPROCAL_PI, MX_EXT2.z);
        norm = min(1.0, local * MX_EXT1.w / max(own, 1e-4));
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
      #ifdef MX_BLIGHT
      MX_BRAD(rad, R)
      #endif
      if (mxShotW > 0.0) { float kr = mix(1.0, MX_SHOT2.w, mxShotW); rad *= kr; norm *= kr; }
      radiance = rad * mxAmb;
      #ifdef USE_CLEARCOAT
      clearcoatRadiance = textureCubeUV(envMap, envMapRotation * Rs, material.clearcoatRoughness).rgb * envMapIntensity * norm;
      #endif
    }
    #elif defined(MX_LDR)
    // no float targets, so no environment map: stand in with the surrounding light
    radiance = iblIrradiance * RECIPROCAL_PI * (1.2 - material.roughness * 0.5);
    #endif
    // cast/skinlight.js finds this block by its first two lines
    if (mxChar) {
      // camera-relative key and rim, scaled to the light already on the character
      float here = mxLum(iblIrradiance) + mxLum(reflectedLight.directDiffuse) / max(mxLum(material.diffuseColor), 0.08);
      float lvl = clamp(here, MX_KEY1.w, MX_KEY1.w * 6.0);
      float kd = saturate((dot(geometryNormal, MX_KEY0.xyz) + MX_KEY0.w) / (1.0 + MX_KEY0.w));
      reflectedLight.directDiffuse += MX_KEY1.rgb * lvl * kd * kd * material.diffuseColor * RECIPROCAL_PI * mix(1.0, MX_SHOT3.w, mxShotW);
    }
    // Rim: a back light opposite the key and a weaker kicker on the other side. Grazing light
    // depends little on albedo, so dark coats separate from the background too. It stands apart
    // from the key so that skin lit by cast/ gets it as well.
    #if !(defined(C_EYE) || defined(C_LENS) || defined(C_LASH))
    if (mxChar) {
      float here = mxLum(iblIrradiance) + mxLum(reflectedLight.directDiffuse) / max(mxLum(material.diffuseColor), 0.08);
      vec3 rn = normalize(mix(nonPerturbedNormal, geometryNormal, 0.4));
      float fr = pow(1.0 - saturate(dot(rn, geometryViewDir)), MX_RIM2.w);
      float side = saturate(dot(rn, normalize(vec3(-MX_KEY0.x * 1.4, 0.6, -0.35))) * 1.0 + 0.2);
      float kick = saturate(dot(rn, normalize(vec3(MX_KEY0.x * 1.5, 0.25, -0.4))) * 1.0 + 0.1) * 0.4;
      float rl = clamp(here, MX_KEY1.w * 1.2, MX_KEY1.w * 2.5);
      // gentler in close-ups and on distant crowds
      float nearK = (1.0 - 0.7 * smoothstep(8.0, 30.0, -geometryPosition.z)) * mix(0.75, 1.0, smoothstep(0.8, 2.5, -geometryPosition.z));
      vec3 rimC = MX_RIM2.rgb * (rl * fr * max(side, kick) * nearK * RECIPROCAL_PI);
      if (mxShotW > 0.0) {
        // inside a lit shot the rig's own rim takes over: one edge, from one side
        vec3 rd = mat3(viewMatrix) * MX_SHOT5.xyz;
        float edge = pow(1.0 - saturate(dot(rn, geometryViewDir)), MX_SHOT5.w);
        float nrd = dot(rn, rd), facing = smoothstep(0.0, 0.6, nrd);
        // beside the thin edge, the broader wash a lamp behind and to one side lays over that side
        float wash = saturate((nrd + 0.1) / 1.1); wash *= wash;
        #if defined(C_HAIR) || defined(MX_HAIRMAT)
        float rimS = edge * facing * 0.8 + wash * 0.5;
        #elif defined(C_SKIN)
        float rimS = edge * facing * 0.7 + wash * 0.22;
        #else
        float rimS = edge * facing * 0.8 + wash * 0.16;
        #endif
        float rr = max(0.75, MX_SHOT6.w * 0.8);
        float away = mix(1.0, 0.15, smoothstep(0.25, rr, distance(mxWorldPos, MX_SHOT0.xyz)));
        if (MX_SHOT7.w > 0.0) away = max(away, mix(0.8, 0.15, smoothstep(0.25, rr, distance(mxWorldPos, MX_SHOT7.xyz))));
        rimC = mix(rimC * MX_SHOT3.w, MX_SHOT6.rgb * (rimS * away), mxShotW);
        #if defined(MX_THINSKIN) && defined(C_PROBE)
        // and shines red through ears and fingers
        if (cThin > 0.01) cThru += cThrough(normalize(rd - geometryViewDir * 0.8), geometryViewDir, nonPerturbedNormal, cThin) * (mxLum(MX_SHOT6.rgb) * 1.6 * away * mxShotW);
        #endif
      }
      #if defined(C_PROBE) && defined(C_SKIN)
      // cast/ gathers irradiance here, applies albedo and occlusion later and limits highlights
      reflectedLight.directDiffuse += rimC * 0.5;
      reflectedLight.directSpecular += rimC * 0.4;
      #else
      #if defined(C_HAIR) || defined(MX_HAIRMAT)
      rimC *= 0.7;
      #endif
      reflectedLight.directDiffuse += rimC * material.diffuseColor * 0.6;
      reflectedLight.directSpecular += rimC * (0.75 - material.roughness * 0.3);
      #endif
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
  for (int i = 0; i < MXN(MX_SSR); i++) {
    vec3 p = o + d * t;
    vec4 c = mxPrevVP * vec4(p, 1.0);
    if (c.w <= 0.0) break;
    vec2 uv = c.xy / c.w * 0.5 + 0.5;
    if (uv.x < 0.0 || uv.y < 0.0 || uv.x > 1.0 || uv.y > 1.0) break;
    float hz = textureLod(mxHist, uv, 0.0).a;
    float dz = c.w - hz;
    if (dz > 0.02 && dz < max(0.3, stepL * 1.2)) {
      float a = prevT, b = t;
      for (int k = 0; k < MXN(5); k++) {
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
outgoingLight = clamp(outgoingLight, vec3(0.0), vec3(200.0));
#endif
`;
// Opaque characters leave a marker in alpha for the code vision pass.
const MARK = /* glsl */`
#if defined(MX_GEO) && defined(OPAQUE) && !defined(USE_TRANSMISSION)
if (MX_TIME.w > 0.0 && mxObj.w > 0.5) gl_FragColor.a = 0.5;
#endif
`;

// Seams for baked lighting (../bake). Define MX_BLIGHT and any of these ahead of the lighting code.
const BAKE_DEFAULTS = /* glsl */`
#ifdef MX_BLIGHT
#ifndef MX_BSETUP
#define MX_BSETUP
#endif
#ifndef MX_BSUN
#define MX_BSUN(L) 1.0
#endif
#ifndef MX_BLAMP
#define MX_BLAMP(L, i, A, flags) 1.0
#endif
#ifndef MX_BDIFF
#define MX_BDIFF(i, A, flags) 1.0
#endif
#ifndef MX_BIRR
#define MX_BIRR(irr, amb)
#endif
#ifndef MX_BRAD
#define MX_BRAD(rad, R)
#endif
#endif
`;

let installed = false;
export function installChunks() {
  if (installed) return; installed = true;
  const C = THREE.ShaderChunk;
  const rep = (name, a, b) => { if (!C[name].includes(a)) { console.warn('gfx: chunk mismatch', name); return; } C[name] = C[name].replace(a, b); };

  C.lights_pars_begin += PARS + SHADOW + SSR + BAKE_DEFAULTS;
  // library materials build their own tangent frame
  rep('normal_fragment_begin', '#if defined( USE_NORMALMAP_TANGENTSPACE ) || defined( USE_CLEARCOAT_NORMALMAP ) || defined( USE_ANISOTROPY )', '#if (defined( USE_NORMALMAP_TANGENTSPACE ) || defined( USE_CLEARCOAT_NORMALMAP ) || defined( USE_ANISOTROPY )) && !defined(MX_NOTBN)');
  rep('lights_fragment_begin', '#if defined( RE_IndirectDiffuse )', LITE + DIRECT + '\n#if defined( RE_IndirectDiffuse )');
  // Our own indirect light replaces the stock environment lookups.
  C.lights_fragment_maps = C.lights_fragment_maps
    .replace('iblIrradiance += getIBLIrradiance( geometryNormal );', '#ifndef MX_LIT\niblIrradiance += getIBLIrradiance( geometryNormal );\n#endif')
    .replace('#if defined( USE_ENVMAP ) && defined( RE_IndirectSpecular )', '#if defined( USE_ENVMAP ) && defined( RE_IndirectSpecular ) && !defined(MX_LIT)')
    + LITE_IND + INDIRECT;
  C.lights_fragment_end = '#if !(defined(MX_LITE) && defined(STANDARD))\n' + C.lights_fragment_end + '\n#endif\n';
  C.opaque_fragment = OUT + C.opaque_fragment + MARK;
  // Cut-outs that ask for it spread their edge over frames.
  C.alphatest_fragment = `#if defined(MX_DITHER) && defined(USE_ALPHATEST) && defined(MX_LIT)
if (MX_TAA.z > 0.5) {
  float mxA = clamp((diffuseColor.a - alphaTest) / max(MX_DITHER, 0.01) + 0.5, 0.0, 1.0);
  if (mxA <= mxDither(gl_FragCoord.xy)) discard;
} else if (diffuseColor.a < alphaTest) discard;
#else
${C.alphatest_fragment}
#endif`;
  C.alphahash_fragment = `#if defined(USE_ALPHAHASH) && defined(MX_LIT)
if (MX_TAA.z > 0.5) { if (diffuseColor.a < fract(getAlphaHashThreshold(vPosition) + MX_TAA.y)) discard; }
else
#endif
${C.alphahash_fragment}`;

  // Fog
  C.fog_pars_vertex += '\n#if defined(MX) && defined(USE_FOG)\n#ifdef MX_LITE\nvarying float vMxFogD;\n#ifndef MX_COMMON\nuniform vec4 mxG[' + G.COUNT + '];\n#endif\n\n#else\nvarying vec3 vMxFogW;\n#endif\n#endif\n';
  C.fog_vertex += '\n#if defined(MX) && defined(USE_FOG)\n#ifdef MX_LITE\nvMxFogD = max(-mvPosition.z - mxG[' + G.FOG0 + '].w, 0.0) * mxG[' + G.FOG0 + '].x;\n#else\nvMxFogW = cameraPosition + transpose(mat3(viewMatrix)) * mvPosition.xyz;\n#endif\n#endif\n';
  C.fog_pars_fragment += `\n#if defined(MX) && defined(USE_FOG)\n#ifdef MX_LITE\nvarying float vMxFogD;\n#else\nvarying vec3 vMxFogW;\n#endif\n${COMMON}\n#define MX_FOG_ON\n#endif\n`;
  C.fog_fragment = `#if defined(MX_FOG_ON)
  #if defined(MX_LITE)
  { vec4 fg = mxFogLite(vMxFogD);
  #ifdef MX_ADDITIVE
  gl_FragColor.rgb *= 1.0 - fg.a;
  #else
  gl_FragColor.rgb = mix(gl_FragColor.rgb, fg.rgb, fg.a);
  #endif
  }
  #else
  if (MX_FOG0.x > 0.0) { vec4 fg = mxFog(vMxFogW);
  #ifdef MX_ADDITIVE
  gl_FragColor.rgb *= 1.0 - fg.a;
  #else
  gl_FragColor.rgb = mix(gl_FragColor.rgb, fg.rgb, fg.a);
  #endif
  }
  #endif
#else
${C.fog_fragment}
#endif`;
}
export { LIGHTS as LIGHTS_GLSL, GI as GI_GLSL, SHADOW_COMMON as SHADOW_GLSL };
