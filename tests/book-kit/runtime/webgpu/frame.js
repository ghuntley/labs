// The frame: G-buffer, screen-space lighting, volumetrics, transparency, temporal AA and post.
import * as THREE from '../three.gpu.js';
import { If, Loop, Break, float, int, vec2, vec3, vec4, mix, max, min, dot, exp, exp2, log2, abs, sin, cos, sqrt, smoothstep, select, texture, texture3D, uniform, screenCoordinate, unpackOctahedralToNormal, fract, floor, step } from '../tsl.js';
import { target, Pass, slot, tex3D, fromHalf, noiseTexture } from './gfx.js';
import { gbufferMRT } from './material.js';
import { buildSSS, buildGI, renderGI, upsampleGI } from './screenlight.js';
import { kitLuma, ign, hash2, INV_PI } from './tsl-kit.js';
import { TUNE } from './tuning.js';
import { F_BASE, VOL_STRIDE, LIGHT_STRIDE } from './scene-gpu.js';
import { LUT_SIZE, LOG_MIN, LOG_MAX, buildLUT, gradeKey } from '../core/grade.js';
import { rng } from '../core/util.js';

const U = v => uniform(v), U2 = () => uniform(new THREE.Vector2()), U3 = (x = 0, y = 0, z = 0) => uniform(new THREE.Vector3(x, y, z)), U4 = (x = 0, y = 0, z = 0, w = 0) => uniform(new THREE.Vector4(x, y, z, w)), UM = () => uniform(new THREE.Matrix4());
const C = n => n.toConst();
const halton = (i, b) => { let f = 1, r = 0; while (i > 0) { f /= b; r += f * (i % b); i = Math.floor(i / b); } return r; };
const JITTER = Array.from({ length: 16 }, (_, i) => [halton(i + 1, 2) - 0.5, halton(i + 1, 3) - 0.5]);
const safe = c => select(c.greaterThan(vec3(0)), min(c, vec3(256)), vec3(0));

export class Frame {
  constructor(owner) {
    this.o = owner; this.r = owner.r; this.G = owner.G; this.F = owner.F; this.S = owner.lib._shared;
    this.w = this.h = 0; this.passes = []; this.targets = []; this.history = 0; this.jitter = 0;
    this.u = {
      proj: UM(), invProj: UM(), view: UM(), invView: UM(), viewProj: UM(), prevViewProj: UM(),
      size: U4(1, 1, 1, 1), nf: U4(0.1, 1000, 1, 1), frame: U(0), reset: U(1), taaK: U(TUNE.taaBlend),
      fx: U4(1, 1, 1, 0),   // ao contact ssr ssgi
      vol: U4(), vol2: U4(), volColor: U3(1, 1, 1),   // density aniso sun lights | ambient noise dist falloff
      vol3: U4(), shafts: uniform(0, 'int'), still: U(0),   // base height, sun visibility outside cascades
      exposure: U(1), bloom: U4(0.04, 1, 0.7, 0), dof: U4(10, 0, 0, 0), mb: U(0),
      grade: U4(0.15, 0.02, 0.3, 0),   // vignette grain sharpen aberration
      fade: U4(), flash: U4(), damage: U4(), tint: U4(), misc: U4(), misc2: U4(), misc3: U4(), waves: [U4(), U4(), U4(), U4()],   // desat blur distort letterbox | frost wet time heat | glitch
      jit: U2(), off: U2(),   // off: jitter plus any off-centre projection (setViewOffset)
      giK: U4(1, 0, 0, 0),   // gain of gathered light, share of ambient it replaces
    };
    this.lut = tex3D(new Uint8Array(LUT_SIZE ** 3 * 4), LUT_SIZE, LUT_SIZE, LUT_SIZE, THREE.UnsignedByteType);
    this.mrt = gbufferMRT(this.G.wide);
    this.custom = [];
    this.meterRT = target(TUNE.meterW, TUNE.meterH, { name: 'meter' });
    this.metering = null; this.meterData = new Float32Array(TUNE.meterW * TUNE.meterH);
  }
  T(w, h, o) { const t = target(Math.max(1, Math.round(w)), Math.max(1, Math.round(h)), o); this.targets.push(t); return t; }
  P(name, f, o) { const p = new Pass(name, f, o); this.passes.push(p); return p; }

  // ---------- helpers bound to the current targets ----------
  linZ(d) { const n = this.u.nf.x, f = this.u.nf.y; return n.mul(f).div(max(f.sub(d.mul(f.sub(n))), 1e-6)); }
  viewPos(st, z) { return vec3(st.x.mul(2).sub(1).sub(this.u.off.x).mul(z).div(this.u.nf.z), st.y.mul(-2).add(1).sub(this.u.off.y).mul(z).div(this.u.nf.w), z.negate()); }
  toScreen(v) { const z = max(v.z.negate(), 1e-4); return vec2(v.x.mul(this.u.nf.z).div(z).add(this.u.off.x).mul(0.5).add(0.5), v.y.mul(this.u.nf.w).div(z).add(this.u.off.y).mul(-0.5).add(0.5)); }
  worldPos(v) { return this.u.invView.mul(vec4(v, 1)).xyz; }
  noise() { return ign(screenCoordinate.xy.add(this.u.frame.mul(5.588238))); }

  resize(w, h, ow, oh) {
    if (w === this.w && h === this.h && ow === this.ow && oh === this.oh && this.g) return;
    this.release(); this.w = w; this.h = h; this.ow = ow; this.oh = oh; this.history = 0;
    const F = this.F, u = this.u, full = !!(F.ao || F.ssr || F.contact || F.aa === 'taa');
    this.full = full;
    u.size.value.set(w, h, 1 / w, 1 / h);
    // G-buffer
    const wide = full && this.G.wide;
    const g = this.g = this.T(w, h, { count: full ? (wide ? 5 : 4) : 1, depth: true, name: 'output' });
    if (full) { g.textures[1].name = 'gN'; g.textures[2].name = 'gS'; g.textures[3].name = 'velocity'; }
    if (wide) { const t = g.textures[4]; t.name = 'gD'; t.type = THREE.UnsignedByteType; t.minFilter = t.magFilter = THREE.NearestFilter; g.textures[2].minFilter = g.textures[2].magFilter = THREE.NearestFilter; this.tAlb = texture(t); }
    this.tC = texture(g.textures[0]); this.tD = texture(g.depthTexture);
    if (full) { this.tN = texture(g.textures[1]); this.tS = texture(g.textures[2]); this.tV = texture(g.textures[3]); }
    // linear depth
    this.zRT = this.T(w, h, { format: THREE.RedFormat, type: THREE.FloatType, filter: THREE.NearestFilter, name: 'linz' });
    this.tZ = texture(this.zRT.texture);
    this.pZ = this.P('linz', st => vec4(this.linZ(this.tD.sample(st).r), 0, 0, 1));
    this.hdr = this.T(w, h, { depth: false, name: 'hdr' });
    this.hdr.depthBuffer = true; this.hdr.depthTexture = g.depthTexture;
    this.tH = texture(this.hdr.texture);

    if (F.ao || F.contact) this.buildAO();
    if (F.ssr) this.buildSSR();
    if (F.vol) this.buildVol();
    if (F.ssgi && full) buildGI(this);
    if (this.G.screenSSS && wide && this.wantSSS) buildSSS(this);
    this.buildComposite();
    // copy of the opaque scene for transparents
    this.copyRT = this.T(w, h, { mips: true, name: 'sceneColor' });
    this.pCopy = this.P('copy', st => vec4(this.tH.sample(st).rgb, 1));
    this.G.sceneColor.value = this.copyRT.texture; this.G.sceneDepth.value = this.zRT.texture;

    let cur = this.tH;
    if (F.aa === 'taa') cur = this.buildTAA(cur);
    this.preCustom = cur;
    this.buildPost(cur);
  }

  zAt(st) { return this.tZ.sample(st).r; }
  nView(st) { const n = unpackOctahedralToNormal(this.tN.sample(st).level(0).xy); return this.u.view.mul(vec4(n, 0)).xyz; }

