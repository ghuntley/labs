// Shading for people: skin that scatters light beneath its surface, wet eyes, hair with
// streaked highlights, dyed cloth with a soft sheen, and a side key that keeps faces readable.
import * as THREE from '../three.js';
import { patch, quality } from '../materials.js';
import { light, rimK, sssK, glf } from '../lighting.js';
import { T } from '../../../core/tuning.js';
import { eyeUniforms, EYE_VPARS, EYE_VERT, EYE_PARS, EYE_SURF, EYE_LIGHT, EYE_DIRECT, eyeFinal } from './eyes.js';
import { SHARED, SKIN_PARS, SKIN_LIGHT, skinDirect } from './skin.js';

export const MAXM = 8;

// Tiling micro relief: rg skin pores, ba woven cloth.
let detail;
function detailTex() {
  if (detail) return detail;
  const S = 256, px = new Uint8Array(S * S * 4); let s = 99; const r = () => ((s = (Math.imul(s, 1664525) + 1013904223) >>> 0) / 4294967296);
  const H = new Float32Array(S * S), C = new Float32Array(S * S);
  for (let i = 0; i < 900; i++) {
    const cx = r() * S, cy = r() * S, rad = 1.5 + r() * 2.5, a = 0.5 + r();
    for (let y = -6; y <= 6; y++) for (let x = -6; x <= 6; x++) H[((Math.floor(cy) + y + S) % S) * S + (Math.floor(cx) + x + S) % S] -= a * Math.exp(-(x * x + y * y) / (rad * rad));
  }
  for (let y = 0; y < S; y++) for (let x = 0; x < S; x++) {
    const i = y * S + x, u = x / S * Math.PI * 2, v = y / S * Math.PI * 2;
    H[i] += 0.25 * Math.sin(u * 23 + Math.sin(v * 7) * 2) * Math.sin(v * 19 + Math.sin(u * 5) * 2);
    C[i] = (((x >> 3) + (y >> 3)) & 1 ? Math.sin((x & 7) / 8 * Math.PI) : Math.sin((y & 7) / 8 * Math.PI)) * 1.5 + r() * 0.3;
  }
  const at = (A, x, y) => A[((y + S) % S) * S + (x + S) % S], e = v => Math.max(0, Math.min(255, 128 + v * 127));
  for (let y = 0; y < S; y++) for (let x = 0; x < S; x++) {
    const i = (y * S + x) * 4;
    px[i] = e((at(H, x - 1, y) - at(H, x + 1, y)) * 0.8); px[i + 1] = e((at(H, x, y - 1) - at(H, x, y + 1)) * 0.8);
    px[i + 2] = e((at(C, x - 1, y) - at(C, x + 1, y)) * 0.8); px[i + 3] = e((at(C, x, y - 1) - at(C, x, y + 1)) * 0.8);
  }
  detail = new THREE.DataTexture(px, S, S); detail.wrapS = detail.wrapT = THREE.RepeatWrapping; detail.generateMipmaps = true;
  detail.minFilter = THREE.LinearMipmapLinearFilter; detail.magFilter = THREE.LinearFilter; detail.needsUpdate = true;
  return detail;
}

const srgb = a => new THREE.Color().setRGB(a[0], a[1], a[2], THREE.SRGBColorSpace);
const dye = (c, k = 1) => { const v = new THREE.Vector4(0, 0, 0, 0); if (c != null) { const q = new THREE.Color(c); v.set(q.r, q.g, q.b, k); } return { value: v }; };

// how far below the eyes each garment's neckline sits on a woman's chest
const NECK = { amy: -0.4, glory: -0.178, mary: -0.19, woman: -0.2, wren: -0.165, nurse: -0.17 };

