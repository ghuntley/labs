// Surfaces of the cast. One shader per figure part reads a class per vertex (cloth, skin, leather, metal, eye...)
// and gives each its own response: scattering in skin, fuzz on cloth, wet eyes, sheen along hair.
import * as THREE from '../../vendor/three.js';
import * as SKIN from './skin.js';
import * as FIB from './fibres.js';

// Classes written by tests/the-hangover/people/mesh.py.
export const KIND = { cloth: 0, skin: 1, leather: 2, metal: 3, eye: 4, mouth: 5, hair: 6, satin: 7, gloss: 8, knit: 9, denim: 10, glow: 11, tooth: 12, glass: 13, tear: 14 };

let detailTex = null;
// Tileable detail: r,g = weave normal-ish heights, b = pores, a = broad noise.
function detail() {
  if (detailTex) return detailTex;
  const S = 256, d = new Uint8Array(S * S * 4);
  let seed = 7; const rnd = () => ((seed = (seed * 16807) % 2147483647) / 2147483647);
  const lattice = n => { const g = Float32Array.from({ length: n * n }, rnd); return (x, y) => { const fx = x * n, fy = y * n, i = Math.floor(fx), j = Math.floor(fy); let u = fx - i, v = fy - j; u = u * u * (3 - 2 * u); v = v * v * (3 - 2 * v); const a = g[(j % n) * n + (i % n)], b = g[(j % n) * n + ((i + 1) % n)], c = g[((j + 1) % n) * n + (i % n)], e = g[((j + 1) % n) * n + ((i + 1) % n)]; return a + (b - a) * u + (c - a) * v + (a - b - c + e) * u * v; }; };
  const n4 = lattice(4), n8 = lattice(8), n16 = lattice(16), n32 = lattice(32), n64 = lattice(64), n128 = lattice(128);
  // pores: jittered cells
  const C = 32, pts = Float32Array.from({ length: C * C * 2 }, rnd);
  for (let y = 0; y < S; y++) for (let x = 0; x < S; x++) {
    const u = x / S, v = y / S, o = (y * S + x) * 4;
    // plain weave, 32 threads
    const tx = u * 32, ty = v * 32, ix = Math.floor(tx), iy = Math.floor(ty), over = (ix + iy) & 1;
    const warp = Math.sin((tx - ix) * Math.PI), weft = Math.sin((ty - iy) * Math.PI);
    const weave = (over ? warp * (0.6 + 0.4 * weft) : weft * (0.6 + 0.4 * warp)) * (0.75 + 0.25 * n64(u, v)) + 0.15 * n128(u, v);
    // twill for denim and knit
    const tw = 0.5 + 0.5 * Math.sin((u + v) * Math.PI * 2 * 24 + n32(u, v) * 1.5);
    const cx = Math.floor(u * C), cy = Math.floor(v * C); let best = 9;
    for (let j = -1; j <= 1; j++) for (let i = -1; i <= 1; i++) { const a = (cx + i + C) % C, b = (cy + j + C) % C, k = (b * C + a) * 2; const dd = Math.hypot(cx + i + pts[k] - u * C, cy + j + pts[k + 1] - v * C); if (dd < best) best = dd; }
    const pore = Math.min(1, Math.max(0, (best - 0.08) / 0.4)) * 0.7 + n64(u, v) * 0.3;
    const broad = n4(u, v) * 0.45 + n8(u, v) * 0.3 + n16(u, v) * 0.15 + n32(u, v) * 0.1;
    d[o] = Math.min(255, weave * 230); d[o + 1] = tw * 200 + n64(v, u) * 55; d[o + 2] = pore * 255; d[o + 3] = Math.min(255, Math.max(0, (broad - 0.5) * 1.8 + 0.5) * 255);
  }
  detailTex = new THREE.DataTexture(d, S, S, THREE.RGBAFormat);
  detailTex.wrapS = detailTex.wrapT = THREE.RepeatWrapping; detailTex.magFilter = THREE.LinearFilter; detailTex.minFilter = THREE.LinearMipmapLinearFilter;
  detailTex.generateMipmaps = true; detailTex.anisotropy = 4; detailTex.needsUpdate = true;
  return detailTex;
}

