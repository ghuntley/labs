// Stand-in `surface`, `glass` families for gpu until runtime/surface/gpu/ exists.
// Reads surface's packing (a: albedo, n: normal xy + roughness, h: height, ao, aux) or plain glTF maps.
import * as THREE from '../../three.gpu.js';
import { If, Loop, Break, float, int, vec2, vec3, vec4, mix, max, min, dot, abs, smoothstep, texture, uniform, attribute, select } from '../../tsl.js';
import { lit } from '../material.js';
import { rgb } from '../../core/descriptors.js';
import { noise2, kitSafeNormalize } from '../tsl-kit.js';

const C = n => n.toConst();
const STEPS = [0, 0, 10, 20, 28];

// Tangent frame from derivatives. T follows +u, B follows +v.
export function uvFrame(P, N, st) {
  const dp1 = C(P.dFdx()), dp2 = C(P.dFdy()), du1 = C(st.dFdx()), du2 = C(st.dFdy());
  const p2 = C(dp2.cross(N)), p1 = C(N.cross(dp1));
  const T = C(p2.mul(du1.x).add(p1.mul(du2.x))), B = C(p2.mul(du1.y).add(p1.mul(du2.y)));
  const det = dot(dp1, p2), sg = C(select(det.lessThan(0), float(-1), float(1)));
  // uv units per metre along each axis
  const k = C(max(max(dot(T, T), dot(B, B)), 1e-20).inverseSqrt());
  return { T: C(T.mul(k).mul(sg)), B: C(B.mul(k).mul(sg)), du1, du2, perM: C(max(dot(T, T), dot(B, B)).sqrt().div(max(abs(det), 1e-12))) };
}

