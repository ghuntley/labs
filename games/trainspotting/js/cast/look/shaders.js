// How skin, eyes, teeth and hair of the new heads answer light. Each is a MeshStandardMaterial lit as every figure is
// (gfx/figlight.js), with its own answer to each lamp.
import * as THREE from '../../gfx/three.js';
import { lightFigure } from '../../gfx/figlight.js';
import { matQuality } from '../../gfx/materials.js';
import { LOOK } from './tuning.js';

const f = v => (+v).toFixed(4);
const COMMON = `
float lkLum(vec3 c){ return dot(c, vec3(0.2126, 0.7152, 0.0722)); }
vec3 lkSafe(vec3 v, vec3 d){ float l = dot(v, v); return l > 1e-10 ? v * inversesqrt(l) : d; }
// Holds back highlights from very hot lamps.
vec3 lkCap(vec3 c, float m){ float l = max(c.r, max(c.g, c.b)); return c / (1.0 + l / m); }
float lkDither(){ vec2 p = gl_FragCoord.xy + 5.588238 * mod(uFrame, 64.0); return fract(52.9829189 * fract(dot(p, vec2(0.06711056, 0.00583715)))); }
vec3 lkRaw = vec3(0.0); float lkKey = 0.0; // the lamp's light before its shadow, and whether it is the key of the shot
`;
const direct = body => `
void RE_Direct_L(const in IncidentLight l, const in vec3 P, const in vec3 N, const in vec3 V, const in vec3 CN, const in PhysicalMaterial material, inout ReflectedLight o){
  vec3 L = l.direction, C = l.color; float nl = dot(N, L);
  ${body}
}
#undef RE_Direct
#define RE_Direct RE_Direct_L
`;
// Remembers each lamp's light before shadows fall on it, for light that passes through thin flesh.
function lightsBegin() {
  const c = THREE.ShaderChunk.lights_fragment_begin;
  return c.replace(/(get(\w+)LightInfo\([^;]*directLight\s*\);(?:\s*#ifdef FIGURE[\s\S]*?#endif)?)/g, (_, all, k) =>
    `${all}\nlkRaw = directLight.color; lkKey = ${k === 'Spot' && c.includes('uKeyAt') ? 'uKeyAt.w > 0.5 && distance(spotLight.position, uKeyAt.xyz) < 0.01 ? 1.0 : 0.0' : '0.0'};`);
}

function patch(m, key, u, { vp = '', vm = '', vpost = '', fp = '', surf = '', norm = '', mat = '', dir = '', pre = '', after = '', raw = false }) {
  m.onBeforeCompile = s => {
    lightFigure(s, after);
    Object.assign(s.uniforms, u);
    s.vertexShader = s.vertexShader.replace('#include <common>', `#include <common>\nvarying vec2 vLUv;\n${vp}`).replace('#include <uv_vertex>', '#include <uv_vertex>\nvLUv = uv;')
      .replace('#include <begin_vertex>', `#include <begin_vertex>\n${vm}`)
      .replace('#include <project_vertex>', `#include <project_vertex>\n${vpost}`);
    s.fragmentShader = s.fragmentShader.replace('#include <lights_physical_pars_fragment>', `#include <lights_physical_pars_fragment>\nvarying vec2 vLUv;\n${COMMON}\n${fp}\n${direct(dir)}`)
      .replace('#include <map_fragment>', surf)
      .replace('#include <color_fragment>', '').replace('#include <alphatest_fragment>', '').replace('#include <alphamap_fragment>', '')
      .replace('#include <roughnessmap_fragment>', 'float roughnessFactor = lkRough;')
      .replace('#include <normal_fragment_maps>', norm)
      .replace('#include <lights_physical_fragment>', `#include <lights_physical_fragment>\n${mat}\nmaterial.specularColorBlended = material.specularColor;`)
      .replace('#include <lights_fragment_begin>', `${pre}\n${raw ? lightsBegin() : '#include <lights_fragment_begin>'}`);
  };
  m.customProgramCacheKey = () => 'look-' + key;
  m.userData.u = u;
  return m;
}
const std = o => new THREE.MeshStandardMaterial({ metalness: 0, roughness: 0.5, ...o });

// ------------------------------------------------------------------ skin
// u.uWrL, u.uWrR: strength of the three sets of wrinkles on each side. u.uFace: lids shut left and right, mouth open, age.
// u.uCond: wet, sweat, dirt.
export function skinMaterial(u) {
  const lv = matQuality.level, rich = lv >= 3, mid = lv >= 2;
  const m = std({});
  return patch(m, 'skin' + lv, u, {
    raw: mid,
    vp: 'attribute vec3 aT; attribute vec4 aReg; varying vec3 vT; varying vec4 vReg;',
    vm: 'vT = aT; vReg = aReg;',
    fp: `uniform sampler2D tAlb, tNrm; uniform highp sampler2DArray tMore;
#define PORE(q) texture(tMore, vec3(q, 0.0)).rgb
#define WR(q) texture(tMore, vec3(q, 1.0)).rgb
 uniform vec3 uWrL, uWrR, uTone; uniform vec4 uFace, uCond;
varying vec3 vT; varying vec4 vReg;
vec3 lkNg = vec3(0.0, 0.0, 1.0), lkThru = vec3(0.0); float lkSSS = 1.0, lkSpec = 1.0, lkCurv = 0.3, lkThin = 0.0, lkAO = 1.0, lkIn = 0.0, lkWet = 0.0;
float lkBlob(vec3 p, vec3 c, vec3 r){ vec3 q = (vec3(abs(p.x), p.yz) - c) / r; return exp(-dot(q, q)); }
// Occlusion in skin lets red through.
vec3 lkAO3(float a){ return pow(vec3(max(a, 0.02)), vec3(0.75, 1.05, 1.15)); }
// Pre-integrated scattering: light falling on a curved patch of skin, gathered over the reach of each colour.
vec3 lkScatter(vec3 x, float curv){ vec3 w = vec3(0.7, 0.24, 0.15) * curv + 0.01; vec3 q = clamp(x + w, vec3(0.0), 2.0 * w); return max(x, vec3(0.0)) * step(w, x) + q * q / (4.0 * w) * (1.0 - step(w, x)); }
mat3 lkFrame(vec3 p, vec3 N, vec2 uv){ vec3 q0 = dFdx(p), q1 = dFdy(p); vec2 s0 = dFdx(uv), s1 = dFdy(uv);
  vec3 a = cross(q1, N), b = cross(N, q0), T = a * s0.x + b * s1.x, B = a * s0.y + b * s1.y; float d = max(dot(T, T), dot(B, B)), k = d == 0.0 ? 0.0 : inversesqrt(d); return mat3(T * k, B * k, N); }
float lkGGX(float nh, float a){ float a2 = a * a, d = nh * nh * (a2 - 1.0) + 1.0; return a2 / (PI * d * d); }`,
    surf: `
vec2 uv = vLUv;
vec2 du = vec2(clamp(uv.x, 0.002, 0.998) * 0.5, uv.y);
vec3 alb = texture2D(tAlb, uv).rgb, nr = texture2D(tNrm, du).rgb, ax = texture2D(tNrm, du + vec2(0.5, 0.0)).rgb;
float hairM = ax.b, cav = ax.g, lkRough = nr.b;
lkIn = vReg.y;
float sideL = smoothstep(-0.012, 0.012, vT.x);
float shut = mix(uFace.y, uFace.x, sideL) * vReg.z;
vec2 lkN = (nr.xy * 2.0 - 1.0) * ${f(LOOK.relief)} * (1.0 - 0.7 * shut);
lkAO = mix(1.0, ax.r, ${f(LOOK.aoK)}); lkAO = mix(lkAO, 0.9, shut * 0.7);
// parted lips let light in between them
float lipZ = lkBlob(vT, vec3(0.0, 0.231, 0.128), vec3(0.03, 0.008, 0.012)) * (1.0 - lkIn);
float parted = saturate(uFace.z * 6.0) * saturate(lipZ * 2.0);
lkAO = mix(lkAO, max(lkAO, 0.8), parted);
// a shut lid is one even stretch of skin
alb = mix(alb, uTone * vec3(0.85, 0.78, 0.78), shut * 0.35);
float nearK = 1.0 - smoothstep(0.8, 3.0, length(vViewPosition));
float front = smoothstep(0.05, 0.09, vT.z);
float oily = clamp(lkBlob(vT, vec3(0.0, 0.272, 0.14), vec3(0.02, 0.022, 0.04)) + lkBlob(vT, vec3(0.0, 0.34, 0.12), vec3(0.04, 0.016, 0.05)) + 0.7 * lkBlob(vT, vec3(0.042, 0.275, 0.11), vec3(0.018, 0.016, 0.05)), 0.0, 1.0) * front;
${mid ? `
vec3 pr = PORE(uv * ${f(LOOK.poreTile / 2)}).rgb, pr2 = PORE(uv * ${f(LOOK.poreTile * 0.37 / 2)} + 0.31).rgb;
float poreK = ${f(LOOK.poreK)} * (0.45 + 0.75 * oily) * (1.0 - hairM) * (1.0 - vReg.z * 0.7) * (1.0 - lkIn);
lkN += (pr.xy * 2.0 - 1.0) * poreK * nearK;
lkRough += (pr2.b - 0.5) * 0.12 + (pr.r - 0.5) * 0.08 * nearK - 0.02 * oily;
// wrinkles come and go with the muscles under them
vec3 wr = WR(uv), wk = mix(uWrR, uWrL, sideL) * ${f(LOOK.wrinkle)} + uFace.w * 0.25;
// the third set holds the knit between the brows above and the fold by the mouth below
float wrk = clamp(dot(wr.rg, wk.rg) + wr.b * (vT.y > 0.29 ? uCond.w : wk.b), 0.0, 1.0) * (1.0 - hairM);
alb *= 1.0 - vec3(0.10, 0.14, 0.14) * wrk;
vec2 e = vec2(0.003, 0.0);
vec3 wsel = vec3(wk.rg, vT.y > 0.29 ? uCond.w : wk.b);
float wx = dot(WR(uv + e.xy), wsel) - dot(WR(uv - e.xy), wsel);
float wy = dot(WR(uv + e.yx), wsel) - dot(WR(uv - e.yx), wsel);
lkN += vec2(wx, wy) * 0.7 * (1.0 - hairM);
// sweat gathers on brow, nose and upper lip; rain wets everything
float sweatZ = clamp(oily + lkBlob(vT, vec3(0.0, 0.246, 0.13), vec3(0.02, 0.008, 0.03)) + 0.5 * lkBlob(vT, vec3(0.065, 0.31, 0.07), vec3(0.015, 0.02, 0.03)), 0.0, 1.0);
float wet = max(uCond.x, uWet * (1.0 - uWear.y) * 0.6);
lkWet = clamp(max(wet, uCond.y * (0.25 + 0.9 * sweatZ) * (0.6 + 0.8 * pr2.b)), 0.0, 1.0) * (1.0 - lkIn);
float bead = smoothstep(0.62, 0.7, PORE(uv * 7.0).b) * lkWet;
lkRough = mix(lkRough, 0.3, lkWet * 0.8); lkRough = mix(lkRough, 0.16, bead);
lkN += (pr2.xy * 2.0 - 1.0) * bead * 1.5;
alb *= 1.0 - lkWet * mix(0.08, 0.4, hairM);
if (uCond.z > 0.0) {
  float g = PORE(uv * 2.3).b * 0.6 + pr2.b * 0.4 + (0.5 - cav) * 0.8 + (1.0 - ax.r) * 0.5;
  float dirt = smoothstep(0.75 - uCond.z * 0.45, 0.95 - uCond.z * 0.4, g) * min(1.0, uCond.z * 1.5) * (1.0 - lkIn);
  alb = mix(alb, alb * vec3(0.42, 0.36, 0.3), dirt * 0.8); lkRough = mix(lkRough, 0.8, dirt); lkWet *= 1.0 - dirt;
}` : `lkWet = max(uCond.x, uWet * (1.0 - uWear.y) * 0.6); lkRough = mix(lkRough, 0.25, lkWet * 0.8);`}
lkRough = clamp(lkRough + (0.5 - cav) * 0.08, 0.08, 1.0);
lkSSS = (1.0 - hairM * 0.85) * ${f(LOOK.scatter)};
lkThin = vReg.x * (1.0 - hairM);
lkCurv = vReg.w;
lkSpec = clamp(0.75 + cav * 0.5, 0.6, 1.2) * (1.0 - 0.6 * hairM) * smoothstep(0.3, 0.85, ax.r) * (1.0 - lkIn);
// the inside of the mouth darkens toward the throat
float deep = smoothstep(0.07, 0.125, vT.z);
alb = mix(alb, mix(vec3(0.09, 0.025, 0.022), vec3(0.25, 0.08, 0.07), deep), lkIn);
// blood under the surface keeps skin warm in any light
alb *= mix(vec3(1.0), vec3(1.03, 0.95, 0.95), ${f(LOOK.blood)} * (1.0 - hairM) * (1.0 - lkIn));
diffuseColor.rgb = alb;`,
    norm: `{ vec3 mapN = vec3(lkN, sqrt(max(0.1, 1.0 - dot(lkN, lkN)))); normal = normalize(lkFrame(-vViewPosition, normal, uv) * mapN); } lkNg = nonPerturbedNormal;`,
    mat: `material.specularColor = vec3(${f(LOOK.skinF0)}) * lkSpec * (1.0 + 0.5 * lkWet); material.specularF90 = mix(0.8, 0.3, hairM) * (1.0 - lkIn);`,
    pre: 'figAO = mix(1.0, lkAO, 0.4); figRim = ' + f(LOOK.rim) + ' * lkAO * (1.0 - lkIn);',
    dir: `
  float ng = dot(lkNg, L);
  ${mid ? `// light that entered nearby leaves here: red travels furthest and ignores the finest relief
  vec3 nn = vec3(mix(nl, ng, 0.7), mix(nl, ng, 0.35), mix(nl, ng, 0.15));
  vec3 sc = lkScatter(nn, 0.55 + lkCurv * 0.6);
  // the edge of a cast shadow warms in the same way
  float sh = clamp(lkLum(C) / max(lkLum(lkRaw), 1e-5), 0.0, 1.0);
  vec3 lit = mix(C, lkRaw * pow(vec3(sh), vec3(0.7, 1.0, 1.1)), step(0.001, lkLum(lkRaw)));
  o.directDiffuse += mix(C * saturate(nl), lit * sc, lkSSS) * material.diffuseContribution * RECIPROCAL_PI * mix(vec3(1.0), lkAO3(lkAO), ${f(LOOK.aoDirect)});
  if (lkThin > 0.02) {
    vec3 H = normalize(L + lkNg * 0.4);
    float tr = (pow(saturate(dot(V, -H)), 4.0) + 0.12 * saturate(-ng)) * lkThin;
    vec3 src = mix(lkRaw, C, lkKey > 0.5 ? 0.6 : max(uWear.y, 0.5));
    lkThru += src * tr * vec3(1.0, 0.36, 0.26) * RECIPROCAL_PI * ${f(LOOK.through)};
  }` : `vec3 w = vec3(0.45, 0.2, 0.12) * lkSSS;
  o.directDiffuse += C * max((vec3(nl) + w) / (1.0 + w), 0.0) / (1.0 + 0.5 * w) * material.diffuseContribution * RECIPROCAL_PI;`}
  float d = saturate(nl);
  if (d > 0.0) {
    ${rich ? `// two lobes: the broad sheen of skin and the tighter one of its oils
    vec3 H = normalize(L + V); float nh = saturate(dot(N, H)), nv = max(dot(N, V), 1e-3), vh = saturate(dot(V, H));
    float a1 = max(material.roughness * material.roughness, 0.01), r2 = material.roughness * 0.62, a2 = max(r2 * r2, 0.006);
    vec3 F = F_Schlick(material.specularColor, material.specularF90, vh);
    float s = mix(lkGGX(nh, a1) * V_GGX_SmithCorrelated(a1, d, nv), lkGGX(nh, a2) * V_GGX_SmithCorrelated(a2, d, nv), ${f(LOOK.lobe2)});
    o.directSpecular += lkCap(C * d * F * s, 1.5);` : 'o.directSpecular += lkCap(C * d * BRDF_GGX(L, V, N, material), 1.5);'}
  }
  // fine down on the skin catches light at grazing angles
  float fz = pow(1.0 - saturate(dot(lkNg, V)), 4.0) * saturate(ng + 0.3) * lkSSS * (1.0 - lkIn);
  o.directDiffuse += C * fz * ${f(LOOK.fuzzSheen)} * RECIPROCAL_PI * (material.diffuseContribution + 0.05);`,
    after: `{
  vec3 ao = lkAO3(lkAO);
  reflectedLight.indirectDiffuse *= ao;
  reflectedLight.indirectSpecular *= lkAO * mix(0.6, 1.0, saturate(lkSpec));
  // indoors the light of the room has a direction: let it model the face and leave a sheen
  float dl = length(gL);
  if (uWear.y > 0.5 && dl > 0.05) {
    vec3 Ld = normalize(mat3(viewMatrix) * (gL / dl));
    float k = saturate(dl * 1.5) * (1.0 - lkIn) * (1.0 - shotK);
    vec3 w = vec3(0.4, 0.18, 0.12);
    vec3 md = saturate((vec3(dot(normal, Ld)) + w) / (1.0 + w));
    reflectedLight.indirectDiffuse *= mix(vec3(1.0), 0.72 + 0.6 * md, k);
    vec3 H = normalize(Ld + geometryViewDir); float nh = saturate(dot(normal, H));
    reflectedLight.indirectSpecular += gE * RECIPROCAL_PI * pow(nh, mix(90.0, 12.0, material.roughness)) * mix(0.5, 0.12, material.roughness) * k * lkSpec * (1.0 + 2.0 * lkWet);
    lkThru += gE * RECIPROCAL_PI * lkThin * saturate(-dot(lkNg, Ld) + 0.2) * vec3(1.0, 0.36, 0.26) * 0.5 * k * ${f(LOOK.through)};
  }
  lkThru += (uRim + uRim2) * lkThin * vec3(1.0, 0.36, 0.26) * 0.5 * (1.0 - shotK) * ${f(LOOK.through)};
  if (shotK > 0.0) lkThru += uShotRim * figKeyK * shotK * RECIPROCAL_PI * lkThin * saturate(0.6 - dot(fN, normalize(vec3(uShotK.z, 0.45, uShotK.w)))) * vec3(1.0, 0.36, 0.26) * 1.2 * ${f(LOOK.through)};
  reflectedLight.directDiffuse += lkCap(lkThru, 0.6) * mix(diffuseColor.rgb, vec3(0.6, 0.35, 0.3), 0.4);
  if (lkIn > 0.0) {
    float k = mix(1.0, (0.5 + 0.5 * uFace.z) * ${f(LOOK.mouthLight)}, lkIn);
    reflectedLight.directDiffuse *= k; reflectedLight.indirectDiffuse *= k; reflectedLight.directSpecular *= k; reflectedLight.indirectSpecular *= k;
  }
}`,
  });
}

// ------------------------------------------------------------------ eyes
// The eyeballs stay put; the gaze turns what is drawn on them. uGaze: cos and sin of yaw and pitch.
// uEye: pupil, shut left, shut right, drop of the iris. uLids: inner, outer, top, bottom of the opening. uLidK: shift of top and bottom, left then right.
export function eyeMaterial(u) {
  const m = std({ roughness: 0.4 });
  return patch(m, 'eye', u, {
    vp: `attribute vec4 aEye; uniform vec4 uEye; varying vec4 vEye; varying vec3 vEV; varying vec3 vEX; varying vec3 vEY;`,
    vm: `vEye = aEye; transformed -= aEye.xyz * ${LOOK.eyeSinkM.toFixed(5)} * smoothstep(0.5, 1.0, aEye.w > 0.0 ? uEye.y : uEye.z);`,
    vpost: `vEV = (cameraPosition - (modelMatrix * vec4(transformed, 1.0)).xyz) * (mat3(modelMatrix) * mat3(skinMatrix));
mat3 hm = mat3(modelViewMatrix) * mat3(skinMatrix); vEX = hm[0]; vEY = hm[1];`,
    fp: `uniform sampler2D tEye; uniform vec3 uIris; uniform vec4 uEye, uGaze, uLids, uLidK, uEyeK; varying vec4 vEye; varying vec3 vEV; varying vec3 vEX; varying vec3 vEY;
vec3 lkNc = vec3(0.0, 0.0, 1.0), lkGlint = vec3(0.0), lkE = vec3(0.0); float lkOcc = 1.0, lkIris = 0.0;
vec3 lkTurn(vec3 v){ // from the head's frame into the turned eye's
  v = vec3(uGaze.x * v.x - uGaze.y * v.z, v.y, uGaze.y * v.x + uGaze.x * v.z);
  return vec3(v.x, uGaze.z * v.y + uGaze.w * v.z, -uGaze.w * v.y + uGaze.z * v.z); }`,
    surf: `
const float IR = ${f(LOOK.irisR)};
vec3 h = normalize(vEye.xyz), vh = normalize(vEV);
vec3 e = lkTurn(h), v = lkTurn(vh);
vec2 ec = e.xy - vec2(0.0, uEye.w);
float r0 = length(ec), aa = max(fwidth(r0), 0.004);
// the sight line bends in the cornea and meets the iris behind it
vec3 cn = normalize(vec3(ec * 1.7, e.z));
vec3 rd = refract(-v, cn, 0.75);
float zp = sqrt(1.0 - IR * IR) - 0.05;
vec2 ip = ec + rd.xy * clamp((zp - e.z) / min(rd.z, -0.15), 0.0, 0.45);
float soft = max(0.035, aa);
lkIris = (1.0 - smoothstep(IR - soft, IR + soft, r0)) * step(0.0, e.z);
vec2 q = ip / IR; float r = length(q), pu = uEye.x;
float rr = r < pu ? r / pu * 0.34 : 0.34 + (r - pu) / (1.0 - pu) * 0.66;
vec2 qd = q / max(r, 1e-4); qd.x *= vEye.w;
vec3 it = texture2D(tEye, 0.5 + qd * min(rr, 1.0) * 0.25).rgb;
vec3 iris = mix(uIris, uIris * vec3(1.4, 1.1, 0.75) + vec3(0.01, 0.007, 0.002), it.g * 0.6) * (it.r * 2.0);
iris *= 1.0 - 0.7 * smoothstep(0.78, 1.0, r); // limbal ring
float pw = max(pu * 0.12, aa / IR);
iris = mix(vec3(0.004), iris, smoothstep(pu - pw, pu + pw, r));
iris *= 0.9 + 0.5 * smoothstep(0.5, -0.8, q.y); // light gathered by the cornea lands opposite

// the opening between the lids, fixed to the head
float hx = h.x * vEye.w;
vec2 lk = vEye.w > 0.0 ? uLidK.xy : uLidK.zw;
float u = clamp((hx - uLids.x) / (uLids.y - uLids.x), 0.0, 1.0), uc = clamp(-uLids.x / (uLids.y - uLids.x), 0.1, 0.9);
float arc = pow(max(u < uc ? sin(1.5708 * u / uc) : sin(1.5708 * (1.0 - u) / (1.0 - uc)), 0.0), 0.7);
float mid = mix(uLids.w, uLids.z, 0.25);
float top = mix(mid, uLids.z + lk.x, arc), bot = mix(mid, uLids.w + lk.y, arc);
float dTop = top - h.y, dBot = h.y - bot, edge = min(u, 1.0 - u);
lkOcc = mix(0.3, 1.0, smoothstep(-0.03, 0.32, dTop)) * mix(0.65, 1.0, smoothstep(-0.02, 0.12, dBot)) * mix(0.4, 1.0, smoothstep(0.0, 0.36, edge));

float vn = texture2D(tEye, 0.5 + vec2(e.x * vEye.w, e.y) * 0.5).b;
vec3 scl = vec3(0.5, 0.44, 0.4) * uEyeK.x;
scl = mix(scl * vec3(0.85, 0.88, 0.95), scl, smoothstep(IR, IR * 1.4, r0));
float corner = 1.0 - smoothstep(0.0, 0.4, edge);
scl = mix(scl, vec3(0.42, 0.2, 0.17) * uEyeK.x, clamp(corner * 0.45 + vn * (0.2 + 0.8 * uEyeK.y) + 0.12 * uEyeK.y + smoothstep(0.6, 0.95, r0) * 0.2, 0.0, 0.75));
scl = mix(scl, vec3(0.36, 0.16, 0.14) * uEyeK.x, (1.0 - smoothstep(0.02, 0.13, u)) * 0.8);
// the wet line where the lower lid meets the eye
float tear = (1.0 - smoothstep(0.0, 0.06, abs(dBot - 0.03))) * smoothstep(0.15, 0.4, edge);
vec3 col = mix(scl, iris, lkIris);
diffuseColor.rgb = col * (lkOcc + (1.0 - lkOcc) * vec3(0.12, 0.07, 0.06));
float lkRough = 0.35;`,
    norm: `{ // the cornea bulges
  vec3 n0 = nonPerturbedNormal, X = normalize(vEX), Y = normalize(vEY);
  vec3 bulge = normalize(n0 + (X * ec.x + Y * ec.y) * 0.8 * (1.0 - smoothstep(IR * 0.8, IR * 1.3, r0)));
  lkNc = bulge; }`,
    mat: 'material.specularColor = vec3(0.025); material.roughness = 0.06;',
    pre: 'figRim = 0.0;',
    dir: `
  lkE += C * saturate(nl * 0.5 + 0.5) * 0.85 * RECIPROCAL_PI; o.directDiffuse += C * saturate(nl * 0.6 + 0.4) * 0.85 * material.diffuseContribution * RECIPROCAL_PI;
  float nh = saturate(dot(lkNc, normalize(L + V)));
  lkGlint += C * (pow(nh, 700.0) * 5.0 + pow(nh, 90.0) * 0.06) * step(-0.1, nl);`,
    after: `{
  vec3 here = lkE + irradiance * RECIPROCAL_PI;
  vec3 amb = min(here, vec3(2.5)); amb = mix(vec3(lkLum(amb)), amb, 0.6);
  float open = smoothstep(0.25, 0.7, lkOcc) * (1.0 - (vEye.w > 0.0 ? uEye.y : uEye.z));
  // a small window of light above and beside the lens, in proportion to the light on the face
  vec3 R = reflect(-geometryViewDir, lkNc), W = normalize(vec3(shotK > 0.0 ? clamp((mat3(viewMatrix) * uShotDir).x, -0.4, 0.4) : -0.3, 0.28, 0.9));
  float dd = length(R - W), foot = length(fwidth(R)), rr = max(0.07, foot * 0.9);
  float win = (1.0 - smoothstep(rr * 0.5, rr * 1.2, dd)) * 0.0049 / (rr * rr);
  float fr = 0.025 + 0.4 * pow(1.0 - saturate(dot(lkNc, geometryViewDir)), 5.0);
  reflectedLight.directSpecular = (lkCap(lkGlint, 1.5) + amb * (win * 2.5 * (0.4 + 0.6 * lkIris) + exp(-dd * dd * 6.0) * 0.05 + fr * smoothstep(-0.3, 0.8, R.y))) * open * ${f(LOOK.glint)};
  reflectedLight.directSpecular += amb * tear * 0.05 * (0.5 + 0.5 * sin(u * 23.0 + vEye.w));
  reflectedLight.indirectSpecular = lkCap(reflectedLight.indirectSpecular, 0.6) * open * 0.5;
  reflectedLight.indirectDiffuse *= 0.95;
}`,
  });
}

// ------------------------------------------------------------------ teeth and tongue
export function mouthMaterial(u) {
  const m = std({ side: THREE.DoubleSide });
  return patch(m, 'mouth', u, {
    vp: 'attribute vec3 aT; varying vec3 vT;', vm: 'vT = aT;',
    fp: 'uniform sampler2D tMouth; uniform vec3 uTeeth; uniform vec4 uFace; varying vec3 vT; float lkK = 1.0;',
    surf: `vec3 c = texture2D(tMouth, vLUv).rgb;
float tooth = smoothstep(0.55, 0.7, c.g / max(c.r, 1e-3));
diffuseColor.rgb = c * mix(vec3(1.0), uTeeth, tooth);
lkK = ${f(LOOK.mouthLight)} * mix(0.65, 1.0, saturate(uFace.z * 2.0)) * mix(0.25, 1.0, smoothstep(0.088, 0.12, vT.z));
float lkRough = mix(0.4, 0.3, tooth);`,
    mat: 'material.specularColor = vec3(0.03); material.specularF90 = 0.3;',
    pre: 'figRim = 0.0;',
    dir: `o.directDiffuse += C * saturate(nl * 0.6 + 0.4) * material.diffuseContribution * RECIPROCAL_PI * ${f(LOOK.mouthDirect)};
  o.directSpecular += lkCap(C * saturate(nl) * BRDF_GGX(L, V, N, material), 0.4) * 0.5;`,
    after: `reflectedLight.directDiffuse *= lkK; reflectedLight.indirectDiffuse *= lkK; reflectedLight.directSpecular *= lkK; reflectedLight.indirectSpecular *= lkK * 0.4;`,
  });
}

// ------------------------------------------------------------------ hair
const HAIR_V = {
  vp: 'attribute vec4 aH; attribute vec3 aTan; uniform vec4 uSway; varying vec4 vH; varying vec3 vTan;',
  vm: 'vH = aH; transformed += uSway.xyz * aH.x * aH.x * uSway.w * (0.7 + 0.6 * aH.z);',
  vpost: 'vTan = mat3(modelViewMatrix) * (mat3(skinMatrix) * aTan);',
};
const HAIR_P = `uniform sampler2D tStr; uniform vec3 uHairC; uniform vec4 uHairP, uCond; uniform float uCut; varying vec4 vH; varying vec3 vTan;
vec3 lkT = vec3(0.0, 1.0, 0.0); float lkShift = 0.0, lkAO = 1.0, lkShine = 1.0;
float lkMip(vec2 uv){ vec2 s = vec2(textureSize(LK_TEX, 0)); vec2 a = dFdx(uv * s), b = dFdy(uv * s); return max(0.0, 0.5 * log2(max(max(dot(a, a), dot(b, b)), 1e-8))); }`;
const HAIR_D = `
  vec3 T = lkT, H = lkSafe(L + V, N);
  float wd = saturate(nl * 0.7 + 0.3);
  o.directDiffuse += C * (wd * wd * 1.25 + 0.04) * material.diffuseContribution * RECIPROCAL_PI * mix(1.0, lkAO, 0.5);
  // two highlights run across the strands: a white one off the surface and a coloured one from within
  vec3 T1 = normalize(T + N * (lkShift - 0.1)), T2 = normalize(T + N * (lkShift + 0.12));
  float d1 = dot(T1, H), d2 = dot(T2, H), rg = material.roughness;
  float s1 = pow(sqrt(max(0.0, 1.0 - d1 * d1)), mix(140.0, 30.0, rg)), s2 = pow(sqrt(max(0.0, 1.0 - d2 * d2)), mix(60.0, 12.0, rg));
  float vis = smoothstep(-0.25, 0.4, nl) * lkAO * lkShine;
  o.directSpecular += lkCap(C * vis * (s1 * 0.02 + s2 * 0.3 * (material.diffuseContribution + 0.012)), 0.6);
  // light from behind glows through loose strands
  o.directDiffuse += C * pow(saturate(dot(V, -L)), 4.0) * vH.x * (material.diffuseContribution + 0.005) * RECIPROCAL_PI * lkAO;`;
const HAIR_A = `{
  reflectedLight.indirectDiffuse *= lkAO; reflectedLight.indirectSpecular *= lkAO * 0.5;
  // a sheen from the surroundings, so that hair keeps its flow in flat light
  float dl = length(gL);
  vec3 K = uWear.y > 0.5 && dl > 0.1 ? normalize(mat3(viewMatrix) * (gL / dl) + vec3(0.0, 0.8, 0.0)) : normalize(mat3(viewMatrix) * vec3(0.2, 1.0, 0.3));
  vec3 H = normalize(K + geometryViewDir); float d = dot(normalize(lkT + normal * lkShift), H);
  vec3 here = reflectedLight.indirectDiffuse / max(diffuseColor.rgb * lkAO, vec3(0.01));
  reflectedLight.indirectSpecular += min(here, vec3(2.0)) * pow(sqrt(max(0.0, 1.0 - d * d)), 30.0) * (0.008 + 0.3 * diffuseColor.rgb) * saturate(dot(normal, K) + 0.3) * lkAO * lkShine;
}`;

// mode: 'cut' keeps what covers more than uCut; 'fringe' blends in the rest; 'cover' uses multisample coverage;
// 'dither' scatters coverage over frames that are accumulated.
export function hairMaterial(u, mode) {
  const fringe = mode === 'fringe';
  const m = std({ map: u.tStr.value, side: THREE.DoubleSide, alphaTest: fringe ? 0 : mode === 'cover' ? 0.3 : LOOK.hairCut, alphaToCoverage: mode === 'cover', transparent: fringe, depthWrite: !fringe,
    polygonOffset: true, polygonOffsetFactor: -1, polygonOffsetUnits: -2 });
  m.forceSinglePass = true;
  return patch(m, 'hair-' + mode, u, {
    ...HAIR_V, fp: '#define LK_TEX map\n' + HAIR_P,
    surf: `vec4 t = texture2D(map, vLUv);
float hi = t.r; bool card = vLUv.y < 0.2;
float a = t.a * vH.w;
if (card) a = min(1.0, a * (1.0 + lkMip(vLUv) * 0.15));
else if (uCut > 0.6 || ${mode === 'dither' ? 'true' : 'false'}) a *= mix(0.3, 1.0, smoothstep(0.0, 0.3, abs(dot(normalize(vNormal), normalize(vViewPosition))) + (hi - 0.5) * 0.25)); // the outline thins
${mode === 'dither' ? `if (a < mix(0.45, lkDither(), ${f(LOOK.hairDither)})) discard; diffuseColor.a = 1.0;`
    : mode === 'cover' ? `diffuseColor.a = saturate((a - uCut) / max(fwidth(a), 0.1) + 0.5); if (diffuseColor.a < 0.02) discard;`
    : fringe ? 'if (a >= uCut || a < 0.02) discard; diffuseColor.a = pow(saturate(a / uCut), 1.15);'
    : 'if (a < uCut + (uCut > 0.6 ? 0.0 : (lkDither() - 0.5) * 0.3)) discard; diffuseColor.a = 1.0;'}
float wet = max(max(uCond.x, uCond.y * 0.6), uWet * (1.0 - uWear.y) * 0.7);
vec3 hc = uHairC + vec3(0.008, 0.007, 0.006); // even black hair returns some light
hc *= (0.25 + 1.5 * hi) * mix(0.6, 1.2, vH.x) * (0.92 + 0.16 * vH.z);
diffuseColor.rgb = hc * (1.0 - 0.35 * wet) * mix(vec3(1.0), vec3(0.8, 0.75, 0.7), uCond.z);
lkAO = mix(0.45, 1.0, vH.x) * (0.7 + 0.5 * hi) * mix(0.6, 1.1, vH.y); lkAO = min(lkAO, 1.0);
lkShift = (hi - 0.5) * 0.35 + (vH.z - 0.5) * 0.05;
lkShine = uHairP.y * ${f(LOOK.hairShine)} * (0.6 + 0.8 * hi) * smoothstep(0.2, 0.9, a) * (1.0 + 1.5 * wet);
float lkRough = mix(uHairP.x, 0.2, wet);`,
    norm: `normal = normalize(vNormal); lkT = lkSafe(vTan - normal * dot(vTan, normal) * 0.5, vec3(0.0, 1.0, 0.0));
{ // relief from the strands themselves
  vec3 sx = dFdx(-vViewPosition), sy = dFdy(-vViewPosition), r1 = cross(sy, normal), r2 = cross(normal, sx); float det = dot(sx, r1);
  vec3 b = sign(det) * (dFdx(hi) * r1 + dFdy(hi) * r2) / max(abs(det), 1e-10) * 0.0003;
  normal = lkSafe(normal - b / max(1.0, length(b) * 2.0), normal); }`,
    mat: 'material.specularColor = vec3(0.01); material.specularF90 = 0.15;',
    pre: 'figRim = 0.45 * lkAO;',
    dir: HAIR_D, after: HAIR_A,
  });
}

// Lashes, brows and moustache: soft strands laid over the skin.
export function fuzzMaterial(u) {
  const m = std({ side: THREE.DoubleSide, transparent: true, depthWrite: false });
  m.forceSinglePass = true;
  return patch(m, 'fuzz', u, {
    vp: HAIR_V.vp + 'attribute vec4 aC; varying vec4 vC;', vm: HAIR_V.vm + 'vC = aC;', vpost: HAIR_V.vpost,
    fp: '#define LK_TEX tStr\n' + HAIR_P + 'varying vec4 vC; uniform vec4 uEye;',
    surf: `vec3 t = texture2D(tStr, vLUv).rgb;
float a = t.r * vH.w;
if (vC.a > 1.5) a *= 1.0 - (vC.a > 2.5 ? uEye.z : uEye.y); // lower lashes hide when the eye shuts
a = saturate(a * (1.0 + lkMip(vLUv) * 0.15));
if (a < 0.02) discard;
diffuseColor = vec4(vC.rgb * (0.3 + 1.4 * t.g) * (0.75 + 0.5 * vH.z), a);
lkAO = vC.a > 0.5 ? 0.4 : mix(0.7, 1.0, vH.x); lkShift = (t.b - 0.5) * 0.3; lkShine = vC.a > 0.5 ? 0.0 : 0.4;
float lkRough = 0.6;`,
    norm: 'normal = normalize(vNormal); lkT = lkSafe(vTan, vec3(0.0, 1.0, 0.0));',
    mat: 'material.specularColor = vec3(0.005); material.specularF90 = 0.05;',
    pre: 'figRim = 0.0;',
    dir: HAIR_D, after: HAIR_A,
  });
}

// Single strands, spread to face the lens. A strand thinner than a pixel is drawn a pixel wide and covers that share of frames.
// uFib: width in metres, pixels per unit at unit distance, share of light, spare.
export function fibreMaterial(u, tinted = false) {
  const m = std({ side: THREE.DoubleSide });
  return patch(m, 'fibre' + tinted, u, {
    vp: `attribute vec4 aH; attribute vec3 aTan; uniform vec4 uSway, uFib; varying vec4 vH; varying vec3 vTan; varying float vCov;${tinted ? ' attribute vec3 aC; varying vec3 vC;' : ''}`,
    vm: `vH = aH; transformed += uSway.xyz * aH.x * aH.x * uSway.w * (0.7 + 0.6 * aH.z);${tinted ? ' vC = aC;' : ''}`,
    vpost: `vTan = mat3(modelViewMatrix) * (mat3(skinMatrix) * aTan);
{ vec3 V = normalize(-mvPosition.xyz); vec3 S = cross(vTan, V); S = dot(S, S) > 1e-8 ? normalize(S) : vec3(1.0, 0.0, 0.0);
  float px = -mvPosition.z / (projectionMatrix[1][1] * uFib.y), w = uFib.x * mix(1.0, 0.35, aH.x * aH.x);
  float ww = max(w, px * 0.9); vCov = w / ww;
  mvPosition.xyz += S * (aH.w * 2.0 - 1.0) * ww * 0.5; gl_Position = projectionMatrix * mvPosition; }`,
    fp: `uniform vec3 uHairC; uniform vec4 uHairP, uCond, uFib; varying vec4 vH; varying vec3 vTan; varying float vCov;${tinted ? ' varying vec3 vC;' : ''}
vec3 lkT = vec3(0.0, 1.0, 0.0); float lkShift = 0.0, lkAO = 1.0, lkShine = 1.0;`,
    surf: `float a = saturate(vCov * uFib.z) * (1.0 - smoothstep(0.7, 1.0, vH.x) * 0.7)${tinted ? ' * smoothstep(0.0, 0.25, vH.x)' : ''};
if (a < lkDither()) discard;
float wet = max(max(uCond.x, uCond.y * 0.6), uWet * (1.0 - uWear.y) * 0.7);
vec3 hc = ${tinted ? 'vC' : 'uHairC'} + vec3(0.008, 0.007, 0.006);
hc *= ${tinted ? '(0.45 + 1.3 * vH.z * vH.z + 0.1) * mix(0.75, 1.25, vH.x)' : '(0.5 + 1.1 * vH.z) * mix(0.6, 1.35, vH.x)'};
diffuseColor = vec4(hc * (1.0 - 0.35 * wet), 1.0);
lkAO = min(1.0, mix(0.5, 1.0, vH.x) * mix(0.6, 1.15, vH.y));
lkShift = (vH.z - 0.5) * 0.2;
lkShine = uHairP.y * ${f(LOOK.hairShine)} * (1.0 + 1.5 * wet);
float lkRough = mix(uHairP.x, 0.2, wet);`,
    norm: 'normal = normalize(vNormal); lkT = lkSafe(vTan, vec3(0.0, 1.0, 0.0));',
    mat: 'material.specularColor = vec3(0.01); material.specularF90 = 0.15;',
    pre: tinted ? 'figRim = 0.1 * lkAO;' : 'figRim = 0.45 * lkAO;',
    dir: HAIR_D, after: HAIR_A,
  });
}
