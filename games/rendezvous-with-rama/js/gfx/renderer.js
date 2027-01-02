// WebGL context, two-range rendering (far world, then near set), shadows and environment capture.
import * as THREE from './three.js';
import { Post, fullscreen, lens } from './post.js';
import { COMMON, FSQ_VERT } from './glsl.js';
import { QUALITY, tier, pickQuality, safer } from '../quality.js';
import { PROBE_F } from './hdri.js';
import { E } from './env.js';

export class Renderer {
  constructor(canvas, level, drops = 0) {
    this.canvas = canvas;
    const r = this.r = new THREE.WebGLRenderer({ canvas, antialias: false, alpha: false, stencil: false, depth: false, powerPreference: 'high-performance' });
    r.autoClear = false; r.setPixelRatio(1); r.toneMapping = THREE.NoToneMapping;
    r.shadowMap.enabled = true; r.shadowMap.type = THREE.PCFSoftShadowMap;
    const gl = r.getContext(); let gpu = '';
    try { const e = gl.getExtension('WEBGL_debug_renderer_info'); gpu = String(gl.getParameter(e ? e.UNMASKED_RENDERER_WEBGL : gl.RENDERER)); } catch { /* hidden */ }
    this.gpu = gpu;
    this.floatOK = r.extensions.has('EXT_color_buffer_float') || r.extensions.has('EXT_color_buffer_half_float');
    this.mobile = matchMedia('(pointer: coarse)').matches || /Android|iPhone|iPad|Mobile/i.test(navigator.userAgent) || (/Mac/.test(navigator.platform) && navigator.maxTouchPoints > 1);
    this.auto = safer(pickQuality(gpu, this.mobile), drops);
    this.far = new THREE.Scene(); this.near = new THREE.Scene();
    this.cam = new THREE.PerspectiveCamera(60, 1, 0.1, 5000);
    this.farCam = new THREE.PerspectiveCamera(60, 1, 10, 400000);
    this.sun = new THREE.DirectionalLight(0xffffff, 3);
    this.sun.shadow.bias = -0.0004; this.sun.shadow.normalBias = 0.03;
    this.hemi = new THREE.HemisphereLight(0xffffff, 0x444444, 0);
    this.torch = new THREE.SpotLight(0xfff2e0, 0, 120, 0.5, 0.6, 1.2);
    this.points = [0, 1, 2, 3].map(() => new THREE.PointLight(0xffffff, 0, 30, 1.5));
    this.near.add(this.sun, this.sun.target, this.hemi, this.torch, this.torch.target, ...this.points);
    this.pmrem = new THREE.PMREMGenerator(r);
    this.shadowR = 40; this.focus = new THREE.Vector3(); this.dyn = 1; this.useFar = true;
    this.lens = lens();
    this.setQuality(QUALITY[level] ? level : this.auto);
  }
  setQuality(level) {
    this.level = level; this.q = tier(level, this.mobile); if (!this.floatOK) this.q.dof = 0;
    this.post?.dispose(); this.post = new Post(this.r, this.q); this.post.lens = this.lens;
    if (!this.floatOK) for (const t of [this.post.scene, ...this.post.mips, this.post.rayRT, ...this.post.targets()]) if (t) t.texture.type = THREE.UnsignedByteType;
    this.sun.castShadow = !!this.q.shadow;
    if (this.q.shadow) { this.sun.shadow.mapSize.set(this.q.shadow, this.q.shadow); this.sun.shadow.map?.dispose(); this.sun.shadow.map = null; }
    this.points.forEach((p, i) => { p.visible = i < this.q.lights; });
    this.dyn = 1; this.w = 0;
    if (this.cssW) this.resize(this.cssW, this.cssH, this.dpr);
  }
  resize(w, h, dpr = 1) {
    this.cssW = w; this.cssH = h; this.dpr = dpr;
    let s = Math.min(dpr, 2) * this.q.scale; const px = w * h * s * s;
    if (px > this.q.maxPx) s *= Math.sqrt(this.q.maxPx / px);
    if (this.fixed) s = this.fixed;
    s *= this.dyn;
    const W = Math.max(16, Math.round(w * s)), H = Math.max(16, Math.round(h * s));
    this.cam.aspect = this.farCam.aspect = w / h; this.cam.updateProjectionMatrix();
    if (W === this.w && H === this.h) return;
    this.w = W; this.h = H; this.r.setSize(W, H, false); this.post.setSize(W, H);
  }
  get grade() { return this.post.grade; }