function make(engine, o) {
  // o: { a, n, h, e, orm, gl, uvScale, tint, rough, roughShift, metal, metalMap, normal, ao, depth, ... }
  const U = {
    tint: uniform(new THREE.Vector3(1, 1, 1)), scale: uniform(new THREE.Vector4(1, 1, 0, 0)), p0: uniform(new THREE.Vector4()), p1: uniform(new THREE.Vector4()),
    p2: uniform(new THREE.Vector4()), emit: uniform(new THREE.Vector3()), avg: uniform(new THREE.Vector3(0.5, 0.5, 0.5)), under: uniform(new THREE.Vector4(0.3, 0.3, 0.3, 0.6)),
  };
  const set = q => {
    Object.assign(o, q);
    U.tint.value.fromArray(o.tint || [1, 1, 1]); U.avg.value.fromArray(o.avg || [0.5, 0.5, 0.5]);
    const sc = o.uvScale || [1, 1], off = o.offset || [0, 0]; U.scale.value.set(sc[0], sc[1], off[0], off[1]);
    U.p0.value.set(o.roughShift ?? 0, o.metal ?? 0, o.normal ?? 1, o.ao ?? 1);           // rough shift, metal, normal, ao
    U.p1.value.set(o.depth || 0, o.rough ?? 0.6, o.wear ?? 0, o.dirt ?? 0);
    U.p2.value.set(o.wet || 0, o.snow || 0, o.macro ?? 0.3, o.imperfect ?? 0.3);
    U.emit.value.fromArray(o.emissive || [0, 0, 0]);
    if (o.under) U.under.value.set(o.under[0], o.under[1], o.under[2], o.under[3] ?? 0.6);
  };
  set({});
  const steps = o.h && o.depth > 0.002 ? STEPS[engine.q.level] : 0;
  const m = lit(engine, { color: [1, 1, 1], roughness: 0.6, side: o.side === 'double' ? THREE.DoubleSide : o.side === 'back' ? THREE.BackSide : THREE.FrontSide, alphaTest: o.cut ? 0.5 : 0, vertexColors: !!o.vertexColors, bake: o.bake, clearcoat: o.clearcoat || 0, clearcoatRoughness: o.clearcoatRoughness ?? 0.1, sheen: o.sheen || 0, sheenColor: [0.5, 0.5, 0.5] }, {
    key: 'surface-fallback', uniforms: { tint: U.tint },
    surface(s, k) {
      const has = n => s.builder.hasGeometryAttribute(n);
      const mask = has('mask') ? C(attribute('mask', 'vec4')) : vec4(0, 0, 0, 1);
      let st, fr, tri = null;
      if (o.triplanar || !has('uv')) {
        const an = C(abs(s.Ng)); tri = true;   // dominant-axis projection
        st = C(select(an.y.greaterThan(max(an.x, an.z)), s.P.xz, select(an.x.greaterThan(an.z), vec2(s.P.z.negate().mul(s.Ng.x.sign()), s.P.y.negate()), vec2(s.P.x.mul(s.Ng.z.sign()), s.P.y.negate()))).mul(U.scale.xy));
      } else st = C(s.uv.add(U.scale.zw).mul(U.scale.xy));
      fr = uvFrame(s.P, s.Ng, st);
      const tex = (t, q) => texture(t, q).grad(fr.du1, fr.du2);
      let q = st, sunVis = float(1);
      if (steps && !tri) {
        const dist = C(k.kitCameraPos().sub(s.P).length()), fade = C(smoothstep(8, 18, dist).oneMinus());
        const out = vec2(st).toVar(), sv = float(1).toVar();
        If(fade.greaterThan(0.01), () => {
          const Tn = C(kitSafeNormalize(fr.T)), Bn = C(kitSafeNormalize(fr.B));
          const vz = C(max(dot(s.V, s.Ng), 0.15)), span = C(U.p1.x.mul(fr.perM).mul(fade));
          const dir = C(vec2(dot(s.V, Tn), dot(s.V, Bn)).div(vz).mul(span).negate());
          const n = mix(float(steps), float(Math.max(6, steps / 2)), vz).floor(), dz = C(n.reciprocal());
          const H = p => texture(o.h, p).grad(fr.du1, fr.du2).r.oneMinus();
          const z = float(0).toVar(), cur = vec2(st).toVar(), d = H(st).toVar();
          Loop({ start: int(0), end: int(steps), name: 'pm' }, () => { If(z.greaterThanEqual(d), () => { Break(); }); cur.addAssign(dir.mul(dz)); z.addAssign(dz); d.assign(H(cur)); });
          const prev = C(cur.sub(dir.mul(dz))), after = C(d.sub(z)), before = C(H(prev).sub(z).add(dz));
          const w = after.div(min(after.sub(before), -1e-5)).saturate();
          out.assign(select(z.greaterThan(0), mix(cur, prev, w), st));
          const L = k.kitSunDir(), lz = C(dot(L, s.Ng));
          if (engine.q.level >= 3) If(lz.greaterThan(0.02), () => {
            const ld = C(vec2(dot(L, Tn), dot(L, Bn)).div(max(lz, 0.1)).mul(span)), z0 = C(H(out)), occ = float(0).toVar();
            for (let i = 1; i <= 6; i++) { const t = z0.mul(i / 6); occ.assign(max(occ, z0.sub(t).sub(H(out.add(ld.mul(t)))).mul(8 / Math.sqrt(i)))); }
            sv.assign(occ.saturate().mul(0.8 * (o.shadow ?? 0.85)).oneMinus());
          });
        });
        q = C(out); sunVis = sv;
      }
      let alb = o.a ? tex(o.a, q) : vec4(1), albedo, rough, metal = U.p0.y, ao = float(1), height = float(0.5), cav = float(0), N = s.N;
      alb = C(alb); albedo = o.a ? alb.rgb.mul(U.tint) : U.avg;
      if (o.cut) s.alpha = alb.a;
      let nxy = null;
      if (o.n) { const t = C(tex(o.n, q)); nxy = t.xy.mul(2).sub(1); rough = o.gl ? U.p1.y : t.z.add(U.p0.x); } else rough = U.p1.y;
      if (o.orm) { const t = C(tex(o.orm, q)); ao = t.x; rough = t.y.add(U.p0.x); if (o.metalMap) metal = t.z; }
      if (o.h) { const t = C(tex(o.h, q)); height = t.x; if (!o.gl) { ao = t.y; if (o.metalMap) metal = t.z; else cav = t.z; } }
      if (nxy) {
        const xy = C(nxy.mul(U.p0.z)), z = max(dot(xy, xy).oneMinus(), 0.02).sqrt();
        // +Y of the map points up the image, which is -v for glTF UVs
        const bs = o.flipN ? 1 : -1;
        N = C(kitSafeNormalize(fr.T.mul(xy.x).add(fr.B.mul(xy.y.mul(bs))).add(s.Ng.mul(z))));
      }
      ao = mix(float(1), ao, U.p0.w).mul(mask.a);
      // broad variation and smudges
      const wp = C(s.P.xz.add(s.P.y.mul(vec2(0.71, 0.53))));
      const mac = o.noise ? C(texture(o.noise, wp.mul(0.11)).level(0)) : C(vec4(noise2(wp.mul(0.35)), noise2(wp.mul(1.3)), noise2(wp.mul(4.1)), 1));
      const A = vec3(albedo).toVar(), R = float(rough).toVar(), M = float(metal).toVar(), NN = vec3(N).toVar();
      A.mulAssign(mac.x.sub(0.5).mul(U.p2.z).mul(0.5).add(1));
      R.addAssign(mac.y.sub(0.5).mul(U.p2.z).mul(0.25));
      if (o.detail) { const d = C(texture(o.detail, wp.mul(0.9))); R.addAssign(d.x.sub(0.3).mul(0.18).add(d.y.mul(0.12)).mul(U.p2.w)); }
      else R.addAssign(mac.z.sub(0.5).mul(U.p2.w).mul(0.12));
      // wear on edges, dirt in cavities
      const wear = C(smoothstep(0.35, 0.75, mask.r.mul(U.p1.z.mul(2)).mul(mac.z.add(0.5))));
      A.assign(mix(A, U.under.rgb, wear)); R.assign(mix(R, U.under.w, wear));
      const dirt = C(max(mask.g, float(cav).mul(0.6)).mul(U.p1.w.mul(1.6)).mul(mac.y.add(0.5)).saturate());
      A.assign(mix(A, A.mul(vec3(0.45, 0.4, 0.35)), dirt)); R.assign(mix(R, float(0.9), dirt.mul(0.7)));
      // weather
      const wk = o.weather ?? 1, up = C(smoothstep(0.6, 0.95, s.Ng.y));
      const wet = C(max(max(U.p2.x, k.kitWet().mul(wk)), o.maskWet === false ? float(0) : mask.b).saturate());
      If(wet.greaterThan(0.001), () => {
        const puddle = C(smoothstep(0.45, 0.6, wet.mul(0.75).add(mac.x.sub(0.5).mul(0.8)).add(float(height).oneMinus().mul(0.25)).sub(0.25)).mul(up));
        A.mulAssign(mix(float(1), float(0.55), wet.mul(M.oneMinus())));
        R.assign(mix(mix(R, min(R, 0.25), wet), float(0.03), puddle)); NN.assign(mix(NN, s.Ng, puddle).normalize());
      });
      const snow = C(smoothstep(0.3, 0.6, max(U.p2.y, k.kitSnow().mul(wk)).mul(up).add(mac.y.sub(0.5).mul(0.3)).mul(max(U.p2.y, k.kitSnow().mul(wk)).greaterThan(0).select(float(1), float(0)))));
      A.assign(mix(A, vec3(0.8, 0.82, 0.86), snow)); R.assign(mix(R, float(0.7), snow)); M.mulAssign(snow.oneMinus());
      s.albedo = o.vertexColors ? A.mul(s.albedo) : A; s.rough = R.clamp(0.03, 1); s.metal = M; s.ao = ao; s.N = NN; s.sunVis = float(s.sunVis).mul(sunVis);
      if (o.e || (o.emissive && o.emissive.some(x => x > 0))) s.emissive = (o.e ? tex(o.e, q).rgb : alb.rgb).mul(U.emit);
    },
  });
  m.userData.avg = o.avg || [0.5, 0.5, 0.5];
  m._kit.surf = { set, o }; m._kit.textures = [o.a, o.n, o.h, o.e, o.orm, o.noise, o.detail].filter(Boolean);
  return m;
}