// Uniforms shared by every part of one figure.
export function figureUniforms() {
  return {
    ppMark: { value: new THREE.Vector4() },   // sweat, dirt, sunburn, bruise
    ppMark2: { value: new THREE.Vector4() },  // flash, tooth, blink-ish eye shade, unused
    ppSway: { value: new THREE.Vector4() },   // offset for loose cloth and hair, w time
    ppTint1: { value: new THREE.Color(1, 1, 1) }, ppTint2: { value: new THREE.Color(1, 1, 1) }, ppSkin: { value: new THREE.Color(1, 1, 1) },
    ppHair: { value: new THREE.Color(0.1, 0.06, 0.04) }, ppBeard: { value: new THREE.Color(0.1, 0.06, 0.04) },
    ppEye: { value: new THREE.Vector4(0, 1.65, 0.12, 0.015) }, // eye height, depth, radius
    ppGap: { value: new THREE.Vector4(0, 0, 0, 0) }, ppGapH: { value: 0 },
    ppHat: { value: new THREE.Vector4(0, 9, 0, 0) },           // hair above this plane is tucked under a hat
    ppCut: { value: new THREE.Vector4(0.42, 0, 0, 0) },        // x: where opaque hair is cut, y: 1 for groomed locks
    ppLid: { value: new THREE.Vector4(0.3, -0.35, -0.7, 0.85) }, // opening of the eye in eyeball radii: top, bottom, inner, outer
    ppGaze: { value: new THREE.Vector4() },                    // eye yaw and pitch, lid closure, lid lift
    ppFold: { value: new THREE.Vector4() }, ppFold2: { value: new THREE.Vector4() }, // wrinkles on the left and right; w mouth opening
    ppAim: { value: 0 }, ppIrisR: { value: 0.4 },
    ppWear: { value: new THREE.Vector4() },                    // what a variant adds: tired, flushed
  };
}

const VPARS = `
attribute vec4 ppM;
varying vec4 vPpM; varying vec3 vPpRest; varying vec3 vPpN; flat varying float vPpK;
uniform vec4 ppMark2, ppSway, ppHat;
#ifdef PP_HAIR
attribute vec3 ppT; varying vec3 vPpT;
#endif
`;
const VMAIN = `
vPpM = ppM; vPpK = floor(ppM.x * 255.0 + 0.5); vPpRest = position; vPpN = normal;
`;
const VMOVE = `
#ifdef PP_HAIR
if (ppHat.w > 0.0 && mod(vPpK, 16.0) == 6.0 && vPpK > 15.5 && vPpK < 31.5) {
  float hh = transformed.y - ppHat.y - (transformed.z - ppHat.z) * ppHat.x;
  if (hh > 0.0) transformed.y -= hh * ppHat.w;
}
#endif
`;
const VSWAY = `
#ifdef PP_HAIR
vPpT = mat3(modelViewMatrix) * mat3(skinMatrix) * ppT;
#endif
{
  float kk = mod(vPpK, 16.0);
  #ifdef PP_HAIR
  float sw = ppM.z;
  #else
  float sw = (kk == 1.0 || kk == 4.0) ? 0.0 : ppM.z;
  #endif
  if (sw > 0.0) transformed += ppSway.xyz * sw + vec3(sin(ppSway.w * 3.1 + position.x * 30.0 + position.y * 20.0), 0.0, cos(ppSway.w * 2.3 + position.z * 25.0)) * sw * 0.0025;
}
`;

const FPARS = `
varying vec4 vPpM; varying vec3 vPpRest; varying vec3 vPpN; flat varying float vPpK;
uniform vec4 ppMark, ppMark2, ppEye, ppGap, ppCut; uniform float ppGapH; uniform vec3 ppTint1, ppTint2, ppSkin, ppHair, ppBeard; uniform sampler2D ppDetail;
float ppAO = 1.0; float ppSSS = 0.0; float ppFuzz = 0.0; float ppSheen = 0.0; float ppWet = 0.0; float ppDirect = 1.0; float ppSpecK = 1.0; float ppTrans = 0.0;
#ifdef PP_HAIR
varying vec3 vPpT;
#endif
vec3 ppTan = vec3(0.0, 1.0, 0.0); vec3 ppSoftN = vec3(0.0, 0.0, 1.0);
vec3 ppBump(vec3 p, vec3 n, float h) {
  vec3 dx = dFdx(p), dy = dFdy(p); float hx = dFdx(h), hy = dFdy(h);
  vec3 r1 = cross(dy, n), r2 = cross(n, dx); float det = dot(dx, r1);
  vec3 g = sign(det) * (hx * r1 + hy * r2);
  return normalize(abs(det) * n - g);
}
`;

