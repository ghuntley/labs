// Library surfaces and R.treat: parallax occlusion relief with clipped silhouettes and self-shadowing,
// imperfections, weathering, edge wear, wetness, scattering and planar reflections.
import * as THREE from '../../vendor/three.js';
import { META } from './meta.js';
import { SURF, KINDS, ALIAS } from './surfaces.js';
import { G, link, linkOf, state } from './shade.js';
import { solid } from './textures.js';
import { RT } from './tuning.js';

const U = v => ({ value: v });
const inc = n => `#include <${n}>`;
const FLAT_H = solid(200, 255, 128);
export const SHARED = { hgGrime: U(solid(128, 0, 128)), hgWeather: U(solid(60, 128, 128)) };

const toLin = c => Math.round(255 * (c <= 0.0031308 ? c * 12.92 : 1.055 * c ** (1 / 2.4) - 0.055));
const num = (v, d) => (v === undefined || v === null || v === '' ? d : typeof v === 'string' ? (v === 'true' ? 1 : v === 'false' ? 0 : +v) : +v);
const bool = (v, d) => (v === undefined || v === null ? d : v === 'false' || v === '0' ? false : !!v);
export function color(c, d = 0xffffff) {
  const o = new THREE.Color();
  if (c === undefined || c === null || c === '') return o.set(d);
  if (Array.isArray(c)) return c.some(v => v > 1) ? o.setRGB(c[0] / 255, c[1] / 255, c[2] / 255, THREE.SRGBColorSpace) : o.setRGB(c[0], c[1], c[2]);
  if (typeof c === 'string' && /^[0-9a-f]{6}$/i.test(c)) c = '#' + c;
  return o.set(c);
}

// ------------------------------------------------------------------ shader
const VHEAD = `
attribute vec4 hgEdge; attribute vec4 hgAux;
varying vec4 vHgEdge; varying vec4 vHgAux; varying vec2 vHgUv; varying vec3 vHgW; varying vec3 vHgO; varying vec3 vHgON;
uniform float hgTime; uniform vec2 hgWind; uniform vec4 hgM0;
`;
const VMAIN = `
vHgEdge = hgEdge; vHgAux = hgAux; vHgO = transformed; vHgON = objectNormal;
{ vec4 wp = vec4(transformed, 1.0);
#ifdef USE_INSTANCING
wp = instanceMatrix * wp;
#endif
#ifdef USE_BATCHING
wp = batchingMatrix * wp;
#endif
vHgW = (modelMatrix * wp).xyz; }
`;

const FHEAD = `
uniform sampler2D hgH, hgGrime, hgWeather, hgNoise, hgMirror; uniform mat4 hgMirrorM; uniform vec4 hgMirrorP, hgMirrorK;
uniform float hgTime;
uniform vec4 hgM0; // uv scale xy, relief depth, bump
uniform vec4 hgM1; // roughness target, mean, spread, recolour
uniform vec4 hgM2; // imperfections, weathering, edge wear, wear style
uniform vec4 hgM3; // specular, broad variation, metal map, cavity
uniform vec4 hgM4; // seam x, seam y, puddles, scatter
uniform vec4 hgM5; // translucency, anti-tiling, glow from albedo, local space
uniform vec4 hgM6; // grime scale, edge width, dust, coat flakes
uniform vec3 hgAvg, hgSssCol, hgWearCol, hgDirtCol;
varying vec4 vHgEdge; varying vec4 vHgAux; varying vec2 vHgUv; varying vec3 vHgW; varying vec3 vHgO; varying vec3 vHgON;
float hgDither(vec2 p){ return fract(52.9829189 * fract(dot(p, vec2(0.06711056, 0.00583715)))); }
float hgLum(vec3 c){ return dot(c, vec3(0.2126, 0.7152, 0.0722)); }
`;

function frame(o) {
  return `
vec2 sUv0 = vHgUv * hgM0.xy; vec2 sGx = dFdx(sUv0), sGy = dFdy(sUv0);
vec3 sP = -vViewPosition; float sDist = length(sP); vec3 sV = -sP / max(sDist, 1e-5);
#ifdef FLAT_SHADED
vec3 sN = normalize(cross(dFdx(sP), dFdy(sP)));
#else
vec3 sN = normalize(vNormal);
#ifdef DOUBLE_SIDED
if (!gl_FrontFacing) sN = -sN;
#endif
#endif
vec3 sDx = dFdx(sP), sDy = dFdy(sP);
vec3 sR1 = cross(sDy, sN), sR2 = cross(sN, sDx); float sDet = dot(sDx, sR1); sDet = abs(sDet) < 1e-14 ? 1e-14 : sDet;
vec3 sGu = (sR1 * sGx.x + sR2 * sGy.x) / sDet, sGv = (sR1 * sGx.y + sR2 * sGy.y) / sDet;
vec2 sGs = vec2(length(sGu), length(sGv));
bool sHasUv = sGs.x > 1e-6 && sGs.y > 1e-6;
sGs = max(sGs, vec2(1e-6));
vec3 sT = sHasUv ? sGu / sGs.x : normalize(cross(abs(sN.y) < 0.99 ? vec3(0.0, 1.0, 0.0) : vec3(1.0, 0.0, 0.0), sN));
vec3 sB = sHasUv ? sGv / sGs.y : cross(sN, sT);
bool sKnown = vHgAux.z > 0.5; float sRad = sKnown ? vHgAux.y : 0.0; bool sClip = sKnown && vHgAux.x > 0.0;
vec2 sUv = sUv0, sOff = vec2(0.0); float sHit = 0.0, sD = 0.0;
float sPx = max(length(sDx) + length(sDy), 1e-5);
vec3 sNx = dFdx(sN), sNy = dFdy(sN);
float sCurv = (dot(sNx, sDx) + dot(sNy, sDy)) > 0.0 ? (length(sNx) + length(sNy)) / sPx : 0.0;
`;
}

const H = o => (o.hchan === 'r' ? '.r' : '.' + o.hchan);

