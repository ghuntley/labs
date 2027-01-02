// Injects baked light into built-in three.js materials (r170 and later), after any patch the host applied.
import * as THREE from '../../three.gl.js';
import { VOLUME_GLSL, COMMON_GLSL } from './glsl.js';

const MODELS = { physical: ['Physical', 'PhysicalMaterial'], lambert: ['Lambert', 'LambertMaterial'], phong: ['BlinnPhong', 'BlinnPhongMaterial'], toon: ['Toon', 'ToonMaterial'] };
export const patchable = m => !!(m && (m.isMeshStandardMaterial || m.isMeshLambertMaterial || m.isMeshPhongMaterial || m.isMeshToonMaterial) && !m.isNodeMaterial);

const VERT_PARS = o => `
varying vec3 vKlWorld;
${o.mode === 'map' ? `attribute vec2 ${o.uv}; varying vec2 vKlUv;` : ''}
${o.mode === 'vertex' || o.hybrid ? `attribute vec4 bakeLight; varying vec4 vKlLight; ${o.dir ? 'attribute vec3 bakeDir; varying vec3 vKlDir;' : ''}` : ''}`;
const VERT = o => `
{ vec4 klW = vec4(transformed, 1.0);
#ifdef USE_BATCHING
  klW = batchingMatrix * klW;
#endif
#ifdef USE_INSTANCING
  klW = instanceMatrix * klW;
#endif
  vKlWorld = (modelMatrix * klW).xyz; }
${o.mode === 'map' ? `vKlUv = ${o.uv};` : ''}
${o.mode === 'vertex' || o.hybrid ? `vKlLight = bakeLight; ${o.dir ? 'vKlDir = bakeDir;' : ''}` : ''}`;

