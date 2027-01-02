// Adapter between the city and the renderer. Everything that touches R.material,
// R.extend or the shape of the renderer's shaders lives here.
import * as THREE from '../vendor/three.js';

const inc = n => `#include <${n}>`;
const MAIN = /void\s+main\s*\(\s*(void)?\s*\)\s*\{/;
const beforeMain = (src, code) => src.replace(MAIN, m => `${code}\n${m}`);
const startMain = (src, code) => src.replace(MAIN, m => `${m}\n${code}\n`);
function insert(src, re, code, after) {
  let i, n;
  if (typeof re === 'string') { i = src.indexOf(re); n = re.length; if (i < 0) return null; }
  else { const m = re.exec(src); if (!m) return null; i = m.index; n = m[0].length; }
  if (after) i += n;
  return src.slice(0, i) + '\n' + code + '\n' + src.slice(i);
}
function first(src, list, code, after) { for (const re of list) { const r = insert(src, re, code, after); if (r) return r; } return null; }

// hooks.vhead / fhead: declarations.
// hooks.vertex: runs at the top of main() and fills cyPos and cyNor (object space).
// hooks.vafter: runs once gl_Position is known.
// hooks.surface: runs just before lighting; may assign diffuseColor, roughnessFactor, metalnessFactor, normal, totalEmissiveRadiance.
//   CY_PBR is defined when roughness exists, CY_GFX when the renderer's own state (gAO, gRimK, gWetK, gCav) exists.
// hooks.post: runs right after the physical material is set up.
// hooks.light: runs after lighting, with reflectedLight in scope.
export function inject(shader, hooks) {
  Object.assign(shader.uniforms, hooks.uniforms || {});
  let v = shader.vertexShader, f = shader.fragmentShader, ok = true;
  const gfx = ['gAO', 'gRimK', 'gWetK', 'gCav'].every(n => new RegExp(`float\\s+${n}\\b`).test(f));
  const refl = gfx && /vec3\s+gRefl\s*\(/.test(f);
  const defs = (hooks.defines || '') + (gfx ? '\n#define CY_GFX' : '') + (refl ? '\n#define CY_GREF' : '') + '\n';
  if (hooks.vhead || hooks.vertex || hooks.vafter) {
    v = beforeMain(v, `${defs}vec3 cyPos; vec3 cyNor;\n${hooks.vhead || ''}`);
    if (hooks.vertex) {
      v = startMain(v, `cyPos = vec3(position);\n#ifdef CY_HASNORMAL\ncyNor = normal;\n#else\ncyNor = vec3(0.0, 1.0, 0.0);\n#endif\n${hooks.vertex}`);
      const a = first(v, [inc('begin_vertex'), /vec3\s+transformed\s*=[^;]*;/], 'transformed = cyPos;', true);
      if (a) v = a; else ok = false;
      const b = first(v, [inc('beginnormal_vertex'), /vec3\s+objectNormal\s*=[^;]*;/], 'objectNormal = cyNor;', true);
      if (b) v = b;
    }
    if (hooks.vafter) v = first(v, [inc('project_vertex'), /gl_Position\s*=[^;]*;/], hooks.vafter, true) || v;
  }
  if ((hooks.fhead || hooks.surface || hooks.light || hooks.fstart || hooks.output) && !shader.shadowPass) {
    const std = f.includes(inc('lights_physical_fragment'));
    const pbr = (std || /float\s+roughnessFactor/.test(f)) && (f.includes(inc('metalnessmap_fragment')) || /float\s+metalnessFactor/.test(f));
    const lit = /ReflectedLight\s+reflectedLight/.test(f);
    f = beforeMain(f, `${defs}${pbr ? '#define CY_PBR\n' : ''}${lit ? '#define CY_LIT\n' : ''}${hooks.fhead || ''}`);
    if (hooks.fstart) f = startMain(f, hooks.fstart);
    if (hooks.surface) {
      const r = first(f, [inc('lights_physical_fragment'), inc('lights_lambert_fragment'), inc('lights_phong_fragment'), /(Physical|Lambert|BlinnPhong)Material\s+material\s*;/, inc('lights_fragment_begin')], hooks.surface, false);
      if (r) f = r; else ok = false;
    }
    if (hooks.post && std) f = insert(f, inc('lights_physical_fragment'), hooks.post, true);
    if (hooks.light && lit) f = first(f, [/vec3\s+totalDiffuse\s*=/, /vec3\s+outgoingLight\s*=/], hooks.light, false) || f;
    if (hooks.pre) f = insert(f, inc('opaque_fragment'), hooks.pre, false) || f;
    if (hooks.output) f = first(f, [inc('tonemapping_fragment'), inc('fog_fragment')], hooks.output, false) || f;
  }
  shader.vertexShader = v; shader.fragmentShader = f;
  hooks.ok = ok;
  return shader;
}

// True while the renderer is the bare placeholder.
export function isBare(R) {
  if (R.__cityBare !== undefined) return R.__cityBare;
  let bare = false;
  try { const m = R.material('brick'); bare = !R.geo && !m.map && m.onBeforeCompile === THREE.Material.prototype.onBeforeCompile; } catch { bare = true; }
  try { Object.defineProperty(R, '__cityBare', { value: bare, configurable: true }); } catch {}
  return bare;
}

let serial = 0;
export const uid = () => ++serial;

function lands(m, hooks) {
  try {
    if (m.isShaderMaterial) return false;
    const L = THREE.ShaderLib[m.isMeshLambertMaterial ? 'lambert' : m.isMeshBasicMaterial ? 'basic' : 'physical'];
    const sh = { uniforms: THREE.UniformsUtils.clone(L.uniforms), vertexShader: L.vertexShader, fragmentShader: L.fragmentShader, defines: {} };
    hooks.ok = undefined; m.onBeforeCompile(sh, null);
    return hooks.ok === true;
  } catch (e) { console.warn('city:', e); return false; }
}

// A lit material carrying the city's shader code, lit by the renderer when it can be.
// o.reflect keeps the renderer's planar reflection; o.units is how many samplers the hooks add.
export function hostMaterial(R, key, hooks, o = {}) {
  const fn = s => { inject(s, hooks); };
  const k = `city:${key}`;
  const make = () => {
    if (o.lambert) { const { roughness, metalness, ...rest } = o.params || {}; return new THREE.MeshLambertMaterial({ color: 0xffffff, ...rest }); }
    const p = { color: 0xffffff, roughness: 0.8, metalness: 0, ...(o.params || {}) };
    return o.physical ? new THREE.MeshPhysicalMaterial(p) : new THREE.MeshStandardMaterial(p);
  };
  let m = null;
  if (!isBare(R) && R.extend && !o.raw) {
    try {
      const known = !!R.glsl?.lights; // that renderer patches in place and never shares by key
      m = R.extend(make(), known ? k : `${k}#${uid()}`, fn, { kind: 'none', rim: 0, reserve: o.units ?? 6, lite: !o.reflect, shadow: !!o.shadow, ...(o.ext || {}) });
      if (m && !lands(m, hooks)) { console.warn('city: renderer shader not understood, using a plain host'); m = null; }
    } catch (e) { console.warn('city: R.extend failed, using a plain host', e); m = null; }
  }
  if (!m) { m = make(); m.onBeforeCompile = fn; m.customProgramCacheKey = () => k; m.userData.plainHost = true; }
  else m.userData.hosted = true;
  if (o.side !== undefined) m.side = o.side;
  m.userData.city = key; m.name = k;
  return m;
}

// Extend a library material, keeping its own look. Null when the renderer cannot.
export function extendLib(R, id, opts, key, hooks, o = {}) {
  if (isBare(R) || !R.extend) return null;
  try {
    const m = R.extend(R.material(id, opts), `city:${key}`, s => { inject(s, hooks); }, { shadow: false, ...o });
    return m && lands(m, hooks) ? m : null;
  } catch (e) { console.warn('city: R.extend failed', e); return null; }
}

export function depthMaterials(key, hooks) {
  const h = { vhead: hooks.vhead, vertex: hooks.vertex, uniforms: hooks.uniforms, defines: (hooks.defines || '') + '\n#define CY_DEPTH', fhead: hooks.depthHead, fstart: hooks.depthClip };
  const d = new THREE.MeshDepthMaterial({ depthPacking: THREE.RGBADepthPacking }), p = new THREE.MeshDistanceMaterial();
  for (const m of [d, p]) { m.onBeforeCompile = s => { inject(s, h); }; m.customProgramCacheKey = () => `citydepth:${key}`; }
  return [d, p];
}

export function lib(R, id, o) {
  try { return R.material(id, o || {}); } catch { return new THREE.MeshStandardMaterial({ color: o?.color ?? 0x777777 }); }
}

export function setting(R, k) { const v = R.settings?.[k]; return v === undefined ? 1 : +v; }

// What the renderer's look says about night and rain, when it says anything.
export function lookState(R) {
  const s = R.shared || {};
  if (s.uNight && s.uWet && !isBare(R)) return { night: s.uNight.value, wet: s.uWet.value, rain: s.uRain?.value || 0, fog: s.uFogCol?.value, amb: s.uAmbCol?.value };
  return null;
}