const DIRECT = `
void ppDirectLight(const in IncidentLight L, const in vec3 P, const in vec3 N, const in vec3 V, const in vec3 CN, const in PhysicalMaterial M, inout ReflectedLight out_) {
  float nl = dot(N, L.direction); float d = saturate(nl);
  vec3 irr = L.color * ppDirect;
#if defined(PP_FACE) || defined(PP_STRAND)
${SKIN.DIRECT}
#else
  #ifdef PP_HAIR
    // light wraps through a head of hair; two highlights run along the strands
    float w = saturate((nl + 0.45) / 1.45);
    out_.directDiffuse += irr * w * w * 1.1 * M.diffuseContribution * RECIPROCAL_PI;
    vec3 H = normalize(L.direction + V);
    vec3 T1 = normalize(ppTan + N * (0.08 + ppSheen * 0.4)), T2 = normalize(ppTan - N * (0.15 - ppSheen * 0.4));
    float a1 = dot(T1, H), a2 = dot(T2, H);
    float s1 = pow(sqrt(max(0.0, 1.0 - a1 * a1)), 60.0), s2 = pow(sqrt(max(0.0, 1.0 - a2 * a2)), 16.0);
    float vis = smoothstep(-0.1, 0.5, nl) * ppAO * ppAO;
    out_.directSpecular += irr * vis * (s1 * 0.018 * vec3(1.0, 0.95, 0.9) + s2 * 0.12 * (M.diffuseContribution + 0.01)) * ppSpecK;
    out_.directDiffuse += irr * pow(saturate(dot(V, -L.direction)), 4.0) * M.diffuseContribution * 0.25 * ppAO;
  #else
    if (ppSSS > 0.0) {
      // pre-integrated style scattering: red light travels furthest past the terminator
      float ns = dot(normalize(mix(N, ppSoftN, 0.6)), L.direction);
      vec3 wr = vec3(0.5, 0.2, 0.12) * ppSSS;
      vec3 sc = saturate((vec3(mix(nl, ns, 0.8), mix(nl, ns, 0.4), nl) + wr) / (1.0 + wr));
      sc = sc * sc * (3.0 - 2.0 * sc) * 0.5 + sc * 0.5;
      sc *= 1.0 / (1.0 + wr * 0.35);
      out_.directDiffuse += irr * sc * M.diffuseContribution * RECIPROCAL_PI;
      if (ppTrans > 0.0) out_.directDiffuse += irr * pow(saturate(dot(V, -normalize(L.direction + N * 0.4))), 4.0) * ppTrans * vec3(1.0, 0.3, 0.15) * M.diffuseContribution * RECIPROCAL_PI;
      out_.directSpecular += irr * d * BRDF_GGX(L.direction, V, N, M);
      #if PP_Q >= 2
      PhysicalMaterial M2 = M; M2.roughness = M.roughness * 0.62;
      out_.directSpecular += irr * d * BRDF_GGX(L.direction, V, N, M2) * 0.18;
      #endif
    } else {
      float wrap = ppFuzz * 0.25;
      out_.directDiffuse += irr * saturate((nl + wrap) / (1.0 + wrap)) * M.diffuseContribution * RECIPROCAL_PI;
      out_.directSpecular += irr * d * BRDF_GGX(L.direction, V, N, M);
      if (ppFuzz > 0.0) {
        // cloth fibres catch light at grazing angles
        vec3 H = normalize(L.direction + V); float nh = saturate(dot(N, H));
        float s = pow(1.0 - nh * nh, 2.5) * 1.6 + pow(1.0 - saturate(dot(N, V)), 3.0) * 0.6;
        out_.directDiffuse += irr * saturate(nl + 0.2) * s * ppFuzz * (M.diffuseContribution * 0.9 + 0.025) * RECIPROCAL_PI;
      }
    }
  #endif
#endif
}
#undef RE_Direct
#define RE_Direct ppDirectLight
`;

const SURFACE = `
float ppKind = mod(vPpK, 16.0); float ppSlot = floor(vPpK / 16.0);
ppAO = vPpM.y;
float ppRough = 0.8; float ppMetal = 0.0; vec2 ppMapN = vec2(0.0); float ppH = 0.0;
vec3 ppV = normalize(vViewPosition);
#ifdef USE_NORMALMAP
{ vec3 t = texture2D(normalMap, vNormalMapUv).xyz; ppMapN = (t.xy * 2.0 - 1.0) * normalScale; ppRough = t.z; }
#endif
vec2 ppUV = vMapUv;
float ppDist = length(vViewPosition);
`;