  // Capture what surrounds `at` in the given scene into an image-based light.
  // `hdri` { map, gain, turn, mix, tint, ground, floor } blends a stored panorama with what was captured.
  captureEnv(scenes, at, intensity = 1, near = 1, far = 200000, hdri = null) {
    if (!this.cubeRT) {
      this.cubeRT = new THREE.WebGLCubeRenderTarget(128, { type: this.floatOK ? THREE.HalfFloatType : THREE.UnsignedByteType, generateMipmaps: false });
      this.cubeCam = new THREE.CubeCamera(near, far, this.cubeRT);
      // one invalid texel would black out every lit surface, so each face is cleaned on the way in
      this.faceRT = new THREE.WebGLRenderTarget(128, 128, { type: this.cubeRT.texture.type, generateMipmaps: false });
      this.faceFS = fullscreen();
      this.faceFS.mesh.material = new THREE.ShaderMaterial({ uniforms: { tF: { value: this.faceRT.texture }, tH: { value: null }, uInv: { value: new THREE.Matrix4() }, uH: { value: new THREE.Vector4() }, uHTint: { value: new THREE.Vector3(1, 1, 1) }, uHGround: { value: new THREE.Vector3() } },
        vertexShader: FSQ_VERT, depthTest: false, depthWrite: false, fragmentShader: COMMON + PROBE_F });
    }
    const fu = this.faceFS.mesh.material.uniforms;
    fu.tH.value = hdri?.map || null;
    if (hdri?.map) { fu.uH.value.set(hdri.gain ?? 1, hdri.turn || 0, hdri.mix ?? 0.5, hdri.floor || 0); fu.uHTint.value.fromArray(hdri.tint || [1, 1, 1]); fu.uHGround.value.fromArray(hdri.ground || [0, 0, 0]); }
    else fu.uH.value.set(0, 0, 0, 0);
    const cc = this.cubeCam; cc.position.copy(at);
    for (const c of cc.children) { c.near = near; c.far = far; c.updateProjectionMatrix(); }
    cc.updateMatrixWorld(true);
    const r = this.r;
    if (cc.coordinateSystem !== r.coordinateSystem) { cc.coordinateSystem = r.coordinateSystem; cc.updateCoordinateSystem(); cc.updateMatrixWorld(true); }
    cc.children.forEach((c, i) => {
      r.setRenderTarget(this.faceRT); r.setClearColor(0, 1); r.clear(true, true, false);
      [].concat(scenes).forEach((s, k) => { if (k) r.clearDepth(); r.render(s, c); });
      fu.uInv.value.extractRotation(c.matrixWorld).multiply(c.projectionMatrixInverse);
      r.setRenderTarget(this.cubeRT, i); r.render(this.faceFS.mesh, this.faceFS.cam);
    });
    const rt = this.pmrem.fromCubemap(this.cubeRT.texture);
    this.envRT?.dispose(); this.envRT = rt;
    this.near.environment = rt.texture; this.near.environmentIntensity = intensity;
    r.setRenderTarget(null);
  }
  setShadow(radius) {
    this.shadowR = radius; const c = this.sun.shadow.camera;
    c.left = c.bottom = -radius; c.right = c.top = radius; c.near = 1; c.far = radius * 6; c.updateProjectionMatrix();
    this.sun.shadow.normalBias = radius / 1000;
  }
  render() {
    const r = this.r, cam = this.cam, d = E.uSunDir.value, R = this.shadowR;
    // snap the shadow frustum to texels
    const tx = (R * 2) / (this.q.shadow || 1024), f = this.focus;
    this.sun.target.position.set(Math.round(f.x / tx) * tx, Math.round(f.y / tx) * tx, Math.round(f.z / tx) * tx);
    this.sun.position.copy(this.sun.target.position).addScaledVector(d, R * 3);
    this.sun.target.updateMatrixWorld();
    r.setRenderTarget(this.post.scene); r.setClearColor(0x000000, 1); r.clear(true, true, false);
    cam.updateMatrixWorld();
    if (this.useFar) {
      const fc = this.farCam; fc.position.copy(cam.position); fc.quaternion.copy(cam.quaternion); fc.fov = cam.fov; fc.aspect = cam.aspect;
      fc.updateProjectionMatrix(); fc.updateMatrixWorld();
      r.render(this.far, fc); r.clearDepth();
    }
    r.render(this.near, cam);
    this.post.render(cam, this.sun, E.tNoise.value);
  }
}
