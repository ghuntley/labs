// Light on things that move through a baked set: characters, props and crowds.
// Every material keeps its own shading; the set's light field is fed into it through three's lighting model,
// so subsurface scattering, sheen, clearcoat, anisotropy, transmission and custom models all respond.
import * as THREE from './three.js';
import { Fn, Discard, float, vec3, vec4, normalView, normalViewGeometry, normalWorld, normalWorldGeometry, positionViewDirection, positionWorld,
  cameraWorldMatrix, cameraViewMatrix, cameraPosition, roughness, diffuseColor, diffuseContribution, specularColorBlended, specularF90,
  clearcoatRoughness, clearcoatNormalView, materialAlphaTest, materialEnvIntensity, tangentView, bitangentView, BRDF_GGX,
  output, max, min, mix, dot, pow, normalize, fwidth, varying } from '../vendor/three.tsl.js';
import { INV_PI, lum, lumJS, clamp, sstep, rgb, num, dither, ggx, envBRDF } from './common.js';
import { shIrradiance, objectLight, lightAt } from './light.js';

// ------------------------------------------------------------------ per-object parameters
const OBJ = ['c0', 'cx', 'cy', 'cz', 'keyDir', 'key', 'rim', 'rimDir', 'fillDir', 'fill', 'misc', 'sun'];
let IDLE = objectLight();
class ObjParam extends THREE.ReferenceNode {
  constructor(k, type) { super(k, type); }
  updateReference(s) { this.reference = s.object?._grl || IDLE; return this.reference; }
  getValueFromReference(o = this.reference) { return o[this.property].value; }
}
// The light of whichever attached object is being drawn. Usable in any material, across sets.
export const figureLight = Object.freeze(Object.fromEntries(OBJ.map(k => [k, new ObjParam(k, k === 'sun' ? 'float' : k === 'misc' ? 'vec4' : 'vec3')])));
const O = figureLight;
const toView = n => cameraViewMatrix.mul(vec4(n, 0)).xyz;
const toWorld = n => cameraWorldMatrix.mul(vec4(n, 0)).xyz;
const inShadowPass = b => !!b.material?.isShadowPassMaterial;

// ------------------------------------------------------------------ what a material asks for
const KINDS = { skin: 'skin', flesh: 'skin', face: 'skin', sss: 'skin', hair: 'hair', fur: 'hair', eye: 'eye', eyes: 'eye', cornea: 'eye', cloth: 'cloth', fabric: 'cloth' };
const HINT = [[/skin|face|head|body|flesh|hand|neck/i, 'skin'], [/hair|brow|lash|beard|moustache|mustache|fur|groom/i, 'hair'], [/eye|cornea|iris|sclera/i, 'eye']];

function options(mat) {
  const u = mat.userData || {}, g = (u.gr && typeof u.gr === 'object') ? u.gr : {}, get = k => g[k] ?? u[k];
  let shade = get('shade') ?? get('shading') ?? get('family');
  const so = shade && typeof shade === 'object' ? shade : {};
  if (shade && typeof shade === 'object') shade = so.kind || so.type;
  const pick = k => so[k] ?? get(k);
  let kind = typeof shade === 'string' ? KINDS[shade.toLowerCase()] || '' : '';
  const sss = pick('sss') ?? pick('subsurface');
  if (!kind && sss) kind = 'skin';
  const name = `${mat.name || ''}`;
  let hint = kind;
  if (!hint) { if (/brow|lash/i.test(name)) hint = 'hair'; else for (const [re, k] of [HINT[2], HINT[1], HINT[0]]) if (re.test(name)) { hint = k; break; } }
  const sssO = sss && typeof sss === 'object' && !sss.isNode ? sss : {};
  const soft = pick('softAlpha') ?? pick('alpha');
  const direct = pick('direct'), indirect = pick('indirect');
  return {
    kind, hint, sss: sssO.wrap ?? sssO.strength ?? (sss && typeof sss === 'object' && !sss.isNode ? 1 : sss), sssColor: sssO.color ?? pick('sssColor'),
    thickness: sssO.thickness ?? pick('thickness') ?? pick('translucency'), strand: pick('strand') ?? pick('hairTangent'), shift: pick('shift'), shine: pick('shine'),
    back: pick('backLight') ?? (kind === 'skin' || kind === 'hair' || hint === 'hair' || !!mat.useSSS),
    rim: pick('rim'), soft, scatter: pick('scatter'),
    direct: typeof direct === 'function' ? direct : null, indirect: typeof indirect === 'function' ? indirect : null, key: pick('key'),
    keepEnv: !!pick('keepEnv'),
  };
}
const fnode = (v, d) => (v && v.isNode ? float(v) : float(num(v, d)));
const cnode = (v, d) => (v && v.isNode ? vec3(v) : vec3(...rgb(v, d)));
const sig = v => (v && v.isNode ? 'n' + v.id : v === undefined ? '' : JSON.stringify(v));

// ------------------------------------------------------------------ the field
// Light arriving at a point, either the solved light of one figure or the probe volume itself.
function source(W, volume) {
  if (!volume) {
    // misc: reflection probe, its gain, height of the feet, how much dimmer the feet are
    const g = W.q.level > 0 ? O.misc.w.mul(positionWorld.y.sub(O.misc.z).smoothstep(0.0, 1.3).oneMinus()).oneMinus() : float(1);
    return { sh: O, key: O.key.mul(g), fill: O.fill.mul(g), g, keyDir: O.keyDir, sun: O.sun, probe: () => O.misc.x.add(0.5).toInt(), reflK: O.misc.y, P: positionWorld };
  }
  const G = W.G, P = positionWorld;
  const at = P.add(normalWorldGeometry.mul(0.3)).add(vec3(0, 0.3, 0));
  const n = W.probes.nodes(at), gain = W.bake.mul(W.figGain);
  const v = x => varying(x);
  const sh = { c0: v(max(n.c0.mul(gain), vec3(W.fig.floor * 0.6))), cx: v(n.cx.mul(gain)), cy: v(n.cy.mul(gain)), cz: v(n.cz.mul(gain)) };
  const s = v(n.sun);
  return { sh, key: null, keyDir: null, sun: W.shadow ? s.smoothstep(0, 0.15) : s, raw: s, volume: true, P, G,
    probe: () => W.refl.pickNode(W.local ? W.local(P) : P), reflK: null };
}