function pom(o, q) {
  if (!o.pom) return '';
  const n = q.pom, hc = H(o);
  const depthAt = uv => `(1.0 - textureGrad(hgH, ${uv}, k1, k2)${hc}) * sD`;
  return `
if (sHasUv) {
  sD = min(hgM0.z, sKnown ? abs(vHgAux.x) : 1.0) * (1.0 - smoothstep(${(q.pomReach * 0.6).toFixed(1)}, ${q.pomReach.toFixed(1)}, sDist));
  // relief finer than a pixel only shimmers
  sD *= smoothstep(0.6, 2.0, sD / sPx);
}
if (sD > 0.0006) {
  float cv = max(dot(sN, sV), 0.0);
  vec2 dir = -vec2(dot(sV, sT), dot(sV, sB));
  float n = floor(mix(${n}.0, ${Math.max(4, Math.round(n * 0.35))}.0, cv));
  float jit = hgDither(gl_FragCoord.xy) * 0.6;
  vec2 k1 = sGx * 0.75, k2 = sGy * 0.75;
  if (sRad > 0.0) {
    // follow the ray through the shell under a curved surface
    float pl = max(length(vec2(dir.x, cv)), 1e-3), c2 = cv / pl, s2 = dir.x / pl;
    float inner = sRad - sD, disc = inner * inner - sRad * sRad * s2 * s2;
    bool exits = disc < 0.0;
    float sEnd = min(exits ? 2.0 * sRad * c2 : sRad * c2 - sqrt(max(disc, 0.0)), sD * 8.0);
    float st = sEnd / n, s = st * jit, prev = 0.0, gap = 1.0; bool hit = false;
    for (int i = 0; i <= ${n}; i++) {
      vec2 c = vec2(s * s2, sRad - s * c2); float d = sRad - length(c);
      float h = ${depthAt('sUv0 + vec2(sRad * atan(c.x, c.y), dir.y * s / pl) * sGs')};
      if (d >= h) { s = mix(prev, s, gap / max(gap + d - h, 1e-6)); hit = true; break; }
      gap = h - d; prev = s; s += st; if (s > sEnd + st * 0.5) break;
    }
    ${o.clip ? 'if (!hit && exits && sClip && sD > 0.004) discard;' : ''}
    vec2 c = vec2(s * s2, sRad - s * c2); sHit = max(sRad - length(c), 0.0); sOff = vec2(sRad * atan(c.x, c.y), dir.y * s / pl);
  } else {
    vec2 slope = dir / max(cv, 0.22);
    float st = sD / n, d = st * jit, prev = 0.0, gap = 1.0;
    for (int i = 0; i <= ${n}; i++) {
      float h = ${depthAt('sUv0 + slope * d * sGs')};
      if (d >= h) {
        ${q.detail >= 3 ? `float lo = prev, hi = d;
        for (int j = 0; j < 4; j++) { float m = 0.5 * (lo + hi); if (m >= ${depthAt('sUv0 + slope * m * sGs')}) hi = m; else lo = m; }
        d = hi;` : 'd = mix(prev, d, i == 0 ? 1.0 : gap / max(gap + d - h, 1e-6));'}
        break;
      }
      gap = h - d; prev = d; d += st;
    }
    sHit = min(d, sD); sOff = slope * sHit;
    ${o.clip ? `if (sClip && sD > 0.003) { vec4 room = vHgEdge - vec4(-sOff.x, sOff.x, -sOff.y, sOff.y);
      if (min(min(room.x, room.y), min(room.z, room.w)) < -0.0003) discard; }` : ''}
  }
  sUv = sUv0 + sOff * sGs;
}`;
}

function selfShadow(o, q) {
  if (!o.pom || !q.pomShadow) return '';
  const n = q.pomShadow;
  return `
if (sD > 0.003 && sRad <= 0.0) {
  vec3 L = (viewMatrix * vec4(hgSunDir, 0.0)).xyz; float cl = dot(L, sN);
  if (cl > 0.02 && hgSunCol.g > 0.0) {
    vec2 sl = vec2(dot(L, sT), dot(L, sB)) / max(cl, 0.12); float occ = 0.0, st = sHit / ${n}.0;
    for (int i = 1; i <= ${n}; i++) { float r = st * float(i);
      float h = (1.0 - textureGrad(hgH, sUv + sl * r * sGs, sGx, sGy)${H(o)})${' * sD'};
      occ = max(occ, (sHit - r - h) / sD * (1.0 - float(i) / ${(n + 3).toFixed(1)})); }
    hgSelf = 1.0 - saturate(occ * 5.0) * 0.9;
  }
}`;
}

const S = (o, t, uv = 'sUv') => (o.pom || o.anti ? `textureGrad(${t}, ${uv}, sGx, sGy)` : `texture2D(${t}, ${uv})`);

function sampleLib(o) {
  return `
${o.anti ? `// hide repetition on wide ground by blending a second, shifted copy
float sK = texture2D(hgNoise, sUv * 0.071).r * 8.0; float sI = floor(sK), sF = fract(sK);
vec2 sA = sUv + sin(vec2(3.0, 7.0) * sI), sC = sUv + sin(vec2(3.0, 7.0) * (sI + 1.0));
vec4 cA = textureGrad(map, sA, sGx, sGy), cB = textureGrad(map, sC, sGx, sGy);
float sMix = smoothstep(0.25, 0.75, sF - 0.1 * dot(cA.rgb - cB.rgb, vec3(1.0)));
vec4 sTex = mix(cA, cB, sMix);
vec3 sPk = mix(textureGrad(normalMap, sA, sGx, sGy).xyz, textureGrad(normalMap, sC, sGx, sGy).xyz, sMix);
vec3 sHm = mix(textureGrad(hgH, sA, sGx, sGy).xyz, textureGrad(hgH, sC, sGx, sGy).xyz, sMix);` : `vec4 sTex = ${S(o, 'map')};
vec3 sPk = ${S(o, 'normalMap')}.xyz;
vec3 sHm = ${S(o, 'hgH')}.xyz;`}
vec3 sRel = mix(sTex.rgb / hgAvg, vec3(hgLum(sTex.rgb) / max(hgLum(hgAvg), 1e-3)), hgM1.w);
vec3 sAlb = diffuseColor.rgb * sRel;
diffuseColor = vec4(sAlb, diffuseColor.a * sTex.a);
float sRough = hgM1.x + (sPk.b - hgM1.y) * hgM1.z;
float sMetal = hgM3.z > 0.5 ? sHm.b * metalness : metalness;
float sH = sHm.r, sOcc = sHm.g, sCrest = hgM3.z > 0.5 ? sHm.r : sHm.b;
vec2 sMap = (sPk.xy * 2.0 - 1.0) * hgM0.w;
`;
}

