// WebGL context, quality presets, sun shadows and environment lighting (adapted from Hyperion).
import * as THREE from './three.js';
import { Post } from './post.js';
import { Sky } from './sky.js';
import { U, settings, noiseTexture } from './materials.js';
import { cfg } from './assets.js';
import { look } from './actors.js';
import { Field, RIG } from './light.js';
import { Sun, installCascades } from './cascades.js';
import { measureEnv, airOf, balance, lum } from './daylight.js';

import { QUALITY, tier, pickQuality, safer } from '../quality.js';

const tmp = new THREE.Vector3(), fwd = new THREE.Vector3();

export class Renderer {
  constructor(canvas, level, drops = 0) {
    this.canvas = canvas;
    const r = this.r = new THREE.WebGLRenderer({ canvas, antialias: false, alpha: false, stencil: false, powerPreference: 'high-performance' });
    r.setPixelRatio(1); r.toneMapping = THREE.NoToneMapping; r.shadowMap.type = THREE.PCFShadowMap;
    this.gl = r.getContext();
    this.floatOK = r.extensions.has('EXT_color_buffer_float') || r.extensions.has('EXT_color_buffer_half_float');
    let gpu = '';
    try { const e = this.gl.getExtension('WEBGL_debug_renderer_info'); gpu = String(this.gl.getParameter(e ? e.UNMASKED_RENDERER_WEBGL : this.gl.RENDERER)); } catch { /* hidden */ }
    this.mobile = matchMedia('(pointer: coarse)').matches || /Android|iPhone|iPad|Mobile/i.test(navigator.userAgent) || (/Mac/.test(navigator.platform) && navigator.maxTouchPoints > 1);
    this.auto = safer(pickQuality(gpu, this.mobile), drops);
    this.scene = new THREE.Scene();
    this.cam = new THREE.PerspectiveCamera(55, 1, 0.1, 9000);
    this.sky = new Sky(); this.scene.add(this.sky.mesh);
    this.sun = new Sun(0xffffff, 3); this.scene.add(this.sun);
    this.hemi = new THREE.HemisphereLight(0xffffff, 0x000000, 0); this.scene.add(this.hemi);
    this.sunDir = new THREE.Vector3(0, 1, 0);
    this.field = new Field(); this.rig = RIG;
    this.pmrem = new THREE.PMREMGenerator(r);
    this.lights = []; this.pool = [];
    this.dyn = 1; this.shadowR = 40; this.time = 0;
    this.setQuality(QUALITY[level] ? level : this.auto);
  }

  setQuality(level) {
    this.level = level; const q = this.q = tier(level, this.mobile);
    this.post?.dispose();
    this.post = new Post(this.r, this.floatOK ? q : { ...q, meter: 0, taa: 0 });
    if (!this.floatOK) for (const t of [this.post.scene, ...this.post.mips, this.post.rayRT, ...(this.post.giRT || []), ...(this.post.volRT || [])]) if (t) t.texture.type = THREE.UnsignedByteType;
    cfg.aniso = Math.min(q.aniso, this.r.capabilities.getMaxAnisotropy()); cfg.half = !q.detail || !!q.half; settings.detail = !!q.detail; settings.pom = q.pom; settings.level = level; settings.q = q; settings.mobile = this.mobile;
    if (q.field) this.scene.add(this.field); else this.field.removeFromParent();
    this.r.shadowMap.enabled = q.shadow > 0; this.sun.castShadow = q.shadow > 0;
    if (this.sun.shadow.map) { this.sun.shadow.dispose(); this.sun.shadow.map = null; }
    installCascades(q.cascades > 2 ? 8 : 5, q.cascades || 1);
    this.sun.shadow.setCount(q.cascades || 1); 
    const sm = q.cascades > 1 ? Math.min(q.shadow, q.cascades > 2 ? 2048 : 1536, Math.floor(this.r.capabilities.maxTextureSize / q.cascades)) : q.shadow;
    this.sun.shadow.mapSize.set(sm || 512, sm || 512);
    for (const l of this.spots || []) { this.scene.remove(l, l.target); l.dispose(); }
    // shadowed lamps for interiors; they join the scene only where they are used
    this.spots = Array.from({ length: q.shadow ? q.spots || 0 : 0 }, () => {
      const l = new THREE.SpotLight(0xffffff, 0, 20, 1.1, 0.8, 2); l.castShadow = true; l.shadow.mapSize.set(q.spots > 1 ? 1024 : 512, q.spots > 1 ? 1024 : 512);
      l.shadow.bias = -0.0006; l.shadow.normalBias = 0.03; l.shadow.radius = 3; l.shadow.camera.near = 0.25; return l;
    });
    this.spotOn = false;
    for (const l of this.pool) this.scene.remove(l);
    this.pool = Array.from({ length: q.lights }, () => { const l = new THREE.PointLight(0xffffff, 0, 20, 1.5); this.scene.add(l); return l; });
    this.scene.traverse(o => { if (o.material) [].concat(o.material).forEach(m => { m.needsUpdate = true; }); });
    this.kept = null; this.lampK = 1; this.field.set(null); if (this.env) this.scene.environment = this.envRT.texture;
    if (this.env) { this.applyLook(this.env); this.bakeSky(); this.bakeRing(); }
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
    if (this.cam.aspect !== w / h) { this.cam.aspect = w / h; this.cam.updateProjectionMatrix(); }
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
    // Capture the live sky, even when the last place hid it or drew a baked copy.
    holder.add(this.sky.mesh); this.sky.mesh.visible = true; this.sky.mesh.material = this.sky.mat; this.sky.u.uCapture.value = 1;
    const rt = this.pmrem.fromScene(holder, 0.02, 0.1, 100);
    this.sky.u.uCapture.value = 0; this.scene.add(this.sky.mesh);
    this.envRT?.dispose(); this.envRT = rt;
    this.scene.environment = rt.texture;
    this.scene.environmentIntensity = o.amb ?? 1;
    this.env = { o, L }; this.env.E = measureEnv(this);
    this.applyLook(this.env);
    this.bakeSky(); this.bakeRing();
    return L;
  }

