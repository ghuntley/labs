// Attaches the shared lighting uniforms and defines to every built-in material as it is drawn.
import * as THREE from '../vendor/three.module.min.js';
import { G, SH_TILES, SH_STRIDE, COMMON, installChunks } from './shaders.js';
import { classify, patchCard, cardSize, CARD } from './cards.js';
import { bridgeProbe, bridgeSkin, bridgeHair } from './skinbridge.js';
import { closeupKind, closeupKey, patchCloseup, overlaid } from './closeup.js';
import { useHair, wantsHair } from './hair.js';

const HOOK = Symbol('mxHook');
const MAPS = ['map', 'normalMap', 'roughnessMap', 'metalnessMap', 'aoMap', 'emissiveMap', 'alphaMap', 'lightMap', 'bumpMap', 'clearcoatMap', 'clearcoatNormalMap', 'clearcoatRoughnessMap', 'sheenColorMap', 'sheenRoughnessMap', 'specularMap', 'specularIntensityMap', 'specularColorMap', 'transmissionMap', 'thicknessMap', 'iridescenceMap', 'anisotropyMap'];

export function createGlobals() {
  const data = new Float32Array(G.COUNT * 4);
  const U = {
    mxG: { value: data }, mxSh: { value: new Float32Array(SH_TILES * SH_STRIDE * 4) }, mxShadow: { value: null }, mxLights: { value: null }, mxGI: { value: null }, mxNoise: { value: null },
    mxRefl: { value: null }, mxReflMat: { value: new THREE.Matrix4() }, mxHist: { value: null }, mxDepth: { value: null }, mxPrevVP: { value: new THREE.Matrix4() }, mxExposure: { value: 1 }
  };
  const set = (i, x = 0, y = 0, z = 0, w = 0) => { const o = i * 4; data[o] = x; data[o + 1] = y; data[o + 2] = z; data[o + 3] = w; };
  const setC = (i, c, w = 0, k = 1) => set(i, c.r * k, c.g * k, c.b * k, w);
  const get = i => data.subarray(i * 4, i * 4 + 4);
  return { U, data, set, setC, get };
}