function age(o, q) {
  return `
float sCoat = 1.0, sPud = 0.0; vec3 sBevel = vec3(0.0);
{
  vec3 wN = transformNormalByInverseViewMatrix(sN, viewMatrix);
  vec3 gp = hgM5.w > 0.5 ? vHgO : vHgW; vec3 gn = abs(hgM5.w > 0.5 ? vHgON : wN);
  vec2 g = (gn.y > gn.x && gn.y > gn.z ? gp.xz : gn.x > gn.z ? gp.zy : gp.xy) * hgM6.x;
  float near = 1.0 - smoothstep(20.0, 60.0, sDist);
  vec3 gr = texture2D(hgGrime, g * 0.9 + 0.37).rgb;
  vec3 we = texture2D(hgWeather, g * vec2(0.23, 0.17) + 0.11).rgb;
  float broad = texture2D(hgNoise, g * 0.043 + 0.11).r;
  float inside = hgSkyK.x, neglect = hgSkyK.z;
  float up = smoothstep(0.55, 0.9, wN.y), wall = 1.0 - smoothstep(0.3, 0.7, abs(wN.y));
  float cav = (1.0 - sOcc) * hgM3.w;
${o.vdata ? '  cav = max(cav, (1.0 - vHgD.x) * 1.4); sOcc *= vHgD.x;' : ''}
  float imp = hgM2.x, wx = hgM2.y * neglect, wear = hgM2.z * mix(0.6, 1.3, saturate(neglect * 0.7));


  diffuseColor.rgb *= mix(1.0, 0.72 + 0.56 * broad, hgM3.y * (1.0 - inside * 0.6));

  // imperfections: smudges, hairline scratches, settled dust
  float gloss = 1.0 - smoothstep(0.35, 0.8, sRough);
  float scr = gr.g * near * smoothstep(0.35, 0.7, we.g);
  sRough += ((gr.r - 0.5) * 0.14 + scr * 0.15) * imp * (0.5 + gloss);
  diffuseColor.rgb *= 1.0 + (gr.r - 0.5) * 0.06 * imp;
  sMap += scr * vec2(0.06, -0.06) * imp * gloss;
  float dust = up * hgM6.z * smoothstep(0.35, 0.9, gr.r * 0.55 + we.b * 0.3 + we.g * 0.35) * (0.4 + 0.6 * neglect);
  diffuseColor.rgb = mix(diffuseColor.rgb, hgDirtCol * 1.3, dust * 0.4); sRough = mix(sRough, 0.92, dust * 0.7); sMetal *= 1.0 - dust * 0.7; sCoat *= 1.0 - dust;

  // weathering: run-off streaks, splash at the foot of walls, grime in hollows, sun bleaching
  float out_ = 1.0 - inside * 0.75;
  float hgt = hgM5.w > 0.5 ? vHgO.y : vHgW.y - hgSkyK.w;
  float streak = smoothstep(0.5, 0.9, we.r) * wall * wx * out_ * smoothstep(0.3, 0.6, broad + 0.1);
  diffuseColor.rgb *= 1.0 - 0.28 * min(streak, 1.2);
  float foot = (1.0 - smoothstep(0.0, 0.25 + we.g * 0.6, hgt)) * (1.0 - up * 0.7) * step(-0.5, hgt);
${o.hook?.age || ''}
  float grime = saturate((cav * 0.9 + foot * 0.55 + smoothstep(0.6, 0.95, we.g) * 0.25) * wx * (0.5 + we.b)${o.vdata ? ' + vHgD.z * (0.6 + 0.8 * we.b)' : ''});
  diffuseColor.rgb = mix(diffuseColor.rgb, mix(diffuseColor.rgb * 0.55, hgDirtCol, 0.45), grime * 0.65);
  sRough = mix(sRough, 0.93, grime * 0.5); sMetal *= 1.0 - grime * 0.6; sCoat *= 1.0 - grime * 0.8;
  float bleach = up * wx * (1.0 - inside) * 0.25 * (1.0 - sMetal);
  diffuseColor.rgb = mix(diffuseColor.rgb, vec3(hgLum(diffuseColor.rgb)) * 1.15 + 0.02, saturate(bleach));

  // edge wear
  float style = ${o.hook?.style || 'hgM2.w'};
  if (style < 4.5 && wear > 0.0) {
    float prox = 0.0;
    if (sKnown) {
      prox = vHgAux.w;
      if (sRad <= 0.0) {
        vec4 e = max(vHgEdge - vec4(-sOff.x, sOff.x, -sOff.y, sOff.y), 0.0);
        float ed = min(min(e.x, e.y), min(e.z, e.w));
        if (ed < 0.3) {
          float ext = min(vHgEdge.x + vHgEdge.y, vHgEdge.z + vHgEdge.w);
          float wdt = clamp(ext * 0.07, 0.002, hgM6.y);
          prox = max(prox, 1.0 - ed / (wdt * (0.7 + 0.6 * wear)));
          if (sClip) { float bw = clamp(ext * 0.06, 0.002, 0.012); vec4 b = 1.0 - smoothstep(vec4(0.0), vec4(max(bw, sPx)), e);
            sBevel = (sT * (b.y - b.x) + sB * (b.w - b.z)) * 0.8 * saturate(bw * 2.5 / sPx); }
        }
      }
    } else {
      // no analysis: read tight convex curvature off the shading normal
      prox = sCurv > 0.0 ? smoothstep(25.0, 120.0, sCurv) * 0.8 : 0.0;
    }
${o.vdata ? '    prox = max(prox, (vHgD.y - 0.52) * 4.0);' : ''}
    if (prox > 0.0) {
      float chip = texture2D(hgGrime, g * 2.7).b;
      float w = saturate(wear) * smoothstep(0.0, 0.25, prox - (1.0 - chip) * 1.05 + (sCrest - 0.5) * 0.3 + (wear - 0.6) * 0.4);
      w *= 0.35 + 0.65 * saturate(wear * 1.4);
      if (style < 0.5) { diffuseColor.rgb = mix(diffuseColor.rgb, diffuseColor.rgb * 1.3 + 0.03, w * 0.7); sRough = mix(sRough, min(1.0, sRough + 0.15), w); }
      else if (style < 1.5) { diffuseColor.rgb = mix(diffuseColor.rgb, mix(diffuseColor.rgb * 1.5 + 0.02, hgWearCol, 0.55) * (0.8 + 0.4 * chip), w * 0.75); sRough = mix(sRough, 0.7, w); sCoat *= 1.0 - w; }
      else if (style < 2.5) { diffuseColor.rgb = mix(diffuseColor.rgb, hgWearCol, w * 0.9); sMetal = mix(sMetal, 1.0, w); sRough = mix(sRough, 0.32, w); sCoat *= 1.0 - w; }
      else if (style < 3.5) { diffuseColor.rgb = mix(diffuseColor.rgb, min(diffuseColor.rgb * 1.25 + 0.03, vec3(1.0)), w); sRough = mix(sRough, 0.14, w); }
      else { diffuseColor.rgb = mix(diffuseColor.rgb, diffuseColor.rgb * 1.3 + 0.035, w * 0.55); sRough = mix(sRough, sRough * 0.8, w); }
    }
  }
  ${o.lib ? `// joints between panels
  if (hgM4.x > 0.0 && sHasUv) {
    vec2 m = sUv / sGs; vec2 cell = m / hgM4.xy; vec2 f = (fract(cell + 0.5) - 0.5) * hgM4.xy;
    float sw = 0.004; vec2 j = (1.0 - smoothstep(vec2(sw), vec2(sw + sPx), abs(f))) * saturate(sw * 4.0 / sPx + 0.2);
    float seam = max(j.x, j.y);
    diffuseColor.rgb *= (1.0 - 0.55 * seam) * (0.96 + 0.08 * fract(sin(dot(floor(cell), vec2(12.9898, 78.233))) * 43758.5453));
    sOcc *= 1.0 - 0.5 * seam; sRough = mix(sRough, 0.9, seam); sMap -= sign(f) * j * 0.7;
  }` : ''}
  // wetness
  if (hgSkyK.y > 0.0) {
    float wet = hgSkyK.y;
    if (hgM4.z > 0.0) {
      float wn = texture2D(hgNoise, vHgW.xz * 0.06).g;
      sPud = smoothstep(0.5, 0.62, wn + (0.5 - sH) * 0.12 + (wet - 0.5) * 0.3) * saturate(wet * 1.5) * up;
      float w = max(sPud, wet * 0.7 * up);
      diffuseColor.rgb *= 1.0 - 0.5 * w; sRough = mix(sRough, 0.05, min(1.0, sPud + w * 0.45)); sMap *= 1.0 - sPud * 0.9;
    } else { float w = wet * (0.3 + 0.5 * up) * (1.0 - sMetal); diffuseColor.rgb *= 1.0 - 0.35 * w; sRough = mix(sRough, 0.25, w * 0.7); }
  }
  ${o.flakes ? `if (hgM6.w > 0.0) { // metallic flakes under the lacquer
    vec3 cellp = floor(vHgO * 900.0); vec3 hs = fract(sin(vec3(dot(cellp, vec3(127.1, 311.7, 74.7)), dot(cellp, vec3(269.5, 183.3, 246.1)), dot(cellp, vec3(113.5, 271.9, 124.6)))) * 43758.5453) - 0.5;
    sBevel += hs * 0.35 * hgM6.w * (1.0 - smoothstep(0.0008, 0.004, sPx)); }` : ''}
${o.hook?.aged || ''}
  float lmax = max(diffuseColor.r, max(diffuseColor.g, diffuseColor.b));
  if (lmax > 0.8 && sMetal < 0.5) diffuseColor.rgb *= (0.8 + 0.15 * (1.0 - exp(-(lmax - 0.8) / 0.15))) / lmax;
}`;
}

