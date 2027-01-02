// Uniforms and GLSL shared by every lit surface, the sky, water and particles.
import * as THREE from '../vendor/three.module.min.js';

export const SHOT_N = 3, SHOT_W = 10;
const v4 = (x = 0, y = 0, z = 0, w = 0) => ({ value: new THREE.Vector4(x, y, z, w) });

// Each vec4 packs related values; the GLSL names below say what they hold.
export const U = {
  gSun: v4(0, 1, 0, 0),        // xyz toward the sun, w time
  gSunCol: v4(1, 1, 1, 1),     // rgb sun radiance, w exposure-ish scene level
  gAmb: v4(.3, .3, .3, 0),     // rgb sky ambient, w wetness
  gGnd: v4(.1, .1, .1, 0),     // rgb ground bounce, w floor height
  gFog: v4(.5, .5, .5, .004),  // rgb fog colour, w density
  gFog2: v4(0, .05, 0, 1),     // x base height, y falloff, z start distance, w max opacity
  gFogSun: v4(0, 0, 0, 8),     // rgb in-scatter toward the sun, w sharpness
  gFog3: v4(0, 0, 0, 0),       // rgb low mist colour, w low mist density
  gFog4: v4(2, 0, 0, 0),       // x low mist height, y mist noise, z glow of the pit in the air above it
  gRim: v4(0, 0, 0, 3),        // rgb character rim, w power
  gFill: v4(0, 0, 0, 0),       // rgb character fill, w wrap
  gKey: v4(0, 0, 1, 0),        // xyz character key direction (world space), w strength
  gDapple: v4(0, .05, 0, 0),   // x strength, y scale, z drift, w cloud shadow strength
  gCanopy: v4(0, 0, 0, 0),     // x broad canopy shade, y share of open sky, z scale, w number of openings
  gPools: { value: Array.from({ length: 8 }, () => new THREE.Vector4()) },   // openings under shafts: xy across the sun, z radius
  gChar: v4(1, 0, 0, 0),       // x character light scale, y highlight compression, z fill kept in shade, w rim kept in shade
  gRig: v4(1, 1, 1, 0),        // rgb colour of the character rig in dim moods, w how far scene light is pulled to it
  gRig2: v4(1, 1, 0, 0),       // x gain on sun and ambient, y gain on lamps, z ceiling on any one light, w weight of the rig
  gRig3: v4(0, 0, 0, 0),       // x share of underlight, y flattening of pale albedo, z rig key strength, w rig shadow floor
  gCover: v4(0, 0, 1, 1),      // xy origin and zw 1/size of the map of floors over a pit
  gCover2: v4(0, 1, 0, 0),     // x pit height, y height span, z on, w glow left in the middle of a floor
  gShape: v4(0, 0, 1, 0),      // x glints on metal, y number of beams, z emissive gain, w ambient kept outside pools of key light
  gShape2: v4(1, 1, 0, 0),     // x lift of dark albedo in dark sets, y hardness of beams (window-shaped slabs), z albedo the lift stops at, w sheen on treasure
  gBeamA: { value: Array.from({ length: 4 }, () => new THREE.Vector4()) },   // xyz start, w radius
  gBeamB: { value: Array.from({ length: 4 }, () => new THREE.Vector4()) },   // xyz end, w radius
  gBeamC: { value: Array.from({ length: 4 }, () => new THREE.Vector4()) },   // rgb radiance, w spill around the beam
  gEmber: v4(0, 0, 0, 0),      // xyz direction toward the glow that catches rock edges, w strength
  gEmber2: v4(0, 0, 0, 0),     // xy centre of the lava body, z its radius (0 = everywhere), w reach beyond it
  gLeaf: v4(0, 0, 0, 0),       // x share of sunlight let through tree crowns, y threshold of the gaps
  gGiMin: v4(0, 0, 0, 0),      // xyz min, w strength
  gGiInv: v4(1, 1, 1, 1),      // xyz 1/size, w sky occlusion strength
  gUnder: v4(0, 0, 0, 0),      // rgb underlight (lava), w height
  gUnder2: v4(8, 0, 0, 0),     // x falloff height, y world rim, z interior, w ambient scale
  gWind: v4(1, 0, 1, 0),       // xy direction, z strength, w gust
  gPom: v4(16, 22, 6, .75),    // steps, reach, shadow steps, shadow strength
  gMisc: v4(1, 1, 0, 0),       // x emissive scale, y translucency scale, z night, w caustics
  gWater: v4(-1e4, 0, 0, 0),   // x water level for caustics
  gShot: v4(0, 0, 0, 0),       // x strength of the shot rig, y subjects lit, z passing lights, w flattening of pale albedo
  gShotS: { value: Array.from({ length: SHOT_N * SHOT_W }, () => new THREE.Vector4()) },   // per subject, see shotlight.js
  gShotM: { value: [new THREE.Matrix4(), new THREE.Matrix4()] },   // world to key shadow
  gShotK: { value: [new THREE.Vector4(), new THREE.Vector4()] },   // per shadow tile: x depth bias, y filter radius, z normal offset, w strength
  gShotP: { value: [new THREE.Vector4(), new THREE.Vector4(), new THREE.Vector4()] },   // passing lights that keep their full strength
  gShotMap: { value: null },
  gSlot: { value: -1 },        // per material: -1 found by place, 0 not lit, 1.. subject
  gFire: v4(0, 1, 0, 0),       // xyz toward nearby firelight, w its strength on characters at night
  gTaa: v4(0, 0, 0, 0),        // temporal antialiasing: x frame 0..63, y noise offset 0..1, z on, w texture bias
  gNoise: { value: null },
  gGiA: { value: null },
  gGiB: { value: null },
  gCoverMap: { value: null },
};

