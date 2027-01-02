// WebGL context, quality tiers, sun and shadows, environment lighting.
import * as THREE from './three.js';
import { Post } from './post.js';
import { G, resetMaterials, ALBEDO } from './materials.js';
import { makeSky, SKIES } from './sky.js';
import { tex, setTexQuality } from './assets.js';
import { QUALITY, isHandheld, tierFor, lower } from '../../core/device.js';
import { T } from '../../core/tuning.js';

export { QUALITY };
export const LEVELS = Object.keys(QUALITY);

export const handheld = () => isHandheld({ ua: navigator.userAgent, platform: navigator.platform, touchPoints: navigator.maxTouchPoints, coarse: matchMedia('(pointer: coarse)').matches });
export function pickQuality(gl) {
  let name = '';
  try { const e = gl.getExtension('WEBGL_debug_renderer_info'); name = String(gl.getParameter(e ? e.UNMASKED_RENDERER_WEBGL : gl.RENDERER)); } catch { /* hidden */ }
  return tierFor(name, handheld(), { memory: navigator.deviceMemory || 8, cores: navigator.hardwareConcurrency || 8 });
}

export class Renderer {
  constructor(canvas, level, ease = 0) {
    this.canvas = canvas;
    const r = this.r = new THREE.WebGLRenderer({ canvas, antialias: false, stencil: false, powerPreference: 'high-performance' });
    r.setPixelRatio(1); r.shadowMap.type = THREE.PCFSoftShadowMap;
    this.floatOK = r.extensions.has('EXT_color_buffer_float') || r.extensions.has('EXT_color_buffer_half_float');
    this.handheld = handheld(); this.best = pickQuality(r.getContext()); this.auto = lower(this.best, ease);
    this.scene = new THREE.Scene();
    this.cam = new THREE.PerspectiveCamera(55, 1, 0.1, 6000);
    this.sun = new THREE.DirectionalLight(0xffffff, 3); this.scene.add(this.sun, this.sun.target);
    this.hemi = new THREE.HemisphereLight(0xffffff, 0x444444, 0); this.scene.add(this.hemi);
    this.pmrem = new THREE.PMREMGenerator(r);
    this.lights = []; this.dyn = 1; this.v = new THREE.Vector3(); this.sunScr = new THREE.Vector3();
    this.fx = { fade: 0, flash: [1, 1, 1, 0], warp: 0, focus: 10, dof: 0, far: 1 };
    this.light = { sunV: new THREE.Vector4(), dir: G.uSunDir.value, col: new THREE.Color(), vol: [0, 1, 0, 0], base: 0, lamps: [], time: 0 };
    this.shadowR = 28;
    this.setQuality(QUALITY[level] ? level : this.auto);
  }
  async init() { [G.uNoise.value, G.uWear.value, G.uStreak.value] = await Promise.all(['noise', 'wear', 'streak'].map(n => tex(n, { srgb: false }))); }

  setQuality(level) {
    this.level = level; const q = this.q = { ...QUALITY[level] };
    if (!this.floatOK) q.post = 0;
    this.canvas.dataset.quality = level;
    this.post?.dispose(); this.post = q.post ? new Post(this.r, q) : null;
    if (this.post && !this.post.works()) { this.post.dispose(); this.post = null; q.post = 0; this.floatOK = false; }
    this.r.toneMapping = q.post ? THREE.NoToneMapping : THREE.ACESFilmicToneMapping;
    this.r.shadowMap.enabled = q.shadow > 0; this.sun.castShadow = q.shadow > 0;
    if (this.sun.shadow.map) { this.sun.shadow.map.dispose(); this.sun.shadow.map = null; }
    if (q.shadow) this.sun.shadow.mapSize.set(q.shadow, q.shadow);
    this.sun.shadow.bias = -0.0004; this.sun.shadow.normalBias = 0.04;
    for (const l of this.lights) this.scene.remove(l);
    this.lights = Array.from({ length: q.lights }, () => { const l = new THREE.PointLight(0xffffff, 0, 20, 1.6); this.scene.add(l); return l; });
    if (this.sky) { this.scene.remove(this.sky); this.sky.material.dispose(); }
    this.sky = makeSky(q.detail); this.scene.add(this.sky);
    setTexQuality(Math.min(q.aniso, this.r.capabilities.getMaxAnisotropy()), q.texMax);
    resetMaterials(q);
    this.dyn = 1; G.uReliefK.value = 1; this.w = 0; if (this.cssW) this.resize(this.cssW, this.cssH, this.dpr);
  }
  // Under load, trade resolution and relief for frame rate.
  strain(scale) { this.dyn = scale; G.uReliefK.value = scale < 0.75 ? 0.5 : 1; this.resize(this.cssW, this.cssH, this.dpr); }
  resize(w, h, dpr = 1) {
    this.cssW = w; this.cssH = h; this.dpr = dpr;
    let s = Math.min(dpr, 2) * this.q.scale; const px = w * h * s * s;
    if (px > this.q.maxPx) s *= Math.sqrt(this.q.maxPx / px);
    s = (this.fixed || s) * this.dyn;
    const W = Math.max(16, Math.round(w * s)), H = Math.max(16, Math.round(h * s));
    this.cam.aspect = w / h; this.cam.updateProjectionMatrix();
    if (W === this.w && H === this.h) return;
    this.w = W; this.h = H; this.r.setSize(W, H, false); this.post?.setSize(W, H);
  }