const BODY = `
if (ppSlot > 0.5) diffuseColor.rgb *= (ppSlot < 1.5 ? ppTint1 : ppTint2) * 4.65;
float ppNear = 1.0 - smoothstep(1.2, 4.0, ppDist);
float ppBroad = 0.5;
#if PP_Q >= 1
ppBroad = texture2D(ppDetail, (vPpRest.xy + vPpRest.z * vec2(0.7, 0.4)) * 1.7).a;
#endif
if (ppKind == 1.0) {
  diffuseColor.rgb *= ppSkin;
  ppSSS = 1.0; ppSpecK = 0.75; ppTrans = 0.25 * vPpM.z;
  #if PP_Q >= 2
  vec4 dt = texture2D(ppDetail, ppUV * 28.0);
  ppH = dt.b * 0.00004 * ppNear; ppRough += (dt.b - 0.7) * 0.1 * ppNear;
  #endif
  // sunburn
  diffuseColor.rgb *= mix(vec3(1.0), vec3(1.1, 0.55, 0.48), ppMark.z * vPpM.z * (0.75 + 0.5 * ppBroad));
  // bruise
  float br = ppMark.w * vPpM.w;
  diffuseColor.rgb = mix(diffuseColor.rgb, diffuseColor.rgb * mix(vec3(0.75, 0.7, 0.45), vec3(0.4, 0.25, 0.5), smoothstep(0.2, 0.7, vPpM.w)), saturate(br * 1.8));
  if (ppMark.x > 0.0) {
    #if PP_Q >= 1
    float bead = smoothstep(0.25, 0.1, texture2D(ppDetail, ppUV * 5.0).b);
    #else
    float bead = 0.0;
    #endif
    ppRough = mix(ppRough, 0.24, ppMark.x * (0.55 + 0.45 * ppBroad)); ppRough = mix(ppRough, 0.08, bead * ppMark.x);
    ppH += bead * 0.0004 * ppMark.x; ppSpecK = mix(ppSpecK, 1.3, ppMark.x);
    diffuseColor.rgb *= 1.0 - 0.08 * ppMark.x;
  }
} else if (ppKind == 4.0) {
  // eyes sit in the shade of the lids
  float up = (vPpRest.y - ppEye.y) / ppEye.w;
  ppAO = mix(0.9, 0.45, smoothstep(0.0, 0.4, up));
  ppDirect = mix(0.6, 1.0, ppAO); ppRough = 0.1; ppSpecK = 0.8; ppWet = 1.0;
  diffuseColor.rgb *= mix(vec3(1.0), vec3(1.0, 0.75, 0.72), saturate(ppMark.z + ppMark2.z) * 0.6);
} else if (ppKind == 5.0 || ppKind == 12.0) {
  if (ppMark2.y > 0.5 && ppGap.w > 0.0) {
    vec3 gq = vPpRest - ppGap.xyz;
    float gm = (1.0 - smoothstep(ppGap.w * 0.8, ppGap.w * 1.1, abs(gq.x))) * (1.0 - smoothstep(ppGapH * 0.8, ppGapH * 1.1, abs(gq.y))) * step(0.0, gq.z);
    diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.03, 0.008, 0.008), gm * vPpM.z);
  }
  // teeth sit in the shade of the lips
  float enamel = smoothstep(0.45, 0.75, diffuseColor.g / max(diffuseColor.r, 0.001));
  diffuseColor.rgb *= mix(vec3(0.85), vec3(0.66, 0.62, 0.56), enamel);
  ppDirect = 0.3 + ppAO * 0.7; ppSpecK = 0.45 * ppAO; totalEmissiveRadiance += diffuseColor.rgb * 0.07 * ppAO;
} else if (ppKind == 3.0) { ppMetal = 1.0; ppRough = max(ppRough, 0.22); }
else if (ppKind == 2.0) {
  ppSpecK = 0.9;
  #if PP_Q >= 2
  ppH = texture2D(ppDetail, ppUV * 14.0).b * 0.00018 * ppNear;
  #endif
  ppRough += (ppBroad - 0.5) * 0.2;
} else if (ppKind == 6.0) { ppRough = 0.7; ppSpecK = 0.4; ppFuzz = 0.5; }
else if (ppKind == 7.0) { ppFuzz = 0.9; ppSpecK = 1.0; ppRough = min(ppRough, 0.42); }
else if (ppKind == 8.0) { ppSpecK = 1.0; }
else if (ppKind == 11.0) { totalEmissiveRadiance += diffuseColor.rgb * 2.0; }
else if (ppKind == 13.0) { ppRough = 0.08; }
else {
  bool knit = ppKind == 9.0, denim = ppKind == 10.0;
  ppFuzz = knit ? 0.8 : denim ? 0.3 : 0.5; ppSpecK = 0.45;
  #if PP_Q >= 2
  vec4 dt = texture2D(ppDetail, ppUV * (knit ? 9.0 : denim ? 14.0 : 18.0));
  float wv = (knit || denim) ? dt.g : dt.r;
  ppH = wv * (knit ? 0.0005 : 0.00022) * ppNear;
  diffuseColor.rgb *= 1.0 + (wv - 0.5) * 0.16 * ppNear;
  #endif
  ppRough = clamp(ppRough + (ppBroad - 0.5) * 0.1, 0.5, 1.0);
  if (ppMark.x > 0.0) { float s = smoothstep(0.35, 0.7, ppBroad) * ppMark.x; diffuseColor.rgb *= 1.0 - 0.3 * s; ppRough -= 0.15 * s; }
}
if (ppMark.y > 0.0 && ppKind != 4.0 && ppKind != 5.0 && ppKind != 12.0) {
  float low = 1.0 - smoothstep(0.0, 1.4, vPpRest.y);
  float g = smoothstep(0.2, 1.0, ppBroad * 0.8 + low * 0.45 + (1.0 - ppAO) * 0.5 + ppMark.y * 0.25);
  #if PP_Q >= 1
  g *= 0.55 + 0.7 * texture2D(ppDetail, ppUV * 7.0).a;
  #endif
  g = saturate(g) * min(1.0, ppMark.y * 1.2) * (ppKind == 1.0 ? 0.4 : 0.6);
  diffuseColor.rgb = mix(diffuseColor.rgb, diffuseColor.rgb * vec3(0.62, 0.52, 0.42) + vec3(0.05, 0.035, 0.02), g);
  ppRough = mix(ppRough, 0.95, g); ppMetal *= 1.0 - g;
}
roughnessFactor = clamp(ppRough, 0.05, 1.0); metalnessFactor = ppMetal;
`;

