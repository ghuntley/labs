// Materials for leaves, bark, rocks and impostors.
import * as THREE from '../../three.gl.js';
import { NOISE, WEATHER, TBN, WIND, LEAF_LIGHT, LEAF_PARS, CANOPY_LIGHT, CANOPY_PARS } from './common.js';
import { macroNoise } from '../noise.js';
import { TUNING } from '../tuning.js';

const f = v => v.toFixed(5);

// nWind: trunk, branch, phase, flutter.  nCol: tint rgb, occlusion.  nInst: tint rgb, sun visibility.
const VERT = /* glsl */`
vec3 root = nModel[3].xyz;
float sc = length(nModel[1].xyz);
vNUv = nUv; vNCol = vec4(nCol.rgb * nInst.rgb * 2.0, nCol.a); vNSun = nInst.a;
#ifdef NF_WIND
{
  float sp = uWindN.z * uFol.w, t = uWindN.w;
  float g = nGust(root.xz) * sp;
  float ph = nWind.z * 6.2832 + dot(root.xz, vec2(0.37, 0.71));
  vec3 wd = vec3(uWindN.x, 0.0, uWindN.y);
  float hgt = max(nObj.y, 0.0) * sc;
  // trunk
  float sway = nWind.x * hgt * ${f(TUNING.treeSwayPerMps)} * g * (0.7 + 0.3 * sin(t * 1.3 + ph * 0.2 + root.x));
  vec3 off = wd * sway;
  // branches
  float b = nWind.y * g * ${f(TUNING.branchSwayPerMps)} * (0.6 + hgt * 0.12);
  off += wd * b * (0.6 + 0.4 * sin(t * 2.1 + ph)) + vec3(sin(t * 2.7 + ph * 1.3), sin(t * 3.3 + ph), cos(t * 2.3 + ph)) * b * 0.45;
  // leaves
  float fl = nWind.w * ${f(TUNING.leafFlutterM)} * min(g, 8.0) * 0.5;
  off += nNrm * sin(t * 11.0 + ph * 7.0 + dot(nObj, vec3(3.1, 2.3, 1.7))) * fl;
#ifdef NF_SMALL
  off += nPush(root, 0.5) * nWind.x + nPush(root, 0.4) * nWind.w;
#endif
  nPos += off;
}
#endif
`;
const VPARS = `${WIND}\nuniform vec4 uFol;`;
const VARY = { vNUv: 'vec2', vNCol: 'vec4', vNSun: 'float' };
const ATTR = { nWind: 'vec4', nCol: 'vec4', nInst: 'vec4' };

const SEASON = /* glsl */`
uniform vec4 uSeason;   // autumn, spring, dry, 0
vec3 nSeason(vec3 c, float k) {
  float l = nLum(c);
  if (uSeason.x > 0.0) { vec3 a = mix(vec3(2.6, 1.25, 0.25), vec3(2.8, 0.55, 0.2), fract(k * 7.13)); c = mix(c, l * a * 1.5, uSeason.x * (0.6 + 0.4 * k)); }
  if (uSeason.y > 0.0) c = mix(c, c * vec3(1.25, 1.3, 0.8), uSeason.y);
  if (uSeason.z > 0.0) c = mix(c, l * vec3(1.5, 1.05, 0.6), uSeason.z);
  return c;
}
`;

