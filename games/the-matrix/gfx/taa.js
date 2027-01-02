// Temporal antialiasing and upscaling, and motion blur from the same motion vectors.
import * as THREE from '../vendor/three.module.min.js';
import * as S from './taashaders.js';
import { TUNE } from './tuning.js';

export function halton(i, b) { let f = 1, r = 0; while (i > 0) { f /= b; r += f * (i % b); i = Math.floor(i / b); } return r; }
// Sub-pixel offset in input pixels, within -0.5..0.5.
export function jitter(i, phases = 8, out = [0, 0]) { const k = (i % phases) + 1; out[0] = halton(k, 2) - 0.5; out[1] = halton(k, 3) - 0.5; return out; }
// More phases the further the image is enlarged.
export const phasesFor = ratio => Math.round(Math.min(32, Math.max(8, 8 * ratio * ratio)));

// Whether the camera jumped between two frames without saying so.
export function jumped(a, b, pa, pb) {
  const A = a.elements, B = b.elements;
  const d = Math.hypot(A[12] - B[12], A[13] - B[13], A[14] - B[14]);
  const c = A[8] * B[8] + A[9] * B[9] + A[10] * B[10];
  return d > TUNE.taaJumpM || c < TUNE.taaJumpCos || Math.abs(pa / pb - 1) > 0.25;
}

const v4 = () => ({ value: new THREE.Vector4() }), tx = () => ({ value: null }), m4 = () => ({ value: new THREE.Matrix4() });

