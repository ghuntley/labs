// Shading for skin, eyes, hair and cloth. Every kind of surface has one shader program; numbers and
// textures are read from the mesh being drawn (mesh._cp). Light arrives through three's lighting model,
// so the same code serves baked sets (js/gfx/figure.js) and plain three.js lights.
import * as THREE from '../gfx/three.js';
import { Fn, Discard, float, int, ivec2, vec2, vec3, vec4, texture, uv, attribute, varying, property, max, min, mix, dot, cross, length, abs, pow, exp, sin, cos, floor, fract,
  select, step, dFdx, dFdy, fwidth, normalize, reflect, refract, sign, log2, saturate,
  positionWorld, positionGeometry, normalGeometry, normalWorldGeometry, tangentLocal, modelWorldMatrix, cameraPosition, cameraViewMatrix, cameraWorldMatrix,
  faceDirection, diffuseColor, roughness, metalness, screenCoordinate, interleavedGradientNoise } from '../vendor/three.tsl.js';
import { INV_PI, lum, ggx, envBRDF, rolloffNode, dither } from '../gfx/common.js';
import { LOOK as T, FACE } from './tuning.js';
import { solid, arrayTexture } from './textures.js';

// ------------------------------------------------------------------ per-mesh parameters
const NP = 14, NT = 4;
const BLANK = {};
for (let i = 0; i < NP; i++) BLANK['p' + i] = new THREE.Vector4(0, 0, 0, 0);
const WHITE = solid(128, 128, 128);
for (let i = 0; i < NT; i++) BLANK['t' + i] = WHITE;
BLANK.maps = arrayTexture(new Uint8Array([128, 128, 159, 0, 128, 128, 159, 0, 128, 128, 159, 0, 128, 128, 159, 0]), 1, 4, false, 1);

class Param extends THREE.ReferenceNode {
  updateReference(s) { this.reference = s.object?._cp || BLANK; return this.reference; }
}
const P_ = Array.from({ length: NP }, (_, i) => new Param('p' + i, 'vec4'));
const T_ = Array.from({ length: NT }, (_, i) => new Param('t' + i, 'texture'));
const MAPS = new Param('maps', 'texture');

/** A block of parameters for one mesh. `shared` (the figure's light) fills the first slots. */
export const LIGHT_SLOTS = 5;
export function params(shared, tex = []) {
  const p = { maps: BLANK.maps };
  for (let i = 0; i < NP; i++) p['p' + i] = i < LIGHT_SLOTS && shared ? shared[i] : new THREE.Vector4(0, 0, 0, 0);
  for (let i = 0; i < NT; i++) p['t' + i] = tex[i] || WHITE;
  p.set = (i, x = 0, y = 0, z = 0, w = 0) => { p['p' + (i + LIGHT_SLOTS)].set(x, y, z, w); return p; };
  p.col = (i, c, w = 0) => p.set(i, c.r, c.g, c.b, w);
  p.at = i => p['p' + (i + LIGHT_SLOTS)];
  return p;
}
const U = i => P_[i + LIGHT_SLOTS];
// Figure light, solved once a frame in light.js:
//  0 gain rgb, shaping      1 ambient (irradiance / pi) rgb, light on the face
//  2 soft key direction, exposure      3 weights of the left and right baked keys, 1 / mean response, fill kept
//  4 fill rgb, rim strength
const [LG, LA, LK, LW, LF] = P_;

// ------------------------------------------------------------------ helpers
const gN = property('vec3', 'castN');
const ss = (a, b, x) => { // smoothstep that also accepts a falling edge
  if (typeof a === 'number' && typeof b === 'number') return a < b ? x.smoothstep(a, b) : x.smoothstep(b, a).oneMinus();
  const t = saturate(x.sub(a).div(float(b).sub(a))); return t.mul(t).mul(float(3).sub(t.mul(2)));
};
const safe = (v, d = vec3(0, 1, 0)) => { const l = length(v); return select(l.greaterThan(1e-6), v.div(max(l, 1e-6)), d); };
const toView = n => cameraViewMatrix.mul(vec4(n, 0)).xyz;
const toWorld = n => cameraWorldMatrix.mul(vec4(n, 0)).xyz;
const objDir = n => modelWorldMatrix.mul(vec4(n, 0)).xyz;
const p5 = x => { const x2 = x.mul(x); return x2.mul(x2).mul(x); };
const unpackN = v => v.mul(2).sub(1);

function frame(P, N, st) {
  const q0 = dFdx(P).toVar(), q1 = dFdy(P).toVar(), s0 = dFdx(st).toVar(), s1 = dFdy(st).toVar();
  const a = cross(q1, N), b = cross(N, q0);
  const t = a.mul(s0.x).add(b.mul(s1.x)).toVar(), bt = a.mul(s0.y).add(b.mul(s1.y)).toVar();
  const det = max(dot(t, t), dot(bt, bt)), sc = float(1).div(max(det, 1e-30).sqrt());
  // normal maps are stored with +y up the image; textures load top row first
  return { T: t.mul(sc).toVar(), B: bt.mul(sc).negate().toVar(), q0, q1, s0, s1 };
}
const bend = (f, N, n) => normalize(f.T.mul(n.x).add(f.B.mul(n.y)).add(N));

// Diffuse response of skin after pre-integrated scattering: each channel is a Lambert term blurred by how far that colour travels.
const scatter = Fn(([nl, k]) => {
  const s = vec3(0.30, 0.13, 0.07).mul(k), x = nl.div(s).clamp(-8, 40);
  const g = s.mul(exp(x.mul(x).mul(-0.5)).mul(0.4).add(x.div(exp(x.mul(-1.7).max(-30)).add(1))));
  return g.div(s.mul(0.12).add(1)).clamp(0, 1);
}, { nl: 'vec3', k: 'float', return: 'vec3' });
const bleed = (nl, k) => { const b = nl.sub(0.02).div(0.22); return vec3(1.0, 0.32, 0.18).mul(exp(b.mul(b).negate()).mul(k)); };
const through = Fn(([L, V, N, thin]) => {
  const H = normalize(L.add(N.mul(0.4)));
  const fwd = dot(V, H).negate().saturate().pow2(), back = dot(N, L).mul(-0.9).add(0.1).saturate();
  return mix(vec3(1.0, 0.16, 0.07), vec3(1.0, 0.36, 0.2), thin.mul(thin)).mul(fwd.mul(1.1).add(back.mul(0.3)).mul(thin));
}, { L: 'vec3', V: 'vec3', N: 'vec3', thin: 'float', return: 'vec3' });
const lobe = Fn(([nh, nv, nl, a]) => {
  const a2 = a.mul(a), d = nh.mul(nh).mul(a2.sub(1)).add(1);
  const vis = float(0.5).div(max(nl.mul(nv.mul(a.oneMinus()).add(a)).add(nv.mul(nl.mul(a.oneMinus()).add(a))), 1e-4));
  return a2.mul(INV_PI).div(d.mul(d)).mul(vis);
}, { nh: 'float', nv: 'float', nl: 'float', a: 'float', return: 'float' });
// Two lobes of skin: a broad one from the surface and a tighter one from its film of oil.
const skinSpec = Fn(([L, V, N, r]) => {
  const H = normalize(L.add(V).add(N.mul(1e-4))), nh = dot(N, H).saturate(), nv = max(dot(N, V), 0.02), nl = dot(N, L).saturate(), vh = dot(V, H).saturate();
  const r1 = min(r.mul(1.05), 1), r2 = max(r.mul(0.68), 0.18);
  return p5(vh.oneMinus()).mul(0.972).add(0.028).mul(mix(lobe(nh, nv, nl, r1.mul(r1)), lobe(nh, nv, nl, r2.mul(r2)), 0.18)).mul(nl);
}, { L: 'vec3', V: 'vec3', N: 'vec3', r: 'float', return: 'float' });
// Occlusion that lets red through, as light bouncing inside skin does.
const skinAO = Fn(([a]) => {
  const c = vec3(0.9, 0.5, 0.4);
  return max(vec3(a), c.mul(2.0404).sub(0.3324).mul(a).add(c.mul(-4.7951).add(0.6417)).mul(a).add(c.mul(2.7552).add(0.6903)).mul(a));
}, { a: 'float', return: 'vec3' });
// Shading by the soft key: shadows on skin run warm.
const warm = Fn(([m, k]) => {
  const b = m.sub(0.62).div(0.25);
  const w = pow(vec3(max(m, 1e-3)), vec3(0.82, 1.04, 1.1)).add(vec3(1.0, 0.3, 0.15).mul(exp(b.mul(b).negate()).mul(k)));
  return select(m.greaterThanEqual(1), vec3(m), w);
}, { m: 'float', k: 'float', return: 'vec3' });
const specOcc = (nv, ao, r) => pow(nv.add(ao), exp2n(r)).sub(1).add(ao).saturate();
const exp2n = r => exp(r.mul(-16).sub(1).mul(Math.LN2));
const limit = (c, k) => rolloffNode(min(c, vec3(100)).mul(LK.w), float(k), float(1)).div(max(LK.w, 1e-3));
const fuzzL = (L, V, N) => { const e = dot(N, V).saturate().oneMinus().pow2(), nl = dot(N, L); return e.mul(e).mul(2).mul(nl.mul(0.8).add(0.25).saturate()).add(e.mul(0.25).mul(nl.saturate())); };

