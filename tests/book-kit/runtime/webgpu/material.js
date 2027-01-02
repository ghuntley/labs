// Kit materials for the gpu backend: lit(), kitShader() and the lights node that adopts foreign materials.
import * as THREE from '../three.gpu.js';
import {
  Fn, If, float, vec2, vec3, vec4, mix, max, min, exp2, property, mrt, output, velocity, texture, attribute, uv, uniform, Discard, subBuild,
  positionLocal, positionPrevious, positionWorld, positionView, normalLocal, normalWorld, normalWorldGeometry, normalViewGeometry, modelWorldMatrix, modelWorldMatrixInverse, cameraPosition, cameraViewMatrix, cameraProjectionMatrix, cameraWorldMatrix,
  diffuseColor, materialRoughness, materialMetalness, materialEmissive, materialAO, materialLightMap, materialClearcoat, materialClearcoatRoughness, materialSheen, materialSheenRoughness, materialSpecularIntensity, materialIOR,
  roughness as pRough, metalness as pMetal, packNormalToOctahedral, depth, screenUV, negateOnBackSide,
} from '../tsl.js';
import { makeSurface, freeze } from './lib.js';
import { kitLuma, kitUniform, setUniform, f1, f3 } from './tsl-kit.js';
import { infoOf } from './hints.js';
import { rgb, resolveBake } from '../core/descriptors.js';

// ---------- G-buffer ----------
// gN: octahedral world normal, roughness, share of the pixel lit by the sun
// gS: weight applied to environment radiance, luminance of that radiance already in the colour
// colour alpha: share of the pixel that is indirect diffuse
export const gN = property('vec4', 'kitGN', vec4(0, 0, 1, 0));
export const gS = property('vec4', 'kitGS', vec4(0));
export const gA = property('float', 'kitGA', float(0));
// velocity: xy motion in NDC, z how little TAA should trust history here, w shading class (1 skin, 2 hair, 3 eye)
// gD (when the device allows a fifth target): sqrt of diffuse albedo, scatter radius / 2.
// Skin pixels that scatter in screen space keep their diffuse irradiance in gS.rgb instead.
export const gR = property('float', 'kitGR', float(0));
export const gK = property('float', 'kitGK', float(0));
export const gD = property('vec4', 'kitGD', vec4(0));
export const gbufferMRT = (albedo = false) => mrt({ output: vec4(output.rgb, gA), gN, gS, velocity: vec4(velocity, gR, gK), ...(albedo ? { gD } : {}) });
const CLASS = { skin: 1, hair: 2, eye: 3 };

// ---------- bakes ----------
const decoders = new Map();
export const defineBakeDecoder = (name, fn) => decoders.set(name, fn);
function decode(t, enc, scale) {
  if (enc === 1) return t.rgb.mul(t.rgb).mul(scale);
  if (enc === 2) return exp2(t.rgb.mul(14)).sub(1).div(256).mul(scale);
  if (enc === 3) return t.rgb.mul(t.a).mul(scale);
  return t.rgb.mul(scale);
}
const bakeOf = b => { const r = resolveBake(b); if (r && decoders.has(b.encoding)) r.custom = b.encoding; return r; };
function readBake(b, st, builder, k) {
  const gain = st.bakeGain;
  if (b.vertex) {
    if (!builder.hasGeometryAttribute('bakeLight')) return null;
    const l = attribute('bakeLight', 'vec4');
    return { E: l.rgb.mul(gain), D: b.hasDir && builder.hasGeometryAttribute('bakeDir') ? attribute('bakeDir', 'vec3') : vec3(0), sun: l.a };
  }
  const ch = b.channel, name = ch ? 'uv' + ch : 'uv';
  if (!builder.hasGeometryAttribute(name)) return null;
  const st2 = attribute(name, 'vec2'), t = texture(b.map, st2), d = b.dirMap ? texture(b.dirMap, st2) : null;
  const custom = decoders.get(b.custom);
  if (custom) { const r = custom({ texel: t, dirTexel: d, scale: gain, k }); return { E: r.E, D: r.D || vec3(0), sun: r.sunVis || float(1) }; }
  return { E: decode(t, b.encoding, gain), D: d ? d.rgb.mul(2).sub(1) : vec3(0), sun: b.sunMap ? texture(b.sunMap, st2).r : d ? d.a : float(1) };
}