const PRE = o => `
hgAO = mix(1.0, sOcc, 0.85);
${o.sss ? 'hgSSS = hgSssCol * hgM4.w; hgTrans = hgM5.x;' : ''}
`;

const PHYS = `
material.specularColor = mix(material.specularColor * hgM3.x, material.specularColor, metalnessFactor);
material.specularF90 *= mix(hgM3.x, 1.0, metalnessFactor);
#ifdef USE_CLEARCOAT
material.clearcoat *= sCoat;
#endif
#ifdef USE_SHEEN
material.sheenColor *= diffuseColor.rgb * 1.6 + 0.06;
#endif
`;

// Planar reflection from R.mirror, for any treated surface lying in the mirror plane.
const REFLECT = `
if (hgMirrorK.x > 0.0 && material.roughness < 0.6) {
  float pd = abs(dot(wP, hgMirrorP.xyz) + hgMirrorP.w);
  if (pd < 0.06 && dot(wN, hgMirrorP.xyz) > 0.8) {
    vec4 mc = hgMirrorM * vec4(wP, 1.0); vec2 muv = mc.xy / mc.w;
    vec3 pn = transformNormalByInverseViewMatrix(nonPerturbedNormal, viewMatrix);
    muv += ((wN - pn) - hgMirrorP.xyz * dot(wN - pn, hgMirrorP.xyz)).xz * hgMirrorK.z + (wN - pn).xy * 0.02;
    float lod = material.roughness * 9.0;
    vec3 mr = textureLod(hgMirror, clamp(muv, 0.002, 0.998), lod).rgb;
    float k = hgMirrorK.x * (1.0 - smoothstep(0.3, 0.6, material.roughness));
    radiance = mix(radiance, mr * hgMirrorK.y, k);
    #ifdef USE_CLEARCOAT
    clearcoatRadiance = mix(clearcoatRadiance, mr * hgMirrorK.y, hgMirrorK.x);
    #endif
  }
}`;

const SWAY = `
#ifdef HG_SWAY
{ float ph = dot(modelMatrix[3].xyz, vec3(1.7, 0.3, 2.3)) + position.x * 2.0 + position.z * 1.3;
  float a = sin(hgTime * 1.7 + ph) * 0.6 + sin(hgTime * 3.1 + ph * 1.7) * 0.25;
  transformed.xz += hgWind * a * 0.025 * (0.3 + uv.y); }
#endif`;

const START = /vec4 diffuseColor = vec4\( diffuse, opacity \);/;
const NEEDS = ['normal_fragment_begin', 'clearcoat_normal_fragment_begin', 'lights_physical_fragment'];