// ------------------------------------------------------------------ lighting model
class Model extends THREE.LightingModel {
  constructor(prog, s) { super(); this.prog = prog; this.s = s; }
  isRequired() { return true; }
  start(b) {
    const s = this.s;
    s.D = vec3(0).toVar(); s.S = vec3(0).toVar(); s.X = vec3(0).toVar(); s.E = vec3(0).toVar();
    s.gr = this._gr || null; s.rad = null;
    super.start(b);
  }
  direct(a) {
    const s = this.s, L = toWorld(a.lightDirection).toVar(), c = vec3(a.lightColor).toVar();
    const kind = a.kind || 'light', soft = a.softness || 0;
    let raw = c, vis = float(1);
    if (a.unshadowedColor) { raw = vec3(a.unshadowedColor); vis = float(a.shadow); }
    else if (a.lightNode?.baseColorNode && a.lightNode.shadowNode) { raw = vec3(a.lightNode.baseColorNode); vis = float(a.lightNode.shadowNode); }
    if (kind === 'fill' && this.prog.ownFill) return;
    this.prog.direct(s, { L, c, raw, vis, kind, soft, broad: soft >= 0.25 });
  }
  indirect(b) {
    const s = this.s, ctx = b.context, rl = ctx.reflectedLight;
    const E = (s.gr ? s.E.add(ctx.irradiance) : ctx.irradiance).mul(INV_PI).toVar();
    const rad = s.rad || ((R, r) => {
      // without a baked set, a soft sky over a darker ground stands in for reflections
      const sky = mix(float(0.35), float(1.5), R.y.mul(0.5).add(0.5).smoothstep(0.35, 0.75));
      return E.mul(mix(sky, float(1), r)).add(ctx.radiance);
    });
    const out = this.prog.finish(s, E, rad);
    rl.indirectDiffuse.assign(max(out.d, vec3(0))); rl.indirectSpecular.assign(max(out.s, vec3(0)));
  }
}
// On baked sets the ambient light and reflections are handed over here.
function takeIndirect(i, acc, sf) {
  const s = sf.builder.context.lightingModel.s;
  s.E.assign(i.E); s.rad = i.radiance; s.sh = i.sh;
}

class CastMaterial extends THREE.MeshStandardNodeMaterial {
  static get type() { return 'CastMaterial'; }
  constructor(prog) {
    super(); this._prog = prog; this.name = 'cast-' + prog.kind;
    Object.assign(this.userData, { indirect: takeIndirect, key: 'cast', ssr: false }, prog.hint);
    if (prog.params) this.setValues(prog.params);
    if (prog.shadowMask) this.maskShadowNode = prog.shadowMask;
    if (prog.position) this.positionNode = prog.position;
  }
  customProgramCacheKey() { return 'cast:' + this._prog.key; }
  setupObserver(b) { const o = super.setupObserver(b); if (o) o.hasNode = true; return o; }
  setupDiffuseColor(b) {
    const P = positionWorld.toVar(), V = normalize(cameraPosition.sub(P)).toVar();
    const s = b.context.cast = { P, V, alpha: float(1), metal: float(0) };
    this._prog.surface(s, b);
    gN.assign(s.N); diffuseColor.assign(vec4(s.alb, s.alpha)); roughness.assign(s.rough); metalness.assign(s.metal);
  }
  setupVariants() {}
  setupNormal() { return toView(gN); }
  setupEnvironment() { return null; }
  setupLightingModel(b) { return new Model(this._prog, b.context.cast); }
}

// ------------------------------------------------------------------ skin lighting
function skinLight(prog, q, head) {
  prog.ownFill = true;
  prog.direct = (s, l) => {
    const nl = dot(s.N, l.L).toVar(), ng = dot(s.Ng, l.L).toVar();
    const c = l.c;
    if (q === 0) { s.D.addAssign(c.mul(nl.mul(0.8).add(0.2).saturate()).mul(INV_PI)); return; }
    const k = s.sss.mul(0.9).add(0.55).mul(T.scatter);
    // red light loses the fine relief, blue keeps it; shadow edges bleed red as well
    const nn = vec3(mix(nl, ng, 0.7), mix(nl, ng, 0.35), mix(nl, ng, 0.1));
    let sc = scatter(nn, k).add(bleed(ng, s.sss.mul(T.bleed)));
    if (l.broad) sc = mix(sc, vec3(nl.add(0.4).div(1.4).saturate().pow2()), 0.35);
    const vis = l.kind === 'sun' ? pow(vec3(max(l.vis, 1e-4)), vec3(0.7, 1.0, 1.1)) : vec3(l.vis);
    s.D.addAssign(vec3(l.raw).mul(vis).mul(mix(vec3(nl.saturate()), sc, step(0.01, s.sss))).mul(INV_PI));
    s.X.addAssign(vec3(l.raw).mul(mix(l.vis, float(1), 0.25)).mul(through(l.L, s.V, s.Ng, s.thin)).mul(l.broad ? INV_PI * 0.3 : INV_PI));
    const r = l.broad ? max(s.rough, 0.5) : s.rough;
    s.S.addAssign(limit(c.mul(skinSpec(l.L, s.V, s.N, r)).mul(s.spec).mul(l.broad ? T.spec * 0.6 : T.spec), 0.5));
    if (q >= 2) s.D.addAssign(c.mul(fuzzL(l.L, s.V, s.Ng)).mul(s.fuzz).mul(INV_PI));
  };
  prog.finish = (s, E, rad) => {
    const ao = skinAO(s.ao).toVar();
    if (q === 0) return { d: E.mul(ao).add(s.D.mul(mix(vec3(1), ao, 0.4))).mul(s.alb).mul(LG.rgb), s: vec3(0) };
    const K = LK.xyz, amb = LA.rgb, fill = LF.rgb, here = max(LA.w, 1e-4);
    const shapeK = LG.w.mul(s.shapeK).toVar();
    const live = dot(s.N, K).add(0.15).div(1.15).saturate().mul(2).toVar();
    let m = live;
    if (head) {
      const w = vec3(LW.x, LW.y, max(LW.x.add(LW.y).oneMinus(), 0));
      const baked = dot(s.baked, w).mul(LW.z).mul(dot(s.N.sub(s.Ng), K).mul(1.6).add(1).clamp(0.5, 1.6));
      m = mix(live, baked, s.bakeK);
    }
    m = m.sub(1).mul(T.contrast).add(1).clamp(0.12, 2.2).toVar();
    const bk = s.sss.mul(T.bleed);
    const bodyI = E.mul(mix(vec3(1), warm(mix(float(1), min(live, 2), 0.5), bk), shapeK)).add(fill.mul(min(live, 2).mul(0.7).add(0.3)));
    let ind, dir = s.D;
    if (head) {
      const wm = warm(m, bk).toVar();
      ind = mix(bodyI, mix(E, amb.mul(wm), shapeK).add(fill.mul(mix(vec3(1), wm, max(shapeK, 0.6)))), s.faceK).toVar();
      dir.mulAssign(mix(vec3(1), warm(min(m, 1.8), bk), shapeK.mul(0.35).mul(s.faceK)));
    } else ind = bodyI.toVar();
    const out = s.inside.oneMinus();
    const edge = dot(s.Ng, s.V).saturate().oneMinus().toVar();
    // rim from behind and above, in the colour of the light around
    const rimD = normalize(vec3(K.x.negate(), 0.55, K.z.negate()).add(s.V.mul(-0.8))).toVar();
    const hue = amb.add(fill).add(1e-4).div(max(lum(amb.add(fill)), 1e-4));
    const rimC = mix(vec3(1), hue, 0.6).mul(here).mul(LF.w).mul(T.rim).toVar();
    dir.addAssign(rimC.mul(edge.pow(3)).mul(dot(s.Ng, rimD).mul(0.7).add(0.4).saturate()).mul(s.ao).mul(out));
    s.X.addAssign(through(rimD, s.V, s.Ng, s.thin).mul(here).mul(LF.w).mul(0.5));
    s.X.addAssign(through(K, s.V, s.Ng, s.thin).mul(lum(amb.add(fill))).mul(shapeK).mul(0.4));
    s.X.addAssign(vec3(1.0, 0.3, 0.18).mul(s.thin.mul(s.thin)).mul(lum(amb)).mul(0.08));
    // a soft sheen from the key, so skin lit by ambient light alone still has a surface
    const sp = min(skinSpec(K, s.V, s.N, max(s.rough, 0.42)).mul(9), 4);
    s.S.addAssign(amb.add(fill).mul(sp).mul(s.spec).mul(shapeK).mul(T.sheen).mul(ss(0.6, 1.5, m)).mul(s.ao).mul(out));
    const fz = edge.pow2();
    ind.addAssign(amb.add(fill).mul(fz.mul(fz)).mul(s.fuzz).mul(1.5));
    ind.mulAssign(ao); dir.mulAssign(mix(vec3(1), ao, 0.5));
    const thru = s.X.mul(s.ao.mul(0.4).add(0.6)).mul(out).mul(T.through).toVar();
    thru.divAssign(thru.r.div(here.mul(2.5)).add(1));
    const g = LG.rgb, gl = lum(g).toVar();
    const o = ind.add(dir).mul(s.alb).mul(g).toVar();
    // skin never turns to pure orange
    const mx = max(max(o.r, o.g), o.b), mn = min(min(o.r, o.g), o.b), amx = max(max(s.alb.r, s.alb.g), s.alb.b), amn = min(min(s.alb.r, s.alb.g), s.alb.b);
    const sat = mx.sub(mn).div(max(mx, 1e-6)), own = amx.sub(amn).div(max(amx, 1e-6)), cap = min(max(float(T.satMax), own.add(0.06)), 0.95);
    o.assign(mix(vec3(lum(o)), o, min(cap.div(max(sat, 1e-4)), 1)));
    o.addAssign(thru.mul(mix(s.alb, vec3(lum(s.alb)).mul(vec3(1.5, 0.9, 0.7)), 0.5)).mul(gl));
    // reflections of the surroundings
    const nv = max(dot(s.N, s.V), 1e-3).toVar(), r2 = s.rough.mul(s.rough);
    const R = normalize(mix(reflect(s.V.negate(), s.N), s.N, r2.mul(r2)));
    const env = q >= 2 ? rad(R, max(s.rough, 0.3)) : E;
    const sg = mix(float(1), gl.clamp(0.3, 2.5), 0.85);
    const spec = s.S.mul(mix(float(1), s.ao, 0.6)).add(env.mul(envBRDF(vec3(0.028), s.rough, nv)).mul(s.spec).mul(specOcc(nv, s.ao, s.rough)).mul(0.8));
    return { d: o, s: limit(spec.mul(sg), 0.8) };
  };
}

