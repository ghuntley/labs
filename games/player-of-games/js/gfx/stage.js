// Renderer, isometric camera, lighting moods and quality presets.
import * as THREE from 'three';
import { Post } from './post.js';
import { atmos, setTier } from './atmos.js';
import { POM_LEVELS } from './pom.js';
import { FX } from './fx.js';
import { makeSky } from './sky.js';
import { pixels, modelLight } from './models.js';
import { tex, setAniso } from './assets.js';
import { light as peopleLight } from './people.js';
import { clamp, damp, rnd, R, TAU } from '../util.js';
import { T } from '../../core/tuning.js';

export const QUALITY = {
  min: { label: 'Minimal', pr: 0.5, maxPx: 0.4e6, shadow: 0, post: false, particles: 0.25, fxLights: 0, lights: 0, crowd: 0.3, detail: 0, clutter: 0 },
  low: { label: 'Low', pr: 1.25, maxPx: 1.0e6, shadow: 1024, post: false, particles: 0.5, fxLights: 0, lights: 2, crowd: 0.5, detail: 0, clutter: 0.4 },
  medium: { label: 'Medium', pr: 1.25, maxPx: 2.1e6, shadow: 2048, post: true, bloom: 5, ao: 6, aoDiv: 3, contact: 6, vol: 8, volDiv: 4, dof: 8, msaa: 0, particles: 0.75, fxLights: 1, lights: 4, crowd: 0.75, detail: 1, clutter: 0.7 },
  high: { label: 'High', pr: 1.5, maxPx: 3.7e6, shadow: 2048, post: true, bloom: 6, ao: 10, contact: 10, gi: 1, vol: 16, volDiv: 3, dof: 16, msaa: 4, particles: 1, fxLights: 2, lights: 6, crowd: 1, detail: 1, clutter: 1 },
  ultra: { label: 'Ultra', pr: 2, maxPx: 8.3e6, shadow: 4096, post: true, bloom: 6, ao: 16, contact: 14, gi: 1, vol: 28, volDiv: 2, dof: 24, msaa: 4, particles: 1.3, fxLights: 3, lights: 8, crowd: 1.2, detail: 1, clutter: 1.3 },
};

export function guessQuality(renderer) {
  const gl = renderer.getContext(), ext = gl.getExtension('WEBGL_debug_renderer_info');
  const name = String(ext ? gl.getParameter(ext.UNMASKED_RENDERER_WEBGL) : gl.getParameter(gl.RENDERER));
  if (/swiftshader|llvmpipe|softpipe|software|basic render/i.test(name)) return 'low';
  if (matchMedia('(pointer: coarse)').matches) return /apple gpu|adreno \(tm\) [789]|xclipse|mali-g[67][12]|mali-g7[1-9]|immortalis/i.test(name) ? 'medium' : 'low';
  if (/intel/i.test(name) && !/arc/i.test(name)) return 'medium';
  if (/mali|adreno|powervr/i.test(name)) return 'low';
  return 'high';
}

