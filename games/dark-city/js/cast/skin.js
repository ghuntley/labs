// The surface of the scanned head: skin that scatters light beneath a two-lobed sheen, eyes with a refracted iris,
// and the inside of the mouth. The maps come from tests/dark-city/cast/art/gface.py and gparts.py.
import * as THREE from '../vendor/three.js';
import { TUNE } from './tuning.js';

let lut = null;
// Light leaving skin by angle of incidence (across) and curvature (down), gathered over the diffusion profile of skin.
export function scatterLut() {
  if (lut) return lut;
  const W = 64, H = 16, d = new Uint8Array(W * H * 4);
  const prof = [[0.233, 0.455, 0.649, 0.0064], [0.1, 0.336, 0.344, 0.0484], [0.118, 0.198, 0, 0.187], [0.113, 0.007, 0.007, 0.567], [0.358, 0.004, 0, 1.99], [0.078, 0, 0, 7.41]];
  const K = 64, xs = Array.from({ length: 2 * K + 1 }, (_, k) => ((k - K) / K) * Math.PI);
  for (let j = 0; j < H; j++) {
    // radii are taken smaller than life, so that the spread reads at the scale of a face
    const rad = TUNE.skinCurveMm[0] * (TUNE.skinCurveMm[1] / TUNE.skinCurveMm[0]) ** (j / (H - 1));
    const G = [0, 1, 2].map((c) => xs.map((x) => { const r = 2 * rad * Math.sin(Math.abs(x) / 2); let s = 0; for (const p of prof) s += (p[c] * Math.exp(-(r * r) / (2 * p[3]))) / p[3]; return s; }));
    const sum = G.map((g) => g.reduce((a, b) => a + b, 0));
    for (let i = 0; i < W; i++) {
      const th = Math.acos((i / (W - 1)) * 2 - 1), cos = xs.map((x) => Math.max(0, Math.cos(th + x)));
      for (let c = 0; c < 3; c++) { let a = 0; for (let k = 0; k < xs.length; k++) a += cos[k] * G[c][k]; d[(j * W + i) * 4 + c] = Math.round(255 * Math.min(1, a / sum[c])); }
      d[(j * W + i) * 4 + 3] = 255;
    }
  }
  lut = new THREE.DataTexture(d, W, H); lut.magFilter = lut.minFilter = THREE.LinearFilter; lut.needsUpdate = true;
  return lut;
}

const f = (v) => (+v).toFixed(3);

const VARY = `flat varying float vKind; varying vec4 vX; varying vec4 vE; varying vec3 vEV; varying vec3 vH; varying vec3 vA;`;
const VPARS = `${VARY}
attribute float aKind; attribute vec4 aX; attribute vec4 aCr;
uniform vec4 uEyeL; uniform vec4 uEyeR; uniform vec4 uCrA; uniform vec4 uCrB; uniform float uHead;`;
const VMAIN = `
vKind = aKind; vX = aX; vE = vec4(0.0, 0.0, 1.0, 0.0); vEV = vec3(0.0, 0.0, 1.0); vH = vec3(0.0); vA = vec3(0.0, 0.0, 1.0);
{
  float side = smoothstep(-0.012, 0.012, position.x);
  vE.w = aCr.x * mix(uCrA.y, uCrA.x, side) + aCr.y * uCrA.z + aCr.z * mix(uCrB.x, uCrA.w, side) + aCr.w * uCrB.y;
  if (aKind > 1.5) { vH = aCr.rgb; vE.w = 0.0; }
  if (aKind > 0.5 && aKind < 1.5) {
    vec4 e = position.x > 0.0 ? uEyeL : uEyeR;
    vE.xyz = (position - e.xyz) / e.w;
    // the camera as the eye sees it
    mat4 M = modelMatrix * skinMatrix; mat3 Rm = mat3(M);
    vEV = (transpose(Rm) * (cameraPosition - (M * vec4(position, 1.0)).xyz));
    // where this lies in the opening, in the frame of the head
    mat4 Hm = getBoneMatrix(uHead);
    vH = (transpose(mat3(Hm)) * ((skinMatrix * vec4(position, 1.0)).xyz - Hm[3].xyz) - e.xyz) / e.w; vH.x *= sign(e.x);
    vE.w = e.x > 0.0 ? uCrB.z : uCrB.w;
    vA = normalize(mat3(viewMatrix) * (Rm * vec3(0.0, 0.0, 1.0)));
    // the bulge of the cornea gives way under a closing lid
    float shut = smoothstep(0.4, 0.95, vE.w), rl = length(vE.xyz);
    transformed -= (skinMatrix * vec4(vE.xyz / rl * (rl - min(rl, 1.0 - 0.04 * shut)) * shut * e.w, 0.0)).xyz;
  }
}`;

