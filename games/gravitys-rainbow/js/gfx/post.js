// The frame after the scene is drawn: occlusion, contact shadows, reflections, bounce, volumetric light,
// temporal antialiasing, depth of field, motion blur, bloom, exposure, ACES and the grade.
import * as THREE from './three.js';
import { Fn, If, Loop, float, int, vec2, vec3, vec4, texture, uniform, uniformTexture, uv, mrt, output, velocity, sample,
  max, min, mix, abs, dot, exp, exp2, log2, pow, sin, cos, fract, floor, sqrt, length, normalize, select, step, smoothstep, atan,
  perspectiveDepthToViewZ, getViewPosition, getScreenPosition, acesFilmicToneMapping, sRGBTransferOETF, screenCoordinate } from '../vendor/three.tsl.js';
import { lum, hash12, hg, dither, clamp, num, rgb } from './common.js';
import { outNormal, outSpec, outClue, decodeNormal, decodeClue, decodeRough, decodeClass, decodeSun } from './gbuffer.js';

const U = v => uniform(v), V2 = (x = 0, y = 0) => uniform(new THREE.Vector2(x, y)), V3 = (x = 1, y = 1, z = 1) => uniform(new THREE.Vector3(x, y, z)), V4 = (x = 0, y = 0, z = 0, w = 0) => uniform(new THREE.Vector4(x, y, z, w));
const safe = c => vec3(c).clamp(0, 256);
const addon = n => import(`../vendor/addons/tsl/display/${n}.js`);

// Named starting points for `look.grade`.
export const GRADES = {
  neutral: {},
  winter: { temp: -0.25, saturation: 0.9, contrast: 1.06, shadows: [0.92, 0.98, 1.1], highs: [1.04, 1.0, 0.96] },
  dawn: { temp: -0.1, saturation: 0.95, contrast: 1.04, shadows: [0.9, 0.96, 1.14], highs: [1.08, 1.0, 0.92] },
  tungsten: { temp: 0.1, saturation: 1.0, contrast: 1.08, shadows: [0.94, 0.98, 1.06], highs: [1.05, 1.0, 0.93] },
  noir: { saturation: 0.55, contrast: 1.18, shadows: [0.95, 1.0, 1.08], highs: [1.03, 1.0, 0.97], vignette: 0.4, grain: 0.05 },
  night: { temp: -0.3, saturation: 0.85, contrast: 1.08, shadows: [0.85, 0.95, 1.2], highs: [1.08, 1.0, 0.9] },
  summer: { temp: 0.15, saturation: 1.08, contrast: 1.03, shadows: [0.96, 1.0, 1.06], highs: [1.05, 1.01, 0.94] },
  bleach: { saturation: 0.6, contrast: 1.2, shadows: [0.97, 1.0, 1.02], highs: [1.02, 1.01, 0.98] },
  dusk: { temp: 0.05, saturation: 1.0, contrast: 1.08, shadows: [0.88, 0.94, 1.18], highs: [1.12, 0.98, 0.86] },
  sickly: { tint: [0.97, 1.03, 0.94], saturation: 0.8, contrast: 1.1, shadows: [0.92, 1.04, 0.98] },
  sepia: { saturation: 0.35, contrast: 1.05, shadows: [1.08, 0.98, 0.86], highs: [1.08, 1.0, 0.88], grain: 0.05 },
};

export class Post {
  static async load(q) {
    const need = [];
    if (q.taa) need.push('TRAANode'); if (q.ao) need.push('GTAONode'); if (q.contact) need.push('SSSNode');
    if (q.ssr) need.push('SSRNode'); if (q.gi) need.push('SSGINode'); if (!q.taa) need.push('FXAANode');
    const mods = await Promise.all(need.map(addon));
    return Object.assign({}, ...mods);
  }

  constructor(E, G, A) {
    this.E = E; this.G = G; this.A = A; this.r = E.renderer; this.q = E.q; this.cam = E.camera;
    const q = this.q;
    this.owned = []; this.quad = new THREE.QuadMesh(new THREE.NodeMaterial());
    this.w = 4; this.h = 4; this.px = V2(0.25, 0.25); this.res = V2(4, 4); this.nf = V2(0.05, 4000);
    this.proj = U(new THREE.Matrix4()); this.iproj = U(new THREE.Matrix4()); this.view = U(new THREE.Matrix4()); this.world = U(new THREE.Matrix4());
    this.eye = V3(0, 0, 0);
    this.u = {
      exposure: U(1), auto: V4(0.16, 0.6, 1.8, 0.6), adapt: V2(1, 1), // key, min, max, strength | rate up, snap
      local: V2(0.8, 0.9), bloom: U(0.12), bloomT: U(1.0),
      wb: V3(), sat: U(1), con: U(1), lift: V3(0, 0, 0), gamma: V3(), gain: V3(), shadows: V3(), highs: V3(),
      vig: U(0.25), grain: U(0.02), ca: U(0.0006), sharp: U(q.taa ? 0.35 : 0), ao: U(0.8), contact: U(0.7), ssr: U(1), gi: U(0.25), blur: U(0.5), scatter: U(1),
      suspect: U(0), paranoia: U(0), fade: U(0), flash: U(0), hurt: U(0), time: U(0), flashC: V3(1, 0.97, 0.92),
      focus: U(6), aper: U(0), dofOn: U(0), cocK: U(0),
      vol: V4(0, 0, 0, 60), vol2: V4(0.6, 0.5, 1, 1), volSun: V3(0, 0, 0), volAmb: V3(0, 0, 0), volOn: U(0),
    };

    // ---- scene targets
    this.gbuf = !!(q.taa || q.ao);
    const names = ['output']; if (this.gbuf) names.push('normal', 'velocity'); if (this.gbuf && q.ssr) names.push('spec');
    const rt = this.rt = this.target(4, 4, { count: names.length, depthBuffer: true });
    rt.depthTexture = new THREE.DepthTexture(4, 4); rt.depthTexture.name = 'depth';
    names.forEach((n, i) => { rt.textures[i].name = n; });
    this.T = { color: texture(rt.textures[0]), depth: texture(rt.depthTexture) };
    if (this.gbuf) {
      const o = { output, normal: outNormal, velocity };
      rt.textures[1].minFilter = rt.textures[1].magFilter = THREE.NearestFilter;
      rt.textures[2].format = THREE.RGFormat; rt.textures[2].minFilter = rt.textures[2].magFilter = THREE.NearestFilter;
      this.T.normal = texture(rt.textures[1]); this.T.vel = texture(rt.textures[2]);
      if (q.ssr) { o.spec = outSpec; this.T.spec = texture(rt.textures[3]); rt.textures[3].minFilter = rt.textures[3].magFilter = THREE.NearestFilter; }
      this.mrt = mrt(o);
      // see-through things leave the surface data beneath them alone
      const keep = new THREE.BlendMode(THREE.CustomBlending); keep.blendSrc = keep.blendSrcAlpha = THREE.ZeroFactor; keep.blendDst = keep.blendDstAlpha = THREE.OneFactor;
      const addB = new THREE.BlendMode(THREE.CustomBlending); addB.blendSrc = addB.blendSrcAlpha = addB.blendDst = addB.blendDstAlpha = THREE.OneFactor;
      this.mrtKeep = mrt({ ...o, normal: outClue }); for (const n of names.slice(1)) this.mrtKeep.setBlendMode(n, n === 'normal' ? addB : keep);
    }
    this.sized = [];
    this.build();
  }

