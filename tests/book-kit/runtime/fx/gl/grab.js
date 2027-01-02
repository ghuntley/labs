// Supplies scene depth and colour to fx shaders: from the host, from engine.impl.buffers(), or
// copied out of the framebuffer being drawn into.
import * as THREE from '../../three.gl.js';

export class Grab {
  constructor(fx, U) {
    this.fx = fx; this.U = U; this.renderer = fx.engine.renderer; this.cache = new Map(); this.vp = new THREE.Vector4();
    this.blank = new THREE.DataTexture(new Uint8Array([255, 255, 255, 255]), 1, 1); this.blank.needsUpdate = true;
    this.frame = 0; this.hasDepth = this.hasColor = false; this.ldr = false;
    U.uSceneDepth = { value: this.blank }; U.uSceneColor = { value: this.blank };
    U.uView = { value: new THREE.Vector4(1, 1, 0, 0) }; U.uDepth = { value: new THREE.Vector4(0.1, 1000, 0, 0) };
    this.canvas = this.renderer?.domElement;
    this.onLost = () => { this.cache.clear(); this.lost = true; this.off(); };
    this.onBack = () => { this.lost = false; };
    this.canvas?.addEventListener?.('webglcontextlost', this.onLost); this.canvas?.addEventListener?.('webglcontextrestored', this.onBack);
  }
  off() { const U = this.U; U.uSceneDepth.value = U.uSceneColor.value = this.blank; U.uDepth.value.z = U.uDepth.value.w = 0; this.hasDepth = this.hasColor = false; }

  grab(renderer, cam, wantColor) {
    const fx = this.fx, q = fx.q, U = this.U, main = fx.engine.camera;
    if (this.lost || (cam !== main && !fx.o.anyCamera)) { this.off(); return; }
    const target = renderer.getRenderTarget();
    renderer.getCurrentViewport(this.vp);
    const vx = Math.round(this.vp.x), vy = Math.round(this.vp.y), w = Math.round(this.vp.z), h = Math.round(this.vp.w);
    if (w < 4 || h < 4) { this.off(); return; }
    const host = fx.buffers || {};
    let ext = host.depth?.isTexture || host.color?.isTexture ? host : null;
    if (!ext && host.depth !== false) { try { ext = fx.engine.impl?.buffers?.() || null; } catch { ext = null; } }
    const wantDepth = host.depth !== false && (q.soft || !!host.depth);
    let depth = wantDepth && ext?.depth && ext.depth !== target?.depthTexture ? ext.depth : null;
    let color = wantColor && ext?.color && ext.color !== target?.texture ? ext.color : null;
    const caps = renderer.capabilities || {};
    const auto = host.depth !== false && host.auto !== false && !caps.logarithmicDepthBuffer;
    const key = this.frame + ':' + renderer.info.render.frame;
    if (auto && ((wantDepth && !depth) || (wantColor && !color))) {
      const e = this.entry(renderer, target, w, h, vx, vy);
      if (e) {
        const gl = renderer.getContext();
        if (wantDepth && !depth && e.depth) { if (e.dk !== key) { this.blit(renderer, gl, e, e.depth, gl.DEPTH_BUFFER_BIT); e.dk = key; } depth = e.depth.tex; }
        if (wantColor && !color && e.color) { if (e.ck !== key) { this.blit(renderer, gl, e, e.color, gl.COLOR_BUFFER_BIT); e.ck = key; } color = e.color.tex; }
      }
    }
    const src = depth && depth === ext?.depth ? ext : {};
    const mode = !depth ? 0 : src.linear ? 3 : cam.isOrthographicCamera ? 4 : (src.reversed ?? caps.reversedDepthBuffer) ? 2 : 1;
    U.uSceneDepth.value = depth || this.blank; U.uSceneColor.value = color || this.blank;
    U.uView.value.set(1 / w, 1 / h, vx, vy);
    U.uDepth.value.set(src.near ?? cam.near, src.far ?? cam.far, mode, color ? 1 : 0);
    this.hasDepth = !!depth; this.hasColor = !!color; this.ldr = !target;
  }

