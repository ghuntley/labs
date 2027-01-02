// WebGL context, quality presets, sun shadows and environment lighting.
import * as THREE from './three.js';
import { Post, VOL_LIGHTS } from './post.js';
import { Sky } from './sky.js';
import { U, settings } from './materials.js';
import { cfg } from './assets.js';
import { look } from './actors.js';
import { SKIES } from './baked.js';

// pom: parallax march steps. ao: 1 cheap, 2 full (with contact shadows). gi: bounce samples. vol: volumetric steps. dof: blur taps.
export const QUALITY = {
  min: { name: 'Minimal', scale: 0.5, maxPx: 0.16e6, msaa: 0, bloom: 3, ao: 0, rays: 0, flare: 0, blur: 0, dof: 0, pom: 0, gi: 0, vol: 0, shadow: 0, fx: 0.3, detail: 0, grass: 0, density: 0.3, lights: 0, aniso: 1, fxaa: false, skyBake: 256 },
  low: { name: 'Low', scale: 0.75, maxPx: 0.9e6, msaa: 0, bloom: 4, ao: 1, rays: 0, flare: 0, blur: 0, dof: 6, pom: 6, gi: 0, vol: 6, shadow: 1024, fx: 0.5, detail: 0, grass: 0.35, density: 0.6, lights: 2, aniso: 2, skyBake: 512 },
  medium: { name: 'Medium', scale: 1, maxPx: 1.5e6, msaa: 0, bloom: 5, ao: 2, rays: 1, flare: 0, blur: 0, dof: 8, pom: 10, gi: 6, vol: 10, shadow: 2048, fx: 0.8, detail: 1, grass: 0.7, density: 0.85, lights: 4, aniso: 4, skyBake: 1024 },
  high: { name: 'High', scale: 1, maxPx: 2.4e6, msaa: 4, bloom: 6, ao: 2, rays: 1, flare: 1, blur: 1, dof: 14, pom: 16, gi: 10, vol: 16, shadow: 2048, fx: 1, detail: 1, grass: 1, density: 1, lights: 6, aniso: 8 },
  ultra: { name: 'Ultra', scale: 1.25, maxPx: 4.2e6, msaa: 4, bloom: 6, ao: 2, rays: 1, flare: 1, blur: 1, dof: 20, pom: 24, gi: 14, vol: 24, shadow: 4096, fx: 1.3, detail: 1, grass: 1.5, density: 1.2, lights: 8, aniso: 16 },
};
export const LEVELS = Object.keys(QUALITY);

