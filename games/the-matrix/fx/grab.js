// Copies scene colour and depth out of whatever framebuffer the renderer is drawing into,
// so refraction and soft particles work with any three.js pipeline.
import * as THREE from '../vendor/three.module.min.js';
import { gpuCaps } from './compat.js';

export class SceneGrab {
  constructor(R) {
    this.R = R; this.renderer = R.renderer || null;
    this.color = null; this.depth = null;
    this.colorOk = false; this.depthOk = false;
    this.ldr = true;           // grabbed colour is already tone mapped and sRGB encoded
    this.w = 0; this.h = 0; this.vx = 0; this.vy = 0;
    this.frame = 0; this.colorFrame = -1; this.depthFrame = -1;
    this.cache = new Map(); this.enabled = true; this.allowColor = true; this.allowDepth = true;
    this.blank = new THREE.DataTexture(new Uint8Array([0, 0, 0, 255]), 1, 1); this.blank.needsUpdate = true;
    this.blankDepth = new THREE.DataTexture(new Uint8Array([255, 255, 255, 255]), 1, 1); this.blankDepth.needsUpdate = true;
    this.uniforms = {
      uSceneColor: { value: this.blank }, uSceneDepth: { value: this.blankDepth },
      uGrab: { value: new THREE.Vector4(1, 1, 0, 0) },      // 1/w, 1/h, hasColor, hasDepth
      uGrabOff: { value: new THREE.Vector4(0, 0, 0, 0) },   // viewport x, y, ldr, reversed depth
      uClip: { value: new THREE.Vector4(0.05, 2000, 0, 0) }, // near, far, ortho, log depth
    };
    // Phones drop the WebGL context when backgrounded. Raw handles do not survive that.
    this.canvas = this.renderer?.domElement;
    this.onLost = () => { this.lost = true; this.forget(); };
    this.onBack = () => { this.lost = false; this.forget(); this.caps = null; };
    this.canvas?.addEventListener?.('webglcontextlost', this.onLost, false); this.canvas?.addEventListener?.('webglcontextrestored', this.onBack, false);
  }

  isMain(cam) {
    const m = this.R.camera; if (!m || cam === m) return true;
    if (this.R.fxCamera && cam === this.R.fxCamera) return true;
    // Some pipelines render through a clone of the main camera.
    if (!cam.isPerspectiveCamera || cam.userData?.fxSkip) return false;
    const a = cam.matrixWorld.elements, b = m.matrixWorld.elements;
    return Math.abs(a[12] - b[12]) + Math.abs(a[13] - b[13]) + Math.abs(a[14] - b[14]) < 0.05 && a[8] * b[8] + a[9] * b[9] + a[10] * b[10] > 0.99;
  }

  beginFrame() {
    this.frame++;
    // Dynamic resolution leaves copies of old sizes behind.
    if (this.cache.size > 1 && this.frame % 60 === 0) for (const [k, e] of this.cache) if (e !== this.cur && this.frame - e.used > 120) this.free(k, e);
  }
  free(k, e) {
    const gl = this.renderer?.getContext?.();
    for (const d of [e.color, e.depth]) if (d && gl) { gl.deleteFramebuffer(d.fb); gl.deleteTexture(d.t); }
    this.cache.delete(k); if (this.cur === e) this.cur = null;
    this.uniforms.uSceneColor.value = this.blank; this.uniforms.uSceneDepth.value = this.blankDepth;
  }
  forget() { this.cache.clear(); this.cur = null; this.extKey = this.ownKey = null; this.uniforms.uSceneColor.value = this.blank; this.uniforms.uSceneDepth.value = this.blankDepth; }