function build(o) {
  const q = state.q;
  const key = ['m', o.lib ? 'L' : 'C', o.pom ? 'p' : '', o.clip ? 'c' : '', o.anti ? 'a' : '', o.sss ? 's' : '', o.sway ? 'w' : '', o.flakes ? 'f' : '', o.hchan, o.water ? 'W' : '', o.glass ? 'G' : '', o.emit ? 'E' : '', o.age ? 'g' : '', o.vdata ? 'v' : '', o.hook ? '|' + o.hook.key : ''].join('');
  return {
    key, uniforms: o.uniforms, sss: o.sss, info: o.info,
    fits: (v, f) => START.test(f) && NEEDS.every(c => f.includes(inc(c))) && v.includes(inc('project_vertex')) && v.includes(inc('begin_vertex')) && (!o.lib || f.includes(inc('map_fragment'))),
    pre: (o.vdata && !o.age ? 'sOcc *= vHgD.x;' : '') + PRE(o) + selfShadow(o, q) + (o.hook?.pre || ''),
    reflect: REFLECT + (o.reflect || ''),
    post: o.hook?.post || '',
    edit(v, f) {
      const uvSrc = o.lib ? 'uv' : o.uvSrc;
      v = (o.sway ? '#define HG_SWAY\n' : '') + v.replace(inc('common'), `${inc('common')}\n${VHEAD}`)
        .replace(inc('begin_vertex'), `${inc('begin_vertex')}\n${SWAY}`)
        .replace(inc('project_vertex'), `${inc('project_vertex')}\n${VMAIN}\nvHgUv = ${uvSrc};${o.vdata ? ' vHgD = _hg;' : ''}`);
      if (o.hook) {
        const H = o.hook;
        v = v.replace(VHEAD, VHEAD + (H.vhead || '') + '\n').replace(inc('begin_vertex'), `${inc('begin_vertex')}\n${H.vbegin || ''}`).replace(VMAIN, VMAIN + (H.vmain || '') + '\n');
        f = f.replace(inc('common'), `${inc('common')}\n${H.fhead || ''}`);
      }
      if (o.vdata) { v = v.replace(VHEAD, VHEAD + 'attribute vec3 _hg; varying vec3 vHgD;\n'); f = f.replace(inc('common'), `${inc('common')}\nvarying vec3 vHgD;`); }
      // our declarations must precede the lighting code that reads sOcc etc.; uniforms go up top
      f = f.replace(inc('common'), `${inc('common')}\n${FHEAD}`).replace('uniform float hgTime; uniform vec3 hgSunDir', 'uniform vec3 hgSunDir');
      const aged = o.age ? age(o, q) : 'float sCoat = 1.0, sPud = 0.0; vec3 sBevel = vec3(0.0);';
      if (o.lib) {
        f = f.replace(inc('map_fragment'), frame(o) + pom(o, q) + sampleLib(o))
          .replace(inc('color_fragment'), `${inc('color_fragment')}\n${o.sample || ''}\n${aged}`)
          .replace(inc('roughnessmap_fragment'), 'float roughnessFactor = clamp(sRough, 0.03, 1.0);')
          .replace(inc('metalnessmap_fragment'), 'float metalnessFactor = saturate(sMetal);')
          .replace(inc('normal_fragment_maps'), `{ vec3 mn = vec3(sMap, sqrt(max(0.05, 1.0 - dot(sMap, sMap)))); normal = normalize(sT * mn.x + sB * mn.y + normal * mn.z + sBevel); }`)
          .replace(inc('emissivemap_fragment'), `${inc('emissivemap_fragment')}\nif (hgM5.z > 0.0) totalEmissiveRadiance *= mix(vec3(1.0), sRel, hgM5.z);`);
      } else {
        // custom material: shift every map lookup by the parallax offset, keeping the owner's own code
        let pre = frame(o) + pom(o, q);
        if (o.pom) {
          const maps = { map_fragment: 'vMapUv', alphamap_fragment: 'vAlphaMapUv', roughnessmap_fragment: 'vRoughnessMapUv', metalnessmap_fragment: 'vMetalnessMapUv', normal_fragment_maps: 'vNormalMapUv', emissivemap_fragment: 'vEmissiveMapUv', aomap_fragment: 'vAoMapUv' };
          for (const [c, uv] of Object.entries(maps)) f = f.replace(inc(c), THREE.ShaderChunk[c].replaceAll(uv, `(${uv} + sShift)`));
          pre += 'vec2 sShift = (sUv - sUv0) / hgM0.xy;\n';
        }
        f = f.replace(START, m0 => m0 + '\n' + pre);
        const grab = `
float sRough = roughnessFactor, sMetal = metalnessFactor; vec2 sMap = vec2(0.0);
${o.hasH ? `vec4 sHm4 = ${S(o, 'hgH')}; float sH = sHm4${H(o)}; float sOcc = mix(0.75, 1.0, smoothstep(0.0, 0.7, sH));` : 'float sH = 0.6, sOcc = 1.0;'}
float sCrest = sH;
${o.sample || ''}
${o.hook?.sample || ''}
${aged}
${o.hook?.after || ''}
roughnessFactor = clamp(sRough, 0.03, 1.0); metalnessFactor = saturate(sMetal);`;
        f = f.replace(inc('normal_fragment_begin'), `${grab}\n${inc('normal_fragment_begin')}`);
        f = f.replace(inc('clearcoat_normal_fragment_begin'), `normal = normalize(normal + sT * sMap.x + sB * sMap.y + sBevel);\n${inc('clearcoat_normal_fragment_begin')}`);
      }
      f = f.replace(inc('lights_physical_fragment'), `${inc('lights_physical_fragment')}\n${PHYS}\n${o.phys || ''}\n${o.hook?.phys || ''}`);
      if (o.hook?.normal) f = f.replace(inc('emissivemap_fragment'), `${o.hook.normal}\n${inc('emissivemap_fragment')}`);
      if (o.hook?.emit) f = f.replace(inc('emissivemap_fragment'), `${inc('emissivemap_fragment')}\n${o.hook.emit}`);
      if (o.out || o.hook?.out) f = f.replace(inc('opaque_fragment'), o.hook?.out || o.out);
      return { v, f };
    },
  };
}

// ------------------------------------------------------------------ special surfaces
const WATER = `
{ vec2 w = vHgW.xz * hgM0.x; float t = hgTime;
  vec2 a = texture2D(normalMap, w + vec2(t * 0.031, t * 0.017)).xy * 2.0 - 1.0;
  vec2 b = texture2D(normalMap, w * 1.73 + vec2(-t * 0.023, t * 0.037)).xy * 2.0 - 1.0;
  vec2 c = texture2D(normalMap, w * 0.31 + vec2(t * 0.008, -t * 0.011)).xy * 2.0 - 1.0;
  vec2 r = (a + b * 0.7 + c * 0.8) * 0.22 * hgM0.w;
  sMap = vec2(0.0); sWater = vec3(r.x, 0.0, r.y); sRough = hgM1.x; sOcc = 1.0; }`;
const WATER_OUT = `
{ float F = 0.02 + 0.98 * pow(1.0 - saturate(dot(normal, geometryViewDir)), 5.0);
  float a = mix(diffuseColor.a, 1.0, F);
  gl_FragColor = vec4(totalSpecular + totalDiffuse * diffuseColor.a + totalEmissiveRadiance, a); }`;
const GLASS = `
{ vec3 gr = texture2D(hgGrime, (vHgW.xy + vHgW.zy * 0.7) * 0.8).rgb;
  sRough = hgM1.x + (smoothstep(0.5, 1.0, gr.r) * 0.1 + gr.g * 0.08) * hgM2.x; sMap *= 0.3; }`;
const GLASS_OUT = `
{ float F = 0.04 + 0.96 * pow(1.0 - saturate(dot(normal, geometryViewDir)), 5.0);
  vec3 body = diffuse * (hgFill + hgEnvK * 0.3 + totalDiffuse * 4.0) * 0.5;
  float a = clamp(diffuseColor.a + F * (1.0 - diffuseColor.a), 0.0, 1.0);
  gl_FragColor = vec4(min(totalSpecular, vec3(30.0)) + body * diffuseColor.a * 0.35 + totalEmissiveRadiance, a); }`;

const premul = m => { Object.assign(m, { transparent: true, depthWrite: false, blending: THREE.CustomBlending, blendSrc: THREE.OneFactor, blendDst: THREE.OneMinusSrcAlphaFactor, blendSrcAlpha: THREE.OneFactor, blendDstAlpha: THREE.OneMinusSrcAlphaFactor }); };

const WEAR_COL = ['#ffffff', '#8a6440', '#a8a8a6', '#ffffff', '#ffffff', '#ffffff'];
const EDGE_W = { stone: 0.04, plaster: 0.035, wall: 0.02, wood: 0.012, paint: 0.01, car: 0.008, metal: 0.008, leather: 0.015, cloth: 0.02 };

function kindOf(k, m) {
  if (k && KINDS[k]) return k;
  const alias = { concrete: 'stone', brick: 'stone', rock: 'stone', marble: 'polish', ceramic: 'polish', glaze: 'polish', fabric: 'cloth', fur: 'cloth', foliage: 'plant', leaf: 'plant', leaves: 'plant', gold: 'gilt', brass: 'gilt', chrome: 'metal', steel: 'metal', painted: 'paint', painted_metal: 'paint', car_paint: 'car', carpaint: 'car', rubber: 'plastic', character: 'none', hair: 'cloth', lampshade: 'cloth', curtain: 'cloth', wax: 'skin', dirt: 'ground', sand: 'ground', asphalt: 'road' };
  if (k && alias[k]) return alias[k];
  if (k && SURF[k]) return SURF[k].kind;
  return m && m.metalness > 0.5 ? 'metal' : 'plain';
}
const SCATTER = { skin: ['#ff5a3a', 0.8, 0.15], plant: ['#d8f080', 0.6, 0.7], cloth: ['#ffffff', 0.3, 0.5], paper: ['#fff0d8', 0.4, 0.5], polish: ['#ffe8d0', 0.2, 0] };