function sunVis(W, S, P, N, back) {
  if (!W.hasSun) return float(0);
  if (!W.shadow) return S.sun;
  // light that passes through skin or hair is looked up on the lit side of the body
  const at = back ? P.add(W.G.sunDir.mul(dot(N, W.G.sunDir).mul(-0.5).add(0.5).mul(0.12).add(0.01))) : P;
  const far = S.raw || S.sun;
  return W.shadow.sample(at, back ? normalize(mix(N, W.G.sunDir, 0.5)) : N, far).mul(S.sun);
}

function radiance(W, S, P, R, r, N) {
  let soft = shIrradiance(S.sh, R);
  if (S.key) soft = soft.add(S.key.mul(dot(R, S.keyDir).max(0).mul(0.6).add(0.1)));
  soft = soft.mul(INV_PI);
  if (!W.refl) return soft;
  const LP = W.local ? W.local(P) : P, s = W.refl.sample(S.probe(), LP, R, N, r);
  const k = S.reflK || lum(S.sh.c0).add(W.hasSun ? lum(W.G.sunCol).mul(S.raw).mul(0.25) : float(0)).add(0.02).div(W.refl.S.at(S.probe()).x.add(0.02)).clamp(0.15, 2);
  return mix(s.rad.mul(k).mul(W.reflGain), soft, r.smoothstep(0.5, 1).mul(0.6));
}

// TSL access to the light of a set, for materials that do all their shading themselves.
// Inside a material of an attached object it reads that object's light; `volume: true` reads the probe volume per point.
export function createField(W) {
  const G = W.G;
  const guard = (f, zero) => Fn(b => (inShadowPass(b) ? zero : f()))();
  const make = volume => {
    const S = () => source(W, volume);
    const F = {
      volume, level: W.q.level, taa: !!W.q.taa, hasSun: W.hasSun,
      sh: volume ? null : { c0: O.c0, cx: O.cx, cy: O.cy, cz: O.cz },
      keyDir: O.keyDir, key: O.key, fillDir: O.fillDir, fill: O.fill, rimDir: O.rimDir, rim: O.rim,
      sunDir: G.sunDir, sunColor: G.sunCol, time: G.time,
      // Irradiance on a surface facing N, without the sun and real-time lights. `whole` includes the key and fill.
      irradiance: (N = normalWorld, whole = true) => {
        const s = S(); let e = shIrradiance(s.sh, N);
        if (whole && !volume) e = e.add(O.key.mul(dot(N, O.keyDir).max(0))).add(O.fill.mul(dot(N, O.fillDir).max(0)));
        return volume ? e : e.mul(s.g);
      },
      sunVisibility: (P = positionWorld, N = normalWorldGeometry, back = false) => guard(() => sunVis(W, S(), P, N, back), float(1)),
      reflection: (R, rough = 0.3, P = positionWorld, N = normalWorld) => guard(() => radiance(W, S(), P, R, float(rough), N), vec3(0)),
      // Calls fn({ L, color, kind, shadow, soft }) for every directional source. Call it inside an Fn.
      each: (fn, { P = positionWorld, N = normalWorldGeometry, back = false, fill = true } = {}) => {
        if (W.hasSun) { const v = guard(() => sunVis(W, S(), P, N, back), float(1)).toVar(); fn({ L: G.sunDir, color: G.sunCol.mul(v), unshadowed: G.sunCol, shadow: v, kind: 'sun', soft: 0 }); }
        if (!volume) {
          const s = S();
          fn({ L: O.keyDir, color: s.key, unshadowed: s.key, shadow: float(1), kind: 'key', soft: 0.3 });
          if (fill) fn({ L: O.fillDir, color: s.fill, unshadowed: s.fill, shadow: float(1), kind: 'fill', soft: 0.5 });
        }
        G.lights.each(P, ({ L, col }) => fn({ L, color: col, unshadowed: col, shadow: float(1), kind: 'light', soft: 0.1 }), true, W.keys);
      },
      fog: (c, P = positionWorld) => (G.fog.on ? G.fog.apply(c, P) : c),
      dither: () => dither(G, 3, 11),
      ggx, envBRDF,
    };
    return F;
  };
  const F = make(false); F.at = make(true);
  return F;
}

// ------------------------------------------------------------------ built-in shading for skin, hair and eyes
function skinModel(o, s) {
  const k = fnode(o.sss, 1).toVar(), tint = cnode(o.sssColor, [1, 0.38, 0.22]).toVar();
  const thin = fnode(o.thickness, 0.25).toVar();
  const wrap = tint.mul(k.mul(0.55)).toVar();
  // red light travels furthest under the skin, so it follows the smoother shape
  const Nr = normalize(mix(normalView, normalViewGeometry, k.mul(0.7).saturate())).toVar(), Ng = normalize(mix(normalView, normalViewGeometry, k.mul(0.3).saturate())).toVar();
  return {
    direct(l, base, rl) {
      const keep = diffuseContribution.toVar(); diffuseContribution.assign(vec3(0));
      base(l);
      diffuseContribution.assign(keep);
      const d = vec3(dot(Nr, l.Lview), dot(Ng, l.Lview), dot(normalView, l.Lview)).toVar();
      const x = d.add(wrap).div(wrap.add(1)).saturate();
      const w = min(x.mul(x).mul(wrap.add(1)).div(wrap.mul(0.5).add(1)).mul(0.85).add(d.max(0).mul(0.15)), vec3(1));
      const back = pow(dot(positionViewDirection, l.Lview.add(normalView.mul(0.35)).normalize().negate()).saturate(), 4).mul(thin).mul(l.soft >= 0.25 ? 0.25 : 0.8);
      rl.directDiffuse.addAssign(keep.mul(l.color).mul(w).mul(INV_PI * 0.96).add(keep.mul(tint).mul(l.color).mul(back).mul(INV_PI)));
      // the sharper second lobe of oily skin
      if (s.hi) rl.directSpecular.addAssign(BRDF_GGX({ lightDirection: l.Lview, f0: specularColorBlended, f90: specularF90, roughness: max(roughness.mul(0.6), 0.2) }).mul(l.color).mul(d.z.max(0)).mul(l.soft >= 0.25 ? 0.1 : 0.25));
    },
    irr: (S, N) => {
      const Ngw = normalWorldGeometry, a = shIrradiance(S.sh, N), b = shIrradiance(S.sh, Ngw), c = S.sh.c0;
      return max(mix(mix(a, b, tint.mul(k).mul(0.6)), c, tint.mul(k).mul(0.25)), vec3(0));
    },
  };
}