export function isCharacter(o) {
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
  const state = { track: null, trackCam: null, around: null, q: null, key: '', gen: 0, target: null, scene: null, kept: [], units: 0 };
  const base = THREE.Material.prototype;

  function definesFor(m, h) {
    if (h.card) return;
    const q = state.q, d = { ...(m.defines || {}) };
    for (const k in d) if (k.startsWith('MX')) delete d[k];
    d.MX = '';
    if (q.detail === 0) { d.MX_LITE = ''; if (state.ll && h.lit) d.MX_LLIGHTS = ''; }
    if (q.ldr) d.MX_LDR = '';
    if (m.blending === THREE.AdditiveBlending) d.MX_ADDITIVE = '';
    if (h.lit) {
      if (q.detail > 0) d.MX_Q = Math.min(q.detail, 3);
      if (q.shadows > 0) { d.MX_SHADOW = ''; d.MX_TAPS = Math.max(1, q.shadowTaps); }
      if (m.lightMap) d.MX_BAKED = '';
      // coverage spread over frames: asked for, or on characters
      const dith = m.userData.dither ?? m.userData.coverage;
      if (q.taa && m.alphaTest > 0 && (dith || (dith === undefined && h.char))) d.MX_DITHER = (typeof dith === 'number' ? dith : 0.5).toFixed(3);
      if (m.userData.sunBaked) d.MX_SUNBAKED = '';
      h.close = 0; h.closeKey = '';
      if (m.userData.strands || m.userData.hair) d.MX_HAIRMAT = '';
      if (q.closeup && q.taa && state.closeup) {
        h.close = closeupKind(m);
        if (h.close) { d.MX_CLOSEUP = h.close; h.closeKey = closeupKey(m); } else if (h.char) d.MX_FINECHAR = '';
      }
      if (m.envMap) { d.MX_OWNENV = ''; if (m.envMap.isPMREMTexture && !m.userData.exactEnv) d.MX_FITENV = ''; }
      if (m.isMeshStandardMaterial) {
        let used = 5;
        for (const k of MAPS) if (m[k]) used++;
        const room = (state.units || renderer.capabilities.maxTextures) - used - (h.inner ? 5 : 1);
        // Characters never take planar or traced reflections; leaving them out keeps their programs small.
        if (!h.char && q.refl && room > 1) d.MX_REFL = '';
        if (!h.char && q.ssr && room > 2) d.MX_SSR = q.ssr;
      }
    }
    if (m.userData.mx && lib) lib.defines(m, d, q);
    if (h.lit) { state.ext?.defines?.(m, d, q, h); state.bake?.defines?.(m, d, q, h); }
    m.defines = d;
  }

  function hook(m, obj) {
    let h = m[HOOK];
    if (h && m.onBeforeCompile === h.fn && h.key === state.key) return h;
    const lit = !!(m.isMeshStandardMaterial || m.isMeshLambertMaterial || m.isMeshPhongMaterial || m.isMeshToonMaterial);
    if (!h) {
      const card = state.cards !== false ? classify(m, obj) : 0;
      if (card) {
        h = m[HOOK] = { lit: false, char: false, inner: null, innerKey: null, card, size: cardSize(obj) };
        if (m.side === THREE.DoubleSide) m.forceSinglePass = true;
      } else if (m.isShaderMaterial || m.isRawShaderMaterial || m.userData?.noMx || !(lit || m.isMeshBasicMaterial || m.isPointsMaterial || m.isSpriteMaterial || m.isLineBasicMaterial || m.isMeshMatcapMaterial)) { m[HOOK] = { skip: true }; return m[HOOK]; }
      else {
        // `fn`, `inner`, `innerKey` and `innerStr` are read by acts/finale/view/portrait.js to slip in under this wrapper.
        h = m[HOOK] = { lit, char: false, inner: null, innerKey: null };
        h.force = m.userData.character;
        h.obj = m.userData.charLimits === false ? FREE : CHAR;
        h.char = lit && (h.force ?? (!m.userData.mx && isCharacter(obj)));
      }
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
      if (h.card) { patchCard(shader, h.card, this, globals, state.q.detail > 0 && h.card !== CARD.glow, h.size); return; }
      Object.assign(shader.uniforms, globals.U);
      // A material that brings its own BRDF (skin, hair) gets it for clustered lights too.
      if (h.inner && this.isMeshStandardMaterial && !shader.fragmentShader.includes('#include <lights_physical_pars_fragment>')) {
        // the first release's skin wraps diffuse light widely; the shot key firms that up more
        const wrap = shader.fragmentShader.includes('sc / (1.0 + w * 0.5)');
        shader.fragmentShader = '#define MX_OWNBRDF\n' + (wrap ? '#define MX_WRAPSKIN\n' : '') + (shader.fragmentShader.includes('vec3 cThrough(vec3 L, vec3 V, vec3 N, float thin)') && shader.fragmentShader.includes('vec3 cThru = vec3(0.0)') && shader.fragmentShader.includes('float cThin = 0.0') ? '#define MX_THINSKIN\n' : '') + shader.fragmentShader;
      }
      // stand-in reflections some materials add without an environment map must follow the scene's level
      if (state.q.detail === 0 && h.inner && shader.fragmentShader.includes('vec3 cEnv(vec3 r, float rough){')) shader.fragmentShader = shader.fragmentShader.replace('vec3 cEnv(vec3 r, float rough){', `${COMMON}\nvec3 cEnv0(vec3 r, float rough);\nvec3 cEnv(vec3 r, float rough){ return cEnv0(r, rough) * min(mxG[${G.AMB0}].rgb * 0.6, vec3(1.0)); }\nvec3 cEnv0(vec3 r, float rough){`);
      if (h.inner && h.lit) shader.fragmentShader = carrySunPatch(shader.fragmentShader);
      if (h.inner && h.lit && state.q.detail > 0 && shader.vertexShader.includes('#define C_PROBE')) {
        const v = bridgeProbe(shader.vertexShader);
        if (v !== shader.vertexShader) { shader.vertexShader = v; shader.fragmentShader = bridgeSkin(shader.fragmentShader); }
      }
      if (h.inner && /\b(mxCover|mxDither|MX_TAA|MX_LODBIAS)\b/.test(shader.fragmentShader)) shader.fragmentShader = COMMON + shader.fragmentShader;
      if (h.inner && h.lit && state.q.taa) shader.fragmentShader = bridgeHair(shader.fragmentShader);
      if (this.userData.mx && lib) lib.compile(this, shader, state.q);
      if (h.lit) { state.ext?.compile?.(this, shader, state.q, h); state.bake?.compile?.(this, shader, state.q, h); }
      if (h.lit && state.q.taa) shader.fragmentShader = biasTextures(shader.fragmentShader);
      if (h.inner && wantsHair(shader)) useHair(shader);
      if (h.close) patchCloseup(shader, h.close, this);
    };
    h.keyFn = function () { if (h.kbusy) return ''; h.kbusy = true; let k; try { k = h.innerKey ? h.innerKey.call(this) : h.innerStr; } finally { h.kbusy = false; } return k + '|mx' + state.key + (h.card ? 'c' + h.card : '') + (h.closeKey || '') + (this.userData.mx && lib ? lib.key(this) : '') + (h.lit && state.ext?.key ? state.ext.key(this) : '') + (h.lit && state.bake?.key ? state.bake.key(this) : ''); };
    m.onBeforeCompile = h.fn; m.customProgramCacheKey = h.keyFn;
    h.key = state.key;
    definesFor(m, h);
    m.needsUpdate = true;
    return m[HOOK];
  }

  // Per-draw vec4, written straight to the bound program.
  const gl = renderer.getContext(), KEEP = [0, 1, 1, 0], CHAR = [0, 1, 1, 1], FREE = [0, 1, 1, 2];
  let slots = new WeakMap(), want = null;
  function wrapState() {
    const st = renderer.state; if (st.__mx) return; st.__mx = true;
    const use = st.useProgram;
    st.useProgram = function (prog) {
      const changed = use.call(this, prog);
      if (want !== null && prog) {
        let s = slots.get(prog);
        if (s === undefined) slots.set(prog, (s = { loc: gl.getUniformLocation(prog, 'mxObj'), v: null }));
        if (s.loc !== null && s.v !== want) { gl.uniform4f(s.loc, want[0], want[1], want[2], want[3]); s.v = want; }
      }
      return changed;
    };
  }
  wrapState();

  // three.js destroys a program with its last material. Hold on to recent ones so the next set
  // or the next character does not compile them again.
  let seen = 0;
  function retain() {
    const list = renderer.info.programs; if (!list || list.length === seen) return;
    for (const p of list) if (!p.__mxKept && p.cacheKey.includes('|mx')) { p.__mxKept = true; p.usedTimes++; state.kept.push(p); }
    const cap = state.q?.handheld ? 80 : 160;
    while (state.kept.length > cap) state.kept.shift().usedTimes--;
    seen = list.length;
  }

  const draw = renderer.renderBufferDirect;
  const hooked = function (camera, scene, geometry, material, object, group) {
    const track = state.track !== null && camera === state.trackCam ? state.track : null;
    let h = material[HOOK];
    if (h === undefined || (!h.skip && (h.key !== state.key || material.onBeforeCompile !== h.fn))) {
      // materials living in somebody else's offscreen scene keep stock lighting
      if (h === undefined && state.scene && scene !== state.scene) return draw.call(this, camera, scene, geometry, material, object, group);
      h = hook(material, object);
    }
    if (!h.skip && h.lit) {
      if (state.ext?.draw) geometry = state.ext.draw(material, object, geometry) || geometry;
      if (state.bake?.draw) geometry = state.bake.draw(material, object, geometry) || geometry;
      if (material.userData.mx !== undefined && lib) {
        lib.rebind(material);
        want = h.force ? h.obj : object.isSkinnedMesh ? KEEP : lib.uvMode(material, geometry);
      } else {
        let c = h.force;
        if (c === undefined) { c = object.__mxC; if (c === undefined || object.__mxP !== object.parent) { c = object.__mxC = isCharacter(object); object.__mxP = object.parent; } }
        if (c && !object.receiveShadow && material.userData.receiveShadow !== false) object.receiveShadow = true;
        want = c ? h.obj : KEEP;
      }
      if (track !== null) track.note(geometry, material, object, group);
      if (h.close && state.closeup.active && !material.transparent && !(material.defines.C_FX && overlaid(material))) {
        if (state.closeup.enter(h.close)) {
          try { draw.call(this, camera, scene, geometry, material, object, group); } finally { state.closeup.leave(); }
          want = null; return;
        }
      }
      draw.call(this, camera, scene, geometry, material, object, group);
      want = null; return;
    }
    if (h.card && h.card !== CARD.glow) state.wantDepth?.();
    else if (track !== null && !h.card) track.note(geometry, material, object, group);
    return draw.call(this, camera, scene, geometry, material, object, group);
  };
  // `state.around` may adjust single draws during shadow and reflection passes.
  renderer.renderBufferDirect = function (camera, scene, geometry, material, object, group) {
    return state.around ? state.around(hooked, this, camera, scene, geometry, material, object, group) : hooked.call(this, camera, scene, geometry, material, object, group);
  };
  const pre = root => root.traverse(o => { const m = o.material; if (!m) return; if (Array.isArray(m)) m.forEach(x => x && !(x[HOOK]?.skip) && hook(x, o)); else if (!m[HOOK]?.skip) hook(m, o); });
  const rekey = () => { if (state.q) state.key = state.q.tier + (state.q.detail ? '' : state.ll ? 'l' : '') + (state.gen ? '#' + state.gen : ''); };
  // Whoever asks for a warm-up gets programs for the offscreen target the scene is drawn into.
  const compile = renderer.compile;
  renderer.compile = function (scene, camera, target) {
    const into = target || scene;
    if (state.scene && into !== state.scene) return compile.call(this, scene, camera, target);
    pre(scene);
    const prev = renderer.getRenderTarget(), t = !prev && state.target?.();
    if (t) renderer.setRenderTarget(t);
    try { return compile.call(this, scene, camera, target); } finally { if (t) renderer.setRenderTarget(prev); retain(); }
  };

  return {
    state, hook, pre, retain, draw,
    // After a context restore every material is set up again when next drawn.
    reset() { slots = new WeakMap(); state.kept = []; seen = 0; state.gen++; rekey(); wrapState(); },
    refresh(m) { const h = m[HOOK]; if (h && !h.skip) { definesFor(m, h); m.needsUpdate = true; } },
    setQuality(q) { state.q = q; rekey(); },
    // On the minimal tier clustered lights are compiled in only once a set uses them.
    lite(lights) { if (lights === !!state.ll) return; state.ll = lights; rekey(); },
  };
}

