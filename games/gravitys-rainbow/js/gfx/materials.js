// Surface materials for baked sets. `d` is a material description written by art/pipe/build.py.
// Materials with the same features share one shader program; their numbers and textures are per-material uniforms.
import * as THREE from './three.js';
import { Fn, If, Loop, Break, Discard, float, int, vec2, vec3, vec4, texture, uv, attribute, varying, max, min, mix, dot, cross, length, abs, pow, exp, exp2, sin, cos, fract, floor,
  select, smoothstep, step, dFdx, dFdy, normalize, reflect, depth,
  positionWorld, positionLocal, positionPrevious, positionGeometry, normalLocal, normalWorldGeometry, cameraPosition, cameraViewMatrix, cameraProjectionMatrix,
  modelWorldMatrix, faceDirection, screenUV, viewportSharedTexture, instanceIndex } from '../vendor/three.tsl.js';
import { INV_PI, hdrNode, lum, clamp, rolloffNode, num, rgb, rolloff, hash12, hash22, hash13, envBRDF, ggx, dither, solid } from './common.js';
import { shIrradiance } from './light.js';
import { gNormal, gSpec, gAux, gOut } from './gbuffer.js';
import { waterSurface } from './water.js';

export { hdrNode };

// ------------------------------------------------------------------ per-material parameters
//  0 colour, alpha            1 rough, metal, normal scale, relief depth     2 wear, dirt, wet, macro
//  3 imperf, moss, snow, rain 4 sss, sheen, clearcoat, wind                  5 emission, flicker
//  6 wear colour (-1 auto), wear metal                                       7 scroll xy, specular, seed
//  8 mean albedo, puddles     9 dirt tint, coat roughness | glass: frost, refraction, -, opacity
// 10 wind height, cutoff, detile, wear roughness                             11 fog weight, clue, ground height, variation
// 12 sss colour (-1 auto), reflection weight                                 13 saturation, anisotropy, -, -
// 14 sheen colour (-1 auto)                                                   15 moss colour (-1 auto)
const NP = 16;
const BLANK = { c: solid(255, 255, 255, 255, true), n: solid(128, 128, 255), o: solid(255, 255, 255), e: solid(255, 255, 255, 255, true) };
for (let i = 0; i < NP; i++) BLANK['v' + i] = new THREE.Vector4();
// Reads from the surface's own material, also while a shadow pass draws it with another.
class Param extends THREE.ReferenceNode {
  updateReference(s) { const m = s.material?._p ? s.material : s.object?.material; this.reference = m?._p || BLANK; return this.reference; }
}
const R = Array.from({ length: NP }, (_, i) => new Param('v' + i, 'vec4'));
const [TC, TN, TO, TE] = ['c', 'n', 'o', 'e'].map(k => new Param(k, 'texture'));

const ORGANIC = /grass|sand|dirt|ground|mud|soil|gravel|snow|moss|forest|leaves|terrain|earth|asphalt|rock|cliff|heath|meadow|field|mud|path|beach|lawn|rubble/i;
const BUILT = /brick|tile|plank|cobble|paving|pavement|block|panel|wall|floor|roof|shingle|parquet|herring|pattern|fabric|grid|check/i;

function seedOf(s = '') { let h = 7; for (let i = 0; i < s.length; i++) h = (h * 31 + s.charCodeAt(i)) % 9973; return h / 9973; }

export class SurfaceMaterial extends THREE.NodeMaterial {
  static get type() { return 'SurfaceMaterial'; }
  constructor(prog) {
    super(); this.isSurface = true; this._prog = prog; this._gbuf = prog.gbuf !== false; this._p = {}; this.fog = false;
    for (let i = 0; i < NP; i++) this._p['v' + i] = new THREE.Vector4();
    if (prog.position) this.positionNode = prog.position;
    if (prog.shadowMask) this.maskShadowNode = prog.shadowMask;
  }
  customProgramCacheKey() { return 'gr:' + this._prog.key; }
  setupDiffuseColor(builder) { this._prog.shade(builder); }
  setupNormal() { return gNormal; }
  setupLighting() { return gOut.rgb; }
  setupOutput(builder, o) { return gOut; }
}

// ------------------------------------------------------------------ shared pieces
// Tangent frame from screen derivatives: T, B point along +u, +v; g is uv units per metre.
export function frame(P, N, st) {
  const q0 = dFdx(P).toVar(), q1 = dFdy(P).toVar(), s0 = dFdx(st).toVar(), s1 = dFdy(st).toVar();
  const p1 = cross(q1, N), p0 = cross(N, q0), det = dot(q0, p1).toVar();
  const inv = float(1).div(select(abs(det).lessThan(1e-14), float(1e-14), det));
  const T = p1.mul(s0.x).add(p0.mul(s1.x)).mul(inv).toVar(), B = p1.mul(s0.y).add(p0.mul(s1.y)).mul(inv).toVar();
  const g = vec2(length(T), length(B)).toVar();
  return { T: T.div(max(g.x, 1e-8)).toVar(), B: B.div(max(g.y, 1e-8)).toVar(), g, s0, s1, q0, q1 };
}

export const toView = n => cameraViewMatrix.mul(vec4(n, 0)).xyz;

export function bakedLight(W, mode, P, N0, N, lite) {
  // -> { E: irradiance on N0, D: dominant direction (length = directionality), sun, ao, sky, sh? }
  const o = { E: vec3(0).toVar(), D: vec3(0).toVar(), sun: float(1).toVar(), ao: float(1).toVar(), sky: float(1).toVar(), sh: null, has: true };
  if (mode === 'lm' && W.lm) {
    const l = uv(1);
    o.E.assign(hdrNode(texture(W.lm.e, l).level(0).rgb));
    const a = texture(W.lm.aux, l).level(0).toVar(); o.sun.assign(a.r); o.ao.assign(a.g); o.sky.assign(a.b);
    if (!lite) o.D.assign(texture(W.lm.dir, l).level(0).rgb.mul(2).sub(1));
  } else if (mode === 'vl') {
    const L = attribute('_light', 'vec4'); o.E.assign(varying(hdrNode(L.rgb))); o.sun.assign(L.a);
    const D = attribute('_ldir', 'vec4');
    if (!lite) o.D.assign(D.xyz.mul(2).sub(1));
    if (W.vlAux) { o.ao.assign(D.w); }
    o.sky.assign(W.hasSun ? mix(float(0.15), float(1), L.a.max(0.3)) : float(0.3));
  } else if (mode === 'inst' || (mode === 'pr' && W.probes)) {
    let s;
    if (mode === 'inst') { const [a, b, c, e] = [0, 1, 2, 3].map(i => attribute('_sh' + i, 'vec4')); s = { c0: a.xyz, cx: b.xyz, cy: c.xyz, cz: e.xyz, sun: a.w }; }
    else { const n = W.probes.nodes(P.add(N0.mul(0.35))); s = { c0: n.c0.toVar(), cx: n.cx.toVar(), cy: n.cy.toVar(), cz: n.cz.toVar(), sun: n.sun.toVar() }; }
    o.sh = s; o.E.assign(shIrradiance(s, N0)); o.sun.assign(s.sun);
    if (!lite) o.D.assign(vec3(lum(s.cx), lum(s.cy), lum(s.cz)).div(max(lum(s.c0).mul(2), 1e-4)));
    o.sky.assign(W.hasSun ? max(s.sun, 0.35) : float(0.5));
  } else {
    o.has = false; o.E.assign(W.ambient);
  }
  if (o.has) o.E.mulAssign(W.bake);
  return o;
}

// Sun visibility: real-time cascades near the camera, baked visibility beyond and wherever the bake is sure it is dark.
export function sunVisibility(W, mode, P, N0, baked) {
  if (!W.hasSun) return float(0);
  if (!W.shadow) return baked;
  const gate = mode === 'lm' ? baked.smoothstep(0.01, 0.25) : mode === 'none' ? float(1) : baked.smoothstep(0.0, 0.12);
  const far = mode === 'lm' ? baked.smoothstep(0.25, 0.85) : baked;
  return Fn(() => {
    const v = float(0).toVar();
    If(gate.greaterThan(0.001), () => { v.assign(W.shadow.sample(P, N0, far).mul(gate)); });
    return v;
  })();
}