function hairModel(o, s, b) {
  const hasT = b.geometry?.attributes?.tangent || b.geometry?.attributes?.uv;
  let T;
  if (o.strand && o.strand.isNode) T = toView(vec3(o.strand));
  else if (hasT) T = o.strand === 'u' || o.strand === 'x' ? tangentView : bitangentView;
  else T = toView(vec3(0, -1, 0));
  T = normalize(T.sub(normalView.mul(dot(T, normalView))).add(vec3(0, 1e-5, 0))).toVar();
  const shine = fnode(o.shine, 1).toVar(), jit = fnode(o.shift, 0).toVar();
  const T1 = normalize(T.add(normalView.mul(jit.add(0.08)))).toVar(), T2 = normalize(T.add(normalView.mul(jit.sub(0.12)))).toVar();
  const lobe = (t, H, e) => { const th = dot(t, H); return pow(max(th.mul(th).oneMinus(), 1e-4).sqrt(), e); };
  const e1 = mix(float(220), float(30), roughness.saturate()).toVar();
  const tint = diffuseColor.rgb.div(max(max(max(diffuseColor.r, diffuseColor.g), diffuseColor.b), 0.02)).toVar();
  return {
    direct(l, base, rl) {
      const d = dot(normalView, l.Lview).toVar(), H = normalize(l.Lview.add(positionViewDirection)).toVar();
      const wrap = d.mul(0.6).add(0.4).saturate();
      const through = pow(dot(positionViewDirection, l.Lview).negate().saturate(), 6).mul(l.soft >= 0.25 ? 0.2 : 0.6);
      rl.directDiffuse.addAssign(diffuseColor.rgb.mul(l.color).mul(wrap.mul(0.8).add(through)).mul(INV_PI));
      const vis = d.smoothstep(-0.3, 0.4).mul(shine).mul(l.soft >= 0.25 ? 0.5 : 1);
      const p1 = lobe(T1, H, e1).mul(0.09), p2 = lobe(T2, H, e1.mul(0.35)).mul(0.12);
      rl.directSpecular.addAssign(vec3(p1).add(tint.mul(diffuseColor.rgb.mul(2).add(0.3)).mul(p2)).mul(l.color).mul(vis));
    },
    refl: 0.5,
  };
}

function eyeModel(o, s, model) {
  if (model.clearcoat) return { refl: 1.3 };
  // a wet cornea over the iris
  const Nc = normalViewGeometry;
  return {
    direct(l, base, rl) {
      base(l);
      rl.directSpecular.addAssign(min(BRDF_GGX({ lightDirection: l.Lview, f0: vec3(0.03), f90: float(1), roughness: float(0.08), normalView: Nc }).mul(l.color).mul(dot(Nc, l.Lview).max(0)), vec3(30)));
    },
    after(rad, rl) {
      const R = toWorld(positionViewDirection.negate().reflect(Nc));
      rl.indirectSpecular.addAssign(rad(R, float(0.04)).mul(envBRDF(vec3(0.03), float(0.05), max(dot(Nc, positionViewDirection), 1e-3))).mul(1.3));
    },
  };
}

function clothModel(o, s, model) {
  if (model.sheen) return {};
  return {
    direct(l, base, rl) {
      base(l);
      const H = normalize(l.Lview.add(positionViewDirection)), s2 = max(dot(normalView, H).saturate().pow2().oneMinus(), 0.01);
      rl.directSpecular.addAssign(mix(diffuseColor.rgb, vec3(1), 0.3).mul(l.color).mul(s2.mul(s2).mul(dot(normalView, l.Lview).max(0)).mul(0.25)));
    },
    after(rad, rl, irr) { rl.indirectDiffuse.addAssign(mix(diffuseColor.rgb, vec3(1), 0.3).mul(irr).mul(INV_PI).mul(dot(normalView, positionViewDirection).saturate().oneMinus().pow(4).mul(0.7))); },
  };
}

// ------------------------------------------------------------------ feeding a lighting model
class FigureLight extends THREE.LightingNode {
  constructor(W, rec) { super(); this.W = W; this.rec = rec; }
  setup(builder) {
    const W = this.W, G = W.G, ctx = builder.context, model = ctx.lightingModel, st = model?._gr;
    if (!st) return;
    const { S, o, rec } = st, N = normalWorld, P = positionWorld, rl = ctx.reflectedLight, phys = st.phys, hi = W.q.level > 0;
    const M = st.M;
    let e0 = M.irr ? M.irr(S, N) : shIrradiance(S.sh, N); if (S.g) e0 = e0.mul(S.g);
    const irr = e0.toVar();
    const rad = (R, r) => { let c = radiance(W, S, P, R, r, N).mul(materialEnvIntensity); if (M.refl !== undefined) c = c.mul(M.refl); return c; };

    if (o.indirect) {
      const s = st.surface();
      const r2 = phys ? roughness : float(0.8);
      const R = normalize(mix(s.V.negate().reflect(N), N, r2.mul(r2).mul(r2).mul(r2)));
      o.indirect({ E: irr, radiance: (d = R, r = r2) => rad(d, float(r)), R, sh: S.sh, ao: ctx.ambientOcclusion, base: () => this.ambient(builder, st, irr, rad) }, { diffuse: rl.indirectDiffuse, specular: rl.indirectSpecular }, s);
    } else this.ambient(builder, st, irr, rad);

    if (S.key) {
      if (hi) { st.direct(O.keyDir, S.key.toVar(), 'key', 0.28); st.direct(O.fillDir, S.fill.toVar(), 'fill', 0.45); }
      else ctx.irradiance.addAssign(O.key.mul(dot(N, O.keyDir).max(0)).add(O.fill.mul(dot(N, O.fillDir).max(0))));
      const rk = num(o.rim, o.kind === 'eye' ? 0 : 1);
      if (hi && rk > 0) {
        // a gentle rim that lifts the silhouette off the background
        const nv = dot(normalView, positionViewDirection).saturate(), edge = nv.oneMinus().pow(3.5).mul(dot(N, O.rimDir).mul(0.8).add(0.25).saturate());
        rl.indirectDiffuse.addAssign(O.rim.mul(edge).mul(diffuseColor.rgb.mul(1.1).add(0.025)).mul(INV_PI * rk).mul(ctx.ambientOcclusion));
      }
    }
    if (M.after && hi) M.after(rad, rl, irr);
    G.lights.each(P, ({ L, col }) => { st.direct(L, col, 'light', 0.08); }, true, W.keys);
  }
  ambient(builder, st, irr, rad) {
    const ctx = builder.context, model = ctx.lightingModel, W = this.W;
    if (st.ownEnv) ctx.irradiance.assign(irr); else ctx.irradiance.addAssign(irr);
    if (!st.phys || st.ownEnv) return;
    if (W.q.level === 0) { ctx.radiance.addAssign(irr.mul(INV_PI)); if (model.clearcoatRadiance) model.clearcoatRadiance.addAssign(irr.mul(INV_PI)); return; }
    if (model instanceof THREE.PhysicalLightingModel) { model.indirectRadiance(rad, builder); return; }
    const r2 = roughness.mul(roughness);
    ctx.radiance.addAssign(rad(normalize(mix(toWorld(positionViewDirection.negate().reflect(normalView)), normalWorld, r2.mul(r2))), roughness));
    if (model.clearcoatRadiance) model.clearcoatRadiance.addAssign(rad(toWorld(positionViewDirection.negate().reflect(clearcoatNormalView)), clearcoatRoughness));
  }
}

