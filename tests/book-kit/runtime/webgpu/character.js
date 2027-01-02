// Shading models for characters: skin, eyes and hair. `lit(engine, params, { model: 'skin' | 'eye' | 'hair' })`
// swaps one in for the default BRDF; families fill the extra KitSurface fields in their `surface` hook.
import * as THREE from '../three.gpu.js';
import { If, float, vec2, vec3, vec4, mix, max, min, dot, abs, exp, sqrt, log, sin, cos, smoothstep, select, texture, refract, attribute, normalGeometry, tangentLocal, modelWorldMatrix } from '../tsl.js';
import { INV_PI, kitLuma, kitD_GGX, kitV_Smith, kitF_Schlick, kitSafeNormalize as nrm, kitMultiBounce, f1, f3 } from './tsl-kit.js';
import { TUNE } from './tuning.js';
import { rng } from '../core/util.js';

const C = n => n.toConst();
const or = (v, d) => v == null ? float(d) : f1(v);


// ---------- skin ----------
// Transmittance through `mm` millimetres of skin: exponential falloff per channel, after the
// sum-of-Gaussians profile of Jimenez et al. 2010.
export const kitSkinTransmit = mm => exp(vec3(mm).div(vec3(...TUNE.skinTransmitMm)).negate());

const skin = {
  rim: 0.6,
  begin(s, k) {
    if (s._skin) return; s._skin = true;
    if (!s.f0) s.f0 = vec3(0.028).mul(s.specular);
    k._prep(s);
    s._scatter = C(or(s.scatter, 1)); s._transmit = C(or(s.transmit, 1)); s._lobe = C(or(s.lobe, 0.7)); s._fuzz = C(or(s.fuzz, 0.25));
    // Curvature in 1/m. Without a baked value assume the scale of facial features.
    s._curv = C(or(s.curvature, 40));
    // Red light diffuses furthest, so its diffuse term sees a smoother normal.
    s._Nr = C(nrm(mix(s.N, s.Ng, s._scatter.mul(0.7).saturate()))); s._Ngb = C(nrm(mix(s.N, s.Ng, s._scatter.mul(0.25).saturate())));
    s._tint = s.sssColor ? C(f3(s.sssColor)) : vec3(1, 0.37, 0.3);
  },
  direct(s, l, acc, k) {
    const nl = C(dot(s.N, l.L)), ng = C(dot(s.Ng, l.L)), NoL = C(nl.saturate());
    // specular: two GGX lobes
    let a = s._a, Ls = l.L, norm = float(1);
    if (l.isSun) a = C(max(a, 0.02)); else if (l.isKey) a = C(max(a, 0.08));
    else {
      const Lv = C(l.L.mul(l.dist)), cr = C(s._R.mul(dot(Lv, s._R)).sub(Lv));
      Ls = C(nrm(Lv.add(cr.mul(l.radius.div(max(cr.length(), 1e-4)).saturate()))));
      const a1 = C(a.add(l.radius.div(max(l.dist, 0.1).mul(3))).saturate()); norm = mix(a.mul(a).div(a1.mul(a1)), float(1), 0.5); a = C(mix(a, a1, 0.5));
    }
    const H = C(nrm(Ls.add(s.V))), NoH = C(dot(s.N, H).saturate()), VoH = C(dot(s.V, H).saturate());
    const a0 = C(max(a.mul(0.75), 0.02)), a1 = C(min(a.mul(1.6), 1));
    const D = mix(kitD_GGX(NoH, a1), kitD_GGX(NoH, a0), s._lobe), F = C(kitF_Schlick(s._f0, VoH));
    const spec = F.mul(D.mul(kitV_Smith(s._NoV, max(NoL, 1e-3), a)).mul(norm).mul(NoL)).mul(s._comp);
    acc.specular.addAssign(min(spec.mul(l.color).mul(l.specular), vec3(k._G.u.specMax)));

    // diffuse
    const nd = C(vec3(dot(s._Nr, l.L), dot(s._Ngb, l.L), nl));
    // With screen diffusion most of the spread happens there; a little wrap keeps the terminator soft at any distance.
    const w = C(s._tint.mul(s._curv.mul(0.012).clamp(0.12, 0.6)).mul(s._scatter).mul(k._screenSSS ? 0.35 : 0.8));
    const x = C(nd.add(w).div(w.add(1)).saturate());
    const dif = mix(x, x.mul(x).mul(vec3(3).sub(x.mul(2))), 0.35).mul(w.mul(0.25).add(1));
    // shadow penumbrae pick up the same red fringe
    const sh = C(l.shadow), fringe = C(select(sh.greaterThan(0), max(sh, 1e-4).pow(mix(vec3(1), vec3(0.55, 0.85, 1), s._scatter.saturate())), vec3(0)));
    const keep = F.g.oneMinus();
    acc.diffuse.addAssign(s._diff.mul(dif).mul(keep.mul(INV_PI)).mul(l.unshadowed).mul(fringe).mul(l.diffuse));

    // vellus hair: a faint sheen at grazing angles
    const fz = C(s._NoV.oneMinus().pow(4).mul(ng.add(0.3).saturate()).mul(s._fuzz).mul(0.12));
    acc.specular.addAssign(l.color.mul(fz).mul(mix(vec3(1), s.albedo, 0.5)).mul(l.specular));

    // light passing through ears, nostrils and fingers
    if (l.depth && k.KIT_Q >= 2) If(ng.lessThan(0.1).and(s._transmit.greaterThan(0)), () => {
      // measured from inside the surface, so grazing light on the lit side does not leak through
      const t = C(l.depth(s.P.sub(s.Ng.mul(0.003)), 0.005));
      If(t.greaterThanEqual(0), () => {
        const T = kitSkinTransmit(max(t.mul(1000), 2.5));
        const back = smoothstep(-0.1, 0.6, ng.negate());
        acc.diffuse.addAssign(T.mul(s._diff).mul(l.unshadowed).mul(back.mul(s._transmit).mul(l.diffuse)).mul(TUNE.skinTransmitGain * INV_PI));
      });
    });
  },
  indirect(s, i, acc, k) {
    const f = k._field(s);
    // soften occlusion per channel
    const E = C(mix(i.E, vec3(f.E(s._Nr).x, i.E.y, i.E.z), 0.5));
    const ao = C(mix(vec3(i.ao), vec3(1), s._tint.mul(0.35).mul(s._scatter.saturate())));
    const irr = C(E.mul(INV_PI));
    acc.diffuse.addAssign(s._diff.mul(irr).mul(s._spec.oneMinus()).mul(kitMultiBounce(i.ao, s._diff).max(ao.mul(0.9))));
    acc.specular.addAssign(i.radiance.mul(s._spec).mul(i.specOcc).add(irr.mul(s._NoV.oneMinus().pow(4).mul(s._fuzz).mul(0.06)).mul(i.ao)));
    s._specW = vec3(0);
  },
};

