// Skinning and shading for crowds. Every member owns one row of a float texture:
// 28 bones as 3x4 matrices, then dyes and face data.
import * as THREE from '../../vendor/three.module.min.js';
import { NB } from './rig.js';

export const ROW = 96, DYE = NB * 3, FACE = DYE + 6;
// DYE+0..5 rgb of each slot (slot 0 unused). w: 0 mouth open, 1 blink, 2 unused, 3 ground y, 4 unused, 5 shade from neighbours
// FACE+0: mouth y, mouth z, half width, eye y.  FACE+1: eye x, eye z, eye r.

// Source vertices live in a texture, three texels each:
// (x, y, z, joints and kind) (nx, ny, nz, weights and occlusion) (u, v, slots, roughness and glow)
export const GEO_W = 512;
const SKIN = /* glsl */`
attribute vec2 crI;
uniform highp sampler2D crRows; uniform highp sampler2D crGeo;
vec4 crF(int i, int r) { return texelFetch(crRows, ivec2(i, r), 0); }
vec3 crRest, crPos, crNrm; int crRow, crJ, crW; ivec2 crAt;
void crSkin(bool withN) {
  int vi = int(crI.x + 0.5); crRow = int(crI.y + 0.5);
  crAt = ivec2((vi % ${GEO_W}) * 3, vi / ${GEO_W});
  vec4 g0 = texelFetch(crGeo, crAt, 0), g1 = texelFetch(crGeo, crAt + ivec2(1, 0), 0);
  crRest = g0.xyz; crJ = int(g0.w); crW = int(g1.w);
  vec4 p = vec4(crRest, 1.0);
  float w0 = float(crW & 255) / 255.0, w1 = float((crW >> 8) & 255) / 255.0, w2 = max(0.0, 1.0 - w0 - w1);
  int j = (crJ & 31) * 3;
  vec4 a = crF(j, crRow) * w0, b = crF(j + 1, crRow) * w0, c = crF(j + 2, crRow) * w0;
  if (w1 > 0.0) {
    j = ((crJ >> 5) & 31) * 3; a += crF(j, crRow) * w1; b += crF(j + 1, crRow) * w1; c += crF(j + 2, crRow) * w1;
    if (w2 > 0.01) { j = ((crJ >> 10) & 31) * 3; a += crF(j, crRow) * w2; b += crF(j + 1, crRow) * w2; c += crF(j + 2, crRow) * w2; }
  }
  crPos = vec3(dot(a, p), dot(b, p), dot(c, p));
  if (withN) crNrm = normalize(vec3(dot(a.xyz, g1.xyz), dot(b.xyz, g1.xyz), dot(c.xyz, g1.xyz)) + 1e-6);
}
`;