// sun: [azimuth°, elevation°]; bg: [top, bottom] backdrop; fog; stars 0..1; clouds 0..1
// dome: [zenith, horizon, sun strength, ridge colour] for open-air views
// air: density of the haze that catches shafts of light. age: how weathered such places are.
const AIR = { day: 0.35, desert: 0.6, gold: 1.0, grey: 0.6, storm: 0.9, night: 0.7, dawn: 1.2, winter: 0.9, room: 0.8, hall: 1, white: 0.6, ship: 0.6, space: 0, empire: 1.1, city: 1.3, cave: 1.3, club: 1.3, castle: 1.2, fire: 1.5, ash: 1.4, board: 0.4 };
const M = (env, o) => ({ env, envI: 0.8, sun: [140, 50], sunC: '#fff1dc', sunI: 3, sky: '#9fb4d0', gnd: '#4a3c30', fill: 0.35, bg: ['#1a2230', '#07090d'], fog: '#1a2230', exp: 1, tint: [1, 1, 1], sat: 1.06, stars: 0, clouds: 0, rim: [0.3, 0.35, 0.45], bloom: 0.5, lamps: 1, ...o });
export const MOODS = {
  day: M('day', { sun: [130, 48], sunI: 3.2, bg: ['#7d9cc0', '#3c4c60'], fog: '#8aa0b8', clouds: 0.5, exp: 0.95, dome: ['#3f74b8', '#b4c8dc', 1, '#4a5e6a'] }),
  desert: M('day', { sun: [120, 42], sunC: '#ffe2b8', sunI: 3.4, sky: '#a8c0e0', gnd: '#8a6040', bg: ['#c8a888', '#6a5040'], fog: '#c8a888', clouds: 0.25, exp: 0.92, tint: [1.03, 1, 0.96], dome: ['#4a78b0', '#d8c0a0', 1, '#8a6448'] }),
  gold: M('dusk', { sun: [150, 24], sunC: '#ffb070', sunI: 3.4, envI: 0.75, sky: '#8090c0', gnd: '#503020', fill: 0.45, bg: ['#6a4a60', '#1c1420'], fog: '#8a5a50', clouds: 0.5, rim: [0.6, 0.4, 0.3], dome: ['#3c4a78', '#e09a68', 1, '#4a3440'] }),
  grey: M('grey', { sun: [140, 60], sunC: '#c8d4e4', sunI: 1.6, envI: 1.1, sky: '#a0a8b4', gnd: '#3a3a38', bg: ['#5a626c', '#22262c'], fog: '#5e6670', clouds: 0.8, sat: 0.92, dome: ['#6a7480', '#98a0a8', 0.2, '#3a424a'] }),
  storm: M('grey', { sun: [140, 60], sunC: '#a8b8d0', sunI: 1.3, envI: 0.85, fill: 0.5, bg: ['#2c323c', '#0e1014'], fog: '#30363e', clouds: 0.9, sat: 0.85, exp: 1.15, rim: [0.4, 0.5, 0.7], dome: ['#2a303a', '#4c5460', 0.1, '#1c2026'] }),
  night: M('night', { sun: [150, 45], sunC: '#8aa8ff', sunI: 1.5, envI: 0.5, sky: '#405080', gnd: '#181420', fill: 0.6, bg: ['#101a30', '#04060c'], fog: '#121a2c', stars: 0.8, clouds: 0.25, exp: 1.3, rim: [0.35, 0.5, 0.9], bloom: 0.7, dome: ['#060c1c', '#1c2a48', 0.5, '#0a101c'] }),
  dawn: M('dusk', { sun: [210, 20], sunC: '#ffc8a0', sunI: 2.6, envI: 0.85, sky: '#8098c8', fill: 0.45, bg: ['#58688c', '#1e2030'], fog: '#6a7090', clouds: 0.5, dome: ['#4a6090', '#e0b0a0', 0.9, '#4a4a60'] }),
  winter: M('night', { sun: [150, 40], sunC: '#a8c0ff', sunI: 1.5, envI: 0.6, sky: '#6080b0', gnd: '#303848', fill: 0.6, bg: ['#14243a', '#060a12'], fog: '#1a2a40', stars: 0.9, exp: 1.2, rim: [0.4, 0.7, 0.9], bloom: 0.7, dome: ['#081428', '#24384e', 0.4, '#101a28'] }),
  room: M('room', { sun: [130, 50], sunC: '#ffd8a8', sunI: 2.4, envI: 0.85, sky: '#c0a890', gnd: '#30241c', fill: 0.45, bg: ['#1c1612', '#080605'], fog: '#140f0c', exp: 1.15, rim: [0.5, 0.38, 0.28] }),
  hall: M('hall', { sun: [130, 55], sunC: '#ffe6c4', sunI: 2.6, envI: 0.9, sky: '#c8b8a0', gnd: '#3a2c20', bg: ['#241a14', '#0a0705'], fog: '#1c140e', rim: [0.5, 0.42, 0.3] }),
  white: M('studio', { sun: [130, 58], sunC: '#fff6ea', sunI: 2.5, envI: 0.85, sky: '#d0d4dc', gnd: '#6a5a48', bg: ['#3a3c42', '#141518'], fog: '#34363c', exp: 0.95 }),
  ship: M('studio', { sun: [130, 60], sunC: '#e8f0ff', sunI: 2.2, envI: 0.85, sky: '#a0b8d8', gnd: '#30343c', bg: ['#0e1622', '#04060a'], fog: '#0e1622', rim: [0.3, 0.5, 0.8], stars: 0.6 }),
  space: M('studio', { sun: [120, 35], sunC: '#fff4e8', sunI: 3.6, envI: 0.35, sky: '#6070a0', gnd: '#201820', fill: 0.3, bg: ['#0a0e1c', '#020306'], fog: '#05070e', stars: 1, clouds: 0.35, rim: [0.4, 0.5, 0.8], bloom: 0.7, nofog: 1, glow: '#3a3a80', glowK: 0.32 }),
  empire: M('dusk', { sun: [150, 30], sunC: '#ff9a50', sunI: 3.2, envI: 0.7, sky: '#a07060', gnd: '#2a1810', fill: 0.5, bg: ['#7a3a18', '#140a08'], fog: '#6a3418', clouds: 0.6, rim: [0.7, 0.4, 0.2], tint: [1.04, 0.99, 0.94], dome: ['#2a1a18', '#c0682c', 1, '#3a2018'] }),
  city: M('city', { sun: [150, 50], sunC: '#8090c0', sunI: 1.3, envI: 0.8, sky: '#504868', gnd: '#201818', fill: 0.7, bg: ['#1c1620', '#08060a'], fog: '#1c1620', clouds: 0.4, exp: 1.35, rim: [0.6, 0.45, 0.6], bloom: 0.75, dome: ['#0c0a12', '#3a2830', 0, '#120e14'], glow: '#ff8040', glowK: 0.06 }),
  cave: M('hall', { sun: [130, 65], sunC: '#ffe0c0', sunI: 1.8, envI: 0.8, sky: '#c0a0b0', gnd: '#302028', fill: 0.55, bg: ['#2a1c24', '#0a0608'], fog: '#2a1c24', exp: 1.2, rim: [0.8, 0.3, 0.5], bloom: 0.75 }),
  club: M('city', { sun: [130, 60], sunC: '#ff70b0', sunI: 1.8, envI: 0.7, sky: '#c04080', gnd: '#201028', fill: 0.8, bg: ['#2a0a1c', '#0a0208'], fog: '#2a0a1c', exp: 1.3, rim: [1.0, 0.3, 0.6], bloom: 0.8 }),
  castle: M('hall', { sun: [140, 50], sunC: '#ffc890', sunI: 2.6, envI: 0.8, sky: '#a09080', gnd: '#2a2018', fill: 0.45, bg: ['#1e1612', '#080605'], fog: '#1a1410', exp: 1.15, rim: [0.6, 0.4, 0.25] }),
  fire: M('dusk', { sun: [160, 22], sunC: '#ff7030', sunI: 3.4, envI: 0.55, sky: '#c06030', gnd: '#301008', fill: 0.6, bg: ['#8a2a08', '#1a0604'], fog: '#7a2a10', clouds: 0.8, exp: 1.05, rim: [1.2, 0.45, 0.15], bloom: 0.8, tint: [1.06, 0.96, 0.9], dome: ['#2a0c08', '#d04a14', 0.3, '#2a0e08'], glow: '#ff5010', glowK: 0.4 }),
  ash: M('grey', { sun: [150, 40], sunC: '#c8b0e0', sunI: 1.9, envI: 0.85, sky: '#9088a0', gnd: '#2a2828', fill: 0.45, bg: ['#4a4058', '#16141a'], fog: '#4a4450', clouds: 0.6, sat: 0.75, dome: ['#3a3444', '#6e6478', 0.5, '#2a2630'] }),
  board: M('studio', { sun: [125, 52], sunC: '#fff0dc', sunI: 3.0, envI: 0.8, sky: '#a8b8d8', gnd: '#3a3028', bg: ['#1a2030', '#06070b'], fog: '#141a26', stars: 0.5, clouds: 0.3, rim: [0.4, 0.45, 0.6] }),
};

