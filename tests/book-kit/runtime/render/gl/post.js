// Screen-space lighting and the post chain:
// occlusion -> volumetrics -> compose -> [hdr passes] -> TAA -> motion blur -> DOF -> meter -> bloom -> grade -> [ldr passes] -> FXAA.
import * as THREE from '../../three.gl.js';
import { Pass, target, targetBytes } from './pass.js';
import * as S from './postglsl.js';
import { buildLUT, gradeKey, LUT_SIZE } from '../../core/grade.js';
import { meter, centreWeights, METER } from '../../core/exposure.js';
import { TUNE } from '../tuning.js';
import { rng } from '../../core/util.js';
import { passUniforms, comfortOf } from '../../core/poststate.js';

const V2 = () => new THREE.Vector2(), V3 = () => new THREE.Vector3(), V4 = () => new THREE.Vector4(), arr4 = n => Array.from({ length: n }, V4);
const MW = 32, MH = 18, PLAIN = { toe: 0, shoulder: 0 }; // matches three's ACES, so switching the lite chain on is seamless
const toVec = (v, old) => (old?.isVector2 || old?.isVector3 || old?.isVector4 ? old.fromArray(v) : v.length === 2 ? new THREE.Vector2(...v) : v.length === 3 ? new THREE.Vector3(...v) : v.length === 4 ? new THREE.Vector4(...v) : v);

function noiseTexture() {
  const N = 128, r = rng(7), d = new Uint8Array(N * N * 4);
  for (let c = 0; c < 3; c++) {
    const acc = new Float32Array(N * N); let amp = 0.5;
    for (let f = 4; f <= 32; f *= 2, amp *= 0.5) {
      const g = Float32Array.from({ length: f * f }, r);
      for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) {
        const u = (x / N) * f, v = (y / N) * f, i = Math.floor(u), j = Math.floor(v); let a = u - i, b = v - j; a = a * a * (3 - 2 * a); b = b * b * (3 - 2 * b);
        const G = (p, q) => g[(p % f) + (q % f) * f];
        acc[x + y * N] += amp * ((G(i, j) * (1 - a) + G(i + 1, j) * a) * (1 - b) + (G(i, j + 1) * (1 - a) + G(i + 1, j + 1) * a) * b);
      }
    }
    for (let i = 0; i < N * N; i++) d[i * 4 + c] = Math.max(0, Math.min(255, ((acc[i] / 0.9375 - 0.5) * 1.8 + 0.5) * 255));
  }
  for (let i = 0; i < N * N; i++) d[i * 4 + 3] = 255;
  const t = new THREE.DataTexture(d, N, N); t.wrapS = t.wrapT = THREE.RepeatWrapping; t.minFilter = t.magFilter = THREE.LinearFilter; t.needsUpdate = true; return t;
}

export const halton = (i, b) => { let f = 1, r = 0; while (i > 0) { f /= b; r += f * (i % b); i = Math.floor(i / b); } return r; };

