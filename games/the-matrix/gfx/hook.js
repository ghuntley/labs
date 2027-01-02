// Attaches the shared lighting uniforms and defines to every built-in material as it is drawn.
import * as THREE from '../vendor/three.module.min.js';
import { G, installChunks } from './shaders.js';

const HOOK = Symbol('mxHook');
const MAPS = ['map', 'normalMap', 'roughnessMap', 'metalnessMap', 'aoMap', 'emissiveMap', 'alphaMap', 'lightMap', 'bumpMap', 'clearcoatMap', 'clearcoatNormalMap', 'clearcoatRoughnessMap', 'sheenColorMap', 'sheenRoughnessMap', 'specularMap', 'specularIntensityMap', 'specularColorMap', 'transmissionMap', 'thicknessMap', 'iridescenceMap', 'anisotropyMap'];

export function createGlobals() {
  const data = new Float32Array(G.COUNT * 4);
  const U = {
    mxG: { value: data }, mxLights: { value: null }, mxGI: { value: null }, mxNoise: { value: null },
    mxRefl: { value: null }, mxReflMat: { value: new THREE.Matrix4() }, mxHist: { value: null }, mxPrevVP: { value: new THREE.Matrix4() },
  };
  const set = (i, x = 0, y = 0, z = 0, w = 0) => { const o = i * 4; data[o] = x; data[o + 1] = y; data[o + 2] = z; data[o + 3] = w; };
  const setC = (i, c, w = 0, k = 1) => set(i, c.r * k, c.g * k, c.b * k, w);
  const get = i => data.subarray(i * 4, i * 4 + 4);
  return { U, data, set, setC, get };
}

function isCharacter(o) {
  if (o.isSkinnedMesh) return true;
  let top = o;
  for (let p = o; p; p = p.parent) {
    const u = p.userData;
    if (u && (u.character !== undefined || u.mxChar !== undefined)) return !!(u.character ?? u.mxChar);
    if (p.isBone) return true;
    if (p.parent && p.parent.isScene) { top = p; break; }
    top = p;
  }
  if (top.name && top.name.startsWith('set:')) return false;
  if (top.__mxChar === undefined || top.__mxN !== top.children.length) {
    let found = false;
    const look = (n, d) => { for (const c of n.children) { if (c.isBone || c.isSkinnedMesh) { found = true; return; } if (d < 3) look(c, d + 1); if (found) return; } };
    look(top, 0); top.__mxChar = found; top.__mxN = top.children.length;
  }
  return top.__mxChar;
}