const _v = new THREE.Vector3(), _r = new THREE.Raycaster(), _pl = new THREE.Plane(new THREE.Vector3(0, 1, 0), 0);

export class Stage {
  constructor(canvas, quality, o = {}) {
    this.canvas = canvas;
    const r = this.renderer = new THREE.WebGLRenderer({ canvas, antialias: false, powerPreference: 'high-performance', stencil: false, preserveDrawingBuffer: !!o.preserve });
    this.auto = guessQuality(r);
    if (o.cap > 0) { const order = Object.keys(QUALITY); this.auto = order[Math.max(0, order.indexOf(this.auto) - o.cap)]; }
    this.fixed = !!o.fixed;
    this.scene = new THREE.Scene(); this.scene.fog = new THREE.FogExp2(0, 0);
    this.world = new THREE.Group(); this.scene.add(this.world);
    this.camera = new THREE.PerspectiveCamera(T.camFovDeg, 16 / 9, 1, 400);
    // camera rig: target on the ground, yaw, pitch, half-height in metres
    this.cam = { x: 0, y: 0, z: 0, yaw: Math.PI / 4, pitch: T.camPitchDeg * Math.PI / 180, size: 8 };
    this.goal = { ...this.cam }; this.bounds = 20; this.zoom = [3, 20]; this.shift = [0, 0]; this.shiftNow = [0, 0];
    this.sun = new THREE.DirectionalLight(0xffffff, 3); this.scene.add(this.sun, this.sun.target);
    this.fill = new THREE.HemisphereLight(0x8899bb, 0x443322, 0.3); this.scene.add(this.fill);
    this.pmrem = new THREE.PMREMGenerator(r); this.envs = {};
    this.time = 0; this.scale = 1; this.trauma = 0; this.opts = { shake: 1, flash: 1, motion: 1 };
    this.sunDir = new THREE.Vector3(0, 1, 0); this.shadowExt = 16; this.fade = 0; this.fadeGoal = 0; this.flash = new THREE.Vector3();
    this.lamps = []; this.lampSpots = []; this.w = 2; this.h = 2; this.follow = T.camFollowPerS; this.reach = 80; this.drift = { yaw: 0, size: 0 };
    this.setQuality(QUALITY[quality] ? quality : this.auto);
  }

