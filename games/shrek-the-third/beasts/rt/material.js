// One physically based uber-material per figure. Each vertex names a row in the model's surface table,
// so skin, cloth, leather, metal, hair and eyes share a single draw call.
import * as THREE from '../../vendor/three.module.min.js';
import { detailTexture, LAYER } from './detail.js';
import { KIND } from '../build/geo.js';

// kind -> [layer, variation, sheen, pattern mode]
// pattern: 0 variation only, 1 mask->c2, 2 plaid, 3 stripes, 4 tabby, 5 spots, 6 darken by mask
const K = {
  skin: ['skin', 0.10, 0.15, 0], cloth: ['weave', 0.16, 0.5, 0], leather: ['leather', 0.3, 0.1, 0], metal: ['metal', 0.18, 0, 0], hair: ['hair', 0.35, 0.5, 0], fur: ['fur', 0.35, 0.7, 0],
  eye: ['noise', 0, 0, 0], gloss: ['noise', 0.04, 0, 0], scales: ['scales', 0.6, 0.1, 6], wood: ['wood', 0.35, 0, 0], cookie: ['cookie', 0.35, 0.1, 0], mail: ['mail', 1, 0, 6],
  brocade: ['brocade', 1, 0.5, 1], velvet: ['wool', 0.12, 1.2, 0], feather: ['feather', 0.4, 0.4, 0], glow: ['noise', 0, 0, 0], mouth: ['noise', 0.1, 0, 0], knit: ['knit', 0.4, 0.6, 0],
  plaid: ['weave', 1, 0.4, 2], stripes: ['weave', 1, 0.4, 3], leaf: ['leaf', 0.6, 0.2, 1], horn: ['wood', 0.25, 0, 0], bark: ['bark', 0.8, 0, 6], quilt: ['quilt', 0.5, 0.4, 6],
  tabby: ['fur', 1, 0.7, 4], satin: ['weave', 0.06, 0.9, 0], wool: ['wool', 0.25, 0.6, 0], spots: ['skin', 1, 0.1, 5], trim: ['trim', 1, 0.3, 1], linen: ['linen', 0.2, 0.4, 0], gem: ['noise', 0, 0, 0], card: ['hair', 0.4, 0.5, 0],
};
export const MAXM = 48;

// Surface table: 4 texels per material.
export function surfaceTable(mats) {
  const n = Math.max(1, mats.length), d = new Float32Array(n * 16);
  mats.forEach((m, i) => {
    const [layer, vary, sheen, pat] = K[m.kind] || K.cloth, o = i * 16;
    d.set([m.rough, m.metal, m.scale, m.bump, m.c2[0], m.c2[1], m.c2[2], m.wear, LAYER[layer], m.vary ?? vary, m.sheen ?? sheen, m.pat || pat, m.sss, m.emit, m.slot || 0, m.fur || 0], o);
  });
  const t = new THREE.DataTexture(d, 4, n, THREE.RGBAFormat, THREE.FloatType); t.needsUpdate = true; t.minFilter = t.magFilter = THREE.NearestFilter;
  return t;
}

const VERT_PARS = /* glsl */`
attribute vec4 aCol; attribute vec4 aSurf; attribute vec2 aUv;
uniform highp sampler2D uTable;
uniform vec4 uFx3; // frizz, inflate, time, seed
uniform vec3 uTint[4];
varying vec4 vCol; varying vec2 vDuv; varying vec3 vRest; varying vec3 vRestN;
flat varying vec4 vM0; flat varying vec4 vM1; flat varying vec4 vM2; flat varying vec4 vM3; flat varying float vKind;
varying vec2 vAux;
#ifdef CAST_FUR
attribute float aFur; uniform vec4 uFur; varying float vShell; // length, shells, strand scale, droop
#endif
`;
const VERT_MAIN = /* glsl */`
{ int row = int(aSurf.x + 0.5);
  vM0 = texelFetch(uTable, ivec2(0, row), 0); vM1 = texelFetch(uTable, ivec2(1, row), 0); vM2 = texelFetch(uTable, ivec2(2, row), 0); vM3 = texelFetch(uTable, ivec2(3, row), 0);
  vKind = aSurf.y; vAux = aSurf.zw / 255.0;
  vCol = vec4(aCol.rgb * aCol.rgb, aCol.a); vDuv = aUv; vRest = position; vRestN = normal;
  int slot = int(vM3.z + 0.5); if (slot > 0) vCol.rgb *= uTint[slot - 1];
  transformed += objectNormal * (uFx3.x * vM3.w * (0.6 + 0.8 * fract(sin(dot(floor(position * 60.0), vec3(12.9898, 78.233, 37.719))) * 43758.5453)));
  #ifdef CAST_FUR
  vShell = (float(gl_InstanceID) + 1.0) / uFur.y;
  float fl = (uFur.x + uFx3.x * 0.6) * aFur;
  transformed += objectNormal * fl * vShell;
  transformed.y -= fl * uFur.w * vShell * vShell * 0.6;
  #endif
}`;

