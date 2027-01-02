// Splices relief code into material shaders.
import * as THREE from '../vendor/three.module.min.js';
import { COMMON as MX_COMMON } from '../gfx/shaders.js';
import { TUNE } from './tuning.js';
import { f, COMMON_PARS, pomPars, lightPars } from './glsl.js';

const inc = n => `#include <${n}>`;
const chunk = n => THREE.ShaderChunk[n];

// Maps that follow the parallax offset: [define, varying, texture, chunk, material slot]
const MAPS = [
  ['USE_MAP', 'vMapUv', 'map', 'map_fragment'],
  ['USE_NORMALMAP', 'vNormalMapUv', 'normalMap', 'normal_fragment_maps'],
  ['USE_ROUGHNESSMAP', 'vRoughnessMapUv', 'roughnessMap', 'roughnessmap_fragment'],
  ['USE_METALNESSMAP', 'vMetalnessMapUv', 'metalnessMap', 'metalnessmap_fragment'],
  ['USE_AOMAP', 'vAoMapUv', 'aoMap', 'aomap_fragment'],
  ['USE_EMISSIVEMAP', 'vEmissiveMapUv', 'emissiveMap', 'emissivemap_fragment'],
  ['USE_ALPHAMAP', 'vAlphaMapUv', 'alphaMap', 'alphamap_fragment'],
  ['USE_CLEARCOATMAP', 'vClearcoatMapUv', 'clearcoatMap', 'lights_physical_fragment'],
  ['USE_CLEARCOAT_ROUGHNESSMAP', 'vClearcoatRoughnessMapUv', 'clearcoatRoughnessMap', 'lights_physical_fragment'],
  ['USE_CLEARCOAT_NORMALMAP', 'vClearcoatNormalMapUv', 'clearcoatNormalMap', 'clearcoat_normal_fragment_maps'],
  ['USE_SPECULAR_COLORMAP', 'vSpecularColorMapUv', 'specularColorMap', 'lights_physical_fragment'],
  ['USE_SPECULAR_INTENSITYMAP', 'vSpecularIntensityMapUv', 'specularIntensityMap', 'lights_physical_fragment'],
  ['USE_SHEEN_COLORMAP', 'vSheenColorMapUv', 'sheenColorMap', 'lights_physical_fragment'],
  ['USE_SHEEN_ROUGHNESSMAP', 'vSheenRoughnessMapUv', 'sheenRoughnessMap', 'lights_physical_fragment'],
];

export const DECODE_Z = 'mapN.z = sqrt(max(1.0 - dot(mapN.xy, mapN.xy), 0.05));\nmapN.xy *= normalScale;';

// Only unpacks the normal, for tiers and materials without marching.
export function decodeOnly(fs) {
  if (fs.includes(inc('normal_fragment_maps'))) return fs.replace(inc('normal_fragment_maps'), chunk('normal_fragment_maps').replace('mapN.xy *= normalScale;', DECODE_Z));
  return fs.replace('mapN.xy *= normalScale;', DECODE_Z);
}