const blob = (p, c, r) => { const d = vec3(abs(p.x), p.y, p.z).sub(vec3(...c)).div(vec3(...r)); return exp(dot(d, d).negate()); };

// Head. t0 albedo, t1 normal + cavity, t2 occlusion, roughness, hair.
// U0 tone, relief   U1 hair colour, scalp   U2 left wrinkles, left lid shut   U3 right wrinkles, right lid shut
// U4 roughness bias, pores, flush, pallor   U5 specular, shade under a hat brim, age, sweat
function skinProgram(C, q) {
  const prog = { kind: 'skin', hint: { backLight: true, scatter: true } };
  const X = C.tex;
  prog.surface = s => {
    const st = uv().toVar(), H4 = attribute('aHead', 'vec4'), H = H4.xyz.toVar();
    const Ng = s.Ng = normalWorldGeometry.toVar();
    const tone = U(0).rgb, alb = T_[0].sample(st).rgb.toVar();
    const fm = T_[2].sample(st).rgb.toVar(), h0 = texture(X.head0, st).rgb.toVar();
    const spread = h0.r.sub(0.4).mul(5).saturate().toVar(), thin = h0.r.sub(0.6).mul(2.5).saturate();
    const ext = ss(0.1, 0.4, h0.r).toVar(), lip = h0.g, lid = h0.b;
    const side = ss(-0.012, 0.012, H.x);
    const W = mix(U(3), U(2), side).toVar(), shut = W.w;
    const ax = abs(H.x).toVar();
    const inside = s.inside = ext.oneMinus().mul(ss(0.05, 0.04, ax)).mul(ss(0.035, 0.025, abs(H.y.sub(0.235)))).toVar();
    const flesh = () => { const dp = ss(0.075, 0.125, H.z.add(ax.mul(0.6))); return { dp, c: mix(vec3(0.035, 0.008, 0.007), mix(tone.mul(vec3(0.6, 0.3, 0.28)), vec3(0.16, 0.04, 0.035), 0.6), dp) }; };
    s.faceK = ss(0.135, 0.195, H.y).toVar();
    if (q === 0) {
      const scalp = H4.w.mul(U(1).w);
      alb.assign(mix(alb, mix(alb.mul(0.5), U(1).rgb, 0.9), scalp));
      s.alb = mix(alb, flesh().c, inside).toVar(); s.ao = fm.r; s.N = Ng; s.rough = float(0.6); return;
    }
    const fn = T_[1].sample(st).rgb.toVar();
    const pr = texture(X.pores, st.mul(T.poreTiles)).toVar(), pr2 = texture(X.pores, st.mul(T.poreTiles * 0.37).add(0.37)).toVar();
    const cav = fn.z, own = fm.b;
    alb.mulAssign(pr2.b.mul(0.06).add(0.97));
    alb.mulAssign(mix(vec3(0.86, 0.80, 0.78), vec3(1), cav));
    const front = ss(0.05, 0.09, H.z).toVar();
    const cheek = blob(H, [0.040, 0.272, 0.11], [0.024, 0.020, 0.05]).mul(front).toVar(), nose = blob(H, [0.0, 0.268, 0.14], [0.018, 0.016, 0.03]).mul(front).toVar();
    const sock = blob(H, [0.031, 0.302, 0.11], [0.022, 0.014, 0.04]).mul(front).toVar();
    alb.mulAssign(mix(vec3(1), vec3(1.06, 0.84, 0.82), U(4).z.mul(cheek.add(nose.mul(0.6)).add(0.25).saturate())));
    alb.assign(mix(alb, vec3(lum(alb)).mul(vec3(1.08, 1.0, 0.97)), U(4).w.mul(0.45)));
    const scalp = ss(0, 1, H4.w.add(pr.a.sub(0.5).mul(H4.w).mul(H4.w.oneMinus()).mul(1.0))).mul(U(1).w).saturate().toVar();
    alb.assign(mix(alb, mix(alb.mul(0.5), U(1).rgb, 0.92), scalp));
    // folds driven by expression
    const wW = W.xyz.mul(vec3(0.9, 0.85, 0.9)).mul(FACE.wrinkles).toVar();
    const wrk = dot(texture(X.wrinkle, st).rgb, wW).saturate().toVar();
    let wsl = vec2(0);
    if (q >= 2) {
      const o = 2.2 / 512, at = (x, y) => dot(texture(X.wrinkle, st.add(vec2(x, y))).rgb, wW);
      wsl = vec2(at(o, 0).sub(at(-o, 0)), at(0, -o).sub(at(0, o))).mul(1.1).clamp(-0.5, 0.5);
    }
    alb.mulAssign(vec3(0.07, 0.11, 0.11).mul(wrk).oneMinus());
    const ao = fm.r.mul(scalp.mul(0.3).oneMinus()).mul(wrk.mul(0.15).oneMinus()).toVar();
    const lidOpen = shut.mul(ss(0.1, 0.6, lid)).oneMinus().toVar();
    ao.assign(mix(float(0.85), ao, lidOpen));
    // the shade a hat brim throws on the brow
    const brim = ss(0.27, 0.345, H.y).mul(U(5).y).toVar();
    ao.mulAssign(brim.mul(0.55).oneMinus());
    s.baked = texture(X.head1, st).rgb.mul(2.4).mul(brim.mul(0.5).oneMinus()).toVar();
    s.bakeK = lidOpen.mul(s.faceK).toVar();
    const F = flesh();
    alb.assign(mix(alb, F.c, inside)); ao.assign(mix(ao, F.dp.mul(0.3).add(0.3), inside));
    s.shapeK = inside.oneMinus();
    const nearEye = ss(0.02, 0.012, abs(H.y.sub(0.302)));
    const rgh = mix(max(fm.g, 0.36), fm.g, max(nearEye.mul(shut.oneMinus()), lip));
    s.rough = rgh.add(U(4).x).add(T.rough).add(pr2.b.sub(0.5).mul(0.08)).add(pr.r.sub(0.5).mul(0.1)).add(scalp.mul(0.3)).sub(U(5).w.mul(0.15)).clamp(0.15, 1).toVar();
    const pk = U(4).y.mul(cheek.add(nose).saturate().mul(0.5).add(0.5)).mul(sock.mul(0.8).oneMinus()).mul(lip.oneMinus()).mul(ss(0.2, 0.4, h0.r));
    const n2 = unpackN(fn.xy).mul(U(0).w).mul(lidOpen).add(unpackN(pr.xy).mul(pk)).add(wsl);
    s.N = bend(frame(s.P, Ng, st), Ng, n2).toVar();
    const hairFree = scalp.oneMinus();
    s.sss = spread.mul(0.5).add(0.5).mul(ext).mul(scalp.mul(0.8).oneMinus()).toVar();
    s.thin = thin.mul(hairFree).mul(mix(float(0.5), float(1), ss(0.05, 0.065, ax))).toVar();
    s.spec = hairFree.mul(0.6).add(0.4).mul(own.mul(0.5).oneMinus()).mul(ss(0.3, 0.8, fm.r)).mul(inside.oneMinus()).mul(0.75).mul(U(5).x).mul(cav.mul(cav))
      .mul(mix(float(1.3), float(0.8), ss(0.4, 0.65, fm.g))).mul(brim.mul(0.6).oneMinus()).toVar();
    s.ao = ao.mul(mix(float(1), cav, 0.5)).toVar();
    s.fuzz = hairFree.mul(own.oneMinus()).mul(lip.oneMinus()).mul(sock.mul(0.7).oneMinus()).mul(nose.mul(0.5).oneMinus()).mul(ss(0.5, 0.9, fm.r)).mul(inside.oneMinus()).mul(cav).mul(T.fuzz).toVar();
    s.alb = alb;
  };
  skinLight(prog, q, true);
  return prog;
}