const FPARS = `${VARY}
uniform sampler2D tParts, tLut; SAMPLERS
uniform vec4 uIris, uIris2, uWhite, uOpen, uSkin; uniform vec3 uLashC;
float sCurv = 0.0, sThin = 0.0, sCav = 1.0, sSpec = 1.0, sIn = 0.0, sOcc = 1.0, sIris = 0.0, sGr = 0.1, sWet = 1.0, sGlint = 0.0, sLamp = 0.0; vec3 sC = vec3(0.0, 0.0, 1.0); vec3 sN = vec3(0.0, 0.0, 1.0), sAxis = vec3(0.0, 0.0, 1.0);
vec2 eyeUv(vec3 d) { float th = acos(clamp(d.z, -1.0, 1.0)); float r = th < 0.5 ? th : 0.5 + min((th - 0.5) / 1.25, 1.0) * 0.5; vec2 q = d.xy / max(length(d.xy), 1e-5); return vec2(0.25) + vec2(q.x, -q.y) * r * 0.246; }
float sGGX(float nh, float a) { float a2 = a * a, d = nh * nh * (a2 - 1.0) + 1.0; return a2 / (PI * d * d); }
vec3 sLut(float nl) { return textureLod(tLut, vec2((nl * 0.5 + 0.5) * 0.984 + 0.008, sCurv * 0.9375 + 0.031), 0.0).rgb; }
`;

// How each lamp falls on the head. Returns the share of the renderer's own rim light to keep.
const LIGHT = `
void cLight(const in IncidentLight l, const in vec3 N, const in vec3 V, const in PhysicalMaterial m, inout ReflectedLight o) {
  vec3 L = l.direction; float nl = dot(N, L);
  if (cSkin > 0.0) {
    // red light travels furthest under the skin, so it follows the broadest form
    float ns = dot(sN, L);
    vec3 sc = vec3(sLut(mix(nl, ns, 0.85)).r, sLut(mix(nl, ns, 0.5)).g, sLut(mix(nl, ns, 0.35)).b);
    sc = mix(vec3(saturate((nl + 0.12) / 1.12)), sc, uSkin.x);
    o.directDiffuse += l.color * sc * m.diffuseColor * RECIPROCAL_PI * mix(0.8, 1.0, sCav) * sOcc;
    if (sThin > 0.01) {
      float tr = pow(saturate(dot(V, -normalize(L + sN * 0.3))), 3.0) + 0.3 * saturate(-ns);
      o.directDiffuse += min(l.color, vec3(12.0)) * tr * sThin * vec3(1.0, 0.3, 0.16) * m.diffuseColor * RECIPROCAL_PI * ${f(TUNE.skinThrough)} * uSkin.x;
    }
    float d = saturate(nl);
    if (d > 0.0) {
      vec3 H = normalize(L + V); float nh = saturate(dot(N, H)), nv = max(dot(N, V), 0.05), vh = saturate(dot(V, H));
      float F = 0.028 + 0.6 * pow(1.0 - vh, 5.0);
      float r = m.roughness, a1 = r * r * 0.75, a2 = min(r * r * 1.5, 1.0);
      float D = mix(sGGX(nh, a1), sGGX(nh, a2), 0.75);
      float vis = 0.5 / max(mix(2.0 * d * nv, d + nv, a2), 1e-3);
      o.directSpecular += l.color * min(D * F * vis, 16.0) * d * sSpec;
    }
  } else if (cEye > 0.0) {
    // light wraps through the white of the eye; through the cornea it gathers on the far side of the iris
    float na = dot(sAxis, L);
    vec3 off = N - sAxis * dot(N, sAxis), side = L - sAxis * na;
    float far = dot(off, side) / max(length(side), 0.05) * 2.5;
    float sc = saturate(nl * 0.55 + 0.5), ir = saturate(na * 0.5 + 0.62) * (1.0 + 0.6 * clamp(-far, -0.4, 1.0) * saturate(length(side) * 2.0));
    o.directDiffuse += l.color * mix(sc, ir, sIris) * m.diffuseColor * RECIPROCAL_PI * sOcc;
    // each lamp leaves its image on the cornea, drawn in toward the iris so that it shows
    vec3 H = normalize(normalize(mix(L, V + vec3(0.0, 0.3, 0.0), 0.5)) + V); float nh = saturate(dot(sC, H));
    float g = smoothstep(1.0 - sGr * sGr, 1.0 - sGr * sGr * 0.25, nh);
    vec3 sp = min(l.color, vec3(6.0)) * saturate(na + 0.4) * mix(0.5, 1.0, sOcc) * sWet;
    sLamp += dot(sp, vec3(0.33));
    o.directSpecular += sp * (g * 1.8 + sGGX(nh, 0.3) * 0.012);
  } else {
    o.directDiffuse += l.color * saturate(nl * 0.6 + 0.4) * m.diffuseColor * RECIPROCAL_PI * sOcc;
    o.directSpecular += l.color * sGGX(saturate(dot(N, normalize(L + V))), 0.25) * 0.008 * sOcc * sIn;
  }
}`;