function wrapModel(W, rec, model, builder) {
  const G = W.G, o = rec.o, base = model.direct.bind(model), start = model.start.bind(model);
  const phys = model instanceof THREE.PhysicalLightingModel || !!builder.material.isMeshStandardNodeMaterial || rec.phys;
  const stock = model.constructor === THREE.PhysicalLightingModel || (model.useSSS !== undefined && Object.getPrototypeOf(model.constructor) === THREE.PhysicalLightingModel && builder.material.thicknessColorNode !== undefined);
  const st = model._gr = { rec, o, phys, stock, ownEnv: rec.ownEnv, M: {} };
  let rl = null;
  const call = (l) => {
    const a = { lightDirection: l.Lview, lightColor: l.color, lightNode: l.node, reflectedLight: rl, shadow: l.shadow, unshadowedColor: l.unshadowed, kind: l.kind, softness: l.soft };
    if (o.direct) o.direct(l, { diffuse: rl.directDiffuse, specular: rl.directSpecular }, st.surface(), () => base(a, builder));
    else if (st.M.direct) st.M.direct(l, () => base(a, builder), rl);
    else base(a, builder);
  };
  // Broad sources give broad highlights.
  const widen = (soft, fn) => {
    if (!phys || soft <= 0 || W.q.level === 0) return fn();
    const r0 = roughness.toVar(); roughness.assign(max(r0, model.anisotropy === true ? Math.max(soft, 0.5) : soft));
    let c0 = null;
    if (model.clearcoat === true) { c0 = clearcoatRoughness.toVar(); clearcoatRoughness.assign(max(c0, Math.min(soft, 0.16))); }
    fn();
    roughness.assign(r0); if (c0) clearcoatRoughness.assign(c0);
  };
  st.surface = () => st.s ||= { P: positionWorld, N: normalWorld, Ng: normalWorldGeometry, V: cameraPosition.sub(positionWorld).normalize(), Nview: normalView, Vview: positionViewDirection,
    albedo: diffuseColor.rgb, rough: phys ? roughness : float(0.8), material: builder.material, builder, field: W.field };
  st.direct = (L, color, kind, soft) => {
    const l = { L, Lview: toView(L).toVar(), color, unshadowed: color, shadow: float(1), kind, soft, node: rec.node };
    l.base = () => base({ lightDirection: l.Lview, lightColor: color, lightNode: rec.node, reflectedLight: rl }, builder);
    if (soft >= 0.25 && st.stock && !o.direct && !st.M.direct && W.q.level > 0) {
      // A source pulled out of the ambient field is broad: part of its diffuse wraps around, and it does not
      // shine through thin parts the way a small lamp would.
      const keep = diffuseContribution.toVar(); diffuseContribution.assign(vec3(0));
      const d = dot(normalView, l.Lview), w = d.add(soft * 1.2).div(1 + soft * 1.2).saturate();
      const sss = model.useSSS; if (sss) model.useSSS = false;
      widen(soft, () => call(l));
      if (sss) model.useSSS = true;
      diffuseContribution.assign(keep);
      rl.directDiffuse.addAssign(keep.mul(color).mul(w.mul(w).mul(0.5).add(w.mul(0.5))).mul(INV_PI * 0.95));
      return;
    }
    widen(soft, () => call(l));
  };
  model.start = b => {
    rl = b.context.reflectedLight;
    st.S = source(W, rec.volume); if (st.S.g) st.S.g = st.S.g.toVar();
    const s = { hi: W.q.level >= 2 };
    if (W.q.level > 0 && phys && !o.direct) st.M = o.kind === 'skin' ? skinModel(o, s) : o.kind === 'hair' ? hairModel(o, s, b) : o.kind === 'eye' ? eyeModel(o, s, model) : o.kind === 'cloth' ? clothModel(o, s, model) : {};
    return start(b);
  };
  model.direct = (a, b) => {
    const light = a.lightNode?.light;
    if (light && light._grPooled) return; // arrives through the pool
    if (light && light === W.sunLight) {
      const raw = a.lightNode.baseColorNode || a.lightColor;
      const recv = !W.shadow || b.object.receiveShadow || builder.material.receivedShadowNode;
      const vis = (recv ? sunVis(W, st.S, builder.material.receivedShadowPositionNode || positionWorld, normalWorldGeometry, o.back) : float(st.S.sun)).toVar();
      const v = rec.ownGate ? float(rec.ownGate(vis)).toVar() : vis;
      const col = raw.mul(v).toVar();
      const l = { L: G.sunDir, Lview: a.lightDirection, color: col, unshadowed: raw, shadow: v, kind: 'sun', soft: 0, node: a.lightNode };
      l.base = () => base({ ...a, lightColor: col }, b);
      return call(l);
    }
    if (!o.direct && !st.M.direct) return base(a, b);
    const l = { L: toWorld(a.lightDirection), Lview: a.lightDirection, color: a.lightColor, unshadowed: a.lightColor, shadow: float(1), kind: 'light', soft: 0, node: a.lightNode };
    l.base = () => base(a, b);
    return call(l);
  };
  return model;
}

