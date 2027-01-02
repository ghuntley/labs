// WebGL context, quality presets, lighting rig, reflections and post.
import * as THREE from './three.js';
import { Post } from './post.js';
import { U, FACADE, setLook, refreshShared } from './mats.js';
import { MOODS, makeSky, setSky } from './sky.js';
import { texOpts } from './assets.js';
import { actorLook } from './actors.js';
import { RIG, LU, KEY_LAYER } from './light-rig.js';
import { lookFor } from './light-look.js';
import { Cascades, SUN } from './light-sun.js';

// look: surface tier (see relief.js). ao, contact, gi: screen-space occlusion, contact shadow and bounce samples. rays: volumetric light.
export const QUALITY = {
  min: { name: 'Minimal', look: 0, scale: 0.5, maxPx: 0.3e6, msaa: 0, bloom: 0, ao: 0, rays: 0, flare: 0, blur: 0, shadow: 0, refl: 0, fx: 0.3, detail: 0, aniso: 1, fxaa: false, lights: 2, crowd: 0.3, tex: 256, dens: 0.4 },
  low: { name: 'Low', meter: 1, look: 1, scale: 0.75, maxPx: 0.9e6, msaa: 0, bloom: 4, ao: 0, rays: 0, flare: 0, blur: 0, shadow: 1024, refl: 0, fx: 0.5, detail: 0, aniso: 2, lights: 3, crowd: 0.5, tex: 512, dens: 0.6 },
  medium: { name: 'Medium', taa: 1, cascade: 1024, meter: 1, look: 2, scale: 1, maxPx: 1.5e6, msaa: 0, bloom: 5, ao: 1, contact: 0, gi: 0, rays: 1, flare: 1, blur: 1, dof: 8, shadow: 2048, refl: 0.35, fx: 0.8, detail: 1, aniso: 4, lights: 4, crowd: 0.8, tex: 1024, dens: 0.85 },
  high: { name: 'High', taa: 1, cascade: 2048, hero: 1536, meter: 1, look: 3, scale: 1, maxPx: 2.3e6, msaa: 4, bloom: 6, ao: 2, contact: 6, gi: 6, rays: 2, flare: 1, blur: 1, dof: 12, shadow: 2048, refl: 0.5, fx: 1, detail: 1, aniso: 8, lights: 6, crowd: 1, tex: 1024, dens: 1 },
  ultra: { name: 'Ultra', taa: 1, cascade: 2048, hero: 2048, meter: 1, look: 4, scale: 1.25, maxPx: 4.2e6, msaa: 4, bloom: 6, ao: 2, contact: 12, gi: 10, rays: 2, flare: 1, blur: 1, dof: 16, shadow: 4096, refl: 0.7, fx: 1.3, detail: 1, aniso: 16, lights: 8, crowd: 1.3, tex: 1024, dens: 1.2 },
};
export const LEVELS = Object.keys(QUALITY);
export const HANDHELD = { look: 5, ao: 0, rays: 1, cascade: 0, taa: 0 };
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
    r.setPixelRatio(1); r.toneMapping = THREE.NoToneMapping; r.shadowMap.type = THREE.PCFShadowMap;
    this.gl = r.getContext();
    this.floatOK = r.extensions.has('EXT_color_buffer_float') || r.extensions.has('EXT_color_buffer_half_float');
    this.auto = pickQuality(this.gl); this.handheld = matchMedia('(pointer: coarse)').matches || /Android|iPhone|iPad|Mobile/i.test(navigator.userAgent);
    this.scene = new THREE.Scene();
    this.cam = new THREE.PerspectiveCamera(50, 1, 0.08, 5000); this.cam.layers.enable(NOREFL);
    this.sky = makeSky(); this.scene.add(this.sky);
    this.sun = new THREE.DirectionalLight(0xffffff, 1); this.sun.layers.enableAll();
    this.scene.add(this.sun, this.sun.target); this.cascades = new Cascades(this.scene);
    this.torch = new THREE.SpotLight(0xfff0dc, 0, 40, 0.5, 0.6, 1.4); this.torch.layers.enableAll(); this.torch.visible = false;
    this.scene.add(this.torch, this.torch.target);
    // carries only the shadow of the key on the face in shot
    const ks = this.keyShadow = new THREE.SpotLight(0xffffff, 1, 8, 0.3, 0.5, 0); ks.layers.enableAll(); ks.visible = false; ks.castShadow = true;
    ks.shadow.camera.layers.set(KEY_LAYER); ks.shadow.camera.near = 1; ks.shadow.camera.far = 6; ks.shadow.bias = -0.0004; ks.shadow.normalBias = 0.004; ks.shadow.radius = 3; ks.shadow.autoUpdate = false;
    this.scene.add(ks, ks.target);
    this.hemi = new THREE.HemisphereLight(0xffffff, 0x000000, 0.3); this.hemi.layers.enableAll(); this.scene.add(this.hemi);
    this.scene.fog = new THREE.Fog(0, 0.002, 0.01);
    this.pmrem = new THREE.PMREMGenerator(r);
    this.lights = []; this.sources = []; this.dyn = 1; this.time = 0;
    this.focus = new THREE.Vector3(); this.shadowR = 30; this.reflY = null;
    this.rcam = new THREE.PerspectiveCamera();
    this.fx = { blur: 0, hurt: 0, flash: 0, fade: 0, glitch: 0, snow: 0, mono: 0, thermal: 0, warp: 0, focus: 5, dof: 0, dofFar: 0, wipe: 0, lids: 0, mnestic: 0, spiral: 0, edge: 0, gain: 1 };
    this.setQuality(level && QUALITY[level] ? level : this.auto);
  }

  setQuality(level) {
    this.level = level; const q = this.q = { ...QUALITY[level] };
    // phones on the middle preset keep the look but shed the costlier passes
    if (level === 'medium' && this.handheld) Object.assign(q, HANDHELD);
    if (!this.floatOK) q.meter = q.taa = 0;
    setLook(q.look ?? 0);
    texOpts.max = q.tex; texOpts.hero = q.hero || 0; texOpts.aniso = Math.min(q.aniso, this.r.capabilities.getMaxAnisotropy()); texOpts.detail = !!q.detail; texOpts.msaa = q.msaa || 0;
    this.post?.dispose(); this.reflRT?.dispose(); this.reflRT = null;
    this.post = new Post(this.r, q); this.post.grade.tNoise.value = U.tNoise.value;
    if (!this.floatOK) for (const t of [this.post.scene, ...this.post.mips, this.post.rayRT, this.post.rayRT2, ...(this.post.aoRT || [])]) if (t) t.texture.type = THREE.UnsignedByteType;
    if (q.refl) this.reflRT = new THREE.WebGLRenderTarget(4, 4, { type: this.floatOK ? THREE.HalfFloatType : THREE.UnsignedByteType, depthBuffer: true });
    U.tRefl.value = this.reflRT?.texture || U.tRefl.value;
    this.r.shadowMap.enabled = !!q.shadow; this.sun.castShadow = !!q.shadow;
    if (q.shadow) { this.sun.shadow.mapSize.set(q.shadow, q.shadow); this.sun.shadow.map?.dispose(); this.sun.shadow.map = null; this.sun.shadow.bias = -0.0004; this.sun.shadow.normalBias = 0.04; this.sun.shadow.radius = 2; }
    this.cascades.setup(q.cascade || 0); SUN.split = !!q.cascade;
    const again = this.set && this.makeRig;
    this.dropRig();
    this.makeLights(q.lights);
    this.scene.traverse(o => { if (o.material) o.material.needsUpdate = true; });
    this.dyn = 1; this.w = 0;
    if (this.mood) this.applyGrade();
    if (again) { this.light(this.mood); this.buildRig(); this.warmRig(); }
    if (this.cssW) this.resize(this.cssW, this.cssH, this.dpr);
  }

  makeLights(n) {
    for (const l of this.lights) l.removeFromParent();
    this.lights = Array.from({ length: n }, () => { const l = new THREE.PointLight(0xffffff, 0, 20, 2); l.layers.enableAll(); this.scene.add(l); return l; });
  }
  // Switches the materials between open-air and interior lighting.
  useRig(on) {
    if (RIG.on === on && this.rigTier === this.level) return;
    RIG.on = on; this.rigTier = this.level;
    // indoors the lamps live in the rig; two spare lights remain for flashes
    this.makeLights(on ? 2 : this.q.lights);
    this.scene.traverse(o => { if (o.material) o.material.needsUpdate = true; });
    refreshShared();
  }
  dropRig() {
    if (this.rig) { this.rig.dispose(); this.rig = null; if (this.envRT) { this.scene.environment = this.envRT.texture; this.scene.environmentIntensity = this.mood?.env ?? 1; } }
    LU.uFaceC.value.w = 0; LU.uFaceK.value.set(1, 1, 0, 0); if (this.post) this.post.movers.length = 0; this.keyShadow.visible = false; this.useRig(false);
  }
  // Called once a set is built. `make` builds its interior rig when this preset affords one.
  stage(S, make) {
    this.dropRig(); this.set = S; this.makeRig = make; this.post.cut = true; this.fast = false;
    if (this.mood) this.light(this.mood);
    this.buildRig();
  }
  buildRig() {
    const S = this.set, rig = this.floatOK && S.inside ? this.makeRig(this.look) : null;
    if (rig) { this.rig = rig; rig.group = S.group; this.rigTier = null; this.useRig(true); if (rig.keySize) { this.keyShadow.visible = true; this.keyShadow.shadow.mapSize.set(rig.keySize, rig.keySize); this.keyShadow.shadow.needsUpdate = true; } }
  }
  // Captures what each room reflects, the first time it is drawn.
  warmRig() {
    const G = this.rig; if (!G) return;
    const added = !G.group.parent; if (added) this.scene.add(G.group);
    G.group.updateMatrixWorld(true);
    this.placeLights(); G.upload(this.time); this.sun.castShadow = !!this.q.shadow && G.sunIn;
    if (this.sun.castShadow) this.aimSun();
    const keep = this.focus.clone();
    for (const p of G.probes) { this.focus.copy(p.p); this.probeRoom(true); }
    this.focus.copy(keep); G.cur = null;
    if (added) this.scene.remove(G.group);
  }
  probeRoom(cut) {
    const G = this.rig, f = this.focus;
    let best = G.probes[0], bd = Infinity;
    for (const p of G.probes) { const b = p.box, d = Math.hypot(Math.max(b[0] - f.x, 0, f.x - b[3]), Math.max(b[2] - f.z, 0, f.z - b[5])); if (d < bd) { bd = d; best = p; } }
    if (!best.rt) {
      const r = this.r, hidden = [];
      for (const o of this.scene.children) if (o !== G.group && o !== this.sky && !o.isLight && o.visible) { o.visible = false; hidden.push(o); }
      const box = new THREE.Box3(new THREE.Vector3(...G.vol.lo), new THREE.Vector3(...G.vol.hi)).expandByScalar(0.3), ob = new THREE.Box3();
      for (const o of G.group.children) {
        if (!o.visible) continue;
        let hide = o === G.people || o.name === 'shafts';
        // what stands outside the windows adds little to a room's reflections
        if (!hide && o.isMesh && o.geometry) { if (o.isInstancedMesh) { if (!o.boundingBox) o.computeBoundingBox(); ob.copy(o.boundingBox); } else { if (!o.geometry.boundingBox) o.geometry.computeBoundingBox(); ob.copy(o.geometry.boundingBox); } hide = !ob.applyMatrix4(o.matrixWorld).intersectsBox(box); }
        if (hide) { o.visible = false; hidden.push(o); }
      }
      const pom = U.uPom.value.y, fk = LU.uFaceC.value.w, nb = LU.uBN.value; U.uPom.value.y = 0; LU.uFaceC.value.w = 0; LU.uBN.value = 0;
      // while capturing, surfaces mirror the traced light alone
      this.scene.environment = this.envRT.texture; LU.uVolB.value.set(1, 0, LU.uVolB.value.z, 0); LU.uPrb.value.w = 0;
      r.shadowMap.needsUpdate = true;
      best.rt = this.pmrem.fromScene(this.scene, 0.03, 0.1, this.cam.far, { position: best.p });
      for (const o of hidden) o.visible = true;
      U.uPom.value.y = pom; LU.uFaceC.value.w = fk; LU.uBN.value = nb;
    } else if (!cut && G.cur && G.cur !== best && bd > 0) best = G.cur;
    G.cur = best; this.scene.environment = best.rt.texture; this.scene.environmentIntensity = 1;
    const b = best.box; LU.uPrb.value.set(best.p.x, best.p.y, best.p.z, G.vol.rooms.length ? 1 : 0.5); LU.uPrbA.value.set(b[0], b[1], b[2]); LU.uPrbB.value.set(b[3], b[4], b[5]);
    LU.uVolB.value.x = Math.max(best.mean, 1e-3); LU.uVolB.value.y = G.look.refl;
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
    const M = { ...MOODS[name], ...over, name };
    this.dropRig(); this.set = null; this.makeRig = null; this.post.cut = true;
    this.light(M); this.capture();
  }
  // Light the scene from a mood without recapturing its reflections.
  light(M) {
    this.mood = M;
    const K = this.look = lookFor(M.name, this.set?.id, !!M.inside, M);
    const el = THREE.MathUtils.degToRad(M.el), az = THREE.MathUtils.degToRad(M.az);
    U.uSunDir.value.set(Math.cos(el) * Math.sin(az), Math.sin(el), Math.cos(el) * Math.cos(az));
    setSky(this.sky, M);
    // light from a low sun is lifted a little so shadows stay usable
    this.lightDir = (this.lightDir || new THREE.Vector3()).copy(U.uSunDir.value);
    // a lower sun reaches past deep reveals into the room
    if (K.sunAt && this.set?.sunlit) { const [a2, e2] = K.sunAt.map(THREE.MathUtils.degToRad); this.lightDir.set(Math.cos(e2) * Math.sin(a2), Math.sin(e2), Math.cos(e2) * Math.cos(a2)); } if (this.lightDir.y < 0.3) { this.lightDir.y = 0.3; this.lightDir.normalize(); }
    this.sun.color.set(M.sun); this.sun.intensity = M.sunK * K.sun; U.uKey.value.copy(this.lightDir);
    U.uRimW.value.set(M.rim[0], M.rim[1], M.rim[2], M.inside || M.sunK < 2 ? 1.2 : 0.6);
    const fog = new THREE.Color(M.hor).add(new THREE.Color(M.glow).multiplyScalar(M.glowK * 0.5));
    if (M.fogC) fog.set(M.fogC);
    fog.multiplyScalar(K.fogK);
    this.scene.fog.color.copy(fog); this.scene.fog.near = M.fog * K.fog * (M.inside && this.floatOK && this.level !== 'min' && K.rig !== false ? 0.5 : 1); this.scene.fog.far = M.fall;
    U.uFogSun.value.set(...new THREE.Color(M.sun).multiplyScalar((M.disc ?? 1) * (M.rays ? 0.25 : 0)).toArray());
    this.hemi.color.set(M.inside ? M.sun : M.top).lerp(new THREE.Color(M.hor), 0.6).lerp(new THREE.Color(0xffffff), 0.3);
    this.hemi.groundColor.set(M.gnd).lerp(new THREE.Color(0x404040), 0.5); this.hemi.intensity = M.amb * K.amb;
    U.uFieldP.value.set(M.field, M.fieldH || 7, M.wet, 0);
    FACADE.uNight.value = M.night ?? 1;
    const roomy = M.inside && this.level !== 'min' && K.rig !== false;
    actorLook.uRim.value.setRGB(...M.rim).multiplyScalar(roomy ? 0.25 : 0.6); actorLook.uFill.value = roomy ? 0 : M.fill ?? (M.inside || M.sunK < 1.5 ? 0.08 : 0.03);
    if (roomy) U.uRimW.value.w *= 0.4;
    this.scene.environmentIntensity = M.env * K.env;
    this.applyGrade();
  }
  capture() {
    const M = this.mood;
    const holder = new THREE.Scene(); holder.add(this.sky);
    const u = this.sky.material.uniforms; u.uQ.value.x = 1;
    this.envRT?.dispose();
    this.envRT = this.pmrem.fromScene(holder, 0.02, 0.1, 200);
    u.uQ.value.x = 0; this.scene.add(this.sky);
    this.scene.environment = this.envRT.texture; this.scene.environmentIntensity = M.env * (this.look?.env ?? 1);
    if (this.rig) { for (const p of this.rig.probes) { p.rt?.dispose(); p.rt = null; } this.warmRig(); }
  }
  applyGrade() {
    const M = this.mood, g = this.post.grade, K = this.look || lookFor(M.name, null, !!M.inside, M);
    g.uMeter.value.set(K.target, this.set ? K.meter : 0, K.ev, M.exp);
    this.post.wb = this.set ? K.wb : 0;
    g.uExp.value = M.exp; g.uBloom.value = Math.min(M.bloom, 0.1) * 0.75 * K.bloom;
    g.uShadowTint.value.set(...(K.sh || M.tint[0])); g.uHighTint.value.set(...(K.hi || M.tint[1]));
    g.uLook.value.set(M.sat * K.satur, 1 + ((M.contrast ?? 1.04) - 1) * 0.5, M.vig !== undefined && M.vig > 0.5 ? M.vig * 0.8 : K.vig, 0.014);
    g.uGrade.value.set(K.con, K.vib, K.black, K.toe); g.uPivot.value = Math.min(0.25, K.target * 1.5);
    g.uLift.value.set(0.004, 0.005, 0.008);
    g.uSunCol.value.set(M.sun); g.uFx2.value.set(0.00025, 0, M.wet > 0.5 && M.night > 0.8 ? 0.3 : 0, M.rays ? 0.45 * K.rays : 0);
    this.post.down.uniforms.uThr.value.set(1.1, 0.6);
  }

  // Bake static light sources into a top-down field. src: {x,y,z,c:Color,r,k}
  bakeField(srcs, x0, z0, x1, z1) {
    this.fieldTex?.dispose();
    const w = x1 - x0, h = z1 - z0, cell = Math.max(0.25, Math.max(w, h) / 512);
    const W = Math.max(2, Math.ceil(w / cell)), H = Math.max(2, Math.ceil(h / cell));
    const acc = new Float32Array(W * H * 3);
    for (const s of srcs) {
      const R = s.r, ci = (s.x - x0) / cell, cj = (s.z - z0) / cell, rc = Math.ceil(R / cell), k = (s.k ?? 1) * Math.min(1, 6 / (Math.max(0, s.y - U.uFieldY.value) + 3));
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
    if (!this.rig) for (const s of this.sources) { const d = (s.x - f.x) ** 2 + (s.z - f.z) ** 2 + (s.y - f.y) ** 2; if (d < 3600 && !s.off) { s.d = d; near.push(s); } }
    for (const s of this.extra || []) { s.d = -1; near.push(s); }
    near.sort((a, b) => a.d - b.d);
    for (let i = 0; i < n; i++) {
      const l = this.lights[i], s = near[i];
      if (!s) { l.intensity = 0; continue; }
      l.userData.quiet = !!s.quiet;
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
    const keep = U.tRefl.value, pom = U.uPom.value.y; U.tRefl.value = this.fieldTex || null; U.uFieldP.value.w = 0; U.uPom.value.y = 0;
    this.r.shadowMap.autoUpdate = false;
    this.r.setRenderTarget(this.reflRT); this.r.clear(); this.r.render(this.scene, rc);
    this.r.shadowMap.autoUpdate = true;
    U.tRefl.value = keep; U.uPom.value.y = pom;
    return true;
  }

  // shadow frustum follows the focus, snapped to texels
  aimSun(cut = true) {
    const C = this.cascades, split = !!(this.q.cascade && this.set && !this.anchor && !this.rig && this.sun.castShadow && this.set.castShadow !== false);
    C.far.visible = split;
    if (split) { C.aim(this.sun, this.lightDir, this.cam, this.focus, this.shadowR, this.q.shadow, cut); return; }
    if (this.q.shadow) {
      this.sun.shadow.bias = -0.0004; this.sun.shadow.normalBias = 0.04; this.sun.shadow.radius = 2;
      const R = this.shadowR, sc = this.sun.shadow.camera;
      if (sc.right !== R) { sc.left = sc.bottom = -R; sc.right = sc.top = R; sc.near = 1; sc.far = R * 6; sc.updateProjectionMatrix(); }
      _m.lookAt(this.lightDir, _v.set(0, 0, 0), THREE.Object3D.DEFAULT_UP);
      const inv = _m.clone().invert(), t = R * 2 / this.q.shadow;
      _v.copy(this.anchor || this.focus).applyMatrix4(inv); _v.x = Math.round(_v.x / t) * t; _v.y = Math.round(_v.y / t) * t; _v.applyMatrix4(_m);
      this.sun.target.position.copy(_v); this.sun.position.copy(_v).addScaledVector(this.lightDir, R * 3);
    } else this.sun.position.copy(this.lightDir);
    this.sun.target.updateMatrixWorld(); this.sun.updateMatrixWorld();
  }

  render(dt = 0) {
    const r = this.r, cam = this.cam, M = this.mood, g = this.post.grade, fx = this.fx;
    this.time += dt; U.uTime.value = actorLook.uTime.value = this.time;
    cam.updateMatrixWorld();
    this.placeLights();
    // a jump of the camera is a cut: metering and anything temporal start afresh
    const jump = this.fast ? 2500 : 4;
    const cut = this.post.cut || this.lastCam === undefined || cam.position.distanceToSquared(this.lastCam) > jump || cam.getWorldDirection(_w).dot(this.lastDir) < 0.8;
    (this.lastCam ||= new THREE.Vector3()).copy(cam.position); cam.getWorldDirection(this.lastDir ||= new THREE.Vector3());
    this.post.cut = cut; this.post.dt = dt;
    r.autoClear = true;
    if (this.rig) {
      this.rig.upload(this.time);
      const sm = this.sun.castShadow; if (!this.rig.sunIn) this.sun.castShadow = false; else this.sun.castShadow = !!this.q.shadow;
      if (sm !== this.sun.castShadow) this.sun.shadow.needsUpdate = true;
      this.probeRoom(cut);
    } else this.sun.castShadow = !!this.q.shadow;
    this.aimSun(cut);
    const refl = this.reflRT && this.reflY !== null && (this.rig ? M.wet > 0.3 || this.water : M.wet > 0.05 || this.water) && this.renderRefl();
    U.uFieldP.value.w = refl ? 1 : 0;
    this.post.begin(cam);
    r.setRenderTarget(this.post.scene); r.render(this.scene, cam);
    this.post.end(cam);
    const s = _v.copy(U.uSunDir.value).multiplyScalar(1000).add(cam.position), fwd = cam.getWorldDirection(_w).dot(U.uSunDir.value);
    s.project(cam);
    g.uSun.value.set(s.x * 0.5 + 0.5, s.y * 0.5 + 0.5, M.rays && fwd > 0 ? 1 - THREE.MathUtils.smoothstep(Math.max(Math.abs(s.x), Math.abs(s.y)), 0.9, 1.5) : 0, (M.rays || 0) * this.look.rays);
    g.uTime.value = this.time; g.tNoise.value = U.tNoise.value;
    g.uDof.value.set(fx.focus, fx.dof, fx.dofFar || 0, 0);
    g.uExp.value = M.exp * (fx.gain ?? 1);
    this.lightPasses(); g.uMind.value.set(fx.wipe, fx.lids, fx.mnestic, fx.spiral); g.uEdge.value.w = fx.edge;
    g.uFx.value.set(fx.blur, fx.hurt, fx.flash, fx.fade); g.uFx2.value.y = fx.warp;
    g.uFx3.value.set(fx.glitch, fx.snow, Math.max(fx.mono, M.mono || 0), fx.thermal);
    this.post.render(cam);
  }

  // Feeds this frame's lights to the screen-space passes.
  lightPasses() {
    const P = this.post, M = this.mood, cam = this.cam, inv = cam.matrixWorldInverse, V = this.air || {};
    if (P.aoRT) {
      _v.copy(this.lightDir).transformDirection(inv);
      P.ao.uniforms.uKeyV.value.set(_v.x, _v.y, _v.z, M.sunK > 0.3 ? (M.inside ? 0.35 : 0.45) : 0);
      P.ao.uniforms.uGi.value = V.gi ?? 0.5;
      if (this.rig) {
        P.ao.uniforms.uGi.value *= 0.5;
        if (!this.rig.sunIn) { const k = this.rig.keyDir; if (k) { _v.copy(k).transformDirection(inv); P.ao.uniforms.uKeyV.value.set(_v.x, _v.y, _v.z, 0.3); } else P.ao.uniforms.uKeyV.value.w = 0; }
      }
    }
    if (!P.rayRT) return;
    const src = this.cascades.far.visible && this.cascades.far.shadow.map ? this.cascades.far : this.sun;
    const u = P.vol, sm = src.shadow.map, air = (V.sun ?? 0) * this.look.air;
    const sunOn = air > 0 && sm && this.q.shadow;
    u.tShadow.value = sunOn ? sm.depthTexture : null;
    if (sunOn) { u.uShadowM.value.copy(src.shadow.matrix); u.uVolDir.value.copy(this.lightDir); }
    const c = this.sun.color, I = this.sun.intensity; u.uVolSun.value.set(c.r * I, c.g * I, c.b * I, sunOn ? air : 0);
    u.uVolP.value.set(Math.min(60, this.shadowR * 1.8), V.lamps ?? 0, V.outside ?? 1, V.y ?? 0);
    let n = 0;
    if (V.lamps > 0 && this.rig) for (const l of this.rig.lamps) {
      if (n >= (this.q.rays > 1 ? 6 : 3)) break;
      if (l.beam || !l.src || l.src.quiet || l.src.off || !(l.src.k > 0)) continue;
      const I0 = l.src.k * (l.src.p ?? 30), I = I0 < 10 ? I0 : 10 * Math.sqrt(I0 / 10);
      _v.set(l.x, l.y, l.z).applyMatrix4(inv);
      u.uLP.value[n].set(_v.x, _v.y, _v.z, Math.min(l.src.r, 14));
      u.uLC.value[n].set(l.src.c.r, l.src.c.g, l.src.c.b).multiplyScalar(Math.min(I, 40)); n++;
    }
    if (V.lamps > 0) for (const l of this.lights) {
      if (n >= (this.q.rays > 1 ? 6 : 3) || l.intensity <= 0 || l.userData.quiet) continue;
      _v.copy(l.position).applyMatrix4(inv);
      // strong lamps stand for floods and fills: their haze grows far slower than their power
      const I = l.intensity < 10 ? l.intensity : 10 * Math.sqrt(l.intensity / 10);
      u.uLP.value[n].set(_v.x, _v.y, _v.z, Math.min(l.distance * 0.6, 14));
      u.uLC.value[n].set(l.color.r, l.color.g, l.color.b).multiplyScalar(Math.min(I, 40)); n++;
    }
    for (let i = n; i < 6; i++) u.uLP.value[i].w = 0;
    const T = this.torch, torch = T.visible && T.intensity > 0;
    if (torch) { _v.copy(T.position).applyMatrix4(inv); _w.subVectors(T.target.position, T.position).transformDirection(inv); u.uTP.value.set(_v.x, _v.y, _v.z, 0.12); u.uTD.value.set(_w.x, _w.y, _w.z, Math.cos(T.angle * 0.7)); u.uTC.value.set(T.color.r, T.color.g, T.color.b); }
    else u.uTP.value.w = 0;
    P.volOn = !!(sunOn || n || torch);
  }
}
