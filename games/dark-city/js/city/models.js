// Loads the Blender-built models and draws them with one material that knows every finish.
import * as THREE from '../vendor/three.js';
import * as assets from '../core/assets.js';
import { hostMaterial, depthMaterials, lookState } from './host.js';
import { useTextures, releaseTextures, S, MAXSURF } from './textures.js';
import { signAtlas } from './signs.js';
import { LIGHTMAP_GLSL } from './lightmap.js';

// name: [roughness, metalness, surface borrowed for grain, grain strength, clear coat, tint slot]
const FINISH = {
  body: [0.32, 0.1, 'plaster', 0.05, 1, 1], body2: [0.32, 0.1, 'plaster', 0.05, 1, 2], chrome: [0.16, 1, 'metal', 0.1, 0, 0], iron: [0.5, 0.6, 'metal', 0.6, 0, 0],
  rubber: [0.85, 0, 'plaster', 0.3, 0, 0], glass: [0.06, 0, 'plaster', 0, 0, 0], wood: [0.6, 0, 'wood', 0.8, 0, 0], cloth: [0.9, 0, 'plaster', 0.5, 0, 0],
  enamel: [0.35, 0, 'plaster', 0.15, 0.4, 0], matte: [0.8, 0, 'concrete', 0.4, 0, 0], brass: [0.3, 1, 'metal', 0.25, 0, 0], lamp: [0.2, 0, 'plaster', 0, 0, 0],
  stone: [0.85, 0, 'concrete', 1, 0, 0], checker: [0.32, 0.1, 'plaster', 0.05, 1, 1], paper: [0.85, 0, 'plaster', 0.3, 0, 0], steel: [0.4, 0.9, 'metal', 0.4, 0, 0],
  dark: [0.7, 0, 'plaster', 0.1, 0, 0], brick: [0.88, 0, 'brick', 1, 0, 0], leaf: [0.7, 0, 'roof', 1, 0, 0], planks: [0.8, 0, 'wood', 1, 0, 0],
  paint: [0.55, 0, 'wood', 0.45, 0.15, 1], paint2: [0.5, 0, 'plaster', 0.3, 0.2, 2], news: [0.85, 0, 'plaster', 0.1, 0, 0], poster: [0.6, 0, 'plaster', 0.1, 0, 0], well: [0.9, 0, 'plaster', 0, 0, 0],
};
const NF = 28;

const HEAD = (inst, level, tex, map) => ({
  defines: `#define CY_HASNORMAL\n#define CY_Q ${level}\n${inst ? '#define KM_INST' : ''}\n${tex ? '#define CY_TEX' : ''}\n${map ? '#define KM_MAP' : ''}`,
  vhead: /* glsl */`
attribute vec4 aCol; attribute vec4 aExt;
uniform vec4 uPiv[8];   // wheel pivots; w = radius
#ifdef KM_INST
attribute vec4 kA; attribute vec4 kB; attribute vec4 kC; attribute vec4 kD; // pos+yaw | tint+roll | tint2+lights | scale, pitch, roll, extra
#else
uniform vec4 kB, kC, kD, kE;
#endif
varying vec3 vKP; varying vec3 vKN; varying vec4 vKC; varying vec4 vKE; flat varying vec4 vKT; flat varying vec4 vKU; flat varying vec2 vKM; flat varying vec3 vKI; varying vec3 vKV;
#ifdef KM_MAP
${LIGHTMAP_GLSL}
uniform vec4 uKMap; // gain, ground
varying vec3 vKL;
#endif
vec3 kUnpack(float c){ c = floor(c + 0.5); vec3 v = vec3(floor(c / 65536.0), mod(floor(c / 256.0), 256.0), mod(c, 256.0)) / 255.0; return v * v; }
`,
  vertex: /* glsl */`{
  int part = int(aExt.w * 255.0 + 0.5);
  vKP = position; vKN = normal;
  vKC = vec4(aCol.rgb * aCol.rgb, aExt.x); vKE = vec4(aExt.y, aExt.z * 255.0, kD.w, 0.0);
  vKT = vec4(kUnpack(kB.x), kC.w); vKU = vec4(kUnpack(kC.x), kB.w);
  vKM = vec2(floor(aCol.a * 255.0 + 0.5), kB.y);
  vKI = kUnpack(kC.z) * kC.y;
#ifdef KM_INST
  vec3 p = position, n = normal;
  if (part > 0 && part < 8 && uPiv[part].w > 0.0) {
    float a = kB.z / uPiv[part].w, c = cos(a), s = sin(a); vec3 q = p - uPiv[part].xyz;
    p = uPiv[part].xyz + vec3(q.x, q.y * c - q.z * s, q.y * s + q.z * c); n = vec3(n.x, n.y * c - n.z * s, n.y * s + n.z * c);
  }
  p *= kD.x;
  { float c = cos(kD.y), s = sin(kD.y); p.yz = vec2(p.y * c - p.z * s, p.y * s + p.z * c); n.yz = vec2(n.y * c - n.z * s, n.y * s + n.z * c); }
  { float c = cos(kD.z), s = sin(kD.z); p.xy = vec2(p.x * c - p.y * s, p.x * s + p.y * c); n.xy = vec2(n.x * c - n.y * s, n.x * s + n.y * c); }
  { float c = cos(kA.w), s = sin(kA.w); p.xz = vec2(p.x * c + p.z * s, p.z * c - p.x * s); n.xz = vec2(n.x * c + n.z * s, n.z * c - n.x * s); }
  cyPos = p + kA.xyz; cyNor = n;
#ifdef KM_MAP
  vKL = cyMap(cyPos.xz + n.xz * 1.5).rgb * uKMap.x * exp(-max(cyPos.y - uKMap.y, 0.0) / 8.0) * (0.75 + 0.25 * n.y);
#endif
  { vec3 e = (inverse(modelMatrix) * vec4(cameraPosition, 1.0)).xyz - kA.xyz; float c = cos(kA.w), s = sin(kA.w);
    e.xz = vec2(e.x * c - e.z * s, e.z * c + e.x * s); vKV = position - e / kD.x; }
#else
  vKV = position - (inverse(modelMatrix) * vec4(cameraPosition, 1.0)).xyz;
#endif
}`,
});

