// WebGL context, quality presets, lighting rig, reflections and post.
import * as THREE from './three.js';
import { Post } from './post.js';
import { U, FACADE } from './mats.js';
import { MOODS, makeSky, setSky } from './sky.js';
import { texOpts } from './assets.js';
import { actorLook } from './actors.js';

export const QUALITY = {
  min: { name: 'Minimal', scale: 0.5, maxPx: 0.3e6, msaa: 0, bloom: 0, ao: 0, rays: 0, flare: 0, blur: 0, shadow: 0, refl: 0, fx: 0.3, detail: 0, aniso: 1, fxaa: false, lights: 1, crowd: 0.3, tex: 256, dens: 0.4 },
  low: { name: 'Low', scale: 0.75, maxPx: 0.9e6, msaa: 0, bloom: 4, ao: 0, rays: 0, flare: 0, blur: 0, shadow: 1024, refl: 0, fx: 0.5, detail: 0, aniso: 2, lights: 2, crowd: 0.5, tex: 512, dens: 0.6 },
  medium: { name: 'Medium', scale: 1, maxPx: 1.5e6, msaa: 0, bloom: 5, ao: 0, rays: 0, flare: 1, blur: 1, shadow: 2048, refl: 0.35, fx: 0.8, detail: 1, aniso: 4, lights: 4, crowd: 0.8, tex: 1024, dens: 0.85 },
  high: { name: 'High', scale: 1, maxPx: 2.3e6, msaa: 4, bloom: 6, ao: 1, rays: 1, flare: 1, blur: 1, shadow: 2048, refl: 0.5, fx: 1, detail: 1, aniso: 8, lights: 6, crowd: 1, tex: 1024, dens: 1 },
  ultra: { name: 'Ultra', scale: 1.25, maxPx: 4.2e6, msaa: 4, bloom: 6, ao: 1, rays: 1, flare: 1, blur: 1, shadow: 4096, refl: 0.7, fx: 1.3, detail: 1, aniso: 16, lights: 8, crowd: 1.3, tex: 1024, dens: 1.2 },
};
export const LEVELS = Object.keys(QUALITY);
export const NOREFL = 1; // layer hidden from reflections

export function pickQuality(gl) {
  let name = '';
  try { const e = gl.getExtension('WEBGL_debug_renderer_info'); name = String(gl.getParameter(e ? e.UNMASKED_RENDERER_WEBGL : gl.RENDERER)); } catch { /* hidden */ }
  const mobile = matchMedia('(pointer: coarse)').matches || /Android|iPhone|iPad|Mobile/i.test(navigator.userAgent);
  if (/swiftshader|llvmpipe|softpipe|software|basic render/i.test(name)) return 'min';
  if (mobile) return /Apple|Adreno.*(7[3-9]|8)\d\d|Mali-G7[12]|Immortalis/i.test(name) ? 'medium' : 'low';
  if (/Intel(?!.*Arc)|Mali|Adreno|PowerVR/i.test(name)) return 'medium';
  return 'high';
}

const _v = new THREE.Vector3(), _w = new THREE.Vector3(), _m = new THREE.Matrix4(), _p = new THREE.Plane(), _c = new THREE.Vector4(), _q = new THREE.Vector4();

export class Renderer {
  constructor(canvas, level) {
    this.canvas = canvas;
    const r = this.r = new THREE.WebGLRenderer({ canvas, antialias: false, alpha: false, stencil: false, powerPreference: 'high-performance' });
    r.setPixelRatio(1); r.toneMapping = THREE.NoToneMapping; r.shadowMap.type = THREE.PCFSoftShadowMap;
    this.gl = r.getContext();
    this.floatOK = r.extensions.has('EXT_color_buffer_float') || r.extensions.has('EXT_color_buffer_half_float');
    this.auto = pickQuality(this.gl);
    this.scene = new THREE.Scene();
    this.cam = new THREE.PerspectiveCamera(60, 1, 0.1, 4000); this.cam.layers.enable(NOREFL);
    this.sky = makeSky(); this.scene.add(this.sky);
    this.sun = new THREE.DirectionalLight(0xffffff, 1); this.sun.layers.enableAll();
    this.scene.add(this.sun, this.sun.target);
    this.hemi = new THREE.HemisphereLight(0xffffff, 0x000000, 0.3); this.hemi.layers.enableAll(); this.scene.add(this.hemi);
    this.scene.fog = new THREE.Fog(0, 0.002, 0.01);
    this.pmrem = new THREE.PMREMGenerator(r);
    this.lights = []; this.sources = []; this.dyn = 1; this.time = 0;
    this.focus = new THREE.Vector3(); this.shadowR = 30; this.reflY = null;
    this.rcam = new THREE.PerspectiveCamera();
    this.fx = { blur: 0, hurt: 0, flash: 0, fade: 0, glitch: 0, snow: 0, mono: 0, thermal: 0, warp: 0 };
    this.setQuality(level && QUALITY[level] ? level : this.auto);
  }

