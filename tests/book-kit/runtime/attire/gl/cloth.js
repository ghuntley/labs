// The `cloth` material family for WebGL2: fabric and worn gear in one shader, driven by a palette.
import * as THREE from '../../three.gl.js';
import { lit } from './lit.js';
import { fxUniforms, fxAdopt, castUniforms, FX_VPARS, FX_VERT, FX_PARS, FX_OUT } from './fx.js';
import { PRINT_PARS } from './print.js';

const PARS = FX_PARS + PRINT_PARS + /* glsl */`
uniform highp sampler2D tPal;
uniform vec4 uStateA;   // wear, dirt, fray, wet
uniform vec4 uStateB;   // snow, damage, 0, 0
uniform vec4 uMisc;     // metres per uv, detail strength, normal strength, seed
varying vec4 vAux;
#ifdef A_MAPS
uniform sampler2D tN; uniform sampler2D tS; uniform sampler2D tM;
#endif
#ifdef A_DETAIL
uniform mediump sampler2DArray tWeave; uniform sampler2D tMarks;
#endif
#ifdef A_VMASK
varying vec4 vMask;
#endif
#ifdef A_CAST
uniform vec4 uCastGain; uniform vec4 uCastFill; uniform vec4 uCastRim;
#endif
#ifdef A_REST
varying vec3 vRest;
#endif
#ifdef A_DECAL
varying vec3 vBindN;
#endif

// per-fragment extras shared between hooks
vec3 aT; vec3 aSheen; float aSheenR; float aCls; float aAniso; float aFuzz; float aTrans; float aWrap;

vec4 pal(int i, int k) { return texelFetch(tPal, ivec2(k, i), 0); }
float aLum(vec3 c) { return dot(c, vec3(0.2126, 0.7152, 0.0722)); }
float aSat(float x) { return clamp(x, 0.0, 1.0); }

mat3 aFrame(vec3 P, vec3 N, vec2 uv) {
  vec3 q0 = dFdx(P), q1 = dFdy(P); vec2 s0 = dFdx(uv), s1 = dFdy(uv);
  vec3 a = cross(q1, N), b = cross(N, q0);
  vec3 T = a * s0.x + b * s1.x, B = a * s0.y + b * s1.y;
  float d = max(dot(T, T), dot(B, B)); float k = d > 0.0 ? inversesqrt(d) : 0.0;
  return mat3(T * k, -B * k, N);   // +y of the map points up the image, against v
}

float aCharlie(float r, float NoH) { float i = 1.0 / max(r, 0.07); float s = max(1.0 - NoH * NoH, 0.0078125); return (2.0 + i) * pow(s, i * 0.5) / 6.2831853; }
float aVisCloth(float NoV, float NoL) { return aSat(1.0 / (4.0 * (NoL + NoV - NoL * NoV) + 1e-4)); }
float aGGXaniso(float NoH, float ToH, float BoH, float at, float ab) { float a2 = at * ab; vec3 v = vec3(ab * ToH, at * BoH, a2 * NoH); float w = a2 / max(dot(v, v), 1e-7); return a2 * w * w * 0.3183099; }
`;

