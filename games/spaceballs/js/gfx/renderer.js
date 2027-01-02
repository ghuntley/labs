// WebGL context, quality presets, sun shadows and environment lighting.
import * as THREE from './three.js';
import { Post } from './post.js';
import { Sky } from './sky.js';
import { U, settings, setRelief, easeRelief } from './materials.js';
import { cfg } from '../app/assets.js';
import { look } from './materials.js';
import { SKIES } from './baked.js';
import { Mirror } from './mirror.js';

// pom: relief tier; vol: volumetric light steps; gi: screen-space bounce and contact shadows; dress: clutter and decals;
// mirror: size of floor reflections (0 off); stars: share of the star catalogue
export const QUALITY = {
  min: { name: 'Minimal', pom: 0, vol: 0, gi: 0, dress: 0, scale: 0.5, maxPx: 0.16e6, msaa: 0, bloom: 0, ao: 0, rays: 0, flare: 0, blur: 0, dof: 0, shadow: 0, fx: 0.3, detail: 0, grass: 0, density: 0.3, lights: 0, aniso: 1, fxaa: false, skyBake: 256, mirror: 0, stars: 0.3 },
  low: { name: 'Low', pom: 1, vol: 0, gi: 0, dress: 0.5, scale: 0.75, maxPx: 0.9e6, msaa: 0, bloom: 4, ao: 0, rays: 0, flare: 0, blur: 0, dof: 0, shadow: 1024, fx: 0.5, detail: 0, grass: 0.35, density: 0.6, lights: 2, aniso: 2, skyBake: 512, mirror: 0, stars: 0.5 },
  medium: { name: 'Medium', pom: 2, vol: 10, gi: 1, dress: 0.8, scale: 1, maxPx: 1.5e6, msaa: 0, bloom: 5, ao: 1, rays: 1, flare: 0, blur: 0, dof: 1, shadow: 2048, fx: 0.8, detail: 1, grass: 0.7, density: 0.85, lights: 4, aniso: 4, skyBake: 1024, mirror: 0, stars: 0.8 },
  high: { name: 'High', pom: 3, vol: 18, gi: 2, dress: 1, scale: 1, maxPx: 2.4e6, msaa: 4, bloom: 6, ao: 1, rays: 1, flare: 1, blur: 1, dof: 2, shadow: 2048, fx: 1, detail: 1, grass: 1, density: 1, lights: 6, aniso: 8, mirror: 0.4, stars: 1 },
  ultra: { name: 'Ultra', pom: 3, vol: 28, gi: 2, dress: 1.2, scale: 1.25, maxPx: 4.2e6, msaa: 4, bloom: 6, ao: 1, rays: 1, flare: 1, blur: 1, dof: 2, shadow: 4096, fx: 1.3, detail: 1, grass: 1.5, density: 1.2, lights: 8, aniso: 16, mirror: 0.6, stars: 1 },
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
    this.setQuality(QUALITY[level] ? level : this.auto);
  }

  setQuality(level) {
    this.level = level; const q = this.q = { ...QUALITY[level] };
    this.post?.dispose();
    this.post = new Post(this.r, q);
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
    this.dyn = 1; this.w = 0;
    if (this.cssW) this.resize(this.cssW, this.cssH, this.dpr);
  }

  resize(w, h, dpr = 1) {
    this.cssW = w; this.cssH = h; this.dpr = dpr;
    let s = Math.min(dpr, 2) * this.q.scale;
    const px = w * h * s * s; if (px > this.q.maxPx) s *= Math.sqrt(this.q.maxPx / px);
    if (this.fixed) s = this.fixed;
    s *= this.dyn; 
    easeRelief(this.dyn < 0.95 ? Math.max(0.5, this.dyn - 0.1) : 1); this.post.eased = this.dyn < 0.85;
    const W = Math.max(16, Math.round(w * s)), H = Math.max(16, Math.round(h * s));
    if (W === this.w && H === this.h) return;
    this.w = W; this.h = H;
    this.r.setSize(W, H, false); this.post.setSize(W, H);
    this.cam.aspect = w / h; this.cam.updateProjectionMatrix();
  }

  // What the place is made of, for bounce light and weathering: { ground: Color, y, age, indoors }.
  setPlace(p = {}) { this.placeGround = p.ground || null; this.groundC = p.ground || null; this.groundY = p.y || 0; this.age = p.age ?? 1; this.indoors = !!p.indoors; this.aloft = !!p.aloft; this.follow = !!p.follow; }

  // What the built set tells the renderer: { room: [x0,y0,z0,x1,y1,z1], ground: Color, mirror, light: {...} }.
  setStage(s) {
    this.set = s || null;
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
  async setEnv(o) {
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
    for (const l of this.lights) if (l.i > 0) near.push({ l, d: l.pos.distanceToSquared(focus) / 196 - (l.pri || 0) });
    near.sort((a, b) => a.d - b.d);
    const room = this.pool.length - act.length, t = this.time;
    const edge = near.length > room ? near[room].d : Infinity;
    for (let n = 0; n < near.length && n < room; n++) {
      const { l, d } = near[n];
      let k = l.flicker ? 0.82 + 0.12 * Math.sin(t * 13 + l.pos.x) * Math.sin(t * 7.3 + l.pos.z) + 0.06 * Math.sin(t * 23.1 + l.pos.y * 3) : 1;
      if (l.pulse) k *= 0.55 + 0.45 * Math.sin(t * l.pulse + (l.phase || 0));
      if (l.k !== undefined) k *= l.k;
      if (!l.fx) k *= (this.lampK ?? 1) * this.dim;
      // lights about to lose their place fade, so swaps do not pop
      if (edge < Infinity && !l.fx) k *= Math.min(1, 0.35 + (edge - d) * 4);
      act.push({ pos: l.pos, color: l.color, i: l.i, range: l.range, k, haze: l.haze, fx: l.fx });
    }
    this.pool.forEach((p, i) => {
      const a = act[i];
      if (!a) { p.intensity = 0; return; }
      p.position.copy(a.pos); p.color.set(a.color); if (this.lampTint && i >= this.flashing && !a.fx) p.color.lerp(this.lampTint, 0.75); p.intensity = a.i * a.k; p.distance = a.range; p.userData.haze = a.haze ?? 1;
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
    if (this.mirror.on) this.mirror.render();
    r.autoClear = true; r.setRenderTarget(this.post.scene); r.setClearColor(this.clear || 0, 1);
    r.render(this.scene, cam);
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
}
