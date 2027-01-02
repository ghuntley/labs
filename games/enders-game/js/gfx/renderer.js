// WebGL context, quality presets, sun shadows and environment lighting (adapted from Hyperion).
import * as THREE from './three.js';
import { Post } from './post.js';
import { Sky } from './sky.js';
import { U, settings, noiseTexture } from './materials.js';
import { cfg } from './assets.js';
import { look } from './actors.js';

export const QUALITY = {
  min: { name: 'Minimal', scale: 0.5, maxPx: 0.16e6, msaa: 0, bloom: 0, ao: 0, gi: 0, vol: 0, pom: 0, rays: 0, flare: 0, blur: 0, dof: 0, shadow: 0, fx: 0.3, detail: 0, grass: 0, density: 0.3, lights: 0, aniso: 1, fxaa: false, skyBake: 256 },
  low: { name: 'Low', scale: 0.75, maxPx: 0.9e6, msaa: 0, bloom: 4, ao: 0, gi: 0, vol: 0, pom: 1, rays: 0, flare: 0, blur: 0, dof: 0, shadow: 1024, fx: 0.5, detail: 1, half: 1, grass: 0.35, density: 0.6, lights: 2, aniso: 2, skyBake: 512 },
  medium: { name: 'Medium', scale: 1, maxPx: 1.5e6, msaa: 0, bloom: 5, ao: 1, gi: 0, vol: 10, pom: 2, rays: 1, flare: 0, blur: 0, dof: 1, shadow: 2048, fx: 0.8, detail: 1, grass: 0.7, density: 0.85, lights: 4, aniso: 4, skyBake: 1024 },
  high: { name: 'High', scale: 1, maxPx: 2.4e6, msaa: 4, bloom: 6, ao: 1, gi: 1, vol: 16, pom: 3, rays: 1, flare: 1, blur: 1, dof: 2, shadow: 2048, fx: 1, detail: 1, grass: 1, density: 1, lights: 6, aniso: 8 },
  ultra: { name: 'Ultra', scale: 1.25, maxPx: 4.2e6, msaa: 4, bloom: 6, ao: 1, gi: 1, vol: 24, pom: 3, rays: 1, flare: 1, blur: 1, dof: 2, shadow: 4096, fx: 1.3, detail: 1, grass: 1.5, density: 1.2, lights: 8, aniso: 16 },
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

const tmp = new THREE.Vector3(), fwd = new THREE.Vector3();

export class Renderer {
  constructor(canvas, level) {
    this.canvas = canvas;
    const r = this.r = new THREE.WebGLRenderer({ canvas, antialias: false, alpha: false, stencil: false, powerPreference: 'high-performance' });
    r.setPixelRatio(1); r.toneMapping = THREE.NoToneMapping; r.shadowMap.type = THREE.PCFSoftShadowMap;
    this.gl = r.getContext();
    this.floatOK = r.extensions.has('EXT_color_buffer_float') || r.extensions.has('EXT_color_buffer_half_float');
    this.auto = pickQuality(this.gl);
    this.scene = new THREE.Scene();
    this.cam = new THREE.PerspectiveCamera(55, 1, 0.1, 6000);
    this.sky = new Sky(); this.scene.add(this.sky.mesh);
    this.sun = new THREE.DirectionalLight(0xffffff, 3); this.scene.add(this.sun, this.sun.target);
    this.hemi = new THREE.HemisphereLight(0xffffff, 0x000000, 0); this.scene.add(this.hemi);
    this.sunDir = new THREE.Vector3(0, 1, 0);
    this.pmrem = new THREE.PMREMGenerator(r);
    this.lights = []; this.pool = [];
    this.dyn = 1; this.shadowR = 40; this.time = 0;
    this.setQuality(QUALITY[level] ? level : this.auto);
  }

  setQuality(level) {
    this.level = level; const q = this.q = { ...QUALITY[level] };
    this.post?.dispose();
    this.post = new Post(this.r, q);
    if (!this.floatOK) for (const t of [this.post.scene, ...this.post.mips, this.post.rayRT, ...(this.post.giRT || []), ...(this.post.volRT || [])]) if (t) t.texture.type = THREE.UnsignedByteType;
    cfg.aniso = Math.min(q.aniso, this.r.capabilities.getMaxAnisotropy()); cfg.half = !q.detail || !!q.half; settings.detail = !!q.detail; settings.pom = q.pom;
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

  // o: sky options plus fog, grade and ambience.
  async setEnv(o) {
    const L = await this.sky.set(o);
    // light the scene from the sky
    const holder = new THREE.Scene();
    holder.add(this.sky.mesh); this.sky.u.uCapture.value = 1;
    const rt = this.pmrem.fromScene(holder, 0.02, 0.1, 100);
    this.sky.u.uCapture.value = 0; this.scene.add(this.sky.mesh);
    this.envRT?.dispose(); this.envRT = rt;
    this.scene.environment = rt.texture;
    this.scene.environmentIntensity = o.amb ?? 1;
    this.env = { o, L };
    this.applyLook(this.env);
    this.bakeSky();
    return L;
  }

  bakeSky() { this.sky.bake(this.r, this.sky.mesh.visible && this.floatOK ? this.q.skyBake || 0 : 0); }

  applyLook({ o, L }) {
    this.sunDir.copy(L.dir);
    this.sun.color.copy(L.sun); this.sun.intensity = L.power * (o.sunK ?? 1);
    this.sunBase = this.sun.intensity;
    const g = this.post.grade;
    const fogC = o.fog !== undefined ? new THREE.Color(o.fog) : L.hor.clone();
    if (o.fogK) fogC.multiplyScalar(o.fogK);
    g.uFog.value.set(fogC.r, fogC.g, fogC.b, o.dens ?? 0.004);
    const fs = L.sun.clone().multiplyScalar((o.fogSun ?? 0.5) * Math.min(1, L.power / 2));
    g.uFogSun.value.set(fs.r, fs.g, fs.b, o.fall ?? 0.02);
    g.uFogP.value.set(o.fogY ?? 0, o.fogMax ?? 0.96, o.fogStart ?? 0, o.fogSky ?? 1500);
    g.uSunD.value.copy(this.sky.u.uSunDir.value);
    g.uSunCol.value.copy(L.sun);
    g.uExp.value = o.exp ?? 1; g.uBloom.value = (o.bloom ?? 0.07) * 0.85; g.uGI.value = o.gi ?? 0.6;
    const v3 = (u, a, d = [1, 1, 1]) => u.value.set(...(a || d));
    v3(g.uShadowTint, o.shade, [0.96, 1, 1.06]); v3(g.uHighTint, o.high, [1.04, 1, 0.96]); v3(g.uGain, o.gainC); v3(g.uLift, o.lift, [0.004, 0.005, 0.008]);
    g.uLook.value.set(o.sat ?? 1.05, o.con ?? 1.06, o.vig ?? 0.4, 0.025);
    g.uFx2.value.set(0.0002, 0, o.streak ?? 0.15, o.flare ?? 0.4);
    this.rayGain = o.rays ?? 0.5;
    this.post.down.uniforms.uThr.value.set(o.thr ?? 1.1, 0.6);
    U.uWet.value = o.wet ?? 0; U.uRain.value = o.storm ? 1 : 0; this.sun.shadow.intensity = o.shadowK ?? 1; U.uWind.value = o.wind ?? 1; U.uGlow.value = o.glowK ?? 1; U.uLamp.value = o.lamp ?? 1; U.uPane.value.set(o.pane ?? 0x8090b0).multiplyScalar(o.paneK ?? 1);
    U.uLeafTint.value.set(o.leaf ?? 0xffffff);
    U.uSunC.value.copy(L.sun).multiplyScalar(this.sun.intensity);
    const amb = (L.zen.r + L.zen.g + L.zen.b) > 0 ? L.zen.clone().lerp(L.hor, 0.5) : new THREE.Color(0.2, 0.2, 0.25);
    this.hemi.color.copy(o.hemiC !== undefined ? new THREE.Color(o.hemiC) : amb); this.hemi.groundColor.set(o.bounce ?? 0x302820); this.hemi.intensity = o.hemi ?? 0.3;
    look.fill.value.copy(amb).lerp(new THREE.Color(1, 1, 1), 0.5).multiplyScalar(o.fill ?? 0.12);
    look.rim.value.copy(L.sun).lerp(amb, 0.4).multiplyScalar(o.rim ?? 0.25);
    // without point lights, interiors lean on ambient light instead
    if (this.q.lights < 2 && o.noSky) { this.hemi.intensity += 0.9; this.hemi.groundColor.lerp(this.hemi.color, 0.4); look.fill.value.multiplyScalar(1.4); }
    // light thrown back up from the ground, coloured by it
    const ground = new THREE.Color(o.bounce ?? 0x403830);
    U.uBounce.value.copy(ground).multiply(L.sun).multiplyScalar(this.sun.intensity * Math.max(0.2, this.sunDir.y) * (o.bounceK ?? 1.6)).add(ground.clone().multiply(amb).multiplyScalar(0.6));
    U.uRimW.value.copy(L.sun).lerp(amb, 0.5).multiplyScalar((o.rim ?? 0.25) * (o.rimW ?? 0.12));
    U.uAge.value.set(o.age ?? 0.5, o.moss ?? 0, o.floorY ?? 0, o.grime ?? (o.noSky ? 1 : 0.5));
    look.sun.value.copy(L.sun).multiplyScalar(this.sun.intensity);
    const vu = this.post.vol.uniforms;
    vu.uKeyC.value.copy(L.sun).multiplyScalar(Math.min(this.sun.intensity, 3));
    this.volK = this.q.shadow ? o.vol ?? (o.noSky ? 0 : 0.004) : 0;
    vu.uVol.value.set(this.volK, o.volReach ?? Math.min(80, (o.shadowR ?? 30) * 2.2), (o.haze ?? (o.noSky ? 0.012 : 0.004)) * 0.12, 0);
    this.post.ao.uniforms.uKey.value.w = this.sun.intensity > 0.2 ? (o.contact ?? 0.55) * (o.shadowK ?? 1) : 0;
    this.shadowR = o.shadowR ?? 30; this.centred = !!o.centred;
    this.sky.mesh.visible = !o.noSky;
    this.clear = new THREE.Color(o.noSky ? (o.fog ?? 0) : 0);
  }

  // Static point lights are virtual; the nearest few get real lights.
  setLights(list) { this.lights = list; }
  flashLight(pos, color, intensity, range = 14, life = 0.12) {
    if (!this.pool.length) return;
    this.flashes ||= [];
    if (this.flashes.length > 3) this.flashes.shift();
    this.flashes.push({ pos: pos.clone(), color: new THREE.Color(color), i: intensity, range, life, max: life });
  }

  updateLights(dt, focus) {
    if (!this.pool.length) return;
    const act = [];
    if (this.flashes) { for (const f of this.flashes) { f.life -= dt; if (f.life > 0) act.push({ ...f, k: f.life / f.max }); } this.flashes = this.flashes.filter(f => f.life > 0); }
    const near = this.lights.map(l => ({ l, d: l.pos.distanceToSquared(focus) })).sort((a, b) => a.d - b.d);
    for (const n of near) { if (act.length >= this.pool.length) break; act.push({ ...n.l, k: (n.l.k ?? 1) * (n.l.flicker ? 0.8 + 0.2 * Math.sin(this.time * 13 + n.l.pos.x) * Math.sin(this.time * 7.3 + n.l.pos.z) : n.l.pulse ? 0.35 + 0.9 * (this.pulse ?? 0.5) : 1) }); }
    this.pool.forEach((p, i) => {
      const a = act[i];
      if (!a) { p.intensity = 0; return; }
      p.position.copy(a.pos); p.color.set(a.color); p.intensity = a.i * a.k; p.distance = a.range;
    });
  }

  render(dt, focus) {
    const { r, cam, sun } = this;
    this.time += dt; U.uTime.value = this.time; this.sky.u.uTime.value = this.time;
    cam.updateMatrixWorld();
    focus ||= cam.position;
    if (this.q.shadow) {
      const R = this.shadowR, sc = sun.shadow.camera;
      if (sc.right !== R) { sc.left = sc.bottom = -R; sc.right = sc.top = R; sc.near = 1; sc.far = R * 6; sc.updateProjectionMatrix(); sun.shadow.bias = -0.0004; sun.shadow.normalBias = R / 900; }
      // snap to texels to stop shimmering
      cam.getWorldDirection(fwd); fwd.y = 0; fwd.normalize();
      tmp.copy(focus).addScaledVector(fwd, this.centred ? 0 : R * 0.35);
      const tx = (R * 2) / this.q.shadow;
      tmp.x = Math.round(tmp.x / tx) * tx; tmp.z = Math.round(tmp.z / tx) * tx;
      sun.target.position.copy(tmp); sun.position.copy(tmp).addScaledVector(this.sunDir, R * 3);
    } else { sun.target.position.copy(focus); sun.position.copy(focus).addScaledVector(this.sunDir, 100); }
    sun.target.updateMatrixWorld();
    this.updateLights(dt, focus);
    U.uSunV.value.copy(this.sunDir).transformDirection(cam.matrixWorldInverse);
    const g = this.post.grade;
    g.uCamW.value.copy(cam.matrixWorld); g.uCamP.value.copy(cam.position);
    const sd = this.sky.u.uSunDir.value;
    tmp.copy(sd).multiplyScalar(1000).add(cam.position).project(cam);
    const facing = cam.getWorldDirection(fwd).dot(sd), edge = Math.max(Math.abs(tmp.x), Math.abs(tmp.y));
    const vis = this.sky.mesh.visible && this.sun.intensity > 0.3 && facing > 0 ? 1 - THREE.MathUtils.smoothstep(edge, 0.9, 1.5) : 0;
    g.uSun.value.set(tmp.x * 0.5 + 0.5, tmp.y * 0.5 + 0.5, vis, this.rayGain);
    g.uTime.value = this.time;
    const k = this.post.ao.uniforms.uKey.value, kw = k.w; k.set(U.uSunV.value.x, U.uSunV.value.y, U.uSunV.value.z, kw);
    r.autoClear = true; r.setRenderTarget(this.post.scene); r.setClearColor(this.clear || 0, 1);
    r.render(this.scene, cam);
    if (this.post.volRT) {
      const vu = this.post.vol.uniforms;
      vu.uCamW.value.copy(cam.matrixWorld); vu.uCamP.value.copy(cam.position); vu.uSunD.value.copy(this.sunDir); vu.tNoise.value = noiseTexture(); vu.uVol.value.w = this.time;
      if (sun.shadow.map) { vu.tSh.value = sun.shadow.map.texture; vu.uShM.value.copy(sun.shadow.matrix); vu.uVol.value.x = this.volK; } else vu.uVol.value.x = 0;
      for (let i = 0; i < 6; i++) {
        const l = this.pool[i];
        if (l && l.intensity > 0) { vu.uLP.value[i].set(l.position.x, l.position.y, l.position.z, l.distance); vu.uLC.value[i].copy(l.color).multiplyScalar(l.intensity); }
        else vu.uLP.value[i].w = 0;
      }
    }
    this.post.render(cam);
  }
}
