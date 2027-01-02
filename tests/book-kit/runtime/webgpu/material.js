// Kit materials for the gpu backend: lit(), kitShader() and the lights node that adopts foreign materials.
import * as THREE from '../three.gpu.js';
import {
  Fn, If, float, vec2, vec3, vec4, mix, max, exp2, property, mrt, output, velocity, texture, attribute, uv, uniform, Discard, subBuild,
  positionLocal, positionWorld, positionView, normalLocal, normalWorld, normalWorldGeometry, normalViewGeometry, modelWorldMatrix, modelWorldMatrixInverse, cameraPosition, cameraViewMatrix, cameraProjectionMatrix, cameraWorldMatrix,
  diffuseColor, materialRoughness, materialMetalness, materialEmissive, materialAO, materialLightMap, materialClearcoat, materialClearcoatRoughness, materialSheen, materialSheenRoughness, materialSpecularIntensity, materialIOR,
  roughness as pRough, metalness as pMetal, packNormalToOctahedral, depth, screenUV, negateOnBackSide,
} from '../tsl.js';
import { makeSurface, freeze } from './lib.js';
import { kitLuma, kitUniform, setUniform, f1, f3 } from './tsl-kit.js';
import { rgb } from './shared/desc.js';

// ---------- G-buffer ----------
// gN: octahedral world normal, roughness, share of the pixel lit by the sun
// gS: weight applied to environment radiance, luminance of that radiance already in the colour
// colour alpha: share of the pixel that is indirect diffuse
export const gN = property('vec4', 'kitGN', vec4(0, 0, 1, 0));
export const gS = property('vec4', 'kitGS', vec4(0));
export const gA = property('float', 'kitGA', float(0));
export const gbufferMRT = () => mrt({ output: vec4(output.rgb, gA), gN, gS, velocity });

// ---------- bakes ----------
const decoders = new Map();
export const defineBakeDecoder = (name, fn) => decoders.set(name, fn);
function decode(t, enc, scale) {
  if (enc === 'sqrt') return t.rgb.mul(t.rgb).mul(scale);
  if (enc === 'log') return exp2(t.rgb.mul(14)).sub(1).div(256).mul(scale);
  if (enc === 'rgbm') return t.rgb.mul(t.a).mul(scale);
  return t.rgb.mul(scale);
}
function readBake(b, st, builder, k) {
  const gain = st.bakeGain;
  if (b.vertex) {
    if (!builder.hasGeometryAttribute('bakeLight')) return null;
    const l = attribute('bakeLight', 'vec4');
    return { E: l.rgb.mul(gain), D: builder.hasGeometryAttribute('bakeDir') ? attribute('bakeDir', 'vec3') : vec3(0), sun: l.a };
  }
  if (!b.map) return null;
  const ch = b.channel ?? 1, name = ch ? 'uv' + ch : 'uv';
  if (!builder.hasGeometryAttribute(name)) return null;
  const st2 = attribute(name, 'vec2'), t = texture(b.map, st2), d = b.dirMap ? texture(b.dirMap, st2) : null;
  const custom = decoders.get(b.encoding);
  if (custom) { const r = custom({ texel: t, dirTexel: d, scale: gain, k }); return { E: r.E, D: r.D || vec3(0), sun: r.sunVis || float(1) }; }
  return { E: decode(t, b.encoding || 'log', gain), D: d ? d.rgb.mul(2).sub(1) : vec3(0), sun: d ? d.a : float(1) };
}