// ---------- params ----------
const COLORS = ['color', 'emissive', 'specularColor', 'sheenColor', 'attenuationColor'];
const SKIP = new Set(['bake', 'sss', 'translucency', 'wrap', 'through', 'rim', 'character', 'receiveShadow', 'ormMap', 'avg', 'emit', 'family', 'kind', 'transColor', 'doubleSide', 'castShadow', 'uniforms']);
const SIDES = { front: THREE.FrontSide, back: THREE.BackSide, double: THREE.DoubleSide };
const ALIAS = { rough: 'roughness', metal: 'metalness' };
const KNOWN = new Set(Object.keys(new THREE.MeshPhysicalMaterial()));
function applyParams(m, p) {
  const src = p.isMaterial ? p : { ...p };
  if (!p.isMaterial) {
    if (p.ormMap) { src.aoMap ??= p.ormMap; src.roughnessMap ??= p.ormMap; src.metalnessMap ??= p.ormMap; src.roughness ??= 1; src.metalness ??= 1; }
    if (typeof p.side === 'string') src.side = SIDES[p.side] ?? THREE.FrontSide;
    if (p.double || p.doubleSide || p.doubleSided) src.side = THREE.DoubleSide;
    if (p.tint && p.color === undefined) src.color = p.tint;
    for (const a in ALIAS) if (p[a] !== undefined && p[ALIAS[a]] === undefined) src[ALIAS[a]] = p[a];
    if (p.coat !== undefined && p.clearcoat === undefined) { src.clearcoat = p.coat; src.clearcoatRoughness = p.coatRough ?? 0.1; }
    if (p.opacity !== undefined && p.opacity < 1 && p.transparent === undefined) src.transparent = true;
    if (!p.transmission) delete src.thickness;
    for (const key in src) if ((key === 'map' || key.endsWith('Map')) && src[key] && !src[key].isTexture) delete src[key];
    if (p.normalMap?.isTexture && p.normalMap.flipY === false && p.normalScale === undefined && p.normalMap.userData?.kit) src.normalScale = [1, -1];
    if (p.userData) Object.assign(m.userData, p.userData);
  }
  for (const key in src) {
    if (SKIP.has(key) || !KNOWN.has(key) || src[key] === undefined) continue;
    if (key === 'uuid' || key === 'type' || key === 'userData' || key === 'version' || key[0] === '_' || key.startsWith('is') || key === 'envMap') continue;
    const v = src[key];
    if (COLORS.includes(key)) m[key].setRGB(...rgb(v));
    else if (m[key]?.isVector2) { if (typeof v === 'number') m[key].set(v, v); else if (Array.isArray(v)) m[key].fromArray(v); else m[key].copy(v); }
    else if (typeof v !== 'function') { try { m[key] = v; } catch { /* read only */ } }
  }
  if (p.isMaterial) { if (p.userData.avg) m.userData.avg = p.userData.avg; if (p.userData.emit) m.userData.emit = p.userData.emit; }
}

