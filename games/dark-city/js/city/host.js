// Adapter between the city and the renderer. Everything that touches R.material,
// R.extend or the shape of the renderer's shaders lives here.
import * as THREE from '../vendor/three.js';

const inc = n => `#include <${n}>`;

// Inline one level of includes so that declarations can be found by name.
function inline(src, names) {
  for (const n of names) if (src.includes(inc(n)) && THREE.ShaderChunk[n] !== undefined) src = src.replace(inc(n), () => THREE.ShaderChunk[n]);
  return src;
}
function inlineAll(src) {
  for (let i = 0; i < 4 && src.includes('#include <'); i++) src = src.replace(/#include <(\w+)>/g, (m, n) => THREE.ShaderChunk[n] ?? m);
  return src;
}
const MAIN = /void\s+main\s*\(\s*(void)?\s*\)\s*\{/;

function beforeMain(src, code) { return src.replace(MAIN, m => `${code}\n${m}`); }
function startMain(src, code) { return src.replace(MAIN, m => `${m}\n${code}\n`); }
function insertBefore(src, re, code) {
  const m = re.exec(src); if (!m) return null;
  return src.slice(0, m.index) + code + '\n' + src.slice(m.index);
}
function insertAfter(src, re, code) {
  const m = re.exec(src); if (!m) return null;
  const i = m.index + m[0].length;
  return src.slice(0, i) + '\n' + code + '\n' + src.slice(i);
}

// hooks.vertex: GLSL run at the top of main() that fills `cyPos` and `cyNor` (object space).
// hooks.vhead / hooks.fhead: declarations.
// hooks.surface: GLSL run just before lighting. May assign diffuseColor, roughnessFactor,
//   metalnessFactor, normal, totalEmissiveRadiance. `CY_PBR` is defined when roughness exists.
// hooks.light: GLSL run after lighting with reflectedLight and totalEmissiveRadiance in scope.
// hooks.output: GLSL run on gl_FragColor before fog.
export function inject(shader, hooks) {
  Object.assign(shader.uniforms, hooks.uniforms || {});
  const ok = { v: !hooks.vertex, f: !hooks.surface };
  let v = shader.vertexShader, f = shader.fragmentShader;
  const defs = hooks.defines || '';
  if (hooks.vhead || hooks.vertex) {
    v = inline(v, ['begin_vertex', 'beginnormal_vertex', 'project_vertex']);
    v = beforeMain(v, `${defs}\nvec3 cyPos; vec3 cyNor;\n${hooks.vhead || ''}`);
    if (hooks.vertex) {
      v = startMain(v, `cyPos = position;\n#ifdef CY_HASNORMAL\ncyNor = normal;\n#else\ncyNor = vec3(0.0, 1.0, 0.0);\n#endif\n${hooks.vertex}`);
      const a = insertAfter(v, /vec3\s+transformed\s*=[^;]*;/, 'transformed = cyPos;');
      if (a) { v = a; ok.v = true; }
      const b = insertAfter(v, /vec3\s+objectNormal\s*=[^;]*;/, 'objectNormal = cyNor;');
      if (b) v = b;
      else v = v.replace(/#include <defaultnormal_vertex>/, 'objectNormal = cyNor;\n#include <defaultnormal_vertex>');
    }
    if (hooks.vafter) v = insertAfter(v, /gl_Position\s*=[^;]*;/, hooks.vafter) || v;
  }
  if (hooks.fhead || hooks.surface || hooks.light || hooks.output) {
    f = inline(f, ['lights_physical_fragment', 'lights_lambert_fragment', 'lights_phong_fragment', 'lights_toon_fragment', 'roughnessmap_fragment', 'metalnessmap_fragment', 'lights_fragment_begin']);
    const pbr = /float\s+roughnessFactor/.test(f) && /float\s+metalnessFactor/.test(f);
    const lit = /ReflectedLight\s+reflectedLight/.test(f);
    f = beforeMain(f, `${defs}\n${pbr ? '#define CY_PBR' : ''}\n${lit ? '#define CY_LIT' : ''}\n${hooks.fhead || ''}`);
    if (hooks.fstart) f = startMain(f, hooks.fstart);
    if (hooks.surface) {
      let r = null;
      for (const re of [/(Physical|Lambert|BlinnPhong|Toon)Material\s+material\s*;/, /vec3\s+geometryPosition\s*=/, /#include <lights_fragment_begin>/]) { r = insertBefore(f, re, hooks.surface); if (r) break; }
      if (r) { f = r; ok.f = true; }
    }
    if (hooks.light && lit) {
      let r = null;
      for (const re of [/vec3\s+totalDiffuse\s*=/, /vec3\s+outgoingLight\s*=/]) { r = insertBefore(f, re, hooks.light); if (r) break; }
      if (r) f = r;
    }
    if (hooks.pre) f = insertBefore(f, /#include <opaque_fragment>/, hooks.pre) || f;
    if (hooks.output) {
      f = inline(f, ['opaque_fragment']);
      f = insertBefore(f, /#include <tonemapping_fragment>|#include <fog_fragment>/, hooks.output) || f;
    }
  }
  shader.vertexShader = v; shader.fragmentShader = f;
  hooks.ok = ok.v && ok.f;
  return shader;
}
export { inlineAll };

// True while the renderer is the bare placeholder (flat colours, no geometry helpers).
export function isBare(R) {
  if (R.__cityBare !== undefined) return R.__cityBare;
  let bare = false;
  try {
    const m = R.material('brick');
    bare = !R.geo && !m.map && m.onBeforeCompile === THREE.Material.prototype.onBeforeCompile;
  } catch { bare = true; }
  try { Object.defineProperty(R, '__cityBare', { value: bare, configurable: true }); } catch {}
  return bare;
}

let serial = 0;

// Dry run of a material's shader patch, to learn whether the city's code found its place.
function lands(m, hooks) {
  try {
    if (m.isShaderMaterial) return false;
    const lib = THREE.ShaderLib[m.isMeshLambertMaterial ? 'lambert' : m.isMeshBasicMaterial ? 'basic' : 'physical'];
    const sh = { uniforms: THREE.UniformsUtils.clone(lib.uniforms), vertexShader: lib.vertexShader, fragmentShader: lib.fragmentShader, defines: {} };
    hooks.ok = undefined; m.onBeforeCompile(sh, null);
    return hooks.ok === true;
  } catch { return false; }
}

// A lit material carrying the city's shader code.
// The host is a standard material handed to R.extend so that it receives the renderer's lighting.
export function hostMaterial(R, key, hooks, o = {}) {
  const fn = s => { inject(s, hooks); };
  const k = `city:${key}`;
  const params = { color: 0xffffff, roughness: 0.8, metalness: 0, ...(o.params || {}) };
  const make = () => {
    if (o.lambert) { const { roughness, metalness, ...rest } = o.params || {}; return new THREE.MeshLambertMaterial({ color: 0xffffff, ...rest }); }
    return o.physical ? new THREE.MeshPhysicalMaterial(params) : new THREE.MeshStandardMaterial(params);
  };
  let m = null;
  if (!isBare(R) && R.extend && !o.raw) {
    try {
      // keys are unique per material: two views must not be handed one another's uniforms
      m = R.extend(make(), `${k}#${uid()}`, fn);
      if (m && !lands(m, hooks)) { console.warn('city: renderer shader not understood, using a plain host'); m = null; }
    } catch (e) { console.warn('city: R.extend failed, using a plain host', e); m = null; }
  }
  if (!m) { m = make(); m.onBeforeCompile = fn; m.customProgramCacheKey = () => k; m.userData.plainHost = true; }
  else m.userData.hosted = true;
  if (o.side !== undefined) m.side = o.side;
  if (o.params) for (const q of ['transparent', 'depthWrite', 'blending', 'polygonOffset', 'polygonOffsetFactor', 'polygonOffsetUnits', 'alphaTest']) if (o.params[q] !== undefined) m[q] = o.params[q];
  m.userData.city = key;
  m.name = k;
  return m;
}

// Extend a library material, keeping its own look. Never mutates the shared original.
export function extendLib(R, id, opts, key, hooks) {
  const fn = s => inject(s, hooks);
  const k = `city:${key}`;
  let base = R.material(id, opts);
  if (isBare(R) || !R.extend) {
    const m = base.clone(); m.onBeforeCompile = fn; m.customProgramCacheKey = () => k; return m;
  }
  try { return R.extend(base, k, fn); } catch (e) { console.warn('city: R.extend failed', e); return base; }
}

export function depthMaterials(key, hooks) {
  const h = { vhead: hooks.vhead, vertex: hooks.vertex, uniforms: hooks.uniforms, defines: (hooks.defines || '') + '\n#define CY_DEPTH', fhead: hooks.depthHead, fstart: hooks.depthClip };
  const d = new THREE.MeshDepthMaterial({ depthPacking: THREE.RGBADepthPacking });
  const p = new THREE.MeshDistanceMaterial();
  for (const m of [d, p]) { m.onBeforeCompile = s => inject(s, h); m.customProgramCacheKey = () => `citydepth:${key}`; }
  return [d, p];
}

export const uid = () => ++serial;

// Library material or a flat stand-in.
export function lib(R, id, o) {
  try { return R.material(id, o || {}); } catch { return new THREE.MeshStandardMaterial({ color: o?.color ?? 0x777777 }); }
}

export function setting(R, k) { const v = R.settings?.[k]; return v === undefined ? 1 : +v; }