const HAIR = `
{
  vec4 tx = sampledDiffuseColor; tx = vec4(vec3(tx.r * tx.r), tx.g);
  float g = tx.r / 0.336;
  bool beard = ppSlot > 1.5 && ppSlot < 2.5;
  vec3 tint = beard ? ppBeard : ppSlot > 0.5 ? ppHair : vec3(0.012, 0.01, 0.009);
  diffuseColor.rgb = ppSlot > 0.5 ? tint * g : tint;
  ppSheen = tx.r - 0.33;
  ppSpecK = beard ? 0.4 : ppSlot > 2.5 ? 0.2 : ppSlot > 0.5 ? 1.0 : 0.0;
  // inner locks sit in the shade of the outer ones even in direct light
  if (ppCut.y > 0.5) { ppDirect = mix(1.0, ppAO, 0.5); ppAO = mix(1.0, ppAO, 0.7); }
  // keep coverage in the distance, where mips thin the strands
  vec2 ts = vec2(textureSize(map, 0)); vec2 dx = dFdx(vMapUv * ts), dy = dFdy(vMapUv * ts);
  float lod = max(0.0, 0.5 * log2(max(dot(dx, dx), dot(dy, dy))));
  float a = min(tx.a * (1.0 + min(lod, 4.0) * 0.22), 1.0) * (1.0 - vPpM.w);
  if (ppCut.y > 0.5 && ppSlot < 2.5) {
    // ribbons seen edge-on thin away instead of drawing lines
    vec3 fn = normalize(cross(dFdx(vViewPosition), dFdy(vViewPosition)));
    a *= mix(0.35, 1.0, smoothstep(0.03, 0.25, abs(dot(fn, ppV))));
  }
  #if defined(PP_SOFT)
  diffuseColor.a = saturate(a * 1.25); if (a < 0.03) discard;
  #elif defined(PP_A2C)
  diffuseColor.a = saturate((a - ppCut.x) / max(fwidth(a), 0.12) + 0.5); if (diffuseColor.a < 0.02) discard;
  #else
  if (a < ppCut.x) discard; diffuseColor.a = 1.0;
  #endif
  if (ppMark.x > 0.0) { diffuseColor.rgb *= 1.0 - 0.25 * ppMark.x; ppSpecK *= 1.0 + ppMark.x; }
  if (ppMark.y > 0.0) diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.2, 0.16, 0.11), ppMark.y * 0.3);
}
`;