// ---------- eye ----------
// s.eye = { axis, iris (0..1 mask), irisN, depth } prepared by the family; without it the eye is a wet sphere.
const eye = {
  rim: 0,
  begin(s, k) {
    if (s._eye) return; s._eye = true;
    if (!s.f0) s.f0 = vec3(0.025);
    k._prep(s);
    const e = s.eye || {};
    s._iris = C(or(e.iris, 0)); s._axis = C(e.axis ? f3(e.axis) : s.Ng); s._irisN = C(e.irisN ? f3(e.irisN) : s.N);
    s._occ = C(or(s.occlusion, 1));
  },
  direct(s, l, acc, k) {
    // cornea: a mirror of the source, whose reflected radiance is bounded by the source's own
    const nl = C(dot(s.N, l.L)), NoL = C(nl.saturate());
    // Large sources are drawn smaller than they are, which keeps a readable catchlight.
    const ang = C(l.isSun ? float(0.03) : l.isKey ? float(0.08) : l.radius.div(max(l.dist, 0.1)).clamp(0.06, 0.14));
    const cr = C(dot(s._R, l.L)), edge = C(ang.mul(ang).mul(0.5));
    const disc = smoothstep(edge.mul(2).oneMinus(), edge.mul(0.5).oneMinus(), cr);
    const spec = kitF_Schlick(s._f0, dot(s.V, nrm(l.L.add(s.V))).saturate()).mul(disc.div(ang.mul(ang).mul(Math.PI))).mul(NoL.mul(4).saturate()).mul(TUNE.catchlight);
    acc.specular.addAssign(min(spec.mul(l.color).mul(l.specular).mul(mix(float(0.5), float(1), s._occ)), vec3(k._G.u.specMax)));
    // sclera scatters; the iris is lit through the cornea, which focuses light on its far side
    const sclera = nl.add(0.35).div(1.35).saturate();
    const caustic = C(dot(s._irisN, l.L).add(0.25).div(1.25).saturate()), power = mix(float(4), float(1), dot(s._axis, l.L).saturate());
    const iris = caustic.pow(power).mul(power.mul(0.35).add(0.75));
    acc.diffuse.addAssign(s._diff.mul(mix(sclera, iris, s._iris)).mul(INV_PI).mul(l.color).mul(l.diffuse).mul(s._occ));
  },
  indirect(s, i, acc, k) {
    const f = k._field(s), E = mix(i.E, f.E(s._axis), s._iris);
    acc.diffuse.addAssign(s._diff.mul(E).mul(INV_PI).mul(s._spec.oneMinus()).mul(i.ao).mul(s._occ));
    acc.specular.addAssign(i.radiance.mul(s._spec).mul(i.specOcc).mul(s._occ.mul(s._occ)));
    s._specW = vec3(0);
  },
};

