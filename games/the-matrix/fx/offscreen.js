// Offscreen passes run from inside the main render: full-screen quads into 2D and 3D targets,
// with the renderer's state put back afterwards.
import * as THREE from '../vendor/three.module.min.js';

export const FS_VS = 'varying vec2 vUv; void main() { vUv = position.xy * 0.5 + 0.5; gl_Position = vec4(position.xy, 0.0, 1.0); }';

export const passMat = (fs, uniforms, o = {}) => {
  const m = new THREE.ShaderMaterial({ vertexShader: FS_VS, fragmentShader: 'varying vec2 vUv;\n' + fs, uniforms, depthTest: false, depthWrite: false, blending: THREE.NoBlending, toneMapped: false, ...o });
  m.userData.noMx = true; return m;
};
export const target2d = (w, h, o = {}) => new THREE.WebGLRenderTarget(Math.max(1, Math.round(w)), Math.max(1, Math.round(h)), { type: THREE.HalfFloatType, depthBuffer: false, minFilter: THREE.LinearFilter, magFilter: THREE.LinearFilter, generateMipmaps: false, ...o });
export const target3d = (x, y, z, o = {}) => {
  const t = new THREE.WebGL3DRenderTarget(x, y, z, { type: THREE.UnsignedByteType, format: THREE.RGBAFormat, depthBuffer: false, minFilter: THREE.LinearFilter, magFilter: THREE.LinearFilter, generateMipmaps: false, ...o });
  t.texture.wrapS = t.texture.wrapT = t.texture.wrapR = o.wrap || THREE.ClampToEdgeWrapping;
  return t;
};

export class Passes {
  constructor(r) {
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute([-1, -1, 0, 3, -1, 0, -1, 3, 0], 3));
    this.r = r; this.quad = new THREE.Mesh(g); this.quad.frustumCulled = false; this.cam = new THREE.Camera();
    this.cc = new THREE.Color(); this.vp = new THREE.Vector4(); this.sc = new THREE.Vector4();
  }
  begin() {
    const r = this.r, info = r.info.render;
    this.s = { t: r.getRenderTarget(), face: r.getActiveCubeFace?.() || 0, mip: r.getActiveMipmapLevel?.() || 0, ac: r.autoClear, sm: r.shadowMap.autoUpdate, calls: info.calls, tris: info.triangles, a: r.getClearAlpha(), xr: r.xr?.enabled };
    r.getClearColor(this.cc);
    r.autoClear = false; r.shadowMap.autoUpdate = false; if (r.xr) r.xr.enabled = false;
  }
  end() {
    const r = this.r, s = this.s, info = r.info.render;
    r.setRenderTarget(s.t, s.face, s.mip); r.autoClear = s.ac; r.shadowMap.autoUpdate = s.sm; r.setClearColor(this.cc, s.a); if (r.xr) r.xr.enabled = s.xr;
    info.calls = s.calls; info.triangles = s.tris;
  }
  draw(m, t, layer = 0) { this.quad.material = m; m.uniformsNeedUpdate = true; this.r.setRenderTarget(t, layer); this.r.render(this.quad, this.cam); }
  // Fills every slice of a 3D target; `uZ` receives the slice centre in 0..1.
  slices(m, t) { const n = t.depth; for (let i = 0; i < n; i++) { m.uniforms.uZ.value = (i + 0.5) / n; this.draw(m, t, i); } }
  clear(t) { this.r.setRenderTarget(t); this.r.setClearColor(0x000000, 0); this.r.clear(true, false, false); }
  dispose() { this.quad.geometry.dispose(); }
}

// Whether this draw belongs to the main view, where offscreen work makes sense.
export function mainPass(ctx, r, scene, cam) {
  if (scene?.overrideMaterial || !r?.getRenderTarget) return false;
  if (cam !== ctx.R.camera && !ctx.grab.isMain(cam)) return false;
  const t = r.getRenderTarget();
  return !!t && !(t.scissorTest && t.scissor.z < 2);
}

// Keeps lazy loads visible to capture, which waits for them before taking a still.
export function pending(ctx, p) {
  const V = ctx.view?.(); const set = (ctx.loads ||= new Set());
  const q = Promise.resolve(p).catch(() => {}).finally(() => { set.delete(q); V?.pending?.delete(q); });
  set.add(q); V?.pending?.add(q); return p;
}

// Frame-varying offset for jitter when the renderer accumulates over frames; fixed otherwise.
export function jitterPhase(ctx) { const f = ctx.R.taa?.frame; return Number.isFinite(f) ? (f % 64) * 5.588238 : 0; }

export const IGN_GLSL = 'float fxIgn(vec2 p) { return fract(52.9829189 * fract(dot(p, vec2(0.06711056, 0.00583715)))); }';