const VPARS = SKIN + /* glsl */`
varying vec3 crD0; varying vec3 crD1; varying vec3 crD2;
varying vec4 crV;   // occlusion, roughness, metal, glow
varying vec4 crM;   // position about the mouth in half widths, openness
varying vec4 crE;   // position about the eyes in radii, eye offset, blink
flat varying vec3 crK; // kind, material in the mask, shade from neighbours
`;
const VMAIN = /* glsl */`
crSkin(true);
{
  vec4 g2 = texelFetch(crGeo, crAt + ivec2(2, 0), 0);
  vMapUv = g2.xy;
  int S = int(g2.z), Q = int(g2.w), kind = crJ >> 15, s2 = (S >> 6) & 7;
  float rg = float(Q & 255);
  vec4 s0 = crF(${DYE}, crRow);
  crD0 = crF(${DYE} + (S & 7), crRow).rgb; crD1 = crF(${DYE} + ((S >> 3) & 7), crRow).rgb; crD2 = crF(${DYE} + s2, crRow).rgb;
  float met = rg < 32.0 ? 1.0 : 0.0;
  float gy = crF(${DYE + 3}, crRow).w;
  // legs sit in the shade of the body and of neighbours
  float low = mix(0.6, 1.0, smoothstep(0.0, 1.0, crPos.y - gy));
  crV = vec4(float((crW >> 16) & 255) / 255.0 * low, clamp((rg - 64.0) / 176.0, 0.0, 1.0), met, float((Q >> 8) & 1));
  crK = vec3(float(kind), s2 == 0 ? 1.0 : 0.0, crF(${DYE + 5}, crRow).w);
  crM = vec4(9.0, 9.0, -9.0, 0.0); crE = vec4(0.0, 9.0, 9.0, 0.0);
  if (kind == 6) {
    vec4 f = crF(${FACE}, crRow), e = crF(${FACE + 1}, crRow);
    crM = vec4(vec3(crRest.x, crRest.y - f.x, crRest.z - f.y) / f.z, s0.w);
    crE = vec4(crRest.x / e.z, (crRest.y - f.w) / e.z, e.x / e.z, crF(${DYE + 1}, crRow).w);
  }
}
`;
const FPARS = /* glsl */`
uniform sampler2D crMask;
varying vec3 crD0; varying vec3 crD1; varying vec3 crD2; varying vec4 crV; varying vec4 crM; varying vec4 crE; flat varying vec3 crK;
`;
const FCOL = /* glsl */`
vec3 crAlb = diffuseColor.rgb;
vec3 crMk = texture2D(crMask, vMapUv).rgb;
float crRgh = crV.y, crMet = crV.z, crGlow = crV.w, crAo = crV.x;
if (crK.y > 0.5) {
  float m = crMk.b; crMk.b = 0.0;
  crMet = 1.0 - smoothstep(0.33, 0.43, m);
  crRgh = mix(0.1 + clamp((m - 0.46) / 0.54, 0.0, 1.0) * 0.9, clamp((m - 0.04) / 0.3, 0.0, 1.0), crMet);
  crGlow *= 1.0 - smoothstep(0.02, 0.06, abs(m - 0.40));
}
crMk /= max(1.0, crMk.r + crMk.g + crMk.b);
crAlb = crAlb * (1.0 - crMk.r - crMk.g - crMk.b) + crAlb * 2.0 * (crD0 * crMk.r + crD1 * crMk.g + crD2 * crMk.b);
float crKind = crK.x;
bool crSkinK = crKind < 0.5 || crKind > 5.5, crHairK = crKind > 0.5 && crKind < 1.5;
float crIn = 0.0, crPx = length(fwidth(crM.xy));
if (crKind > 5.5 && crM.z > -1.6) {
  if (crM.w > 0.03) {
    // an open mouth painted over the lips
    float o = crM.w, hw = mix(0.62, 0.78, o), hh = 0.06 + 0.5 * o;
    vec2 q = vec2(crM.x / hw, (crM.y + hh * 0.55) / hh);
    q.y -= 0.25 * q.x * q.x;
    float d = length(q), aa = clamp(crPx / hh * 0.7, 0.06, 0.6);
    crIn = (1.0 - smoothstep(1.0 - aa, 1.0 + aa, d)) * smoothstep(0.03, 0.15, o);
    vec3 inner = mix(vec3(0.20, 0.045, 0.04), vec3(0.07, 0.012, 0.012), smoothstep(-0.9, 0.2, q.y));
    inner = mix(inner, vec3(0.62, 0.56, 0.5), smoothstep(0.35, 0.6, q.y) * (1.0 - smoothstep(0.6, 0.85, abs(q.x))) * smoothstep(0.2, 0.5, o));
    crAlb = mix(crAlb, inner, crIn);
  }
  if (crE.w > 0.02) {
    vec2 q = vec2((abs(crE.x) - crE.z) / 1.15, crE.y / 0.75);
    float d = length(q);
    float lid = (1.0 - smoothstep(0.85, 1.15, d)) * smoothstep(1.0 - crE.w * 2.2 - 0.2, 1.0 - crE.w * 2.2 + 0.2, q.y);
    crAlb = mix(crAlb, crD0 * vec3(0.82, 0.7, 0.66), lid * smoothstep(0.02, 0.2, crE.w));
  }
}
if (crSkinK) crRgh = mix(clamp(crRgh, 0.45, 0.7), 0.5, crIn);
else if (crHairK) crRgh = max(crRgh, 0.55);
else if (crMet < 0.5 && crKind < 4.5) crRgh = max(crRgh, 0.6);
crAo *= 1.0 - crK.z * 0.35;
diffuseColor.rgb = crAlb;
`;
const FROUGH = 'float roughnessFactor = clamp(max(crRgh, crMet * 0.3), 0.12, 1.0);';
const FMETAL = 'float metalnessFactor = crMet * 0.9;';
const FMAT = /* glsl */`
{ float sp = crSkinK ? 0.55 : crHairK ? 0.4 : crKind > 4.5 ? 0.9 : 0.4;
  material.specularColor = mix(vec3(0.04) * sp, diffuseColor.rgb, metalnessFactor);
  material.specularF90 = mix(sp, 1.0, metalnessFactor); }
`;
const FAO = /* glsl */`
reflectedLight.indirectDiffuse *= crAo;
reflectedLight.directDiffuse *= mix(1.0, crAo, 0.5);
reflectedLight.directSpecular *= mix(1.0, crAo, 0.7);
reflectedLight.indirectSpecular *= crAo;
totalEmissiveRadiance += crAlb * crGlow * 1.6;
`;
const FHOST = /* glsl */`
s2Sss = crSkinK ? 0.55 * (1.0 - crIn) : crHairK ? 0.15 : 0.05;
s2Sheen = crSkinK || crMet > 0.5 ? 0.0 : crHairK ? 0.1 : crKind > 4.5 ? 0.55 : 0.35;
s2Occ = mix(1.0, crAo, 0.6);
s2RimK *= crSkinK ? 0.8 : 1.0;
`;