// Uniforms shared by the body and head of one person.
export function castUniforms(f, look) {
  const B = f.body.m, H = f.head.m, tone = new THREE.Color(look.skin ?? 0xffffff);
  const hs = srgb(H.skin), bs = srgb(B.skin);
  const gain = B.src === H.src ? new THREE.Color(1, 1, 1) : new THREE.Color(hs.r / Math.max(bs.r, 0.02), hs.g / Math.max(bs.g, 0.02), hs.b / Math.max(bs.b, 0.02));
  for (const k of ['r', 'g', 'b']) gain[k] = Math.min(3, Math.max(0.25, gain[k]));
  const collar = look.top != null ? new THREE.Color(look.top) : srgb(B.top);
  // the cloth beside the neck is often lighter than the garment's average
  if (look.top != null) { const t = srgb(B.top); collar.multiplyScalar(Math.min(1.5, Math.max(0.7, Math.pow((t.r * 0.3 + t.g * 0.59 + t.b * 0.11) / Math.pow(Math.max(B.mean[0], 0.06), 2.2), 0.9)))); }
  const [lo, mid, hi] = H.hair, lift = look.hair != null && new THREE.Color(look.hair).getRGB({}, THREE.SRGBColorSpace).g > mid * 1.3;
  return {
    uTop: dye(look.top), uBot: dye(look.bot), uHair: dye(look.hair, look.hairK ?? 1),
    uMean: { value: new THREE.Vector2(...B.mean.map(v => Math.pow(Math.max(v, 0.06), 2.2))) },
    uHairS: { value: new THREE.Vector3(mid, 1 / (hi - lo + 0.02), lift ? 0.5 : 0.7) },
    uSkin: { value: tone }, uGain: { value: gain.multiply(tone) }, uSkinL: { value: hs.r * 0.3 + hs.g * 0.59 + hs.b * 0.11 },
    uCollar: { value: new THREE.Vector4(collar.r, collar.g, collar.b, look.neck ?? (H.f ? (NECK[f.body.name] ?? -0.17) : -0.24)) },
    uEye: { value: new THREE.Vector3(...f.eye) },
    uFlash: { value: new THREE.Color(0, 0, 0) }, uRim: { value: new THREE.Color(0, 0, 0) },
    uKeyD: { value: new THREE.Vector3(0, 1, 0) }, uKeyC: { value: new THREE.Color(0, 0, 0) }, uAmb: { value: new THREE.Color(1, 1, 1) }, uCap: { value: 100 },
    tMorph: { value: f.morph }, uMorph: { value: Array.from({ length: MAXM }, () => new THREE.Vector2()) }, uNM: { value: 0 }, uMorphN: { value: f.nm },
    uSway: { value: new THREE.Vector3() }, tDet: { value: detailTex() }, ...SHARED, ...eyeUniforms(f, look),
    uSkinK: { value: new THREE.Vector4((H.pores ?? 1) * (H.f ? 0.8 : 1) * T.poreK, T.skinSpecK, 0, 0) },
  };
}

const VERT_PARS = `attribute vec3 aInfo; varying vec3 vInfo; varying vec3 vBind;
#ifdef HEAD
uniform highp sampler2D tMorph; uniform vec2 uMorph[${MAXM}]; uniform int uNM; uniform float uMorphN; uniform vec3 uSway, uEye;
#endif\n`;
const VERT = `#include <begin_vertex>
vInfo = aInfo; vBind = position;
#ifdef HEAD
if (aInfo.z >= 0.0) for (int i = 0; i < ${MAXM}; i++) { if (i >= uNM) break;
  int t = int(uMorph[i].x * uMorphN + aInfo.z + 0.5); transformed += texelFetch(tMorph, ivec2(t & 1023, t >> 10), 0).xyz * uMorph[i].y; }
// loose hair trails the head
if ((aInfo.y > 2.5 && aInfo.y < 3.5) || (aInfo.y > 4.5 && aInfo.y < 5.5)) transformed += uSway * smoothstep(0.02, 0.22, uEye.y - position.y);
#endif`;

const FRAG_PARS = `uniform sampler2D tMask, tWear, tDet, uNoise; uniform vec4 uTop, uBot, uHair, uEnv, uCollar; uniform vec2 uMean; uniform float uWet, uSkinL;
uniform vec3 uHairS, uSkin, uGain, uEye, uFlash, uRim, uKeyD, uKeyC, uAmb; uniform float uCap; varying vec3 vInfo; varying vec3 vBind;
float cLum(vec3 c) { return dot(c, vec3(0.3, 0.59, 0.11)); }\n${SKIN_PARS}\n`;