  // ---------- GTAO + contact shadows ----------
  buildAO() {
    const F = this.F, u = this.u, sc = F.ao && F.ao[0] > 2 ? 1 : 0.5, [slices, steps] = F.ao || [0, 0], csteps = F.contact | 0;
    this.aoRT = this.T(this.w * sc, this.h * sc, { name: 'ao' }); this.aoRT2 = this.T(this.w * sc, this.h * sc, { name: 'ao2' });
    this.aoScale = sc;
    this.pAO = this.P('gtao', st => {
      const z = C(this.zAt(st)), res = vec4(1, 1, z, 1).toVar();
      If(z.lessThan(u.nf.y.mul(0.99)), () => {
        const P = C(this.viewPos(st, z)), N = C(this.nView(st)), V = C(P.negate().normalize()), n0 = C(this.noise()), n1 = C(ign(screenCoordinate.yx.add(17).add(u.frame.mul(3.7))));
        const vis = float(0).toVar();
        if (slices) {
          const cls = C(this.tV.sample(st).level(0).w);
          // on characters the search stays at the scale of facial features
          const R0 = select(cls.greaterThan(0.5), z.mul(0.12).clamp(0.04, TUNE.aoRadiusM), float(TUNE.aoRadiusM).mul(z.mul(0.03).add(1))), r0 = C(R0.mul(u.nf.w).mul(0.5).div(z)), rpx = C(min(r0, 0.12)), R = C(R0.mul(rpx.div(max(r0, 1e-6))));
          for (let s = 0; s < slices; s++) {
            const phi = n0.add(s).div(slices).mul(Math.PI), dir = C(vec2(cos(phi), sin(phi)));
            const d3 = vec3(dir.x, dir.y.negate(), 0), ortho = C(d3.sub(V.mul(dot(d3, V)))), axis = C(ortho.cross(V).normalize());
            const pn = C(N.sub(axis.mul(dot(N, axis)))), pl = C(max(pn.length(), 1e-4));
            const cosN = C(dot(pn, V).div(pl).saturate()), sgn = dot(ortho, pn).sign(), nA = C(sgn.mul(cosN.acos()));
            const hz = [-1, 1].map(side => {
              const hc = float(-1).toVar();
              for (let i = 0; i < steps; i++) {
                const t = C(n1.add(i).div(steps)), off = dir.mul(t.mul(t).mul(0.8).add(t.mul(0.2)).mul(rpx).add(u.size.w.mul(1.5)).mul(side)).mul(vec2(u.size.y.div(u.size.x), 1));
                const q = C(st.add(off)), S = C(this.viewPos(q, this.zAt(q)).sub(P)), l = C(max(S.length(), 1e-4));
                const fall = R.mul(1.5).sub(l).div(R).saturate();
                hc.assign(max(hc, mix(float(-1), dot(S, V).div(l), fall)));
              }
              return hc;
            });
            let h0 = hz[0].clamp(-1, 1).acos().negate(), h1 = hz[1].clamp(-1, 1).acos();
            h0 = C(nA.add(max(h0.sub(nA), -Math.PI / 2))); h1 = C(nA.add(min(h1.sub(nA), Math.PI / 2)));
            const sn = C(sin(nA)), arc = h => cosN.add(h.mul(2).mul(sn)).sub(cos(h.mul(2).sub(nA))).mul(0.25);
            vis.addAssign(pl.mul(arc(h0).add(arc(h1))));
          }
          vis.assign(mix(vis.div(slices).saturate().pow(max(u.fx.x.mul(TUNE.aoStrength), 1e-3)), float(1), smoothstep(80, 150, z)));
        } else vis.assign(1);
        const cs = float(1).toVar();
        if (csteps) {
          const share = this.tN.sample(st).level(0).w;
          If(share.greaterThan(0.01).and(z.lessThan(40)), () => {
            // lengths shrink with distance so close-ups keep millimetre contact
            const near = C(z.mul(0.25).clamp(0.08, 1));
            const L = C(u.view.mul(vec4(this.G.u.sunDir, 0)).xyz), len = C(z.mul(0.04).add(1).mul(TUNE.contactLengthM).mul(near));
            const o = C(P.add(N.mul(z.mul(0.002).add(near.mul(0.01))))), bias = C(z.mul(0.002).add(near.mul(0.008))), thick = C(z.mul(0.01).add(near.mul(TUNE.contactThicknessM))), occ = float(0).toVar();
            Loop({ start: int(0), end: int(csteps), name: 'cs' }, ({ cs: i }) => {
              const t0 = float(i).add(n1).div(csteps), t = C(t0.mul(t0.mul(0.5).add(0.5))), q = C(o.add(L.mul(t.mul(len).add(bias)))), s2 = C(this.toScreen(q));
              If(s2.x.lessThan(0).or(s2.x.greaterThan(1)).or(s2.y.lessThan(0)).or(s2.y.greaterThan(1)).or(q.z.greaterThan(u.nf.x.negate())), () => { Break(); });
              const dz = C(q.z.negate().sub(this.zAt(s2)));
              If(dz.greaterThan(bias).and(dz.lessThan(thick)), () => {
                const e = smoothstep(vec2(0), vec2(0.05), min(s2, s2.oneMinus()));
                occ.assign(max(occ, smoothstep(0.5, 1, t).oneMinus().mul(smoothstep(thick.mul(0.6), thick, dz).oneMinus()).mul(e.x).mul(e.y)));
              });
            });
            cs.assign(occ.mul(u.fx.y).mul(smoothstep(25, 40, z).oneMinus()).mul(smoothstep(0, 0.25, dot(N, L))).oneMinus().saturate());
          });
        }
        res.assign(vec4(vis, cs, z, 1));
      });
      return res;
    });
    const src = texture(this.aoRT.texture), px = vec2(1 / this.aoRT.width, 1 / this.aoRT.height);
    this.pAOB = this.P('ao blur', st => {
      const c = C(src.sample(st).level(0)), acc = vec2(0).toVar(), ws = float(0).toVar();
      for (let y = -2; y <= 2; y++) for (let x = -2; x <= 2; x++) {
        if ((x + y) & 1 && Math.abs(x) + Math.abs(y) > 2) continue;
        const s = C(src.sample(st.add(px.mul(vec2(x, y)))).level(0)), w = C(exp(abs(s.z.sub(c.z)).div(c.z.mul(0.02).add(0.002)).negate()).mul(1 / (1 + x * x + y * y)));
        acc.addAssign(s.xy.mul(w)); ws.addAssign(w);
      }
      return vec4(acc.div(max(ws, 1e-4)), c.z, 1);
    });
    this.tAO = texture(this.aoRT2.texture);
  }