// ------------------------------------------------------------------ attaching to a material
const UNLIT = m => m.isMeshBasicNodeMaterial || m.isShadowNodeMaterial || m.isVolumeNodeMaterial || m.isMeshMatcapNodeMaterial || m.isMeshNormalNodeMaterial || m.isSpriteNodeMaterial || m.isPointsNodeMaterial || m.isLineBasicNodeMaterial;
const optedOut = m => { const u = m.userData || {}; return !!(u.noAttach || u.grSkip || u.kitSkip || u.attach === false || u.gr === false); };

function hook(rec, mat, name, make) {
  const own = Object.prototype.hasOwnProperty.call(mat, name), prev = mat[name];
  const next = make(prev);
  mat[name] = next;
  rec.undo.push(() => { if (mat[name] !== next) return; if (own) mat[name] = prev; else delete mat[name]; });
}
function put(rec, mat, name, v) {
  const own = Object.prototype.hasOwnProperty.call(mat, name), prev = mat[name];
  mat[name] = v;
  rec.undo.push(() => { if (mat[name] !== v) return; if (own) mat[name] = prev; else delete mat[name]; });
}

let hookId = 0; const hookIds = new WeakMap();
const idOf = f => { if (!f) return ''; if (!hookIds.has(f)) hookIds.set(f, ++hookId); return hookIds.get(f); };

// Gives a node material the light of the figure it is drawn for. The material itself is kept, so that
// whatever its owner changes on it later still shows. One program serves every figure of a set.
export function lightFigure(W, mat, volume = false, person = false) {
  if (mat._gr) { if (mat._gr.W === W) return mat; unlight(mat); }
  const o = options(mat), G = W.G;
  const rec = { W, o, volume, person, undo: [], phys: !!mat.isMeshStandardNodeMaterial };
  const lit = mat.lights === true && !UNLIT(mat) && !mat.fragmentNode && !mat.lightsNode;
  const cover = !mat.transparent && !mat.fragmentNode && (mat.alphaToCoverage || o.soft === true || o.soft === 'dither' || o.soft === 'soft' || o.soft === 'coverage');
  rec.cls = (o.scatter ?? (o.kind === 'skin' || (o.hint === 'skin' && !!mat.useSSS))) ? 2 : 1;
  const key = `|gr${W.uid}:${volume ? 'v' : 'f'}:${lit ? 1 : 0}${cover ? 'c' : ''}${rec.cls}${person ? 'p' : ''}:${o.kind}:${o.back ? 'b' : ''}:${[o.sss, o.sssColor, o.thickness, o.strand, o.shift, o.shine, o.rim].map(sig).join(',')}:${o.key ?? idOf(o.direct) + '.' + idOf(o.indirect)}`;
  hook(rec, mat, 'customProgramCacheKey', prev => function () { return prev.call(this) + key; });
  hook(rec, mat, 'setupObserver', prev => function (b) { const ob = prev.call(this, b); if (ob) ob.hasNode = true; return ob; });

  if (lit) {
    rec.ownEnv = o.keepEnv && !!(mat.envNode || mat.envMap);
    rec.ownGate = mat.receivedShadowNode || null;
    rec.node = new FigureLight(W, rec);
    hook(rec, mat, 'setupLightingModel', prev => function (b) { const m = prev.call(this, b); return m ? wrapModel(W, rec, m, b) : m; });
    hook(rec, mat, 'setupMaterialLightings', prev => function (b) {
      let list;
      if (rec.ownEnv) list = prev.call(this, b);
      else {
        const env = this.setupEnvironment, had = Object.prototype.hasOwnProperty.call(this, 'setupEnvironment');
        this.setupEnvironment = () => null;
        try { list = prev.call(this, b); } finally { if (had) this.setupEnvironment = env; else delete this.setupEnvironment; }
      }
      return [...list, rec.node];
    });
  }
  if (cover) {
    // No multisampling here: coverage becomes a dither that temporal antialiasing resolves into soft edges.
    const cut = mat.alphaTest > 0 ? mat.alphaTest : 0.5;
    if (!(mat.alphaTest > 0)) put(rec, mat, 'alphaTest', cut); // also lets the shadow pass see the cut-out
    const width = typeof o.soft === 'number' ? o.soft : o.soft ? 0.5 : 0.3;
    hook(rec, mat, 'setupDiffuseColor', prev => function (b) {
      const at = this._alphaTest, an = this.alphaTestNode, a2c = this.alphaToCoverage;
      this._alphaTest = 0; this.alphaTestNode = null; this.alphaToCoverage = true;
      try { prev.call(this, b); } finally { this._alphaTest = at; this.alphaTestNode = an; this.alphaToCoverage = a2c; }
      const a = diffuseColor.a.toVar(), th = an ? float(an) : materialAlphaTest;
      if (W.q.taa) {
        const w = max(fwidth(a), width), c = a.sub(th).div(w).add(0.5).saturate().mul(a.smoothstep(0.0, 0.04));
        Discard(c.lessThanEqual(dither(G, 13, 7).mul(0.98).add(0.01)));
      } else Discard(a.lessThan(th));
      diffuseColor.a.assign(1);
    });
  }
  if (mat.fragmentNode && !mat.fragmentNode.isOutputStructNode && W.gbuf) {
    // a bare fragment node would leave the surface buffers unwritten
    hook(rec, mat, 'setupOutput', prev => function (b, out) {
      const r = prev.call(this, b, out), rt = b.renderer.getRenderTarget(), m = b.renderer.getMRT();
      if (!m || !rt || rt.textures.length < 2 || inShadowPass(b)) return r;
      output.assign(vec4(r));
      return THREE.TSL.mrt({ [rt.texture.name]: output }).merge(m);
    });
  }
  if (!mat.transparent && (mat.transmission > 0 || mat.transmissionNode || mat.backdropNode)) G.lateSolid = true;
  mat._gr = rec; (W.patched ||= new Set()).add(mat);
  mat.needsUpdate = true;
  return mat;
}
export function unlight(mat) {
  const rec = mat._gr; if (!rec) return;
  for (let i = rec.undo.length - 1; i >= 0; i--) rec.undo[i]();
  rec.W.patched?.delete(mat); delete mat._gr; mat.needsUpdate = true;
}