const SURF = `
float kind = vKind;
vec2 dU = dFdx(vMapUv), dV = dFdy(vMapUv);
float pxm = length(fwidth(vRest)); // metres beneath one pixel
float nearK = 1.0 - smoothstep(0.0005, 0.002, pxm);
vec3 msk = vec3(0.5, 0.7, 0.3); vec2 bumpN = vec2(0.0); float rough = 0.6;
vec3 V0 = normalize(vViewPosition), N0 = normalize(vNormal);
if (kind < 0.5) {
  cSkin = 1.0;
  vec3 cB = textureGrad(normalMap, vMapUv, dU, dV).xyz; bumpN = cB.xy * 2.0 - 1.0; rough = cB.b;
  MASK
  sCav = clamp(msk.r * 2.0, 0.4, 1.0);
  sCurv = clamp(vX.y * 1.2 + 0.25, 0.0, 1.0) * uSkin.y; sThin = vX.z;
  sOcc = mix(1.0, vX.x, 0.6); cAO = clamp(mix(1.0, vX.w, 1.2) * mix(0.6, 1.0, vX.x), 0.25, 1.0);
  DETAIL
  sSpec = ${f(TUNE.skinSpec)} * (0.8 + 0.5 * msk.b) * mix(0.4, 1.0, sCav) * mix(0.4, 1.0, vX.x) * (1.0 - 0.7 * smoothstep(0.6, 0.7, cB.b));
  diffuseColor.rgb *= mix(0.88, 1.0, sCav);
  float wet = uCFx.x;
  if (wet > 0.001) { float bead = smoothstep(0.6, 0.85, cNoise(vRest * vec3(220.0, 90.0, 220.0))); rough = mix(rough, 0.14 + 0.22 * (1.0 - bead), wet * 0.85); sSpec *= 1.0 + wet; diffuseColor.rgb *= 1.0 - 0.12 * wet; }
} else if (kind < 1.5) {
  cEye = 1.0; cRimK = 0.0; rough = 0.08;
  // the iris rests a little below the centre of the ball, in the middle of the opening
  const mat2 tilt = mat2(0.9968, -0.08, 0.08, 0.9968);
  vec3 d = normalize(vE.xyz), v = normalize(vEV); d.yz = tilt * d.yz; v.yz = tilt * v.yz;
  const float IR = 0.41;
  float th = acos(clamp(d.z, -1.0, 1.0)), lod = clamp(log2(max(pxm * 14000.0, 1.0)), 0.0, 4.0);
  vec3 ic = vec3(0.0);
  if (th < IR * 1.4) {
    // through the cornea onto the plane of the iris
    vec3 rf = refract(-v, d, 0.73); float t = max((d.z - 0.86) / max(-rf.z, 0.25), 0.0); vec3 p = d + rf * t;
    float rr = length(p.xy) / 0.4, pu = uIris.w;
    float r2 = rr < pu ? rr / pu * 0.2 : 0.2 + (rr - pu) / (1.0 - pu) * 0.8;
    float a = min(r2, 1.2) * IR; vec3 q = vec3(p.xy / max(length(p.xy), 1e-5) * sin(a), cos(a));
    vec3 tx = textureLod(tParts, eyeUv(q), lod).rgb;
    ic = mix(uIris.rgb, uIris2.rgb, tx.g) * tx.r * 2.0 * (1.0 - 0.25 * smoothstep(0.8, 1.0, rr)) * (1.0 + 0.3 * smoothstep(0.1, -0.35, p.y));
    float e = clamp(pxm * 170.0, 0.03, 0.4);
    ic = mix(vec3(0.004), ic, smoothstep(pu - e * 0.5, pu + e * 0.5, rr));
    // the edge of the iris melts into the white
    float e2 = max(e, 0.09);
    sIris = 1.0 - smoothstep(1.0 - e2 * 0.6, 1.0 + e2 * 0.6, mix(rr, th / IR, 0.5));
  }
  float vein = textureLod(tParts, eyeUv(d), lod).b;
  vec3 white = uWhite.rgb * mix(vec3(1.0), vec3(0.85, 0.45, 0.42), clamp(vein * (0.3 + uWhite.w), 0.0, 1.0));
  white *= mix(0.9, 1.0, smoothstep(IR, IR * 1.2, th));
  white = mix(white, white * vec3(0.92, 0.66, 0.6), smoothstep(0.55, 1.1, th) * (0.55 + 0.45 * uWhite.w));
  float top = mix(uOpen.z, uOpen.w + 0.05, vE.w), bot = uOpen.w;
  float fx = clamp((vH.x - uOpen.x) / (uOpen.y - uOpen.x), 0.0, 1.0), bow = sin(fx * PI);
  // the caruncle fills the inner corner
  float car = 1.0 - smoothstep(0.03, 0.13, fx);
  white = mix(white, vec3(0.36, 0.14, 0.11), car * 0.8);
  cEyeC = mix(white, ic, sIris);
  // shade of the lids and the corners
  float mid = mix(bot, top, 0.45), yt = mix(mid, top, pow(bow, 0.55)), yb = mix(mid, bot, pow(bow, 0.7));
  float occ = mix(0.6, 1.0, smoothstep(0.0, 0.3, yt - vH.y)) * mix(0.78, 1.0, smoothstep(-0.02, 0.1, vH.y - yb)) * mix(0.65, 1.0, smoothstep(0.0, 0.22, min(fx, 1.0 - fx)));
  sOcc = occ; cAO = mix(occ, 1.0, 0.3);
  // the cornea is a smaller ball set in the front of the eye
  vec3 ax = normalize(vA);
  sC = normalize(mix(N0, normalize(N0 - ax * 0.45), 1.0 - smoothstep(0.4, 0.6, th)));
  sGr = clamp(pxm / 0.0146 * 1.1, 0.12, 0.25); sWet = mix(0.35, 1.0, 1.0 - smoothstep(0.4, 0.7, th));
  // what the cornea mirrors of the room: brighter above, dark below; a faint glint that always shows; the tear line along the lower lid
  vec3 rw = inverseTransformDirection(reflect(-V0, sC), viewMatrix);
  float fr = 0.03 + 0.5 * pow(1.0 - saturate(dot(sC, V0)), 5.0);
  float room = smoothstep(-0.1, 0.5, rw.y) * 0.5 + 0.5 * smoothstep(0.25, 0.4, rw.y) * smoothstep(0.9, 0.6, rw.y) * smoothstep(0.3, 0.6, abs(rw.x));
  float gr = max(0.07, pxm / 0.0146 * 0.8);
  vec2 gq = (d.xy - vec2(-0.12, 0.11)) * vec2(1.0, 0.85);
  sGlint = smoothstep(gr, gr * 0.4, length(gq)) * min(1.0, 0.012 / (gr * gr) + 0.3) * smoothstep(0.2, 0.5, dot(N0, V0));
  cGlint = room * fr * 1.6 * sWet * smoothstep(0.0, 0.15, yt - vH.y) * (1.0 - car)
    + smoothstep(0.05, 0.0, abs(vH.y - yb - 0.03)) * smoothstep(0.2, 0.5, bow) * 0.07;
  GLINT
} else if (kind > 3.5 && kind < 4.5) {
  float far = smoothstep(0.0005, 0.002, pxm);
  float a = textureGrad(tParts, vMapUv, dU, dV).r * uSkin.z * (1.0 + far);
  float low = step(0.875, vMapUv.y);
#ifdef G_TAA
  if (!gCover(min(a, 1.0), 0.35)) discard;
#else
  if (a < 0.35) discard;
#endif
  diffuseColor.rgb = uLashC * (1.0 + low * 1.5); cRimK = 0.0; cAO = 0.6; sOcc = 0.6; rough = 0.8;
} else {
  // inside the mouth
  vec3 c = kind < 2.5 ? vec3(0.05, 0.014, 0.012) : pow(vH, vec3(2.2));
  diffuseColor.rgb = c * uIris2.w; sOcc = vX.x * ${f(TUNE.mouthLight)}; cAO = vX.w; sIn = kind < 3.5 && kind > 2.5 ? 1.0 : 0.3; rough = kind < 3.5 ? 0.3 : 0.4; cRimK = 0.0;
}`;