// Hands. U0 tone, roughness bias
function handProgram(C, q) {
  const prog = { kind: 'hands', hint: { backLight: true, scatter: true } }, X = C.tex;
  prog.surface = s => {
    const st = uv().toVar(), Ng = s.Ng = normalWorldGeometry.toVar(), thin = attribute('aThin', 'vec4').x;
    const bm = texture(X.hands, st).rgb.toVar(), nm = texture(X.handsN, st).rgb.toVar();
    const alb = U(0).rgb.mul(bm.r.mul(1.25)).mul(mix(vec3(1), vec3(1.06, 0.86, 0.84), bm.g)).toVar();
    alb.assign(mix(alb, alb.mul(vec3(1.12, 1.05, 1.08)).add(0.03), bm.b));
    s.alb = alb; s.ao = nm.b.toVar(); s.inside = float(0); s.shapeK = float(0.6);
    if (q === 0) { s.N = Ng; s.rough = float(0.6); return; }
    const pr = texture(X.pores, st.mul(vec2(24, 12))).toVar();
    alb.mulAssign(pr.b.mul(0.06).add(0.97));
    s.rough = float(0.54).add(U(0).w).sub(bm.b.mul(0.2)).add(pr.b.sub(0.5).mul(0.06)).clamp(0.15, 1).toVar();
    s.N = bend(frame(s.P, Ng, st), Ng, unpackN(nm.xy).mul(1.2).add(unpackN(pr.xy).mul(0.3))).toVar();
    s.sss = thin.mul(0.4).add(0.5).toVar(); s.thin = thin.toVar(); s.spec = float(0.75).add(bm.b.mul(0.4)).toVar();
    s.fuzz = bm.b.oneMinus().mul(T.fuzz * 0.7).toVar();
  };
  skinLight(prog, q, false);
  return prog;
}

// ------------------------------------------------------------------ mouth
// U0 jaw opening, steel teeth
function mouthProgram(C, q) {
  const prog = { kind: 'mouth', hint: { rim: 0, castShadow: false }, ownFill: true };
  prog.surface = s => {
    const a = attribute('aMouth', 'vec4'), st = uv();
    const tex = texture(C.tex.mouth, st).rgb.mul(vec3(0.78, 0.74, 0.72)).toVar();
    s.steel = a.x.mul(U(0).y).toVar();
    // deeper in the mouth less light arrives
    s.depth = ss(0.085, 0.128, a.y.add(a.z.mul(0.5))).toVar();
    s.alb = mix(tex, vec3(0.42, 0.43, 0.45).mul(lum(tex).mul(1.2).add(0.3)), s.steel).toVar();
    s.N = s.Ng = normalWorldGeometry.toVar(); s.rough = mix(float(0.35), float(0.25), s.steel).toVar(); s.metal = s.steel;
  };
  prog.direct = (s, l) => {
    const nl = dot(s.N, l.L);
    s.D.addAssign(l.c.mul(nl.mul(0.6).add(0.4).saturate()).mul(INV_PI));
    if (q > 0) s.S.addAssign(ggx(s.N, s.V, l.L, max(s.rough, l.soft), mix(vec3(0.03), vec3(0.5), s.steel)).mul(l.c));
  };
  prog.finish = (s, E) => {
    const tot = E.add(LF.rgb).add(s.D).toVar(), hue = tot.add(1e-5).div(max(lum(tot), 1e-5));
    const here = max(LA.w, lum(tot).mul(0.5));
    const open = U(0).x.mul(2.5).saturate().mul(0.5).add(0.6);
    const k = mix(float(0.25), float(1), s.depth).mul(open);
    const ind = mix(vec3(1), hue, 0.8).mul(here).mul(T.mouthLight).mul(k).add(s.D.mul(0.12).mul(k));
    const spec = limit(s.S, 0.15).mul(mix(float(0.3), float(1), s.steel)).add(vec3(here).mul(s.steel).mul(dot(s.N, LK.xyz).mul(0.5).add(0.5)).mul(0.25)).mul(k);
    return { d: ind.mul(s.alb).mul(mix(float(1), float(0.5), s.steel)).mul(LG.rgb), s: spec.mul(LG.rgb) };
  };
  return prog;
}