export function createPost(renderer, ctx) {
  const P = { w: 0, h: 0, f: null, T: {}, passes: {}, custom: [], frame: 0, histValid: false, occValid: false, lutKey: '', reading: false };
  const cam = { value: V4() }, camO = { value: V2() }, depth = { value: null };
  const D = o => ({ tDepth: depth, cam, camO, ...o });
  const weights = centreWeights(MW, MH), mbuf = new Uint8Array(MW * MH * 4), logs = new Float32Array(MW * MH);
  let noise = null, lut = null;

  function free() { for (const t of Object.values(P.T)) (Array.isArray(t) ? t : [t]).forEach(x => x?.dispose()); P.T = {}; }
  function freePasses() { for (const p of Object.values(P.passes)) p.dispose(); P.passes = {}; }

  function build(f) {
    freePasses();
    const Q = P.passes, lite = !f.post;
    Q.copy = new Pass(S.COPY, { tSrc: null });
    Q.final = new Pass(S.FINAL, { tColor: null, tBloom: ctx.blank.black, tBlur: ctx.blank.black, tLut: null, texel: V2(), L0: V4(), L1: V4(), L2: V4(), L3: V4(), L4: V4(), L5: V4(), L6: V4(), L7: V4(), L8: V4(), L9: V3(), cBal: new THREE.Vector3(1, 1, 1), tLocal: ctx.blank.black, waves: arr4(4), cFade: V4(), cFlash: V4(), cDamage: V4(), cTint: V4() }, { defines: lite ? { LITE: 1, RTAPS: 4 } : { RTAPS: f.post > 1 ? 10 : 6 }, name: 'kit:final' });
    if (lite) return;
    Q.depth = new Pass(S.COPY_DEPTH, D({}));
    Q.prep = new Pass(S.PREP, D({ tColor: null, texel: V2() }));
    if (f.ao || f.contact) {
      const slices = !f.ao ? 0 : f.ao <= 4 ? 1 : f.ao <= 8 ? 2 : 3, steps = f.ao ? Math.max(4, Math.round(f.ao / slices)) : 1;
      Q.occ = new Pass(S.OCCLUSION, D({ tPrep: null, texel: V2(), aoP: V4(), csP: V4(), sunV: V3(), keyV: V4() }), { defines: { SLICES: slices, STEPS: steps, CSTEPS: f.contact }, name: 'kit:occlusion' });
      Q.occBlur = new Pass(S.OCC_BLUR, { tSrc: null, dir: V2() });
    }
    Q.ssgi = new Pass(S.SSGI, D({ tPrep: null, frame: 0 }));
    if (f.vol) {
      noise ||= noiseTexture();
      const defs = { STEPS: f.vol, LCNT: f.vol > 16 ? 8 : 4, KIT_VOLUME: '', KIT_TAPS: 1 }; if (f.shadow) defs.KIT_SHADOWS = '';
      Q.vol = new Pass(S.VOLUME, D({ kitG: ctx.U.kitG, kitData: ctx.U.kitData, kitVol: ctx.U.kitVol, kitShadowMap: ctx.U.kitShadowMap, kitObj: V4(), camWorld: new THREE.Matrix4(), tNoise: noise,
        v0: V4(), v1: V4(), v2: V4(), v3: V4(), v4: V4(), tint: V3(), fA: arr4(4), fB: arr4(4), fC: arr4(4), fD: arr4(4), sA: arr4(4), sB: arr4(4), sC: arr4(4), sD: arr4(4), sE: arr4(4) }), { defines: defs, name: 'kit:volume' });
      Q.volBlur = new Pass(S.VOL_BLUR, D({ tSrc: null, dir: V2() }));
    }
    Q.compose = new Pass(S.COMPOSE, D({ tColor: null, tVol: ctx.blank.black, tOcc: ctx.blank.white, tGI: ctx.blank.black, volTexel: V2(), cp: V4() }));
    const vel = () => ({ reproj: new THREE.Matrix4(), tVel: ctx.blank.black, hasVel: 0 });
    if (f.aa === 'taa') Q.taa = new Pass(S.TAA, D({ ...vel(), tColor: null, tHist: null, texel: V2(), tp: V4() }), { name: 'kit:taa' });
    if (f.aa === 'fxaa') Q.fxaa = new Pass(S.FXAA, { tSrc: null, texel: V2() });
    if (f.mblur) Q.mblur = new Pass(S.MBLUR, D({ ...vel(), tColor: null, mb: V4() }), { defines: { TAPS: f.mblur } });
    if (f.dof) {
      const dof = { value: V4() }, dof2 = { value: V3() };
      Q.dofPrep = new Pass(S.DOF_PREP, D({ dof, dof2, tColor: null, texel: V2() }));
      Q.dofGather = new Pass(S.DOF_GATHER, { dof, tSrc: null, texel: V2() }, { defines: { TAPS: f.dof } });
      Q.dofMix = new Pass(S.DOF_MIX, D({ dof, dof2, tColor: null, tDof: null, texel: V2() }));
    }
    Q.down = new Pass(S.DOWN, { tSrc: null, texel: V2(), bp: V4() });
    Q.up = new Pass(S.UP, { tSrc: null, tBase: null, texel: V2(), spread: 0.7 });
    Q.localDown = new Pass(S.LOCAL_DOWN, { tSrc: null, texel: V2() }); Q.localBlur = new Pass(S.LOCAL_BLUR, { tSrc: null, dir: V2() });
    Q.meter = new Pass(S.METER, { tSrc: null, cell: new THREE.Vector2(1 / MW, 1 / MH), subj: arr4(2) });
  }

  const lazy = (k, make) => (P.T[k] ||= make());
  const full = n => target(P.w, P.h, { name: n });

  Object.assign(P, {
    setup(w, h, f) {
      const fk = JSON.stringify(f);
      if (w === P.w && h === P.h && fk === P.fk) return;
      if (fk !== P.fk) { build(f); P.fk = fk; }
      P.f = f; P.w = w; P.h = h; free(); P.histValid = P.occValid = false; P.occ = P.hist = null;
      P.T.scene = target(w, h, { depth: true, name: 'scene' });
      if (f.post) P.T.meter = target(MW, MH, { type: THREE.UnsignedByteType, filter: THREE.NearestFilter, name: 'meter' });
    },

    setCamera(c) { const e = c.projectionMatrix.elements; cam.value.set(c.near, c.far, 1 / e[0], 1 / e[5]); camO.value.set(c.isPerspectiveCamera === false ? 0 : e[8], c.isPerspectiveCamera === false ? 0 : e[9]); },
    setGrade(g) {
      const k = gradeKey(g); if (k === P.lutKey && lut) return; P.lutKey = k;
      const data = buildLUT(g);
      if (!lut) { lut = new THREE.Data3DTexture(data, LUT_SIZE, LUT_SIZE, LUT_SIZE); lut.format = THREE.RGBAFormat; lut.minFilter = lut.magFilter = THREE.LinearFilter; lut.unpackAlignment = 1; }
      else lut.image.data.set(data);
      lut.needsUpdate = true;
    },
    // Copies of the opaque scene for transparents.
    copyScene() {
      const c = lazy('scopy', () => target(P.w, P.h, { mips: true, name: 'scenecolor' }));
      const d = lazy('sdepth', () => target(P.w, P.h, { format: THREE.RedFormat, filter: THREE.NearestFilter, name: 'scenedepth' }));
      depth.value = P.T.scene.depthTexture;
      P.passes.copy.set('tSrc', P.T.scene.texture).render(renderer, c);
      (P.passes.depth ||= new Pass(S.COPY_DEPTH, D({}))).render(renderer, d);
      return { color: c.texture, depth: d.texture };
    },
    addPass(desc) {
      const h = { enabled: desc.enabled ?? true, stage: desc.stage || 'hdr', order: desc.order || 0, uniforms: {}, supported: !!desc.glsl,
        set(k, v) { if (typeof k === 'object') { for (const n in k) h.set(n, k[n]); return h; } const u = h.uniforms[k]; if (u) u.value = Array.isArray(v) ? toVec(v, u.value) : v; return h; },
        remove() { const i = P.custom.indexOf(h); if (i >= 0) P.custom.splice(i, 1); h.pass?.dispose(); } };
      h.dispose = h.remove;
      if (desc.glsl) {
        const own = passUniforms(desc.uniforms); for (const k in own) if (Array.isArray(own[k].value)) own[k].value = toVec(own[k].value);
        h.pass = new Pass(S.customPass(desc.glsl), D({ tColor: null, uKitTime: 0, uKitTexel: new THREE.Vector2(1 / P.w, 1 / P.h), uKitComfort: V4(), uKitPass: V2(), ...own }), { name: 'kit:custom' });
        h.uniforms = own; P.custom.push(h); P.custom.sort((a, b) => a.order - b.order);
      } else h.enabled = false;
      return h;
    },
    hasCustom: () => P.custom.some(c => c.enabled),
    // The occlusion target, allocated ahead of its first use so materials bind one texture from the start.
    // Swapping in a different texture later makes some drivers rebuild every shader.
    occTarget() {
      if (!P.passes.occ) return null;
      if (!P.T.occA) {
        const div = Math.min(P.f.aoDiv, 2), a = lazy('occA', () => target(Math.round(P.w / div), Math.round(P.h / div), { name: 'occ' }));
        const prev = renderer.getRenderTarget(); renderer.setRenderTarget(a); renderer.setClearColor(0xffffff, 0); renderer.clear(); renderer.setRenderTarget(prev);
      }
      return P.T.occA.texture;
    },
    reset() { P.histValid = P.occValid = false; P.accum = 0; },

    readMeter(src, subjects, sync, done) {
      const m = P.passes.meter; if (!m || (!sync && P.reading)) return;
      for (let i = 0; i < 2; i++) { const s = subjects[i]; s ? m.u.subj.value[i].set(s[0], s[1], s[2], s[3]) : m.u.subj.value[i].set(0, 0, 0, 0); }
      m.set('tSrc', src).render(renderer, P.T.meter);
      const parse = () => {
        let ss = 0, sw = 0;
        for (let i = 0; i < MW * MH; i++) { logs[i] = ((mbuf[i * 4] + mbuf[i * 4 + 1] / 255) / 255) * 21 - 13; const k = mbuf[i * 4 + 2] / 255; ss += logs[i] * k; sw += k; }
        done(meter(logs, weights), sw > 0.3 ? ss / sw : null);
      };
      if (sync || !renderer.readRenderTargetPixelsAsync) { renderer.readRenderTargetPixels(P.T.meter, 0, 0, MW, MH, mbuf); parse(); }
      else { P.reading = true; renderer.readRenderTargetPixelsAsync(P.T.meter, 0, 0, MW, MH, mbuf).then(() => { P.reading = false; parse(); }, () => { P.reading = false; }); }
    },

    // fr: per-frame inputs gathered by the backend.
    render(fr, out = null) {
      const Q = P.passes, T = P.T, f = P.f, w = P.w, h = P.h, look = fr.look, ch = fr.ch;
      P.frame++;
      depth.value = fr.depth || T.scene.depthTexture;
      let src = fr.color || T.scene.texture, ping = 0;
      const next = () => lazy('p' + (ping++ & 1), () => full('ping'));
      const run = (pass, t) => { pass.render(renderer, t); src = t.texture; };
      const custom = stage => { for (const c of P.custom) if (c.enabled && c.stage === stage) { c.pass.set('tColor', src).set('uKitTime', fr.time); c.pass.u.uKitTexel.value.set(1 / w, 1 / h);
        const cf = fr.comfort; c.pass.u.uKitComfort.value.set(comfortOf(cf, 'shake'), comfortOf(cf, 'flash'), comfortOf(cf, 'motion'), comfortOf(cf, 'dof')); c.pass.u.uKitPass.value.set(fr.realTime ?? fr.time, exposure); run(c.pass, stage === 'ldr' ? lazy('l' + (ping++ & 1), () => target(w, h, { type: THREE.UnsignedByteType })) : next()); } };
      let bloom = null, blur = null, local = null, exposure = fr.exposure;
      const jitter = f.aa === 'taa' ? P.frame % 16 : 0;

      let lv = null;
      if (f.post) {
        const aoK = f.ao ? look.ao : 0, csK = f.contact && fr.forward ? look.contact : 0, giK = f.ssgi || look.ssgi || 0;
        const wantPrep = (Q.occ && (aoK > 0 || csK > 0)) || f.ssr || giK > 0;
        let prep = null;
        if (wantPrep) {
          const div = f.aoDiv > 2 ? 2 : f.aoDiv;
          prep = lazy('prep', () => target(w / div, h / div, { mips: !!f.ssr, name: 'prep' }));
          Q.prep.set('tColor', src).u.texel.value.set(1 / w, 1 / h); Q.prep.render(renderer, prep);
        }
        P.occ = null;
        if (Q.occ && (aoK > 0 || csK > 0)) {
          const a = lazy('occA', () => target(prep.width, prep.height, { name: 'occ' })), b = lazy('occB', () => target(prep.width, prep.height, { name: 'occ' }));
          const u = Q.occ.u; u.tPrep.value = prep.texture; u.texel.value.set(1 / a.width, 1 / a.height);
          u.aoP.value.set(TUNE.aoRadiusM, TUNE.aoStrength * aoK, jitter, 0.16);
          u.csP.value.set(TUNE.contactLengthM, TUNE.contactThicknessM, csK, fr.sunOn ? 1 : 0);
          u.sunV.value.copy(fr.sunDir).transformDirection(fr.camera.matrixWorldInverse);
          if (fr.keyPos) { const k = fr.keyPos.clone().applyMatrix4(fr.camera.matrixWorldInverse); u.keyV.value.set(k.x, k.y, k.z, 1); } else u.keyV.value.set(0, 0, 0, 0);
          Q.occ.render(renderer, a);
          Q.occBlur.set('tSrc', a.texture).u.dir.value.set(1 / a.width, 0); Q.occBlur.render(renderer, b);
          Q.occBlur.set('tSrc', b.texture).u.dir.value.set(0, 1 / a.height); Q.occBlur.render(renderer, a);
          P.occ = a.texture;
        }
        let gi = null;
        if (giK > 0) { const g = lazy('gi', () => target(w / 4, h / 4, { name: 'ssgi' })); Q.ssgi.set('tPrep', prep.texture).set('frame', jitter).render(renderer, g); gi = g.texture; }
        let vol = null; const v = fr.vol;
        if (Q.vol && v && (v.density > 0 || v.fogs.length || v.shafts.length)) {
          const a = lazy('volA', () => target(w / f.volDiv, h / f.volDiv, { name: 'vol' })), b = lazy('volB', () => target(w / f.volDiv, h / f.volDiv, { name: 'vol' }));
          const u = Q.vol.u; u.camWorld.value.copy(fr.camera.matrixWorld);
          u.v0.value.set(v.density, v.anisotropy, v.ambient, v.distance); u.v1.value.set(fr.sunOn ? v.sun * TUNE.volSunGain * (v.indoor ? TUNE.volSunGainIndoor : 1) : 0, v.lights * TUNE.volLightGain, v.noise, jitter);
          u.v2.value.set(v.height, v.falloff, Math.sqrt((fr.steady || exposure) * exposure) / (v.indoor ? TUNE.volCeilingIndoor : TUNE.volCeiling), v.outside); u.v3.value.set(v.fogs.length, v.shafts.length, v.extinction ?? TUNE.volExtinction, v.near ?? (v.indoor ? TUNE.volNearIndoorM : TUNE.volNearM));
          u.v4.value.set(v.indoor ? 0.6 : 0.35, 0, 0, 0); u.tint.value.fromArray(v.color);
          v.fogs.forEach((o, i) => { u.fA.value[i].fromArray(o.a); u.fB.value[i].fromArray(o.b); u.fC.value[i].fromArray(o.c); u.fD.value[i].fromArray(o.d); });
          v.shafts.forEach((o, i) => { u.sA.value[i].fromArray(o.a); u.sB.value[i].fromArray(o.b); u.sC.value[i].fromArray(o.c); u.sD.value[i].fromArray(o.d); u.sE.value[i].fromArray(o.e); });
          Q.vol.render(renderer, a);
          Q.volBlur.set('tSrc', a.texture).u.dir.value.set(1 / a.width, 0); Q.volBlur.render(renderer, b);
          Q.volBlur.set('tSrc', b.texture).u.dir.value.set(0, 1 / a.height); Q.volBlur.render(renderer, a);
          vol = a;
        }
        const postAO = !fr.forward && P.occ ? 1 : 0;
        if (vol || postAO || gi) {
          const u = Q.compose.u; u.tColor.value = src; u.tVol.value = vol ? vol.texture : ctx.blank.black; u.tOcc.value = P.occ || ctx.blank.white; u.tGI.value = gi || ctx.blank.black;
          if (vol) u.volTexel.value.set(1 / vol.width, 1 / vol.height);
          u.cp.value.set(vol ? 1 : 0, postAO, gi ? giK : 0, exposure); run(Q.compose, next());
        }
        custom('hdr');
        if (fr.meter) exposure = fr.meter(src) ?? exposure;
        if (!fr.grade) lv = fr.levels || null;
        const setVel = p => { p.u.reproj.value.copy(fr.reproj); p.u.tVel.value = fr.velocity || ctx.blank.black; p.u.hasVel.value = fr.velocity ? 1 : 0; };
        if (Q.taa) {
          const hs = lazy('taa', () => [full('taa0'), full('taa1')]); P.hi = (P.hi || 0) ^ 1;
          P.accum = P.histValid ? (P.accum || 0) + 1 : 0;
          setVel(Q.taa); const u = Q.taa.u; u.tColor.value = src; u.tHist.value = hs[P.hi ^ 1].texture; u.texel.value.set(1 / w, 1 / h);
          u.tp.value.set(Math.max(TUNE.taaBlend, 1 / (P.accum + 1)), P.histValid ? 0 : 1, Math.max(exposure, 1e-3), fr.still ? 1.0 : 0);
          run(Q.taa, hs[P.hi]); P.histValid = true;
        }
        const mb = (f.forceMotionBlur || look.motionBlur) * ch.motion;
        if (Q.mblur && mb > 0 && !fr.cut) { setVel(Q.mblur); Q.mblur.set('tColor', src).u.mb.value.set(mb, TUNE.motionBlurMaxPx / 1080, w / h, 0); run(Q.mblur, next()); }
        if (Q.dofPrep && fr.dof) {
          const dv = f.dof < 12 ? 3 : 2, a = lazy('dofA', () => target(w / dv, h / dv)), b = lazy('dofB', () => target(w / dv, h / dv));
          const px = Math.min(w, h) / 1080 / dv;
          Q.dofPrep.u.dof.value.set(fr.dof.focus, fr.dof.scale * (h / dv), TUNE.dofMaxPx * px * Math.min(1.5, Math.max(0.5, fr.dof.strength)), exposure);
          Q.dofPrep.u.dof2.value.set(fr.dof.band || 0, fr.dof.near ?? 1, fr.dof.far ?? 1);
          Q.dofPrep.set('tColor', src).u.texel.value.set(dv / 2 / w, dv / 2 / h); Q.dofPrep.render(renderer, a);
          Q.dofGather.set('tSrc', a.texture).u.texel.value.set(1 / a.width, 1 / a.height); Q.dofGather.render(renderer, b);
          Q.dofMix.set('tColor', src).set('tDof', b.texture).u.texel.value.set(1 / a.width, 1 / a.height); run(Q.dofMix, next());
        }
        if (ch.blur > 0) {
          const a = lazy('blurA', () => target(w / 4, h / 4)), b = lazy('blurB', () => target(w / 8, h / 8));
          Q.down.u.bp.value.set(0, 0, 0, 1); Q.down.set('tSrc', src).u.texel.value.set(1.5 / w, 1.5 / h); Q.down.render(renderer, a);
          Q.down.set('tSrc', a.texture).u.texel.value.set(1 / a.width, 1 / a.height); Q.down.render(renderer, b); blur = b.texture;
        }
        if (lv && lv.local > 0.01) {
          const lw = 96, lh = Math.max(8, Math.round((96 * h) / w)), mk = () => target(lw, lh, { format: THREE.RGFormat, name: 'local' });
          const a = lazy('locA', mk), b = lazy('locB', mk);
          Q.localDown.set('tSrc', src).u.texel.value.set(1 / lw, 1 / lh); Q.localDown.render(renderer, a);
          for (const k of [1, 2]) { Q.localBlur.set('tSrc', a.texture).u.dir.value.set(k / lw, 0); Q.localBlur.render(renderer, b); Q.localBlur.set('tSrc', b.texture).u.dir.value.set(0, k / lh); Q.localBlur.render(renderer, a); }
          local = a.texture;
        }
        if (f.bloom && look.bloom.strength > 0) {
          const n = f.bloom, dn = lazy('down', () => Array.from({ length: n }, (_, i) => target(w >> (i + 1), h >> (i + 1), { name: 'bloom' }))), up = lazy('up', () => dn.slice(0, -1).map(t => target(t.width, t.height, { name: 'bloomup' })));
          let s = src, sw = w, sh = h;
          dn.forEach((t, i) => { Q.down.u.bp.value.set(look.bloom.threshold, TUNE.bloomKnee, i ? 0 : 1, exposure); Q.down.set('tSrc', s).u.texel.value.set(1 / sw, 1 / sh); Q.down.render(renderer, t); s = t.texture; sw = t.width; sh = t.height; });
          for (let i = n - 2; i >= 0; i--) { Q.up.set('tSrc', s).set('tBase', dn[i].texture).set('spread', look.bloom.radius).u.texel.value.set(1 / sw, 1 / sh); Q.up.render(renderer, up[i]); s = up[i].texture; sw = up[i].width; sh = up[i].height; }
          bloom = s;
        }
        P.hist = f.ssr && prep ? prep.texture : null;
      } else { custom('hdr'); if (fr.meter) exposure = fr.meter(null) ?? exposure; }

      P.setGrade(fr.grade || (f.post ? look.grade : PLAIN));
      const u = Q.final.u, c4 = (k, c, a) => u[k].value.set(c[0], c[1], c[2], a);
      u.tColor.value = src; u.tBloom.value = bloom || ctx.blank.black; u.tBlur.value = blur || ctx.blank.black; u.tLut.value = lut; u.texel.value.set(1 / w, 1 / h);
      u.L0.value.set(exposure, bloom ? look.bloom.strength * 2 : 0, f.aa === 'taa' ? look.sharpen : 0, w / h);
      u.L1.value.set(f.post ? look.vignette : 0, f.post ? look.grain : 0, (f.post ? look.aberration * ch.motion : 0) + ch.aberration, fr.realTime ?? fr.time);
      u.L2.value.set(ch.desaturate, blur ? ch.blur : 0, ch.distort, ch.letterbox); u.L3.value.set(ch.frost, ch.wet, ch.vignette, ch.heat); u.L4.value.set(ch.glitch, 0, 0, 0);
      u.L7.value.set(ch.radialBlur || 0, ch.warp || 0, ch.swirl || 0, ch.ripple || 0); u.L8.value.set(ch.ghost || 0, ch.posterize || 0, ch.static || 0, ch.thermal || 0);
      u.L9.value.set(ch.warmth || 0, ch.center?.[0] ?? 0.5, 1 - (ch.center?.[1] ?? 0.5));
      u.tLocal.value = local || ctx.blank.black;
      if (lv) { u.L5.value.set(1 - METER.localHigh * lv.local, 1 - METER.localLow * lv.local, lv.pivot, local ? 1 : 0); u.L6.value.set(lv.veil, lv.gain, 0, 0); } else { u.L5.value.set(1, 1, 0, 0); u.L6.value.set(0, 1, 0, 0); }
      fr.balance && !fr.grade ? u.cBal.value.fromArray(fr.balance) : u.cBal.value.set(1, 1, 1);
      for (let i = 0; i < 4; i++) { const w4 = fr.waves?.[i]; w4 ? u.waves.value[i].fromArray(w4) : u.waves.value[i].set(0, 0, 0, 0); }
      c4('cFade', ch.fadeColor, ch.fade); c4('cFlash', ch.flashColor, ch.flash * 2); c4('cDamage', ch.damageColor, ch.damage); c4('cTint', ch.tint, ch.tintAmount);
      const ldr = P.custom.some(c => c.enabled && c.stage === 'ldr');
      if (Q.fxaa || ldr) {
        run(Q.final, lazy('ldr', () => target(w, h, { type: THREE.UnsignedByteType, name: 'ldr' })));
        custom('ldr');
        const last = Q.fxaa || Q.copy; if (Q.fxaa) Q.fxaa.u.texel.value.set(1 / w, 1 / h);
        last.set('tSrc', src).render(renderer, out);
      } else Q.final.render(renderer, out);
      P.occValid = !!P.occ;
    },
    bytes() { let b = 0; for (const t of Object.values(P.T)) for (const x of Array.isArray(t) ? t : [t]) b += targetBytes(x); return b; },
    restore() { P.T = {}; P.fk = ''; P.w = 0; P.reading = false; if (lut) lut.needsUpdate = true; },
    dispose() { free(); freePasses(); for (const c of P.custom) c.pass?.dispose(); noise?.dispose(); lut?.dispose(); },
  });
  Object.defineProperty(P, 'scene', { get: () => P.T.scene });
  return P;
}
