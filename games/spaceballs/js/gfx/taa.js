// Temporal antialiasing and upscaling, and motion blur from the same motion vectors.
import * as THREE from './three.js';
import * as S from './taashaders.js';
import { GT, FLAGS } from './tuning.js';
import { SEAMS } from './seams.js';

export function halton(i, b) { let f = 1, r = 0; while (i > 0) { f /= b; r += f * (i % b); i = Math.floor(i / b); } return r; }
// Sub-pixel offset in input pixels, within -0.5..0.5.
export function jitter(i, phases = 8, out = [0, 0]) { const k = (i % phases) + 1; out[0] = halton(k, 2) - 0.5; out[1] = halton(k, 3) - 0.5; return out; }
// More phases the further the image is enlarged.
export const phasesFor = ratio => Math.round(Math.min(32, Math.max(8, 8 * ratio * ratio)));
// Whether the camera jumped between two frames without saying so. `reach` scales the distance allowed.
export function jumped(a, b, pa, pb, reach = 1) {
  const A = a.elements, B = b.elements;
  const d = Math.hypot(A[12] - B[12], A[13] - B[13], A[14] - B[14]);
  const c = A[8] * B[8] + A[9] * B[9] + A[10] * B[10];
  return d > GT.taaJumpM * reach || c < GT.taaJumpCos || Math.abs(pa / pb - 1) > 0.25;
}
// Share of the frame the shutter stays open, so that blur does not depend on frame rate.
export const shutterFor = (dt, motion = 1) => (dt > 0 ? GT.blurShutterK * Math.max(0, Math.min(1, motion)) * Math.min(1.5, Math.max(0.4, 1 / 60 / dt)) : 0);

const U = v => ({ value: v }), v4 = () => U(new THREE.Vector4());

export class TAA {
  constructor(post, pass) {
    this.post = post; this.r = post.r; this.pass = pass;
    this.valid = false; this.age = 0; this.phase = 0; this.still = -1; this.j = [0, 0]; this.up = false; this.ratio = 1; this.i = this.vi = 0;
    this.velocity = null; this.opaque = false; this.reactK = 1; this.held = false; this.out = null; this.oldP = 1;
    for (const k of ['saved', 'oldWorld', 'vp', 'prevVP', 'inv']) this[k] = new THREE.Matrix4();
    this.camvel = pass(S.CAMVEL, { tDepth: post.common.tDepth, uNF: post.common.uNF, reproj: U(new THREE.Matrix4()) });
    this.react = pass(S.REACT, { tOpaque: U(null), tFull: U(null), rp: v4() });
    this.res = [0, 1].map(up => pass(S.RESOLVE, { tColor: U(null), tHist: U(null), tReact: U(null), tVel: U(null), tOldVel: U(null), inSize: v4(), outSize: v4(), jit: v4(), tp: v4(), tp2: v4() }, up ? { defines: { UPSCALE: '' } } : {}));
    this.sharp = pass(S.SHARPEN, { tSrc: U(null), tVeil: U(null), sp: v4() });
    this.mb = { tVel: U(null), mb: v4(), mbSize: v4() };
  }
  rt(w, h, o = {}) { return new THREE.WebGLRenderTarget(w, h, { ...this.post.hdr, ...o }); }

