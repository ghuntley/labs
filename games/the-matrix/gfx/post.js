// HDR post-processing chain: AO, volumetrics, motion blur, depth of field, auto exposure,
// bloom and halation, antialiasing, lens, 3D LUT grade and the gameplay channels.
import * as THREE from '../vendor/three.module.min.js';
import * as S from './postshaders.js';
import { createGradeTables } from './gradetables.js';
import { TUNE } from './tuning.js';
import { G } from './shaders.js';
import { glyphAtlas } from './codevision.js';
import { hdrStandIn } from './hook.js';
import { trimmedMean } from './exposure.js';
import { lensFrame, lensBlur } from './frame.js';
import { createTAA } from './taa.js';
import { createCloseup } from './closeup.js';
import * as LENS from './lensglsl.js';

const v4 = (x = 0, y = 0, z = 0, w = 0) => ({ value: new THREE.Vector4(x, y, z, w) });
const v2 = () => ({ value: new THREE.Vector2() });
const v3 = (x = 1, y = 1, z = 1) => ({ value: new THREE.Vector3(x, y, z) });
const tx = () => ({ value: null });
const f1 = (x = 0) => ({ value: x });
const m4 = () => ({ value: new THREE.Matrix4() });

export function createPost(R, globals) {
  const r3 = R.renderer;
  const hdr = R.hdr !== false;
  const TYPE = hdr ? THREE.HalfFloatType : THREE.UnsignedByteType;
  const geo = new THREE.BufferGeometry(); geo.setAttribute('position', new THREE.Float32BufferAttribute([-1, -1, 0, 3, -1, 0, -1, 3, 0], 3));
  const quad = new THREE.Mesh(geo); quad.frustumCulled = false;
  const qcam = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1);
  const one = new THREE.DataTexture(new Uint16Array([15360, 0, 0, 15360]), 1, 1, THREE.RGBAFormat, THREE.HalfFloatType); one.needsUpdate = true;
  const black = new THREE.DataTexture(new Uint8Array([0, 0, 0, 0]), 1, 1); black.needsUpdate = true;
  const noHist = hdrStandIn(hdr); globals.U.mxHist.value = noHist;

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
  const luts = createGradeTables();

  const finalU = {
        tColor: tx(), tBloom: tx(), tExp: tx(), tBlur: tx(), tNoise: globals.U.mxNoise, tLutA: tx(), tLutB: tx(), texel: v2(),
        L0: v4(), L1: v4(), L2: v4(), F0: v4(), F1: v4(), F2: v4(), F3: v4(), F4: v4(), fadeC: v3(0, 0, 0), halC: v3(), flashC: v3(), slowC: v3(0.9, 1.04, 0.98),
        T0: v4(1, 1, 1, 1), T1: v4(1, 1, 1, 1), T2: v4(1, 1, 1, 0.1), T3: v4(), T4: v4(),
      };
  let T = {};
  const taa = createTAA(R, { pass, draw, rt, NEAR });
  const closeup = createCloseup(R, globals, G.CLOSE), ctx = { pass, draw };
  const free = () => { closeup.free(); for (const k in T) for (const t of [].concat(T[k])) t?.dispose?.(); T = {}; taa.free(); globals.U.mxHist.value = noHist; };
  const vp = new THREE.Matrix4(), prevVP = new THREE.Matrix4(), inv = new THREE.Matrix4();
  let expI = 0, histI = 0, frame = 0, glyphs = null;
  const lens = {}, lensOut = {};

  // The metered exposure, for CPU-side consumers. Read back without stalling, except on cuts
  // during capture so that output stays deterministic.
  let rbBusy = false, rbGen = 0, rbT = null, rbAge = 0, rbWant = false, cubeT = null;
  const unpack = (b, i = 0) => ((b[i] + b[i + 1] / 255) / 255) * 32 - 16;
  const take = b => { P.metered = Math.pow(2, unpack(b)); P.lowered = (b[2] / 255) * 6 - 2; };
  function readback(t, snap, rdt) {
    rbAge += rdt;
    if (snap) { rbGen++; rbWant = true; }
    if (R.capture ? !(snap || rbAge >= 0.25) : rbBusy || (!rbWant && rbAge < TUNE.exposureReadSec)) return;
    rbAge = 0; rbWant = false;
    rbT ||= new THREE.WebGLRenderTarget(1, 1, { depthBuffer: false, ...NEAR });
    const m = pass('packexp', S.PACKEXP, { tExp: tx() }); m.uniforms.tExp.value = t.texture; draw(m, rbT);
    const buf = new Uint8Array(4);
    if (R.capture || !r3.readRenderTargetPixelsAsync) { r3.readRenderTargetPixels(rbT, 0, 0, 1, 1, buf); take(buf); return; }
    rbBusy = true; const gen = rbGen;
    r3.readRenderTargetPixelsAsync(rbT, 0, 0, 1, 1, buf).then(() => { if (gen === rbGen) take(buf); }).catch(() => {}).finally(() => { rbBusy = false; });
  }

  const P = {
    metered: 0, lowered: 0, // stops the low-key stage has taken away
    // Forget the metered value; the next frame snaps.
    resnap(keep = false) { P.snap = true; rbGen++; if (!keep) { P.metered = 0; P.lowered = 0; } },
    // Mean luminance around the horizon of a cubemap.
    measureCube(tex) {
      if (!hdr) return 0;
      cubeT ||= new THREE.WebGLRenderTarget(32, 8, { depthBuffer: false, ...NEAR });
      const m = pass('cubemeter', S.CUBEMETER, { tCube: tx() }); m.uniforms.tCube.value = tex;
      const ac = r3.autoClear, prev = r3.getRenderTarget(); r3.autoClear = false;
      draw(m, cubeT);
      const b = new Uint8Array(32 * 8 * 4); r3.readRenderTargetPixels(cubeT, 0, 0, 32, 8, b);
      r3.setRenderTarget(prev); r3.autoClear = ac; m.uniforms.tCube.value = null;
      const logs = []; for (let i = 0; i < b.length; i += 4) logs.push(unpack(b, i));
      return Math.pow(2, trimmedMean(logs) + TUNE.meterBias);
    },
    // lutA and lutB are a compatibility surface: fx/grade.js edits lutB in place (see gradetables.js).
    hdr, w: 0, h: 0, lutA: null, lutB: null, grade: luts.api, lutMix: 1, snap: true, histValid: false, focus: 5, playK: 0, farDof: false, debug: R.debug || {},
    taa, closeup, outW: 0, outH: 0, hooks: [],
    get target() { return T.scene; },
    get targets() { return T; },
    setGrade(grade, instant) {
      const t = luts.get(grade, [P.lutA, P.lutB]); luts.use(t);
      if (t === P.lutB) { if (instant) { P.lutA = t; P.lutMix = 1; } return; }
      P.lutA = instant || !P.lutB ? t : P.lutB; P.lutB = t; P.lutMix = instant ? 1 : 0;
    },
    // w, h: size the scene is drawn at. W, H: size it is shown at, larger only with temporal upscaling.
    setSize(w, h, W = w, H = h) {
      const q = R.q, temporal = !!(q.taa && q.post && hdr && TUNE.taa !== false && !P.debug.notaa && !P.debug.noaa);
      if (!temporal) { W = w; H = h; }
      const key = `${w}x${h}:${W}x${H}:${q.tier}:${temporal}`;
      if (P.key === key) return; P.key = key; P.w = w; P.h = h; P.outW = W; P.outH = H;
      const keepExp = T.exp; if (keepExp) delete T.exp;
      free();
      const samples = temporal ? 0 : Math.min(q.msaa, r3.capabilities.maxSamples || 0);
      const depth = new THREE.DepthTexture(w, h, THREE.UnsignedIntType); depth.minFilter = depth.magFilter = THREE.NearestFilter;
      T.scene = rt(w, h, { depthBuffer: true, depthTexture: depth, samples });
      // Without float targets an sRGB buffer keeps precision in the shadows.
      if (!hdr) T.scene.texture.colorSpace = THREE.SRGBColorSpace;
      // Copies taken mid-frame need an ordinary multisampled framebuffer.
      if (samples) r3.properties.get(T.scene).__useRenderToTexture = false;
      tDepth.value = depth;
      P.histValid = false;
      if (!q.post) { if (keepExp) for (const t of keepExp) t.dispose(); return; }
      const hw = Math.ceil(w / 2), hh = Math.ceil(h / 2);
      T.a = rt(w, h); T.b = rt(w, h);
      if (temporal) { taa.setSize(w, h, W, H); if (taa.up) { T.c = rt(W, H); T.d = rt(W, H); } }
      T.prep = [rt(hw, hh, q.ssr ? { generateMipmaps: true, minFilter: THREE.LinearMipmapLinearFilter } : {}), ...(q.ssr ? [rt(hw, hh, { generateMipmaps: true, minFilter: THREE.LinearMipmapLinearFilter })] : [])];
      if (T.prep.length > 1) { histI = 0; r3.initRenderTarget(T.prep[0]); globals.U.mxHist.value = T.prep[0].texture; }
      if (q.ao || q.contact) {
        const aw = q.aoDiv ? Math.ceil(w / q.aoDiv) : hw, ah = q.aoDiv ? Math.ceil(h / q.aoDiv) : hh;
        if (q.aoDiv) T.prep0 = rt(aw, ah);
        T.ao = rt(aw, ah, NEAR); T.ao2 = rt(aw, ah, NEAR);
      }
      if (q.vol) { T.vol = rt(hw, hh); T.vol2 = rt(hw, hh); }
      const ow = Math.ceil(W / 2), oh = Math.ceil(H / 2);
      if (q.dof) { T.dof = rt(ow, oh); T.dof2 = rt(ow, oh); }
      T.down = []; T.up = [];
      let bw = ow, bh = oh;
      for (let i = 0; i < q.bloom && bw >= 4 && bh >= 4; i++) { T.down.push(rt(bw, bh)); T.up.push(rt(bw, bh)); bw = Math.ceil(bw / 2); bh = Math.ceil(bh / 2); }
      T.blur = [rt(W / 2, H / 2), rt(W / 4, H / 4), rt(W / 8, H / 8), rt(W / 16, H / 16), rt(W / 4, H / 4), rt(W / 2, H / 2)];
      if (hdr) { T.meter = rt(16, 16, NEAR); T.exp = keepExp || [rt(3, 1, NEAR), rt(3, 1, NEAR)]; if (!keepExp) P.snap = true; }
    },
    reset() { T = {}; taa.drop(); closeup.drop(); rbT = null; cubeT = null; rbBusy = false; P.key = ''; P.resnap(); globals.U.mxHist.value = noHist; },
    trim() { luts.trim([P.lutA, P.lutB]); },
    dispose() { free(); rbGen++; rbT?.dispose(); cubeT?.dispose(); glyphs?.dispose(); one.dispose(); black.dispose(); noHist.dispose(); geo.dispose(); for (const m of mats.values()) m.dispose(); mats.clear(); luts.dispose(); },

    // Called before the scene is drawn.
    begin(camera, cut) {
      vp.multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse);
      if (cut) P.histValid = false;
      const e = camera.projectionMatrix.elements;
      cam.value.set(camera.near, camera.far, 1 / e[0], 1 / e[5]);
      lensFrame(P.w, P.h, cam.value.w, lens);
      if (taa.on) {
        lensFrame(P.outW, P.outH, cam.value.w, lensOut);
        const lost = taa.begin(camera, cut || !P.histValid);
        const ph = taa.phase % 64;
        globals.set(G.TAA, ph, (ph * 0.61803398875) % 1, 1, TUNE.taaLodBias - Math.log2(Math.max(1, taa.ratio)));
        globals.get(G.LIGHTS)[2] = ph * 5.588238;
        if (taa.velocity) { if (lost) taa.velocity.reset(); taa.velocity.begin(true); }
      } else { globals.set(G.TAA, 0, 0, 0, 0); globals.get(G.LIGHTS)[2] = 0; if (taa.velocity) taa.velocity.begin(false); }
      globals.U.mxPrevVP.value.copy(prevVP);
      { const v = globals.get(G.VIEW); v[0] = P.w; v[1] = P.h; v[2] = TUNE.strandMinPx; }
      const s = globals.get(G.MISC2);
      if (T.prep?.length > 1) globals.U.mxHist.value = T.prep[histI].texture;
      if (!P.histValid || !T.prep || T.prep.length < 2 || P.debug.nossr) s[0] = 0;
      else { const h = T.prep[histI]; globals.U.mxHist.value = h.texture; globals.set(G.SSRP, 1 / h.width, 1 / h.height, camera.near, camera.far); }
    },

    // f: frame params assembled by the renderer.
    render(camera, f) {
      const q = R.q, L = f.look, C = f.fx, D = P.debug;
      frame++;
      const ac = r3.autoClear; r3.autoClear = false;
      let src = T.scene, alt = T.a, pa = T.a, pb = T.b;
      const swap = () => { src = alt; alt = alt === pa ? pb : pa; };
      const temporal = taa.on && !!T.a;
      const OW = temporal ? P.outW : P.w, OH = temporal ? P.outH : P.h, oLens = temporal ? lensOut : lens;
      let expTex = one, bloomTex = black, blurTex = black;

      const codePass = () => {
        if (!(f.code > 0.001)) return;
        glyphs ||= glyphAtlas(q.post ? 48 : 24);
        if (!alt) { alt = T.a = rt(P.w, P.h); if (!hdr) alt.texture.colorSpace = THREE.SRGBColorSpace; }
        const m = pass('code', S.CODE, { tColor: tx(), tGlyph: tx(), tExp: tx(), camWorld: m4(), cp: v4(), cp2: v4() });
        const U = m.uniforms; U.tColor.value = src.texture; U.tGlyph.value = glyphs; U.tExp.value = expTex; U.camWorld.value.copy(camera.matrixWorld);
        U.cp.value.set(f.code, f.time, 0, f.exposure * (expTex === one ? f.estExposure : 1)); U.cp2.value.set(1 / P.w, 1 / P.h, f.codeOverlay, (44 * P.h) / lens.h);
        draw(m, alt); swap();
      };
      const postHooks = stage => {
        for (const fn of P.hooks) {
          if (!T.b) {
            const mk = () => { const t = rt(P.w, P.h); if (!hdr) t.texture.colorSpace = THREE.SRGBColorSpace; return t; };
            pa = T.a ||= mk(); pb = T.b = mk(); alt = src === pa ? pb : pa;
          }
          let done = false;
          try { done = fn({ stage, color: src.texture, depth: tDepth.value, target: alt, exposure: f.liveExposure || f.exposure * f.estExposure, exposureTex: expTex, code: f.code || 0, time: f.time, rdt: f.rdt, camera, width: P.w, height: P.h, renderer: r3 }); }
          catch (e) { console.warn('gfx: post hook', e); }
          r3.autoClear = false;
          if (done) swap();
        }
      };
      if (!(q.post && T.a)) { codePass(); postHooks('code'); }

      if (q.post && T.a) {
        const hw = T.prep[0].width, hh = T.prep[0].height;
        const ow = Math.ceil(OW / 2), oh = Math.ceil(OH / 2);
        if (temporal) taa.motion(camera, vp, prevVP, tDepth.value);
        taa.hair = temporal ? closeup.hair : null;
        let skin = null;
        if (temporal && closeup.wrote && closeup.render(ctx, src, alt, camera, taa.phase, f.liveExposure || 1)) { swap(); skin = closeup.targets.a.texture; }
        const noise = temporal ? (taa.phase % 64) * 5.588238 : 0;
        const useAO = !!T.ao && q.ao > 0 && L.ao > 0 && !D.noao && !(f.code > 0.99);
        const useCS = !!T.ao && !!f.contact?.on && !(f.code > 0.5);
        const useVol = !!T.vol && !D.novol && (f.vol.on || f.volumes.count > 0);
        let prep = null;
        if ((useAO || useCS) && T.prep0) {
          const m = pass('prep', S.PREP, { tColor: tx(), texel: v2() });
          m.uniforms.tColor.value = src.texture; m.uniforms.texel.value.set(0.5 / T.prep0.width, 0.5 / T.prep0.height); draw(m, T.prep0); prep = T.prep0;
        } else if (useAO || useCS || T.prep.length > 1) {
          histI = T.prep.length > 1 ? 1 - histI : 0;
          const m = pass('prep', S.PREP, { tColor: tx(), texel: v2() });
          m.uniforms.tColor.value = src.texture; m.uniforms.texel.value.set(1 / P.w, 1 / P.h); draw(m, T.prep[histI]); prep = T.prep[histI];
        }
        if (useAO || useCS) {
          const aw = T.ao.width, ah = T.ao.height;
          if (useAO) {
            const m = pass('ao', S.AO, { tPrep: tx(), texel: v2(), aoP: v4() }, { SLICES: q.ao >= 12 ? 3 : 2, STEPS: q.ao >= 16 ? 6 : q.ao >= 12 ? 5 : q.ao >= 8 ? 4 : 3 });
            m.uniforms.tPrep.value = prep.texture; m.uniforms.texel.value.set(1 / aw, 1 / ah); m.uniforms.aoP.value.set(L.aoRadius ?? 0.9, 1, noise, (ah * 0.18 * lens.h) / P.h);
            draw(m, useCS ? T.ao2 : T.ao);
          }
          if (useCS) {
            const def = { CSTEPS: q.contact, CKEYS: q.contact >= 12 ? 2 : 1 };
            if (!useAO) def.NO_AO = '';
            const m = pass('contact', S.CONTACT, { tPrep: tx(), tAO: tx(), texel: v2(), camWorld: m4(), mxG: globals.U.mxG, mxGI: globals.U.mxGI, mxSh: globals.U.mxSh, mxShadow: globals.U.mxShadow, ...f.contact.U }, def);
            m.uniforms.tPrep.value = prep.texture; m.uniforms.tAO.value = useAO ? T.ao2.texture : black; m.uniforms.texel.value.set(1 / aw, 1 / ah); m.uniforms.camWorld.value.copy(camera.matrixWorld);
            draw(m, T.ao);
          }
          const b = pass('aoblur', S.AOBLUR, { tAO: tx(), dir: v2() });
          b.uniforms.tAO.value = T.ao.texture; b.uniforms.dir.value.set(1 / aw, 0); draw(b, T.ao2);
          b.uniforms.tAO.value = T.ao2.texture; b.uniforms.dir.value.set(0, 1 / ah); draw(b, T.ao);
        }
        if (useVol) {
          const V = f.vol;
          if (V.on) {
            const sp = V.spots;
            const m = pass('vol', S.VOL, {
              mxG: globals.U.mxG, mxLights: globals.U.mxLights, mxGI: globals.U.mxGI, mxSh: globals.U.mxSh, mxShadow: globals.U.mxShadow, tNoise: globals.U.mxNoise, camWorld: m4(), v0: v4(), v1: v4(), v2: v4(), v3: v4(), sunC: v3(), ambC: v3(), tint: v3(),
              spA: { value: [0, 1, 2].map(() => new THREE.Vector4()) }, spB: { value: [0, 1, 2].map(() => new THREE.Vector4()) }, spC: { value: [0, 1, 2].map(() => new THREE.Vector4()) },
            }, { STEPS: q.vol, SSTEPS: Math.max(6, q.vol >> 1), LTEX: q.detail >= 3 ? 2 : 1 });
            const U = m.uniforms;
            U.camWorld.value.copy(camera.matrixWorld);
            U.v0.value.set(V.density, V.aniso, V.ambient, V.dist); U.v1.value.set(V.sun, V.lights, V.noise, noise); U.v2.value.set(V.height, V.falloff, sp.length, V.outside);
            U.v3.value.set((f.liveExposure ?? f.exposure * f.estExposure) / TUNE.volCeiling, TUNE.volExtinction, V.near, 0);
            U.sunC.value.set(V.sunC.r, V.sunC.g, V.sunC.b); U.ambC.value.set(V.ambC.r, V.ambC.g, V.ambC.b); U.tint.value.set(V.tint.r, V.tint.g, V.tint.b);
            for (let i = 0; i < 3; i++) U.spB.value[i].w = 0;
            for (const s of sp) {
              const i = s.i, l = s.light;
              U.spA.value[i].set(l.position.x, l.position.y, l.position.z, l.distance);
              U.spB.value[i].set(s.src.power.r, s.src.power.g, s.src.power.b, s.k);
              U.spC.value[i].set(s.dir.x, s.dir.y, s.dir.z, Math.cos(l.angle));
            }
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
        if (useAO || useCS || useVol) {
          const occ = useAO || useCS;
          const m = pass('compose', S.COMPOSE, { tColor: tx(), tAO: tx(), tVol: tx(), half_: v2(), aoTexel: v2(), cp: v4(), tSkin: tx(), skinK: f1(0) }, occ && T.prep0 ? { SPLIT: '' } : skin ? { CLOSEUP: '' } : {});
          const U = m.uniforms; U.tSkin.value = skin; U.skinK.value = closeup.fineNear; U.tColor.value = src.texture; U.tAO.value = occ ? T.ao.texture : black; U.tVol.value = useVol ? T.vol.texture : black;
          if (occ) U.aoTexel.value.set(1 / T.ao.width, 1 / T.ao.height);
          U.half_.value.set(1 / hw, 1 / hh); U.cp.value.set(useAO ? Math.min(1.5, L.ao) : 0, useVol ? 1 : 0, useCS ? 2 : useAO ? 1 : 0, f.exposure * f.estExposure);
          draw(m, alt); swap();
        }

        // exposure
        if (T.meter) {
          const auto = TUNE.autoExposure && (L.ev[0] !== 0 || L.ev[1] !== 0) && !D.noexp;
          const lvs = D.nolevels ? 0 : (L.levels ?? 1);
          if (auto || ((lvs > 0 || f.lowKey) && !D.noexp)) {
            const m = pass('meter', S.METER, { tSrc: tx(), cell: v2() });
            m.uniforms.tSrc.value = src.texture; m.uniforms.cell.value.set(1 / 16, 1 / 16); draw(m, T.meter);
            const a = pass('adapt', S.ADAPT, { tMeter: tx(), tPrev: tx(), ep: v4(), er: v4(), mt: v4(), lv: v4(), lv2: v4(), lk: v4(), lk2: v4() });
            a.uniforms.tMeter.value = T.meter.texture; a.uniforms.tPrev.value = T.exp[expI].texture;
            a.uniforms.ep.value.set(Math.log2(f.key), auto ? L.ev[0] : 0, auto ? L.ev[1] : 0, L.adapt ?? 0.8);
            a.uniforms.mt.value.set(TUNE.meterTrimLow, TUNE.meterTrimHigh, TUNE.meterBias, TUNE.highlightPull);
            const hold = 1 - Math.min(1, Math.max(0, +R.fxExposure?.hold || 0));
            const k = (f.cut ? 4 : 1) * hold;
            const snap = P.snap;
            a.uniforms.er.value.set(1 - Math.exp(-f.rdt * TUNE.adaptUpPerSec * k), 1 - Math.exp(-f.rdt * TUNE.adaptDownPerSec * k), snap ? 1 : 0, Math.log2(f.baseExposure ?? 1));
            a.uniforms.lv.value.set(TUNE.veilRemoval, TUNE.veilMax, L.range ?? TUNE.rangeStops, TUNE.rangeGainMax);
            a.uniforms.lv2.value.set(Math.log2(TUNE.highlightCeiling), Math.log2(TUNE.veilFloor * f.key), 1 - Math.exp(-f.rdt * TUNE.levelsPerSec * k), lvs);
            const low = f.lowKey;
            if (low) a.uniforms.lk.value.set(low.level, low.slope, low.max, low.lift); else a.uniforms.lk.value.set(0, 0, 0, 0);
            // a hard cut takes its own key at once, and for a moment after while lights catch up
            if (f.cut && hold > 0.5) P.settle = TUNE.lowKeySettleSec; else P.settle = Math.max(0, (P.settle || 0) - f.rdt);
            const hard = !!low && P.settle > 0 && hold > 0.5;
            a.uniforms.lk2.value.set(hard ? 1 : 1 - Math.exp(-f.rdt * TUNE.lowKeyPerSec * hold * (auto ? 1 : 0.4)), hard ? 1 : 0, low ? low.spare || 0 : 0, 0);
            expI = 1 - expI; draw(a, T.exp[expI]); expTex = T.exp[expI].texture; P.snap = false;
            readback(T.exp[expI], snap || hard && (f.cut || R.capture), f.rdt);
          } else P.resnap();
        } else P.metered = 0;

        codePass();
        postHooks('code');

        // antialiasing
        if (temporal) {
          const ex = (f.liveExposure || f.exposure * f.estExposure) * 1.5;
          const fresh = !taa.valid && taa.still < 0;
          // the first frame after a cut has nothing gathered yet
          if (fresh && TUNE.fxaa !== false) {
            const m = pass('fxaa', S.FXAA, { tSrc: tx(), tExp: tx(), texel: v2(), expo: f1(1) });
            m.uniforms.tSrc.value = src.texture; m.uniforms.tExp.value = expTex; m.uniforms.expo.value = f.exposure; m.uniforms.texel.value.set(1 / P.w, 1 / P.h);
            draw(m, alt); swap();
          }
          src = taa.resolve(src, T.scene, ex);
          if (taa.quiet) { r3.autoClear = ac; prevVP.copy(vp); P.histValid = true; return; }
          if (T.c) { pa = T.c; pb = T.d; }
          alt = pa;
          const sk = D.nosharp ? 0 : Math.min(1, TUNE.taaSharpen * (taa.up ? 1.3 : 1) * (R.settings.sharpen ?? 1));
          if (sk > 0 && !fresh) { taa.sharpen(src, alt, ex, sk); swap(); }
        } else if (!D.noaa && (q.msaa === 0 || q.aa !== false) && TUNE.fxaa !== false) {
          const m = pass('fxaa', S.FXAA, { tSrc: tx(), tExp: tx(), texel: v2(), expo: f1(1) });
          m.uniforms.tSrc.value = src.texture; m.uniforms.tExp.value = expTex; m.uniforms.expo.value = f.exposure; m.uniforms.texel.value.set(1 / P.w, 1 / P.h);
          draw(m, alt); swap();
        }

        // motion blur
        const shutter = q.mblur && P.histValid && f.rdt > 0 && !D.nomblur ? TUNE.motionBlurShutter * C.motionBlur * Math.min(2, (1 / 60) / Math.max(f.rdt, 1 / 240)) * (L.motionBlur ?? 1) * (1 - C.slowmo * 0.5) : 0;
        const radial = q.mblur ? C.warp * 0.03 : 0;
        if (temporal && taa.still < 0 && !D.camblur && (shutter > 0.01 || radial > 0.001)) {
          taa.blur(src, alt, taa.age > 1 ? shutter : 0, (TUNE.motionBlurMaxPx / 1080) * (oLens.h / OH), radial, Math.round(q.mblur * TUNE.objBlurTaps));
          swap();
        } else if ((!temporal || D.camblur && !taa.up) && (shutter > 0.01 || radial > 0.001)) {
          const m = pass('mblur', S.MBLUR, { tColor: tx(), reproj: m4(), mb: v4(), keep: v4() }, { TAPS: q.mblur });
          m.uniforms.tColor.value = src.texture;
          m.uniforms.reproj.value.multiplyMatrices(prevVP, inv.copy(vp).invert());
          m.uniforms.mb.value.set(shutter, (TUNE.motionBlurMaxPx / 1080) * (lens.h / P.h), radial, P.w / P.h);
          m.uniforms.keep.value.set(f.focus, f.follow ? 1 : 0, 0, 0);
          draw(m, alt); swap();
        }

        // depth of field
        const ap = (f.aperture || 0) * TUNE.dofStrength * (L.dof ?? 1);
        P.focus = f.cut || !f.rdt || !P.dofOn ? f.focus : P.focus + (f.focus - P.focus) * (1 - Math.exp(-f.rdt * TUNE.dofFocusPerSec));
        P.dofOn = false;
        const play = q.playDof && !D.noplaydof ? (f.playDof || 0) * TUNE.dofStrength * Math.min(L.dof ?? 1, 1.5) : 0;
        P.playK = f.cut || !f.rdt ? play : P.playK + (play - P.playK) * (1 - Math.exp(-f.rdt * TUNE.playDofPerSec));
        const B = T.dof && !D.nodof ? lensBlur({ aperture: ap, focus: P.focus, play: P.playK, inside: L.interior, tanY: oLens.tanY, h: oLens.h, T: TUNE }) : null;
        const hold = f.hold, hn = hold ? hold.near : 0, hf = hold ? hold.far : 0;
        if (B && B.far > 0) {
          const m = pass('doffar', S.DOFFAR, { tColor: tx(), texel: v2(), dof: v4() }, { TAPS: q.playDof });
          m.uniforms.tColor.value = src.texture; m.uniforms.texel.value.set(1 / OW, 1 / OH); m.uniforms.dof.value.set(B.focus, B.scale * 2, 0, B.far);
          draw(m, alt); swap();
        } else if (B && q.bokeh && !D.nobokeh) {
          const S1 = B.focus, scale = B.scale, maxC = (B.max * TUNE.dofBokehMaxPx) / TUNE.dofMaxPx;
          P.dofOn = true;
          T.tile ||= rt(Math.ceil(ow / 8), Math.ceil(oh / 8), NEAR); T.tile2 ||= rt(T.tile.width, T.tile.height, NEAR);
          const ex = Math.max(0.01, f.liveExposure || f.exposure * f.estExposure);
          const lensU = U => { U.dof.value.set(S1, scale, maxC, ex); U.band.value.set(hn, hf, 0, 0); };
          const a = pass('lensprep', LENS.LENS_PREP, { tColor: tx(), texel: v2(), dof: v4(), band: v4() });
          lensU(a.uniforms); a.uniforms.tColor.value = src.texture; a.uniforms.texel.value.set(1 / OW, 1 / OH); draw(a, T.dof);
          const t = pass('lenstile', LENS.LENS_TILE, { tSrc: tx() }); t.uniforms.tSrc.value = T.dof.texture; draw(t, T.tile);
          const dl = pass('lensdilate', LENS.LENS_DILATE, { tSrc: tx(), reach: f1(0) }); dl.uniforms.tSrc.value = T.tile.texture; dl.uniforms.reach.value = maxC; draw(dl, T.tile2);
          const g = pass('lensgather', LENS.LENS_GATHER, { tSrc: tx(), tTile: tx(), texel: v2(), gp: v4() }, { TAPS: q.bokeh });
          g.uniforms.tSrc.value = T.dof.texture; g.uniforms.tTile.value = T.tile2.texture; g.uniforms.texel.value.set(1 / ow, 1 / oh); g.uniforms.gp.value.set(TUNE.dofBokehGain, 0, 0, 0); draw(g, T.dof2);
          const fl = pass('lensfill', LENS.LENS_FILL, { tSrc: tx(), texel: v2() }); fl.uniforms.tSrc.value = T.dof2.texture; fl.uniforms.texel.value.set(1 / ow, 1 / oh); draw(fl, T.dof);
          const x = pass('lensmix', LENS.LENS_MIX, { tColor: tx(), tDof: tx(), tTile: tx(), texel: v2(), full: v2(), dof: v4(), band: v4() });
          lensU(x.uniforms); x.uniforms.tColor.value = src.texture; x.uniforms.tDof.value = T.dof.texture; x.uniforms.tTile.value = T.tile2.texture; x.uniforms.texel.value.set(1 / ow, 1 / oh); x.uniforms.full.value.set(1 / OW, 1 / OH);
          draw(x, alt); swap();
        } else if (B) {
          const S1 = B.focus, scale = B.scale, maxC = q.dof < 12 ? B.max * 0.75 : B.max;
          P.dofOn = true;
          const a = pass('dofprep', S.DOFPREP, { tColor: tx(), texel: v2(), dof: v4(), dofBack: f1(0) });
          a.uniforms.dofBack.value = hf;
          a.uniforms.tColor.value = src.texture; a.uniforms.texel.value.set(1 / OW, 1 / OH); a.uniforms.dof.value.set(S1, scale, maxC, hn); draw(a, T.dof);
          const g = pass('dofgather', S.DOFGATHER, { tSrc: tx(), texel: v2(), dof: v4() }, { TAPS: q.dof });
          g.uniforms.tSrc.value = T.dof.texture; g.uniforms.texel.value.set(1 / ow, 1 / oh); g.uniforms.dof.value.set(S1, scale, Math.min(maxC, Math.max(2, scale * 1.5)), 0); draw(g, T.dof2);
          const x = pass('dofmix', S.DOFMIX, { tColor: tx(), tDof: tx(), texel: v2(), dof: v4(), dofBack: f1(0) });
          x.uniforms.dofBack.value = hf;
          x.uniforms.tColor.value = src.texture; x.uniforms.tDof.value = T.dof2.texture; x.uniforms.texel.value.set(1 / ow, 1 / oh); x.uniforms.dof.value.set(S1, scale, maxC, hn);
          draw(x, alt); swap();
        }
        P.farDof = !!(B && B.far > 0);

        // bloom
        const down = pass('down', S.DOWN, { tSrc: tx(), tExp: tx(), texel: v2(), bp: v4(), bs: v4() });
        const up = pass('up', S.UP, { tSrc: tx(), tBase: tx(), texel: v2(), spread: f1(0.6) });
        const dn = (from, to, first, th = 0) => { const U = down.uniforms; U.tSrc.value = from.texture; U.tExp.value = expTex; U.texel.value.set(1 / from.width, 1 / from.height); U.bp.value.set(th, th * 0.6 + 0.01, first, f.exposure); draw(down, to); };
        const upm = (from, base, to, s) => { const U = up.uniforms; U.tSrc.value = from.texture; U.tBase.value = base.texture; U.texel.value.set(1 / from.width, 1 / from.height); U.spread.value = s; draw(up, to); };
        if (T.down.length > 1 && !D.nobloom && (L.bloom > 0 || C.whiteoutBloom > 0)) {
          const th = L.bloomThreshold * (1 - C.whiteoutBloom * 0.8);
          // an author's `bloomThreshold` moves the broad glow too; code vision keeps its crisp look
          const soft = L.bloom > 0 && L.bloomThreshold < 5 && !(f.code > 0.5) && L.id !== 'code' ? (TUNE.bloomSoft * (L.softGlow ?? 1) * Math.sqrt(L.bloom / 0.08)) / (L.bloom * TUNE.bloomGain) : 0;
          down.uniforms.bs.value.set(TUNE.bloomSoftAt * Math.min(2, Math.max(0.7, L.bloomThreshold / 1.4)), soft, f.key || 0.12, expTex === one ? 0 : 1);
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

      const FU = finalU;
      const mask = q.post ? 0 : (C.glitch + C.glitchMove > 0.001 ? 1 : 0) | (C.blur > 0.001 ? 2 : 0) | (C.aberration > 0.01 || C.glitch > 0.001 ? 4 : 0) | (P.lutMix < 0.999 ? 8 : 0) | (C.slowmo + C.desat + C.damage > 0.001 ? 16 : 0) | (f.letterbox > 0 ? 64 : 0) | (hdr ? 0 : 128);
      const m = q.post ? pass('final', S.FINAL, FU, { Q: q.post }) : pass('lite', S.FINAL_LITE, FU, { FXMASK: mask });
      const U = m.uniforms;
      U.tColor.value = src.texture; U.tBloom.value = bloomTex; U.tExp.value = expTex; U.tBlur.value = blurTex;
      U.tLutB.value = luts.shown(P.lutB); U.tLutA.value = P.lutA === P.lutB ? U.tLutB.value : luts.shown(P.lutA); U.texel.value.set(1 / OW, 1 / OH);
      const tr = f.trim, tk = Math.pow(2, (tr ? tr.ev : 0) + Math.min(4, Math.max(-4, +R.fxExposure?.bias || 0)));
      const exposure = f.exposure * (expTex === one ? f.estExposure : 1) * tk;
      if (tr && f.trimOn) {
        U.T0.value.set(tr.gain[0], tr.gain[1], tr.gain[2], tr.contrast); U.T1.value.set(tr.shadows[0], tr.shadows[1], tr.shadows[2], tr.sat);
        U.T2.value.set(tr.highlights[0], tr.highlights[1], tr.highlights[2], Math.max(0.02, f.key || 0.12) * tk); U.T3.value.set(tr.black, 1, 0, 0);
      } else U.T3.value.y = 0;
      U.T4.value.set(TUNE.lowKeyToe, TUNE.lowKeyHold, expTex === one || !f.lowKey || !(f.lowKey.slope > 0) ? 0 : 1 - Math.min(1, (f.code || 0) * 2), f.lowKey ? f.lowKey.shape : 0);
      U.L0.value.set(exposure, L.bloom * TUNE.bloomGain * (tr ? tr.bloom : 1), L.halation, P.lutMix);
      const grain = D.nograin ? 0 : L.grain * (R.settings.grain ?? 1) * (tr ? tr.grain : 1);
      U.L1.value.set(L.vignette * (tr ? tr.vignette : 1), grain, L.aberration, L.distortion);
      const sharp = L.sharpen * (temporal ? 0.4 : 1);
      U.L2.value.set(P.dofOn ? sharp * 0.5 : sharp, f.time, Math.floor(f.realTime * 24) % 64, OW / OH);
      U.F0.value.set(C.fade, C.flash * TUNE.flashGain, C.desat, C.blur);
      U.F1.value.set(C.damage, C.damagePulse * (0.5 + 0.5 * Math.sin(f.realTime * TUNE.damagePulseHz * 6.2832)), C.whiteout, C.whiteoutBloom);
      U.F2.value.set(C.slowmo, C.warp, C.glitch, C.glitchMove);
      U.F3.value.set(C.glitchShake, Math.floor(f.realTime * TUNE.glitchHz * (0.35 + 0.65 * C.flashK)) % 997, f.letterbox, 0);
      U.F4.value.set(C.vignette, C.aberration, expTex === one || D.nolevels ? 0 : 1 - Math.min(1, (f.code || 0) * 2), bloomTex === black ? 0 : 1);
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