  // ---------- SSR ----------
  buildSSR() {
    const steps = this.F.ssr | 0, u = this.u, sc = steps > 40 ? 1 : 0.5;
    this.ssrRT = this.T(this.w * sc, this.h * sc, { name: 'ssr', mips: true });
    this.pSSR = this.P('ssr', st => {
      const res = vec4(0).toVar(), g = C(this.tN.sample(st).level(0)), sw = C(this.tS.sample(st).level(0)), z = C(this.zAt(st));
      If(g.z.lessThan(TUNE.ssrMaxRough).and(sw.x.add(sw.y).add(sw.z).greaterThan(0.01)), () => {
        const P = C(this.viewPos(st, z)), N = C(this.u.view.mul(vec4(unpackOctahedralToNormal(g.xy), 0)).xyz), V = C(P.normalize());
        const n0 = C(this.noise()), n1 = C(ign(screenCoordinate.yx.add(31).add(u.frame.mul(7.1))));
        // jitter the lobe a little; mips supply the rest of the blur
        const a = g.z.mul(g.z).mul(0.6), ang = n1.mul(6.2832), rr = sqrt(n0).mul(a);
        const up = select(abs(N.z).lessThan(0.99), vec3(0, 0, 1), vec3(1, 0, 0)), T = C(up.cross(N).normalize()), B = N.cross(T);
        const H = N.add(T.mul(cos(ang).mul(rr))).add(B.mul(sin(ang).mul(rr))).normalize();
        const R = C(V.reflect(H));
        // clip the ray to the near plane
        const maxL = C(select(R.z.greaterThan(0), min(float(TUNE.ssrMaxM), u.nf.x.mul(-1.5).sub(P.z).div(max(R.z, 1e-4))), float(TUNE.ssrMaxM)));
        const o = C(P.add(N.mul(z.mul(0.003).add(0.01))));
        const prev = float(0).toVar(), hit = float(-1).toVar();
        Loop({ start: int(0), end: int(steps), name: 'ri' }, ({ ri }) => {
          const f = float(ri).add(n0).add(0.5).div(steps), t = C(f.mul(f).mul(maxL).add(0.02));
          const q = C(o.add(R.mul(t))), s2 = C(this.toScreen(q));
          If(s2.x.lessThan(0).or(s2.x.greaterThan(1)).or(s2.y.lessThan(0)).or(s2.y.greaterThan(1)), () => { Break(); });
          const dz = C(q.z.negate().sub(this.zAt(s2))), thick = max(float(TUNE.ssrThicknessM), t.sub(prev).mul(abs(R.z)).mul(1.5)).add(z.mul(0.01));
          If(dz.greaterThan(0).and(dz.lessThan(thick)), () => { hit.assign(t); Break(); });
          prev.assign(t);
        });
        If(hit.greaterThan(0), () => {
          const lo = prev.toVar(), hi = hit.toVar();
          for (let i = 0; i < 5; i++) { const m = C(lo.add(hi).mul(0.5)), q = C(o.add(R.mul(m))); If(q.z.negate().greaterThan(this.zAt(this.toScreen(q))), () => { hi.assign(m); }).Else(() => { lo.assign(m); }); }
          const q = C(o.add(R.mul(hi))), s2 = C(this.toScreen(q));
          const e = min(min(s2.x, s2.y), min(s2.x.oneMinus(), s2.y.oneMinus()));
          const facing = smoothstep(0.1, 0.5, dot(this.nView(s2), R)).oneMinus();
          const conf = C(smoothstep(0, 0.1, e).mul(smoothstep(TUNE.ssrMaxM * 0.6, TUNE.ssrMaxM, hi).oneMinus()).mul(smoothstep(TUNE.ssrMaxRough * 0.6, TUNE.ssrMaxRough, g.z).oneMinus()).mul(facing).mul(smoothstep(0.3, 0.8, R.z).oneMinus()));
          const c = C(this.tC.sample(s2).level(0).rgb), lim = c.div(max(kitLuma(c).mul(u.exposure).div(12), 1));
          res.assign(vec4(lim.mul(conf), conf));
        });
      });
      return res;
    });
    this.tSSR = texture(this.ssrRT.texture);
  }

  // ---------- volumetrics ----------
  // Same medium, phase and gains as the gl backend. Output: rgb in-scatter, a extinction.
  buildVol() {
    const [sc, steps] = this.F.vol, VOL_LIGHTS = steps > 16 ? 8 : 4, u = this.u, G = this.G, S = this.S, at = i => G.at(i);
    this.volRT = [this.T(this.w * sc, this.h * sc, { name: 'vol0' }), this.T(this.w * sc, this.h * sc, { name: 'vol1' })];
    this.volPrev = slot(this.volRT[1].texture); this.volIdx = 0;
    this.noiseTex ||= noiseTexture(rng(7)); const tn = texture(this.noiseTex);
    const hg = (mu, g) => { const g2 = float(g).mul(g); return g2.oneMinus().div(max(g2.add(1).sub(float(g).mul(mu).mul(2)), 1e-3).pow(1.5)).mul(0.0795775); };
    const phase = mu => mix(hg(mu, u.vol.y), hg(mu, -0.25), 0.3);
    const nz = w => { const p = w.mul(0.05).add(G.u.wind.mul(G.u.time).mul(0.01)); return tn.sample(p.xz.add(p.y.mul(0.61))).level(0).r.mul(0.6).add(tn.sample(p.xy.mul(2.1).add(p.z.mul(0.7))).level(0).g.mul(0.4)); };
    this.pVol = this.P('volumetric', st => {
      const z = C(min(this.zAt(st), u.nf.y)), vp = C(this.viewPos(st, z)), cam = G.u.camPos;
      const rayLen = C(vp.length()), rd = C(u.invView.mul(vec4(vp, 0)).xyz.normalize()), maxT = C(min(rayLen, u.vol2.z));
      const j = C(this.noise()), acc = vec3(0).toVar(), T = float(1).toVar(), sp = C(phase(dot(rd, G.u.sunDir))), prev = float(0).toVar();
      const amb = vec3(0).toVar();
      If(u.vol.x.greaterThan(0).or(G.u.volCount.greaterThan(0)), () => {
        Loop({ start: int(0), end: int(steps), name: 'vi' }, ({ vi }) => {
          const f1 = float(vi).add(1).div(steps), t1 = C(maxT.mul(f1).mul(f1.mul(0.65).add(0.35))), dt = C(t1.sub(prev)), t = C(prev.add(dt.mul(j))); prev.assign(t1);
          const w = C(cam.add(rd.mul(t))), n = C(nz(w));
          const hf = select(u.vol2.w.greaterThan(0), exp(w.y.sub(u.vol3.x).mul(u.vol2.w).negate().clamp(-12, 3)), float(1));
          const d = u.vol.x.mul(hf).mul(mix(float(1), smoothstep(0.2, 0.8, n).mul(2), u.vol2.y)).toVar(), alb = u.volColor.mul(d).toVar(), em = vec3(0).toVar();
          Loop({ start: int(0), end: G.u.volCount, name: 'fi' }, ({ fi }) => {
            const o = C(fi.mul(VOL_STRIDE).add(F_BASE)), a = C(at(o)), b = C(at(o.add(1))), c = C(at(o.add(2))), e4 = C(at(o.add(3)));
            const q = C(w.sub(a.xyz).div(max(b.xyz, vec3(1e-3)))), e = C(select(e4.w.greaterThan(0.5), q.length(), max(abs(q.x), max(abs(q.y), abs(q.z)))).oneMinus());
            If(e.greaterThan(0), () => {
              const ld = C(a.w.mul(smoothstep(0, max(b.w, 1e-3), e)).mul(mix(float(1), smoothstep(0.25, 0.75, n).mul(2), c.w)));
              d.addAssign(ld); alb.addAssign(c.rgb.mul(ld)); em.addAssign(e4.rgb.mul(ld));
            });
          });
          d.mulAssign(smoothstep(0, 1, t));
          If(d.greaterThanEqual(1e-6), () => {
            alb.assign(min(alb.div(d), vec3(1.5)));
            If(vi.mod(2).equal(0), () => { amb.assign(S.irradiance(w, vec3(0)).mul(INV_PI).mul(u.vol2.x)); });
            const L = vec3(amb).toVar();
            If(u.vol.z.greaterThan(0), () => {
              const sh = C(S.sunShadow1(w, vec3(0), float(0))), far = select(G.u.volParams.w.greaterThan(0.5), S.visibility(w).y, u.vol3.y);
              L.addAssign(G.u.sunColor.mul(select(sh.y.greaterThan(0), sh.x, far).mul(sp).mul(u.vol.z)));
            });
            If(u.vol.w.greaterThan(0), () => {
              // lights are importance ordered; a strided subset changes per step and TAA integrates it
              const cl = C(G.clusterOf(w)), cnt = C(G.clusterCount(cl)), stride = C(max(cnt.add(VOL_LIGHTS - 1).div(VOL_LIGHTS), int(1))), n2 = min(cnt, int(VOL_LIGHTS));
              const ph = C(int(j.mul(7)).add(vi).mod(stride));
              Loop({ start: int(0), end: n2, name: 'vl' }, ({ vl }) => {
                const idx = C(vl.mul(stride).add(ph));
                If(idx.lessThan(cnt), () => {
                  const li = C(G.clusterLight(cl, idx)), o = C(li.mul(LIGHT_STRIDE)), li4 = C(S.lightIrr(li, w));
                  If(li4.w.greaterThan(0).and(li4.x.add(li4.y).add(li4.z).greaterThan(0)), () => {
                    const lp = C(at(o).xyz), dv = C(lp.sub(w)), d2 = C(dot(dv, dv)), ld = dv.div(max(d2, 1e-8).sqrt()), k = float(1).toVar();
                    if (S.shadowsOn && G.shadows.localMax) { const f = C(at(o.add(4))); If(f.w.greaterThanEqual(0), () => { k.assign(S.localShadow1(f.w, w, vec3(0), lp, at(o.add(6)).x, float(0))); }); }
                    L.addAssign(min(li4.rgb.mul(d2.div(d2.add(0.5))), vec3(16)).mul(k.mul(phase(dot(rd, ld))).mul(li4.w).mul(u.vol.w).mul(float(stride))));
                  });
                });
              });
            });
            const tr = C(exp(d.mul(dt).negate()));
            acc.addAssign(L.mul(alb).add(em.div(d)).mul(tr.oneMinus()).mul(T)); T.mulAssign(tr);
          });
        });
      });
      // authored shafts, each marched inside its own bounds
      Loop({ start: int(0), end: u.shafts, name: 'si' }, ({ si }) => {
        const o = C(si.add(4).mul(VOL_STRIDE).add(F_BASE)), sA = C(at(o)), sB = C(at(o.add(1))), sC = C(at(o.add(2))), sD = C(at(o.add(3))), sE = C(at(o.add(4)));
        const A = sB.xyz, len = sA.w, ctr = sA.xyz.add(A.mul(len.mul(0.5))), R = vec3(sC.w, sD.w, len.mul(0.5)).length().add(sB.w.mul(len));
        const oc = C(cam.sub(ctr)), b = C(dot(oc, rd)), h = C(b.mul(b).sub(dot(oc, oc)).add(R.mul(R)));
        If(h.greaterThan(0), () => {
          const hs = sqrt(h), ta = C(max(b.negate().sub(hs), 0)), tb = C(min(b.negate().add(hs), rayLen));
          If(tb.greaterThan(ta), () => {
            const dt = C(tb.sub(ta).div(12)), s = float(0).toVar(), soft = abs(sE.w);
            Loop({ start: int(0), end: int(12), name: 'sk' }, ({ sk }) => {
              const w = C(cam.add(rd.mul(ta.add(float(sk).add(j).mul(dt))))), q = C(w.sub(sA.xyz)), a = C(dot(q, A));
              If(a.greaterThanEqual(0).and(a.lessThanEqual(len)), () => {
                const e = C(vec2(dot(q, sC.xyz), dot(q, sD.xyz)).div(vec2(sC.w, sD.w).add(sB.w.mul(a))));
                const r = select(sE.w.lessThan(0), e.length(), max(abs(e.x), abs(e.y))), f = C(a.div(len));
                const m = smoothstep(soft.oneMinus(), 1, r).oneMinus().mul(smoothstep(0, 0.08, f)).mul(f.oneMinus().max(0).pow(1.5));
                s.addAssign(m.mul(nz(w.mul(2)).mul(0.8).add(0.6)));
              });
            });
            acc.addAssign(sE.rgb.mul(s.mul(dt).mul(0.08).mul(hg(dot(rd, A).negate(), 0.5).mul(4).add(0.4))));
          });
        });
      });
      acc.divAssign(kitLuma(acc).mul(u.exposure.div(1.5)).add(1));
      const cur = C(vec4(safe(acc), T.oneMinus().mul(TUNE.volExtinction)));
      // temporal reprojection
      const pc = C(u.prevViewProj.mul(vec4(cam.add(rd.mul(maxT)), 1))), pst = C(pc.xy.div(max(pc.w, 1e-4)).mul(vec2(0.5, -0.5)).add(0.5));
      const ok = pst.x.greaterThan(0).and(pst.x.lessThan(1)).and(pst.y.greaterThan(0)).and(pst.y.lessThan(1)).and(u.reset.lessThan(0.5));
      const out = vec4(cur).toVar();
      if (this.F.aa === 'taa') If(ok, () => { out.assign(mix(this.volPrev.sample(pst).level(0), cur, max(float(TUNE.volTemporal), u.taaK))); });
      return out;
    });
    this.tVol = slot(this.volRT[0].texture); this.volPx = vec2(1 / this.volRT[0].width, 1 / this.volRT[0].height);
  }

