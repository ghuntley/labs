// HDR post-processing chain: AO, volumetrics, motion blur, depth of field, auto exposure,
// bloom and halation, antialiasing, lens, 3D LUT grade and the gameplay channels.
import * as THREE from '../vendor/three.module.min.js';
import * as S from './postshaders.js';
import { buildLUT, LUT_SIZE } from './grade.js';
import { TUNE } from './tuning.js';
import { G } from './shaders.js';

const v4 = (x = 0, y = 0, z = 0, w = 0) => ({ value: new THREE.Vector4(x, y, z, w) });
const v2 = () => ({ value: new THREE.Vector2() });
const v3 = (x = 1, y = 1, z = 1) => ({ value: new THREE.Vector3(x, y, z) });
const tx = () => ({ value: null });
const f1 = (x = 0) => ({ value: x });
const m4 = () => ({ value: new THREE.Matrix4() });

export function createPost(R, globals) {
  const r3 = R.renderer;
  const hdr = r3.extensions.has('EXT_color_buffer_float') || r3.extensions.has('EXT_color_buffer_half_float');
  const TYPE = hdr ? THREE.HalfFloatType : THREE.UnsignedByteType;
  const geo = new THREE.BufferGeometry(); geo.setAttribute('position', new THREE.Float32BufferAttribute([-1, -1, 0, 3, -1, 0, -1, 3, 0], 3));
  const quad = new THREE.Mesh(geo); quad.frustumCulled = false;
  const qcam = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1);
  const one = new THREE.DataTexture(new Uint16Array([15360, 0, 0, 15360]), 1, 1, THREE.RGBAFormat, THREE.HalfFloatType); one.needsUpdate = true;
  const black = new THREE.DataTexture(new Uint8Array([0, 0, 0, 0]), 1, 1); black.needsUpdate = true;
  globals.U.mxHist.value = black;

  const cam = v4(0.05, 2000, 1, 1), tDepth = tx();
  const mats = new Map();
  function pass(name, frag, uniforms, defines = {}) {
    const key = name + JSON.stringify(defines);
    let m = mats.get(key);
    if (!m) { m = new THREE.ShaderMaterial({ name: 'mx:' + name, vertexShader: S.VERT, fragmentShader: frag, uniforms: { cam, tDepth, ...uniforms }, defines, depthTest: false, depthWrite: false, blending: THREE.NoBlending, toneMapped: false }); mats.set(key, m); }
    return m;
  }
  function draw(m, target) { quad.material = m; r3.setRenderTarget(target); r3.render(quad, qcam); }
  const rt = (w, h, o = {}) => new THREE.WebGLRenderTarget(Math.max(1, Math.round(w)), Math.max(1, Math.round(h)), { type: TYPE, depthBuffer: false, minFilter: THREE.LinearFilter, magFilter: THREE.LinearFilter, generateMipmaps: false, ...o });
  const NEAR = { minFilter: THREE.NearestFilter, magFilter: THREE.NearestFilter };

  // ---------------------------------------------------------------- LUTs
  const luts = new Map();
  function lut(grade) {
    const key = JSON.stringify(grade);
    let t = luts.get(key);
    if (t) { luts.delete(key); luts.set(key, t); return t; }
    const f = buildLUT(grade), d = new Uint8Array(f.length);
    for (let i = 0; i < f.length; i++) d[i] = Math.round(f[i] * 255);
    t = new THREE.Data3DTexture(d, LUT_SIZE, LUT_SIZE, LUT_SIZE);
    t.format = THREE.RGBAFormat; t.type = THREE.UnsignedByteType; t.minFilter = t.magFilter = THREE.LinearFilter; t.unpackAlignment = 1; t.generateMipmaps = false; t.needsUpdate = true;
    luts.set(key, t);
    if (luts.size > 10) for (const [k, o] of luts) { if (o !== P.lutA && o !== P.lutB && o !== t) { o.dispose(); luts.delete(k); break; } }
    return t;
  }

  let T = {};
  const free = () => { for (const k in T) for (const t of [].concat(T[k])) t?.dispose?.(); T = {}; globals.U.mxHist.value = black; };
  const vp = new THREE.Matrix4(), prevVP = new THREE.Matrix4(), inv = new THREE.Matrix4();
  let expI = 0, histI = 0, frame = 0;

  const P = {
    hdr, w: 0, h: 0, lutA: null, lutB: null, lutMix: 1, snap: true, histValid: false, focus: 5, debug: {},
    get target() { return T.scene; },
    get targets() { return T; },
    setGrade(grade, instant) {
      const t = lut(grade);
      if (t === P.lutB) { if (instant) { P.lutA = t; P.lutMix = 1; } return; }
      P.lutA = instant || !P.lutB ? t : P.lutB; P.lutB = t; P.lutMix = instant ? 1 : 0;
    },
    setSize(w, h) {
      const q = R.q, key = `${w}x${h}:${q.tier}`;
      if (P.key === key) return; P.key = key; P.w = w; P.h = h;
      const keepExp = T.exp; if (keepExp) delete T.exp;
      free();
      const samples = Math.min(q.msaa, r3.capabilities.maxSamples || 0);
      const depth = new THREE.DepthTexture(w, h, THREE.UnsignedIntType); depth.minFilter = depth.magFilter = THREE.NearestFilter;
      T.scene = rt(w, h, { depthBuffer: true, depthTexture: depth, samples });
      tDepth.value = depth;
      P.histValid = false;
      if (!q.post) return;
      const hw = Math.ceil(w / 2), hh = Math.ceil(h / 2);
      T.a = rt(w, h); T.b = rt(w, h);
      T.prep = [rt(hw, hh, q.ssr ? { generateMipmaps: true, minFilter: THREE.LinearMipmapLinearFilter } : {}), ...(q.ssr ? [rt(hw, hh, { generateMipmaps: true, minFilter: THREE.LinearMipmapLinearFilter })] : [])];
      if (q.ao) { T.ao = rt(hw, hh, NEAR); T.ao2 = rt(hw, hh, NEAR); }
      if (q.vol) { T.vol = rt(hw, hh); T.vol2 = rt(hw, hh); }
      if (q.dof) { T.dof = rt(hw, hh); T.dof2 = rt(hw, hh); }
      T.down = []; T.up = [];
      let bw = hw, bh = hh;
      for (let i = 0; i < q.bloom && bw >= 4 && bh >= 4; i++) { T.down.push(rt(bw, bh)); T.up.push(rt(bw, bh)); bw = Math.ceil(bw / 2); bh = Math.ceil(bh / 2); }
      T.blur = [rt(w / 2, h / 2), rt(w / 4, h / 4), rt(w / 8, h / 8), rt(w / 16, h / 16), rt(w / 4, h / 4), rt(w / 2, h / 2)];
      if (hdr) { T.meter = rt(16, 16, NEAR); T.exp = keepExp || [rt(1, 1, NEAR), rt(1, 1, NEAR)]; if (!keepExp) P.snap = true; }
    },
    reset() { T = {}; P.key = ''; P.snap = true; globals.U.mxHist.value = black; },
    dispose() { free(); for (const m of mats.values()) m.dispose(); for (const t of luts.values()) t.dispose(); },

    // Called before the scene is drawn.
    begin(camera, cut) {
      vp.multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse);
      if (cut) P.histValid = false;
      const e = camera.projectionMatrix.elements;
      cam.value.set(camera.near, camera.far, 1 / e[0], 1 / e[5]);
      globals.U.mxPrevVP.value.copy(prevVP);
      const s = globals.get(G.MISC2);
      if (!P.histValid || !T.prep || T.prep.length < 2 || P.debug.nossr) s[0] = 0;
      else { const h = T.prep[histI]; globals.U.mxHist.value = h.texture; globals.set(G.SSRP, 1 / h.width, 1 / h.height, camera.near, camera.far); }
    },

    // f: frame params assembled by the renderer.
    render(camera, f) {
      const q = R.q, L = f.look, C = f.fx, D = P.debug;
      frame++;
      const ac = r3.autoClear; r3.autoClear = false;
      let src = T.scene, alt = T.a;
      const swap = () => { src = alt; alt = alt === T.a ? T.b : T.a; };
      let expTex = one, bloomTex = black, blurTex = black;

      if (q.post && T.a) {
        const hw = T.prep[0].width, hh = T.prep[0].height;
        const useAO = !!T.ao && L.ao > 0 && !D.noao;
        const useVol = !!T.vol && !D.novol && (f.vol.on || f.volumes.count > 0);
        if (useAO || T.prep.length > 1) {
          histI = T.prep.length > 1 ? 1 - histI : 0;
          const m = pass('prep', S.PREP, { tColor: tx(), texel: v2() });
          m.uniforms.tColor.value = src.texture; m.uniforms.texel.value.set(1 / P.w, 1 / P.h); draw(m, T.prep[histI]);
        }
        if (useAO) {
          const m = pass('ao', S.AO, { tPrep: tx(), texel: v2(), aoP: v4() }, { SLICES: q.ao >= 12 ? 3 : 2, STEPS: q.ao >= 16 ? 6 : q.ao >= 12 ? 5 : 4 });
          m.uniforms.tPrep.value = T.prep[histI].texture; m.uniforms.texel.value.set(1 / hw, 1 / hh); m.uniforms.aoP.value.set(L.aoRadius ?? 0.9, 1, 0, hh * 0.18);
          draw(m, T.ao);
          const b = pass('aoblur', S.AOBLUR, { tAO: tx(), dir: v2() });
          b.uniforms.tAO.value = T.ao.texture; b.uniforms.dir.value.set(1 / hw, 0); draw(b, T.ao2);
          b.uniforms.tAO.value = T.ao2.texture; b.uniforms.dir.value.set(0, 1 / hh); draw(b, T.ao);
        }
        if (useVol) {
          const V = f.vol;
          if (V.on) {
            const sh = V.cascades, sp = V.spots;
            const m = pass('vol', S.VOL, {
              mxG: globals.U.mxG, mxLights: globals.U.mxLights, mxGI: globals.U.mxGI, tNoise: globals.U.mxNoise, camWorld: m4(), v0: v4(), v1: v4(), v2: v4(), sunC: v3(), ambC: v3(), tint: v3(),
              tSh0: tx(), mSh0: m4(), tSh1: tx(), mSh1: m4(), tSp0: tx(), mSp0: m4(), tSp1: tx(), mSp1: m4(), tSp2: tx(), mSp2: m4(),
              spA: { value: [0, 1, 2].map(() => new THREE.Vector4()) }, spB: { value: [0, 1, 2].map(() => new THREE.Vector4()) }, spC: { value: [0, 1, 2].map(() => new THREE.Vector4()) },
            }, { STEPS: q.vol, SSTEPS: Math.max(6, q.vol >> 1), CASC: sh.length, SPOTS: sp.length, LTEX: q.detail >= 3 ? 2 : 1 });
            const U = m.uniforms;
            U.camWorld.value.copy(camera.matrixWorld);
            U.v0.value.set(V.density, V.aniso, V.ambient, V.dist); U.v1.value.set(V.sun, V.lights, V.noise, 0); U.v2.value.set(V.height, V.falloff, 0, 0);
            U.sunC.value.set(V.sunC.r, V.sunC.g, V.sunC.b); U.ambC.value.set(V.ambC.r, V.ambC.g, V.ambC.b); U.tint.value.set(V.tint.r, V.tint.g, V.tint.b);
            sh.forEach((l, i) => { U['tSh' + i].value = l.shadow.map.texture; U['mSh' + i].value.copy(l.shadow.matrix); });
            sp.forEach((s, i) => {
              U['tSp' + i].value = s.light.shadow.map.texture; U['mSp' + i].value.copy(s.light.shadow.matrix);
              U.spA.value[i].set(s.light.position.x, s.light.position.y, s.light.position.z, s.light.distance);
              U.spB.value[i].set(s.light.color.r, s.light.color.g, s.light.color.b, s.k);
              U.spC.value[i].set(s.dir.x, s.dir.y, s.dir.z, Math.cos(s.light.angle));
            });
            draw(m, T.vol);
          } else { r3.setRenderTarget(T.vol); r3.setClearColor(0x000000, 0); r3.clear(true, false, false); r3.setClearColor(f.clear, 1); }
          if (f.volumes.count > 0) {
            f.volumes.shared.depthTex.value = tDepth.value; f.volumes.shared.res.value.set(1 / hw, 1 / hh, camera.near, camera.far);
            r3.setRenderTarget(T.vol); r3.render(f.volumes.scene, camera);
          }
          const b = pass('volblur', S.VOLBLUR, { tVol: tx(), dir: v2() });
          b.uniforms.tVol.value = T.vol.texture; b.uniforms.dir.value.set(1 / hw, 0); draw(b, T.vol2);
          b.uniforms.tVol.value = T.vol2.texture; b.uniforms.dir.value.set(0, 1 / hh); draw(b, T.vol);
        }
        if (useAO || useVol) {
          const m = pass('compose', S.COMPOSE, { tColor: tx(), tAO: tx(), tVol: tx(), half_: v2(), cp: v4() });
          const U = m.uniforms; U.tColor.value = src.texture; U.tAO.value = useAO ? T.ao.texture : black; U.tVol.value = useVol ? T.vol.texture : black;
          U.half_.value.set(1 / hw, 1 / hh); U.cp.value.set(Math.min(1.5, L.ao), useVol ? 1 : 0, useAO ? 1 : 0, f.exposure * f.estExposure);
          draw(m, alt); swap();
        }

        // exposure
        if (T.meter) {
          const auto = TUNE.autoExposure && (L.ev[0] !== 0 || L.ev[1] !== 0) && !D.noexp;
          if (auto) {
            const m = pass('meter', S.METER, { tSrc: tx(), cell: v2() });
            m.uniforms.tSrc.value = src.texture; m.uniforms.cell.value.set(1 / 16, 1 / 16); draw(m, T.meter);
            const a = pass('adapt', S.ADAPT, { tMeter: tx(), tPrev: tx(), ep: v4(), er: v4() });
            a.uniforms.tMeter.value = T.meter.texture; a.uniforms.tPrev.value = T.exp[expI].texture;
            a.uniforms.ep.value.set(Math.log2(f.key), L.ev[0], L.ev[1], L.adapt ?? 0.8);
            const k = f.cut ? 4 : 1;
            a.uniforms.er.value.set(1 - Math.exp(-f.rdt * TUNE.adaptUpPerSec * k), 1 - Math.exp(-f.rdt * TUNE.adaptDownPerSec * k), P.snap ? 1 : 0, 0);
            expI = 1 - expI; draw(a, T.exp[expI]); expTex = T.exp[expI].texture; P.snap = false;
          } else P.snap = true;
        }

        // antialiasing
        if (!D.noaa && (q.msaa === 0 || q.aa !== false) && TUNE.fxaa !== false) {
          const m = pass('fxaa', S.FXAA, { tSrc: tx(), tExp: tx(), texel: v2(), expo: f1(1) });
          m.uniforms.tSrc.value = src.texture; m.uniforms.tExp.value = expTex; m.uniforms.expo.value = f.exposure; m.uniforms.texel.value.set(1 / P.w, 1 / P.h);
          draw(m, alt); swap();
        }

        // motion blur
        const shutter = q.mblur && P.histValid && f.rdt > 0 && !D.nomblur ? TUNE.motionBlurShutter * C.motionBlur * Math.min(2, (1 / 60) / Math.max(f.rdt, 1 / 240)) * (L.motionBlur ?? 1) * (1 - C.slowmo * 0.5) : 0;
        const radial = q.mblur ? C.warp * 0.03 : 0;
        if (shutter > 0.01 || radial > 0.001) {
          const m = pass('mblur', S.MBLUR, { tColor: tx(), reproj: m4(), mb: v4(), keep: v4() }, { TAPS: q.mblur });
          m.uniforms.tColor.value = src.texture;
          m.uniforms.reproj.value.multiplyMatrices(prevVP, inv.copy(vp).invert());
          m.uniforms.mb.value.set(shutter, TUNE.motionBlurMaxPx / 1080, radial, P.w / P.h);
          m.uniforms.keep.value.set(f.focus, f.follow ? 1 : 0, 0, 0);
          draw(m, alt); swap();
        }

        // depth of field
        const ap = (f.aperture || 0) * TUNE.dofStrength * (L.dof ?? 1);
        P.focus = f.cut || !f.rdt || !P.dofOn ? f.focus : P.focus + (f.focus - P.focus) * (1 - Math.exp(-f.rdt * TUNE.dofFocusPerSec));
        P.dofOn = false;
        if (T.dof && ap > 0.02 && !D.nodof) {
          // thin lens on a 24 mm tall sensor; aperture 1 is about f/1.4 with a cinematic exaggeration
          const focal = 0.012 / cam.value.w, N = 1.2 / Math.max(ap, 0.05);
          const A = focal / N, S1 = Math.max(P.focus, focal * 2);
          const scale = (A * focal) / (S1 - focal) / 0.024 * hh * 0.5 * TUNE.dofBoost;
          const maxC = (TUNE.dofMaxPx / 1080) * P.h * 0.5;
          if (scale > 0.6) {
            P.dofOn = true;
            const a = pass('dofprep', S.DOFPREP, { tColor: tx(), texel: v2(), dof: v4() });
            a.uniforms.tColor.value = src.texture; a.uniforms.texel.value.set(1 / P.w, 1 / P.h); a.uniforms.dof.value.set(S1, scale, maxC, 0); draw(a, T.dof);
            const g = pass('dofgather', S.DOFGATHER, { tSrc: tx(), texel: v2(), dof: v4() }, { TAPS: q.dof });
            g.uniforms.tSrc.value = T.dof.texture; g.uniforms.texel.value.set(1 / hw, 1 / hh); g.uniforms.dof.value.set(S1, scale, Math.min(maxC, Math.max(2, scale * 1.5)), 0); draw(g, T.dof2);
            const x = pass('dofmix', S.DOFMIX, { tColor: tx(), tDof: tx(), texel: v2(), dof: v4() });
            x.uniforms.tColor.value = src.texture; x.uniforms.tDof.value = T.dof2.texture; x.uniforms.texel.value.set(1 / hw, 1 / hh); x.uniforms.dof.value.set(S1, scale, maxC, 0);
            draw(x, alt); swap();
          }
        }

        // bloom
        const down = pass('down', S.DOWN, { tSrc: tx(), tExp: tx(), texel: v2(), bp: v4() });
        const up = pass('up', S.UP, { tSrc: tx(), tBase: tx(), texel: v2(), spread: f1(0.6) });
        const dn = (from, to, first, th = 0) => { const U = down.uniforms; U.tSrc.value = from.texture; U.tExp.value = expTex; U.texel.value.set(1 / from.width, 1 / from.height); U.bp.value.set(th, th * 0.6 + 0.01, first, f.exposure); draw(down, to); };
        const upm = (from, base, to, s) => { const U = up.uniforms; U.tSrc.value = from.texture; U.tBase.value = base.texture; U.texel.value.set(1 / from.width, 1 / from.height); U.spread.value = s; draw(up, to); };
        if (T.down.length > 1 && !D.nobloom && (L.bloom > 0 || C.whiteoutBloom > 0)) {
          const th = L.bloomThreshold * (1 - C.whiteoutBloom * 0.8);
          dn(src, T.down[0], 1, th);
          for (let i = 1; i < T.down.length; i++) dn(T.down[i - 1], T.down[i], 0);
          let cur = T.down[T.down.length - 1];
          for (let i = T.down.length - 2; i >= 0; i--) { upm(cur, T.down[i], T.up[i], 0.65); cur = T.up[i]; }
          bloomTex = cur.texture;
        }
        if (C.blur > 0.001 || C.damage > 0.001) {
          const k = Math.max(C.blur, C.damage * 0.5), B = T.blur;
          dn(src, B[0], 0); dn(B[0], B[1], 0); dn(B[1], B[2], 0); dn(B[2], B[3], 0);
          upm(B[3], B[2], B[4], Math.min(1, Math.max(0, k * 2 - 1))); // B[4] is quarter size; fine as scratch
          const wide = B[4];
          upm(wide, B[1], B[5], Math.min(1, k * 1.6));
          blurTex = B[5].texture;
        }
      }

      const m = pass('final', S.FINAL, {
        tColor: tx(), tBloom: tx(), tExp: tx(), tBlur: tx(), tNoise: globals.U.mxNoise, tLutA: tx(), tLutB: tx(), texel: v2(),
        L0: v4(), L1: v4(), L2: v4(), F0: v4(), F1: v4(), F2: v4(), F3: v4(), F4: v4(), fadeC: v3(0, 0, 0), halC: v3(), flashC: v3(), slowC: v3(0.9, 1.04, 0.98),
      }, { Q: q.post });
      const U = m.uniforms;
      U.tColor.value = src.texture; U.tBloom.value = bloomTex; U.tExp.value = expTex; U.tBlur.value = blurTex;
      U.tLutA.value = P.lutA; U.tLutB.value = P.lutB; U.texel.value.set(1 / P.w, 1 / P.h);
      const exposure = f.exposure * (expTex === one ? f.estExposure : 1);
      U.L0.value.set(exposure, L.bloom * 2.2, L.halation, P.lutMix);
      const grain = D.nograin ? 0 : L.grain * (R.settings.grain ?? 1);
      U.L1.value.set(L.vignette, grain, L.aberration, L.distortion);
      U.L2.value.set(P.dofOn ? L.sharpen * 0.5 : L.sharpen, f.time, Math.floor(f.realTime * 24) % 64, P.w / P.h);
      U.F0.value.set(C.fade, C.flash * TUNE.flashGain, C.desat, C.blur);
      U.F1.value.set(C.damage, C.damagePulse * (0.5 + 0.5 * Math.sin(f.realTime * TUNE.damagePulseHz * 6.2832)), C.whiteout, C.whiteoutBloom);
      U.F2.value.set(C.slowmo, C.warp, C.glitch, C.glitchMove);
      U.F3.value.set(C.glitchShake, Math.floor(f.realTime * TUNE.glitchHz * (0.35 + 0.65 * C.flashK)) % 997, f.letterbox, f.codeOverlay);
      U.F4.value.set(C.vignette, C.aberration, 0, bloomTex === black ? 0 : 1);
      U.fadeC.value.set(f.fadeC[0], f.fadeC[1], f.fadeC[2]);
      U.halC.value.set(f.halC.r, f.halC.g, f.halC.b);
      U.flashC.value.set(f.flashC[0], f.flashC[1], f.flashC[2]);
      draw(m, null);
      r3.autoClear = ac;
      prevVP.copy(vp); P.histValid = true;
    },
  };
  return P;
}