export function crowdMaterials(R, map, mask, geo) {
  const U = { crRows: { value: null }, crGeo: { value: geo }, crMask: { value: mask } };
  const m = new THREE.MeshStandardMaterial({ map, roughness: 0.8, metalness: 0, side: THREE.DoubleSide });
  m.name = 'folk_crowd2';
  m.onBeforeCompile = sh => {
    Object.assign(sh.uniforms, U);
    sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\n' + VPARS)
      .replace('#include <beginnormal_vertex>', VMAIN + '\nvec3 objectNormal = crNrm;').replace('#include <begin_vertex>', '#include <begin_vertex>\ntransformed = crPos;');
    sh.fragmentShader = sh.fragmentShader.replace('#include <common>', '#include <common>\n' + FPARS).replace('#include <color_fragment>', '#include <color_fragment>\n' + FCOL)
      .replace('#include <roughnessmap_fragment>', FROUGH).replace('#include <metalnessmap_fragment>', FMETAL)
      .replace('#include <lights_physical_fragment>', '#include <lights_physical_fragment>\n' + FMAT)
      .replace('#include <aomap_fragment>', FAO + '\n#include <aomap_fragment>');
  };
  m.customProgramCacheKey = () => 'folkcrowd2';
  if (R?.shade && R.extend && R.uniforms?.s2Rim) {
    R.shade(m, { character: true, kind: 'character', rim: 0.7, fill: 0.6 });
    R.extend(m, { emit: FHOST });
  }
  const d = new THREE.MeshDepthMaterial({ depthPacking: THREE.RGBADepthPacking });
  d.onBeforeCompile = sh => {
    sh.uniforms.crRows = U.crRows; sh.uniforms.crGeo = U.crGeo;
    sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\n' + SKIN).replace('#include <begin_vertex>', '#include <begin_vertex>\ncrSkin(false); transformed = crPos;');
  };
  d.customProgramCacheKey = () => 'folkcrowd2d';
  return { m, d, U };
}