// Under TAA the cut-off is jittered so edges resolve smoothly.
const ALPHA = `
#ifdef KIT_TAA
if (A.a < 0.5 + (kitNoise() - 0.5) * 0.6) discard;
#else
if (A.a < 0.5) discard;
#endif
`;
// Canopy leaves (v2 assets): volume form plus per-leaf response.
const CANOPY_SURF = `
vec4 A = texture(uA, vNUv);
vec3 fn = normalize(cross(dFdx(s.P), dFdy(s.P)));
float facing = abs(dot(fn, s.V));
A.a *= mix(0.3, 1.0, smoothstep(0.06, 0.35, facing));
${ALPHA}
vec3 N = normalize(vNatN);
vec3 alb = A.rgb * vNCol.rgb * uTint;
alb = nSeason(mix(vec3(nLum(alb)), alb, ${f(TUNING.leafSaturation)}), fract(vNCol.r * 3.7 + vNCol.g * 5.1));
float tr = uFol.x; vec3 pn = vec3(0.0); float jit = 0.5;
#ifdef NF_NM
vec3 nm = texture(uNm, vNUv).xyz; tr *= nm.z;
vec2 tn = nm.xy * 2.0 - 1.0;
pn = nPerturb(fn, s.P, vNUv, tn) - fn;
jit = nSat(0.5 + tn.x * 1.3 + tn.y * 0.7);
#else
jit = nSat(nLum(A.rgb) * 9.0 - 0.1);
#endif
// leaves mostly face up and out; the map tilts each one
vec3 nl = normalize(N * 0.7 + fn * 0.25 + vec3(0.0, 0.3, 0.0) + pn * 1.8);
// leaves deeper in the spray were baked darker; they also sit in the shade of those in front
float relief = clamp(nLum(A.rgb) * uFol2.z, 0.3, 1.8); relief = clamp(1.0 + (relief - 1.0) * 1.1, 0.4, 1.4);
s.rough = uFol.y;
float wet = max(kitWet(), uWeatherN.y); alb *= 1.0 - 0.25 * wet; s.rough = mix(s.rough, 0.25, wet);
float sn = nSnowMask(max(max(kitSnow(), uWeatherN.z), uFol.z), N.y * 0.5 + 0.5, fract(A.g * 37.0));
alb = mix(alb, vec3(0.8, 0.83, 0.88), sn); tr *= 1.0 - sn;
float ao = vNCol.a, open = nSat((ao - 0.25) / 0.75);
vec3 L = kitSunDir();
// beyond the shadow maps the crown shades itself
float self_ = smoothstep(-0.7, 0.6, dot(N, L) + (jit - 0.5) * 0.5) * mix(0.35, 1.0, open);
float vis = self_; nDeep = self_;
#if !defined(KIT_HOST)
#ifdef KIT_SHADOWS
{
  // every leaf looks up the shadow a little apart, which breaks up the outline of the cards
  float reach = uFol2.x;
  vec2 k0 = kit_sunShadow2(s.P + L * (reach * (0.05 + jit * relief * 0.6)), L);
  nSunC = kitSunColor() * kit_sunMask(s.P);
  vis = k0.x - (1.0 - k0.y) * (1.0 - self_);
#if KIT_Q >= 3
  float k1 = k0.y > 0.0 && k0.x < 0.9 ? kit_sunShadow2(s.P + L * (reach * (2.5 + jit * 2.0)), L).x : 1.0;
  nDeep = max(vis, mix(self_, max(k1 * 0.5, 0.12 * open), k0.y));
#else
  nDeep = max(vis, self_ * 0.35 * open);
#endif
}
#else
nSunC = kitSun(s.P, L).unshadowed;
#endif
s.sunVis = 0.0;
#endif
s.N = N; s.Ng = N; s.albedo = alb; s.ao = mix(0.38, 1.0, open * open * (3.0 - 2.0 * open)) * mix(0.7, 1.1, nSat(relief - 0.3)); s.specular = uFol2.y;
s.custom0 = vec4(tr * mix(0.5, 1.0, open), open, vNSun, relief);
s.custom1 = vec4(nl, vis);`;

