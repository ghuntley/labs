// Renderer, lights, sky and quality presets.
import * as THREE from 'three';
import { Post } from './post.js';
import { MOODS, makeSky, applySky, sunVector, lerpMood } from './sky.js';
import { atmos } from './atmos.js';
import { shared } from './model.js';
import { World } from './world.js';
import { FX } from './fx.js';

export const QUALITY = {
  min: { label: 'Minimal', pr: 0.5, shadow: 0, post: false, particles: 0.25, crowd: 0.15, fxLights: 0, torches: 0, detail: 0, capes: false },
  low: { label: 'Low', pr: 0.85, maxPx: 1.0e6, shadow: 1024, post: false, particles: 0.45, crowd: 0.35, fxLights: 0, torches: 0, detail: 0, capes: false },
  medium: { label: 'Medium', pr: 1, maxPx: 2.1e6, shadow: 2048, post: true, bloom: 5, shafts: 12, ao: 0, msaa: 0, particles: 0.75, crowd: 0.65, fxLights: 2, torches: 2, detail: 1, capes: true },
  high: { label: 'High', pr: 1.5, maxPx: 3.7e6, shadow: 2048, post: true, bloom: 6, shafts: 20, ao: 10, msaa: 4, particles: 1, crowd: 1, fxLights: 3, torches: 4, detail: 1, capes: true },
  ultra: { label: 'Ultra', pr: 2, maxPx: 8.3e6, shadow: 4096, post: true, bloom: 6, shafts: 32, ao: 16, msaa: 4, particles: 1.4, crowd: 1, fxLights: 4, torches: 4, detail: 1, capes: true },
};

export function guessQuality(renderer) {
  const gl = renderer.getContext(), ext = gl.getExtension('WEBGL_debug_renderer_info');
  const name = String(ext ? gl.getParameter(ext.UNMASKED_RENDERER_WEBGL) : gl.getParameter(gl.RENDERER));
  const mobile = matchMedia('(pointer: coarse)').matches;
  if (/swiftshader|llvmpipe|softpipe|software|basic render/i.test(name)) return 'low';
  if (mobile) return /apple gpu|adreno \(tm\) [78]|mali-g7[1-9]|immortalis/i.test(name) ? 'medium' : 'low';
  if (/intel/i.test(name) && !/arc/i.test(name)) return 'medium';
  if (/mali|adreno|powervr/i.test(name)) return 'low';
  return 'high';
}

export class Stage {
  constructor(canvas, tex, quality, o = {}) {
    this.canvas = canvas;
    const r = this.renderer = o.renderer || new THREE.WebGLRenderer({ canvas, antialias: !QUALITY[quality]?.post, powerPreference: 'high-performance', stencil: false, preserveDrawingBuffer: !!o.preserve });
    this.qname = QUALITY[quality] ? quality : guessQuality(r);
    const q = this.q = { ...QUALITY[this.qname], ...(o.override || {}) };
    r.shadowMap.enabled = q.shadow > 0; r.shadowMap.type = THREE.PCFSoftShadowMap;
    r.toneMapping = q.post ? THREE.NoToneMapping : THREE.ACESFilmicToneMapping;
    this.scene = new THREE.Scene(); this.scene.fog = new THREE.FogExp2(0x000000, 0);
    this.camera = new THREE.PerspectiveCamera(55, 16 / 9, 0.3, 1600);
    this.camera.position.set(0, 6, 20);
    this.sky = makeSky(tex.noise); this.scene.add(this.sky);
    this.sun = new THREE.DirectionalLight(0xffffff, 3);
    this.sun.castShadow = q.shadow > 0;
    if (q.shadow) {
      const s = this.sun.shadow; s.mapSize.set(q.shadow, q.shadow);
      const e = q.shadow >= 4096 ? 34 : 30; Object.assign(s.camera, { left: -e, right: e, top: e, bottom: -e, near: 10, far: 220 });
      s.bias = -0.0004; s.normalBias = 0.04; s.radius = 2;
    }
    this.scene.add(this.sun, this.sun.target);
    this.fill = new THREE.HemisphereLight(0x8899bb, 0x443322, 0.3); this.scene.add(this.fill);
    this.world = new World(this.scene, tex, q);
    this.fx = new FX(this.scene, tex.noise, q);
    this.torchLights = [];
    const tl = this.world.fires.filter(f => f.light);
    for (let i = 0; i < q.torches; i++) { const l = new THREE.PointLight(0xff8a3a, 0, 26, 1.5); this.scene.add(l); this.torchLights.push(l); }
    this.torchSpots = [];
    for (let i = 0; i < tl.length; i += 2) this.torchSpots.push(new THREE.Vector3((tl[i].x + tl[i + 1].x) / 2 * 0.86, 4.5, (tl[i].z + tl[i + 1].z) / 2 * 0.86));
    this.post = q.post ? new Post(r, q) : null;
    this.pmrem = new THREE.PMREMGenerator(r); this.envScene = new THREE.Scene(); this.envSky = makeSky(tex.noise); this.envSky.material.uniforms.uEnv.value = 1; this.envScene.add(this.envSky);
    this.envCache = {};
    this.time = 0; this.scale = 1; this.sunDir = new THREE.Vector3(); this.focus = new THREE.Vector3();
    this.fixed = o.fixed || null;
    this.setMood('gold', true);
  }