  // Called from onBeforeRender of the first effect that needs the buffers.
  grab(renderer, cam, wantColor, wantDepth, fresh) {
    const U = this.uniforms;
    if (!this.enabled || this.lost || !renderer?.getContext || !this.isMain(cam)) { U.uGrab.value.z = U.uGrab.value.w = 0; return; }
    const hook = typeof this.R.fxScene === 'function' ? this.R.fxScene : this.R.getSceneBuffers;
    const caps = renderer.capabilities || {};
    U.uClip.value.set(cam.near, cam.far, cam.isOrthographicCamera ? 1 : 0, caps.logarithmicDepthBuffer ? 1 : 0);
    const target = renderer.getRenderTarget();
    // Shadow-priming passes draw through the main camera into a single pixel.
    if (target?.scissorTest && target.scissor.z < 2) { U.uGrab.value.z = U.uGrab.value.w = 0; return; }
    let ext = null;
    if (hook) { if ((wantColor && this.allowColor) || (wantDepth && this.allowDepth)) { ext = hook.call(this.R); if (ext && ext.valid === false) ext = null; } }
    else ext = this.R.fxScene;
    const gl = renderer.getContext();
    const vp = renderer.getCurrentViewport ? renderer.getCurrentViewport(this._vp ||= new THREE.Vector4()) : null;
    let vx, vy, w, h;
    if (vp) { vx = Math.round(vp.x); vy = Math.round(vp.y); w = Math.round(vp.z); h = Math.round(vp.w); }
    else { const v = gl.getParameter(gl.VIEWPORT); [vx, vy, w, h] = v; }
    if (w < 2 || h < 2) { U.uGrab.value.z = U.uGrab.value.w = 0; return; }
    const ldr = !target || (target.texture.type === THREE.UnsignedByteType && renderer.toneMapping !== THREE.NoToneMapping && target.isXRRenderTarget);
    this.ldr = !!ldr; this.w = w; this.h = h;

    let hasC = false, hasD = false;
    if (ext?.depth && ext.depth !== target?.depthTexture && this.allowDepth) { U.uSceneDepth.value = ext.depth; hasD = true; }
    if (ext?.color && ext.color !== target?.texture && this.allowColor) { U.uSceneColor.value = ext.color; hasC = true; }
    if (ext?.near) U.uClip.value.set(ext.near, ext.far, U.uClip.value.z, U.uClip.value.w);

    const key = this.pass ? this.pass : this.frame + ':' + renderer.info.render.frame, calls = renderer.info.render.calls;
    // Supplied buffers are copied once per frame. If smoke or anything else was drawn since, refraction
    // needs a newer copy or it would paint over those effects.
    let stale = false;
    if (hook && ext) {
      if (this.extKey !== key) { this.extKey = key; this.extCalls = calls; this.ownKey = null; }
      else if (wantColor && calls > this.extCalls) stale = true;
    }
    const renew = fresh || stale;
    const needC = wantColor && this.allowColor && (!hasC || renew), needD = wantDepth && this.allowDepth && !hasD && !caps.logarithmicDepthBuffer;
    if (needC || needD || (this.cur && !hook)) {
      const e = this.entry(renderer, gl, target, w, h, vx, vy);
      if (e) {
        if (needD && e.depth && e.depthKey !== key) { this.blit(renderer, gl, e, e.depth, gl.DEPTH_BUFFER_BIT); e.depthKey = key; }
        // Back-to-back refractive batches share one copy.
        const again = fresh || (stale && !(this.ownKey === key && calls - this.ownCalls <= 1));
        if (needC && e.color && (again || e.colorKey !== key)) { this.blit(renderer, gl, e, e.color, gl.COLOR_BUFFER_BIT); e.colorKey = key; this.ownKey = key; this.ownCalls = calls; }
        if (!hasD && e.depth && e.depthKey === key) { U.uSceneDepth.value = e.depth.tex; hasD = true; }
        if ((!hasC || renew) && e.color && e.colorKey === key) { U.uSceneColor.value = e.color.tex; hasC = true; }
      }
    }
    if (!hasC) U.uSceneColor.value = this.blank;
    if (!hasD) U.uSceneDepth.value = this.blankDepth;
    U.uGrab.value.set(1 / w, 1 / h, hasC ? 1 : 0, hasD ? 1 : 0);
    U.uGrabOff.value.set(vx, vy, this.ldr ? 1 : 0, caps.reversedDepthBuffer ? 1 : 0);
    this.colorOk = hasC; this.depthOk = hasD;
    if (wantColor && this.allowColor) { this.misses = hasC ? 0 : (this.misses || 0) + 1; this.failed = this.misses > 30; }
  }