// ctx: {pass, draw, rt, NEAR}
export function createTAA(R, { pass, draw, rt, NEAR }) {
  const r3 = R.renderer;
  let T = null, i = 0, vi = 0;
  const j = [0, 0], saved = new THREE.Matrix4(), world = new THREE.Matrix4(), oldWorld = new THREE.Matrix4(), reproj = new THREE.Matrix4(), inv = new THREE.Matrix4();
  let oldP = 1, jittered = false;

  const A = {
    valid: false, age: 0, phase: 0, still: -1, jitter: j, up: false, velocity: null, opaque: false, ratio: 1,
    get on() { return !!T; },
    get targets() { return T; },
    setSize(w, h, W, H) {
      A.free();
      const vel = () => rt(w, h, { ...NEAR, depthBuffer: true });
      A.ratio = W / w; A.up = W !== w || H !== h;
      T = { w, h, W, H, hist: [rt(W, H), rt(W, H)], vel: [vel(), vel()], react: null, opaque: null };
      const tile = Math.max(8, Math.min(32, Math.round((TUNE.motionBlurMaxPx / 1080) * H * 0.5 / 2) * 2 + 4));
      T.tile = tile; T.tw = Math.ceil(w / tile); T.th = Math.ceil(h / tile);
      T.tmax = rt(T.tw, T.th, NEAR); T.nmax = rt(T.tw, T.th, NEAR);
      A.valid = false; A.age = 0;
    },
    free() { if (!T) return; for (const k in T) for (const t of [].concat(T[k])) t?.dispose?.(); T = null; A.valid = false; },
    drop() { T = null; A.valid = false; },
    reset() { A.valid = false; A.age = 0; A.phase = 0; },

    // Before the scene is drawn. Returns true when history was dropped.
    begin(camera, cut) {
      world.copy(camera.matrixWorld);
      const p = camera.projectionMatrix.elements[5];
      const lost = cut || !A.valid || jumped(oldWorld, world, oldP, p);
      if (lost) A.reset();
      oldP = p; oldWorld.copy(world);
      jitter(A.phase, A.still >= 0 ? 16 : phasesFor(A.ratio), j);
      A.opaque = false;
      return lost;
    },
    // Shift the projection for the main pass only.
    apply(camera) {
      saved.copy(camera.projectionMatrix); jittered = true;
      const e = camera.projectionMatrix.elements;
      // content moves by -jitter, so the sample at a pixel centre lies at +jitter
      e[8] += (2 * j[0]) / T.w; e[9] += (2 * j[1]) / T.h;
      camera.projectionMatrixInverse.copy(camera.projectionMatrix).invert();
    },
    restore(camera) {
      if (!jittered) return; jittered = false;
      camera.projectionMatrix.copy(saved); camera.projectionMatrixInverse.copy(saved).invert();
    },
    // Keep the opaque picture, to tell later what effects added.
    grabOpaque(src) {
      if (!T || A.still >= 0) return;
      if (!T.opaque) { T.opaque = rt(T.w, T.h, NEAR); T.react = rt(T.w, T.h, { format: THREE.RedFormat, type: THREE.UnsignedByteType }); r3.initRenderTarget(T.opaque); }
      const gl = r3.getContext(), from = r3.properties.get(src).__webglFramebuffer, to = r3.properties.get(T.opaque).__webglFramebuffer;
      if (!from || !to) return;
      gl.bindFramebuffer(gl.READ_FRAMEBUFFER, from); gl.bindFramebuffer(gl.DRAW_FRAMEBUFFER, to);
      gl.blitFramebuffer(0, 0, T.w, T.h, 0, 0, T.w, T.h, gl.COLOR_BUFFER_BIT, gl.NEAREST);
      gl.bindFramebuffer(gl.FRAMEBUFFER, from);
      A.opaque = true;
    },

    // Motion vectors for this frame.
    motion(camera, vp, prevVP, depth) {
      vi = 1 - vi;
      const m = pass('camvel', S.CAMVEL, { reproj: m4() });
      if (A.valid) reproj.multiplyMatrices(prevVP, inv.copy(vp).invert()); else reproj.identity();
      m.uniforms.reproj.value.copy(reproj);
      draw(m, T.vel[vi]);
      if (A.velocity) {
        if (A.valid && A.still < 0) { A.apply(camera); try { A.velocity.render(camera, T.vel[vi], vp, prevVP, depth); } finally { A.restore(camera); } }
        else A.velocity.render(camera, T.vel[vi], vp, vp, depth);
      }
      return T.vel[vi].texture;
    },
    get vel() { return T ? T.vel[vi].texture : null; },
    get oldVel() { return T ? T.vel[1 - vi].texture : null; },

    resolve(src, scene, exposure) {
      const react = A.opaque && A.valid && A.still < 0 && !R.debug?.noreact;
      if (react) {
        const m = pass('react', S.REACT, { tOpaque: tx(), tFull: tx(), rp: v4() });
        m.uniforms.tOpaque.value = T.opaque.texture; m.uniforms.tFull.value = scene.texture; m.uniforms.rp.value.set(exposure, TUNE.taaReactive, 0.9, 0);
        draw(m, T.react);
      }
      const def = A.up ? { UPSCALE: '' } : {}; if (A.hair) def.HAIR = '';
      const m = pass('taa', S.RESOLVE, { tColor: tx(), tHist: tx(), tReact: tx(), tVel: tx(), tOldVel: tx(), inSize: v4(), outSize: v4(), jit: v4(), tp: v4(), tp2: v4(), tHair: tx(), hp: v4() }, def);
      const U = m.uniforms, from = T.hist[i], to = T.hist[1 - i];
      if (A.hair) { U.tHair.value = A.hair; U.hp.value.set(TUNE.taaHairFrames, TUNE.taaHairClip, 0, 0); }
      U.tColor.value = src.texture; U.tHist.value = from.texture; U.tReact.value = react ? T.react.texture : from.texture;
      U.tVel.value = T.vel[vi].texture; U.tOldVel.value = T.vel[1 - vi].texture;
      U.inSize.value.set(T.w, T.h, 1 / T.w, 1 / T.h); U.outSize.value.set(T.W, T.H, 1 / T.W, 1 / T.H);
      const still = A.still >= 0;
      U.jit.value.set(j[0], j[1], Math.max(exposure, 1e-3), !A.valid || A.still === 0 ? 1 : 0);
      const more = A.up ? Math.min(2, A.ratio * A.ratio) : 1;
      U.tp.value.set(TUNE.taaFrames * more, TUNE.taaFramesMoving * Math.sqrt(more), TUNE.taaClip, react ? 1 : 0);
      U.tp2.value.set(still ? 1 : 0, A.up ? Math.min(A.ratio, 1.6) : 1, 0.04, 0);
      draw(m, to);
      i = 1 - i; A.valid = true; A.age++; A.phase = (A.phase + 1) % 4096;
      if (still) A.still++;
      return to;
    },
    sharpen(src, dst, exposure, k) {
      const m = pass('rcas', S.SHARPEN, { tSrc: tx(), sp: v4() });
      m.uniforms.tSrc.value = src.texture; m.uniforms.sp.value.set(Math.max(exposure, 1e-3), k, 0, 0);
      draw(m, dst); return dst;
    },
    // shutter: share of the frame. maxLen: longest streak as a share of the height.
    blur(src, dst, shutter, maxLen, radial, taps) {
      const half = Math.min(maxLen * T.H * 0.5, (T.tile * T.H) / T.h);
      const set = U => { U.tVel.value = T.vel[vi].texture; U.mb.value.set(shutter, half, radial, T.W / T.H); U.mbSize.value.set(T.W, T.H, 1 / T.W, 1 / T.H); };
      const a = pass('tilemax', S.TILEMAX, { tVel: tx(), mb: v4(), mbSize: v4(), tiles: v4() }, { TILE: T.tile });
      set(a.uniforms); a.uniforms.tiles.value.set(T.tile, 0, 0, 0); draw(a, T.tmax);
      const b = pass('neighmax', S.NEIGHMAX, { tTile: tx() }); b.uniforms.tTile.value = T.tmax.texture; draw(b, T.nmax);
      const c = pass('objblur', S.OBJBLUR, { tVel: tx(), mb: v4(), mbSize: v4(), tColor: tx(), tNeigh: tx(), tiles: v4() }, { TAPS: taps });
      set(c.uniforms); c.uniforms.tColor.value = src.texture; c.uniforms.tNeigh.value = T.nmax.texture;
      c.uniforms.tiles.value.set(T.w / T.tile, T.h / T.tile, (A.phase % 16) * 5.588, 1);
      draw(c, dst); return dst;
    },
  };
  return A;
}
