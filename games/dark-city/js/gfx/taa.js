// Temporal antialiasing and upscaling, and motion blur from the same motion vectors.
import * as THREE from '../vendor/three.js';
import * as S from './taaglsl.js';
import { U } from './shared.js';
import { jitter, phasesFor, jumped, shutterFor } from './taamath.js';
import { createVelocity } from './velocity.js';

const v4 = () => U(new THREE.Vector4()), tx = () => U(null), m4 = () => U(new THREE.Matrix4());
const NEAR = { minFilter: THREE.NearestFilter, magFilter: THREE.NearestFilter };

export class TAA {
  constructor(R, post, mk, cfg) {
    Object.assign(this, { R, post, cfg, tune: R.tune });
    this.vel = createVelocity(R);
    this.vel.onReactive = () => this.grab();
    this.camvel = mk(S.CAMVEL, { tDepth: post.base.tDepth, cam: U(new THREE.Vector2()), reproj: m4() });
    this.react = mk(S.REACT, { tOpaque: tx(), tFull: tx(), rp: v4() });
    this.ru = { tColor: tx(), tHist: tx(), tReact: tx(), tVel: tx(), tOldVel: tx(), inSize: v4(), outSize: v4(), jit: v4(), tp: v4(), tp2: v4() };
    this.res = mk(S.RESOLVE, this.ru); this.resUp = mk(S.RESOLVE, this.ru, { defines: { UPSCALE: '' } });
    this.sharp = mk(S.SHARPEN, { tSrc: tx(), sp: v4() });
    this.mb = { tVel: tx(), mb: v4(), mbSize: v4() };
    if (cfg.blur) {
      this.tileM = mk(S.TILEMAX, { ...this.mb, tiles: v4() }, { defines: { TILE: 16 } });
      this.neighM = mk(S.NEIGHMAX, { tTile: tx() });
      this.blurM = mk(S.OBJBLUR, { ...this.mb, tColor: tx(), tNeigh: tx(), tiles: v4() }, { defines: { TAPS: cfg.blur } });
    }
    this.j = [0, 0]; this.saved = new THREE.Matrix4(); this.vp = new THREE.Matrix4(); this.oldVP = new THREE.Matrix4(); this.oldW = new THREE.Matrix4(); this.inv = new THREE.Matrix4();
    this.valid = false; this.phase = 0; this.i = 0; this.vi = 0; this.still = -1; this.oldP = 1; this.opaque = false; this.frame = 0;
  }
  setSize(w, h, W, H) {
    const P = this.post; Object.assign(this, { w, h, W, H, up: W !== w || H !== h, ratio: W / w });
    this.hist = [P.rt(W, H), P.rt(W, H)];
    this.vt = [0, 1].map(() => P.rt(w, h, { ...NEAR, depthBuffer: true }));
    this.out = P.rt(W, H); this.out2 = this.cfg.blur ? P.rt(W, H) : null;
    this.opq = null; this.rct = null;
    if (this.cfg.blur) { this.tw = Math.ceil(w / 16); this.th = Math.ceil(h / 16); this.tmax = P.rt(this.tw, this.th, NEAR); this.nmax = P.rt(this.tw, this.th, NEAR); }
    this.valid = false;
  }
  get velocity() { return this.vt[this.vi].texture; }

  // Before the scene is drawn: drops history on a cut and shifts the projection.
  begin(cam, cut, still) {
    const p = cam.projectionMatrix.elements[5]; this.cam = cam;
    if (cut || !this.valid || jumped(this.oldW.elements, cam.matrixWorld.elements, this.oldP, p, this.tune.taaJumpM, this.tune.taaJumpCos)) { this.valid = false; this.phase = 0; this.vel.reset(); }
    this.still = still ? (this.valid && this.still >= 0 ? this.still + 1 : 0) : -1;
    this.oldP = p; this.oldW.copy(cam.matrixWorld);
    this.oldVP.copy(this.vp); this.vp.multiplyMatrices(cam.projectionMatrix, cam.matrixWorldInverse);
    if (!this.valid) this.oldVP.copy(this.vp);
    jitter(this.phase, this.still >= 0 ? 16 : phasesFor(this.ratio), this.j);
    this.opaque = false;
    this.vel.begin(this.valid && this.still < 0);
    this.shift(cam);
  }
  shift(cam) {
    this.saved.copy(cam.projectionMatrix);
    const e = cam.projectionMatrix.elements;
    e[8] += (2 * this.j[0]) / this.w; e[9] += (2 * this.j[1]) / this.h; // the sample at a pixel's centre lies at +jitter
    cam.projectionMatrixInverse.copy(cam.projectionMatrix).invert();
  }
  restore(cam) { cam.projectionMatrix.copy(this.saved); cam.projectionMatrixInverse.copy(this.saved).invert(); }
  end(cam) { this.vel.on = false; this.restore(cam); }