// Soft occlusion under the bodies standing nearby.
export function bodies(G, P, N) {
  const O = G.occ; if (!O) return float(1);
  return Fn(() => {
    const o = float(1).toVar();
    Loop({ start: int(0), end: O.count, type: 'int', condition: '<', name: 'oi' }, ({ oi }) => {
      const c = O.A.at(oi).toVar(), h = O.B.at(oi).x, r = c.w;
      const q = vec3(c.x, P.y.add(N.y.mul(r)).clamp(c.y.add(r), c.y.add(max(h.sub(r), r))), c.z), d = q.sub(P).toVar(), l2 = dot(d, d).toVar();
      If(l2.lessThan(r.mul(r).mul(36)), () => {
        const r2 = r.mul(r), k = dot(N, d.div(max(l2.sqrt(), 1e-3))).mul(0.8).add(0.2).saturate().mul(r2).div(l2.add(r2));
        const f = P.xz.sub(c.xz), foot = exp(dot(f, f).div(r2.mul(1.1)).negate()).mul(abs(P.y.sub(c.y)).mul(4).div(max(r.mul(3), 0.3)).oneMinus().saturate()).mul(N.y.saturate());
        o.mulAssign(k.mul(0.85).add(foot.mul(0.4)).saturate().mul(l2.div(r2.mul(36)).smoothstep(0.5, 1).oneMinus()).oneMinus());
      });
    });
    return o;
  })();
}

// 1 in the open air, 0 inside the rooms a set lists as indoors.
export function shelter(W, mode, P, L) {
  let k = float(1);
  for (const b of W.indoors || []) {
    const lo = vec3(b[0], b[1] - 0.5, b[2]), hi = vec3(b[3], b[4], b[5]);
    const d3 = min(P.sub(lo), hi.sub(P)), d = min(min(d3.x, d3.y), d3.z);
    k = k.mul(d.smoothstep(-0.1, 0.15).oneMinus());
  }
  if (mode === 'lm' && W.shelterSky) k = k.mul(L.sky.smoothstep(0.01, 0.08));
  return k;
}

// Expanding rings where raindrops land. -> slope offset
export const ripples = Fn(([p, t]) => {
  const acc = vec2(0).toVar();
  for (let i = 0; i < 2; i++) {
    const q = p.mul(i ? 4.3 : 3.1).add(i * 17.3), id = floor(q).toVar(), f = fract(q).sub(0.5);
    const ph = t.mul(1.1 + i * 0.3).add(hash12(id)).toVar(), cyc = floor(ph), a = fract(ph);
    const o = hash22(id.add(cyc.mul(7.1))).sub(0.5).mul(0.4), d = f.sub(o).toVar(), r = length(d).toVar(), x = r.sub(a.mul(0.32));
    const w = sin(x.mul(70)).mul(abs(x).mul(14).oneMinus().saturate()).mul(a.oneMinus());
    acc.addAssign(d.div(max(r, 1e-3)).mul(w));
  }
  return acc;
}, { p: 'vec2', t: 'float', return: 'vec2' });

export function flickerNode(G, amount, seed) {
  const t = G.time.add(seed.mul(100));
  const n = sin(t.mul(11.3)).mul(sin(t.mul(7.1).add(1.3))).mul(0.5).add(sin(t.mul(23.7).add(seed.mul(40))).mul(0.25)).add(sin(t.mul(2.3)).mul(0.25));
  const dip = smoothstep(0.55, 0.75, sin(t.mul(1.7)).mul(sin(t.mul(2.9).add(seed.mul(9)))));
  return max(float(1).sub(amount.mul(G.flicker).mul(n.mul(0.5).add(0.5).mul(0.45).add(dip.mul(0.4)))), 0);
}

function windNode(G, inst) {
  // positionLocal is already in object space (after instancing)
  return Fn(() => {
    const amt = R[4].w, hgt = R[10].x;
    const w = modelWorldMatrix.mul(vec4(positionLocal, 1)).xyz;
    const k = (inst ? positionGeometry.y.div(max(hgt, 0.05)) : select(hgt.greaterThan(0), uv().y.oneMinus(), float(1))).clamp(0, 1.5);
    const t = G.time, ph = dot(w, vec3(0.37, 0.21, 0.29));
    const gust = sin(t.mul(0.7).add(w.x.mul(0.11)).add(w.z.mul(0.07))).mul(0.5).add(0.5);
    const s = amt.mul(G.wind.z).mul(k).mul(gust.mul(0.7).add(0.5));
    const sway = vec3(sin(t.mul(1.9).add(ph)), sin(t.mul(2.7).add(ph.mul(1.7))).mul(0.35), cos(t.mul(1.6).add(ph.mul(0.8))));
    const flutter = sin(t.mul(7.3).add(ph.mul(9))).mul(0.25);
    const push = vec3(G.wind.x, 0, G.wind.y).mul(gust.mul(0.8).add(0.3));
    const off = sway.mul(0.6).add(push).add(normalLocal.mul(flutter)).mul(s).mul(inst ? hgt.mul(0.12).min(0.25) : float(0.06));
    positionPrevious.addAssign(off);
    return positionLocal.add(off);
  })();
}