// ---------- hair ----------
// Marschner lobes after Karis, "Physically Based Hair Shading in Unreal Engine" (2016), plus a wrapped
// multiple-scattering term. s.strand runs from root to tip in world space.
const hg = (B, t) => exp(t.mul(t).mul(-0.5).div(B.mul(B))).div(B.mul(2.5066));
const hf = c => { const x = C(c.oneMinus().saturate()); return x.mul(x).mul(x).mul(x).mul(x).mul(0.9535).add(0.0465); };
const hair = {
  rim: 0.3,
  begin(s, k) {
    if (s._hair) return; s._hair = true;
    k._prep(s);
    s._T = C(s.strand ? nrm(f3(s.strand)) : nrm(vec3(0, -1, 0).sub(s.N.mul(s.N.y.negate())).add(vec3(1e-3, 0, 0))));
    s._B = C(s.rough.clamp(0.12, 1)); s._shift = C(or(s.shift, 0.035));
    s._base = C(max(s.albedo, vec3(0.004))); s._ms = C(s._base.pow(vec3(0.8)).mul(1.6)); s._occ = C(or(s.occlusion, 1));
    s._tv = C(dot(s._T, s.V).clamp(-1, 1));
  },
  direct(s, l, acc, k) {
    const T = s._T, V = s.V, L = l.L, tl = C(dot(T, L).clamp(-1, 1)), tv = s._tv, VoL = C(dot(V, L));
    const cd = C(sqrt(sqrt(max(float(0.5).add(dot(vec2(sqrt(max(tl.mul(tl).oneMinus(), 0)), tl), vec2(sqrt(max(tv.mul(tv).oneMinus(), 0)), tv)).mul(0.5)), 1e-4))));
    const Lp = C(L.sub(T.mul(tl))), Vp = C(V.sub(T.mul(tv)));
    const cp = C(dot(Lp, Vp).mul(dot(Lp, Lp).mul(dot(Vp, Vp)).add(1e-4).inverseSqrt())), chp = C(sqrt(cp.mul(0.5).add(0.5).saturate()));
    const B = C(s._B.mul(s._B)), sum = C(tl.add(tv)), cv = C(sqrt(max(tv.mul(tv).oneMinus(), 0)));
    const shifted = (alpha, w) => { const sa = C(sin(alpha)), ca = C(cos(alpha)); return sa.mul(2).mul(ca.mul(w).mul(cv).add(sa.mul(tv))); };
    // R: white primary highlight
    const R = hg(B.mul(1.4142).mul(max(chp, 0.15)), sum.sub(shifted(s._shift.mul(-2), chp))).mul(chp.mul(0.25)).mul(hf(sqrt(VoL.mul(0.5).add(0.5).saturate()))).mul(s.specular).mul(1.6);
    // TRT: coloured secondary highlight
    const fT = C(hf(cd.mul(0.5))), trt = hg(B.mul(2), sum.sub(shifted(s._shift.mul(4), float(1)))).mul(exp(cp.mul(17).sub(16.78))).mul(fT.oneMinus().pow(2).mul(fT)).mul(s._base.pow(vec3(float(0.8).div(cd))));
    // TT: transmission when backlit
    const n2 = C(float(1.19).div(cd).add(cd.mul(0.36))), a = n2.reciprocal(), h = C(a.mul(0.6).sub(a.mul(a).mul(0.8)).add(1).mul(chp));
    const fTT = hf(cd.mul(sqrt(h.mul(h).oneMinus().saturate())));
    const tt = hg(B.mul(0.5), sum.sub(s._shift)).mul(exp(cp.mul(-3.65).sub(3.98))).mul(fTT.oneMinus().pow(2)).mul(s._base.pow(vec3(sqrt(h.mul(a).pow(2).oneMinus().max(0)).mul(0.5).div(cd))));

    // Self shadowing through the hair volume.
    const vis = float(l.shadow).toVar(), deep = float(l.shadow).toVar();
    if (l.depth && k.KIT_Q >= 2) {
      const t = C(l.depth(s.P, 0.004));
      If(t.greaterThanEqual(0), () => { vis.assign(exp(max(t.sub(0.002), 0).mul(-TUNE.hairDensity))); deep.assign(exp(t.mul(-TUNE.hairDensity * 0.4))); });
    } else deep.assign(max(l.shadow, dot(s.N, L).mul(0.5).add(0.5).mul(0.5)));
    const light = C(l.unshadowed.mul(l.specular));
    acc.specular.addAssign(min(vec3(R).add(trt).mul(light).mul(vis).mul(s._occ), vec3(k._G.u.specMax)));
    acc.specular.addAssign(min(tt.mul(light).mul(deep).mul(TUNE.hairTransmit), vec3(k._G.u.specMax)));
    // multiple scattering
    const fakeN = nrm(V.sub(T.mul(tv))), wrapN = nrm(mix(fakeN, s.N, 0.75));
    const nl = C(dot(wrapN, L).add(0.6).div(2.56).saturate()), scat = mix(nl, tl.negate().add(1).saturate(), 0.33).mul(INV_PI);
    const luma = kitLuma(s._base), tint = C(s._base.div(max(luma, 1e-3)).pow(vec3(deep.oneMinus().mul(0.5))));
    acc.diffuse.addAssign(s._ms.mul(tint).mul(scat).mul(l.unshadowed).mul(l.diffuse).mul(mix(deep, vis, 0.5)).mul(s._occ).mul(TUNE.hairScatter));
  },
  indirect(s, i, acc, k) {
    const f = k._field(s), T = s._T;
    const L = C(nrm(s.V.sub(T.mul(s._tv)))), E = C(mix(i.E, f.E(nrm(mix(L, s.N, 0.5))), 0.5));
    const occ = C(i.ao.mul(s._occ));
    acc.diffuse.addAssign(s._ms.mul(E).mul(INV_PI * 1.5 * TUNE.hairScatter).mul(occ));
    // broad reflection of the surroundings along the fibre
    const R = C(nrm(s.V.sub(T.mul(s._tv.mul(2)))));
    acc.specular.addAssign(k.kitReflection(s.P, R, 0.5).mul(0.03).mul(s.specular).mul(occ).mul(i.specOcc));
    s._specW = vec3(0);
  },
};