  env(name) {
    if (!this.envCache[name]) { applySky(this.envSky, MOODS[name]); this.envCache[name] = this.pmrem.fromScene(this.envScene, 0.03, 1, 2000); }
    return this.envCache[name].texture;
  }
  setMood(name, now = false) {
    if (name === this.moodName) return;
    this.from = this.mood ? lerpMood(this.mood, this.mood, 0) : MOODS[name];
    this.moodName = name; this.moodT = now ? 1 : 0;
    this.mood = lerpMood(this.from, MOODS[name], this.moodT);
    if (now || !this.scene.environment) this.scene.environment = this.env(name);
    this.applyMood();
  }
  applyMood() {
    const m = this.mood;
    applySky(this.sky, m); sunVector(m, this.sunDir);
    // keep shadows useful even when the visible sun sits on the horizon
    this.lightDir = (this.lightDir || new THREE.Vector3()).copy(this.sunDir); if (this.lightDir.y < 0.36) { this.lightDir.y = 0.36; this.lightDir.normalize(); }
    this.sun.color.copy(m.sunCol); this.sun.intensity = m.sunI;
    this.scene.environmentIntensity = m.env;
    this.fill.color.copy(m.zenith).lerp(m.horizon, 0.5); this.fill.groundColor.copy(m.ground); this.fill.intensity = 0.5 + m.torch * 0.25;
    atmos.uSunDir.value.copy(this.sunDir); atmos.uSunCol.value.copy(m.sunCol).multiplyScalar(m.moon ? 0.3 : 1); atmos.uFogCol.value.copy(m.fog); atmos.uFog.value.x = m.fogD;
    shared.uRim.value.setRGB(...m.rim).multiplyScalar(0.8);
    shared.uKey.value.copy(m.sunCol).lerp(m.horizon, 0.4).multiplyScalar(0.16 + m.torch * 0.05);
    if (this.post) { const P = this.post.params; P.exposure = m.exp; P.tint.set(...m.tint); P.shafts = m.moon ? 0.25 : 0.55; this.post.shaftCol.set(m.sunCol.r, m.sunCol.g, m.sunCol.b); }
    else this.renderer.toneMappingExposure = m.exp * 1.1;
    const amb = 0.25 + m.sunI * 0.12;
    this.fx.dust = [m.fog.r * 0.3 + 0.36 * amb * m.sunCol.r + 0.06, m.fog.g * 0.3 + 0.28 * amb * m.sunCol.g + 0.05, m.fog.b * 0.3 + 0.2 * amb * m.sunCol.b + 0.04];
  }

  resize(w, h) {
    this.w = w; this.h = h;
    let pr = this.fixed ? 1 : Math.min(devicePixelRatio || 1, this.q.pr) * this.scale;
    if (this.q.maxPx && !this.fixed && w * h * pr * pr > this.q.maxPx) pr = Math.sqrt(this.q.maxPx / (w * h));
    const W = Math.max(2, Math.round(w * pr)), H = Math.max(2, Math.round(h * pr));
    this.renderer.setPixelRatio(1); this.renderer.setSize(W, H, false);
    this.post?.setSize(W, H);
    this.camera.aspect = w / h; this.camera.updateProjectionMatrix();
  }