// ------------------------------------------------------------------ eyes
// aEye: direction on the eyeball, side. The eyeball turns in the vertex shader's outputs; its sphere stays put.
// U0 iris, pupil   U1 inner iris, brightness of the white   U2 left opening   U3 right opening
// U4 left yaw, pitch; right yaw, pitch   U5 head x axis, drop of the iris   U6 head y axis, tears   U7 head z axis, closure
function eyeProgram(C, q) {
  const prog = { kind: 'eye', hint: { rim: 0, castShadow: false }, ownFill: true };
  const IR = 0.40;
  // head-space direction -> eye space and back
  const rot = (v, yaw, pitch, inv) => {
    const cy = cos(yaw), sy = sin(yaw).mul(inv ? -1 : 1), cp = cos(pitch), sp = sin(pitch).mul(inv ? -1 : 1);
    const Y = a => vec3(a.x.mul(cy).add(a.z.mul(sy)), a.y, a.z.mul(cy).sub(a.x.mul(sy)));
    const Xp = a => vec3(a.x, a.y.mul(cp).add(a.z.mul(sp)), a.z.mul(cp).sub(a.y.mul(sp)));
    return inv ? Xp(Y(v)) : Y(Xp(v));
  };
  prog.surface = s => {
    const A = attribute('aEye', 'vec4'), h = normalize(A.xyz).toVar(), side = A.w;
    const left = side.greaterThan(0);
    const lids = select(left, U(2), U(3)).toVar(), g = select(left, U(4).xy, U(4).zw).toVar();
    const hx = U(5).xyz, hy = U(6).xyz, hz = U(7).xyz;
    const toH = v => vec3(dot(v, hx), dot(v, hy), dot(v, hz)), toW = v => hx.mul(v.x).add(hy.mul(v.y)).add(hz.mul(v.z));
    const e = rot(h, g.x, g.y, true).toVar(), v = rot(toH(s.V), g.x, g.y, true).toVar();
    const ec = e.xy.sub(vec2(0, U(5).w)).toVar(), r0 = length(ec).toVar(), aa = max(fwidth(r0), 0.004).toVar();
    // refract through the cornea, which bulges over the eyeball, and meet the dished iris behind it
    const cn = normalize(vec3(ec, max(float(0.62 * 0.62).sub(r0.mul(r0)), 0.04).sqrt())).toVar();
    let ip = ec;
    if (q > 0) {
      const rd = refract(v.negate(), normalize(mix(e, cn, 0.7)), float(1 / 1.376)).toVar();
      const zp = Math.sqrt(1 - IR * IR) - 0.10, tt = float(zp).sub(e.z).div(min(rd.z, -0.1));
      ip = ec.add(rd.xy.mul(tt.clamp(0, 0.5)));
    }
    const soft = max(float(0.045), aa);
    const irisM = s.iris = ss(float(IR).sub(soft), soft.mul(0.8).add(IR), r0).oneMinus().mul(step(0, e.z)).toVar();
    const qq = ip.div(IR).toVar(), r = length(qq).toVar(), pupil = U(0).w;
    const rr = select(r.lessThan(pupil), r.div(pupil).mul(0.34), r.sub(pupil).div(pupil.oneMinus()).mul(0.66).add(0.34));
    const qd = qq.div(max(r, 1e-4));
    const tuv = d => vec2(d.x.mul(side), d.y.negate()).add(0.5);
    const it = texture(C.tex.eye, tuv(qd.mul(min(rr, 1)).mul(0.25))).rgb.toVar();
    const iris = mix(U(0).rgb, U(1).rgb, it.g).mul(mix(float(1), it.r.mul(2), 0.8)).toVar();
    const limb = ss(0.74, 1.0, max(r, r0.mul(0.98 / IR))).toVar();
    iris.mulAssign(limb.mul(0.6).oneMinus());
    const pw = max(pupil.mul(0.12), aa.div(IR));
    iris.mulAssign(ss(pupil.sub(pw), pupil.add(pw), r));
    // light gathered by the cornea brightens the lower iris, the lid shades the upper
    iris.mulAssign(ss(0.5, -0.8, qq.y).mul(limb.oneMinus()).mul(0.45).add(0.72));

    const hxs = h.x.mul(side), span = lids.y.sub(lids.x);
    const u = hxs.sub(lids.x).div(span).saturate().toVar(), uc = lids.x.negate().div(span).clamp(0.1, 0.9).toVar();
    const arc = pow(max(select(u.lessThan(uc), sin(u.div(uc).mul(1.5708)), sin(u.oneMinus().div(uc.oneMinus()).mul(1.5708))), 1e-4), 0.7).toVar();
    const mid = mix(lids.w, lids.z, 0.25), top = mix(mid, lids.z, arc), bot = mix(mid, lids.w, arc);
    const dTop = top.sub(h.y), dBot = h.y.sub(bot).toVar(), edge = min(u, u.oneMinus()).toVar();
    const occ = s.occ = mix(float(0.22), float(1), ss(-0.02, 0.40, dTop)).mul(mix(float(0.62), float(1), ss(-0.02, 0.14, dBot))).mul(mix(float(0.42), float(1), ss(0, 0.36, edge))).toVar();

    const veins = texture(C.tex.eye, tuv(e.xy.mul(0.5))).b, wb = U(1).w;
    const scl = vec3(0.43, 0.385, 0.355).mul(wb).toVar();
    scl.assign(mix(scl.mul(vec3(0.84, 0.86, 0.92)), scl, ss(IR, IR * 1.35, r0)));
    scl.mulAssign(ss(IR * 1.15, 0.95, r0).mul(0.3).oneMinus());
    const corner = ss(0.4, 0.0, edge);
    scl.assign(mix(scl, vec3(0.38, 0.24, 0.21).mul(wb), corner.mul(0.45).add(veins.mul(0.35)).add(ss(0.6, 0.95, r0).mul(0.25)).clamp(0, 0.7)));
    scl.assign(mix(scl, vec3(0.30, 0.15, 0.13).mul(wb), ss(0.11, 0.02, u).mul(0.7)));
    s.alb = max(mix(scl, iris, irisM).mul(vec3(occ).add(vec3(0.12, 0.06, 0.05).mul(occ.oneMinus()))), vec3(0.005)).toVar();
    // the meniscus of tears along the lower lid
    const tw = max(float(0.035), fwidth(dBot).mul(1.5)).toVar();
    s.tear = ss(float(0), tw, abs(dBot.sub(0.03))).oneMinus().mul(float(0.035).div(tw)).mul(ss(0.08, 0.3, edge))
      .mul(sin(u.mul(23).add(side.mul(2))).mul(sin(u.mul(9))).mul(0.45).add(0.55)).mul(U(6).w.add(1)).toVar();
    s.Ng = normalize(toW(h)).toVar();
    // the cornea curves more tightly than the eyeball, which pulls highlights in over the iris
    s.N = normalize(toW(rot(normalize(mix(e, cn, irisM.mul(0.8))), g.x, g.y, false))).toVar();
    s.fwd = hz; s.rough = float(0.1);
    const R = s.R = reflect(s.V.negate(), s.N).toVar();
    s.foot = length(fwidth(R)).toVar();
  };
  prog.direct = (s, l) => {
    const ng = dot(normalize(mix(s.Ng, s.fwd, 0.5)), l.L).toVar();
    s.D.addAssign(l.c.mul(ng.mul(0.6).add(0.4).saturate()).mul(0.8 * INV_PI));
    if (q === 0) return;
    const H = normalize(l.L.add(s.V).add(s.N.mul(1e-4))), nh = dot(s.N, H).saturate();
    s.S.addAssign(l.c.mul(pow(nh, l.broad ? 400 : 900).mul(l.broad ? 1.5 : 5).add(pow(nh, 120).mul(0.06))).mul(step(0, ng)));
  };
  prog.finish = (s, E, rad) => {
    const amb = LA.rgb.add(LF.rgb).toVar(), live = min(dot(s.Ng, LK.xyz).add(0.15).div(1.15).saturate().mul(2), 1.6);
    const ind = mix(E.add(LF.rgb), amb, 0.6).mul(mix(float(0.85), live.mul(0.4).add(0.6), 0.5));
    const d = ind.add(s.D.mul(0.9)).mul(s.alb).mul(LG.rgb);
    if (q === 0) return { d, s: vec3(0) };
    const here = LA.w.mul(lum(LG.rgb)).toVar(), vis = ss(0.2, 0.7, s.occ).toVar();
    const Rv = toView(s.R).toVar(), Kv = toView(LK.xyz);
    const W = normalize(vec3(Kv.x.clamp(-0.6, 0.6).mul(0.8), 0.42, 0.85)).toVar();
    const rad0 = 0.06, rr = max(float(rad0), s.foot.mul(0.9)).toVar(), en = float(rad0 * rad0).div(rr.mul(rr));
    const dd = length(Rv.sub(W)).toVar(), win = ss(rr.mul(0.55), rr.mul(1.15), dd).oneMinus().mul(en);
    const W2 = normalize(vec3(W.x.mul(-0.9).add(0.15), 0.1, 0.9)), win2 = ss(rr.mul(0.4), rr.mul(1.3), length(Rv.sub(W2))).oneMinus().mul(en);
    const glow = exp(dd.mul(dd).mul(-6));
    const fr = p5(dot(s.N, s.V).saturate().oneMinus()).mul(0.5).add(0.025);
    const gl = limit(s.S, 0.6).mul(LG.rgb).mul(ss(0.4, 0.1, s.foot));
    const tint = mix(vec3(1), amb.add(1e-4).div(max(lum(amb), 1e-4)), 0.5);
    const env = q >= 2 ? rad(s.R, float(0.05)) : E.mul(ss(-0.3, 0.8, s.R.y));
    const own = win.add(win2.mul(0.25)).mul(s.iris.mul(0.7).add(0.3)).mul(T.glint).add(glow.mul(0.05));
    const spec = gl.add(tint.mul(own).mul(here)).add(env.mul(fr).mul(1.2)).mul(vis).add(tint.mul(here).mul(s.tear).mul(0.35).mul(ss(0.1, 0.5, s.occ)));
    return { d, s: spec };
  };
  return prog;
}

// ------------------------------------------------------------------ lashes
function lashProgram(C) {
  const prog = { kind: 'lash', hint: { rim: 0, castShadow: false }, ownFill: true, params: { transparent: true, depthWrite: false, side: THREE.DoubleSide, forceSinglePass: true } };
  prog.surface = s => {
    const k = attribute('aKind', 'vec4').x, shut = U(1).x;
    s.alpha = texture(C.tex.lash, uv()).r.mul(U(0).w).mul(mix(shut.mul(0.15).oneMinus(), shut.oneMinus().mul(0.5), k)).saturate().toVar();
    Discard(s.alpha.lessThan(0.03));
    s.alb = U(0).rgb; s.N = normalWorldGeometry; s.rough = float(0.9);
  };
  prog.direct = (s, l) => s.D.addAssign(l.c.mul(dot(s.N, l.L).mul(0.5).add(0.5)).mul(INV_PI * 0.4));
  prog.finish = (s, E) => ({ d: E.add(s.D).mul(0.4).mul(s.alb).mul(LG.rgb), s: vec3(0) });
  return prog;
}