export class Materials {
  constructor(tex) { this.tex = tex; this.cache = new Map(); this.sets = new Map(); this.all = new Set(); }

  resolve(id) { return SURF[id] ? id : ALIAS[id] || null; }

  loadShared() {
    const q = state.q; if (!q.tex) return Promise.resolve();
    const max = q.detail < 2 ? 512 : 0, o = { srgb: false, max, pin: true };
    return Promise.all([
      this.tex.load('assets/render/tex/noise.webp', { ...o, max: 0 }).then(t => (G.hgNoise.value = t)),
      this.tex.load('assets/render/tex/grime.webp', o).then(t => (SHARED.hgGrime.value = t)),
      this.tex.load('assets/render/tex/weather.webp', o).then(t => (SHARED.hgWeather.value = t)),
    ]).catch(e => console.warn('render:', e.message));
  }

  // One texture set, shared by every surface cut from it. Usable at once; fills in when loaded.
  set(name) {
    let s = this.sets.get(name);
    if (s) { s.used = this.tex.epoch; return s; }
    const M = META.tex[name] || META.tex.smooth, q = state.q;
    s = { name, M, users: new Set(), used: this.tex.epoch, loaded: false };
    s.col = solid(toLin(M.avg[0]), toLin(M.avg[1]), toLin(M.avg[2]), 255, true);
    s.nor = solid(128, 128, Math.round(M.r * 255)); s.h = solid(Math.round(M.h * 255), 255, M.m !== undefined ? Math.round(M.m * 255) : 128);
    s.ph = [s.col, s.nor, s.h];
    this.sets.set(name, s);
    const base = `assets/render/tex/${name}`, max = q.tex, nmax = q.detail < 2 ? 256 : q.detail < 3 ? 512 : 0;
    s.ready = this.tex.track(Promise.all([
      this.tex.load(`${base}.webp`, { srgb: true, max }), this.tex.load(`${base}_n.webp`, { max: nmax }), this.tex.load(`${base}_h.webp`, { max: nmax }),
    ]).then(([c, n, h]) => { s.col = c; s.nor = n; s.h = h; s.loaded = true; for (const f of s.users) f(s); for (const t of s.ph) t.dispose(); }));
    return s;
  }
  async load(ids = []) { if (!state.q.tex) return; await Promise.all(ids.map(id => this.resolve(id)).filter(Boolean).map(id => this.set(SURF[id].tex).ready)); }

  // R.surface
  surface(id, p = {}) {
    p = p || {};
    const rid = this.resolve(id);
    const key = `${rid || id}|${JSON.stringify(p)}`;
    let m = this.cache.get(key);
    if (m) { const s = this.sets.get(m.userData.tex); if (s) s.used = this.tex.epoch; return m; }
    const D = rid ? SURF[rid] : { tex: 'plaster', tile: 2, kind: 'plain', relief: 0, color: '#9a948c' };
    if (!rid && !this.warned?.has(id)) { (this.warned ||= new Set()).add(id); console.warn(`render: unknown surface "${id}"`); }
    m = this.make(rid || id, D, p);
    m.userData.shared = true; m.userData.key = key;
    this.cache.set(key, m);
    return m;
  }

