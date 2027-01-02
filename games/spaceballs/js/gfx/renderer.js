// WebGL context, quality presets, sun shadows and environment lighting.
import * as THREE from './three.js';
import { Post } from './post.js';
import { Sky } from './sky.js';
import { U, settings, setRelief, easeRelief } from './materials.js';
import { cfg } from '../app/assets.js';
import { look } from './materials.js';
import { SKIES } from './baked.js';
import { Mirror } from './mirror.js';
import { SEAMS } from './seams.js';
import { GON, GT, FLAGS } from './tuning.js';
import { install, gate, adoptTree, SL, put, slot, LU } from './light.js';
import { Velocity } from './velocity.js';
import { shutterFor } from './taa.js';
import { ShotRig, SHOT_BASE, mergeShot } from './shotlight.js';
import { normMeter, METER } from './meter.js';
import { trimFor, trimmed, mixGrade } from './trims.js';
import { meanLight } from './probe.js';
import { BakedLight, shader as giShader, bakeKey } from './gi.js';

// pom: relief tier; vol: volumetric light steps; gi: screen-space bounce and contact shadows; dress: clutter and decals;
// mirror: size of floor reflections (0 off); stars: share of the star catalogue
// meter: metered exposure; rig: shot lighting; rigShadow: size of the shadow map across the subject's face;
// taa: temporal antialiasing (on medium, only away from phones); bake: baked light
export const QUALITY = {
  min: { name: 'Minimal', bake: 0, taa: 0, meter: 0, rig: 0, rigShadow: 0, pom: 0, vol: 0, gi: 0, dress: 0, scale: 0.5, maxPx: 0.16e6, msaa: 0, bloom: 0, ao: 0, rays: 0, flare: 0, blur: 0, dof: 0, shadow: 0, fx: 0.3, detail: 0, grass: 0, density: 0.3, lights: 0, aniso: 1, fxaa: false, skyBake: 256, mirror: 0, stars: 0.3 },
  low: { name: 'Low', bake: 1, taa: 0, meter: 1, rig: 1, rigShadow: 0, pom: 1, vol: 0, gi: 0, dress: 0.5, scale: 0.75, maxPx: 0.9e6, msaa: 0, bloom: 4, ao: 0, rays: 0, flare: 0, blur: 0, dof: 0, shadow: 1024, fx: 0.5, detail: 0, grass: 0.35, density: 0.6, lights: 2, aniso: 2, skyBake: 512, mirror: 0, stars: 0.5 },
  medium: { name: 'Medium', bake: 1, taa: 1, meter: 1, rig: 1, rigShadow: 512, pom: 2, vol: 10, gi: 1, dress: 0.8, scale: 1, maxPx: 1.5e6, msaa: 0, bloom: 5, ao: 1, rays: 1, flare: 0, blur: 0, dof: 1, shadow: 2048, fx: 0.8, detail: 1, grass: 0.7, density: 0.85, lights: 4, aniso: 4, skyBake: 1024, mirror: 0, stars: 0.8 },
  high: { name: 'High', bake: 1, taa: 1, meter: 1, rig: 1, rigShadow: 1024, pom: 3, vol: 18, gi: 2, dress: 1, scale: 1, maxPx: 2.4e6, msaa: 0, bloom: 6, ao: 1, rays: 1, flare: 1, blur: 1, dof: 2, shadow: 2048, fx: 1, detail: 1, grass: 1, density: 1, lights: 6, aniso: 8, mirror: 0.4, stars: 1 },
  ultra: { name: 'Ultra', bake: 1, taa: 1, meter: 1, rig: 1, rigShadow: 2048, pom: 3, vol: 28, gi: 2, dress: 1.2, scale: 1, maxPx: 4.2e6, msaa: 0, bloom: 6, ao: 1, rays: 1, flare: 1, blur: 1, dof: 2, shadow: 4096, fx: 1.3, detail: 1, grass: 1.5, density: 1.2, lights: 8, aniso: 16, mirror: 0.6, stars: 1 },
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

const tmp = new THREE.Vector3(), fwd = new THREE.Vector3(), tc = new THREE.Color(), tc2 = new THREE.Color();
const lum = c => 0.2126 * c.r + 0.7152 * c.g + 0.0722 * c.b;

export class Renderer {
  constructor(canvas, level) {
    this.canvas = canvas;
    const r = this.r = new THREE.WebGLRenderer({ canvas, antialias: false, alpha: false, stencil: false, powerPreference: 'high-performance' });
    r.setPixelRatio(1); r.toneMapping = THREE.NoToneMapping; r.shadowMap.type = THREE.PCFShadowMap;
    this.gl = r.getContext();
    this.floatOK = r.extensions.has('EXT_color_buffer_float') || r.extensions.has('EXT_color_buffer_half_float');
    this.auto = pickQuality(this.gl);
    this.scene = new THREE.Scene();
    this.cam = new THREE.PerspectiveCamera(55, 1, 0.15, 6000);
    this.sky = new Sky(); this.scene.add(this.sky.mesh);
    this.sun = new THREE.DirectionalLight(0xffffff, 3); this.sun.shadow.radius = 2; this.scene.add(this.sun, this.sun.target);
    this.hemi = new THREE.HemisphereLight(0xffffff, 0x000000, 0); this.scene.add(this.hemi);
    this.sunDir = new THREE.Vector3(0, 1, 0);
    this.pmrem = new THREE.PMREMGenerator(r);
    // a shadowless second light that opens up faces and forms indoors
    this.counter = new THREE.DirectionalLight(0xffffff, 0); this.scene.add(this.counter, this.counter.target);
    this.lights = []; this.pool = []; this.fxLights = []; this.flashes = [];
    this.mirror = new Mirror(this); this.set = null; this.dim = 1; this.stages = new Set(); this.stage = null;
    this.dyn = 1; this.shadowR = 40; this.time = 0;
    this.rig = new ShotRig(this); this.shotInfo = this.rig.info; this.trim = {}; this.exposure = 1; this.place = null; this._src = []; this._amb = { c: new THREE.Color(), l: 0 };
    gate(this.scene); this.LU = LU; this.gi = new BakedLight(this);
    // draws of the main pass are watched for motion
    const direct = r.renderBufferDirect; this.direct3 = direct;
    r.renderBufferDirect = (camera, scene, geometry, material, object, group) => {
      direct.call(r, camera, scene, geometry, material, object, group);
      if (this.watching && camera === this.cam && scene === this.scene) this.velocity.note(geometry, material, object, group);
    };
    this.setQuality(QUALITY[level] ? level : this.auto);
  }

  setQuality(level) {
    this.level = level; const q = this.q = { ...QUALITY[level] };
    if (!this.floatOK) q.meter = 0;
    if (!GON.meter) q.meter = 0;
    if (!GON.shot) q.rig = q.rigShadow = 0;
    const phone = typeof matchMedia === 'function' && matchMedia('(pointer: coarse)').matches;
    if (q.taa && (!GON.taa || !this.floatOK || (level === 'medium' && phone && !FLAGS.taa))) { q.taa = 0; if (level === 'high' || level === 'ultra') q.msaa = 4; if (level === 'ultra') q.scale = 1.25; }
    SEAMS.taa.on = !!q.taa; this.settleFrames = q.taa ? GT.taaSettleFrames : 0;
    if (!GON.gi) q.bake = 0;
    install({ on: level !== 'min', shadow: q.rigShadow ? 1 : 0, taps: q.rigShadow > 512 ? 12 : 8, gi: q.bake ? giShader(true) : null });
    this.rig.setQuality(q.rigShadow); SEAMS.shot.on = !!q.rig;
    this.post?.dispose();
    this.post = new Post(this.r, q);
    if (this.post.taa) {
      if (!this.velocity) { this.velocity = new Velocity(this.r); this.velocity.redraw.draw = this.direct3; }
      const T = this.post.taa; T.velocity = this.velocity; this.velocity.reset();
      this.velocity.onReactive = k => { T.reactK = k; T.grabOpaque(); };
    }
    if (!this.floatOK) for (const t of [this.post.scene, ...this.post.mips, this.post.rayRT, ...(this.post.giRT || []), ...(this.post.volRT || [])]) if (t) t.texture.type = THREE.UnsignedByteType;
    cfg.aniso = Math.min(q.aniso, this.r.capabilities.getMaxAnisotropy()); cfg.half = !q.detail; settings.detail = !!q.detail; settings.maps = level !== 'min'; settings.msaa = q.msaa > 0; settings.mirror = this.floatOK ? q.mirror || 0 : 0; setRelief(q.pom);
    this.sky.setDensity(q.stars ?? 1); this.counter.visible = q.lights > 2;
    this.r.shadowMap.enabled = q.shadow > 0; this.sun.castShadow = q.shadow > 0;
    if (this.sun.shadow.map) { this.sun.shadow.map.dispose(); this.sun.shadow.map = null; }
    this.sun.shadow.mapSize.set(q.shadow || 512, q.shadow || 512);
    for (const l of this.pool) this.scene.remove(l);
    this.pool = Array.from({ length: q.lights }, () => { const l = new THREE.PointLight(0xffffff, 0, 20, 1.6); this.scene.add(l); return l; });
    this.scene.traverse(o => { if (o.material) [].concat(o.material).forEach(m => { m.needsUpdate = true; }); });
    if (this.env) { this.applyLook(this.env); this.bakeSky(); }
    if (this.B && this.gi && !!this.gi.vol !== !!q.bake && (this.gi.vol || this.gi.why === 'off')) this.gi.enter(this.B).then(() => this.applyGi());
    this.dyn = 1; this.w = 0;
    if (this.cssW) this.resize(this.cssW, this.cssH, this.dpr);
  }

  resize(w, h, dpr = 1) {
    this.cssW = w; this.cssH = h; this.dpr = dpr;
    let s = Math.min(dpr, 2) * this.q.scale;
    const px = w * h * s * s; if (px > this.q.maxPx) s *= Math.sqrt(this.q.maxPx / px);
    if (this.fixed) s = this.fixed;
    // under temporal antialiasing a lighter frame is drawn smaller and rebuilt at full size
    let k = this.dyn;
    if (this.post.taa) { if (FLAGS.upscale) k = Math.min(1, Math.max(GT.taaMinScale, FLAGS.upscale)); } else { s *= k; k = 1; }
    easeRelief(this.dyn < 0.95 ? Math.max(0.5, this.dyn - 0.1) : 1); this.post.eased = this.dyn < 0.85;
    const OW = Math.max(16, Math.round(w * s)), OH = Math.max(16, Math.round(h * s));
    const W = Math.max(16, Math.round(OW * k)), H = Math.max(16, Math.round(OH * k));
    if (W === this.w && H === this.h && OW === this.outW && OH === this.outH) return;
    this.w = W; this.h = H; this.outW = OW; this.outH = OH;
    this.r.setSize(OW, OH, false); this.post.setSize(W, H, OW, OH);
    this.cam.aspect = w / h; this.cam.updateProjectionMatrix();
  }

  // What the place is made of, for bounce light and weathering: { ground: Color, y, age, indoors }.
  setPlace(p = {}) { this.placeGround = p.ground || null; this.groundC = p.ground || null; this.groundY = p.y || 0; this.age = p.age ?? 1; this.indoors = !!p.indoors; this.aloft = !!p.aloft; this.follow = !!p.follow; }

  // What the built set tells the renderer: { room: [x0,y0,z0,x1,y1,z1], ground: Color, mirror, light: {...} }.
  setStage(s) {
    this.set = s || null;
    if (this.raw) this.fit();
    this.mirror.set(s?.mirror || null);
    this.groundC = this.placeGround || s?.ground || null;
    if (this.env) { const keep = this.shadowR; this.applyLook(this.env); if (!this.indoors && !s?.light?.shadowR) this.shadowR = keep; }
  }
  // Pick up whichever built set now stands in the scene.
  syncStage() {
    let cur = null; for (const b of this.stages) if (b.root.parent === this.scene) cur = b;
    if (cur !== this.stage) { this.stage = cur; this.setStage(cur ? cur.stageInfo() : null); }
  }

  // o: sky options plus fog, grade and ambience.
  // Fit the look to the place it lights.
  fit() {
    const P = this.place; let lit = this.set?.light || {};
    if (this.stage?.baked && this.set) lit = { ...lit, own: true };
    this.trim = GON.trim ? trimFor(this.raw, P?.set, P?.variant, lit) : {};
    if (this.trimHook) this.trim = this.trimHook(this.trim, this.raw);
    const o = this.fitted = trimmed(this.raw, this.trim);
    if (this.env) this.env.o = o;
    return o;
  }
  async setEnv(o) {
    this.raw = o;
    const g = this.view?.g;
    if (g?.setId && this.view.look === o) this.place = { set: g.setId, variant: g.set?.variant || '' }; else if (!g) this.place = null;
    if (this.stage && this.place && this.stage.id !== this.place.set) this.set = null;
    o = this.fit();
    const L = await this.sky.set(o);
    // light the scene from the photographed sky, or from a photographed room
    const holder = new THREE.Scene();
    let restore = null;
    if (o.ibl) { await this.sky.set({ sky: o.ibl, gain: o.iblGain ?? 1, tint: o.iblTint, skySat: o.iblSat, rot: o.iblRot }); restore = true; }
    else if (L.mode === 2) { // a painted gradient borrows the structure of a real sky, in its own colours
      const ref = SKIES.overcast.zen, avg = L.zen.clone().lerp(L.hor, 0.5);
      await this.sky.set({ sky: 'overcast', az: o.az, el: o.el, power: L.power, sun: L.sun, glow: o.glow, tint: [avg.r / ref[0], avg.g / ref[1], avg.b / ref[2]], ground: this.sky.u.uGround.value.clone() });
      restore = true;
    }
    if (!restore && this.groundC && L.mode === 0 && o.ground === undefined) {
      // the lower half of the lighting environment is the ground of this place
      const lit = L.sun.clone().multiplyScalar(L.power * (o.sunK ?? 1) * Math.max(0.1, L.dir.y) / Math.PI).add(L.zen);
      this.sky.u.uGround.value.lerp(this.groundC.clone().multiply(lit), 0.6);
    }
    holder.add(this.sky.mesh); this.sky.u.uCapture.value = 1; this.sky.hideStars(true);
    this.sky.mesh.visible = true; this.sky.mesh.material = this.sky.mat; // an earlier interior or baked sky must not blank the capture
    const rt = this.pmrem.fromScene(holder, 0.02, 0.1, 100);
    if (this.q.rig && this.r.extensions.has('EXT_color_buffer_float')) this.envMean = meanLight(this.r, holder, JSON.stringify([o.ibl || o.sky, o.iblGain, o.iblTint, o.iblSat, o.gain, o.tint, o.skySat, o.zen, o.hor, o.polar, o.ground]));
    this.sky.u.uCapture.value = 0; this.scene.add(this.sky.mesh); this.sky.hideStars(false);
    if (restore || this.groundC) await this.sky.set(o);
    this.envRT?.dispose(); this.envRT = rt;
    this.scene.environment = rt.texture;
    // looks were balanced with generous fill; hold it back a little so that form and mood survive
    this.scene.environmentIntensity = (o.amb ?? 1) * (o.noSky || (o.ibl && this.indoors) ? 0.7 : 0.85);
    this.env = { o, L };
    this.applyLook(this.env);
    this.bakeSky();
    return L;
  }

  bakeSky() { this.sky.bake(this.r, this.sky.mesh.visible && this.floatOK ? this.q.skyBake || 0 : 0); }

  applyLook({ o, L }) {
    const S = this.set?.light || {};
    this.sunDir.copy(L.dir);
    this.sun.color.copy(L.sun); this.sun.intensity = L.power * (o.sunK ?? 1) * (S.key ?? 1);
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
    g.uExp.value = (o.exp ?? 1) * (o.expK ?? 1) * (S.exp ?? 1); g.uBloom.value = Math.min(o.bloom ?? 0.07, 0.12);
    const v3 = (u, a, d = [1, 1, 1]) => u.value.set(...(a || d));
    v3(g.uShadowTint, o.shade, [0.96, 1, 1.06]); v3(g.uHighTint, o.high, [1.04, 1, 0.96]); v3(g.uGain, o.gainC); v3(g.uLift, o.lift, [0.004, 0.005, 0.008]);
    g.uLook.value.set(o.sat ?? 1.05, o.con ?? 1.06, o.vig ?? 0.4, o.grain ?? 0.025);
    g.uFx2.value.set(o.aberr ?? 0.0002, 0, o.streak ?? 0.3, o.flare ?? 0.5);
    const inside = this.indoors || !!o.noSky || !!o.indoors;
    g.uFilm.value.set(o.halation ?? 0.3, 0, inside ? 2.5 : 0, 0); g.uFx4.value.z = o.heat ?? 0;
    this.rayGain = o.rays ?? 0.5;
    const A = this.post.air, indoors = inside, vacuum = !indoors && (o.sky === 'space' || o.sky === 'cyber');
    const clear = o.rays === 0 ? 0.45 : 0.7 + 0.6 * (o.rays ?? 0.5);
    const dens = vacuum ? 0 : indoors ? 0.0006 : Math.min(0.004, 0.0008 + (o.dens ?? 0.004) * 0.3) * clear;
    A.uAir.value.set((S.vol ?? o.vol ?? dens) * (this.aloft ? 0.5 : 1), (o.shadowR ?? 38) * 1.5, this.groundY || 0, indoors ? 0 : this.aloft ? 0.01 : 0.04);
    A.uSunL.value.copy(L.sun).multiplyScalar(this.sun.intensity);
    A.uSunW.value.copy(this.sunDir);
    A.uGI.value.set(Math.min(0.55, this.sun.intensity * 0.25) * (indoors ? 0.7 : 1), o.gi ?? (indoors ? 0.9 : 0.6), S.haze ?? o.haze ?? (vacuum ? 0.001 : indoors ? 0.0022 : 0.003));
    this.post.down.uniforms.uThr.value.set(o.thr ?? 1.1, 0.6);
    U.uWet.value = o.wet ?? 0; U.uWind.value = o.wind ?? 1; U.uGlow.value = this.glowBase = o.glowK ?? 1;
    U.uLeafTint.value.set(o.leaf ?? 0xffffff);
    U.uSunC.value.copy(L.sun).multiplyScalar(this.sun.intensity);
    // a sky seen through a window does not light the room
    const amb = (L.zen.r + L.zen.g + L.zen.b) > 0 && !(indoors && o.ibl) ? L.zen.clone().lerp(L.hor, 0.5) : new THREE.Color(0.2, 0.2, 0.25);
    if (indoors && o.hemiC !== undefined) amb.lerp(new THREE.Color(o.hemiC).multiplyScalar(0.6), 0.5);
    this.hemi.color.copy(o.hemiC !== undefined ? new THREE.Color(o.hemiC) : amb); this.hemi.groundColor.set(o.bounce ?? 0x302820); this.hemi.intensity = (o.hemi ?? 0.3) * 0.8;
    look.fill.value.copy(amb).lerp(new THREE.Color(1, 1, 1), 0.5).multiplyScalar(o.fill ?? 0.12);
    if (o.fillC !== undefined) look.fill.value.set(o.fillC).multiplyScalar(o.fill ?? 0.12);
    look.rim.value.copy(o.rimC !== undefined ? new THREE.Color(o.rimC) : L.sun.clone().lerp(amb, 0.4)).multiplyScalar(o.rim ?? 0.25);
    this.fillBase = look.fill.value.clone(); this.rimBase = look.rim.value.clone(); this.hemiBase = this.hemi.color.clone();
    // light thrown back up off the ground, and a rim on every form
    const ground = this.groundC || new THREE.Color(0.16, 0.14, 0.12);
    const key = this.sun.color.clone().multiplyScalar(this.sun.intensity * Math.max(0.15, this.sunDir.y) / Math.PI);
    U.uBounce.value.copy(ground).multiply(key.add(amb.clone().multiplyScalar(0.6 * (o.amb ?? 1)))).multiplyScalar(o.bounceK ?? 0.9);
    U.uRimC.value.copy(look.rim.value).multiplyScalar(o.rimK ?? 0.35);
    U.uDust.value.copy(ground).lerp(new THREE.Color(0.32, 0.29, 0.25), 0.5);
    U.uEnv.value.set(this.aloft ? -1e4 : this.groundY || 0, o.noSky || o.ibl ? 0.35 : o.sky === 'space' ? 0.3 : 1, o.age ?? this.age ?? 1, (this.age ?? 1) < 0.5 && this.indoors ? 1 : 0);
    // without point lights, interiors lean on ambient light instead
    if (!this.q.lights && (o.noSky || o.ibl)) { this.hemi.intensity += 0.9; this.hemi.groundColor.lerp(this.hemi.color, 0.4); look.fill.value.multiplyScalar(1.4); this.fillBase.copy(look.fill.value); }
    // counter light from the far side of the key, low and soft
    const ck = (S.counter ?? o.counter ?? (indoors ? 0.35 : 0)) * (o.sunK ?? 1);
    this.counter.color.copy(o.counterC !== undefined ? new THREE.Color(o.counterC) : this.hemi.color.clone().lerp(L.sun, 0.5));
    this.counter.intensity = this.counterBase = ck * Math.max(0.6, L.power);
    const caz = (o.az ?? 0.8) + 2.4; this.counter.position.set(Math.cos(caz), 0.35, Math.sin(caz)); this.counter.target.position.set(0, 0, 0);
    if (!this.counter.visible && ck > 0) this.hemi.intensity += ck * 0.8;
    this.hemiI = this.hemi.intensity; this.envI = this.scene.environmentIntensity = (o.amb ?? 1) * (o.noSky || (o.ibl && this.indoors) ? 0.7 : 0.85) * (S.amb ?? 1);
    this.lampK = o.lampK ?? 1; this.pulse = o.pulse || 0; this.lampTint = o.lampTint !== undefined ? new THREE.Color(o.lampTint) : null;
    // the room's own box
    const box = indoors && this.set?.room;
    if (box) {
      const ext = Math.min(box[3] - box[0], box[5] - box[2]);
      g.uRoomLo.value.set(box[0], box[1], box[2], S.corners ?? o.corners ?? 0.35); g.uRoomHi.value.set(box[3], box[4], box[5], S.fall ?? o.ceilFall ?? 0.25);
      U.uRoomA.value.set(box[0], box[1], box[2], 1); U.uRoomB.value.set(box[3], box[4], box[5], 1);
      const gap = S.gap ?? Math.min(8, Math.max(3, ext / 2));
      U.uRoomC.value.set(S.tame ?? 1, S.ceilKey ?? 0.5, S.pools ?? o.pools ?? 0.25, gap);
    } else { g.uRoomLo.value.w = g.uRoomHi.value.w = 0; U.uRoomC.value.set(indoors ? S.tame ?? 1 : 0, 0, 0, 1); }
    this.shadowR = S.shadowR ?? o.shadowR ?? 38;
    if (this.userShadow) this.userShadow.base = this.shadowR; // whoever widens the box for large hulls returns it here
    this.sky.mesh.visible = !o.noSky;
    this.clear = new THREE.Color(o.noSky ? (o.fog ?? 0) : 0);
    this.inside = inside; this.vacuum = vacuum; this.exposure = g.uExp.value; this.fitK = o.expK || 1;
    const T = this.trim || {};
    g.uTone.value.set(o.toe ?? 0, o.shoulder ?? 0, o.vibrance ?? 0, o.shadeDesat ?? 0); g.uPivot.value = o.pivot ?? 0.5;
    this.metering = normMeter(T.meter, vacuum ? null : { ...METER, ...(inside ? {} : { key: 0.3, adapt: 0.35, range: [-0.4, 0.4] }) });
    if (T.meter === undefined && !inside && !vacuum && (o.stars || 0) > 0.2) this.metering = { key: 0.03, adapt: 0.4, range: [-0.4, 0.4] };
    // outdoors by day the sun stays the key and the rig only bounces a little light back
    const day = !inside && !vacuum && this.sun.intensity > 1.5;
    this.shotBase = mergeShot(SHOT_BASE, vacuum ? false : day ? { preset: 'natural', strength: 0.5, key: 0.35, fill: 0.5, keep: 1, keepSun: 1, rim: 0, shadow: 0, angle: 40, range: [25, 60], elevation: 5, side: 'broad', color: 0xfff0e0 } : null, ...[].concat(T.shotLight ?? []));
    this.shotLevel = T.level ?? 1;
    put(SL.set, T.fill ?? 1, T.grad ?? 1, T.contrast ?? 0, T.direct ?? 1);
    const ft = T.fillTint || [1, 1, 1]; put(SL.setT, ft[0], ft[1], ft[2], 1);
    put(SL.fire, T.fire ?? 1, T.refl ?? 1, T.alarm ?? 1, 1);
    const sf = T.surf || [1, 1, 1]; put(SL.surf, sf[0], sf[1], sf[2], T.surfSat ?? 1);
    this.calm = T.calm || 0; this.fireK = T.fireLight ?? 1; this.lampRange = T.lampRange ?? 1;
    this.rigMisc(0.8, 0.6);
    this.lampSat = T.lampSat ?? 1; this.lampHue = T.lampHue !== undefined ? new THREE.Color(T.lampHue) : null;
    this.giBase = { sun: this.sunBase, counter: this.counterBase, gi: A.uGI.value.y, cs: A.uGI.value.x, lo: g.uRoomLo.value.w, hi: g.uRoomHi.value.w, pool: U.uRoomC.value.z };
    this.gi?.fit(); this.applyGi();
  }
  // Where baked light stands in for the sun through the ceiling and the hand-made shading.
  applyGi() {
    const b = this.giBase, k = this.gi?.on ? this.gi.k : 0, g = this.post.grade, A = this.post.air;
    if (!b) return;
    const inside = k && this.gi.vol.m.inside ? k : 0;
    // the sun stays on indoors only to carry the shadows of people; materials take no light from it
    this.sun.intensity = this.sunBase = inside ? Math.max(b.sun, 0.5) : b.sun; this.counter.intensity = this.counterBase = b.counter * (1 - inside);
    this.sun.shadow.radius = inside ? GT.giShadowSoft : 2;
    U.uSunC.value.copy(this.sun.color).multiplyScalar(b.sun * (1 - inside)); A.uSunL.value.copy(U.uSunC.value);
    A.uGI.value.x = b.cs * (1 - inside); A.uGI.value.y = b.gi * (1 - 0.7 * k);
    g.uRoomLo.value.w = b.lo * (1 - 0.6 * inside); g.uRoomHi.value.w = b.hi * (1 - inside); U.uRoomC.value.z = b.pool * (1 - inside);
    this.handoff(this.B);
    const cards = this.stage?.cardMesh; if (cards?.material?.uniforms?.uK && this.q.lights) cards.material.uniforms.uK.value = 1 - 0.6 * inside;
  }
  preload(ch) { return this.q.bake ? this.gi.preload((ch?.scenes || []).map(s => s.set && bakeKey(s.set, s.stage?.variant || ''))) : null; }
  rigMisc(spec, refl) { const T = this.trim || {}; put(SL.misc, spec, refl, T.face ?? 1, T.faceRim ?? 1); }

  // ------------------------------------------------------------ hooks the view calls
  async enter(B, look, g, V) {
    this.B = B; this.g = g; this.view = V || this.view;
    this.syncStage();
    if (this.q.rig || this.level !== 'min') adoptTree(B.root);
    if (this.post.meter) this.post.meter.fresh = true;
    this.adoptT = 0;
    if (V?.stage) V.stage.userData.reactiveRoot = true;
    this.velocity?.reset(); this.post.taa?.reset();
    this.tendGlows(B);
    if (this.gi.vol) { this.gi.leave(); this.applyGi(); }
    await this.gi.enter(B);
    this.applyGi();
  }
  // Shared sets read the share of baked light on their next tick; give it to them now.
  handoff(B) {
    const U = B?.out?.stage?.U, k = this.gi.on ? this.gi.k : 0;
    if (U?.uDirK && B.bake) { const d = U.uDirK.value; d.y = k * (1 - (SEAMS.gi.fill ?? B.bake.keep ?? 0)); d.z = k * (SEAMS.gi.direct ?? B.bake.directK ?? 1); d.w = k; }
  }
  relight() { if (this.post.meter) this.post.meter.fresh = true; this.rig.fresh = true; }
  clearStage() { this.rig.clear(); this.standing = null; this.simGradeSeen = this.view?.g?.gradeTrim; this.simGrade = null; this.clearFlashes(); this.velocity?.clear(); this.post.taa?.reset(); }
  leave() { this.gi.leave(); this.B = this.g = null; }
  features() { return { shotlight: !!this.q.rig, meter: !!this.post.meter, taa: !!this.post.taa, baked: this.gi.on }; }
  // Gather frames of a held picture until it has converged.
  settle(n = this.settleFrames, focus) {
    const T = this.post.taa; if (!T || !n) return;
    this.cut = false; if (this.shot) this.shot.cut = false;
    const sm = this.r.shadowMap, auto = sm.autoUpdate;
    T.still = 0; this.settling = true;
    try {
      for (let i = 0; i < n; i++) { T.quiet = i < n - 1; this.render(0, focus); if (this.sun.shadow.map) sm.autoUpdate = false; }
    } finally { T.still = -1; T.quiet = false; this.settling = false; sm.autoUpdate = auto; this.held = true; }
  }
  // Copy the finished picture out.
  grab(canvas) {
    if (this.post.taa?.out && this.held) this.post.render(this.cam);
    else { this.cut = false; if (this.shot) this.shot.cut = false; this.render(0, this.view?.focus); }
    canvas.getContext('2d').drawImage(this.canvas, 0, 0);
  }
  // Soft halos that sets hang around lamps fade as the lens comes inside them.
  tendGlows(B) {
    const st = B.out?.stage; if (!st?.R?.glows || !GON.trim) return;
    for (const g of st.R.glows) {
      const m = g.material; if (!m?.vertexShader || m.userData.tended) continue;
      const at = 'c.xyz += normalize(-c.xyz) * r * .35;'; if (!m.vertexShader.includes(at)) continue;
      m.userData.tended = true;
      m.vertexShader = m.vertexShader.replace(at, `if (iE.w > .5) { float near = length(c.xyz) / max(r, 1e-3); k *= mix(.12, 1., smoothstep(.4, 2.5, near)); }\n          ${at}`);
      m.needsUpdate = true;
    }
  }
  shotLight(d) { return this.rig.set(d); }
  gradeTrim(t) { this.standing = t ?? null; }

  // Every steady source in the set, as { pos, color, i, range, name, fire }.
  sources() {
    const out = this._src; let n = 0;
    const add = (x, y, z, c, i, range, name, fire) => { const s = out[n] ||= { pos: new THREE.Vector3(), color: new THREE.Color() }; n++; s.pos.set(x, y, z); s.color.copy(c); s.i = i; s.range = range; s.name = name; s.fire = fire; };
    const keys = this.gi?.on && this.gi.lent?.keys;
    if (keys?.length) for (const q of keys) {
      const m = Math.max(q.c[0], q.c[1], q.c[2], 1e-4), g = this.gi._g; tc.setRGB(q.c[0] / m * g.r, q.c[1] / m * g.g, q.c[2] / m * g.b);
      add(q.p[0], q.p[1], q.p[2], tc, m * 0.4, Math.min(q.r, 16), q.name, !!q.flick);
    }
    for (const l of this.lights) {
      if (l.fx || !(l.i > 0) || (keys?.length && l.baked) || (this.B && !this.B.lights.includes(l))) continue; // blades and carried lamps motivate nothing
      this.lampColor(l, tc);
      add(l.pos.x, l.pos.y, l.pos.z, tc, l.i * (l.k ?? 1) * (this.lampK ?? 1) * this.dim, l.range, l.name, !!l.fire || (!!l.flicker && !this.inside));
    }
    for (const l of this.fxLights) if (l.fire && l.i > 0.01) { this.lampColor(l, tc); add(l.pos.x, l.pos.y, l.pos.z, tc, l.i * (this.fireK ?? 1), l.range, 'fire', true); }
    const st = this.B?.out?.stage;
    if (st?.lights && this.inside) for (const l of st.lights) {
      if (l.real || !l.u) continue;
      const u = l.u, m = Math.max(u.x, u.y, u.z); if (m < 0.02) continue;
      const to = l.to || l.p; tc.setRGB(u.x / m, u.y / m, u.z / m);
      add((l.p[0] + to[0]) / 2, (l.p[1] + to[1]) / 2, (l.p[2] + to[2]) / 2, tc, m * 6, l.r * 1.3, l.name, false);
    }
    out.length = n; return out;
  }
  // Shared sets flood the room red in an alarm; keep that to an accent.
  calmAlarm() {
    const T = this.trim, st = this.B?.out?.stage; if (!st?.U?.uTint || !(T?.alarm < 1)) return;
    const t = st.U.uTint.value, dg = 1 - t.g / Math.max(t.r, 1e-3), db = 1 - t.b / Math.max(t.r, 1e-3);
    const a = Math.min(1, Math.max(0, dg / (T.alarmDepth ?? 0.35))), sf = T.surf || [1, 1, 1], k = 0.8;
    put(SL.surf, sf[0], sf[1] / (1 - Math.min(0.6, Math.max(0, dg)) * k), sf[2] / (1 - Math.min(0.6, Math.max(0, db)) * k), T.surfSat ?? 1);
    slot(SL.fire)[3] = 1 / (1 - 0.6 * a);
    this.alarmed = a;
  }
  lampColor(l, out) {
    out.set(l.color);
    if (this.alarmed > 0.3 && this.trim?.alarm < 1 && out.r > out.g * 6) out.lerp(tc2.setRGB(1, 0.8, 0.7), 0.65);
    if (this.lampSat !== 1 && this.lampSat !== undefined) { const y = lum(out); out.setRGB(y + (out.r - y) * this.lampSat, y + (out.g - y) * this.lampSat, y + (out.b - y) * this.lampSat); }
    if (this.lampHue) out.multiply(this.lampHue);
    if (this.lampTint) out.lerp(this.lampTint, this.env?.o.lampTintK ?? 0.75);
    return out;
  }
  // Ambient irradiance arriving at a point.
  ambientAt(p) {
    const A = this._amb, c = A.c.setRGB(0, 0, 0);
    const baked = this.gi?.ambient?.(p, c);
    if (!baked) {
      const e = this.envMean?.side; if (e) { c.copy(e).multiplyScalar(Math.PI * this.scene.environmentIntensity); }
      c.r += (this.hemi.color.r + this.hemi.groundColor.r) * 0.5 * this.hemi.intensity; c.g += (this.hemi.color.g + this.hemi.groundColor.g) * 0.5 * this.hemi.intensity; c.b += (this.hemi.color.b + this.hemi.groundColor.b) * 0.5 * this.hemi.intensity;
      if (this.counter.visible) { const k = this.counter.intensity * 0.4; c.r += this.counter.color.r * k; c.g += this.counter.color.g * k; c.b += this.counter.color.b * k; }
    }
    const f = look.fill.value, k = Math.PI * 0.7 * (this.trim?.face ?? 1) * (baked ? 0.15 : 1);
    c.r += f.r * k; c.g += f.g * k; c.b += f.b * k;
    A.l = lum(c); return A;
  }

  // Static point lights are virtual; the nearest few get real lights.
  setLights(list) { this.lights = list; this.fresh = true; }
  flashLight(pos, color, intensity, range = 14, life = 0.12) {
    if (!this.pool.length) return;
    this.flashes ||= [];
    const cap = Math.min(4, Math.max(1, this.pool.length >> 1));
    if (this.flashes.length >= cap) { // give way to the stronger flash
      let w = 0; this.flashes.forEach((f, i) => { if (f.i * f.life / f.max < this.flashes[w].i * this.flashes[w].life / this.flashes[w].max) w = i; });
      const f = this.flashes[w]; if (f.i * f.life / f.max > intensity) return; this.flashes.splice(w, 1);
    }
    this.flashes.push({ pos: new THREE.Vector3(pos.x, pos.y, pos.z), color: new THREE.Color(color), i: intensity, range, life, max: life });
  }
  // Flashes belong to the set they were lit in; a capital ship's flash would white out the next room.
  clearFlashes() { this.flashes = []; }
  // The effects clock ages flashes, so they burn out even while frames go undrawn. The next frame then leaves them be.
  ageFlashes(dt) { if (this.flashes?.length) { for (const f of this.flashes) f.life -= dt; this.flashes = this.flashes.filter(f => f.life > 0); } this.aged = true; }
  // A moving light owned by an effect. Change pos, color, i, range freely; call off() when done.
  fxLight(color = 0xffffff, i = 10, range = 10) {
    const l = { pos: new THREE.Vector3(), color: new THREE.Color(color), i, range, fx: true, off: () => { const k = this.fxLights.indexOf(l); if (k >= 0) this.fxLights.splice(k, 1); } };
    this.fxLights.push(l); return l;
  }

  updateLights(dt, focus) {
    if (!this.pool.length) return;
    const act = [];
    const burn = this.aged ? 0 : dt; this.aged = false;
    if (this.flashes) { for (const f of this.flashes) { f.life -= burn; if (f.life > 0) { const u = f.life / f.max; act.push({ ...f, k: u * u * (3 - 2 * u) }); } } this.flashes = this.flashes.filter(f => f.life > 0); }
    this.flashing = act.length;
    // rank by how much each light matters at the focus
    const rank = l => { const d = l.pos.distanceToSquared(focus), r = l.range || 20; return d / (r * r) - (l.fx ? 0.6 : 0) - (l.pri || 0); };
    const near = [];
    for (const l of this.fxLights) if (l.i > 0.01) near.push({ l, d: rank(l) });
    const fxCap = Math.max(1, Math.ceil(this.pool.length / 2));
    if (near.length > fxCap) { near.sort((a, b) => a.d - b.d); near.length = fxCap; }
    for (const l of this.lights) if (l.i > 0 && l.bake !== 'only' && !l.giOff) near.push({ l, d: l.pos.distanceToSquared(focus) / 196 - (l.pri || 0) });
    near.sort((a, b) => a.d - b.d);
    const room = this.pool.length - act.length, t = this.time;
    const edge = near.length > room ? near[room].d : Infinity;
    for (let n = 0; n < near.length && n < room; n++) {
      const { l, d } = near[n];
      let k = l.flicker ? 0.82 + 0.12 * Math.sin(t * 13 + l.pos.x) * Math.sin(t * 7.3 + l.pos.z) + 0.06 * Math.sin(t * 23.1 + l.pos.y * 3) : 1;
      if (l.pulse) k *= 0.55 + 0.45 * Math.sin(t * l.pulse + (l.phase || 0));
      if (l.k !== undefined) k *= l.k;
      if (!l.fx) k *= (this.lampK ?? 1) * this.dim;
      else if (l.fire) k *= this.fireK ?? 1;
      // lights about to lose their place fade, so swaps do not pop
      if (edge < Infinity && !l.fx) k *= Math.min(1, 0.35 + (edge - d) * 4);
      const own = !l.fx && this.B?.lights.includes(l) !== false && !l.keep;
      // a self-baked set's own lamps only add highlights to its surfaces once its light reaches the people
      const lent = !!l.baked && !!this.gi?.on;
      act.push({ pos: l.pos, color: l.color, i: l.i, range: own && l.flicker ? l.range * (this.lampRange ?? 1) : l.range, k, haze: lent ? 0.3 : l.haze, fx: l.fx, fire: l.fire, own, vis: lent ? 0 : 1 });
    }
    this.pool.forEach((p, i) => {
      const a = act[i];
      if (i < 8) { slot(SL.lamp + (i >> 2))[i & 3] = a?.own ? 1 : 0; this.gi?.lamp(i, a?.vis ?? 1); }
      if (!a) { p.intensity = 0; return; }
      p.position.copy(a.pos); if (i >= this.flashing && (!a.fx || a.fire)) this.lampColor(a, p.color); else p.color.set(a.color); p.intensity = a.i * a.k; p.distance = a.range; p.userData.haze = a.haze ?? 1;
    });
  }

  render(dt, focus) {
    const { r, cam, sun } = this;
    this.syncStage();
    this.time += dt; U.uTime.value = this.time; this.sky.u.uTime.value = this.time;
    cam.updateMatrixWorld();
    focus ||= cam.position;
    if (this.q.shadow) {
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
    this.alarmed = 0; this.calmAlarm();
    this.gi.update(dt);
    this.updateLights(dt, focus);
    const V = this.stage?.V;
    if (this.sunBase !== undefined && (this.pulse || this.dim !== 1 || this.dimmed)) {
      const p = (this.pulse ? 1 - this.pulse * (0.5 + 0.5 * Math.sin(this.time * 4.2) * (V?.opts?.flash ?? 1)) : 1) * this.dim;
      sun.intensity = this.sunBase * p; this.counter.intensity = this.counterBase * p; this.hemi.intensity = this.hemiI * (0.4 + 0.6 * p);
      this.scene.environmentIntensity = this.envI * (0.3 + 0.7 * p); this.dimmed = this.dim !== 1;
    }
    U.uSunV.value.copy(this.sunDir).transformDirection(cam.matrixWorldInverse);
    const g = this.post.grade;
    g.uCamW.value.copy(cam.matrixWorld); g.uCamP.value.copy(cam.position);
    const sd = this.sky.u.uSunDir.value;
    tmp.copy(sd).multiplyScalar(1000).add(cam.position).project(cam);
    const facing = cam.getWorldDirection(fwd).dot(sd), edge = Math.max(Math.abs(tmp.x), Math.abs(tmp.y));
    const vis = this.sky.mesh.visible && this.sun.intensity > 0.3 && facing > 0 ? 1 - THREE.MathUtils.smoothstep(edge, 0.9, 1.5) : 0;
    g.uSun.value.set(tmp.x * 0.5 + 0.5, tmp.y * 0.5 + 0.5, vis, this.rayGain);
    g.uTime.value = this.time;
    // sepia arrives folded into desaturation and gain; take it apart again for a proper toned print
    const q = V?.g?.grade, f4 = g.uFx4.value;
    if (q && q.sepia > 0 && V.baseGain) { f4.x = q.sepia; f4.y = q.desat || 0; f4.w = 1; g.uGain.value.copy(V.baseGain); }
    else if (f4.w > 0) { f4.x = f4.y = 0; f4.w = -1; }
    const T = this.post.taa, again = this.settling && T.still > 0;
    this.held = false;
    if (!again) this.direct(dt);
    put(SL.on, 1, T ? T.phase : 0, T ? 1 : 0, T ? GT.taaLodBias - Math.log2(T.ratio || 1) : 0);
    if (this.mirror.on && !again) { if (T) put(SL.on, 1, 0, 0, 0); this.mirror.render(); if (T) put(SL.on, 1, T.phase, 1, GT.taaLodBias - Math.log2(T.ratio || 1)); }
    r.autoClear = true; r.setRenderTarget(this.post.scene); r.setClearColor(this.clear || 0, 1);
    if (T) {
      // ships cross in a frame what people walk in a minute
      const reach = this.aloft ? Math.max(1, cam.position.distanceTo(focus) * 0.1) : 1;
      if (T.begin(cam, !!this.cut, reach)) this.velocity.reset();
      T.shutter = GON.blur && this.q.blur ? shutterFor(dt, this.view?.opts?.motion ?? 1) : 0;
      this.velocity.begin(true); this.watching = true; T.apply(cam);
      try { r.render(this.scene, cam); } finally { this.watching = false; this.velocity.on = false; T.restore(cam); }
      T.pending = true;
    } else r.render(this.scene, cam);
    const A = this.post.air;
    if (this.follow) { U.uEnv.value.x = focus.y; A.uAir.value.z = focus.y; }
    A.uCamW.value.copy(cam.matrixWorld); A.uCamP.value.copy(cam.position); A.uSunV.value.copy(U.uSunV.value); A.uClock.value = this.time;
    A.tShadow.value = sun.shadow.map?.depthTexture || null; A.uShadowM.value.copy(sun.shadow.matrix);
    if (!A.tShadow.value) A.uAir.value.x = 0;
    A.uLamp.value.forEach((v, i) => {
      const l = this.pool[i];
      if (!l || l.intensity <= 0) { v.w = 0; return; }
      v.set(l.position.x, l.position.y, l.position.z, Math.min(l.distance || 20, 30) * 0.5);
      // brief flashes barely light the air
      A.uLampC.value[i].copy(l.color).multiplyScalar(Math.min(l.intensity, 60) * (i < this.flashing ? 0.15 : l.userData.haze ?? 1));
    });
    this.post.render(cam);
  }

  // Shot light, metering and grade trims for this frame.
  direct(dt) {
    const V = this.view, g = V?.g, G = this.post.grade;
    if (this.level !== 'min' && V?.stage && (this.adoptT -= dt || 0.001) <= 0) { this.adoptT = 1; adoptTree(V.stage); }
    if (this.q.rig) this.rig.update(dt);
    if (g && g.gradeTrim !== this.simGradeSeen) this.simGradeSeen = this.simGrade = g.gradeTrim;
    const shotGrade = this.q.rig ? this.rig.grade : this.shot?.light?.grade;
    const m = this._grade = mixGrade([this.trim?.gradeTrim, this.simGrade, this.standing, shotGrade], this._grade);
    G.uTrim.value.set(m.gain[0], m.gain[1], m.gain[2], m.black); G.uTrim2.value.set(m.contrast, m.sat, m.vignette, m.bloom);
    if (this.post.meter) {
      const M = this.post.metering ||= { face: null, f: [0, 0, 0] };
      M.m = this.metering; M.exp = this.exposure / (this.fitK || 1); M.dt = dt; M.cut = !!this.cut;
      if (this.cut && this.capture) this.post.meter.fresh = true;
      M.flash = this.flashing > 0 || G.uFx.value.z > 0.02 || G.uFx5.value.y > 0.02 || G.uFx3.value.w > 0.02;
      M.veil = G.uVeil.value.y > 0; M.face = null;
      const S = this.shot;
      if (S?.subject?.isActor && S.cine) { tmp.copy(S.eye).project(this.cam); if (Math.abs(tmp.x) < 1 && Math.abs(tmp.y) < 1 && tmp.z < 1) { M.f[0] = tmp.x * 0.5 + 0.5; M.f[1] = tmp.y * 0.5 + 0.5; M.f[2] = Math.min(0.5, Math.max(0.06, 0.25 / (S.dist * Math.tan(this.cam.fov * Math.PI / 360)))); M.face = M.f; } }
    }
  }
}