const fromResolved = (p, e, ctx, rec) => ({
  a: e?.a, n: e?.n, h: e?.h, e: e?.e, noise: ctx.shared?.noise, detail: ctx.shared?.detail,
  uvScale: p.triplanar ? [p.worldScale, p.worldScale] : p.uvScale, offset: p.offset, tint: p.tint, avg: p.avg, rough: p.rough, roughShift: p.roughShift,
  metal: p.metal >= 0 ? p.metal : p.metalConst, metalMap: p.metalMap && p.metal < 0, normal: p.normal, ao: p.ao, depth: p.depth, shadow: p.shadow,
  wear: p.wear, dirt: p.dirt, under: p.under, wet: p.wet, snow: p.snow, macro: p.macro, imperfect: p.imperfect, emissive: p.emissive,
  weather: p.weather >= 0 ? p.weather : ctx.engine.env.indoor ? 0 : 1, triplanar: !!p.triplanar, side: p.side, cut: p.cut, sheen: p.sheen ? p.sheen * 0.5 : 0, bake: rec.o?.bake,
});

// Backend object with the shape runtime/surface/index.js expects from its gl backend.
export function surfaceBackend(ctx) {
  const { engine } = ctx;
  const fix = t => { if (t && t.anisotropy < 2) { t.anisotropy = Math.min(engine.q.aniso || 1, ctx.T?.aniso || 8); t.needsUpdate = true; } return t; };
  const api = {
    make(rec) {
      engine.impl._owner.report('surface', 'stand-in');
      const e = ctx.tex.get(rec.id), m = make(engine, fromResolved(rec.p, e?.ready ? e : null, ctx, rec));
      rec.mat = m; return m;
    },
    update(rec, structural) {
      const e = ctx.tex.get(rec.id), o = fromResolved(rec.p, e?.ready ? e : null, ctx, rec), st = rec.mat._kit, cur = st.surf;
      const rebuild = structural || cur.o.a !== o.a || cur.o.n !== o.n || cur.o.h !== o.h || cur.o.e !== o.e;
      if (!rebuild) { cur.set(o); return; }
      // swap the shading in place so holders of the material keep working
      const fresh = make(engine, o), keep = { objSlot: st.objSlot, bake: st.bake, bakeSrc: st.bakeSrc, bakeGain: st.bakeGain };
      Object.assign(st, fresh._kit, keep); fresh._kit.objSlot = 0;
      rec.mat.side = fresh.side; rec.mat.alphaTest = fresh.alphaTest; rec.mat.sheen = fresh.sheen; rec.mat.sheenColor.copy(fresh.sheenColor);
      st.rekey(); rec.mat.needsUpdate = true;
    },
    loaded(e) { for (const k of ['a', 'n', 'h', 'e']) fix(e[k]); },
    custom: p => { engine.impl._owner.report('surface', 'stand-in'); return customSurface(engine, p); },
    glass: p => { engine.impl._owner.report('glass', 'stand-in'); return glass(engine, p); },
    emissive: p => engine.material('emissive', p),
  };
  return api;
}