  async load() {
    this.noise = await tex('noise.webp', { srgb: false });
    this.bg = makeSky(this.noise, atmos.uTime); this.scene.add(this.bg);
  }

  setQuality(name) {
    this.level = name; const q = this.q = QUALITY[name], r = this.renderer;
    r.shadowMap.enabled = q.shadow > 0; r.shadowMap.type = THREE.PCFSoftShadowMap;
    r.toneMapping = q.post ? THREE.NoToneMapping : THREE.ACESFilmicToneMapping;
    this.sun.castShadow = q.shadow > 0;
    const s = this.sun.shadow; s.map?.dispose(); s.map = null; s.mapSize.set(q.shadow || 512, q.shadow || 512); s.bias = -0.0005; s.normalBias = 0.03;
    this.post?.dispose(); this.post = q.post ? new Post(r, q) : null;
    if (this.fx) { this.fx.clear(); this.scene.remove(this.fx.add.mesh, this.fx.alpha.mesh, this.fx.rib.mesh, ...this.fx.lights); }
    this.fx = new FX(this.scene, q); this.fx.flashK = this.opts.flash;
    for (const l of this.lamps) this.scene.remove(l);
    this.lamps = []; for (let i = 0; i < q.lights; i++) { const l = new THREE.PointLight(0xffffff, 0, 12, 1.6); this.scene.add(l); this.lamps.push(l); }
    setAniso(q.detail ? Math.min(8, r.capabilities.getMaxAnisotropy()) : 2);
    modelLight.uEmit.value = q.post ? 1 : 0.6;
    this.setRelief(name);
    this.scene.traverse(o => { if (o.material) for (const m of [].concat(o.material)) m.needsUpdate = true; });
    if (this.mood) this.applyMood(this.mood);
    this.resize(this.w, this.h);
  }

  /** How finely relief is marched. `cut` steps it down when frames run long. */
  setRelief(name = this.level, cut = 0) {
    const order = Object.keys(POM_LEVELS), i = Math.max(0, order.indexOf(name) - cut), L = POM_LEVELS[order[i]];
    this.reliefCut = cut; this.relief = this.canvas.dataset.relief = order[i];
    atmos.uPom.value.set(...L.pom); atmos.uPomK.value.set(...L.k); setTier(L.tier);
  }

  /** Shed the costliest effects, one step at a time, when the device cannot keep up. */
  ease() {
    this.setRelief(this.level, (this.reliefCut || 0) + 1);
    if (this.post) { const q = this.post.q = { ...this.post.q }; if (q.vol) q.vol = 0; else q.ao = 0; }
  }

