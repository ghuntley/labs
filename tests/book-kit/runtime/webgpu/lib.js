// The kit* TSL library bound to one engine. Mirrors the GLSL library of the gl backend.
import { Fn, If, Loop, Break, float, int, vec2, vec3, vec4, mat4, mix, max, min, dot, exp, exp2, pow, smoothstep, select, screenUV, screenCoordinate, cameraPosition, cameraViewMatrix, vogelDiskSample, uv } from '../tsl.js';
import * as K from './tsl-kit.js';
import { TUNE } from './tuning.js';
import { LIGHT_STRIDE, PROBE_STRIDE, OBJ_STRIDE, V_BASE, P_BASE, O_BASE } from './scene-gpu.js';
import { VIEW_STRIDE } from './shadows.js';

const { INV_PI, kitLuma, kitSH, kitD_GGX, kitV_Smith, kitF_Schlick, envBRDFApprox, f3, f1 } = K;
const C = n => n.toConst();

// Shared, stateless-per-material functions for one SceneGPU.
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
  const pcfSun = pcf(taps), pcfLocal = pcf(Math.min(taps, 8)), pcf1 = pcf(1);

  // x = visibility, y = coverage (0 beyond the cascades), z = cascade index
  const sunShadow = (filter, soft) => Fn(([P, N, phi]) => {
    const res = vec3(1, 0, -1).toVar();
    if (!shadowsOn || !G.shadows.cascades) return res;
    const count = int(u.sunShadow.x);
    Loop({ start: int(0), end: count, name: 'ci' }, ({ ci }) => {
      const o = ci.mul(VIEW_STRIDE).add(V_BASE).toConst(), prm = at(o.add(5)).toConst(), rect = at(o.add(4)).toConst();
      const nl = dot(N, u.sunDir), off = prm.x.mul(TUNE.shadowNormalTexels).mul(nl.saturate().oneMinus().mul(0.8).add(0.4));
      const q = viewMat(o).mul(vec4(P.add(N.mul(off)), 1)).xyz.toConst();
      const size = rect.zw.sub(rect.xy), rel = q.xy.sub(rect.xy).div(size).toConst(), edge = min(min(rel.x, rel.y), min(rel.x.oneMinus(), rel.y.oneMinus())).toConst();
      If(edge.greaterThan(0.01).and(q.z.lessThan(1)).and(q.z.greaterThan(0)), () => {
        const v = filter(vec3(q.xy, q.z.sub(prm.y)), rect, soft ? u.sunShadow.z.mul(TUNE.shadowSoftTexels) : float(1), phi);
        const last = ci.equal(count.sub(1));
        res.assign(vec3(v, last.select(smoothstep(0.01, 0.08, edge), float(1)), float(ci)));
        Break();
      });
    });
    return vec3(mix(float(1), res.x, u.sunShadow.y), res.y, res.z);
  }, { P: 'vec3', N: 'vec3', phi: 'float', return: 'vec3' });

  const localShadow = filter => Fn(([view, P, N, L, lpos, isPoint, phi]) => {
    if (!shadowsOn || !G.shadows.localMax) return float(1);
    const d = P.sub(lpos).toConst(), idx = int(view).toVar();
    If(isPoint.greaterThan(0.5), () => {
      const a = d.abs().toConst();
      If(a.x.greaterThanEqual(a.y).and(a.x.greaterThanEqual(a.z)), () => { idx.addAssign(d.x.greaterThan(0).select(int(0), int(1))); })
        .ElseIf(a.y.greaterThanEqual(a.z), () => { idx.addAssign(d.y.greaterThan(0).select(int(2), int(3))); })
        .Else(() => { idx.addAssign(d.z.greaterThan(0).select(int(4), int(5))); });
    });
    const o = idx.mul(VIEW_STRIDE).add(V_BASE).toConst(), prm = at(o.add(5)).toConst(), rect = at(o.add(4)).toConst();
    const dist = d.length(), texel = prm.x.mul(dist).toConst();
    const q4 = viewMat(o).mul(vec4(P.add(N.mul(texel.mul(2.0))).add(L.mul(texel.mul(1.0))), 1)).toConst();
    const q = q4.xyz.div(max(q4.w, 1e-5)).toConst();
    return filter(vec3(q.xy, min(q.z, 1)), rect, float(1.5), phi);
  }, { view: 'float', P: 'vec3', N: 'vec3', L: 'vec3', lpos: 'vec3', isPoint: 'float', phi: 'float', return: 'float' });

  // Irradiance volume. Returns c0.rgb + weight through several small lookups.
  const volCoord = P => {
    const g = P.sub(u.volMin).mul(u.volInv).toConst(), m = u.volDims.sub(1);
    const outside = max(max(g.negate(), g.sub(m)), vec3(0)).div(u.volInv).sub(u.volInv.reciprocal().mul(0.5)).max(0);
    const w = max(outside.x, max(outside.y, outside.z)).div(u.volParams.z).oneMinus().saturate().mul(u.volParams.x);
    return { g: g.clamp(vec3(0), m), w };
  };
  const volTap = (g, s) => { const D = u.volDims.z.add(2); return G.volNode.sample(vec3(g.xy.add(0.5).div(u.volDims.xy), g.z.add(1.5).add(D.mul(s)).div(D.mul(4)))).level(0); };
  const skySH = n => kitSH(u.sh[0], u.sh[1], u.sh[2], u.sh[3], n);

  // Packs irradiance and dominant direction: returns via two functions to stay in layout functions.
  const irradiance = Fn(([P, N]) => {
    const E = skySH(N).toVar();
    If(u.volParams.x.greaterThan(0.5), () => {
      const { g, w } = volCoord(P), gg = g.toConst();
      const v = kitSH(volTap(gg, 0).rgb, volTap(gg, 1).rgb, volTap(gg, 2).rgb, volTap(gg, 3).rgb, N).mul(u.volParams.y);
      E.assign(mix(E, v, w));
    });
    return E;
  }, { P: 'vec3', N: 'vec3', return: 'vec3' });
  // xyz dominant direction * directionality, w mean luminance
  const irrDir = Fn(([P]) => {
    const c0 = vec3(u.sh[0]).toVar(), d = vec3(kitLuma(u.sh[1]), kitLuma(u.sh[2]), kitLuma(u.sh[3])).toVar();
    If(u.volParams.x.greaterThan(0.5), () => {
      const { g, w } = volCoord(P), gg = g.toConst(), ww = w.toConst();
      c0.assign(mix(c0, volTap(gg, 0).rgb.mul(u.volParams.y), ww));
      d.assign(mix(d, vec3(kitLuma(volTap(gg, 1).rgb), kitLuma(volTap(gg, 2).rgb), kitLuma(volTap(gg, 3).rgb)).mul(u.volParams.y), ww));
    });
    const l = kitLuma(c0);
    return vec4(d.div(max(l, 1e-4)), l);
  }, { P: 'vec3', return: 'vec4' });
  // One fetch of the four coefficients for shading.
  const gatherSH = (P, N) => {
    const c0 = vec3(u.sh[0]).toVar(), cx = vec3(u.sh[1]).toVar(), cy = vec3(u.sh[2]).toVar(), cz = vec3(u.sh[3]).toVar();
    If(u.volParams.x.greaterThan(0.5), () => {
      const { g, w } = volCoord(P), gg = g.toConst(), ww = w.toConst(), k = u.volParams.y;
      c0.assign(mix(c0, volTap(gg, 0).rgb.mul(k), ww)); cx.assign(mix(cx, volTap(gg, 1).rgb.mul(k), ww));
      cy.assign(mix(cy, volTap(gg, 2).rgb.mul(k), ww)); cz.assign(mix(cz, volTap(gg, 3).rgb.mul(k), ww));
    });
    return { c0, cx, cy, cz };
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

  const env = (R, rough) => G.envAtlas.sample(float(0), R, rough);
  // rgb radiance, a = reference luminance of the source for normalisation (0 = none)
  const reflection = Fn(([P, R, rough]) => {
    const acc = vec3(0).toVar(), wsum = float(0).toVar(), ref = float(0).toVar();
    Loop({ start: int(0), end: u.probeCount, name: 'pi' }, ({ pi }) => {
      const o = pi.mul(PROBE_STRIDE).add(P_BASE).toConst(), a = at(o).toConst(), b = at(o.add(1)).toConst(), c = at(o.add(2)).toConst(), e = at(o.add(3)).toConst();
      const inside = min(P.sub(b.xyz), c.xyz.sub(P)).toConst(), dist = min(inside.x, min(inside.y, inside.z));
      const w = min(dist.div(max(b.w, 1e-3)).add(0.5).saturate(), wsum.oneMinus()).toConst();
      If(w.greaterThan(0.001), () => {
        const dir = vec3(R).toVar();
        If(e.x.greaterThan(0.5), () => {
          const sd = select(R.greaterThanEqual(vec3(0)), max(R, vec3(1e-4)), min(R, vec3(-1e-4))).toConst();
          const t3 = max(c.xyz.sub(P).div(sd), b.xyz.sub(P).div(sd)).toConst(), t = max(min(t3.x, min(t3.y, t3.z)), 0);
          dir.assign(mix(P.add(R.mul(t)).sub(a.xyz).normalize(), R, rough.mul(rough).mul(0.5)).normalize());
        });
        acc.addAssign(G.envAtlas.sample(c.w, dir, rough).mul(a.w).mul(w)); ref.addAssign(e.y.mul(w)); wsum.addAssign(w);
        If(wsum.greaterThan(0.999), () => { Break(); });
      });
    });
    If(wsum.lessThan(0.999), () => { const w = wsum.oneMinus(); acc.addAssign(env(R, rough).mul(w)); ref.addAssign(u.env.z.mul(w)); });
    return vec4(acc.mul(u.env.x), ref);
  }, { P: 'vec3', R: 'vec3', rough: 'float', return: 'vec4' });

  const fog = Fn(([P]) => {
    const res = vec4(0).toVar();
    If(u.fog2.z.greaterThan(0), () => {
      const ray = P.sub(u.camPos).toConst(), len = ray.length().toConst(), dir = ray.div(max(len, 1e-4)).toConst();
      const dist = max(len.sub(u.fog.z), 0), fall = max(u.fog.y, 1e-5);
      const h0 = u.camPos.y.add(dir.y.mul(min(u.fog.z, len))).sub(u.fog.x), k = dir.y.mul(dist).mul(fall).clamp(-20, 60).toConst();
      const integ = k.abs().greaterThan(1e-3).select(exp(k.negate()).oneMinus().div(k), float(1));
      const od = u.fog2.z.mul(exp(h0.mul(fall).negate().clamp(-40, 10))).mul(dist).mul(integ);
      const a = min(exp(od.negate()).oneMinus(), u.fog.w);
      const skyC = env(vec3(dir.x, max(dir.y, 0.02), dir.z).normalize(), float(0.6));
      const mu = max(dot(dir, u.sunDir), 0);
      const col = mix(u.fogColor.rgb, skyC, u.fog2.y).add(u.fogSun.mul(mu.pow(8).mul(0.25).add(mu.pow(48).mul(0.5))).mul(u.fog2.x));
      res.assign(vec4(col, a));
    });
    return res;
  }, { P: 'vec3', return: 'vec4' });

  const atten = Fn(([d, range, decay, radius]) => {
    const f = max(pow(max(d, 1e-3), decay), max(radius.mul(radius), 0.01)).reciprocal();
    return f.mul(d.div(max(range, 1e-3)).pow4().oneMinus().saturate().pow2());
  }, { d: 'float', range: 'float', decay: 'float', radius: 'float', return: 'float' });

  // Unshadowed irradiance arriving at P from light i, ignoring the surface. Returns rgb and packs nothing else.
  const lightIrr = Fn(([i, P]) => {
    const o = i.mul(LIGHT_STRIDE).toConst(), a = at(o).toConst(), b = at(o.add(1)).toConst(), c = at(o.add(2)).toConst(), e = at(o.add(3)).toConst(), f = at(o.add(4)).toConst(), g = at(o.add(5)).toConst();
    const lp = vec3(a.xyz).toVar();
    If(b.w.greaterThan(4.5), () => { const t = dot(P.sub(a.xyz), e.xyz).div(max(dot(e.xyz, e.xyz), 1e-6)).clamp(-1, 1); lp.addAssign(e.xyz.mul(t)); });
    const dv = lp.sub(P).toConst(), d = dv.length().toConst(), L = dv.div(max(d, 1e-4)).toConst(), k = atten(d, a.w, g.w, f.z).toVar();
    const cs = dot(L, c.xyz).negate();
    If(b.w.equal(K.KIT_SPOT), () => { k.mulAssign(smoothstep(c.w, max(e.w, c.w.add(1e-4)), cs)); })
      .ElseIf(b.w.equal(K.KIT_AREA), () => { k.mulAssign(c.w.greaterThan(0.5).select(cs.abs(), max(cs, 0))); });
    return vec4(b.rgb.mul(k), g.z);
  }, { i: 'int', P: 'vec3', return: 'vec4' });

  return { gatherSH, sunShadow: sunShadow(pcfSun, true), sunShadow1: sunShadow(pcf1, false), localShadow: localShadow(pcfLocal), localShadow1: localShadow(pcf1), irradiance, irrDir, visibility, env, reflection, fog, atten, lightIrr, noise, skySH, shadowsOn };
}