  // Apply a look: sky, sun, fog, grade.
  async setLook(L) {
    const u = this.sky.material.uniforms;
    const load = async n => { const t = await tex('sky_' + n, { srgb: false }); t.generateMipmaps = false; t.minFilter = THREE.LinearFilter; t.wrapT = THREE.ClampToEdgeWrapping; t.needsUpdate = true; return t; };
    const [skyT, envT] = await Promise.all([L.space ? null : load(L.sky), L.env ? load(L.env) : null]);
    this.look = L;
    const az = L.az ?? 0.8, el = L.el ?? Math.max(0.2, SKIES[L.sky] ?? 0.6);
    const dir = G.uSunDir.value.set(Math.cos(az) * Math.cos(el), Math.sin(el), Math.sin(az) * Math.cos(el));
    const col = new THREE.Color(L.sun ?? 0xffffff);
    this.sun.color.copy(col); this.sun.intensity = L.sunI ?? 3;
    G.uSunCol.value.copy(col).multiplyScalar((L.sunI ?? 3) * 0.5);
    G.uFog.value.set(L.fog ?? 0.002, L.fogH ?? 0.02, L.fogBase ?? 0, L.fogMax ?? 1);
    G.uFogCol.value.set(L.fogCol ?? 0x8899aa).multiplyScalar(L.fogI ?? 1);
    G.uFogSun.value.set(L.fogSun ?? 0x000000).multiplyScalar(L.fogSunI ?? 1);
    G.uSnow.value = L.snow ?? 0; G.uWet.value = L.wet ?? 0; G.uWind.value = L.wind ?? 1;
    G.uBake.value = L.bake ?? 1; G.uGlow.value = L.glow ?? 1; G.uLit.value = L.lit ?? 1;
    G.uAmb.value.set(L.amb ?? 0x000000).multiplyScalar(L.ambI ?? 1);
    // light thrown back by the floor, and the rim the sky draws around things
    const sunI = L.sunI ?? 3, floor = new THREE.Color(ALBEDO[L.snow ? 'snow' : L.floorMat] ?? 0x6a6050);
    floor.multiplyScalar(Math.min(1, 0.22 / Math.max(floor.r, floor.g, floor.b, 0.01)));
    G.uBounce.value.copy(col).multiply(floor).multiplyScalar(sunI * Math.max(0.25, Math.sin(el)) * (L.indoor ? 0.4 : 0.32) * (L.bounce ?? 1));
    if (L.indoor) G.uBounce.value.add(floor.clone().multiplyScalar(0.25 * (L.bake ?? 1)));
    G.uBounceDir.value.set(-dir.x * 0.5, -1, -dir.z * 0.5).normalize();
    G.uRim.value.set(L.indoor ? 0xffd8b0 : L.fogCol ?? 0x8098c0).lerp(col, 0.4).multiplyScalar((L.rim ?? 1) * (L.indoor ? 0.5 : L.stars ? 0.5 : 0.55));
    G.uAge.value.set(L.age ?? 1, L.moss ?? 0, L.floorY ?? 0, L.indoor ? 1 : 0);
    u.tSky.value = skyT; u.uRot.value = az; u.uGain.value = L.skyI ?? 1; u.uStars.value = L.stars ?? 0; u.uSpace.value = L.space ? 1 : 0;
    u.uHaze.value = L.haze ?? 0.7; u.uCloud.value = L.cloud ?? 0; u.uTint.value.set(L.skyTint ?? 0xffffff);
    u.uGroundCol.value.set(L.ground ?? 0x3a342c).multiplyScalar(L.groundI ?? 1);
    if (L.planet) u.uPlanet.value.set(...L.planet);
    // environment capture
    const holder = new THREE.Scene(); this.scene.remove(this.sky); holder.add(this.sky);
    const keep = { t: u.tSky.value, g: u.uGain.value, h: u.uHaze.value, tint: u.uTint.value.clone(), c: u.uCloud.value };
    if (envT) { u.tSky.value = envT; u.uGain.value = 1; u.uHaze.value = 0; u.uTint.value.set(L.envTint ?? 0xffffff); u.uCloud.value = 0; }
    u.uCap.value = 1;
    const tm = this.r.toneMapping; this.r.toneMapping = THREE.NoToneMapping;
    this.envRT?.dispose(); this.envRT = this.pmrem.fromScene(holder, 0.02, 0.1, 100);
    this.r.toneMapping = tm; u.uCap.value = 0;
    u.tSky.value = keep.t; u.uGain.value = keep.g; u.uHaze.value = keep.h; u.uTint.value.copy(keep.tint); u.uCloud.value = keep.c;
    holder.remove(this.sky); this.scene.add(this.sky);
    this.scene.environment = this.envRT.texture; this.scene.environmentIntensity = L.envI ?? 1;
    this.shadowR = L.shadowR ?? 26;
    const c = this.sun.shadow.camera, R = this.shadowR; c.left = c.bottom = -R; c.right = c.top = R; c.near = 1; c.far = 400; c.updateProjectionMatrix();
    this.sun.castShadow = this.q.shadow > 0 && L.shadow !== false;
    this.r.toneMappingExposure = (L.exp ?? 1) * 0.85;
    if (this.post) {
      const g = this.post.grade;
      g.uExp.value = L.exp ?? 1; g.uBloom.value = (L.bloom ?? 0.07); g.uSat.value = L.sat ?? 1.05; g.uCon.value = L.con ?? 1.05;
      g.uLift.value.setRGB(...(L.lift || [0, 0, 0])); g.uGain.value.setRGB(...(L.gain || [1, 1, 1])); g.uVig.value = L.vig ?? 0.35;
      g.uRayCol.value.copy(col).multiplyScalar((L.rays ?? 0.25) * (this.post.vol ? 0.7 : 1));
      g.uGI.value = L.gi ?? (L.indoor ? 1.2 : L.snow ? 0.25 : 0.6);
      this.farDof = this.q.dof > 1 ? T.farBlur * (L.space ? 0.4 : 1) : 0;
    }
    // air that catches the light: density per metre, reach, falloff with height, share lit beyond the shadow map
    const li = this.light, exp = L.exp ?? 1, k = L.air ?? 1;
    li.col.copy(col).multiplyScalar(Math.min(sunI, 4.5) / Math.max(1, exp * 0.9));
    li.vol = L.space || !sunI ? [0, 1, 0, 0] : L.indoor ? [0.02 * k * (L.shaft ?? 1), 45, 0.03, 0] : [(0.0008 + Math.min(L.fog ?? 0.002, 0.006) * 0.25) * k * (L.rays === 0 ? 0.4 : 1), 60, 0.08, 0.6];
    li.base = L.floorY ?? 0; li.noise = G.uNoise.value; li.glow = (L.indoor ? 0.005 : L.stars ? 0.005 : 0) * k / Math.max(1, exp);
    void dir;
  }

