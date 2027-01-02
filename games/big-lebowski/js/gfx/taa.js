// Temporal antialiasing and upscaling, and motion blur from the same motion vectors.
import * as THREE from './three.js';
import * as S from './taashaders.js';
import { Velocity } from './velocity.js';
import { hook, SHARED, SHARED_BLOCK, TEMPORAL, TEMPORAL_PARS } from './hooks.js';
import { TUNE } from './tuning.js';

export function halton(i, b) { let f = 1, r = 0; while (i > 0) { f /= b; r += f * (i % b); i = Math.floor(i / b); } return r; }
// Sub-pixel offset in input pixels, within -0.5..0.5.
export function jitter(i, phases = 8, out = [0, 0]) { const k = (i % phases) + 1; out[0] = halton(k, 2) - 0.5; out[1] = halton(k, 3) - 0.5; return out; }
// More phases the further the image is enlarged.
export const phasesFor = ratio => Math.round(Math.min(32, Math.max(8, 8 * ratio * ratio)));

// Whether the camera jumped between two frames without saying so.
export function jumped(a, b, pa, pb, dt = 1 / 60) {
  const A = a.elements, B = b.elements;
  const d = Math.hypot(A[12] - B[12], A[13] - B[13], A[14] - B[14]);
  const c = A[8] * B[8] + A[9] * B[9] + A[10] * B[10];
  return d > Math.max(TUNE.taaJumpM, 60 * dt) || c < TUNE.taaJumpCos || Math.abs(pa / pb - 1) > 0.25;
}

const BIAS = `vec4 gfxTex(sampler2D s, vec2 uv){ return texture(s, uv, gfxT.z); }
vec4 gfxTex(sampler2D s, vec2 uv, float b){ return texture(s, uv, b + gfxT.z); }
#undef texture2D
#define texture2D gfxTex
`;
const IGN = /fract\(\s*52\.9829189\s*\*\s*fract\(\s*dot\(\s*([\w.]+)\s*,\s*vec2\(\s*0\.06711056\s*,\s*0\.00583715\s*\)\s*\)\s*\)\s*\)/g;
const HAIR = 'if (a < uHairP.w + (dith - 0.5) * (softH ? 0.0 : 0.36)) discard;';

// Rewrites a built-in material's fragment shader for temporal gathering.
export function temporalShader(fs, { cover = false, bias = true, hash = false } = {}) {
  const C = THREE.ShaderChunk;
  let f = fs.replace(SHARED_BLOCK, '').replace(IGN, 'gfxDither($1)');
  // cut-out hair takes a wider, moving dither
  if (f.includes(HAIR)) f = f.replace(HAIR, `if (a < uHairP.w + (dith - 0.5) * (softH ? 0.0 : (gfxT.y > 0.5 ? ${TUNE.taaHairSpread.toFixed(2)} : 0.36)) || a < 0.03 * gfxT.y) discard;`);
  f = f.replace('#include <shadowmap_pars_fragment>', () => C.shadowmap_pars_fragment.replace(IGN, 'gfxDither($1)'));
  if (hash) f = f.replace('#include <alphahash_fragment>', '#ifdef USE_ALPHAHASH\nif (gfxCut(diffuseColor.a)) discard;\n#endif');
  if (cover) {
    f = f.replace('#include <alphatest_fragment>', `#ifdef USE_ALPHATEST
{ float w = clamp(fwidth(diffuseColor.a) * ${TUNE.taaCoverSpread.toFixed(2)}, 0.08, 0.5);
  float cov = clamp((diffuseColor.a - alphaTest) / w + 0.5, 0.0, 1.0);
  if (gfxT.y > 0.5 ? cov <= gfxDither(gl_FragCoord.xy + 17.0) : diffuseColor.a < alphaTest) discard; }
diffuseColor.a = 1.0;
#endif`);
  }
  const at = f.indexOf('#include <common>');
  const pars = TEMPORAL_PARS + (bias ? BIAS : '');
  return at >= 0 ? f.slice(0, at) + pars + f.slice(at) : pars + f;
}

let active = null; // the TAA whose main pass is being drawn
const owners = new WeakMap(); // renderer -> TAA