export const MODELS = { skin, eye, hair };

// ---------- generated detail ----------
let pores = null;
// Tileable skin micro relief: rg normal, b cavity, a roughness variation.
export function poreTexture() {
  if (pores) return pores;
  const N = 256, r = rng(11), h = new Float32Array(N * N), cells = 16, pts = [];
  for (let j = 0; j < cells; j++) for (let i = 0; i < cells; i++) pts.push([(i + r()) / cells * N, (j + r()) / cells * N, r() < 0.25 ? 0 : 0.3 + r() * r() * 1.4]);
  const cs = N / cells;
  for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) {
    let d1 = 1e9, d2 = 1e9, w = 1; const ci = Math.floor(x / cs), cj = Math.floor(y / cs);
    for (let j = -1; j <= 1; j++) for (let i = -1; i <= 1; i++) {
      const p = pts[((cj + j + cells) % cells) * cells + ((ci + i + cells) % cells)];
      let dx = Math.abs(x - p[0]), dy = Math.abs(y - p[1]); dx = Math.min(dx, N - dx); dy = Math.min(dy, N - dy);
      const d = Math.hypot(dx * 0.8 + dy * 0.3, dy * 1.3) / cs; if (d < d1) { d2 = d1; d1 = d; w = p[2]; } else if (d < d2) d2 = d;
    }
    const pore = w ? Math.exp(-(d1 * d1) / (0.012 + 0.03 * w)) * w : 0, crease = Math.exp(-((d2 - d1) ** 2) / 0.02);
    h[x + y * N] = 0.6 - pore * 0.7 - crease * 0.22;
  }
  const d = new Uint8Array(N * N * 4), at = (x, y) => h[((x + N) % N) + ((y + N) % N) * N];
  for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) {
    const gx = (at(x + 1, y) - at(x - 1, y)) * 1.6, gy = (at(x, y + 1) - at(x, y - 1)) * 1.6, o = (x + y * N) * 4;
    d[o] = 128 - gx * 127; d[o + 1] = 128 - gy * 127; d[o + 2] = Math.max(0, Math.min(255, (at(x, y) + 0.4) * 255)); d[o + 3] = Math.max(0, Math.min(255, 128 + (at(x, y) - 0.45) * 200));
  }
  pores = new THREE.DataTexture(d, N, N); pores.wrapS = pores.wrapT = THREE.RepeatWrapping; pores.generateMipmaps = true;
  pores.minFilter = THREE.LinearMipmapLinearFilter; pores.magFilter = THREE.LinearFilter; pores.anisotropy = 4; pores.needsUpdate = true; pores.name = 'kit pores';
  return pores;
}