// Authors dim the sun by adding statements after three.js fetches a directional light. The sun
// here does not come through that call, so those statements are repeated where it is applied.
const DIR_CALL = 'getDirectionalLightInfo( directionalLight, directLight );';
export function carrySunPatch(src) {
  const i = src.indexOf(DIR_CALL); if (i < 0) return src;
  const from = i + DIR_CALL.length, to = src.indexOf('#if defined( USE_SHADOWMAP )', from);
  if (to < 0) return src;
  const extra = src.slice(from, to).trim();
  if (!extra || /directionalLight|\[\s*i\s*\]/.test(extra)) return src;
  // The author already patched the renderer's own sun; carrying it over would apply it twice.
  if (/directLight\.color = MX_SUNC\.rgb(?!;)/.test(src)) return src;
  return '#define MX_SUNPATCH\n' + src.split('/*mxsun*/').join(`{\n${extra}\n}`);
}

// Sample surface textures a little finer; the temporal resolve makes up for the shimmer.
const BIASED = ['map_fragment', 'normal_fragment_maps', 'roughnessmap_fragment', 'metalnessmap_fragment', 'emissivemap_fragment'];
export function biasTextures(fs) {
  if (!fs.includes('#include <lights_pars_begin>')) return fs;
  for (const c of BIASED) {
    const inc = `#include <${c}>`;
    if (fs.includes(inc)) fs = fs.replace(inc, () => THREE.ShaderChunk[c].replace(/texture2D\( (\w+), (\w+) \)/g, 'texture( $1, $2, MX_LODBIAS )'));
  }
  return fs.replace(/texture2D\((map|normalMap|roughnessMap), tuv\)/g, 'texture($1, tuv, MX_LODBIAS)');
}

// Stand-in for a mipmapped HDR texture. Matching format and filtering keeps drivers that
// specialise shaders per sampler state from building another variant.
export function hdrStandIn(hdr = true) {
  const d = hdr ? new Uint16Array(16) : new Uint8Array(16);
  const t = new THREE.DataTexture(d, 2, 2, THREE.RGBAFormat, hdr ? THREE.HalfFloatType : THREE.UnsignedByteType);
  t.generateMipmaps = true; t.minFilter = THREE.LinearMipmapLinearFilter; t.magFilter = THREE.LinearFilter; t.needsUpdate = true;
  return t;
}