const SURFACE = /* glsl */`
int si = int(vAux.x * 255.0 + 0.5);
vec4 p0 = pal(si, 0), p1 = pal(si, 1), p2 = pal(si, 2), p3 = pal(si, 3), p4 = pal(si, 4), p5 = pal(si, 5), p6 = pal(si, 6);
vec3 base = p0.rgb; float rough = p0.a, metal = p1.a;
aCls = p2.z; aAniso = p2.w; aSheenR = p2.y;
float sheen = p2.x, inner = vAux.y;
bool soft = aCls < 5.5, isMetal = aCls > 5.5 && aCls < 6.5, isPaint = aCls > 6.5 && aCls < 7.5;
float locked = p5.w;

vec2 uv = vKitUv; vec3 nT = vec3(0.0, 0.0, 1.0); float ao = 1.0, shade = 1.0, mix2 = 0.0;
vec3 mk = vec3(0.3, 0.2, 0.5);
#ifdef A_MAPS
  vec3 tn = texture2D(tN, uv).rgb, ts = texture2D(tS, uv).rgb; mk = texture2D(tM, uv).rgb;
  nT.xy = (tn.xy * 2.0 - 1.0) * uMisc.z; nT.z = sqrt(max(1.0 - dot(nT.xy, nT.xy), 0.05)); ao = tn.z;
  shade = ts.r * 2.0; rough += ts.g - 0.5; mix2 = ts.b;
#endif
#ifdef A_VMASK
  mk = vec3(vMask.r, vMask.g, 0.5); ao = vMask.a;
#endif
#ifndef A_MAPS
  base *= s.albedo; ao = s.ao;
  #ifdef A_PBRMAP
  rough = s.rough; metal = s.metal;
  #endif
#endif
mat3 fr = aFrame(s.P, s.N, uv);
vec2 m = uv * uMisc.x;   // metres

float wear = aSat(p3.w + uStateA.x), dirt = aSat(p4.a + uStateA.y), fray = aSat(p5.y + uStateA.z);
float wet = aSat(max(uStateA.w, kitWet())), snow = aSat(max(uStateB.x, kitSnow())), dmg = aSat(p5.x + uStateB.y);

float cav = 0.5; vec3 marks = vec3(0.5, 0.0, 0.5), marks2 = marks;
#ifdef A_DETAIL
  vec2 wuv = m * p3.y;
  #if KIT_Q >= 3
  if (p6.x > 0.0) {
    // parallax for deep weaves: mail, quilting, heavy knit. p6.x is depth in tiles.
    vec3 vt = vec3(dot(s.V, fr[0]), -dot(s.V, fr[1]), max(dot(s.V, s.N), 0.3));
    vec2 st = -vt.xy / vt.z * p6.x / 6.0; vec2 gx = dFdx(wuv), gy = dFdy(wuv);
    float lay = 0.0; vec2 cu = wuv; float hh = 1.0 - textureGrad(tWeave, vec3(cu, p3.x), gx, gy).b;
    for (int i = 0; i < 6; i++) { if (lay >= hh) break; cu += st; lay += 1.0 / 6.0; hh = 1.0 - textureGrad(tWeave, vec3(cu, p3.x), gx, gy).b; }
    wuv = mix(wuv, cu, aSat(1.0 - length(gx) * 8.0));
  }
  #endif
  vec3 wv = texture(tWeave, vec3(wuv, p3.x)).rgb;
  float dk = p3.z * uMisc.y;
  cav = mix(0.5, wv.b, min(dk, 1.5));
  nT.xy += (wv.xy * 2.0 - 1.0) * dk;
  marks = texture2D(tMarks, m * 1.7 + uMisc.w).rgb;
  if (p6.w > 0.0) {
    // slubs: long streaks down the warp, as in denim and linen
    float sl = texture2D(tMarks, vec2(m.x * 40.0, m.y * 2.5) + uMisc.w).r - 0.5;
    sl += (texture2D(tMarks, vec2(m.x * 90.0, m.y * 6.0) + uMisc.w).r - 0.5) * 0.6;
    cav += sl * 0.12 * p6.w; mk.r += sl * 0.05 * p6.w;
  }
  #if KIT_Q >= 2
  marks2 = texture2D(tMarks, m * 5.3 + uMisc.w * 1.7).rgb;
  #else
  marks2 = marks;
  #endif
#endif
nT = normalize(nT);

vec4 p7 = pal(si, 7);
if (p7.x > 0.5) {
  vec4 p8 = pal(si, 8), p9 = pal(si, 9);
  vec2 pq = prR(p7.z) * m * p7.y;
  float pw = max(length(fwidth(pq)), 1e-4);
  vec2 pr = prPattern(int(p7.x + 0.5), pq, pw);
  base = mix(mix(base, p8.rgb, pr.x * p7.w), p9.rgb, pr.y * p7.w);
}
float dglow = 0.0; vec4 dec = vec4(0.0);
#ifdef A_DECAL
  dec = prDecal(floor(vAux.w * 255.0 + 0.5), normalize(vBindN), dglow);
  dec.a *= 1.0 - inner;
  base = mix(base, dec.rgb, dec.a);
#endif
vec3 col = mix(base, p1.rgb, mix2 * (1.0 - dec.a)) * shade;
float tone = cav - 0.5;
tone *= p6.y;
if (soft) { col *= 1.0 + tone * (aCls > 2.5 && aCls < 3.5 ? 0.5 : 0.7); rough -= tone * 0.25; }
else if (isMetal) { col *= max(1.0 + tone * 0.9, 0.05); rough += tone * -0.35 + (marks.r - 0.5) * 0.12; }
else { col *= 1.0 + tone * 0.25; rough += tone * 0.2 + (marks.r - 0.5) * 0.08; }

// ---- wear: where the surface rubs
float wn = marks.r * 0.6 + marks2.r * 0.4;
// cloth fades in broad, soft gradients; hard surfaces wear in patches
float wm = soft ? aSat(mk.r * (0.35 + wear * 1.5) + wear * 0.25 - 0.12 + (wn - 0.5) * 0.22 * wear * 2.0 * aSat(mk.r * 3.0)) * aSat(wear * 8.0)
                : aSat((mk.r * 0.9 + wear * 0.75 - 0.75 + (wn - 0.5) * 0.7) * 3.0) * step(0.001, wear);
wm *= 1.0 - mix2 * 0.7;
if (soft) {
  if (aCls > 2.5 && aCls < 3.5) { // leather rubs pale and smoother, cracks in creases
    col = mix(col, p4.rgb * shade * (1.0 + tone), wm * 0.6); rough = mix(rough, rough * 0.8 + 0.1, wm);
    col *= 1.0 - marks2.g * wear * 0.3;
  } else {
    float fw = wm * wm * (3.0 - 2.0 * wm);
    col = mix(col, p4.rgb * shade * (1.0 + tone * 1.2), fw * 0.62); rough += fw * 0.06; sheen += fw * 0.1;
  }
} else if (isMetal) {
  col = mix(col * (1.0 - 0.25 * wear * (1.0 - wm)), min(col * 1.25 + 0.04, vec3(1.0)), wm);
  rough = mix(rough + wear * 0.18 * marks.r, rough * 0.7, wm);
  rough += marks.g * (0.1 + wear * 0.3); nT.x += marks.g * 0.15 * wear;
} else if (isPaint) {
  float chip = aSat((mk.r * 1.1 + wear * 0.8 - 0.95 + (marks2.b - 0.5) * 0.9) * 8.0) + marks.g * wear * 0.8;
  chip = aSat(chip) * step(0.001, wear);
  col = mix(col * (1.0 - 0.12 * wear * wn), p4.rgb, chip); metal = mix(metal, 1.0, chip); rough = mix(rough + wear * 0.15 * wn, 0.38, chip);
} else if (aCls < 8.5) {
  col = mix(col, col * 1.3 + 0.03, wm * 0.5 + marks.g * wear * 0.4); rough += (wm + marks.g) * 0.2 * wear;
}

// ---- damage: scorches, gouges and, on loose adult cloth, small tears
if (dmg > 0.001) {
  // a few broad scorches with soft, sooty edges
  float dn = marks.r * 0.75 + marks2.r * 0.15 + marks2.b * 0.1 + mk.r * 0.08;
  float scorch = aSat((dn - (0.95 - dmg * 0.36)) * 6.0) * aSat(dmg * 4.0);
  float gouge = aSat(marks.g * 1.5 + marks2.g) * dmg;
  col = mix(col, col * 0.2 + 0.006, scorch * scorch * (3.0 - 2.0 * scorch) * 0.85); rough = mix(rough, 0.9, scorch); metal *= 1.0 - scorch * 0.7; sheen *= 1.0 - scorch;
  if (soft) {
    col *= 1.0 - gouge * 0.4;
    #if defined(A_TEARS)
    if (locked < 0.5 && vAux.z > 0.5) { float tear = (marks2.b * 0.6 + marks.r * 0.4 + mk.r * 0.25) - (1.12 - dmg * 0.3); if (tear > 0.0) discard; col *= 1.0 - aSat(1.0 + tear * 30.0) * 0.5; }
    #endif
  } else { nT.xy += gouge * 0.5; col = mix(col, vec3(0.5), gouge * 0.5 * float(isPaint || isMetal)); }
}
#if defined(A_TEARS)
if (fray > 0.001 && soft && locked < 0.5 && vAux.z > 0.5) { if (mk.r > 0.55 && marks2.b + (mk.r - 0.8) * 2.0 > 1.25 - fray * 0.6) discard; }
#endif

// ---- fraying: edges and rubbed places go pale and fuzzy, with loose threads
if (fray > 0.001 && soft) {
  float fz = aSat((mk.r - 0.45 + (marks2.b - 0.5) * 0.5) * 3.0) * fray;
  float thr = step(0.5, fract(m.x * 420.0 + marks.r * 3.0)) * 0.5 + step(0.6, fract(m.y * 380.0 + marks2.r * 3.0)) * 0.5;
  col = mix(col, mix(p4.rgb, vec3(aLum(p4.rgb)), 0.5) * (0.8 + 0.4 * thr), fz * 0.6);
  rough = mix(rough, 1.0, fz); sheen += fz * 0.3; nT.xy += (vec2(thr, marks2.b) - 0.5) * fz * 0.4;
}

// ---- dirt gathers low and in hollows
float dm = aSat((mk.g * 0.7 + dirt * 1.1 - 0.45 + (wn - 0.5) * 0.7 + (0.5 - mk.b) * 0.4 + (1.0 - ao) * 0.3) * 1.6) * aSat(dirt * 5.0);
vec3 soil = mix(vec3(0.11, 0.085, 0.06), vec3(0.22, 0.18, 0.13), marks2.r * 0.6);
col = mix(col, mix(col * 0.5, soil, 0.65), dm * 0.8);
rough = mix(rough, 0.92, dm * 0.8); metal *= 1.0 - dm * 0.8; sheen *= 1.0 - dm * 0.6;

// ---- wet
if (wet > 0.001) {
  float w = aSat(wet * 1.3 - 0.3 * marks.r + (0.5 - mk.b) * 0.3);
  float por = soft ? (aCls > 4.5 ? 0.25 : aCls > 2.5 && aCls < 3.5 ? 0.5 : 1.0) : 0.15;
  col *= mix(1.0, 0.5, w * por); col = mix(vec3(aLum(col)), col, 1.0 + 0.15 * w * por);
  // soaked woven cloth stays mostly matt; leather and synthetics take a film of water
  float film = !soft ? min(rough, 0.12) : por < 0.9 ? 0.3 : 0.58;
  rough = mix(rough, film, w * (soft ? 0.85 : 1.0)); sheen *= 1.0 - w * 0.7;
  nT.xy *= 1.0 - 0.4 * w * por;
}
vec3 Nw = normalize(fr * normalize(nT));
// ---- snow settles on upward faces
if (snow > 0.001) {
  float up = normalize(mix(s.Ng, Nw, 0.3)).y;
  float sm = aSat((up - (0.95 - snow * 0.75) + (marks.r - 0.5) * 0.35 + (marks2.b - 0.5) * 0.25 + (mk.b - 0.5) * 0.3) * 3.0) * aSat(ao * 1.5 - 0.3) * aSat(snow * 4.0);
  // frost and clinging flakes elsewhere
  float frost = snow * float(soft) * (0.05 + 0.2 * aSat(mk.b - 0.3) + 0.3 * aSat((marks2.b - 0.8) * 5.0)) * (0.6 + 0.4 * marks.r);
  sm = max(sm, frost);
  col = mix(col, vec3(0.78, 0.82, 0.88), sm * 0.92); rough = mix(rough, 0.65, sm); metal *= 1.0 - sm; sheen = mix(sheen, 0.3, sm);
  Nw = normalize(mix(Nw, s.Ng, sm * 0.5));
}

// inside faces are dimmer
col *= 1.0 - inner * 0.35; ao *= 1.0 - inner * 0.4;
if (!gl_FrontFacing) { ao *= 0.7; }

s.albedo = max(col, 0.0); s.rough = clamp(rough, 0.06, 1.0); s.metal = aSat(metal); s.N = Nw; s.ao = ao;
aT = normalize(fr[1] - Nw * dot(fr[1], Nw) + 1e-5);
vec3 tint = s.albedo / max(max(s.albedo.r, max(s.albedo.g, s.albedo.b)), 0.02);
aSheen = mix(vec3(1.0), tint, 0.6) * sheen * (0.25 + 0.75 * sqrt(aSat(aLum(s.albedo) * 4.0)));
aFuzz = 0.0; aWrap = 0.0; aTrans = 0.0; s.specular = 1.0;
if (aCls < 0.5) { s.specular = 0.5; aWrap = 0.25; aFuzz = 1.0; }
else if (aCls < 1.5) { s.specular = 1.0; aSheen *= 0.6; }
else if (aCls < 2.5) { s.specular = 0.2; aSheen = mix(tint, s.albedo * 3.0, 0.5) * sheen * 1.2; s.albedo *= 0.55; aFuzz = 1.0; }
else if (aCls < 3.5) { s.specular = 1.0; }
else if (aCls < 4.5) { s.specular = 0.4; aWrap = 0.5; aFuzz = 1.0; s.albedo *= 0.75 + 0.5 * cav; }
else if (aCls < 5.5) { s.specular = 0.9; aWrap = 0.1; }
if (p6.z > 0.0) s.specular = p6.z;
float expo = 1.0 / max(kitExposure(), 1e-3);
if (aCls > 8.5) { s.emissive += base * max(p5.z, 0.0) * (0.6 + 0.4 * shade) * expo * 0.5; }
if (dglow > 0.0) s.emissive += dec.rgb * dec.a * dglow * expo;
#if defined(A_MAPS)
s.sunVis = mix(1.0, ao, 0.35);
#endif
#ifdef A_REST
fxSurface(s, vRest);
#else
fxSurface(s, vKitLocal);
#endif
`;

