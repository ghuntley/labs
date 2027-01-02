// The kit* TSL library bound to one engine. Mirrors the GLSL library of the gl backend (render/gl/glsl.js)
// term for term, so a descriptor or a ported family looks the same on both.
import { Fn, If, Loop, Break, float, int, vec2, vec3, vec4, mat4, mix, max, min, dot, exp, smoothstep, select, screenUV, screenCoordinate, cameraPosition, cameraViewMatrix, vogelDiskSample, uv } from '../tsl.js';
import * as CH from './character.js';
import * as K from './tsl-kit.js';
import { TUNE } from './tuning.js';
import { LIGHT_STRIDE, PROBE_STRIDE, OBJ_STRIDE, V_BASE, P_BASE, O_BASE } from './scene-gpu.js';
import { VIEW_STRIDE } from './shadows.js';

const { INV_PI, kitLuma, kitSH, kitD_GGX, kitV_Smith, kitF_Schlick, envBRDFApprox, kitSafeNormalize: nrm, f3, f1 } = K;
const C = n => n.toConst();

// Shared functions for one SceneGPU.
function shared(G) {
  const u = G.u, F = G.F, at = i => G.at(i), shadowsOn = G.shadows.enabled, taps = Math.max(1, F.taps | 0);
  const viewMat = o => mat4(at(o), at(o.add(1)), at(o.add(2)), at(o.add(3)));
  const cmp = (p, z) => G.shadowTex.sample(p).compare(z);
  const noise = () => K.ign(screenCoordinate.xy.add(u.frame.mul(5.588238)));

  // PCF lookup in one atlas view. radius in texels.
  const pcf = n => Fn(([c, rect, radius, phi]) => {
    const t = u.shadowTexel, lo = rect.xy.add(t), hi = rect.zw.sub(t);
    if (n <= 1) return cmp(c.xy.clamp(lo, hi), c.z);
    const s = float(0).toVar(), r = t.mul(radius).toConst();
    for (let i = 0; i < n; i++) s.addAssign(cmp(c.xy.add(vogelDiskSample(int(i), int(n), phi).mul(r)).clamp(lo, hi), c.z));
    return s.mul(1 / n);
  }, { c: 'vec3', rect: 'vec4', radius: 'float', phi: 'float', return: 'float' });
  const pcfSun = pcf(taps), pcfLocal = pcf(taps > 8 ? 8 : Math.min(taps, 4)), pcf1 = pcf(1);
  const pcfNear = pcf(Math.max(12, taps));

  // x = visibility, y = coverage (0 beyond the cascades), z = cascade index
  const sunShadow = (filter, soft, near = false) => Fn(([P, N, phi]) => {
    const res = vec3(1, 0, -1).toVar();
    if (!shadowsOn || !G.shadows.cascades) return res;
    const count = int(u.sunShadow.x), slope = dot(N, u.sunDir).saturate().oneMinus().add(0.6).mul(TUNE.shadowNormalTexels).toConst();
    Loop({ start: int(0), end: count, name: 'ci' }, ({ ci }) => {
      const o = ci.mul(VIEW_STRIDE).add(V_BASE).toConst(), prm = at(o.add(5)).toConst(), rect = at(o.add(4)).toConst();
      const q = viewMat(o).mul(vec4(P.add(N.mul(prm.x.mul(slope))), 1)).xyz.toConst();
      const size = rect.zw.sub(rect.xy), rel = q.xy.sub(rect.xy).div(size).toConst(), edge = min(min(rel.x, rel.y), min(rel.x.oneMinus(), rel.y.oneMinus())).toConst();
      If(edge.greaterThan(0.01).and(q.z.lessThan(1)).and(q.z.greaterThan(0)), () => {
        let v;
        if (near) {
          // close-up views filter over a few millimetres
          const inset = C(at(o.add(6)).z), r = select(inset.greaterThan(0.5), u.sunShadow.z.mul(TUNE.insetPenumbraM).div(prm.x).clamp(1.5, 16), u.sunShadow.z.mul(TUNE.shadowPenumbraM).div(prm.x).clamp(1.25, 6));
          v = filter(vec3(q.xy, q.z.sub(prm.y)), rect, r, phi);
        } else v = filter(vec3(q.xy, q.z.sub(prm.y)), rect, soft ? u.sunShadow.z.mul(TUNE.shadowPenumbraM).div(prm.x).clamp(1.25, 6) : float(1), phi);
        const last = ci.equal(count.sub(1));
        res.assign(vec3(v, last.select(smoothstep(0.01, 0.1, edge), float(1)), float(ci)));
        Break();
      });
    });
    return vec3(mix(float(1), res.x, u.sunShadow.y), res.y, res.z);
  }, { P: 'vec3', N: 'vec3', phi: 'float', return: 'vec3' });

  const localShadow = (filter, near = false) => Fn(([view, P, N, lpos, isCube, phi]) => {
    if (!shadowsOn || !G.shadows.localMax) return float(1);
    const d = P.sub(lpos).toConst(), idx = int(view).toVar();
    If(isCube.greaterThan(0.5), () => {
      const a = d.abs().toConst();
      If(a.x.greaterThanEqual(a.y).and(a.x.greaterThanEqual(a.z)), () => { idx.addAssign(d.x.greaterThan(0).select(int(0), int(1))); })
        .ElseIf(a.y.greaterThanEqual(a.z), () => { idx.addAssign(d.y.greaterThan(0).select(int(2), int(3))); })
        .Else(() => { idx.addAssign(d.z.greaterThan(0).select(int(4), int(5))); });
    });
    const o = idx.mul(VIEW_STRIDE).add(V_BASE).toConst(), prm = at(o.add(5)).toConst(), rect = at(o.add(4)).toConst();
    const dist = d.length(), texel = prm.x.mul(dist).toConst();
    const q4 = viewMat(o).mul(vec4(P.add(N.mul(texel.mul(2.0))).sub(d.mul(prm.x)), 1)).toConst();
    const q = q4.xyz.div(max(q4.w, 1e-5)).toConst(), res = float(1).toVar();
    const inside = q4.w.greaterThan(0).and(q.z.lessThan(1)).and(q.x.greaterThan(rect.x)).and(q.y.greaterThan(rect.y)).and(q.x.lessThan(rect.z)).and(q.y.lessThan(rect.w));
    if (near) If(inside, () => {
      const dp = C(at(o.add(6)));
      // penumbra of a source of radius dp.w for blockers about 5 cm away
      const r = select(dp.z.greaterThan(0.5), dp.w.clamp(0.01, 0.4).mul(0.05).div(max(dist, 0.2)).div(texel).clamp(1.5, 14), prm.z);
      res.assign(filter(q, rect, r, phi));
    });
    else If(inside, () => { res.assign(filter(q, rect, prm.z, phi)); });
    return res;
  }, { view: 'float', P: 'vec3', N: 'vec3', lpos: 'vec3', isCube: 'float', phi: 'float', return: 'float' });

  // Metres of matter between P and the light, estimated by probing the shadow map at growing distances
  // toward the light. -1 where no shadow view covers P.
  const PROBES = [0.002, 0.005, 0.009, 0.015, 0.025, 0.045];
  const probe = (xy, rect, radius, phi, zAt) => {
    const t = u.shadowTexel, lo = rect.xy.add(t), hi = rect.zw.sub(t), s = float(0).toVar();
    // each probe stands for the span between the midpoints around it
    PROBES.forEach((d, i) => {
      const a = i ? (PROBES[i - 1] + d) / 2 : 0, b = i < PROBES.length - 1 ? (PROBES[i + 1] + d) / 2 : d * 2;
      const p = xy.add(vogelDiskSample(int(i), int(PROBES.length), phi).mul(radius).mul(t)).clamp(lo, hi);
      s.addAssign(float(cmp(p, zAt(d))).oneMinus().mul(b - a));
    });
    return s;
  };
  const sunThick = Fn(([P, radius, phi]) => {
    const res = float(-1).toVar();
    if (!shadowsOn || !G.shadows.cascades) return res;
    Loop({ start: int(0), end: int(u.sunShadow.x), name: 'ti' }, ({ ti }) => {
      const o = C(ti.mul(VIEW_STRIDE).add(V_BASE)), prm = C(at(o.add(5))), rect = C(at(o.add(4))), dp = C(at(o.add(6)));
      const q = C(viewMat(o).mul(vec4(P, 1)).xyz), size = rect.zw.sub(rect.xy), rel = C(q.xy.sub(rect.xy).div(size)), edge = min(min(rel.x, rel.y), min(rel.x.oneMinus(), rel.y.oneMinus()));
      If(edge.greaterThan(0.01).and(q.z.lessThan(1)).and(q.z.greaterThan(0)), () => {
        const perM = C(dp.y.sub(dp.x).reciprocal());
        res.assign(probe(q.xy, rect, C(max(radius.div(prm.x), 1)), phi, d => q.z.sub(perM.mul(d)))); Break();
      });
    });
    return res;
  }, { P: 'vec3', radius: 'float', phi: 'float', return: 'float' });
  const localThick = Fn(([view, P, lpos, isCube, radius, phi]) => {
    const res = float(-1).toVar();
    if (!shadowsOn || !G.shadows.localMax) return res;
    const d = C(P.sub(lpos)), idx = int(view).toVar();
    If(isCube.greaterThan(0.5), () => {
      const a = C(d.abs());
      If(a.x.greaterThanEqual(a.y).and(a.x.greaterThanEqual(a.z)), () => { idx.addAssign(d.x.greaterThan(0).select(int(0), int(1))); })
        .ElseIf(a.y.greaterThanEqual(a.z), () => { idx.addAssign(d.y.greaterThan(0).select(int(2), int(3))); })
        .Else(() => { idx.addAssign(d.z.greaterThan(0).select(int(4), int(5))); });
    });
    const o = C(idx.mul(VIEW_STRIDE).add(V_BASE)), prm = C(at(o.add(5))), rect = C(at(o.add(4))), dp = C(at(o.add(6)));
    const q4 = C(viewMat(o).mul(vec4(P, 1))), q = C(q4.xyz.div(max(q4.w, 1e-5)));
    If(q4.w.greaterThan(0).and(q.z.lessThan(1)).and(q.x.greaterThan(rect.x)).and(q.y.greaterThan(rect.y)).and(q.x.lessThan(rect.z)).and(q.y.lessThan(rect.w)), () => {
      const A = C(dp.y.div(dp.y.sub(dp.x))), Bz = C(A.mul(dp.x)), here = C(q4.w);
      res.assign(probe(q.xy, rect, C(max(radius.div(prm.x.mul(here)), 1)), phi, k => A.sub(Bz.div(max(here.sub(k), dp.x)))));
    });
    return res;
  }, { view: 'float', P: 'vec3', lpos: 'vec3', isCube: 'float', radius: 'float', phi: 'float', return: 'float' });

  // Irradiance volume.
  const volCoord = P => {
    const g = P.sub(u.volMin).mul(u.volInv).toConst(), m = u.volDims.sub(1);
    const outside = max(max(g.negate(), g.sub(m)), vec3(0)).div(u.volInv);
    const w = max(outside.x, max(outside.y, outside.z)).div(u.volParams.z).oneMinus().saturate().mul(u.volParams.x);
    return { g: g.clamp(vec3(0), m), w };
  };
  const volTap = (g, s) => { const D = u.volDims.z.add(2); return G.volNode.sample(vec3(g.xy.add(0.5).div(u.volDims.xy), g.z.add(1.5).add(D.mul(s)).div(D.mul(4)))).level(0); };
  const skySH = n => kitSH(u.sh[0], u.sh[1], u.sh[2], u.sh[3], n);
  const volC = (t, i) => t.rgb.mul(u.volParams.y).add(u.sh[i].mul(u.vol2.y));

  const irradiance = Fn(([P, N]) => {
    const E = skySH(N).toVar();
    If(u.volParams.x.greaterThan(0.5), () => {
      const { g, w } = volCoord(P), gg = g.toConst();
      E.assign(mix(E, kitSH(volC(volTap(gg, 0), 0), volC(volTap(gg, 1), 1), volC(volTap(gg, 2), 2), volC(volTap(gg, 3), 3), N), w));
    });
    return E;
  }, { P: 'vec3', N: 'vec3', return: 'vec3' });
  // One fetch of the four coefficients for shading.
  const gatherSH = P => {
    const c0 = vec3(u.sh[0]).toVar(), cx = vec3(u.sh[1]).toVar(), cy = vec3(u.sh[2]).toVar(), cz = vec3(u.sh[3]).toVar(), inVol = float(0).toVar(), vis = vec2(1).toVar();
    If(u.volParams.x.greaterThan(0.5), () => {
      const { g, w } = volCoord(P), gg = g.toConst(), ww = w.toConst(), t0 = volTap(gg, 0).toConst(), t1 = volTap(gg, 1).toConst();
      c0.assign(mix(c0, volC(t0, 0), ww)); cx.assign(mix(cx, volC(t1, 1), ww));
      cy.assign(mix(cy, volC(volTap(gg, 2), 2), ww)); cz.assign(mix(cz, volC(volTap(gg, 3), 3), ww));
      vis.assign(mix(vec2(1), vec2(t0.a, mix(float(1), t1.a, u.volParams.w)), ww)); inVol.assign(ww);
    });
    return { c0, cx, cy, cz, inVol, vis };
  };
  // x sky visibility, y sun visibility
  const visibility = Fn(([P]) => {
    const r = vec2(1).toVar();
    If(u.volParams.x.greaterThan(0.5), () => {
      const { g, w } = volCoord(P), gg = g.toConst();
      r.assign(mix(vec2(1), vec2(volTap(gg, 0).a, mix(float(1), volTap(gg, 1).a, u.volParams.w)), w));
    });
    return r;
  }, { P: 'vec3', return: 'vec2' });

  const env = (R, rough) => G.envAtlas.sample(float(0), R, rough).mul(u.env.x);
  // rgb radiance, a = reference radiance of the sources (negative when mostly probes)
  const reflection = Fn(([P, R, rough]) => {
    const acc = vec3(0).toVar(), left = float(1).toVar(), ref = float(0).toVar();
    Loop({ start: int(0), end: u.probeCount, name: 'pi' }, ({ pi }) => {
      If(left.lessThan(0.02), () => { Break(); });
      const o = pi.mul(PROBE_STRIDE).add(P_BASE).toConst(), a = at(o).toConst(), lo = at(o.add(1)).toConst(), hi = at(o.add(2)).toConst(), e = at(o.add(3)).toConst();
      const din = min(P.sub(lo.xyz), hi.xyz.sub(P)).toConst(), dist = min(din.x, min(din.y, din.z));
      const w0 = select(e.z.greaterThan(0.5), P.sub(a.xyz).length().div(max(e.w, 1e-3)).oneMinus().saturate(), dist.div(max(lo.w, 1e-3)).add(1).saturate()).toConst();
      If(w0.greaterThan(0), () => {
        const w = w0.mul(left).toConst(), dir = vec3(R).toVar();
        If(hi.w.greaterThan(0.5), () => {
          const sd = select(R.greaterThanEqual(vec3(0)), max(R, vec3(1e-5)), min(R, vec3(-1e-5))).toConst();
          const t3 = max(hi.xyz.sub(P).div(sd), lo.xyz.sub(P).div(sd)).toConst(), t = max(min(t3.x, min(t3.y, t3.z)), 0);
          dir.assign(nrm(mix(nrm(P.add(R.mul(t)).sub(a.xyz)), R, rough.mul(rough).mul(0.5))));
        });
        acc.addAssign(G.envAtlas.sample(a.w, dir, rough).mul(e.x).mul(w)); ref.addAssign(e.y.mul(e.x).mul(w)); left.subAssign(w);
      });
    });
    ref.addAssign(u.env.z.mul(u.env.x).mul(left));
    If(left.greaterThan(0.02), () => { acc.addAssign(env(R, rough).mul(left)); }).Else(() => { acc.divAssign(max(left.oneMinus(), 1e-3)); });
    return vec4(acc, select(left.lessThan(0.5), ref.max(1e-6).negate(), ref));
  }, { P: 'vec3', R: 'vec3', rough: 'float', return: 'vec4' });

  const fog = Fn(([P]) => {
    const res = vec4(0).toVar();
    If(u.fog2.z.greaterThan(0), () => {
      const ray = P.sub(u.camPos).toConst(), dist = ray.length().toConst(), rd = ray.div(max(dist, 1e-4)).toConst();
      const len = max(dist.sub(u.fog.z), 0).toConst(), k = u.fog.y, amt = u.fog2.z.mul(len).toVar();
      If(k.greaterThan(1e-5), () => {
        const h0 = u.camPos.y.add(rd.y.mul(u.fog.z)).sub(u.fog.x);
        const a = u.fog2.z.mul(exp(k.mul(h0).negate().clamp(-30, 6))).mul(len), t = k.mul(rd.y).mul(len).toConst();
        amt.assign(select(t.abs().greaterThan(1e-3), a.mul(exp(t.negate().clamp(-30, 30)).oneMinus()).div(t), a));
      });
      const f = min(exp(max(amt, 0).negate()).oneMinus(), u.fog.w), c = vec3(u.fogColor.rgb).toVar();
      If(u.fog2.y.greaterThan(0), () => { c.assign(mix(c, env(nrm(vec3(rd.x, max(rd.y, 0.05), rd.z)), float(0.6)), u.fog2.y)); });
      c.addAssign(u.fogSun.mul(max(dot(rd, u.sunDir), 1e-4).pow(u.fog2.x)));
      res.assign(vec4(c, f));
    });
    return res;
  }, { P: 'vec3', return: 'vec4' });

  // Unshadowed irradiance arriving at P from light i. a = volumetric weight.
  const lightIrr = Fn(([i, P]) => {
    const o = i.mul(LIGHT_STRIDE).toConst(), a = at(o).toConst(), b = at(o.add(1)).toConst(), c = at(o.add(2)).toConst(), e = at(o.add(3)).toConst(), f = at(o.add(4)).toConst(), g = at(o.add(5)).toConst();
    const lp = vec3(a.xyz).toVar();
    If(b.w.greaterThan(4.5), () => { const t = dot(P.sub(a.xyz), e.xyz).div(max(dot(e.xyz, e.xyz), 1e-6)).clamp(-1, 1); lp.addAssign(e.xyz.mul(t)); });
    const dv = lp.sub(P).toConst(), d2 = dot(dv, dv).toConst(), L = dv.div(max(d2, 1e-8).sqrt()).toConst(), k = K.kitAtten(d2, a.w, f.z, g.w).toVar();
    const cs = dot(L, c.xyz).negate();
    If(b.w.equal(K.KIT_SPOT), () => { k.mulAssign(smoothstep(c.w, max(e.w, c.w.add(1e-4)), cs)); })
      .ElseIf(b.w.equal(K.KIT_AREA), () => { k.mulAssign(cs.saturate()); });
    If(g.y.equal(1), () => { k.assign(0); });
    return vec4(b.rgb.mul(k), g.z);
  }, { i: 'int', P: 'vec3', return: 'vec4' });

  const nearOn = !!G.shadows.insetPx, sunS = sunShadow(pcfSun, true), locS = localShadow(pcfLocal);
  return { gatherSH, sunThick, localThick, sunShadow: sunS, sunShadowNear: nearOn ? sunShadow(pcfNear, true, true) : sunS, localShadowNear: nearOn ? localShadow(pcfNear, true) : locS, sunShadow1: sunShadow(pcf1, false), localShadow: locS, localShadow1: localShadow(pcf1), irradiance, visibility, env, reflection, fog, lightIrr, noise, skySH, shadowsOn };
}