// Classic materials become node materials once per set; later edits to the original are carried over.
const MIRROR = ['opacity', 'emissiveIntensity', 'roughness', 'metalness', 'visible', 'transparent', 'depthWrite', 'side', 'map', 'alphaTest', 'clearcoat', 'sheen', 'envMapIntensity'];
function convert(W, src) {
  const conv = W.conv ||= new Map();
  let c = conv.get(src);
  if (c) return c.mat;
  let mat = null;
  try { mat = W.G.renderer.library.fromMaterial(src); } catch { mat = null; }
  if (!mat) return src;
  mat._grSrc = src;
  const keys = MIRROR.filter(k => k in src);
  c = { mat, src, keys, last: keys.map(k => src[k]), v: src.version };
  conv.set(src, c);
  const drop = () => { unlight(mat); mat.dispose(); conv.delete(src); src.removeEventListener('dispose', drop); };
  src.addEventListener('dispose', drop); c.drop = drop;
  return mat;
}
export function syncConverted(W) {
  if (!W.conv) return;
  for (const c of W.conv.values()) {
    for (let i = 0; i < c.keys.length; i++) { const v = c.src[c.keys[i]]; if (v !== c.last[i]) { c.last[i] = v; c.mat[c.keys[i]] = v; } }
    if (c.src.version !== c.v) { c.v = c.src.version; c.mat.needsUpdate = true; }
  }
}
export function releaseFigures(W) {
  if (W.patched) for (const m of [...W.patched]) unlight(m);
  if (W.conv) for (const c of [...W.conv.values()]) c.drop();
}

// ------------------------------------------------------------------ one figure
function measure(obj) {
  const b = new THREE.Box3(), t = new THREE.Box3(); let n = 0, many = false, skinned = false;
  obj.updateWorldMatrix(true, true);
  obj.traverse(o => {
    if (!o.isMesh || !o.geometry) return;
    n++; if (o.isSkinnedMesh) skinned = true;
    if (o.isInstancedMesh || o.isBatchedMesh || o.geometry.isInstancedBufferGeometry || o.count > 1) many = true;
    try {
      if (o.isInstancedMesh) { if (!o.boundingBox) o.computeBoundingBox(); if (o.boundingBox) b.union(t.copy(o.boundingBox).applyMatrix4(o.matrixWorld)); return; }
      if (o.isBatchedMesh) { if (!o.boundingBox) o.computeBoundingBox(); if (o.boundingBox) b.union(t.copy(o.boundingBox).applyMatrix4(o.matrixWorld)); return; }
      const g = o.geometry; if (!g.boundingBox) g.computeBoundingBox();
      if (g.boundingBox && !g.boundingBox.isEmpty()) b.union(t.copy(g.boundingBox).applyMatrix4(o.matrixWorld));
    } catch { /* unmeasurable */ }
  });
  return { b, n, many, skinned };
}