const DIRECT = /* glsl */`
float nl = dot(s.N, l.L), NoL = max(nl, 0.0), NoV = max(dot(s.N, s.V), 1e-3);
vec3 H = normalize(l.L + s.V + 1e-5); float NoH = aSat(dot(s.N, H)), VoH = aSat(dot(s.V, H));
vec3 lc = l.color;
float a = max(s.rough * s.rough, 0.003);
vec3 f0 = mix(vec3(0.04 * s.specular), s.albedo, s.metal);
vec3 F = kitF_Schlick(f0, VoH);
float D = aAniso > 0.01 ? aGGXaniso(NoH, dot(aT, H), dot(cross(s.N, aT), H), max(a * (1.0 + aAniso), 0.01), max(a * (1.0 - aAniso * 0.8), 0.01)) : kitD_GGX(NoH, a);
vec3 spec = F * min(D * kitV_Smith(NoV, NoL, a), 60.0) * NoL;
float dif = aSat((nl + aWrap) / (1.0 + aWrap)); dif = mix(NoL, dif * dif * (3.0 - 2.0 * dif) * 0.5 + dif * 0.5, step(0.01, aWrap));
vec3 dc = s.albedo * (1.0 - s.metal);
// light bleeding through fibres warms the terminator
vec3 dd = dc * dif * (1.0 - F * (1.0 - aFuzz));
if (aFuzz > 0.0) dd += dc * dc * aSat(dif - NoL + 0.15 * (1.0 - NoL)) * 0.6 * step(-aWrap, nl);
vec3 sh = aSheen * aCharlie(aSheenR * aSheenR + 0.05, NoH) * aVisCloth(NoV, NoL) * aSat(nl * 0.8 + 0.2);
diffuse += lc * l.diffuse * dd * 0.3183099 * (1.0 - 0.25 * aSat(aLum(aSheen)));
specular += lc * l.specular * (spec + min(sh, vec3(2.0)));
`;
const CAST_DIRECT = 'diffuse *= uCastGain.rgb; specular *= uCastGain.rgb;';
const CAST_INDIRECT = `
diffuse *= uCastGain.rgb; specular *= uCastGain.rgb;
diffuse += dc * uCastFill.rgb * (0.4 * 0.3183099) * occ;
diffuse += uCastRim.rgb * (dc * 1.5 + 0.03) * (pow(1.0 - NoV, 3.0) * 0.3183099) * i.ao;`;