const col = (h) => new THREE.Color('#' + h);

export function skinMaterial(R, face, U, o, { extend, patch, lift }) {
  const lvl = R.q?.level ?? 2, M = face.meta, h = face.head, P = face.parts;
  const m = new THREE.MeshStandardMaterial({ map: face.map, normalMap: face.nrm, roughness: 0.5, metalness: 0 });
  m.normalScale.set(1, -1);
  const iris = col(M.iris || '4a3020').multiplyScalar(TUNE.irisGain), inner = iris.clone().lerp(new THREE.Color(0.3, 0.17, 0.07), 0.3);
  const white = col(M.white || (o.alien ? 'a8a49e' : 'c9bfb4')).multiplyScalar(TUNE.eyeWhite);
  const hi = lvl >= 2 && !!face.msk && !!P.pores;
  const uni = { ...U, tParts: { value: P.parts }, tLut: { value: scatterLut() },
    uEyeL: { value: new THREE.Vector4(...M.eyes[0], h.r) }, uEyeR: { value: new THREE.Vector4(...M.eyes[1], h.r) }, uHead: { value: h.headBone ?? 5 },
    uCrA: { value: new THREE.Vector4() }, uCrB: { value: new THREE.Vector4() },
    uIris: { value: new THREE.Vector4(iris.r, iris.g, iris.b, M.pupil ?? 0.36) }, uIris2: { value: new THREE.Vector4(inner.r, inner.g, inner.b, (o.alien ? 0.8 : 1) * TUNE.teethGain) },
    uWhite: { value: new THREE.Vector4(white.r, white.g, white.b, M.red ?? 0.1) }, uOpen: { value: new THREE.Vector4(...(M.open || [-0.8, 0.9, 0.3, -0.35])) },
    uSkin: { value: new THREE.Vector4(o.alien ? 0.3 : 1, TUNE.skinScatter, o.alien ? 0.3 : M.fr === 'f' ? 1.3 : 0.9, 0) }, uLashC: { value: new THREE.Color(o.alien ? 0x5a5450 : 0x120c0a) } };
  if (hi) Object.assign(uni, { tPores: { value: P.pores }, tCrease: { value: P.crease }, tMask: { value: face.msk } });
  const surf = SURF.replace('MASK', hi ? 'msk = textureGrad(tMask, vMapUv, dU, dV).rgb;' : '')
    .replace('DETAIL', hi ? `
  if (nearK > 0.01) { vec3 pv = textureGrad(tPores, vMapUv * 36.0, dU * 36.0, dV * 36.0).rgb; float k = nearK * msk.g; bumpN += (pv.xy * 2.0 - 1.0) * ${f(TUNE.skinMicro)} * k; rough += (0.6 - pv.z) * 0.2 * k; }
  if (vE.w > 0.01) { vec3 cr = textureGrad(tCrease, vMapUv, dU, dV).xyz; float k = min(vE.w, 1.2); bumpN += (cr.xy * 2.0 - 1.0) * k; diffuseColor.rgb *= 1.0 - 0.2 * cr.z * k; }` : '');
  const out = extend(R, m, `skin${lvl}${hi ? 'h' : ''}`, uni, (s) => {
    s.vertexShader = patch(patch(patch(s.vertexShader, 'common', VPARS), 'skinning_vertex', VMAIN), 'shadowmap_vertex', lift);
    let fs = s.fragmentShader;
    const lit = fs.includes('#include <aomap_fragment>') && ((fs.includes('void gDirect(') && fs.includes('gRimK')) || fs.includes('#include <lights_physical_pars_fragment>'));
    fs = patch(fs, 'common', FPARS.replace('SAMPLERS', hi ? 'uniform sampler2D tPores, tCrease, tMask;' : ''));
    fs = patch(fs, 'map_fragment', `#include <map_fragment>\n${surf.replace('GLINT', lit ? 'diffuseColor.rgb = vec3(0.5); cEyeC *= 2.0;' : 'diffuseColor.rgb = cEyeC;')}`, 'replace');
    fs = patch(fs, 'roughnessmap_fragment', 'float roughnessFactor = clamp(rough, 0.06, 1.0);', 'replace');
    fs = patch(fs, 'normal_fragment_maps', `sN = normal; sAxis = normalize(vA);
      if (cSkin > 0.0) { vec3 mapN; mapN.xy = bumpN * normalScale * ${f(TUNE.skinRelief)}; mapN.z = sqrt(max(0.05, 1.0 - dot(mapN.xy, mapN.xy))); normal = normalize(tbn * mapN); }`, 'replace');
    fs = patch(fs, 'lights_physical_fragment', `if (cSkin > 0.0) { material.specularColor = vec3(0.028) * min(sSpec, 1.5); material.specularF90 = 0.35 * min(sSpec, 1.0); } else if (cEye > 0.0) material.specularColor = vec3(0.04); else { material.specularColor = vec3(0.01); material.specularF90 = 0.1; }`);
    // the standing glint gives way where a lamp has left its own
    fs = patch(fs, 'aomap_fragment', 'if (cEye > 0.0) cGlint += sGlint * mix(1.0, 0.5, smoothstep(0.2, 1.0, sLamp));', 'before');
    s.fragmentShader = fs;
  }, { light: LIGHT, rim: TUNE.skinRim, fill: TUNE.skinFill });
  out.userData.skin = uni;
  return out;
}

