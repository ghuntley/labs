// GLSL for the shot rig on character materials.
import { SHOT_N, SHOT_W } from './shared.js';

export const SHOT_PARS = /* glsl */`
uniform vec4 gShot, gShotS[${SHOT_N * SHOT_W}], gShotK[2], gShotP[3];
uniform mat4 gShotM[2];
uniform float gSlot;
uniform highp sampler2D gShotMap;
int gSi = 0; float gSw = 0., gSfall = 1., gSkeepL = 1., gSkeepS = 1., gSkeepA = 1.;
vec3 gSdir = vec3(0., 0., 1.);
#define GS(i) gShotS[gSi + i]
float gSeg(vec3 p, vec3 a, vec3 b){ vec3 ab = b - a; return length(p - a - ab * clamp(dot(p - a, ab) / max(dot(ab, ab), 1e-6), 0., 1.)); }
void gShotFind(){
  if (gShot.x <= 0. || gSlot == 0.) return;
  float w = 1.;
  if (gSlot > .5) gSi = (int(gSlot + .5) - 1) * ${SHOT_W};
  else {
    float best = 1e9;
    for (int i = 0; i < ${SHOT_N}; i++) {
      if (float(i) >= gShot.y) break;
      int o = i * ${SHOT_W};
      float d = gSeg(gWP, gShotS[o].xyz, gShotS[o + 1].xyz) / gShotS[o + 1].w;
      if (d < best) { best = d; gSi = o; }
    }
    w = 1. - smoothstep(1., 1.4, best);
  }
  gSw = gShot.x * GS(9).w * w;
  if (gSw <= 0.) { gSw = 0.; return; }
  gSdir = GS(2).xyz;
  float hs = GS(0).w; vec3 rel = gWP - GS(0).xyz; rel.y *= rel.y < 0. ? 1.5 : 1.;
  float d = max(length(rel) - hs * .7, 0.) / GS(2).w;
  gSfall = 1. / (1. + d * d);
  gSkeepL = GS(5).w; gSkeepS = GS(6).w; gSkeepA = GS(7).w;
}
bool gPassing(vec3 lp){
  if (gShot.z <= 0.) return false;
  vec3 p = cameraPosition + transpose(mat3(viewMatrix)) * lp;
  for (int i = 0; i < 3; i++) { if (float(i) >= gShot.z) break; vec3 d = p - gShotP[i].xyz; if (dot(d, d) < .01) return true; }
  return false;
}
float gShotTap(vec2 uv, float z, float tile){
  vec2 size = vec2(textureSize(gShotMap, 0));
  uv = vec2((clamp(uv.x, .002, .998) + tile) * .5, clamp(uv.y, .002, .998));
  vec2 st = uv * size - .5, f = fract(st); ivec2 b = ivec2(floor(st));
  float a = step(z, texelFetch(gShotMap, b, 0).r), c = step(z, texelFetch(gShotMap, b + ivec2(1, 0), 0).r);
  float d = step(z, texelFetch(gShotMap, b + ivec2(0, 1), 0).r), e = step(z, texelFetch(gShotMap, b + ivec2(1, 1), 0).r);
  return mix(mix(a, c, f.x), mix(d, e, f.x), f.y);
}
float gShotShadow(vec3 wn){
  float tile = GS(3).w;
  if (tile < 0.) return 1.;
  vec4 K = tile < .5 ? gShotK[0] : gShotK[1];
  vec3 p = gWP + wn * K.z;
  vec3 c = (tile < .5 ? gShotM[0] * vec4(p, 1.) : gShotM[1] * vec4(p, 1.)).xyz;
  vec2 e = abs(c.xy * 2. - 1.); float edge = max(e.x, e.y);
  if (edge >= 1. || c.z >= 1.) return 1.;
  float z = c.z - K.x;
  float ang = 6.2831 * gDither(gl_FragCoord.xy), s = 0.;
  #if GFX_Q >= 3
  const int N = 10;
  #else
  const int N = 5;
  #endif
  for (int i = 0; i < N; i++) {
    float r = sqrt((float(i) + .5) / float(N)) * K.y, a = ang + float(i) * 2.39996;
    s += gShotTap(c.xy + vec2(cos(a), sin(a)) * r, z, tile);
  }
  s /= float(N);
  return mix(1., s, K.w * (1. - smoothstep(.8, 1., edge)));
}
`;

// The key, drawn through the material's own response.
export const SHOT_DIRECT = /* glsl */`
if (gSw > 0.) {
  vec3 gwn = inverseTransformDirection(nonPerturbedNormal, viewMatrix);
  directLight.direction = mat3(viewMatrix) * gSdir; directLight.visible = true;
  float nl = dot(gwn, gSdir);
  float sh = nl > -.5 ? gShotShadow(gwn) : 0.;
  vec4 P = GS(8);
  // tighten or loosen the terminator whatever the material does with it
  float form = mix(1., smoothstep(-.35, .45, nl), P.z);
  vec3 col = GS(3).rgb * gSfall * gSw;
  // light creeps warm into the edge of a shadow
  vec3 vis = vec3(sh) + vec3(.5, .18, .08) * sh * (1. - sh);
  directLight.color = col * vis * form;
  vec3 s0 = reflectedLight.directSpecular;
  RE_Direct(directLight, geometryPosition, geometryNormal, geometryViewDir, geometryClearcoatNormal, material, reflectedLight);
  reflectedLight.directSpecular = s0 + (reflectedLight.directSpecular - s0) * P.x;
  float wr = GS(4).w;
  if (wr > 0.) {
    float w = saturate((dot(geometryNormal, directLight.direction) + wr) / (1. + wr));
    reflectedLight.directDiffuse += max(w - saturate(dot(geometryNormal, directLight.direction)), 0.) * col * mix(sh, 1., .5) * material.diffuseColor * RECIPROCAL_PI;
  }
  if (gSss > 0.) gExtra(directLight, directLight.color, geometryNormal, geometryViewDir, material.diffuseColor, reflectedLight);
}
`;

export const SHOT_INDIRECT = /* glsl */`
if (gSw > 0.) {
  vec3 fd = GS(4).xyz;
  // fill from the far side of the lens, a little from the sky above and less from the floor
  float f = .45 + .75 * saturate(dot(wn, fd) * .6 + .4);
  f *= mix(.6, 1.15, wn.y * .5 + .5);
  vec3 e = gE0 * gSkeepA;
  e += GS(5).rgb * f * mix(.55, 1., gSfall) * gOcc;
  e += GS(9).rgb * saturate(.35 - wn.y * .9) * gOcc;
  iblIrradiance = mix(iblIrradiance, e, gSw); irradiance *= 1. - gSw;
  radiance = mix(radiance, gR0 * GS(8).y, gSw);
}
`;

export const SHOT_AFTER = /* glsl */`
if (gSw > 0.) {
  vec3 rd = GS(6).xyz;
  float facing = saturate(dot(wn, rd) * 1.1 + .1);
  float edge = pow(1. - nv, 3.);
  // a narrow band on the side the rim comes from, fading down the body
  float band = edge * facing * facing * 2.6 + pow(facing, 3.) * .2;
  reflectedLight.directDiffuse += GS(7).rgb * band * (alb * 1.4 + .04) * gSw * gSfall * gOcc;
}
`;