function fragHooks(glassPass) {
  return {
    fhead: /* glsl */`
varying vec3 vKP; varying vec3 vKN; varying vec4 vKC; varying vec4 vKE; flat varying vec4 vKT; flat varying vec4 vKU; flat varying vec2 vKM; flat varying vec3 vKI; varying vec3 vKV;
uniform vec4 uKFin[${NF}]; uniform vec4 uKFin2[${NF}];
uniform highp sampler2DArray tAlb, tNor; uniform sampler2D tNoise; uniform vec4 uSurf[${MAXSURF}]; uniform vec4 uSurfM[${MAXSURF}];
uniform vec4 uKW; // time, night, wet, flash allowed
uniform vec3 uKSky, uKGnd;
#ifndef KM_INST
uniform vec4 kE;
#endif
#ifdef KM_MAP
varying vec3 vKL;
#endif
float kH(vec2 p){ vec3 q = fract(vec3(p.xyx) * 0.1031); q += dot(q, q.yzx + 33.33); return fract((q.x + q.y) * q.z); }
float kOcc; vec3 kRefl; float kGloss; vec3 kAlb; float kMetal; float kCoat;
`,
    surface: glassPass ? /* glsl */`{
  vec3 V = normalize(vViewPosition);
  float nv = abs(dot(normal, V));
  float F = 0.04 + 0.96 * pow(1.0 - nv, 5.0);
  float dirt = texture(tNoise, vKP.xy * 1.3 + vKP.z).r;
  // clear enough to film whoever sits inside
  diffuseColor = vec4(0.01, 0.012, 0.012, clamp(0.07 + F * 0.45 + (dirt - 0.5) * 0.06, 0.0, 0.55));
#ifdef CY_PBR
  roughnessFactor = 0.05 + 0.08 * smoothstep(0.5, 0.8, dirt); metalnessFactor = 0.0;
#endif
  kOcc = 1.0; kGloss = 1.0; kAlb = vec3(0.0); kMetal = 0.0; kCoat = 0.0;
  kRefl = inverseTransformDirection(reflect(-V, normal), viewMatrix);
}` : /* glsl */`{
  int id = int(vKM.x + 0.5);
  vec4 F = uKFin[id], F2 = uKFin2[id];
  vec3 alb = vKC.rgb; float rough = F.x, metal = F.y; kCoat = F2.x;
  if (F2.y > 1.5) alb *= vKU.rgb; else if (F2.y > 0.5) alb *= vKT.rgb;
  vec3 an = abs(vKN); vec2 uv = an.x > an.y && an.x > an.z ? vKP.zy : an.y > an.z ? vKP.xz : vKP.xy;
  vec2 gx = dFdx(uv), gy = dFdy(uv);
  vec3 nz = texture(tNoise, uv * 0.9 + vKM.y).rgb, nf = texture(tNoise, uv * 3.7).rgb;
  vec3 V = normalize(vViewPosition);
  vec3 Nw0 = inverseTransformDirection(normal, viewMatrix);
  float ch = floor(vKE.y + 0.5);
  vec3 emit = vec3(0.0);
  float lights = vKT.w;
  if (id == 13) { // chequer band
    vec2 q = floor(vec2(vKP.z, vKP.y) / 0.045); float c = mod(q.x + q.y, 2.0);
    c = mix(c, 0.5, smoothstep(0.01, 0.04, length(gx) + length(gy)));
    alb = mix(alb, vec3(0.015), c);
  }
  if (id == 22) { // newsprint: a masthead, a headline, a picture and columns of type
    vec2 q = uv * vec2(2.6, 2.0); vec2 f = fract(q); float h = kH(floor(q) + floor(vKC.r * 90.0));
    float px = length(gx) + length(gy);
    float colm = step(0.1, fract(f.x * 5.0)) * mix(step(0.45, fract(f.y * 60.0)), 0.55, smoothstep(0.002, 0.006, px));
    float mast = step(0.86, f.y) * step(f.y, 0.95) * step(0.12, f.x) * step(f.x, 0.88) * step(0.2, fract(f.x * 13.0));
    float head = step(0.70, f.y) * step(f.y, 0.81) * step(0.06, f.x) * step(f.x, 0.6 + 0.35 * h) * step(0.25, fract(f.x * 16.0 + h));
    float pic = step(abs(f.x - (0.3 + 0.4 * h)), 0.2) * step(0.36, f.y) * step(f.y, 0.64);
    float ink = max(max(colm * 0.4 * step(f.y, 0.66) * step(0.05, f.y) * step(abs(f.x - 0.5), 0.45), max(mast, head) * 0.95), pic * (0.35 + 0.5 * nz.g));
    ink = mix(ink, 0.25, smoothstep(0.01, 0.05, px));
    alb *= 1.0 - ink * 0.85;
  }
  if (id == 23) { // printed bills and magazine covers
    bool mag = ch == 10.0;
    vec2 cs = mag ? vec2(0.22, 0.275) : vec2(0.7, 1.0);
    vec2 g = (uv - (mag ? vec2(-1.11, 0.995) : vec2(0.0, 0.0))) / cs;
    float h = kH(floor(g) + floor(vKM.y * 17.0) + vKC.rg * 31.0);
    vec2 q = fract(g);
    vec3 ink = mag ? vec3(0.04) : mix(vec3(0.03, 0.03, 0.04), vec3(0.35, 0.05, 0.03), step(0.5, fract(h * 7.0)));
    vec3 ink2 = mag ? vec3(0.75, 0.7, 0.6) : vec3(0.6, 0.45, 0.15);
    float disc = 1.0 - smoothstep(0.2, 0.23, length((q - vec2(0.35 + 0.3 * h, 0.45)) * vec2(0.8, 1.0)));
    float body = step(abs(q.x - 0.35 - 0.3 * h), 0.16 + (0.4 - q.y) * 0.5) * step(q.y, 0.42);
    float top = step(abs(q.y - 0.85), 0.07) * step(abs(q.x - 0.5), 0.4) * step(0.3, fract(q.x * 9.0 + h));
    float lines = step(0.5, fract(q.y * 16.0)) * step(q.y, 0.22) * step(0.06, q.y) * step(abs(q.x - 0.5), 0.36);
    vec3 c = mag ? mix(mix(alb, ink, max(disc, body) * 0.7), ink2, top) : mix(mix(alb, ink2, step(0.5, h) * step(q.y, 0.5) * 0.6), ink, max(max(disc * 0.8, lines * 0.6), top * 0.85));
    alb = mix(c, alb * 0.8, smoothstep(0.1, 0.4, (length(gx) + length(gy)) / cs.x));
    if (!mag) alb *= 0.75 + 0.35 * nz.r;
  }
#ifdef CY_TEX
  if (F.w > 0.0) {
    int s = int(F.z + 0.5); vec4 A = uSurf[s]; float sc = A.x * F2.z;
    vec3 t = vec3(uv * sc, uSurfM[s].x);
    vec3 g = textureGrad(tAlb, t, gx * sc, gy * sc).rgb * 4.0;
    alb *= mix(vec3(1.0), g, F.w);
    vec3 nm = textureGrad(tNor, t, gx * sc, gy * sc).rgb;
    rough = clamp(rough + (0.5 - nm.b) * 0.25 * F.w, 0.04, 1.0);
    vec2 d = (nm.xy * 2.0 - 1.0) * F.w * 0.8;
    normal = normalize(normal + (dFdx(vViewPosition) * d.x + dFdy(vViewPosition) * d.y) / max(length(dFdx(vViewPosition)), 1e-5) * 0.5);
  }
#endif
  if (id == 11) {
    float on = lights;
#ifndef KM_INST
    if (ch == 1.0) on = kE.x; else if (ch == 2.0) on = kE.y; else if (ch == 3.0) on = kE.z; else if (ch >= 4.0) on = kE.w;
    if (ch >= 4.0 && ch <= 6.0) on *= min(1.0, step(abs(floor(vKU.w + 0.5) - (ch - 3.0)), 0.5) + step(6.5, vKU.w));
#else
    if (ch == 2.0) on = lights * (0.5 + vKE.z);
    if (ch >= 4.0 && ch <= 6.0) {
      float st = floor(vKU.w + 0.5);
      if (st > 9.5) st = abs(vKN.x) > abs(vKN.z) ? floor(st / 10.0) : mod(st, 10.0); // tens for the faces across, units for those along
      on = lights * min(1.0, step(abs(st - (ch - 3.0)), 0.5) + step(6.5, st));
    }
    if (ch == 3.0) on = lights * 0.6;
#endif
    on = min(on, 4.0);
    float k = ch == 1.0 ? 5.0 : ch == 2.0 ? 2.5 : ch == 3.0 ? 1.3 : 3.0;
    float core = 0.55 + 0.45 * max(dot(normal, V), 0.0);
    emit = vKC.rgb * on * k * core * mix(0.35, 1.0, uKW.y);
    if (ch == 3.0) emit *= 0.55 + 0.7 * smoothstep(0.0, 1.0, fract(vKP.y * 0.45 + 0.1)) * (0.7 + 0.5 * nz.r);
    if (ch == 9.0) { float ph = fract((vKP.z + vKP.x) * 0.35 - uKW.x * 0.8); emit *= mix(1.0, 0.35 + 0.9 * smoothstep(0.0, 0.3, ph) * smoothstep(1.0, 0.6, ph), uKW.w); }
    alb = vKC.rgb * 0.25 + 0.02;
  } else if (id == 5) {
    alb = vec3(0.01, 0.012, 0.013);
#ifdef KM_INST
    emit = vKI * lights * 0.12 * mix(0.15, 1.0, uKW.y); // lit glass seen from afar
#endif
  } else if (id == 24) {
    // stairwell seen through an opening in solid ground: x in -1..1, descending toward +z from z = -1.8
    vec3 d = normalize(vKV); vec3 o = vKP; d.y = min(d.y, -0.02);
    d.x = abs(d.x) < 1e-4 ? 1e-4 : d.x; d.z = abs(d.z) < 1e-4 ? 1e-4 : d.z;
    float tx = ((d.x > 0.0 ? 1.0 : -1.0) - o.x) / d.x;
    float tz = ((d.z > 0.0 ? 7.0 : -2.1) - o.z) / d.z;
    float slope = 0.62; // drop per metre
    // plane y = -(z + 1.8) * slope
    float den = d.y + slope * d.z;
    float ts = den < -1e-4 ? max(0.0, (-(o.z + 1.8) * slope - o.y) / den) : 1e4;
    if (d.z > 0.0) { float tc = (1.9 - o.z) / d.z; if (o.y + d.y * tc > -0.4) tz = min(tz, tc); } // lintel over the passage
    float tf = (-3.4 - o.y) / d.y;
    float t = min(min(tx, tz), min(ts, tf));
    vec3 p = o + d * t; float depth = -p.y;
    vec3 c; float sh = 1.0;
    if (t == ts && ts < tf) {
      float u = (p.z + 1.8) / 0.29; float f = fract(u);
      // looking down the flight only treads show; looking back up it, risers take over
      float riser = clamp(-d.z / max(-d.y, 0.05) * slope, 0.0, 0.85);
      float tread = 1.0 - smoothstep(1.0 - riser - 0.02, 1.0 - riser, f);
      c = mix(vec3(0.09, 0.09, 0.085), vec3(0.24, 0.23, 0.21) * (0.55 + 0.45 * smoothstep(0.0, 0.5, f)), tread);
      c += vec3(0.10) * (1.0 - smoothstep(0.0, 0.07, abs(f - (1.0 - riser - 0.08))));
      sh = 0.6 + 0.4 * smoothstep(1.0, 0.7, abs(p.x));
    } else if (t == tf) { c = vec3(0.2, 0.19, 0.17); }
    else if (t == tx) {
      vec2 g = vec2(p.z, p.y) / vec2(0.3, 0.15); g.x += 0.5 * mod(floor(g.y), 2.0); vec2 f = abs(fract(g) - 0.5);
      float aa = 1.0 - smoothstep(0.1, 0.4, (length(gx) + length(gy)) * (1.0 + t * 0.3) / 0.15); c = vec3(0.42, 0.41, 0.36) * (1.0 - 0.3 * aa * step(0.44, max(f.x, f.y)));
      float above = p.y + max(p.z + 1.8, 0.0) * slope;
      if (abs(above - 1.3) < 0.15) c = vec3(0.08, 0.2, 0.14);
      if (abs(above - 0.9) < 0.03) c = vec3(0.5, 0.4, 0.2);
    } else { c = vec3(0.12, 0.12, 0.1); if (p.z > 5.0 && abs(p.x) < 0.75 && p.y < -1.3) c = vec3(1.2, 1.05, 0.7); }
    float glow = smoothstep(0.2, 2.6, depth) * (0.4 + 0.6 * smoothstep(-1.0, 4.0, p.z));
    alb = c * (0.7 - 0.5 * smoothstep(0.0, 2.0, depth)) * sh;
    emit = c * sh * vec3(0.85, 0.9, 0.65) * (0.03 + 0.45 * glow) * max(lights, 0.15);
    rough = 0.8;
  } else {
    // handling wear on arrises, grime in hollows and toward the ground
    float wear = smoothstep(0.45, 0.9, vKE.x * (0.4 + nf.b * 1.2)) * F2.w;
    if (id == 3 || id == 8 || id == 0 || id == 2) { alb = mix(alb, id == 0 ? alb * 1.3 : vec3(0.22, 0.21, 0.2), wear * (id == 0 ? 0.3 : 0.6)); }
    else alb = mix(alb, alb * 1.35 + 0.015, wear * 0.5);
    float grime = (1.0 - vKC.a) * 0.8 + (1.0 - smoothstep(0.0, 0.5, vKP.y)) * 0.35 * F2.w;
    grime = clamp(grime * (0.5 + nz.r), 0.0, 1.0) * (kCoat > 0.5 ? 0.5 : 1.0);
    alb = mix(alb, alb * vec3(0.55, 0.5, 0.42), grime * 0.7);
    rough = clamp(rough + grime * 0.25 + (nz.g - 0.5) * 0.12, 0.05, 1.0);
    if (id == 3) { float rust = smoothstep(0.62, 0.8, nz.r * 0.6 + nf.r * 0.5); alb = mix(alb, vec3(0.12, 0.05, 0.02), rust * 0.6); metal -= rust * 0.5; rough += rust * 0.3; }
    float wet = uKW.z * (0.4 + 0.6 * smoothstep(0.2, 0.9, Nw0.y));
    alb *= 1.0 - 0.3 * wet * (1.0 - metal) * (1.0 - kCoat);
    rough = mix(rough, min(rough, 0.2), wet * 0.6);
    if (ch == 8.0 || ch == 10.0) { // inside a lit cabin
#ifdef KM_INST
      float cab = lights;
#else
      float cab = kE.z;
#endif
      emit = alb * vKI * cab * (0.8 + 0.45 * vKN.y) * mix(0.5, 1.0, vKC.a) * mix(0.15, 1.0, uKW.y);
    }
  }
  kOcc = mix(0.25, 1.0, vKC.a); kAlb = alb; kMetal = metal; kGloss = 1.0 - smoothstep(0.1, 0.6, rough);
  kRefl = inverseTransformDirection(reflect(-V, normal), viewMatrix);
  diffuseColor.rgb = alb; totalEmissiveRadiance = emit;
#ifdef CY_PBR
  roughnessFactor = clamp(rough, 0.04, 1.0); metalnessFactor = clamp(metal, 0.0, 1.0);
#endif
#ifdef CY_GFX
  gAO = kOcc; gCav = kOcc; gRimK = 0.5;
#endif
}`,
    post: glassPass ? '' : `#ifdef USE_CLEARCOAT
  material.clearcoat *= kCoat;
#endif`,
    light: /* glsl */`{
#if !defined(CY_GFX) || !defined(CY_PBR)
  reflectedLight.indirectDiffuse *= kOcc; reflectedLight.indirectSpecular *= kOcc;
#endif
  reflectedLight.directDiffuse *= mix(1.0, kOcc, 0.5);
#ifdef KM_MAP
  reflectedLight.indirectDiffuse += vKL * kAlb * kOcc * (1.0 - kMetal * 0.5);
  reflectedLight.indirectSpecular += vKL * kOcc * max(kGloss, kCoat) * 0.25;
#endif
  float nv = clamp(abs(dot(normal, normalize(vViewPosition))), 0.0, 1.0);
  float fr = 0.04 + 0.96 * pow(1.0 - nv, 5.0);
  // the street around: dark below, a broken band of lit windows at the horizon, sky above
  float az = atan(kRefl.x, kRefl.z);
  vec3 env = mix(uKGnd, uKSky, smoothstep(-0.1, 0.5, kRefl.y));
  float band = exp(-abs(kRefl.y - 0.12) * 9.0) * (0.4 + 0.6 * step(0.5, fract(sin(floor(az * 14.0) * 91.7) * 437.5)));
  env += vec3(1.0, 0.7, 0.4) * band * 0.10 * uKW.y;
#ifdef CY_GFX
  float ek = 0.45;
#else
  float ek = 1.0;
  reflectedLight.indirectDiffuse += mix(uKGnd, uKSky, inverseTransformDirection(normal, viewMatrix).y * 0.5 + 0.5) * kAlb * 0.25 * kOcc;
#endif
  reflectedLight.indirectSpecular += env * ek * kOcc * (fr * max(kGloss, kCoat * 0.8) + kAlb * kMetal * kGloss * 1.5);
` + (glassPass ? '  reflectedLight.indirectSpecular *= 0.5; reflectedLight.directSpecular = min(reflectedLight.directSpecular, vec3(1.5));\n' : '') + `}`,
  };
}