  update(dt, excite = 0.2) {
    this.time += dt; shared.uTime.value = this.time; this.sky.material.uniforms.uTime.value = this.time;
    if (this.moodT < 1) {
      const before = this.moodT; this.moodT = Math.min(1, this.moodT + dt / 5);
      if (before < 0.5 && this.moodT >= 0.5) this.scene.environment = this.env(this.moodName);
      lerpMood(this.from, MOODS[this.moodName], this.moodT * this.moodT * (3 - 2 * this.moodT), this.mood); this.applyMood();
    }
    this.world.update(dt, excite);
    // braziers
    const cp = this.camera.position, torch = this.mood.torch;
    this.fireAcc = (this.fireAcc || 0) + dt * 14;
    const nF = Math.floor(this.fireAcc); this.fireAcc -= nF;
    if (nF > 0) for (const f of this.world.fires) {
      const d = Math.hypot(f.x - cp.x, f.z - cp.z); if (d > 110) continue;
      for (let i = 0; i < Math.min(nF, 3); i++) {
        this.fx.fire(f.x, f.y, f.z, f.s * 1.3, d > 60 ? 0.5 : 1);
        if (Math.random() < 0.12) this.fx.add.add(f.x, f.y + f.s, f.z, (Math.random() - 0.5) * 1.5, 2 + Math.random() * 3, (Math.random() - 0.5) * 1.5, 1.5 + Math.random(), 0.06 * f.s + 0.03, 0.01, 5, 1.5, 0.3, 1, 0, 0.3, -0.5);
        if (f.s > 1 && Math.random() < 0.1) this.fx.alpha.add(f.x, f.y + f.s * 1.8, f.z, 0.6, 2.2, 0.3, 4, f.s * 0.8, f.s * 3.5, 0.1, 0.09, 0.09, 0.22, 1, 0.2, -0.1);
      }
      if (Math.random() < 0.5) this.fx.add.add(f.x, f.y + f.s * 0.6, f.z, 0, 0, 0, 0.25, f.s * 2.6, f.s * 2.8, 1.6, 0.55, 0.15, 0.05 + torch * 0.06, 0);
    }
    // drifting dust and embers in the air
    this.moteAcc = (this.moteAcc || 0) + dt * 30 * this.fx.k;
    while (this.moteAcc > 1) {
      this.moteAcc--;
      const a = Math.random() * 6.283, r = Math.random() * 26, ember = this.moodName === 'ember' || Math.random() < 0.25;
      const x = this.focus.x + Math.cos(a) * r, z = this.focus.z + Math.sin(a) * r, y = 0.3 + Math.random() * 7;
      if (ember) this.fx.add.add(x, y, z, 0.8 + Math.random(), 0.3 + Math.random() * 0.8, 0.3, 4 + Math.random() * 3, 0.035, 0.02, 4, 1.4, 0.3, 0.9, 0);
      else this.fx.add.add(x, y, z, 0.5 + Math.random() * 0.5, (Math.random() - 0.5) * 0.2, 0.2, 5, 0.03, 0.03, 1.0, 0.8, 0.6, 0.35, 0);
    }
    // nearest gate torches get real lights
    if (this.torchLights.length) {
      const order = this.torchSpots.map((p, i) => [p.distanceToSquared(this.focus), i]).sort((a, b) => a[0] - b[0]);
      this.torchLights.forEach((l, i) => { const p = this.torchSpots[order[i][1]]; l.position.copy(p); l.intensity = 22 * torch * (0.85 + 0.15 * Math.sin(this.time * 11 + i * 3) * Math.sin(this.time * 7.3 + i)); });
    }
    this.fx.update(dt, this.camera);
  }

  render() {
    // shadow frustum follows the focus, snapped to texels
    const ext = this.sun.shadow.camera.right || 30, snap = ext * 2 / (this.q.shadow || 1024) * 4;
    const f = this.sun.target.position.set(Math.round(this.focus.x / snap) * snap, 0, Math.round(this.focus.z / snap) * snap);
    this.sun.position.copy(f).addScaledVector(this.lightDir, 100);
    this.sun.target.updateMatrixWorld();
    const cd = this.camera.getWorldDirection(_v); shared.uRimDir.value.set(-cd.x * 0.8 + this.sunDir.x * 0.4, 0.45, -cd.z * 0.8 + this.sunDir.z * 0.4).normalize();
    if (this.post) this.post.render(this.scene, this.camera, this.sunDir, this.time);
    else { this.renderer.setRenderTarget(null); this.renderer.render(this.scene, this.camera); }
  }
  dispose() {
    this.post?.dispose(); for (const k in this.envCache) this.envCache[k].dispose(); this.pmrem.dispose();
    this.scene.traverse(o => { o.geometry?.dispose(); if (o.material) for (const m of [].concat(o.material)) m.dispose(); });
    this.sun.shadow.map?.dispose();
  }
}
const _v = new THREE.Vector3();