  setSize(w, h, W = w, H = h) {
    this.free();
    const NEAR = { minFilter: THREE.NearestFilter, magFilter: THREE.NearestFilter };
    Object.assign(this, { w, h, W, H, ratio: W / w, up: W !== w || H !== h });
    this.hist = [this.rt(W, H), this.rt(W, H)];
    this.vel = [0, 1].map(() => this.rt(w, h, { ...NEAR, depthBuffer: true }));
    this.dst = this.rt(W, H);
    if (this.post.q.blur) {
      this.tile = Math.max(8, Math.min(32, Math.round((GT.blurMaxPx / 1080) * h * 0.5 / 2) * 2 + 4));
      const tw = Math.ceil(w / this.tile), th = Math.ceil(h / this.tile);
      this.tmax = this.rt(tw, th, NEAR); this.nmax = this.rt(tw, th, NEAR); this.dst2 = this.rt(W, H);
      this.tilemax ||= this.pass(S.TILEMAX, { ...this.mb, tiles: v4() }, { defines: { TILE: this.tile } });
      if (this.tilemax.defines.TILE !== this.tile) { this.tilemax.defines.TILE = this.tile; this.tilemax.needsUpdate = true; }
      this.neigh ||= this.pass(S.NEIGHMAX, { tTile: U(null) });
      this.objblur ||= this.pass(S.OBJBLUR, { ...this.mb, tColor: U(null), tNeigh: U(null), tiles: v4() }, { defines: { TAPS: GT.blurTaps } });
    }
    this.reset();
  }
  free() {
    for (const t of [...(this.hist || []), ...(this.vel || []), this.dst, this.dst2, this.tmax, this.nmax, this.opaqueRT, this.reactRT]) t?.dispose();
    this.hist = this.vel = this.dst = this.dst2 = this.tmax = this.nmax = this.opaqueRT = this.reactRT = this.out = null; this.valid = false;
  }
  reset() { this.valid = false; this.age = 0; this.phase = 0; }

  // Before the scene is drawn. Returns true when history was dropped.
  begin(cam, cut, reach = 1) {
    const p = cam.projectionMatrix.elements[5];
    const lost = cut || !this.valid || jumped(this.oldWorld, cam.matrixWorld, this.oldP, p, reach);
    if (lost) this.reset();
    this.oldP = p; this.oldWorld.copy(cam.matrixWorld);
    this.prevVP.copy(this.vp); this.vp.multiplyMatrices(cam.projectionMatrix, cam.matrixWorldInverse);
    if (lost) this.prevVP.copy(this.vp);
    jitter(this.phase, this.still >= 0 ? 16 : phasesFor(this.ratio), this.j);
    this.opaque = false; this.reach = reach;
    SEAMS.taa.frame = this.phase; SEAMS.taa.jitter.set((2 * this.j[0]) / this.w, (2 * this.j[1]) / this.h);
    return lost;
  }
  // Shift the projection for the main pass only.
  apply(cam) {
    this.saved.copy(cam.projectionMatrix); this.jittered = true;
    const e = cam.projectionMatrix.elements;
    // content moves by -jitter, so the sample at a pixel centre lies at +jitter
    e[8] += (2 * this.j[0]) / this.w; e[9] += (2 * this.j[1]) / this.h;
    cam.projectionMatrixInverse.copy(cam.projectionMatrix).invert();
  }
  restore(cam) {
    if (!this.jittered) return; this.jittered = false;
    cam.projectionMatrix.copy(this.saved); cam.projectionMatrixInverse.copy(this.saved).invert();
  }
  // Keep the opaque picture, to tell later what effects added.
  grabOpaque() {
    if (!this.hist || !this.valid || this.still >= 0 || this.opaque || FLAGS.noreact) return;
    const src = this.post.scene, r = this.r;
    if (!this.opaqueRT) {
      this.opaqueRT = this.rt(this.w, this.h, { minFilter: THREE.NearestFilter, magFilter: THREE.NearestFilter });
      this.reactRT = this.rt(this.w, this.h, { format: THREE.RedFormat, type: THREE.UnsignedByteType });
      r.initRenderTarget(this.opaqueRT);
    }
    const gl = r.getContext(), from = r.properties.get(src).__webglFramebuffer, to = r.properties.get(this.opaqueRT).__webglFramebuffer;
    if (!from || !to) return;
    gl.bindFramebuffer(gl.READ_FRAMEBUFFER, from); gl.bindFramebuffer(gl.DRAW_FRAMEBUFFER, to);
    gl.blitFramebuffer(0, 0, this.w, this.h, 0, 0, this.w, this.h, gl.COLOR_BUFFER_BIT, gl.NEAREST);
    gl.bindFramebuffer(gl.FRAMEBUFFER, from);
    this.opaque = true;
  }