// Hangs live references on userData without breaking Object3D.clone(), which copies userData as JSON.
export function attach(obj, key, value) { Object.defineProperty(obj.userData, key, { value, enumerable: false, writable: true, configurable: true }); }

export class Models {
  static async use(R) {
    Models.sweep(R);
    let s = stores.get(R);
    if (!s) { const n = s = { n: 0, p: Models.create(R).then(m => (n.m = m)) }; stores.set(R, s); }
    s.n++; return s.p;
  }
  // Hosts do not always dispose what they were given. Objects left behind by an earlier set are freed here.
  static track(R, root) {
    const s = stores.get(R); if (!s) return;
    const rec = { root, set: R.set, seen: false };
    (s.loose ||= new Set()).add(rec);
    let me = null; root.traverse(o => { if (!me && o.isMesh) me = o; });
    if (me) me.onBeforeRender = () => { rec.seen = true; Models.follow(R); };
    return () => s.loose.delete(rec);
  }
  static sweep(R) {
    const s = stores.get(R); if (!s?.loose) return;
    for (const rec of [...s.loose]) {
      let o = rec.root; while (o.parent) o = o.parent;
      if (o === R.scene || o === R.world) { rec.seen = true; continue; }
      if (rec.set ? rec.set !== R.set : rec.seen) rec.root.userData.dispose?.();
    }
  }
  static follow(R) {
    const m = stores.get(R)?.m; if (!m || m.held) return;
    const t = R.shared?.uTime?.value ?? 0; if (t === m.at) return; m.at = t;
    const L = lookState(R); if (L) m.sync(t, L.night, L.wet);
  }
  static release(R) {
    const s = stores.get(R); if (!s || --s.n > 0) return;
    stores.delete(R); s.p.then(m => m.dispose());
  }
  // A store and one of its libraries, or nothing held when the library cannot be had.
  static async open(R, name) {
    const lib = await Models.use(R);
    try { return [lib, await lib.load(name)]; } catch (e) { Models.release(R); throw e; }
  }
  static async create(R) {
    const m = new Models(); m.R = R; m.level = R.q?.level ?? 2;
    m.T = await useTextures(R); m.signs = signAtlas(m.T, m.level);
    m.libs = {}; m.geos = new Map(); m.own = [];
    m.U = { uKW: { value: new THREE.Vector4(0, 1, 0.6, 1) }, uKSky: { value: new THREE.Vector3(0.16, 0.2, 0.22) }, uKGnd: { value: new THREE.Vector3(0.05, 0.04, 0.03) },
      uKFin: { value: Array.from({ length: NF }, () => new THREE.Vector4(0.8, 0, 0, 0)) }, uKFin2: { value: Array.from({ length: NF }, () => new THREE.Vector4(0, 0, 1, 1)) } };
    return m;
  }
  async load(lib) {
    this.libs[lib] ||= assets.bytes(`city/${lib}.bin`).then(assets.unpack).then(P => {
      P.mats.forEach((n, i) => {
        const f = FINISH[n] || FINISH.matte, grain = ['wood', 'planks'].includes(n) ? 2.5 : ['stone', 'brick'].includes(n) ? 1.5 : 3;
        this.U.uKFin.value[i].set(f[0], f[1], S[f[2]], f[3]);
        this.U.uKFin2.value[i].set(f[4], f[5], n === 'brick' || n === 'planks' ? 1 : grain, ['chrome', 'glass', 'lamp', 'cloth', 'paper', 'rubber', 'leaf', 'news', 'poster', 'well'].includes(n) ? 0.1 : 1);
      });
      this.glassId = P.mats.indexOf('glass');
      P.total = P.v.col.length / 4; return P;
    });
    return this.libs[lib];
  }
  sync(time, night, wet) {
    this.U.uKW.value.set(time, night, wet, this.R.settings?.flash ?? 1);
    const d = 1 - night; this.U.uKSky.value.set(0.16 + d * 0.6, 0.2 + d * 0.7, 0.22 + d * 0.9); this.U.uKGnd.value.set(0.05 + d * 0.2, 0.04 + d * 0.18, 0.03 + d * 0.15);
  }