  make(id, D, p) {
    const q = state.q, M = META.tex[D.tex] || META.tex.smooth;
    const avg = new THREE.Color().setRGB(...M.avg);
    const want = p.color ?? D.color;
    const base = want !== undefined && want !== null ? color(want) : avg.clone();
    if (p.tint !== undefined) base.multiply(color(p.tint));
    const rough = num(p.rough ?? p.roughness, D.rough ?? M.r);
    const metal = num(p.metal ?? p.metalness, D.metalMap ? 1 : D.metal ?? 0);
    const special = D.special;
    const glow = p.glow ?? D.glow ?? (special === 'emissive' ? (p.color ?? D.color) : special === 'screen' ? 0xffffff : null);
    const glowK = num(p.glowK, D.glowK ?? 2);
    const opacity = num(p.opacity, D.opacity ?? (special === 'glass' ? 0.12 : special === 'water' ? 0.85 : 1));

    if (!q.tex) { // flat stand-in
      const m = new THREE.MeshStandardMaterial({ color: base, roughness: rough, metalness: D.metalMap ? 0.3 : metal });
      if (glow !== null && glow !== false) { m.emissive.copy(color(glow)); m.emissiveIntensity = glowK; if (special === 'screen') m.emissive.set(0x4060a0); }
      if (opacity < 1) { m.transparent = true; m.opacity = Math.max(opacity, 0.25); m.depthWrite = false; }
      if (D.cutout || bool(p.double, false)) m.side = THREE.DoubleSide;
      m.name = id; m.userData.surface = id; m.userData.avg = base.clone();
      return m;
    }

    const kind = kindOf(p.kind || D.kind), K = KINDS[kind];
    const coat = num(p.coat ?? p.clearcoat, D.coat || 0), sheen = num(p.sheen, D.sheen || 0);
    const P = { color: base, roughness: rough, metalness: metal };
    let m;
    if (q.rich && (coat > 0 || sheen > 0)) m = new THREE.MeshPhysicalMaterial({ ...P, ...(coat > 0 ? { clearcoat: coat, clearcoatRoughness: num(p.coatRough, 0.06) } : {}), ...(sheen > 0 ? { sheen, sheenRoughness: 0.5, sheenColor: new THREE.Color(0.6, 0.6, 0.6) } : {}) });
    else { m = new THREE.MeshStandardMaterial(P); if (coat > 0.5) P.roughness = m.roughness = rough * 0.6; }
    m.name = id;
    if (glow !== null && glow !== false && glow !== 0) { m.emissive.copy(color(glow === true ? base : glow)); m.emissiveIntensity = glowK; }
    if (bool(p.vertexColors, false)) m.vertexColors = true;
    if (D.cutout) { m.alphaTest = 0.45; m.side = THREE.DoubleSide; }
    if (bool(p.double ?? p.doubleSide, false) || p.side === 'double') m.side = THREE.DoubleSide;

    const mapping = p.mapping || p.uv || (D.fit ? 'fit' : 'auto');
    const scale = num(p.scale, 1), tile = mapping === 'fit' ? 1 : num(p.tile, D.tile);
    const k = 1 / (tile * scale);
    let relief = p.relief === false || p.relief === 'false' ? 0 : p.relief === true ? (D.relief || 0.01) : num(p.relief, D.relief);
    const minRelief = q.detail <= 1 ? 0.02 : q.detail === 2 ? 0.006 : 0.002;
    const usePom = RT.on.pom && q.pom > 0 && relief >= minRelief && !special;
    const wear = num(p.wear, 1), dirt = num(p.dirt, 1);
    const scatter = num(p.scatter, D.scatter || 0);
    const sc = SCATTER[kind] || ['#ffe0c0', 0.5, 0.3];
    const trans = num(p.trans, D.trans ?? (p.scatter !== undefined ? sc[2] * scatter : 0));
    const seams = p.seams === false ? null : p.seams ? (typeof p.seams === 'number' ? [p.seams, p.seams] : p.seams) : D.seams;
    const neutral = !!D.color || (p.color !== undefined && p.color !== null);
    const s = this.set(D.tex);
    const u = this.uniforms({
      k: [k, k * num(p.aspect, 1)], relief, bump: num(p.bump ?? p.normal, D.bump ?? 1),
      rough: m.roughness, mean: M.r, spread: D.tex === 'smooth' || D.tex === 'metal' ? 0.5 : 1, recolor: neutral ? (D.color ? 1 : num(p.recolor, 0.75)) : 0,
      K, kind, wear, dirt, imp: num(p.imperfections, 1), metalMap: D.metalMap && p.metal === undefined, cav: relief > 0.008 ? 1 : 0.25,
      seams, wet: D.wet ? 1 : 0, scatter, trans, sssCol: p.scatterColor || D.scatterColor || sc[0], avg,
      glowTex: special === 'screen' || (glow && D.trans) ? 1 : glow && special !== 'emissive' ? 0.6 : 0,
      local: bool(p.local, false), grimeScale: num(p.grimeScale, 1), dust: num(p.dust, kind === 'ground' || kind === 'road' || kind === 'plant' || kind === 'carpet' ? 0 : 0.5 * K[1] * dirt + (dirt > 1 ? (dirt - 1) * 0.5 : 0)),
      flakes: kind === 'car' ? num(p.flakes, metal > 0.2 ? 1 : 0) : 0, wearCol: p.wearColor, dirtCol: p.dirtColor,
    });
    const apply = s => { m.map = s.col; m.normalMap = s.nor; u.hgH.value = s.h; };
    apply(s); if (!s.loaded) s.users.add(apply);
    const o = { lib: true, uniforms: u, pom: usePom, clip: usePom && q.clip && bool(p.clip, !!D.clip), anti: !!D.macro && q.detail >= 2 && !usePom && bool(p.antiTile, true), sss: scatter > 0 || trans > 0, sway: !!D.sway && q.detail >= 1 && bool(p.sway, true), flakes: kind === 'car' && q.detail >= 3, hchan: 'r', age: kind !== 'none' && !special, vdata: bool(p.vdata, false) };
    if (special === 'glass' || special === 'water') {
      premul(m); m.opacity = opacity; m.color.copy(base);
      if (special === 'glass') { o.glass = true; o.sample = GLASS; o.out = GLASS_OUT; o.phys = 'material.diffuseContribution *= 0.05;'; if (bool(p.double, true)) { m.side = THREE.DoubleSide; m.forceSinglePass = true; } }
      else { o.water = true; o.sample = 'vec3 sWater;' + WATER; o.out = WATER_OUT; o.phys = 'material.specularColor = vec3(0.02);'; o.uniforms.hgM1.value.w = 1; }
    } else if (opacity < 1) { m.transparent = true; m.opacity = opacity; m.depthWrite = bool(p.depthWrite, false); }
    if (special === 'emissive') { m.color.multiplyScalar(0.1); o.age = false; }
    if (special === 'screen') { m.color.setScalar(0.05); if (p.color !== undefined) m.emissive.copy(color(p.glow ?? p.color)); }
    if (p.map && special === 'screen') return this.screenFrom(m, p, glowK);

    const edges = q.detail >= 1 && !special && (usePom || (K[2] > 0 && wear > 0)) && bool(p.edges, true);
    o.info = { mapping, edges, prep: `${mapping}|${edges}` };
    const own = build(o);
    if (o.water) { const e = own.edit; own.edit = (v, f) => { const r = e(v, f); r.f = r.f.replace('normal = normalize(sT * mn.x + sB * mn.y + normal * mn.z + sBevel);', 'normal = normalize(normal + mat3(viewMatrix) * sWater);'); return r; }; }
    link(m, own);
    Object.assign(m.userData, { surface: id, tex: D.tex, avg: base.clone(), reflect: !!D.reflect, glass: special === 'glass', noShadow: special === 'glass' || special === 'water' || special === 'emissive' });
    this.adopt(m, () => this.make(id, D, p));
    return m;
  }

  screenFrom(m, p, glowK) {
    const t = typeof p.map === 'string' ? null : p.map;
    const s = new THREE.MeshStandardMaterial({ color: 0x080808, roughness: 0.15, emissive: 0xffffff, emissiveIntensity: glowK, emissiveMap: t });
    if (!t) this.tex.load(p.map, { srgb: true, repeat: false }).then(x => { s.emissiveMap = x; s.needsUpdate = true; }).catch(() => {});
    s.name = 'screen'; s.userData.surface = 'screen'; return s;
  }

  // Clones of library materials keep their treatment.
  adopt(m, remake) {
    this.all.add(m);
    m.addEventListener('dispose', () => this.all.delete(m));
    Object.defineProperty(m, 'clone', { configurable: true, value: function () {
      const c = remake(); c.color.copy(this.color); c.emissive.copy(this.emissive); c.emissiveIntensity = this.emissiveIntensity;
      c.opacity = this.opacity; c.side = this.side; c.vertexColors = this.vertexColors; c.userData.shared = false; delete c.userData.key;
      if (this.transparent && !c.transparent) { c.transparent = true; c.depthWrite = this.depthWrite; }
      return c;
    } });
  }

  uniforms(a) {
    const [imp, wx, wear, style, spec, broad] = a.K, V = (...v) => U(new THREE.Vector4(...v)), C3 = c => { const k = c.isColor ? c : color(c); return U(new THREE.Vector3(k.r, k.g, k.b)); };
    const dirt = a.dirt, w = a.wear;
    return {
      ...SHARED, hgH: U(a.h || FLAT_H),
      hgM0: V(a.k[0], a.k[1], a.relief, a.bump),
      hgM1: V(a.rough, a.mean, a.spread, a.recolor),
      hgM2: V(imp * a.imp * Math.min(1.5, 0.4 + 0.6 * Math.max(w, dirt)), wx * dirt, wear * w, style),
      hgM3: V(spec, broad, a.metalMap ? 1 : 0, a.cav),
      hgM4: V(a.seams?.[0] || 0, a.seams?.[1] || 0, a.wet, a.scatter),
      hgM5: V(a.trans, 0, a.glowTex || 0, a.local ? 1 : 0),
      hgM6: V(a.grimeScale, a.edgeW || EDGE_W[a.kind] || 0.012, a.dust, a.flakes || 0),
      hgAvg: C3(a.avg || new THREE.Color(1, 1, 1)), hgSssCol: C3(a.sssCol), hgWearCol: C3(a.wearCol || WEAR_COL[style]), hgDirtCol: C3(a.dirtCol || '#6e5e4c'),
    };
  }