  async env(name) {
    if (!this.envs[name]) this.envs[name] = pixels('env_' + name + '.webp').then(img => {
      const { width: w, height: h, data } = img, out = new Uint16Array(w * h * 4), one = THREE.DataUtils.toHalfFloat(1);
      for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
        const i = (y * w + x) * 4, o = ((h - 1 - y) * w + x) * 4;
        for (let c = 0; c < 3; c++) out[o + c] = THREE.DataUtils.toHalfFloat(Math.min(30, 2 ** (data[i + c] / 255 * 16 - 10)));
        out[o + 3] = one;
      }
      const t = new THREE.DataTexture(out, w, h, THREE.RGBAFormat, THREE.HalfFloatType);
      t.mapping = THREE.EquirectangularReflectionMapping; t.colorSpace = THREE.LinearSRGBColorSpace; t.magFilter = t.minFilter = THREE.LinearFilter; t.needsUpdate = true;
      const rt = this.pmrem.fromEquirectangular(t); t.dispose(); return rt.texture;
    });
    return this.envs[name];
  }

  /** Set the lighting. `over` overrides fields of the named mood. */
  async setMood(name, over = {}) {
    const m = { ...(MOODS[name] || MOODS.day), ...over, name };
    this.mood = m;
    const e = await this.env(m.env);
    if (this.mood !== m) return;
    this.scene.environment = e; this.applyMood(m);
  }
  applyMood(m) {
    const az = m.sun[0] * Math.PI / 180, el = m.sun[1] * Math.PI / 180;
    this.sunDir.set(Math.cos(el) * Math.sin(az), Math.sin(el), Math.cos(el) * Math.cos(az));
    this.sun.color.set(m.sunC); this.sun.intensity = m.sunI;
    atmos.uSunDir.value.copy(this.sunDir); atmos.uSunCol.value.set(m.sunC).multiplyScalar(m.sunI);
    atmos.uRimC.value.setRGB(...m.rim);
    this.lightBounce();
    this.scene.environmentIntensity = m.envI;
    this.fill.color.set(m.sky); this.fill.groundColor.set(m.gnd); this.fill.intensity = m.fill;
    const u = this.bg.material.uniforms, open = m.open && m.dome, deep = m.open && m.nofog;
    u.uTop.value.set(m.bg[0]); u.uBot.value.set(m.bg[1]); u.uGlow.value.set(m.glow || m.sunC).multiplyScalar(m.glowK ?? 0.08);
    u.uStars.value = m.stars; u.uClouds.value = m.clouds; u.uAurora.value = m.aurora || 0;
    u.uMode.value = open ? 1 : deep ? 2 : 0; u.uSeed.value = m.seed || 0;
    atmos.uFogCol.value.set(m.bg[1]).lerp(new THREE.Color(m.bg[0]), 0.45); atmos.uFogCol2.value.set(m.fog);
    atmos.uFogMax.value = m.nofog ? 0 : 1;
    if (open) {
      const [zen, hor, sk, ridge] = m.dome;
      u.uTop.value.set(zen); u.uHor.value.set(hor); u.uRidgeC.value.set(ridge); u.uSunC.value.set(m.sunC); u.uSunK.value = sk;
      u.uGlow.value.set(m.glow || m.sunC).multiplyScalar(m.glowK ?? 0.05);
      // the visible sun hangs low in front of the usual camera, whatever the key light does
      const [sa, se] = m.sunAt || [205, 5], A = sa * Math.PI / 180, E = se * Math.PI / 180;
      u.uSunD.value.set(Math.cos(E) * Math.sin(A), Math.sin(E), Math.cos(E) * Math.cos(A));
      u.uTwin.value = m.twin ? 1 : 0; u.uRidge.value = m.ridge ?? 1; u.uArc.value = m.arc || 0;
      u.uArcN.value.set(0.75, 0.62, 0.2).normalize();
      atmos.uFogCol.value.set(hor); atmos.uFogCol2.value.set(hor).lerp(new THREE.Color(ridge), 0.25);
    }
    peopleLight.uRim.value.setRGB(...m.rim); const fk = m.key ?? 0.16; peopleLight.uFill.value.setRGB(m.rim[0] * fk, m.rim[1] * fk, m.rim[2] * fk);
    this.air = m.air ?? AIR[m.name] ?? 0.7; if (m.nofog) this.air = 0;
    if (this.post) {
      const P = this.post.params; P.exposure = m.exp; P.tint.set(...m.tint); P.sat = m.sat; P.bloom = m.bloom; P.dof = m.dof ?? 0.7;
      const sc = new THREE.Color(m.sunC), fc = atmos.uFogCol2.value;
      P.volSun.set(sc.r, sc.g, sc.b).multiplyScalar(m.sunI * 0.22); P.volAmb.set(fc.r, fc.g, fc.b).multiplyScalar(0.08);
      P.contact = m.sunI > 1.4 ? 0.45 : 0.3;
    }
    else this.renderer.toneMappingExposure = m.exp * 1.15;
    const amb = new THREE.Color(open ? m.dome[1] : m.fog).lerp(new THREE.Color(0.6, 0.55, 0.5), 0.5).multiplyScalar(0.4 + m.sunI * 0.2);
    this.fx.dust = [amb.r, amb.g, amb.b];
  }

  /** Light thrown back by the ground and surroundings of the place. */
  lightBounce() {
    const m = this.mood; if (!m) return;
    const g = this.groundCol || new THREE.Color(m.gnd).lerp(new THREE.Color(0.5, 0.45, 0.4), 0.5), sun = atmos.uSunCol.value;
    const k = (m.bounce ?? 1) * 0.55;
    atmos.uBounce.value.copy(g).multiply(sun).multiplyScalar(Math.max(this.sunDir.y, 0.3) * k);
    atmos.uBounce2.value.copy(g).lerp(new THREE.Color(0.6, 0.6, 0.6), 0.4).multiply(sun).multiplyScalar(0.22 * k);
  }
  /** Describe the place being lit: { ground: Color, y, unit, age, wet, snow, soot, moss, dust, occ }. */
  setPlace(p = {}) {
    this.place = p; this.groundCol = p.ground || null;
    const u = p.unit || 1;
    atmos.uAge.value.set(p.age ?? 0.4, p.wet || 0, p.snow || 0, p.soot || 0);
    atmos.uAge2.value.set(p.moss || 0, p.dust || 0, p.y || 0, u);
    atmos.uBounceAt.value.set(p.y || 0, 0.25 / u);
    if (p.occ) { atmos.tOcc.value = p.occ.tex; atmos.uOcc.value.set(p.occ.x, p.occ.z, 1 / p.occ.span, p.occ.k ?? 1); atmos.uOccY.value.set(p.occ.y0, p.occ.yr); }
    else atmos.uOcc.value.w = 0;
    this.lightBounce();
  }

  /** Frame a diorama of the given radius. */
  setExtent(radius, o = {}) {
    this.shadowExt = o.shadow || radius * 1.15; this.extent = radius; this.center = o.center || [0, 0];
    atmos.uFocus.value.set(this.center[0], 0, this.center[1]);
    atmos.uFog.value.set(o.fog0 ?? radius * 1.05, o.fog1 ?? radius * 2.1, o.depth ?? -1.5, o.dens ?? 0.16);
    this.bounds = o.bounds ?? radius * 0.8;
    this.follow = o.follow || T.camFollowPerS; this.reach = o.reach || 80; this.drift.yaw = this.drift.size = 0; this.shadowAt = o.shadowAt || null; this.dofK = o.dofK || 1.6;
    this.camera.fov = this.fov || o.fov || T.camFovDeg;
    this.haze = o.haze ?? 1; this.airK = o.airK ?? 1; this.indoors = !!o.indoors;
    if (!o.place) this.setPlace({}); else this.setPlace(o.place);
  }
  /** Point lights for the set: [{x,y,z,c,i,d,flicker}] */
  setLamps(list) { this.lampSpots = list; this.lampT = 0; }

  resize(w, h) {
    this.w = Math.max(2, w); this.h = Math.max(2, h);
    let pr = this.fixed ? 1 : Math.min(devicePixelRatio || 1, this.q.pr) * this.scale;
    if (!this.fixed && w * h * pr * pr > this.q.maxPx) pr = Math.sqrt(this.q.maxPx / (w * h));
    const W = Math.max(2, Math.round(w * pr)), H = Math.max(2, Math.round(h * pr));
    this.renderer.setPixelRatio(1); this.renderer.setSize(W, H, false);
    this.post?.setSize(W, H);
    this.camera.aspect = w / h; this.camera.updateProjectionMatrix();
    if (this.bg) this.bg.material.uniforms.uAspect.value = w / h;
  }

  /** Half-height needed to fit a ground disc of radius r. */
  fit(r) { const a = this.w / this.h; return Math.max(r * Math.sin(this.goal.pitch) + r * 0.25, r / a) ; }

  look(o, snap = false) { Object.assign(this.goal, o); if (snap) Object.assign(this.cam, this.goal); }
  pan(dx, dy) { // screen pixels
    const k = this.cam.size * 2 / this.h, c = Math.cos(this.goal.yaw), s = Math.sin(this.goal.yaw), f = dy * k / Math.sin(this.cam.pitch);
    this.goal.x -= dx * k * c + f * s; this.goal.z -= -dx * k * s + f * c; this.clampGoal();
  }
  clampGoal() {
    const g = this.goal, [cx, cz] = this.center || [0, 0], dx = g.x - cx, dz = g.z - cz, d = Math.hypot(dx, dz);
    if (d > this.bounds) { g.x = cx + dx / d * this.bounds; g.z = cz + dz / d * this.bounds; }
    g.size = clamp(g.size, this.zoom[0], this.zoom[1]);
  }
  zoomBy(f) { this.goal.size = clamp(this.goal.size * f, this.zoom[0], this.zoom[1]); }
  shake(a) { this.trauma = Math.min(1, this.trauma + a); }

  /** Ray through a screen point. */
  ray(px, py) { _r.setFromCamera({ x: px / this.w * 2 - 1, y: -(py / this.h) * 2 + 1 }, this.camera); return _r.ray; }
  ground(px, py, y = 0, out = new THREE.Vector3()) { _pl.constant = -y; return this.ray(px, py).intersectPlane(_pl, out); }
  project(v, out = {}) { _v.copy(v).project(this.camera); out.x = (_v.x + 1) / 2 * this.w; out.y = (1 - _v.y) / 2 * this.h; out.vis = _v.z < 1 && Math.abs(_v.x) < 1.1 && Math.abs(_v.y) < 1.1; return out; }

  update(dt) {
    this.time += dt; atmos.uTime.value = this.time;
    const c = this.cam, g = this.goal, k = this.follow;
    for (const key of ['x', 'y', 'z', 'yaw', 'pitch', 'size']) c[key] = damp(c[key], g[key], k, dt);
    this.shiftNow[0] = damp(this.shiftNow[0], this.shift[0], k, dt); this.shiftNow[1] = damp(this.shiftNow[1], this.shift[1], k, dt);
    const cam = this.camera, dist = c.size * (1 + this.drift.size) / Math.tan(cam.fov * Math.PI / 360), yaw = c.yaw + this.drift.yaw;
    const cp = Math.cos(c.pitch);
    _v.set(Math.sin(yaw) * cp, Math.sin(c.pitch), Math.cos(yaw) * cp);
    cam.position.set(c.x, c.y, c.z).addScaledVector(_v, dist); cam.lookAt(c.x, c.y, c.z);
    this.trauma = Math.max(0, this.trauma - dt * T.shakeDecayPerS);
    const sh = this.trauma * this.trauma * this.opts.shake * c.size * T.shakeFrac;
    if (sh > 0) { cam.translateX(Math.sin(this.time * 61) * sh); cam.translateY(Math.sin(this.time * 53 + 1) * sh); }
    cam.near = Math.max(0.5, dist - 60 - c.size * 2); cam.far = dist + this.reach + c.size * 3;
    if (this.shiftNow[0] || this.shiftNow[1]) cam.setViewOffset(this.w, this.h, -this.shiftNow[0] * this.w, -this.shiftNow[1] * this.h, this.w, this.h); else cam.clearViewOffset();
    cam.updateProjectionMatrix(); cam.updateMatrixWorld();
    this.dist = dist;
    const ext = this.extent || 12;
    // depth fog begins just behind the subject
    atmos.uHaze.value.set(dist + c.size * 1.2, 0.006 * (this.haze ?? 1) * Math.min(1.5, 12 / Math.max(ext, 6)) * (0.5 + (this.air ?? 0.7) * 0.7), 0.25, this.mood?.open ? 0.04 : 0);
    // rim light falls from behind, on the side away from the key
    _v.copy(this.sunDir).transformDirection(cam.matrixWorldInverse);
    atmos.uRimD.value.set(-0.7 * clamp(_v.x * 3, -1, 1), 0.55, -0.45).normalize();
    if (this.bg) this.bg.material.uniforms.uPan.value.set(c.yaw * 0.6 + c.x * 0.004, c.z * 0.004);

    // lamps nearest the focus
    if ((this.lampT -= dt) <= 0 || !this.lampOrder) { this.lampT = 0.5; this.lampOrder = this.lampSpots.slice().sort((a, b) => (b.pin ? 1 : 0) - (a.pin ? 1 : 0) || Math.hypot(a.x - c.x, a.z - c.z) - Math.hypot(b.x - c.x, b.z - c.z)); }
    this.lamps.forEach((l, i) => {
      const s = this.lampOrder[i]; if (!s) { l.intensity = 0; return; }
      l.position.set(s.x, s.y, s.z); l.color.set(s.c || '#ffa860'); l.distance = s.d || 12;
      l.intensity = (s.i || 20) * (this.mood?.lamps ?? 1) * (s.flicker ? 0.85 + 0.15 * Math.sin(this.time * 11 + i * 3) * Math.sin(this.time * 7.3 + i) : 1);
    });
    this.fx.update(dt, cam);
    this.fade = this.fade < this.fadeGoal ? Math.min(this.fadeGoal, this.fade + dt * T.fadePerS) : Math.max(this.fadeGoal, this.fade - dt * T.fadePerS);
    this.flash.multiplyScalar(Math.exp(-dt * 8));
  }

  render() {
    const e = this.shadowExt, [cx, cz] = this.shadowAt || this.center || [0, 0], s = this.sun.shadow.camera;
    if (s.right !== e) { Object.assign(s, { left: -e, right: e, top: e, bottom: -e, near: 1, far: e * 4 + 60 }); s.updateProjectionMatrix(); }
    this.sun.target.position.set(cx, 0, cz); this.sun.position.set(cx, 0, cz).addScaledVector(this.sunDir, e * 2 + 20); this.sun.target.updateMatrixWorld();
    if (this.post) {
      const P = this.post.params; P.focus = this.dist; P.range = this.cam.size * (this.dofK || 1.6); P.aoR = clamp(this.cam.size * 0.09, 0.35, 2.5); P.fade = this.fade;
      P.flash.copy(this.flash).multiplyScalar(this.opts.flash);
      const air = (this.air || 0) * (this.airK ?? 1), ext = this.extent || 12, y0 = this.place?.y || 0, u = this.place?.unit || 1;
      P.shadow = this.sun.castShadow ? this.sun.shadow : null; P.noise = this.noise;
      P.vol.set(0.0045 * air * Math.min(1.6, 14 / Math.max(e, 8)), 0.12 / u * Math.min(1.5, 14 / Math.max(ext, 8)), y0, 0.55);
      P.volRange.set(Math.max(0, this.dist - Math.max(e, this.cam.size * 1.5)), this.dist + Math.max(e * 1.5, 20), this.indoors ? 0.6 : 1, 0.0006 * Math.min(air, 1.5));
      P.lamps.length = 0; this.lamps.forEach((l, i) => { if (!this.lampOrder?.[i]?.pin) P.lamps.push(l); });
      this.post.render(this.scene, this.camera, this.sunDir, this.time);
      this.canvas.style.opacity = '';
    } else {
      this.renderer.setRenderTarget(null); this.renderer.render(this.scene, this.camera);
      const o = this.fade > 0.001 ? String(1 - this.fade) : ''; if (this.canvas.style.opacity !== o) this.canvas.style.opacity = o;
    }
  }

  /** Ambient weather around the focus. */
  weather(kind, amount = 1) {
    const fx = this.fx, c = this.cam, at = (r = 1.6) => { const a = R() * TAU, d = Math.sqrt(R()) * c.size * r; return [c.x + Math.cos(a) * d, c.z + Math.sin(a) * d]; };
    const ahead = (r, back) => { const f = c.size * back + rnd(0, r), s = rnd(-1, 1) * (f + 6) * 0.7; return [c.x - Math.sin(c.yaw) * f + Math.cos(c.yaw) * s, c.z - Math.cos(c.yaw) * f - Math.sin(c.yaw) * s]; };
    const W = {
      rain: () => fx.stream(260 * amount, () => { const [x, z] = at(); fx.alpha.add(x, 12, z, 1.5, -22, 0.5, 0.56, 0.012, 0.012, 0.7, 0.75, 0.85, 0.35, 2, 0, 0, 0.025); if (R() < 0.15) fx.add.add(x, 0.05, z, 0, 0, 0, 0.3, 0.03, 0.18, 0.3, 0.32, 0.36, 0.5, 4, 0, 0, 0, 1); }),
      snow: () => fx.stream(90 * amount, () => { const [x, z] = at(); fx.alpha.add(x, 10, z, rnd(0.2, 0.8), -1.4, rnd(-0.2, 0.3), 7.5, 0.05, 0.05, 1, 1, 1.05, 0.9, 7); }),
      ash: () => fx.stream(70 * amount, () => { const [x, z] = at(); fx.alpha.add(x, 10, z, rnd(0.2, 0.8), -1.1, rnd(-0.2, 0.3), 9, 0.05, 0.05, 0.25, 0.24, 0.25, 0.9, 6); }),
      embers: () => fx.stream(60 * amount, () => { const [x, z] = at(); fx.add.add(x, rnd(0, 3), z, rnd(0.8, 2.2), rnd(0.6, 2), rnd(-0.3, 0.6), rnd(3, 6), 0.045, 0.02, 5, 1.5, 0.3, 1, 0); }),
      motes: () => fx.stream(14 * amount, () => { const [x, z] = at(1.2); fx.add.add(x, rnd(0.3, 4), z, rnd(-0.1, 0.3), rnd(-0.05, 0.15), rnd(-0.1, 0.1), 6, 0.035, 0.035, 1.2, 1.0, 0.7, 0.5, 0); }),
      fireflies: () => fx.stream(10 * amount, () => { const [x, z] = at(1.3); fx.add.add(x, rnd(0.3, 2.5), z, rnd(-0.3, 0.3), rnd(-0.1, 0.2), rnd(-0.3, 0.3), 5, 0.07, 0.05, 1.6, 2.4, 0.5, 1, 0); }),
      petals: () => fx.stream(16 * amount, () => { const [x, z] = at(1.3); fx.alpha.add(x, 7, z, rnd(0.5, 1.2), -0.9, rnd(-0.2, 0.4), 8, 0.05, 0.05, 1, 0.7, 0.8, 0.9, 6); }),
      dust: () => fx.stream(10 * amount, () => { const [x, z] = at(1.4); fx.alpha.add(x, rnd(0.2, 1), z, rnd(2, 4), 0.1, 0.5, 4, 1, 2.5, fx.dust[0], fx.dust[1], fx.dust[2], 0.12, 1); }),
      smoke: () => fx.stream(6 * amount, () => { const [x, z] = at(1.4); fx.alpha.add(x, rnd(0.5, 3), z, rnd(1, 2), 0.4, 0.3, 6, 2, 5, 0.1, 0.08, 0.08, 0.25, 1); }),
      spores: () => fx.stream(16 * amount, () => { const [x, z] = at(1.3); fx.add.add(x, rnd(0, 2), z, rnd(-0.2, 0.2), rnd(0.2, 0.5), rnd(-0.2, 0.2), 6, 0.06, 0.03, 0.6, 1.6, 2.6, 0.8, 0); }),
      fireworks: () => fx.stream(1.2 * amount / Math.max(0.3, fx.k), () => { const low = this.goal.pitch < 0.4, [x, z] = low ? ahead(25, 12) : at(1.3); const col = [[4, 1, 0.6], [0.8, 2, 4], [4, 3, 0.8], [1, 4, 1.5], [3, 1, 4]][Math.floor(R() * 5)]; fx.firework(x, low ? rnd(9, 17) : rnd(7, 11), z, col); }),
    };
    return W[kind]?.();
  }
}