const INDIRECT = /* glsl */`
float NoV = max(dot(s.N, s.V), 1e-3);
vec3 f0 = mix(vec3(0.04 * s.specular), s.albedo, s.metal);
vec3 F = kitEnvBRDF(f0, s.rough, NoV);
vec3 dc = s.albedo * (1.0 - s.metal);
// multi-bounce occlusion keeps creases coloured
vec3 ga = 2.0404 * dc - 0.3324, gb = -4.7951 * dc + 0.6417, gc = 2.7552 * dc + 0.6903;
vec3 occ = max(vec3(i.ao), ((i.ao * ga + gb) * i.ao + gc) * i.ao);
diffuse += i.E * dc * 0.3183099 * occ * (1.0 - F * 0.5);
float rim = pow(1.0 - NoV, 4.0 - 2.0 * aSheenR);
vec3 sp = i.radiance * F * i.specOcc * mix(1.0, 0.6, aFuzz);
sp += i.E * 0.3183099 * aSheen * (0.05 + 0.6 * rim) * i.ao;
specular += sp;
`;

export function clothMaterial(engine, o) {
  const q = engine.q.level, defines = {};
  if (o.maps) defines.A_MAPS = 1;
  if (o.weave && q >= 1) defines.A_DETAIL = 1;
  if (o.vmask) defines.A_VMASK = 1;
  if (o.tears && q >= 1) defines.A_TEARS = 1;
  if (o.decals) defines.A_DECAL = 1;
  // on a cast figure, clothing takes the same light metering, fill and rim as the skin
  const C = castUniforms(o.figure);
  if (C) defines.A_CAST = 1;
  if (o.figure) defines.A_REST = 1;
  const x = o.extra || {};
  if (x.roughnessMap?.isTexture || x.metalnessMap?.isTexture) defines.A_PBRMAP = 1;
  const U = {
    ...fxUniforms(),
    tPal: { value: o.palette }, uStateA: { value: new THREE.Vector4(0, 0, 0, 0) }, uStateB: { value: new THREE.Vector4(0, 0, 0, 0) },
    uMisc: { value: new THREE.Vector4(o.uvm || 1, o.detail ?? 1, o.normalScale ?? 1, o.seed || 0) },
  };
  U.uFxC.value.y = engine.comfort?.motion ?? 1;
  fxAdopt(U, o.figure);
  if (C) Object.assign(U, { uCastGain: C.cGain, uCastFill: C.cFillC, uCastRim: C.cRimC });
  if (o.decals) Object.assign(U, { tDecal: { value: o.decals.texture }, uDec: { value: o.decals.u } });
  if (o.maps) Object.assign(U, { tN: { value: o.maps.n }, tS: { value: o.maps.s }, tM: { value: o.maps.m } });
  if (defines.A_DETAIL) Object.assign(U, { tWeave: { value: o.weave }, tMarks: { value: o.marks } });
  const base = { color: 0xffffff, roughness: 0.8, metalness: 0, side: o.side ?? THREE.DoubleSide };
  if (!o.maps) {
    Object.assign(base, x);
    if (defines.A_PBRMAP) { base.roughness = x.roughness ?? 1; base.metalness = x.metalness ?? (x.metalnessMap ? 1 : 0); }
    if (o.map?.isTexture) base.map = o.map; if (o.normalMap?.isTexture) base.normalMap = o.normalMap; if (o.vertexColors) base.vertexColors = true;
  }
  const direct = C ? `{${q >= 1 ? DIRECT : 'kitBRDF(s, l, diffuse, specular);'}${CAST_DIRECT}}` : q >= 1 ? DIRECT : undefined;
  const indirect = C ? (q >= 1 ? INDIRECT + CAST_INDIRECT : `kitAmbient(s, i, diffuse, specular);${CAST_DIRECT}`) : q >= 1 ? INDIRECT : undefined;
  const m = lit(engine, base, {
    key: 'attire-cloth', defines, uniforms: U, samplers: o.maps ? (o.decals ? 7 : 6) : 3, character: o.character ?? true, backLight: true, bake: o.bake,
    ...(C ? { assist: false } : {}), ...(o.cutaway != null ? { cutaway: o.cutaway } : {}),
    vertexPars: `${FX_VPARS}
${o.maps || o.aux ? 'attribute vec4 aAux;' : ''} varying vec4 vAux; ${o.vmask ? 'attribute vec4 mask; varying vec4 vMask;' : ''} ${o.decals ? 'varying vec3 vBind; varying vec3 vBindN;' : ''} ${o.figure ? 'varying vec3 vRest;' : ''}`,
    vertex: `${o.maps || o.aux ? 'vAux = aAux;' : 'vAux = vec4(0.0);'} ${o.vmask ? 'vMask = mask;' : ''} ${o.decals ? 'vBind = position; vBindN = normal;' : ''} ${o.figure ? 'vRest = position;' : ''}${FX_VERT}`,
    pars: PARS, surface: SURFACE, direct, indirect, output: FX_OUT,
  });
  return m;
}