// ------------------------------------------------------------------ hair
// t0 intensity and coverage. U0 colour, roughness   U1 second colour, shine   U2 mix, groomed, cut-off, texture size
function hairProgram(C, q, mode) {
  // mode: 'core' opaque cut-out, 'soft' blended fringe, 'blend' wholly blended (moustaches)
  const soft = mode !== 'core';
  const prog = { kind: 'hair', hint: { backLight: true, rim: 0.6 }, params: { side: THREE.DoubleSide, polygonOffset: true, polygonOffsetFactor: -1, polygonOffsetUnits: -2,
    ...(soft ? { transparent: true, depthWrite: false, forceSinglePass: true } : {}) } };
  if (soft) prog.hint.castShadow = false;
  else prog.shadowMask = T_[0].sample(uv()).a.mul(attribute('aHair', 'vec4').w).greaterThan(0.4);
  prog.surface = s => {
    const st = uv().toVar(), A = attribute('aHair', 'vec4'), ht = T_[0].sample(st).toVar(), hi = ht.r;
    const Ng = s.Ng = safe(normalWorldGeometry).toVar();
    const tsz = U(2).w, dx = dFdx(st).mul(tsz), dy = dFdy(st).mul(tsz);
    const mip = max(log2(max(max(dot(dx, dx), dot(dy, dy)), 1e-8)).mul(0.5), 0);
    const card = max(step(0.8, st.y), U(2).y.oneMinus()).toVar();
    const a = ht.a.mul(A.w).toVar();
    a.assign(mix(a, min(a.mul(mip.mul(0.12).add(1)), 1), card));
    const cut = U(2).z;
    if (mode === 'blend') { s.alpha = pow(a.div(0.8).saturate(), 1.15).toVar(); Discard(a.lessThan(0.02)); }
    else {
      if (C.softHair) a.mulAssign(mix(mix(float(0.25), float(1), ss(0, 0.32, abs(dot(Ng, s.V)).add(hi.sub(0.5).mul(0.25)))), float(1), card));
      if (mode === 'soft') { Discard(a.greaterThanEqual(cut).or(a.lessThan(0.02))); s.alpha = pow(a.div(cut).saturate(), 1.15).toVar(); }
      else {
        const n = C.G && C.taa ? dither(C.G, 13, 7) : interleavedGradientNoise(screenCoordinate.xy);
        Discard(a.lessThan(cut.add(n.sub(0.5).mul(C.softHair ? 0.12 : 0.36))));
      }
    }
    const along = A.x;
    s.alb = mix(U(0).rgb, U(1).rgb, A.z.mul(U(2).x)).add(vec3(0.010, 0.0085, 0.0075)).mul(hi.mul(1.3).add(0.35)).mul(mix(float(0.5), float(1.25), along)).mul(A.y.mul(0.2).add(0.9)).toVar();
    s.ao = mix(float(0.4), float(1), along).mul(hi.mul(0.5).add(0.65)).toVar();
    s.rough = U(0).w.toVar();
    s.N = Ng;
    if (q === 0) return;
    const T0 = safe(varying(objDir(tangentLocal)), vec3(0, -1, 0));
    const Tn = safe(T0.sub(Ng.mul(dot(T0, Ng).mul(0.5))), vec3(0, -1, 0)).toVar();
    const shift = hi.sub(0.5).mul(0.3).add(A.y.sub(0.5).mul(0.03));
    s.T1 = normalize(Tn.add(Ng.mul(shift.sub(0.08)))).toVar(); s.T2 = normalize(Tn.add(Ng.mul(shift.add(0.12)))).toVar();
    s.aniso = U(1).w.mul(hi.mul(0.8).add(0.6)).mul(ss(0.2, 0.9, a)).mul(T.hairShine).toVar();
    s.e1 = mix(float(140), float(30), s.rough).toVar(); s.e2 = mix(float(60), float(12), s.rough).toVar();
  };
  const kk = (t, H, e) => { const d = dot(t, H); return pow(max(d.mul(d).oneMinus(), 1e-4).sqrt(), e); };
  prog.direct = (s, l) => {
    const nl = dot(s.N, l.L).toVar(), w = nl.mul(0.6).add(0.4).saturate();
    s.D.addAssign(l.c.mul(w.mul(w)).mul(INV_PI * 1.3));
    if (q === 0) return;
    const H = normalize(l.L.add(s.V).add(s.N.mul(1e-4))).toVar();
    const vis = ss(-0.2, 0.4, nl).mul(s.ao).mul(s.aniso).mul(l.broad ? 0.6 : 1);
    const e1 = l.broad ? min(s.e1, 50) : s.e1, e2 = l.broad ? min(s.e2, 20) : s.e2;
    const sp = vec3(kk(s.T1, H, e1).mul(0.035)).add(s.alb.add(0.015).mul(kk(s.T2, H, e2).mul(0.3)));
    s.S.addAssign(limit(sp.mul(l.c).mul(vis), 0.35));
    // light from behind passing through the outer strands
    if (q >= 2 && !l.broad) s.D.addAssign(l.c.mul(pow(dot(s.V, l.L).negate().saturate(), 5)).mul(s.ao).mul(INV_PI * 0.8));
  };
  prog.finish = (s, E) => {
    const g = mix(vec3(1), LG.rgb, T.hairFollow);
    const d = E.mul(s.ao).add(s.D.mul(mix(float(1), s.ao, 0.35))).mul(s.alb).mul(g);
    if (q === 0) return { d, s: vec3(0) };
    // a broad sheen from the surroundings
    const H = normalize(LK.xyz.add(s.V).add(s.N.mul(1e-4)));
    const amb = LA.rgb.add(LF.rgb).mul(kk(s.T2, H, float(10))).mul(s.aniso).mul(s.ao).mul(ss(-0.2, 0.5, dot(s.N, LK.xyz)));
    return { d, s: limit(s.S.add(amb.mul(s.alb.mul(1.5).add(0.03))), 0.6).mul(g) };
  };
  return prog;
}