  // Decoded geometry of one model, split per part (and glass apart) or whole. split 'merged' keeps glass apart only.
  geometry(P, name, split) {
    const key = name + (split === 'merged' ? '|m' : split ? '|s' : '|w'); let g = this.geos.get(key); if (g) return g;
    const M = P.models[name]; if (!M) return null;
    const { v0, nv, i0, ni, lo, ext } = M, tot = P.total;
    const pos = new Float32Array(nv * 3);
    for (let i = 0; i < nv; i++) for (let a = 0; a < 3; a++) pos[i * 3 + a] = lo[a] + P.v.pos[a * tot + v0 + i] / 65535 * ext[a];
    const attrs = {
      position: new THREE.BufferAttribute(pos, 3),
      normal: new THREE.BufferAttribute(P.v.nor.slice(v0 * 3, (v0 + nv) * 3), 3, true),
      aCol: new THREE.BufferAttribute(P.v.col.slice(v0 * 4, (v0 + nv) * 4), 4, true),
      aExt: new THREE.BufferAttribute(P.v.ext.slice(v0 * 4, (v0 + nv) * 4), 4, true),
    };
    const idx = P.v.idx.subarray(i0, i0 + ni);
    const mk = list => {
      const geo = new THREE.BufferGeometry();
      for (const k in attrs) geo.setAttribute(k, attrs[k]);
      geo.setIndex(new THREE.BufferAttribute(nv > 65535 ? new Uint32Array(list) : new Uint16Array(list), 1));
      const bb = new THREE.Box3(), v = new THREE.Vector3();
      for (let i = 0; i < list.length; i++) bb.expandByPoint(v.fromArray(pos, list[i] * 3));
      geo.boundingBox = bb; geo.boundingSphere = bb.getBoundingSphere(new THREE.Sphere());
      this.own.push(geo); return geo;
    };
    if (!split) g = { meta: M, geo: mk(idx) };
    else {
      const col = attrs.aCol.array; g = { meta: M, parts: [] };
      for (const p of split === 'merged' ? [{ name: 'body', pivot: [0, 0, 0], start: 0, count: ni }] : M.parts) {
        const solid = [], glass = [];
        for (let i = p.start; i < p.start + p.count; i += 3) (col[idx[i] * 4 + 3] === this.glassId ? glass : solid).push(idx[i], idx[i + 1], idx[i + 2]);
        g.parts.push({ ...p, solid: solid.length ? mk(solid) : null, glass: glass.length ? mk(glass) : null });
      }
    }
    this.geos.set(key, g); return g;
  }