  render(focus, time) {
    G.uTime.value = time;
    const cam = this.cam; cam.updateMatrixWorld();
    // keep the shadow frustum snapped to texels around the focus
    const d = G.uSunDir.value, R = this.shadowR, texel = (2 * R) / (this.q.shadow || 1024);
    const f = this.v.copy(focus);
    f.x = Math.round(f.x / texel) * texel; f.z = Math.round(f.z / texel) * texel; f.y = Math.round(f.y / texel) * texel;
    this.sun.target.position.copy(f); this.sun.position.copy(f).addScaledVector(d, 180); this.sun.target.updateMatrixWorld();
    if (!this.post) { this.r.setRenderTarget(null); this.r.render(this.scene, cam); return; }
    const g = this.post.grade, fx = this.fx;
    g.uTime.value = time; g.uFade.value = fx.fade; g.uFlash.value.set(...fx.flash); g.uWarp.value = fx.warp; g.uFocus.value.set(fx.focus, fx.dof * (fx.lens ?? 1));
    const s = this.v.copy(d).multiplyScalar(1000).add(cam.position);
    const facing = cam.getWorldDirection(new THREE.Vector3()).dot(d); s.project(cam);
    const edge = Math.max(Math.abs(s.x), Math.abs(s.y));
    this.sunScr.set(s.x * 0.5 + 0.5, s.y * 0.5 + 0.5, facing > 0 && this.look?.rays !== 0 ? 1 - THREE.MathUtils.smoothstep(edge, 0.8, 1.6) : 0);
    g.uFar.value = (this.farDof || 0) * fx.far * (fx.lens ?? 1) * (this.dyn < 0.85 ? 0 : 1);
    this.r.setRenderTarget(this.post.scene); this.r.render(this.scene, cam);
    const li = this.light, lit = this.sun.castShadow && this.sun.intensity > 0;
    this.v.copy(d).transformDirection(cam.matrixWorldInverse);
    li.sunV.set(this.v.x, this.v.y, this.v.z, lit ? Math.min(1, this.sun.intensity / 2.5) : 0);
    li.shadow = lit ? this.sun.shadow.map?.texture : null; li.matrix = this.sun.shadow.matrix; li.time = time; li.lamps = this.lights;
    this.post.render(cam, this.sunScr, li);
  }
}