const HAIRN = `
normal = normalize(vNormal); nonPerturbedNormal = normal;
{
  // strand direction follows v on the card
  vec3 t = vPpT - normal * dot(vPpT, normal);
  float l = dot(t, t); ppTan = l > 1e-6 ? t * inversesqrt(l) : normalize(cross(normal, vec3(1.0, 0.0, 0.01)));
}
`;

const BODYN = `
ppSoftN = normal;
#ifdef USE_NORMALMAP
{ vec3 mn = vec3(ppMapN, sqrt(max(0.0, 1.0 - dot(ppMapN, ppMapN)))); normal = normalize(tbn * mn); }
#endif
#if PP_Q >= 2
{ vec3 bn = ppBump(-vViewPosition, normal, ppH); if (ppH != 0.0) normal = bn; }
#endif
`;

const PHYS = `
material.specularColor = mix(material.specularColor * ppSpecK, material.specularColor, metalnessFactor);
material.specularF90 *= mix(min(1.0, ppSpecK * 1.2), 1.0, metalnessFactor);
#ifdef PP_HAIR
material.roughness = 0.6; material.specularColor *= 0.25; material.specularF90 = 0.2;
#endif
`;

const OCCL = `
{
  // occlusion, warmer in skin where light bounces inside
  vec3 ao = ppSSS > 0.0 ? pow(vec3(ppAO), vec3(0.75, 1.05, 1.15)) : vec3(ppAO);
  reflectedLight.indirectDiffuse *= ao;
  float nv = saturate(dot(geometryNormal, geometryViewDir));
  reflectedLight.indirectSpecular *= saturate(pow(nv + ppAO, exp2(-16.0 * material.roughness - 1.0)) - 1.0 + ppAO) * (ppKind == 5.0 || ppKind == 12.0 ? ppAO : 1.0);
  if (ppFuzz > 0.0) reflectedLight.indirectDiffuse *= 1.0 + ppFuzz * 0.5 * pow(1.0 - nv, 3.0);
  if (ppWet > 0.0) {
    // a steady catchlight keeps eyes alive in flat light
    vec3 r = reflect(-geometryViewDir, geometryNormal);
    float c = smoothstep(0.965, 0.985, dot(r, normalize(vec3(0.35, 0.45, 0.82))));
    reflectedLight.indirectSpecular += (reflectedLight.indirectDiffuse + reflectedLight.directDiffuse + 0.04) * c * 2.5 * ppAO;
  }
  if (ppMark2.x > 0.0) totalEmissiveRadiance += vec3(1.0, 0.55, 0.4) * ppMark2.x * (0.15 + 0.85 * pow(1.0 - nv, 2.0));
}
`;

const inc = n => `#include <${n}>`;

const shared = { ppWrinkle: { value: null }, ppPores: { value: null } };

function patchFibres(sh, o, U) {
  Object.assign(sh.uniforms, U);
  const defs = `#define PP_Q ${o.q}\n#define PP_STRAND\n#define PP_FIBRE\n${o.soft ? '#define PP_SOFT\n' : ''}${o.a2c ? '#define PP_A2C\n' : ''}${o.taa ? '#define PP_TAA\n' : ''}${o.follow ? '#define PP_FOLLOW\n' : ''}`;
  sh.vertexShader = defs + sh.vertexShader.replace(inc('common'), inc('common') + FIB.VPARS).replace(inc('begin_vertex'), inc('begin_vertex') + FIB.VMOVE).replace(inc('project_vertex'), inc('project_vertex') + FIB.VPROJ);
  let f = defs + sh.fragmentShader.replace(inc('common'), inc('common') + FIB.FPARS).replace(inc('lights_physical_pars_fragment'), inc('lights_physical_pars_fragment') + DIRECT)
    .replace(inc('alphatest_fragment'), '').replace(inc('color_fragment'), FIB.SURFACE).replace(inc('normal_fragment_maps'), FIB.NORMAL)
    .replace(inc('lights_physical_fragment'), (o.taa ? 'if (!hgCover(ppCover, 0.5)) discard;\n' : '') + inc('lights_physical_fragment') + '\nmaterial.roughness = 0.6; material.specularColor *= 0.25; material.specularF90 = 0.2;\n')
    .replace(inc('aomap_fragment'), FIB.OCCL);
  if (o.hg) f = f.replace(inc('lights_fragment_begin'), 'vec4 ppObj = vec4(hgObj.x * 0.22, hgObj.yzw);\n#define hgObj ppObj\n' + inc('lights_fragment_begin'));
  sh.fragmentShader = f;
}