// Tangent frame from screen derivatives: T along +u, B along +v, scaled to metres per uv unit.
export function kitUvFrame(P, N, st) {
  const dp1 = C(P.dFdx()), dp2 = C(P.dFdy()), du1 = C(st.dFdx()), du2 = C(st.dFdy());
  const det = C(du1.x.mul(du2.y).sub(du2.x.mul(du1.y))), inv = C(select(det.lessThan(0), float(-1), float(1)).div(max(abs(det), 1e-12)));
  const T = C(dp1.mul(du2.y).sub(dp2.mul(du1.y)).mul(inv)), B = C(dp2.mul(du1.x).sub(dp1.mul(du2.x)).mul(inv));
  const flat = v => C(v.sub(N.mul(dot(N, v))));
  return { T: flat(T), B: flat(B), rawT: T, rawB: B, scale: C(max(T.length(), B.length())), du1, du2, footprint: C(max(dp1.length(), dp2.length())) };
}

// Adds pore relief at real-world scale. Returns { N, cavity, rough }.
export function kitSkinDetail(s, strength = 1, sizeM = TUNE.poreTileM, map = null) {
  const fr = kitUvFrame(s.P, s.Ng, s.uv), rep = C(exp(log(max(fr.scale.div(sizeM), 1)).mul(1.4427).round().mul(0.6931)));
  const img = map || poreTexture(), t = C(texture(img, s.uv.mul(rep)));
  // a second, rotated and coarser layer breaks up the tiling
  const t2 = C(texture(img, vec2(s.uv.x.mul(0.8).sub(s.uv.y.mul(0.6)), s.uv.x.mul(0.6).add(s.uv.y.mul(0.8))).mul(rep.mul(0.37))));
  const fade = C(smoothstep(sizeM / 80, sizeM / 16, fr.footprint).oneMinus().mul(strength)), fade2 = C(smoothstep(sizeM / 30, sizeM / 6, fr.footprint).oneMinus().mul(strength));
  const xy = C(t.xy.mul(2).sub(1).mul(fade).add(t2.xy.mul(2).sub(1).mul(fade2).mul(0.45)));
  return { N: nrm(s.N.add(nrm(fr.T).mul(xy.x)).add(nrm(fr.B).mul(xy.y))), cavity: mix(float(1), t.z, fade), rough: t.w.sub(0.5).mul(fade).add(t2.w.sub(0.5).mul(fade2)) };
}