  target(w, h, o = {}) { const t = new THREE.RenderTarget(w, h, { type: THREE.HalfFloatType, depthBuffer: false, ...o }); this.owned.push(t); return t; }
  sizedTarget(k, o) { const t = this.target(4, 4, o); this.sized.push([t, k]); return t; }
  pass(name, fn) { const m = new THREE.NodeMaterial(); m.name = name; m.fragmentNode = Fn(fn)(); m.depthTest = m.depthWrite = false; m.blending = THREE.NoBlending; this.owned.push(m); return m; }
  draw(m, t) { this.quad.material = m; this.r.setRenderTarget(t); this.quad.render(this.r); }
  own(n) { this.owned.push(n); return n; }

  z(c) { return perspectiveDepthToViewZ(this.T.depth.sample(c).level(0).r, this.nf.x, this.nf.y).negate(); }
  vpos(c) { return getViewPosition(c, this.T.depth.sample(c).level(0).r, this.iproj); }

  build() {
    const { q, A, T, u, cam, G } = this;
    const nrm = this.gbuf ? sample(c => decodeNormal(T.normal.sample(c).level(0))) : null;
    const col = c => safe(T.color.sample(c).level(0).rgb);

    // ---- screen-space lighting
    let aoT = null, csT = null, ssrT = null, giT = null;
    if (q.ao && A.ao) {
      const a = this.aoNode = this.own(A.ao(T.depth, nrm, cam));
      a.resolutionScale = q.ao > 1 ? 1 : 0.5; a.radius.value = 0.6; a.thickness.value = 1; a.distanceExponent.value = 1.5; a.distanceFallOff.value = 1; a.scale.value = 1.2;
      a.samples.value = q.ao > 1 ? 16 : 12; a.useTemporalFiltering = !!q.taa; aoT = a.getTextureNode();
    }
    if (q.contact && A.sss) {
      this.key = new THREE.DirectionalLight(); this.key.position.set(0, 1, 0);
      const s = this.csNode = this.own(A.sss(T.depth, cam, this.key));
      s.maxDistance.value = 0.35; s.thickness.value = 0.04; s.quality.value = 0.4; s.resolutionScale = 0.5; s.useTemporalFiltering = true; csT = s.getTextureNode();
    }
    if (q.gi && A.ssgi && (G.backend !== 'webgpu' || this.r.hasFeature('rg11b10ufloat-renderable'))) {
      const g = this.giNode = this.own(A.ssgi(T.color, T.depth, nrm, cam));
      g.resolutionScale = 0.5; g.sliceCount.value = 1; g.stepCount.value = 8; g.radius.value = 4; g.giIntensity.value = 6; g.thickness.value = 1; g.useScreenSpaceSampling.value = false;
      giT = g.getGINode();
    }
    if (q.ssr && A.ssr && T.spec) {
      const rough = sample(c => decodeRough(T.normal.sample(c).level(0)));
      const mask = sample(c => { const s = T.spec.sample(c).level(0), r = decodeRough(T.normal.sample(c).level(0)); return step(0.015, max(s.r, s.g)).mul(step(r, 0.55)); });
      const s = this.ssrNode = this.own(A.ssr(T.color, T.depth, nrm, { camera: cam, roughnessNode: rough, metalnessNode: mask, stochastic: false, binaryRefine: true }));
      s.resolutionScale = q.ssr > 1 ? 0.75 : 0.5; s.maxDistance.value = 24; s.thickness.value = 0.25; s.quality.value = q.ssr > 1 ? 0.5 : 0.3; s.maxLuminance.value = 12; s.screenEdgeFade.value = 0.15;
      ssrT = s.getTextureNode();
    }

    // denoise the half-resolution buffers together
    let fx = null;
    if (aoT || csT || giT) {
      this.fxRT = this.sizedTarget(0.5);
      const hp = V2(); this.hp = hp;
      this.fxPass = this.pass('denoise', () => {
        const c = uv(), z0 = this.z(c).toVar(), acc = vec4(0).toVar(), ws = float(0).toVar();
        const taps = q.level >= 3 ? [[0, 0], [1.5, 0.5], [-1.5, -0.5], [-0.5, 1.5], [0.5, -1.5], [2.5, -2], [-2.5, 2], [2, 2.5], [-2, -2.5]] : [[0, 0], [1, 1], [-1, -1], [-1, 1], [1, -1]];
        for (const [x, y] of taps) {
          const s = c.add(hp.mul(vec2(x, y))), w = exp(abs(this.z(s).sub(z0)).div(z0.mul(0.04).add(0.02)).negate()).add(1e-3);
          const v = vec4(giT ? safe(giT.sample(s).level(0).rgb) : vec3(0), (aoT ? aoT.sample(s).level(0).r : float(1)));
          acc.addAssign(v.mul(w)); ws.addAssign(w);
        }
        return acc.div(ws);
      });
      fx = texture(this.fxRT.texture);
    }

    // ---- volumetric light (rebuilt per set)
    if (q.vol) { this.volRT = [this.sizedTarget(q.vol > 1 ? 0.5 : 0.25), this.sizedTarget(q.vol > 1 ? 0.5 : 0.25)]; this.volTex = texture(this.volRT[1].texture); this.buildVolBlur(); }

    // ---- composite
    this.hdrRT = this.sizedTarget(1);
    this.comp = this.pass('composite', () => {
      const c = uv(), o = col(c).toVar();
      if (this.gbuf) {
        const g = T.normal.sample(c).level(0).toVar(), d = T.depth.sample(c).level(0).r, geo = step(d, 0.999999);
        const sunK = decodeSun(g).mul(geo), cls = decodeClass(g).mul(geo).toVar(), fig = step(0.5, cls);
        if (q.level >= 3) {
          // light spreading under skin: red furthest, only between neighbouring skin pixels
          If(cls.greaterThan(1.5).and(u.scatter.greaterThan(0)), () => {
            const z0 = this.z(c).toVar();
            const R = min(this.proj.element(1).y.mul(0.5 * 0.009).mul(u.scatter).div(max(z0, 0.1)), 0.02).toVar(); // in screen heights
            If(R.mul(this.res.y).greaterThan(1.2), () => {
              const acc = o.toVar(), ws = vec3(1).toVar(), rot = dither(G, 21, 4).mul(6.283).toVar();
              const fall = vec3(1.2, 3.2, 5.0);
              for (let i = 0; i < 12; i++) {
                const r = Math.sqrt((i + 0.5) / 12), a = rot.add(i * 2.39996323);
                const s = c.add(vec2(cos(a).mul(this.res.y.div(this.res.x)), sin(a)).mul(R.mul(r)));
                const ok = step(1.5, decodeClass(T.normal.sample(s).level(0))).mul(abs(this.z(s).sub(z0)).smoothstep(0.01, 0.03).oneMinus());
                const w = exp(fall.mul(-r * r * 1.5)).mul(ok).toVar();
                acc.addAssign(min(col(s), o.mul(3).add(0.2)).mul(w)); ws.addAssign(w);
              }
              o.assign(mix(o, acc.div(ws), 0.8));
            });
          });
        }
        if (ssrT) {
          const s = T.spec.sample(c).level(0).toVar(), r = ssrT.sample(c).level(0).toVar(), rough = decodeRough(g);
          const k = r.a.mul(rough.smoothstep(0.3, 0.55).oneMinus()).mul(u.ssr).saturate().toVar();
          const add = r.rgb.div(max(r.a, 1e-3)).mul(s.rgb);
          const old = select(s.a.lessThan(0), min(lum(o).mul(0.5), lum(add)), s.a);
          const keepC = max(o.sub(o.div(max(lum(o), 1e-4)).mul(min(old, lum(o).mul(0.9))).mul(k)), vec3(0));
          o.assign(keepC.add(add.mul(k)));
        }
        if (fx) {
          const f = fx.sample(c).level(0).toVar();
          const bright = lum(o).smoothstep(1.5, 6).oneMinus();
          const ao = mix(float(1), f.a, u.ao.mul(sunK.mul(0.75).oneMinus()).mul(bright).mul(geo).mul(mix(float(1), float(0.45), fig)));
          // multi-bounce tint from the colour itself
          const al = o.div(o.add(0.6)).clamp(0, 1);
          const mb = max(vec3(ao), al.mul(2.0404).sub(0.3324).mul(ao).add(al.mul(-4.7951).add(0.6417)).mul(ao).add(al.mul(2.7552).add(0.6903)).mul(ao));
          if (giT) o.addAssign(f.rgb.mul(al.mul(0.6).add(0.08)).mul(u.gi).mul(geo));
          o.mulAssign(mb);
        }
        if (csT) {
          const hp = this.px.mul(1.5);
          const s = csT.sample(c).level(0).r.add(csT.sample(c.add(hp)).level(0).r).add(csT.sample(c.sub(hp)).level(0).r).add(csT.sample(c.add(vec2(hp.x, hp.y.negate()))).level(0).r).mul(0.25);
          o.mulAssign(s.oneMinus().mul(sunK).mul(u.contact).oneMinus());
        }
      }
      if (this.volTex) { const v = this.volUp(c).toVar(); o.assign(mix(o, o.mul(v.a).add(v.rgb), u.volOn)); }
      return vec4(safe(o), 1);
    });

    // ---- temporal antialiasing
    let src = texture(this.hdrRT.texture);
    if (q.taa && A.traa) {
      src.passNode = { renderTarget: this.hdrRT };
      this.taa = this.own(A.traa(src, T.depth, T.vel, cam));
      this.taa._velocityNode = velocity;
      src = this.taa.getTextureNode();
    }
    this.src = src;

    // ---- motion blur and depth of field, into one optional target
    this.lensRT = (q.dof || q.blur) ? this.sizedTarget(1) : null;
    if (q.blur && this.gbuf) this.buildBlur();
    if (q.dof) this.buildDof();
    this.final = uniformTexture(this.hdrRT.texture);

    this.exRT = [this.target(1, 1), this.target(1, 1)]; this.exPrev = uniformTexture(this.exRT[0].texture); this.exCur = uniformTexture(this.exRT[1].texture);
    this.buildBloom();
    this.buildExposure();
    this.buildGrade();
  }