  // Swing the sun round to another bearing, sky and all.
  turnSun(az, el) {
    const u = this.sky.u, d = u.uSunDir.value, was = Math.atan2(d.z, d.x), e0 = Math.asin(Math.max(-1, Math.min(1, d.y)));
    u.uRot.value += az - was; d.set(Math.cos(az) * Math.cos(e0), Math.sin(e0), Math.sin(az) * Math.cos(e0));
    this.sunDir.set(Math.cos(az) * Math.cos(el), Math.sin(el), Math.sin(az) * Math.cos(el));
    if (Math.abs(az - was) > 0.01) { this.bakeSky(); this.bakeRing(); }
  }

  bakeRing() {
    const g = this.post.grade, A = this.air, o = this.env.o;
    if (!A || !this.floatOK || this.env.L.mode !== 0) { g.uAir.value.set(0, 0, 0, 0); return; }
    g.tRing.value = this.sky.ring(this.r);
    g.uAir.value.set(o.fogSkyK ?? A.ring, g.uSkyK.value.x * 0.9, (o.aerial ?? A.aerial), o.clearD ?? 12);
  }

  bakeSky() { this.sky.bake(this.r, this.sky.mesh.visible && this.floatOK ? this.q.skyBake || 0 : 0); }

  applyLook({ o, L, E }) {
    this.sunDir.copy(L.dir);
    this.sun.color.copy(L.sun); this.sun.intensity = L.power * (o.sunK ?? 1);
    // under the open sky, sun and skylight keep the ratio of that kind of weather
    const A = this.air = this.q.field && E ? airOf(o) : null; let skyK = 1;
    this.sun.shadow.radius = A ? A.soft : o.noSky ? 3 : 1.4;
    if (A) {
      const y = Math.sin(A.el);
      if (this.sunDir.y < y) { const h = Math.hypot(this.sunDir.x, this.sunDir.z) || 1, c = Math.sqrt(1 - y * y) / h; this.sunDir.set(this.sunDir.x * c, y, this.sunDir.z * c); }
      const hc = o.hemiC !== undefined ? new THREE.Color(o.hemiC) : L.zen.clone().lerp(L.hor, 0.5);
      const b = balance(lum(L.sun.r, L.sun.g, L.sun.b) * this.sun.intensity, lum(...E[2]) * Math.PI * (o.amb ?? 1) + lum(hc.r, hc.g, hc.b) * (o.hemi ?? 0.3), this.sunDir.y, A);
      this.sun.intensity *= b.sun; skyK = b.sky;
    }
    this.skyK = skyK; this.scene.environmentIntensity = (o.amb ?? 1) * skyK;
    this.sunBase = this.sun.intensity;
    const g = this.post.grade;
    const fogC = o.fog !== undefined ? new THREE.Color(o.fog) : L.hor.clone();
    if (o.fogK) fogC.multiplyScalar(o.fogK);
    g.uFog.value.set(fogC.r, fogC.g, fogC.b, (o.dens ?? 0.004) * (A ? A.fog : 1));
    const fs = L.sun.clone().multiplyScalar((o.fogSun ?? 0.5) * Math.min(1, L.power / 2));
    g.uFogSun.value.set(fs.r, fs.g, fs.b, o.fall ?? 0.02);
    g.uFogP.value.set(o.fogY ?? 0, o.fogMax ?? 0.96, o.fogStart ?? 0, o.fogSky ?? 1500);
    g.uSunD.value = this.sky.u.uSunDir.value;
    g.uSunCol.value.copy(L.sun);
    g.uExp.value = o.exp ?? 1; g.uBloom.value = (o.bloom ?? 0.07) * 0.85; g.uGI.value = o.gi ?? 0.6;
    const v3 = (u, a, d = [1, 1, 1]) => u.value.set(...(a || d));
    v3(g.uShadowTint, o.shade, [0.96, 1, 1.06]); v3(g.uHighTint, o.high, [1.04, 1, 0.96]); v3(g.uGain, o.gainC); v3(g.uLift, o.lift, [0.004, 0.005, 0.008]);
    g.uLook.value.set(o.sat ?? 1.05, o.con ?? 1.06, o.vig ?? 0.4, 0.025);
    g.uFx2.value.set(0.0002, 0, o.streak ?? 0.15, o.flare ?? 0.4);
    this.rayGain = o.rays ?? 0.5;
    // metered exposure: [target, strength, lowest, highest]
    const sp = o.sky === 'space' || o.sky === 'void', mt = o.meter || (sp ? [0.05, 0.25, -0.6, 0.4] : o.noSky ? [0.16, 0.6, -1, 1] : (o.lamp ?? 0) >= 1 && (o.power ?? 2.6) < 1.8 ? [0.07, 0.5, -0.8, 0.8] : [0.17, 0.5, -0.8, 0.8]);
    this.post.adapt.uniforms.uM.value.set(...(A && !o.meter ? A.meter : mt)); this.post.fresh = true; this.post.evN = 0; this.post.ev = 0; this.post.cut();
    const skyG = A ? o.skyK ?? A.sky : 1;
    g.uSkyK.value.set(skyG, A ? 0.6 : 0); this.post.lum.uniforms.uSkyW.value.set(A ? 0.3 : 1, skyG);
    this.post.down.uniforms.uThr.value.set(o.thr ?? 1.1, 0.6);
    U.uWet.value = o.wet ?? 0; U.uRain.value = o.storm ? 1 : 0; this.sun.shadow.intensity = o.shadowK ?? 1; U.uWind.value = o.wind ?? 1; U.uGlow.value = o.glowK ?? 1; U.uLamp.value = o.lamp ?? 1; U.uPane.value.set(o.pane ?? 0x8090b0).multiplyScalar(o.paneK ?? 1);
    U.uLeafTint.value.set(o.leaf ?? 0xffffff);
    U.uSunC.value.copy(L.sun).multiplyScalar(this.sun.intensity);
    const amb = (L.zen.r + L.zen.g + L.zen.b) > 0 ? L.zen.clone().lerp(L.hor, 0.5) : new THREE.Color(0.2, 0.2, 0.25);
    this.hemi.color.copy(o.hemiC !== undefined ? new THREE.Color(o.hemiC) : amb); this.hemi.groundColor.set(o.bounce ?? 0x302820); this.hemi.intensity = (o.hemi ?? 0.3) * skyK;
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
    vu.uKeyC.value.copy(L.sun).multiplyScalar(Math.min(A ? Math.min(this.sun.intensity, L.power * 1.3) : this.sun.intensity, 3));
    vu.uVolP.value.set(A ? 0.07 : 0.25, A ? 1.6 : 2);
    this.volK = this.q.shadow ? (o.vol ?? (o.noSky ? 0 : 0.004)) * (A ? A.vol : 1) : 0;
    vu.uVol.value.set(this.volK, o.volReach ?? Math.min(80, (o.shadowR ?? 30) * 2.2), (o.haze ?? (o.noSky ? 0.012 : 0.004)) * 0.12, 0);
    this.post.ao.uniforms.uKey.value.w = this.sun.intensity > 0.2 ? (o.contact ?? 0.55) * (o.shadowK ?? 1) : 0;
    this.shadowR = o.shadowR ?? 30; this.centred = !!o.centred; this.nearR = o.nearR || 0; this.farR = o.farR || (o.noSky ? this.shadowR * 1.6 : 0);
    this.sky.mesh.visible = !o.noSky;
    this.clear = new THREE.Color(o.noSky ? (o.fog ?? 0) : 0);
  }