function patch(sh, o, U) {
  if (o.fibre) return patchFibres(sh, o, U);
  Object.assign(sh.uniforms, U, { ppDetail: { value: detail() } });
  if (o.face) Object.assign(sh.uniforms, shared, { ppCav: { value: o.cav || detail() } });
  const defs = `#define PP_Q ${o.q}\n${o.hair ? '#define PP_HAIR\n' : ''}${o.soft ? '#define PP_SOFT\n' : ''}${o.a2c ? '#define PP_A2C\n' : ''}${o.face ? '#define PP_FACE\n' : ''}${o.strand ? '#define PP_STRAND\n' : ''}${o.taa ? '#define PP_TAA\n' : ''}${o.softsh ? `#define PP_SOFTSH\n#define PP_TAPS ${o.softsh}\n` : ''}`;
  const real = o.face || o.strand;
  sh.vertexShader = defs + sh.vertexShader
    .replace(inc('common'), inc('common') + VPARS + (real ? 'uniform vec4 ppEye;\n' + SKIN.VPARS : ''))
    .replace(inc('begin_vertex'), inc('begin_vertex') + VMAIN + VMOVE + (real ? SKIN.VMOVE : ''))
    .replace(inc('skinning_vertex'), inc('skinning_vertex') + VSWAY + (real ? SKIN.VSKIN : ''))
    .replace(inc('shadowmap_vertex'), inc('shadowmap_vertex') + (o.face ? SKIN.VSHADOW : ''));
  let f = defs + sh.fragmentShader.replace(inc('common'), inc('common') + FPARS + (real ? SKIN.FPARS : '')).replace(inc('lights_physical_pars_fragment'), inc('lights_physical_pars_fragment') + DIRECT).replace(inc('shadowmap_pars_fragment'), inc('shadowmap_pars_fragment') + (o.softsh ? SKIN.SHADOW : ''));
  if (o.hair) {
    f = f.replace(inc('alphatest_fragment'), '').replace(inc('metalnessmap_fragment'), inc('metalnessmap_fragment') + SURFACE + (o.strand ? SKIN.HAIR : HAIR))
      .replace(inc('normal_fragment_maps'), HAIRN);
    // coverage that changes every frame, for temporal antialiasing to resolve
    if (o.taa) f = f.replace(inc('lights_physical_fragment'), 'if (!hgCover(ppCover, ppCut.x)) discard;\n' + inc('lights_physical_fragment'));
  } else if (o.face) {
    f = f.replace(inc('metalnessmap_fragment'), inc('metalnessmap_fragment') + SURFACE + SKIN.SURFACE).replace(inc('normal_fragment_maps'), SKIN.NORMAL);
  } else {
    f = f.replace(inc('metalnessmap_fragment'), inc('metalnessmap_fragment') + SURFACE + BODY).replace(inc('normal_fragment_maps'), BODYN);
  }
  f = f.replace(inc('lights_physical_fragment'), inc('lights_physical_fragment') + PHYS).replace(inc('aomap_fragment'), o.face ? OCCL.replace('if (ppWet > 0.0) {', 'if (false) {') + SKIN.AFTER : OCCL);
  if (o.hg) {
    // hand our occlusion and rim weight to the shared lighting
    f = f.replace(inc('lights_fragment_begin'), `vec4 ppObj = vec4(hgObj.x * ${o.hair ? '0.22' : '(ppKind == 4.0 || ppKind == 5.0 || ppKind == 12.0 || ppKind == 14.0 ? 0.1 : ppKind == 6.0 ? 0.3 : ppKind == 1.0 ? 0.6 : 0.8)'}, hgObj.yzw);\n#define hgObj ppObj\n` + inc('lights_fragment_begin'));
    f = f.replace(inc('lights_fragment_maps'), 'hgAO = min(hgAO, ppAO * 0.999);\n' + inc('lights_fragment_maps'));
    // the shared lighting has applied occlusion already
    f = f.replace('reflectedLight.indirectDiffuse *= ao;', 'reflectedLight.indirectDiffuse *= ao / max(ppAO, 0.01);')
      .replace(/reflectedLight\.indirectSpecular \*= saturate\(pow[^;]*;/, 'if (ppKind == 5.0 || ppKind == 12.0) reflectedLight.indirectSpecular *= ppAO;');
    // layered locks read as deep crevices to screen-space occlusion; give some of that light back
    if (o.hair && o.ssao) f = f.replace('reflectedLight.indirectDiffuse *= ao / max(ppAO, 0.01);', 'reflectedLight.indirectDiffuse *= ao / max(ppAO, 0.01); if (ppCut.y > 0.5) reflectedLight.indirectDiffuse *= ppSlot > 1.5 && ppSlot < 2.5 ? 1.3 : 1.4;');
  }
  sh.fragmentShader = f;
}

// Shadow pass for hair cards, whose coverage is packed in green.
export function hairDepth(map) {
  const m = new THREE.MeshDepthMaterial({ depthPacking: THREE.RGBADepthPacking, map, alphaTest: 0.4, side: THREE.DoubleSide });
  m.onBeforeCompile = sh => { sh.fragmentShader = sh.fragmentShader.replace(inc('map_fragment'), 'diffuseColor.a = texture2D(map, vMapUv).g;'); };
  m.customProgramCacheKey = () => 'ppHairDepth';
  return m;
}

export function makeShading(R) {
  const hg = typeof R.rim === 'function';
  const level = () => R.q?.detail ?? 2;
  function make(o, U, params) {
    const q = Math.min(level(), 3);
    const m = new THREE.MeshStandardMaterial({ roughness: 0.8, metalness: 0, ...params });
    const opt = { q, hg, ssao: !!R.q?.ao, ...o };
    m.onBeforeCompile = sh => patch(sh, opt, U);
    const key = `pp${q}${o.fibre ? 'F' : ''}${o.follow ? 'm' : ''}${o.hair ? 'h' : 'b'}${o.soft ? 's' : ''}${o.a2c ? 'a' : ''}${o.face ? 'f' : ''}${o.strand ? 't' : ''}${o.taa ? 'd' : ''}${o.softsh || ''}`;
    m.customProgramCacheKey = () => key;
    m.name = o.hair ? 'people_hair' : 'people_body';
    R.treat?.(m, { kind: 'character' });
    return m;
  }
  return {
    body(map, nrm, U) {
      const q = level();
      const m = make({}, U, { map, normalMap: q >= 1 ? nrm : null });
      m.normalScale.set(1, -1);
      return m;
    },
    common(w, p) { shared.ppWrinkle.value = w; shared.ppPores.value = p; },
    face(map, nrm, cav, U) {
      const m = make({ face: true, cav, softsh: hg && R.q?.pcf && level() >= 2 ? (level() >= 3 ? 16 : 8) : 0 }, U, { map, normalMap: level() >= 1 ? nrm : null });
      m.normalScale.set(1, -1); m.name = 'people_face';
      return m;
    },
    hair(map, U, strand = false) {
      const taa = strand && !!R.q?.taa, a2c = !taa && (R.q?.msaa || 0) > 0;
      const m = make({ hair: true, a2c, strand, taa }, U, { map, side: THREE.DoubleSide, alphaTest: 0.42 });
      if (a2c) m.alphaToCoverage = true;
      return m;
    },
    // Real strands. `soft` draws them blended over a thinner solid core.
    fibres(U, follow, soft = false) {
      const taa = !soft && !!R.q?.taa, a2c = !soft && !taa && (R.q?.msaa || 0) > 0;
      const m = make({ hair: true, fibre: true, follow, a2c, taa, soft }, U, soft ? { side: THREE.DoubleSide, transparent: true, depthWrite: false, forceSinglePass: true } : { side: THREE.DoubleSide });
      if (a2c) m.alphaToCoverage = true;
      return m;
    },
    // A second, blended pass softens the cut edges of hair close up.
    hairSoft(map, U, strand = false) {
      const m = make({ hair: true, soft: true, strand }, U, { map, side: THREE.DoubleSide, transparent: true, depthWrite: false, forceSinglePass: true });
      return m;
    },
  };
}
