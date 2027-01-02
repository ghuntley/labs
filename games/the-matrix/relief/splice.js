// Splices relief code into material shaders.
import * as THREE from '../vendor/three.module.min.js';
import { COMMON as MX_COMMON } from '../gfx/shaders.js';
import { TUNE } from './tuning.js';
import { f, COMMON_PARS, geoVert, geoFrag, pomPars, lightPars, SSS_SETUP } from './shaders.js';
import { finishPars, BUMP } from './finishglsl.js';

const inc = n => `#include <${n}>`;
const chunk = n => THREE.ShaderChunk[n];

// Maps that follow the parallax offset: [define, varying, texture, chunk]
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
export const NO_LIGHT = '#define MX_XSUN(L) 1.0\n#define MX_XLAMP(L, i) 1.0\n#define MX_XAFTER(L)\n';

// Only unpacks the normal, for tiers and materials without marching.
export function decodeOnly(fs) {
  if (fs.includes(inc('normal_fragment_maps'))) return fs.replace(inc('normal_fragment_maps'), () => chunk('normal_fragment_maps').replace('mapN.xy *= normalScale;', DECODE_Z));
  return fs.replace('mapN.xy *= normalScale;', DECODE_Z);
}

const before = (s, at, code) => s.replace(at, () => code + '\n' + at);
const after = (s, at, code) => s.replace(at, () => at + '\n' + code);
const MAIN = /void\s+main\s*\(\s*(void)?\s*\)\s*\{/;
const head = (s, code) => s.replace(MAIN, m => code + '\n' + m);
const body = (s, code) => s.replace(MAIN, m => m + '\n' + code + '\n');

export const usesLight = (T, o) => (o.pom && T.shadowSteps > 0) || !!o.sss;

// Inserts `code` ahead of the direct lighting, wherever the author left it.
function preLight(fs, code) {
  if (!code) return fs;
  if (fs.includes(inc('lights_fragment_begin'))) return before(fs, inc('lights_fragment_begin'), code);
  if (fs.includes(inc('lights_physical_fragment'))) return before(fs, inc('lights_physical_fragment'), code);
  return null;
}

function vertex(vs, o) {
  if (!o.geo) return vs;
  if (!MAIN.test(vs) || !vs.includes(inc('fog_vertex')) || !vs.includes(inc('project_vertex'))) return null;
  const g = geoVert(o);
  return after(head(vs, g.pars), inc('fog_vertex'), g.main);
}

function pars(T, o) {
  return MX_COMMON + COMMON_PARS + (o.geo ? geoFrag(o) : '') + (o.pom ? pomPars(T, TUNE, o) : '') + (o.finish ? finishPars(T, TUNE, o) : '') +
    (usesLight(T, o) ? lightPars(T, TUNE, o) : '') + '\n';
}

const START = 'vec3 rlP = -vViewPosition, rlQ0 = dFdx(rlP), rlQ1 = dFdy(rlP);\n';
const EDGES = 'rlE0 = dFdx(vRlA); rlE1 = dFdy(vRlA);';
// Frame the finish pattern is fixed to.
const FRAME = () => `vec3 rlL = vRlL, rlLx = dFdx(vRlL), rlLy = dFdy(vRlL), rlLn = cross(rlLx, rlLy);`;
const CURV = (n, a, b) => `{ vec3 nx = dFdx(${n}), ny = dFdy(${n}); rlCurv = (dot(nx, ${a}) + dot(ny, ${b})) / max(dot(${a}, ${a}) + dot(${b}, ${b}), 1e-10); }`;

function tail(fs, T, o, world) {
  let pre = '';
  if (o.pom && T.shadowSteps && T.lamps) pre += `rlLamps(${world});\n`;
  if (o.sss) pre += SSS_SETUP('diffuseColor.rgb');
  if (o.cut) pre += '\nif (rlGone) discard;';
  fs = preLight(fs, pre);
  if (fs && o.debug && fs.includes(inc('opaque_fragment'))) {
    const v = o.debug === 2 && o.pom ? 'vec3(rlHit * rlAmt, rlShK, rlAmt * 0.2)' : o.debug === 3 && o.geo ? 'vec3(1.0 - saturate(min(min(vRlA.x, vRlA.y), min(vRlA.z, vRlA.w)) * 20.0), 1.0 - saturate(vRlB.z), 1.0 - saturate(min(vRlB.x, vRlB.y) * 5.0)) * rlO.y' : o.finish ? 'rlDbg + 0.03' : 'vec3(0.1)';
    fs = before(fs, inc('opaque_fragment'), `outgoingLight = (${v}) / max(MX_EXPOSURE, 1e-3);`);
  }
  return fs;
}

// ------------------------------------------------------------------ library
function lib(fs, T, o) {
  if (!fs.includes('/*mx:uv*/') || !fs.includes('/*mx:surface*/')) return null;
  o = { ...o, lib: true, anti: T.level >= 2 };
  fs = head(fs, pars(T, o) + 'float rlFill = 0.0, rlCurv = 0.0, rlCover = 0.0;\n' + (o.sss ? '#undef mxSSS\n#define mxSSS 0.0\n' : ''));
  let code = START + (o.cut ? EDGES : '');
  if (o.finish) code += CURV('vMxN', 'dFdx(vMxW)', 'dFdy(vMxW)') + (o.anchor ? FRAME() : '');
  let surf = '';

  if (o.pom) {
    // Sampling moves ahead of the march so puddles can use the same noise.
    const noise = 'nz = texture(mxNoise, mxPl * 0.043 + 0.17).rgb;\nnz2 = texture(mxNoise, mxPl * 0.21 + 0.61).rgb;';
    const hasNoise = fs.includes(noise);
    const puddles = hasNoise && fs.includes('float lvl = (nz.b * 0.55 + nz.r * 0.25 + nz2.b * 0.2) + (mxH - 0.5) * 0.12;');
    if (hasNoise) fs = fs.replace(noise, 'nz = rlNz; nz2 = rlNz2;');
    code += `
vec2 rlDx = dFdx(tuv), rlDy = dFdy(tuv);
${hasNoise ? 'vec3 rlNz = texture(mxNoise, mxPl * 0.043 + 0.17).rgb, rlNz2 = texture(mxNoise, mxPl * 0.21 + 0.61).rgb;' : ''}
{
  vec3 D; float c;
  if (rlSetup(rlP, rlQ0, rlQ1, rlDx, rlDy, mat3(viewMatrix) * mxNw, D, c)) {
    ${o.anti ? `if (mxM[10].x > 0.5) {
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
      float over = lvl - cover - 0.025;
      // water stands in the joints just outside a puddle and covers the tops inside it
      rlCover = smoothstep(${f(-TUNE.puddleFill[0])}, ${f(TUNE.puddleFill[1])}, over) * gate;
      rlWater = rlLevel(rlCover);
      rlFill = gate;
    }` : ''}
    tuv += rlMarch(tuv, D, c);
    if (rlCover > 0.0) rlShK *= 1.0 - smoothstep(0.3, 0.9, rlCover);
  }
}`;
    fs = fs.replace('vec2 dx = dFdx(tuv), dy = dFdy(tuv);', 'vec2 dx = rlDx, dy = rlDy;');
    fs = fs.replace(/texture2D\((map|normalMap|roughnessMap), tuv\)/g, 'textureGrad($1, tuv, rlDx, rlDy)');
    if (puddles) {
      const at = 'mxPuddle = smoothstep(cover, cover + 0.05, 1.0 - lvl + 0.0) * smoothstep(0.85, 0.97, up) * smoothstep(0.2, 0.6, wet);';
      fs = fs.replace(at, `${at}
      if (rlFill > 0.0) { float hh = rlNorm(rlRaw(tuv, rlLod + 0.5)), band = 0.012 + (rlM[8].w - rlM[8].x) * 0.08; mxPuddle = mix(mxPuddle, max(smoothstep(-band, band, rlWater - hh), smoothstep(0.9, 1.0, rlCover)) * smoothstep(0.0, 0.04, rlCover) * rlFill, rlAmt); }`);
    }
  }
  fs = fs.replace('/*mx:uv*/', () => code);

  if (o.finish) {
    surf += `
{
  float cav = saturate((1.0 - mxAO - 0.08) * 2.0), top = 0.5;
  ${o.pom ? `if (rlM[7].w > 0.5 && rlG[3].y * rlO.z > 0.0 && mxDist < rlG[3].w) {
    float hh = rlAmt > 0.0 ? rlHit : rlNorm(rlRaw(tuv, 2.0));
    float rel = hh - rlM[1].w;
    cav = max(cav * 0.7, saturate(-rel * 2.2 - 0.1));
    top = saturate(0.5 + rel * 1.5);
  }` : ''}
  rlFinish(diffuseColor.rgb, roughnessFactor, metalnessFactor, vMxW, mxNw, ${o.anchor ? 'rlL, rlLn, rlLx, rlLy' : 'vMxW, mxNw, dFdx(vMxW), dFdy(vMxW)'}, mxDist, cav, top, rlCurv);
}`;
    // The library's own grime and wear step back where this layer takes over.
    const at = 'float grime = mxM[3].y, wear = mxM[3].w, wetM = mxM[3].z;';
    fs = fs.replace(at, `${at}
  { float k = saturate(rlG[3].y * rlO.z) * (1.0 - smoothstep(rlG[3].w * 0.6, rlG[3].w, mxDist)); grime *= mix(1.0, rlM[7].y, k * step(0.001, rlG[1].y)); wear *= mix(1.0, rlM[7].z, k * step(0.001, rlG[1].z)); }`);
    if (T.level >= 2) fs = before(fs, inc('clearcoat_normal_fragment_begin'), BUMP);
  }
  fs = fs.replace('/*mx:surface*/', () => surf);
  return tail(fs, T, o, 'vMxW');
}

// ------------------------------------------------------------------ custom
function custom(fs, T, o) {
  if (!fs.includes(inc('normal_fragment_begin')) || !fs.includes(inc('lights_pars_begin'))) return null;
  let init = START + (o.cut ? EDGES : '');
  if (o.pom) {
    if (!fs.includes(inc('uv_pars_fragment'))) return null;
    if (!fs.includes(inc('normal_fragment_maps')) && !fs.includes('mapN.xy *= normalScale;')) return null;
    const g = v => 'rl_' + v;
    let decl = '';
    for (const [d, v] of MAPS) decl += `#ifdef ${d}\nvec2 ${g(v)};\n#define ${v} ${g(v)}\n#endif\n`;
    fs = after(fs, inc('uv_pars_fragment'), decl + 'vec2 rlDx, rlDy;\nvec4 rlTex(sampler2D s, vec2 uv){ return textureGrad(s, uv, rlDx, rlDy); }');
    // Expand the stock chunks so they read with the gradients of the undisplaced surface.
    const done = new Set();
    for (const [, , , ch] of MAPS) {
      if (done.has(ch)) continue; done.add(ch);
      if (fs.includes(inc(ch))) fs = fs.replace(inc(ch), () => chunk(ch));
    }
    for (const [, v, tex] of MAPS) fs = fs.split(`texture2D( ${tex}, ${v} )`).join(`rlTex( ${tex}, ${v} )`);
    fs = fs.replace('mapN.xy *= normalScale;', DECODE_Z);
    fs = fs.replace(inc('normal_fragment_begin'), () => chunk('normal_fragment_begin').replace(/\bvNormalMapUv\b/, 'rlUv0') + '\n//rl:normal');
    init += `vec2 rlUv0 = vNormalMapUv;
rlDx = dFdx(rlUv0); rlDy = dFdy(rlUv0);
vec2 rlOff = vec2(0.0);
{ vec3 D; float c;
  #ifdef FLAT_SHADED
  vec3 ns = vec3(0.0, 0.0, 1.0);
  #else
  vec3 ns = vNormal;
  #endif
  if (rlSetup(rlP, rlQ0, rlQ1, rlDx, rlDy, ns, D, c)) rlOff = rlMarch(rlUv0, D, c); }
`;
    init = MAPS.map(([, v]) => `#undef ${v}`).join('\n') + '\n' + init + MAPS.map(([d, v]) => `#ifdef ${d}\n${g(v)} = ${v} + rlOff;\n#endif\n#define ${v} ${g(v)}`).join('\n');
    if (fs.includes(inc('lights_fragment_maps'))) fs = before(fs, inc('lights_fragment_maps'), 'mxAmb *= 1.0 - rlM[1].z * (1.0 - rlHit) * rlAmt;');
  } else {
    if (o.decode) fs = decodeOnly(fs);
    fs = after(fs, inc('normal_fragment_begin'), '//rl:normal');
  }
  fs = head(fs, pars(T, o) + 'float rlCurv = 0.0;\n');
  fs = body(fs, init);
  const W = '(cameraPosition + transpose(mat3(viewMatrix)) * rlP)';
  let at = '';
  if (o.finish) {
    at = `${CURV('nonPerturbedNormal', 'rlQ0', 'rlQ1')}${o.anchor ? FRAME() : ''}
if (rlG[3].y * rlO.z > 0.0 && rlM[2].x + rlM[2].y + rlM[2].z > 0.0) {
  mat3 toW = transpose(mat3(viewMatrix));
  float cav = 0.0, top = 0.5;
  #ifdef USE_AOMAP
  cav = saturate(((1.0 - texture2D(aoMap, vAoMapUv).r) * aoMapIntensity - 0.08) * 2.0);
  #endif
  ${o.pom ? `if (rlAmt > 0.0) { float rel = rlHit - rlM[1].w; cav = max(cav * 0.7, saturate(-rel * 2.2 - 0.1) * rlAmt); top = saturate(0.5 + rel * 1.5); }` : ''}
  vec3 fw = cameraPosition + toW * rlP, fn = toW * nonPerturbedNormal;
  rlFinish(diffuseColor.rgb, roughnessFactor, metalnessFactor, fw, fn, ${o.anchor ? 'rlL, rlLn, rlLx, rlLy' : 'fw, fn, toW * rlQ0, toW * rlQ1'}, length(rlP), cav, top, rlCurv);
}`;
    if (T.level >= 2) fs = before(fs, inc('clearcoat_normal_fragment_begin'), BUMP);
  }
  fs = fs.replace('//rl:normal', () => at);
  return tail(fs, T, o, W);
}

// o: {lib, pom, finish, sss, geo, cut, decode, debug}. Returns {vs, fs} or null when the shader
// lacks the places relief needs.
export function splice(vs, fs, T, o) {
  if (!MAIN.test(fs)) return null;
  o = { ...o, anchor: !!(o.geo && o.finish) };
  const v = vertex(vs, o); if (!v) return null;
  const out = o.lib ? lib(fs, T, o) : custom(fs, T, o);
  return out ? { vs: v, fs: out } : null;
}