// ---------- vertex hooks ----------
const hasFlow = st => !!(st.hooks.vertex || st.hooks.world);
function runFlow(st, b, k) {
    const h = st.hooks;
    const out = {}, hasUv = b.hasGeometryAttribute('uv'), tc = hasUv ? uv() : vec2(0);
    const hasN = b.hasGeometryAttribute('normal');
    // Motion vectors need last frame's position: a hook may give `v.previous`, else the same offset applies.
    const motion = !b.material.isShadowPassMaterial && b.needsPreviousData?.(), start = motion ? positionLocal.toConst() : null; let exact = false;
    if (h.vertex) {
      const v = { position: positionLocal, normal: hasN ? normalLocal : vec3(0, 1, 0), uv: tc, out, builder: b, shadow: !!b.material.isShadowPassMaterial };
      const r = h.vertex(v, k); if (r?.isNode) v.position = r;
      if (motion && v.previous) { positionPrevious.assign(f3(v.previous)); exact = true; }
      if (v.position !== positionLocal) positionLocal.assign(f3(v.position));
      if (hasN && v.normal !== normalLocal) normalLocal.assign(f3(v.normal));
    }
    if (h.world) {
      const P0 = modelWorldMatrix.mul(vec4(positionLocal, 1)).xyz.toConst(), N0 = hasN ? normalLocal.transformDirection(modelWorldMatrix).toConst() : vec3(0, 1, 0);
      const v = { position: P0, normal: N0, uv: tc, out, builder: b, shadow: !!b.material.isShadowPassMaterial };
      const r = h.world(v, k); if (r?.isNode) v.position = r;
      const P = f3(v.position);
      positionLocal.assign(modelWorldMatrixInverse.mul(vec4(P, 1)).xyz);
      if (hasN && v.normal !== N0) normalLocal.assign(f3(v.normal).transformDirection(modelWorldMatrixInverse));
    }
    if (motion && !exact) positionPrevious.addAssign(positionLocal.sub(start));
    if (!b.material.isShadowPassMaterial) for (const n in out) if (out[n]?.isNode && !out[n].isVaryingNode) out[n] = out[n].toVarying();
    b.context.kitVary = out;
    return positionLocal;
}
const flowNode = st => hasFlow(st) ? Fn((b) => runFlow(st, b, st.vlib()))() : null;

// ---------- shading shared by kit and adopted materials ----------
function debugView(k, s, r, col) {
  const d = k._G.u.debug, o = vec3(col).toVar(), ex = k.kitExposure().reciprocal();
  If(d.greaterThan(0), () => {
    If(d.equal(1), () => { o.assign(s.albedo.mul(ex)); })
      .ElseIf(d.equal(2), () => { o.assign(s.N.mul(0.5).add(0.5).mul(ex)); })
      .ElseIf(d.equal(3), () => { o.assign(vec3(s.rough).mul(ex)); })
      .ElseIf(d.equal(4), () => { o.assign(r.dd.add(r.id).div(max(s._diff, vec3(0.02))).mul(0.5)); })
      .ElseIf(d.equal(5), () => { o.assign(r.ind.E.mul(0.5 / Math.PI)); })
      .ElseIf(d.equal(6), () => { o.assign(vec3(r.ind.ao).mul(ex)); })
      .ElseIf(d.equal(7), () => { o.assign(vec3(k.kitSunShadow(s.P, s.Ng)).mul(ex)); })
      .ElseIf(d.equal(8), () => { const c = k._S.sunShadow(s.P, s.Ng, float(0)).z; o.assign(vec3(c.mul(0.37).fract(), c.mul(0.71).add(0.3).fract(), c.mul(0.13).add(0.6).fract()).mul(ex)); })
      .ElseIf(d.equal(9), () => { const n = float(k.kitLightCount(s.P)).div(16); o.assign(vec3(n, n.mul(2).min(1).sub(max(n.sub(0.5), 0)), n.oneMinus()).mul(ex)); });
  });
  return o;
}
export const DEBUG_VIEWS = ['', 'albedo', 'normal', 'rough', 'light', 'indirect', 'ao', 'shadow', 'cascades', 'clusters', 'velocity', 'gi'];

function shadeTo(k, s, hooks, builder, { fog = true, additive = false, gbuf = true } = {}) {
  const r = k._shade(s, hooks);
  const o = { color: r.dd.add(r.ds).add(r.id).add(r.is).add(s.emissive), alpha: s.alpha };
  if (hooks.output) { const res = hooks.output(s, o, k); if (res?.isNode) o.color = res; }
  let col = f3(o.color).max(vec3(0)).min(vec3(256)).toConst();
  if (k._G.debugOn) col = debugView(k, s, r, col).toConst();
  let keep = float(1);
  if (fog) { const f = k.kitFog(s.P).toConst(); keep = f.a.oneMinus().toConst(); col = additive ? col.mul(keep) : mix(col, f.rgb, f.a); }
  col = vec3(col).toConst();
  if (gbuf && builder.renderer.getMRT()?.has('gN')) {
    const L = max(kitLuma(col), 1e-5);
    const cls = CLASS[hooks.model] || 0, wide = builder.renderer.getMRT().has('gD');
    const sss = cls === 1 && wide && k._screenSSS && !k._G.debugOn && !hooks.output;
    gN.assign(vec4(packNormalToOctahedral(cls ? s.Ng : s.N), cls ? float(1) : s.rough, share(r.sunLum, keep, L)));
    if (sss) {
      const A = max(s._diff, vec3(0.01)).toConst();
      gS.assign(vec4(min(r.dd.add(r.id).div(A).mul(keep), vec3(256)), 0));
      gD.assign(vec4(A.sqrt(), s._scatter.mul(0.5).saturate()));
    } else {
      gS.assign(vec4(vec3(r.specW).mul(keep), kitLuma(r.is).mul(keep)));
      if (wide) gD.assign(vec4(vec3(s._diff).mul(keep).max(vec3(0)).sqrt(), 0));
    }
    gA.assign(share(kitLuma(r.id), keep, L));
    if (cls) gK.assign(cls);
    if (hooks.reactive) gR.assign(f1(hooks.reactive));
  }
  return vec4(col, f1(o.alpha));
}
const share = (x, keep, L) => x.mul(keep).div(L).saturate();