function fragPars(o, model, mat) {
  const std = model === 'Physical';
  return /* glsl */`
varying vec3 vKlWorld;
uniform vec4 klK;      // x gain, y host ambient kept, z host local diffuse kept, w host local specular kept
uniform vec4 klK2;     // x env level (0 = measure), y reflection gain, z directional strength, w baked specular
uniform vec4 klSun;    // xyz toward the sun, w: 0 ignore, 1 baked only without shadow maps, 2 always
uniform vec4 klK3;     // x translucency, y max reflection boost, z mix, w debug
${COMMON_GLSL}
${o.mode === 'map' ? `uniform sampler2D klMap; uniform sampler2D klDirMap; uniform float klScale; varying vec2 vKlUv;` : ''}
${o.mode === 'vertex' || o.hybrid ? `varying vec4 vKlLight; ${o.dir ? 'varying vec3 vKlDir;' : ''}` : ''}
${o.mode === 'volume' ? (o.occ ? '#define KL_OCC\n' : '') + (o.cheap ? '#define KL_CHEAP\n' : '') + VOLUME_GLSL : ''}
${o.mode === 'sample' ? (o.cheap ? '#define KL_CHEAP\n' : '') + VOLUME_GLSL + `uniform vec3 klSH[4]; uniform vec3 klKeyD[4]; uniform vec3 klKeyC[4]; uniform vec4 klS; // x sun, y spec, z keys` : ''}

float klSunV = 1.0; float klLocal = 1.0; float klMix = 1.0;
void klDirect(const in IncidentLight l, const in vec3 p, const in vec3 n, const in vec3 v, const in vec3 cn, const in ${mat} m, inout ReflectedLight r) {
  IncidentLight q = l;
  vec3 sunV = (viewMatrix * vec4(klSun.xyz, 0.0)).xyz;
  if (klSun.w > 0.5 && dot(l.direction, sunV) > 0.995) {
    #if defined(USE_SHADOWMAP) && (NUM_DIR_LIGHT_SHADOWS > 0)
      if (klSun.w > 1.5) q.color *= klSunV;
    #else
      q.color *= klSunV;
    #endif
    RE_Direct_${model}(q, p, n, v, cn, m, r);
    return;
  }
  vec3 d0 = r.directDiffuse, s0 = r.directSpecular;
  RE_Direct_${model}(q, p, n, v, cn, m, r);
  r.directDiffuse = d0 + (r.directDiffuse - d0) * mix(1.0, klK.z, klMix);
  r.directSpecular = s0 + (r.directSpecular - s0) * mix(1.0, klK.w * klLocal, klMix);
}
#undef RE_Direct
#define RE_Direct klDirect
${std ? `#if defined(RE_Direct_RectArea) && NUM_RECT_AREA_LIGHTS > 0
void klRect(const in RectAreaLight l, const in vec3 p, const in vec3 n, const in vec3 v, const in vec3 cn, const in PhysicalMaterial m, inout ReflectedLight r) {
  vec3 d0 = r.directDiffuse; RE_Direct_RectArea_Physical(l, p, n, v, cn, m, r); r.directDiffuse = d0 + (r.directDiffuse - d0) * mix(1.0, klK.z, klMix);
}
#undef RE_Direct_RectArea
#define RE_Direct_RectArea klRect
#endif` : ''}
`;
}

// Runs before direct lighting: fetches the baked terms.
function fetch(o) {
  let s = `
vec3 klE = vec3(0.0), klD = vec3(0.0), klN = klToWorld(normal), klNg = klToWorld(nonPerturbedNormal), klAmb = vec3(0.0);
klMix = klK3.z;
`;
  if (o.mode === 'map') s += `
klE = ${o.enc === 'sqrt' ? 'texture2D(klMap, vKlUv).rgb; klE *= klE * klScale;' : o.enc === 'linear' ? 'texture2D(klMap, vKlUv).rgb * klScale;' : '(exp2(texture2D(klMap, vKlUv).rgb * 14.0) - 1.0) * (klScale / 256.0);'}
${o.dir || o.sun ? `{ vec4 t = texture2D(klDirMap, vKlUv); ${o.dir ? 'klD = t.rgb * 2.0 - 1.0;' : ''} ${o.sun ? 'klSunV = t.a;' : ''} }` : ''}
${o.hybrid ? `if (vKlUv.x < 0.0) { klE = vKlLight.rgb; ${o.dir ? 'klD = vKlDir;' : ''} ${o.sun ? 'klSunV = vKlLight.a;' : ''} }` : ''}`;
  if (o.mode === 'vertex') s += `klE = vKlLight.rgb; ${o.dir ? 'klD = vKlDir;' : ''} ${o.sun ? 'klSunV = vKlLight.a;' : ''}`;
  if (o.mode === 'map' || o.mode === 'vertex') s += `
klE *= klK.x; klAmb = klE;
${o.dir ? `{ // let the normal map catch the dominant direction; 1 where the normal is unperturbed
  float a = max(dot(klN, klD) * 0.5 + 0.5, 0.0), b = max(dot(klNg, klD) * 0.5 + 0.5, 0.25);
  klE *= mix(1.0, clamp(a / b, 0.3, 2.2), klK2.z); }` : ''}`;
  if (o.mode === 'volume') s += `
KlSH klS4 = klAt(vKlWorld, klNg);
klE = klEval(klS4, klN); klAmb = klS4.c0; klSunV = klS4.sun;
klD = vec3(klLum(klS4.cx), klLum(klS4.cy), klLum(klS4.cz)) / max(2.0 * klLum(klS4.c0), 1e-5);`;
  if (o.mode === 'sample') s += `
KlSH klS4; klS4.c0 = klSH[0]; klS4.cx = klSH[1]; klS4.cy = klSH[2]; klS4.cz = klSH[3]; klS4.sky = 1.0; klS4.sun = klS.x;
klE = klEval(klS4, klN); klAmb = klS4.c0; klSunV = klS.x;`;
  if (o.mode !== 'sample') s += `
klLocal = clamp(klLum(klAmb) / max(klK2.x * 0.5, 1e-4), 0.0, 1.5);`;
  return s + '\n';
}

function apply(o, model, legacy) {
  const std = model === 'Physical';
  const host = legacy && std ? '(irradiance + iblIrradiance)' : 'irradiance';
  let s = `{
vec3 klHost = ${host};
`;
  if (o.trans) s += o.mode === 'volume' || o.mode === 'sample' ? `klE += klEval(klS4, -klN) * klK3.x;\n` : `klE += klAmb * klK3.x * (0.5 - 0.5 * dot(klNg, klD));\n`;
  s += `irradiance = mix(klHost, klE + klHost * klK.y, klMix);
${legacy && std ? 'iblIrradiance = vec3(0.0);' : ''}
`;
  if (o.mode === 'sample') s += `
for (int i = 0; i < 4; i++) { if (float(i) >= klS.z) break;
  IncidentLight kl; kl.color = klKeyC[i]; kl.direction = klToView(klKeyD[i]); kl.visible = true;
  RE_Direct_${model}(kl, geometryPosition, geometryNormal, geometryViewDir, geometryClearcoatNormal, material, reflectedLight); }
`;
  if (std) {
    s += `
#if defined(USE_ENVMAP)
  vec3 klEnvE = getIBLIrradiance(geometryNormal);
#else
  vec3 klEnvE = klHost;
#endif
  float klEnvL = klLum(klEnvE);
  vec3 klR = reflect(-klToWorld(geometryViewDir), klN);
  ${o.mode === 'volume' || o.mode === 'sample' ? 'vec3 klFill = klEval(klS4, normalize(mix(klR, klN, material.roughness * material.roughness))) * RECIPROCAL_PI;'
      : 'vec3 klFill = klAmb * RECIPROCAL_PI * clamp(1.0 + 1.5 * (dot(klR, klD) - dot(klNg, klD)), 0.4, 2.5);'}
  vec3 klRad = klFill; float klNorm = 1.0;
#if defined(USE_ENVMAP)
  ${legacy ? '' : 'vec3 klHemi = getIndirectLightRadiance(reflect(-geometryViewDir, radianceNormal), radianceNormal, material.roughness);'}
  vec3 klIbl = ${legacy ? 'radiance' : 'max(radiance - klHemi, vec3(0.0))'};
  ${o.mode === 'sample' ? 'klNorm = klS.y;' : `klNorm = clamp(klLum(klAmb) / max(klEnvL, 1e-4), ${o.ownEnv ? '0.2' : '0.0'}, klK3.y);`}
  klRad = klIbl * klNorm;
  // rough reflections take on the local light, which knows about nearby occluders
  klRad = mix(klRad, klFill, smoothstep(${o.ownEnv ? '0.5, 1.0' : '0.35, 0.9'}, material.roughness) * ${o.ownEnv ? '0.6' : '0.7'});
#endif
  radiance = mix(radiance, klRad * klK2.y, klMix);
#ifdef USE_CLEARCOAT
  clearcoatRadiance = mix(clearcoatRadiance, klEnvL > 0.0 ? clearcoatRadiance * klNorm : klFill, klMix);
#endif
`;
    if (o.spec && o.mode !== 'sample') s += `
  float klLen = length(klD);
  if (klLen > 0.05 && klK2.w > 0.0) {
    vec3 L = klD / klLen; float share = clamp(klLen * 1.6 - 0.5, 0.0, 1.0), nl = dot(klNg, L);
    IncidentLight kl; kl.direction = klToView(L); kl.visible = true;
    // grazing dominant light is mostly broad fill, so hold the lobe back there
    kl.color = klAmb / max(nl, 0.5) * share * smoothstep(0.05, 0.4, nl) * klK2.w * klMix;
    PhysicalMaterial km = material; km.roughness = clamp(max(material.roughness, 0.8 - klLen * 0.55), 0.25, 1.0);
    ReflectedLight kr = ReflectedLight(vec3(0.0), vec3(0.0), vec3(0.0), vec3(0.0));
    RE_Direct_Physical(kl, geometryPosition, geometryNormal, geometryViewDir, geometryClearcoatNormal, km, kr);
    reflectedLight.indirectSpecular += min(kr.directSpecular, klAmb * 1.5);
  }`;
  }
  return s + '\n}\n';
}

const DEBUG = `
if (klK3.w > 0.5) { reflectedLight.directDiffuse = vec3(0.0); reflectedLight.directSpecular = vec3(0.0); reflectedLight.indirectSpecular = vec3(0.0);
  reflectedLight.indirectDiffuse = klK3.w < 1.5 ? klE * RECIPROCAL_PI : klK3.w < 2.5 ? klD * 0.5 + 0.5 : vec3(klSunV); }
`;

function inject(sh, o, chunks) {
  let f = sh.fragmentShader, v = sh.vertexShader;
  const pm = f.match(/#include <lights_(physical|lambert|phong|toon)_pars_fragment>/);
  let kind = pm?.[1], anchor = pm?.[0];
  if (!pm) {
    const d = f.match(/#define RE_Direct\s+RE_Direct_(\w+)/); if (!d) return false;
    kind = Object.keys(MODELS).find(k => MODELS[k][0] === d[1]); anchor = null;
    if (!kind) return false;
  }
  if (!f.includes('#include <lights_fragment_end>') || !v.includes('#include <project_vertex>')) return false;
  const [model, mat] = MODELS[kind];
  const legacy = /iblIrradiance/.test(chunks.lights_fragment_begin);
  const pars = fragPars(o, model, mat);
  if (anchor) f = f.replace(anchor, anchor + '\n' + pars);
  else {
    // the host inlined the lighting chunk: go after its last RE_ define
    const all = [...f.matchAll(/#define RE_\w+[^\n]*\n/g)].pop(), at = all.index + all[0].length;
    f = f.slice(0, at) + pars + f.slice(at);
  }
  // fetch right after the normal is final
  const pre = ['#include <lights_physical_fragment>', '#include <lights_lambert_fragment>', '#include <lights_phong_fragment>', '#include <lights_toon_fragment>', '#include <lights_fragment_begin>'].find(a => f.includes(a));
  let at = pre ? f.indexOf(pre) : f.search(/vec3\s+geometryPosition\s*=/);
  if (at < 0) return false;
  f = f.slice(0, at) + fetch(o) + f.slice(at);
  // 'early' lets light the host adds after lights_fragment_maps (its own reflections) survive
  if (o.early && f.includes('#include <lights_fragment_maps>')) {
    f = f.replace('#include <lights_fragment_maps>', '#include <lights_fragment_maps>\n' + apply(o, model, legacy));
    if (o.debug) f = f.replace('#include <lights_fragment_end>', '#include <lights_fragment_end>\n' + DEBUG);
  } else f = f.replace('#include <lights_fragment_end>', apply(o, model, legacy) + '#include <lights_fragment_end>\n' + (o.debug ? DEBUG : ''));
  if (o.ao !== undefined && o.ao < 1 && f.includes('#include <aomap_fragment>'))
    f = f.replace('#include <aomap_fragment>', chunks.aomap_fragment.replace('* aoMapIntensity', `* aoMapIntensity * ${o.ao.toFixed(2)}`));
  v = v.replace('#include <common>', '#include <common>\n' + VERT_PARS(o)).replace('#include <project_vertex>', '#include <project_vertex>\n' + VERT(o));
  sh.fragmentShader = f; sh.vertexShader = v;
  return true;
}

const state = new WeakMap();
export const isPatched = m => state.has(m);
export const patchOf = m => state.get(m);

// o: { mode:'map'|'vertex'|'volume'|'sample', uv, dir, sun, occ, cheap, spec, trans, ownEnv, ao, debug, hook }
export function patch(m, o, uniforms) {
  o = { uv: 'uv1', ...o };
  const key = '|kl:' + [o.mode, o.uv, o.dir, o.sun, o.occ, o.cheap, o.spec, o.trans, o.ownEnv, o.ao, o.debug, o.hookKey, o.hybrid, o.early, o.enc].join(',');
  const was = state.get(m);
  if (was && was.key === key && was.uniforms.klK === uniforms.klK && o.mode !== 'sample') {
    // same program: only the textures and numbers change
    for (const k in uniforms) if (was.uniforms[k] && was.uniforms[k] !== uniforms[k]) was.uniforms[k].value = uniforms[k].value;
    return was;
  }
  if (was) unpatch(m);
  const prev = m.onBeforeCompile, prevKey = m.customProgramCacheKey, own = Object.prototype.hasOwnProperty.call(m, 'onBeforeCompile'), ownKey = Object.prototype.hasOwnProperty.call(m, 'customProgramCacheKey');
  const rec = { prev, prevKey, own, ownKey, o, uniforms, ok: null, key };
  m.onBeforeCompile = function (sh, renderer) {
    prev.call(this, sh, renderer);
    Object.assign(sh.uniforms, uniforms);
    rec.ok = inject(sh, o, o.chunks || THREE.ShaderChunk);
    if (rec.ok) o.hook?.(sh, m);
  };
  m.customProgramCacheKey = function () { return (ownKey ? prevKey.call(this) : prev.toString()) + key; };
  state.set(m, rec); m.needsUpdate = true;
  return rec;
}

export function unpatch(m) {
  const r = state.get(m); if (!r) return;
  if (r.own) m.onBeforeCompile = r.prev; else delete m.onBeforeCompile;
  if (r.ownKey) m.customProgramCacheKey = r.prevKey; else delete m.customProgramCacheKey;
  state.delete(m); m.needsUpdate = true;
}

// A copy that keeps the host's shader patch.
export function cloneMaterial(m) {
  const r = state.get(m), ud = m.userData; m.userData = {};
  let c; try { c = m.clone(); } finally { m.userData = ud; }
  c.userData = { ...ud };
  c.onBeforeCompile = r ? r.prev : m.onBeforeCompile;
  c.customProgramCacheKey = r ? (r.ownKey ? r.prevKey : function () { return r.prev.toString(); }) : (Object.prototype.hasOwnProperty.call(m, 'customProgramCacheKey') ? m.customProgramCacheKey : function () { return m.onBeforeCompile.toString(); });
  if (m.defines) c.defines = { ...m.defines };
  return c;
}
