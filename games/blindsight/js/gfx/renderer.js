// WebGL context, quality presets, sun shadows and environment lighting (adapted from Hyperion).
import * as THREE from './three.js';
import { Post, MAX_GLOWS, MAX_SHAFTS } from './post.js';
import { Sky } from './sky.js';
import { U, settings, setRelief } from './materials.js';
import { cfg } from './assets.js';
import { look } from './actors.js';
import { hub, reg, setTier, guard } from './core/hub.js';
import { FRAME } from './light/tuning.js';

export const QUALITY = {
  min: { name: 'Minimal', scale: 0.5, maxPx: 0.16e6, msaa: 0, bloom: 0, ao: 0, rays: 0, flare: 0, blur: 0, dof: 0, shadow: 0, fx: 0.3, detail: 0, grass: 0, density: 0.3, lights: 0, aniso: 1, fxaa: false, skyBake: 256, relief: 0 },
  low: { name: 'Low', scale: 0.75, maxPx: 0.9e6, msaa: 0, bloom: 4, ao: 0, rays: 0, flare: 0, blur: 0, dof: 0, shadow: 1024, fx: 0.5, detail: 0, grass: 0.35, density: 0.6, lights: 2, aniso: 2, skyBake: 512, relief: 1 },
  medium: { name: 'Medium', scale: 1, maxPx: 1.5e6, msaa: 0, taa: 1, bloom: 5, ao: 1, rays: 1, flare: 0, blur: 0, dof: 1, shadow: 2048, fx: 0.8, detail: 1, grass: 0.7, density: 0.85, lights: 4, aniso: 4, skyBake: 1024, relief: 2 },
  high: { name: 'High', scale: 1, maxPx: 2.4e6, msaa: 0, taa: 1, bloom: 6, ao: 2, rays: 2, flare: 1, blur: 1, dof: 2, shadow: 2048, fx: 1, detail: 1, grass: 1, density: 1, lights: 6, aniso: 8, relief: 3 },
  ultra: { name: 'Ultra', scale: 1.25, maxPx: 4.2e6, msaa: 0, taa: 1, bloom: 6, ao: 2, rays: 2, flare: 1, blur: 1, dof: 2, shadow: 4096, fx: 1.3, detail: 1, grass: 1.5, density: 1.2, lights: 8, aniso: 16, relief: 4 },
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

// The one place a renderer is made. Async so that another backend can take its place.
export async function createRenderer(canvas, level) { return new Renderer(canvas, level); }

export class Renderer {
  constructor(canvas, level) {
    this.canvas = canvas;
    const r = this.r = new THREE.WebGLRenderer({ canvas, antialias: false, alpha: false, stencil: false, powerPreference: 'high-performance' });
    r.setPixelRatio(1); r.toneMapping = THREE.NoToneMapping; r.shadowMap.type = THREE.PCFShadowMap;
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
    // the lamp on Siri's helmet
    this.torch = new THREE.SpotLight(0xfff0e0, 0, 40, 0.55, 0.7, 1.2); this.torch.visible = false; this.scene.add(this.torch, this.torch.target); this.torchK = 0; this.dim = 1;
    this.lights = []; this.pool = []; this.shafts = []; this.groundC = null;
    this.dyn = 1; this.shadowR = 40; this.time = 0; this.settleFrames = 0; this.backend = 'webgl2';
    canvas.dataset.backend = this.backend; canvas.dataset.three = THREE.REVISION;
    this.setQuality(QUALITY[level] ? level : this.auto);
  }

  setQuality(level) {
    this.level = level; const q = this.q = { ...QUALITY[level] };
    if (!hub.on('light') || !this.floatOK || hub.params.has('notaa')) { if (q.taa) { q.taa = 0; q.msaa = q.ao > 1 ? 4 : 0; } }
    this.settleFrames = q.taa ? FRAME.settleFrames : 0;
    this.post?.dispose();
    this.post = new Post(this.r, q);
    if (!this.floatOK) for (const t of [this.post.scene, ...this.post.mips, ...(this.post.aoRT || []), this.post.rayRT, this.post.rayRT2]) if (t) t.texture.type = THREE.UnsignedByteType;
    cfg.aniso = Math.min(q.aniso, this.r.capabilities.getMaxAnisotropy()); cfg.half = !q.detail; settings.detail = !!q.detail; settings.tier = q.relief; settings.lit = q.relief > 0; setRelief(q.relief);
    this.r.shadowMap.enabled = q.shadow > 0; this.sun.castShadow = q.shadow > 0;
    if (this.sun.shadow.map) { this.sun.shadow.map.dispose(); this.sun.shadow.map = null; }
    this.sun.shadow.mapSize.set(q.shadow || 512, q.shadow || 512);
    for (const l of this.pool) this.scene.remove(l);
    this.pool = Array.from({ length: q.lights }, () => { const l = new THREE.PointLight(0xffffff, 0, 20, 1.5); this.scene.add(l); return l; });
    this.scene.traverse(o => { if (o.material) [].concat(o.material).forEach(m => { m.needsUpdate = true; }); });
    if (this.env) { this.applyLook(this.env); this.bakeSky(); }
    this.dyn = 1; this.reliefDyn = 1; this.w = 0; this.canvas.dataset.relief = U.uRelief.value.x;
    if (this.cssW) this.resize(this.cssW, this.cssH, this.dpr);
    setTier(level); for (const s of reg.systems) if (s.setTier) guard('setTier', () => s.setTier(level, this));
  }
  // Forget accumulated frames after a cut.
  cut() { this.cuts = (this.cuts || 0) + 1; }
  stats() { return { backend: this.backend, errors: hub.errors || 0 }; }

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
    this.sky.mesh.visible = true; this.sky.mesh.material = this.sky.mat; // the last place may have hidden or baked its sky
    const rt = this.pmrem.fromScene(holder, 0.02, 0.1, 100);
    this.sky.u.uCapture.value = 0; this.scene.add(this.sky.mesh);
    this.envRT?.dispose(); this.envRT = rt;
    this.scene.environment = rt.texture;
    this.scene.environmentIntensity = (o.amb ?? 1) * (o.noSky || o.inside ? 0.6 : 1);
    this.env = { o, L };
    this.canvas.dataset.light = this.sky.u.uEnv.value.x > 0 || L.mode === 0 ? 'photo' : 'painted';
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
    g.uLook.value.set(o.sat ?? 1.05, o.con ?? 1.06, (o.vig ?? 0.4) * (this.q.taa ? FRAME.vignetteK : 1), this.q.taa ? 0.018 : 0.025);
    g.uFx2.value.set(0.0002, 0, o.streak ?? 0.15, o.flare ?? 0.4);
    this.rayGain = (o.rays ?? 0.5) * 0.7;
    const inside = !!(o.noSky || o.inside);
    this.post.meter?.set(o.meter ? o : { meter: o.sky === 'space' && !inside || o.sky === 'void' ? [0.05, 0.25, 0.85, 1.3] : o.torch ? [0.04, 0.3, 0.85, 1.25] : o.noSky || inside ? undefined : [0.28, 0.35, 0.8, 1.3] });
    this.air = o.vol ?? (inside ? 0.6 : o.sky === 'space' || o.sky === 'void' || o.flat ? 0 : 0.5);
    this.post.down.uniforms.uThr.value.set(o.thr ?? 1.1, 0.6);
    U.uWet.value = o.wet ?? 0; U.uRain.value = o.storm ? 1 : 0; this.sun.shadow.intensity = o.shadowK ?? 1; U.uWind.value = o.wind ?? 1; U.uGlow.value = o.glowK ?? 1; U.uLamp.value = o.lamp ?? 1; U.uPane.value.set(o.pane ?? 0x8090b0).multiplyScalar(o.paneK ?? 1);
    U.uLeafTint.value.set(o.leaf ?? 0xffffff);
    U.uSunC.value.copy(L.sun).multiplyScalar(this.sun.intensity);
    const amb = (L.zen.r + L.zen.g + L.zen.b) > 0 ? L.zen.clone().lerp(L.hor, 0.5) : new THREE.Color(0.2, 0.2, 0.25);
    this.hemi.color.copy(o.hemiC !== undefined ? new THREE.Color(o.hemiC) : amb); this.hemi.groundColor.set(o.bounce ?? 0x302820); this.hemi.intensity = o.hemi ?? 0.3;
    // light thrown back off the ground, tinted by it
    const gc = this.groundC || new THREE.Color(0.25, 0.22, 0.18), sunUp = Math.max(0, this.sunDir.y);
    U.uGroundC.value.copy(gc);
    const bk = o.gi ?? 1, thrown = L.sun.clone().multiply(gc).multiplyScalar(this.sun.intensity * sunUp * 0.5 * bk);
    U.uBounce.value.set(thrown.r, thrown.g, thrown.b, inside ? 2.5 : 8);
    U.uBounce2.value.set(0.35 * bk, 0, o.edgeRim ?? 0.5, 0);
    U.uRimC.value.copy(L.sun).lerp(amb, 0.5).multiplyScalar(Math.min(1.5, 0.3 + this.sun.intensity * 0.3));
    if (settings.lit) { this.hemi.groundColor.multiplyScalar(0.6); this.hemi.intensity *= inside ? 0.75 : 0.9; } // part of the old fill now comes from bounced light
    U.uWorld.value.set(...(o.age || (inside ? [0.6, 0.1, 0, 0.4] : [0.8, 0.7, 0.5, 0.2])));
    look.fill.value.copy(amb).lerp(new THREE.Color(1, 1, 1), 0.5).multiplyScalar(o.fill ?? 0.12);
    look.rim.value.copy(L.sun).lerp(amb, 0.4).multiplyScalar(o.rim ?? 0.25);
    // without point lights, interiors lean on ambient light instead
    if (this.q.lights < 2 && inside) { this.hemi.intensity += 0.9; this.hemi.groundColor.lerp(this.hemi.color, 0.4); look.fill.value.multiplyScalar(1.4); }
    this.shadowR = o.shadowR ?? 30;
    this.torch.visible = !!o.torch;
    const ts = !!o.torch && !!this.q.taa; if (this.torch.castShadow !== ts) { this.torch.castShadow = ts; const s = this.torch.shadow; s.mapSize.set(FRAME.torchShadowPx, FRAME.torchShadowPx); s.camera.near = 0.3; s.camera.far = 40; s.bias = -0.0006; s.normalBias = 0.04; s.radius = 2.5; s.intensity = 0.75; } this.torchI = o.torch || 0; this.torch.color.set(o.torchC ?? 0xfff0e0); this.dim = 1; this.alarm = 0;
    U.uVein.value.setRGB(...(o.vein || [1, 0.3, 0.2])); U.uGut.value.set(0, 1, o.veinK ?? 0.25, 0); U.uSonar.value.w = -100;
    this.sky.mesh.visible = !o.noSky;
    this.clear = new THREE.Color(o.noSky ? (o.fog ?? 0) : 0);
    for (const s of reg.systems) if (s.look) guard('look', () => s.look(this, o, L));
  }

  // Static point lights are virtual; the nearest few get real lights.
  setLights(list, shafts = []) { this.lights = list; this.shafts = shafts; }

  // Feed the screen-space passes: key light for contact shadows, and the lights the air scatters.
  feedPost(focus) {
    const P = this.post, o = this.env?.o || {}, cam = this.cam, inside = !!(o.noSky || o.inside);
    const lamps = this.glows || this.pool, lamp = lamps.find(l => l.intensity > 0);
    if (P.aoRT) {
      const u = P.ao.uniforms;
      if (inside && lamp) { tmp.copy(lamp.position).applyMatrix4(cam.matrixWorldInverse); u.uKey.value.set(tmp.x, tmp.y, tmp.z, 1); }
      else u.uKey.value.set(U.uSunV.value.x, U.uSunV.value.y, U.uSunV.value.z, 0);
      u.uK.value.set(o.contact ?? (inside ? 0.4 : 0.25 + 0.3 * Math.min(1, this.sun.intensity / 3)), this.dyn < 0.75 ? 0 : (this.q.ao > 1 ? 0.9 : 0.7) * (o.gi ?? 1) * (this.glows ? 0.4 : 1), P.temporal ? FRAME.aoStrength : 0.75);
    }
    if (!P.rayRT) return;
    const v = P.vol, air = this.air || 0;
    v.uCamW.value.copy(cam.matrixWorld); v.uCamP.value.copy(cam.position);
    const map = this.sun.shadow.map?.depthTexture, sunOn = !inside && map && this.sun.intensity > 0.2 && air > 0;
    v.tShadow.value = map || this.noShadow(); v.uShadowM.value.copy(this.sun.shadow.matrix); v.uL.value.copy(this.sunDir);
    v.uLC.value.copy(this.sun.color).multiplyScalar(this.sun.intensity);
    v.uAir.value.set(sunOn && this.dyn > 0.75 ? 0.003 * air : 0, this.shadowR * 2.2, focus.y, this.time);
    let on = !!sunOn;
    for (let i = 0; i < MAX_GLOWS; i++) {
      const l = lamps[i], k = l && l.intensity > 0 && !l.userData.fill ? air * 0.0016 * (l.vol ?? 1) * (this.glows && P.temporal ? 0.7 : 1) : 0;
      const gd = l?.cone; if (gd) v.uGD.value[i].set(gd[0], gd[1], gd[2], gd[3]); else v.uGD.value[i].set(0, -1, 0, -2);
      if (k > 0) { v.uGP.value[i].set(l.position.x, l.position.y, l.position.z, Math.min(l.distance, 14) * 0.6); v.uGC.value[i].set(l.color.r * l.intensity, l.color.g * l.intensity, l.color.b * l.intensity, k); on = true; }
      else v.uGC.value[i].w = 0;
    }
    let near = this.shafts.length > MAX_SHAFTS ? this.shafts.slice().sort((a, b) => a.mid.distanceToSquared(cam.position) - b.mid.distanceToSquared(cam.position)) : this.shafts;
    v.uHaze.value.set(0, 0, 0, 0); v.uTorchC.value.w = 0;
    if (P.temporal && this.glows && air > 0) { v.uHaze.value.set(FRAME.hazeDensity * air * (o.haze ?? 1), FRAME.hazeReachM, FRAME.hazeStartM, this.hazeK ?? 1); on = true; }
    const tmap = this.torch.castShadow && this.torch.visible && this.torch.intensity > 0 && P.temporal && this.torch.shadow.map?.depthTexture;
    if (tmap) {
      const t = this.torch; v.tShadow.value = tmap; v.uShadowM.value.copy(t.shadow.matrix); v.uAir.value.x = 0;
      v.uTorchP.value.set(t.position.x, t.position.y, t.position.z, 0); tmp.subVectors(t.target.position, t.position).normalize(); v.uTorchD.value.set(tmp.x, tmp.y, tmp.z, Math.cos(t.angle));
      v.uTorchC.value.set(t.color.r, t.color.g, t.color.b, t.intensity * FRAME.torchBeam); on = true;
    } else if (this.torch.visible && this.torch.intensity > 0) { // the helmet lamp cuts a cone through the murk
      const s = this.beam ||= { a: new THREE.Vector3(), b: new THREE.Vector3(), r: 2.2, c: new THREE.Color(), k: 0.05 };
      s.a.copy(this.torch.position); s.b.copy(this.torch.target.position); s.c.copy(this.torch.color); s.k = 0.008 * this.torchK;
      near = [s, ...near];
    }
    for (let i = 0; i < MAX_SHAFTS; i++) {
      const s = near[i];
      if (!s) { v.uSC.value[i].w = 0; continue; }
      v.uSA.value[i].set(s.a.x, s.a.y, s.a.z, s.r); v.uSB.value[i].set(s.b.x, s.b.y, s.b.z, 0); v.uSC.value[i].set(s.c.r, s.c.g, s.c.b, s.k * (inside ? 2.4 : 1.6)); on = true;
    }
    P.volOn = on;
  }
  // An empty comparison map for when the sun casts no shadow.
  noShadow() {
    if (!this.blank) {
      const t = new THREE.DepthTexture(1, 1, THREE.UnsignedIntType); t.compareFunction = THREE.LessEqualCompare; t.minFilter = t.magFilter = THREE.LinearFilter;
      this.blank = new THREE.WebGLRenderTarget(1, 1, { depthTexture: t });
      const was = this.r.getRenderTarget(); this.r.setRenderTarget(this.blank); this.r.clear(); this.r.setRenderTarget(was);
    }
    return this.blank.depthTexture;
  }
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
    const near = this.lights.filter(l => !l.off).map(l => ({ l, d: l.pin ? -1 : l.pos.distanceToSquared(focus) })).sort((a, b) => a.d - b.d);
    for (const n of near) { if (act.length >= this.pool.length) break; act.push({ ...n.l, k: (n.l.k ?? 1) * (n.l.flicker ? 0.8 + 0.2 * Math.sin(this.time * 13 + n.l.pos.x) * Math.sin(this.time * 7.3 + n.l.pos.z) : n.l.pulse ? 0.35 + 0.9 * (this.pulse ?? 0.5) : 1) }); }
    this.pool.forEach((p, i) => {
      const a = act[i];
      if (!a) { p.intensity = 0; return; }
      p.position.copy(a.pos); p.color.set(a.color); p.intensity = a.i * a.k * (a.max || a.pin ? 1 : this.dim); p.distance = a.range; p.decay = a.decay || 1.5; p.userData.fill = !!a.fill;
    });
  }

  aimSun(focus, lead = 0.35) {
    const { cam, sun } = this;
    if (this.q.shadow) {
      const R = this.shadowR, sc = sun.shadow.camera;
      if (sc.right !== R) { sc.left = sc.bottom = -R; sc.right = sc.top = R; sc.near = 1; sc.far = R * 6; sc.updateProjectionMatrix(); sun.shadow.bias = -0.0004; sun.shadow.normalBias = Math.max(R / 900, 0.006); sun.shadow.radius = R < 8 ? 3 : 1.5; }
      // snap to texels to stop shimmering
      cam.getWorldDirection(fwd); fwd.y = 0; fwd.normalize();
      tmp.copy(focus).addScaledVector(fwd, R * lead); if (!lead) tmp.y += 1;
      const tx = (R * 2) / this.q.shadow;
      tmp.x = Math.round(tmp.x / tx) * tx; tmp.z = Math.round(tmp.z / tx) * tx;
      sun.target.position.copy(tmp); sun.position.copy(tmp).addScaledVector(this.sunDir, R * 3);
    } else { sun.target.position.copy(focus); sun.position.copy(focus).addScaledVector(this.sunDir, 100); }
    sun.target.updateMatrixWorld();
  }

  render(dt, focus) {
    const { r, cam, sun } = this;
    this.time += dt; U.uTime.value = this.time; this.sky.u.uTime.value = this.time;
    cam.updateMatrixWorld();
    focus ||= cam.position;
    this.aimSun(focus);
    this.updateLights(dt, focus);
    if (this.torch.visible) {
      cam.getWorldDirection(fwd);
      if (this.torch.castShadow) this.torch.position.fromArray(FRAME.torchOffsetM).applyMatrix4(cam.matrixWorld); else this.torch.position.set(0.25, -0.2, 0.1).applyMatrix4(cam.matrixWorld);
      this.torch.target.position.copy(cam.position).addScaledVector(fwd, 14); this.torch.target.updateMatrixWorld();
      this.torch.intensity = this.torchI * this.torchK;
    }
    U.uSunV.value.copy(this.sunDir).transformDirection(cam.matrixWorldInverse);
    U.uPx.value = 2 * Math.tan(THREE.MathUtils.degToRad(cam.fov) / 2) / Math.max(1, this.h);
    if (this.reliefDyn !== this.dyn) { this.reliefDyn = this.dyn; setRelief(this.q.relief, this.dyn); this.canvas.dataset.relief = U.uRelief.value.x; }
    const g = this.post.grade;
    g.uCamW.value.copy(cam.matrixWorld); g.uCamP.value.copy(cam.position);
    const sd = this.sky.u.uSunDir.value;
    tmp.copy(sd).multiplyScalar(1000).add(cam.position).project(cam);
    const facing = cam.getWorldDirection(fwd).dot(sd), edge = Math.max(Math.abs(tmp.x), Math.abs(tmp.y));
    const vis = this.sky.mesh.visible && !this.env?.o.inside && this.sky.u.uSunK.value > 0 && this.sun.intensity > 0.3 && facing > 0 ? 1 - THREE.MathUtils.smoothstep(edge, 0.9, 1.5) : 0;
    g.uSun.value.set(tmp.x * 0.5 + 0.5, tmp.y * 0.5 + 0.5, vis, this.rayGain);
    g.uTime.value = this.time;
    hub.time = this.time;
    if (hub.errors) this.canvas.dataset.faults = hub.errors;
    for (const s of reg.systems) if (s.beforeRender) guard('beforeRender', () => s.beforeRender(this, dt, focus));
    const tm = this.post.temporal; this.post.dt = dt;
    if (tm) tm.begin(cam, this.cuts, hub.view?.time || 0);
    r.autoClear = true; r.setRenderTarget(this.post.scene); r.setClearColor(this.clear || 0, 1);
    r.render(this.scene, cam);
    if (tm) { r.autoClear = false; this.post.common.uNF.value.set(cam.near, cam.far); const V = hub.view; tm.end(this.scene, cam, [V?.root, ...Object.values(V?.sc?.tagged || {}), ...(this.movers || [])]); }
    this.feedPost(focus);
    this.post.render(cam);
  }
}