function baseSurface(builder) {
  const hasN = builder.hasGeometryAttribute('normal');
  const P = positionWorld.toConst(), V = cameraPosition.sub(P).normalize().toConst();
  const N = normalWorld.toConst(), Ng = (hasN ? negateOnBackSide(normalWorldGeometry) : normalWorld).toConst();
  return { P, V, N, Ng };
}

// ---------- lit material ----------
let serial = 0;
class KitMaterial extends THREE.MeshPhysicalNodeMaterial {
  static get type() { return 'KitMaterial'; }
  constructor() { super(); this.isKitMaterial = true; this.fog = false; this._kit = null; }
  customProgramCacheKey() { return super.customProgramCacheKey() + '|kit' + this._kit.cache + '|' + this._kit.owner.lighting.node.gen; }
  setupObserver(b) { const o = super.setupObserver(b); o.hasNode = true; return o; }
  setupPosition(builder) {
    const pn = this.positionNode; this.positionNode = null; super.setupPosition(builder); this.positionNode = pn;
    if (hasFlow(this._kit)) runFlow(this._kit, builder, this._kit.vlib());
    return positionLocal;
  }

  setup(builder) {
    const st = this._kit, h = st.hooks;
    h.prepare?.(builder.geometry, builder.object);
    builder.context.setupNormal = () => subBuild(this.setupNormal(builder), 'NORMAL', 'vec3');
    builder.context.setupPositionView = () => this.setupPositionView(builder);
    builder.context.setupModelViewProjection = () => this.setupModelViewProjection(builder);
    builder.context.setupClearcoatNormal = () => subBuild(this.setupClearcoatNormal(), 'NORMAL', 'vec3');
    const k = st.makeLib(this, builder.object); builder.context.kitLib = k;
    builder.addStack();
    const mvp = this.setupVertex(builder);
    builder.stack.outputNode = mvp; builder.context.clipSpace = mvp;
    builder.addFlow('vertex', builder.removeStack());

    builder.addStack();
    const clip = this.setupClipping(builder);
    // three's own colour path, without its alpha test, so hooks can still edit alpha
    const at = this.alphaTest; this._alphaTest = 0; const tr = this.transparent;
    const opaque = builder.isOpaque();
    if (opaque) this.transparent = true;
    this.setupDiffuseColor(builder);
    this.transparent = tr; this._alphaTest = at;
    if (clip) builder.stack.addToStack(clip);

    const res = Fn((b) => {
      const { P, V, N, Ng } = baseSurface(b);
      const s = makeSurface(P, N, diffuseColor.rgb, this.roughnessNode ? float(this.roughnessNode) : materialRoughness, this.metalnessNode ? float(this.metalnessNode) : materialMetalness, V);
      s.Ng = Ng; s.alpha = diffuseColor.a; s.uv = b.hasGeometryAttribute('uv') ? uv() : vec2(0); s.vary = b.context.kitVary || {}; s.builder = b;
      if (this.aoMap || this.aoNode) s.ao = this.aoNode ? float(this.aoNode) : materialAO;
      s.emissive = this.emissiveNode ? vec3(this.emissiveNode) : materialEmissive;
      if (this.specularIntensity !== 1 || this.specularIntensityMap) s.specular = materialSpecularIntensity;
      if (this.ior !== 1.5) s.specular = f1(s.specular).mul(materialIOR.sub(1).div(materialIOR.add(1)).pow2().div(0.04));
      if (this.clearcoat > 0) { s.clearcoat = materialClearcoat; s.clearcoatRough = materialClearcoatRoughness; }
      if (this.sheen > 0) { s.sheen = materialSheen; s.sheenRough = materialSheenRoughness; }
      if (st.wrap) { s.wrap = float(st.wrap); if (st.sssColor) s.sssColor = f3(st.sssColor); }
      if (st.translucency) { s.translucency = st.lobe; if (st.transColor) s.transColor = f3(st.transColor); }
      if (st.wrap || st.translucency) s.thickness = float(st.thickness);
      if (st.bake) { const bk = readBake(st.bake, st, b, k); if (bk) { s.bakeE = bk.E; s.bakeD = bk.D; s.baked = float(1); if (st.bake.hasSun) s.sunVis = bk.sun; } }
      else if (this.lightMap) { s.bakeE = materialLightMap; s.baked = float(1); }
      const before = { ...s };
      if (h.surface) h.surface(s, k);
      const touched = new Set(Object.keys(before).filter(n => s[n] !== before[n] || ['albedo', 'rough', 'metal', 'ao', 'alpha', 'emissive'].includes(n)));
      if (s.N !== before.N) s.N = f3(s.N).normalize();
      // geometric specular antialiasing
      if (b.hasGeometryAttribute('normal')) { const d = normalViewGeometry.dFdx().abs().max(normalViewGeometry.dFdy().abs()); s.rough = f1(s.rough).add(max(d.x, max(d.y, d.z))).clamp(0.03, 1); }
      freeze(s, touched);
      if (at > 0) Discard(s.alpha.lessThan(at));
      if (h.dither) { Discard(s.alpha.lessThan(k.KIT_TAA ? k.kitNoise().mul(0.98).add(0.01) : 0.5)); s.alpha = float(1); }
      if (h.mask) Discard(h.mask(s, k).not());
      if (h.depth) {
        let dp = h.depth(s, k); dp = dp?.position || dp;
        if (dp) { s.P = vec3(dp).toConst(); const c = cameraProjectionMatrix.mul(cameraViewMatrix.mul(vec4(s.P, 1))).toConst(); depth.assign(c.z.div(c.w).saturate()); }
      }
      let outc;
      if (st.unlit) {
        const o = { color: s.albedo.add(s.emissive), alpha: s.alpha };
        if (h.output) { const r = h.output(s, o, k); if (r?.isNode) o.color = r; }
        let c = f3(o.color);
        if (h.fog !== false) c = st.additive ? c.mul(k.kitFog(P).a.oneMinus()) : k.kitApplyFog(c, P);
        if (b.renderer.getMRT()?.has('gN')) { gN.assign(vec4(packNormalToOctahedral(s.N), 1, 0)); gS.assign(vec4(0)); gA.assign(0); if (h.reactive) gR.assign(f1(h.reactive)); }
        outc = vec4(c, f1(o.alpha));
      } else outc = shadeTo(k, s, h, b, { fog: h.fog !== false, additive: st.additive });
      return opaque ? vec4(outc.rgb, 1) : outc;
    })();
    let result = res;
    output.assign(result);
    const rt = builder.renderer.getRenderTarget(), M = builder.renderer.getMRT();
    if (rt && (M || rt.textures.length > 1)) { let mm = mrt({ [rt.texture.name]: output }); if (M) mm = mm.merge(M); result = mm; }
    else result = output;
    builder.stack.outputNode = result;
    builder.addFlow('fragment', builder.removeStack());
    builder.observer = this.setupObserver(builder);
  }
  clone() {
    const st = this._kit, c = lit(st.engine, this, { ...st.hooks, bake: st.bakeSrc, _from: st });
    c.userData.family = this.userData.family; return c;
  }
}