  entry(renderer, gl, target, w, h, vx, vy) {
    let src;
    if (!target) src = null;
    else {
      const p = renderer.properties.get(target);
      if (p.__useDefaultFramebuffer !== undefined) src = null;
      else if (target.isWebGLCubeRenderTarget || Array.isArray(p.__webglFramebuffer)) return null;
      else src = p.__webglMultisampledFramebuffer || p.__webglFramebuffer;
      if (src === undefined) src = gl.getParameter(gl.DRAW_FRAMEBUFFER_BINDING);
    }
    let id = 0; if (src) { this.ids ||= new WeakMap(); id = this.ids.get(src); if (!id) this.ids.set(src, id = (this.nid = (this.nid || 0) + 1)); }
    const key = `${id}|${w}x${h}+${vx}+${vy}`;
    let e = this.cache.get(key);
    if (e) { this.cur = e; e.used = this.frame; return e; }
    while (this.cache.size >= 2) { let old = null; for (const c of this.cache) if (!old || c[1].used < old[1].used) old = c; this.free(old[0], old[1]); }
    e = { src, w, h, vx, vy, color: null, depth: null, used: this.frame };
    this.cache.set(key, e); this.cur = e;
    try { this.build(renderer, gl, target, e); } catch (err) { console.warn('fx: scene grab unavailable', err); }
    return e;
  }