export const NOISE_GLSL = /* glsl */`
float gLuma(vec3 c){ return dot(c, vec3(.2126, .7152, .0722)); }
float gIgn(vec2 p){ return fract(52.9829189 * fract(dot(p, vec2(.06711056, .00583715)))); }
float gHash(vec2 p){ vec3 q = fract(vec3(p.xyx) * .1031); q += dot(q, q.yzx + 33.33); return fract((q.x + q.y) * q.z); }
float gHash3(vec3 q){ q = fract(q * .1031); q += dot(q, q.zyx + 31.32); return fract((q.x + q.y) * q.z); }
vec3 gHash33(vec3 q){ q = fract(q * vec3(.1031, .1030, .0973)); q += dot(q, q.yxz + 33.33); return fract((q.xxy + q.yxx) * q.zyx); }
`;

export const UNIFORMS_GLSL = /* glsl */`
uniform vec4 gSun, gSunCol, gAmb, gGnd, gFog, gFog2, gFogSun, gFog3, gFog4, gRim, gFill, gKey, gDapple, gCanopy, gChar, gEmber, gEmber2, gLeaf, gGiMin, gGiInv, gUnder, gUnder2, gWind, gPom, gMisc, gWater, gRig, gRig2, gRig3, gCover, gCover2, gShape, gShape2, gFire, gTaa;
uniform sampler2D gNoise;
// Temporal antialiasing. gDither is noise in 0..1 that changes every frame while it runs.
#define GFX_TAA (gTaa.z > .5)
#define GFX_LODBIAS gTaa.w
float gDither(vec2 px){ return fract(fract(52.9829189 * fract(dot(px, vec2(.06711056, .00583715)))) + gTaa.y); }
// True when a fragment of coverage a (0..1) is drawn this frame. Without it, a plain cut at cut.
bool gCoverage(float a, float cut, vec2 px){ return gTaa.z > .5 ? a > gDither(px) * .96 + .02 : a >= cut; }
// The same for a cut-out edge: coverage ramps over width of alpha around cut.
bool gSoftCut(float a, float cut, float width, vec2 px){ return gTaa.z > .5 ? gCoverage(clamp((a - cut) / max(width, .01) + .5, 0., 1.), .5, px) : a >= cut; }
`;