  // Resolve the frame just drawn. Returns the target the rest of the chain reads.
  run(cam, exposure, shutter = 0, veil = false) {
    const P = this.post, src = P.scene, draw = (m, t) => P.draw(m, t);
    const still = this.still >= 0, live = this.valid && !still;
    this.vi = 1 - this.vi;
    const R = this.camvel.uniforms.reproj.value;
    if (live) R.multiplyMatrices(this.prevVP, this.inv.copy(this.vp).invert()); else R.identity();
    draw(this.camvel, this.vel[this.vi]);
    if (this.velocity) {
      if (live) { this.apply(cam); try { this.velocity.render(cam, this.vel[this.vi], this.vp, this.prevVP, src.depthTexture, this.reach); } finally { this.restore(cam); } }
      else this.velocity.skip();
    }
    const react = this.opaque && live;
    if (react) {
      const u = this.react.uniforms; u.tOpaque.value = this.opaqueRT.texture; u.tFull.value = src.texture; u.rp.value.set(exposure, GT.taaReactiveK * this.reactK, 0.9, 0);
      draw(this.react, this.reactRT);
    }
    const m = this.res[this.up ? 1 : 0], u = m.uniforms, from = this.hist[this.i], to = this.hist[1 - this.i];
    u.tColor.value = src.texture; u.tHist.value = from.texture; u.tReact.value = react ? this.reactRT.texture : src.texture;
    u.tVel.value = this.vel[this.vi].texture; u.tOldVel.value = this.vel[1 - this.vi].texture;
    u.inSize.value.set(this.w, this.h, 1 / this.w, 1 / this.h); u.outSize.value.set(this.W, this.H, 1 / this.W, 1 / this.H);
    u.jit.value.set(this.j[0], this.j[1], Math.max(exposure, 1e-3), !this.valid || this.still === 0 ? 1 : 0);
    const more = this.up ? Math.min(2, this.ratio * this.ratio) : 1;
    u.tp.value.set(GT.taaFrames * more, GT.taaFramesMoving * Math.sqrt(more), GT.taaClipK, react ? 1 : 0);
    u.tp2.value.set(still ? 1 : 0, this.up ? Math.min(this.ratio, 1.6) : 1, 0.04, 0);
    draw(m, to);
    this.i = 1 - this.i; this.valid = true; this.age++; this.phase = (this.phase + 1) % 4096;
    if (still) this.still++;

    const s = this.sharp.uniforms; s.tSrc.value = to.texture; s.tVeil.value = src.texture;
    s.sp.value.set(Math.max(exposure, 1e-3), FLAGS.sharpen ?? GT.taaSharpenK, veil ? 1 : 0, 0);
    draw(this.sharp, this.dst);
    this.out = this.dst;
    if (shutter > 0.01 && live && this.tmax) this.out = this.blur(this.dst, shutter);
    return this.out;
  }
  blur(src, shutter) {
    const P = this.post, half = Math.min((GT.blurMaxPx / 1080) * this.H * 0.5, (this.tile * this.H) / this.h);
    this.mb.tVel.value = this.vel[this.vi].texture; this.mb.mb.value.set(shutter, half, 0, this.W / this.H); this.mb.mbSize.value.set(this.W, this.H, 1 / this.W, 1 / this.H);
    this.tilemax.uniforms.tiles.value.set(this.tile, 0, 0, 0); P.draw(this.tilemax, this.tmax);
    this.neigh.uniforms.tTile.value = this.tmax.texture; P.draw(this.neigh, this.nmax);
    const c = this.objblur.uniforms; c.tColor.value = src.texture; c.tNeigh.value = this.nmax.texture;
    c.tiles.value.set(this.w / this.tile, this.h / this.tile, (this.phase % 16) * 5.588, 1);
    P.draw(this.objblur, this.dst2); return this.dst2;
  }
  dispose() {
    this.free();
    for (const m of [this.camvel, this.react, ...this.res, this.sharp, this.tilemax, this.neigh, this.objblur]) m?.dispose();
  }
}