export class Figure {
  constructor(W, obj, o = {}) {
    this.W = W; this.obj = obj; this.o = o; this.L = objectLight();
    this.s = { sh: new Float32Array(12), sun: 1 }; this.cur = new Float32Array(13); this.fresh = true;
    this.p = new THREE.Vector3(); this.last = new THREE.Vector3(1e9, 0, 0); this.offset = o.offset ?? 1;
    this.meshes = []; this.watched = []; this.level = 0; this.tick = 0;
    this.onAdd = e => { if (e.child && !this.dead) { this.bind(e.child); if (!this.measured) this.fit(); } };
    obj._grFigure = this;
    this.fit();
  }
  fit() {
    const o = this.o, { b, n, many, skinned } = measure(this.obj);
    this.measured = n > 0;
    const sz = b.isEmpty() ? new THREE.Vector3(0.5, 1.7, 0.5) : b.getSize(new THREE.Vector3());
    const span = Math.max(sz.x, sz.z);
    // crowds and large things read the probe volume wherever each part of them stands
    this.volume = !!(o.crowd ?? o.volume ?? o.field ?? ((many && (span > 2.5 || o.crowd !== false && b.isEmpty())) || span > 8));
    // a body in a T pose is as wide as it is tall
    const person = o.person ?? o.character ?? (!this.volume && sz.y > 1.0 && sz.y < 2.5 && (span < 1.5 || (skinned && span < 2.6)));
    this.person = person;
    this.radius = o.radius ?? (person ? clamp(Math.min(Math.max(sz.x, sz.z) * 0.4, 0.3), 0.15, 0.3) : clamp(span * 0.4, 0.08, 1.5));
    this.height = o.height ?? clamp(sz.y, 0.1, 4);
    this.base = b.isEmpty() ? 0 : b.min.y - this.obj.getWorldPosition(_d).y;
    if (Math.abs(this.base) > 3) this.base = 0;
    if (o.offset === undefined && person) this.offset = clamp(this.base + sz.y * 0.6, 0.3, 1.6);
  }
  material(src) {
    const W = this.W;
    if (!src || src.isSurface || optedOut(src)) return src;
    if (src.isNodeMaterialInstance) { if (src.nodeMaterial && !optedOut(src.nodeMaterial)) lightFigure(W, src.nodeMaterial, this.volume, this.person); return src; }
    let m = src;
    if (!m.isNodeMaterial) { if (m.isShaderMaterial) return src; m = convert(W, src); if (m === src) return src; }
    return lightFigure(W, m, this.volume, this.person);
  }
  bindOne(o) {
    const W = this.W;
    o._grl = this.L; o._grOwner = this;
    if (o.userData?.noAttach) return;
    const m = o.material;
    o.material = Array.isArray(m) ? m.map(x => this.material(x)) : this.material(m);
    o._grMat = o.material;
    const m0 = [].concat(o.material)[0];
    if (o._grCast === undefined) {
      o._grCast = o.castShadow;
      const u = m0?.userData || {}, ou = o.userData || {};
      const want = ou.castShadow ?? ou.shadow ?? u.castShadow ?? u.gr?.castShadow;
      const solid = m0 && !(m0.transparent && !m0.depthWrite) && !(m0.transmission > 0.5) && m0.blending !== THREE.AdditiveBlending && m0.colorWrite !== false;
      const on = !!W.q.shadow && (W.hasSun || !!W.keys);
      o.castShadow = on && this.o.shadow !== false && (want !== undefined ? !!want : !!solid || o.castShadow);
      o.receiveShadow = on && (ou.receiveShadow ?? u.receiveShadow ?? this.o.receiveShadow ?? true) !== false;
    }
    if (!this.meshes.includes(o)) this.meshes.push(o);
  }
  bind(root = this.obj) {
    const walk = o => {
      if (o !== this.obj && o._grFigure && o._grFigure !== this && !o._grFigure.dead) return;
      if (o._grWatch !== this) { o._grWatch = this; o.addEventListener('childadded', this.onAdd); this.watched.push(o); }
      if (o.isMesh) this.bindOne(o);
      for (const c of o.children) walk(c);
    };
    walk(root);
  }
  // Picks up materials swapped in after attaching.
  rescan() {
    for (const o of this.meshes) if (o.material !== o._grMat && o._grOwner === this) this.bindOne(o);
  }
  dispose() {
    if (this.dead) return; this.dead = true;
    for (const o of this.watched) { o.removeEventListener('childadded', this.onAdd); if (o._grWatch === this) delete o._grWatch; }
    for (const o of this.meshes) if (o._grOwner === this) { delete o._grOwner; delete o._grCast; delete o._grMat; delete o._grl; }
    if (this.obj._grFigure === this) delete this.obj._grFigure;
    this.watched = []; this.meshes = [];
  }
  update(dt = 0) {
    const W = this.W, G = W.G, pr = W.probes; if (!pr) return this.s;
    if (dt > 0 && (this.tick++ & 7) === 0) this.rescan();
    this.obj.getWorldPosition(this.p); const foot = this.p.y + this.base; this.foot = foot;
    this.p.y += this.offset;
    const jump = this.p.distanceToSquared(this.last) > 9;
    pr.sample(this.p, this.s);
    // average a little around the body so that walking past a probe does not pop
    if (this.person) {
      _acc.fill(0); let sw = 0;
      for (const [x, y, z, w] of TAPS) { _t.set(this.p.x + x, this.p.y + y, this.p.z + z); pr.sample(_t, _s); for (let i = 0; i < 12; i++) _acc[i] += _s.sh[i] * w; _acc[12] += _s.sun * w; sw += w; }
      for (let i = 0; i < 12; i++) this.s.sh[i] = _acc[i] / sw; this.s.sun = _acc[12] / sw;
    }
    const kk = this.fresh || jump ? 1 : dt > 0 ? 1 - Math.exp(-dt * 7) : 0;
    for (let i = 0; i < 12; i++) this.cur[i] += (this.s.sh[i] - this.cur[i]) * kk;
    this.cur[12] += (this.s.sun - this.cur[12]) * kk;
    this.fresh = false; this.last.copy(this.p);
    this.solve();
    return this.s;
  }
  solve() {
    const W = this.W, G = W.G, L = this.L, c = this.cur, look = W.fig, sh = _sh;
    const gain = W.bake.value * (this.o.gain ?? 1) * look.gain;
    for (let i = 0; i < 12; i++) sh[i] = c[i] * gain;
    // pull the strongest direction out of the harmonics as a key light, which gives form and highlights
    let dx = lumJS(sh[3], sh[4], sh[5]), dy = lumJS(sh[6], sh[7], sh[8]), dz = lumJS(sh[9], sh[10], sh[11]);
    const dl = Math.hypot(dx, dy, dz), a0 = Math.max(lumJS(sh[0], sh[1], sh[2]), 1e-5);
    let key = [0, 0, 0];
    if (dl > 1e-5) {
      dx /= dl; dy /= dl; dz /= dl;
      // prefer a nearby lamp's exact direction when it agrees with the measured one
      let best = 0, bl = null;
      for (const l of W.lamps) { const e = lightAt(l, this.p, _la); if (e > best && _la.dir.x * dx + _la.dir.y * dy + _la.dir.z * dz > 0.6) { best = e; bl = _kd.copy(_la.dir); } }
      if (bl) { dx = dx * 0.4 + bl.x * 0.6; dy = dy * 0.4 + bl.y * 0.6; dz = dz * 0.4 + bl.z * 0.6; const n = Math.hypot(dx, dy, dz) || 1; dx /= n; dy /= n; dz /= n; }
      const share = W.q.level > 0 ? 0.85 : 0;
      // one ratio for all channels, so that neither part shifts in hue
      const al = [0, 1, 2].map(i => Math.max(0, sh[3 + i] * dx + sh[6 + i] * dy + sh[9 + i] * dz));
      let r = share; for (let i = 0; i < 3; i++) if (al[i] > 1e-6) r = Math.min(r, Math.max(sh[i], 0) * 3.4 / (al[i] * 2));
      for (let i = 0; i < 3; i++) {
        const e = al[i] * 2 * r;
        key[i] = e; sh[i] -= e * 0.25; sh[3 + i] -= e * 0.5 * dx; sh[6 + i] -= e * 0.5 * dy; sh[9 + i] -= e * 0.5 * dz;
      }
    } else { dx = 0; dy = 1; dz = 0; }
    // what is left must not swing below zero on the far side
    { let s = 1; for (let i = 0; i < 3; i++) { const l = Math.hypot(sh[3 + i], sh[6 + i], sh[9 + i]), lim = Math.max(sh[i], 0) * 0.8; if (l > lim && l > 0) s = Math.min(s, lim / l); } for (let i = 3; i < 12; i++) sh[i] *= s; }
    // keep within a readable range
    const sunE = W.hasSun ? W.sunLum * c[12] * 0.25 : 0;
    let lv = a0, k = 1;
    const lo = look.floor, hi = look.ceil;
    if (lv > hi) { const o = lv - hi; k = (hi + o / (1 + o / (hi * 0.8))) / lv; }
    const lift = Math.max(0, lo - (lv * k + sunE * 0.5));
    // ease strong colour casts a little
    const grey = this.person ? look.grey : look.grey * 0.5;
    for (let b = 0; b < 12; b += 3) { const m = lumJS(sh[b], sh[b + 1], sh[b + 2]); for (let i = 0; i < 3; i++) sh[b + i] = (sh[b + i] + (m - sh[b + i]) * grey) * k; }
    { const m = lumJS(...key); key = key.map(v => (v + (m - v) * grey) * k); }
    const hue = [0, 1, 2].map(i => { const m = lumJS(c[0], c[1], c[2]); return m > 1e-4 ? 0.6 + 0.4 * clamp(c[i] / m, 0, 2) : 1; });
    for (let i = 0; i < 3; i++) { sh[i] += hue[i] * lift * 0.6; sh[6 + i] += hue[i] * lift * 0.25; }
    lv = lv * k + lift; this.level = lv + sunE;

    // soft fill from beside the camera, only as much as the side facing it lacks
    const cam = _t.setFromMatrixPosition(G.camera.matrixWorld).sub(this.p); const cd = cam.length() || 1; cam.divideScalar(cd);
    // on the side the key comes from, so that the two do not cancel each other's modelling
    const sgn = (dx * cam.z - dz * cam.x) >= 0 ? 1 : -1;
    this.side = this.side === undefined ? sgn : this.side + (sgn - this.side) * 0.05;
    let fx = cam.x + cam.z * 0.7 * this.side, fy = cam.y + 0.4, fz = cam.z - cam.x * 0.7 * this.side; const fn = Math.hypot(fx, fy, fz) || 1; fx /= fn; fy /= fn; fz /= fn;
    const facing = Math.max(0, lumJS(sh[0], sh[1], sh[2]) + lumJS(sh[3], sh[4], sh[5]) * cam.x + lumJS(sh[6], sh[7], sh[8]) * cam.y + lumJS(sh[9], sh[10], sh[11]) * cam.z)
      + lumJS(...key) * Math.max(0, dx * cam.x + dy * cam.y + dz * cam.z) + (W.hasSun ? W.sunLum * c[12] * Math.max(0, G.sunDir.value.dot(cam)) : 0);
    const want = this.person ? Math.max(0, Math.max(lo * 1.6, Math.min(lv, 1.1 - 0.5 * (W.night || 0)) * 0.95) - facing) * look.fill * (this.o.fill ?? 1) : 0;
    L.fillDir.value.set(fx, fy, fz); L.fill.value.set(hue[0] * want * 1.7, hue[1] * want * 1.7, hue[2] * want * 1.7);

    // rim from behind and above, in the colour of the light around
    let rx = -cam.x + dx * 0.8, ry = 0.55 + Math.max(dy, 0) * 0.5, rz = -cam.z + dz * 0.8; const rn = Math.hypot(rx, ry, rz) || 1;
    L.rimDir.value.set(rx / rn, ry / rn, rz / rn);
    const rk = (this.o.rim ?? 1) * look.rim * (this.person ? 1 : 0.4) * (0.3 + Math.min(lv, 1.5) * 1.1);
    const kl = Math.max(lumJS(...key), 1e-4);
    L.rim.value.set(...[0, 1, 2].map(i => (hue[i] * 0.6 + (kl > 0.01 ? clamp(key[i] / kl, 0, 2.5) : 1) * 0.4) * rk));

    L.c0.value.set(sh[0], sh[1], sh[2]); L.cx.value.set(sh[3], sh[4], sh[5]); L.cy.value.set(sh[6], sh[7], sh[8]); L.cz.value.set(sh[9], sh[10], sh[11]);
    L.keyDir.value.set(dx, dy, dz); L.key.value.set(key[0], key[1], key[2]);
    // with shadow maps the map decides; the probe only vetoes places the bake knows are enclosed
    L.sun.value = !W.hasSun ? 0 : W.shadow ? sstep(0.0, 0.15, c[12]) : c[12];
    if (W.shadow && !W.shadow.whole) L.sun.value = c[12] + (sstep(0, 0.15, c[12]) - c[12]) * (1 - sstep(W.shadow.splits.at(-1) * 0.7, W.shadow.splits.at(-1), cd));
    if (W.refl) {
      const lp = W.localJS ? W.localJS(this.p, _l2) : this.p, i = W.refl.pick(lp), s = W.refl.list[i].sh[0];
      L.misc.value.x = i; L.misc.value.y = clamp((a0 * k + lift + sunE + 0.02) / (s + 0.02), 0.15, 1.6);
    }
    // legs stand in dimmer, more enclosed light than the head
    let grad = 0;
    if (this.person && W.q.level > 0) {
      const pr = W.probes; pr.sample(_t.set(this.p.x, this.foot + 0.3, this.p.z), _s);
      const low = lumJS(_s.sh[0], _s.sh[1], _s.sh[2]) * gain;
      grad = clamp(1 - low / a0, 0.15, 0.5);
    }
    this.grad = this.grad === undefined ? grad : this.grad + (grad - this.grad) * 0.1;
    L.misc.value.z = this.foot; L.misc.value.w = this.grad;
  }
}
const TAPS = [[0, 0, 0, 2], [0, 0.5, 0, 1.5], [0, -0.5, 0, 0.7], [0.35, 0, 0, 0.6], [-0.35, 0, 0, 0.6], [0, 0, 0.35, 0.6], [0, 0, -0.35, 0.6]];
const _acc = new Float32Array(13), _sh = new Float32Array(12), _s = { sh: new Float32Array(12), sun: 0 }, _t = new THREE.Vector3(), _kd = new THREE.Vector3(), _l2 = new THREE.Vector3(), _la = { dir: new THREE.Vector3(), col: [0, 0, 0] };
const _d = new THREE.Vector3();

// Light for meshes that share a patched material without being attached themselves.
export function idleLight(W, mean, sun) {
  const L = objectLight(); L.c0.value.set(...mean); L.sun.value = sun; L.misc.value.set(0, 1, 0, 0); IDLE = L; return L;
}