export function makeSurface(P, N, albedo, rough, metal, V) {
  return {
    P, N, Ng: N, V: V || cameraPosition.sub(P).normalize(), albedo: f3(albedo), rough: f1(rough), metal: f1(metal), ao: float(1), alpha: float(1), specular: float(1),
    emissive: vec3(0), sunVis: float(1), thickness: float(1), bakeE: vec3(0), bakeD: vec3(0), baked: float(0), custom0: vec4(0), custom1: vec4(0), uv: uv(), vary: {},
    // extras understood by the built-in BRDF
    clearcoat: null, clearcoatRough: null, sheen: null, sheenRough: null, translucency: null, wrap: null, sssColor: null, f0: null, anisotropy: null, tangent: null,
    // character models, see character.js
    scatter: null, transmit: null, curvature: null, lobe: null, fuzz: null, hair: null, strand: null, shift: null, occlusion: null, eye: null,
  };
}
const SURF_T = { P: 3, N: 3, Ng: 3, V: 3, albedo: 3, rough: 1, metal: 1, ao: 1, alpha: 1, specular: 1, emissive: 3, sunVis: 1, thickness: 1, bakeE: 3, bakeD: 3, baked: 1, custom0: 4, custom1: 4 };
// Freezes edited fields into consts so later lazy scopes see stable values.
export function freeze(s, touched) {
  for (const k in SURF_T) {
    if (touched && !touched.has(k)) continue;
    const t = SURF_T[k], v = s[k];
    s[k] = (t === 1 ? f1(v) : t === 3 ? f3(v) : Array.isArray(v) ? vec4(...v) : vec4(v)).toConst();
  }
  for (const k of ['clearcoat', 'clearcoatRough', 'sheenRough', 'translucency', 'wrap', 'anisotropy', 'scatter', 'transmit', 'curvature', 'lobe', 'fuzz', 'shift', 'occlusion']) if (s[k] != null) s[k] = f1(s[k]).toConst();
  for (const k of ['sheen', 'sssColor', 'f0', 'transColor', 'tangent', 'strand']) if (s[k] != null) s[k] = f3(s[k]).toConst();
  return s;
}