const before = (s, at, code) => s.replace(at, () => code + '\n' + at);
const after = (s, at, code) => s.replace(at, () => at + '\n' + code);
const MAIN = /void\s+main\s*\(\s*(void)?\s*\)\s*\{/;
const head = (s, code) => s.replace(MAIN, m => code + '\n' + m);

function addLight(fs, T) {
  if (!T.shadowSteps) return fs;
  const anchor = fs.includes(inc('lights_fragment_begin')) ? inc('lights_fragment_begin') : null;
  fs = head(fs, lightPars(T) + '\n#ifndef MX_XAFTER\n#define MX_XAFTER(L)\n#endif');
  if (T.lamps) {
    const call = 'rlLamps(cameraPosition + transpose(mat3(viewMatrix)) * (-vViewPosition));';
    if (anchor) fs = before(fs, anchor, call);
    else if (fs.includes(inc('lights_physical_fragment'))) fs = after(fs, inc('lights_physical_fragment'), call);
  }
  return fs;
}

export function patchLib(fs, T) {
  if (!fs.includes('/*mx:uv*/') || !MAIN.test(fs)) return null;
  const anti = T.level >= 2;
  fs = head(fs, COMMON_PARS + (anti ? '#define RL_ANTI\n' : '') + pomPars(T, TUNE) + 'float rlFill = 0.0;');
  // Sampling moves ahead of the march so puddles can use the same noise.
  const noise = 'nz = texture(mxNoise, mxPl * 0.043 + 0.17).rgb;\nnz2 = texture(mxNoise, mxPl * 0.21 + 0.61).rgb;';
  const hasNoise = fs.includes(noise);
  const puddles = hasNoise && fs.includes('float lvl = (nz.b * 0.55 + nz.r * 0.25 + nz2.b * 0.2) + (mxH - 0.5) * 0.12;');
  if (hasNoise) fs = fs.replace(noise, 'nz = rlNz; nz2 = rlNz2;');
  const code = `
vec2 rlDx = dFdx(tuv), rlDy = dFdy(tuv);
${hasNoise ? 'vec3 rlNz = texture(mxNoise, mxPl * 0.043 + 0.17).rgb, rlNz2 = texture(mxNoise, mxPl * 0.21 + 0.61).rgb;' : ''}
{
  vec3 rlP = -vViewPosition, q0 = dFdx(rlP), q1 = dFdy(rlP), D; float c, dist;
  if (rlSetup(rlP, q0, q1, rlDx, rlDy, D, c, dist)) {
    ${anti ? `if (mxM[10].x > 0.5) {
      float k = textureLod(mxNoise, tuv * 0.11, 0.0).r * 6.0;
      float ia = floor(k), fr = fract(k);
      vec2 oa = mxH22(vec2(ia, 1.7)), ob = mxH22(vec2(ia + 1.0, 1.7));
      mat2 ra = mat2(1.0), rb = mat2(1.0);
      if (mxM[10].x > 1.5) {
        float aa = floor(oa.x * 4.0) * 1.5707963, ab = floor(ob.x * 4.0) * 1.5707963;
        ra = mat2(cos(aa), sin(aa), -sin(aa), cos(aa)); rb = mat2(cos(ab), sin(ab), -sin(ab), cos(ab));
      }
      float bl = smoothstep(0.25, 0.75, fr);
      if (bl > 0.5) { rlRa = rb; rlOa = ob; rlRb = ra; rlOb = oa; rlBl = 1.0 - bl; } else { rlRa = ra; rlOa = oa; rlRb = rb; rlOb = ob; rlBl = bl; }
      if (rlBl < 0.04) rlBl = 0.0;
    }` : ''}
    ${puddles ? `float wet = max(mxM[3].z, MX_TIME.y * mxM[9].w);
    if (wet > 0.001 && mxNw.y > 0.85) {
      float lvl = 1.0 - (rlNz.b * 0.55 + rlNz.r * 0.25 + rlNz2.b * 0.2), cover = mix(0.8, 0.6, wet) - mxM[8].z;
      float gate = smoothstep(0.85, 0.97, mxNw.y) * smoothstep(0.2, 0.6, wet);
      rlWater = clamp((0.5 + (lvl - cover - 0.025) / ${f(TUNE.puddleFill)}) * gate, 0.0, 1.0);
      rlFill = gate;
    }` : ''}
    tuv += rlMarch(tuv, D, c);
    if (rlWater > 0.0) rlShK *= 1.0 - smoothstep(0.3, 0.9, rlWater);
  }
}`;
  fs = fs.replace('/*mx:uv*/', () => code);
  fs = fs.replace('vec2 dx = dFdx(tuv), dy = dFdy(tuv);', 'vec2 dx = rlDx, dy = rlDy;');
  fs = fs.replace(/texture2D\((map|normalMap|roughnessMap), tuv\)/g, 'textureGrad($1, tuv, rlDx, rlDy)');
  if (puddles) {
    fs = fs.replace('mxPuddle = smoothstep(cover, cover + 0.05, 1.0 - lvl + 0.0) * smoothstep(0.85, 0.97, up) * smoothstep(0.2, 0.6, wet);',
      `mxPuddle = smoothstep(cover, cover + 0.05, 1.0 - lvl + 0.0) * smoothstep(0.85, 0.97, up) * smoothstep(0.2, 0.6, wet);
      if (rlFill > 0.0) { float hh = clamp((mxH - rlM[0].z) * rlM[0].y, 0.0, 1.0); mxPuddle = mix(mxPuddle, smoothstep(-0.03, 0.05, rlWater - hh) * step(0.001, rlWater) * rlFill, rlAmt); }`);
  }
  return addLight(fs, T);
}

export function patchCustom(fs, T) {
  if (!fs.includes(inc('uv_pars_fragment')) || !fs.includes(inc('normal_fragment_begin')) || !MAIN.test(fs) || !fs.includes(inc('lights_pars_begin'))) return null;
  if (!fs.includes(inc('normal_fragment_maps')) && !fs.includes('mapN.xy *= normalScale;')) return null;
  const g = v => 'rl_' + v;
  let decl = '';
  for (const [d, v] of MAPS) decl += `#ifdef ${d}\nvec2 ${g(v)};\n#define ${v} ${g(v)}\n#endif\n`;
  fs = after(fs, inc('uv_pars_fragment'), decl + 'vec2 rlDx, rlDy;\nvec4 rlTex(sampler2D s, vec2 uv){ return textureGrad(s, uv, rlDx, rlDy); }');
  fs = head(fs, MX_COMMON + COMMON_PARS + pomPars(T, TUNE));

  // Expand the stock chunks so they read with the gradients of the undisplaced surface.
  const done = new Set();
  for (const [, , , ch] of MAPS) {
    if (done.has(ch)) continue; done.add(ch);
    if (fs.includes(inc(ch))) fs = fs.replace(inc(ch), () => chunk(ch));
  }
  for (const [, v, tex] of MAPS) fs = fs.split(`texture2D( ${tex}, ${v} )`).join(`rlTex( ${tex}, ${v} )`);
  fs = fs.replace('mapN.xy *= normalScale;', DECODE_Z);
  fs = fs.replace(inc('normal_fragment_begin'), () => chunk('normal_fragment_begin').replace(/\bvNormalMapUv\b/, 'rlUv0'));

  let init = 'vec2 rlUv0 = vNormalMapUv;\nrlDx = dFdx(rlUv0); rlDy = dFdy(rlUv0);\nvec2 rlOff = vec2(0.0);\n' +
    '{ vec3 rlP = -vViewPosition, q0 = dFdx(rlP), q1 = dFdy(rlP), D; float c, dist;\n  if (rlSetup(rlP, q0, q1, rlDx, rlDy, D, c, dist)) rlOff = rlMarch(rlUv0, D, c); }\n';
  init = MAPS.map(([d, v]) => `#undef ${v}`).join('\n') + '\n' + init + MAPS.map(([d, v]) => `#ifdef ${d}\n${g(v)} = ${v} + rlOff;\n#endif\n#define ${v} ${g(v)}`).join('\n');
  fs = fs.replace(MAIN, m => m + '\n' + init);
  if (fs.includes(inc('lights_fragment_maps'))) fs = before(fs, inc('lights_fragment_maps'), 'mxAmb *= 1.0 - rlM[1].z * (1.0 - rlHit) * rlAmt;');
  return addLight(fs, T);
}