const FRAG_PARS = /* glsl */`
uniform highp sampler2DArray uDetail;
uniform vec4 uFx0; // flash, glow, magic, wet
uniform vec4 uFx1; // mud, soot, ghost, blush
uniform vec4 uFx2; // gloweyes, pupil, stink, height
uniform vec4 uFx3;
uniform vec4 uEye; // iris size, pupil size, slit, limbal
uniform vec3 uGlowCol; uniform vec3 uSss;
varying vec4 vCol; varying vec2 vDuv; varying vec3 vRest; varying vec3 vRestN;
flat varying vec4 vM0; flat varying vec4 vM1; flat varying vec4 vM2; flat varying vec4 vM3; flat varying float vKind;
varying vec2 vAux;
#ifdef CAST_FUR
uniform vec4 uFur; uniform sampler2D uStrand; varying float vShell;
#endif
float cSss, cSheen, cAO, cHair, cEye; vec3 cSssCol; vec2 cNrm; float cH;
float cHash(vec3 p) { p = fract(p * 0.3183099 + 0.1); p *= 17.0; return fract(p.x * p.y * p.z * (p.x + p.y + p.z)); }
`;

const FRAG_COLOR = /* glsl */`
vec3 cAlb = vCol.rgb; float cRough = vM0.x, cMetal = vM0.y; cSss = vM3.x; cSheen = vM2.z; cAO = vCol.a; cNrm = vec2(0.0); cH = 1.0; cHair = 0.0; cEye = 0.0;
vec3 cEmit = cAlb * vM3.y;
int kind = int(vKind + 0.5);
float hs = uFx2.w;
vec3 rp = vRest / hs;
vec4 nz = texture(uDetail, vec3(rp.xy * 1.7 + rp.z * 0.9, ${LAYER.noise}.0));
#ifdef CAST_FUR
vec3 an3 = abs(normalize(vRestN)); vec2 fq = (an3.x > an3.y && an3.x > an3.z ? vRest.zy : an3.y > an3.z ? vRest.xz : vRest.xy) * uFur.z;
vec2 strand = texture(uStrand, fq).rg;
float fpx = length(fwidth(fq)) * 32.0; // strands per pixel
float fcover = strand.r * 1.35 - vShell * (0.8 + 0.3 * nz.a);
// far away the strands blur together; thin the layers out with a dither instead of aliasing
float ffar = smoothstep(0.6, 1.6, fpx);
float fdith = fract(52.9829189 * fract(dot(gl_FragCoord.xy, vec2(0.06711056, 0.00583715))));
if (mix(fcover, (0.55 - vShell) * 0.8 - fdith * 0.4 + 0.2, ffar) < 0.0) discard;
#endif
if (kind == ${KIND.eye}) {
  // Eyeball: vDuv is the offset from the gaze axis in eyeball radii. Iris sits below the cornea.
  cEye = 1.0;
  vec3 V = normalize(vViewPosition);
  vec2 e = vDuv;
  #ifdef CAST_HQ
  { vec3 dp1 = dFdx(-vViewPosition), dp2 = dFdy(-vViewPosition); vec2 du1 = dFdx(vDuv), du2 = dFdy(vDuv); vec3 N0 = normalize(vNormal);
    vec3 p2 = cross(dp2, N0), p1 = cross(N0, dp1); vec3 T = p2 * du1.x + p1 * du2.x, B = p2 * du1.y + p1 * du2.y; float im = inversesqrt(max(max(dot(T, T), dot(B, B)), 1e-20));
    e -= vec2(dot(V, T * im), dot(V, B * im)) * 0.10 * (1.0 - smoothstep(0.2, 0.6, length(vDuv))); }
  #endif
  float r = length(e), ir = uEye.x, an = atan(e.y, e.x);
  vec2 pq = e / ir; pq.x *= mix(1.0, 3.2, uEye.z); pq.y *= mix(1.0, 0.62, uEye.z);
  float pr = length(pq), ps = uEye.y * (1.0 + uFx2.y);
  float fib = texture(uDetail, vec3(an * 0.6, r * 0.8, ${LAYER.hair}.0)).a;
  float fib2 = texture(uDetail, vec3(an * 1.3 + 0.3, r * 2.0, ${LAYER.noise}.0)).a;
  vec3 iris = cAlb * (0.55 + 0.9 * fib) ;
  iris = mix(iris * 1.5 + vM1.rgb * 0.5, iris, smoothstep(ps, ps + 0.45, pr));
  iris *= mix(1.0, 0.25, smoothstep(0.72, 1.0, r / ir) * uEye.w);
  iris *= 0.85 + 0.3 * fib2;
  iris = mix(vec3(0.012, 0.008, 0.008), iris, smoothstep(ps - 0.04, ps + 0.04, pr));
  vec3 sclera = mix(vec3(0.86, 0.83, 0.80), vec3(0.75, 0.5, 0.45), smoothstep(0.55, 1.0, length(vDuv)) * 0.6);
  float aa = fwidth(r) + 0.004;
  cAlb = mix(iris, sclera, smoothstep(ir - aa, ir + aa * 2.0, r));
  cAlb *= mix(1.0, 0.55, smoothstep(0.0, 0.7, vDuv.y)); // lid shadow
  cRough = 0.06;
  if (uFx2.x > 0.0) { vec3 g = mix(vec3(1.0, 0.08, 0.03), vec3(1.0, 0.7, 0.2), 1.0 - smoothstep(0.0, 0.5, r)); cAlb = mix(cAlb, g * 0.5, uFx2.x); cEmit += g * uFx2.x * 3.0; }
} else {
  vec2 duv = vDuv * vM0.z;
  int pat = int(vM2.w + 0.5);
  #ifdef CAST_HQ
  if (vM0.w > 0.9) { // parallax relief on deep surfaces
    vec3 V = normalize(vViewPosition), N0 = normalize(vNormal);
    vec3 dp1 = dFdx(-vViewPosition), dp2 = dFdy(-vViewPosition); vec2 du1 = dFdx(duv), du2 = dFdy(duv);
    vec3 p2 = cross(dp2, N0), p1 = cross(N0, dp1); vec3 T = p2 * du1.x + p1 * du2.x, B = p2 * du1.y + p1 * du2.y; float im = inversesqrt(max(max(dot(T, T), dot(B, B)), 1e-20));
    vec2 off = vec2(dot(V, T * im), dot(V, B * im)) / max(dot(V, N0), 0.35) * 0.035 * vM0.w;
    vec2 gx = du1, gy = du2; float lod = 1.0 - smoothstep(0.02, 0.08, length(gx) + length(gy));
    if (lod > 0.0) { off *= lod / 6.0; float dep = 0.0; vec2 q = duv; float h = 1.0 - textureGrad(uDetail, vec3(q, vM2.x), gx, gy).b;
      for (int i = 0; i < 6; i++) { if (dep >= h) break; q -= off; dep += 1.0 / 6.0; h = 1.0 - textureGrad(uDetail, vec3(q, vM2.x), gx, gy).b; }
      duv = q; }
  }
  #endif
  vec4 dt = texture(uDetail, vec3(duv, vM2.x));
  cNrm = (dt.rg * 2.0 - 1.0) * vM0.w; cH = dt.b;
  float vary = vM2.y;
  if (pat == 0) cAlb *= 1.0 + (dt.a - 0.5) * vary * 1.6;
  else if (pat == 1) { cAlb = mix(cAlb, vM1.rgb, dt.a * vary); if ((kind == ${KIND.brocade} || kind == ${KIND.trim}) && cMetal >= 0.0) { cMetal = mix(cMetal * 0.2, max(cMetal, 0.55), dt.a); cRough = mix(cRough, 0.35, dt.a); } cMetal = max(cMetal, 0.0); }
  else if (pat == 6) cAlb *= mix(1.0, 0.25 + 0.95 * dt.a, vary);
  else {
    vec2 q = duv; float m = 0.0; float w = fwidth(q.x) + fwidth(q.y);
    if (pat == 2) { vec2 f = abs(fract(q) - 0.5); float a = smoothstep(0.25 + w, 0.25 - w, f.x), b = smoothstep(0.25 + w, 0.25 - w, f.y); float th = smoothstep(0.04 + w, 0.04 - w, abs(f.x - 0.36)) + smoothstep(0.04 + w, 0.04 - w, abs(f.y - 0.36));
      m = (a + b) * 0.5; cAlb = mix(cAlb, vM1.rgb, m); cAlb *= 1.0 - 0.35 * min(th, 1.0); cAlb *= 0.9 + 0.2 * dt.a; }
    else if (pat == 3) { float f = abs(fract(q.x) - 0.5); m = smoothstep(0.25 + w, 0.25 - w, f); cAlb = mix(cAlb, vM1.rgb, m) * (0.9 + 0.2 * dt.a); }
    else if (pat == 4) { vec4 n2 = texture(uDetail, vec3(rp.zy * 2.3 + rp.x, ${LAYER.noise}.0)); float s = sin((rp.y * 1.0 + rp.z * 0.6) * vM0.z * 9.0 + n2.b * 9.0 + abs(rp.x) * 6.0); m = smoothstep(0.1, 0.7, s) * vAux.x; cAlb = mix(cAlb, vM1.rgb, m * 0.85) * (0.8 + 0.4 * dt.a); }
    else if (pat == 5) { vec4 n2 = texture(uDetail, vec3(duv * 0.5, ${LAYER.scales}.0)); m = smoothstep(0.75, 0.85, n2.a) * vAux.x; cAlb = mix(cAlb, vM1.rgb, m); }
    else if (pat == 7) { vec2 f = abs(fract(q) - 0.5); m = smoothstep(0.22 + w, 0.22 - w, length(f)); cAlb = mix(cAlb, vM1.rgb, m); }
    else if (pat == 8) { vec2 f = floor(q); m = mod(f.x + f.y, 2.0); cAlb = mix(cAlb, vM1.rgb, m); }
    else if (pat == 9) { float f = abs(fract(q.y) - 0.5); m = smoothstep(0.25 + w, 0.25 - w, f); cAlb = mix(cAlb, vM1.rgb, m) * (0.9 + 0.2 * dt.a); }
  }
  if (kind == ${KIND.hair} || kind == ${KIND.card}) cHair = 1.0;
  if (kind == ${KIND.skin}) { cAlb *= mix(vec3(1.0), vec3(1.04, 0.97, 0.96), (nz.a - 0.5) * 1.5 + 0.5); cRough += (nz.b - 0.5) * 0.25; }
  // wear: grime in cavities and toward the ground, rubbed edges
  float wear = vM1.a;
  if (wear > 0.0) {
    float low = 1.0 - smoothstep(0.0, 0.35, rp.y);
    float g = clamp((1.0 - cAO) * 1.2 + low * 0.6 + (nz.a - 0.55) * 0.8, 0.0, 1.0) * wear;
    cAlb = mix(cAlb, cAlb * vec3(0.55, 0.48, 0.40), g * 0.7); cRough = mix(cRough, 0.9, g * 0.5);
    if (cMetal > 0.5) { cRough += (dt.a - 0.5) * 0.3 * wear + 0.08; cMetal -= g * 0.4; }
    else cAlb *= 1.0 + (1.0 - dt.b) * -0.12 * wear;
  }
  // blush
  cAlb = mix(cAlb, cAlb * vec3(1.25, 0.55, 0.55), uFx1.w * vAux.y);
  // mud and soot
  if (uFx1.x > 0.0) { float m = smoothstep(0.0, 0.1, uFx1.x * 1.05 - (nz.a * 0.9 + rp.y * 0.5) + 0.05); cAlb = mix(cAlb, vec3(0.16, 0.10, 0.05) * (0.7 + 0.6 * nz.b), m); cRough = mix(cRough, 0.45, m); cMetal *= 1.0 - m; cNrm = mix(cNrm, nz.rg * 2.0 - 1.0, m); cSss *= 1.0 - m; }
  if (uFx1.y > 0.0) { float m = clamp(uFx1.y * 1.4 - nz.a * 0.6, 0.0, 1.0); cAlb = mix(cAlb, vec3(0.025, 0.022, 0.02), m * 0.92); cRough = mix(cRough, 1.0, m); cMetal *= 1.0 - m; }
  if (uFx0.w > 0.0) { cAlb *= mix(1.0, 0.6, uFx0.w); cRough = mix(cRough, 0.12, uFx0.w * 0.85); }
  if (uFx2.z > 0.0) cAlb = mix(cAlb, cAlb * vec3(0.8, 1.1, 0.5), uFx2.z * 0.5);
}
#ifdef CAST_FUR
cAlb *= mix(0.86, 1.08, vShell) * (0.95 + 0.1 * strand.g); cNrm *= 0.3; cAO *= mix(0.9, 1.0, vShell); cSheen *= 0.6 + 0.6 * vShell;
#endif
if (uFx1.z > 0.0) { // ghost: dithered translucency
  float dth = fract(52.9829189 * fract(dot(gl_FragCoord.xy, vec2(0.06711056, 0.00583715))));
  if (dth < uFx1.z * 0.55) discard;
  cAlb = mix(cAlb, vec3(0.55, 0.75, 0.9), uFx1.z * 0.7);
}
#ifdef CAST_S3
if (kind == ${KIND.skin}) cAlb = mix(cAlb, vec3(dot(cAlb, vec3(0.3, 0.59, 0.11))), 0.12);
#endif
diffuseColor.rgb = cAlb;
cSssCol = kind == ${KIND.skin} ? mix(cAlb, uSss, 0.5) : cAlb;
`;