export function leafMaterial(ctx, o) {
  const Q = ctx.tier;
  if (o.v === 2) {
    const U = { uA: { value: o.map }, uNm: { value: o.nmap || o.map }, uFol: { value: new THREE.Vector4(o.translucency ?? 1, o.roughness ?? 0.5, o.snow ?? 0, o.wind ?? 1) },
      uFol2: { value: new THREE.Vector4(o.small ? 0.2 : 0.6, o.gloss ?? 1, 1 / Math.max(0.01, o.avg ? 0.2126 * o.avg[0] + 0.7152 * o.avg[1] + 0.0722 * o.avg[2] : 0.06), 0) },
      uTint: { value: new THREE.Vector3(...(o.tint || [1, 1, 1])).multiplyScalar(o.gain ?? TUNING.canopyAlbedoGain) }, uSeason: { value: new THREE.Vector4(...(o.season || [0, 0, 0, 0])) }, ...ctx.shared };
    const defines = { NF_WIND: 1 }; if (o.small) defines.NF_SMALL = 1; if (Q.foliageNormal && o.nmap) defines.NF_NM = 1;
    return ctx.bridge.lit({
      key: 'canopy', defines, uniforms: U, attrs: ATTR, varyings: VARY, vpars: VPARS, world: VERT, params: { tint: 'uTint' },
      pars: `uniform sampler2D uA, uNm; uniform vec4 uFol, uFol2; uniform vec3 uTint;\n${NOISE}${WEATHER}${TBN}${SEASON}${CANOPY_PARS}`,
      surface: CANOPY_SURF, direct: CANOPY_LIGHT.direct, indirect: CANOPY_LIGHT.indirect,
      spars: 'uniform sampler2D uA;', shadow: 'if (texture(uA, vNUv).a < 0.45) discard;',
      side: THREE.DoubleSide, backLight: true, samplers: 2, avg: o.avg, bake: o.bake, cutaway: o.cutaway ?? true,
    });
  }
  const U = { uA: { value: o.map }, uNm: { value: o.nmap || o.map }, uFol: { value: new THREE.Vector4(o.translucency ?? 1, o.roughness ?? 0.55, o.snow ?? 0, o.wind ?? 1) },
    uTint: { value: new THREE.Vector3(...(o.tint || [1, 1, 1])).multiplyScalar(o.gain ?? TUNING.leafAlbedoGain) }, uSeason: { value: new THREE.Vector4(...(o.season || [0, 0, 0, 0])) }, ...ctx.shared };
  const defines = { NF_WIND: 1 }; if (o.small) defines.NF_SMALL = 1; if (o.card) defines.NF_CARD = 1; if (Q.foliageNormal && o.nmap) defines.NF_NM = 1;
  return ctx.bridge.lit({
    key: 'leaf', defines, uniforms: U, attrs: ATTR, varyings: VARY, vpars: VPARS, world: VERT,
    params: { tint: 'uTint' },
    pars: `uniform sampler2D uA, uNm; uniform vec4 uFol; uniform vec3 uTint;\n${NOISE}${WEATHER}${TBN}${SEASON}${LEAF_PARS}`,
    surface: `
vec4 A = texture(uA, vNUv);
vec3 fn = normalize(cross(dFdx(s.P), dFdy(s.P)));
#ifndef NF_CARD
// cards seen edge-on thin out instead of showing as slivers
A.a *= mix(0.25, 1.0, smoothstep(0.08, 0.4, abs(dot(fn, s.V))));
#endif
${ALPHA}
vec3 N = normalize(vNatN);   // volume normals are never flipped
vec3 alb = A.rgb * vNCol.rgb * uTint;
alb = nSeason(mix(vec3(nLum(alb)), alb, ${f(TUNING.leafSaturation)}), fract(vNCol.r * 3.7 + vNCol.g * 5.1));
float tr = uFol.x;
#ifdef NF_NM
vec3 nm = texture(uNm, vNUv).xyz; tr *= nm.z;
vec3 pn = nPerturb(fn, s.P, vNUv, nm.xy * 2.0 - 1.0) - fn;
N = normalize(N + pn * 0.8);
#endif
s.rough = uFol.y;
float wet = max(kitWet(), uWeatherN.y); alb *= 1.0 - 0.25 * wet; s.rough = mix(s.rough, 0.25, wet);
float sn = nSnowMask(max(max(kitSnow(), uWeatherN.z), uFol.z), N.y * 0.5 + 0.5, fract(A.g * 37.0));
alb = mix(alb, vec3(0.8, 0.83, 0.88), sn); tr *= 1.0 - sn;
float ao = vNCol.a;
s.N = N; s.Ng = normalize(mix(N, kitSunDir(), 0.5)); s.albedo = alb; s.ao = mix(0.3, 1.0, ao); s.specular = 0.6;
s.custom0 = vec4(tr * mix(0.4, 1.0, ao), ao, vNSun * mix(0.55, 1.0, smoothstep(0.25, 0.85, ao)), 1.0);`,
    direct: LEAF_LIGHT.direct, indirect: LEAF_LIGHT.indirect,
    spars: 'uniform sampler2D uA;', shadow: 'if (texture(uA, vNUv).a < 0.5) discard;',
    side: THREE.DoubleSide, backLight: true, samplers: 2, avg: o.avg, bake: o.bake, cutaway: o.cutaway ?? true,
  });
}

