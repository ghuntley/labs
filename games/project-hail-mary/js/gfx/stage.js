// Renderer, orbiting camera, lighting moods and quality presets.
import * as THREE from 'three';
import { Post } from './post.js';
import { atmos, setTier } from './atmos.js';
import { useBake } from './baked.js';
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
  medium: { label: 'Medium', pr: 1.25, maxPx: 2.1e6, shadow: 2048, post: true, bloom: 5, ao: 6, aoDiv: 3, contact: 6, vol: 8, volDiv: 4, dof: 12, msaa: 0, taa: 1, particles: 0.75, fxLights: 1, lights: 4, crowd: 0.75, detail: 1, clutter: 0.7 },
  high: { label: 'High', pr: 1.5, maxPx: 3.7e6, shadow: 2048, post: true, bloom: 6, ao: 10, contact: 10, gi: 1, vol: 16, volDiv: 3, dof: 28, msaa: 0, taa: 1, blur: 1, particles: 1, fxLights: 2, lights: 6, crowd: 1, detail: 1, clutter: 1 },
  ultra: { label: 'Ultra', pr: 2, maxPx: 8.3e6, shadow: 4096, post: true, bloom: 6, ao: 16, contact: 14, gi: 1, vol: 28, volDiv: 2, dof: 40, msaa: 4, taa: 1, blur: 1, particles: 1.3, fxLights: 3, lights: 8, crowd: 1.2, detail: 1, clutter: 1.3 },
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
// air: density of the haze that catches shafts of light.
const M = (env, o) => ({ env, envI: 0.8, sun: [40, 50], sunC: '#fff1dc', sunI: 3, sky: '#9fb4d0', gnd: '#4a3c30', fill: 0.35, bg: ['#1a2230', '#07090d'], fog: '#1a2230', exp: 1, tint: [1, 1, 1], sat: 1.04, stars: 0, clouds: 0, rim: [0.3, 0.35, 0.45], bloom: 0.5, lamps: 1, air: 0.7, ...o });
export const MOODS = {
  cabin: M('surgery', { sun: [35, 62], sunC: '#f4f6ff', sunI: 2.0, envI: 0.75, sky: '#c8d4e4', gnd: '#5a5c60', fill: 0.4, bg: ['#1c2026', '#08090b'], fog: '#1c2026', exp: 0.95, rim: [0.35, 0.45, 0.6], air: 0.5 }),
  lab: M('lab', { sun: [35, 58], sunC: '#eef4ff', sunI: 2.2, envI: 0.8, sky: '#b8c8dc', gnd: '#40444a', fill: 0.4, bg: ['#141a22', '#06080b'], fog: '#141a22', rim: [0.3, 0.5, 0.8], air: 0.6 }),
  cockpit: M('machine', { sun: [35, 55], sunC: '#d8e4ff', sunI: 1.6, envI: 0.6, sky: '#7890b8', gnd: '#20242c', fill: 0.5, bg: ['#0c121c', '#04060a'], fog: '#0c121c', exp: 1.15, rim: [0.35, 0.6, 1.0], bloom: 0.7, air: 0.8, key: 0.25 }),
  alert: M('machine', { sun: [35, 55], sunC: '#ff7060', sunI: 1.5, envI: 0.35, sky: '#a04038', gnd: '#200808', fill: 0.7, bg: ['#200806', '#080202'], fog: '#200806', exp: 1.2, rim: [1.0, 0.35, 0.25], bloom: 0.8, air: 1.1, key: 0.3 }),
  dark: M('machine', { sun: [35, 60], sunC: '#6080c0', sunI: 0.35, envI: 0.12, sky: '#30406a', gnd: '#0a0c12', fill: 0.5, bg: ['#04060c', '#010102'], fog: '#04060c', exp: 1.4, rim: [0.3, 0.45, 0.8], bloom: 0.8, air: 0.8, key: 0.3 }),
  dim: M('machine', { sun: [35, 58], sunC: '#ffc890', sunI: 1.0, envI: 0.35, sky: '#807060', gnd: '#181410', fill: 0.5, bg: ['#100c0a', '#040302'], fog: '#100c0a', exp: 1.25, rim: [0.7, 0.5, 0.35], bloom: 0.7, air: 0.9, key: 0.25 }),
  tunnel: M('machine', { sun: [30, 50], sunC: '#ffe8d0', sunI: 1.8, envI: 0.6, sky: '#a09080', gnd: '#302820', fill: 0.5, bg: ['#18120e', '#060504'], fog: '#1c140e', exp: 1.15, rim: [0.8, 0.55, 0.35], bloom: 0.65, air: 1.2, key: 0.25 }),
  space: M('studio', { sun: [60, 30], sunC: '#fff4e8', sunI: 4.2, envI: 0.22, sky: '#506080', gnd: '#181820', fill: 0.35, bg: ['#05070e', '#010102'], fog: '#05070e', stars: 1, rim: [0.4, 0.5, 0.8], bloom: 0.75, nofog: 1, glow: '#4a3a70', glowK: 0.16, dof: 0, air: 0 }),
  void: M('studio', { sun: [60, 30], sunC: '#8090c0', sunI: 0.7, envI: 0.1, sky: '#30406a', gnd: '#0a0c14', fill: 0.5, bg: ['#030408', '#000001'], fog: '#030408', stars: 1.3, exp: 1.3, rim: [0.4, 0.55, 1.0], bloom: 0.8, nofog: 1, glow: '#303a70', glowK: 0.12, dof: 0, air: 0, key: 0.3 }),
  bench: M('studio', { sun: [35, 55], sunC: '#fff4e8', sunI: 2.6, envI: 0.8, sky: '#a8b8d8', gnd: '#3a3430', bg: ['#16202e', '#05070b'], fog: '#121a26', rim: [0.4, 0.5, 0.7], air: 0.4 }),
  micro: M('studio', { sun: [35, 55], sunC: '#f0fff8', sunI: 2.4, envI: 0.8, sky: '#a0d0c0', gnd: '#20403a', bg: ['#1c4a48', '#06141a'], fog: '#12302e', clouds: 0.6, glow: '#40a080', glowK: 0.25, rim: [0.5, 0.9, 0.8], bloom: 0.7, air: 0.6 }),
  day: M('day', { sun: [40, 48], sunI: 3.2, bg: ['#7d9cc0', '#3c4c60'], fog: '#8aa0b8', clouds: 0.5, exp: 0.95, dome: ['#3f74b8', '#b4c8dc', 1, '#4a5e6a'], air: 0.35 }),
  desert: M('day', { sun: [40, 42], sunC: '#ffe2b8', sunI: 3.4, sky: '#a8c0e0', gnd: '#8a6040', bg: ['#c8a888', '#6a5040'], fog: '#c8a888', clouds: 0.2, exp: 0.92, tint: [1.03, 1, 0.96], dome: ['#4a78b0', '#d8c0a0', 1, '#8a6448'], air: 0.6 }),
  gold: M('dusk', { sun: [40, 24], sunC: '#ffb070', sunI: 3.0, envI: 0.75, sky: '#8090c0', gnd: '#503020', fill: 0.45, bg: ['#3a2a30', '#140e10'], fog: '#3a2a28', clouds: 0.5, rim: [0.6, 0.4, 0.3], dome: ['#3c4a78', '#e09a68', 1, '#4a3440'], air: 1 }),
  grey: M('grey', { sun: [40, 60], sunC: '#c8d4e4', sunI: 1.6, envI: 1.1, sky: '#a0a8b4', gnd: '#3a3a38', bg: ['#5a626c', '#22262c'], fog: '#5e6670', clouds: 0.8, sat: 0.92, dome: ['#6a7480', '#98a0a8', 0.2, '#3a424a'], air: 0.6 }),
  night: M('night', { sun: [40, 45], sunC: '#8aa8ff', sunI: 1.4, envI: 0.5, sky: '#405080', gnd: '#181420', fill: 0.6, bg: ['#101a30', '#04060c'], fog: '#121a2c', stars: 0.8, clouds: 0.25, exp: 1.3, rim: [0.35, 0.5, 0.9], bloom: 0.7, dome: ['#060c1c', '#1c2a48', 0.5, '#0a101c'], key: 0.25 }),
  winter: M('night', { sun: [40, 40], sunC: '#a8c0ff', sunI: 1.5, envI: 0.6, sky: '#6080b0', gnd: '#303848', fill: 0.6, bg: ['#14243a', '#060a12'], fog: '#1a2a40', stars: 0.9, exp: 1.2, rim: [0.4, 0.7, 0.9], bloom: 0.7, dome: ['#081428', '#24384e', 0.4, '#101a28'], air: 0.9, key: 0.25 }),
  room: M('room', { sun: [40, 50], sunC: '#ffd8a8', sunI: 2.2, envI: 0.85, sky: '#c0a890', gnd: '#30241c', fill: 0.45, bg: ['#1c1612', '#080605'], fog: '#140f0c', exp: 1.15, rim: [0.5, 0.38, 0.28], air: 0.8, key: 0.2 }),
  cafe: M('cafe', { sun: [40, 45], sunC: '#ffe4c0', sunI: 2.6, envI: 0.9, sky: '#c8c0b8', gnd: '#40342c', fill: 0.4, bg: ['#241c18', '#0a0806'], fog: '#1c1612', rim: [0.5, 0.42, 0.32], air: 0.8 }),
  bar: M('bar', { sun: [40, 55], sunC: '#ffb878', sunI: 1.6, envI: 0.7, sky: '#a08060', gnd: '#201410', fill: 0.55, bg: ['#180e0a', '#060302'], fog: '#140c08', exp: 1.3, rim: [0.8, 0.45, 0.25], bloom: 0.7, air: 1.1, key: 0.25 }),
  office: M('office', { sun: [40, 50], sunC: '#fff4e4', sunI: 2.5, envI: 0.9, sky: '#c0c8d4', gnd: '#403c38', fill: 0.4, bg: ['#20242a', '#0a0b0d'], fog: '#1c2026', rim: [0.4, 0.45, 0.55], air: 0.7 }),
  hangar: M('hangar', { sun: [40, 60], sunC: '#f0f0f0', sunI: 2.4, envI: 0.9, sky: '#a8b0b8', gnd: '#3a3a38', fill: 0.45, bg: ['#1e2024', '#0a0a0c'], fog: '#22262a', rim: [0.45, 0.5, 0.6], air: 1.2 }),
  cell: M('hangar', { sun: [40, 50], sunC: '#c8d8e8', sunI: 1.8, envI: 0.6, sky: '#8090a0', gnd: '#202020', fill: 0.5, bg: ['#12161a', '#050607'], fog: '#12161a', exp: 1.15, sat: 0.85, rim: [0.4, 0.5, 0.65], air: 1.2, key: 0.22 }),
  water: M('surgery', { sun: [40, 70], sunC: '#a0e0ff', sunI: 2.4, envI: 0.7, sky: '#60b0d0', gnd: '#103848', fill: 0.7, bg: ['#2a80a8', '#06243a'], fog: '#14587a', rim: [0.4, 0.8, 1.0], tint: [0.9, 1.02, 1.08], air: 1.6 }),
  erid: M('machine', { sun: [40, 50], sunC: '#ffd8b0', sunI: 2.3, envI: 0.7, sky: '#c0a088', gnd: '#3a2a20', fill: 0.5, bg: ['#3a2418', '#0e0806'], fog: '#3a2418', clouds: 0.6, glow: '#c06030', glowK: 0.15, rim: [0.8, 0.55, 0.35], bloom: 0.6, air: 1.1, key: 0.2 }),
};