  // ------------------------------------------------------------------ volumetrics
  buildVolBlur() {
    const src = texture(this.volRT[0].texture); this.vpx = V2();
    this.volBlur = this.pass('volblur', () => {
      const c = uv(), z0 = min(this.z(c), 200).toVar(), acc = vec4(0).toVar(), ws = float(0).toVar();
      for (let y = -1; y <= 1; y++) for (let x = -1; x <= 1; x++) {
        const s = c.add(this.vpx.mul(vec2(x * 1.25, y * 1.25))), w = exp(abs(min(this.z(s), 200).sub(z0)).div(z0.mul(0.08).add(0.1)).negate()).mul(x || y ? 0.7 : 1).add(1e-3);
        acc.addAssign(src.sample(s).level(0).mul(w)); ws.addAssign(w);
      }
      return acc.div(ws);
    });
  }
  volUp(c) {
    if (this.q.level < 3) return this.volTex.sample(c).level(0);
    return Fn(() => {
      const z0 = min(this.z(c), 200).toVar(), acc = vec4(0).toVar(), ws = float(1e-4).toVar();
      for (const [x, y] of [[-0.5, -0.5], [0.5, -0.5], [-0.5, 0.5], [0.5, 0.5]]) {
        const s = c.add(this.vpx.mul(vec2(x, y))), w = float(1).div(abs(min(this.z(s), 200).sub(z0)).div(z0.mul(0.05).add(0.05)).add(0.05));
        acc.addAssign(this.volTex.sample(s).level(0).mul(w)); ws.addAssign(w);
      }
      return acc.div(ws);
    })();
  }
  setWorld(W) {
    this.volPass?.dispose(); this.volPass = null; this.W = W;
    if (this.key && W?.hasSun) { this.key.position.copy(this.G.sunDir.value); this.key.updateMatrixWorld(); this.key.target.updateMatrixWorld(); }
    this.reset = true;
    if (!this.volRT || !W) return;
    const { G, u, q } = this, steps = q.volSteps, LP = G.lights;
    this.volPass = this.pass('volume', () => {
      const c = uv(), vp = this.vpos(c).toVar(), wp = this.world.mul(vec4(vp, 1)).xyz;
      const ray = wp.sub(this.eye), full = length(ray).toVar(), D = ray.div(max(full, 1e-4)).toVar();
      const dist = min(full, u.vol.w).toVar();
      const acc = vec3(0).toVar();
      const dens = p => u.vol.x.mul(exp(max(p.y.sub(u.vol.z), 0).mul(u.vol.y).negate()));
      // lamps: closed-form in-scattering along the ray
      const nL = q.level >= 3 ? LP.max : Math.min(LP.max, 4);
      Loop({ start: int(0), end: min(LP.count, int(nL)), type: 'int', condition: '<', name: 'vi' }, ({ vi }) => {
        const p = LP.P.at(vi).toVar(), L = LP.C.at(vi), Dr = LP.D.at(vi).toVar(), Ex = LP.E.at(vi).toVar();
        const o = p.xyz.sub(this.eye), t0 = dot(o, D).toVar(), h = max(length(o.sub(D.mul(t0))), 0.05).toVar();
        If(h.lessThan(p.w).and(Ex.w.greaterThan(0)), () => {
          const hh = sqrt(h.mul(h).add(Ex.y).add(0.08)).toVar(), R = p.w;
          const a = max(t0.negate(), R.negate()), b = min(dist.sub(t0), R);
          If(b.greaterThan(a), () => {
            const I = atan(b.div(hh)).sub(atan(a.div(hh))).div(hh).toVar();
            const win = h.div(R).oneMinus().saturate(); I.mulAssign(win.mul(win));
            const near = this.eye.add(D.mul(clampN(t0, 0, dist))).toVar();
            If(Dr.w.greaterThan(-1.5), () => {
              // cones: march the stretch inside the light's reach
              const s = float(0).toVar(), n = q.level >= 3 ? 8 : 4, ta = t0.add(a), len = b.sub(a).div(n), j = dither(G, 7, 3);
              for (let i = 0; i < n; i++) {
                const x = this.eye.add(D.mul(ta.add(len.mul(j.add(i))))), l = x.sub(p.xyz), l2 = dot(l, l);
                const k = smoothstep(Dr.w, max(Ex.x, Dr.w.add(1e-3)), dot(l, Dr.xyz).div(sqrt(max(l2, 1e-4))));
                const f = l2.div(R.mul(R)).oneMinus().saturate();
                s.addAssign(k.mul(f).mul(f).div(l2.add(Ex.y).add(0.3)));
              }
              I.assign(s.mul(len));
            });
            let gate = float(1);
            if (W.probes) { const pr = W.probes.nodes(near, true); gate = select(L.w.greaterThan(0), float(1), lum(pr.c0).mul(4).div(max(lum(L.rgb).div(h.mul(h).add(1)), 1e-3)).clamp(0.15, 1)); }
            const ph = mix(float(1 / (4 * Math.PI)), hg(dot(D, normalize(near.sub(p.xyz)).negate()), 0.4), 0.5);
            acc.addAssign(min(L.rgb.mul(I).mul(ph).mul(dens(near)).mul(Ex.w).mul(gate).mul(u.vol2.w), vec3(8)));
          });
        });
      });
      const tr = float(1).toVar();
      if (steps > 0) {
        const j = dither(G).toVar(), ph = min(mix(hg(dot(D, G.sunDir), u.vol2.x), float(1 / (4 * Math.PI)), 0.2), 0.6).toVar(), prev = float(0).toVar(), sum = vec3(0).toVar();
        // a frame across the sunlight, for streaks that run along the shafts
        const sd = W.sunDir, ta = new THREE.Vector3(0, 1, 0).cross(sd); if (ta.lengthSq() < 1e-4) ta.set(1, 0, 0); ta.normalize();
        const tb = new THREE.Vector3().crossVectors(sd, ta), TA = vec3(ta.x, ta.y, ta.z), TB = vec3(tb.x, tb.y, tb.z);
        Loop(steps, ({ i }) => {
          const f = float(i).add(j).div(steps), f1 = float(i).add(1).div(steps);
          const t = dist.mul(f.mul(f).mul(0.7).add(f.mul(0.3))).toVar(), t1 = dist.mul(f1.mul(f1).mul(0.7).add(f1.mul(0.3))), ds = t1.sub(prev).toVar(); prev.assign(t1);
          const p = this.eye.add(D.mul(t)).toVar();
          const lp = W.local ? W.local(p).toVar() : p;
          const n = texture(G.tex.noise, lp.xz.mul(0.06).add(lp.y.mul(0.045)).add(G.time.mul(vec2(0.006, 0.004)))).level(2).r;
          const dn = dens(p).mul(mix(float(1), n.mul(1.8).add(0.1), u.vol2.y)).mul(t.smoothstep(0.2, 2.5).mul(0.7).add(0.3)).toVar();
          const Li = u.volAmb.toVar(), sv = float(W.outdoor ? 1 : 0).toVar();
          if (W.probes) {
            const pr = W.probes.nodes(p, true), q3 = W.probes.local(p).sub(vec3(...W.probes.min.toArray())).div(vec3(...W.probes.size.toArray()));
            const ex = min(q3.x, q3.x.oneMinus()), e = W.local ? ex : min(ex, min(q3.z, q3.z.oneMinus()));
            const inside = e.mul(12).add(0.5).saturate().mul(q3.y.sub(1).mul(-6).add(1).saturate()).toVar();
            Li.assign(mix(u.volAmb, pr.c0.mul(W.bake).mul(1 / Math.PI), inside)); sv.assign(mix(sv, pr.sun, inside));
          }
          const Lc = Li.mul(u.vol2.z).toVar();
          if (W.hasSun) {
            let k = W.shadow ? W.shadow.tap(p, sv) : sv;
            if (!W.outdoor && q.level >= 2) k = k.mul(mix(float(1), texture(G.tex.noise, vec2(dot(p, TA), dot(p, TB)).mul(0.35).add(G.time.mul(0.004))).level(1).g.mul(1.5).add(0.25), u.vol2.y));
            Lc.addAssign(u.volSun.mul(k).mul(ph));
          }
          const ext = exp(dn.mul(ds).negate());
          sum.addAssign(Lc.mul(ext.oneMinus()).mul(tr)); tr.mulAssign(ext);
        });
        acc.mulAssign(tr.sqrt()).addAssign(sum);
      }
      // however thick the air, the picture keeps its contrast
      const l = lum(acc), soft = acc.mul(float(1).div(l.div(0.9).add(1)));
      return vec4(safe(soft), mix(float(1), tr, 0.3));
    });
  }