// Measures an eyeball mesh whose uv is a front projection centred on (0.5, 0.5). Returns the gaze axis
// and +u axis in bind space, the handedness of +v and uv units per radian, or null for other layouts.
// A per-vertex reference direction goes into `tangent`, so skinning carries the frame.
const eyeFits = new WeakMap();
export function fitEye(g) {
  if (eyeFits.has(g)) return eyeFits.get(g);
  let fit = null;
  const N = g.attributes.normal, UV = g.attributes.uv;
  if (N && UV && N.count > 8 && !g.attributes.tangent) {
    const n = new THREE.Vector3(), axis = new THREE.Vector3(), U = new THREE.Vector3(), V = new THREE.Vector3(), acc = new THREE.Vector3();
    const off = i => [UV.getX(i) - 0.5, UV.getY(i) - 0.5];
    let best = 1e9;
    for (let i = 0; i < N.count; i++) { const r = Math.hypot(...off(i)); if (r < best) { best = r; axis.fromBufferAttribute(N, i).normalize(); } }
    for (let i = 0; i < N.count; i++) { n.fromBufferAttribute(N, i).normalize(); if (Math.hypot(...off(i)) < 0.1 && n.dot(axis) > 0.7) acc.add(n); }
    if (best < 0.05 && acc.lengthSq() > 0) {
      axis.copy(acc).normalize(); let sr = 0, sa = 0;
      for (let i = 0; i < N.count; i++) {
        const [du, dv] = off(i), r = Math.hypot(du, dv); n.fromBufferAttribute(N, i).normalize();
        const c = Math.min(1, n.dot(axis)); if (c < 0.75 || r < 0.02) continue;
        n.addScaledVector(axis, -c); U.addScaledVector(n, du); V.addScaledVector(n, dv); sr += r; sa += Math.acos(c);
      }
      if (sa > 0 && U.lengthSq() > 1e-12) {
        U.addScaledVector(axis, -U.dot(axis)).normalize();
        const W = new THREE.Vector3().crossVectors(axis, U), sign = W.dot(V) < 0 ? -1 : 1;
        fit = { axis: axis.toArray(), u: U.toArray(), sign, perRad: sr / sa };
        // reference: the +u axis, or the gaze axis where +u runs along the normal
        const t = new Float32Array(N.count * 4), ref = new THREE.Vector3();
        for (let i = 0; i < N.count; i++) {
          n.fromBufferAttribute(N, i).normalize(); ref.copy(Math.abs(n.dot(U)) < 0.8 ? U : axis);
          const k = Math.abs(n.dot(U)) < 0.8 ? 1 : -1; ref.addScaledVector(n, -ref.dot(n)).normalize(); t.set([ref.x, ref.y, ref.z, k], i * 4);
        }
        g.setAttribute('tangent', new THREE.BufferAttribute(t, 4));
      }
    }
  }
  eyeFits.set(g, fit); return fit;
}