// ------------------------------------------------------------------ the program
function program(W, F, key) {
  const G = W.G, q = W.q, lite = q.level === 0, T = G.tex;
  const leaf = F.kind === 'foliage', cut = leaf || F.kind === 'cutout', glass = F.kind === 'glass', decal = F.kind === 'decal';
  const clear = decal || F.kind === 'blend', unlit = F.kind === 'unlit' || F.kind === 'add', add = F.kind === 'add';
  const prog = { key: W.uid + ':' + key, F, gbuf: W.gbuf };

  if (F.wind) prog.position = windNode(G, F.mode === 'inst');
  const stOf = () => (F.scroll ? uv().add(R[7].xy.mul(G.time).fract()) : uv());
  if (cut && F.c) prog.shadowMask = TC.sample(stOf()).a.mul(R[0].w).greaterThan(R[10].y);

  // textured emission (atlases of many lamps) is rolled off per pixel
  const glow = c => (F.soft ? rolloffNode(c, R[13].z, 1.5) : c);

  prog.shade = builder => {
      const P = positionWorld.toVar(), toEye = cameraPosition.sub(P), dist = max(length(toEye), 1e-4).toVar(), V = toEye.div(dist).toVar();
      const N0 = (F.two && !leaf ? normalWorldGeometry.mul(faceDirection) : normalWorldGeometry).toVar();
      const st0 = stOf().toVar();
      const c0 = R[0].toVar();

      // ---------------- unlit and additive
      if (unlit) {
        const tx = F.c ? TC.sample(st0).toVar() : vec4(1);
        let c = F.emit ? glow((F.e ? TE.sample(st0).rgb : tx.rgb).mul(R[5].xyz)).mul(W.emit) : c0.rgb.mul(tx.rgb);
        if (F.flicker) c = c.mul(flickerNode(G, R[5].w, R[7].w.add(hash13(floor(P.mul(0.5))))));
        const a = c0.w.mul(tx.a);
        let col = vec3(c).toVar();
        if (G.fog.on) { const f = G.fog.at(P).toVar(), k = f.a.mul(R[11].x); col.assign(add ? col.mul(k.oneMinus()) : mix(col, f.rgb, k)); }
        gOut.assign(vec4(col, add || F.alpha ? a : 1));
        if (W.gbuf) { gNormal.assign(toView(N0)); gSpec.assign(vec4(0, 0, 0, 1)); gAux.assign(vec4(0, 0, R[11].y, 0)); }
        return;
      }

      const m1 = R[1].toVar();
      const needFrame = !lite && (F.n || F.pom || F.aniso);
      const fr = needFrame ? frame(P, N0, st0) : null;
      const st = st0.toVar();
      let gx = fr ? fr.s0 : null, gy = fr ? fr.s1 : null;

      // ---------------- parallax occlusion mapping
      let pz = null, relief = null, shift = null;
      if (F.pom) {
        const far = q.level >= 3 ? 26 : q.level === 2 ? 16 : 10;
        const vz = dot(V, N0).toVar();
        relief = m1.w.mul(dist.smoothstep(far * 0.55, far).oneMinus()).mul(step(1e-5, fr.g.x)).toVar();
        // uv travelled per unit of depth
        const slope = vec2(dot(V, fr.T), dot(V, fr.B)).div(max(vz, 0.2));
        shift = slope.mul(fr.g).mul(relief).negate().toVar();
        pz = float(0).toVar();
        const H = p => TO.sample(p).grad(gx, gy).r.oneMinus();
        If(relief.greaterThan(1e-4), () => {
          // as many steps as the on-screen travel of the ray asks for
          const travel = length(shift).div(max(length(gx).add(length(gy)).mul(0.5), 1e-6));
          const steps = travel.mul(0.75).clamp(Math.min(8, q.pom), q.pom).floor().toVar();
          const dz = float(1).div(steps).toVar();
          const z = float(0).toVar(), h = H(st0).toVar(), zp = float(0).toVar(), hp = h.toVar();
          const first = (q.taa ? dither(G).mul(0.8).add(0.2) : float(1)).mul(dz);
          If(h.greaterThan(0.002), () => {
            z.assign(first); h.assign(H(st0.add(shift.mul(z))));
            Loop({ start: int(0), end: int(steps), type: 'int', condition: '<', name: 'pi' }, () => {
              If(z.greaterThanEqual(h).or(z.greaterThanEqual(1)), () => { Break(); });
              zp.assign(z); hp.assign(h); z.addAssign(dz); h.assign(H(st0.add(shift.mul(z))));
            });
            if (q.level >= 2) for (let i = 0; i < (q.level >= 3 ? 4 : 2); i++) { // refine the crossing
              const zm = z.add(zp).mul(0.5).toVar(), hm = H(st0.add(shift.mul(zm))).toVar();
              If(zm.greaterThanEqual(hm), () => { z.assign(zm); h.assign(hm); }).Else(() => { zp.assign(zm); hp.assign(hm); });
            }
            const a = h.sub(z), b = hp.sub(zp), w = a.div(min(a.sub(b), -1e-5)).saturate();
            pz.assign(mix(z, zp, w).saturate());
          });
          st.assign(st0.add(shift.mul(pz)));
        });
        if (F.rect) {
          const Rc = attribute('_rect', 'vec4'), E = attribute('_edge', 'float').add(0.5).floor().toVar();
          const bit = k => E.div(k).floor().mod(2).greaterThan(0.5);
          const out = bit(1).and(st.x.lessThan(Rc.x)).or(bit(2).and(st.y.lessThan(Rc.y))).or(bit(4).and(st.x.greaterThan(Rc.z))).or(bit(8).and(st.y.greaterThan(Rc.w)));
          Discard(out);
        }
      }
      // world position of the relief point
      const Ph = F.pom ? P.sub(V.mul(pz.mul(relief).div(max(dot(V, N0), 0.2)))).toVar() : P;
      if (F.pom && q.level >= 3 && !clear) {
        const clip = cameraProjectionMatrix.mul(cameraViewMatrix.mul(vec4(Ph, 1))).toVar(), zc = clip.z.div(clip.w);
        depth.assign(G.backend === 'webgpu' ? zc : zc.mul(0.5).add(0.5));
      }

      // ---------------- textures, with stochastic offsets against visible tiling
      let S;
      if (F.detile && !lite) {
        const k = texture(T.noise, st0.mul(0.11)).level(2).r.mul(8).toVar(), i = floor(k), f = fract(k);
        const oa = hash22(vec2(i, 3.1)).toVar(), ob = hash22(vec2(i.add(1), 3.1)).toVar();
        const dx = dFdx(st0).toVar(), dy = dFdy(st0).toVar();
        const ca = TC.sample(st.add(oa)).grad(dx, dy).toVar(), cb = TC.sample(st.add(ob)).grad(dx, dy).toVar();
        const w = smoothstep(0.25, 0.75, f.sub(lum(ca.rgb).sub(lum(cb.rgb)).mul(0.6))).mul(R[10].z).toVar();
        S = t => (t === TC ? mix(ca, cb, w) : mix(t.sample(st.add(oa)).grad(dx, dy), t.sample(st.add(ob)).grad(dx, dy), w));
      } else S = fr && (F.pom) ? t => t.sample(st).grad(gx, gy) : t => t.sample(st);

      const alb = c0.rgb.toVar(), alpha = c0.w.toVar();
      if (F.c) {
        const tx = S(TC).toVar(); alb.mulAssign(tx.rgb);
        if (cut || clear || glass) alpha.mulAssign(tx.a);
      }
      if (F.sat) alb.assign(max(mix(vec3(lum(alb)), alb, R[13].x), vec3(0)));
      if (cut) {
        if (F.c && q.level >= 1) {
          // keep thin leaves from dissolving in the distance
          const lod = max(log2len(dFdx(st0), dFdy(st0)), 0);
          alpha.mulAssign(lod.mul(0.18).add(1));
        }
        const th = q.taa && q.level >= 2 ? R[10].y.add(dither(G, 3, 11).sub(0.5).mul(0.25)) : R[10].y;
        Discard(alpha.lessThan(th));
      }
      if (decal) Discard(alpha.lessThan(0.004));

      const rough = m1.x.toVar(), metal = m1.y.toVar(), cav = float(1).toVar(), hgt = float(0.5).toVar();
      if (F.o) {
        const o = S(TO).toVar(); rough.mulAssign(o.g); metal.mulAssign(o.b);
        if (F.h) { hgt.assign(o.r); cav.assign(mix(float(0.5), float(1), o.r.smoothstep(0, 0.75))); }
        else { cav.assign(o.r); hgt.assign(o.r.mul(0.6).add(lum(alb).mul(0.8)).saturate()); }
      } else if (F.c) hgt.assign(lum(alb).div(max(lum(R[8].xyz), 0.02)).mul(0.5).saturate());

      const N = N0.toVar();
      if (F.n && !lite) {
        const t = S(TN).xy.mul(2).sub(1).mul(m1.z).toVar();
        const tz = max(float(1).sub(dot(t, t)), 0.05).sqrt();
        // glTF normal maps point +y up the image, against +v
        N.assign(normalize(fr.T.mul(t.x).sub(fr.B.mul(t.y)).add(N0.mul(tz))));
      }

      const L = bakedLight(W, F.mode, P, N0, N, lite);
      const mask = F.mask ? attribute('_mask', 'vec4').toVar() : null;
      if (mask) cav.mulAssign(mask.a);

      // ---------------- cheapest path
      if (lite) {
        if (mask) { alb.mulAssign(mix(float(1), float(0.6), mask.g)); alb.mulAssign(mix(float(1), float(0.65), mask.b)); }
        if (F.wet) alb.mulAssign(R[2].z.mul(0.35).mul(F.shelter ? shelter(W, F.mode, P.add(N0.mul(0.15)), L) : float(1)).oneMinus());
        if (F.cover) alb.assign(mix(alb, vec3(0.8, 0.82, 0.86), R[3].z.mul(N0.y.smoothstep(0.4, 0.8)).mul(F.shelter ? shelter(W, F.mode, P.add(N0.mul(0.15)), L) : float(1))));
        let E = L.E;
        if (W.hasSun) E = E.add(G.sunCol.mul((leaf ? dot(N0, G.sunDir).mul(0.5).add(0.5) : dot(N0, G.sunDir).max(0)).mul(L.sun)));
        const col = alb.mul(mix(float(1), float(0.6), metal)).mul(E).mul(cav).mul(INV_PI).toVar();
        G.lights.each(P, ({ L: l, col: lc }) => { col.addAssign(alb.mul(lc).mul(dot(N0, l).max(0)).mul(INV_PI)); }, true);
        if (F.emit) col.addAssign(glow((F.e ? TE.sample(st).rgb : vec3(1)).mul(R[5].xyz)).mul(W.emit));
        let a = clear ? alpha : float(1);
        if (glass) { a = R[9].w; col.assign(L.E.mul(INV_PI).mul(0.5).add(alb.mul(0.05))); }
        if (G.fog.on) col.assign(G.fog.apply(col, P));
        gOut.assign(vec4(col, a));
        return;
      }

      // ---------------- weathering
      const flatK = float(0).toVar(), wetK = F.wet || mask ? float(0).toVar() : null, filmK = wetK ? float(0).toVar() : null;
      let coat = F.coat ? R[4].z.toVar() : null, sssK = F.sss ? R[4].x.toVar() : null;
      const LP = W.local ? W.local(P).toVar() : P; // stays put on a scrolling set
      if (F.aged || F.wet || F.cover || mask) {
        const an = abs(N0);
        const wp = (F.ground ? LP.xz.add(LP.y.mul(0.35)) : select(an.y.greaterThan(0.65), LP.xz, select(an.x.greaterThan(an.z), LP.zy, LP.xy))).toVar();
        const wall = (F.ground ? float(0) : an.y.smoothstep(0.5, 0.75).oneMinus()).toVar();
        const m2 = R[2].toVar(), m3 = R[3].toVar(), seed = R[7].w;
        // weather meant for the whole set stays out of its rooms
        const open = F.shelter ? shelter(W, F.mode, LP.add(N0.mul(0.15)), L).toVar() : float(1);
        const big = texture(T.noise, wp.mul(0.043).add(seed)).toVar();
        const mid = texture(T.grime, wp.mul(0.31).add(seed.mul(3.7))).toVar();

        if (F.aged) {
          // large-scale variation of tone and a slight drift of hue
          const mac = m2.w; let v = big.r.sub(0.5).mul(0.7).add(big.g.sub(0.5).mul(0.45));
          if (F.ground && F.c && q.level >= 2) {
            // far off, the same ground at a much larger scale keeps some structure
            const farK = dist.smoothstep(12, 60).mul(0.55), big2 = lum(TC.sample(vec2(st0.y, st0.x.negate()).mul(0.137)).rgb), avg2 = max(lum(R[8].xyz).div(max(lum(c0.rgb), 0.01)), 0.01);
            alb.mulAssign(mix(float(1), big2.div(avg2).clamp(0.6, 1.5), farK));
          }
          if (F.ground) v = v.add(texture(T.noise, vec2(wp.x.mul(0.8).sub(wp.y.mul(0.6)), wp.x.mul(0.6).add(wp.y.mul(0.8))).mul(0.0071)).r.sub(0.5).mul(0.6));
          alb.mulAssign(v.mul(mac).mul(0.55).add(1));
          alb.mulAssign(mix(vec3(1), mix(vec3(1.06, 1.0, 0.93), vec3(0.94, 1.0, 1.05), big.g), mac.min(1)));
          rough.addAssign(big.g.sub(0.5).mul(mac).mul(0.12));
          if (F.c && F.even) { // take out the blotches that give a repeat away; fades before that mip would alias
            const lv = R[13].w, foot = max(dot(dFdx(st0), dFdx(st0)), dot(dFdy(st0), dFdy(st0))).max(1e-12).log2().mul(0.5).add(lv.add(4));
            const low = lum(TC.sample(st).level(max(lv, foot)).rgb), avg = max(lum(R[8].xyz), 0.01);
            const k = mac.min(1).mul(0.6).mul(foot.sub(lv).smoothstep(-1.5, 0.5).oneMinus());
            alb.mulAssign(mix(float(1), avg.div(max(low.mul(lum(c0.rgb)), 0.01)).clamp(0.7, 1.4), k));
          }
          // smudges, fingerprints and fine scratches in the gloss
          const imp = m3.x, gloss = rough.smoothstep(0.25, 0.9).oneMinus();
          const sc = q.level >= 2 ? texture(T.detail, wp.mul(0.9).add(seed)).b : float(0);
          rough.addAssign(mid.r.sub(0.45).mul(0.3).add(sc.mul(0.25)).mul(imp).mul(gloss.mul(0.7).add(0.3)));

          // worn edges: painted masks, bevels and the high points of the relief
          const fn = normalize(cross(dFdx(P), dFdy(P)));
          const bev = abs(dot(fn, N0)).oneMinus().mul(12).saturate();
          let edge = max(bev, F.h ? hgt.smoothstep(0.7, 1).mul(0.6) : float(0)).mul(m2.x);
          edge = edge.add(m2.x.mul(mid.g.smoothstep(0.72, 0.95)).mul(0.5));
          if (mask) edge = edge.add(mask.r);
          const wk = smoothstep(0.35, 0.6, edge.mul(mid.g.mul(1.3).add(0.35)).add(big.g.sub(0.5).mul(0.2)).mul(step(0.001, edge))).toVar();
          const wc = R[6];
          const bare = select(wc.x.lessThan(0), mix(alb.mul(1.35).add(0.025), min(alb.mul(1.5).add(0.08), vec3(1)), metal), wc.xyz);
          alb.assign(mix(alb, bare, wk)); metal.assign(mix(metal, max(metal, wc.w), wk));
          rough.assign(mix(rough, R[10].w, wk.mul(0.7)));

          // grime: low on walls, in hollows and corners, in streaks below ledges
          const above = LP.y.sub(R[11].z);
          const low = above.add(big.r.sub(0.5).mul(0.6)).smoothstep(0.0, 1.1).oneMinus().mul(wall);
          const streak = texture(T.grime, vec2(wp.x.mul(0.45).add(seed), wp.y.mul(0.16))).b.smoothstep(0.6, 0.95).mul(wall);
          const occ = L.ao.oneMinus().mul(1.3).add(cav.oneMinus().mul(1.2));
          let g = low.mul(0.75).add(streak.mul(0.4)).add(occ.mul(0.7)).add(big.g.smoothstep(0.55, 1).mul(0.35)).add(mid.r.sub(0.5).mul(0.3)).mul(m2.y);
          if (mask) g = g.add(mask.g.mul(mid.r.mul(0.8).add(0.6)));
          const gk = g.saturate().toVar();
          alb.assign(mix(alb, alb.mul(R[9].xyz), gk.mul(0.8)));
          rough.assign(mix(rough, max(rough, 0.88), gk.mul(0.6))); metal.mulAssign(gk.mul(0.6).oneMinus());
          if (coat) coat.mulAssign(gk.mul(0.7).oneMinus());
        } else if (mask) {
          alb.assign(mix(alb, alb.mul(1.35).add(0.03), mask.r.mul(0.7))); alb.mulAssign(mix(float(1), float(0.55), mask.g));
        }

        if (F.cover) {
          const det = texture(T.detail, wp.mul(0.7)).r.toVar();
          // moss settles on top faces, in crevices and in damp corners
          const up = N.y.mul(0.5).add(N0.y.mul(0.5));
          const mk = m3.y.mul(1.3).sub(0.75).add(up.mul(0.35)).add(big.r.sub(0.5).mul(0.7)).add(cav.oneMinus().mul(0.8)).add(L.ao.oneMinus().mul(0.5)).add(det.sub(0.5).mul(0.5));
          const moss = smoothstep(0.0, 0.18, mk).mul(step(0.001, m3.y)).toVar();
          const mc = select(R[15].x.lessThan(0), vec3(0.075, 0.1, 0.022), R[15].xyz);
          alb.assign(mix(alb, mc.mul(det.mul(0.7).add(big.g.mul(0.3)).add(0.45)), moss));
          rough.assign(mix(rough, float(0.92), moss)); metal.mulAssign(moss.oneMinus());
          // snow lies on whatever faces the sky
          const expo = F.mode === 'lm' ? L.sky.smoothstep(0.05, 0.4).mul(0.7).add(0.3) : float(1);
          const sk = m3.z.mul(1.2).sub(1.0).add(N0.y.mul(0.75)).add(N.y.sub(N0.y).mul(0.6)).add(big.g.sub(0.5).mul(0.35)).add(hgt.sub(0.5).mul(0.3)).add(det.sub(0.5).mul(0.12));
          const snow = smoothstep(0.1, 0.45, sk.add(mid.g.sub(0.5).mul(0.25))).mul(expo).mul(open).mul(step(0.001, m3.z)).mul(N0.y.smoothstep(-0.1, 0.3)).toVar();
          const drift = texture(T.noise, wp.mul(0.9)).g;
          alb.assign(mix(alb, mix(vec3(0.7, 0.74, 0.8), vec3(0.86, 0.88, 0.92), drift.mul(0.6).add(det.mul(0.4))), snow));
          rough.assign(mix(rough, float(0.62), snow)); metal.mulAssign(snow.oneMinus()); cav.assign(mix(cav, float(1), snow.mul(0.7)));
          flatK.assign(max(flatK, snow.mul(0.5)));
          if (sssK) sssK.assign(max(sssK, snow.mul(0.3)));
          if (coat) coat.mulAssign(max(snow, moss).oneMinus());
        }

        if (F.wet || mask) {
          const upf = N0.y.smoothstep(0.6, 0.9).toVar();
          let w = F.wet ? m2.z.mul(G.wet) : float(0);
          if (F.shelter) w = w.mul(open);
          if (mask) w = max(w, mask.b);
          w = w.saturate().toVar();
          // where the ground dips: broad hollows with wandering edges
          const p0 = texture(T.noise, LP.xz.mul(0.06).add(0.37)).toVar();
          const pn = p0.r.mul(0.72).add(texture(T.noise, LP.xz.mul(0.21).add(p0.g.mul(0.08))).r.mul(0.28)).sub(0.5).mul(1.25).add(0.5).toVar();
          // height within the relief, measured from its local mean
          let rel = hgt.sub(0.5);
          if (F.h) rel = hgt.sub(TO.sample(st).level(R[14].w).r).mul(1.6).clamp(-0.5, 0.5);
          rel = rel.toVar();
          const porous = rough.smoothstep(0.2, 0.8).mul(metal.oneMinus()).toVar();
          const damp = w.mul(1.6).saturate().toVar();
          // on walls water runs in streaks; on the ground everything is damp to some degree
          const film = damp.mul(mix(mid.b.mul(0.6).add(0.4), pn.mul(0.4).add(0.65).add(mid.r.sub(0.5).mul(0.2)), upf)).saturate().toVar();
          // water stands in the hollows and creeps out along the joints
          const cover = w.mul(R[8].w).mul(0.8).saturate();
          const has = upf.mul(step(0.001, R[8].w)).mul(step(0.001, w));
          const edge = cover.sub(pn.oneMinus()).toVar();
          const lvl = edge.sub(rel.mul(F.h ? 0.1 : 0.04)).toVar();
          const pud = smoothstep(0.0, 0.05, lvl).mul(has).toVar();
          const rimW = smoothstep(-0.2, 0.0, lvl).mul(has).toVar(); // soaked margin around a puddle
          // joints near the hollows hold a little water once it is properly wet
          const joint = F.h ? smoothstep(0.15, 0.4, rel.negate().add(edge.add(0.3).clamp(-0.3, 0.2))).mul(w.smoothstep(0.3, 0.8)).mul(has) : float(0);
          const water = max(pud, joint.mul(0.7)).toVar();
          const soak = max(film, max(water, rimW));
          // wet stone darkens and deepens in colour; stone that is dark already changes less
          const dark = mix(float(0.62), float(0.42), lum(alb).smoothstep(0.03, 0.3));
          const soaked = mix(vec3(0.85), alb.mul(0.5).add(dark.sub(0.05)).min(0.95), porous);
          alb.mulAssign(mix(vec3(1), soaked, soak.mul(metal.oneMinus())));
          // the film: high points drain and stay rougher than the hollows, and some patches dry first
          const patch = pn.mul(0.5).add(mid.r.mul(0.5)).add(rel.mul(0.8)).saturate();
          const wetR = mix(float(0.45), mix(float(0.24), float(0.46), patch), upf);
          rough.assign(mix(rough, min(rough, wetR), film.mul(0.9)));
          rough.assign(mix(rough, min(rough, 0.16), rimW.mul(0.8)));
          rough.assign(mix(rough, float(0.04), water));
          metal.mulAssign(water.mul(0.8).oneMinus());
          flatK.assign(max(flatK, max(water.mul(0.94), max(rimW.mul(0.35), film.mul(0.1).mul(upf)))));
          wetK.assign(max(water, rimW.mul(0.5))); filmK.assign(film.mul(water.oneMinus()));
          if (F.rain) {
            let rk = m3.w.mul(G.rain).mul(dist.smoothstep(10, 28).oneMinus());
            if (F.shelter) rk = rk.mul(open);
            const rp = ripples(LP.xz, G.time).mul(rk).mul(max(pud, rimW.mul(0.3)));
            N.assign(normalize(mix(N, N0, flatK))); flatK.assign(0);
            N.assign(normalize(N.add(vec3(rp.x, 0, rp.y).mul(0.3))));
          }
        }
        N.assign(normalize(mix(N, N0, flatK)));
      }
      if (F.vary) {
        const h1 = F.mode === 'inst' ? hash12(vec2(float(instanceIndex), 1.7)) : texture(T.noise, LP.xz.mul(0.05).add(LP.y.mul(0.03))).level(3).r;
        const k = R[11].w;
        alb.mulAssign(mix(vec3(1), mix(vec3(0.78, 0.86, 0.8), vec3(1.22, 1.12, 0.85), h1), k));
      }

      // ---------------- glass
      if (glass) {
        const g4 = R[3], smudge = texture(T.grime, st0.mul(0.6).add(LP.xy.mul(0.2))).toVar();
        const frost = R[9].x;
        rough.assign(m1.x.add(smudge.r.sub(0.4).max(0).mul(g4.x).mul(0.35)).add(frost.mul(0.45)).clamp(0.03, 1));
        if (F.rain) {
          const an = abs(N0), wp = select(an.x.greaterThan(an.z), LP.zy, LP.xy);
          const col = floor(wp.x.mul(30)), sp = hash12(vec2(col, 1.3));
          const y = fract(wp.y.mul(1.5).add(G.time.mul(sp.mul(0.25).add(0.05))).add(sp.mul(7)));
          const x = fract(wp.x.mul(30)).sub(0.5).add(sin(wp.y.mul(9).add(sp.mul(20))).mul(0.12));
          const drop = smoothstep(0.0, 0.25, length(vec2(x, y.sub(0.5).mul(select(y.greaterThan(0.5), float(1.2), float(5)))))).oneMinus().mul(step(0.55, sp)).mul(g4.w);
          const beads = texture(T.detail, wp.mul(1.3)).r.smoothstep(0.8, 0.95).mul(g4.w);
          N.assign(normalize(N.add(vec3(x.mul(drop).mul(2), drop.mul(0.3).add(beads.mul(0.15)), x.mul(drop).mul(2)))));
        }
      }

      // specular antialiasing from the spread of normals in the pixel
      {
        // (Tokuyoshi and Kaplanyan: the variance widens the squared GGX alpha)
        const dx = dFdx(N), dy = dFdy(N), v = min(dot(dx, dx).add(dot(dy, dy)).mul(0.3), 0.12);
        rough.assign(rough.clamp(0.03, 1).pow2().pow2().add(v).saturate().sqrt().sqrt());
      }
      // keep shading normals from facing away from the eye
      if (!leaf) { const nv0 = dot(N, V); N.assign(normalize(N.add(V.mul(max(float(0.02).sub(nv0), 0))))); }

      const nv = max(dot(N, V), 1e-3).toVar();
      // few real surfaces reflect more than about 80 % of the light
      const f0 = mix(vec3(R[7].z.mul(0.04)), alb, metal).toVar(), dif = alb.mul(metal.oneMinus()).mul(lum(alb).smoothstep(0.5, 1).mul(0.15).oneMinus()).toVar();

      // ---------------- baked diffuse, shaped by the normal map
      const dl = min(length(L.D), 1).toVar(), Ld = L.D.div(max(length(L.D), 1e-4)).toVar();
      const Ed = vec3(L.E).toVar();
      if (L.sh) Ed.assign(shIrradiance(L.sh, N).mul(W.bake));
      else if (L.has && F.n) {
        const a = max(dot(N, L.D).mul(0.5).add(0.5), 0.05), b = max(dot(N0, L.D).mul(0.5).add(0.5), 0.3);
        Ed.mulAssign(a.div(b).pow(1.6).clamp(0.35, 2.0));
      }
      // Right under a lamp pale surfaces would clip to flat white: ease the outgoing diffuse light into a shoulder.
      if (L.has && !glass && !leaf) {
        const o = max(lum(Ed).mul(lum(dif)).mul(INV_PI), 1e-4), over = max(o.sub(W.hot), 0);
        Ed.mulAssign(min(o, W.hot).add(over.div(over.div(W.hot.mul(1.2)).add(1))).div(o));
      }
      const body = (leaf || glass || F.mode === 'none' ? float(1) : bodies(G, P, N0)).toVar();
      const ao = cav.mul(body).toVar();
      // multi-bounce occlusion keeps bright surfaces from going grey
      const aoC = max(vec3(ao), dif.mul(2.0404).sub(0.3324).mul(ao).add(dif.mul(-4.7951).add(0.6417)).mul(ao).add(dif.mul(2.7552).add(0.6903)).mul(ao));

      // leaves let light through, so look up their shadow a little toward the sun and never go fully black
      const vis = (leaf && W.shadow ? mix(sunVisibility(W, F.mode, P.add(G.sunDir.mul(0.35)), G.sunDir, L.sun), L.sun, 0.3) : sunVisibility(W, F.mode, P, N0, L.sun)).toVar();
      const sunC = G.sunCol.mul(vis).toVar();

      // self-shadowing of the relief
      if (F.pom && q.pomShadow) {
        const ps = float(1).toVar(), lz = dot(G.sunDir, N0).toVar();
        If(vis.greaterThan(0.01).and(lz.greaterThan(0.02)).and(pz.greaterThan(0.03)), () => {
          const ls = vec2(dot(G.sunDir, fr.T), dot(G.sunDir, fr.B)).div(max(lz, 0.15)).mul(fr.g).mul(relief).toVar();
          const n = q.pomShadow;
          for (let i = 1; i <= n; i++) {
            const f = i / n, t = pz.mul(f * f * 0.6 + f * 0.4), hz = TO.sample(st.add(ls.mul(t))).grad(gx, gy).r.oneMinus();
            ps.assign(min(ps, pz.sub(t).sub(hz).mul(14 * (1 - f * 0.75)).oneMinus().saturate()));
          }
        });
        sunC.mulAssign(ps);
      }
      if (F.pom && q.pomShadow && L.has) {
        // a cheaper version toward the dominant baked light
        const lz = dot(Ld, N0), ls = vec2(dot(Ld, fr.T), dot(Ld, fr.B)).div(max(lz, 0.25)).mul(fr.g).mul(relief);
        const t = pz.mul(0.6), hz = TO.sample(st.add(ls.mul(t))).grad(gx, gy).r.oneMinus();
        Ed.mulAssign(mix(float(1), pz.sub(t).sub(hz).mul(5).oneMinus().clamp(0.55, 1), dl.mul(step(0.05, lz))));
      }

      const nl = dot(N, G.sunDir).toVar();
      const Fenv = envBRDF(f0, rough, nv).toVar(), Fenv0 = () => Fenv.oneMinus();
      // a thin film over rough stone is broken up by grit, so its grazing sheen stays well below a mirror's
      if (filmK) Fenv.mulAssign(mix(float(1), float(0.55), filmK.mul(nv.oneMinus().pow2()).mul(metal.oneMinus())));
      // geometric terminator so that bumped normals do not catch light through the surface
      const term = leaf ? float(1) : dot(N0, G.sunDir).smoothstep(-0.02, 0.12);
      const diff = (leaf ? dif.mul(mix(Ed, L.sh ? shIrradiance(L.sh, N0.negate()).mul(W.bake) : L.E, 0.3)).mul(INV_PI).mul(mix(float(1), ao, 0.6)) : dif.mul(Ed).mul(aoC).mul(Fenv0()).mul(INV_PI)).toVar();
      const direct = vec3(0).toVar(), spec = vec3(0).toVar();

      // ---------------- reflections
      const Rv = reflect(V.negate(), N).toVar();
      const Rd = normalize(mix(Rv, N, rough.mul(rough).mul(rough).mul(0.8))).toVar();
      const here = lum(L.E).add(W.hasSun ? lum(G.sunCol).mul(L.sun).mul(dot(N0, G.sunDir).max(0)) : float(0)).toVar();
      const env = Ed.mul(INV_PI).toVar();
      let probe = null;
      if (W.refl) {
        probe = W.refl.pickNode(LP).toVar();
        const s = W.refl.sample(probe, LP, Rd, N0, rough);
        // keep reflections in step with the light that really reaches this point
        const k = here.add(0.02).div(s.irr.add(0.02)).clamp(0.08, 1.6);
        let kk = mix(k, k.clamp(0.35, 1.3), rough.oneMinus().mul(W.reflTrust));
        // standing water mirrors the sky and facades, whatever light falls on the ground beneath it
        if (wetK) kk = mix(kk, k.clamp(0.7, 1.2), wetK);
        env.assign(s.rad.mul(kk).mul(W.reflGain).mul(R[12].w));
        // broad lobes mostly see what the bake measured
        const broad = rough.smoothstep(0.45, 1.0).mul(0.7);
        env.assign(mix(env, (L.sh ? shIrradiance(L.sh, Rd).mul(W.bake) : Ed).mul(INV_PI).add(W.hasSun ? sunC.mul(dot(N0, G.sunDir).max(0)).mul(INV_PI * 0.5) : vec3(0)), broad));
      }
      // horizon occlusion for rays bent into the surface
      const hor = min(dot(Rv, N0).add(1), 1).max(0).pow2();
      const so = nv.add(ao).pow(exp2(rough.mul(-16).sub(1))).sub(1).add(ao).saturate().mul(hor).toVar();
      if (F.h && !leaf) {
        // neighbouring relief hides low reflections from points down in the hollows
        const low = hgt.smoothstep(0.0, 0.6).oneMinus().mul(Rv.y.abs().oneMinus().mul(0.5).add(0.3)).mul(m1.w.mul(40).saturate());
        so.mulAssign(low.mul(wetK ? wetK.oneMinus() : float(1)).mul(0.8).oneMinus());
      }
      const envSpec = env.mul(Fenv).mul(so).mul(mix(float(1).sub(rough.smoothstep(0.35, 1).mul(0.4)), float(1), metal)).toVar();

      // highlight from the dominant direction of the baked light
      if (L.has && !leaf) {
        const k = dl.mul(1.3).saturate(), rr = max(rough, mix(float(0.75), float(0.32), k));
        const Ei = L.E.mul(k).div(max(dot(N0, Ld), 0.4));
        spec.addAssign(rolloffNode(min(ggx(N, V, Ld, rr, f0).mul(Ei), vec3(20)), mix(float(0.12), float(1.5), metal), 1).mul(W.specK).mul(rough.smoothstep(0.12, 0.45)).mul(ao));
      }

      // ---------------- sun
      const sheenC = F.sheen ? select(R[14].x.lessThan(0), mix(alb, vec3(1), 0.35), R[14].xyz).mul(R[4].y).toVar() : null;
      const sssC = sssK ? select(R[12].x.greaterThanEqual(0), R[12].xyz, alb.mul(alb).mul(1.5).add(alb.mul(0.25))).toVar() : null;
      // Real rough surfaces mask their own grazing highlights; without that a sunlit floor seen against the light turns white.
      const matte = rough.smoothstep(0.15, 0.4).mul(metal.smoothstep(0.1, 0.6).oneMinus()).toVar();
      const glossK = mix(float(1), float(0.5), matte).toVar(), specKnee = mix(float(4), float(0.07), matte).toVar();
      const shade = (l, lc, rr, acc) => {
        const d = dot(N, l);
        if (leaf) {
          acc.addAssign(dif.mul(lc).mul(d.mul(0.6).add(0.4).saturate()).mul(INV_PI * 0.85));
          const back = d.negate().saturate().mul(0.35).add(pow(dot(V, l).negate().saturate(), 4).mul(0.9));
          acc.addAssign(alb.mul(mix(vec3(1), vec3(1.05, 1.15, 0.6), 0.8)).mul(lc).mul(back).mul(sssK).mul(INV_PI));
        } else if (sssK) {
          const w = sssK.mul(0.5);
          acc.addAssign(dif.mul(lc).mul(d.max(0)).mul(INV_PI));
          acc.addAssign(sssC.mul(lc).mul(d.add(w).div(w.add(1)).saturate().sub(d.max(0)).max(0).mul(1.2).add(pow(dot(V, l.add(N.mul(0.3)).normalize()).negate().saturate(), 3).mul(sssK).mul(0.6))).mul(INV_PI));
        } else acc.addAssign(dif.mul(lc).mul(d.max(0)).mul(Fenv.oneMinus()).mul(INV_PI));
        // rough dielectrics seen against the light would otherwise flare to white
        let sp;
        if (F.aniso && fr) {
          // brushed along u: the highlight stretches across the grain
          const H = V.add(l).normalize(), nh = dot(N, H).saturate(), a = max(max(rough, rr).pow2(), 0.01);
          const at = mix(a, float(1), R[13].y.mul(R[13].y)), th = dot(fr.T, H).div(at), bh = dot(fr.B, H).div(a), w2 = th.mul(th).add(bh.mul(bh)).add(nh.mul(nh));
          const D = float(INV_PI).div(w2.mul(w2).mul(at).mul(a)), nl2 = d.max(0);
          sp = Fenv.mul(D.mul(0.25).div(max(nl2.mul(nv).sqrt(), 0.1))).mul(nl2).mul(lc);
        } else sp = ggx(N, V, l, max(rough, rr), f0).mul(lc).mul(mix(glossK, float(1), metal));
        spec.addAssign(rolloffNode(min(sp, vec3(200)), specKnee, mix(float(1.2), float(0.8), matte)));
        if (sheenC) {
          const H = V.add(l).normalize(), nh = dot(N, H).saturate(), s2 = max(nh.mul(nh).oneMinus(), 0.01);
          acc.addAssign(sheenC.mul(lc).mul(s2.mul(s2).mul(d.max(0)).mul(0.35)));
        }
        if (coat) spec.addAssign(min(ggx(N0, V, l, max(R[9].w, rr), vec3(0.04)).mul(lc), vec3(40)).mul(coat));
      };
      if (W.hasSun) shade(G.sunDir, sunC.mul(term), float(0.06), direct);
      const sunShare = lum(direct);

      // ---------------- real-time lights and highlights of baked lamps
      const El = lum(L.E).toVar();
      G.lights.each(Ph, ({ L: l, col: lc, diffuse, d2, E }) => {
        const rr = max(float(0.08), E.y.div(d2.add(E.y)).sqrt().mul(0.5));
        If(diffuse.greaterThan(0), () => { shade(l, lc.mul(diffuse).mul(mix(float(1), cav, 0.5)), rr, diff); }).Else(() => {
          // only where the bake says this lamp arrives
          const expect = lum(lc).mul(max(dot(N0, l), 0.15));
          const k = El.div(max(expect, 1e-3)).saturate().mul(W.specK);
          const c = lc.mul(k).mul(ao);
          spec.addAssign(rolloffNode(min(ggx(N, V, l, max(rough, rr), f0).mul(c).mul(glossK), vec3(200)), specKnee, 1.2));
          if (coat) spec.addAssign(min(ggx(N0, V, l, max(R[9].w, rr), vec3(0.04)).mul(c), vec3(24)).mul(coat));
        });
      }, false, W.keys);

      // ---------------- cloth, leaves, thin translucent stuff under ambient light
      if (sheenC) diff.addAssign(sheenC.mul(Ed).mul(INV_PI).mul(nv.oneMinus().pow(4).mul(0.9).add(0.04)).mul(ao));
      if (leaf) {
        diff.addAssign(alb.mul(L.E).mul(pow(dot(V, Ld).negate().saturate(), 3)).mul(dl).mul(sssK).mul(INV_PI * 0.5));
        envSpec.mulAssign(0.55); spec.mulAssign(0.6);
        if (F.mode === 'inst') { // plants darken toward their roots
          const root = positionGeometry.y.div(max(R[10].x, 0.05)).smoothstep(0.0, 0.7).mul(0.55).add(0.45);
          diff.mulAssign(root); direct.mulAssign(root); envSpec.mulAssign(root);
        }
      } else if (sssK) {
        const backE = L.sh ? shIrradiance(L.sh, N0.negate()).mul(W.bake) : L.E.mul(0.5);
        diff.addAssign(sssC.mul(backE).mul(sssK).mul(INV_PI * (F.two ? 0.6 : 0.3)));
      }

      const sunK = sunShare.div(max(lum(diff).add(sunShare), 1e-4)).toVar();
      const col = diff.add(direct).add(spec).add(envSpec).toVar();
      const reflW = Fenv.mul(so).toVar(), reflR = rough.toVar(), reflL = lum(envSpec).toVar();
      if (coat) {
        const nvc = max(dot(N0, V), 1e-3), Fc = envBRDF(vec3(0.04), R[9].w, nvc).mul(coat).toVar();
        const Rc = reflect(V.negate(), N0);
        let ce = env;
        if (W.refl) { const s = W.refl.sample(probe, LP, Rc, N0, R[9].w); ce = s.rad.mul(here.add(0.02).div(s.irr.add(0.02)).clamp(0.2, 2)).mul(W.reflGain); }
        col.assign(col.mul(Fc.oneMinus()).add(ce.mul(Fc).mul(so)));
        reflW.assign(reflW.mul(Fc.oneMinus()).add(Fc.mul(so))); reflR.assign(mix(rough, R[9].w, coat)); reflL.assign(reflL.mul(lum(Fc).oneMinus()).add(lum(ce.mul(Fc).mul(so))));
      }

      let emis = vec3(0);
      if (F.emit) {
        emis = glow((F.e ? S(TE).rgb : vec3(1)).mul(R[5].xyz)).mul(W.emit);
        if (F.flicker) emis = emis.mul(flickerNode(G, R[5].w, R[7].w.add(hash13(floor(LP.mul(0.7))))));
        emis = emis.toVar();
      }

      let a = float(1);
      if (glass) {
        // premultiplied: what passes through is dimmed, reflections sit on top at full strength
        const fr1 = float(0.04).add(pow(nv.oneMinus(), 5).mul(0.96)).toVar(), op = R[9].w.mul(F.c ? alpha : float(1));
        const grime = smudgeGlass(T, st0, LP).mul(R[3].x).toVar();
        const frost = R[9].x;
        const bodyA = op.add(grime.mul(0.25)).add(frost.mul(0.5)).saturate().toVar();
        const lit = L.E.add(W.hasSun ? sunC.mul(abs(nl)).mul(0.5) : vec3(0)).mul(INV_PI);
        const refl = env.mul(max(fr1, 0.04)).mul(mix(float(1), float(0.6), frost));
        const gl = refl.add(spec).add(alb.mul(lit).mul(bodyA).mul(mix(float(0.5), float(1), frost))).add(emis).toVar();
        const A1 = bodyA.add(fr1.mul(bodyA.oneMinus())).toVar();
        if (F.refract) {
          const off = cameraViewMatrix.mul(vec4(N.sub(N0), 0)).xy.mul(vec2(0.05, -0.05)).mul(R[9].y);
          const behind = viewportSharedTexture(screenUV.add(off)).rgb.mul(mix(vec3(1), alb, 0.6));
          col.assign(behind.mul(A1.oneMinus()).add(gl)); a = float(1);
        } else { col.assign(gl); a = A1; }
        reflW.assign(vec3(0));
      } else {
        col.addAssign(emis);
        if (clear) a = alpha.saturate();
      }
      if (W.debug) col.assign(W.debug({ spec, direct, diff, envSpec, E: L.E, alb, N, rough, D: L.D, env, vis, ao: L.ao, sky: L.sky, cav, metal }));

      let fogK = float(0);
      if (G.fog.on) {
        const f = G.fog.at(P).toVar(); fogK = f.a.mul(R[11].x).toVar();
        col.assign(glass && !F.refract ? mix(col, f.rgb.mul(a), fogK) : mix(col, f.rgb, fogK));
      }
      gOut.assign(vec4(col.clamp(0, 200), a));
      if (W.gbuf) {
        const keep = float(1).sub(fogK).mul(leaf ? 0 : 1);
        gNormal.assign(toView(coat ? normalize(mix(N, N0, coat)) : N));
        gSpec.assign(vec4(reflW.mul(keep), reflR));
        gAux.assign(vec4(sunK.mul(float(1).sub(fogK)), reflL.mul(keep), R[11].y, 0));
      }
  };
  return prog;
}
const log2len = (a, b) => max(dot(a, a), dot(b, b)).mul(512 * 512).max(1).log2().mul(0.5);
const smudgeGlass = (T, st, P) => texture(T.grime, st.mul(0.37).add(P.zy.mul(0.13))).r.smoothstep(0.55, 1.0);