  // ------------------------------------------------------------------ lens
  buildBlur() {
    const { u, T } = this; this.blurSrc = uniformTexture(this.hdrRT.texture);
    this.blurPass = this.pass('motionblur', () => {
      const c = uv(), v = T.vel.sample(c).level(0).xy.mul(vec2(0.5, -0.5)).mul(u.blur).toVar();
      const l = length(v.mul(this.res)).toVar(), o = this.blurSrc.sample(c).level(0).rgb.toVar();
      If(l.greaterThan(1.0), () => {
        v.mulAssign(min(float(1), this.res.y.mul(0.03).div(l)));
        const j = dither(this.G, 5, 9).sub(0.5), n = 8;
        for (let i = 0; i < n; i++) o.addAssign(this.blurSrc.sample(c.add(v.mul(j.add(i + 0.5).div(n).sub(0.5)))).level(0).rgb);
        o.divAssign(n + 1);
      });
      return vec4(o, 1);
    });
  }
  buildDof() {
    const { u, q } = this, N = q.dof > 1 ? 48 : 28;
    this.dofA = this.sizedTarget(0.5); this.dofB = this.sizedTarget(0.5); this.dpx = V2();
    // signed circle of confusion in half-res pixels; negative in front of the focus
    const coc = z => { const f = max(u.focus, 0.1); return z.sub(f).div(max(z, 0.05)).mul(u.cocK).clamp(-1, 1).mul(this.res.y.mul(0.011)); };
    this.dofPre = this.pass('dofpre', () => {
      const c = uv(), o = this.px.mul(0.5);
      let acc = vec3(0);
      for (const [x, y] of [[-1, -1], [1, -1], [-1, 1], [1, 1]]) acc = acc.add(min(this.src.sample(c.add(o.mul(vec2(x, y)))).level(0).rgb, vec3(40)));
      return vec4(acc.mul(0.25), coc(this.z(c)));
    });
    const A = texture(this.dofA.texture), B = texture(this.dofB.texture);
    this.dofGather = this.pass('dof', () => {
      const c = uv(), m = A.sample(c).level(0).toVar(), R = this.res.y.mul(0.011);
      const acc = m.rgb.toVar(), ws = float(1).toVar(), nearA = float(0).toVar();
      const rot = dither(this.G, 11, 2).mul(6.283), cs = vec2(cos(rot), sin(rot)).toVar();
      for (let i = 0; i < N; i++) {
        const r = Math.sqrt((i + 0.5) / N), a = i * 2.39996323, x = Math.cos(a) * r, y = Math.sin(a) * r;
        const off = vec2(cs.x.mul(x).sub(cs.y.mul(y)), cs.x.mul(y).add(cs.y.mul(x))).mul(R);
        const s = A.sample(c.add(off.mul(this.dpx))).level(0).toVar();
        // background taps may not spill over a sharper foreground
        const sc = select(s.a.greaterThan(m.a), min(abs(s.a), abs(m.a).mul(2)), abs(s.a));
        const w = smoothstep(R.mul(r).sub(1), R.mul(r).add(1), sc).toVar();
        acc.addAssign(s.rgb.mul(w)); ws.addAssign(w);
        nearA.addAssign(select(s.a.lessThan(0), w, float(0)));
      }
      return vec4(acc.div(ws), max(nearA.div(N).mul(2.5).saturate(), 0));
    });
    this.dofOut = this.pass('dofmix', () => {
      const c = uv(), s = this.src.sample(c).level(0).rgb, b = B.sample(c).level(0).toVar();
      let f = b.rgb; for (const [x, y] of [[0.7, 0.7], [-0.7, 0.7], [0.7, -0.7], [-0.7, -0.7]]) f = f.add(B.sample(c.add(this.dpx.mul(vec2(x, y)))).level(0).rgb);
      const k = max(smoothstep(0.4, 1.6, abs(coc(this.z(c)))), b.a);
      return vec4(mix(s, f.mul(0.2), k), 1);
    });
  }