const FRAG_NORMAL = /* glsl */`
#ifndef CAST_LQ
if (cEye < 0.5) {
  vec3 dp1 = dFdx(-vViewPosition), dp2 = dFdy(-vViewPosition); vec2 du1 = dFdx(vDuv), du2 = dFdy(vDuv);
  vec3 p2 = cross(dp2, normal), p1 = cross(normal, dp1);
  vec3 T = p2 * du1.x + p1 * du2.x, B = p2 * du1.y + p1 * du2.y;
  float im = inversesqrt(max(max(dot(T, T), dot(B, B)), 1e-24));
  normal = normalize(normal + (T * cNrm.x + B * cNrm.y) * im * faceDirection);
}
#endif
`;

// Wrapped, tinted diffuse for subsurface scattering, soft sheen for cloth and fur, anisotropic-ish hair lobe.
const FRAG_LIGHT = /* glsl */`
void RE_Direct_Cast(const in IncidentLight directLight, const in vec3 geometryPosition, const in vec3 geometryNormal, const in vec3 geometryViewDir, const in vec3 geometryClearcoatNormal, const in PhysicalMaterial material, inout ReflectedLight reflectedLight) {
  float nl = dot(geometryNormal, directLight.direction);
  float sat = saturate(nl);
  vec3 irr = sat * directLight.color;
  reflectedLight.directSpecular += irr * BRDF_GGX(directLight.direction, geometryViewDir, geometryNormal, material) * (cHair > 0.5 ? 0.5 : 1.0);
  vec3 dif = vec3(sat);
  if (cSss > 0.0) {
    float w = 0.45 * cSss; float wr = saturate((nl + w) / (1.0 + w));
    vec3 sc = cSssCol / max(max(cSssCol.r, cSssCol.g), max(cSssCol.b, 0.05));
    dif = vec3(sat) + (wr * wr * (1.0 + w * 0.5) - sat * 0.92) * mix(vec3(1.0), sc * 1.3, 0.75);
    dif = max(dif, vec3(sat * 0.95));
    float back = pow(saturate(dot(geometryViewDir, -normalize(directLight.direction + geometryNormal * 0.4))), 3.0) * vAux.x;
    dif += back * sc * cSss * 0.8;
  }
  reflectedLight.directDiffuse += dif * directLight.color * BRDF_Lambert(material.diffuseColor);
  if (cSheen > 0.0) {
    float nv = saturate(dot(geometryNormal, geometryViewDir)); float f = pow(1.0 - nv, 3.0);
    reflectedLight.directDiffuse += directLight.color * (f * 0.35 + 0.03) * cSheen * saturate(nl + 0.4) * (material.diffuseColor * 1.5 + 0.08);
  }
  if (cHair > 0.5) {
    vec3 H = normalize(directLight.direction + geometryViewDir);
    float s = pow(saturate(1.0 - abs(H.y - geometryNormal.y * 0.6 + (cH - 0.5) * 0.3)), 24.0);
    reflectedLight.directSpecular += directLight.color * s * sat * 0.12 * (material.diffuseColor * 2.0 + 0.15);
  }
}
#undef RE_Direct
#define RE_Direct RE_Direct_Cast
`;