// Height fog with sun in-scattering and a second, low-lying mist layer. Returns rgb in-scatter, a opacity.
export const FOG_GLSL = /* glsl */`
vec4 gFogAt(vec3 cam, vec3 wp){
  vec3 d = wp - cam; float dist = length(d); vec3 dir = d / max(dist, 1e-4);
  float L = max(dist - gFog2.z, 0.);
  float k = gFog2.y, h0 = cam.y - gFog2.x;
  float a = gFog.w * exp(-k * max(h0, -20.));
  float kd = k * dir.y * L;
  float od = abs(kd) > 1e-3 ? a * L * (1. - exp(-kd)) / kd : a * L;
  float f = min(1. - exp(-od), gFog2.w);
  float s = pow(max(dot(dir, gSun.xyz), 0.), gFogSun.w);
  vec3 col = gFog.rgb + gFogSun.rgb * s;
  if (gFog3.w > 0.) {
    float km = 1. / max(gFog4.x, .1);
    float am = gFog3.w * exp(-km * max(h0, -2.));
    float kdm = km * dir.y * L;
    float om = abs(kdm) > 1e-3 ? am * L * (1. - exp(-clamp(kdm, -20., 40.))) / kdm : am * L;
    if (gFog4.y > 0.) {
      vec2 q = wp.xz * .02 + gWind.xy * gSun.w * .01;
      om *= mix(1., .3 + 1.4 * textureLod(gNoise, q, 0.).r, gFog4.y);
    }
    float m = min(1. - exp(-max(om, 0.)), .92);
    vec3 mc = gFog3.rgb + gFogSun.rgb * s * .7;
    float tot = 1. - (1. - f) * (1. - m);
    col = (col * f * (1. - m * .5) + mc * m) / max(f * (1. - m * .5) + m, 1e-4);
    f = tot;
  }
  if (gFog4.z > 0.) {
    // air over a lava pit glows, seen only across open distance and low down
    float lo = wp.y - gUnder.w, H = max(gUnder2.x, 4.);
    float g = exp(-max(lo, 0.) / H) * smoothstep(25., 90., dist) * gFog4.z;
    if (gEmber2.z > 0.) g *= 1. - smoothstep(gEmber2.z, gEmber2.z + gEmber2.w, length(gEmber2.xy - wp.xz));
    g = min(g, .8);
    vec3 gc = gUnder.rgb / max(max(gUnder.r, max(gUnder.g, gUnder.b)), 1e-3) * vec3(.4, .2, .2);
    float tot = 1. - (1. - f) * (1. - g);
    col = (col * f * (1. - g) + gc * g) / max(tot, 1e-4); f = tot;
  }
  return vec4(col, f);
}
vec3 gApplyFog(vec3 c, vec3 cam, vec3 wp){ vec4 f = gFogAt(cam, wp); return mix(c, f.rgb, f.a); }
`;

// Broken light through an unseen canopy, and drifting cloud shadows.
export const DAPPLE_GLSL = /* glsl */`
uniform vec4 gPools[8];
vec2 gAcross(vec3 wp){ return wp.xz - gSun.xz / max(gSun.y, .25) * wp.y; }
// A closed canopy overhead with scattered openings, and one under every shaft. 1 is open.
float gOpenAt(vec2 p, float th){
  float n = textureLod(gNoise, p * gCanopy.z + .37, 0.).r * .8 + textureLod(gNoise, p * gCanopy.z * 5.3, 0.).g * .2;
  float open = smoothstep(th - .05, th + .05, n);
  for (int i = 0; i < 8; i++) {
    if (float(i) >= gCanopy.w) break;
    vec4 o = gPools[i];
    open = max(open, smoothstep(o.z, o.z * .55, length(p - o.xy) + (n - .5) * o.z * 1.2) * o.w);
  }
  return open;
}
float gDappleAt(vec3 wp){
  float r = 1.;
  if (gDapple.x > 0. || gDapple.w > 0. || gCanopy.x > 0.) {
    vec2 p = gAcross(wp);
    if (gCanopy.x > 0.) r *= mix(1., gOpenAt(p, gCanopy.y), gCanopy.x);
    if (gDapple.x > 0.) {
      vec2 q = p * gDapple.y + vec2(sin(gSun.w * .7), cos(gSun.w * .5)) * gDapple.z;
      float n = textureLod(gNoise, q, 0.).r * .65 + textureLod(gNoise, q * 3.7 + .31, 0.).g * .35;
      r *= mix(1., smoothstep(.42, .62, n), gDapple.x);
    }
    if (gDapple.w > 0.) r *= mix(1., smoothstep(.35, .65, textureLod(gNoise, p * .004 + gWind.xy * gSun.w * .004, 0.).r), gDapple.w);
  }
  return r;
}
`;