  buildComposite() {
    const u = this.u, F = this.F;
    this.pComp = this.P('composite', st => {
      const c0 = C(this.tC.sample(st).level(0)), col = vec3(c0.rgb).toVar();
      if (this.full) {
        const z = C(this.zAt(st));
        If(z.lessThan(u.nf.y.mul(0.99)), () => {
          const g = C(this.tN.sample(st).level(0)), cls = C(this.tV.sample(st).level(0).w);
          const skin = cls.greaterThan(0.5).and(cls.lessThan(1.5));
          let D = null, alb = null;
          if (this.tAlb) { D = C(this.tAlb.sample(st).level(0)); alb = C(D.rgb.mul(D.rgb)); }
          if (this.tSSS && !this.o.debug) If(D.w.greaterThan(0.004), () => { col.assign(max(col.add(this.tSSS.sample(st).level(0).rgb.sub(this.tS.sample(st).level(0).rgb).mul(alb)), vec3(0))); });
          const amb = c0.a;
          let ao = vec2(1, 1);
          if (this.tAO) {
            // depth-aware upsample
            const px = vec2(1 / this.aoRT.width, 1 / this.aoRT.height), acc = vec2(0).toVar(), ws = float(1e-5).toVar();
            for (const [x, y] of [[-0.5, -0.5], [0.5, -0.5], [-0.5, 0.5], [0.5, 0.5]]) { const s = C(this.tAO.sample(st.add(px.mul(vec2(x, y)))).level(0)), w = C(exp(abs(s.z.sub(z)).div(z.mul(0.03).add(0.004)).negate()).add(1e-3)); acc.addAssign(s.xy.mul(w)); ws.addAssign(w); }
            ao = C(acc.div(ws));
          }
          const gi = this.tGI ? C(upsampleGI(this, st, z)) : null;
          if (!this.o.debug && (this.tAO || gi)) {
            const before = C(col.mul(amb));
            let vis = vec3(amb.mul(ao.x.oneMinus()).mul(0.9).oneMinus());
            // occluded skin keeps its red; hair cards carry their own occlusion
            vis = select(skin, mix(vis, vec3(1), vec3(0.45, 0.15, 0.1)), select(cls.greaterThan(1.5).and(cls.lessThan(2.5)), mix(vis, vec3(1), 0.6), vis));
            const cs = C(g.w.mul(ao.y.oneMinus()));
            const shade = select(skin, vec3(cs).mul(vec3(0.6, 0.85, 0.95)), vec3(cs));
            col.mulAssign(vis.sub(shade).clamp(vec3(0), vec3(1)));
            if (gi) {
              const A = alb || C(col.div(max(kitLuma(col), 1e-3)).mul(0.3).clamp(vec3(0), vec3(0.7)));
              const k = C(u.fx.w.mul(u.giK.x));
              // gathered light stands in for the part of the ambient term those surfaces hide
              const hidden = before.mul(gi.w.oneMinus()).mul(u.giK.y).mul(ao.x);
              col.assign(max(col.add(A.mul(gi.rgb).mul(k).mul(mix(float(1), ao.x, 0.6))).sub(hidden.mul(k.min(1))), vec3(0)));
            }
          }
          if (this.o.debug === 'ao' && this.tAO) col.assign(vec3(ao.x.mul(ao.y)).div(u.exposure));
          if (this.o.debug === 'gi' && gi) col.assign(gi.rgb);
          if (!this.o.debug && this.tSSR) {
            const s = C(this.tS.sample(st).level(0));
            If(cls.lessThan(0.5), () => {
              const r = C(this.tSSR.sample(st).level(g.z.mul(7)));
              const k = C(u.fx.z), wsum = max(kitLuma(s.rgb), 1e-4);
              const old = s.rgb.mul(s.a.div(wsum));
              col.assign(max(col.sub(old.mul(r.a).mul(k)).add(s.rgb.mul(r.rgb).mul(k)), vec3(0)));
            });
          }
        });
        if (this.o.debug === 'velocity') col.assign(vec3(this.tV.sample(st).xy.mul(20).add(0.5), 0.5).div(u.exposure));
      }
      if (this.tVol && !this.o.debug) {   // depth-aware upsample
        const z = C(this.zAt(st)), q = C(st.div(this.volPx).sub(0.5)), f = C(fract(q)), base = C(floor(q).add(0.5).mul(this.volPx)), acc = vec4(0).toVar(), ws = float(0).toVar();
        for (const [x, y] of [[0, 0], [1, 0], [0, 1], [1, 1]]) {
          const p = C(base.add(this.volPx.mul(vec2(x, y))));
          const w = C((x ? f.x : f.x.oneMinus()).mul(y ? f.y : f.y.oneMinus()).add(0.01).div(abs(this.zAt(p).sub(z)).div(z).mul(4).add(0.01)));
          acc.addAssign(this.tVol.sample(p).level(0).mul(w)); ws.addAssign(w);
        }
        acc.divAssign(ws); col.assign(col.mul(acc.a.oneMinus()).add(acc.rgb));
      }
      return vec4(safe(col), 1);
    });
  }