const BODY = `vec4 tx = texture2D(map, vMapUv); vec3 dtl = texture2D(normalMap, vNormalMapUv).rgb;
vec3 mk = smoothstep(0.3, 0.7, texture2D(tMask, vMapUv).rgb);
float cloth = max(mk.r, mk.g), skin = mk.b, hair = 0.0, eye = 0.0, mouth = 0.0, thin = 0.0;
vec3 c = tx.rgb * mix(vec3(1.0), uGain, skin); float l = cLum(tx.rgb);
c = mix(c, uTop.rgb * clamp(pow(l / uMean.x, 0.9), 0.25, 2.2), mk.r * uTop.a);
c = mix(c, uBot.rgb * clamp(pow(l / uMean.y, 0.9), 0.25, 2.2), mk.g * uBot.a);
vec3 wr = texture2D(tWear, vMapUv * 4.0).rgb;
float soil = (1.0 - smoothstep(0.0, 0.5, vBind.y + (wr.r - 0.5) * 0.3)) * uEnv.x * uEnv.w;
c = mix(c, c * 0.6 + vec3(0.04, 0.03, 0.02), soil * 0.5);
float rough = dtl.b + (wr.r - 0.5) * 0.12 * cloth;
vec2 mn = (dtl.xy * 2.0 - 1.0) * mix(0.9, 0.5, skin);
float ao = vInfo.x * mix(0.75, 1.0, smoothstep(0.0, 0.5, vBind.y));`;

const HEAD = `vec4 tx = texture2D(map, vMapUv); vec3 dtl = texture2D(normalMap, vNormalMapUv).rgb;
int cls = int(vInfo.y + 0.5);
bool card = cls == 3 || cls == 4;
diffuseColor.a = card ? tx.a : 1.0;
float eye = cls == 1 ? 1.0 : 0.0, mouth = cls == 2 ? 1.0 : 0.0;
vec3 mk3 = texture2D(tMask, vMapUv).rgb; float hm = mk3.r; float curv = mk3.g, cav = mk3.b;
float hair = cls == 0 ? hm : (cls == 3 || cls == 5) ? 1.0 : 0.0;
float skin = cls == 0 ? 1.0 - hair : 0.0, cloth = cls == 6 ? 1.0 : 0.0;
vec3 q = vec3(vBind.x, vBind.y - uEye.y, vBind.z - uEye.z);
vec3 c = tx.rgb * mix(vec3(1.0), uSkin, skin); float l = cLum(tx.rgb);
if (uHair.a > 0.0 && hair > 0.0) {
  // dark hair lifted to a light colour keeps its strands without blowing out
  float t = clamp((pow(l, 0.4545) - uHairS.x) * uHairS.y, -1.0, 1.2);
  c = mix(c, uHair.rgb * exp(t * uHairS.z * 1.8) * (uHairS.z < 0.6 ? 0.7 : 0.9), hm * uHair.a);
}
float rough = dtl.b; vec2 mn = (dtl.xy * 2.0 - 1.0) * mix(1.0, 0.6, hair);
if (cls == 0) {
  // carry the garment up over the chest that belongs to the head
  // a rounded neckline, lower in front, finished with a ribbed band
  float fr_ = smoothstep(-0.12, -0.02, q.z);
  float edge = uCollar.w - 0.022 * fr_ * exp(-q.x * q.x / 0.0025) + 0.05 * (1.0 - fr_) + q.x * q.x * 4.0;
  float de = edge - q.y, k = smoothstep(-0.0012, 0.0012, de) * skin;
  float band = 1.0 - smoothstep(0.010, 0.012, de), rib = 0.5 + 0.5 * sin(atan(q.x, q.z + 0.08) * 160.0);
  c *= 1.0 - 0.25 * (1.0 - smoothstep(0.0, 0.006, -de)) * (1.0 - k) * step(-0.35, uCollar.w);
  c = mix(c, uCollar.rgb * clamp(0.95 + 0.05 * l / max(uSkinL, 0.02), 0.95, 1.05) * mix(1.0, 0.9 + 0.08 * rib, band), k);
  cav = mix(cav, 1.0, k);
  cloth = k; skin -= k; rough = mix(rough, 0.88, k); mn *= 1.0 - k * 0.9;
}
// ears and the tip of the nose let light through
vec3 ea = (vec3(abs(q.x), q.yz) - vec3(0.078, -0.012, -0.085)) / vec3(0.015, 0.03, 0.025), na = q - vec3(0.0, -0.035, 0.04);
float thin = skin * (exp(-dot(ea, ea)) + 0.5 * exp(-dot(na, na) / 0.0003));
float ao = mix(vInfo.x, max(vInfo.x, 0.9), cloth) * mix(1.0, cav, skin * 0.6);
#ifdef REAL
${EYE_SURF}
#else
if (eye > 0.5) { mn = vec2(0.0); ao = min(ao, 0.8) * mix(1.0, 0.55, smoothstep(0.0, 0.008, q.y)); c *= 0.8; }
#endif
if (mouth > 0.5) ao = max(ao, 0.35) * 0.8;`;