function install() {
  hook({
    name: 'taa',
    key: m => (current && !m.isShaderMaterial && !m.isMeshDepthMaterial && !m.isMeshDistanceMaterial ? 't' : ''),
    compile(p, m, r) {
      if (!owners.has(r) || m.isShaderMaterial || m.isMeshDepthMaterial || m.isMeshDistanceMaterial || m.isShadowMaterial) return;
      p.fragmentShader = temporalShader(p.fragmentShader, { cover: !!m.alphaToCoverage || !!m.userData.cover, hash: !!m.alphaHash });
    },
    draw(r, s, c, g, m, o) {
      if (!active || c !== active.cam || s !== active.scene) return;
      active.velocity.note(g, m, o);
      if (!active.strands && !m.transparent && strandKeys.size > 0 && strandish(m)) active.strands = true;
    },
  });
}
let current = null;
// Programs that mark strands, known by their cache key so that materials sharing one are recognised.
const strandKeys = new Set(), strandOf = new WeakMap();
const keyOf = m => m.type + '|' + m.customProgramCacheKey() + (m.alphaHash ? 'h' : '') + (m.isShaderMaterial ? m.fragmentShader : '');
function strandish(m) {
  let k = strandOf.get(m);
  if (k === undefined || k.n !== strandKeys.size || k.ver !== m.version) { k = { n: strandKeys.size, ver: m.version, yes: strandKeys.has(keyOf(m)) }; strandOf.set(m, k); }
  return k.yes;
}

const v4 = () => ({ value: new THREE.Vector4() }), v3 = () => ({ value: new THREE.Vector3() }), tx = () => ({ value: null }), m4 = () => ({ value: new THREE.Matrix4() });
const NEAR = { minFilter: THREE.NearestFilter, magFilter: THREE.NearestFilter };

export class TAA {
  // post: the Post that owns the targets and draws full-screen passes.
  constructor(post, q) {
    this.post = post; this.r = post.r; this.q = q;
    this.velocity = new Velocity(this.r);
    this.velocity.onReactive = l => this.grab(l);
    this.valid = false; this.age = 0; this.phase = 0; this.still = -1; this.quiet = false; this.jit = [0, 0]; this.ratio = 1; this.up = false;
    this.i = 0; this.vi = 0; this.cutNext = true; this.flow = null; this.flowWas = null; this.motion = 1; this.dt = 1 / 60;
    for (const k of ['proj', 'oldProj', 'view', 'oldView', 'vp', 'oldVP', 'world', 'oldWorld', 'tmp', 'inv']) this[k] = new THREE.Matrix4();
    const mk = (fs, u, defines = {}) => post.material(fs, u, { defines });
    this.mVel = mk(S.CAMVEL, { tDepth: tx(), uReproj: m4(), uInvVP: m4(), uOldVP: m4(), uCam: v4(), uFlow: v4(), uFlowLo: v3(), uFlowHi: v3(), uStillLo: v3(), uStillHi: v3() });
    this.mReact = mk(S.REACT, { tMild: tx(), tStrong: tx(), tFull: tx(), uR: v4() });
    this.rU = { tColor: tx(), tHist: tx(), tReact: tx(), tVel: tx(), tOldVel: tx(), uIn: v4(), uOut: v4(), uJit: v4(), uT: v4(), uT2: v4(), uT3: v4(), uT4: v4() };
    this.mRes = [mk(S.RESOLVE, this.rU), mk(S.RESOLVE, this.rU, { UPSCALE: '' })];
    this.mSharp = mk(S.SHARPEN, { tSrc: tx(), uS: v4() });
    this.bU = { tVel: tx(), uMB: v4(), uMBSize: v4(), tColor: tx(), tNeigh: tx(), uTiles: v4() };
    this.mNeigh = mk(S.NEIGHMAX, { tTile: tx() });
    this.mBlur = q.blur ? mk(S.OBJBLUR, this.bU, { TAPS: q.blur }) : null;
    this.mTile = null;
    owners.set(this.r, this); current = this; install();
    hook({ name: 'strands', last: true, compile(p, m) { if (p.fragmentShader.includes('gl_FragColor.a = gfxMarkStrand')) strandKeys.add(keyOf(m)); } });
    TEMPORAL.on = true;
  }
  static off() { current = null; active = null; SHARED.gfxT.value.set(0, 0, 0, 1); SHARED.gfxF.value.set(0, 0, 0, 1); Object.assign(TEMPORAL, { on: false, frame: 0, age: 0, jitter: [0, 0], scale: 1, still: false, bias: 0 }); }