  // ---------- TAA / TAAU ----------
  buildTAA(cur) {
    const u = this.u, up = this.ow !== this.w || this.oh !== this.h, W = up ? this.ow : this.w, H = up ? this.oh : this.h;
    this.taaRT = [this.T(W, H, { name: 'taa0' }), this.T(W, H, { name: 'taa1' })]; this.taaIdx = 0; this.taaUp = up;
    this.taaPrev = slot(this.taaRT[1].texture);
    const tm = c => c.mul(u.exposure).div(kitLuma(c.mul(u.exposure)).add(1)), itm = c => c.div(max(kitLuma(c).oneMinus(), 1e-3)).div(u.exposure);
    const ycc = c => vec3(dot(c, vec3(0.25, 0.5, 0.25)), dot(c, vec3(0.5, 0, -0.5)), dot(c, vec3(-0.25, 0.5, -0.25)));
    const rgb = c => vec3(c.x.add(c.y).sub(c.z), c.x.add(c.z), c.x.sub(c.y).sub(c.z));
    this.pTAA = this.P('taa', st => {
      const px = u.size.zw, base = up ? C(st.mul(u.size.xy).floor().add(0.5).mul(px)) : st;
      const m1 = vec3(0).toVar(), m2 = vec3(0).toVar(), c = C(ycc(tm(cur.sample(up ? base : st).level(0).rgb)));
      const zmin = float(1e9).toVar(), best = vec2(base).toVar();
      for (let y = -1; y <= 1; y++) for (let x = -1; x <= 1; x++) {
        const q = base.add(px.mul(vec2(x, y))), s = x || y ? C(ycc(tm(cur.sample(q).level(0).rgb))) : c;
        m1.addAssign(s); m2.addAssign(s.mul(s));
        if (!x || !y || x === y) { const z = C(this.zAt(q)); If(z.lessThan(zmin), () => { zmin.assign(z); best.assign(q); }); }
      }
      const vel = C(this.tV.sample(best).level(0).xy.mul(vec2(0.5, -0.5)));
      // background has no velocity: derive it from the camera
      const v2 = vec2(vel).toVar();
      If(zmin.greaterThan(u.nf.y.mul(0.99)), () => { const wp = this.worldPos(this.viewPos(best, zmin)), pc = C(u.prevViewProj.mul(vec4(wp, 1))); v2.assign(best.sub(pc.xy.div(pc.w).mul(vec2(0.5, -0.5)).add(0.5))); });
      const hst = C(st.sub(v2));
      // 5-tap Catmull-Rom history fetch
      const osz = vec2(W, H), sp = C(hst.mul(osz)), tc = C(sp.sub(0.5).floor().add(0.5)), f = C(sp.sub(tc));
      const w0 = f.mul(f.mul(f.mul(-0.5).add(1)).sub(0.5)), w1 = f.mul(f).mul(f.mul(1.5).sub(2.5)).add(1), w2 = f.mul(f.mul(f.mul(-1.5).add(2)).add(0.5)), w3 = f.mul(f).mul(f.mul(0.5).sub(0.5));
      const w12 = C(w1.add(w2)), t0 = C(tc.sub(1).div(osz)), t3 = C(tc.add(2).div(osz)), t12 = C(tc.add(w2.div(w12)).div(osz));
      const tap = (x, y, w) => this.taaPrev.sample(vec2(x, y)).level(0).rgb.mul(w);
      const hist = tap(t12.x, t0.y, w12.x.mul(w0.y)).add(tap(t0.x, t12.y, w0.x.mul(w12.y))).add(tap(t12.x, t12.y, w12.x.mul(w12.y))).add(tap(t3.x, t12.y, w3.x.mul(w12.y))).add(tap(t12.x, t3.y, w12.x.mul(w3.y)))
        .div(w12.x.mul(w0.y).add(w0.x.mul(w12.y)).add(w12.x.mul(w12.y)).add(w3.x.mul(w12.y)).add(w12.x.mul(w3.y)));
      const h = C(ycc(tm(max(hist, vec3(0)))));
      const mean = C(m1.div(9)), sd = C(sqrt(max(m2.div(9).sub(mean.mul(mean)), vec3(0))));
      const speed = C(v2.mul(osz).length()), gam = mix(float(1.5), float(1.0), speed.div(8).saturate()).add(u.still);
      const ext = C(sd.mul(gam).add(0.002)), d = C(h.sub(mean)), q = C(abs(d.div(ext))), mq = max(q.x, max(q.y, q.z));
      const hc = mean.add(d.div(max(mq, 1)));
      let k = max(mix(u.taaK, float(0.25), speed.div(30).saturate()), this.tV.sample(base).level(0).z.saturate().mul(0.9));
      let cc = c;
      if (up) {   // weight by distance between this output pixel and the jittered input sample
        const off = st.sub(base).mul(u.size.xy).add(u.jit.mul(vec2(0.5, -0.5)).mul(u.size.xy));
        k = k.mul(exp(dot(off, off).mul(-2.5))).mul(1.6).clamp(0.02, 1);
      }
      const bad = hst.x.lessThan(0).or(hst.x.greaterThan(1)).or(hst.y.lessThan(0)).or(hst.y.greaterThan(1)).or(u.reset.greaterThan(0.5));
      if (up) cc = C(select(bad, ycc(tm(cur.sample(st).level(0).rgb)), c));
      return vec4(safe(itm(max(rgb(mix(hc, cc, select(bad, float(1), k))), vec3(0)))), 1);
    });
    this.tTAA = slot(this.taaRT[0].texture);
    return this.tTAA;
  }