export function installHook(renderer, globals, lib) {
  installChunks();
  const state = { q: null, key: '', hooked: new Set(), onDraw: null };
  const base = THREE.Material.prototype;

  function definesFor(m, h) {
    const q = state.q, d = { ...(m.defines || {}) };
    for (const k in d) if (k.startsWith('MX')) delete d[k];
    d.MX = ''; d.MX_Q = q.detail; d.MX_TAPS = Math.max(1, q.shadowTaps);
    if (m.blending === THREE.AdditiveBlending) d.MX_ADDITIVE = '';
    if (h.lit) {
      if (h.char) d.MX_CHAR = '';
      if (m.lightMap) d.MX_BAKED = '';
      if (m.userData.sunBaked) d.MX_SUNBAKED = '';
      if (m.envMap) d.MX_OWNENV = '';
      if (m.isMeshStandardMaterial) {
        let used = 2 + q.cascades + q.spotShadows + 1;
        for (const k of MAPS) if (m[k]) used++;
        const room = renderer.capabilities.maxTextures - used - (h.char ? 3 : 1);
        if (!h.char && q.refl && room > 1) d.MX_REFL = '';
        if (!h.char && q.ssr && room > 2 && (m.userData.mx ? m.userData.mx.glossy : (m.roughness < 0.45 || m.roughnessMap))) d.MX_SSR = q.ssr;
      }
    }
    if (m.userData.mx && lib) lib.defines(m, d, q);
    m.defines = d;
  }

  function hook(m, obj) {
    let h = m[HOOK];
    if (h && m.onBeforeCompile === h.fn && h.key === state.key) return h;
    const lit = !!(m.isMeshStandardMaterial || m.isMeshLambertMaterial || m.isMeshPhongMaterial || m.isMeshToonMaterial);
    if (!h) {
      if (m.isShaderMaterial || m.isRawShaderMaterial || m.userData?.noMx || !(lit || m.isMeshBasicMaterial || m.isPointsMaterial || m.isSpriteMaterial || m.isLineBasicMaterial || m.isMeshMatcapMaterial)) { m[HOOK] = { skip: true }; return m[HOOK]; }
      h = m[HOOK] = { lit, char: false, inner: null, innerKey: null };
      h.char = lit && !m.userData.mx ? (m.userData.character ?? isCharacter(obj)) : !!m.userData.character;
      if (h.char && obj.isMesh && obj.receiveShadow === false && m.userData.receiveShadow !== false) obj.receiveShadow = true;
    }
    if (m.onBeforeCompile !== h.fn) {
      // first sight, or the owner replaced onBeforeCompile after we hooked it
      h.inner = m.onBeforeCompile !== base.onBeforeCompile ? m.onBeforeCompile : null;
      if (m.customProgramCacheKey !== h.keyFn) h.innerKey = m.customProgramCacheKey !== base.customProgramCacheKey ? m.customProgramCacheKey : null;
      h.innerStr = h.inner ? h.inner.toString() : '';
    }
    h.fn = function (shader, r) {
      if (h.busy || shader.mxDone) return;
      h.busy = true;
      try { if (h.inner) h.inner.call(this, shader, r); } finally { h.busy = false; }
      shader.mxDone = true;
      Object.assign(shader.uniforms, globals.U);
      if (this.userData.mx && lib) lib.compile(this, shader, state.q);
    };
    h.keyFn = function () { if (h.kbusy) return ''; h.kbusy = true; let k; try { k = h.innerKey ? h.innerKey.call(this) : h.innerStr; } finally { h.kbusy = false; } return k + '|mx' + state.key + (this.userData.mx && lib ? lib.key(this) : ''); };
    m.onBeforeCompile = h.fn; m.customProgramCacheKey = h.keyFn;
    h.key = state.key;
    definesFor(m, h);
    m.needsUpdate = true;
    if (!state.hooked.has(m)) { state.hooked.add(m); m.addEventListener('dispose', () => state.hooked.delete(m)); }
    return h;
  }

  const draw = renderer.renderBufferDirect;
  renderer.renderBufferDirect = function (camera, scene, geometry, material, object, group) {
    let h = material[HOOK];
    if (h === undefined || (!h.skip && (h.key !== state.key || material.onBeforeCompile !== h.fn))) h = hook(material, object);
    if (!h.skip) {
      if (h.char && !object.receiveShadow && material.userData.receiveShadow !== false) object.receiveShadow = true;
      if (material.userData.mx !== undefined && lib) {
        lib.rebind(material);
        // three.js uploads geometry before this call, so a late swap takes effect next frame
        if (object.__mxFit !== geometry) { lib.fitGeometry(material, object); object.__mxFit = object.geometry; }
      }
    }
    return draw.call(this, camera, scene, geometry, material, object, group);
  };
  const pre = root => { root.updateMatrixWorld(true); root.traverse(o => {
    const m = o.material; if (!m) return;
    if (Array.isArray(m)) m.forEach(x => x && !(x[HOOK]?.skip) && hook(x, o));
    else if (!m[HOOK]?.skip) { hook(m, o); if (m.userData.mx && lib) { lib.fitGeometry(m, o); o.__mxFit = o.geometry; } }
  }); };
  const compile = renderer.compile;
  renderer.compile = function (scene, camera, target) { pre(scene); return compile.call(this, scene, camera, target); };

  return {
    state, hook, pre,
    refresh(m) { const h = m[HOOK]; if (h && !h.skip) { definesFor(m, h); m.needsUpdate = true; } },
    setQuality(q) { state.q = q; state.key = q.tier; },
  };
}