  // Static point lights are virtual; the nearest few get real lights.
  setLights(list) { this.lights = list; }
  // The few lamps of a room that cast shadows: [{ pos, at, color, i, range, angle, pen, decay }].
  setSpots(list, on = !!list) {
    this.spotOn = on && this.spots.length > 0; this.spotList = list || [];
    this.spots.forEach((l, i) => {
      if (this.spotOn) this.scene.add(l, l.target); else this.scene.remove(l, l.target);
      const s = this.spotList[i]; l.userData.s = s;
      l.shadow.autoUpdate = false; l.shadow.needsUpdate = true;
      if (!s) { l.intensity = 0; return; }
      l.position.copy(s.pos); l.target.position.copy(s.at); l.target.updateMatrixWorld(); l.color.set(s.color); l.intensity = s.i; l.distance = s.range;
      l.angle = s.angle ?? 1.1; l.penumbra = s.pen ?? 0.8; l.decay = s.decay ?? 2; l.shadow.camera.far = s.range; l.shadow.intensity = s.shadowK ?? 0.9;
    });
  }
  flashLight(pos, color, intensity, range = 14, life = 0.12) {
    if (!this.pool.length) return;
    this.flashes ||= [];
    if (this.flashes.length > 3) this.flashes.shift();
    this.flashes.push({ pos: pos.clone(), color: new THREE.Color(color), i: intensity, range, life, max: life });
  }