function attachKit(m, st, extra = {}) {
  const U = st.uniforms, alias = st.hooks.params || {};
  const find = n => U[alias[n] || n];
  const kit = {
    uniforms: U,
    set(n, v) {
      const u = find(n); if (u) { setUniform(u, v); return kit; }
      if (extra.set?.(n, v)) return kit;
      if (n === 'bakeIntensity' || n === 'bakeScale') { if (st.bake) { st.bake[n === 'bakeScale' ? 'scale' : 'intensity'] = v; st.bakeGain.value = st.bake.scale * st.bake.intensity; } return kit; }
      if (n === 'translucency' || n === 'sss') { if (st.lobe) st.lobe.value = v; return kit; }
      n = ALIAS[n] || n;
      if (COLORS.includes(n) && m[n]) m[n].setRGB(...rgb(v));
      else if (n in m && !n.startsWith('_')) { if (m[n]?.isVector2) m[n].set(v, v); else m[n] = v; }
      return kit;
    },
    get(n) { const u = find(n); return u ? u.value : m[ALIAS[n] || n]; },
    dispose() { m.dispose(); },
    setLight(sample) {
      const G = st.owner.G;
      if (!sample) { if (st.objSlot) { G.freeObjSlot(st.objSlot); st.objSlot = 0; } return kit; }
      if (!st.objSlot) st.objSlot = G.allocObj();
      G.writeObj(st.objSlot, sample); return kit;
    },
    // Changing only scale or intensity updates in place.
    setBake(b) {
      const n = bakeOf(b), o = st.bake;
      const same = n && o && ['map', 'dirMap', 'sunMap', 'encoding', 'custom', 'channel', 'vertex', 'hasDir', 'hasSun', 'ao'].every(q => n[q] === o[q]);
      st.bakeSrc = b; st.bake = n; st.bakeGain.value = n ? n.scale * n.intensity : 1;
      if (!same && (n || o)) { st.rekey(); m.needsUpdate = true; }
      return kit;
    },
    ...extra.methods,
  };
  // Non-enumerable so that toJSON() skips it.
  Object.defineProperty(m.userData, 'kit', { value: kit, enumerable: false, configurable: true, writable: true });
  m.addEventListener('dispose', () => { if (st.objSlot) { st.owner.G.freeObjSlot(st.objSlot); st.objSlot = 0; } });
  return kit;
}

