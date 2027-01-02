// The frame: G-buffer, screen-space lighting, volumetrics, transparency, temporal AA and post.
import * as THREE from '../three.gpu.js';
import { If, Loop, Break, float, int, vec2, vec3, vec4, mix, max, min, dot, exp, exp2, log2, abs, sin, cos, sqrt, smoothstep, select, texture, texture3D, uniform, screenCoordinate, unpackOctahedralToNormal, fract } from '../tsl.js';
import { target, Pass, slot, tex3D, fromHalf } from './gfx.js';
import { gbufferMRT } from './material.js';
import { kitLuma, ign, hash2, noise2, kitValueNoise } from './tsl-kit.js';
import { TUNE } from './tuning.js';
import { F_BASE, VOL_STRIDE, LIGHT_STRIDE } from './scene-gpu.js';
import { LUT_SIZE, LOG_MIN, LOG_MAX } from './shared/index.js';

const U = v => uniform(v), U2 = () => uniform(new THREE.Vector2()), U3 = (x = 0, y = 0, z = 0) => uniform(new THREE.Vector3(x, y, z)), U4 = (x = 0, y = 0, z = 0, w = 0) => uniform(new THREE.Vector4(x, y, z, w)), UM = () => uniform(new THREE.Matrix4());
const C = n => n.toConst();
const halton = (i, b) => { let f = 1, r = 0; while (i > 0) { f /= b; r += f * (i % b); i = Math.floor(i / b); } return r; };
const JITTER = Array.from({ length: 16 }, (_, i) => [halton(i + 1, 2) - 0.5, halton(i + 1, 3) - 0.5]);
const safe = c => select(c.greaterThan(vec3(0)), min(c, vec3(6e4)), vec3(0));

export class Frame {
  constructor(owner) {
    this.o = owner; this.r = owner.r; this.G = owner.G; this.F = owner.F; this.S = owner.lib._shared;
    this.w = this.h = 0; this.passes = []; this.targets = []; this.history = 0; this.jitter = 0;
    this.u = {
      proj: UM(), invProj: UM(), view: UM(), invView: UM(), viewProj: UM(), prevViewProj: UM(),
      size: U4(1, 1, 1, 1), nf: U4(0.1, 1000, 1, 1), frame: U(0), reset: U(1), taaK: U(TUNE.taaBlend),
      fx: U4(1, 1, 1, 0),   // ao contact ssr ssgi
      vol: U4(), vol2: U4(), volColor: U3(1, 1, 1),   // density aniso sun lights | ambient noise dist falloff
      volH: U(0),
      exposure: U(1), bloom: U4(0.04, 1, 0.7, 0), dof: U4(10, 0, 0, 0), mb: U(0),
      grade: U4(0.15, 0.02, 0.3, 0),   // vignette grain sharpen aberration
      fade: U4(), flash: U4(), damage: U4(), tint: U4(), misc: U4(), misc2: U4(),   // desat blur distort letterbox | frost wet time debug
      jit: U2(),
    };
    this.lut = tex3D(new Uint8Array(LUT_SIZE ** 3 * 4), LUT_SIZE, LUT_SIZE, LUT_SIZE, THREE.UnsignedByteType);
    this.mrt = gbufferMRT();
    this.custom = [];
    this.meterRT = target(TUNE.meterW, TUNE.meterH, { name: 'meter' });
    this.metering = null; this.meterData = new Float32Array(TUNE.meterW * TUNE.meterH);
  }
  T(w, h, o) { const t = target(Math.max(1, Math.round(w)), Math.max(1, Math.round(h)), o); this.targets.push(t); return t; }
  P(name, f, o) { const p = new Pass(name, f, o); this.passes.push(p); return p; }

  // ---------- helpers bound to the current targets ----------
  linZ(d) { const n = this.u.nf.x, f = this.u.nf.y; return n.mul(f).div(max(f.sub(d.mul(f.sub(n))), 1e-6)); }
  viewPos(st, z) { return vec3(st.x.mul(2).sub(1).sub(this.u.jit.x).mul(z).div(this.u.nf.z), st.y.mul(-2).add(1).sub(this.u.jit.y).mul(z).div(this.u.nf.w), z.negate()); }
  toScreen(v) { const z = max(v.z.negate(), 1e-4); return vec2(v.x.mul(this.u.nf.z).div(z).add(this.u.jit.x).mul(0.5).add(0.5), v.y.mul(this.u.nf.w).div(z).add(this.u.jit.y).mul(-0.5).add(0.5)); }
  worldPos(v) { return this.u.invView.mul(vec4(v, 1)).xyz; }
  noise() { return ign(screenCoordinate.xy.add(this.u.frame.mul(5.588238))); }