  updateLights(dt, focus) {
    for (const l of this.spots) { const s = l.userData.s; if (s && this.spotOn) l.intensity = s.src?.off ? 0 : s.i * (s.flicker ? 0.85 + 0.15 * Math.sin(this.time * 13 + s.pos.x) * Math.sin(this.time * 7.3 + s.pos.z) : 1); }
    if (!this.pool.length) return;
    const act = [];
    if (this.flashes) { for (const f of this.flashes) { f.life -= dt; if (f.life > 0) act.push({ ...f, k: f.life / f.max }); } this.flashes = this.flashes.filter(f => f.life > 0); }
    const near = this.lights.map(l => ({ l, d: l.pos.distanceToSquared(focus) })).sort((a, b) => a.d - b.d);
    for (const n of near) { if (act.length >= this.pool.length) break; act.push({ ...n.l, k: (n.l.k ?? 1) * (n.l.flicker ? 0.8 + 0.2 * Math.sin(this.time * 13 + n.l.pos.x) * Math.sin(this.time * 7.3 + n.l.pos.z) : n.l.pulse ? 0.35 + 0.9 * (this.pulse ?? 0.5) : 1) }); }
    this.pool.forEach((p, i) => {
      const a = act[i];
      if (!a) { p.intensity = 0; return; }
      p.position.copy(a.pos); p.color.set(a.color); p.intensity = a.i * a.k * (a.life ? 1 : this.lampK ?? 1); p.distance = a.range; p.decay = a.decay ?? 1.5; p.userData.haze = a.haze ?? 1;
    });
  }

  // Centre the key light's shadows on a point: a tight box on the subject and wider ones around it.
  aim(focus) {
    const { cam, sun } = this, S = sun.shadow, R = this.shadowR;
    sun.position.copy(this.sunDir); sun.updateMatrixWorld();
    if (!this.q.shadow) return;
    cam.getWorldDirection(fwd); const ahead = this.centred ? 0 : 1; fwd.y = 0; if (fwd.lengthSq() > 1e-6) fwd.normalize();
    const n = S.count, dist = cam.position.distanceTo(focus);
    // the tight box must still hold what the camera sees of the subject
    // stepped so that a moving camera does not make the texels swim
    const r0 = Math.min(R, Math.max(this.nearR || Math.min(R * 0.3, 5), 2 ** (Math.ceil(Math.log2(Math.max(1, dist * 0.5)) * 2) / 2))), r2 = this.farR || R * 3.2;
    const radii = n === 1 ? [R] : n === 2 ? [Math.min(R, r0 * 1.6), Math.max(R * 1.5, Math.min(r2, R * 1.8))] : [r0, Math.max(r0 * 2.2, R * 0.85), Math.max(r2, R * 1.6)];
    S.reach = Math.max(60, R * 3);
    radii.forEach((r, i) => { const b = S.boxes[i]; b.r = r; b.c.copy(focus).addScaledVector(fwd, ahead * r * (n === 1 ? 0.35 : i === 0 ? 0.3 : 0.5)); });
  }

