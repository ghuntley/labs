// WebGL context, quality presets, sun shadows and HDRI environment lighting.
import * as THREE from './three.js';
import { Post } from './post.js';
import { Sky } from './sky.js';
import { U, settings, POM, noiseTexture, upgrade, refreshRelief } from './materials.js';
import { cfg, tex } from './assets.js';
import { PROBES } from './probes.js';
import { look } from './actors.js';
import { ENVS } from './env.js';

export const QUALITY = {
  min: { name: 'Minimal', scale: 0.5, maxPx: 0.16e6, msaa: 0, bloom: 0, ao: 0, rays: 0, flare: 0, blur: 0, shadow: 0, fx: 0.3, detail: 0, pom: [0, 0, 0], density: 0.35, lights: 0, aniso: 1, fxaa: false, skyBake: 256 },
  low: { name: 'Low', scale: 0.75, maxPx: 0.9e6, msaa: 0, bloom: 4, ao: 0, rays: 0, flare: 0, blur: 0, shadow: 1024, fx: 0.5, detail: 1, pom: [0, 0, 0], density: 0.6, lights: 2, aniso: 2, skyBake: 512 },
  medium: { name: 'Medium', scale: 1, maxPx: 1.5e6, msaa: 0, bloom: 5, ao: 1, rays: 1, flare: 0, blur: 0, dof: 1, shadow: 2048, fx: 0.8, detail: 1, pom: [14, 60, 0], density: 0.85, lights: 4, aniso: 4, skyBake: 1024 },
  high: { name: 'High', scale: 1, maxPx: 2.4e6, msaa: 4, bloom: 6, ao: 1, rays: 1, flare: 1, blur: 1, gi: 1, dof: 1, vol: 1, shadow: 2048, fx: 1, detail: 1, pom: [24, 110, 1], density: 1, lights: 6, aniso: 8, skyBake: 1536 },
  ultra: { name: 'Ultra', scale: 1.25, maxPx: 4.2e6, msaa: 4, bloom: 6, ao: 1, rays: 1, flare: 1, blur: 1, gi: 1, dof: 1, vol: 1, shadow: 4096, fx: 1.3, detail: 1, pom: [36, 180, 1], density: 1.3, lights: 8, aniso: 16, skyBake: 2048 },
};
export const LEVELS = Object.keys(QUALITY);

export function pickQuality(gl) {
  let name = '';
  try { const e = gl.getExtension('WEBGL_debug_renderer_info'); name = String(gl.getParameter(e ? e.UNMASKED_RENDERER_WEBGL : gl.RENDERER)); } catch { /* hidden */ }
  const mobile = matchMedia('(pointer: coarse)').matches || /Android|iPhone|iPad|Mobile/i.test(navigator.userAgent);
  if (/swiftshader|llvmpipe|softpipe|software|basic render/i.test(name)) return 'min';
  if (mobile) return /Apple|Adreno.*(7[3-9]|8)\d\d|Mali-G7[12]|Immortalis/i.test(name) ? 'medium' : 'low';
  if (/Intel(?!.*Arc)|Mali|Adreno|PowerVR/i.test(name)) return 'medium';
  return 'high';
}
const PROBE_FOR = { gold: 'gold', dawn: 'gold', ember: 'gold', dry: 'gold', dusk: 'dusk', night: 'night', storm: 'storm', cabin: 'hangar', burn: 'hangar', space: 'hangar' };
const isMobile = () => matchMedia('(pointer: coarse)').matches || /Android|iPhone|iPad|Mobile/i.test(navigator.userAgent);
const tmp = new THREE.Vector3(), fwd = new THREE.Vector3();