  // ---------- post ----------
  buildPost(cur) {
    const u = this.u, F = this.F, W = this.taaUp ? this.ow : this.w, H = this.taaUp ? this.oh : this.h, px = vec2(1 / W, 1 / H);
    this.pw = W; this.ph = H;
    const runCustom = (stage, src) => {
      for (const c of this.custom.filter(c => c.stage === stage && c.enabled).sort((a, b) => a.order - b.order)) {
        const rt = this.T(W, H, { name: 'custom' }), input = src;
        c.pass = this.P('custom', st => vec4(max(vec3(c.tsl({ color: input.sample(st).level(0).rgb, uv: st, texel: px, sample: q => input.sample(q).level(0).rgb, depth: q => this.zAt(q), k: this.o.lib, u: c.uniforms })), vec3(0)), 1));
        c.rt = rt; src = texture(rt.texture);
      }
      return src;
    };
    cur = runCustom('hdr', cur);
    // metering: log2 luminance
    const msrc = cur;
    this.pMeter = this.P('meter', st => {
      const acc = float(0).toVar();
      for (let i = 0; i < 16; i++) acc.addAssign(log2(kitLuma(safe(msrc.sample(st.add(vec2(((i & 3) - 1.5) * 0.25 / TUNE.meterW, ((i >> 2) - 1.5) * 0.25 / TUNE.meterH))).level(0).rgb)).clamp(0.0002, 200)));
      return vec4(acc.div(16), 0, 0, 1);
    });

    if (F.motionBlur && this.tV) {
      const n = F.motionBlur | 0, src = cur; this.mbRT = this.T(W, H, { name: 'mb' });
      this.pMB = this.P('motion blur', st => {
        const z = C(this.zAt(st)), v0 = C(this.tV.sample(st).level(0).xy.mul(vec2(0.5, -0.5)).mul(u.mb)), l = C(v0.mul(vec2(W / H, 1)).length()), mx = TUNE.motionBlurMaxPx / 1080;
        const v = C(v0.mul(min(float(1), float(mx).div(max(l, 1e-6))))), acc = vec3(0).toVar(), ws = float(0).toVar(), j = this.noise().sub(0.5);
        for (let i = 0; i < n; i++) { const q = C(st.add(v.mul(j.add(i + 0.5).div(n).sub(0.5)))), w = C(select(this.zAt(q).lessThan(z.mul(0.85)), float(0.25), float(1))); acc.addAssign(min(src.sample(q).level(0).rgb, vec3(32)).mul(w)); ws.addAssign(w); }
        return vec4(select(l.lessThan(0.0008), src.sample(st).level(0).rgb, acc.div(ws)), 1);
      });
      this.mbSrc = src; cur = slot(this.hdr.texture); this.afterMB = cur;
    }
    if (F.dof) {
      const n = F.dof | 0, src = cur;
      this.dofA = this.T(W / 2, H / 2, { name: 'dofA' }); this.dofB = this.T(W / 2, H / 2, { name: 'dofB' }); this.dofOut = this.T(W, H, { name: 'dofOut' });
      const hp = vec2(1 / this.dofA.width, 1 / this.dofA.height);
      // circle of confusion in half-resolution pixels, negative in front of focus
      const coc = z => u.dof.y.mul(u.dof.x.div(max(z, 0.05)).oneMinus()).clamp(u.dof.z.negate(), u.dof.z);
      this.pDofP = this.P('dof prep', st => {
        const s = vec3(0).toVar(), lo = float(1e3).toVar(), sum = float(0).toVar();
        for (let i = 0; i < 4; i++) { const q = C(st.add(px.mul(vec2((i & 1) - 0.5, (i >> 1) - 0.5)))); s.addAssign(min(src.sample(q).level(0).rgb.mul(u.exposure), vec3(24))); const k = C(coc(this.zAt(q))); lo.assign(min(lo, k)); sum.addAssign(k); }
        return vec4(s.mul(0.25).div(u.exposure), select(lo.lessThan(-0.5), lo, sum.mul(0.25)));
      });
      const A = texture(this.dofA.texture), B = texture(this.dofB.texture);
      this.pDof = this.P('dof', st => {
        const c = C(A.sample(st).level(0)), cc = c.a, R = u.dof.z, acc = vec3(c.rgb).toVar(), w = float(1).toVar(), near = float(0).toVar(), rot = C(ign(screenCoordinate.xy).mul(6.2831));
        Loop({ start: int(0), end: int(n), name: 'di' }, ({ di }) => {
          const r = C(float(di).add(0.5).div(n).sqrt().mul(R)), a = float(di).mul(2.39996323).add(rot);
          const s = C(A.sample(st.add(vec2(cos(a), sin(a)).mul(r).mul(hp))).level(0)), sc = select(s.a.greaterThan(cc), min(s.a, abs(cc).mul(2)), s.a);
          const m = C(smoothstep(r.sub(0.75), r.add(0.75), abs(sc)));
          acc.addAssign(mix(acc.div(w), s.rgb, m)); w.addAssign(1); If(s.a.lessThan(-0.5), () => { near.addAssign(m); });
        });
        return vec4(acc.div(w), max(smoothstep(0.4, 1.6, abs(cc)), near.div(n).mul(2.5).saturate()));
      });
      this.pDofC = this.P('dof mix', st => {
        const b = C([[1, 1], [-1, -1], [1, -1], [-1, 1]].map(([x, y]) => B.sample(st.add(hp.mul(vec2(x * 0.5, y * 0.5)))).level(0)).reduce((p, q) => p.add(q)).mul(0.25));
        const k = C(abs(coc(this.zAt(st))));
        return vec4(mix(src.sample(st).level(0).rgb, b.rgb, max(smoothstep(0.4, 1.6, k), b.a.mul(step(k, 1.6)).mul(smoothstep(0.3, 1, b.a)))), 1);
      });
      this.dofSrc = src; cur = slot(this.hdr.texture); this.afterDof = cur;
    }
    this.final = cur;

    // 13-tap downsample
    const down13 = (s, st, t, first) => {
      const S = (x, y) => C(s.sample(st.add(t.mul(vec2(x, y)))).level(0).rgb);
      const a = S(-2, 2), b = S(0, 2), c = S(2, 2), d = S(-2, 0), e = S(0, 0), f = S(2, 0), g = S(-2, -2), h = S(0, -2), i = S(2, -2), j = S(-1, 1), k = S(1, 1), l = S(-1, -1), m = S(1, -1);
      if (!first) return e.mul(0.125).add(a.add(c).add(g).add(i).mul(0.03125)).add(b.add(d).add(f).add(h).mul(0.0625)).add(j.add(k).add(l).add(m).mul(0.125));
      const acc = vec3(0).toVar(), ws = float(0).toVar();
      for (const [q, wt] of [[[j, k, l, m], 0.5], [[a, b, d, e], 0.125], [[b, c, e, f], 0.125], [[d, e, g, h], 0.125], [[e, f, h, i], 0.125]]) {
        const v = C(safe(q[0].add(q[1]).add(q[2]).add(q[3]).mul(0.25)).mul(u.exposure)), w = C(kitLuma(v).add(1).reciprocal().mul(wt)); acc.addAssign(v.mul(w)); ws.addAssign(w);
      }
      const o = C(min(acc.div(ws), vec3(48))), br = C(max(o.r, max(o.g, o.b))), kn = TUNE.bloomKnee, rq = C(br.sub(u.bloom.y).add(kn).clamp(0, 2 * kn));
      // a small share of all light scatters in the lens, as in a real one
      return o.mul(max(rq.mul(rq).div(4 * kn + 1e-4), br.sub(u.bloom.y)).div(max(br, 1e-4))).add(o.mul(0.12));
    };
    const levels = F.bloom | 0;
    if (levels > 0) {
      this.bloomRT = []; this.bloomUp = []; this.pDown = []; this.pUp = [];
      let src = cur, sw = W, sh = H;
      for (let i = 0; i < levels; i++) {
        const rt = this.T(Math.max(1, W >> (i + 1)), Math.max(1, H >> (i + 1)), { name: 'bloom' + i }), s = src, t = vec2(1 / sw, 1 / sh);
        this.bloomRT.push(rt); this.pDown.push(this.P('bloom down', st => vec4(down13(s, st, t, i === 0), 1)));
        src = texture(rt.texture); sw = rt.width; sh = rt.height;
      }
      for (let i = levels - 2; i >= 0; i--) {
        const lo = src, hi = texture(this.bloomRT[i].texture), rt = this.T(this.bloomRT[i].width, this.bloomRT[i].height, { name: 'bloomUp' + i }), t = vec2(1 / sw, 1 / sh);
        this.bloomUp.push(rt);
        this.pUp.push(this.P('bloom up', st => {
          const tp = (x, y) => lo.sample(st.add(t.mul(vec2(x, y)))).level(0).rgb;
          const b = tp(0, 0).mul(4).add(tp(1, 0).add(tp(-1, 0)).add(tp(0, 1)).add(tp(0, -1)).mul(2)).add(tp(1, 1).add(tp(-1, 1)).add(tp(1, -1)).add(tp(-1, -1))).div(16);
          return vec4(mix(hi.sample(st).level(0).rgb, b, u.bloom.z), 1);
        }));
        src = texture(rt.texture); sw = rt.width; sh = rt.height;
      }
      this.tBloom = src;
    }
    // full-screen blur channel
    this.blurA = this.T(W / 4, H / 4, { name: 'blurA' }); this.blurB = this.T(W / 8, H / 8, { name: 'blurB' });
    { const s = cur, a = texture(this.blurA.texture), t = vec2(1 / this.blurA.width, 1 / this.blurA.height);
      this.pBlurA = this.P('blur', st => vec4(down13(s, st, px.mul(1.5), false), 1)); this.pBlurB = this.P('blur2', st => vec4(down13(a, st, t, false), 1)); }
    const tBlur = texture(this.blurB.texture);

    const lut = texture3D(this.lut), src = cur, asp = W / H;
    const tone = c => { const e = log2(max(c, vec3(1e-6))).sub(LOG_MIN).div(LOG_MAX - LOG_MIN).saturate(); return lut.sample(e.mul((LUT_SIZE - 1) / LUT_SIZE).add(0.5 / LUT_SIZE)).level(0).rgb; };
    const ldrCustom = this.custom.some(c => c.stage === 'ldr' && c.enabled);
    this.pFinal = this.P('final', st0 => {
      const st = vec2(st0).toVar(), cc = C(st0.sub(0.5)), time = u.misc2.z, glitch = u.misc3.x, S = q => safe(src.sample(q).level(0).rgb);
      If(u.misc.z.greaterThan(0), () => { st.assign(cc.mul(u.misc.z.mul(0.3).mul(dot(cc, cc)).oneMinus()).add(0.5).add(vec2(sin(st.y.mul(30).add(time.mul(6))), cos(st.x.mul(24).add(time.mul(5)))).mul(u.misc.z.mul(0.004)))); });
      for (const w of u.waves) If(w.w.notEqual(0), () => {
        const d = C(st.sub(w.xy).mul(vec2(asp, 1))), r = C(d.length()), x = C(r.sub(w.z).div(w.z.mul(0.15).add(0.03)));
        st.subAssign(d.div(max(r, 1e-4)).div(vec2(asp, 1)).mul(exp(x.mul(x).negate()).mul(w.w).mul(0.03)));
      });
      If(u.misc2.w.greaterThan(0), () => { st.addAssign(vec2(sin(st.y.mul(90).add(time.mul(9)).add(sin(st.x.mul(40)))), cos(st.x.mul(70).add(time.mul(7)))).mul(u.misc2.w.mul(0.0025))); });
      If(glitch.greaterThan(0), () => { const row = C(floor(st.y.mul(24))), t = C(floor(time.mul(18))); If(hash2(vec2(row, t)).lessThan(glitch.mul(0.4)), () => { st.addAssign(vec2(hash2(vec2(t, row)).sub(0.5).mul(0.12).mul(glitch), 0)); }); });
      If(u.misc2.y.greaterThan(0), () => {
        const g = C(st.mul(vec2(asp * 14, 14))), id = C(floor(g)), f = C(fract(g).sub(0.5).sub(vec2(hash2(id.add(3.1)), hash2(id.add(7.7))).sub(0.5).mul(0.5)));
        st.subAssign(f.mul(smoothstep(0.05, 0.22, f.length()).oneMinus().mul(step(u.misc2.y.mul(0.6).oneMinus(), hash2(id))).mul(0.03)));
      });
      const c = vec3(S(st)).toVar();
      const sharpen = () => {   // contrast-adaptive sharpening in a compressed range
        const T = v => { const x = v.mul(u.exposure); return x.div(x.add(1)); };
        const c1 = C(T(c)), [N, So, E, We] = [[0, 1], [0, -1], [1, 0], [-1, 0]].map(([x, y]) => C(T(S(st.add(px.mul(vec2(x, y)))))));
        const mn = C(min(c1, min(min(N, So), min(E, We)))), mx = C(max(c1, max(max(N, So), max(E, We))));
        const wt = C(sqrt(min(mn, mx.oneMinus()).div(max(mx, vec3(1e-4))).saturate()).mul(u.grade.z.mul(-0.2)));
        const r = C(c1.add(N.add(So).add(E).add(We).mul(wt)).div(wt.mul(4).add(1)).clamp(0, 0.999));
        c.assign(r.div(r.oneMinus()).div(u.exposure));
      };
      const ca = If(u.grade.w.add(glitch).greaterThan(0), () => { const o = C(cc.mul(u.grade.w.mul(0.012)).add(vec2(glitch.mul(0.01), 0))); c.assign(vec3(S(st.add(o)).r, c.g, S(st.sub(o)).b)); });
      if (F.aa === 'taa') ca.ElseIf(u.grade.z.greaterThan(0), sharpen);
      If(u.misc.y.greaterThan(0), () => { c.assign(mix(c, tBlur.sample(st).level(0).rgb, u.misc.y)); });
      c.mulAssign(u.exposure);
      if (this.tBloom) c.addAssign(this.tBloom.sample(st).level(0).rgb.mul(u.bloom.x));
      const rr = C(cc.mul(vec2(1 + (asp - 1) * 0.5, 1)).length().mul(1.25));
      c.mulAssign(u.grade.x.saturate().mul(smoothstep(0.35, 1.25, rr)).mul(0.85).oneMinus());
      c.addAssign(u.flash.rgb.mul(u.flash.a));
      const o = vec3(tone(c)).toVar();
      o.assign(mix(o, vec3(kitLuma(o)), u.misc.x));
      o.assign(mix(o, o.mul(u.tint.rgb).mul(1.6), u.tint.a));
      If(u.damage.a.greaterThan(0), () => { const m = C(smoothstep(0.35, 1.1, rr).mul(u.damage.a)); o.assign(mix(o.mul(m.mul(0.3).oneMinus()), u.damage.rgb, m.mul(0.75))); });
      If(u.misc2.x.greaterThan(0), () => { const n = hash2(floor(st.mul(180))).mul(0.15), fr = u.misc2.x; o.assign(mix(o, vec3(0.82, 0.9, 1), smoothstep(fr.oneMinus().add(0.1), fr.mul(0.6).negate().add(1.4), rr.add(n)).mul(fr).clamp(0, 0.85))); });
      const fc = screenCoordinate.xy, gn = hash2(fc.add(fract(time.mul(7.13)).mul(431))).add(hash2(fc.mul(1.7).add(fract(time.mul(3.1)).mul(173)))).sub(1);
      o.addAssign(gn.mul(u.grade.y.mul(abs(kitLuma(o).mul(2).sub(1)).mul(0.7).oneMinus()).add(1 / 255)));
      o.assign(mix(o, u.fade.rgb, u.fade.a));
      If(u.misc.w.greaterThan(0).and(abs(cc.y).greaterThan(u.misc.w.mul(0.12).negate().add(0.5))), () => { o.assign(vec3(0)); });
      return vec4(o.saturate(), 1);
    });
    this.ldrRT = null; this.pBlit = null;
    if (ldrCustom || F.aa === 'fxaa') {
      this.ldrRT = this.T(W, H, { name: 'ldr', type: THREE.UnsignedByteType });
      const outc = runCustom('ldr', texture(this.ldrRT.texture));
      if (F.aa === 'fxaa') this.pBlit = this.P('fxaa', st => {
        const T = q => outc.sample(q).level(0).rgb, L = (x, y) => C(kitLuma(T(st.add(px.mul(vec2(x, y))))));
        const m = C(T(st)), a = L(-1, -1), b = L(1, -1), c = L(-1, 1), d = L(1, 1), e = C(kitLuma(m)), res = vec3(m).toVar();
        const lo = C(min(e, min(min(a, b), min(c, d)))), hi = C(max(e, max(max(a, b), max(c, d))));
        If(hi.sub(lo).greaterThanEqual(max(0.03, hi.mul(0.1))), () => {
          const d0 = C(vec2(a.add(b).sub(c.add(d)).negate(), a.add(c).sub(b.add(d)))), red = max(a.add(b).add(c).add(d).mul(0.03125), 1 / 128);
          const dd = C(d0.div(min(abs(d0.x), abs(d0.y)).add(red)).clamp(-8, 8).mul(px));
          const A = C(T(st.sub(dd.div(6))).add(T(st.add(dd.div(6)))).mul(0.5)), B = C(A.mul(0.5).add(T(st.sub(dd.mul(0.5))).add(T(st.add(dd.mul(0.5)))).mul(0.25))), lb = C(kitLuma(B));
          res.assign(select(lb.lessThan(lo).or(lb.greaterThan(hi)), A, B));
        });
        return vec4(res, 1);
      });
      else this.pBlit = this.P('blit', st => vec4(outc.sample(st).rgb, 1));
    }
  }