// ------------------------------------------------------------------ building a material
const DEBUG = {
  spec: o => o.spec, direct: o => o.direct, diff: o => o.diff, envspec: o => o.envSpec,
  light: o => o.E.mul(INV_PI), albedo: o => o.alb, normal: o => o.N.mul(0.5).add(0.5), rough: o => vec3(o.rough), dir: o => o.D.mul(0.5).add(0.5),
  env: o => o.env, sun: o => vec3(o.vis), ao: o => vec3(o.ao), sky: o => vec3(o.sky), cav: o => vec3(o.cav), metal: o => vec3(o.metal),
};
export const debugView = name => DEBUG[name] || null;

const KINDS = new Set(['opaque', 'cutout', 'foliage', 'blend', 'decal', 'glass', 'water', 'cloth', 'add']);
const ALIAS = { cut: 'cutout', mask: 'cutout', leaf: 'foliage', leaves: 'foliage', fabric: 'cloth', additive: 'add', transparent: 'blend', alpha: 'blend' };

// d: description, maps: {c, n, orm, e}, ctx: { mode, geo, W }
export function surface(d, maps, ctx) {
  const W = ctx.W, q = W.q, lite = q.level === 0, geo = ctx.geo, mode = ctx.mode || 'none';
  const kind0 = KINDS.has(d.kind) ? d.kind : ALIAS[d.kind] || 'opaque';
  if (kind0 === 'water') return waterSurface(d, maps, ctx);
  const kind = (d.unlit || d.kind === 'glow' || d.kind === 'emit') && kind0 !== 'add' ? 'unlit' : kind0;
  const leaf = kind === 'foliage', glass = kind === 'glass', cloth = kind === 'cloth';
  const clear = kind === 'decal' || kind === 'blend', solidK = kind === 'opaque' || kind === 'cutout';
  const name = d.name || '', sheet = /^(atlas|swatch|flat)_/.test(name), tiled = !!d.tile || (!sheet && d.macro !== undefined && !!maps.c), look = W.look || {}, outdoor = solidK && mode === 'lm';

  const wear = num(d.wear), dirt = num(d.dirt), moss = num(d.moss), snow = num(d.snow, solidK ? num(look.snow) : 0);
  const rain = num(d.rain, (outdoor || glass) && d.wet !== 0 ? num(look.rain) : 0);
  const unset = k => d[k] === undefined || d[k] === null;
  const inherited = (unset('wet') && outdoor && (num(look.wet) > 0 || rain > 0)) || (unset('snow') && snow > 0);
  const sheltered = inherited && !glass && ((W.indoors?.length || 0) > 0 || (mode === 'lm' && !!W.shelterSky));
  let wet = num(d.wet, outdoor ? num(look.wet) : 0);
  if (unset('wet') && rain > 0 && !glass) wet = Math.max(wet, rain * 0.8);
  const macro = num(d.macro, tiled && solidK ? num(look.macro, 0.35) : 0);
  const imperf = num(d.imperf, glass ? 0.3 : solidK && !d.orm ? 0.35 : solidK ? 0.2 : 0);
  const organic = ORGANIC.test(name) && !BUILT.test(name);
  const detile = num(d.detile, d.macro !== undefined && organic && tiled ? 1 : 0);
  const sss = num(d.sss, leaf ? 0.6 : cloth ? 0.15 : snow > 0 ? 0.001 : 0);
  const sheen = num(d.sheen, cloth ? 0.6 : 0), coat = num(d.clearcoat);
  const wind = num(d.wind, leaf ? num(look.wind, 0) : 0), flicker = num(d.flicker), vary = num(d.vary, leaf ? 0.3 : 0);
  let scroll = d.scroll; if (typeof scroll === 'number') scroll = [scroll, 0]; else if (scroll && !Array.isArray(scroll)) scroll = [scroll.x || 0, scroll.y || 0];
  const hasScroll = !!(scroll && (scroll[0] || scroll[1]));
  const depthM = num(d.depth) * num(d.pom, 1);
  const pom = !!(depthM > 0 && maps.orm && q.pom > 0 && mode !== 'inst' && kind === 'opaque' && !hasScroll);
  const col = d.color || [1, 1, 1, 1], avg = d.avg || col;

  const F = { kind, mode, c: !!maps.c, n: !!maps.n && !lite, o: !!maps.orm, e: !!maps.e, h: !!(d.depth && maps.orm), two: !!d.two || leaf,
    mask: !!geo?.attributes._mask, pom, rect: pom && !!geo?.attributes._rect && q.level >= 2 && num(d.silhouette, 1) > 0,
    emit: !!d.emit, flicker: !!d.emit && flicker > 0 && !lite, scroll: hasScroll, wind: wind > 0 && !lite, alpha: kind === 'unlit' && (num(d.opacity, 1) < 1 || (col[3] ?? 1) < 1), sat: num(d.sat, 1) !== 1 };
  const knee = num(look.emitKnee, 8);
  F.soft = !!(d.emit && !d.emitRaw && (maps.e || (maps.c && (kind === 'unlit' || kind === 'add'))) && Math.max(...d.emit) > knee);
  if (!lite) Object.assign(F, {
    aged: !glass && !leaf && kind !== 'decal' && (wear > 0 || dirt > 0 || macro > 0 || imperf > 0 || F.mask),
    even: tiled && macro > 0 && q.level >= 2, ground: (organic || detile > 0) && tiled && solidK, detile: detile > 0 && !!maps.c && !pom && !sheet && kind === 'opaque',
    cover: (moss > 0 || snow > 0) && !glass, wet: wet > 0 && !glass && !leaf, rain: rain > 0 && !leaf, shelter: sheltered,
    aniso: num(d.aniso) > 0 && !glass && !leaf, sss: sss > 0 && !glass, sheen: sheen > 0 && !glass, coat: coat > 0 && !glass, vary: vary > 0,
    refract: glass && num(d.refract) > 0 && q.level >= 2,
  });
  else Object.assign(F, { wet: wet > 0, cover: snow > 0, shelter: sheltered });
  if (kind === 'unlit' || kind === 'add') { for (const k in F) if (!['kind', 'c', 'e', 'two', 'emit', 'flicker', 'scroll', 'wind', 'alpha', 'soft'].includes(k)) F[k] = false; F.mode = 'none'; }
  const key = Object.entries(F).filter(([, v]) => v).map(([k, v]) => (v === true ? k : v)).join(',');
  let prog = W.progs.get(key); if (!prog) W.progs.set(key, prog = program(W, F, key));

  const m = new SurfaceMaterial(prog), p = m._p; m.name = name;
  p.c = maps.c || BLANK.c; p.n = maps.n || BLANK.n; p.o = maps.orm || BLANK.o; p.e = maps.e || BLANK.e;
  const set = (i, x, y, z, w) => p['v' + i].set(x, y, z, w), gain = num(d.gain, 1);
  set(0, col[0] * gain, col[1] * gain, col[2] * gain, (col[3] ?? 1) * (glass ? 1 : num(d.opacity, 1)));
  let r0 = num(d.rough, 0.7); if (glass) r0 = Math.min(r0, 0.1); if (cloth && !maps.orm) r0 = Math.max(r0, 0.8);
  set(1, r0, glass ? 0 : num(d.metal), num(d.ns, 1), depthM);
  set(2, wear, dirt, wet, macro);
  set(3, imperf, moss, snow, rain);
  set(4, sss, sheen, coat, wind);
  const em = d.emit ? (d.emitRaw || F.soft ? d.emit : rolloff(d.emit, knee, 1.5)) : [0, 0, 0];
  set(5, em[0], em[1], em[2], flicker);
  const wc = d.wearColor !== undefined ? rgb(d.wearColor) : [-1, -1, -1];
  set(6, wc[0], wc[1], wc[2], num(d.wearMetal));
  const ior = num(d.ior, 1.5), spec = num(d.spec, ((ior - 1) / (ior + 1)) ** 2 / 0.04);
  set(7, hasScroll ? +scroll[0] || 0 : 0, hasScroll ? +scroll[1] || 0 : 0, spec, seedOf(name));
  set(8, avg[0] * gain, avg[1] * gain, avg[2] * gain, num(d.puddle, 0.6));
  if (glass) set(9, num(d.frost), num(d.refract), 0, num(d.opacity, 0.15));
  else { const dc = d.dirtColor !== undefined ? rgb(d.dirtColor) : [0.45, 0.41, 0.36]; set(9, dc[0], dc[1], dc[2], clamp(num(d.coatRough, 0.08), 0.04, 1)); }
  let wh = num(d.windHeight, 0);
  if (mode === 'inst' && !wh && geo) { if (!geo.boundingBox) geo.computeBoundingBox(); wh = Math.max(0.1, geo.boundingBox.max.y); }
  set(10, wh, num(d.cutoff, 0.5) * (leaf ? 0.9 : 1), detile, num(d.wearRough, 0.38));
  set(11, num(d.fog, 1), num(d.clue), num(d.ground, W.ground || 0), vary);
  const sc = d.sssColor !== undefined ? rgb(d.sssColor) : [-1, -1, -1];
  set(12, sc[0], sc[1], sc[2], num(d.refl, 1));
  const tsz = maps.c?.image?.width || 1024;
  set(13, num(d.sat, 1), clamp(num(d.aniso), 0, 1), knee, Math.max(1, Math.round(Math.log2(tsz)) - 4));
  const shc = d.sheenColor !== undefined ? rgb(d.sheenColor) : [-1, -1, -1], moc = d.mossColor !== undefined ? rgb(d.mossColor) : [-1, -1, -1];
  set(14, shc[0], shc[1], shc[2], Math.max(1, Math.round(Math.log2(maps.orm?.image?.width || 512)) - 3)); set(15, moc[0], moc[1], moc[2], 0);

  if (F.two) m.side = THREE.DoubleSide;
  m.shadowSide = THREE.DoubleSide;
  if (clear || F.alpha) { m.transparent = true; m.depthWrite = false; m.forceSinglePass = true; }
  if (kind === 'decal') { m.polygonOffset = true; m.polygonOffsetFactor = -2; m.polygonOffsetUnits = -4; }
  if (kind === 'add') { m.transparent = true; m.blending = THREE.AdditiveBlending; m.depthWrite = false; m.forceSinglePass = true; }
  if (glass) {
    m.transparent = true; m.depthWrite = false; m.forceSinglePass = true;
    if (!lite) premultiplied(m);
  }
  m.userData.desc = d;
  return m;
}
export function premultiplied(m) {
  return Object.assign(m, { transparent: true, blending: THREE.CustomBlending, blendSrc: THREE.OneFactor, blendDst: THREE.OneMinusSrcAlphaFactor, blendSrcAlpha: THREE.OneFactor, blendDstAlpha: THREE.OneMinusSrcAlphaFactor });
}
