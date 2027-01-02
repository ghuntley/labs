// Temporal antialiasing and upscaling, and motion blur from the same motion vectors.
import * as THREE from '../vendor/three.module.min.js';
import * as S from './taagsl.js';
import { TAA, BLUR, jitter, phasesFor, jumped } from './tuning.js';

const U = v => ({ value: v }), v4 = () => U(new THREE.Vector4()), m4 = () => U(new THREE.Matrix4());

// Whether a transparent draw should loosen the history behind it. Effects and particles should;
// glass, decals, clouds, water, light shafts and other things that stay put should not.
const SEEN = Symbol('s3react'), TIMED = /^(u_?)?(t|time|u|phase|prog|progress|age|life)$/i;
export function reactive(m, o, frame = 0) {
  const u = o.userData.reactive ?? m.userData.reactive;
  if (u !== undefined) return !!u;
  if (!m.transparent || m.colorWrite === false || m.depthWrite) return false;
  if (m.isMeshStandardMaterial || m.isMeshLambertMaterial || m.isMeshPhongMaterial) return false;
  if (m.isSpriteMaterial || m.isPointsMaterial || m.isLineBasicMaterial) return true;
  let s = o[SEEN];
  const e = o.matrixWorld.elements, sig = e[0] + e[5] * 3 + e[10] * 7 + e[12] * 11 + e[13] * 13 + e[14] * 17 + e[2] * 5 + m.opacity * 19;
  if (!s) {
    let always = false;
    if (m.isShaderMaterial) {
      always = Object.keys(m.uniforms || {}).some(k => TIMED.test(k));
      if (!always) for (const k in o.geometry?.attributes || {}) { const at = o.geometry.attributes[k]; if ((at.usage ?? at.data?.usage) === THREE.DynamicDrawUsage) { always = true; break; } }
    }
    // something that turns up mid-shot is likely an effect
    s = o[SEEN] = { always, sig, until: frame > 2 ? frame + 30 : -1 };
  } else if (s.sig !== sig) { s.sig = sig; s.until = frame + 30; }
  return s.always || frame <= s.until;
}

