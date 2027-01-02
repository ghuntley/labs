// Temporal antialiasing and upscaling, and motion blur from the same motion vectors.
import * as THREE from '../vendor/three.module.min.js';
import * as S from './taaglsl.js';
import { TUNE } from './tune.js';

export function halton(i, b) { let f = 1, r = 0; while (i > 0) { f /= b; r += f * (i % b); i = Math.floor(i / b); } return r; }
// Sub-pixel offset in input pixels, within -0.5..0.5.
export function jitter(i, phases = 8, out = [0, 0]) { const k = (i % phases) + 1; out[0] = halton(k, 2) - .5; out[1] = halton(k, 3) - .5; return out; }
// More phases the further the picture is enlarged.
export const phasesFor = ratio => Math.round(Math.min(32, Math.max(8, 8 * ratio * ratio)));
// Offset for per-pixel noise that walks evenly through 0..1.
export const phaseOf = i => ((i % 64) * .61803398875) % 1;

// Whether the camera jumped between two frames without saying so.
export function jumped(A, B, pa, pb) {
  const d = Math.hypot(A[12] - B[12], A[13] - B[13], A[14] - B[14]);
  const c = A[8] * B[8] + A[9] * B[9] + A[10] * B[10];
  return d > TUNE.taaJumpM || c < TUNE.taaJumpCos || Math.abs(pa / pb - 1) > .25;
}

// Share of this frame's motion to smear, so that the streak matches a fixed exposure time at any frame rate.
export function shutter(dt, motion = 1, slow = 0) {
  if (!(dt > 0) || !(motion > 0) || dt > .2) return 0;
  const s = TUNE.motionBlurSec / Math.max(dt, 1 / 240);
  return Math.min(1, s) * Math.min(1, motion) * (1 - Math.min(1, slow) * .5);
}

// Internal and output pixel ratios. What is saved inside is rebuilt over frames.
export function scales(w, h, dpr, q, dyn, force = 1) {
  const full = Math.min(Math.min(dpr || 1, 2), Math.sqrt(q.maxPixels / (w * h)));
  const want = Math.min(Math.min(dpr || 1, 2) * q.scale, full) * dyn * force;
  let inner = Math.min(1, Math.max(TUNE.taaMinScale, want / full));
  if (inner > .97) inner = 1;
  return { out: full, inner };
}

const v4 = () => ({ value: new THREE.Vector4() }), tx = () => ({ value: null }), m4 = () => ({ value: new THREE.Matrix4() });
const NEAR = { minFilter: THREE.NearestFilter, magFilter: THREE.NearestFilter };