// ---------- params ----------
const COLORS = ['color', 'emissive', 'specularColor', 'sheenColor', 'attenuationColor'];
const SKIP = new Set(['bake', 'sss', 'translucency', 'rim', 'character', 'receiveShadow', 'ormMap', 'avg', 'emit', 'family', 'kind', 'transColor', 'doubleSide', 'castShadow', 'uniforms']);
const KNOWN = new Set(Object.keys(new THREE.MeshPhysicalMaterial()));
function applyParams(m, p) {
  const src = p.isMaterial ? p : { ...p };
  if (!p.isMaterial) {
    if (p.ormMap) { src.aoMap ??= p.ormMap; src.roughnessMap ??= p.ormMap; src.metalnessMap ??= p.ormMap; src.roughness ??= 1; src.metalness ??= 1; }
    if (p.doubleSide) src.side = THREE.DoubleSide;
    if (p.tint && p.color === undefined) src.color = p.tint;
    if (p.rough !== undefined && p.roughness === undefined) src.roughness = p.rough;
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
const hasFlow = st => !!(st.hooks.vertex || st.hooks.world || (st.owner.curve && st.hooks.curve !== false));
function runFlow(st, b, k) {
    const h = st.hooks, curve = st.owner.curve;
    const out = {}, hasUv = b.hasGeometryAttribute('uv'), tc = hasUv ? uv() : vec2(0);
    const hasN = b.hasGeometryAttribute('normal');
    if (h.vertex) {
      const v = { position: positionLocal, normal: hasN ? normalLocal : vec3(0, 1, 0), uv: tc, out, builder: b, shadow: !!b.material.isShadowPassMaterial };
      const r = h.vertex(v, k); if (r?.isNode) v.position = r;
      if (v.position !== positionLocal) positionLocal.assign(f3(v.position));
      if (hasN && v.normal !== normalLocal) normalLocal.assign(f3(v.normal));
    }
    if (h.world || curve) {
      const P0 = modelWorldMatrix.mul(vec4(positionLocal, 1)).xyz.toConst(), N0 = hasN ? normalLocal.transformDirection(modelWorldMatrix).toConst() : vec3(0, 1, 0);
      const v = { position: P0, normal: N0, uv: tc, out, builder: b, shadow: !!b.material.isShadowPassMaterial };
      if (h.world) { const r = h.world(v, k); if (r?.isNode) v.position = r; }
      let P = f3(v.position);
      if (curve && !b.material.isShadowPassMaterial && h.curve !== false) P = curve(P);
      positionLocal.assign(modelWorldMatrixInverse.mul(vec4(P, 1)).xyz);
      if (hasN && v.normal !== N0) normalLocal.assign(f3(v.normal).transformDirection(modelWorldMatrixInverse));
    }
    if (!b.material.isShadowPassMaterial) for (const n in out) if (out[n]?.isNode && !out[n].isVaryingNode) out[n] = out[n].toVarying();
    b.context.kitVary = out;
    return positionLocal;
}
const flowNode = st => hasFlow(st) ? Fn((b) => runFlow(st, b, st.vlib))() : null;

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
export const DEBUG_VIEWS = ['', 'albedo', 'normal', 'rough', 'light', 'indirect', 'ao', 'shadow', 'cascades', 'clusters', 'velocity'];

function shadeTo(k, s, hooks, builder, { fog = true, additive = false, gbuf = true } = {}) {
  const r = k._shade(s, hooks);
  const o = { color: r.dd.add(r.ds).add(r.id).add(r.is).add(s.emissive), alpha: s.alpha };
  if (hooks.output) { const res = hooks.output(s, o, k); if (res?.isNode) o.color = res; }
  let col = f3(o.color).max(vec3(0)).min(vec3(6e4)).toConst();
  if (k._G.debugOn) col = debugView(k, s, r, col).toConst();
  let keep = float(1);
  if (fog) { const f = k.kitFog(s.P).toConst(); keep = f.a.oneMinus().toConst(); col = additive ? col.mul(keep) : mix(col, f.rgb, f.a); }
  col = vec3(col).toConst();
  if (gbuf && builder.renderer.getMRT()?.has('gN')) {
    const L = max(kitLuma(col), 1e-5);
    gN.assign(vec4(packNormalToOctahedral(s.N), s.rough, share(r.sunLum, keep, L)));
    gS.assign(vec4(vec3(r.specW).mul(keep), kitLuma(r.is).mul(keep)));
    gA.assign(share(kitLuma(r.id), keep, L));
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
    if (hasFlow(this._kit)) runFlow(this._kit, builder, this._kit.vlib);
    return positionLocal;
  }

  setup(builder) {
    const st = this._kit, h = st.hooks;
    builder.context.setupNormal = () => subBuild(this.setupNormal(builder), 'NORMAL', 'vec3');
    builder.context.setupPositionView = () => this.setupPositionView(builder);
    builder.context.setupModelViewProjection = () => this.setupModelViewProjection(builder);
    builder.context.setupClearcoatNormal = () => subBuild(this.setupClearcoatNormal(), 'NORMAL', 'vec3');
    const k = st.makeLib(builder); builder.context.kitLib = k;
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
      if (st.sss) { s.wrap = float(st.sss); if (st.sssColor) s.sssColor = f3(st.sssColor); }
      if (st.translucency) { s.translucency = float(st.translucency); s.thickness = float(0.3); if (st.transColor) s.transColor = f3(st.transColor); }
      if (st.bake) { const bk = readBake(st.bake, st, b, k); if (bk) { s.bakeE = bk.E; s.bakeD = bk.D; s.baked = float(1); if (st.bake.hasSun) s.sunVis = bk.sun; } }
      else if (this.lightMap) { s.bakeE = materialLightMap; s.baked = float(1); }
      const before = { ...s };
      if (h.surface) h.surface(s, k);
      const touched = new Set(Object.keys(before).filter(n => s[n] !== before[n] || ['albedo', 'rough', 'metal', 'ao', 'alpha', 'emissive'].includes(n)));
      if (s.N !== before.N) s.N = f3(s.N).normalize();
      // geometric specular antialiasing
      if (b.hasGeometryAttribute('normal')) { const d = normalViewGeometry.dFdx().abs().max(normalViewGeometry.dFdy().abs()); s.rough = f1(s.rough).max(0.04).add(max(d.x, max(d.y, d.z)).mul(0.5)).min(1); }
      freeze(s, touched);
      if (at > 0) Discard(s.alpha.lessThan(at));
      if (h.dither) Discard(s.alpha.lessThan(k.KIT_TAA ? k.kitNoise().mul(0.98).add(0.01) : 0.5));
      if (h.mask) Discard(h.mask(s, k).not());
      if (h.depth) {
        let dp = h.depth(s, k); dp = dp?.position || dp;
        if (dp) { const c = cameraProjectionMatrix.mul(cameraViewMatrix.mul(vec4(dp, 1))); depth.assign(c.z.div(c.w)); }
      }
      let outc;
      if (st.unlit) {
        const o = { color: s.albedo.add(s.emissive), alpha: s.alpha };
        if (h.output) { const r = h.output(s, o, k); if (r?.isNode) o.color = r; }
        let c = f3(o.color);
        if (h.fog !== false) c = st.additive ? c.mul(k.kitFog(P).a.oneMinus()) : k.kitApplyFog(c, P);
        if (b.renderer.getMRT()?.has('gN')) { gN.assign(vec4(packNormalToOctahedral(s.N), 1, 0)); gS.assign(vec4(0)); gA.assign(0); }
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
  clone() { const st = this._kit; return lit(st.engine, this, { ...st.hooks, bake: st.bake }); }
}

function attachKit(m, st, extra = {}) {
  const U = st.uniforms, alias = st.hooks.params || {};
  const find = n => U[alias[n] || n];
  const kit = {
    uniforms: U,
    set(n, v) {
      const u = find(n); if (u) { setUniform(u, v); return kit; }
      if (extra.set?.(n, v)) return kit;
      if (n === 'intensity' && st.bakeGain) { st.bakeGain.value = (st.bake?.scale ?? 1) * v; return kit; }
      if (COLORS.includes(n) && m[n]) m[n].setRGB(...rgb(v));
      else if (n in m && !n.startsWith('_')) { if (m[n]?.isVector2) m[n].set(v, v); else m[n] = v; }
      return kit;
    },
    get(n) { const u = find(n); return u ? u.value : m[n]; },
    setLight(sample) {
      const G = st.owner.G;
      if (!sample) { if (st.objSlot) { G.freeObjSlot(st.objSlot); st.objSlot = 0; } return kit; }
      if (!st.objSlot) st.objSlot = G.allocObj();
      G.writeObj(st.objSlot, sample, st.char); G.objDirty = true; return kit;
    },
    setBake(b) {
      const same = b && st.bake && b.map === st.bake.map && b.dirMap === st.bake.dirMap && b.encoding === st.bake.encoding && b.vertex === st.bake.vertex && b.hasSun === st.bake.hasSun && b.channel === st.bake.channel;
      st.bake = b || null; st.bakeGain.value = b ? (b.vertex ? 1 : b.scale ?? 1) * (b.intensity ?? 1) : 1;
      if (!same) { st.rekey(); m.needsUpdate = true; }
      return kit;
    },
    ...extra.methods,
  };
  m.userData.kit = kit;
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
  const m = new KitMaterial(), st = makeState(engine, hooks); m._kit = st;
  m.roughness = 0.7; m.metalness = 0;
  applyParams(m, params);
  const p = params.isMaterial ? {} : params;
  st.bake = hooks.bake || p.bake || null;
  if (st.bake) st.bakeGain.value = (st.bake.vertex ? 1 : st.bake.scale ?? 1) * (st.bake.intensity ?? 1);
  st.char = !!(hooks.character ?? p.character);
  st.sss = typeof p.sss === 'number' ? p.sss : p.sss ? (p.sss.wrap ?? 0.5) : 0; st.sssColor = p.sss?.color ? rgb(p.sss.color) : null;
  st.translucency = p.translucency || 0; st.transColor = p.transColor ? rgb(p.transColor) : null;
  st.rim = hooks.rim ?? p.rim; st.receive = (hooks.receiveShadow ?? p.receiveShadow) !== false;
  st.unlit = !!hooks.unlit; st.noCast = hooks.castShadow === false || p.castShadow === false; st.cast = hooks.castShadow === true;
  st.additive = m.blending === THREE.AdditiveBlending;
  if (hooks.scene && !m.transparent) { m.transparent = true; }
  const hooked = HOOKS.some(n => hooks[n]) || Object.keys(st.uniforms).length > 0;
  st.rekey = () => {
    const b = st.bake;
    st.cache = [hooked || b ? 'u' + st.id : 's', st.char, st.sss, st.sssColor, st.translucency, st.transColor, st.rim, st.receive, st.unlit, hooks.fog, hooks.reflections, hooks.scene, hooks.dither, hooks.backLight, m.alphaTest, m.ior, m.specularIntensity, m.clearcoat > 0, m.sheen > 0, st.owner.curveId || 0].join(',');
  };
  st.rekey();
  st.makeLib = () => st.owner.lib._for({ baked: !!st.bake || !!m.lightMap, mayBake: !!hooks.mayBake, bakedSun: !!st.bake?.hasSun, bakeAO: st.bake?.ao ?? 0.5, char: st.char, rim: st.rim, back: !!hooks.backLight, reflections: hooks.reflections, receive: st.receive, scene: !!hooks.scene, defines: hooks.defines });
  st.vlib = st.owner.lib._for({ defines: hooks.defines, global: true });
  m.positionNode = flowNode(st);   // used by the shadow pass
  if (hooks.shadow) m.maskShadowNode = Fn((b) => hooks.shadow(st.vlib, b))();
  if (hooks.dither && !hooks.shadow && m.map) m.maskShadowNode = texture(m.map).a.greaterThan(0.5);
  if (p.avg) m.userData.avg = rgb(p.avg); else if (!m.map) m.userData.avg = [m.color.r, m.color.g, m.color.b].map(x => Math.min(0.9, x * (1 - 0.6 * m.metalness)));
  if (p.emit) m.userData.emit = rgb(p.emit);
  attachKit(m, st, { methods: hooks.methods });
  if (hooks.name || hooks.key) m.name = hooks.name || hooks.key;
  return m;
}

// ---------- fully custom ----------
export function kitShader(engine, spec = {}) {
  const st = makeState(engine, spec);
  const { uniforms, vertex, world, fragment, scene, fog = true, sprite, params, defines, methods, key, name, castShadow, position, scale, ...rest } = spec;
  const m = sprite ? new THREE.SpriteNodeMaterial() : new THREE.MeshBasicNodeMaterial();
  m.lights = false; m.fog = false;
  for (const [n, v] of Object.entries(rest)) { if (v === undefined || !(n in m)) continue; if (n === 'color') m.color.setRGB(...rgb(v)); else m[n] = v; }
  if (scene && rest.transparent === undefined) m.transparent = true;
  if (m.transparent && rest.side === THREE.DoubleSide && rest.forceSinglePass === undefined) m.forceSinglePass = true;
  m._kit = st; st.noCast = !castShadow; st.cast = !!castShadow; st.rekey = () => {};
  const additive = m.blending === THREE.AdditiveBlending;
  const mk = () => st.owner.lib._for({ scene: !!scene, defines, char: !!spec.character });
  if (sprite) { if (position) m.positionNode = position; if (scale) m.scaleNode = scale; }
  else { st.vlib = st.owner.lib._for({ defines, global: true }); m.positionNode = flowNode(st); }
  m.colorNode = Fn((b) => {
    const k = mk();
    let P;
    if (sprite) P = cameraWorldMatrix.mul(vec4(positionView, 1)).xyz.toConst(); else P = positionWorld.toConst();
    const V = cameraPosition.sub(P).normalize().toConst();
    const N = sprite || !b.hasGeometryAttribute('normal') ? V : normalWorld;
    const f = { P, N, V, uv: sprite || b.hasGeometryAttribute('uv') ? uv() : vec2(0), vary: b.context.kitVary || {}, builder: b, screen: screenUV };
    let c = fragment(f, k); c = vec4(c).toConst();
    let col = c.rgb.max(vec3(0)).min(vec3(6e4));
    if (fog) col = additive ? col.mul(k.kitFog(P).a.oneMinus()) : k.kitApplyFog(col, P);
    if (b.renderer.getMRT()?.has('gN')) { gN.assign(vec4(packNormalToOctahedral(N), 1, 0)); gS.assign(vec4(0)); gA.assign(0); }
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
      const k = owner.lib._for({ baked: !!m.lightMap });
      const { P, V, N, Ng } = baseSurface(b);
      const s = makeSurface(P, N, diffuseColor.rgb.toConst(), phys ? pRough : float(m.isMeshPhongMaterial || m.isMeshPhongNodeMaterial ? Math.sqrt(2 / ((m.shininess || 30) + 2)) : 0.9), phys ? pMetal : float(0), V);
      s.Ng = Ng; s.alpha = diffuseColor.a;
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