  cut() { this.post.cut(); this.post.fresh = true; this.post.evN = 0; }
  get settleFrames() { return this.post.hist ? 6 : 0; }

  render(dt, focus) {
    const { r, cam, sun } = this;
    this.time += dt; U.uTime.value = this.time; this.sky.u.uTime.value = this.time;
    cam.updateMatrixWorld();
    focus ||= cam.position;
    this.aim(focus);
    this.updateLights(dt, focus);
    // lamp shadows take turns
    this.tick = (this.tick || 0) + 1;
    if (this.spotOn) this.spots.forEach((l, i) => { if (l.userData.s && (this.tick + i) % this.spots.length === 0) l.shadow.needsUpdate = true; });
    U.uSunV.value.copy(this.sunDir).transformDirection(cam.matrixWorldInverse);
    const g = this.post.grade;
    g.uCamW.value.copy(cam.matrixWorld); g.uCamP.value.copy(cam.position);
    const sd = this.sky.u.uSunDir.value;
    tmp.copy(sd).multiplyScalar(1000).add(cam.position).project(cam);
    const facing = cam.getWorldDirection(fwd).dot(sd), edge = Math.max(Math.abs(tmp.x), Math.abs(tmp.y));
    const vis = this.sky.mesh.visible && !this.env?.o.noDisc && this.sun.intensity > 0.3 && facing > 0 ? 1 - THREE.MathUtils.smoothstep(edge, 0.9, 1.5) : 0;
    g.uSun.value.set(tmp.x * 0.5 + 0.5, tmp.y * 0.5 + 0.5, vis, this.rayGain);
    g.uTime.value = this.time;
    const k = this.post.ao.uniforms.uKey.value, kw = k.w; k.set(U.uSunV.value.x, U.uSunV.value.y, U.uSunV.value.z, kw);
    r.autoClear = true; this.mirror?.();
    r.setRenderTarget(this.post.scene); r.setClearColor(this.clear || 0, 1);
    // a jump of the camera starts the history afresh
    const P = this.post;
    if (P.hist) {
      cam.getWorldDirection(fwd);
      if (this.lastP && (this.lastP.distanceTo(cam.position) > Math.max(3, this.shadowR * 0.5) || this.lastF.dot(fwd) < 0.8)) P.cut();
      (this.lastP ||= new THREE.Vector3()).copy(cam.position); (this.lastF ||= new THREE.Vector3()).copy(fwd);
      sun.shadow.bias = P.frame % 16; P.jitter(cam);
    }
    r.render(this.scene, cam);
    P.unjitter(cam);
    if (this.post.volRT) {
      const vu = this.post.vol.uniforms;
      vu.uCamW.value.copy(cam.matrixWorld); vu.uCamP.value.copy(cam.position); vu.uSunD.value.copy(this.sunDir); vu.tNoise.value = noiseTexture(); vu.uVol.value.w = this.time;
      if (sun.shadow.map && this.q.shadow) { const S = sun.shadow; let i = S.count - 1; while (i > 0 && S.boxes[i - 1].r > vu.uVol.value.y * 0.6) i--; const C = S._cascadeData[i]; vu.tSh.value = sun.shadow.map.depthTexture; vu.uShM.value.copy(S.getMatrix(i)); vu.uShT.value.set(C.z, C.w); vu.uVol.value.x = this.volK; } else vu.uVol.value.x = 0;
      for (let i = 0; i < 6; i++) {
        const l = this.pool[i];
        if (l && l.intensity > 0) { vu.uLP.value[i].set(l.position.x, l.position.y, l.position.z, l.distance); vu.uLC.value[i].copy(l.color).multiplyScalar(l.intensity * (l.userData.haze ?? 1)); }
        else vu.uLP.value[i].w = 0;
      }
    }
    P.still = !!this.hold || dt < 1e-3;
    this.post.render(cam, dt);
  }
}