  target(w, h, o = {}) { return new THREE.WebGLRenderTarget(Math.max(1, w | 0), Math.max(1, h | 0), { type: THREE.HalfFloatType, depthBuffer: false, ...o }); }
  // w, h: internal size. W, H: size shown.
  setSize(w, h, W, H) {
    this.free(true);
    this.w = w; this.h = h; this.ratio = W / w; this.up = W !== w || H !== h;
    Object.assign(TEMPORAL, { width: w, height: h, scale: w / W });
    // history survives a change of internal size
    if (!this.hist || this.W !== W || this.H !== H) { this.free(); this.hist = [this.target(W, H), this.target(W, H)]; this.out = this.target(W, H); this.out2 = this.mBlur ? this.target(W, H) : null; this.valid = false; this.age = 0; }
    this.W = W; this.H = H;
    this.vel = [0, 1].map(() => this.target(w, h, { ...NEAR, depthBuffer: true }));
    this.fresh = true;
    if (this.mBlur) {
      const tile = Math.max(8, Math.min(32, Math.round((TUNE.blurMaxPx / 1080) * h * 0.5 / 2) * 2 + 4));
      this.tile = tile; this.tmax = this.target(Math.ceil(w / tile), Math.ceil(h / tile), NEAR); this.nmax = this.target(Math.ceil(w / tile), Math.ceil(h / tile), NEAR);
      if (!this.mTile || this.mTile.defines.TILE !== tile) { this.mTile?.dispose(); this.mTile = this.post.material(S.TILEMAX, this.bU, { defines: { TILE: tile } }); }
    }
  }
  free(innerOnly = false) {
    for (const t of [...(this.vel || []), this.mild, this.strong, this.react, this.tmax, this.nmax]) t?.dispose();
    this.vel = null; this.mild = this.strong = this.react = this.tmax = this.nmax = null;
    if (!innerOnly) { for (const t of [...(this.hist || []), this.out, this.out2]) t?.dispose(); this.hist = this.out = this.out2 = null; }
  }
  reset() { this.valid = false; this.age = 0; this.phase = 0; this.velocity.reset(); }
  cut() { this.cutNext = true; }
  clear() { this.cut(); this.velocity.clear(); this.flow = null; this.flowWas = null; }

  // Before the scene is drawn. Shifts the projection.
  begin(scene, cam, dt, src) {
    this.scene = scene; this.cam = cam; this.src = src; this.dt = dt;
    cam.updateMatrixWorld();
    this.proj.copy(cam.projectionMatrix); this.view.copy(cam.matrixWorldInverse); this.world.copy(cam.matrixWorld);
    this.vp.multiplyMatrices(this.proj, this.view);
    const live = this.still < 0;
    if (this.cutNext || (live && this.valid && jumped(this.oldWorld, this.world, this.oldProj.elements[5], this.proj.elements[5], dt))) this.reset();
    this.cutNext = false;
    if (!this.valid) { this.oldVP.copy(this.vp); this.oldProj.copy(this.proj); this.oldView.copy(this.view); }
    const phases = live ? phasesFor(this.ratio) : Math.max(16, phasesFor(this.ratio));
    jitter(this.phase, phases, this.jit);
    this.gotMild = this.gotStrong = this.strands = false;
    this.velocity.begin(this.valid && live);
    const bias = TUNE.taaLodBias - 0.7 * Math.log2(this.ratio);
    SHARED.gfxT.value.set(this.phase % 64, 1, bias, Math.pow(2, bias));
    SHARED.gfxF.value.set(this.age % 4096, this.jit[0], this.jit[1], 1 / this.ratio);
    Object.assign(TEMPORAL, { on: true, frame: this.age, age: this.age, phases, scale: 1 / this.ratio, still: !live, bias });
    TEMPORAL.jitter[0] = this.jit[0]; TEMPORAL.jitter[1] = this.jit[1];
    active = this;
    this.shift(cam);
  }
  shift(cam) {
    const e = cam.projectionMatrix.elements;
    // content moves by -jitter, so the sample at a pixel centre lies at +jitter
    e[8] += (2 * this.jit[0]) / this.w; e[9] += (2 * this.jit[1]) / this.h;
    cam.projectionMatrixInverse.copy(cam.projectionMatrix).invert();
  }
  restore(cam) { cam.projectionMatrix.copy(this.proj); cam.projectionMatrixInverse.copy(this.proj).invert(); }
  end(cam) { active = null; SHARED.gfxT.value.set(0, 0, 0, 1); SHARED.gfxF.value.set(0, 0, 0, 1); this.restore(cam); }