  setQuality(level) {
    this.level = level; const q = this.q = { ...QUALITY[level] };
    texOpts.max = q.tex; texOpts.aniso = Math.min(q.aniso, this.r.capabilities.getMaxAnisotropy()); texOpts.detail = !!q.detail;
    this.post?.dispose(); this.reflRT?.dispose(); this.reflRT = null;
    this.post = new Post(this.r, q);
    if (!this.floatOK) for (const t of [this.post.scene, ...this.post.mips, this.post.rayRT]) if (t) t.texture.type = THREE.UnsignedByteType;
    if (q.refl) this.reflRT = new THREE.WebGLRenderTarget(4, 4, { type: this.floatOK ? THREE.HalfFloatType : THREE.UnsignedByteType, depthBuffer: true });
    U.tRefl.value = this.reflRT?.texture || U.tRefl.value;
    this.r.shadowMap.enabled = !!q.shadow; this.sun.castShadow = !!q.shadow;
    if (q.shadow) { this.sun.shadow.mapSize.set(q.shadow, q.shadow); this.sun.shadow.map?.dispose(); this.sun.shadow.map = null; this.sun.shadow.bias = -0.0004; this.sun.shadow.normalBias = 0.04; }
    for (const l of this.lights) l.removeFromParent();
    this.lights = Array.from({ length: q.lights }, () => { const l = new THREE.PointLight(0xffffff, 0, 20, 2); l.layers.enableAll(); this.scene.add(l); return l; });
    this.scene.traverse(o => { if (o.material) o.material.needsUpdate = true; });
    this.dyn = 1; this.w = 0;
    if (this.mood) this.applyGrade();
    if (this.cssW) this.resize(this.cssW, this.cssH, this.dpr);
  }

  resize(w, h, dpr = 1) {
    this.cssW = w; this.cssH = h; this.dpr = dpr;
    let s = Math.min(dpr, 2) * this.q.scale;
    const px = w * h * s * s; if (px > this.q.maxPx) s *= Math.sqrt(this.q.maxPx / px);
    if (this.fixed) s = this.fixed;
    s *= this.dyn;
    const W = Math.max(16, Math.round(w * s)), H = Math.max(16, Math.round(h * s));
    if (W === this.w && H === this.h) return;
    this.w = W; this.h = H;
    this.r.setSize(W, H, false); this.post.setSize(W, H);
    if (this.reflRT) this.reflRT.setSize(Math.max(8, Math.round(W * this.q.refl)), Math.max(8, Math.round(H * this.q.refl)));
    this.cam.aspect = w / h; this.cam.updateProjectionMatrix();
  }