const HOOKS = ['vertex', 'world', 'surface', 'direct', 'indirect', 'output', 'shadow', 'depth', 'mask'];
function makeState(engine, hooks) {
  const owner = engine.impl?._owner; if (!owner) throw new Error('kit: lit() needs a gpu engine');
  const uniforms = {}; for (const [n, u] of Object.entries(hooks.uniforms || {})) uniforms[n] = kitUniform(u);
  return { engine, owner, hooks, uniforms, objSlot: 0, bakeGain: uniform(1), id: ++serial };
}

export function lit(engine, params = {}, hooks = {}) {
  // GLSL hooks from code written for gl cannot run here; keep the plain material.
  if (HOOKS.some(n => typeof hooks[n] === 'string')) { engine.impl?._owner?.report('glsl:' + (hooks.key || hooks.name || 'lit'), 'glsl'); hooks = { bake: hooks.bake, character: hooks.character }; }
  const from = hooks._from; if (from) { hooks = { ...hooks }; delete hooks._from; }
  const m = new KitMaterial(), st = makeState(engine, hooks); m._kit = st;
  m.roughness = 0.7; m.metalness = 0;
  applyParams(m, params);
  const p = params.isMaterial ? {} : params;
  st.bakeSrc = hooks.bake || p.bake || null; st.bake = bakeOf(st.bakeSrc);
  if (st.bake) st.bakeGain.value = st.bake.scale * st.bake.intensity;
  st.char = !!(hooks.character ?? p.character ?? !!hooks.model);
  if (hooks.model && p.shadowSide === undefined) m.shadowSide = THREE.DoubleSide;   // thickness is measured from the lit side
  const sss = p.sss && typeof p.sss === 'object' ? p.sss : null;
  st.wrap = sss ? sss.wrap ?? 0.5 : p.wrap ?? 0; st.sssColor = sss?.color ? rgb(sss.color) : null;
  st.translucency = +(p.translucency ?? (sss ? 0 : p.sss) ?? p.through ?? 0) || 0; st.transColor = p.transColor ? rgb(p.transColor) : null;
  st.thickness = p.thickness ?? 0.5;
  if (from) for (const q of ['wrap', 'sssColor', 'translucency', 'transColor', 'thickness', 'char']) st[q] = from[q];
  if (st.translucency) st.lobe = uniform(st.translucency);
  st.rim = hooks.rim ?? p.rim; st.receive = (hooks.receiveShadow ?? p.receiveShadow) !== false;
  if (!hooks.reactive && p.reactive) st.hooks = { ...hooks, reactive: p.reactive };
  st.unlit = !!hooks.unlit; st.noCast = hooks.castShadow === false || p.castShadow === false; st.cast = hooks.castShadow === true;
  st.additive = m.blending === THREE.AdditiveBlending;
  if (hooks.scene && !m.transparent) { m.transparent = true; }
  const hooked = HOOKS.some(n => hooks[n]) || Object.keys(st.uniforms).length > 0 || !!st.lobe;
  st.rekey = () => {
    const b = st.bake;
    st.cache = [hooked || b ? 'u' + st.id : 's', st.char, st.wrap, st.thickness, st.sssColor, st.translucency, st.transColor, st.rim, st.receive, st.unlit, hooks.fog, hooks.reflections, hooks.scene, hooks.dither, hooks.backLight, hooks.reactive, hooks.model, m.alphaTest, m.ior, m.specularIntensity, m.clearcoat > 0, m.sheen > 0].join(',');
  };
  st.rekey();
  st.makeLib = (mat, o) => st.owner.lib._for({ baked: !!st.bake || !!(mat || m).lightMap, mayBake: !!hooks.mayBake, bakeAO: st.bake?.ao ?? 0.5, char: st.char || (hooks.character === undefined && !!o && infoOf(o).char), rim: st.rim, back: !!hooks.backLight, reflections: hooks.reflections, receive: st.receive, scene: !!hooks.scene, defines: hooks.defines, model: hooks.model, thick: !!hooks.thickness || ((hooks.model === 'skin' || hooks.model === 'hair') && engine.q.level >= 2) });
  st.vlib = () => st.owner.lib._for({ defines: hooks.defines, global: true });
  m.positionNode = flowNode(st);   // used by the shadow pass
  if (hooks.shadow) m.maskShadowNode = Fn((b) => hooks.shadow(st.vlib(), b))();
  if (hooks.dither && !hooks.shadow && m.map) m.maskShadowNode = texture(m.map).a.greaterThan(0.5);
  if (p.avg) m.userData.avg = rgb(p.avg);
  if (p.emit) m.userData.emit = rgb(p.emit);
  attachKit(m, st, { methods: hooks.methods });
  if (hooks.name || hooks.key) m.name = hooks.name || hooks.key;
  return m;
}