export class Renderer {
  constructor(canvas, level, relief = 'auto') {
    this.relief = relief;
    this.canvas = canvas;
    const r = this.r = new THREE.WebGLRenderer({ canvas, antialias: false, alpha: false, stencil: false, powerPreference: 'high-performance', preserveDrawingBuffer: !!window.__keep });
    r.setPixelRatio(1); r.toneMapping = THREE.NoToneMapping; r.shadowMap.type = THREE.PCFSoftShadowMap;
    this.gl = r.getContext();
    this.floatOK = r.extensions.has('EXT_color_buffer_float') || r.extensions.has('EXT_color_buffer_half_float');
    this.auto = pickQuality(this.gl);
    this.scene = new THREE.Scene();
    this.cam = new THREE.PerspectiveCamera(70, 1, 0.12, 9000); this.scene.add(this.cam);
    this.sky = new Sky(); this.scene.add(this.sky.mesh);
    this.sun = new THREE.DirectionalLight(0xffffff, 3); this.scene.add(this.sun, this.sun.target);
    this.hemi = new THREE.HemisphereLight(0xffffff, 0x000000, 0); this.scene.add(this.hemi);
    this.sunDir = new THREE.Vector3(0, 1, 0);
    this.pmrem = new THREE.PMREMGenerator(r);
    this.lights = []; this.pool = []; this.flashes = [];
    this.dyn = 1; this.shadowR = 70; this.time = 0;
    this.setQuality(QUALITY[level] ? level : this.auto);
  }

  setQuality(level) {
    this.level = level; const q = this.q = { ...QUALITY[level] };
    if (isMobile() && q.density > 0.6) Object.assign(q, { density: Math.min(q.density, 0.65), shadow: Math.min(q.shadow, 1024), lights: Math.min(q.lights, 3), maxPx: Math.min(q.maxPx, 1.1e6), skyBake: Math.min(q.skyBake, 768) });
    this.post?.dispose();
    this.post = new Post(this.r, q);
    if (!this.floatOK) for (const t of [this.post.scene, ...this.post.mips, ...(this.post.giRT || []), this.post.rayRT]) if (t) t.texture.type = THREE.UnsignedByteType;
    cfg.aniso = Math.min(q.aniso, this.r.capabilities.getMaxAnisotropy()); cfg.half = q.density < 0.7; settings.detail = !!q.detail;
    // Relief mapping costs fill rate. Phones get a short, cheap march, or none on the lower levels.
    const relief = this.relief === 'on' ? (q.pom[0] ? q.pom : [12, 50, 0]) : this.relief === 'off' ? [0, 0, 0] : isMobile() ? (q.pom[0] ? [8, 30, 0] : [0, 0, 0]) : q.pom;
    upgrade(); refreshRelief();
    settings.pom = q.detail ? relief[0] : 0; POM.value.set(0, relief[0], relief[1], relief[2]);
    this.r.shadowMap.enabled = q.shadow > 0; this.sun.castShadow = q.shadow > 0;
    if (this.sun.shadow.map) { this.sun.shadow.map.dispose(); this.sun.shadow.map = null; }
    this.sun.shadow.mapSize.set(q.shadow || 512, q.shadow || 512);
    for (const l of this.pool) this.scene.remove(l);
    this.pool = Array.from({ length: q.lights }, () => { const l = new THREE.PointLight(0xffffff, 0, 20, 1.5); this.scene.add(l); return l; });
    this.scene.traverse(o => { if (o.material) [].concat(o.material).forEach(m => { m.needsUpdate = true; }); });
    if (this.env) { this.applyLook(this.env); this.bakeSky(); }
    this.dyn = 1; this.w = 0;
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
    this.cam.aspect = w / h; this.cam.updateProjectionMatrix();
  }