  build(renderer, gl, target, e) {
    const st = renderer.state, prevRead = gl.getParameter(gl.READ_FRAMEBUFFER_BINDING);
    for (let i = 0; i < 16 && gl.getError() !== gl.NO_ERROR; i++);
    gl.bindFramebuffer(gl.READ_FRAMEBUFFER, e.src);
    const samples = gl.getParameter(gl.SAMPLES);
    const scissor = gl.isEnabled(gl.SCISSOR_TEST); if (scissor) gl.disable(gl.SCISSOR_TEST);
    const make = (ifmt, attach, filter, mask) => {
      const t = gl.createTexture(); st.bindTexture(gl.TEXTURE_2D, t);
      gl.texStorage2D(gl.TEXTURE_2D, 1, ifmt, e.w, e.h);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, filter); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, filter);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
      st.unbindTexture();
      const fb = gl.createFramebuffer(); gl.bindFramebuffer(gl.DRAW_FRAMEBUFFER, fb);
      gl.framebufferTexture2D(gl.DRAW_FRAMEBUFFER, attach, gl.TEXTURE_2D, t, 0);
      let ok = gl.checkFramebufferStatus(gl.DRAW_FRAMEBUFFER) === gl.FRAMEBUFFER_COMPLETE;
      if (ok) { gl.blitFramebuffer(e.vx, e.vy, e.vx + e.w, e.vy + e.h, 0, 0, e.w, e.h, mask, gl.NEAREST); ok = gl.getError() === gl.NO_ERROR; }
      else gl.getError();
      gl.bindFramebuffer(gl.DRAW_FRAMEBUFFER, e.src);
      if (!ok) { gl.deleteFramebuffer(fb); gl.deleteTexture(t); return null; }
      const tex = new THREE.ExternalTexture(t); tex.image = { width: e.w, height: e.h };
      return { t, fb, tex };
    };
    // colour
    const cands = [];
    if (!e.src) {
      const attrs = gl.getContextAttributes();
      cands.push(attrs?.alpha ? gl.RGBA8 : gl.RGB8, gl.RGBA8, gl.RGB8);
    } else {
      const type = gl.getFramebufferAttachmentParameter(gl.READ_FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.FRAMEBUFFER_ATTACHMENT_OBJECT_TYPE);
      if (type !== gl.NONE) {
        const ct = gl.getFramebufferAttachmentParameter(gl.READ_FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.FRAMEBUFFER_ATTACHMENT_COMPONENT_TYPE);
        const rb = gl.getFramebufferAttachmentParameter(gl.READ_FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.FRAMEBUFFER_ATTACHMENT_RED_SIZE);
        const bb = gl.getFramebufferAttachmentParameter(gl.READ_FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.FRAMEBUFFER_ATTACHMENT_BLUE_SIZE);
        const ab = gl.getFramebufferAttachmentParameter(gl.READ_FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.FRAMEBUFFER_ATTACHMENT_ALPHA_SIZE);
        const enc = gl.getFramebufferAttachmentParameter(gl.READ_FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.FRAMEBUFFER_ATTACHMENT_COLOR_ENCODING);
        const caps = this.caps ||= gpuCaps(this.R);
        if (ct === gl.FLOAT) {
          if ((rb === 11 || (rb === 10 && bb === 10)) && caps.float32) cands.push(gl.R11F_G11F_B10F);
          if (rb === 32 && caps.float32 && caps.floatLinear) cands.push(gl.RGBA32F);
          cands.push(gl.RGBA16F); if (caps.float32) cands.push(gl.R11F_G11F_B10F);
        }
        else if (enc === gl.SRGB) cands.push(gl.SRGB8_ALPHA8);
        else if (rb === 10) cands.push(gl.RGB10_A2, gl.RGBA8);
        else cands.push(ab ? gl.RGBA8 : gl.RGB8, gl.RGBA8);
      }
    }
    for (const f of new Set(cands)) { e.color = make(f, gl.COLOR_ATTACHMENT0, gl.LINEAR, gl.COLOR_BUFFER_BIT); if (e.color) break; }
    // depth: blits need identical formats, so work out the source format before trying
    const D24 = [gl.DEPTH_COMPONENT24, gl.DEPTH_ATTACHMENT], D24S = [gl.DEPTH24_STENCIL8, gl.DEPTH_STENCIL_ATTACHMENT], D16 = [gl.DEPTH_COMPONENT16, gl.DEPTH_ATTACHMENT],
      D32 = [gl.DEPTH_COMPONENT32F, gl.DEPTH_ATTACHMENT], D32S = [gl.DEPTH32F_STENCIL8, gl.DEPTH_STENCIL_ATTACHMENT];
    let order = [];
    if (!e.src) {
      const at = gl.getContextAttributes() || {};
      // Browsers usually back a stencil-less canvas with a packed depth-stencil buffer anyway.
      if (at.depth !== false) order = [D24S, D24, D16];
    } else {
      const q = (att, k) => gl.getFramebufferAttachmentParameter(gl.READ_FRAMEBUFFER, att, k);
      const type = q(gl.DEPTH_ATTACHMENT, gl.FRAMEBUFFER_ATTACHMENT_OBJECT_TYPE);
      if (type && type !== gl.NONE) {
        const db = q(gl.DEPTH_ATTACHMENT, gl.FRAMEBUFFER_ATTACHMENT_DEPTH_SIZE), fl = q(gl.DEPTH_ATTACHMENT, gl.FRAMEBUFFER_ATTACHMENT_COMPONENT_TYPE) === gl.FLOAT;
        const sb = q(gl.STENCIL_ATTACHMENT, gl.FRAMEBUFFER_ATTACHMENT_OBJECT_TYPE) !== gl.NONE;
        order = sb ? [fl ? D32S : D24S] : fl ? [D32] : db === 16 ? [D16] : [D24];
      }
    }
    for (const [f, a] of order) { e.depth = make(f, a, gl.NEAREST, gl.DEPTH_BUFFER_BIT); if (e.depth) break; }
    e.samples = samples;
    if (scissor) gl.enable(gl.SCISSOR_TEST);
    gl.bindFramebuffer(gl.READ_FRAMEBUFFER, prevRead);
    gl.bindFramebuffer(gl.DRAW_FRAMEBUFFER, e.src);
  }

  blit(renderer, gl, e, dst, mask) {
    const t = renderer.getRenderTarget(), sc = t ? t.scissorTest : renderer.getScissorTest();
    if (sc) gl.disable(gl.SCISSOR_TEST);
    // Raw binds leave three's cache untouched; both bindings end where three left them.
    gl.bindFramebuffer(gl.READ_FRAMEBUFFER, e.src); gl.bindFramebuffer(gl.DRAW_FRAMEBUFFER, dst.fb);
    gl.blitFramebuffer(e.vx, e.vy, e.vx + e.w, e.vy + e.h, 0, 0, e.w, e.h, mask, gl.NEAREST);
    gl.bindFramebuffer(gl.FRAMEBUFFER, e.src);
    renderer.state.bindFramebuffer(gl.READ_FRAMEBUFFER, e.src);
    if (sc) gl.enable(gl.SCISSOR_TEST);
  }

  release() {
    for (const [k, e] of [...this.cache]) this.free(k, e);
    this.forget(); this.colorOk = this.depthOk = false;
  }
  dispose() {
    this.release(); this.blank.dispose(); this.blankDepth.dispose();
    this.canvas?.removeEventListener?.('webglcontextlost', this.onLost, false); this.canvas?.removeEventListener?.('webglcontextrestored', this.onBack, false);
  }
}