// ---------- fully custom ----------
export function kitShader(engine, spec = {}) {
  if (typeof spec.fragment !== 'function') {
    engine.impl?._owner?.report('glsl:' + (spec.name || spec.key || 'kitShader'), 'glsl');
    spec = { ...spec, uniforms: {}, vertex: null, world: null, fragment: () => vec4(0.5, 0.5, 0.5, 1) };
  }
  const st = makeState(engine, spec);
  const { uniforms, vertex, world, fragment, scene, fog = true, sprite, params, defines, methods, key, name, castShadow, position, scale, ...rest } = spec;
  const m = sprite ? new THREE.SpriteNodeMaterial() : new THREE.MeshBasicNodeMaterial();
  m.lights = false; m.fog = false;
  for (const [n, v] of Object.entries(rest)) { if (v === undefined || !(n in m)) continue; if (n === 'color') m.color.setRGB(...rgb(v)); else m[n] = v; }
  if (scene && rest.transparent === undefined) m.transparent = true;
  if (m.transparent && rest.side === THREE.DoubleSide && rest.forceSinglePass === undefined) m.forceSinglePass = true;
  m._kit = st; st.noCast = !castShadow; st.cast = !!castShadow; st.rekey = () => {};
  const additive = m.blending === THREE.AdditiveBlending;
  const mk = () => st.owner.lib._for({ scene: !!scene, defines, char: !!spec.character, back: !!spec.backLight, reflections: spec.reflections, receive: spec.receiveShadow !== false, additive });
  if (sprite) { if (position) m.positionNode = position; if (scale) m.scaleNode = scale; }
  else { st.vlib = () => st.owner.lib._for({ defines, global: true }); m.positionNode = flowNode(st); }
  m.colorNode = Fn((b) => {
    const k = mk();
    let P;
    if (sprite) P = cameraWorldMatrix.mul(vec4(positionView, 1)).xyz.toConst(); else P = positionWorld.toConst();
    const V = cameraPosition.sub(P).normalize().toConst();
    const N = sprite || !b.hasGeometryAttribute('normal') ? V : normalWorld;
    const f = { P, N, V, uv: sprite || b.hasGeometryAttribute('uv') ? uv() : vec2(0), vary: b.context.kitVary || {}, builder: b, screen: screenUV };
    let c = fragment(f, k); c = vec4(c).toConst();
    let col = c.rgb.max(vec3(0)).min(vec3(256));
    if (fog) col = additive ? col.mul(k.kitFog(P).a.oneMinus()) : k.kitApplyFog(col, P);
    if (b.renderer.getMRT()?.has('gN')) { gN.assign(vec4(packNormalToOctahedral(N), 1, 0)); gS.assign(vec4(0)); gA.assign(0); if (spec.reactive) gR.assign(f1(spec.reactive)); }
    return vec4(col, c.a.mul(m.opacity !== 1 ? m.opacity : 1));
  })();
  if (name || key) m.name = name || key;
  attachKit(m, st, { methods });
  return m;
}