  async setEnv(name, over) {
    const o = { ...(ENVS[name] || ENVS.day), ...over };
    const key = name + JSON.stringify(over || {});
    if (this.envKey === key) return o;
    this.envKey = key;
    this.sky.mesh.material = this.sky.mat;
    const L = await this.sky.set(o);
    const holder = new THREE.Scene();
    holder.add(this.sky.mesh); this.sky.u.uCapture.value = 1;
    const probe = await this.probe(name, o, L); if (probe) holder.add(probe);
    const rt = this.pmrem.fromScene(holder, 0.02, 0.1, 100);
    this.sky.u.uCapture.value = 0; this.scene.add(this.sky.mesh); probe?.material.dispose();
    this.envRT?.dispose(); this.envRT = rt;
    this.scene.environment = rt.texture;
    this.scene.environmentIntensity = o.amb ?? 1;
    this.env = { o, L };
    this.applyLook(this.env); this.bakeSky();
    return o;
  }
  /** A photographed HDRI laid over the sky for image-based light, turned so its sun meets ours. */
  async probe(name, o, L) {
    const k = o.hdri || PROBE_FOR[name] || (o.mode === 'in' ? 'woods' : o.mode === 'out' ? 'night' : 'day');
    if (!k) return null;
    let t; try { t = await tex(`tex/hdri_${k}.webp`, { srgb: false, clampV: true }); } catch { return null; }
    // three's equirect convention: u = atan(z, x)/2pi + .5
    const turn = (Math.atan2(L.dir.z, L.dir.x) / (Math.PI * 2) + 0.5) - PROBES[k];
    const tint = L.haze.clone().lerp(L.sun, 0.5); const m = Math.max(tint.r, tint.g, tint.b, 1e-3); tint.multiplyScalar(1 / m);
    const gain = o.hdriGain ?? (o.mode === 'in' ? 0.5 : o.mode === 'out' ? 0.25 : Math.min(1.5, 0.25 + (L.haze.r + L.haze.g + L.haze.b) * 0.8));
    const mat = new THREE.ShaderMaterial({ side: THREE.BackSide, transparent: true, depthTest: false, depthWrite: false,
      uniforms: { tP: { value: t }, uTurn: { value: turn }, uTint: { value: tint.lerp(new THREE.Color(1, 1, 1), 0.5).multiplyScalar(gain) }, uMix: { value: o.mode === 'in' || name === 'cabin' ? 0.85 : 0.55 } },
      vertexShader: 'varying vec3 vD; void main(){ vD=position; gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.); }',
      fragmentShader: 'uniform sampler2D tP; uniform float uTurn,uMix; uniform vec3 uTint; varying vec3 vD; void main(){ vec3 d=normalize(vD); vec2 uv=vec2(atan(d.z,d.x)/6.28318+.5-uTurn, asin(clamp(d.y,-1.,1.))/3.14159+.5); vec3 c=texture2D(tP,uv).rgb; gl_FragColor=vec4(c*c*8.*uTint,uMix); }' });
    const mesh = new THREE.Mesh(this.sky.mesh.geometry, mat); mesh.renderOrder = 2000; mesh.frustumCulled = false;
    return mesh;
  }
  bakeSky() { this.sky.bake(this.r, this.floatOK ? this.q.skyBake : 0); }

  applyLook({ o, L }) {
    this.sunDir.copy(L.dir);
    this.sun.color.copy(L.sun); this.sun.intensity = this.sunBase = L.power;
    this.sun.castShadow = this.q.shadow > 0 && o.shadow !== 0;
    const g = this.post.grade;
    g.uFog.value.set(L.haze.r, L.haze.g, L.haze.b, o.dens ?? 0.001);
    g.uFog2.value.copy(L.deep).lerp(L.haze, 0.25);
    const fs = this.sky.u.uSunCol.value;
    g.uFogSun.value.set(fs.r, fs.g, fs.b, 0);
    g.uFogP.value.set(o.mode === 'sky' ? 1 : 0, 0.97, o.mode === 'in' ? 5 : 20, 0);
    this.fogBase = o.dens ?? 0.001;
    g.uSunD.value.copy(L.dir); g.uSunCol.value.copy(L.sun);
    g.uExp.value = o.exp ?? 1; g.uBloom.value = o.bloom ?? 0.05;
    g.uShadowTint.value.set(0.96, 1, 1.06); g.uHighTint.value.set(1.04, 1, 0.96); g.uLift.value.set(0.004, 0.005, 0.008);
    g.uLook.value.set(o.sat ?? 1.04, o.con ?? 1.06, 0.4, 0.015);
    g.uFx2.value.set(0.0002, 0, 0.15, 0.5);
    this.rayGain = o.mode === 'sky' ? 0.6 : 0;
    this.post.down.uniforms.uThr.value.set(1.1, 0.6);
    U.uWind.value = o.wind ?? 1;
    U.uSunC.value.copy(L.sun).multiplyScalar(L.power);
    const amb = L.deep.clone().lerp(L.haze, 0.5);
    this.hemi.color.copy(amb); this.hemi.groundColor.copy(amb).multiplyScalar(0.6); this.hemi.intensity = o.hemi ?? 0.4;
    look.fill.value.copy(amb).lerp(new THREE.Color(1, 1, 1), 0.5).multiplyScalar(o.fill ?? 0.15);
    look.rim.value.copy(L.sun).lerp(amb, 0.4).multiplyScalar(0.3);
    // sunlight returned by bark and foliage
    U.uBounce.value.copy(L.sun).multiply(new THREE.Color(o.bounce ?? (o.mode === 'in' ? 0x90a060 : o.mode === 'out' ? 0x6070a0 : 0xb09060))).multiplyScalar(L.power * 0.09);
    U.uRimC.value.copy(L.sun).lerp(amb, 0.5).multiplyScalar(0.25 * Math.min(1, L.power / 2));
  }