export function makeSurface(P, N, albedo, rough, metal, V) {
  return {
    P, N, Ng: N, V: V || cameraPosition.sub(P).normalize(), albedo: f3(albedo), rough: f1(rough), metal: f1(metal), ao: float(1), alpha: float(1), specular: float(1),
    emissive: vec3(0), sunVis: float(1), thickness: float(1), bakeE: vec3(0), bakeD: vec3(0), baked: float(0), custom0: vec4(0), custom1: vec4(0), uv: uv(), vary: {},
    // extras understood by the built-in BRDF
    clearcoat: null, clearcoatRough: null, sheen: null, sheenRough: null, translucency: null, wrap: null, sssColor: null, f0: null, anisotropy: null, tangent: null,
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
  for (const k of ['clearcoat', 'clearcoatRough', 'sheenRough', 'translucency', 'wrap', 'anisotropy']) if (s[k] != null) s[k] = f1(s[k]).toConst();
  for (const k of ['sheen', 'sssColor', 'f0', 'transColor', 'tangent']) if (s[k] != null) s[k] = f3(s[k]).toConst();
  return s;
}

// Builds the library for an engine. `ctx` carries per-material build constants.
export function makeLib(engine, G) {
  const S = shared(G), u = G.u, F = G.F, at = i => G.at(i);

  const build = (ctx = {}) => {
    const k = { ...K, engine, KIT_Q: engine.q.level, KIT_SHADOWS: S.shadowsOn, KIT_TAA: F.aa === 'taa', KIT_BAKED: !!ctx.baked, KIT_CHAR: !!ctx.char, KIT_HOST: false, defines: ctx.defines || {}, _ctx: ctx, _S: S, _G: G };
    const objOn = ctx.objects !== false && !ctx.global && G.variant.objects, shapes = G.variant.shapes;
    const obj = j => at(G.objIndex.mul(OBJ_STRIDE).add(O_BASE + j));
    const receive = ctx.receive !== false;

    k.fn = (f, type) => Fn(() => f(), type)();
    k.kitTime = () => u.time; k.kitWind = () => u.wind; k.kitWet = () => u.weather.x; k.kitSnow = () => u.weather.y; k.kitRain = () => u.weather.z;
    k.kitExposure = () => u.exposure; k.kitSunDir = () => u.sunDir; k.kitSunColor = () => u.sunColor;
    k.kitNoise = () => S.noise(); k.kitScreenUv = () => screenUV; k.kitCameraPos = () => u.camPos;

    const phi = () => S.noise().mul(6.2831853);
    const mask = P => { const m = u.mask.mul(vec4(P, 1)).xy; return mix(float(1), G.maskNode.sample(m).level(0).r, u.maskK); };

    // fallback sun visibility where cascades do not reach
    const farVis = (P, s) => {
      if (s && ctx.bakedSun) return s.sunVis;
      let v = S.visibility(P).y;
      if (objOn) v = select(G.objIndex.greaterThan(0), obj(0).w, v);
      return v;
    };
    k._sunVis = (P, N, s) => {
      if (!receive) return float(1);
      const own = s && !ctx.bakedSun ? s.sunVis : float(1);
      if (!S.shadowsOn || !G.shadows.cascades) return C(farVis(P, s).mul(own));
      const r = C(S.sunShadow(P, N, phi()));
      const v = r.x.toVar();
      If(r.y.lessThan(1), () => { v.assign(mix(farVis(P, s), r.x, r.y)); });
      return C(v.mul(own).mul(mask(P)));
    };
    k.kitSunShadow = (P, N) => k._sunVis(f3(P), f3(N), null);
    k.kitSun = (P, N, s) => {
      const sh = k._sunVis(P, N, s);
      return { L: u.sunDir, color: C(u.sunColor.mul(sh)), unshadowed: u.sunColor, shadow: sh, dist: float(1e4), radius: float(0.0047), diffuse: float(1), specular: float(1), type: int(K.KIT_SUN), valid: kitLuma(u.sunColor).greaterThan(0), isSun: true };
    };

    const keyCount = () => objOn ? int(obj(2).w) : int(0);
    k.kitLightCount = P => { const n = G.clusterCount(G.clusterOf(P)); return objOn ? n.add(keyCount()) : n; };

    // Evaluates local light `li` at P. R is the reflection vector used for area sources.
    const local = (li, P, N, s, cheap) => {
      const o = C(li.mul(LIGHT_STRIDE)), a = C(at(o)), b = C(at(o.add(1))), c = C(at(o.add(2))), e = C(at(o.add(3))), f = C(at(o.add(4))), g = C(at(o.add(5)));
      const lp = shapes ? vec3(a.xyz).toVar() : a.xyz, att = float(1).toVar(), rad = shapes ? float(f.z).toVar() : f.z;
      const R = s ? s._R : N;
      if (!cheap && shapes) {
        If(b.w.greaterThan(4.5), () => {   // tube: point on the segment nearest the reflection ray
          const l0 = a.xyz.sub(e.xyz).sub(P), ld = e.xyz.mul(2).toConst(), rl = dot(R, ld);
          const t = dot(R, l0).mul(rl).sub(dot(l0, ld)).div(max(dot(ld, ld).sub(rl.mul(rl)), 1e-5)).saturate();
          const tc = dot(l0.negate(), ld).div(max(dot(ld, ld), 1e-6)).saturate();
          lp.assign(P.add(l0).add(ld.mul(s ? mix(t, tc, 0.35) : tc)));
        }).ElseIf(b.w.equal(K.KIT_AREA), () => {
          const h = at(o.add(6)).xyz.toConst(), dn = dot(R, c.xyz), t = dot(a.xyz.sub(P), c.xyz).div(min(dn, -1e-3));
          const hitP = s ? P.add(R.mul(max(t, 0))) : P, q = hitP.sub(a.xyz).toConst();
          const x = dot(q, e.xyz).div(max(dot(e.xyz, e.xyz), 1e-6)).clamp(-1, 1), y = dot(q, h).div(max(dot(h, h), 1e-6)).clamp(-1, 1);
          lp.assign(a.xyz.add(e.xyz.mul(x)).add(h.mul(y)));
          rad.assign(max(f.z, e.xyz.length().mul(h.length()).sqrt().mul(0.6)));
        });
      }
      const dv = C(lp.sub(P)), dc = C(a.xyz.sub(P).length()), d = C(dv.length()), L = C(dv.div(max(d, 1e-4)));
      const cs = dot(a.xyz.sub(P).div(max(dc, 1e-4)), c.xyz).negate();
      If(b.w.equal(K.KIT_SPOT), () => { att.assign(smoothstep(c.w, max(e.w, c.w.add(1e-4)), cs)); })
      ;
      if (shapes) If(b.w.equal(K.KIT_AREA), () => { att.assign(c.w.greaterThan(0.5).select(cs.abs(), max(cs, 0))); });
      att.mulAssign(S.atten(shapes ? b.w.equal(K.KIT_AREA).select(max(dc, rad), d) : d, a.w, g.w, f.z));
      if (ctx.char) att.mulAssign(g.y.equal(2).select(float(0), float(1))); else att.mulAssign(g.y.equal(1).select(float(0), float(1)));
      const un = C(b.rgb.mul(att)), sh = float(1).toVar(), dw = float(f.x).toVar(), sw = float(f.y).toVar();
      if (s && (ctx.baked || ctx.mayBake)) If(g.x.greaterThan(0.5).and(s.baked.greaterThan(0.5)), () => {
        dw.assign(0);
        // specular of baked lights survives only where the bake says light arrives
        sw.mulAssign(kitLuma(s.bakeE).div(max(kitLuma(un).mul(max(dot(s.Ng, L), 0.2)), 1e-3)).mul(1.5).saturate());
      });
      if (objOn) If(g.x.greaterThan(0.5).and(obj(3).w.equal(1)), () => { dw.assign(0); sw.assign(0); });
      const facing = s && !ctx.back && !s.wrap && !s.translucency && !s._custom ? dot(s.N, L).greaterThan(0) : null;
      if (facing) If(facing.not(), () => { dw.assign(0); sw.assign(0); });
      if (receive && S.shadowsOn && G.shadows.localMax && !cheap) If(f.w.greaterThanEqual(0).and(att.greaterThan(1e-5)).and(dw.add(sw).greaterThan(0)), () => {
        const isPoint = b.w.equal(K.KIT_SPOT).and(c.w.greaterThan(Math.cos(1.3))).select(float(0), float(1));
        sh.assign(S.localShadow(f.w, P, N, L, a.xyz, isPoint, phi()));
      });
      const type = b.w.greaterThan(4.5).select(int(K.KIT_AREA), int(b.w));
      return { L, color: C(un.mul(sh)), unshadowed: un, shadow: sh, dist: d, radius: rad, diffuse: dw, specular: sw, type, valid: att.greaterThan(1e-5).and(dw.add(sw).greaterThan(0)), isSun: false };
    };
    const key = j => {
      const o = C(G.objIndex.mul(OBJ_STRIDE).add(O_BASE + 6).add(j.mul(2))), a = C(at(o)), b = C(at(o.add(1)));
      return { L: a.xyz, color: b.rgb, unshadowed: b.rgb, shadow: float(1), dist: a.w, radius: float(0.1), diffuse: float(1), specular: float(1), type: int(K.KIT_KEY), valid: b.x.add(b.y).add(b.z).greaterThan(0), isSun: false };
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
    k._each = (P, N, s, cb, cheap) => {
      const cl = C(G.clusterOf(P)), n = C(G.clusterCount(cl));
      Loop({ start: int(0), end: n, name: 'kl' }, ({ kl }) => {
        const li = C(G.clusterLight(cl, kl));
        if (shapes) { const l = local(li, P, N, s, cheap); If(l.valid, () => { cb(l); }); return; }
        const a = C(at(li.mul(LIGHT_STRIDE))), dv = C(a.xyz.sub(P)), d2 = C(dot(dv, dv));
        let ok = d2.lessThan(a.w.mul(a.w));
        if (s && !ctx.back && !s.wrap && !s.translucency && !s._custom) ok = ok.and(dot(dv, s.N).greaterThan(0));
        If(ok, () => { const l = local(li, P, N, s, cheap); If(l.valid, () => { cb(l); }); });
      });
      if (objOn) Loop({ start: int(0), end: keyCount(), name: 'kk' }, ({ kk }) => { cb(key(kk)); });
    };
    k.kitEachLight = (P, N, cb) => k._each(C(f3(P)), C(f3(N)), null, cb);
    k.kitLightSum = P => {
      const p = C(f3(P)), sum = vec3(0).toVar(), cl = C(G.clusterOf(p));
      Loop({ start: int(0), end: G.clusterCount(cl), name: 'ks' }, ({ ks }) => { sum.addAssign(S.lightIrr(G.clusterLight(cl, ks), p).rgb); });
      if (objOn) Loop({ start: int(0), end: keyCount(), name: 'kj' }, ({ kj }) => { sum.addAssign(key(kj).color); });
      return sum;
    };

    k.kitIrradiance = (P, N) => {
      if (!objOn) return S.irradiance(P, N);
      const E = vec3(0).toVar();
      If(G.objIndex.greaterThan(0), () => { E.assign(kitSH(obj(0).xyz, obj(1).xyz, obj(2).xyz, obj(3).xyz, N)); }).Else(() => { E.assign(S.irradiance(P, N)); });
      return E;
    };
    k.kitSkyVis = P => S.visibility(P).x;
    k.kitEnv = (R, rough) => S.env(f3(R), f1(rough));
    k.kitReflection = (P, R, rough) => S.reflection(P, R, f1(rough)).rgb;
    k.kitPlanarReflection = (P, N, rough) => {
      if (!F.planar) return vec4(0);
      const res = vec4(0).toVar();
      If(u.planarK.w.greaterThan(0.5), () => {
        const n = u.planarPlane.xyz, dist = dot(n, P).sub(u.planarPlane.w).abs();
        const w = smoothstep(u.planarK.z.mul(0.5), u.planarK.z, dist).oneMinus().mul(smoothstep(0.7, 0.95, dot(N, n))).mul(u.planarK.x).mul(smoothstep(0.3, 0.7, rough).oneMinus()).toConst();
        If(w.greaterThan(0.001), () => {
          const q = u.planar.mul(vec4(P, 1)).toConst(), st = q.xy.div(q.w).mul(vec2(0.5, -0.5)).add(0.5);
          const pert = N.sub(n.mul(dot(N, n))), pv = cameraViewMatrix.mul(vec4(pert, 0)).xy;
          const c = G.planarNode.sample(st.add(pv.mul(vec2(0.15, -0.15)).mul(u.planarK.y)).clamp(0.001, 0.999)).level(f1(rough).mul(8)).rgb;
          res.assign(vec4(c, w));
        });
      });
      return res;
    };

    // ---------- shading ----------
    const prep = s => {
      if (s._prep) return s;
      s._prep = true;
      s.rough = C(f1(s.rough).clamp(0.03, 1));
      s._NoV = C(dot(s.N, s.V).clamp(1e-3, 1));
      s._f0 = C(s.f0 || mix(vec3(0.04).mul(s.specular), s.albedo, s.metal));
      s._diff = C(s.albedo.mul(f1(s.metal).oneMinus()));
      const ab = C(envBRDFApprox(s.rough, s._NoV));
      s._spec = C(s._f0.mul(ab.x).add(ab.y.mul(s._f0.g.mul(50).saturate())));
      s._comp = C(s._f0.mul(ab.x.add(ab.y).max(0.1).reciprocal().sub(1)).add(1));
      s._R = C(s.V.negate().reflect(s.N));
      s._a = C(s.rough.mul(s.rough));
      return s;
    };
    k._prep = prep;
    k.kitSurface = (P, N, albedo, rough = 0.5, metal = 0) => makeSurface(C(f3(P)), C(f3(N)), f3(albedo), rough, metal);

    k.kitBRDF = (s, l, acc, acc2) => {
      if (acc2) acc = { diffuse: acc, specular: acc2 };
      prep(s);
      const ndl = C(dot(s.N, l.L)), NoL = C(ndl.saturate());
      let a = s._a, norm = float(1);
      if (!l.isSun) {   // widen the lobe for the source size, keeping energy
        const a2 = C(s._a.add(l.radius.div(max(l.dist, 0.05)).mul(0.5)).min(1));
        norm = s._a.div(a2).pow2().max(0.02); a = a2;
      }
      const H = C(K.kitSafeNormalize(l.L.add(s.V))), NoH = C(dot(s.N, H).saturate()), VoH = C(dot(s.V, H).saturate());
      const Fr = C(kitF_Schlick(s._f0, VoH));
      let D;
      if (s.anisotropy && s.tangent) {
        const T = s.tangent, B = s.N.cross(T), at_ = max(a.mul(s.anisotropy.add(1)), 0.002), ab_ = max(a.mul(f1(s.anisotropy).oneMinus()), 0.002);
        const th = dot(T, H).div(at_), bh = dot(B, H).div(ab_), w2 = th.mul(th).add(bh.mul(bh)).add(NoH.mul(NoH));
        D = w2.mul(w2).mul(at_).mul(ab_).mul(Math.PI).reciprocal();
      } else D = kitD_GGX(NoH, a);
      let spec = Fr.mul(D).mul(kitV_Smith(s._NoV, NoL, a)).mul(s._comp).mul(norm).min(vec3(60));
      let diff;
      if (s.wrap) {   // wrapped, tinted diffuse for skin and wax
        const w = s.wrap, sc = s.sssColor || vec3(1, 0.4, 0.25), wv = C(sc.mul(w));
        const wrapped = vec3(ndl).add(wv).div(wv.add(1)).saturate();
        diff = wrapped.div(wv.mul(0.5).add(1)).mul(s._diff).mul(INV_PI).mul(l.color);
      } else diff = s._diff.mul(INV_PI).mul(NoL).mul(l.color);
      diff = diff.mul(Fr.g.oneMinus());
      if (s.translucency) {
        const back = C(ndl.negate().add(0.3).div(1.3).saturate()), fwd = dot(s.V, l.L).negate().saturate().pow(4);
        const tc = s.transColor || s.albedo;
        // thin surfaces pass light even when their front is shadowed by themselves
        const tl = l.isSun && s._backShadow ? l.unshadowed.mul(s._backShadow) : l.color;
        acc.diffuse.addAssign(tc.mul(tl).mul(back.mul(0.6).add(fwd.mul(0.8))).mul(s.translucency).mul(f1(s.thickness).mul(0.7).oneMinus()).mul(INV_PI).mul(l.diffuse));
      }
      acc.diffuse.addAssign(diff.mul(l.diffuse));
      let out = spec.mul(NoL);
      if (s.sheen) {
        const sr = max(s.sheenRough || float(0.5), 0.07), inv = sr.mul(sr).reciprocal(), sin2 = NoH.mul(NoH).oneMinus().max(0.0078125);
        const Ds = inv.add(2).mul(sin2.pow(inv.mul(0.5))).mul(0.5 * INV_PI), Vs = NoL.add(s._NoV).sub(NoL.mul(s._NoV)).mul(4).max(1e-3).reciprocal();
        out = out.add(s.sheen.mul(Ds).mul(Vs).mul(NoL));
      }
      if (s.clearcoat) {
        const ca = max((s.clearcoatRough || float(0.1)).pow2(), 0.002), cn = dot(s.Ng, l.L).saturate(), ch = dot(s.Ng, H).saturate();
        const Fc = kitF_Schlick(vec3(0.04), VoH).x.mul(s.clearcoat);
        out = out.mul(Fc.oneMinus()).add(vec3(kitD_GGX(ch, ca).mul(kitV_Smith(max(dot(s.Ng, s.V), 1e-3), cn, ca)).mul(Fc).mul(cn).min(60)));
      }
      acc.specular.addAssign(out.mul(l.color).mul(l.specular));
    };

    k.kitGatherIndirect = s => {
      prep(s);
      const P = C(s.P.add(s.Ng.mul(u.volInv.x.reciprocal().mul(ctx.char ? 0.25 : 0.5).clamp(0.1, 0.8))));
      const E = vec3(0).toVar(), dir = vec3(0, 1, 0).toVar(), lvl = float(0).toVar(), specK = float(1).toVar();
      const fromWorld = () => { const c = S.gatherSH(P, s.N), l = C(max(kitLuma(c.c0), 1e-4)); E.assign(kitSH(c.c0, c.cx, c.cy, c.cz, s.N)); dir.assign(vec3(kitLuma(c.cx), kitLuma(c.cy), kitLuma(c.cz)).div(l)); lvl.assign(l); };
      const fromObj = () => { E.assign(kitSH(obj(0).xyz, obj(1).xyz, obj(2).xyz, obj(3).xyz, s.N)); const l = max(kitLuma(obj(0).xyz), 1e-4); dir.assign(vec3(kitLuma(obj(1).xyz), kitLuma(obj(2).xyz), kitLuma(obj(3).xyz)).div(l)); lvl.assign(l); specK.assign(obj(1).w); };
      const live = () => { if (objOn) If(G.objIndex.greaterThan(0), fromObj).Else(fromWorld); else fromWorld(); };
      let ao = s.ao;
      if (ctx.baked || ctx.mayBake) {
        If(s.baked.greaterThan(0.5), () => {
          const dl = C(s.bakeD.length()), dn = C(s.bakeD.div(max(dl, 1e-4)));
          // half-Lambert rebalancing keeps the mean and lets normal maps read
          const rel = dot(s.N, dn).mul(0.5).add(0.5).div(max(dot(s.Ng, dn).mul(0.5).add(0.5), 0.25));
          E.assign(s.bakeE.mul(mix(float(1), rel.clamp(0.25, 2.5), dl.saturate())));
          dir.assign(s.bakeD); lvl.assign(kitLuma(s.bakeE));
        }).Else(live);
        ao = mix(s.ao, mix(float(1), s.ao, ctx.bakeAO ?? 0.5), s.baked);
      } else live();
      ao = C(ao);
      const R = C(mix(s._R, s.N, s._a.mul(s._a)).normalize());
      const rad = vec3(0).toVar(), planarW = float(0).toVar();
      if (ctx.reflections !== false) {
        const r = C(S.reflection(s.P, R, s.rough));
        // normalise probe radiance by the local irradiance
        const hasLocal = ctx.baked || ctx.mayBake ? max(u.volParams.x, s.baked) : u.volParams.x;
        const hl = objOn ? max(hasLocal, G.objIndex.greaterThan(0).select(float(1), float(0))) : hasLocal;
        const ratio = lvl.div(max(r.w, 1e-3)).clamp(0.05, ctx.baked ? 2.0 : 1.5);
        rad.assign(r.rgb.mul(mix(float(1), ratio, u.env.y.mul(hl).mul(r.w.greaterThan(0).select(float(1), float(0))))).mul(specK));
        if (F.planar) { const p = C(k.kitPlanarReflection(s.P, s.N, s.rough)); rad.assign(mix(rad, p.rgb, p.a)); planarW.assign(p.a); }
      } else rad.assign(E.mul(INV_PI));
      const so = pow(s._NoV.add(ao), exp2(s.rough.mul(-16).sub(1))).sub(1).add(ao).saturate();
      const horizon = dot(s._R, s.Ng).add(1).saturate().pow2();
      return { E, radiance: rad, R, dir, ao, specOcc: C(mix(so.mul(horizon), float(1), planarW)), _planar: planarW };
    };

    k.kitAmbient = (s, i, acc, acc2) => {
      if (acc2) acc = { diffuse: acc, specular: acc2 };
      prep(s);
      // multi-bounce AO (Jimenez)
      const A = s.albedo, ga = A.mul(2.0404).sub(0.3324), gb = A.mul(-4.7951).add(0.6417), gc = A.mul(2.7552).add(0.6903);
      const occ = max(vec3(i.ao), vec3(i.ao).mul(ga).add(gb).mul(i.ao).add(gc).mul(i.ao));
      let d = s._diff.mul(i.E).mul(INV_PI).mul(occ).mul(s._spec.oneMinus());
      let sp = i.radiance.mul(s._spec).mul(i.specOcc);
      if (s.translucency) d = d.add((s.transColor || s.albedo).mul(i.E).mul(INV_PI * 0.35).mul(s.translucency).mul(i.ao));
      if (s.sheen) sp = sp.add(s.sheen.mul(i.E).mul(INV_PI * 0.25).mul(s._NoV.oneMinus().pow2().add(0.2)).mul(i.ao));
      let w = s._spec.mul(i.specOcc);
      if (s.clearcoat) {
        const cr = s.clearcoatRough || float(0.1), Fc = kitF_Schlick(vec3(0.04), s._NoV).x.mul(s.clearcoat).toConst();
        const cr3 = ctx.reflections !== false ? S.reflection(s.P, s._R, cr).rgb : i.radiance;
        const scale = kitLuma(i.radiance).div(max(kitLuma(S.reflection(s.P, i.R, s.rough).rgb), 1e-3)).clamp(0, 2);
        d = d.mul(Fc.oneMinus()); sp = sp.mul(Fc.oneMinus()).add(cr3.mul(scale).mul(Fc).mul(i.specOcc)); w = w.mul(Fc.oneMinus()).add(Fc.mul(i.specOcc));
      }
      acc.diffuse.addAssign(d); acc.specular.addAssign(sp);
      s._specW = i._planar ? w.mul(i._planar.oneMinus()) : w;
    };

    // Full lighting. Returns the pieces so the frame can composite screen-space effects.
    k._shade = (s, hooks = {}) => {
      prep(s); if (hooks.direct) s._custom = true;
      const dd = vec3(0).toVar(), ds = vec3(0).toVar(), id = vec3(0).toVar(), is = vec3(0).toVar(), acc = { diffuse: dd, specular: ds };
      const direct = hooks.direct ? l => hooks.direct(s, l, acc, k) : l => k.kitBRDF(s, l, acc);
      const sunLum = float(0).toVar();
      If(kitLuma(u.sunColor).greaterThan(0), () => {
        const facing = dot(s.N, u.sunDir).greaterThan(ctx.back || s.wrap || s.translucency ? -1.01 : -0.05);
        If(facing, () => {
          let l;
          if (s.translucency && receive && S.shadowsOn && G.shadows.cascades) {
            // sample the shadow on the lit side for transmitted light
            const side = dot(s.Ng, u.sunDir).lessThan(0).select(s.Ng.negate(), s.Ng);
            l = k.kitSun(s.P, side, s); s._backShadow = l.shadow;
          } else l = k.kitSun(s.P, s.Ng, s);
          direct(l); s._backShadow = null;
          sunLum.assign(kitLuma(dd.add(ds)));
        });
      });
      If(kitLuma(u.sun2Color).greaterThan(0), () => { direct({ L: u.sun2Dir, color: u.sun2Color, unshadowed: u.sun2Color, shadow: float(1), dist: float(1e4), radius: float(0.01), diffuse: float(1), specular: float(1), type: int(K.KIT_SUN), valid: u.sun2Color.x.greaterThanEqual(0), isSun: true }); });
      if (F.lights > 0) k._each(s.P, s.Ng, s, direct);
      const ind = k.kitGatherIndirect(s), iacc = { diffuse: id, specular: is };
      if (hooks.indirect) hooks.indirect(s, ind, iacc, k); else k.kitAmbient(s, ind, iacc);
      if (ctx.char || ctx.rim) {
        const rimK = ctx.rim != null ? f1(ctx.rim) : u.look.x, fr = C(s._NoV.oneMinus().pow(3));
        const base = ind.E.mul(INV_PI);
        let rc = base.mul(rimK).mul(2);
        if (objOn) rc = select(obj(4).w.greaterThan(0.5).and(G.objIndex.greaterThan(0)), obj(4).rgb.mul(INV_PI), rc);
        id.addAssign(rc.mul(fr).mul(mix(s.albedo, vec3(1), 0.5)).mul(ind.ao));
        if (ctx.char) {
          // gentle camera fill keeps faces readable in the dark
          const grey = float(0.18 * Math.PI).div(max(u.exposure, 1e-3));
          id.addAssign(s._diff.mul(max(grey.mul(u.look.y).sub(kitLuma(ind.E)), 0)).mul(INV_PI).mul(s._NoV.mul(0.6).add(0.4)));
        }
      }
      return { dd, ds, id, is, sunLum, ind, specW: s._specW || vec3(0) };
    };
    k.kitShade = s => { const r = k._shade(s); return r.dd.add(r.ds).add(r.id).add(r.is).add(s.emissive); };

    k.kitFog = P => S.fog(f3(P));
    k.kitApplyFog = (c, P) => { const f = C(S.fog(f3(P))); return mix(c, f.rgb, f.a); };
    k.kitFinish = (c, alpha, P) => vec4(k.kitApplyFog(f3(c), P), f1(alpha));

    k.kitHasScene = () => !!ctx.scene;
    k.kitSceneDepth = st => ctx.scene ? G.sceneDepth.sample(st).level(0).r : float(1e4);
    k.kitSceneColor = (st, lod = 0) => ctx.scene ? G.sceneColor.sample(st).level(f1(lod)).rgb : vec3(0);
    k.kitViewDepth = P => cameraViewMatrix.mul(vec4(P, 1)).z.negate();
    return k;
  };

  const root = build({ global: true });
  root._for = build; root._shared = S;
  return root;
}