// ------------------------------------------------------------------ cloth
// aW: material row, occlusion, edge wear, rubbing. aG: position in the grain layout, whether it takes the tint.
// Table rows: 0 colour, roughness  1 second colour, its roughness  2 metal, sheen, coat, wear  3 map layer, fabric, tiles per metre, kind + imperfections
// U0 tint of the first slot, share   U1 seed, height
export const TABLE_W = 4;
function wearProgram(C, q) {
  const prog = { kind: 'wear', params: { side: THREE.DoubleSide } }, X = C.tex;
  prog.surface = s => {
    const W = attribute('aW', 'vec4'), row = W.x.add(0.5).toInt();
    const get = i => varying(texture(X.table).load(ivec2(int(i), row)));
    const m0 = get(0).toVar(), m1 = get(1).toVar(), m2 = get(2).toVar(), m3 = get(3).toVar();
    const st = uv().toVar(), Ng = s.Ng = normalWorldGeometry.mul(faceDirection).toVar();
    const layer = floor(m3.x.add(0.5)).toInt();
    const mp = MAPS.sample(st).depth(layer).toVar(), sel = mp.a;
    const kind = floor(m3.w.add(0.01)).toVar(), imp = fract(m3.w.add(0.01)).sub(0.01).max(0).div(0.9).saturate().mul(T.clothMarks).toVar();
    const is = k => step(abs(kind.sub(k)), 0.5);
    const G = attribute('aG', 'vec4'), tinted = mix(m0.rgb, U(0).rgb, U(0).w.mul(G.w));
    const base = mix(tinted, m1.rgb, sel).toVar(), shade = mp.b.mul(1.6).toVar();
    const wearK = m2.w.mul(T.clothWear).toVar();
    const alb = base.mul(shade).toVar();
    const ao = W.y.mul(mix(float(0.55), float(1), shade.saturate())).toVar(), occ = W.y.oneMinus();
    const rough = mix(m0.w, m1.w, sel).toVar(), metal = m2.x.mul(sel.oneMinus()).toVar(), sheen = m2.y.toVar(), coat = m2.z.mul(sel.mul(0.8).oneMinus()).toVar();
    const gp = G.xyz.toVar(), low = ss(0.32, 0.02, positionGeometry.y.div(U(1).y)).toVar();
    let N = Ng;
    if (q === 0) {
      alb.mulAssign(mix(vec3(1), vec3(0.62, 0.56, 0.48), ss(0.2, 0.8, occ.mul(1.2).add(low.mul(0.6))).mul(wearK)));
    } else {
      const f = frame(s.P, Ng, st);
      // the grain of the cloth is laid out in metres over the bind pose
      const gn = normalize(normalGeometry).toVar(), rdx = dFdx(gp).toVar(), rdy = dFdy(gp).toVar();
      const r1 = cross(f.q1, Ng).toVar(), r2 = cross(Ng, f.q0).toVar(), det = dot(f.q0, r1).toVar();
      const idet = sign(det).div(max(abs(det), 1e-14)).toVar();
      const carry = g => r1.mul(dot(g, rdx)).add(r2.mul(dot(g, rdy))).mul(idet);
      const sc = m3.z, fab = floor(m3.y.add(0.5)).toInt();
      const foot = length(rdx).add(length(rdy)).mul(sc).mul(0.7).toVar(), dfade = ss(0.5, 0.08, foot).toVar();
      const bw = abs(gn).pow(4).toVar();
      const px = bw.x.greaterThan(max(bw.y, bw.z)), py = bw.y.greaterThan(max(bw.x, bw.z));
      const proj = v => select(px, v.zy, select(py, v.xz, v.xy));
      const gq = proj(gp.mul(sc)), gx = proj(rdx).mul(sc), gy = proj(rdy).mul(sc);
      const dt = texture(X.fabric, gq).depth(fab).grad(gx, gy).toVar();
      const d2 = vec2(dt.x.mul(2).sub(1), dt.y.mul(-2).add(1));
      const dg = select(px, vec3(0, d2.y, d2.x), select(py, vec3(d2.x, 0, d2.y), vec3(d2.x, d2.y, 0)));
      const isCloth = is(0).toVar(), isHide = is(1).toVar(), isSilk = is(2).toVar(), isHard = is(3).toVar(), isMetal = is(5).toVar(), isVelvet = is(4).toVar();
      const softK = isCloth.add(isSilk).add(isVelvet).toVar(), rigid = isHard.add(isMetal).toVar();
      alb.mulAssign(mix(float(1), dt.b.mul(1.3).add(0.35), dfade.mul(0.6).add(0.4)));
      ao.mulAssign(mix(float(1), dt.a.mul(0.3).add(0.78), dfade.mul(0.7)));
      rough.addAssign(dt.a.sub(0.5).mul(-0.12).mul(dfade).add(float(0.62).sub(mp.b).mul(0.12)));
      const bump = carry(dg).mul(dfade).mul(coat.mul(0.5).oneMinus()).mul(T.clothDetail * 0.7).toVar();

      // everyday marks
      const MA = vec3(1.0, 0.0, 0.45), MB = vec3(-0.25, 1.0, 0.3), MC = vec3(0.45, 0.0, 1.0), MD = vec3(0.3, 1.0, -0.25);
      const sideK = step(abs(gn.z), abs(gn.x));
      const ma = mix(MA, MC, sideK).toVar(), mb = mix(MB, MD, sideK).toVar(), pm = v => vec2(dot(v, ma), dot(v, mb));
      const rp = gp.add(U(1).x), mu = pm(rp).mul(2.6).toVar(), mx = pm(rdx).mul(2.6).toVar(), my = pm(rdy).mul(2.6).toVar();
      const mk = texture(X.marks, mu).grad(mx, my).toVar();
      const mk2 = q >= 2 ? texture(X.marks, vec2(mu.x.mul(0.8).sub(mu.y.mul(0.6)), mu.x.mul(0.6).add(mu.y.mul(0.8))).mul(2.8).add(0.31)).grad(mx.mul(2.8), my.mul(2.8)).toVar() : vec4(mk.a, 0, 0, mk.r);
      const fineK = ss(0.02, 0.004, length(rdx).add(length(rdy)).mul(2.6)).toVar();
      const smudge = mk.r.sub(0.5).toVar(), scr = max(mk.g, mk2.g.mul(0.7)).mul(fineK).toVar();
      alb.mulAssign(smudge.mul(imp).mul(softK.mul(0.10).add(isHide.mul(0.14)).add(rigid.mul(0.05))).add(1));
      rough.addAssign(smudge.mul(imp).mul(isHide.mul(0.1).add(rigid.mul(0.08)).add(isSilk.mul(0.06)).add(0.1)).add(mk2.r.sub(0.5).mul(imp).mul(fineK).mul(0.06)));
      const scuffK = imp.mul(wearK.mul(0.75).add(0.25));
      rough.addAssign(scr.mul(scuffK).mul(rigid.mul(0.2).add(isHide.mul(0.12))));
      alb.addAssign(scr.mul(scuffK).mul(isHard.mul(0.02)));
      sheen.mulAssign(smudge.mul(0.5).mul(imp).add(1));
      const crK = W.w.mul(1.3).add(0.15).saturate().mul(imp).mul(isCloth.mul(0.5).add(isHide.mul(0.8)).add(isSilk.mul(0.3))).toVar(), cr = mk.b.mul(crK);
      if (q >= 2) {
        const o = max(float(0.006), length(mx)).toVar();
        const sl = vec2(texture(X.marks, mu.add(vec2(o, 0))).grad(mx, my).b, texture(X.marks, mu.add(vec2(0, o))).grad(mx, my).b).sub(mk.b).div(o);
        const gv = carry(ma.mul(sl.x).add(mb.mul(sl.y)).mul(2.6)).mul(crK).mul(fineK).mul(0.0025).toVar();
        bump.addAssign(gv.div(max(float(1), length(gv).mul(3))));
      }
      alb.mulAssign(cr.mul(0.08).mul(isCloth.add(isHide)).oneMinus());
      rough.addAssign(cr.mul(0.06).mul(isHide));

      // weathering: soil rises from the ground and settles in hollows
      const grime = mk.a.mul(0.7).add(mk2.a.mul(0.3)), heavy = ss(0.25, 0.8, wearK);
      const gather = low.mul(isHide.mul(-0.25).add(0.6)).add(0.25).add(occ.mul(0.8)).add(W.z.mul(0.25)).add(W.w.mul(0.2));
      const dirt = ss(float(0.75).sub(wearK.mul(0.55)), float(1.15).sub(wearK.mul(0.45)), grime.mul(0.8).add(gather.mul(0.55))).mul(wearK).saturate().toVar();
      const l0 = lum(alb).toVar();
      const soil = mix(alb.mul(vec3(0.6, 0.54, 0.47)), vec3(0.05, 0.043, 0.035).add(alb.mul(0.8)), ss(0.12, 0.02, l0).mul(isHide.mul(-0.2).add(0.5)));
      alb.assign(mix(alb, soil, dirt.mul(isHide.mul(-0.25).add(0.85))));
      rough.assign(mix(rough, max(rough, isHide.mul(-0.15).add(0.85)), dirt.mul(0.7))); coat.mulAssign(dirt.mul(0.8).oneMinus()); sheen.mulAssign(dirt.mul(0.5).oneMinus());
      alb.mulAssign(smudge.mul(0.25).mul(heavy).add(1));
      alb.assign(mix(alb, vec3(l0).mul(vec3(1.05, 1.0, 0.92)), heavy.mul(0.25).mul(mk.r).mul(isMetal.oneMinus())));
      // edge wear and rubbing
      const brk = mk2.r.sub(0.5).mul(0.7).add(smudge.mul(0.4)).add(dt.b.sub(0.5).mul(0.6).add(dt.a.sub(0.5).mul(0.4)).mul(dfade).mul(fineK)).toVar();
      const edge = ss(float(0.75).sub(wearK.mul(0.45)), float(1.05).sub(wearK.mul(0.35)), W.z.add(brk.mul(0.6))).mul(min(wearK.mul(1.6), 1)).toVar();
      const rub = ss(float(0.8).sub(wearK.mul(0.5)), float(1.35).sub(wearK.mul(0.4)), W.w.add(brk.mul(0.8)).add(shade.sub(1).mul(0.8))).mul(min(wearK.mul(1.4), 1)).toVar();
      const worn = max(edge, rub.mul(0.8)).toVar();
      alb.assign(mix(alb, mix(alb, vec3(lum(alb)), 0.45).mul(1.45).add(0.018), worn.mul(0.75).mul(softK)));
      sheen.assign(mix(sheen, min(sheen.add(0.3), 1), worn.mul(isCloth)));
      rough.subAssign(rub.mul(isCloth).mul(0.07));
      const scuffed = edge.add(rub.mul(scr.mul(1.5).add(0.3))).saturate().toVar();
      alb.assign(mix(alb, alb.mul(vec3(1.8, 1.55, 1.35)).add(vec3(0.025, 0.017, 0.011)), scuffed.mul(0.65).mul(isHide)));
      rough.assign(mix(rough, float(0.75), edge.mul(0.7).mul(isHide)).sub(rub.mul(edge.oneMinus()).mul(0.1).mul(isHide)));
      coat.mulAssign(scuffed.mul(0.8).mul(isHide).oneMinus());
      alb.assign(mix(alb, alb.mul(1.5).add(0.03), scuffed.mul(0.5).mul(isHard)));
      rough.assign(mix(rough, float(0.6), scuffed.mul(0.6).mul(isHard)));
      alb.assign(mix(alb, min(alb.mul(1.8).add(0.08), vec3(0.9)), edge.mul(0.7).mul(isMetal)));
      rough.subAssign(edge.mul(0.1).mul(isMetal));
      alb.mulAssign(occ.mul(wearK).mul(0.6).mul(isMetal).oneMinus());
      N = normalize(bend(f, Ng, unpackN(mp.rg).mul(T.clothRelief)).add(bump.mul(rub.mul(isCloth).mul(0.4).oneMinus()))).toVar();
      s.velvet = isVelvet;
    }
    s.alb = alb; s.N = N; s.ao = ao; s.rough = rough.clamp(0.12, 1).toVar(); s.metal = metal; s.coat = coat.max(0).toVar();
    s.f0 = mix(vec3(0.032), alb, metal).toVar();
    s.dif = alb.mul(metal.oneMinus()).toVar();
    s.sheenC = base.mul(2).add(0.025).mul(sheen.max(0)).mul(T.clothSheen).toVar();
    s.matte = ss(0.3, 0.7, s.rough).mul(metal.oneMinus()).toVar();
    s.nv = max(dot(N, s.V), 1e-3).toVar();
  };
  prog.direct = (s, l) => {
    const nl = dot(s.N, l.L).toVar(), d = nl.max(0);
    if (q === 0) { s.D.addAssign(l.c.mul(d).mul(INV_PI)); return; }
    const w = l.broad ? nl.add(l.soft * 1.2).div(1 + l.soft * 1.2).saturate() : d;
    s.D.addAssign(l.c.mul(l.broad ? w.mul(w).add(w).mul(0.5) : d).mul(INV_PI));
    const r = l.soft > 0 ? max(s.rough, l.soft) : s.rough;
    s.S.addAssign(limit(ggx(s.N, s.V, l.L, r, s.f0).mul(l.c).mul(mix(float(1), float(0.5), s.matte)), 1.5));
    const H = normalize(l.L.add(s.V).add(s.N.mul(1e-4))), s2 = max(dot(s.N, H).saturate().pow2().oneMinus(), 0.01);
    s.X.addAssign(s.sheenC.mul(l.c).mul(s2.mul(s2)).mul(nl.add(0.1).div(1.1).saturate()).mul(0.3));
    s.S.addAssign(limit(ggx(normalize(mix(s.Ng, s.N, 0.4)), s.V, l.L, float(Math.max(0.16, l.soft)), vec3(0.04)).mul(l.c), 1.2).mul(s.coat));
  };
  prog.finish = (s, E, rad) => {
    const g = mix(vec3(1), vec3(lum(LG.rgb)), 0.5);
    const d = E.mul(s.ao).add(s.D.mul(mix(float(1), s.ao, 0.35))).mul(s.dif).toVar();
    if (q === 0) return { d: d.add(E.mul(s.alb).mul(s.metal).mul(0.6)).mul(g), s: vec3(0) };
    d.addAssign(s.X.mul(mix(float(1), s.ao, 0.5)).add(s.sheenC.mul(E).mul(s.nv.oneMinus().pow(4).mul(0.9).add(0.04)).mul(s.ao)));
    // velvet darkens face on
    d.mulAssign(mix(float(1), s.nv.mul(-0.45).add(1.15), s.velvet));
    const r2 = s.rough.mul(s.rough), R = normalize(mix(reflect(s.V.negate(), s.N), s.N, r2.mul(r2))).toVar();
    const so = specOcc(s.nv, s.ao, s.rough).toVar();
    const env = rad(R, s.rough).toVar();
    const spec = s.S.mul(mix(float(1), s.ao, 0.6)).add(env.mul(envBRDF(s.f0, s.rough, s.nv)).mul(so).mul(mix(float(1), float(0.6), s.matte))).toVar();
    if (q >= 2) spec.addAssign(rad(reflect(s.V.negate(), s.Ng), float(0.15)).mul(envBRDF(vec3(0.04), float(0.15), s.nv)).mul(s.coat).mul(so));
    else spec.addAssign(env.mul(s.coat).mul(0.06).mul(so));
    return { d: d.mul(g), s: spec.mul(g) };
  };
  return prog;
}