const FRAG_END = /* glsl */`
{
  float ao = cAO;
  float nv = saturate(dot(normal, normalize(vViewPosition))); float rim = pow(1.0 - nv, 2.5);
  #ifdef CAST_S3
  gAO *= ao;
  if (cHair > 0.5) { vec3 L = (viewMatrix * vec4(uSunD, 0.0)).xyz; vec3 T = normalize(cross(normal, vec3(1.0, 0.0, 0.2)) + 1e-4); vec3 Hh = normalize(L + geometryViewDir);
    float th = dot(T, Hh) + (cH - 0.5) * 0.3; reflectedLight.directSpecular += uSunC * (material.diffuseColor + 0.06) * pow(sqrt(max(1.0 - th * th, 0.0)), 50.0) * 0.22 * gShadow * saturate(dot(normal, L) + 0.3) * ao; }
  #else
  reflectedLight.indirectDiffuse *= ao; reflectedLight.indirectSpecular *= ao * ao;
  reflectedLight.directDiffuse *= mix(1.0, ao, 0.45); reflectedLight.directSpecular *= mix(1.0, ao, 0.6);
  if (cSheen > 0.0) reflectedLight.indirectDiffuse += reflectedLight.indirectDiffuse * rim * cSheen * 0.8 + rim * cSheen * 0.01;
  #endif
  if (cEye > 0.5) { // catch light keeps eyes alive in any lighting
    vec3 R = reflect(-normalize(vViewPosition), normal);
    float c1 = smoothstep(0.965, 0.985, dot(R, normalize(vec3(-0.45, 0.55, 0.7))));
    float c2 = smoothstep(0.985, 0.995, dot(R, normalize(vec3(0.5, -0.1, 0.85))));
    vec3 amb = reflectedLight.indirectDiffuse + reflectedLight.directDiffuse;
    float lum = clamp(dot(amb, vec3(0.33)) * 2.5 + 0.25, 0.25, 1.5);
    totalEmissiveRadiance += vec3(1.0, 0.98, 0.95) * (c1 * 1.6 + c2 * 0.5) * lum * (0.6 + uFx2.y);
    reflectedLight.indirectDiffuse += cAlb * 0.06;
  }
  totalEmissiveRadiance += cEmit;
  totalEmissiveRadiance += vec3(1.0, 0.95, 0.9) * uFx0.x * 1.2;
  if (uFx0.y > 0.0) totalEmissiveRadiance += uGlowCol * uFx0.y * (0.12 + rim * 1.6);
  if (uFx0.z > 0.0) { vec3 q = floor(vRest / uFx2.w * 40.0); float tw = step(0.93, cHash(q + floor(uFx3.z * 8.0))); vec3 mc = 0.5 + 0.5 * cos(uFx3.z * 3.0 + vRest.y / uFx2.w * 8.0 + vec3(0.0, 2.0, 4.0)); totalEmissiveRadiance += uFx0.z * (mix(vec3(0.6, 0.4, 1.0), mc, 0.5) * (0.2 + rim * 2.0) + tw * 3.0); }
  if (uFx1.z > 0.0) totalEmissiveRadiance += vec3(0.3, 0.55, 0.8) * uFx1.z * (0.15 + rim * 1.5);
  if (uFx2.z > 0.0) totalEmissiveRadiance += vec3(0.25, 0.4, 0.05) * uFx2.z * rim;
}
`;