  hooks(inst, glass, extra, map) {
    const tex = this.T.textured;
    return { ...HEAD(inst, this.level, tex, map), ...fragHooks(glass), uniforms: { ...this.T.uniforms, ...this.U, uPiv: { value: Array.from({ length: 8 }, () => new THREE.Vector4(0, 0, 0, 0)) }, ...extra } };
  }

  // Uniforms and materials for one free-standing model.
  single({ tint = 0x808080, tint2 = 0x808080, coat = false, seed = 0, glow = [0.25, 0xffc890] } = {}) {
    const u = { kB: { value: new THREE.Vector4(tint, seed, 0, 7) }, kC: { value: new THREE.Vector4(tint2, glow[0], glow[1], 1) }, kD: { value: new THREE.Vector4(1, 0, 0, 0) }, kE: { value: new THREE.Vector4(1, 1, 1, 1) } };
    const phys = coat && this.level >= 2;
    const mat = hostMaterial(this.R, `model${this.level}${this.T.textured ? 't' : ''}${phys ? 'c' : ''}`, this.hooks(false, false, u),
      { lambert: this.level === 0, units: 3, physical: phys, params: phys ? { clearcoat: 1, clearcoatRoughness: 0.08 } : {} });
    return { u, mat, glass: () => this.glassMat ||= hostMaterial(this.R, `glass${this.level}`, this.hooks(false, true, u), { units: 3, side: THREE.DoubleSide, params: { transparent: true, depthWrite: false } }) };
  }