export function barkMaterial(ctx, o) {
  const Q = ctx.tier;
  const U = { uA: { value: o.map }, uNm: { value: o.nmap || o.map }, uFol: { value: new THREE.Vector4(0, 0.85, o.snow ?? 0, o.wind ?? 1) }, uTint: { value: new THREE.Vector3(...(o.tint || [1, 1, 1])) }, ...ctx.shared };
  const defines = { NF_WIND: 1 }; if (Q.foliageNormal && o.nmap) defines.NF_NM = 1;
  return ctx.bridge.lit({
    key: 'bark', defines, uniforms: U, attrs: ATTR, varyings: VARY, vpars: VPARS, world: VERT, params: { tint: 'uTint' },
    pars: `uniform sampler2D uA, uNm; uniform vec4 uFol; uniform vec3 uTint;\n${NOISE}${WEATHER}${TBN}`,
    surface: `
vec3 alb = texture(uA, vNUv).rgb * uTint * mix(vec3(1.0), vNCol.rgb, 0.3); s.rough = 0.85;
#ifdef NF_NM
vec3 nm = texture(uNm, vNUv).xyz; s.N = nPerturb(s.N, s.P, vNUv, (nm.xy * 2.0 - 1.0) * 1.2); s.rough = nm.z;
#endif
nWet(alb, s.rough, max(kitWet(), uWeatherN.y), 0.8);
alb = mix(alb, vec3(0.8, 0.83, 0.88), nSnowMask(max(max(kitSnow(), uWeatherN.z), uFol.z), s.N.y, 0.4));
s.albedo = alb; s.ao = vNCol.a; s.sunVis = vNSun * mix(0.4, 1.0, smoothstep(0.35, 1.0, vNCol.a)); s.specular = 0.5;`,
    samplers: 2, avg: o.avg, bake: o.bake, cutaway: o.cutaway ?? true,
  });
}

