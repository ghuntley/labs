// Renderer, lights, sky and quality tiers.
import * as THREE from 'three';
import { Post } from './post.js';
import { makeSky, applySky, resolve } from './sky.js';
import { atmos, shared } from './atmos.js';
import { FX } from './fx.js';
import { loadTex, loadLayers, settings } from './assets.js';
import { env } from './relief.js';
import { lib, clearMats } from './materials.js';

// pom: march steps through relief; ao, contact, vol, dof: samples per pixel in the post chain.
export const QUALITY = {
  min: { label: 'Lowest', pr: 0.5, maxPx: 0.16e6, shadow: 0, post: false, particles: 0.25, crowd: 0.25, fxLights: 0, lamps: 1, detail: 0, grass: 0, tex: 256, aniso: 1, far: 0.5, trees: 0.4, pom: 0, clutter: 0 },
  low: { label: 'Low', pr: 0.8, maxPx: 0.8e6, shadow: 1024, post: true, lean: true, bloom: 4, shafts: 8, ao: 4, contact: 4, vol: 4, dof: 6, msaa: 0, particles: 0.5, crowd: 0.5, fxLights: 0, lamps: 2, detail: 1, grass: 0.3, tex: 512, aniso: 2, far: 0.7, trees: 0.6, pom: 8, bevels: 300, clutter: 0.35 },
  medium: { label: 'Medium', pr: 1, maxPx: 1.6e6, shadow: 2048, post: true, bloom: 5, shafts: 12, ao: 6, contact: 6, vol: 8, dof: 8, msaa: 0, particles: 0.8, crowd: 0.75, fxLights: 1, lamps: 4, detail: 1, grass: 0.6, tex: 1024, aniso: 4, far: 0.85, trees: 0.85, pom: 14, bevels: 800, clutter: 0.6 },
  high: { label: 'High', pr: 1.5, maxPx: 2.6e6, shadow: 2048, post: true, bloom: 6, shafts: 20, ao: 10, contact: 10, vol: 14, dof: 16, gi: true, msaa: 4, particles: 1, crowd: 1, fxLights: 2, lamps: 6, detail: 1, grass: 1, tex: 2048, aniso: 8, far: 1, trees: 1, pom: 24, selfShadow: true, bevels: 2000, clutter: 1 },
  ultra: { label: 'Ultra', pr: 2, maxPx: 4.5e6, shadow: 4096, post: true, bloom: 6, shafts: 28, ao: 14, contact: 14, vol: 20, dof: 20, gi: true, msaa: 4, particles: 1.3, crowd: 1.2, fxLights: 3, lamps: 8, detail: 1, grass: 1.5, tex: 2048, aniso: 16, far: 1.2, trees: 1, pom: 32, selfShadow: true, bevels: 3000, clutter: 1.3 },
};
export const TIERS = Object.keys(QUALITY);

export function gpuName(r) {
  const gl = r.getContext(), ext = gl.getExtension('WEBGL_debug_renderer_info');
  return String(ext ? gl.getParameter(ext.UNMASKED_RENDERER_WEBGL) : gl.getParameter(gl.RENDERER));
}
export function guessQuality(name, mobile, mem = 8) {
  if (/swiftshader|llvmpipe|softpipe|software|basic render/i.test(name)) return 'min';
  if (mobile) return /apple|adreno \(tm\) [78]|mali-g7[1-9]|mali-g9|immortalis|xclipse/i.test(name) && mem > 4 ? 'medium' : 'low';
  if (/mali|adreno|powervr/i.test(name)) return 'low';
  if ((/intel/i.test(name) && !/arc/i.test(name)) || mem <= 4) return 'medium';
  return 'high';
}