  flashLight(pos, color, intensity, range = 30, life = 0.15) {
    if (!this.pool.length) return;
    if (this.flashes.length > 3) this.flashes.shift();
    this.flashes.push({ pos: pos.clone(), color: new THREE.Color(color), i: intensity, range, life, max: life });
  }
  updateLights(dt, focus) {
    if (!this.pool.length) return;
    const act = [];
    for (const f of this.flashes) { f.life -= dt; if (f.life > 0) act.push({ ...f, k: f.life / f.max }); }
    this.flashes = this.flashes.filter(f => f.life > 0);
    const near = this.lights.map(l => ({ l, d: l.pos.distanceToSquared(focus) })).sort((a, b) => a.d - b.d);
    for (const n of near) { if (act.length >= this.pool.length) break; act.push({ ...n.l, k: n.l.flicker ? 0.8 + 0.2 * Math.sin(this.time * 13 + n.l.pos.x) * Math.sin(this.time * 7.3) : 1 }); }
    this.pool.forEach((p, i) => {
      const a = act[i];
      if (!a) { p.intensity = 0; return; }
      p.position.copy(a.pos); p.color.set(a.color); p.intensity = a.i * a.k; p.distance = a.range;
    });
  }

  render(dt) {
    const { r, cam, sun } = this;
    this.time += dt; U.uTime.value = this.time;
    cam.updateMatrixWorld();
    cam.getWorldDirection(fwd);
    if (sun.castShadow) {
      const R = this.shadowR, sc = sun.shadow.camera;
      if (sc.right !== R) { sc.left = sc.bottom = -R; sc.right = sc.top = R; sc.near = 1; sc.far = R * 8; sc.updateProjectionMatrix(); sun.shadow.bias = -0.0005; sun.shadow.normalBias = R / 700; }
      if (this.shadowAt) tmp.copy(this.shadowAt); else tmp.copy(cam.position).addScaledVector(fwd, R * 0.5);
      const tx = (R * 2) / this.q.shadow * 4;
      tmp.set(Math.round(tmp.x / tx) * tx, Math.round(tmp.y / tx) * tx, Math.round(tmp.z / tx) * tx);
      sun.target.position.copy(tmp); sun.position.copy(tmp).addScaledVector(this.sunDir, R * 4);
    } else { sun.target.position.copy(cam.position); sun.position.copy(cam.position).addScaledVector(this.sunDir, 100); }
    sun.target.updateMatrixWorld();
    this.updateLights(dt, cam.position);
    U.uSunV.value.copy(this.sunDir).transformDirection(cam.matrixWorldInverse);
    const g = this.post.grade;
    g.uCamW.value.copy(cam.matrixWorld); g.uCamP.value.copy(cam.position);
    tmp.copy(this.sunDir).multiplyScalar(1000).add(cam.position).project(cam);
    const facing = fwd.dot(this.sunDir), edge = Math.max(Math.abs(tmp.x), Math.abs(tmp.y));
    const vis = this.env?.o.mode !== 'in' && this.sun.intensity > 1.5 && facing > 0 ? 1 - THREE.MathUtils.smoothstep(edge, 0.9, 1.5) : 0;
    g.uSun.value.set(tmp.x * 0.5 + 0.5, tmp.y * 0.5 + 0.5, vis, this.rayGain);
    g.uTime.value = this.time;
    const o = this.env?.o;
    this.post.vol = this.q.vol && o?.vol !== 0 && sun.castShadow && sun.shadow.map && o?.mode === 'sky' ? { map: sun.shadow.map.texture, matrix: sun.shadow.matrix, k: (o.vol ?? 0.0035) * sun.intensity * 0.4, reach: this.shadowR * 2.2, noise: noiseTexture() } : null;
    r.autoClear = true; r.setRenderTarget(this.post.scene); r.setClearColor(0, 1);
    r.render(this.scene, cam);
    this.post.render(cam);
  }
}