// Hand per-surface values to the shared lighting (gfx/shade.js).
const FRAG_S3 = /* glsl */`
gSss = cSss * (kind == ${KIND.skin} ? 0.5 : 1.0); gSheen = cSheen * 1.2; gSkin = kind == ${KIND.skin} ? 0.6 : 0.0;
gSssC = kind == ${KIND.skin} ? uSss : cAlb / max(max(cAlb.r, cAlb.g), max(cAlb.b, 0.05)) * 0.6 + 0.4;
// thin transmission ignores the shadow map, so keep it to ears and leaves or shadow acne shows through
gThin = kind == ${KIND.skin} ? smoothstep(0.5, 1.0, vAux.x) * 0.5 : kind == ${KIND.leaf} ? 0.3 : 0.0;
if (kind == ${KIND.skin}) { gBounce = 0.55; gRim *= 0.8; }
if (kind == ${KIND.fur} || kind == ${KIND.tabby} || cHair > 0.5) gRim *= 1.25;
if (cEye > 0.5) { gRim = 0.1; gCoat = 0.6; }
if (kind == ${KIND.gem}) gCoat = 0.8;
if (kind == ${KIND.mouth}) gRim = 0.0;
if (uFx0.w > 0.0) gCoat = max(gCoat, uFx0.w * 0.6);
`;