export function pickQuality(gl) {
  let name = '';
  try { const e = gl.getExtension('WEBGL_debug_renderer_info'); name = String(gl.getParameter(e ? e.UNMASKED_RENDERER_WEBGL : gl.RENDERER)); } catch { /* hidden */ }
  const mobile = matchMedia('(pointer: coarse)').matches || /Android|iPhone|iPad|Mobile/i.test(navigator.userAgent) || (/Macintosh/.test(navigator.userAgent) && navigator.maxTouchPoints > 1);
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
    this.cam = new THREE.PerspectiveCamera(55, 1, 0.1, 9000);
    this.sky = new Sky(); this.scene.add(this.sky.mesh, this.sky.stars);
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
    if (!this.floatOK) for (const t of [this.post.scene, ...this.post.mips, ...(this.post.giRT || []), ...(this.post.volRT || []), this.post.rayRT]) if (t) t.texture.type = THREE.UnsignedByteType;
    cfg.aniso = Math.min(q.aniso, this.r.capabilities.getMaxAnisotropy()); cfg.half = !q.detail; settings.detail = !!q.detail; settings.pom = q.pom; look.detail = !!q.detail;
    this.r.shadowMap.enabled = q.shadow > 0; this.sun.castShadow = q.shadow > 0;
    if (this.sun.shadow.map) { this.sun.shadow.map.dispose(); this.sun.shadow.map = null; }
    this.sun.shadow.mapSize.set(q.shadow || 512, q.shadow || 512);
    for (const l of this.pool) this.scene.remove(l);
    this.pool = Array.from({ length: q.lights }, () => { const l = new THREE.PointLight(0xffffff, 0, 20, 1.6); this.scene.add(l); return l; });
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
    this.sky.stars.material.uniforms.uPx.value = Math.max(0.8, H / 800);
    this.sky.stars.geometry.setDrawRange(0, this.q.detail ? 9000 : 5000);
  }

  // o: sky options plus fog, grade and ambience.
  async setEnv(o) {
    const L = await this.sky.set(o);
    // light the scene from the sky, or from a photographed room
    const holder = new THREE.Scene();
    let restore = null;
    if (o.ibl) { await this.sky.set({ sky: o.ibl, gain: o.iblGain ?? 1, tint: o.iblTint }); restore = true; }
    // painted skies take their reflections from a photographed one of the same colour
    else if (!SKIES[o.sky]) {
      const c = L.hor.clone().lerp(L.zen, 0.4), m = Math.max(c.r, c.g, c.b, 0.02);
      const name = m < 0.12 ? 'night' : c.r > c.b * 1.3 ? 'sunset' : 'overcast', ref = SKIES[name].hor;
      const tint = [c.r / ref[0], c.g / ref[1], c.b / ref[2]].map(v => Math.min(3, v * 0.8 + 0.05));
      await this.sky.set({ sky: name, az: o.az, tint, ground: o.ground, glow: 0, disc: 0 }); restore = true;
    }
    holder.add(this.sky.mesh); this.sky.u.uCapture.value = 1;
    const rt = this.pmrem.fromScene(holder, 0.02, 0.1, 100);
    this.sky.u.uCapture.value = 0; this.scene.add(this.sky.mesh);
    if (restore) await this.sky.set(o);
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
    g.uExp.value = o.exp ?? 1; g.uBloom.value = o.bloom ?? 0.07;
    const v3 = (u, a, d = [1, 1, 1]) => u.value.set(...(a || d));
    v3(g.uShadowTint, o.shade, [0.96, 1, 1.06]); v3(g.uHighTint, o.high, [1.04, 1, 0.96]); v3(g.uGain, o.gainC); v3(g.uLift, o.lift, [0.004, 0.005, 0.008]);
    g.uLook.value.set(o.sat ?? 1.0, o.con ?? 1.05, o.vig ?? 0.4, o.grain ?? 0.022);
    g.uFx2.value.set(o.aber ?? 0.00015, 0, o.streak ?? 0.15, o.flare ?? 0.3);
    this.rayGain = o.rays ?? 0.5;
    this.post.down.uniforms.uThr.value.set(o.thr ?? 1.1, 0.6);
    U.uWet.value = o.wet ?? 0; U.uWind.value = o.wind ?? 1; U.uGlow.value = o.glowK ?? 1; U.uBake.value = o.bake ?? 1; U.uSlice.value.set(0, 0, 0, 0);
    g.uDim.value.set(0, 0, 0, o.white ?? 0); g.uDimC.value.set(o.dimC ?? 0x8060ff);
    U.uLeafTint.value.set(o.leaf ?? 0xffffff);
    U.uSunC.value.copy(L.sun).multiplyScalar(this.sun.intensity);
    const amb = (L.zen.r + L.zen.g + L.zen.b) > 0 ? L.zen.clone().lerp(L.hor, 0.5) : new THREE.Color(0.2, 0.2, 0.25);
    U.uAmb.value.copy(amb).multiplyScalar(o.amb ?? 1);
    this.hemi.color.copy(o.hemiC !== undefined ? new THREE.Color(o.hemiC) : amb); this.hemi.groundColor.set(o.bounce ?? 0x302820); this.hemi.intensity = o.hemi ?? 0.3;
    look.fill.value.copy(amb).lerp(new THREE.Color(1, 1, 1), 0.5).multiplyScalar(o.fill ?? 0.12);
    look.rim.value.copy(L.sun).lerp(amb, 0.4).multiplyScalar(o.rim ?? 0.25);
    // light thrown back up off the ground, and a rim on every form
    const sunL = L.sun.clone().multiplyScalar(Math.min(3.5, this.sun.intensity) * Math.max(0.2, this.sunDir.y));
    const groundC = o.ground !== undefined ? new THREE.Color(...(Array.isArray(o.ground) ? o.ground : new THREE.Color(o.ground).toArray())) : new THREE.Color(o.bounce ?? 0x302820);
    U.uBounce.value.copy(groundC).multiply(sunL.add(amb.clone().multiplyScalar(0.5))).multiplyScalar(o.bounceK ?? 0.5);
    U.uRimC.value.copy(look.rim.value).multiplyScalar(o.rimK ?? 0.6);
    U.uAge.value = o.age ?? 1;
    this.contact = o.contact ?? 0.55;
    this.post.gi.uniforms.uGain.value = o.gi ?? 1.2;
    const vu = this.post.vol.uniforms;
    const air = o.vol ?? (o.noSky ? 0 : o.sky === 'space' || o.sky === 'void' || o.sky === 'starbow' ? 0 : 0.5 + (o.rays ?? 0.5));
    this.volBase = air * 0.0022;
    vu.uVol.value.set(this.volBase, Math.min(90, (o.shadowR ?? 38) * 1.6), o.fogY ?? 0, o.volFall ?? 0.04);
    vu.uVolC.value.copy(L.sun).multiplyScalar(Math.min(3.5, this.sun.intensity));
    this.lampGlow = o.lampGlow ?? 1;
    // keyed against exposure so a face lands near the same brightness in every mood
    this.keyBase = (o.face ?? (o.noSky ? 0.55 : L.power > 2.2 ? 0.25 : 0.4)) / (o.exp ?? 1);
    this.keyCol = (o.noSky ? new THREE.Color(o.sun ?? 0xffffff) : L.sun.clone().lerp(amb.clone().multiplyScalar(1 / Math.max(0.05, amb.r, amb.g, amb.b)), 0.5)).lerp(new THREE.Color(1, 1, 1), 0.45);
    look.key.value.copy(this.keyCol).multiplyScalar(this.keyBase * 0.5);
    // loose props inside a baked room get the same lift as the people holding them
    U.uLoose.value.copy(this.keyCol).multiplyScalar(o.noSky ? this.keyBase * 0.6 : 0);
    // without point lights, interiors lean on ambient light instead
    if (!this.q.lights && (o.noSky || o.ibl)) { this.hemi.intensity += 0.6; this.hemi.groundColor.lerp(this.hemi.color, 0.4); look.fill.value.multiplyScalar(1.6); }
    this.sun.castShadow = this.q.shadow > 0 && !o.noShadow && this.sun.intensity > 0.05;
    this.cam.far = o.far ?? 9000; this.cam.near = o.near ?? 0.1; this.cam.updateProjectionMatrix();
    this.shadowR = o.shadowR ?? 38;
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
    for (const n of near) { if (act.length >= this.pool.length) break; act.push({ ...n.l, k: n.l.flicker ? 0.8 + 0.2 * Math.sin(this.time * 13 + n.l.pos.x) * Math.sin(this.time * 7.3 + n.l.pos.z) : 1 }); }
    this.pool.forEach((p, i) => {
      const a = act[i];
      if (!a) { p.intensity = 0; return; }
      p.position.copy(a.pos); p.color.set(a.color); p.intensity = a.i * a.k; p.distance = a.range;
    });
  }

  render(dt, focus) {
    const { r, cam, sun } = this;
    this.time += dt; U.uTime.value = this.time; U.uFlick.value = 0.93 + 0.05 * Math.sin(this.time * 11) * Math.sin(this.time * 6.7) + 0.03 * Math.sin(this.time * 23); this.sky.u.uTime.value = this.time;
    cam.updateMatrixWorld();
    focus ||= cam.position;
    if (this.q.shadow && sun.castShadow) {
      const R = this.shadowR, sc = sun.shadow.camera;
      if (sc.right !== R) { sc.left = sc.bottom = -R; sc.right = sc.top = R; sc.near = 1; sc.far = R * 6; sc.updateProjectionMatrix(); sun.shadow.bias = -0.0004; sun.shadow.normalBias = R / 900; }
      // snap to texels to stop shimmering
      cam.getWorldDirection(fwd); fwd.y = 0; fwd.normalize();
      tmp.copy(focus).addScaledVector(fwd, R * 0.35);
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
    const vis = this.sky.mesh.visible && this.sun.intensity > 0.3 && facing > 0 && this.sky.u.uSunP.value.z > 0.05 ? 1 - THREE.MathUtils.smoothstep(edge, 0.9, 1.5) : 0;
    g.uSun.value.set(tmp.x * 0.5 + 0.5, tmp.y * 0.5 + 0.5, vis, this.rayGain);
    g.uTime.value = this.time;
    const lit = sun.castShadow && this.q.shadow > 0;
    this.post.ao.uniforms.uL.value.set(U.uSunV.value.x, U.uSunV.value.y, U.uSunV.value.z, lit ? this.contact * Math.min(1, sun.intensity / 1.5) : 0);
    this.before?.(r);
    r.autoClear = true; r.setRenderTarget(this.post.scene); r.setClearColor(this.clear || 0, 1);
    r.render(this.scene, cam);
    if (this.post.volRT) {
      const vu = this.post.vol.uniforms;
      this.volBase ??= vu.uVol.value.x;
      vu.uVol.value.x = lit && sun.shadow.map ? this.volBase : 0;
      if (vu.uVol.value.x > 0) { vu.tShadow.value = sun.shadow.map.texture; vu.uShadowM.value = sun.shadow.matrix; vu.uSunW.value.copy(this.sunDir); }
      else vu.tShadow.value = null;
      for (let i = 0; i < VOL_LIGHTS; i++) {
        const l = this.pool[i];
        if (l && l.intensity > 0) { vu.uLP.value[i].set(l.position.x, l.position.y, l.position.z, l.distance); vu.uLC.value[i].copy(l.color).multiplyScalar(Math.min(l.intensity, 60) * 0.03 * this.lampGlow); }
        else vu.uLP.value[i].w = 0;
      }
    }
    this.post.render(cam);
  }
}