  resize(w, h, ow, oh) {
    if (w === this.w && h === this.h && ow === this.ow && oh === this.oh && this.g) return;
    this.release(); this.w = w; this.h = h; this.ow = ow; this.oh = oh; this.history = 0;
    const F = this.F, u = this.u, full = !!(F.ao || F.ssr || F.contact || F.aa === 'taa');
    this.full = full;
    u.size.value.set(w, h, 1 / w, 1 / h);
    // G-buffer
    const g = this.g = this.T(w, h, { count: full ? 4 : 1, depth: true, name: 'output' });
    if (full) { g.textures[1].name = 'gN'; g.textures[2].name = 'gS'; g.textures[3].name = 'velocity'; g.textures[3].format = THREE.RGFormat; }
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
          const R = float(TUNE.aoRadiusM).mul(z.mul(0.04).add(0.8)).toConst(), rpx = min(R.mul(u.nf.w).mul(0.5).div(z), 0.12).toConst();
          for (let s = 0; s < slices; s++) {
            const phi = n0.add(s).div(slices).mul(Math.PI), dir = C(vec2(cos(phi), sin(phi)));
            const d3 = vec3(dir.x, dir.y.negate(), 0), ortho = C(d3.sub(V.mul(dot(d3, V)))), axis = C(ortho.cross(V).normalize());
            const pn = C(N.sub(axis.mul(dot(N, axis)))), pl = C(max(pn.length(), 1e-4));
            const cosN = C(dot(pn, V).div(pl).saturate()), sgn = dot(ortho, pn).sign(), nA = C(sgn.mul(cosN.acos()));
            const hz = [-1, 1].map(side => {
              const hc = float(-1).toVar();
              for (let i = 0; i < steps; i++) {
                const t = n1.add(i).div(steps), off = dir.mul(t.mul(t).mul(rpx).add(u.size.w.mul(1.5)).mul(side)).mul(vec2(u.size.y.div(u.size.x), 1));
                const q = C(st.add(off)), S = C(this.viewPos(q, this.zAt(q)).sub(P)), l = C(max(S.length(), 1e-4));
                const fall = l.div(R).oneMinus().mul(2.5).saturate();
                hc.assign(max(hc, mix(float(-1), dot(S, V).div(l), fall)));
              }
              return hc;
            });
            let h0 = hz[0].clamp(-1, 1).acos().negate(), h1 = hz[1].clamp(-1, 1).acos();
            h0 = C(nA.add(max(h0.sub(nA), -Math.PI / 2))); h1 = C(nA.add(min(h1.sub(nA), Math.PI / 2)));
            const sn = C(sin(nA)), arc = h => cosN.add(h.mul(2).mul(sn)).sub(cos(h.mul(2).sub(nA))).mul(0.25);
            vis.addAssign(pl.mul(arc(h0).add(arc(h1))));
          }
          vis.assign(vis.div(slices).saturate().pow(1.5 * TUNE.aoStrength));
        } else vis.assign(1);
        const cs = float(1).toVar();
        if (csteps) {
          const share = this.tN.sample(st).level(0).w;
          If(share.greaterThan(0.01).and(z.lessThan(40)), () => {
            const L = C(u.view.mul(vec4(this.G.u.sunDir, 0)).xyz), len = float(TUNE.contactLengthM).mul(z.mul(0.05).add(0.7));
            const o = C(P.add(N.mul(z.mul(0.002).add(0.005))));
            Loop({ start: int(0), end: int(csteps), name: 'cs' }, ({ cs: i }) => {
              const t = float(i).add(n1).div(csteps), q = C(o.add(L.mul(t.mul(len)))), s2 = C(this.toScreen(q));
              const dz = C(q.z.negate().sub(this.zAt(s2)));
              If(dz.greaterThan(z.mul(0.002).add(0.004)).and(dz.lessThan(z.mul(0.01).add(TUNE.contactThicknessM))).and(s2.x.greaterThan(0)).and(s2.x.lessThan(1)).and(s2.y.greaterThan(0)).and(s2.y.lessThan(1)), () => { cs.assign(t.mul(t)); Break(); });
            });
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
        const s = C(src.sample(st.add(px.mul(vec2(x, y)))).level(0)), w = C(exp(abs(s.z.sub(c.z)).div(c.z.mul(0.02).add(0.01)).negate()).mul(1 / (1 + x * x + y * y)));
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
  buildVol() {
    const [sc, steps] = this.F.vol, VOL_LIGHTS = steps > 16 ? 6 : 4, u = this.u, G = this.G, S = this.S, at = i => G.at(i);
    this.volRT = [this.T(this.w * sc, this.h * sc, { name: 'vol0' }), this.T(this.w * sc, this.h * sc, { name: 'vol1' })];
    this.volPrev = slot(this.volRT[1].texture); this.volIdx = 0;
    const hg = (mu, g) => { const g2 = g.mul(g); return g2.oneMinus().div(max(g2.add(1).sub(g.mul(mu).mul(2)), 1e-3).pow(1.5)).mul(1 / (4 * Math.PI)); };
    this.pVol = this.P('volumetric', st => {
      const z = C(this.zAt(st)), vp = C(this.viewPos(st, z)), wp = C(this.worldPos(vp)), cam = G.u.camPos;
      const ray = C(wp.sub(cam)), full = C(ray.length()), dir = C(ray.div(max(full, 1e-4))), len = C(min(full, u.vol2.z));
      const n0 = C(this.noise()), acc = vec3(0).toVar(), T = float(1).toVar();
      const g = u.vol.y, ph = C(mix(hg(dot(dir, G.u.sunDir), g), float(1 / (4 * Math.PI)), 0.3));
      const dt = C(len.div(steps)), amb = vec3(0).toVar(), ambAge = int(0).toVar();
      Loop({ start: int(0), end: int(steps), name: 'vi' }, ({ vi }) => {
        const t = float(vi).add(n0).mul(dt), P = C(cam.add(dir.mul(t)));
        const dens = u.vol.x.mul(exp(max(P.y.sub(u.volH), 0).mul(u.vol2.w).negate())).toVar(), alb = vec3(u.volColor).toVar(), emi = vec3(0).toVar(), shaft = vec3(0).toVar();
        If(u.vol2.y.greaterThan(0).and(dens.greaterThan(0)), () => { const q = P.mul(0.3).add(G.u.wind.mul(G.u.time).mul(0.15)); dens.mulAssign(mix(float(1), noise2(q.xz.add(q.y.mul(0.7))).mul(1.6).add(0.2), u.vol2.y)); });
        Loop({ start: int(0), end: G.u.volCount, name: 'fi' }, ({ fi }) => {
          const o = C(fi.mul(VOL_STRIDE).add(F_BASE)), a = C(at(o)), b = C(at(o.add(1))), c = C(at(o.add(2))), d = C(at(o.add(3))), e = C(at(o.add(4))), f = C(at(o.add(5)));
          If(a.w.lessThan(1.5), () => {   // 0 box, 1 sphere
            const q = C(P.sub(a.xyz).div(max(b.xyz, vec3(1e-3))));
            const r = select(a.w.lessThan(0.5), max(abs(q.x), max(abs(q.y), abs(q.z))), q.length());
            const w = smoothstep(b.w.oneMinus().min(0.999), 1, r).oneMinus().toVar();
            If(w.greaterThan(0).and(d.w.greaterThan(0)), () => { w.mulAssign(mix(float(1), kitValueNoise(P.mul(0.8).sub(e.xyz.mul(G.u.time))).mul(2), d.w)); });
            const dd = C(c.w.mul(w)); alb.assign(mix(alb, c.xyz, dd.div(max(dd.add(dens), 1e-5)))); dens.addAssign(dd); emi.addAssign(d.xyz.mul(w));
          }).Else(() => {   // 2 shaft: a origin, b axis*length, e right*halfwidth, f up*halfheight
            const q = C(P.sub(a.xyz)), L2 = max(dot(b.xyz, b.xyz), 1e-4), s = C(dot(q, b.xyz).div(L2));
            const x = dot(q, e.xyz).div(max(dot(e.xyz, e.xyz), 1e-6)), y = dot(q, f.xyz).div(max(dot(f.xyz, f.xyz), 1e-6));
            const r = select(f.w.greaterThan(0.5), vec2(x, y).length(), max(abs(x), abs(y)));
            const w = smoothstep(b.w.oneMinus().clamp(0, 0.99), 1, r).oneMinus().mul(smoothstep(0, 0.08, s)).mul(smoothstep(0.4, 1, s).oneMinus());
            shaft.addAssign(c.xyz.mul(w.mul(c.w)));
          });
        });
        acc.addAssign(emi.add(shaft).mul(dt).mul(T));
        If(dens.greaterThan(1e-6), () => {
          const L = vec3(0).toVar();
          If(ambAge.lessThanEqual(0), () => { amb.assign(S.irradiance(P, vec3(0)).mul(0.5 / Math.PI)); ambAge.assign(4); }); ambAge.subAssign(1);
          If(u.vol.z.greaterThan(0).and(kitLuma(G.u.sunColor).greaterThan(0)), () => {
            const sh = C(S.sunShadow1(P, vec3(0), float(0)));
            L.addAssign(G.u.sunColor.mul(mix(S.visibility(P).y, sh.x, sh.y)).mul(ph).mul(u.vol.z));
          });
          If(u.vol.w.greaterThan(0), () => {
            // lights are importance ordered; take a strided subset that changes per step and let TAA integrate
            const cl = C(G.clusterOf(P)), cnt = C(G.clusterCount(cl)), stride = max(cnt.add(VOL_LIGHTS - 1).div(VOL_LIGHTS), int(1)).toConst(), n = min(cnt, int(VOL_LIGHTS));
            const phase = int(n0.mul(7)).add(vi).mod(stride);
            Loop({ start: int(0), end: n, name: 'vl' }, ({ vl }) => {
              const li = C(G.clusterLight(cl, min(vl.mul(stride).add(phase), cnt.sub(1)))), li4 = C(S.lightIrr(li, P).mul(vec4(vec3(float(stride)), 1))), o = C(li.mul(LIGHT_STRIDE));
              const k = float(1).toVar(), f = C(at(o.add(4)));
              if (S.shadowsOn && G.shadows.localMax) If(f.w.greaterThanEqual(0).and(li4.x.add(li4.y).greaterThan(1e-3)), () => {
                const lp = C(at(o).xyz), ty = at(o.add(1)).w, cw = at(o.add(2)).w;
                k.assign(S.localShadow1(f.w, P, vec3(0), lp.sub(P).normalize(), lp, select(ty.equal(2).and(cw.greaterThan(Math.cos(1.3))), float(0), float(1)), float(0)));
              });
              const ld = at(o).xyz.sub(P).normalize();
              L.addAssign(min(li4.rgb, vec3(40)).mul(li4.w).mul(k).mul(mix(hg(dot(dir, ld), g.mul(0.6)), float(1 / (4 * Math.PI)), 0.5)).mul(u.vol.w));
            });
          });
          L.addAssign(amb.mul(u.vol2.x));
          const ext = C(exp(dens.mul(dt).negate()));
          acc.addAssign(L.mul(alb).mul(ext.oneMinus()).mul(T)); T.mulAssign(ext);
        });
      });
      const cur = C(vec4(safe(acc), T));
      // temporal reprojection
      const pc = C(u.prevViewProj.mul(vec4(cam.add(dir.mul(len)), 1))), pst = C(pc.xy.div(max(pc.w, 1e-4)).mul(vec2(0.5, -0.5)).add(0.5));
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
          const g = C(this.tN.sample(st).level(0));
          if (this.tAO) {
            // depth-aware upsample
            const px = vec2(1 / this.aoRT.width, 1 / this.aoRT.height), acc = vec2(0).toVar(), ws = float(1e-5).toVar();
            for (const [x, y] of [[-0.5, -0.5], [0.5, -0.5], [-0.5, 0.5], [0.5, 0.5]]) { const s = C(this.tAO.sample(st.add(px.mul(vec2(x, y)))).level(0)), w = C(exp(abs(s.z.sub(z)).div(z.mul(0.03).add(0.02)).negate()).add(1e-3)); acc.addAssign(s.xy.mul(w)); ws.addAssign(w); }
            const ao = C(acc.div(ws)), a = mix(float(1), ao.x, u.fx.x), c = mix(float(1), ao.y, u.fx.y);
            // a little occlusion on direct light too keeps creases grounded
            const amb = c0.a, k = amb.mul(a.oneMinus()).add(amb.oneMinus().mul(a.oneMinus()).mul(0.25)).add(g.w.mul(c.oneMinus()).mul(0.85));
            if (!this.o.debug) col.mulAssign(k.oneMinus().saturate());
            if (this.o.debug === 'ao') col.assign(vec3(ao.x.mul(ao.y)).div(u.exposure));
          }
          if (this.tSSR && !this.o.debug) {
            const s = C(this.tS.sample(st).level(0));
            const r = C(this.tSSR.sample(st).level(g.z.mul(7)));
            const k = C(u.fx.z), wsum = max(kitLuma(s.rgb), 1e-4);
            const old = s.rgb.mul(s.a.div(wsum));
            col.assign(max(col.sub(old.mul(r.a).mul(k)).add(s.rgb.mul(r.rgb).mul(k)), vec3(0)));
          }
        });
        if (this.o.debug === 'velocity') col.assign(vec3(this.tV.sample(st).xy.mul(20).add(0.5), 0.5).div(u.exposure));
      }
      if (this.tVol && !this.o.debug) {
        const acc = vec4(0).toVar();
        for (const [x, y] of [[-0.7, -0.7], [0.7, -0.7], [-0.7, 0.7], [0.7, 0.7]]) acc.addAssign(this.tVol.sample(st.add(this.volPx.mul(vec2(x, y)))).level(0).mul(0.25));
        col.assign(col.mul(acc.a).add(acc.rgb));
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
      const speed = C(v2.mul(osz).length()), gam = mix(float(1.25), float(0.75), speed.div(20).saturate());
      const ext = C(sd.mul(gam).add(1e-4)), d = C(h.sub(mean)), q = C(abs(d.div(ext))), mq = max(q.x, max(q.y, q.z));
      const hc = mean.add(d.div(max(mq, 1)));
      let k = max(u.taaK, speed.div(60).saturate().mul(0.3));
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
    // custom HDR passes
    const runCustom = (stage, src) => {
      for (const c of this.custom.filter(c => c.stage === stage && c.enabled).sort((a, b) => a.order - b.order)) {
        const rt = this.T(W, H, { name: 'custom' }), input = src;
        c.pass = this.P('custom', st => vec4(c.tsl({ color: input.sample(st).rgb, uv: st, sample: q => input.sample(q).level(0).rgb, depth: q => this.zAt(q), k: this.o.lib, u: c.uniforms }), 1));
        c.rt = rt; src = texture(rt.texture);
      }
      return src;
    };
    cur = runCustom('hdr', cur);
    // metering
    const msrc = cur;
    this.pMeter = this.P('meter', st => {
      const acc = float(0).toVar();
      for (let i = 0; i < 4; i++) acc.addAssign(log2(max(kitLuma(msrc.sample(st.add(vec2(((i & 1) - 0.5) * 0.5 / TUNE.meterW, ((i >> 1) - 0.5) * 0.5 / TUNE.meterH))).level(0).rgb), 1e-4)));
      return vec4(exp2(acc.mul(0.25)), 0, 0, 1);
    });

    if (F.dof) {
      const n = F.dof | 0, src = cur;
      this.dofRT = this.T(W / 2, H / 2, { name: 'dof' }); this.dofOut = this.T(W, H, { name: 'dofOut' });
      // circle of confusion in pixels, signed: negative in front of focus
      const coc = z => { const f = u.dof.x; return z.sub(f).div(max(z, 1e-3)).mul(u.dof.y).clamp(-1, 1).mul(u.dof.z); };
      this.pDof = this.P('dof', st => {
        const z0 = C(this.zAt(st)), c0 = C(coc(z0)), acc = vec3(src.sample(st).level(0).rgb).toVar(), ws = float(1).toVar(), near = float(0).toVar();
        const R = u.dof.z, rot = this.noise().mul(6.283);
        for (let i = 0; i < n; i++) {
          const r = Math.sqrt((i + 0.5) / n), a = i * 2.39996;
          const off = vec2(cos(rot.add(a)), sin(rot.add(a))).mul(r), q = C(st.add(off.mul(R).mul(px)));
          const z = C(this.zAt(q)), c = C(coc(z)), dist = R.mul(r);
          // background samples may not bleed over a sharper foreground
          const cc = select(z.greaterThan(z0), min(abs(c), abs(c0).mul(2)), abs(c));
          const w = C(smoothstep(dist.sub(1), dist.add(1), cc));
          acc.addAssign(min(src.sample(q).level(0).rgb, vec3(float(40).div(u.exposure))).mul(w)); ws.addAssign(w);
          near.addAssign(select(c.lessThan(0), w, float(0)));
        }
        return vec4(acc.div(ws), max(abs(c0).div(max(R, 1e-3)), near.div(n).mul(2).saturate()));
      });
      const d = texture(this.dofRT.texture);
      this.pDofC = this.P('dof mix', st => { const b = C(d.sample(st).level(0)); return vec4(mix(src.sample(st).level(0).rgb, b.rgb, smoothstep(0.03, 0.2, b.a)), 1); });
      this.dofSrc = src; cur = slot(this.hdr.texture); this.afterDof = cur; this.dofTex = this.dofOut.texture;
    }
    if (F.motionBlur && this.tV) {
      const n = F.motionBlur | 0, src = cur; this.mbRT = this.T(W, H, { name: 'mb' });
      this.pMB = this.P('motion blur', st => {
        const v0 = this.tV.sample(st).level(0).xy.mul(vec2(0.5, -0.5)).mul(u.mb), l = v0.div(px).length(), v = C(v0.mul(min(float(1), float(TUNE.motionBlurMaxPx).div(max(l, 1e-3)))));
        const acc = vec3(0).toVar(), j = this.noise();
        for (let i = 0; i < n; i++) acc.addAssign(src.sample(st.add(v.mul(j.add(i).div(n).sub(0.5)))).level(0).rgb);
        return vec4(acc.div(n), 1);
      });
      this.mbSrc = src; cur = slot(this.hdr.texture); this.afterMB = cur;
    }
    this.final = cur;

    if (F.bloom) {
      this.bloomRT = []; this.bloomUp = []; this.pDown = []; this.pUp = [];
      let src = cur, sw = W, sh = H;
      for (let i = 0; i < TUNE.bloomLevels; i++) {
        const bw = Math.max(2, Math.round(sw / 2)), bh = Math.max(2, Math.round(sh / 2)), rt = this.T(bw, bh, { name: 'bloom' + i }), s = src, t = vec2(1 / sw, 1 / sh);
        this.bloomRT.push(rt);
        this.pDown.push(this.P('bloom down', st => {
          const tp = (x, y) => s.sample(st.add(t.mul(vec2(x, y)))).level(0).rgb;
          let c;
          if (i === 0) {   // Karis average against fireflies, soft threshold in exposed units
            const acc = vec3(0).toVar(), ws = float(0).toVar();
            for (const [x, y] of [[-1, -1], [1, -1], [-1, 1], [1, 1]]) {
              const e = C(min(tp(x, y).mul(u.exposure), vec3(200))), l = C(max(e.x, max(e.y, e.z)));
              const kn = C(l.sub(u.bloom.y).add(0.5).clamp(0, 1)), kk = max(kn.mul(kn).mul(0.5), l.sub(u.bloom.y)).div(max(l, 1e-4));
              const w = C(kitLuma(e).add(1).reciprocal()); acc.addAssign(e.mul(kk.max(0)).mul(w)); ws.addAssign(w);
            }
            c = acc.div(ws);
          } else c = tp(0, 0).mul(0.5).add(tp(-1, -1).add(tp(1, -1)).add(tp(-1, 1)).add(tp(1, 1)).mul(0.125));
          return vec4(c, 1);
        }));
        src = texture(rt.texture); sw = bw; sh = bh;
      }
      for (let i = TUNE.bloomLevels - 2; i >= 0; i--) {
        const lo = src, hi = texture(this.bloomRT[i].texture), rt = this.T(this.bloomRT[i].width, this.bloomRT[i].height, { name: 'bloomUp' + i }), t = vec2(1 / sw, 1 / sh);
        this.bloomUp.push(rt);
        this.pUp.push(this.P('bloom up', st => {
          const tp = (x, y) => lo.sample(st.add(t.mul(vec2(x, y)))).level(0).rgb;
          const b = tp(0, 0).mul(4).add(tp(1, 0).add(tp(-1, 0)).add(tp(0, 1)).add(tp(0, -1)).mul(2)).add(tp(1, 1).add(tp(-1, 1)).add(tp(1, -1)).add(tp(-1, -1))).div(16);
          return vec4(mix(hi.sample(st).level(0).rgb, b, u.bloom.z.mul(0.5).add(0.35)), 1);
        }));
        src = texture(rt.texture); sw = rt.width; sh = rt.height;
      }
      this.tBloom = src;
    }

    const lut = texture3D(this.lut), src = cur;
    const tone = c => { const e = log2(max(c, vec3(2 ** LOG_MIN))).sub(LOG_MIN).div(LOG_MAX - LOG_MIN).saturate(); return lut.sample(e.mul((LUT_SIZE - 1) / LUT_SIZE).add(0.5 / LUT_SIZE)).level(0).rgb; };
    const ldrCustom = this.custom.some(c => c.stage === 'ldr' && c.enabled);
    this.pFinal = this.P('final', st0 => {
      const st = vec2(st0).toVar();
      If(u.misc.z.greaterThan(0), () => { const d = st.sub(0.5); st.addAssign(vec2(sin(st.y.mul(30).add(u.misc2.z.mul(8))), cos(st.x.mul(24).add(u.misc2.z.mul(7)))).mul(u.misc.z.mul(0.006)).mul(d.length().add(0.3))); });
      If(u.misc2.y.greaterThan(0), () => { const q = st.mul(vec2(18, 10)), n = vec2(noise2(q.add(u.misc2.z.mul(0.2))), noise2(q.add(9.1))); st.addAssign(n.sub(0.5).mul(u.misc2.y.mul(0.02))); });
      const c = vec3(src.sample(st).level(0).rgb).toVar();
      const ca = u.grade.w;
      If(ca.greaterThan(0), () => { const d = st.sub(0.5).mul(ca).mul(0.01); c.assign(vec3(src.sample(st.add(d)).level(0).r, c.g, src.sample(st.sub(d)).level(0).b)); });
      if (F.aa === 'taa') {   // contrast-adaptive sharpening
        const n = [[1, 0], [-1, 0], [0, 1], [0, -1]].map(([x, y]) => C(src.sample(st.add(px.mul(vec2(x, y)))).level(0).rgb));
        const avg = n[0].add(n[1]).add(n[2]).add(n[3]).mul(0.25), lo = min(min(n[0], n[1]), min(n[2], n[3])), hi = max(max(n[0], n[1]), max(n[2], n[3]));
        c.assign(c.add(c.sub(avg).mul(u.grade.z.mul(1.5))).clamp(min(lo, c), max(hi, c)));
      } else if (F.aa === 'fxaa') {
        const L = q => kitLuma(src.sample(q).level(0).rgb).mul(u.exposure);
        const nw = L(st.add(px.mul(vec2(-1, -1)))), ne = L(st.add(px.mul(vec2(1, -1)))), sw = L(st.add(px.mul(vec2(-1, 1)))), se = L(st.add(px.mul(vec2(1, 1)))), m = kitLuma(c).mul(u.exposure);
        const lo = min(m, min(min(nw, ne), min(sw, se))), hi = max(m, max(max(nw, ne), max(sw, se)));
        If(hi.sub(lo).greaterThan(max(0.03, hi.mul(0.12))), () => {
          const d = C(vec2(nw.add(ne).sub(sw.add(se)).negate(), nw.add(sw).sub(ne.add(se))));
          const red = max(nw.add(ne).add(sw).add(se).mul(0.25 / 8), 1 / 128), dd = C(d.div(min(abs(d.x), abs(d.y)).add(red)).clamp(-8, 8).mul(px));
          const A = C(src.sample(st.sub(dd.div(6))).level(0).rgb.add(src.sample(st.add(dd.div(6))).level(0).rgb).mul(0.5));
          const B = C(A.mul(0.5).add(src.sample(st.sub(dd.mul(0.5))).level(0).rgb.add(src.sample(st.add(dd.mul(0.5))).level(0).rgb).mul(0.25)));
          const lb = kitLuma(B).mul(u.exposure);
          c.assign(select(lb.lessThan(lo).or(lb.greaterThan(hi)), A, B));
        });
      }
      If(u.misc.y.greaterThan(0), () => {
        const acc = vec3(c).toVar();
        for (let i = 0; i < 12; i++) { const r = Math.sqrt((i + 0.5) / 12) * 12, a = i * 2.4; acc.addAssign(src.sample(st.add(px.mul(vec2(Math.cos(a) * r, Math.sin(a) * r)).mul(u.misc.y))).level(0).rgb); }
        c.assign(acc.div(13));
      });
      const e = c.mul(u.exposure).toVar();
      if (this.tBloom) e.addAssign(this.tBloom.sample(st).level(0).rgb.mul(u.bloom.x.mul(4)));
      const vd = st0.sub(0.5).mul(vec2(W / H, 1)).length().div(Math.hypot(W / H, 1) / 2);
      e.mulAssign(smoothstep(0.35, 1.15, vd).mul(u.grade.x).mul(1.6).oneMinus().saturate());
      const o = vec3(tone(e)).toVar();
      const l = C(kitLuma(o));
      o.assign(mix(o, vec3(l), u.misc.x.saturate()));
      o.assign(mix(o, o.mul(u.tint.rgb), u.tint.a));
      o.assign(mix(o, u.damage.rgb, u.damage.a.mul(smoothstep(0.3, 1.0, vd)).saturate()));
      If(u.misc2.x.greaterThan(0), () => { const n = noise2(st0.mul(vec2(40, 24))).mul(0.5).add(noise2(st0.mul(vec2(120, 70))).mul(0.5)); o.assign(mix(o, vec3(0.85, 0.92, 1), smoothstep(0.9, 1.3, vd.add(n.mul(0.4)).add(u.misc2.x.mul(0.5)).sub(0.3)).mul(u.misc2.x.saturate()))); });
      o.assign(mix(o, u.flash.rgb, u.flash.a.saturate()));
      const gn = hash2(screenCoordinate.xy.add(fract(u.frame.mul(0.618)).mul(517))).add(hash2(screenCoordinate.yx.add(fract(u.frame.mul(0.382)).mul(311)))).sub(1);
      o.addAssign(gn.mul(u.grade.y.mul(l.mul(l.oneMinus()).mul(3).add(0.25)).add(1 / 255)));
      o.assign(mix(o, u.fade.rgb, u.fade.a.saturate()));
      If(min(st0.y, st0.y.oneMinus()).lessThan(u.misc.w.mul(0.5)), () => { o.assign(vec3(0)); });
      return vec4(o.saturate(), 1);
    });
    this.ldrRT = null; this.pBlit = null;
    if (ldrCustom) {
      this.ldrRT = this.T(W, H, { name: 'ldr' });
      const outc = runCustom('ldr', texture(this.ldrRT.texture));
      this.pBlit = this.P('blit', st => vec4(outc.sample(st).rgb, 1));
    }
  }

  // ---------- per frame ----------
  setCamera(cam) {
    const u = this.u;
    if (this.history > 0) u.prevViewProj.value.copy(u.viewProj.value);
    this.proj0 = (this.proj0 || new THREE.Matrix4()).copy(cam.projectionMatrix);
    u.viewProj.value.multiplyMatrices(cam.projectionMatrix, cam.matrixWorldInverse);
    if (this.history === 0) u.prevViewProj.value.copy(u.viewProj.value);
    let jx = 0, jy = 0;
    if (this.F.aa === 'taa') {
      const j = JITTER[this.jitter++ % JITTER.length]; jx = 2 * j[0] / this.w; jy = 2 * j[1] / this.h;
      cam.projectionMatrix.elements[8] -= jx; cam.projectionMatrix.elements[9] -= jy;
      cam.projectionMatrixInverse.copy(cam.projectionMatrix).invert();
    }
    u.jit.value.set(jx, jy);
    u.proj.value.copy(cam.projectionMatrix); u.invProj.value.copy(cam.projectionMatrixInverse);
    u.view.value.copy(cam.matrixWorldInverse); u.invView.value.copy(cam.matrixWorld);
    const e = cam.projectionMatrix.elements; u.nf.value.set(cam.near, cam.far, e[0], e[5]);
    u.reset.value = this.history === 0 ? 1 : 0;
    u.taaK.value = Math.max(TUNE.taaBlend, 1 / (this.history + 1));
    u.frame.value = this.F.aa === 'taa' ? this.jitter % 64 : 0;
  }
  restoreCamera(cam) { cam.projectionMatrix.copy(this.proj0); cam.projectionMatrixInverse.copy(this.proj0).invert(); }

  // draw(kind) renders scene geometry: 'opaque' | 'all' | 'transparent'
  render(draw, out, { transparent = true, needCopy = false, vol = false, dof = false, mb = false, bloom = true } = {}) {
    const r = this.r;
    r.setMRT(this.full ? this.mrt : null); r.setRenderTarget(this.g); r.autoClear = true;
    draw('opaque');
    r.setMRT(null);
    this.pZ.render(r, this.zRT);
    if (this.pAO) { this.pAO.render(r, this.aoRT); this.pAOB.render(r, this.aoRT2); }
    if (this.pSSR) this.pSSR.render(r, this.ssrRT);
    if (this.pVol) {
      const a = this.volRT[this.volIdx], b = this.volRT[1 - this.volIdx];
      this.volPrev.value = b.texture; this.tVol.value = a.texture;
      if (vol) { this.pVol.render(r, a); this.volOn = true; this.volIdx = 1 - this.volIdx; }
      else if (this.volOn !== false) { for (const t of this.volRT) { r.setRenderTarget(t); r.setClearColor(0x000000, 1); r.clear(); } this.volOn = false; }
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
    if (this.pDof) { if (dof) { this.pDof.render(r, this.dofRT); this.pDofC.render(r, this.dofOut); this.afterDof.value = this.dofOut.texture; } else this.afterDof.value = this.dofSrc.value; }
    if (this.pMB) { if (mb) { this.pMB.render(r, this.mbRT); this.afterMB.value = this.mbRT.texture; } else this.afterMB.value = this.mbSrc.value; }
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
  setLut(data) { this.lut.image.data.set(data); this.lut.needsUpdate = true; }
  cut() { this.history = 0; this.jitter = 0; }
  bytes() { let b = 0; for (const t of this.targets) b += t.width * t.height * 8 * t.textures.length * (t.texture.generateMipmaps ? 1.33 : 1) + (t.depthBuffer ? t.width * t.height * 4 : 0); return b; }
  release() {
    for (const p of this.passes) p.dispose(); for (const t of this.targets) t.dispose();
    this.passes = []; this.targets = [];
    for (const k of ['g', 'pAO', 'tAO', 'pSSR', 'tSSR', 'pVol', 'tVol', 'pTAA', 'tTAA', 'pDof', 'pMB', 'pDown', 'tBloom', 'tV', 'tN', 'tS']) this[k] = null;
    this.volOn = undefined; this.taaUp = false; for (const c of this.custom) c.pass = null;
  }
  rebuild() { this.release(); }
  dispose() { this.release(); this.meterRT.dispose(); this.lut.dispose(); }
}