// Lashes drawn softly over the face, for figures seen close.
export function lashMaterial(R, face, U, o, { extend, patch }) {
  const m = new THREE.MeshStandardMaterial({ map: face.parts.parts, color: o.alien ? 0x4a4440 : 0x140d0a, roughness: 0.7, metalness: 0, transparent: true, depthWrite: false });
  const k = o.alien ? 0.3 : face.meta.fr === 'f' ? 1.2 : 0.8;
  const out = extend(R, m, 'lash', { ...U, uLashK: { value: k } }, (s) => {
    s.fragmentShader = patch(s.fragmentShader, 'common', 'uniform float uLashK;');
    s.fragmentShader = patch(s.fragmentShader, 'map_fragment', `float la = texture2D(map, vMapUv).r * uLashK;
      float far = smoothstep(0.0008, 0.003, length(fwidth(vRest)));
      diffuseColor.a = clamp(la * (1.0 + 0.6 * far), 0.0, 1.0) * (1.0 - 0.6 * far);
      if (diffuseColor.a < 0.02) discard;
      diffuseColor.rgb *= 1.0 + step(0.875, vMapUv.y) * 1.2; cRimK = 0.0; cAO = 0.6;`, 'replace');
    s.fragmentShader = patch(s.fragmentShader, 'lights_physical_fragment', 'material.specularColor = vec3(0.01); material.specularF90 = 0.05;');
  }, { rim: 0, fill: 0.5 });
  out.userData.noShadow = true;
  return out;
}

// Carries this frame's expression to the shader: creases, and how far each lid has closed.
const tmp = new Float32Array(6);
export function driveSkin(mat, face, w) {
  const u = mat.userData.skin; if (!u) return;
  const E = face.head.expr, S = E.S, k = (face.meta.crease ?? 0.6) * TUNE.creaseGain, c = E.creases(w, tmp);
  const b = w[S.blink] + 0.3 * w[S.lookDown] + 0.25 * w[S.squint], l = (w[S.blinkL] || 0) + 0.25 * (w[S.squintL] || 0), r = (w[S.blinkR] || 0) + 0.25 * (w[S.squintR] || 0);
  u.uCrA.value.set(c[0] * k, c[1] * k, c[2] * k, c[3] * k);
  u.uCrB.value.set(c[4] * k, c[5] * k, Math.min(1, b + l), Math.min(1, b + r));
}