// GLSL shared by every shader that reads the grabbed buffers.
export const GRAB_GLSL = /* glsl */`
uniform highp sampler2D uSceneColor; uniform highp sampler2D uSceneDepth;
uniform vec4 uGrab; uniform vec4 uGrabOff; uniform vec4 uClip;
vec2 fxScreenUv() { return (gl_FragCoord.xy - uGrabOff.xy) * uGrab.xy; }
float fxLinearDepth(float d) {
  if (uGrabOff.w > 0.5) d = 1.0 - d;
  float n = uClip.x, f = uClip.y;
  if (uClip.z > 0.5) return n + d * (f - n);
  return n * f / max(f - d * (f - n), 1e-6);
}
float fxSceneDepth(vec2 uv) { return fxLinearDepth(textureLod(uSceneDepth, uv, 0.0).r); }
// 0 where the fragment meets geometry, 1 when it is 'soft' metres in front of it.
float fxSoft(float viewZ, float soft) {
  if (uGrab.w < 0.5) return 1.0;
  return clamp((fxSceneDepth(fxScreenUv()) - viewZ) / max(soft, 1e-3), 0.0, 1.0);
}
`;

// Output helpers. `fxOut` tone maps and encodes a straight colour for the current target.
export const OUT_GLSL = /* glsl */`
vec3 fxOut(vec3 c) {
  c = max(c, vec3(0.0));
  #if defined( TONE_MAPPING )
  c = toneMapping(c);
  #endif
  return linearToOutputTexel(vec4(c, 1.0)).rgb;
}
// For light added on top of the frame. In an 8-bit target the blend happens in gamma space,
// where small encoded values read far too bright, so compress them.
vec3 fxAdd(vec3 c) {
  c = max(c, vec3(0.0));
  #if defined( TONE_MAPPING )
  // Encoded increment this light would add over a mid-dark background.
  vec3 b = vec3(0.06), e0 = linearToOutputTexel(vec4(toneMapping(b), 1.0)).rgb;
  vec3 e1 = linearToOutputTexel(vec4(toneMapping(b + c), 1.0)).rgb;
  return (e1 - e0) * 1.1;
  #else
  return linearToOutputTexel(vec4(c, 1.0)).rgb;
  #endif
}
`;

// Combining grabbed (already encoded) colour with linear light.
export const COMBINE_GLSL = /* glsl */`
vec3 fxDec(vec3 c) { return uGrabOff.z > 0.5 ? pow(max(c, 0.0), vec3(2.2)) : c; }
vec3 fxEnc(vec3 c) { return uGrabOff.z > 0.5 ? pow(max(c, 0.0), vec3(1.0 / 2.2)) : c; }
// background (target space) plus linear glow, returned in target space
vec3 fxAddOver(vec3 bg, vec3 glow) {
  if (uGrabOff.z < 0.5) return bg + glow;
  vec3 l = fxDec(bg), room = max(1.0 - l, vec3(0.0));
  return fxEnc(l + room * (1.0 - exp(-max(glow, 0.0) / max(room, vec3(0.05)) * 0.8)));
}
`;

// Shading for refractive air that must read on any background. Works on display-referred light
// (scene light times exposure) through a reversible perceptual curve.
export const AIR_GLSL = /* glsl */`
vec3 airIn(vec3 c) { c = max(c, vec3(0.0)); return sqrt(c / (1.0 + c)); }
vec3 airOut(vec3 p) { p = clamp(p, 0.0, 0.995); p *= p; return p / (1.0 - p); }
// shade > 0 lifts, shade < 0 sinks. body pushes away from the background: down on bright
// backgrounds and up on dark ones, so a ripple keeps its contrast wherever it is drawn.
vec3 airShade(vec3 c, float shade, float body, vec3 tint, float amt) {
  vec3 p = airIn(c); float l = dot(p, vec3(0.3, 0.6, 0.1));
  float bright = smoothstep(0.2, 0.7, l);
  float up = max(shade, 0.0) * mix(1.0, 0.4, bright) + body * (1.0 - bright) * 0.75;
  float dn = max(-shade, 0.0) * mix(0.6, 1.1, bright) + body * bright;
  vec3 o = p * (1.0 - clamp(dn, 0.0, 0.8) * (1.3 - tint * 0.6));
  o += (1.0 - o) * clamp(up, 0.0, 1.0) * tint;
  return airOut(mix(p, o, clamp(amt, 0.0, 1.0)));
}
`;