  // Builds an Object3D with a child per moving part. o.still folds every part into one mesh and shares the material;
  // o.merged folds them too but keeps glass and material of its own.
  object(P, name, o = {}) {
    const G = this.geometry(P, name, o.merged ? 'merged' : !o.still); if (!G) return null;
    const root = new THREE.Group(); root.name = name;
    const parts = {}, shadows = (this.R.q?.shadows || 0) > 0, own = [];
    let one;
    if (o.still) {
      const key = [o.tint, o.tint2, o.coat ? 1 : 0, o.on ?? 1, o.state ?? 7, (G.meta.glow || []).join()].join('|');
      this.shared ||= new Map();
      one = this.shared.get(key);
      if (!one) { one = this.single({ glow: G.meta.glow, ...o, seed: 0.3 }); const k = o.on ?? 1; one.u.kE.value.set(k, k * 0.6, k, k); one.u.kB.value.w = o.state ?? 7; this.shared.set(key, one); this.own.push(one.mat); }
      const me = new THREE.Mesh(G.geo, one.mat); me.castShadow = me.receiveShadow = shadows; root.add(me);
    } else {
      one = this.single({ glow: G.meta.glow, ...o }); own.push(one.mat);
      const clear = o.clearGlass !== false && this.level > 0;
      let first = true;
      for (const p of G.parts) {
        const node = new THREE.Group(); node.name = p.name; node.position.set(...p.pivot); node.userData.part = p;
        const inner = (geo, mat, glassy) => { const me = new THREE.Mesh(geo, mat); me.position.set(-p.pivot[0], -p.pivot[1], -p.pivot[2]); me.castShadow = shadows && !glassy; me.receiveShadow = shadows; if (glassy) me.renderOrder = 2; node.add(me); return me; };
        if (p.solid) { const me = inner(p.solid, one.mat); if (first) { me.userData.ownMat = true; first = false; } }
        if (p.glass) inner(p.glass, clear ? one.glass() : one.mat, clear);
        const parent = p.parent && parts[p.parent];
        if (parent) { node.position.sub(new THREE.Vector3(...parent.userData.part.pivot)); parent.add(node); } else root.add(node);
        parts[p.name] = node;
      }
    }
    // lettering, one mesh per host
    const groups = new Map();
    for (const l of G.meta.labels || []) {
      const text = o.labels?.[l.key] ?? o.labels?.[l.text] ?? (o.text !== undefined && (l.key || !G.meta.labels.some(q => q.key)) ? o.text : l.text);
      if (!text) continue;
      const host = parts[l.part] ? l.part : parts.body ? 'body' : '';
      if (!groups.has(host)) groups.set(host, []);
      groups.get(host).push({ ...l, text });
    }
    for (const [h, list] of groups) {
      const me = this.lettering(list, o.still ? `${name}|${list.map(l => l.text).join('|')}` : null); if (!me) continue;
      if (!o.still) { own.push(me.geometry); me.userData.own = true; }
      const host = parts[h] || root, pv = parts[h] ? parts[h].userData.part.pivot : [0, 0, 0];
      me.position.set(-pv[0], -pv[1], -pv[2]); host.add(me);
    }
    this.signs.flush();
    return { root, parts, u: one.u, mat: one.mat, meta: G.meta, dispose: () => { for (const d of own) d.dispose(); } };
  }