  entry(renderer, target, w, h, vx, vy) {
    const gl = renderer.getContext(); let src = null;
    if (target) {
      const p = renderer.properties.get(target);
      if (target.isWebGLCubeRenderTarget || Array.isArray(p.__webglFramebuffer)) return null;
      src = p.__webglMultisampledFramebuffer || p.__webglFramebuffer || gl.getParameter(gl.DRAW_FRAMEBUFFER_BINDING);
    }
    this.ids ||= new WeakMap(); let id = 0;
    if (src) { id = this.ids.get(src); if (!id) this.ids.set(src, id = (this.nid = (this.nid || 0) + 1)); }
    const key = `${id}|${w}x${h}+${vx}+${vy}`;
    let e = this.cache.get(key);
    if (e) { e.used = this.frame; return e; }
    if (this.cache.size >= 2) { const old = [...this.cache].sort((a, b) => a[1].used - b[1].used)[0]; this.free(old[0], old[1]); }
    e = { src, w, h, vx, vy, used: this.frame, color: null, depth: null }; this.cache.set(key, e);
    try { this.build(renderer, gl, e); } catch (err) { console.warn('fx: cannot copy scene buffers', err); }
    return e;
  }

  build(renderer, gl, e) {
    const st = renderer.state, prev = gl.getParameter(gl.READ_FRAMEBUFFER_BINDING);
    for (let i = 0; i < 16 && gl.getError() !== gl.NO_ERROR; i++);
    gl.bindFramebuffer(gl.READ_FRAMEBUFFER, e.src);
    const sc = gl.isEnabled(gl.SCISSOR_TEST); if (sc) gl.disable(gl.SCISSOR_TEST);
    const make = (fmt, att, filter, mask) => {
      const t = gl.createTexture(); st.bindTexture(gl.TEXTURE_2D, t); gl.texStorage2D(gl.TEXTURE_2D, 1, fmt, e.w, e.h);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, filter); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, filter);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
      st.unbindTexture();
      const fb = gl.createFramebuffer(); gl.bindFramebuffer(gl.DRAW_FRAMEBUFFER, fb); gl.framebufferTexture2D(gl.DRAW_FRAMEBUFFER, att, gl.TEXTURE_2D, t, 0);
      let ok = gl.checkFramebufferStatus(gl.DRAW_FRAMEBUFFER) === gl.FRAMEBUFFER_COMPLETE;
      if (ok) { gl.blitFramebuffer(e.vx, e.vy, e.vx + e.w, e.vy + e.h, 0, 0, e.w, e.h, mask, gl.NEAREST); ok = gl.getError() === gl.NO_ERROR; }
      gl.bindFramebuffer(gl.DRAW_FRAMEBUFFER, e.src);
      if (!ok) { gl.deleteFramebuffer(fb); gl.deleteTexture(t); return null; }
      const tex = new THREE.ExternalTexture(t); tex.image = { width: e.w, height: e.h }; return { t, fb, tex };
    };
    const D24 = [gl.DEPTH_COMPONENT24, gl.DEPTH_ATTACHMENT], D24S = [gl.DEPTH24_STENCIL8, gl.DEPTH_STENCIL_ATTACHMENT], D16 = [gl.DEPTH_COMPONENT16, gl.DEPTH_ATTACHMENT], D32 = [gl.DEPTH_COMPONENT32F, gl.DEPTH_ATTACHMENT], D32S = [gl.DEPTH32F_STENCIL8, gl.DEPTH_STENCIL_ATTACHMENT];
    let cf = [], df = [];
    if (!e.src) { const at = gl.getContextAttributes() || {}; cf = [at.alpha ? gl.RGBA8 : gl.RGB8, gl.RGBA8, gl.RGB8]; if (at.depth !== false) df = [D24S, D24, D16]; }
    else {
      const q = (a, k) => gl.getFramebufferAttachmentParameter(gl.READ_FRAMEBUFFER, a, k), C0 = gl.COLOR_ATTACHMENT0;
      if (q(C0, gl.FRAMEBUFFER_ATTACHMENT_OBJECT_TYPE) !== gl.NONE) {
        const ct = q(C0, gl.FRAMEBUFFER_ATTACHMENT_COMPONENT_TYPE), rb = q(C0, gl.FRAMEBUFFER_ATTACHMENT_RED_SIZE), ab = q(C0, gl.FRAMEBUFFER_ATTACHMENT_ALPHA_SIZE);
        if (ct === gl.FLOAT) cf = rb === 11 ? [gl.R11F_G11F_B10F, gl.RGBA16F] : rb === 32 ? [gl.RGBA32F, gl.RGBA16F] : [gl.RGBA16F, gl.R11F_G11F_B10F];
        else if (q(C0, gl.FRAMEBUFFER_ATTACHMENT_COLOR_ENCODING) === gl.SRGB) cf = [gl.SRGB8_ALPHA8];
        else cf = rb === 10 ? [gl.RGB10_A2, gl.RGBA8] : [ab ? gl.RGBA8 : gl.RGB8, gl.RGBA8];
      }
      if (q(gl.DEPTH_ATTACHMENT, gl.FRAMEBUFFER_ATTACHMENT_OBJECT_TYPE) !== gl.NONE) {
        const fl = q(gl.DEPTH_ATTACHMENT, gl.FRAMEBUFFER_ATTACHMENT_COMPONENT_TYPE) === gl.FLOAT, sb = q(gl.STENCIL_ATTACHMENT, gl.FRAMEBUFFER_ATTACHMENT_OBJECT_TYPE) !== gl.NONE;
        df = sb ? [fl ? D32S : D24S] : fl ? [D32] : q(gl.DEPTH_ATTACHMENT, gl.FRAMEBUFFER_ATTACHMENT_DEPTH_SIZE) === 16 ? [D16] : [D24];
      }
    }
    if (this.fx.q.distort) for (const f of new Set(cf)) if ((e.color = make(f, gl.COLOR_ATTACHMENT0, gl.LINEAR, gl.COLOR_BUFFER_BIT))) break;
    for (const [f, a] of df) if ((e.depth = make(f, a, gl.NEAREST, gl.DEPTH_BUFFER_BIT))) break;
    if (sc) gl.enable(gl.SCISSOR_TEST);
    gl.bindFramebuffer(gl.READ_FRAMEBUFFER, prev); gl.bindFramebuffer(gl.DRAW_FRAMEBUFFER, e.src);
  }
  blit(renderer, gl, e, dst, mask) {
    const t = renderer.getRenderTarget(), sc = t ? t.scissorTest : renderer.getScissorTest();
    if (sc) gl.disable(gl.SCISSOR_TEST);
    gl.bindFramebuffer(gl.READ_FRAMEBUFFER, e.src); gl.bindFramebuffer(gl.DRAW_FRAMEBUFFER, dst.fb);
    gl.blitFramebuffer(e.vx, e.vy, e.vx + e.w, e.vy + e.h, 0, 0, e.w, e.h, mask, gl.NEAREST);
    gl.bindFramebuffer(gl.FRAMEBUFFER, e.src); renderer.state.bindFramebuffer(gl.READ_FRAMEBUFFER, e.src);
    if (sc) gl.enable(gl.SCISSOR_TEST);
  }
  free(k, e) { const gl = this.renderer.getContext(); for (const d of [e.color, e.depth]) if (d) { gl.deleteFramebuffer(d.fb); gl.deleteTexture(d.t); } this.cache.delete(k); this.off(); }
  release() { for (const [k, e] of [...this.cache]) this.free(k, e); }
  dispose() { this.release(); this.blank.dispose(); this.canvas?.removeEventListener?.('webglcontextlost', this.onLost); this.canvas?.removeEventListener?.('webglcontextrestored', this.onBack); }
}