const _v = new THREE.Vector3();
export class Stage {
  static async create(canvas, quality, o = {}) {
    const mobile = matchMedia('(pointer: coarse)').matches;
    const r = new THREE.WebGLRenderer({ canvas, antialias: true, powerPreference: 'high-performance', stencil: false, preserveDrawingBuffer: !!o.fixed });
    const q = QUALITY[quality] ? quality : guessQuality(gpuName(r), mobile, navigator.deviceMemory || 8);
    settings.lean = mobile; o = { ...o, mobile };
    settings.aniso = Math.min(QUALITY[q].aniso, r.capabilities.getMaxAnisotropy()); settings.maxTex = Math.max(QUALITY[q].tex, 512);
    if (q === 'min') settings.maxTex = 256;
    lib.q = QUALITY[q];
    [lib.noise, lib.wear, lib.grain] = await Promise.all([loadTex('noise.webp', { repeat: true }), loadTex('wear.webp', { repeat: true }), loadLayers('detail.webp')]);
    return new Stage(r, q, o);
  }
  constructor(r, q, o) {
    this.renderer = r; this.fixed = !!o.fixed; this.mobile = !!o.mobile; this.scale = 1; this.time = 0;
    this.scene = new THREE.Scene(); this.scene.fog = new THREE.FogExp2(0, 0);
    this.camera = new THREE.PerspectiveCamera(55, 16 / 9, 0.15, 4000);
    this.sky = makeSky(lib.noise); this.scene.add(this.sky);
    this.sun = new THREE.DirectionalLight(0xffffff, 3); this.scene.add(this.sun, this.sun.target);
    this.fill = new THREE.HemisphereLight(0x8899bb, 0x443322, 0.3); this.scene.add(this.fill);
    this.pmrem = new THREE.PMREMGenerator(r); this.envScene = new THREE.Scene(); this.envSky = makeSky(lib.noise); this.envSky.material.uniforms.uEnv.value = 1; this.envScene.add(this.envSky);
    this.envCache = {};
    this.focus = new THREE.Vector3(); this.lamps = []; this.lampSpots = []; this.extent = 32; this.flashK = 1;
    this.setQuality(q);
  }
  setQuality(q) {
    if (this.fx) { for (const o of [this.fx.add.mesh, this.fx.alpha.mesh, this.fx.rib.mesh, ...this.fx.lights]) this.scene.remove(o); this.fx.clear(); }
    for (const l of this.lamps) this.scene.remove(l);
    this.post?.dispose(); clearMats();
    this.qname = q; const Q = this.q = lib.q = QUALITY[q], r = this.renderer;
    r.shadowMap.enabled = Q.shadow > 0; r.shadowMap.type = THREE.PCFSoftShadowMap;
    r.toneMapping = Q.post ? THREE.NoToneMapping : THREE.ACESFilmicToneMapping;
    this.sun.castShadow = Q.shadow > 0;
    if (Q.shadow) { const s = this.sun.shadow; s.map?.dispose(); s.map = null; s.mapSize.set(Q.shadow, Q.shadow); s.bias = -0.0004; s.normalBias = 0.035; this.setExtent(this.extent); }
    this.fx = new FX(this.scene, lib.noise, Q); this.fx.flashK = this.flashK;
    this.lamps = [];
    for (let i = 0; i < Q.lamps; i++) { const l = new THREE.PointLight(0xffffff, 0, 20, 1.5); this.scene.add(l); this.lamps.push(l); }
    this.post = Q.post ? new Post(r, Q) : null;
    if (this.look) this.applyLook();
    if (this.w) this.resize(this.w, this.h);
  }
  setExtent(e) {
    this.extent = e; const c = this.sun.shadow.camera;
    Object.assign(c, { left: -e, right: e, top: e, bottom: -e, near: 1, far: e * 8 + 100 }); c.updateProjectionMatrix();
    this.sun.shadow.normalBias = 0.03 * Math.max(1, e / 30);
  }
  async setLook(name) {
    const r = resolve(name);
    const tex = r.sky ? await loadTex(`env/${r.sky}.webp`) : await loadTex(`env/p_${r.probe}.webp`);
    if (tex) { tex.wrapS = THREE.RepeatWrapping; tex.needsUpdate = true; }
    this.look = r; this.skyTex = tex;
    const key = typeof name === 'string' ? name : JSON.stringify(name);
    if (!this.envCache[key]) {
      const ks = Object.keys(this.envCache); if (ks.length > 6) { this.envCache[ks[0]].dispose(); delete this.envCache[ks[0]]; }
      applySky(this.envSky, r, tex); this.envCache[key] = this.pmrem.fromScene(this.envScene, 0.02, 1, 2000);
    }
    this.scene.environment = this.envCache[key].texture;
    this.applyLook();
  }
  applyLook() {
    const m = this.look;
    applySky(this.sky, m, m.sky ? this.skyTex : null);
    this.sun.color.copy(m.sun); this.sun.intensity = m.sunI;
    this.scene.environmentIntensity = m.env;
    this.fill.color.copy(m.zen).lerp(m.hor, 0.5); const mx = Math.max(this.fill.color.r, this.fill.color.g, this.fill.color.b, 0.01); this.fill.color.multiplyScalar(1 / mx);
    this.fill.groundColor.copy(m.ground); this.fill.intensity = m.fill;
    atmos.uSunDir.value.copy(m.dir); atmos.uSunCol.value.copy(m.sun).multiplyScalar(m.mode >= 2 ? 0 : Math.min(1, m.sunI / 3));
    atmos.uFogCol.value.copy(m.fog); atmos.uFog.value.set(m.fogD, m.fogH, 0, m.fogMax);
    shared.uRim.value.setRGB(...m.rim).multiplyScalar(0.7);
    shared.uKey.value.copy(m.sun).lerp(this.fill.color, 0.5).multiplyScalar(m.key);
    if (this.post) {
      const P = this.post.params; P.exposure = m.exp; P.tint.set(...m.tint); P.shafts = m.shafts; P.sat = m.sat; P.contrast = m.con; P.bloom = m.bloom; P.vignette = m.vig; P.lift.set(...m.lift);
      this.post.shaftCol.set(m.sun.r, m.sun.g, m.sun.b);
      const out = m.mode < 2;
      P.vol = out ? Math.min(0.004, 0.001 + m.fogD * 0.35) * m.vol : 0; P.volFall = Math.max(0.02, m.fogH * 1.5); P.halo = (out ? 0.6 : 1) * m.vol;
      P.contact = 0.35 + 0.3 * Math.min(1, m.sunI / 3);
      this.post.volCol.set(m.sun.r, m.sun.g, m.sun.b).multiplyScalar(m.sunI * 0.3);
    } else this.renderer.toneMappingExposure = m.exp * 1.15;
    this.applyBounce();
    this.fx.exposure = m.exp;
    const a = 0.3 + m.sunI * 0.1; this.fx.dust = [m.ground.r * a * 3 + 0.08, m.ground.g * a * 3 + 0.08, m.ground.b * a * 3 + 0.08];
  }
  /** One diffuse bounce: sunlight and skylight reflected off the ground onto everything above it. */
  applyBounce() {
    const m = this.look; if (!m) return;
    const g = this.ground || m.ground, d = m.dir;
    // irradiance on the ground, times its albedo, over pi
    const sun = m.sunI * Math.max(d.y, 0.15) * (this.indoor ? 0.6 : 1);
    env.uBounce.value.setRGB(g.r * m.sun.r, g.g * m.sun.g, g.b * m.sun.b).multiplyScalar(sun / Math.PI * 0.9);
    env.uBounce.value.r += g.r * this.fill.color.r * 0.25; env.uBounce.value.g += g.g * this.fill.color.g * 0.25; env.uBounce.value.b += g.b * this.fill.color.b * 0.25;
    const bc = env.uBounce.value, bl = bc.r * 0.3 + bc.g * 0.6 + bc.b * 0.1; if (bl > 0.12) bc.multiplyScalar(0.12 / bl);
    env.uBounceDir.value.set(d.x * 0.6, -1, d.z * 0.6).normalize();
    env.uEdgeRim.value.setRGB(...m.rim).multiplyScalar(this.indoor ? 0.22 : 0.12);
    this.fill.intensity = m.fill * 0.85; // the bounce carries part of what the fill used to
  }
  resize(w, h) {
    this.w = w; this.h = h;
    // Phone screens are small and dense: spend part of the same pixel budget on sharper pixels.
    const dense = this.mobile && this.q.detail ? Math.min(this.q.pr * 1.6, Math.sqrt(this.q.maxPx * 0.6 / (w * h))) : 0;
    let pr = this.fixed ? 1 : Math.min(devicePixelRatio || 1, Math.max(this.q.pr, dense)) * this.scale;
    if (!this.fixed && w * h * pr * pr > this.q.maxPx) pr = Math.sqrt(this.q.maxPx / (w * h));
    const W = Math.max(2, Math.round(w * pr)), H = Math.max(2, Math.round(h * pr));
    this.renderer.setPixelRatio(1); this.renderer.setSize(W, H, false);
    this.post?.setSize(W, H);
    this.camera.aspect = w / h; this.camera.updateProjectionMatrix();
  }
  update(dt) {
    this.time += dt; shared.uTime.value = this.time; this.sky.material.uniforms.uTime.value = this.time;
    if (this.lamps.length) {
      const f = this.focus, k = this.look?.lamps || 1;
      const near = this.lampSpots.map(s => [Math.hypot(s.x - f.x, s.y - f.y, s.z - f.z) / (s.r || 16), s]).filter(a => a[0] < 4).sort((a, b) => a[0] - b[0]);
      this.lamps.forEach((l, i) => {
        const s = near[i]?.[1];
        if (!s) { l.intensity = 0; return; }
        l.position.set(s.x, s.y, s.z); l.color.set(s.c || '#ff9a50'); l.distance = s.r || 16;
        const fl = s.flicker ? 0.85 + 0.15 * Math.sin(this.time * 11 + s.x) * Math.sin(this.time * 7.3 + s.z) : 1;
        l.intensity = (s.i || 20) * k * fl * Math.min(1, Math.max(0, 4 - near[i][0]));
      });
    }
    this.fx.add.floor = this.fx.alpha.floor = this.focus.y + 0.03;
    this.fx.update(dt, this.camera);
  }
  render() {
    const e = this.extent, snap = e * 2 / (this.q.shadow || 1024) * 4, d = this.look.dir;
    const f = this.sun.target.position.set(Math.round(this.focus.x / snap) * snap, Math.round(this.focus.y / snap) * snap, Math.round(this.focus.z / snap) * snap);
    this.sun.position.copy(f).addScaledVector(d, e * 4 + 40); this.sun.target.updateMatrixWorld();
    const cd = this.camera.getWorldDirection(_v); shared.uRimDir.value.set(-cd.x * 0.8 + d.x * 0.4, 0.45, -cd.z * 0.8 + d.z * 0.4).normalize();
    if (this.post) {
      this.post.params.volBase = this.focus.y - 2 * (this.reach || 1);
      this.light ||= { sun: this.sun, lamps: [], noise: lib.noise };
      this.light.lamps.length = 0; this.light.lamps.push(...this.fx.lights, ...this.lamps); this.light.reach = this.reach || 1;
      this.post.render(this.scene, this.camera, d, this.time, this.light);
    }
    else { this.renderer.setRenderTarget(null); this.renderer.render(this.scene, this.camera); }
  }
}