// The grade of each mood: [shadow tint, highlight tint, contrast, metered brightness, how far metering may pull]
const GRADES = {
  cabin: [[0.94, 1.0, 1.07], [1.02, 1.0, 0.98], 1.1, 0.2, 0.5], lab: [[0.93, 1.0, 1.08], [1.03, 1.0, 0.97], 1.1, 0.2, 0.5],
  cockpit: [[0.9, 0.98, 1.12], [1.04, 1.0, 0.96], 1.12, 0.16, 0.5], alert: [[1.0, 0.94, 1.0], [1.04, 1.0, 0.95], 1.12, 0.09, 0.4],
  dark: [[0.9, 0.98, 1.14], [1.0, 1.0, 1.02], 1.08, 0.04, 0.4], dim: [[0.94, 0.98, 1.08], [1.05, 1.0, 0.93], 1.1, 0.09, 0.5],
  tunnel: [[1.0, 0.97, 1.0], [1.05, 1.0, 0.93], 1.14, 0.16, 0.5], erid: [[1.0, 0.96, 1.0], [1.05, 1.0, 0.94], 1.12, 0.13, 0.5],
  office: [[0.95, 1.0, 1.05], [1.03, 1.0, 0.96], 1.1, 0.17, 0.5], cafe: [[0.98, 0.99, 1.03], [1.05, 1.0, 0.94], 1.08, 0.2, 0.5],
  room: [[0.97, 0.98, 1.05], [1.05, 1.0, 0.93], 1.1, 0.13, 0.5], bar: [[1.0, 0.96, 1.02], [1.06, 1.0, 0.92], 1.1, 0.09, 0.5],
  hangar: [[0.94, 1.0, 1.07], [1.03, 1.0, 0.97], 1.1, 0.18, 0.5], cell: [[0.92, 1.02, 1.06], [1.0, 1.01, 0.98], 1.12, 0.13, 0.5],
  water: [[0.92, 1.02, 1.08], [1.0, 1.02, 1.0], 1.08, 0.18, 0.4],
  day: [[0.95, 1.0, 1.06], [1.03, 1.0, 0.96], 1.08, 0.25, 0.3], desert: [[0.97, 0.99, 1.05], [1.04, 1.0, 0.95], 1.08, 0.28, 0.3],
  gold: [[0.96, 0.97, 1.08], [1.06, 1.0, 0.92], 1.1, 0.16, 0.3], grey: [[0.96, 1.0, 1.05], [1.01, 1.0, 0.99], 1.1, 0.2, 0.3],
  night: [[0.92, 0.98, 1.12], [1.04, 1.0, 0.96], 1.1, 0.06, 0.3], winter: [[0.92, 1.0, 1.1], [1.02, 1.0, 0.98], 1.1, 0.08, 0.3],
};
const LENS = { focusPerS: 4, dazePerS: 2.5 };
const PLAIN = [[0.95, 0.99, 1.06], [1.03, 1.0, 0.96], 1.08, 0.16, 0];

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
    this.cam = { x: 0, y: 0, z: 0, yaw: 0, pitch: 0.15, size: 2 };
    this.goal = { ...this.cam }; this.bounds = 20; this.zoom = [0.5, 20]; this.shift = [0, 0]; this.shiftNow = [0, 0];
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
    r.shadowMap.enabled = q.shadow > 0; r.shadowMap.type = THREE.PCFShadowMap;
    r.toneMapping = q.post ? THREE.NoToneMapping : THREE.ACESFilmicToneMapping;
    this.sun.castShadow = q.shadow > 0;
    const s = this.sun.shadow; s.map?.dispose(); s.map = null; s.mapSize.set(q.shadow || 512, q.shadow || 512); s.bias = -0.0004; s.radius = 2.5; s.normalBias = 0.02;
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
    const e = m.baked ? m.baked.env(this.pmrem) : await this.env(m.env);
    if (this.mood !== m) return;
    this.scene.environment = e; this.applyMood(m); this.post?.cut();
  }
  applyMood(m) {
    const rig = m.baked && !m.baked.dead ? m.rig : null, sunI = m.sunI * (rig ? rig.key : 1);
    this.rig = rig; useBake(rig ? m.baked : null, rig?.gain ?? 1); this.sun.shadow.radius = rig ? 5 : 2.5;
    const az = m.sun[0] * Math.PI / 180, el = m.sun[1] * Math.PI / 180;
    this.sunDir.set(Math.cos(el) * Math.sin(az), Math.sin(el), Math.cos(el) * Math.cos(az));
    this.sun.color.set(m.sunC); this.sun.intensity = sunI;
    atmos.uSunDir.value.copy(this.sunDir); atmos.uSunCol.value.set(m.sunC).multiplyScalar(sunI);
    atmos.uRimC.value.setRGB(...m.rim);
    this.lightBounce();
    this.scene.environmentIntensity = rig ? rig.env : m.envI;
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
      u.uRidge.value = m.ridge ?? 1;
      atmos.uFogCol.value.set(hor); atmos.uFogCol2.value.set(hor).lerp(new THREE.Color(ridge), 0.25);
    }
    peopleLight.uRim.value.setRGB(...m.rim).multiplyScalar(rig ? rig.rim ?? 0.8 : 1); const fk = (m.key ?? 0.16) * (rig ? rig.face ?? 0.6 : 1); peopleLight.uFill.value.setRGB(m.rim[0] * fk, m.rim[1] * fk, m.rim[2] * fk);
    this.air = m.air ?? 0.7; if (m.nofog) this.air = 0;
    if (this.post) {
      const P = this.post.params; P.exposure = m.exp; P.tint.set(...m.tint); P.sat = m.sat; P.bloom = m.bloom; P.dof = m.dof ?? 0.7;
      const sc = new THREE.Color(m.sunC), fc = atmos.uFogCol2.value;
      P.volSun.set(sc.r, sc.g, sc.b).multiplyScalar(sunI * 0.22); P.volAmb.set(fc.r, fc.g, fc.b).multiplyScalar(0.08);
      P.contact = sunI > 1.4 ? 0.45 : 0.3;
      const [shade, glow, con, key, pull] = m.grade || GRADES[m.name] || PLAIN;
      P.shade.set(...shade); P.glow.set(...glow); P.contrast = con; P.meterKey = key; this.pull = pull;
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
    this.follow = o.follow || T.camFollowPerS; this.reach = o.reach || 80; this.drift.yaw = this.drift.size = 0; this.shadowAt = o.shadowAt || null; this.dofK = o.dofK || 1.6; this.roll = 0; this.shadowY = o.shadowY || 0; this.limit = o.limit || null; this.sun.shadow.normalBias = clamp(this.shadowExt * 0.004, 0.008, 0.2);
    this.camera.fov = this.fov || o.fov || T.camFovDeg;
    this.haze = o.haze ?? 1; this.airK = o.airK ?? 1; this.indoors = !!o.indoors;
    this.daze = this.dazeNow = 0; this.lens = o.lens || 0; this.focusOn = null; this.focusOff = 0;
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

  look(o, snap = false) { Object.assign(this.goal, o); if (snap) { Object.assign(this.cam, this.goal); this.snapped = true; } }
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
    this.time += dt; atmos.uTime.value = this.time; this.dt = dt;
    const c = this.cam, g = this.goal, k = this.follow;
    for (const key of ['x', 'y', 'z', 'yaw', 'pitch', 'size']) c[key] = damp(c[key], g[key], k, dt);
    this.shiftNow[0] = damp(this.shiftNow[0], this.shift[0], k, dt); this.shiftNow[1] = damp(this.shiftNow[1], this.shift[1], k, dt);
    const cam = this.camera, dist = c.size * (1 + this.drift.size) / Math.tan(cam.fov * Math.PI / 360), yaw = c.yaw + this.drift.yaw;
    const cp = Math.cos(c.pitch);
    _v.set(Math.sin(yaw) * cp, Math.sin(c.pitch), Math.cos(yaw) * cp);
    cam.position.set(c.x, c.y, c.z).addScaledVector(_v, dist); if (this.limit) this.limit(cam.position); cam.lookAt(c.x, c.y, c.z); if (this.roll) cam.rotateZ(this.roll);
    this.trauma = Math.max(0, this.trauma - dt * T.shakeDecayPerS);
    const sh = this.trauma * this.trauma * this.opts.shake * c.size * T.shakeFrac;
    if (sh > 0) { cam.translateX(Math.sin(this.time * 61) * sh); cam.translateY(Math.sin(this.time * 53 + 1) * sh); }
    cam.near = clamp(dist * 0.04, 0.05, 2); cam.far = dist + this.reach + c.size * 3;
    if (this.shiftNow[0] || this.shiftNow[1]) cam.setViewOffset(this.w, this.h, -this.shiftNow[0] * this.w, -this.shiftNow[1] * this.h, this.w, this.h); else cam.clearViewOffset();
    cam.updateProjectionMatrix(); cam.updateMatrixWorld();
    this.dist = dist;
    // pull focus onto whoever is speaking
    let off = 0;
    if (this.focusOn) { const f = this.focusOn(); if (f) off = clamp(-_v.copy(f).applyMatrix4(cam.matrixWorldInverse).z - dist, -c.size * 2, c.size * 2); }
    this.focusOff = this.snapped ? off : damp(this.focusOff || 0, off, LENS.focusPerS, dt); this.snapped = false;
    const ext = this.extent || 12;
    // depth fog begins just behind the subject
    atmos.uHaze.value.set(dist + c.size * 1.2, 0.012 * (this.haze ?? 1) * Math.min(2, 10 / Math.max(ext, 4)) * (0.5 + (this.air ?? 0.7) * 0.7), 0.3, this.mood?.open ? 0.04 : 0);
    // rim light falls from behind, on the side away from the key
    _v.copy(this.sunDir).transformDirection(cam.matrixWorldInverse);
    atmos.uRimD.value.set(-0.7 * clamp(_v.x * 3, -1, 1), 0.55, -0.45).normalize();
    if (this.bg) this.bg.material.uniforms.uPan.value.set(c.yaw * 0.6 + c.x * 0.004, c.z * 0.004);

    // lamps nearest the focus
    if ((this.lampT -= dt) <= 0 || !this.lampOrder) { this.lampT = 0.5; this.lampOrder = this.lampSpots.slice().sort((a, b) => (b.pin ? 1 : 0) - (a.pin ? 1 : 0) || Math.hypot(a.x - c.x, a.z - c.z) - Math.hypot(b.x - c.x, b.z - c.z)); }
    this.lamps.forEach((l, i) => {
      const s = this.lampOrder[i]; if (!s) { l.intensity = 0; return; }
      l.position.set(s.x, s.y, s.z); l.color.set(s.c || '#ffa860'); l.distance = s.d || 12;
      l.intensity = (s.i || 20) * (this.mood?.lamps ?? 1) * (this.rig ? (s.pin ? this.rig.pin ?? 0.7 : this.rig.live) : 1) * (s.flicker ? 0.85 + 0.15 * Math.sin(this.time * 11 + i * 3) * Math.sin(this.time * 7.3 + i) : 1);
    });
    this.fx.update(dt, cam);
    this.fade = this.fade < this.fadeGoal ? Math.min(this.fadeGoal, this.fade + dt * T.fadePerS) : Math.max(this.fadeGoal, this.fade - dt * T.fadePerS);
    this.flash.multiplyScalar(Math.exp(-dt * 8));
    this.dazeNow = damp(this.dazeNow || 0, this.daze || 0, LENS.dazePerS, dt); if (this.dazeNow < 0.01) this.dazeNow = 0;
  }

  render() {
    const e = this.shadowExt, [cx, cz] = this.shadowAt || this.center || [0, 0], s = this.sun.shadow.camera;
    if (s.right !== e) { Object.assign(s, { left: -e, right: e, top: e, bottom: -e, near: 0.5, far: e * 4 + 20 }); s.updateProjectionMatrix(); }
    const sy = this.shadowY || 0; this.sun.target.position.set(cx, sy, cz); this.sun.position.set(cx, sy, cz).addScaledVector(this.sunDir, e * 2 + 10); this.sun.target.updateMatrixWorld();
    if (this.post) {
      const P = this.post.params; P.focus = this.dist + (this.focusOff || 0); P.range = this.cam.size * (this.dofK || 1.6);
      P.lens = this.lens ? this.lens * clamp(1.6 / this.cam.size, 0.6, 2.2) : 0; P.meter = this.lens ? this.pull || 0 : 0; P.dt = this.dt || 0;
      P.blur = this.q.blur && this.opts.motion > 0.3 && !this.fixed ? 0.5 : 0; P.aoR = clamp(this.cam.size * 0.16, 0.15, 4); P.fade = this.fade; P.daze = this.dazeNow || 0;
      P.flash.copy(this.flash).multiplyScalar(this.opts.flash);
      const air = (this.air || 0) * (this.airK ?? 1), ext = this.extent || 12, y0 = this.place?.y || 0, u = this.place?.unit || 1;
      P.shadow = this.sun.castShadow ? this.sun.shadow : null; P.noise = this.noise;
      P.vol.set(0.0045 * air * Math.min(2.2, 14 / Math.max(e, 5)), 0.12 / u * Math.min(1.5, 14 / Math.max(ext, 8)), y0, 0.55);
      P.volRange.set(Math.max(0, this.dist - Math.max(e, this.cam.size * 1.5)), this.dist + Math.max(e * 1.5, 20), this.indoors ? 0.6 : 1, 0.0012 * Math.min(air, 1.5));
      P.lamps.length = 0; this.lamps.forEach((l, i) => { if (!this.lampOrder?.[i]?.pin) P.lamps.push(l); });
      this.post.render(this.scene, this.camera, this.sunDir, this.time);
      this.canvas.style.opacity = '';
    } else {
      this.renderer.setRenderTarget(null); this.renderer.render(this.scene, this.camera);
      const o = this.fade > 0.001 ? String(1 - this.fade) : ''; if (this.canvas.style.opacity !== o) this.canvas.style.opacity = o;
    }
  }

  /** Drifting motes, weather and smoke around the focus. */
  weather(kind, amount = 1) {
    const fx = this.fx, c = this.cam, at = (r = 1.6) => { const a = R() * TAU, d = Math.sqrt(R()) * c.size * r; return [c.x + Math.cos(a) * d, c.z + Math.sin(a) * d]; };
    const W = {
      snow: () => fx.stream(120 * amount, () => { const [x, z] = at(3); fx.alpha.add(x, 7, z, rnd(0.2, 0.8), -1.2, rnd(-0.2, 0.3), 6, 0.03, 0.03, 1, 1, 1.05, 0.9, 7); }),
      embers: () => fx.stream(50 * amount, () => { const [x, z] = at(4); fx.add.add(x, rnd(0, 3), z, rnd(0.5, 1.6), rnd(0.5, 1.6), rnd(-0.3, 0.6), rnd(3, 6), 0.03, 0.015, 5, 1.5, 0.3, 1, 0); }),
      motes: () => fx.stream(10 * amount, () => { const [x, z] = at(1.8); fx.add.add(x, c.y + rnd(-1.2, 1.5), z, rnd(-0.06, 0.06), rnd(-0.04, 0.06), rnd(-0.06, 0.06), 7, 0.012, 0.012, 1.2, 1.05, 0.85, 0.5, 0); }),
      dust: () => fx.stream(10 * amount, () => { const [x, z] = at(3); fx.alpha.add(x, rnd(0.2, 1), z, rnd(2, 4), 0.1, 0.5, 4, 1, 2.5, fx.dust[0], fx.dust[1], fx.dust[2], 0.12, 1); }),
      smoke: () => fx.stream(6 * amount, () => { const [x, z] = at(2); fx.alpha.add(x, rnd(1.5, 2.6), z, rnd(0.1, 0.4), 0.1, 0.1, 6, 0.6, 1.6, 0.12, 0.11, 0.1, 0.22, 1); }),
      bubbles: () => fx.stream(20 * amount, () => { const [x, z] = at(2.5); fx.add.add(x, rnd(-0.5, 1), z, rnd(-0.05, 0.05), rnd(0.5, 1.1), rnd(-0.05, 0.05), 5, 0.02, 0.035, 0.8, 1.2, 1.4, 0.6, 4); }),
      spores: () => fx.stream(16 * amount, () => { const [x, z] = at(1.6); fx.add.add(x, c.y + rnd(-1.5, 1.5), z, rnd(-0.15, 0.15), rnd(-0.1, 0.2), rnd(-0.15, 0.15), 6, 0.03, 0.02, 0.6, 1.8, 1.4, 0.7, 0); }),
      sparks: () => fx.stream(0.8 * amount / Math.max(0.3, fx.k), () => { const [x, z] = at(1.5); fx.sparks(x, 2.2, z - 1, [5, 2.5, 0.8], 14, 2.5, 0.6, 0.02); }),
    };
    return W[kind]?.();
  }
}