  // ------------------------------------------------------------------ bloom
  buildBloom() {
    const n = this.q.level >= 3 ? 6 : this.q.level === 2 ? 5 : 4; this.mips = []; this.ups = [];
    for (let i = 0; i < n; i++) {
      const t = this.sizedTarget(1 / (2 << i));
      const src = i ? texture(this.mips[i - 1].t.texture) : this.final, px = V2();
      const m = this.pass('down' + i, () => {
        const c = uv(), s = (x, y) => safe(src.sample(c.add(px.mul(vec2(x, y)))).level(0).rgb);
        if (i === 0) {
          const g = [s(-1, -1), s(1, -1), s(-1, 1), s(1, 1)].map(v => min(v, vec3(48)).toVar());
          const w = g.map(v => float(1).div(lum(v).add(1)));
          return vec4(g.reduce((a, v, k) => a.add(v.mul(w[k])), vec3(0)).div(w.reduce((a, v) => a.add(v))), 1);
        }
        if (this.q.level < 2) return vec4(s(-1, -1).add(s(1, -1)).add(s(-1, 1)).add(s(1, 1)).mul(0.25), 1);
        const o = s(0, 0).mul(0.125).add(s(-2, -2).add(s(2, -2)).add(s(-2, 2)).add(s(2, 2)).mul(0.03125)).add(s(0, -2).add(s(-2, 0)).add(s(2, 0)).add(s(0, 2)).mul(0.0625)).add(s(-1, -1).add(s(1, -1)).add(s(-1, 1)).add(s(1, 1)).mul(0.125));
        return vec4(o, 1);
      });
      this.mips[i] = { t, m, px };
    }
    // threshold lives in the upsample so that the same chain also meters exposure
    for (let i = n - 1; i >= 0; i--) {
      const t = this.sizedTarget(1 / (2 << i)), px = V2(), cur = texture(this.mips[i].t.texture), low = i < n - 1 ? texture(this.ups[i + 1].t.texture) : null;
      const ex = () => this.expo();
      const m = this.pass('up' + i, () => {
        const c = uv();
        const v = cur.sample(c).level(0).rgb.mul(ex()).toVar(), l = max(max(v.r, v.g), v.b);
        const k = this.u.bloomT, soft = l.sub(k.mul(0.5)).clamp(0, k), w = max(soft.mul(soft).div(k.mul(2)), l.sub(k)).div(max(l, 1e-4));
        const here = v.mul(w.mul(0.9).add(0.02));
        if (!low) return vec4(here, 1);
        let s = vec3(0);
        for (const [x, y, wt] of [[0, 0, 4], [1, 0, 2], [-1, 0, 2], [0, 1, 2], [0, -1, 2], [1, 1, 1], [-1, 1, 1], [1, -1, 1], [-1, -1, 1]]) s = s.add(low.sample(c.add(px.mul(vec2(x, y)))).level(0).rgb.mul(wt / 16));
        return vec4(here.mul(i === 0 ? 0.5 : 1).add(s), 1);
      });
      this.ups[i] = { t, m, px };
    }
    this.bloomTex = texture(this.ups[0].t.texture); this.bloomN = n;
  }