  // ---------- per frame ----------
  setCamera(cam, shake = null, still = false) {
    const u = this.u;
    if (this.history > 0) u.prevViewProj.value.copy(u.viewProj.value);
    this.proj0 = (this.proj0 || new THREE.Matrix4()).copy(cam.projectionMatrix);
    u.viewProj.value.multiplyMatrices(cam.projectionMatrix, cam.matrixWorldInverse);
    if (this.history === 0) u.prevViewProj.value.copy(u.viewProj.value);
    let jx = 0, jy = 0;
    if (this.F.aa === 'taa') { const j = JITTER[this.jitter++ % JITTER.length]; jx = 2 * j[0] / this.w; jy = 2 * j[1] / this.h; }
    if (shake) { jx += shake[0]; jy += shake[1]; }
    if (jx || jy) { cam.projectionMatrix.elements[8] -= jx; cam.projectionMatrix.elements[9] -= jy; cam.projectionMatrixInverse.copy(cam.projectionMatrix).invert(); }
    u.still.value = still && this.history > 0 && u.prevViewProj.value.equals(u.viewProj.value) ? 1 : 0;
    u.jit.value.set(jx, jy); u.off.value.set(-cam.projectionMatrix.elements[8], -cam.projectionMatrix.elements[9]);
    u.proj.value.copy(cam.projectionMatrix); u.invProj.value.copy(cam.projectionMatrixInverse);
    u.view.value.copy(cam.matrixWorldInverse); u.invView.value.copy(cam.matrixWorld);
    const e = cam.projectionMatrix.elements; u.nf.value.set(cam.near, cam.far, e[0], e[5]);
    u.reset.value = this.history === 0 ? 1 : 0;
    u.taaK.value = Math.max(TUNE.taaBlend, 1 / (this.history + 1));
    u.frame.value = this.F.aa === 'taa' ? this.jitter % 64 : 0;
  }
  restoreCamera(cam) { cam.projectionMatrix.copy(this.proj0); cam.projectionMatrixInverse.copy(this.proj0).invert(); }