const TAIL = `
c *= 1.0 - 0.25 * uWet * cloth; rough = mix(rough, rough * 0.55, uWet * (1.0 - skin * 0.5) * (1.0 - eye));
diffuseColor.rgb = c;`;

const NORMAL = `float pcav = 1.0; {
#if DETAIL > 0
  float near = 1.0 - smoothstep(1.2, 4.5, length(vViewPosition));
  if (near > 0.0 && eye < 0.5 && mouth < 0.5) {
    vec2 du = vMapUv * TILE;
    vec4 dd = texture2D(tDet, du) * 2.0 - 1.0;
    mn += dd.zw * cloth * 0.22 * near;
    diffuseColor.rgb *= 1.0 + dd.z * cloth * 0.06 * near;
#ifdef HEAD
    // pores open widest over the nose and cheeks and close around the eyes
    vec3 pq = vec3(abs(q.x), q.yz);
    float pz = 0.55 + 0.6 * exp(-dot((pq.xy - vec2(0.025, -0.03)) / vec2(0.035, 0.025), (pq.xy - vec2(0.025, -0.03)) / vec2(0.035, 0.025))) + 0.2 * smoothstep(0.02, 0.05, q.y);
    pz *= mix(0.25, 1.0, smoothstep(0.6, 1.4, length((pq.xy - vec2(0.032, 0.0)) / vec2(0.02, 0.012)))) * smoothstep(0.38, 0.46, rough);
    pz *= smoothstep(-0.17, -0.12, q.y);
    vec2 pu = vMapUv * TILE * 1.7;
    vec3 p1 = texture2D(tPores, pu).rgb, p2 = texture2D(tPores, pu.yx * 0.43 + 0.37).rgb;
    float pk = skin * near * pz * uSkinK.x;
    mn += ((p1.xy * 2.0 - 1.0) * 0.42 + (p2.yx * 2.0 - 1.0) * 0.18) * pk;
    pcav = mix(1.0, p1.z * mix(1.0, p2.z, 0.5), saturate(pk));
    diffuseColor.rgb *= mix(vec3(1.0), mix(vec3(0.8, 0.7, 0.68), vec3(1.03), pcav), 0.6);
    roughnessFactor = clamp(roughnessFactor + (1.0 - pcav) * 0.5, 0.06, 1.0);
#else
    mn += dd.xy * skin * 0.22 * near;
#endif
  }
#endif
  vec3 mapN = vec3(mn * normalScale, sqrt(max(0.05, 1.0 - dot(mn, mn))));
  normal = normalize(tbn * mapN); }`;