  setMood(name, over = {}) {
    const M = this.mood = { ...MOODS[name], ...over, name };
    const el = THREE.MathUtils.degToRad(M.el), az = THREE.MathUtils.degToRad(M.az);
    U.uSunDir.value.set(Math.cos(el) * Math.sin(az), Math.sin(el), Math.cos(el) * Math.cos(az));
    setSky(this.sky, M);
    // light from a low sun is lifted a little so shadows stay usable
    this.lightDir = U.uSunDir.value.clone(); if (this.lightDir.y < 0.3) { this.lightDir.y = 0.3; this.lightDir.normalize(); }
    this.sun.color.set(M.sun); this.sun.intensity = M.sunK;
    const fog = new THREE.Color(M.hor).add(new THREE.Color(M.glow).multiplyScalar(M.glowK * 0.5));
    if (M.fogC) fog.set(M.fogC);
    this.scene.fog.color.copy(fog); this.scene.fog.near = M.fog; this.scene.fog.far = M.fall;
    U.uFogSun.value.set(...new THREE.Color(M.sun).multiplyScalar((M.disc ?? 1) * (M.rays ? 0.25 : 0)).toArray());
    this.hemi.color.set(M.inside ? M.sun : M.top).lerp(new THREE.Color(M.hor), 0.6).lerp(new THREE.Color(0xffffff), 0.3);
    this.hemi.groundColor.set(M.gnd).lerp(new THREE.Color(0x404040), 0.5); this.hemi.intensity = M.amb;
    U.uFieldP.value.set(M.field, M.fieldH || 7, M.wet, 0);
    FACADE.uNight.value = M.night ?? 1;
    actorLook.uRim.value.setRGB(...M.rim); actorLook.uFill.value = M.inside || M.sunK < 1.5 ? 0.06 : 0.02;
    // capture reflections
    const holder = new THREE.Scene(); holder.add(this.sky);
    const u = this.sky.material.uniforms; u.uQ.value.x = 1;
    this.envRT?.dispose();
    this.envRT = this.pmrem.fromScene(holder, 0.02, 0.1, 200);
    u.uQ.value.x = 0; this.scene.add(this.sky);
    this.scene.environment = this.envRT.texture; this.scene.environmentIntensity = M.env;
    this.applyGrade();
  }
  applyGrade() {
    const M = this.mood, g = this.post.grade;
    g.uExp.value = M.exp; g.uBloom.value = M.bloom;
    g.uShadowTint.value.set(...M.tint[0]); g.uHighTint.value.set(...M.tint[1]);
    g.uLook.value.set(M.sat, M.contrast ?? 1.04, M.vig ?? 0.4, 0.025);
    g.uLift.value.set(0.012, 0.014, 0.02);
    g.uSunCol.value.set(M.sun); g.uFx2.value.set(0.0004, 0, M.wet > 0.5 ? 0.5 : 0, M.rays ? 0.6 : 0);
    this.post.down.uniforms.uThr.value.set(1.1, 0.6);
  }

  // Bake static light sources into a top-down field. src: {x,y,z,c:Color,r,k}
  bakeField(srcs, x0, z0, x1, z1) {
    this.fieldTex?.dispose();
    const w = x1 - x0, h = z1 - z0, cell = Math.max(0.5, Math.max(w, h) / 1024);
    const W = Math.max(2, Math.ceil(w / cell)), H = Math.max(2, Math.ceil(h / cell));
    const acc = new Float32Array(W * H * 3);
    for (const s of srcs) {
      const R = s.r, ci = (s.x - x0) / cell, cj = (s.z - z0) / cell, rc = Math.ceil(R / cell), k = (s.k ?? 1) * Math.min(1, 6 / (s.y + 3));
      for (let j = Math.max(0, Math.floor(cj - rc)); j <= Math.min(H - 1, cj + rc); j++) for (let i = Math.max(0, Math.floor(ci - rc)); i <= Math.min(W - 1, ci + rc); i++) {
        const d = Math.hypot(i - ci, j - cj) * cell / R; if (d >= 1) continue;
        const f = (1 - d) * (1 - d) * k * 0.5, o = (j * W + i) * 3;
        acc[o] += s.c.r * f; acc[o + 1] += s.c.g * f; acc[o + 2] += s.c.b * f;
      }
    }
    const px = new Uint8Array(W * H * 4);
    for (let i = 0; i < W * H; i++) { for (let k = 0; k < 3; k++) px[i * 4 + k] = Math.sqrt(Math.min(1, acc[i * 3 + k])) * 255; px[i * 4 + 3] = 255; }
    const t = this.fieldTex = new THREE.DataTexture(px, W, H); t.magFilter = t.minFilter = THREE.LinearFilter; t.needsUpdate = true;
    U.tField.value = t; U.uField.value.set(x0, z0, 1 / (W * cell), 1 / (H * cell));
    this.sources = srcs.filter(s => s.real !== false);
  }

  placeLights() {
    const f = this.focus, n = this.lights.length;
    const near = [];
    for (const s of this.sources) { const d = (s.x - f.x) ** 2 + (s.z - f.z) ** 2; if (d < 3600 && !s.off) { s.d = d; near.push(s); } }
    for (const s of this.extra || []) { s.d = -1; near.push(s); }
    near.sort((a, b) => a.d - b.d);
    for (let i = 0; i < n; i++) {
      const l = this.lights[i], s = near[i];
      if (!s) { l.intensity = 0; continue; }
      l.position.set(s.x, s.y, s.z); l.color.copy(s.c); l.distance = s.r * 1.6;
      const edge = s.d < 0 ? 1 : 1 - THREE.MathUtils.smoothstep(Math.sqrt(s.d), 40, 60);
      l.intensity = (s.k ?? 1) * (s.p ?? 30) * edge * (s.fl ? 0.8 + 0.2 * Math.sin(this.time * 13 + s.x) * Math.sin(this.time * 7.1) : 1);
    }
  }