  // Lettering cards merged into one geometry.
  lettering(list, key) {
    this.letters ||= new Map();
    let geo = key && this.letters.get(key);
    if (!geo) {
      const pos = [], nor = [], uv = [], col = [], idx = [], M = new THREE.Matrix4(), E = new THREE.Euler(0, 0, 0, 'YXZ'), v = new THREE.Vector3(), n = new THREE.Vector3(), c = new THREE.Color();
      for (const l of list) {
        const g = this.signs.get(l.text, { font: l.font || 'cond', vertical: !!l.vertical }); if (!g || g.blank) continue;
        // the atlas cell carries a margin; let the letters themselves fill the box
        const pad = (g.pad || 0) * 2, fill = 1 / Math.max(0.5, 1 - pad);
        let h = l.h * fill, w = h * g.aspect; const wmax = l.w + l.h * fill * pad; if (w > wmax) { w = wmax; h = w / g.aspect; }
        M.makeRotationFromEuler(E.set(l.rx || 0, l.ry || 0, l.rz || 0, 'YXZ')).setPosition(...l.at);
        c.set(l.color ?? (l.dark ? 0x111111 : 0xe8dcc0)); n.set(0, 0, 1).transformDirection(M);
        const b = pos.length / 3;
        for (const [x, y] of [[0, 0], [1, 0], [1, 1], [0, 1]]) {
          v.set((x - 0.5) * w, (y - 0.5) * h, 0).applyMatrix4(M); pos.push(v.x, v.y, v.z); nor.push(n.x, n.y, n.z);
          uv.push(g.u + x * g.w, g.v + y * g.h); col.push(c.r, c.g, c.b, l.glow || 0);
        }
        idx.push(b, b + 1, b + 2, b, b + 2, b + 3);
      }
      if (!idx.length) return null;
      geo = new THREE.BufferGeometry();
      geo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); geo.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3));
      geo.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2)); geo.setAttribute('aLab', new THREE.Float32BufferAttribute(col, 4)); geo.setIndex(idx);
      if (key) { this.letters.set(key, geo); this.own.push(geo); }
    }
    if (!this.labelMat) {
      this.labelMat = hostMaterial(this.R, 'label', {
        uniforms: { tSigns: { value: this.signs.tex }, uKW: this.U.uKW },
        vhead: 'attribute vec4 aLab; varying vec2 vLab; varying vec4 vLabC;', vafter: 'vLab = uv; vLabC = aLab;',
        fhead: 'varying vec2 vLab; varying vec4 vLabC; uniform sampler2D tSigns; uniform vec4 uKW;',
        surface: `{ float sd = texture(tSigns, vLab).r; float w = clamp(fwidth(sd), 0.02, 0.3); float a = smoothstep(0.5 - w, 0.5 + w, sd); if (a < 0.02) discard;
        diffuseColor = vec4(vLabC.rgb * (vLabC.w > 0.0 ? 0.4 : 0.8), a); totalEmissiveRadiance = vLabC.rgb * vLabC.w * mix(0.3, 1.0, uKW.y); }`,
      }, { units: 1, params: { transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2 } });
      this.own.push(this.labelMat);
    }
    const me = new THREE.Mesh(geo, this.labelMat); me.renderOrder = 1; me.userData.label = true; me.name = 'lettering';
    return me;
  }

  // Materials for batches. o.map = { uniforms, gain } lets them take light from the city's map.
  batchMaterials(o = {}, pivots) {
    const hooks = this.hooks(true, false, o.map ? { ...o.map.uniforms, uKMap: o.map.gain } : {}, !!o.map);
    if (pivots) pivots.forEach((p, i) => { if (p.kind === 'wheel' && i < 8) hooks.uniforms.uPiv.value[i].set(p.pivot[0], p.pivot[1], p.pivot[2], p.r); });
    const key = `models${this.level}${this.T.textured ? 't' : ''}${o.map ? 'm' : ''}`;
    const mat = hostMaterial(this.R, key, hooks, { lambert: this.level === 0, units: 4 });
    const sh = (this.R.q?.shadows || 0) > 0, [d, di] = sh ? depthMaterials(key, hooks) : [];
    return { mat, d, di, dispose() { mat.dispose(); d?.dispose(); di?.dispose(); } };
  }

  // Many copies of one model. o.mats shares materials made by batchMaterials.
  instances(P, name, max, o = {}) {
    const G = this.geometry(P, name, false); if (!G) return null;
    const geo = new THREE.InstancedBufferGeometry();
    for (const k in G.geo.attributes) geo.setAttribute(k, G.geo.attributes[k]);
    geo.setIndex(G.geo.index); geo.instanceCount = 0;
    geo.boundingSphere = new THREE.Sphere(new THREE.Vector3(), 1e5);
    const data = new Float32Array(Math.max(1, max) * 16), buf = new THREE.InstancedInterleavedBuffer(data, 16, 1); buf.setUsage(THREE.DynamicDrawUsage);
    ['kA', 'kB', 'kC', 'kD'].forEach((k, i) => geo.setAttribute(k, new THREE.InterleavedBufferAttribute(buf, 4, i * 4)));
    const M = o.mats || this.batchMaterials(o, G.meta.parts);
    const mesh = new THREE.Mesh(geo, M.mat); mesh.frustumCulled = false; mesh.name = 'city:' + name; mesh.visible = false;
    mesh.matrixAutoUpdate = false; mesh.userData.city = true; mesh.userData.dynamic = true; mesh.raycast = () => {};
    const sh = !!M.d; mesh.castShadow = sh && o.cast !== false; mesh.receiveShadow = sh;
    if (sh) { mesh.customDepthMaterial = M.d; mesh.customDistanceMaterial = M.di; }
    const glow = G.meta.glow || [0.25, 0xffc890];
    const I = {
      mesh, data, n: 0, max, meta: G.meta, tris: G.geo.index.count / 3,
      set(i, x, y, z, yaw, o = {}) {
        const j = i * 16;
        data[j] = x; data[j + 1] = y; data[j + 2] = z; data[j + 3] = yaw;
        data[j + 4] = o.tint ?? 0x808080; data[j + 5] = o.seed ?? (i * 0.37) % 1; data[j + 6] = o.roll || 0; data[j + 7] = o.state ?? 7;
        data[j + 8] = o.tint2 ?? 0x808080; data[j + 9] = glow[0]; data[j + 10] = glow[1]; data[j + 11] = o.lights ?? 1;
        data[j + 12] = o.scale ?? 1; data[j + 13] = o.pitch || 0; data[j + 14] = o.bank || 0; data[j + 15] = o.extra || 0;
      },
      commit(n = I.n) { I.n = n; geo.instanceCount = n; mesh.visible = n > 0; if (n > 0) { buf.clearUpdateRanges(); buf.addUpdateRange(0, n * 16); buf.needsUpdate = true; } },
      dispose() { mesh.removeFromParent(); geo.dispose(); if (!o.mats) M.dispose(); },
    };
    return I;
  }

  dispose() { for (const o of this.own) o.dispose(); this.glassMat?.dispose(); releaseTextures(this.R); }
}
const stores = new WeakMap();