// ctx: { r, P (makes a pass), draw, hdr, common, taps }
export function createTAA({ r, P, draw, hdr, common, taps }) {
  const NEAR = { ...hdr, minFilter: THREE.NearestFilter, magFilter: THREE.NearestFilter };
  const j = [0, 0], saved = new THREE.Matrix4(), vp = new THREE.Matrix4(), oldVP = new THREE.Matrix4(), oldW = new THREE.Matrix4(), reproj = new THREE.Matrix4(), blurReproj = new THREE.Matrix4(), inv = new THREE.Matrix4();
  let T = null, H = null, i = 0, vi = 0, oi = 0, bi = 0, oldP = 1, jittered = false;

  const camvel = P(S.CAMVEL, { tDepth: common.tDepth, uNF: common.uNF, uReproj: U(reproj) });
  const RU = { tColor: U(null), tHist: U(null), tVel: U(null), tOldVel: U(null), uIn: v4(), uOut: v4(), uJit: v4(), uT: v4(), uT2: v4(), uT3: U(new THREE.Vector2()), uT4: U(new THREE.Vector2()), uK: U(1) };
  const resolve = [P(S.RESOLVE, RU), P(S.RESOLVE, RU, { defines: { UPSCALE: '' } })];
  const finish = P(S.FINISH, { tSrc: U(null), tHist: U(null), uPx: U(new THREE.Vector2()), uS: U(new THREE.Vector2()) });
  const TILE = 16;
  const MU = { tVel: U(null), uMB: v4(), uSize: v4(), uReproj: U(blurReproj), uNF: common.uNF };
  const tilemax = taps ? P(S.TILEMAX, MU, { defines: { TILE } }) : null;
  const neigh = taps ? P(S.NEIGHMAX, { tTile: U(null) }) : null;
  const objblur = taps ? P(S.OBJBLUR, { ...MU, tColor: U(null), tNeigh: U(null), uTiles: U(new THREE.Vector3()) }, { defines: { TAPS: taps } }) : null;
  const rt = (w, h, o) => new THREE.WebGLRenderTarget(w, h, o);
  const free = o => { if (o) for (const k in o) for (const t of [].concat(o[k])) t?.dispose?.(); };

  const A = {
    valid: false, hold: false, held: 0, age: 0, phase: 0, still: -1, stillN: 0, quiet: false, jitter: j, up: false, ratio: 1, velocity: null, opaque: false, vp, oldVP,

    setSize(w, h, W, Hh) {
      if (T && T.w === w && T.h === h && H.w === W && H.h === Hh) return;
      free(T);
      A.ratio = W / w; A.up = W !== w || Hh !== h;
      T = { w, h, pre: rt(w, h, hdr), vel: Array.from({ length: taps ? 3 : 2 }, () => rt(w, h, { ...NEAR, depthBuffer: true })), opaque: null };
      if (taps) { T.tw = Math.ceil(w / TILE); T.th = Math.ceil(h / TILE); T.tmax = rt(T.tw, T.th, NEAR); T.nmax = rt(T.tw, T.th, NEAR); }
      // history lives at output size and survives a change of internal resolution
      if (!H || H.w !== W || H.h !== Hh) { free(H); H = { w: W, h: Hh, hist: [rt(W, Hh, hdr), rt(W, Hh, hdr)], blur: taps ? rt(W, Hh, hdr) : null }; A.reset(); }
      A.fresh = true; A.held = 0;
    },
    get pre() { return T.pre; },
    get opaqueTex() { return A.opaque ? T.opaque.texture : null; },
    dispose() { free(T); free(H); T = H = null; },
    reset() { A.valid = false; A.age = 0; A.phase = 0; },
    // The next n frames gather one still picture.
    settle(n, hush = false) { A.still = 0; A.stillN = n; A.phase = 0; A.hush = hush; },

    // Before the scene is drawn. Returns true when history was dropped.
    begin(cam, cut) {
      vp.multiplyMatrices(cam.projectionMatrix, cam.matrixWorldInverse);
      const p = cam.projectionMatrix.elements[5];
      if (A.still > 0 && (cut || jumped(oldW.elements, cam.matrixWorld.elements, oldP, p))) A.still = -1;
      const lost = cut || !A.valid || jumped(oldW.elements, cam.matrixWorld.elements, oldP, p);
      if (lost) { A.reset(); oldVP.copy(vp); A.velocity?.reset(); }
      if (A.still >= 0) oldVP.copy(vp);
      oldP = p; oldW.copy(cam.matrixWorld);
      jitter(A.phase, A.still >= 0 ? Math.max(8, A.stillN) : phasesFor(A.ratio), j);
      A.opaque = false;
      A.velocity?.begin();
      return lost;
    },
    get tracking() { return A.still < 0; },
    apply(cam) {
      saved.copy(cam.projectionMatrix); jittered = true;
      const e = cam.projectionMatrix.elements;
      // content moves by -jitter, so the sample at a pixel centre lies at +jitter
      e[8] += (2 * j[0]) / T.w; e[9] += (2 * j[1]) / T.h;
      cam.projectionMatrixInverse.copy(cam.projectionMatrix).invert();
    },
    restore(cam) {
      if (!jittered) return; jittered = false;
      cam.projectionMatrix.copy(saved); cam.projectionMatrixInverse.copy(saved).invert();
    },
    reacts(m, o) { return A.still < 0 && reactive(m, o, A.age); },
    // Keep the opaque picture, to tell later what effects added.
    grabOpaque(src) {
      if (A.opaque || A.still >= 0 || !A.valid) return;
      if (!T.opaque) { T.opaque = rt(T.w, T.h, NEAR); r.initRenderTarget(T.opaque); }
      const gl = r.getContext(), from = r.properties.get(src).__webglFramebuffer, to = r.properties.get(T.opaque).__webglFramebuffer;
      if (!from || !to) return;
      gl.bindFramebuffer(gl.READ_FRAMEBUFFER, from); gl.bindFramebuffer(gl.DRAW_FRAMEBUFFER, to);
      gl.blitFramebuffer(0, 0, T.w, T.h, 0, 0, T.w, T.h, gl.COLOR_BUFFER_BIT, gl.NEAREST);
      gl.bindFramebuffer(gl.FRAMEBUFFER, from);
      A.opaque = true;
    },

    motion(cam) {
      // the vectors motion blur last used are kept, for frames drawn between two steps of the game
      oi = vi; do vi = (vi + 1) % T.vel.length; while (A.hold && vi === bi);
      if (A.valid && A.still < 0) reproj.multiplyMatrices(oldVP, inv.copy(vp).invert()); else reproj.identity();
      draw(camvel, T.vel[vi]);
      if (A.velocity && A.still < 0) {
        A.apply(cam);
        try { A.velocity.render(cam, T.vel[vi], vp, oldVP, common.tDepth.value); } finally { A.restore(cam); }
      }
    },

    resolve(exposure) {
      const from = H.hist[i], to = H.hist[1 - i], still = A.still >= 0;
      RU.tColor.value = T.pre.texture; RU.tHist.value = from.texture; RU.tVel.value = T.vel[vi].texture; RU.tOldVel.value = T.vel[A.fresh ? vi : oi].texture;
      RU.uIn.value.set(T.w, T.h, 1 / T.w, 1 / T.h); RU.uOut.value.set(H.w, H.h, 1 / H.w, 1 / H.h);
      RU.uK.value = Math.max(exposure, 1e-3);
      RU.uJit.value.set(j[0], j[1], !A.valid || A.still === 0 ? 1 : 0, still ? 1 : 0);
      const more = A.up ? Math.min(2, A.ratio * A.ratio) : 1;
      RU.uT.value.set(TAA.frames * more, TAA.framesMoving * Math.sqrt(more), TAA.clip, TAA.clipDither);
      RU.uT2.value.set(A.up ? Math.min(A.ratio, 2) : 1, A.opaque ? TAA.reactive : 0, 0.04, TAA.framesResampled * Math.sqrt(more));
      RU.uT3.value.set(TAA.lobe, TAA.ditherFrames * more); RU.uT4.value.set(TAA.ditherFramesMoving * Math.sqrt(more), 0);
      draw(resolve[A.up ? 1 : 0], to);
      i = 1 - i; A.valid = true; A.fresh = false; A.age = A.still === 0 ? 1 : A.age + 1; A.phase = (A.phase + 1) % 4096;
      oldVP.copy(vp);
      if (still) { A.still++; A.quiet = A.hush && A.still < A.stillN; }
      return to;
    },
    get out() { return H.hist[i]; },
    // Leave still gathering; the picture gathered so far carries on as history.
    endStill() { if (A.still >= 0) { A.still = -1; A.quiet = false; A.velocity?.reset(); A.fresh = true; } },

    blur(src, shutter) {
      if (!taps || A.age < 2 || A.still >= 0) { A.held = 0; return src; }
      if (A.hold) shutter = A.held; else { A.held = shutter; bi = vi; blurReproj.copy(reproj); }
      if (!(shutter > 0.01)) return src;
      const half = Math.min(BLUR.maxFrac * H.h * 0.5, (TILE * H.h) / T.h);
      MU.tVel.value = T.vel[bi].texture; MU.uMB.value.set(shutter, half, BLUR.camera, BLUR.minPx * 0.5 * (H.h / 1080)); MU.uSize.value.set(H.w, H.h, 1 / H.w, 1 / H.h);
      draw(tilemax, T.tmax);
      neigh.uniforms.tTile.value = T.tmax.texture; draw(neigh, T.nmax);
      objblur.uniforms.tColor.value = src.texture; objblur.uniforms.tNeigh.value = T.nmax.texture;
      objblur.uniforms.uTiles.value.set(T.w / TILE, T.h / TILE, (A.phase % 16) * 5.588);
      draw(objblur, H.blur);
      return H.blur;
    },
    finish(src, k = 1) {
      const u = finish.uniforms; u.tSrc.value = src; u.tHist.value = H.hist[i].texture; u.uPx.value.set(1 / H.w, 1 / H.h);
      const young = A.still >= 0 ? 0 : Math.max(0, 1 - (A.age - 1) / 4);
      u.uS.value.set((A.up ? TAA.sharpenUp : TAA.sharpen) * k * (1 - young * 0.7), young);
      draw(finish, null);
    },
  };
  return A;
}