// per-light additions: streaked highlights along the hair, sheen on cloth, a second broader lobe on skin
const PARS = `float cHair = 0.0, cCloth = 0.0, cSkin = 0.0, cEye = 0.0; vec3 cT = vec3(0.0, 1.0, 0.0);
float strand(vec3 T, vec3 H, float e) { float th = dot(T, H); return pow(sqrt(max(1.0 - th * th, 0.0)), e) * smoothstep(-1.0, 0.0, th); }`;
const DIRECT = `{
  vec3 H = normalize(l.direction + V); float lit = saturate(nl);
  if (cHair > 0.01) {
    float s1 = strand(normalize(cT + N * 0.08), H, 110.0), s2 = strand(normalize(cT - N * 0.12), H, 28.0);
    o.directSpecular += l.color * (vec3(s1 * 0.02) + m.diffuseContribution * s2 * 0.3) * saturate(nl + 0.2) * cHair * lxAO;
    o.directDiffuse += l.color * m.diffuseContribution * pow(saturate(dot(V, -l.direction)), 4.0) * 0.5 * cHair;
  }
  if (cCloth > 0.01) { float sh = pow(1.0 - saturate(dot(N, H)), 4.0) * 0.6 + 0.1; o.directSpecular += l.color * (m.diffuseContribution * 1.5 + 0.02) * sh * 0.12 * lit * cCloth; }
}`;

