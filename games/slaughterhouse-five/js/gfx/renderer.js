import { THREE, loading } from './assets.js';
import { G, setTier, initShared, pendingTex } from './materials.js';
import { loadLibrary } from './props.js';
import { loadClips } from './actors.js';
import { Post } from './post.js';
import { Sky } from './sky.js';
import { loadFx, FXU } from './fx.js';
import { QUALITY, pixelSize } from '../../core/quality.js';

export function gpuName() {
  try {
    const c = document.createElement('canvas'), gl = c.getContext('webgl2'); if (!gl) return null;
    const e = gl.getExtension('WEBGL_debug_renderer_info'); const n = e ? gl.getParameter(e.UNMASKED_RENDERER_WEBGL) : gl.getParameter(gl.RENDERER);
    gl.getExtension('WEBGL_lose_context')?.loseContext(); return String(n);
  } catch { return null; }
}

export class Renderer {
  constructor(canvas, tier) {
    this.canvas = canvas;
    this.r = new THREE.WebGLRenderer({ canvas, antialias: false, powerPreference: 'high-performance', stencil: false, preserveDrawingBuffer: !!Renderer.preserve });
    this.r.outputColorSpace = THREE.SRGBColorSpace;
    this.r.debug.onShaderError = (gl, prog, vs, fs) => {
      if (gl.isContextLost()) return;
      console.error('Shader error', gl.getProgramInfoLog(prog), gl.getShaderInfoLog(vs), gl.getShaderInfoLog(fs)); this.broken = true;
    };
    this.scene = new THREE.Scene();
    this.cam = new THREE.PerspectiveCamera(55, 1, 0.1, 3000);
    this.scene.fog = new THREE.FogExp2(0x000000, 0.01);
    this.sun = new THREE.DirectionalLight(0xffffff, 1); this.scene.add(this.sun, this.sun.target);
    this.hemi = new THREE.HemisphereLight(0xffffff, 0x000000, 0); this.scene.add(this.hemi);
    this.sunDir = new THREE.Vector3(0, 1, 0); this.sunCol = new THREE.Color();
    this.sky = new Sky(this.r); this.scene.add(this.sky.mesh);
    this.pool = []; this.dyn = 1; this.time = 0; this.shadowR = 20;
    this.fx = { warp: 0, sight: 0, fade: 0, flash: 0, dof: 0, farDof: 0, focus: 5, blur: 0, tears: 0, mono: 0 }; this.lamps = [];
    this.look = {};
    this.setTier(tier);
  }
  setTier(tier) {
    this.tier = tier; const q = this.q = QUALITY[tier];
    setTier(q); loading.aniso = Math.min(q.aniso, this.r.capabilities.getMaxAnisotropy()); loading.texScale = q.tex;
    this.post?.dispose(); this.post = q.post ? new Post(this.r, q) : null;
    this.r.toneMapping = q.post ? THREE.NoToneMapping : THREE.ACESFilmicToneMapping;
    this.r.shadowMap.enabled = q.shadow > 0; this.r.shadowMap.type = THREE.PCFSoftShadowMap;
    this.sun.castShadow = q.shadow > 0;
    if (q.shadow) { this.sun.shadow.mapSize.set(q.shadow, q.shadow); this.sun.shadow.map?.dispose(); this.sun.shadow.map = null; this.sun.shadow.bias = -0.0004; this.sun.shadow.normalBias = 0.03; }
    for (const l of this.pool) this.scene.remove(l);
    this.pool = Array.from({ length: q.lights }, () => { const l = new THREE.PointLight(0xffffff, 0, 10, 2); this.scene.add(l); return l; });
    // one shadowed lamp indoors
    if (this.spot) { this.scene.remove(this.spot, this.spot.target); this.spot.shadow.map?.dispose(); this.spot = null; }
    if (q.spot) {
      const s = this.spot = new THREE.SpotLight(0xffffff, 0, 12, 1.25, 0.8, 2); s.castShadow = true; s.shadow.mapSize.set(q.spot, q.spot);
      s.shadow.bias = -0.0006; s.shadow.normalBias = 0.03; s.shadow.camera.near = 0.25; s.shadow.camera.far = 20; s.visible = false; this.scene.add(s, s.target);
    }
    this.anchor = null; this.vol = null; this.ssr = 0; this.lamps = [];
    this.w = 0;
  }
  async init() { await Promise.all([initShared(), loadLibrary(), loadClips(), loadFx()]); }
  async settle() { while (pendingTex.length) await Promise.all(pendingTex.splice(0)); }
  resize(w, h, force) {
    const [pw, ph] = pixelSize(this.tier, w, h, window.devicePixelRatio || 1, this.dyn);
    this.cw = w; this.ch = h;
    if (!force && pw === this.w && ph === this.h) return;
    this.w = pw; this.h = ph; this.r.setSize(pw, ph, false); this.post?.size(pw, ph);
    this.cam.aspect = w / h; this.cam.updateProjectionMatrix();
  }
  setShadow(R) {
    this.shadowR = R; const c = this.sun.shadow.camera; c.left = c.bottom = -R; c.right = c.top = R; c.near = 1; c.far = R * 6 + 60; c.updateProjectionMatrix();
  }
  follow(p) {
    if (this.anchor) p = this.anchor;
    const R = this.shadowR, texel = (2 * R) / (this.q.shadow || 1024);
    // snap in light space to stop shimmering
    const m = this._m || (this._m = new THREE.Matrix4()), inv = this._i || (this._i = new THREE.Matrix4()), v = this._v || (this._v = new THREE.Vector3());
    m.lookAt(this.sunDir, new THREE.Vector3(), Math.abs(this.sunDir.y) > 0.99 ? new THREE.Vector3(1, 0, 0) : new THREE.Vector3(0, 1, 0)); inv.copy(m).invert();
    v.copy(p).applyMatrix4(inv); v.x = Math.round(v.x / texel) * texel; v.y = Math.round(v.y / texel) * texel; v.applyMatrix4(m);
    this.sun.target.position.copy(v); this.sun.position.copy(v).addScaledVector(this.sunDir, R * 3 + 20);
    this.sun.target.updateMatrixWorld();
  }
  render(dt, focus) {
    this.time += dt; G.uTime.value = this.time;
    if (focus) this.follow(focus);
    FXU.uScale.value = this.h / (2 * Math.tan(THREE.MathUtils.degToRad(this.cam.fov) / 2));
    const L = this.look, f = this.fx;
    G.uSight.value = f.sight;
    if (this.post) {
      const u = this.post.u, p = this.post.p;
      u.exposure.value = (L.exposure ?? 1) * (f.exposure ?? 1); u.sat.value = L.sat ?? 1; u.contrast.value = L.contrast ?? 1.05; u.vig.value = L.vig ?? 0.4;
      u.grain.value = (L.grain ?? 0.025) * (f.grain ?? 1); u.time.value = this.time;
      u.lift.value.fromArray(L.lift || [0, 0, 0]); u.gain.value.fromArray(L.gain || [1, 1, 1]);
      u.warp.value = f.warp; u.sight.value = f.sight; u.fade.value = f.fade; u.flash.value = f.flash; u.blur.value = f.blur; u.tears.value = f.tears; u.mono.value = Math.max(f.mono, L.mono || 0);
      const farOnly = f.dof < 0.02 && f.farDof > 0; u.dof.value = this.q.dof ? (farOnly ? f.farDof : f.dof) : 0; u.farOnly.value = farOnly ? 1 : 0; u.focus.value = f.focus; u.ca.value = L.ca ?? 0.004;
      for (const k of ['warpC', 'fadeC', 'flashC']) if (f[k]) { const n = parseInt(f[k].slice(1), 16); u[k].value.set((n >> 16) / 255, ((n >> 8) & 255) / 255, (n & 255) / 255); }
      p.bloom = L.bloom ?? 0.07; p.ao = L.ao ?? 0.85; p.rays = L.rays ?? 0; p.thresh = L.thresh ?? 1.3;
      p.vol = this.vol; p.ssr = this.ssr; p.ssrSoft = L.indoor ? 2.2 : 1; p.ssrCap = L.indoor ? 1.1 : 8; u.sharp.value = L.sharp ?? 0.25;
      this.post.ao.uniforms.radius.value = L.indoor ? 0.9 : 0.7;
      const lamp = this.spot?.visible && this.spot.intensity > 0 ? this.spot : null, lit = G.uBake.value;
      p.lamp = lamp ? lamp.position : null;
      p.contact = lamp ? 0.35 : this.sun.intensity > 0 ? (L.contact ?? (L.indoor ? 0.3 : 0.25 + 0.25 * Math.min(1, this.sun.intensity / 3))) : 0; p.reach = L.indoor ? 0.3 : 0.45;
      p.gi = (L.gi ?? (L.indoor ? 0.22 : 0.25)) * lit; p.giR = L.indoor ? 1.8 : 3;
      p.lamps = this.lamps; p.haze = (L.mist ?? (L.indoor ? (L.night || (L.exposure ?? 1) >= 1.5 ? 0.018 : 0.008) : (L.sunI || 0) > 1.5 ? 0.005 : 0.02)) * lit / Math.max(1, L.exposure ?? 1);
      this.post.render(this.scene, this.cam, this.sunDir, this.sunCol, this.sun);
    } else {
      this.r.toneMappingExposure = (L.exposure ?? 1) * 0.75 * (f.exposure ?? 1);
      this.r.setRenderTarget(null); this.r.render(this.scene, this.cam);
    }
  }
}