  // Keeps the opaque picture, to tell later what effects added.
  grab() {
    const P = this.post, r = P.r;
    if (!this.opq) { this.opq = P.rt(this.w, this.h, NEAR); this.rct = P.rt(this.w, this.h, { format: THREE.RedFormat, type: THREE.UnsignedByteType }); r.initRenderTarget(this.opq); }
    const gl = r.getContext(), st = r.state, from = r.properties.get(P.main).__webglFramebuffer, to = r.properties.get(this.opq).__webglFramebuffer;
    if (!from || !to) return;
    st.bindFramebuffer(gl.READ_FRAMEBUFFER, from); st.bindFramebuffer(gl.DRAW_FRAMEBUFFER, to);
    gl.blitFramebuffer(0, 0, this.w, this.h, 0, 0, this.w, this.h, gl.COLOR_BUFFER_BIT, gl.NEAREST);
    st.bindFramebuffer(gl.FRAMEBUFFER, from);
    this.opaque = true;
  }

  motion(cam) {
    const P = this.post; this.vi = 1 - this.vi;
    const u = this.camvel.uniforms;
    u.cam.value.set(cam.near, cam.far);
    if (this.valid && this.still < 0) u.reproj.value.multiplyMatrices(this.oldVP, this.inv.copy(this.vp).invert()); else u.reproj.value.identity();
    P.pass(this.camvel, this.vt[this.vi]);
    if (this.valid && this.still < 0) { this.shift(cam); try { this.vel.render(cam, this.vt[this.vi], this.vp, this.oldVP, P.main.depthTexture); } finally { this.restore(cam); } }
  }

  // Returns the resolved target.
  resolve(src, exposure, dt, motion) {
    const P = this.post, T = this.tune, live = this.valid && this.still < 0;
    const react = this.opaque && live;
    if (react) { const u = this.react.uniforms; u.tOpaque.value = this.opq.texture; u.tFull.value = P.main.texture; u.rp.value.set(exposure, T.taaReactive, 0.9, 0); P.pass(this.react, this.rct); }
    const u = this.ru, from = this.hist[this.i], to = this.hist[this.i ^= 1];
    u.tColor.value = src.texture; u.tHist.value = from.texture; u.tReact.value = react ? this.rct.texture : from.texture;
    u.tVel.value = this.vt[this.vi].texture; u.tOldVel.value = this.vt[1 - this.vi].texture;
    u.inSize.value.set(this.w, this.h, 1 / this.w, 1 / this.h); u.outSize.value.set(this.W, this.H, 1 / this.W, 1 / this.H);
    u.jit.value.set(this.j[0], this.j[1], exposure, this.valid ? 0 : 1);
    const more = this.up ? Math.min(2, this.ratio * this.ratio) : 1;
    u.tp.value.set(T.taaFrames * more, T.taaFramesMoving * Math.sqrt(more), T.taaClip, react ? 1 : 0);
    u.tp2.value.set(this.still >= 0 ? 1 : 0, this.up ? Math.min(this.ratio, 1.6) : 1, 0.04, 0);
    P.pass(this.up ? this.resUp : this.res, to);
    this.valid = true; this.phase = (this.phase + 1) % 4096;
    let out = to;
    if (T.taaSharpen > 0) { this.sharp.uniforms.tSrc.value = to.texture; this.sharp.uniforms.sp.value.set(exposure, T.taaSharpen, 0, 0); P.pass(this.sharp, this.out); out = this.out; }
    const sh = live && this.cfg.blur && T.on.blur ? shutterFor(T.motionBlurShutter, dt) * motion : 0;
    if (sh > 0.01) {
      const half = Math.min(T.motionBlurMaxPx / 1080 * this.H * 0.5, 16 * this.H / this.h);
      this.mb.tVel.value = this.velocity; this.mb.mb.value.set(sh, half, 0, this.W / this.H); this.mb.mbSize.value.set(this.W, this.H, 1 / this.W, 1 / this.H);
      this.tileM.uniforms.tiles.value.set(16, 0, 0, 0); P.pass(this.tileM, this.tmax);
      this.neighM.uniforms.tTile.value = this.tmax.texture; P.pass(this.neighM, this.nmax);
      const b = this.blurM.uniforms; b.tColor.value = out.texture; b.tNeigh.value = this.nmax.texture; b.tiles.value.set(this.w / 16, this.h / 16, (this.phase % 16) * 5.588, 1);
      P.pass(this.blurM, this.out2); out = this.out2;
    }
    return out;
  }
  clear() { this.valid = false; this.vel.clear(); }
  dispose() { this.vel.dispose(); }
}