// ---------- adoption of foreign lit materials ----------
class KitLightsNode extends THREE.LightsNode {
  constructor(owner) { super(); this.owner = owner; this.gen = 0; }
  static get type() { return 'KitLightsNode'; }
  get hasLights() { return true; }
  customCacheKey() { return this.id * 1000 + this.gen; }
  getBuiltinLights() { return []; }
  setup(builder) {
    const model = builder.context.lightingModel, m = builder.material;
    if (!model || m.userData?.kitSkip || this.owner.autoLit === false) return super.setup(builder);
    const phys = model instanceof THREE.PhysicalLightingModel, phong = model instanceof THREE.PhongLightingModel;
    if (!phys && !phong) return super.setup(builder);
    const owner = this.owner;
    return Fn((b) => {
      const k = owner.lib._for({ baked: !!m.lightMap, char: !!b.object && infoOf(b.object).char });
      const { P, V, N, Ng } = baseSurface(b);
      const s = makeSurface(P, N, diffuseColor.rgb.toConst(), phys ? pRough : float(m.isMeshPhongMaterial || m.isMeshPhongNodeMaterial ? Math.sqrt(2 / ((m.shininess || 30) + 2)) : 0.9), phys ? pMetal : float(0), V);
      s.Ng = Ng; s.alpha = diffuseColor.a;
      if (!phys) s.specular = float(m.specular ? Math.min(2, Math.max(m.specular.r, m.specular.g, m.specular.b) * 12) : 0.5);
      if (m.aoMap) s.ao = materialAO;
      if (m.lightMap) { s.bakeE = materialLightMap; s.baked = float(1); }
      if (m.clearcoat > 0) { s.clearcoat = materialClearcoat; s.clearcoatRough = materialClearcoatRoughness; }
      if (m.sheen > 0) { s.sheen = materialSheen; s.sheenRough = materialSheenRoughness; }
      return shadeTo(k, s, {}, b).rgb;
    })();
  }
}
export class KitLighting extends THREE.Lighting {
  constructor(owner) { super(); this.node = new KitLightsNode(owner); this.none = new THREE.LightsNode(); }
  createNode() { return this.node; }
  getNode(scene) { return scene === this.node.owner.engine.scene || scene?.isScene ? this.node : this.none; }
  beginRender() {} finishRender() {}
  bump() {
    this.gen++; this.node.needsUpdate = true; const r = this.node.owner.r; if (r.contextNode) r.contextNode.version++;
    this.node.owner.engine.scene.traverse(o => { for (const m of [].concat(o.material || [])) m.needsUpdate = true; });
  }
  dispose() { this.node.dispose(); }
}