  // ------------------------------------------------------------------ exposure
  buildExposure() {
    const { u } = this, last = texture(this.mips[this.mips.length - 1].t.texture);
    this.exPass = this.pass('exposure', () => {
      const acc = float(0).toVar(), ws = float(0).toVar(), hiAcc = float(0).toVar();
      const n = 6;
      for (let y = 0; y < n; y++) for (let x = 0; x < n; x++) {
        const px = (x + 0.5) / n, py = (y + 0.5) / n, w = 1.2 - Math.min(1, Math.hypot(px - 0.5, (py - 0.5) * 1.2) * 1.8);
        const l = log2(lum(last.sample(vec2(px, py)).level(0).rgb).clamp(0.002, 30));
        acc.addAssign(l.mul(w)); ws.addAssign(w); hiAcc.addAssign(exp2(l).mul(w));
      }
      // between the geometric and the arithmetic mean, so that bright areas hold exposure back
      const avg = mix(acc.div(ws), log2(hiAcc.div(ws)), 0.35);
      const want = exp2(log2(u.auto.x).sub(avg).mul(u.auto.w)).clamp(u.auto.y, u.auto.z);
      const prev = this.exPrev.sample(vec2(0.5)).level(0).r;
      const rate = select(want.lessThan(prev), u.adapt.x.mul(1.8).min(1), u.adapt.x);
      const e = select(u.adapt.y.greaterThan(0.5).or(prev.lessThanEqual(0)), want, exp2(mix(log2(max(prev, 1e-3)), log2(want), rate)));
      return vec4(e, avg, 0, 1);
    });
  }
  expo() { return this.exCur.sample(vec2(0.5)).level(0).r.mul(this.u.exposure); }

  // ------------------------------------------------------------------ grade
  buildGrade() {
    const { u, q, G } = this, lite = q.level < 2;
    const src = c => this.final.sample(c).level(0).rgb;
    const wide = texture(this.mips[Math.max(0, this.mips.length - 3)].t.texture), wider = texture(this.mips[this.mips.length - 1].t.texture);
    const body = () => {
      const c0 = uv().toVar(), cc = c0.sub(0.5).toVar(), asp = this.res.x.div(this.res.y);
      const ca2 = vec2(cc.x.mul(asp), cc.y), rad = length(ca2).toVar();
      const par = u.paranoia, sus = u.suspect, t = u.time;
      const c = c0.toVar();
      // paranoia: the edges of the frame breathe and swim
      If(par.greaterThan(0.001), () => {
        const edge = rad.smoothstep(0.15, 0.9);
        const wob = vec2(sin(c0.y.mul(9).add(t.mul(1.7))).add(sin(c0.y.mul(23).sub(t.mul(2.3))).mul(0.4)), cos(c0.x.mul(8).add(t.mul(1.3))));
        const breathe = sin(t.mul(2.2)).mul(0.5).add(0.5).mul(0.02).add(0.03);
        c.assign(c0.sub(cc.mul(rad.mul(rad)).mul(breathe).mul(par).mul(2)).add(wob.mul(edge).mul(par).mul(0.006)));
      });
      If(sus.greaterThan(0.001), () => {
        // a slight barrel, like a surveillance lens, and the odd torn line
        c.subAssign(cc.mul(rad.mul(rad)).mul(sus).mul(0.06));
        const row = floor(c0.y.mul(120)), tick = floor(t.mul(12));
        c.x.addAssign(step(0.985, hash12(vec2(row, tick))).mul(hash12(vec2(tick, row)).sub(0.5)).mul(0.012).mul(sus).mul(G.motion));
      });
      const col = src(c).toVar();
      if (q.taa) {
        const n = src(c.add(vec2(0, this.px.y))).toVar(), s = src(c.sub(vec2(0, this.px.y))).toVar(), e = src(c.add(vec2(this.px.x, 0))).toVar(), w = src(c.sub(vec2(this.px.x, 0))).toVar();
        const lo = min(col, min(min(n, s), min(e, w))), hi = max(col, max(max(n, s), max(e, w)));
        const avg = n.add(s).add(e).add(w).mul(0.25);
        // contrast-adaptive: sharpen soft detail, leave hard edges
        const rng = lum(hi).sub(lum(lo)).div(lum(hi).add(0.05));
        col.assign(col.add(col.sub(avg).mul(u.sharp.mul(2.2)).mul(rng.oneMinus().saturate().mul(0.8).add(0.2)).mul(u.dofOn.mul(0.6).oneMinus())).clamp(lo, hi));
      }
      const caK = u.ca.add(par.mul(0.006)).add(sus.mul(0.002)).add(u.hurt.mul(0.004));
      if (!lite) {
        const o = cc.mul(caK).mul(rad.mul(2));
        col.assign(vec3(mix(col.r, src(c.add(o)).r, 0.85), col.g, mix(col.b, src(c.sub(o)).b, 0.85)));
      }
      If(par.greaterThan(0.01), () => { // double vision at the periphery
        const o = vec2(sin(t.mul(0.9)), cos(t.mul(0.7)).mul(0.5)).mul(0.012).mul(par);
        col.assign(mix(col, src(c.add(o)), rad.smoothstep(0.3, 0.9).mul(par).mul(0.45)));
      });

      const ex = this.expo().toVar();
      // local exposure: pull broad bright and dark regions toward the middle, keep their detail
      const base = log2(max(lum(mix(wide.sample(c).level(0).rgb, wider.sample(c).level(0).rgb, 0.4)).mul(ex), 1e-4)).sub(Math.log2(0.18));
      const lc = select(base.greaterThan(0), u.local.x, u.local.y);
      col.mulAssign(ex.mul(exp2(base.mul(lc.sub(1)).clamp(-2.5, 1.5))));
      col.addAssign(this.bloomTex.sample(c).level(0).rgb.mul(u.bloom.mul(3 / this.bloomN)));
      col.mulAssign(u.wb);

      // which pixels keep their colour under suspicion
      const hdrC = col.toVar();
      let o = acesFilmicToneMapping(col.mul(u.gain), float(1)).toVar();
      o.assign(max(o.mul(u.lift.oneMinus()).add(u.lift), vec3(0)));
      o.assign(pow(o, u.gamma.reciprocal()));
      const l0 = lum(o).toVar();
      o.mulAssign(mix(u.shadows, u.highs, l0.smoothstep(0.02, 0.5)));
      o.assign(max(mix(vec3(lum(o)), o, u.sat), vec3(0)));

      const vigR = length(cc.mul(vec2(1, 0.9))).toVar();
      If(sus.greaterThan(0.001), () => {
        const mx = max(max(hdrC.r, hdrC.g), hdrC.b), mn = min(min(hdrC.r, hdrC.g), hdrC.b), ch = mx.sub(mn).div(max(mx, 1e-4));
        // pure reds survive; skin, brick and lamplight do not
        const red = max(hdrC.g, hdrC.b.mul(0.8)).div(max(hdrC.r, 1e-4)).smoothstep(0.1, 0.2).oneMinus().mul(hdrC.r.smoothstep(0.01, 0.05));
        let keep = red;
        if (this.gbuf) {
          const g = this.T.normal.sample(c).level(0);
          keep = max(red, decodeClue(g));
        }
        // very saturated, glowing marks of any hue (clues drawn by effects)
        const vivid = ch.smoothstep(0.8, 0.92).mul(mx.smoothstep(0.6, 1.5)).mul(step(hdrC.r.mul(0.9), max(hdrC.g, hdrC.b)));
        keep = max(keep, vivid.mul(this.gbuf ? 0.6 : 0.9)).toVar();
        let g1 = lum(o).toVar();
        if (this.gbuf && !lite) { // edge trace
          const d = this.px.mul(1.5), z0 = this.z(c);
          const ez = abs(this.z(c.add(vec2(d.x, 0))).sub(z0)).add(abs(this.z(c.add(vec2(0, d.y))).sub(z0))).div(z0);
          g1.addAssign(ez.smoothstep(0.04, 0.3).mul(0.10));
        }
        const film = g1.mul(1.25).sub(0.02).max(0);
        const mono = vec3(film.mul(0.86), film.mul(0.97), film.mul(1.04));
        // tone map clues by their strongest channel so that bright ones keep their hue
        const hue = hdrC.div(max(mx, 1e-4)), lvl = mx.div(mx.add(0.35)).mul(0.95).max(lum(o).min(0.9));
        const kept = mix(vec3(lum(hue)), hue, 1.15).max(0).mul(lvl);
        const scan = sin(c0.y.mul(this.res.y).mul(1.6)).mul(0.06).add(0.97);
        const roll = fract(c0.y.sub(t.mul(0.12))).smoothstep(0.0, 0.08).oneMinus().mul(0.04);
        o.assign(mix(o, mix(mono.mul(scan).add(roll), kept, keep), sus));
      });
      If(par.greaterThan(0.001), () => {
        const l = lum(o);
        o.assign(mix(o, mix(vec3(l), o, 0.7).mul(vec3(1.04, 0.97, 0.95)), par.mul(0.7)));
      });

      let s = sRGBTransferOETF(o.clamp(0, 1)).toVar();
      // contrast about mid grey with soft ends
      const con = u.con.add(sus.mul(0.15)).add(par.mul(0.08));
      s.assign(mix(s, s.mul(s).mul(s.mul(-2).add(3)), con.sub(1).mul(2.2).clamp(0, 1)));
      s.assign(mix(s, s.sub(0.5).mul(con).add(0.5), step(con, 1)));
      s.assign(s.sub(0.45).mul(max(con.sub(1.45), 0).add(1)).add(0.45));

      const pulse = sin(t.mul(5.0)).mul(0.5).add(0.5).mul(par).mul(0.08);
      const vig = u.vig.add(par.mul(0.45)).add(pulse).add(sus.mul(0.3));
      const vm = vigR.smoothstep(mix(float(0.3), float(0.18), par), 0.85);
      s.mulAssign(vm.mul(vig).saturate().oneMinus());
      s.assign(mix(s, vec3(0.12, 0.0, 0.0), vm.mul(par).mul(0.35)));

      If(u.hurt.greaterThan(0.001), () => {
        const h = vigR.smoothstep(0.25, 0.75).mul(u.hurt);
        s.assign(mix(mix(s, vec3(lum(s)), u.hurt.mul(0.4)), vec3(0.55, 0.03, 0.02), h.mul(0.85)));
      });
      s.assign(s.add(u.flashC.mul(u.flash)));

      const gp = screenCoordinate.xy.floor(), tf = fract(t.mul(7.31)).mul(311);
      const gn = hash12(gp.add(tf)).add(hash12(gp.mul(1.37).add(tf.mul(0.7)).add(17))).sub(1);
      const gl = lum(s);
      s.addAssign(gn.mul(u.grain.add(sus.mul(0.09)).add(par.mul(0.03))).mul(gl.mul(0.7).oneMinus()).mul(gl.mul(8).saturate().mul(0.7).add(0.3)));
      return vec4(s.clamp(0, 1).mul(u.fade.oneMinus()), 1);
    };
    if (!q.taa && this.A.fxaa) {
      this.ldr = this.sizedTarget(1, { type: THREE.UnsignedByteType });
      this.grade = this.pass('grade', body);
      this.aa = this.pass('fxaa', () => vec4(this.A.fxaa(texture(this.ldr.texture)).rgb, 1));
    } else this.grade = this.pass('grade', body);
  }