// nCol for rocks: edge, cavity, up, occlusion
export function rockMaterial(ctx, o) {
  const Q = ctx.tier, lvl = ctx.engine.q.level;
  const U = { uA: { value: o.map }, uNm: { value: o.nmap || o.map }, uNz: { value: macroNoise() }, uTint: { value: new THREE.Vector3(...(o.tint || [1, 1, 1])) },
    uRock: { value: new THREE.Vector4(1 / (o.sizeM || 4), o.cover ?? 0, o.strata ?? 0, o.roughness ?? 0) }, uCover: { value: new THREE.Vector3(...(o.coverColor || [0.06, 0.09, 0.025])) },
    ...ctx.shared };
  const defines = {}; if (o.triplanar) defines.NR_TRI = 1; if (lvl >= 1 && o.nmap) defines.NF_NM = 1;
  return ctx.bridge.lit({
    key: 'rock', defines, uniforms: U, attrs: { nCol: 'vec4', nInst: 'vec4' }, varyings: { ...VARY, vTint: 'vec3' },
    world: `vNUv = nUv; vNCol = nCol; vNSun = nInst.a; vTint = nInst.rgb * 2.0;`,
    pars: `uniform sampler2D uA, uNm, uNz; uniform vec3 uTint, uCover; uniform vec4 uRock; uniform float uSeaN;\n${NOISE}${WEATHER}${TBN}`,
    surface: `
vec3 alb; float h = 0.5; vec3 N = s.N;
#ifdef NR_TRI
vec3 w = pow(abs(N), vec3(5.0)); w /= w.x + w.y + w.z; vec3 q = s.P * uRock.x;
alb = texture(uA, q.zy).rgb * w.x + texture(uA, q.xz).rgb * w.y + texture(uA, q.xy).rgb * w.z;
s.rough = 0.85;
#ifdef NF_NM
vec3 a = texture(uNm, q.zy).xyz, b = texture(uNm, q.xz).xyz, c = texture(uNm, q.xy).xyz;
s.rough = dot(vec3(a.z, b.z, c.z), w);
vec3 pt = vec3(0.0, -(a.y * 2.0 - 1.0), a.x * 2.0 - 1.0) * w.x + vec3(b.x * 2.0 - 1.0, 0.0, -(b.y * 2.0 - 1.0)) * w.y + vec3(c.x * 2.0 - 1.0, -(c.y * 2.0 - 1.0), 0.0) * w.z;
s.N = normalize(N + pt * 1.2);
#endif
#else
alb = texture(uA, vNUv).rgb; s.rough = 0.85;
#ifdef NF_NM
vec3 nm = texture(uNm, vNUv).xyz; s.N = nPerturb(N, s.P, vNUv, nm.xy * 2.0 - 1.0); s.rough = nm.z;
#endif
#endif
if (uRock.w > 0.0) s.rough = uRock.w;
vec4 nz = texture(uNz, s.P.xz * 0.21 + s.P.y * 0.13), nz2 = texture(uNz, s.P.xz * 0.031 + s.P.y * 0.02);
alb *= uTint * vTint * (0.85 + 0.3 * nz2.r);
alb *= 1.0 + (vNCol.r - vNCol.g) * 0.25;
h = nSat(nLum(alb) * 4.0);
if (uRock.z > 0.0) { float b = texture(uNz, vec2(0.3, s.P.y * 0.02 + nz2.g * 0.05)).r; alb *= mix(1.0, 0.75 + 0.5 * b, uRock.z); }
float up = s.N.y * 0.6 + N.y * 0.4;
float cv = uRock.y > 0.0 ? smoothstep(0.45, 0.7, up * 0.8 + (nz.r - 0.5) * 0.7 + (nz.b - 0.5) * 0.4 + vNCol.g * 0.3 + (uRock.y - 0.5)) : 0.0;
alb = mix(alb, uCover * (0.6 + 0.8 * nz.b) * (0.7 + 0.6 * h), cv); s.rough = mix(s.rough, 0.95, cv);
if (uWeatherN.x > 0.0) alb = mix(alb, vec3(0.32, 0.25, 0.18), uWeatherN.x * smoothstep(0.4, 0.9, up) * 0.7);
float sea = 1.0 - smoothstep(0.3, 2.2, s.P.y - uSeaN + (nz.r - 0.5) * 1.2);
nWet(alb, s.rough, max(max(kitWet(), uWeatherN.y), sea * 0.8), 0.8);
alb = mix(alb, vec3(0.8, 0.83, 0.88), nSnowMask(max(kitSnow(), uWeatherN.z), up, nz.g));
s.albedo = alb; s.ao = vNCol.a * (1.0 - vNCol.g * 0.3); s.sunVis = vNSun;`,
    samplers: 3, avg: o.avg, bake: o.bake, cutaway: o.cutaway ?? true,
  });
}