// ctx: { pass(fs, uniforms, defines), draw(m, target), rt(w, h, o) }
export function createTAA(renderer, { pass, draw, rt }) {
  let T = null, i = 0, vi = 0, oldP = 1, jittered = false;
  const j = [0, 0], saved = new THREE.Matrix4(), oldWorld = new THREE.Matrix4(), vp = new THREE.Matrix4(), prevVP = new THREE.Matrix4(), reproj = new THREE.Matrix4(), inv = new THREE.Matrix4(), mid = new THREE.Vector3();
  const mats = new Map();
  const get = (k, fs, u, d = {}) => { const key = k + JSON.stringify(d); let m = mats.get(key); if (!m) mats.set(key, m = pass(fs, u(), d)); return m; };

  const A = {
    valid: false, age: 0, phase: 0, still: -1, quiet: false, seed: false, jitter: j, up: false, velocity: null, opaque: false, ratio: 1, speed: 0,
    get on() { return !!T; },
    get targets() { return T; },
    setSize(w, h, W, H) {
      A.free();
      const vel = () => rt(w, h, { ...NEAR, depthBuffer: true });
      A.ratio = W / w; A.up = W !== w || H !== h;
      T = { w, h, W, H, hist: [rt(W, H), rt(W, H)], vel: [vel(), vel()], react: null, opaque: null, out: rt(W, H) };
      const tile = Math.max(8, Math.min(32, Math.round(TUNE.motionBlurMaxPx / 1080 * h * .5 / 2) * 2 + 4));
      T.tile = tile; T.tw = Math.ceil(w / tile); T.th = Math.ceil(h / tile);
      T.tmax = rt(T.tw, T.th, NEAR); T.nmax = rt(T.tw, T.th, NEAR);
      A.valid = false; A.age = 0;
    },
    free() { if (!T) return; for (const k in T) for (const t of [].concat(T[k])) t?.dispose?.(); T = null; A.valid = false; },
    dispose() { A.free(); for (const m of mats.values()) m.dispose(); mats.clear(); },
    reset() { A.valid = false; A.age = 0; A.phase = 0; },

    // Before the scene is drawn. Returns true when history was dropped.
    begin(camera, cut) {
      const p = camera.projectionMatrix.elements[5];
      const lost = cut || !A.valid || jumped(oldWorld.elements, camera.matrixWorld.elements, oldP, p);
      if (lost) { A.reset(); A.velocity?.reset(); }
      oldP = p; oldWorld.copy(camera.matrixWorld);
      prevVP.copy(vp); vp.multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse);
      if (lost) prevVP.copy(vp);
      // how fast the middle of the picture travels, in output pixels
      mid.set(0, 0, .9).applyMatrix4(inv.copy(vp).invert()).applyMatrix4(prevVP);
      A.speed = A.still >= 0 ? 0 : Math.hypot(mid.x * T.W, mid.y * T.H) * .5;
      jitter(A.phase, A.still >= 0 ? 16 : phasesFor(A.ratio), j);
      A.opaque = false; A.seed = false;
      A.velocity?.begin(A.still < 0);
      return lost;
    },
    // Shift the projection for the main pass only.
    apply(camera) {
      saved.copy(camera.projectionMatrix); jittered = true;
      const e = camera.projectionMatrix.elements;
      // content moves by -jitter, so the sample at a pixel centre lies at +jitter
      e[8] += 2 * j[0] / T.w; e[9] += 2 * j[1] / T.h;
      camera.projectionMatrixInverse.copy(camera.projectionMatrix).invert();
    },
    restore(camera) {
      if (!jittered) return; jittered = false;
      camera.projectionMatrix.copy(saved); camera.projectionMatrixInverse.copy(saved).invert();
    },
    // Keep the opaque picture, to tell later what effects added.
    grabOpaque(src) {
      if (!T || A.opaque || A.still >= 0 || !A.valid || src.samples) return;
      if (!T.opaque) { T.opaque = rt(T.w, T.h, NEAR); T.react = rt(T.w, T.h, { format: THREE.RedFormat, type: THREE.UnsignedByteType }); renderer.initRenderTarget(T.opaque); }
      const gl = renderer.getContext(), from = renderer.properties.get(src).__webglFramebuffer, to = renderer.properties.get(T.opaque).__webglFramebuffer;
      if (!from || !to) return;
      const sc = gl.isEnabled(gl.SCISSOR_TEST); if (sc) gl.disable(gl.SCISSOR_TEST);
      gl.bindFramebuffer(gl.READ_FRAMEBUFFER, from); gl.bindFramebuffer(gl.DRAW_FRAMEBUFFER, to);
      gl.blitFramebuffer(0, 0, T.w, T.h, 0, 0, T.w, T.h, gl.COLOR_BUFFER_BIT, gl.NEAREST);
      gl.bindFramebuffer(gl.FRAMEBUFFER, from);
      if (sc) gl.enable(gl.SCISSOR_TEST);
      A.opaque = true;
    },

    motion(camera, depth) {
      vi = 1 - vi;
      const m = get('camvel', S.CAMVEL, () => ({ reproj: m4() }));
      if (A.valid && A.still < 0) reproj.multiplyMatrices(prevVP, inv.copy(vp).invert()); else reproj.identity();
      m.uniforms.reproj.value.copy(reproj);
      draw(m, T.vel[vi]);
      if (A.velocity && A.still < 0) {
        if (A.valid) { A.apply(camera); try { A.velocity.render(camera, T.vel[vi], vp, prevVP, depth); } finally { A.restore(camera); } }
        else A.velocity.render(camera, T.vel[vi], vp, vp, depth);
      }
      return A.lastVel = T.vel[vi].texture;
    },

    resolve(src, scene, exposure) {
      const react = A.opaque && A.valid && A.still < 0 && TUNE.on.reactive !== false;
      if (react) {
        const m = get('react', S.REACT, () => ({ tOpaque: tx(), tFull: tx(), rp: v4() }));
        m.uniforms.tOpaque.value = T.opaque.texture; m.uniforms.tFull.value = scene; m.uniforms.rp.value.set(exposure, TUNE.taaReactive, .9, 0);
        draw(m, T.react);
      }
      const m = get('taa', S.RESOLVE, () => ({ tColor: tx(), tHist: tx(), tReact: tx(), tVel: tx(), tOldVel: tx(), inSize: v4(), outSize: v4(), jit: v4(), tp: v4(), tp2: v4() }), A.up ? { UPSCALE: 1 } : {});
      const U = m.uniforms, from = T.hist[i], to = T.hist[1 - i];
      U.tColor.value = src; U.tHist.value = from.texture; U.tReact.value = react ? T.react.texture : from.texture;
      U.tVel.value = T.vel[vi].texture; U.tOldVel.value = T.vel[1 - vi].texture;
      U.inSize.value.set(T.w, T.h, 1 / T.w, 1 / T.h); U.outSize.value.set(T.W, T.H, 1 / T.W, 1 / T.H);
      const still = A.still >= 0;
      U.jit.value.set(j[0], j[1], Math.max(exposure, 1e-3), !A.valid || A.still === 0 ? 1 : 0);
      const more = A.up ? Math.min(2, A.ratio * A.ratio) : 1;
      U.tp.value.set(TUNE.taaFrames * more, TUNE.taaFramesMoving * Math.sqrt(more), TUNE.taaClip, react ? 1 : 0);
      U.tp2.value.set(still ? 1 : 0, A.up ? Math.min(A.ratio, 1.5) : 1, .04, A.seed ? 3 : 1);
      draw(m, to);
      i = 1 - i; A.valid = true; A.age++; A.phase = (A.phase + 1) % 4096;
      if (still) A.still++;
      return to.texture;
    },
    // obj, cam: share of the frame's motion smeared on moving things and by the camera.
    blur(src, obj, cam, taps) {
      const half = Math.min(TUNE.motionBlurMaxPx / 1080 * T.H * .5, T.tile * T.H / T.h);
      const set = U => { U.tVel.value = T.vel[vi].texture; U.mb.value.set(obj, half, cam, 0); U.mbSize.value.set(T.W, T.H, 1 / T.W, 1 / T.H); };
      const a = get('tilemax', S.TILEMAX, () => ({ tVel: tx(), mb: v4(), mbSize: v4(), tiles: v4() }), { TILE: T.tile });
      set(a.uniforms); a.uniforms.tiles.value.set(T.tile, 0, 0, 0); draw(a, T.tmax);
      const b = get('neighmax', S.NEIGHMAX, () => ({ tTile: tx() })); b.uniforms.tTile.value = T.tmax.texture; draw(b, T.nmax);
      const c = get('objblur', S.OBJBLUR, () => ({ tVel: tx(), mb: v4(), mbSize: v4(), tColor: tx(), tNeigh: tx(), tiles: v4() }), { TAPS: taps });
      set(c.uniforms); c.uniforms.tColor.value = src; c.uniforms.tNeigh.value = T.nmax.texture;
      c.uniforms.tiles.value.set(T.w / T.tile, T.h / T.tile, (A.phase % 16) * 5.588, 0);
      draw(c, T.out); return T.out.texture;
    },
  };
  return A;
}