function make(f, u, head) {
  const q = quality(), lite = !!q.lite, p = head ? f.head : f.body, det = lite ? 0 : q.detail > 1 ? 1 : 0;
  const m = new THREE.MeshStandardMaterial({ map: p.map, normalMap: p.nrm, roughness: 1, side: THREE.DoubleSide, alphaTest: head ? 0.4 : 0, alphaToCoverage: head && q.msaa > 0 });
  m.normalScale.set(1, -1);
  const real = head && !lite, sss = glf(sssK(T.skinScatterK));
  const defs = (head ? '#define HEAD\n' : '') + (real ? '#define REAL\n' : '') + `#define DETAIL ${det}\n#define TILE ${head ? `vec2(16.0, ${(16 * p.m.asp).toFixed(2)})` : 'vec2(40.0)'}\n`;
  const mask = { value: p.mask };
  return patch(m, `cast${head ? 'H' : 'B'}${lite ? 1 : 0}${det}`, sh => {
    Object.assign(sh.uniforms, u, { tMask: mask });
    sh.vertexShader = defs + VERT_PARS + (real ? EYE_VPARS : '') + sh.vertexShader.replace('#include <begin_vertex>', VERT);
    if (real) sh.vertexShader = sh.vertexShader.replace('#include <skinning_vertex>', '#include <skinning_vertex>\n' + EYE_VERT);
    sh.fragmentShader = defs + FRAG_PARS + (real ? EYE_PARS + '\n' : '') + sh.fragmentShader
      .replace('#include <map_fragment>', (head ? HEAD : BODY) + TAIL)
      .replace('#include <alphatest_fragment>', head ? `#ifdef ALPHA_TO_COVERAGE
        if (card) { diffuseColor.a = saturate((diffuseColor.a - 0.36) / max(fwidth(diffuseColor.a), 1e-3) + 0.5); if (diffuseColor.a < 0.03) discard; }
        #else
        if (diffuseColor.a < 0.4) discard;
        #endif` : '')
      .replace('#include <roughnessmap_fragment>', 'float roughnessFactor = clamp(rough, 0.06, 1.0);')
      .replace('#include <normal_fragment_begin>', '#include <normal_fragment_begin>' + (head ? '\nif (card) { normal = normalize(vNormal); nonPerturbedNormal = normal; }' : ''))
      .replace('#include <normal_fragment_maps>', NORMAL)
      .replace('#include <emissivemap_fragment>', `#include <emissivemap_fragment>
      { float fr = 1.0 - abs(dot(normalize(vNormal), normalize(vViewPosition)));
        totalEmissiveRadiance += uFlash * (0.4 + fr * fr) + uRim * fr * fr * fr + diffuseColor.rgb * ${lite ? '0.06' : '0.02'} * (0.3 + fr * fr); }`);
    light(sh, {
      lean: lite, sss: true, rim: true,
      // a lamp just overhead must not burn a face out
      cap: 'uCap',
      pars: lite ? '' : PARS + (real ? SKIN_LIGHT + EYE_LIGHT : ''), direct: lite ? '' : DIRECT + (real ? skinDirect(sss) + EYE_DIRECT : ''),
      mat: real ? `material.specularColor *= mix(mix(1.0, 0.7, skin), 0.25, hair); material.specularColorBlended = material.specularColor * (1.0 - skin) * (1.0 - eye);
        material.specularF90 = mix(mix(1.0, 0.45, cloth), 0.3, hair);`
        : `material.specularColor *= mix(mix(1.0, 0.7, skin), 0.25, hair); material.specularColorBlended = material.specularColor;
        material.specularF90 = mix(mix(1.0, 0.45, cloth), 0.3, hair);`,
      pre: `lxSss = (${real ? 'vec3(0.0)' : 'vec3(0.75, 0.36, 0.24) * skin'} + vec3(0.12) * cloth + vec3(0.3, 0.25, 0.2) * hair ${real ? '' : '+ vec3(0.2) * eye'}) * ${glf(sssK(1))};
      lxThin = ${real ? '0.0' : `(skin * 0.1 + thin * 0.8) * ${glf(sssK(1))}`}; lxRim = ${glf(rimK(1))} * (${real ? '0.35 - skin * 0.2' : '0.35'} + cloth * 0.7 + hair * 0.6); lxAO = ao;
      ${real ? `cNg = nonPerturbedNormal; cCurv = saturate(curv * 0.8 + thin * 0.4); cCav = pcav * cav; cThru = thin + skin * 0.04; cSpecK = uSkinK.y;
      cOcc = eOcc; cIris = eIris; cQ = eQ; cNc = normalize(normal + (normal - normalize(vViewPosition) * dot(normal, normalize(vViewPosition))) * 0.5 * eIris);` : ''}
      ${lite ? '' : `cHair = hair; cCloth = cloth; cSkin = skin; cEye = eye;
      if (hair > 0.01) { vec3 upv = (viewMatrix * vec4(0.02, 1.0, 0.0, 0.0)).xyz; cT = normalize(cross(normal, cross(upv, normal)) + normal * (texture2D(uNoise, vMapUv * vec2(9.0, 1.5)).b - 0.5) * 0.3); }`}`,
      maps: `irradiance *= uAmb;
      ${lite ? '' : 'radiance *= uAmb * (1.0 + eye * 0.8);'}
      ${real ? 'radiance *= mix(1.0, 0.75 * cCav, skin) * (1.0 - eye);' : ''}
      if (uKeyC.r + uKeyC.g + uKeyC.b > 0.0) { IncidentLight kl; kl.direction = normalize((viewMatrix * vec4(uKeyD, 0.0)).xyz); kl.color = uKeyC * mix(0.4, 1.0, ao) * smoothstep(0.2, 1.3, vBind.y); kl.visible = true;
        RE_Direct(kl, geometryPosition, geometryNormal, geometryViewDir, geometryClearcoatNormal, material, reflectedLight); }`,
    });
    sh.fragmentShader = sh.fragmentShader.replace('vec3 totalDiffuse =', `{ float fr = 1.0 - saturate(dot(geometryNormal, geometryViewDir)); fr *= fr;
      reflectedLight.indirectDiffuse += reflectedLight.indirectDiffuse * fr * fr * (cloth * 0.6 + skin * ${real ? '0.12' : '0.2'});
      ${real ? `reflectedLight.directDiffuse *= mix(vec3(1.0), pow(vec3(max(ao, 0.02)), vec3(0.7, 1.0, 1.15)), 0.35);
      // light that has wandered under the skin warms what the sky leaves in shade
      reflectedLight.indirectDiffuse *= mix(vec3(1.0), vec3(1.06, 0.98, 0.95), skin * (1.0 - ao));` : 'reflectedLight.directDiffuse *= mix(1.0, ao, 0.45);'}
      reflectedLight.directSpecular *= mix(1.0, ao, 0.6); }
      ${real ? eyeFinal(glf(T.eyeGlintK)) : ''}
      vec3 totalDiffuse =`);
  });
}

export function castMaterials(f, look) {
  const u = castUniforms(f, look), mats = [make(f, u, false), make(f, u, true)];
  return { u, mats };
}