// engine.material('surface', { map, normalMap, ormMap, heightMap, depth, sizeM, uv, maps: {a,n,h}, info })
export function customSurface(engine, p) {
  const svc = engine.services.surface, id = p.id || p.surface;
  if (id && svc?.material) { const o = { ...p }; delete o.id; delete o.surface; return svc.material(id, o); }
  const info = p.info || {}, packed = !!(p.maps || p.a);
  const maps = p.maps || (p.a ? p : { a: p.map, n: p.normalMap, h: p.heightMap, e: p.emissiveMap });
  const size = p.sizeM || (info.sizeM || 1) * (typeof p.scale === 'number' ? p.scale : 1), tile = p.uv === 'tile' || (!packed && !p.sizeM && p.uv !== 'm');
  const sc = tile ? 1 / (typeof p.scale === 'number' ? p.scale : 1) : 1 / size;
  const base = info.avg || p.avg || [1, 1, 1];
  let tint = rgb(p.tint ?? p.color ?? [1, 1, 1]);
  if (p.recolor) tint = rgb(p.recolor).map((c, i) => c / Math.max(base[i], 0.01));
  const r0 = info.rough ?? 0.5, rough = p.rough ?? p.roughness ?? (info.rough ?? 0.6);
  const em = p.emissive == null ? [0, 0, 0] : (typeof p.emissive === 'number' && p.emissive < 64 ? [p.emissive, p.emissive, p.emissive] : rgb(p.emissive)).map(x => x * (p.emissiveIntensity ?? 1));
  return make(engine, {
    ...maps, orm: p.ormMap, gl: !packed, flipN: packed ? false : !!(maps.n && maps.n.flipY), noise: p.noise, detail: p.detail,
    uvScale: [sc, sc], offset: p.offset, tint, avg: maps.a ? base.map((c, i) => Math.min(1, c * tint[i])) : tint,
    rough, roughShift: packed ? rough - r0 : (p.ormMap && (p.rough ?? p.roughness) != null ? rough - 0.5 : 0),
    metal: p.metal ?? p.metalness ?? info.metal ?? 0, metalMap: (info.aux === 'metal' || !!p.ormMap) && p.metal == null && p.metalness == null,
    normal: p.normal ?? 1, ao: p.ao ?? 1, depth: (p.depth ?? info.depthM ?? 0) * (p.relief ?? 1), shadow: p.shadow,
    wear: p.wear ?? 0.25, dirt: p.dirt ?? 0.2, under: p.under?.color ? [...rgb(p.under.color), p.under.rough ?? 0.5] : info.sub, wet: p.wet, snow: p.snow,
    macro: p.macro ?? 0.3, imperfect: p.imperfect ?? 0.3, emissive: em, weather: p.weather ?? (engine.env.indoor ? 0 : 1),
    triplanar: !!p.triplanar, side: p.side, cut: info.cut, clearcoat: p.clearcoat, clearcoatRoughness: p.clearcoatRoughness, sheen: p.sheen, bake: p.bake, vertexColors: p.vertexColors,
  });
}