  // Keep the picture as it stood before effects were laid over it.
  grab(level) {
    const r = this.r;
    if (!this.react) {
      this.mild = this.target(this.w, this.h, NEAR); this.strong = this.target(this.w, this.h, NEAR);
      this.react = this.target(this.w, this.h, { format: THREE.RedFormat, type: THREE.UnsignedByteType });
      r.initRenderTarget(this.mild); r.initRenderTarget(this.strong);
    }
    const to = level > 1 ? this.strong : this.mild;
    const gl = r.getContext(), a = r.properties.get(this.src).__webglFramebuffer, b = r.properties.get(to).__webglFramebuffer;
    if (!a || !b) return;
    gl.bindFramebuffer(gl.READ_FRAMEBUFFER, a); gl.bindFramebuffer(gl.DRAW_FRAMEBUFFER, b);
    gl.blitFramebuffer(0, 0, this.w, this.h, 0, 0, this.w, this.h, gl.COLOR_BUFFER_BIT, gl.NEAREST);
    gl.bindFramebuffer(gl.FRAMEBUFFER, a);
    if (level > 1) this.gotStrong = true; else this.gotMild = true;
  }

  motionPass(cam, depth) {
    this.vi = 1 - this.vi;
    const U = this.mVel.uniforms, live = this.valid && this.still < 0;
    this.inv.copy(this.vp).invert();
    if (live) U.uReproj.value.multiplyMatrices(this.oldVP, this.inv); else U.uReproj.value.identity();
    U.tDepth.value = depth; U.uInvVP.value.copy(this.inv); U.uOldVP.value.copy(this.oldVP); U.uCam.value.set(cam.near, cam.far, 1, 0);
    // a world streaming past a still camera
    const F = this.flow; U.uFlow.value.w = 0; this.flowing = false;
    if (F && F.at) {
      const was = this.flowWas;
      if (live && was && was.of === F) {
        const dx = F.at[0] - was.at[0], dy = F.at[1] - was.at[1], dz = F.at[2] - was.at[2], d = Math.hypot(dx, dy, dz);
        if (d > 1e-5 && d < 20) {
          U.uFlow.value.set(dx, dy, dz, 1); this.flowing = true;
          const box = (b, lo, hi, none) => { if (b) { lo.set(b[0], b[1], b[2]); hi.set(b[3], b[4], b[5]); } else { lo.setScalar(-none); hi.setScalar(none); } };
          box(F.within, U.uFlowLo.value, U.uFlowHi.value, 1e6);
          if (F.still) box(F.still, U.uStillLo.value, U.uStillHi.value); else { U.uStillLo.value.setScalar(1); U.uStillHi.value.setScalar(0); }
        }
      }
      this.flowWas = { of: F, at: [F.at[0], F.at[1], F.at[2]] };
    } else this.flowWas = null;
    this.post.pass(this.mVel, this.vel[this.vi]);
    if (live) {
      this.shift(cam);
      try { this.velocity.render(cam, this.vel[this.vi], this.vp, this.oldVP, this.proj, this.oldProj, this.oldView, depth); } finally { this.restore(cam); }
    } else this.velocity.render(cam, this.vel[this.vi], this.vp, this.vp, this.proj, this.proj, this.view, depth);
  }