  // R.treat
  treat(m, p = {}) {
    if (!m) return m;
    if (Array.isArray(m)) { m.forEach(x => this.treat(x, p)); return m; }
    const hook = p?.hook || linkOf(m)?.hook;
    p = { ...(m.userData.treat || {}), ...(p || {}) }; delete p.hook;
    m.userData.treat = p;
    if (!m.isMeshStandardMaterial) return m;
    const q = state.q, L = link(m);
    if (!L) return m;
    if (hook) L.hook = hook;
    if (p.rim !== undefined) { L.obj.value.x = num(p.rim, 0); L.rimSet = true; }
    if (p.kind === 'skin' || p.kind === 'character' || p.kind === 'hair' || p.kind === 'fur') L.obj.value.z = 1;
    else if (p.held !== undefined) L.obj.value.z = num(p.held, 0);
    if (m.userData.surface) { // a library surface: only adjust its levels
      const u = L.own?.uniforms; if (u) { if (p.wear !== undefined) u.hgM2.value.z = num(p.wear, 1) * 0.7; if (p.dirt !== undefined) u.hgM2.value.y = num(p.dirt, 1) * 0.6; }
      return m;
    }
    if (!q.tex && !hook) return m;
    const kind = kindOf(p.kind, m), K = KINDS[kind];
    const isChar = p.kind === 'skin' || p.kind === 'character' || p.kind === 'hair' || p.kind === 'fur';
    if (isChar && p.rim === undefined) { L.obj.value.x = 1; L.rimSet = true; }
    let relief = p.relief === true ? 0.01 : num(p.relief || 0, 0);
    // where height comes from
    let h = p.height || p.heightMap || p.displacement || null, hchan = p.channel || 'r';
    if (!h && relief > 0) {
      if (m.displacementMap) { h = m.displacementMap; m.displacementMap = null; m.needsUpdate = true; }
      else if (m.bumpMap) { h = m.bumpMap; m.bumpMap = null; m.needsUpdate = true; }
      else if (p.heightIn === 'alpha' || p.heightIn === 'a') { h = m.roughnessMap || m.aoMap; hchan = 'a'; }
      else if (m.aoMap) h = m.aoMap;
    }
    const sc = SCATTER[kind] || ['#ffe0c0', 0.5, 0.3];
    const scatter = num(p.scatter, p.kind === 'skin' || p.kind === 'foliage' || p.kind === 'lampshade' || p.kind === 'curtain' || p.kind === 'wax' ? sc[1] : 0);
    const trans = num(p.trans, scatter > 0 ? sc[2] * Math.min(1.5, scatter * 1.3) : 0);
    const wear = num(p.wear, isChar ? 0 : 0.6), dirt = num(p.dirt, isChar ? 0 : 0.6);
    const ref = m.map || m.normalMap || m.roughnessMap || (h && h.isTexture ? h : null);
    const uvSrc = m.map ? 'vMapUv' : m.normalMap ? 'vNormalMapUv' : m.roughnessMap ? 'vRoughnessMapUv' : 'uv';
    const usePom = RT.on.pom && q.pom > 0 && !!h && relief >= (q.detail <= 1 ? 0.015 : 0.002);
    const local = bool(p.local, isChar || kind === 'car');
    const u = this.uniforms({ k: [1, 1], relief, bump: 1, rough: 0, mean: 0, spread: 1, recolor: 0, K, kind, wear, dirt, imp: num(p.imperfections, isChar ? 0 : 1), cav: 0.6, wet: num(p.wet, kind === 'road' || kind === 'ground' ? 1 : 0),
      scatter, trans, sssCol: p.scatterColor || sc[0], local, grimeScale: num(p.grimeScale, local ? 2 : 1), edgeW: num(p.edgeWidth, 0), dust: num(p.dust, isChar ? 0 : 0.4 * K[1] * dirt + Math.max(0, dirt - 1) * 0.5),
      flakes: kind === 'car' ? num(p.flakes, m.metalness > 0.2 ? 1 : 0) : 0, wearCol: p.wearColor, dirtCol: p.dirtColor });
    if (hook?.uniforms) Object.assign(u, hook.uniforms);
    if (h) {
      if (typeof h === 'string') { const path = h; this.tex.load(path, { srgb: false, max: q.tex, flipY: ref ? ref.flipY : !p.gltf, repeat: true }).then(t => (u.hgH.value = t)).catch(e => console.warn('render: height map', e.message)); }
      else u.hgH.value = h;
    }
    const ageOn = !!q.tex && kind !== 'none' && !(isChar && !p.wear && !p.dirt);
    const edges = q.detail >= 1 && !isChar && ageOn && bool(p.edges, !hook && (usePom || wear > 0));
    const o = { lib: false, uniforms: u, pom: usePom, clip: usePom && q.clip && bool(p.clip, true), sss: scatter > 0 || trans > 0, flakes: kind === 'car' && q.detail >= 3, hchan, hasH: !!h, age: ageOn, uvSrc, sway: bool(p.sway, false), vdata: bool(p.vdata, false), hook,
      info: { mapping: 'uv', edges, prep: `uv|${edges}`, custom: true } };
    if (p.kind === 'glass' || kind === 'glass') { premul(m); if (m.opacity >= 1) m.opacity = 0.15; o.glass = true; o.age = false; o.out = GLASS_OUT; o.phys = 'material.diffuseContribution *= 0.05;'; }
    if (!ageOn && !o.sss && !o.pom && !o.glass && !o.vdata && !hook && !p.reflect) { link(m); return m; }
    link(m, build(o));
    this.all.add(m); m.addEventListener('dispose', () => this.all.delete(m));
    return m;
  }

  // Live adjustment of a treated material: R.tune(material, { wear, dirt, relief, rough })
  tune(m, p) {
    const u = linkOf(m)?.own?.uniforms; if (!u) return m;
    if (p.wear !== undefined) u.hgM2.value.z = p.wear;
    if (p.dirt !== undefined) { u.hgM2.value.y = p.dirt; u.hgM6.value.z = Math.max(0, p.dirt - 0.5) * 0.6; }
    if (p.dust !== undefined) u.hgM6.value.z = p.dust;
    if (p.relief !== undefined) u.hgM0.value.z = p.relief;
    if (p.rough !== undefined) u.hgM1.value.x = p.rough;
    if (p.bump !== undefined) u.hgM0.value.w = p.bump;
    return m;
  }

  refresh() { for (const m of this.all) m.needsUpdate = true; }

  trim(inUse) {
    const live = new Set(); for (const m of inUse) if (m.userData.tex) live.add(m.userData.tex);
    for (const [name, s] of this.sets) {
      if (live.has(name) || !s.loaded || s.used >= this.tex.epoch - 1) continue;
      for (const [k, m] of this.cache) if (m.userData.tex === name) { m.dispose(); this.cache.delete(k); }
      for (const t of [s.col, s.nor, s.h]) t.dispose();
      for (const [k, e] of this.tex.cache) if (e.tex === s.col || e.tex === s.nor || e.tex === s.h) this.tex.cache.delete(k);
      this.sets.delete(name);
    }
  }
  reset() { for (const m of this.cache.values()) m.dispose(); this.cache.clear(); for (const s of this.sets.values()) for (const t of [s.col, s.nor, s.h]) t.dispose(); this.sets.clear(); }
}