  // ------------------------------------------------------------------ control
  setLook(look = {}, night = 0) {
    const u = this.u, g = { ...(GRADES[look.grade] || (night > 0.5 && look.grade === undefined ? GRADES.night : {})), ...(typeof look.grade === 'object' ? look.grade : {}), ...look };
    const set3 = (n, v, d) => n.value.set(...(typeof v === 'number' ? [v, v, v] : rgb(v, d)));
    const temp = num(g.temp ?? g.temperature), tint = rgb(g.tint, [1, 1, 1]), gm = num(g.green);
    u.wb.value.set(tint[0] * (1 + temp * 0.18), tint[1] * (1 + gm * 0.12), tint[2] * (1 - temp * 0.18));
    u.sat.value = num(g.saturation ?? g.sat, 1); u.con.value = num(g.contrast, 1.04); u.vig.value = num(g.vignette, 0.25);
    u.bloom.value = num(g.bloom, 0.14); u.bloomT.value = num(g.bloomThreshold, 1.0);
    u.grain.value = num(g.grain, 0.018); u.ca.value = num(g.aberration ?? g.ca, 0.0008); u.sharp.value = num(g.sharpen, this.q.taa ? 0.35 : 0);
    set3(u.lift, g.lift, [0, 0, 0]); set3(u.gamma, g.gamma, [1, 1, 1]); set3(u.gain, g.gain, [1, 1, 1]);
    set3(u.shadows, g.shadows, [1, 1, 1]); set3(u.highs, g.highlights ?? g.highs, [1, 1, 1]);
    u.ao.value = num(g.ao, 0.75); u.contact.value = num(g.contact, 0.7); u.ssr.value = num(g.ssr, 1); u.gi.value = num(g.gi, 0.2); u.scatter.value = num(g.scatter, 1);
    this.blurK = num(g.motionBlur, 0.5);
    if (this.aoNode) this.aoNode.radius.value = num(g.aoRadius, 0.6);
    const ae = g.autoExposure ?? g.auto ?? {};
    const on = ae !== false && ae !== 0, a = typeof ae === 'object' ? ae : {};
    u.auto.value.set(num(a.key, 0.13 - 0.03 * night), on ? num(a.min, 0.55) : 1, on ? num(a.max, 1.6 - 0.4 * night) : 1, on ? num(a.strength, typeof ae === 'number' ? ae : 0.6) : 0);
    this.adaptSpeed = num(a.speed, 1.5);
    const lt = g.localTone ?? g.local;
    u.local.value.set(num(lt?.highs ?? (typeof lt === 'number' ? 1 - lt : undefined), 0.82), num(lt?.lows ?? (typeof lt === 'number' ? 1 - lt * 0.5 : undefined), 0.92 + 0.06 * night));
  }