// Thin glass: reflections added over a tinted, mostly clear body.
export function glass(engine, p = {}) {
  const tint = rgb(p.tint ?? p.color ?? [0.9, 0.95, 0.95]), op = p.opacity ?? 0.12, rough = p.rough ?? p.roughness ?? (p.frost ? 0.1 + p.frost * 0.5 : 0.04);
  const m = lit(engine, { color: tint.map(c => c * 0.3), roughness: rough, metalness: 0, transparent: true, opacity: op, depthWrite: false, side: p.side === 'front' ? THREE.FrontSide : THREE.DoubleSide, forceSinglePass: true }, {
    key: 'glass-fallback', castShadow: false,
    surface(s) {
      if (p.dirt) { const n = noise2(s.P.xy.add(s.P.z).mul(6)); s.rough = float(rough).add(n.mul(p.dirt * 0.4)); s.alpha = float(op).add(n.mul(p.dirt * 0.3)); }
      s.alpha = max(s.alpha, float(p.frost || 0).mul(0.6));
    },
    output(s, o, k) {
      // undo the blend on the specular so reflections keep their strength over a clear body
      const F = k.kitF_Schlick(vec3(0.04), max(dot(s.N, s.V), 0)).x, a = C(float(o.alpha).add(F.mul(float(o.alpha).oneMinus())).clamp(0.02, 1));
      o.color = vec3(o.color).div(a).min(vec3(200)); o.alpha = a;
    },
    indirect(s, i, acc, k) { k.kitAmbient(s, i, acc); acc.diffuse.mulAssign(s.alpha); },
    direct(s, l, acc, k) { k.kitBRDF(s, { ...l, diffuse: l.diffuse.mul(s.alpha) }, acc); },
  });
  return m;
}