  // src: the lit scene at internal size. Returns the target holding the gathered picture.
  resolve(src, scene, depth, cam, exposure) {
    this.motionPass(cam, depth);
    const live = this.still < 0, react = live && this.valid && (this.gotMild || this.gotStrong);
    const K = Math.max(exposure * 1.5, 1e-3);
    if (react) {
      const U = this.mReact.uniforms, strong = this.gotStrong ? this.strong.texture : scene.texture;
      U.tStrong.value = strong; U.tMild.value = this.gotMild ? this.mild.texture : strong; U.tFull.value = scene.texture;
      U.uR.value.set(K, TUNE.taaReactive, TUNE.taaReactiveMild, 0.9);
      this.post.pass(this.mReact, this.react);
    }
    const U = this.rU, from = this.hist[this.i], to = this.hist[1 - this.i];
    U.tColor.value = src.texture; U.tHist.value = from.texture; U.tReact.value = react ? this.react.texture : null;
    U.tVel.value = this.vel[this.vi].texture; U.tOldVel.value = this.vel[this.fresh ? this.vi : 1 - this.vi].texture;
    U.uIn.value.set(this.w, this.h, 1 / this.w, 1 / this.h); U.uOut.value.set(this.W, this.H, 1 / this.W, 1 / this.H);
    U.uJit.value.set(this.jit[0], this.jit[1], K, this.valid ? 0 : 1);
    const more = this.up ? Math.min(2.5, this.ratio * this.ratio) : 1;
    U.uT.value.set(Math.min(40, TUNE.taaFrames * more), TUNE.taaFramesMoving * Math.sqrt(more), TUNE.taaClip, react ? 1 : 0);
    U.uT2.value.set(live ? 0 : 1, this.up ? Math.min(this.ratio, 1.8) : 1, 0.04, TUNE.taaClipMoving);
    // strands are remembered for a few frames after the last was drawn
    this.strandFor = this.strands ? 4 : Math.max(0, (this.strandFor || 0) - 1);
    U.uT3.value.set(TUNE.taaFastPx * Math.max(0.5, this.H / 1080), this.strandFor > 0 && TUNE.taaStrand > 0 ? 1 : 0, Math.min(48, TUNE.taaStrandFrames * more), TUNE.taaStrandFramesMoving * Math.sqrt(more));
    const px = Math.max(0.5, this.H / 1080);
    U.uT4.value.set(TUNE.taaStrandClip, TUNE.taaStrandSmooth, TUNE.taaStrandCalmPx[0] * px, TUNE.taaStrandCalmPx[1] * px);
    this.post.pass(this.mRes[this.up ? 1 : 0], to);
    TEMPORAL.age = this.age + 1;
    this.i = 1 - this.i; this.valid = true; this.fresh = false; this.age++; this.phase = (this.phase + 1) % 4096;
    this.moved = live && this.age > 1;
    this.oldVP.copy(this.vp); this.oldProj.copy(this.proj); this.oldView.copy(this.view); this.oldWorld.copy(this.world);
    if (!live) this.still++;
    return to;
  }

  // Sharpening and motion blur over the gathered picture.
  finish(src, exposure) {
    const K = Math.max(exposure * 1.5, 1e-3), U = this.mSharp.uniforms;
    const youth = this.still < 0 ? Math.max(0, 1 - (this.age - 1) / 3) : 0;
    U.tSrc.value = src.texture;
    U.uS.value.set(K, (TUNE.taaSharpen + (this.up ? TUNE.taaSharpenUp * Math.min(1, (this.ratio - 1) * 2) : 0)) * (1 - youth), youth, TUNE.taaStrandSharpen);
    this.post.pass(this.mSharp, this.out);
    const k = Math.max(0, Math.min(1, this.motion ?? 1));
    if (!this.mBlur || !this.moved || k <= 0.01 || !(this.dt > 0)) return this.out;
    // hold the exposure time steady whatever the frame rate
    const shutter = TUNE.blurShutter * k * Math.min(2, Math.max(0.35, 1 / 60 / this.dt));
    const half = Math.min((TUNE.blurMaxPx / 1080) * this.H * 0.5, (this.tile * this.H) / this.h);
    const B = this.bU;
    B.tVel.value = this.vel[this.vi].texture; B.uMB.value.set(shutter, half, TUNE.blurCamera, TUNE.blurMinPx); B.uMBSize.value.set(this.W, this.H, 1 / this.W, 1 / this.H);
    this.post.pass(this.mTile, this.tmax);
    this.mNeigh.uniforms.tTile.value = this.tmax.texture; this.post.pass(this.mNeigh, this.nmax);
    B.tColor.value = this.out.texture; B.tNeigh.value = this.nmax.texture; B.uTiles.value.set(this.w / this.tile, this.h / this.tile, (this.phase % 16) * 5.588, K);
    this.post.pass(this.mBlur, this.out2);
    return this.out2;
  }
}