export function castUniforms(table, info = {}) {
  return {
    uTable: { value: table }, uDetail: { value: detailTexture() },
    uFx0: { value: new THREE.Vector4(0, 0, 0, 0) }, uFx1: { value: new THREE.Vector4(0, 0, 0, 0) }, uFx2: { value: new THREE.Vector4(0, 0, 0, info.height || 1.8) }, uFx3: { value: new THREE.Vector4(0, 0, 0, 0) },
    uEye: { value: new THREE.Vector4(...(info.eye || [0.56, 0.45, 0, 1])) },
    uGlowCol: { value: new THREE.Color(info.glow || '#ffd890') }, uSss: { value: new THREE.Color(info.sss || '#ffc8b4') },
    uTint: { value: [new THREE.Color(1, 1, 1), new THREE.Color(1, 1, 1), new THREE.Color(1, 1, 1), new THREE.Color(1, 1, 1)] },
  };
}

// Build the figure material. R.shade (gfx) may wrap it; our chunks are chained after theirs.
export function castMaterial(R, U, o = {}) {
  const det = R?.q?.detail ?? 3, tier = det >= 3 ? 'hq' : det >= 1 ? 'mq' : 'lq';
  let m = new THREE.MeshStandardMaterial({ roughness: 1, metalness: 0, side: o.double ? THREE.DoubleSide : THREE.FrontSide });
  m.name = 'cast';
  if (R?.shade && !o.raw) { try { m = R.shade(m, { kind: 'character', character: true, wear: 0, grime: 0 }) || m; } catch (e) { console.warn('cast shade', e); } }
  const prev = m.onBeforeCompile, prevKey = m.customProgramCacheKey?.bind(m);
  const hasPrev = prev && prev !== THREE.Material.prototype.onBeforeCompile;
  m.onBeforeCompile = (sh, r) => {
    if (hasPrev) prev.call(m, sh, r);
    Object.assign(sh.uniforms, U);
    const s3 = sh.fragmentShader.includes('gSssC') && sh.fragmentShader.includes('#include <emissivemap_fragment>');
    const defs = (tier === 'hq' ? '#define CAST_HQ\n' : tier === 'lq' ? '#define CAST_LQ\n' : '') + (s3 ? '#define CAST_S3\n' : '') + (o.fur ? '#define CAST_FUR\n' : '');
    sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\n' + (o.fur ? '#define CAST_FUR\n' : '') + VERT_PARS).replace('#include <begin_vertex>', '#include <begin_vertex>\n' + VERT_MAIN);
    let f = sh.fragmentShader;
    f = f.replace('#include <common>', '#include <common>\n' + defs + FRAG_PARS);
    f = f.replace('#include <color_fragment>', '#include <color_fragment>\n' + FRAG_COLOR);
    f = f.replace('#include <roughnessmap_fragment>', '#include <roughnessmap_fragment>\nroughnessFactor = clamp(cRough, 0.04, 1.0);');
    f = f.replace('#include <metalnessmap_fragment>', '#include <metalnessmap_fragment>\nmetalnessFactor = clamp(cMetal, 0.0, 1.0);');
    f = f.replace('#include <normal_fragment_maps>', '#include <normal_fragment_maps>\n' + FRAG_NORMAL);
    if (s3) f = f.replace('#include <emissivemap_fragment>', '#include <emissivemap_fragment>\n' + FRAG_S3);
    else if (tier !== 'lq') f = f.replace('#include <lights_physical_pars_fragment>', '#include <lights_physical_pars_fragment>\n' + FRAG_LIGHT);
    f = f.replace('#include <aomap_fragment>', '#include <aomap_fragment>\n' + FRAG_END);
    sh.fragmentShader = f;
  };
  m.customProgramCacheKey = () => 'cast1' + tier + (o.fur ? 'f' : '') + (hasPrev && prevKey ? prevKey() : '');
  return m;
}