// ------------------------------------------------------------------ spectacle lenses
function lensProgram() {
  const prog = { kind: 'lens', hint: { rim: 0, castShadow: false }, ownFill: true, params: { transparent: true, depthWrite: false, side: THREE.DoubleSide, forceSinglePass: true, premultipliedAlpha: true } };
  prog.surface = s => {
    s.N = normalWorldGeometry.mul(faceDirection).toVar(); s.alb = vec3(0); s.rough = float(0.05);
    s.fr = p5(abs(dot(s.N, s.V)).oneMinus()).mul(0.9).add(0.04).toVar(); s.alpha = s.fr.add(0.04).toVar();
  };
  prog.direct = (s, l) => s.S.addAssign(limit(ggx(s.N, s.V, l.L, float(Math.max(0.08, l.soft * 0.5)), vec3(0.04)).mul(l.c), 1.0));
  prog.finish = (s, E, rad) => {
    const R = reflect(s.V.negate(), s.N);
    // the output is multiplied by alpha afterwards, so divide it out to keep reflections at full strength
    return { d: vec3(0), s: s.S.add(rad(R, float(0.05)).mul(s.fr).mul(1.5)).div(s.alpha) };
  };
  return prog;
}

// ------------------------------------------------------------------ hand props (paper, cigarette)
function propProgram() {
  const prog = { kind: 'prop', params: { side: THREE.DoubleSide } };
  prog.surface = s => {
    const c = attribute('aCol', 'vec4'), st = uv();
    s.N = normalWorldGeometry.mul(faceDirection).toVar(); s.rough = float(0.8);
    // lines of print on paper
    const col = fract(st.x.mul(3)), line = step(0.45, fract(st.y.mul(34))).mul(step(0.08, col)).mul(step(col, 0.92)).mul(step(0.16, st.y)).mul(step(st.y, 0.94));
    const head = step(0.05, st.y).mul(step(st.y, 0.12)).mul(step(0.1, st.x)).mul(step(st.x, 0.9));
    const ink = max(line.mul(0.35), head.mul(0.7)).mul(step(c.a, 0.25)).mul(ss(0.03, 0.01, fwidth(st.y)).mul(0.6).add(0.4));
    s.alb = c.rgb.mul(ink.oneMinus()).toVar(); s.glow = c.rgb.mul(ss(0.75, 1.0, c.a)).mul(3).toVar();
  };
  prog.direct = (s, l) => s.D.addAssign(l.c.mul(dot(s.N, l.L).mul(0.8).add(0.2).saturate()).mul(INV_PI));
  prog.finish = (s, E) => ({ d: E.add(s.D).mul(s.alb).add(s.glow), s: vec3(0) });
  return prog;
}

// ------------------------------------------------------------------ registry
let uid = 0;
/** Builds the shared materials for one engine. tex: shared textures. */
export function createShaders(engine, tier, tex) {
  const id = ++uid, C = { tex, G: engine.gfx, taa: !!engine.q?.taa, softHair: tier.softHair };
  const make = {
    skin: () => skinProgram(C, tier.skin), hands: () => handProgram(C, tier.skin), mouth: () => mouthProgram(C, tier.skin), eye: () => eyeProgram(C, tier.skin),
    lash: () => lashProgram(C), hair: () => hairProgram(C, tier.skin, 'core'), hairSoft: () => hairProgram(C, tier.skin, 'soft'), beard: () => hairProgram(C, tier.skin, 'blend'),
    wear: () => wearProgram(C, tier.cloth), lens: lensProgram, prop: propProgram,
  };
  const mats = {};
  return {
    get(kind) {
      if (!mats[kind]) { const p = make[kind](); p.key = `${id}:${kind}`; mats[kind] = new CastMaterial(p); }
      return mats[kind];
    },
    add(kind, build) { make[kind] = () => build(C, kit); },
    dispose() { for (const k in mats) mats[k].dispose(); },
  };
}
const kit = { ss, U, T_, safe, toView, toWorld, objDir, limit };