  renderRefl() {
    const cam = this.cam, rc = this.rcam, y = this.reflY;
    _v.setFromMatrixPosition(cam.matrixWorld);
    if (_v.y <= y) return false;
    rc.position.set(_v.x, 2 * y - _v.y, _v.z);
    cam.getWorldDirection(_w); _w.add(_v); _w.y = 2 * y - _w.y;
    rc.up.set(0, 1, 0).applyQuaternion(cam.quaternion); rc.up.y *= -1;
    rc.lookAt(_w); rc.near = cam.near; rc.far = cam.far; rc.updateMatrixWorld();
    rc.projectionMatrix.copy(cam.projectionMatrix);
    U.uReflM.value.set(0.5, 0, 0, 0.5, 0, 0.5, 0, 0.5, 0, 0, 0.5, 0.5, 0, 0, 0, 1).multiply(rc.projectionMatrix).multiply(rc.matrixWorldInverse);
    // oblique near plane clips everything under the floor
    _p.set(_w.set(0, 1, 0), -y).applyMatrix4(rc.matrixWorldInverse);
    _c.set(_p.normal.x, _p.normal.y, _p.normal.z, _p.constant);
    const e = rc.projectionMatrix.elements;
    _q.set((Math.sign(_c.x) + e[8]) / e[0], (Math.sign(_c.y) + e[9]) / e[5], -1, (1 + e[10]) / e[14]);
    _c.multiplyScalar(2 / _c.dot(_q));
    e[2] = _c.x; e[6] = _c.y; e[10] = _c.z + 1; e[14] = _c.w;
    rc.projectionMatrixInverse.copy(rc.projectionMatrix).invert();
    const keep = U.tRefl.value; U.tRefl.value = this.fieldTex || null; U.uFieldP.value.w = 0;
    this.r.shadowMap.autoUpdate = false;
    this.r.setRenderTarget(this.reflRT); this.r.clear(); this.r.render(this.scene, rc);
    this.r.shadowMap.autoUpdate = true;
    U.tRefl.value = keep;
    return true;
  }

  render(dt = 0) {
    const r = this.r, cam = this.cam, M = this.mood, g = this.post.grade, fx = this.fx;
    this.time += dt; U.uTime.value = actorLook.uTime.value = this.time;
    cam.updateMatrixWorld();
    // shadow frustum follows the focus, snapped to texels
    if (this.q.shadow) {
      const R = this.shadowR, sc = this.sun.shadow.camera;
      if (sc.right !== R) { sc.left = sc.bottom = -R; sc.right = sc.top = R; sc.near = 1; sc.far = R * 6; sc.updateProjectionMatrix(); }
      _m.lookAt(this.lightDir, _v.set(0, 0, 0), THREE.Object3D.DEFAULT_UP);
      const inv = _m.clone().invert(), t = R * 2 / this.q.shadow;
      _v.copy(this.focus).applyMatrix4(inv); _v.x = Math.round(_v.x / t) * t; _v.y = Math.round(_v.y / t) * t; _v.applyMatrix4(_m);
      this.sun.target.position.copy(_v); this.sun.position.copy(_v).addScaledVector(this.lightDir, R * 3);
    } else this.sun.position.copy(this.lightDir);
    this.sun.target.updateMatrixWorld(); this.sun.updateMatrixWorld();
    this.placeLights();
    r.autoClear = true;
    const refl = this.reflRT && this.reflY !== null && (M.wet > 0.05 || this.water) && this.renderRefl();
    U.uFieldP.value.w = refl ? 1 : 0;
    r.setRenderTarget(this.post.scene); r.render(this.scene, cam);
    const s = _v.copy(U.uSunDir.value).multiplyScalar(1000).add(cam.position), fwd = cam.getWorldDirection(_w).dot(U.uSunDir.value);
    s.project(cam);
    g.uSun.value.set(s.x * 0.5 + 0.5, s.y * 0.5 + 0.5, M.rays && fwd > 0 ? 1 - THREE.MathUtils.smoothstep(Math.max(Math.abs(s.x), Math.abs(s.y)), 0.9, 1.5) : 0, M.rays || 0);
    g.uTime.value = this.time;
    g.uFx.value.set(fx.blur, fx.hurt, fx.flash, fx.fade); g.uFx2.value.y = fx.warp;
    g.uFx3.value.set(fx.glitch, fx.snow, Math.max(fx.mono, M.mono || 0), fx.thermal);
    this.post.render(cam);
  }
}