// Long ridges running down a rock face, broken by strata.
export const STRATA_GLSL = /* glsl */`
float gStrataH(vec2 q, float lod){
  float w = textureLod(gNoise, q * vec2(.04, .02), lod).r;
  float a = textureLod(gNoise, vec2(q.x * .07 + w * .4, q.y * .02), lod).g;
  float b = textureLod(gNoise, vec2(q.x * .21 + w * .6, q.y * .07 + .3), lod + .5).g;
  float m = textureLod(gNoise, q * vec2(.013, .02) + .6, lod).g;
  float r = 1. - abs(a * 2. - 1.); r *= r;
  float s = 1. - abs(b * 2. - 1.);
  float bed = fract(q.y * .4 + w * 3. + a * .25);
  return clamp(r * .5 + s * s * .2 + (m - .5) * .7 + (smoothstep(0., .2, bed) - bed) * .25 + .15, 0., 1.);
}
// Bends world normal n along the ridges and returns the ridge height.
float gStrata(vec3 wp, inout vec3 n, float k, float scale, float dist){
  bool sx = abs(n.x) > abs(n.z);
  vec3 t = sx ? vec3(0., 0., 1.) : vec3(1., 0., 0.);
  vec2 q = vec2(sx ? wp.z : wp.x, wp.y) * scale;
  q.x += q.y * .3 + (sx ? wp.x : wp.z) * scale * .25;
  float lod = max(0., log2(dist * scale * .04)), e = .1 * exp2(lod);
  float h = gStrataH(q, lod), hx = gStrataH(q + vec2(e, 0.), lod), hy = gStrataH(q + vec2(0., e), lod);
  vec2 g = clamp(vec2(hx - h, hy - h) / e * .5, -1.5, 1.5);
  n = normalize(n - (t * g.x + vec3(0., 1., 0.) * g.y) * k);
  return h;
}
`;

export const GI_GLSL = /* glsl */`
uniform highp sampler3D gGiA; uniform highp sampler3D gGiB;
// bounce irradiance in rgb, sky visibility in a
vec4 gGiAt(vec3 wp, vec3 n){
  if (gGiMin.w <= 0.) return vec4(0., 0., 0., 1.);
  vec3 c = (wp - gGiMin.xyz) * gGiInv.xyz;
  vec3 e = min(c, 1. - c); float edge = smoothstep(0., .06, min(min(e.x, e.z), e.y + .04));
  vec4 A = texture(gGiA, c), B = texture(gGiB, c);
  vec3 dir = B.xyz * 2. - 1.;
  float w = clamp(.62 + .55 * dot(n, dir), .15, 1.3);
  vec3 b = A.rgb * A.rgb * 4. * w * gGiMin.w;
  float vis = mix(1., A.a, gGiInv.w);
  return mix(vec4(0., 0., 0., 1.), vec4(b, vis), edge);
}
uniform sampler2D gCoverMap;
// x share of pit glow reaching wp, y height of the floor over the pit there (1e4 when open)
vec2 gCoverAt(vec3 wp){
  if (gCover2.z <= 0.) return vec2(1., 1e4);
  vec3 c = textureLod(gCoverMap, (wp.xz - gCover.xy) * gCover.zw, 0.).rgb;
  float top = gCover2.x + c.g * gCover2.y;
  float above = smoothstep(top - 1.2, top - .3, wp.y);
  return vec2(mix(1., mix(gCover2.w, 1., c.r), above), c.b > .5 ? top : 1e4);
}
`;
