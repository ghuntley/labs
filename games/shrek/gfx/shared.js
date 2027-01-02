// Uniforms and GLSL shared by every lit surface, the sky, water and particles.
import * as THREE from '../vendor/three.module.min.js';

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
  gFog4: v4(2, 0, 0, 0),       // x low mist height, y mist noise, z aerial desaturation
  gRim: v4(0, 0, 0, 3),        // rgb character rim, w power
  gFill: v4(0, 0, 0, 0),       // rgb character fill, w wrap
  gKey: v4(0, 0, 1, 0),        // xyz character key direction (view space), w strength
  gDapple: v4(0, .05, 0, 0),   // x strength, y scale, z drift, w cloud shadow strength
  gGiMin: v4(0, 0, 0, 0),      // xyz min, w strength
  gGiInv: v4(1, 1, 1, 1),      // xyz 1/size, w sky occlusion strength
  gUnder: v4(0, 0, 0, 0),      // rgb underlight (lava), w height
  gUnder2: v4(8, 0, 0, 0),     // x falloff height, y world rim, z interior, w ambient scale
  gWind: v4(1, 0, 1, 0),       // xy direction, z strength, w gust
  gPom: v4(16, 22, 6, .75),    // steps, reach, shadow steps, shadow strength
  gMisc: v4(1, 1, 0, 0),       // x emissive scale, y translucency scale, z night, w caustics
  gWater: v4(-1e4, 0, 0, 0),   // x water level for caustics
  gNoise: { value: null },
  gGiA: { value: null },
  gGiB: { value: null },
};

export const NOISE_GLSL = /* glsl */`
float gLuma(vec3 c){ return dot(c, vec3(.2126, .7152, .0722)); }
float gIgn(vec2 p){ return fract(52.9829189 * fract(dot(p, vec2(.06711056, .00583715)))); }
float gHash(vec2 p){ vec3 q = fract(vec3(p.xyx) * .1031); q += dot(q, q.yzx + 33.33); return fract((q.x + q.y) * q.z); }
float gHash3(vec3 q){ q = fract(q * .1031); q += dot(q, q.zyx + 31.32); return fract((q.x + q.y) * q.z); }
vec3 gHash33(vec3 q){ q = fract(q * vec3(.1031, .1030, .0973)); q += dot(q, q.yxz + 33.33); return fract((q.xxy + q.yxx) * q.zyx); }
`;

export const UNIFORMS_GLSL = /* glsl */`
uniform vec4 gSun, gSunCol, gAmb, gGnd, gFog, gFog2, gFogSun, gFog3, gFog4, gRim, gFill, gKey, gDapple, gGiMin, gGiInv, gUnder, gUnder2, gWind, gPom, gMisc, gWater;
uniform sampler2D gNoise;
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
  return vec4(col, f);
}
vec3 gApplyFog(vec3 c, vec3 cam, vec3 wp){ vec4 f = gFogAt(cam, wp); return mix(c, f.rgb, f.a); }
`;

// Broken light through an unseen canopy, and drifting cloud shadows.
export const DAPPLE_GLSL = /* glsl */`
float gDappleAt(vec3 wp){
  float r = 1.;
  if (gDapple.x > 0. || gDapple.w > 0.) {
    vec2 p = wp.xz - gSun.xz / max(gSun.y, .25) * wp.y;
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
`;