// Impostors: every tree type in one instanced draw. iA = (x, y, z, scale), iB = (yaw, layer, sun vis, fade), iC = tint.
// uImp[layer] = (centre y, half size, 0, 0). Frames: 4x4, two rings of 8.
export function impostorMaterial(ctx, o) {
  const n = o.frames.length;
  const U = { uIA: { value: o.a }, uIN: { value: o.n }, uImp: { value: o.frames.map((fr, i) => new THREE.Vector4(fr.center[1], fr.half, (i % o.grid[0]) + Math.floor(i / o.grid[0]) * 64, fr.gain ?? TUNING.leafAlbedoGain)) }, uImpG: { value: new THREE.Vector2(1 / o.grid[0], 1 / o.grid[1]) }, uEye: ctx.shared.uEye, uSeason: { value: new THREE.Vector4(...(o.season || [0, 0, 0, 0])) }, uFol: { value: new THREE.Vector4(o.translucency ?? 0.6, 0, 0, 0) }, ...ctx.shared };
  const blend = ctx.engine.q.level >= 2, v2 = o.oct && o.frames.some(fr => fr.v2);
  return ctx.bridge.lit({
    key: 'imp' + n, defines: { NI_N: n, ...(blend ? { NI_BLEND: 1 } : {}), ...(o.oct ? { NI_OCT: 1 } : {}), ...(v2 ? { NI_V2: 1 } : {}) }, uniforms: U,
    attrs: { iA: 'vec4', iB: 'vec4', iC: 'vec3' }, varyings: { vI0: 'vec4', vI1: 'vec4', vI2: 'vec4' },
    vpars: `uniform vec4 uImp[NI_N]; uniform vec2 uImpG; uniform vec3 uEye;`,
    world: `
vec4 fr = uImp[int(iB.y + 0.5)];
vec3 c = iA.xyz + vec3(0.0, fr.x * iA.w, 0.0);
vec3 toV = normalize(uEye - c);
float half_ = fr.y * iA.w;
float el = asin(clamp(toV.y, -1.0, 1.0));
float ring = step(0.5, el);                       // 8 or 50 degrees
float re = ring > 0.5 ? 0.8727 : 0.1396;
vec3 hz = normalize(vec3(toV.x, 0.0, toV.z) + vec3(1e-5, 0.0, 0.0));
float pe = clamp(mix(re, el, 0.6), -0.2, 1.4);
vec3 fw = hz * cos(pe) + vec3(0.0, sin(pe), 0.0);
vec3 rt = normalize(cross(vec3(0.0, 1.0, 0.0), fw)), up = cross(fw, rt);
nPos = c + (rt * position.x + up * position.y) * half_ + toV * half_ * 0.3;
nNrm = toV;
// object-space azimuth of the viewer
float az = atan(toV.x, toV.z) - iB.x;
float fi = az / 6.2831853 * 8.0; fi = mod(fi + 16.0, 8.0);
float f0 = floor(fi), f1 = mod(f0 + 1.0, 8.0), fb = fi - f0;
vec2 q = vec2(position.x * 0.5 + 0.5, 0.5 - position.y * 0.5) * 0.98 + 0.01;
f0 += ring * 8.0; f1 += ring * 8.0;
vec2 cellI = vec2(mod(fr.z, 64.0), floor(fr.z / 64.0 + 0.01));
vI0 = (vec4((vec2(mod(f0, 4.0), floor(f0 / 4.0)) + q) / 4.0, (vec2(mod(f1, 4.0), floor(f1 / 4.0)) + q) / 4.0) + cellI.xyxy) * uImpG.xyxy;
vI1 = vec4(iB.y, fb, cos(iB.x), sin(iB.x));
vI2 = vec4(iC * fr.w, iB.z);`,
    pars: `uniform sampler2D uIA, uIN; uniform vec4 uFol;\n${NOISE}${WEATHER}${SEASON}${v2 ? CANOPY_PARS : LEAF_PARS}`,
    surface: `
#ifdef NI_BLEND
vec4 A0 = texture(uIA, vI0.xy), A1 = texture(uIA, vI0.zw);
float wb = smoothstep(0.3, 0.7, vI1.y);
vec4 A = vec4((A0.rgb * A0.a * (1.0 - wb) + A1.rgb * A1.a * wb) / max(A0.a * (1.0 - wb) + A1.a * wb, 1e-3), mix(A0.a, A1.a, wb));
vec2 nuv = wb < 0.5 ? vI0.xy : vI0.zw;
#else
vec2 nuv = vI1.y < 0.5 ? vI0.xy : vI0.zw; vec4 A = texture(uIA, nuv);
#endif
${ALPHA}
vec3 nt = texture(uIN, nuv).xyz;
#ifdef NI_OCT
vec2 e = nt.xy * 2.0 - 1.0; vec3 n = vec3(e.x, 1.0 - abs(e.x) - abs(e.y), e.y);
if (n.y < 0.0) n.xz = (1.0 - abs(n.zx)) * vec2(n.x >= 0.0 ? 1.0 : -1.0, n.z >= 0.0 ? 1.0 : -1.0);
float ao = nt.z;
#else
vec3 n = nt * 2.0 - 1.0; float ao = 0.75;
#endif
n = normalize(vec3(n.x * vI1.z + n.z * vI1.w, n.y, -n.x * vI1.w + n.z * vI1.z) + vec3(0.0, 1e-3, 0.0));
float leafy = nSat((A.g - A.r) * 30.0 + 0.3);
vec3 alb = A.rgb * vI2.rgb;
alb = nSeason(mix(vec3(nLum(alb)), alb, ${f(TUNING.leafSaturation)}), fract(vI2.r * 7.0));
alb = mix(alb, vec3(0.8, 0.83, 0.88), nSnowMask(max(kitSnow(), uWeatherN.z), n.y * 0.5 + 0.5, 0.5) * 0.8);
#ifdef NI_V2
{
  // the same model as the meshes these replace, so the switch does not show
  float open = nSat((ao - 0.25) / 0.75);
  float jit = nSat(0.5 + (n.x - n.z) * 0.8 + fract(A.g * 91.7) * 0.5 - 0.25);
  float relief = 0.85 + 0.3 * jit;
  float self_ = smoothstep(-0.7, 0.6, dot(n, kitSunDir()) + (jit - 0.5) * 0.4) * mix(0.35, 1.0, open);
  nDeep = self_;
#ifndef KIT_HOST
  vec3 Ls = kitSunDir(); nSunC = kitSunColor() * kit_sunMask(s.P); s.sunVis = 0.0;
  float vis = min(self_, kit_sunShadow2(s.P + Ls * 4.0, Ls).x); nDeep = max(vis, self_ * 0.3); self_ = vis;
#endif
  s.N = n; s.Ng = n; s.albedo = alb; s.ao = mix(0.38, 1.0, open * open * (3.0 - 2.0 * open)); s.rough = 0.6; s.specular = 0.4;
  s.custom0 = vec4(uFol.x * 1.4 * leafy * mix(0.5, 1.0, open), open, vI2.a, relief);
  s.custom1 = vec4(normalize(n + vec3(0.0, 0.3, 0.0)), self_);
}
#else
// stands in for the crown's own shadow
float self_ = smoothstep(-0.6, 0.5, dot(n, kitSunDir()));
s.N = n; s.Ng = n; s.albedo = alb; s.ao = mix(0.3, 1.0, ao); s.rough = 0.7; s.specular = 0.3;
s.custom0 = vec4(uFol.x * leafy, ao, vI2.a * mix(0.55, 1.0, smoothstep(0.25, 0.85, ao)) * mix(0.45, 1.0, self_), 0.0);
#endif`,
    direct: v2 ? CANOPY_LIGHT.direct : LEAF_LIGHT.direct, indirect: v2 ? CANOPY_LIGHT.indirect : LEAF_LIGHT.indirect, side: THREE.DoubleSide, backLight: true, samplers: 2, avg: o.avg, castShadow: false,
  });
}