// Soft knee that keeps lamp light on characters from blowing out.
const limit = (c, inv) => { const x = kitLuma(c).mul(inv), e = x.sub(0.5); return select(x.lessThanEqual(0.5), c, c.mul(e.div(e.mul(2).add(1)).add(0.5).div(max(x, 1e-4)))); };

// Builds the library for an engine. `ctx` carries per-material build constants.
export function makeLib(engine, G) {
  const S = shared(G), u = G.u, F = G.F, at = i => G.at(i);

  const build = (ctx = {}) => {
    const k = { ...K, engine, KIT_Q: engine.q.level, KIT_SHADOWS: S.shadowsOn, KIT_TAA: F.aa === 'taa', KIT_BAKED: !!ctx.baked, KIT_CHAR: !!ctx.char, KIT_HOST: false, defines: ctx.defines || {}, _ctx: ctx, _S: S, _G: G };
    const objOn = ctx.objects !== false && !ctx.global && G.variant.objects, shapes = G.variant.shapes, planarOn = !!F.planar && G.variant.planar, maskOn = G.variant.mask;
    const obj = j => at(G.objIndex.mul(OBJ_STRIDE).add(O_BASE + j));
    const hasObj = () => G.objIndex.greaterThan(0), ownObj = () => obj(3).w.equal(1);
    const receive = ctx.receive !== false, mayBake = !!(ctx.baked || ctx.mayBake);
    const cascades = S.shadowsOn && G.shadows.cascades > 0;

    k.fn = (f, type) => Fn(() => f(), type)();
    k.kitTime = () => u.time; k.kitWind = () => u.wind; k.kitWet = () => u.weather.x; k.kitSnow = () => u.weather.y; k.kitRain = () => u.weather.z;
    k.kitExposure = () => u.exposure; k.kitSunDir = () => u.sunDir; k.kitSunColor = () => u.sunColor;
    k.kitNoise = () => S.noise(); k.kitScreenUv = () => screenUV; k.kitCameraPos = () => u.camPos;

    const phi = () => S.noise().mul(6.2831853);
    const mask = P => { if (!maskOn) return float(1); const m = u.mask.mul(vec4(P, 1)).xy; return mix(float(1), G.maskNode.sample(m).level(0).r, u.maskK); };

    // The L1 field around a surface, loaded once.
    const field = s => {
      if (s._field) return s._field;
      const f = S.gatherSH(C(s.P.add(s.Ng.mul(u.vol2.x))));
      if (objOn) If(ownObj(), () => { f.c0.assign(obj(0).xyz); f.cx.assign(obj(1).xyz); f.cy.assign(obj(2).xyz); f.cz.assign(obj(3).xyz); f.inVol.assign(1); });
      f.E = n => kitSH(f.c0, f.cx, f.cy, f.cz, n);
      return (s._field = f);
    };
    k.kitBeginSurface = s => { prep(s); field(s); };
    k.kitAmbientE = n => S.skySH(n);

    // beyond the cascades fall back to the volume or per-object visibility
    const farVis = (P, s) => {
      const v = s ? field(s).vis.y : S.visibility(P).y;
      return objOn ? select(hasObj(), obj(0).w, v) : v;
    };
    const sunVis = (P, N, s) => {
      if (!receive) return float(1);
      if (!cascades) return C(farVis(P, s));
      const r = C((ctx.char && s ? S.sunShadowNear : S.sunShadow)(P, N, phi())), v = r.x.toVar();
      If(r.y.lessThan(1), () => { v.assign(mix(farVis(P, s), r.x, r.y)); });
      return v;
    };
    k.kitSunShadow = (P, N) => {
      const p = C(f3(P)), n = f3(N);
      const v = cascades ? S.sunShadow(p, n, phi()) : vec3(1, 0, -1);
      const r = C(v); return mix(float(1), r.x, r.y).mul(mask(p));
    };
    k.kitSun = (P, N, s) => {
      const un = maskOn ? C(u.sunColor.mul(mask(P))) : u.sunColor;
      let sh;
      if (ctx.model === 'hair' && ctx.thick && cascades && receive) { const r = C(S.sunShadow1(P, N, phi())); sh = mix(farVis(P, s), r.x, r.y); } else sh = sunVis(P, N, s);
      if (s) sh = sh.mul(s.sunVis);
      sh = C(sh);
      const depth = (Q, r = 0.004) => cascades && receive ? S.sunThick(Q, float(r), phi()) : float(-1);
      return { L: u.sunDir, color: C(un.mul(sh)), unshadowed: un, shadow: sh, dist: float(1e4), radius: float(0), diffuse: float(1), specular: float(1), type: int(K.KIT_SUN), valid: kitLuma(u.sunColor).greaterThan(0), isSun: true, depth };
    };

    const keyCount = () => objOn ? int(obj(2).w) : int(0);
    k.kitLightCount = P => { const n = G.clusterCount(G.clusterOf(P)); return objOn ? n.add(keyCount()) : n; };
    const backLit = s => ctx.back || ctx.thick || ctx.model || (s && (s.wrap || s.translucency));

    // Evaluates local light `li` at P.
    const local = (li, P, N, s) => {
      const o = C(li.mul(LIGHT_STRIDE)), a = C(at(o)), b = C(at(o.add(1))), c = C(at(o.add(2))), e = C(at(o.add(3))), f = C(at(o.add(4))), g = C(at(o.add(5)));
      const lp = shapes ? vec3(a.xyz).toVar() : a.xyz;
      if (shapes) If(b.w.greaterThan(4.5), () => { const t = dot(P.sub(a.xyz), e.xyz).div(max(dot(e.xyz, e.xyz), 1e-6)).clamp(-1, 1); lp.addAssign(e.xyz.mul(t)); });
      const dv = C(lp.sub(P)), d2 = C(dot(dv, dv)), d = C(max(d2, 1e-8).sqrt()), L = C(dv.div(d)), att = K.kitAtten(d2, a.w, f.z, g.w).toVar();
      const cs = dot(L, c.xyz).negate();
      If(b.w.equal(K.KIT_SPOT), () => { att.mulAssign(smoothstep(c.w, max(e.w, c.w.add(1e-4)), cs)); });
      if (shapes) If(b.w.equal(K.KIT_AREA), () => { att.mulAssign(cs.saturate()); });
      att.mulAssign(g.y.equal(ctx.char ? 2 : 1).select(float(0), float(1)));
      const un = C(b.rgb.mul(att)), sh = float(1).toVar(), dw = float(f.x).toVar(), sw = float(f.y).toVar();
      const Ng = s ? s.Ng : N;
      if (s && mayBake) If(g.x.greaterThan(0.5).and(s.baked.greaterThan(0.5)), () => {
        dw.assign(0);
        // specular of baked lights survives only where the bake says light arrives
        sw.mulAssign(kitLuma(s.bakeE).div(max(kitLuma(un).mul(max(dot(Ng, L), 0.25)), 1e-4)).saturate());
      });
      if (objOn) If(g.x.greaterThan(0.5).and(ownObj()), () => { dw.assign(0); sw.assign(0); });
      if (s && !backLit(s)) If(dot(s.N, L).lessThanEqual(-0.05).and(dot(Ng, L).lessThanEqual(0)), () => { dw.assign(0); sw.assign(0); });
      const valid = att.greaterThan(0).and(dw.add(sw).greaterThan(0));
      const extra = C(at(o.add(6)));
      if (receive && S.shadowsOn && G.shadows.localMax) If(f.w.greaterThanEqual(0).and(valid), () => { sh.assign((ctx.model === 'hair' && ctx.thick ? S.localShadow1 : ctx.char && s ? S.localShadowNear : S.localShadow)(f.w, P, Ng, lp, extra.x, phi())); });
      let col = un.mul(sh);
      if (s && ctx.char) col = select(u.look.z.greaterThan(0).and(extra.y.lessThan(0.5)), limit(col, u.look.z), col);
      const type = shapes ? b.w.greaterThan(4.5).select(int(K.KIT_AREA), int(b.w)) : int(b.w);
      const l = { L, color: C(col), unshadowed: un, shadow: sh, dist: d, radius: f.z, diffuse: dw, specular: sw, type, valid: C(valid.and(sh.greaterThan(0.001))), isSun: false };
      if (ctx.thick) {
        // Transmission and hair need lights that the shadow map hides.
        l.open = C(valid);
        l.depth = (Q, r = 0.004) => {
          if (!(receive && S.shadowsOn && G.shadows.localMax)) return float(-1);
          const t = float(-1).toVar(); If(f.w.greaterThanEqual(0), () => { t.assign(S.localThick(f.w, Q, lp, extra.x, float(r), phi())); }); return t;
        };
      }
      return l;
    };
    const key = j => {
      const o = C(G.objIndex.mul(OBJ_STRIDE).add(O_BASE + 6).add(j.mul(2))), a = C(at(o)), b = C(at(o.add(1)));
      const col = ctx.char ? C(select(u.look.z.greaterThan(0), limit(b.rgb, u.look.z), b.rgb)) : b.rgb;
      return { L: a.xyz, color: col, unshadowed: b.rgb, shadow: float(1), dist: float(4), radius: float(0.3), diffuse: float(1), specular: float(1), type: int(K.KIT_KEY), valid: b.x.add(b.y).add(b.z).greaterThan(0), isSun: false, isKey: true };
    };
    k.kitGetLight = (i, P, N) => {
      const cl = C(G.clusterOf(P)), n = C(G.clusterCount(cl)), ii = int(i);
      if (!objOn) return local(G.clusterLight(cl, ii), P, N, null);
      // merge both sources into vars
      const l = { L: vec3(0, 1, 0).toVar(), color: vec3(0).toVar(), unshadowed: vec3(0).toVar(), shadow: float(1).toVar(), dist: float(1).toVar(), radius: float(0).toVar(), diffuse: float(0).toVar(), specular: float(0).toVar(), type: int(1).toVar(), isSun: false };
      const put = s => { for (const f in l) if (f !== 'isSun') l[f].assign(s[f]); };
      If(ii.lessThan(n), () => put(local(G.clusterLight(cl, ii), P, N, null))).Else(() => put(key(ii.sub(n))));
      l.valid = kitLuma(l.color).greaterThan(0); return l;
    };
    k._each = (P, N, s, cb) => {
      if (objOn) Loop({ start: int(0), end: keyCount(), name: 'kk' }, ({ kk }) => { cb(key(kk)); });
      const cl = C(G.clusterOf(P)), n = C(G.clusterCount(cl));
      Loop({ start: int(0), end: n, name: 'kl' }, ({ kl }) => {
        const li = C(G.clusterLight(cl, kl));
        const use = l => If(l.open || l.valid, () => { cb(l); });
        if (shapes) { use(local(li, P, N, s)); return; }
        const a = C(at(li.mul(LIGHT_STRIDE))), dv = C(a.xyz.sub(P)), d2 = C(dot(dv, dv));
        let ok = d2.lessThan(a.w.mul(a.w));
        if (s && !backLit(s)) ok = ok.and(dot(dv, s.N).greaterThan(d2.sqrt().mul(-0.05)).or(dot(dv, s.Ng).greaterThan(0)));
        If(ok, () => { use(local(li, P, N, s)); });
      });
    };
    k.kitEachLight = (P, N, cb) => k._each(C(f3(P)), C(f3(N)), null, cb);
    k.kitLightSum = P => {
      const p = C(f3(P)), sum = vec3(0).toVar(), cl = C(G.clusterOf(p));
      Loop({ start: int(0), end: G.clusterCount(cl), name: 'ks' }, ({ ks }) => { const li = C(G.clusterLight(cl, ks)); sum.addAssign(S.lightIrr(li, p).rgb.mul(at(li.mul(LIGHT_STRIDE).add(4)).x)); });
      if (objOn) Loop({ start: int(0), end: keyCount(), name: 'kj' }, ({ kj }) => { sum.addAssign(key(kj).unshadowed); });
      return sum;
    };

    k.kitIrradiance = (P, N) => {
      if (!objOn) return S.irradiance(P, N);
      const E = vec3(0).toVar();
      If(ownObj(), () => { E.assign(kitSH(obj(0).xyz, obj(1).xyz, obj(2).xyz, obj(3).xyz, N)); }).Else(() => { E.assign(S.irradiance(P, N)); });
      return E;
    };
    k.kitSkyVis = P => S.visibility(P).x;
    k.kitEnv = (R, rough) => S.env(f3(R), f1(rough));
    k.kitReflection = (P, R, rough) => S.reflection(P, R, f1(rough)).rgb;
    k.kitPlanarReflection = (P, N, rough) => {
      if (!planarOn) return vec4(0);
      const res = vec4(0).toVar(), r = f1(rough);
      const n = u.planarPlane.xyz, pd = dot(n, P).sub(u.planarPlane.w).abs();
      If(u.planarK.x.greaterThan(0).and(pd.lessThanEqual(u.planarK.z)), () => {
        const q = u.planar.mul(vec4(P, 1)).toConst();
        const dn = cameraViewMatrix.mul(vec4(N.sub(n.mul(dot(N, n))), 0)).xy;
        const st = C(q.xy.div(q.w).mul(vec2(0.5, -0.5)).add(0.5).add(dn.mul(vec2(0.072, -0.12)).mul(u.planarK.y).div(q.w.mul(0.08).add(1))));
        const lod = C(r.mul(u.planarK.w).mul(1.4)), tap = o => G.planarNode.sample(st.add(vec2(0, o))).level(lod).rgb;
        const col = vec3(tap(0)).toVar();
        if (k.KIT_Q >= 3) If(lod.greaterThan(0.7), () => { const o = lod.mul(0.008); col.assign(col.mul(0.4).add(tap(o).add(tap(o.negate())).mul(0.3))); });
        const e = smoothstep(vec2(0), vec2(0.03), min(st, st.oneMinus()));
        res.assign(vec4(min(col, vec3(64)), u.planarK.x.mul(e.x).mul(e.y).mul(smoothstep(0.5, 0.85, r).oneMinus())));
      });
      return res;
    };

    // ---------- shading ----------
    const prep = s => {
      if (s._prep) return s;
      s._prep = true;
      s.rough = C(f1(s.rough).clamp(0.03, 1));
      s._NoV = C(max(dot(s.N, s.V), 1e-3));
      s._f0 = C(K.kitF0(s));
      s._diff = C(s.albedo.mul(f1(s.metal).oneMinus()));
      const ab = C(envBRDFApprox(s.rough, s._NoV));
      s._ess = C(ab.x.add(ab.y));
      s._spec = C(s._f0.mul(ab.x).add(ab.y.mul(s._f0.g.mul(50).saturate())));
      s._comp = C(s._f0.mul(s._ess.max(0.2).reciprocal().sub(1)).add(1));
      s._R = C(s.V.negate().reflect(s.N));
      s._a = C(max(s.rough.mul(s.rough), 0.002));
      return s;
    };
    k._prep = prep; k._field = field; k._screenSSS = !!G.screenSSS;
    k.kitThickness = (l, P, r) => l.depth ? l.depth(C(f3(P)), r) : float(-1);
    k.kitSkinBRDF = (s, l, acc) => { CH.MODELS.skin.begin(s, k); CH.MODELS.skin.direct(s, l, acc, k); };
    k.kitHairBRDF = (s, l, acc) => { CH.MODELS.hair.begin(s, k); CH.MODELS.hair.direct(s, l, acc, k); };
    k.kitHairAmbient = (s, i, acc) => { CH.MODELS.hair.begin(s, k); CH.MODELS.hair.indirect(s, i, acc, k); };
    k.kitSurface = (P, N, albedo, rough = 0.5, metal = 0) => makeSurface(C(f3(P)), C(f3(N)), f3(albedo), rough, metal);

    k.kitBRDF = (s, l, acc, acc2) => {
      if (acc2) acc = { diffuse: acc, specular: acc2 };
      prep(s);
      const nl = C(dot(s.N, l.L)), NoL = C(nl.saturate());
      let dif = NoL;
      if (s.wrap) {
        const w = f1(s.wrap);
        if (s.sssColor) {   // per-channel wrap for skin
          const wv = C(s.sssColor.mul(w)), x = C(vec3(nl).add(wv).div(wv.add(1)).saturate());
          dif = min(x.mul(x).mul(wv.add(1)).div(wv.mul(0.5).add(1)).mul(0.9).add(NoL.mul(0.1)), vec3(1));
        } else { const x = C(nl.add(w).div(w.add(1)).saturate()); dif = min(x.mul(x).mul(w.add(1)).div(w.mul(0.5).add(1)).mul(0.9).add(NoL.mul(0.1)), 1); }
      }
      if (s.translucency) {
        const back = dot(s.V, nrm(l.L.add(s.N.mul(0.3))).negate()).saturate().pow(4).mul(0.8).add(nl.negate().saturate().mul(0.35)).add(0.1);
        const tc = s.transColor || s._diff.mul(s.albedo).mul(1.5);
        acc.diffuse.addAssign(tc.mul(l.color).mul(back.mul(s.translucency).mul(f1(s.thickness).mul(0.35).oneMinus()).mul(l.diffuse).mul(INV_PI)));
      }
      let a = s._a, norm = float(1), Ls = l.L;
      if (l.isKey) a = C(max(s._a, 0.08));
      else if (l.isSun) a = C(max(s._a, 0.006));
      else {   // representative point of a spherical source
        const Lv = C(l.L.mul(l.dist)), cr = C(s._R.mul(dot(Lv, s._R)).sub(Lv));
        Ls = C(nrm(Lv.add(cr.mul(l.radius.div(max(cr.length(), 1e-4)).saturate()))));
        const a1 = C(s._a.add(l.radius.div(max(l.dist, 0.1).mul(3))).saturate());
        norm = mix(s._a.mul(s._a).div(a1.mul(a1)), float(1), 0.5); a = C(mix(s._a, a1, 0.5));
      }
      const H = C(nrm(Ls.add(s.V))), NoH = C(dot(s.N, H).saturate()), VoH = C(dot(s.V, H).saturate());
      let D;
      if (s.anisotropy && s.tangent) {
        const T = s.tangent, B = s.N.cross(T), at_ = max(a.mul(s.anisotropy.add(1)), 0.002), ab_ = max(a.mul(f1(s.anisotropy).oneMinus()), 0.002);
        const th = dot(T, H).div(at_), bh = dot(B, H).div(ab_), w2 = th.mul(th).add(bh.mul(bh)).add(NoH.mul(NoH));
        D = w2.mul(w2).mul(at_).mul(ab_).mul(Math.PI).reciprocal();
      } else D = kitD_GGX(NoH, a);
      let spec = kitF_Schlick(s._f0, VoH).mul(D.mul(kitV_Smith(s._NoV, max(NoL, 1e-3), a)).mul(norm).mul(NoL)).mul(s._comp);
      const fd = kitF_Schlick(vec3(f1(s.specular).mul(0.04)), VoH).g.oneMinus();
      let dd = s._diff.mul(dif).mul(fd.mul(INV_PI));
      if (s.sheen) {
        const sr = max(s.sheenRough || float(0.5), 0.07), inv = C(sr.mul(sr).reciprocal()), s2 = NoH.mul(NoH).oneMinus().max(0.0078125);
        const Ds = inv.add(2).mul(s2.pow(inv.mul(0.5))).mul(0.5 * INV_PI);
        spec = spec.add(s.sheen.mul(Ds.div(NoL.add(s._NoV).sub(NoL.mul(s._NoV)).mul(4).add(1e-3))).mul(NoL));
      }
      if (s.clearcoat) {
        const ca = max((s.clearcoatRough || float(0.1)).pow2(), 0.003), Fc = C(kitF_Schlick(vec3(0.04), VoH).g.mul(s.clearcoat));
        spec = spec.mul(Fc.oneMinus()).add(Fc.mul(kitD_GGX(dot(s.Ng, H).saturate(), ca)).mul(0.25).div(max(VoH.mul(VoH), 0.1)).mul(dot(s.Ng, l.L).saturate()));
        dd = dd.mul(Fc.oneMinus());
      }
      acc.diffuse.addAssign(dd.mul(l.color).mul(l.diffuse));
      acc.specular.addAssign(min(spec.mul(l.color).mul(l.specular), vec3(u.specMax)));
    };

    k.kitGatherIndirect = s => {
      prep(s);
      const f = field(s), E = vec3(0).toVar(), dir = vec3(0).toVar(), ao = float(s.ao).toVar(), here = float(0).toVar(), wk = float(0).toVar();
      const normK = u.env.y.mul(mix(float(0.6), float(1), s.rough));
      const live = () => {
        E.assign(f.E(s.N)); const l = C(kitLuma(f.c0));
        dir.assign(vec3(kitLuma(f.cx), kitLuma(f.cy), kitLuma(f.cz)).div(max(l.mul(2), 1e-4)));
        here.assign(l.mul(INV_PI)); wk.assign(f.inVol.mul(normK));
      };
      if (mayBake) If(s.baked.greaterThan(0.5), () => {
        const lam = dot(s.N, s.bakeD).mul(0.5).add(0.5).div(max(dot(s.Ng, s.bakeD).mul(0.5).add(0.5), 0.25));
        E.assign(s.bakeE.mul(lam.clamp(0.4, 1.8))); dir.assign(s.bakeD); ao.assign(mix(float(1), s.ao, ctx.bakeAO ?? 0.5));
        here.assign(kitLuma(s.bakeE).mul(INV_PI)); wk.assign(normK);
      }).Else(live);
      else live();
      if (objOn) If(ownObj(), () => { wk.mulAssign(0.5); });
      const R = C(nrm(mix(s._R, s.N, s._a.mul(s._a)))), rad = vec3(0).toVar(), planarW = float(0).toVar();
      if (ctx.reflections !== false) {
        const r = C(S.reflection(s.P, R, s.rough));
        // keep reflections in step with the light that reaches this point
        const ratio = here.add(0.002).div(r.w.abs().add(0.002)).clamp(0.05, select(r.w.lessThan(0), float(2), float(1.5)));
        rad.assign(r.rgb.mul(mix(float(1), ratio, wk)));
        if (mayBake) rad.assign(mix(rad, E.mul(INV_PI), smoothstep(0.5, 1, s.rough).mul(0.6).mul(s.baked)));
        if (objOn) If(hasObj(), () => { rad.mulAssign(obj(1).w); });
        rad.mulAssign(dot(s._R, s.Ng).mul(1.2).add(1).saturate().pow2());
        if (planarOn && !ctx.char) If(dot(s.Ng, u.planarPlane.xyz).greaterThan(0.85), () => { const p = C(k.kitPlanarReflection(s.P, s.N, s.rough)); rad.assign(mix(rad, p.rgb, p.a)); planarW.assign(p.a); });
      } else rad.assign(E.mul(INV_PI));
      return { E, radiance: rad, R, dir, ao, specOcc: C(K.kitSpecOcc(s._NoV, ao, s.rough)), _planar: planarW };
    };

    k.kitAmbient = (s, i, acc, acc2) => {
      if (acc2) acc = { diffuse: acc, specular: acc2 };
      prep(s);
      const irr = C(i.E.mul(INV_PI)), Ems = C(s._ess.oneMinus()), Favg = C(s._f0.add(s._f0.oneMinus().div(21)));
      const Fms = C(s._spec.mul(Favg).div(max(Favg.mul(Ems).oneMinus(), vec3(1e-3))).mul(Ems));
      let d = s._diff.mul(irr).mul(s._spec.add(Fms).oneMinus()).mul(K.kitMultiBounce(i.ao, s._diff));
      let sp = i.radiance.mul(s._spec).add(irr.mul(Fms)).mul(i.specOcc);
      if (mayBake) {   // broad highlight from the dominant baked direction
        const bs = vec3(0).toVar(), dl = C(s.bakeD.length());
        If(s.baked.greaterThan(0.5).and(dl.greaterThan(0.05)), () => {
          const L = C(s.bakeD.div(dl)), kk = C(dl.mul(1.2).saturate()), a = C(max(s.rough, mix(float(0.6), float(0.3), kk)).pow2()), H = C(nrm(s.V.add(L))), nl = C(dot(s.N, L));
          const v = kitF_Schlick(s._f0, dot(s.V, H)).mul(kitD_GGX(dot(s.N, H).saturate(), a).mul(kitV_Smith(s._NoV, max(nl, 0.01), a)).mul(nl.saturate())).mul(s.bakeE).mul(kk.div(max(dot(s.Ng, L), 0.35)));
          bs.assign(min(v, vec3(8)).mul(smoothstep(0.15, 0.5, s.rough).mul(0.5).mul(i.ao)));
        });
        sp = sp.add(bs);
      }
      if (s.translucency) d = d.add(s._diff.mul(field(s).E(s.N.negate())).mul(f1(s.translucency).mul(INV_PI * 0.3)));
      if (s.sheen) sp = sp.add(s.sheen.mul(irr).mul(s._NoV.oneMinus().max(0).pow(4).mul(0.5).mul(i.ao)));
      let w = s._spec.mul(i.specOcc);
      if (s.clearcoat) {
        const Fc = C(dot(s.Ng, s.V).saturate().oneMinus().pow(5).mul(0.96).add(0.04).mul(s.clearcoat));
        const cr = C(S.reflection(s.P, s.V.negate().reflect(s.Ng), s.clearcoatRough || float(0.1)).rgb);
        const cr2 = cr.mul(kitLuma(i.radiance).div(max(kitLuma(cr), 1e-3)).clamp(0.25, 4));
        d = d.mul(Fc.oneMinus()); sp = sp.mul(Fc.oneMinus()).add(cr2.mul(Fc).mul(i.specOcc)); w = w.mul(Fc.oneMinus()).add(Fc.mul(i.specOcc));
      }
      acc.diffuse.addAssign(d); acc.specular.addAssign(sp);
      s._specW = ctx.char ? vec3(0) : i._planar ? w.mul(i._planar.oneMinus()) : w;
    };

    // Full lighting. Returns the pieces so the frame can composite screen-space effects.
    k._shade = (s, hooks = {}) => {
      prep(s); const f = field(s);
      const dd = vec3(0).toVar(), ds = vec3(0).toVar(), id = vec3(0).toVar(), is = vec3(0).toVar(), acc = { diffuse: dd, specular: ds };
      const model = ctx.model ? CH.MODELS[ctx.model] : null;
      if (model) model.begin(s, k);
      const direct = hooks.direct ? l => hooks.direct(s, l, acc, k) : model ? l => model.direct(s, l, acc, k) : l => k.kitBRDF(s, l, acc);
      const sunLum = float(0).toVar(), ndl = dot(s.N, u.sunDir);
      const facing = ctx.back || ctx.thick || s.translucency ? null : ndl.greaterThan(s.wrap ? f1(s.wrap).negate().sub(0.05) : -0.05);
      const on = kitLuma(u.sunColor).greaterThan(0);
      If(facing ? on.and(facing) : on, () => {
        const l = k.kitSun(s.P, select(dot(s.Ng, u.sunDir).lessThan(0), u.sunDir, s.Ng), s);
        if (ctx.thick) direct(l); else If(l.shadow.greaterThan(0.001), () => { direct(l); });
        sunLum.assign(kitLuma(dd.add(ds)));
      });
      If(kitLuma(u.sun2Color).greaterThan(0), () => { direct({ L: u.sun2Dir, color: u.sun2Color, unshadowed: u.sun2Color, shadow: float(1), dist: float(1e4), radius: float(0), diffuse: float(1), specular: float(1), type: int(K.KIT_SUN), valid: u.sun2Color.x.greaterThanEqual(0), isSun: true }); });
      if (F.lights > 0) k._each(s.P, s.Ng, s, direct);
      const ind = k.kitGatherIndirect(s), iacc = { diffuse: id, specular: is };
      if (hooks.indirect) hooks.indirect(s, ind, iacc, k); else if (model?.indirect) model.indirect(s, ind, iacc, k); else k.kitAmbient(s, ind, iacc);
      if (ctx.char) {
        const el = C(kitLuma(ind.E)), lvl = el.clamp(u.look.w, u.look.w.mul(6)), kd = C(dot(s.N, u.charKey).mul(0.6).add(0.4).saturate());
        id.addAssign(s._diff.mul(lvl.mul(u.look.y).mul(kd).mul(kd).mul(INV_PI)).mul(mix(vec3(1), ind.E.div(max(el, 1e-4)), 0.5)));
        const rn = C(nrm(mix(s.Ng, s.N, 0.4))), fr = dot(rn, s.V).saturate().oneMinus().pow(4);
        let rc = f.E(nrm(rn.sub(s.V))).mul(ctx.rim != null ? f1(ctx.rim) : u.look.x);
        if (model?.rim != null) rc = rc.mul(model.rim);
        if (objOn) rc = select(hasObj().and(obj(4).w.greaterThan(0.5)), obj(4).rgb, rc);
        const up = rn.y.mul(0.5).add(0.7).saturate();
        is.addAssign(min(rc, vec3(u.look.w.mul(8).add(0.5))).mul(fr.mul(up).mul(INV_PI * 2).mul(ind.ao)).mul(s.albedo.mul(0.65).add(0.35)));
      }
      return { dd, ds, id, is, sunLum, ind, specW: s._specW || vec3(0) };
    };
    k.kitShadeSplit = s => { const r = k._shade(s); return { diffuse: r.dd.add(r.id), specular: r.ds.add(r.is) }; };
    k.kitShade = s => { const r = k._shade(s); return r.dd.add(r.ds).add(r.id).add(r.is).add(s.emissive); };

    k.kitFog = P => S.fog(f3(P));
    k.kitApplyFog = (c, P) => { const f = C(S.fog(f3(P))); return mix(c, f.rgb, f.a); };
    k.kitFinish = (c, alpha, P) => vec4((ctx.additive ? f3(c).mul(S.fog(f3(P)).a.oneMinus()) : k.kitApplyFog(f3(c), P)).clamp(vec3(0), vec3(256)), f1(alpha));

    k.kitHasScene = () => !!ctx.scene;
    k.kitSceneDepth = st => ctx.scene ? select(u.viewMode.greaterThan(0.5), float(1e5), G.sceneDepth.sample(st).level(0).r) : float(1e5);
    k.kitSceneColor = (st, lod = 0) => ctx.scene ? select(u.viewMode.greaterThan(0.5), vec3(0), G.sceneColor.sample(st).level(f1(lod)).rgb) : vec3(0);
    k.kitViewDepth = P => cameraViewMatrix.mul(vec4(P, 1)).z.negate();
    return k;
  };

  const root = build({ global: true });
  root._for = build; root._shared = S;
  return root;
}