  // draw(kind) renders scene geometry: 'opaque' | 'all' | 'transparent'
  render(draw, out, { transparent = true, needCopy = false, vol = false, dof = false, mb = false, bloom = true, blur = false, occ = true } = {}) {
    const r = this.r;
    r.setMRT(this.full ? this.mrt : null); r.setRenderTarget(this.g); r.autoClear = true;
    draw('opaque');
    r.setMRT(null);
    this.pZ.render(r, this.zRT);
    if (this.pAO) {
      if (occ) { this.pAO.render(r, this.aoRT); this.pAOB.render(r, this.aoRT2); this.occOn = true; }
      else if (this.occOn !== false) { const cc = r.getClearColor(new THREE.Color()), ca = r.getClearAlpha(); r.setRenderTarget(this.aoRT2); r.setClearColor(0xffffff, 1); r.clear(); r.setClearColor(cc, ca); this.occOn = false; }
    }
    if (this.pGI) renderGI(this, r);
    if (this.pSSS) this.pSSS.render(r, this.sssRT);
    if (this.pSSR) this.pSSR.render(r, this.ssrRT);
    if (this.pVol) {
      const a = this.volRT[this.volIdx], b = this.volRT[1 - this.volIdx];
      this.volPrev.value = b.texture; this.tVol.value = a.texture;
      if (vol) { this.pVol.render(r, a); this.volOn = true; this.volIdx = 1 - this.volIdx; }
      else if (this.volOn !== false) { for (const t of this.volRT) { r.setRenderTarget(t); r.setClearColor(0x000000, 0); r.clear(); } r.setClearColor(0x000000, 1); this.volOn = false; }
    }
    this.pComp.render(r, this.hdr);
    if (transparent) {
      if (needCopy) this.pCopy.render(r, this.copyRT);
      r.setRenderTarget(this.hdr); r.autoClear = false; draw('transparent'); r.autoClear = true;
    }
    if (this.pTAA) {
      const a = this.taaRT[this.taaIdx], b = this.taaRT[1 - this.taaIdx];
      this.taaPrev.value = b.texture; this.pTAA.render(r, a); this.tTAA.value = a.texture; this.taaIdx = 1 - this.taaIdx;
    }
    for (const c of this.customSorted('hdr')) c.pass.render(r, c.rt);
    this.pMeter.render(r, this.meterRT);
    if (this.pMB) { if (mb) { this.pMB.render(r, this.mbRT); this.afterMB.value = this.mbRT.texture; } else this.afterMB.value = this.mbSrc.value; }
    if (this.pDof) { if (dof) { this.pDofP.render(r, this.dofA); this.pDof.render(r, this.dofB); this.pDofC.render(r, this.dofOut); this.afterDof.value = this.dofOut.texture; } else this.afterDof.value = this.dofSrc.value; }
    if (blur) { this.pBlurA.render(r, this.blurA); this.pBlurB.render(r, this.blurB); }
    if (this.pDown) { if (bloom) { this.pDown.forEach((p, i) => p.render(r, this.bloomRT[i])); this.pUp.forEach((p, i) => p.render(r, this.bloomUp[i])); } }
    this.out = out;
    this.finish(out);
    this.history++;
  }
  finish(out) {
    const r = this.r;
    if (this.ldrRT) { this.pFinal.render(r, this.ldrRT); for (const c of this.customSorted('ldr')) c.pass.render(r, c.rt); this.pBlit.render(r, out); }
    else this.pFinal.render(r, out);
  }
  customSorted(stage) { return this.custom.filter(c => c.stage === stage && c.enabled && c.pass).sort((a, b) => a.order - b.order); }

  async readMeter() {
    const px = await this.r.readRenderTargetPixelsAsync(this.meterRT, 0, 0, TUNE.meterW, TUNE.meterH);
    for (let i = 0; i < this.meterData.length; i++) this.meterData[i] = px instanceof Uint16Array ? fromHalf(px[i * 4]) : px[i * 4];
    return this.meterData;
  }
  setGrade(g) { const k = gradeKey(g); if (k === this.lutKey) return; this.lutKey = k; this.lut.image.data.set(buildLUT(g)); this.lut.needsUpdate = true; }
  cut() { this.history = 0; this.jitter = 0; }
  bytes() { let b = 0; for (const t of this.targets) b += t.width * t.height * 8 * t.textures.length * (t.texture.generateMipmaps ? 1.33 : 1) + (t.depthBuffer ? t.width * t.height * 4 : 0); return b; }
  release() {
    for (const p of this.passes) p.dispose(); for (const t of this.targets) t.dispose();
    this.passes = []; this.targets = [];
    for (const k of ['g', 'pAO', 'tAO', 'pSSR', 'tSSR', 'pVol', 'tVol', 'pGI', 'tGI', 'pSSS', 'tSSS', 'tAlb', 'pTAA', 'tTAA', 'pDof', 'pMB', 'pDown', 'tBloom', 'tV', 'tN', 'tS']) this[k] = null;
    this.volOn = this.occOn = undefined; this.taaUp = false; for (const c of this.custom) c.pass = null;
  }
  rebuild() { this.release(); }
  dispose() { this.release(); this.meterRT.dispose(); this.lut.dispose(); this.noiseTex?.dispose(); }
}
