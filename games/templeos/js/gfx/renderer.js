// WebGL renderer, quality tiers and dynamic resolution.
import * as THREE from './three.js';
import { Post } from './post.js';
import { texCfg } from './assets.js';
import { U } from './models.js';
import { setQuality } from './shade.js';

// surf: surface detail. lean: cheapest shading, for software rendering. pom: relief steps. clip: relief cuts outlines. selfShadow: steps of shadow inside relief.
// contact, gi, vol, dof: samples per pixel. glow: lamps that light the air. clutter: share of scattered things.
export const TIERS = {
  min: { scale: .5, maxPx: 3e5, shadow: 0, msaa: 0, ao: 0, bloom: 0, shafts: 0, tex: 256, aniso: 1, density: .3, fancy: 0, detail: 0, lights: 0, terrain: 64, people: 6,
    lean: 1, surf: 0, pom: 0, clip: 0, selfShadow: 0, contact: 0, gi: 0, vol: 0, glow: 0, dof: 0, clutter: .25 },
  low: { scale: .75, maxPx: 8e5, shadow: 1024, msaa: 0, ao: .5, bloom: 4, shafts: 0, tex: 512, aniso: 2, density: .5, fancy: 0, detail: .8, lights: 2, terrain: 96, people: 10,
    surf: 0, pom: 6, clip: 0, selfShadow: 0, contact: 0, gi: 0, vol: 0, glow: 2, dof: 0, clutter: .45 },
  medium: { scale: 1, maxPx: 1.6e6, shadow: 2048, msaa: 2, ao: 1, bloom: 5, shafts: 1, tex: 1024, aniso: 4, density: .75, fancy: 1, detail: 1, lights: 4, terrain: 128, people: 16,
    surf: 1, pom: 12, clip: 1, selfShadow: 0, contact: 6, gi: 0, vol: 10, glow: 4, dof: 12, clutter: .75 },
  high: { scale: 1.5, maxPx: 2.6e6, shadow: 2048, msaa: 4, ao: 1, bloom: 6, shafts: 1, tex: 1024, aniso: 8, density: 1, fancy: 1, detail: 1, lights: 6, terrain: 160, people: 24,
    surf: 1, pom: 20, clip: 1, selfShadow: 6, contact: 10, gi: 8, vol: 16, glow: 6, dof: 20, clutter: 1 },
  ultra: { scale: 2, maxPx: 5e6, shadow: 4096, msaa: 4, ao: 1, bloom: 6, shafts: 1, tex: 1024, aniso: 16, density: 1.3, fancy: 1, detail: 1, lights: 8, terrain: 200, people: 32,
    surf: 1, pom: 32, clip: 1, selfShadow: 10, contact: 14, gi: 12, vol: 28, glow: 8, dof: 32, clutter: 1.3 },
};
// what a phone or tablet gives up when Auto picks a richer tier for it
export const HANDHELD = { pom: 8, clip: 1, selfShadow: 0, contact: 4, gi: 0, vol: 0, glow: 3, dof: 8, clutter: .5, tex: 512, ao: .5 };

export function tierFor(tier, handheld = false) {
  const q = { ...TIERS[tier] };
  if (handheld) for (const k in HANDHELD) q[k] = Math.min(q[k], HANDHELD[k]);
  return q;
}
const handheld = () => typeof matchMedia === 'function' && matchMedia('(pointer: coarse)').matches;

export function autoTier(gl) {
  let name = '';
  try { const e = gl.getExtension('WEBGL_debug_renderer_info'); name = e ? gl.getParameter(e.UNMASKED_RENDERER_WEBGL) : ''; } catch { /* hidden */ }
  if (/swiftshader|llvmpipe|software|basic render/i.test(name)) return 'min';
  const touch = handheld(), mem = navigator.deviceMemory || 8;
  if (touch) return mem <= 3 ? 'low' : /iPhone|iPad|Android/i.test(navigator.userAgent) ? (mem >= 8 ? 'medium' : 'low') : 'medium';
  return mem <= 4 ? 'medium' : 'high';
}

export class Renderer {
  constructor(canvas, pref = 'auto') {
    const r = this.r = new THREE.WebGLRenderer({ canvas, antialias: false, powerPreference: 'high-performance', stencil: false, preserveDrawingBuffer: false });
    r.toneMapping = THREE.NoToneMapping; r.shadowMap.enabled = true; r.shadowMap.type = THREE.PCFSoftShadowMap; r.autoClear = false;
    r.info.autoReset = false;
    this.canvas = canvas; this.post = new Post(r); this.camera = new THREE.PerspectiveCamera(55, 1, .1, 3000);
    this.pmrem = new THREE.PMREMGenerator(r);
    this.dyn = 1; this.slow = 0; this.fast = 0; this.fixed = false;
    this.setTier(pref);
  }
  setTier(pref) {
    this.pref = pref; this.tier = TIERS[pref] ? pref : autoTier(this.r.getContext());
    this.q = tierFor(this.tier, !TIERS[pref] && handheld()); setQuality(this.q); this.shed = false;
    texCfg.max = this.q.tex; texCfg.aniso = Math.min(this.q.aniso, this.r.capabilities.getMaxAnisotropy());
    U.uDetailK.value = this.q.detail; this.dyn = 1; this.resize(true);
  }
  setClassic(on) { if (this.post.fx.classic !== on) { this.post.fx.classic = on; this.canvas.classList.toggle('classic', on); this.resize(true); } }
  resize(force) {
    const cw = this.canvas.clientWidth || innerWidth, ch = this.canvas.clientHeight || innerHeight;
    let w, h;
    if (this.post.fx.classic) { const k = 480 / Math.min(cw, ch) * (cw > ch ? 1 : .75); w = Math.round(cw * k); h = Math.round(ch * k); }
    else {
      let s = this.fixed ? 1 : Math.min(devicePixelRatio || 1, Math.max(1, this.q.scale)) * Math.min(1, this.q.scale) * this.dyn;
      if (!this.fixed && cw * ch * s * s > this.q.maxPx) s = Math.sqrt(this.q.maxPx / (cw * ch));
      w = Math.max(16, Math.round(cw * s)); h = Math.max(16, Math.round(ch * s));
    }
    this.camera.aspect = cw / ch; this.camera.updateProjectionMatrix();
    if (!force && w === this.post.w && h === this.post.h) return;
    this.r.setPixelRatio(1); this.r.setSize(w, h, false); this.post.setup(w, h, this.q);
  }
  /** Lower internal resolution when frames run long on Auto. */
  adapt(dt) {
    if (this.pref !== 'auto' || this.fixed || this.post.fx.classic) return;
    if (dt > 1 / 40) { this.slow += dt; this.fast = 0; } else if (dt < 1 / 55) { this.fast += dt; this.slow = Math.max(0, this.slow - dt * .5); }
    // shed the costliest lens and light passes before giving up much sharpness
    if (this.slow > 2 && !this.shed && this.dyn <= .8 && (this.q.gi || this.q.vol || this.q.dof || this.q.contact)) { this.shed = true; Object.assign(this.q, { gi: 0, vol: 0, dof: 0, contact: 0 }); this.slow = 0; this.resize(true); return; }
    if (this.slow > 2 && this.dyn > .6) { this.dyn -= .1; this.slow = 0; this.resize(); }
    if (this.fast > 8 && this.dyn < 1) { this.dyn = Math.min(1, this.dyn + .1); this.fast = 0; this.resize(); }
  }
  render(scene, time) { this.r.info.reset(); U.uTime.value = time; this.post.render(scene, this.camera, time); }
}