// Vertex half of kitEye for a fitted mesh. Call from a `vertex` hook.
export function kitEyeVertex(v, fit) {
  const a0 = vec3(...fit.axis), u0 = vec3(...fit.u), n0 = C(normalGeometry.normalize()), tg = C(attribute('tangent', 'vec4'));
  const r0 = C(select(tg.w.greaterThan(0), u0, a0)), t0 = C(nrm(r0.sub(n0.mul(dot(r0, n0))))), b0 = C(n0.cross(t0));
  const n1 = C(nrm(v.normal)), t1 = C(nrm(tangentLocal.sub(n1.mul(dot(tangentLocal, n1))))), b1 = C(n1.cross(t1));
  const turn = d => modelWorldMatrix.mul(vec4(t1.mul(dot(d, t0)).add(b1.mul(dot(d, b0))).add(n1.mul(dot(d, n0))), 0)).xyz;
  v.out.eyeAxis = turn(a0); v.out.eyeU = turn(u0); v.out.eyeN = n0;
}

// Iris refraction for an eyeball whose texture is a front projection centred on (0.5, 0.5).
// Returns { uv, iris, axis, irisN, limbus } for sampling the eye texture and filling s.eye.
export function kitEye(s, { irisRadius = 0.25, depth = 0.45, pupil = null, pupilAt = 0.36, center = [0.5, 0.5], fit = null } = {}) {
  let T, B, axis;
  if (fit && s.vary.eyeAxis) { axis = C(nrm(s.vary.eyeAxis)); const u = s.vary.eyeU; T = C(nrm(u.sub(axis.mul(dot(u, axis))))); B = C(axis.cross(T).mul(fit.sign)); }
  else {
    const fr = kitUvFrame(s.P, s.Ng, s.uv); T = C(nrm(fr.rawT)); B = C(nrm(fr.rawB.sub(T.mul(dot(T, fr.rawB)))));
    const a = C(nrm(T.cross(B))); axis = C(select(dot(a, s.Ng).lessThan(0), a.negate(), a));
  }
  const q = C(s.uv.sub(vec2(...center)).div(irisRadius)), r = C(q.length());
  const iris = C(smoothstep(0.92, 1.06, r).oneMinus());
  // refract through the cornea onto the iris plane
  const R = C(refract(s.V.negate(), s.Ng, 1 / 1.336)), h = C(max(float(1).sub(r.mul(r)), 0).mul(depth));
  const travel = h.div(max(dot(R, axis).negate(), 0.35));
  let o = C(q.add(vec2(dot(R, T), dot(R, B)).mul(travel)));
  if (pupil != null) {   // dilate: remap radii so the texture's pupil lands on `pupil`
    const l = C(max(o.length(), 1e-4)), p = C(f1(pupil).clamp(0.15, 0.75));
    const m = select(l.lessThan(p), l.div(p).mul(pupilAt), l.sub(p).div(p.oneMinus()).mul(1 - pupilAt).add(pupilAt));
    o = C(o.mul(select(l.lessThan(1), m.div(l), float(1))));
  }
  const qq = C(mix(q, o, iris));
  const irisN = C(nrm(axis.sub(T.mul(qq.x).add(B.mul(qq.y)).mul(0.9))));
  return { uv: qq.mul(irisRadius).add(vec2(...center)), iris, axis, irisN, limbus: smoothstep(0.7, 1.0, o.length()).mul(iris), T, B };
}