  setSize(w, h) {
    w = Math.max(8, Math.floor(w)); h = Math.max(8, Math.floor(h));
    if (w === this.w && h === this.h) return;
    this.w = w; this.h = h; this.rt.setSize(w, h); this.px.value.set(1 / w, 1 / h); this.res.value.set(w, h);
    for (const [t, k] of this.sized) t.setSize(Math.max(1, Math.ceil(w * k)), Math.max(1, Math.ceil(h * k)));
    this.hp?.value.set(2 / w, 2 / h); this.dpx?.value.set(2 / w, 2 / h);
    if (this.volRT) this.vpx.value.set(1 / this.volRT[0].width, 1 / this.volRT[0].height);
    this.mips.forEach((m, i) => { const s = i ? this.mips[i - 1].t : this.rt; m.px.value.set(1 / s.width, 1 / s.height); });
    this.ups.forEach((m, i) => { const s = this.ups[i + 1]?.t || m.t; m.px.value.set(1 / s.width, 1 / s.height); });
  }

  drawScene(scene) {
    const r = this.r, cam = this.cam;
    if (this.taa) this.taa.setViewOffset(this.w, this.h);
    this.proj.value.copy(cam.projectionMatrix); this.iproj.value.copy(cam.projectionMatrixInverse);
    this.view.value.copy(cam.matrixWorldInverse); this.world.value.copy(cam.matrixWorld); this.eye.value.setFromMatrixPosition(cam.matrixWorld);
    this.nf.value.set(cam.near, cam.far);
    r.setRenderTarget(this.rt);
    if (this.mrt) {
      // opaque first; then whatever is see-through, without disturbing the surface buffers
      r.setMRT(this.mrt); r.transparent = false; r.render(scene, cam); r.transparent = true;
      const bg = scene.background, bgn = scene.backgroundNode, auto = scene.matrixWorldAutoUpdate;
      scene.background = null; scene.backgroundNode = null; scene.matrixWorldAutoUpdate = false;
      r.autoClear = false; r.opaque = false;
      if (this.W?.lateSolid || this.G.lateSolid) {
        // water, and solid things that refract (eyes, lenses): drawn after the opaque scene but part of the surface buffers
        this._solid ||= (o, s, c, g, m, ...a) => { if (lateSolid(m)) r.renderObject(o, s, c, g, m, ...a); };
        this._rest ||= (o, s, c, g, m, ...a) => { if (!lateSolid(m)) r.renderObject(o, s, c, g, m, ...a); };
        r.setRenderObjectFunction(this._solid); r.render(scene, cam);
        r.setRenderObjectFunction(this._rest);
      }
      r.setMRT(this.mrtKeep); r.render(scene, cam);
      r.setRenderObjectFunction(null);
      r.autoClear = true; r.opaque = true; scene.background = bg; scene.backgroundNode = bgn; scene.matrixWorldAutoUpdate = auto;
      r.setMRT(null);
    } else r.render(scene, cam);
    if (this.taa) this.taa.clearViewOffset();
  }

  render(scene, dt, target = null) {
    const { r, u, E, G } = this, fx = E.fx, cf = E.comfort || {};
    const k = v => clamp(+v || 0, 0, 1);
    // the game scales these by the comfort settings before handing them over
    u.suspect.value = k(fx.suspect.value); u.paranoia.value = k(fx.paranoia.value);
    u.fade.value = k(fx.fade.value); u.flash.value = k(cf.flash ?? 1) > 0 ? k(fx.flash.value) : 0; u.hurt.value = k(fx.hurt.value);
    u.exposure.value = Math.max(0, +fx.exposure.value || 0) * (G.baseExposure ?? 1); u.time.value = E.time % 1000;
    u.blur.value = this.blurK * k(cf.motion ?? 1) * (this.cut ? 0 : 1);

    // a jump of the camera is a cut: drop history
    const p = _p.setFromMatrixPosition(this.cam.matrixWorld), f = this.cam.getWorldDirection(_f);
    this._lp ||= p.clone(); this._lf ||= f.clone();
    this.cut = this.reset || p.distanceToSquared(this._lp) > 4 || f.dot(this._lf) < 0.7;
    this._lp.copy(p); this._lf.copy(f);
    if (this.cut) { u.blur.value = 0; this.settle = 3; if (this.taa) this.taa._historyRenderTarget.setSize(1, 1); }
    this.reset = false;

    const tm = r.toneMapping, cs = r.outputColorSpace;
    r.toneMapping = THREE.NoToneMapping; r.outputColorSpace = THREE.LinearSRGBColorSpace;
    this.drawScene(scene);
    if (this.fxPass) this.draw(this.fxPass, this.fxRT);
    const volOn = !!(this.volPass && u.vol.value.x > 0);
    u.volOn.value = volOn ? 1 : 0;
    if (volOn) { this.draw(this.volPass, this.volRT[0]); this.draw(this.volBlur, this.volRT[1]); }
    this.draw(this.comp, this.hdrRT);

    let out = this.hdrRT.texture;
    if (this.taa) { this.draw(this.taaKick ||= this.pass('taa', () => this.src), this.kickRT ||= this.target(1, 1)); out = this.src.value; }
    const ap = k(fx.aperture.value);
    u.dofOn.value = 0;
    if (this.dofPre && ap > 0.01) {
      u.focus.value = Math.max(0.1, +fx.focus.value || 6);
      // longer lenses blur more, as on film
      u.cocK.value = ap * 1.6 * clamp(45 / this.cam.fov, 0.6, 1.8); u.dofOn.value = 1;
      this.draw(this.dofPre, this.dofA); this.draw(this.dofGather, this.dofB); this.draw(this.dofOut, this.lensRT); out = this.lensRT.texture;
    } else if (this.blurPass && u.blur.value > 0.01) { this.blurSrc.value = out; this.draw(this.blurPass, this.lensRT); out = this.lensRT.texture; }
    this.final.value = out;

    for (const m of this.mips) this.draw(m.m, m.t);
    this.exRT.reverse(); this.exPrev.value = this.exRT[0].texture; this.exCur.value = this.exRT[1].texture;
    u.adapt.value.set(1 - Math.exp(-Math.max(dt, 0) * this.adaptSpeed), this.settle > 0 ? 1 : 0); if (this.settle > 0) this.settle--;
    this.draw(this.exPass, this.exRT[1]);
    for (let i = this.ups.length - 1; i >= 0; i--) this.draw(this.ups[i].m, this.ups[i].t);
    if (this.aa) { this.draw(this.grade, this.ldr); this.draw(this.aa, target); } else this.draw(this.grade, target);
    r.setRenderTarget(null);
    r.toneMapping = tm; r.outputColorSpace = cs;
  }

  dispose() { for (const o of this.owned) o.dispose?.(); this.owned = []; this.rt.depthTexture.dispose(); }
}
const _p = new THREE.Vector3(), _f = new THREE.Vector3();
const lateSolid = m => m._late || (!m.transparent && m.depthWrite && !m.isSurface && (m.transmission > 0 || !!m.transmissionNode || !!m.backdropNode));
const clampN = (x, a, b) => min(max(x, a), b);
